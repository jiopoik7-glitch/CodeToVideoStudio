package app.codetovideo.studio.render

import android.content.Context
import app.codetovideo.studio.core.StudioAudioConfig
import app.codetovideo.studio.core.StudioProject
import app.codetovideo.studio.core.StudioSubtitleConfig
import org.json.JSONArray
import org.json.JSONObject
import kotlin.math.PI
import kotlin.math.abs
import kotlin.math.cos
import kotlin.math.exp
import kotlin.math.max
import kotlin.math.min
import kotlin.math.roundToInt
import kotlin.math.sin
import kotlin.math.sqrt

data class VoFrameSample(
    val rms: Float,
    val peak: Float,
    val active: Boolean,
    val mouthOpen: Float,
    val syllablePulse: Float
)

data class BgmFrameSample(
    val rms: Float,
    val bass: Float,
    val mid: Float,
    val treble: Float,
    val beat: Boolean,
    val beatIntensity: Float,
    val onset: Float
)

data class AudioReactTable(
    val fps: Int,
    val totalFrames: Int,
    val bpm: Int,
    val vo: List<VoFrameSample>,
    val bgm: List<BgmFrameSample>,
    val energy: List<Float>
) {
    fun toJson(): JSONObject = JSONObject().apply {
        put("fps", fps)
        put("totalFrames", totalFrames)
        put("bpm", bpm)
        // Compact flat arrays for fast WebView injection + helper lookup in JS
        val voRms = JSONArray()
        val voPeak = JSONArray()
        val voActive = JSONArray()
        val voMouth = JSONArray()
        val voSyllable = JSONArray()
        vo.forEach { s ->
            voRms.put((s.rms * 1000f).roundToInt() / 1000.0)
            voPeak.put((s.peak * 1000f).roundToInt() / 1000.0)
            voActive.put(if (s.active) 1 else 0)
            voMouth.put((s.mouthOpen * 1000f).roundToInt() / 1000.0)
            voSyllable.put((s.syllablePulse * 1000f).roundToInt() / 1000.0)
        }
        put("vo", JSONObject().apply {
            put("rms", voRms)
            put("peak", voPeak)
            put("active", voActive)
            put("mouthOpen", voMouth)
            put("syllablePulse", voSyllable)
        })

        val bgmRms = JSONArray()
        val bgmBass = JSONArray()
        val bgmMid = JSONArray()
        val bgmTreble = JSONArray()
        val bgmBeat = JSONArray()
        val bgmBeatInt = JSONArray()
        val bgmOnset = JSONArray()
        bgm.forEach { s ->
            bgmRms.put((s.rms * 1000f).roundToInt() / 1000.0)
            bgmBass.put((s.bass * 1000f).roundToInt() / 1000.0)
            bgmMid.put((s.mid * 1000f).roundToInt() / 1000.0)
            bgmTreble.put((s.treble * 1000f).roundToInt() / 1000.0)
            bgmBeat.put(if (s.beat) 1 else 0)
            bgmBeatInt.put((s.beatIntensity * 1000f).roundToInt() / 1000.0)
            bgmOnset.put((s.onset * 1000f).roundToInt() / 1000.0)
        }
        put("bgm", JSONObject().apply {
            put("rms", bgmRms)
            put("bass", bgmBass)
            put("mid", bgmMid)
            put("treble", bgmTreble)
            put("beat", bgmBeat)
            put("beatIntensity", bgmBeatInt)
            put("onset", bgmOnset)
        })

        val energyArr = JSONArray()
        energy.forEach { e ->
            energyArr.put((e * 1000f).roundToInt() / 1000.0)
        }
        put("energy", energyArr)
    }
}

/**
 * Deterministic Pre-Decoded Audio Analysis Engine v4.0 (`AudioEnvelopeAnalyzer` -> `audio.react`):
 * Pre-computes per-frame Voiceover (lip-sync) and BGM (beat-sync) envelopes before Frame 0
 * without relying on non-deterministic real-time Web Audio `AnalyserNode`.
 */
object AudioEnvelopeAnalyzer {
    @Volatile private var cachedKey: String = ""
    @Volatile private var cachedJson: JSONObject? = null

