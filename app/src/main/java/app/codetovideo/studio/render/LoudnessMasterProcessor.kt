package app.codetovideo.studio.render

import org.json.JSONArray
import org.json.JSONObject
import kotlin.math.PI
import kotlin.math.abs
import kotlin.math.cos
import kotlin.math.exp
import kotlin.math.log10
import kotlin.math.max
import kotlin.math.min
import kotlin.math.pow
import kotlin.math.roundToInt
import kotlin.math.sin
import kotlin.math.sqrt

/**
 * CodeToVideo Studio v12.0 (Phase 4) — Offline Audio Mastering Bus (-14 LUFS / -1.0 dBTP).
 *
 * AUTHORITATIVE SIGNAL GRAPH:
 *   VO INPUT -> [Optional 80 Hz 2nd-Order Butterworth HPF] -> [Optional Gentle Presence EQ] -> [Optional Gentle VO Compressor]
 *   BGM INPUT -> [Canonical DuckingCurveDocument Linear Gain]
 *   SFX INPUT -> [Float32 Gain]
 *   FOLEY / EXTRA STEMS -> [Float32 Gain]
 *        |
 *        v
 *   32-BIT / 64-BIT FLOAT MASTER SUM (zero 16-bit integer sum overflow)
 *        |
 *        v
 *   PASS 1: ITU-R BS.1770-4 / EBU R128 K-WEIGHTED GATED LOUDNESS + 4x OVERSAMPLED TRUE-PEAK MEASUREMENT
 *        |
 *        v
 *   CONTROLLED LOUDNESS NORMALIZATION (-14.0 LUFS target, bounded headroom & silence guard)
 *        |
 *        v
 *   LOOKAHEAD 4x TRUE-PEAK BRICKWALL LIMITER (-1.0 dBTP ceiling)
 *        |
 *        v
 *   PASS 2 VERIFICATION RE-MEASUREMENT (honest measured integratedLufs & truePeakDbtp)
 *        |
 *        v
 *   FINAL PCM16 OUTPUT -> AAC MUX
 */
data class VoProcessingConfig(
    val enabled: Boolean = true,
    val highPassEnabled: Boolean = true,
    val highPassHz: Double = 80.0,
    val presenceEqEnabled: Boolean = false,
    val presenceEqFreqHz: Double = 3200.0,
    val presenceEqGainDb: Double = 1.5,
    val presenceEqQ: Double = 1.1,
    val compressorEnabled: Boolean = true,
    val compressorThresholdDb: Double = -18.0,
    val compressorRatio: Double = 2.4,
    val compressorAttackMs: Double = 12.0,
    val compressorReleaseMs: Double = 120.0,
    val compressorMakeupDb: Double = 0.0
) {
    init {
        require(highPassHz in 20.0..250.0) { "highPassHz must be in [20, 250] Hz." }
        require(presenceEqFreqHz in 1000.0..8000.0) { "presenceEqFreqHz must be in [1000, 8000] Hz." }
        require(presenceEqGainDb in -6.0..6.0) { "presenceEqGainDb must be in [-6, 6] dB." }
        require(presenceEqQ in 0.4..4.0) { "presenceEqQ must be in [0.4, 4.0]." }
        require(compressorThresholdDb in -48.0..-2.0) { "compressorThresholdDb out of range." }
        require(compressorRatio in 1.0..12.0) { "compressorRatio must be in [1.0, 12.0]." }
        require(compressorAttackMs in 1.0..200.0) { "compressorAttackMs out of range." }
        require(compressorReleaseMs in 10.0..1000.0) { "compressorReleaseMs out of range." }
    }
}

data class MasteringConfig(
    val targetIntegratedLufs: Double = -14.0,
    val truePeakCeilingDbtp: Double = -1.0,
    val maxNormalizationBoostDb: Double = 18.0,
    val maxNormalizationCutDb: Double = -24.0,
    val limiterLookaheadMs: Double = 5.0,
    val limiterReleaseMs: Double = 65.0,
    val voProcessing: VoProcessingConfig = VoProcessingConfig()
) {
    init {
        require(targetIntegratedLufs in -36.0..-6.0) { "targetIntegratedLufs out of range: $targetIntegratedLufs" }
        require(truePeakCeilingDbtp in -6.0..-0.1) { "truePeakCeilingDbtp out of range: $truePeakCeilingDbtp" }
    }
}

