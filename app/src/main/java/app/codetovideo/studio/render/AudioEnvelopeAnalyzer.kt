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
    val version: Int = AudioEnvelopeAnalyzer.SOA_SCHEMA_VERSION,
    val format: String = AudioEnvelopeAnalyzer.SOA_FORMAT,
    val fps: Int,
    val totalFrames: Int,
    val bpm: Int,
    val offsetSec: Float = 0f,
    val vo: List<VoFrameSample>,
    val bgm: List<BgmFrameSample>,
    val energy: List<Float>
) {
    init {
        require(fps in 1..240) { "fps must be in 1..240, got $fps" }
        require(totalFrames >= 0) { "totalFrames must be >= 0, got $totalFrames" }
        require(offsetSec.isFinite()) { "offsetSec must be finite, got $offsetSec" }
        require(vo.size == totalFrames) { "vo length (${vo.size}) != totalFrames ($totalFrames)" }
        require(bgm.size == totalFrames) { "bgm length (${bgm.size}) != totalFrames ($totalFrames)" }
        require(energy.size == totalFrames) { "energy length (${energy.size}) != totalFrames ($totalFrames)" }
    }

    fun toJson(): JSONObject = JSONObject().apply {
        put("version", version)
        put("format", format)
        put("fps", fps)
        put("totalFrames", totalFrames)
        put("bpm", bpm)
        put("offsetSec", ((offsetSec * 1000f).roundToInt() / 1000.0))

        // Canonical SoA v2 flat channel arrays for O(1) Float32Array ingestion in JS runtime
        val voRms = JSONArray()
        val voPeak = JSONArray()
        val voActive = JSONArray()
        val voMouth = JSONArray()
        val voSyllable = JSONArray()
        vo.forEach { s ->
            voRms.put(quantizeUnit(s.rms))
            voPeak.put(quantizeUnit(s.peak))
            voActive.put(if (s.active) 1 else 0)
            voMouth.put(quantizeUnit(s.mouthOpen))
            voSyllable.put(quantizeUnit(s.syllablePulse))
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
            bgmRms.put(quantizeUnit(s.rms))
            bgmBass.put(quantizeUnit(s.bass))
            bgmMid.put(quantizeUnit(s.mid))
            bgmTreble.put(quantizeUnit(s.treble))
            bgmBeat.put(if (s.beat) 1 else 0)
            bgmBeatInt.put(quantizeUnit(s.beatIntensity))
            bgmOnset.put(quantizeUnit(s.onset))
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
            energyArr.put(quantizeUnit(e))
        }
        put("energy", energyArr)
    }

    private fun quantizeUnit(v: Float): Double {
        require(v.isFinite()) { "Audio envelope sample must be finite, got $v" }
        val clamped = v.coerceIn(0f, 1f)
        if (clamped == 0f) return 0.0
        return (clamped * 1000f).roundToInt() / 1000.0
    }
}

data class AudioEnvelopeValidationResult(
    val valid: Boolean,
    val errors: List<String> = emptyList()
)

/**
 * Deterministic Pre-Decoded Audio Analysis Engine v11.5 (`AudioEnvelopeAnalyzer` -> `audio.react`):
 * Emits canonical SoA v2 (`version = 2`, `format = "soa"`) per-frame Voiceover & BGM envelopes
 * before Frame 0 with strict `[0, 1]` normalization, exact `0.0` on silence, finite-sample validation,
 * and deterministic offset alignment.
 */
object AudioEnvelopeAnalyzer {
    const val SOA_SCHEMA_VERSION = 2
    const val SOA_FORMAT = "soa"
    const val SAMPLE_RATE = ProceduralAudioEngine.SAMPLE_RATE

    @Volatile private var cachedKey: String = ""
    @Volatile private var cachedJson: JSONObject? = null

    fun clearCache() {
        cachedKey = ""
        cachedJson = null
    }

