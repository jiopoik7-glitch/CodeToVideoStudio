package app.codetovideo.studio.ui

import androidx.compose.foundation.background
import androidx.compose.foundation.border
import androidx.compose.foundation.clickable
import androidx.compose.foundation.gestures.awaitEachGesture
import androidx.compose.foundation.gestures.awaitFirstDown
import androidx.compose.foundation.gestures.calculatePan
import androidx.compose.foundation.gestures.calculateZoom
import androidx.compose.foundation.horizontalScroll
import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Box
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.Row
import androidx.compose.foundation.layout.fillMaxSize
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.height
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.layout.size
import androidx.compose.foundation.rememberScrollState
import androidx.compose.foundation.shape.CircleShape
import androidx.compose.foundation.shape.RoundedCornerShape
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
import app.codetovideo.studio.render.StageCoordinateMapper
import app.codetovideo.studio.render.StageGestureArbiter
import app.codetovideo.studio.render.StageViewportLayout
import app.codetovideo.studio.render.Vec3V12
import app.codetovideo.studio.render.VisualInspectorEngineV12
import app.codetovideo.studio.render.WebCanvasRuntime
import app.codetovideo.studio.ui.theme.AetherGlassActionPill
import app.codetovideo.studio.ui.theme.AetherGlassCard
import app.codetovideo.studio.ui.theme.LocalLiquidGlassTokens
import app.codetovideo.studio.ui.theme.LocalStudioPalette
import app.codetovideo.studio.ui.theme.StudioGlassCard
import app.codetovideo.studio.ui.theme.StudioMonoFamily
import app.codetovideo.studio.ui.theme.StudioSansFamily
import org.json.JSONObject
import java.util.Locale
import java.util.UUID
import kotlin.math.abs
import kotlin.math.hypot

/**
 * Transparent gesture layer over the Live Preview Card in Render tab.
 * - Two-finger pinch/pan -> 3D camera zoom & orbit
 * - Single tap while paused -> object hit-test & Transform Gizmo selection
 */
@Composable
fun StagePreviewTapLayerV125(
    project: StudioProject,
    previewFrame: Int,
    isPlaying: Boolean,
    previewProfile: PreviewProfile,
    runtime: WebCanvasRuntime,
    modifier: Modifier = Modifier
) {
    val density = LocalDensity.current.density
    val haptic = LocalHapticFeedback.current
    var viewportSize by remember { mutableStateOf(IntSize.Zero) }
    val gestureArbiter = remember { StageGestureArbiter() }
    val (outW, outH) = remember(project.renderSettings) { project.renderSettings.dimensions() }

    Box(
        modifier = modifier
            .fillMaxSize()
            .onSizeChanged { viewportSize = it }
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
            .testTag("render_preview_gesture_layer")
    )
}

/**
 * Collapsible Visual Inspector ("Atur Visual") in natural Bahasa Indonesia (Section 8.1):
 * Backed directly by `VisualInspectorEngineV12` and `overrides.json` without exposing
 * internal file names or revision numbers.
 */