data class LoudnessMeasurement(
    val integratedLufs: Double?,
    val truePeakDbtp: Double,
    val samplePeakLinear: Double,
    val truePeakLinear: Double,
    val gatedBlockCount: Int,
    val totalBlockCount: Int,
    val isSilent: Boolean,
    val standard: String = "ITU-R BS.1770-4 / EBU R128",
    val oversamplingFactor: Int = 4
)

data class MasteringResult(
    val ok: Boolean,
    val targetIntegratedLufs: Double,
    val targetTruePeakDbtp: Double,
    val measuredIntegratedLufs: Double?,
    val measuredTruePeakDbtp: Double,
    val preNormalizationLufs: Double?,
    val normalizationGainDb: Double,
    val limiterActive: Boolean,
    val limiterMaxReductionDb: Double,
    val sampleRate: Int,
    val channels: Int,
    val durationSamples: Int,
    val warnings: List<String> = emptyList(),
    val error: String? = null
) {
    fun toJson(): JSONObject = JSONObject().apply {
        put("ok", ok)
        put("target", JSONObject().apply {
            put("integratedLufs", targetIntegratedLufs)
            put("truePeakDbtp", targetTruePeakDbtp)
        })
        put("measured", JSONObject().apply {
            put("integratedLufs", measuredIntegratedLufs?.let { round2(it) } ?: JSONObject.NULL)
            put("truePeakDbtp", round2(measuredTruePeakDbtp))
        })
        put("preNormalizationLufs", preNormalizationLufs?.let { round2(it) } ?: JSONObject.NULL)
        put("normalizationGainDb", round2(normalizationGainDb))
        put("limiterActive", limiterActive)
        put("limiterMaxReductionDb", round2(limiterMaxReductionDb))
        put("sampleRate", sampleRate)
        put("channels", channels)
        put("durationSamples", durationSamples)
        put("warnings", JSONArray().apply { warnings.forEach { put(it) } })
        put("error", error ?: JSONObject.NULL)
    }

    private fun round2(v: Double): Double = (v * 100.0).roundToInt() / 100.0
}

data class MasteredAudioOutput(
    val result: MasteringResult,
    val masteredStereoFloat: FloatArray,
    val pcm16Bytes: ByteArray
)

/**
 * Direct Form II Transposed 2nd-order IIR biquad filter with stable double-precision state.
 */
class BiquadFilter(
    private val b0: Double,
    private val b1: Double,
    private val b2: Double,
    private val a1: Double,
    private val a2: Double
) {
    private var z1 = 0.0
    private var z2 = 0.0

    fun process(input: Double): Double {
        val out = b0 * input + z1
        z1 = b1 * input - a1 * out + z2
        z2 = b2 * input - a2 * out
        return out
    }

    fun reset() {
        z1 = 0.0
        z2 = 0.0
    }

    companion object {
        fun butterworthHighPass(sampleRate: Int, cutoffHz: Double): BiquadFilter {
            val w0 = 2.0 * PI * cutoffHz / sampleRate.toDouble()
            val cosW0 = cos(w0)
            val alpha = sin(w0) / sqrt(2.0)
            val a0 = 1.0 + alpha
            val b0 = ((1.0 + cosW0) * 0.5) / a0
            val b1 = -(1.0 + cosW0) / a0
            val b2 = ((1.0 + cosW0) * 0.5) / a0
            val a1 = (-2.0 * cosW0) / a0
            val a2 = (1.0 - alpha) / a0
            return BiquadFilter(b0, b1, b2, a1, a2)
        }

        fun peakingEq(sampleRate: Int, freqHz: Double, gainDb: Double, q: Double): BiquadFilter {
            val a = 10.0.pow(gainDb / 40.0)
            val w0 = 2.0 * PI * freqHz / sampleRate.toDouble()
            val cosW0 = cos(w0)
            val alpha = sin(w0) / (2.0 * q)
            val a0 = 1.0 + alpha / a
            val b0 = (1.0 + alpha * a) / a0
            val b1 = (-2.0 * cosW0) / a0
            val b2 = (1.0 - alpha * a) / a0
            val a1 = (-2.0 * cosW0) / a0
            val a2 = (1.0 - alpha / a) / a0
            return BiquadFilter(b0, b1, b2, a1, a2)
        }

        /**
         * ITU-R BS.1770-4 Stage 1 K-Weighting High-Shelf Pre-Filter.
         * Uses exact standard coefficients at 48 kHz and bilinear transform derivation for other sample rates.
         */
        fun bs1770PreFilter(sampleRate: Int): BiquadFilter {
            if (sampleRate == 48_000) {
                return BiquadFilter(
                    b0 = 1.53512485958697,
                    b1 = -2.69169618940638,
                    b2 = 1.19839281085285,
                    a1 = -1.69065929318241,
                    a2 = 0.73248077421585
                )
            }
            // Exact BS.1770 analog prototype -> bilinear transform at arbitrary sample rate
            val db = 3.999843853973347
            val f0 = 1681.974450955533
            val q = 0.7071752369554196
            val k = kotlin.math.tan(PI * f0 / sampleRate.toDouble())
            val vh = 10.0.pow(db / 20.0)
            val vb = vh.pow(0.4996667741545416)
            val a0 = 1.0 + k / q + k * k
            val b0 = (vh + vb * k / q + k * k) / a0
            val b1 = 2.0 * (k * k - vh) / a0
            val b2 = (vh - vb * k / q + k * k) / a0
            val a1 = 2.0 * (k * k - 1.0) / a0
            val a2 = (1.0 - k / q + k * k) / a0
            return BiquadFilter(b0, b1, b2, a1, a2)
        }

        /**
         * ITU-R BS.1770-4 Stage 2 Revised Low-Frequency B-Curve (RLB) High-Pass Filter.
         */
        fun bs1770RlbHighPass(sampleRate: Int): BiquadFilter {
            if (sampleRate == 48_000) {
                return BiquadFilter(
                    b0 = 1.0,
                    b1 = -2.0,
                    b2 = 1.0,
                    a1 = -1.99004745483398,
                    a2 = 0.99007225036621
                )
            }
            val f0 = 38.13547087602444
            val q = 0.5003270373238773
            val k = kotlin.math.tan(PI * f0 / sampleRate.toDouble())
            val a0 = 1.0 + k / q + k * k
            val b0 = 1.0
            val b1 = -2.0
            val b2 = 1.0
            val a1 = 2.0 * (k * k - 1.0) / a0
            val a2 = (1.0 - k / q + k * k) / a0
            return BiquadFilter(b0 / a0, b1 / a0, b2 / a0, a1, a2)
        }
    }
}

