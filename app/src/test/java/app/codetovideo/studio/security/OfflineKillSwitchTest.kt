package app.codetovideo.studio.security

import app.codetovideo.studio.net.HttpTransport
import app.codetovideo.studio.net.RawHttpResponse
import app.codetovideo.studio.net.SecureAssetDownloader
import app.codetovideo.studio.net.VaultCacheManager
import org.junit.Assert.assertEquals
import org.junit.Assert.assertFalse
import org.junit.Assert.assertTrue
import org.junit.Assert.fail
import org.junit.Test
import java.io.ByteArrayInputStream
import java.nio.file.Files
import java.util.concurrent.atomic.AtomicInteger

/**
 * Mandatory Security Quality Gate #1:
 * Verifies that `NetworkMode.OFFLINE` acts as a Hard Kill-Switch in `SecureAssetDownloader`:
 * - Zero HTTP calls or DNS lookups occur when `NetworkMode.OFFLINE` is active.
 * - Switching from `ONLINE` -> `OFFLINE` immediately triggers `cancelAllInFlight()`.
 */
class OfflineKillSwitchTest {

    private class SpyHttpTransport : HttpTransport {
        val executeCount = AtomicInteger(0)
        val cancelAllCount = AtomicInteger(0)

        override fun execute(
            method: String,
            url: String,
            headers: Map<String, String>,
            jsonBody: String?
        ): RawHttpResponse {
            executeCount.incrementAndGet()
            val svg = """<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 24 24"><path d="M0 0h24v24H0z"/></svg>"""
            return RawHttpResponse(
                statusCode = 200,
                headers = mapOf("Content-Type" to "image/svg+xml"),
                bodyStream = ByteArrayInputStream(svg.toByteArray(Charsets.UTF_8))
            )
        }

        override fun cancelAllInFlight() {
            cancelAllCount.incrementAndGet()
        }
    }

    @Test
    fun offlineMode_blocksAllNetworkMethodsBeforeTransportOrDns() {
        val controller = NetworkModeController(preferences = null)
        controller.setMode(NetworkMode.OFFLINE)
        val transport = SpyHttpTransport()
        val downloader = SecureAssetDownloader(controller, transport)
        val tempDir = Files.createTempDirectory("vault_offline_test").toFile()
        val vault = VaultCacheManager(tempDir)

        try {
            assertFalse(controller.isOnlineAllowed)

            // 1. fetchBytes must fail with OfflineBlockedException and 0 transport calls
            try {
                downloader.fetchBytes("https://api.iconify.design/lucide/sparkles.svg")
                fail("Expected OfflineBlockedException on fetchBytes")
            } catch (e: OfflineBlockedException) {
                assertTrue(e.message!!.contains("Mode Offline", ignoreCase = true))
            }

            // 2. fetchText must fail with OfflineBlockedException
            try {
                downloader.fetchText("https://api.polyhaven.com/files/studio_small_09")
                fail("Expected OfflineBlockedException on fetchText")
            } catch (_: OfflineBlockedException) {
            }

            // 3. postJson must fail with OfflineBlockedException
            try {
                downloader.postJson(
                    url = "https://generativelanguage.googleapis.com/v1beta/models/gemini-2.5-flash:generateContent",
                    jsonBody = "{}"
                )
                fail("Expected OfflineBlockedException on postJson")
            } catch (_: OfflineBlockedException) {
            }

            // 4. downloadToVault must fail with OfflineBlockedException
            try {
                downloader.downloadToVault(
                    url = "https://api.iconify.design/lucide/sparkles.svg",
                    expectedFormat = ExpectedAssetFormat.SVG,
                    vaultCacheManager = vault
                )
                fail("Expected OfflineBlockedException on downloadToVault")
            } catch (_: OfflineBlockedException) {
            }

            assertEquals("Zero HTTP transport executions must occur in OFFLINE mode", 0, transport.executeCount.get())
        } finally {
            tempDir.deleteRecursively()
        }
    }

    @Test
    fun switchingFromOnlineToOffline_immediatelyTriggersCancelAllInFlight() {
        val controller = NetworkModeController(preferences = null)
        controller.setMode(NetworkMode.ONLINE)
        val transport = SpyHttpTransport()
        val downloader = SecureAssetDownloader(controller, transport)

        assertEquals(0, transport.cancelAllCount.get())
        assertEquals(0, downloader.getCancelAllInvocationCount())

        // Switch ONLINE -> OFFLINE
        controller.setMode(NetworkMode.OFFLINE)

        assertEquals(1, transport.cancelAllCount.get())
        assertEquals(1, downloader.getCancelAllInvocationCount())
    }
}
