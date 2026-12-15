package app.codetovideo.studio.render

import org.json.JSONArray
import org.json.JSONObject
import java.io.File
import java.io.FileOutputStream
import java.nio.charset.StandardCharsets
import java.nio.file.Files
import java.nio.file.StandardCopyOption
import kotlin.math.abs
import kotlin.math.exp
import kotlin.math.log10
import kotlin.math.max
import kotlin.math.min
import kotlin.math.pow
import kotlin.math.roundToInt
import kotlin.math.sqrt

/**
 * CodeToVideo Studio v12.0 (Phase 4) — Deterministic Automatic BGM Ducking Engine.
 *
 * Produces ONE canonical [DuckingCurveDocument] (`format = "codetovideo-ducking-curve"`,
 * `schemaVersion = 120`) from actual decoded VO PCM, consumed identically by:
 * 1. JavaScript preview runtime (`audio.ducking.evaluateAt(timeSec)`)
 * 2. Kotlin [StreamingAudioMixer] & [LoudnessMasterProcessor] offline PCM master mix
 * 3. Phase 5 Visual NLE timeline display (via non-destructive [sampleForTimelineDisplay])
 */
data class DuckingSettings(
    val enabled: Boolean = true,
    val duckAmountDb: Double = 8.0,
    val attackMs: Double = 80.0,
    val releaseMs: Double = 250.0,
    val thresholdDb: Double = -32.0,
    val lookaheadMs: Double = 0.0,
    val smoothing: String = SMOOTHING_ENVELOPE_FOLLOWER
) {
    init {
        require(duckAmountDb.isFinite() && duckAmountDb in 0.0..36.0) {
            "duckAmountDb must be finite in [0, 36] dB (got $duckAmountDb)."
        }
        require(attackMs.isFinite() && attackMs in 1.0..2000.0) {
            "attackMs must be finite in [1, 2000] ms (got $attackMs)."
        }
        require(releaseMs.isFinite() && releaseMs in 5.0..5000.0) {
            "releaseMs must be finite in [5, 5000] ms (got $releaseMs)."
        }
        require(thresholdDb.isFinite() && thresholdDb in -80.0..0.0) {
            "thresholdDb must be finite in [-80, 0] dBFS (got $thresholdDb)."
        }
        require(lookaheadMs.isFinite() && lookaheadMs in 0.0..250.0) {
            "lookaheadMs must be finite in [0, 250] ms (got $lookaheadMs)."
        }
        require(smoothing in ALLOWED_SMOOTHING_MODES) {
            "Unsupported ducking smoothing mode '$smoothing'. Allowed: ${ALLOWED_SMOOTHING_MODES.joinToString()}."
        }
    }

    fun toJson(): JSONObject = JSONObject().apply {
        put("enabled", enabled)
        put("duckAmountDb", duckAmountDb)
        put("attackMs", attackMs)
        put("releaseMs", releaseMs)
        put("thresholdDb", thresholdDb)
        put("lookaheadMs", lookaheadMs)
        put("smoothing", smoothing)
    }

    companion object {
        const val SMOOTHING_ENVELOPE_FOLLOWER = "ENVELOPE_FOLLOWER"
        const val SMOOTHING_ONE_POLE_RMS = "ONE_POLE_RMS"
        val ALLOWED_SMOOTHING_MODES = setOf(SMOOTHING_ENVELOPE_FOLLOWER, SMOOTHING_ONE_POLE_RMS)

        fun fromJson(obj: JSONObject?): DuckingSettings {
            if (obj == null) return DuckingSettings()
            return DuckingSettings(
                enabled = obj.optBoolean("enabled", true),
                duckAmountDb = obj.optDouble("duckAmountDb", 8.0),
                attackMs = obj.optDouble("attackMs", 80.0),
                releaseMs = obj.optDouble("releaseMs", 250.0),
                thresholdDb = obj.optDouble("thresholdDb", -32.0),
                lookaheadMs = obj.optDouble("lookaheadMs", 0.0),
                smoothing = obj.optString("smoothing", SMOOTHING_ENVELOPE_FOLLOWER)
            )
        }
    }
}

data class DuckingCurvePoint(
    val timeSec: Double,
    val gainDb: Double,
    val gainLinear: Double
) {
    fun toJson(): JSONObject = JSONObject().apply {
        put("timeSec", (timeSec * 10_000.0).roundToInt() / 10_000.0)
        put("gainDb", (gainDb * 1000.0).roundToInt() / 1000.0)
        put("gainLinear", (gainLinear * 1_000_000.0).roundToInt() / 1_000_000.0)
    }

    companion object {
        fun fromJson(obj: JSONObject): DuckingCurvePoint = DuckingCurvePoint(
            timeSec = obj.optDouble("timeSec", Double.NaN),
            gainDb = obj.optDouble("gainDb", Double.NaN),
            gainLinear = obj.optDouble("gainLinear", Double.NaN)
        )
    }
}

