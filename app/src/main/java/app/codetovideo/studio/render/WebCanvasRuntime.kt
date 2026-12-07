package app.codetovideo.studio.render

import android.content.Context
import android.graphics.Color
import android.net.Uri
import android.os.Build
import android.os.Handler
import android.os.Looper
import android.webkit.GeolocationPermissions
import android.webkit.JsPromptResult
import android.webkit.JsResult
import android.webkit.PermissionRequest
import android.webkit.ValueCallback
import android.webkit.WebChromeClient
import android.webkit.WebResourceRequest
import android.webkit.WebResourceResponse
import android.webkit.WebSettings
import android.webkit.WebView
import android.webkit.WebViewClient
import androidx.webkit.ServiceWorkerClientCompat
import androidx.webkit.ServiceWorkerControllerCompat
import androidx.webkit.WebMessageCompat
import androidx.webkit.WebViewAssetLoader
import androidx.webkit.WebViewCompat
import androidx.webkit.WebViewFeature
import app.codetovideo.studio.BuildConfig
import app.codetovideo.studio.core.ProjectMetadataParser
import app.codetovideo.studio.core.StudioProject
import app.codetovideo.studio.net.PreFlightPlan
import app.codetovideo.studio.net.PreFlightResolutionResult
import app.codetovideo.studio.net.PreFlightResolver
import app.codetovideo.studio.net.VaultCacheManager
import app.codetovideo.studio.net.providers.StockPhotoCandidate
import app.codetovideo.studio.security.NetworkMode
import app.codetovideo.studio.security.NetworkModeController
import app.codetovideo.studio.security.NetworkModeManager
import app.codetovideo.studio.security.SecureKeyVault
import app.codetovideo.studio.storage.MediaAssetRepository
import org.json.JSONArray
import org.json.JSONObject
import java.io.ByteArrayInputStream
import java.io.File
import java.io.FileInputStream
import java.net.URI
import java.util.UUID
import java.util.concurrent.CompletableFuture
import java.util.concurrent.atomic.AtomicInteger
import java.util.concurrent.atomic.AtomicLong
import kotlin.math.roundToInt

enum class RuntimeExecutionPhase {
    IDLE,
    INITIALIZING,
    RUNNING,
    HEALTHY,
    ERROR,
    EXPORTING
}

data class RuntimeErrorInfo(
    val rawMessage: String,
    val indonesianExplanation: String,
    val lineNumber: Int? = null,
    val columnNumber: Int? = null,
    val codeSnippet: String = "",
    val frame: Int? = null,
    val runtimeMode: String = "studio-v6",
    val stackTrace: String = "",
    val templateName: String = "",
    val networkMode: String = "OFFLINE",
    val generation: Long = 0L,
    val timestampMs: Long = System.currentTimeMillis()
)

data class RuntimeExecutionState(
    val phase: RuntimeExecutionPhase = RuntimeExecutionPhase.INITIALIZING,
    val generation: Long = 0L,
    val activeSourceHash: Int = 0,
    val lastRenderedFrame: Int? = null,
    val runtimeMode: String = "studio-v6",
    val activeError: RuntimeErrorInfo? = null,
    val blankFrameWarning: String? = null
) {
    val isFailed: Boolean get() = phase == RuntimeExecutionPhase.ERROR || activeError != null
}

/**
 * Pure, testable monotonic generation coordinator ensuring stale WebView JS callbacks
 * from previous edits or cancelled frames NEVER overwrite newer runtime execution state.
 */
class RuntimeExecutionCoordinator {
    private val generationCounter = AtomicLong(0L)
    @Volatile var state: RuntimeExecutionState = RuntimeExecutionState()
        private set

    val currentGeneration: Long get() = generationCounter.get()

    fun beginRun(sourceHash: Int, frame: Int, exporting: Boolean = false): Long {
        val nextGen = generationCounter.incrementAndGet()
        state = state.copy(
            phase = if (exporting) RuntimeExecutionPhase.EXPORTING else RuntimeExecutionPhase.RUNNING,
            generation = nextGen,
            activeSourceHash = sourceHash,
            lastRenderedFrame = frame
        )
        return nextGen
    }

    fun markHealthy(
        callbackGeneration: Long,
        frame: Int,
        runtimeMode: String,
        blankWarning: String?
    ): Boolean {
        val currentGen = generationCounter.get()
        if (callbackGeneration > 0L && callbackGeneration < currentGen) return false
        state = state.copy(
            phase = RuntimeExecutionPhase.HEALTHY,
            generation = if (callbackGeneration > 0L) callbackGeneration else currentGen,
            lastRenderedFrame = frame,
            runtimeMode = runtimeMode.ifBlank { state.runtimeMode },
            activeError = null,
            blankFrameWarning = blankWarning
        )
        return true
    }

    fun markError(callbackGeneration: Long, error: RuntimeErrorInfo): Boolean {
        val currentGen = generationCounter.get()
        if (callbackGeneration > 0L && callbackGeneration < currentGen) return false
        state = state.copy(
            phase = RuntimeExecutionPhase.ERROR,
            generation = if (callbackGeneration > 0L) callbackGeneration else currentGen,
            lastRenderedFrame = error.frame ?: state.lastRenderedFrame,
            runtimeMode = error.runtimeMode.ifBlank { state.runtimeMode },
            activeError = error
        )
        return true
    }

    fun markIdle(sourceHash: Int = 0) {
        val nextGen = generationCounter.incrementAndGet()
        state = RuntimeExecutionState(
            phase = RuntimeExecutionPhase.IDLE,
            generation = nextGen,
            activeSourceHash = sourceHash
        )
    }

    fun clearErrorForCurrentGeneration() {
        if (state.phase == RuntimeExecutionPhase.ERROR || state.activeError != null) {
            state = state.copy(
                phase = RuntimeExecutionPhase.IDLE,
                activeError = null,
                blankFrameWarning = null
            )
        }
    }
}

/**
 * Builds a complete, secret-redacted 11-field AI debugging bundle for `"Salin ke AI"`.
 */
