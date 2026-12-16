package app.codetovideo.studio.ui

import android.graphics.Bitmap
import android.graphics.BitmapFactory
import android.net.Uri
import android.widget.Toast
import androidx.compose.foundation.Image
import androidx.compose.foundation.background
import androidx.compose.foundation.border
import androidx.compose.foundation.clickable
import androidx.compose.foundation.horizontalScroll
import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Box
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.Row
import androidx.compose.foundation.layout.aspectRatio
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.height
import androidx.compose.foundation.layout.heightIn
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.layout.size
import androidx.compose.foundation.rememberScrollState
import androidx.compose.foundation.shape.CircleShape
import androidx.compose.foundation.shape.RoundedCornerShape
import androidx.compose.foundation.verticalScroll
import androidx.compose.material3.AlertDialog
import androidx.compose.material3.LinearProgressIndicator
import androidx.compose.material3.Slider
import androidx.compose.material3.SliderDefaults
import androidx.compose.material3.Switch
import androidx.compose.material3.Text
import androidx.compose.material3.TextButton
import androidx.compose.material3.minimumInteractiveComponentSize
import androidx.compose.runtime.Composable
import androidx.compose.runtime.DisposableEffect
import androidx.compose.runtime.getValue
import androidx.compose.runtime.mutableDoubleStateOf
import androidx.compose.runtime.mutableIntStateOf
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.remember
import androidx.compose.runtime.rememberCoroutineScope
import androidx.compose.runtime.setValue
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.draw.clip
import androidx.compose.ui.graphics.Color
import androidx.compose.ui.graphics.asImageBitmap
import androidx.compose.ui.layout.ContentScale
import androidx.compose.ui.platform.testTag
import androidx.compose.ui.text.font.FontWeight
import androidx.compose.ui.unit.dp
import androidx.compose.ui.unit.sp
import app.codetovideo.studio.MainActivity
import app.codetovideo.studio.core.StudioProject
import app.codetovideo.studio.render.ContactSheetCellInput
import app.codetovideo.studio.render.ContactSheetConfigV12
import app.codetovideo.studio.render.ContactSheetGeneratorV12
import app.codetovideo.studio.render.ContactSheetLinterWarningV12
import app.codetovideo.studio.render.ContactSheetResultV12
import app.codetovideo.studio.render.InspectorResolvedParamV12
import app.codetovideo.studio.render.PreviewProfile
import app.codetovideo.studio.render.VisualInspectorEngineV12
import app.codetovideo.studio.render.WebCanvasRuntime
import app.codetovideo.studio.ui.theme.AetherGlassActionPill
import app.codetovideo.studio.ui.theme.AetherGlassCard
import app.codetovideo.studio.ui.theme.LocalLiquidGlassTokens
import app.codetovideo.studio.ui.theme.LocalStudioPalette
import app.codetovideo.studio.ui.theme.StudioMonoFamily
import app.codetovideo.studio.ui.theme.StudioSansFamily
import kotlinx.coroutines.CancellationException
import kotlinx.coroutines.Dispatchers
import kotlinx.coroutines.Job
import kotlinx.coroutines.launch
import kotlinx.coroutines.withContext
import org.json.JSONObject
import java.io.File
import java.util.Locale
import java.util.concurrent.TimeUnit

/**
 * Floating Liquid Glass Bidirectional Visual Inspector Card (Phase 5, Section 9).
 */
