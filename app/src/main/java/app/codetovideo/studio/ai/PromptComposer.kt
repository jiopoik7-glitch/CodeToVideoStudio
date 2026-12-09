package app.codetovideo.studio.ai

/**
 * Strict 8-tier priority order for [PromptComposer].
 * Lower-priority tiers (8 -> 7) are trimmed cleanly as whole atomic units under token budget pressure.
 * Tiers 1..6 are NEVER truncated mid-JSON, mid-signature, or mid-contract.
 */
enum class PromptTier(
    val priority: Int,
    val label: String,
    val trimmable: Boolean,
    val goesToSystemPrompt: Boolean
) {
    CORE_INVARIANTS(1, "Core Invariants", trimmable = false, goesToSystemPrompt = true),
    CAPABILITY_MANIFEST(2, "Capability Manifest", trimmable = false, goesToSystemPrompt = true),
    ENGINE_RULES(3, "Engine Rules", trimmable = false, goesToSystemPrompt = true),
    USER_BRIEF(4, "User Brief", trimmable = false, goesToSystemPrompt = false),
    FOCUSED_CODE_SLICE(5, "Focused Scene / Code Slice", trimmable = false, goesToSystemPrompt = false),
    STRUCTURED_DIAGNOSTICS(6, "Structured Diagnostics", trimmable = false, goesToSystemPrompt = false),
    STYLE_DKV_GUIDELINES(7, "Style & DKV Guidelines", trimmable = true, goesToSystemPrompt = true),
    REFERENCE_EXAMPLES(8, "Reference Examples", trimmable = true, goesToSystemPrompt = true)
}

data class PromptSection(
    val tier: PromptTier,
    val id: String,
    val title: String,
    val content: String
) {
    fun rendered(): String = buildString {
        if (title.isNotBlank()) {
            appendLine("## $title")
        }
        append(content.trimEnd())
    }
}

data class PromptBudgetReport(
    val maxTokens: Int,
    val estimatedTokens: Int,
    val includedSectionIds: List<String>,
    val trimmedSectionIds: List<String>,
    val warning: String?
)

data class ComposedPromptResult(
    val systemPrompt: String,
    val userPrompt: String,
    val budgetReport: PromptBudgetReport
)

/**
 * Structured diagnostic input passed into Tier 6 for Targeted Self-Repair.
 */
data class StructuredDiagnostic(
    val code: String,
    val message: String,
    val line: Int? = null,
    val column: Int? = null,
    val failingExcerpt: String? = null,
    val contractHint: String? = null
)

/**
 * Focused slice extracted from a failing script so self-repair sends only the failing region
 * plus exact contract hints instead of blindly resending an entire multi-hundred-line file.
 */
data class TargetedRepairSlice(
    val startLine: Int,
    val endLine: Int,
    val totalLines: Int,
    val metadataHeader: String?,
    val numberedCodeSlice: String,
    val referencedNamespaces: Set<String>,
    val isFullFile: Boolean
)

/**
 * 8-Tier Token-Budgeted Prompt Composer (Phase 6 — replaces blind `.take(22_000)` slicing).
 *
 * Policy (Confirmed):
 * - When the brief + required contract signatures approach [maxTokens], drop lower-priority
 *   examples (Tier 8) and then optional style prose (Tier 7) as whole atomic blocks and emit
 *   an explicit [PromptBudgetReport.warning].
 * - Never truncates mid-JSON, mid-signature, or mid-contract.
 */
class PromptComposer(
    private val maxTokens: Int = DEFAULT_MAX_TOKENS
) {
    fun compose(sections: List<PromptSection>): ComposedPromptResult {
        val nonEmpty = sections
            .filter { it.content.isNotBlank() }
            .sortedBy { it.tier.priority }

        val active = nonEmpty.toMutableList()
        val trimmed = mutableListOf<PromptSection>()

        fun totalEstimatedTokens(list: List<PromptSection>): Int {
            return list.sumOf { estimateTokens(it.rendered()) + 6 }
        }

        // Trim lowest-priority trimmable sections first (Tier 8, then Tier 7) as whole atomic units.
        val trimOrder = listOf(PromptTier.REFERENCE_EXAMPLES, PromptTier.STYLE_DKV_GUIDELINES)
        for (tierToTrim in trimOrder) {
            if (totalEstimatedTokens(active) <= maxTokens) break
            val candidates = active.filter { it.tier == tierToTrim }.asReversed()
            for (candidate in candidates) {
                if (totalEstimatedTokens(active) <= maxTokens) break
                active.remove(candidate)
                trimmed.add(candidate)
            }
        }

        val finalTokens = totalEstimatedTokens(active)
        val systemSections = active.filter { it.tier.goesToSystemPrompt }.sortedBy { it.tier.priority }
        val userSections = active.filter { !it.tier.goesToSystemPrompt }.sortedBy { it.tier.priority }

        val systemPrompt = systemSections.joinToString("\n\n") { it.rendered() }.trim()
        val userPrompt = userSections.joinToString("\n\n") { it.rendered() }.trim()

        val warning = when {
            trimmed.isNotEmpty() && finalTokens > maxTokens -> {
                "Budget token penuh ($finalTokens/$maxTokens est. token): ${trimmed.size} contoh/referensi prioritas rendah dipangkas agar kontrak API & brief inti tetap utuh."
            }
            trimmed.isNotEmpty() -> {
                "Optimasi budget token ($finalTokens/$maxTokens est. token): ${trimmed.size} bagian contoh/gaya opsional dipangkas tanpa memotong kontrak API."
            }
            finalTokens > maxTokens -> {
                "Peringatan budget token ($finalTokens/$maxTokens est. token): seluruh bagian wajib dipertahankan utuh tanpa pemotongan JSON/kontrak."
            }
            else -> null
        }

        return ComposedPromptResult(
            systemPrompt = systemPrompt,
            userPrompt = userPrompt,
            budgetReport = PromptBudgetReport(
                maxTokens = maxTokens,
                estimatedTokens = finalTokens,
                includedSectionIds = active.map { it.id },
                trimmedSectionIds = trimmed.map { it.id },
                warning = warning
            )
        )
    }

    companion object {
        const val DEFAULT_MAX_TOKENS: Int = 7_500

        /** Conservative token approximation (~4 chars per token). */
        fun estimateTokens(text: String): Int {
            if (text.isEmpty()) return 0
            return ((text.length + 3) / 4).coerceAtLeast(1)
        }
    }
}

