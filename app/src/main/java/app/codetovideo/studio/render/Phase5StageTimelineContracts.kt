package app.codetovideo.studio.render

import app.codetovideo.studio.core.ModularProjectManifestV12
import app.codetovideo.studio.core.ModularSceneEntryV12
import app.codetovideo.studio.core.SceneTransitionSpecV12
import org.json.JSONArray
import org.json.JSONObject
import java.math.BigInteger
import java.util.UUID
import kotlin.math.abs
import kotlin.math.max
import kotlin.math.min
import kotlin.math.roundToInt

/**
 * CodeToVideo Studio v12.0 (Phase 5) — Canonical Section 10 Bridge Contracts (protocolVersion: 120),
 * Stage Coordinate Conversion, Gizmo/Camera Gesture Arbiter, Canonical Timeline Coordinate Model,
 * and Bidirectional Visual Inspector Override Engine.
 */

// =============================================================================
// 1. SECTION 10 — ALL 25 PHASE 5 BRIDGE EVENTS (protocolVersion: 120)
// =============================================================================

sealed class Phase5BridgeEventV12(
    val eventType: String,
    val projectId: String,
    val requestId: String? = null,
    val baseRevision: Int? = null
) {
    abstract fun payloadJson(): JSONObject

    fun toEnvelopeJson(): JSONObject = JSONObject().apply {
        put("protocolVersion", BridgeProtocolV12.PROTOCOL_VERSION)
        put("type", eventType)
        put("projectId", projectId)
        if (!requestId.isNullOrBlank()) put("requestId", requestId)
        if (baseRevision != null) put("baseRevision", baseRevision)
        put("payload", payloadJson())
    }

    // --- Stage (6) ---
    class StageSelectRequest(
        projectId: String,
        requestId: String,
        val normalizedX: Double,
        val normalizedY: Double,
        val frameIndex: Int,
        val selectionMode: String = "SINGLE"
    ) : Phase5BridgeEventV12("stage.select.request", projectId, requestId) {
        override fun payloadJson() = JSONObject().apply {
            put("normalizedX", normalizedX.coerceIn(0.0, 1.0))
            put("normalizedY", normalizedY.coerceIn(0.0, 1.0))
            put("frameIndex", frameIndex.coerceAtLeast(0))
            put("selectionMode", selectionMode)
        }
    }

    class StageSelectResult(
        projectId: String,
        requestId: String,
        val ok: Boolean,
        val selected: Boolean,
        val objectId: String? = null,
        val objectType: String? = null,
        val position: Vec3V12 = Vec3V12(),
        val rotation: Vec3V12 = Vec3V12(),
        val scale: Vec3V12 = Vec3V12(1.0, 1.0, 1.0),
        val error: String? = null
    ) : Phase5BridgeEventV12("stage.select.result", projectId, requestId) {
        override fun payloadJson() = JSONObject().apply {
            put("ok", ok)
            put("selected", selected)
            put("objectId", objectId ?: JSONObject.NULL)
            put("objectType", objectType ?: JSONObject.NULL)
            put("position", position.toJson())
            put("rotation", rotation.toJson())
            put("scale", scale.toJson())
            put("error", error ?: JSONObject.NULL)
        }
    }

    class GizmoInteractionStarted(
        projectId: String,
        requestId: String,
        baseRevision: Int,
        val objectId: String,
        val axis: String,
        val mode: String
    ) : Phase5BridgeEventV12("gizmo.interaction.started", projectId, requestId, baseRevision) {
        override fun payloadJson() = JSONObject().apply {
            put("objectId", objectId)
            put("axis", axis)
            put("mode", mode)
        }
    }

    class GizmoInteractionUpdated(
        projectId: String,
        requestId: String,
        baseRevision: Int,
        val objectId: String,
        val position: Vec3V12,
        val rotation: Vec3V12,
        val scale: Vec3V12
    ) : Phase5BridgeEventV12("gizmo.interaction.updated", projectId, requestId, baseRevision) {
        override fun payloadJson() = JSONObject().apply {
            put("objectId", objectId)
            put("position", position.toJson())
            put("rotation", rotation.toJson())
            put("scale", scale.toJson())
        }
    }

    class GizmoInteractionCommitted(
        projectId: String,
        requestId: String,
        baseRevision: Int,
        val objectId: String,
        val newRevision: Int,
        val position: Vec3V12,
        val rotation: Vec3V12,
        val scale: Vec3V12
    ) : Phase5BridgeEventV12("gizmo.interaction.committed", projectId, requestId, baseRevision) {
        override fun payloadJson() = JSONObject().apply {
            put("objectId", objectId)
            put("newRevision", newRevision)
            put("position", position.toJson())
            put("rotation", rotation.toJson())
            put("scale", scale.toJson())
        }
    }

    class GizmoInteractionCancelled(
        projectId: String,
        requestId: String,
        baseRevision: Int,
        val objectId: String
    ) : Phase5BridgeEventV12("gizmo.interaction.cancelled", projectId, requestId, baseRevision) {
        override fun payloadJson() = JSONObject().apply {
            put("objectId", objectId)
        }
    }

    // --- Timeline (5) ---
    class TimelineSeekRequest(
        projectId: String,
        requestId: String,
        val frameIndex: Int
    ) : Phase5BridgeEventV12("timeline.seek.request", projectId, requestId) {
        override fun payloadJson() = JSONObject().apply { put("frameIndex", frameIndex.coerceAtLeast(0)) }
    }

    class TimelineSeekResult(
        projectId: String,
        requestId: String,
        val frameIndex: Int,
        val timeSec: Double
    ) : Phase5BridgeEventV12("timeline.seek.result", projectId, requestId) {
        override fun payloadJson() = JSONObject().apply {
            put("frameIndex", frameIndex)
            put("timeSec", timeSec)
        }
    }

    class TimelineEditRequest(
        projectId: String,
        requestId: String,
        baseRevision: Int,
        val operation: String,
        val targetId: String
    ) : Phase5BridgeEventV12("timeline.edit.request", projectId, requestId, baseRevision) {
        override fun payloadJson() = JSONObject().apply {
            put("operation", operation)
            put("targetId", targetId)
        }
    }

    class TimelineEditCompleted(
        projectId: String,
        requestId: String,
        baseRevision: Int,
        val newRevision: Int,
        val operation: String
    ) : Phase5BridgeEventV12("timeline.edit.completed", projectId, requestId, baseRevision) {
        override fun payloadJson() = JSONObject().apply {
            put("newRevision", newRevision)
            put("operation", operation)
        }
    }

    class TimelineEditFailed(
        projectId: String,
        requestId: String,
        baseRevision: Int,
        val errorCode: String,
        val message: String
    ) : Phase5BridgeEventV12("timeline.edit.failed", projectId, requestId, baseRevision) {
        override fun payloadJson() = JSONObject().apply {
            put("errorCode", errorCode)
            put("message", message)
        }
    }

    // --- Contact Sheet (4) ---
    class AuditContactSheetStart(
        projectId: String,
        requestId: String,
        val showSafeZoneOverlay: Boolean,
        val showLinterOverlay: Boolean
    ) : Phase5BridgeEventV12("audit.contactSheet.start", projectId, requestId) {
        override fun payloadJson() = JSONObject().apply {
            put("showSafeZoneOverlay", showSafeZoneOverlay)
            put("showLinterOverlay", showLinterOverlay)
        }
    }

    class AuditContactSheetProgress(
        projectId: String,
        requestId: String,
        val completedFrames: Int,
        val totalFrames: Int = 9
    ) : Phase5BridgeEventV12("audit.contactSheet.progress", projectId, requestId) {
        override fun payloadJson() = JSONObject().apply {
            put("completedFrames", completedFrames)
            put("totalFrames", totalFrames)
        }
    }

    class AuditContactSheetCompleted(
        projectId: String,
        requestId: String,
        val result: ContactSheetResultV12
    ) : Phase5BridgeEventV12("audit.contactSheet.completed", projectId, requestId) {
        override fun payloadJson() = result.toJson()
    }

    class AuditContactSheetFailed(
        projectId: String,
        requestId: String,
        val errorCode: String,
        val message: String
    ) : Phase5BridgeEventV12("audit.contactSheet.failed", projectId, requestId) {
        override fun payloadJson() = JSONObject().apply {
            put("errorCode", errorCode)
            put("message", message)
        }
    }

    // --- Patch (7) ---
    class PatchPreviewRequest(
        projectId: String,
        requestId: String,
        baseRevision: Int,
        val targetPath: String,
        val format: String
    ) : Phase5BridgeEventV12("patch.preview.request", projectId, requestId, baseRevision) {
        override fun payloadJson() = JSONObject().apply {
            put("targetPath", targetPath)
            put("format", format)
        }
    }

    class PatchPreviewCompleted(
        projectId: String,
        requestId: String,
        baseRevision: Int,
        val ok: Boolean,
        val targetPath: String,
        val addedLines: Int,
        val removedLines: Int
    ) : Phase5BridgeEventV12("patch.preview.completed", projectId, requestId, baseRevision) {
        override fun payloadJson() = JSONObject().apply {
            put("ok", ok)
            put("targetPath", targetPath)
            put("addedLines", addedLines)
            put("removedLines", removedLines)
        }
    }

    class PatchApplyRequest(
        projectId: String,
        requestId: String,
        baseRevision: Int,
        val targetPath: String,
        val userApproved: Boolean
    ) : Phase5BridgeEventV12("patch.apply.request", projectId, requestId, baseRevision) {
        override fun payloadJson() = JSONObject().apply {
            put("targetPath", targetPath)
            put("userApproved", userApproved)
        }
    }

    class PatchApplyCompleted(
        projectId: String,
        requestId: String,
        baseRevision: Int,
        val newRevision: Int,
        val transactionId: String
    ) : Phase5BridgeEventV12("patch.apply.completed", projectId, requestId, baseRevision) {
        override fun payloadJson() = JSONObject().apply {
            put("newRevision", newRevision)
            put("transactionId", transactionId)
        }
    }

    class PatchApplyFailed(
        projectId: String,
        requestId: String,
        baseRevision: Int,
        val errorCode: String,
        val message: String
    ) : Phase5BridgeEventV12("patch.apply.failed", projectId, requestId, baseRevision) {
        override fun payloadJson() = JSONObject().apply {
            put("errorCode", errorCode)
            put("message", message)
        }
    }

    class PatchUndoRequest(
        projectId: String,
        requestId: String,
        baseRevision: Int
    ) : Phase5BridgeEventV12("patch.undo.request", projectId, requestId, baseRevision) {
        override fun payloadJson() = JSONObject()
    }

    class PatchRedoRequest(
        projectId: String,
        requestId: String,
        baseRevision: Int
    ) : Phase5BridgeEventV12("patch.redo.request", projectId, requestId, baseRevision) {
        override fun payloadJson() = JSONObject()
    }

    // --- Inspector (3) ---
    class InspectorValueRequest(
        projectId: String,
        requestId: String,
        baseRevision: Int,
        val parameterKey: String,
        val proposedValue: Any
    ) : Phase5BridgeEventV12("inspector.value.request", projectId, requestId, baseRevision) {
        override fun payloadJson() = JSONObject().apply {
            put("parameterKey", parameterKey)
            put("proposedValue", proposedValue)
        }
    }

    class InspectorValueUpdated(
        projectId: String,
        requestId: String,
        baseRevision: Int,
        val newRevision: Int,
        val parameterKey: String,
        val effectiveValue: Any
    ) : Phase5BridgeEventV12("inspector.value.updated", projectId, requestId, baseRevision) {
        override fun payloadJson() = JSONObject().apply {
            put("newRevision", newRevision)
            put("parameterKey", parameterKey)
            put("effectiveValue", effectiveValue)
        }
    }

    class InspectorValueFailed(
        projectId: String,
        requestId: String,
        baseRevision: Int,
        val errorCode: String,
        val message: String
    ) : Phase5BridgeEventV12("inspector.value.failed", projectId, requestId, baseRevision) {
        override fun payloadJson() = JSONObject().apply {
            put("errorCode", errorCode)
            put("message", message)
        }
    }

    companion object {
        val ALL_PHASE5_EVENT_TYPES: Set<String> = setOf(
            "stage.select.request",
            "stage.select.result",
            "gizmo.interaction.started",
            "gizmo.interaction.updated",
            "gizmo.interaction.committed",
            "gizmo.interaction.cancelled",
            "timeline.seek.request",
            "timeline.seek.result",
            "timeline.edit.request",
            "timeline.edit.completed",
            "timeline.edit.failed",
            "audit.contactSheet.start",
            "audit.contactSheet.progress",
            "audit.contactSheet.completed",
            "audit.contactSheet.failed",
            "patch.preview.request",
            "patch.preview.completed",
            "patch.apply.request",
            "patch.apply.completed",
            "patch.apply.failed",
            "patch.undo.request",
            "patch.redo.request",
            "inspector.value.request",
            "inspector.value.updated",
            "inspector.value.failed"
        )
    }
}

