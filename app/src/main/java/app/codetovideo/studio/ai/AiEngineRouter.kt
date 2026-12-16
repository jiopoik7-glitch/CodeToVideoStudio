package app.codetovideo.studio.ai

import android.content.Context
import android.graphics.Bitmap
import android.net.ConnectivityManager
import android.net.NetworkCapabilities
import android.util.Base64
import android.util.Log
import app.codetovideo.studio.net.HttpStatusException
import app.codetovideo.studio.net.SecureAssetDownloader
import app.codetovideo.studio.security.SecureKeyVault
import com.google.firebase.Firebase
import com.google.firebase.ai.GenerativeModel
import com.google.firebase.ai.ai
import com.google.firebase.ai.type.Content
import com.google.firebase.ai.type.QuotaExceededException
import com.google.firebase.ai.type.RequestTimeoutException
import com.google.firebase.ai.type.Schema
import com.google.firebase.ai.type.ServerException
import com.google.firebase.ai.type.ThinkingLevel
import com.google.firebase.ai.type.UnknownException
import com.google.firebase.ai.type.content
import com.google.firebase.ai.type.generationConfig
import com.google.firebase.ai.type.thinkingConfig
import kotlinx.coroutines.CancellationException
import kotlinx.coroutines.Dispatchers
import kotlinx.coroutines.TimeoutCancellationException
import kotlinx.coroutines.currentCoroutineContext
import kotlinx.coroutines.ensureActive
import kotlinx.coroutines.withContext
import kotlinx.coroutines.withTimeout
import org.json.JSONArray
import org.json.JSONObject
import java.io.ByteArrayOutputStream
import java.io.EOFException
import java.io.IOException
import java.net.ConnectException
import java.net.NoRouteToHostException
import java.net.SocketException
import java.net.SocketTimeoutException
import java.net.URLEncoder
import java.net.UnknownHostException

private const val ROUTER_TAG = "AiEngineRouter"
private const val PRIMARY_TIMEOUT_MS = 25_000L
private const val FALLBACK_TIMEOUT_MS = 35_000L
private const val MAX_INLINE_IMAGE_EDGE = 1024

/**
 * Dual AI Engine Provider Mode:
 * - [FIREBASE_BUILTIN]: Default zero-config Gemini via Firebase AI Logic + App Check (no login/API key).
 * - [BYOK]: Optional user-supplied Gemini or OpenRouter key stored in [SecureKeyVault].
 */
enum class AiSourceMode(val labelId: String, val badgeLabel: String) {
    FIREBASE_BUILTIN("Gemini Bawaan (Otomatis)", "Gemini Aktif"),
    BYOK("API Key Sendiri (BYOK)", "BYOK")
}

/**
 * Speed vs Intelligence model selector for built-in Gemini AI Logic.
 *
 * ThinkingLevel contract (strict):
 * - `gemini-4-hydrogen` supports LOW/MEDIUM/HIGH (MINIMAL fails with HTTP 400) -> always LOW.
 * - `gemini-3.5-flash-lite` supports MINIMAL/LOW/MEDIUM/HIGH -> always MINIMAL for low latency.
 */
enum class AiModelTier(
    val labelId: String,
    val subtitleId: String,
    val primaryModelName: String,
    val primaryThinking: ThinkingLevel,
    val fallbackModelName: String,
    val fallbackThinking: ThinkingLevel
) {
    FAST(
        labelId = "Cepat (Harian)",
        subtitleId = "Respons instan untuk revisi cepat & ide harian",
        primaryModelName = "gemini-3.5-flash-lite",
        primaryThinking = ThinkingLevel.MINIMAL,
        fallbackModelName = "gemini-4-hydrogen",
        fallbackThinking = ThinkingLevel.LOW
    ),
    SMART(
        labelId = "Cerdas (Pro/Kompleks)",
        subtitleId = "Kualitas tertinggi untuk skrip 3D/2.5D & audit visual",
        primaryModelName = "gemini-4-hydrogen",
        primaryThinking = ThinkingLevel.LOW,
        fallbackModelName = "gemini-3.5-flash-lite",
        fallbackThinking = ThinkingLevel.MINIMAL
    )
}

