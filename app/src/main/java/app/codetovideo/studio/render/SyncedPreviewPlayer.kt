package app.codetovideo.studio.render

import android.content.Context
import android.media.AudioAttributes
import android.media.AudioFormat
import android.media.AudioTrack
import android.media.PlaybackParams
import app.codetovideo.studio.core.ProjectMetadataParser
import app.codetovideo.studio.core.StudioProject
import kotlinx.coroutines.flow.MutableStateFlow
import kotlinx.coroutines.flow.StateFlow
import kotlinx.coroutines.flow.asStateFlow
import java.util.concurrent.Executors
import java.util.concurrent.atomic.AtomicBoolean
import java.util.concurrent.atomic.AtomicInteger
import java.util.concurrent.atomic.AtomicLong
import kotlin.math.floor

/**
 * Authoritative master clock abstraction for AV-synced preview playback.
 * When audio is active, position is derived directly from [AudioTrack.getPlaybackHeadPosition]
 * (native audio hardware frame counter), NEVER wall-clock `setTimeout` polling.
 */
interface PreviewMasterClock {
    val sampleRate: Int
    val isAudioDriven: Boolean
    fun currentPositionSeconds(): Double
}

/**
 * Hardware-backed clock reading Android [AudioTrack.getPlaybackHeadPosition] as unsigned 32-bit
 * frame count plus the initial seek offset.
 */
class AudioTrackMasterClock(
    private val audioTrack: AudioTrack,
    override val sampleRate: Int = ProceduralAudioEngine.SAMPLE_RATE,
    private val startOffsetFrames: Long = 0L
) : PreviewMasterClock {
    override val isAudioDriven: Boolean = true

    override fun currentPositionSeconds(): Double {
        val rawHead = runCatching { audioTrack.playbackHeadPosition.toLong() and 0xFFFFFFFFL }.getOrDefault(0L)
        val totalAudioFrames = (startOffsetFrames + rawHead).coerceAtLeast(0L)
        return totalAudioFrames.toDouble() / sampleRate.coerceAtLeast(1).toDouble()
    }
}

/**
 * Pure monotonic silent clock used ONLY when the project has no active audio tracks or audio is muted.
 */
class MonotonicSilentClock(
    private val startSec: Double = 0.0,
    private val playbackRate: Double = 1.0,
    private val nanoClock: () -> Long = { System.nanoTime() }
) : PreviewMasterClock {
    override val sampleRate: Int = ProceduralAudioEngine.SAMPLE_RATE
    override val isAudioDriven: Boolean = false
    private val startNano: Long = nanoClock()

    override fun currentPositionSeconds(): Double {
        val elapsedSec = ((nanoClock() - startNano).coerceAtLeast(0L)) / 1_000_000_000.0
        return (startSec + elapsedSec * playbackRate.coerceIn(0.25, 2.0)).coerceAtLeast(0.0)
    }
}

/**
 * Pure, JVM-testable adaptive frame-drop scheduler for [PreviewProfile.FAST_PLAYBACK].
 *
 * Guarantees:
 * - Audio playback remains continuous and authoritative.
 * - If frame rendering lags behind the master audio clock, intermediate visual frames are skipped
 *   cleanly and counted accurately in [droppedFramesTotal].
 * - Never alters [PreviewProfile.REFERENCE] or export determinism.
 */
data class ScheduledPreviewStep(
    val targetFrame: Int,
    val shouldRender: Boolean,
    val droppedInStep: Int,
    val droppedTotal: Int,
    val reachedEnd: Boolean
)

