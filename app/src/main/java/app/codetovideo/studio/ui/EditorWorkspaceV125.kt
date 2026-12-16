package app.codetovideo.studio.ui

import android.widget.Toast
import androidx.compose.foundation.background
import androidx.compose.foundation.border
import androidx.compose.foundation.clickable
import androidx.compose.foundation.horizontalScroll
import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Box
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.ExperimentalLayoutApi
import androidx.compose.foundation.layout.FlowRow
import androidx.compose.foundation.layout.PaddingValues
import androidx.compose.foundation.layout.Row
import androidx.compose.foundation.layout.fillMaxSize
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.heightIn
import androidx.compose.foundation.layout.imePadding
import androidx.compose.foundation.layout.navigationBarsPadding
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.rememberScrollState
import androidx.compose.foundation.shape.RoundedCornerShape
import androidx.compose.foundation.text.BasicTextField
import androidx.compose.foundation.verticalScroll
import androidx.compose.material3.Text
import androidx.compose.material3.minimumInteractiveComponentSize
import androidx.compose.runtime.Composable
import androidx.compose.runtime.LaunchedEffect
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
import androidx.compose.ui.platform.LocalClipboardManager
import androidx.compose.ui.platform.testTag
import androidx.compose.ui.text.AnnotatedString
import androidx.compose.ui.text.TextStyle
import androidx.compose.ui.text.font.FontWeight
import androidx.compose.ui.text.style.TextOverflow
import androidx.compose.ui.unit.dp
import androidx.compose.ui.unit.sp
import app.codetovideo.studio.MainActivity
import app.codetovideo.studio.core.DEFAULT_SOURCE
import app.codetovideo.studio.core.ModularProjectManifestV12
import app.codetovideo.studio.core.PatchApplierV12
import app.codetovideo.studio.core.PatchFormatV12
import app.codetovideo.studio.core.PatchInputV12
import app.codetovideo.studio.core.PatchPreviewResultV12
import app.codetovideo.studio.core.ProjectMetadataParser
import app.codetovideo.studio.core.ProjectRevisionUndoEngine
import app.codetovideo.studio.core.RUNTIME_MODES
import app.codetovideo.studio.core.ScriptHealthValidator
import app.codetovideo.studio.core.StudioProject
import app.codetovideo.studio.render.RuntimeErrorInfo
import app.codetovideo.studio.ui.theme.AetherGlassActionPill
import app.codetovideo.studio.ui.theme.AetherGlassCard
import app.codetovideo.studio.ui.theme.LocalLiquidGlassTokens
import app.codetovideo.studio.ui.theme.LocalStudioPalette
import app.codetovideo.studio.ui.theme.StudioGlassCard
import app.codetovideo.studio.ui.theme.liquidGlassModal
import app.codetovideo.studio.ui.theme.StudioMonoFamily
import app.codetovideo.studio.ui.theme.StudioSansFamily
import app.codetovideo.studio.ui.theme.StudioStatusBadge
import app.codetovideo.studio.ui.theme.StudioStatusTone
import kotlinx.coroutines.Dispatchers
import kotlinx.coroutines.launch
import kotlinx.coroutines.withContext
import org.json.JSONArray
import org.json.JSONObject
import java.io.File

private const val PRO_SOURCE_TAB = "SOURCE.JS"

/**
 * CodeToVideo Studio v12.5.0 — Restored Editor Pro Workspace
 *
 * Combines the familiar v11.5 Pro code workflow with Aether v12.0 modular project files
 * (`project.json`, `lookdev.js`, `scenes/<id>.js`), validated `Apply & Preview`, dedicated
 * `AI Patch` modal with diff preview & rollback, and Media / Asset Vault access.
 */
