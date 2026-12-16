package app.codetovideo.studio.render

import android.media.MediaCodec
import android.media.MediaCodecInfo
import android.media.MediaFormat
import kotlin.math.PI
import kotlin.math.abs
import kotlin.math.cos
import kotlin.math.exp
import kotlin.math.max
import kotlin.math.min
import kotlin.math.sin
import kotlin.math.tanh

/**
 * Explicit working-memory accounting for [StreamingAudioMixer].
 *
 * Included in [totalMixerWorkingBytes]:
 * - Reusable chunk mixing buffers (`chunkDry`, `chunkRev`, `chunkImpact`, `chunkPcm`)
 * - Persistent Schroeder reverb comb + allpass delay lines
 * - Peak active cue-local synthesis buffer
 *
 * Explicitly excluded (documented transparently):
 * - External caller-supplied decoded VO/BGM audio streams (owned by caller / MediaExtractor)
 * - Platform Android MediaCodec native input/output ring buffers
 */
data class StreamingMixerMemoryAccounting(
    val durationSeconds: Int,
    val chunkFrames: Int,
    val chunkDryBytes: Long,
    val chunkRevBytes: Long,
    val chunkImpactBytes: Long,
    val chunkPcmBytes: Long,
    val reverbDelayLinesBytes: Long,
    val activeCuePeakBytes: Long,
    val totalMixerWorkingBytes: Long,
    val excludedExternalBuffersNote: String = "Excludes caller-owned external VO/BGM source buffers and platform MediaCodec native buffers."
) {
    val totalMixerWorkingMiB: Double get() = totalMixerWorkingBytes.toDouble() / (1024.0 * 1024.0)
}

/**
 * Streaming PCM source abstraction supporting mono (channels = 1) and stereo (channels = 2)
 * float PCM streams with deterministic offset and optional looping.
 */
interface StreamingPcmSource {
    val channels: Int
    val totalSourceFrames: Int
    val offsetFrames: Int
    val loop: Boolean
    val gain: Float

    /** Reads interleaved stereo (L, R) at [globalFrame] into [outLr] (size >= 2). */
    fun sampleStereoAt(globalFrame: Int, outLr: FloatArray)
}

/**
 * Array-backed implementation of [StreamingPcmSource] for both mono and stereo PCM buffers.
 */
class ArrayStreamingPcmSource(
    private val samples: FloatArray,
    override val channels: Int = 2,
    override val offsetFrames: Int = 0,
    override val loop: Boolean = false,
    override val gain: Float = 1.0f
) : StreamingPcmSource {
    init {
        require(channels == 1 || channels == 2) { "Only mono (1) or stereo (2) channels supported, got $channels" }
        require(gain.isFinite() && gain >= 0f) { "gain must be finite and >= 0, got $gain" }
    }

    override val totalSourceFrames: Int = samples.size / channels

    override fun sampleStereoAt(globalFrame: Int, outLr: FloatArray) {
        if (totalSourceFrames <= 0 || gain <= 0f) {
            outLr[0] = 0f
            outLr[1] = 0f
            return
        }
        val rel = globalFrame - offsetFrames
        if (rel < 0) {
            outLr[0] = 0f
            outLr[1] = 0f
            return
        }
        val srcIdx = if (loop) {
            rel % totalSourceFrames
        } else {
            if (rel >= totalSourceFrames) {
                outLr[0] = 0f
                outLr[1] = 0f
                return
            }
            rel
        }
        if (channels == 1) {
            val s = samples[srcIdx] * gain
            outLr[0] = s
            outLr[1] = s
        } else {
            val base = srcIdx * 2
            outLr[0] = samples[base] * gain
            outLr[1] = samples[base + 1] * gain
        }
    }
}

/**
 * Active cue window contributing stereo dry + reverb send samples across one or more chunks.
 */
data class StreamingSfxWindow(
    val startFrame: Int,
    val frames: Int,
    val dryStereo: FloatArray,
    val revStereo: FloatArray,
    val isImpact: Boolean,
    val impactGain: Float
) {
    val endFrameExclusive: Int get() = startFrame + frames
    val memoryBytes: Long get() = (dryStereo.size.toLong() + revStereo.size.toLong()) * 4L
}