data class Vec3V12(
    val x: Double = 0.0,
    val y: Double = 0.0,
    val z: Double = 0.0
) {
    fun toJson(): JSONObject = JSONObject().apply {
        put("x", x); put("y", y); put("z", z)
    }

    companion object {
        fun fromJson(obj: JSONObject?, defaultVal: Double = 0.0): Vec3V12 = Vec3V12(
            x = obj?.optDouble("x", defaultVal) ?: defaultVal,
            y = obj?.optDouble("y", defaultVal) ?: defaultVal,
            z = obj?.optDouble("z", defaultVal) ?: defaultVal
        )
    }
}

// =============================================================================
// 2. STAGE COORDINATE CONVERSION & SELECTION STALE-RESPONSE GUARD (Sections 3.2-3.6)
// =============================================================================

data class StageViewportLayout(
    val viewWidthPx: Float,
    val viewHeightPx: Float,
    val insetLeftPx: Float = 0f,
    val insetTopPx: Float = 0f,
    val insetRightPx: Float = 0f,
    val insetBottomPx: Float = 0f,
    val deviceDensity: Float = 1f,
    val outputWidthPx: Int = 1080,
    val outputHeightPx: Int = 1920,
    val renderScale: Float = 0.5f
)

data class MappedStagePoint(
    val insideContentRect: Boolean,
    val normalizedX: Double,
    val normalizedY: Double,
    val cssX: Double,
    val cssY: Double,
    val internalRenderX: Double,
    val internalRenderY: Double,
    val outputX: Double,
    val outputY: Double
)

