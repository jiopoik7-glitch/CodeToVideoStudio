package app.codetovideo.studio.render

import org.json.JSONObject
import java.math.BigInteger
import java.util.concurrent.ArrayBlockingQueue
import java.util.concurrent.TimeUnit
import java.util.concurrent.atomic.AtomicBoolean
import java.util.concurrent.atomic.AtomicReference

/**
 * CodeToVideo Studio v12.0 (Phase 1) Canonical Bridge & Export Pipeline Contracts.
 * Coexists with BridgeProtocolV2 so legacy schemaVersion 1..115 projects remain unaffected.
 */
object BridgeProtocolV12 {
    const val PROTOCOL_VERSION = 120
    const val SCHEMA_VERSION_V12 = 120
    const val DEFAULT_PIPELINE_CAPACITY = 1
}

enum class RenderModeV12(val wireName: String) {
    VIEWPORT_PREVIEW("VIEWPORT_PREVIEW"),
    CINEMA_EXPORT("CINEMA_EXPORT");

    companion object {
        fun fromWireName(raw: String?): RenderModeV12 {
            return when (raw?.trim()?.uppercase()) {
                "CINEMA_EXPORT" -> CINEMA_EXPORT
                else -> VIEWPORT_PREVIEW
            }
        }
    }
}

enum class QualityTierV12(val wireName: String) {
    MOBILE_LOW("MOBILE_LOW"),
    MOBILE_BALANCED("MOBILE_BALANCED"),
    MOBILE_HIGH("MOBILE_HIGH"),
    CINEMA_ULTRA("CINEMA_ULTRA");

    companion object {
        fun fromWireName(raw: String?): QualityTierV12 {
            return entries.firstOrNull { it.wireName.equals(raw?.trim(), ignoreCase = true) }
                ?: MOBILE_BALANCED
        }
    }
}

data class TemporalAccumulationConfig(
    val enabled: Boolean = false,
    val sampleCount: Int = 1,
    val shutterAngle: Double = 180.0,
    val samplingPattern: String = "DETERMINISTIC_HALTON"
) {
    init {
        require(sampleCount in setOf(1, 4, 8)) {
            "Temporal accumulation sampleCount must be 1, 4, or 8 (got $sampleCount)."
        }
        require(shutterAngle in 0.0..360.0) {
            "shutterAngle must be within [0, 360] degrees (got $shutterAngle)."
        }
    }

    fun toJson(): JSONObject = JSONObject().apply {
        put("enabled", enabled)
        put("sampleCount", sampleCount)
        put("shutterAngle", shutterAngle)
        put("samplingPattern", samplingPattern)
    }
}

/**
 * Exact integer rational timestamp generator preventing cumulative floating-point drift.
 *
 * PTS_us(f) = floor(f * 1_000_000 * denominator / numerator)
 * PTS_ns(f) = floor(f * 1_000_000_000 * denominator / numerator)
 *
 * Supports integer frame rates (24, 30, 60) as well as broadcast rational rates
 * such as 29.97 (30000 / 1001) and 23.976 (24000 / 1001).
 */
class RationalFrameClock(
    val fpsNumerator: Long,
    val fpsDenominator: Long = 1L
) {
    private val numBig: BigInteger
    private val denBig: BigInteger

    init {
        require(fpsNumerator > 0L) { "fpsNumerator must be > 0 (got $fpsNumerator)." }
        require(fpsDenominator > 0L) { "fpsDenominator must be > 0 (got $fpsDenominator)." }
        numBig = BigInteger.valueOf(fpsNumerator)
        denBig = BigInteger.valueOf(fpsDenominator)
    }

    fun ptsUs(frameIndex: Int): Long = ptsUs(frameIndex.toLong())

    fun ptsUs(frameIndex: Long): Long {
        require(frameIndex >= 0L) { "frameIndex must be >= 0 (got $frameIndex)." }
        return BigInteger.valueOf(frameIndex)
            .multiply(MICROSECONDS_PER_SECOND)
            .multiply(denBig)
            .divide(numBig)
            .longValueExact()
    }

    fun ptsNs(frameIndex: Int): Long = ptsNs(frameIndex.toLong())

    fun ptsNs(frameIndex: Long): Long {
        require(frameIndex >= 0L) { "frameIndex must be >= 0 (got $frameIndex)." }
        return BigInteger.valueOf(frameIndex)
            .multiply(NANOSECONDS_PER_SECOND)
            .multiply(denBig)
            .divide(numBig)
            .longValueExact()
    }

    fun nominalFpsDouble(): Double = fpsNumerator.toDouble() / fpsDenominator.toDouble()

    companion object {
        private val MICROSECONDS_PER_SECOND = BigInteger.valueOf(1_000_000L)
        private val NANOSECONDS_PER_SECOND = BigInteger.valueOf(1_000_000_000L)

        val NTSC_29_97 = RationalFrameClock(30_000L, 1_001L)
        val FILM_23_976 = RationalFrameClock(24_000L, 1_001L)

        fun fromFps(fps: Int, numeratorOverride: Long = 0L, denominatorOverride: Long = 1L): RationalFrameClock {
            return if (numeratorOverride > 0L && denominatorOverride > 0L) {
                RationalFrameClock(numeratorOverride, denominatorOverride)
            } else {
                RationalFrameClock(fps.coerceAtLeast(1).toLong(), 1L)
            }
        }
    }
}

