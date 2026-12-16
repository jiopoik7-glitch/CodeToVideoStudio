package app.codetovideo.studio.ai

import android.content.Context
import android.graphics.Bitmap
import app.codetovideo.studio.core.HealthSeverity
import app.codetovideo.studio.core.ProjectMetadataParser
import app.codetovideo.studio.core.ScriptHealthValidator
import app.codetovideo.studio.core.StudioProject
import app.codetovideo.studio.render.ContactSheetLinterWarningV12
import app.codetovideo.studio.render.RuntimeErrorInfo
import app.codetovideo.studio.storage.ProjectVaultManager
import app.codetovideo.studio.storage.VaultAssetEntry
import org.json.JSONObject
import java.io.File
import java.nio.ByteBuffer
import java.util.Locale

/**
 * Snapshot of the active CodeToVideo Studio environment gathered for AI context injection.
 */
data class StudioEnvironmentContext(
    val projectId: String,
    val projectName: String,
    val aspect: String,
    val widthPx: Int,
    val heightPx: Int,
    val fps: Int,
    val durationSeconds: Int,
    val runtimeMode: String,
    val colorGradePreset: String,
    val propsSummary: List<String>,
    val modularFilesSummary: List<String>,
    val overridesSummary: String?,
    val vaultAssets: List<VaultAssetEntry>,
    val activeBgmPreset: String,
    val activeAmbiencePreset: String,
    val voiceoverName: String,
    val wordTimestampsSummary: String?,
    val runtimeErrorSummary: String?,
    val linterWarnings: List<String>,
    val skillRulesDigest: String,
    val attachedImages: List<Bitmap> = emptyList()
) {
    fun renderEnvironmentBlock(): String = buildString {
        appendLine("=== ACTIVE CODETOVIDEO STUDIO ENVIRONMENT ===")
        appendLine("Project: \"$projectName\" (id=$projectId)")
        appendLine("Output: $aspect (${widthPx}x${heightPx}) @ ${fps}fps • ${durationSeconds}s • runtimeMode=$runtimeMode • colorGrade=$colorGradePreset")

        if (propsSummary.isNotEmpty()) {
            appendLine("Active Props:")
            propsSummary.take(12).forEach { appendLine("  - $it") }
        }

        if (modularFilesSummary.isNotEmpty()) {
            appendLine("Modular Project Files Present:")
            modularFilesSummary.take(10).forEach { appendLine("  - $it") }
        }
        if (!overridesSummary.isNullOrBlank()) {
            appendLine("Active Visual Inspector overrides.json: $overridesSummary")
        }

        if (vaultAssets.isNotEmpty()) {
            appendLine("Imported Local Asset Vault (USE THESE REAL ALIASES — NEVER INVENT FAKE URLS):")
            vaultAssets.take(16).forEach { a ->
                val callHint = when (a.type) {
                    "image", "cutout" -> "vault.img(\"${a.alias}\")"
                    "svg" -> "vault.svg(\"${a.alias}\")"
                    "glb" -> "vault.glb(\"${a.alias}\")"
                    "video" -> "vault.video(\"${a.alias}\")"
                    else -> "vault.get(\"${a.alias}\")"
                }
                val dimStr = if (a.width != null && a.height != null) " (${a.width}x${a.height})" else ""
                appendLine("  - alias=\"${a.alias}\" type=${a.type}$dimStr -> call `$callHint`")
            }
        } else {
            appendLine("Imported Local Asset Vault: (empty — use procedural 3D/2.5D/Canvas2D assets, never external URLs)")
        }

        appendLine("Audio Setup: bgmPreset=$activeBgmPreset • ambience=$activeAmbiencePreset • voiceover=${voiceoverName.ifBlank { "(none)" }}")
        if (!wordTimestampsSummary.isNullOrBlank()) {
            appendLine("Voiceover Word Timestamps (use `audio.atWord(\"word\")` to lock animations to speech):")
            appendLine(wordTimestampsSummary)
        }

        if (!runtimeErrorSummary.isNullOrBlank()) {
            appendLine("LIVE RUNTIME / GLSL ERROR (MUST FIX ROOT CAUSE):")
            appendLine("  $runtimeErrorSummary")
        }
        if (linterWarnings.isNotEmpty()) {
            appendLine("ACTIVE LINTER & HEALTH WARNINGS:")
            linterWarnings.take(10).forEach { appendLine("  - $it") }
        }
        if (attachedImages.isNotEmpty()) {
            appendLine("MULTIMODAL VISUAL CONTEXT ATTACHED: ${attachedImages.size} preview/contact-sheet image(s). Inspect framing, lighting, floating objects, safe-zone clipping, and text legibility directly from the image(s).")
        }
    }.trimEnd()
}

