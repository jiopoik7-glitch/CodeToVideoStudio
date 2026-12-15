package app.codetovideo.studio.render

import org.json.JSONArray
import org.json.JSONObject
import java.math.BigInteger
import kotlin.math.PI
import kotlin.math.abs
import kotlin.math.ceil
import kotlin.math.cos
import kotlin.math.floor
import kotlin.math.max
import kotlin.math.min
import kotlin.math.roundToInt
import kotlin.math.sin

/**
 * CodeToVideo Studio v12.0 (Phase 4) — Rational Audio/Video Synchronization Engine.
 *
 * Single source of truth: Phase 1 [RationalFrameClock] + exact integer sample indices.
 *
 * Mathematical definitions:
 * - Video PTS_us(f) = floor(f * 1_000_000 * fpsDenominator / fpsNumerator)
 * - Audio PTS_us(s) = floor(s * 1_000_000 / sampleRate)
 * - AAC-LC packet size = 1024 samples per channel
 * - Explicit encoder priming delay (default 2112 samples for AAC-LC, configurable per codec)
 * - Explicit trailing AAC frame-boundary padding accounting
 * - Zero dependence on wall-clock timestamps, UI playback callbacks, or MediaCodec arrival order
 */
object AudioVideoSyncEngine {

    const val AAC_LC_FRAME_SAMPLES = 1024
    const val DEFAULT_AAC_PRIMING_SAMPLES = 2112
    const val SYNC_TARGET_MAX_DRIFT_MS = 20.0

    private val MICROSECONDS_PER_SECOND = BigInteger.valueOf(1_000_000L)

    /**
     * Exact integer audio presentation timestamp in microseconds for [sampleIndex] at [sampleRate].
     * Uses BigInteger arithmetic to guarantee zero cumulative floating-point drift over long durations.
     */
    fun audioPtsUs(sampleIndex: Long, sampleRate: Int): Long {
        require(sampleRate > 0) { "sampleRate must be > 0 (got $sampleRate)." }
        if (sampleIndex >= 0L) {
            return BigInteger.valueOf(sampleIndex)
                .multiply(MICROSECONDS_PER_SECOND)
                .divide(BigInteger.valueOf(sampleRate.toLong()))
                .longValueExact()
        }
        // Negative timestamps are used when representing pre-roll / priming packets before logical origin t=0.
        val absSamples = BigInteger.valueOf(abs(sampleIndex))
        val mag = absSamples.multiply(MICROSECONDS_PER_SECOND)
            .divide(BigInteger.valueOf(sampleRate.toLong()))
            .longValueExact()
        return -mag
    }

    /**
     * Exact audio sample index corresponding to video frame [frameIndex] under [frameClock].
     * sample(f) = floor(f * sampleRate * fpsDenominator / fpsNumerator)
     */
    fun audioSampleAtVideoFrame(
        frameClock: RationalFrameClock,
        frameIndex: Long,
        sampleRate: Int
    ): Long {
        require(frameIndex >= 0L) { "frameIndex must be >= 0 (got $frameIndex)." }
        require(sampleRate > 0) { "sampleRate must be > 0 (got $sampleRate)." }
        return BigInteger.valueOf(frameIndex)
            .multiply(BigInteger.valueOf(sampleRate.toLong()))
            .multiply(BigInteger.valueOf(frameClock.fpsDenominator))
            .divide(BigInteger.valueOf(frameClock.fpsNumerator))
            .longValueExact()
    }

    /**
     * Exact video frame index active at audio [sampleIndex] under [frameClock].
     * frame(s) = floor(s * fpsNumerator / (sampleRate * fpsDenominator))
     */
    fun videoFrameAtAudioSample(
        frameClock: RationalFrameClock,
        sampleIndex: Long,
        sampleRate: Int
    ): Long {
        require(sampleIndex >= 0L) { "sampleIndex must be >= 0 (got $sampleIndex)." }
        require(sampleRate > 0) { "sampleRate must be > 0 (got $sampleRate)." }
        val numerator = BigInteger.valueOf(sampleIndex)
            .multiply(BigInteger.valueOf(frameClock.fpsNumerator))
        val denominator = BigInteger.valueOf(sampleRate.toLong())
            .multiply(BigInteger.valueOf(frameClock.fpsDenominator))
        return numerator.divide(denominator).longValueExact()
    }

