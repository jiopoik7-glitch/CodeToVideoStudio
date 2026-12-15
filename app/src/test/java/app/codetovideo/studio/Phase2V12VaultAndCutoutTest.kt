package app.codetovideo.studio

import app.codetovideo.studio.render.BridgeProtocolV12
import app.codetovideo.studio.render.CutoutEventV12
import app.codetovideo.studio.render.VaultEventV12
import app.codetovideo.studio.render.WebViewSandboxPolicy
import app.codetovideo.studio.security.AssetPayloadValidator
import app.codetovideo.studio.security.ExpectedAssetFormat
import app.codetovideo.studio.security.MaliciousPayloadException
import app.codetovideo.studio.storage.CutoutConfig
import app.codetovideo.studio.storage.CutoutEngineMode
import app.codetovideo.studio.storage.OnDeviceCutoutEngine
import app.codetovideo.studio.storage.ProjectVaultManager
import org.junit.Assert.assertEquals
import org.junit.Assert.assertFalse
import org.junit.Assert.assertNotNull
import org.junit.Assert.assertTrue
import org.junit.Rule
import org.junit.Test
import org.junit.rules.TemporaryFolder
import java.io.File
import java.nio.ByteBuffer
import java.nio.ByteOrder
import java.nio.charset.StandardCharsets

class Phase2V12VaultAndCutoutTest {

    @get:Rule
    val tempFolder = TemporaryFolder()

    // =========================================================================
    // Helper binary builders (real PNG, JPEG, WebP, GLB, MP4 magic headers)
    // =========================================================================

    private fun buildValidPngBytes(w: Int = 16, h: Int = 16, argbFill: Int = 0xFF224488.toInt()): ByteArray {
        val pixels = IntArray(w * h) { argbFill }
        return OnDeviceCutoutEngine.encodeArgbToPngBytes(pixels, w, h)
    }

    private fun buildValidJpegHeaderBytes(w: Int = 32, h: Int = 24): ByteArray {
        return byteArrayOf(
            0xFF.toByte(), 0xD8.toByte(), // SOI
            0xFF.toByte(), 0xC0.toByte(), // SOF0
            0x00, 0x0B, // length = 11
            0x08, // precision
            ((h shr 8) and 0xFF).toByte(), (h and 0xFF).toByte(),
            ((w shr 8) and 0xFF).toByte(), (w and 0xFF).toByte(),
            0x01, 0x01, 0x11, 0x00,
            0xFF.toByte(), 0xD9.toByte()  // EOI
        )
    }

    private fun buildValidWebpLosslessHeaderBytes(w: Int = 32, h: Int = 32): ByteArray {
        val out = ByteArray(32)
        // RIFF....WEBPVP8L
        "RIFF".toByteArray().copyInto(out, 0)
        "WEBP".toByteArray().copyInto(out, 8)
        "VP8L".toByteArray().copyInto(out, 12)
        out[20] = 0x2F // VP8L signature
        val bits = ((w - 1) and 0x3FFF) or (((h - 1) and 0x3FFF) shl 14)
        out[21] = (bits and 0xFF).toByte()
        out[22] = ((bits ushr 8) and 0xFF).toByte()
        out[23] = ((bits ushr 16) and 0xFF).toByte()
        out[24] = ((bits ushr 24) and 0xFF).toByte()
        return out
    }

    private fun buildValidGlbBytes(): ByteArray {
        val rawJson = """{"asset":{"version":"2.0"},"nodes":[{"name":"root"}]}""".toByteArray(StandardCharsets.UTF_8)
        val padLen = (rawJson.size + 3) and 3.inv()
        val jsonChunk = ByteArray(padLen) { 0x20 }
        rawJson.copyInto(jsonChunk)
        val totalLen = 12 + 8 + padLen
        val buf = ByteBuffer.allocate(totalLen).order(ByteOrder.LITTLE_ENDIAN)
        buf.putInt(0x46546C67) // glTF
        buf.putInt(2)
        buf.putInt(totalLen)
        buf.putInt(padLen)
        buf.putInt(0x4E4F534A) // JSON
        buf.put(jsonChunk)
        return buf.array()
    }

    private fun buildValidMp4Bytes(): ByteArray {
        val buf = ByteBuffer.allocate(24).order(ByteOrder.BIG_ENDIAN)
        buf.putInt(20) // ftyp box size
        buf.put("ftyp".toByteArray(StandardCharsets.US_ASCII))
        buf.put("isom".toByteArray(StandardCharsets.US_ASCII))
        buf.putInt(512) // minor version
        buf.put("mp41".toByteArray(StandardCharsets.US_ASCII))
        buf.putInt(0)
        return buf.array()
    }

