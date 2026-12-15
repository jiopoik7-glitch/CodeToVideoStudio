package app.codetovideo.studio.ui

import androidx.compose.foundation.background
import androidx.compose.foundation.border
import androidx.compose.foundation.clickable
import androidx.compose.foundation.gestures.awaitEachGesture
import androidx.compose.foundation.gestures.awaitFirstDown
import androidx.compose.foundation.gestures.calculatePan
import androidx.compose.foundation.gestures.calculateZoom
import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Box
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.Row
import androidx.compose.foundation.layout.fillMaxSize
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.height
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.layout.size
import androidx.compose.foundation.shape.CircleShape
import androidx.compose.foundation.shape.RoundedCornerShape
import androidx.compose.material3.LinearProgressIndicator
import androidx.compose.material3.Slider
import androidx.compose.material3.SliderDefaults
import androidx.compose.material3.Text
import androidx.compose.material3.minimumInteractiveComponentSize
import androidx.compose.runtime.Composable
import androidx.compose.runtime.getValue
import androidx.compose.runtime.mutableDoubleStateOf
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.remember
import androidx.compose.runtime.setValue
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.draw.clip
import androidx.compose.ui.graphics.Color
import androidx.compose.ui.hapticfeedback.HapticFeedbackType
import androidx.compose.ui.input.pointer.pointerInput
import androidx.compose.ui.layout.onSizeChanged
import androidx.compose.ui.platform.LocalDensity
import androidx.compose.ui.platform.LocalHapticFeedback
import androidx.compose.ui.platform.testTag
import androidx.compose.ui.text.font.FontWeight
import androidx.compose.ui.text.style.TextOverflow
import androidx.compose.ui.unit.IntSize
import androidx.compose.ui.unit.dp
import androidx.compose.ui.unit.sp
import app.codetovideo.studio.core.StudioProject
import app.codetovideo.studio.render.Phase5BridgeEventV12
import app.codetovideo.studio.render.PreviewProfile
import app.codetovideo.studio.render.RuntimeErrorInfo
import app.codetovideo.studio.render.StageCoordinateMapper
import app.codetovideo.studio.render.StageGestureArbiter
import app.codetovideo.studio.render.StageViewportLayout
import app.codetovideo.studio.render.Vec3V12
import app.codetovideo.studio.render.WebCanvasRuntime
import app.codetovideo.studio.ui.theme.AetherGlassActionPill
import app.codetovideo.studio.ui.theme.AetherGlassCard
import app.codetovideo.studio.ui.theme.LocalLiquidGlassTokens
import app.codetovideo.studio.ui.theme.LocalStudioPalette
import app.codetovideo.studio.ui.theme.StudioMonoFamily
import app.codetovideo.studio.ui.theme.StudioSansFamily
import org.json.JSONObject
import java.util.Locale
import java.util.UUID
import kotlin.math.abs
import kotlin.math.hypot

/**
 * Mode 1 — Stage / Director View HUD Overlay (Phase 5, Section 3).
 */