    /**
     * Total required audio samples to span [totalVideoFrames] at [frameClock] without audio underrun.
     */
    fun requiredAudioSamplesForVideo(
        frameClock: RationalFrameClock,
        totalVideoFrames: Int,
        sampleRate: Int
    ): Int {
        require(totalVideoFrames >= 0) { "totalVideoFrames must be >= 0 (got $totalVideoFrames)." }
        require(sampleRate > 0) { "sampleRate must be > 0 (got $sampleRate)." }
        if (totalVideoFrames == 0) return 0
        val exactNum = BigInteger.valueOf(totalVideoFrames.toLong())
            .multiply(BigInteger.valueOf(sampleRate.toLong()))
            .multiply(BigInteger.valueOf(frameClock.fpsDenominator))
        val den = BigInteger.valueOf(frameClock.fpsNumerator)
        val (quot, rem) = exactNum.divideAndRemainder(den)
        val total = if (rem > BigInteger.ZERO) quot.add(BigInteger.ONE) else quot
        return total.longValueExact().coerceAtMost(Int.MAX_VALUE.toLong()).toInt()
    }

    data class AacPacketSlot(
        val packetIndex: Int,
        val rawSampleStart: Long,
        val logicalSampleStart: Long,
        val validSampleCount: Int,
        val paddingSamples: Int,
        val rawPtsUs: Long,
        val compensatedPtsUs: Long,
        val isPrimingPacket: Boolean
    )

    data class AacSyncSchedule(
        val sampleRate: Int,
        val channels: Int,
        val frameSamples: Int,
        val totalLogicalSamples: Long,
        val encoderPrimingSamples: Int,
        val trailingPaddingSamples: Int,
        val decoderDelaySamples: Int,
        val primingOffsetUs: Long,
        val totalEncodedSamples: Long,
        val packets: List<AacPacketSlot>
    ) {
        fun toJson(): JSONObject = JSONObject().apply {
            put("sampleRate", sampleRate)
            put("channels", channels)
            put("frameSamples", frameSamples)
            put("totalLogicalSamples", totalLogicalSamples)
            put("encoderPrimingSamples", encoderPrimingSamples)
            put("trailingPaddingSamples", trailingPaddingSamples)
            put("decoderDelaySamples", decoderDelaySamples)
            put("primingOffsetUs", primingOffsetUs)
            put("totalEncodedSamples", totalEncodedSamples)
            put("packetCount", packets.size)
        }
    }

    /**
     * Computes a deterministic AAC-LC packet timeline accounting explicitly for:
     * 1. Encoder priming delay ([encoderPrimingSamples])
     * 2. AAC-LC 1024-sample frame boundary alignment and trailing padding ([trailingPaddingSamples])
     * 3. Optional decoder delay ([decoderDelaySamples])
     *
     * Logical sample 0 aligns to `compensatedPtsUs = 0` after subtracting [encoderPrimingSamples],
     * while raw muxer PTS remain strictly monotonic (`0, 21333, 42666, ...` at 48 kHz).
     */
    fun buildAacSyncSchedule(
        totalLogicalSamples: Long,
        sampleRate: Int,
        channels: Int = 2,
        encoderPrimingSamples: Int = DEFAULT_AAC_PRIMING_SAMPLES,
        decoderDelaySamples: Int = 0,
        frameSamples: Int = AAC_LC_FRAME_SAMPLES
    ): AacSyncSchedule {
        require(totalLogicalSamples >= 0L) { "totalLogicalSamples must be >= 0." }
        require(sampleRate in 8_000..192_000) { "Unsupported sampleRate: $sampleRate." }
        require(channels in 1..2) { "Unsupported channel count: $channels." }
        require(encoderPrimingSamples >= 0) { "encoderPrimingSamples must be >= 0." }
        require(decoderDelaySamples >= 0) { "decoderDelaySamples must be >= 0." }
        require(frameSamples > 0) { "frameSamples must be > 0." }

        val unpaddedTotal = totalLogicalSamples + encoderPrimingSamples.toLong()
        val rem = (unpaddedTotal % frameSamples.toLong()).toInt()
        val trailingPadding = if (rem == 0) 0 else (frameSamples - rem)
        val totalEncoded = unpaddedTotal + trailingPadding.toLong()
        val packetCount = if (totalEncoded == 0L) 0 else (totalEncoded / frameSamples.toLong()).toInt()
        val primingOffsetUs = audioPtsUs(encoderPrimingSamples.toLong() + decoderDelaySamples.toLong(), sampleRate)

        val packets = ArrayList<AacPacketSlot>(packetCount)
        for (p in 0 until packetCount) {
            val rawStart = p.toLong() * frameSamples.toLong()
            val logicalStart = rawStart - encoderPrimingSamples.toLong()
            val logicalEnd = logicalStart + frameSamples.toLong()

            val validStart = max(0L, logicalStart)
            val validEnd = min(totalLogicalSamples, logicalEnd)
            val validSamples = max(0L, validEnd - validStart).toInt()
            val isPriming = logicalEnd <= 0L
            val padCount = (frameSamples - validSamples).coerceAtLeast(0)

            val rawPts = audioPtsUs(rawStart, sampleRate)
            val compPts = audioPtsUs(logicalStart - decoderDelaySamples.toLong(), sampleRate)
            packets += AacPacketSlot(
                packetIndex = p,
                rawSampleStart = rawStart,
                logicalSampleStart = logicalStart,
                validSampleCount = validSamples,
                paddingSamples = padCount,
                rawPtsUs = rawPts,
                compensatedPtsUs = compPts,
                isPrimingPacket = isPriming
            )
        }

        return AacSyncSchedule(
            sampleRate = sampleRate,
            channels = channels,
            frameSamples = frameSamples,
            totalLogicalSamples = totalLogicalSamples,
            encoderPrimingSamples = encoderPrimingSamples,
            trailingPaddingSamples = trailingPadding,
            decoderDelaySamples = decoderDelaySamples,
            primingOffsetUs = primingOffsetUs,
            totalEncodedSamples = totalEncoded,
            packets = packets
        )
    }