/**
 * Pure JVM-testable RGBA frame buffer format, stride, and vertical-orientation validator.
 */
data class ValidatedRgbaFrameSpec(
    val width: Int,
    val height: Int,
    val rowStrideBytes: Int,
    val expectedByteLength: Int,
    val verticalFlipped: Boolean
)

object FramePixelBufferValidator {
    const val BYTES_PER_PIXEL_RGBA = 4

    fun validateRgbaFrame(
        width: Int,
        height: Int,
        actualByteLength: Int,
        rowStrideBytes: Int = width * BYTES_PER_PIXEL_RGBA,
        verticalFlipped: Boolean = false
    ): ValidatedRgbaFrameSpec {
        require(width >= 2 && height >= 2) {
            "Invalid RGBA frame dimensions: ${width}x${height} (must be >= 2x2)."
        }
        val minStride = width * BYTES_PER_PIXEL_RGBA
        require(rowStrideBytes >= minStride && rowStrideBytes % BYTES_PER_PIXEL_RGBA == 0) {
            "Invalid RGBA row stride: $rowStrideBytes (expected multiple of 4 >= $minStride)."
        }
        val expectedBytes = rowStrideBytes * height
        require(actualByteLength == expectedBytes) {
            "RGBA frame byte length mismatch: expected $expectedBytes bytes (${width}x${height}, stride=$rowStrideBytes), got $actualByteLength."
        }
        return ValidatedRgbaFrameSpec(
            width = width,
            height = height,
            rowStrideBytes = rowStrideBytes,
            expectedByteLength = expectedBytes,
            verticalFlipped = verticalFlipped
        )
    }
}

/**
 * Measured render telemetry snapshot (Bridge Protocol v120).
 * Unavailable counters remain `null` rather than fabricated numbers.
 * Memory is explicitly labeled as an estimate (`gpuMemoryEstimateBytes`).
 */
