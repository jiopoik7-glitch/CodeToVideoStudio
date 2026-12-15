package app.codetovideo.studio.ai

import android.content.Context
import android.graphics.Bitmap
import app.codetovideo.studio.core.HealthSeverity
import app.codetovideo.studio.core.ProjectMetadataParser
import app.codetovideo.studio.core.ScriptAutoSanitizer
import app.codetovideo.studio.core.ScriptHealthValidator
import app.codetovideo.studio.core.StudioProject
import app.codetovideo.studio.render.ContactSheetLinterWarningV12
import app.codetovideo.studio.render.RuntimeErrorInfo
import app.codetovideo.studio.security.ApiKeyProvider
import app.codetovideo.studio.security.ScriptSecurityScanner
import app.codetovideo.studio.security.SecureKeyVault
import com.google.firebase.ai.type.Schema
import kotlinx.coroutines.Dispatchers
import kotlinx.coroutines.flow.MutableStateFlow
import kotlinx.coroutines.flow.StateFlow
import kotlinx.coroutines.flow.asStateFlow
import kotlinx.coroutines.withContext
import org.json.JSONObject

enum class ByokProvider { GEMINI, OPENROUTER }

/**
 * Explicit structured pipeline stages for the Auteur AI Director.
 */
enum class AiDirectorStage(val label: String) {
    BRIEF_AND_INTENT("Memahami proyek"),
    CAPABILITY_AND_PROMPT_BUDGET("Menyiapkan kontrak API"),
    CODE_GENERATION("Menyusun visual & kode"),
    SYNTAX_AND_SECURITY_CHECK("Memeriksa keamanan skrip"),
    CONTRACT_AND_PREFLIGHT_CHECK("Memvalidasi kontrak runtime"),
    DIAGNOSTIC_TARGETED_REPAIR("Memperbaiki otomatis"),
    FINAL_VALIDATION("Validasi akhir")
}

/**
 * Result of an AI revision / auto-fix / visual-audit repair with concise Indonesian summary.
 */
data class AiRevisionResult(
    val project: StudioProject,
    val summaryId: String,
    val modelUsed: String,
    val sourceMode: AiSourceMode,
    val usedVisualContext: Boolean = false
)

/**
 * Single visual audit finding returned from 9-Frame Contact Sheet multimodal analysis.
 */
data class VisualAuditFinding(
    val severity: String, // "TINGGI" | "SEDANG" | "RINGAN"
    val category: String, // "Pencahayaan" | "Safe-Zone" | "Komposisi" | "Objek Melayang" | "Kontras Teks"
    val descriptionId: String
)

/**
 * Structured report from 9-Frame Contact Sheet AI Visual Audit.
 */
data class VisualAuditReport(
    val overallScore: Int,
    val summaryId: String,
    val findings: List<VisualAuditFinding>,
    val fixDirective: String,
    val modelUsed: String
)

/**
 * Dual-Engine AI Director configuration:
 * - Default: [AiSourceMode.FIREBASE_BUILTIN] (zero-config Firebase AI Logic + App Check).
 * - Optional Fallback: [AiSourceMode.BYOK] with keys stored exclusively in Android Keystore-backed [SecureKeyVault].
 */
data class AiConfig(
    val sourceMode: AiSourceMode = AiSourceMode.FIREBASE_BUILTIN,
    val modelTier: AiModelTier = AiModelTier.SMART,
    val includePreviewImageOnVisualRevise: Boolean = true,
    val provider: ByokProvider = ByokProvider.GEMINI,
    val geminiKey: String = "",
    val geminiModel: String = "gemini-2.5-flash",
    val openRouterKey: String = "",
    val openRouterModel: String = "google/gemini-2.5-flash"
) {
    fun isReady(context: Context): Boolean = when (sourceMode) {
        AiSourceMode.FIREBASE_BUILTIN -> isFirebaseAiAvailable(context)
        AiSourceMode.BYOK -> when (provider) {
            ByokProvider.GEMINI -> geminiKey.isNotBlank()
            ByokProvider.OPENROUTER -> openRouterKey.isNotBlank()
        }
    }

    fun shortStatusBadge(): String = when (sourceMode) {
        AiSourceMode.FIREBASE_BUILTIN -> "✦ Gemini Aktif"
        AiSourceMode.BYOK -> "✦ BYOK"
    }
}

