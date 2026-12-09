package app.codetovideo.studio.ai

import android.content.Context
import app.codetovideo.studio.core.HealthSeverity
import app.codetovideo.studio.core.ProjectMetadataParser
import app.codetovideo.studio.core.ScriptHealthValidator
import app.codetovideo.studio.core.StudioProject
import app.codetovideo.studio.net.HttpStatusException
import app.codetovideo.studio.net.SecureAssetDownloader
import app.codetovideo.studio.security.ApiKeyProvider
import app.codetovideo.studio.security.ScriptSecurityScanner
import app.codetovideo.studio.security.SecureKeyVault
import kotlinx.coroutines.Dispatchers
import kotlinx.coroutines.withContext
import org.json.JSONArray
import org.json.JSONObject
import java.net.URLEncoder

enum class ByokProvider { GEMINI, OPENROUTER }

/**
 * Explicit structured pipeline stages for the v11.5 Auteur AI Director.
 */
enum class AiDirectorStage(val label: String) {
    BRIEF_AND_INTENT("Brief & Intent"),
    CAPABILITY_AND_PROMPT_BUDGET("Capability & Budget"),
    CODE_GENERATION("Code Generation"),
    SYNTAX_AND_SECURITY_CHECK("Syntax & Security"),
    CONTRACT_AND_PREFLIGHT_CHECK("Contract & Preflight"),
    DIAGNOSTIC_TARGETED_REPAIR("Targeted Repair"),
    FINAL_VALIDATION("Final Validation")
}

/**
 * BYOK-only AI Director configuration (v11.5 Q4).
 * Keys are stored exclusively in the Android Keystore-backed [SecureKeyVault].
 */
data class AiConfig(
    val provider: ByokProvider = ByokProvider.GEMINI,
    val geminiKey: String = "",
    val geminiModel: String = "gemini-2.5-flash",
    val openRouterKey: String = "",
    val openRouterModel: String = "google/gemini-2.5-flash"
)

object AiConfigStore {
    private const val PREFS = "ctv_ai_director_prefs_v1"

    fun load(context: Context): AiConfig {
        val vault = SecureKeyVault.getInstance(context)
        val p = context.getSharedPreferences(PREFS, Context.MODE_PRIVATE)
        val prov = runCatching { ByokProvider.valueOf(p.getString("provider", ByokProvider.GEMINI.name) ?: ByokProvider.GEMINI.name) }
            .getOrDefault(ByokProvider.GEMINI)
        return AiConfig(
            provider = prov,
            geminiKey = vault.getKey(ApiKeyProvider.GEMINI).orEmpty(),
            geminiModel = p.getString("geminiModel", "gemini-2.5-flash")?.ifBlank { "gemini-2.5-flash" } ?: "gemini-2.5-flash",
            openRouterKey = vault.getKey(ApiKeyProvider.OPENROUTER).orEmpty(),
            openRouterModel = p.getString("openRouterModel", "google/gemini-2.5-flash")?.ifBlank { "google/gemini-2.5-flash" } ?: "google/gemini-2.5-flash"
        )
    }

    fun save(context: Context, cfg: AiConfig) {
        val vault = SecureKeyVault.getInstance(context)
        if (cfg.geminiKey.isBlank()) {
            vault.deleteKey(ApiKeyProvider.GEMINI)
        } else {
            vault.saveKey(ApiKeyProvider.GEMINI, cfg.geminiKey.trim())
        }
        if (cfg.openRouterKey.isBlank()) {
            vault.deleteKey(ApiKeyProvider.OPENROUTER)
        } else {
            vault.saveKey(ApiKeyProvider.OPENROUTER, cfg.openRouterKey.trim())
        }

        context.getSharedPreferences(PREFS, Context.MODE_PRIVATE).edit()
            .remove("mode")
            .remove("proxyUrl")
            .putString("provider", cfg.provider.name)
            .remove("geminiKey")
            .putString("geminiModel", cfg.geminiModel.trim().ifBlank { "gemini-2.5-flash" })
            .remove("openRouterKey")
            .putString("openRouterModel", cfg.openRouterModel.trim().ifBlank { "google/gemini-2.5-flash" })
            .apply()
    }
}