data class DuckingCurveValidationResult(
    val valid: Boolean,
    val errors: List<String> = emptyList()
)

data class DuckingCurveDocument(
    val format: String = FORMAT_ID,
    val schemaVersion: Int = SCHEMA_VERSION,
    val projectId: String,
    val sampleRate: Int,
    val analysisWindowMs: Int = AudioDuckingEngine.DEFAULT_ANALYSIS_WINDOW_MS,
    val durationSec: Double,
    val points: List<DuckingCurvePoint>,
    val settings: DuckingSettings
) {
    /**
     * Authoritative piecewise-linear gain interpolation used identically by preview and export.
     */
    fun evaluateGainLinearAt(timeSec: Double): Double {
        if (!settings.enabled || points.isEmpty()) return 1.0
        if (!timeSec.isFinite() || timeSec <= points.first().timeSec) return points.first().gainLinear
        if (timeSec >= points.last().timeSec) return points.last().gainLinear

        // Binary search for enclosing interval [lo, hi]
        var lo = 0
        var hi = points.lastIndex
        while (hi - lo > 1) {
            val mid = (lo + hi) ushr 1
            if (points[mid].timeSec <= timeSec) lo = mid else hi = mid
        }
        val a = points[lo]
        val b = points[hi]
        val span = b.timeSec - a.timeSec
        if (span <= 1e-9) return a.gainLinear
        val u = ((timeSec - a.timeSec) / span).coerceIn(0.0, 1.0)
        return a.gainLinear + (b.gainLinear - a.gainLinear) * u
    }

    fun evaluateGainDbAt(timeSec: Double): Double {
        val lin = evaluateGainLinearAt(timeSec).coerceAtLeast(1e-6)
        return 20.0 * log10(lin)
    }

    /**
     * Generates non-destructive display-resolution samples for Phase 5 Visual NLE rendering
     * without altering the authoritative [points] list.
     */
    fun sampleForTimelineDisplay(displayPointCount: Int): List<DuckingCurvePoint> {
        val count = displayPointCount.coerceIn(2, 4096)
        if (points.isEmpty()) return emptyList()
        val endSec = max(durationSec, points.last().timeSec)
        val out = ArrayList<DuckingCurvePoint>(count)
        for (i in 0 until count) {
            val t = if (count == 1) 0.0 else (i.toDouble() / (count - 1).toDouble()) * endSec
            val lin = evaluateGainLinearAt(t)
            val db = if (lin <= 1e-6) -120.0 else 20.0 * log10(lin)
            out += DuckingCurvePoint(
                timeSec = t,
                gainDb = db,
                gainLinear = lin
            )
        }
        return out
    }

    fun toJson(): JSONObject = JSONObject().apply {
        put("format", format)
        put("schemaVersion", schemaVersion)
        put("projectId", projectId)
        put("sampleRate", sampleRate)
        put("analysisWindowMs", analysisWindowMs)
        put("durationSec", (durationSec * 10_000.0).roundToInt() / 10_000.0)
        put("points", JSONArray().apply { points.forEach { put(it.toJson()) } })
        put("settings", settings.toJson())
    }

    companion object {
        const val FORMAT_ID = "codetovideo-ducking-curve"
        const val SCHEMA_VERSION = 120

        fun fromJson(obj: JSONObject): DuckingCurveDocument {
            val ptsArr = obj.optJSONArray("points") ?: JSONArray()
            val pts = ArrayList<DuckingCurvePoint>(ptsArr.length())
            for (i in 0 until ptsArr.length()) {
                pts += DuckingCurvePoint.fromJson(ptsArr.getJSONObject(i))
            }
            return DuckingCurveDocument(
                format = obj.optString("format", ""),
                schemaVersion = obj.optInt("schemaVersion", 0),
                projectId = obj.optString("projectId", ""),
                sampleRate = obj.optInt("sampleRate", 48_000),
                analysisWindowMs = obj.optInt("analysisWindowMs", AudioDuckingEngine.DEFAULT_ANALYSIS_WINDOW_MS),
                durationSec = obj.optDouble("durationSec", pts.lastOrNull()?.timeSec ?: 0.0),
                points = pts,
                settings = DuckingSettings.fromJson(obj.optJSONObject("settings"))
            )
        }
    }
}

