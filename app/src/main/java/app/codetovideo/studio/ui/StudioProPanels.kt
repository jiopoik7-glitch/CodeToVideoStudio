package app.codetovideo.studio.ui

import android.graphics.Bitmap
import android.graphics.BitmapFactory
import android.net.Uri
import android.widget.Toast
import androidx.activity.compose.rememberLauncherForActivityResult
import androidx.activity.result.PickVisualMediaRequest
import androidx.activity.result.contract.ActivityResultContracts.OpenDocument
import androidx.activity.result.contract.ActivityResultContracts.PickVisualMedia
import androidx.compose.animation.core.RepeatMode
import androidx.compose.animation.core.animateFloat
import androidx.compose.animation.core.infiniteRepeatable
import androidx.compose.animation.core.rememberInfiniteTransition
import androidx.compose.animation.core.tween
import androidx.compose.foundation.Canvas
import androidx.compose.foundation.Image
import androidx.compose.foundation.background
import androidx.compose.foundation.border
import androidx.compose.foundation.clickable
import androidx.compose.foundation.horizontalScroll
import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Box
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.ExperimentalLayoutApi
import androidx.compose.foundation.layout.FlowRow
import androidx.compose.foundation.layout.Row
import androidx.compose.foundation.layout.Spacer
import androidx.compose.foundation.layout.fillMaxSize
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.height
import androidx.compose.foundation.layout.heightIn
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.layout.size
import androidx.compose.foundation.layout.width
import androidx.compose.foundation.rememberScrollState
import androidx.compose.foundation.shape.CircleShape
import androidx.compose.foundation.shape.RoundedCornerShape
import androidx.compose.foundation.verticalScroll
import androidx.compose.material3.AlertDialog
import androidx.compose.material3.HorizontalDivider
import androidx.compose.material3.OutlinedTextField
import androidx.compose.material3.OutlinedTextFieldDefaults
import androidx.compose.material3.Slider
import androidx.compose.material3.SliderDefaults
import androidx.compose.material3.Text
import androidx.compose.material3.TextButton
import androidx.compose.runtime.Composable
import androidx.compose.runtime.DisposableEffect
import androidx.compose.runtime.LaunchedEffect
import androidx.compose.runtime.getValue
import androidx.compose.runtime.mutableFloatStateOf
import androidx.compose.runtime.mutableIntStateOf
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.remember
import androidx.compose.runtime.rememberCoroutineScope
import androidx.compose.runtime.setValue
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.draw.clip
import androidx.compose.ui.geometry.Offset
import androidx.compose.ui.geometry.Size
import androidx.compose.ui.graphics.Color
import androidx.compose.ui.graphics.PathEffect
import androidx.compose.ui.graphics.asImageBitmap
import androidx.compose.ui.graphics.drawscope.Stroke
import androidx.compose.ui.layout.ContentScale
import androidx.compose.ui.platform.LocalClipboardManager
import androidx.compose.ui.platform.testTag
import androidx.compose.ui.text.AnnotatedString
import androidx.compose.ui.text.SpanStyle
import androidx.compose.ui.text.TextStyle
import androidx.compose.ui.text.buildAnnotatedString
import androidx.compose.ui.text.font.FontWeight
import androidx.compose.ui.text.style.TextOverflow
import androidx.compose.ui.text.withStyle
import androidx.compose.ui.unit.dp
import androidx.compose.ui.unit.sp
import app.codetovideo.studio.MainActivity
import app.codetovideo.studio.ai.MasterPromptV50
import app.codetovideo.studio.core.SrtSubtitleParser
import app.codetovideo.studio.core.StudioProject
import app.codetovideo.studio.core.StudioSubtitleConfig
import app.codetovideo.studio.render.AiDebugBundleBuilder
import app.codetovideo.studio.render.RuntimeErrorInfo
import app.codetovideo.studio.security.NetworkMode
import app.codetovideo.studio.storage.DkvColorPalette
import app.codetovideo.studio.storage.MediaAssetRepository
import app.codetovideo.studio.storage.SmartProductMediaTools
import app.codetovideo.studio.ui.theme.AppVersion
import app.codetovideo.studio.ui.theme.LocalStudioPalette
import app.codetovideo.studio.ui.theme.StudioInterFamily
import app.codetovideo.studio.ui.theme.StudioMonoFamily
import app.codetovideo.studio.ui.theme.StudioPalette
import app.codetovideo.studio.ui.theme.StudioSansFamily
import app.codetovideo.studio.ui.theme.StudioSerifFamily
import app.codetovideo.studio.ui.theme.liquidGlass
import kotlinx.coroutines.Dispatchers
import kotlinx.coroutines.launch
import kotlinx.coroutines.withContext

/**
 * Non-destructive TikTok / Reels / Shorts Safe Zone overlay drawn on top of the preview canvas.
 */
@Composable
fun TikTokSafeZoneOverlay(modifier: Modifier = Modifier) {
    Box(modifier = modifier.fillMaxSize()) {
        Canvas(modifier = Modifier.fillMaxSize()) {
            val w = size.width
            val h = size.height
            val dash = PathEffect.dashPathEffect(floatArrayOf(10f, 8f), 0f)
            val dangerFill = Color(0x28EF4444)
            val guideStroke = Color(0xBBF87171)

            drawRect(dangerFill, Offset(0f, 0f), Size(w, h * 0.11f))
            drawLine(guideStroke, Offset(0f, h * 0.11f), Offset(w, h * 0.11f), strokeWidth = 1.5f, pathEffect = dash)

            val botTop = h * 0.78f
            drawRect(dangerFill, Offset(0f, botTop), Size(w, h - botTop))
            drawLine(guideStroke, Offset(0f, botTop), Offset(w, botTop), strokeWidth = 1.5f, pathEffect = dash)

            val railLeft = w * 0.84f
            drawRect(dangerFill, Offset(railLeft, h * 0.42f), Size(w - railLeft, h * 0.36f))
            drawRect(
                color = guideStroke,
                topLeft = Offset(railLeft, h * 0.42f),
                size = Size(w - railLeft, h * 0.36f),
                style = Stroke(width = 1.5f, pathEffect = dash)
            )

            drawLine(Color(0x44FFFFFF), Offset(w * 0.5f, h * 0.11f), Offset(w * 0.5f, botTop), strokeWidth = 1f, pathEffect = dash)
            drawLine(Color(0x44FFFFFF), Offset(0f, h * 0.5f), Offset(railLeft, h * 0.5f), strokeWidth = 1f, pathEffect = dash)
        }
        Box(
            modifier = Modifier
                .align(Alignment.TopEnd)
                .padding(8.dp)
                .clip(RoundedCornerShape(6.dp))
                .background(Color(0xCCDC2626))
                .padding(horizontal = 7.dp, vertical = 3.dp)
        ) {
            Text(
                text = "SAFE ZONE",
                color = Color.White,
                fontSize = 8.5.sp,
                fontWeight = FontWeight.Bold,
                fontFamily = StudioMonoFamily,
                maxLines = 1,
                softWrap = false
            )
        }
    }
}

/**
 * Calm status pill shown while fonts or WebGL2 Three.js are initializing.
 */
@Composable
fun PreviewInitLoadingPill(
    stageMessage: String,
    modifier: Modifier = Modifier
) {
    val p = LocalStudioPalette.current
    val transition = rememberInfiniteTransition(label = "preview_init_shimmer")
    val pulseAlpha by transition.animateFloat(
        initialValue = 0.45f,
        targetValue = 1.0f,
        animationSpec = infiniteRepeatable(
            animation = tween(durationMillis = 850),
            repeatMode = RepeatMode.Reverse
        ),
        label = "pulse_alpha"
    )
    Row(
        modifier = modifier
            .clip(RoundedCornerShape(10.dp))
            .background(Color(0xDD111622))
            .border(1.dp, p.accent.copy(alpha = 0.45f), RoundedCornerShape(10.dp))
            .padding(horizontal = 12.dp, vertical = 8.dp)
            .testTag("preview_init_loading_pill"),
        verticalAlignment = Alignment.CenterVertically,
        horizontalArrangement = Arrangement.spacedBy(8.dp)
    ) {
        Box(
            modifier = Modifier
                .size(7.dp)
                .clip(CircleShape)
                .background(p.accent.copy(alpha = pulseAlpha))
        )
        Text(
            text = stageMessage.ifBlank { "Menyiapkan Engine Preview..." },
            color = Color(0xFFF3F5F8),
            fontSize = 11.5.sp,
            fontWeight = FontWeight.Medium,
            fontFamily = StudioSansFamily,
            maxLines = 1,
            overflow = TextOverflow.Ellipsis
        )
    }
}

/**
 * Slim, calm diagnostic banner for both JS runtime errors and Blank-Frame warnings.
 * Never displays an oversized neon-red wall; offers 1-tap "Perbaiki Otomatis" and "Salin ke AI".
 */
@OptIn(ExperimentalLayoutApi::class)
@Composable
fun ErrorDiagnosticBanner(
    activity: MainActivity,
    error: RuntimeErrorInfo?,
    blankFrameWarning: String?,
    onAutoFix: (() -> Unit)? = null,
    onDismiss: () -> Unit,
    project: StudioProject? = null,
    networkMode: NetworkMode = NetworkMode.OFFLINE,
    currentFrame: Int = 0,
    onUndoAutoFix: (() -> Unit)? = null
) {
    if (error == null && blankFrameWarning.isNullOrBlank()) return
    val p = LocalStudioPalette.current
    val clipboard = LocalClipboardManager.current
    var showDetail by remember(error?.timestampMs, blankFrameWarning) { mutableStateOf(false) }

    val isHardError = error != null
    val statusColor = if (isHardError) p.errorRed else p.warningAmber
    val headline = when {
        error != null -> buildString {
            if (error.lineNumber != null) append("Baris ${error.lineNumber} - ")
            append(error.indonesianExplanation)
        }
        else -> blankFrameWarning.orEmpty()
    }

    fun copyForAi() {
        val effectiveError = error ?: RuntimeErrorInfo(
            rawMessage = "BlankFrameWarning: ${blankFrameWarning.orEmpty()}",
            indonesianExplanation = blankFrameWarning.orEmpty().ifBlank { "Frame kosong atau hitam polos terdeteksi." },
            lineNumber = null,
            columnNumber = null,
            codeSnippet = "",
            frame = currentFrame,
            runtimeMode = project?.renderSettings?.runtimeMode ?: "auto",
            templateName = project?.name.orEmpty(),
            networkMode = networkMode.name
        )
        val promptText = AiDebugBundleBuilder.build(
            error = effectiveError,
            sourceCode = project?.sourceBody.orEmpty(),
            projectName = project?.name?.ifBlank { effectiveError.templateName } ?: effectiveError.templateName,
            networkModeLabel = networkMode.name,
            runtimeVersion = AppVersion.FULL
        )
        clipboard.setText(AnnotatedString(promptText))
        Toast.makeText(activity, "Paket diagnostik lengkap (11 field) disalin untuk AI", Toast.LENGTH_SHORT).show()
    }

    Column(
        modifier = Modifier
            .fillMaxWidth()
            .liquidGlass(cornerRadius = 16.dp, strong = true, accentTint = statusColor)
            .padding(horizontal = 13.dp, vertical = 11.dp)
            .testTag("compact_error_pill"),
        verticalArrangement = Arrangement.spacedBy(8.dp)
    ) {
        Row(
            modifier = Modifier
                .fillMaxWidth()
                .clickable { if (error != null) showDetail = true },
            verticalAlignment = Alignment.CenterVertically,
            horizontalArrangement = Arrangement.spacedBy(8.dp)
        ) {
            StudioIcon(CraftIcon.WARNING, tint = statusColor, size = 16.dp)
            Column(Modifier.weight(1f)) {
                Text(
                    text = if (isHardError) "Diagnostik Skrip" else "Peringatan Layar Kosong",
                    color = statusColor,
                    fontSize = 10.5.sp,
                    fontWeight = FontWeight.Bold,
                    fontFamily = StudioSansFamily,
                    maxLines = 1
                )
                Text(
                    text = headline,
                    color = p.textPrimary,
                    fontSize = 11.5.sp,
                    fontFamily = StudioInterFamily,
                    maxLines = 2,
                    overflow = TextOverflow.Ellipsis
                )
            }
            Box(
                modifier = Modifier
                    .size(28.dp)
                    .clip(RoundedCornerShape(8.dp))
                    .clickable(onClick = onDismiss),
                contentAlignment = Alignment.Center
            ) {
                StudioIcon(CraftIcon.CLOSE, tint = p.textMuted, size = 14.dp)
            }
        }

        FlowRow(
            modifier = Modifier.fillMaxWidth(),
            horizontalArrangement = Arrangement.spacedBy(6.dp),
            verticalArrangement = Arrangement.spacedBy(6.dp)
        ) {
            if (onAutoFix != null) {
                CraftActionChip(
                    label = "Perbaiki",
                    icon = CraftIcon.WAND,
                    filled = true,
                    onClick = onAutoFix
                )
            }
            if (onUndoAutoFix != null) {
                CraftActionChip(
                    label = "Urungkan",
                    icon = CraftIcon.UNDO,
                    filled = false,
                    onClick = onUndoAutoFix
                )
            }
            CraftActionChip(
                label = "Salin ke AI",
                icon = CraftIcon.COPY,
                filled = false,
                onClick = { copyForAi() },
                modifier = Modifier.testTag("copy_error_for_ai_button")
            )
            if (error != null) {
                CraftActionChip(
                    label = "Detail",
                    icon = CraftIcon.CODE,
                    filled = false,
                    onClick = { showDetail = true },
                    modifier = Modifier.testTag("error_detail_button")
                )
            }
        }
    }

    if (showDetail && error != null) {
        AlertDialog(
            onDismissRequest = { showDetail = false },
            containerColor = p.modalSurface,
            title = {
                Row(verticalAlignment = Alignment.CenterVertically, horizontalArrangement = Arrangement.spacedBy(8.dp)) {
                    StudioIcon(CraftIcon.WARNING, tint = p.errorRed, size = 18.dp)
                    Text(
                        text = buildString {
                            append("Diagnostik Skrip JS")
                            if (error.lineNumber != null) append(" - Baris ${error.lineNumber}")
                        },
                        color = p.textPrimary,
                        fontWeight = FontWeight.Bold,
                        fontSize = 15.sp,
                        fontFamily = StudioSansFamily
                    )
                }
            },
            text = {
                Column(
                    modifier = Modifier.verticalScroll(rememberScrollState()),
                    verticalArrangement = Arrangement.spacedBy(10.dp)
                ) {
                    Text(
                        text = error.indonesianExplanation,
                        color = p.textPrimary,
                        fontSize = 12.5.sp,
                        fontWeight = FontWeight.SemiBold,
                        lineHeight = 18.sp
                    )
                    Text(
                        text = error.rawMessage,
                        color = p.textSecondary,
                        fontSize = 11.sp,
                        fontFamily = StudioMonoFamily,
                        lineHeight = 15.sp
                    )
                    if (error.codeSnippet.isNotBlank()) {
                        Box(
                            modifier = Modifier
                                .fillMaxWidth()
                                .clip(RoundedCornerShape(10.dp))
                                .background(p.codeBg)
                                .border(1.dp, p.hairlineBorder, RoundedCornerShape(10.dp))
                                .padding(10.dp)
                        ) {
                            Text(
                                text = error.codeSnippet,
                                color = p.codeInk,
                                fontSize = 10.sp,
                                fontFamily = StudioMonoFamily,
                                lineHeight = 14.sp
                            )
                        }
                    }
                    Box(
                        modifier = Modifier
                            .fillMaxWidth()
                            .heightIn(min = 42.dp)
                            .clip(RoundedCornerShape(10.dp))
                            .background(p.accent)
                            .clickable { copyForAi() }
                            .padding(vertical = 10.dp),
                        contentAlignment = Alignment.Center
                    ) {
                        Row(verticalAlignment = Alignment.CenterVertically, horizontalArrangement = Arrangement.spacedBy(6.dp)) {
                            StudioIcon(CraftIcon.COPY, tint = p.onAccent, size = 15.dp)
                            Text("Salin Error untuk Diperbaiki AI", color = p.onAccent, fontSize = 12.sp, fontWeight = FontWeight.SemiBold)
                        }
                    }
                }
            },
            confirmButton = {
                TextButton(onClick = { showDetail = false }) {
                    Text("Tutup", color = p.accent, fontWeight = FontWeight.SemiBold)
                }
            },
            dismissButton = {
                TextButton(onClick = { showDetail = false; onDismiss() }) {
                    Text("Sembunyikan", color = p.textSecondary)
                }
            }
        )
    }
}