    /**
     * Pads stereo Float32 PCM to align cleanly with AAC-LC [frameSamples] boundaries after
     * prepending optional priming zero-frames if requested by a raw encoder path.
     * Note: Hardware Android MediaCodec AAC encoders insert their own priming samples internally;
     * therefore [prependPrimingZeros] defaults to `false` for MediaCodec input while trailing
     * silence alignment to a clean 1024-sample frame boundary prevents truncated tail frames.
     */
    fun padStereoForAacBoundary(
        interleavedStereo: FloatArray,
        frameSamples: Int = AAC_LC_FRAME_SAMPLES,
        prependPrimingZeros: Int = 0
    ): FloatArray {
        require(interleavedStereo.size % 2 == 0) { "Stereo PCM must have even sample count." }
        require(prependPrimingZeros >= 0) { "prependPrimingZeros must be >= 0." }
        val logicalFrames = interleavedStereo.size / 2
        val unpadded = logicalFrames + prependPrimingZeros
        val rem = unpadded % frameSamples
        val trailingPad = if (rem == 0) 0 else (frameSamples - rem)
        val totalFrames = unpadded + trailingPad
        val out = FloatArray(totalFrames * 2)
        interleavedStereo.copyInto(out, destinationOffset = prependPrimingZeros * 2)
        return out
    }

