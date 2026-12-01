package app.codetovideo.studio.ui

import android.net.Uri
import android.widget.Toast
import androidx.activity.compose.rememberLauncherForActivityResult
import androidx.activity.result.contract.ActivityResultContracts.OpenDocument
import androidx.compose.foundation.Canvas
import androidx.compose.foundation.background
import androidx.compose.foundation.border
import androidx.compose.foundation.clickable
import androidx.compose.foundation.gestures.detectHorizontalDragGestures
import androidx.compose.foundation.horizontalScroll
import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Box
import androidx.compose.foundation.layout.BoxWithConstraints
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.Row
import androidx.compose.foundation.layout.Spacer
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.height
import androidx.compose.foundation.layout.offset
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.layout.size
import androidx.compose.foundation.layout.width
import androidx.compose.foundation.rememberScrollState
import androidx.compose.foundation.shape.CircleShape
import androidx.compose.foundation.shape.RoundedCornerShape
import androidx.compose.foundation.verticalScroll
import androidx.compose.material3.AlertDialog
import androidx.compose.material3.OutlinedTextField
import androidx.compose.material3.OutlinedTextFieldDefaults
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
import androidx.compose.ui.geometry.CornerRadius
import androidx.compose.ui.geometry.Offset
import androidx.compose.ui.geometry.Size
import androidx.compose.ui.graphics.Color
import androidx.compose.ui.hapticfeedback.HapticFeedbackType
import androidx.compose.ui.input.pointer.pointerInput
import androidx.compose.ui.platform.LocalHapticFeedback
import androidx.compose.ui.platform.testTag
import androidx.compose.ui.text.TextStyle
import androidx.compose.ui.text.font.FontWeight
import androidx.compose.ui.text.style.TextOverflow
import androidx.compose.ui.unit.dp
import androidx.compose.ui.unit.sp
import app.codetovideo.studio.MainActivity
import app.codetovideo.studio.core.AudioCue
import app.codetovideo.studio.core.StudioAudioConfig
import app.codetovideo.studio.core.StudioSceneMarker
import app.codetovideo.studio.core.StudioSubtitleConfig
import app.codetovideo.studio.render.AudioAuditionPlayer
import app.codetovideo.studio.render.CustomSfxRepository
import app.codetovideo.studio.render.ProceduralAudioEngine
import app.codetovideo.studio.render.SfxCatalog
import app.codetovideo.studio.render.SfxCategory
import app.codetovideo.studio.ui.theme.LocalStudioPalette
import app.codetovideo.studio.ui.theme.StudioMonoFamily
import app.codetovideo.studio.ui.theme.StudioSansFamily
import kotlinx.coroutines.Dispatchers
import kotlinx.coroutines.launch
import kotlinx.coroutines.withContext
import java.util.Locale
import kotlin.math.abs