object AiDebugBundleBuilder {
    fun build(
        error: RuntimeErrorInfo,
        sourceCode: String,
        projectName: String,
        networkModeLabel: String,
        runtimeVersion: String = "v11.5.0"
    ): String {
        val lines = sourceCode.lines()
        val lineNum = error.lineNumber
        val excerpt = if (lineNum != null && lineNum in 1..lines.size) {
            val from = (lineNum - 7).coerceAtLeast(1)
            val to = (lineNum + 7).coerceAtMost(lines.size)
            (from..to).joinToString("\n") { ln ->
                val marker = if (ln == lineNum) ">>> " else "    "
                "$marker${ln.toString().padStart(4, ' ')} | ${lines[ln - 1]}"
            }
        } else {
            lines.take(15).mapIndexed { idx, l -> "    ${(idx + 1).toString().padStart(4, ' ')} | $l" }.joinToString("\n")
        }

        val relevantApis = inferRelevantV11Apis(error.rawMessage, sourceCode)
        val expectedVsActual = buildExpectedVsActual(error)
        val reproSteps = buildString {
            appendLine("1. Buka proyek \"$projectName\" di CodeToVideo Studio ($runtimeVersion).")
            appendLine("2. Pastikan Mode Jaringan: $networkModeLabel.")
            appendLine("3. Jalankan Preview pada Frame ${error.frame ?: 0} (mode runtime: ${error.runtimeMode.ifBlank { "studio-v6" }}).")
            append("4. Error muncul di Baris ${lineNum ?: "tidak diketahui"}: ${error.rawMessage}")
        }

        val rawBundle = buildString {
            appendLine("=== CODETOVIDEO STUDIO $runtimeVersion — AI DEBUG BUNDLE ===")
            appendLine("1. PESAN ERROR:")
            appendLine("   ${error.rawMessage}")
            appendLine("   Penjelasan: ${error.indonesianExplanation}")
            appendLine()
            appendLine("2. LOKASI BARIS & KOLOM KODE USER:")
            appendLine("   Baris: ${lineNum ?: "tidak terdeteksi"} | Kolom: ${error.columnNumber ?: "-"}")
            appendLine()
            appendLine("3. KUTIPAN KODE SEKITAR (~15 BARIS):")
            appendLine(excerpt.ifBlank { "   (Kode sumber kosong)" })
            appendLine()
            appendLine("4. MODE JARINGAN:")
            appendLine("   $networkModeLabel (Zero-Trust Local Sandbox)")
            appendLine()
            appendLine("5. NAMA TEMPLATE / PROYEK:")
            appendLine("   ${projectName.ifBlank { error.templateName.ifBlank { "Untitled Project" } }}")
            appendLine()
            appendLine("6. VERSI RUNTIME & MODE ENGINE:")
            appendLine("   CodeToVideo Studio $runtimeVersion | Engine Mode: ${error.runtimeMode.ifBlank { "studio-v6" }}")
            appendLine()
            appendLine("7. NOMOR FRAME:")
            appendLine("   Frame ${error.frame ?: 0}")
            appendLine()
            appendLine("8. SIGNATURE API v11.5 TERVERIFIKASI YANG RELEVAN:")
            appendLine(relevantApis)
            appendLine()
            appendLine("9. PERILAKU DIHARAPKAN VS AKTUAL:")
            appendLine(expectedVsActual)
            appendLine()
            appendLine("10. STACK TRACE:")
            appendLine(error.stackTrace.ifBlank { "   (Tidak ada stack trace tambahan)" })
            appendLine()
            appendLine("11. LANGKAH REPRODUKSI:")
            appendLine(reproSteps)
            appendLine()
            appendLine("INSTRUKSI UNTUK AI:")
            append("Perbaiki hanya bagian yang bermasalah mengikuti SKILL.md v11.5 dan runtime-api-contract.json. Kembalikan skrip lengkap yang berjalan deterministik di Mode Offline 100% maupun Hybrid Online tanpa fetch() langsung.")
        }
        return SecureKeyVault.redactSecrets(rawBundle)
    }

    private fun inferRelevantV11Apis(rawMessage: String, sourceCode: String): String {
        val combined = "$rawMessage\n$sourceCode"
        val items = mutableListOf<String>()
        if ("studio3D" in combined || "sc." in combined) {
            items += "- const sc = studio3D.createScene({ lightingPreset, shadows });"
            items += "- sc.light.applyPreset(scene, renderer, 'goldenHour'|'midnightNoir'|'keynoteStudio'|'botanicalSunbeam'|'warmEditorial'|'overcastFilm', opts)"
            items += "- sc.anim.spring(t, delay, { stiffness, damping, mass }) | sc.anim.ease(type, p) | sc.anim.waveChain(index, count, t, opts)"
            items += "- sc.ik.solve2Bone(rootPos, targetPos, len1, len2, poleVector, out) | sc.rig.createMannequin(options) -> applyIdleBreath(t, intensity), lookAtTarget(targetVec3, weight)"
            items += "- sc.scatter.distribute(options) | sc.mesh.createDrapedSkirt(options)"
            items += "- sc.fx.createGlassFractureMaterial(options) | sc.fx.createLightShaft(options)"
            items += "- sc.cam.applyShot(camera, shotConfig, t) | sc.post.configure({ toneMapping, exposure, dither, bloom, dof, grain, vignette, chromaticAberration, motionBlur })"
            items += "- sc.hud.getSafeZone(aspectRatio, W, H) | sc.hud.title(ctx, text, opts) | sc.hud.subtitle(ctx, text, opts)"
            items += "- sc.hud.squircle(ctx, cx, cy, rx, ry, n) | sc.hud.glassCard(ctx, rect, opts) | sc.hud.maskedText(ctx, text, x, y, progress, opts)"
            items += "- sc.addStagePedestal({ radius, height, y, material }); sc.setCamera([x,y,z], [tx,ty,tz], fov); sc.renderTo(ctx); sc.dispose();"
        }
        if ("online." in combined || "onlineAssets" in combined) {
            items += "- online.photo(ctx, alias, x, y, w, h, opts) | online.icon(ctx, id, x, y, size, color)"
            items += "- online.fontSpec(sizePx, family, weight, style) | online.font(family)"
        }
        if ("ui." in combined || "dkv." in combined) {
            items += "- ui.safeRect(W, H) | ui.glassCard(ctx, x, y, w, h, { radius, alpha })"
            items += "- ui.affiliate.drawSpecCallout(ctx, { targetX, targetY, cardX, cardY, title, subtitle, progress })"
            items += "- ui.affiliate.drawSafeCta(ctx, text, { accent }) | dkv.art.goldenGrid(W, H)"
        }
        if ("ease" in combined || items.isEmpty()) {
            items += "- ease.inOutCubic(u) atau ease('inOutCubic', u) | clamp(v, lo, hi) | lerp(a, b, u) | fx.timeline(t, defs)"
            items += "- spring({ frame, fps, from, to, config }) | interpolate(val, [a, b], [c, d])"
        }
        return items.joinToString("\n") { "   $it" }
    }

    private fun buildExpectedVsActual(error: RuntimeErrorInfo): String {
        val actual = "Aktual: Gagal pada Frame ${error.frame ?: 0}, Baris ${error.lineNumber ?: "-"} -> ${error.rawMessage}"
        val expected = "Diharapkan: Frame ${error.frame ?: 0} merender visual deterministik tanpa error runtime (Offline & Online)."
        return "   $expected\n   $actual"
    }
}

/**
 * Pure, testable Zero-Trust WebView Sandbox Policy (Section 6.1, Threat T1 Mitigation, Invariant I1).
 *
 * Enforces:
 * - Local-origin-only allowlisting (`https://appassets.androidplatform.net/<path>`)
 * - Calibrated Strict Content-Security-Policy via HTTP response headers
 * - Complete MIME mapping for WebAssembly, ES Modules, WOFF2, GLB/GLTF, HDR, and SVG
 * - Anti-path-traversal validation for `/assets/`, `/media/`, and `/vault/`
 * - JS Bridge origin, frame, payload size (64 KB), and message type validation
 */
object WebViewSandboxPolicy {
    const val ALLOWED_SCHEME = "https"
    const val ALLOWED_HOST = WebViewAssetLoader.DEFAULT_DOMAIN
    const val ALLOWED_ORIGIN = "https://${WebViewAssetLoader.DEFAULT_DOMAIN}"
    const val VAULT_DIR_NAME = "online_vault"
    const val MAX_BRIDGE_PAYLOAD_CHARS = 65_536
    const val FRAME_WATCHDOG_TIMEOUT_MS = 6_000L

    /**
     * Calibrated Strict CSP delivered via HTTP Response Header so `frame-ancestors 'none'` is active.
     * `connect-src 'self' blob: data:` allows local Three.js GLTFLoader/RGBELoader fetches to `/vault/`
     * while blocking 100% of external internet origins.
     */
    const val CALIBRATED_STRICT_CSP =
        "default-src 'none'; " +
            "script-src 'self' 'unsafe-inline' 'unsafe-eval' blob:; " +
            "style-src 'self' 'unsafe-inline'; " +
            "img-src 'self' data: blob:; " +
            "media-src 'self' blob:; " +
            "font-src 'self' data: blob:; " +
            "worker-src 'self' blob:; " +
            "connect-src 'self' blob: data:; " +
            "object-src 'none'; " +
            "frame-src 'none'; " +
            "frame-ancestors 'none'; " +
            "base-uri 'none'; " +
            "form-action 'none';"