@Composable
fun CompactErrorPill(
    activity: MainActivity,
    error: RuntimeErrorInfo,
    isLight: Boolean = false,
    onDismiss: () -> Unit
) {
    ErrorDiagnosticBanner(
        activity = activity,
        error = error,
        blankFrameWarning = null,
        onAutoFix = null,
        onDismiss = onDismiss
    )
}

@Composable
internal fun CraftActionChip(
    label: String,
    icon: CraftIcon? = null,
    filled: Boolean = false,
    onClick: () -> Unit,
    modifier: Modifier = Modifier
) {
    val p = LocalStudioPalette.current
    val fg = if (filled) p.onAccent else p.textPrimary
    val shape = RoundedCornerShape(50)
    val baseModifier = if (filled) {
        modifier
            .clip(shape)
            .background(p.accent, shape)
            .border(1.dp, p.glassBorderTop, shape)
    } else {
        modifier.liquidGlass(cornerRadius = 50.dp, strong = true)
    }
    Row(
        modifier = baseModifier
            .clickable(onClick = onClick)
            .padding(horizontal = 12.dp, vertical = 7.dp),
        verticalAlignment = Alignment.CenterVertically,
        horizontalArrangement = Arrangement.spacedBy(5.dp)
    ) {
        if (icon != null) {
            StudioIcon(icon, tint = fg, size = 13.dp)
        }
        Text(
            text = label,
            color = fg,
            fontSize = 11.sp,
            fontWeight = FontWeight.SemiBold,
            fontFamily = StudioSansFamily,
            maxLines = 1,
            softWrap = false
        )
    }
}

private fun decodeThumbnailSafe(filePath: String, targetSizePx: Int = 120): Bitmap? = runCatching {
    val bounds = BitmapFactory.Options().apply { inJustDecodeBounds = true }
    BitmapFactory.decodeFile(filePath, bounds)
    if (bounds.outWidth <= 0 || bounds.outHeight <= 0) return null
    var sample = 1
    while (bounds.outWidth / sample > targetSizePx * 2 && bounds.outHeight / sample > targetSizePx * 2) {
        sample *= 2
    }
    val opts = BitmapFactory.Options().apply { inSampleSize = sample }
    BitmapFactory.decodeFile(filePath, opts)
}.getOrNull()

/**
 * Local Media Asset Manager Dialog v6.0:
 * - Real downsampled image thumbnails, alias, snippet copy, and delete
 * - 1-Tap Smart Product Cutout (100% Offline Border-Seeded Flood-Fill — Anti-Bolong) with Tolerance, Feathering, Spill Cleanup, Checkerboard Preview & Save as Transparent PNG
 * - Auto 60-30-10 Fine-Art Color Harmonizer with WCAG contrast verification & 1-Tap Apply to Project Props
 */