object StageCoordinateMapper {
    /**
     * Converts Android view-local physical pixels into letterboxed content-normalized [0,1] coordinates,
     * WebView CSS pixels, internal render resolution pixels, and canonical output pixels.
     */
    fun mapViewTapToStage(
        tapXViewPx: Float,
        tapYViewPx: Float,
        layout: StageViewportLayout
    ): MappedStagePoint {
        val availW = (layout.viewWidthPx - layout.insetLeftPx - layout.insetRightPx).coerceAtLeast(1f)
        val availH = (layout.viewHeightPx - layout.insetTopPx - layout.insetBottomPx).coerceAtLeast(1f)
        val targetAspect = layout.outputWidthPx.coerceAtLeast(1).toFloat() / layout.outputHeightPx.coerceAtLeast(1).toFloat()
        val viewAspect = availW / availH

        val contentW: Float
        val contentH: Float
        if (viewAspect > targetAspect) {
            contentH = availH
            contentW = contentH * targetAspect
        } else {
            contentW = availW
            contentH = contentW / targetAspect
        }
        val offsetX = layout.insetLeftPx + (availW - contentW) * 0.5f
        val offsetY = layout.insetTopPx + (availH - contentH) * 0.5f

        val relX = (tapXViewPx - offsetX) / contentW.coerceAtLeast(1f)
        val relY = (tapYViewPx - offsetY) / contentH.coerceAtLeast(1f)
        val inside = relX in 0f..1f && relY in 0f..1f
        val nx = relX.toDouble().coerceIn(0.0, 1.0)
        val ny = relY.toDouble().coerceIn(0.0, 1.0)
        val density = layout.deviceDensity.coerceAtLeast(0.5f).toDouble()
        val scale = layout.renderScale.coerceIn(0.1f, 2.0f).toDouble()

        return MappedStagePoint(
            insideContentRect = inside,
            normalizedX = nx,
            normalizedY = ny,
            cssX = (tapXViewPx / density).coerceAtLeast(0.0),
            cssY = (tapYViewPx / density).coerceAtLeast(0.0),
            internalRenderX = nx * layout.outputWidthPx * scale,
            internalRenderY = ny * layout.outputHeightPx * scale,
            outputX = nx * layout.outputWidthPx,
            outputY = ny * layout.outputHeightPx
        )
    }
}