/**
 * Modul 2 — "Environment Brain" (`StudioContextAssembler`)
 *
 * Automatically collects real runtime contract rules (`docs/skill.md` + `docs/runtime-api-contract.json`),
 * active project metadata/props/modular files, Local Asset Vault aliases, active BGM & `wordTimestamps.json`,
 * live WebView/GLSL diagnostics & linter warnings, and optional compressed multimodal bitmaps
 * into a strictly token-budgeted 8-tier prompt package.
 */
object StudioContextAssembler {

    @Volatile
    private var cachedSkillDigest: String? = null

    /**
     * Collects live environment context for [project] without touching the network.
     */
    fun collectEnvironment(
        context: Context,
        project: StudioProject,
        runtimeError: RuntimeErrorInfo? = null,
        blankFrameWarning: String? = null,
        extraLinterWarnings: List<ContactSheetLinterWarningV12> = emptyList(),
        attachedImages: List<Bitmap> = emptyList()
    ): StudioEnvironmentContext {
        val (w, h) = project.renderSettings.dimensions()
        val parsedMeta = runCatching { ProjectMetadataParser.parse(project.sourceBody) }.getOrNull()

        val propsSummary = buildList {
            parsedMeta?.props?.forEach { prop ->
                val activeVal = project.propsValues[prop.key] ?: prop.defaultValue
                add("${prop.key} (${prop.type.name}) = \"${activeVal.take(64)}\"")
            }
            project.propsValues.forEach { (k, v) ->
                if (parsedMeta?.props?.none { it.key == k } != false) {
                    add("$k = \"${v.take(64)}\"")
                }
            }
        }

        val modularDir = File(File(context.filesDir, "modular_projects"), project.projectId)
        val projectAuditDir = File(File(context.filesDir, "projects"), project.projectId)

        val modularFilesSummary = buildList {
            if (File(modularDir, "project.json").isFile) add("project.json")
            if (File(modularDir, "lookdev.js").isFile) add("lookdev.js")
            File(modularDir, "scenes").listFiles()
                ?.filter { it.isFile && it.name.endsWith(".js") }
                ?.sortedBy { it.name }
                ?.forEach { add("scenes/${it.name} (${it.length()}B)") }
        }

        val overridesSummary = runCatching {
            val ovFile = File(modularDir, "overrides.json")
            if (ovFile.isFile) {
                val txt = ovFile.readText(Charsets.UTF_8).trim()
                if (txt.length > 2) txt.replace(Regex("\\s+"), " ").take(360) else null
            } else null
        }.getOrNull()

        val vaultAssets = buildList {
            val seen = mutableSetOf<String>()
            listOf(projectAuditDir, modularDir).forEach { dir ->
                if (dir.isDirectory) {
                    runCatching {
                        ProjectVaultManager.loadManifest(dir, project.projectId).assets
                    }.getOrDefault(emptyList()).forEach { entry ->
                        if (seen.add(entry.alias)) add(entry)
                    }
                }
            }
        }

        val wordTimestampsSummary = summarizeWordTimestamps(projectAuditDir, modularDir)

        val effAudio = project.effectiveAudioConfig(parsedMeta)

        val runtimeErrorSummary = runtimeError?.let { err ->
            val loc = buildString {
                if (err.lineNumber != null) {
                    append("Line ${err.lineNumber}")
                    if (err.columnNumber != null) append(":${err.columnNumber}")
                }
            }
            val codeLine = err.lineNumber?.let { ln ->
                project.sourceBody.lines().getOrNull(ln - 1)?.trim()?.take(140)
            }
            buildString {
                if (loc.isNotBlank()) append("[$loc] ")
                append(err.rawMessage.take(280))
                if (!codeLine.isNullOrBlank()) append(" | Code: `$codeLine`")
            }
        }

        val linterWarnings = buildList {
            if (!blankFrameWarning.isNullOrBlank()) {
                add("BLANK_FRAME: ${blankFrameWarning.take(160)}")
            }
            val health = runCatching {
                ScriptHealthValidator.validate(project.sourceBody, project.renderSettings.runtimeMode)
            }.getOrNull()
            health?.issues?.forEach { issue ->
                val prefix = if (issue.severity == HealthSeverity.ERROR) "ERROR" else "WARN"
                add("[$prefix] ${issue.title}: ${issue.detail.take(140)}")
            }
            extraLinterWarnings.forEach { w ->
                val scenePart = w.sceneId?.let { "($it) " }.orEmpty()
                add("[${w.severity}/${w.category}] $scenePart${w.message.take(140)}")
            }
        }.distinct()

        return StudioEnvironmentContext(
            projectId = project.projectId,
            projectName = project.name,
            aspect = project.renderSettings.aspect,
            widthPx = w,
            heightPx = h,
            fps = project.renderSettings.fps,
            durationSeconds = project.renderSettings.durationSeconds,
            runtimeMode = project.renderSettings.runtimeMode,
            colorGradePreset = project.effectiveColorGrade(parsedMeta),
            propsSummary = propsSummary,
            modularFilesSummary = modularFilesSummary,
            overridesSummary = overridesSummary,
            vaultAssets = vaultAssets,
            activeBgmPreset = effAudio.bgmPreset,
            activeAmbiencePreset = effAudio.ambience,
            voiceoverName = project.renderSettings.voiceoverName,
            wordTimestampsSummary = wordTimestampsSummary,
            runtimeErrorSummary = runtimeErrorSummary,
            linterWarnings = linterWarnings,
            skillRulesDigest = loadSkillRulesDigest(context),
            attachedImages = attachedImages
        )
    }