object AiVideoDirector {

    suspend fun generateNew(
        context: Context,
        baseProject: StudioProject,
        storyPrompt: String,
        aspect: String,
        durationSeconds: Int,
        stylePreset: String,
        onStatus: (String) -> Unit
    ): StudioProject = withContext(Dispatchers.IO) {
        val clean = storyPrompt.trim()
        require(clean.isNotEmpty()) { "Tulis dulu cerita, ide, atau tempel naskah videomu." }

        val cfg = AiConfigStore.load(context)
        val manifest = CapabilityManifestLoader.fromAssets(context)
        val track = inferPromptTrack(stylePreset, clean, null)

        val briefText = buildString {
            appendLine("BUAT VIDEO ANIMASI BARU BERDASARKAN PERMINTAAN PENGGUNA:")
            appendLine("- Rasio Aspek: $aspect")
            appendLine("- Durasi Target: $durationSeconds detik (30 FPS)")
            appendLine("- Gaya Visual: $stylePreset")
            appendLine("- Cerita / Naskah / Ide Pengguna:")
            appendLine(clean)
            appendLine()
            appendLine("WAJIB awali kode dengan blok /*<studio-meta> ... </studio-meta>*/ valid schemaVersion 115,")
            appendLine("set defaultDurationSeconds = $durationSeconds, sertakan daftar scenes jika durasi >= 15 detik, gunakan ui.safeRect(W, H), dan konfigurasi audio (bgmPreset / ambience + cues SFX yang sinkron dengan adegan).")
            appendLine("Kembalikan HANYA SATU blok kode siap render tanpa teks penjelasan tambahan.")
        }

        val composed = composeGenerationPrompt(manifest = manifest, track = track, briefText = briefText)
        composed.budgetReport.warning?.let { warn ->
            withContext(Dispatchers.Main) { onStatus(warn) }
        }

        withContext(Dispatchers.Main) { onStatus("${AiDirectorStage.CODE_GENERATION.label}: Merancang adegan & animasi video...") }
        val verifiedCode = generateAndTargetedHeal(
            cfg = cfg,
            manifest = manifest,
            track = track,
            initialComposed = composed,
            onStatus = onStatus
        )
        applyCodeToProject(baseProject, verifiedCode, aspect, durationSeconds)
    }

    suspend fun reviseExisting(
        context: Context,
        currentProject: StudioProject,
        revisionPrompt: String,
        onStatus: (String) -> Unit
    ): StudioProject = withContext(Dispatchers.IO) {
        val clean = revisionPrompt.trim()
        require(clean.isNotEmpty()) { "Tulis bagian mana yang ingin diubah atau diperbaiki." }

        val cfg = AiConfigStore.load(context)
        val manifest = CapabilityManifestLoader.fromAssets(context)
        val track = inferPromptTrack("", clean, currentProject.sourceBody)

        val briefText = buildString {
            appendLine("PERMINTAAN REVISI PENGGUNA:")
            appendLine(clean)
            appendLine()
            appendLine("Pertahankan elemen yang sudah bagus, terapkan revisi secara rapi & halus, tetap gunakan /*<studio-meta> ... </studio-meta>*/ valid schemaVersion 115 + audio cues.")
            appendLine("Kembalikan HANYA SATU blok kode lengkap siap render.")
        }

        val composed = composeGenerationPrompt(
            manifest = manifest,
            track = track,
            briefText = briefText,
            focusedCodeSlice = "```javascript\n${currentProject.sourceBody}\n```"
        )
        composed.budgetReport.warning?.let { warn ->
            withContext(Dispatchers.Main) { onStatus(warn) }
        }

        withContext(Dispatchers.Main) { onStatus("${AiDirectorStage.CODE_GENERATION.label}: Menerapkan revisi ke video...") }
        val verifiedCode = generateAndTargetedHeal(
            cfg = cfg,
            manifest = manifest,
            track = track,
            initialComposed = composed,
            onStatus = onStatus
        )
        applyCodeToProject(
            base = currentProject,
            code = verifiedCode,
            aspect = currentProject.renderSettings.aspect,
            durationSeconds = currentProject.renderSettings.durationSeconds
        )
    }

