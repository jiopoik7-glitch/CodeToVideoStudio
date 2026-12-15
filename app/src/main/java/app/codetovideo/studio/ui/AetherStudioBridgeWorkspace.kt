package app.codetovideo.studio.ui

import android.widget.Toast
import androidx.compose.foundation.background
import androidx.compose.foundation.border
import androidx.compose.foundation.clickable
import androidx.compose.foundation.horizontalScroll
import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Box
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.Row
import androidx.compose.foundation.layout.Spacer
import androidx.compose.foundation.layout.fillMaxSize
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.height
import androidx.compose.foundation.layout.heightIn
import androidx.compose.foundation.layout.imePadding
import androidx.compose.foundation.layout.navigationBarsPadding
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.layout.width
import androidx.compose.foundation.rememberScrollState
import androidx.compose.foundation.shape.RoundedCornerShape
import androidx.compose.foundation.text.BasicTextField
import androidx.compose.foundation.verticalScroll
import androidx.compose.material3.AlertDialog
import androidx.compose.material3.Text
import androidx.compose.material3.TextButton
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
import androidx.compose.ui.text.TextStyle
import androidx.compose.ui.text.font.FontWeight
import androidx.compose.ui.text.style.TextOverflow
import androidx.compose.ui.unit.dp
import androidx.compose.ui.unit.sp
import app.codetovideo.studio.MainActivity
import app.codetovideo.studio.core.DiffLineKind
import app.codetovideo.studio.core.ModularProjectManifestV12
import app.codetovideo.studio.core.PatchApplierV12
import app.codetovideo.studio.core.PatchFormatV12
import app.codetovideo.studio.core.PatchInputV12
import app.codetovideo.studio.core.PatchPreviewResultV12
import app.codetovideo.studio.core.ProjectRevisionUndoEngine
import app.codetovideo.studio.core.StudioProject
import app.codetovideo.studio.ui.theme.AetherGlassActionPill
import app.codetovideo.studio.ui.theme.AetherGlassCard
import app.codetovideo.studio.ui.theme.LocalLiquidGlassTokens
import app.codetovideo.studio.ui.theme.LocalStudioPalette
import app.codetovideo.studio.ui.theme.StudioMonoFamily
import app.codetovideo.studio.ui.theme.StudioSansFamily
import kotlinx.coroutines.Dispatchers
import kotlinx.coroutines.launch
import kotlinx.coroutines.withContext
import java.io.File

private const val LEGACY_SOURCE_TAB = "SOURCE.JS"

/**
 * Mode 3 — Studio Bridge Workspace (Phase 5, Sections 5 & 7).
 *
 * Bridges AI workflows, modular project files (`project.json`, `lookdev.js`, `scenes/scene_XX.js`,
 * `overrides.json`), Legacy `SOURCE.JS` editing (preserved without forced migration),
 * and the 3-Stage AI Smart Diff / Patch Applier with atomic revision-backed Undo/Redo.
 */
