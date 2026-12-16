package app.codetovideo.studio.render

import android.content.Context
import android.media.MediaCodec
import android.media.MediaCodecInfo
import android.media.MediaExtractor
import android.media.MediaFormat
import android.net.Uri
import app.codetovideo.studio.core.StudioAudioConfig
import java.io.File
import java.nio.ByteOrder
import kotlin.math.PI
import kotlin.math.abs
import kotlin.math.cos
import kotlin.math.exp
import kotlin.math.max
import kotlin.math.min
import kotlin.math.pow
import kotlin.math.sin
import kotlin.math.tanh

data class EncodedAudioPacket(
    val data: ByteArray,
    val presentationTimeUs: Long,
    val flags: Int
)

data class EncodedAudioTrack(
    val format: MediaFormat,
    val packets: List<EncodedAudioPacket>
)

/**
 * Studio Sound Engine v4.0 ("Director's Cut OS"):
 * - 4-Track Independent Audio Mixer (Voiceover, BGM / Procedural music.bed, 265+ Studio SFX & Foley, Ambience Bed)
 * - True Sidechain Auto-Ducking (VO RMS + Impact SFX cues smoothly duck both BGM and Ambience Bed)
 * - 3D Spatial Panning (-1..1), Pitch Variance (0.5..2.0) & Room Reverb ('none'|'room'|'hall'|'underwater')
 * - Offline Procedural BGM Composer (`music.bed`) with 6 presets, intro build, and 2-second outro chord resolve
 */
object ProceduralAudioEngine {
    const val SAMPLE_RATE = 44_100
    const val CHANNELS = 2
    private const val BIT_RATE = 160_000
    private const val TWO_PI = 2.0 * PI

    private data class WavSample(val sampleRate: Int, val frames: Int, val stereo: FloatArray)

    private class FastRng(seed: Int) {
        private var state = if (seed == 0) 0x9E3779B9.toInt() else seed
        private var b0 = 0f; private var b1 = 0f; private var b2 = 0f
        private var b3 = 0f; private var b4 = 0f; private var b5 = 0f; private var b6 = 0f

        fun nextWhite(): Float {
            var x = state
            x = x xor (x shl 13); x = x xor (x ushr 17); x = x xor (x shl 5)
            state = x
            return ((x and 0x7FFFFFFF).toFloat() / 0x3FFFFFFF.toFloat()) - 1f
        }

        fun nextPink(): Float {
            val w = nextWhite()
            b0 = 0.99886f * b0 + w * 0.0555179f
            b1 = 0.99332f * b1 + w * 0.0750759f
            b2 = 0.96900f * b2 + w * 0.1538520f
            b3 = 0.86650f * b3 + w * 0.3104856f
            b4 = 0.55000f * b4 + w * 0.5329522f
            b5 = -0.7616f * b5 - w * 0.0168980f
            val pink = (b0 + b1 + b2 + b3 + b4 + b5 + b6 + w * 0.5362f) * 0.18f
            b6 = w * 0.115926f
            return pink.coerceIn(-1f, 1f)
        }
    }

    /** Zero-resonance 2-pole cascaded LP + 1-pole HP for silky, natural, non-whistling air */
    private class SilkyAirFilter {
        private var lp1 = 0f
        private var lp2 = 0f
        private var hp = 0f
        private var prevX = 0f

        fun step(input: Float, lpHz: Double, hpHz: Double): Float {
            val aLp = (1.0 - exp(-TWO_PI * lpHz.coerceIn(60.0, 14000.0) / SAMPLE_RATE)).toFloat()
            val aHp = exp(-TWO_PI * hpHz.coerceIn(20.0, 6000.0) / SAMPLE_RATE).toFloat()
            hp = aHp * (hp + input - prevX)
            prevX = input
            lp1 += aLp * (hp - lp1)
            lp2 += aLp * (lp1 - lp2)
            return lp2
        }
    }

    /** Physical Karplus-Strong plucked string with soft felt excitation */
    private class KarplusVoice(freqHz: Double, brightness: Float, private val decay: Float, rng: FastRng) {
        private val len = (SAMPLE_RATE / freqHz.coerceIn(65.0, 3800.0)).toInt().coerceIn(10, 1800)
        private val buf = FloatArray(len)
        private var idx = 0

        init {
            var smooth = 0f
            val lpA = brightness.coerceIn(0.08f, 0.72f)
            for (i in 0 until len) {
                val u = i.toDouble() / len
                val exc = (rng.nextPink() * 0.65f + sin(TWO_PI * u).toFloat() * 0.55f)
                smooth += lpA * (exc - smooth)
                buf[i] = smooth
            }
        }

        fun step(): Float {
            val cur = buf[idx]
            val next = buf[(idx + 1) % len]
            val filtered = 0.5f * (cur + next) * decay
            buf[idx] = filtered
            if (++idx >= len) idx = 0
            return cur
        }
    }

    private class DampedComb(size: Int, private val feedback: Float, private val damp: Float) {
        private val buf = FloatArray(size); private var idx = 0; private var store = 0f
        fun process(input: Float): Float {
            val out = buf[idx]
            store = out * (1f - damp) + store * damp
            buf[idx] = input + store * feedback
            if (++idx >= buf.size) idx = 0
            return out
        }
    }

    private class Allpass(size: Int, private val feedback: Float = 0.5f) {
        private val buf = FloatArray(size); private var idx = 0
        fun process(input: Float): Float {
            val bufOut = buf[idx]; val out = -input + bufOut
            buf[idx] = input + bufOut * feedback
            if (++idx >= buf.size) idx = 0
            return out
        }
    }

    private fun reverbMultiplier(reverbMode: String): Float = when (reverbMode.trim().lowercase()) {
        "none", "dry" -> 0f
        "hall", "cathedral" -> 1.75f
        "underwater" -> 1.45f
        else -> 1.0f // 'room' default
    }

    fun synthesizeSingleSfxPcm(
        context: Context,
        sfx: String,
        pitch: Float = 1.0f,
        pan: Float = 0.0f,
        reverb: String = "room"
    ): ByteArray {
        val durFrames = (1.6 * SAMPLE_RATE).toInt()
        val dry = FloatArray(durFrames * CHANNELS)
        val rev = FloatArray(durFrames * CHANNELS)
        val cache = HashMap<String, WavSample?>()
        val customOrAsset = loadExternalSfx(context, sfx, cache)
        val revMult = reverbMultiplier(reverb)
        val underwater = reverb.trim().equals("underwater", true)
        if (customOrAsset != null) {
            mixWavSample(dry, rev, durFrames, 0, customOrAsset, 0.92f, pitch, pan, 0.16f * revMult, underwater)
        } else {
            renderAcousticSfx(
                dry, rev, durFrames, 0, sfx, 0.90f, pitch, pan,
                FastRng(sfx.hashCode() * 31 + 7), revMult, underwater
            )
        }
        return masterToPcm16(dry, rev, null, durFrames, 1f, false)
    }

    fun synthesizeAmbiencePreviewPcm(ambience: String): ByteArray {
        if (ambience == "none") return ByteArray(0)
        val durSec = 3.8
        val totalFrames = (durSec * SAMPLE_RATE).toInt()
        val dry = FloatArray(totalFrames * CHANNELS)
        val rev = FloatArray(totalFrames * CHANNELS)
        renderAmbience(dry, rev, totalFrames, durSec, ambience, 0.58f, FastRng(ambience.hashCode() + 42))
        return masterToPcm16(dry, rev, null, totalFrames, 1f, true)
    }

    fun synthesizeBgmPreviewPcm(preset: String): ByteArray {
        if (preset == "none" || preset.isBlank()) return ByteArray(0)
        val durSec = 4.2
        val totalFrames = (durSec * SAMPLE_RATE).toInt()
        val dry = FloatArray(totalFrames * CHANNELS)
        val rev = FloatArray(totalFrames * CHANNELS)
        renderProceduralBgm(dry, rev, totalFrames, durSec, preset, 0.64f, FastRng(preset.hashCode() + 99))
        return masterToPcm16(dry, rev, null, totalFrames, 1f, true)
    }

    fun getAudioDurationSeconds(context: Context, uriString: String): Int? {
        if (uriString.isBlank()) return null
        val uri = runCatching { Uri.parse(uriString) }.getOrNull() ?: return null
        val retrieverMs = runCatching {
            val mmr = android.media.MediaMetadataRetriever()
            try {
                mmr.setDataSource(context, uri)
                mmr.extractMetadata(android.media.MediaMetadataRetriever.METADATA_KEY_DURATION)?.toLongOrNull()
            } finally {
                runCatching { mmr.release() }
            }
        }.getOrNull()
        if (retrieverMs != null && retrieverMs > 0L) {
            return kotlin.math.ceil(retrieverMs / 1000.0).toInt().coerceIn(1, 180)
        }
        return runCatching {
            context.contentResolver.openFileDescriptor(uri, "r")?.use { pfd ->
                val extractor = MediaExtractor()
                try {
                    extractor.setDataSource(pfd.fileDescriptor)
                    for (i in 0 until extractor.trackCount) {
                        val f = extractor.getTrackFormat(i)
                        val mime = f.getString(MediaFormat.KEY_MIME) ?: continue
                        if (mime.startsWith("audio/") && f.containsKey(MediaFormat.KEY_DURATION)) {
                            val durUs = f.getLong(MediaFormat.KEY_DURATION)
                            if (durUs > 0L) {
                                return@use kotlin.math.ceil(durUs / 1_000_000.0).toInt().coerceIn(1, 180)
                            }
                        }
                    }
                    null
                } finally {
                    runCatching { extractor.release() }
                }
            }
        }.getOrNull()
    }

    fun synthesizeAndEncode(
        context: Context,
        durationSeconds: Int,
        seed: Int,
        config: StudioAudioConfig,
        sfxMasterGain: Float = 1.0f,
        ambienceMasterGain: Float = 0.85f,
        voiceoverUri: String = "",
        voiceoverGain: Float = 1.0f,
        voiceoverOffsetSec: Float = 0.0f,
        bgmPreset: String = "none",
        bgmUri: String = "",
        bgmGain: Float = 0.75f,
        bgmLoop: Boolean = true,
        autoDucking: Boolean = true,
        duckingStrength: Float = 0.65f,
        isCancelled: () -> Boolean = { false }
    ): EncodedAudioTrack {
        val dur = durationSeconds.coerceIn(1, 180)
        val totalFrames = dur * SAMPLE_RATE

        // Track 1: Voiceover (VO) wrapped in StreamingPcmSource (avoids extra full-duration shifted copy)
        val voSource: StreamingPcmSource? = if (voiceoverUri.isNotBlank() && voiceoverGain > 0.01f) {
            val rawVo = decodeAudioUri(context, voiceoverUri, totalFrames)
                ?: throw IllegalStateException("File voiceover tidak dapat didekode.")
            val offsetFrames = (voiceoverOffsetSec.coerceIn(0f, 180f) * SAMPLE_RATE).toInt()
            ArrayStreamingPcmSource(
                samples = rawVo,
                channels = CHANNELS,
                offsetFrames = offsetFrames,
                loop = false,
                gain = voiceoverGain.coerceIn(0f, 2.0f)
            )
        } else null

        // Track 2: External BGM source OR streaming procedural BGM generator
        val effBgmPreset = if (bgmPreset != "none" && bgmPreset.isNotBlank()) bgmPreset else config.bgmPreset
        val effBgmVol = (config.bgmVolume * bgmGain).coerceIn(0f, 1.2f)
        val bedGenerators = mutableListOf<StreamingBedGenerator>()
        val bgmSource: StreamingPcmSource? = if (bgmUri.isNotBlank() && bgmGain > 0.005f) {
            val rawBgm = decodeAudioUri(context, bgmUri, totalFrames)
                ?: throw IllegalStateException("File BGM tidak dapat didekode.")
            val trimmedBgm = if (bgmLoop) trimTrailingSilenceForLoop(rawBgm, totalFrames) else rawBgm
            ArrayStreamingPcmSource(
                samples = trimmedBgm,
                channels = CHANNELS,
                offsetFrames = 0,
                loop = bgmLoop,
                gain = bgmGain.coerceIn(0f, 1.4f)
            )
        } else {
            if (effBgmPreset != "none" && effBgmVol > 0.005f) {
                bedGenerators += createStreamingProceduralBgmGenerator(
                    durSec = dur.toDouble(),
                    preset = effBgmPreset,
                    vol = effBgmVol,
                    seed = seed * 53 + 11
                )
            }
            null
        }

        // Track 4: Streaming Ambience Bed generator
        val effAmbVol = (config.ambienceVolume * ambienceMasterGain).coerceIn(0f, 1.2f)
        if (config.ambience != "none" && effAmbVol > 0.005f) {
            bedGenerators += createStreamingAmbienceGenerator(
                durSec = dur.toDouble(),
                type = config.ambience,
                vol = effAmbVol,
                seed = seed * 31 + 17
            )
        }

        // Track 3: Lazy chunk-scoped SFX cue windows (evicted as soon as chunk cursor passes them)
        val sfxProvider = createLazySfxWindowProvider(
            context = context,
            durSec = dur.toDouble(),
            totalFrames = totalFrames,
            seed = seed,
            config = config,
            sfxMasterGain = sfxMasterGain
        )

        val mixer = StreamingAudioMixer(
            sampleRate = SAMPLE_RATE,
            chunkFrames = StreamingAudioMixer.DEFAULT_CHUNK_FRAMES,
            edgeFade = true,
            autoDucking = autoDucking,
            duckingStrength = duckingStrength
        )
        return mixer.encodeStreamingToAac(
            totalFrames = totalFrames,
            bitRate = BIT_RATE,
            voiceover = voSource,
            bgmSource = bgmSource,
            bedGenerators = bedGenerators,
            sfxWindowProvider = sfxProvider,
            isCancelled = isCancelled
        )
    }

    data class MasteredEncodedAudioResult(
        val encodedTrack: EncodedAudioTrack,
        val masteringResult: MasteringResult,
        val duckingCurve: DuckingCurveDocument?,
        val syncSchedule: AudioVideoSyncEngine.AacSyncSchedule,
        val omittedStems: List<AudioVideoSyncEngine.OmittedAudioStemRecord>
    )

