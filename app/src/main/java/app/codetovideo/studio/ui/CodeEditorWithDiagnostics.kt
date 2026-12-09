package app.codetovideo.studio.ui

import androidx.compose.foundation.background
import androidx.compose.foundation.border
import androidx.compose.foundation.clickable
import androidx.compose.foundation.horizontalScroll
import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Box
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.Row
import androidx.compose.foundation.layout.fillMaxHeight
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.height
import androidx.compose.foundation.layout.heightIn
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.layout.width
import androidx.compose.foundation.rememberScrollState
import androidx.compose.foundation.shape.RoundedCornerShape
import androidx.compose.foundation.text.BasicTextField
import androidx.compose.foundation.verticalScroll
import androidx.compose.material3.Text
import androidx.compose.runtime.Composable
import androidx.compose.runtime.LaunchedEffect
import androidx.compose.runtime.getValue
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.remember
import androidx.compose.runtime.rememberCoroutineScope
import androidx.compose.runtime.setValue
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.draw.clip
import androidx.compose.ui.graphics.Color
import androidx.compose.ui.graphics.SolidColor
import androidx.compose.ui.platform.testTag
import androidx.compose.ui.text.TextRange
import androidx.compose.ui.text.TextStyle
import androidx.compose.ui.text.font.FontWeight
import androidx.compose.ui.text.input.TextFieldValue
import androidx.compose.ui.text.style.TextOverflow
import androidx.compose.ui.unit.dp
import androidx.compose.ui.unit.sp
import app.codetovideo.studio.core.HealthSeverity
import app.codetovideo.studio.core.ProjectMetadataParser
import app.codetovideo.studio.core.ScriptHealthReport
import app.codetovideo.studio.render.RuntimeErrorInfo
import app.codetovideo.studio.ui.theme.LocalStudioPalette
import app.codetovideo.studio.ui.theme.StudioMonoFamily
import app.codetovideo.studio.ui.theme.StudioSansFamily
import kotlinx.coroutines.launch

enum class EditorDiagnosticSeverity {
    ERROR,
    WARNING
}

data class EditorDiagnosticItem(
    val line: Int,
    val column: Int? = null,
    val severity: EditorDiagnosticSeverity,
    val code: String,
    val message: String
)

/**
 * Pure, JVM-testable helper for mapping runtime errors, metadata failures, and health warnings
 * into line-indexed diagnostics and exact character offsets for jump-to-line navigation.
 */
object EditorDiagnosticLocator {
    private val LINE_HINT_REGEX = Regex("""(?i)\b(?:line|baris)\s*[:#]?\s*(\d+)""")

    fun collectDiagnostics(
        source: String,
        runtimeError: RuntimeErrorInfo?,
        healthReport: ScriptHealthReport?,
        metadataFailureMessage: String?,
        blankFrameWarning: String?
    ): List<EditorDiagnosticItem> {
        val totalLines = source.lines().size.coerceAtLeast(1)
        val items = mutableListOf<EditorDiagnosticItem>()

        if (runtimeError != null) {
            val inferredLine = runtimeError.lineNumber
                ?: extractLineFromText(runtimeError.rawMessage)
                ?: 1
            items += EditorDiagnosticItem(
                line = inferredLine.coerceIn(1, totalLines),
                column = runtimeError.columnNumber,
                severity = EditorDiagnosticSeverity.ERROR,
                code = "RUNTIME",
                message = runtimeError.rawMessage.take(160)
            )
        }

        if (!metadataFailureMessage.isNullOrBlank()) {
            val inferred = extractLineFromText(metadataFailureMessage) ?: findMetaBlockLine(source)
            items += EditorDiagnosticItem(
                line = inferred.coerceIn(1, totalLines),
                severity = EditorDiagnosticSeverity.ERROR,
                code = "META",
                message = metadataFailureMessage.take(160)
            )
        }

        healthReport?.issues?.forEach { issue ->
            val inferred = extractLineFromText(issue.message) ?: 1
            items += EditorDiagnosticItem(
                line = inferred.coerceIn(1, totalLines),
                severity = if (issue.severity == HealthSeverity.ERROR) {
                    EditorDiagnosticSeverity.ERROR
                } else {
                    EditorDiagnosticSeverity.WARNING
                },
                code = if (issue.severity == HealthSeverity.ERROR) "SYNTAX" else "LINT",
                message = issue.message.take(160)
            )
        }

        if (!blankFrameWarning.isNullOrBlank()) {
            items += EditorDiagnosticItem(
                line = 1,
                severity = EditorDiagnosticSeverity.WARNING,
                code = "PREFLIGHT",
                message = blankFrameWarning.take(160)
            )
        }

        return items.distinctBy { Triple(it.line, it.severity, it.message) }
    }

