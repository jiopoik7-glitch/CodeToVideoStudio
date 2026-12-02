package app.codetovideo.studio.security

/**
 * Pre-execution heuristic security scanner and network-call cleaner for untrusted user scripts
 * (Section 6.5 & Quality Gate 9 `ScriptSecurityScannerTest`, Threat T1 Mitigation).
 *
 * Architectural Note:
 * This scanner serves as an advisory & UX defense layer (surfacing findings and generating
 * user-approvable diffs before execution). The hard security boundary remains enforced by
 * WebView Zero-Trust Sandbox (`blockNetworkLoads = true`, `shouldInterceptRequest`, Calibrated Strict CSP)
 * and the single-egress `net/` package.
 */
enum class ScriptRiskStatus {
    SAFE,
    WARNING,
    BLOCKED
}

data class ScriptSecurityFinding(
    val ruleId: String,
    val severity: ScriptRiskStatus,
    val lineNumber: Int,
    val matchedSnippet: String,
    val titleIndonesian: String,
    val explanationIndonesian: String
)

data class ScriptCleanLineDiff(
    val lineNumber: Int,
    val beforeLine: String,
    val afterLine: String,
    val reasonIndonesian: String
)

data class ScriptCleanDiffResult(
    val originalCode: String,
    val cleanedCode: String,
    val lineDiffs: List<ScriptCleanLineDiff>
) {
    val hasChanges: Boolean
        get() = originalCode != cleanedCode && lineDiffs.isNotEmpty()
}

data class ScriptScanReport(
    val status: ScriptRiskStatus,
    val findings: List<ScriptSecurityFinding>,
    val cleanProposal: ScriptCleanDiffResult
) {
    val isBlocked: Boolean
        get() = status == ScriptRiskStatus.BLOCKED
}

object ScriptSecurityScanner {

    private data class DetectionRule(
        val id: String,
        val severity: ScriptRiskStatus,
        val regex: Regex,
        val titleIndonesian: String,
        val explanationIndonesian: String
    )