    // =========================================================================
    // 17.7 LOCAL ASSET VAULT TESTS
    // =========================================================================

    @Test
    fun `vault imports PNG JPEG WebP SVG GLB MP4 into project-scoped blobs with atomic manifest and SHA256`() {
        val projDir = tempFolder.newFolder("proj_vault_all")
        val events = mutableListOf<VaultEventV12>()

        val pngRes = ProjectVaultManager.importBytes(projDir, "proj_1", "hero_png", "hero.png", buildValidPngBytes(), "image/png", onEvent = { events += it })
        val jpgRes = ProjectVaultManager.importBytes(projDir, "proj_1", "bg_jpg", "bg.jpg", buildValidJpegHeaderBytes(), "image/jpeg")
        val webpRes = ProjectVaultManager.importBytes(projDir, "proj_1", "sticker_webp", "s.webp", buildValidWebpLosslessHeaderBytes(), "image/webp")
        val svgRes = ProjectVaultManager.importBytes(
            projDir, "proj_1", "brand_svg", "logo.svg",
            """<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 64 64"><circle cx="32" cy="32" r="28"/></svg>""".toByteArray(),
            "image/svg+xml"
        )
        val glbRes = ProjectVaultManager.importBytes(projDir, "proj_1", "bottle_glb", "bottle.glb", buildValidGlbBytes(), "model/gltf-binary")
        val mp4Res = ProjectVaultManager.importBytes(projDir, "proj_1", "clip_mp4", "clip.mp4", buildValidMp4Bytes(), "video/mp4")

        assertTrue(pngRes.ok)
        assertTrue(jpgRes.ok)
        assertTrue(webpRes.ok)
        assertTrue(svgRes.ok)
        assertTrue(glbRes.ok)
        assertTrue(mp4Res.ok)

        val manifest = ProjectVaultManager.loadManifest(projDir, "proj_1")
        assertEquals(ProjectVaultManager.MANIFEST_FORMAT, manifest.format)
        assertEquals(120, manifest.schemaVersion)
        assertEquals(6, manifest.assets.size)

        // All manifest paths must be relative under assets/blobs/
        manifest.assets.forEach { entry ->
            assertTrue("Relative path must start with assets/blobs/: ${entry.relativePath}", entry.relativePath.startsWith("assets/blobs/"))
            assertFalse(entry.relativePath.contains(".."))
            val resolved = ProjectVaultManager.resolveAsset(projDir, "proj_1", entry.alias, verifyChecksum = true)
            assertTrue("Resolve failed for ${entry.alias}: ${resolved.errorMessage}", resolved.ok)
            assertNotNull(resolved.file)
            assertTrue(resolved.localWebViewUrl!!.startsWith("https://appassets.androidplatform.net/project-vault/proj_1/assets/blobs/"))
        }

        // Verify canonical protocolVersion 120 VaultEventV12 events emitted
        assertTrue(events.any { it.eventType == "vault.import.request" && it.toEnvelopeJson().getInt("protocolVersion") == 120 })
        assertTrue(events.any { it.eventType == "vault.import.progress" })
        assertTrue(events.any { it.eventType == "vault.import.completed" })
    }