/**
 * Structured request routed through [AiEngineRouter].
 */
data class AiRouterRequest(
    val systemPrompt: String,
    val userPrompt: String,
    val images: List<Bitmap> = emptyList(),
    val temperature: Float = 0.52f,
    val maxOutputTokens: Int = 8192,
    val responseSchema: Schema? = null
)

/**
 * Result returned by [AiEngineRouter] with provider/model telemetry for transparent UI feedback.
 */
data class AiRouterResponse(
    val text: String,
    val sourceMode: AiSourceMode,
    val modelUsed: String,
    val usedFallbackModel: Boolean = false
)

/**
 * User-friendly Indonesian exception surfaced cleanly to Compose UI without crashing offline.
 */
class AiUserFacingException(
    message: String,
    val isOfflineOrQuota: Boolean = false,
    cause: Throwable? = null
) : IllegalStateException(message, cause)

/**
 * Dual AI Engine Router with:
 * - Default Firebase AI Logic (`Firebase.ai`) + split-timeout transient failover (`25s -> 35s`)
 * - Streaming token accumulation (`generateContentStream`) for text, code, multimodal, and structured JSON
 * - Optional BYOK fallback (`GEMINI` / `OPENROUTER` via [SecureKeyVault] + [SecureAssetDownloader])
 * - 100% offline-first safety: never touched outside explicit user AI taps; friendly Indonesian errors offline.
 */
object AiEngineRouter {

    private val TRANSIENT_HTTP_STATUS_REGEX = Regex("""\b(?:429|503|504)\b""")
    private val NON_TRANSIENT_HTTP_STATUS_REGEX = Regex("""\b(?:400|401|403)\b""")
    private val TRANSIENT_SERVER_ERROR_PHRASES = listOf(
        "unavailable",
        "overloaded",
        "high demand",
        "resource exhausted",
        "resource_exhausted",
        "quota",
        "rate limit",
        "too many requests",
        "deadline exceeded"
    )

    const val OFFLINE_OR_QUOTA_MESSAGE_ID =
        "Koneksi internet tidak tersedia atau kuota AI sedang sibuk. Render offline tetap berjalan normal, atau beralih ke mode BYOK di Pengaturan AI."

    /**
     * Routes a text, multimodal, or structured JSON inference request through the configured AI engine.
     */
    suspend fun generate(
        context: Context,
        config: AiConfig,
        request: AiRouterRequest,
        onStatus: ((String) -> Unit)? = null
    ): AiRouterResponse {
        if (!hasActiveInternetConnection(context)) {
            throw AiUserFacingException(OFFLINE_OR_QUOTA_MESSAGE_ID, isOfflineOrQuota = true)
        }

        val tempScaledBitmaps = mutableListOf<Bitmap>()
        val preparedImages = request.images.mapNotNull { bmp ->
            runCatching {
                val scaled = scaleBitmapForAi(bmp, MAX_INLINE_IMAGE_EDGE)
                if (scaled !== bmp) tempScaledBitmaps.add(scaled)
                scaled
            }.getOrNull()
        }
        val preparedRequest = request.copy(images = preparedImages)

        return try {
            when (config.sourceMode) {
                AiSourceMode.FIREBASE_BUILTIN -> {
                    if (!isFirebaseAiAvailable(context)) {
                        // Graceful CI/build fallback: if BYOK key exists, explain clearly instead of crashing
                        throw AiUserFacingException(
                            "Gemini bawaan belum aktif di build ini (google-services.json belum terpasang). Render offline tetap normal, atau aktifkan mode BYOK di Pengaturan AI.",
                            isOfflineOrQuota = false
                        )
                    }
                    executeFirebaseBuiltin(config.modelTier, preparedRequest, onStatus)
                }
                AiSourceMode.BYOK -> withContext(Dispatchers.IO) {
                    executeByok(config, preparedRequest)
                }
            }
        } finally {
            tempScaledBitmaps.forEach { tmp ->
                if (!tmp.isRecycled) runCatching { tmp.recycle() }
            }
        }
    }

