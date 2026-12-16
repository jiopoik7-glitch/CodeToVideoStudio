package app.codetovideo.studio.ui

import android.content.Context
import android.content.Intent
import android.graphics.Bitmap
import android.net.Uri
import android.provider.OpenableColumns
import android.widget.MediaController
import android.widget.Toast
import android.widget.VideoView
import androidx.activity.compose.rememberLauncherForActivityResult
import androidx.activity.result.contract.ActivityResultContracts.CreateDocument
import androidx.activity.result.contract.ActivityResultContracts.OpenDocument
import androidx.compose.animation.AnimatedContent
import androidx.compose.animation.animateColorAsState
import androidx.compose.animation.core.animateDpAsState
import androidx.compose.animation.core.spring
import androidx.compose.animation.core.tween
import androidx.compose.animation.fadeIn
import androidx.compose.animation.fadeOut
import androidx.compose.animation.togetherWith
import androidx.compose.foundation.Canvas
import androidx.compose.foundation.Image
import androidx.compose.foundation.background
import androidx.compose.foundation.border
import androidx.compose.foundation.clickable
import androidx.compose.foundation.gestures.detectHorizontalDragGestures
import androidx.compose.foundation.gestures.detectTapGestures
import androidx.compose.foundation.horizontalScroll
import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Box
import androidx.compose.foundation.layout.BoxWithConstraints
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.ColumnScope
import androidx.compose.foundation.layout.ExperimentalLayoutApi
import androidx.compose.foundation.layout.FlowRow
import androidx.compose.foundation.layout.Row
import androidx.compose.foundation.layout.Spacer
import androidx.compose.foundation.layout.WindowInsets
import androidx.compose.foundation.layout.fillMaxHeight
import androidx.compose.foundation.layout.fillMaxSize
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.height
import androidx.compose.foundation.layout.heightIn
import androidx.compose.foundation.layout.imePadding
import androidx.compose.foundation.layout.navigationBarsPadding
import androidx.compose.foundation.layout.offset
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.layout.safeDrawing
import androidx.compose.foundation.layout.size
import androidx.compose.foundation.layout.width
import androidx.compose.foundation.layout.windowInsetsPadding
import androidx.compose.foundation.rememberScrollState
import androidx.compose.foundation.shape.CircleShape
import androidx.compose.foundation.shape.RoundedCornerShape
import androidx.compose.foundation.text.BasicTextField
import androidx.compose.foundation.verticalScroll
import androidx.compose.material3.AlertDialog
import androidx.compose.material3.CircularProgressIndicator
import androidx.compose.material3.HorizontalDivider
import androidx.compose.material3.LinearProgressIndicator
import androidx.compose.material3.OutlinedTextField
import androidx.compose.material3.OutlinedTextFieldDefaults
import androidx.compose.material3.Text
import androidx.compose.material3.TextButton
import androidx.compose.runtime.Composable
import androidx.compose.runtime.DisposableEffect
import androidx.compose.runtime.LaunchedEffect
import androidx.compose.runtime.collectAsState
import androidx.compose.runtime.getValue
import androidx.compose.runtime.key
import androidx.compose.runtime.mutableIntStateOf
import androidx.compose.runtime.mutableLongStateOf
import androidx.compose.runtime.mutableStateListOf
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.remember
import androidx.compose.runtime.rememberCoroutineScope
import androidx.compose.runtime.rememberUpdatedState
import androidx.compose.runtime.setValue
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.draw.clip
import androidx.compose.ui.geometry.CornerRadius
import androidx.compose.ui.geometry.Offset
import androidx.compose.ui.geometry.Size
import androidx.compose.ui.graphics.Color
import androidx.compose.ui.graphics.SolidColor
import androidx.compose.ui.graphics.asImageBitmap
import androidx.compose.ui.hapticfeedback.HapticFeedbackType
import androidx.compose.ui.input.pointer.pointerInput
import androidx.compose.ui.layout.ContentScale
import androidx.compose.ui.platform.LocalClipboardManager
import androidx.compose.ui.platform.LocalHapticFeedback
import androidx.compose.ui.platform.testTag
import androidx.compose.ui.text.AnnotatedString
import androidx.compose.ui.text.TextStyle
import androidx.compose.ui.text.font.FontWeight
import androidx.compose.ui.text.style.TextOverflow
import androidx.compose.ui.unit.dp
import androidx.compose.ui.unit.sp
import androidx.compose.ui.viewinterop.AndroidView
import app.codetovideo.studio.MainActivity
import app.codetovideo.studio.core.HealthSeverity
import app.codetovideo.studio.core.ProjectMetadataParser
import app.codetovideo.studio.core.PropType
import app.codetovideo.studio.core.ScriptHealthValidator
import app.codetovideo.studio.core.StudioMetadata
import app.codetovideo.studio.core.StudioProject
import app.codetovideo.studio.core.StudioSubtitleConfig
import app.codetovideo.studio.core.StudioTemplates
import app.codetovideo.studio.core.StudioTemplatesV21
import app.codetovideo.studio.core.StudioTemplatesV30
import app.codetovideo.studio.core.StudioTemplatesV60
import app.codetovideo.studio.core.StudioTemplatesV90
import app.codetovideo.studio.core.StudioTemplatesV115
import app.codetovideo.studio.net.PreFlightPlan
import app.codetovideo.studio.render.AudioAuditionPlayer
import app.codetovideo.studio.render.AudioRenderException
import app.codetovideo.studio.render.PreviewProfile
import app.codetovideo.studio.render.ProceduralAudioEngine
import app.codetovideo.studio.render.RuntimeErrorInfo
import app.codetovideo.studio.render.SfxCatalog
import app.codetovideo.studio.render.WebCanvasRuntime
import app.codetovideo.studio.security.NetworkMode
import app.codetovideo.studio.security.NetworkModeManager
import app.codetovideo.studio.security.ScriptScanReport
import app.codetovideo.studio.security.ScriptSecurityScanner
import app.codetovideo.studio.storage.GalleryRepository
import app.codetovideo.studio.storage.GalleryVideo
import app.codetovideo.studio.ui.theme.AmbientAuroraBackdrop
import app.codetovideo.studio.ui.theme.AppVersion
import app.codetovideo.studio.ui.theme.LocalStudioPalette
import app.codetovideo.studio.ui.theme.StudioInterFamily
import app.codetovideo.studio.ui.theme.StudioMonoFamily
import app.codetovideo.studio.ui.theme.StudioPalette
import app.codetovideo.studio.ui.theme.StudioSansFamily
import app.codetovideo.studio.ui.theme.StudioSerifFamily
import app.codetovideo.studio.ui.theme.StudioTheme
import androidx.activity.compose.BackHandler
import androidx.compose.runtime.withFrameNanos
import androidx.compose.ui.draw.alpha
import androidx.compose.ui.zIndex
import androidx.lifecycle.compose.collectAsStateWithLifecycle
import app.codetovideo.studio.core.AudioCue
import app.codetovideo.studio.core.ModularProjectManifestV12
import app.codetovideo.studio.core.ModularProjectRepository
import app.codetovideo.studio.core.PatchApplierV12
import app.codetovideo.studio.core.ProjectRevisionUndoEngine
import app.codetovideo.studio.render.ContactSheetLinterWarningV12
import app.codetovideo.studio.render.Phase5BridgeEventV12
import app.codetovideo.studio.render.Vec3V12
import app.codetovideo.studio.render.VisualInspectorEngineV12
import app.codetovideo.studio.ui.theme.AetherFloatingWorkspacePill
import app.codetovideo.studio.ui.theme.AetherGlassActionPill
import app.codetovideo.studio.ui.theme.AetherWorkspaceMode
import app.codetovideo.studio.ui.theme.LocalLiquidGlassTokens
import app.codetovideo.studio.ui.theme.StudioConfirmDialog
import app.codetovideo.studio.ui.theme.StudioEmptyState
import app.codetovideo.studio.ui.theme.StudioStatusBadge
import app.codetovideo.studio.ui.theme.StudioStatusTone
import app.codetovideo.studio.ui.theme.liquidGlass
import app.codetovideo.studio.ai.AiConfigStore
import app.codetovideo.studio.ai.AiVideoDirector
import app.codetovideo.studio.ai.StudioContextAssembler
import app.codetovideo.studio.ai.isFirebaseAiAvailable
import kotlinx.coroutines.Dispatchers
import kotlinx.coroutines.launch
import kotlinx.coroutines.withContext
import org.json.JSONObject
import java.io.File
import java.text.SimpleDateFormat
import java.util.Date
import java.util.Locale
import java.util.concurrent.TimeUnit
import kotlin.math.roundToInt

private enum class StudioTab(val label: String, val icon: CraftIcon) {
    EDITOR("Editor", CraftIcon.CODE),
    RENDER("Render", CraftIcon.FILM),
    GALLERY("Galeri", CraftIcon.GALLERY),
    PROJECTS("Simpan", CraftIcon.FOLDER),
    HUB("Hub", CraftIcon.BOOK)
}

private enum class RenderSubTab(val label: String, val icon: CraftIcon) {
    TIMELINE("Timeline", CraftIcon.TIMELINE),
    AUDIO("Audio", CraftIcon.AUDIO_WAVE),
    DISPLAY("Tampilan", CraftIcon.SLIDERS),
    EXPORT("Export", CraftIcon.EXPORT)
}

private fun queryDisplayName(activity: MainActivity, uri: Uri): String {
    return runCatching {
        activity.contentResolver.query(uri, arrayOf(OpenableColumns.DISPLAY_NAME), null, null, null)?.use { c ->
            if (c.moveToFirst()) c.getString(0) else null
        }
    }.getOrNull() ?: uri.lastPathSegment?.substringAfterLast('/') ?: "Audio Track"
}

private fun parseComposeHexColor(hex: String, fallback: Color = Color(0xFF3B82F6)): Color {
    val clean = hex.trim().removePrefix("#")
    return runCatching {
        when (clean.length) {
            6 -> Color(("FF$clean").toLong(16))
            8 -> Color(clean.toLong(16))
            3 -> {
                val r = clean[0]; val g = clean[1]; val b = clean[2]
                Color(("FF$r$r$g$g$b$b").toLong(16))
            }
            else -> fallback
        }
    }.getOrDefault(fallback)
}

@Composable
internal fun CraftPanel(
    modifier: Modifier = Modifier,
    content: @Composable ColumnScope.() -> Unit
) {
    Column(
        modifier = modifier
            .fillMaxWidth()
            .liquidGlass(cornerRadius = 22.dp, strong = false)
            .padding(15.dp),
        verticalArrangement = Arrangement.spacedBy(11.dp),
        content = content
    )
}

@Composable
internal fun CraftPrimaryCta(
    text: String,
    onClick: () -> Unit,
    modifier: Modifier = Modifier,
    icon: CraftIcon? = null,
    enabled: Boolean = true
) {
    val p = LocalStudioPalette.current
    val shape = RoundedCornerShape(50)
    Box(
        modifier = modifier
            .height(44.dp)
            .clip(shape)
            .background(if (enabled) p.accent else p.surfaceTier2, shape)
            .border(1.dp, if (enabled) p.glassBorderTop else p.hairlineBorder, shape)
            .clickable(enabled = enabled, onClick = onClick)
            .padding(horizontal = 16.dp),
        contentAlignment = Alignment.Center
    ) {
        Row(verticalAlignment = Alignment.CenterVertically, horizontalArrangement = Arrangement.spacedBy(7.dp)) {
            if (icon != null) {
                StudioIcon(icon, tint = if (enabled) p.onAccent else p.textMuted, size = 15.dp)
            }
            Text(
                text = text,
                color = if (enabled) p.onAccent else p.textMuted,
                fontWeight = FontWeight.Bold,
                fontFamily = StudioSansFamily,
                fontSize = 12.5.sp,
                maxLines = 1,
                overflow = TextOverflow.Ellipsis
            )
        }
    }
}

@Composable
internal fun CraftSecondaryCta(
    text: String,
    onClick: () -> Unit,
    modifier: Modifier = Modifier,
    icon: CraftIcon? = null,
    enabled: Boolean = true
) {
    val p = LocalStudioPalette.current
    Box(
        modifier = modifier
            .height(42.dp)
            .liquidGlass(cornerRadius = 50.dp, strong = true)
            .clickable(enabled = enabled, onClick = onClick)
            .padding(horizontal = 14.dp),
        contentAlignment = Alignment.Center
    ) {
        Row(verticalAlignment = Alignment.CenterVertically, horizontalArrangement = Arrangement.spacedBy(6.dp)) {
            if (icon != null) {
                StudioIcon(icon, tint = if (enabled) p.textPrimary else p.textMuted, size = 14.dp)
            }
            Text(
                text = text,
                color = if (enabled) p.textPrimary else p.textMuted,
                fontWeight = FontWeight.SemiBold,
                fontFamily = StudioSansFamily,
                fontSize = 12.sp,
                maxLines = 1,
                overflow = TextOverflow.Ellipsis
            )
        }
    }
}

@Composable
private fun CraftSwitch(
    checked: Boolean,
    onCheckedChange: (Boolean) -> Unit
) {
    val p = LocalStudioPalette.current
    val haptic = LocalHapticFeedback.current
    val trackCol by animateColorAsState(
        targetValue = if (checked) p.accent else p.surfaceTier2,
        animationSpec = tween(180),
        label = "sw_track"
    )
    val thumbOffset by animateDpAsState(
        targetValue = if (checked) 20.dp else 2.dp,
        animationSpec = spring(dampingRatio = 0.75f, stiffness = 500f),
        label = "sw_pos"
    )
    Box(
        modifier = Modifier
            .width(44.dp)
            .height(24.dp)
            .clip(CircleShape)
            .background(trackCol)
            .border(1.dp, if (checked) p.accent else p.hairlineBorder, CircleShape)
            .clickable {
                haptic.performHapticFeedback(HapticFeedbackType.TextHandleMove)
                onCheckedChange(!checked)
            },
        contentAlignment = Alignment.CenterStart
    ) {
        Box(
            modifier = Modifier
                .offset(x = thumbOffset)
                .size(20.dp)
                .clip(CircleShape)
                .background(Color.White)
        )
    }
}

@Composable
private fun CraftSlider(
    value: Float,
    onValueChange: (Float) -> Unit,
    valueRange: ClosedFloatingPointRange<Float>,
    modifier: Modifier = Modifier
) {
    val p = LocalStudioPalette.current
    val latestOnChange by rememberUpdatedState(onValueChange)
    val span = (valueRange.endInclusive - valueRange.start).coerceAtLeast(0.0001f)
    val frac = ((value - valueRange.start) / span).coerceIn(0f, 1f)

    BoxWithConstraints(
        modifier = modifier
            .fillMaxWidth()
            .height(30.dp)
            .pointerInput(valueRange) {
                detectTapGestures { pos ->
                    val u = (pos.x / size.width.coerceAtLeast(1)).coerceIn(0f, 1f)
                    latestOnChange(valueRange.start + u * span)
                }
            }
            .pointerInput(valueRange) {
                detectHorizontalDragGestures(
                    onDragStart = { pos ->
                        val u = (pos.x / size.width.coerceAtLeast(1)).coerceIn(0f, 1f)
                        latestOnChange(valueRange.start + u * span)
                    },
                    onHorizontalDrag = { change, _ ->
                        change.consume()
                        val u = (change.position.x / size.width.coerceAtLeast(1)).coerceIn(0f, 1f)
                        latestOnChange(valueRange.start + u * span)
                    }
                )
            },
        contentAlignment = Alignment.CenterStart
    ) {
        Box(
            modifier = Modifier
                .fillMaxWidth()
                .height(4.dp)
                .clip(CircleShape)
                .background(p.surfaceTier2)
                .border(0.5.dp, p.hairlineBorder, CircleShape)
        )
        Box(
            modifier = Modifier
                .fillMaxWidth(frac.coerceAtLeast(0.02f))
                .height(4.dp)
                .clip(CircleShape)
                .background(p.accent)
        )
        val thumbSize = 18.dp
        val travel = (maxWidth - thumbSize).coerceAtLeast(0.dp)
        Box(
            modifier = Modifier
                .offset(x = travel * frac)
                .size(thumbSize)
                .clip(CircleShape)
                .background(Color.White)
                .border(2.dp, p.accent, CircleShape)
        )
    }
}

@Composable
private fun CraftSegmentBar(
    title: String,
    options: List<String>,
    selected: String,
    onSelect: (String) -> Unit
) {
    val p = LocalStudioPalette.current
    val haptic = LocalHapticFeedback.current
    Column(verticalArrangement = Arrangement.spacedBy(6.dp)) {
        Text(title, color = p.textSecondary, fontSize = 11.5.sp, fontWeight = FontWeight.Medium)
        Row(
            modifier = Modifier
                .fillMaxWidth()
                .clip(RoundedCornerShape(9.dp))
                .background(p.surfaceTier2)
                .border(1.dp, p.hairlineBorder, RoundedCornerShape(9.dp))
                .padding(3.dp),
            horizontalArrangement = Arrangement.spacedBy(3.dp)
        ) {
            options.forEach { opt ->
                val isSel = opt == selected
                Box(
                    modifier = Modifier
                        .weight(1f)
                        .clip(RoundedCornerShape(7.dp))
                        .background(if (isSel) p.surfaceTier1 else Color.Transparent)
                        .border(if (isSel) 1.dp else 0.dp, if (isSel) p.hairlineBorder else Color.Transparent, RoundedCornerShape(7.dp))
                        .clickable {
                            haptic.performHapticFeedback(HapticFeedbackType.TextHandleMove)
                            onSelect(opt)
                        }
                        .padding(vertical = 7.dp),
                    contentAlignment = Alignment.Center
                ) {
                    Text(
                        text = opt,
                        color = if (isSel) p.accent else p.textSecondary,
                        fontSize = 11.sp,
                        fontWeight = if (isSel) FontWeight.Bold else FontWeight.Medium,
                        maxLines = 1,
                        softWrap = false
                    )
                }
            }
        }
    }
}

@Composable
private fun CraftTopBar(
    projectName: String,
    webReady: Boolean,
    isDark: Boolean,
    networkMode: NetworkMode,
    hasPreFlightItems: Boolean = false,
    onRenameProject: () -> Unit = {},
    onToggleNetworkMode: (NetworkMode) -> Unit,
    onOpenSecurityCenter: () -> Unit,
    onOpenAiSettings: () -> Unit,
    onOpenGuide: () -> Unit,
    onToggleTheme: () -> Unit
) {
    val p = LocalStudioPalette.current
    Row(
        modifier = Modifier
            .fillMaxWidth()
            .padding(horizontal = 12.dp, vertical = 7.dp),
        verticalAlignment = Alignment.CenterVertically,
        horizontalArrangement = Arrangement.spacedBy(6.dp)
    ) {
        // Minimalist Pro Studio App Badge
        Box(
            modifier = Modifier
                .size(32.dp)
                .clip(RoundedCornerShape(9.dp))
                .background(p.accent),
            contentAlignment = Alignment.Center
        ) {
            StudioIcon(CraftIcon.FILM, tint = p.onAccent, size = 17.dp)
        }

        // Two-line tappable project title + live status dot & v12.5 micro-pill (prevents ".." clipping on compact portrait)
        Column(
            modifier = Modifier
                .weight(1f)
                .clip(RoundedCornerShape(10.dp))
                .clickable(onClick = onRenameProject)
                .padding(vertical = 2.dp),
            verticalArrangement = Arrangement.spacedBy(2.dp)
        ) {
            Text(
                text = projectName.ifBlank { "Studio Craft Project" },
                color = p.textPrimary,
                fontWeight = FontWeight.Bold,
                fontFamily = StudioSansFamily,
                fontSize = 13.sp,
                lineHeight = 15.sp,
                maxLines = 1,
                overflow = TextOverflow.Ellipsis
            )
            Row(
                verticalAlignment = Alignment.CenterVertically,
                horizontalArrangement = Arrangement.spacedBy(5.dp)
            ) {
                Box(
                    modifier = Modifier
                        .size(6.dp)
                        .clip(CircleShape)
                        .background(if (webReady) p.readyGreen else p.warningAmber)
                )
                Box(
                    modifier = Modifier
                        .liquidGlass(cornerRadius = 50.dp, strong = true, accentTint = p.accent)
                        .padding(horizontal = 6.dp, vertical = 1.dp)
                ) {
                    Text(
                        text = AppVersion.DISPLAY,
                        color = p.accent,
                        fontSize = 9.sp,
                        fontWeight = FontWeight.Bold,
                        fontFamily = StudioMonoFamily,
                        maxLines = 1,
                        softWrap = false
                    )
                }
            }
        }

        // Compact icon action cluster: Hybrid Offline/Online Pill + Security Shield, Theme, AI Settings, Help Guide
        Row(horizontalArrangement = Arrangement.spacedBy(5.dp), verticalAlignment = Alignment.CenterVertically) {
            Box {
                NetworkModeTopBarPill(
                    networkMode = networkMode,
                    onToggleMode = onToggleNetworkMode,
                    onOpenSecurityCenter = onOpenSecurityCenter
                )
                if (hasPreFlightItems) {
                    Box(
                        modifier = Modifier
                            .align(Alignment.TopEnd)
                            .offset(x = 2.dp, y = (-2).dp)
                            .size(7.dp)
                            .clip(CircleShape)
                            .background(if (networkMode == NetworkMode.ONLINE) p.readyGreen else p.warningAmber)
                    )
                }
            }
            TopIconButton(icon = if (isDark) CraftIcon.SUN else CraftIcon.MOON, onClick = onToggleTheme)
            TopIconButton(icon = CraftIcon.SETTINGS, onClick = onOpenAiSettings)
            TopIconButton(icon = CraftIcon.HELP, onClick = onOpenGuide)
        }
    }
}

@Composable
private fun TopIconButton(icon: CraftIcon, onClick: () -> Unit) {
    val p = LocalStudioPalette.current
    Box(
        modifier = Modifier
            .size(34.dp)
            .liquidGlass(cornerRadius = 11.dp, strong = true)
            .clickable(onClick = onClick),
        contentAlignment = Alignment.Center
    ) {
        StudioIcon(icon, tint = p.textPrimary, size = 16.dp)
    }
}

@Composable
private fun CraftBottomNavBar(
    selectedTab: StudioTab,
    onSelect: (StudioTab) -> Unit,
    modifier: Modifier = Modifier
) {
    val p = LocalStudioPalette.current
    val haptic = LocalHapticFeedback.current
    Box(
        modifier = modifier
            .fillMaxWidth()
            .navigationBarsPadding()
            .padding(horizontal = 12.dp, vertical = 8.dp)
            .testTag("v125_bottom_nav_bar")
    ) {
        Row(
            modifier = Modifier
                .fillMaxWidth()
                .clip(RoundedCornerShape(28.dp))
                .background(p.dockFill, RoundedCornerShape(28.dp))
                .liquidGlass(cornerRadius = 28.dp, strong = true)
                .padding(horizontal = 5.dp, vertical = 5.dp),
            horizontalArrangement = Arrangement.SpaceEvenly,
            verticalAlignment = Alignment.CenterVertically
        ) {
            StudioTab.entries.forEach { tab ->
                val active = tab == selectedTab
                Column(
                    modifier = Modifier
                        .weight(1f)
                        .heightIn(min = 48.dp)
                        .then(
                            if (active) {
                                Modifier.liquidGlass(cornerRadius = 20.dp, strong = true, accentTint = p.accent)
                            } else {
                                Modifier.clip(RoundedCornerShape(20.dp))
                            }
                        )
                        .clickable {
                            haptic.performHapticFeedback(HapticFeedbackType.TextHandleMove)
                            onSelect(tab)
                        }
                        .padding(vertical = 6.dp)
                        .testTag("nav_tab_${tab.name.lowercase(Locale.US)}"),
                    horizontalAlignment = Alignment.CenterHorizontally,
                    verticalArrangement = Arrangement.Center
                ) {
                    StudioIcon(tab.icon, tint = if (active) p.accent else p.textMuted, size = 18.dp)
                    Text(
                        text = tab.label,
                        color = if (active) p.textPrimary else p.textSecondary,
                        fontSize = 10.sp,
                        fontWeight = if (active) FontWeight.Bold else FontWeight.Medium,
                        fontFamily = StudioSansFamily,
                        maxLines = 1,
                        softWrap = false,
                        overflow = TextOverflow.Ellipsis
                    )
                }
            }
        }
    }
}

@Composable
private fun PageColumn(
    scrollState: androidx.compose.foundation.ScrollState = rememberScrollState(),
    content: @Composable ColumnScope.() -> Unit
) {
    Column(
        modifier = Modifier
            .fillMaxSize()
            .navigationBarsPadding()
            .imePadding()
            .verticalScroll(scrollState)
            .padding(start = 16.dp, end = 16.dp, top = 6.dp, bottom = 128.dp),
        verticalArrangement = Arrangement.spacedBy(12.dp),
        content = content
    )
}

