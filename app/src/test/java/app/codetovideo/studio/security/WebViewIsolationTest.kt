package app.codetovideo.studio.security

import app.codetovideo.studio.render.WebViewSandboxPolicy
import org.junit.Assert.assertEquals
import org.junit.Assert.assertFalse
import org.junit.Assert.assertNotNull
import org.junit.Assert.assertNull
import org.junit.Assert.assertTrue
import org.junit.Test
import java.io.File
import java.nio.file.Files

class WebViewIsolationTest {

    private fun resolveRepoFile(relativePath: String): File {
        val candidates = listOf(
            File(relativePath),
            File("..", relativePath)
        )
        return candidates.firstOrNull { it.exists() }
            ?: throw IllegalStateException("Cannot locate $relativePath from ${File(".").absolutePath}")
    }

    @Test
    fun localAssetOriginAllowlist_acceptsOnlyHttpsAppAssetsAndRejectsAllExternalOrSpecialSchemes() {
        // Valid local asset paths
        assertTrue(WebViewSandboxPolicy.isAllowedLocalAssetUrl("https://appassets.androidplatform.net/assets/index.html"))
        assertTrue(WebViewSandboxPolicy.isAllowedLocalAssetUrl("https://appassets.androidplatform.net/libs/three.min.js"))
        assertTrue(WebViewSandboxPolicy.isAllowedLocalAssetUrl("https://appassets.androidplatform.net/fonts/inter.ttf"))
        assertTrue(WebViewSandboxPolicy.isAllowedLocalAssetUrl("https://appassets.androidplatform.net/media/hero_cutout.png"))
        assertTrue(WebViewSandboxPolicy.isAllowedLocalAssetUrl("https://appassets.androidplatform.net/vault/e3b0c44298fc1c149afbf4c8996fb92427ae41e4649b934ca495991b7852b855.hdr"))
        assertTrue(WebViewSandboxPolicy.isAllowedLocalAssetUrl("https://appassets.androidplatform.net/vault/bundle_sha256/texture_albedo.webp"))

        // Reject external HTTPS & HTTP (even to otherwise trusted Kotlin pre-flight domains!)
        assertFalse(WebViewSandboxPolicy.isAllowedLocalAssetUrl("https://evil.com/exfil?data=secret"))
        assertFalse(WebViewSandboxPolicy.isAllowedLocalAssetUrl("https://api.polyhaven.com/assets"))
        assertFalse(WebViewSandboxPolicy.isAllowedLocalAssetUrl("https://fonts.googleapis.com/css2?family=Syne"))
        assertFalse(WebViewSandboxPolicy.isAllowedLocalAssetUrl("https://generativelanguage.googleapis.com/v1beta/models"))
        assertFalse(WebViewSandboxPolicy.isAllowedLocalAssetUrl("http://appassets.androidplatform.net/assets/index.html"))

        // Reject WebSocket, file, content, ftp, intent, javascript, data as top-level intercepted URLs
        assertFalse(WebViewSandboxPolicy.isAllowedLocalAssetUrl("wss://evil.com/socket"))
        assertFalse(WebViewSandboxPolicy.isAllowedLocalAssetUrl("ws://127.0.0.1:8080/ws"))
        assertFalse(WebViewSandboxPolicy.isAllowedLocalAssetUrl("file:///data/data/app.codetovideo.studio/shared_prefs/ctv_secure_key_vault_v9.xml"))
        assertFalse(WebViewSandboxPolicy.isAllowedLocalAssetUrl("file:///android_asset/web/index.html"))
        assertFalse(WebViewSandboxPolicy.isAllowedLocalAssetUrl("content://com.android.providers.media.documents/document/image%3A1"))
        assertFalse(WebViewSandboxPolicy.isAllowedLocalAssetUrl("ftp://files.evil.com/payload.bin"))
        assertFalse(WebViewSandboxPolicy.isAllowedLocalAssetUrl("intent://evil.com/#Intent;scheme=https;end"))
        assertFalse(WebViewSandboxPolicy.isAllowedLocalAssetUrl("javascript:alert(1)"))

        // Reject authority spoofing, userInfo, non-443 ports, and unknown root prefixes
        assertFalse(WebViewSandboxPolicy.isAllowedLocalAssetUrl("https://user@appassets.androidplatform.net/assets/index.html"))
        assertFalse(WebViewSandboxPolicy.isAllowedLocalAssetUrl("https://appassets.androidplatform.net:8443/assets/index.html"))
        assertFalse(WebViewSandboxPolicy.isAllowedLocalAssetUrl("https://appassets.androidplatform.net.evil.com/assets/index.html"))
        assertFalse(WebViewSandboxPolicy.isAllowedLocalAssetUrl("https://evil-appassets.androidplatform.net/assets/index.html"))
        assertFalse(WebViewSandboxPolicy.isAllowedLocalAssetUrl("https://appassets.androidplatform.net/system/etc/passwd"))

        // Reject path traversal & encoded traversal
        assertFalse(WebViewSandboxPolicy.isAllowedLocalAssetUrl("https://appassets.androidplatform.net/vault/../../etc/passwd"))
        assertFalse(WebViewSandboxPolicy.isAllowedLocalAssetUrl("https://appassets.androidplatform.net/vault/%2e%2e/secret.json"))
        assertFalse(WebViewSandboxPolicy.isAllowedLocalAssetUrl("https://appassets.androidplatform.net/assets/..\\..\\secret"))
    }