    /**
     * Phase 4 Audio-First Director mastering & AAC encoding pipeline.
     *
     * Connects:
     * 1. Canonical BGM ducking curve ([AudioDuckingEngine]) — shared with preview & timeline
     * 2. Offline -14 LUFS / -1.0 dBTP mastering bus ([LoudnessMasterProcessor])
     * 3. Rational sample-index AAC-LC frame-boundary & priming schedule ([AudioVideoSyncEngine])
     *
     * Existing [synthesizeAndEncode] remains 100% unchanged for legacy v11.5 projects.
     */
    fun synthesizeMasteredAndEncode(
        context: Context,
        durationSeconds: Int,
        seed: Int,
        config: StudioAudioConfig,
        projectId: String = "",
        requestId: String? = null,
        sfxMasterGain: Float = 1.0f,
        ambienceMasterGain: Float = 0.85f,
        voiceoverUri: String = "",
        voiceoverGain: Float = 1.0f,
        voiceoverOffsetSec: Float = 0.0f,
        bgmPreset: String = "none",
        bgmUri: String = "",
        bgmGain: Float = 0.75f,
        bgmLoop: Boolean = true,
        duckingSettings: DuckingSettings = DuckingSettings(),
        precomputedDuckingCurve: DuckingCurveDocument? = null,
        masteringConfig: MasteringConfig = MasteringConfig(),
        onEvent: ((AudioEventV12) -> Unit)? = null,
        isCancelled: () -> Boolean = { false }
    ): MasteredEncodedAudioResult {
        if (isCancelled()) throw AudioVideoSyncEngine.AudioExportException.Interrupted()
        val dur = durationSeconds.coerceIn(1, 180)
        val totalFrames = dur * SAMPLE_RATE
        val omitted = mutableListOf<AudioVideoSyncEngine.OmittedAudioStemRecord>()

        // 1. Decode VO stem if configured
        val voPcm: FloatArray? = if (voiceoverUri.isNotBlank() && voiceoverGain > 0.01f) {
            decodeAudioUriWithOffsetAndLoop(context, voiceoverUri, totalFrames, voiceoverOffsetSec, false)
                ?: throw AudioVideoSyncEngine.AudioExportException.CorruptAudio(voiceoverUri, "Voiceover file could not be decoded.")
        } else {
            omitted += AudioVideoSyncEngine.OmittedAudioStemRecord("voiceover", "No voiceover configured or gain muted.")
            null
        }
        val voSource: StreamingPcmSource? = voPcm?.let {
            ArrayStreamingPcmSource(samples = it, channels = CHANNELS, offsetFrames = 0, loop = false, gain = voiceoverGain.coerceIn(0f, 2.0f))
        }

        // 2. Resolve canonical ducking curve (reuse precomputed curve when provided so preview === export)
        val duckingCurve: DuckingCurveDocument? = when {
            precomputedDuckingCurve != null -> precomputedDuckingCurve
            duckingSettings.enabled -> AudioDuckingEngine.generateDuckingCurve(
                projectId = projectId,
                voPcm = voPcm?.let { stereo ->
                    val mono = FloatArray(stereo.size / 2) { i -> 0.5f * (stereo[i * 2] + stereo[i * 2 + 1]) }
                    DecodedAudioPcm(SAMPLE_RATE, CHANNELS, mono, stereo, "vo_decoded")
                },
                totalDurationSec = dur.toDouble(),
                sampleRate = SAMPLE_RATE,
                settings = duckingSettings
            )
            else -> null
        }

        // 3. Build BGM + Ambience bed stem (un-ducked; LoudnessMasterProcessor applies canonical duckingCurve once)
        val effBgmPreset = if (bgmPreset != "none" && bgmPreset.isNotBlank()) bgmPreset else config.bgmPreset
        val effBgmVol = (config.bgmVolume * bgmGain).coerceIn(0f, 1.2f)
        val bgmStereo: FloatArray? = when {
            bgmUri.isNotBlank() && bgmGain > 0.005f -> {
                val rawBgm = decodeAudioUriWithOffsetAndLoop(context, bgmUri, totalFrames, 0f, bgmLoop)
                    ?: throw AudioVideoSyncEngine.AudioExportException.CorruptAudio(bgmUri, "BGM file could not be decoded.")
                for (i in rawBgm.indices) rawBgm[i] *= bgmGain.coerceIn(0f, 1.4f)
                rawBgm
            }
            effBgmPreset != "none" && effBgmVol > 0.005f -> {
                val dry = FloatArray(totalFrames * CHANNELS)
                val rev = FloatArray(totalFrames * CHANNELS)
                val gen = createStreamingProceduralBgmGenerator(dur.toDouble(), effBgmPreset, effBgmVol, seed * 53 + 11)
                gen.renderChunk(0, totalFrames, totalFrames, dry, rev)
                for (i in dry.indices) dry[i] += rev[i] * 0.25f
                dry
            }
            else -> {
                omitted += AudioVideoSyncEngine.OmittedAudioStemRecord("bgm", "No BGM URI or procedural BGM preset enabled.")
                null
            }
        }
        val bgmSource: StreamingPcmSource? = bgmStereo?.let {
            ArrayStreamingPcmSource(samples = it, channels = CHANNELS, offsetFrames = 0, loop = false, gain = 1.0f)
        }

        // 4. Ambience stem (foley/bed)
        val effAmbVol = (config.ambienceVolume * ambienceMasterGain).coerceIn(0f, 1.2f)
        val ambSource: StreamingPcmSource? = if (config.ambience != "none" && effAmbVol > 0.005f) {
            val dry = FloatArray(totalFrames * CHANNELS)
            val rev = FloatArray(totalFrames * CHANNELS)
            val gen = createStreamingAmbienceGenerator(dur.toDouble(), config.ambience, effAmbVol, seed * 31 + 17)
            gen.renderChunk(0, totalFrames, totalFrames, dry, rev)
            for (i in dry.indices) dry[i] += rev[i] * 0.25f
            ArrayStreamingPcmSource(samples = dry, channels = CHANNELS, offsetFrames = 0, loop = false, gain = 1.0f)
        } else {
            omitted += AudioVideoSyncEngine.OmittedAudioStemRecord("ambience", "Ambience bed disabled.")
            null
        }

        // 5. SFX stem
        val sfxSource: StreamingPcmSource? = if (sfxMasterGain > 0.005f && config.cues.isNotEmpty()) {
            val sfxBuf = FloatArray(totalFrames * CHANNELS)
            val sfxProvider = createLazySfxWindowProvider(context, dur.toDouble(), totalFrames, seed, config, sfxMasterGain)
            val windows = sfxProvider(0, totalFrames)
            for (w in windows) {
                for (f in 0 until w.frames) {
                    val dst = w.startFrame + f
                    if (dst in 0 until totalFrames) {
                        val sIdx = f * CHANNELS
                        val dIdx = dst * CHANNELS
                        sfxBuf[dIdx] += w.dryStereo[sIdx] + w.revStereo[sIdx] * 0.25f
                        sfxBuf[dIdx + 1] += w.dryStereo[sIdx + 1] + w.revStereo[sIdx + 1] * 0.25f
                    }
                }
            }
            ArrayStreamingPcmSource(samples = sfxBuf, channels = CHANNELS, offsetFrames = 0, loop = false, gain = 1.0f)
        } else {
            omitted += AudioVideoSyncEngine.OmittedAudioStemRecord("sfx", "No SFX cues configured or SFX gain muted.")
            null
        }

        if (isCancelled()) throw AudioVideoSyncEngine.AudioExportException.Interrupted()

        // 6. Run canonical offline -14 LUFS / -1.0 dBTP mastering bus
        val mastered = LoudnessMasterProcessor.masterStems(
            totalFrames = totalFrames,
            sampleRate = SAMPLE_RATE,
            voSource = voSource,
            bgmSource = bgmSource,
            sfxSource = sfxSource,
            foleySource = ambSource,
            duckingCurve = duckingCurve,
            config = masteringConfig,
            onEvent = onEvent,
            projectId = projectId,
            requestId = requestId
        )

        if (isCancelled()) throw AudioVideoSyncEngine.AudioExportException.Interrupted()

        // 7. Pad cleanly to AAC-LC 1024-sample frame boundary and compute rational A/V sync schedule
        val paddedStereo = AudioVideoSyncEngine.padStereoForAacBoundary(mastered.masteredStereoFloat)
        val paddedPcm16 = LoudnessMasterProcessor.floatStereoToPcm16(paddedStereo)
        val syncSchedule = AudioVideoSyncEngine.buildAacSyncSchedule(
            totalLogicalSamples = totalFrames.toLong(),
            sampleRate = SAMPLE_RATE,
            channels = CHANNELS
        )

        val encodedTrack = try {
            encodePcmToAac(paddedPcm16)
        } catch (e: Exception) {
            onEvent?.invoke(AudioEventV12.MasteringFailed(projectId, requestId, "E_AUDIO_ENCODER_FAILED", e.message ?: "AAC encode failed"))
            throw AudioVideoSyncEngine.AudioExportException.EncoderFailure(e.message ?: "AAC encode failed", e)
        }

        return MasteredEncodedAudioResult(
            encodedTrack = encodedTrack,
            masteringResult = mastered.result,
            duckingCurve = duckingCurve,
            syncSchedule = syncSchedule,
            omittedStems = omitted
        )
    }

    private fun trimTrailingSilenceForLoop(raw: FloatArray, totalFrames: Int): FloatArray {
        var lastNonZero = totalFrames - 1
        while (lastNonZero > 2000 && abs(raw[lastNonZero * 2]) < 0.0002f && abs(raw[lastNonZero * 2 + 1]) < 0.0002f) {
            lastNonZero--
        }
        val activeFrames = (lastNonZero + 1).coerceIn(2048, totalFrames)
        return if (activeFrames == totalFrames) raw else raw.copyOf(activeFrames * CHANNELS)
    }

    private data class ScheduledCueDescriptor(
        val idx: Int,
        val startFrame: Int,
        val resolvedSfx: String,
        val pan: Float,
        val gain: Float,
        val pitch: Float,
        val revMult: Float,
        val underwater: Boolean,
        val isImpact: Boolean
    )

    private fun createLazySfxWindowProvider(
        context: Context,
        durSec: Double,
        totalFrames: Int,
        seed: Int,
        config: StudioAudioConfig,
        sfxMasterGain: Float
    ): (Int, Int) -> List<StreamingSfxWindow> {
        if (sfxMasterGain <= 0.005f || config.cues.isEmpty()) {
            return { _, _ -> emptyList() }
        }
        val cues = config.cues.mapIndexedNotNull { idx, cue ->
            val timeSec = if (cue.atProgress != null) cue.atProgress * durSec else cue.atSeconds
            val startFrame = (timeSec * SAMPLE_RATE).toInt()
            if (startFrame !in 0 until totalFrames) return@mapIndexedNotNull null
            val resolvedSfx = SfxCatalog.resolveAlias(cue.sfx)
            val pan = if (abs(cue.pan) > 0.001f) cue.pan.coerceIn(-1f, 1f) else ((idx % 3) - 1) * 0.10f
            val gain = (cue.gain * sfxMasterGain).coerceIn(0f, 1.5f)
            ScheduledCueDescriptor(
                idx = idx,
                startFrame = startFrame,
                resolvedSfx = resolvedSfx,
                pan = pan,
                gain = gain,
                pitch = cue.pitch,
                revMult = reverbMultiplier(cue.reverb),
                underwater = cue.reverb.trim().equals("underwater", true),
                isImpact = SfxCatalog.isImpactSfx(cue.sfx)
            )
        }.sortedBy { it.startFrame }

        val wavCache = HashMap<String, WavSample?>()
        val activeWindows = mutableListOf<StreamingSfxWindow>()
        var nextIdx = 0
        val maxAcousticCueFrames = (1.65 * SAMPLE_RATE).toInt()

        return { chunkStartFrame, chunkEndExclusive ->
            // Evict completed cue windows immediately to keep working memory bounded
            activeWindows.removeAll { it.endFrameExclusive <= chunkStartFrame }

            while (nextIdx < cues.size && cues[nextIdx].startFrame < chunkEndExclusive) {
                val c = cues[nextIdx++]
                val remaining = (totalFrames - c.startFrame).coerceAtLeast(1)
                val customOrAsset = loadExternalSfx(context, c.resolvedSfx, wavCache)
                val cueFrames = if (customOrAsset != null) {
                    val step = (customOrAsset.sampleRate.toDouble() / SAMPLE_RATE.toDouble()) *
                        c.pitch.toDouble().coerceIn(0.4, 2.5)
                    val estimated = ((customOrAsset.frames / step.coerceAtLeast(0.1)).toInt() + 16)
                        .coerceIn(64, maxAcousticCueFrames * 2)
                    min(remaining, estimated)
                } else {
                    min(remaining, maxAcousticCueFrames)
                }
                val cueDry = FloatArray(cueFrames * CHANNELS)
                val cueRev = FloatArray(cueFrames * CHANNELS)
                if (customOrAsset != null) {
                    mixWavSample(cueDry, cueRev, cueFrames, 0, customOrAsset, c.gain, c.pitch, c.pan, 0.14f * c.revMult, c.underwater)
                } else {
                    val cueRng = FastRng(seed * 131 + c.idx * 977 + c.resolvedSfx.hashCode())
                    renderAcousticSfx(cueDry, cueRev, cueFrames, 0, c.resolvedSfx, c.gain, c.pitch, c.pan, cueRng, c.revMult, c.underwater)
                }
                activeWindows += StreamingSfxWindow(
                    startFrame = c.startFrame,
                    frames = cueFrames,
                    dryStereo = cueDry,
                    revStereo = cueRev,
                    isImpact = c.isImpact,
                    impactGain = c.gain.coerceAtMost(1f)
                )
            }
            activeWindows
        }
    }

    /**
     * Stateful chunk-streaming procedural BGM generator (identical sonic architecture to
     * [renderProceduralBgm] with O(1) memory per chunk across arbitrary durations up to 180s).
     */
    internal fun createStreamingProceduralBgmGenerator(
        durSec: Double,
        preset: String,
        vol: Float,
        seed: Int
    ): StreamingBedGenerator {
        val bpm = when (preset) {
            "lofi_warm_piano" -> 84.0
            "editorial_minimal_pad" -> 108.0
            "upbeat_explainer_marimba" -> 116.0
            "dark_suspense_pulse" -> 96.0
            "cinematic_emotional_strings" -> 78.0
            "playful_toon_plucks" -> 120.0
            else -> 100.0
        }
        val beatSec = 60.0 / bpm
        val barSec = beatSec * 4.0
        val introSec = min(1.2, durSec * 0.15)
        val outroSec = min(2.0, durSec * 0.24)
        val prog: Array<DoubleArray> = when (preset) {
            "dark_suspense_pulse" -> arrayOf(
                doubleArrayOf(55.00, 110.00, 130.81, 164.81),
                doubleArrayOf(51.91, 103.83, 130.81, 155.56),
                doubleArrayOf(43.65, 87.31, 130.81, 164.81),
                doubleArrayOf(49.00, 98.00, 123.47, 146.83)
            )
            "upbeat_explainer_marimba", "playful_toon_plucks" -> arrayOf(
                doubleArrayOf(261.63, 329.63, 392.00, 523.25),
                doubleArrayOf(196.00, 246.94, 293.66, 392.00),
                doubleArrayOf(220.00, 261.63, 329.63, 440.00),
                doubleArrayOf(174.61, 220.00, 261.63, 349.23)
            )
            "cinematic_emotional_strings" -> arrayOf(
                doubleArrayOf(110.00, 164.81, 220.00, 261.63),
                doubleArrayOf(87.31, 130.81, 174.61, 261.63),
                doubleArrayOf(130.81, 196.00, 261.63, 329.63),
                doubleArrayOf(98.00, 146.83, 196.00, 246.94)
            )
            else -> arrayOf(
                doubleArrayOf(130.81, 164.81, 196.00, 246.94),
                doubleArrayOf(110.00, 164.81, 196.00, 261.63),
                doubleArrayOf(87.31, 130.81, 164.81, 220.00),
                doubleArrayOf(98.00, 146.83, 196.00, 246.94)
            )
        }

        class ActivePluck(
            val startFrame: Int,
            val endFrame: Int,
            val voice: KarplusVoice,
            val noteGain: Float,
            val panSide: Float
        )

        val stepDiv = if (preset == "upbeat_explainer_marimba" || preset == "playful_toon_plucks") 2.0 else 1.0
        val stepSec = beatSec / stepDiv
        val activeEnd = max(0.5, durSec - outroSec * 0.75)
        val noteFrames = (0.42 * SAMPLE_RATE).toInt()
        val resolveStartFrame = ((durSec - outroSec).coerceAtLeast(0.2) * SAMPLE_RATE).toInt()
        val resolveDurFrames = (outroSec * SAMPLE_RATE).toInt()

        var nextStepT = 0.08
        var nextStepIdx = 0
        val activePlucks = mutableListOf<ActivePluck>()
        var resolveVoices: List<KarplusVoice>? = null
        val rng = FastRng(seed)
        val padLpL = SilkyAirFilter()
        val padLpR = SilkyAirFilter()
        var subPh = 0.0

        return StreamingBedGenerator { chunkStartFrame, chunkFrames, totalFrames, dry, rev ->
            val chunkEnd = chunkStartFrame + chunkFrames

            // Spawn plucks starting in this chunk
            while (nextStepT < activeEnd) {
                val sf = (nextStepT * SAMPLE_RATE).toInt()
                if (sf >= chunkEnd) break
                val bar = ((nextStepT / barSec).toInt()) % prog.size
                val chord = prog[bar]
                val noteMult = when (preset) {
                    "upbeat_explainer_marimba", "playful_toon_plucks" -> 2.0
                    "editorial_minimal_pad" -> 1.5
                    else -> 1.0
                }
                val noteHz = chord[nextStepIdx % chord.size] * noteMult
                val noteRng = FastRng(nextStepIdx * 103 + preset.hashCode())
                val bright = if (preset == "playful_toon_plucks") 0.34f else 0.22f
                val decay = if (preset == "playful_toon_plucks") 0.991f else 0.996f
                val accent = if (nextStepIdx % 4 == 0) 0.30f else 0.19f
                val panSide = 0.84f + (nextStepIdx % 3) * 0.16f
                activePlucks += ActivePluck(
                    startFrame = sf,
                    endFrame = sf + noteFrames,
                    voice = KarplusVoice(noteHz, bright, decay, noteRng),
                    noteGain = vol * accent,
                    panSide = panSide
                )
                nextStepT += stepSec
                nextStepIdx++
            }

            if (resolveVoices == null && chunkEnd > resolveStartFrame && resolveStartFrame in 0 until totalFrames) {
                resolveVoices = prog[0].map { KarplusVoice(it * 2.0, 0.25f, 0.9982f, rng) }
            }

            for (i in 0 until chunkFrames) {
                val gf = chunkStartFrame + i
                val t = gf.toDouble() / SAMPLE_RATE
                val base = i * CHANNELS

                // 1. Active melodic plucks
                var pDryL = 0f; var pDryR = 0f
                var pRevL = 0f; var pRevR = 0f
                for (p in activePlucks) {
                    if (gf in p.startFrame until p.endFrame) {
                        val dt = (gf - p.startFrame).toDouble() / SAMPLE_RATE
                        val env = min(1.0, dt / 0.006) * exp(-dt * 5.8)
                        val s = p.voice.step() * env.toFloat() * p.noteGain
                        val sL = s * p.panSide
                        val sR = s * (2f - p.panSide)
                        pDryL += sL; pDryR += sR
                        pRevL += sL * 0.56f; pRevR += sR * 0.56f
                    }
                }

                // 2. Outro chord resolve
                val rVoices = resolveVoices
                if (rVoices != null && gf >= resolveStartFrame && gf < resolveStartFrame + resolveDurFrames) {
                    val dt = (gf - resolveStartFrame).toDouble() / SAMPLE_RATE
                    val env = min(1.0, dt / 0.015) * exp(-dt * 1.8)
                    var sum = 0f
                    for (v in rVoices) sum += v.step()
                    val s = sum * 0.22f * env.toFloat() * vol
                    pDryL += s; pDryR += s
                    pRevL += s * 0.82f; pRevR += s * 0.82f
                }

                // 3. Harmonic pad + soft rhythmic kick
                val eIn = if (t < introSec) (t / introSec).pow(1.3) else 1.0
                val eOut = if (t > durSec - outroSec) max(0.0, (durSec - t) / outroSec).pow(1.4) else 1.0
                val env = (eIn * eOut).toFloat() * vol * 0.62f

                val barFloat = t / barSec
                val barIdx = barFloat.toInt() % prog.size
                val nextIdx = (barIdx + 1) % prog.size
                val barPos = barFloat - barFloat.toInt()
                val xfade = if (barPos > 0.78) ((barPos - 0.78) / 0.22).coerceIn(0.0, 1.0) else 0.0
                val wA = cos(xfade * PI * 0.5).toFloat()
                val wB = sin(xfade * PI * 0.5).toFloat()

                var l = 0f; var r = 0f
                val cA = prog[barIdx]; val cB = prog[nextIdx]
                for (k in cA.indices) {
                    val wk = 0.20f / (1f + k * 0.26f)
                    val fA = cA[k]; val fB = cB[k]
                    val sAL = (sin(TWO_PI * fA * t) + sin(TWO_PI * fA * 2.0 * t) * 0.14).toFloat()
                    val sAR = (sin(TWO_PI * fA * 1.002 * t + 0.4) + sin(TWO_PI * fA * 2.004 * t) * 0.14).toFloat()
                    val sBL = if (xfade > 0.001) sin(TWO_PI * fB * t).toFloat() else 0f
                    val sBR = if (xfade > 0.001) sin(TWO_PI * fB * 1.002 * t + 0.4).toFloat() else 0f
                    l += (sAL * wA + sBL * wB) * wk
                    r += (sAR * wA + sBR * wB) * wk
                }
                val cut = if (preset == "dark_suspense_pulse") 340.0 else 780.0
                l = padLpL.step(l, cut, 42.0)
                r = padLpR.step(r, cut, 42.0)

                val beatPos = (t / beatSec) % 1.0
                val kEnv = exp(-beatPos * 12.0).toFloat()
                subPh += TWO_PI * (48.0 + 26.0 * exp(-beatPos * 26.0)) / SAMPLE_RATE
                val kick = sin(subPh).toFloat() * kEnv * (if (preset == "cinematic_emotional_strings") 0.12f else 0.26f)
                val padL = (l * 0.78f + kick) * env
                val padR = (r * 0.78f + kick) * env

                dry[base] += pDryL + padL
                dry[base + 1] += pDryR + padR
                rev[base] += pRevL + padL * 0.54f
                rev[base + 1] += pRevR + padR * 0.54f
            }

            activePlucks.removeAll { it.endFrame <= chunkEnd }
        }
    }