    fun getOrAnalyzeJson(
        context: Context,
        project: StudioProject,
        audioConfig: StudioAudioConfig,
        subtitles: StudioSubtitleConfig
    ): JSONObject {
        val s = project.renderSettings
        val effBgmPreset = if (s.bgmPreset != "none" && s.bgmPreset.isNotBlank()) s.bgmPreset else audioConfig.bgmPreset
        val key = buildString {
            append(SOA_SCHEMA_VERSION).append('|')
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

    /**
     * Pure JVM-testable PCM envelope analyzer producing canonical SoA v2.
     * - Rejects non-finite (`NaN`/`Infinity`) samples.
     * - Produces exact `0.0` energy on silence or empty PCM buffers.
     * - Supports positive/negative audio offset (`voOffsetSec` / `bgmOffsetSec`).
     */
    fun analyzePcmBuffers(
        fps: Int,
        durationSeconds: Int,
        voPcm: FloatArray?,
        voGain: Float = 1.0f,
        voOffsetSec: Float = 0.0f,
        bgmPcm: FloatArray?,
        bgmGain: Float = 1.0f,
        bgmOffsetSec: Float = 0.0f,
        bpm: Int = 108,
        sampleRate: Int = SAMPLE_RATE
    ): AudioReactTable {
        require(fps in 1..240) { "fps must be in 1..240, got $fps" }
        require(durationSeconds in 0..180) { "durationSeconds must be in 0..180, got $durationSeconds" }
        require(sampleRate in 8000..192000) { "sampleRate out of range: $sampleRate" }
        require(voGain.isFinite() && voGain >= 0f) { "voGain must be finite and >= 0, got $voGain" }
        require(bgmGain.isFinite() && bgmGain >= 0f) { "bgmGain must be finite and >= 0, got $bgmGain" }
        require(voOffsetSec.isFinite()) { "voOffsetSec must be finite, got $voOffsetSec" }
        require(bgmOffsetSec.isFinite()) { "bgmOffsetSec must be finite, got $bgmOffsetSec" }

        voPcm?.let { validateFinitePcm(it, "voPcm") }
        bgmPcm?.let { validateFinitePcm(it, "bgmPcm") }

        val totalFrames = durationSeconds * fps
        if (totalFrames == 0) {
            return AudioReactTable(
                fps = fps,
                totalFrames = 0,
                bpm = bpm,
                offsetSec = voOffsetSec,
                vo = emptyList(),
                bgm = emptyList(),
                energy = emptyList()
            )
        }

        val voSamples = if (voPcm != null && voPcm.size >= 2 && voGain > 0f) {
            analyzeVoFromPcm(voPcm, fps, totalFrames, voGain, voOffsetSec, sampleRate)
        } else {
            List(totalFrames) { SILENT_VO }
        }

        val bgmSamples = if (bgmPcm != null && bgmPcm.size >= 2 && bgmGain > 0f) {
            analyzeBgmFromPcm(bgmPcm, fps, totalFrames, bgmGain, bgmOffsetSec, sampleRate)
        } else {
            List(totalFrames) { SILENT_BGM }
        }

        val energyList = computeCombinedEnergy(voSamples, bgmSamples, totalFrames)
        return AudioReactTable(
            fps = fps,
            totalFrames = totalFrames,
            bpm = bpm,
            offsetSec = voOffsetSec,
            vo = voSamples,
            bgm = bgmSamples,
            energy = energyList
        )
    }

    /**
     * Validates a serialized SoA v2 JSON envelope for schema integrity, uniform channel lengths,
     * finite numeric values, and `[0, 1]` normalization.
     */
    fun validateSoaJson(json: JSONObject): AudioEnvelopeValidationResult {
        val errors = mutableListOf<String>()
        val version = json.optInt("version", -1)
        val format = json.optString("format", "")
        val fps = json.optInt("fps", -1)
        val totalFrames = json.optInt("totalFrames", -1)
        if (version != SOA_SCHEMA_VERSION) errors += "Unsupported version: $version (expected $SOA_SCHEMA_VERSION)"
        if (format != SOA_FORMAT) errors += "Unsupported format: '$format' (expected '$SOA_FORMAT')"
        if (fps !in 1..240) errors += "Invalid fps: $fps"
        if (totalFrames < 0) errors += "Invalid totalFrames: $totalFrames"

        fun checkChannelArray(parent: JSONObject?, key: String, prefix: String) {
            val arr = parent?.optJSONArray(key)
            if (arr == null) {
                errors += "Missing array $prefix.$key"
                return
            }
            if (totalFrames >= 0 && arr.length() != totalFrames) {
                errors += "Length mismatch for $prefix.$key: ${arr.length()} != $totalFrames"
            }
            for (i in 0 until arr.length()) {
                val raw = arr.opt(i)
                val num = when (raw) {
                    is Number -> raw.toDouble()
                    else -> Double.NaN
                }
                if (!num.isFinite()) {
                    errors += "Non-finite value at $prefix.$key[$i]"
                    break
                }
                if (num < 0.0 || num > 1.0) {
                    errors += "Out-of-range value $num at $prefix.$key[$i]"
                    break
                }
            }
        }

        val voObj = json.optJSONObject("vo")
        if (voObj == null) {
            errors += "Missing vo SoA object"
        } else {
            listOf("rms", "peak", "active", "mouthOpen", "syllablePulse").forEach {
                checkChannelArray(voObj, it, "vo")
            }
        }

        val bgmObj = json.optJSONObject("bgm")
        if (bgmObj == null) {
            errors += "Missing bgm SoA object"
        } else {
            listOf("rms", "bass", "mid", "treble", "beat", "beatIntensity", "onset").forEach {
                checkChannelArray(bgmObj, it, "bgm")
            }
        }

        checkChannelArray(json, "energy", "root")
        return AudioEnvelopeValidationResult(valid = errors.isEmpty(), errors = errors)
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
                    totalSamples = safeDur * SAMPLE_RATE,
                    offsetSec = voiceoverOffsetSec,
                    loop = false
                )
            }.getOrNull()
        } else null