object AiConfigStore {
    private const val PREFS = "ctv_ai_director_prefs_v1"

    private val _configVersion = MutableStateFlow(0)
    val configVersion: StateFlow<Int> = _configVersion.asStateFlow()

    fun load(context: Context): AiConfig {
        val vault = SecureKeyVault.getInstance(context)
        val p = context.getSharedPreferences(PREFS, Context.MODE_PRIVATE)
        val sourceMode = runCatching {
            AiSourceMode.valueOf(p.getString("sourceMode", AiSourceMode.FIREBASE_BUILTIN.name) ?: AiSourceMode.FIREBASE_BUILTIN.name)
        }.getOrDefault(AiSourceMode.FIREBASE_BUILTIN)
        val modelTier = runCatching {
            AiModelTier.valueOf(p.getString("modelTier", AiModelTier.SMART.name) ?: AiModelTier.SMART.name)
        }.getOrDefault(AiModelTier.SMART)
        val includeVisual = p.getBoolean("includePreviewImageOnVisualRevise", true)
        val prov = runCatching {
            ByokProvider.valueOf(p.getString("provider", ByokProvider.GEMINI.name) ?: ByokProvider.GEMINI.name)
        }.getOrDefault(ByokProvider.GEMINI)
        return AiConfig(
            sourceMode = sourceMode,
            modelTier = modelTier,
            includePreviewImageOnVisualRevise = includeVisual,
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
            .putString("sourceMode", cfg.sourceMode.name)
            .putString("modelTier", cfg.modelTier.name)
            .putBoolean("includePreviewImageOnVisualRevise", cfg.includePreviewImageOnVisualRevise)
            .putString("provider", cfg.provider.name)
            .remove("geminiKey")
            .putString("geminiModel", cfg.geminiModel.trim().ifBlank { "gemini-2.5-flash" })
            .remove("openRouterKey")
            .putString("openRouterModel", cfg.openRouterModel.trim().ifBlank { "google/gemini-2.5-flash" })
            .apply()

        _configVersion.value = _configVersion.value + 1
    }
}

object AiVideoDirector {

    private const val MAX_AUTO_REPAIR_ATTEMPTS = 2

    /**
     * Workflow 1: Mode Kreator — Generate complete ready-to-render video script from Indonesian idea,
     * automatically aware of Vault assets, VO wordTimestamps, BGM, and runtime API contracts.
     */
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

        withContext(Dispatchers.Main) { onStatus("Memahami proyek & aset lokal...") }
        val cfg = AiConfigStore.load(context)
        val manifest = CapabilityManifestLoader.fromAssets(context)
        val track = inferPromptTrack(stylePreset, clean, null)

        val targetProject = baseProject.copy(
            renderSettings = baseProject.renderSettings.copy(
                aspect = aspect,
                durationSeconds = durationSeconds
            )
        )
        val env = StudioContextAssembler.collectEnvironment(
            context = context,
            project = targetProject
        )

        val briefText = buildString {
            appendLine("BUAT VIDEO ANIMASI BARU BERDASARKAN PERMINTAAN PENGGUNA:")
            appendLine("- Rasio Aspek: $aspect")
            appendLine("- Durasi Target: $durationSeconds detik (30 FPS)")
            appendLine("- Gaya Visual: $stylePreset")
            appendLine("- Cerita / Naskah / Ide Pengguna:")
            appendLine(clean)
            appendLine()
            if (env.vaultAssets.isNotEmpty()) {
                appendLine("- Manfaatkan aset Local Asset Vault aktif di proyek ini jika relevan (pakai alias nyata dari LIVE STUDIO ENVIRONMENT).")
            }
            if (!env.wordTimestampsSummary.isNullOrBlank()) {
                appendLine("- Sinkronkan animasi/teks kunci dengan kata VO aktif menggunakan audio.atWord(...).")
            }
            appendLine("WAJIB awali kode dengan blok /*<studio-meta> ... </studio-meta>*/ valid schemaVersion 115 atau 120,")
            appendLine("set defaultDurationSeconds = $durationSeconds, sertakan daftar scenes jika durasi >= 15 detik, gunakan ui.safeRect(W, H), dan konfigurasi audio (bgmPreset / ambience + cues SFX yang sinkron dengan adegan).")
            appendLine("Kembalikan HANYA SATU blok kode siap render tanpa teks penjelasan tambahan.")
        }