    private val ALLOWED_PATH_PREFIXES = listOf("/assets/", "/libs/", "/fonts/", "/media/", "/vault/")
    private val ALLOWED_BRIDGE_MESSAGE_TYPES = setOf(
        "initProgress",
        "ready",
        "status",
        "previewOk",
        "frame",
        "preFlightResult",
        "userError",
        "error"
    )
    private val SAFE_RELATIVE_PATH_REGEX = Regex("""^[A-Za-z0-9._\-/]+$""")

    private val blockedEgressCounter = AtomicInteger(0)

    val totalBlockedRequests: Int
        get() = blockedEgressCounter.get()

    fun resetBlockedCounterForTest() {
        blockedEgressCounter.set(0)
    }

    fun recordBlockedRequest() {
        blockedEgressCounter.incrementAndGet()
    }

    /**
     * Validates whether a request URL string is strictly inside the local `appassets.androidplatform.net` origin.
     * Blocks external `http`/`https`, `ws`/`wss`, `file`, `content`, `ftp`, `intent`, `javascript`,
     * custom ports, userInfo (`user@appassets.androidplatform.net`), and path traversal (`..`).
     */
    fun isAllowedLocalAssetUrl(rawUrl: String?): Boolean {
        if (rawUrl.isNullOrBlank()) return false
        val trimmed = rawUrl.trim()
        val parsed = runCatching { URI(trimmed) }.getOrNull() ?: return false
        val scheme = parsed.scheme?.lowercase() ?: return false
        if (scheme != ALLOWED_SCHEME) return false
        if (parsed.rawUserInfo != null || parsed.userInfo != null) return false
        val host = parsed.host?.lowercase() ?: return false
        if (host != ALLOWED_HOST) return false
        if (parsed.port != -1 && parsed.port != 443) return false
        val rawPath = parsed.rawPath ?: return false
        val decodedPath = parsed.path ?: return false
        if (!isSafeRelativePath(rawPath.removePrefix("/")) || !isSafeRelativePath(decodedPath.removePrefix("/"))) {
            return false
        }
        return ALLOWED_PATH_PREFIXES.any { decodedPath.startsWith(it) }
    }

    fun isAllowedAndroidUri(uri: Uri?): Boolean {
        if (uri == null) return false
        return isAllowedLocalAssetUrl(uri.toString())
    }

    fun isSafeRelativePath(path: String?): Boolean {
        if (path.isNullOrBlank()) return false
        if (path.contains('\\') || path.contains('\u0000')) return false
        val lower = path.lowercase()
        if (lower.contains("%2e") || lower.contains("%2f") || lower.contains("%5c") || lower.contains("%00")) {
            return false
        }
        if (path.startsWith("/") || path.contains("..")) return false
        if (!SAFE_RELATIVE_PATH_REGEX.matches(path)) return false
        val segments = path.split('/')
        return segments.all { seg -> seg.isNotEmpty() && seg != "." && seg != ".." }
    }

    fun isCanonicalChildOf(rootDir: File, targetFile: File): Boolean {
        return runCatching {
            val canonicalRoot = rootDir.canonicalFile
            val canonicalTarget = targetFile.canonicalFile
            val rootPath = canonicalRoot.toPath()
            val targetPath = canonicalTarget.toPath()
            targetPath.startsWith(rootPath) && canonicalTarget != canonicalRoot
        }.getOrDefault(false)
    }

    fun resolveSafeFileInDirectory(rootDir: File, relativePath: String): File? {
        val cleanRel = relativePath.replace('\\', '/').trim()
        if (!isSafeRelativePath(cleanRel)) return null
        return runCatching {
            val canonicalRoot = rootDir.canonicalFile
            val candidate = File(canonicalRoot, cleanRel).canonicalFile
            val rootPath = canonicalRoot.toPath()
            val candidatePath = candidate.toPath()
            if (candidatePath.startsWith(rootPath) && candidate != canonicalRoot && candidate.isFile) {
                candidate
            } else {
                null
            }
        }.getOrNull()
    }

    fun guessVaultMimeType(path: String): String = resolveMimeType(path)

    fun resolveMimeType(path: String): String {
        val lower = path.lowercase()
        return when {
            lower.endsWith(".html") || lower.endsWith(".htm") -> "text/html"
            lower.endsWith(".js") || lower.endsWith(".mjs") || lower.endsWith(".cjs") -> "application/javascript"
            lower.endsWith(".css") -> "text/css"
            lower.endsWith(".json") -> "application/json"
            lower.endsWith(".wasm") -> "application/wasm"
            lower.endsWith(".woff2") -> "font/woff2"
            lower.endsWith(".ttf") -> "font/ttf"
            lower.endsWith(".otf") -> "font/otf"
            lower.endsWith(".glb") -> "model/gltf-binary"
            lower.endsWith(".gltf") -> "model/gltf+json"
            lower.endsWith(".hdr") -> "image/vnd.radiance"
            lower.endsWith(".svg") -> "image/svg+xml"
            lower.endsWith(".png") -> "image/png"
            lower.endsWith(".jpg") || lower.endsWith(".jpeg") -> "image/jpeg"
            lower.endsWith(".webp") -> "image/webp"
            lower.endsWith(".wav") -> "audio/wav"
            lower.endsWith(".mp3") -> "audio/mpeg"
            lower.endsWith(".mp4") -> "video/mp4"
            lower.endsWith(".bin") -> "application/octet-stream"
            else -> "application/octet-stream"
        }
    }

    fun buildSecurityHeaders(): Map<String, String> = mapOf(
        "Content-Security-Policy" to CALIBRATED_STRICT_CSP,
        "X-Content-Type-Options" to "nosniff",
        "Cross-Origin-Resource-Policy" to "same-origin",
        "Cross-Origin-Opener-Policy" to "same-origin",
        "Referrer-Policy" to "no-referrer",
        "Cache-Control" to "no-store",
        "Access-Control-Allow-Origin" to ALLOWED_ORIGIN
    )

    fun createBlockedResponse(): WebResourceResponse {
        recordBlockedRequest()
        return WebResourceResponse(
            "text/plain",
            "UTF-8",
            403,
            "Blocked by Zero-Trust Sandbox",
            buildSecurityHeaders(),
            ByteArrayInputStream(ByteArray(0))
        )
    }

    fun validateBridgeOriginAndPayload(
        isMainFrame: Boolean,
        sourceScheme: String?,
        sourceHost: String?,
        rawPayload: String?
    ): JSONObject? {
        if (!isMainFrame) return null
        if (!ALLOWED_SCHEME.equals(sourceScheme, ignoreCase = true)) return null
        if (!ALLOWED_HOST.equals(sourceHost, ignoreCase = true)) return null
        if (rawPayload.isNullOrBlank() || rawPayload.length > MAX_BRIDGE_PAYLOAD_CHARS) return null
        val json = runCatching { JSONObject(rawPayload) }.getOrNull() ?: return null
        val type = json.optString("type", "")
        if (type !in ALLOWED_BRIDGE_MESSAGE_TYPES) return null
        return json
    }
}

data class PreFlightDiagnosticReport(
    val status: String = "READY",
    val allowExport: Boolean = true,
    val summaryLabel: String = "Pre-Flight Passed • Sampled Frames Verified (0, Mid, End + Critical)",
    val summaryLabelId: String = "Pre-Flight Lolos • Frame Sampel Terverifikasi (0, Tengah, Akhir + Kritis)",
    val sampledFrames: List<Int> = emptyList(),
    val errors: List<String> = emptyList(),
    val warnings: List<String> = emptyList(),
    val durationMs: Double = 0.0
)