class AdaptivePreviewFrameScheduler(
    private val videoFps: Int,
    private val totalFrames: Int,
    private val loop: Boolean = true
) {
    private var lastRenderedFrame: Int = -1
    private var droppedCounter: Int = 0

    val droppedFramesTotal: Int get() = droppedCounter

    fun reset(startFrame: Int = -1) {
        lastRenderedFrame = startFrame
        droppedCounter = 0
    }

    fun computeStep(
        clockPositionSeconds: Double,
        profile: PreviewProfile
    ): ScheduledPreviewStep {
        val safeTotal = totalFrames.coerceAtLeast(1)
        val safeFps = videoFps.coerceIn(1, 120)
        val rawFrame = floor(clockPositionSeconds.coerceAtLeast(0.0) * safeFps.toDouble()).toInt()
        val reachedEnd = !loop && rawFrame >= safeTotal
        val targetFrame = if (loop) {
            ((rawFrame % safeTotal) + safeTotal) % safeTotal
        } else {
            rawFrame.coerceIn(0, safeTotal - 1)
        }

        if (lastRenderedFrame < 0) {
            lastRenderedFrame = targetFrame
            return ScheduledPreviewStep(
                targetFrame = targetFrame,
                shouldRender = true,
                droppedInStep = 0,
                droppedTotal = droppedCounter,
                reachedEnd = reachedEnd
            )
        }

        if (targetFrame == lastRenderedFrame) {
            return ScheduledPreviewStep(
                targetFrame = targetFrame,
                shouldRender = false,
                droppedInStep = 0,
                droppedTotal = droppedCounter,
                reachedEnd = reachedEnd
            )
        }

        val forwardDelta = if (targetFrame > lastRenderedFrame) {
            targetFrame - lastRenderedFrame
        } else if (loop) {
            (safeTotal - lastRenderedFrame) + targetFrame
        } else {
            0
        }

        val droppedNow = if (profile == PreviewProfile.FAST_PLAYBACK && forwardDelta > 1) {
            forwardDelta - 1
        } else {
            0
        }
        droppedCounter += droppedNow
        lastRenderedFrame = targetFrame

        return ScheduledPreviewStep(
            targetFrame = targetFrame,
            shouldRender = true,
            droppedInStep = droppedNow,
            droppedTotal = droppedCounter,
            reachedEnd = reachedEnd
        )
    }
}

data class SyncedPlaybackState(
    val isPlaying: Boolean = false,
    val isAudioSynced: Boolean = false,
    val currentFrame: Int = 0,
    val positionSeconds: Double = 0.0,
    val droppedFrames: Int = 0,
    val playbackRate: Float = 1.0f,
    val masterVolume: Float = 1.0f,
    val lastError: String? = null
)

/**
 * Multi-track Audio-Synced Preview Player (Phase 5.4):
 * - Mixes Voiceover, BGM (URI or procedural preset), Ambience, and timeline SFX cues using
 *   the streaming PCM pipeline starting from any seek frame.
 * - Drives preview frame synchronization from Android [AudioTrack.getPlaybackHeadPosition]
 *   (authoritative native audio clock) with [AdaptivePreviewFrameScheduler] for `FAST_PLAYBACK`.
 * - Cleanly supports play, pause, resume, seek, speed (0.5x / 1.0x), volume, and cancellation.
 */
class SyncedPreviewPlayer(private val context: Context) {
    private val audioExecutor = Executors.newSingleThreadExecutor { r ->
        Thread(r, "CTV-SyncedPreviewAudio").apply { isDaemon = true }
    }
    private val cancelled = AtomicBoolean(false)
    private val playing = AtomicBoolean(false)
    private val sessionCounter = AtomicLong(0L)
    private val masterVolumeBits = AtomicInteger(java.lang.Float.floatToIntBits(1.0f))

    @Volatile private var activeTrack: AudioTrack? = null
    @Volatile private var activeClock: PreviewMasterClock? = null
    @Volatile private var activeScheduler: AdaptivePreviewFrameScheduler? = null

    private val _state = MutableStateFlow(SyncedPlaybackState())
    val state: StateFlow<SyncedPlaybackState> = _state.asStateFlow()

    fun setVolume(volume: Float) {
        val clamped = volume.coerceIn(0f, 1f)
        masterVolumeBits.set(java.lang.Float.floatToIntBits(clamped))
        runCatching { activeTrack?.setVolume(clamped) }
        _state.value = _state.value.copy(masterVolume = clamped)
    }