enum class StageGestureOwner { NONE, SINGLE_TAP_SELECT, GIZMO_DRAG, TWO_FINGER_CAMERA }

class StageGestureArbiter {
    var activeOwner: StageGestureOwner = StageGestureOwner.NONE
        private set

    fun onPointerCountChanged(pointerCount: Int, gizmoActive: Boolean): StageGestureOwner {
        if (pointerCount <= 0) {
            activeOwner = StageGestureOwner.NONE
        } else if (pointerCount >= 2) {
            // Multi-touch camera ALWAYS preempts single-tap selection; never fires selection on pinch!
            activeOwner = StageGestureOwner.TWO_FINGER_CAMERA
        } else if (gizmoActive) {
            activeOwner = StageGestureOwner.GIZMO_DRAG
        } else if (activeOwner != StageGestureOwner.TWO_FINGER_CAMERA) {
            activeOwner = StageGestureOwner.SINGLE_TAP_SELECT
        }
        return activeOwner
    }

    fun canTriggerSingleTapSelection(isPlaying: Boolean): Boolean =
        !isPlaying && activeOwner != StageGestureOwner.TWO_FINGER_CAMERA && activeOwner != StageGestureOwner.GIZMO_DRAG

    fun reset() {
        activeOwner = StageGestureOwner.NONE
    }
}