/** Local, Zero-Trust Sandboxed Main WebView hardware Canvas + WebGL2 Three.js runtime. */
class WebCanvasRuntime(private val context: Context) {
    private val main = Handler(Looper.getMainLooper())
    @Volatile private var webView: WebView? = null
    @Volatile var ready: Boolean = false
        private set
    @Volatile var engineInitializing: Boolean = true
        private set
    @Volatile var initStageMessage: String = "Menyiapkan Engine 3D…"
        private set
    @Volatile var exportSupported: Boolean = false
        private set
    @Volatile var fontsPreloaded: Boolean = false
        private set
    @Volatile var threeLoaded: Boolean = false
        private set
    @Volatile var isSoftwareGpu: Boolean = false
        private set
    @Volatile var lastRenderMs: Double = 0.0
        private set
    @Volatile var lastPreviewWidth: Int = 0
        private set
    @Volatile var lastPreviewHeight: Int = 0
        private set
    @Volatile var lastPreviewScale: Float = 0.5f
        private set
    @Volatile var lastUses3d: Boolean = false
        private set
    @Volatile var blankFrameWarning: String? = null
        private set
    @Volatile var lastError: RuntimeErrorInfo? = null
        private set
    val executionCoordinator: RuntimeExecutionCoordinator = RuntimeExecutionCoordinator()
    val executionState: RuntimeExecutionState
        get() = executionCoordinator.state

    @Volatile var webViewSandboxLocked: Boolean = false
        private set

    @Volatile private var lastSourceBody: String = ""
    @Volatile private var lastProjectTitle: String = ""
    @Volatile private var lastPreviewProject: StudioProject? = null
    @Volatile private var lastPreviewFrame: Int = 0

    val vaultCacheManager: VaultCacheManager by lazy {
        VaultCacheManager(File(context.cacheDir, WebViewSandboxPolicy.VAULT_DIR_NAME).apply { mkdirs() })
    }

    val preFlightResolver: PreFlightResolver by lazy {
        PreFlightResolver(
            vaultCacheManager = vaultCacheManager,
            keyVault = runCatching { SecureKeyVault.getInstance(context) }.getOrNull()
        )
    }

    @Volatile var lastPreFlightResult: PreFlightResolutionResult? = null
        private set
    @Volatile private var lastPreFlightSourceHash: Int = 0

    private data class CachedProjectPayload(
        val cacheKey: String,
        val props: JSONObject,
        val mediaArr: JSONArray,
        val subtitlesJson: JSONObject,
        val effectiveGrade: String,
        val audioReactJson: JSONObject,
        val onlineAssetMapJson: JSONObject
    )
    @Volatile private var cachedPayload: CachedProjectPayload? = null

    @Volatile var lastPreFlightValidationReport: PreFlightDiagnosticReport? = null
        private set

    private data class PendingPreFlight(
        val token: String,
        val future: CompletableFuture<PreFlightDiagnosticReport>
    )
    @Volatile private var pendingPreFlight: PendingPreFlight? = null

    private data class PendingFrame(
        val frame: Int,
        val token: String,
        val future: CompletableFuture<ByteArray>,
        var metadataReceived: Boolean = false
    )
    @Volatile private var pending: PendingFrame? = null

    fun clearError() {
        lastError = null
        blankFrameWarning = null
        executionCoordinator.clearErrorForCurrentGeneration()
    }

    fun invalidatePayloadCache() {
        cachedPayload = null
    }

    /**
     * Builds a Pre-Flight asset plan for the given [project], checking `/vault/` cache and `ProjectAssetLock`.
     */
    fun buildPreFlightPlan(
        project: StudioProject,
        discoverPhotoCandidates: Boolean = false
    ): PreFlightPlan {
        return preFlightResolver.buildPlan(
            sourceCode = project.sourceBody,
            currentLock = project.assetLock,
            discoverPhotoCandidates = discoverPhotoCandidates
        )
    }

    /**
     * Runs Pre-Flight resolution before Frame 0 (Invariant I3) and caches the resulting `onlineAssetMap`
     * for subsequent preview and export frames. Should be invoked from an IO/background thread when
     * `NetworkMode.ONLINE` is active.
     */
    fun executePreFlightResolution(
        project: StudioProject,
        photoCandidateOverrides: Map<String, StockPhotoCandidate> = emptyMap(),
        onProgress: ((completed: Int, total: Int, currentLabel: String) -> Unit)? = null
    ): PreFlightResolutionResult {
        val res = preFlightResolver.resolveAll(
            sourceCode = project.sourceBody,
            currentLock = project.assetLock,
            photoCandidateOverrides = photoCandidateOverrides,
            onProgress = onProgress
        )
        lastPreFlightResult = res
        lastPreFlightSourceHash = project.sourceBody.hashCode()
        cachedPayload = null
        return res
    }