    private suspend fun emitStatus(onStatus: ((String) -> Unit)?, message: String) {
        if (onStatus == null) return
        try {
            withContext(Dispatchers.Main.immediate) { onStatus(message) }
        } catch (_: Throwable) {
            onStatus(message)
        }
    }

    /**
     * Downscales a bitmap safely so multimodal payloads remain compact (< 20 MB limit).
     */
    internal fun scaleBitmapForAi(source: Bitmap, maxEdge: Int = MAX_INLINE_IMAGE_EDGE): Bitmap {
        val w = source.width.coerceAtLeast(1)
        val h = source.height.coerceAtLeast(1)
        val longest = maxOf(w, h)
        if (longest <= maxEdge) return source
        val scale = maxEdge.toFloat() / longest.toFloat()
        val dstW = (w * scale).toInt().coerceAtLeast(1)
        val dstH = (h * scale).toInt().coerceAtLeast(1)
        return Bitmap.createScaledBitmap(source, dstW, dstH, true)
    }

    internal fun isTransientServerMessage(rawMessage: String): Boolean {
        val message = rawMessage.lowercase()
        if ("app check" in message || NON_TRANSIENT_HTTP_STATUS_REGEX.containsMatchIn(message)) {
            return false
        }
        return TRANSIENT_HTTP_STATUS_REGEX.containsMatchIn(message) ||
            TRANSIENT_SERVER_ERROR_PHRASES.any { phrase -> phrase in message }
    }

    internal fun isNonTransientAuthOrClientError(e: Throwable): Boolean {
        var cur: Throwable? = e
        while (cur != null) {
            val msg = cur.message.orEmpty().lowercase()
            if (
                "app check" in msg ||
                NON_TRANSIENT_HTTP_STATUS_REGEX.containsMatchIn(msg) ||
                "permission denied" in msg ||
                "permission_denied" in msg ||
                "api key not valid" in msg ||
                "invalid argument" in msg
            ) {
                return true
            }
            cur = cur.cause
        }
        return false
    }

    internal fun isTransientAiFailure(e: Throwable): Boolean {
        if (isNonTransientAuthOrClientError(e)) {
            return false
        }
        if (e is RequestTimeoutException || e is QuotaExceededException || e is TimeoutCancellationException) {
            return true
        }
        if (e is ServerException) {
            return isTransientServerMessage(e.message.orEmpty())
        }
        // Firebase AI SDK wraps Ktor streaming timeouts, HTTP/2 stream resets, EOFs,
        // and transient transport/chunk failures inside UnknownException("Something unexpected happened.").
        if (e is UnknownException) {
            return true
        }
        var cur: Throwable? = e
        while (cur != null) {
            if (
                cur is RequestTimeoutException ||
                cur is QuotaExceededException ||
                cur is TimeoutCancellationException ||
                cur is SocketTimeoutException ||
                cur is EOFException ||
                cur is SocketException
            ) {
                return true
            }
            val simpleName = cur::class.java.simpleName.lowercase()
            if ("timeout" in simpleName || "streamreset" in simpleName || "closedreceivechannel" in simpleName) {
                return true
            }
            cur = cur.cause
        }
        return false
    }

    internal fun isNetworkConnectivityError(e: Throwable): Boolean {
        var cur: Throwable? = e
        while (cur != null) {
            if (
                cur is UnknownHostException ||
                cur is ConnectException ||
                cur is NoRouteToHostException
            ) {
                return true
            }
            val msg = cur.message.orEmpty().lowercase()
            if (
                "unable to resolve host" in msg ||
                "failed to connect" in msg ||
                "network is unreachable" in msg ||
                "no address associated" in msg
            ) {
                return true
            }
            cur = cur.cause
        }
        return false
    }

    private fun rootCauseSummary(e: Throwable): String {
        var leaf: Throwable = e
        var depth = 0
        while (leaf.cause != null && leaf.cause !== leaf && depth < 6) {
            leaf = leaf.cause!!
            depth++
        }
        val leafMsg = leaf.message.orEmpty().trim()
        return if (leaf !== e) {
            "${leaf::class.java.simpleName}${if (leafMsg.isNotBlank()) ": $leafMsg" else ""}"
        } else {
            leafMsg.ifBlank { e::class.java.simpleName }
        }
    }