@Composable
fun AetherVisualInspectorCard(
    projectId: String,
    projectRevision: Int,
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

    AetherGlassCard(
        modifier = modifier
            .fillMaxWidth()
            .testTag("visual_inspector_card"),
        cornerRadius = 22.dp,
        elevated = true
    ) {
        Column(
            modifier = Modifier.fillMaxWidth(),
            verticalArrangement = Arrangement.spacedBy(10.dp)
        ) {
            Row(
                modifier = Modifier.fillMaxWidth(),
                verticalAlignment = Alignment.CenterVertically,
                horizontalArrangement = Arrangement.SpaceBetween
            ) {
                Row(
                    verticalAlignment = Alignment.CenterVertically,
                    horizontalArrangement = Arrangement.spacedBy(8.dp)
                ) {
                    StudioIcon(CraftIcon.SLIDERS, tint = glass.accent, size = 16.dp)
                    Column {
                        Text(
                            text = "Visual Inspector",
                            color = p.textPrimary,
                            fontFamily = StudioSansFamily,
                            fontWeight = FontWeight.Bold,
                            fontSize = 13.5.sp
                        )
                        Text(
                            text = "Rev #$projectRevision • overrides.json (non-destructive)",
                            color = p.textMuted,
                            fontFamily = StudioMonoFamily,
                            fontSize = 9.5.sp
                        )
                    }
                }
                Row(horizontalArrangement = Arrangement.spacedBy(6.dp), verticalAlignment = Alignment.CenterVertically) {
                    if (canUndo) {
                        AetherGlassActionPill(
                            label = "Undo",
                            icon = CraftIcon.UNDO,
                            onClick = onUndo,
                            modifier = Modifier.testTag("inspector_undo_btn")
                        )
                    }
                    if (hasAnyOverride) {
                        AetherGlassActionPill(
                            label = "Reset",
                            icon = CraftIcon.REFRESH,
                            onClick = onResetAll,
                            modifier = Modifier.testTag("inspector_reset_all_btn")
                        )
                    }
                    Box(
                        modifier = Modifier
                            .minimumInteractiveComponentSize()
                            .clip(CircleShape)
                            .clickable(onClick = onClose)
                            .testTag("inspector_close_btn"),
                        contentAlignment = Alignment.Center
                    ) {
                        StudioIcon(CraftIcon.CLOSE, tint = p.textSecondary, size = 16.dp)
                    }
                }
            }

            // Palette preset swatches
            Column(verticalArrangement = Arrangement.spacedBy(6.dp)) {
                Row(
                    modifier = Modifier.fillMaxWidth(),
                    horizontalArrangement = Arrangement.SpaceBetween,
                    verticalAlignment = Alignment.CenterVertically
                ) {
                    Text(
                        text = "Color Palette",
                        color = p.textSecondary,
                        fontFamily = StudioSansFamily,
                        fontWeight = FontWeight.SemiBold,
                        fontSize = 11.5.sp
                    )
                    InspectorSourceChip(
                        isOverridden = lookdevObj.has("palette"),
                        onReset = if (lookdevObj.has("palette")) {
                            { onCommitOverride("palette", null) }
                        } else null
                    )
                }
                Row(
                    modifier = Modifier
                        .fillMaxWidth()
                        .horizontalScroll(rememberScrollState()),
                    horizontalArrangement = Arrangement.spacedBy(8.dp)
                ) {
                    VisualInspectorEngineV12.PALETTE_PRESETS.forEach { preset ->
                        val selected = preset == activePalette
                        val swatchColor = paletteSwatchColor(preset)
                        val chipBg = if (selected) glass.accent.copy(alpha = 0.22f) else p.surfaceTier2.copy(alpha = 0.65f)
                        val chipBorder = if (selected) glass.accent else glass.borderSubtle
                        Row(
                            modifier = Modifier
                                .clip(RoundedCornerShape(14.dp))
                                .background(chipBg)
                                .border(width = if (selected) 1.25.dp else 1.dp, color = chipBorder, shape = RoundedCornerShape(14.dp))
                                .clickable {
                                    onPreviewOverride("palette", preset)
                                    onCommitOverride("palette", preset)
                                }
                                .padding(horizontal = 10.dp, vertical = 7.dp)
                                .testTag("inspector_palette_$preset"),
                            verticalAlignment = Alignment.CenterVertically,
                            horizontalArrangement = Arrangement.spacedBy(6.dp)
                        ) {
                            Box(
                                modifier = Modifier
                                    .size(12.dp)
                                    .clip(CircleShape)
                                    .background(swatchColor)
                                    .border(1.dp, Color.White.copy(alpha = 0.45f), CircleShape)
                            )
                            Text(
                                text = preset.replace('_', ' '),
                                color = if (selected) p.textPrimary else p.textSecondary,
                                fontFamily = StudioSansFamily,
                                fontWeight = if (selected) FontWeight.Bold else FontWeight.Medium,
                                fontSize = 10.5.sp
                            )
                        }
                    }
                }
            }

            // Sliders in bounded scrollable column so card never clips on compact screens
            Column(
                modifier = Modifier
                    .fillMaxWidth()
                    .heightIn(max = 260.dp)
                    .verticalScroll(rememberScrollState()),
                verticalArrangement = Arrangement.spacedBy(10.dp)
            ) {
                resolvedParams.forEach { param ->
                    InspectorSliderRow(
                        param = param,
                        onLiveDrag = { nextVal -> onPreviewOverride(param.spec.key, nextVal) },
                        onCommit = { finalVal -> onCommitOverride(param.spec.key, finalVal) },
                        onReset = { onCommitOverride(param.spec.key, null) }
                    )
                }
            }
        }
    }
}