data class RenderTelemetryV12(
    val protocolVersion: Int = BridgeProtocolV12.PROTOCOL_VERSION,
    val schemaVersion: Int = BridgeProtocolV12.SCHEMA_VERSION_V12,
    val projectId: String = "",
    val lifecycleState: String = "UNINITIALIZED",
    val contextGeneration: Int = 0,
    val renderMode: RenderModeV12 = RenderModeV12.VIEWPORT_PREVIEW,
    val qualityTier: QualityTierV12 = QualityTierV12.MOBILE_BALANCED,
    val frameIndex: Int = 0,
    val renderWidth: Int = 0,
    val renderHeight: Int = 0,
    val outputWidth: Int = 0,
    val outputHeight: Int = 0,
    val resolutionScale: Double = 1.0,
    val frameTimeMs: Double? = null,
    val jsEvalMs: Double? = null,
    val gpuSubmitMs: Double? = null,
    val readbackMs: Double? = null,
    val encodeMs: Double? = null,
    val drawCalls: Int? = null,
    val triangles: Int? = null,
    val activeGeometries: Int? = null,
    val activeTextures: Int? = null,
    val gpuMemoryEstimateBytes: Long? = null,
    val requestedSampleCount: Int = 1,
    val activeSampleCount: Int = 1,
    val accumulationFormat: String = "SINGLE_SAMPLE_1X",
    val fallbackReason: String? = null
) {
    fun toJson(): JSONObject = JSONObject().apply {
        put("protocolVersion", protocolVersion)
        put("schemaVersion", schemaVersion)
        put("projectId", projectId)
        put("lifecycleState", lifecycleState)
        put("contextGeneration", contextGeneration)
        put("renderMode", renderMode.wireName)
        put("qualityTier", qualityTier.wireName)
        put("frameIndex", frameIndex)
        put("renderWidth", renderWidth)
        put("renderHeight", renderHeight)
        put("outputWidth", outputWidth)
        put("outputHeight", outputHeight)
        put("resolutionScale", resolutionScale)
        put("frameTimeMs", frameTimeMs ?: JSONObject.NULL)
        put("jsEvalMs", jsEvalMs ?: JSONObject.NULL)
        put("gpuSubmitMs", gpuSubmitMs ?: JSONObject.NULL)
        put("readbackMs", readbackMs ?: JSONObject.NULL)
        put("encodeMs", encodeMs ?: JSONObject.NULL)
        put("drawCalls", drawCalls ?: JSONObject.NULL)
        put("triangles", triangles ?: JSONObject.NULL)
        put("activeGeometries", activeGeometries ?: JSONObject.NULL)
        put("activeTextures", activeTextures ?: JSONObject.NULL)
        put("gpuMemoryEstimateBytes", gpuMemoryEstimateBytes ?: JSONObject.NULL)
        put("requestedSampleCount", requestedSampleCount)
        put("activeSampleCount", activeSampleCount)
        put("accumulationFormat", accumulationFormat)
        put("fallbackReason", fallbackReason ?: JSONObject.NULL)
    }

    companion object {
        private fun optNullableDouble(json: JSONObject, key: String): Double? {
            if (!json.has(key) || json.isNull(key)) return null
            val v = json.optDouble(key, Double.NaN)
            return if (v.isFinite()) v else null
        }

        private fun optNullableInt(json: JSONObject, key: String): Int? {
            if (!json.has(key) || json.isNull(key)) return null
            return runCatching { json.getInt(key) }.getOrNull()
        }

        private fun optNullableLong(json: JSONObject, key: String): Long? {
            if (!json.has(key) || json.isNull(key)) return null
            return runCatching { json.getLong(key) }.getOrNull()
        }

        private fun optNullableString(json: JSONObject, key: String): String? {
            if (!json.has(key) || json.isNull(key)) return null
            return json.optString(key, "").takeIf { it.isNotBlank() }
        }

        fun fromJson(json: JSONObject): RenderTelemetryV12 {
            val payload = json.optJSONObject("payload") ?: json
            return RenderTelemetryV12(
                protocolVersion = payload.optInt("protocolVersion", BridgeProtocolV12.PROTOCOL_VERSION),
                schemaVersion = payload.optInt("schemaVersion", BridgeProtocolV12.SCHEMA_VERSION_V12),
                projectId = payload.optString("projectId", ""),
                lifecycleState = payload.optString("lifecycleState", "UNINITIALIZED"),
                contextGeneration = payload.optInt("contextGeneration", 0),
                renderMode = RenderModeV12.fromWireName(payload.optString("renderMode", "VIEWPORT_PREVIEW")),
                qualityTier = QualityTierV12.fromWireName(payload.optString("qualityTier", "MOBILE_BALANCED")),
                frameIndex = payload.optInt("frameIndex", 0),
                renderWidth = payload.optInt("renderWidth", 0),
                renderHeight = payload.optInt("renderHeight", 0),
                outputWidth = payload.optInt("outputWidth", 0),
                outputHeight = payload.optInt("outputHeight", 0),
                resolutionScale = payload.optDouble("resolutionScale", 1.0),
                frameTimeMs = optNullableDouble(payload, "frameTimeMs"),
                jsEvalMs = optNullableDouble(payload, "jsEvalMs"),
                gpuSubmitMs = optNullableDouble(payload, "gpuSubmitMs"),
                readbackMs = optNullableDouble(payload, "readbackMs"),
                encodeMs = optNullableDouble(payload, "encodeMs"),
                drawCalls = optNullableInt(payload, "drawCalls"),
                triangles = optNullableInt(payload, "triangles"),
                activeGeometries = optNullableInt(payload, "activeGeometries"),
                activeTextures = optNullableInt(payload, "activeTextures"),
                gpuMemoryEstimateBytes = optNullableLong(payload, "gpuMemoryEstimateBytes"),
                requestedSampleCount = payload.optInt("requestedSampleCount", 1),
                activeSampleCount = payload.optInt("activeSampleCount", 1),
                accumulationFormat = payload.optString("accumulationFormat", "SINGLE_SAMPLE_1X"),
                fallbackReason = optNullableString(payload, "fallbackReason")
            )
        }
    }
}