    // Pre-compiled heuristic detection rules covering direct egress, obfuscation, and infinite loops
    private val RULES = listOf(
        DetectionRule(
            id = "OBFUSCATED_EVAL_ATOB",
            severity = ScriptRiskStatus.BLOCKED,
            regex = Regex("""\b(?:eval|Function)\s*\(\s*(?:window\s*\.\s*|globalThis\s*\.\s*)?atob\s*\(""", RegexOption.IGNORE_CASE),
            titleIndonesian = "Eksekusi Base64 Terobfuskasi (eval/Function + atob)",
            explanationIndonesian = "Skrip mencoba mendekode dan mengeksekusi payload Base64 tersembunyi yang sering digunakan oleh malware."
        ),
        DetectionRule(
            id = "DYNAMIC_CODE_EVAL",
            severity = ScriptRiskStatus.BLOCKED,
            regex = Regex("""(?:\b(?:window|globalThis|self)\s*\[\s*['"]eval['"]\s*\]|\beval\s*\(|\bnew\s+Function\s*\()"""),
            titleIndonesian = "Evaluasi Kode Dinamis (eval / new Function)",
            explanationIndonesian = "Evaluasi string kode dinamis di dalam skrip pengguna diblokir untuk mencegah injeksi payload berbahaya."
        ),
        DetectionRule(
            id = "STRING_CONCAT_OBFUSCATION",
            severity = ScriptRiskStatus.BLOCKED,
            regex = Regex(
                """(?:['"]fe['"]\s*\+\s*['"]tch['"]|['"]XMLHttp['"]\s*\+\s*['"]Request['"]|['"]Web['"]\s*\+\s*['"]Socket['"]|['"]ev['"]\s*\+\s*['"]al['"]|['"]at['"]\s*\+\s*['"]ob['"]|['"]send['"]\s*\+\s*['"]Beacon['"]|['"]co['"]\s*\+\s*['"]okie['"])""",
                RegexOption.IGNORE_CASE
            ),
            titleIndonesian = "Obfuskasi Pemecahan String API Jaringan/Eval",
            explanationIndonesian = "Skrip memecah nama fungsi sensitif (seperti 'fe'+'tch' atau 'Web'+'Socket') untuk melewati filter keamanan."
        ),
        DetectionRule(
            id = "BRACKET_NETWORK_ACCESS",
            severity = ScriptRiskStatus.BLOCKED,
            regex = Regex(
                """\b(?:window|globalThis|self|top|parent)\s*\[\s*(?:['"](?:fetch|XMLHttpRequest|WebSocket|EventSource|eval|open)['"]|[^\]]+\+[^\]]+)\s*\]"""
            ),
            titleIndonesian = "Akses Properti Global Tidak Langsung ke API Terlarang",
            explanationIndonesian = "Skrip mengakses API jaringan atau eval melalui bracket notation pada objek global."
        ),
        DetectionRule(
            id = "DIRECT_FETCH_CALL",
            severity = ScriptRiskStatus.BLOCKED,
            regex = Regex("""(?:\b(?:window|globalThis|self)\s*\.\s*)?\bfetch\s*\("""),
            titleIndonesian = "Panggilan Jaringan Langsung: fetch()",
            explanationIndonesian = "WebView berjalan di Zero-Trust Sandbox tanpa internet. Gunakan API deklaratif online.photo(), online.font(), online.icon(), atau studio3D.online.*."
        ),
        DetectionRule(
            id = "DIRECT_XHR_USAGE",
            severity = ScriptRiskStatus.BLOCKED,
            regex = Regex("""\b(?:new\s+XMLHttpRequest|XMLHttpRequest\s*\.)"""),
            titleIndonesian = "Panggilan Jaringan Langsung: XMLHttpRequest",
            explanationIndonesian = "XMLHttpRequest dari dalam skrip pengguna dilarang. Seluruh aset online wajib diunduh melalui Pre-Flight Kotlin."
        ),
        DetectionRule(
            id = "DIRECT_WEBSOCKET_USAGE",
            severity = ScriptRiskStatus.BLOCKED,
            regex = Regex("""(?:\bnew\s+WebSocket\s*\(|\bWebSocket\s*\(|['"]wss?://[^'"]+['"])"""),
            titleIndonesian = "Koneksi WebSocket Eksternal",
            explanationIndonesian = "Koneksi WebSocket (ws:// atau wss://) diblokir total untuk mencegah data exfiltration."
        ),
        DetectionRule(
            id = "DIRECT_EVENTSOURCE_BEACON",
            severity = ScriptRiskStatus.BLOCKED,
            regex = Regex("""(?:\bnew\s+EventSource\s*\(|\bnavigator\s*\.\s*sendBeacon\s*\(|\bsendBeacon\s*\()"""),
            titleIndonesian = "Koneksi EventSource / sendBeacon",
            explanationIndonesian = "Panggilan EventSource dan navigator.sendBeacon diblokir untuk mencegah pengiriman data keluar sandbox."
        ),
        DetectionRule(
            id = "DYNAMIC_WORKER_OR_IMPORT",
            severity = ScriptRiskStatus.BLOCKED,
            regex = Regex("""(?:\bnew\s+(?:Worker|SharedWorker)\s*\(|\bimportScripts\s*\(|\bnavigator\s*\.\s*serviceWorker\b|\bimport\s*\(\s*['"]https?://)"""),
            titleIndonesian = "Pembuatan Worker / Dynamic Import Eksternal",
            explanationIndonesian = "Skrip tidak diizinkan membuat Web Worker baru, memanggil importScripts, atau memuat modul dari URL eksternal."
        ),
        DetectionRule(
            id = "COOKIE_AND_STORAGE_ACCESS",
            severity = ScriptRiskStatus.BLOCKED,
            regex = Regex("""(?:\bdocument\s*\.\s*cookie\b|\bwindow\s*\.\s*localStorage\b|\blocalStorage\s*\.\s*(?:getItem|setItem)\b|\bindexedDB\s*\.\s*open\b)"""),
            titleIndonesian = "Akses Cookie / Penyimpanan Browser",
            explanationIndonesian = "Akses ke document.cookie, localStorage, atau indexedDB diblokir di dalam sandbox render."
        ),
        DetectionRule(
            id = "WINDOW_OPEN_OR_NAVIGATION",
            severity = ScriptRiskStatus.WARNING,
            regex = Regex("""(?:\bwindow\s*\.\s*open\s*\(|\blocation\s*\.\s*(?:href|replace|assign)\s*=)"""),
            titleIndonesian = "Upaya Membuka Popup / Navigasi Halaman",
            explanationIndonesian = "Popup window.open dan pengalihan lokasi halaman dinonaktifkan selama proses render video."
        ),
        DetectionRule(
            id = "INFINITE_LOOP_RISK",
            severity = ScriptRiskStatus.BLOCKED,
            regex = Regex("""\b(?:while\s*\(\s*(?:true|1|!0)\s*\)|for\s*\(\s*;\s*;\s*\))""")
            ,
            titleIndonesian = "Potensi Infinite Loop (while(true) / for(;;))",
            explanationIndonesian = "Loop tanpa kondisi berhenti dapat membekukan proses render frame."
        )
    )