    fun getOrAnalyzeJson(
        context: Context,
        project: StudioProject,
        audioConfig: StudioAudioConfig,
        subtitles: StudioSubtitleConfig
    ): JSONObject {
        val s = project.renderSettings
        val effBgmPreset = if (s.bgmPreset != "none" && s.bgmPreset.isNotBlank()) s.bgmPreset else audioConfig.bgmPreset
        val key = buildString {
            append(s.fps).append('|').append(s.durationSeconds).append('|').append(project.seed).append('|')
            append(s.voiceoverUri).append('|').append(s.voiceoverVolume).append('|').append(s.voiceoverOffsetSec).append('|')
            append(s.bgmUri).append('|').append(s.bgmVolume).append('|').append(s.bgmLoop).append('|')
            append(effBgmPreset).append('|').append(audioConfig.ambience).append('|')
            append(subtitles.cues.hashCode()).append('|').append(audioConfig.cues.hashCode())
        }
        cachedJson?.let { if (cachedKey == key) return it }
        val table = analyze(
            context = context,
            fps = s.fps,
            durationSeconds = s.durationSeconds,
            seed = project.seed,
            voiceoverUri = s.voiceoverUri,
            voiceoverVolume = s.voiceoverVolume,
            voiceoverOffsetSec = s.voiceoverOffsetSec,
            bgmUri = s.bgmUri,
            bgmVolume = s.bgmVolume,
            bgmLoop = s.bgmLoop,
            bgmPreset = effBgmPreset,
            audioConfig = audioConfig,
            subtitles = subtitles
        )
        val json = table.toJson()
        cachedKey = key
        cachedJson = json
        return json
    }

    fun analyze(
        context: Context?,
        fps: Int,
        durationSeconds: Int,
        seed: Int,
        voiceoverUri: String = "",
        voiceoverVolume: Float = 1.0f,
        voiceoverOffsetSec: Float = 0.0f,
        bgmUri: String = "",
        bgmVolume: Float = 0.75f,
        bgmLoop: Boolean = true,
        bgmPreset: String = "none",
        audioConfig: StudioAudioConfig = StudioAudioConfig(),
        subtitles: StudioSubtitleConfig = StudioSubtitleConfig()
    ): AudioReactTable {
        val safeFps = fps.coerceIn(12, 60)
        val safeDur = durationSeconds.coerceIn(1, 180)
        val totalFrames = (safeFps * safeDur).coerceAtLeast(1)

        // 1. Decode or synthesize deterministic VO envelope
        val rawVoPcm = if (context != null && voiceoverUri.isNotBlank() && voiceoverVolume > 0.01f) {
            runCatching {
                ProceduralAudioEngine.decodeAudioUriForAnalysis(
                    context = context,
                    uriString = voiceoverUri,
                    totalSamples = safeDur * ProceduralAudioEngine.SAMPLE_RATE,
                    offsetSec = voiceoverOffsetSec,
                    loop = false
                )
            }.getOrNull()
        } else null

        val voSamples = if (rawVoPcm != null) {
            analyzeVoFromPcm(rawVoPcm, safeFps, totalFrames, voiceoverVolume)
        } else {
            synthesizeDeterministicVo(safeFps, totalFrames, safeDur, seed, subtitles)
        }

        // 2. Decode or synthesize deterministic BGM envelope
        val presetBpm = SfxCatalog.BGM_PRESETS.firstOrNull { it.id == bgmPreset }?.bpm?.takeIf { it > 0 } ?: 108
        val rawBgmPcm = if (context != null && bgmUri.isNotBlank() && bgmVolume > 0.01f) {
            runCatching {
                ProceduralAudioEngine.decodeAudioUriForAnalysis(
                    context = context,
                    uriString = bgmUri,
                    totalSamples = safeDur * ProceduralAudioEngine.SAMPLE_RATE,
                    offsetSec = 0f,
                    loop = bgmLoop
                )
            }.getOrNull()
        } else null

        val bgmSamples = if (rawBgmPcm != null) {
            analyzeBgmFromPcm(rawBgmPcm, safeFps, totalFrames, bgmVolume)
        } else {
            synthesizeDeterministicBgm(safeFps, totalFrames, safeDur, seed, bgmPreset, presetBpm, bgmVolume, audioConfig)
        }

        // 3. Combined Energy 0..1
        val energyList = ArrayList<Float>(totalFrames)
        for (f in 0 until totalFrames) {
            val v = voSamples[f]
            val b = bgmSamples[f]
            val combined = (v.rms * 0.55f + b.rms * 0.45f + b.beatIntensity * 0.25f).coerceIn(0f, 1f)
            energyList.add(combined)
        }

        return AudioReactTable(
            fps = safeFps,
            totalFrames = totalFrames,
            bpm = presetBpm,
            vo = voSamples,
            bgm = bgmSamples,
            energy = energyList
        )
    }