@OptIn(ExperimentalLayoutApi::class)
@Composable
fun MediaAssetManagerDialog(
    activity: MainActivity,
    isLight: Boolean = false,
    onAssetsChanged: () -> Unit,
    onApplyDkvPalette: ((DkvColorPalette) -> Unit)? = null,
    onDismiss: () -> Unit
) {
    val p = LocalStudioPalette.current
    val clipboard = LocalClipboardManager.current
    val scope = rememberCoroutineScope()
    var aliasInput by remember { mutableStateOf("") }
    var refreshTick by remember { mutableIntStateOf(0) }
    val assets = remember(refreshTick) { MediaAssetRepository.listAssets(activity) }

    // Smart Cutout & 60-30-10 Harmonizer state
    var activeToolAssetFileName by remember { mutableStateOf<String?>(null) }
    var cutoutTolerance by remember { mutableFloatStateOf(0.22f) }
    var cutoutFeatherPx by remember { mutableIntStateOf(1) }
    var cutoutSpillCleanup by remember { mutableFloatStateOf(0.35f) }
    var cutoutPreviewBitmap by remember { mutableStateOf<Bitmap?>(null) }
    var extractedPalette by remember { mutableStateOf<DkvColorPalette?>(null) }
    var isProcessingCutout by remember { mutableStateOf(false) }

    DisposableEffect(Unit) {
        onDispose {
            val bmp = cutoutPreviewBitmap
            cutoutPreviewBitmap = null
            if (bmp != null && !bmp.isRecycled) runCatching { bmp.recycle() }
        }
    }

    var pendingMediaQuarantine by remember { mutableStateOf<app.codetovideo.studio.storage.QuarantinedImportPreview?>(null) }

    fun importUri(uri: Uri?) {
        if (uri == null) return
        val desiredAlias = aliasInput.trim().ifBlank { null }
        scope.launch {
            val res = withContext(Dispatchers.IO) {
                runCatching { activity.quarantineManager.stageMediaFromUri(activity, uri, desiredAlias) }
            }
            res.onSuccess { staged ->
                pendingMediaQuarantine = staged
            }.onFailure { err ->
                Toast.makeText(activity, err.message ?: "Gagal memvalidasi media", Toast.LENGTH_LONG).show()
            }
        }
    }

    val photoPicker = rememberLauncherForActivityResult(PickVisualMedia()) { uri -> importUri(uri) }
    val svgPicker = rememberLauncherForActivityResult(OpenDocument()) { uri -> importUri(uri) }

    pendingMediaQuarantine?.let { staged ->
        ImportQuarantineBottomSheet(
            preview = staged,
            onConfirm = {
                scope.launch {
                    val commitRes = withContext(Dispatchers.IO) {
                        runCatching {
                            activity.quarantineManager.confirmMediaImport(
                                token = staged.token,
                                targetMediaDir = MediaAssetRepository.dir(activity)
                            )
                        }
                    }
                    pendingMediaQuarantine = null
                    commitRes.onSuccess { committed ->
                        aliasInput = ""
                        refreshTick++
                        onAssetsChanged()
                        Toast.makeText(activity, "Aset '${committed.asset.alias}' terverifikasi & siap dipakai", Toast.LENGTH_SHORT).show()
                    }.onFailure { err ->
                        Toast.makeText(activity, err.message ?: "Gagal menyimpan media", Toast.LENGTH_LONG).show()
                    }
                }
            },
            onCancel = {
                activity.quarantineManager.cancelImport(staged.token)
                pendingMediaQuarantine = null
                Toast.makeText(activity, "Impor media dibatalkan", Toast.LENGTH_SHORT).show()
            }
        )
    }

    AlertDialog(
        onDismissRequest = onDismiss,
        containerColor = p.modalSurface,
        title = {
            Column(verticalArrangement = Arrangement.spacedBy(2.dp)) {
                Text("Media Aset & Smart Product Studio", color = p.textPrimary, fontWeight = FontWeight.Bold, fontSize = 16.sp, fontFamily = StudioSansFamily)
                Text("Impor Foto/PNG/SVG, Hapus BG (Anti-Bolong), atau harmonisasi Palet 60-30-10", color = p.textSecondary, fontSize = 11.5.sp)
            }
        },
        text = {
            Column(verticalArrangement = Arrangement.spacedBy(10.dp)) {
                OutlinedTextField(
                    value = aliasInput,
                    onValueChange = { aliasInput = it.take(32) },
                    singleLine = true,
                    label = { Text("Nama alias opsional (mis. logo, produk)", fontSize = 11.sp, color = p.textSecondary) },
                    modifier = Modifier.fillMaxWidth().testTag("media_alias_input"),
                    shape = RoundedCornerShape(10.dp),
                    textStyle = TextStyle(color = p.textPrimary, fontSize = 12.sp, fontFamily = StudioMonoFamily),
                    colors = OutlinedTextFieldDefaults.colors(
                        focusedBorderColor = p.accent,
                        unfocusedBorderColor = p.hairlineBorder,
                        focusedContainerColor = p.surfaceTier2,
                        unfocusedContainerColor = p.surfaceTier2
                    )
                )
                Row(horizontalArrangement = Arrangement.spacedBy(8.dp)) {
                    Box(
                        modifier = Modifier
                            .weight(1f)
                            .clip(RoundedCornerShape(10.dp))
                            .background(p.accent)
                            .clickable {
                                photoPicker.launch(PickVisualMediaRequest(PickVisualMedia.ImageOnly))
                            }
                            .padding(vertical = 10.dp)
                            .testTag("import_photo_button"),
                        contentAlignment = Alignment.Center
                    ) {
                        Row(verticalAlignment = Alignment.CenterVertically, horizontalArrangement = Arrangement.spacedBy(6.dp)) {
                            StudioIcon(CraftIcon.IMAGE, tint = p.onAccent, size = 14.dp)
                            Text("Foto / PNG", color = p.onAccent, fontSize = 11.5.sp, fontWeight = FontWeight.SemiBold)
                        }
                    }
                    Box(
                        modifier = Modifier
                            .weight(1f)
                            .clip(RoundedCornerShape(10.dp))
                            .background(p.surfaceTier2)
                            .border(1.dp, p.hairlineBorder, RoundedCornerShape(10.dp))
                            .clickable {
                                svgPicker.launch(arrayOf("image/svg+xml", "image/png", "image/jpeg", "image/webp"))
                            }
                            .padding(vertical = 10.dp)
                            .testTag("import_svg_button"),
                        contentAlignment = Alignment.Center
                    ) {
                        Row(verticalAlignment = Alignment.CenterVertically, horizontalArrangement = Arrangement.spacedBy(6.dp)) {
                            StudioIcon(CraftIcon.PLUS, tint = p.textPrimary, size = 14.dp)
                            Text("File SVG/PNG", color = p.textPrimary, fontSize = 11.5.sp, fontWeight = FontWeight.Medium)
                        }
                    }
                }

                Column(
                    modifier = Modifier.fillMaxWidth().heightIn(min = 180.dp, max = 350.dp).verticalScroll(rememberScrollState()),
                    verticalArrangement = Arrangement.spacedBy(8.dp)
                ) {
                    if (assets.isEmpty()) {
                        Box(
                            modifier = Modifier
                                .fillMaxWidth()
                                .clip(RoundedCornerShape(10.dp))
                                .background(p.surfaceTier2)
                                .border(1.dp, p.hairlineBorder, RoundedCornerShape(10.dp))
                                .padding(14.dp)
                        ) {
                            Text(
                                "Belum ada aset gambar lokal. Impor logo atau foto produk untuk menggunakan Smart Product Cutout (Anti-Bolong) dan Auto 60-30-10 Fine-Art Color Harmonizer.",
                                color = p.textSecondary,
                                fontSize = 11.5.sp,
                                lineHeight = 16.sp
                            )
                        }
                    }
                    assets.forEach { asset ->
                        var thumb by remember(asset.fileName, refreshTick) { mutableStateOf<Bitmap?>(null) }
                        val isSvg = asset.mimeType.contains("svg", ignoreCase = true) || asset.fileName.endsWith(".svg", true)
                        val isToolExpanded = activeToolAssetFileName == asset.fileName

                        LaunchedEffect(asset.fileName, refreshTick) {
                            if (!isSvg) {
                                thumb = withContext(Dispatchers.IO) {
                                    MediaAssetRepository.resolveFile(activity, asset.fileName)?.let { decodeThumbnailSafe(it.absolutePath, 180) }
                                }
                            }
                        }

                        LaunchedEffect(isToolExpanded, asset.fileName, cutoutTolerance, cutoutFeatherPx, cutoutSpillCleanup) {
                            if (isToolExpanded && !isSvg) {
                                isProcessingCutout = true
                                val result = withContext(Dispatchers.IO) {
                                    val file = MediaAssetRepository.resolveFile(activity, asset.fileName) ?: return@withContext null
                                    val src = decodeThumbnailSafe(file.absolutePath, 420) ?: return@withContext null
                                    var cut: Bitmap? = null
                                    try {
                                        cut = SmartProductMediaTools.removeBackgroundBorderFloodFill(
                                            source = src,
                                            tolerance = cutoutTolerance,
                                            featherPx = cutoutFeatherPx,
                                            spillCleanup = cutoutSpillCleanup
                                        )
                                        val pal = SmartProductMediaTools.extractHarmonizedPalette60_30_10(cut)
                                        cut to pal
                                    } finally {
                                        if (cut !== src && !src.isRecycled) runCatching { src.recycle() }
                                    }
                                }
                                cutoutPreviewBitmap = result?.first
                                extractedPalette = result?.second
                                isProcessingCutout = false
                            }
                        }

                        Column(
                            modifier = Modifier
                                .fillMaxWidth()
                                .clip(RoundedCornerShape(10.dp))
                                .background(p.surfaceTier2)
                                .border(1.dp, if (isToolExpanded) p.accent else p.hairlineBorder, RoundedCornerShape(10.dp))
                                .padding(8.dp),
                            verticalArrangement = Arrangement.spacedBy(8.dp)
                        ) {
                            Row(
                                modifier = Modifier.fillMaxWidth(),
                                verticalAlignment = Alignment.CenterVertically,
                                horizontalArrangement = Arrangement.spacedBy(10.dp)
                            ) {
                                Box(
                                    modifier = Modifier
                                        .size(44.dp)
                                        .clip(RoundedCornerShape(8.dp))
                                        .background(p.codeBg)
                                        .border(1.dp, p.hairlineBorder, RoundedCornerShape(8.dp)),
                                    contentAlignment = Alignment.Center
                                ) {
                                    val bmp = thumb
                                    if (bmp != null) {
                                        Image(
                                            bitmap = bmp.asImageBitmap(),
                                            contentDescription = asset.alias,
                                            contentScale = ContentScale.Crop,
                                            modifier = Modifier.fillMaxSize()
                                        )
                                    } else if (isSvg) {
                                        Text("SVG", color = p.accent, fontSize = 10.sp, fontWeight = FontWeight.Bold, fontFamily = StudioMonoFamily)
                                    } else {
                                        StudioIcon(CraftIcon.IMAGE, tint = p.textMuted, size = 18.dp)
                                    }
                                }
                                Column(Modifier.weight(1f)) {
                                    Text(asset.alias, color = p.textPrimary, fontWeight = FontWeight.Bold, fontSize = 12.sp, fontFamily = StudioMonoFamily, maxLines = 1, overflow = TextOverflow.Ellipsis)
                                    Text("${asset.fileName} - ${(asset.sizeBytes / 1024).coerceAtLeast(1)} KB", color = p.textSecondary, fontSize = 10.sp, maxLines = 1, overflow = TextOverflow.Ellipsis)
                                }
                                if (!isSvg) {
                                    Box(
                                        modifier = Modifier
                                            .clip(RoundedCornerShape(8.dp))
                                            .background(if (isToolExpanded) p.accent else p.surfaceTier1)
                                            .border(1.dp, if (isToolExpanded) p.accent else p.hairlineBorder, RoundedCornerShape(8.dp))
                                            .clickable {
                                                activeToolAssetFileName = if (isToolExpanded) null else asset.fileName
                                            }
                                            .padding(horizontal = 8.dp, vertical = 6.dp)
                                            .testTag("smart_cutout_toggle_${asset.alias}")
                                    ) {
                                        Text(
                                            if (isToolExpanded) "Tutup Studio" else "Cutout & Palet",
                                            color = if (isToolExpanded) p.onAccent else p.textPrimary,
                                            fontSize = 10.sp,
                                            fontWeight = FontWeight.SemiBold,
                                            maxLines = 1,
                                            softWrap = false
                                        )
                                    }
                                }
                                Box(
                                    modifier = Modifier
                                        .clip(RoundedCornerShape(8.dp))
                                        .background(p.accentSoft)
                                        .clickable {
                                            val snippet = "assets.drawImage(ctx, \"${asset.alias}\", safe.x, safe.y + 80 * S, 360 * S, 360 * S, { radius: 24 * S, fit: \"cover\", shadow: true });"
                                            clipboard.setText(AnnotatedString(snippet))
                                            Toast.makeText(activity, "Snippet '${asset.alias}' disalin", Toast.LENGTH_SHORT).show()
                                        }
                                        .padding(horizontal = 9.dp, vertical = 6.dp)
                                ) {
                                    Text("Salin", color = p.accent, fontSize = 10.5.sp, fontWeight = FontWeight.Bold)
                                }
                                Box(
                                    modifier = Modifier
                                        .size(30.dp)
                                        .clip(RoundedCornerShape(8.dp))
                                        .background(p.errorRed.copy(alpha = 0.12f))
                                        .clickable {
                                            if (activeToolAssetFileName == asset.fileName) {
                                                activeToolAssetFileName = null
                                            }
                                            MediaAssetRepository.delete(activity, asset.fileName)
                                            refreshTick++
                                            onAssetsChanged()
                                        },
                                    contentAlignment = Alignment.Center
                                ) {
                                    StudioIcon(CraftIcon.TRASH, tint = p.errorRed, size = 14.dp)
                                }
                            }

                            if (isToolExpanded && !isSvg) {
                                HorizontalDivider(color = p.hairlineBorder)
                                Column(
                                    modifier = Modifier
                                        .fillMaxWidth()
                                        .clip(RoundedCornerShape(8.dp))
                                        .background(p.surfaceTier1)
                                        .border(1.dp, p.hairlineBorder, RoundedCornerShape(8.dp))
                                        .padding(10.dp),
                                    verticalArrangement = Arrangement.spacedBy(8.dp)
                                ) {
                                    Text(
                                        "1-Tap Smart Product Cutout (Border-Seeded Flood-Fill Anti-Bolong)",
                                        color = p.textPrimary,
                                        fontSize = 11.5.sp,
                                        fontWeight = FontWeight.Bold,
                                        fontFamily = StudioSansFamily
                                    )
                                    // Checkerboard Preview Canvas + Cutout Image
                                    Box(
                                        modifier = Modifier
                                            .fillMaxWidth()
                                            .height(148.dp)
                                            .clip(RoundedCornerShape(8.dp))
                                            .border(1.dp, p.hairlineBorder, RoundedCornerShape(8.dp)),
                                        contentAlignment = Alignment.Center
                                    ) {
                                        Canvas(modifier = Modifier.fillMaxSize()) {
                                            val cell = 12.dp.toPx()
                                            val cols = (size.width / cell).toInt() + 1
                                            val rows = (size.height / cell).toInt() + 1
                                            val c1 = Color(0xFF26262A)
                                            val c2 = Color(0xFF1A1A1E)
                                            for (r in 0 until rows) {
                                                for (c in 0 until cols) {
                                                    drawRect(
                                                        color = if ((r + c) % 2 == 0) c1 else c2,
                                                        topLeft = Offset(c * cell, r * cell),
                                                        size = Size(cell, cell)
                                                    )
                                                }
                                            }
                                        }
                                        val cutBmp = cutoutPreviewBitmap
                                        if (cutBmp != null) {
                                            Image(
                                                bitmap = cutBmp.asImageBitmap(),
                                                contentDescription = "Cutout Preview",
                                                contentScale = ContentScale.Fit,
                                                modifier = Modifier.fillMaxSize().padding(8.dp)
                                            )
                                        } else {
                                            Text(
                                                if (isProcessingCutout) "Memproses flood-fill tepi..." else "Siap",
                                                color = p.textSecondary,
                                                fontSize = 11.sp
                                            )
                                        }
                                    }

                                    // Sliders: Sensitivitas (Tolerance), Feathering, Color Spill Cleanup
                                    Column(verticalArrangement = Arrangement.spacedBy(2.dp)) {
                                        Row(Modifier.fillMaxWidth(), horizontalArrangement = Arrangement.SpaceBetween) {
                                            Text("Sensitivitas Tepi (Tolerance)", color = p.textSecondary, fontSize = 10.5.sp)
                                            Text("${(cutoutTolerance * 100).toInt()}%", color = p.accent, fontSize = 10.5.sp, fontFamily = StudioMonoFamily, fontWeight = FontWeight.Bold)
                                        }
                                        Slider(
                                            value = cutoutTolerance,
                                            onValueChange = { cutoutTolerance = it },
                                            valueRange = 0.05f..0.60f,
                                            colors = SliderDefaults.colors(thumbColor = p.accent, activeTrackColor = p.accent)
                                        )
                                    }
                                    Row(horizontalArrangement = Arrangement.spacedBy(10.dp), modifier = Modifier.fillMaxWidth()) {
                                        Column(Modifier.weight(1f), verticalArrangement = Arrangement.spacedBy(2.dp)) {
                                            Row(Modifier.fillMaxWidth(), horizontalArrangement = Arrangement.SpaceBetween) {
                                                Text("Feather Tepi", color = p.textSecondary, fontSize = 10.sp)
                                                Text("${cutoutFeatherPx}px", color = p.textPrimary, fontSize = 10.sp, fontFamily = StudioMonoFamily)
                                            }
                                            Slider(
                                                value = cutoutFeatherPx.toFloat(),
                                                onValueChange = { cutoutFeatherPx = it.toInt().coerceIn(0, 3) },
                                                valueRange = 0f..3f,
                                                steps = 2,
                                                colors = SliderDefaults.colors(thumbColor = p.accent, activeTrackColor = p.accent)
                                            )
                                        }
                                        Column(Modifier.weight(1f), verticalArrangement = Arrangement.spacedBy(2.dp)) {
                                            Row(Modifier.fillMaxWidth(), horizontalArrangement = Arrangement.SpaceBetween) {
                                                Text("Spill Cleanup", color = p.textSecondary, fontSize = 10.sp)
                                                Text("${(cutoutSpillCleanup * 100).toInt()}%", color = p.textPrimary, fontSize = 10.sp, fontFamily = StudioMonoFamily)
                                            }
                                            Slider(
                                                value = cutoutSpillCleanup,
                                                onValueChange = { cutoutSpillCleanup = it },
                                                valueRange = 0f..1f,
                                                colors = SliderDefaults.colors(thumbColor = p.accent, activeTrackColor = p.accent)
                                            )
                                        }
                                    }

                                    // Save Cutout PNG Button
                                    Box(
                                        modifier = Modifier
                                            .fillMaxWidth()
                                            .clip(RoundedCornerShape(8.dp))
                                            .background(p.accent)
                                            .clickable {
                                                scope.launch {
                                                    val saved = withContext(Dispatchers.IO) {
                                                        val file = MediaAssetRepository.resolveFile(activity, asset.fileName) ?: return@withContext null
                                                        val fullBmp = BitmapFactory.decodeFile(file.absolutePath) ?: return@withContext null
                                                        val fullCut = SmartProductMediaTools.removeBackgroundBorderFloodFill(
                                                            source = fullBmp,
                                                            tolerance = cutoutTolerance,
                                                            featherPx = cutoutFeatherPx,
                                                            spillCleanup = cutoutSpillCleanup
                                                        )
                                                        SmartProductMediaTools.saveCutoutBitmapAsAsset(activity, fullCut, asset.alias)
                                                    }
                                                    if (saved != null) {
                                                        refreshTick++
                                                        onAssetsChanged()
                                                        Toast.makeText(activity, "PNG Transparan '${saved.alias}' disimpan!", Toast.LENGTH_SHORT).show()
                                                    }
                                                }
                                            }
                                            .padding(vertical = 8.dp)
                                            .testTag("save_cutout_png_button"),
                                        contentAlignment = Alignment.Center
                                    ) {
                                        Text("Simpan PNG Transparan (${asset.alias}_cutout)", color = p.onAccent, fontSize = 11.sp, fontWeight = FontWeight.Bold)
                                    }

                                    // Auto 60-30-10 Fine-Art Color Harmonizer
                                    val pal = extractedPalette
                                    if (pal != null) {
                                        HorizontalDivider(color = p.hairlineBorder)
                                        Text(
                                            "Auto 60-30-10 Fine-Art Color Harmonizer (WCAG ${pal.contrastRatio}:1)",
                                            color = p.textPrimary,
                                            fontSize = 11.5.sp,
                                            fontWeight = FontWeight.Bold,
                                            fontFamily = StudioSansFamily
                                        )
                                        FlowRow(
                                            modifier = Modifier.fillMaxWidth(),
                                            horizontalArrangement = Arrangement.spacedBy(8.dp),
                                            verticalArrangement = Arrangement.spacedBy(6.dp)
                                        ) {
                                            listOf(
                                                "60% Canvas" to pal.canvas60,
                                                "30% Plinth" to pal.surface30,
                                                "10% Accent" to pal.accent10,
                                                "Ink Text" to pal.inkText
                                            ).forEach { (label, hex) ->
                                                val swatchCol = runCatching { Color(android.graphics.Color.parseColor(hex)) }.getOrDefault(p.accent)
                                                Row(
                                                    modifier = Modifier
                                                        .clip(RoundedCornerShape(6.dp))
                                                        .background(p.surfaceTier2)
                                                        .border(1.dp, p.hairlineBorder, RoundedCornerShape(6.dp))
                                                        .clickable {
                                                            clipboard.setText(AnnotatedString(hex))
                                                            Toast.makeText(activity, "$label ($hex) disalin", Toast.LENGTH_SHORT).show()
                                                        }
                                                        .padding(horizontal = 7.dp, vertical = 4.dp),
                                                    verticalAlignment = Alignment.CenterVertically,
                                                    horizontalArrangement = Arrangement.spacedBy(5.dp)
                                                ) {
                                                    Box(
                                                        modifier = Modifier
                                                            .size(13.dp)
                                                            .clip(CircleShape)
                                                            .background(swatchCol)
                                                            .border(1.dp, p.textPrimary.copy(alpha = 0.45f), CircleShape)
                                                    )
                                                    Text("$label $hex", color = p.textPrimary, fontSize = 9.5.sp, fontFamily = StudioMonoFamily)
                                                }
                                            }
                                        }
                                        if (onApplyDkvPalette != null) {
                                            Box(
                                                modifier = Modifier
                                                    .fillMaxWidth()
                                                    .clip(RoundedCornerShape(8.dp))
                                                    .background(p.readyGreen.copy(alpha = 0.16f))
                                                    .border(1.dp, p.readyGreen.copy(alpha = 0.55f), RoundedCornerShape(8.dp))
                                                    .clickable {
                                                        onApplyDkvPalette(pal)
                                                        Toast.makeText(
                                                            activity,
                                                            "Palet 60-30-10 (${pal.canvas60} / ${pal.surface30} / ${pal.accent10}) diterapkan ke Props!",
                                                            Toast.LENGTH_SHORT
                                                        ).show()
                                                    }
                                                    .padding(vertical = 8.dp)
                                                    .testTag("apply_palette_60_30_10_button"),
                                                contentAlignment = Alignment.Center
                                            ) {
                                                Text("Terapkan Palet 60-30-10 ke Props", color = p.readyGreen, fontSize = 11.sp, fontWeight = FontWeight.Bold)
                                            }
                                        }
                                    }
                                }
                            }
                        }
                    }
                }
            }
        },
        confirmButton = {
            TextButton(onClick = onDismiss) { Text("Tutup", color = p.accent, fontWeight = FontWeight.SemiBold) }
        }
    )
}

/**
 * Viral Subtitle / Karaoke UI Panel:
 * - Supports standard .srt, timestamp lines, OR plain lines (auto-timed across project duration!)
 * - Supports all 4 presets: pill_highlight, universe_bold, toon_stroke, editorial_glass
 */
