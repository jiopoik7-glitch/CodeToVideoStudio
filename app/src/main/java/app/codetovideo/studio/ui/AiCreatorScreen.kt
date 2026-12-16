package app.codetovideo.studio.ui

import android.graphics.Bitmap
import android.net.Uri
import android.widget.Toast
import androidx.activity.compose.rememberLauncherForActivityResult
import androidx.activity.result.contract.ActivityResultContracts.OpenDocument
import androidx.compose.animation.core.animateFloatAsState
import androidx.compose.animation.core.spring
import androidx.compose.foundation.background
import androidx.compose.foundation.border
import androidx.compose.foundation.clickable
import androidx.compose.foundation.horizontalScroll
import androidx.compose.foundation.interaction.MutableInteractionSource
import androidx.compose.foundation.interaction.collectIsPressedAsState
import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Box
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.ColumnScope
import androidx.compose.foundation.layout.ExperimentalLayoutApi
import androidx.compose.foundation.layout.FlowRow
import androidx.compose.foundation.layout.Row
import androidx.compose.foundation.layout.Spacer
import androidx.compose.foundation.layout.fillMaxSize
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.height
import androidx.compose.foundation.layout.heightIn
import androidx.compose.foundation.layout.imePadding
import androidx.compose.foundation.layout.navigationBarsPadding
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.layout.size
import androidx.compose.foundation.layout.width
import androidx.compose.foundation.rememberScrollState
import androidx.compose.foundation.shape.CircleShape
import androidx.compose.foundation.shape.RoundedCornerShape
import androidx.compose.foundation.text.BasicTextField
import androidx.compose.foundation.verticalScroll
import androidx.compose.material3.CircularProgressIndicator
import androidx.compose.material3.Switch
import androidx.compose.material3.SwitchDefaults
import androidx.compose.material3.Text
import androidx.compose.runtime.Composable
import androidx.compose.runtime.getValue
import androidx.compose.runtime.mutableIntStateOf
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.remember
import androidx.compose.runtime.rememberCoroutineScope
import androidx.compose.runtime.setValue
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.draw.clip
import androidx.compose.ui.graphics.Color
import androidx.compose.ui.graphics.SolidColor
import androidx.compose.ui.graphics.graphicsLayer
import androidx.compose.ui.platform.testTag
import androidx.compose.ui.text.TextStyle
import androidx.compose.ui.text.font.FontWeight
import androidx.compose.ui.text.input.PasswordVisualTransformation
import androidx.compose.ui.text.input.VisualTransformation
import androidx.compose.ui.text.style.TextOverflow
import androidx.compose.ui.unit.dp
import androidx.compose.ui.unit.sp
import androidx.lifecycle.compose.collectAsStateWithLifecycle
import app.codetovideo.studio.MainActivity
import app.codetovideo.studio.ai.AiConfig
import app.codetovideo.studio.ai.AiConfigStore
import app.codetovideo.studio.ai.AiModelTier
import app.codetovideo.studio.ai.AiSourceMode
import app.codetovideo.studio.ai.AiVideoDirector
import app.codetovideo.studio.ai.ByokProvider
import app.codetovideo.studio.ai.MasterPromptV50
import app.codetovideo.studio.core.ProjectMetadataParser
import app.codetovideo.studio.core.StudioProject
import app.codetovideo.studio.render.RuntimeErrorInfo
import app.codetovideo.studio.security.ApiKeyProvider
import app.codetovideo.studio.security.KeyValidationResult
import app.codetovideo.studio.security.SecureKeyVault
import app.codetovideo.studio.ui.theme.AppVersion
import app.codetovideo.studio.ui.theme.LocalLiquidGlassTokens
import app.codetovideo.studio.ui.theme.LocalStudioPalette
import app.codetovideo.studio.ui.theme.StudioMonoFamily
import app.codetovideo.studio.ui.theme.StudioPalette
import app.codetovideo.studio.ui.theme.StudioSansFamily
import app.codetovideo.studio.ui.theme.liquidGlassModal
import app.codetovideo.studio.ui.theme.StudioStatusBadge
import app.codetovideo.studio.ui.theme.StudioStatusTone
import app.codetovideo.studio.ui.theme.liquidGlass
import kotlinx.coroutines.Dispatchers
import kotlinx.coroutines.launch
import kotlinx.coroutines.withContext

@Composable
private fun CraftCard(
    p: StudioPalette,
    modifier: Modifier = Modifier,
    content: @Composable ColumnScope.() -> Unit
) {
    Column(
        modifier = modifier
            .fillMaxWidth()
            .liquidGlass(cornerRadius = 22.dp, strong = false)
            .padding(15.dp),
        verticalArrangement = Arrangement.spacedBy(10.dp),
        content = content
    )
}

@Composable
private fun CraftChip(
    label: String,
    selected: Boolean,
    p: StudioPalette,
    icon: CraftIcon? = null,
    testTagName: String? = null,
    onClick: () -> Unit
) {
    val inter = remember { MutableInteractionSource() }
    val pressed by inter.collectIsPressedAsState()
    val sc by animateFloatAsState(if (pressed) 0.97f else 1f, spring(0.78f, 420f), label = "chip_sc")
    val tagMod = if (testTagName != null) Modifier.testTag(testTagName) else Modifier
    Row(
        modifier = tagMod
            .graphicsLayer { scaleX = sc; scaleY = sc }
            .clip(RoundedCornerShape(8.dp))
            .background(if (selected) p.accentSoft else p.surfaceTier2)
            .border(1.dp, if (selected) p.accent else p.hairlineBorder, RoundedCornerShape(8.dp))
            .clickable(interactionSource = inter, indication = null, onClick = onClick)
            .padding(horizontal = 10.dp, vertical = 7.dp),
        verticalAlignment = Alignment.CenterVertically,
        horizontalArrangement = Arrangement.spacedBy(5.dp)
    ) {
        if (icon != null) {
            StudioIcon(icon, tint = if (selected) p.accent else p.textSecondary, size = 13.dp)
        }
        Text(
            text = label,
            fontSize = 11.5.sp,
            fontWeight = if (selected) FontWeight.SemiBold else FontWeight.Medium,
            color = if (selected) p.accent else p.textPrimary,
            maxLines = 1,
            softWrap = false
        )
    }
}

@Composable
private fun CraftPrimaryButton(
    text: String,
    loading: Boolean,
    enabled: Boolean,
    p: StudioPalette,
    icon: CraftIcon? = null,
    testTagName: String? = null,
    onClick: () -> Unit
) {
    val inter = remember { MutableInteractionSource() }
    val pressed by inter.collectIsPressedAsState()
    val sc by animateFloatAsState(if (pressed && enabled && !loading) 0.97f else 1f, spring(0.65f, 500f), label = "cta_sc")
    val tagMod = if (testTagName != null) Modifier.testTag(testTagName) else Modifier
    Box(
        modifier = tagMod
            .fillMaxWidth()
            .graphicsLayer { scaleX = sc; scaleY = sc; alpha = if (enabled) 1f else 0.55f }
            .clip(RoundedCornerShape(10.dp))
            .background(p.accent)
            .clickable(enabled = enabled && !loading, interactionSource = inter, indication = null, onClick = onClick)
            .padding(vertical = 12.dp, horizontal = 16.dp),
        contentAlignment = Alignment.Center
    ) {
        Row(verticalAlignment = Alignment.CenterVertically, horizontalArrangement = Arrangement.spacedBy(8.dp)) {
            if (loading) {
                CircularProgressIndicator(
                    modifier = Modifier.size(15.dp),
                    strokeWidth = 2.dp,
                    color = p.onAccent
                )
            } else if (icon != null) {
                StudioIcon(icon, tint = p.onAccent, size = 15.dp)
            }
            Text(
                text = text,
                fontSize = 13.sp,
                fontWeight = FontWeight.Bold,
                fontFamily = StudioSansFamily,
                color = p.onAccent,
                maxLines = 1,
                overflow = TextOverflow.Ellipsis
            )
        }
    }
}

/**
 * Pure helper resolving the dynamic top-right AI status pill label.
 * Never falsely reports "✦ Gemini Aktif" when Firebase/BYOK is not configured or ready.
 */
fun resolveAiStatusPillLabel(sourceMode: AiSourceMode, aiReady: Boolean): String {
    if (!aiReady) return "✦ AI Belum Siap"
    return when (sourceMode) {
        AiSourceMode.FIREBASE_BUILTIN -> "✦ Gemini Aktif"
        AiSourceMode.BYOK -> "✦ BYOK Aktif"
    }
}