/**
 * Canonical native export lifecycle events (Section 5.5).
 */
sealed class ExportEventV12(val eventType: String) {
    abstract val jobId: String
    abstract fun payloadJson(): JSONObject

    fun toEnvelopeJson(): JSONObject = JSONObject().apply {
        put("protocolVersion", BridgeProtocolV12.PROTOCOL_VERSION)
        put("type", eventType)
        put("jobId", jobId)
        put("payload", payloadJson())
    }

    data class Started(
        override val jobId: String,
        val width: Int,
        val height: Int,
        val fpsNumerator: Long,
        val fpsDenominator: Long,
        val totalFrames: Int,
        val requestedTemporalSamples: Int
    ) : ExportEventV12("export.started") {
        override fun payloadJson() = JSONObject().apply {
            put("width", width)
            put("height", height)
            put("fpsNumerator", fpsNumerator)
            put("fpsDenominator", fpsDenominator)
            put("totalFrames", totalFrames)
            put("requestedTemporalSamples", requestedTemporalSamples)
        }
    }

    data class Progress(
        override val jobId: String,
        val completedFrames: Int,
        val totalFrames: Int,
        val percent: Double
    ) : ExportEventV12("export.progress") {
        override fun payloadJson() = JSONObject().apply {
            put("completedFrames", completedFrames)
            put("totalFrames", totalFrames)
            put("percent", percent)
        }
    }

    data class FrameCompleted(
        override val jobId: String,
        val frameIndex: Int,
        val ptsUs: Long,
        val renderMs: Double,
        val encodeMs: Double
    ) : ExportEventV12("export.frame.completed") {
        override fun payloadJson() = JSONObject().apply {
            put("frameIndex", frameIndex)
            put("ptsUs", ptsUs)
            put("renderMs", renderMs)
            put("encodeMs", encodeMs)
        }
    }

    data class Warning(
        override val jobId: String,
        val code: String,
        val message: String
    ) : ExportEventV12("export.warning") {
        override fun payloadJson() = JSONObject().apply {
            put("code", code)
            put("message", message)
        }
    }

    data class Failed(
        override val jobId: String,
        val code: String,
        val message: String,
        val recoverable: Boolean
    ) : ExportEventV12("export.failed") {
        override fun payloadJson() = JSONObject().apply {
            put("code", code)
            put("message", message)
            put("recoverable", recoverable)
        }
    }

    data class Completed(
        override val jobId: String,
        val outputUri: String,
        val totalFrames: Int,
        val durationMs: Long
    ) : ExportEventV12("export.completed") {
        override fun payloadJson() = JSONObject().apply {
            put("outputUri", outputUri)
            put("totalFrames", totalFrames)
            put("durationMs", durationMs)
        }
    }
}

/**
 * Pure JVM-testable bounded producer-consumer pipeline queue with explicit backpressure,
 * cancellation, and failure propagation. Guarantees:
 * - Zero silent frame drops
 * - Zero frame duplication
 * - Strict FIFO ordering
 * - Bounded memory (default capacity = 1 in-flight frame between renderer and encoder)
 */
class BoundedExportPipelineQueue<T>(val capacity: Int = BridgeProtocolV12.DEFAULT_PIPELINE_CAPACITY) {
    init {
        require(capacity in 1..4) { "Export pipeline capacity must be bounded in 1..4 (got $capacity)." }
    }

    private sealed class Slot<out T> {
        data class Item<T>(val value: T) : Slot<T>()
        data object EndOfStream : Slot<Nothing>()
        data class Failure(val error: Throwable) : Slot<Nothing>()
    }