    @Test
    fun calibratedStrictCsp_enforcesAllMandatoryDirectivesViaHttpHeaders() {
        val headers = WebViewSandboxPolicy.buildSecurityHeaders()
        val csp = headers["Content-Security-Policy"]
        assertNotNull(csp)
        assertTrue(csp!!.contains("default-src 'none';"))
        assertTrue(csp.contains("script-src 'self' 'unsafe-inline' 'unsafe-eval' blob:;"))
        assertTrue(csp.contains("style-src 'self' 'unsafe-inline';"))
        assertTrue(csp.contains("img-src 'self' data: blob:;"))
        assertTrue(csp.contains("media-src 'self' blob:;"))
        assertTrue(csp.contains("font-src 'self' data: blob:;"))
        assertTrue(csp.contains("worker-src 'self' blob:;"))
        assertTrue(csp.contains("connect-src 'self' blob: data:;"))
        assertTrue(csp.contains("object-src 'none';"))
        assertTrue(csp.contains("frame-src 'none';"))
        assertTrue(csp.contains("frame-ancestors 'none';"))
        assertTrue(csp.contains("base-uri 'none';"))
        assertTrue(csp.contains("form-action 'none';"))

        assertEquals("nosniff", headers["X-Content-Type-Options"])
        assertEquals("same-origin", headers["Cross-Origin-Resource-Policy"])
        assertEquals("no-store", headers["Cache-Control"])
        assertEquals("https://appassets.androidplatform.net", headers["Access-Control-Allow-Origin"])
    }

    @Test
    fun mimeResolverAndVaultDirectoryGuard_enforcesExactMimesAndBlocksCanonicalPathTraversal() {
        assertEquals("application/wasm", WebViewSandboxPolicy.resolveMimeType("decoder.wasm"))
        assertEquals("application/javascript", WebViewSandboxPolicy.resolveMimeType("module.mjs"))
        assertEquals("font/woff2", WebViewSandboxPolicy.resolveMimeType("syne_700.woff2"))
        assertEquals("model/gltf-binary", WebViewSandboxPolicy.resolveMimeType("hero.glb"))
        assertEquals("model/gltf+json", WebViewSandboxPolicy.resolveMimeType("scene.gltf"))
        assertEquals("image/vnd.radiance", WebViewSandboxPolicy.resolveMimeType("studio_small.hdr"))
        assertEquals("image/svg+xml", WebViewSandboxPolicy.resolveMimeType("icon.svg"))
        assertEquals("image/webp", WebViewSandboxPolicy.resolveMimeType("photo.webp"))

        val tempRoot = Files.createTempDirectory("vault_isolation_test").toFile()
        try {
            val vaultDir = File(tempRoot, "online_vault").apply { mkdirs() }
            val outsideFile = File(tempRoot, "secret_outside.txt").apply { writeText("TOP_SECRET") }
            val validAsset = File(vaultDir, "a1b2c3d4.hdr").apply { writeText("#?RADIANCE") }
            val bundleDir = File(vaultDir, "bundle_hash").apply { mkdirs() }
            val bundleMesh = File(bundleDir, "model.gltf").apply { writeText("{}") }

            assertEquals(validAsset.canonicalFile, WebViewSandboxPolicy.resolveSafeFileInDirectory(vaultDir, "a1b2c3d4.hdr"))
            assertEquals(bundleMesh.canonicalFile, WebViewSandboxPolicy.resolveSafeFileInDirectory(vaultDir, "bundle_hash/model.gltf"))

            // Attempts to escape vaultDir must return null
            assertNull(WebViewSandboxPolicy.resolveSafeFileInDirectory(vaultDir, "../secret_outside.txt"))
            assertNull(WebViewSandboxPolicy.resolveSafeFileInDirectory(vaultDir, "../../etc/passwd"))
            assertNull(WebViewSandboxPolicy.resolveSafeFileInDirectory(vaultDir, "/etc/passwd"))
            assertNull(WebViewSandboxPolicy.resolveSafeFileInDirectory(vaultDir, "%2e%2e/secret_outside.txt"))
            assertTrue(outsideFile.exists())
        } finally {
            tempRoot.deleteRecursively()
        }
    }