    private fun hasActiveInternetConnection(context: Context): Boolean {
        return runCatching {
            val cm = context.getSystemService(Context.CONNECTIVITY_SERVICE) as? ConnectivityManager
                ?: return true
            val active = cm.activeNetwork ?: return false
            val caps = cm.getNetworkCapabilities(active) ?: return false
            caps.hasCapability(NetworkCapabilities.NET_CAPABILITY_INTERNET)
        }.getOrDefault(true)
    }

    private fun createFirebaseModel(
        modelName: String,
        level: ThinkingLevel,
        request: AiRouterRequest
    ): GenerativeModel {
        val sysContent: Content? = request.systemPrompt.takeIf { it.isNotBlank() }?.let { sys ->
            content { text(sys) }
        }
        val genCfg = generationConfig {
            temperature = request.temperature
            maxOutputTokens = request.maxOutputTokens
            thinkingConfig = thinkingConfig {
                thinkingLevel = level
            }
            if (request.responseSchema != null) {
                responseMimeType = "application/json"
                responseSchema = request.responseSchema
            }
        }
        return Firebase.ai.generativeModel(
            modelName = modelName,
            generationConfig = genCfg,
            systemInstruction = sysContent
        )
    }

    private fun buildFirebasePromptContent(request: AiRouterRequest): Content = content {
        request.images.forEach { bmp ->
            image(bmp)
        }
        text(request.userPrompt)
    }

    private suspend fun collectStreamedText(model: GenerativeModel, promptContent: Content): String {
        val buffer = StringBuilder()
        try {
            model.generateContentStream(promptContent).collect { chunk ->
                val delta = chunk.text
                if (!delta.isNullOrEmpty()) {
                    buffer.append(delta)
                }
            }
            return buffer.toString()
        } catch (e: CancellationException) {
            throw e
        } catch (e: UnknownException) {
            // If SSE streaming was interrupted by a transport/chunk glitch before receiving text
            // (and is NOT an App Check / 400 / 403 error), retry once via unary generateContent.
            if (buffer.isEmpty() && !isNonTransientAuthOrClientError(e) && !isNetworkConnectivityError(e)) {
                currentCoroutineContext().ensureActive()
                Log.w(
                    ROUTER_TAG,
                    "generateContentStream threw UnknownException (${rootCauseSummary(e)}); retrying unary generateContent",
                    e
                )
                return model.generateContent(promptContent).text.orEmpty()
            }
            throw e
        }
    }

