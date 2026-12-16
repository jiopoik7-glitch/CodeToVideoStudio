package app.codetovideo.studio.ui

import android.graphics.Bitmap
import android.widget.Toast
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
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.Row
import androidx.compose.foundation.layout.fillMaxSize
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.height
import androidx.compose.foundation.layout.navigationBarsPadding
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.layout.size
import androidx.compose.foundation.layout.width
import androidx.compose.foundation.rememberScrollState
import androidx.compose.foundation.shape.CircleShape
import androidx.compose.foundation.shape.RoundedCornerShape
import androidx.compose.foundation.verticalScroll
import androidx.compose.material3.AlertDialog
import androidx.compose.material3.OutlinedTextField
import androidx.compose.material3.Slider
import androidx.compose.material3.SliderDefaults
import androidx.compose.material3.Text
import androidx.compose.material3.TextButton
import androidx.compose.runtime.Composable
import androidx.compose.runtime.LaunchedEffect
import androidx.compose.runtime.getValue
import androidx.compose.runtime.mutableDoubleStateOf
import androidx.compose.runtime.mutableIntStateOf
import androidx.compose.runtime.mutableStateMapOf
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.remember
import androidx.compose.runtime.rememberCoroutineScope
import androidx.compose.runtime.setValue
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.draw.clip
import androidx.compose.ui.geometry.Offset
import androidx.compose.ui.graphics.Color
import androidx.compose.ui.graphics.Path
import androidx.compose.ui.graphics.asImageBitmap
import androidx.compose.ui.graphics.drawscope.Stroke
import androidx.compose.ui.input.pointer.pointerInput
import androidx.compose.ui.layout.ContentScale
import androidx.compose.ui.platform.testTag
import androidx.compose.ui.text.font.FontWeight
import androidx.compose.ui.text.style.TextOverflow
import androidx.compose.ui.unit.dp
import androidx.compose.ui.unit.sp
import app.codetovideo.studio.MainActivity
import app.codetovideo.studio.core.ModularProjectManifestV12
import app.codetovideo.studio.core.ModularSceneEntryV12
import app.codetovideo.studio.core.ProjectMetadataParser
import app.codetovideo.studio.core.StudioProject
import app.codetovideo.studio.render.AudioDuckingEngine
import app.codetovideo.studio.render.DecodedAudioPcm
import app.codetovideo.studio.render.DuckingCurveDocument
import app.codetovideo.studio.render.DuckingSettings
import app.codetovideo.studio.render.ForcedAlignmentEngine
import app.codetovideo.studio.render.TimelineEditValidatorV12
import app.codetovideo.studio.render.TimelineViewportState
import app.codetovideo.studio.render.WebCanvasRuntime
import app.codetovideo.studio.render.WordTimestampEntry
import app.codetovideo.studio.render.WordTimestampsDocument
import app.codetovideo.studio.storage.CutoutConfig
import app.codetovideo.studio.storage.CutoutEngineMode
import app.codetovideo.studio.storage.OnDeviceCutoutEngine
import app.codetovideo.studio.storage.ProjectVaultManager
import app.codetovideo.studio.storage.VaultAssetEntry
import app.codetovideo.studio.ui.theme.AetherGlassActionPill
import app.codetovideo.studio.ui.theme.AetherGlassCard
import app.codetovideo.studio.ui.theme.LocalLiquidGlassTokens
import app.codetovideo.studio.ui.theme.LocalStudioPalette
import app.codetovideo.studio.ui.theme.StudioMonoFamily
import app.codetovideo.studio.ui.theme.StudioSansFamily
import kotlinx.coroutines.Dispatchers
import kotlinx.coroutines.launch
import kotlinx.coroutines.withContext
import org.json.JSONObject
import java.io.File
import java.nio.ByteBuffer
import java.util.Locale
import java.util.concurrent.TimeUnit
import kotlin.math.max
import kotlin.math.roundToInt

/**
 * Mode 2 — Visual Multi-Track NLE Timeline Workspace (Phase 5, Section 4).
 */