    private fun analyzeVoFromPcm(
        stereoPcm: FloatArray,
        fps: Int,
        totalFrames: Int,
        gain: Float
    ): List<VoFrameSample> {
        val samplesPerFrame = ProceduralAudioEngine.SAMPLE_RATE / fps.toDouble()
        val totalPcmFrames = stereoPcm.size / 2
        val out = ArrayList<VoFrameSample>(totalFrames)
        var smoothMouth = 0f
        var prevRms = 0f

        for (f in 0 until totalFrames) {
            val s0 = (f * samplesPerFrame).toInt().coerceIn(0, max(0, totalPcmFrames - 1))
            val s1 = ((f + 1) * samplesPerFrame).toInt().coerceIn(s0 + 1, totalPcmFrames)
            var sumSq = 0.0
            var peak = 0f
            val count = (s1 - s0).coerceAtLeast(1)
            for (i in s0 until s1) {
                val mono = (abs(stereoPcm[i * 2]) + abs(stereoPcm[i * 2 + 1])) * 0.5f * gain
                sumSq += mono * mono
                if (mono > peak) peak = mono
            }
            val rms = (sqrt(sumSq / count).toFloat() * 1.85f).coerceIn(0f, 1f)
            val normPeak = (peak * 1.25f).coerceIn(0f, 1f)
            val active = rms > 0.045f
            val targetMouth = if (active) ((rms - 0.035f) * 2.2f).coerceIn(0f, 1f) else 0f
            val coeff = if (targetMouth > smoothMouth) 0.58f else 0.34f
            smoothMouth += coeff * (targetMouth - smoothMouth)
            val syllablePulse = (max(0f, rms - prevRms) * 3.4f + rms * 0.45f).coerceIn(0f, 1f)
            prevRms = rms

            out.add(
                VoFrameSample(
                    rms = rms,
                    peak = normPeak,
                    active = active,
                    mouthOpen = smoothMouth.coerceIn(0f, 1f),
                    syllablePulse = if (active) syllablePulse else 0f
                )
            )
        }
        return out
    }

    private fun synthesizeDeterministicVo(
        fps: Int,
        totalFrames: Int,
        durationSeconds: Int,
        seed: Int,
        subtitles: StudioSubtitleConfig
    ): List<VoFrameSample> {
        val out = ArrayList<VoFrameSample>(totalFrames)
        var smoothMouth = 0f
        val hasCues = subtitles.cues.isNotEmpty()
        for (f in 0 until totalFrames) {
            val t = f.toDouble() / fps.toDouble()
            val speaking = if (hasCues) {
                subtitles.cues.any { t >= it.start && t <= it.end }
            } else {
                // Natural narrator speech phrases with brief breathing pauses every ~2.6s
                val cycle = (t + (seed % 7) * 0.11) % 2.6
                t >= 0.25 && t <= (durationSeconds - 0.35) && cycle < 2.15
            }

            if (speaking) {
                val sylFreq = 4.6 + ((seed and 3) * 0.35)
                val w1 = abs(sin(t * PI * sylFreq)).toFloat()
                val w2 = (0.5 + 0.5 * sin(t * PI * (sylFreq * 1.73) + 0.9)).toFloat()
                val raw = (w1 * 0.68f + w2 * 0.32f).coerceIn(0f, 1f)
                val rms = (0.18f + raw * 0.64f).coerceIn(0f, 1f)
                val peak = (rms * 1.18f).coerceIn(0f, 1f)
                val targetMouth = ((raw - 0.12f) * 1.15f).coerceIn(0.05f, 1f)
                smoothMouth += 0.52f * (targetMouth - smoothMouth)
                val pulse = w1.coerceIn(0f, 1f)
                out.add(VoFrameSample(rms, peak, true, smoothMouth.coerceIn(0f, 1f), pulse))
            } else {
                smoothMouth *= 0.55f
                val mouth = if (smoothMouth < 0.01f) 0f else smoothMouth
                out.add(VoFrameSample(0f, 0f, false, mouth, 0f))
            }
        }
        return out
    }