@Composable
private fun InspectorSliderRow(
    param: InspectorResolvedParamV12,
    onLiveDrag: (Double) -> Unit,
    onCommit: (Double) -> Unit,
    onReset: () -> Unit
) {
    val p = LocalStudioPalette.current
    val glass = LocalLiquidGlassTokens.current
    var draftValue by remember(param.spec.key, param.effectiveValue) {
        mutableDoubleStateOf(param.effectiveValue)
    }
    var lastDispatchMs by remember { mutableStateOf(0L) }

    Column(verticalArrangement = Arrangement.spacedBy(2.dp)) {
        Row(
            modifier = Modifier.fillMaxWidth(),
            verticalAlignment = Alignment.CenterVertically,
            horizontalArrangement = Arrangement.SpaceBetween
        ) {
            Row(
                verticalAlignment = Alignment.CenterVertically,
                horizontalArrangement = Arrangement.spacedBy(6.dp)
            ) {
                Text(
                    text = param.spec.label,
                    color = p.textPrimary,
                    fontFamily = StudioSansFamily,
                    fontWeight = FontWeight.SemiBold,
                    fontSize = 11.5.sp
                )
                InspectorSourceChip(
                    isOverridden = param.isOverridden,
                    onReset = if (param.isOverridden) onReset else null
                )
            }
            val formatted = when (param.spec.unit) {
                "f/" -> String.format(Locale.US, "f/%.1f", draftValue)
                "EV" -> String.format(Locale.US, "%+.2f EV", draftValue)
                "dB" -> String.format(Locale.US, "%.1f dB", draftValue)
                else -> String.format(Locale.US, "%.0f %s", draftValue, param.spec.unit)
            }
            Text(
                text = formatted,
                color = if (param.isOverridden) glass.accent else p.textSecondary,
                fontFamily = StudioMonoFamily,
                fontWeight = FontWeight.Bold,
                fontSize = 11.sp
            )
        }
        Slider(
            value = draftValue.toFloat(),
            onValueChange = { raw ->
                val snapped = param.spec.clampAndSnap(raw.toDouble())
                draftValue = snapped
                val now = System.currentTimeMillis()
                if (now - lastDispatchMs >= 40L) {
                    lastDispatchMs = now
                    onLiveDrag(snapped)
                }
            },
            onValueChangeFinished = {
                val snapped = param.spec.clampAndSnap(draftValue)
                draftValue = snapped
                onCommit(snapped)
            },
            valueRange = param.spec.min.toFloat()..param.spec.max.toFloat(),
            colors = SliderDefaults.colors(
                thumbColor = if (param.isOverridden) glass.accent else p.accent,
                activeTrackColor = if (param.isOverridden) glass.accent else p.accent,
                inactiveTrackColor = p.surfaceTier2
            ),
            modifier = Modifier
                .fillMaxWidth()
                .height(28.dp)
                .testTag("inspector_slider_${param.spec.key}")
        )
    }
}