@Composable
fun AetherTimelineWorkspace(
    activity: MainActivity,
    project: StudioProject,
    modularManifest: ModularProjectManifestV12?,
    projectRevision: Int,
    runtime: WebCanvasRuntime,
    previewFrame: Int,
    isPlaying: Boolean,
    onSeekFrame: (Int) -> Unit,
    onTogglePlay: () -> Unit,
    onUpdateModularManifest: (ModularProjectManifestV12) -> Unit,
    onProjectChange: (StudioProject) -> Unit,
    onPickVoiceover: () -> Unit,
    onPickBgm: () -> Unit,
    onOpenMediaManager: () -> Unit,
    onOpenSfxStudio: () -> Unit,
    onVaultChanged: () -> Unit,
    modifier: Modifier = Modifier
) {
    val p = LocalStudioPalette.current
    val glass = LocalLiquidGlassTokens.current
    val scope = rememberCoroutineScope()

    val totalFrames: Int = (modularManifest?.settings?.durationInFrames ?: project.renderSettings.totalFrames()).coerceAtLeast(1)
    val fpsNumerator: Long = (modularManifest?.settings?.fps?.numerator?.toLong() ?: project.renderSettings.fps.toLong()).coerceAtLeast(1L)
    val fpsDenominator: Long = (modularManifest?.settings?.fps?.denominator?.toLong() ?: 1L).coerceAtLeast(1L)
    val fps: Int = (fpsNumerator / fpsDenominator).toInt().coerceAtLeast(1)
    val totalDurationSec: Double = totalFrames.toDouble() * fpsDenominator.toDouble() / fpsNumerator.toDouble()

    var viewport by remember(project.projectId, totalFrames, fpsNumerator, fpsDenominator) {
        mutableStateOf(
            TimelineViewportState(
                totalFrames = totalFrames,
                fpsNumerator = fpsNumerator,
                fpsDenominator = fpsDenominator,
                sampleRate = 48_000,
                pixelsPerFrame = 5.0
            )
        )
    }

    val projectVaultDir = remember(project.projectId) {
        File(activity.filesDir, "projects/${project.projectId}").apply { mkdirs() }
    }
    val audioDir = remember(project.projectId) {
        File(projectVaultDir, "audio").apply { mkdirs() }
    }

    val sceneThumbCache = remember(project.projectId) { mutableStateMapOf<String, Bitmap>() }
    var transitionDialogScene by remember { mutableStateOf<ModularSceneEntryV12?>(null) }

    var vaultAssets by remember { mutableStateOf<List<VaultAssetEntry>>(emptyList()) }
    var cutoutRunningId by remember { mutableStateOf<String?>(null) }
    var vaultReloadTick by remember { mutableIntStateOf(0) }

    LaunchedEffect(project.projectId, vaultReloadTick) {
        vaultAssets = withContext(Dispatchers.IO) {
            runCatching {
                ProjectVaultManager.loadManifest(projectVaultDir, project.projectId).assets
            }.getOrDefault(emptyList())
        }
    }

    var voDisplayBins by remember { mutableStateOf(FloatArray(0)) }
    var wordDoc by remember { mutableStateOf<WordTimestampsDocument?>(null) }
    var editingWord by remember { mutableStateOf<WordTimestampEntry?>(null) }
    var voDurationSec by remember { mutableDoubleStateOf(totalDurationSec) }

    var duckingSettings by remember(project.projectId) { mutableStateOf(DuckingSettings()) }
    var duckingDisplayPoints by remember { mutableStateOf<List<Double>>(emptyList()) }
    var cachedVoPcmForDucking by remember { mutableStateOf<DecodedAudioPcm?>(null) }

    LaunchedEffect(project.projectId, project.renderSettings.voiceoverUri) {
        val voUri = project.renderSettings.voiceoverUri
        val loadedDoc = withContext(Dispatchers.IO) {
            val wordFile = File(audioDir, "wordTimestamps.json")
            if (wordFile.isFile) {
                runCatching { WordTimestampsDocument.fromJson(JSONObject(wordFile.readText())) }.getOrNull()
            } else null
        }
        wordDoc = loadedDoc

        val loadedDuck = withContext(Dispatchers.IO) {
            val duckFile = File(audioDir, "duckingCurve.json")
            if (duckFile.isFile) {
                runCatching { DuckingCurveDocument.fromJson(JSONObject(duckFile.readText())) }.getOrNull()
            } else null
        }
        if (loadedDuck != null) {
            duckingSettings = loadedDuck.settings
            duckingDisplayPoints = loadedDuck.sampleForTimelineDisplay(120).map { it.gainLinear }
        }

        if (!voUri.isNullOrBlank()) {
            val decodedResult = withContext(Dispatchers.Default) {
                runCatching { ForcedAlignmentEngine.decodeAudioFile(activity, voUri, maxDurationSec = 120.0) }.getOrNull()
            }
            if (decodedResult != null) {
                voDurationSec = max(totalDurationSec, decodedResult.durationSec)
                cachedVoPcmForDucking = decodedResult
                voDisplayBins = withContext(Dispatchers.Default) {
                    TimelineEditValidatorV12.downsampleWaveformForDisplay(decodedResult.monoSamples, 140)
                }
                val curve = withContext(Dispatchers.Default) {
                    AudioDuckingEngine.generateDuckingCurve(
                        projectId = project.projectId,
                        voPcm = decodedResult,
                        totalDurationSec = totalDurationSec,
                        settings = duckingSettings
                    )
                }
                duckingDisplayPoints = curve.sampleForTimelineDisplay(120).map { it.gainLinear }
            }
        } else {
            voDisplayBins = FloatArray(0)
            cachedVoPcmForDucking = null
        }
    }

    fun recomputeAndPersistDucking(nextSettings: DuckingSettings) {
        duckingSettings = nextSettings
        scope.launch {
            val curve = withContext(Dispatchers.Default) {
                AudioDuckingEngine.generateDuckingCurve(
                    projectId = project.projectId,
                    voPcm = cachedVoPcmForDucking,
                    totalDurationSec = totalDurationSec,
                    settings = nextSettings
                )
            }
            duckingDisplayPoints = curve.sampleForTimelineDisplay(120).map { it.gainLinear }
            withContext(Dispatchers.IO) {
                runCatching { AudioDuckingEngine.writeAtomic(File(audioDir, "duckingCurve.json"), curve) }
            }
        }
    }

    val parsedMeta = remember(project.sourceBody) {
        runCatching { ProjectMetadataParser.parse(project.sourceBody) }.getOrNull()
    }
    val audioCues = project.audioCueOverrides ?: parsedMeta?.audio?.cues.orEmpty()

    Column(
        modifier = modifier
            .fillMaxSize()
            .navigationBarsPadding()
            .verticalScroll(rememberScrollState())
            .padding(start = 14.dp, end = 14.dp, top = 6.dp, bottom = 104.dp)
            .testTag("aether_timeline_workspace"),
        verticalArrangement = Arrangement.spacedBy(12.dp)
    ) {
        // Timeline Transport, Zoom & Playhead Ruler Card
        AetherGlassCard(cornerRadius = 20.dp, elevated = true) {
            Column(verticalArrangement = Arrangement.spacedBy(10.dp)) {
                Row(
                    modifier = Modifier.fillMaxWidth(),
                    horizontalArrangement = Arrangement.SpaceBetween,
                    verticalAlignment = Alignment.CenterVertically
                ) {
                    Row(
                        verticalAlignment = Alignment.CenterVertically,
                        horizontalArrangement = Arrangement.spacedBy(8.dp)
                    ) {
                        Box(
                            modifier = Modifier
                                .size(40.dp)
                                .clip(CircleShape)
                                .background(glass.accent)
                                .clickable(onClick = onTogglePlay)
                                .testTag("timeline_play_pause_btn"),
                            contentAlignment = Alignment.Center
                        ) {
                            StudioIcon(
                                icon = if (isPlaying) CraftIcon.PAUSE else CraftIcon.PLAY,
                                tint = glass.onAccent,
                                size = 16.dp
                            )
                        }
                        Column {
                            Text(
                                text = String.format(Locale.US, "Frame %04d / %04d", previewFrame, totalFrames - 1),
                                color = p.textPrimary,
                                fontFamily = StudioMonoFamily,
                                fontWeight = FontWeight.Bold,
                                fontSize = 12.sp
                            )
                            val sampleIdx = viewport.frameToSample(previewFrame)
                            Text(
                                text = String.format(Locale.US, "%.2fs • %d smp @ 48kHz", previewFrame.toDouble() / fps.toDouble(), sampleIdx),
                                color = p.textMuted,
                                fontFamily = StudioMonoFamily,
                                fontSize = 9.5.sp
                            )
                        }
                    }
                    Row(horizontalArrangement = Arrangement.spacedBy(6.dp), verticalAlignment = Alignment.CenterVertically) {
                        AetherGlassActionPill(
                            label = "−",
                            onClick = { viewport = viewport.zoomPreservingAnchor(viewport.pixelsPerFrame * 0.75, previewFrame) },
                            modifier = Modifier.testTag("timeline_zoom_out_btn")
                        )
                        Text(
                            text = "${viewport.pixelsPerFrame.roundToInt()}px/f",
                            color = p.textSecondary,
                            fontFamily = StudioMonoFamily,
                            fontSize = 10.sp
                        )
                        AetherGlassActionPill(
                            label = "+",
                            onClick = { viewport = viewport.zoomPreservingAnchor(viewport.pixelsPerFrame * 1.35, previewFrame) },
                            modifier = Modifier.testTag("timeline_zoom_in_btn")
                        )
                    }
                }

                // Virtualized Time Ruler & Scrubber Canvas
                Box(
                    modifier = Modifier
                        .fillMaxWidth()
                        .height(44.dp)
                        .clip(RoundedCornerShape(12.dp))
                        .background(p.surfaceTier2.copy(alpha = 0.72f))
                        .border(1.dp, glass.borderSubtle, RoundedCornerShape(12.dp))
                        .pointerInput(totalFrames, viewport) {
                            detectTapGestures { offset ->
                                val ratio = (offset.x / size.width.coerceAtLeast(1)).coerceIn(0f, 1f)
                                onSeekFrame((ratio * (totalFrames - 1)).roundToInt())
                            }
                        }
                        .pointerInput(totalFrames, viewport) {
                            detectHorizontalDragGestures { change, _ ->
                                change.consume()
                                val ratio = (change.position.x / size.width.coerceAtLeast(1)).coerceIn(0f, 1f)
                                onSeekFrame((ratio * (totalFrames - 1)).roundToInt())
                            }
                        }
                        .testTag("timeline_ruler_scrubber")
                ) {
                    Canvas(modifier = Modifier.fillMaxSize()) {
                        val w = size.width
                        val h = size.height
                        val majorStep = max(1, totalFrames / 10)
                        for (f in 0 until totalFrames step majorStep) {
                            val x = (f.toFloat() / (totalFrames - 1).coerceAtLeast(1)) * w
                            drawLine(
                                color = p.textMuted.copy(alpha = 0.55f),
                                start = Offset(x, 0f),
                                end = Offset(x, h * 0.45f),
                                strokeWidth = 1.5f
                            )
                        }
                        val playX = (previewFrame.toFloat() / (totalFrames - 1).coerceAtLeast(1)) * w
                        drawLine(
                            color = glass.accent,
                            start = Offset(playX, 0f),
                            end = Offset(playX, h),
                            strokeWidth = 3f
                        )
                        drawCircle(
                            color = glass.accent,
                            radius = 5.5f,
                            center = Offset(playX, 8f)
                        )
                    }
                }
            }
        }

        // TRACK 1 — SCENE CLIPS TRACK
        AetherGlassCard(cornerRadius = 20.dp, elevated = false) {
            Column(verticalArrangement = Arrangement.spacedBy(10.dp)) {
                TrackSectionHeader(
                    index = "01",
                    title = "Scene Clips",
                    subtitle = if (modularManifest != null) "${modularManifest.scenes.size} modular scenes (${modularManifest.timelineModel})"
                    else "Single-file legacy timeline (${totalFrames}f)"
                )
                val scenes = modularManifest?.scenes ?: listOf(
                    ModularSceneEntryV12(
                        id = "main_scene",
                        source = "SOURCE.JS",
                        startFrame = 0,
                        durationInFrames = totalFrames,
                        transitionOut = null
                    )
                )
                Row(
                    modifier = Modifier
                        .fillMaxWidth()
                        .horizontalScroll(rememberScrollState()),
                    horizontalArrangement = Arrangement.spacedBy(8.dp),
                    verticalAlignment = Alignment.CenterVertically
                ) {
                    scenes.forEachIndexed { idx, scene ->
                        val cacheKey = "${scene.id}_$projectRevision"
                        val thumb = sceneThumbCache[cacheKey]
                        val isActive = previewFrame in scene.startFrame until scene.endFrameExclusive
                        val clipBg = if (isActive) glass.accent.copy(alpha = 0.16f) else p.surfaceTier2.copy(alpha = 0.72f)
                        val clipBorder = if (isActive) glass.accent else glass.borderSubtle
                        Column(
                            modifier = Modifier
                                .width(164.dp)
                                .clip(RoundedCornerShape(14.dp))
                                .background(clipBg)
                                .border(width = if (isActive) 1.5.dp else 1.dp, color = clipBorder, shape = RoundedCornerShape(14.dp))
                                .clickable { onSeekFrame(scene.startFrame) }
                                .padding(8.dp)
                                .testTag("timeline_scene_clip_${scene.id}"),
                            verticalArrangement = Arrangement.spacedBy(6.dp)
                        ) {
                            Box(
                                modifier = Modifier
                                    .fillMaxWidth()
                                    .height(60.dp)
                                    .clip(RoundedCornerShape(10.dp))
                                    .background(Color(0xFF0E131D)),
                                contentAlignment = Alignment.Center
                            ) {
                                if (thumb != null) {
                                    Image(
                                        bitmap = thumb.asImageBitmap(),
                                        contentDescription = "Thumbnail for ${scene.id}",
                                        contentScale = ContentScale.Crop,
                                        modifier = Modifier.fillMaxSize()
                                    )
                                } else {
                                    Text(
                                        text = "Tap to Capture",
                                        color = p.textMuted,
                                        fontFamily = StudioMonoFamily,
                                        fontSize = 9.5.sp,
                                        modifier = Modifier.clickable {
                                            scope.launch {
                                                val sampleFrame = scene.startFrame + (scene.durationInFrames / 2)
                                                val bmp = captureRealThumbnailBitmap(runtime, project, sampleFrame)
                                                if (bmp != null) sceneThumbCache[cacheKey] = bmp
                                            }
                                        }
                                    )
                                }
                            }
                            Text(
                                text = scene.id,
                                color = p.textPrimary,
                                fontFamily = StudioSansFamily,
                                fontWeight = FontWeight.Bold,
                                fontSize = 11.5.sp,
                                maxLines = 1,
                                overflow = TextOverflow.Ellipsis
                            )
                            Text(
                                text = "F${scene.startFrame}..${scene.endFrameExclusive - 1} (${scene.durationInFrames}f)",
                                color = p.textMuted,
                                fontFamily = StudioMonoFamily,
                                fontSize = 9.5.sp
                            )
                            if (modularManifest != null) {
                                Row(horizontalArrangement = Arrangement.spacedBy(4.dp)) {
                                    MiniTimelineButton("−15f") {
                                        TimelineEditValidatorV12.updateSceneDuration(
                                            manifest = modularManifest,
                                            sceneId = scene.id,
                                            newDurationInFrames = scene.durationInFrames - 15
                                        ).onSuccess(onUpdateModularManifest).onFailure {
                                            Toast.makeText(activity, it.message ?: "Trim rejected", Toast.LENGTH_SHORT).show()
                                        }
                                    }
                                    MiniTimelineButton("+15f") {
                                        TimelineEditValidatorV12.updateSceneDuration(
                                            manifest = modularManifest,
                                            sceneId = scene.id,
                                            newDurationInFrames = scene.durationInFrames + 15
                                        ).onSuccess(onUpdateModularManifest).onFailure {
                                            Toast.makeText(activity, it.message ?: "Extend rejected", Toast.LENGTH_SHORT).show()
                                        }
                                    }
                                }
                            }
                        }

                        if (modularManifest != null && idx < scenes.lastIndex) {
                            val trLabel = scene.transitionOut?.let { "${it.type.take(4)} ${it.durationInFrames}f" } ?: "Cut"
                            Box(
                                modifier = Modifier
                                    .clip(RoundedCornerShape(10.dp))
                                    .background(glass.accent.copy(alpha = 0.2f))
                                    .border(1.dp, glass.accent.copy(alpha = 0.55f), RoundedCornerShape(10.dp))
                                    .clickable { transitionDialogScene = scene }
                                    .padding(horizontal = 8.dp, vertical = 6.dp)
                                    .testTag("timeline_transition_${scene.id}")
                            ) {
                                Text(
                                    text = trLabel,
                                    color = glass.accent,
                                    fontFamily = StudioMonoFamily,
                                    fontWeight = FontWeight.Bold,
                                    fontSize = 9.5.sp
                                )
                            }
                        }
                    }
                }
            }
        }

        // TRACK 2 — MEDIA & 2.5D ASSET VAULT TRACK
        AetherGlassCard(cornerRadius = 20.dp, elevated = false) {
            Column(verticalArrangement = Arrangement.spacedBy(10.dp)) {
                Row(
                    modifier = Modifier.fillMaxWidth(),
                    horizontalArrangement = Arrangement.SpaceBetween,
                    verticalAlignment = Alignment.CenterVertically
                ) {
                    TrackSectionHeader(
                        index = "02",
                        title = "Media & 2.5D Vault",
                        subtitle = "${vaultAssets.size} vault assets • On-device Cutout ready"
                    )
                    AetherGlassActionPill(
                        label = "Vault",
                        icon = CraftIcon.IMAGE,
                        onClick = onOpenMediaManager,
                        modifier = Modifier.testTag("timeline_open_vault_btn")
                    )
                }
                if (vaultAssets.isEmpty()) {
                    Text(
                        text = "No project vault assets imported yet. Open Vault to import PNG/SVG/GLB/Audio assets.",
                        color = p.textMuted,
                        fontFamily = StudioSansFamily,
                        fontSize = 11.sp
                    )
                } else {
                    Row(
                        modifier = Modifier
                            .fillMaxWidth()
                            .horizontalScroll(rememberScrollState()),
                        horizontalArrangement = Arrangement.spacedBy(8.dp)
                    ) {
                        vaultAssets.forEach { asset ->
                            val missing = !File(projectVaultDir, asset.relativePath).isFile
                            val isImage = asset.type in setOf("image", "photo", "cutout")
                            val running = cutoutRunningId == asset.id
                            Column(
                                modifier = Modifier
                                    .width(156.dp)
                                    .clip(RoundedCornerShape(14.dp))
                                    .background(p.surfaceTier2.copy(alpha = 0.72f))
                                    .border(
                                        1.dp,
                                        if (missing) glass.error else glass.borderSubtle,
                                        RoundedCornerShape(14.dp)
                                    )
                                    .padding(9.dp),
                                verticalArrangement = Arrangement.spacedBy(5.dp)
                            ) {
                                Text(
                                    text = asset.alias,
                                    color = p.textPrimary,
                                    fontWeight = FontWeight.Bold,
                                    fontSize = 11.sp,
                                    maxLines = 1,
                                    overflow = TextOverflow.Ellipsis
                                )
                                Text(
                                    text = if (missing) "MISSING BLOB" else asset.type.uppercase(Locale.US),
                                    color = if (missing) glass.error else glass.accent,
                                    fontFamily = StudioMonoFamily,
                                    fontSize = 9.sp
                                )
                                if (isImage && !missing) {
                                    MiniTimelineButton(if (running) "Matting…" else "1-Tap Cutout") {
                                        if (!running) {
                                            cutoutRunningId = asset.id
                                            scope.launch {
                                                val res = withContext(Dispatchers.Default) {
                                                    OnDeviceCutoutEngine.createCutoutAssetFromVaultFile(
                                                        projectDir = projectVaultDir,
                                                        projectId = project.projectId,
                                                        sourceAliasOrId = asset.id,
                                                        config = CutoutConfig(mode = CutoutEngineMode.EDGE_GUIDED_MATTING)
                                                    )
                                                }
                                                cutoutRunningId = null
                                                if (res.ok && res.outputAsset != null) {
                                                    vaultReloadTick++
                                                    onVaultChanged()
                                                    Toast.makeText(
                                                        activity,
                                                        "Cutout created: ${res.outputAsset.alias} (${res.width}×${res.height})",
                                                        Toast.LENGTH_SHORT
                                                    ).show()
                                                } else {
                                                    Toast.makeText(activity, res.errorMessage ?: "Cutout failed", Toast.LENGTH_LONG).show()
                                                }
                                            }
                                        }
                                    }
                                }
                            }
                        }
                    }
                }
            }
        }

        // TRACK 3 — VO WAVEFORM + CLICKABLE WORD CHIPS TRACK
        AetherGlassCard(cornerRadius = 20.dp, elevated = false) {
            Column(verticalArrangement = Arrangement.spacedBy(10.dp)) {
                Row(
                    modifier = Modifier.fillMaxWidth(),
                    horizontalArrangement = Arrangement.SpaceBetween,
                    verticalAlignment = Alignment.CenterVertically
                ) {
                    TrackSectionHeader(
                        index = "03",
                        title = "Voiceover & Word Chips",
                        subtitle = project.renderSettings.voiceoverName.ifBlank { "No VO audio linked" }
                    )
                    AetherGlassActionPill(
                        label = "Pick VO",
                        icon = CraftIcon.AUDIO_WAVE,
                        onClick = onPickVoiceover,
                        modifier = Modifier.testTag("timeline_pick_vo_btn")
                    )
                }

                Box(
                    modifier = Modifier
                        .fillMaxWidth()
                        .height(50.dp)
                        .clip(RoundedCornerShape(12.dp))
                        .background(Color(0xFF0D1420))
                        .border(1.dp, glass.borderSubtle, RoundedCornerShape(12.dp))
                        .pointerInput(totalFrames) {
                            detectTapGestures { offset ->
                                val frac = (offset.x / size.width.coerceAtLeast(1)).coerceIn(0f, 1f)
                                onSeekFrame((frac * (totalFrames - 1)).roundToInt())
                            }
                        }
                ) {
                    Canvas(modifier = Modifier.fillMaxSize()) {
                        val midY = size.height * 0.5f
                        if (voDisplayBins.isEmpty()) {
                            drawLine(
                                color = p.textMuted.copy(alpha = 0.35f),
                                start = Offset(0f, midY),
                                end = Offset(size.width, midY),
                                strokeWidth = 1.5f
                            )
                        } else {
                            val stepW = size.width / voDisplayBins.size.toFloat()
                            voDisplayBins.forEachIndexed { idx, amp ->
                                val barH = (amp * size.height * 0.85f).coerceAtLeast(2f)
                                val x = idx * stepW + stepW * 0.5f
                                drawLine(
                                    color = Color(0xFF38BDF8),
                                    start = Offset(x, midY - barH * 0.5f),
                                    end = Offset(x, midY + barH * 0.5f),
                                    strokeWidth = max(2f, stepW * 0.6f)
                                )
                            }
                        }
                        val playX = (previewFrame.toFloat() / (totalFrames - 1).coerceAtLeast(1)) * size.width
                        drawLine(glass.accent, Offset(playX, 0f), Offset(playX, size.height), strokeWidth = 2.5f)
                    }
                }

                val words = wordDoc?.words.orEmpty()
                if (words.isNotEmpty()) {
                    val curSec: Double = previewFrame.toDouble() / fps.toDouble()
                    Row(
                        modifier = Modifier
                            .fillMaxWidth()
                            .horizontalScroll(rememberScrollState()),
                        horizontalArrangement = Arrangement.spacedBy(6.dp)
                    ) {
                        words.forEach { w ->
                            val isActive = curSec >= w.startSec && curSec <= w.endSec
                            val lowConf = w.uncertain || w.confidence < 0.65
                            val chipBg = when {
                                isActive -> glass.accent.copy(alpha = 0.28f)
                                lowConf -> glass.warning.copy(alpha = 0.16f)
                                else -> p.surfaceTier2.copy(alpha = 0.78f)
                            }
                            val chipBorder = when {
                                isActive -> glass.accent
                                lowConf -> glass.warning
                                else -> glass.borderSubtle
                            }
                            Row(
                                modifier = Modifier
                                    .clip(RoundedCornerShape(10.dp))
                                    .background(chipBg)
                                    .border(1.dp, chipBorder, RoundedCornerShape(10.dp))
                                    .clickable {
                                        val targetFrame = viewport.timeSecToFrame(w.startSec)
                                        onSeekFrame(targetFrame)
                                    }
                                    .padding(horizontal = 9.dp, vertical = 6.dp)
                                    .testTag("word_chip_${w.index}"),
                                verticalAlignment = Alignment.CenterVertically,
                                horizontalArrangement = Arrangement.spacedBy(5.dp)
                            ) {
                                Text(
                                    text = w.word,
                                    color = p.textPrimary,
                                    fontFamily = StudioSansFamily,
                                    fontWeight = if (isActive) FontWeight.Bold else FontWeight.Medium,
                                    fontSize = 11.sp
                                )
                                Text(
                                    text = String.format(Locale.US, "%.2fs", w.startSec),
                                    color = p.textMuted,
                                    fontFamily = StudioMonoFamily,
                                    fontSize = 9.sp,
                                    modifier = Modifier.clickable { editingWord = w }
                                )
                            }
                        }
                    }
                }
            }
        }

        // TRACK 4 — BGM + CANONICAL AUTO-DUCKING CURVE TRACK
        AetherGlassCard(cornerRadius = 20.dp, elevated = false) {
            Column(verticalArrangement = Arrangement.spacedBy(10.dp)) {
                Row(
                    modifier = Modifier.fillMaxWidth(),
                    horizontalArrangement = Arrangement.SpaceBetween,
                    verticalAlignment = Alignment.CenterVertically
                ) {
                    TrackSectionHeader(
                        index = "04",
                        title = "BGM & Auto-Ducking",
                        subtitle = project.renderSettings.bgmName.ifBlank { "Preset: ${project.renderSettings.bgmPreset}" }
                    )
                    AetherGlassActionPill(
                        label = "Pick BGM",
                        icon = CraftIcon.AUDIO_WAVE,
                        onClick = onPickBgm,
                        modifier = Modifier.testTag("timeline_pick_bgm_btn")
                    )
                }

                Box(
                    modifier = Modifier
                        .fillMaxWidth()
                        .height(52.dp)
                        .clip(RoundedCornerShape(12.dp))
                        .background(Color(0xFF101522))
                        .border(1.dp, glass.borderSubtle, RoundedCornerShape(12.dp))
                ) {
                    Canvas(modifier = Modifier.fillMaxSize()) {
                        val pts = duckingDisplayPoints
                        if (pts.size >= 2) {
                            val path = Path()
                            pts.forEachIndexed { i, gain ->
                                val x = (i.toFloat() / (pts.size - 1)) * size.width
                                val y = size.height - (gain.toFloat().coerceIn(0f, 1f) * (size.height - 10f)) - 5f
                                if (i == 0) path.moveTo(x, y) else path.lineTo(x, y)
                            }
                            drawPath(path, color = glass.success, style = Stroke(width = 3f))
                        } else {
                            drawLine(
                                color = glass.success.copy(alpha = 0.55f),
                                start = Offset(0f, 10f),
                                end = Offset(size.width, 10f),
                                strokeWidth = 2.5f
                            )
                        }
                        val playX = (previewFrame.toFloat() / (totalFrames - 1).coerceAtLeast(1)) * size.width
                        drawLine(glass.accent, Offset(playX, 0f), Offset(playX, size.height), strokeWidth = 2f)
                    }
                }

                Row(
                    modifier = Modifier.fillMaxWidth(),
                    horizontalArrangement = Arrangement.spacedBy(10.dp)
                ) {
                    Column(modifier = Modifier.weight(1f)) {
                        Text(
                            text = "Duck: −${String.format(Locale.US, "%.1f", duckingSettings.duckAmountDb)} dB",
                            color = p.textSecondary,
                            fontFamily = StudioMonoFamily,
                            fontSize = 10.sp
                        )
                        Slider(
                            value = duckingSettings.duckAmountDb.toFloat(),
                            onValueChange = { duckingSettings = duckingSettings.copy(duckAmountDb = it.toDouble()) },
                            onValueChangeFinished = { recomputeAndPersistDucking(duckingSettings) },
                            valueRange = 0f..24f,
                            colors = SliderDefaults.colors(thumbColor = glass.success, activeTrackColor = glass.success),
                            modifier = Modifier.height(26.dp)
                        )
                    }
                    Column(modifier = Modifier.weight(1f)) {
                        Text(
                            text = "Release: ${duckingSettings.releaseMs.roundToInt()} ms",
                            color = p.textSecondary,
                            fontFamily = StudioMonoFamily,
                            fontSize = 10.sp
                        )
                        Slider(
                            value = duckingSettings.releaseMs.toFloat(),
                            onValueChange = { duckingSettings = duckingSettings.copy(releaseMs = it.toDouble()) },
                            onValueChangeFinished = { recomputeAndPersistDucking(duckingSettings) },
                            valueRange = 40f..1200f,
                            colors = SliderDefaults.colors(thumbColor = glass.success, activeTrackColor = glass.success),
                            modifier = Modifier.height(26.dp)
                        )
                    }
                }
            }
        }

        // TRACK 5 — SFX & FOLEY MARKER TRACK
        AetherGlassCard(cornerRadius = 20.dp, elevated = false) {
            Column(verticalArrangement = Arrangement.spacedBy(10.dp)) {
                Row(
                    modifier = Modifier.fillMaxWidth(),
                    horizontalArrangement = Arrangement.SpaceBetween,
                    verticalAlignment = Alignment.CenterVertically
                ) {
                    TrackSectionHeader(
                        index = "05",
                        title = "SFX & Foley Markers",
                        subtitle = "${audioCues.size} synchronized audio cues"
                    )
                    AetherGlassActionPill(
                        label = "SFX Studio",
                        icon = CraftIcon.WAND,
                        onClick = onOpenSfxStudio,
                        modifier = Modifier.testTag("timeline_open_sfx_btn")
                    )
                }
                if (audioCues.isEmpty()) {
                    Text(
                        text = "No SFX markers yet. Tap SFX Studio to add procedural foley/whoosh/hit cues.",
                        color = p.textMuted,
                        fontSize = 11.sp
                    )
                } else {
                    Row(
                        modifier = Modifier
                            .fillMaxWidth()
                            .horizontalScroll(rememberScrollState()),
                        horizontalArrangement = Arrangement.spacedBy(8.dp)
                    ) {
                        audioCues.forEachIndexed { idx, cue ->
                            val cueFrame = viewport.timeSecToFrame(cue.atSeconds)
                            Column(
                                modifier = Modifier
                                    .clip(RoundedCornerShape(12.dp))
                                    .background(p.surfaceTier2.copy(alpha = 0.78f))
                                    .border(1.dp, glass.borderSubtle, RoundedCornerShape(12.dp))
                                    .clickable { onSeekFrame(cueFrame) }
                                    .padding(horizontal = 10.dp, vertical = 7.dp),
                                verticalArrangement = Arrangement.spacedBy(4.dp)
                            ) {
                                Text(
                                    text = cue.sfx,
                                    color = glass.accent,
                                    fontFamily = StudioSansFamily,
                                    fontWeight = FontWeight.Bold,
                                    fontSize = 11.sp
                                )
                                Text(
                                    text = "F$cueFrame (${String.format(Locale.US, "%.2fs", cue.atSeconds)})",
                                    color = p.textMuted,
                                    fontFamily = StudioMonoFamily,
                                    fontSize = 9.5.sp
                                )
                                Row(horizontalArrangement = Arrangement.spacedBy(4.dp)) {
                                    MiniTimelineButton("−5f") {
                                        val nextFrame = (cueFrame - 5).coerceAtLeast(0)
                                        val updated = audioCues.toMutableList()
                                        updated[idx] = cue.copy(atSeconds = nextFrame.toDouble() / fps.toDouble())
                                        onProjectChange(project.copy(audioCueOverrides = updated))
                                    }
                                    MiniTimelineButton("+5f") {
                                        val nextFrame = (cueFrame + 5).coerceAtMost(totalFrames - 1)
                                        val updated = audioCues.toMutableList()
                                        updated[idx] = cue.copy(atSeconds = nextFrame.toDouble() / fps.toDouble())
                                        onProjectChange(project.copy(audioCueOverrides = updated))
                                    }
                                }
                            }
                        }
                    }
                }
            }
        }
    }

    val trScene = transitionDialogScene
    if (trScene != null && modularManifest != null) {
        AlertDialog(
            onDismissRequest = { transitionDialogScene = null },
            containerColor = p.modalSurface,
            title = { Text("Transition after ${trScene.id}", color = p.textPrimary, fontWeight = FontWeight.Bold) },
            text = {
                Column(verticalArrangement = Arrangement.spacedBy(8.dp)) {
                    listOf(
                        "none" to 0,
                        "crossfade" to 15,
                        "whip_pan" to 12,
                        "match_cut_zoom" to 14,
                        "iris_wipe" to 16,
                        "light_leak_flash" to 12
                    ).forEach { (type, dur) ->
                        AetherGlassActionPill(
                            label = if (type == "none") "Hard Cut (0f)" else "$type ($dur frames)",
                            active = (trScene.transitionOut?.type ?: "none") == type,
                            onClick = {
                                TimelineEditValidatorV12.updateSceneTransition(
                                    manifest = modularManifest,
                                    sceneId = trScene.id,
                                    transitionType = if (type == "none") null else type,
                                    durationInFrames = dur
                                ).onSuccess {
                                    onUpdateModularManifest(it)
                                    transitionDialogScene = null
                                }.onFailure {
                                    Toast.makeText(activity, it.message ?: "Transition invalid", Toast.LENGTH_SHORT).show()
                                }
                            },
                            modifier = Modifier.fillMaxWidth()
                        )
                    }
                }
            },
            confirmButton = {
                TextButton(onClick = { transitionDialogScene = null }) { Text("Close", color = p.textSecondary) }
            }
        )
    }

    val wordToEdit = editingWord
    val currentWordDoc = wordDoc
    if (wordToEdit != null && currentWordDoc != null) {
        var startInput by remember(wordToEdit) { mutableStateOf(String.format(Locale.US, "%.3f", wordToEdit.startSec)) }
        var endInput by remember(wordToEdit) { mutableStateOf(String.format(Locale.US, "%.3f", wordToEdit.endSec)) }
        AlertDialog(
            onDismissRequest = { editingWord = null },
            containerColor = p.modalSurface,
            title = { Text("Adjust Word Timing: \"${wordToEdit.word}\"", color = p.textPrimary, fontWeight = FontWeight.Bold) },
            text = {
                Column(verticalArrangement = Arrangement.spacedBy(8.dp)) {
                    OutlinedTextField(
                        value = startInput,
                        onValueChange = { startInput = it },
                        label = { Text("Start (sec)") },
                        singleLine = true
                    )
                    OutlinedTextField(
                        value = endInput,
                        onValueChange = { endInput = it },
                        label = { Text("End (sec)") },
                        singleLine = true
                    )
                }
            },
            confirmButton = {
                TextButton(onClick = {
                    val s = startInput.toDoubleOrNull()
                    val e = endInput.toDoubleOrNull()
                    if (s == null || e == null || s < 0.0 || e <= s || e > voDurationSec + 0.05) {
                        Toast.makeText(activity, "Invalid word timing bounds.", Toast.LENGTH_SHORT).show()
                        return@TextButton
                    }
                    val updatedWords = currentWordDoc.words.map { w ->
                        if (w.index == wordToEdit.index) {
                            w.copy(
                                startSec = s,
                                endSec = e,
                                manualOverride = true,
                                uncertain = false,
                                confidence = 1.0,
                                confidenceType = WordTimestampEntry.CONFIDENCE_TYPE_MANUAL,
                                method = WordTimestampEntry.METHOD_MANUAL_USER_OVERRIDE
                            )
                        } else w
                    }
                    val updatedDoc = currentWordDoc.copy(words = updatedWords)
                    wordDoc = updatedDoc
                    editingWord = null
                    scope.launch {
                        withContext(Dispatchers.IO) {
                            runCatching { ForcedAlignmentEngine.writeAtomic(File(audioDir, "wordTimestamps.json"), updatedDoc) }
                        }
                        onSeekFrame(viewport.timeSecToFrame(s))
                    }
                }) {
                    Text("Save", color = glass.accent, fontWeight = FontWeight.Bold)
                }
            },
            dismissButton = {
                TextButton(onClick = { editingWord = null }) { Text("Cancel", color = p.textSecondary) }
            }
        )
    }
}