    @Test
    fun `vault rejects duplicate alias, path traversal, malicious SVG scripts, corrupted MP4, and recovers orphan tmp`() {
        val projDir = tempFolder.newFolder("proj_vault_sec")
        val png = buildValidPngBytes()

        val first = ProjectVaultManager.importBytes(projDir, "proj_sec", "product", "p.png", png, "image/png")
        assertTrue(first.ok)

        // Duplicate alias (case-insensitive) must fail cleanly without corrupting manifest
        val dup = ProjectVaultManager.importBytes(projDir, "proj_sec", "PRODUCT", "p2.png", png, "image/png")
        assertFalse(dup.ok)
        assertEquals("E_VAULT_DUPLICATE_ALIAS", dup.errorCode)

        // Path traversal in alias or filename rejected
        val badAlias = ProjectVaultManager.importBytes(projDir, "proj_sec", "../evil", "p.png", png)
        assertFalse(badAlias.ok)
        assertEquals("E_VAULT_INVALID_ALIAS", badAlias.errorCode)

        val badName = ProjectVaultManager.importBytes(projDir, "proj_sec", "ok_alias", "../../etc/passwd", png)
        assertFalse(badName.ok)
        assertEquals("E_VAULT_PATH_TRAVERSAL", badName.errorCode)

        // Malicious SVG with script gets sanitized (or rejected if unsafe)
        val dirtySvg = """<svg xmlns="http://www.w3.org/2000/svg"><script>alert(1)</script><rect width="10" height="10"/></svg>"""
        val svgRes = ProjectVaultManager.importBytes(projDir, "proj_sec", "clean_svg", "x.svg", dirtySvg.toByteArray(), "image/svg+xml")
        if (svgRes.ok) {
            val stored = ProjectVaultManager.resolveAsset(projDir, "proj_sec", "clean_svg").file!!.readText()
            assertFalse("Sanitized SVG must not contain <script>", stored.lowercase().contains("<script"))
        }

        // Invalid MP4 (no ftyp box) rejected
        val badMp4 = ProjectVaultManager.importBytes(projDir, "proj_sec", "fake_mp4", "bad.mp4", ByteArray(32) { 0x41 }, "video/mp4")
        assertFalse(badMp4.ok)
        assertEquals("E_VAULT_VALIDATION_FAILED", badMp4.errorCode)

        // Missing asset returns explicit error, never substitutes
        val missing = ProjectVaultManager.resolveAsset(projDir, "proj_sec", "does_not_exist")
        assertFalse(missing.ok)
        assertEquals("E_VAULT_ASSET_NOT_FOUND", missing.errorCode)

        // Interrupted tmp file recovery
        val orphanTmp = File(ProjectVaultManager.assetsDir(projDir), "manifest.json.12345.tmp")
        orphanTmp.writeText("{corrupted")
        assertTrue(orphanTmp.exists())
        val cleaned = ProjectVaultManager.recoverOrphanTempFiles(projDir)
        assertEquals(1, cleaned)
        assertFalse(orphanTmp.exists())
        // Committed manifest remains intact
        assertTrue(ProjectVaultManager.resolveAsset(projDir, "proj_sec", "product").ok)
    }

    // =========================================================================
    // 17.8 ON-DEVICE OFFLINE CUTOUT PIPELINE TESTS
    // =========================================================================