    /**
     * Computes the exact 0-based character offset in [source] corresponding to 1-based [line]
     * and optional 1-based [column] for caret jump-to-line.
     */
    fun offsetForLineColumn(source: String, line: Int, column: Int? = null): Int {
        if (source.isEmpty() || line <= 1) {
            val colOffset = ((column ?: 1) - 1).coerceAtLeast(0)
            val firstLineEnd = source.indexOf('\n').let { if (it < 0) source.length else it }
            return colOffset.coerceAtMost(firstLineEnd)
        }
        var currentLine = 1
        var idx = 0
        while (idx < source.length && currentLine < line) {
            if (source[idx] == '\n') currentLine++
            idx++
        }
        val lineEnd = source.indexOf('\n', idx).let { if (it < 0) source.length else it }
        val colOffset = ((column ?: 1) - 1).coerceAtLeast(0)
        return (idx + colOffset).coerceAtMost(lineEnd)
    }

    fun formatDiagnosticClipboardText(item: EditorDiagnosticItem, source: String): String {
        val lines = source.lines()
        val lineContent = lines.getOrNull(item.line - 1)?.trim().orEmpty()
        val loc = if (item.column != null) "L${item.line}:C${item.column}" else "L${item.line}"
        return "[${item.severity.name}/${item.code}] $loc - ${item.message}\nCode: $lineContent"
    }

    private fun extractLineFromText(text: String): Int? {
        return LINE_HINT_REGEX.find(text)?.groupValues?.getOrNull(1)?.toIntOrNull()
    }

    private fun findMetaBlockLine(source: String): Int {
        val idx = source.indexOf("/*<studio-meta>")
        if (idx < 0) return 1
        return source.substring(0, idx).count { it == '\n' } + 1
    }
}

/**
 * Code Editor Well with synchronized line-number gutter, error/warning markers, line highlights,
 * tap-to-jump diagnostics strip, Copy Diagnostic, and Targeted AI Repair handoff (Phase 5.5).
 *
 * Uses controlled [TextFieldValue] so caret, selection, and vertical/horizontal scroll are
 * strictly preserved across recompositions and external diagnostics updates.
 */