/**
 * Slim single-row Mode Switcher (Kreator | Pro) + Liquid Glass AI Status Pill (`✦ Gemini Aktif` / `✦ BYOK Aktif` / `✦ AI Belum Siap`)
 * in the Editor header. Tapping the AI Status Pill opens Pengaturan AI Bottom Sheet.
 */
@Composable
fun CraftModeSwitcherBar(
    creatorMode: Boolean,
    showQuickReviseBtn: Boolean,
    canUndo: Boolean,
    aiSourceMode: AiSourceMode = AiSourceMode.FIREBASE_BUILTIN,
    aiReady: Boolean = true,
    onModeChange: (Boolean) -> Unit,
    onOpenAiSettings: () -> Unit = {},
    onQuickRevise: () -> Unit,
    onUndo: () -> Unit
) {
    val p = LocalStudioPalette.current
    val glass = LocalLiquidGlassTokens.current
    val pillTint = when {
        aiSourceMode == AiSourceMode.FIREBASE_BUILTIN && aiReady -> p.readyGreen
        aiSourceMode == AiSourceMode.BYOK && aiReady -> p.accent
        else -> p.warningAmber
    }
    val pillLabel = resolveAiStatusPillLabel(aiSourceMode, aiReady)

    Row(
        modifier = Modifier
            .fillMaxWidth()
            .padding(horizontal = 16.dp, vertical = 4.dp),
        verticalAlignment = Alignment.CenterVertically,
        horizontalArrangement = Arrangement.SpaceBetween
    ) {
        // Slim segmented Kreator | Pro control
        Row(
            modifier = Modifier
                .clip(RoundedCornerShape(10.dp))
                .background(p.surfaceTier2)
                .border(1.dp, p.hairlineBorder, RoundedCornerShape(10.dp))
                .padding(3.dp),
            verticalAlignment = Alignment.CenterVertically,
            horizontalArrangement = Arrangement.spacedBy(2.dp)
        ) {
            listOf(
                Triple(true, "Kreator", CraftIcon.WAND),
                Triple(false, "Pro", CraftIcon.CODE)
            ).forEach { (isCr, label, icon) ->
                val active = creatorMode == isCr
                Row(
                    modifier = Modifier
                        .clip(RoundedCornerShape(7.dp))
                        .background(if (active) p.surfaceTier1 else Color.Transparent)
                        .border(if (active) 1.dp else 0.dp, if (active) p.hairlineBorder else Color.Transparent, RoundedCornerShape(7.dp))
                        .clickable { onModeChange(isCr) }
                        .padding(horizontal = 11.dp, vertical = 5.dp)
                        .testTag(if (isCr) "editor_mode_kreator" else "editor_mode_pro"),
                    verticalAlignment = Alignment.CenterVertically,
                    horizontalArrangement = Arrangement.spacedBy(5.dp)
                ) {
                    StudioIcon(icon, tint = if (active) p.accent else p.textMuted, size = 13.dp)
                    Text(
                        text = label,
                        fontSize = 11.5.sp,
                        fontWeight = if (active) FontWeight.Bold else FontWeight.Medium,
                        fontFamily = StudioSansFamily,
                        color = if (active) p.textPrimary else p.textSecondary,
                        maxLines = 1,
                        softWrap = false
                    )
                }
            }
        }

        // Right cluster: Liquid Glass AI Status Pill + Quick Undo
        Row(
            horizontalArrangement = Arrangement.spacedBy(6.dp),
            verticalAlignment = Alignment.CenterVertically
        ) {
            Row(
                modifier = Modifier
                    .heightIn(min = 32.dp)
                    .liquidGlass(cornerRadius = 50.dp, strong = true, accentTint = pillTint)
                    .clickable(onClick = onOpenAiSettings)
                    .padding(horizontal = 10.dp, vertical = 5.dp)
                    .testTag("editor_ai_status_pill"),
                verticalAlignment = Alignment.CenterVertically,
                horizontalArrangement = Arrangement.spacedBy(5.dp)
            ) {
                Box(
                    modifier = Modifier
                        .size(6.dp)
                        .clip(CircleShape)
                        .background(pillTint)
                )
                Text(
                    text = pillLabel,
                    fontSize = 11.sp,
                    fontWeight = FontWeight.Bold,
                    fontFamily = StudioSansFamily,
                    color = p.textPrimary,
                    maxLines = 1,
                    softWrap = false
                )
            }
            if (canUndo && showQuickReviseBtn) {
                Box(
                    modifier = Modifier
                        .size(32.dp)
                        .clip(RoundedCornerShape(9.dp))
                        .background(p.surfaceTier2)
                        .border(1.dp, p.hairlineBorder, RoundedCornerShape(9.dp))
                        .clickable(onClick = onUndo)
                        .testTag("editor_header_undo_btn"),
                    contentAlignment = Alignment.Center
                ) {
                    StudioIcon(CraftIcon.UNDO, tint = p.textPrimary, size = 14.dp)
                }
            }
        }
    }
}

@Composable
private fun AiStepProgressIndicator(
    statusMessage: String,
    p: StudioPalette
) {
    val stepIndex = when {
        statusMessage.contains("keamanan", ignoreCase = true) ||
            statusMessage.contains("validasi", ignoreCase = true) ||
            statusMessage.contains("perbaik", ignoreCase = true) -> 2
        statusMessage.contains("menyusun", ignoreCase = true) ||
            statusMessage.contains("menganalisis", ignoreCase = true) ||
            statusMessage.contains("cadangan", ignoreCase = true) -> 1
        else -> 0
    }
    val steps = listOf("Memahami proyek", "Menyusun visual & kode", "Memeriksa keamanan skrip")

    Column(
        modifier = Modifier
            .fillMaxWidth()
            .clip(RoundedCornerShape(12.dp))
            .background(p.accentSoft)
            .border(1.dp, p.accent.copy(alpha = 0.4f), RoundedCornerShape(12.dp))
            .padding(horizontal = 12.dp, vertical = 10.dp)
            .testTag("ai_step_progress_card"),
        verticalArrangement = Arrangement.spacedBy(7.dp)
    ) {
        Row(
            verticalAlignment = Alignment.CenterVertically,
            horizontalArrangement = Arrangement.spacedBy(8.dp)
        ) {
            CircularProgressIndicator(
                modifier = Modifier.size(14.dp),
                strokeWidth = 2.dp,
                color = p.accent
            )
            Text(
                text = statusMessage.ifBlank { "${steps[stepIndex]}..." },
                fontSize = 11.5.sp,
                fontWeight = FontWeight.SemiBold,
                fontFamily = StudioSansFamily,
                color = p.textPrimary,
                maxLines = 2,
                overflow = TextOverflow.Ellipsis
            )
        }
        Row(
            modifier = Modifier.fillMaxWidth(),
            horizontalArrangement = Arrangement.spacedBy(6.dp)
        ) {
            steps.forEachIndexed { idx, label ->
                val doneOrActive = idx <= stepIndex
                Box(
                    modifier = Modifier
                        .weight(1f)
                        .height(3.dp)
                        .clip(CircleShape)
                        .background(if (doneOrActive) p.accent else p.hairlineBorder)
                )
            }
        }
    }
}

