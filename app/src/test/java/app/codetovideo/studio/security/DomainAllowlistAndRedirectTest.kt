package app.codetovideo.studio.security

import app.codetovideo.studio.net.DomainAllowlist
import app.codetovideo.studio.net.DomainNotAllowedException
import app.codetovideo.studio.net.HttpTransport
import app.codetovideo.studio.net.RawHttpResponse
import app.codetovideo.studio.net.RedirectLimitExceededException
import app.codetovideo.studio.net.SecureAssetDownloader
import kotlinx.coroutines.flow.MutableStateFlow
import kotlinx.coroutines.flow.StateFlow
import org.junit.Assert.assertEquals
import org.junit.Assert.assertFalse
import org.junit.Assert.assertNotNull
import org.junit.Assert.assertNull
import org.junit.Assert.assertTrue
import org.junit.Assert.fail
import org.junit.Test
import java.io.ByteArrayInputStream

/**
 * Mandatory Security Quality Gate #4:
 * Verifies:
 * - Strict Domain Allowlist (11 asset hosts + 2 AI hosts when `allowAiProviders = true`)
 * - Rejection of `http://`, arbitrary domains, lookalike domains, and embedded userinfo (`user:pass@host`)
 * - Manual Redirect Handling: max 2 hops, allowlist re-validation on every hop, and stripping
 *   of `Authorization` / `x-goog-api-key` / `X-Pixabay-Key` headers on redirect.
 */
class DomainAllowlistAndRedirectTest {

    private val onlineController = NetworkModeController(preferences = null).apply {
        setMode(NetworkMode.ONLINE)
    }

    @Test
    fun allowlist_permitsAllElevenOfficialAssetHostsOverHttps() {
        val validUrls = listOf(
            "https://api.polyhaven.com/files/studio_small_09",
            "https://dl.polyhaven.org/file/ph-assets/HDRIs/hdr/1k/studio_small_09_1k.hdr",
            "https://cdn.polyhaven.com/asset_img/thumbs/studio_small_09.png",
            "https://fonts.googleapis.com/css2?family=Outfit:wght@700&display=swap",
            "https://fonts.gstatic.com/s/outfit/v11/QGYyz_MVcBeNP4NjuGObqx1XmO1I4TC1O4a0Ew.woff2",
            "https://api.iconify.design/lucide/sparkles.svg",
            "https://api.unsplash.com/search/photos?query=neon",
            "https://images.unsplash.com/photo-1508739773434-c26b3d09e071",
            "https://pixabay.com/api/?q=abstract",
            "https://cdn.pixabay.com/photo/2023/01/01/12/00/neon-12345_1280.jpg",
            "https://assets.lottiefiles.com/packages/lf20_test.json"
        )
        for (url in validUrls) {
            val (parsed, _) = DomainAllowlist.validateAndParseUrl(url, allowAiProviders = false)
            assertEquals("https", parsed.scheme)
        }
    }

    @Test
    fun allowlist_rejectsCleartextHttpArbitraryHostsAndUserInfo() {
        val blockedUrls = listOf(
            "http://api.polyhaven.com/files/studio_small_09",
            "https://evil.example.com/payload.png",
            "https://api.polyhaven.com.evil.com/files/studio_small_09",
            "https://sub.api.polyhaven.com/files/studio_small_09",
            "https://admin:secret@api.polyhaven.com/files/studio_small_09",
            "file:///android_asset/web/index.html",
            "javascript:alert(1)"
        )
        for (url in blockedUrls) {
            try {
                DomainAllowlist.validateAndParseUrl(url, allowAiProviders = true)
                fail("Expected SecurityException for blocked URL: $url")
            } catch (_: SecurityException) {
                // Expected
            }
        }
    }

    @Test
    fun redirectToDisallowedDomain_isBlockedBeforeFollowing() {
        val requestedUrls = mutableListOf<String>()
        val transport = object : HttpTransport {
            override fun execute(
                method: String,
                url: String,
                headers: Map<String, String>,
                jsonBody: String?
            ): RawHttpResponse {
                requestedUrls += url
                return RawHttpResponse(
                    statusCode = 302,
                    headers = mapOf("Location" to "https://attacker.evil.org/steal"),
                    bodyStream = ByteArrayInputStream(ByteArray(0))
                )
            }

            override fun cancelAllInFlight() {}
        }

        val downloader = SecureAssetDownloader(onlineController, transport)
        try {
            downloader.fetchBytes("https://api.unsplash.com/photos/random")
            fail("Expected DomainNotAllowedException on redirect to evil domain")
        } catch (e: DomainNotAllowedException) {
            assertEquals("attacker.evil.org", e.host)
        }
        assertEquals(1, requestedUrls.size)
    }