@OptIn(ExperimentalLayoutApi::class)
@Composable
fun ViralSubtitlePanel(
    config: StudioSubtitleConfig,
    isLight: Boolean = false,
    durationSeconds: Int = 10,
    onConfigChange: (StudioSubtitleConfig) -> Unit,
    onWriteBackToCode: () -> Unit
) {
    val p = LocalStudioPalette.current
    var expanded by remember { mutableStateOf(false) }

    Column(verticalArrangement = Arrangement.spacedBy(10.dp)) {
        Row(verticalAlignment = Alignment.CenterVertically, horizontalArrangement = Arrangement.spacedBy(8.dp)) {
            StudioIcon(CraftIcon.SUBTITLES, tint = p.accent, size = 18.dp)
            Column(Modifier.weight(1f)) {
                Text("Subtitle Karaoke", color = p.textPrimary, fontSize = 13.sp, fontWeight = FontWeight.SemiBold, fontFamily = StudioSansFamily)
                Text(
                    if (config.enabled && config.cues.isNotEmpty()) "${config.cues.size} baris aktif - gaya ${config.preset}"
                    else "Tempel .SRT atau teks baris biasa (auto-timing)",
                    color = if (config.enabled && config.cues.isNotEmpty()) p.readyGreen else p.textSecondary,
                    fontSize = 11.sp,
                    maxLines = 1,
                    overflow = TextOverflow.Ellipsis
                )
            }
            CraftActionChip(
                label = if (expanded) "Tutup" else "Atur SRT",
                filled = expanded,
                onClick = { expanded = !expanded },
                modifier = Modifier.testTag("toggle_subtitle_editor_button")
            )
            Box(
                modifier = Modifier
                    .clip(RoundedCornerShape(8.dp))
                    .background(if (config.enabled) p.readyGreen else p.surfaceTier2)
                    .border(1.dp, if (config.enabled) p.readyGreen else p.hairlineBorder, RoundedCornerShape(8.dp))
                    .clickable { onConfigChange(config.copy(enabled = !config.enabled)) }
                    .padding(horizontal = 10.dp, vertical = 6.dp)
                    .testTag("subtitle_enable_toggle")
            ) {
                Text(
                    if (config.enabled) "ON" else "OFF",
                    color = if (config.enabled) Color.White else p.textSecondary,
                    fontSize = 10.5.sp,
                    fontWeight = FontWeight.Bold,
                    fontFamily = StudioMonoFamily
                )
            }
        }

        if (expanded) {
            val presets = listOf(
                "pill_highlight" to "Pill Highlight",
                "universe_bold" to "Universe Bold",
                "toon_stroke" to "Toon Stroke",
                "editorial_glass" to "Editorial Glass"
            )
            FlowRow(
                modifier = Modifier.fillMaxWidth(),
                horizontalArrangement = Arrangement.spacedBy(6.dp),
                verticalArrangement = Arrangement.spacedBy(6.dp)
            ) {
                presets.forEach { (id, label) ->
                    val sel = config.preset == id
                    Box(
                        modifier = Modifier
                            .clip(RoundedCornerShape(8.dp))
                            .background(if (sel) p.accent else p.surfaceTier2)
                            .border(1.dp, if (sel) p.accent else p.hairlineBorder, RoundedCornerShape(8.dp))
                            .clickable { onConfigChange(config.copy(preset = id, enabled = true)) }
                            .padding(horizontal = 10.dp, vertical = 7.dp)
                    ) {
                        Text(label, color = if (sel) p.onAccent else p.textPrimary, fontSize = 11.sp, fontWeight = FontWeight.SemiBold, maxLines = 1, softWrap = false)
                    }
                }
            }

            Row(verticalAlignment = Alignment.CenterVertically, horizontalArrangement = Arrangement.spacedBy(8.dp)) {
                Text("Aksen:", color = p.textSecondary, fontSize = 11.sp)
                listOf("#3B82F6", "#EF4444", "#F59E0B", "#22C55E", "#A855F7").forEach { hex ->
                    val parsedCol = Color(android.graphics.Color.parseColor(hex))
                    val active = config.accentColor.equals(hex, true)
                    Box(
                        modifier = Modifier
                            .size(if (active) 24.dp else 20.dp)
                            .clip(CircleShape)
                            .background(parsedCol)
                            .border(if (active) 2.dp else 1.dp, p.textPrimary, CircleShape)
                            .clickable { onConfigChange(config.copy(accentColor = hex)) }
                    )
                }
            }

            OutlinedTextField(
                value = config.rawSrt,
                onValueChange = { raw ->
                    val cues = SrtSubtitleParser.parse(raw, durationSeconds.coerceAtLeast(1).toDouble())
                    onConfigChange(config.copy(rawSrt = raw, cues = cues, enabled = cues.isNotEmpty() || config.enabled))
                },
                modifier = Modifier.fillMaxWidth().height(126.dp).testTag("subtitle_srt_input"),
                shape = RoundedCornerShape(10.dp),
                textStyle = TextStyle(color = p.textPrimary, fontSize = 11.5.sp, fontFamily = StudioMonoFamily, lineHeight = 16.sp),
                placeholder = {
                    Text(
                        "Tempel .SRT, detik (0.2 - 2.4 : Teks), atau teks baris biasa (otomatis dibagi sesuai durasi video).",
                        fontSize = 11.sp,
                        color = p.textMuted
                    )
                },
                colors = OutlinedTextFieldDefaults.colors(
                    focusedBorderColor = p.accent,
                    unfocusedBorderColor = p.hairlineBorder,
                    focusedContainerColor = p.surfaceTier2,
                    unfocusedContainerColor = p.surfaceTier2
                )
            )

            Row(horizontalArrangement = Arrangement.spacedBy(8.dp), modifier = Modifier.fillMaxWidth()) {
                Box(
                    modifier = Modifier
                        .weight(1f)
                        .clip(RoundedCornerShape(10.dp))
                        .background(p.surfaceTier2)
                        .border(1.dp, p.hairlineBorder, RoundedCornerShape(10.dp))
                        .clickable {
                            val sample = "1\n00:00:00,200 --> 00:00:02,400\nRender video sinematik langsung dari HP!\n\n2\n00:00:02,500 --> 00:00:05,200\nStudio Craft v5.0 dengan 300+ SFX offline."
                            val parsed = SrtSubtitleParser.parse(sample, durationSeconds.coerceAtLeast(1).toDouble())
                            onConfigChange(config.copy(rawSrt = sample, cues = parsed, enabled = true))
                        }
                        .padding(vertical = 9.dp),
                    contentAlignment = Alignment.Center
                ) {
                    Text("Isi Contoh SRT", color = p.textPrimary, fontSize = 11.5.sp, fontWeight = FontWeight.Medium)
                }
                Box(
                    modifier = Modifier
                        .weight(1f)
                        .clip(RoundedCornerShape(10.dp))
                        .background(p.readyGreen.copy(alpha = 0.16f))
                        .border(1.dp, p.readyGreen.copy(alpha = 0.55f), RoundedCornerShape(10.dp))
                        .clickable { onWriteBackToCode() }
                        .padding(vertical = 9.dp)
                        .testTag("write_subtitles_to_code_button"),
                    contentAlignment = Alignment.Center
                ) {
                    Text("Tulis ke Kode", color = p.readyGreen, fontSize = 11.5.sp, fontWeight = FontWeight.Bold)
                }
            }
        }
    }
}

/**
 * Reusable Visual Prompt Wizard v6.0 content:
 * - Mode 0: "DKV Masterpiece / Affiliate" (6 Original Art Directions MP 01 - MP 06 + Product/Hook/3 Benefits/Photo Alias/Safe-Zone Platform + Anti-Cliché Fine-Art DKV Manifesto)
 * - Mode 1: "Studio Umum & 3D" (Full multi-line FlowRow feature selector, zero ellipsis truncation)
 * - Expandable prompt preview + 1-tap copy with confirmation toast
 */