    private fun analyzeBgmFromPcm(
        stereoPcm: FloatArray,
        fps: Int,
        totalFrames: Int,
        gain: Float
    ): List<BgmFrameSample> {
        val samplesPerFrame = ProceduralAudioEngine.SAMPLE_RATE / fps.toDouble()
        val totalPcmFrames = stereoPcm.size / 2
        val out = ArrayList<BgmFrameSample>(totalFrames)
        var lpBass = 0f
        var lpMid = 0f
        var prevBass = 0f
        var rollingBassAvg = 0.08f
        val aBass = (1.0 - exp(-2.0 * PI * 145.0 / ProceduralAudioEngine.SAMPLE_RATE)).toFloat()
        val aMid = (1.0 - exp(-2.0 * PI * 1800.0 / ProceduralAudioEngine.SAMPLE_RATE)).toFloat()

        for (f in 0 until totalFrames) {
            val s0 = (f * samplesPerFrame).toInt().coerceIn(0, max(0, totalPcmFrames - 1))
            val s1 = ((f + 1) * samplesPerFrame).toInt().coerceIn(s0 + 1, totalPcmFrames)
            var sumRms = 0.0
            var sumBass = 0.0
            var sumMid = 0.0
            var sumTreb = 0.0
            val count = (s1 - s0).coerceAtLeast(1)
            for (i in s0 until s1) {
                val x = (stereoPcm[i * 2] + stereoPcm[i * 2 + 1]) * 0.5f * gain
                lpBass += aBass * (x - lpBass)
                lpMid += aMid * (x - lpMid)
                val midBand = lpMid - lpBass
                val trebBand = x - lpMid
                sumRms += x * x
                sumBass += lpBass * lpBass
                sumMid += midBand * midBand
                sumTreb += trebBand * trebBand
            }
            val rms = (sqrt(sumRms / count).toFloat() * 1.9f).coerceIn(0f, 1f)
            val bass = (sqrt(sumBass / count).toFloat() * 2.6f).coerceIn(0f, 1f)
            val mid = (sqrt(sumMid / count).toFloat() * 2.4f).coerceIn(0f, 1f)
            val treble = (sqrt(sumTreb / count).toFloat() * 3.0f).coerceIn(0f, 1f)

            val onset = max(0f, bass - prevBass) * 2.8f
            val isBeat = bass > rollingBassAvg * 1.28f && onset > 0.14f
            val beatIntensity = (bass * 0.65f + onset * 0.35f).coerceIn(0f, 1f)
            rollingBassAvg = rollingBassAvg * 0.90f + bass * 0.10f
            prevBass = bass

            out.add(
                BgmFrameSample(
                    rms = rms,
                    bass = bass,
                    mid = mid,
                    treble = treble,
                    beat = isBeat,
                    beatIntensity = beatIntensity,
                    onset = onset.coerceIn(0f, 1f)
                )
            )
        }
        return out
    }

    private fun synthesizeDeterministicBgm(
        fps: Int,
        totalFrames: Int,
        durationSeconds: Int,
        seed: Int,
        bgmPreset: String,
        bpm: Int,
        bgmVolume: Float,
        audioConfig: StudioAudioConfig
    ): List<BgmFrameSample> {
        val out = ArrayList<BgmFrameSample>(totalFrames)
        val effVol = if (bgmPreset != "none") bgmVolume.coerceIn(0.25f, 1f) else 0.72f
        val beatPeriodSec = 60.0 / bpm.coerceIn(60, 180).toDouble()

        for (f in 0 until totalFrames) {
            val t = f.toDouble() / fps.toDouble()
            val beatPos = (t / beatPeriodSec) % 1.0
            val barBeat = ((t / beatPeriodSec).toInt()) % 4
            val isDownbeat = beatPos < (1.25 / fps.toDouble() / beatPeriodSec).coerceIn(0.04, 0.22)

            val kickEnv = exp(-beatPos * 6.2).toFloat() * (if (barBeat == 0) 1.0f else 0.82f)
            val snareEnv = if (barBeat == 1 || barBeat == 3) exp(-beatPos * 7.5).toFloat() * 0.78f else 0.22f
            val hatEnv = exp(-((beatPos * 2.0) % 1.0) * 9.0).toFloat() * 0.65f

            // Boost from any impact SFX cues at this timestamp
            var sfxImpactBoost = 0f
            audioConfig.cues.forEach { cue ->
                val cueSec = if (cue.atProgress != null) cue.atProgress * durationSeconds else cue.atSeconds
                val dt = t - cueSec
                if (dt in 0.0..0.38) {
                    val w = exp(-dt * 8.5).toFloat() * (if (SfxCatalog.isImpactSfx(cue.sfx)) 0.45f else 0.20f)
                    sfxImpactBoost = max(sfxImpactBoost, w)
                }
            }

            val bass = ((0.16f + kickEnv * 0.78f + sfxImpactBoost) * effVol).coerceIn(0f, 1f)
            val mid = ((0.22f + snareEnv * 0.56f + 0.14f * abs(sin(t * PI * 1.5)).toFloat()) * effVol).coerceIn(0f, 1f)
            val treble = ((0.14f + hatEnv * 0.54f + 0.10f * abs(cos(t * PI * 3.0)).toFloat()) * effVol).coerceIn(0f, 1f)
            val rms = ((bass * 0.48f + mid * 0.34f + treble * 0.18f)).coerceIn(0f, 1f)
            val beatIntensity = ((kickEnv * 0.85f + sfxImpactBoost * 0.5f) * effVol).coerceIn(0f, 1f)
            val onset = if (isDownbeat) beatIntensity else (kickEnv * 0.45f).coerceIn(0f, 1f)

            out.add(
                BgmFrameSample(
                    rms = rms,
                    bass = bass,
                    mid = mid,
                    treble = treble,
                    beat = isDownbeat,
                    beatIntensity = beatIntensity,
                    onset = onset
                )
            )
        }
        return out
    }
}