@Composable
private fun TrackSectionHeader(
    index: String,
    title: String,
    subtitle: String
) {
    val p = LocalStudioPalette.current
    val glass = LocalLiquidGlassTokens.current
    Row(
        verticalAlignment = Alignment.CenterVertically,
        horizontalArrangement = Arrangement.spacedBy(8.dp)
    ) {
        Box(
            modifier = Modifier
                .clip(RoundedCornerShape(8.dp))
                .background(glass.accent.copy(alpha = 0.18f))
                .padding(horizontal = 7.dp, vertical = 3.dp)
        ) {
            Text(
                text = index,
                color = glass.accent,
                fontFamily = StudioMonoFamily,
                fontWeight = FontWeight.Bold,
                fontSize = 10.sp
            )
        }
        Column {
            Text(
                text = title,
                color = p.textPrimary,
                fontFamily = StudioSansFamily,
                fontWeight = FontWeight.Bold,
                fontSize = 12.5.sp
            )
            Text(
                text = subtitle,
                color = p.textMuted,
                fontFamily = StudioMonoFamily,
                fontSize = 9.5.sp,
                maxLines = 1,
                overflow = TextOverflow.Ellipsis
            )
        }
    }
}

@Composable
private fun MiniTimelineButton(
    label: String,
    onClick: () -> Unit
) {
    val p = LocalStudioPalette.current
    val glass = LocalLiquidGlassTokens.current
    Box(
        modifier = Modifier
            .clip(RoundedCornerShape(8.dp))
            .background(glass.glassSurface.copy(alpha = 0.85f))
            .border(1.dp, glass.borderSubtle, RoundedCornerShape(8.dp))
            .clickable(onClick = onClick)
            .padding(horizontal = 8.dp, vertical = 4.dp),
        contentAlignment = Alignment.Center
    ) {
        Text(
            text = label,
            color = p.textPrimary,
            fontFamily = StudioMonoFamily,
            fontWeight = FontWeight.SemiBold,
            fontSize = 9.5.sp
        )
    }
}

