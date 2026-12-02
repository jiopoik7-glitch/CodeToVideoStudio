package app.codetovideo.studio.security

import app.codetovideo.studio.core.ProjectMetadataParser
import app.codetovideo.studio.net.HttpTransport
import app.codetovideo.studio.net.PreFlightItemStatus
import app.codetovideo.studio.net.PreFlightResolver
import app.codetovideo.studio.net.ProjectAssetLock
import app.codetovideo.studio.net.RawHttpResponse
import app.codetovideo.studio.net.SecureAssetDownloader
import app.codetovideo.studio.net.VaultCacheManager
import app.codetovideo.studio.net.providers.GoogleFontsProvider
import app.codetovideo.studio.net.providers.IconifyProvider
import app.codetovideo.studio.net.providers.LottieProvider
import app.codetovideo.studio.net.providers.PolyHavenProvider
import app.codetovideo.studio.net.providers.StockPhotoProvider
import org.json.JSONObject
import org.junit.Assert.assertEquals
import org.junit.Assert.assertFalse
import org.junit.Assert.assertNotNull
import org.junit.Assert.assertTrue
import org.junit.Test
import java.io.ByteArrayInputStream
import java.io.File
import java.nio.ByteBuffer
import java.nio.ByteOrder
import java.nio.file.Files
import java.util.concurrent.atomic.AtomicInteger