@Composable
fun StudioApp(
    activity: MainActivity,
    viewModel: StudioViewModel = activity.studioViewModel
) {
    val repository = activity.projects
    val prefs = remember { activity.getSharedPreferences("ctv_studio_prefs", Context.MODE_PRIVATE) }
    val coroutineScope = rememberCoroutineScope()

    val uiState by viewModel.uiState.collectAsStateWithLifecycle()
    val runtimeTelemetry by activity.canvasRuntime.runtimeTelemetryFlow.collectAsStateWithLifecycle()
    val runtimeSnapshot by activity.canvasRuntime.runtimeSnapshot.collectAsStateWithLifecycle()

    val project = uiState.project
    val selectedTab = StudioTab.entries.getOrElse(uiState.selectedTabIndex) { StudioTab.EDITOR }
    var isLightTheme by remember { mutableStateOf(false) }
    var isPlaying by remember { mutableStateOf(false) }
    var activePreviewProfile by remember { mutableStateOf(PreviewProfile.FAST_PLAYBACK) }
    fun selectStudioTab(tab: StudioTab) {
        if (tab != StudioTab.RENDER) {
            isPlaying = false
            AudioAuditionPlayer.stop()
            activity.syncedPreviewPlayer.stop()
            activity.canvasRuntime.clearStageSelection()
        }
        viewModel.selectTab(tab.ordinal)
    }
    fun setProject(next: StudioProject, pushUndo: Boolean = false) = viewModel.updateProject(next, pushUndo = pushUndo)
    var isRendering by remember { mutableStateOf(false) }
    var renderDone by remember { mutableIntStateOf(0) }
    var renderTotal by remember { mutableIntStateOf(0) }
    var renderStartMs by remember { mutableLongStateOf(0L) }
    var liveRenderBitmap by remember { mutableStateOf<Bitmap?>(null) }
    var renderMessage by remember { mutableStateOf("") }
    var audioFailureRetryAction by remember { mutableStateOf<(() -> Unit)?>(null) }
    var refreshGallery by remember { mutableIntStateOf(0) }
    var previewTick by remember { mutableIntStateOf(0) }
    var modularReloadTick by remember { mutableIntStateOf(0) }
    var showPropsAudioSheet by remember { mutableStateOf(false) }

    val networkMode by NetworkModeManager.modeFlow.collectAsStateWithLifecycle()
    val stageSelection by activity.canvasRuntime.stageSelectionResult.collectAsStateWithLifecycle()
    var showAiSettings by remember { mutableStateOf(false) }
    var showQuickRevise by remember { mutableStateOf(false) }
    var showMediaManager by remember { mutableStateOf(false) }
    var showPromptWizard by remember { mutableStateOf(false) }
    var showTemplatesModal by remember { mutableStateOf(false) }
    var showSecurityCenter by remember { mutableStateOf(false) }
    var showPreFlightModal by remember { mutableStateOf(false) }
    var showNetworkSheet by remember { mutableStateOf(false) }
    var showRenameDialog by remember { mutableStateOf(false) }
    var showContactSheetModal by remember { mutableStateOf(false) }
    var showSfxStudioModal by remember { mutableStateOf(false) }
    var proOpenAiPatchTick by remember { mutableIntStateOf(0) }
    val aiConfigVersion by AiConfigStore.configVersion.collectAsStateWithLifecycle()
    val activeAiConfig = remember(aiConfigVersion) { AiConfigStore.load(activity) }
    val aiReady = remember(activeAiConfig) { activeAiConfig.isReady(activity) }
    var pendingSecurityScanScript by remember { mutableStateOf<Triple<String, String?, ScriptScanReport>?>(null) }
    var showOnboarding by remember {
        mutableStateOf(
            !prefs.getBoolean("ctv_v125_onboarding_seen", false) &&
                !prefs.getBoolean("ctv_v50_onboarding_seen", false)
        )
    }

    // Phase 5 Modular Project Dir + Revision Undo Engine + Overrides State
    val modularRepo = remember { ModularProjectRepository(activity.filesDir) }
    val modularProjectDir = remember(project.projectId) {
        File(File(activity.filesDir, "modular_projects"), project.projectId).apply { mkdirs() }
    }
    val patchUndoEngine = remember(project.projectId) { ProjectRevisionUndoEngine(maxHistoryEntries = 30) }
    var modularManifest by remember(project.projectId) { mutableStateOf<ModularProjectManifestV12?>(null) }
    var projectRevision by remember(project.projectId) { mutableIntStateOf(1) }
    var overridesJson by remember(project.projectId) { mutableStateOf(JSONObject()) }

    // Startup crash recovery & modular project metadata hydration off UI thread
    LaunchedEffect(project.projectId, modularReloadTick) {
        val hydrated = withContext(Dispatchers.IO) {
            runCatching { PatchApplierV12.recoverIncompleteTransactions(modularProjectDir) }
            runCatching { patchUndoEngine.loadPersistedHistory(modularProjectDir) }
            val loadedBundle = runCatching { modularRepo.loadBundle(project.projectId) }.getOrNull()
            val ovFile = File(modularProjectDir, "overrides.json")
            val ovObj = if (ovFile.isFile) {
                runCatching { JSONObject(ovFile.readText(Charsets.UTF_8)) }.getOrDefault(JSONObject())
            } else {
                loadedBundle?.overridesJson ?: JSONObject()
            }
            val rev = loadedBundle?.manifest?.projectRevision ?: PatchApplierV12.readProjectRevision(modularProjectDir)
            Triple(loadedBundle?.manifest, rev, ovObj)
        }
        modularManifest = hydrated.first
        projectRevision = hydrated.second
        overridesJson = hydrated.third
    }

    // Event-driven sync from WebCanvasRuntime StateFlows -> StudioViewModel
    LaunchedEffect(runtimeTelemetry, runtimeSnapshot) {
        viewModel.onRuntimeSnapshotUpdated(
            snapshot = runtimeSnapshot,
            error = runtimeTelemetry.lastError,
            blankWarning = runtimeTelemetry.blankFrameWarning,
            lastRenderMs = runtimeTelemetry.lastRenderMs,
            previewWidth = runtimeTelemetry.lastPreviewWidth,
            previewHeight = runtimeTelemetry.lastPreviewHeight,
            uses3d = runtimeTelemetry.lastUses3d,
            isSoftwareGpu = runtimeTelemetry.isSoftwareGpu
        )
    }

    val renderReady = runtimeTelemetry.ready
    val exportSupported = runtimeTelemetry.exportSupported
    val runtimeError = uiState.runtimeError
    val blankFrameWarning = uiState.blankFrameWarning
    val lastUses3d = runtimeTelemetry.lastUses3d
    val lastRenderMs = runtimeTelemetry.lastRenderMs
    val engineInitializing = runtimeTelemetry.engineInitializing
    val initStageMessage = runtimeTelemetry.initStageMessage
    val refreshProjects = uiState.projectsVersion
    val audioFailureMessage = uiState.audioFailureMessage

    val preFlightPlan = remember(project.sourceBody, project.assetLock, previewTick) {
        activity.canvasRuntime.buildPreFlightPlan(project)
    }

    val linterWarnings = remember(project.sourceBody) {
        ScriptHealthValidator.validate(project.sourceBody).issues.map { issue ->
            ContactSheetLinterWarningV12(
                sceneId = null,
                frameIndex = null,
                category = issue.severity.name,
                severity = if (issue.severity == HealthSeverity.ERROR) "ERROR" else "WARN",
                message = issue.title
            )
        }
    }

    // Note: Single persistent WebView inside RenderScreen manages live preview & synced playback clock.
    // Stop audition audio safely whenever StudioApp leaves composition.
    DisposableEffect(Unit) {
        onDispose {
            AudioAuditionPlayer.stop()
            activity.syncedPreviewPlayer.stop()
        }
    }

    val hasActiveOverlay = showAiSettings ||
        showQuickRevise ||
        showOnboarding ||
        showSecurityCenter ||
        showPreFlightModal ||
        showContactSheetModal ||
        showPropsAudioSheet ||
        showSfxStudioModal ||
        showTemplatesModal ||
        showMediaManager ||
        showPromptWizard ||
        showNetworkSheet ||
        showRenameDialog ||
        pendingSecurityScanScript != null

    BackHandler(enabled = hasActiveOverlay || selectedTab != StudioTab.EDITOR) {
        when {
            pendingSecurityScanScript != null -> pendingSecurityScanScript = null
            showAiSettings -> showAiSettings = false
            showQuickRevise -> showQuickRevise = false
            showOnboarding -> {
                prefs.edit().putBoolean("ctv_v125_onboarding_seen", true).apply()
                showOnboarding = false
            }
            showSecurityCenter -> showSecurityCenter = false
            showPreFlightModal -> showPreFlightModal = false
            showContactSheetModal -> showContactSheetModal = false
            showPropsAudioSheet -> showPropsAudioSheet = false
            showSfxStudioModal -> showSfxStudioModal = false
            showTemplatesModal -> showTemplatesModal = false
            showMediaManager -> showMediaManager = false
            showPromptWizard -> showPromptWizard = false
            showNetworkSheet -> showNetworkSheet = false
            showRenameDialog -> showRenameDialog = false
            selectedTab != StudioTab.EDITOR -> selectStudioTab(StudioTab.EDITOR)
        }
    }

    fun applySourceUpdate(
        newSource: String,
        syncMetaFields: Boolean = false,
        pushUndo: Boolean = true,
        explicitName: String? = null
    ) {
        viewModel.applySourceUpdate(
            newSource = newSource,
            syncMetaFields = syncMetaFields,
            pushUndo = pushUndo,
            explicitName = explicitName
        )
        if (syncMetaFields) {
            activity.canvasRuntime.clearError()
            previewTick++
        }
    }

    fun handleScriptPasteOrImport(candidateCode: String, explicitName: String? = null) {
        val scan = ScriptSecurityScanner.scan(candidateCode)
        if (scan.findings.isNotEmpty()) {
            pendingSecurityScanScript = Triple(candidateCode, explicitName, scan)
        } else {
            applySourceUpdate(candidateCode, syncMetaFields = true, explicitName = explicitName)
            Toast.makeText(activity, "Kode ditempel & lolos ScriptSecurityScanner", Toast.LENGTH_SHORT).show()
        }
    }

    suspend fun captureLivePreviewBitmap(): Bitmap? {
        if (isRendering || !renderReady || !exportSupported) return null
        return withContext(Dispatchers.IO) {
            runCatching {
                val captureProject = project.copy(
                    renderSettings = project.renderSettings.copy(
                        longEdge = 480,
                        quality = "medium",
                        motionBlurSamples = 1,
                        temporalSampleCount = 1
                    )
                )
                val (w, h) = captureProject.renderSettings.dimensions()
                val rgba = activity.canvasRuntime
                    .requestExportFrame(captureProject, uiState.previewFrame, livePreview = false)
                    .get(6, TimeUnit.SECONDS)
                val flipped = activity.canvasRuntime.lastExportFrameVerticalFlipped
                StudioContextAssembler.rgbaBytesToCompressedBitmap(
                    rgbaBytes = rgba,
                    width = w,
                    height = h,
                    maxEdge = 640,
                    verticalFlipped = flipped
                )
            }.getOrNull()
        }
    }

    fun applyAiProjectUpdate(
        updated: StudioProject,
        summaryId: String,
        navigateToRender: Boolean = false
    ) {
        val cleanSummary = summaryId.trim().ifBlank { "Revisi AI diterapkan" }.take(120)
        viewModel.pushAiHistory(project, cleanSummary)
        val cleanBody = app.codetovideo.studio.core.ScriptAutoSanitizer.sanitizeSourceCode(updated.sourceBody)
        val synced = updated.copy(
            sourceBody = cleanBody,
            name = ProjectMetadataParser.resolveSyncedTitle(cleanBody, updated.name)
        )
        setProject(synced, pushUndo = true)
        viewModel.setLastAiChangeSummary(cleanSummary)
        activity.canvasRuntime.clearError()
        previewTick++
        if (navigateToRender) {
            selectStudioTab(StudioTab.RENDER)
        }
    }

    fun runTwoStageAutoFix() {
        if (uiState.isAiAutoFixing) return
        val currentErr = runtimeError
        val currentBlank = blankFrameWarning
        if (currentBlank != null && currentErr == null && project.renderSettings.colorGradePreset != "none") {
            val fixed = project.copy(renderSettings = project.renderSettings.copy(colorGradePreset = "none"))
            applyAiProjectUpdate(fixed, "Color Grade diatur ke 'none' untuk pemulihan kanvas")
            Toast.makeText(activity, "Color Grade diatur ke 'none' untuk pemulihan kanvas", Toast.LENGTH_SHORT).show()
            return
        }
        viewModel.setAiAutoFixState(true, "Memeriksa penyebab error...")
        coroutineScope.launch {
            var previewBmp: Bitmap? = null
            try {
                previewBmp = if (!currentBlank.isNullOrBlank()) captureLivePreviewBitmap() else null
                val result = AiVideoDirector.autoFixRuntimeError(
                    context = activity,
                    currentProject = project,
                    runtimeError = currentErr,
                    blankFrameWarning = currentBlank,
                    previewBitmap = previewBmp,
                    onStatus = { msg -> viewModel.setAiAutoFixState(true, msg) }
                )
                applyAiProjectUpdate(result.project, result.summaryId, navigateToRender = false)
                Toast.makeText(activity, "Auto-Fix AI: ${result.summaryId}", Toast.LENGTH_SHORT).show()
            } catch (e: Exception) {
                val msg = e.message ?: "Gagal menjalankan Auto-Fix AI."
                Toast.makeText(activity, msg, Toast.LENGTH_LONG).show()
            } finally {
                val bmpToFree = previewBmp
                if (bmpToFree != null && !bmpToFree.isRecycled) {
                    runCatching { bmpToFree.recycle() }
                }
                viewModel.setAiAutoFixState(false, "")
            }
        }
    }

    fun startMp4Render(target: StudioProject, labelPrefix: String = "Merender", isDraft: Boolean = false) {
        if (isRendering || activity.renderController.isRunning()) return
        isPlaying = false
        AudioAuditionPlayer.stop()
        activity.syncedPreviewPlayer.stop()
        renderMessage = "Mempersiapkan mesin ${AppVersion.DISPLAY} & encoder MP4..."
        isRendering = true
        renderDone = 0
        renderTotal = target.renderSettings.totalFrames()
        renderStartMs = System.currentTimeMillis()
        liveRenderBitmap = null
        viewModel.updateExportState {
            ExportUiState(
                phase = ExportUiPhase.PREPARING,
                doneFrames = 0,
                totalFrames = renderTotal,
                message = renderMessage,
                isDraft = isDraft,
                isBatch = false
            )
        }
        viewModel.onExportProgressUpdated(true, 0, renderTotal, 0.0, null)
        activity.renderController.render(
            target,
            onProgress = { done, total ->
                renderDone = done
                renderTotal = total
                renderMessage = "$labelPrefix frame $done dari $total"
                val phase = if (total > 0 && done >= total) ExportUiPhase.SAVING else ExportUiPhase.RENDERING
                val elapsed = ((System.currentTimeMillis() - renderStartMs).coerceAtLeast(100L) / 1000.0)
                val fpsMeasured = if (done > 1 && elapsed > 0.2) done / elapsed else 0.0
                val eta = if (fpsMeasured > 0.1 && total > done) ((total - done) / fpsMeasured).roundToInt() else null
                viewModel.updateExportState { cur ->
                    cur.copy(phase = phase, doneFrames = done, totalFrames = total, message = renderMessage)
                }
                viewModel.onExportProgressUpdated(true, done, total, fpsMeasured, eta)
            },
            onLiveFrame = { bmp -> liveRenderBitmap = bmp },
            onComplete = { result ->
                isRendering = false
                liveRenderBitmap = null
                viewModel.onExportProgressUpdated(false, 0, renderTotal, 0.0, null)
                result.onSuccess {
                    renderMessage = "MP4 berhasil disimpan ke Movies/CodeToVideoStudio"
                    refreshGallery++
                    val masteredLufs = activity.renderController.lastMasteredLufs
                    viewModel.updateExportState { cur ->
                        cur.copy(
                            phase = ExportUiPhase.SUCCESS,
                            doneFrames = cur.totalFrames,
                            message = renderMessage,
                            lastMasteredLufs = masteredLufs
                        )
                    }
                    Toast.makeText(activity, "Video tersimpan di Galeri", Toast.LENGTH_LONG).show()
                }.onFailure { error ->
                    val msg = error.message?.takeIf { it.isNotBlank() } ?: "Render gagal."
                    val wasCancelled = msg.contains("dibatalkan", ignoreCase = true)
                    renderMessage = msg
                    viewModel.updateExportState { cur ->
                        cur.copy(
                            phase = if (wasCancelled) ExportUiPhase.CANCELLED else ExportUiPhase.FAILED,
                            message = msg
                        )
                    }
                    if (error is AudioRenderException || error.cause is AudioRenderException) {
                        viewModel.setAudioFailureMessage(msg)
                        audioFailureRetryAction = {
                            startMp4Render(target.copy(renderSettings = target.renderSettings.copy(includeAudio = false)))
                        }
                    } else {
                        Toast.makeText(activity, msg, Toast.LENGTH_LONG).show()
                    }
                }
            }
        )
    }

    fun startBatchRender(target: StudioProject) {
        if (isRendering || activity.renderController.isRunning()) return
        isPlaying = false
        AudioAuditionPlayer.stop()
        activity.syncedPreviewPlayer.stop()
        val batchAspects = listOf("9:16", "16:9")
        renderMessage = "Batch Auto-Reframe (9:16 + 16:9): mempersiapkan antrean..."
        isRendering = true
        renderDone = 0
        renderTotal = target.renderSettings.totalFrames()
        renderStartMs = System.currentTimeMillis()
        liveRenderBitmap = null
        viewModel.updateExportState {
            ExportUiState(
                phase = ExportUiPhase.PREPARING,
                doneFrames = 0,
                totalFrames = renderTotal,
                message = renderMessage,
                isBatch = true,
                isDraft = false
            )
        }
        viewModel.onExportProgressUpdated(true, 0, renderTotal, 0.0, null)
        activity.renderController.renderBatch(
            baseProject = target,
            aspects = batchAspects,
            onBatchProgress = { idx, totalB, aspect, done, total ->
                renderDone = done
                renderTotal = total
                renderMessage = "Batch [$idx/$totalB - $aspect]: frame $done / $total"
                val elapsed = ((System.currentTimeMillis() - renderStartMs).coerceAtLeast(100L) / 1000.0)
                val fpsMeasured = if (done > 1 && elapsed > 0.2) done / elapsed else 0.0
                val eta = if (fpsMeasured > 0.1 && total > done) ((total - done) / fpsMeasured).roundToInt() else null
                viewModel.updateExportState { cur ->
                    cur.copy(
                        phase = if (idx == totalB && total > 0 && done >= total) ExportUiPhase.SAVING else ExportUiPhase.RENDERING,
                        doneFrames = done,
                        totalFrames = total,
                        message = renderMessage
                    )
                }
                viewModel.onExportProgressUpdated(true, done, total, fpsMeasured, eta)
            },
            onLiveFrame = { bmp -> liveRenderBitmap = bmp },
            onComplete = { result ->
                isRendering = false
                liveRenderBitmap = null
                viewModel.onExportProgressUpdated(false, 0, renderTotal, 0.0, null)
                result.onSuccess { uris ->
                    renderMessage = "Batch Export (${uris.size} video: 9:16 & 16:9) tersimpan ke Galeri"
                    refreshGallery++
                    val masteredLufs = activity.renderController.lastMasteredLufs
                    viewModel.updateExportState { cur ->
                        cur.copy(
                            phase = ExportUiPhase.SUCCESS,
                            doneFrames = cur.totalFrames,
                            message = renderMessage,
                            lastMasteredLufs = masteredLufs
                        )
                    }
                    Toast.makeText(activity, "Batch 9:16 + 16:9 tersimpan di Galeri", Toast.LENGTH_LONG).show()
                }.onFailure { error ->
                    val msg = error.message?.takeIf { it.isNotBlank() } ?: "Batch Render gagal."
                    val wasCancelled = msg.contains("dibatalkan", ignoreCase = true)
                    renderMessage = msg
                    viewModel.updateExportState { cur ->
                        cur.copy(
                            phase = if (wasCancelled) ExportUiPhase.CANCELLED else ExportUiPhase.FAILED,
                            message = msg
                        )
                    }
                    if (error is AudioRenderException || error.cause is AudioRenderException) {
                        viewModel.setAudioFailureMessage(msg)
                        audioFailureRetryAction = {
                            startBatchRender(target.copy(renderSettings = target.renderSettings.copy(includeAudio = false)))
                        }
                    } else {
                        Toast.makeText(activity, msg, Toast.LENGTH_LONG).show()
                    }
                }
            }
        )
    }

    fun commitInspectorOverride(paramKey: String, newValue: Any?) {
        val currentRev = projectRevision
        val updated = VisualInspectorEngineV12.applyInspectorOverride(
            overridesJson = overridesJson,
            expectedProjectRevision = currentRev,
            liveProjectRevision = currentRev,
            parameterKey = paramKey,
            newValue = newValue
        )
        updated.onSuccess { nextOverrides ->
            nextOverrides.put("projectId", project.projectId)
            overridesJson = nextOverrides
            val nextRev = nextOverrides.optInt("projectRevision", currentRev + 1)
            projectRevision = nextRev
            activity.canvasRuntime.dispatchInspectorOverride(project.projectId, nextRev, nextOverrides)
            coroutineScope.launch(Dispatchers.IO) {
                runCatching {
                    val ovFile = File(modularProjectDir, "overrides.json")
                    val curSha = if (ovFile.isFile) PatchApplierV12.sha256Hex(ovFile.readBytes())
                    else PatchApplierV12.sha256Hex(ByteArray(0))
                    val preview = PatchApplierV12.previewPatch(
                        projectDir = modularProjectDir,
                        projectId = project.projectId,
                        input = app.codetovideo.studio.core.PatchInputV12.TargetedSceneUpdate(
                            targetPath = "overrides.json",
                            replacementContent = nextOverrides.toString(2),
                            expectedBaseSha256 = curSha
                        )
                    )
                    if (preview.ok) {
                        PatchApplierV12.applyPreview(
                            projectDir = modularProjectDir,
                            preview = preview,
                            userExplicitlyApproved = true,
                            undoEngine = patchUndoEngine,
                            label = "Inspector $paramKey"
                        )
                    }
                }
            }
            previewTick++
        }.onFailure { err ->
            Toast.makeText(activity, err.message ?: "Override rejected", Toast.LENGTH_SHORT).show()
        }
    }

    val importProject = rememberLauncherForActivityResult(OpenDocument()) { uri: Uri? ->
        if (uri != null) {
            coroutineScope.launch {
                val staged = withContext(Dispatchers.IO) {
                    runCatching { activity.quarantineManager.stageProjectFromUri(activity.contentResolver, uri) }
                }
                staged.onSuccess { preview ->
                    viewModel.setPendingQuarantine(preview)
                }.onFailure { err ->
                    Toast.makeText(activity, err.message ?: "Import gagal divalidasi", Toast.LENGTH_LONG).show()
                }
            }
        }
    }
    val exportProject = rememberLauncherForActivityResult(CreateDocument("application/json")) { uri: Uri? ->
        if (uri != null) {
            val snapshot = project
            coroutineScope.launch {
                val res = withContext(Dispatchers.IO) {
                    runCatching { repository.exportTo(activity.contentResolver, uri, snapshot) }
                }
                res.onSuccess { Toast.makeText(activity, "File proyek diekspor", Toast.LENGTH_SHORT).show() }
                    .onFailure { Toast.makeText(activity, it.message ?: "Export proyek gagal", Toast.LENGTH_LONG).show() }
            }
        }
    }
    val pickVoiceover = rememberLauncherForActivityResult(OpenDocument()) { uri: Uri? ->
        if (uri != null) {
            runCatching { activity.contentResolver.takePersistableUriPermission(uri, Intent.FLAG_GRANT_READ_URI_PERMISSION) }
            val name = queryDisplayName(activity, uri).take(60)
            setProject(project.copy(renderSettings = project.renderSettings.copy(voiceoverUri = uri.toString(), voiceoverName = name, includeAudio = true)), pushUndo = true)
            Toast.makeText(activity, "Track 1 (Voiceover) dipilih: $name", Toast.LENGTH_SHORT).show()
        }
    }
    val pickBgm = rememberLauncherForActivityResult(OpenDocument()) { uri: Uri? ->
        if (uri != null) {
            runCatching { activity.contentResolver.takePersistableUriPermission(uri, Intent.FLAG_GRANT_READ_URI_PERMISSION) }
            val name = queryDisplayName(activity, uri).take(60)
            setProject(project.copy(renderSettings = project.renderSettings.copy(bgmUri = uri.toString(), bgmName = name, includeAudio = true)), pushUndo = true)
            Toast.makeText(activity, "Track 2 (BGM) dipilih: $name", Toast.LENGTH_SHORT).show()
        }
    }
    val saveDocs = rememberLauncherForActivityResult(CreateDocument("text/markdown")) { uri: Uri? ->
        if (uri != null) {
            coroutineScope.launch {
                val res = withContext(Dispatchers.IO) {
                    runCatching {
                        activity.assets.open("docs/skill.md").use { input ->
                            activity.contentResolver.openOutputStream(uri, "wt")?.use { output -> input.copyTo(output) }
                                ?: throw IllegalStateException("File tujuan tidak bisa dibuka.")
                        }
                    }
                }
                res.onSuccess { Toast.makeText(activity, "SKILL.md ${AppVersion.DISPLAY} disimpan", Toast.LENGTH_SHORT).show() }
                    .onFailure { Toast.makeText(activity, it.message ?: "Gagal menyimpan SKILL.md", Toast.LENGTH_LONG).show() }
            }
        }
    }

    StudioTheme(darkTheme = !isLightTheme) {
        AmbientAuroraBackdrop(
            modifier = Modifier.fillMaxSize()
        ) {
            val palette = LocalStudioPalette.current
            Column(
                modifier = Modifier
                    .fillMaxSize()
                    .windowInsetsPadding(WindowInsets.safeDrawing)
            ) {
                CraftTopBar(
                    projectName = project.name,
                    webReady = renderReady,
                    isDark = !isLightTheme,
                    networkMode = networkMode,
                    hasPreFlightItems = preFlightPlan.items.isNotEmpty(),
                    onRenameProject = { showRenameDialog = true },
                    onToggleNetworkMode = { nextMode ->
                        NetworkModeManager.setMode(nextMode)
                        previewTick++
                        val msg = if (nextMode == NetworkMode.ONLINE) {
                            "Mode Online aktif: Pre-Flight Cloud Studio siap"
                        } else {
                            "Mode Offline aktif: Hard Kill-Switch memutus jaringan (0 byte)"
                        }
                        Toast.makeText(activity, msg, Toast.LENGTH_SHORT).show()
                        if (preFlightPlan.items.isNotEmpty()) {
                            showNetworkSheet = true
                        }
                    },
                    onOpenSecurityCenter = { showSecurityCenter = true },
                    onOpenAiSettings = { showAiSettings = true },
                    onOpenGuide = { showOnboarding = true },
                    onToggleTheme = { isLightTheme = !isLightTheme }
                )

                // Persistent Workspace Host:
                // RenderScreen (owning the SINGLE WebView instance) stays mounted across ALL 5 tabs
                // so switching between Editor | Render | Galeri | Simpan | Hub NEVER recreates or detaches WebView!
                Box(modifier = Modifier.weight(1f).fillMaxWidth()) {
                    // Persistent Render Host (zIndex 2 when active, 0 when parked underneath opaque backdrop)
                    Box(
                        modifier = Modifier
                            .fillMaxSize()
                            .zIndex(if (selectedTab == StudioTab.RENDER) 2f else 0f)
                    ) {
                        RenderScreen(
                            activity = activity,
                            project = project,
                            telemetry = uiState.telemetry,
                            isTabVisible = selectedTab == StudioTab.RENDER,
                            modularManifest = modularManifest,
                            projectRevision = projectRevision,
                            stageSelection = stageSelection,
                            overridesJson = overridesJson,
                            exportState = uiState.exportState,
                            canUndoInspector = patchUndoEngine.canUndo || uiState.canUndo,
                            activeSubTabIndex = uiState.renderSubTabIndex,
                            onSelectSubTab = { idx -> viewModel.selectRenderSubTab(idx) },
                            persistedPreviewFrame = uiState.previewFrame,
                            onPreviewFrameChanged = { f -> viewModel.setPreviewFrame(f) },
                            onDroppedFramesUpdated = { d -> viewModel.onDroppedPreviewFramesUpdated(d) },
                            preFlightPlan = preFlightPlan,
                            networkMode = networkMode,
                            onSwitchToOnline = {
                                NetworkModeManager.setMode(NetworkMode.ONLINE)
                                previewTick++
                            },
                            onOpenPreFlightSheet = { showPreFlightModal = true },
                            onOpenSecurityCenter = { showSecurityCenter = true },
                            onProjectChange = { setProject(it, pushUndo = true) },
                            runtime = activity.canvasRuntime,
                            ready = renderReady,
                            engineInitializing = engineInitializing,
                            initStageMessage = initStageMessage,
                            exportSupported = exportSupported,
                            lastUses3d = lastUses3d,
                            lastRenderMs = lastRenderMs,
                            runtimeError = runtimeError,
                            blankFrameWarning = blankFrameWarning,
                            onDismissRuntimeError = { activity.canvasRuntime.clearError() },
                            onAutoFix = { runTwoStageAutoFix() },
                            isAiAutoFixing = uiState.isAiAutoFixing,
                            aiAutoFixStatus = uiState.aiAutoFixStatus,
                            canUndoAutoFix = uiState.canUndo,
                            onUndoAutoFix = { if (viewModel.undo() != null) previewTick++ },
                            isRendering = isRendering,
                            renderDone = renderDone,
                            renderTotal = renderTotal,
                            renderStartMs = renderStartMs,
                            liveBitmap = liveRenderBitmap,
                            renderMessage = renderMessage,
                            externalRefreshTick = previewTick,
                            onPickVoiceover = { pickVoiceover.launch(arrayOf("audio/*")) },
                            onPickBgm = { pickBgm.launch(arrayOf("audio/*")) },
                            onPreview = { frameIdx, prof ->
                                activePreviewProfile = prof
                                activity.canvasRuntime.preview(project, frameIdx, prof)
                            },
                            onOpenContactSheet = {
                                isPlaying = false
                                showContactSheetModal = true
                            },
                            onCommitGizmoTransform = { objectId, mode, _, finalVal ->
                                val nextOv = JSONObject(overridesJson.toString())
                                val objects = nextOv.optJSONObject("objects") ?: JSONObject().also { nextOv.put("objects", it) }
                                val entry = objects.optJSONObject(objectId) ?: JSONObject().also { objects.put(objectId, it) }
                                entry.put(mode.lowercase(Locale.US), finalVal.toJson())
                                nextOv.put("projectId", project.projectId)
                                nextOv.put("projectRevision", projectRevision + 1)
                                overridesJson = nextOv
                                projectRevision += 1
                                coroutineScope.launch(Dispatchers.IO) {
                                    runCatching {
                                        val ovFile = File(modularProjectDir, "overrides.json")
                                        val curSha = if (ovFile.isFile) PatchApplierV12.sha256Hex(ovFile.readBytes())
                                        else PatchApplierV12.sha256Hex(ByteArray(0))
                                        val preview = PatchApplierV12.previewPatch(
                                            projectDir = modularProjectDir,
                                            projectId = project.projectId,
                                            input = app.codetovideo.studio.core.PatchInputV12.TargetedSceneUpdate(
                                                targetPath = "overrides.json",
                                                replacementContent = nextOv.toString(2),
                                                expectedBaseSha256 = curSha
                                            )
                                        )
                                        if (preview.ok) {
                                            PatchApplierV12.applyPreview(
                                                projectDir = modularProjectDir,
                                                preview = preview,
                                                userExplicitlyApproved = true,
                                                undoEngine = patchUndoEngine,
                                                label = "Gizmo $mode $objectId"
                                            )
                                        }
                                    }
                                }
                                previewTick++
                            },
                            onResetGizmoObject = { objectId ->
                                val nextOv = JSONObject(overridesJson.toString())
                                nextOv.optJSONObject("objects")?.remove(objectId)
                                nextOv.put("projectId", project.projectId)
                                nextOv.put("projectRevision", projectRevision + 1)
                                overridesJson = nextOv
                                projectRevision += 1
                                activity.canvasRuntime.dispatchInspectorOverride(project.projectId, projectRevision, nextOv)
                                activity.canvasRuntime.clearStageSelection()
                                previewTick++
                            },
                            onPreviewInspectorOverride = { key, value ->
                                val previewOv = VisualInspectorEngineV12.applyInspectorOverride(
                                    overridesJson = overridesJson,
                                    expectedProjectRevision = projectRevision,
                                    liveProjectRevision = projectRevision,
                                    parameterKey = key,
                                    newValue = value
                                ).getOrDefault(overridesJson)
                                activity.canvasRuntime.dispatchInspectorOverride(project.projectId, projectRevision, previewOv)
                            },
                            onCommitInspectorOverride = { key, value ->
                                commitInspectorOverride(key, value)
                            },
                            onResetInspectorOverrides = {
                                val clean = JSONObject()
                                    .put("projectId", project.projectId)
                                    .put("projectRevision", projectRevision + 1)
                                overridesJson = clean
                                projectRevision += 1
                                activity.canvasRuntime.dispatchInspectorOverride(project.projectId, projectRevision, clean)
                                previewTick++
                            },
                            onUndoInspector = {
                                if (patchUndoEngine.canUndo) {
                                    coroutineScope.launch {
                                        val res = withContext(Dispatchers.IO) { patchUndoEngine.undo(modularProjectDir) }
                                        if (res.ok) {
                                            modularReloadTick++
                                            previewTick++
                                        }
                                    }
                                } else {
                                    viewModel.undo()
                                }
                            },
                            onRender = { startMp4Render(project) },
                            onDraftRender = {
                                val draftProject = project.copy(
                                    name = "${project.name}_Draft480p",
                                    renderSettings = project.renderSettings.copy(longEdge = 480, quality = "medium", motionBlurSamples = 1, temporalSampleCount = 1)
                                )
                                startMp4Render(draftProject, labelPrefix = "Draft 480p", isDraft = true)
                            },
                            onBatchRender = { startBatchRender(project) },
                            onCancel = {
                                activity.renderController.cancel()
                                liveRenderBitmap = null
                                renderMessage = "Membatalkan render..."
                            }
                        )
                    }

                    // Foreground Opaque Layer for Editor, Galeri, Simpan, and Hub tabs
                    if (selectedTab != StudioTab.RENDER) {
                        AmbientAuroraBackdrop(
                            modifier = Modifier
                                .fillMaxSize()
                                .zIndex(3f)
                        ) {
                            when (selectedTab) {
                                StudioTab.EDITOR -> {
                                    Column(modifier = Modifier.fillMaxSize()) {
                                        CraftModeSwitcherBar(
                                            creatorMode = uiState.editorModeIndex == 0,
                                            showQuickReviseBtn = uiState.editorModeIndex == 1,
                                            canUndo = uiState.aiHistory.isNotEmpty() || uiState.canUndo,
                                            aiSourceMode = activeAiConfig.sourceMode,
                                            aiReady = aiReady,
                                            onModeChange = { isCreator -> viewModel.selectEditorMode(if (isCreator) 0 else 1) },
                                            onOpenAiSettings = { showAiSettings = true },
                                            onQuickRevise = { showQuickRevise = true },
                                            onUndo = {
                                                if (uiState.aiHistory.isNotEmpty()) {
                                                    if (viewModel.popAiHistory() != null) previewTick++
                                                } else if (viewModel.undo() != null) {
                                                    previewTick++
                                                }
                                            }
                                        )
                                        Box(modifier = Modifier.weight(1f).fillMaxWidth()) {
                                            if (uiState.editorModeIndex == 0) {
                                                AiCreatorScreen(
                                                    activity = activity,
                                                    project = project,
                                                    canUndo = uiState.aiHistory.isNotEmpty(),
                                                    runtimeError = runtimeError,
                                                    blankFrameWarning = blankFrameWarning,
                                                    persistedPrompt = uiState.creatorPrompt,
                                                    onPersistedPromptChange = { viewModel.updateCreatorPrompt(it) },
                                                    persistedStyle = uiState.creatorStyleKey,
                                                    onPersistedStyleChange = { viewModel.updateCreatorStyle(it) },
                                                    persistedRevisionPrompt = uiState.creatorRevisionPrompt,
                                                    onPersistedRevisionPromptChange = { viewModel.updateCreatorRevisionPrompt(it) },
                                                    onCapturePreviewBitmap = { captureLivePreviewBitmap() },
                                                    onApplyGenerated = { updated, summary ->
                                                        applyAiProjectUpdate(updated, summary, navigateToRender = true)
                                                    },
                                                    onProjectQuickChange = { setProject(it, pushUndo = true) },
                                                    onOpenTemplates = { showTemplatesModal = true },
                                                    onPickVoiceover = { pickVoiceover.launch(arrayOf("audio/*")) },
                                                    onPickBgm = { pickBgm.launch(arrayOf("audio/*")) },
                                                    onUndo = {
                                                        if (viewModel.popAiHistory() != null) previewTick++
                                                    },
                                                    onOpenSettings = { showAiSettings = true },
                                                    onSwitchToPro = { viewModel.selectEditorMode(1) },
                                                    onGoRender = { selectStudioTab(StudioTab.RENDER) }
                                                )
                                            } else {
                                                EditorProWorkspaceV125(
                                                    activity = activity,
                                                    project = project,
                                                    modularProjectDir = modularProjectDir,
                                                    modularManifest = modularManifest,
                                                    undoEngine = patchUndoEngine,
                                                    runtimeError = runtimeError,
                                                    isAiAutoFixing = uiState.isAiAutoFixing,
                                                    aiAutoFixStatus = uiState.aiAutoFixStatus,
                                                    openAiPatchTick = proOpenAiPatchTick,
                                                    canUndoProject = uiState.canUndo,
                                                    canRedoProject = uiState.canRedo,
                                                    onUndoProject = { if (viewModel.undo() != null) previewTick++ },
                                                    onRedoProject = { if (viewModel.redo() != null) previewTick++ },
                                                    onSourceChange = { nextCode ->
                                                        applySourceUpdate(nextCode, syncMetaFields = false, pushUndo = true)
                                                    },
                                                    onPasteScript = { candidate ->
                                                        handleScriptPasteOrImport(candidate)
                                                    },
                                                    onApplyAndPreview = { candidateCode ->
                                                        val scan = ScriptSecurityScanner.scan(candidateCode)
                                                        if (scan.findings.isNotEmpty()) {
                                                            pendingSecurityScanScript = Triple(candidateCode, null, scan)
                                                            false
                                                        } else {
                                                            applySourceUpdate(candidateCode, syncMetaFields = true, pushUndo = true)
                                                            selectStudioTab(StudioTab.RENDER)
                                                            true
                                                        }
                                                    },
                                                    onModularFilesMutated = {
                                                        modularReloadTick++
                                                        previewTick++
                                                    },
                                                    onRuntimeModeChange = { nextMode ->
                                                        setProject(project.copy(renderSettings = project.renderSettings.copy(runtimeMode = nextMode)), pushUndo = true)
                                                        previewTick++
                                                    },
                                                    onOpenTemplates = { showTemplatesModal = true },
                                                    onOpenWizard = { showPromptWizard = true },
                                                    onOpenMediaVault = { showMediaManager = true },
                                                    onImportProject = { importProject.launch(arrayOf("application/json", "text/json")) },
                                                    onExportProject = { exportProject.launch("${project.name.replace(Regex("[^A-Za-z0-9_-]"), "_")}.json") },
                                                    onOpenPropsAndAudio = { showPropsAudioSheet = true },
                                                    onOpenSfxStudio = { showSfxStudioModal = true },
                                                    onOpenAiAssistant = { showQuickRevise = true },
                                                    onAutoFix = { runTwoStageAutoFix() }
                                                )
                                            }
                                        }
                                    }
                                }

                                StudioTab.GALLERY -> GalleryScreen(
                                    activity = activity,
                                    keyRefresh = refreshGallery,
                                    onGoEditor = { selectStudioTab(StudioTab.EDITOR) },
                                    onShare = { video ->
                                        runCatching {
                                            val intent = Intent(Intent.ACTION_SEND).apply {
                                                type = "video/mp4"
                                                putExtra(Intent.EXTRA_STREAM, video.uri)
                                                addFlags(Intent.FLAG_GRANT_READ_URI_PERMISSION)
                                            }
                                            activity.startActivity(Intent.createChooser(intent, "Bagikan video"))
                                        }.onFailure {
                                            Toast.makeText(activity, it.message ?: "Gagal membagikan video", Toast.LENGTH_LONG).show()
                                        }
                                    },
                                    onRename = { video, newName ->
                                        runCatching {
                                            GalleryRepository(activity).rename(video.uri, newName)
                                            refreshGallery++
                                            Toast.makeText(activity, "Nama video diubah", Toast.LENGTH_SHORT).show()
                                        }.onFailure { Toast.makeText(activity, it.message ?: "Gagal mengubah nama", Toast.LENGTH_LONG).show() }
                                    },
                                    onDelete = { video ->
                                        runCatching {
                                            GalleryRepository(activity).delete(video.uri)
                                            refreshGallery++
                                            Toast.makeText(activity, "Video dihapus dari Galeri", Toast.LENGTH_SHORT).show()
                                        }.onFailure { Toast.makeText(activity, it.message ?: "Hapus gagal", Toast.LENGTH_LONG).show() }
                                    }
                                )

                                StudioTab.PROJECTS -> ProjectsScreen(
                                    activity = activity,
                                    keyRefresh = refreshProjects,
                                    currentProject = project,
                                    currentProjectId = project.projectId,
                                    onOpen = { opened ->
                                        setProject(opened.copy(name = ProjectMetadataParser.resolveSyncedTitle(opened.sourceBody, opened.name)))
                                        previewTick++
                                        selectStudioTab(StudioTab.RENDER)
                                    },
                                    onOpenFromCloud = { cloudProj ->
                                        runCatching {
                                            val synced = cloudProj.copy(name = ProjectMetadataParser.resolveSyncedTitle(cloudProj.sourceBody, cloudProj.name))
                                            val saved = repository.save(synced)
                                            setProject(saved, pushUndo = true)
                                            viewModel.notifyProjectsChanged()
                                            activity.canvasRuntime.clearError()
                                            previewTick++
                                            selectStudioTab(StudioTab.RENDER)
                                        }.onFailure { err ->
                                            Toast.makeText(activity, err.message ?: "Gagal membuka proyek dari Cloud.", Toast.LENGTH_LONG).show()
                                        }
                                    },
                                    onNew = {
                                        runCatching {
                                            val fresh = StudioProject(name = "Proyek Studio ${AppVersion.DISPLAY}")
                                            setProject(repository.save(fresh))
                                            viewModel.notifyProjectsChanged()
                                            previewTick++
                                            selectStudioTab(StudioTab.EDITOR)
                                        }.onFailure { err ->
                                            Toast.makeText(activity, err.message ?: "Gagal membuat proyek baru.", Toast.LENGTH_LONG).show()
                                        }
                                    },
                                    onDuplicate = { item ->
                                        runCatching {
                                            repository.duplicate(item)
                                            viewModel.notifyProjectsChanged()
                                            Toast.makeText(activity, "Proyek diduplikat", Toast.LENGTH_SHORT).show()
                                        }.onFailure { err ->
                                            Toast.makeText(activity, err.message ?: "Gagal menduplikat proyek.", Toast.LENGTH_LONG).show()
                                        }
                                    },
                                    onRename = { item, name ->
                                        runCatching {
                                            val updated = repository.save(item.copy(name = name.take(80)))
                                            if (item.projectId == project.projectId) setProject(updated)
                                            viewModel.notifyProjectsChanged()
                                        }.onFailure { err ->
                                            Toast.makeText(activity, err.message ?: "Gagal mengubah nama proyek.", Toast.LENGTH_LONG).show()
                                        }
                                    },
                                    onDelete = { item ->
                                        runCatching {
                                            repository.delete(item.projectId)
                                            if (item.projectId == project.projectId) setProject(repository.loadOrCreate())
                                            viewModel.notifyProjectsChanged()
                                            Toast.makeText(activity, "Proyek dihapus", Toast.LENGTH_SHORT).show()
                                        }.onFailure { err ->
                                            Toast.makeText(activity, err.message ?: "Gagal menghapus proyek.", Toast.LENGTH_LONG).show()
                                        }
                                    },
                                    onImport = { importProject.launch(arrayOf("application/json", "text/json")) },
                                    onExportCurrent = { exportProject.launch("${project.name.replace(Regex("[^A-Za-z0-9_-]"), "_")}.json") }
                                )

                                StudioTab.HUB -> StudioHubScreen(
                                    activity = activity,
                                    defaultDurationSec = project.renderSettings.durationSeconds,
                                    defaultAspect = project.renderSettings.aspect,
                                    onLoadDemo = { demoTitle, demoScript ->
                                        val updatedDemo = viewModel.applySourceUpdate(demoScript, syncMetaFields = true, explicitName = demoTitle)
                                        setProject(updatedDemo.copy(renderSettings = updatedDemo.renderSettings.copy(runtimeMode = "auto")))
                                        activity.canvasRuntime.clearError()
                                        previewTick++
                                        selectStudioTab(StudioTab.RENDER)
                                        Toast.makeText(activity, "Demo '$demoTitle' dimuat ke Render", Toast.LENGTH_SHORT).show()
                                    },
                                    onSaveDocs = { saveDocs.launch("render-video-code-skill-${AppVersion.DISPLAY}.md") }
                                )

                                StudioTab.RENDER -> Unit
                            }
                        }
                    }
                }
            }

            // Mandatory AI Safety Net: floating Liquid Glass Undo bar ("Revisi AI Diterapkan • [Urungkan]")
            val lastAiSummary = uiState.lastAiChangeSummary
            if (!lastAiSummary.isNullOrBlank() && uiState.aiHistory.isNotEmpty()) {
                val pUndo = LocalStudioPalette.current
                Row(
                    modifier = Modifier
                        .align(Alignment.BottomCenter)
                        .navigationBarsPadding()
                        .padding(start = 14.dp, end = 14.dp, bottom = 78.dp)
                        .zIndex(9f)
                        .liquidGlass(cornerRadius = 18.dp, strong = true, accentTint = pUndo.readyGreen)
                        .padding(horizontal = 12.dp, vertical = 8.dp)
                        .testTag("ai_undo_floating_bar"),
                    verticalAlignment = Alignment.CenterVertically,
                    horizontalArrangement = Arrangement.spacedBy(8.dp)
                ) {
                    StudioIcon(CraftIcon.WAND, tint = pUndo.readyGreen, size = 15.dp)
                    Column(modifier = Modifier.weight(1f)) {
                        Text(
                            text = "Revisi AI Diterapkan",
                            color = pUndo.textPrimary,
                            fontSize = 11.5.sp,
                            fontWeight = FontWeight.Bold,
                            fontFamily = StudioSansFamily,
                            maxLines = 1,
                            overflow = TextOverflow.Ellipsis
                        )
                        Text(
                            text = lastAiSummary,
                            color = pUndo.textSecondary,
                            fontSize = 10.sp,
                            fontFamily = StudioSansFamily,
                            maxLines = 1,
                            overflow = TextOverflow.Ellipsis
                        )
                    }
                    Box(
                        modifier = Modifier
                            .clip(RoundedCornerShape(10.dp))
                            .background(pUndo.accent)
                            .clickable {
                                if (viewModel.popAiHistory() != null) {
                                    activity.canvasRuntime.clearError()
                                    previewTick++
                                    Toast.makeText(activity, "Revisi AI dibatalkan", Toast.LENGTH_SHORT).show()
                                }
                            }
                            .padding(horizontal = 10.dp, vertical = 6.dp)
                            .testTag("ai_undo_floating_btn")
                    ) {
                        Text(
                            text = "Urungkan",
                            color = pUndo.onAccent,
                            fontSize = 11.sp,
                            fontWeight = FontWeight.Bold,
                            fontFamily = StudioSansFamily,
                            maxLines = 1,
                            softWrap = false
                        )
                    }
                    Box(
                        modifier = Modifier
                            .size(28.dp)
                            .clip(CircleShape)
                            .background(pUndo.surfaceTier2)
                            .clickable { viewModel.setLastAiChangeSummary(null) }
                            .testTag("ai_undo_dismiss_btn"),
                        contentAlignment = Alignment.Center
                    ) {
                        StudioIcon(CraftIcon.CLOSE, tint = pUndo.textSecondary, size = 12.dp)
                    }
                }
            }

            // Familiar 5-Tab Indonesian Liquid Glass Bottom Navigation (Editor | Render | Galeri | Simpan | Hub)
            CraftBottomNavBar(
                selectedTab = selectedTab,
                onSelect = { tab -> selectStudioTab(tab) },
                modifier = Modifier
                    .align(Alignment.BottomCenter)
                    .zIndex(10f)
            )

            // Phase 5 Modals: 9-Frame Contact Sheet Audit, Audio & Properti Skrip Sheet, SFX Studio
            if (showContactSheetModal) {
                AetherContactSheetModal(
                    activity = activity,
                    project = project,
                    runtime = activity.canvasRuntime,
                    activePreviewFrame = uiState.previewFrame,
                    activePreviewProfile = activePreviewProfile,
                    linterWarnings = linterWarnings,
                    onApplyVisualFixes = { updated, summary ->
                        applyAiProjectUpdate(updated, summary, navigateToRender = false)
                        showContactSheetModal = false
                        Toast.makeText(activity, "Perbaikan Visual AI diterapkan", Toast.LENGTH_SHORT).show()
                    },
                    onDismiss = { showContactSheetModal = false }
                )
            }
            if (showPropsAudioSheet) {
                val pProps = LocalStudioPalette.current
                val parsedMetaSheet = remember(project.sourceBody) {
                    runCatching { ProjectMetadataParser.parse(project.sourceBody) }.getOrNull()
                }
                val effAudioSheet = remember(project.audioCueOverrides, project.renderSettings.ambiencePreset, project.renderSettings.bgmPreset, parsedMetaSheet) {
                    project.effectiveAudioConfig(parsedMetaSheet)
                }
                AlertDialog(
                    onDismissRequest = { showPropsAudioSheet = false },
                    containerColor = pProps.modalSurface,
                    title = {
                        Text(
                            text = "Audio & Properti Skrip",
                            color = pProps.textPrimary,
                            fontFamily = StudioSansFamily,
                            fontWeight = FontWeight.Bold,
                            fontSize = 15.5.sp
                        )
                    },
                    text = {
                        Column(
                            modifier = Modifier
                                .fillMaxWidth()
                                .heightIn(max = 420.dp)
                                .verticalScroll(rememberScrollState()),
                            verticalArrangement = Arrangement.spacedBy(10.dp)
                        ) {
                            Text(
                                text = "Properti Dinamis (${parsedMetaSheet?.props?.size ?: 0})",
                                color = pProps.accent,
                                fontFamily = StudioSansFamily,
                                fontWeight = FontWeight.Bold,
                                fontSize = 12.sp
                            )
                            val propsList = parsedMetaSheet?.props.orEmpty()
                            if (propsList.isEmpty()) {
                                Text(
                                    text = "Skrip ini belum mendeklarasikan properti di /*<studio-meta>*/.",
                                    color = pProps.textSecondary,
                                    fontSize = 11.5.sp
                                )
                            } else {
                                propsList.forEach { prop ->
                                    val curVal = project.propsValues[prop.key] ?: prop.defaultValue
                                    OutlinedTextField(
                                        value = curVal,
                                        onValueChange = { next ->
                                            setProject(project.copy(propsValues = project.propsValues + (prop.key to next.take(256))), pushUndo = false)
                                        },
                                        singleLine = true,
                                        label = { Text(prop.label) },
                                        modifier = Modifier.fillMaxWidth()
                                    )
                                }
                            }
                            Text(
                                text = "Ringkasan Audio Skrip",
                                color = pProps.accent,
                                fontFamily = StudioSansFamily,
                                fontWeight = FontWeight.Bold,
                                fontSize = 12.sp
                            )
                            Text(
                                text = "Ambience: ${effAudioSheet.ambience} • BGM: ${effAudioSheet.bgmPreset} • ${effAudioSheet.cues.size} pin SFX",
                                color = pProps.textSecondary,
                                fontFamily = StudioMonoFamily,
                                fontSize = 11.sp
                            )
                        }
                    },
                    confirmButton = {
                        TextButton(onClick = {
                            showPropsAudioSheet = false
                            selectStudioTab(StudioTab.RENDER)
                            viewModel.selectRenderSubTab(1)
                        }) {
                            Text("Buka Mixer Audio", color = pProps.accent, fontWeight = FontWeight.Bold)
                        }
                    },
                    dismissButton = {
                        TextButton(onClick = { showPropsAudioSheet = false }) {
                            Text("Tutup", color = pProps.textSecondary)
                        }
                    }
                )
            }
            if (showSfxStudioModal) {
                SfxStudioManagerDialog(
                    activity = activity,
                    isLight = isLightTheme,
                    onDismiss = { showSfxStudioModal = false },
                    onPickSfxId = { sfxId ->
                        val fpsCur = project.renderSettings.fps.coerceAtLeast(1)
                        val existing = project.audioCueOverrides
                            ?: runCatching { ProjectMetadataParser.parse(project.sourceBody).audio.cues }.getOrDefault(emptyList())
                        val nextCue = AudioCue(
                            atSeconds = uiState.previewFrame.toDouble() / fpsCur.toDouble(),
                            sfx = sfxId
                        )
                        setProject(project.copy(audioCueOverrides = existing + nextCue), pushUndo = true)
                        showSfxStudioModal = false
                        Toast.makeText(activity, "SFX '$sfxId' added at frame ${uiState.previewFrame}", Toast.LENGTH_SHORT).show()
                    }
                )
            }

            // Modals & Overlays
            if (showTemplatesModal) {
                TemplatesPickerDialog(
                    onPick = { title, code, dur, grade, bgm ->
                        val updatedTpl = viewModel.applySourceUpdate(code, syncMetaFields = true, explicitName = title)
                        setProject(
                            updatedTpl.copy(
                                renderSettings = updatedTpl.renderSettings.copy(
                                    durationSeconds = dur,
                                    colorGradePreset = grade,
                                    bgmPreset = bgm,
                                    runtimeMode = "auto"
                                )
                            )
                        )
                        activity.canvasRuntime.clearError()
                        previewTick++
                        showTemplatesModal = false
                        Toast.makeText(activity, "Template '$title' dimuat", Toast.LENGTH_SHORT).show()
                    },
                    onDismiss = { showTemplatesModal = false }
                )
            }

            if (showQuickRevise) {
                AiQuickReviseOverlay(
                    activity = activity,
                    project = project,
                    runtimeError = runtimeError,
                    blankFrameWarning = blankFrameWarning,
                    aiHistoryLabels = uiState.aiHistoryLabels,
                    onRestoreHistoryAt = { idx ->
                        if (viewModel.restoreAiHistoryAt(idx) != null) {
                            activity.canvasRuntime.clearError()
                            previewTick++
                            showQuickRevise = false
                            Toast.makeText(activity, "Versi skrip sebelumnya dipulihkan", Toast.LENGTH_SHORT).show()
                        }
                    },
                    onOpenAiPatchModal = {
                        showQuickRevise = false
                        selectStudioTab(StudioTab.EDITOR)
                        viewModel.selectEditorMode(1)
                        proOpenAiPatchTick++
                    },
                    onCapturePreviewBitmap = { captureLivePreviewBitmap() },
                    onDismiss = { showQuickRevise = false },
                    onOpenSettings = { showQuickRevise = false; showAiSettings = true },
                    onRevised = { updated, summary ->
                        applyAiProjectUpdate(updated, summary, navigateToRender = false)
                        showQuickRevise = false
                    }
                )
            }
            if (showAiSettings) {
                AiSettingsOverlay(
                    activity = activity,
                    onDismiss = { showAiSettings = false }
                )
            }
            if (showMediaManager) {
                MediaAssetManagerDialog(
                    activity = activity,
                    onAssetsChanged = { previewTick++ },
                    onApplyDkvPalette = { pal ->
                        val nextProps = project.propsValues.toMutableMap()
                        val metaProps = runCatching { ProjectMetadataParser.parse(project.sourceBody).props.map { it.key } }
                            .getOrDefault(emptyList())
                        fun setIfPresentOrDefault(keys: List<String>, value: String, fallbackKey: String) {
                            val matched = keys.filter { k -> metaProps.any { it.equals(k, ignoreCase = true) } }
                            if (matched.isNotEmpty()) {
                                matched.forEach { k ->
                                    val exactKey = metaProps.first { it.equals(k, ignoreCase = true) }
                                    nextProps[exactKey] = value
                                }
                            } else {
                                nextProps[fallbackKey] = value
                            }
                        }
                        setIfPresentOrDefault(listOf("canvas60", "bgColor", "bg", "backgroundColor"), pal.canvas60, "bgColor")
                        setIfPresentOrDefault(listOf("surface30", "surfaceColor", "plinthColor", "cardColor", "secondaryColor"), pal.surface30, "surface30")
                        setIfPresentOrDefault(listOf("accent10", "accentColor", "accent", "primaryColor", "goldColor"), pal.accent10, "accent")
                        setIfPresentOrDefault(listOf("inkText", "textColor", "inkColor", "fgColor"), pal.inkText, "inkText")
                        val updatedBody = ProjectMetadataParser.writeBackMetadata(
                            source = project.sourceBody,
                            propsDefaultsOverride = nextProps
                        )
                        setProject(project.copy(propsValues = nextProps, sourceBody = updatedBody), pushUndo = true)
                        previewTick++
                    },
                    onDismiss = { showMediaManager = false }
                )
            }
            if (showPromptWizard) {
                VisualPromptWizardDialog(
                    activity = activity,
                    defaultDurationSec = project.renderSettings.durationSeconds,
                    defaultAspect = project.renderSettings.aspect,
                    onDismiss = { showPromptWizard = false }
                )
            }
            // Non-Blocking In-Window Onboarding Overlay (eliminates AlertDialog/DialogWindow WebGL2 black-screen bug)
            StudioOnboardingOverlayV125(
                visible = showOnboarding,
                onStartCreating = { dontShowAgain ->
                    if (dontShowAgain) {
                        prefs.edit()
                            .putBoolean("ctv_v125_onboarding_seen", true)
                            .putBoolean("ctv_v50_onboarding_seen", true)
                            .apply()
                    }
                    showOnboarding = false
                    if (selectedTab == StudioTab.RENDER) {
                        previewTick++
                    }
                },
                modifier = Modifier.zIndex(20f)
            )
            if (showSecurityCenter) {
                SecurityCenterModal(
                    activity = activity,
                    project = project,
                    onProjectUpdated = { updated ->
                        setProject(updated, pushUndo = true)
                        previewTick++
                    },
                    onOpenPreFlightSheet = { showPreFlightModal = true },
                    onOpenAiSettings = { showAiSettings = true },
                    onDismiss = { showSecurityCenter = false }
                )
            }
            if (showPreFlightModal) {
                PreFlightApprovalModal(
                    activity = activity,
                    project = project,
                    onProjectUpdated = { updated ->
                        setProject(updated, pushUndo = true)
                        previewTick++
                    },
                    onOpenSecurityCenter = { showSecurityCenter = true },
                    onDismiss = { showPreFlightModal = false }
                )
            }
            uiState.pendingQuarantine?.let { staged ->
                ImportQuarantineBottomSheet(
                    preview = staged,
                    onConfirm = { useSanitized ->
                        coroutineScope.launch {
                            val res = withContext(Dispatchers.IO) {
                                runCatching {
                                    activity.quarantineManager.confirmProjectImport(
                                        token = staged.token,
                                        repository = repository,
                                        useSanitizedScript = useSanitized
                                    )
                                }
                            }
                            viewModel.setPendingQuarantine(null)
                            res.onSuccess { committed ->
                                setProject(committed.project)
                                selectStudioTab(StudioTab.EDITOR)
                                viewModel.selectEditorMode(1)
                                previewTick++
                                Toast.makeText(activity, "Proyek terverifikasi & berhasil diimpor", Toast.LENGTH_SHORT).show()
                            }.onFailure { err ->
                                Toast.makeText(activity, err.message ?: "Gagal menerapkan impor proyek", Toast.LENGTH_LONG).show()
                            }
                        }
                    },
                    onCancel = {
                        activity.quarantineManager.cancelImport(staged.token)
                        viewModel.setPendingQuarantine(null)
                        Toast.makeText(activity, "Impor dibatalkan & file karantina dihapus", Toast.LENGTH_SHORT).show()
                    }
                )
            }
            if (showNetworkSheet) {
                val pSheet = LocalStudioPalette.current
                AlertDialog(
                    onDismissRequest = { showNetworkSheet = false },
                    containerColor = pSheet.modalSurface,
                    title = {
                        Text(
                            text = "Mode Jaringan & Pre-Flight",
                            color = pSheet.textPrimary,
                            fontWeight = FontWeight.Bold,
                            fontSize = 15.5.sp,
                            fontFamily = StudioSansFamily
                        )
                    },
                    text = {
                        Column(verticalArrangement = Arrangement.spacedBy(10.dp)) {
                            HybridPreFlightBannerCard(
                                plan = preFlightPlan,
                                networkMode = networkMode,
                                onSwitchToOnline = {
                                    NetworkModeManager.setMode(NetworkMode.ONLINE)
                                    previewTick++
                                },
                                onOpenPreFlightSheet = {
                                    showNetworkSheet = false
                                    showPreFlightModal = true
                                },
                                onOpenSecurityCenter = {
                                    showNetworkSheet = false
                                    showSecurityCenter = true
                                }
                            )
                        }
                    },
                    confirmButton = {
                        TextButton(onClick = { showNetworkSheet = false }) {
                            Text("Tutup", color = pSheet.accent, fontWeight = FontWeight.Bold)
                        }
                    }
                )
            }
            if (audioFailureMessage != null) {
                val pAudioErr = LocalStudioPalette.current
                val detailMsg = audioFailureMessage.orEmpty()
                val retryCallback = audioFailureRetryAction
                AlertDialog(
                    onDismissRequest = {
                        viewModel.setAudioFailureMessage(null)
                        audioFailureRetryAction = null
                    },
                    containerColor = pAudioErr.modalSurface,
                    title = {
                        Text(
                            text = "Gagal Merender Audio",
                            color = pAudioErr.textPrimary,
                            fontWeight = FontWeight.Bold,
                            fontSize = 15.5.sp,
                            fontFamily = StudioSansFamily
                        )
                    },
                    text = {
                        Column(verticalArrangement = Arrangement.spacedBy(8.dp)) {
                            Text(
                                text = detailMsg,
                                color = pAudioErr.textSecondary,
                                fontSize = 13.sp,
                                fontFamily = StudioSansFamily
                            )
                            Text(
                                text = "Ekspor dihentikan agar video tidak tersimpan bisu secara diam-diam. Anda dapat mencoba ulang tanpa trek audio.",
                                color = pAudioErr.textMuted,
                                fontSize = 12.sp,
                                fontFamily = StudioSansFamily
                            )
                        }
                    },
                    confirmButton = {
                        TextButton(
                            onClick = {
                                viewModel.setAudioFailureMessage(null)
                                audioFailureRetryAction = null
                                retryCallback?.invoke()
                            },
                            modifier = Modifier
                                .heightIn(min = 48.dp)
                                .testTag("retry_video_only_button")
                        ) {
                            Text(
                                text = "Retry Video-Only",
                                color = pAudioErr.accent,
                                fontWeight = FontWeight.Bold,
                                fontFamily = StudioSansFamily
                            )
                        }
                    },
                    dismissButton = {
                        TextButton(
                            onClick = {
                                viewModel.setAudioFailureMessage(null)
                                audioFailureRetryAction = null
                            },
                            modifier = Modifier
                                .heightIn(min = 48.dp)
                                .testTag("dismiss_audio_error_button")
                        ) {
                            Text(
                                text = "Tutup",
                                color = pAudioErr.textSecondary,
                                fontWeight = FontWeight.Medium,
                                fontFamily = StudioSansFamily
                            )
                        }
                    }
                )
            }
            if (showRenameDialog) {
                val pRename = LocalStudioPalette.current
                var draftName by remember(project.name) { mutableStateOf(project.name) }
                AlertDialog(
                    onDismissRequest = { showRenameDialog = false },
                    containerColor = pRename.modalSurface,
                    title = {
                        Text(
                            text = "Ubah Nama Proyek",
                            color = pRename.textPrimary,
                            fontWeight = FontWeight.Bold,
                            fontSize = 15.5.sp,
                            fontFamily = StudioSansFamily
                        )
                    },
                    text = {
                        OutlinedTextField(
                            value = draftName,
                            onValueChange = { draftName = it.take(80) },
                            singleLine = true,
                            label = { Text("Nama Proyek") },
                            colors = OutlinedTextFieldDefaults.colors(
                                focusedBorderColor = pRename.accent,
                                unfocusedBorderColor = pRename.hairlineBorder,
                                focusedTextColor = pRename.textPrimary,
                                unfocusedTextColor = pRename.textPrimary
                            ),
                            modifier = Modifier.fillMaxWidth()
                        )
                    },
                    confirmButton = {
                        TextButton(onClick = {
                            val clean = draftName.trim().ifBlank { project.name }
                            setProject(project.copy(name = clean), pushUndo = true)
                            showRenameDialog = false
                        }) {
                            Text("Simpan", color = pRename.accent, fontWeight = FontWeight.Bold)
                        }
                    },
                    dismissButton = {
                        TextButton(onClick = { showRenameDialog = false }) {
                            Text("Batal", color = pRename.textSecondary)
                        }
                    }
                )
            }
            pendingSecurityScanScript?.let { (rawCode, explicitTitle, scanResult) ->
                ScriptSecurityScanModal(
                    rawScript = rawCode,
                    scanResult = scanResult,
                    onApplySanitized = { sanitizedCode ->
                        pendingSecurityScanScript = null
                        applySourceUpdate(sanitizedCode, syncMetaFields = true, explicitName = explicitTitle)
                        Toast.makeText(
                            activity,
                            "Skrip disanitasi (${scanResult.findings.size} pola berbahaya dinetralkan)",
                            Toast.LENGTH_SHORT
                        ).show()
                    },
                    onApplyOriginalSandboxed = { originalCode ->
                        pendingSecurityScanScript = null
                        applySourceUpdate(originalCode, syncMetaFields = true, explicitName = explicitTitle)
                        Toast.makeText(
                            activity,
                            "Skrip ditempel dalam isolasi Zero-Trust WebView Sandbox",
                            Toast.LENGTH_SHORT
                        ).show()
                    },
                    onCancel = { pendingSecurityScanScript = null }
                )
            }
        }
    }
}

