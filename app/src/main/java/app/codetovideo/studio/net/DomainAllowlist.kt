package app.codetovideo.studio.net

import java.net.URI
import java.nio.charset.StandardCharsets
import java.security.MessageDigest

class DomainBlockedException(
    message: String,
    val host: String = ""
) : SecurityException(message)

typealias DomainNotAllowedException = DomainBlockedException

enum class TrustedDomainCategory(val displayName: String) {
    POLY_HAVEN("Poly Haven CC0 3D/HDRI/PBR"),
    GOOGLE_FONTS("Google Fonts OFL/Apache"),
    ICONIFY("Iconify Open-Source Vector Icons"),
    LOTTIE("LottieFiles Vector Motion JSON"),
    STOCK_KEYLESS("Wikimedia Commons & Openverse Keyless Stock"),
    STOCK_BYOK("Pexels / Unsplash / Pixabay BYOK Stock"),
    AI_DIRECTOR("Gemini / OpenRouter AI Director"),
    SPEECH_BYOK("Optional Whisper-Compatible Speech Alignment BYOK")
}

/**
 * HTTPS-Only Strict Domain Allowlist & URL Normalizer (Section 6.2, Threat T3 Mitigation, Quality Gate #4).
 *
 * Security Rules:
 * - Scheme MUST be `https` (rejects `http`, `ftp`, `file`, `ws`, `wss`, `data`, `javascript`, etc.).
 * - Port MUST be default (`-1`) or `443`.
 * - UserInfo (`user:pass@host`) MUST be null.
 * - Hostname MUST NOT be an IP literal, have trailing/leading dots, or contain punycode `xn--` homographs.
 * - Exact-host matching against official provider domains (never raw `endsWith`).
 */
object DomainAllowlist {

    private val HOST_TO_CATEGORY: Map<String, TrustedDomainCategory> = mapOf(
        // 1. Poly Haven CC0
        "api.polyhaven.com" to TrustedDomainCategory.POLY_HAVEN,
        "dl.polyhaven.org" to TrustedDomainCategory.POLY_HAVEN,
        "cdn.polyhaven.com" to TrustedDomainCategory.POLY_HAVEN,

        // 2. Google Fonts
        "fonts.googleapis.com" to TrustedDomainCategory.GOOGLE_FONTS,
        "fonts.gstatic.com" to TrustedDomainCategory.GOOGLE_FONTS,

        // 3. Iconify
        "api.iconify.design" to TrustedDomainCategory.ICONIFY,

        // 4. LottieFiles
        "assets.lottiefiles.com" to TrustedDomainCategory.LOTTIE,

        // 5. Keyless Stock Photo (Verification V2: Wikimedia Commons + Openverse Thumbnail Proxy)
        "api.openverse.org" to TrustedDomainCategory.STOCK_KEYLESS,
        "commons.wikimedia.org" to TrustedDomainCategory.STOCK_KEYLESS,
        "upload.wikimedia.org" to TrustedDomainCategory.STOCK_KEYLESS,

        // 6. Optional BYOK Stock Photo Providers (Verification V3)
        "api.pexels.com" to TrustedDomainCategory.STOCK_BYOK,
        "images.pexels.com" to TrustedDomainCategory.STOCK_BYOK,
        "api.unsplash.com" to TrustedDomainCategory.STOCK_BYOK,
        "images.unsplash.com" to TrustedDomainCategory.STOCK_BYOK,
        "pixabay.com" to TrustedDomainCategory.STOCK_BYOK,
        "cdn.pixabay.com" to TrustedDomainCategory.STOCK_BYOK,

        // 7. AI Director (Invariant I2)
        "generativelanguage.googleapis.com" to TrustedDomainCategory.AI_DIRECTOR,
        "openrouter.ai" to TrustedDomainCategory.AI_DIRECTOR,

        // 8. Optional Phase 4 Speech Alignment BYOK (Strictly User-Initiated)
        "api.openai.com" to TrustedDomainCategory.SPEECH_BYOK,
        "api.groq.com" to TrustedDomainCategory.SPEECH_BYOK
    )

    private val SECRET_QUERY_KEYS = setOf(
        "key",
        "api_key",
        "apikey",
        "client_id",
        "access_token",
        "token",
        "auth",
        "secret",
        "signature",
        "sig"
    )

    val allAllowedHosts: Set<String>
        get() = HOST_TO_CATEGORY.keys

    fun categoryForHost(host: String): TrustedDomainCategory? {
        return HOST_TO_CATEGORY[host.trim().lowercase()]
    }

    /**
     * Dot-bounded domain match helper (never matches fake prefixes like `evil-api.polyhaven.com`).
     */
    fun matchesExactOrSubdomain(candidateHost: String, allowedDomain: String): Boolean {
        val h = candidateHost.trim().lowercase()
        val d = allowedDomain.trim().lowercase()
        if (h.isEmpty() || d.isEmpty()) return false
        return h == d || h.endsWith(".$d")
    }