    /**
     * Stateful chunk-streaming ambience bed generator (O(1) memory per chunk across up to 180s).
     */
    internal fun createStreamingAmbienceGenerator(
        durSec: Double,
        type: String,
        vol: Float,
        seed: Int
    ): StreamingBedGenerator {
        val fadeIn = min(0.55, durSec * 0.16)
        val fadeOut = min(0.80, durSec * 0.22)
        val padLpL = SilkyAirFilter(); val padLpR = SilkyAirFilter()
        val airL = SilkyAirFilter(); val airR = SilkyAirFilter()
        val rng = FastRng(seed)

        val prog: Array<DoubleArray> = when (type) {
            "dark_cinema", "deep_space", "dark_cinema_drone", "heavy_thunder_rumble" -> arrayOf(
                doubleArrayOf(55.00, 82.41, 110.00, 164.81),
                doubleArrayOf(49.00, 73.42, 98.00, 146.83),
                doubleArrayOf(43.65, 65.41, 87.31, 130.81),
                doubleArrayOf(49.00, 73.42, 98.00, 164.81)
            )
            "lofi_garden", "acoustic_studio" -> arrayOf(
                doubleArrayOf(130.81, 164.81, 196.00, 246.94),
                doubleArrayOf(110.00, 164.81, 196.00, 261.63),
                doubleArrayOf(87.31, 130.81, 164.81, 220.00),
                doubleArrayOf(98.00, 146.83, 196.00, 246.94)
            )
            "documentary_pulse", "tech_minimal" -> arrayOf(
                doubleArrayOf(146.83, 220.00, 293.66, 329.63),
                doubleArrayOf(123.47, 185.00, 246.94, 293.66),
                doubleArrayOf(98.00, 146.83, 196.00, 246.94),
                doubleArrayOf(110.00, 164.81, 220.00, 277.18)
            )
            "ios_glass_chimes", "warm_editorial_hum" -> arrayOf(
                doubleArrayOf(196.00, 246.94, 293.66, 369.99),
                doubleArrayOf(164.81, 246.94, 293.66, 392.00),
                doubleArrayOf(130.81, 196.00, 246.94, 293.66),
                doubleArrayOf(146.83, 220.00, 293.66, 369.99)
            )
            "room_tone", "warm_room_tone", "soft_wind", "soil_nature", "night_rain", "soft_rain", "underwater_bubbles", "night_crickets" -> arrayOf(
                doubleArrayOf(65.41, 98.00, 130.81, 196.00),
                doubleArrayOf(65.41, 98.00, 146.83, 196.00),
                doubleArrayOf(65.41, 98.00, 130.81, 164.81),
                doubleArrayOf(65.41, 98.00, 130.81, 196.00)
            )
            else -> arrayOf(
                doubleArrayOf(130.81, 196.00, 246.94, 293.66),
                doubleArrayOf(110.00, 164.81, 246.94, 261.63),
                doubleArrayOf(87.31, 130.81, 196.00, 220.00),
                doubleArrayOf(98.00, 146.83, 196.00, 246.94)
            )
        }

        class ActiveAmbPluck(
            val startFrame: Int,
            val endFrame: Int,
            val voice: KarplusVoice,
            val noteGain: Float,
            val panSide: Float
        )

        val barSec = 2.4
        var subPh = 0.0
        val hasPlucks = type == "documentary_pulse" || type == "lofi_garden" || type == "tech_minimal" || type == "acoustic_studio"
        val pluckStepSec = 60.0 / (if (type == "documentary_pulse") 106.0 else 86.0) / 2.0
        val pluckDurFrames = (0.38 * SAMPLE_RATE).toInt()
        var nextPluckT = 0.15
        var nextPluckIdx = 0
        val activePlucks = mutableListOf<ActiveAmbPluck>()

        return StreamingBedGenerator { chunkStartFrame, chunkFrames, _, dry, rev ->
            val chunkEnd = chunkStartFrame + chunkFrames
            if (hasPlucks) {
                while (nextPluckT < durSec - 0.5) {
                    val sf = (nextPluckT * SAMPLE_RATE).toInt()
                    if (sf >= chunkEnd) break
                    val bar = ((nextPluckT / barSec).toInt()) % prog.size
                    val chord = prog[bar]
                    val noteHz = chord[nextPluckIdx % chord.size] * (if (type == "documentary_pulse") 2.0 else 1.0)
                    val noteRng = FastRng(nextPluckIdx * 97 + type.hashCode())
                    activePlucks += ActiveAmbPluck(
                        startFrame = sf,
                        endFrame = sf + pluckDurFrames,
                        voice = KarplusVoice(noteHz, if (type == "documentary_pulse") 0.22f else 0.18f, 0.994f, noteRng),
                        noteGain = vol * (if (nextPluckIdx % 2 == 0) 0.26f else 0.16f),
                        panSide = if (nextPluckIdx % 2 == 0) 0.85f else 1.15f
                    )
                    nextPluckT += pluckStepSec
                    nextPluckIdx++
                }
            }

            for (i in 0 until chunkFrames) {
                val gf = chunkStartFrame + i
                val t = gf.toDouble() / SAMPLE_RATE
                val base = i * CHANNELS

                var pDryL = 0f; var pDryR = 0f
                var pRevL = 0f; var pRevR = 0f
                if (activePlucks.isNotEmpty()) {
                    for (p in activePlucks) {
                        if (gf in p.startFrame until p.endFrame) {
                            val dt = (gf - p.startFrame).toDouble() / SAMPLE_RATE
                            val env = min(1.0, dt / 0.008) * exp(-dt * 6.5)
                            val s = p.voice.step() * env.toFloat() * p.noteGain
                            val sL = s * p.panSide
                            val sR = s * (2f - p.panSide)
                            pDryL += sL; pDryR += sR
                            pRevL += sL * 0.52f; pRevR += sR * 0.52f
                        }
                    }
                }

                val eIn = if (t < fadeIn) (t / fadeIn).pow(1.4) else 1.0
                val eOut = if (t > durSec - fadeOut) max(0.0, (durSec - t) / fadeOut).pow(1.4) else 1.0
                val env = (eIn * eOut).toFloat() * vol * 0.72f

                val barFloat = t / barSec
                val barIdx = barFloat.toInt() % prog.size
                val nextIdx = (barIdx + 1) % prog.size
                val barPos = barFloat - barFloat.toInt()
                val xfade = if (barPos > 0.76) ((barPos - 0.76) / 0.24).coerceIn(0.0, 1.0) else 0.0
                val wA = cos(xfade * PI * 0.5).toFloat()
                val wB = sin(xfade * PI * 0.5).toFloat()

                var l = 0f; var r = 0f
                val cA = prog[barIdx]; val cB = prog[nextIdx]
                for (k in cA.indices) {
                    val wk = 0.22f / (1f + k * 0.25f)
                    val fA = cA[k]; val fB = cB[k]
                    val sAL = (sin(TWO_PI * fA * t) + sin(TWO_PI * fA * 2.0 * t) * 0.12).toFloat()
                    val sAR = (sin(TWO_PI * fA * 1.0024 * t + 0.5) + sin(TWO_PI * fA * 2.0048 * t) * 0.12).toFloat()
                    val sBL = if (xfade > 0.001) (sin(TWO_PI * fB * t) + sin(TWO_PI * fB * 2.0 * t) * 0.12).toFloat() else 0f
                    val sBR = if (xfade > 0.001) (sin(TWO_PI * fB * 1.0024 * t + 0.5) + sin(TWO_PI * fB * 2.0048 * t) * 0.12).toFloat() else 0f
                    l += (sAL * wA + sBL * wB) * wk
                    r += (sAR * wA + sBR * wB) * wk
                }

                val cut = when (type) {
                    "dark_cinema", "dark_cinema_drone", "underwater_bubbles" -> 260.0 + 110.0 * sin(TWO_PI * 0.12 * t)
                    "ios_glass_chimes" -> 1100.0 + 320.0 * sin(TWO_PI * 0.16 * t)
                    else -> 640.0 + 220.0 * sin(TWO_PI * 0.14 * t)
                }
                l = padLpL.step(l, cut, 40.0)
                r = padLpR.step(r, cut, 40.0)

                when (type) {
                    "botanical_air", "forest_air", "soft_wind" -> {
                        val br = 0.45f + 0.55f * sin(TWO_PI * 0.14 * t).toFloat()
                        l += airL.step(rng.nextPink(), 540.0 + 240.0 * br, 160.0) * 0.20f * br
                        r += airR.step(rng.nextPink(), 580.0 + 240.0 * br, 160.0) * 0.20f * br
                    }
                    "soft_rain", "night_rain" -> {
                        val rainL = airL.step(rng.nextPink(), 2400.0, 380.0) * 0.18f
                        val rainR = airR.step(rng.nextPink(), 2500.0, 380.0) * 0.18f
                        l += rainL; r += rainR
                    }
                    "heavy_thunder_rumble" -> {
                        val rumble = airL.step(rng.nextPink(), 160.0, 25.0) * (0.35f + 0.30f * abs(sin(TWO_PI * 0.28 * t)).toFloat())
                        l += rumble; r += rumble
                    }
                    "underwater_bubbles" -> {
                        val flow = airL.step(rng.nextPink(), 340.0 + 120.0 * sin(TWO_PI * 0.35 * t), 45.0) * 0.26f
                        l += flow; r += flow
                    }
                    "night_crickets" -> {
                        val chirpGate = max(0.0, sin(TWO_PI * 2.2 * t)) * max(0.0, sin(TWO_PI * 18.0 * t))
                        val chirp = (sin(TWO_PI * 3950.0 * t) * chirpGate).toFloat() * 0.045f
                        l += chirp; r += chirp * 0.9f
                    }
                    "lofi_garden", "warm_room_tone", "room_tone" -> {
                        val dust = airL.step(rng.nextPink(), 2600.0, 900.0) * 0.035f
                        l += dust; r += dust
                    }
                    "keynote_pulse", "apple_keynote_minimal", "minimal_pulse" -> {
                        val bpm = if (type == "minimal_pulse") 108.0 else 112.0
                        val pos = (t * bpm / 60.0) % 1.0
                        val kEnv = exp(-pos * 13.0).toFloat()
                        subPh += TWO_PI * (50.0 + 24.0 * exp(-pos * 28.0)) / SAMPLE_RATE
                        val sub = sin(subPh).toFloat() * kEnv * 0.28f
                        l = l * 0.74f + sub; r = r * 0.74f + sub
                    }
                    "dark_cinema", "dark_cinema_drone" -> {
                        subPh += TWO_PI * 41.2 / SAMPLE_RATE
                        val sub = sin(subPh).toFloat() * 0.24f
                        l += sub; r += sub
                    }
                }
                val ambL = l * env
                val ambR = r * env
                dry[base] += pDryL + ambL
                dry[base + 1] += pDryR + ambR
                rev[base] += pRevL + ambL * 0.58f
                rev[base + 1] += pRevR + ambR * 0.58f
            }

            activePlucks.removeAll { it.endFrame <= chunkEnd }
        }
    }

    /** Generates a lightweight visual waveform energy profile (0f..1f) for the Render Timeline UI. */
    fun computeTimelineWaveform(durationSeconds: Int, config: StudioAudioConfig, bars: Int = 56): List<Float> {
        val dur = durationSeconds.coerceIn(1, 180).toDouble()
        val hasBed = (config.ambience != "none" && config.ambienceVolume > 0.01f) || (config.bgmPreset != "none" && config.bgmVolume > 0.01f)
        val out = FloatArray(bars)
        for (i in 0 until bars) {
            val u = i.toDouble() / max(1, bars - 1)
            val base = if (hasBed) {
                (0.18 + 0.14 * abs(sin(u * PI * 6.0)) + 0.08 * abs(cos(u * PI * 11.0))) * max(config.ambienceVolume, config.bgmVolume).coerceIn(0.2f, 1f)
            } else 0.08
            out[i] = base.toFloat()
        }
        config.cues.forEach { cue ->
            val sec = if (cue.atProgress != null) cue.atProgress * dur else cue.atSeconds
            val pos = ((sec / dur) * (bars - 1)).toInt().coerceIn(0, bars - 1)
            val impactBoost = if (SfxCatalog.isImpactSfx(cue.sfx)) 0.95f else 0.68f
            val peak = (impactBoost * cue.gain.coerceIn(0.3f, 1.2f)).coerceIn(0.2f, 1f)
            for (d in -2..2) {
                val idx = pos + d
                if (idx in 0 until bars) {
                    val falloff = 1f - abs(d) * 0.30f
                    out[idx] = max(out[idx], peak * falloff)
                }
            }
        }
        return out.map { it.coerceIn(0.06f, 1f) }
    }