    private val queue = ArrayBlockingQueue<Slot<T>>(capacity + 1)
    private val closed = AtomicBoolean(false)
    private val failed = AtomicReference<Throwable?>(null)
    @Volatile private var blockedProducerWaits: Int = 0

    val producerBackpressureWaits: Int get() = blockedProducerWaits
    val currentDepth: Int get() = queue.size

    fun offerBlocking(item: T, timeoutMs: Long = 30_000L): Boolean {
        failed.get()?.let { throw it }
        if (closed.get()) return false
        if (queue.size >= capacity) {
            blockedProducerWaits++
        }
        val deadline = System.nanoTime() + TimeUnit.MILLISECONDS.toNanos(timeoutMs)
        while (!closed.get()) {
            failed.get()?.let { throw it }
            if (queue.size < capacity && queue.offer(Slot.Item(item))) {
                return true
            }
            if (System.nanoTime() >= deadline) {
                throw IllegalStateException("Export pipeline backpressure timeout after ${timeoutMs}ms.")
            }
            Thread.sleep(1L)
        }
        failed.get()?.let { throw it }
        return false
    }

    fun signalEndOfStream() {
        if (closed.compareAndSet(false, true)) {
            queue.put(Slot.EndOfStream)
        }
    }

    fun fail(error: Throwable) {
        if (failed.compareAndSet(null, error)) {
            closed.set(true)
            queue.clear()
            queue.offer(Slot.Failure(error))
        }
    }

    fun takeNext(timeoutMs: Long = 30_000L): T? {
        val slot = queue.poll(timeoutMs, TimeUnit.MILLISECONDS)
            ?: throw IllegalStateException("Export pipeline consumer timed out after ${timeoutMs}ms.")
        return when (slot) {
            is Slot.Item -> slot.value
            is Slot.EndOfStream -> null
            is Slot.Failure -> throw slot.error
        }
    }
}

/**
 * Canonical Phase 2 Local Asset Vault bridge events (Section 16.3).
 */
sealed class VaultEventV12(val eventType: String) {
    abstract val projectId: String
    abstract fun payloadJson(): JSONObject

    fun toEnvelopeJson(): JSONObject = JSONObject().apply {
        put("protocolVersion", BridgeProtocolV12.PROTOCOL_VERSION)
        put("type", eventType)
        put("projectId", projectId)
        put("payload", payloadJson())
    }

    data class ImportRequest(
        override val projectId: String,
        val alias: String,
        val expectedType: String
    ) : VaultEventV12("vault.import.request") {
        override fun payloadJson() = JSONObject().apply {
            put("alias", alias)
            put("expectedType", expectedType)
        }
    }

    data class ImportProgress(
        override val projectId: String,
        val alias: String,
        val bytesProcessed: Long,
        val stage: String
    ) : VaultEventV12("vault.import.progress") {
        override fun payloadJson() = JSONObject().apply {
            put("alias", alias)
            put("bytesProcessed", bytesProcessed)
            put("stage", stage)
        }
    }

    data class ImportCompleted(
        override val projectId: String,
        val assetId: String,
        val alias: String,
        val type: String,
        val relativePath: String,
        val sha256: String,
        val sizeBytes: Long
    ) : VaultEventV12("vault.import.completed") {
        override fun payloadJson() = JSONObject().apply {
            put("assetId", assetId)
            put("alias", alias)
            put("type", type)
            put("relativePath", relativePath)
            put("sha256", sha256)
            put("sizeBytes", sizeBytes)
        }
    }

    data class ImportFailed(
        override val projectId: String,
        val alias: String,
        val code: String,
        val message: String
    ) : VaultEventV12("vault.import.failed") {
        override fun payloadJson() = JSONObject().apply {
            put("alias", alias)
            put("code", code)
            put("message", message)
        }
    }

    data class AssetDeleted(
        override val projectId: String,
        val assetId: String,
        val alias: String
    ) : VaultEventV12("vault.asset.deleted") {
        override fun payloadJson() = JSONObject().apply {
            put("assetId", assetId)
            put("alias", alias)
        }
    }

    data class AssetResolve(
        override val projectId: String,
        val alias: String,
        val found: Boolean,
        val relativePath: String? = null
    ) : VaultEventV12("vault.asset.resolve") {
        override fun payloadJson() = JSONObject().apply {
            put("alias", alias)
            put("found", found)
            put("relativePath", relativePath ?: JSONObject.NULL)
        }
    }
}