@Composable
fun CodeEditorWithDiagnostics(
    sourceBody: String,
    diagnostics: List<EditorDiagnosticItem>,
    onSourceEdited: (String) -> Unit,
    onCopyDiagnostic: (EditorDiagnosticItem) -> Unit,
    onRequestAiRepair: (EditorDiagnosticItem) -> Unit,
    modifier: Modifier = Modifier
) {
    val p = LocalStudioPalette.current
    val scope = rememberCoroutineScope()
    val verticalScroll = rememberScrollState()
    val horizontalScroll = rememberScrollState()

    var fieldValue by remember { mutableStateOf(TextFieldValue(sourceBody)) }
    var highlightedLine by remember { mutableStateOf<Int?>(null) }

    // Synchronize external text updates (e.g., Undo/Redo/Template/AI apply) without clobbering active typing caret
    LaunchedEffect(sourceBody) {
        if (fieldValue.text != sourceBody) {
            val clampedStart = fieldValue.selection.start.coerceIn(0, sourceBody.length)
            val clampedEnd = fieldValue.selection.end.coerceIn(0, sourceBody.length)
            fieldValue = TextFieldValue(
                text = sourceBody,
                selection = TextRange(clampedStart, clampedEnd)
            )
        }
    }

    val lines = remember(fieldValue.text) { fieldValue.text.lines() }
    val diagnosticsByLine = remember(diagnostics) {
        diagnostics.groupBy { it.line }.mapValues { (_, list) ->
            if (list.any { it.severity == EditorDiagnosticSeverity.ERROR }) {
                EditorDiagnosticSeverity.ERROR
            } else {
                EditorDiagnosticSeverity.WARNING
            }
        }
    }

    fun jumpToDiagnostic(item: EditorDiagnosticItem) {
        highlightedLine = item.line
        val offset = EditorDiagnosticLocator.offsetForLineColumn(fieldValue.text, item.line, item.column)
        fieldValue = fieldValue.copy(selection = TextRange(offset))
        val approxLinePx = ((item.line - 1).coerceAtLeast(0)) * 44
        scope.launch {
            verticalScroll.animateScrollTo(approxLinePx.coerceIn(0, verticalScroll.maxValue))
        }
    }

    Column(
        modifier = modifier.fillMaxWidth(),
        verticalArrangement = Arrangement.spacedBy(8.dp)
    ) {
        // Diagnostics Jump Strip (only rendered when errors or warnings exist)
        if (diagnostics.isNotEmpty()) {
            val primaryDiag = diagnostics.firstOrNull { it.severity == EditorDiagnosticSeverity.ERROR } ?: diagnostics.first()
            Column(
                modifier = Modifier
                    .fillMaxWidth()
                    .clip(RoundedCornerShape(12.dp))
                    .background(
                        if (primaryDiag.severity == EditorDiagnosticSeverity.ERROR) p.errorRed.copy(alpha = 0.12f)
                        else p.warningAmber.copy(alpha = 0.12f)
                    )
                    .border(
                        1.dp,
                        if (primaryDiag.severity == EditorDiagnosticSeverity.ERROR) p.errorRed.copy(alpha = 0.50f)
                        else p.warningAmber.copy(alpha = 0.50f),
                        RoundedCornerShape(12.dp)
                    )
                    .padding(horizontal = 10.dp, vertical = 8.dp)
                    .testTag("editor_diagnostics_strip"),
                verticalArrangement = Arrangement.spacedBy(6.dp)
            ) {
                Row(
                    modifier = Modifier.fillMaxWidth().horizontalScroll(rememberScrollState()),
                    horizontalArrangement = Arrangement.spacedBy(6.dp),
                    verticalAlignment = Alignment.CenterVertically
                ) {
                    diagnostics.take(8).forEachIndexed { idx, item ->
                        val isErr = item.severity == EditorDiagnosticSeverity.ERROR
                        val tint = if (isErr) p.errorRed else p.warningAmber
                        Row(
                            modifier = Modifier
                                .heightIn(min = 34.dp)
                                .clip(RoundedCornerShape(8.dp))
                                .background(tint.copy(alpha = 0.18f))
                                .border(1.dp, tint.copy(alpha = 0.55f), RoundedCornerShape(8.dp))
                                .clickable { jumpToDiagnostic(item) }
                                .padding(horizontal = 8.dp, vertical = 5.dp)
                                .testTag("editor_diag_jump_$idx"),
                            verticalAlignment = Alignment.CenterVertically,
                            horizontalArrangement = Arrangement.spacedBy(5.dp)
                        ) {
                            Text(
                                text = "L${item.line}",
                                color = tint,
                                fontSize = 10.sp,
                                fontWeight = FontWeight.Bold,
                                fontFamily = StudioMonoFamily
                            )
                            Text(
                                text = item.message.take(44),
                                color = p.textPrimary,
                                fontSize = 10.sp,
                                fontFamily = StudioSansFamily,
                                maxLines = 1,
                                overflow = TextOverflow.Ellipsis
                            )
                        }
                    }
                }
                Row(
                    modifier = Modifier.fillMaxWidth(),
                    horizontalArrangement = Arrangement.spacedBy(8.dp),
                    verticalAlignment = Alignment.CenterVertically
                ) {
                    Box(
                        modifier = Modifier
                            .heightIn(min = 36.dp)
                            .clip(RoundedCornerShape(8.dp))
                            .background(p.surfaceTier2)
                            .border(1.dp, p.hairlineBorder, RoundedCornerShape(8.dp))
                            .clickable { onCopyDiagnostic(primaryDiag) }
                            .padding(horizontal = 10.dp, vertical = 6.dp)
                            .testTag("editor_copy_diagnostic_btn"),
                        contentAlignment = Alignment.Center
                    ) {
                        Text(
                            text = "Salin Diagnostik",
                            color = p.textPrimary,
                            fontSize = 10.5.sp,
                            fontWeight = FontWeight.SemiBold,
                            fontFamily = StudioSansFamily
                        )
                    }
                    Box(
                        modifier = Modifier
                            .heightIn(min = 36.dp)
                            .clip(RoundedCornerShape(8.dp))
                            .background(p.accent)
                            .clickable { onRequestAiRepair(primaryDiag) }
                            .padding(horizontal = 10.dp, vertical = 6.dp)
                            .testTag("editor_ai_repair_btn"),
                        contentAlignment = Alignment.Center
                    ) {
                        Text(
                            text = "Perbaiki Baris ${primaryDiag.line} (AI)",
                            color = p.onAccent,
                            fontSize = 10.5.sp,
                            fontWeight = FontWeight.Bold,
                            fontFamily = StudioSansFamily
                        )
                    }
                }
            }
        }

        // Code Editor Well with Synchronized Gutter + Line Highlight + Horizontal/Vertical Scroll
        val lineHeightDp = 17.dp
        Row(
            modifier = Modifier
                .fillMaxWidth()
                .heightIn(min = 360.dp, max = 460.dp)
                .clip(RoundedCornerShape(16.dp))
                .background(p.codeBg)
                .border(1.dp, p.hairlineBorder, RoundedCornerShape(16.dp))
                .verticalScroll(verticalScroll)
                .padding(vertical = 10.dp)
        ) {
            // Line Number Gutter with Error/Warning Markers
            Column(
                modifier = Modifier
                    .width(46.dp)
                    .padding(start = 6.dp, end = 6.dp)
                    .testTag("editor_line_gutter"),
                horizontalAlignment = Alignment.End
            ) {
                lines.indices.forEach { idx ->
                    val lineNum = idx + 1
                    val sev = diagnosticsByLine[lineNum]
                    val isJumped = highlightedLine == lineNum
                    val bgTint = when {
                        sev == EditorDiagnosticSeverity.ERROR -> p.errorRed.copy(alpha = 0.28f)
                        sev == EditorDiagnosticSeverity.WARNING -> p.warningAmber.copy(alpha = 0.24f)
                        isJumped -> p.accent.copy(alpha = 0.22f)
                        else -> Color.Transparent
                    }
                    val numColor = when (sev) {
                        EditorDiagnosticSeverity.ERROR -> p.errorRed
                        EditorDiagnosticSeverity.WARNING -> p.warningAmber
                        null -> if (isJumped) p.accent else p.textMuted
                    }
                    Box(
                        modifier = Modifier
                            .fillMaxWidth()
                            .height(lineHeightDp)
                            .clip(RoundedCornerShape(4.dp))
                            .background(bgTint)
                            .padding(end = 3.dp),
                        contentAlignment = Alignment.CenterEnd
                    ) {
                        Text(
                            text = "$lineNum",
                            color = numColor,
                            fontSize = 10.sp,
                            lineHeight = 16.5.sp,
                            fontWeight = if (sev != null || isJumped) FontWeight.Bold else FontWeight.Normal,
                            fontFamily = StudioMonoFamily,
                            maxLines = 1
                        )
                    }
                }
            }

            Box(
                modifier = Modifier
                    .width(1.dp)
                    .fillMaxHeight()
                    .background(p.hairlineBorder)
            )

            // Code Editing Surface with Line-Highlight Backdrop & Independent Horizontal Scroll
            Box(
                modifier = Modifier
                    .weight(1f)
                    .horizontalScroll(horizontalScroll)
                    .padding(horizontal = 10.dp)
            ) {
                // Background highlight bands aligned to diagnostic / jumped lines
                Column(modifier = Modifier.matchParentSize()) {
                    lines.indices.forEach { idx ->
                        val lineNum = idx + 1
                        val sev = diagnosticsByLine[lineNum]
                        val isJumped = highlightedLine == lineNum
                        val rowBg = when {
                            sev == EditorDiagnosticSeverity.ERROR -> p.errorRed.copy(alpha = 0.14f)
                            sev == EditorDiagnosticSeverity.WARNING -> p.warningAmber.copy(alpha = 0.12f)
                            isJumped -> p.accent.copy(alpha = 0.14f)
                            else -> Color.Transparent
                        }
                        Box(
                            modifier = Modifier
                                .fillMaxWidth()
                                .height(lineHeightDp)
                                .background(rowBg)
                        )
                    }
                }

                BasicTextField(
                    value = fieldValue,
                    onValueChange = { next ->
                        if (next.text.length <= ProjectMetadataParser.MAX_SOURCE_CHARS) {
                            val textChanged = next.text != fieldValue.text
                            fieldValue = next
                            if (textChanged) {
                                onSourceEdited(next.text)
                            }
                        }
                    },
                    modifier = Modifier
                        .width(920.dp)
                        .testTag("source_code_editor"),
                    textStyle = TextStyle(
                        color = p.codeInk,
                        fontFamily = StudioMonoFamily,
                        fontSize = 11.5.sp,
                        lineHeight = 17.sp
                    ),
                    cursorBrush = SolidColor(p.accent)
                )
            }
        }
    }
}