        val composed = StudioContextAssembler.assemblePrompt(
            manifest = manifest,
            track = track,
            environment = env,
            userBrief = briefText
        )

        withContext(Dispatchers.Main) { onStatus("Menyusun visual & kode...") }
        val (verifiedCode, _) = generateAndTargetedHeal(
            context = context,
            cfg = cfg,
            manifest = manifest,
            track = track,
            initialComposed = composed,
            images = emptyList(),
            onStatus = onStatus
        )
        withContext(Dispatchers.Main) { onStatus("Memeriksa keamanan skrip...") }
        applyCodeToProject(baseProject, verifiedCode, aspect, durationSeconds)
    }

    /**
     * Legacy entry point retained for callers expecting [StudioProject] directly.
     */
    suspend fun reviseExisting(
        context: Context,
        currentProject: StudioProject,
        revisionPrompt: String,
        onStatus: (String) -> Unit
    ): StudioProject = reviseExistingWithSummary(
        context = context,
        currentProject = currentProject,
        revisionPrompt = revisionPrompt,
        previewBitmap = null,
        runtimeError = null,
        blankFrameWarning = null,
        onStatus = onStatus
    ).project

    /**
     * Workflow 2: Revisi Cerdas dengan AI (Surgical Edit + Optional Multimodal Visual Context).
     * Returns a concise Indonesian change summary + verified updated [StudioProject].
     */
    suspend fun reviseExistingWithSummary(
        context: Context,
        currentProject: StudioProject,
        revisionPrompt: String,
        previewBitmap: Bitmap? = null,
        runtimeError: RuntimeErrorInfo? = null,
        blankFrameWarning: String? = null,
        onStatus: (String) -> Unit
    ): AiRevisionResult = withContext(Dispatchers.IO) {
        val clean = revisionPrompt.trim()
        require(clean.isNotEmpty()) { "Tulis bagian mana yang ingin diubah atau diperbaiki." }

        withContext(Dispatchers.Main) { onStatus("Memahami proyek & konteks visual...") }
        val cfg = AiConfigStore.load(context)
        val manifest = CapabilityManifestLoader.fromAssets(context)
        val track = inferPromptTrack("", clean, currentProject.sourceBody)

        val images = listOfNotNull(previewBitmap)
        val env = StudioContextAssembler.collectEnvironment(
            context = context,
            project = currentProject,
            runtimeError = runtimeError,
            blankFrameWarning = blankFrameWarning,
            attachedImages = images
        )

        val briefText = buildString {
            appendLine("PERMINTAAN REVISI SURGICAL PENGGUNA:")
            appendLine(clean)
            appendLine()
            if (images.isNotEmpty()) {
                appendLine("GAMBAR PREVIEW / 9-FRAME TERLAMPIR: Periksa secara langsung posisi objek, skala, pencahayaan, safe-zone TikTok/Reels, dan keterbacaan teks sebelum mengubah kode.")
            }
            appendLine("ATURAN REVISI:")
            appendLine("1. Lakukan perubahan TERARAH (surgical) hanya pada bagian yang diminta; PERTAHANKAN struktur adegan, aset, dan animasi lain yang sudah bagus.")
            appendLine("2. Pastikan blok /*<studio-meta> ... </studio-meta>*/ tetap valid JSON + audio cues tetap utuh.")
            appendLine("3. Awali respons dengan 1 baris ringkasan singkat Bahasa Indonesia berformat:")
            appendLine("   RINGKASAN: <maksimal 12 kata penjelasan perubahan>")
            appendLine("4. Tepat setelah baris RINGKASAN, berikan SATU blok kode JavaScript lengkap siap render (```javascript ... ```).")
        }

        val composed = StudioContextAssembler.assemblePrompt(
            manifest = manifest,
            track = track,
            environment = env,
            userBrief = briefText,
            focusedCodeSlice = "```javascript\n${currentProject.sourceBody}\n```"
        )

        withContext(Dispatchers.Main) {
            onStatus(if (images.isNotEmpty()) "Menganalisis preview & menyusun revisi..." else "Menyusun visual & kode revisi...")
        }
        val (verifiedCode, routerResp, summaryFromRaw) = generateAndTargetedHealWithSummary(
            context = context,
            cfg = cfg,
            manifest = manifest,
            track = track,
            initialComposed = composed,
            images = images,
            onStatus = onStatus
        )
        withContext(Dispatchers.Main) { onStatus("Memeriksa keamanan skrip...") }
        val updated = applyCodeToProject(
            base = currentProject,
            code = verifiedCode,
            aspect = currentProject.renderSettings.aspect,
            durationSeconds = currentProject.renderSettings.durationSeconds
        )
        AiRevisionResult(
            project = updated,
            summaryId = summaryFromRaw.ifBlank { "Revisi visual & kode berhasil diterapkan." },
            modelUsed = routerResp.modelUsed,
            sourceMode = routerResp.sourceMode,
            usedVisualContext = images.isNotEmpty()
        )
    }