    /** Dual-Track Waveform (VO + BGM) for v4.0 Mini-NLE Timeline Track 2 */
    fun computeDualTimelineWaveform(
        durationSeconds: Int,
        config: StudioAudioConfig,
        hasVo: Boolean,
        hasBgm: Boolean,
        bars: Int = 64
    ): Pair<List<Float>, List<Float>> {
        val dur = durationSeconds.coerceIn(1, 180).toDouble()
        val voBars = FloatArray(bars)
        val bgmBars = FloatArray(bars)
        for (i in 0 until bars) {
            val u = i.toDouble() / max(1, bars - 1)
            val t = u * dur
            voBars[i] = if (hasVo) {
                val phrase = if ((t % 2.5) < 2.05) 1f else 0.18f
                ((0.22 + 0.56 * abs(sin(t * PI * 3.8)) + 0.20 * abs(cos(t * PI * 6.3))) * phrase).toFloat().coerceIn(0.08f, 1f)
            } else {
                (0.14 + 0.38 * abs(sin(t * PI * 3.4))).toFloat().coerceIn(0.08f, 0.72f)
            }
            bgmBars[i] = if (hasBgm || config.ambience != "none") {
                (0.24 + 0.42 * abs(sin(u * PI * 14.0)) + 0.22 * abs(cos(u * PI * 7.0))).toFloat().coerceIn(0.10f, 0.95f)
            } else {
                0.12f
            }
        }
        return voBars.toList() to bgmBars.toList()
    }

    /** Used by AudioEnvelopeAnalyzer for pre-decoding VO / BGM PCM */
    fun decodeAudioUriForAnalysis(
        context: Context,
        uriString: String,
        totalSamples: Int,
        offsetSec: Float = 0f,
        loop: Boolean = false
    ): FloatArray? = decodeAudioUriWithOffsetAndLoop(context, uriString, totalSamples, offsetSec, loop)

    private fun decodeAudioUriWithOffsetAndLoop(
        context: Context,
        uriString: String,
        totalFrames: Int,
        offsetSec: Float,
        loop: Boolean
    ): FloatArray? {
        val raw = decodeAudioUri(context, uriString, totalFrames) ?: return null
        val startOffsetFrames = (offsetSec.coerceIn(0f, 180f) * SAMPLE_RATE).toInt()
        if (startOffsetFrames == 0 && !loop) return raw

        val out = FloatArray(totalFrames * CHANNELS)
        // Find actual decoded active length if loop is requested
        var activeFrames = totalFrames
        if (loop) {
            var lastNonZero = totalFrames - 1
            while (lastNonZero > 2000 && abs(raw[lastNonZero * 2]) < 0.0002f && abs(raw[lastNonZero * 2 + 1]) < 0.0002f) {
                lastNonZero--
            }
            activeFrames = (lastNonZero + 1).coerceIn(2048, totalFrames)
        }
        for (dstFrame in startOffsetFrames until totalFrames) {
            val rel = dstFrame - startOffsetFrames
            val srcFrame = if (loop) (rel % activeFrames) else rel
            if (srcFrame >= totalFrames) break
            out[dstFrame * 2] = raw[srcFrame * 2]
            out[dstFrame * 2 + 1] = raw[srcFrame * 2 + 1]
        }
        return out
    }

    /** Checks User Custom SFX first, then optional assets/sfx/ WAV override. */
    private fun loadExternalSfx(context: Context, rawName: String, cache: HashMap<String, WavSample?>): WavSample? {
        val key = rawName.trim().lowercase().replace(Regex("[^a-z0-9_]"), "")
        if (cache.containsKey(key)) return cache[key]
        val customFile: File? = CustomSfxRepository.getCustomFile(context, key)
        val sample = if (customFile != null) {
            runCatching { parseWav(customFile.readBytes()) }.getOrNull()
        } else {
            runCatching {
                val bytes = context.assets.open("sfx/$key.wav").use { it.readBytes() }
                parseWav(bytes)
            }.getOrNull()
        }
        cache[key] = sample
        return sample
    }

    private fun addStereo(dry: FloatArray, rev: FloatArray, totalFrames: Int, frameIdx: Int, l: Float, r: Float, send: Float) {
        if (frameIdx < 0 || frameIdx >= totalFrames) return
        val base = frameIdx * CHANNELS
        dry[base] += l
        dry[base + 1] += r
        if (send > 0.001f) {
            rev[base] += l * send
            rev[base + 1] += r * send
        }
    }