class StageSelectionTracker {
    @Volatile private var activeRequestId: String? = null
    @Volatile private var activeProjectId: String? = null
    @Volatile private var activeFrameIndex: Int = -1

    fun beginSelection(projectId: String, frameIndex: Int): String {
        val reqId = "sel_${UUID.randomUUID().toString().replace("-", "").take(10)}"
        activeRequestId = reqId
        activeProjectId = projectId
        activeFrameIndex = frameIndex
        return reqId
    }

    fun isResponseFresh(requestId: String?, projectId: String?, frameIndex: Int? = null): Boolean {
        if (requestId.isNullOrBlank() || requestId != activeRequestId) return false
        if (projectId.isNullOrBlank() || projectId != activeProjectId) return false
        if (frameIndex != null && frameIndex != activeFrameIndex) return false
        return true
    }

    fun invalidate() {
        activeRequestId = null
    }
}

// =============================================================================
// 3. CANONICAL TIMELINE COORDINATE MODEL (Section 4)
// =============================================================================

data class TimelineViewportState(
    val totalFrames: Int,
    val fpsNumerator: Long = 30L,
    val fpsDenominator: Long = 1L,
    val sampleRate: Int = 48_000,
    val pixelsPerFrame: Double = 6.0,
    val scrollOffsetPx: Double = 0.0
) {
    val clock: RationalFrameClock get() = RationalFrameClock(fpsNumerator, fpsDenominator)

    fun frameToX(frameIndex: Int): Double = frameIndex * pixelsPerFrame - scrollOffsetPx

    fun xToNearestFrame(xPx: Double): Int {
        val raw = ((xPx + scrollOffsetPx) / pixelsPerFrame.coerceAtLeast(0.25)).roundToInt()
        return raw.coerceIn(0, (totalFrames - 1).coerceAtLeast(0))
    }

    fun sampleToFrame(sampleIndex: Long): Int {
        require(sampleIndex >= 0L) { "sampleIndex must be >= 0" }
        val num = BigInteger.valueOf(sampleIndex)
            .multiply(BigInteger.valueOf(fpsNumerator))
        val den = BigInteger.valueOf(sampleRate.toLong())
            .multiply(BigInteger.valueOf(fpsDenominator))
        return num.divide(den).toInt().coerceIn(0, (totalFrames - 1).coerceAtLeast(0))
    }

    fun frameToSample(frameIndex: Int): Long {
        require(frameIndex >= 0) { "frameIndex must be >= 0" }
        val num = BigInteger.valueOf(frameIndex.toLong())
            .multiply(BigInteger.valueOf(sampleRate.toLong()))
            .multiply(BigInteger.valueOf(fpsDenominator))
        val den = BigInteger.valueOf(fpsNumerator)
        return num.divide(den).longValueExact()
    }

    fun timeSecToFrame(timeSec: Double): Int {
        val sample = (timeSec.coerceAtLeast(0.0) * sampleRate).roundToInt().toLong()
        return sampleToFrame(sample)
    }

    /**
     * Zooms smoothly around [anchorFrame] so playhead screen position remains rock-solid without jumping.
     */
    fun zoomPreservingAnchor(newPixelsPerFrame: Double, anchorFrame: Int): TimelineViewportState {
        val clamped = newPixelsPerFrame.coerceIn(1.0, 48.0)
        val anchorScreenX = frameToX(anchorFrame)
        val nextScroll = (anchorFrame * clamped - anchorScreenX).coerceAtLeast(0.0)
        return copy(pixelsPerFrame = clamped, scrollOffsetPx = nextScroll)
    }
}