@Composable
fun AturVisualSheetV125(
    baseLookdevValues: Map<String, Double>,
    overridesJson: JSONObject,
    canUndo: Boolean,
    onPreviewOverride: (parameterKey: String, value: Any?) -> Unit,
    onCommitOverride: (parameterKey: String, value: Any?) -> Unit,
    onResetAll: () -> Unit,
    onUndo: () -> Unit,
    onClose: () -> Unit,
    modifier: Modifier = Modifier
) {
    val p = LocalStudioPalette.current
    val glass = LocalLiquidGlassTokens.current
    val resolvedParams = remember(baseLookdevValues, overridesJson.toString()) {
        VisualInspectorEngineV12.resolveParameters(baseLookdevValues, overridesJson)
    }
    val lookdevObj = remember(overridesJson.toString()) {
        overridesJson.optJSONObject("lookdev") ?: JSONObject()
    }
    val activePalette = lookdevObj.optString("palette", "aether_obsidian")
    val hasAnyOverride = remember(resolvedParams, lookdevObj.toString()) {
        resolvedParams.any { it.isOverridden } || lookdevObj.has("palette")
    }

    StudioGlassCard(
        modifier = modifier
            .clip(RoundedCornerShape(22.dp))
            .background(p.modalSurface)
            .testTag("atur_visual_sheet"),
        title = "Atur Visual",
        subtitle = "Sesuaikan tampilan warna, bokeh, kecerahan, dan kilau secara real-time.",
        elevated = true,
        trailing = {
            Row(horizontalArrangement = Arrangement.spacedBy(6.dp), verticalAlignment = Alignment.CenterVertically) {
                if (canUndo) {
                    AetherGlassActionPill(label = "Undo", icon = CraftIcon.UNDO, onClick = onUndo)
                }
                if (hasAnyOverride) {
                    AetherGlassActionPill(label = "Reset", icon = CraftIcon.REFRESH, onClick = onResetAll)
                }
                Box(
                    modifier = Modifier
                        .minimumInteractiveComponentSize()
                        .clip(CircleShape)
                        .clickable(onClick = onClose)
                        .testTag("atur_visual_close_btn"),
                    contentAlignment = Alignment.Center
                ) {
                    StudioIcon(CraftIcon.CLOSE, tint = p.textSecondary, size = 16.dp)
                }
            }
        }
    ) {
        // Tema Warna (Palette presets)
        Text(
            text = "Tema Warna",
            color = p.textSecondary,
            fontFamily = StudioSansFamily,
            fontWeight = FontWeight.SemiBold,
            fontSize = 11.5.sp
        )
        Row(
            modifier = Modifier
                .fillMaxWidth()
                .horizontalScroll(rememberScrollState()),
            horizontalArrangement = Arrangement.spacedBy(6.dp)
        ) {
            VisualInspectorEngineV12.PALETTE_PRESETS.forEach { preset ->
                val selected = preset == activePalette
                val friendlyName = friendlyPaletteLabelId(preset)
                val swatch = friendlyPaletteSwatch(preset)
                Row(
                    modifier = Modifier
                        .clip(RoundedCornerShape(12.dp))
                        .background(if (selected) glass.accent.copy(alpha = 0.22f) else p.surfaceTier2)
                        .border(1.dp, if (selected) glass.accent else p.hairlineBorder, RoundedCornerShape(12.dp))
                        .clickable {
                            onPreviewOverride("palette", preset)
                            onCommitOverride("palette", preset)
                        }
                        .padding(horizontal = 10.dp, vertical = 7.dp)
                        .testTag("atur_visual_palette_$preset"),
                    verticalAlignment = Alignment.CenterVertically,
                    horizontalArrangement = Arrangement.spacedBy(6.dp)
                ) {
                    Box(
                        modifier = Modifier
                            .size(11.dp)
                            .clip(CircleShape)
                            .background(swatch)
                            .border(1.dp, Color.White.copy(alpha = 0.4f), CircleShape)
                    )
                    Text(
                        text = friendlyName,
                        color = if (selected) p.textPrimary else p.textSecondary,
                        fontFamily = StudioSansFamily,
                        fontWeight = if (selected) FontWeight.Bold else FontWeight.Medium,
                        fontSize = 11.sp
                    )
                }
            }
        }

        // Visual Sliders (mapped to friendly Indonesian labels)
        resolvedParams.forEach { param ->
            var sliderVal by remember(param.spec.key, param.effectiveValue) {
                mutableDoubleStateOf(param.effectiveValue)
            }
            Column(verticalArrangement = Arrangement.spacedBy(2.dp)) {
                Row(
                    modifier = Modifier.fillMaxWidth(),
                    horizontalArrangement = Arrangement.SpaceBetween,
                    verticalAlignment = Alignment.CenterVertically
                ) {
                    Text(
                        text = friendlyLookdevLabelId(param.spec.key, param.spec.label),
                        color = p.textPrimary,
                        fontFamily = StudioSansFamily,
                        fontWeight = FontWeight.Medium,
                        fontSize = 12.sp
                    )
                    Row(horizontalArrangement = Arrangement.spacedBy(8.dp), verticalAlignment = Alignment.CenterVertically) {
                        Text(
                            text = String.format(Locale.US, "%.2f", sliderVal),
                            color = glass.accent,
                            fontFamily = StudioMonoFamily,
                            fontWeight = FontWeight.SemiBold,
                            fontSize = 11.sp
                        )
                        if (param.isOverridden) {
                            Text(
                                text = "Reset",
                                color = p.textMuted,
                                fontFamily = StudioSansFamily,
                                fontSize = 10.5.sp,
                                modifier = Modifier
                                    .clip(RoundedCornerShape(6.dp))
                                    .clickable { onCommitOverride(param.spec.key, null) }
                                    .padding(horizontal = 4.dp, vertical = 2.dp)
                            )
                        }
                    }
                }
                Slider(
                    value = sliderVal.toFloat().coerceIn(param.spec.min.toFloat(), param.spec.max.toFloat()),
                    onValueChange = { next ->
                        sliderVal = next.toDouble()
                        onPreviewOverride(param.spec.key, sliderVal)
                    },
                    onValueChangeFinished = {
                        onCommitOverride(param.spec.key, sliderVal)
                    },
                    valueRange = param.spec.min.toFloat()..param.spec.max.toFloat(),
                    colors = SliderDefaults.colors(
                        thumbColor = glass.accent,
                        activeTrackColor = glass.accent,
                        inactiveTrackColor = p.surfaceTier2
                    ),
                    modifier = Modifier
                        .fillMaxWidth()
                        .height(30.dp)
                        .testTag("atur_visual_slider_${param.spec.key}")
                )
            }
        }
    }
}