    /**
     * Targeted self-repair entry point for Code Editor diagnostics.
     * Extracts ONLY the failing code window + structured diagnostics + exact CapabilityManifest signatures.
     */
    suspend fun repairTargeted(
        context: Context,
        currentProject: StudioProject,
        diagnostic: StructuredDiagnostic,
        onStatus: (String) -> Unit
    ): StudioProject = withContext(Dispatchers.IO) {
        val cfg = AiConfigStore.load(context)
        val manifest = CapabilityManifestLoader.fromAssets(context)
        val track = inferPromptTrack("", diagnostic.message, currentProject.sourceBody)

        val repairComposed = composeTargetedRepairPrompt(
            manifest = manifest,
            track = track,
            sourceCode = currentProject.sourceBody,
            diagnostic = diagnostic
        )
        repairComposed.budgetReport.warning?.let { warn ->
            withContext(Dispatchers.Main) { onStatus(warn) }
        }

        withContext(Dispatchers.Main) { onStatus("${AiDirectorStage.DIAGNOSTIC_TARGETED_REPAIR.label}: Memperbaiki ${diagnostic.code}...") }
        val verifiedCode = generateAndTargetedHeal(
            cfg = cfg,
            manifest = manifest,
            track = track,
            initialComposed = repairComposed,
            onStatus = onStatus
        )
        applyCodeToProject(
            base = currentProject,
            code = verifiedCode,
            aspect = currentProject.renderSettings.aspect,
            durationSeconds = currentProject.renderSettings.durationSeconds
        )
    }

    fun inferPromptTrack(stylePreset: String, prompt: String, existingCode: String?): PromptTrack {
        val combined = "$stylePreset $prompt".lowercase()
        val code = existingCode.orEmpty()
        if (
            combined.contains("remotion") ||
            combined.contains("tsx") ||
            code.contains("from 'remotion'") ||
            code.contains("from \"remotion\"") ||
            code.contains("useCurrentFrame(")
        ) {
            return PromptTrack.REMOTION_TSX_OFFLINE
        }
        if (
            combined.contains("3d") ||
            combined.contains("hdri") ||
            combined.contains("pbr") ||
            combined.contains("toon") ||
            combined.contains("sundial") ||
            combined.contains("calder") ||
            combined.contains("kintsugi") ||
            code.contains("studio3D.createScene")
        ) {
            return PromptTrack.STUDIO_3D
        }
        if (combined.contains("2d") || combined.contains("herbarium") || combined.contains("risograph") || combined.contains("kinetic")) {
            return PromptTrack.CANVAS_2D
        }
        return PromptTrack.OMNI_FULL
    }

    /**
     * Composes a token-budgeted 8-tier prompt for generation or revision.
     * Exposed as `internal` for direct JVM unit testing of budget trimming & atomicity.
     */
    internal fun composeGenerationPrompt(
        manifest: CapabilityManifest,
        track: PromptTrack,
        briefText: String,
        focusedCodeSlice: String? = null,
        maxTokens: Int = PromptComposer.DEFAULT_MAX_TOKENS
    ): ComposedPromptResult {
        val sections = mutableListOf(
            MasterPromptV50.buildCoreInvariantsSection(manifest.contractVersion),
            PromptSection(
                tier = PromptTier.CAPABILITY_MANIFEST,
                id = "capability_manifest_${track.name.lowercase()}",
                title = "CAPABILITY MANIFEST (v${manifest.contractVersion})",
                content = manifest.renderCompactSignatureBlock(track)
            ),
            MasterPromptV50.buildEngineRulesSection(track),
            PromptSection(
                tier = PromptTier.USER_BRIEF,
                id = "user_brief",
                title = "USER BRIEF",
                content = briefText
            ),
            MasterPromptV50.buildStyleDkvSection(),
            MasterPromptV50.buildReferenceExamplesSection(track)
        )
        if (!focusedCodeSlice.isNullOrBlank()) {
            sections.add(
                PromptSection(
                    tier = PromptTier.FOCUSED_CODE_SLICE,
                    id = "active_project_code",
                    title = "ACTIVE PROJECT CODE",
                    content = focusedCodeSlice
                )
            )
        }
        return PromptComposer(maxTokens = maxTokens).compose(sections)
    }

