package app.codetovideo.studio.ui

import androidx.compose.foundation.background
import androidx.compose.foundation.border
import androidx.compose.foundation.clickable
import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Box
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.Row
import androidx.compose.foundation.layout.Spacer
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.height
import androidx.compose.foundation.layout.heightIn
import androidx.compose.foundation.layout.navigationBarsPadding
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.layout.size
import androidx.compose.foundation.rememberScrollState
import androidx.compose.foundation.shape.CircleShape
import androidx.compose.foundation.shape.RoundedCornerShape
import androidx.compose.foundation.verticalScroll
import androidx.compose.material3.ExperimentalMaterial3Api
import androidx.compose.material3.LinearProgressIndicator
import androidx.compose.material3.ModalBottomSheet
import androidx.compose.material3.Text
import androidx.compose.material3.rememberModalBottomSheetState
import androidx.compose.runtime.Composable
import androidx.compose.runtime.getValue
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.remember
import androidx.compose.runtime.setValue
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.draw.clip
import androidx.compose.ui.platform.testTag
import androidx.compose.ui.text.font.FontWeight
import androidx.compose.ui.text.style.TextOverflow
import androidx.compose.ui.unit.dp
import androidx.compose.ui.unit.sp
import app.codetovideo.studio.render.PreviewProfile
import app.codetovideo.studio.ui.theme.LocalStudioPalette
import app.codetovideo.studio.ui.theme.StudioMonoFamily
import app.codetovideo.studio.ui.theme.StudioSansFamily
import app.codetovideo.studio.ui.theme.liquidGlass
import java.util.Locale

/**
 * Compact Studio Telemetry HUD Pill + Expandable Detail Sheet (Phase 5.6).
 * Strictly distinguishes Measured hardware/runtime telemetry from Estimated projections.
 */
@Composable
fun StudioTelemetryHudPill(
    telemetry: StudioTelemetrySnapshot,
    modifier: Modifier = Modifier
) {
    val p = LocalStudioPalette.current
    var showDetailSheet by remember { mutableStateOf(false) }

    val profileTag = if (telemetry.activeProfile == PreviewProfile.FAST_PLAYBACK) "FAST" else "REF"
    val msText = if (telemetry.lastFrameRenderMs > 0.0) {
        String.format(Locale.US, "%.1fms", telemetry.lastFrameRenderMs)
    } else {
        "-- ms"
    }
    val hasWarnings = telemetry.activeWarnings.isNotEmpty() || telemetry.isSoftwareGpu
    val dotColor = when {
        telemetry.activeWarnings.any { it.contains("Error", true) || it.contains("Gagal", true) } -> p.errorRed
        hasWarnings -> p.warningAmber
        else -> p.readyGreen
    }

    Row(
        modifier = modifier
            .heightIn(min = 36.dp)
            .liquidGlass(cornerRadius = 50.dp, strong = true, accentTint = if (hasWarnings) dotColor else null)
            .clickable { showDetailSheet = true }
            .padding(horizontal = 10.dp, vertical = 6.dp)
            .testTag("telemetry_hud_pill"),
        verticalAlignment = Alignment.CenterVertically,
        horizontalArrangement = Arrangement.spacedBy(6.dp)
    ) {
        Box(
            modifier = Modifier
                .size(7.dp)
                .clip(CircleShape)
                .background(dotColor)
        )
        Text(
            text = "${telemetry.outputWidthPx}x${telemetry.outputHeightPx}",
            color = p.textPrimary,
            fontSize = 10.sp,
            fontWeight = FontWeight.Bold,
            fontFamily = StudioMonoFamily,
            maxLines = 1
        )
        Text(
            text = "$profileTag • $msText",
            color = p.textSecondary,
            fontSize = 10.sp,
            fontFamily = StudioMonoFamily,
            maxLines = 1
        )
        if (telemetry.droppedPreviewFrames > 0) {
            Text(
                text = "drop:${telemetry.droppedPreviewFrames}",
                color = p.warningAmber,
                fontSize = 9.5.sp,
                fontWeight = FontWeight.Bold,
                fontFamily = StudioMonoFamily,
                maxLines = 1
            )
        }
    }

    if (showDetailSheet) {
        StudioTelemetryDetailSheet(
            telemetry = telemetry,
            onDismiss = { showDetailSheet = false }
        )
    }
}