    @Test
    fun `on-device cutout removes studio backdrop, preserves subject edges, keeps original untouched, and reports honest offline capability`() {
        assertTrue(OnDeviceCutoutEngine.capabilities.offlineOnly)
        assertFalse(OnDeviceCutoutEngine.capabilities.bundledMlModelAvailable)

        // Build synthetic 32x32 image: white backdrop (0xFFFFFFFF) + rich crimson subject centered at [8..23, 8..23]
        // plus an interior bright highlight inside the subject (must NOT punch a hole!)
        val w = 32
        val h = 32
        val srcPixels = IntArray(w * h) { 0xFFFFFFFF.toInt() }
        for (y in 8..23) {
            for (x in 8..23) {
                srcPixels[y * w + x] = 0xFFD92644.toInt()
            }
        }
        // Interior white specular label inside subject
        for (y in 14..17) {
            for (x in 14..17) {
                srcPixels[y * w + x] = 0xFFFFFFFF.toInt()
            }
        }

        val projDir = tempFolder.newFolder("proj_cutout")
        val origPng = OnDeviceCutoutEngine.encodeArgbToPngBytes(srcPixels, w, h)
        val origImport = ProjectVaultManager.importBytes(projDir, "proj_c", "bottle_photo", "bottle.png", origPng, "image/png")
        assertTrue(origImport.ok)
        val origShaBefore = origImport.asset!!.sha256

        val cutoutEvents = mutableListOf<CutoutEventV12>()
        val result = OnDeviceCutoutEngine.createCutoutAssetFromPixels(
            projectDir = projDir,
            projectId = "proj_c",
            sourceAliasOrId = "bottle_photo",
            srcPixels = srcPixels,
            width = w,
            height = h,
            config = CutoutConfig(mode = CutoutEngineMode.EDGE_GUIDED_MATTING, sensitivity = 0.24f, edgeSoftness = 0.14f),
            onEvent = { cutoutEvents += it }
        )

        assertTrue("Cutout failed: ${result.errorMessage}", result.ok)
        assertFalse(result.bundledMlModelAvailable)
        assertTrue(result.offlineOnly)
        assertEquals(CutoutEngineMode.EDGE_GUIDED_MATTING, result.engineMode)
        assertTrue("Foreground pixels should be preserved", result.foregroundPixelCount >= 200)
        assertTrue("Background pixels should be transparent", result.transparentPixelCount >= 600)

        // Verify derived asset registered cleanly in vault and original asset is untouched!
        val outAsset = result.outputAsset!!
        assertEquals("bottle_photo_cutout", outAsset.alias)
        assertEquals("cutout", outAsset.type)
        assertEquals(origImport.asset.id, outAsset.derivedFromAssetId)

        val origAfter = ProjectVaultManager.resolveAsset(projDir, "proj_c", "bottle_photo", verifyChecksum = true)
        assertTrue(origAfter.ok)
        assertEquals(origShaBefore, origAfter.asset!!.sha256)

        val cutoutFile = ProjectVaultManager.resolveAsset(projDir, "proj_c", "bottle_photo_cutout", verifyChecksum = true).file!!
        val validatedCutout = AssetPayloadValidator.validateBytes(cutoutFile.readBytes(), ExpectedAssetFormat.PNG)
        assertEquals(w, validatedCutout.widthPx)
        assertEquals(h, validatedCutout.heightPx)

        // Verify pixel-level accuracy: corner is transparent, interior highlight is preserved opaque!
        val pxRes = OnDeviceCutoutEngine.processCutoutPixels(srcPixels, w, h, CutoutConfig(mode = CutoutEngineMode.EDGE_GUIDED_MATTING))
        assertEquals(0, (pxRes.pixels[0] ushr 24) and 0xFF)
        assertEquals(255, (pxRes.pixels[15 * w + 15] ushr 24) and 0xFF)

        // Verify chroma-key mode & border flood-fill mode also work deterministically
        val greenBackdrop = IntArray(w * h) { 0xFF00FF00.toInt() }
        for (y in 8..23) for (x in 8..23) greenBackdrop[y * w + x] = 0xFF2233AA.toInt()
        val chromaRes = OnDeviceCutoutEngine.processCutoutPixels(
            greenBackdrop, w, h,
            CutoutConfig(mode = CutoutEngineMode.CHROMA_KEY, chromaKeyRgb = 0x00FF00)
        )
        assertTrue(chromaRes.ok)
        assertEquals(0, (chromaRes.pixels[0] ushr 24) and 0xFF)
        assertEquals(255, (chromaRes.pixels[16 * w + 16] ushr 24) and 0xFF)

        val floodRes = OnDeviceCutoutEngine.processCutoutPixels(
            srcPixels, w, h,
            CutoutConfig(mode = CutoutEngineMode.BORDER_FLOOD_FILL)
        )
        assertTrue(floodRes.ok)

        // Verify failure handling on invalid/empty inputs
        val badDim = OnDeviceCutoutEngine.processCutoutPixels(IntArray(0), 0, 0)
        assertFalse(badDim.ok)
        assertEquals("E_CUTOUT_INVALID_IMAGE", badDim.errorCode)

        val allWhite = IntArray(16 * 16) { 0xFFFFFFFF.toInt() }
        val emptyMask = OnDeviceCutoutEngine.processCutoutPixels(allWhite, 16, 16)
        assertFalse(emptyMask.ok)
        assertEquals("E_CUTOUT_EMPTY_MASK", emptyMask.errorCode)

        // Verify protocolVersion 120 cutout.* events emitted in order
        assertEquals(listOf("cutout.start", "cutout.progress", "cutout.progress", "cutout.progress", "cutout.completed"),
            cutoutEvents.map { it.eventType })
        assertEquals(BridgeProtocolV12.PROTOCOL_VERSION, cutoutEvents.first().toEnvelopeJson().getInt("protocolVersion"))
    }

    // =========================================================================
    // 16.3 & 16.4 WEBVIEW SANDBOX POLICY FOR /project-vault/ & PHASE 2 BRIDGE
    // =========================================================================

    @Test
    fun `WebViewSandboxPolicy allows project-vault local origin and Phase 2 bridge types while blocking traversal and external hosts`() {
        assertTrue(
            WebViewSandboxPolicy.isAllowedLocalAssetUrl(
                "https://appassets.androidplatform.net/project-vault/proj_1/assets/blobs/abcdef.glb"
            )
        )
        assertFalse(
            WebViewSandboxPolicy.isAllowedLocalAssetUrl(
                "https://appassets.androidplatform.net/project-vault/proj_1/../../secret.txt"
            )
        )
        assertFalse(
            WebViewSandboxPolicy.isAllowedLocalAssetUrl(
                "https://cdn.example.com/project-vault/proj_1/assets/blobs/abcdef.glb"
            )
        )

        val vaultMsg = WebViewSandboxPolicy.validateBridgeOriginAndPayload(
            isMainFrame = true,
            sourceScheme = "https",
            sourceHost = WebViewSandboxPolicy.ALLOWED_HOST,
            rawPayload = """{"protocolVersion":120,"type":"vault.import.completed","projectId":"p1"}"""
        )
        assertNotNull(vaultMsg)

        val cutoutMsg = WebViewSandboxPolicy.validateBridgeOriginAndPayload(
            isMainFrame = true,
            sourceScheme = "https",
            sourceHost = WebViewSandboxPolicy.ALLOWED_HOST,
            rawPayload = """{"protocolVersion":120,"type":"cutout.completed","projectId":"p1"}"""
        )
        assertNotNull(cutoutMsg)
    }
}