    // =========================================================================
    // PHYSICAL MODELING ACOUSTIC SFX SYNTHESIZER (248+ SFX — ZERO ROBOTIC BEEP!)
    // =========================================================================
    private fun renderAcousticSfx(
        dry: FloatArray,
        rev: FloatArray,
        totalFrames: Int,
        start: Int,
        sfx: String,
        gain: Float,
        pitch: Float,
        pan: Float,
        rng: FastRng,
        revMult: Float = 1.0f,
        underwater: Boolean = false
    ) {
        val clampedPan = pan.coerceIn(-1f, 1f)
        val gL = gain * (1f - max(0f, clampedPan))
        val gR = gain * (1f + min(0f, clampedPan))
        val uwLpL = if (underwater) SilkyAirFilter() else null
        val uwLpR = if (underwater) SilkyAirFilter() else null

        fun emit(frameIdx: Int, l: Float, r: Float, baseSend: Float) {
            val outL = uwLpL?.step(l, 720.0, 35.0) ?: l
            val outR = uwLpR?.step(r, 720.0, 35.0) ?: r
            addStereo(dry, rev, totalFrames, frameIdx, outL, outR, (baseSend * revMult).coerceIn(0f, 1.5f))
        }

        // 1) Silky Zero-Resonance Doppler Cinema Air Whoosh
        fun writeSilkyWhoosh(
            dur: Double,
            lpMin: Double,
            lpMax: Double,
            hpHz: Double,
            peakAt: Double,
            dopplerSpan: Float,
            chestSubHz: Double = 0.0,
            revSend: Float = 0.42f
        ) {
            val n = (dur * SAMPLE_RATE).toInt()
            val fL = SilkyAirFilter()
            val fR = SilkyAirFilter()
            var subPh = 0.0
            for (i in 0 until n) {
                val u = i.toDouble() / n
                val env = if (u < peakAt) (u / peakAt).pow(1.9) else ((1.0 - u) / (1.0 - peakAt)).pow(2.5)
                val shape = sin(u * PI).pow(1.45)
                val lp = (lpMin + (lpMax - lpMin) * shape) * pitch
                val rawL = fL.step(rng.nextPink(), lp, hpHz)
                val rawR = fR.step(rng.nextPink(), lp * 1.03, hpHz)
                val sweepPan = ((u - 0.5) * 2.0).toFloat() * dopplerSpan
                val pL = 1f - max(0f, sweepPan)
                val pR = 1f + min(0f, sweepPan)
                var sub = 0f
                if (chestSubHz > 0.0) {
                    subPh += TWO_PI * (chestSubHz * (1.0 - 0.30 * u)) / SAMPLE_RATE
                    sub = sin(subPh).toFloat() * 0.24f * sin(u * PI).pow(1.6).toFloat()
                }
                val e = env.toFloat() * 1.25f
                emit(start + i, (rawL * pL + sub) * e * gL, (rawR * pR + sub) * e * gR, revSend)
            }
        }

        // 2) Apple Taptic / Leica Tactile Micro-Impulse
        fun writeTapticImpulse(
            dur: Double,
            fStart: Double,
            fEnd: Double,
            bodyDecay: Double,
            clickLp: Double,
            clickHp: Double,
            clickAmp: Float,
            revSend: Float = 0.14f
        ) {
            val n = (dur * SAMPLE_RATE).toInt()
            val air = SilkyAirFilter()
            var ph = 0.0
            for (i in 0 until n) {
                val t = i.toDouble() / SAMPLE_RATE
                val att = min(1.0, t / 0.0018)
                val bEnv = att * exp(-t * bodyDecay)
                val cEnv = exp(-t * 280.0)
                val f = (fEnd + (fStart - fEnd) * exp(-t * 140.0)) * pitch
                ph += TWO_PI * f / SAMPLE_RATE
                val body = sin(ph) * bEnv * 0.68
                val click = air.step(rng.nextWhite(), clickLp * pitch, clickHp * pitch) * cEnv * clickAmp
                val out = (body + click).toFloat()
                emit(start + i, out * gL, out * gR, revSend)
            }
        }

        // 3) Karplus-Strong Acoustic Felt Pluck / Harp / Kalimba
        fun writeAcousticPluck(
            notes: DoubleArray,
            dur: Double,
            strumSec: Double,
            brightness: Float,
            stringDecay: Float,
            ampScale: Float,
            revSend: Float = 0.68f
        ) {
            val n = (dur * SAMPLE_RATE).toInt()
            val voices = notes.map { KarplusVoice(it * pitch, brightness, stringDecay, rng) }
            val startOffsets = notes.indices.map { (it * strumSec * SAMPLE_RATE).toInt() }
            val lpL = SilkyAirFilter(); val lpR = SilkyAirFilter()
            for (i in 0 until n) {
                var l = 0f; var r = 0f
                for (k in voices.indices) {
                    val dtSamp = i - startOffsets[k]
                    if (dtSamp < 0) continue
                    val dt = dtSamp.toDouble() / SAMPLE_RATE
                    val att = min(1.0, dt / 0.006)
                    val tail = exp(-dt * 2.4)
                    val s = voices[k].step() * (att * tail).toFloat() * (ampScale / (1f + k * 0.22f))
                    val spread = if (notes.size == 1) 1f else (0.78f + (k.toFloat() / max(1, notes.size - 1)) * 0.44f)
                    l += s * spread
                    r += s * (2f - spread)
                }
                val outL = lpL.step(l, 4200.0, 55.0)
                val outR = lpR.step(r, 4200.0, 55.0)
                emit(start + i, outL * gL, outR * gR, revSend)
            }
        }

        // 4) Frosted Quartz Glass Tap / Wood Tap / Terracotta Modal Resonance
        fun writeModalTap(baseHz: Double, ratio2: Double, dur: Double, decay1: Double, decay2: Double, amp: Float, revSend: Float) {
            val n = (dur * SAMPLE_RATE).toInt()
            val tapF = SilkyAirFilter()
            val f1 = baseHz * pitch
            val f2 = baseHz * ratio2 * pitch
            for (i in 0 until n) {
                val t = i.toDouble() / SAMPLE_RATE
                val att = min(1.0, t / 0.0022)
                val m1 = sin(TWO_PI * f1 * t) * exp(-t * decay1) * 0.72
                val m2 = sin(TWO_PI * f2 * t) * exp(-t * decay2) * 0.24
                val hit = tapF.step(rng.nextPink(), 2600.0, 420.0) * exp(-t * 210.0) * 0.35
                val s = ((m1 + m2 + hit) * att).toFloat() * amp
                emit(start + i, s * gL, s * gR, revSend)
            }
        }

        when (sfx) {
            // --- TRANSITIONS (SILKY AIR & MOTION SWEEPS) ---
            "air_whoosh", "portal_open_whoosh", "wind_howl_sweep" -> writeSilkyWhoosh(0.46, 160.0, 1550.0, 95.0, 0.40, 0.42f, 64.0, 0.46f)
            "whoosh", "speed_ramp_in", "speed_ramp_out" -> writeSilkyWhoosh(0.42, 180.0, 1850.0, 110.0, 0.38, 0.45f, 70.0, 0.44f)
            "whip", "rack_focus_pull" -> writeSilkyWhoosh(0.24, 240.0, 2900.0, 140.0, 0.28, 0.55f, 84.0, 0.32f)
            "swoosh_soft", "button_hover_air", "velvet_swipe" -> writeSilkyWhoosh(0.48, 140.0, 1050.0, 85.0, 0.44, 0.34f, 56.0, 0.50f)
            "swoosh_deep", "flame_whoosh_heavy", "underwater_submerge" -> writeSilkyWhoosh(0.76, 95.0, 680.0, 55.0, 0.38, 0.36f, 48.0, 0.58f)
            "underwater_emerge" -> writeSilkyWhoosh(0.58, 220.0, 2400.0, 120.0, 0.62, 0.32f, 64.0, 0.54f)
            "glass_slide", "glass_card_dock", "glass_card_float", "specular_sweep" -> {
                writeSilkyWhoosh(0.32, 260.0, 2200.0, 180.0, 0.36, 0.48f, 0.0, 0.42f)
                writeModalTap(980.0, 2.756, 0.14, 28.0, 55.0, 0.22f, 0.48f)
            }
            "liquid_morph", "dynamic_island_expand", "dynamic_island_collapse", "airdrop_ripple" -> {
                writeSilkyWhoosh(0.38, 190.0, 1400.0, 110.0, 0.42, 0.38f, 68.0, 0.48f)
                writeModalTap(460.0, 1.5, 0.18, 22.0, 44.0, 0.26f, 0.46f)
            }
            "paper_slide", "page_flip", "page_turn_crisp", "scissors_paper_cut" ->
                writeSilkyWhoosh(0.21, 900.0, 4200.0, 620.0, 0.32, 0.30f, 0.0, 0.22f)

            // --- v4.0 BOTANICAL & ASMR FOLEY ---
            "pruning_snip" -> {
                // Crisp metallic garden shear snip + organic woody stem snap
                writeTapticImpulse(0.032, 1650.0, 420.0, 145.0, 6400.0, 1800.0, 0.78f, 0.18f)
                writeModalTap(620.0, 2.38, 0.075, 48.0, 92.0, 0.52f, 0.22f)
            }
            "mist_spray", "watering_can_shower", "fertilizer_fizz" -> {
                val dur = if (sfx == "mist_spray") 0.34 else 0.58
                val n = (dur * SAMPLE_RATE).toInt()
                val fL = SilkyAirFilter(); val fR = SilkyAirFilter()
                for (i in 0 until n) {
                    val u = i.toDouble() / n
                    val att = min(1.0, u / 0.08)
                    val tail = (1.0 - u).pow(1.6)
                    val env = (att * tail).toFloat() * 0.75f
                    val sL = fL.step(rng.nextWhite(), 7800.0 * pitch, 2100.0) * env
                    val sR = fR.step(rng.nextWhite(), 8100.0 * pitch, 2100.0) * env
                    emit(start + i, sL * gL, sR * gR, 0.26f)
                }
            }
            "soil_pour", "soil_squeeze", "trowel_dig", "moss_press", "seed_scatter", "sand_pour_hourglass" -> {
                val n = (0.44 * SAMPLE_RATE).toInt()
                val fL = SilkyAirFilter(); val fR = SilkyAirFilter()
                for (i in 0 until n) {
                    val u = i.toDouble() / n
                    val grain = 0.55f + 0.45f * sin(u * PI * 19.0).toFloat()
                    val env = sin(u * PI).pow(1.2).toFloat() * grain * 0.82f
                    val sL = fL.step(rng.nextPink(), (950.0 + 1800.0 * grain) * pitch, 220.0) * env
                    val sR = fR.step(rng.nextPink(), (1020.0 + 1800.0 * grain) * pitch, 220.0) * env
                    emit(start + i, sL * gL, sR * gR, 0.20f)
                }
            }
            "root_grow", "wood_branch_creak", "leather_creak", "rubber_stretch" -> {
                // Organic granular micro-creak series
                val n = (0.46 * SAMPLE_RATE).toInt()
                var ph = 0.0
                for (i in 0 until n) {
                    val t = i.toDouble() / SAMPLE_RATE
                    val pulse = abs(sin(TWO_PI * 16.0 * t)).pow(3.0)
                    val f = (160.0 + 95.0 * sin(TWO_PI * 5.0 * t)) * pitch
                    ph += TWO_PI * f / SAMPLE_RATE
                    val s = (sin(ph) * pulse * exp(-t * 3.2)).toFloat() * 0.58f
                    emit(start + i, s * gL, s * gR, 0.24f)
                }
            }
            "cardboard_rub", "box_tape_peel", "velcro_rip_soft", "brush_sweep_dust", "fountain_pen_write" ->
                writeSilkyWhoosh(0.28, 680.0, 3600.0, 420.0, 0.35, 0.25f, 0.0, 0.18f)
            "terracotta_tap", "bamboo_clack", "pebble_drop_soil", "wax_seal_press", "book_close_thump", "cup_set_saucer", "shell_clink" ->
                writeModalTap(540.0, 2.46, 0.12, 34.0, 72.0, 0.54f, 0.28f)
            "terracotta_slide" -> {
                writeSilkyWhoosh(0.32, 320.0, 1800.0, 180.0, 0.42, 0.28f, 0.0, 0.22f)
                writeModalTap(480.0, 2.3, 0.14, 32.0, 64.0, 0.30f, 0.25f)
            }
            "stem_snap_fresh", "ice_freeze_crack" ->
                writeTapticImpulse(0.045, 920.0, 240.0, 95.0, 5200.0, 1200.0, 0.72f, 0.24f)
            "dew_drop", "water_drop", "bubble", "water_bubble_up", "liquid_drop_ui", "plunger_pop", "speech_bubble_appear" -> {
                val n = (0.072 * SAMPLE_RATE).toInt()
                var ph = 0.0
                val f0 = when (sfx) {
                    "bubble", "water_bubble_up" -> 360.0
                    "plunger_pop" -> 240.0
                    "dew_drop" -> 640.0
                    else -> 520.0
                }
                for (i in 0 until n) {
                    val t = i.toDouble() / SAMPLE_RATE
                    val att = min(1.0, t / 0.0025)
                    val env = att * exp(-t * 52.0)
                    val f = (f0 + f0 * 1.45 * (1.0 - exp(-t * 36.0))) * pitch
                    ph += TWO_PI * f / SAMPLE_RATE
                    val s = sin(ph).toFloat() * env.toFloat() * 0.58f
                    emit(start + i, s * gL, s * gR, 0.45f)
                }
            }
            "coffee_pour", "shrimp_tail_flick", "bird_wing_flutter" ->
                writeSilkyWhoosh(0.36, 280.0, 2400.0, 180.0, 0.40, 0.35f, 0.0, 0.32f)
            "ice_cubes_glass", "coin_drop_table", "keys_jingle_soft" -> {
                writeModalTap(1920.0, 1.62, 0.22, 18.0, 38.0, 0.42f, 0.46f)
            }
            "cat_purr_short" -> {
                val n = (0.55 * SAMPLE_RATE).toInt()
                var ph = 0.0
                for (i in 0 until n) {
                    val t = i.toDouble() / SAMPLE_RATE
                    val flutter = 0.55 + 0.45 * sin(TWO_PI * 26.0 * t)
                    ph += TWO_PI * (48.0 * pitch) / SAMPLE_RATE
                    val env = sin((t / 0.55) * PI)
                    val s = (sin(ph) * flutter * env).toFloat() * 0.46f
                    emit(start + i, s * gL, s * gR, 0.24f)
                }
            }

            // --- v4.0 COMEDY & STORYTELLING TIMING ---
            "record_scratch" -> {
                val n = (0.34 * SAMPLE_RATE).toInt()
                var ph = 0.0
                val f = SilkyAirFilter()
                for (i in 0 until n) {
                    val u = i.toDouble() / n
                    val pitchCurve = if (u < 0.45) (180.0 + 1600.0 * (u / 0.45)) else (1780.0 - 1550.0 * ((u - 0.45) / 0.55))
                    ph += TWO_PI * (pitchCurve * pitch) / SAMPLE_RATE
                    val tone = sin(ph).toFloat() * 0.48f
                    val grit = f.step(rng.nextWhite(), (pitchCurve * 2.2).coerceIn(300.0, 6000.0), 280.0) * 0.45f
                    val env = sin(u * PI).pow(0.45).toFloat() * 0.85f
                    emit(start + i, (tone + grit) * env * gL, (tone + grit) * env * gR, 0.16f)
                }
            }
            "anime_glint", "notification_ping", "timer_ding", "quiz_correct" ->
                writeAcousticPluck(doubleArrayOf(1174.66, 1760.0, 2349.32), 0.85, 0.022, 0.42f, 0.9974f, 0.54f, 0.78f)
            "cartoon_zip", "slide_whistle_up" -> {
                val n = (0.28 * SAMPLE_RATE).toInt()
                var ph = 0.0
                for (i in 0 until n) {
                    val u = i.toDouble() / n
                    val f = (260.0 + 1450.0 * u * u) * pitch
                    ph += TWO_PI * f / SAMPLE_RATE
                    val env = sin(u * PI).toFloat() * 0.56f
                    val s = sin(ph).toFloat() * env
                    emit(start + i, s * gL, s * gR, 0.28f)
                }
            }
            "slide_whistle_down", "quiz_wrong_soft" -> {
                val n = (0.34 * SAMPLE_RATE).toInt()
                var ph = 0.0
                for (i in 0 until n) {
                    val u = i.toDouble() / n
                    val f = (880.0 - 620.0 * u) * pitch
                    ph += TWO_PI * f / SAMPLE_RATE
                    val env = sin(u * PI).toFloat() * 0.52f
                    val s = sin(ph).toFloat() * env
                    emit(start + i, s * gL, s * gR, 0.28f)
                }
            }
            "cartoon_skid", "balloon_squeak", "highlighter_squeak" -> {
                val n = (0.24 * SAMPLE_RATE).toInt()
                var ph = 0.0
                for (i in 0 until n) {
                    val t = i.toDouble() / SAMPLE_RATE
                    val f = (1250.0 + 320.0 * sin(TWO_PI * 24.0 * t)) * pitch
                    ph += TWO_PI * f / SAMPLE_RATE
                    val env = exp(-t * 9.0).toFloat() * 0.42f
                    val s = sin(ph).toFloat() * env
                    emit(start + i, s * gL, s * gR, 0.22f)
                }
            }
            "comic_bonk" -> writeModalTap(340.0, 1.92, 0.16, 22.0, 48.0, 0.72f, 0.28f)
            "suspense_heartbeat" -> {
                // Double lub-dub low heartbeat
                for (beat in 0..1) {
                    val off = (beat * 0.22 * SAMPLE_RATE).toInt()
                    val n = (0.18 * SAMPLE_RATE).toInt()
                    var ph = 0.0
                    val amp = if (beat == 0) 0.82f else 0.64f
                    for (i in 0 until n) {
                        val t = i.toDouble() / SAMPLE_RATE
                        val f = (46.0 + 36.0 * exp(-t * 22.0)) * pitch
                        ph += TWO_PI * f / SAMPLE_RATE
                        val env = min(1.0, t / 0.006) * exp(-t * 14.0)
                        val s = sin(ph).toFloat() * env.toFloat() * amp
                        emit(start + off + i, s * gL, s * gR, 0.34f)
                    }
                }
            }
            "dramatic_sting", "stamp_slam" -> {
                writeTapticImpulse(0.26, 210.0, 44.0, 12.0, 2200.0, 110.0, 0.75f, 0.52f)
                writeAcousticPluck(doubleArrayOf(146.83, 220.0, 293.66, 349.23), 1.15, 0.012, 0.35f, 0.9972f, 0.62f, 0.78f)
            }
            "confetti_burst", "party_horn_soft" -> {
                writeSilkyWhoosh(0.28, 600.0, 4200.0, 350.0, 0.25, 0.40f, 0.0, 0.36f)
                writeAcousticPluck(doubleArrayOf(523.25, 659.25, 783.99, 1046.5), 0.75, 0.020, 0.36f, 0.9968f, 0.55f, 0.68f)
            }
            "eye_blink" -> writeModalTap(1318.5, 1.5, 0.09, 36.0, 64.0, 0.40f, 0.32f)
            "head_shake_wobble", "spring_bounce_double", "balloon_inflate" -> {
                val n = (0.38 * SAMPLE_RATE).toInt()
                var ph = 0.0
                for (i in 0 until n) {
                    val t = i.toDouble() / SAMPLE_RATE
                    val f = (220.0 + 140.0 * sin(TWO_PI * 11.0 * t)) * pitch
                    ph += TWO_PI * f / SAMPLE_RATE
                    val env = min(1.0, t / 0.005) * exp(-t * 6.5)
                    val s = sin(ph).toFloat() * env.toFloat() * 0.58f
                    emit(start + i, s * gL, s * gR, 0.28f)
                }
            }

            // --- UI, TAPTIC & ORGANIC FOLEY ---
            "taptic_thock", "pop", "vision_pinch", "vision_release", "spacebar_thock", "trackpad_force_click" ->
                writeTapticImpulse(0.055, 190.0, 68.0, 72.0, 1400.0, 240.0, 0.32f, 0.14f)
            "tactile_tick", "tick", "crown_scroll_fast", "quartz_tick", "hud_radar_blip" ->
                writeTapticImpulse(0.028, 320.0, 120.0, 160.0, 3200.0, 900.0, 0.52f, 0.10f)
            "click", "type_key", "enter_key_clack", "mag_attach", "hud_lock_target" ->
                writeTapticImpulse(0.024, 260.0, 95.0, 185.0, 3800.0, 1100.0, 0.60f, 0.08f)
            "glass_tap" -> writeModalTap(880.0, 2.756, 0.085, 42.0, 88.0, 0.46f, 0.30f)
            "wood_tap" -> writeModalTap(420.0, 2.58, 0.075, 46.0, 96.0, 0.56f, 0.24f)
            "snap", "flashbulb_pop", "shutter_gate_clap" -> {
                writeTapticImpulse(0.036, 420.0, 150.0, 130.0, 4600.0, 1400.0, 0.68f, 0.22f)
                writeSilkyWhoosh(0.06, 800.0, 3400.0, 600.0, 0.20, 0.15f, 0.0, 0.18f)
            }
            "shutter", "camera_focus" -> {
                writeTapticImpulse(0.025, 290.0, 110.0, 175.0, 4200.0, 1200.0, 0.65f, 0.12f)
                val off = (0.056 * SAMPLE_RATE).toInt()
                val n = (0.028 * SAMPLE_RATE).toInt()
                val f = SilkyAirFilter()
                for (i in 0 until n) {
                    val t = i.toDouble() / SAMPLE_RATE
                    val e = exp(-t * 165.0).toFloat()
                    val s = (sin(TWO_PI * 240.0 * pitch * t).toFloat() * 0.35f + f.step(rng.nextWhite(), 3600.0, 950.0) * 0.65f) * e
                    emit(start + off + i, s * gL, s * gR, 0.14f)
                }
            }

            // --- ACOUSTIC MUSICAL ACCENTS (KARPLUS-STRONG FELT & HARP) ---
            "felt_pluck", "pizzicato_pluck", "handpan_ding" ->
                writeAcousticPluck(doubleArrayOf(293.66), 0.72, 0.0, 0.24f, 0.9965f, 0.85f, 0.62f)
            "pizzicato_walk" ->
                writeAcousticPluck(doubleArrayOf(293.66, 392.00), 0.68, 0.12, 0.26f, 0.9955f, 0.78f, 0.52f)
            "kalimba_note", "music_box_phrase" ->
                writeAcousticPluck(doubleArrayOf(440.0), 0.68, 0.0, 0.36f, 0.9958f, 0.78f, 0.58f)
            "kalimba_arpeggio", "marimba_roll_happy", "ukulele_bright_chord" ->
                writeAcousticPluck(doubleArrayOf(392.00, 493.88, 587.33, 783.99), 0.92, 0.045, 0.34f, 0.9965f, 0.64f, 0.68f)
            "ding", "faceid_confirm", "modal_chime_open" ->
                writeAcousticPluck(doubleArrayOf(587.33, 880.0), 0.95, 0.014, 0.32f, 0.9972f, 0.62f, 0.74f)
            "modal_chime_close" ->
                writeAcousticPluck(doubleArrayOf(880.0, 587.33), 0.85, 0.022, 0.28f, 0.9968f, 0.56f, 0.68f)
            "chime", "chime_resolve", "outro_logo_mnemonic" ->
                writeAcousticPluck(doubleArrayOf(392.00, 493.88, 587.33, 739.99), 1.35, 0.032, 0.28f, 0.9978f, 0.58f, 0.84f)
            "crystal_bloom", "bloom", "harmonic_swell", "piano_discovery_maj9", "rhodes_chord_warm", "vibraphone_shimmer" -> {
                writeAcousticPluck(doubleArrayOf(261.63, 329.63, 392.00, 493.88, 587.33), 1.50, 0.042, 0.22f, 0.9980f, 0.52f, 0.90f)
                writeSilkyWhoosh(0.75, 180.0, 980.0, 120.0, 0.48, 0.22f, 0.0, 0.65f)
            }
            "glass_shimmer", "sparkle", "wind_chime_breeze", "glockenspiel_star" ->
                writeAcousticPluck(doubleArrayOf(587.33, 739.99, 880.00, 1174.66), 1.15, 0.048, 0.35f, 0.9968f, 0.46f, 0.86f)
            "piano_mystery_minor", "harp_mystery_down" ->
                writeAcousticPluck(doubleArrayOf(440.0, 349.23, 293.66, 220.0), 1.25, 0.045, 0.24f, 0.9975f, 0.56f, 0.82f)
            "piano_octave_drop", "acoustic_bass_slide" ->
                writeAcousticPluck(doubleArrayOf(110.0, 55.0), 1.10, 0.015, 0.18f, 0.9982f, 0.82f, 0.65f)
            "singing_bowl_zen", "violin_harmonic_high", "brass_warm_swell", "flute_air_note", "nylon_guitar_strum" ->
                writeAcousticPluck(doubleArrayOf(293.66, 440.0, 587.33, 659.25), 1.40, 0.038, 0.26f, 0.9978f, 0.58f, 0.85f)
            "cajon_soft_groove", "brush_snare_swirl" ->
                writeModalTap(185.0, 2.15, 0.18, 24.0, 52.0, 0.64f, 0.26f)

            // --- CINEMA IMPACTS & RISERS ---
            "cinema_boom", "sub_drop", "bass_hit", "thud", "gravity_wave_drop", "cinema_taiko_hit", "earth_rumble_short", "shockwave_air" -> {
                val dur = if (sfx == "thud") 0.34 else 1.05
                val n = (dur * SAMPLE_RATE).toInt()
                var ph = 0.0
                val air = SilkyAirFilter()
                for (i in 0 until n) {
                    val t = i.toDouble() / SAMPLE_RATE
                    val att = min(1.0, t / 0.007)
                    val decay = if (sfx == "thud") 8.5 else 3.2
                    val env = att * exp(-t * decay)
                    val f = (36.0 + 68.0 * exp(-t * 16.0)) * pitch
                    ph += TWO_PI * f / SAMPLE_RATE
                    val punch = air.step(rng.nextPink(), 260.0 * exp(-t * 7.0) + 65.0, 32.0) * 0.42
                    val sub = sin(ph) * 0.78 + sin(ph * 2.0) * 0.12
                    val out = ((sub + punch) * env).toFloat()
                    emit(start + i, out * gL, out * gR, 0.48f)
                }
            }
            "riser", "anamorphic_flare_swell", "dolly_zoom_vertigo", "reverse_piano_suck", "reverse_vocal_air", "cinema_timpani_roll" -> {
                val n = (1.20 * SAMPLE_RATE).toInt()
                val fL = SilkyAirFilter(); val fR = SilkyAirFilter()
                var ph = 0.0
                for (i in 0 until n) {
                    val u = i.toDouble() / n
                    val env = u.pow(2.2) * (if (u > 0.94) (1.0 - u) / 0.06 else 1.0)
                    val lp = (200.0 + 2600.0 * u * u) * pitch
                    val aL = fL.step(rng.nextPink(), lp, 120.0)
                    val aR = fR.step(rng.nextPink(), lp * 1.04, 120.0)
                    ph += TWO_PI * (98.0 + 196.0 * u * u) * pitch / SAMPLE_RATE
                    val tone = sin(ph).toFloat() * 0.16f
                    val e = env.toFloat()
                    emit(start + i, (aL + tone) * e * gL, (aR + tone) * e * gR, 0.62f)
                }
            }
            "tape_stop" -> {
                val n = (0.44 * SAMPLE_RATE).toInt()
                var ph = 0.0
                for (i in 0 until n) {
                    val u = i.toDouble() / n
                    val f = (360.0 * (1.0 - u).pow(2.3) + 34.0) * pitch
                    ph += TWO_PI * f / SAMPLE_RATE
                    val env = (1.0 - u).pow(1.5).toFloat() * 0.48f
                    val s = (sin(ph) + sin(ph * 2.0) * 0.16).toFloat() * env
                    emit(start + i, s * gL, s * gR, 0.30f)
                }
            }
            // --- v2.0 EXPLAINER & CARTOON POP ---
            "bubble_pop" -> writeTapticImpulse(0.085, 290.0, 760.0, 28.0, 2600.0, 280.0, 0.20f, 0.28f)
            "soft_boing", "boing_high", "boing_low" -> {
                val baseF = when (sfx) { "boing_high" -> 280.0; "boing_low" -> 130.0; else -> 195.0 }
                val n = (0.34 * SAMPLE_RATE).toInt()
                var ph = 0.0
                for (i in 0 until n) {
                    val t = i.toDouble() / SAMPLE_RATE
                    val f = (baseF + baseF * 0.9 * sin(TWO_PI * 7.5 * t) * exp(-t * 5.0)) * pitch
                    ph += TWO_PI * max(60.0, f) / SAMPLE_RATE
                    val env = min(1.0, t / 0.004) * exp(-t * 7.5)
                    val s = (sin(ph) * 0.85 + sin(ph * 2.0) * 0.15).toFloat() * env.toFloat() * 0.65f
                    emit(start + i, s * gL, s * gR, 0.30f)
                }
            }
            "checklist_ding", "step_complete", "badge_unlock" ->
                writeAcousticPluck(doubleArrayOf(659.25, 987.77, 1318.5), 0.78, 0.025, 0.34f, 0.9968f, 0.60f, 0.72f)
            "magnifier_whoosh", "comic_zip", "warp_sweep" ->
                writeSilkyWhoosh(0.32, 320.0, 3400.0, 200.0, 0.35, 0.56f, 82.0, 0.38f)
            "paper_flip", "card_flip", "card_deal", "sticky_note" ->
                writeSilkyWhoosh(0.18, 1050.0, 4800.0, 680.0, 0.28, 0.32f, 0.0, 0.20f)
            "sparkle_chime", "celesta_twinkle", "bell_crystal" ->
                writeAcousticPluck(doubleArrayOf(1046.5, 1318.5, 1568.0, 2093.0), 1.05, 0.036, 0.38f, 0.9972f, 0.48f, 0.86f)
            "bulb_idea", "bell_soft" -> writeModalTap(1046.5, 2.0, 0.52, 8.5, 18.0, 0.44f, 0.64f)
            "pencil_sketch", "chalk_write", "marker_swipe", "fabric_brush", "frosted_brush" ->
                writeSilkyWhoosh(0.24, 1400.0, 5200.0, 900.0, 0.45, 0.20f, 0.0, 0.14f)
            "counter_tick", "dial_notch", "clock_tick", "haptic_tick" ->
                writeTapticImpulse(0.024, 520.0, 180.0, 195.0, 4200.0, 1100.0, 0.58f, 0.09f)
            "chart_rise", "power_up", "toggle_on" -> writeTapticImpulse(0.14, 240.0, 680.0, 18.0, 2400.0, 320.0, 0.24f, 0.32f)
            "power_down", "toggle_off" -> writeTapticImpulse(0.16, 620.0, 200.0, 18.0, 2200.0, 260.0, 0.24f, 0.30f)
            "stamp_hit", "metal_slam", "trailer_hit", "metallic_impact", "thunder_crack_distant", "thunder_strike_close" -> {
                writeTapticImpulse(0.22, 180.0, 48.0, 16.0, 1800.0, 120.0, 0.65f, 0.38f)
                writeModalTap(260.0, 2.42, 0.38, 12.0, 26.0, 0.42f, 0.45f)
            }
            "marimba_up" -> writeAcousticPluck(doubleArrayOf(523.25, 659.25), 0.55, 0.055, 0.26f, 0.994f, 0.72f, 0.46f)
            "marimba_down" -> writeAcousticPluck(doubleArrayOf(659.25, 523.25), 0.55, 0.055, 0.26f, 0.994f, 0.72f, 0.46f)

            // --- v2.0 LIQUID GLASS & MICRO-UI ---
            "glass_clink", "prism_ping", "ice_chime", "ceramic_clink" ->
                writeModalTap(1760.0, 1.505, 0.56, 8.2, 16.5, 0.42f, 0.62f)
            "crystal_tap" -> writeModalTap(1396.9, 2.0, 0.34, 14.0, 28.0, 0.44f, 0.48f)
            "mech_key_click" -> writeTapticImpulse(0.032, 420.0, 130.0, 150.0, 4600.0, 1250.0, 0.72f, 0.11f)
            "lens_focus", "drawer_open", "drawer_close", "film_reel_spin" ->
                writeSilkyWhoosh(0.28, 380.0, 2400.0, 240.0, 0.36, 0.35f, 90.0, 0.32f)

            // --- v2.0 CINEMA, FOLEY & ACOUSTIC ---
            "silk_swoosh" -> writeSilkyWhoosh(0.54, 150.0, 1650.0, 95.0, 0.42, 0.48f, 62.0, 0.52f)
            "whip_pan" -> writeSilkyWhoosh(0.26, 260.0, 3200.0, 150.0, 0.28, 0.62f, 88.0, 0.34f)
            "tension_riser", "reverse_cymbal" -> writeSilkyWhoosh(1.25, 220.0, 4400.0, 180.0, 0.90, 0.32f, 52.0, 0.68f)
            "impact_thud", "braam_low", "heartbeat_sub" -> {
                val n = (0.72 * SAMPLE_RATE).toInt()
                var ph = 0.0
                for (i in 0 until n) {
                    val t = i.toDouble() / SAMPLE_RATE
                    val f = (38.0 + 72.0 * exp(-t * 14.0)) * pitch
                    ph += TWO_PI * f / SAMPLE_RATE
                    val env = min(1.0, t / 0.005) * exp(-t * 3.8)
                    val s = (sin(ph) * 0.85 + sin(ph * 1.5) * 0.25).toFloat() * env.toFloat() * 0.85f
                    emit(start + i, s * gL, s * gR, 0.50f)
                }
            }
            "glitch_burst", "zipper_fast", "match_strike", "fire_crackle", "vinyl_crackle_hit", "cyber_data_stream", "neon_flicker_buzz" -> {
                val n = (0.18 * SAMPLE_RATE).toInt()
                val f = SilkyAirFilter()
                for (i in 0 until n) {
                    val t = i.toDouble() / SAMPLE_RATE
                    val gate = if (((i / 380) % 2) == 0) 1f else 0.18f
                    val env = exp(-t * 14.0).toFloat() * gate
                    val s = f.step(rng.nextWhite(), 4600.0 * pitch, 650.0) * env * 0.72f
                    emit(start + i, s * gL, s * gR, 0.22f)
                }
            }
            "soil_crunch", "leaf_rustle", "leaf_crunch_dry", "footstep_gravel", "soft_wind_gust" ->
                writeSilkyWhoosh(0.36, 480.0, 2900.0, 280.0, 0.34, 0.26f, 0.0, 0.24f)
            "stone_clack", "footstep_wood", "coin_spin" ->
                writeModalTap(if (sfx == "coin_spin") 2480.0 else 580.0, 2.34, 0.24, 16.0, 34.0, 0.48f, 0.30f)
            "rain_plip", "stream_splash" ->
                writeTapticImpulse(0.11, 480.0, 1320.0, 26.0, 3200.0, 420.0, 0.35f, 0.42f)
            "harp_gliss", "piano_warm", "piano_high", "cello_swell", "guitar_harmonic", "chord_resolve" -> {
                val chord = when (sfx) {
                    "piano_high" -> doubleArrayOf(523.25, 659.25, 783.99, 1046.5)
                    "cello_swell" -> doubleArrayOf(130.81, 196.00, 261.63)
                    "guitar_harmonic" -> doubleArrayOf(440.0, 659.25, 880.0)
                    else -> doubleArrayOf(261.63, 329.63, 392.00, 523.25, 659.25)
                }
                writeAcousticPluck(chord, 1.35, 0.035, 0.28f, 0.9975f, 0.56f, 0.80f)
            }
            // --- v5.0 STUDIO CRAFT: EDITORIAL, LAB, HAPTICS, CREATURE, COMEDY & CINEMA ---
            "hologram_hum_burst", "iris_portal_open", "sub_swell_clean" ->
                writeSilkyWhoosh(0.62, 160.0, 2100.0, 95.0, 0.45, 0.46f, 64.0, 0.56f)
            "cinema_riser_braam" -> {
                writeSilkyWhoosh(1.05, 180.0, 3600.0, 140.0, 0.85, 0.36f, 52.0, 0.64f)
                writeTapticImpulse(0.32, 140.0, 40.0, 10.0, 1400.0, 90.0, 0.68f, 0.58f)
            }
            "cinema_impact_deep" ->
                writeTapticImpulse(0.38, 130.0, 34.0, 9.0, 1200.0, 80.0, 0.82f, 0.54f)
            "shutter_flash_snap", "camera_shutter_pro" -> {
                writeTapticImpulse(0.028, 620.0, 190.0, 165.0, 4800.0, 1350.0, 0.64f, 0.14f)
                writeSilkyWhoosh(0.11, 900.0, 4200.0, 450.0, 0.25, 0.22f, 0.0, 0.16f)
            }
            "match_cut_whoosh", "kinetic_split_slide", "tape_rewind" ->
                writeSilkyWhoosh(0.24, 300.0, 3400.0, 210.0, 0.34, 0.52f, 84.0, 0.28f)
            "apple_pay_chime", "notification_harmony", "stinger_clean_resolve" ->
                writeAcousticPluck(doubleArrayOf(587.33, 880.0, 1174.66), 0.78, 0.042, 0.34f, 0.9968f, 0.56f, 0.64f)
            "soft_ui_focus", "haptic_subtle_tick", "dial_detent_pro", "microscope_dial_click" ->
                writeTapticImpulse(0.018, 480.0, 160.0, 210.0, 3800.0, 980.0, 0.46f, 0.08f)
            "haptic_confirm_double" -> {
                writeTapticImpulse(0.022, 420.0, 140.0, 180.0, 3200.0, 820.0, 0.50f, 0.10f)
                writeModalTap(987.77, 1.5, 0.12, 26.0, 48.0, 0.38f, 0.24f)
            }
            "haptic_error_thud" ->
                writeTapticImpulse(0.12, 160.0, 62.0, 38.0, 900.0, 140.0, 0.58f, 0.18f)
            "editorial_paper_fold", "blueprint_ruler_slide", "drafting_pen_stroke", "cardboard_open", "scissor_cut", "root_grow_creak", "thought_cloud_puff" ->
                writeSilkyWhoosh(0.26, 540.0, 3200.0, 340.0, 0.36, 0.28f, 0.0, 0.20f)
            "lab_pipette_drop", "dew_drop_plink", "seed_pop" ->
                writeModalTap(880.0, 1.85, 0.14, 24.0, 52.0, 0.44f, 0.42f)
            "glass_beaker_tap", "sonar_ping" ->
                writeModalTap(if (sfx == "sonar_ping") 1320.0 else 1840.0, 1.50, 0.68, 6.2, 14.0, 0.46f, 0.72f)
            "branch_snap", "shrimp_sonic_snap", "crab_claw_click", "slapstick_whack", "acoustic_snap_clean" ->
                writeTapticImpulse(0.036, 840.0, 210.0, 120.0, 5400.0, 1400.0, 0.74f, 0.22f)
            "cat_meow_cute", "cat_meow_shock", "jaw_drop_slide", "sad_trombone" -> {
                val n = (0.42 * SAMPLE_RATE).toInt()
                var ph = 0.0
                val up = sfx == "cat_meow_shock"
                for (i in 0 until n) {
                    val u = i.toDouble() / n
                    val baseF = when (sfx) {
                        "sad_trombone" -> 260.0 - 95.0 * u
                        "jaw_drop_slide" -> 680.0 - 460.0 * u
                        "cat_meow_shock" -> 520.0 + 420.0 * sin(u * PI)
                        else -> 580.0 + 180.0 * sin(u * PI) - 120.0 * u
                    }
                    ph += TWO_PI * (baseF * pitch) / SAMPLE_RATE
                    val env = sin(u * PI).pow(if (up) 0.5 else 0.7).toFloat() * 0.48f
                    val s = (sin(ph) * 0.75 + sin(ph * 2.0) * 0.25).toFloat() * env
                    emit(start + i, s * gL, s * gR, 0.30f)
                }
            }
            "cat_hiss_short", "bee_buzz_pass" ->
                writeSilkyWhoosh(0.32, 950.0, 5200.0, 620.0, 0.35, 0.36f, 0.0, 0.22f)
            "whale_distant_call" -> {
                val n = (1.10 * SAMPLE_RATE).toInt()
                var ph = 0.0
                for (i in 0 until n) {
                    val u = i.toDouble() / n
                    val f = (190.0 + 95.0 * sin(u * PI) - 45.0 * u) * pitch
                    ph += TWO_PI * f / SAMPLE_RATE
                    val env = sin(u * PI).pow(0.85).toFloat() * 0.44f
                    val s = sin(ph).toFloat() * env
                    emit(start + i, s * gL, s * gR, 0.82f)
                }
            }
            "cricket_awkward" -> {
                val n = (0.45 * SAMPLE_RATE).toInt()
                var ph = 0.0
                for (i in 0 until n) {
                    val t = i.toDouble() / SAMPLE_RATE
                    val chirp = if (((t * 14.0).toInt() % 2) == 0) 1.0 else 0.08
                    ph += TWO_PI * (4200.0 * pitch) / SAMPLE_RATE
                    val env = sin((i.toDouble() / n) * PI) * chirp
                    val s = sin(ph).toFloat() * env.toFloat() * 0.28f
                    emit(start + i, s * gL, s * gR, 0.38f)
                }
            }
            "cartoon_tiptoe", "marimba_editorial_cue" ->
                writeAcousticPluck(doubleArrayOf(523.25, 659.25, 783.99), 0.48, 0.075, 0.30f, 0.994f, 0.64f, 0.42f)
            "magic_poof", "harp_bloom_soft", "felt_piano_cadence" ->
                writeAcousticPluck(doubleArrayOf(261.63, 329.63, 392.0, 493.88, 659.25), 1.15, 0.030, 0.28f, 0.9972f, 0.56f, 0.78f)
            else -> writeTapticImpulse(0.055, 190.0, 68.0, 72.0, 1400.0, 240.0, 0.32f, 0.14f)
        }
    }