/**
 * Phase 4 Verification Suite:
 * - Declarative `/*<studio-meta>*/` `onlineAssets` parsing + code-body `online.*` / `studio3D.online.*` extraction
 * - `PolyHavenProvider` CC0 HDRI (`.hdr`), PBR maps (`Diffuse`, `Rough`, `nor_gl`), and multi-file `.gltf`
 *   bundle resolution with automatic local `/vault/<bundleSha256>/` URI rewriting (Verifikasi V1)
 * - `StockPhotoProvider` Keyless Wikimedia Commons & Openverse thumbnail proxy (Verifikasi V2: rejects
 *   non-allowlisted `result.url` and only uses allowlisted `result.thumbnail`) + BYOK Pexels/Unsplash/Pixabay
 * - `GoogleFontsProvider` CSS2 parsing, `.woff2` validation, and local `/vault/<sha256>.woff2` `@font-face`
 * - `IconifyProvider` & `LottieProvider` sanitization and caching
 * - `PreFlightResolver` end-to-end resolution, `ProjectAssetLock` pinning, 0-network cache hit on second run,
 *   and fail-soft procedural fallback when `NetworkMode.OFFLINE` is active (Invariants I3 & I4).
 */
class PreFlightAndProvidersTest {

    private fun buildValidPngBytes(width: Int = 512, height: Int = 512): ByteArray {
        val buf = ByteBuffer.allocate(33).order(ByteOrder.BIG_ENDIAN)
        buf.put(byteArrayOf(0x89.toByte(), 0x50, 0x4E, 0x47, 0x0D, 0x0A, 0x1A, 0x0A))
        buf.putInt(13)
        buf.put("IHDR".toByteArray(Charsets.US_ASCII))
        buf.putInt(width)
        buf.putInt(height)
        buf.put(byteArrayOf(8, 6, 0, 0, 0))
        buf.putInt(0)
        return buf.array()
    }

    private fun buildValidHdrBytes(): ByteArray =
        "#?RADIANCE\nFORMAT=32-bit_rle_rgbe\n\n-Y 256 +X 512\n".toByteArray(Charsets.US_ASCII)

    private fun buildValidWoff2Bytes(): ByteArray =
        "wOF2\u0000\u0001\u0000\u0000123456789012345678901234567890123456789012345678".toByteArray(Charsets.US_ASCII)

    @Test
    fun metadataParser_parsesOnlineAssetsBlockAndCodeCalls() {
        val script = """
            /*<studio-meta>
            {
              "schemaVersion": 90,
              "title": "Hybrid Cloud Studio v9.0",
              "defaultDurationSeconds": 10,
              "onlineAssets": {
                "hdri": "studio_small_09:1k",
                "pbr": [{"id": "marble_01", "resolution": "1k"}],
                "models": [{"alias": "bust", "id": "marble_bust_01", "resolution": "1k"}],
                "photos": [{"alias": "hero_bg", "query": "neon city", "orientation": "portrait"}],
                "fonts": [{"family": "Syne", "weights": [400, 700]}],
                "icons": ["lucide:sparkles"],
                "lotties": [{"alias": "confetti", "url": "https://assets.lottiefiles.com/packages/lf20_confetti.json"}]
              }
            }
            </studio-meta>*/
            online.drawIcon(ctx, "solar:star-bold-duotone", 100, 100, 64, "#FFFFFF");
            ctx.font = "700 48px " + online.font("Outfit", 700);
        """.trimIndent()

        val meta = ProjectMetadataParser.parse(script)
        assertEquals("studio_small_09", meta.onlineAssets.hdri)
        assertEquals("1k", meta.onlineAssets.hdriResolution)
        assertEquals(1, meta.onlineAssets.pbr.size)
        assertEquals("marble_01", meta.onlineAssets.pbr[0].id)
        assertEquals(1, meta.onlineAssets.models.size)
        assertEquals("bust", meta.onlineAssets.models[0].alias)
        assertEquals(1, meta.onlineAssets.photos.size)
        assertEquals("hero_bg", meta.onlineAssets.photos[0].alias)
        assertEquals(1, meta.onlineAssets.fonts.size)
        assertEquals("Syne", meta.onlineAssets.fonts[0].family)
        assertEquals(listOf("lucide:sparkles"), meta.onlineAssets.icons)
        assertEquals(1, meta.onlineAssets.lotties.size)

        val tempDir = Files.createTempDirectory("preflight_parse_test").toFile()
        try {
            val resolver = PreFlightResolver(VaultCacheManager(tempDir))
            val merged = resolver.extractMergedConfig(script)
            // Merged config must include both metadata declarations and code calls (solar:star-bold-duotone & Outfit font)
            assertTrue(merged.icons.containsAll(listOf("lucide:sparkles", "solar:star-bold-duotone")))
            assertTrue(merged.fonts.any { it.family == "Syne" })
            assertTrue(merged.fonts.any { it.family == "Outfit" })
        } finally {
            tempDir.deleteRecursively()
        }
    }

    @Test
    fun polyHavenProvider_resolvesMultiFileGltfBundleAndRewritesInternalUrisToLocalVault() {
        val onlineController = NetworkModeController(preferences = null).apply {
            setMode(NetworkMode.ONLINE)
        }
        val pngBytes = buildValidPngBytes()
        val binBytes = ByteArray(128) { 0x07 }
        val gltfJson = """
            {
              "asset": {"version": "2.0"},
              "buffers": [{"uri": "marble_bust_01.bin", "byteLength": 128}],
              "images": [{"uri": "textures/marble_bust_01_diff_1k.png"}]
            }
        """.trimIndent()

        val manifestJson = """
            {
              "gltf": {
                "1k": {
                  "gltf": {
                    "url": "https://dl.polyhaven.org/file/ph-assets/Models/gltf/1k/marble_bust_01/marble_bust_01_1k.gltf",
                    "include": {
                      "marble_bust_01.bin": {
                        "url": "https://dl.polyhaven.org/file/ph-assets/Models/gltf/1k/marble_bust_01/marble_bust_01.bin"
                      },
                      "textures/marble_bust_01_diff_1k.png": {
                        "url": "https://dl.polyhaven.org/file/ph-assets/Models/gltf/1k/marble_bust_01/textures/marble_bust_01_diff_1k.png"
                      }
                    }
                  }
                }
              }
            }
        """.trimIndent()

        val transport = object : HttpTransport {
            override fun execute(
                method: String,
                url: String,
                headers: Map<String, String>,
                jsonBody: String?
            ): RawHttpResponse {
                val payload: ByteArray = when {
                    url.startsWith("https://api.polyhaven.com/files/marble_bust_01") ->
                        manifestJson.toByteArray(Charsets.UTF_8)
                    url.endsWith(".gltf") ->
                        gltfJson.toByteArray(Charsets.UTF_8)
                    url.endsWith(".bin") ->
                        binBytes
                    url.endsWith(".png") ->
                        pngBytes
                    else -> error("Unexpected URL in PolyHaven test: $url")
                }
                return RawHttpResponse(200, emptyMap(), ByteArrayInputStream(payload), payload.size.toLong())
            }

            override fun cancelAllInFlight() {}
        }

        val tempDir = Files.createTempDirectory("polyhaven_gltf_test").toFile()
        try {
            val vault = VaultCacheManager(tempDir)
            val downloader = SecureAssetDownloader(onlineController, transport)
            val provider = PolyHavenProvider(downloader)

            val entry = provider.resolveModel3D("marble_bust_01", "1k", vault)
            assertEquals("gltf", entry.validatedExtension)
            assertTrue("Bundle relative path must be inside <bundleSha>/<fileSha>.gltf", entry.vaultRelativePath.contains("/"))

            val savedFile = vault.getVerifiedFile(entry.vaultRelativePath, entry.contentSha256)
            assertNotNull(savedFile)
            val rewrittenJson = JSONObject(savedFile!!.readText(Charsets.UTF_8))
            val rewrittenBinUri = rewrittenJson.getJSONArray("buffers").getJSONObject(0).getString("uri")
            val rewrittenImgUri = rewrittenJson.getJSONArray("images").getJSONObject(0).getString("uri")

            assertFalse("Rewritten buffer URI must not equal original relative path", rewrittenBinUri == "marble_bust_01.bin")
            assertTrue("Rewritten buffer URI must be flat <sha256>.bin", rewrittenBinUri.endsWith(".bin") && !rewrittenBinUri.contains("/"))
            assertTrue("Rewritten image URI must be flat <sha256>.png", rewrittenImgUri.endsWith(".png") && !rewrittenImgUri.contains("/"))

            // Both rewritten files must exist inside the same bundle folder in /vault/
            val bundleFolder = savedFile.parentFile!!
            assertTrue(File(bundleFolder, rewrittenBinUri).exists())
            assertTrue(File(bundleFolder, rewrittenImgUri).exists())
        } finally {
            tempDir.deleteRecursively()
        }
    }

    @Test
    fun stockPhotoProvider_openverseUsesOnlyAllowlistedThumbnailProxyNeverExternalUrl() {
        val onlineController = NetworkModeController(preferences = null).apply {
            setMode(NetworkMode.ONLINE)
        }
        val openverseResponse = """
            {
              "results": [
                {
                  "id": "img-1",
                  "title": "Cyberpunk Neon Street",
                  "url": "https://live.staticflickr.com/9999/untrusted_external_domain.jpg",
                  "thumbnail": "https://api.openverse.org/v1/images/img-1/thumb/",
                  "license": "cc0",
                  "creator": "Studio Photographer"
                }
              ]
            }
        """.trimIndent()

        val transport = object : HttpTransport {
            override fun execute(
                method: String,
                url: String,
                headers: Map<String, String>,
                jsonBody: String?
            ): RawHttpResponse {
                return RawHttpResponse(
                    statusCode = 200,
                    headers = mapOf("Content-Type" to "application/json"),
                    bodyStream = ByteArrayInputStream(openverseResponse.toByteArray(Charsets.UTF_8))
                )
            }

            override fun cancelAllInFlight() {}
        }

        val downloader = SecureAssetDownloader(onlineController, transport)
        val provider = StockPhotoProvider(downloader, keyVault = null)
        val candidates = provider.searchOpenverseThumbnails("cyberpunk", limit = 4)

        assertEquals(1, candidates.size)
        assertEquals("https://api.openverse.org/v1/images/img-1/thumb/", candidates[0].fullImageUrl)
        assertFalse(candidates[0].fullImageUrl.contains("staticflickr.com"))
    }

    @Test
    fun preFlightResolver_resolvesAllPinsAssetLockServesSecondRunFromCacheWithZeroNetworkAndFallsBackInOfflineMode() {
        val controller = NetworkModeController(preferences = null).apply {
            setMode(NetworkMode.ONLINE)
        }
        val networkCallCount = AtomicInteger(0)
        val hdrBytes = buildValidHdrBytes()
        val pngBytes = buildValidPngBytes()
        val woff2Bytes = buildValidWoff2Bytes()
        val svgText = """<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 24 24"><path d="M12 2L15 8L21 9L17 14L18 20L12 17L6 20L7 14L3 9L9 8Z"/></svg>"""
        val lottieText = """{"v":"5.7.4","fr":30,"ip":0,"op":60,"w":512,"h":512,"layers":[{"ty":4,"nm":"Star"}]}"""
        val fontCssText = """
            /* latin */
            @font-face {
              font-family: 'Syne';
              font-style: normal;
              font-weight: 700;
              src: url(https://fonts.gstatic.com/s/syne/v22/8vIS7w4qzmVxsWxjBZRjr0FKM_04uQ.woff2) format('woff2');
              unicode-range: U+0000-00FF;
            }
        """.trimIndent()
        val polyHdriManifest = """
            {
              "hdri": {
                "1k": {
                  "hdr": {
                    "url": "https://dl.polyhaven.org/file/ph-assets/HDRIs/hdr/1k/studio_small_09_1k.hdr"
                  }
                }
              }
            }
        """.trimIndent()
        val wikimediaSearchJson = """
            {
              "query": {
                "pages": {
                  "101": {
                    "pageid": 101,
                    "title": "File:Botanical_Dew.png",
                    "imageinfo": [
                      {
                        "thumburl": "https://upload.wikimedia.org/wikipedia/commons/thumb/1/11/Botanical_Dew.png/1280px-Botanical_Dew.png"
                      }
                    ]
                  }
                }
              }
            }
        """.trimIndent()

        val transport = object : HttpTransport {
            override fun execute(
                method: String,
                url: String,
                headers: Map<String, String>,
                jsonBody: String?
            ): RawHttpResponse {
                networkCallCount.incrementAndGet()
                val payload: ByteArray = when {
                    url.startsWith("https://api.polyhaven.com/files/studio_small_09") ->
                        polyHdriManifest.toByteArray(Charsets.UTF_8)
                    url.endsWith(".hdr") ->
                        hdrBytes
                    url.startsWith("https://commons.wikimedia.org/w/api.php") ->
                        wikimediaSearchJson.toByteArray(Charsets.UTF_8)
                    url.startsWith("https://upload.wikimedia.org/") ->
                        pngBytes
                    url.startsWith("https://fonts.googleapis.com/css2") ->
                        fontCssText.toByteArray(Charsets.UTF_8)
                    url.startsWith("https://fonts.gstatic.com/") ->
                        woff2Bytes
                    url.startsWith("https://api.iconify.design/") ->
                        svgText.toByteArray(Charsets.UTF_8)
                    url.startsWith("https://assets.lottiefiles.com/") ->
                        lottieText.toByteArray(Charsets.UTF_8)
                    else -> error("Unexpected URL in PreFlightResolver test: $url")
                }
                return RawHttpResponse(200, emptyMap(), ByteArrayInputStream(payload), payload.size.toLong())
            }

            override fun cancelAllInFlight() {}
        }

        val script = """
            /*<studio-meta>
            {
              "schemaVersion": 90,
              "title": "Pre-Flight Full Test",
              "defaultDurationSeconds": 6,
              "onlineAssets": {
                "hdri": "studio_small_09",
                "photos": [{"alias": "bg_dew", "query": "botanical morning dew"}],
                "fonts": [{"family": "Syne", "weights": [700]}],
                "icons": ["lucide:sparkles"],
                "lotties": [{"alias": "pulse", "url": "https://assets.lottiefiles.com/packages/lf20_pulse.json"}]
              }
            }
            </studio-meta>*/
            online.drawPhoto(ctx, "bg_dew", 0, 0, W, H);
        """.trimIndent()

        val tempDir = Files.createTempDirectory("preflight_e2e_test").toFile()
        try {
            val vault = VaultCacheManager(tempDir)
            val downloader = SecureAssetDownloader(controller, transport)
            val resolver = PreFlightResolver(
                vaultCacheManager = vault,
                networkModeController = controller,
                downloader = downloader,
                polyHavenProvider = PolyHavenProvider(downloader),
                stockPhotoProvider = StockPhotoProvider(downloader, null),
                googleFontsProvider = GoogleFontsProvider(downloader),
                iconifyProvider = IconifyProvider(downloader),
                lottieProvider = LottieProvider(downloader)
            )

            // 1. Run Pre-Flight Resolution in ONLINE mode
            val res1 = resolver.resolveAll(script, currentLock = ProjectAssetLock.EMPTY)
            assertTrue(res1.isOnlineModeActive)
            assertTrue("Expected zero fallbacks on healthy online resolution", res1.fallbackNotices.isEmpty())
            assertNotNull(res1.hdriVaultUrl)
            assertTrue(res1.hdriVaultUrl!!.startsWith("https://appassets.androidplatform.net/vault/"))
            assertTrue(res1.photoVaultUrlsByAlias["bg_dew"]!!.startsWith("https://appassets.androidplatform.net/vault/"))
            assertTrue(res1.iconVaultUrlsById["lucide:sparkles"]!!.startsWith("https://appassets.androidplatform.net/vault/"))
            assertTrue(res1.lottieVaultUrlsByAlias["pulse"]!!.startsWith("https://appassets.androidplatform.net/vault/"))
            assertTrue(res1.injectedFontFaceCss.contains("https://appassets.androidplatform.net/vault/"))
            assertEquals(5, res1.updatedAssetLock.entries.size)

            val callsAfterFirstRun = networkCallCount.get()
            assertTrue("First run must have executed network requests", callsAfterFirstRun > 0)

            // 2. Switch to OFFLINE mode and re-run with the pinned ProjectAssetLock ->
            //    Must serve 100% of locked assets from /vault/ with ZERO additional network calls!
            controller.setMode(NetworkMode.OFFLINE)
            val planCached = resolver.buildPlan(script, currentLock = res1.updatedAssetLock)
            assertEquals(5, planCached.cachedCount)
            assertEquals(0, planCached.downloadNeededCount)

            val res2 = resolver.resolveAll(script, currentLock = res1.updatedAssetLock)
            assertEquals("Zero network calls may occur on cached AssetLock hit", callsAfterFirstRun, networkCallCount.get())
            assertEquals(res1.hdriVaultUrl, res2.hdriVaultUrl)
            assertEquals(res1.photoVaultUrlsByAlias["bg_dew"], res2.photoVaultUrlsByAlias["bg_dew"])

            // 3. Clear vault while in OFFLINE mode -> must produce fail-soft procedural fallback notices with 0 network calls
            vault.clearAll()
            val resOfflineFallback = resolver.resolveAll(script, currentLock = ProjectAssetLock.EMPTY)
            assertEquals(callsAfterFirstRun, networkCallCount.get())
            assertEquals(5, resOfflineFallback.fallbackNotices.size)
            assertTrue(resOfflineFallback.fallbackNotices.all { it.reasonIndonesian.contains("Mode Offline", ignoreCase = true) })
        } finally {
            tempDir.deleteRecursively()
        }
    }
}