    fun start(
        project: StudioProject,
        startFrame: Int,
        playbackRate: Float = 1.0f,
        onFrameTick: (frame: Int, droppedTotal: Int) -> Unit
    ) {
        stopInternal()
        val sessionId = sessionCounter.incrementAndGet()
        cancelled.set(false)
        playing.set(true)

        val settings = project.renderSettings
        val fps = settings.fps.coerceIn(24, 60)
        val totalFrames = settings.totalFrames().coerceAtLeast(1)
        val clampedStartFrame = startFrame.coerceIn(0, totalFrames - 1)
        val startSec = clampedStartFrame.toDouble() / fps.toDouble()
        val safeRate = playbackRate.coerceIn(0.5f, 1.5f)
        val scheduler = AdaptivePreviewFrameScheduler(videoFps = fps, totalFrames = totalFrames, loop = true)
        scheduler.reset(clampedStartFrame)
        activeScheduler = scheduler

        val meta = runCatching { ProjectMetadataParser.parse(project.sourceBody) }.getOrNull()
        val effectiveAudio = project.effectiveAudioConfig(meta)
        val effBgmPreset = if (settings.bgmPreset != "none" && settings.bgmPreset.isNotBlank()) {
            settings.bgmPreset
        } else {
            effectiveAudio.bgmPreset
        }
        val hasAnyAudio = settings.includeAudio && (
            effectiveAudio.cues.isNotEmpty() ||
                effectiveAudio.ambience != "none" ||
                effBgmPreset != "none" ||
                settings.bgmUri.isNotBlank() ||
                settings.voiceoverUri.isNotBlank()
            )

        _state.value = SyncedPlaybackState(
            isPlaying = true,
            isAudioSynced = hasAnyAudio,
            currentFrame = clampedStartFrame,
            positionSeconds = startSec,
            droppedFrames = 0,
            playbackRate = safeRate,
            masterVolume = java.lang.Float.intBitsToFloat(masterVolumeBits.get())
        )

        if (!hasAnyAudio) {
            activeClock = MonotonicSilentClock(startSec = startSec, playbackRate = safeRate.toDouble())
            return
        }

        audioExecutor.execute {
            if (cancelled.get() || sessionCounter.get() != sessionId) return@execute
            try {
                streamAudioSession(
                    project = project,
                    startSec = startSec,
                    playbackRate = safeRate,
                    sessionId = sessionId
                )
            } catch (err: Throwable) {
                if (!cancelled.get() && sessionCounter.get() == sessionId) {
                    activeClock = MonotonicSilentClock(startSec = startSec, playbackRate = safeRate.toDouble())
                    _state.value = _state.value.copy(
                        isAudioSynced = false,
                        lastError = err.message ?: "Preview audio fallback ke mode senyap."
                    )
                }
            }
        }
    }

    /**
     * Advances visual preview according to the authoritative master clock.
     * Returns the scheduled step so Compose / `WebCanvasRuntime` renders only when needed.
     */
    fun pollMasterClock(profile: PreviewProfile): ScheduledPreviewStep? {
        if (!playing.get()) return null
        val clock = activeClock ?: return null
        val scheduler = activeScheduler ?: return null
        val posSec = clock.currentPositionSeconds()
        val step = scheduler.computeStep(posSec, profile)
        _state.value = _state.value.copy(
            isAudioSynced = clock.isAudioDriven,
            currentFrame = step.targetFrame,
            positionSeconds = posSec,
            droppedFrames = step.droppedTotal
        )
        return step
    }

    fun pause() {
        playing.set(false)
        runCatching { activeTrack?.pause() }
        _state.value = _state.value.copy(isPlaying = false)
    }

    fun stop() {
        stopInternal()
        _state.value = _state.value.copy(isPlaying = false)
    }

    fun shutdown() {
        stopInternal()
        audioExecutor.shutdownNow()
    }

    private fun stopInternal() {
        cancelled.set(true)
        playing.set(false)
        sessionCounter.incrementAndGet()
        activeClock = null
        activeScheduler = null
        val track = activeTrack
        activeTrack = null
        if (track != null) {
            runCatching { track.pause() }
            runCatching { track.flush() }
            runCatching { track.stop() }
            runCatching { track.release() }
        }
    }