/**
 * Extracts a targeted failing window + metadata header + referenced `sc.*` namespaces
 * for structured self-repair without resending large unrelated code blocks.
 */
object TargetedRepairSliceExtractor {
    private val LINE_NUMBER_PATTERNS = listOf(
        Regex("""(?i)\b(?:line|baris)\s*[:#]?\s*(\d+)"""),
        Regex("""(?i):(\d+):\d+""")
    )
    private val SC_NAMESPACE_REGEX = Regex("""\bsc\.([a-zA-Z_][a-zA-Z0-9_]*)\.""")
    private val META_BLOCK_REGEX = Regex("""/\*\s*<studio-meta>[\s\S]*?</studio-meta>\s*\*/""", RegexOption.IGNORE_CASE)

    fun extract(
        sourceCode: String,
        diagnostic: StructuredDiagnostic,
        contextRadius: Int = 22
    ): TargetedRepairSlice {
        val lines = sourceCode.split("\n")
        val totalLines = lines.size
        val inferredLine = diagnostic.line ?: inferLineFromDiagnostic(sourceCode, diagnostic)
        val metaMatch = META_BLOCK_REGEX.find(sourceCode)
        val metaBlock = metaMatch?.value

        val referencedNamespaces = SC_NAMESPACE_REGEX.findAll(sourceCode)
            .map { it.groupValues[1] }
            .toMutableSet()
        SC_NAMESPACE_REGEX.findAll(diagnostic.message).forEach { referencedNamespaces.add(it.groupValues[1]) }

        // If the script is already compact (<= 65 lines), return the complete numbered script directly.
        if (totalLines <= 65) {
            return TargetedRepairSlice(
                startLine = 1,
                endLine = totalLines,
                totalLines = totalLines,
                metadataHeader = null,
                numberedCodeSlice = formatNumberedLines(lines, 1, totalLines),
                referencedNamespaces = referencedNamespaces,
                isFullFile = true
            )
        }

        val center = (inferredLine ?: 1).coerceIn(1, totalLines)
        val start = (center - contextRadius).coerceAtLeast(1)
        val end = (center + contextRadius).coerceAtMost(totalLines)

        // Include metadata block separately only if it lies outside the extracted slice window.
        val metaOutsideSlice = metaBlock != null && start > 30

        return TargetedRepairSlice(
            startLine = start,
            endLine = end,
            totalLines = totalLines,
            metadataHeader = if (metaOutsideSlice) metaBlock else null,
            numberedCodeSlice = formatNumberedLines(lines, start, end),
            referencedNamespaces = referencedNamespaces,
            isFullFile = false
        )
    }

    private fun inferLineFromDiagnostic(sourceCode: String, diagnostic: StructuredDiagnostic): Int? {
        for (re in LINE_NUMBER_PATTERNS) {
            val hit = re.find(diagnostic.message)?.groupValues?.getOrNull(1)?.toIntOrNull()
            if (hit != null && hit > 0) return hit
        }
        val excerpt = diagnostic.failingExcerpt?.trim().orEmpty()
        if (excerpt.length >= 4) {
            val lines = sourceCode.split("\n")
            val idx = lines.indexOfFirst { it.contains(excerpt) }
            if (idx >= 0) return idx + 1
        }
        // Check common banned tokens mentioned in message
        val lines = sourceCode.split("\n")
        val hints = listOf("Math.random", "window.", "document.", "setTimeout", "setInterval", "requestAnimationFrame", "fetch(", "XMLHttpRequest")
        for (token in hints) {
            if (diagnostic.message.contains(token, ignoreCase = true)) {
                val idx = lines.indexOfFirst { it.contains(token) }
                if (idx >= 0) return idx + 1
            }
        }
        return null
    }

    private fun formatNumberedLines(lines: List<String>, start1Based: Int, end1Based: Int): String {
        val sb = StringBuilder()
        for (lineNum in start1Based..end1Based) {
            val content = lines.getOrNull(lineNum - 1).orEmpty()
            sb.append(lineNum.toString().padStart(4, ' '))
            sb.append(" | ")
            sb.appendLine(content)
        }
        return sb.toString().trimEnd()
    }
}