@OptIn(ExperimentalLayoutApi::class)
@Composable
fun AiCreatorScreen(
    activity: MainActivity,
    project: StudioProject,
    isLight: Boolean = false,
    canUndo: Boolean,
    runtimeError: RuntimeErrorInfo? = null,
    blankFrameWarning: String? = null,
    persistedPrompt: String? = null,
    onPersistedPromptChange: ((String) -> Unit)? = null,
    persistedStyle: String? = null,
    onPersistedStyleChange: ((String) -> Unit)? = null,
    persistedRevisionPrompt: String? = null,
    onPersistedRevisionPromptChange: ((String) -> Unit)? = null,
    onCapturePreviewBitmap: (suspend () -> Bitmap?)? = null,
    onApplyGenerated: (StudioProject, String) -> Unit,
    onProjectQuickChange: (StudioProject) -> Unit,
    onOpenTemplates: () -> Unit = {},
    onPickVoiceover: () -> Unit = {},
    onPickBgm: () -> Unit = {},
    onUndo: () -> Unit,
    onOpenSettings: () -> Unit,
    onSwitchToPro: () -> Unit,
    onGoRender: () -> Unit
) {
    val p = LocalStudioPalette.current
    val scope = rememberCoroutineScope()
    val scroll = rememberScrollState()
    val configVersion by AiConfigStore.configVersion.collectAsStateWithLifecycle()
    val cfg = remember(configVersion) { AiConfigStore.load(activity) }

    var localStoryPrompt by remember { mutableStateOf("") }
    var localRevisionPrompt by remember { mutableStateOf("") }
    var localSelectedStyle by remember { mutableStateOf(MasterPromptV50.WIZARD_STYLES.first().first) }

    val storyPrompt = persistedPrompt ?: localStoryPrompt
    val setStoryPrompt: (String) -> Unit = { next ->
        if (onPersistedPromptChange != null) onPersistedPromptChange(next) else localStoryPrompt = next
    }
    val revisionPrompt = persistedRevisionPrompt ?: localRevisionPrompt
    val setRevisionPrompt: (String) -> Unit = { next ->
        if (onPersistedRevisionPromptChange != null) onPersistedRevisionPromptChange(next) else localRevisionPrompt = next
    }
    val selectedStyle = persistedStyle?.takeIf { it.isNotBlank() } ?: localSelectedStyle
    val setSelectedStyle: (String) -> Unit = { next ->
        if (onPersistedStyleChange != null) onPersistedStyleChange(next) else localSelectedStyle = next
    }

    var includeVisualPreview by remember(configVersion) { mutableStateOf(cfg.includePreviewImageOnVisualRevise) }

    // Single source of truth synced directly with project.renderSettings
    val selectedAspect = project.renderSettings.aspect
    val selectedDuration = project.renderSettings.durationSeconds.coerceIn(1, 180)
    var manualDurationInput by remember(selectedDuration) { mutableStateOf(selectedDuration.toString()) }
    var activeStyleCategory by remember { mutableIntStateOf(0) }
    var isBusy by remember { mutableStateOf(false) }
    var statusMsg by remember { mutableStateOf("") }
    var isError by remember { mutableStateOf(false) }

    val parsedMeta = remember(project.sourceBody) { runCatching { ProjectMetadataParser.parse(project.sourceBody) }.getOrNull() }
    val isAiReady = cfg.isReady(activity)
    val providerShort = when (cfg.sourceMode) {
        AiSourceMode.FIREBASE_BUILTIN -> "Gemini"
        AiSourceMode.BYOK -> if (cfg.provider == ByokProvider.GEMINI) "Gemini BYOK" else "OpenRouter"
    }

    // Categorized Visual Styles combining v11.5 + v12.0 Aether presets
    val styleCategories = remember {
        val baseStyles = MasterPromptV50.WIZARD_STYLES.map { it.first }
        listOf(
            "Cinematic & Editorial" to (baseStyles.filter {
                it.contains("Swiss", true) || it.contains("Apple", true) || it.contains("Cinema", true) ||
                    it.contains("Editorial", true) || it.contains("Liquid", true) || it.contains("Noir", true)
            }.ifEmpty { baseStyles.take(4) } + listOf("AgX Studio Cinema")).distinct(),
            "3D & PBR" to (listOf(
                "Gaya Blender 3D",
                "Botanical Macro 3D PBR",
                "Diorama 3D Studio",
                "3D Product Showcase PBR"
            ) + baseStyles.filter { it.contains("3D", true) || it.contains("PBR", true) || it.contains("Toon", true) }).distinct(),
            "2.5D & Illustration" to (listOf(
                "2.5D Sejarah Bervolume",
                "Paper Cutout Stage25D",
                "Botanical Cutaway 2.5D",
                "Parallax Storybook Rig2D"
            ) + baseStyles.filter { it.contains("2.5D", true) || it.contains("Botanical", true) || it.contains("Cartoon", true) || it.contains("Kinetic", true) }).distinct()
        )
    }

    val importScript = rememberLauncherForActivityResult(OpenDocument()) { uri: Uri? ->
        if (uri != null) {
            scope.launch {
                val maxScriptBytes = 64 * 1024
                runCatching {
                    withContext(Dispatchers.IO) {
                        activity.contentResolver.openInputStream(uri)?.use { input ->
                            val out = java.io.ByteArrayOutputStream()
                            val buf = ByteArray(4096)
                            var total = 0
                            while (total < maxScriptBytes) {
                                val toRead = minOf(buf.size, maxScriptBytes - total)
                                val read = input.read(buf, 0, toRead)
                                if (read < 0) break
                                out.write(buf, 0, read)
                                total += read
                            }
                            out.toByteArray().toString(Charsets.UTF_8)
                        } ?: throw IllegalStateException("File naskah tidak dapat dibaca.")
                    }
                }.onSuccess { text ->
                    val cleaned = text.take(10_000)
                    setStoryPrompt(cleaned)
                    statusMsg = "Naskah dimuat (${cleaned.length} karakter). Ketuk Buat Video untuk memulai."
                    isError = false
                }.onFailure { err ->
                    statusMsg = err.message ?: "Gagal membaca file naskah."
                    isError = true
                }
            }
        }
    }

    Column(
        modifier = Modifier
            .fillMaxSize()
            .navigationBarsPadding()
            .imePadding()
            .verticalScroll(scroll)
            .padding(start = 16.dp, end = 16.dp, top = 6.dp, bottom = 132.dp)
            .testTag("editor_kreator_screen"),
        verticalArrangement = Arrangement.spacedBy(12.dp)
    ) {
        // Card 1: AI Video Director (Kreator)
        CraftCard(p = p) {
            Row(
                modifier = Modifier.fillMaxWidth(),
                horizontalArrangement = Arrangement.SpaceBetween,
                verticalAlignment = Alignment.CenterVertically
            ) {
                Column(modifier = Modifier.weight(1f), verticalArrangement = Arrangement.spacedBy(2.dp)) {
                    Text(
                        "AI Video Director ${AppVersion.DISPLAY}",
                        fontSize = 16.sp,
                        fontWeight = FontWeight.Bold,
                        fontFamily = StudioSansFamily,
                        color = p.textPrimary
                    )
                    Text(
                        "Tulis ide cerita atau produk — Gemini paham aset lokal, audio, dan mesin render otomatis.",
                        fontSize = 11.5.sp,
                        color = p.textSecondary,
                        fontFamily = StudioSansFamily
                    )
                }
                StudioStatusBadge(
                    label = if (isAiReady) "$providerShort Siap" else "Atur AI",
                    tone = if (isAiReady) StudioStatusTone.READY else StudioStatusTone.WARNING,
                    icon = if (isAiReady) CraftIcon.SHIELD_OK else CraftIcon.SETTINGS,
                    modifier = Modifier
                        .clickable(onClick = onOpenSettings)
                        .testTag("kreator_ai_status_badge")
                )
            }

            Box(
                modifier = Modifier
                    .fillMaxWidth()
                    .heightIn(min = 104.dp, max = 190.dp)
                    .clip(RoundedCornerShape(14.dp))
                    .background(p.surfaceTier2)
                    .border(1.dp, p.hairlineBorder, RoundedCornerShape(14.dp))
                    .padding(12.dp)
            ) {
                if (storyPrompt.isEmpty()) {
                    Text(
                        "Tulis cerita / ide video...",
                        fontSize = 12.5.sp,
                        lineHeight = 18.sp,
                        color = p.textMuted,
                        fontFamily = StudioSansFamily
                    )
                }
                BasicTextField(
                    value = storyPrompt,
                    onValueChange = { setStoryPrompt(it) },
                    textStyle = TextStyle(color = p.textPrimary, fontSize = 13.sp, lineHeight = 19.sp, fontFamily = StudioSansFamily),
                    cursorBrush = SolidColor(p.accent),
                    modifier = Modifier
                        .fillMaxWidth()
                        .testTag("kreator_story_prompt_input")
                )
            }

            // Quick suggestion chips requested in Modul 4 — FlowRow prevents edge clipping on 360dp portrait
            FlowRow(
                modifier = Modifier.fillMaxWidth(),
                horizontalArrangement = Arrangement.spacedBy(6.dp),
                verticalArrangement = Arrangement.spacedBy(6.dp)
            ) {
                CraftChip("Gaya Blender 3D", false, p, testTagName = "chip_blender_3d") {
                    setStoryPrompt("Buat showcase produk 3D bergaya studio Blender PBR dengan pencahayaan softbox hangat, kamera orbit halus, dan teks fitur yang bersih.")
                    setSelectedStyle("Gaya Blender 3D")
                    activeStyleCategory = 1
                }
                CraftChip("2.5D Sejarah Bervolume", false, p, testTagName = "chip_sejarah_25d") {
                    setStoryPrompt("Buat video 2.5D Sejarah Bervolume 20 detik bergaya diorama berlapis dengan kedalaman paralaks, kamera dolly halus, dan narasi singkat.")
                    setSelectedStyle("2.5D Sejarah Bervolume")
                    activeStyleCategory = 2
                }
                CraftChip("Affiliate Produk", false, p, testTagName = "chip_affiliate_produk") {
                    setStoryPrompt("Buat video Affiliate Produk 15 detik format 9:16: hook visual kuat 3 detik pertama, sorotan 3 keunggulan produk, dan CTA jelas di safe-zone TikTok.")
                    setSelectedStyle("3D Product Showcase PBR")
                    activeStyleCategory = 1
                }
                CraftChip("Hook Lebih Nendang", false, p, testTagName = "chip_hook_nendang") {
                    val existing = storyPrompt.trim()
                    val boost = "Buka 2 detik pertama dengan hook visual dramatis, tipografi kinetik tegas, dan transisi cepat sebelum masuk isi utama."
                    setStoryPrompt(if (existing.isEmpty()) boost else "$existing\n$boost")
                }
                CraftChip("Impor .txt/.md", false, p, icon = CraftIcon.UPLOAD) {
                    importScript.launch(arrayOf("text/plain", "text/markdown", "text/*"))
                }
                if (storyPrompt.isNotEmpty()) {
                    CraftChip("Bersihkan", false, p, icon = CraftIcon.CLOSE) { setStoryPrompt("") }
                }
            }

            // Aspect Ratio (synced to project.renderSettings)
            Text("RASIO ASPEK", fontSize = 10.sp, fontWeight = FontWeight.Bold, fontFamily = StudioSansFamily, color = p.textMuted)
            FlowRow(
                modifier = Modifier.fillMaxWidth(),
                horizontalArrangement = Arrangement.spacedBy(6.dp),
                verticalArrangement = Arrangement.spacedBy(6.dp)
            ) {
                listOf("9:16", "16:9", "1:1", "4:5").forEach { a ->
                    CraftChip(a, selectedAspect == a, p) {
                        onProjectQuickChange(project.copy(renderSettings = project.renderSettings.copy(aspect = a)))
                    }
                }
            }

            // Duration (synced to project.renderSettings)
            Row(verticalAlignment = Alignment.CenterVertically, horizontalArrangement = Arrangement.SpaceBetween, modifier = Modifier.fillMaxWidth()) {
                Text("DURASI VIDEO", fontSize = 10.sp, fontWeight = FontWeight.Bold, fontFamily = StudioSansFamily, color = p.textMuted)
                Text(
                    "${selectedDuration}s (${ProjectMetadataParser.formatDurationMmSs(selectedDuration)})",
                    fontSize = 11.sp,
                    fontWeight = FontWeight.Bold,
                    fontFamily = StudioMonoFamily,
                    color = p.accent
                )
            }
            Row(
                modifier = Modifier.fillMaxWidth().horizontalScroll(rememberScrollState()),
                horizontalArrangement = Arrangement.spacedBy(6.dp)
            ) {
                listOf(5, 10, 15, 30, 45, 60, 90).forEach { d ->
                    CraftChip("${d}s", selectedDuration == d, p) {
                        manualDurationInput = d.toString()
                        onProjectQuickChange(project.copy(renderSettings = project.renderSettings.copy(durationSeconds = d)))
                    }
                }
            }
            Box(
                modifier = Modifier
                    .fillMaxWidth()
                    .clip(RoundedCornerShape(12.dp))
                    .background(p.surfaceTier2)
                    .border(1.dp, p.hairlineBorder, RoundedCornerShape(12.dp))
                    .padding(horizontal = 12.dp, vertical = 9.dp)
            ) {
                if (manualDurationInput.isEmpty()) {
                    Text("Ketik durasi kustom (1-180 detik) atau mm:ss", fontSize = 11.5.sp, color = p.textMuted, fontFamily = StudioSansFamily)
                }
                BasicTextField(
                    value = manualDurationInput,
                    onValueChange = { raw ->
                        manualDurationInput = raw.take(8)
                        ProjectMetadataParser.parseFlexibleDurationSeconds(raw)?.let { parsed ->
                            onProjectQuickChange(project.copy(renderSettings = project.renderSettings.copy(durationSeconds = parsed)))
                        }
                    },
                    singleLine = true,
                    textStyle = TextStyle(color = p.textPrimary, fontSize = 12.sp, fontFamily = StudioMonoFamily),
                    cursorBrush = SolidColor(p.accent),
                    modifier = Modifier.fillMaxWidth()
                )
            }

            // Categorized Visual Styles — FlowRow prevents category pill clipping on portrait phones
            Text("GAYA VISUAL", fontSize = 10.sp, fontWeight = FontWeight.Bold, fontFamily = StudioSansFamily, color = p.textMuted)
            FlowRow(
                modifier = Modifier.fillMaxWidth(),
                horizontalArrangement = Arrangement.spacedBy(6.dp),
                verticalArrangement = Arrangement.spacedBy(6.dp)
            ) {
                styleCategories.forEachIndexed { idx, (catName, _) ->
                    CraftChip(catName, activeStyleCategory == idx, p) { activeStyleCategory = idx }
                }
            }
            val currentCategoryStyles = styleCategories.getOrElse(activeStyleCategory) { styleCategories.first() }.second
            FlowRow(
                modifier = Modifier.fillMaxWidth(),
                horizontalArrangement = Arrangement.spacedBy(6.dp),
                verticalArrangement = Arrangement.spacedBy(6.dp)
            ) {
                currentCategoryStyles.forEach { styleName ->
                    CraftChip(styleName, selectedStyle == styleName, p) { setSelectedStyle(styleName) }
                }
            }

            CraftPrimaryButton(
                text = if (isBusy) "Sedang memproses..." else "Buat Video & Preview",
                loading = isBusy,
                enabled = !isBusy,
                p = p,
                icon = CraftIcon.WAND,
                testTagName = "kreator_generate_btn",
                onClick = {
                    if (storyPrompt.isBlank()) {
                        isError = true
                        statusMsg = "Tulis cerita atau ide video terlebih dahulu."
                        return@CraftPrimaryButton
                    }
                    if (!isAiReady && cfg.sourceMode == AiSourceMode.BYOK) {
                        isError = true
                        statusMsg = "API Key $providerShort belum diisi. Atur API Key atau aktifkan Gemini Bawaan."
                        onOpenSettings()
                        return@CraftPrimaryButton
                    }
                    scope.launch {
                        isBusy = true
                        isError = false
                        statusMsg = "Memahami proyek & aset lokal..."
                        runCatching {
                            AiVideoDirector.generateNew(
                                context = activity,
                                baseProject = project,
                                storyPrompt = storyPrompt,
                                aspect = selectedAspect,
                                durationSeconds = selectedDuration,
                                stylePreset = selectedStyle,
                                onStatus = { statusMsg = it }
                            )
                        }.onSuccess { updated ->
                            isBusy = false
                            statusMsg = "Video berhasil dibuat. Membuka Live Preview..."
                            Toast.makeText(activity, "Video siap diputar & dirender", Toast.LENGTH_SHORT).show()
                            onApplyGenerated(updated, "Video baru dibuat ($selectedStyle)")
                        }.onFailure { err ->
                            isBusy = false
                            isError = true
                            statusMsg = err.message ?: "Gagal membuat video."
                        }
                    }
                }
            )

            if (isBusy) {
                AiStepProgressIndicator(statusMessage = statusMsg, p = p)
            } else if (statusMsg.isNotBlank()) {
                Box(
                    modifier = Modifier
                        .fillMaxWidth()
                        .clip(RoundedCornerShape(10.dp))
                        .background(if (isError) p.errorRed.copy(alpha = 0.12f) else p.accentSoft)
                        .border(1.dp, (if (isError) p.errorRed else p.accent).copy(alpha = 0.45f), RoundedCornerShape(10.dp))
                        .padding(10.dp)
                ) {
                    Text(
                        text = statusMsg,
                        fontSize = 11.5.sp,
                        lineHeight = 16.sp,
                        color = if (isError) p.errorRed else p.textPrimary
                    )
                }
            }
        }

        // Card 2: Revisi Video dengan AI (Surgical + Visual Preview Toggle) right below Creator card
        CraftCard(p = p) {
            Row(
                modifier = Modifier.fillMaxWidth(),
                horizontalArrangement = Arrangement.SpaceBetween,
                verticalAlignment = Alignment.CenterVertically
            ) {
                Column(modifier = Modifier.weight(1f)) {
                    Text("Revisi Video dengan AI", fontSize = 14.5.sp, fontWeight = FontWeight.Bold, fontFamily = StudioSansFamily, color = p.textPrimary)
                    Text("Ubah skala objek, pencahayaan, atau posisi teks tanpa merusak adegan lain.", fontSize = 11.sp, color = p.textSecondary)
                }
                if (canUndo) {
                    CraftChip("Undo", false, p, icon = CraftIcon.UNDO, onClick = onUndo)
                }
            }

            // Optional Visual Preview Toggle
            Row(
                modifier = Modifier
                    .fillMaxWidth()
                    .clip(RoundedCornerShape(11.dp))
                    .background(p.surfaceTier2)
                    .border(1.dp, p.hairlineBorder, RoundedCornerShape(11.dp))
                    .clickable { includeVisualPreview = !includeVisualPreview }
                    .padding(horizontal = 11.dp, vertical = 6.dp)
                    .testTag("kreator_visual_preview_toggle_row"),
                horizontalArrangement = Arrangement.SpaceBetween,
                verticalAlignment = Alignment.CenterVertically
            ) {
                Row(
                    modifier = Modifier.weight(1f),
                    verticalAlignment = Alignment.CenterVertically,
                    horizontalArrangement = Arrangement.spacedBy(7.dp)
                ) {
                    StudioIcon(CraftIcon.EYE, tint = if (includeVisualPreview) p.accent else p.textMuted, size = 14.dp)
                    Column {
                        Text(
                            "Lihatkan Preview ke AI",
                            fontSize = 11.5.sp,
                            fontWeight = FontWeight.SemiBold,
                            fontFamily = StudioSansFamily,
                            color = p.textPrimary
                        )
                        Text(
                            "Lampirkan gambar layar aktif agar AI melihat visual sebelum merevisi",
                            fontSize = 10.sp,
                            color = p.textMuted,
                            maxLines = 1,
                            overflow = TextOverflow.Ellipsis
                        )
                    }
                }
                Switch(
                    checked = includeVisualPreview,
                    onCheckedChange = { includeVisualPreview = it },
                    colors = SwitchDefaults.colors(checkedThumbColor = Color.White, checkedTrackColor = p.accent),
                    modifier = Modifier.testTag("kreator_visual_preview_switch")
                )
            }

            Row(
                modifier = Modifier.fillMaxWidth(),
                verticalAlignment = Alignment.CenterVertically,
                horizontalArrangement = Arrangement.spacedBy(8.dp)
            ) {
                Box(
                    modifier = Modifier
                        .weight(1f)
                        .clip(RoundedCornerShape(10.dp))
                        .background(p.surfaceTier2)
                        .border(1.dp, p.hairlineBorder, RoundedCornerShape(10.dp))
                        .padding(horizontal = 11.dp, vertical = 10.dp)
                ) {
                    if (revisionPrompt.isEmpty()) {
                        Text("Misal: botol lebih besar, cahaya lebih hangat golden hour...", fontSize = 12.sp, color = p.textMuted, maxLines = 1, overflow = TextOverflow.Ellipsis)
                    }
                    BasicTextField(
                        value = revisionPrompt,
                        onValueChange = { setRevisionPrompt(it) },
                        singleLine = true,
                        textStyle = TextStyle(color = p.textPrimary, fontSize = 12.5.sp),
                        cursorBrush = SolidColor(p.accent),
                        modifier = Modifier
                            .fillMaxWidth()
                            .testTag("kreator_revision_input")
                    )
                }
                Box(
                    modifier = Modifier
                        .clip(RoundedCornerShape(10.dp))
                        .background(p.accent)
                        .clickable(enabled = !isBusy) {
                            if (revisionPrompt.isBlank()) {
                                isError = true
                                statusMsg = "Tuliskan instruksi revisi terlebih dahulu."
                                return@clickable
                            }
                            if (!isAiReady && cfg.sourceMode == AiSourceMode.BYOK) {
                                isError = true
                                statusMsg = "API Key $providerShort belum diisi. Atur AI atau gunakan Gemini Bawaan."
                                onOpenSettings()
                                return@clickable
                            }
                            scope.launch {
                                isBusy = true
                                isError = false
                                statusMsg = if (includeVisualPreview) "Menangkap preview layar untuk AI..." else "Memahami proyek..."
                                runCatching {
                                    val bmp = if (includeVisualPreview && onCapturePreviewBitmap != null) {
                                        runCatching { onCapturePreviewBitmap.invoke() }.getOrNull()
                                    } else null
                                    try {
                                        AiVideoDirector.reviseExistingWithSummary(
                                            context = activity,
                                            currentProject = project,
                                            revisionPrompt = revisionPrompt,
                                            previewBitmap = bmp,
                                            runtimeError = runtimeError,
                                            blankFrameWarning = blankFrameWarning,
                                            onStatus = { statusMsg = it }
                                        )
                                    } finally {
                                        if (bmp != null && !bmp.isRecycled) runCatching { bmp.recycle() }
                                    }
                                }.onSuccess { res ->
                                    isBusy = false
                                    setRevisionPrompt("")
                                    statusMsg = res.summaryId
                                    Toast.makeText(activity, res.summaryId, Toast.LENGTH_SHORT).show()
                                    onApplyGenerated(res.project, res.summaryId)
                                }.onFailure { err ->
                                    isBusy = false
                                    isError = true
                                    statusMsg = err.message ?: "Gagal merevisi video."
                                }
                            }
                        }
                        .padding(horizontal = 14.dp, vertical = 10.dp)
                        .testTag("kreator_revision_send_btn")
                ) {
                    Text("Revisi", fontSize = 12.sp, fontWeight = FontWeight.Bold, color = p.onAccent)
                }
            }
        }

        // Card 3: Quick Creative Actions & Quick Text Props Edit
        CraftCard(p = p) {
            Text("Kontrol Cepat Proyek Aktif", fontSize = 14.sp, fontWeight = FontWeight.Bold, fontFamily = StudioSansFamily, color = p.textPrimary)
            Text(
                "${project.name} • ${project.renderSettings.aspect} • ${project.renderSettings.durationSeconds}s",
                fontSize = 11.5.sp,
                color = p.textSecondary,
                maxLines = 1,
                overflow = TextOverflow.Ellipsis
            )
            FlowRow(
                modifier = Modifier.fillMaxWidth(),
                horizontalArrangement = Arrangement.spacedBy(8.dp),
                verticalArrangement = Arrangement.spacedBy(8.dp)
            ) {
                CraftChip("Pilih Template", false, p, icon = CraftIcon.LAYERS, onClick = onOpenTemplates)
                CraftChip(
                    if (project.renderSettings.voiceoverUri.isNotBlank()) "VO Aktif" else "Tambah VO",
                    project.renderSettings.voiceoverUri.isNotBlank(),
                    p,
                    icon = CraftIcon.AUDIO_WAVE,
                    onClick = onPickVoiceover
                )
                CraftChip(
                    if (project.renderSettings.bgmUri.isNotBlank()) "BGM Kustom" else "Tambah BGM",
                    project.renderSettings.bgmUri.isNotBlank(),
                    p,
                    icon = CraftIcon.SLIDERS,
                    onClick = onPickBgm
                )
                CraftChip("Buka Preview & Render", true, p, icon = CraftIcon.FILM, onClick = onGoRender)
                CraftChip("Lihat Kode Pro", false, p, icon = CraftIcon.CODE, onClick = onSwitchToPro)
            }

            Text("UBAH TEKS PROYEK", fontSize = 10.sp, fontWeight = FontWeight.Bold, fontFamily = StudioMonoFamily, color = p.textMuted)
            val textProps = parsedMeta?.props?.filter { it.type == app.codetovideo.studio.core.PropType.TEXT }.orEmpty().take(4)
            if (textProps.isNotEmpty()) {
                textProps.forEach { prop ->
                    val currentVal = project.propsValues[prop.key] ?: prop.defaultValue
                    Column(verticalArrangement = Arrangement.spacedBy(4.dp)) {
                        Text(prop.label, fontSize = 11.sp, fontWeight = FontWeight.Medium, color = p.textSecondary)
                        Box(
                            modifier = Modifier
                                .fillMaxWidth()
                                .clip(RoundedCornerShape(9.dp))
                                .background(p.surfaceTier2)
                                .border(1.dp, p.hairlineBorder, RoundedCornerShape(9.dp))
                                .padding(horizontal = 10.dp, vertical = 9.dp)
                        ) {
                            BasicTextField(
                                value = currentVal,
                                onValueChange = { next ->
                                    onProjectQuickChange(project.copy(propsValues = project.propsValues + (prop.key to next.take(256))))
                                },
                                singleLine = true,
                                textStyle = TextStyle(color = p.textPrimary, fontSize = 12.sp),
                                cursorBrush = SolidColor(p.accent),
                                modifier = Modifier.fillMaxWidth()
                            )
                        }
                    }
                }
            } else {
                Text(
                    "Proyek ini belum memiliki teks cepat yang dapat diedit langsung. Gunakan tombol 'Lihat Kode Pro' atau kartu 'Revisi Video dengan AI' di atas.",
                    fontSize = 11.5.sp,
                    lineHeight = 16.sp,
                    color = p.textMuted,
                    fontFamily = StudioSansFamily
                )
            }
        }
    }
}