object TimelineEditValidatorV12 {
    /**
     * Trims or extends a scene clip duration cleanly while maintaining OVERLAP_START invariants.
     */
    fun updateSceneDuration(
        manifest: ModularProjectManifestV12,
        sceneId: String,
        newDurationInFrames: Int,
        minDurationFrames: Int = 6
    ): Result<ModularProjectManifestV12> {
        if (newDurationInFrames < minDurationFrames) {
            return Result.failure(IllegalArgumentException("Scene '$sceneId' duration $newDurationInFrames < minimum $minDurationFrames frames."))
        }
        val idx = manifest.scenes.indexOfFirst { it.id == sceneId }
        if (idx < 0) return Result.failure(IllegalArgumentException("Scene '$sceneId' not found."))

        val updatedScenes = manifest.scenes.toMutableList()
        val target = updatedScenes[idx]
        val clampedTransition = target.transitionOut?.let { tr ->
            if (tr.durationInFrames > newDurationInFrames) tr.copy(durationInFrames = newDurationInFrames) else tr
        }
        updatedScenes[idx] = target.copy(
            durationInFrames = newDurationInFrames,
            transitionOut = clampedTransition
        )
        // Recompute subsequent startFrames preserving exact OVERLAP_START
        for (i in (idx + 1) until updatedScenes.size) {
            val prev = updatedScenes[i - 1]
            val cur = updatedScenes[i]
            val overlap = prev.transitionOut?.durationInFrames ?: 0
            if (overlap > cur.durationInFrames) {
                return Result.failure(IllegalArgumentException("Transition overlap ($overlap) exceeds next scene '${cur.id}' duration (${cur.durationInFrames})."))
            }
            updatedScenes[i] = cur.copy(startFrame = prev.endFrameExclusive - overlap)
        }
        val totalDur = updatedScenes.maxOf { it.endFrameExclusive }
        return runCatching {
            manifest.copy(
                projectRevision = manifest.projectRevision + 1,
                settings = manifest.settings.copy(durationInFrames = totalDur),
                scenes = updatedScenes
            )
        }
    }