    /**
     * Composes a targeted self-repair prompt that isolates only the failing window + exact
     * contract signatures for referenced `sc.*` namespaces + structured diagnostic details.
     */
    internal fun composeTargetedRepairPrompt(
        manifest: CapabilityManifest,
        track: PromptTrack,
        sourceCode: String,
        diagnostic: StructuredDiagnostic,
        maxTokens: Int = PromptComposer.DEFAULT_MAX_TOKENS
    ): ComposedPromptResult {
        val slice = TargetedRepairSliceExtractor.extract(sourceCode, diagnostic)
        val diagText = buildString {
            appendLine("- Error Code: ${diagnostic.code}")
            appendLine("- Message: ${diagnostic.message}")
            if (diagnostic.line != null) {
                val colPart = diagnostic.column?.let { ", Column $it" }.orEmpty()
                appendLine("- Location: Line ${diagnostic.line}$colPart (of ${slice.totalLines} lines)")
            }
            if (!diagnostic.failingExcerpt.isNullOrBlank()) {
                appendLine("- Failing Excerpt: ${diagnostic.failingExcerpt}")
            }
            if (!diagnostic.contractHint.isNullOrBlank()) {
                appendLine("- Contract Hint: ${diagnostic.contractHint}")
            }
            if (slice.referencedNamespaces.isNotEmpty()) {
                appendLine()
                appendLine(manifest.renderNamespaceSignatures(slice.referencedNamespaces))
            }
        }

        val sliceText = buildString {
            if (!slice.metadataHeader.isNullOrBlank()) {
                appendLine("METADATA HEADER:")
                appendLine("```javascript")
                appendLine(slice.metadataHeader)
                appendLine("```")
                appendLine()
            }
            val label = if (slice.isFullFile) {
                "FULL SCRIPT (${slice.totalLines} lines):"
            } else {
                "TARGETED FAILING WINDOW (Lines ${slice.startLine}..${slice.endLine} of ${slice.totalLines}):"
            }
            appendLine(label)
            appendLine("```javascript")
            appendLine(slice.numberedCodeSlice)
            appendLine("```")
        }

        val repairBrief = buildString {
            appendLine("PERBAIKI ERROR SPESIFIK DI BAWAH INI TANPA MERUSAK ANIMASI UTAMA:")
            appendLine("1. Perbaiki akar masalah pada lokasi yang dilaporkan oleh Structured Diagnostics.")
            appendLine("2. Pastikan blok /*<studio-meta> ... </studio-meta>*/ JSON valid (schemaVersion 115), 100% deterministik, dan hanya memanggil API yang terverifikasi di Capability Manifest.")
            appendLine("3. Kembalikan HANYA SATU blok kode lengkap siap render.")
        }

        val sections = listOf(
            MasterPromptV50.buildCoreInvariantsSection(manifest.contractVersion),
            PromptSection(
                tier = PromptTier.CAPABILITY_MANIFEST,
                id = "capability_manifest_repair",
                title = "CAPABILITY MANIFEST (v${manifest.contractVersion})",
                content = manifest.renderCompactSignatureBlock(track)
            ),
            MasterPromptV50.buildEngineRulesSection(track),
            PromptSection(
                tier = PromptTier.USER_BRIEF,
                id = "targeted_repair_brief",
                title = "TARGETED SELF-REPAIR DIRECTIVE",
                content = repairBrief
            ),
            PromptSection(
                tier = PromptTier.FOCUSED_CODE_SLICE,
                id = "focused_repair_slice",
                title = "FOCUSED CODE SLICE",
                content = sliceText
            ),
            PromptSection(
                tier = PromptTier.STRUCTURED_DIAGNOSTICS,
                id = "structured_diagnostics",
                title = "STRUCTURED DIAGNOSTICS",
                content = diagText
            )
        )
        return PromptComposer(maxTokens = maxTokens).compose(sections)
    }