/**
 * Floating Transform Gizmo shown ONLY when preview is paused and an object is selected
 * (3D Object, 2.5D Layer, or Text Layer). Labels strictly in Bahasa Indonesia:
 * Geser, Putar, Skala, Reset Posisi.
 */
@Composable
fun TransformGizmoCardV125(
    projectId: String,
    projectRevision: Int,
    selection: Phase5BridgeEventV12.StageSelectResult,
    runtime: WebCanvasRuntime,
    onCommitTransform: (objectId: String, mode: String, delta: Vec3V12, finalVal: Vec3V12) -> Unit,
    onResetPosition: (objectId: String) -> Unit,
    onDismiss: () -> Unit,
    modifier: Modifier = Modifier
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
        modifier = modifier
            .fillMaxWidth()
            .testTag("render_transform_gizmo_card"),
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
                    val typeLabel = when (selection.objectType) {
                        "MESH", "MESH_3D" -> "Objek 3D"
                        "LAYER_25D" -> "Lapisan 2.5D"
                        "TEXT" -> "Lapisan Teks"
                        else -> "Objek Panggung"
                    }
                    Text(
                        text = "$typeLabel • Transform Gizmo",
                        color = glass.accent,
                        fontFamily = StudioSansFamily,
                        fontSize = 10.5.sp
                    )
                }
                Row(horizontalArrangement = Arrangement.spacedBy(6.dp), verticalAlignment = Alignment.CenterVertically) {
                    AetherGlassActionPill(
                        label = "Reset Posisi",
                        icon = CraftIcon.REFRESH,
                        onClick = {
                            deltaVal = 0.0
                            dragRequestId = null
                            onResetPosition(objectId)
                        },
                        modifier = Modifier.testTag("gizmo_reset_position_btn")
                    )
                    Box(
                        modifier = Modifier
                            .minimumInteractiveComponentSize()
                            .clip(CircleShape)
                            .clickable(onClick = onDismiss)
                            .testTag("gizmo_close_btn"),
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
                    listOf("MOVE" to "Geser", "ROTATE" to "Putar", "SCALE" to "Skala").forEach { (m, label) ->
                        val active = mode == m
                        Text(
                            text = label,
                            color = if (active) glass.onAccent else p.textSecondary,
                            fontFamily = StudioSansFamily,
                            fontWeight = FontWeight.Bold,
                            fontSize = 10.5.sp,
                            modifier = Modifier
                                .clip(RoundedCornerShape(10.dp))
                                .background(if (active) glass.accent else p.surfaceTier2)
                                .clickable { mode = m; deltaVal = 0.0 }
                                .padding(horizontal = 10.dp, vertical = 6.dp)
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
                            fontSize = 10.5.sp,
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

private fun friendlyLookdevLabelId(key: String, fallback: String): String = when (key.lowercase(Locale.US)) {
    "exposure", "brightness" -> "Kecerahan"
    "bloom", "bloomstrength", "bloom_strength" -> "Kilau Cahaya"
    "bokeh", "dof", "bokehstrength", "dof_bokeh", "blur" -> "Blur Latar (Bokeh)"
    "fog", "fogdensity", "fog_density" -> "Kabut Atmosfer"
    "vignette" -> "Vignette"
    "contrast" -> "Kontras"
    "saturation" -> "Saturasi Warna"
    else -> fallback
}

private fun friendlyPaletteLabelId(preset: String): String = when (preset) {
    "aether_obsidian" -> "Obsidian"
    "warm_editorial" -> "Hangat Editorial"
    "botanical_emerald" -> "Botanical"
    "cinema_teal_gold" -> "Teal & Emas"
    "ivory_minimal" -> "Minimalis Cerah"
    "noir_crimson" -> "Noir Sinema"
    else -> preset.replace('_', ' ').replaceFirstChar { it.uppercase() }
}

private fun friendlyPaletteSwatch(preset: String): Color = when (preset) {
    "aether_obsidian" -> Color(0xFF38BDF8)
    "warm_editorial" -> Color(0xFFF59E0B)
    "botanical_emerald" -> Color(0xFF10B981)
    "cinema_teal_gold" -> Color(0xFF06B6D4)
    "ivory_minimal" -> Color(0xFFE2E8F0)
    "noir_crimson" -> Color(0xFFF43F5E)
    else -> Color(0xFF60A5FA)
}