@OptIn(ExperimentalLayoutApi::class)
@Composable
fun EditorProWorkspaceV125(
    activity: MainActivity,
    project: StudioProject,
    modularProjectDir: File,
    modularManifest: ModularProjectManifestV12?,
    undoEngine: ProjectRevisionUndoEngine,
    runtimeError: RuntimeErrorInfo?,
    isAiAutoFixing: Boolean = false,
    aiAutoFixStatus: String = "",
    openAiPatchTick: Int = 0,
    canUndoProject: Boolean,
    canRedoProject: Boolean,
    onUndoProject: () -> Unit,
    onRedoProject: () -> Unit,
    onSourceChange: (String) -> Unit,
    onPasteScript: (String) -> Unit,
    onApplyAndPreview: (String) -> Boolean,
    onModularFilesMutated: () -> Unit,
    onRuntimeModeChange: (String) -> Unit,
    onOpenTemplates: () -> Unit,
    onOpenWizard: () -> Unit,
    onOpenMediaVault: () -> Unit,
    onImportProject: () -> Unit,
    onExportProject: () -> Unit,
    onOpenPropsAndAudio: () -> Unit,
    onOpenSfxStudio: () -> Unit,
    onOpenAiAssistant: () -> Unit = {},
    onAutoFix: () -> Unit,
    modifier: Modifier = Modifier
) {
    val p = LocalStudioPalette.current
    val glass = LocalLiquidGlassTokens.current
    val scope = rememberCoroutineScope()
    val clipboard = LocalClipboardManager.current

    // Discover real files only — never fabricate modular files that do not exist
    val availableFiles = remember(modularProjectDir, modularManifest, project.projectId) {
        buildList {
            add(PRO_SOURCE_TAB)
            if (File(modularProjectDir, "project.json").isFile) add("project.json")
            if (File(modularProjectDir, "lookdev.js").isFile) add("lookdev.js")
            val scenePaths = modularManifest?.scenes?.map { it.source }
                ?: File(modularProjectDir, "scenes").listFiles()
                    ?.filter { it.isFile && it.name.endsWith(".js") }
                    ?.sortedBy { it.name }
                    ?.map { "scenes/${it.name}" }
                ?: emptyList()
            scenePaths.forEach { rel ->
                if (File(modularProjectDir, rel).isFile && rel !in this) add(rel)
            }
        }
    }

    var activeFile by remember(project.projectId) { mutableStateOf(PRO_SOURCE_TAB) }
    var fileReloadTick by remember { mutableIntStateOf(0) }
    var modularFileText by remember { mutableStateOf("") }
    var modularFileSha by remember { mutableStateOf("") }
    var modularDirty by remember { mutableStateOf(false) }
    var validationError by remember { mutableStateOf<String?>(null) }
    var showAiPatchModal by remember { mutableStateOf(false) }
    var showResetConfirm by remember { mutableStateOf(false) }
    var showRuntimePicker by remember { mutableStateOf(false) }

    LaunchedEffect(openAiPatchTick) {
        if (openAiPatchTick > 0) showAiPatchModal = true
    }

    LaunchedEffect(activeFile, fileReloadTick, modularProjectDir) {
        if (activeFile != PRO_SOURCE_TAB) {
            val loaded = withContext(Dispatchers.IO) {
                val f = File(modularProjectDir, activeFile)
                if (f.isFile) {
                    val bytes = f.readBytes()
                    String(bytes, Charsets.UTF_8) to PatchApplierV12.sha256Hex(bytes)
                } else "" to PatchApplierV12.sha256Hex(ByteArray(0))
            }
            modularFileText = loaded.first
            modularFileSha = loaded.second
            modularDirty = false
        }
    }

    val displayedCode = if (activeFile == PRO_SOURCE_TAB) project.sourceBody else modularFileText
    val lineCount = remember(displayedCode) { displayedCode.count { it == '\n' } + 1 }
    val healthReport = remember(project.sourceBody, project.renderSettings.runtimeMode) {
        runCatching { ScriptHealthValidator.validate(project.sourceBody, project.renderSettings.runtimeMode) }.getOrNull()
    }
    val hasHealthWarnings = (healthReport?.issues?.isNotEmpty() == true)

    fun validateAndApplyCurrentFile() {
        validationError = null
        if (activeFile == PRO_SOURCE_TAB) {
            val trimmed = project.sourceBody.trim()
            if (trimmed.isEmpty()) {
                validationError = "Kode masih kosong. Tempel atau tulis skrip sebelum Apply & Preview."
                return
            }
            val metaCheck = runCatching { ProjectMetadataParser.parse(project.sourceBody) }
            if (metaCheck.isFailure) {
                validationError = "Metadata skrip tidak valid: ${metaCheck.exceptionOrNull()?.message ?: "periksa blok studio-meta"}."
                return
            }
            val ok = onApplyAndPreview(project.sourceBody)
            if (!ok) {
                validationError = "Validasi gagal. Periksa kesalahan kode sebelum membuka Render."
            }
        } else {
            // Validate JSON files before writing
            if (activeFile.endsWith(".json")) {
                val jsonCheck = runCatching { JSONObject(modularFileText) }
                if (jsonCheck.isFailure) {
                    validationError = "JSON tidak valid di $activeFile: ${jsonCheck.exceptionOrNull()?.message}"
                    return
                }
            }
            scope.launch {
                val preview = withContext(Dispatchers.IO) {
                    PatchApplierV12.previewPatch(
                        projectDir = modularProjectDir,
                        projectId = project.projectId,
                        input = PatchInputV12.TargetedSceneUpdate(
                            targetPath = activeFile,
                            replacementContent = modularFileText,
                            expectedBaseSha256 = modularFileSha
                        )
                    )
                }
                if (!preview.ok) {
                    validationError = preview.errors.firstOrNull() ?: "Validasi file $activeFile gagal."
                    return@launch
                }
                val applied = withContext(Dispatchers.IO) {
                    PatchApplierV12.applyPreview(
                        projectDir = modularProjectDir,
                        preview = preview,
                        userExplicitlyApproved = true,
                        undoEngine = undoEngine,
                        label = "Edit $activeFile"
                    )
                }
                if (applied.ok) {
                    modularDirty = false
                    modularFileSha = preview.proposedSha256
                    onModularFilesMutated()
                    onApplyAndPreview(project.sourceBody)
                } else {
                    validationError = applied.errorMessage ?: "Gagal menyimpan $activeFile."
                }
            }
        }
    }

    Box(modifier = modifier.fillMaxSize()) {
        Column(
            modifier = Modifier
                .fillMaxSize()
                .navigationBarsPadding()
                .imePadding()
                .verticalScroll(rememberScrollState())
                .padding(start = 16.dp, end = 16.dp, top = 6.dp, bottom = 132.dp)
                .testTag("editor_pro_screen"),
            verticalArrangement = Arrangement.spacedBy(12.dp)
        ) {
            // 1. Primary Action Bar + File Switcher
            StudioGlassCard(
                title = project.name,
                subtitle = "Pro Editor • $lineCount baris • ${project.renderSettings.aspect} • ${project.renderSettings.durationSeconds}s",
                trailing = {
                    Row(horizontalArrangement = Arrangement.spacedBy(6.dp)) {
                        if (canUndoProject) {
                            AetherGlassActionPill(
                                label = "Undo",
                                icon = CraftIcon.UNDO,
                                onClick = onUndoProject,
                                modifier = Modifier.testTag("pro_undo_btn")
                            )
                        }
                        if (canRedoProject) {
                            AetherGlassActionPill(
                                label = "Redo",
                                icon = CraftIcon.REDO,
                                onClick = onRedoProject,
                                modifier = Modifier.testTag("pro_redo_btn")
                            )
                        }
                    }
                }
            ) {
                // Real available file switcher
                Row(
                    modifier = Modifier
                        .fillMaxWidth()
                        .horizontalScroll(rememberScrollState()),
                    horizontalArrangement = Arrangement.spacedBy(6.dp)
                ) {
                    availableFiles.forEach { filePath ->
                        val active = filePath == activeFile
                        val shortName = filePath.substringAfterLast('/')
                        Text(
                            text = if (active && modularDirty && filePath != PRO_SOURCE_TAB) "$shortName •" else shortName,
                            color = if (active) glass.onAccent else p.textSecondary,
                            fontFamily = StudioMonoFamily,
                            fontWeight = if (active) FontWeight.Bold else FontWeight.Medium,
                            fontSize = 11.sp,
                            modifier = Modifier
                                .clip(RoundedCornerShape(10.dp))
                                .background(if (active) glass.accent else p.surfaceTier2)
                                .border(
                                    1.dp,
                                    if (active) glass.accent else p.hairlineBorder,
                                    RoundedCornerShape(10.dp)
                                )
                                .clickable {
                                    activeFile = filePath
                                    validationError = null
                                }
                                .padding(horizontal = 11.dp, vertical = 7.dp)
                                .testTag("pro_file_tab_$shortName")
                        )
                    }
                }

                // Primary CTA row: Apply & Preview (prominent) + Asisten AI
                Row(
                    modifier = Modifier.fillMaxWidth(),
                    horizontalArrangement = Arrangement.spacedBy(8.dp)
                ) {
                    AetherGlassActionPill(
                        label = "Apply & Preview",
                        icon = CraftIcon.PLAY,
                        active = true,
                        onClick = { validateAndApplyCurrentFile() },
                        modifier = Modifier
                            .weight(1.15f)
                            .testTag("pro_apply_preview_btn")
                    )
                    AetherGlassActionPill(
                        label = "Asisten AI",
                        icon = CraftIcon.WAND,
                        active = false,
                        onClick = onOpenAiAssistant,
                        modifier = Modifier
                            .weight(1f)
                            .testTag("pro_ai_assistant_btn")
                    )
                }

                // Secondary Pro tools strip
                Row(
                    modifier = Modifier
                        .fillMaxWidth()
                        .horizontalScroll(rememberScrollState()),
                    horizontalArrangement = Arrangement.spacedBy(6.dp)
                ) {
                    AetherGlassActionPill("AI Patch", CraftIcon.CODE, onClick = { showAiPatchModal = true }, testTagName = "pro_ai_patch_btn")
                    AetherGlassActionPill("Templates", CraftIcon.LAYERS, onClick = onOpenTemplates, testTagName = "pro_templates_btn")
                    AetherGlassActionPill("Wizard", CraftIcon.WAND, onClick = onOpenWizard, testTagName = "pro_wizard_btn")
                    AetherGlassActionPill("Media / Vault", CraftIcon.IMAGE, onClick = onOpenMediaVault, testTagName = "pro_media_vault_btn")
                    AetherGlassActionPill(
                        label = "Tempel",
                        icon = CraftIcon.PASTE,
                        onClick = {
                            val clip = clipboard.getText()?.text.orEmpty()
                            if (clip.isBlank()) {
                                Toast.makeText(activity, "Clipboard kosong", Toast.LENGTH_SHORT).show()
                            } else if (activeFile == PRO_SOURCE_TAB) {
                                onPasteScript(clip)
                            } else {
                                modularFileText = clip
                                modularDirty = true
                                Toast.makeText(activity, "Teks ditempel ke $activeFile", Toast.LENGTH_SHORT).show()
                            }
                        },
                        testTagName = "pro_paste_btn"
                    )
                    AetherGlassActionPill(
                        label = "Salin",
                        icon = CraftIcon.COPY,
                        onClick = {
                            clipboard.setText(AnnotatedString(displayedCode))
                            Toast.makeText(activity, "$activeFile disalin", Toast.LENGTH_SHORT).show()
                        },
                        testTagName = "pro_copy_btn"
                    )
                    AetherGlassActionPill(
                        label = "Reset",
                        icon = CraftIcon.REFRESH,
                        onClick = { showResetConfirm = true },
                        testTagName = "pro_reset_btn"
                    )
                    AetherGlassActionPill("Import", CraftIcon.UPLOAD, onClick = onImportProject, testTagName = "pro_import_btn")
                    AetherGlassActionPill("Export", CraftIcon.DOWNLOAD, onClick = onExportProject, testTagName = "pro_export_btn")
                    AetherGlassActionPill(
                        label = "Mode: ${project.renderSettings.runtimeMode}",
                        icon = CraftIcon.SLIDERS,
                        active = showRuntimePicker,
                        onClick = { showRuntimePicker = !showRuntimePicker }
                    )
                }

                if (showRuntimePicker) {
                    FlowRow(
                        modifier = Modifier.fillMaxWidth(),
                        horizontalArrangement = Arrangement.spacedBy(6.dp),
                        verticalArrangement = Arrangement.spacedBy(6.dp)
                    ) {
                        RUNTIME_MODES.forEach { mode ->
                            val selected = project.renderSettings.runtimeMode == mode
                            Text(
                                text = mode,
                                color = if (selected) glass.onAccent else p.textSecondary,
                                fontFamily = StudioMonoFamily,
                                fontWeight = if (selected) FontWeight.Bold else FontWeight.Medium,
                                fontSize = 10.5.sp,
                                modifier = Modifier
                                    .clip(RoundedCornerShape(8.dp))
                                    .background(if (selected) glass.accent else p.surfaceTier2)
                                    .clickable {
                                        onRuntimeModeChange(mode)
                                        showRuntimePicker = false
                                    }
                                    .padding(horizontal = 9.dp, vertical = 6.dp)
                            )
                        }
                    }
                }
            }

            // 2. Slim Red Liquid Glass Error Banner with 1-Tap Auto-Fix AI
            if (validationError != null || runtimeError != null || isAiAutoFixing) {
                StudioGlassCard(
                    accentTint = glass.error,
                    elevated = true
                ) {
                    Row(
                        modifier = Modifier
                            .fillMaxWidth()
                            .testTag("pro_error_autofix_banner"),
                        horizontalArrangement = Arrangement.SpaceBetween,
                        verticalAlignment = Alignment.CenterVertically
                    ) {
                        Column(modifier = Modifier.weight(1f).padding(end = 8.dp), verticalArrangement = Arrangement.spacedBy(3.dp)) {
                            Text(
                                text = if (isAiAutoFixing) "Memperbaiki Otomatis (AI)..." else "Error Skrip / Runtime",
                                color = glass.error,
                                fontFamily = StudioSansFamily,
                                fontWeight = FontWeight.Bold,
                                fontSize = 12.5.sp
                            )
                            Text(
                                text = if (isAiAutoFixing) {
                                    aiAutoFixStatus.ifBlank { "Menganalisis baris error & kontrak API..." }
                                } else {
                                    val lnPart = runtimeError?.lineNumber?.let { "Baris $it: " }.orEmpty()
                                    validationError ?: "$lnPart${runtimeError?.rawMessage.orEmpty()}"
                                },
                                color = p.textPrimary,
                                fontFamily = StudioMonoFamily,
                                fontSize = 10.5.sp,
                                lineHeight = 15.sp,
                                maxLines = 3,
                                overflow = TextOverflow.Ellipsis
                            )
                        }
                        AetherGlassActionPill(
                            label = if (isAiAutoFixing) "Memproses..." else "Auto-Fix AI",
                            icon = CraftIcon.WAND,
                            active = true,
                            enabled = !isAiAutoFixing,
                            accentTint = glass.error,
                            onClick = onAutoFix,
                            testTagName = "pro_autofix_ai_btn"
                        )
                    }
                }
            } else if (hasHealthWarnings && healthReport != null) {
                StudioGlassCard(accentTint = glass.warning) {
                    Row(
                        modifier = Modifier.fillMaxWidth(),
                        horizontalArrangement = Arrangement.SpaceBetween,
                        verticalAlignment = Alignment.CenterVertically
                    ) {
                        Column(modifier = Modifier.weight(1f).padding(end = 8.dp)) {
                            Text(
                                text = "Catatan Pemeriksaan Kode (${healthReport.issues.size})",
                                color = glass.warning,
                                fontFamily = StudioSansFamily,
                                fontWeight = FontWeight.SemiBold,
                                fontSize = 12.sp
                            )
                            Text(
                                text = healthReport.issues.first().message,
                                color = p.textSecondary,
                                fontFamily = StudioSansFamily,
                                fontSize = 11.sp,
                                maxLines = 2,
                                overflow = TextOverflow.Ellipsis
                            )
                        }
                        AetherGlassActionPill(
                            label = "Auto-Fix AI",
                            icon = CraftIcon.WAND,
                            onClick = onAutoFix,
                            testTagName = "pro_health_autofix_ai_btn"
                        )
                    }
                }
            }

            // 3. Code Editor Well
            StudioGlassCard(
                title = activeFile,
                subtitle = if (activeFile == PRO_SOURCE_TAB) "Skrip utama video" else "File proyek modular",
                trailing = {
                    StudioStatusBadge(
                        label = "$lineCount baris",
                        tone = StudioStatusTone.NEUTRAL
                    )
                }
            ) {
                Box(
                    modifier = Modifier
                        .fillMaxWidth()
                        .heightIn(min = 260.dp, max = 480.dp)
                        .clip(RoundedCornerShape(14.dp))
                        .background(p.codeBg)
                        .border(1.dp, p.hairlineBorder, RoundedCornerShape(14.dp))
                        .padding(12.dp)
                ) {
                    BasicTextField(
                        value = displayedCode,
                        onValueChange = { next ->
                            validationError = null
                            if (activeFile == PRO_SOURCE_TAB) {
                                onSourceChange(next)
                            } else {
                                modularFileText = next
                                modularDirty = true
                            }
                        },
                        textStyle = TextStyle(
                            color = p.codeInk,
                            fontFamily = StudioMonoFamily,
                            fontSize = 11.5.sp,
                            lineHeight = 17.sp
                        ),
                        cursorBrush = SolidColor(glass.accent),
                        modifier = Modifier
                            .fillMaxWidth()
                            .testTag("pro_code_editor_field")
                    )
                }
            }

            // 4. Bottom Utility Bar: Audio & Properti Skrip + SFX Studio
            Row(
                modifier = Modifier.fillMaxWidth(),
                horizontalArrangement = Arrangement.spacedBy(8.dp)
            ) {
                AetherGlassActionPill(
                    label = "Audio & Properti Skrip",
                    icon = CraftIcon.SLIDERS,
                    onClick = onOpenPropsAndAudio,
                    modifier = Modifier
                        .weight(1f)
                        .testTag("pro_props_audio_btn")
                )
                AetherGlassActionPill(
                    label = "SFX Studio",
                    icon = CraftIcon.AUDIO_WAVE,
                    onClick = onOpenSfxStudio,
                    modifier = Modifier
                        .weight(1f)
                        .testTag("pro_sfx_studio_btn")
                )
            }
        }

        // Dedicated AI Patch Modal (in-window overlay, non-blocking to WebView)
        if (showAiPatchModal) {
            AiPatchModalV125(
                activity = activity,
                project = project,
                modularProjectDir = modularProjectDir,
                availableModularFiles = availableFiles.filter { it != PRO_SOURCE_TAB },
                undoEngine = undoEngine,
                onApplySourcePatch = { newCode ->
                    onPasteScript(newCode)
                    showAiPatchModal = false
                },
                onModularApplied = {
                    fileReloadTick++
                    onModularFilesMutated()
                    showAiPatchModal = false
                },
                onDismiss = { showAiPatchModal = false }
            )
        }

        if (showResetConfirm) {
            app.codetovideo.studio.ui.theme.StudioConfirmDialog(
                title = "Reset Skrip ke Bawaan?",
                message = "Kode editor saat ini akan diganti dengan skrip contoh bawaan. Anda tetap bisa mengembalikannya melalui tombol Undo.",
                confirmLabel = "Reset",
                dismissLabel = "Batal",
                isDestructive = true,
                onConfirm = {
                    showResetConfirm = false
                    activeFile = PRO_SOURCE_TAB
                    onSourceChange(DEFAULT_SOURCE)
                    Toast.makeText(activity, "Skrip direset ke bawaan", Toast.LENGTH_SHORT).show()
                },
                onDismiss = { showResetConfirm = false }
            )
        }
    }
}

