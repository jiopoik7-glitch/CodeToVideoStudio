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
import androidx.compose.foundation.shape.RoundedCornerShape
import androidx.compose.foundation.verticalScroll
import androidx.compose.material3.ExperimentalMaterial3Api
import androidx.compose.material3.ModalBottomSheet
import androidx.compose.material3.Switch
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
import app.codetovideo.studio.storage.QuarantineImportKind
import app.codetovideo.studio.storage.QuarantinedImportPreview
import app.codetovideo.studio.ui.theme.LocalStudioPalette
import app.codetovideo.studio.ui.theme.StudioMonoFamily
import app.codetovideo.studio.ui.theme.StudioSansFamily
import java.util.Locale

/**
 * Staged Import Quarantine Bottom Sheet Preview (Phase 5.2).
 * Displays validation checks, file metadata, SHA-256 checksum, security scanner findings,
 * and explicit Confirm / Cancel controls before mutating the active project or local media vault.
 */
@OptIn(ExperimentalMaterial3Api::class)
@Composable
fun ImportQuarantineBottomSheet(
    preview: QuarantinedImportPreview,
    onConfirm: (useSanitizedScript: Boolean) -> Unit,
    onCancel: () -> Unit
) {
    val p = LocalStudioPalette.current
    val sheetState = rememberModalBottomSheetState(skipPartiallyExpanded = true)
    val hasSecurityFindings = (preview.securityReport?.findings?.isNotEmpty() == true)
    var useSanitized by remember(preview.token) { mutableStateOf(true) }

    val kindLabel = when (preview.kind) {
        QuarantineImportKind.PROJECT_JSON -> "PROYEK JSON"
        QuarantineImportKind.SCRIPT_SOURCE -> "SKRIP JAVASCRIPT"
        QuarantineImportKind.MEDIA_IMAGE -> "MEDIA LOKAL"
    }
    val statusColor = when {
        !preview.isSafeToCommit -> p.errorRed
        preview.warnings.isNotEmpty() || hasSecurityFindings -> p.warningAmber
        else -> p.readyGreen
    }
    val sizeKb = String.format(Locale.US, "%.1f KB", preview.sizeBytes / 1024.0)

    ModalBottomSheet(
        onDismissRequest = onCancel,
        sheetState = sheetState,
        containerColor = p.surfaceTier1,
        modifier = Modifier.testTag("import_quarantine_sheet")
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
                verticalAlignment = Alignment.CenterVertically,
                horizontalArrangement = Arrangement.spacedBy(10.dp)
            ) {
                Box(
                    modifier = Modifier
                        .size(40.dp)
                        .clip(RoundedCornerShape(12.dp))
                        .background(statusColor.copy(alpha = 0.16f))
                        .border(1.dp, statusColor.copy(alpha = 0.55f), RoundedCornerShape(12.dp)),
                    contentAlignment = Alignment.Center
                ) {
                    StudioIcon(
                        icon = if (preview.isSafeToCommit) CraftIcon.SHIELD_OK else CraftIcon.WARNING,
                        tint = statusColor,
                        size = 18.dp
                    )
                }
                Column(Modifier.weight(1f), verticalArrangement = Arrangement.spacedBy(2.dp)) {
                    Text(
                        text = "Karantina Impor • $kindLabel",
                        color = p.textPrimary,
                        fontSize = 15.sp,
                        fontWeight = FontWeight.Bold,
                        fontFamily = StudioSansFamily
                    )
                    Text(
                        text = "File diverifikasi di ruang terisolasi sebelum mengubah proyek aktif.",
                        color = p.textSecondary,
                        fontSize = 11.sp,
                        fontFamily = StudioSansFamily
                    )
                }
            }

            // Metadata Card
            Column(
                modifier = Modifier
                    .fillMaxWidth()
                    .clip(RoundedCornerShape(14.dp))
                    .background(p.surfaceTier2)
                    .border(1.dp, p.hairlineBorder, RoundedCornerShape(14.dp))
                    .padding(12.dp),
                verticalArrangement = Arrangement.spacedBy(6.dp)
            ) {
                QuarantineMetaRow("Nama File", preview.displayName)
                QuarantineMetaRow("Target Judul/Alias", preview.proposedAliasOrTitle)
                QuarantineMetaRow("MIME & Ekstensi", "${preview.detectedMime} (.${preview.validatedExtension})")
                QuarantineMetaRow("Ukuran & SHA-256", "$sizeKb  |  #${preview.sha256Short}")
                QuarantineMetaRow("Ringkasan", preview.previewSummary)
            }

            // Blocking Errors (if rejected)
            if (preview.blockingErrors.isNotEmpty()) {
                Column(
                    modifier = Modifier
                        .fillMaxWidth()
                        .clip(RoundedCornerShape(14.dp))
                        .background(p.errorRed.copy(alpha = 0.12f))
                        .border(1.dp, p.errorRed.copy(alpha = 0.55f), RoundedCornerShape(14.dp))
                        .padding(12.dp),
                    verticalArrangement = Arrangement.spacedBy(4.dp)
                ) {
                    Text(
                        text = "IMPOR DITOLAK (GAGAL VALIDASI)",
                        color = p.errorRed,
                        fontSize = 10.5.sp,
                        fontWeight = FontWeight.Bold,
                        fontFamily = StudioMonoFamily
                    )
                    preview.blockingErrors.forEach { err ->
                        Text(
                            text = "- $err",
                            color = p.textPrimary,
                            fontSize = 11.5.sp,
                            fontFamily = StudioSansFamily
                        )
                    }
                }
            }

            // Warnings
            if (preview.warnings.isNotEmpty()) {
                Column(
                    modifier = Modifier
                        .fillMaxWidth()
                        .clip(RoundedCornerShape(14.dp))
                        .background(p.warningAmber.copy(alpha = 0.12f))
                        .border(1.dp, p.warningAmber.copy(alpha = 0.50f), RoundedCornerShape(14.dp))
                        .padding(12.dp),
                    verticalArrangement = Arrangement.spacedBy(4.dp)
                ) {
                    Text(
                        text = "PERINGATAN KEAMANAN & METADATA",
                        color = p.warningAmber,
                        fontSize = 10.5.sp,
                        fontWeight = FontWeight.Bold,
                        fontFamily = StudioMonoFamily
                    )
                    preview.warnings.forEach { warn ->
                        Text(
                            text = "- $warn",
                            color = p.textPrimary,
                            fontSize = 11.5.sp,
                            fontFamily = StudioSansFamily
                        )
                    }
                }
            }

            if (preview.isSafeToCommit && hasSecurityFindings) {
                Row(
                    modifier = Modifier
                        .fillMaxWidth()
                        .clip(RoundedCornerShape(12.dp))
                        .background(p.surfaceTier2)
                        .border(1.dp, p.hairlineBorder, RoundedCornerShape(12.dp))
                        .padding(horizontal = 12.dp, vertical = 8.dp),
                    verticalAlignment = Alignment.CenterVertically,
                    horizontalArrangement = Arrangement.SpaceBetween
                ) {
                    Column(Modifier.weight(1f)) {
                        Text(
                            text = "Terapkan Skrip Tersanitasi (Disarankan)",
                            color = p.textPrimary,
                            fontSize = 12.sp,
                            fontWeight = FontWeight.SemiBold,
                            fontFamily = StudioSansFamily
                        )
                        Text(
                            text = "Menghapus pola berbahaya secara otomatis sebelum diterapkan.",
                            color = p.textSecondary,
                            fontSize = 10.5.sp,
                            fontFamily = StudioSansFamily
                        )
                    }
                    Switch(
                        checked = useSanitized,
                        onCheckedChange = { useSanitized = it },
                        modifier = Modifier.testTag("quarantine_sanitize_switch")
                    )
                }
            }

            // Confirm & Cancel Buttons (>= 48.dp touch target)
            Row(
                modifier = Modifier.fillMaxWidth(),
                horizontalArrangement = Arrangement.spacedBy(10.dp)
            ) {
                Box(
                    modifier = Modifier
                        .weight(1f)
                        .heightIn(min = 48.dp)
                        .clip(RoundedCornerShape(14.dp))
                        .background(p.surfaceTier2)
                        .border(1.dp, p.hairlineBorder, RoundedCornerShape(14.dp))
                        .clickable(onClick = onCancel)
                        .padding(horizontal = 12.dp, vertical = 12.dp)
                        .testTag("quarantine_cancel_button"),
                    contentAlignment = Alignment.Center
                ) {
                    Text(
                        text = "Batal & Hapus",
                        color = p.textPrimary,
                        fontSize = 12.5.sp,
                        fontWeight = FontWeight.SemiBold,
                        fontFamily = StudioSansFamily
                    )
                }

                Box(
                    modifier = Modifier
                        .weight(1.25f)
                        .heightIn(min = 48.dp)
                        .clip(RoundedCornerShape(14.dp))
                        .background(if (preview.isSafeToCommit) p.accent else p.surfaceTier2)
                        .border(
                            1.dp,
                            if (preview.isSafeToCommit) p.accent else p.hairlineBorder,
                            RoundedCornerShape(14.dp)
                        )
                        .clickable(enabled = preview.isSafeToCommit) {
                            onConfirm(useSanitized)
                        }
                        .padding(horizontal = 12.dp, vertical = 12.dp)
                        .testTag("quarantine_confirm_button"),
                    contentAlignment = Alignment.Center
                ) {
                    Text(
                        text = if (preview.isSafeToCommit) "Konfirmasi Impor" else "Tidak Dapat Diimpor",
                        color = if (preview.isSafeToCommit) p.onAccent else p.textMuted,
                        fontSize = 12.5.sp,
                        fontWeight = FontWeight.Bold,
                        fontFamily = StudioSansFamily
                    )
                }
            }
            Spacer(Modifier.height(8.dp))
        }
    }
}

@Composable
private fun QuarantineMetaRow(label: String, value: String) {
    val p = LocalStudioPalette.current
    Row(
        modifier = Modifier.fillMaxWidth(),
        horizontalArrangement = Arrangement.SpaceBetween,
        verticalAlignment = Alignment.CenterVertically
    ) {
        Text(
            text = label,
            color = p.textMuted,
            fontSize = 11.sp,
            fontFamily = StudioSansFamily
        )
        Text(
            text = value,
            color = p.textPrimary,
            fontSize = 11.sp,
            fontWeight = FontWeight.SemiBold,
            fontFamily = StudioMonoFamily,
            maxLines = 1,
            overflow = TextOverflow.Ellipsis
        )
    }
}