    private suspend fun executeFirebaseBuiltin(
        tier: AiModelTier,
        request: AiRouterRequest,
        onStatus: ((String) -> Unit)?
    ): AiRouterResponse {
        val promptContent = buildFirebasePromptContent(request)

        // Lazily construct primary and fallback models with identical systemInstruction & schema
        val primaryModel by lazy {
            createFirebaseModel(tier.primaryModelName, tier.primaryThinking, request)
        }
        val fallbackModel by lazy {
            createFirebaseModel(tier.fallbackModelName, tier.fallbackThinking, request)
        }

        val primaryResult: String? = try {
            withTimeout(PRIMARY_TIMEOUT_MS) {
                collectStreamedText(primaryModel, promptContent)
            }
        } catch (e: TimeoutCancellationException) {
            currentCoroutineContext().ensureActive()
            Log.w(ROUTER_TAG, "Primary model (${tier.primaryModelName}) timed out after ${PRIMARY_TIMEOUT_MS}ms; failing over to ${tier.fallbackModelName}", e)
            emitStatus(onStatus, "Model utama sibuk, beralih cepat ke model cadangan...")
            null
        } catch (e: CancellationException) {
            throw e
        } catch (e: Exception) {
            if (isNetworkConnectivityError(e)) {
                Log.e(ROUTER_TAG, "Network connectivity error during Firebase AI call", e)
                throw AiUserFacingException(OFFLINE_OR_QUOTA_MESSAGE_ID, isOfflineOrQuota = true, cause = e)
            }
            if (!isTransientAiFailure(e)) {
                Log.e(ROUTER_TAG, "Non-transient Firebase AI error (${tier.primaryModelName})", e)
                throw mapFirebaseException(e)
            }
            Log.w(ROUTER_TAG, "Primary model (${tier.primaryModelName}) hit transient error; failing over to ${tier.fallbackModelName}", e)
            emitStatus(onStatus, "Kuota/server utama sibuk, beralih ke model cadangan...")
            null
        }

        if (!primaryResult.isNullOrBlank()) {
            return AiRouterResponse(
                text = primaryResult,
                sourceMode = AiSourceMode.FIREBASE_BUILTIN,
                modelUsed = tier.primaryModelName,
                usedFallbackModel = false
            )
        }

        return try {
            val fallbackText = withTimeout(FALLBACK_TIMEOUT_MS) {
                collectStreamedText(fallbackModel, promptContent)
            }
            if (fallbackText.isBlank()) {
                throw AiUserFacingException("Gemini mengembalikan respons kosong. Coba ulangi permintaanmu.")
            }
            AiRouterResponse(
                text = fallbackText,
                sourceMode = AiSourceMode.FIREBASE_BUILTIN,
                modelUsed = tier.fallbackModelName,
                usedFallbackModel = true
            )
        } catch (e: TimeoutCancellationException) {
            Log.e(ROUTER_TAG, "Fallback model (${tier.fallbackModelName}) timed out", e)
            throw AiUserFacingException(OFFLINE_OR_QUOTA_MESSAGE_ID, isOfflineOrQuota = true, cause = e)
        } catch (e: CancellationException) {
            throw e
        } catch (e: Exception) {
            Log.e(ROUTER_TAG, "Fallback model (${tier.fallbackModelName}) failed", e)
            throw mapFirebaseException(e)
        }
    }

    private fun mapFirebaseException(e: Exception): AiUserFacingException {
        if (e is AiUserFacingException) return e
        if (isNetworkConnectivityError(e) || isTransientAiFailure(e)) {
            return AiUserFacingException(OFFLINE_OR_QUOTA_MESSAGE_ID, isOfflineOrQuota = true, cause = e)
        }
        val detail = rootCauseSummary(e)
        val lower = "${e.message.orEmpty()} $detail".lowercase()
        return when {
            "app check" in lower || "403" in lower -> AiUserFacingException(
                "Verifikasi App Check Firebase ditolak (${detail.take(140)}). Render offline tetap normal, atau beralih sementara ke mode BYOK di Pengaturan AI.",
                isOfflineOrQuota = false,
                cause = e
            )
            else -> AiUserFacingException(
                "Gemini mengalami kendala: ${detail.take(180)}",
                isOfflineOrQuota = false,
                cause = e
            )
        }
    }

    private fun bitmapToBase64Jpeg(bmp: Bitmap, quality: Int = 82): String {
        val baos = ByteArrayOutputStream()
        bmp.compress(Bitmap.CompressFormat.JPEG, quality, baos)
        return Base64.encodeToString(baos.toByteArray(), Base64.NO_WRAP)
    }