@OptIn(ExperimentalLayoutApi::class)
@Composable
private fun EditorScreen(
    activity: MainActivity,
    project: StudioProject,
    preFlightPlan: PreFlightPlan,
    networkMode: NetworkMode,
    onSwitchToOnline: () -> Unit,
    onOpenPreFlightSheet: () -> Unit,
    onOpenSecurityCenter: () -> Unit,
    runtimeError: RuntimeErrorInfo?,
    blankFrameWarning: String?,
    canUndo: Boolean,
    canRedo: Boolean,
    onUndo: () -> Unit,
    onRedo: () -> Unit,
    onDismissRuntimeError: () -> Unit,
    onAutoFix: () -> Unit,
    onOpenTemplates: () -> Unit,
    onOpenMedia: () -> Unit,
    onOpenWizard: () -> Unit,
    onPasteWithSecurityCheck: (String) -> Unit,
    onSourceEdited: (String, Boolean) -> Unit,
    onProjectChange: (StudioProject) -> Unit,
    onGoRender: () -> Unit = {},
    onImport: () -> Unit,
    onExport: () -> Unit
) {
    val p = LocalStudioPalette.current
    val clipboard = LocalClipboardManager.current
    val parsed = remember(project.sourceBody) { runCatching { ProjectMetadataParser.parse(project.sourceBody) } }
    val health = remember(project.sourceBody, project.renderSettings.runtimeMode) {
        ScriptHealthValidator.validate(project.sourceBody, project.renderSettings.runtimeMode)
    }
    val compMeta = remember(project.sourceBody) {
        app.codetovideo.studio.core.ScriptAutoSanitizer.extractRemotionCompositionMeta(project.sourceBody)
    }

    var showAudition by remember { mutableStateOf(false) }
    var showHealthDialog by remember { mutableStateOf(false) }
    var showEnginePickerDialog by remember { mutableStateOf(false) }
    var showFindBar by remember { mutableStateOf(false) }
    var findQuery by remember { mutableStateOf("") }
    var showSnippetBar by remember { mutableStateOf(false) }
    var showInspectorSection by remember { mutableStateOf(false) }

    val lineCount = remember(project.sourceBody) { project.sourceBody.count { it == '\n' } + 1 }
    val matchLines = remember(project.sourceBody, findQuery) {
        val q = findQuery.trim()
        if (q.isEmpty()) emptyList()
        else project.sourceBody.lines().mapIndexedNotNull { idx, line ->
            val lnNum = idx + 1
            val asLineNum = q.toIntOrNull()
            if (asLineNum != null && lnNum == asLineNum) lnNum to line.trim()
            else if (line.contains(q, ignoreCase = true)) lnNum to line.trim()
            else null
        }.take(6)
    }

    val snippets = remember {
        listOf(
            "online.v9" to "\nonline.drawPhoto(ctx, \"hero_bg\", safe.x, safe.y, safe.w, 420 * S, { radius: 24 * S, fit: \"cover\" });\nonline.drawIcon(ctx, \"lucide:sparkles\", safe.x + 24 * S, safe.y + 24 * S, 48 * S, \"#FFFFFF\");\nctx.font = online.fontSpec(56 * S, \"Syne\", 700);\n",
            "dkv.art" to "\nconst grid = dkv.art.goldenGrid(W, H);\ndkv.art.drawTactileSubstrate(ctx, W, H, { preset: \"museum_rag\", grain: 0.04 });\ndkv.type.drawMaskedHeadline(ctx, \"THE GOLDEN RATIO\", grid.marginX, grid.phiTopY, { size: 76 * S, progress: p });\n",
            "ui.safeRect" to "\nconst safe = ui.safeRect(W, H);\n",
            "rm.fx" to "\nrm.transitionSeries([\n  { durationInSeconds: 3, transition: \"kineticSplit\", transitionFrames: 14, render: (sc) => { ctx.fillStyle = \"#0B0D11\"; ctx.fillRect(0, 0, W, H); } },\n  { durationInSeconds: 3, render: (sc) => { ctx.fillStyle = \"#F6F7F9\"; ctx.fillRect(0, 0, W, H); } }\n]);\n",
            "cam2D" to "\nconst camState = cam2D.follow(W * 0.5, H * 0.5, 1.25, 0.85);\nctx.save();\ncam2D.apply(ctx, camState);\n// Gambar objek di sini\nctx.restore();\n",
            "studio3D" to "\nconst sc = studio3D.createScene({ mode: \"pbr\", lightingPreset: \"apple_keynote\", shadows: true });\nstudio3D.online.setHDRI(sc, \"studio_small_09\", { exposure: 1.1 });\nsc.renderTo(ctx);\n",
            "audio.react" to "\nconst vo = audio.react.vo(frame);\nconst bgm = audio.react.bgm(frame);\nconst beat = rm.beatSpring(frame, { base: 1, intensity: 0.16 });\n",
            "assets" to "\nassets.drawImage(ctx, \"logo\", safe.x, safe.y, 260 * S, 260 * S, { radius: 20 * S, fit: \"cover\" });\n"
        )
    }

    data class EngineModeOption(val key: String, val title: String, val desc: String)
    val runtimeModesList = remember {
        listOf(
            EngineModeOption("auto", "Auto (Omni-Router Pintar)", "Mendeteksi otomatis format kode (Studio 2D/3D, Remotion TSX, HTML/SVG, p5.js, atau GLSL)."),
            EngineModeOption("studio-v6", "Studio Native 2D / 3D (${AppVersion.DISPLAY})", "Engine kanvas 2D DKV Masterpiece, ui.affiliate, rm.fx, dan WebGL2 studio3D."),
            EngineModeOption("remotion-native", "Remotion React / TSX", "Komponen React JSX/TSX dengan useCurrentFrame(), spring(), interpolate(), dan <Sequence>."),
            EngineModeOption("html-sandbox", "HTML / CSS / SVG Sandbox", "Dokumen HTML5, animasi CSS @keyframes, Tailwind, dan SVG vektor deterministik."),
            EngineModeOption("web-creative", "Three.js / GSAP Creative", "Scene Three.js murni atau timeline GSAP dengan kontrol waktu tervirtualisasi."),
            EngineModeOption("p5-native", "p5.js Generative Sketch", "Sketsa kreatif setup() dan draw() p5.js tersinkronisasi per frame."),
            EngineModeOption("glsl-shader", "GLSL Fragment Shader", "Shadertoy mainImage(out vec4 fragColor, in vec2 fragCoord) dengan iTime & iResolution.")
        )
    }

    PageColumn {
        CraftPanel {
            // Header Row 1: Single-line SOURCE.JS + Authoritative Health Badge (Static + Live Runtime Truth)
            Row(
                modifier = Modifier.fillMaxWidth(),
                verticalAlignment = Alignment.CenterVertically,
                horizontalArrangement = Arrangement.spacedBy(8.dp)
            ) {
                Row(
                    verticalAlignment = Alignment.CenterVertically,
                    horizontalArrangement = Arrangement.spacedBy(6.dp),
                    modifier = Modifier.weight(1f)
                ) {
                    StudioIcon(CraftIcon.CODE, tint = p.accent, size = 16.dp)
                    Text(
                        text = "SOURCE.JS",
                        color = p.textPrimary,
                        fontWeight = FontWeight.Bold,
                        fontFamily = StudioMonoFamily,
                        fontSize = 12.5.sp,
                        maxLines = 1,
                        softWrap = false
                    )
                }

                // Authoritative Health Badge: NEVER reports green healthy when live runtimeError or blankFrameWarning is active!
                val hasLiveError = runtimeError != null
                val hasBlankWarning = !blankFrameWarning.isNullOrBlank()
                val healthColor = when {
                    hasLiveError || health.hasErrors -> p.errorRed
                    hasBlankWarning || health.isModeMismatch || health.hasWarnings -> p.warningAmber
                    else -> p.readyGreen
                }
                val healthLabel = when {
                    runtimeError != null -> if (runtimeError.lineNumber != null) "Error • Baris ${runtimeError.lineNumber}" else "Error Runtime"
                    hasBlankWarning -> "Frame Kosong"
                    health.hasErrors -> "${health.issues.count { it.severity == HealthSeverity.ERROR }} Error"
                    health.isModeMismatch -> "Mode Tidak Cocok"
                    health.hasWarnings -> "${health.issues.size} Info"
                    else -> "Sehat • ${health.modeShortLabel}"
                }
                Row(
                    modifier = Modifier
                        .clip(RoundedCornerShape(50))
                        .background(healthColor.copy(alpha = 0.16f))
                        .border(1.dp, healthColor.copy(alpha = 0.5f), RoundedCornerShape(50))
                        .clickable { showHealthDialog = true }
                        .padding(horizontal = 10.dp, vertical = 4.dp),
                    verticalAlignment = Alignment.CenterVertically,
                    horizontalArrangement = Arrangement.spacedBy(5.dp)
                ) {
                    StudioIcon(
                        icon = if (!hasLiveError && !hasBlankWarning && health.isHealthy) CraftIcon.SHIELD_OK else CraftIcon.WARNING,
                        tint = healthColor,
                        size = 12.dp
                    )
                    Text(
                        text = healthLabel,
                        color = healthColor,
                        fontSize = 10.sp,
                        fontWeight = FontWeight.Bold,
                        fontFamily = StudioSansFamily,
                        maxLines = 1,
                        softWrap = false
                    )
                }
            }

            // 1 Compact Engine Selector Pill (Replaces truncated horizontal chip row) + Optional <Composition> Sync
            Row(
                modifier = Modifier.fillMaxWidth(),
                horizontalArrangement = Arrangement.spacedBy(8.dp),
                verticalAlignment = Alignment.CenterVertically
            ) {
                val activeSetting = project.renderSettings.runtimeMode
                val enginePillText = if (activeSetting == "auto" || activeSetting.isBlank()) {
                    "Engine: Auto • ${health.intrinsicShortLabel}"
                } else {
                    "Engine: ${health.modeShortLabel}"
                }
                Row(
                    modifier = Modifier
                        .weight(1f, fill = false)
                        .liquidGlass(
                            cornerRadius = 50.dp,
                            strong = true,
                            accentTint = if (health.isModeMismatch) p.warningAmber else p.accent
                        )
                        .clickable { showEnginePickerDialog = true }
                        .padding(horizontal = 12.dp, vertical = 7.dp),
                    verticalAlignment = Alignment.CenterVertically,
                    horizontalArrangement = Arrangement.spacedBy(6.dp)
                ) {
                    StudioIcon(
                        icon = CraftIcon.LAYERS,
                        tint = if (health.isModeMismatch) p.warningAmber else p.accent,
                        size = 13.dp
                    )
                    Text(
                        text = enginePillText,
                        color = p.textPrimary,
                        fontSize = 11.5.sp,
                        fontWeight = FontWeight.SemiBold,
                        fontFamily = StudioSansFamily,
                        maxLines = 1,
                        overflow = TextOverflow.Ellipsis
                    )
                    StudioIcon(CraftIcon.CHEVRON_RIGHT, tint = p.textSecondary, size = 12.dp)
                }

                if (compMeta != null && (compMeta.durationInFrames != null || compMeta.fps != null || compMeta.width != null)) {
                    CraftActionChip(
                        label = "Sinkron TSX",
                        icon = CraftIcon.REFRESH,
                        onClick = {
                            val nextDur = compMeta.durationSeconds() ?: project.renderSettings.durationSeconds
                            val nextFps = compMeta.fps?.takeIf { it in setOf(24, 30, 60) } ?: project.renderSettings.fps
                            val nextAspect = compMeta.aspectRatio() ?: project.renderSettings.aspect
                            onProjectChange(
                                project.copy(
                                    renderSettings = project.renderSettings.copy(
                                        durationSeconds = nextDur,
                                        fps = nextFps,
                                        aspect = nextAspect
                                    )
                                )
                            )
                            Toast.makeText(activity, "Disinkronkan dari <Composition>: ${nextDur}s, ${nextFps}fps, $nextAspect", Toast.LENGTH_SHORT).show()
                        }
                    )
                }
            }

            // Smart Mode Mismatch Protection Banner with 1-Tap Switch to Auto (Studio)
            if (health.isModeMismatch) {
                Row(
                    modifier = Modifier
                        .fillMaxWidth()
                        .clip(RoundedCornerShape(16.dp))
                        .background(p.warningAmber.copy(alpha = 0.14f))
                        .border(1.dp, p.warningAmber.copy(alpha = 0.55f), RoundedCornerShape(16.dp))
                        .padding(horizontal = 12.dp, vertical = 10.dp),
                    verticalAlignment = Alignment.CenterVertically,
                    horizontalArrangement = Arrangement.spacedBy(10.dp)
                ) {
                    StudioIcon(CraftIcon.WARNING, tint = p.warningAmber, size = 16.dp)
                    Column(Modifier.weight(1f), verticalArrangement = Arrangement.spacedBy(2.dp)) {
                        Text(
                            text = "Mode Tidak Cocok — Skrip ini format ${health.intrinsicShortLabel}",
                            color = p.warningAmber,
                            fontSize = 11.5.sp,
                            fontWeight = FontWeight.Bold,
                            fontFamily = StudioSansFamily
                        )
                        Text(
                            text = "Preview & Export otomatis menyesuaikan ke ${health.intrinsicShortLabel} agar tidak hitam.",
                            color = p.textSecondary,
                            fontSize = 10.5.sp,
                            fontFamily = StudioSansFamily
                        )
                    }
                    CraftActionChip(
                        label = "Pindah ke Auto (Studio)",
                        filled = true,
                        onClick = {
                            onProjectChange(
                                project.copy(renderSettings = project.renderSettings.copy(runtimeMode = "auto"))
                            )
                            Toast.makeText(activity, "Engine dikembalikan ke Auto (${health.intrinsicShortLabel})", Toast.LENGTH_SHORT).show()
                        }
                    )
                }
            }

            // Header Row 2: Compact KB & Line Counter (never clips "188 baris") + Undo / Redo / Cari / Snippet
            Row(
                modifier = Modifier.fillMaxWidth(),
                verticalAlignment = Alignment.CenterVertically,
                horizontalArrangement = Arrangement.spacedBy(6.dp)
            ) {
                val kbStr = String.format(Locale.US, "%.1f KB", project.sourceBody.length / 1024f)
                Text(
                    text = "$kbStr • $lineCount baris",
                    color = p.textSecondary,
                    fontSize = 11.sp,
                    fontFamily = StudioMonoFamily,
                    maxLines = 1,
                    softWrap = false,
                    overflow = TextOverflow.Visible,
                    modifier = Modifier.weight(1f)
                )
                EditorMiniIconBtn(CraftIcon.UNDO, enabled = canUndo, onClick = onUndo)
                EditorMiniIconBtn(CraftIcon.REDO, enabled = canRedo, onClick = onRedo)
                EditorMiniIconBtn(CraftIcon.SEARCH, active = showFindBar, onClick = { showFindBar = !showFindBar })
                EditorMiniIconBtn(CraftIcon.PLUS, active = showSnippetBar, onClick = { showSnippetBar = !showSnippetBar })
            }

            // Single Clean Action Row (ZERO duplicated Wizard or Media buttons!)
            FlowRow(
                modifier = Modifier.fillMaxWidth(),
                horizontalArrangement = Arrangement.spacedBy(6.dp),
                verticalArrangement = Arrangement.spacedBy(6.dp)
            ) {
                CraftActionChip("Templates", icon = CraftIcon.LAYERS, onClick = onOpenTemplates)
                CraftActionChip("Wizard", icon = CraftIcon.WAND, onClick = onOpenWizard)
                CraftActionChip("Media", icon = CraftIcon.IMAGE, onClick = onOpenMedia)
                CraftActionChip("Pre-Flight", icon = CraftIcon.GLOBE, onClick = onOpenPreFlightSheet)
                CraftActionChip("Tempel", icon = CraftIcon.PASTE, onClick = {
                    val clip = clipboard.getText()?.text.orEmpty()
                    if (clip.isNotBlank()) {
                        onPasteWithSecurityCheck(clip)
                    } else {
                        Toast.makeText(activity, "Clipboard kosong", Toast.LENGTH_SHORT).show()
                    }
                })
                CraftActionChip("Salin", icon = CraftIcon.COPY, onClick = {
                    clipboard.setText(AnnotatedString(project.sourceBody))
                    Toast.makeText(activity, "SOURCE.JS disalin", Toast.LENGTH_SHORT).show()
                })
                CraftActionChip("Reset", icon = CraftIcon.REFRESH, onClick = {
                    onSourceEdited(app.codetovideo.studio.core.DEFAULT_SOURCE, true)
                    Toast.makeText(activity, "Skrip dikembalikan ke default", Toast.LENGTH_SHORT).show()
                })
            }

            // Optional Find / Go-to-Line bar
            if (showFindBar) {
                Column(
                    modifier = Modifier
                        .fillMaxWidth()
                        .liquidGlass(cornerRadius = 14.dp, strong = true)
                        .padding(9.dp),
                    verticalArrangement = Arrangement.spacedBy(6.dp)
                ) {
                    BasicTextField(
                        value = findQuery,
                        onValueChange = { findQuery = it.take(40) },
                        singleLine = true,
                        textStyle = TextStyle(color = p.textPrimary, fontSize = 12.sp, fontFamily = StudioMonoFamily),
                        cursorBrush = SolidColor(p.accent),
                        modifier = Modifier.fillMaxWidth(),
                        decorationBox = { inner ->
                            if (findQuery.isEmpty()) Text("Cari kata atau nomor baris (mis. 42 atau studio3D)...", color = p.textMuted, fontSize = 11.sp, fontFamily = StudioSansFamily)
                            inner()
                        }
                    )
                    if (matchLines.isNotEmpty()) {
                        matchLines.forEach { (ln, preview) ->
                            Text(
                                text = "L$ln: $preview",
                                color = p.textSecondary,
                                fontSize = 10.sp,
                                fontFamily = StudioMonoFamily,
                                maxLines = 1,
                                overflow = TextOverflow.Ellipsis
                            )
                        }
                    } else if (findQuery.isNotBlank()) {
                        Text("Tidak ditemukan kecocokan.", color = p.textMuted, fontSize = 10.sp, fontFamily = StudioSansFamily)
                    }
                }
            }

            // Optional Smart Snippet Inserter bar
            if (showSnippetBar) {
                Row(
                    modifier = Modifier.fillMaxWidth().horizontalScroll(rememberScrollState()),
                    horizontalArrangement = Arrangement.spacedBy(6.dp)
                ) {
                    snippets.forEach { (label, code) ->
                        CraftActionChip(
                            label = "+ $label",
                            onClick = {
                                onSourceEdited(project.sourceBody + code, false)
                                Toast.makeText(activity, "Snippet '$label' disisipkan di akhir skrip", Toast.LENGTH_SHORT).show()
                            }
                        )
                    }
                }
            }

            // Code Editor with Line Gutter Markers, Error Highlights, Jump Strip & Targeted AI Repair
            val editorDiagnostics = remember(project.sourceBody, runtimeError, health, parsed, blankFrameWarning) {
                EditorDiagnosticLocator.collectDiagnostics(
                    source = project.sourceBody,
                    runtimeError = runtimeError,
                    healthReport = health,
                    metadataFailureMessage = parsed.exceptionOrNull()?.message,
                    blankFrameWarning = blankFrameWarning
                )
            }
            CodeEditorWithDiagnostics(
                sourceBody = project.sourceBody,
                diagnostics = editorDiagnostics,
                onSourceEdited = { value -> onSourceEdited(value, false) },
                onCopyDiagnostic = { diag ->
                    val clip = EditorDiagnosticLocator.formatDiagnosticClipboardText(diag, project.sourceBody)
                    clipboard.setText(AnnotatedString(clip))
                    Toast.makeText(activity, "Diagnostik Baris ${diag.line} disalin", Toast.LENGTH_SHORT).show()
                },
                onRequestAiRepair = {
                    onAutoFix()
                }
            )

            Row(horizontalArrangement = Arrangement.spacedBy(8.dp), verticalAlignment = Alignment.CenterVertically) {
                CraftPrimaryCta("Apply & Preview", onClick = onGoRender, icon = CraftIcon.PLAY, modifier = Modifier.weight(1.3f))
                CraftSecondaryCta("Import", onClick = onImport, icon = CraftIcon.UPLOAD, modifier = Modifier.weight(0.85f))
                CraftSecondaryCta("Export", onClick = onExport, icon = CraftIcon.DOWNLOAD, modifier = Modifier.weight(0.85f))
            }
        }

        // Slim diagnostic banner for runtime / blank frame / metadata parse issues
        if (runtimeError != null || !blankFrameWarning.isNullOrBlank()) {
            ErrorDiagnosticBanner(
                activity = activity,
                error = runtimeError,
                blankFrameWarning = blankFrameWarning,
                onAutoFix = onAutoFix,
                onDismiss = onDismissRuntimeError,
                project = project,
                networkMode = networkMode,
                onUndoAutoFix = if (canUndo) onUndo else null
            )
        }
        if (parsed.isFailure) {
            val metaError = remember(parsed.exceptionOrNull()?.message, project.sourceBody) {
                WebCanvasRuntime.buildSmartError(
                    rawMessage = parsed.exceptionOrNull()?.message ?: "Metadata /*<studio-meta>*/ tidak valid.",
                    line = 2,
                    col = null,
                    sourceBody = project.sourceBody
                )
            }
            ErrorDiagnosticBanner(
                activity = activity,
                error = metaError,
                blankFrameWarning = null,
                onDismiss = {},
                project = project,
                networkMode = networkMode
            )
        } else {
            val metadata = parsed.getOrThrow()
            val effectiveAudio = project.effectiveAudioConfig(metadata)
            CraftPanel {
                Row(
                    modifier = Modifier
                        .fillMaxWidth()
                        .clickable { showInspectorSection = !showInspectorSection },
                    verticalAlignment = Alignment.CenterVertically,
                    horizontalArrangement = Arrangement.spacedBy(8.dp)
                ) {
                    StudioIcon(CraftIcon.AUDIO_WAVE, tint = p.readyGreen, size = 16.dp)
                    Column(Modifier.weight(1f)) {
                        Text(
                            "Audio & Properti Skrip (${metadata.props.size} Prop • ${effectiveAudio.cues.size} SFX)",
                            color = p.textPrimary,
                            fontWeight = FontWeight.SemiBold,
                            fontSize = 12.5.sp,
                            fontFamily = StudioSansFamily,
                            maxLines = 1,
                            overflow = TextOverflow.Ellipsis
                        )
                        Text(
                            if (showInspectorSection) "Ketuk untuk meringkas panel properti" else "BGM: ${effectiveAudio.bgmPreset} • Ketuk untuk edit properti & SFX",
                            color = p.textSecondary,
                            fontSize = 10.5.sp,
                            fontFamily = StudioSansFamily,
                            maxLines = 1,
                            overflow = TextOverflow.Ellipsis
                        )
                    }
                    CraftActionChip("${SfxCatalog.ALL.size} SFX", icon = CraftIcon.PLAY, onClick = { showAudition = true })
                }
                if (showInspectorSection) {
                    PropsPanel(metadata = metadata, values = project.propsValues, onChange = { onProjectChange(project.copy(propsValues = it)) })
                }
            }
        }
    }

    if (showAudition) {
        SfxStudioManagerDialog(activity = activity, onDismiss = { showAudition = false })
    }

    if (showEnginePickerDialog) {
        AlertDialog(
            onDismissRequest = { showEnginePickerDialog = false },
            containerColor = p.modalSurface,
            title = {
                Column(verticalArrangement = Arrangement.spacedBy(2.dp)) {
                    Text(
                        "Pilih Mode Omni-Engine ${AppVersion.DISPLAY}",
                        color = p.textPrimary,
                        fontWeight = FontWeight.Bold,
                        fontSize = 16.sp,
                        fontFamily = StudioSerifFamily
                    )
                    Text(
                        "Deteksi kode saat ini: ${health.intrinsicShortLabel}",
                        color = p.accent,
                        fontSize = 11.5.sp,
                        fontWeight = FontWeight.SemiBold,
                        fontFamily = StudioSansFamily
                    )
                }
            },
            text = {
                Column(
                    modifier = Modifier.verticalScroll(rememberScrollState()),
                    verticalArrangement = Arrangement.spacedBy(8.dp)
                ) {
                    val currentSetting = project.renderSettings.runtimeMode
                    runtimeModesList.forEach { opt ->
                        val isSelected = currentSetting == opt.key
                        val isRecommended = opt.key == "auto" || opt.key == health.intrinsicMode
                        Column(
                            modifier = Modifier
                                .fillMaxWidth()
                                .liquidGlass(
                                    cornerRadius = 16.dp,
                                    strong = true,
                                    accentTint = if (isSelected) p.accent else null
                                )
                                .clickable {
                                    onProjectChange(
                                        project.copy(renderSettings = project.renderSettings.copy(runtimeMode = opt.key))
                                    )
                                    showEnginePickerDialog = false
                                }
                                .padding(12.dp),
                            verticalArrangement = Arrangement.spacedBy(4.dp)
                        ) {
                            Row(
                                verticalAlignment = Alignment.CenterVertically,
                                horizontalArrangement = Arrangement.SpaceBetween,
                                modifier = Modifier.fillMaxWidth()
                            ) {
                                Text(
                                    text = opt.title,
                                    color = if (isSelected) p.accent else p.textPrimary,
                                    fontSize = 12.5.sp,
                                    fontWeight = FontWeight.Bold,
                                    fontFamily = StudioSansFamily
                                )
                                if (isRecommended) {
                                    Box(
                                        modifier = Modifier
                                            .clip(RoundedCornerShape(50))
                                            .background(p.readyGreen.copy(alpha = 0.16f))
                                            .padding(horizontal = 7.dp, vertical = 2.dp)
                                    ) {
                                        Text(
                                            text = if (opt.key == "auto") "Otomatis" else "Cocok",
                                            color = p.readyGreen,
                                            fontSize = 9.5.sp,
                                            fontWeight = FontWeight.Bold,
                                            fontFamily = StudioSansFamily
                                        )
                                    }
                                }
                            }
                            Text(
                                text = opt.desc,
                                color = p.textSecondary,
                                fontSize = 11.sp,
                                lineHeight = 15.sp,
                                fontFamily = StudioSansFamily
                            )
                        }
                    }
                }
            },
            confirmButton = {
                TextButton(onClick = { showEnginePickerDialog = false }) {
                    Text("Tutup", color = p.accent, fontWeight = FontWeight.SemiBold, fontFamily = StudioSansFamily)
                }
            }
        )
    }

    if (showHealthDialog) {
        AlertDialog(
            onDismissRequest = { showHealthDialog = false },
            containerColor = p.modalSurface,
            title = {
                Row(verticalAlignment = Alignment.CenterVertically, horizontalArrangement = Arrangement.spacedBy(8.dp)) {
                    StudioIcon(
                        if (health.isHealthy) CraftIcon.SHIELD_OK else CraftIcon.WARNING,
                        tint = if (health.hasErrors) p.errorRed else if (health.hasWarnings) p.warningAmber else p.readyGreen,
                        size = 18.dp
                    )
                    Text(
                        "Script Health Validator ${AppVersion.DISPLAY}",
                        color = p.textPrimary,
                        fontWeight = FontWeight.Bold,
                        fontSize = 15.sp,
                        fontFamily = StudioSansFamily
                    )
                }
            },
            text = {
                Column(verticalArrangement = Arrangement.spacedBy(8.dp)) {
                    Text(
                        "Format terdeteksi: ${health.intrinsicShortLabel} • Pipeline: ${if (health.uses3d) "3D WebGL2 + 2D HUD" else "2D Kanvas / DOM"}",
                        color = p.textSecondary,
                        fontSize = 11.5.sp,
                        fontFamily = StudioSansFamily
                    )
                    if (health.isModeMismatch) {
                        CraftActionChip(
                            label = "Pindah ke Auto (${health.intrinsicShortLabel})",
                            filled = true,
                            onClick = {
                                onProjectChange(
                                    project.copy(renderSettings = project.renderSettings.copy(runtimeMode = "auto"))
                                )
                                showHealthDialog = false
                            }
                        )
                    }
                    if (health.issues.isEmpty()) {
                        Text(
                            "Semua pemeriksaan lulus: struktur tanda kurung seimbang, mode runtime selaras, dan kode siap dirender.",
                            color = p.readyGreen,
                            fontSize = 12.sp,
                            fontFamily = StudioSansFamily
                        )
                    } else {
                        health.issues.forEach { issue ->
                            val col = if (issue.severity == HealthSeverity.ERROR) p.errorRed else p.warningAmber
                            Column(
                                modifier = Modifier
                                    .fillMaxWidth()
                                    .clip(RoundedCornerShape(12.dp))
                                    .background(p.surfaceTier2)
                                    .border(1.dp, col.copy(alpha = 0.45f), RoundedCornerShape(12.dp))
                                    .padding(10.dp),
                                verticalArrangement = Arrangement.spacedBy(2.dp)
                            ) {
                                Text(
                                    text = (if (issue.lineNumber != null) "Baris ${issue.lineNumber} • " else "") + issue.title,
                                    color = col,
                                    fontSize = 11.5.sp,
                                    fontWeight = FontWeight.Bold,
                                    fontFamily = StudioSansFamily
                                )
                                Text(issue.detail, color = p.textSecondary, fontSize = 11.sp, lineHeight = 15.sp, fontFamily = StudioSansFamily)
                            }
                        }
                    }
                }
            },
            confirmButton = {
                TextButton(onClick = { showHealthDialog = false }) {
                    Text("Tutup", color = p.accent, fontWeight = FontWeight.SemiBold, fontFamily = StudioSansFamily)
                }
            }
        )
    }
}

