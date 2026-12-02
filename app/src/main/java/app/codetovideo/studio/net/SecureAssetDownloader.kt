package app.codetovideo.studio.net

import app.codetovideo.studio.security.AssetPayloadValidator
import app.codetovideo.studio.security.CountingInputStream
import app.codetovideo.studio.security.ExpectedAssetFormat
import app.codetovideo.studio.security.NetworkModeController
import app.codetovideo.studio.security.NetworkModeManager
import app.codetovideo.studio.security.OfflineBlockedException
import app.codetovideo.studio.security.OfflineSwitchListener
import app.codetovideo.studio.security.PayloadTooLargeException
import app.codetovideo.studio.security.SecureKeyVault
import okhttp3.Dispatcher
import okhttp3.Dns
import okhttp3.MediaType.Companion.toMediaType
import okhttp3.OkHttpClient
import okhttp3.Request
import okhttp3.RequestBody.Companion.toRequestBody
import java.io.ByteArrayInputStream
import java.io.IOException
import java.io.InputStream
import java.util.concurrent.TimeUnit
import java.util.concurrent.atomic.AtomicInteger

/**
 * Thrown when an HTTP request exceeds the maximum allowed redirect hops (2).
 */
class RedirectLimitExceededException(
    val maxHops: Int,
    message: String = "Terlalu banyak pengalihan URL (maksimal $maxHops redirect hops)."
) : SecurityException(message)

/**
 * Thrown when an upstream HTTP server returns a non-2xx response after retry handling.
 */
class HttpStatusException(
    val statusCode: Int,
    val retryAfterSeconds: Long? = null,
    override val message: String
) : IOException(message)

/**
 * Low-level HTTP response abstraction used by [SecureAssetDownloader] so unit tests can
 * deterministically simulate multi-hop redirects, header inspection, and HTTP 429 Retry-After
 * without opening real external sockets.
 */
data class RawHttpResponse(
    val statusCode: Int,
    val headers: Map<String, String>,
    val bodyStream: InputStream,
    val contentLength: Long = -1L,
    val requestHeadersSent: Map<String, String> = emptyMap()
) : AutoCloseable {
    fun header(name: String): String? {
        return headers.entries.firstOrNull { it.key.equals(name, ignoreCase = true) }?.value
    }

    override fun close() {
        runCatching { bodyStream.close() }
    }
}

/**
 * Pluggable transport layer for [SecureAssetDownloader].
 * By default backed by a hardened [OkHttpClient] with [AntiSsrfDns] and `followRedirects(false)`.
 */
interface HttpTransport {
    fun execute(
        method: String,
        url: String,
        headers: Map<String, String>,
        jsonBody: String? = null
    ): RawHttpResponse

    fun cancelAllInFlight()
}

/**
 * Production OkHttp-backed [HttpTransport] enforcing:
 * - Custom [AntiSsrfDns] blocking loopback, RFC1918, link-local, CGNAT, and metadata IPs
 * - `followRedirects(false)` and `followSslRedirects(false)`
 * - Connect timeout 8s, read timeout 15s, call timeout 25s
 * - Max 3 concurrent connections
 */
class OkHttpTransport(
    dns: Dns = AntiSsrfDns(),
    connectTimeoutSec: Long = 8L,
    readTimeoutSec: Long = 15L,
    callTimeoutSec: Long = 25L,
    maxConcurrentRequests: Int = 3
) : HttpTransport {

    val dispatcher: Dispatcher = Dispatcher().apply {
        maxRequests = maxConcurrentRequests
        maxRequestsPerHost = maxConcurrentRequests
    }

    val client: OkHttpClient = OkHttpClient.Builder()
        .dns(dns)
        .dispatcher(dispatcher)
        .followRedirects(false)
        .followSslRedirects(false)
        .connectTimeout(connectTimeoutSec, TimeUnit.SECONDS)
        .readTimeout(readTimeoutSec, TimeUnit.SECONDS)
        .callTimeout(callTimeoutSec, TimeUnit.SECONDS)
        .build()

    override fun execute(
        method: String,
        url: String,
        headers: Map<String, String>,
        jsonBody: String?
    ): RawHttpResponse {
        val builder = Request.Builder().url(url)
        headers.forEach { (k, v) -> builder.header(k, v) }
        if (method.equals("POST", ignoreCase = true)) {
            val body = (jsonBody ?: "{}").toRequestBody("application/json; charset=UTF-8".toMediaType())
            builder.post(body)
        } else {
            builder.get()
        }
        val response = client.newCall(builder.build()).execute()
        val responseHeaders = LinkedHashMap<String, String>()
        for (name in response.headers.names()) {
            responseHeaders[name] = response.header(name).orEmpty()
        }
        val body = response.body
        val stream = body?.byteStream() ?: ByteArrayInputStream(ByteArray(0))
        val len = body?.contentLength() ?: -1L
        return RawHttpResponse(
            statusCode = response.code,
            headers = responseHeaders,
            bodyStream = stream,
            contentLength = len,
            requestHeadersSent = headers
        )
    }

    override fun cancelAllInFlight() {
        dispatcher.cancelAll()
    }
}