    // =========================================================================
    // OFFLINE PROCEDURAL BGM COMPOSER v4.0 (`music.bed` — 6 MOOD PRESETS)
    // =========================================================================
    private fun renderProceduralBgm(
        dry: FloatArray,
        rev: FloatArray,
        totalFrames: Int,
        durSec: Double,
        preset: String,
        vol: Float,
        rng: FastRng
    ) {
        val bpm = when (preset) {
            "lofi_warm_piano" -> 84.0
            "editorial_minimal_pad" -> 108.0
            "upbeat_explainer_marimba" -> 116.0
            "dark_suspense_pulse" -> 96.0
            "cinematic_emotional_strings" -> 78.0
            "playful_toon_plucks" -> 120.0
            else -> 100.0
        }
        val beatSec = 60.0 / bpm
        val barSec = beatSec * 4.0
        val introSec = min(1.2, durSec * 0.15)
        val outroSec = min(2.0, durSec * 0.24)

        val prog: Array<DoubleArray> = when (preset) {
            "dark_suspense_pulse" -> arrayOf(
                doubleArrayOf(55.00, 110.00, 130.81, 164.81),
                doubleArrayOf(51.91, 103.83, 130.81, 155.56),
                doubleArrayOf(43.65, 87.31, 130.81, 164.81),
                doubleArrayOf(49.00, 98.00, 123.47, 146.83)
            )
            "upbeat_explainer_marimba", "playful_toon_plucks" -> arrayOf(
                doubleArrayOf(261.63, 329.63, 392.00, 523.25),
                doubleArrayOf(196.00, 246.94, 293.66, 392.00),
                doubleArrayOf(220.00, 261.63, 329.63, 440.00),
                doubleArrayOf(174.61, 220.00, 261.63, 349.23)
            )
            "cinematic_emotional_strings" -> arrayOf(
                doubleArrayOf(110.00, 164.81, 220.00, 261.63),
                doubleArrayOf(87.31, 130.81, 174.61, 261.63),
                doubleArrayOf(130.81, 196.00, 261.63, 329.63),
                doubleArrayOf(98.00, 146.83, 196.00, 246.94)
            )
            else -> arrayOf(
                doubleArrayOf(130.81, 164.81, 196.00, 246.94),
                doubleArrayOf(110.00, 164.81, 196.00, 261.63),
                doubleArrayOf(87.31, 130.81, 164.81, 220.00),
                doubleArrayOf(98.00, 146.83, 196.00, 246.94)
            )
        }

        // 1. Melodic Plucks / Marimba / Rhodes / Toon Pizzicato Arpeggiator
        val stepDiv = if (preset == "upbeat_explainer_marimba" || preset == "playful_toon_plucks") 2.0 else 1.0
        val stepSec = beatSec / stepDiv
        var stepT = 0.08
        var stepIdx = 0
        val activeEnd = max(0.5, durSec - outroSec * 0.75)
        while (stepT < activeEnd) {
            val bar = ((stepT / barSec).toInt()) % prog.size
            val chord = prog[bar]
            val noteMult = when (preset) {
                "upbeat_explainer_marimba", "playful_toon_plucks" -> 2.0
                "editorial_minimal_pad" -> 1.5
                else -> 1.0
            }
            val noteHz = chord[stepIdx % chord.size] * noteMult
            val sf = (stepT * SAMPLE_RATE).toInt()
            val noteRng = FastRng(stepIdx * 103 + preset.hashCode())
            val bright = if (preset == "playful_toon_plucks") 0.34f else 0.22f
            val decay = if (preset == "playful_toon_plucks") 0.991f else 0.996f
            val voice = KarplusVoice(noteHz, bright, decay, noteRng)
            val noteFrames = (0.42 * SAMPLE_RATE).toInt()
            val accent = if (stepIdx % 4 == 0) 0.30f else 0.19f
            val noteGain = vol * accent
            val panSide = 0.84f + (stepIdx % 3) * 0.16f
            for (k in 0 until noteFrames) {
                val dt = k.toDouble() / SAMPLE_RATE
                val env = min(1.0, dt / 0.006) * exp(-dt * 5.8)
                val s = voice.step() * env.toFloat() * noteGain
                addStereo(dry, rev, totalFrames, sf + k, s * panSide, s * (2f - panSide), 0.56f)
            }
            stepT += stepSec
            stepIdx++
        }

        // 2. Clean 2-Second Outro Chord Resolve
        val resolveStartFrame = ((durSec - outroSec).coerceAtLeast(0.2) * SAMPLE_RATE).toInt()
        if (resolveStartFrame in 0 until totalFrames) {
            val rootChord = prog[0]
            val voices = rootChord.map { KarplusVoice(it * 2.0, 0.25f, 0.9982f, rng) }
            val nOut = min(totalFrames - resolveStartFrame, (outroSec * SAMPLE_RATE).toInt())
            for (k in 0 until nOut) {
                val dt = k.toDouble() / SAMPLE_RATE
                val env = min(1.0, dt / 0.015) * exp(-dt * 1.8)
                var sum = 0f
                for (v in voices) sum += v.step()
                val s = sum * 0.22f * env.toFloat() * vol
                addStereo(dry, rev, totalFrames, resolveStartFrame + k, s, s, 0.82f)
            }
        }

        // 3. Warm Harmonic Pad + Soft Kick Pulse
        val padLpL = SilkyAirFilter(); val padLpR = SilkyAirFilter()
        var subPh = 0.0
        for (i in 0 until totalFrames) {
            val t = i.toDouble() / SAMPLE_RATE
            val eIn = if (t < introSec) (t / introSec).pow(1.3) else 1.0
            val eOut = if (t > durSec - outroSec) max(0.0, (durSec - t) / outroSec).pow(1.4) else 1.0
            val env = (eIn * eOut).toFloat() * vol * 0.62f

            val barFloat = t / barSec
            val barIdx = barFloat.toInt() % prog.size
            val nextIdx = (barIdx + 1) % prog.size
            val barPos = barFloat - barFloat.toInt()
            val xfade = if (barPos > 0.78) ((barPos - 0.78) / 0.22).coerceIn(0.0, 1.0) else 0.0
            val wA = cos(xfade * PI * 0.5).toFloat()
            val wB = sin(xfade * PI * 0.5).toFloat()

            var l = 0f; var r = 0f
            val cA = prog[barIdx]; val cB = prog[nextIdx]
            for (k in cA.indices) {
                val wk = 0.20f / (1f + k * 0.26f)
                val fA = cA[k]; val fB = cB[k]
                val sAL = (sin(TWO_PI * fA * t) + sin(TWO_PI * fA * 2.0 * t) * 0.14).toFloat()
                val sAR = (sin(TWO_PI * fA * 1.002 * t + 0.4) + sin(TWO_PI * fA * 2.004 * t) * 0.14).toFloat()
                val sBL = if (xfade > 0.001) sin(TWO_PI * fB * t).toFloat() else 0f
                val sBR = if (xfade > 0.001) sin(TWO_PI * fB * 1.002 * t + 0.4).toFloat() else 0f
                l += (sAL * wA + sBL * wB) * wk
                r += (sAR * wA + sBR * wB) * wk
            }
            val cut = if (preset == "dark_suspense_pulse") 340.0 else 780.0
            l = padLpL.step(l, cut, 42.0)
            r = padLpR.step(r, cut, 42.0)

            // Soft rhythmic heartbeat kick on beats
            val beatPos = (t / beatSec) % 1.0
            val kEnv = exp(-beatPos * 12.0).toFloat()
            subPh += TWO_PI * (48.0 + 26.0 * exp(-beatPos * 26.0)) / SAMPLE_RATE
            val kick = sin(subPh).toFloat() * kEnv * (if (preset == "cinematic_emotional_strings") 0.12f else 0.26f)
            l = l * 0.78f + kick
            r = r * 0.78f + kick

            addStereo(dry, rev, totalFrames, i, l * env, r * env, 0.54f)
        }
    }