/**
 * Dedicated AI Patch Modal (Section 7.2):
 * Paste area, Format selector, Preview Changes (0 writes), Diff Preview, Apply Patch, Cancel, and Undo rollback.
 */
@Composable
fun AiPatchModalV125(
    activity: MainActivity,
    project: StudioProject,
    modularProjectDir: File,
    availableModularFiles: List<String>,
    undoEngine: ProjectRevisionUndoEngine,
    onApplySourcePatch: (String) -> Unit,
    onModularApplied: () -> Unit,
    onDismiss: () -> Unit
) {
    val p = LocalStudioPalette.current
    val glass = LocalLiquidGlassTokens.current
    val scope = rememberCoroutineScope()
    val clipboard = LocalClipboardManager.current

    val targets = remember(availableModularFiles) {
        (listOf(PRO_SOURCE_TAB) + availableModularFiles).distinct()
    }
    var selectedTarget by remember { mutableStateOf(targets.first()) }
    var patchFormat by remember { mutableStateOf(PatchFormatV12.UNIFIED_DIFF) }
    var patchInputText by remember { mutableStateOf("") }
    var previewResult by remember { mutableStateOf<PatchPreviewResultV12?>(null) }
    var sourcePreviewCandidate by remember { mutableStateOf<String?>(null) }
    var statusMessage by remember { mutableStateOf<String?>(null) }
    var isError by remember { mutableStateOf(false) }

    Box(
        modifier = Modifier
            .fillMaxSize()
            .background(p.modalScrim)
            .clickable(onClick = onDismiss)
            .navigationBarsPadding()
            .imePadding()
            .padding(horizontal = 14.dp, vertical = 22.dp)
            .testTag("ai_patch_modal"),
        contentAlignment = Alignment.Center
    ) {
        Box(
            modifier = Modifier
                .fillMaxWidth()
                .liquidGlassModal(cornerRadius = 22.dp)
                .clickable(enabled = false) {}
                .padding(16.dp)
        ) {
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
                    Column(modifier = Modifier.weight(1f)) {
                        Text(
                            text = "AI Patch & Diff",
                            color = p.textPrimary,
                            fontFamily = StudioSansFamily,
                            fontWeight = FontWeight.Bold,
                            fontSize = 15.5.sp
                        )
                        Text(
                            text = "Tinjau perubahan kode sebelum diterapkan ke proyek.",
                            color = p.textSecondary,
                            fontFamily = StudioSansFamily,
                            fontSize = 11.5.sp
                        )
                    }
                    if (undoEngine.canUndo) {
                        AetherGlassActionPill(
                            label = "Urungkan",
                            icon = CraftIcon.UNDO,
                            onClick = {
                                scope.launch {
                                    val res = withContext(Dispatchers.IO) { undoEngine.undo(modularProjectDir) }
                                    if (res.ok) {
                                        Toast.makeText(activity, "Patch terakhir dibatalkan", Toast.LENGTH_SHORT).show()
                                        onModularApplied()
                                    } else {
                                        isError = true
                                        statusMessage = res.errorMessage ?: "Gagal membatalkan patch."
                                    }
                                }
                            }
                        )
                    }
                }

                // Target file selector
                Row(
                    modifier = Modifier
                        .fillMaxWidth()
                        .horizontalScroll(rememberScrollState()),
                    horizontalArrangement = Arrangement.spacedBy(6.dp)
                ) {
                    targets.forEach { target ->
                        val active = target == selectedTarget
                        Text(
                            text = target.substringAfterLast('/'),
                            color = if (active) glass.onAccent else p.textSecondary,
                            fontFamily = StudioMonoFamily,
                            fontWeight = FontWeight.SemiBold,
                            fontSize = 10.5.sp,
                            modifier = Modifier
                                .clip(RoundedCornerShape(9.dp))
                                .background(if (active) glass.accent else p.surfaceTier2)
                                .clickable {
                                    selectedTarget = target
                                    previewResult = null
                                    sourcePreviewCandidate = null
                                }
                                .padding(horizontal = 9.dp, vertical = 6.dp)
                        )
                    }
                }

                // Format selector
                Row(
                    modifier = Modifier
                        .fillMaxWidth()
                        .horizontalScroll(rememberScrollState()),
                    horizontalArrangement = Arrangement.spacedBy(6.dp)
                ) {
                    listOf(
                        PatchFormatV12.UNIFIED_DIFF to "Unified Diff",
                        PatchFormatV12.TARGETED_SCENE_UPDATE to "Ganti File Penuh",
                        PatchFormatV12.JSON_PATCH to "JSON Patch"
                    ).forEach { (fmt, label) ->
                        val active = patchFormat == fmt
                        Text(
                            text = label,
                            color = if (active) glass.accent else p.textSecondary,
                            fontFamily = StudioSansFamily,
                            fontWeight = if (active) FontWeight.Bold else FontWeight.Medium,
                            fontSize = 11.sp,
                            modifier = Modifier
                                .clip(RoundedCornerShape(9.dp))
                                .background(if (active) glass.accent.copy(alpha = 0.16f) else p.surfaceTier2)
                                .border(1.dp, if (active) glass.accent else p.hairlineBorder, RoundedCornerShape(9.dp))
                                .clickable {
                                    patchFormat = fmt
                                    previewResult = null
                                    sourcePreviewCandidate = null
                                }
                                .padding(horizontal = 10.dp, vertical = 6.dp)
                        )
                    }
                }

                // Paste area
                Box(
                    modifier = Modifier
                        .fillMaxWidth()
                        .heightIn(min = 110.dp, max = 190.dp)
                        .clip(RoundedCornerShape(12.dp))
                        .background(p.codeBg)
                        .border(1.dp, p.hairlineBorder, RoundedCornerShape(12.dp))
                        .padding(10.dp)
                ) {
                    if (patchInputText.isEmpty()) {
                        Text(
                            text = "Tempel diff atau kode pembaruan dari AI di sini...",
                            color = p.textMuted,
                            fontFamily = StudioMonoFamily,
                            fontSize = 11.sp
                        )
                    }
                    BasicTextField(
                        value = patchInputText,
                        onValueChange = {
                            patchInputText = it
                            previewResult = null
                            sourcePreviewCandidate = null
                        },
                        textStyle = TextStyle(color = p.codeInk, fontFamily = StudioMonoFamily, fontSize = 11.sp),
                        cursorBrush = SolidColor(glass.accent),
                        modifier = Modifier
                            .fillMaxWidth()
                            .testTag("ai_patch_input")
                    )
                }

                // Paste + Preview Changes buttons
                Row(horizontalArrangement = Arrangement.spacedBy(8.dp)) {
                    AetherGlassActionPill(
                        label = "Tempel",
                        icon = CraftIcon.PASTE,
                        onClick = {
                            clipboard.getText()?.text?.let {
                                patchInputText = it
                                previewResult = null
                                sourcePreviewCandidate = null
                            }
                        }
                    )
                    AetherGlassActionPill(
                        label = "Tinjau Perubahan",
                        icon = CraftIcon.EYE,
                        active = true,
                        onClick = {
                            isError = false
                            statusMessage = null
                            if (patchInputText.isBlank()) {
                                isError = true
                                statusMessage = "Tempel isi patch terlebih dahulu."
                                return@AetherGlassActionPill
                            }
                            if (selectedTarget == PRO_SOURCE_TAB) {
                                // Handle SOURCE.JS direct replacement or unified diff via PatchApplierV12 helper
                                scope.launch {
                                    val result = withContext(Dispatchers.IO) {
                                        if (patchFormat == PatchFormatV12.TARGETED_SCENE_UPDATE) {
                                            Result.success(patchInputText)
                                        } else if (patchFormat == PatchFormatV12.UNIFIED_DIFF) {
                                            val tmpDir = File(activity.cacheDir, "patch_preview_src").apply { mkdirs() }
                                            val srcFile = File(tmpDir, "source.js")
                                            srcFile.writeText(project.sourceBody)
                                            val pr = PatchApplierV12.previewPatch(
                                                projectDir = tmpDir,
                                                projectId = project.projectId,
                                                input = PatchInputV12.UnifiedDiff("source.js", patchInputText)
                                            )
                                            if (pr.ok && pr.proposedContent != null) Result.success(pr.proposedContent)
                                            else Result.failure(IllegalArgumentException(pr.errors.firstOrNull() ?: "Unified diff tidak cocok dengan SOURCE.JS."))
                                        } else {
                                            Result.failure(IllegalArgumentException("JSON Patch hanya berlaku untuk file .json (mis. project.json)."))
                                        }
                                    }
                                    result.onSuccess { proposed ->
                                        sourcePreviewCandidate = proposed
                                        statusMessage = "Pratinjau siap: SOURCE.JS (${proposed.lines().size} baris)"
                                    }.onFailure { err ->
                                        isError = true
                                        sourcePreviewCandidate = null
                                        statusMessage = err.message ?: "Pratinjau patch gagal."
                                    }
                                }
                            } else {
                                scope.launch {
                                    val pr = withContext(Dispatchers.IO) {
                                        val targetFile = File(modularProjectDir, selectedTarget)
                                        val baseSha = if (targetFile.isFile) PatchApplierV12.sha256Hex(targetFile.readBytes())
                                        else PatchApplierV12.sha256Hex(ByteArray(0))
                                        val input: PatchInputV12 = when (patchFormat) {
                                            PatchFormatV12.UNIFIED_DIFF -> PatchInputV12.UnifiedDiff(selectedTarget, patchInputText)
                                            PatchFormatV12.TARGETED_SCENE_UPDATE -> PatchInputV12.TargetedSceneUpdate(selectedTarget, patchInputText, baseSha)
                                            PatchFormatV12.JSON_PATCH -> PatchInputV12.JsonPatch(selectedTarget, patchInputText)
                                        }
                                        runCatching {
                                            PatchApplierV12.previewPatch(
                                                projectDir = modularProjectDir,
                                                projectId = project.projectId,
                                                input = input
                                            )
                                        }.getOrElse { err ->
                                            PatchPreviewResultV12(
                                                ok = false,
                                                format = patchFormat,
                                                projectId = project.projectId,
                                                targetPath = selectedTarget,
                                                baseRevision = 0,
                                                currentSha256 = baseSha,
                                                proposedSha256 = baseSha,
                                                proposedContent = null,
                                                diffLines = emptyList(),
                                                addedLineCount = 0,
                                                removedLineCount = 0,
                                                affectedModules = emptyList(),
                                                errors = listOf(err.message ?: "Format patch tidak valid.")
                                            )
                                        }
                                    }
                                    previewResult = pr
                                    if (!pr.ok) {
                                        isError = true
                                        statusMessage = pr.errors.firstOrNull() ?: "Patch ditolak."
                                    } else {
                                        isError = false
                                        statusMessage = "Pratinjau siap: ${pr.targetPath} (+${pr.addedLineCount} / -${pr.removedLineCount} baris)"
                                    }
                                }
                            }
                        },
                        modifier = Modifier.testTag("ai_patch_preview_btn")
                    )
                }

                // Diff / status preview panel
                if (statusMessage != null) {
                    Box(
                        modifier = Modifier
                            .fillMaxWidth()
                            .clip(RoundedCornerShape(10.dp))
                            .background(if (isError) glass.error.copy(alpha = 0.14f) else glass.success.copy(alpha = 0.14f))
                            .border(1.dp, if (isError) glass.error else glass.success, RoundedCornerShape(10.dp))
                            .padding(10.dp)
                    ) {
                        Column(verticalArrangement = Arrangement.spacedBy(4.dp)) {
                            Text(
                                text = statusMessage.orEmpty(),
                                color = if (isError) glass.error else glass.success,
                                fontFamily = StudioSansFamily,
                                fontWeight = FontWeight.SemiBold,
                                fontSize = 11.5.sp
                            )
                            val diffText = previewResult?.diffLines
                                ?.take(20)
                                ?.joinToString("\n") { line ->
                                    val prefix = when (line.kind) {
                                        app.codetovideo.studio.core.DiffLineKind.ADDED -> "+ "
                                        app.codetovideo.studio.core.DiffLineKind.REMOVED -> "- "
                                        app.codetovideo.studio.core.DiffLineKind.CONTEXT -> "  "
                                    }
                                    prefix + line.text
                                }
                                ?.take(1200)
                                ?: sourcePreviewCandidate?.take(600)
                            if (!diffText.isNullOrBlank() && !isError) {
                                Text(
                                    text = diffText,
                                    color = p.codeInk,
                                    fontFamily = StudioMonoFamily,
                                    fontSize = 10.sp,
                                    lineHeight = 14.sp,
                                    maxLines = 10,
                                    overflow = TextOverflow.Ellipsis
                                )
                            }
                        }
                    }
                }

                // Apply & Cancel row
                val canApply = (!isError && (previewResult?.ok == true || sourcePreviewCandidate != null))
                Row(
                    modifier = Modifier.fillMaxWidth(),
                    horizontalArrangement = Arrangement.spacedBy(8.dp)
                ) {
                    AetherGlassActionPill(
                        label = "Batal",
                        onClick = onDismiss,
                        modifier = Modifier
                            .weight(1f)
                            .testTag("ai_patch_cancel_btn")
                    )
                    AetherGlassActionPill(
                        label = "Terapkan Patch",
                        icon = CraftIcon.CHECK,
                        active = true,
                        enabled = canApply,
                        onClick = {
                            val cand = sourcePreviewCandidate
                            val pr = previewResult
                            if (selectedTarget == PRO_SOURCE_TAB && cand != null) {
                                onApplySourcePatch(cand)
                            } else if (pr != null && pr.ok) {
                                scope.launch {
                                    val res = withContext(Dispatchers.IO) {
                                        PatchApplierV12.applyPreview(
                                            projectDir = modularProjectDir,
                                            preview = pr,
                                            userExplicitlyApproved = true,
                                            undoEngine = undoEngine,
                                            label = "AI Patch ${pr.targetPath}"
                                        )
                                    }
                                    if (res.ok) {
                                        Toast.makeText(activity, "Patch diterapkan ke ${pr.targetPath}", Toast.LENGTH_SHORT).show()
                                        onModularApplied()
                                    } else {
                                        isError = true
                                        statusMessage = res.errorMessage ?: "Gagal menerapkan patch."
                                    }
                                }
                            }
                        },
                        modifier = Modifier
                            .weight(1f)
                            .testTag("ai_patch_apply_btn")
                    )
                }
            }
        }
    }
}