/**
 * Floating Liquid Glass "Asisten AI" Bottom Sheet (used from Editor > Pro and Render quick revise).
 * Includes:
 * 1. Revisi Cepat (with optional Visual Preview attachment)
 * 2. AI Patch shortcut (opens diff-preview modal)
 * 3. Riwayat Singkat Revisi (1-tap restore)
 */
@Composable
fun AiQuickReviseOverlay(
    activity: MainActivity,
    project: StudioProject,
    isLight: Boolean = false,
    runtimeError: RuntimeErrorInfo? = null,
    blankFrameWarning: String? = null,
    aiHistoryLabels: List<String> = emptyList(),
    onRestoreHistoryAt: ((Int) -> Unit)? = null,
    onOpenAiPatchModal: (() -> Unit)? = null,
    onCapturePreviewBitmap: (suspend () -> Bitmap?)? = null,
    onDismiss: () -> Unit,
    onOpenSettings: () -> Unit,
    onRevised: (StudioProject, String) -> Unit
) {
    val p = LocalStudioPalette.current
    val scope = rememberCoroutineScope()
    val configVersion by AiConfigStore.configVersion.collectAsStateWithLifecycle()
    val cfg = remember(configVersion) { AiConfigStore.load(activity) }

    var activeSection by remember { mutableIntStateOf(0) } // 0 = Revisi Cepat, 1 = Riwayat
    var revText by remember { mutableStateOf("") }
    var includeVisual by remember { mutableStateOf(cfg.includePreviewImageOnVisualRevise) }
    var busy by remember { mutableStateOf(false) }
    var status by remember { mutableStateOf("") }
    var isErr by remember { mutableStateOf(false) }

    Box(
        modifier = Modifier
            .fillMaxSize()
            .background(p.modalScrim)
            .clickable(enabled = !busy, onClick = onDismiss)
            .testTag("ai_assistant_sheet"),
        contentAlignment = Alignment.BottomCenter
    ) {
        Column(
            modifier = Modifier
                .fillMaxWidth()
                .navigationBarsPadding()
                .imePadding()
                .padding(horizontal = 14.dp, vertical = 14.dp)
                .liquidGlassModal(cornerRadius = 22.dp)
                .clickable(enabled = false) {}
                .padding(16.dp),
            verticalArrangement = Arrangement.spacedBy(10.dp)
        ) {
            Row(
                modifier = Modifier.fillMaxWidth(),
                horizontalArrangement = Arrangement.SpaceBetween,
                verticalAlignment = Alignment.CenterVertically
            ) {
                Row(verticalAlignment = Alignment.CenterVertically, horizontalArrangement = Arrangement.spacedBy(8.dp)) {
                    StudioIcon(CraftIcon.WAND, tint = p.accent, size = 17.dp)
                    Column {
                        Text("Asisten AI", fontSize = 15.5.sp, fontWeight = FontWeight.Bold, fontFamily = StudioSansFamily, color = p.textPrimary)
                        Text(cfg.shortStatusBadge(), fontSize = 10.5.sp, color = p.textSecondary)
                    }
                }
                Row(horizontalArrangement = Arrangement.spacedBy(6.dp), verticalAlignment = Alignment.CenterVertically) {
                    CraftChip("Pengaturan", false, p, icon = CraftIcon.SETTINGS, onClick = onOpenSettings)
                    Box(
                        modifier = Modifier
                            .size(34.dp)
                            .clip(RoundedCornerShape(9.dp))
                            .background(p.surfaceTier2)
                            .border(1.dp, p.hairlineBorder, RoundedCornerShape(9.dp))
                            .clickable { if (!busy) onDismiss() },
                        contentAlignment = Alignment.Center
                    ) {
                        StudioIcon(CraftIcon.CLOSE, tint = p.textPrimary, size = 14.dp)
                    }
                }
            }

            // Section pills: Revisi Cepat | AI Patch | Riwayat
            Row(
                modifier = Modifier.fillMaxWidth().horizontalScroll(rememberScrollState()),
                horizontalArrangement = Arrangement.spacedBy(6.dp)
            ) {
                CraftChip("Revisi Cepat", activeSection == 0, p, icon = CraftIcon.WAND) { activeSection = 0 }
                if (onOpenAiPatchModal != null) {
                    CraftChip("AI Patch & Diff", false, p, icon = CraftIcon.CODE) {
                        onDismiss()
                        onOpenAiPatchModal()
                    }
                }
                if (aiHistoryLabels.isNotEmpty() && onRestoreHistoryAt != null) {
                    CraftChip("Riwayat (${aiHistoryLabels.size})", activeSection == 1, p, icon = CraftIcon.UNDO) {
                        activeSection = 1
                    }
                }
            }

            if (activeSection == 0) {
                Text(
                    "Jelaskan perubahan terarah yang kamu inginkan. Adegan lain yang sudah bagus akan tetap dipertahankan.",
                    fontSize = 11.5.sp,
                    color = p.textSecondary
                )

                Row(
                    modifier = Modifier
                        .fillMaxWidth()
                        .clip(RoundedCornerShape(10.dp))
                        .background(p.surfaceTier2)
                        .border(1.dp, p.hairlineBorder, RoundedCornerShape(10.dp))
                        .clickable { includeVisual = !includeVisual }
                        .padding(horizontal = 10.dp, vertical = 5.dp),
                    horizontalArrangement = Arrangement.SpaceBetween,
                    verticalAlignment = Alignment.CenterVertically
                ) {
                    Row(verticalAlignment = Alignment.CenterVertically, horizontalArrangement = Arrangement.spacedBy(6.dp)) {
                        StudioIcon(CraftIcon.EYE, tint = if (includeVisual) p.accent else p.textMuted, size = 14.dp)
                        Text("Sertakan Tampilan Layar Preview", fontSize = 11.5.sp, color = p.textPrimary, fontWeight = FontWeight.Medium)
                    }
                    Switch(
                        checked = includeVisual,
                        onCheckedChange = { includeVisual = it },
                        colors = SwitchDefaults.colors(checkedThumbColor = Color.White, checkedTrackColor = p.accent)
                    )
                }

                Box(
                    modifier = Modifier
                        .fillMaxWidth()
                        .heightIn(min = 84.dp, max = 150.dp)
                        .clip(RoundedCornerShape(12.dp))
                        .background(p.surfaceTier2)
                        .border(1.dp, p.hairlineBorder, RoundedCornerShape(12.dp))
                        .padding(12.dp)
                ) {
                    if (revText.isEmpty()) {
                        Text(
                            "Contoh: turunkan posisi judul agar aman dari ikon TikTok, pencahayaan buat lebih hangat...",
                            fontSize = 12.sp,
                            color = p.textMuted
                        )
                    }
                    BasicTextField(
                        value = revText,
                        onValueChange = { revText = it },
                        textStyle = TextStyle(color = p.textPrimary, fontSize = 12.5.sp, lineHeight = 18.sp),
                        cursorBrush = SolidColor(p.accent),
                        modifier = Modifier
                            .fillMaxWidth()
                            .testTag("ai_assistant_revise_input")
                    )
                }

                CraftPrimaryButton(
                    text = if (busy) status.ifBlank { "Menerapkan revisi..." } else "Terapkan Revisi & Preview",
                    loading = busy,
                    enabled = !busy,
                    p = p,
                    icon = CraftIcon.CHECK,
                    testTagName = "ai_assistant_apply_btn",
                    onClick = {
                        if (revText.isBlank()) {
                            isErr = true
                            status = "Tuliskan instruksi revisi terlebih dahulu."
                            return@CraftPrimaryButton
                        }
                        scope.launch {
                            busy = true
                            isErr = false
                            status = if (includeVisual) "Menangkap preview layar untuk AI..." else "Memahami proyek..."
                            runCatching {
                                val bmp = if (includeVisual && onCapturePreviewBitmap != null) {
                                    runCatching { onCapturePreviewBitmap.invoke() }.getOrNull()
                                } else null
                                try {
                                    AiVideoDirector.reviseExistingWithSummary(
                                        context = activity,
                                        currentProject = project,
                                        revisionPrompt = revText,
                                        previewBitmap = bmp,
                                        runtimeError = runtimeError,
                                        blankFrameWarning = blankFrameWarning,
                                        onStatus = { status = it }
                                    )
                                } finally {
                                    if (bmp != null && !bmp.isRecycled) runCatching { bmp.recycle() }
                                }
                            }.onSuccess { res ->
                                busy = false
                                Toast.makeText(activity, res.summaryId, Toast.LENGTH_SHORT).show()
                                onRevised(res.project, res.summaryId)
                            }.onFailure { err ->
                                busy = false
                                isErr = true
                                status = err.message ?: "Gagal merevisi."
                            }
                        }
                    }
                )

                if (busy) {
                    AiStepProgressIndicator(statusMessage = status, p = p)
                } else if (status.isNotBlank()) {
                    Text(status, fontSize = 11.5.sp, color = if (isErr) p.errorRed else p.accent)
                }
            } else {
                // Short Revision History with 1-tap restore
                Text(
                    "Ketuk salah satu riwayat untuk mengembalikan skrip ke versi sebelumnya.",
                    fontSize = 11.5.sp,
                    color = p.textSecondary
                )
                Column(
                    modifier = Modifier
                        .fillMaxWidth()
                        .heightIn(max = 220.dp)
                        .verticalScroll(rememberScrollState()),
                    verticalArrangement = Arrangement.spacedBy(6.dp)
                ) {
                    aiHistoryLabels.indices.reversed().forEach { idx ->
                        val label = aiHistoryLabels.getOrElse(idx) { "Snapshot #${idx + 1}" }
                        Row(
                            modifier = Modifier
                                .fillMaxWidth()
                                .clip(RoundedCornerShape(10.dp))
                                .background(p.surfaceTier2)
                                .border(1.dp, p.hairlineBorder, RoundedCornerShape(10.dp))
                                .clickable {
                                    onRestoreHistoryAt?.invoke(idx)
                                    onDismiss()
                                }
                                .padding(horizontal = 12.dp, vertical = 10.dp),
                            horizontalArrangement = Arrangement.SpaceBetween,
                            verticalAlignment = Alignment.CenterVertically
                        ) {
                            Text(
                                text = "#${idx + 1} • $label",
                                fontSize = 12.sp,
                                color = p.textPrimary,
                                maxLines = 1,
                                overflow = TextOverflow.Ellipsis,
                                modifier = Modifier.weight(1f)
                            )
                            Text(
                                text = "Pulihkan",
                                fontSize = 11.sp,
                                fontWeight = FontWeight.Bold,
                                color = p.accent
                            )
                        }
                    }
                }
            }
        }
    }
}