    private suspend fun generateAndTargetedHeal(
        cfg: AiConfig,
        manifest: CapabilityManifest,
        track: PromptTrack,
        initialComposed: ComposedPromptResult,
        onStatus: (String) -> Unit
    ): String {
        var raw = callProvider(cfg, initialComposed.systemPrompt, initialComposed.userPrompt)
        var code = extractCodeBlock(raw)

        for (attempt in 1..2) {
            val diag = diagnoseCode(code, manifest, track) ?: return code
            withContext(Dispatchers.Main) {
                onStatus("${AiDirectorStage.DIAGNOSTIC_TARGETED_REPAIR.label} ($attempt/2): ${diag.code}...")
            }
            val repairPrompt = composeTargetedRepairPrompt(
                manifest = manifest,
                track = track,
                sourceCode = code,
                diagnostic = diag
            )
            raw = callProvider(cfg, repairPrompt.systemPrompt, repairPrompt.userPrompt)
            code = extractCodeBlock(raw)
        }

        val finalDiag = diagnoseCode(code, manifest, track)
        if (finalDiag != null) {
            throw IllegalStateException("Kode masih bermasalah setelah Targeted Repair [${finalDiag.code}]: ${finalDiag.message}")
        }
        return code
    }

    internal fun extractCodeBlock(raw: String): String {
        val trimmed = raw.trim()
        val match = Regex("```(?:javascript|js|tsx|jsx|ts)?\\s*([\\s\\S]*?)```", RegexOption.IGNORE_CASE).find(trimmed)
        return (match?.groupValues?.getOrNull(1) ?: trimmed).trim()
    }