    /**
     * Scans user source code and returns a full [ScriptScanReport] with status (`SAFE`, `WARNING`, `BLOCKED`),
     * detailed line-level findings, and a previewable clean diff proposal.
     */
    fun scan(sourceCode: String): ScriptScanReport {
        if (sourceCode.isBlank()) {
            val emptyClean = ScriptCleanDiffResult(sourceCode, sourceCode, emptyList())
            return ScriptScanReport(ScriptRiskStatus.SAFE, emptyList(), emptyClean)
        }

        val findings = mutableListOf<ScriptSecurityFinding>()
        val lines = sourceCode.lines()

        var inBlockComment = false
        for ((index, rawLine) in lines.withIndex()) {
            val lineNumber = index + 1
            val codeOnlyLine = stripCommentsFromLine(rawLine, inBlockComment).also {
                inBlockComment = it.second
            }.first

            if (codeOnlyLine.isBlank()) continue

            for (rule in RULES) {
                val match = rule.regex.find(codeOnlyLine) ?: continue
                // Guard against false positive on infinite loop if the same line or block has a break/return
                if (rule.id == "INFINITE_LOOP_RISK" && hasLoopExitNearby(lines, index)) {
                    continue
                }
                findings.add(
                    ScriptSecurityFinding(
                        ruleId = rule.id,
                        severity = rule.severity,
                        lineNumber = lineNumber,
                        matchedSnippet = match.value.take(80),
                        titleIndonesian = rule.titleIndonesian,
                        explanationIndonesian = rule.explanationIndonesian
                    )
                )
            }
        }

        // Also inspect multi-line string concatenation obfuscation across line breaks
        val normalizedNoComments = stripAllComments(sourceCode)
        val normalizedCompact = normalizedNoComments.replace(Regex("""\s+"""), "")
        if (findings.none { it.ruleId == "STRING_CONCAT_OBFUSCATION" }) {
            val multiLineObfuscation = Regex(
                """(?:['"]fe['"]\+['"]tch['"]|['"]XMLHttp['"]\+['"]Request['"]|['"]Web['"]\+['"]Socket['"]|['"]ev['"]\+['"]al['"])""",
                RegexOption.IGNORE_CASE
            ).find(normalizedCompact)
            if (multiLineObfuscation != null) {
                findings.add(
                    ScriptSecurityFinding(
                        ruleId = "STRING_CONCAT_OBFUSCATION",
                        severity = ScriptRiskStatus.BLOCKED,
                        lineNumber = 1,
                        matchedSnippet = multiLineObfuscation.value,
                        titleIndonesian = "Obfuskasi Pemecahan String Multi-Baris",
                        explanationIndonesian = "Skrip menggabungkan potongan string untuk menyembunyikan pemanggilan API jaringan atau eval."
                    )
                )
            }
        }

        val overallStatus = when {
            findings.any { it.severity == ScriptRiskStatus.BLOCKED } -> ScriptRiskStatus.BLOCKED
            findings.any { it.severity == ScriptRiskStatus.WARNING } -> ScriptRiskStatus.WARNING
            else -> ScriptRiskStatus.SAFE
        }

        val cleanProposal = buildCleanNetworkCallsProposal(sourceCode)
        return ScriptScanReport(
            status = overallStatus,
            findings = findings,
            cleanProposal = cleanProposal
        )
    }