@Composable
fun AetherStudioBridgeWorkspace(
    activity: MainActivity,
    project: StudioProject,
    modularProjectDir: File,
    modularManifest: ModularProjectManifestV12?,
    projectRevision: Int,
    undoEngine: ProjectRevisionUndoEngine,
    canUndoLegacy: Boolean,
    canRedoLegacy: Boolean,
    onLegacySourceSaved: (String) -> Unit,
    onLegacyUndo: () -> Unit,
    onLegacyRedo: () -> Unit,
    onModularFilesMutated: () -> Unit,
    onOpenAiCreator: () -> Unit,
    onOpenTemplates: () -> Unit,
    onOpenGallery: () -> Unit,
    onOpenProjects: () -> Unit,
    onOpenHub: () -> Unit,
    onOpenMediaVault: () -> Unit,
    onImportProject: () -> Unit,
    onExportProject: () -> Unit,
    modifier: Modifier = Modifier
) {
    val p = LocalStudioPalette.current
    val glass = LocalLiquidGlassTokens.current
    val clipboard = LocalClipboardManager.current
    val scope = rememberCoroutineScope()

    val availableTabs = remember(modularManifest) {
        buildList {
            if (modularManifest != null) {
                add("project.json")
                add(modularManifest.lookdev)
                modularManifest.scenes.forEach { add(it.source) }
                add(modularManifest.overrides)
            }
            add(LEGACY_SOURCE_TAB)
        }.distinct()
    }

    var activeTab by remember(project.projectId, availableTabs) {
        mutableStateOf(availableTabs.firstOrNull() ?: LEGACY_SOURCE_TAB)
    }
    var loadedFileText by remember(project.projectId, activeTab) { mutableStateOf("") }
    var editorText by remember(project.projectId, activeTab) { mutableStateOf("") }
    var loadedSha256 by remember(project.projectId, activeTab) { mutableStateOf("") }
    var isDirty by remember(project.projectId, activeTab) { mutableStateOf(false) }
    var pendingTabSwitch by remember { mutableStateOf<String?>(null) }
    var editorStatus by remember { mutableStateOf("") }
    var fileReloadTick by remember { mutableIntStateOf(0) }

    // AI Smart Diff / Patch Applier Panel State
    var showPatchPanel by remember { mutableStateOf(false) }
    var patchFormat by remember { mutableStateOf(PatchFormatV12.UNIFIED_DIFF) }
    var patchTargetPath by remember(availableTabs) {
        mutableStateOf(availableTabs.firstOrNull { it != LEGACY_SOURCE_TAB } ?: "overrides.json")
    }
    var patchPayloadText by remember { mutableStateOf("") }
    var activePreview by remember { mutableStateOf<PatchPreviewResultV12?>(null) }
    var patchBusy by remember { mutableStateOf(false) }

    // Load active file off UI thread
    LaunchedEffect(project.projectId, activeTab, fileReloadTick, project.sourceBody) {
        if (activeTab == LEGACY_SOURCE_TAB) {
            if (!isDirty) {
                loadedFileText = project.sourceBody
                editorText = project.sourceBody
                loadedSha256 = PatchApplierV12.sha256Hex(project.sourceBody.toByteArray(Charsets.UTF_8))
            }
        } else {
            val loaded = withContext(Dispatchers.IO) {
                runCatching {
                    val file = PatchApplierV12.resolveConfinedEditableFile(modularProjectDir, activeTab)
                    if (file.isFile) {
                        val bytes = file.readBytes()
                        PatchApplierV12.decodeStrictUtf8(bytes) to PatchApplierV12.sha256Hex(bytes)
                    } else {
                        "" to PatchApplierV12.sha256Hex(ByteArray(0))
                    }
                }.getOrElse { "" to "" }
            }
            loadedFileText = loaded.first
            editorText = loaded.first
            loadedSha256 = loaded.second
            isDirty = false
        }
    }

    fun requestTabSwitch(target: String) {
        if (target == activeTab) return
        if (isDirty) {
            pendingTabSwitch = target
        } else {
            activeTab = target
        }
    }

    fun saveActiveFile() {
        if (activeTab == LEGACY_SOURCE_TAB) {
            onLegacySourceSaved(editorText)
            loadedFileText = editorText
            isDirty = false
            editorStatus = "Saved Legacy SOURCE.JS"
            Toast.makeText(activity, "SOURCE.JS saved & synced to Stage", Toast.LENGTH_SHORT).show()
            return
        }
        scope.launch {
            val preview = withContext(Dispatchers.Default) {
                PatchApplierV12.previewPatch(
                    projectDir = modularProjectDir,
                    projectId = project.projectId,
                    input = PatchInputV12.TargetedSceneUpdate(
                        targetPath = activeTab,
                        replacementContent = editorText,
                        expectedBaseSha256 = loadedSha256,
                        expectedBaseRevision = projectRevision
                    )
                )
            }
            if (!preview.ok) {
                editorStatus = preview.errors.joinToString(" • ")
                Toast.makeText(activity, editorStatus.take(120), Toast.LENGTH_LONG).show()
                return@launch
            }
            val applyRes = withContext(Dispatchers.IO) {
                PatchApplierV12.applyPreview(
                    projectDir = modularProjectDir,
                    preview = preview,
                    userExplicitlyApproved = true,
                    undoEngine = undoEngine,
                    label = "Edit $activeTab"
                )
            }
            if (applyRes.ok) {
                isDirty = false
                loadedFileText = editorText
                loadedSha256 = preview.proposedSha256
                editorStatus = "Saved $activeTab (rev #${applyRes.newRevision})"
                onModularFilesMutated()
                Toast.makeText(activity, editorStatus, Toast.LENGTH_SHORT).show()
            } else {
                editorStatus = applyRes.errorMessage ?: "Atomic save failed"
                Toast.makeText(activity, editorStatus, Toast.LENGTH_LONG).show()
            }
        }
    }

    Column(
        modifier = modifier
            .fillMaxSize()
            .navigationBarsPadding()
            .imePadding()
            .verticalScroll(rememberScrollState())
            .padding(start = 14.dp, end = 14.dp, top = 6.dp, bottom = 104.dp)
            .testTag("aether_studio_bridge_workspace"),
        verticalArrangement = Arrangement.spacedBy(12.dp)
    ) {
        // Preserved v11.5 Studio Tools Quick Strip (AI Creator, Templates, Gallery, Projects, Hub, Vault)
        AetherGlassCard(cornerRadius = 18.dp, elevated = false) {
            Column(verticalArrangement = Arrangement.spacedBy(8.dp)) {
                Text(
                    text = "Studio Tools & Preserved v11.5 Workflows",
                    color = p.textMuted,
                    fontFamily = StudioMonoFamily,
                    fontSize = 9.5.sp
                )
                Row(
                    modifier = Modifier
                        .fillMaxWidth()
                        .horizontalScroll(rememberScrollState()),
                    horizontalArrangement = Arrangement.spacedBy(6.dp)
                ) {
                    AetherGlassActionPill("AI Creator", CraftIcon.WAND, active = true, onClick = onOpenAiCreator, modifier = Modifier.testTag("bridge_ai_creator_btn"))
                    AetherGlassActionPill("AI Patch", CraftIcon.CODE, active = showPatchPanel, onClick = { showPatchPanel = !showPatchPanel }, modifier = Modifier.testTag("bridge_patch_toggle_btn"))
                    AetherGlassActionPill("Templates", CraftIcon.LAYERS, onClick = onOpenTemplates, modifier = Modifier.testTag("bridge_templates_btn"))
                    AetherGlassActionPill("Gallery", CraftIcon.GALLERY, onClick = onOpenGallery, modifier = Modifier.testTag("bridge_gallery_btn"))
                    AetherGlassActionPill("Projects", CraftIcon.FOLDER, onClick = onOpenProjects, modifier = Modifier.testTag("bridge_projects_btn"))
                    AetherGlassActionPill("Hub", CraftIcon.BOOK, onClick = onOpenHub, modifier = Modifier.testTag("bridge_hub_btn"))
                    AetherGlassActionPill("Vault", CraftIcon.IMAGE, onClick = onOpenMediaVault)
                    AetherGlassActionPill("Import", CraftIcon.UPLOAD, onClick = onImportProject)
                    AetherGlassActionPill("Export", CraftIcon.DOWNLOAD, onClick = onExportProject)
                }
            }
        }

        // =====================================================================
        // AI SMART DIFF / PATCH APPLIER (3-Stage Preview -> Approve -> Atomic)
        // =====================================================================
        if (showPatchPanel) {
            AetherGlassCard(
                modifier = Modifier.testTag("ai_patch_applier_card"),
                cornerRadius = 20.dp,
                elevated = true
            ) {
                Column(verticalArrangement = Arrangement.spacedBy(10.dp)) {
                Row(
                    modifier = Modifier.fillMaxWidth(),
                    horizontalArrangement = Arrangement.SpaceBetween,
                    verticalAlignment = Alignment.CenterVertically
                ) {
                    Column {
                        Text(
                            text = "AI Smart Diff & Patch Applier",
                            color = p.textPrimary,
                            fontFamily = StudioSansFamily,
                            fontWeight = FontWeight.Bold,
                            fontSize = 13.5.sp
                        )
                        Text(
                            text = "Stage A/B Preview (0 writes) -> Stage C Explicit Approval • Rev #$projectRevision",
                            color = p.textMuted,
                            fontFamily = StudioMonoFamily,
                            fontSize = 9.5.sp
                        )
                    }
                    Row(horizontalArrangement = Arrangement.spacedBy(4.dp)) {
                        if (undoEngine.canUndo) {
                            AetherGlassActionPill("Undo", CraftIcon.UNDO, onClick = {
                                scope.launch {
                                    val res = withContext(Dispatchers.IO) { undoEngine.undo(modularProjectDir) }
                                    if (res.ok) {
                                        fileReloadTick++
                                        onModularFilesMutated()
                                        Toast.makeText(activity, "Undo applied (rev #${res.newRevision})", Toast.LENGTH_SHORT).show()
                                    } else {
                                        Toast.makeText(activity, res.errorMessage ?: "Undo conflict", Toast.LENGTH_LONG).show()
                                    }
                                }
                            }, modifier = Modifier.testTag("patch_undo_btn"))
                        }
                        if (undoEngine.canRedo) {
                            AetherGlassActionPill("Redo", CraftIcon.REDO, onClick = {
                                scope.launch {
                                    val res = withContext(Dispatchers.IO) { undoEngine.redo(modularProjectDir) }
                                    if (res.ok) {
                                        fileReloadTick++
                                        onModularFilesMutated()
                                        Toast.makeText(activity, "Redo applied (rev #${res.newRevision})", Toast.LENGTH_SHORT).show()
                                    } else {
                                        Toast.makeText(activity, res.errorMessage ?: "Redo conflict", Toast.LENGTH_LONG).show()
                                    }
                                }
                            }, modifier = Modifier.testTag("patch_redo_btn"))
                        }
                    }
                }

                // Format selector
                Row(
                    modifier = Modifier
                        .fillMaxWidth()
                        .horizontalScroll(rememberScrollState()),
                    horizontalArrangement = Arrangement.spacedBy(6.dp)
                ) {
                    PatchFormatV12.entries.forEach { fmt ->
                        val selected = patchFormat == fmt
                        Text(
                            text = fmt.name.replace('_', ' '),
                            color = if (selected) glass.onAccent else p.textSecondary,
                            fontFamily = StudioMonoFamily,
                            fontWeight = FontWeight.Bold,
                            fontSize = 9.5.sp,
                            modifier = Modifier
                                .clip(RoundedCornerShape(10.dp))
                                .background(if (selected) glass.accent else p.surfaceTier2)
                                .clickable { patchFormat = fmt; activePreview = null }
                                .padding(horizontal = 9.dp, vertical = 6.dp)
                                .testTag("patch_format_${fmt.name}")
                        )
                    }
                }

                // Target modular file selector
                Row(
                    modifier = Modifier
                        .fillMaxWidth()
                        .horizontalScroll(rememberScrollState()),
                    horizontalArrangement = Arrangement.spacedBy(6.dp)
                ) {
                    availableTabs.filter { it != LEGACY_SOURCE_TAB }.forEach { path ->
                        val selected = patchTargetPath == path
                        Text(
                            text = path,
                            color = if (selected) glass.accent else p.textSecondary,
                            fontFamily = StudioMonoFamily,
                            fontSize = 10.sp,
                            modifier = Modifier
                                .clip(RoundedCornerShape(9.dp))
                                .background(if (selected) glass.accent.copy(alpha = 0.16f) else p.surfaceTier2)
                                .border(
                                    1.dp,
                                    if (selected) glass.accent else p.hairlineBorder,
                                    RoundedCornerShape(9.dp)
                                )
                                .clickable { patchTargetPath = path; activePreview = null }
                                .padding(horizontal = 8.dp, vertical = 5.dp)
                        )
                    }
                }

                // Patch input text area
                Box(
                    modifier = Modifier
                        .fillMaxWidth()
                        .heightIn(min = 110.dp, max = 200.dp)
                        .clip(RoundedCornerShape(12.dp))
                        .background(Color(0xFF0B101A))
                        .border(1.dp, glass.borderSubtle, RoundedCornerShape(12.dp))
                        .padding(10.dp)
                ) {
                    BasicTextField(
                        value = patchPayloadText,
                        onValueChange = { patchPayloadText = it; activePreview = null },
                        textStyle = TextStyle(
                            color = Color(0xFFE2E8F0),
                            fontFamily = StudioMonoFamily,
                            fontSize = 11.sp
                        ),
                        cursorBrush = SolidColor(glass.accent),
                        modifier = Modifier
                            .fillMaxWidth()
                            .testTag("patch_payload_input")
                    )
                    if (patchPayloadText.isEmpty()) {
                        Text(
                            text = when (patchFormat) {
                                PatchFormatV12.UNIFIED_DIFF -> "Paste Unified Diff (--- a/$patchTargetPath / +++ b/$patchTargetPath / @@ ... @@)"
                                PatchFormatV12.TARGETED_SCENE_UPDATE -> "Paste complete validated replacement for $patchTargetPath"
                                PatchFormatV12.JSON_PATCH -> "Paste RFC 6902 JSON Patch array: [{\"op\":\"replace\",\"path\":\"/lookdev/exposure\",\"value\":0.4}]"
                            },
                            color = p.textMuted,
                            fontFamily = StudioMonoFamily,
                            fontSize = 10.5.sp
                        )
                    }
                }

                Row(horizontalArrangement = Arrangement.spacedBy(8.dp)) {
                    AetherGlassActionPill(
                        label = "Paste",
                        icon = CraftIcon.PASTE,
                        onClick = {
                            clipboard.getText()?.text?.let {
                                patchPayloadText = it
                                activePreview = null
                            }
                        }
                    )
                    AetherGlassActionPill(
                        label = if (patchBusy) "Validating…" else "Preview Patch",
                        icon = CraftIcon.EYE,
                        active = true,
                        onClick = {
                            if (patchBusy) return@AetherGlassActionPill
                            patchBusy = true
                            scope.launch {
                                val res = withContext(Dispatchers.Default) {
                                    val targetFile = runCatching {
                                        PatchApplierV12.resolveConfinedEditableFile(modularProjectDir, patchTargetPath)
                                    }.getOrNull()
                                    val curHash = if (targetFile != null && targetFile.isFile) {
                                        PatchApplierV12.sha256Hex(targetFile.readBytes())
                                    } else {
                                        PatchApplierV12.sha256Hex(ByteArray(0))
                                    }
                                    val input = when (patchFormat) {
                                        PatchFormatV12.UNIFIED_DIFF -> PatchInputV12.UnifiedDiff(
                                            targetPath = patchTargetPath,
                                            diffText = patchPayloadText,
                                            expectedBaseSha256 = curHash,
                                            expectedBaseRevision = projectRevision
                                        )
                                        PatchFormatV12.TARGETED_SCENE_UPDATE -> PatchInputV12.TargetedSceneUpdate(
                                            targetPath = patchTargetPath,
                                            replacementContent = patchPayloadText,
                                            expectedBaseSha256 = curHash,
                                            expectedBaseRevision = projectRevision
                                        )
                                        PatchFormatV12.JSON_PATCH -> PatchInputV12.JsonPatch(
                                            targetPath = patchTargetPath,
                                            operationsJson = patchPayloadText,
                                            expectedBaseSha256 = curHash,
                                            expectedBaseRevision = projectRevision
                                        )
                                    }
                                    PatchApplierV12.previewPatch(modularProjectDir, project.projectId, input)
                                }
                                activePreview = res
                                patchBusy = false
                            }
                        },
                        modifier = Modifier
                            .weight(1f)
                            .testTag("patch_preview_btn")
                    )
                }

                // Stage B Diff Preview Output + Stage C Explicit Approval CTA
                val prev = activePreview
                if (prev != null) {
                    Column(
                        modifier = Modifier
                            .fillMaxWidth()
                            .clip(RoundedCornerShape(12.dp))
                            .background(Color(0xFF0A0F18))
                            .border(
                                1.dp,
                                if (prev.ok) glass.success.copy(alpha = 0.55f) else glass.error,
                                RoundedCornerShape(12.dp)
                            )
                            .padding(10.dp),
                        verticalArrangement = Arrangement.spacedBy(6.dp)
                    ) {
                        Text(
                            text = if (prev.ok) {
                                "PREVIEW VALID • +${prev.addedLineCount} / −${prev.removedLineCount} • ${prev.targetPath}"
                            } else {
                                "PREVIEW BLOCKED • ${prev.errors.joinToString(" | ")}"
                            },
                            color = if (prev.ok) glass.success else glass.error,
                            fontFamily = StudioMonoFamily,
                            fontWeight = FontWeight.Bold,
                            fontSize = 10.sp
                        )
                        Text(
                            text = "SHA: ${prev.currentSha256.take(12)} -> ${prev.proposedSha256.take(12)}",
                            color = p.textMuted,
                            fontFamily = StudioMonoFamily,
                            fontSize = 9.sp
                        )
                        if (prev.diffLines.isNotEmpty()) {
                            Column(
                                modifier = Modifier
                                    .fillMaxWidth()
                                    .heightIn(max = 160.dp)
                                    .verticalScroll(rememberScrollState()),
                                verticalArrangement = Arrangement.spacedBy(1.dp)
                            ) {
                                prev.diffLines.take(80).forEach { line ->
                                    val (prefix, color) = when (line.kind) {
                                        DiffLineKind.ADDED -> "+" to Color(0xFF4ADE80)
                                        DiffLineKind.REMOVED -> "-" to Color(0xFFF87171)
                                        DiffLineKind.CONTEXT -> " " to Color(0xFF94A3B8)
                                    }
                                    Text(
                                        text = "$prefix ${line.text}",
                                        color = color,
                                        fontFamily = StudioMonoFamily,
                                        fontSize = 10.sp,
                                        maxLines = 1,
                                        overflow = TextOverflow.Ellipsis
                                    )
                                }
                            }
                        }
                        if (prev.ok) {
                            AetherGlassActionPill(
                                label = "Approve & Apply Patch (Atomic)",
                                icon = CraftIcon.CHECK,
                                active = true,
                                onClick = {
                                    scope.launch {
                                        val applied = withContext(Dispatchers.IO) {
                                            PatchApplierV12.applyPreview(
                                                projectDir = modularProjectDir,
                                                preview = prev,
                                                userExplicitlyApproved = true,
                                                undoEngine = undoEngine,
                                                label = "AI Patch ${prev.targetPath}"
                                            )
                                        }
                                        if (applied.ok) {
                                            activePreview = null
                                            patchPayloadText = ""
                                            fileReloadTick++
                                            onModularFilesMutated()
                                            Toast.makeText(
                                                activity,
                                                "Patch committed atomically (rev #${applied.newRevision})",
                                                Toast.LENGTH_SHORT
                                            ).show()
                                        } else {
                                            Toast.makeText(
                                                activity,
                                                applied.errorMessage ?: "Patch apply failed",
                                                Toast.LENGTH_LONG
                                            ).show()
                                        }
                                    }
                                },
                                modifier = Modifier
                                    .fillMaxWidth()
                                    .testTag("patch_approve_apply_btn")
                            )
                        }
                    }
                }
                }
            }
        }

        // =====================================================================
        // REAL MODULAR FILE TABS + LEGACY SOURCE.JS EDITOR
        // =====================================================================
        AetherGlassCard(cornerRadius = 20.dp, elevated = false) {
            Column(verticalArrangement = Arrangement.spacedBy(10.dp)) {
            Row(
                modifier = Modifier.fillMaxWidth(),
                horizontalArrangement = Arrangement.SpaceBetween,
                verticalAlignment = Alignment.CenterVertically
            ) {
                Column {
                    Text(
                        text = "Project Files • Rev #$projectRevision",
                        color = p.textPrimary,
                        fontFamily = StudioSansFamily,
                        fontWeight = FontWeight.Bold,
                        fontSize = 13.sp
                    )
                    Text(
                        text = if (isDirty) "Unsaved changes in $activeTab" else editorStatus.ifBlank { "Active: $activeTab" },
                        color = if (isDirty) p.warningAmber else p.textMuted,
                        fontFamily = StudioMonoFamily,
                        fontSize = 9.5.sp
                    )
                }
                Row(horizontalArrangement = Arrangement.spacedBy(6.dp)) {
                    if (activeTab == LEGACY_SOURCE_TAB) {
                        if (canUndoLegacy) AetherGlassActionPill("Undo", CraftIcon.UNDO, onClick = onLegacyUndo)
                        if (canRedoLegacy) AetherGlassActionPill("Redo", CraftIcon.REDO, onClick = onLegacyRedo)
                    }
                    AetherGlassActionPill(
                        label = "Save",
                        icon = CraftIcon.CHECK,
                        active = isDirty,
                        onClick = { saveActiveFile() },
                        modifier = Modifier.testTag("bridge_save_file_btn")
                    )
                }
            }

            // Modular File Tabs Strip
            Row(
                modifier = Modifier
                    .fillMaxWidth()
                    .horizontalScroll(rememberScrollState()),
                horizontalArrangement = Arrangement.spacedBy(6.dp)
            ) {
                availableTabs.forEach { tabPath ->
                    val selected = tabPath == activeTab
                    val label = if (tabPath == LEGACY_SOURCE_TAB) "SOURCE.JS (Legacy)" else tabPath
                    Text(
                        text = if (selected && isDirty) "● $label" else label,
                        color = if (selected) glass.onAccent else p.textSecondary,
                        fontFamily = StudioMonoFamily,
                        fontWeight = if (selected) FontWeight.Bold else FontWeight.Medium,
                        fontSize = 10.sp,
                        modifier = Modifier
                            .clip(RoundedCornerShape(10.dp))
                            .background(if (selected) glass.accent else p.surfaceTier2)
                            .clickable { requestTabSwitch(tabPath) }
                            .padding(horizontal = 10.dp, vertical = 6.dp)
                            .testTag("bridge_file_tab_${tabPath.replace('/', '_')}")
                    )
                }
            }

            // Code editor body
            Box(
                modifier = Modifier
                    .fillMaxWidth()
                    .heightIn(min = 260.dp, max = 440.dp)
                    .clip(RoundedCornerShape(14.dp))
                    .background(Color(0xFF0A0E17))
                    .border(1.dp, glass.borderSubtle, RoundedCornerShape(14.dp))
                    .padding(12.dp)
            ) {
                BasicTextField(
                    value = editorText,
                    onValueChange = {
                        editorText = it
                        isDirty = it != loadedFileText
                    },
                    textStyle = TextStyle(
                        color = Color(0xFFE2E8F0),
                        fontFamily = StudioMonoFamily,
                        fontSize = 11.5.sp,
                        lineHeight = 17.sp
                    ),
                    cursorBrush = SolidColor(glass.accent),
                    modifier = Modifier
                        .fillMaxWidth()
                        .testTag("bridge_code_editor")
                )
            }
            }
        }
    }

    // Unsaved changes protection dialog when switching modular tabs
    val pendingTarget = pendingTabSwitch
    if (pendingTarget != null) {
        AlertDialog(
            onDismissRequest = { pendingTabSwitch = null },
            containerColor = p.surfaceTier1,
            title = { Text("Unsaved changes in $activeTab", color = p.textPrimary, fontWeight = FontWeight.Bold) },
            text = {
                Text(
                    "Save your edits before switching to $pendingTarget, or discard them?",
                    color = p.textSecondary,
                    fontSize = 12.5.sp
                )
            },
            confirmButton = {
                TextButton(onClick = {
                    saveActiveFile()
                    pendingTabSwitch = null
                    activeTab = pendingTarget
                }) { Text("Save & Switch", color = glass.accent, fontWeight = FontWeight.Bold) }
            },
            dismissButton = {
                TextButton(onClick = {
                    isDirty = false
                    editorText = loadedFileText
                    pendingTabSwitch = null
                    activeTab = pendingTarget
                }) { Text("Discard", color = glass.error) }
            }
        )
    }
}