@OptIn(ExperimentalLayoutApi::class)
@Composable
fun VisualPromptWizardContent(
    activity: MainActivity,
    defaultDurationSec: Int = 15,
    defaultAspect: String = "9:16",
    onCopied: (() -> Unit)? = null
) {
    val p = LocalStudioPalette.current
    val clipboard = LocalClipboardManager.current

    var wizardMode by remember { mutableIntStateOf(0) } // 0 = DKV Masterpiece / Affiliate, 1 = Studio Umum & 3D

    val styles = MasterPromptV50.WIZARD_STYLES
    val durations = remember { listOf(10, 15, 30, 45, 60, 90, 120, 180) }
    val aspects = remember { listOf("9:16", "16:9", "1:1", "4:5") }
    val allFeatures = MasterPromptV50.WIZARD_FEATURES
    val dkvDirections = MasterPromptV50.DKV_ART_DIRECTIONS
    val safePlatforms = remember {
        listOf(
            "TikTok Affiliate (Keranjang Kuning)",
            "Instagram Reels / Trial Reels",
            "Shopee Video Affiliate",
            "YouTube Shorts / Landscape"
        )
    }

    // DKV Masterpiece / Affiliate state
    var selectedArtDirectionId by remember { mutableStateOf(dkvDirections.first().id) }
    var dkvBrandName by remember { mutableStateOf("ATELIER BOTANICA") }
    var dkvProductName by remember { mutableStateOf("SERUM NEROLI N°01") }
    var dkvHook15s by remember { mutableStateOf("Cold-Pressed Botanical Alchemy") }
    var dkvBenefit1 by remember { mutableStateOf("99.4% Pure Neroli Distillate") }
    var dkvBenefit2 by remember { mutableStateOf("Micro-Barrier Lipid Lock 72H") }
    var dkvBenefit3 by remember { mutableStateOf("Dermatologist Archival Grade") }
    var dkvPhotoAlias by remember { mutableStateOf("produk") }
    var dkvCtaText by remember { mutableStateOf("CEK KERANJANG KUNING — EDISI TERBATAS") }
    var dkvSafePlatform by remember { mutableStateOf(safePlatforms.first()) }

    // General Studio state
    var selectedStyle by remember { mutableStateOf(styles.first().first) }
    var selectedDuration by remember { mutableIntStateOf(defaultDurationSec.coerceIn(5, 180)) }
    var selectedAspect by remember { mutableStateOf(if (defaultAspect in aspects) defaultAspect else "9:16") }
    var selectedFeatureIds by remember {
        mutableStateOf(setOf("dkv_golden_ratio", "affiliate_callout_kit", "safe_layout", "smart_transitions", "studio_sfx"))
    }
    var lastFocusedFeatureId by remember { mutableStateOf("dkv_golden_ratio") }
    var selectedNetworkAssetMode by remember { mutableStateOf(MasterPromptV50.HYBRID_ASSET_MODES.first().first) }
    var customBrief by remember { mutableStateOf("") }
    var showPreview by remember { mutableStateOf(false) }

    val builtPrompt = remember(
        wizardMode,
        selectedArtDirectionId,
        dkvBrandName,
        dkvProductName,
        dkvHook15s,
        dkvBenefit1,
        dkvBenefit2,
        dkvBenefit3,
        dkvPhotoAlias,
        dkvCtaText,
        dkvSafePlatform,
        customBrief,
        selectedAspect,
        selectedDuration,
        selectedStyle,
        selectedFeatureIds,
        selectedNetworkAssetMode
    ) {
        if (wizardMode == 0) {
            MasterPromptV50.buildDkvAffiliateWizardPrompt(
                artDirectionId = selectedArtDirectionId,
                productName = dkvProductName,
                brandName = dkvBrandName,
                hook15s = dkvHook15s,
                benefit1 = dkvBenefit1,
                benefit2 = dkvBenefit2,
                benefit3 = dkvBenefit3,
                photoAssetAlias = dkvPhotoAlias,
                ctaText = dkvCtaText,
                platformSafeZone = dkvSafePlatform,
                aspect = selectedAspect,
                durationSeconds = selectedDuration,
                networkAssetMode = selectedNetworkAssetMode
            )
        } else {
            MasterPromptV50.buildWizardPrompt(
                topic = customBrief,
                aspect = selectedAspect,
                durationSeconds = selectedDuration,
                styleTitle = selectedStyle,
                selectedFeatureIds = selectedFeatureIds,
                networkAssetMode = selectedNetworkAssetMode
            )
        }
    }

    Column(verticalArrangement = Arrangement.spacedBy(12.dp)) {
        // Mode Switcher: DKV Masterpiece / Affiliate vs Studio Umum & 3D
        Row(
            modifier = Modifier
                .fillMaxWidth()
                .clip(RoundedCornerShape(10.dp))
                .background(p.surfaceTier2)
                .border(1.dp, p.hairlineBorder, RoundedCornerShape(10.dp))
                .padding(3.dp),
            horizontalArrangement = Arrangement.spacedBy(4.dp)
        ) {
            listOf("DKV Masterpiece / Affiliate", "Studio Umum & 3D").forEachIndexed { idx, label ->
                val active = wizardMode == idx
                Box(
                    modifier = Modifier
                        .weight(1f)
                        .clip(RoundedCornerShape(8.dp))
                        .background(if (active) p.accent else Color.Transparent)
                        .clickable { wizardMode = idx }
                        .padding(vertical = 8.dp)
                        .testTag("wizard_mode_tab_$idx"),
                    contentAlignment = Alignment.Center
                ) {
                    Text(
                        text = label,
                        color = if (active) p.onAccent else p.textPrimary,
                        fontSize = 11.sp,
                        fontWeight = if (active) FontWeight.Bold else FontWeight.Medium,
                        maxLines = 1,
                        softWrap = false
                    )
                }
            }
        }

        // Hybrid v9 Asset Mode Switcher: Offline 100% vs Hybrid Cloud v9 (Online + Offline Fallback)
        Column(verticalArrangement = Arrangement.spacedBy(6.dp)) {
            Text(
                "Mode Aset Jaringan ${AppVersion.DISPLAY} (Anti Layar Hitam)",
                color = p.textPrimary,
                fontSize = 12.sp,
                fontWeight = FontWeight.SemiBold,
                fontFamily = StudioSansFamily
            )
            Row(
                modifier = Modifier
                    .fillMaxWidth()
                    .clip(RoundedCornerShape(10.dp))
                    .background(p.surfaceTier2)
                    .border(1.dp, p.hairlineBorder, RoundedCornerShape(10.dp))
                    .padding(3.dp),
                horizontalArrangement = Arrangement.spacedBy(4.dp)
            ) {
                MasterPromptV50.HYBRID_ASSET_MODES.forEach { (modeId, modeLabel) ->
                    val active = selectedNetworkAssetMode == modeId
                    Box(
                        modifier = Modifier
                            .weight(1f)
                            .clip(RoundedCornerShape(8.dp))
                            .background(if (active) p.accentSoft else Color.Transparent)
                            .border(1.dp, if (active) p.accent else Color.Transparent, RoundedCornerShape(8.dp))
                            .clickable { selectedNetworkAssetMode = modeId }
                            .padding(horizontal = 8.dp, vertical = 7.dp)
                            .testTag("wizard_asset_mode_$modeId"),
                        contentAlignment = Alignment.Center
                    ) {
                        Text(
                            text = modeLabel,
                            color = if (active) p.accent else p.textSecondary,
                            fontSize = 10.5.sp,
                            fontWeight = if (active) FontWeight.Bold else FontWeight.Medium,
                            maxLines = 1,
                            softWrap = false
                        )
                    }
                }
            }
        }

        if (wizardMode == 0) {
            // 1. Pilih 1 dari 6 Aliran Seni Rupa Orisinal (MP 01 - MP 06)
            Column(verticalArrangement = Arrangement.spacedBy(6.dp)) {
                Text(
                    "1. Aliran Art Direction Orisinal (MP 01 - MP 06)",
                    color = p.textPrimary,
                    fontSize = 12.sp,
                    fontWeight = FontWeight.SemiBold,
                    fontFamily = StudioSansFamily
                )
                FlowRow(
                    modifier = Modifier.fillMaxWidth(),
                    horizontalArrangement = Arrangement.spacedBy(8.dp),
                    verticalArrangement = Arrangement.spacedBy(8.dp)
                ) {
                    dkvDirections.forEach { dir ->
                        val active = dir.id == selectedArtDirectionId
                        Box(
                            modifier = Modifier
                                .clip(RoundedCornerShape(8.dp))
                                .background(if (active) p.accent else p.surfaceTier2)
                                .border(1.dp, if (active) p.accent else p.hairlineBorder, RoundedCornerShape(8.dp))
                                .clickable { selectedArtDirectionId = dir.id }
                                .padding(horizontal = 10.dp, vertical = 7.dp)
                                .testTag("dkv_direction_chip_${dir.codeTag.replace(" ", "_")}")
                        ) {
                            Text(
                                text = "${dir.codeTag}: ${dir.title}",
                                color = if (active) p.onAccent else p.textPrimary,
                                fontSize = 11.sp,
                                fontWeight = if (active) FontWeight.Bold else FontWeight.Normal
                            )
                        }
                    }
                }
                val activeDir = dkvDirections.firstOrNull { it.id == selectedArtDirectionId }
                if (activeDir != null) {
                    Text(
                        text = "Disiplin Seni Rupa: ${activeDir.discipline}",
                        color = p.accent,
                        fontSize = 10.5.sp,
                        fontFamily = StudioMonoFamily,
                        lineHeight = 14.sp
                    )
                }
            }

            // 2. Identitas Produk, Hook 1.5s & Alias Foto Lokal
            Column(verticalArrangement = Arrangement.spacedBy(8.dp)) {
                Text(
                    "2. Identitas Produk, Hook 1.5 Detik & Aset Foto",
                    color = p.textPrimary,
                    fontSize = 12.sp,
                    fontWeight = FontWeight.SemiBold,
                    fontFamily = StudioSansFamily
                )
                Row(horizontalArrangement = Arrangement.spacedBy(8.dp), modifier = Modifier.fillMaxWidth()) {
                    OutlinedTextField(
                        value = dkvBrandName,
                        onValueChange = { dkvBrandName = it.take(60) },
                        singleLine = true,
                        label = { Text("Maison / Brand", fontSize = 10.5.sp) },
                        modifier = Modifier.weight(1f),
                        shape = RoundedCornerShape(9.dp),
                        textStyle = TextStyle(color = p.textPrimary, fontSize = 11.5.sp)
                    )
                    OutlinedTextField(
                        value = dkvPhotoAlias,
                        onValueChange = { dkvPhotoAlias = it.take(36) },
                        singleLine = true,
                        label = { Text("Alias Foto (Media)", fontSize = 10.5.sp) },
                        modifier = Modifier.weight(1f),
                        shape = RoundedCornerShape(9.dp),
                        textStyle = TextStyle(color = p.textPrimary, fontSize = 11.5.sp, fontFamily = StudioMonoFamily)
                    )
                }
                OutlinedTextField(
                    value = dkvProductName,
                    onValueChange = { dkvProductName = it.take(80) },
                    singleLine = true,
                    label = { Text("Nama Produk Utama", fontSize = 10.5.sp) },
                    modifier = Modifier.fillMaxWidth(),
                    shape = RoundedCornerShape(9.dp),
                    textStyle = TextStyle(color = p.textPrimary, fontSize = 11.5.sp)
                )
                OutlinedTextField(
                    value = dkvHook15s,
                    onValueChange = { dkvHook15s = it.take(120) },
                    singleLine = true,
                    label = { Text("Hook 1.5 Detik Pertama", fontSize = 10.5.sp) },
                    modifier = Modifier.fillMaxWidth(),
                    shape = RoundedCornerShape(9.dp),
                    textStyle = TextStyle(color = p.textPrimary, fontSize = 11.5.sp)
                )
            }

            // 3. 3 Keunggulan Utama & Teks CTA Safe-Zone
            Column(verticalArrangement = Arrangement.spacedBy(8.dp)) {
                Text(
                    "3. 3 Keunggulan Spesifikasi & CTA Safe-Zone",
                    color = p.textPrimary,
                    fontSize = 12.sp,
                    fontWeight = FontWeight.SemiBold,
                    fontFamily = StudioSansFamily
                )
                OutlinedTextField(
                    value = dkvBenefit1,
                    onValueChange = { dkvBenefit1 = it.take(100) },
                    singleLine = true,
                    label = { Text("Keunggulan 1 (Spec Callout Pin)", fontSize = 10.5.sp) },
                    modifier = Modifier.fillMaxWidth(),
                    shape = RoundedCornerShape(9.dp),
                    textStyle = TextStyle(color = p.textPrimary, fontSize = 11.5.sp)
                )
                OutlinedTextField(
                    value = dkvBenefit2,
                    onValueChange = { dkvBenefit2 = it.take(100) },
                    singleLine = true,
                    label = { Text("Keunggulan 2 (Spec Callout / Macro)", fontSize = 10.5.sp) },
                    modifier = Modifier.fillMaxWidth(),
                    shape = RoundedCornerShape(9.dp),
                    textStyle = TextStyle(color = p.textPrimary, fontSize = 11.5.sp)
                )
                OutlinedTextField(
                    value = dkvBenefit3,
                    onValueChange = { dkvBenefit3 = it.take(100) },
                    singleLine = true,
                    label = { Text("Keunggulan 3 (Clinical Proof Card)", fontSize = 10.5.sp) },
                    modifier = Modifier.fillMaxWidth(),
                    shape = RoundedCornerShape(9.dp),
                    textStyle = TextStyle(color = p.textPrimary, fontSize = 11.5.sp)
                )
                OutlinedTextField(
                    value = dkvCtaText,
                    onValueChange = { dkvCtaText = it.take(100) },
                    singleLine = true,
                    label = { Text("Teks Call-To-Action (CTA)", fontSize = 10.5.sp) },
                    modifier = Modifier.fillMaxWidth(),
                    shape = RoundedCornerShape(9.dp),
                    textStyle = TextStyle(color = p.textPrimary, fontSize = 11.5.sp)
                )
            }

            // 4. Platform Safe-Zone, Durasi & Rasio
            Column(verticalArrangement = Arrangement.spacedBy(6.dp)) {
                Text(
                    "4. Platform Safe-Zone, Durasi (15-60s) & Rasio",
                    color = p.textPrimary,
                    fontSize = 12.sp,
                    fontWeight = FontWeight.SemiBold,
                    fontFamily = StudioSansFamily
                )
                FlowRow(
                    modifier = Modifier.fillMaxWidth(),
                    horizontalArrangement = Arrangement.spacedBy(6.dp),
                    verticalArrangement = Arrangement.spacedBy(6.dp)
                ) {
                    safePlatforms.forEach { plat ->
                        val active = plat == dkvSafePlatform
                        Box(
                            modifier = Modifier
                                .clip(RoundedCornerShape(8.dp))
                                .background(if (active) p.accentSoft else p.surfaceTier2)
                                .border(1.dp, if (active) p.accent else p.hairlineBorder, RoundedCornerShape(8.dp))
                                .clickable { dkvSafePlatform = plat }
                                .padding(horizontal = 9.dp, vertical = 6.dp)
                        ) {
                            Text(
                                text = plat,
                                color = if (active) p.accent else p.textPrimary,
                                fontSize = 10.5.sp,
                                fontWeight = if (active) FontWeight.Bold else FontWeight.Normal
                            )
                        }
                    }
                }
            }
        } else {
            // 1. Gaya Visual Umum
            Column(verticalArrangement = Arrangement.spacedBy(6.dp)) {
                Text("1. Gaya Visual Utama", color = p.textPrimary, fontSize = 12.sp, fontWeight = FontWeight.SemiBold, fontFamily = StudioSansFamily)
                FlowRow(
                    modifier = Modifier.fillMaxWidth(),
                    horizontalArrangement = Arrangement.spacedBy(8.dp),
                    verticalArrangement = Arrangement.spacedBy(8.dp)
                ) {
                    styles.forEach { (title, _) ->
                        val active = title == selectedStyle
                        Box(
                            modifier = Modifier
                                .clip(RoundedCornerShape(8.dp))
                                .background(if (active) p.accent else p.surfaceTier2)
                                .border(1.dp, if (active) p.accent else p.hairlineBorder, RoundedCornerShape(8.dp))
                                .clickable { selectedStyle = title }
                                .padding(horizontal = 10.dp, vertical = 7.dp)
                        ) {
                            Text(
                                text = title,
                                color = if (active) p.onAccent else p.textPrimary,
                                fontSize = 11.sp,
                                fontWeight = if (active) FontWeight.SemiBold else FontWeight.Normal
                            )
                        }
                    }
                }
            }
        }

        // Durasi & Rasio Aspek (Shared across both modes)
        Column(verticalArrangement = Arrangement.spacedBy(6.dp)) {
            Text("Durasi & Rasio Aspek", color = p.textPrimary, fontSize = 12.sp, fontWeight = FontWeight.SemiBold, fontFamily = StudioSansFamily)
            FlowRow(
                modifier = Modifier.fillMaxWidth(),
                horizontalArrangement = Arrangement.spacedBy(6.dp),
                verticalArrangement = Arrangement.spacedBy(6.dp)
            ) {
                durations.forEach { d ->
                    val active = d == selectedDuration
                    Box(
                        modifier = Modifier
                            .clip(RoundedCornerShape(8.dp))
                            .background(if (active) p.accent else p.surfaceTier2)
                            .border(1.dp, if (active) p.accent else p.hairlineBorder, RoundedCornerShape(8.dp))
                            .clickable { selectedDuration = d }
                            .padding(horizontal = 10.dp, vertical = 6.dp)
                    ) {
                        Text("${d}s", color = if (active) p.onAccent else p.textPrimary, fontSize = 11.sp, fontFamily = StudioMonoFamily, fontWeight = FontWeight.SemiBold)
                    }
                }
            }
            FlowRow(
                modifier = Modifier.fillMaxWidth(),
                horizontalArrangement = Arrangement.spacedBy(6.dp),
                verticalArrangement = Arrangement.spacedBy(6.dp)
            ) {
                aspects.forEach { asp ->
                    val active = asp == selectedAspect
                    Box(
                        modifier = Modifier
                            .clip(RoundedCornerShape(8.dp))
                            .background(if (active) p.readyGreen else p.surfaceTier2)
                            .border(1.dp, if (active) p.readyGreen else p.hairlineBorder, RoundedCornerShape(8.dp))
                            .clickable { selectedAspect = asp }
                            .padding(horizontal = 11.dp, vertical = 6.dp)
                    ) {
                        Text(asp, color = if (active) Color.White else p.textPrimary, fontSize = 11.sp, fontFamily = StudioMonoFamily, fontWeight = FontWeight.SemiBold)
                    }
                }
            }
        }

        if (wizardMode == 1) {
            // 3. Fitur Aktif (Multi-line FlowRow, 100% utuh tanpa elipsis terpotong!)
            Column(verticalArrangement = Arrangement.spacedBy(6.dp)) {
                Text(
                    "3. Fitur ${AppVersion.DISPLAY} Aktif (${selectedFeatureIds.size} dipilih)",
                    color = p.textPrimary,
                    fontSize = 12.sp,
                    fontWeight = FontWeight.SemiBold,
                    fontFamily = StudioSansFamily
                )
                FlowRow(
                    modifier = Modifier.fillMaxWidth(),
                    horizontalArrangement = Arrangement.spacedBy(8.dp),
                    verticalArrangement = Arrangement.spacedBy(8.dp)
                ) {
                    allFeatures.forEach { feat ->
                        val active = feat.id in selectedFeatureIds
                        Row(
                            modifier = Modifier
                                .clip(RoundedCornerShape(8.dp))
                                .background(if (active) p.accentSoft else p.surfaceTier2)
                                .border(1.dp, if (active) p.accent else p.hairlineBorder, RoundedCornerShape(8.dp))
                                .clickable {
                                    lastFocusedFeatureId = feat.id
                                    selectedFeatureIds = if (active) selectedFeatureIds - feat.id else selectedFeatureIds + feat.id
                                }
                                .padding(horizontal = 10.dp, vertical = 7.dp),
                            verticalAlignment = Alignment.CenterVertically,
                            horizontalArrangement = Arrangement.spacedBy(5.dp)
                        ) {
                            StudioIcon(
                                icon = if (active) CraftIcon.CHECK else CraftIcon.PLUS,
                                tint = if (active) p.accent else p.textMuted,
                                size = 12.dp
                            )
                            Text(
                                text = feat.label,
                                color = if (active) p.accent else p.textPrimary,
                                fontSize = 11.sp,
                                fontWeight = if (active) FontWeight.SemiBold else FontWeight.Normal
                            )
                        }
                    }
                }
                val focusedFeature = allFeatures.firstOrNull { it.id == lastFocusedFeatureId }
                if (focusedFeature != null) {
                    Text(
                        text = "${focusedFeature.label}: ${focusedFeature.shortDesc}",
                        color = p.textSecondary,
                        fontSize = 11.sp,
                        lineHeight = 15.sp
                    )
                }
            }

            // 4. Topik / Cerita Video
            Column(verticalArrangement = Arrangement.spacedBy(6.dp)) {
                Text("4. Topik / Cerita Video (Opsional)", color = p.textPrimary, fontSize = 12.sp, fontWeight = FontWeight.SemiBold, fontFamily = StudioSansFamily)
                OutlinedTextField(
                    value = customBrief,
                    onValueChange = { customBrief = it.take(400) },
                    modifier = Modifier.fillMaxWidth(),
                    shape = RoundedCornerShape(10.dp),
                    placeholder = {
                        Text(
                            "Contoh: Explainer 30 detik tentang cara kerja baterai solid-state dengan diagram cutaway dan transisi cepat.",
                            fontSize = 11.sp,
                            color = p.textMuted
                        )
                    },
                    textStyle = TextStyle(color = p.textPrimary, fontSize = 12.sp),
                    colors = OutlinedTextFieldDefaults.colors(
                        focusedBorderColor = p.accent,
                        unfocusedBorderColor = p.hairlineBorder,
                        focusedContainerColor = p.surfaceTier2,
                        unfocusedContainerColor = p.surfaceTier2
                    )
                )
            }
        }

        // Preview & Copy row
        Row(horizontalArrangement = Arrangement.spacedBy(8.dp), modifier = Modifier.fillMaxWidth()) {
            Box(
                modifier = Modifier
                    .weight(1f)
                    .clip(RoundedCornerShape(10.dp))
                    .background(p.surfaceTier2)
                    .border(1.dp, p.hairlineBorder, RoundedCornerShape(10.dp))
                    .clickable { showPreview = !showPreview }
                    .padding(vertical = 10.dp),
                contentAlignment = Alignment.Center
            ) {
                Text(if (showPreview) "Tutup Preview" else "Preview Prompt", color = p.textPrimary, fontSize = 11.5.sp, fontWeight = FontWeight.Medium)
            }
            Box(
                modifier = Modifier
                    .weight(1.4f)
                    .clip(RoundedCornerShape(10.dp))
                    .background(p.accent)
                    .clickable {
                        clipboard.setText(AnnotatedString(builtPrompt))
                        Toast.makeText(activity, "Prompt Wizard ${AppVersion.DISPLAY} disalin! Tempel ke Gemini/Claude.", Toast.LENGTH_LONG).show()
                        onCopied?.invoke()
                    }
                    .padding(vertical = 10.dp)
                    .testTag("wizard_copy_prompt_button"),
                contentAlignment = Alignment.Center
            ) {
                Row(verticalAlignment = Alignment.CenterVertically, horizontalArrangement = Arrangement.spacedBy(6.dp)) {
                    StudioIcon(CraftIcon.COPY, tint = p.onAccent, size = 14.dp)
                    Text(
                        if (wizardMode == 0) "Salin Prompt DKV ${AppVersion.DISPLAY}" else "Salin Prompt ${AppVersion.DISPLAY}",
                        color = p.onAccent,
                        fontSize = 11.5.sp,
                        fontWeight = FontWeight.Bold
                    )
                }
            }
        }

        // Dedicated 1-Tap Quick Copy Buttons: Remotion TSX v8.0 vs Master Prompt Full v8.0
        Row(horizontalArrangement = Arrangement.spacedBy(8.dp), modifier = Modifier.fillMaxWidth()) {
            CraftActionChip(
                label = "Salin Skill Remotion TSX ${AppVersion.DISPLAY}",
                icon = CraftIcon.CODE,
                filled = false,
                onClick = {
                    clipboard.setText(AnnotatedString(MasterPromptV50.buildRemotionTsxSkillPrompt()))
                    Toast.makeText(activity, "Skill Remotion TSX ${AppVersion.DISPLAY} disalin!", Toast.LENGTH_LONG).show()
                    onCopied?.invoke()
                },
                modifier = Modifier.weight(1f).testTag("copy_remotion_tsx_skill_button")
            )
            CraftActionChip(
                label = "Salin Master Prompt Full ${AppVersion.DISPLAY}",
                icon = CraftIcon.COPY,
                filled = false,
                onClick = {
                    clipboard.setText(AnnotatedString(MasterPromptV50.buildCopyablePrompt()))
                    Toast.makeText(activity, "Master Prompt Full ${AppVersion.DISPLAY} disalin!", Toast.LENGTH_LONG).show()
                    onCopied?.invoke()
                },
                modifier = Modifier.weight(1f).testTag("copy_full_master_prompt_button")
            )
        }

        if (showPreview) {
            Box(
                modifier = Modifier
                    .fillMaxWidth()
                    .heightIn(max = 180.dp)
                    .clip(RoundedCornerShape(10.dp))
                    .background(p.codeBg)
                    .border(1.dp, p.hairlineBorder, RoundedCornerShape(10.dp))
                    .verticalScroll(rememberScrollState())
                    .padding(10.dp)
            ) {
                Text(
                    text = builtPrompt,
                    color = p.codeInk,
                    fontSize = 10.sp,
                    fontFamily = StudioMonoFamily,
                    lineHeight = 14.sp
                )
            }
        }
    }
}