/**
 * Single Network Egress Gate for the entire application (`app.codetovideo.studio.net`).
 *
 * Security Invariants Enforced:
 * - **I2 (Single Network Egress & Hard Offline Kill-Switch)**:
 *   Line 1 of every network method checks `networkModeController.isOnlineAllowed`.
 *   When `NetworkMode.OFFLINE` is active, it throws [OfflineBlockedException] immediately
 *   BEFORE any DNS lookup, URL parsing, or HTTP call.
 *   When the user switches from `ONLINE` -> `OFFLINE`, `cancelAllInFlight()` is triggered immediately.
 * - **T3 (Anti-SSRF, Domain Allowlist & Redirect Hijacking)**:
 *   Automatic redirects are disabled. Manual redirect loop validates every `Location` target against
 *   [DomainAllowlist] and [SsrfValidator], caps redirects at [MAX_REDIRECT_HOPS] (2), and strips all
 *   sensitive credentials (`Authorization`, `x-goog-api-key`, `X-Pixabay-Key`, `Cookie`) on redirect.
 * - **T2 (Byte-Level Quota & Anti-Malware Validation)**:
 *   Streams through [CountingInputStream] with per-asset hard byte caps, validates magic bytes via
 *   [AssetPayloadValidator], sanitizes SVG/Lottie, and atomically commits to [VaultCacheManager].
 */