    fun updateSceneTransition(
        manifest: ModularProjectManifestV12,
        sceneId: String,
        transitionType: String?,
        durationInFrames: Int
    ): Result<ModularProjectManifestV12> {
        val idx = manifest.scenes.indexOfFirst { it.id == sceneId }
        if (idx < 0 || idx >= manifest.scenes.lastIndex) {
            return Result.failure(IllegalArgumentException("Transition junction requires a valid non-final scene."))
        }
        val cur = manifest.scenes[idx]
        val next = manifest.scenes[idx + 1]
        val spec = if (transitionType.isNullOrBlank() || transitionType == "none") {
            null
        } else {
            val maxAllowed = min(cur.durationInFrames, next.durationInFrames)
            if (durationInFrames !in 1..maxAllowed) {
                return Result.failure(IllegalArgumentException("Transition duration $durationInFrames exceeds neighboring range [1..$maxAllowed]."))
            }
            SceneTransitionSpecV12(transitionType, durationInFrames)
        }
        val updated = manifest.scenes.toMutableList()
        updated[idx] = cur.copy(transitionOut = spec)
        for (i in (idx + 1) until updated.size) {
            val prev = updated[i - 1]
            val overlap = prev.transitionOut?.durationInFrames ?: 0
            updated[i] = updated[i].copy(startFrame = prev.endFrameExclusive - overlap)
        }
        val totalDur = updated.maxOf { it.endFrameExclusive }
        return runCatching {
            manifest.copy(
                projectRevision = manifest.projectRevision + 1,
                settings = manifest.settings.copy(durationInFrames = totalDur),
                scenes = updated
            )
        }
    }

    /**
     * Downsamples real decoded PCM into bounded display-resolution peak bins (max 256 bins)
     * so full PCM arrays NEVER enter Jetpack Compose state.
     */
    fun downsampleWaveformForDisplay(monoPcm: FloatArray, targetBins: Int = 160): FloatArray {
        val bins = targetBins.coerceIn(16, 256)
        if (monoPcm.isEmpty()) return FloatArray(bins)
        val out = FloatArray(bins)
        val samplesPerBin = max(1, monoPcm.size / bins)
        for (b in 0 until bins) {
            val start = b * samplesPerBin
            val end = min(monoPcm.size, start + samplesPerBin)
            var peak = 0f
            for (s in start until end) {
                val a = abs(monoPcm[s])
                if (a > peak) peak = a
            }
            out[b] = peak.coerceIn(0f, 1f)
        }
        return out
    }
}

// =============================================================================
// 4. BIDIRECTIONAL VISUAL INSPECTOR CONTRACT & OVERRIDE ENGINE (Section 9)
// =============================================================================

data class InspectorSliderSpecV12(
    val key: String,
    val label: String,
    val unit: String,
    val min: Double,
    val max: Double,
    val step: Double,
    val defaultValue: Double
) {
    fun clampAndSnap(raw: Double): Double {
        require(raw.isFinite()) { "Inspector value for '$key' must be finite." }
        val clamped = raw.coerceIn(min, max)
        val steps = ((clamped - min) / step).roundToInt()
        return (min + steps * step).coerceIn(min, max)
    }
}

data class InspectorResolvedParamV12(
    val spec: InspectorSliderSpecV12,
    val baseValue: Double,
    val overrideValue: Double?,
    val effectiveValue: Double
) {
    val isOverridden: Boolean get() = overrideValue != null && abs(overrideValue - baseValue) > 1e-6
}