    /**
     * Validates a candidate URL string and returns the parsed [URI] and its [TrustedDomainCategory].
     * Throws [DomainBlockedException] or [SsrfBlockedException] on any violation.
     */
    fun validateAndParseUrl(
        rawUrl: String?,
        allowByokStockDomains: Boolean = true,
        allowAiProviders: Boolean = true
    ): Pair<URI, TrustedDomainCategory> {
        if (rawUrl.isNullOrBlank()) {
            throw DomainBlockedException("URL kosong ditolak.")
        }
        val trimmed = rawUrl.trim()
        if (trimmed.any { it.isISOControl() || it.isWhitespace() }) {
            throw DomainBlockedException("URL mengandung karakter kontrol atau spasi ilegal.")
        }
        val uri = try {
            URI(trimmed)
        } catch (e: Exception) {
            throw DomainBlockedException("Format URL tidak valid: ${e.message}")
        }

        val scheme = uri.scheme?.lowercase()
            ?: throw DomainBlockedException("URL tidak memiliki skema protokol.")
        if (scheme != "https") {
            throw DomainBlockedException("Hanya protokol HTTPS yang diizinkan (ditemukan '$scheme').")
        }

        if (uri.rawUserInfo != null || uri.userInfo != null) {
            throw DomainBlockedException("URL dengan kredensial userInfo (user@host) ditolak.")
        }

        val rawAuthority = uri.rawAuthority ?: throw DomainBlockedException("URL tidak memiliki authority.")
        if (rawAuthority.contains('@')) {
            throw DomainBlockedException("Authority URL mengandung '@' yang mencurigakan.")
        }

        val host = uri.host?.lowercase()
            ?: throw DomainBlockedException("Hostname URL tidak valid.")
        if (host.startsWith(".") || host.endsWith(".") || host.contains("..")) {
            throw DomainBlockedException("Hostname '$host' memiliki titik awal/akhir ilegal.", host)
        }
        if (host.contains("xn--")) {
            throw DomainBlockedException("Hostname IDN/punycode '$host' ditolak.", host)
        }

        // Ensure host is not localhost or an IP literal
        SsrfValidator.validateHostnameNotLiteralOrLocal(host)

        val port = uri.port
        if (port != -1 && port != 443) {
            throw DomainBlockedException("Hanya port standar HTTPS 443 yang diizinkan (ditemukan port $port).", host)
        }

        val rawPath = uri.rawPath.orEmpty()
        val decodedPath = uri.path.orEmpty()
        if (rawPath.contains("..") || decodedPath.contains("..") ||
            rawPath.lowercase().contains("%2e%2e") || rawPath.lowercase().contains("%00")
        ) {
            throw DomainBlockedException("Path URL mengandung upaya path traversal ('..').", host)
        }

        val category = HOST_TO_CATEGORY[host]
            ?: throw DomainBlockedException("Domain '$host' tidak berada di dalam Strict Domain Allowlist v9.0.", host)

        if (category == TrustedDomainCategory.STOCK_BYOK && !allowByokStockDomains) {
            throw DomainBlockedException("Domain Stock BYOK '$host' dinonaktifkan karena API Key penyedia belum dikonfigurasi.", host)
        }

        if (category == TrustedDomainCategory.AI_DIRECTOR && !allowAiProviders) {
            throw DomainBlockedException("Domain AI Director '$host' tidak diizinkan untuk pengunduhan aset media.", host)
        }

        return uri to category
    }

    /**
     * Normalizes a validated URL for deterministic SHA-256 vault naming by stripping
     * any sensitive query parameters (`key`, `client_id`, `access_token`, etc.) and fragments.
     */
    fun normalizeUrlForVaultHash(rawUrl: String): String {
        val (uri, _) = validateAndParseUrl(rawUrl, allowByokStockDomains = true)
        val host = uri.host.lowercase()
        val path = uri.rawPath.ifNullOrEmpty("/")
        val rawQuery = uri.rawQuery
        val cleanQuery = if (rawQuery.isNullOrBlank()) {
            ""
        } else {
            val keptParams = rawQuery.split('&')
                .mapNotNull { param ->
                    if (param.isBlank()) return@mapNotNull null
                    val key = param.substringBefore('=').lowercase()
                    if (key in SECRET_QUERY_KEYS) null else param
                }
                .sorted()
            if (keptParams.isEmpty()) "" else "?" + keptParams.joinToString("&")
        }
        return "https://$host$path$cleanQuery"
    }

    fun sha256Hex(input: String): String {
        return sha256Hex(input.toByteArray(StandardCharsets.UTF_8))
    }

    fun sha256Hex(bytes: ByteArray): String {
        val digest = MessageDigest.getInstance("SHA-256").digest(bytes)
        val sb = StringBuilder(digest.size * 2)
        for (b in digest) {
            sb.append(String.format("%02x", b.toInt() and 0xFF))
        }
        return sb.toString()
    }

    private fun String?.ifNullOrEmpty(fallback: String): String =
        if (this.isNullOrEmpty()) fallback else this
}