object LoudnessMasterProcessor {
    private const val ABSOLUTE_GATE_LKFS = -70.0
    private const val RELATIVE_GATE_OFFSET_LU = -10.0
    private const val SILENCE_PEAK_THRESHOLD = 1e-6

    /**
     * Processes VO stereo buffer in-place with optional 80 Hz HPF, optional presence EQ,
     * and optional gentle feed-forward dynamics compressor.
     */
    fun processVoiceoverBus(
        interleavedStereo: FloatArray,
        sampleRate: Int,
        config: VoProcessingConfig
    ): FloatArray {
        val out = interleavedStereo.copyOf()
        if (!config.enabled || out.size < 2) return out

        val frames = out.size / 2
        val hpfL = if (config.highPassEnabled) BiquadFilter.butterworthHighPass(sampleRate, config.highPassHz) else null
        val hpfR = if (config.highPassEnabled) BiquadFilter.butterworthHighPass(sampleRate, config.highPassHz) else null
        val eqL = if (config.presenceEqEnabled && abs(config.presenceEqGainDb) > 1e-3) {
            BiquadFilter.peakingEq(sampleRate, config.presenceEqFreqHz, config.presenceEqGainDb, config.presenceEqQ)
        } else null
        val eqR = if (config.presenceEqEnabled && abs(config.presenceEqGainDb) > 1e-3) {
            BiquadFilter.peakingEq(sampleRate, config.presenceEqFreqHz, config.presenceEqGainDb, config.presenceEqQ)
        } else null

        val attCoeff = 1.0 - exp(-1.0 / (config.compressorAttackMs * 0.001 * sampleRate))
        val relCoeff = 1.0 - exp(-1.0 / (config.compressorReleaseMs * 0.001 * sampleRate))
        val makeupLin = 10.0.pow(config.compressorMakeupDb / 20.0)
        var envLin = 0.0

        for (f in 0 until frames) {
            var l = out[f * 2].toDouble().let { if (it.isFinite()) it else 0.0 }
            var r = out[f * 2 + 1].toDouble().let { if (it.isFinite()) it else 0.0 }

            if (hpfL != null && hpfR != null) {
                l = hpfL.process(l)
                r = hpfR.process(r)
            }
            if (eqL != null && eqR != null) {
                l = eqL.process(l)
                r = eqR.process(r)
            }
            if (config.compressorEnabled && config.compressorRatio > 1.0) {
                val det = max(abs(l), abs(r))
                val c = if (det > envLin) attCoeff else relCoeff
                envLin += c * (det - envLin)
                val envDb = if (envLin <= 1e-6) -120.0 else 20.0 * log10(envLin)
                val gainDb = if (envDb > config.compressorThresholdDb) {
                    val over = envDb - config.compressorThresholdDb
                    val compressed = config.compressorThresholdDb + over / config.compressorRatio
                    compressed - envDb
                } else 0.0
                val g = 10.0.pow(gainDb / 20.0) * makeupLin
                l *= g
                r *= g
            }

            // Soft peak guard inside VO bus to prevent internal float spikes
            out[f * 2] = l.coerceIn(-4.0, 4.0).toFloat()
            out[f * 2 + 1] = r.coerceIn(-4.0, 4.0).toFloat()
        }
        return out
    }