@Composable
private fun EditorMiniIconBtn(
    icon: CraftIcon,
    enabled: Boolean = true,
    active: Boolean = false,
    onClick: () -> Unit
) {
    val p = LocalStudioPalette.current
    Box(
        modifier = Modifier
            .size(30.dp)
            .liquidGlass(cornerRadius = 9.dp, strong = true, accentTint = if (active) p.accent else null)
            .clickable(enabled = enabled, onClick = onClick),
        contentAlignment = Alignment.Center
    ) {
        StudioIcon(icon, tint = if (!enabled) p.textMuted.copy(alpha = 0.45f) else if (active) p.accent else p.textPrimary, size = 13.dp)
    }
}

@Composable
private fun TemplatesPickerDialog(
    onPick: (title: String, code: String, duration: Int, colorGrade: String, bgm: String) -> Unit,
    onDismiss: () -> Unit
) {
    val p = LocalStudioPalette.current
    data class TplEntry(
        val group: String,
        val badge: String,
        val title: String,
        val actsSummary: String,
        val code: String,
        val dur: Int,
        val grade: String,
        val bgm: String
    )
    val items = remember {
        listOf(
            TplEntry(
                "Auteur v11.5",
                "Editorial 2D",
                "Golden 1 — Editorial Swiss Kinetic Typography",
                "ktype.renderBlock + vec2d.drawTrimPath + layout.createGrid + Audio SoA • 100% Offline",
                StudioTemplatesV115.GOLDEN_01_EDITORIAL_SWISS_KINETIC,
                8,
                "none",
                "editorial_minimal_pad"
            ),
            TplEntry(
                "Auteur v11.5",
                "Auteur 3D",
                "Golden 2 — Golden-Hour Meadow",
                "Sculpted Wood Mannequin + Heightfield + Instanced Meadow + Checkpointed Ribbon + Spline Cam",
                StudioTemplatesV115.GOLDEN_02_GOLDEN_HOUR_MEADOW,
                10,
                "none",
                "cinematic_emotional_strings"
            ),
            TplEntry(
                "Auteur v11.5",
                "Chiaroscuro 3D",
                "Golden 3 — Chiaroscuro Architectural Stairs",
                "Piecewise Stair Surface + Foot Ground-Lock + Chiaroscuro Rig + Camera Riser Clearance",
                StudioTemplatesV115.GOLDEN_03_CHIAROSCURO_STAIRS,
                9,
                "none",
                "dark_suspense_pulse"
            ),
            TplEntry(
                "Auteur v11.5",
                "Specimen 3D+2D",
                "Golden 4 — Botanical Specimen Showcase",
                "Procedural PBR Botanical Leaf + Swiss Specimen Grid + Liquid Glass Card + Prism Edge",
                StudioTemplatesV115.GOLDEN_04_BOTANICAL_SPECIMEN,
                8,
                "none",
                "lofi_warm_piano"
            ),
            TplEntry(
                "Auteur v11.5",
                "Remotion TSX",
                "Golden 5 — Remotion TSX Editorial Poster",
                "Verified Offline Remotion TSX (@remotion/shapes, @remotion/paths, @remotion/noise, lucide)",
                StudioTemplatesV115.GOLDEN_05_REMOTION_TSX_COMPOSITION,
                8,
                "none",
                "editorial_minimal_pad"
            ),
            TplEntry(
                "Hybrid v9",
                "3D HDRI + PBR",
                "Hybrid v9 — Photoreal HDRI 3D Studio",
                "Poly Haven CC0 HDRI & Marble PBR + 3D Packaging + Google Fonts Cinzel • Fail-Soft Offline",
                StudioTemplatesV90.HYBRID_V9_01_PHOTOREAL_HDRI_3D_STUDIO,
                15,
                "none",
                "editorial_minimal_pad"
            ),
            TplEntry(
                "Hybrid v9",
                "Remotion TSX",
                "Hybrid v9 — Editorial Stock & Kinetic Remotion TSX",
                "Stock Photo Vault + @remotion/google-fonts/Syne + Iconify + ClockWipe • Fail-Soft Offline",
                StudioTemplatesV90.HYBRID_V9_02_EDITORIAL_STOCK_REMOTION_TSX,
                12,
                "none",
                "lofi_warm_piano"
            ),
            TplEntry(
                "Hybrid v9",
                "3D GLB + DKV",
                "Hybrid v9 — 3D GLB Showcase & Spec Callout",
                "Poly Haven 3D GLB Model + Wood PBR Plinth + DKV Spec Callout Pins & Safe CTA • Fail-Soft Offline",
                StudioTemplatesV90.HYBRID_V9_03_3D_GLB_SHOWCASE_SPEC_CALLOUT,
                15,
                "none",
                "cinematic_emotional_strings"
            ),
            TplEntry(
                "REMOTION v8",
                "Remotion TSX",
                "Remotion v8 — Kinetic Product Launch (9:16)",
                "TransitionSeries (slide + clockWipe) • Dual-Format Props & sfxCues • 5-Layer Visual Depth",
                StudioTemplatesV60.REMOTION_V8_01_KINETIC_PRODUCT_LAUNCH_TSX,
                12,
                "none",
                "editorial_minimal_pad"
            ),
            TplEntry(
                "REMOTION v8",
                "Remotion TSX",
                "Remotion v8 — Editorial Data & Motion Story (9:16)",
                "@remotion/paths evolvePath + getPointAtLength • @remotion/shapes Pie • OKLab Colors",
                StudioTemplatesV60.REMOTION_V8_02_EDITORIAL_DATA_STORY_TSX,
                12,
                "none",
                "lofi_warm_piano"
            ),
            TplEntry(
                "REMOTION v8",
                "Remotion 3D",
                "Remotion v8 — Hybrid React + Three.js 3D Stage (9:16)",
                "Three.js WebGL 3D Gyro Tourbillon + React Spring Typography & Glass Telemetry HUD",
                StudioTemplatesV60.REMOTION_V8_03_HYBRID_THREE_3D_STAGE_TSX,
                12,
                "none",
                "cinematic_emotional_strings"
            ),
            TplEntry(
                "DKV MASTERPIECE v7.0",
                "2D Fine Art",
                "MP 01: Archival Herbarium & Lithograph",
                "4 Babak: Botanical Litho Hook • 3D Dropper Serum 42% • Macro Loupe 98.4% • Safe CTA",
                StudioTemplatesV60.MP_01_ARCHIVAL_HERBARIUM_2D,
                15,
                "none",
                "lofi_warm_piano"
            ),
            TplEntry(
                "DKV MASTERPIECE v7.0",
                "3D Cinema",
                "MP 02: Chiaroscuro Sundial Sculpture 3D",
                "4 Babak: Sundial Shadow Sweep • Monolith Elixir 3D • Clinical 24H Proof • Safe CTA",
                StudioTemplatesV60.MP_02_CHIAROSCURO_SUNDIAL_3D,
                15,
                "none",
                "cinematic_emotional_strings"
            ),
            TplEntry(
                "DKV MASTERPIECE v7.0",
                "3D Cinema",
                "MP 03: Kinetic Calder Mobile & Prism 3D",
                "4 Babak: Bauhaus Mobile Pendulum • Prism Spray Hero • Hydration 99.2% Bar • Safe CTA",
                StudioTemplatesV60.MP_03_KINETIC_CALDER_PRISM_3D,
                15,
                "none",
                "editorial_minimal_pad"
            ),
            TplEntry(
                "DKV MASTERPIECE v7.0",
                "2D Fine Art",
                "MP 04: Risograph Op-Art & Registration Snap",
                "4 Babak: Moiré & Registration Snap • 3D Espresso Hero • Before/After Wipe 98.7% • Safe CTA",
                StudioTemplatesV60.MP_04_RISOGRAPH_OP_ART_2D,
                15,
                "none",
                "upbeat_explainer_marimba"
            ),
            TplEntry(
                "DKV MASTERPIECE v7.0",
                "3D Cinema",
                "MP 05: Kintsugi Fracture & Liquid Silk 3D",
                "4 Babak: Kintsugi Gold Seam • Ceramic Jar Hero 42% • Barrier Repair 97.8% • Safe CTA",
                StudioTemplatesV60.MP_05_KINTSUGI_LIQUID_SILK_3D,
                15,
                "none",
                "lofi_warm_piano"
            ),
            TplEntry(
                "DKV MASTERPIECE v7.0",
                "Remotion TSX",
                "MP 06: Typographic Loom & Shoji (TSX)",
                "4 Babak: Shoji Aperture & Kanji • Luxury Box Hero • Macro Weave 99.1% • Safe CTA",
                StudioTemplatesV60.MP_06_TYPOGRAPHIC_LOOM_REMOTION_TSX,
                15,
                "none",
                "editorial_minimal_pad"
            ),
            TplEntry("SHOWCASE 3D & AUDIO", "3D Toon", "Director's Cut: Lip-Sync & Physics Toon 3D", "Karakter 3D lip-sync otomatis + simulasi fisika & BGM ceria", StudioTemplatesV30.V40_DIRECTORS_CUT_LIPSYNC_PHYSICS_3D, 15, "none", "playful_toon_plucks"),
            TplEntry("SHOWCASE 3D & AUDIO", "3D Hardware", "Beat-Sync Liquid Glass & 3D Device Showcase", "Monolith perangkat 3D dengan sinkronisasi ketukan BGM & kaca cair", StudioTemplatesV30.V40_BEAT_SYNC_LIQUID_GLASS_DEVICE_3D, 12, "apple_clean", "upbeat_explainer_marimba"),
            TplEntry("SHOWCASE 3D & AUDIO", "3D Botanical", "Botanical Cutaway & ASMR Foley", "Penampang tanah & tanaman 3D dengan efek suara foley ASMR", StudioTemplatesV30.V40_BOTANICAL_CUTAWAY_ASMR_FOLEY_3D, 12, "botanical_rich", "lofi_warm_piano"),
            TplEntry("TOON & REMOTION", "3D Story", "Toon 3D Story Showcase", "Cerita karakter 3D multi-adegan dengan ekspresi wajah", StudioTemplatesV30.TOON_3D_STORY_SHOWCASE, 15, "none", "none"),
            TplEntry("TOON & REMOTION", "2D Kinetic", "Remotion Kinetic Motion Graphics", "Tipografi kinetik bergaya Remotion dengan transisi cepat", StudioTemplatesV30.REMOTION_KINETIC_MGA, 10, "none", "none"),
            TplEntry("TOON & REMOTION", "3D PBR", "3D Pixar/Diorama PBR + Volumetric Light", "Diorama 3D PBR dengan sorot cahaya volumetrik hangat", StudioTemplatesV30.PIXAR_DIORAMA_PBR_3D, 12, "pixar_vibrant", "none"),
            TplEntry("TOON & REMOTION", "3D Nature", "Botanical/Nature 3D Story", "Eksplorasi lanskap alam 3D organik dengan kamera sinematik", StudioTemplatesV30.BOTANICAL_NATURE_3D, 12, "botanical_rich", "none"),
            TplEntry("TOON & REMOTION", "2D Glass", "Liquid Glass & Color Grading Showcase", "Kartu kaca berlapis dengan preset gradasi warna sinema", StudioTemplatesV30.LIQUID_GLASS_COLOR_GRADE, 10, "cinema_teal_orange", "none"),
            TplEntry("TOON & REMOTION", "Long-Form", "Long-Form 90s Multi-Scene Explainer", "Video penjelasan berdurasi 90 detik dengan pergantian bab otomatis", StudioTemplatesV30.LONG_FORM_90S_EXPLAINER, 90, "kodak_2383", "none"),
            TplEntry("CINEMA ENGINE 2D/3D", "2D Product", "2D Explainer & Produk Pro", "Presentasi fitur produk 2D bersih dengan callout presisi", StudioTemplatesV21.EXPLAINER_2D_PRODUCT, 8, "none", "none"),
            TplEntry("CINEMA ENGINE 2D/3D", "2D Sim", "2D Cutaway & Ant Swarm", "Simulasi koloni bawah tanah 2D deterministik", StudioTemplatesV21.CUTAWAY_2D_SWARM, 10, "none", "none"),
            TplEntry("CINEMA ENGINE 2D/3D", "3D Arch", "3D Diorama Arsitektur", "Visualisasi struktur arsitektur 3D isometrik", StudioTemplatesV21.DIORAMA_3D_ARCHITECTURE, 10, "none", "none"),
            TplEntry("CINEMA ENGINE 2D/3D", "2D Shader", "Liquid Glass Refraction", "Studi refraksi lensa kaca dengan kilau spekular", StudioTemplatesV21.LIQUID_GLASS_REFRACTION, 6, "none", "none"),
            TplEntry("KLASIK", "3D Classic", "3D Pixar Garden Story", "Taman 3D klasik dengan pencahayaan sore", StudioTemplates.PIXAR_GARDEN_3D, 15, "none", "none"),
            TplEntry("KLASIK", "3D Anime", "3D Anime Cel-Shaded", "Gaya cel-shading anime dengan garis tepi kontras", StudioTemplates.ANIME_CEL_3D, 10, "none", "none"),
            TplEntry("KLASIK", "3D Keynote", "3D Apple Hardware", "Showcase produk perangkat keras bergaya keynote", StudioTemplates.APPLE_HARDWARE_3D, 10, "none", "none")
        )
    }

    AlertDialog(
        onDismissRequest = onDismiss,
        containerColor = p.modalSurface,
        title = {
            Column(verticalArrangement = Arrangement.spacedBy(2.dp)) {
                Text(
                    "Visual Template Browser ${AppVersion.DISPLAY}",
                    color = p.textPrimary,
                    fontWeight = FontWeight.Bold,
                    fontSize = 17.sp,
                    fontFamily = StudioSerifFamily
                )
                Text(
                    "Pilih karya Hybrid v9, 4-Babak DKV Masterpiece, Remotion TSX, atau 3D Cinema",
                    color = p.textSecondary,
                    fontSize = 11.5.sp,
                    fontFamily = StudioSansFamily
                )
            }
        },
        text = {
            Column(
                modifier = Modifier.height(420.dp).verticalScroll(rememberScrollState()),
                verticalArrangement = Arrangement.spacedBy(8.dp)
            ) {
                var lastGroup = ""
                items.forEach { tpl ->
                    if (tpl.group != lastGroup) {
                        lastGroup = tpl.group
                        Text(
                            text = tpl.group,
                            color = p.accent,
                            fontSize = 10.sp,
                            fontWeight = FontWeight.Bold,
                            fontFamily = StudioSansFamily,
                            modifier = Modifier.padding(top = 6.dp)
                        )
                    }
                    val isMasterpiece = tpl.group == "Hybrid v9" || tpl.group.startsWith("DKV MASTERPIECE")
                    Column(
                        modifier = Modifier
                            .fillMaxWidth()
                            .liquidGlass(
                                cornerRadius = 18.dp,
                                strong = true,
                                accentTint = if (isMasterpiece) p.accent else null
                            )
                            .clickable { onPick(tpl.title, tpl.code, tpl.dur, tpl.grade, tpl.bgm) }
                            .padding(horizontal = 13.dp, vertical = 11.dp),
                        verticalArrangement = Arrangement.spacedBy(4.dp)
                    ) {
                        Row(
                            verticalAlignment = Alignment.CenterVertically,
                            horizontalArrangement = Arrangement.SpaceBetween,
                            modifier = Modifier.fillMaxWidth()
                        ) {
                            Box(
                                modifier = Modifier
                                    .clip(RoundedCornerShape(50))
                                    .background(p.accentSoft)
                                    .padding(horizontal = 8.dp, vertical = 2.dp)
                            ) {
                                Text(
                                    text = tpl.badge,
                                    color = p.accent,
                                    fontSize = 9.5.sp,
                                    fontWeight = FontWeight.Bold,
                                    fontFamily = StudioSansFamily
                                )
                            }
                            Text(
                                text = "${tpl.dur}s",
                                color = p.textMuted,
                                fontSize = 10.sp,
                                fontWeight = FontWeight.Bold,
                                fontFamily = StudioMonoFamily
                            )
                        }
                        Row(
                            verticalAlignment = Alignment.CenterVertically,
                            horizontalArrangement = Arrangement.spacedBy(8.dp)
                        ) {
                            Text(
                                text = tpl.title,
                                color = p.textPrimary,
                                fontSize = 13.sp,
                                fontWeight = FontWeight.Bold,
                                fontFamily = if (isMasterpiece) StudioSerifFamily else StudioSansFamily,
                                modifier = Modifier.weight(1f)
                            )
                            StudioIcon(CraftIcon.CHEVRON_RIGHT, tint = p.accent, size = 14.dp)
                        }
                        Text(
                            text = tpl.actsSummary,
                            color = p.textSecondary,
                            fontSize = 10.5.sp,
                            lineHeight = 14.5.sp,
                            fontFamily = StudioSansFamily
                        )
                    }
                }
            }
        },
        confirmButton = {
            TextButton(onClick = onDismiss) {
                Text("Tutup", color = p.accent, fontWeight = FontWeight.SemiBold, fontFamily = StudioSansFamily)
            }
        }
    )
}