/**
 * Stateful procedural bed generator callback invoked per chunk `[chunkStartFrame, chunkStartFrame + chunkFrames)`.
 */
fun interface StreamingBedGenerator {
    fun renderChunk(chunkStartFrame: Int, chunkFrames: Int, totalFrames: Int, dry: FloatArray, rev: FloatArray)
}

class AudioRenderCancelledException(message: String = "Audio render cancelled.") : RuntimeException(message)

/**
 * Chunked Streaming Audio Mixer v11.5 (`< 8 MiB` working memory at 180s renders).
 *
 * Replaces full-duration float/PCM allocation (~254 MiB at 180s) with fixed 4096-frame
 * (~92.8 ms) chunks while maintaining continuous DSP state across chunk boundaries:
 * - Schroeder 4-comb + 2-allpass stereo reverb
 * - Sidechain auto-ducking envelope follower (VO + Impact SFX)
 * - DC blocker & smooth tanh soft-limiter
 * - Edge fade-in / fade-out envelope
 */
class StreamingAudioMixer(
    val sampleRate: Int = ProceduralAudioEngine.SAMPLE_RATE,
    val chunkFrames: Int = DEFAULT_CHUNK_FRAMES,
    val edgeFade: Boolean = true,
    val autoDucking: Boolean = true,
    val duckingStrength: Float = 0.65f
) {
    init {
        require(sampleRate in 8000..192000) { "Unsupported sampleRate: $sampleRate" }
        require(chunkFrames in 256..16384) { "chunkFrames must be in 256..16384, got $chunkFrames" }
    }

    private class DampedComb(size: Int, private val feedback: Float, private val damp: Float) {
        private val buf = FloatArray(size)
        private var idx = 0
        private var store = 0f
        val byteSize: Long get() = buf.size.toLong() * 4L

        fun process(input: Float): Float {
            val out = buf[idx]
            store = out * (1f - damp) + store * damp
            buf[idx] = input + store * feedback
            if (++idx >= buf.size) idx = 0
            return out
        }
    }

    private class Allpass(size: Int, private val feedback: Float = 0.5f) {
        private val buf = FloatArray(size)
        private var idx = 0
        val byteSize: Long get() = buf.size.toLong() * 4L

        fun process(input: Float): Float {
            val bufOut = buf[idx]
            val out = -input + bufOut
            buf[idx] = input + bufOut * feedback
            if (++idx >= buf.size) idx = 0
            return out
        }
    }

    // Reusable chunk buffers (fixed size regardless of 5s or 180s duration)
    private val chunkDry = FloatArray(chunkFrames * 2)
    private val chunkRev = FloatArray(chunkFrames * 2)
    private val chunkImpact = FloatArray(chunkFrames)
    private val chunkPcm = ByteArray(chunkFrames * 4)
    private val scratchVo = FloatArray(2)
    private val scratchBgm = FloatArray(2)

    // Persistent Schroeder reverb state across chunk boundaries
    private val combsL = arrayOf(
        DampedComb(1557, 0.77f, 0.38f),
        DampedComb(1617, 0.76f, 0.40f),
        DampedComb(1491, 0.75f, 0.38f),
        DampedComb(1422, 0.74f, 0.42f)
    )
    private val combsR = arrayOf(
        DampedComb(1580, 0.77f, 0.38f),
        DampedComb(1640, 0.76f, 0.40f),
        DampedComb(1514, 0.75f, 0.38f),
        DampedComb(1445, 0.74f, 0.42f)
    )
    private val apL1 = Allpass(225)
    private val apL2 = Allpass(556)
    private val apR1 = Allpass(248)
    private val apR2 = Allpass(579)

    // Persistent mastering & sidechain state across chunk boundaries
    private var duckEnv = 0f
    private var dcL = 0f
    private var dcR = 0f
    private var prevInL = 0f
    private var prevInR = 0f

    fun reverbStateBytes(): Long {
        var total = 0L
        for (c in combsL) total += c.byteSize
        for (c in combsR) total += c.byteSize
        total += apL1.byteSize + apL2.byteSize + apR1.byteSize + apR2.byteSize
        return total
    }

    /**
     * Streams mixed 16-bit stereo PCM chunks to [onPcmChunk] across `[0, totalFrames)`.
     * Never allocates full-duration buffers.
     */
    fun mixStreaming(
        totalFrames: Int,
        voiceover: StreamingPcmSource? = null,
        bgmSource: StreamingPcmSource? = null,
        bedGenerators: List<StreamingBedGenerator> = emptyList(),
        sfxWindowProvider: (chunkStartFrame: Int, chunkEndExclusive: Int) -> List<StreamingSfxWindow> = { _, _ -> emptyList() },
        canonicalDuckingCurve: DuckingCurveDocument? = null,
        isCancelled: () -> Boolean = { false },
        onPcmChunk: (pcmBytes: ByteArray, byteLength: Int, chunkStartFrame: Int, framesInChunk: Int) -> Unit
    ): StreamingMixerMemoryAccounting {
        require(totalFrames >= 0) { "totalFrames must be >= 0, got $totalFrames" }
        val durationSec = if (totalFrames == 0) 0 else max(1, (totalFrames + sampleRate - 1) / sampleRate)
        val fadeInSamp = if (edgeFade) max(1, (0.018 * sampleRate).toInt()) else 1
        val fadeOutSamp = if (edgeFade) max(1, (0.045 * sampleRate).toInt()) else 1
        val bgmFadeOutFrames = min((1.2 * sampleRate).toInt(), max(1, totalFrames / 5)).coerceAtLeast(1)
        val impactDuckLen = (0.75 * sampleRate).toInt().coerceAtLeast(1)
        var peakCueBytes = 0L

        var globalStart = 0
        while (globalStart < totalFrames) {
            if (isCancelled()) {
                throw AudioRenderCancelledException()
            }
            val n = min(chunkFrames, totalFrames - globalStart)
            val chunkEnd = globalStart + n

            // 1. Clear reusable chunk buffers
            chunkDry.fill(0f, 0, n * 2)
            chunkRev.fill(0f, 0, n * 2)
            chunkImpact.fill(0f, 0, n)

            // 2. Render procedural BGM / Ambience beds into chunk
            var hasBed = bgmSource != null
            if (bedGenerators.isNotEmpty()) {
                hasBed = true
                for (gen in bedGenerators) {
                    gen.renderChunk(globalStart, n, totalFrames, chunkDry, chunkRev)
                }
            }

            // 3. Mix external BGM source (with smooth outro fade)
            if (bgmSource != null) {
                for (i in 0 until n) {
                    val gFrame = globalStart + i
                    bgmSource.sampleStereoAt(gFrame, scratchBgm)
                    val env = if (gFrame > totalFrames - bgmFadeOutFrames) {
                        (totalFrames - gFrame).toFloat() / bgmFadeOutFrames
                    } else 1f
                    val base = i * 2
                    chunkDry[base] += scratchBgm[0] * env
                    chunkDry[base + 1] += scratchBgm[1] * env
                }
            }

            // 4. Fetch active SFX windows overlapping this chunk & compute impact ducking mask
            val activeSfx = sfxWindowProvider(globalStart, chunkEnd)
            var currentCueBytes = 0L
            for (win in activeSfx) {
                currentCueBytes += win.memoryBytes
                if (win.isImpact && autoDucking) {
                    val duckStart = max(globalStart, win.startFrame)
                    val duckEnd = min(chunkEnd, win.startFrame + impactDuckLen)
                    val g = win.impactGain.coerceIn(0f, 1f)
                    for (gf in duckStart until duckEnd) {
                        val k = gf - win.startFrame
                        val u = k.toFloat() / impactDuckLen
                        val env = if (u < 0.06f) u / 0.06f else (1f - (u - 0.06f) / 0.94f)
                        val localIdx = gf - globalStart
                        chunkImpact[localIdx] = max(chunkImpact[localIdx], env.coerceIn(0f, 1f) * g)
                    }
                }
            }
            if (currentCueBytes > peakCueBytes) peakCueBytes = currentCueBytes

            // 5. Sidechain auto-ducking on BGM & Ambience before adding dry SFX
            if (autoDucking && hasBed) {
                if (canonicalDuckingCurve != null) {
                    val invSr = 1.0 / sampleRate.toDouble()
                    for (i in 0 until n) {
                        val gFrame = globalStart + i
                        val base = i * 2
                        val curveGain = canonicalDuckingCurve.evaluateGainLinearAt(gFrame * invSr).toFloat()
                        val impDuck = 1f - (chunkImpact[i] * 0.35f).coerceIn(0f, 0.5f)
                        val duckMult = min(curveGain, impDuck).coerceIn(0f, 1f)
                        chunkDry[base] *= duckMult
                        chunkDry[base + 1] *= duckMult
                        chunkRev[base] *= duckMult
                        chunkRev[base + 1] *= duckMult
                    }
                } else {
                    for (i in 0 until n) {
                        val gFrame = globalStart + i
                        val base = i * 2
                        val voTrig = if (voiceover != null) {
                            voiceover.sampleStereoAt(gFrame, scratchVo)
                            (abs(scratchVo[0]) + abs(scratchVo[1])) * 0.5f
                        } else 0f
                        val impTrig = chunkImpact[i] * 0.35f
                        val trig = max(voTrig, impTrig)
                        if (voiceover != null || impTrig > 0.001f || duckEnv > 0.001f) {
                            val coeff = if (trig > duckEnv) 0.008f else 0.00022f
                            duckEnv += coeff * (trig - duckEnv)
                            val maxDepth = (0.18f + duckingStrength.coerceIn(0f, 1f) * 0.72f).coerceIn(0.10f, 0.90f)
                            val duckMult = 1f - (duckEnv * 4.2f).coerceIn(0f, maxDepth)
                            chunkDry[base] *= duckMult
                            chunkDry[base + 1] *= duckMult
                            chunkRev[base] *= duckMult
                            chunkRev[base + 1] *= duckMult
                        }
                    }
                }
            }

            // 6. Mix overlapping SFX windows into chunkDry & chunkRev
            for (win in activeSfx) {
                val overlapStart = max(globalStart, win.startFrame)
                val overlapEnd = min(chunkEnd, win.endFrameExclusive)
                for (gf in overlapStart until overlapEnd) {
                    val srcBase = (gf - win.startFrame) * 2
                    val dstBase = (gf - globalStart) * 2
                    chunkDry[dstBase] += win.dryStereo[srcBase]
                    chunkDry[dstBase + 1] += win.dryStereo[srcBase + 1]
                    chunkRev[dstBase] += win.revStereo[srcBase]
                    chunkRev[dstBase + 1] += win.revStereo[srcBase + 1]
                }
            }

            // 7. Continuous Schroeder reverb + Voiceover + DC blocker + soft limiter -> PCM16
            var byteIdx = 0
            for (i in 0 until n) {
                val gFrame = globalStart + i
                val base = i * 2
                val inL = chunkRev[base]
                val inR = chunkRev[base + 1]
                var wetL = 0f
                var wetR = 0f
                for (c in 0 until 4) {
                    wetL += combsL[c].process(inL)
                    wetR += combsR[c].process(inR)
                }
                wetL = apL2.process(apL1.process(wetL * 0.25f))
                wetR = apR2.process(apR1.process(wetR * 0.25f))

                val env = when {
                    edgeFade && gFrame < fadeInSamp -> gFrame.toFloat() / fadeInSamp
                    edgeFade && gFrame > totalFrames - fadeOutSamp -> (totalFrames - gFrame).toFloat() / fadeOutSamp
                    else -> 1f
                }

                var voL = 0f
                var voR = 0f
                if (voiceover != null) {
                    voiceover.sampleStereoAt(gFrame, scratchVo)
                    voL = scratchVo[0]
                    voR = scratchVo[1]
                }

                val mixL = (chunkDry[base] + wetL * 0.30f + voL) * env
                val mixR = (chunkDry[base + 1] + wetR * 0.30f + voR) * env
                dcL = mixL - prevInL + 0.996f * dcL
                prevInL = mixL
                dcR = mixR - prevInR + 0.996f * dcR
                prevInR = mixR

                val outL = tanh((dcL * 0.94).coerceIn(-4.0, 4.0)).toFloat().coerceIn(-0.98f, 0.98f)
                val outR = tanh((dcR * 0.94).coerceIn(-4.0, 4.0)).toFloat().coerceIn(-0.98f, 0.98f)
                val sL = (outL * 32767f).toInt().toShort()
                val sR = (outR * 32767f).toInt().toShort()
                chunkPcm[byteIdx++] = (sL.toInt() and 0xFF).toByte()
                chunkPcm[byteIdx++] = ((sL.toInt() shr 8) and 0xFF).toByte()
                chunkPcm[byteIdx++] = (sR.toInt() and 0xFF).toByte()
                chunkPcm[byteIdx++] = ((sR.toInt() shr 8) and 0xFF).toByte()
            }

            onPcmChunk(chunkPcm, n * 4, globalStart, n)
            globalStart = chunkEnd
        }

        val chunkDryBytes = chunkDry.size.toLong() * 4L
        val chunkRevBytes = chunkRev.size.toLong() * 4L
        val chunkImpactBytes = chunkImpact.size.toLong() * 4L
        val chunkPcmBytes = chunkPcm.size.toLong()
        val revBytes = reverbStateBytes()
        val totalWorking = chunkDryBytes + chunkRevBytes + chunkImpactBytes + chunkPcmBytes + revBytes + peakCueBytes
        return StreamingMixerMemoryAccounting(
            durationSeconds = durationSec,
            chunkFrames = chunkFrames,
            chunkDryBytes = chunkDryBytes,
            chunkRevBytes = chunkRevBytes,
            chunkImpactBytes = chunkImpactBytes,
            chunkPcmBytes = chunkPcmBytes,
            reverbDelayLinesBytes = revBytes,
            activeCuePeakBytes = peakCueBytes,
            totalMixerWorkingBytes = totalWorking
        )
    }

    /**
     * Streams PCM chunks directly into Android MediaCodec AAC encoder without allocating a full-duration
     * PCM ByteArray. Preserves [MediaCodec.BufferInfo.flags] (non-config) and strictly monotonic PTS.
     */
    fun encodeStreamingToAac(
        totalFrames: Int,
        bitRate: Int = 160_000,
        voiceover: StreamingPcmSource? = null,
        bgmSource: StreamingPcmSource? = null,
        bedGenerators: List<StreamingBedGenerator> = emptyList(),
        sfxWindowProvider: (chunkStartFrame: Int, chunkEndExclusive: Int) -> List<StreamingSfxWindow> = { _, _ -> emptyList() },
        canonicalDuckingCurve: DuckingCurveDocument? = null,
        isCancelled: () -> Boolean = { false }
    ): EncodedAudioTrack {
        val format = MediaFormat.createAudioFormat(MediaFormat.MIMETYPE_AUDIO_AAC, sampleRate, 2).apply {
            setInteger(MediaFormat.KEY_AAC_PROFILE, MediaCodecInfo.CodecProfileLevel.AACObjectLC)
            setInteger(MediaFormat.KEY_BIT_RATE, bitRate)
            setInteger(MediaFormat.KEY_MAX_INPUT_SIZE, max(16_384, chunkFrames * 4))
        }
        val codec = MediaCodec.createEncoderByType(MediaFormat.MIMETYPE_AUDIO_AAC)
        val packets = mutableListOf<EncodedAudioPacket>()
        var outputFormat: MediaFormat? = null
        val info = MediaCodec.BufferInfo()
        var totalBytesFed = 0L
        var lastPtsUs = -1L

        fun drainOutput(waitForEos: Boolean) {
            var emptyPolls = 0
            while (true) {
                if (isCancelled()) throw AudioRenderCancelledException()
                val outIdx = codec.dequeueOutputBuffer(info, if (waitForEos) 10_000L else 0L)
                when {
                    outIdx == MediaCodec.INFO_TRY_AGAIN_LATER -> {
                        if (!waitForEos) return
                        emptyPolls++
                        if (emptyPolls >= 500) {
                            throw IllegalStateException("Timeout saat menunggu encoder AAC menyelesaikan stream audio.")
                        }
                    }
                    outIdx == MediaCodec.INFO_OUTPUT_FORMAT_CHANGED -> {
                        emptyPolls = 0
                        outputFormat = codec.outputFormat
                    }
                    outIdx >= 0 -> {
                        emptyPolls = 0
                        val outBuf = codec.getOutputBuffer(outIdx)
                        val isConfig = (info.flags and MediaCodec.BUFFER_FLAG_CODEC_CONFIG) != 0
                        val isEos = (info.flags and MediaCodec.BUFFER_FLAG_END_OF_STREAM) != 0
                        if (!isConfig && info.size > 0 && outBuf != null) {
                            outBuf.position(info.offset)
                            outBuf.limit(info.offset + info.size)
                            val bytes = ByteArray(info.size)
                            outBuf.get(bytes)
                            val safePts = max(lastPtsUs + 1L, info.presentationTimeUs)
                            lastPtsUs = safePts
                            val preservedFlags = info.flags and MediaCodec.BUFFER_FLAG_END_OF_STREAM.inv()
                            packets += EncodedAudioPacket(bytes, safePts, preservedFlags)
                        }
                        codec.releaseOutputBuffer(outIdx, false)
                        if (isEos) return
                    }
                }
            }
        }

        try {
            codec.configure(format, null, null, MediaCodec.CONFIGURE_FLAG_ENCODE)
            codec.start()

            mixStreaming(
                totalFrames = totalFrames,
                voiceover = voiceover,
                bgmSource = bgmSource,
                bedGenerators = bedGenerators,
                sfxWindowProvider = sfxWindowProvider,
                canonicalDuckingCurve = canonicalDuckingCurve,
                isCancelled = isCancelled
            ) { pcmBytes, byteLength, _, _ ->
                var offset = 0
                while (offset < byteLength) {
                    if (isCancelled()) throw AudioRenderCancelledException()
                    val inIdx = codec.dequeueInputBuffer(10_000L)
                    if (inIdx >= 0) {
                        val inBuf = codec.getInputBuffer(inIdx)!!
                        inBuf.clear()
                        val toCopy = min(inBuf.remaining(), byteLength - offset)
                        inBuf.put(pcmBytes, offset, toCopy)
                        val ptsUs = (totalBytesFed / 4L) * 1_000_000L / sampleRate
                        totalBytesFed += toCopy
                        offset += toCopy
                        codec.queueInputBuffer(inIdx, 0, toCopy, ptsUs, 0)
                    }
                    drainOutput(waitForEos = false)
                }
            }

            // Signal EOS cleanly with bounded retry + cancellation check
            var eosQueued = false
            var eosAttempts = 0
            while (!eosQueued && eosAttempts < 500) {
                if (isCancelled()) throw AudioRenderCancelledException()
                val inIdx = codec.dequeueInputBuffer(10_000L)
                if (inIdx >= 0) {
                    val eosPts = (totalBytesFed / 4L) * 1_000_000L / sampleRate
                    codec.queueInputBuffer(inIdx, 0, 0, eosPts, MediaCodec.BUFFER_FLAG_END_OF_STREAM)
                    eosQueued = true
                } else {
                    eosAttempts++
                    drainOutput(waitForEos = false)
                }
            }
            if (!eosQueued) {
                throw IllegalStateException("Timeout saat mengirim sinyal EOS ke encoder AAC.")
            }
            drainOutput(waitForEos = true)
        } finally {
            runCatching { codec.stop() }
            runCatching { codec.release() }
        }

        val finalFormat = outputFormat
            ?: throw IllegalStateException("Encoder AAC tidak menghasilkan format audio.")
        return EncodedAudioTrack(finalFormat, packets)
    }

    companion object {
        const val DEFAULT_CHUNK_FRAMES = 4096
        const val MAX_ALLOWED_WORKING_MEMORY_BYTES = 8L * 1024L * 1024L

        /**
         * Creates a deterministic continuous stereo tone bed generator (useful for testing
         * chunk-boundary phase continuity and seamless streaming output).
         */
        fun continuousSineBed(freqHz: Double, amplitude: Float, reverbSend: Float = 0.08f, sampleRate: Int = 44100): StreamingBedGenerator {
            val omega = 2.0 * PI * freqHz / sampleRate
            return StreamingBedGenerator { chunkStart, chunkFrames, _, dry, rev ->
                for (i in 0 until chunkFrames) {
                    val gf = chunkStart + i
                    val sL = (sin(omega * gf) * amplitude).toFloat()
                    val sR = (cos(omega * gf) * amplitude).toFloat()
                    val base = i * 2
                    dry[base] += sL
                    dry[base + 1] += sR
                    rev[base] += sL * reverbSend
                    rev[base + 1] += sR * reverbSend
                }
            }
        }
    }
}