    /**
     * Real ITU-R BS.1770-4 / EBU R128 integrated loudness and 4x oversampled true-peak measurement.
     * Supports mono (`channels = 1`) and stereo (`channels = 2`).
     */
    fun measureLoudnessAndTruePeak(
        interleavedPcm: FloatArray,
        sampleRate: Int,
        channels: Int = 2
    ): LoudnessMeasurement {
        require(channels == 1 || channels == 2) { "Unsupported channel count: $channels" }
        require(sampleRate in 8000..192000) { "Unsupported sampleRate: $sampleRate" }
        val totalFrames = interleavedPcm.size / channels
        if (totalFrames <= 0) {
            return LoudnessMeasurement(
                integratedLufs = null,
                truePeakDbtp = -120.0,
                samplePeakLinear = 0.0,
                truePeakLinear = 0.0,
                gatedBlockCount = 0,
                totalBlockCount = 0,
                isSilent = true
            )
        }

        val preFilters = Array(channels) { BiquadFilter.bs1770PreFilter(sampleRate) }
        val rlbFilters = Array(channels) { BiquadFilter.bs1770RlbHighPass(sampleRate) }

        val blockFrames = max(1, (sampleRate * 0.400).roundToInt()) // 400 ms BS.1770 block
        val hopFrames = max(1, (sampleRate * 0.100).roundToInt())   // 100 ms hop (75% overlap)

        // K-weighted squared energy per channel accumulated in ring/prefix sums for O(N) block evaluation
        val kSqSum = DoubleArray(totalFrames)
        var samplePeak = 0.0
        var truePeak = 0.0

        // Previous 3 samples per channel for 4x Catmull-Rom cubic true-peak oversampling
        val h0 = DoubleArray(channels)
        val h1 = DoubleArray(channels)
        val h2 = DoubleArray(channels)
        val h3 = DoubleArray(channels)

        for (f in 0 until totalFrames) {
            var frameWeightedSq = 0.0
            for (c in 0 until channels) {
                val raw = interleavedPcm[f * channels + c].toDouble()
                val x = if (raw.isFinite()) raw else 0.0
                val ax = abs(x)
                if (ax > samplePeak) samplePeak = ax
                if (ax > truePeak) truePeak = ax

                // 4x oversampled cubic Catmull-Rom inter-sample peak estimation
                h0[c] = h1[c]
                h1[c] = h2[c]
                h2[c] = h3[c]
                h3[c] = x
                if (f >= 3) {
                    val p0 = h0[c]; val p1 = h1[c]; val p2 = h2[c]; val p3 = h3[c]
                    for (sub in 1..3) {
                        val t = sub * 0.25
                        val t2 = t * t
                        val t3 = t2 * t
                        val interp = 0.5 * (
                            (2.0 * p1) +
                                (-p0 + p2) * t +
                                (2.0 * p0 - 5.0 * p1 + 4.0 * p2 - p3) * t2 +
                                (-p0 + 3.0 * p1 - 3.0 * p2 + p3) * t3
                            )
                        val ai = abs(interp)
                        if (ai > truePeak) truePeak = ai
                    }
                }

                // BS.1770-4 K-weighting cascade (channel weight G_i = 1.0 for L/R/Mono)
                val kw = rlbFilters[c].process(preFilters[c].process(x))
                frameWeightedSq += kw * kw
            }
            kSqSum[f] = frameWeightedSq
        }

        if (samplePeak < SILENCE_PEAK_THRESHOLD) {
            return LoudnessMeasurement(
                integratedLufs = null,
                truePeakDbtp = -120.0,
                samplePeakLinear = samplePeak,
                truePeakLinear = truePeak,
                gatedBlockCount = 0,
                totalBlockCount = 0,
                isSilent = true
            )
        }

        // Prefix sum for exact O(1) mean-square energy per 400 ms block
        val prefix = DoubleArray(totalFrames + 1)
        for (f in 0 until totalFrames) {
            prefix[f + 1] = prefix[f] + kSqSum[f]
        }

        val blockEnergies = ArrayList<Double>()
        if (totalFrames < blockFrames) {
            // Short clip (< 400 ms): measure full clip as single block honestly
            blockEnergies.add(prefix[totalFrames] / totalFrames.toDouble())
        } else {
            var start = 0
            while (start + blockFrames <= totalFrames) {
                val meanSq = (prefix[start + blockFrames] - prefix[start]) / blockFrames.toDouble()
                blockEnergies.add(meanSq)
                start += hopFrames
            }
        }

        // Pass A: Absolute gating (> -70.0 LKFS)
        val absGated = blockEnergies.filter { z ->
            z > 0.0 && (-0.691 + 10.0 * log10(z)) > ABSOLUTE_GATE_LKFS
        }

        val truePeakDbtp = if (truePeak <= 1e-6) -120.0 else 20.0 * log10(truePeak)
        if (absGated.isEmpty()) {
            return LoudnessMeasurement(
                integratedLufs = null,
                truePeakDbtp = truePeakDbtp,
                samplePeakLinear = samplePeak,
                truePeakLinear = truePeak,
                gatedBlockCount = 0,
                totalBlockCount = blockEnergies.size,
                isSilent = true
            )
        }

        // Pass B: Relative gating (> Gamma_a - 10.0 LU)
        val ungatedMean = absGated.average()
        val gammaR = (-0.691 + 10.0 * log10(ungatedMean)) + RELATIVE_GATE_OFFSET_LU
        val relGated = absGated.filter { z ->
            (-0.691 + 10.0 * log10(z)) > gammaR
        }
        val finalBlocks = if (relGated.isNotEmpty()) relGated else absGated
        val integratedLufs = -0.691 + 10.0 * log10(finalBlocks.average())

        return LoudnessMeasurement(
            integratedLufs = integratedLufs,
            truePeakDbtp = truePeakDbtp,
            samplePeakLinear = samplePeak,
            truePeakLinear = truePeak,
            gatedBlockCount = finalBlocks.size,
            totalBlockCount = blockEnergies.size,
            isSilent = false
        )
    }