    /**
     * Multi-stage deterministic code diagnostic (Syntax, Security, Contract Capability, Metadata, Health).
     */
    internal fun diagnoseCode(
        code: String,
        manifest: CapabilityManifest = CapabilityManifestLoader.defaultFallback(),
        track: PromptTrack = PromptTrack.OMNI_FULL
    ): StructuredDiagnostic? {
        if (code.length < 60) {
            return StructuredDiagnostic(
                code = "E_EMPTY_SOURCE",
                message = "Output kode kosong atau terlalu pendek.",
                line = 1
            )
        }
        if (code.length > ProjectMetadataParser.MAX_SOURCE_CHARS) {
            return StructuredDiagnostic(
                code = "E_SOURCE_TOO_LARGE",
                message = "Kode melebihi batas 512 KiB.",
                line = 1
            )
        }
        if (!code.contains("<studio-meta>") || !code.contains("</studio-meta>")) {
            return StructuredDiagnostic(
                code = "E_META_MISSING",
                message = "Blok metadata wajib menggunakan tag /*<studio-meta> ... </studio-meta>*/.",
                line = 1,
                contractHint = "Awali file dengan /*<studio-meta>{\"schemaVersion\":115,\"title\":\"...\",\"defaultDurationSeconds\":10}</studio-meta>*/."
            )
        }

        val lines = code.split("\n")
        val isRemotionTsx = track == PromptTrack.REMOTION_TSX_OFFLINE ||
            code.contains("from 'remotion'") ||
            code.contains("from \"remotion\"")

        val banned = buildList {
            add(Triple(Regex("""\bMath\.random\s*\("""), "W_NONDETERMINISTIC_CLOCK", "Menggunakan Math.random() yang dilarang (gunakan rand() atau rm.noise2D)."))
            add(Triple(Regex("""\b(setTimeout|setInterval|requestAnimationFrame)\s*\("""), "W_NONDETERMINISTIC_CLOCK", "Menggunakan timer non-deterministik."))
            add(Triple(Regex("""\b(fetch|XMLHttpRequest)\s*\("""), "E_NETWORK_FORBIDDEN", "Mengakses jaringan langsung di dalam kode render."))
            if (!isRemotionTsx) {
                add(Triple(Regex("""\b(window|document)\s*\."""), "E_DOM_FORBIDDEN", "Mengakses DOM (window/document) yang dilarang di studio-v6."))
                add(Triple(Regex("""\bimport\s+.*\bfrom\b|\bexport\s+default\b"""), "E_MODULE_SYNTAX_STUDIO_V6", "Mengandung import/export module di dalam skrip studio-v6."))
            }
        }
        for ((re, errCode, msg) in banned) {
            val hitIdx = lines.indexOfFirst { re.containsMatchIn(it) }
            if (hitIdx >= 0) {
                return StructuredDiagnostic(
                    code = errCode,
                    message = msg,
                    line = hitIdx + 1,
                    failingExcerpt = lines[hitIdx].trim().take(160)
                )
            }
        }

        val sec = ScriptSecurityScanner.scan(code)
        if (sec.isBlocked) {
            val firstFinding = sec.findings.firstOrNull()
            return StructuredDiagnostic(
                code = "E_SECURITY_BLOCKED",
                message = "Keamanan: ${firstFinding?.explanationIndonesian ?: "Diblokir oleh Zero-Trust Security Scanner."}",
                line = 1,
                failingExcerpt = firstFinding?.matchedSnippet?.take(160)
            )
        }

        val capabilityIssues = manifest.validateScriptCapabilities(code)
        val firstCap = capabilityIssues.firstOrNull()
        if (firstCap != null) {
            return StructuredDiagnostic(
                code = firstCap.code,
                message = firstCap.message,
                line = firstCap.line,
                failingExcerpt = lines.getOrNull(firstCap.line - 1)?.trim()?.take(160),
                contractHint = firstCap.suggestion
            )
        }

        val health = ScriptHealthValidator.validate(code)
        if (health.status == HealthSeverity.ERROR) {
            val firstIssue = health.issues.firstOrNull { it.severity == HealthSeverity.ERROR }
            if (firstIssue != null) {
                return StructuredDiagnostic(
                    code = "E_ENGINE_HEALTH",
                    message = "Validasi engine: ${firstIssue.title} — ${firstIssue.detail}",
                    line = 1
                )
            }
        }

        return runCatching {
            ProjectMetadataParser.parse(code)
            null
        }.getOrElse { err ->
            StructuredDiagnostic(
                code = "E_META_INVALID_JSON",
                message = "Metadata /*<studio-meta>*/ tidak valid: ${err.message ?: err::class.java.simpleName}",
                line = 1,
                contractHint = "Periksa tanda koma, kutip ganda JSON, dan schemaVersion: 115."
            )
        }
    }

    private fun applyCodeToProject(
        base: StudioProject,
        code: String,
        aspect: String,
        durationSeconds: Int
    ): StudioProject {
        val meta = runCatching { ProjectMetadataParser.parse(code) }.getOrNull()
        val propsMap = linkedMapOf<String, String>()
        meta?.props?.forEach { prop -> propsMap[prop.key] = prop.defaultValue }
        val finalDuration = (meta?.defaultDurationSeconds ?: durationSeconds).coerceIn(1, ProjectMetadataParser.MAX_DURATION_SECONDS)
        val safeAspect = if (aspect in setOf("9:16", "16:9", "1:1", "4:5")) aspect else base.renderSettings.aspect
        val grade = meta?.colorGrade?.takeIf { it in StudioProject.COLOR_GRADE_PRESETS } ?: base.renderSettings.colorGradePreset

        return base.copy(
            name = (meta?.title?.ifBlank { base.name } ?: base.name).take(80),
            sourceBody = code,
            seed = meta?.seed ?: base.seed,
            propsValues = propsMap,
            renderSettings = base.renderSettings.copy(
                aspect = safeAspect,
                durationSeconds = finalDuration,
                includeAudio = true,
                colorGradePreset = grade
            ),
            updatedAtEpochMs = System.currentTimeMillis()
        )
    }