    /**
     * Workflow 3: 1-Tap Zero-Friction Auto-Fix Error.
     * Combines deterministic offline instant fixes with targeted AI repair (max 2 retries, never loops).
     */
    suspend fun autoFixRuntimeError(
        context: Context,
        currentProject: StudioProject,
        runtimeError: RuntimeErrorInfo?,
        blankFrameWarning: String?,
        previewBitmap: Bitmap? = null,
        onStatus: (String) -> Unit
    ): AiRevisionResult = withContext(Dispatchers.IO) {
        withContext(Dispatchers.Main) { onStatus("Memeriksa penyebab error...") }

        // Fast offline deterministic auto-fix first when no live JS runtime exception blocks it
        if (runtimeError == null) {
            val offlineFix = ScriptAutoSanitizer.instantOfflineAutoFix(currentProject.sourceBody)
            if (offlineFix.changed) {
                val updated = applyCodeToProject(
                    base = currentProject,
                    code = offlineFix.code,
                    aspect = currentProject.renderSettings.aspect,
                    durationSeconds = currentProject.renderSettings.durationSeconds
                )
                return@withContext AiRevisionResult(
                    project = updated,
                    summaryId = "Auto-Fix Offline: ${offlineFix.fixesApplied.joinToString(", ")}",
                    modelUsed = "offline-sanitizer",
                    sourceMode = AiSourceMode.FIREBASE_BUILTIN,
                    usedVisualContext = false
                )
            }
        }

        val cfg = AiConfigStore.load(context)
        val manifest = CapabilityManifestLoader.fromAssets(context)
        val health = ScriptHealthValidator.validate(currentProject.sourceBody, currentProject.renderSettings.runtimeMode)
        val firstHealthIssue = health.issues.firstOrNull { it.severity == HealthSeverity.ERROR } ?: health.issues.firstOrNull()

        val diagnostic = when {
            runtimeError != null -> StructuredDiagnostic(
                code = "E_RUNTIME_PREVIEW",
                message = runtimeError.rawMessage,
                line = runtimeError.lineNumber,
                column = runtimeError.columnNumber,
                failingExcerpt = runtimeError.lineNumber?.let { ln ->
                    currentProject.sourceBody.lines().getOrNull(ln - 1)?.trim()?.take(160)
                }
            )
            !blankFrameWarning.isNullOrBlank() -> StructuredDiagnostic(
                code = "W_BLANK_FRAME",
                message = blankFrameWarning,
                line = 1,
                contractHint = "Pastikan kanvas tergambar penuh, objek berada di depan kamera, dan pencahayaan/exposure tidak gelap total."
            )
            firstHealthIssue != null -> StructuredDiagnostic(
                code = "E_SCRIPT_LINT",
                message = "${firstHealthIssue.title}: ${firstHealthIssue.detail}",
                line = 1
            )
            else -> diagnoseCode(currentProject.sourceBody, manifest) ?: StructuredDiagnostic(
                code = "E_GENERAL_CHECK",
                message = "Periksa dan perbaiki potensi bug sintaks, API tak dikenal, atau error render.",
                line = 1
            )
        }

        val track = inferPromptTrack("", diagnostic.message, currentProject.sourceBody)
        val images = listOfNotNull(previewBitmap)
        val env = StudioContextAssembler.collectEnvironment(
            context = context,
            project = currentProject,
            runtimeError = runtimeError,
            blankFrameWarning = blankFrameWarning,
            attachedImages = images
        )

        val repairComposed = composeTargetedRepairPrompt(
            manifest = manifest,
            track = track,
            sourceCode = currentProject.sourceBody,
            diagnostic = diagnostic,
            environment = env
        )

        withContext(Dispatchers.Main) { onStatus("Memperbaiki otomatis di akar masalah...") }
        val (verifiedCode, routerResp, summaryRaw) = generateAndTargetedHealWithSummary(
            context = context,
            cfg = cfg,
            manifest = manifest,
            track = track,
            initialComposed = repairComposed,
            images = images,
            onStatus = onStatus
        )
        withContext(Dispatchers.Main) { onStatus("Memeriksa keamanan skrip...") }
        val updated = applyCodeToProject(
            base = currentProject,
            code = verifiedCode,
            aspect = currentProject.renderSettings.aspect,
            durationSeconds = currentProject.renderSettings.durationSeconds
        )
        AiRevisionResult(
            project = updated,
            summaryId = summaryRaw.ifBlank { "Error (${diagnostic.code}) berhasil diperbaiki otomatis." },
            modelUsed = routerResp.modelUsed,
            sourceMode = routerResp.sourceMode,
            usedVisualContext = images.isNotEmpty()
        )
    }