@Composable
private fun InspectorSourceChip(
    isOverridden: Boolean,
    onReset: (() -> Unit)?
) {
    val p = LocalStudioPalette.current
    val glass = LocalLiquidGlassTokens.current
    val chipBg = if (isOverridden) glass.accent.copy(alpha = 0.18f) else p.surfaceTier2.copy(alpha = 0.7f)
    val chipBorder = if (isOverridden) glass.accent.copy(alpha = 0.55f) else p.hairlineBorder
    val clickMod = if (onReset != null) Modifier.clickable(onClick = onReset) else Modifier
    Row(
        modifier = Modifier
            .clip(RoundedCornerShape(8.dp))
            .background(chipBg)
            .border(1.dp, chipBorder, RoundedCornerShape(8.dp))
            .then(clickMod)
            .padding(horizontal = 6.dp, vertical = 2.dp),
        verticalAlignment = Alignment.CenterVertically,
        horizontalArrangement = Arrangement.spacedBy(4.dp)
    ) {
        Text(
            text = if (isOverridden) "OVERRIDE ×" else "BASE",
            color = if (isOverridden) glass.accent else p.textMuted,
            fontFamily = StudioMonoFamily,
            fontWeight = FontWeight.Bold,
            fontSize = 8.5.sp
        )
    }
}

private fun paletteSwatchColor(preset: String): Color = when (preset) {
    "aether_obsidian" -> Color(0xFF1E293B)
    "golden_hour" -> Color(0xFFD97706)
    "teal_amber" -> Color(0xFF0F766E)
    "studio_ivory" -> Color(0xFFE5E0D8)
    "noir_silver" -> Color(0xFF94A3B8)
    else -> Color(0xFF64748B)
}

/**
 * One-Tap 9-Frame Contact Sheet Pre-Render Audit Modal (Phase 5, Section 6).
 */
