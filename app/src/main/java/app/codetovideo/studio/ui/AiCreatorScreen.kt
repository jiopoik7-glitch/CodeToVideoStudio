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
import app.codetovideo.studio.ai.AiMode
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

    var storyPrompt by remember { mutableStateOf("") }
    var revisionPrompt by remember { mutableStateOf("") }
    var selectedAspect by remember { mutableStateOf(project.renderSettings.aspect) }
    var selectedDuration by remember { mutableIntStateOf(project.renderSettings.durationSeconds.coerceIn(1, 180)) }
    var manualDurationInput by remember(selectedDuration) { mutableStateOf(selectedDuration.toString()) }
    var selectedStyle by remember { mutableStateOf(MasterPromptV50.WIZARD_STYLES.first().first) }
    var isBusy by remember { mutableStateOf(false) }
    var statusMsg by remember { mutableStateOf("") }
    var isError by remember { mutableStateOf(false) }

    val parsedMeta = remember(project.sourceBody) { runCatching { ProjectMetadataParser.parse(project.sourceBody) }.getOrNull() }
    val cfg = AiConfigStore.load(activity)
    val modeLabel = if (cfg.mode == AiMode.INSTANT_PROXY) "Proxy Instan" else if (cfg.provider == ByokProvider.GEMINI) "Gemini" else "OpenRouter"

    val importScript = rememberLauncherForActivityResult(OpenDocument()) { uri: Uri? ->
        if (uri != null) {
            runCatching {
                activity.contentResolver.openInputStream(uri)?.bufferedReader(Charsets.UTF_8)?.use { it.readText() }
                    ?: throw IllegalStateException("File naskah tidak dapat dibaca.")
            }.onSuccess { text ->
                storyPrompt = text.take(10_000)
                statusMsg = "Naskah dimuat (${storyPrompt.length} karakter). Ketuk Buat Video untuk memulai."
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
            .padding(start = 16.dp, end = 16.dp, top = 6.dp, bottom = 128.dp),
        verticalArrangement = Arrangement.spacedBy(12.dp)
    ) {
        // Card 1: AI Story Director v7.0
        CraftCard(p = p) {
            Row(
                modifier = Modifier.fillMaxWidth(),
                horizontalArrangement = Arrangement.SpaceBetween,
                verticalAlignment = Alignment.CenterVertically
            ) {
                Column(modifier = Modifier.weight(1f)) {
                    Text("AI Video Director ${AppVersion.DISPLAY}", fontSize = 16.sp, fontWeight = FontWeight.Bold, fontFamily = StudioSansFamily, color = p.textPrimary)
                    Text("Tulis cerita (1s - 180s) tanpa menulis kode.", fontSize = 11.5.sp, color = p.textSecondary, fontFamily = StudioSansFamily)
                }
                CraftActionChip(
                    label = modeLabel,
                    icon = CraftIcon.SETTINGS,
                    filled = false,
                    onClick = onOpenSettings
                )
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
                        "Contoh: Buat video explainer 30 detik gaya Swiss Editorial tentang cara kerja panel surya dengan transisi rm.fx dan narasi singkat...",
                        fontSize = 12.5.sp,
                        lineHeight = 18.sp,
                        color = p.textMuted,
                        fontFamily = StudioSansFamily
                    )
                }
                BasicTextField(
                    value = storyPrompt,
                    onValueChange = { storyPrompt = it },
                    textStyle = TextStyle(color = p.textPrimary, fontSize = 13.sp, lineHeight = 19.sp, fontFamily = StudioSansFamily),
                    cursorBrush = SolidColor(p.accent),
                    modifier = Modifier.fillMaxWidth()
                )
            }

            Row(
                modifier = Modifier.fillMaxWidth().horizontalScroll(rememberScrollState()),
                horizontalArrangement = Arrangement.spacedBy(6.dp)
            ) {
                CraftChip("Impor .txt/.md", false, p, icon = CraftIcon.UPLOAD) {
                    importScript.launch(arrayOf("text/plain", "text/markdown", "text/*"))
                }
                CraftChip("Swiss Editorial", false, p) {
                    storyPrompt = "Buat video Swiss Editorial 20 detik menjelaskan 3 prinsip desain antarmuka presisi dengan tipografi bersih, safe-zone otomatis, dan transisi kineticSplit."
                }
                CraftChip("3D Toon Story", false, p) {
                    storyPrompt = "Buat video 3D Toon 30 detik tentang karakter kucing dan chibi yang menjelaskan cara hemat energi dengan proyeksi HUD komik dan efek foley ceria."
                }
                CraftChip("Botanical Cutaway", false, p) {
                    storyPrompt = "Buat video edukasi cutaway 30 detik tentang pertumbuhan benih di bawah tanah hingga mekar dengan foley alam dan diagram persentase."
                }
                if (storyPrompt.isNotEmpty()) {
                    CraftChip("Bersihkan", false, p, icon = CraftIcon.CLOSE) { storyPrompt = "" }
                }
            }

            // Aspect + Duration
            Text("RASIO ASPEK", fontSize = 10.sp, fontWeight = FontWeight.Bold, fontFamily = StudioSansFamily, color = p.textMuted)
            FlowRow(
                modifier = Modifier.fillMaxWidth(),
                horizontalArrangement = Arrangement.spacedBy(6.dp),
                verticalArrangement = Arrangement.spacedBy(6.dp)
            ) {
                listOf("9:16", "16:9", "1:1", "4:5").forEach { a ->
                    CraftChip(a, selectedAspect == a, p) { selectedAspect = a }
                }
            }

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
                listOf(5, 10, 15, 30, 45, 60, 90, 120, 180).forEach { d ->
                    CraftChip("${d}s", selectedDuration == d, p) {
                        selectedDuration = d
                        manualDurationInput = d.toString()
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
                    Text("Ketik detik (1-180) atau mm:ss (mis. 01:30)", fontSize = 11.5.sp, color = p.textMuted, fontFamily = StudioSansFamily)
                }
                BasicTextField(
                    value = manualDurationInput,
                    onValueChange = { raw ->
                        manualDurationInput = raw.take(8)
                        ProjectMetadataParser.parseFlexibleDurationSeconds(raw)?.let { parsed ->
                            selectedDuration = parsed
                        }
                    },
                    singleLine = true,
                    textStyle = TextStyle(color = p.textPrimary, fontSize = 12.sp, fontFamily = StudioMonoFamily),
                    cursorBrush = SolidColor(p.accent),
                    modifier = Modifier.fillMaxWidth()
                )
            }

            Text("GAYA VISUAL ${AppVersion.DISPLAY}", fontSize = 10.sp, fontWeight = FontWeight.Bold, fontFamily = StudioSansFamily, color = p.textMuted)
            FlowRow(
                modifier = Modifier.fillMaxWidth(),
                horizontalArrangement = Arrangement.spacedBy(6.dp),
                verticalArrangement = Arrangement.spacedBy(6.dp)
            ) {
                MasterPromptV50.WIZARD_STYLES.forEach { (styleName, _) ->
                    CraftChip(styleName, selectedStyle == styleName, p) { selectedStyle = styleName }
                }
            }

            CraftPrimaryButton(
                text = if (isBusy) statusMsg.ifBlank { "Meracik skrip video..." } else "Buat Video & Preview",
                loading = isBusy,
                enabled = !isBusy,
                p = p,
                icon = CraftIcon.WAND,
                onClick = {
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

        // Card 2: Quick Non-Coder Controls (Template, Audio VO/BGM, Active Props, Render shortcut)
        CraftCard(p = p) {
            Text("Kontrol Cepat Proyek Aktif", fontSize = 14.sp, fontWeight = FontWeight.Bold, fontFamily = StudioSansFamily, color = p.textPrimary)
            Text(
                "${project.name} - ${project.renderSettings.aspect} - ${project.renderSettings.durationSeconds}s",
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

            // Quick inline text Props editor for non-coders
            val textProps = parsedMeta?.props?.filter { it.type == app.codetovideo.studio.core.PropType.TEXT }.orEmpty().take(3)
            if (textProps.isNotEmpty()) {
                Text("UBAH TEKS PROYEK", fontSize = 10.sp, fontWeight = FontWeight.Bold, fontFamily = StudioMonoFamily, color = p.textMuted)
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
                                .padding(horizontal = 10.dp, vertical = 8.dp)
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
            }
        }

        // Card 3: Revisi Langsung Video Aktif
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
                        Text("Misal: perbesar judul, ubah latar lebih terang...", fontSize = 12.sp, color = p.textMuted, maxLines = 1)
                    }
                    BasicTextField(
                        value = revisionPrompt,
                        onValueChange = { revisionPrompt = it },
                        singleLine = true,
                        textStyle = TextStyle(color = p.textPrimary, fontSize = 12.5.sp),
                        cursorBrush = SolidColor(p.accent),
                        modifier = Modifier.fillMaxWidth()
                    )
                }
                Box(
                    modifier = Modifier
                        .clip(RoundedCornerShape(10.dp))
                        .background(p.accent)
                        .clickable(enabled = !isBusy) {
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
                                    revisionPrompt = ""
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
    val initial = remember { AiConfigStore.load(activity) }

    var mode by remember { mutableStateOf(initial.mode) }
    var proxyUrl by remember { mutableStateOf(initial.proxyUrl) }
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
                    Text("Pengaturan AI Director", fontSize = 16.sp, fontWeight = FontWeight.Bold, fontFamily = StudioSansFamily, color = p.textPrimary)
                    Text("Pilih koneksi proxy atau API key sendiri (disimpan lokal)", fontSize = 11.5.sp, color = p.textSecondary)
                }
                Box(
                    modifier = Modifier
                        .size(32.dp)
                        .clip(RoundedCornerShape(8.dp))
                        .background(p.surfaceTier2)
                        .border(1.dp, p.hairlineBorder, RoundedCornerShape(8.dp))
                        .clickable(onClick = onDismiss),
                    contentAlignment = Alignment.Center
                ) {
                    StudioIcon(CraftIcon.CLOSE, tint = p.textPrimary, size = 14.dp)
                }
            }

            Row(modifier = Modifier.fillMaxWidth(), horizontalArrangement = Arrangement.spacedBy(8.dp)) {
                val pActive = mode == AiMode.INSTANT_PROXY
                Column(
                    modifier = Modifier
                        .weight(1f)
                        .clip(RoundedCornerShape(12.dp))
                        .background(if (pActive) p.accentSoft else p.surfaceTier2)
                        .border(1.dp, if (pActive) p.accent else p.hairlineBorder, RoundedCornerShape(12.dp))
                        .clickable { mode = AiMode.INSTANT_PROXY }
                        .padding(11.dp),
                    verticalArrangement = Arrangement.spacedBy(4.dp)
                ) {
                    Text("Mode Instan", fontSize = 12.5.sp, fontWeight = FontWeight.Bold, color = if (pActive) p.accent else p.textPrimary)
                    Text("Pakai server proxy Worker tanpa API key di perangkat.", fontSize = 11.sp, lineHeight = 15.sp, color = p.textSecondary)
                }

                val bActive = mode == AiMode.BYOK
                Column(
                    modifier = Modifier
                        .weight(1f)
                        .clip(RoundedCornerShape(12.dp))
                        .background(if (bActive) p.accentSoft else p.surfaceTier2)
                        .border(1.dp, if (bActive) p.accent else p.hairlineBorder, RoundedCornerShape(12.dp))
                        .clickable { mode = AiMode.BYOK }
                        .padding(11.dp),
                    verticalArrangement = Arrangement.spacedBy(4.dp)
                ) {
                    Text("Kunci Sendiri (BYOK)", fontSize = 12.5.sp, fontWeight = FontWeight.Bold, color = if (bActive) p.accent else p.textPrimary)
                    Text("API Key Google Gemini atau OpenRouter secara langsung.", fontSize = 11.sp, lineHeight = 15.sp, color = p.textSecondary)
                }
            }

            if (mode == AiMode.INSTANT_PROXY) {
                Text("ALAMAT SERVER PROXY", fontSize = 10.sp, fontWeight = FontWeight.Bold, fontFamily = StudioMonoFamily, color = p.textMuted)
                AiInputField(
                    value = proxyUrl,
                    onValueChange = { proxyUrl = it },
                    placeholder = "https://ctv-ai-proxy.namamu.workers.dev/generate",
                    p = p
                )
                Text(
                    "Belum punya server proxy? Pilih 'Kunci Sendiri (BYOK)' untuk langsung menggunakan Google Gemini API Key.",
                    fontSize = 11.5.sp,
                    lineHeight = 16.sp,
                    color = p.textSecondary
                )
            } else {
                Text("PENYEDIA AI", fontSize = 10.sp, fontWeight = FontWeight.Bold, fontFamily = StudioMonoFamily, color = p.textMuted)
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
                        "Dapatkan API Key di aistudio.google.com/apikey. Kunci hanya disimpan di perangkat lokal Anda.",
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
                            mode = mode,
                            proxyUrl = proxyUrl.trim(),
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