    /**
     * Workflow 4a: Multimodal AI Visual Audit from 9-Frame Contact Sheet PNG.
     * Detects floating objects, flat lighting, safe-zone clipping (TikTok/Reels), empty composition, and contrast issues.
     */
    suspend fun auditContactSheetVisual(
        context: Context,
        project: StudioProject,
        contactSheetBitmap: Bitmap,
        linterWarnings: List<ContactSheetLinterWarningV12> = emptyList(),
        onStatus: (String) -> Unit
    ): VisualAuditReport = withContext(Dispatchers.IO) {
        withContext(Dispatchers.Main) { onStatus("Memahami proyek & mengirim grid 9-Frame ke Gemini...") }
        val cfg = AiConfigStore.load(context)
        val env = StudioContextAssembler.collectEnvironment(
            context = context,
            project = project,
            extraLinterWarnings = linterWarnings,
            attachedImages = listOf(contactSheetBitmap)
        )

        val auditSchema = Schema.obj(
            properties = mapOf(
                "overallScore" to Schema.integer(description = "Skor kualitas visual keseluruhan 0-100"),
                "summaryId" to Schema.string(description = "Ringkasan audit visual 1-2 kalimat dalam Bahasa Indonesia ramah kreator"),
                "findings" to Schema.array(
                    items = Schema.obj(
                        properties = mapOf(
                            "severity" to Schema.enumeration(listOf("TINGGI", "SEDANG", "RINGAN")),
                            "category" to Schema.string(description = "Kategori seperti Objek Melayang, Pencahayaan, Safe-Zone, Komposisi, Kontras Teks"),
                            "descriptionId" to Schema.string(description = "Temuan spesifik & ringkas dalam Bahasa Indonesia")
                        )
                    ),
                    description = "Daftar 2 sampai 5 temuan visual paling penting dari grid 3x3"
                ),
                "fixDirective" to Schema.string(description = "Instruksi teknis terarah untuk memperbaiki semua temuan visual pada skrip")
            )
        )

        val systemPrompt = buildString {
            appendLine("Anda adalah Principal LookDev & Motion Visual Auditor untuk CodeToVideo Studio.")
            appendLine("Tugas: Audit gambar 9-Frame Contact Sheet (grid 3x3 dari 0% hingga 100% durasi video).")
            appendLine("Periksa secara objektif:")
            appendLine("1. Objek melayang / tidak menapak permukaan (grounding).")
            appendLine("2. Pencahayaan datar / terlalu gelap / highlight pecah.")
            appendLine("3. Teks judul/subtitle terpotong atau tertimpa area UI TikTok/Reels (safe-zone).")
            appendLine("4. Komposisi kosong, frame blank, atau kontras teks rendah.")
            appendLine("Gunakan Bahasa Indonesia yang jelas, ramah kreator, tanpa jargon teknis berlebihan.")
            appendLine("Kembalikan JSON valid sesuai schema: overallScore, summaryId, findings[{severity, category, descriptionId}], fixDirective.")
        }

        val userPrompt = buildString {
            appendLine(env.renderEnvironmentBlock())
            appendLine()
            appendLine("Audit gambar 9-Frame Contact Sheet terlampir dan kembalikan temuan visual terpenting beserta fixDirective terarah.")
        }

        withContext(Dispatchers.Main) { onStatus("Mengaudit komposisi, pencahayaan & safe-zone...") }
        val response = AiEngineRouter.generate(
            context = context,
            config = cfg,
            request = AiRouterRequest(
                systemPrompt = systemPrompt,
                userPrompt = userPrompt,
                images = listOf(contactSheetBitmap),
                temperature = 0.25f,
                maxOutputTokens = 4096,
                responseSchema = auditSchema
            ),
            onStatus = { msg -> onStatus(msg) }
        )

        parseVisualAuditReport(response.text, response.modelUsed)
    }