@Composable
fun AetherStageHudOverlay(
    project: StudioProject,
    projectRevision: Int,
    runtime: WebCanvasRuntime,
    previewFrame: Int,
    isPlaying: Boolean,
    previewProfile: PreviewProfile,
    stageSelection: Phase5BridgeEventV12.StageSelectResult?,
    telemetry: StudioTelemetrySnapshot,
    linterWarningCount: Int,
    runtimeError: RuntimeErrorInfo?,
    blankFrameWarning: String?,
    isRendering: Boolean,
    renderDone: Int,
    renderTotal: Int,
    renderMessage: String,
    baseLookdevValues: Map<String, Double>,
    overridesJson: JSONObject,
    canUndo: Boolean,
    onTogglePlay: () -> Unit,
    onSeekFrame: (Int) -> Unit,
    onToggleProfile: () -> Unit,
    onOpenContactSheet: () -> Unit,
    onStartRender: () -> Unit,
    onCancelRender: () -> Unit,
    onOpenQuickExportSheet: () -> Unit,
    onDismissError: () -> Unit,
    onAutoFix: () -> Unit,
    onCommitGizmoTransform: (objectId: String, mode: String, delta: Vec3V12, finalVal: Vec3V12) -> Unit,
    onPreviewInspectorOverride: (String, Any?) -> Unit,
    onCommitInspectorOverride: (String, Any?) -> Unit,
    onResetInspectorOverrides: () -> Unit,
    onUndo: () -> Unit,
    modifier: Modifier = Modifier
) {
    val p = LocalStudioPalette.current
    val glass = LocalLiquidGlassTokens.current
    val density = LocalDensity.current.density
    val haptic = LocalHapticFeedback.current

    var viewportSize by remember { mutableStateOf(IntSize.Zero) }
    var showInspector by remember { mutableStateOf(false) }
    var showTelemetry by remember { mutableStateOf(false) }
    val gestureArbiter = remember { StageGestureArbiter() }

    val totalFrames = project.renderSettings.totalFrames().coerceAtLeast(1)
    val fps = project.renderSettings.fps.coerceAtLeast(1)
    val timeSec = previewFrame.toDouble() / fps.toDouble()
    val (outW, outH) = remember(project.renderSettings) { project.renderSettings.dimensions() }

    Box(
        modifier = modifier
            .fillMaxSize()
            .onSizeChanged { viewportSize = it }
            .testTag("aether_stage_workspace")
    ) {
        // Transparent pointer capture layer over the live WebView
        Box(
            modifier = Modifier
                .fillMaxSize()
                .pointerInput(project.projectId, previewFrame, isPlaying, viewportSize, outW, outH, previewProfile) {
                    awaitEachGesture {
                        val firstDown = awaitFirstDown(requireUnconsumed = false)
                        val downPos = firstDown.position
                        var maxPointers = 1
                        var movedDist = 0f
                        gestureArbiter.onPointerCountChanged(1, gizmoActive = false)

                        while (true) {
                            val event = awaitPointerEvent()
                            val activeChanges = event.changes.filter { it.pressed }
                            val count = activeChanges.size
                            if (count > maxPointers) maxPointers = count
                            gestureArbiter.onPointerCountChanged(count, gizmoActive = false)

                            if (count >= 2) {
                                val zoom = event.calculateZoom()
                                val pan = event.calculatePan()
                                if (abs(zoom - 1f) > 0.002f || hypot(pan.x, pan.y) > 1.5f) {
                                    runtime.dispatchCameraGesture(
                                        projectId = project.projectId,
                                        zoomDelta = (1f - zoom).toDouble() * 4.0,
                                        orbitDeltaX = (pan.x / viewportSize.width.coerceAtLeast(1)) * 2.2,
                                        orbitDeltaY = (pan.y / viewportSize.height.coerceAtLeast(1)) * 2.2
                                    )
                                }
                                activeChanges.forEach { it.consume() }
                            } else if (count == 1) {
                                val pos = activeChanges.first().position
                                movedDist = maxOf(movedDist, hypot(pos.x - downPos.x, pos.y - downPos.y))
                            }

                            if (count == 0) {
                                if (maxPointers == 1 && movedDist < 18f && gestureArbiter.canTriggerSingleTapSelection(isPlaying)) {
                                    val layout = StageViewportLayout(
                                        viewWidthPx = viewportSize.width.toFloat().coerceAtLeast(1f),
                                        viewHeightPx = viewportSize.height.toFloat().coerceAtLeast(1f),
                                        deviceDensity = density,
                                        outputWidthPx = outW,
                                        outputHeightPx = outH,
                                        renderScale = if (previewProfile == PreviewProfile.REFERENCE) 1.0f else 0.5f
                                    )
                                    val mapped = StageCoordinateMapper.mapViewTapToStage(downPos.x, downPos.y, layout)
                                    if (mapped.insideContentRect) {
                                        runtime.requestStageSelection(
                                            projectId = project.projectId,
                                            normalizedX = mapped.normalizedX,
                                            normalizedY = mapped.normalizedY,
                                            frameIndex = previewFrame
                                        )
                                        haptic.performHapticFeedback(HapticFeedbackType.TextHandleMove)
                                    }
                                }
                                gestureArbiter.reset()
                                break
                            }
                        }
                    }
                }
                .testTag("stage_gesture_overlay")
        )

        // Top Stage Floating Status Strip
        Row(
            modifier = Modifier
                .align(Alignment.TopCenter)
                .fillMaxWidth()
                .padding(horizontal = 12.dp, vertical = 8.dp),
            horizontalArrangement = Arrangement.SpaceBetween,
            verticalAlignment = Alignment.CenterVertically
        ) {
            Row(horizontalArrangement = Arrangement.spacedBy(6.dp), verticalAlignment = Alignment.CenterVertically) {
                AetherGlassActionPill(
                    label = if (previewProfile == PreviewProfile.REFERENCE) "CINEMA" else "PREVIEW",
                    icon = CraftIcon.EYE,
                    active = previewProfile == PreviewProfile.REFERENCE,
                    onClick = onToggleProfile,
                    modifier = Modifier.testTag("stage_quality_toggle")
                )
                AetherGlassActionPill(
                    label = if (linterWarningCount > 0) "Lint $linterWarningCount" else "Lint OK",
                    icon = if (linterWarningCount > 0) CraftIcon.WARNING else CraftIcon.SHIELD_OK,
                    onClick = onOpenContactSheet,
                    modifier = Modifier.testTag("stage_linter_pill")
                )
            }
            Row(horizontalArrangement = Arrangement.spacedBy(6.dp), verticalAlignment = Alignment.CenterVertically) {
                AetherGlassActionPill(
                    label = "9-Frame",
                    icon = CraftIcon.GALLERY,
                    onClick = onOpenContactSheet,
                    modifier = Modifier.testTag("stage_contact_sheet_btn")
                )
                AetherGlassActionPill(
                    label = "Inspect",
                    icon = CraftIcon.SLIDERS,
                    active = showInspector,
                    onClick = { showInspector = !showInspector },
                    modifier = Modifier.testTag("stage_inspector_toggle")
                )
                Box(
                    modifier = Modifier
                        .size(38.dp)
                        .clip(CircleShape)
                        .background(glass.glassSurface.copy(alpha = 0.88f))
                        .border(1.dp, glass.borderHighlight, CircleShape)
                        .clickable { showTelemetry = !showTelemetry }
                        .testTag("stage_telemetry_toggle"),
                    contentAlignment = Alignment.Center
                ) {
                    StudioIcon(
                        CraftIcon.CAMERA,
                        tint = if (showTelemetry) glass.accent else p.textPrimary,
                        size = 15.dp
                    )
                }
            }
        }

        // Compact Telemetry / Error Banner
        Column(
            modifier = Modifier
                .align(Alignment.TopCenter)
                .fillMaxWidth()
                .padding(top = 56.dp, start = 12.dp, end = 12.dp),
            verticalArrangement = Arrangement.spacedBy(6.dp)
        ) {
            if (showTelemetry) {
                AetherGlassCard(cornerRadius = 16.dp, elevated = false) {
                    Row(
                        modifier = Modifier.fillMaxWidth(),
                        horizontalArrangement = Arrangement.SpaceBetween,
                        verticalAlignment = Alignment.CenterVertically
                    ) {
                        Text(
                            text = "${telemetry.previewWidthPx}×${telemetry.previewHeightPx} -> ${telemetry.outputWidthPx}×${telemetry.outputHeightPx} • ${String.format(Locale.US, "%.1f", telemetry.lastFrameRenderMs)}ms",
                            color = p.textPrimary,
                            fontFamily = StudioMonoFamily,
                            fontSize = 10.sp
                        )
                        Text(
                            text = "Reset Cam",
                            color = glass.accent,
                            fontFamily = StudioSansFamily,
                            fontWeight = FontWeight.Bold,
                            fontSize = 10.5.sp,
                            modifier = Modifier
                                .clip(RoundedCornerShape(8.dp))
                                .clickable {
                                    runtime.dispatchCameraGesture(
                                        projectId = project.projectId,
                                        zoomDelta = 0.0,
                                        orbitDeltaX = 0.0,
                                        orbitDeltaY = 0.0,
                                        reset = true
                                    )
                                }
                                .padding(horizontal = 6.dp, vertical = 2.dp)
                                .testTag("stage_reset_camera_btn")
                        )
                    }
                }
            }
            if (runtimeError != null) {
                AetherGlassCard(cornerRadius = 16.dp, elevated = true) {
                    Row(
                        modifier = Modifier.fillMaxWidth(),
                        horizontalArrangement = Arrangement.SpaceBetween,
                        verticalAlignment = Alignment.CenterVertically
                    ) {
                        Column(modifier = Modifier.weight(1f)) {
                            Text(
                                text = "Runtime Error${runtimeError.lineNumber?.let { " (Line $it)" } ?: ""}",
                                color = glass.error,
                                fontWeight = FontWeight.Bold,
                                fontSize = 11.5.sp
                            )
                            Text(
                                text = runtimeError.rawMessage.take(140),
                                color = p.textSecondary,
                                fontFamily = StudioMonoFamily,
                                fontSize = 10.sp,
                                maxLines = 2,
                                overflow = TextOverflow.Ellipsis
                            )
                        }
                        Row(horizontalArrangement = Arrangement.spacedBy(4.dp)) {
                            AetherGlassActionPill(label = "Fix", icon = CraftIcon.WAND, onClick = onAutoFix)
                            AetherGlassActionPill(label = "×", onClick = onDismissError)
                        }
                    }
                }
            } else if (!blankFrameWarning.isNullOrBlank()) {
                AetherGlassCard(cornerRadius = 14.dp, elevated = false) {
                    Text(
                        text = blankFrameWarning,
                        color = glass.warning,
                        fontFamily = StudioSansFamily,
                        fontSize = 11.sp
                    )
                }
            }
        }

        // Bottom Floating Director Controls + Gizmo + Inspector
        Column(
            modifier = Modifier
                .align(Alignment.BottomCenter)
                .fillMaxWidth()
                .padding(start = 12.dp, end = 12.dp, bottom = 84.dp),
            verticalArrangement = Arrangement.spacedBy(8.dp)
        ) {
            if (showInspector) {
                AetherVisualInspectorCard(
                    projectId = project.projectId,
                    projectRevision = projectRevision,
                    baseLookdevValues = baseLookdevValues,
                    overridesJson = overridesJson,
                    canUndo = canUndo,
                    onPreviewOverride = onPreviewInspectorOverride,
                    onCommitOverride = onCommitInspectorOverride,
                    onResetAll = onResetInspectorOverrides,
                    onUndo = onUndo,
                    onClose = { showInspector = false }
                )
            }

            if (stageSelection != null && stageSelection.selected && !stageSelection.objectId.isNullOrBlank()) {
                AetherTapToGizmoCard(
                    projectId = project.projectId,
                    projectRevision = projectRevision,
                    selection = stageSelection,
                    runtime = runtime,
                    onCommitTransform = onCommitGizmoTransform,
                    onDismiss = { runtime.clearStageSelection() }
                )
            }

            if (isRendering) {
                AetherGlassCard(cornerRadius = 18.dp, elevated = true) {
                    Column(verticalArrangement = Arrangement.spacedBy(6.dp)) {
                        Row(
                            modifier = Modifier.fillMaxWidth(),
                            horizontalArrangement = Arrangement.SpaceBetween,
                            verticalAlignment = Alignment.CenterVertically
                        ) {
                            Text(
                                text = renderMessage.ifBlank { "Rendering $renderDone/$renderTotal" },
                                color = p.textPrimary,
                                fontFamily = StudioMonoFamily,
                                fontSize = 11.sp,
                                maxLines = 1,
                                overflow = TextOverflow.Ellipsis,
                                modifier = Modifier.weight(1f)
                            )
                            AetherGlassActionPill(
                                label = "Cancel",
                                icon = CraftIcon.STOP,
                                onClick = onCancelRender
                            )
                        }
                        LinearProgressIndicator(
                            progress = { if (renderTotal > 0) (renderDone.toFloat() / renderTotal).coerceIn(0f, 1f) else 0f },
                            modifier = Modifier
                                .fillMaxWidth()
                                .height(5.dp)
                                .clip(RoundedCornerShape(4.dp)),
                            color = glass.accent,
                            trackColor = p.surfaceTier2
                        )
                    }
                }
            }

            // Director Transport Scrubber Card
            AetherGlassCard(cornerRadius = 20.dp, elevated = true) {
                Row(
                    modifier = Modifier.fillMaxWidth(),
                    verticalAlignment = Alignment.CenterVertically,
                    horizontalArrangement = Arrangement.spacedBy(8.dp)
                ) {
                    Box(
                        modifier = Modifier
                            .size(44.dp)
                            .clip(CircleShape)
                            .background(glass.accent)
                            .clickable(onClick = onTogglePlay)
                            .testTag("stage_play_pause_btn"),
                        contentAlignment = Alignment.Center
                    ) {
                        StudioIcon(
                            icon = if (isPlaying) CraftIcon.PAUSE else CraftIcon.PLAY,
                            tint = glass.onAccent,
                            size = 18.dp
                        )
                    }

                    Column(modifier = Modifier.weight(1f)) {
                        Row(
                            modifier = Modifier.fillMaxWidth(),
                            horizontalArrangement = Arrangement.SpaceBetween
                        ) {
                            Text(
                                text = String.format(Locale.US, "F%04d / %04d", previewFrame, totalFrames - 1),
                                color = p.textPrimary,
                                fontFamily = StudioMonoFamily,
                                fontWeight = FontWeight.Bold,
                                fontSize = 11.sp
                            )
                            Text(
                                text = String.format(Locale.US, "%.2fs • %dfps", timeSec, fps),
                                color = p.textMuted,
                                fontFamily = StudioMonoFamily,
                                fontSize = 10.5.sp
                            )
                        }
                        Slider(
                            value = previewFrame.toFloat().coerceIn(0f, (totalFrames - 1).coerceAtLeast(1).toFloat()),
                            onValueChange = { onSeekFrame(it.toInt().coerceIn(0, (totalFrames - 1).coerceAtLeast(0))) },
                            valueRange = 0f..(totalFrames - 1).coerceAtLeast(1).toFloat(),
                            colors = SliderDefaults.colors(
                                thumbColor = glass.accent,
                                activeTrackColor = glass.accent,
                                inactiveTrackColor = p.surfaceTier2
                            ),
                            modifier = Modifier
                                .fillMaxWidth()
                                .height(26.dp)
                                .testTag("stage_frame_scrubber")
                        )
                    }

                    AetherGlassActionPill(
                        label = "Export",
                        icon = CraftIcon.EXPORT,
                        active = true,
                        onClick = onOpenQuickExportSheet,
                        modifier = Modifier.testTag("stage_export_btn")
                    )
                }
            }
        }
    }
}