    private fun streamAudioSession(
        project: StudioProject,
        startSec: Double,
        playbackRate: Float,
        sessionId: Long
    ) {
        val sampleRate = ProceduralAudioEngine.SAMPLE_RATE
        val settings = project.renderSettings
        val durationSec = settings.durationSeconds.coerceIn(1, ProjectMetadataParser.MAX_DURATION_SECONDS)
        val totalAudioFrames = durationSec * sampleRate
        val startOffsetFrames = (startSec * sampleRate).toLong().coerceIn(0L, (totalAudioFrames - 1).coerceAtLeast(0).toLong())

        val minBuf = AudioTrack.getMinBufferSize(
            sampleRate,
            AudioFormat.CHANNEL_OUT_STEREO,
            AudioFormat.ENCODING_PCM_16BIT
        ).coerceAtLeast(8192)
        val track = AudioTrack.Builder()
            .setAudioAttributes(
                AudioAttributes.Builder()
                    .setUsage(AudioAttributes.USAGE_MEDIA)
                    .setContentType(AudioAttributes.CONTENT_TYPE_MUSIC)
                    .build()
            )
            .setAudioFormat(
                AudioFormat.Builder()
                    .setEncoding(AudioFormat.ENCODING_PCM_16BIT)
                    .setSampleRate(sampleRate)
                    .setChannelMask(AudioFormat.CHANNEL_OUT_STEREO)
                    .build()
            )
            .setBufferSizeInBytes(minBuf * 2)
            .setTransferMode(AudioTrack.MODE_STREAM)
            .build()

        try {
            if (cancelled.get() || sessionCounter.get() != sessionId) return
            runCatching {
                if (playbackRate != 1.0f) {
                    track.playbackParams = PlaybackParams().setSpeed(playbackRate)
                }
                track.setVolume(java.lang.Float.intBitsToFloat(masterVolumeBits.get()))
            }
            activeTrack = track

            val meta = runCatching { ProjectMetadataParser.parse(project.sourceBody) }.getOrNull()
            val effectiveAudio = project.effectiveAudioConfig(meta)
            val effBgmPreset = if (settings.bgmPreset != "none" && settings.bgmPreset.isNotBlank()) {
                settings.bgmPreset
            } else {
                effectiveAudio.bgmPreset
            }

            // Prepare external VO & BGM PCM sources (bounded & non-blocking on UI thread)
            val voPcm = settings.voiceoverUri.takeIf { it.isNotBlank() }?.let { uri ->
                runCatching {
                    ProceduralAudioEngine.decodeAudioUriToNormalizedPcm16(context, uri, durationSec.toDouble())
                }.getOrNull()
            }
            val bgmPcm = settings.bgmUri.takeIf { it.isNotBlank() }?.let { uri ->
                runCatching {
                    ProceduralAudioEngine.decodeAudioUriToNormalizedPcm16(context, uri, durationSec.toDouble())
                }.getOrNull()
            } ?: effBgmPreset.takeIf { it != "none" }?.let { preset ->
                runCatching { ProceduralAudioEngine.synthesizeBgmPreviewPcm(preset) }.getOrNull()
            }
            val ambPcm = effectiveAudio.ambience.takeIf { it != "none" }?.let { amb ->
                runCatching { ProceduralAudioEngine.synthesizeAmbiencePreviewPcm(amb) }.getOrNull()
            }

            val voSource = voPcm?.let { pcm16ToStreamingSource(it, offsetFrames = (settings.voiceoverOffsetSec * sampleRate).toInt(), loop = false, gain = settings.voiceoverVolume) }
            val bgmSource = bgmPcm?.let { pcm16ToStreamingSource(it, offsetFrames = 0, loop = settings.bgmLoop || settings.bgmUri.isBlank(), gain = settings.bgmVolume) }
            val ambSource = ambPcm?.let { pcm16ToStreamingSource(it, offsetFrames = 0, loop = true, gain = settings.ambienceVolume * 0.45f) }

            val cueWindows = effectiveAudio.cues.mapNotNull { cue ->
                val resolved = SfxCatalog.resolveAlias(cue.sfx)
                val sfxPcm = runCatching {
                    ProceduralAudioEngine.synthesizeSingleSfxPcm(context, resolved, cue.pitch, cue.pan, cue.reverb)
                }.getOrNull() ?: return@mapNotNull null
                val cueTimeSec = cue.atProgress?.let { it * durationSec.toDouble() } ?: cue.atSeconds
                val startAudioFrame = (cueTimeSec * sampleRate).toInt().coerceIn(0, totalAudioFrames - 1)
                val stereo = pcm16ToStereoFloats(sfxPcm, cue.gain * settings.sfxVolume)
                StreamingSfxWindow(
                    startFrame = startAudioFrame,
                    frames = stereo.size / 2,
                    dryStereo = stereo,
                    revStereo = FloatArray(stereo.size),
                    isImpact = SfxCatalog.isImpactSfx(resolved),
                    impactGain = cue.gain
                )
            }

            if (cancelled.get() || sessionCounter.get() != sessionId) return

            val mixer = StreamingAudioMixer(
                sampleRate = sampleRate,
                chunkFrames = StreamingAudioMixer.DEFAULT_CHUNK_FRAMES,
                edgeFade = true,
                autoDucking = settings.autoDucking
            )

            // AudioTrack.getPlaybackHeadPosition() is cumulative and never resets across loop boundaries;
            // keep the initial startOffsetFrames so modulo-wrapped timeline sync remains seamless on every loop.
            activeClock = AudioTrackMasterClock(
                audioTrack = track,
                sampleRate = sampleRate,
                startOffsetFrames = startOffsetFrames
            )
            track.play()

            // Stream chunks continuously (looping cleanly) while session is active
            var skipFrames = startOffsetFrames.toInt()
            var writeError = false
            while (!cancelled.get() && sessionCounter.get() == sessionId && !writeError) {
                val ambBed = ambSource?.let { src ->
                    listOf(
                        StreamingBedGenerator { chunkStart, chunkCount, _, dry, _ ->
                            val lr = FloatArray(2)
                            for (i in 0 until chunkCount) {
                                src.sampleStereoAt(chunkStart + i, lr)
                                val b = i * 2
                                dry[b] += lr[0]
                                dry[b + 1] += lr[1]
                            }
                        }
                    )
                } ?: emptyList()

                mixer.mixStreaming(
                    totalFrames = totalAudioFrames,
                    voiceover = voSource,
                    bgmSource = bgmSource,
                    bedGenerators = ambBed,
                    sfxWindowProvider = { chunkStart, chunkEnd ->
                        cueWindows.filter { it.startFrame < chunkEnd && it.endFrameExclusive > chunkStart }
                    },
                    isCancelled = { cancelled.get() || sessionCounter.get() != sessionId || writeError }
                ) { pcmChunk, validBytes, chunkStartFrame, framesInChunk ->
                    val chunkEnd = chunkStartFrame + framesInChunk
                    if (chunkEnd > skipFrames) {
                        val dropFrames = (skipFrames - chunkStartFrame).coerceAtLeast(0)
                        val byteOff = dropFrames * 4
                        val byteLen = validBytes - byteOff
                        if (byteLen > 0 && !cancelled.get() && sessionCounter.get() == sessionId && !writeError) {
                            val written = track.write(pcmChunk, byteOff, byteLen, AudioTrack.WRITE_BLOCKING)
                            if (written < 0) {
                                writeError = true
                            }
                        }
                    }
                }
                // Subsequent loops stream audio from frame 0 while playback head stays continuous
                skipFrames = 0
            }
        } finally {
            if (activeTrack === track) {
                activeTrack = null
                activeClock = null
            }
            runCatching { track.pause() }
            runCatching { track.flush() }
            runCatching { track.stop() }
            runCatching { track.release() }
        }
    }

    private fun pcm16ToStereoFloats(pcm: ByteArray, gain: Float): FloatArray {
        val sampleCount = pcm.size / 2
        val out = FloatArray(sampleCount)
        for (i in 0 until sampleCount) {
            val lo = pcm[i * 2].toInt() and 0xFF
            val hi = pcm[i * 2 + 1].toInt() shl 8
            val s = (hi or lo).toShort().toFloat() / 32768f
            out[i] = s * gain
        }
        return out
    }

    private fun pcm16ToStreamingSource(
        pcm: ByteArray,
        offsetFrames: Int,
        loop: Boolean,
        gain: Float
    ): ArrayStreamingPcmSource {
        val floats = pcm16ToStereoFloats(pcm, 1.0f)
        return ArrayStreamingPcmSource(
            samples = floats,
            channels = 2,
            offsetFrames = offsetFrames.coerceAtLeast(0),
            loop = loop,
            gain = gain.coerceAtLeast(0f)
        )
    }
}