/**
 * Canonical Phase 2 On-Device Cutout Pipeline bridge events (Section 16.4).
 */
sealed class CutoutEventV12(val eventType: String) {
    abstract val projectId: String
    abstract val sourceAssetId: String
    abstract fun payloadJson(): JSONObject

    fun toEnvelopeJson(): JSONObject = JSONObject().apply {
        put("protocolVersion", BridgeProtocolV12.PROTOCOL_VERSION)
        put("type", eventType)
        put("projectId", projectId)
        put("sourceAssetId", sourceAssetId)
        put("payload", payloadJson())
    }

    data class Start(
        override val projectId: String,
        override val sourceAssetId: String,
        val engineMode: String,
        val bundledMlModelAvailable: Boolean
    ) : CutoutEventV12("cutout.start") {
        override fun payloadJson() = JSONObject().apply {
            put("engineMode", engineMode)
            put("bundledMlModelAvailable", bundledMlModelAvailable)
            put("offlineOnly", true)
        }
    }

    data class Progress(
        override val projectId: String,
        override val sourceAssetId: String,
        val percent: Double,
        val stage: String
    ) : CutoutEventV12("cutout.progress") {
        override fun payloadJson() = JSONObject().apply {
            put("percent", percent)
            put("stage", stage)
        }
    }

    data class Completed(
        override val projectId: String,
        override val sourceAssetId: String,
        val outputAssetId: String,
        val outputAlias: String,
        val relativePath: String,
        val width: Int,
        val height: Int,
        val engineMode: String,
        val bundledMlModelAvailable: Boolean
    ) : CutoutEventV12("cutout.completed") {
        override fun payloadJson() = JSONObject().apply {
            put("outputAssetId", outputAssetId)
            put("outputAlias", outputAlias)
            put("relativePath", relativePath)
            put("width", width)
            put("height", height)
            put("engineMode", engineMode)
            put("bundledMlModelAvailable", bundledMlModelAvailable)
            put("offlineOnly", true)
        }
    }

    data class Failed(
        override val projectId: String,
        override val sourceAssetId: String,
        val code: String,
        val message: String
    ) : CutoutEventV12("cutout.failed") {
        override fun payloadJson() = JSONObject().apply {
            put("code", code)
            put("message", message)
        }
    }
}

/**
 * Canonical Phase 3 Modular Project Runner bridge events (Section 6.2, protocolVersion 120).
 */
sealed class ProjectRunnerEventV12(val eventType: String) {
    abstract val requestId: String?
    abstract val projectId: String
    abstract val projectRevision: Int
    abstract fun payloadJson(): JSONObject
    open fun errorJson(): JSONObject? = null

    fun toEnvelopeJson(): JSONObject = JSONObject().apply {
        put("protocolVersion", BridgeProtocolV12.PROTOCOL_VERSION)
        put("type", eventType)
        if (!requestId.isNullOrBlank()) put("requestId", requestId) else put("requestId", JSONObject.NULL)
        put("projectId", projectId)
        put("projectRevision", projectRevision)
        put("payload", payloadJson())
        put("error", errorJson() ?: JSONObject.NULL)
    }

    data class LoadRequest(
        override val requestId: String,
        override val projectId: String,
        override val projectRevision: Int,
        val projectPath: String
    ) : ProjectRunnerEventV12("project.load.request") {
        override fun payloadJson() = JSONObject().apply {
            put("projectPath", projectPath)
        }
    }

    data class LoadStarted(
        override val requestId: String,
        override val projectId: String,
        override val projectRevision: Int,
        val sceneCount: Int
    ) : ProjectRunnerEventV12("project.load.started") {
        override fun payloadJson() = JSONObject().apply {
            put("sceneCount", sceneCount)
        }
    }

    data class LoadProgress(
        override val requestId: String,
        override val projectId: String,
        override val projectRevision: Int,
        val loadedScenes: Int,
        val totalScenes: Int,
        val currentSceneId: String
    ) : ProjectRunnerEventV12("project.load.progress") {
        override fun payloadJson() = JSONObject().apply {
            put("loadedScenes", loadedScenes)
            put("totalScenes", totalScenes)
            put("currentSceneId", currentSceneId)
        }
    }