    @Test
    fun bridgeMessageValidator_enforcesMainFrameLocalOriginSizeCapAndSchema() {
        val validMsg = """{"type":"previewOk","renderMs":8.4,"width":540,"height":960}"""
        assertNotNull(
            WebViewSandboxPolicy.validateBridgeOriginAndPayload(
                isMainFrame = true,
                sourceScheme = "https",
                sourceHost = "appassets.androidplatform.net",
                rawPayload = validMsg
            )
        )

        // Subframe message must be rejected
        assertNull(
            WebViewSandboxPolicy.validateBridgeOriginAndPayload(
                isMainFrame = false,
                sourceScheme = "https",
                sourceHost = "appassets.androidplatform.net",
                rawPayload = validMsg
            )
        )

        // External origin must be rejected
        assertNull(
            WebViewSandboxPolicy.validateBridgeOriginAndPayload(
                isMainFrame = true,
                sourceScheme = "https",
                sourceHost = "evil.com",
                rawPayload = validMsg
            )
        )

        // Unknown message type must be rejected
        assertNull(
            WebViewSandboxPolicy.validateBridgeOriginAndPayload(
                isMainFrame = true,
                sourceScheme = "https",
                sourceHost = "appassets.androidplatform.net",
                rawPayload = """{"type":"execShell","cmd":"id"}"""
            )
        )

        // Oversized payload (> 64 KB) must be rejected to prevent OOM flooding
        val oversized = """{"type":"userError","message":"${"A".repeat(70_000)}"}"""
        assertNull(
            WebViewSandboxPolicy.validateBridgeOriginAndPayload(
                isMainFrame = true,
                sourceScheme = "https",
                sourceHost = "appassets.androidplatform.net",
                rawPayload = oversized
            )
        )
    }

    @Test
    fun webCanvasRuntimeAndTimeVirtualizer_enforceBlockNetworkLoadsAndJsEgressLock() {
        val runtimeSource = resolveRepoFile("app/src/main/java/app/codetovideo/studio/render/WebCanvasRuntime.kt").readText()
        assertTrue(runtimeSource.contains("settings.blockNetworkLoads = true"))
        assertTrue(runtimeSource.contains("settings.safeBrowsingEnabled = false"))
        assertTrue(runtimeSource.contains("settings.allowFileAccess = false"))
        assertTrue(runtimeSource.contains("settings.allowContentAccess = false"))
        assertTrue(runtimeSource.contains(""".addPathHandler("/vault/", VaultAssetHandler(vaultDir))"""))
        assertTrue(runtimeSource.contains("ZeroTrustWebChromeClient()"))

        val virtualizerJs = resolveRepoFile("app/src/main/assets/libs/time_virtualizer.js").readText()
        assertTrue(virtualizerJs.contains("ZeroTrustSandboxError"))
        assertTrue(virtualizerJs.contains("installZeroTrustEgressLock"))
        assertTrue(virtualizerJs.contains(""""WebSocket""""))
        assertTrue(virtualizerJs.contains(""""EventSource""""))
        assertTrue(virtualizerJs.contains(""""RTCPeerConnection""""))
        assertTrue(virtualizerJs.contains(""""sendBeacon""""))
    }
}