@Composable
fun SfxStudioManagerDialog(
    activity: MainActivity,
    isLight: Boolean = false,
    onDismiss: () -> Unit,
    onPickSfxId: ((String) -> Unit)? = null
) {
    val p = LocalStudioPalette.current
    val haptic = LocalHapticFeedback.current
    val scope = rememberCoroutineScope()
    var selectedCat by remember { mutableStateOf(SfxCategory.EXPLAINER_POP) }
    var searchQuery by remember { mutableStateOf("") }
    var customTick by remember { mutableIntStateOf(0) }
    var importTargetSlot by remember { mutableStateOf<String?>(null) }
    var importing by remember { mutableStateOf(false) }

    val customSlots = remember(customTick) { CustomSfxRepository.listCustomSlots(activity) }

    val pickCustomSfx = rememberLauncherForActivityResult(OpenDocument()) { uri: Uri? ->
        val slot = importTargetSlot
        importTargetSlot = null
        if (uri != null && slot != null) {
            importing = true
            scope.launch {
                val res = withContext(Dispatchers.IO) {
                    runCatching { CustomSfxRepository.importFromUri(activity, uri, slot) }
                }
                importing = false
                res.onSuccess {
                    customTick++
                    Toast.makeText(activity, "SFX '$slot' diganti dengan audio kustom", Toast.LENGTH_SHORT).show()
                    AudioAuditionPlayer.play(activity, slot)
                }.onFailure { err ->
                    Toast.makeText(activity, err.message ?: "Gagal impor SFX", Toast.LENGTH_LONG).show()
                }
            }
        }
    }

    val filteredEntries = remember(selectedCat, searchQuery, onPickSfxId) {
        val q = searchQuery.trim().lowercase()
        val base = if (onPickSfxId != null) {
            if (q.isNotEmpty()) SfxCatalog.SFX_ONLY else SfxCatalog.byCategory(selectedCat).filter { !it.isAmbience }
        } else {
            if (q.isNotEmpty()) SfxCatalog.ALL else SfxCatalog.byCategory(selectedCat)
        }
        if (q.isEmpty()) base else base.filter { it.id.contains(q) || it.desc.lowercase().contains(q) }
    }

    AlertDialog(
        onDismissRequest = { AudioAuditionPlayer.stop(); onDismiss() },
        containerColor = p.surfaceTier1,
        title = {
            Column(verticalArrangement = Arrangement.spacedBy(2.dp)) {
                Text(
                    text = if (onPickSfxId != null) "Pilih SFX (${SfxCatalog.SFX_ONLY.size} Studio SFX)" else "Studio Sound Engine ${app.codetovideo.studio.ui.theme.AppVersion.DISPLAY}",
                    color = p.textPrimary,
                    fontWeight = FontWeight.Bold,
                    fontSize = 15.5.sp,
                    fontFamily = StudioSansFamily
                )
                Text(
                    text = "${SfxCatalog.SFX_ONLY.size} SFX & Foley - ${SfxCatalog.AMBIENCE_ONLY.size} Ambience - 6 BGM Offline",
                    color = p.textSecondary,
                    fontSize = 11.sp
                )
            }
        },
        text = {
            Column(verticalArrangement = Arrangement.spacedBy(9.dp)) {
                OutlinedTextField(
                    value = searchQuery,
                    onValueChange = { searchQuery = it.take(40) },
                    singleLine = true,
                    placeholder = { Text("Cari 300+ SFX (mis. paper, haptic, meow, boom)...", fontSize = 11.sp, color = p.textMuted) },
                    modifier = Modifier.fillMaxWidth().testTag("sfx_search_input"),
                    shape = RoundedCornerShape(10.dp),
                    textStyle = TextStyle(color = p.textPrimary, fontSize = 12.sp),
                    colors = OutlinedTextFieldDefaults.colors(
                        focusedBorderColor = p.accent,
                        unfocusedBorderColor = p.hairlineBorder,
                        focusedContainerColor = p.surfaceTier2,
                        unfocusedContainerColor = p.surfaceTier2
                    )
                )

                val cats = if (onPickSfxId != null) SfxCategory.entries.filter { it != SfxCategory.AMBIENCE_BEDS } else SfxCategory.entries
                Row(
                    modifier = Modifier.fillMaxWidth().horizontalScroll(rememberScrollState()),
                    horizontalArrangement = Arrangement.spacedBy(6.dp)
                ) {
                    cats.forEach { cat ->
                        val active = cat == selectedCat && searchQuery.isBlank()
                        Box(
                            modifier = Modifier
                                .clip(RoundedCornerShape(8.dp))
                                .background(if (active) p.accent else p.surfaceTier2)
                                .border(1.dp, if (active) p.accent else p.hairlineBorder, RoundedCornerShape(8.dp))
                                .clickable {
                                    haptic.performHapticFeedback(HapticFeedbackType.TextHandleMove)
                                    searchQuery = ""
                                    selectedCat = cat
                                }
                                .padding(horizontal = 10.dp, vertical = 6.dp)
                        ) {
                            Text(
                                text = cat.title,
                                color = if (active) p.onAccent else p.textPrimary,
                                fontSize = 11.sp,
                                fontWeight = if (active) FontWeight.Bold else FontWeight.Medium,
                                maxLines = 1,
                                softWrap = false
                            )
                        }
                    }
                }

                if (importing) {
                    Text("Mengonversi & menormalisasi audio ke 44.1 kHz WAV...", color = p.accent, fontSize = 11.sp)
                }

                Column(
                    modifier = Modifier
                        .fillMaxWidth()
                        .height(300.dp)
                        .verticalScroll(rememberScrollState()),
                    verticalArrangement = Arrangement.spacedBy(7.dp)
                ) {
                    filteredEntries.forEach { entry ->
                        val isCustom = !entry.isAmbience && customSlots.contains(entry.id)
                        Row(
                            modifier = Modifier
                                .fillMaxWidth()
                                .clip(RoundedCornerShape(10.dp))
                                .background(p.surfaceTier2)
                                .border(1.dp, if (isCustom) p.readyGreen.copy(alpha = 0.6f) else p.hairlineBorder, RoundedCornerShape(10.dp))
                                .clickable {
                                    haptic.performHapticFeedback(HapticFeedbackType.TextHandleMove)
                                    if (entry.isAmbience) AudioAuditionPlayer.playAmbience(entry.id)
                                    else AudioAuditionPlayer.play(activity, entry.id)
                                }
                                .padding(horizontal = 10.dp, vertical = 8.dp),
                            verticalAlignment = Alignment.CenterVertically,
                            horizontalArrangement = Arrangement.spacedBy(8.dp)
                        ) {
                            Box(
                                modifier = Modifier
                                    .size(28.dp)
                                    .clip(RoundedCornerShape(8.dp))
                                    .background(p.accentSoft),
                                contentAlignment = Alignment.Center
                            ) {
                                StudioIcon(CraftIcon.PLAY, tint = p.accent, size = 12.dp)
                            }

                            Column(Modifier.weight(1f)) {
                                Row(verticalAlignment = Alignment.CenterVertically, horizontalArrangement = Arrangement.spacedBy(5.dp)) {
                                    Text(
                                        text = entry.id,
                                        color = p.textPrimary,
                                        fontSize = 11.5.sp,
                                        fontWeight = FontWeight.Bold,
                                        fontFamily = StudioMonoFamily,
                                        maxLines = 1,
                                        overflow = TextOverflow.Ellipsis,
                                        modifier = Modifier.weight(1f, fill = false)
                                    )
                                    if (entry.isImpact) {
                                        Text("DUCK", color = p.warningAmber, fontSize = 8.5.sp, fontWeight = FontWeight.Bold, fontFamily = StudioMonoFamily)
                                    }
                                    if (isCustom) {
                                        Text("CUSTOM", color = p.readyGreen, fontSize = 8.5.sp, fontWeight = FontWeight.Bold, fontFamily = StudioMonoFamily)
                                    }
                                }
                                Text(entry.desc, color = p.textSecondary, fontSize = 10.sp, maxLines = 1, overflow = TextOverflow.Ellipsis)
                            }

                            if (onPickSfxId != null && !entry.isAmbience) {
                                Box(
                                    modifier = Modifier
                                        .clip(RoundedCornerShape(8.dp))
                                        .background(p.accent)
                                        .clickable {
                                            AudioAuditionPlayer.stop()
                                            onPickSfxId(entry.id)
                                        }
                                        .padding(horizontal = 10.dp, vertical = 6.dp)
                                ) {
                                    Text("Pilih", color = p.onAccent, fontSize = 10.5.sp, fontWeight = FontWeight.Bold)
                                }
                            } else if (!entry.isAmbience) {
                                if (isCustom) {
                                    Box(
                                        modifier = Modifier
                                            .clip(RoundedCornerShape(8.dp))
                                            .background(p.errorRed.copy(alpha = 0.14f))
                                            .border(1.dp, p.errorRed.copy(alpha = 0.45f), RoundedCornerShape(8.dp))
                                            .clickable {
                                                CustomSfxRepository.deleteCustom(activity, entry.id)
                                                customTick++
                                                Toast.makeText(activity, "Slot '${entry.id}' dikembalikan ke studio", Toast.LENGTH_SHORT).show()
                                            }
                                            .padding(horizontal = 8.dp, vertical = 5.dp)
                                    ) {
                                        Text("Reset", color = p.errorRed, fontSize = 10.sp, fontWeight = FontWeight.SemiBold)
                                    }
                                } else {
                                    Box(
                                        modifier = Modifier
                                            .clip(RoundedCornerShape(8.dp))
                                            .background(p.surfaceTier1)
                                            .border(1.dp, p.hairlineBorder, RoundedCornerShape(8.dp))
                                            .clickable {
                                                importTargetSlot = entry.id
                                                pickCustomSfx.launch(arrayOf("audio/*"))
                                            }
                                            .padding(horizontal = 8.dp, vertical = 5.dp)
                                    ) {
                                        Text("Impor", color = p.textPrimary, fontSize = 10.sp, fontWeight = FontWeight.Medium)
                                    }
                                }
                            }
                        }
                    }
                }
            }
        },
        dismissButton = {
            Row(
                modifier = Modifier
                    .padding(end = 8.dp)
                    .clip(RoundedCornerShape(10.dp))
                    .background(p.surfaceTier2)
                    .border(1.dp, p.hairlineBorder, RoundedCornerShape(10.dp))
                    .clickable { AudioAuditionPlayer.stop() }
                    .padding(horizontal = 14.dp, vertical = 9.dp)
                    .testTag("sfx_modal_stop_button"),
                verticalAlignment = Alignment.CenterVertically,
                horizontalArrangement = Arrangement.spacedBy(6.dp)
            ) {
                StudioIcon(CraftIcon.STOP, tint = p.textSecondary, size = 12.dp)
                Text("Stop", color = p.textPrimary, fontSize = 12.sp, fontWeight = FontWeight.SemiBold, maxLines = 1, softWrap = false)
            }
        },
        confirmButton = {
            Box(
                modifier = Modifier
                    .clip(RoundedCornerShape(10.dp))
                    .background(p.accent)
                    .clickable { AudioAuditionPlayer.stop(); onDismiss() }
                    .padding(horizontal = 18.dp, vertical = 9.dp)
                    .testTag("sfx_modal_done_button"),
                contentAlignment = Alignment.Center
            ) {
                Text("Selesai", color = p.onAccent, fontSize = 12.sp, fontWeight = FontWeight.Bold, maxLines = 1, softWrap = false)
            }
        }
    )
}