    // =========================================================================
    // EVOLVING MUSICAL AMBIENCE & WEATHER BEDS (21 BEDS)
    // =========================================================================
    private fun renderAmbience(
        dry: FloatArray,
        rev: FloatArray,
        totalFrames: Int,
        durSec: Double,
        type: String,
        vol: Float,
        rng: FastRng
    ) {
        val fadeIn = min(0.55, durSec * 0.16)
        val fadeOut = min(0.80, durSec * 0.22)
        val padLpL = SilkyAirFilter(); val padLpR = SilkyAirFilter()
        val airL = SilkyAirFilter(); val airR = SilkyAirFilter()

        val prog: Array<DoubleArray> = when (type) {
            "dark_cinema", "deep_space", "dark_cinema_drone", "heavy_thunder_rumble" -> arrayOf(
                doubleArrayOf(55.00, 82.41, 110.00, 164.81),
                doubleArrayOf(49.00, 73.42, 98.00, 146.83),
                doubleArrayOf(43.65, 65.41, 87.31, 130.81),
                doubleArrayOf(49.00, 73.42, 98.00, 164.81)
            )
            "lofi_garden", "acoustic_studio" -> arrayOf(
                doubleArrayOf(130.81, 164.81, 196.00, 246.94),
                doubleArrayOf(110.00, 164.81, 196.00, 261.63),
                doubleArrayOf(87.31, 130.81, 164.81, 220.00),
                doubleArrayOf(98.00, 146.83, 196.00, 246.94)
            )
            "documentary_pulse", "tech_minimal" -> arrayOf(
                doubleArrayOf(146.83, 220.00, 293.66, 329.63),
                doubleArrayOf(123.47, 185.00, 246.94, 293.66),
                doubleArrayOf(98.00, 146.83, 196.00, 246.94),
                doubleArrayOf(110.00, 164.81, 220.00, 277.18)
            )
            "ios_glass_chimes", "warm_editorial_hum" -> arrayOf(
                doubleArrayOf(196.00, 246.94, 293.66, 369.99),
                doubleArrayOf(164.81, 246.94, 293.66, 392.00),
                doubleArrayOf(130.81, 196.00, 246.94, 293.66),
                doubleArrayOf(146.83, 220.00, 293.66, 369.99)
            )
            "room_tone", "warm_room_tone", "soft_wind", "soil_nature", "night_rain", "soft_rain", "underwater_bubbles", "night_crickets" -> arrayOf(
                doubleArrayOf(65.41, 98.00, 130.81, 196.00),
                doubleArrayOf(65.41, 98.00, 146.83, 196.00),
                doubleArrayOf(65.41, 98.00, 130.81, 164.81),
                doubleArrayOf(65.41, 98.00, 130.81, 196.00)
            )
            else -> arrayOf(
                doubleArrayOf(130.81, 196.00, 246.94, 293.66),
                doubleArrayOf(110.00, 164.81, 246.94, 261.63),
                doubleArrayOf(87.31, 130.81, 196.00, 220.00),
                doubleArrayOf(98.00, 146.83, 196.00, 246.94)
            )
        }

        val barSec = 2.4
        var subPh = 0.0

        if (type == "documentary_pulse" || type == "lofi_garden" || type == "tech_minimal" || type == "acoustic_studio") {
            val bpm = if (type == "documentary_pulse") 106.0 else 86.0
            val stepSec = 60.0 / bpm / 2.0
            var stepT = 0.15
            var stepIdx = 0
            while (stepT < durSec - 0.5) {
                val bar = ((stepT / barSec).toInt()) % prog.size
                val chord = prog[bar]
                val noteHz = chord[stepIdx % chord.size] * (if (type == "documentary_pulse") 2.0 else 1.0)
                val sf = (stepT * SAMPLE_RATE).toInt()
                val noteRng = FastRng(stepIdx * 97 + type.hashCode())
                val voice = KarplusVoice(noteHz, if (type == "documentary_pulse") 0.22f else 0.18f, 0.994f, noteRng)
                val noteFrames = (0.38 * SAMPLE_RATE).toInt()
                val noteGain = vol * (if (stepIdx % 2 == 0) 0.26f else 0.16f)
                val panSide = if (stepIdx % 2 == 0) 0.85f else 1.15f
                for (k in 0 until noteFrames) {
                    val dt = k.toDouble() / SAMPLE_RATE
                    val env = min(1.0, dt / 0.008) * exp(-dt * 6.5)
                    val s = voice.step() * env.toFloat() * noteGain
                    addStereo(dry, rev, totalFrames, sf + k, s * panSide, s * (2f - panSide), 0.52f)
                }
                stepT += stepSec
                stepIdx++
            }
        }

        for (i in 0 until totalFrames) {
            val t = i.toDouble() / SAMPLE_RATE
            val eIn = if (t < fadeIn) (t / fadeIn).pow(1.4) else 1.0
            val eOut = if (t > durSec - fadeOut) max(0.0, (durSec - t) / fadeOut).pow(1.4) else 1.0
            val env = (eIn * eOut).toFloat() * vol * 0.72f

            val barFloat = t / barSec
            val barIdx = barFloat.toInt() % prog.size
            val nextIdx = (barIdx + 1) % prog.size
            val barPos = barFloat - barFloat.toInt()
            val xfade = if (barPos > 0.76) ((barPos - 0.76) / 0.24).coerceIn(0.0, 1.0) else 0.0
            val wA = cos(xfade * PI * 0.5).toFloat()
            val wB = sin(xfade * PI * 0.5).toFloat()

            var l = 0f; var r = 0f
            val cA = prog[barIdx]; val cB = prog[nextIdx]
            for (k in cA.indices) {
                val wk = 0.22f / (1f + k * 0.25f)
                val fA = cA[k]; val fB = cB[k]
                val sAL = (sin(TWO_PI * fA * t) + sin(TWO_PI * fA * 2.0 * t) * 0.12).toFloat()
                val sAR = (sin(TWO_PI * fA * 1.0024 * t + 0.5) + sin(TWO_PI * fA * 2.0048 * t) * 0.12).toFloat()
                val sBL = if (xfade > 0.001) (sin(TWO_PI * fB * t) + sin(TWO_PI * fB * 2.0 * t) * 0.12).toFloat() else 0f
                val sBR = if (xfade > 0.001) (sin(TWO_PI * fB * 1.0024 * t + 0.5) + sin(TWO_PI * fB * 2.0048 * t) * 0.12).toFloat() else 0f
                l += (sAL * wA + sBL * wB) * wk
                r += (sAR * wA + sBR * wB) * wk
            }

            val cut = when (type) {
                "dark_cinema", "dark_cinema_drone", "underwater_bubbles" -> 260.0 + 110.0 * sin(TWO_PI * 0.12 * t)
                "ios_glass_chimes" -> 1100.0 + 320.0 * sin(TWO_PI * 0.16 * t)
                else -> 640.0 + 220.0 * sin(TWO_PI * 0.14 * t)
            }
            l = padLpL.step(l, cut, 40.0)
            r = padLpR.step(r, cut, 40.0)

            when (type) {
                "botanical_air", "forest_air", "soft_wind" -> {
                    val br = 0.45f + 0.55f * sin(TWO_PI * 0.14 * t).toFloat()
                    l += airL.step(rng.nextPink(), 540.0 + 240.0 * br, 160.0) * 0.20f * br
                    r += airR.step(rng.nextPink(), 580.0 + 240.0 * br, 160.0) * 0.20f * br
                }
                "soft_rain", "night_rain" -> {
                    val rainL = airL.step(rng.nextPink(), 2400.0, 380.0) * 0.18f
                    val rainR = airR.step(rng.nextPink(), 2500.0, 380.0) * 0.18f
                    l += rainL; r += rainR
                }
                "heavy_thunder_rumble" -> {
                    val rumble = airL.step(rng.nextPink(), 160.0, 25.0) * (0.35f + 0.30f * abs(sin(TWO_PI * 0.28 * t)).toFloat())
                    l += rumble; r += rumble
                }
                "underwater_bubbles" -> {
                    val flow = airL.step(rng.nextPink(), 340.0 + 120.0 * sin(TWO_PI * 0.35 * t), 45.0) * 0.26f
                    l += flow; r += flow
                }
                "night_crickets" -> {
                    val chirpGate = max(0.0, sin(TWO_PI * 2.2 * t)) * max(0.0, sin(TWO_PI * 18.0 * t))
                    val chirp = (sin(TWO_PI * 3950.0 * t) * chirpGate).toFloat() * 0.045f
                    l += chirp; r += chirp * 0.9f
                }
                "lofi_garden", "warm_room_tone", "room_tone" -> {
                    val dust = airL.step(rng.nextPink(), 2600.0, 900.0) * 0.035f
                    l += dust; r += dust
                }
                "keynote_pulse", "apple_keynote_minimal", "minimal_pulse" -> {
                    val bpm = if (type == "minimal_pulse") 108.0 else 112.0
                    val pos = (t * bpm / 60.0) % 1.0
                    val kEnv = exp(-pos * 13.0).toFloat()
                    subPh += TWO_PI * (50.0 + 24.0 * exp(-pos * 28.0)) / SAMPLE_RATE
                    val sub = sin(subPh).toFloat() * kEnv * 0.28f
                    l = l * 0.74f + sub; r = r * 0.74f + sub
                }
                "dark_cinema", "dark_cinema_drone" -> {
                    subPh += TWO_PI * 41.2 / SAMPLE_RATE
                    val sub = sin(subPh).toFloat() * 0.24f
                    l += sub; r += sub
                }
            }
            addStereo(dry, rev, totalFrames, i, l * env, r * env, 0.58f)
        }
    }

    // =========================================================================
    // WAV PARSER, EXTERNAL AUDIO DECODER & MASTERING BUS
    // =========================================================================
    private fun parseWav(bytes: ByteArray): WavSample? {
        if (bytes.size < 44) return null
        fun str4(off: Int) = String(bytes, off, 4, Charsets.US_ASCII)
        fun u16(off: Int) = (bytes[off].toInt() and 0xFF) or ((bytes[off + 1].toInt() and 0xFF) shl 8)
        fun u32(off: Int) = (bytes[off].toInt() and 0xFF) or
            ((bytes[off + 1].toInt() and 0xFF) shl 8) or
            ((bytes[off + 2].toInt() and 0xFF) shl 16) or
            ((bytes[off + 3].toInt() and 0xFF) shl 24)
        if (str4(0) != "RIFF" || str4(8) != "WAVE") return null

        var channels = 2; var sampleRate = SAMPLE_RATE; var bits = 16
        var dataOffset = -1; var dataSize = 0; var off = 12
        while (off + 8 <= bytes.size) {
            val id = str4(off); val sz = u32(off + 4).coerceAtLeast(0); val body = off + 8
            if (body + sz > bytes.size && id != "data") break
            if (id == "fmt " && sz >= 16) {
                channels = u16(body + 2).coerceIn(1, 2)
                sampleRate = u32(body + 4).coerceIn(8000, 96000)
                bits = u16(body + 14)
            } else if (id == "data") {
                dataOffset = body; dataSize = min(sz, bytes.size - body); break
            }
            off = body + ((sz + 1) and 1.inv())
        }
        if (dataOffset < 0 || dataSize < 4 || bits != 16) return null
        val frames = dataSize / (channels * 2)
        val stereo = FloatArray(frames * 2)
        var p = dataOffset
        for (i in 0 until frames) {
            val s0 = ((bytes[p].toInt() and 0xFF) or (bytes[p + 1].toInt() shl 8)).toShort() / 32768f; p += 2
            val s1 = if (channels == 2) {
                val v = ((bytes[p].toInt() and 0xFF) or (bytes[p + 1].toInt() shl 8)).toShort() / 32768f; p += 2; v
            } else s0
            stereo[i * 2] = s0; stereo[i * 2 + 1] = s1
        }
        return WavSample(sampleRate, frames, stereo)
    }