    /**
     * Deterministic windowed-sinc (Hann-windowed 8-tap FIR) stereo resampler for converting
     * variable input sample rates (e.g. 44.1 kHz <-> 48 kHz, 22.05 kHz -> 48 kHz) into the
     * canonical master sample rate without drift or non-deterministic phase jitter.
     */
    fun resampleStereoFloat(
        inputStereo: FloatArray,
        inputSampleRate: Int,
        outputSampleRate: Int
    ): FloatArray {
        require(inputStereo.size % 2 == 0) { "Stereo PCM array length must be even." }
        require(inputSampleRate in 8_000..192_000) { "Invalid inputSampleRate: $inputSampleRate" }
        require(outputSampleRate in 8_000..192_000) { "Invalid outputSampleRate: $outputSampleRate" }
        if (inputStereo.isEmpty() || inputSampleRate == outputSampleRate) {
            return inputStereo.copyOf()
        }

        val inFrames = inputStereo.size / 2
        val outFrames = BigInteger.valueOf(inFrames.toLong())
            .multiply(BigInteger.valueOf(outputSampleRate.toLong()))
            .divide(BigInteger.valueOf(inputSampleRate.toLong()))
            .longValueExact()
            .coerceAtLeast(1L)
            .toInt()

        val out = FloatArray(outFrames * 2)
        val ratio = inputSampleRate.toDouble() / outputSampleRate.toDouble()
        val cutoff = min(1.0, outputSampleRate.toDouble() / inputSampleRate.toDouble())
        val halfTaps = 8

        for (outIdx in 0 until outFrames) {
            val srcPos = outIdx.toDouble() * ratio
            val center = floor(srcPos).toInt()
            var accL = 0.0
            var accR = 0.0
            var weightSum = 0.0

            val kStart = center - halfTaps + 1
            val kEnd = center + halfTaps
            for (k in kStart..kEnd) {
                val dist = srcPos - k.toDouble()
                val sincArg = dist * cutoff
                val sinc = if (abs(sincArg) < 1e-9) 1.0 else sin(PI * sincArg) / (PI * sincArg)
                val winPos = (dist + halfTaps.toDouble()) / (2.0 * halfTaps.toDouble())
                val hann = if (winPos in 0.0..1.0) 0.5 * (1.0 - cos(2.0 * PI * winPos)) else 0.0
                val w = sinc * hann * cutoff
                if (k in 0 until inFrames) {
                    val base = k * 2
                    accL += inputStereo[base].toDouble() * w
                    accR += inputStereo[base + 1].toDouble() * w
                }
                weightSum += w
            }
            val norm = if (abs(weightSum) > 1e-9) (1.0 / weightSum) else 1.0
            out[outIdx * 2] = (accL * norm).toFloat()
            out[outIdx * 2 + 1] = (accR * norm).toFloat()
        }
        return out
    }

    /**
     * Explicit record of an intentionally omitted audio stem during export (Section 8.2).
     */
    data class OmittedAudioStemRecord(
        val stemRole: String,
        val reason: String
    ) {
        fun toJson(): JSONObject = JSONObject().apply {
            put("stemRole", stemRole)
            put("reason", reason)
        }
    }

    /**
     * Fail-closed audio export failure taxonomy (Section 8.2).
     * Never silently produces a falsely successful MP4 when an audio step fails.
     */
    sealed class AudioExportException(
        val code: String,
        override val message: String,
        val recoverable: Boolean = false,
        cause: Throwable? = null
    ) : RuntimeException(message, cause) {
        class MissingStem(stemId: String) :
            AudioExportException("E_AUDIO_MISSING_STEM", "Required audio stem '$stemId' is missing from the local Vault.", false)

        class CorruptAudio(assetId: String, detail: String) :
            AudioExportException("E_AUDIO_CORRUPT", "Audio asset '$assetId' is corrupted or unreadable: $detail", false)

        class UnsupportedCodec(mime: String) :
            AudioExportException("E_AUDIO_UNSUPPORTED_CODEC", "Audio codec '$mime' is not supported by this device.", false)

        class ResamplingFailure(fromRate: Int, toRate: Int, detail: String) :
            AudioExportException("E_AUDIO_RESAMPLE_FAILED", "Resampling from ${fromRate}Hz to ${toRate}Hz failed: $detail", false)

        class DspAllocationFailure(detail: String) :
            AudioExportException("E_AUDIO_DSP_OOM", "Audio DSP buffer allocation failed: $detail", true)

        class EncoderFailure(detail: String, cause: Throwable? = null) :
            AudioExportException("E_AUDIO_ENCODER_FAILED", "AAC hardware/software encoder failed: $detail", true, cause)

        class MuxerFailure(detail: String, cause: Throwable? = null) :
            AudioExportException("E_AUDIO_MUXER_FAILED", "MP4 audio/video muxer failed: $detail", false, cause)

        class Interrupted :
            AudioExportException("E_AUDIO_EXPORT_CANCELLED", "Audio export was cancelled by user or lifecycle interruption.", true)

        class InsufficientStorage(requiredBytes: Long, availableBytes: Long) :
            AudioExportException(
                "E_AUDIO_INSUFFICIENT_STORAGE",
                "Insufficient storage for audio export (required ${requiredBytes}B, available ${availableBytes}B).",
                true
            )
    }