    data class LoadCompleted(
        override val requestId: String,
        override val projectId: String,
        override val projectRevision: Int,
        val sceneCount: Int,
        val durationInFrames: Int,
        val timelineModel: String = "OVERLAP_START"
    ) : ProjectRunnerEventV12("project.load.completed") {
        override fun payloadJson() = JSONObject().apply {
            put("sceneCount", sceneCount)
            put("durationInFrames", durationInFrames)
            put("timelineModel", timelineModel)
        }
    }

    data class LoadFailed(
        override val requestId: String,
        override val projectId: String,
        override val projectRevision: Int,
        val code: String,
        val message: String,
        val recoverable: Boolean = true
    ) : ProjectRunnerEventV12("project.load.failed") {
        override fun payloadJson() = JSONObject().apply {
            put("recoverable", recoverable)
        }

        override fun errorJson() = JSONObject().apply {
            put("code", code)
            put("message", message)
            put("recoverable", recoverable)
        }
    }

    data class SceneChanged(
        override val requestId: String?,
        override val projectId: String,
        override val projectRevision: Int,
        val sceneId: String,
        val globalFrame: Int,
        val sceneLocalFrame: Int,
        val inTransition: Boolean
    ) : ProjectRunnerEventV12("project.scene.changed") {
        override fun payloadJson() = JSONObject().apply {
            put("sceneId", sceneId)
            put("globalFrame", globalFrame)
            put("sceneLocalFrame", sceneLocalFrame)
            put("inTransition", inTransition)
        }
    }

    data class UnloadCompleted(
        override val requestId: String?,
        override val projectId: String,
        override val projectRevision: Int,
        val disposedResources: Int
    ) : ProjectRunnerEventV12("project.unload.completed") {
        override fun payloadJson() = JSONObject().apply {
            put("disposedResources", disposedResources)
        }
    }
}

/**
 * Canonical Phase 3 studio.lint.completed bridge event (Section 6.3, protocolVersion 120).
 */
data class StudioLintCompletedEventV12(
    val requestId: String? = null,
    val projectId: String,
    val projectRevision: Int,
    val lintResult: JSONObject,
    val errorCode: String? = null,
    val errorMessage: String? = null
) {
    val eventType: String = "studio.lint.completed"

    fun toEnvelopeJson(): JSONObject = JSONObject().apply {
        put("protocolVersion", BridgeProtocolV12.PROTOCOL_VERSION)
        put("type", eventType)
        put("requestId", requestId ?: JSONObject.NULL)
        put("projectId", projectId)
        put("projectRevision", projectRevision)
        put("payload", lintResult)
        if (!errorCode.isNullOrBlank()) {
            put("error", JSONObject().apply {
                put("code", errorCode)
                put("message", errorMessage.orEmpty())
            })
        } else {
            put("error", JSONObject.NULL)
        }
    }
}

/**
 * Canonical Phase 4 Audio Analysis, Alignment, and Mastering bridge events (Section 9.5, protocolVersion 120).
 * Every event preserves `projectId` and `requestId` where applicable.
 */
sealed class AudioEventV12(val eventType: String) {
    abstract val projectId: String
    abstract val requestId: String?
    abstract fun payloadJson(): JSONObject
    open fun errorJson(): JSONObject? = null

    fun toEnvelopeJson(): JSONObject = JSONObject().apply {
        put("protocolVersion", BridgeProtocolV12.PROTOCOL_VERSION)
        put("type", eventType)
        put("projectId", projectId)
        put("requestId", requestId ?: JSONObject.NULL)
        put("payload", payloadJson())
        put("error", errorJson() ?: JSONObject.NULL)
    }

    // --- audio.analysis.* ---

    data class AnalysisStarted(
        override val projectId: String,
        override val requestId: String? = null,
        val audioAssetId: String,
        val sampleRate: Int = 0
    ) : AudioEventV12("audio.analysis.started") {
        override fun payloadJson() = JSONObject().apply {
            put("audioAssetId", audioAssetId)
            put("sampleRate", sampleRate)
        }
    }