class SecureAssetDownloader(
    private val networkModeController: NetworkModeController = NetworkModeManager.currentController,
    private val transport: HttpTransport = OkHttpTransport(),
    private val sleepMs: (Long) -> Unit = { ms -> Thread.sleep(ms) }
) {
    companion object {
        const val MAX_REDIRECT_HOPS = 2
        const val MAX_JSON_API_BYTES = 5L * 1024L * 1024L // 5 MB for JSON/API responses

        private val SENSITIVE_HEADERS_TO_STRIP_ON_REDIRECT = setOf(
            "authorization",
            "x-goog-api-key",
            "x-pixabay-key",
            "cookie",
            "proxy-authorization"
        )

        @Volatile
        private var sharedInstance: SecureAssetDownloader? = null

        fun getInstance(): SecureAssetDownloader {
            return sharedInstance ?: synchronized(this) {
                sharedInstance ?: SecureAssetDownloader().also { sharedInstance = it }
            }
        }
    }

    private val cancelAllInvocationCount = AtomicInteger(0)

    private val offlineListener = OfflineSwitchListener {
        cancelAllInFlight()
    }

    init {
        networkModeController.registerOfflineSwitchListener(offlineListener)
    }

    /**
     * Immediately cancels all in-flight HTTP calls on the underlying transport.
     */
    fun cancelAllInFlight() {
        cancelAllInvocationCount.incrementAndGet()
        transport.cancelAllInFlight()
    }

    fun getCancelAllInvocationCount(): Int = cancelAllInvocationCount.get()

    /**
     * Downloads, validates, and caches an asset into [vaultCacheManager], returning its [VaultCacheEntry].
     * If a verified copy already exists in [vaultCacheManager], returns it immediately without network I/O
     * (after checking the hard offline kill-switch if a network fetch would be needed).
     */
    fun downloadToVault(
        url: String,
        expectedFormat: ExpectedAssetFormat,
        vaultCacheManager: VaultCacheManager,
        headers: Map<String, String> = emptyMap(),
        provider: String = "online",
        licenseInfo: String = "CC0",
        expectedSha256: String? = null,
        pinnedAssetLock: ProjectAssetLock = ProjectAssetLock.EMPTY,
        ttlMs: Long = 0L,
        maxBytesOverride: Long? = null
    ): VaultCacheEntry {
        // Hard Offline Kill-Switch check MUST be line 1
        if (!networkModeController.isOnlineAllowed) {
            throw OfflineBlockedException()
        }

        // Check verified cache hit first
        val cached = vaultCacheManager.findVerifiedEntryByUrl(url, expectedSha256)
        if (cached != null) {
            return cached
        }

        val maxBytes = maxBytesOverride ?: expectedFormat.maxBytes
        val rawBytes = fetchBytesWithRedirectsAndRetry(
            method = "GET",
            initialUrl = url,
            initialHeaders = headers,
            jsonBody = null,
            maxBytes = maxBytes,
            allowAiProviders = false
        )

        if (!expectedSha256.isNullOrBlank()) {
            val actualSha = DomainAllowlist.sha256Hex(rawBytes)
            if (!actualSha.equals(expectedSha256.trim(), ignoreCase = true)) {
                throw SecurityException(
                    "Integritas SHA-256 aset gagal: diharapkan ${expectedSha256.take(12)}..., ditemukan ${actualSha.take(12)}..."
                )
            }
        }

        return vaultCacheManager.putValidatedAsset(
            url = url,
            rawBytes = rawBytes,
            expectedFormat = expectedFormat,
            provider = provider,
            licenseInfo = licenseInfo,
            pinnedAssetLock = pinnedAssetLock,
            ttlMs = ttlMs
        )
    }

    /**
     * Executes a hardened GET request returning raw bytes (capped at [maxBytes]),
     * enforcing the hard offline kill-switch, domain allowlist, anti-SSRF, and max 2 redirect hops.
     */
    fun fetchBytes(
        url: String,
        headers: Map<String, String> = emptyMap(),
        maxBytes: Long = MAX_JSON_API_BYTES
    ): ByteArray {
        // Line 1: Hard Offline Kill-Switch
        if (!networkModeController.isOnlineAllowed) {
            throw OfflineBlockedException()
        }
        return fetchBytesWithRedirectsAndRetry(
            method = "GET",
            initialUrl = url,
            initialHeaders = headers,
            jsonBody = null,
            maxBytes = maxBytes,
            allowAiProviders = false
        )
    }

    /**
     * Executes a hardened GET request returning a UTF-8 JSON/text string (capped at [maxBytes]).
     */
    fun fetchText(
        url: String,
        headers: Map<String, String> = emptyMap(),
        maxBytes: Long = MAX_JSON_API_BYTES
    ): String {
        // Line 1: Hard Offline Kill-Switch
        if (!networkModeController.isOnlineAllowed) {
            throw OfflineBlockedException()
        }
        val bytes = fetchBytesWithRedirectsAndRetry(
            method = "GET",
            initialUrl = url,
            initialHeaders = headers,
            jsonBody = null,
            maxBytes = maxBytes,
            allowAiProviders = false
        )
        return bytes.toString(Charsets.UTF_8)
    }

    /**
     * Executes a hardened POST request with a JSON payload (used by `AiVideoDirector` for
     * allowlisted AI providers `generativelanguage.googleapis.com` and `openrouter.ai`),
     * redacting any accidental secrets from error messages.
     */
    fun postJson(
        url: String,
        jsonBody: String,
        headers: Map<String, String> = emptyMap(),
        maxBytes: Long = MAX_JSON_API_BYTES
    ): String {
        // Line 1: Hard Offline Kill-Switch
        if (!networkModeController.isOnlineAllowed) {
            throw OfflineBlockedException()
        }
        val mergedHeaders = LinkedHashMap<String, String>().apply {
            put("Content-Type", "application/json; charset=UTF-8")
            put("Accept", "application/json")
            putAll(headers)
        }
        val bytes = fetchBytesWithRedirectsAndRetry(
            method = "POST",
            initialUrl = url,
            initialHeaders = mergedHeaders,
            jsonBody = jsonBody,
            maxBytes = maxBytes,
            allowAiProviders = true
        )
        return bytes.toString(Charsets.UTF_8)
    }

    private fun fetchBytesWithRedirectsAndRetry(
        method: String,
        initialUrl: String,
        initialHeaders: Map<String, String>,
        jsonBody: String?,
        maxBytes: Long,
        allowAiProviders: Boolean
    ): ByteArray {
        var currentUrl = initialUrl.trim()
        var currentMethod = method
        var currentBody = jsonBody
        var currentHeaders = LinkedHashMap(initialHeaders)
        var hop = 0

        while (true) {
            if (!networkModeController.isOnlineAllowed) {
                throw OfflineBlockedException()
            }

            // Validate URL against HTTPS + Anti-SSRF + Strict Domain Allowlist on EVERY hop
            val (parsedUri, _) = DomainAllowlist.validateAndParseUrl(
                rawUrl = currentUrl,
                allowAiProviders = allowAiProviders
            )

            val response = executeWith429Retry(
                method = currentMethod,
                url = parsedUri.toString(),
                headers = currentHeaders,
                jsonBody = currentBody
            )

            response.use { resp ->
                val code = resp.statusCode
                if (code in setOf(301, 302, 303, 307, 308)) {
                    hop++
                    if (hop > MAX_REDIRECT_HOPS) {
                        throw RedirectLimitExceededException(MAX_REDIRECT_HOPS)
                    }
                    val location = resp.header("Location")?.trim().orEmpty()
                    if (location.isBlank()) {
                        throw SecurityException("Respons redirect HTTP $code tanpa header Location.")
                    }
                    val resolvedTarget = runCatching { parsedUri.resolve(location) }.getOrNull()
                        ?: throw SecurityException("Target redirect tidak valid: $location")

                    // Validate redirect target against DomainAllowlist & Anti-SSRF BEFORE following
                    DomainAllowlist.validateAndParseUrl(
                        rawUrl = resolvedTarget.toString(),
                        allowAiProviders = allowAiProviders
                    )

                    // Strip all sensitive Authorization / API Key headers on redirect (Invariant I5 & Section 4.1)
                    val strippedHeaders = LinkedHashMap<String, String>()
                    for ((k, v) in currentHeaders) {
                        if (k.lowercase() !in SENSITIVE_HEADERS_TO_STRIP_ON_REDIRECT) {
                            strippedHeaders[k] = v
                        }
                    }
                    currentHeaders = strippedHeaders
                    currentUrl = resolvedTarget.toString()
                    if (code == 303 || ((code == 301 || code == 302) && currentMethod == "POST")) {
                        currentMethod = "GET"
                        currentBody = null
                    }
                    return@use
                }

                if (code !in 200..299) {
                    val errSnippet = runCatching {
                        CountingInputStream(resp.bodyStream, 16 * 1024L).readBytes().toString(Charsets.UTF_8)
                    }.getOrDefault("")
                    val safeSnippet = SecureKeyVault.redactSecrets(errSnippet).take(240)
                    throw HttpStatusException(
                        statusCode = code,
                        retryAfterSeconds = resp.header("Retry-After")?.toLongOrNull(),
                        message = if (safeSnippet.isNotBlank()) {
                            "Permintaan gagal (HTTP $code): $safeSnippet"
                        } else {
                            "Permintaan gagal dengan status HTTP $code."
                        }
                    )
                }

                // Check Content-Length header early if present
                if (resp.contentLength > maxBytes) {
                    throw PayloadTooLargeException(
                        maxBytes = maxBytes,
                        actualBytes = resp.contentLength
                    )
                }

                // Stream through CountingInputStream so chunked responses cannot bypass maxBytes
                return CountingInputStream(resp.bodyStream, maxBytes).use { bounded ->
                    bounded.readBytes()
                }
            }
        }
    }

    private fun executeWith429Retry(
        method: String,
        url: String,
        headers: Map<String, String>,
        jsonBody: String?
    ): RawHttpResponse {
        var attempt = 0
        val maxRetries = 2
        while (true) {
            if (!networkModeController.isOnlineAllowed) {
                throw OfflineBlockedException()
            }
            val response = transport.execute(method, url, headers, jsonBody)
            if (response.statusCode == 429 && attempt < maxRetries) {
                val retryAfterSec = response.header("Retry-After")?.trim()?.toLongOrNull()
                response.close()
                attempt++
                val backoffMs = if (retryAfterSec != null && retryAfterSec in 1..10) {
                    retryAfterSec * 1000L
                } else {
                    400L * (1L shl (attempt - 1))
                }
                sleepMs(backoffMs)
                continue
            }
            return response
        }
    }
}