    private fun callProvider(cfg: AiConfig, systemPrompt: String, userPrompt: String): String {
        val downloader = SecureAssetDownloader.getInstance()
        return when (cfg.provider) {
            ByokProvider.GEMINI -> {
                val keyChars = cfg.geminiKey.trim().toCharArray()
                if (keyChars.isEmpty()) {
                    throw IllegalStateException("API Key Gemini belum diisi. Buka Pengaturan AI di kanan atas, lalu tempel API Key Google AI Studio (BYOK).")
                }
                val modelEnc = URLEncoder.encode(cfg.geminiModel.trim().ifBlank { "gemini-2.5-flash" }, "UTF-8")
                // Invariant I5: Send Gemini API key via x-goog-api-key header, NEVER in URL query string
                val url = "https://generativelanguage.googleapis.com/v1beta/models/$modelEnc:generateContent"

                val payload = JSONObject().apply {
                    put("systemInstruction", JSONObject().put("parts", JSONArray().put(JSONObject().put("text", systemPrompt))))
                    put("contents", JSONArray().put(JSONObject().apply {
                        put("role", "user")
                        put("parts", JSONArray().put(JSONObject().put("text", userPrompt)))
                    }))
                    put("generationConfig", JSONObject().put("temperature", 0.52))
                }
                val body = try {
                    val headers = linkedMapOf("x-goog-api-key" to String(keyChars))
                    try {
                        executeAiPost(downloader, url, payload.toString(), headers)
                    } finally {
                        headers.clear()
                    }
                } finally {
                    java.util.Arrays.fill(keyChars, '\u0000')
                }
                val json = JSONObject(body)
                val parts = json.optJSONArray("candidates")
                    ?.optJSONObject(0)
                    ?.optJSONObject("content")
                    ?.optJSONArray("parts")
                val sb = StringBuilder()
                if (parts != null) {
                    for (i in 0 until parts.length()) {
                        sb.append(parts.optJSONObject(i)?.optString("text").orEmpty())
                    }
                }
                sb.toString().ifBlank { throw IllegalStateException("Gemini mengembalikan respons kosong.") }
            }
            ByokProvider.OPENROUTER -> {
                val keyChars = cfg.openRouterKey.trim().toCharArray()
                if (keyChars.isEmpty()) {
                    throw IllegalStateException("API Key OpenRouter belum diisi. Buka Pengaturan AI terlebih dahulu.")
                }
                val payload = JSONObject().apply {
                    put("model", cfg.openRouterModel.trim().ifBlank { "google/gemini-2.5-flash" })
                    put("temperature", 0.52)
                    put("messages", JSONArray().apply {
                        put(JSONObject().put("role", "system").put("content", systemPrompt))
                        put(JSONObject().put("role", "user").put("content", userPrompt))
                    })
                }
                val body = try {
                    val headers = linkedMapOf(
                        "Authorization" to ("Bearer " + String(keyChars)),
                        "HTTP-Referer" to "https://codetovideostudio.app",
                        "X-Title" to "Code-to-Video Studio"
                    )
                    try {
                        executeAiPost(
                            downloader = downloader,
                            url = "https://openrouter.ai/api/v1/chat/completions",
                            jsonBody = payload.toString(),
                            headers = headers
                        )
                    } finally {
                        headers.clear()
                    }
                } finally {
                    java.util.Arrays.fill(keyChars, '\u0000')
                }
                val json = JSONObject(body)
                json.optJSONArray("choices")
                    ?.optJSONObject(0)
                    ?.optJSONObject("message")
                    ?.optString("content")
                    .orEmpty()
                    .ifBlank { throw IllegalStateException("OpenRouter mengembalikan respons kosong.") }
            }
        }
    }

    private fun executeAiPost(
        downloader: SecureAssetDownloader,
        url: String,
        jsonBody: String,
        headers: Map<String, String>
    ): String {
        return try {
            downloader.postJson(url = url, jsonBody = jsonBody, headers = headers)
        } catch (e: HttpStatusException) {
            throw IllegalStateException(
                SecureKeyVault.redactSecrets(e.message),
                e
            )
        }
    }
}