    data class AnalysisProgress(
        override val projectId: String,
        override val requestId: String? = null,
        val audioAssetId: String,
        val percent: Double,
        val stage: String
    ) : AudioEventV12("audio.analysis.progress") {
        override fun payloadJson() = JSONObject().apply {
            put("audioAssetId", audioAssetId)
            put("percent", percent)
            put("stage", stage)
        }
    }

    data class AnalysisCompleted(
        override val projectId: String,
        override val requestId: String? = null,
        val audioAssetId: String,
        val durationSec: Double,
        val sampleRate: Int,
        val duckingPointCount: Int = 0
    ) : AudioEventV12("audio.analysis.completed") {
        override fun payloadJson() = JSONObject().apply {
            put("audioAssetId", audioAssetId)
            put("durationSec", durationSec)
            put("sampleRate", sampleRate)
            put("duckingPointCount", duckingPointCount)
        }
    }

    data class AnalysisFailed(
        override val projectId: String,
        override val requestId: String? = null,
        val audioAssetId: String,
        val code: String,
        val message: String
    ) : AudioEventV12("audio.analysis.failed") {
        override fun payloadJson() = JSONObject().apply {
            put("audioAssetId", audioAssetId)
        }

        override fun errorJson() = JSONObject().apply {
            put("code", code)
            put("message", message)
        }
    }

    // --- audio.alignment.* ---

    data class AlignmentStarted(
        override val projectId: String,
        override val requestId: String? = null,
        val audioAssetId: String,
        val alignmentMethod: String
    ) : AudioEventV12("audio.alignment.started") {
        override fun payloadJson() = JSONObject().apply {
            put("audioAssetId", audioAssetId)
            put("alignmentMethod", alignmentMethod)
        }
    }

    data class AlignmentProgress(
        override val projectId: String,
        override val requestId: String? = null,
        val audioAssetId: String,
        val percent: Double,
        val stage: String
    ) : AudioEventV12("audio.alignment.progress") {
        override fun payloadJson() = JSONObject().apply {
            put("audioAssetId", audioAssetId)
            put("percent", percent)
            put("stage", stage)
        }
    }

    data class AlignmentCompleted(
        override val projectId: String,
        override val requestId: String? = null,
        val audioAssetId: String,
        val alignmentMethod: String,
        val alignmentStatus: String,
        val wordCount: Int
    ) : AudioEventV12("audio.alignment.completed") {
        override fun payloadJson() = JSONObject().apply {
            put("audioAssetId", audioAssetId)
            put("alignmentMethod", alignmentMethod)
            put("alignmentStatus", alignmentStatus)
            put("wordCount", wordCount)
        }
    }

    data class AlignmentFailed(
        override val projectId: String,
        override val requestId: String? = null,
        val audioAssetId: String,
        val code: String,
        val message: String
    ) : AudioEventV12("audio.alignment.failed") {
        override fun payloadJson() = JSONObject().apply {
            put("audioAssetId", audioAssetId)
        }

        override fun errorJson() = JSONObject().apply {
            put("code", code)
            put("message", message)
        }
    }

    // --- audio.mastering.* ---

    data class MasteringStarted(
        override val projectId: String,
        override val requestId: String? = null,
        val targetLufs: Double,
        val truePeakCeilingDbtp: Double
    ) : AudioEventV12("audio.mastering.started") {
        override fun payloadJson() = JSONObject().apply {
            put("targetLufs", targetLufs)
            put("truePeakCeilingDbtp", truePeakCeilingDbtp)
        }
    }

    data class MasteringProgress(
        override val projectId: String,
        override val requestId: String? = null,
        val percent: Double,
        val stage: String
    ) : AudioEventV12("audio.mastering.progress") {
        override fun payloadJson() = JSONObject().apply {
            put("percent", percent)
            put("stage", stage)
        }
    }

    data class MasteringCompleted(
        override val projectId: String,
        override val requestId: String? = null,
        val result: MasteringResult
    ) : AudioEventV12("audio.mastering.completed") {
        override fun payloadJson() = result.toJson()
    }

    data class MasteringFailed(
        override val projectId: String,
        override val requestId: String? = null,
        val code: String,
        val message: String
    ) : AudioEventV12("audio.mastering.failed") {
        override fun payloadJson() = JSONObject()

        override fun errorJson() = JSONObject().apply {
            put("code", code)
            put("message", message)
        }
    }
}