@Composable
private fun PropsPanel(
    metadata: StudioMetadata,
    values: Map<String, String>,
    onChange: (Map<String, String>) -> Unit
) {
    val p = LocalStudioPalette.current
    val colorSwatches = remember {
        listOf("#3B82F6", "#EF4444", "#F59E0B", "#22C55E", "#8B5CF6", "#06B6D4", "#F97316", "#F8FAFC", "#0F172A")
    }
    CraftPanel {
        Row(verticalAlignment = Alignment.CenterVertically) {
            Text("PROPS PROYEK", color = p.textPrimary, fontWeight = FontWeight.Bold, fontFamily = StudioMonoFamily, fontSize = 11.sp)
            Spacer(Modifier.weight(1f))
            Text("${metadata.props.size} kontrol", color = p.accent, fontSize = 10.5.sp, fontWeight = FontWeight.SemiBold)
        }
        if (metadata.props.isEmpty()) {
            Text("Tambahkan blok /*<studio-meta>*/ dengan array props untuk membuat kontrol parameter otomatis.", color = p.textSecondary, fontSize = 11.5.sp)
        }
        metadata.props.forEach { prop ->
            val value = values[prop.key] ?: prop.defaultValue
            Column(verticalArrangement = Arrangement.spacedBy(5.dp)) {
                Text("${prop.label} (P.${prop.key})", color = p.textPrimary, fontSize = 11.5.sp, fontWeight = FontWeight.Medium)
                when (prop.type) {
                    PropType.TEXT -> OutlinedTextField(
                        value = value,
                        onValueChange = { next -> onChange(values + (prop.key to next.take(256))) },
                        modifier = Modifier.fillMaxWidth(),
                        singleLine = true,
                        shape = RoundedCornerShape(10.dp),
                        colors = OutlinedTextFieldDefaults.colors(
                            focusedBorderColor = p.accent,
                            unfocusedBorderColor = p.hairlineBorder,
                            focusedTextColor = p.textPrimary,
                            unfocusedTextColor = p.textPrimary,
                            focusedContainerColor = p.surfaceTier2,
                            unfocusedContainerColor = p.surfaceTier2
                        ),
                        textStyle = TextStyle(fontSize = 12.sp, fontFamily = StudioMonoFamily)
                    )
                    PropType.COLOR -> {
                        val previewCol = parseComposeHexColor(value)
                        Row(verticalAlignment = Alignment.CenterVertically, horizontalArrangement = Arrangement.spacedBy(8.dp)) {
                            Box(
                                modifier = Modifier
                                    .size(36.dp)
                                    .clip(RoundedCornerShape(8.dp))
                                    .background(previewCol)
                                    .border(1.dp, p.hairlineBorder, RoundedCornerShape(8.dp))
                            )
                            OutlinedTextField(
                                value = value,
                                onValueChange = { next -> onChange(values + (prop.key to next.take(32))) },
                                modifier = Modifier.weight(1f),
                                singleLine = true,
                                shape = RoundedCornerShape(10.dp),
                                colors = OutlinedTextFieldDefaults.colors(
                                    focusedBorderColor = p.accent,
                                    unfocusedBorderColor = p.hairlineBorder,
                                    focusedTextColor = p.textPrimary,
                                    unfocusedTextColor = p.textPrimary,
                                    focusedContainerColor = p.surfaceTier2,
                                    unfocusedContainerColor = p.surfaceTier2
                                ),
                                textStyle = TextStyle(fontSize = 12.sp, fontFamily = StudioMonoFamily)
                            )
                        }
                        Row(
                            modifier = Modifier.fillMaxWidth().horizontalScroll(rememberScrollState()),
                            horizontalArrangement = Arrangement.spacedBy(7.dp)
                        ) {
                            colorSwatches.forEach { swHex ->
                                val swCol = parseComposeHexColor(swHex)
                                val isSel = value.equals(swHex, ignoreCase = true)
                                Box(
                                    modifier = Modifier
                                        .size(24.dp)
                                        .clip(CircleShape)
                                        .background(swCol)
                                        .border(if (isSel) 2.5.dp else 1.dp, if (isSel) p.accent else p.hairlineBorder, CircleShape)
                                        .clickable { onChange(values + (prop.key to swHex)) }
                                )
                            }
                        }
                    }
                    PropType.RANGE -> {
                        val number = value.toFloatOrNull()?.coerceIn(prop.min, prop.max) ?: prop.min
                        Row(verticalAlignment = Alignment.CenterVertically, horizontalArrangement = Arrangement.spacedBy(10.dp)) {
                            CraftSlider(
                                value = number,
                                onValueChange = { next ->
                                    val formatted = if (prop.step >= 1f) next.roundToInt().toString() else "%.2f".format(Locale.US, next)
                                    onChange(values + (prop.key to formatted))
                                },
                                valueRange = prop.min..prop.max,
                                modifier = Modifier.weight(1f)
                            )
                            Text(value, color = p.textPrimary, fontSize = 11.sp, fontFamily = StudioMonoFamily, modifier = Modifier.width(48.dp))
                        }
                    }
                    PropType.BOOLEAN -> Row(verticalAlignment = Alignment.CenterVertically) {
                        Text(if (value.equals("true", true)) "Aktif (true)" else "Nonaktif (false)", color = p.textSecondary, fontSize = 11.5.sp, modifier = Modifier.weight(1f))
                        CraftSwitch(checked = value.equals("true", true)) { onChange(values + (prop.key to it.toString())) }
                    }
                }
            }
        }
    }
}