    /**
     * Generates a safe, previewable diff that neutralizes direct network/popup/eval calls
     * so the user can inspect and approve the transformation ("Bersihkan Panggilan Jaringan")
     * with full undo support in the editor. Never mutates code silently.
     */
    fun buildCleanNetworkCallsProposal(sourceCode: String): ScriptCleanDiffResult {
        val lines = sourceCode.lines()
        val cleanedLines = mutableListOf<String>()
        val diffs = mutableListOf<ScriptCleanLineDiff>()

        var inBlockComment = false
        for ((idx, line) in lines.withIndex()) {
            val lineNumber = idx + 1
            val stripped = stripCommentsFromLine(line, inBlockComment)
            inBlockComment = stripped.second
            val activeCode = stripped.first

            if (activeCode.isBlank()) {
                cleanedLines.add(line)
                continue
            }

            var updated = line
            var reason: String? = null

            if (Regex("""\b(?:eval|Function)\s*\(\s*(?:window\s*\.\s*|globalThis\s*\.\s*)?atob\s*\(""").containsMatchIn(activeCode)) {
                updated = "// [DIBERSIHKAN v9.0: eval/atob diblokir] " + line.trim()
                reason = "Menonaktifkan eksekusi Base64 terobfuskasi (eval/atob)"
            } else if (Regex("""(?:\b(?:window|globalThis|self)\s*\.\s*)?\bfetch\s*\(""").containsMatchIn(activeCode)) {
                updated = line.replace(
                    Regex("""(?:\b(?:window|globalThis|self)\s*\.\s*)?\bfetch\s*\([^;)]*\)"""),
                    "Promise.resolve({ ok: false, status: 403, json: () => ({}), text: () => '' }) /* [DIBERSIHKAN v9.0: gunakan online.*] */"
                )
                if (updated == line) {
                    updated = "// [DIBERSIHKAN v9.0: fetch() tidak diizinkan, gunakan online.*] " + line.trim()
                }
                reason = "Mengganti fetch() langsung dengan stub lokal aman"
            } else if (Regex("""\bnew\s+WebSocket\s*\(""").containsMatchIn(activeCode)) {
                updated = line.replace(
                    Regex("""\bnew\s+WebSocket\s*\([^;)]*\)"""),
                    "({ send() {}, close() {}, readyState: 3 }) /* [DIBERSIHKAN v9.0: WebSocket diblokir] */"
                )
                if (updated == line) {
                    updated = "// [DIBERSIHKAN v9.0: WebSocket diblokir] " + line.trim()
                }
                reason = "Menonaktifkan koneksi WebSocket eksternal"
            } else if (Regex("""\bnew\s+XMLHttpRequest\s*\(\s*\)""").containsMatchIn(activeCode)) {
                updated = line.replace(
                    Regex("""\bnew\s+XMLHttpRequest\s*\(\s*\)"""),
                    "({ open() {}, send() {}, setRequestHeader() {}, status: 403 }) /* [DIBERSIHKAN v9.0: XHR diblokir] */"
                )
                reason = "Menonaktifkan objek XMLHttpRequest"
            } else if (Regex("""\bnavigator\s*\.\s*sendBeacon\s*\(""").containsMatchIn(activeCode)) {
                updated = line.replace(
                    Regex("""\bnavigator\s*\.\s*sendBeacon\s*\([^;)]*\)"""),
                    "false /* [DIBERSIHKAN v9.0: sendBeacon diblokir] */"
                )
                reason = "Menonaktifkan pengiriman navigator.sendBeacon"
            } else if (Regex("""\bwindow\s*\.\s*open\s*\(""").containsMatchIn(activeCode)) {
                updated = line.replace(
                    Regex("""\bwindow\s*\.\s*open\s*\([^;)]*\)"""),
                    "null /* [DIBERSIHKAN v9.0: window.open diblokir] */"
                )
                reason = "Menonaktifkan popup window.open"
            }

            cleanedLines.add(updated)
            if (updated != line && reason != null) {
                diffs.add(
                    ScriptCleanLineDiff(
                        lineNumber = lineNumber,
                        beforeLine = line,
                        afterLine = updated,
                        reasonIndonesian = reason
                    )
                )
            }
        }

        return ScriptCleanDiffResult(
            originalCode = sourceCode,
            cleanedCode = cleanedLines.joinToString("\n"),
            lineDiffs = diffs
        )
    }

    private fun hasLoopExitNearby(lines: List<String>, startIdx: Int): Boolean {
        val endIdx = (startIdx + 6).coerceAtMost(lines.lastIndex)
        for (i in startIdx..endIdx) {
            if (Regex("""\b(?:break|return|throw|yield)\b""").containsMatchIn(lines[i])) {
                return true
            }
        }
        return false
    }

    private fun stripCommentsFromLine(line: String, startedInBlockComment: Boolean): Pair<String, Boolean> {
        val sb = StringBuilder()
        var inBlock = startedInBlockComment
        var inSingleQuote = false
        var inDoubleQuote = false
        var inTemplate = false
        var i = 0
        while (i < line.length) {
            val c = line[i]
            val next = if (i + 1 < line.length) line[i + 1] else '\u0000'
            if (inBlock) {
                if (c == '*' && next == '/') {
                    inBlock = false
                    i += 2
                    continue
                }
                i++
                continue
            }
            if (!inSingleQuote && !inDoubleQuote && !inTemplate) {
                if (c == '/' && next == '/') {
                    break
                }
                if (c == '/' && next == '*') {
                    inBlock = true
                    i += 2
                    continue
                }
            }
            if (c == '\\' && (inSingleQuote || inDoubleQuote || inTemplate)) {
                sb.append(c)
                if (i + 1 < line.length) {
                    sb.append(line[i + 1])
                    i += 2
                    continue
                }
            }
            when {
                c == '\'' && !inDoubleQuote && !inTemplate -> inSingleQuote = !inSingleQuote
                c == '"' && !inSingleQuote && !inTemplate -> inDoubleQuote = !inDoubleQuote
                c == '`' && !inSingleQuote && !inDoubleQuote -> inTemplate = !inTemplate
            }
            sb.append(c)
            i++
        }
        return sb.toString() to inBlock
    }

    private fun stripAllComments(source: String): String {
        val out = StringBuilder()
        var inBlock = false
        for (line in source.lines()) {
            val (clean, nextInBlock) = stripCommentsFromLine(line, inBlock)
            inBlock = nextInBlock
            out.append(clean).append('\n')
        }
        return out.toString()
    }
}