    /**
     * Composes a token-budgeted prompt combining:
     * - Core Invariants & `runtime-api-contract.json` signatures
     * - Distilled `docs/skill.md` engine rules
     * - Live [StudioEnvironmentContext] (project state, vault assets, audio/VO words, diagnostics)
     * - Focused code slice & user directive
     */
    fun assemblePrompt(
        manifest: CapabilityManifest,
        track: PromptTrack,
        environment: StudioEnvironmentContext,
        userBrief: String,
        focusedCodeSlice: String? = null,
        extraDiagnostics: String? = null,
        maxTokens: Int = PromptComposer.DEFAULT_MAX_TOKENS
    ): ComposedPromptResult {
        val sections = mutableListOf(
            MasterPromptV50.buildCoreInvariantsSection(manifest.contractVersion),
            PromptSection(
                tier = PromptTier.CAPABILITY_MANIFEST,
                id = "capability_manifest_${track.name.lowercase(Locale.US)}",
                title = "CAPABILITY MANIFEST (v${manifest.contractVersion})",
                content = manifest.renderCompactSignatureBlock(track)
            ),
            MasterPromptV50.buildEngineRulesSection(track),
            PromptSection(
                tier = PromptTier.ENGINE_RULES,
                id = "skill_md_digest",
                title = "SKILL.MD ENGINE CONTRACT DIGEST",
                content = environment.skillRulesDigest
            ),
            PromptSection(
                tier = PromptTier.USER_BRIEF,
                id = "studio_environment_brain",
                title = "LIVE STUDIO ENVIRONMENT",
                content = environment.renderEnvironmentBlock()
            ),
            PromptSection(
                tier = PromptTier.USER_BRIEF,
                id = "user_brief",
                title = "USER DIRECTIVE",
                content = userBrief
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

        if (!extraDiagnostics.isNullOrBlank()) {
            sections.add(
                PromptSection(
                    tier = PromptTier.STRUCTURED_DIAGNOSTICS,
                    id = "live_diagnostics",
                    title = "STRUCTURED DIAGNOSTICS",
                    content = extraDiagnostics
                )
            )
        }

        return PromptComposer(maxTokens = maxTokens).compose(sections)
    }

    /**
     * Converts raw RGBA byte buffer (from [app.codetovideo.studio.render.WebCanvasRuntime.requestExportFrame])
     * into a compressed [Bitmap] suitable for multimodal Gemini requests.
     */
    fun rgbaBytesToCompressedBitmap(
        rgbaBytes: ByteArray,
        width: Int,
        height: Int,
        maxEdge: Int = 768,
        verticalFlipped: Boolean = false
    ): Bitmap? {
        if (width <= 0 || height <= 0 || rgbaBytes.size < width * height * 4) return null
        return runCatching {
            val oriented = if (verticalFlipped) {
                val rowBytes = width * 4
                ByteArray(rowBytes * height).also { dst ->
                    for (y in 0 until height) {
                        System.arraycopy(rgbaBytes, (height - 1 - y) * rowBytes, dst, y * rowBytes, rowBytes)
                    }
                }
            } else {
                rgbaBytes
            }
            val bmp = Bitmap.createBitmap(width, height, Bitmap.Config.ARGB_8888)
            try {
                bmp.copyPixelsFromBuffer(ByteBuffer.wrap(oriented, 0, width * height * 4))
                val scaled = AiEngineRouter.scaleBitmapForAi(bmp, maxEdge)
                if (scaled !== bmp) bmp.recycle()
                scaled
            } catch (t: Throwable) {
                if (!bmp.isRecycled) runCatching { bmp.recycle() }
                throw t
            }
        }.getOrNull()
    }

    /**
     * Reads `assets/docs/skill.md` and distills its authoritative v11.5/v12.0 API rules
     * into a compact ~1,800-char reference block so token budget remains healthy.
     */
    internal fun loadSkillRulesDigest(context: Context): String {
        cachedSkillDigest?.let { return it }
        val built = runCatching {
            val raw = context.assets.open("docs/skill.md")
                .bufferedReader(Charsets.UTF_8)
                .use { it.readText() }
            extractCompactSkillDigest(raw)
        }.getOrElse { FALLBACK_SKILL_DIGEST }
        cachedSkillDigest = built
        return built
    }

    internal fun extractCompactSkillDigest(rawSkillMd: String): String {
        val keyMarkers = listOf(
            "setup", "onFrame", "sc.place", "sc.lookdev", "sc.cam.direct",
            "stage25d", "rig2d", "ktype", "layout", "vec2d", "audio.atWord", "vault."
        )
        val headings = rawSkillMd.lineSequence()
            .filter { it.startsWith("#") }
            .map { it.trim() }
            .take(18)
            .toList()
        val apiLines = rawSkillMd.lineSequence()
            .map { it.trim() }
            .filter { line ->
                line.length in 16..160 &&
                    (line.startsWith("-") || line.startsWith("*") || line.contains("(")) &&
                    keyMarkers.any { marker -> line.contains(marker) }
            }
            .distinct()
            .take(24)
            .toList()

        return buildString {
            appendLine("Authoritative SKILL.md Rules (v12.0 Aether Cinema + v11.5 Compatible):")
            appendLine("- Mandatory deterministic rendering: zero Math.random(), zero setTimeout/requestAnimationFrame, zero fetch/network calls inside render code.")
            appendLine("- Persistent 3D/2.5D architecture: create meshes/materials/IBL once in setup() or persistent cached scene, animate deterministically in onFrame()/render().")
            appendLine("- Verified v12/v11.5 APIs: sc.place (grounding/stacking), sc.lookdev (AgX/IBL/lighting), sc.cam.direct (cinematic shots), stage25d (layered parallax), rig2d (2.5D character rig), ktype (kinetic type), layout (Swiss grid), vec2d (trim/morph strokes), audio.atWord / audio.react, vault.img / vault.svg / vault.glb.")
            appendLine("- Always respect ui.safeRect(W, H) / sc.hud.getSafeZone so titles never collide with TikTok/Reels/Shorts UI chrome.")
            if (apiLines.isNotEmpty()) {
                appendLine("Extracted SKILL.md Highlights:")
                apiLines.forEach { appendLine("  $it") }
            } else if (headings.isNotEmpty()) {
                appendLine("SKILL.md Sections: ${headings.joinToString(" | ")}")
            }
        }.trimEnd().take(2400)
    }

    private fun summarizeWordTimestamps(vararg candidateDirs: File): String? {
        for (dir in candidateDirs) {
            val file = File(File(dir, "audio"), "wordTimestamps.json")
            if (!file.isFile) continue
            val parsed = runCatching {
                val root = JSONObject(file.readText(Charsets.UTF_8))
                val wordsArr = root.optJSONArray("words") ?: return@runCatching null
                val count = wordsArr.length()
                if (count == 0) return@runCatching null
                val items = mutableListOf<String>()
                val limit = minOf(count, 36)
                for (i in 0 until limit) {
                    val w = wordsArr.optJSONObject(i) ?: continue
                    val text = w.optString("word", w.optString("text", "")).trim()
                    val startSec = if (w.has("startSec")) w.optDouble("startSec", 0.0)
                    else w.optDouble("startMs", 0.0) / 1000.0
                    val endSec = if (w.has("endSec")) w.optDouble("endSec", startSec)
                    else w.optDouble("endMs", startSec * 1000.0) / 1000.0
                    if (text.isNotEmpty()) {
                        items += String.format(Locale.US, "\"%s\"@%.2f-%.2fs", text, startSec, endSec)
                    }
                }
                val tail = if (count > limit) " ... (+${count - limit} more words)" else ""
                "  ($count words): ${items.joinToString(", ")}$tail"
            }.getOrNull()
            if (!parsed.isNullOrBlank()) return parsed
        }
        return null
    }

    private const val FALLBACK_SKILL_DIGEST =
        "Use deterministic setup/onFrame or studio-v6 render with /*<studio-meta>*/ valid JSON, sc.place, sc.lookdev, sc.cam.direct, stage25d, rig2d, ktype, layout, vec2d, audio.atWord, and ui.safeRect(W, H). Never invent APIs or use Math.random()/fetch()."
}