    /**
     * Workflow 4b: One-Tap "Perbaiki Semua Otomatis" from a [VisualAuditReport] + 9-Frame Contact Sheet.
     */
    suspend fun applyVisualAuditFixes(
        context: Context,
        project: StudioProject,
        contactSheetBitmap: Bitmap,
        auditReport: VisualAuditReport,
        onStatus: (String) -> Unit
    ): AiRevisionResult {
        val findingsBullets = auditReport.findings.joinToString("\n") { f ->
            "- [${f.severity} / ${f.category}] ${f.descriptionId}"
        }
        val directive = buildString {
            appendLine("PERBAIKI SEMUA TEMUAN AUDIT VISUAL 9-FRAME BERIKUT:")
            if (findingsBullets.isNotBlank()) appendLine(findingsBullets)
            if (auditReport.fixDirective.isNotBlank()) {
                appendLine()
                appendLine("Arahan Perbaikan Utama: ${auditReport.fixDirective}")
            }
            appendLine("Pertahankan tema cerita utama; perbaiki grounding, pencahayaan, kontras teks, dan safe-zone TikTok/Reels.")
        }
        return reviseExistingWithSummary(
            context = context,
            currentProject = project,
            revisionPrompt = directive,
            previewBitmap = contactSheetBitmap,
            onStatus = onStatus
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
        val env = StudioContextAssembler.collectEnvironment(context, currentProject)

        val repairComposed = composeTargetedRepairPrompt(
            manifest = manifest,
            track = track,
            sourceCode = currentProject.sourceBody,
            diagnostic = diagnostic,
            environment = env
        )

        withContext(Dispatchers.Main) { onStatus("Memperbaiki otomatis (${diagnostic.code})...") }
        val (verifiedCode, _) = generateAndTargetedHeal(
            context = context,
            cfg = cfg,
            manifest = manifest,
            track = track,
            initialComposed = repairComposed,
            images = emptyList(),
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
            combined.contains("blender") ||
            combined.contains("hdri") ||
            combined.contains("pbr") ||
            combined.contains("toon") ||
            combined.contains("sundial") ||
            combined.contains("calder") ||
            combined.contains("kintsugi") ||
            code.contains("studio3D.createScene") ||
            code.contains("sc.lookdev")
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
        maxTokens: Int = PromptComposer.DEFAULT_MAX_TOKENS,
        environment: StudioEnvironmentContext? = null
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
            appendLine("2. Pastikan blok /*<studio-meta> ... </studio-meta>*/ JSON valid, 100% deterministik, dan hanya memanggil API yang terverifikasi di Capability Manifest.")
            appendLine("3. Awali dengan 1 baris `RINGKASAN: <penjelasan singkat Bahasa Indonesia>` diikuti SATU blok kode lengkap siap render.")
        }

        val sections = mutableListOf(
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
        if (environment != null) {
            sections.add(
                PromptSection(
                    tier = PromptTier.USER_BRIEF,
                    id = "studio_environment_repair",
                    title = "LIVE STUDIO ENVIRONMENT",
                    content = environment.renderEnvironmentBlock()
                )
            )
        }
        return PromptComposer(maxTokens = maxTokens).compose(sections)
    }

    private suspend fun generateAndTargetedHeal(
        context: Context,
        cfg: AiConfig,
        manifest: CapabilityManifest,
        track: PromptTrack,
        initialComposed: ComposedPromptResult,
        images: List<Bitmap>,
        onStatus: (String) -> Unit
    ): Pair<String, AiRouterResponse> {
        val (code, resp, _) = generateAndTargetedHealWithSummary(
            context = context,
            cfg = cfg,
            manifest = manifest,
            track = track,
            initialComposed = initialComposed,
            images = images,
            onStatus = onStatus
        )
        return code to resp
    }

    private suspend fun generateAndTargetedHealWithSummary(
        context: Context,
        cfg: AiConfig,
        manifest: CapabilityManifest,
        track: PromptTrack,
        initialComposed: ComposedPromptResult,
        images: List<Bitmap>,
        onStatus: (String) -> Unit
    ): Triple<String, AiRouterResponse, String> {
        var lastResponse = AiEngineRouter.generate(
            context = context,
            config = cfg,
            request = AiRouterRequest(
                systemPrompt = initialComposed.systemPrompt,
                userPrompt = initialComposed.userPrompt,
                images = images
            ),
            onStatus = { msg -> onStatus(msg) }
        )
        var summary = extractSummaryLine(lastResponse.text)
        var code = extractCodeBlock(lastResponse.text)

        for (attempt in 1..MAX_AUTO_REPAIR_ATTEMPTS) {
            val diag = diagnoseCode(code, manifest, track) ?: return Triple(code, lastResponse, summary)
            withContext(Dispatchers.Main) {
                onStatus("Memperbaiki otomatis ($attempt/$MAX_AUTO_REPAIR_ATTEMPTS): ${diag.code}...")
            }
            val repairPrompt = composeTargetedRepairPrompt(
                manifest = manifest,
                track = track,
                sourceCode = code,
                diagnostic = diag
            )
            lastResponse = AiEngineRouter.generate(
                context = context,
                config = cfg,
                request = AiRouterRequest(
                    systemPrompt = repairPrompt.systemPrompt,
                    userPrompt = repairPrompt.userPrompt
                ),
                onStatus = { msg -> onStatus(msg) }
            )
            val nextSummary = extractSummaryLine(lastResponse.text)
            if (nextSummary.isNotBlank() && summary.isBlank()) summary = nextSummary
            code = extractCodeBlock(lastResponse.text)
        }

        val finalDiag = diagnoseCode(code, manifest, track)
        if (finalDiag != null) {
            throw AiUserFacingException("Kode masih bermasalah setelah $MAX_AUTO_REPAIR_ATTEMPTS× perbaikan otomatis [${finalDiag.code}]: ${finalDiag.message}")
        }
        return Triple(code, lastResponse, summary)
    }

    internal fun extractSummaryLine(raw: String): String {
        val hit = Regex("""(?im)^\s*RINGKASAN\s*:\s*(.+)$""").find(raw)
        return hit?.groupValues?.getOrNull(1)?.trim()?.take(140).orEmpty()
    }

    internal fun extractCodeBlock(raw: String): String {
        val trimmed = raw.trim()
        val match = Regex("```(?:javascript|js|tsx|jsx|ts)?\\s*([\\s\\S]*?)```", RegexOption.IGNORE_CASE).find(trimmed)
        return (match?.groupValues?.getOrNull(1) ?: trimmed).trim()
    }

    internal fun parseVisualAuditReport(rawJson: String, modelUsed: String): VisualAuditReport {
        val cleanJson = rawJson.trim()
            .removePrefix("```json")
            .removePrefix("```")
            .removeSuffix("```")
            .trim()
        val start = cleanJson.indexOf('{')
        val end = cleanJson.lastIndexOf('}')
        val slice = if (start >= 0 && end > start) cleanJson.substring(start, end + 1) else cleanJson
        val root = runCatching { JSONObject(slice) }.getOrNull()
            ?: throw AiUserFacingException("Hasil audit visual tidak dapat dibaca. Coba ulangi audit.")

        val score = root.optInt("overallScore", 75).coerceIn(0, 100)
        val summary = root.optString("summaryId", "Audit visual selesai.").trim().ifBlank { "Audit visual selesai." }
        val fixDirective = root.optString("fixDirective", "").trim()
        val findings = mutableListOf<VisualAuditFinding>()
        val arr = root.optJSONArray("findings")
        if (arr != null) {
            for (i in 0 until arr.length()) {
                val item = arr.optJSONObject(i) ?: continue
                val desc = item.optString("descriptionId", "").trim()
                if (desc.isNotEmpty()) {
                    findings += VisualAuditFinding(
                        severity = item.optString("severity", "SEDANG").uppercase(),
                        category = item.optString("category", "Visual").trim().ifBlank { "Visual" },
                        descriptionId = desc
                    )
                }
            }
        }
        return VisualAuditReport(
            overallScore = score,
            summaryId = summary,
            findings = findings,
            fixDirective = fixDirective,
            modelUsed = modelUsed
        )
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
                contractHint = "Periksa tanda koma, kutip ganda JSON, dan schemaVersion: 115 atau 120."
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
}