        val voSamples = if (rawVoPcm != null) {
            // decodeAudioUriForAnalysis already applies offsetSec into the decoded buffer
            analyzeVoFromPcm(rawVoPcm, safeFps, totalFrames, voiceoverVolume, 0f, SAMPLE_RATE)
        } else if (subtitles.cues.isNotEmpty() || voiceoverUri.isNotBlank()) {
            synthesizeDeterministicVo(safeFps, totalFrames, safeDur, seed, subtitles)
        } else {
            // Exact 0.0 silence when no VO track or subtitle timing is active
            List(totalFrames) { SILENT_VO }
        }

        // 2. Decode or synthesize deterministic BGM envelope
        val presetBpm = SfxCatalog.BGM_PRESETS.firstOrNull { it.id == bgmPreset }?.bpm?.takeIf { it > 0 } ?: 108
        val rawBgmPcm = if (context != null && bgmUri.isNotBlank() && bgmVolume > 0.01f) {
            runCatching {
                ProceduralAudioEngine.decodeAudioUriForAnalysis(
                    context = context,
                    uriString = bgmUri,
                    totalSamples = safeDur * SAMPLE_RATE,
                    offsetSec = 0f,
                    loop = bgmLoop
                )
            }.getOrNull()
        } else null

        val hasActiveProceduralBgm = (bgmPreset.isNotBlank() && bgmPreset != "none") ||
            audioConfig.cues.isNotEmpty() ||
            (audioConfig.ambience.isNotBlank() && audioConfig.ambience != "none")

        val bgmSamples = if (rawBgmPcm != null) {
            analyzeBgmFromPcm(rawBgmPcm, safeFps, totalFrames, bgmVolume, 0f, SAMPLE_RATE)
        } else if (hasActiveProceduralBgm) {
            synthesizeDeterministicBgm(safeFps, totalFrames, safeDur, seed, bgmPreset, presetBpm, bgmVolume, audioConfig)
        } else {
            List(totalFrames) { SILENT_BGM }
        }

        val energyList = computeCombinedEnergy(voSamples, bgmSamples, totalFrames)