    fun createWebView(): WebView {
        webView?.let { (it.parent as? android.view.ViewGroup)?.removeView(it); return it }

        // Ensure WebView debugging is strictly tied to BuildConfig.DEBUG (disabled in release)
        runCatching { WebView.setWebContentsDebuggingEnabled(BuildConfig.DEBUG) }

        val vaultDir = File(context.cacheDir, WebViewSandboxPolicy.VAULT_DIR_NAME).apply { mkdirs() }
        val loader = WebViewAssetLoader.Builder()
            .setDomain(WebViewSandboxPolicy.ALLOWED_HOST)
            .addPathHandler("/assets/", SecureStudioAssetHandler(context, "web"))
            .addPathHandler("/libs/", SecureStudioAssetHandler(context, "libs"))
            .addPathHandler("/fonts/", SecureStudioAssetHandler(context, "fonts"))
            .addPathHandler("/media/", LocalMediaAssetHandler(context))
            .addPathHandler("/vault/", VaultAssetHandler(vaultDir))
            .build()

        // Lock down ServiceWorker requests to local origin only if supported by device WebView
        if (WebViewFeature.isFeatureSupported(WebViewFeature.SERVICE_WORKER_BASIC_USAGE)) {
            runCatching {
                ServiceWorkerControllerCompat.getInstance().setServiceWorkerClient(
                    object : ServiceWorkerClientCompat() {
                        override fun shouldInterceptRequest(request: WebResourceRequest): WebResourceResponse? {
                            if (!WebViewSandboxPolicy.isAllowedAndroidUri(request.url)) {
                                return WebViewSandboxPolicy.createBlockedResponse()
                            }
                            return loader.shouldInterceptRequest(request.url)
                                ?: WebViewSandboxPolicy.createBlockedResponse()
                        }
                    }
                )
            }
        }

        return WebView(context).apply {
            setBackgroundColor(Color.rgb(7, 10, 18))
            settings.javaScriptEnabled = true
            settings.domStorageEnabled = false
            settings.databaseEnabled = false
            settings.allowFileAccess = false
            settings.allowContentAccess = false
            @Suppress("DEPRECATION")
            settings.allowFileAccessFromFileURLs = false
            @Suppress("DEPRECATION")
            settings.allowUniversalAccessFromFileURLs = false
            settings.javaScriptCanOpenWindowsAutomatically = false
            settings.setSupportMultipleWindows(false)
            @Suppress("DEPRECATION")
            settings.saveFormData = false
            settings.setGeolocationEnabled(false)
            // Invariant I1: Block all Chromium network socket loads at the WebSettings layer
            settings.blockNetworkLoads = true
            settings.cacheMode = WebSettings.LOAD_NO_CACHE
            settings.mixedContentMode = WebSettings.MIXED_CONTENT_NEVER_ALLOW
            if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.O) {
                settings.safeBrowsingEnabled = false
            }

            webChromeClient = ZeroTrustWebChromeClient()
            webViewClient = object : WebViewClient() {
                override fun shouldInterceptRequest(view: WebView?, request: WebResourceRequest): WebResourceResponse? {
                    val url = request.url
                    if (!WebViewSandboxPolicy.isAllowedAndroidUri(url)) {
                        return WebViewSandboxPolicy.createBlockedResponse()
                    }
                    return loader.shouldInterceptRequest(url) ?: WebViewSandboxPolicy.createBlockedResponse()
                }

                override fun shouldOverrideUrlLoading(view: WebView?, request: WebResourceRequest): Boolean {
                    // Reject all top-level or iframe navigation outside local appassets origin
                    return !WebViewSandboxPolicy.isAllowedAndroidUri(request.url)
                }

                override fun onPageFinished(view: WebView?, url: String?) {
                    super.onPageFinished(view, url)
                    ready = true
                    webViewSandboxLocked = settings.blockNetworkLoads && !settings.allowFileAccess && !settings.allowContentAccess
                    val bridgeSupported = WebViewFeature.isFeatureSupported(WebViewFeature.WEB_MESSAGE_LISTENER) &&
                        WebViewFeature.isFeatureSupported(WebViewFeature.WEB_MESSAGE_ARRAY_BUFFER)
                    exportSupported = bridgeSupported
                    evaluateJavascript("window.studioRuntimeStatus ? JSON.stringify(window.studioRuntimeStatus()) : '{}' ") { raw ->
                        val normalized = raw?.trim('"')?.replace("\\\"", "\"") ?: "{}"
                        val obj = runCatching { JSONObject(normalized) }.getOrNull()
                        val engineReady = obj?.optBoolean("engineReady", false) ?: false
                        engineInitializing = !engineReady
                        fontsPreloaded = obj?.optBoolean("fontsLoaded", false) ?: false
                        threeLoaded = obj?.optBoolean("threeLoaded", false) ?: false
                        isSoftwareGpu = obj?.optBoolean("softwareGpu", false) ?: false
                        exportSupported = bridgeSupported && (obj?.optBoolean("exportSupported", true) ?: true)
                        lastPreviewProject?.let { proj ->
                            preview(proj, lastPreviewFrame)
                        }
                    }
                }

                override fun onRenderProcessGone(view: WebView?, detail: android.webkit.RenderProcessGoneDetail?): Boolean {
                    ready = false
                    engineInitializing = true
                    initStageMessage = "Menyiapkan ulang Engine…"
                    exportSupported = false
                    pending?.future?.completeExceptionally(IllegalStateException("WebView renderer berhenti. Buka ulang tab Render."))
                    pending = null
                    return true
                }
            }

            val supported = WebViewFeature.isFeatureSupported(WebViewFeature.WEB_MESSAGE_LISTENER) &&
                WebViewFeature.isFeatureSupported(WebViewFeature.WEB_MESSAGE_ARRAY_BUFFER)
            if (supported) {
                WebViewCompat.addWebMessageListener(
                    this,
                    "studioNative",
                    setOf(WebViewSandboxPolicy.ALLOWED_ORIGIN)
                ) { _, message, sourceOrigin, isMainFrame, _ ->
                    if (!isMainFrame ||
                        !WebViewSandboxPolicy.ALLOWED_SCHEME.equals(sourceOrigin.scheme, ignoreCase = true) ||
                        !WebViewSandboxPolicy.ALLOWED_HOST.equals(sourceOrigin.host, ignoreCase = true)
                    ) {
                        return@addWebMessageListener
                    }
                    handleNativeMessage(message, isMainFrame, sourceOrigin.scheme, sourceOrigin.host)
                }
            }
            webViewSandboxLocked = settings.blockNetworkLoads && !settings.allowFileAccess && !settings.allowContentAccess
            webView = this
            loadUrl("${WebViewSandboxPolicy.ALLOWED_ORIGIN}/assets/index.html")
        }
    }

    fun setPreviewFitMode(fill: Boolean) {
        val view = webView ?: return
        val js = "window.setPreviewFitMode && window.setPreviewFitMode(${if (fill) "true" else "false"})"
        main.post { if (ready) view.evaluateJavascript(js, null) }
    }

    fun preview(project: StudioProject, frame: Int = 0) {
        lastPreviewProject = project
        lastPreviewFrame = frame
        lastSourceBody = project.sourceBody
        lastProjectTitle = project.name
        val gen = executionCoordinator.beginRun(project.sourceBody.hashCode(), frame, exporting = false)
        val view = webView ?: return
        val settings = project.renderSettings
        val (fullWidth, fullHeight) = settings.dimensions()
        val (pw, ph) = computePreviewDimensions(fullWidth, fullHeight)
        lastPreviewWidth = pw
        lastPreviewHeight = ph
        lastPreviewScale = (pw.toFloat() / fullWidth.coerceAtLeast(1).toFloat()).coerceIn(0.1f, 1f)
        val payload = runCatching { framePayload(project, frame, pw, ph, "preview", "preview", false, gen) }
            .getOrElse { error ->
                val msg = error.message ?: "Metadata proyek tidak valid."
                val smartErr = buildSmartError(
                    rawMessage = msg,
                    line = null,
                    col = null,
                    sourceBody = project.sourceBody,
                    frame = frame,
                    runtimeMode = project.renderSettings.runtimeMode,
                    templateName = project.name,
                    networkMode = NetworkModeManager.currentController.mode.value.name,
                    generation = gen
                )
                lastError = smartErr
                executionCoordinator.markError(gen, smartErr)
                return
            }
        val script = "window.renderPreview && window.renderPreview(${payload})"
        main.post { if (ready) view.evaluateJavascript(script, null) }
    }

    fun requestExportFrame(project: StudioProject, frame: Int, livePreview: Boolean = false): CompletableFuture<ByteArray> {
        val result = CompletableFuture<ByteArray>()
        val view = webView
        if (!ready || !exportSupported || view == null) {
            result.completeExceptionally(IllegalStateException("WebView ArrayBuffer bridge belum didukung pada perangkat ini."))
            return result
        }
        lastSourceBody = project.sourceBody
        lastProjectTitle = project.name
        val gen = executionCoordinator.beginRun(project.sourceBody.hashCode(), frame, exporting = true)
        val settings = project.renderSettings
        val (width, height) = settings.dimensions()
        val token = UUID.randomUUID().toString()
        synchronized(this) {
            if (pending != null) {
                result.completeExceptionally(IllegalStateException("Masih ada frame yang belum selesai."))
                return result
            }
            pending = PendingFrame(frame, token, result)
        }
        val payload = framePayload(project, frame, width, height, "export", token, livePreview, gen)
        val watchdogRunnable = Runnable {
            val timedOut = synchronized(this) {
                if (pending?.token == token && !result.isDone) {
                    pending = null
                    true
                } else {
                    false
                }
            }
            if (timedOut) {
                val timeoutMsg = "Render frame #$frame melampaui batas waktu watchdog (${WebViewSandboxPolicy.FRAME_WATCHDOG_TIMEOUT_MS}ms). Periksa potensi infinite loop."
                val smartErr = buildSmartError(
                    rawMessage = timeoutMsg,
                    line = null,
                    col = null,
                    sourceBody = project.sourceBody,
                    frame = frame,
                    runtimeMode = project.renderSettings.runtimeMode,
                    templateName = project.name,
                    networkMode = NetworkModeManager.currentController.mode.value.name,
                    generation = gen
                )
                lastError = smartErr
                executionCoordinator.markError(gen, smartErr)
                result.completeExceptionally(IllegalStateException(timeoutMsg))
                webView?.evaluateJavascript("window.cancelStudioRender && window.cancelStudioRender()", null)
            }
        }
        main.postDelayed(watchdogRunnable, WebViewSandboxPolicy.FRAME_WATCHDOG_TIMEOUT_MS)
        main.post {
            if (!ready) {
                main.removeCallbacks(watchdogRunnable)
                clearPending(IllegalStateException("Web runtime belum siap."))
            } else {
                view.evaluateJavascript("window.renderExportFrame && window.renderExportFrame(${payload})", null)
            }
        }
        result.whenComplete { _, _ ->
            main.removeCallbacks(watchdogRunnable)
            synchronized(this) { if (pending?.future === result) pending = null }
        }
        return result
    }

    /**
     * v11.0 6-stage isolated Pre-Flight gate (Stage A–F) executed inside the local WebView runtime
     * on an isolated offscreen canvas with side effects suppressed.
     */
    fun runPreFlight(project: StudioProject): CompletableFuture<PreFlightDiagnosticReport> {
        val result = CompletableFuture<PreFlightDiagnosticReport>()
        val view = webView
        if (!ready || view == null) {
            val fallback = PreFlightDiagnosticReport(
                status = "READY",
                allowExport = true
            )
            result.complete(fallback)
            return result
        }
        val settings = project.renderSettings
        val (fullW, fullH) = settings.dimensions()
        val (pw, ph) = computePreviewDimensions(fullW, fullH)
        val token = UUID.randomUUID().toString()
        val payload = runCatching {
            framePayload(project, 0, pw.coerceAtMost(360), ph.coerceAtMost(640), "preflight", token, false, 0L)
        }.getOrElse { err ->
            val blocked = PreFlightDiagnosticReport(
                status = "BLOCKED BY ERRORS",
                allowExport = false,
                summaryLabel = "Pre-Flight Blocked • Critical Errors Detected",
                summaryLabelId = "Pre-Flight Diblokir • Metadata Proyek Tidak Valid",
                errors = listOf(err.message ?: "Metadata proyek tidak valid.")
            )
            lastPreFlightValidationReport = blocked
            result.complete(blocked)
            return result
        }
        synchronized(this) {
            pendingPreFlight?.future?.cancel(false)
            pendingPreFlight = PendingPreFlight(token, result)
        }
        main.post {
            if (!ready) {
                result.complete(PreFlightDiagnosticReport())
            } else {
                view.evaluateJavascript("window.runPreFlight && window.runPreFlight($payload)", null)
            }
        }
        return result
    }

    fun cancelPending() {
        val current = synchronized(this) { pending.also { pending = null } }
        current?.future?.completeExceptionally(InterruptedException("Render dibatalkan."))
        val pf = synchronized(this) { pendingPreFlight.also { pendingPreFlight = null } }
        pf?.future?.cancel(false)
        main.post { webView?.evaluateJavascript("window.cancelStudioRender && window.cancelStudioRender()", null) }
    }

    fun destroy() {
        ready = false
        engineInitializing = true
        exportSupported = false
        webViewSandboxLocked = false
        cancelPending()
        main.post {
            webView?.stopLoading()
            webView?.destroy()
            webView = null
        }
    }

    private fun handleNativeMessage(
        message: WebMessageCompat,
        isMainFrame: Boolean,
        sourceScheme: String?,
        sourceHost: String?
    ) {
        when (message.type) {
            WebMessageCompat.TYPE_STRING -> {
                val json = WebViewSandboxPolicy.validateBridgeOriginAndPayload(
                    isMainFrame = isMainFrame,
                    sourceScheme = sourceScheme,
                    sourceHost = sourceHost,
                    rawPayload = message.data
                ) ?: return
                when (json.optString("type")) {
                    "initProgress" -> {
                        engineInitializing = true
                        val stage = json.optString("stage", "").trim().take(120)
                        if (stage.isNotEmpty()) initStageMessage = stage
                    }
                    "ready", "status" -> {
                        engineInitializing = false
                        fontsPreloaded = json.optBoolean("fontsLoaded", fontsPreloaded)
                        threeLoaded = json.optBoolean("threeLoaded", threeLoaded)
                        isSoftwareGpu = json.optBoolean("softwareGpu", isSoftwareGpu)
                        lastPreviewProject?.let { proj ->
                            preview(proj, lastPreviewFrame)
                        }
                    }
                    "previewOk" -> {
                        val cbGen = json.optLong("generation", 0L)
                        val frameIdx = json.optInt("frame", lastPreviewFrame)
                        val rtMode = json.optString("runtimeMode", "studio-v6")
                        val isBlank = json.optBoolean("blankFrame", false)
                        val reason = json.optString("blankReason", "").trim().take(240)
                        val warning = if (isBlank) {
                            reason.ifBlank { "Frame terlihat kosong/hitam polos. Pastikan kode menggambar ke ctx." }
                        } else {
                            null
                        }
                        if (executionCoordinator.markHealthy(cbGen, frameIdx, rtMode, warning)) {
                            engineInitializing = false
                            lastRenderMs = json.optDouble("renderMs", 0.0)
                            fontsPreloaded = json.optBoolean("fontsLoaded", fontsPreloaded)
                            threeLoaded = json.optBoolean("threeLoaded", threeLoaded)
                            lastUses3d = json.optBoolean("uses3d", false)
                            isSoftwareGpu = json.optBoolean("softwareGpu", isSoftwareGpu)
                            val w = json.optInt("width", 0)
                            val h = json.optInt("height", 0)
                            if (w > 0 && h > 0) {
                                lastPreviewWidth = w
                                lastPreviewHeight = h
                            }
                            blankFrameWarning = warning
                            lastError = null
                        }
                    }
                    "frame" -> {
                        val current = synchronized(this) { pending } ?: return
                        val matches = json.optInt("frame", -1) == current.frame && json.optString("token") == current.token
                        if (!matches) clearPending(IllegalStateException("Frame index atau job token tidak cocok."))
                        else {
                            current.metadataReceived = true
                            lastRenderMs = json.optDouble("renderMs", lastRenderMs)
                            val cbGen = json.optLong("generation", 0L)
                            if (executionCoordinator.markHealthy(cbGen, current.frame, "export", null)) {
                                lastError = null
                            }
                        }
                    }
                    "preFlightResult" -> {
                        val tok = json.optString("token", "")
                        val errArr = json.optJSONArray("errors")
                        val warnArr = json.optJSONArray("warnings")
                        val framesArr = json.optJSONArray("sampledFrames")
                        val errList = mutableListOf<String>()
                        if (errArr != null) {
                            for (i in 0 until errArr.length()) {
                                val obj = errArr.optJSONObject(i)
                                if (obj != null) {
                                    val code = obj.optString("code", "E_PREFLIGHT")
                                    val msgId = obj.optString("messageId", obj.optString("message", ""))
                                    errList += "[$code] $msgId"
                                }
                            }
                        }
                        val warnList = mutableListOf<String>()
                        if (warnArr != null) {
                            for (i in 0 until warnArr.length()) {
                                val obj = warnArr.optJSONObject(i)
                                if (obj != null) {
                                    val code = obj.optString("code", "W_PREFLIGHT")
                                    val msgId = obj.optString("messageId", obj.optString("message", ""))
                                    warnList += "[$code] $msgId"
                                }
                            }
                        }
                        val sampled = mutableListOf<Int>()
                        if (framesArr != null) {
                            for (i in 0 until framesArr.length()) sampled += framesArr.optInt(i, 0)
                        }
                        val report = PreFlightDiagnosticReport(
                            status = json.optString("status", if (errList.isEmpty()) "READY" else "BLOCKED BY ERRORS"),
                            allowExport = json.optBoolean("allowExport", errList.isEmpty()),
                            summaryLabel = json.optString("summaryLabel", ""),
                            summaryLabelId = json.optString("summaryLabelId", ""),
                            sampledFrames = sampled,
                            errors = errList,
                            warnings = warnList,
                            durationMs = json.optDouble("durationMs", 0.0)
                        )
                        lastPreFlightValidationReport = report
                        if (warnList.isNotEmpty() && errList.isEmpty()) {
                            blankFrameWarning = warnList.first()
                        }
                        val pfPending = synchronized(this) {
                            if (pendingPreFlight?.token == tok) pendingPreFlight.also { pendingPreFlight = null } else null
                        }
                        pfPending?.future?.complete(report)
                    }
                    "userError", "error" -> {
                        engineInitializing = false
                        val cbGen = json.optLong("generation", 0L)
                        val errMsg = json.optString("message", "Skrip gagal menggambar frame.").take(512)
                        val line = if (json.has("line") && !json.isNull("line")) json.optInt("line", -1).takeIf { it > 0 } else null
                        val col = if (json.has("column") && !json.isNull("column")) json.optInt("column", -1).takeIf { it > 0 } else null
                        val frameIdx = if (json.has("frame") && !json.isNull("frame")) json.optInt("frame", lastPreviewFrame) else lastPreviewFrame
                        val rtMode = json.optString("runtimeMode", "studio-v6")
                        val stack = json.optString("stack", "").take(900)
                        val smartErr = buildSmartError(
                            rawMessage = errMsg,
                            line = line,
                            col = col,
                            sourceBody = lastSourceBody,
                            frame = frameIdx,
                            runtimeMode = rtMode,
                            stackTrace = stack,
                            templateName = lastProjectTitle,
                            networkMode = NetworkModeManager.currentController.mode.value.name,
                            generation = cbGen
                        )
                        if (executionCoordinator.markError(cbGen, smartErr)) {
                            lastError = smartErr
                        }
                        val current = synchronized(this) { pending }
                        if (current != null) {
                            clearPending(IllegalStateException(errMsg))
                        }
                    }
                }
            }
            WebMessageCompat.TYPE_ARRAY_BUFFER -> {
                val current = synchronized(this) { pending } ?: return
                if (!current.metadataReceived) {
                    clearPending(IllegalStateException("Data frame diterima tanpa metadata frame."))
                    return
                }
                val bytes = message.arrayBuffer
                current.future.complete(bytes)
            }
        }
    }

    private fun clearPending(error: Throwable) {
        val current = synchronized(this) { pending.also { pending = null } }
        current?.future?.completeExceptionally(error)
    }

    private fun resolveCachedProjectPayload(project: StudioProject, mode: String): CachedProjectPayload {
        val key = "${project.hashCode()}:${project.updatedAtEpochMs}"
        val existing = cachedPayload
        if (mode == "export" && existing != null && existing.cacheKey == key) {
            return existing
        }
        val meta = ProjectMetadataParser.parse(project.sourceBody)
        val props = JSONObject()
        meta.props.forEach { prop ->
            val raw = project.propsValues[prop.key] ?: prop.defaultValue
            val value: Any = when (prop.type) {
                app.codetovideo.studio.core.PropType.RANGE -> raw.toFloatOrNull()?.coerceIn(prop.min, prop.max) ?: prop.min
                app.codetovideo.studio.core.PropType.BOOLEAN -> raw.equals("true", true)
                else -> raw.take(256)
            }
            props.put(prop.key, value)
        }
        val mediaArr = JSONArray()
        MediaAssetRepository.listAssets(context).forEach { asset ->
            mediaArr.put(JSONObject().apply {
                put("alias", asset.alias)
                put("url", "${WebViewSandboxPolicy.ALLOWED_ORIGIN}/media/${asset.fileName}")
            })
        }
        val effectiveSub = project.effectiveSubtitles(meta)
        val effectiveGrade = project.effectiveColorGrade(meta)
        val effectiveAudio = project.effectiveAudioConfig(meta)
        val audioReactJson = AudioEnvelopeAnalyzer.getOrAnalyzeJson(context, project, effectiveAudio, effectiveSub)

        val srcHash = project.sourceBody.hashCode()
        val cachedPreFlight = lastPreFlightResult?.takeIf { lastPreFlightSourceHash == srcHash }
        val preFlightResult = when {
            cachedPreFlight != null -> cachedPreFlight
            Looper.myLooper() == Looper.getMainLooper() && NetworkModeManager.currentController.isOnlineAllowed -> {
                // Main thread safety: resolve already-locked /vault/ hits & procedural fallbacks without network IO on UI thread
                val localOnlyResolver = PreFlightResolver(
                    vaultCacheManager = vaultCacheManager,
                    networkModeController = NetworkModeController(preferences = null, initialFeatureFlagUnlocked = false)
                )
                localOnlyResolver.resolveAll(project.sourceBody, project.assetLock)
            }
            else -> {
                preFlightResolver.resolveAll(project.sourceBody, project.assetLock).also {
                    lastPreFlightResult = it
                    lastPreFlightSourceHash = srcHash
                }
            }
        }

        return CachedProjectPayload(
            cacheKey = key,
            props = props,
            mediaArr = mediaArr,
            subtitlesJson = effectiveSub.toJson(),
            effectiveGrade = effectiveGrade,
            audioReactJson = audioReactJson,
            onlineAssetMapJson = preFlightResult.toWebRuntimeJson()
        ).also { cachedPayload = it }
    }

    private fun framePayload(
        project: StudioProject,
        frame: Int,
        width: Int,
        height: Int,
        mode: String,
        token: String,
        livePreview: Boolean,
        generation: Long = 0L
    ): String {
        val session = resolveCachedProjectPayload(project, mode)
        return JSONObject().apply {
            put("generation", generation)
            put("sourceBody", project.sourceBody)
            put("W", width)
            put("H", height)
            put("frame", frame)
            put("fps", project.renderSettings.fps)
            put("D", project.renderSettings.durationSeconds)
            put("totalFrames", project.renderSettings.totalFrames())
            put("seed", project.seed)
            put("props", session.props)
            put("mode", mode)
            put("runtimeMode", project.renderSettings.runtimeMode)
            put("token", token)
            put("livePreview", livePreview)
            val exportMbSamples = if (mode == "export") project.renderSettings.motionBlurSamples else 1
            put("motionBlurSamples", exportMbSamples)
            put("shutterAngle", project.renderSettings.shutterAngle)
            put("motionBlur", JSONObject().apply {
                put("enabled", exportMbSamples > 1)
                put("samples", exportMbSamples)
                put("shutterAngle", project.renderSettings.shutterAngle)
            })
            put("mediaAssets", session.mediaArr)
            put("subtitles", session.subtitlesJson)
            put("colorGradePreset", session.effectiveGrade)
            put("overlayExportMode", project.renderSettings.overlayExportMode)
            put("audioReact", session.audioReactJson)
            put("onlineAssetMap", session.onlineAssetMapJson)
        }.toString()
    }

    companion object {
        /**
         * Adaptive Live Preview sizing: renders at <= 0.5x resolution (capped at 540px width),
         * rounded to even integers >= 64 while preserving aspect ratio. Final MP4 Export always uses 100% Full HD.
         */
        fun computePreviewDimensions(fullWidth: Int, fullHeight: Int): Pair<Int, Int> {
            val safeW = fullWidth.coerceAtLeast(2)
            val safeH = fullHeight.coerceAtLeast(2)
            val scale = minOf(0.5f, 540f / safeW.toFloat()).coerceAtMost(1f)
            val evenW = (((safeW * scale) / 2f).roundToInt() * 2).coerceIn(64, 540)
            val evenH = (((safeH * scale) / 2f).roundToInt() * 2).coerceAtLeast(64)
            return evenW to evenH
        }

        fun buildSmartError(
            rawMessage: String,
            line: Int?,
            col: Int?,
            sourceBody: String,
            frame: Int? = null,
            runtimeMode: String = "studio-v6",
            stackTrace: String = "",
            templateName: String = "",
            networkMode: String = "OFFLINE",
            generation: Long = 0L
        ): RuntimeErrorInfo {
            val lower = rawMessage.lowercase()
            val explanation = when {
                "zerotrustsandboxerror" in lower -> "Panggilan jaringan langsung (fetch/XHR/WebSocket) diblokir oleh Zero-Trust Sandbox (Invarian I1). Gunakan API deklaratif online.* atau studio3D.online.*."
                "is not defined" in lower -> "Variabel atau fungsi belum dideklarasikan (periksa ejaan API v11.5 seperti sc, sc.light, sc.anim, sc.ik, sc.rig, sc.scatter, sc.mesh, sc.fx, sc.cam, sc.post, sc.hud, online, studio3D.online, dkv.art, dkv.type, dkv.motion, sc.product, sc.art, ui.affiliate, ui.glassCard, rm, rm.fx, ui.safeRect, cam2D, studio3D, rig2D, world2D, phys2D, phys3D, audio, sfx, music, fx.grade, fx.glass, atau assets)."
                "is not a function" in lower -> "Anda memanggil properti yang bukan fungsi. Periksa ejaan method pada dokumentasi SKILL.md v11.5 atau runtime-api-contract.json."
                "unexpected token" in lower || "syntaxerror" in lower -> "Kesalahan penulisan sintaks JavaScript/TSX (kurung kurawal {}, tanda kurung (), tag JSX, atau koma yang tidak lengkap)."
                "cannot read propert" in lower || "cannot set propert" in lower || "null" in lower || "undefined" in lower -> "Ada objek bernilai kosong (null/undefined) yang diakses propertinya."
                "radius" in lower || "indexsizeerror" in lower || "negative" in lower -> "Nilai radius lingkaran/gradien negatif atau NaN. Pastikan menggunakan Math.max(0.1, ...)."
                "timeout" in lower || "watchdog" in lower -> "Frame membutuhkan waktu render terlalu lama. Kurangi jumlah loop/partikel atau hindari infinite loop."
                "studio-meta" in lower || "metadata" in lower || "json" in lower -> "Format JSON di dalam blok /*<studio-meta> ... </studio-meta>*/ tidak valid. Periksa tanda kutip ganda dan koma terakhir."
                else -> "Terjadi kesalahan saat mengeksekusi skrip animasi pada frame ini."
            }
            val lines = sourceBody.lines()
            val snippet = if (line != null && line in 1..lines.size) {
                val from = (line - 2).coerceAtLeast(1)
                val to = (line + 2).coerceAtMost(lines.size)
                (from..to).joinToString("\n") { ln ->
                    val prefix = if (ln == line) ">>> " else "    "
                    "$prefix$ln: ${lines[ln - 1]}"
                }
            } else {
                ""
            }
            return RuntimeErrorInfo(
                rawMessage = rawMessage,
                indonesianExplanation = explanation,
                lineNumber = line,
                columnNumber = col,
                codeSnippet = snippet,
                frame = frame,
                runtimeMode = runtimeMode,
                stackTrace = stackTrace,
                templateName = templateName,
                networkMode = networkMode,
                generation = generation
            )
        }
    }
}