private suspend fun captureRealThumbnailBitmap(
    runtime: WebCanvasRuntime,
    project: StudioProject,
    frameIndex: Int
): Bitmap? = withContext(Dispatchers.Default) {
    runCatching {
        val thumbProject = project.copy(
            renderSettings = project.renderSettings.copy(
                longEdge = 256,
                quality = "medium",
                motionBlurSamples = 1,
                temporalSampleCount = 1
            )
        )
        val (w, h) = thumbProject.renderSettings.dimensions()
        val rgba = runtime.requestExportFrame(thumbProject, frameIndex, livePreview = false)
            .get(12L, TimeUnit.SECONDS)
        val verticalFlipped = runtime.lastExportFrameVerticalFlipped
        if (rgba.size < w * h * 4) return@runCatching null
        val oriented = if (verticalFlipped) {
            val rowBytes = w * 4
            ByteArray(rowBytes * h).also { dst ->
                for (y in 0 until h) {
                    System.arraycopy(rgba, (h - 1 - y) * rowBytes, dst, y * rowBytes, rowBytes)
                }
            }
        } else {
            rgba
        }
        val full = Bitmap.createBitmap(w, h, Bitmap.Config.ARGB_8888)
        try {
            full.copyPixelsFromBuffer(ByteBuffer.wrap(oriented, 0, w * h * 4))
            val targetH = ((192f * h) / w.coerceAtLeast(1)).roundToInt().coerceAtLeast(64)
            Bitmap.createScaledBitmap(full, 192, targetH, true)
        } finally {
            if (!full.isRecycled) runCatching { full.recycle() }
        }
    }.getOrNull()
}