    @Test
    fun redirectToAllowlistedCdn_stripsAuthorizationAndApiKeyHeaders() {
        val capturedHeadersByHop = mutableListOf<Map<String, String>>()
        val transport = object : HttpTransport {
            override fun execute(
                method: String,
                url: String,
                headers: Map<String, String>,
                jsonBody: String?
            ): RawHttpResponse {
                capturedHeadersByHop += headers
                return if (capturedHeadersByHop.size == 1) {
                    RawHttpResponse(
                        statusCode = 302,
                        headers = mapOf("Location" to "https://images.unsplash.com/photo-12345"),
                        bodyStream = ByteArrayInputStream(ByteArray(0))
                    )
                } else {
                    RawHttpResponse(
                        statusCode = 200,
                        headers = mapOf("Content-Type" to "text/plain"),
                        bodyStream = ByteArrayInputStream("OK_PAYLOAD".toByteArray(Charsets.UTF_8))
                    )
                }
            }

            override fun cancelAllInFlight() {}
        }

        val downloader = SecureAssetDownloader(onlineController, transport)
        val result = downloader.fetchText(
            url = "https://api.unsplash.com/photos/12345/download",
            headers = mapOf(
                "Authorization" to "Client-ID SECRET_UNSPLASH_KEY",
                "x-goog-api-key" to "AIzaSySecretKey1234567890",
                "X-Pixabay-Key" to "PIXABAY_SECRET",
                "Accept" to "application/json"
            )
        )

        assertEquals("OK_PAYLOAD", result)
        assertEquals(2, capturedHeadersByHop.size)
        // Hop 1 had the Authorization header
        assertNotNull(capturedHeadersByHop[0]["Authorization"])
        // Hop 2 (redirected to images.unsplash.com) MUST have stripped Authorization & API keys!
        assertNull("Authorization header must be stripped on redirect", capturedHeadersByHop[1]["Authorization"])
        assertNull("x-goog-api-key header must be stripped on redirect", capturedHeadersByHop[1]["x-goog-api-key"])
        assertNull("X-Pixabay-Key header must be stripped on redirect", capturedHeadersByHop[1]["X-Pixabay-Key"])
        assertEquals("application/json", capturedHeadersByHop[1]["Accept"])
    }

    @Test
    fun redirectChainExceedingTwoHops_throwsRedirectLimitExceededException() {
        var callCount = 0
        val transport = object : HttpTransport {
            override fun execute(
                method: String,
                url: String,
                headers: Map<String, String>,
                jsonBody: String?
            ): RawHttpResponse {
                callCount++
                return RawHttpResponse(
                    statusCode = 302,
                    headers = mapOf("Location" to "https://dl.polyhaven.org/file/hop_$callCount.hdr"),
                    bodyStream = ByteArrayInputStream(ByteArray(0))
                )
            }

            override fun cancelAllInFlight() {}
        }

        val downloader = SecureAssetDownloader(onlineController, transport)
        try {
            downloader.fetchBytes("https://api.polyhaven.com/files/studio_small_09")
            fail("Expected RedirectLimitExceededException on > 2 hops")
        } catch (e: RedirectLimitExceededException) {
            assertEquals(2, e.maxHops)
            assertTrue(callCount <= 3)
        }
    }

    @Test
    fun urlNormalization_stripsSensitiveQueryTokensBeforeVaultHashing() {
        val urlWithKey = "https://pixabay.com/api/?key=SUPER_SECRET_KEY&q=cyberpunk&image_type=photo"
        val normalized = DomainAllowlist.normalizeUrlForVaultHash(urlWithKey)
        assertFalse("Normalized URL must not contain API key value", normalized.contains("SUPER_SECRET_KEY"))
        assertTrue(normalized.contains("q=cyberpunk"))
    }
}