@Composable
fun AetherContactSheetModal(
    activity: MainActivity,
    project: StudioProject,
    runtime: WebCanvasRuntime,
    activePreviewFrame: Int,
    activePreviewProfile: PreviewProfile,
    linterWarnings: List<ContactSheetLinterWarningV12>,
    onApplyVisualFixes: ((StudioProject, String) -> Unit)? = null,
    onDismiss: () -> Unit
) {
    val p = LocalStudioPalette.current
    val glass = LocalLiquidGlassTokens.current
    val scope = rememberCoroutineScope()

    var showSafeZone by remember { mutableStateOf(true) }
    var showLinterOverlay by remember { mutableStateOf(true) }
    var isGenerating by remember { mutableStateOf(false) }
    var completedSlots by remember { mutableIntStateOf(0) }
    var statusText by remember { mutableStateOf("Siap merender 9 frame audit (0% .. 100%).") }
    var lastResult by remember { mutableStateOf<ContactSheetResultV12?>(null) }
    var previewBitmap by remember { mutableStateOf<Bitmap?>(null) }
    var savedGalleryUri by remember { mutableStateOf<Uri?>(null) }
    var activeJob by remember { mutableStateOf<Job?>(null) }
    var isAuditingAi by remember { mutableStateOf(false) }
    var isFixingAi by remember { mutableStateOf(false) }
    var aiAuditStatus by remember { mutableStateOf("") }
    var aiAuditError by remember { mutableStateOf<String?>(null) }
    var aiAuditReport by remember { mutableStateOf<app.codetovideo.studio.ai.VisualAuditReport?>(null) }

    DisposableEffect(Unit) {
        onDispose {
            activeJob?.cancel()
            val bmp = previewBitmap
            previewBitmap = null
            if (bmp != null && !bmp.isRecycled) {
                runCatching { bmp.recycle() }
            }
        }
    }

    fun startGeneration() {
        if (isGenerating) return
        activeJob?.cancel()
        isGenerating = true
        completedSlots = 0
        savedGalleryUri = null
        statusText = "Menangkap 9 frame kanonik secara hemat memori…"

        activeJob = scope.launch {
            try {
                val totalFrames = project.renderSettings.totalFrames().coerceAtLeast(1)
                val fps = project.renderSettings.fps.toLong().coerceAtLeast(1L)
                val (outW, outH) = project.renderSettings.dimensions()
                val samples = ContactSheetGeneratorV12.selectSampleFrames(
                    totalFrames = totalFrames,
                    fpsNumerator = fps,
                    fpsDenominator = 1L
                )

                val projectAuditRoot = File(activity.filesDir, "projects/${project.projectId}").apply { mkdirs() }
                val config = ContactSheetConfigV12(
                    projectId = project.projectId,
                    projectName = project.name,
                    outputWidth = outW,
                    outputHeight = outH,
                    fpsNumerator = fps,
                    fpsDenominator = 1L,
                    qualityLabel = "AUDIT_3X3",
                    showSafeZoneOverlay = showSafeZone,
                    showLinterOverlay = showLinterOverlay
                )

                val (res, bmp) = ContactSheetGeneratorV12.composeAndWriteContactSheetStreaming(
                    projectDir = projectAuditRoot,
                    config = config,
                    frames = samples,
                    warnings = linterWarnings,
                    sceneName = project.name.take(28),
                    captureFrameRgba = { sample, _, _, budget ->
                        statusText = "Merender frame ${sample.slotIndex + 1}/9 (#${sample.frameIndex} • ${sample.percentageLabel})…"
                        val thumbProject = project.copy(
                            renderSettings = project.renderSettings.copy(
                                longEdge = budget.cellLongEdge.coerceIn(160, 480),
                                quality = "medium",
                                motionBlurSamples = 1,
                                temporalSampleCount = 1
                            )
                        )
                        val (tw, th) = thumbProject.renderSettings.dimensions()
                        val rgba = withContext(Dispatchers.Default) {
                            val raw = runtime.requestExportFrame(thumbProject, sample.frameIndex, livePreview = false)
                                .get(20L, TimeUnit.SECONDS)
                            if (runtime.lastExportFrameVerticalFlipped) {
                                ContactSheetGeneratorV12.flipRgbaRowsVertically(raw, tw, th)
                            } else {
                                raw
                            }
                        }
                        Triple(rgba, tw, th)
                    },
                    onCellCompleted = { done ->
                        completedSlots = done
                    }
                )

                val oldBmp = previewBitmap
                lastResult = res
                previewBitmap = bmp
                if (oldBmp != null && oldBmp !== bmp && !oldBmp.isRecycled) {
                    runCatching { oldBmp.recycle() }
                }
                statusText = if (res.ok && res.image != null) {
                    "PNG terverifikasi (${res.image.width}×${res.image.height}) • 9/9 frame selesai."
                } else {
                    res.error ?: "Gagal membuat Contact Sheet."
                }
            } catch (ce: CancellationException) {
                runtime.cancelPending()
                statusText = "Audit dibatalkan dengan aman."
                throw ce
            } catch (oom: OutOfMemoryError) {
                runtime.cancelPending()
                System.gc()
                statusText = "Memori perangkat sedang penuh. Tutup aplikasi lain lalu coba lagi."
                lastResult = ContactSheetResultV12(
                    ok = false,
                    projectId = project.projectId,
                    error = "Out of memory saat membuat Contact Sheet."
                )
            } catch (e: Exception) {
                statusText = "Audit gagal: ${e.message ?: "runtime tidak tersedia"}"
                lastResult = ContactSheetResultV12(
                    ok = false,
                    projectId = project.projectId,
                    error = e.message ?: "Contact sheet gagal"
                )
            } finally {
                isGenerating = false
                runtime.preview(project, activePreviewFrame, activePreviewProfile)
            }
        }
    }

    AlertDialog(
        onDismissRequest = {
            if (isGenerating) {
                activeJob?.cancel()
                runtime.cancelPending()
            }
            onDismiss()
        },
        containerColor = p.modalSurface,
        titleContentColor = p.textPrimary,
        textContentColor = p.textSecondary,
        title = {
            Row(
                verticalAlignment = Alignment.CenterVertically,
                horizontalArrangement = Arrangement.spacedBy(8.dp)
            ) {
                StudioIcon(CraftIcon.GALLERY, tint = glass.accent, size = 18.dp)
                Column {
                    Text(
                        text = "9-Frame Contact Sheet Audit",
                        fontFamily = StudioSansFamily,
                        fontWeight = FontWeight.Bold,
                        fontSize = 15.sp
                    )
                    Text(
                        text = "${project.renderSettings.aspect} • ${project.renderSettings.totalFrames()}f @ ${project.renderSettings.fps}fps",
                        color = p.textMuted,
                        fontFamily = StudioMonoFamily,
                        fontSize = 10.sp
                    )
                }
            }
        },
        text = {
            Column(
                modifier = Modifier
                    .fillMaxWidth()
                    .verticalScroll(rememberScrollState()),
                verticalArrangement = Arrangement.spacedBy(10.dp)
            ) {
                Row(
                    modifier = Modifier.fillMaxWidth(),
                    horizontalArrangement = Arrangement.SpaceBetween,
                    verticalAlignment = Alignment.CenterVertically
                ) {
                    Text("Safe-Zone Guides", color = p.textPrimary, fontSize = 12.sp, fontFamily = StudioSansFamily)
                    Switch(
                        checked = showSafeZone,
                        onCheckedChange = { showSafeZone = it },
                        enabled = !isGenerating,
                        modifier = Modifier.testTag("contact_sheet_safe_zone_toggle")
                    )
                }
                Row(
                    modifier = Modifier.fillMaxWidth(),
                    horizontalArrangement = Arrangement.SpaceBetween,
                    verticalAlignment = Alignment.CenterVertically
                ) {
                    Text(
                        "Linter Badges (${linterWarnings.size})",
                        color = p.textPrimary,
                        fontSize = 12.sp,
                        fontFamily = StudioSansFamily
                    )
                    Switch(
                        checked = showLinterOverlay,
                        onCheckedChange = { showLinterOverlay = it },
                        enabled = !isGenerating,
                        modifier = Modifier.testTag("contact_sheet_linter_toggle")
                    )
                }

                if (isGenerating) {
                    LinearProgressIndicator(
                        progress = { (completedSlots / 9f).coerceIn(0f, 1f) },
                        modifier = Modifier
                            .fillMaxWidth()
                            .height(6.dp)
                            .clip(RoundedCornerShape(4.dp)),
                        color = glass.accent,
                        trackColor = p.surfaceTier2
                    )
                }

                Text(
                    text = statusText,
                    color = if (lastResult?.ok == false) glass.error else p.textSecondary,
                    fontFamily = StudioMonoFamily,
                    fontSize = 10.5.sp
                )

                val bmp = previewBitmap
                if (bmp != null) {
                    Image(
                        bitmap = bmp.asImageBitmap(),
                        contentDescription = "Generated 9-Frame Contact Sheet PNG",
                        contentScale = ContentScale.Fit,
                        modifier = Modifier
                            .fillMaxWidth()
                            .aspectRatio(bmp.width.toFloat() / bmp.height.toFloat().coerceAtLeast(1f))
                            .clip(RoundedCornerShape(14.dp))
                            .border(1.dp, glass.borderHighlight, RoundedCornerShape(14.dp))
                            .testTag("contact_sheet_preview_image")
                    )
                }

                val imgMeta = lastResult?.image
                if (lastResult?.ok == true && imgMeta != null) {
                    val resolvedPng = remember(imgMeta.path, project.projectId) {
                        val candidate = File(imgMeta.path)
                        if (candidate.isAbsolute) candidate
                        else File(File(activity.filesDir, "projects/${project.projectId}"), imgMeta.path)
                    }
                    Row(
                        modifier = Modifier.fillMaxWidth(),
                        horizontalArrangement = Arrangement.spacedBy(8.dp)
                    ) {
                        AetherGlassActionPill(
                            label = if (savedGalleryUri != null) "Tersimpan ✓" else "Simpan PNG",
                            icon = CraftIcon.DOWNLOAD,
                            active = false,
                            onClick = {
                                scope.launch {
                                    val uri = withContext(Dispatchers.IO) {
                                        ContactSheetGeneratorV12.savePngToAndroidGallery(
                                            context = activity,
                                            pngFile = resolvedPng,
                                            displayName = "CodeToVideo_Audit_${project.name.take(24)}_${System.currentTimeMillis()}.png"
                                        )
                                    }
                                    savedGalleryUri = uri
                                    val msg = if (uri != null) "Contact sheet tersimpan di Pictures/CodeToVideoStudio" else "Gagal menyimpan ke Galeri"
                                    Toast.makeText(activity, msg, Toast.LENGTH_SHORT).show()
                                }
                            },
                            modifier = Modifier
                                .weight(1f)
                                .testTag("contact_sheet_save_gallery_btn")
                        )
                        AetherGlassActionPill(
                            label = "Bagikan PNG",
                            icon = CraftIcon.SHARE,
                            onClick = {
                                runCatching {
                                    val intent = ContactSheetGeneratorV12.buildShareIntent(
                                        context = activity,
                                        pngFile = resolvedPng,
                                        galleryUri = savedGalleryUri
                                    )
                                    activity.startActivity(android.content.Intent.createChooser(intent, "Bagikan 9-Frame Audit PNG"))
                                }.onFailure { err ->
                                    Toast.makeText(activity, err.message ?: "Gagal membagikan", Toast.LENGTH_SHORT).show()
                                }
                            },
                            modifier = Modifier
                                .weight(1f)
                                .testTag("contact_sheet_share_btn")
                        )
                    }

                    // Modul 3 & 4: AI Visual Audit from 9-Frame Contact Sheet
                    if (bmp != null) {
                        AetherGlassActionPill(
                            label = when {
                                isAuditingAi -> aiAuditStatus.ifBlank { "Mengaudit visual..." }
                                aiAuditReport != null -> "Audit Ulang Visual (AI)"
                                else -> "Audit & Perbaiki Visual (AI)"
                            },
                            icon = CraftIcon.WAND,
                            active = true,
                            enabled = !isAuditingAi && !isFixingAi && !isGenerating,
                            onClick = {
                                scope.launch {
                                    isAuditingAi = true
                                    aiAuditError = null
                                    aiAuditStatus = "Mengirim grid 9-Frame ke Gemini..."
                                    runCatching {
                                        app.codetovideo.studio.ai.AiVideoDirector.auditContactSheetVisual(
                                            context = activity,
                                            project = project,
                                            contactSheetBitmap = bmp,
                                            linterWarnings = linterWarnings,
                                            onStatus = { aiAuditStatus = it }
                                        )
                                    }.onSuccess { report ->
                                        isAuditingAi = false
                                        aiAuditReport = report
                                        aiAuditStatus = "Audit visual selesai (Skor ${report.overallScore}/100)"
                                    }.onFailure { err ->
                                        isAuditingAi = false
                                        aiAuditError = err.message ?: "Audit visual gagal."
                                    }
                                }
                            },
                            modifier = Modifier
                                .fillMaxWidth()
                                .testTag("contact_sheet_ai_audit_btn")
                        )
                    }

                    if (!aiAuditError.isNullOrBlank()) {
                        Text(
                            text = aiAuditError.orEmpty(),
                            color = glass.error,
                            fontFamily = StudioSansFamily,
                            fontSize = 11.sp
                        )
                    }

                    val report = aiAuditReport
                    if (report != null && bmp != null) {
                        Column(
                            modifier = Modifier
                                .fillMaxWidth()
                                .clip(RoundedCornerShape(12.dp))
                                .background(p.surfaceTier2)
                                .border(1.dp, glass.accent.copy(alpha = 0.45f), RoundedCornerShape(12.dp))
                                .padding(10.dp)
                                .testTag("contact_sheet_ai_findings_panel"),
                            verticalArrangement = Arrangement.spacedBy(6.dp)
                        ) {
                            Row(
                                modifier = Modifier.fillMaxWidth(),
                                horizontalArrangement = Arrangement.SpaceBetween,
                                verticalAlignment = Alignment.CenterVertically
                            ) {
                                Text(
                                    text = "Temuan Visual AI",
                                    color = p.textPrimary,
                                    fontFamily = StudioSansFamily,
                                    fontWeight = FontWeight.Bold,
                                    fontSize = 12.sp
                                )
                                Text(
                                    text = "Skor ${report.overallScore}/100",
                                    color = if (report.overallScore >= 80) p.readyGreen else p.warningAmber,
                                    fontFamily = StudioMonoFamily,
                                    fontWeight = FontWeight.Bold,
                                    fontSize = 11.sp
                                )
                            }
                            Text(
                                text = report.summaryId,
                                color = p.textSecondary,
                                fontFamily = StudioSansFamily,
                                fontSize = 11.sp,
                                lineHeight = 15.sp
                            )
                            report.findings.take(5).forEach { f ->
                                val sevColor = when (f.severity) {
                                    "TINGGI" -> glass.error
                                    "SEDANG" -> p.warningAmber
                                    else -> glass.accent
                                }
                                Text(
                                    text = "• [${f.category}] ${f.descriptionId}",
                                    color = p.textPrimary,
                                    fontFamily = StudioSansFamily,
                                    fontSize = 11.sp,
                                    lineHeight = 15.sp
                                )
                                if (f.severity == "TINGGI") {
                                    Text(
                                        text = "  Prioritas: ${f.severity}",
                                        color = sevColor,
                                        fontFamily = StudioMonoFamily,
                                        fontSize = 9.5.sp
                                    )
                                }
                            }

                            if (onApplyVisualFixes != null) {
                                AetherGlassActionPill(
                                    label = if (isFixingAi) aiAuditStatus.ifBlank { "Memperbaiki skrip..." } else "Perbaiki Semua Otomatis",
                                    icon = CraftIcon.CHECK,
                                    active = true,
                                    enabled = !isFixingAi && !isAuditingAi,
                                    onClick = {
                                        scope.launch {
                                            isFixingAi = true
                                            aiAuditError = null
                                            aiAuditStatus = "Menerapkan perbaikan visual otomatis..."
                                            runCatching {
                                                app.codetovideo.studio.ai.AiVideoDirector.applyVisualAuditFixes(
                                                    context = activity,
                                                    project = project,
                                                    contactSheetBitmap = bmp,
                                                    auditReport = report,
                                                    onStatus = { aiAuditStatus = it }
                                                )
                                            }.onSuccess { fixRes ->
                                                isFixingAi = false
                                                Toast.makeText(activity, fixRes.summaryId, Toast.LENGTH_LONG).show()
                                                onApplyVisualFixes(fixRes.project, fixRes.summaryId)
                                                onDismiss()
                                            }.onFailure { err ->
                                                isFixingAi = false
                                                aiAuditError = err.message ?: "Gagal memperbaiki visual."
                                            }
                                        }
                                    },
                                    modifier = Modifier
                                        .fillMaxWidth()
                                        .testTag("contact_sheet_ai_fix_all_btn")
                                )
                            }
                        }
                    }
                }
            }
        },
        confirmButton = {
            AetherGlassActionPill(
                label = if (isGenerating) "Batal" else if (lastResult?.ok == true) "Buat Ulang 3×3" else "Buat 9-Frame PNG",
                icon = if (isGenerating) CraftIcon.STOP else CraftIcon.FILM,
                active = !isGenerating,
                onClick = {
                    if (isGenerating) {
                        activeJob?.cancel()
                        runtime.cancelPending()
                    } else {
                        aiAuditReport = null
                        aiAuditError = null
                        startGeneration()
                    }
                },
                modifier = Modifier.testTag("contact_sheet_generate_btn")
            )
        },
        dismissButton = {
            TextButton(onClick = onDismiss) {
                Text("Tutup", color = p.textSecondary)
            }
        }
    )
}