    /**
     * Deterministic lookahead 4x true-peak brickwall limiter enforcing [ceilingDbtp] (-1.0 dBTP).
     * Returns `(limitedStereo, limiterActivated, maxReductionDb)`.
     */
    fun applyTruePeakLimiter(
        interleavedStereo: FloatArray,
        sampleRate: Int,
        ceilingDbtp: Double = -1.0,
        lookaheadMs: Double = 5.0,
        releaseMs: Double = 65.0
    ): Triple<FloatArray, Boolean, Double> {
        val frames = interleavedStereo.size / 2
        if (frames <= 0) return Triple(FloatArray(0), false, 0.0)

        // Slight safety margin (-0.03 dB) guarantees 4x oversampled inter-sample peaks stay <= ceilingDbtp
        val ceilingLin = 10.0.pow((ceilingDbtp - 0.03) / 20.0)
        val lookaheadFrames = max(1, (sampleRate * lookaheadMs * 0.001).roundToInt()).coerceAtMost(frames)

        // Estimate per-frame instantaneous 4x true peak across L & R
        val framePeaks = DoubleArray(frames)
        for (f in 0 until frames) {
            var pk = max(abs(interleavedStereo[f * 2].toDouble()), abs(interleavedStereo[f * 2 + 1].toDouble()))
            if (f in 1 until frames - 2) {
                for (c in 0..1) {
                    val p0 = interleavedStereo[(f - 1) * 2 + c].toDouble()
                    val p1 = interleavedStereo[f * 2 + c].toDouble()
                    val p2 = interleavedStereo[(f + 1) * 2 + c].toDouble()
                    val p3 = interleavedStereo[(f + 2) * 2 + c].toDouble()
                    for (sub in 1..3) {
                        val t = sub * 0.25
                        val t2 = t * t
                        val t3 = t2 * t
                        val interp = 0.5 * (
                            (2.0 * p1) +
                                (-p0 + p2) * t +
                                (2.0 * p0 - 5.0 * p1 + 4.0 * p2 - p3) * t2 +
                                (-p0 + 3.0 * p1 - 3.0 * p2 + p3) * t3
                            )
                        val ai = abs(interp)
                        if (ai > pk) pk = ai
                    }
                }
            }
            framePeaks[f] = pk
        }

        // Compute required per-frame gain reduction with lookahead window + smooth release
        val targetGain = DoubleArray(frames) { 1.0 }
        var activated = false
        for (f in 0 until frames) {
            val pk = framePeaks[f]
            if (pk > ceilingLin) {
                activated = true
                val reqGain = ceilingLin / pk
                val winStart = max(0, f - lookaheadFrames)
                for (k in winStart..f) {
                    if (reqGain < targetGain[k]) {
                        // Linear ramp down across lookahead to prevent click discontinuities
                        val u = if (f == winStart) 1.0 else (k - winStart).toDouble() / (f - winStart).toDouble()
                        val ramped = 1.0 - (1.0 - reqGain) * u
                        if (ramped < targetGain[k]) targetGain[k] = ramped
                    }
                }
                targetGain[f] = min(targetGain[f], reqGain)
            }
        }

        val releaseCoeff = 1.0 - exp(-1.0 / (releaseMs * 0.001 * sampleRate))
        var smoothGain = 1.0
        var minGain = 1.0
        val out = FloatArray(interleavedStereo.size)

        for (f in 0 until frames) {
            val gReq = targetGain[f]
            smoothGain = if (gReq < smoothGain) {
                gReq
            } else {
                smoothGain + releaseCoeff * (gReq - smoothGain)
            }
            // Hard safety guarantee against instantaneous sample overflow
            val lRaw = interleavedStereo[f * 2].toDouble()
            val rRaw = interleavedStereo[f * 2 + 1].toDouble()
            val postPk = max(abs(lRaw), abs(rRaw)) * smoothGain
            val finalG = if (postPk > ceilingLin) {
                activated = true
                smoothGain * (ceilingLin / postPk)
            } else smoothGain
            if (finalG < minGain) minGain = finalG

            out[f * 2] = (lRaw * finalG).coerceIn(-ceilingLin, ceilingLin).toFloat()
            out[f * 2 + 1] = (rRaw * finalG).coerceIn(-ceilingLin, ceilingLin).toFloat()
        }

        val maxRedDb = if (minGain >= 0.9999) 0.0 else -20.0 * log10(minGain)
        return Triple(out, activated, maxRedDb)
    }