@Composable
fun VisualPromptWizardDialog(
    activity: MainActivity,
    isLight: Boolean = false,
    defaultDurationSec: Int = 15,
    defaultAspect: String = "9:16",
    onDismiss: () -> Unit
) {
    val p = LocalStudioPalette.current
    AlertDialog(
        onDismissRequest = onDismiss,
        containerColor = p.modalSurface,
        title = {
            Row(verticalAlignment = Alignment.CenterVertically, horizontalArrangement = Arrangement.spacedBy(8.dp)) {
                StudioIcon(CraftIcon.WAND, tint = p.accent, size = 18.dp)
                Column {
                    Text("Prompt Wizard ${AppVersion.DISPLAY}", color = p.textPrimary, fontWeight = FontWeight.Bold, fontSize = 16.sp, fontFamily = StudioSansFamily)
                    Text("Rakit spesifikasi video siap tempel ke AI eksternal", color = p.textSecondary, fontSize = 11.sp)
                }
            }
        },
        text = {
            Column(
                modifier = Modifier
                    .fillMaxWidth()
                    .heightIn(max = 460.dp)
                    .verticalScroll(rememberScrollState())
            ) {
                VisualPromptWizardContent(
                    activity = activity,
                    defaultDurationSec = defaultDurationSec,
                    defaultAspect = defaultAspect,
                    onCopied = onDismiss
                )
            }
        },
        confirmButton = {
            TextButton(onClick = onDismiss) {
                Text("Tutup", color = p.textSecondary, fontWeight = FontWeight.Medium)
            }
        }
    )
}

/**
 * Studio Hub Screen (replaces raw Markdown DocsScreen):
 * 3 structured sub-tabs:
 * 1. Fitur & Demo (Interactive capability cards with 1-tap "Buka Demo" and "Salin Snippet")
 * 2. Prompt Wizard (Embedded Prompt Wizard v8.0 + Salin Skill Remotion TSX v8.0 + Salin Master Prompt Full v8.0)
 * 3. SKILL.md v8.0 (Native Compose Markdown Renderer with dark code blocks & copy buttons, zero raw ## or **)
 */
@Composable
fun StudioHubScreen(
    activity: MainActivity,
    defaultDurationSec: Int,
    defaultAspect: String,
    onLoadDemo: (title: String, script: String) -> Unit,
    onSaveDocs: () -> Unit
) {
    val p = LocalStudioPalette.current
    val clipboard = LocalClipboardManager.current
    var activeSubTab by remember { mutableIntStateOf(0) }
    var searchQuery by remember { mutableStateOf("") }
    val skillMarkdown = remember {
        runCatching { activity.assets.open("docs/skill.md").bufferedReader().use { it.readText() } }
            .getOrDefault("# SKILL.md ${AppVersion.DISPLAY}\nDokumentasi tidak ditemukan.")
    }

    Column(
        modifier = Modifier
            .fillMaxSize()
            .verticalScroll(rememberScrollState())
            .padding(start = 16.dp, end = 16.dp, top = 6.dp, bottom = 110.dp),
        verticalArrangement = Arrangement.spacedBy(12.dp)
    ) {
        Column(verticalArrangement = Arrangement.spacedBy(2.dp)) {
            Row(verticalAlignment = Alignment.CenterVertically, horizontalArrangement = Arrangement.spacedBy(8.dp)) {
                Text(
                    "Studio Hub",
                    color = p.textPrimary,
                    fontSize = 21.sp,
                    fontWeight = FontWeight.Bold,
                    fontFamily = StudioSerifFamily
                )
                Box(
                    modifier = Modifier
                        .liquidGlass(cornerRadius = 50.dp, strong = true, accentTint = p.accent)
                        .padding(horizontal = 8.dp, vertical = 2.dp)
                ) {
                    Text(
                        AppVersion.DISPLAY,
                        color = p.accent,
                        fontSize = 10.sp,
                        fontWeight = FontWeight.Bold,
                        fontFamily = StudioMonoFamily
                    )
                }
            }
            Text(
                "Eksplorasi fitur ${AppVersion.DISPLAY}, rakit prompt AI, dan baca referensi SKILL.md.",
                color = p.textSecondary,
                fontSize = 12.sp,
                fontFamily = StudioSansFamily
            )
        }

        // 3 Segmented Sub-tabs (Liquid Glass Pill Bar — zero clipping on SKILL.md)
        val tabs = listOf("Fitur & Demo", "Prompt Wizard", "SKILL.md")
        Row(
            modifier = Modifier
                .fillMaxWidth()
                .liquidGlass(cornerRadius = 50.dp, strong = false)
                .padding(4.dp),
            horizontalArrangement = Arrangement.spacedBy(4.dp)
        ) {
            tabs.forEachIndexed { idx, label ->
                val sel = activeSubTab == idx
                Box(
                    modifier = Modifier
                        .weight(1f)
                        .then(
                            if (sel) {
                                Modifier.liquidGlass(cornerRadius = 50.dp, strong = true, accentTint = p.accent)
                            } else {
                                Modifier.clip(RoundedCornerShape(50))
                            }
                        )
                        .clickable { activeSubTab = idx }
                        .padding(horizontal = 6.dp, vertical = 9.dp),
                    contentAlignment = Alignment.Center
                ) {
                    Text(
                        text = label,
                        color = if (sel) p.textPrimary else p.textSecondary,
                        fontSize = 11.5.sp,
                        fontWeight = if (sel) FontWeight.Bold else FontWeight.Medium,
                        fontFamily = StudioSansFamily,
                        maxLines = 1,
                        softWrap = false,
                        overflow = TextOverflow.Ellipsis
                    )
                }
            }
        }

        when (activeSubTab) {
            0 -> {
                // v12.0 Aether Engine Executable Showcase Demos (PBR 3D, 2.5D Parallax, AgX LookDev, 9-Frame Storyboard)
                val aetherDemos = remember { buildAetherV125HubDemos() }
                aetherDemos.forEach { demo ->
                    Column(
                        modifier = Modifier
                            .fillMaxWidth()
                            .liquidGlass(cornerRadius = 22.dp, strong = true, accentTint = p.accent)
                            .padding(15.dp),
                        verticalArrangement = Arrangement.spacedBy(8.dp)
                    ) {
                        Row(verticalAlignment = Alignment.CenterVertically, horizontalArrangement = Arrangement.spacedBy(8.dp)) {
                            Box(
                                modifier = Modifier
                                    .clip(RoundedCornerShape(50))
                                    .background(p.accent.copy(alpha = 0.20f))
                                    .padding(horizontal = 9.dp, vertical = 3.dp)
                            ) {
                                Text(demo.category, color = p.accent, fontSize = 10.sp, fontWeight = FontWeight.Bold, fontFamily = StudioSansFamily)
                            }
                            Text(
                                demo.apiTag,
                                color = p.textMuted,
                                fontSize = 10.sp,
                                fontFamily = StudioMonoFamily,
                                maxLines = 1,
                                overflow = TextOverflow.Ellipsis,
                                modifier = Modifier.weight(1f)
                            )
                        }
                        Text(demo.title, color = p.textPrimary, fontSize = 15.sp, fontWeight = FontWeight.Bold, fontFamily = StudioSansFamily)
                        Text(demo.purpose, color = p.textSecondary, fontSize = 12.sp, lineHeight = 17.sp, fontFamily = StudioSansFamily)
                        Box(
                            modifier = Modifier
                                .fillMaxWidth()
                                .clip(RoundedCornerShape(14.dp))
                                .background(p.codeBg)
                                .border(1.dp, p.hairlineBorder, RoundedCornerShape(14.dp))
                                .padding(10.dp)
                        ) {
                            Text(demo.snippet, color = p.codeInk, fontSize = 10.5.sp, fontFamily = StudioMonoFamily, lineHeight = 15.sp)
                        }
                        Row(horizontalArrangement = Arrangement.spacedBy(8.dp), modifier = Modifier.fillMaxWidth()) {
                            Box(
                                modifier = Modifier
                                    .weight(1f)
                                    .clip(RoundedCornerShape(50))
                                    .background(p.accent)
                                    .clickable { onLoadDemo(demo.title, demo.demoScript) }
                                    .padding(vertical = 9.dp),
                                contentAlignment = Alignment.Center
                            ) {
                                Row(verticalAlignment = Alignment.CenterVertically, horizontalArrangement = Arrangement.spacedBy(6.dp)) {
                                    StudioIcon(CraftIcon.PLAY, tint = p.onAccent, size = 13.dp)
                                    Text("Buka Demo", color = p.onAccent, fontSize = 11.5.sp, fontWeight = FontWeight.Bold, fontFamily = StudioSansFamily)
                                }
                            }
                            Box(
                                modifier = Modifier
                                    .weight(1f)
                                    .liquidGlass(cornerRadius = 50.dp, strong = true)
                                    .clickable {
                                        clipboard.setText(AnnotatedString(demo.snippet))
                                        Toast.makeText(activity, "Snippet '${demo.title}' disalin", Toast.LENGTH_SHORT).show()
                                    }
                                    .padding(vertical = 9.dp),
                                contentAlignment = Alignment.Center
                            ) {
                                Row(verticalAlignment = Alignment.CenterVertically, horizontalArrangement = Arrangement.spacedBy(6.dp)) {
                                    StudioIcon(CraftIcon.COPY, tint = p.textPrimary, size = 13.dp)
                                    Text("Salin Snippet", color = p.textPrimary, fontSize = 11.5.sp, fontWeight = FontWeight.SemiBold, fontFamily = StudioSansFamily)
                                }
                            }
                        }
                    }
                }

                // Interactive Feature Explorer (Studio Craft Classic & Multi-Engine Demos)
                MasterPromptV50.FEATURE_DEMOS.forEach { demo ->
                    Column(
                        modifier = Modifier
                            .fillMaxWidth()
                            .liquidGlass(cornerRadius = 22.dp, strong = false)
                            .padding(15.dp),
                        verticalArrangement = Arrangement.spacedBy(8.dp)
                    ) {
                        Row(verticalAlignment = Alignment.CenterVertically, horizontalArrangement = Arrangement.spacedBy(8.dp)) {
                            Box(
                                modifier = Modifier
                                    .clip(RoundedCornerShape(50))
                                    .background(p.accentSoft)
                                    .padding(horizontal = 9.dp, vertical = 3.dp)
                            ) {
                                Text(demo.category, color = p.accent, fontSize = 10.sp, fontWeight = FontWeight.Bold, fontFamily = StudioSansFamily)
                            }
                            Text(
                                demo.apiTag,
                                color = p.textMuted,
                                fontSize = 10.sp,
                                fontFamily = StudioMonoFamily,
                                maxLines = 1,
                                overflow = TextOverflow.Ellipsis,
                                modifier = Modifier.weight(1f)
                            )
                        }
                        Text(demo.title, color = p.textPrimary, fontSize = 15.sp, fontWeight = FontWeight.Bold, fontFamily = StudioSansFamily)
                        Text(demo.purpose, color = p.textSecondary, fontSize = 12.sp, lineHeight = 17.sp, fontFamily = StudioSansFamily)
                        Box(
                            modifier = Modifier
                                .fillMaxWidth()
                                .clip(RoundedCornerShape(14.dp))
                                .background(p.codeBg)
                                .border(1.dp, p.hairlineBorder, RoundedCornerShape(14.dp))
                                .padding(10.dp)
                        ) {
                            Text(demo.snippet, color = p.codeInk, fontSize = 10.5.sp, fontFamily = StudioMonoFamily, lineHeight = 15.sp)
                        }
                        Row(horizontalArrangement = Arrangement.spacedBy(8.dp), modifier = Modifier.fillMaxWidth()) {
                            Box(
                                modifier = Modifier
                                    .weight(1f)
                                    .clip(RoundedCornerShape(50))
                                    .background(p.accent)
                                    .clickable { onLoadDemo(demo.title, demo.demoScript) }
                                    .padding(vertical = 9.dp),
                                contentAlignment = Alignment.Center
                            ) {
                                Row(verticalAlignment = Alignment.CenterVertically, horizontalArrangement = Arrangement.spacedBy(6.dp)) {
                                    StudioIcon(CraftIcon.PLAY, tint = p.onAccent, size = 13.dp)
                                    Text("Buka Demo", color = p.onAccent, fontSize = 11.5.sp, fontWeight = FontWeight.Bold, fontFamily = StudioSansFamily)
                                }
                            }
                            Box(
                                modifier = Modifier
                                    .weight(1f)
                                    .liquidGlass(cornerRadius = 50.dp, strong = true)
                                    .clickable {
                                        clipboard.setText(AnnotatedString(demo.snippet))
                                        Toast.makeText(activity, "Snippet '${demo.title}' disalin", Toast.LENGTH_SHORT).show()
                                    }
                                    .padding(vertical = 9.dp),
                                contentAlignment = Alignment.Center
                            ) {
                                Row(verticalAlignment = Alignment.CenterVertically, horizontalArrangement = Arrangement.spacedBy(6.dp)) {
                                    StudioIcon(CraftIcon.COPY, tint = p.textPrimary, size = 13.dp)
                                    Text("Salin Snippet", color = p.textPrimary, fontSize = 11.5.sp, fontWeight = FontWeight.SemiBold, fontFamily = StudioSansFamily)
                                }
                            }
                        }
                    }
                }
            }

            1 -> {
                // Embedded Prompt Wizard + 1-Tap Copy for Claude / Gemini / ChatGPT
                Column(
                    modifier = Modifier
                        .fillMaxWidth()
                        .liquidGlass(cornerRadius = 22.dp, strong = false)
                        .padding(15.dp),
                    verticalArrangement = Arrangement.spacedBy(12.dp)
                ) {
                    Column(verticalArrangement = Arrangement.spacedBy(8.dp)) {
                        Text("1-Tap AI Master Prompts (${AppVersion.DISPLAY})", color = p.textPrimary, fontSize = 14.5.sp, fontWeight = FontWeight.Bold, fontFamily = StudioSansFamily)
                        Text("Salin SKILL ${AppVersion.DISPLAY} atau Master Prompt lengkap untuk ditempel langsung ke Claude, Gemini, atau ChatGPT.", color = p.textSecondary, fontSize = 11.5.sp, fontFamily = StudioSansFamily)
                        Row(horizontalArrangement = Arrangement.spacedBy(8.dp), modifier = Modifier.fillMaxWidth()) {
                            CraftActionChip(
                                label = "Salin Skill ${AppVersion.DISPLAY}",
                                icon = CraftIcon.CODE,
                                filled = true,
                                onClick = {
                                    clipboard.setText(AnnotatedString(MasterPromptV50.buildRemotionTsxSkillPrompt()))
                                    Toast.makeText(activity, "Skill ${AppVersion.DISPLAY} disalin!", Toast.LENGTH_LONG).show()
                                },
                                modifier = Modifier.weight(1f).testTag("docs_copy_remotion_skill_button")
                            )
                            CraftActionChip(
                                label = "Salin Master Prompt",
                                icon = CraftIcon.COPY,
                                filled = false,
                                onClick = {
                                    clipboard.setText(AnnotatedString(MasterPromptV50.buildCopyablePrompt()))
                                    Toast.makeText(activity, "Master Prompt ${AppVersion.DISPLAY} disalin!", Toast.LENGTH_LONG).show()
                                },
                                modifier = Modifier.weight(1f).testTag("docs_copy_master_prompt_button")
                            )
                        }
                    }
                    HorizontalDivider(color = p.hairlineBorder)
                    VisualPromptWizardContent(
                        activity = activity,
                        defaultDurationSec = defaultDurationSec,
                        defaultAspect = defaultAspect
                    )
                }
            }

            else -> {
                // Native Compose Markdown Viewer for SKILL.md v12.5
                Column(
                    modifier = Modifier
                        .fillMaxWidth()
                        .liquidGlass(cornerRadius = 22.dp, strong = false)
                        .padding(15.dp),
                    verticalArrangement = Arrangement.spacedBy(10.dp)
                ) {
                    Row(
                        modifier = Modifier.fillMaxWidth(),
                        verticalAlignment = Alignment.CenterVertically,
                        horizontalArrangement = Arrangement.SpaceBetween
                    ) {
                        Text(
                            text = "Referensi SKILL.md",
                            color = p.textPrimary,
                            fontSize = 14.sp,
                            fontWeight = FontWeight.Bold,
                            fontFamily = StudioSansFamily
                        )
                        Box(
                            modifier = Modifier
                                .clip(RoundedCornerShape(999.dp))
                                .background(p.accentSoft)
                                .border(1.dp, p.accent.copy(alpha = 0.4f), RoundedCornerShape(999.dp))
                                .padding(horizontal = 9.dp, vertical = 3.dp)
                        ) {
                            Text(
                                text = "${AppVersion.DISPLAY} • Engine 12.0.0",
                                color = p.accent,
                                fontSize = 10.sp,
                                fontWeight = FontWeight.Bold,
                                fontFamily = StudioMonoFamily
                            )
                        }
                    }
                    Row(horizontalArrangement = Arrangement.spacedBy(8.dp), modifier = Modifier.fillMaxWidth()) {
                        CraftActionChip(
                            label = "Salin SKILL.md",
                            icon = CraftIcon.COPY,
                            filled = true,
                            onClick = {
                                clipboard.setText(AnnotatedString(skillMarkdown))
                                Toast.makeText(activity, "SKILL.md ${AppVersion.DISPLAY} disalin", Toast.LENGTH_SHORT).show()
                            },
                            modifier = Modifier.weight(1f)
                        )
                        CraftActionChip(
                            label = "Unduh .md",
                            icon = CraftIcon.DOWNLOAD,
                            filled = false,
                            onClick = onSaveDocs,
                            modifier = Modifier.weight(1f)
                        )
                    }
                    OutlinedTextField(
                        value = searchQuery,
                        onValueChange = { searchQuery = it.take(40) },
                        singleLine = true,
                        placeholder = { Text("Cari API, transisi, atau SFX di SKILL.md...", fontSize = 11.5.sp, color = p.textMuted) },
                        modifier = Modifier.fillMaxWidth(),
                        shape = RoundedCornerShape(10.dp),
                        textStyle = TextStyle(color = p.textPrimary, fontSize = 12.sp),
                        colors = OutlinedTextFieldDefaults.colors(
                            focusedBorderColor = p.accent,
                            unfocusedBorderColor = p.hairlineBorder,
                            focusedContainerColor = p.surfaceTier2,
                            unfocusedContainerColor = p.surfaceTier2
                        )
                    )
                    NativeMarkdownRenderer(
                        markdown = skillMarkdown,
                        filterQuery = searchQuery,
                        onCopyCode = { code ->
                            clipboard.setText(AnnotatedString(code))
                            Toast.makeText(activity, "Blok kode disalin", Toast.LENGTH_SHORT).show()
                        }
                    )
                }
            }
        }
    }
}