@OptIn(ExperimentalLayoutApi::class)
@Composable
private fun RenderScreen(
    activity: MainActivity,
    project: StudioProject,
    telemetry: StudioTelemetrySnapshot,
    isTabVisible: Boolean,
    modularManifest: ModularProjectManifestV12?,
    projectRevision: Int,
    stageSelection: Phase5BridgeEventV12.StageSelectResult?,
    overridesJson: JSONObject,
    exportState: ExportUiState,
    canUndoInspector: Boolean,
    activeSubTabIndex: Int,
    onSelectSubTab: (Int) -> Unit,
    persistedPreviewFrame: Int,
    onPreviewFrameChanged: (Int) -> Unit,
    onDroppedFramesUpdated: (Int) -> Unit,
    preFlightPlan: PreFlightPlan,
    networkMode: NetworkMode,
    onSwitchToOnline: () -> Unit,
    onOpenPreFlightSheet: () -> Unit,
    onOpenSecurityCenter: () -> Unit,
    onProjectChange: (StudioProject) -> Unit,
    runtime: WebCanvasRuntime,
    ready: Boolean,
    engineInitializing: Boolean,
    initStageMessage: String,
    exportSupported: Boolean,
    lastUses3d: Boolean,
    lastRenderMs: Double,
    runtimeError: RuntimeErrorInfo?,
    blankFrameWarning: String?,
    onDismissRuntimeError: () -> Unit,
    onAutoFix: () -> Unit,
    isAiAutoFixing: Boolean = false,
    aiAutoFixStatus: String = "",
    canUndoAutoFix: Boolean = false,
    onUndoAutoFix: () -> Unit = {},
    isRendering: Boolean,
    renderDone: Int,
    renderTotal: Int,
    renderStartMs: Long,
    liveBitmap: Bitmap?,
    renderMessage: String,
    externalRefreshTick: Int,
    onPickVoiceover: () -> Unit,
    onPickBgm: () -> Unit,
    onPreview: (Int, PreviewProfile) -> Unit,
    onOpenContactSheet: () -> Unit,
    onCommitGizmoTransform: (String, String, Vec3V12, Vec3V12) -> Unit,
    onResetGizmoObject: (String) -> Unit,
    onPreviewInspectorOverride: (String, Any?) -> Unit,
    onCommitInspectorOverride: (String, Any?) -> Unit,
    onResetInspectorOverrides: () -> Unit,
    onUndoInspector: () -> Unit,
    onRender: () -> Unit,
    onDraftRender: () -> Unit,
    onBatchRender: () -> Unit,
    onCancel: () -> Unit
) {
    val p = LocalStudioPalette.current
    var previewFrame by remember(project.projectId) { mutableIntStateOf(persistedPreviewFrame) }
    var isPlayingPreview by remember { mutableStateOf(false) }
    var previewProfileOverride by remember { mutableStateOf<PreviewProfile?>(null) }
    val effectivePreviewProfile = previewProfileOverride
        ?: if (isPlayingPreview) PreviewProfile.FAST_PLAYBACK else PreviewProfile.REFERENCE
    var webViewGeneration by remember { mutableIntStateOf(0) }
    var surfaceLayoutReadyTick by remember { mutableIntStateOf(0) }
    DisposableEffect(runtime) {
        runtime.onWebViewRecreated = { webViewGeneration++ }
        onDispose { runtime.onWebViewRecreated = null }
    }
    DisposableEffect(Unit) {
        onDispose { activity.syncedPreviewPlayer.stop() }
    }
    LaunchedEffect(isTabVisible) {
        if (!isTabVisible) {
            isPlayingPreview = false
            AudioAuditionPlayer.stop()
            activity.syncedPreviewPlayer.stop()
        }
    }
    var previewHalfSpeed by remember { mutableStateOf(false) }
    var capturingCover by remember { mutableStateOf(false) }
    var previewExpanded by remember { mutableStateOf(false) }
    var showAudition by remember { mutableStateOf(false) }
    var showAturVisual by remember { mutableStateOf(false) }
    var confirmCancelRender by remember { mutableStateOf(false) }
    val activeSubTab = RenderSubTab.entries.getOrElse(activeSubTabIndex.coerceIn(0, RenderSubTab.entries.lastIndex)) {
        RenderSubTab.TIMELINE
    }

    val renderScroll = rememberScrollState()
    val coroutineScope = rememberCoroutineScope()
    val previewHeight by animateDpAsState(if (previewExpanded) 460.dp else 258.dp, spring(0.78f, 400f), label = "prev_h")

    val parsedMeta = remember(project.sourceBody) { runCatching { ProjectMetadataParser.parse(project.sourceBody) }.getOrNull() }
    val effectiveAudio = remember(project.audioCueOverrides, project.renderSettings.ambiencePreset, parsedMeta) {
        project.effectiveAudioConfig(parsedMeta)
    }
    val effectiveSubtitles = remember(project.subtitleConfig, parsedMeta) { project.effectiveSubtitles(parsedMeta) }
    val activeBgmPreset = if (project.renderSettings.bgmPreset != "none") project.renderSettings.bgmPreset else effectiveAudio.bgmPreset
    val hasVoiceover = project.renderSettings.voiceoverUri.isNotBlank()
    val hasCustomBgm = project.renderSettings.bgmUri.isNotBlank()

    // Real audio duration & waveform previews for VO and BGM
    var voDurationSec by remember(project.renderSettings.voiceoverUri) { mutableStateOf<Int?>(null) }
    var bgmDurationSec by remember(project.renderSettings.bgmUri) { mutableStateOf<Int?>(null) }
    var realVoWaveform by remember(project.renderSettings.voiceoverUri) { mutableStateOf<List<Float>?>(null) }
    var realBgmWaveform by remember(project.renderSettings.bgmUri) { mutableStateOf<List<Float>?>(null) }

    LaunchedEffect(project.renderSettings.voiceoverUri) {
        val uri = project.renderSettings.voiceoverUri
        if (uri.isNotBlank()) {
            voDurationSec = withContext(Dispatchers.IO) { ProceduralAudioEngine.getAudioDurationSeconds(activity, uri) }
            realVoWaveform = withContext(Dispatchers.IO) { ProceduralAudioEngine.computeAudioWaveform(activity, uri, 54) }
        } else {
            voDurationSec = null
            realVoWaveform = null
        }
    }
    LaunchedEffect(project.renderSettings.bgmUri) {
        val uri = project.renderSettings.bgmUri
        if (uri.isNotBlank()) {
            bgmDurationSec = withContext(Dispatchers.IO) { ProceduralAudioEngine.getAudioDurationSeconds(activity, uri) }
            realBgmWaveform = withContext(Dispatchers.IO) { ProceduralAudioEngine.computeAudioWaveform(activity, uri, 54) }
        } else {
            bgmDurationSec = null
            realBgmWaveform = null
        }
    }

    LaunchedEffect(isRendering) {
        if (isRendering) {
            isPlayingPreview = false
            onSelectSubTab(RenderSubTab.EXPORT.ordinal)
            renderScroll.animateScrollTo(0)
        } else if (ready) {
            onPreview(previewFrame, effectivePreviewProfile)
        }
    }
    LaunchedEffect(project.renderSettings.totalFrames()) {
        previewFrame = previewFrame.coerceIn(0, (project.renderSettings.totalFrames() - 1).coerceAtLeast(0))
    }
    val renderHealth = remember(project.sourceBody, project.renderSettings.runtimeMode) {
        ScriptHealthValidator.validate(project.sourceBody, project.renderSettings.runtimeMode)
    }

    LaunchedEffect(
        project.projectId,
        project.sourceBody,
        project.propsValues,
        project.renderSettings,
        project.subtitleConfig,
        project.assetLock,
        previewFrame,
        effectivePreviewProfile,
        ready,
        engineInitializing,
        surfaceLayoutReadyTick,
        externalRefreshTick
    ) {
        onPreviewFrameChanged(previewFrame)
        if (ready && !isRendering) {
            onPreview(previewFrame, effectivePreviewProfile)
        }
    }
    // Authoritative Native AudioTrack Master-Clock AV-Synced Preview Playback (replaces wall-clock delay loop)
    LaunchedEffect(isPlayingPreview, isRendering, ready, previewHalfSpeed, project.projectId, project.renderSettings) {
        if (!isPlayingPreview || isRendering || !ready) {
            activity.syncedPreviewPlayer.stop()
            return@LaunchedEffect
        }
        val rate = if (previewHalfSpeed) 0.5f else 1.0f
        activity.syncedPreviewPlayer.start(
            project = project,
            startFrame = previewFrame,
            playbackRate = rate,
            onFrameTick = { _, _ -> }
        )
        try {
            while (isPlayingPreview && !isRendering && ready) {
                withFrameNanos {
                    val step = activity.syncedPreviewPlayer.pollMasterClock(effectivePreviewProfile)
                    if (step != null && step.shouldRender) {
                        previewFrame = step.targetFrame
                        onDroppedFramesUpdated(step.droppedTotal)
                    }
                }
            }
        } finally {
            activity.syncedPreviewPlayer.stop()
        }
    }

    val pct = if (renderTotal > 0) ((renderDone * 100) / renderTotal).coerceIn(0, 100) else 0
    val elapsedSec = if (isRendering && renderStartMs > 0L) ((System.currentTimeMillis() - renderStartMs).coerceAtLeast(100L) / 1000.0) else 0.0
    val speedFps = if (isRendering && renderDone > 1 && elapsedSec > 0.2) (renderDone / elapsedSec) else 0.0
    val etaSec = if (speedFps > 0.1 && renderTotal > renderDone) ((renderTotal - renderDone) / speedFps).roundToInt() else 0
    val currentPlayheadSec = previewFrame.toDouble() / project.renderSettings.fps.coerceAtLeast(1).toDouble()
    var manualDurationText by remember(project.renderSettings.durationSeconds) {
        mutableStateOf(project.renderSettings.durationSeconds.toString())
    }

    fun syncDurationToAudio() {
        val targetUri = project.renderSettings.voiceoverUri.ifBlank { project.renderSettings.bgmUri }
        if (targetUri.isBlank()) {
            Toast.makeText(activity, "Impor file Voiceover atau BGM terlebih dahulu.", Toast.LENGTH_SHORT).show()
            return
        }
        coroutineScope.launch {
            val audioSec = withContext(Dispatchers.IO) { ProceduralAudioEngine.getAudioDurationSeconds(activity, targetUri) }
            if (audioSec != null) {
                manualDurationText = audioSec.toString()
                onProjectChange(project.copy(renderSettings = project.renderSettings.copy(durationSeconds = audioSec)))
                Toast.makeText(activity, "Durasi disamakan dengan Audio: ${audioSec}s", Toast.LENGTH_SHORT).show()
            } else {
                Toast.makeText(activity, "Gagal membaca durasi file audio.", Toast.LENGTH_SHORT).show()
            }
        }
    }

    PageColumn(scrollState = renderScroll) {

        if (renderHealth.isModeMismatch) {
            Row(
                modifier = Modifier
                    .fillMaxWidth()
                    .liquidGlass(cornerRadius = 18.dp, strong = true, accentTint = p.warningAmber)
                    .padding(horizontal = 13.dp, vertical = 10.dp),
                verticalAlignment = Alignment.CenterVertically,
                horizontalArrangement = Arrangement.spacedBy(10.dp)
            ) {
                StudioIcon(CraftIcon.WARNING, tint = p.warningAmber, size = 16.dp)
                Column(Modifier.weight(1f), verticalArrangement = Arrangement.spacedBy(2.dp)) {
                    Text(
                        text = "Mode Tidak Cocok — Skrip ini format ${renderHealth.intrinsicShortLabel}",
                        color = p.warningAmber,
                        fontSize = 11.5.sp,
                        fontWeight = FontWeight.Bold,
                        fontFamily = StudioSansFamily
                    )
                    Text(
                        text = "Auto-fallback ke ${renderHealth.intrinsicShortLabel} aktif agar preview & MP4 tidak hitam.",
                        color = p.textSecondary,
                        fontSize = 10.5.sp,
                        fontFamily = StudioSansFamily
                    )
                }
                CraftActionChip(
                    label = "Pindah ke Auto (Studio)",
                    filled = true,
                    onClick = {
                        onProjectChange(
                            project.copy(renderSettings = project.renderSettings.copy(runtimeMode = "auto"))
                        )
                    }
                )
            }
        }

        // 1. LIVE PREVIEW STAGE CARD (v12.5 Familiar Studio Preview + v12.0 Aether Capabilities)
        CraftPanel {
            // Header Row 1: Single-line horizontal LIVE PREVIEW + Honest READY • {fps}fps badge
            Row(
                modifier = Modifier.fillMaxWidth(),
                verticalAlignment = Alignment.CenterVertically,
                horizontalArrangement = Arrangement.SpaceBetween
            ) {
                Row(
                    verticalAlignment = Alignment.CenterVertically,
                    horizontalArrangement = Arrangement.spacedBy(8.dp)
                ) {
                    Text(
                        text = if (isRendering) "LIVE RENDER" else "LIVE PREVIEW",
                        color = p.textPrimary,
                        fontSize = 11.5.sp,
                        fontWeight = FontWeight.Bold,
                        fontFamily = StudioMonoFamily,
                        maxLines = 1,
                        softWrap = false
                    )
                    // Quality Toggle: Preview Cepat vs Cinema HD
                    val isCinemaHd = effectivePreviewProfile == PreviewProfile.REFERENCE
                    Box(
                        modifier = Modifier
                            .clip(RoundedCornerShape(8.dp))
                            .background(if (isCinemaHd) p.accent.copy(alpha = 0.16f) else p.surfaceTier2)
                            .border(
                                1.dp,
                                if (isCinemaHd) p.accent.copy(alpha = 0.45f) else p.hairlineBorder,
                                RoundedCornerShape(8.dp)
                            )
                            .clickable(enabled = !isRendering) {
                                previewProfileOverride = if (isCinemaHd) PreviewProfile.FAST_PLAYBACK else PreviewProfile.REFERENCE
                            }
                            .padding(horizontal = 8.dp, vertical = 3.dp)
                            .testTag("preview_profile_toggle")
                    ) {
                        Text(
                            text = if (isCinemaHd) "Cinema HD" else "Preview Cepat",
                            color = if (isCinemaHd) p.accent else p.textSecondary,
                            fontSize = 10.sp,
                            fontWeight = FontWeight.SemiBold,
                            fontFamily = StudioSansFamily,
                            maxLines = 1,
                            softWrap = false
                        )
                    }
                }

                val statusTone = when {
                    !ready || engineInitializing -> StudioStatusTone.ACCENT
                    runtimeError != null || !blankFrameWarning.isNullOrBlank() -> StudioStatusTone.ERROR
                    else -> StudioStatusTone.READY
                }
                val statusLabel = when {
                    !ready -> "Memuat..."
                    engineInitializing -> "Menyiapkan..."
                    runtimeError != null -> "ERROR"
                    !blankFrameWarning.isNullOrBlank() -> "ERROR • Layar Hitam"
                    else -> buildString {
                        append("READY • ${project.renderSettings.fps}fps")
                        if (lastRenderMs > 0.1) append(" • ${lastRenderMs.roundToInt()}ms")
                        append(if (lastUses3d) " • 3D" else " • 2D")
                    }
                }
                StudioStatusBadge(
                    label = statusLabel,
                    tone = statusTone,
                    modifier = Modifier.testTag("render_status_badge")
                )
            }

            // Header Row 2: v12.5 Studio Preview Toolbar (wraps cleanly via FlowRow — zero edge clipping on 360dp portrait)
            FlowRow(
                modifier = Modifier.fillMaxWidth(),
                horizontalArrangement = Arrangement.spacedBy(6.dp),
                verticalArrangement = Arrangement.spacedBy(6.dp)
            ) {
                CraftActionChip(
                    label = "SafeZone",
                    icon = CraftIcon.SAFE_ZONE,
                    filled = project.renderSettings.showSafeZone,
                    onClick = {
                        onProjectChange(
                            project.copy(renderSettings = project.renderSettings.copy(showSafeZone = !project.renderSettings.showSafeZone))
                        )
                    },
                    modifier = Modifier.testTag("safe_zone_toggle")
                )
                CraftActionChip(
                    label = "Cek 9-Frame",
                    icon = CraftIcon.GRID,
                    onClick = {
                        isPlayingPreview = false
                        onOpenContactSheet()
                    },
                    modifier = Modifier.testTag("render_contact_sheet_btn")
                )
                CraftActionChip(
                    label = "Atur Visual",
                    icon = CraftIcon.SLIDERS,
                    filled = showAturVisual,
                    onClick = { showAturVisual = !showAturVisual },
                    modifier = Modifier.testTag("render_atur_visual_btn")
                )
                CraftActionChip(
                    label = if (capturingCover) "Menyimpan..." else "Cover HD",
                    icon = CraftIcon.CAMERA,
                    onClick = {
                        if (!capturingCover && !isRendering && ready) {
                            capturingCover = true
                            activity.renderController.captureFrameToGallery(project, previewFrame) { res ->
                                capturingCover = false
                                res.onSuccess {
                                    Toast.makeText(activity, "Cover 1080p PNG disimpan ke Galeri Pictures", Toast.LENGTH_LONG).show()
                                }.onFailure { err ->
                                    Toast.makeText(activity, err.message ?: "Gagal menyimpan Cover HD", Toast.LENGTH_LONG).show()
                                }
                            }
                        }
                    },
                    modifier = Modifier.testTag("render_cover_hd_btn")
                )
                CraftActionChip(
                    label = if (previewExpanded) "Perkecil" else "Perbesar",
                    icon = if (previewExpanded) CraftIcon.COLLAPSE else CraftIcon.EXPAND,
                    onClick = { previewExpanded = !previewExpanded },
                    modifier = Modifier.testTag("render_expand_btn")
                )
                CraftActionChip(
                    label = "Refresh",
                    icon = CraftIcon.REFRESH,
                    onClick = {
                        if (!isRendering && ready) {
                            isPlayingPreview = false
                            onPreview(previewFrame, previewProfileOverride ?: PreviewProfile.REFERENCE)
                        }
                    },
                    modifier = Modifier.testTag("render_refresh_btn")
                )
            }

            // Preview Canvas Container (Single Persistent WebView Host)
            Box(
                modifier = Modifier
                    .fillMaxWidth()
                    .height(previewHeight)
                    .clip(RoundedCornerShape(14.dp))
                    .background(Color(0xFF06080D))
                    .border(1.dp, p.hairlineBorder, RoundedCornerShape(14.dp)),
                contentAlignment = Alignment.Center
            ) {
                key(webViewGeneration) {
                    AndroidView(
                        factory = {
                            runtime.createWebView().apply {
                                addOnLayoutChangeListener { _, l, t, r, b, oldL, oldT, oldR, oldB ->
                                    val w = r - l
                                    val h = b - t
                                    val oldW = oldR - oldL
                                    val oldH = oldB - oldT
                                    if (w > 0 && h > 0 && (w != oldW || h != oldH)) {
                                        surfaceLayoutReadyTick++
                                    }
                                }
                            }
                        },
                        modifier = Modifier.fillMaxSize(),
                        update = {}
                    )
                }
                if (!isRendering && ready) {
                    StagePreviewTapLayerV125(
                        project = project,
                        previewFrame = previewFrame,
                        isPlaying = isPlayingPreview,
                        previewProfile = effectivePreviewProfile,
                        runtime = runtime,
                        modifier = Modifier.fillMaxSize()
                    )
                }
                if (isRendering && liveBitmap != null) {
                    Image(
                        bitmap = liveBitmap.asImageBitmap(),
                        contentDescription = "Live Render Frame",
                        contentScale = ContentScale.Fit,
                        modifier = Modifier.fillMaxSize().background(Color(0xFF06080D))
                    )
                }
                if (project.renderSettings.showSafeZone && !isRendering) {
                    TikTokSafeZoneOverlay(modifier = Modifier.fillMaxSize())
                }
                if (!isRendering && (!ready || engineInitializing)) {
                    PreviewInitLoadingPill(stageMessage = if (!ready) "Memuat Canvas..." else initStageMessage)
                }
                if (!isRendering && (runtimeError != null || !blankFrameWarning.isNullOrBlank())) {
                    Row(
                        modifier = Modifier
                            .align(Alignment.BottomCenter)
                            .padding(10.dp)
                            .clip(RoundedCornerShape(14.dp))
                            .background(p.modalSurface)
                            .border(1.dp, p.errorRed.copy(alpha = 0.72f), RoundedCornerShape(14.dp))
                            .padding(horizontal = 10.dp, vertical = 7.dp),
                        verticalAlignment = Alignment.CenterVertically,
                        horizontalArrangement = Arrangement.spacedBy(8.dp)
                    ) {
                        StudioIcon(CraftIcon.WARNING, tint = p.errorRed, size = 14.dp)
                        Text(
                            text = when {
                                isAiAutoFixing -> aiAutoFixStatus.ifBlank { "Memperbaiki dengan AI..." }
                                runtimeError?.lineNumber != null -> "Error Baris ${runtimeError.lineNumber}"
                                runtimeError != null -> "Error Runtime Preview"
                                else -> "Layar Preview Hitam"
                            },
                            color = p.textPrimary,
                            fontSize = 10.5.sp,
                            fontWeight = FontWeight.Bold,
                            fontFamily = StudioSansFamily,
                            maxLines = 1,
                            overflow = TextOverflow.Ellipsis,
                            modifier = Modifier.weight(1f, fill = false)
                        )
                        Box(
                            modifier = Modifier
                                .clip(RoundedCornerShape(9.dp))
                                .background(if (isAiAutoFixing) p.accent.copy(alpha = 0.55f) else p.accent)
                                .clickable(enabled = !isAiAutoFixing) { onAutoFix() }
                                .padding(horizontal = 9.dp, vertical = 5.dp)
                                .testTag("render_preview_autofix_ai_btn")
                        ) {
                            Row(
                                verticalAlignment = Alignment.CenterVertically,
                                horizontalArrangement = Arrangement.spacedBy(4.dp)
                            ) {
                                if (isAiAutoFixing) {
                                    CircularProgressIndicator(
                                        modifier = Modifier.size(10.dp),
                                        strokeWidth = 1.5.dp,
                                        color = p.onAccent
                                    )
                                } else {
                                    StudioIcon(CraftIcon.WAND, tint = p.onAccent, size = 11.dp)
                                }
                                Text(
                                    text = if (isAiAutoFixing) "Memperbaiki..." else "Perbaiki dengan AI",
                                    color = p.onAccent,
                                    fontSize = 10.sp,
                                    fontWeight = FontWeight.Bold,
                                    fontFamily = StudioSansFamily,
                                    maxLines = 1,
                                    softWrap = false
                                )
                            }
                        }
                    }
                }
                if (isRendering) {
                    Row(
                        modifier = Modifier
                            .align(Alignment.TopStart)
                            .padding(8.dp)
                            .clip(RoundedCornerShape(7.dp))
                            .background(Color(0xCC0B0D11))
                            .border(1.dp, p.hairlineBorder, RoundedCornerShape(7.dp))
                            .padding(horizontal = 9.dp, vertical = 4.dp),
                        verticalAlignment = Alignment.CenterVertically,
                        horizontalArrangement = Arrangement.spacedBy(6.dp)
                    ) {
                        Box(Modifier.size(7.dp).clip(CircleShape).background(p.errorRed))
                        val fpsTxt = String.format(Locale.US, "%.1f", speedFps)
                        val hudTxt = if (speedFps > 0.1) "LIVE $pct% • $fpsTxt fps • ETA ${etaSec}s" else "LIVE $pct%"
                        Text(hudTxt, color = Color.White, fontSize = 10.sp, fontWeight = FontWeight.Bold, fontFamily = StudioMonoFamily)
                    }
                }
            }

            // Tap-to-Select Floating Transform Gizmo (ONLY when paused and object selected)
            if (!isPlayingPreview && !isRendering && stageSelection?.objectId != null) {
                TransformGizmoCardV125(
                    projectId = project.projectId,
                    projectRevision = projectRevision,
                    selection = stageSelection,
                    runtime = runtime,
                    onCommitTransform = onCommitGizmoTransform,
                    onResetPosition = onResetGizmoObject,
                    onDismiss = { runtime.clearStageSelection() }
                )
            }

            // Scrubber + Frame readout
            val displayFrame = if (isRendering) renderDone else (previewFrame + 1)
            val totalF = project.renderSettings.totalFrames()
            Row(verticalAlignment = Alignment.CenterVertically) {
                Text("Frame $displayFrame / $totalF", color = p.textSecondary, fontSize = 11.sp, fontFamily = StudioMonoFamily)
                Spacer(Modifier.weight(1f))
                Text(
                    "%.2fs / %ds".format(Locale.US, (displayFrame - 1).coerceAtLeast(0).toFloat() / project.renderSettings.fps.coerceAtLeast(1), project.renderSettings.durationSeconds),
                    color = p.textMuted,
                    fontSize = 11.sp,
                    fontFamily = StudioMonoFamily
                )
            }
            CraftSlider(
                value = if (isRendering) renderDone.toFloat() else previewFrame.toFloat(),
                onValueChange = { if (!isRendering) previewFrame = it.roundToInt() },
                valueRange = 0f..(totalF - 1).coerceAtLeast(1).toFloat()
            )

            // Scene Jump Chips
            val scenesList = parsedMeta?.scenes.orEmpty()
            if (scenesList.isNotEmpty()) {
                Row(
                    modifier = Modifier.fillMaxWidth().horizontalScroll(rememberScrollState()),
                    horizontalArrangement = Arrangement.spacedBy(6.dp),
                    verticalAlignment = Alignment.CenterVertically
                ) {
                    scenesList.forEach { scene ->
                        val isActiveScene = currentPlayheadSec >= scene.startSeconds && currentPlayheadSec < scene.endSeconds
                        Box(
                            modifier = Modifier
                                .clip(RoundedCornerShape(7.dp))
                                .background(if (isActiveScene) p.accent else p.surfaceTier2)
                                .border(1.dp, if (isActiveScene) p.accent else p.hairlineBorder, RoundedCornerShape(7.dp))
                                .clickable(enabled = !isRendering) {
                                    isPlayingPreview = false
                                    previewFrame = (scene.startSeconds * project.renderSettings.fps).roundToInt()
                                        .coerceIn(0, (totalF - 1).coerceAtLeast(0))
                                }
                                .padding(horizontal = 9.dp, vertical = 5.dp)
                        ) {
                            Text(
                                text = "${scene.label} (${scene.startSeconds.roundToInt()}s)",
                                color = if (isActiveScene) p.onAccent else p.textPrimary,
                                fontSize = 10.sp,
                                fontWeight = if (isActiveScene) FontWeight.Bold else FontWeight.Medium,
                                maxLines = 1,
                                softWrap = false
                            )
                        }
                    }
                }
            }

            // Transport controls — 2-row responsive layout (zero "..." / "1...." / "Exp..." ellipsis on 360dp portrait)
            Column(
                modifier = Modifier.fillMaxWidth(),
                verticalArrangement = Arrangement.spacedBy(6.dp)
            ) {
                Row(
                    modifier = Modifier.fillMaxWidth(),
                    horizontalArrangement = Arrangement.spacedBy(6.dp),
                    verticalAlignment = Alignment.CenterVertically
                ) {
                    CraftPrimaryCta(
                        text = if (isPlayingPreview) "Jeda" else "Putar",
                        icon = if (isPlayingPreview) CraftIcon.PAUSE else CraftIcon.PLAY,
                        onClick = { isPlayingPreview = !isPlayingPreview },
                        enabled = ready && !isRendering,
                        modifier = Modifier.weight(1.25f).testTag("render_play_pause_btn")
                    )
                    CraftSecondaryCta(
                        text = "Export",
                        onClick = { onSelectSubTab(RenderSubTab.EXPORT.ordinal) },
                        enabled = !isRendering,
                        modifier = Modifier.weight(0.95f).testTag("render_jump_export_btn")
                    )
                }
                Row(
                    modifier = Modifier.fillMaxWidth(),
                    horizontalArrangement = Arrangement.spacedBy(6.dp),
                    verticalAlignment = Alignment.CenterVertically
                ) {
                    CraftSecondaryCta(
                        text = "-1F",
                        onClick = {
                            isPlayingPreview = false
                            previewFrame = (previewFrame - 1).coerceAtLeast(0)
                        },
                        enabled = ready && !isRendering,
                        modifier = Modifier.weight(1f).testTag("render_prev_frame_btn")
                    )
                    CraftSecondaryCta(
                        text = "+1F",
                        onClick = {
                            isPlayingPreview = false
                            previewFrame = (previewFrame + 1).coerceAtMost((totalF - 1).coerceAtLeast(0))
                        },
                        enabled = ready && !isRendering,
                        modifier = Modifier.weight(1f).testTag("render_next_frame_btn")
                    )
                    CraftSecondaryCta(
                        text = if (previewHalfSpeed) "0.5x" else "1.0x",
                        onClick = { previewHalfSpeed = !previewHalfSpeed },
                        enabled = ready && !isRendering,
                        modifier = Modifier.weight(1f).testTag("render_speed_toggle_btn")
                    )
                }
            }
        }

        // Collapsible "Atur Visual" Inspector (v12.0 LookDev & VisualInspectorEngineV12)
        if (showAturVisual && !isRendering) {
            AturVisualSheetV125(
                baseLookdevValues = emptyMap(),
                overridesJson = overridesJson,
                canUndo = canUndoInspector,
                onPreviewOverride = onPreviewInspectorOverride,
                onCommitOverride = onCommitInspectorOverride,
                onResetAll = onResetInspectorOverrides,
                onUndo = onUndoInspector,
                onClose = { showAturVisual = false }
            )
        }

        // Slim diagnostic banner (hidden when healthy; shows expandable Liquid Glass diagnostics on error/warning)
        if (runtimeError != null || !blankFrameWarning.isNullOrBlank()) {
            ErrorDiagnosticBanner(
                activity = activity,
                error = runtimeError,
                blankFrameWarning = blankFrameWarning,
                onAutoFix = onAutoFix,
                onDismiss = onDismissRuntimeError,
                project = project,
                networkMode = networkMode,
                currentFrame = previewFrame,
                onUndoAutoFix = if (canUndoAutoFix) onUndoAutoFix else null
            )
        }

        // 2. SEGMENTED SUB-TABS (Timeline | Audio | Tampilan | Export)
        Row(
            modifier = Modifier
                .fillMaxWidth()
                .clip(RoundedCornerShape(12.dp))
                .background(p.surfaceTier2)
                .border(1.dp, p.hairlineBorder, RoundedCornerShape(12.dp))
                .padding(3.dp),
            horizontalArrangement = Arrangement.spacedBy(3.dp)
        ) {
            RenderSubTab.entries.forEach { tab ->
                val sel = activeSubTab == tab
                Row(
                    modifier = Modifier
                        .weight(1f)
                        .clip(RoundedCornerShape(9.dp))
                        .background(if (sel) p.surfaceTier1 else Color.Transparent)
                        .border(if (sel) 1.dp else 0.dp, if (sel) p.accent.copy(alpha = 0.35f) else Color.Transparent, RoundedCornerShape(9.dp))
                        .clickable { onSelectSubTab(tab.ordinal) }
                        .padding(vertical = 9.dp)
                        .testTag("render_subtab_${tab.name.lowercase(Locale.US)}"),
                    horizontalArrangement = Arrangement.Center,
                    verticalAlignment = Alignment.CenterVertically
                ) {
                    Text(
                        text = tab.label,
                        color = if (sel) p.accent else p.textSecondary,
                        fontSize = 11.5.sp,
                        fontWeight = if (sel) FontWeight.Bold else FontWeight.Medium,
                        maxLines = 1,
                        softWrap = false
                    )
                }
            }
        }

        // 3. ACTIVE SUB-TAB CONTENT
        when (activeSubTab) {
            RenderSubTab.TIMELINE -> {
                val modularScenes = modularManifest?.scenes.orEmpty()
                val metaScenes = parsedMeta?.scenes.orEmpty()
                if (modularScenes.size > 1 || metaScenes.size > 1) {
                    CraftPanel {
                        Row(
                            modifier = Modifier.fillMaxWidth(),
                            verticalAlignment = Alignment.CenterVertically,
                            horizontalArrangement = Arrangement.SpaceBetween
                        ) {
                            Column(Modifier.weight(1f)) {
                                Text(
                                    text = "Multi-Scene Clips",
                                    color = p.textPrimary,
                                    fontSize = 13.sp,
                                    fontWeight = FontWeight.Bold,
                                    fontFamily = StudioSansFamily
                                )
                                Text(
                                    text = "Ketuk adegan untuk melompat cepat ke posisi frame.",
                                    color = p.textSecondary,
                                    fontSize = 11.sp
                                )
                            }
                            StudioStatusBadge(
                                label = "${if (modularScenes.size > 1) modularScenes.size else metaScenes.size} Adegan",
                                tone = StudioStatusTone.ACCENT
                            )
                        }
                        Row(
                            modifier = Modifier.fillMaxWidth().horizontalScroll(rememberScrollState()),
                            horizontalArrangement = Arrangement.spacedBy(8.dp)
                        ) {
                            val fpsSafe = project.renderSettings.fps.coerceAtLeast(1)
                            val totalF = project.renderSettings.totalFrames().coerceAtLeast(1)
                            if (modularScenes.size > 1) {
                                modularScenes.forEachIndexed { idx, scEntry ->
                                    val endF = scEntry.startFrame + scEntry.durationInFrames
                                    val isAct = previewFrame in scEntry.startFrame until endF
                                    val durSec = scEntry.durationInFrames.toDouble() / fpsSafe.toDouble()
                                    val startSec = scEntry.startFrame.toDouble() / fpsSafe.toDouble()
                                    Column(
                                        modifier = Modifier
                                            .clip(RoundedCornerShape(11.dp))
                                            .background(if (isAct) p.accent.copy(alpha = 0.2f) else p.surfaceTier2)
                                            .border(1.dp, if (isAct) p.accent else p.hairlineBorder, RoundedCornerShape(11.dp))
                                            .clickable(enabled = !isRendering) {
                                                isPlayingPreview = false
                                                previewFrame = scEntry.startFrame.coerceIn(0, (totalF - 1).coerceAtLeast(0))
                                            }
                                            .padding(horizontal = 11.dp, vertical = 8.dp)
                                            .testTag("timeline_scene_clip_$idx"),
                                        verticalArrangement = Arrangement.spacedBy(2.dp)
                                    ) {
                                        Text(
                                            text = scEntry.id.replace('_', ' ').replaceFirstChar { it.uppercase() },
                                            color = if (isAct) p.accent else p.textPrimary,
                                            fontSize = 11.5.sp,
                                            fontWeight = FontWeight.Bold,
                                            maxLines = 1
                                        )
                                        Text(
                                            text = "%.1fs • durasi %.1fs".format(Locale.US, startSec, durSec),
                                            color = p.textMuted,
                                            fontSize = 10.sp,
                                            fontFamily = StudioMonoFamily
                                        )
                                    }
                                }
                            } else {
                                metaScenes.forEachIndexed { idx, scene ->
                                    val isAct = currentPlayheadSec >= scene.startSeconds && currentPlayheadSec < scene.endSeconds
                                    val durSec = (scene.endSeconds - scene.startSeconds).coerceAtLeast(0.1)
                                    Column(
                                        modifier = Modifier
                                            .clip(RoundedCornerShape(11.dp))
                                            .background(if (isAct) p.accent.copy(alpha = 0.2f) else p.surfaceTier2)
                                            .border(1.dp, if (isAct) p.accent else p.hairlineBorder, RoundedCornerShape(11.dp))
                                            .clickable(enabled = !isRendering) {
                                                isPlayingPreview = false
                                                previewFrame = (scene.startSeconds * fpsSafe).roundToInt()
                                                    .coerceIn(0, (totalF - 1).coerceAtLeast(0))
                                            }
                                            .padding(horizontal = 11.dp, vertical = 8.dp)
                                            .testTag("timeline_scene_clip_$idx"),
                                        verticalArrangement = Arrangement.spacedBy(2.dp)
                                    ) {
                                        Text(
                                            text = scene.label,
                                            color = if (isAct) p.accent else p.textPrimary,
                                            fontSize = 11.5.sp,
                                            fontWeight = FontWeight.Bold,
                                            maxLines = 1
                                        )
                                        Text(
                                            text = "%.1fs • durasi %.1fs".format(Locale.US, scene.startSeconds, durSec),
                                            color = p.textMuted,
                                            fontSize = 10.sp,
                                            fontFamily = StudioMonoFamily
                                        )
                                    }
                                }
                            }
                        }
                    }
                }

                CraftPanel {
                    Row(verticalAlignment = Alignment.CenterVertically) {
                        Column(Modifier.weight(1f)) {
                            Text("Mini-NLE Timeline", color = p.textPrimary, fontSize = 13.5.sp, fontWeight = FontWeight.Bold, fontFamily = StudioSansFamily)
                            Text("Geser pin SFX, atur Pan/Pitch/Reverb, atau lompat antar adegan.", color = p.textSecondary, fontSize = 11.sp)
                        }
                        CraftActionChip("${SfxCatalog.ALL.size} SFX", icon = CraftIcon.AUDIO_WAVE, onClick = { showAudition = true })
                    }

                    AudioCueTimelineStrip(
                        activity = activity,
                        audioConfig = effectiveAudio,
                        durationSeconds = project.renderSettings.durationSeconds,
                        currentPlayheadSec = currentPlayheadSec,
                        hasUnsyncedOverrides = project.audioCueOverrides != null,
                        onCuesChanged = { newCues ->
                            onProjectChange(project.copy(audioCueOverrides = newCues))
                        },
                        onWriteBackToCode = {
                            val updatedSource = ProjectMetadataParser.writeBackMetadata(
                                source = project.sourceBody,
                                cues = effectiveAudio.cues
                            )
                            onProjectChange(project.copy(sourceBody = updatedSource, audioCueOverrides = null))
                            Toast.makeText(activity, "Pin SFX ditulis ke /*<studio-meta>*/", Toast.LENGTH_SHORT).show()
                        },
                        scenes = parsedMeta?.scenes.orEmpty(),
                        subtitles = effectiveSubtitles,
                        bgmPreset = activeBgmPreset,
                        realVoWaveform = realVoWaveform,
                        realBgmWaveform = realBgmWaveform,
                        onSeekSeconds = { targetSec ->
                            if (!isRendering) {
                                isPlayingPreview = false
                                previewFrame = (targetSec * project.renderSettings.fps).roundToInt()
                                    .coerceIn(0, (project.renderSettings.totalFrames() - 1).coerceAtLeast(0))
                            }
                        }
                    )
                }
            }

            RenderSubTab.AUDIO -> {
                CraftPanel {
                    Row(verticalAlignment = Alignment.CenterVertically) {
                        Column(Modifier.weight(1f)) {
                            Text("Mixer 4-Track Audio", color = p.textPrimary, fontSize = 13.5.sp, fontWeight = FontWeight.Bold, fontFamily = StudioSansFamily)
                            Text("Voiceover • BGM • SFX • Ambience & Mastering -14 LUFS", color = p.textSecondary, fontSize = 11.sp)
                        }
                        CraftSwitch(
                            checked = project.renderSettings.includeAudio,
                            onCheckedChange = { onProjectChange(project.copy(renderSettings = project.renderSettings.copy(includeAudio = it))) }
                        )
                    }

                    if (project.renderSettings.includeAudio) {
                        // Track 1: Voiceover & Auto-Karaoke
                        val hasSubtitleData = effectiveSubtitles.cues.isNotEmpty() || effectiveSubtitles.rawSrt.isNotBlank()
                        Column(
                            modifier = Modifier
                                .fillMaxWidth()
                                .clip(RoundedCornerShape(12.dp))
                                .background(p.surfaceTier2)
                                .border(1.dp, p.hairlineBorder, RoundedCornerShape(12.dp))
                                .padding(11.dp),
                            verticalArrangement = Arrangement.spacedBy(8.dp)
                        ) {
                            Row(verticalAlignment = Alignment.CenterVertically, horizontalArrangement = Arrangement.spacedBy(6.dp)) {
                                Column(Modifier.weight(1f)) {
                                    Text("Track 1 — Voiceover & Auto-Karaoke", color = p.textPrimary, fontSize = 11.5.sp, fontWeight = FontWeight.SemiBold)
                                    Text(
                                        if (hasVoiceover) "${project.renderSettings.voiceoverName} (${voDurationSec ?: "?"}s, +${"%.1f".format(Locale.US, project.renderSettings.voiceoverOffsetSec)}s)"
                                        else "Belum ada VO. Impor WAV/MP3/M4A.",
                                        color = if (hasVoiceover) p.accent else p.textMuted,
                                        fontSize = 10.5.sp,
                                        maxLines = 1,
                                        overflow = TextOverflow.Ellipsis
                                    )
                                }
                                CraftActionChip(if (hasVoiceover) "Ganti" else "Impor VO", icon = CraftIcon.UPLOAD, onClick = onPickVoiceover)
                                if (hasVoiceover) {
                                    Box(
                                        modifier = Modifier
                                            .size(30.dp)
                                            .clip(RoundedCornerShape(8.dp))
                                            .background(p.errorRed.copy(alpha = 0.14f))
                                            .clickable {
                                                onProjectChange(project.copy(renderSettings = project.renderSettings.copy(voiceoverUri = "", voiceoverName = "", voiceoverOffsetSec = 0f)))
                                            },
                                        contentAlignment = Alignment.Center
                                    ) {
                                        StudioIcon(CraftIcon.TRASH, tint = p.errorRed, size = 13.dp)
                                    }
                                }
                            }
                            realVoWaveform?.let { bars ->
                                MiniAudioWaveformStrip(bars = bars, barColor = p.accent)
                            }
                            Row(verticalAlignment = Alignment.CenterVertically, horizontalArrangement = Arrangement.spacedBy(8.dp)) {
                                Text("Vol ${(project.renderSettings.voiceoverVolume * 100).roundToInt()}%", color = p.textSecondary, fontSize = 10.5.sp, fontFamily = StudioMonoFamily, modifier = Modifier.width(62.dp))
                                CraftSlider(
                                    value = project.renderSettings.voiceoverVolume,
                                    onValueChange = { onProjectChange(project.copy(renderSettings = project.renderSettings.copy(voiceoverVolume = it))) },
                                    valueRange = 0f..1.5f,
                                    modifier = Modifier.weight(1f)
                                )
                            }
                            Row(horizontalArrangement = Arrangement.spacedBy(6.dp)) {
                                CraftActionChip("Offset +0.5s", onClick = {
                                    val nextOff = ((project.renderSettings.voiceoverOffsetSec + 0.5f) % 5.0f)
                                    onProjectChange(project.copy(renderSettings = project.renderSettings.copy(voiceoverOffsetSec = nextOff)))
                                })
                                if (hasVoiceover || hasCustomBgm) {
                                    CraftActionChip("Ikuti Audio VO/BGM", filled = false, onClick = { syncDurationToAudio() })
                                }
                            }
                            HorizontalDivider(color = p.hairlineBorder)
                            Row(verticalAlignment = Alignment.CenterVertically, horizontalArrangement = Arrangement.spacedBy(8.dp)) {
                                Column(Modifier.weight(1f)) {
                                    Text("Auto-Karaoke Subtitle", color = p.textPrimary, fontSize = 11.5.sp, fontWeight = FontWeight.Medium)
                                    Text(
                                        if (hasSubtitleData) "Siap (${effectiveSubtitles.cues.size} segmen subtitle aktif)"
                                        else "Tambahkan teks subtitle di tab Tampilan untuk mengaktifkan Auto-Karaoke.",
                                        color = if (hasSubtitleData) p.readyGreen else p.textMuted,
                                        fontSize = 10.sp
                                    )
                                }
                                CraftSwitch(
                                    checked = effectiveSubtitles.enabled && hasSubtitleData,
                                    onCheckedChange = { enable ->
                                        if (!hasSubtitleData && enable) {
                                            onSelectSubTab(RenderSubTab.DISPLAY.ordinal)
                                            Toast.makeText(activity, "Isi subtitle di tab Tampilan terlebih dahulu.", Toast.LENGTH_SHORT).show()
                                        } else {
                                            onProjectChange(project.copy(subtitleConfig = effectiveSubtitles.copy(enabled = enable)))
                                        }
                                    }
                                )
                            }
                        }

                        // Track 2: BGM & Auto-Ducking
                        Column(
                            modifier = Modifier
                                .fillMaxWidth()
                                .clip(RoundedCornerShape(12.dp))
                                .background(p.surfaceTier2)
                                .border(1.dp, p.hairlineBorder, RoundedCornerShape(12.dp))
                                .padding(11.dp),
                            verticalArrangement = Arrangement.spacedBy(8.dp)
                        ) {
                            Row(verticalAlignment = Alignment.CenterVertically, horizontalArrangement = Arrangement.spacedBy(6.dp)) {
                                Column(Modifier.weight(1f)) {
                                    Text("Track 2 — BGM & Auto-Ducking", color = p.textPrimary, fontSize = 11.5.sp, fontWeight = FontWeight.SemiBold)
                                    Text(
                                        if (hasCustomBgm) "${project.renderSettings.bgmName} (${bgmDurationSec ?: "?"}s)"
                                        else "Preset: $activeBgmPreset",
                                        color = if (hasCustomBgm || activeBgmPreset != "none") p.readyGreen else p.textMuted,
                                        fontSize = 10.5.sp,
                                        maxLines = 1,
                                        overflow = TextOverflow.Ellipsis
                                    )
                                }
                                if (activeBgmPreset != "none" && !hasCustomBgm) {
                                    CraftActionChip("Tes BGM", icon = CraftIcon.PLAY, onClick = { AudioAuditionPlayer.playBgmPreset(activeBgmPreset) })
                                }
                                CraftActionChip(if (hasCustomBgm) "Ganti" else "Impor MP3", icon = CraftIcon.UPLOAD, onClick = onPickBgm)
                                if (hasCustomBgm) {
                                    Box(
                                        modifier = Modifier
                                            .size(30.dp)
                                            .clip(RoundedCornerShape(8.dp))
                                            .background(p.errorRed.copy(alpha = 0.14f))
                                            .clickable {
                                                onProjectChange(project.copy(renderSettings = project.renderSettings.copy(bgmUri = "", bgmName = "")))
                                            },
                                        contentAlignment = Alignment.Center
                                    ) {
                                        StudioIcon(CraftIcon.TRASH, tint = p.errorRed, size = 13.dp)
                                    }
                                }
                            }
                            realBgmWaveform?.let { bars ->
                                MiniAudioWaveformStrip(bars = bars, barColor = p.readyGreen)
                            }
                            Row(
                                modifier = Modifier.fillMaxWidth().horizontalScroll(rememberScrollState()),
                                horizontalArrangement = Arrangement.spacedBy(6.dp)
                            ) {
                                val allBgm = listOf("none" to "Off") + SfxCatalog.BGM_PRESETS.map { it.id to it.id }
                                allBgm.forEach { (presetId, label) ->
                                    val isSel = activeBgmPreset == presetId && !hasCustomBgm
                                    Box(
                                        modifier = Modifier
                                            .clip(RoundedCornerShape(7.dp))
                                            .background(if (isSel) p.accent else p.surfaceTier1)
                                            .border(1.dp, if (isSel) p.accent else p.hairlineBorder, RoundedCornerShape(7.dp))
                                            .clickable {
                                                onProjectChange(project.copy(renderSettings = project.renderSettings.copy(bgmPreset = presetId, bgmUri = "", bgmName = "")))
                                                if (presetId != "none") AudioAuditionPlayer.playBgmPreset(presetId) else AudioAuditionPlayer.stop()
                                            }
                                            .padding(horizontal = 9.dp, vertical = 5.dp)
                                    ) {
                                        Text(label, color = if (isSel) p.onAccent else p.textPrimary, fontSize = 10.sp, fontWeight = if (isSel) FontWeight.Bold else FontWeight.Medium, maxLines = 1, softWrap = false)
                                    }
                                }
                            }
                            Row(verticalAlignment = Alignment.CenterVertically, horizontalArrangement = Arrangement.spacedBy(8.dp)) {
                                Text("Vol ${(project.renderSettings.bgmVolume * 100).roundToInt()}%", color = p.textSecondary, fontSize = 10.5.sp, fontFamily = StudioMonoFamily, modifier = Modifier.width(62.dp))
                                CraftSlider(
                                    value = project.renderSettings.bgmVolume,
                                    onValueChange = { onProjectChange(project.copy(renderSettings = project.renderSettings.copy(bgmVolume = it))) },
                                    valueRange = 0f..1.5f,
                                    modifier = Modifier.weight(1f)
                                )
                            }
                            HorizontalDivider(color = p.hairlineBorder)
                            Row(verticalAlignment = Alignment.CenterVertically) {
                                Column(Modifier.weight(1f)) {
                                    Text("Auto-Ducking BGM", color = p.textPrimary, fontSize = 11.5.sp, fontWeight = FontWeight.Medium)
                                    Text("Turunkan BGM otomatis saat VO atau Impact SFX berbunyi", color = p.textMuted, fontSize = 10.sp)
                                }
                                CraftSwitch(
                                    checked = project.renderSettings.autoDucking,
                                    onCheckedChange = { onProjectChange(project.copy(renderSettings = project.renderSettings.copy(autoDucking = it))) }
                                )
                            }
                            if (project.renderSettings.autoDucking) {
                                Row(verticalAlignment = Alignment.CenterVertically, horizontalArrangement = Arrangement.spacedBy(8.dp)) {
                                    Text(
                                        "Duck ${(project.renderSettings.duckingStrength * 100).roundToInt()}%",
                                        color = p.accent,
                                        fontSize = 10.5.sp,
                                        fontFamily = StudioMonoFamily,
                                        modifier = Modifier.width(62.dp)
                                    )
                                    CraftSlider(
                                        value = project.renderSettings.duckingStrength,
                                        onValueChange = {
                                            onProjectChange(project.copy(renderSettings = project.renderSettings.copy(duckingStrength = it.coerceIn(0f, 1f))))
                                        },
                                        valueRange = 0f..1f,
                                        modifier = Modifier.weight(1f).testTag("audio_ducking_strength_slider")
                                    )
                                }
                            }
                        }

                        // Track 3: Studio SFX & Foley
                        Column(
                            modifier = Modifier
                                .fillMaxWidth()
                                .clip(RoundedCornerShape(12.dp))
                                .background(p.surfaceTier2)
                                .border(1.dp, p.hairlineBorder, RoundedCornerShape(12.dp))
                                .padding(11.dp),
                            verticalArrangement = Arrangement.spacedBy(6.dp)
                        ) {
                            Row(verticalAlignment = Alignment.CenterVertically, horizontalArrangement = Arrangement.spacedBy(8.dp)) {
                                Text("Track 3 — SFX & Foley (${(project.renderSettings.sfxVolume * 100).roundToInt()}%)", color = p.textPrimary, fontSize = 11.5.sp, fontWeight = FontWeight.SemiBold, modifier = Modifier.weight(1f))
                                CraftActionChip("Katalog ${SfxCatalog.ALL.size} SFX", icon = CraftIcon.PLAY, onClick = { showAudition = true })
                            }
                            CraftSlider(
                                value = project.renderSettings.sfxVolume,
                                onValueChange = { onProjectChange(project.copy(renderSettings = project.renderSettings.copy(sfxVolume = it))) },
                                valueRange = 0f..1.5f
                            )
                        }

                        // Track 4: Ambience & -14 LUFS Auto-Master
                        Column(
                            modifier = Modifier
                                .fillMaxWidth()
                                .clip(RoundedCornerShape(12.dp))
                                .background(p.surfaceTier2)
                                .border(1.dp, p.hairlineBorder, RoundedCornerShape(12.dp))
                                .padding(11.dp),
                            verticalArrangement = Arrangement.spacedBy(8.dp)
                        ) {
                            Row(verticalAlignment = Alignment.CenterVertically) {
                                Text("Track 4 — Ambience (${effectiveAudio.ambience})", color = p.textPrimary, fontSize = 11.5.sp, fontWeight = FontWeight.SemiBold, modifier = Modifier.weight(1f))
                                Text("${(project.renderSettings.ambienceVolume * 100).roundToInt()}%", color = p.textPrimary, fontSize = 11.sp, fontFamily = StudioMonoFamily)
                            }
                            Row(
                                modifier = Modifier.fillMaxWidth().horizontalScroll(rememberScrollState()),
                                horizontalArrangement = Arrangement.spacedBy(6.dp)
                            ) {
                                val ambOptions = listOf("none" to "Skrip / Off") + SfxCatalog.AMBIENCE_ONLY.map { it.id to it.id }
                                ambOptions.forEach { (ambId, label) ->
                                    val isSel = project.renderSettings.ambiencePreset == ambId
                                    Box(
                                        modifier = Modifier
                                            .clip(RoundedCornerShape(7.dp))
                                            .background(if (isSel) p.accent else p.surfaceTier1)
                                            .border(1.dp, if (isSel) p.accent else p.hairlineBorder, RoundedCornerShape(7.dp))
                                            .clickable {
                                                onProjectChange(project.copy(renderSettings = project.renderSettings.copy(ambiencePreset = ambId)))
                                            }
                                            .padding(horizontal = 9.dp, vertical = 5.dp)
                                    ) {
                                        Text(label, color = if (isSel) p.onAccent else p.textPrimary, fontSize = 10.sp, fontWeight = if (isSel) FontWeight.Bold else FontWeight.Medium, maxLines = 1, softWrap = false)
                                    }
                                }
                            }
                            CraftSlider(
                                value = project.renderSettings.ambienceVolume,
                                onValueChange = { onProjectChange(project.copy(renderSettings = project.renderSettings.copy(ambienceVolume = it))) },
                                valueRange = 0f..1.5f
                            )
                            HorizontalDivider(color = p.hairlineBorder)
                            Row(verticalAlignment = Alignment.CenterVertically, horizontalArrangement = Arrangement.spacedBy(8.dp)) {
                                Column(Modifier.weight(1f), verticalArrangement = Arrangement.spacedBy(3.dp)) {
                                    Row(verticalAlignment = Alignment.CenterVertically, horizontalArrangement = Arrangement.spacedBy(6.dp)) {
                                        Text("-14 LUFS Auto-Master", color = p.textPrimary, fontSize = 11.5.sp, fontWeight = FontWeight.SemiBold)
                                        val lufsLabel = exportState.lastMasteredLufs?.let {
                                            "%.1f LUFS".format(Locale.US, it)
                                        } ?: if (project.renderSettings.autoMasterLufs) "Aktif saat Export" else "Nonaktif"
                                        StudioStatusBadge(
                                            label = lufsLabel,
                                            tone = when {
                                                exportState.lastMasteredLufs != null -> StudioStatusTone.READY
                                                project.renderSettings.autoMasterLufs -> StudioStatusTone.ACCENT
                                                else -> StudioStatusTone.NEUTRAL
                                            }
                                        )
                                    }
                                    Text(
                                        "Normalisasi loudness standar broadcast & true-peak limiter -1.0 dBTP.",
                                        color = p.textMuted,
                                        fontSize = 10.sp
                                    )
                                }
                                CraftSwitch(
                                    checked = project.renderSettings.autoMasterLufs,
                                    onCheckedChange = {
                                        onProjectChange(project.copy(renderSettings = project.renderSettings.copy(autoMasterLufs = it)))
                                    }
                                )
                            }
                        }
                    }
                }
            }

            RenderSubTab.DISPLAY -> {
                CraftPanel {
                    Text("Pengaturan Tampilan & Durasi", color = p.textPrimary, fontSize = 13.5.sp, fontWeight = FontWeight.Bold, fontFamily = StudioSansFamily)
                    CraftSegmentBar("Aspect Ratio", listOf("9:16", "16:9", "1:1", "4:5"), project.renderSettings.aspect) {
                        onProjectChange(project.copy(renderSettings = project.renderSettings.copy(aspect = it)))
                    }
                    CraftSegmentBar("Resolusi (Sisi Pendek)", listOf("480", "720", "1080", "1440", "2160"), project.renderSettings.longEdge.toString()) {
                        onProjectChange(project.copy(renderSettings = project.renderSettings.copy(longEdge = it.toInt())))
                    }
                    if (project.renderSettings.longEdge >= 2160) {
                        Text(
                            text = "Catatan 4K (2160p): Membutuhkan encoder hardware H.264 4K. Jika perangkat membatasi bitrate/memori, gunakan 1080p atau 1440p.",
                            color = p.warningAmber,
                            fontSize = 10.5.sp,
                            lineHeight = 14.5.sp
                        )
                    }
                    CraftSegmentBar("Frame Rate (FPS)", listOf("24", "30", "60"), project.renderSettings.fps.toString()) {
                        onProjectChange(project.copy(renderSettings = project.renderSettings.copy(fps = it.toInt())))
                    }
                    val blurSelected = when (maxOf(project.renderSettings.motionBlurSamples, project.renderSettings.temporalSampleCount)) {
                        in 4..8 -> "4x Cinema"
                        2 -> "2x"
                        else -> "Off"
                    }
                    CraftSegmentBar("Motion Blur & Sub-Frame", listOf("Off", "2x", "4x Cinema"), blurSelected) { pick ->
                        val samples = when (pick) { "4x Cinema" -> 4; "2x" -> 2; else -> 1 }
                        onProjectChange(
                            project.copy(
                                renderSettings = project.renderSettings.copy(
                                    motionBlurSamples = samples,
                                    temporalSampleCount = samples
                                )
                            )
                        )
                    }
                    CraftSegmentBar("Kualitas Bitrate", listOf("low", "medium", "high", "ultra"), project.renderSettings.quality) {
                        onProjectChange(project.copy(renderSettings = project.renderSettings.copy(quality = it)))
                    }
                    CraftSegmentBar("Overlay Export Mode", StudioProject.OVERLAY_EXPORT_MODES, project.renderSettings.overlayExportMode) { mode ->
                        onProjectChange(project.copy(renderSettings = project.renderSettings.copy(overlayExportMode = mode)))
                    }

                    // Color Grading (includes AgX Cinema + all v11.5 LUTs)
                    Text("Color Grading (LookDev & LUT)", color = p.textSecondary, fontSize = 11.5.sp, fontWeight = FontWeight.Medium)
                    Row(
                        modifier = Modifier.fillMaxWidth().horizontalScroll(rememberScrollState()),
                        horizontalArrangement = Arrangement.spacedBy(6.dp)
                    ) {
                        StudioProject.COLOR_GRADE_PRESETS.forEach { preset ->
                            val isSel = project.renderSettings.colorGradePreset == preset
                            val displayName = when (preset) {
                                "none" -> "None"
                                "agx_cinema" -> "AgX Cinema"
                                "cinema_teal_orange" -> "Teal & Orange"
                                "kodak_2383" -> "Kodak 2383"
                                "fuji_warm_film" -> "Fuji Warm"
                                "pixar_vibrant" -> "Pixar Vibrant"
                                "kinfolk_editorial" -> "Kinfolk"
                                "apple_clean" -> "Apple Clean"
                                "moonlight_blue" -> "Moonlight"
                                "botanical_rich" -> "Botanical"
                                "noir_gold" -> "Noir Gold"
                                else -> preset
                            }
                            Box(
                                modifier = Modifier
                                    .clip(RoundedCornerShape(8.dp))
                                    .background(if (isSel) p.accent else p.surfaceTier2)
                                    .border(1.dp, if (isSel) p.accent else p.hairlineBorder, RoundedCornerShape(8.dp))
                                    .clickable {
                                        onProjectChange(project.copy(renderSettings = project.renderSettings.copy(colorGradePreset = preset)))
                                    }
                                    .padding(horizontal = 10.dp, vertical = 6.dp)
                                    .testTag("color_grade_$preset")
                            ) {
                                Text(displayName, color = if (isSel) p.onAccent else p.textPrimary, fontSize = 10.5.sp, fontWeight = if (isSel) FontWeight.Bold else FontWeight.Medium)
                            }
                        }
                    }

                    // Duration picker
                    Row(verticalAlignment = Alignment.CenterVertically) {
                        Text("Durasi Video (1s - 180s)", color = p.textSecondary, fontSize = 11.5.sp, modifier = Modifier.weight(1f))
                        Text(
                            "${project.renderSettings.durationSeconds}s (${ProjectMetadataParser.formatDurationMmSs(project.renderSettings.durationSeconds)})",
                            color = p.accent,
                            fontSize = 11.5.sp,
                            fontWeight = FontWeight.Bold,
                            fontFamily = StudioMonoFamily
                        )
                    }
                    Row(
                        modifier = Modifier.fillMaxWidth().horizontalScroll(rememberScrollState()),
                        horizontalArrangement = Arrangement.spacedBy(6.dp)
                    ) {
                        listOf(5, 10, 15, 30, 45, 60, 90, 120, 150, 180).forEach { sec ->
                            val isSel = project.renderSettings.durationSeconds == sec
                            Box(
                                modifier = Modifier
                                    .clip(RoundedCornerShape(8.dp))
                                    .background(if (isSel) p.accent else p.surfaceTier2)
                                    .border(1.dp, if (isSel) p.accent else p.hairlineBorder, RoundedCornerShape(8.dp))
                                    .clickable {
                                        manualDurationText = sec.toString()
                                        onProjectChange(project.copy(renderSettings = project.renderSettings.copy(durationSeconds = sec)))
                                    }
                                    .padding(horizontal = 10.dp, vertical = 6.dp)
                            ) {
                                Text("${sec}s", color = if (isSel) p.onAccent else p.textPrimary, fontSize = 10.5.sp, fontFamily = StudioMonoFamily, fontWeight = FontWeight.SemiBold)
                            }
                        }
                    }
                    Row(verticalAlignment = Alignment.CenterVertically, horizontalArrangement = Arrangement.spacedBy(8.dp)) {
                        Box(
                            modifier = Modifier
                                .weight(1f)
                                .clip(RoundedCornerShape(9.dp))
                                .background(p.surfaceTier2)
                                .border(1.dp, p.hairlineBorder, RoundedCornerShape(9.dp))
                                .padding(horizontal = 10.dp, vertical = 8.dp)
                        ) {
                            BasicTextField(
                                value = manualDurationText,
                                onValueChange = { raw ->
                                    manualDurationText = raw.take(8)
                                    ProjectMetadataParser.parseFlexibleDurationSeconds(manualDurationText)?.let { parsed ->
                                        onProjectChange(project.copy(renderSettings = project.renderSettings.copy(durationSeconds = parsed)))
                                    }
                                },
                                singleLine = true,
                                textStyle = TextStyle(color = p.textPrimary, fontSize = 11.5.sp, fontFamily = StudioMonoFamily),
                                cursorBrush = SolidColor(p.accent),
                                modifier = Modifier.fillMaxWidth()
                            )
                        }
                        CraftActionChip("Ikuti Skrip", onClick = {
                            val scriptSec = (parsedMeta?.defaultDurationSeconds ?: 10).coerceIn(1, ProjectMetadataParser.MAX_DURATION_SECONDS)
                            manualDurationText = scriptSec.toString()
                            onProjectChange(project.copy(renderSettings = project.renderSettings.copy(durationSeconds = scriptSec)))
                            Toast.makeText(activity, "Durasi disamakan dengan skrip: ${scriptSec}s", Toast.LENGTH_SHORT).show()
                        })
                        CraftActionChip("Ikuti Audio", onClick = { syncDurationToAudio() })
                    }
                }

                // Viral Subtitle Card inside Tampilan
                CraftPanel {
                    ViralSubtitlePanel(
                        config = effectiveSubtitles,
                        durationSeconds = project.renderSettings.durationSeconds,
                        onConfigChange = { nextSub ->
                            onProjectChange(project.copy(subtitleConfig = nextSub))
                        },
                        onWriteBackToCode = {
                            val updatedSource = ProjectMetadataParser.writeBackMetadata(
                                source = project.sourceBody,
                                subtitles = effectiveSubtitles
                            )
                            onProjectChange(project.copy(sourceBody = updatedSource, subtitleConfig = StudioSubtitleConfig()))
                            Toast.makeText(activity, "Subtitle ditulis ke /*<studio-meta>*/", Toast.LENGTH_SHORT).show()
                        }
                    )
                }
            }

            RenderSubTab.EXPORT -> {
                CraftPanel {
                    val (w, h) = project.renderSettings.dimensions()
                    Row(
                        modifier = Modifier.fillMaxWidth(),
                        verticalAlignment = Alignment.CenterVertically,
                        horizontalArrangement = Arrangement.SpaceBetween
                    ) {
                        Column(Modifier.weight(1f), verticalArrangement = Arrangement.spacedBy(2.dp)) {
                            Text("Export Video MP4", color = p.textPrimary, fontSize = 14.sp, fontWeight = FontWeight.Bold, fontFamily = StudioSansFamily)
                            Text(
                                "${w}x${h} px • ${project.renderSettings.fps} FPS • ${project.renderSettings.totalFrames()} frame • ${if (project.renderSettings.includeAudio) "H.264 + AAC" else "H.264"}",
                                color = p.textSecondary,
                                fontSize = 11.sp,
                                fontFamily = StudioMonoFamily
                            )
                        }
                        val phaseTone = when (exportState.phase) {
                            ExportUiPhase.SUCCESS -> StudioStatusTone.READY
                            ExportUiPhase.FAILED -> StudioStatusTone.ERROR
                            ExportUiPhase.CANCELLED -> StudioStatusTone.WARNING
                            ExportUiPhase.WAITING, ExportUiPhase.PREPARING, ExportUiPhase.RENDERING, ExportUiPhase.SAVING -> StudioStatusTone.ACCENT
                            ExportUiPhase.IDLE -> StudioStatusTone.NEUTRAL
                        }
                        StudioStatusBadge(
                            label = exportState.phase.labelId,
                            tone = phaseTone,
                            modifier = Modifier.testTag("export_phase_badge")
                        )
                    }

                    if (isRendering) {
                        LinearProgressIndicator(
                            progress = { if (renderTotal > 0) renderDone.toFloat() / renderTotal else 0f },
                            modifier = Modifier.fillMaxWidth().height(7.dp).clip(CircleShape),
                            color = p.accent,
                            trackColor = p.surfaceTier2
                        )
                        val progressCaption = buildString {
                            append(renderMessage.ifBlank { "${exportState.phase.labelId}..." })
                            if (renderTotal > 0) append(" ($renderDone/$renderTotal)")
                        }
                        Text(progressCaption, color = p.textSecondary, fontSize = 11.5.sp)
                        CraftSecondaryCta(
                            text = "Batal Render",
                            icon = CraftIcon.STOP,
                            onClick = { confirmCancelRender = true },
                            modifier = Modifier.fillMaxWidth().testTag("cancel_render_btn")
                        )
                    } else {
                        CraftPrimaryCta(
                            text = "Render MP4 (${w}x${h})",
                            icon = CraftIcon.EXPORT,
                            onClick = onRender,
                            enabled = ready && exportSupported,
                            modifier = Modifier.fillMaxWidth().testTag("render_mp4_button")
                        )
                        Row(horizontalArrangement = Arrangement.spacedBy(8.dp), modifier = Modifier.fillMaxWidth()) {
                            CraftSecondaryCta(
                                text = "Draft Kilat 480p",
                                icon = CraftIcon.FILM,
                                onClick = onDraftRender,
                                enabled = ready && exportSupported,
                                modifier = Modifier.weight(1f).testTag("render_draft_480p_button")
                            )
                            CraftSecondaryCta(
                                text = "Batch 9:16 + 16:9",
                                icon = CraftIcon.LAYERS,
                                onClick = onBatchRender,
                                enabled = ready && exportSupported,
                                modifier = Modifier.weight(1f).testTag("render_batch_button")
                            )
                        }
                        CraftSecondaryCta(
                            text = "Cek 9-Frame Audit PNG",
                            icon = CraftIcon.GRID,
                            onClick = onOpenContactSheet,
                            enabled = ready,
                            modifier = Modifier.fillMaxWidth().testTag("export_contact_sheet_btn")
                        )
                        val statusDetail = exportState.message.ifBlank { renderMessage }
                        if (statusDetail.isNotBlank()) {
                            Text(
                                text = statusDetail,
                                color = if (exportState.phase == ExportUiPhase.FAILED) p.errorRed else p.textSecondary,
                                fontSize = 11.5.sp
                            )
                        }
                    }
                }
            }
        }
    }

    if (confirmCancelRender) {
        StudioConfirmDialog(
            title = "Batalkan Proses Render?",
            message = "Progress render saat ini akan dihentikan dan file sementara akan dibersihkan.",
            confirmLabel = "Ya, Batalkan",
            dismissLabel = "Lanjutkan Render",
            isDestructive = true,
            onConfirm = {
                confirmCancelRender = false
                onCancel()
            },
            onDismiss = { confirmCancelRender = false }
        )
    }

    if (showAudition) {
        SfxStudioManagerDialog(activity = activity, onDismiss = { showAudition = false })
    }
}