    /**
     * Full multi-stem offline mastering pipeline:
     * Mixes VO (with HPF/EQ/Compressor) + Ducked BGM (using canonical [duckingCurve]) +
     * SFX + Foley/additional stems in floating-point PCM, measures ITU-R BS.1770-4 integrated
     * loudness, normalizes toward [MasteringConfig.targetIntegratedLufs] (-14 LUFS) with
     * true-peak brickwall limiting (-1.0 dBTP), re-measures final output honestly, and emits PCM16.
     */
    fun masterStems(
        totalFrames: Int,
        sampleRate: Int,
        voSource: StreamingPcmSource? = null,
        bgmSource: StreamingPcmSource? = null,
        sfxSource: StreamingPcmSource? = null,
        foleySource: StreamingPcmSource? = null,
        extraStems: List<StreamingPcmSource> = emptyList(),
        duckingCurve: DuckingCurveDocument? = null,
        config: MasteringConfig = MasteringConfig(),
        onEvent: ((AudioEventV12) -> Unit)? = null,
        projectId: String = "",
        requestId: String? = null
    ): MasteredAudioOutput {
        require(totalFrames >= 0) { "totalFrames must be >= 0 (got $totalFrames)." }
        require(sampleRate in 8000..192000) { "sampleRate out of range: $sampleRate" }

        onEvent?.invoke(
            AudioEventV12.MasteringStarted(
                projectId = projectId,
                requestId = requestId,
                targetLufs = config.targetIntegratedLufs,
                truePeakCeilingDbtp = config.truePeakCeilingDbtp
            )
        )

        if (totalFrames == 0) {
            val emptyRes = MasteringResult(
                ok = true,
                targetIntegratedLufs = config.targetIntegratedLufs,
                targetTruePeakDbtp = config.truePeakCeilingDbtp,
                measuredIntegratedLufs = null,
                measuredTruePeakDbtp = -120.0,
                preNormalizationLufs = null,
                normalizationGainDb = 0.0,
                limiterActive = false,
                limiterMaxReductionDb = 0.0,
                sampleRate = sampleRate,
                channels = 2,
                durationSamples = 0,
                warnings = listOf("Zero-length audio stream; loudness measurement unavailable.")
            )
            onEvent?.invoke(
                AudioEventV12.MasteringCompleted(
                    projectId = projectId,
                    requestId = requestId,
                    result = emptyRes
                )
            )
            return MasteredAudioOutput(emptyRes, FloatArray(0), ByteArray(0))
        }

        // 1. Render VO stem & run VO bus filter/EQ/dynamics ONCE
        val voStereo = FloatArray(totalFrames * 2)
        val scratch = FloatArray(2)
        if (voSource != null) {
            for (f in 0 until totalFrames) {
                voSource.sampleStereoAt(f, scratch)
                voStereo[f * 2] = scratch[0]
                voStereo[f * 2 + 1] = scratch[1]
            }
        }
        val processedVo = if (voSource != null) {
            processVoiceoverBus(voStereo, sampleRate, config.voProcessing)
        } else voStereo

        // 2. Float32 Master Sum (VO + Ducked BGM + SFX + Foley + Extra Stems)
        val masterMix = FloatArray(totalFrames * 2)
        val invSr = 1.0 / sampleRate.toDouble()
        for (f in 0 until totalFrames) {
            var sumL = processedVo[f * 2].toDouble()
            var sumR = processedVo[f * 2 + 1].toDouble()

            if (bgmSource != null) {
                bgmSource.sampleStereoAt(f, scratch)
                val duckGain = duckingCurve?.evaluateGainLinearAt(f * invSr) ?: 1.0
                sumL += scratch[0].toDouble() * duckGain
                sumR += scratch[1].toDouble() * duckGain
            }
            if (sfxSource != null) {
                sfxSource.sampleStereoAt(f, scratch)
                sumL += scratch[0].toDouble()
                sumR += scratch[1].toDouble()
            }
            if (foleySource != null) {
                foleySource.sampleStereoAt(f, scratch)
                sumL += scratch[0].toDouble()
                sumR += scratch[1].toDouble()
            }
            for (stem in extraStems) {
                stem.sampleStereoAt(f, scratch)
                sumL += scratch[0].toDouble()
                sumR += scratch[1].toDouble()
            }
            masterMix[f * 2] = (if (sumL.isFinite()) sumL else 0.0).toFloat()
            masterMix[f * 2 + 1] = (if (sumR.isFinite()) sumR else 0.0).toFloat()
        }

        onEvent?.invoke(
            AudioEventV12.MasteringProgress(
                projectId = projectId,
                requestId = requestId,
                percent = 45.0,
                stage = "measuring_integrated_lufs"
            )
        )

        // 3. Pass 1: Measure Integrated Loudness & True-Peak
        val warnings = mutableListOf<String>()
        val preMeas = measureLoudnessAndTruePeak(masterMix, sampleRate, channels = 2)
        if (preMeas.isSilent || preMeas.integratedLufs == null) {
            warnings += "Audio master is silent or below -70 LKFS gating threshold; normalization gain skipped to prevent noise floor amplification."
            val pcm16 = floatStereoToPcm16(masterMix)
            val res = MasteringResult(
                ok = true,
                targetIntegratedLufs = config.targetIntegratedLufs,
                targetTruePeakDbtp = config.truePeakCeilingDbtp,
                measuredIntegratedLufs = null,
                measuredTruePeakDbtp = preMeas.truePeakDbtp,
                preNormalizationLufs = null,
                normalizationGainDb = 0.0,
                limiterActive = false,
                limiterMaxReductionDb = 0.0,
                sampleRate = sampleRate,
                channels = 2,
                durationSamples = totalFrames,
                warnings = warnings
            )
            onEvent?.invoke(AudioEventV12.MasteringCompleted(projectId, requestId, res))
            return MasteredAudioOutput(res, masterMix, pcm16)
        }

        // 4. Calculate normalization gain (bounded for safe headroom)
        val rawGainDb = config.targetIntegratedLufs - preMeas.integratedLufs
        val appliedGainDb = rawGainDb.coerceIn(config.maxNormalizationCutDb, config.maxNormalizationBoostDb)
        if (rawGainDb > config.maxNormalizationBoostDb) {
            warnings += "Requested loudness boost (${String.format("%.1f", rawGainDb)} dB) capped at +${config.maxNormalizationBoostDb} dB to protect noise floor."
        } else if (rawGainDb < config.maxNormalizationCutDb) {
            warnings += "Requested loudness attenuation (${String.format("%.1f", rawGainDb)} dB) capped at ${config.maxNormalizationCutDb} dB."
        }

        val gainLin = 10.0.pow(appliedGainDb / 20.0)
        val gained = FloatArray(masterMix.size) { idx -> (masterMix[idx].toDouble() * gainLin).toFloat() }

        onEvent?.invoke(
            AudioEventV12.MasteringProgress(
                projectId = projectId,
                requestId = requestId,
                percent = 75.0,
                stage = "limiting_and_remeasuring"
            )
        )

        // 5. Lookahead True-Peak Limiter (-1.0 dBTP ceiling)
        var (finalFloat, limiterActive, maxRedDb) = applyTruePeakLimiter(
            interleavedStereo = gained,
            sampleRate = sampleRate,
            ceilingDbtp = config.truePeakCeilingDbtp,
            lookaheadMs = config.limiterLookaheadMs,
            releaseMs = config.limiterReleaseMs
        )
        var totalGainDb = appliedGainDb

        // 6. Pass 2 Verification Re-Measurement (and optional controlled trim if limiting pulled loudness off-target)
        var postMeas = measureLoudnessAndTruePeak(finalFloat, sampleRate, channels = 2)
        if (postMeas.integratedLufs != null && limiterActive) {
            val deltaLufs = config.targetIntegratedLufs - postMeas.integratedLufs
            // If limiter pulled loudness > 0.4 LU below target and we have not hit boost cap, do one controlled makeup refinement
            if (deltaLufs > 0.4 && totalGainDb + deltaLufs <= config.maxNormalizationBoostDb) {
                val trimDb = min(deltaLufs, 3.0)
                val trimLin = 10.0.pow(trimDb / 20.0)
                val boosted = FloatArray(finalFloat.size) { idx -> (finalFloat[idx].toDouble() * trimLin).toFloat() }
                val (reLimited, reAct, reRed) = applyTruePeakLimiter(
                    interleavedStereo = boosted,
                    sampleRate = sampleRate,
                    ceilingDbtp = config.truePeakCeilingDbtp,
                    lookaheadMs = config.limiterLookaheadMs,
                    releaseMs = config.limiterReleaseMs
                )
                finalFloat = reLimited
                limiterActive = limiterActive || reAct
                maxRedDb = max(maxRedDb, reRed)
                totalGainDb += trimDb
                postMeas = measureLoudnessAndTruePeak(finalFloat, sampleRate, channels = 2)
            }
        }

        if (postMeas.integratedLufs != null && abs(postMeas.integratedLufs - config.targetIntegratedLufs) > 0.6) {
            warnings += "Final measured loudness (${String.format("%.2f", postMeas.integratedLufs)} LUFS) differs from target (${config.targetIntegratedLufs} LUFS) due to true-peak ceiling (${config.truePeakCeilingDbtp} dBTP) or boost cap."
        }

        val pcm16 = floatStereoToPcm16(finalFloat)
        val result = MasteringResult(
            ok = true,
            targetIntegratedLufs = config.targetIntegratedLufs,
            targetTruePeakDbtp = config.truePeakCeilingDbtp,
            measuredIntegratedLufs = postMeas.integratedLufs,
            measuredTruePeakDbtp = postMeas.truePeakDbtp,
            preNormalizationLufs = preMeas.integratedLufs,
            normalizationGainDb = totalGainDb,
            limiterActive = limiterActive,
            limiterMaxReductionDb = maxRedDb,
            sampleRate = sampleRate,
            channels = 2,
            durationSamples = totalFrames,
            warnings = warnings,
            error = null
        )

        onEvent?.invoke(AudioEventV12.MasteringCompleted(projectId, requestId, result))
        return MasteredAudioOutput(result, finalFloat, pcm16)
    }

    fun floatStereoToPcm16(interleavedStereo: FloatArray): ByteArray {
        val out = ByteArray(interleavedStereo.size * 2)
        var bIdx = 0
        for (i in interleavedStereo.indices) {
            val v = interleavedStereo[i]
            val clamped = if (v.isFinite()) v.coerceIn(-1.0f, 1.0f) else 0.0f
            val s = (clamped * 32767.0f).roundToInt().coerceIn(-32768, 32767)
            out[bIdx++] = (s and 0xFF).toByte()
            out[bIdx++] = ((s shr 8) and 0xFF).toByte()
        }
        return out
    }
}