/**
 * Interactive 4-Track Mini-NLE Timeline (Studio Craft v5.0):
 * - Track 1: Scenes Track (tap scene block to jump playhead)
 * - Track 2: VO & BGM Dual Waveform Track (uses real decoded audio waveform when available!)
 * - Track 3: Draggable SFX Pins Track + Spatial Pan / Pitch / Reverb Inspector
 * - Track 4: Subtitle Karaoke Track
 */
@Composable
fun AudioCueTimelineStrip(
    activity: MainActivity,
    audioConfig: StudioAudioConfig,
    durationSeconds: Int,
    currentPlayheadSec: Double,
    hasUnsyncedOverrides: Boolean,
    isLight: Boolean = false,
    onCuesChanged: (List<AudioCue>) -> Unit,
    onWriteBackToCode: () -> Unit,
    scenes: List<StudioSceneMarker> = emptyList(),
    subtitles: StudioSubtitleConfig = StudioSubtitleConfig(),
    bgmPreset: String = "none",
    realVoWaveform: List<Float>? = null,
    realBgmWaveform: List<Float>? = null,
    onSeekSeconds: ((Double) -> Unit)? = null
) {
    val p = LocalStudioPalette.current
    val haptic = LocalHapticFeedback.current
    val accentPurple = Color(0xFF8B5CF6)

    val cues = audioConfig.cues
    val dur = durationSeconds.coerceAtLeast(1).toDouble()
    var selectedIdx by remember(cues.size) { mutableIntStateOf(if (cues.isNotEmpty()) 0 else -1) }
    var showSfxPickerForIdx by remember { mutableStateOf<Int?>(null) }

    val fallbackPair = remember(durationSeconds, audioConfig, bgmPreset) {
        ProceduralAudioEngine.computeDualTimelineWaveform(
            durationSeconds = durationSeconds,
            config = audioConfig,
            hasVo = true,
            hasBgm = bgmPreset != "none" || audioConfig.bgmPreset != "none",
            bars = 54
        )
    }
    val voWave = realVoWaveform?.takeIf { it.isNotEmpty() } ?: fallbackPair.first
    val bgmWave = realBgmWaveform?.takeIf { it.isNotEmpty() } ?: fallbackPair.second

    fun cueSec(cue: AudioCue): Double =
        (if (cue.atProgress != null) cue.atProgress * dur else cue.atSeconds).coerceIn(0.0, dur)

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
            StudioIcon(CraftIcon.TIMELINE, tint = p.accent, size = 15.dp)
            Text(
                text = "TIMELINE 4-TRACK & PIN SFX (${cues.size})",
                color = p.textSecondary,
                fontSize = 10.sp,
                fontWeight = FontWeight.Bold,
                fontFamily = StudioMonoFamily,
                maxLines = 1,
                overflow = TextOverflow.Ellipsis,
                modifier = Modifier.weight(1f)
            )
            Box(
                modifier = Modifier
                    .clip(RoundedCornerShape(7.dp))
                    .background(p.accentSoft)
                    .clickable {
                        val added = cues + AudioCue(
                            atSeconds = (kotlin.math.round(currentPlayheadSec * 10.0) / 10.0).coerceIn(0.0, dur),
                            atProgress = null,
                            sfx = "bubble_pop",
                            gain = 0.65f,
                            pitch = 1.0f,
                            pan = 0.0f,
                            reverb = "none"
                        )
                        onCuesChanged(added)
                        selectedIdx = added.lastIndex
                        AudioAuditionPlayer.play(activity, "bubble_pop")
                    }
                    .padding(horizontal = 9.dp, vertical = 5.dp)
                    .testTag("add_sfx_pin_button")
            ) {
                Text("+ Pin", color = p.accent, fontSize = 10.sp, fontWeight = FontWeight.Bold)
            }
            if (hasUnsyncedOverrides) {
                Box(
                    modifier = Modifier
                        .clip(RoundedCornerShape(7.dp))
                        .background(p.readyGreen.copy(alpha = 0.16f))
                        .border(1.dp, p.readyGreen.copy(alpha = 0.55f), RoundedCornerShape(7.dp))
                        .clickable { onWriteBackToCode() }
                        .padding(horizontal = 9.dp, vertical = 5.dp)
                        .testTag("write_cues_to_code_button")
                ) {
                    Text("Tulis ke Kode", color = p.readyGreen, fontSize = 10.sp, fontWeight = FontWeight.Bold)
                }
            }
        }

        // TRACK 1: SCENES TRACK
        if (scenes.isNotEmpty()) {
            Row(
                modifier = Modifier
                    .fillMaxWidth()
                    .height(24.dp)
                    .clip(RoundedCornerShape(7.dp))
                    .background(p.surfaceTier1)
                    .border(1.dp, p.hairlineBorder, RoundedCornerShape(7.dp)),
                verticalAlignment = Alignment.CenterVertically
            ) {
                scenes.forEachIndexed { idx, scene ->
                    val spanSec = (scene.endSeconds - scene.startSeconds).coerceAtLeast(0.2)
                    val isAct = currentPlayheadSec >= scene.startSeconds && currentPlayheadSec < scene.endSeconds
                    val blockCol = when (idx % 3) {
                        0 -> p.accent
                        1 -> accentPurple
                        else -> p.readyGreen
                    }
                    Box(
                        modifier = Modifier
                            .weight(spanSec.toFloat())
                            .height(24.dp)
                            .background(blockCol.copy(alpha = if (isAct) 0.42f else 0.14f))
                            .border(0.5.dp, blockCol.copy(alpha = 0.45f))
                            .clickable {
                                haptic.performHapticFeedback(HapticFeedbackType.TextHandleMove)
                                onSeekSeconds?.invoke(scene.startSeconds)
                            }
                            .padding(horizontal = 5.dp),
                        contentAlignment = Alignment.CenterStart
                    ) {
                        Text(
                            text = scene.label,
                            color = if (isAct) Color.White else p.textPrimary,
                            fontSize = 9.sp,
                            fontWeight = if (isAct) FontWeight.Bold else FontWeight.Medium,
                            maxLines = 1,
                            overflow = TextOverflow.Ellipsis
                        )
                    }
                }
            }
        }

        // TRACK 2 & 3: VO/BGM DUAL WAVEFORM + DRAGGABLE SFX PINS
        BoxWithConstraints(
            modifier = Modifier
                .fillMaxWidth()
                .height(68.dp)
                .clip(RoundedCornerShape(10.dp))
                .background(p.codeBg)
                .border(1.dp, p.hairlineBorder, RoundedCornerShape(10.dp))
                .padding(horizontal = 8.dp, vertical = 6.dp)
        ) {
            val trackW = maxWidth
            Canvas(modifier = Modifier.matchParentSize()) {
                val n = voWave.size.coerceAtLeast(1)
                val barW = (size.width / n) * 0.54f
                val step = size.width / n
                val midY = size.height * 0.52f
                for (i in 0 until n) {
                    val x = i * step + (step - barW) * 0.5f
                    val vVal = voWave[i].coerceIn(0f, 1f)
                    val bVal = bgmWave.getOrElse(i) { 0.18f }.coerceIn(0f, 1f)
                    val hVo = (vVal * size.height * 0.45f).coerceAtLeast(3f)
                    val hBgm = (bVal * size.height * 0.42f).coerceAtLeast(2.5f)
                    drawRoundRect(
                        color = p.accent.copy(alpha = 0.42f + vVal * 0.45f),
                        topLeft = Offset(x, midY - hVo),
                        size = Size(barW, hVo),
                        cornerRadius = CornerRadius(barW * 0.4f, barW * 0.4f)
                    )
                    drawRoundRect(
                        color = p.readyGreen.copy(alpha = 0.34f + bVal * 0.40f),
                        topLeft = Offset(x, midY + 1f),
                        size = Size(barW, hBgm),
                        cornerRadius = CornerRadius(barW * 0.4f, barW * 0.4f)
                    )
                }
                val phX = ((currentPlayheadSec / dur).coerceIn(0.0, 1.0) * size.width).toFloat()
                drawLine(Color.White.copy(alpha = 0.9f), Offset(phX, 0f), Offset(phX, size.height), strokeWidth = 2f)
            }

            cues.forEachIndexed { idx, cue ->
                val frac = (cueSec(cue) / dur).toFloat().coerceIn(0f, 1f)
                val isSel = idx == selectedIdx
                val pinColor = if (SfxCatalog.isImpactSfx(cue.sfx)) p.warningAmber else p.accent
                val xOff = ((trackW - 18.dp) * frac).coerceAtLeast(0.dp)
                Box(
                    modifier = Modifier
                        .offset(x = xOff, y = 2.dp)
                        .size(width = 18.dp, height = 50.dp)
                        .pointerInput(idx, cues.size, dur) {
                            detectHorizontalDragGestures(
                                onDragStart = { selectedIdx = idx },
                                onHorizontalDrag = { change, dragAmount ->
                                    change.consume()
                                    val pxWidth = trackW.toPx().coerceAtLeast(1f)
                                    val curSec = cueSec(cues[idx])
                                    val deltaSec = (dragAmount / pxWidth) * dur
                                    val nextSec = (kotlin.math.round((curSec + deltaSec).coerceIn(0.0, dur) * 20.0) / 20.0)
                                    val updated = cues.toMutableList()
                                    updated[idx] = cues[idx].copy(atSeconds = nextSec, atProgress = null)
                                    onCuesChanged(updated)
                                }
                            )
                        }
                        .clickable {
                            selectedIdx = idx
                            haptic.performHapticFeedback(HapticFeedbackType.TextHandleMove)
                            AudioAuditionPlayer.play(activity, cue.sfx, cue.pitch, cue.pan, cue.reverb)
                        },
                    contentAlignment = Alignment.TopCenter
                ) {
                    Box(
                        modifier = Modifier
                            .size(if (isSel) 14.dp else 10.dp)
                            .clip(CircleShape)
                            .background(if (isSel) Color.White else pinColor)
                            .border(2.dp, pinColor, CircleShape)
                    )
                }
            }
        }

        // TRACK 4: SUBTITLE TRACK
        if (subtitles.cues.isNotEmpty()) {
            BoxWithConstraints(
                modifier = Modifier
                    .fillMaxWidth()
                    .height(20.dp)
                    .clip(RoundedCornerShape(6.dp))
                    .background(p.surfaceTier1)
                    .border(1.dp, p.hairlineBorder, RoundedCornerShape(6.dp))
            ) {
                val trackW = maxWidth
                subtitles.cues.forEach { line ->
                    val startFrac = (line.start / dur).toFloat().coerceIn(0f, 1f)
                    val endFrac = (line.end / dur).toFloat().coerceIn(startFrac, 1f)
                    val wFrac = (endFrac - startFrac).coerceAtLeast(0.03f)
                    val isAct = currentPlayheadSec >= line.start && currentPlayheadSec <= line.end
                    Box(
                        modifier = Modifier
                            .offset(x = trackW * startFrac)
                            .width(trackW * wFrac)
                            .height(20.dp)
                            .background(p.warningAmber.copy(alpha = if (isAct) 0.45f else 0.20f))
                            .border(0.5.dp, p.warningAmber.copy(alpha = 0.65f))
                            .clickable { onSeekSeconds?.invoke(line.start) }
                            .padding(horizontal = 3.dp),
                        contentAlignment = Alignment.CenterStart
                    ) {
                        Text(
                            text = line.text,
                            color = p.textPrimary,
                            fontSize = 8.sp,
                            maxLines = 1,
                            overflow = TextOverflow.Ellipsis
                        )
                    }
                }
            }
        }

        // Scrollable cue chips
        if (cues.isNotEmpty()) {
            Row(
                modifier = Modifier.fillMaxWidth().horizontalScroll(rememberScrollState()),
                horizontalArrangement = Arrangement.spacedBy(6.dp)
            ) {
                cues.forEachIndexed { idx, cue ->
                    val isSel = idx == selectedIdx
                    val timeLabel = String.format(Locale.US, "%.2fs", cueSec(cue))
                    Row(
                        modifier = Modifier
                            .clip(RoundedCornerShape(8.dp))
                            .background(if (isSel) p.accent else p.surfaceTier1)
                            .border(1.dp, if (isSel) p.accent else p.hairlineBorder, RoundedCornerShape(8.dp))
                            .clickable {
                                selectedIdx = idx
                                haptic.performHapticFeedback(HapticFeedbackType.TextHandleMove)
                                AudioAuditionPlayer.play(activity, cue.sfx, cue.pitch, cue.pan, cue.reverb)
                            }
                            .padding(horizontal = 8.dp, vertical = 5.dp),
                        verticalAlignment = Alignment.CenterVertically,
                        horizontalArrangement = Arrangement.spacedBy(5.dp)
                    ) {
                        StudioIcon(CraftIcon.PLAY, tint = if (isSel) p.onAccent else p.accent, size = 10.dp)
                        Text(timeLabel, color = if (isSel) p.onAccent else p.accent, fontSize = 9.5.sp, fontFamily = StudioMonoFamily, fontWeight = FontWeight.Bold)
                        Text(cue.sfx, color = if (isSel) p.onAccent else p.textPrimary, fontSize = 10.sp, fontFamily = StudioMonoFamily)
                    }
                }
            }
        }

        // Selected SFX Pin Spatial Inspector
        if (selectedIdx in cues.indices) {
            val sel = cues[selectedIdx]
            val sec = cueSec(sel)
            Column(
                modifier = Modifier
                    .fillMaxWidth()
                    .clip(RoundedCornerShape(10.dp))
                    .background(p.surfaceTier1)
                    .border(1.dp, p.hairlineBorder, RoundedCornerShape(10.dp))
                    .padding(horizontal = 10.dp, vertical = 8.dp),
                verticalArrangement = Arrangement.spacedBy(6.dp)
            ) {
                Row(
                    modifier = Modifier.fillMaxWidth(),
                    verticalAlignment = Alignment.CenterVertically,
                    horizontalArrangement = Arrangement.spacedBy(6.dp)
                ) {
                    Column(Modifier.weight(1f)) {
                        Text(sel.sfx, color = p.textPrimary, fontSize = 11.5.sp, fontWeight = FontWeight.Bold, fontFamily = StudioMonoFamily, maxLines = 1, overflow = TextOverflow.Ellipsis)
                        Text(
                            "Waktu ${String.format(Locale.US, "%.2fs", sec)} - Pan ${String.format(Locale.US, "%+.1f", sel.pan)} - Pitch ${String.format(Locale.US, "%.2fx", sel.pitch)} - ${sel.reverb}",
                            color = p.textSecondary,
                            fontSize = 9.5.sp
                        )
                    }
                    PinActionChip("-0.1s", p.textPrimary, p.hairlineBorder) {
                        val next = (kotlin.math.round((sec - 0.1).coerceAtLeast(0.0) * 100.0) / 100.0)
                        val list = cues.toMutableList()
                        list[selectedIdx] = sel.copy(atSeconds = next, atProgress = null)
                        onCuesChanged(list)
                    }
                    PinActionChip("+0.1s", p.textPrimary, p.hairlineBorder) {
                        val next = (kotlin.math.round((sec + 0.1).coerceAtMost(dur) * 100.0) / 100.0)
                        val list = cues.toMutableList()
                        list[selectedIdx] = sel.copy(atSeconds = next, atProgress = null)
                        onCuesChanged(list)
                    }
                    PinActionChip("Ganti", p.accent, p.accent.copy(alpha = 0.55f)) {
                        showSfxPickerForIdx = selectedIdx
                    }
                    Box(
                        modifier = Modifier
                            .size(26.dp)
                            .clip(RoundedCornerShape(7.dp))
                            .background(p.errorRed.copy(alpha = 0.14f))
                            .clickable {
                                val list = cues.toMutableList()
                                list.removeAt(selectedIdx)
                                selectedIdx = (selectedIdx - 1).coerceAtLeast(if (list.isEmpty()) -1 else 0)
                                onCuesChanged(list)
                            },
                        contentAlignment = Alignment.Center
                    ) {
                        StudioIcon(CraftIcon.TRASH, tint = p.errorRed, size = 12.dp)
                    }
                }

                Row(
                    modifier = Modifier.fillMaxWidth().horizontalScroll(rememberScrollState()),
                    verticalAlignment = Alignment.CenterVertically,
                    horizontalArrangement = Arrangement.spacedBy(5.dp)
                ) {
                    Text("Spatial:", color = p.textSecondary, fontSize = 9.5.sp, fontWeight = FontWeight.SemiBold)
                    listOf("L" to -0.65f, "C" to 0.0f, "R" to 0.65f).forEach { (label, panVal) ->
                        val active = abs(sel.pan - panVal) < 0.2f
                        PinActionChip(
                            label = "Pan $label",
                            color = if (active) p.accent else p.textPrimary,
                            border = if (active) p.accent else p.hairlineBorder
                        ) {
                            val list = cues.toMutableList()
                            list[selectedIdx] = sel.copy(pan = panVal)
                            onCuesChanged(list)
                            AudioAuditionPlayer.play(activity, sel.sfx, sel.pitch, panVal, sel.reverb)
                        }
                    }
                    listOf(0.85f, 1.0f, 1.2f).forEach { pitchVal ->
                        val active = abs(sel.pitch - pitchVal) < 0.06f
                        PinActionChip(
                            label = "${pitchVal}x",
                            color = if (active) p.readyGreen else p.textPrimary,
                            border = if (active) p.readyGreen else p.hairlineBorder
                        ) {
                            val list = cues.toMutableList()
                            list[selectedIdx] = sel.copy(pitch = pitchVal)
                            onCuesChanged(list)
                            AudioAuditionPlayer.play(activity, sel.sfx, pitchVal, sel.pan, sel.reverb)
                        }
                    }
                    listOf("none", "room", "hall", "underwater").forEach { revVal ->
                        val active = sel.reverb == revVal
                        PinActionChip(
                            label = revVal,
                            color = if (active) accentPurple else p.textPrimary,
                            border = if (active) accentPurple else p.hairlineBorder
                        ) {
                            val list = cues.toMutableList()
                            list[selectedIdx] = sel.copy(reverb = revVal)
                            onCuesChanged(list)
                            AudioAuditionPlayer.play(activity, sel.sfx, sel.pitch, sel.pan, revVal)
                        }
                    }
                }
            }
        }
    }

    showSfxPickerForIdx?.let { targetIdx ->
        SfxStudioManagerDialog(
            activity = activity,
            onDismiss = { showSfxPickerForIdx = null },
            onPickSfxId = { pickedId ->
                if (targetIdx in cues.indices) {
                    val list = cues.toMutableList()
                    list[targetIdx] = list[targetIdx].copy(sfx = pickedId)
                    onCuesChanged(list)
                    AudioAuditionPlayer.play(activity, pickedId, list[targetIdx].pitch, list[targetIdx].pan, list[targetIdx].reverb)
                }
                showSfxPickerForIdx = null
            }
        )
    }
}

@Composable
private fun PinActionChip(label: String, color: Color, border: Color, onClick: () -> Unit) {
    Box(
        modifier = Modifier
            .clip(RoundedCornerShape(7.dp))
            .border(1.dp, border, RoundedCornerShape(7.dp))
            .clickable(onClick = onClick)
            .padding(horizontal = 8.dp, vertical = 4.dp),
        contentAlignment = Alignment.Center
    ) {
        Text(label, color = color, fontSize = 9.5.sp, fontWeight = FontWeight.SemiBold, maxLines = 1, softWrap = false)
    }
}