/**
 * Floating Tap-to-Gizmo Transform Editor (Phase 5, Section 3.3).
 */
@Composable
private fun AetherTapToGizmoCard(
    projectId: String,
    projectRevision: Int,
    selection: Phase5BridgeEventV12.StageSelectResult,
    runtime: WebCanvasRuntime,
    onCommitTransform: (objectId: String, mode: String, delta: Vec3V12, finalVal: Vec3V12) -> Unit,
    onDismiss: () -> Unit
) {
    val p = LocalStudioPalette.current
    val glass = LocalLiquidGlassTokens.current
    val objectId = selection.objectId ?: return

    var mode by remember(objectId) { mutableStateOf("MOVE") }
    var axis by remember(objectId) { mutableStateOf("X") }
    var deltaVal by remember(objectId, mode, axis) { mutableDoubleStateOf(0.0) }
    var dragRequestId by remember(objectId) { mutableStateOf<String?>(null) }

    fun currentDeltaVec(value: Double): Vec3V12 = when (axis) {
        "X" -> Vec3V12(x = value)
        "Y" -> Vec3V12(y = value)
        "Z" -> Vec3V12(z = value)
        else -> Vec3V12(x = value, y = value)
    }

    fun computeTransforms(delta: Vec3V12): Triple<Vec3V12, Vec3V12, Vec3V12> {
        val pos = if (mode == "MOVE") Vec3V12(selection.position.x + delta.x, selection.position.y + delta.y, selection.position.z + delta.z) else selection.position
        val rot = if (mode == "ROTATE") Vec3V12(selection.rotation.x + delta.x, selection.rotation.y + delta.y, selection.rotation.z + delta.z) else selection.rotation
        val scl = if (mode == "SCALE") Vec3V12(
            (selection.scale.x + delta.x).coerceAtLeast(0.05),
            (selection.scale.y + delta.y).coerceAtLeast(0.05),
            (selection.scale.z + delta.z).coerceAtLeast(0.05)
        ) else selection.scale
        return Triple(pos, rot, scl)
    }

    fun ensureStarted(): String {
        val existing = dragRequestId
        if (existing != null) return existing
        val id = "gz_${UUID.randomUUID().toString().replace("-", "").take(10)}"
        dragRequestId = id
        runtime.dispatchGizmoInteraction(
            Phase5BridgeEventV12.GizmoInteractionStarted(
                projectId = projectId,
                requestId = id,
                baseRevision = projectRevision,
                objectId = objectId,
                axis = axis,
                mode = mode
            )
        )
        return id
    }

    AetherGlassCard(
        modifier = Modifier
            .fillMaxWidth()
            .testTag("stage_gizmo_card"),
        cornerRadius = 18.dp,
        elevated = true
    ) {
        Column(verticalArrangement = Arrangement.spacedBy(8.dp)) {
            Row(
                modifier = Modifier.fillMaxWidth(),
                horizontalArrangement = Arrangement.SpaceBetween,
                verticalAlignment = Alignment.CenterVertically
            ) {
                Column(modifier = Modifier.weight(1f)) {
                    Text(
                        text = objectId,
                        color = p.textPrimary,
                        fontFamily = StudioSansFamily,
                        fontWeight = FontWeight.Bold,
                        fontSize = 12.5.sp,
                        maxLines = 1,
                        overflow = TextOverflow.Ellipsis
                    )
                    Text(
                        text = "${selection.objectType ?: "OBJECT"} • Tap-to-Gizmo",
                        color = glass.accent,
                        fontFamily = StudioMonoFamily,
                        fontSize = 9.5.sp
                    )
                }
                Row(horizontalArrangement = Arrangement.spacedBy(6.dp)) {
                    if (dragRequestId != null) {
                        AetherGlassActionPill(
                            label = "Cancel",
                            icon = CraftIcon.UNDO,
                            onClick = {
                                val req = dragRequestId ?: "gz_cancel"
                                runtime.dispatchGizmoInteraction(
                                    Phase5BridgeEventV12.GizmoInteractionCancelled(
                                        projectId = projectId,
                                        requestId = req,
                                        baseRevision = projectRevision,
                                        objectId = objectId
                                    )
                                )
                                dragRequestId = null
                                deltaVal = 0.0
                            },
                            modifier = Modifier.testTag("gizmo_cancel_btn")
                        )
                    }
                    Box(
                        modifier = Modifier
                            .minimumInteractiveComponentSize()
                            .clip(CircleShape)
                            .clickable(onClick = onDismiss)
                            .testTag("gizmo_dismiss_btn"),
                        contentAlignment = Alignment.Center
                    ) {
                        StudioIcon(CraftIcon.CLOSE, tint = p.textSecondary, size = 15.dp)
                    }
                }
            }

            Row(
                modifier = Modifier.fillMaxWidth(),
                horizontalArrangement = Arrangement.SpaceBetween,
                verticalAlignment = Alignment.CenterVertically
            ) {
                Row(horizontalArrangement = Arrangement.spacedBy(4.dp)) {
                    listOf("MOVE", "ROTATE", "SCALE").forEach { m ->
                        val active = mode == m
                        Text(
                            text = m,
                            color = if (active) glass.onAccent else p.textSecondary,
                            fontFamily = StudioMonoFamily,
                            fontWeight = FontWeight.Bold,
                            fontSize = 10.sp,
                            modifier = Modifier
                                .clip(RoundedCornerShape(10.dp))
                                .background(if (active) glass.accent else p.surfaceTier2)
                                .clickable { mode = m; deltaVal = 0.0 }
                                .padding(horizontal = 9.dp, vertical = 5.dp)
                                .testTag("gizmo_mode_$m")
                        )
                    }
                }
                Row(horizontalArrangement = Arrangement.spacedBy(4.dp)) {
                    val axes = if (selection.objectType == "MESH" || selection.objectType == "MESH_3D") listOf("X", "Y", "Z") else listOf("X", "Y")
                    axes.forEach { ax ->
                        val active = axis == ax
                        val axColor = when (ax) {
                            "X" -> Color(0xFFEF4444)
                            "Y" -> Color(0xFF22C55E)
                            else -> Color(0xFF3B82F6)
                        }
                        Text(
                            text = ax,
                            color = if (active) Color.White else axColor,
                            fontFamily = StudioMonoFamily,
                            fontWeight = FontWeight.Bold,
                            fontSize = 10.sp,
                            modifier = Modifier
                                .clip(RoundedCornerShape(8.dp))
                                .background(if (active) axColor else p.surfaceTier2)
                                .clickable { axis = ax; deltaVal = 0.0 }
                                .padding(horizontal = 9.dp, vertical = 5.dp)
                                .testTag("gizmo_axis_$ax")
                        )
                    }
                }
            }

            val range = when (mode) {
                "ROTATE" -> -3.14f..3.14f
                "SCALE" -> -0.75f..1.5f
                else -> -4.0f..4.0f
            }
            Row(
                modifier = Modifier.fillMaxWidth(),
                verticalAlignment = Alignment.CenterVertically,
                horizontalArrangement = Arrangement.spacedBy(8.dp)
            ) {
                Slider(
                    value = deltaVal.toFloat().coerceIn(range.start, range.endInclusive),
                    onValueChange = { v ->
                        deltaVal = v.toDouble()
                        val req = ensureStarted()
                        val (pos, rot, scl) = computeTransforms(currentDeltaVec(deltaVal))
                        runtime.dispatchGizmoInteraction(
                            Phase5BridgeEventV12.GizmoInteractionUpdated(
                                projectId = projectId,
                                requestId = req,
                                baseRevision = projectRevision,
                                objectId = objectId,
                                position = pos,
                                rotation = rot,
                                scale = scl
                            )
                        )
                    },
                    onValueChangeFinished = {
                        val req = ensureStarted()
                        val delta = currentDeltaVec(deltaVal)
                        val (pos, rot, scl) = computeTransforms(delta)
                        runtime.dispatchGizmoInteraction(
                            Phase5BridgeEventV12.GizmoInteractionCommitted(
                                projectId = projectId,
                                requestId = req,
                                baseRevision = projectRevision,
                                objectId = objectId,
                                newRevision = projectRevision + 1,
                                position = pos,
                                rotation = rot,
                                scale = scl
                            )
                        )
                        val finalVec = when (mode) {
                            "ROTATE" -> rot
                            "SCALE" -> scl
                            else -> pos
                        }
                        onCommitTransform(objectId, mode, delta, finalVec)
                        dragRequestId = null
                        deltaVal = 0.0
                    },
                    valueRange = range,
                    colors = SliderDefaults.colors(
                        thumbColor = glass.accent,
                        activeTrackColor = glass.accent,
                        inactiveTrackColor = p.surfaceTier2
                    ),
                    modifier = Modifier
                        .weight(1f)
                        .height(28.dp)
                        .testTag("gizmo_delta_slider")
                )
                Text(
                    text = String.format(Locale.US, "%+.2f", deltaVal),
                    color = p.textPrimary,
                    fontFamily = StudioMonoFamily,
                    fontSize = 10.5.sp
                )
            }
        }
    }
}