    private fun executeByok(cfg: AiConfig, request: AiRouterRequest): AiRouterResponse {
        val downloader = SecureAssetDownloader.getInstance()
        return try {
            when (cfg.provider) {
                ByokProvider.GEMINI -> {
                    val keyChars = cfg.geminiKey.trim().toCharArray()
                    if (keyChars.isEmpty()) {
                        throw AiUserFacingException("API Key Gemini belum diisi. Buka Pengaturan AI lalu tempel API Key Google AI Studio, atau beralih ke Gemini Bawaan.")
                    }
                    val modelName = cfg.geminiModel.trim().ifBlank { "gemini-2.5-flash" }
                    val modelEnc = URLEncoder.encode(modelName, "UTF-8")
                    val url = "https://generativelanguage.googleapis.com/v1beta/models/$modelEnc:generateContent"

                    val userParts = JSONArray()
                    request.images.forEach { bmp ->
                        userParts.put(
                            JSONObject().put(
                                "inlineData",
                                JSONObject()
                                    .put("mimeType", "image/jpeg")
                                    .put("data", bitmapToBase64Jpeg(bmp))
                            )
                        )
                    }
                    userParts.put(JSONObject().put("text", request.userPrompt))

                    val genCfg = JSONObject().apply {
                        put("temperature", request.temperature.toDouble())
                        put("maxOutputTokens", request.maxOutputTokens)
                        if (request.responseSchema != null) {
                            put("responseMimeType", "application/json")
                        }
                    }

                    val payload = JSONObject().apply {
                        if (request.systemPrompt.isNotBlank()) {
                            put("systemInstruction", JSONObject().put("parts", JSONArray().put(JSONObject().put("text", request.systemPrompt))))
                        }
                        put("contents", JSONArray().put(JSONObject().apply {
                            put("role", "user")
                            put("parts", userParts)
                        }))
                        put("generationConfig", genCfg)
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
                    val text = sb.toString().ifBlank {
                        throw AiUserFacingException("Gemini BYOK mengembalikan respons kosong.")
                    }
                    AiRouterResponse(text = text, sourceMode = AiSourceMode.BYOK, modelUsed = modelName)
                }

                ByokProvider.OPENROUTER -> {
                    val keyChars = cfg.openRouterKey.trim().toCharArray()
                    if (keyChars.isEmpty()) {
                        throw AiUserFacingException("API Key OpenRouter belum diisi. Buka Pengaturan AI atau beralih ke Gemini Bawaan.")
                    }
                    val modelName = cfg.openRouterModel.trim().ifBlank { "google/gemini-2.5-flash" }
                    val userContent: Any = if (request.images.isEmpty()) {
                        request.userPrompt
                    } else {
                        JSONArray().apply {
                            put(JSONObject().put("type", "text").put("text", request.userPrompt))
                            request.images.forEach { bmp ->
                                val b64 = bitmapToBase64Jpeg(bmp)
                                put(
                                    JSONObject()
                                        .put("type", "image_url")
                                        .put("image_url", JSONObject().put("url", "data:image/jpeg;base64,$b64"))
                                )
                            }
                        }
                    }
                    val payload = JSONObject().apply {
                        put("model", modelName)
                        put("temperature", request.temperature.toDouble())
                        put("messages", JSONArray().apply {
                            if (request.systemPrompt.isNotBlank()) {
                                put(JSONObject().put("role", "system").put("content", request.systemPrompt))
                            }
                            put(JSONObject().put("role", "user").put("content", userContent))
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
                    val text = json.optJSONArray("choices")
                        ?.optJSONObject(0)
                        ?.optJSONObject("message")
                        ?.optString("content")
                        .orEmpty()
                        .ifBlank { throw AiUserFacingException("OpenRouter mengembalikan respons kosong.") }
                    AiRouterResponse(text = text, sourceMode = AiSourceMode.BYOK, modelUsed = modelName)
                }
            }
        } catch (e: AiUserFacingException) {
            throw e
        } catch (e: IOException) {
            Log.e(ROUTER_TAG, "BYOK network error", e)
            throw AiUserFacingException(OFFLINE_OR_QUOTA_MESSAGE_ID, isOfflineOrQuota = true, cause = e)
        } catch (e: Exception) {
            if (isNetworkConnectivityError(e)) {
                throw AiUserFacingException(OFFLINE_OR_QUOTA_MESSAGE_ID, isOfflineOrQuota = true, cause = e)
            }
            val msg = SecureKeyVault.redactSecrets(e.message)
            if (msg.contains("429") || msg.contains("503") || msg.contains("quota", ignoreCase = true)) {
                throw AiUserFacingException(OFFLINE_OR_QUOTA_MESSAGE_ID, isOfflineOrQuota = true, cause = e)
            }
            throw AiUserFacingException(msg.ifBlank { "Permintaan AI BYOK gagal." }, cause = e)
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