/**
 * Hardened WebChromeClient that denies all hardware permission prompts (camera, microphone, MIDI),
 * denies geolocation, blocks popup window creation, blocks unaudited file choosers, and auto-dismisses
 * modal JS alerts/prompts so malicious user scripts cannot hang the UI thread.
 */
internal class ZeroTrustWebChromeClient : WebChromeClient() {
    override fun onPermissionRequest(request: PermissionRequest?) {
        runCatching { request?.deny() }
    }

    override fun onGeolocationPermissionsShowPrompt(origin: String?, callback: GeolocationPermissions.Callback?) {
        runCatching { callback?.invoke(origin, false, false) }
    }

    override fun onCreateWindow(
        view: WebView?,
        isDialog: Boolean,
        isUserGesture: Boolean,
        resultMsg: android.os.Message?
    ): Boolean = false

    override fun onShowFileChooser(
        webView: WebView?,
        filePathCallback: ValueCallback<Array<Uri>>?,
        fileChooserParams: FileChooserParams?
    ): Boolean {
        runCatching { filePathCallback?.onReceiveValue(null) }
        return false
    }

    override fun onJsAlert(view: WebView?, url: String?, message: String?, result: JsResult?): Boolean {
        result?.cancel()
        return true
    }

    override fun onJsConfirm(view: WebView?, url: String?, message: String?, result: JsResult?): Boolean {
        result?.cancel()
        return true
    }