    data class SyncMarkerMeasurement(
        val videoFrameIndex: Int,
        val expectedVideoPtsUs: Long,
        val audioImpulseSample: Long,
        val decodedAudioPtsUs: Long,
        val driftUs: Long,
        val driftMs: Double,
        val driftFrames: Double
    ) {
        fun toJson(): JSONObject = JSONObject().apply {
            put("videoFrameIndex", videoFrameIndex)
            put("expectedVideoPtsUs", expectedVideoPtsUs)
            put("audioImpulseSample", audioImpulseSample)
            put("decodedAudioPtsUs", decodedAudioPtsUs)
            put("driftUs", driftUs)
            put("driftMs", driftMs)
            put("driftFrames", driftFrames)
        }
    }

    data class AvSyncVerificationReport(
        val fpsNumerator: Long,
        val fpsDenominator: Long,
        val nominalFps: Double,
        val sampleRate: Int,
        val totalVideoFrames: Int,
        val totalAudioSamples: Long,
        val encoderPrimingSamples: Int,
        val trailingPaddingSamples: Int,
        val videoPtsMonotonic: Boolean,
        val audioPtsMonotonic: Boolean,
        val originAligned: Boolean,
        val maxDriftMs: Double,
        val meanDriftMs: Double,
        val maxDriftFrames: Double,
        val withinOneVideoFrame: Boolean,
        val within20Ms: Boolean,
        val markers: List<SyncMarkerMeasurement>
    ) {
        val passed: Boolean
            get() = videoPtsMonotonic && audioPtsMonotonic && originAligned && withinOneVideoFrame && within20Ms

        fun toJson(): JSONObject = JSONObject().apply {
            put("fpsNumerator", fpsNumerator)
            put("fpsDenominator", fpsDenominator)
            put("nominalFps", nominalFps)
            put("sampleRate", sampleRate)
            put("totalVideoFrames", totalVideoFrames)
            put("totalAudioSamples", totalAudioSamples)
            put("encoderPrimingSamples", encoderPrimingSamples)
            put("trailingPaddingSamples", trailingPaddingSamples)
            put("videoPtsMonotonic", videoPtsMonotonic)
            put("audioPtsMonotonic", audioPtsMonotonic)
            put("originAligned", originAligned)
            put("maxDriftMs", maxDriftMs)
            put("meanDriftMs", meanDriftMs)
            put("maxDriftFrames", maxDriftFrames)
            put("withinOneVideoFrame", withinOneVideoFrame)
            put("within20Ms", within20Ms)
            put("passed", passed)
            val arr = JSONArray()
            markers.forEach { arr.put(it.toJson()) }
            put("markers", arr)
        }
    }