object AudioDuckingEngine {
    const val DEFAULT_ANALYSIS_WINDOW_MS = 10

    fun dbToLinear(db: Double): Double = 10.0.pow(db / 20.0)

    fun linearToDb(linear: Double): Double =
        if (linear <= 1e-6) -120.0 else 20.0 * log10(linear)

    /**
     * Generates the canonical deterministic ducking curve directly from decoded VO PCM.
     * Handles missing VO, silence, short clips, lookahead, and attack/release smoothing.
     */
    fun generateDuckingCurve(
        projectId: String,
        voPcm: DecodedAudioPcm?,
        totalDurationSec: Double,
        sampleRate: Int = voPcm?.sampleRate ?: 48_000,
        settings: DuckingSettings = DuckingSettings(),
        analysisWindowMs: Int = DEFAULT_ANALYSIS_WINDOW_MS,
        voOffsetSec: Double = 0.0
    ): DuckingCurveDocument {
        require(sampleRate in 8000..192000) { "sampleRate out of range: $sampleRate" }
        require(analysisWindowMs in 5..50) { "analysisWindowMs must be in 5..50 ms (got $analysisWindowMs)." }
        require(totalDurationSec.isFinite() && totalDurationSec >= 0.0) {
            "totalDurationSec must be finite and >= 0 (got $totalDurationSec)."
        }

        val stepSec = analysisWindowMs.toDouble() / 1000.0
        val effectiveDuration = max(totalDurationSec, voPcm?.durationSec ?: 0.0)
        val numPoints = max(2, kotlin.math.ceil(effectiveDuration / stepSec).toInt() + 1)

        if (!settings.enabled || voPcm == null || voPcm.frameCount == 0 || settings.duckAmountDb <= 1e-6) {
            val flatPoints = ArrayList<DuckingCurvePoint>(numPoints)
            for (i in 0 until numPoints) {
                val t = min(effectiveDuration, i * stepSec)
                if (flatPoints.isNotEmpty() && t <= flatPoints.last().timeSec + 1e-9) continue
                flatPoints += DuckingCurvePoint(timeSec = t, gainDb = 0.0, gainLinear = 1.0)
            }
            return DuckingCurveDocument(
                projectId = projectId,
                sampleRate = sampleRate,
                analysisWindowMs = analysisWindowMs,
                durationSec = effectiveDuration,
                points = flatPoints,
                settings = settings
            )
        }

        // Compute per-window RMS in dBFS for the VO stream aligned by voOffsetSec
        val voSr = voPcm.sampleRate
        val winSamples = max(1, (voSr * stepSec).roundToInt())
        val rawVoDb = DoubleArray(numPoints) { -120.0 }

        for (i in 0 until numPoints) {
            val tCenter = min(effectiveDuration, i * stepSec)
            val voT = tCenter - voOffsetSec + (settings.lookaheadMs / 1000.0)
            val startIdx = (voT * voSr).roundToInt()
            val endIdx = min(voPcm.frameCount, startIdx + winSamples)
            if (startIdx >= voPcm.frameCount || endIdx <= 0) {
                rawVoDb[i] = -120.0
                continue
            }
            val s0 = max(0, startIdx)
            val count = endIdx - s0
            if (count <= 0) {
                rawVoDb[i] = -120.0
                continue
            }
            var sumSq = 0.0
            for (s in s0 until endIdx) {
                val v = voPcm.monoSamples[s].toDouble()
                val safe = if (v.isFinite()) v else 0.0
                sumSq += safe * safe
            }
            val rms = sqrt(sumSq / count.toDouble())
            rawVoDb[i] = linearToDb(rms)
        }

        // Deterministic envelope follower operating in gain-reduction dB domain
        val attackCoeff = 1.0 - exp(-analysisWindowMs.toDouble() / settings.attackMs)
        val releaseCoeff = 1.0 - exp(-analysisWindowMs.toDouble() / settings.releaseMs)
        val softKneeWidthDb = 4.0

        var currentReductionDb = 0.0 // 0 dB = no ducking; negative = attenuated
        val points = ArrayList<DuckingCurvePoint>(numPoints)

        for (i in 0 until numPoints) {
            val t = min(effectiveDuration, i * stepSec)
            if (points.isNotEmpty() && t <= points.last().timeSec + 1e-9) continue

            val levelDb = rawVoDb[i]
            val targetReductionDb = when {
                levelDb <= settings.thresholdDb - softKneeWidthDb * 0.5 -> 0.0
                levelDb >= settings.thresholdDb + softKneeWidthDb * 0.5 -> -settings.duckAmountDb
                else -> {
                    val u = ((levelDb - (settings.thresholdDb - softKneeWidthDb * 0.5)) / softKneeWidthDb).coerceIn(0.0, 1.0)
                    -settings.duckAmountDb * u
                }
            }

            // Moving more negative = attacking (ducking down); moving toward 0 = releasing (restoring)
            val coeff = if (targetReductionDb < currentReductionDb) attackCoeff else releaseCoeff
            currentReductionDb += coeff * (targetReductionDb - currentReductionDb)
            if (abs(currentReductionDb) < 0.002 && targetReductionDb == 0.0) {
                currentReductionDb = 0.0
            }
            val clampedDb = currentReductionDb.coerceIn(-settings.duckAmountDb, 0.0)
            val gainLinear = dbToLinear(clampedDb)
            points += DuckingCurvePoint(
                timeSec = t,
                gainDb = clampedDb,
                gainLinear = gainLinear
            )
        }

        return DuckingCurveDocument(
            projectId = projectId,
            sampleRate = sampleRate,
            analysisWindowMs = analysisWindowMs,
            durationSec = effectiveDuration,
            points = points,
            settings = settings
        )
    }