@Composable
private fun MiniAudioWaveformStrip(bars: List<Float>, barColor: Color) {
    val p = LocalStudioPalette.current
    Canvas(
        modifier = Modifier
            .fillMaxWidth()
            .height(26.dp)
            .clip(RoundedCornerShape(6.dp))
            .background(p.codeBg)
            .padding(horizontal = 6.dp, vertical = 4.dp)
    ) {
        val n = bars.size.coerceAtLeast(1)
        val step = size.width / n
        val barW = (step * 0.56f).coerceAtLeast(2f)
        for (i in 0 until n) {
            val amp = bars[i].coerceIn(0.08f, 1f)
            val h = amp * size.height
            val y = (size.height - h) * 0.5f
            drawRoundRect(
                color = barColor.copy(alpha = 0.45f + amp * 0.50f),
                topLeft = Offset(i * step + (step - barW) * 0.5f, y),
                size = Size(barW, h),
                cornerRadius = CornerRadius(barW * 0.4f, barW * 0.4f)
            )
        }
    }
}

@Composable
private fun GalleryScreen(
    activity: MainActivity,
    keyRefresh: Int,
    onGoEditor: () -> Unit,
    onShare: (GalleryVideo) -> Unit,
    onRename: (GalleryVideo, String) -> Unit,
    onDelete: (GalleryVideo) -> Unit
) {
    val p = LocalStudioPalette.current
    var videos by remember { mutableStateOf<List<GalleryVideo>>(emptyList()) }
    var loading by remember { mutableStateOf(true) }
    var selectedVideo by remember { mutableStateOf<GalleryVideo?>(null) }
    var renameTarget by remember { mutableStateOf<GalleryVideo?>(null) }
    var renameValue by remember { mutableStateOf("") }
    var deleteTarget by remember { mutableStateOf<GalleryVideo?>(null) }

    LaunchedEffect(keyRefresh) {
        loading = true
        videos = withContext(Dispatchers.IO) { runCatching { GalleryRepository(activity).videos() }.getOrDefault(emptyList()) }
        loading = false
    }

    PageColumn {
        Column(verticalArrangement = Arrangement.spacedBy(2.dp)) {
            Text("Galeri Video", color = p.textPrimary, fontSize = 20.sp, fontWeight = FontWeight.Bold, fontFamily = StudioSansFamily)
            Text("Hasil render MP4 di Movies/CodeToVideoStudio", color = p.textSecondary, fontSize = 12.sp)
        }
        if (loading) {
            Box(Modifier.fillMaxWidth().padding(24.dp), contentAlignment = Alignment.Center) {
                CircularProgressIndicator(color = p.accent, strokeWidth = 2.dp)
            }
        } else if (videos.isEmpty()) {
            StudioEmptyState(
                icon = CraftIcon.GALLERY,
                title = "Belum ada video MP4",
                subtitle = "Buat skrip atau pilih template di Editor, lalu render di tab Render agar hasil MP4 tersimpan otomatis di sini.",
                ctaLabel = "Buka Editor",
                onCtaClick = onGoEditor,
                modifier = Modifier.testTag("gallery_empty_state")
            )
        }
        videos.forEach { video ->
            var thumbnail by remember(video.uri) { mutableStateOf<Bitmap?>(null) }
            LaunchedEffect(video.uri) {
                thumbnail = withContext(Dispatchers.IO) {
                    GalleryRepository(activity).loadThumbnail(video.uri, video.durationMs)
                }
            }
            CraftPanel {
                Row(verticalAlignment = Alignment.CenterVertically, horizontalArrangement = Arrangement.spacedBy(12.dp)) {
                    Box(
                        modifier = Modifier
                            .size(58.dp)
                            .clip(RoundedCornerShape(10.dp))
                            .background(p.codeBg)
                            .border(1.dp, p.hairlineBorder, RoundedCornerShape(10.dp))
                            .clickable { selectedVideo = video },
                        contentAlignment = Alignment.Center
                    ) {
                        val bmp = thumbnail
                        if (bmp != null) {
                            Image(
                                bitmap = bmp.asImageBitmap(),
                                contentDescription = video.name,
                                contentScale = ContentScale.Crop,
                                modifier = Modifier.fillMaxSize()
                            )
                        }
                        Box(
                            modifier = Modifier
                                .size(24.dp)
                                .clip(CircleShape)
                                .background(Color(0xAA0B0D11)),
                            contentAlignment = Alignment.Center
                        ) {
                            StudioIcon(CraftIcon.PLAY, tint = Color.White, size = 12.dp)
                        }
                    }
                    Column(Modifier.weight(1f), verticalArrangement = Arrangement.spacedBy(2.dp)) {
                        Text(video.name, color = p.textPrimary, fontWeight = FontWeight.SemiBold, fontSize = 13.sp, maxLines = 1, overflow = TextOverflow.Ellipsis)
                        Text(
                            "${video.resolutionLabel()} • ${video.durationLabel()} • ${GalleryRepository(activity).sizeLabel(video.sizeBytes)}",
                            color = p.accent,
                            fontSize = 10.5.sp,
                            fontFamily = StudioMonoFamily,
                            fontWeight = FontWeight.SemiBold
                        )
                        Text(video.dateLabel(), color = p.textMuted, fontSize = 10.sp)
                    }
                }
                Row(horizontalArrangement = Arrangement.spacedBy(8.dp), verticalAlignment = Alignment.CenterVertically) {
                    CraftPrimaryCta("Putar", icon = CraftIcon.PLAY, onClick = { selectedVideo = video }, modifier = Modifier.weight(1f))
                    CraftSecondaryCta("Bagikan", icon = CraftIcon.SHARE, onClick = { onShare(video) }, modifier = Modifier.weight(1f))
                    EditorMiniIconBtn(CraftIcon.EDIT, onClick = {
                        renameTarget = video
                        renameValue = video.name.removeSuffix(".mp4")
                    })
                    EditorMiniIconBtn(CraftIcon.TRASH, onClick = { deleteTarget = video })
                }
            }
        }
    }

    deleteTarget?.let { target ->
        StudioConfirmDialog(
            title = "Hapus Video dari Galeri?",
            message = "Video \"${target.name}\" akan dihapus permanen dari Movies/CodeToVideoStudio.",
            confirmLabel = "Hapus Video",
            dismissLabel = "Batal",
            isDestructive = true,
            onConfirm = {
                deleteTarget = null
                onDelete(target)
            },
            onDismiss = { deleteTarget = null }
        )
    }

    renameTarget?.let { target ->
        AlertDialog(
            onDismissRequest = { renameTarget = null },
            containerColor = p.modalSurface,
            title = { Text("Ubah Nama Video MP4", color = p.textPrimary, fontSize = 15.sp, fontWeight = FontWeight.Bold) },
            text = {
                OutlinedTextField(
                    value = renameValue,
                    onValueChange = { renameValue = it.take(80) },
                    singleLine = true,
                    shape = RoundedCornerShape(10.dp),
                    label = { Text("Nama file (.mp4)") }
                )
            },
            confirmButton = {
                TextButton(onClick = {
                    if (renameValue.isNotBlank()) onRename(target, renameValue.trim())
                    renameTarget = null
                }) { Text("Simpan", color = p.accent, fontWeight = FontWeight.Bold) }
            },
            dismissButton = {
                TextButton(onClick = { renameTarget = null }) { Text("Batal", color = p.textSecondary) }
            }
        )
    }

    selectedVideo?.let { video ->
        AlertDialog(
            onDismissRequest = { selectedVideo = null },
            containerColor = p.modalSurface,
            title = { Text(video.name, color = p.textPrimary, maxLines = 1, overflow = TextOverflow.Ellipsis, fontSize = 14.sp) },
            text = {
                AndroidView(
                    factory = { ctx ->
                        VideoView(ctx).apply {
                            setMediaController(MediaController(ctx))
                            setOnErrorListener { _, _, _ ->
                                Toast.makeText(ctx, "Video tidak dapat diputar. Coba buka di pemutar video perangkat.", Toast.LENGTH_LONG).show()
                                selectedVideo = null
                                true
                            }
                            setVideoURI(video.uri)
                            setOnPreparedListener { player -> player.isLooping = false; start() }
                        }
                    },
                    onRelease = { view ->
                        runCatching { view.stopPlayback() }
                    },
                    modifier = Modifier.fillMaxWidth().height(230.dp).clip(RoundedCornerShape(10.dp))
                )
            },
            confirmButton = { TextButton(onClick = { selectedVideo = null }) { Text("Tutup", color = p.accent, fontWeight = FontWeight.SemiBold) } }
        )
    }
}