@OptIn(ExperimentalMaterial3Api::class)
@Composable
fun StudioTelemetryDetailSheet(
    telemetry: StudioTelemetrySnapshot,
    onDismiss: () -> Unit
) {
    val p = LocalStudioPalette.current
    val sheetState = rememberModalBottomSheetState(skipPartiallyExpanded = true)

    ModalBottomSheet(
        onDismissRequest = onDismiss,
        sheetState = sheetState,
        containerColor = p.surfaceTier1,
        modifier = Modifier.testTag("telemetry_detail_sheet")
    ) {
        Column(
            modifier = Modifier
                .fillMaxWidth()
                .navigationBarsPadding()
                .padding(horizontal = 16.dp, vertical = 8.dp)
                .verticalScroll(rememberScrollState()),
            verticalArrangement = Arrangement.spacedBy(12.dp)
        ) {
            Row(
                modifier = Modifier.fillMaxWidth(),
                horizontalArrangement = Arrangement.SpaceBetween,
                verticalAlignment = Alignment.CenterVertically
            ) {
                Column(Modifier.weight(1f)) {
                    Text(
                        text = "Studio Telemetry & Performa",
                        color = p.textPrimary,
                        fontSize = 15.5.sp,
                        fontWeight = FontWeight.Bold,
                        fontFamily = StudioSansFamily
                    )
                    Text(
                        text = "Metrik Terukur (Measured) dipisahkan tegas dari Estimasi (Estimated)",
                        color = p.textSecondary,
                        fontSize = 11.sp,
                        fontFamily = StudioSansFamily
                    )
                }
                Box(
                    modifier = Modifier
                        .size(48.dp)
                        .clip(RoundedCornerShape(12.dp))
                        .background(p.surfaceTier2)
                        .border(1.dp, p.hairlineBorder, RoundedCornerShape(12.dp))
                        .clickable(onClick = onDismiss)
                        .testTag("telemetry_sheet_close_btn"),
                    contentAlignment = Alignment.Center
                ) {
                    StudioIcon(CraftIcon.CLOSE, tint = p.textPrimary, size = 15.dp)
                }
            }

            // MEASURED SECTION
            Column(
                modifier = Modifier
                    .fillMaxWidth()
                    .clip(RoundedCornerShape(14.dp))
                    .background(p.surfaceTier2)
                    .border(1.dp, p.hairlineBorder, RoundedCornerShape(14.dp))
                    .padding(12.dp),
                verticalArrangement = Arrangement.spacedBy(7.dp)
            ) {
                TelemetrySectionHeader(
                    title = "METRIK TERUKUR",
                    badgeText = "MEASURED",
                    badgeColor = p.readyGreen
                )
                TelemetryMetricRow("Resolusi Output", "${telemetry.outputWidthPx} x ${telemetry.outputHeightPx} px")
                TelemetryMetricRow("Resolusi Surface Preview", "${telemetry.previewWidthPx} x ${telemetry.previewHeightPx} px")
                TelemetryMetricRow("Profil Preview Aktif", telemetry.activeProfile.name)
                TelemetryMetricRow(
                    "Frame Saat Ini / Total",
                    "${if (telemetry.isExporting) telemetry.exportCompletedFrames else telemetry.currentFrame + 1} / ${telemetry.totalFrames}"
                )
                LinearProgressIndicator(
                    progress = { telemetry.renderProgressFraction },
                    modifier = Modifier
                        .fillMaxWidth()
                        .height(6.dp)
                        .clip(CircleShape),
                    color = p.accent,
                    trackColor = p.surfaceTier1
                )
                TelemetryMetricRow(
                    "Waktu Render Frame (Terakhir / Rata-rata)",
                    String.format(Locale.US, "%.1f ms / %.1f ms", telemetry.lastFrameRenderMs, telemetry.avgFrameRenderMs)
                )
                TelemetryMetricRow(
                    "Throughput Terukur",
                    if (telemetry.measuredFps > 0.1) String.format(Locale.US, "%.1f FPS", telemetry.measuredFps) else "Belum terukur"
                )
                TelemetryMetricRow("Dropped Preview Frames", "${telemetry.droppedPreviewFrames} frame")
                TelemetryMetricRow("GPU / Rendering Tier", telemetry.gpuTierLabel)
            }

            // ESTIMATED SECTION
            Column(
                modifier = Modifier
                    .fillMaxWidth()
                    .clip(RoundedCornerShape(14.dp))
                    .background(p.surfaceTier2)
                    .border(1.dp, p.warningAmber.copy(alpha = 0.45f), RoundedCornerShape(14.dp))
                    .padding(12.dp),
                verticalArrangement = Arrangement.spacedBy(7.dp)
            ) {
                TelemetrySectionHeader(
                    title = "PROYEKSI WAKTU EKSPOR",
                    badgeText = "ESTIMATED",
                    badgeColor = p.warningAmber
                )
                TelemetryMetricRow(
                    "Estimasi Sisa Render",
                    telemetry.estimatedRemainingSec?.let { "~${it} detik" } ?: "Tidak sedang mengekspor"
                )
                TelemetryMetricRow(
                    "Estimasi Total Ekspor (berdasar rata-rata frame)",
                    telemetry.estimatedTotalExportSec?.let { "~${it} detik" } ?: "Menunggu sampel frame"
                )
            }

            // ACTIVE WARNINGS
            if (telemetry.activeWarnings.isNotEmpty()) {
                Column(
                    modifier = Modifier
                        .fillMaxWidth()
                        .clip(RoundedCornerShape(14.dp))
                        .background(p.warningAmber.copy(alpha = 0.12f))
                        .border(1.dp, p.warningAmber.copy(alpha = 0.55f), RoundedCornerShape(14.dp))
                        .padding(12.dp),
                    verticalArrangement = Arrangement.spacedBy(5.dp)
                ) {
                    Text(
                        text = "PERINGATAN AKTIF (${telemetry.activeWarnings.size})",
                        color = p.warningAmber,
                        fontSize = 10.5.sp,
                        fontWeight = FontWeight.Bold,
                        fontFamily = StudioMonoFamily
                    )
                    telemetry.activeWarnings.forEach { w ->
                        Text(
                            text = "- $w",
                            color = p.textPrimary,
                            fontSize = 11.sp,
                            fontFamily = StudioSansFamily
                        )
                    }
                }
            }

            Spacer(Modifier.height(10.dp))
        }
    }
}