    fun validateCurve(doc: DuckingCurveDocument): DuckingCurveValidationResult {
        val errors = mutableListOf<String>()
        if (doc.format != DuckingCurveDocument.FORMAT_ID) {
            errors += "Invalid format '${doc.format}' (expected '${DuckingCurveDocument.FORMAT_ID}')."
        }
        if (doc.schemaVersion != DuckingCurveDocument.SCHEMA_VERSION) {
            errors += "Invalid schemaVersion ${doc.schemaVersion} (expected ${DuckingCurveDocument.SCHEMA_VERSION})."
        }
        if (doc.sampleRate !in 8000..192000) {
            errors += "Invalid sampleRate ${doc.sampleRate}."
        }
        if (doc.points.isEmpty()) {
            errors += "Ducking curve points must not be empty."
        }
        var prevT = -1.0
        for (i in doc.points.indices) {
            val pt = doc.points[i]
            if (!pt.timeSec.isFinite() || pt.timeSec < 0.0) {
                errors += "Point[$i] timeSec invalid: ${pt.timeSec}"
                break
            }
            if (pt.timeSec <= prevT) {
                errors += "Point[$i] timeSec (${pt.timeSec}) is not strictly monotonic after $prevT."
                break
            }
            prevT = pt.timeSec
            if (!pt.gainDb.isFinite() || pt.gainDb > 0.01 || pt.gainDb < -60.0) {
                errors += "Point[$i] gainDb out of bounds: ${pt.gainDb}"
                break
            }
            if (!pt.gainLinear.isFinite() || pt.gainLinear <= 0.0 || pt.gainLinear > 1.001) {
                errors += "Point[$i] gainLinear out of bounds: ${pt.gainLinear}"
                break
            }
            val expectedLin = dbToLinear(pt.gainDb)
            if (abs(pt.gainLinear - expectedLin) > 0.005) {
                errors += "Point[$i] gainLinear (${pt.gainLinear}) inconsistent with gainDb (${pt.gainDb} -> $expectedLin)."
                break
            }
        }
        return DuckingCurveValidationResult(valid = errors.isEmpty(), errors = errors)
    }

    fun writeAtomic(destinationFile: File, doc: DuckingCurveDocument) {
        val validation = validateCurve(doc)
        require(validation.valid) {
            "Refusing to write invalid ducking curve: ${validation.errors.joinToString("; ")}"
        }
        destinationFile.parentFile?.mkdirs()
        val data = doc.toJson().toString(2).toByteArray(StandardCharsets.UTF_8)
        val tmp = File(destinationFile.parentFile ?: File("."), "${destinationFile.name}.${System.nanoTime()}.tmp")
        try {
            FileOutputStream(tmp).use { fos ->
                fos.write(data)
                fos.flush()
                runCatching { fos.fd.sync() }
            }
            try {
                Files.move(tmp.toPath(), destinationFile.toPath(), StandardCopyOption.REPLACE_EXISTING, StandardCopyOption.ATOMIC_MOVE)
            } catch (_: Exception) {
                Files.move(tmp.toPath(), destinationFile.toPath(), StandardCopyOption.REPLACE_EXISTING)
            }
        } finally {
            if (tmp.exists()) tmp.delete()
        }
    }
}