object VisualInspectorEngineV12 {
    val PALETTE_PRESETS = listOf("aether_obsidian", "golden_hour", "teal_amber", "studio_ivory", "noir_silver")

    val SLIDER_SPECS: List<InspectorSliderSpecV12> = listOf(
        InspectorSliderSpecV12("lensMm", "Lens", "mm", 18.0, 135.0, 1.0, 50.0),
        InspectorSliderSpecV12("fStop", "Aperture", "f/", 1.4, 16.0, 0.2, 2.8),
        InspectorSliderSpecV12("exposure", "Exposure", "EV", -2.5, 2.5, 0.05, 0.0),
        InspectorSliderSpecV12("bloom", "Bloom", "%", 0.0, 100.0, 1.0, 28.0),
        InspectorSliderSpecV12("halation", "Halation", "%", 0.0, 100.0, 1.0, 14.0),
        InspectorSliderSpecV12("duckAmountDb", "Ducking", "dB", 0.0, 24.0, 0.5, 9.0)
    )

    fun resolveParameters(
        baseLookdevValues: Map<String, Double>,
        overridesJson: JSONObject
    ): List<InspectorResolvedParamV12> {
        val lookdevOverrides = overridesJson.optJSONObject("lookdev") ?: JSONObject()
        val audioOverrides = overridesJson.optJSONObject("audio") ?: JSONObject()
        return SLIDER_SPECS.map { spec ->
            val baseVal = spec.clampAndSnap(baseLookdevValues[spec.key] ?: spec.defaultValue)
            val container = if (spec.key == "duckAmountDb") audioOverrides else lookdevOverrides
            val ovVal = if (container.has(spec.key) && !container.isNull(spec.key)) {
                spec.clampAndSnap(container.optDouble(spec.key, baseVal))
            } else {
                null
            }
            InspectorResolvedParamV12(
                spec = spec,
                baseValue = baseVal,
                overrideValue = ovVal,
                effectiveValue = ovVal ?: baseVal
            )
        }
    }

    /**
     * Revision-safe non-destructive update of `overrides.json` (NEVER modifies `lookdev.js`!).
     */
    fun applyInspectorOverride(
        overridesJson: JSONObject,
        expectedProjectRevision: Int,
        liveProjectRevision: Int,
        parameterKey: String,
        newValue: Any?
    ): Result<JSONObject> {
        if (expectedProjectRevision != liveProjectRevision) {
            return Result.failure(
                IllegalStateException("E_STALE_INSPECTOR_REVISION: expected rev $expectedProjectRevision, live rev $liveProjectRevision.")
            )
        }
        val copy = JSONObject(overridesJson.toString())
        val nextRevision = liveProjectRevision + 1
        copy.put("projectRevision", nextRevision)

        if (parameterKey == "palette") {
            val lookdev = copy.optJSONObject("lookdev") ?: JSONObject().also { copy.put("lookdev", it) }
            if (newValue == null) {
                lookdev.remove("palette")
            } else {
                val p = newValue.toString().trim()
                if (p !in PALETTE_PRESETS) {
                    return Result.failure(IllegalArgumentException("Unsupported palette preset '$p'."))
                }
                lookdev.put("palette", p)
            }
            return Result.success(copy)
        }

        val spec = SLIDER_SPECS.firstOrNull { it.key == parameterKey }
            ?: return Result.failure(IllegalArgumentException("Unknown inspector parameter '$parameterKey'."))

        val sectionKey = if (parameterKey == "duckAmountDb") "audio" else "lookdev"
        val section = copy.optJSONObject(sectionKey) ?: JSONObject().also { copy.put(sectionKey, it) }
        if (newValue == null) {
            section.remove(parameterKey)
        } else {
            val num = (newValue as? Number)?.toDouble()
                ?: return Result.failure(IllegalArgumentException("Parameter '$parameterKey' requires numeric value."))
            val snapped = spec.clampAndSnap(num)
            section.put(parameterKey, snapped)
        }
        return Result.success(copy)
    }
}