@Composable
private fun TelemetrySectionHeader(
    title: String,
    badgeText: String,
    badgeColor: androidx.compose.ui.graphics.Color
) {
    val p = LocalStudioPalette.current
    Row(
        modifier = Modifier.fillMaxWidth(),
        horizontalArrangement = Arrangement.SpaceBetween,
        verticalAlignment = Alignment.CenterVertically
    ) {
        Text(
            text = title,
            color = p.textMuted,
            fontSize = 10.sp,
            fontWeight = FontWeight.Bold,
            fontFamily = StudioMonoFamily
        )
        Box(
            modifier = Modifier
                .clip(RoundedCornerShape(50))
                .background(badgeColor.copy(alpha = 0.16f))
                .padding(horizontal = 8.dp, vertical = 2.dp)
        ) {
            Text(
                text = badgeText,
                color = badgeColor,
                fontSize = 9.sp,
                fontWeight = FontWeight.Bold,
                fontFamily = StudioMonoFamily
            )
        }
    }
}

@Composable
private fun TelemetryMetricRow(label: String, value: String) {
    val p = LocalStudioPalette.current
    Row(
        modifier = Modifier.fillMaxWidth(),
        horizontalArrangement = Arrangement.SpaceBetween,
        verticalAlignment = Alignment.CenterVertically
    ) {
        Text(
            text = label,
            color = p.textSecondary,
            fontSize = 11.sp,
            fontFamily = StudioSansFamily,
            maxLines = 1,
            overflow = TextOverflow.Ellipsis,
            modifier = Modifier.weight(1f)
        )
        Text(
            text = value,
            color = p.textPrimary,
            fontSize = 11.sp,
            fontWeight = FontWeight.SemiBold,
            fontFamily = StudioMonoFamily,
            maxLines = 1
        )
    }
}