private data class AetherHubDemoV125(
    val category: String,
    val apiTag: String,
    val title: String,
    val purpose: String,
    val snippet: String,
    val demoScript: String
)

private fun buildAetherV125HubDemos(): List<AetherHubDemoV125> = listOf(
    AetherHubDemoV125(
        category = "AETHER 3D PBR",
        apiTag = "studio3D.createScene • sc.lookdev • AgX",
        title = "Botanical Macro 3D PBR & AgX",
        purpose = "Contoh persistent WebGL2 3D dengan material PBR, pencahayaan studio softbox, dan tone mapping AgX.",
        snippet = """
const rig = studio3D.createScene({ bg: '#0B1310', fov: 36 });
if (sc.lookdev) sc.lookdev.apply({ preset: 'botanical_studio', toneMapping: 'agx' });
const orb = new THREE.Mesh(
  new THREE.IcosahedronGeometry(1.15, 3),
  new THREE.MeshPhysicalMaterial({ color: 0x38bdf8, roughness: 0.16, clearcoat: 1.0 })
);
rig.scene.add(orb);
        """.trimIndent(),
        demoScript = """
/*<studio-meta>
{
  "title": "Botanical Macro 3D PBR",
  "durationSeconds": 8,
  "aspect": "9:16",
  "fps": 30,
  "audio": { "bgmPreset": "editorial_minimal", "ambience": "soft_rain" },
  "scenes": [
    { "label": "Macro Reveal", "startSeconds": 0, "endSeconds": 4 },
    { "label": "Orbit Detail", "startSeconds": 4, "endSeconds": 8 }
  ]
}
</studio-meta>*/
let rig3d, heroMesh, ringMesh;
function setup(api) {
  const { THREE, studio3D, sc } = api;
  rig3d = studio3D.createScene({ bg: '#07111A', fov: 36 });
  if (sc && sc.lookdev && sc.lookdev.apply) {
    sc.lookdev.apply({ preset: 'clean_cyclorama', toneMapping: 'agx', exposure: 1.1 });
  }
  const key = new THREE.DirectionalLight(0xFFF6E8, 2.4);
  key.position.set(3, 4, 4);
  rig3d.scene.add(key);
  const rim = new THREE.DirectionalLight(0x38BDF8, 1.8);
  rim.position.set(-4, 2, -3);
  rig3d.scene.add(rim);
  rig3d.scene.add(new THREE.AmbientLight(0x94A3B8, 0.55));
  heroMesh = new THREE.Mesh(
    new THREE.TorusKnotGeometry(0.92, 0.30, 140, 28),
    new THREE.MeshPhysicalMaterial({ color: 0x38BDF8, metalness: 0.35, roughness: 0.14, clearcoat: 1.0 })
  );
  heroMesh.name = 'hero_crystal';
  rig3d.scene.add(heroMesh);
  ringMesh = new THREE.Mesh(
    new THREE.TorusGeometry(1.68, 0.03, 24, 96),
    new THREE.MeshStandardMaterial({ color: 0xF59E0B, metalness: 0.9, roughness: 0.2 })
  );
  ringMesh.name = 'gold_orbit_ring';
  rig3d.scene.add(ringMesh);
}
function onFrame(api) {
  const { ctx, width, height, progress, time, fx } = api;
  if (heroMesh) {
    heroMesh.rotation.y = progress * Math.PI * 2;
    heroMesh.rotation.x = Math.sin(time * 0.9) * 0.35;
  }
  if (ringMesh) {
    ringMesh.rotation.x = Math.PI * 0.38;
    ringMesh.rotation.z = -progress * Math.PI * 2;
  }
  rig3d.camera.position.set(Math.sin(progress * Math.PI * 2) * 0.5, 0.2, 4.6);
  rig3d.camera.lookAt(0, 0, 0);
  rig3d.renderTo(ctx);
  ctx.fillStyle = '#F8FAFC';
  ctx.font = '700 ' + Math.round(width * 0.056) + 'px sans-serif';
  ctx.textAlign = 'center';
  ctx.fillText('AETHER 3D PBR', width * 0.5, height * 0.14);
  ctx.fillStyle = 'rgba(148,163,184,0.9)';
  ctx.font = '500 ' + Math.round(width * 0.028) + 'px sans-serif';
  ctx.fillText('Persistent Scene • AgX Tone Mapping', width * 0.5, height * 0.185);
  if (fx && fx.grade) fx.grade('agx_cinema');
}
        """.trimIndent()
    ),
    AetherHubDemoV125(
        category = "2.5D PARALLAX",
        apiTag = "stage25d • Multi-Plane Depth",
        title = "2.5D Sejarah & Parallax Bervolume",
        purpose = "Komposisi berlapis kedalaman Z (sky, pegunungan, karakter, teks editorial) dengan gerakan kamera halus.",
        snippet = """
const camX = (progress - 0.5) * width * 0.12;
// Layer 0 (Sky) -> Layer 1 (Midground 0.5x) -> Layer 2 (Hero 1.0x)
ctx.translate(-camX * depthFactor, 0);
        """.trimIndent(),
        demoScript = """
/*<studio-meta>
{
  "title": "2.5D Sejarah Parallax",
  "durationSeconds": 8,
  "aspect": "9:16",
  "fps": 30,
  "audio": { "bgmPreset": "cinematic_strings", "ambience": "wind_desert" },
  "scenes": [
    { "label": "Cakrawala", "startSeconds": 0, "endSeconds": 4 },
    { "label": "Monumen", "startSeconds": 4, "endSeconds": 8 }
  ]
}
</studio-meta>*/
function renderFrame(api) {
  const { ctx, width, height, progress, fx } = api;
  const grad = ctx.createLinearGradient(0, 0, 0, height);
  grad.addColorStop(0, '#0F172A');
  grad.addColorStop(0.55, '#1E293B');
  grad.addColorStop(1, '#090D14');
  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, width, height);
  const pan = (progress - 0.5) * width * 0.16;
  // Far moon & glow
  ctx.save();
  ctx.translate(-pan * 0.15, 0);
  const gMoon = ctx.createRadialGradient(width * 0.62, height * 0.28, 10, width * 0.62, height * 0.28, width * 0.38);
  gMoon.addColorStop(0, 'rgba(251,191,36,0.92)');
  gMoon.addColorStop(0.35, 'rgba(245,158,11,0.28)');
  gMoon.addColorStop(1, 'rgba(15,23,42,0)');
  ctx.fillStyle = gMoon;
  ctx.fillRect(0, 0, width, height);
  ctx.restore();
  // Midground ridges
  ctx.save();
  ctx.translate(-pan * 0.5, 0);
  ctx.fillStyle = '#162033';
  ctx.beginPath();
  ctx.moveTo(-width * 0.3, height);
  ctx.lineTo(width * 0.2, height * 0.54);
  ctx.lineTo(width * 0.58, height * 0.66);
  ctx.lineTo(width * 0.95, height * 0.48);
  ctx.lineTo(width * 1.3, height);
  ctx.closePath();
  ctx.fill();
  ctx.restore();
  // Foreground editorial glass card
  ctx.save();
  ctx.translate(-pan * 1.0, 0);
  ctx.fillStyle = 'rgba(15,23,42,0.72)';
  ctx.strokeStyle = 'rgba(56,189,248,0.45)';
  ctx.lineWidth = 2;
  const cw = width * 0.78, ch = height * 0.18;
  const cx = (width - cw) * 0.5, cy = height * 0.66;
  ctx.beginPath();
  ctx.roundRect(cx, cy, cw, ch, 24);
  ctx.fill();
  ctx.stroke();
  ctx.fillStyle = '#F8FAFC';
  ctx.textAlign = 'center';
  ctx.font = '700 ' + Math.round(width * 0.052) + 'px serif';
  ctx.fillText('KRONIK NUSANTARA', width * 0.5, cy + ch * 0.44);
  ctx.fillStyle = '#94A3B8';
  ctx.font = '500 ' + Math.round(width * 0.028) + 'px sans-serif';
  ctx.fillText('Multi-Plane 2.5D Parallax Camera', width * 0.5, cy + ch * 0.72);
  ctx.restore();
  if (fx && fx.grade) fx.grade('kodak_2383');
}
        """.trimIndent()
    ),
    AetherHubDemoV125(
        category = "LOOKDEV & AUDIT",
        apiTag = "fx.grade • 9-Frame Contact Sheet",
        title = "AgX LookDev & 9-Frame Storyboard",
        purpose = "Template editorial 3-babak siap uji menggunakan tombol 'Cek 9-Frame' dan panel 'Atur Visual'.",
        snippet = """
// Uji komposisi 3 babak langsung lewat tombol "Cek 9-Frame" di tab Render
const act = progress < 0.33 ? 1 : (progress < 0.66 ? 2 : 3);
fx.grade('agx_cinema');
        """.trimIndent(),
        demoScript = """
/*<studio-meta>
{
  "title": "AgX Editorial 3-Act",
  "durationSeconds": 9,
  "aspect": "9:16",
  "fps": 30,
  "audio": { "bgmPreset": "lofi_warm_piano" },
  "scenes": [
    { "label": "Act 1: Hook", "startSeconds": 0, "endSeconds": 3 },
    { "label": "Act 2: Detail", "startSeconds": 3, "endSeconds": 6 },
    { "label": "Act 3: Penutup", "startSeconds": 6, "endSeconds": 9 }
  ]
}
</studio-meta>*/
function renderFrame(api) {
  const { ctx, width, height, progress, fx } = api;
  const act = progress < 0.333 ? 0 : (progress < 0.666 ? 1 : 2);
  const palettes = [
    ['#0A0F1A', '#1E3A8A', '#38BDF8', 'ACT 01 • PEMBUKA', 'Komposisi Bersih & Tegas'],
    ['#130D1C', '#4C1D95', '#F472B6', 'ACT 02 • SOROTAN', 'Detail Visual & Tipografi'],
    ['#081512', '#065F46', '#34D399', 'ACT 03 • PENUTUP', 'Siap Export MP4 1080p']
  ];
  const [c0, c1, acc, title, sub] = palettes[act];
  const bg = ctx.createLinearGradient(0, 0, width, height);
  bg.addColorStop(0, c0);
  bg.addColorStop(1, c1);
  ctx.fillStyle = bg;
  ctx.fillRect(0, 0, width, height);
  const pulse = 0.85 + 0.15 * Math.sin(progress * Math.PI * 6);
  ctx.strokeStyle = acc;
  ctx.lineWidth = 4;
  ctx.beginPath();
  ctx.arc(width * 0.5, height * 0.44, width * 0.24 * pulse, 0, Math.PI * 2);
  ctx.stroke();
  ctx.fillStyle = '#F8FAFC';
  ctx.textAlign = 'center';
  ctx.font = '700 ' + Math.round(width * 0.056) + 'px sans-serif';
  ctx.fillText(title, width * 0.5, height * 0.45);
  ctx.fillStyle = 'rgba(226,232,240,0.85)';
  ctx.font = '500 ' + Math.round(width * 0.032) + 'px sans-serif';
  ctx.fillText(sub, width * 0.5, height * 0.51);
  if (fx && fx.grade) fx.grade('agx_cinema');
}
        """.trimIndent()
    )
)