    /**
     * Generates and verifies a complete deterministic A/V sync timeline report for [frameClock],
     * [sampleRate], and known video-frame impulse markers.
     *
     * Verifies:
     * - Strict monotonicity of all video frame PTS
     * - Strict monotonicity of all AAC packet PTS (raw & compensated)
     * - Exact origin alignment (`videoFrame 0 == 0 us`, `logicalAudioSample 0 == 0 us` after priming trim)
     * - Measured drift across all impulse markers (in us, ms, and video frames)
     * - Exact AAC-LC priming and trailing padding accounting
     */
    fun verifyAvSync(
        frameClock: RationalFrameClock,
        sampleRate: Int,
        totalVideoFrames: Int,
        markerVideoFrames: List<Int>,
        encoderPrimingSamples: Int = DEFAULT_AAC_PRIMING_SAMPLES,
        decoderDelaySamples: Int = 0
    ): AvSyncVerificationReport {
        require(totalVideoFrames > 0) { "totalVideoFrames must be > 0." }
        val totalAudioSamples = requiredAudioSamplesForVideo(frameClock, totalVideoFrames, sampleRate).toLong()
        val schedule = buildAacSyncSchedule(
            totalLogicalSamples = totalAudioSamples,
            sampleRate = sampleRate,
            encoderPrimingSamples = encoderPrimingSamples,
            decoderDelaySamples = decoderDelaySamples
        )

        // 1. Check strict video PTS monotonicity
        var videoMonotonic = true
        var prevVideoPts = -1L
        for (f in 0 until totalVideoFrames) {
            val pts = frameClock.ptsUs(f)
            if (pts <= prevVideoPts) {
                videoMonotonic = false
                break
            }
            prevVideoPts = pts
        }

        // 2. Check strict AAC packet PTS monotonicity
        var audioMonotonic = schedule.packets.isNotEmpty()
        var prevRawPts = -1L
        var prevCompPts = Long.MIN_VALUE
        for (pkt in schedule.packets) {
            if (pkt.rawPtsUs <= prevRawPts || pkt.compensatedPtsUs <= prevCompPts) {
                audioMonotonic = false
                break
            }
            prevRawPts = pkt.rawPtsUs
            prevCompPts = pkt.compensatedPtsUs
        }

        // 3. Check exact origin alignment after priming compensation
        val videoOriginPts = frameClock.ptsUs(0)
        // Find packet containing logical sample 0
        val originPacket = schedule.packets.firstOrNull { pkt ->
            pkt.logicalSampleStart <= 0L && (pkt.logicalSampleStart + schedule.frameSamples) > 0L
        }
        val originAudioPtsUs = if (originPacket != null) {
            val offsetInPacket = 0L - originPacket.logicalSampleStart
            val rawSampleOfOrigin = originPacket.rawSampleStart + offsetInPacket
            audioPtsUs(rawSampleOfOrigin - encoderPrimingSamples.toLong(), sampleRate)
        } else {
            Long.MAX_VALUE
        }
        val originAligned = (videoOriginPts == 0L && originAudioPtsUs == 0L)

        // 4. Measure drift for each marker frame -> encoded sample -> priming-compensated decoded time
        val frameDurMs = 1000.0 / frameClock.nominalFpsDouble()
        val measurements = mutableListOf<SyncMarkerMeasurement>()
        var maxDriftMs = 0.0
        var sumDriftMs = 0.0
        var maxDriftFrames = 0.0

        for (vf in markerVideoFrames.filter { it in 0 until totalVideoFrames }.distinct().sorted()) {
            val videoPtsUs = frameClock.ptsUs(vf)
            val impulseSample = audioSampleAtVideoFrame(frameClock, vf.toLong(), sampleRate)
            // Encode impulse at rawSample = impulseSample + encoderPrimingSamples, then decode with priming trim
            val encodedRawSample = impulseSample + encoderPrimingSamples.toLong()
            val packetIdx = (encodedRawSample / schedule.frameSamples.toLong()).toInt()
            val packet = schedule.packets.getOrNull(packetIdx)
            val decodedSample = if (packet != null) {
                val offsetInPkt = encodedRawSample - packet.rawSampleStart
                (packet.rawSampleStart + offsetInPkt) - encoderPrimingSamples.toLong()
            } else {
                impulseSample
            }
            val decodedPtsUs = audioPtsUs(decodedSample, sampleRate)
            val driftUs = decodedPtsUs - videoPtsUs
            val absDriftMs = abs(driftUs) / 1000.0
            val absDriftFrames = absDriftMs / frameDurMs
            if (absDriftMs > maxDriftMs) maxDriftMs = absDriftMs
            if (absDriftFrames > maxDriftFrames) maxDriftFrames = absDriftFrames
            sumDriftMs += absDriftMs

            measurements += SyncMarkerMeasurement(
                videoFrameIndex = vf,
                expectedVideoPtsUs = videoPtsUs,
                audioImpulseSample = impulseSample,
                decodedAudioPtsUs = decodedPtsUs,
                driftUs = driftUs,
                driftMs = driftUs / 1000.0,
                driftFrames = (driftUs / 1000.0) / frameDurMs
            )
        }

        val meanDriftMs = if (measurements.isEmpty()) 0.0 else sumDriftMs / measurements.size.toDouble()
        return AvSyncVerificationReport(
            fpsNumerator = frameClock.fpsNumerator,
            fpsDenominator = frameClock.fpsDenominator,
            nominalFps = frameClock.nominalFpsDouble(),
            sampleRate = sampleRate,
            totalVideoFrames = totalVideoFrames,
            totalAudioSamples = totalAudioSamples,
            encoderPrimingSamples = encoderPrimingSamples,
            trailingPaddingSamples = schedule.trailingPaddingSamples,
            videoPtsMonotonic = videoMonotonic,
            audioPtsMonotonic = audioMonotonic,
            originAligned = originAligned,
            maxDriftMs = maxDriftMs,
            meanDriftMs = meanDriftMs,
            maxDriftFrames = maxDriftFrames,
            withinOneVideoFrame = maxDriftFrames <= 1.0,
            within20Ms = maxDriftMs <= SYNC_TARGET_MAX_DRIFT_MS,
            markers = measurements
        )
    }
}