        return AudioReactTable(
            fps = safeFps,
            totalFrames = totalFrames,
            bpm = presetBpm,
            offsetSec = voiceoverOffsetSec,
            vo = voSamples,
            bgm = bgmSamples,
            energy = energyList
        )
    }

    private val SILENT_VO = VoFrameSample(0f, 0f, false, 0f, 0f)
    private val SILENT_BGM = BgmFrameSample(0f, 0f, 0f, 0f, false, 0f, 0f)

    private fun validateFinitePcm(pcm: FloatArray, name: String) {
        for (i in pcm.indices) {
            if (!pcm[i].isFinite()) {
                throw IllegalArgumentException("Non-finite audio sample in $name at index $i: ${pcm[i]}")
            }
        }
    }

    private fun computeCombinedEnergy(
        voSamples: List<VoFrameSample>,
        bgmSamples: List<BgmFrameSample>,
        totalFrames: Int
    ): List<Float> {
        val energyList = ArrayList<Float>(totalFrames)
        for (f in 0 until totalFrames) {
            val v = voSamples[f]
            val b = bgmSamples[f]
            val combined = if (v.rms == 0f && b.rms == 0f && b.beatIntensity == 0f) {
                0f
            } else {
                (v.rms * 0.55f + b.rms * 0.45f + b.beatIntensity * 0.25f).coerceIn(0f, 1f)
            }
            energyList.add(combined)
        }
        return energyList
    }

    private fun analyzeVoFromPcm(
        stereoPcm: FloatArray,
        fps: Int,
        totalFrames: Int,
        gain: Float,
        offsetSec: Float,
        sampleRate: Int
    ): List<VoFrameSample> {
        val samplesPerFrame = sampleRate / fps.toDouble()
        val totalPcmFrames = stereoPcm.size / 2
        val offsetSamples = (offsetSec * sampleRate).roundToInt()
        val out = ArrayList<VoFrameSample>(totalFrames)
        var smoothMouth = 0f
        var prevRms = 0f

        for (f in 0 until totalFrames) {
            val rawS0 = (f * samplesPerFrame).toInt() - offsetSamples
            val rawS1 = ((f + 1) * samplesPerFrame).toInt() - offsetSamples
            val s0 = rawS0.coerceIn(0, totalPcmFrames)
            val s1 = rawS1.coerceIn(s0, totalPcmFrames)

            if (s1 <= s0) {
                smoothMouth = 0f
                prevRms = 0f
                out.add(SILENT_VO)
                continue
            }

            var sumSq = 0.0
            var peak = 0f
            val count = s1 - s0
            for (i in s0 until s1) {
                val mono = (abs(stereoPcm[i * 2]) + abs(stereoPcm[i * 2 + 1])) * 0.5f * gain
                sumSq += mono * mono
                if (mono > peak) peak = mono
            }
            if (peak == 0f && sumSq == 0.0) {
                smoothMouth *= 0.55f
                if (smoothMouth < 0.005f) smoothMouth = 0f
                prevRms = 0f
                out.add(VoFrameSample(0f, 0f, false, smoothMouth, 0f))
                continue
            }
            val rms = (sqrt(sumSq / count).toFloat() * 1.85f).coerceIn(0f, 1f)
            val normPeak = (peak * 1.25f).coerceIn(0f, 1f)
            val active = rms > 0.045f
            val targetMouth = if (active) ((rms - 0.035f) * 2.2f).coerceIn(0f, 1f) else 0f
            val coeff = if (targetMouth > smoothMouth) 0.58f else 0.34f
            smoothMouth += coeff * (targetMouth - smoothMouth)
            if (smoothMouth < 0.005f) smoothMouth = 0f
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
        gain: Float,
        offsetSec: Float,
        sampleRate: Int
    ): List<BgmFrameSample> {
        val samplesPerFrame = sampleRate / fps.toDouble()
        val totalPcmFrames = stereoPcm.size / 2
        val offsetSamples = (offsetSec * sampleRate).roundToInt()
        val out = ArrayList<BgmFrameSample>(totalFrames)
        var lpBass = 0f
        var lpMid = 0f
        var prevBass = 0f
        var rollingBassAvg = 0.08f
        val aBass = (1.0 - exp(-2.0 * PI * 145.0 / sampleRate)).toFloat()
        val aMid = (1.0 - exp(-2.0 * PI * 1800.0 / sampleRate)).toFloat()

        for (f in 0 until totalFrames) {
            val rawS0 = (f * samplesPerFrame).toInt() - offsetSamples
            val rawS1 = ((f + 1) * samplesPerFrame).toInt() - offsetSamples
            val s0 = rawS0.coerceIn(0, totalPcmFrames)
            val s1 = rawS1.coerceIn(s0, totalPcmFrames)

            if (s1 <= s0) {
                lpBass = 0f
                lpMid = 0f
                prevBass = 0f
                out.add(SILENT_BGM)
                continue
            }

            var sumRms = 0.0
            var sumBass = 0.0
            var sumMid = 0.0
            var sumTreb = 0.0
            var maxAbs = 0f
            val count = s1 - s0
            for (i in s0 until s1) {
                val x = (stereoPcm[i * 2] + stereoPcm[i * 2 + 1]) * 0.5f * gain
                val ax = abs(x)
                if (ax > maxAbs) maxAbs = ax
                lpBass += aBass * (x - lpBass)
                lpMid += aMid * (x - lpMid)
                val midBand = lpMid - lpBass
                val trebBand = x - lpMid
                sumRms += x * x
                sumBass += lpBass * lpBass
                sumMid += midBand * midBand
                sumTreb += trebBand * trebBand
            }
            if (maxAbs == 0f && abs(lpBass) < 1e-6f && abs(lpMid) < 1e-6f) {
                prevBass = 0f
                out.add(SILENT_BGM)
                continue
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