private sealed class MdBlock {
    data class Heading(val level: Int, val text: String) : MdBlock()
    data class Paragraph(val text: String) : MdBlock()
    data class Bullet(val text: String) : MdBlock()
    data class Quote(val text: String) : MdBlock()
    data class TableRow(val cells: List<String>, val isHeader: Boolean) : MdBlock()
    data class CodeBlock(val lang: String, val code: String) : MdBlock()
    data object Divider : MdBlock()
}

private fun parseMarkdownBlocks(raw: String): List<MdBlock> {
    val blocks = mutableListOf<MdBlock>()
    val lines = raw.replace("\r\n", "\n").lines()
    var i = 0
    var inTable = false
    while (i < lines.size) {
        val line = lines[i]
        val trimmed = line.trim()
        if (!trimmed.startsWith("|")) inTable = false
        when {
            trimmed.startsWith("```") -> {
                val lang = trimmed.removePrefix("```").trim()
                val sb = StringBuilder()
                i++
                while (i < lines.size && !lines[i].trim().startsWith("```")) {
                    if (sb.isNotEmpty()) sb.append('\n')
                    sb.append(lines[i])
                    i++
                }
                blocks.add(MdBlock.CodeBlock(lang, sb.toString()))
                i++
            }
            trimmed.isEmpty() -> i++
            trimmed == "---" || trimmed == "***" -> {
                blocks.add(MdBlock.Divider)
                i++
            }
            trimmed.startsWith("|") && trimmed.endsWith("|") -> {
                val cells = trimmed.trim('|').split("|").map { it.trim() }
                val isSep = cells.all { it.isEmpty() || it.all { ch -> ch == '-' || ch == ':' || ch == ' ' } }
                if (!isSep && cells.isNotEmpty()) {
                    blocks.add(MdBlock.TableRow(cells = cells, isHeader = !inTable))
                    inTable = true
                }
                i++
            }
            trimmed.startsWith("> ") -> {
                blocks.add(MdBlock.Quote(trimmed.removePrefix("> ").trim()))
                i++
            }
            trimmed.startsWith("#### ") -> {
                blocks.add(MdBlock.Heading(4, trimmed.removePrefix("#### ").trim()))
                i++
            }
            trimmed.startsWith("### ") -> {
                blocks.add(MdBlock.Heading(3, trimmed.removePrefix("### ").trim()))
                i++
            }
            trimmed.startsWith("## ") -> {
                blocks.add(MdBlock.Heading(2, trimmed.removePrefix("## ").trim()))
                i++
            }
            trimmed.startsWith("# ") -> {
                blocks.add(MdBlock.Heading(1, trimmed.removePrefix("# ").trim()))
                i++
            }
            trimmed.startsWith("- ") || trimmed.startsWith("* ") -> {
                blocks.add(MdBlock.Bullet(trimmed.drop(2).trim()))
                i++
            }
            Regex("^\\d+\\.\\s+.*").matches(trimmed) -> {
                blocks.add(MdBlock.Bullet(trimmed))
                i++
            }
            else -> {
                val sb = StringBuilder(trimmed)
                i++
                while (i < lines.size) {
                    val nxt = lines[i].trim()
                    if (nxt.isEmpty() || nxt.startsWith("#") || nxt.startsWith("```") || nxt.startsWith("- ") || nxt.startsWith("* ") || nxt.startsWith("> ") || nxt.startsWith("|") || nxt == "---") break
                    sb.append(' ').append(nxt)
                    i++
                }
                blocks.add(MdBlock.Paragraph(sb.toString()))
            }
        }
    }
    return blocks
}

private fun formatInlineMarkdown(text: String, p: StudioPalette): AnnotatedString = buildAnnotatedString {
    var i = 0
    while (i < text.length) {
        if (i + 1 < text.length && text[i] == '*' && text[i + 1] == '*') {
            val end = text.indexOf("**", i + 2)
            if (end > i + 2) {
                withStyle(SpanStyle(fontWeight = FontWeight.Bold, color = p.textPrimary)) {
                    append(text.substring(i + 2, end))
                }
                i = end + 2
                continue
            }
        }
        if (text[i] == '`') {
            val end = text.indexOf('`', i + 1)
            if (end > i + 1) {
                withStyle(SpanStyle(fontFamily = StudioMonoFamily, color = p.accent, background = p.accentSoft)) {
                    append(" ${text.substring(i + 1, end)} ")
                }
                i = end + 1
                continue
            }
        }
        append(text[i])
        i++
    }
}

@Composable
private fun NativeMarkdownRenderer(
    markdown: String,
    filterQuery: String,
    onCopyCode: (String) -> Unit
) {
    val p = LocalStudioPalette.current
    val blocks = remember(markdown) { parseMarkdownBlocks(markdown) }
    val q = filterQuery.trim().lowercase()
    val visibleBlocks = remember(blocks, q) {
        if (q.isEmpty()) blocks
        else blocks.filter { b ->
            when (b) {
                is MdBlock.Heading -> b.text.lowercase().contains(q)
                is MdBlock.Paragraph -> b.text.lowercase().contains(q)
                is MdBlock.Bullet -> b.text.lowercase().contains(q)
                is MdBlock.Quote -> b.text.lowercase().contains(q)
                is MdBlock.TableRow -> b.cells.any { it.lowercase().contains(q) }
                is MdBlock.CodeBlock -> b.code.lowercase().contains(q) || b.lang.lowercase().contains(q)
                MdBlock.Divider -> false
            }
        }
    }

    Column(verticalArrangement = Arrangement.spacedBy(8.dp)) {
        if (visibleBlocks.isEmpty()) {
            Text("Tidak ada bagian yang cocok dengan \"$filterQuery\".", color = p.textMuted, fontSize = 12.sp)
        }
        visibleBlocks.forEach { block ->
            when (block) {
                is MdBlock.Heading -> {
                    val sz = when (block.level) {
                        1 -> 16.sp
                        2 -> 14.sp
                        3 -> 12.5.sp
                        else -> 11.5.sp
                    }
                    Text(
                        text = formatInlineMarkdown(block.text, p),
                        color = if (block.level == 1) p.textPrimary else p.accent,
                        fontSize = sz,
                        fontWeight = FontWeight.Bold,
                        fontFamily = StudioSansFamily,
                        modifier = Modifier.padding(top = if (block.level <= 2) 6.dp else 2.dp)
                    )
                }
                is MdBlock.Paragraph -> {
                    Text(
                        text = formatInlineMarkdown(block.text, p),
                        color = p.textSecondary,
                        fontSize = 12.sp,
                        lineHeight = 18.sp,
                        fontFamily = StudioInterFamily
                    )
                }
                is MdBlock.Quote -> {
                    Row(
                        modifier = Modifier
                            .fillMaxWidth()
                            .clip(RoundedCornerShape(10.dp))
                            .background(p.accentSoft.copy(alpha = 0.45f))
                            .border(1.dp, p.accent.copy(alpha = 0.28f), RoundedCornerShape(10.dp))
                            .padding(horizontal = 11.dp, vertical = 8.dp),
                        horizontalArrangement = Arrangement.spacedBy(8.dp)
                    ) {
                        Box(
                            modifier = Modifier
                                .width(3.dp)
                                .height(22.dp)
                                .clip(RoundedCornerShape(2.dp))
                                .background(p.accent)
                        )
                        Text(
                            text = formatInlineMarkdown(block.text, p),
                            color = p.textPrimary,
                            fontSize = 11.5.sp,
                            lineHeight = 17.sp,
                            fontFamily = StudioInterFamily,
                            modifier = Modifier.weight(1f)
                        )
                    }
                }
                is MdBlock.TableRow -> {
                    Row(
                        modifier = Modifier
                            .fillMaxWidth()
                            .clip(RoundedCornerShape(8.dp))
                            .background(if (block.isHeader) p.surfaceTier2 else p.surfaceTier1)
                            .border(1.dp, p.hairlineBorder, RoundedCornerShape(8.dp))
                            .padding(horizontal = 10.dp, vertical = 7.dp),
                        horizontalArrangement = Arrangement.spacedBy(8.dp)
                    ) {
                        block.cells.forEach { cell ->
                            Text(
                                text = formatInlineMarkdown(cell, p),
                                color = if (block.isHeader) p.textPrimary else p.textSecondary,
                                fontSize = if (block.isHeader) 10.5.sp else 11.sp,
                                fontWeight = if (block.isHeader) FontWeight.Bold else FontWeight.Normal,
                                fontFamily = if (block.isHeader) StudioSansFamily else StudioInterFamily,
                                modifier = Modifier.weight(1f)
                            )
                        }
                    }
                }
                is MdBlock.Bullet -> {
                    Row(horizontalArrangement = Arrangement.spacedBy(8.dp), verticalAlignment = Alignment.Top) {
                        Box(
                            modifier = Modifier
                                .padding(top = 7.dp)
                                .size(5.dp)
                                .clip(CircleShape)
                                .background(p.accent)
                        )
                        Text(
                            text = formatInlineMarkdown(block.text, p),
                            color = p.textSecondary,
                            fontSize = 11.5.sp,
                            lineHeight = 17.sp,
                            fontFamily = StudioInterFamily,
                            modifier = Modifier.weight(1f)
                        )
                    }
                }
                is MdBlock.CodeBlock -> {
                    Column(
                        modifier = Modifier
                            .fillMaxWidth()
                            .clip(RoundedCornerShape(10.dp))
                            .background(p.codeBg)
                            .border(1.dp, p.hairlineBorder, RoundedCornerShape(10.dp))
                    ) {
                        Row(
                            modifier = Modifier
                                .fillMaxWidth()
                                .background(Color(0x18FFFFFF))
                                .padding(horizontal = 10.dp, vertical = 6.dp),
                            verticalAlignment = Alignment.CenterVertically,
                            horizontalArrangement = Arrangement.SpaceBetween
                        ) {
                            Text(
                                text = block.lang.ifBlank { "code" }.uppercase(),
                                color = p.textMuted,
                                fontSize = 9.5.sp,
                                fontWeight = FontWeight.Bold,
                                fontFamily = StudioMonoFamily
                            )
                            Row(
                                modifier = Modifier
                                    .clip(RoundedCornerShape(6.dp))
                                    .clickable { onCopyCode(block.code) }
                                    .padding(horizontal = 6.dp, vertical = 2.dp),
                                verticalAlignment = Alignment.CenterVertically,
                                horizontalArrangement = Arrangement.spacedBy(4.dp)
                            ) {
                                StudioIcon(CraftIcon.COPY, tint = p.accent, size = 12.dp)
                                Text("Salin", color = p.accent, fontSize = 10.sp, fontWeight = FontWeight.SemiBold)
                            }
                        }
                        Box(
                            modifier = Modifier
                                .fillMaxWidth()
                                .horizontalScroll(rememberScrollState())
                                .padding(10.dp)
                        ) {
                            Text(
                                text = block.code,
                                color = p.codeInk,
                                fontSize = 10.5.sp,
                                fontFamily = StudioMonoFamily,
                                lineHeight = 15.sp
                            )
                        }
                    }
                }
                MdBlock.Divider -> HorizontalDivider(color = p.hairlineBorder)
            }
        }
    }
}

/**
 * 3-Step Onboarding Mini-Guide Dialog shown once on first v7.0 launch (and re-openable via Top Bar "?").
 */
@Composable
fun OnboardingGuideDialog(onDismiss: () -> Unit) {
    val p = LocalStudioPalette.current
    val steps = remember {
        listOf(
            Triple("01", "6-Engine Omni Studio + 4-Act DKV Masterpiece", "Tulis atau tempel skrip Studio 2D/3D, Remotion TSX, HTML/CSS/SVG, Three.js/GSAP, p5.js, atau GLSL Shader dengan Smart Mode Mismatch Guard."),
            Triple("02", "Preview Instan + 4-Track Audio NLE", "Kanvas otomatis tampil pada Frame 30 (1.0s). Atur Timeline 4-Track, VO Auto Lip-Sync, Beat-Sync BGM, dan 300+ Studio SFX."),
            Triple("03", "Export MP4 Cepat & Preflight Anti-Hitam", "Render hingga 4K 60fps, Draft Kilat 480p, atau Cover PNG 1080p dengan Pre-Export Black-Frame Preflight otomatis.")
        )
    }

    AlertDialog(
        onDismissRequest = onDismiss,
        containerColor = p.modalSurface,
        title = {
            Column(verticalArrangement = Arrangement.spacedBy(3.dp)) {
                Text(
                    "Selamat Datang di Studio Craft ${AppVersion.DISPLAY}",
                    color = p.textPrimary,
                    fontWeight = FontWeight.Bold,
                    fontSize = 18.sp,
                    fontFamily = StudioSerifFamily
                )
                Text(
                    AppVersion.EDITION,
                    color = p.accent,
                    fontSize = 11.5.sp,
                    fontWeight = FontWeight.SemiBold,
                    fontFamily = StudioSansFamily
                )
            }
        },
        text = {
            Column(verticalArrangement = Arrangement.spacedBy(10.dp)) {
                steps.forEach { (num, title, desc) ->
                    Row(
                        modifier = Modifier
                            .fillMaxWidth()
                            .liquidGlass(cornerRadius = 16.dp, strong = true)
                            .padding(12.dp),
                        horizontalArrangement = Arrangement.spacedBy(10.dp),
                        verticalAlignment = Alignment.Top
                    ) {
                        Box(
                            modifier = Modifier
                                .size(28.dp)
                                .clip(RoundedCornerShape(8.dp))
                                .background(p.accentSoft),
                            contentAlignment = Alignment.Center
                        ) {
                            Text(num, color = p.accent, fontSize = 11.sp, fontWeight = FontWeight.Bold, fontFamily = StudioMonoFamily)
                        }
                        Column(Modifier.weight(1f), verticalArrangement = Arrangement.spacedBy(2.dp)) {
                            Text(title, color = p.textPrimary, fontSize = 12.5.sp, fontWeight = FontWeight.Bold, fontFamily = StudioSansFamily)
                            Text(desc, color = p.textSecondary, fontSize = 11.sp, lineHeight = 16.sp, fontFamily = StudioSansFamily)
                        }
                    }
                }
            }
        },
        confirmButton = {
            Box(
                modifier = Modifier
                    .clip(RoundedCornerShape(10.dp))
                    .background(p.accent)
                    .clickable(onClick = onDismiss)
                    .padding(horizontal = 18.dp, vertical = 9.dp)
            ) {
                Text("Mulai Berkarya", color = p.onAccent, fontSize = 12.sp, fontWeight = FontWeight.Bold)
            }
        }
    )
}