/**
 * Liquid Glass Bottom Sheet "Pengaturan AI" (Modul 1 & Modul 4):
 * - Source switcher: Gemini Bawaan (Otomatis) vs API Key Sendiri (BYOK)
 * - Model mode selector: Cepat (Harian) vs Cerdas (Pro/Kompleks)
 * - Visual preview toggle: Kirim Gambar Preview saat Revisi Visual (Default ON)
 * - Encrypted BYOK key entry preserved via SecureKeyVault when BYOK is selected.
 */
@OptIn(ExperimentalLayoutApi::class)
@Composable
fun AiSettingsOverlay(
    activity: MainActivity,
    isLight: Boolean = false,
    onDismiss: () -> Unit
) {
    val p = LocalStudioPalette.current
    app.codetovideo.studio.security.SecureWindowEffect(activity = activity, ownerToken = "AiSettingsOverlay")
    val initial = remember { AiConfigStore.load(activity) }

    var sourceMode by remember { mutableStateOf(initial.sourceMode) }
    var modelTier by remember { mutableStateOf(initial.modelTier) }
    var includeVisualOnRevise by remember { mutableStateOf(initial.includePreviewImageOnVisualRevise) }
    var provider by remember { mutableStateOf(initial.provider) }
    var geminiKey by remember { mutableStateOf(initial.geminiKey) }
    var geminiModel by remember {
        mutableStateOf(
            if (initial.geminiModel.contains("2.0")) "gemini-2.5-flash" else initial.geminiModel
        )
    }
    var orKey by remember { mutableStateOf(initial.openRouterKey) }
    var orModel by remember { mutableStateOf(initial.openRouterModel) }
    var showSecret by remember { mutableStateOf(false) }
    var validationError by remember { mutableStateOf<String?>(null) }

    Box(
        modifier = Modifier
            .fillMaxSize()
            .background(p.modalScrim)
            .clickable(onClick = onDismiss)
            .testTag("ai_settings_sheet"),
        contentAlignment = Alignment.BottomCenter
    ) {
        Column(
            modifier = Modifier
                .fillMaxWidth()
                .navigationBarsPadding()
                .imePadding()
                .padding(horizontal = 14.dp, vertical = 14.dp)
                .liquidGlassModal(cornerRadius = 22.dp)
                .clickable(enabled = false) {}
                .verticalScroll(rememberScrollState())
                .padding(16.dp),
            verticalArrangement = Arrangement.spacedBy(12.dp)
        ) {
            Row(
                modifier = Modifier.fillMaxWidth(),
                horizontalArrangement = Arrangement.SpaceBetween,
                verticalAlignment = Alignment.CenterVertically
            ) {
                Column(Modifier.weight(1f)) {
                    Text("Pengaturan AI", fontSize = 16.sp, fontWeight = FontWeight.Bold, fontFamily = StudioSansFamily, color = p.textPrimary)
                    Text("Preview & render MP4 tetap 100% offline. Internet hanya dipakai saat fitur AI ditekan.", fontSize = 11.sp, color = p.textSecondary)
                }
                Box(
                    modifier = Modifier
                        .size(40.dp)
                        .clip(RoundedCornerShape(10.dp))
                        .background(p.surfaceTier2)
                        .border(1.dp, p.hairlineBorder, RoundedCornerShape(10.dp))
                        .clickable(onClick = onDismiss),
                    contentAlignment = Alignment.Center
                ) {
                    StudioIcon(CraftIcon.CLOSE, tint = p.textPrimary, size = 14.dp)
                }
            }

            // 1. Source switcher: Gemini Bawaan vs BYOK
            Text("SUMBER AI", fontSize = 10.sp, fontWeight = FontWeight.Bold, fontFamily = StudioMonoFamily, color = p.textMuted)
            Row(modifier = Modifier.fillMaxWidth(), horizontalArrangement = Arrangement.spacedBy(8.dp)) {
                AiSourceMode.entries.forEach { mode ->
                    val selected = sourceMode == mode
                    Column(
                        modifier = Modifier
                            .weight(1f)
                            .clip(RoundedCornerShape(12.dp))
                            .background(if (selected) p.accentSoft else p.surfaceTier2)
                            .border(1.dp, if (selected) p.accent else p.hairlineBorder, RoundedCornerShape(12.dp))
                            .clickable { sourceMode = mode }
                            .padding(horizontal = 10.dp, vertical = 10.dp)
                            .testTag("ai_source_${mode.name.lowercase()}"),
                        verticalArrangement = Arrangement.spacedBy(3.dp)
                    ) {
                        Text(
                            text = if (mode == AiSourceMode.FIREBASE_BUILTIN) "✦ Gemini Bawaan" else "API Key Sendiri",
                            fontSize = 12.sp,
                            fontWeight = FontWeight.Bold,
                            color = if (selected) p.accent else p.textPrimary,
                            maxLines = 1,
                            overflow = TextOverflow.Ellipsis
                        )
                        Text(
                            text = if (mode == AiSourceMode.FIREBASE_BUILTIN) "Otomatis tanpa API Key" else "Cadangan BYOK terenkripsi",
                            fontSize = 10.sp,
                            color = p.textSecondary,
                            maxLines = 1,
                            overflow = TextOverflow.Ellipsis
                        )
                    }
                }
            }

            // 2. Model speed/intelligence mode selector
            if (sourceMode == AiSourceMode.FIREBASE_BUILTIN) {
                Text("MODE MODEL GEMINI", fontSize = 10.sp, fontWeight = FontWeight.Bold, fontFamily = StudioMonoFamily, color = p.textMuted)
                Row(modifier = Modifier.fillMaxWidth(), horizontalArrangement = Arrangement.spacedBy(8.dp)) {
                    AiModelTier.entries.forEach { tier ->
                        val selected = modelTier == tier
                        Column(
                            modifier = Modifier
                                .weight(1f)
                                .clip(RoundedCornerShape(12.dp))
                                .background(if (selected) p.accentSoft else p.surfaceTier2)
                                .border(1.dp, if (selected) p.accent else p.hairlineBorder, RoundedCornerShape(12.dp))
                                .clickable { modelTier = tier }
                                .padding(horizontal = 10.dp, vertical = 10.dp)
                                .testTag("ai_tier_${tier.name.lowercase()}"),
                            verticalArrangement = Arrangement.spacedBy(2.dp)
                        ) {
                            Text(
                                text = tier.labelId,
                                fontSize = 12.sp,
                                fontWeight = FontWeight.Bold,
                                color = if (selected) p.accent else p.textPrimary,
                                maxLines = 1,
                                overflow = TextOverflow.Ellipsis
                            )
                            Text(
                                text = tier.subtitleId,
                                fontSize = 10.sp,
                                color = p.textSecondary,
                                lineHeight = 13.sp,
                                maxLines = 2,
                                overflow = TextOverflow.Ellipsis
                            )
                        }
                    }
                }
            }

            // 3. Visual context toggle (Default: ON)
            Row(
                modifier = Modifier
                    .fillMaxWidth()
                    .clip(RoundedCornerShape(12.dp))
                    .background(p.surfaceTier2)
                    .border(1.dp, p.hairlineBorder, RoundedCornerShape(12.dp))
                    .clickable { includeVisualOnRevise = !includeVisualOnRevise }
                    .padding(horizontal = 12.dp, vertical = 8.dp),
                horizontalArrangement = Arrangement.SpaceBetween,
                verticalAlignment = Alignment.CenterVertically
            ) {
                Column(modifier = Modifier.weight(1f), verticalArrangement = Arrangement.spacedBy(2.dp)) {
                    Text(
                        "Kirim Gambar Preview saat Revisi Visual",
                        fontSize = 12.sp,
                        fontWeight = FontWeight.SemiBold,
                        color = p.textPrimary
                    )
                    Text(
                        "Lampirkan screenshot layar aktif agar AI melihat tata letak & pencahayaan",
                        fontSize = 10.sp,
                        color = p.textSecondary
                    )
                }
                Switch(
                    checked = includeVisualOnRevise,
                    onCheckedChange = { includeVisualOnRevise = it },
                    colors = SwitchDefaults.colors(checkedThumbColor = Color.White, checkedTrackColor = p.accent),
                    modifier = Modifier.testTag("ai_settings_visual_toggle")
                )
            }

            // 4. BYOK Key fields (only shown when BYOK is selected)
            if (sourceMode == AiSourceMode.BYOK) {
                Text("PENYEDIA BYOK (TERENKRIPSI LOKAL)", fontSize = 10.sp, fontWeight = FontWeight.Bold, fontFamily = StudioMonoFamily, color = p.textMuted)
                Row(horizontalArrangement = Arrangement.spacedBy(8.dp)) {
                    CraftChip("Google Gemini", provider == ByokProvider.GEMINI, p) { provider = ByokProvider.GEMINI }
                    CraftChip("OpenRouter", provider == ByokProvider.OPENROUTER, p) { provider = ByokProvider.OPENROUTER }
                }

                if (provider == ByokProvider.GEMINI) {
                    Row(modifier = Modifier.fillMaxWidth(), horizontalArrangement = Arrangement.SpaceBetween, verticalAlignment = Alignment.CenterVertically) {
                        Text("GEMINI API KEY", fontSize = 10.sp, fontWeight = FontWeight.Bold, fontFamily = StudioMonoFamily, color = p.textMuted)
                        Text(
                            if (showSecret) "Sembunyikan" else "Lihat",
                            fontSize = 11.sp,
                            fontWeight = FontWeight.SemiBold,
                            color = p.accent,
                            modifier = Modifier.clickable { showSecret = !showSecret }
                        )
                    }
                    AiInputField(
                        value = geminiKey,
                        onValueChange = { geminiKey = it },
                        placeholder = "Tempel API Key (AIzaSy...)",
                        secret = !showSecret,
                        p = p
                    )

                    Text("MODEL GEMINI BYOK", fontSize = 10.sp, fontWeight = FontWeight.Bold, fontFamily = StudioMonoFamily, color = p.textMuted)
                    FlowRow(horizontalArrangement = Arrangement.spacedBy(6.dp), verticalArrangement = Arrangement.spacedBy(6.dp)) {
                        listOf("gemini-2.5-flash", "gemini-2.5-pro").forEach { m ->
                            CraftChip(m, geminiModel == m, p) { geminiModel = m }
                        }
                    }
                    AiInputField(
                        value = geminiModel,
                        onValueChange = { geminiModel = it.trim() },
                        placeholder = "Model kustom (mis. gemini-2.5-flash)",
                        p = p
                    )
                } else {
                    Row(modifier = Modifier.fillMaxWidth(), horizontalArrangement = Arrangement.SpaceBetween, verticalAlignment = Alignment.CenterVertically) {
                        Text("OPENROUTER API KEY", fontSize = 10.sp, fontWeight = FontWeight.Bold, fontFamily = StudioMonoFamily, color = p.textMuted)
                        Text(
                            if (showSecret) "Sembunyikan" else "Lihat",
                            fontSize = 11.sp,
                            fontWeight = FontWeight.SemiBold,
                            color = p.accent,
                            modifier = Modifier.clickable { showSecret = !showSecret }
                        )
                    }
                    AiInputField(
                        value = orKey,
                        onValueChange = { orKey = it },
                        placeholder = "Tempel API Key (sk-or-v1-...)",
                        secret = !showSecret,
                        p = p
                    )
                    Text("MODEL OPENROUTER", fontSize = 10.sp, fontWeight = FontWeight.Bold, fontFamily = StudioMonoFamily, color = p.textMuted)
                    AiInputField(
                        value = orModel,
                        onValueChange = { orModel = it.trim() },
                        placeholder = "google/gemini-2.5-flash",
                        p = p
                    )
                }
            }

            if (!validationError.isNullOrBlank()) {
                Text(
                    text = validationError.orEmpty(),
                    fontSize = 11.5.sp,
                    color = p.errorRed,
                    fontFamily = StudioSansFamily
                )
            }

            CraftPrimaryButton(
                text = "Simpan Pengaturan AI",
                loading = false,
                enabled = true,
                p = p,
                icon = CraftIcon.CHECK,
                testTagName = "ai_settings_save_btn",
                onClick = {
                    val vault = SecureKeyVault.getInstance(activity)
                    val trimmedGemini = geminiKey.trim()
                    val trimmedOr = orKey.trim()
                    if (trimmedGemini.isNotEmpty()) {
                        val check = vault.validateKeyFormat(ApiKeyProvider.GEMINI, trimmedGemini)
                        if (check is KeyValidationResult.Invalid) {
                            validationError = check.reasonIndonesian
                            return@CraftPrimaryButton
                        }
                    }
                    if (trimmedOr.isNotEmpty()) {
                        val check = vault.validateKeyFormat(ApiKeyProvider.OPENROUTER, trimmedOr)
                        if (check is KeyValidationResult.Invalid) {
                            validationError = check.reasonIndonesian
                            return@CraftPrimaryButton
                        }
                    }
                    validationError = null
                    val safeGeminiModel = geminiModel.trim().ifBlank { "gemini-2.5-flash" }
                    val safeOrModel = orModel.trim().ifBlank { "google/gemini-2.5-flash" }
                    AiConfigStore.save(
                        activity,
                        AiConfig(
                            sourceMode = sourceMode,
                            modelTier = modelTier,
                            includePreviewImageOnVisualRevise = includeVisualOnRevise,
                            provider = provider,
                            geminiKey = trimmedGemini,
                            geminiModel = safeGeminiModel,
                            openRouterKey = trimmedOr,
                            openRouterModel = safeOrModel
                        )
                    )
                    Toast.makeText(activity, "Pengaturan AI disimpan", Toast.LENGTH_SHORT).show()
                    onDismiss()
                }
            )
        }
    }
}

@Composable
private fun AiInputField(
    value: String,
    onValueChange: (String) -> Unit,
    placeholder: String,
    p: StudioPalette,
    secret: Boolean = false
) {
    Box(
        modifier = Modifier
            .fillMaxWidth()
            .clip(RoundedCornerShape(10.dp))
            .background(p.surfaceTier2)
            .border(1.dp, p.hairlineBorder, RoundedCornerShape(10.dp))
            .padding(horizontal = 12.dp, vertical = 10.dp)
    ) {
        if (value.isEmpty()) {
            Text(placeholder, fontSize = 12.sp, color = p.textMuted, maxLines = 1, overflow = TextOverflow.Ellipsis)
        }
        BasicTextField(
            value = value,
            onValueChange = onValueChange,
            singleLine = true,
            visualTransformation = if (secret) PasswordVisualTransformation() else VisualTransformation.None,
            textStyle = TextStyle(color = p.textPrimary, fontSize = 12.5.sp, fontFamily = StudioMonoFamily),
            cursorBrush = SolidColor(p.accent),
            modifier = Modifier.fillMaxWidth()
        )
    }
}