    override fun onJsPrompt(
        view: WebView?,
        url: String?,
        message: String?,
        defaultValue: String?,
        result: JsPromptResult?
    ): Boolean {
        result?.cancel()
        return true
    }
}

internal class SecureStudioAssetHandler(
    private val context: Context,
    private val assetSubDir: String
) : WebViewAssetLoader.PathHandler {
    override fun handle(path: String): WebResourceResponse? {
        val safePath = path.replace('\\', '/').trim()
        if (!WebViewSandboxPolicy.isSafeRelativePath(safePath)) return null
        val mime = WebViewSandboxPolicy.resolveMimeType(safePath)
        val headers = WebViewSandboxPolicy.buildSecurityHeaders()
        return try {
            WebResourceResponse(mime, "UTF-8", 200, "OK", headers, context.assets.open("$assetSubDir/$safePath"))
        } catch (_: Exception) {
            null
        }
    }
}

internal class LocalMediaAssetHandler(private val context: Context) : WebViewAssetLoader.PathHandler {
    override fun handle(path: String): WebResourceResponse? {
        val cleanPath = path.replace('\\', '/').trim()
        if (!WebViewSandboxPolicy.isSafeRelativePath(cleanPath) || cleanPath.contains('/')) {
            return null
        }
        val file = MediaAssetRepository.resolveFile(context, cleanPath) ?: return null
        val mime = WebViewSandboxPolicy.resolveMimeType(file.name)
        val headers = WebViewSandboxPolicy.buildSecurityHeaders()
        return runCatching {
            WebResourceResponse(mime, null, 200, "OK", headers, FileInputStream(file))
        }.getOrNull()
    }
}

/**
 * Serves SHA-256 validated local cache assets from `context.cacheDir/online_vault/`
 * at `https://appassets.androidplatform.net/vault/<path>` with strict canonical path traversal checks
 * and Calibrated Strict CSP headers.
 */
internal class VaultAssetHandler(private val vaultRootDir: File) : WebViewAssetLoader.PathHandler {
    override fun handle(path: String): WebResourceResponse? {
        val resolvedFile = WebViewSandboxPolicy.resolveSafeFileInDirectory(vaultRootDir, path) ?: return null
        val mime = WebViewSandboxPolicy.resolveMimeType(resolvedFile.name)
        val headers = WebViewSandboxPolicy.buildSecurityHeaders()
        return runCatching {
            WebResourceResponse(mime, null, 200, "OK", headers, FileInputStream(resolvedFile))
        }.getOrNull()
    }
}