@Composable
private fun ProjectsScreen(
    activity: MainActivity,
    keyRefresh: Int,
    currentProject: StudioProject,
    currentProjectId: String,
    onOpen: (StudioProject) -> Unit,
    onOpenFromCloud: (StudioProject) -> Unit,
    onNew: () -> Unit,
    onDuplicate: (StudioProject) -> Unit,
    onRename: (StudioProject, String) -> Unit,
    onDelete: (StudioProject) -> Unit,
    onImport: () -> Unit,
    onExportCurrent: () -> Unit
) {
    val p = LocalStudioPalette.current
    var projects by remember { mutableStateOf<List<StudioProject>>(emptyList()) }
    var renameTarget by remember { mutableStateOf<StudioProject?>(null) }
    var renameValue by remember { mutableStateOf("") }
    var deleteTarget by remember { mutableStateOf<StudioProject?>(null) }
    val dateFormatter = remember { SimpleDateFormat("dd MMM yyyy, HH:mm", Locale.getDefault()) }
    LaunchedEffect(keyRefresh) { projects = withContext(Dispatchers.IO) { activity.projects.list() } }

    PageColumn {
        Column(verticalArrangement = Arrangement.spacedBy(2.dp)) {
            Text("Simpan Proyek", color = p.textPrimary, fontSize = 20.sp, fontWeight = FontWeight.Bold, fontFamily = StudioSansFamily)
            Text("Proyek lokal, ekspor JSON, dan sinkronisasi Cloud Firestore.", color = p.textSecondary, fontSize = 12.sp)
        }
        CloudSyncSection(
            currentProject = currentProject,
            localProjects = projects,
            onOpenCloudProject = onOpenFromCloud
        )
        Row(horizontalArrangement = Arrangement.spacedBy(8.dp)) {
            CraftPrimaryCta("Proyek Baru", icon = CraftIcon.PLUS, onClick = onNew, modifier = Modifier.weight(1f).testTag("projects_new_btn"))
            CraftSecondaryCta("Import JSON", icon = CraftIcon.UPLOAD, onClick = onImport, modifier = Modifier.weight(1f).testTag("projects_import_btn"))
        }
        CraftSecondaryCta("Export Proyek Aktif (.json)", icon = CraftIcon.DOWNLOAD, onClick = onExportCurrent, modifier = Modifier.fillMaxWidth().testTag("projects_export_btn"))

        if (projects.isEmpty()) {
            StudioEmptyState(
                icon = CraftIcon.FOLDER,
                title = "Belum ada proyek tersimpan",
                subtitle = "Buat proyek baru atau impor cadangan .json agar semua skrip dan pengaturan Anda aman tersimpan.",
                ctaLabel = "Proyek Baru",
                onCtaClick = onNew,
                modifier = Modifier.testTag("projects_empty_state")
            )
        }
        projects.forEach { item ->
            val isCurrent = item.projectId == currentProjectId
            val updatedLabel = remember(item.updatedAtEpochMs) {
                runCatching { dateFormatter.format(Date(item.updatedAtEpochMs)) }.getOrDefault("")
            }
            CraftPanel {
                Row(verticalAlignment = Alignment.CenterVertically, horizontalArrangement = Arrangement.spacedBy(8.dp)) {
                    Column(Modifier.weight(1f), verticalArrangement = Arrangement.spacedBy(3.dp)) {
                        Row(verticalAlignment = Alignment.CenterVertically, horizontalArrangement = Arrangement.spacedBy(6.dp)) {
                            Text(
                                text = item.name,
                                color = p.textPrimary,
                                fontWeight = FontWeight.SemiBold,
                                fontSize = 13.5.sp,
                                maxLines = 1,
                                overflow = TextOverflow.Ellipsis,
                                modifier = Modifier.weight(1f, fill = false)
                            )
                            if (isCurrent) {
                                StudioStatusBadge(label = "Aktif", tone = StudioStatusTone.READY)
                            }
                        }
                        Text(
                            text = "${item.renderSettings.aspect} • ${item.renderSettings.fps} FPS • ${item.renderSettings.durationSeconds}s",
                            color = if (isCurrent) p.accent else p.textSecondary,
                            fontSize = 10.5.sp,
                            fontFamily = StudioMonoFamily
                        )
                        if (updatedLabel.isNotBlank()) {
                            Text(
                                text = "Diperbarui $updatedLabel",
                                color = p.textMuted,
                                fontSize = 10.sp
                            )
                        }
                    }
                    CraftActionChip(if (isCurrent) "Aktif" else "Buka", filled = !isCurrent, onClick = { onOpen(item) })
                }
                Row(horizontalArrangement = Arrangement.spacedBy(8.dp)) {
                    CraftActionChip("Duplikat", icon = CraftIcon.COPY, onClick = { onDuplicate(item) })
                    CraftActionChip("Ubah Nama", icon = CraftIcon.EDIT, onClick = { renameTarget = item; renameValue = item.name })
                    CraftActionChip("Hapus", icon = CraftIcon.TRASH, onClick = { deleteTarget = item })
                }
            }
        }
    }

    deleteTarget?.let { target ->
        StudioConfirmDialog(
            title = "Hapus Proyek?",
            message = "Proyek \"${target.name}\" beserta salinan lokalnya akan dihapus dari daftar Simpan.",
            confirmLabel = "Hapus Proyek",
            dismissLabel = "Batal",
            isDestructive = true,
            onConfirm = {
                deleteTarget = null
                onDelete(target)
            },
            onDismiss = { deleteTarget = null }
        )
    }

    renameTarget?.let { target ->
        AlertDialog(
            onDismissRequest = { renameTarget = null },
            containerColor = p.modalSurface,
            title = { Text("Ubah Nama Proyek", color = p.textPrimary, fontSize = 15.sp, fontWeight = FontWeight.Bold) },
            text = {
                OutlinedTextField(
                    value = renameValue,
                    onValueChange = { renameValue = it.take(80) },
                    singleLine = true,
                    shape = RoundedCornerShape(10.dp)
                )
            },
            confirmButton = {
                TextButton(onClick = {
                    if (renameValue.isNotBlank()) onRename(target, renameValue.trim())
                    renameTarget = null
                }) { Text("Simpan", color = p.accent, fontWeight = FontWeight.Bold) }
            },
            dismissButton = {
                TextButton(onClick = { renameTarget = null }) { Text("Batal", color = p.textSecondary) }
            }
        )
    }
}