    private fun mixWavSample(
        dry: FloatArray, rev: FloatArray, totalFrames: Int, startFrame: Int,
        wav: WavSample, gain: Float, pitch: Float, pan: Float, revSendAmt: Float,
        underwater: Boolean = false
    ) {
        val clampedPan = pan.coerceIn(-1f, 1f)
        val gL = gain * (1f - max(0f, clampedPan)); val gR = gain * (1f + min(0f, clampedPan))
        val step = (wav.sampleRate.toDouble() / SAMPLE_RATE.toDouble()) * pitch.toDouble().coerceIn(0.4, 2.5)
        var pos = 0.0; var outIdx = startFrame; val maxPos = (wav.frames - 1).toDouble()
        val uwL = if (underwater) SilkyAirFilter() else null
        val uwR = if (underwater) SilkyAirFilter() else null
        while (pos < maxPos && outIdx < totalFrames) {
            val i0 = pos.toInt(); val frac = (pos - i0).toFloat()
            val b0 = i0 * 2; val b1 = (i0 + 1) * 2
            val rawL = (wav.stereo[b0] + (wav.stereo[b1] - wav.stereo[b0]) * frac) * gL
            val rawR = (wav.stereo[b0 + 1] + (wav.stereo[b1 + 1] - wav.stereo[b0 + 1]) * frac) * gR
            val l = uwL?.step(rawL, 720.0, 35.0) ?: rawL
            val r = uwR?.step(rawR, 720.0, 35.0) ?: rawR
            addStereo(dry, rev, totalFrames, outIdx, l, r, revSendAmt)
            pos += step; outIdx++
        }
    }

    /** Decodes any user audio file (MP3/WAV/M4A/OGG), trims silence & normalizes to 16-bit Stereo PCM */
    fun decodeAudioUriToNormalizedPcm16(context: Context, uriString: String, maxSeconds: Double = 4.0): ByteArray? {
        val maxFrames = (maxSeconds * SAMPLE_RATE).toInt()
        val raw = decodeAudioUri(context, uriString, maxFrames) ?: return null
        val total = raw.size / 2
        var first = 0
        while (first < total && max(abs(raw[first * 2]), abs(raw[first * 2 + 1])) < 0.008f) first++
        var last = total - 1
        while (last > first && max(abs(raw[last * 2]), abs(raw[last * 2 + 1])) < 0.004f) last--
        val trimmedFrames = (last - first + 1).coerceAtLeast(1)
        if (trimmedFrames < 400) return null

        var peak = 0.001f
        for (i in first..last) {
            peak = max(peak, max(abs(raw[i * 2]), abs(raw[i * 2 + 1])))
        }
        val norm = (0.86f / peak).coerceAtMost(4.0f)
        val fadeIn = min(220, trimmedFrames / 6)
        val fadeOut = min(1100, trimmedFrames / 4)
        val pcm = ByteArray(trimmedFrames * 4)
        var bIdx = 0
        for (k in 0 until trimmedFrames) {
            val env = when {
                k < fadeIn -> k.toFloat() / fadeIn
                k > trimmedFrames - fadeOut -> (trimmedFrames - k).toFloat() / fadeOut
                else -> 1f
            }
            val src = (first + k) * 2
            val sL = (raw[src] * norm * env).coerceIn(-0.98f, 0.98f)
            val sR = (raw[src + 1] * norm * env).coerceIn(-0.98f, 0.98f)
            val vL = (sL * 32767f).toInt().toShort()
            val vR = (sR * 32767f).toInt().toShort()
            pcm[bIdx++] = (vL.toInt() and 0xFF).toByte()
            pcm[bIdx++] = ((vL.toInt() shr 8) and 0xFF).toByte()
            pcm[bIdx++] = (vR.toInt() and 0xFF).toByte()
            pcm[bIdx++] = ((vR.toInt() shr 8) and 0xFF).toByte()
        }
        return pcm
    }

    private fun decodeAudioUri(context: Context, uriString: String, totalFrames: Int): FloatArray? {
        val pfd = context.contentResolver.openFileDescriptor(Uri.parse(uriString), "r") ?: return null
        val outMix = FloatArray(totalFrames * CHANNELS)
        pfd.use { fd ->
            val extractor = MediaExtractor()
            var codec: MediaCodec? = null
            try {
                extractor.setDataSource(fd.fileDescriptor)
                var audioTrack = -1; var format: MediaFormat? = null
                for (i in 0 until extractor.trackCount) {
                    val f = extractor.getTrackFormat(i)
                    val mime = f.getString(MediaFormat.KEY_MIME) ?: continue
                    if (mime.startsWith("audio/")) { audioTrack = i; format = f; break }
                }
                if (audioTrack < 0 || format == null) return null
                extractor.selectTrack(audioTrack)
                val mime = format.getString(MediaFormat.KEY_MIME) ?: return null
                var srcRate = if (format.containsKey(MediaFormat.KEY_SAMPLE_RATE)) format.getInteger(MediaFormat.KEY_SAMPLE_RATE) else SAMPLE_RATE
                var srcCh = if (format.containsKey(MediaFormat.KEY_CHANNEL_COUNT)) format.getInteger(MediaFormat.KEY_CHANNEL_COUNT) else 2

                val dec = MediaCodec.createDecoderByType(mime)
                codec = dec; dec.configure(format, null, null, 0); dec.start()

                val info = MediaCodec.BufferInfo()
                var inputDone = false; var outputDone = false
                var srcIdx = 0L; var dstIdx = 0; var readPos = 0.0; var prevL = 0f; var prevR = 0f
                var stalledPolls = 0

                while (!outputDone && dstIdx < totalFrames && stalledPolls < 500) {
                    var madeProgress = false
                    if (!inputDone) {
                        val inIdx = dec.dequeueInputBuffer(10_000L)
                        if (inIdx >= 0) {
                            val inBuf = dec.getInputBuffer(inIdx)
                            if (inBuf != null) {
                                val sampleSize = extractor.readSampleData(inBuf, 0)
                                if (sampleSize < 0) {
                                    dec.queueInputBuffer(inIdx, 0, 0, 0, MediaCodec.BUFFER_FLAG_END_OF_STREAM)
                                    inputDone = true
                                } else {
                                    dec.queueInputBuffer(inIdx, 0, sampleSize, extractor.sampleTime, 0)
                                    extractor.advance()
                                }
                                madeProgress = true
                            }
                        }
                    }
                    val outIdx = dec.dequeueOutputBuffer(info, 10_000L)
                    when {
                        outIdx == MediaCodec.INFO_OUTPUT_FORMAT_CHANGED -> {
                            madeProgress = true
                            val of = dec.outputFormat
                            if (of.containsKey(MediaFormat.KEY_SAMPLE_RATE)) srcRate = of.getInteger(MediaFormat.KEY_SAMPLE_RATE)
                            if (of.containsKey(MediaFormat.KEY_CHANNEL_COUNT)) srcCh = of.getInteger(MediaFormat.KEY_CHANNEL_COUNT)
                        }
                        outIdx >= 0 -> {
                            madeProgress = true
                            val outBuf = dec.getOutputBuffer(outIdx)
                            if (outBuf != null && info.size > 0) {
                                outBuf.position(info.offset); outBuf.limit(info.offset + info.size)
                                val sb = outBuf.order(ByteOrder.LITTLE_ENDIAN).asShortBuffer()
                                val step = srcRate.toDouble() / SAMPLE_RATE.toDouble()
                                val chCount = srcCh.coerceAtLeast(1)
                                val framesInChunk = sb.remaining() / chCount
                                for (k in 0 until framesInChunk) {
                                    val cL = sb.get() / 32768f
                                    val cR = if (chCount >= 2) sb.get() / 32768f else cL
                                    for (skip in 2 until chCount) sb.get()
                                    if (srcIdx == 0L) { prevL = cL; prevR = cR }
                                    else {
                                        while (dstIdx < totalFrames && readPos <= srcIdx.toDouble()) {
                                            val frac = (readPos - (srcIdx - 1L)).toFloat().coerceIn(0f, 1f)
                                            outMix[dstIdx * 2] = prevL + (cL - prevL) * frac
                                            outMix[dstIdx * 2 + 1] = prevR + (cR - prevR) * frac
                                            dstIdx++; readPos += step
                                        }
                                        prevL = cL; prevR = cR
                                    }
                                    srcIdx++
                                    if (dstIdx >= totalFrames) break
                                }
                            }
                            if ((info.flags and MediaCodec.BUFFER_FLAG_END_OF_STREAM) != 0) outputDone = true
                            dec.releaseOutputBuffer(outIdx, false)
                        }
                    }
                    stalledPolls = if (madeProgress) 0 else stalledPolls + 1
                }
                return if (dstIdx > 0) outMix else null
            } finally {
                runCatching { codec?.stop() }
                runCatching { codec?.release() }
                runCatching { extractor.release() }
            }
        }
    }

    /**
     * Decodes normalized peak waveform amplitudes (0f..1f) from an imported audio URI for Mini-NLE & Audio tab preview.
     */
    fun computeAudioWaveform(context: Context, uriString: String, bars: Int = 48): List<Float> {
        val count = bars.coerceIn(12, 120)
        val dur = getAudioDurationSeconds(context, uriString)?.toDouble()?.coerceIn(0.5, 180.0) ?: return emptyList()
        val totalFrames = (dur * SAMPLE_RATE).toInt().coerceIn(SAMPLE_RATE / 2, SAMPLE_RATE * 180)
        val decoded = runCatching { decodeAudioUri(context, uriString, totalFrames) }.getOrNull() ?: return emptyList()
        val framesPerBar = max(1, totalFrames / count)
        val peaks = MutableList(count) { 0f }
        var maxPeak = 0.001f
        for (b in 0 until count) {
            val startF = b * framesPerBar
            val endF = min(totalFrames, startF + framesPerBar)
            val stride = max(1, (endF - startF) / 64)
            var peak = 0f
            var f = startF
            while (f < endF) {
                val idx = f * CHANNELS
                if (idx + 1 < decoded.size) {
                    val v = max(abs(decoded[idx]), abs(decoded[idx + 1]))
                    if (v > peak) peak = v
                }
                f += stride
            }
            peaks[b] = peak
            if (peak > maxPeak) maxPeak = peak
        }
        return peaks.map { (it / maxPeak).coerceIn(0.08f, 1.0f) }
    }

    private fun masterToPcm16(
        dry: FloatArray, revSend: FloatArray, voiceover: FloatArray?,
        totalFrames: Int, voGain: Float, edgeFade: Boolean
    ): ByteArray {
        val combsL = arrayOf(DampedComb(1557, 0.77f, 0.38f), DampedComb(1617, 0.76f, 0.40f), DampedComb(1491, 0.75f, 0.38f), DampedComb(1422, 0.74f, 0.42f))
        val combsR = arrayOf(DampedComb(1580, 0.77f, 0.38f), DampedComb(1640, 0.76f, 0.40f), DampedComb(1514, 0.75f, 0.38f), DampedComb(1445, 0.74f, 0.42f))
        val apL1 = Allpass(225); val apL2 = Allpass(556)
        val apR1 = Allpass(248); val apR2 = Allpass(579)

        val pcm = ByteArray(totalFrames * CHANNELS * 2)
        val fadeInSamp = if (edgeFade) (0.018 * SAMPLE_RATE).toInt() else 1
        val fadeOutSamp = if (edgeFade) (0.045 * SAMPLE_RATE).toInt() else 1
        var dcL = 0f; var dcR = 0f; var prevInL = 0f; var prevInR = 0f
        var byteIdx = 0

        for (i in 0 until totalFrames) {
            val idx2 = i * CHANNELS
            val inL = revSend[idx2]; val inR = revSend[idx2 + 1]
            var wetL = 0f; var wetR = 0f
            for (c in 0 until 4) {
                wetL += combsL[c].process(inL); wetR += combsR[c].process(inR)
            }
            wetL = apL2.process(apL1.process(wetL * 0.25f))
            wetR = apR2.process(apR1.process(wetR * 0.25f))

            val env = when {
                edgeFade && i < fadeInSamp -> i.toFloat() / fadeInSamp
                edgeFade && i > totalFrames - fadeOutSamp -> (totalFrames - i).toFloat() / fadeOutSamp
                else -> 1f
            }
            val voL = if (voiceover != null) voiceover[idx2] * voGain else 0f
            val voR = if (voiceover != null) voiceover[idx2 + 1] * voGain else 0f

            val mixL = (dry[idx2] + wetL * 0.30f + voL) * env
            val mixR = (dry[idx2 + 1] + wetR * 0.30f + voR) * env
            dcL = mixL - prevInL + 0.996f * dcL; prevInL = mixL
            dcR = mixR - prevInR + 0.996f * dcR; prevInR = mixR

            val outL = tanh((dcL * 0.94).coerceIn(-4.0, 4.0)).toFloat().coerceIn(-0.98f, 0.98f)
            val outR = tanh((dcR * 0.94).coerceIn(-4.0, 4.0)).toFloat().coerceIn(-0.98f, 0.98f)
            val sL = (outL * 32767f).toInt().toShort()
            val sR = (outR * 32767f).toInt().toShort()
            pcm[byteIdx++] = (sL.toInt() and 0xFF).toByte()
            pcm[byteIdx++] = ((sL.toInt() shr 8) and 0xFF).toByte()
            pcm[byteIdx++] = (sR.toInt() and 0xFF).toByte()
            pcm[byteIdx++] = ((sR.toInt() shr 8) and 0xFF).toByte()
        }
        return pcm
    }

    private fun encodePcmToAac(pcm: ByteArray): EncodedAudioTrack {
        val format = MediaFormat.createAudioFormat(MediaFormat.MIMETYPE_AUDIO_AAC, SAMPLE_RATE, CHANNELS).apply {
            setInteger(MediaFormat.KEY_AAC_PROFILE, MediaCodecInfo.CodecProfileLevel.AACObjectLC)
            setInteger(MediaFormat.KEY_BIT_RATE, BIT_RATE)
            setInteger(MediaFormat.KEY_MAX_INPUT_SIZE, 16_384)
        }
        val codec = MediaCodec.createEncoderByType(MediaFormat.MIMETYPE_AUDIO_AAC)
        val packets = mutableListOf<EncodedAudioPacket>()
        var outputFormat: MediaFormat? = null
        val info = MediaCodec.BufferInfo()
        var offset = 0; var inputDone = false; var outputDone = false; var lastPtsUs = -1L
        var stalledPolls = 0

        try {
            codec.configure(format, null, null, MediaCodec.CONFIGURE_FLAG_ENCODE)
            codec.start()

            while (!outputDone) {
                var madeProgress = false
                if (!inputDone) {
                    val inIdx = codec.dequeueInputBuffer(10_000L)
                    if (inIdx >= 0) {
                        val inBuf = codec.getInputBuffer(inIdx)
                        if (inBuf != null) {
                            inBuf.clear()
                            if (offset >= pcm.size) {
                                val eosPts = (offset.toLong() / (CHANNELS * 2)) * 1_000_000L / SAMPLE_RATE
                                codec.queueInputBuffer(inIdx, 0, 0, eosPts, MediaCodec.BUFFER_FLAG_END_OF_STREAM)
                                inputDone = true
                            } else {
                                val chunk = min(inBuf.remaining(), pcm.size - offset)
                                inBuf.put(pcm, offset, chunk)
                                val ptsUs = (offset.toLong() / (CHANNELS * 2)) * 1_000_000L / SAMPLE_RATE
                                offset += chunk
                                codec.queueInputBuffer(inIdx, 0, chunk, ptsUs, 0)
                            }
                            madeProgress = true
                        }
                    }
                }
                val outIdx = codec.dequeueOutputBuffer(info, 10_000L)
                when {
                    outIdx == MediaCodec.INFO_OUTPUT_FORMAT_CHANGED -> {
                        madeProgress = true
                        outputFormat = codec.outputFormat
                    }
                    outIdx >= 0 -> {
                        madeProgress = true
                        val outBuf = codec.getOutputBuffer(outIdx)
                        val isConfig = (info.flags and MediaCodec.BUFFER_FLAG_CODEC_CONFIG) != 0
                        if (!isConfig && info.size > 0 && outBuf != null) {
                            outBuf.position(info.offset); outBuf.limit(info.offset + info.size)
                            val bytes = ByteArray(info.size); outBuf.get(bytes)
                            val safePts = max(lastPtsUs + 1L, info.presentationTimeUs)
                            lastPtsUs = safePts
                            packets += EncodedAudioPacket(bytes, safePts, 0)
                        }
                        if ((info.flags and MediaCodec.BUFFER_FLAG_END_OF_STREAM) != 0) outputDone = true
                        codec.releaseOutputBuffer(outIdx, false)
                    }
                }
                if (madeProgress) {
                    stalledPolls = 0
                } else if (++stalledPolls >= 500) {
                    throw IllegalStateException("Timeout saat menunggu encoder AAC menyelesaikan encoding PCM.")
                }
            }
        } finally {
            runCatching { codec.stop() }
            runCatching { codec.release() }
        }
        val finalFormat = outputFormat ?: throw IllegalStateException("Encoder AAC tidak menghasilkan format audio.")
        return EncodedAudioTrack(finalFormat, packets)
    }
}
