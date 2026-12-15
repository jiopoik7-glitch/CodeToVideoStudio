package app.codetovideo.studio.ui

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
import androidx.compose.foundation.shape.RoundedCornerShape
import androidx.compose.foundation.text.BasicTextField
import androidx.compose.foundation.verticalScroll
import androidx.compose.material3.CircularProgressIndicator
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
import app.codetovideo.studio.MainActivity
import app.codetovideo.studio.ai.AiConfig
import app.codetovideo.studio.ai.AiConfigStore
import app.codetovideo.studio.ai.AiVideoDirector
import app.codetovideo.studio.ai.ByokProvider
import app.codetovideo.studio.ai.MasterPromptV50
import app.codetovideo.studio.core.ProjectMetadataParser
import app.codetovideo.studio.core.StudioProject
import app.codetovideo.studio.ui.theme.AppVersion
import app.codetovideo.studio.ui.theme.LocalStudioPalette
import app.codetovideo.studio.ui.theme.StudioInterFamily
import app.codetovideo.studio.ui.theme.StudioMonoFamily
import app.codetovideo.studio.ui.theme.StudioPalette
import app.codetovideo.studio.ui.theme.StudioSansFamily
import app.codetovideo.studio.ui.theme.liquidGlass
import kotlinx.coroutines.launch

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
    onClick: () -> Unit
) {
    val inter = remember { MutableInteractionSource() }
    val pressed by inter.collectIsPressedAsState()
    val sc by animateFloatAsState(if (pressed) 0.97f else 1f, spring(0.78f, 420f), label = "chip_sc")
    Row(
        modifier = Modifier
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
    onClick: () -> Unit
) {
    val inter = remember { MutableInteractionSource() }
    val pressed by inter.collectIsPressedAsState()
    val sc by animateFloatAsState(if (pressed && enabled && !loading) 0.97f else 1f, spring(0.65f, 500f), label = "cta_sc")
    Box(
        modifier = Modifier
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
 * Slim single-row Mode Switcher (Kreator | Pro) + Quick AI Revise & Undo when on Render tab.
 */
@Composable
fun CraftModeSwitcherBar(
    creatorMode: Boolean,
    showQuickReviseBtn: Boolean,
    canUndo: Boolean,
    onModeChange: (Boolean) -> Unit,
    onQuickRevise: () -> Unit,
    onUndo: () -> Unit
) {
    val p = LocalStudioPalette.current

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
                        .padding(horizontal = 11.dp, vertical = 5.dp),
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

        // Right contextual actions on Render screen
        Row(
            horizontalArrangement = Arrangement.spacedBy(6.dp),
            verticalAlignment = Alignment.CenterVertically
        ) {
            if (showQuickReviseBtn) {
                CraftActionChip(
                    label = "Revisi AI",
                    icon = CraftIcon.WAND,
                    filled = false,
                    onClick = onQuickRevise
                )
            }
            if (canUndo && showQuickReviseBtn) {
                Box(
                    modifier = Modifier
                        .size(30.dp)
                        .clip(RoundedCornerShape(8.dp))
                        .background(p.surfaceTier2)
                        .border(1.dp, p.hairlineBorder, RoundedCornerShape(8.dp))
                        .clickable(onClick = onUndo),
                    contentAlignment = Alignment.Center
                ) {
                    StudioIcon(CraftIcon.UNDO, tint = p.textPrimary, size = 14.dp)
                }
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
    persistedPrompt: String? = null,
    onPersistedPromptChange: ((String) -> Unit)? = null,
    persistedStyle: String? = null,
    onPersistedStyleChange: ((String) -> Unit)? = null,
    persistedRevisionPrompt: String? = null,
    onPersistedRevisionPromptChange: ((String) -> Unit)? = null,
    onApplyGenerated: (StudioProject) -> Unit,
    onProjectQuickChange: (StudioProject) -> Unit = onApplyGenerated,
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

    // Single source of truth synced directly with project.renderSettings
    val selectedAspect = project.renderSettings.aspect
    val selectedDuration = project.renderSettings.durationSeconds.coerceIn(1, 180)
    var manualDurationInput by remember(selectedDuration) { mutableStateOf(selectedDuration.toString()) }
    var activeStyleCategory by remember { mutableIntStateOf(0) }
    var isBusy by remember { mutableStateOf(false) }
    var statusMsg by remember { mutableStateOf("") }
    var isError by remember { mutableStateOf(false) }

    val parsedMeta = remember(project.sourceBody) { runCatching { ProjectMetadataParser.parse(project.sourceBody) }.getOrNull() }
    val cfg = AiConfigStore.load(activity)
    val isByokConnected = when (cfg.provider) {
        ByokProvider.GEMINI -> cfg.geminiKey.isNotBlank()
        ByokProvider.OPENROUTER -> cfg.openRouterKey.isNotBlank()
    }
    val providerShort = if (cfg.provider == ByokProvider.GEMINI) "Gemini" else "OpenRouter"

    // Categorized Visual Styles combining v11.5 + v12.0 Aether presets
    val styleCategories = remember {
        val baseStyles = MasterPromptV50.WIZARD_STYLES.map { it.first }
        listOf(
            "Cinematic & Editorial" to (baseStyles.filter {
                it.contains("Swiss", true) || it.contains("Apple", true) || it.contains("Cinema", true) ||
                    it.contains("Editorial", true) || it.contains("Liquid", true) || it.contains("Noir", true)
            }.ifEmpty { baseStyles.take(4) } + listOf("AgX Studio Cinema")).distinct(),
            "3D & PBR" to (listOf(
                "Botanical Macro 3D PBR",
                "Diorama 3D Studio",
                "3D Product Showcase PBR",
                "3D Toon Story"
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
            runCatching {
                activity.contentResolver.openInputStream(uri)?.bufferedReader(Charsets.UTF_8)?.use { it.readText() }
                    ?: throw IllegalStateException("File naskah tidak dapat dibaca.")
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
                        "Buat video 3D, 2.5D, atau motion grafis dari cerita tanpa kode.",
                        fontSize = 11.5.sp,
                        color = p.textSecondary,
                        fontFamily = StudioSansFamily
                    )
                }
                Column(horizontalAlignment = Alignment.End, verticalArrangement = Arrangement.spacedBy(4.dp)) {
                    app.codetovideo.studio.ui.theme.StudioStatusBadge(
                        label = if (isByokConnected) "$providerShort Siap" else "Belum Terhubung",
                        tone = if (isByokConnected) {
                            app.codetovideo.studio.ui.theme.StudioStatusTone.READY
                        } else {
                            app.codetovideo.studio.ui.theme.StudioStatusTone.WARNING
                        },
                        icon = if (isByokConnected) CraftIcon.SHIELD_OK else CraftIcon.WARNING,
                        modifier = Modifier
                            .clickable(onClick = onOpenSettings)
                            .testTag("kreator_byok_status_badge")
                    )
                }
            }

            Box(
                modifier = Modifier
                    .fillMaxWidth()
                    .heightIn(min = 108.dp, max = 196.dp)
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

            Row(
                modifier = Modifier.fillMaxWidth().horizontalScroll(rememberScrollState()),
                horizontalArrangement = Arrangement.spacedBy(6.dp)
            ) {
                CraftChip("Impor .txt/.md", false, p, icon = CraftIcon.UPLOAD) {
                    importScript.launch(arrayOf("text/plain", "text/markdown", "text/*"))
                }
                CraftChip("Atur AI", !isByokConnected, p, icon = CraftIcon.SETTINGS, onClick = onOpenSettings)
                CraftChip("Botanical 3D", false, p) {
                    setStoryPrompt("Buat video Botanical Macro 3D 15 detik dengan pencahayaan studio lembut, bunga mekar perlahan, dan teks edukasi bersih.")
                    setSelectedStyle("Botanical Macro 3D PBR")
                }
                CraftChip("2.5D Sejarah", false, p) {
                    setStoryPrompt("Buat video 2.5D Sejarah Bervolume 20 detik bergaya diorama berlapis dengan kamera dolly perlahan dan narasi singkat.")
                    setSelectedStyle("2.5D Sejarah Bervolume")
                }
                CraftChip("Swiss Editorial", false, p) {
                    setStoryPrompt("Buat video Swiss Editorial 20 detik menjelaskan 3 prinsip desain antarmuka presisi dengan tipografi bersih dan safe-zone otomatis.")
                    setSelectedStyle("Apple Keynote Editorial")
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

            // Categorized Visual Styles (v11.5 + v12.0)
            Text("GAYA VISUAL", fontSize = 10.sp, fontWeight = FontWeight.Bold, fontFamily = StudioSansFamily, color = p.textMuted)
            Row(
                modifier = Modifier.fillMaxWidth().horizontalScroll(rememberScrollState()),
                horizontalArrangement = Arrangement.spacedBy(6.dp)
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
                text = if (isBusy) statusMsg.ifBlank { "Meracik skrip video..." } else "Buat Video & Preview",
                loading = isBusy,
                enabled = !isBusy,
                p = p,
                icon = CraftIcon.WAND,
                onClick = {
                    if (storyPrompt.isBlank()) {
                        isError = true
                        statusMsg = "Tulis cerita atau ide video terlebih dahulu."
                        return@CraftPrimaryButton
                    }
                    if (!isByokConnected) {
                        isError = true
                        statusMsg = "API Key $providerShort belum diatur. Ketuk 'Atur AI' untuk menghubungkan."
                        onOpenSettings()
                        return@CraftPrimaryButton
                    }
                    scope.launch {
                        isBusy = true
                        isError = false
                        statusMsg = "Menghubungi AI Director ${AppVersion.DISPLAY}..."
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
                            onApplyGenerated(updated)
                        }.onFailure { err ->
                            isBusy = false
                            isError = true
                            statusMsg = err.message ?: "Gagal membuat video."
                        }
                    }
                }
            )

            if (statusMsg.isNotBlank()) {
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

        // Card 2: Quick Creative Actions & Quick Edit Card 1 ("Ubah Teks Proyek")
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
                    "Proyek ini belum memiliki teks cepat yang dapat diedit langsung. Gunakan tombol 'Lihat Kode Pro' atau kartu 'Revisi Video dengan AI' di bawah.",
                    fontSize = 11.5.sp,
                    lineHeight = 16.sp,
                    color = p.textMuted,
                    fontFamily = StudioSansFamily
                )
            }
        }

        // Card 3: Quick Edit Card 2 ("Revisi Video dengan AI")
        CraftCard(p = p) {
            Row(
                modifier = Modifier.fillMaxWidth(),
                horizontalArrangement = Arrangement.SpaceBetween,
                verticalAlignment = Alignment.CenterVertically
            ) {
                Column(modifier = Modifier.weight(1f)) {
                    Text("Revisi Video dengan AI", fontSize = 14.sp, fontWeight = FontWeight.Bold, fontFamily = StudioSansFamily, color = p.textPrimary)
                    Text("Ubah gaya, teks, warna, atau pacing tanpa merusak adegan yang sudah pas.", fontSize = 11.sp, color = p.textSecondary)
                }
                if (canUndo) {
                    CraftChip("Undo", false, p, icon = CraftIcon.UNDO, onClick = onUndo)
                }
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
                        Text("Misal: perbesar judul, ubah warna lebih hangat...", fontSize = 12.sp, color = p.textMuted, maxLines = 1)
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
                            if (!isByokConnected) {
                                isError = true
                                statusMsg = "API Key $providerShort belum diatur. Ketuk 'Atur AI' untuk menghubungkan."
                                onOpenSettings()
                                return@clickable
                            }
                            scope.launch {
                                isBusy = true
                                isError = false
                                statusMsg = "Menerapkan revisi AI..."
                                runCatching {
                                    AiVideoDirector.reviseExisting(
                                        context = activity,
                                        currentProject = project,
                                        revisionPrompt = revisionPrompt,
                                        onStatus = { statusMsg = it }
                                    )
                                }.onSuccess { updated ->
                                    isBusy = false
                                    setRevisionPrompt("")
                                    statusMsg = "Revisi diterapkan. Preview diperbarui."
                                    Toast.makeText(activity, "Revisi diterapkan", Toast.LENGTH_SHORT).show()
                                    onApplyGenerated(updated)
                                }.onFailure { err ->
                                    isBusy = false
                                    isError = true
                                    statusMsg = err.message ?: "Gagal merevisi video."
                                }
                            }
                        }
                        .padding(horizontal = 14.dp, vertical = 10.dp)
                ) {
                    Text("Kirim", fontSize = 12.sp, fontWeight = FontWeight.Bold, color = p.onAccent)
                }
            }
        }
    }
}

@Composable
fun AiQuickReviseOverlay(
    activity: MainActivity,
    project: StudioProject,
    isLight: Boolean = false,
    onDismiss: () -> Unit,
    onOpenSettings: () -> Unit,
    onRevised: (StudioProject) -> Unit
) {
    val p = LocalStudioPalette.current
    val scope = rememberCoroutineScope()
    var revText by remember { mutableStateOf("") }
    var busy by remember { mutableStateOf(false) }
    var status by remember { mutableStateOf("") }
    var isErr by remember { mutableStateOf(false) }

    Box(
        modifier = Modifier
            .fillMaxSize()
            .background(Color(0x9906090F))
            .clickable(enabled = !busy, onClick = onDismiss),
        contentAlignment = Alignment.BottomCenter
    ) {
        Column(
            modifier = Modifier
                .fillMaxWidth()
                .padding(horizontal = 14.dp, vertical = 18.dp)
                .clip(RoundedCornerShape(18.dp))
                .background(p.surfaceTier1)
                .border(1.dp, p.hairlineBorder, RoundedCornerShape(18.dp))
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
                    Text("Revisi Langsung AI", fontSize = 15.5.sp, fontWeight = FontWeight.Bold, fontFamily = StudioSansFamily, color = p.textPrimary)
                }
                Row(horizontalArrangement = Arrangement.spacedBy(6.dp)) {
                    CraftChip("AI", false, p, icon = CraftIcon.SETTINGS, onClick = onOpenSettings)
                    Box(
                        modifier = Modifier
                            .size(32.dp)
                            .clip(RoundedCornerShape(8.dp))
                            .background(p.surfaceTier2)
                            .border(1.dp, p.hairlineBorder, RoundedCornerShape(8.dp))
                            .clickable { if (!busy) onDismiss() },
                        contentAlignment = Alignment.Center
                    ) {
                        StudioIcon(CraftIcon.CLOSE, tint = p.textPrimary, size = 14.dp)
                    }
                }
            }

            Text(
                "Jelaskan bagian yang ingin diubah atau diperbaiki. Adegan lain yang sudah pas akan dipertahankan.",
                fontSize = 12.sp,
                color = p.textSecondary
            )

            Box(
                modifier = Modifier
                    .fillMaxWidth()
                    .heightIn(min = 84.dp, max = 160.dp)
                    .clip(RoundedCornerShape(10.dp))
                    .background(p.surfaceTier2)
                    .border(1.dp, p.hairlineBorder, RoundedCornerShape(10.dp))
                    .padding(12.dp)
            ) {
                if (revText.isEmpty()) {
                    Text("Contoh: rapikan posisi teks ke area aman, perhalus transisi, tambah warna hangat...", fontSize = 12.sp, color = p.textMuted)
                }
                BasicTextField(
                    value = revText,
                    onValueChange = { revText = it },
                    textStyle = TextStyle(color = p.textPrimary, fontSize = 12.5.sp, lineHeight = 18.sp),
                    cursorBrush = SolidColor(p.accent),
                    modifier = Modifier.fillMaxWidth()
                )
            }

            CraftPrimaryButton(
                text = if (busy) status.ifBlank { "Menerapkan revisi..." } else "Terapkan Revisi & Muat Ulang Preview",
                loading = busy,
                enabled = !busy,
                p = p,
                icon = CraftIcon.CHECK,
                onClick = {
                    scope.launch {
                        busy = true
                        isErr = false
                        status = "Mengirim instruksi revisi..."
                        runCatching {
                            AiVideoDirector.reviseExisting(
                                context = activity,
                                currentProject = project,
                                revisionPrompt = revText,
                                onStatus = { status = it }
                            )
                        }.onSuccess { updated ->
                            busy = false
                            Toast.makeText(activity, "Revisi selesai. Preview diperbarui.", Toast.LENGTH_SHORT).show()
                            onRevised(updated)
                        }.onFailure { err ->
                            busy = false
                            isErr = true
                            status = err.message ?: "Gagal merevisi."
                        }
                    }
                }
            )

            if (status.isNotBlank()) {
                Text(status, fontSize = 11.5.sp, color = if (isErr) p.errorRed else p.accent)
            }
        }
    }
}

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

    Box(
        modifier = Modifier
            .fillMaxSize()
            .background(Color(0xA606090F))
            .clickable(onClick = onDismiss),
        contentAlignment = Alignment.BottomCenter
    ) {
        Column(
            modifier = Modifier
                .fillMaxWidth()
                .padding(horizontal = 14.dp, vertical = 16.dp)
                .clip(RoundedCornerShape(18.dp))
                .background(p.surfaceTier1)
                .border(1.dp, p.hairlineBorder, RoundedCornerShape(18.dp))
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
                    Text("Pengaturan AI Director (BYOK)", fontSize = 16.sp, fontWeight = FontWeight.Bold, fontFamily = StudioSansFamily, color = p.textPrimary)
                    Text("API Key terenkripsi lokal di Android Keystore (tanpa proxy pihak ketiga)", fontSize = 11.5.sp, color = p.textSecondary)
                }
                Box(
                    modifier = Modifier
                        .size(48.dp)
                        .clip(RoundedCornerShape(8.dp))
                        .background(p.surfaceTier2)
                        .border(1.dp, p.hairlineBorder, RoundedCornerShape(8.dp))
                        .clickable(onClick = onDismiss),
                    contentAlignment = Alignment.Center
                ) {
                    StudioIcon(CraftIcon.CLOSE, tint = p.textPrimary, size = 14.dp)
                }
            }

            Text("PENYEDIA AI (BYOK RESMI)", fontSize = 10.sp, fontWeight = FontWeight.Bold, fontFamily = StudioMonoFamily, color = p.textMuted)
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

                Text("MODEL GEMINI (PILIH ATAU KETIK KUSTOM)", fontSize = 10.sp, fontWeight = FontWeight.Bold, fontFamily = StudioMonoFamily, color = p.textMuted)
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

                Text(
                    "Dapatkan API Key di aistudio.google.com/apikey. Kunci disimpan terenkripsi AES-256-GCM di perangkat lokal Anda.",
                    fontSize = 11.sp,
                    lineHeight = 16.sp,
                    color = p.textSecondary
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

            CraftPrimaryButton(
                text = "Simpan Pengaturan AI",
                loading = false,
                enabled = true,
                p = p,
                icon = CraftIcon.CHECK,
                onClick = {
                    val safeGeminiModel = geminiModel.trim().ifBlank { "gemini-2.5-flash" }
                    val safeOrModel = orModel.trim().ifBlank { "google/gemini-2.5-flash" }
                    AiConfigStore.save(
                        activity,
                        AiConfig(
                            provider = provider,
                            geminiKey = geminiKey.trim(),
                            geminiModel = safeGeminiModel,
                            openRouterKey = orKey.trim(),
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
