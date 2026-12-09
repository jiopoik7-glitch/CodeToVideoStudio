package app.codetovideo.studio

import app.codetovideo.studio.net.DomainAllowlist
import app.codetovideo.studio.net.VaultCacheManager
import app.codetovideo.studio.security.ApiKeyProvider
import app.codetovideo.studio.security.ExpectedAssetFormat
import app.codetovideo.studio.security.NetworkMode
import app.codetovideo.studio.security.NetworkModeController
import app.codetovideo.studio.security.NetworkModeManager
import app.codetovideo.studio.security.OfflineSwitchListener
import app.codetovideo.studio.security.SecretStore
import app.codetovideo.studio.security.SecureKeyVault
import org.junit.Assert.assertEquals
import org.junit.Assert.assertFalse
import org.junit.Assert.assertNotNull
import org.junit.Assert.assertNull
import org.junit.Assert.assertTrue
import org.junit.Test
import java.io.File
import java.nio.file.Files
import java.util.concurrent.atomic.AtomicInteger

class SecurityAndVaultV115Test {

    @Test
    fun networkModeController_preservesListenersWithoutDuplicatesAndAllowsCleanUnregister() {
        val ctrl = NetworkModeController(preferences = null, initialFeatureFlagUnlocked = true)
        val hits = AtomicInteger(0)
        val listener = OfflineSwitchListener { hits.incrementAndGet() }

        ctrl.registerOfflineSwitchListener(listener)
        ctrl.registerOfflineSwitchListener(listener) // duplicate must be ignored
        assertEquals(1, ctrl.snapshotListeners().size)

        // Simulate migration across controller re-initialization (F-009)
        val migrated = NetworkModeController(preferences = null, initialFeatureFlagUnlocked = true)
        ctrl.snapshotListeners().forEach { migrated.registerOfflineSwitchListener(it) }
        NetworkModeManager.replaceControllerForTesting(migrated)

        migrated.setMode(NetworkMode.ONLINE)
        migrated.setMode(NetworkMode.OFFLINE)
        assertEquals(1, hits.get())

        migrated.unregisterOfflineSwitchListener(listener)
        assertEquals(0, migrated.snapshotListeners().size)
        migrated.setMode(NetworkMode.OFFLINE)
        assertEquals(1, hits.get())
    }

    @Test
    fun vaultCacheManager_streamsSha256VerificationDetectsTamperAndDebouncesIndexWrites() {
        val dir = Files.createTempDirectory("ctv_vault_v115_test").toFile()
        try {
            val mgr = VaultCacheManager(vaultDir = dir, indexFlushDebounceMs = 400L)
            // Build a valid minimal PNG payload (> 64 KB to cross multiple streaming DigestInputStream buffers)
            val pngHeader = byteArrayOf(
                0x89.toByte(), 0x50, 0x4E, 0x47, 0x0D, 0x0A, 0x1A, 0x0A,
                0x00, 0x00, 0x00, 0x0D, 0x49, 0x48, 0x44, 0x52,
                0x00, 0x00, 0x00, 0x01, 0x00, 0x00, 0x00, 0x01,
                0x08, 0x06, 0x00, 0x00, 0x00, 0x1F, 0x15, 0xC4.toByte(), 0x89.toByte()
            )
            val payload = ByteArray(140_000) { idx ->
                if (idx < pngHeader.size) pngHeader[idx] else ((idx * 31) and 0xFF).toByte()
            }
            val entry = mgr.putValidatedAsset(
                url = "https://images.pexels.com/photos/12345/sample.png",
                rawBytes = payload,
                expectedFormat = ExpectedAssetFormat.PNG,
                provider = "pexels"
            )
            val expectedSha = DomainAllowlist.sha256Hex(payload)
            assertEquals(expectedSha, entry.contentSha256)

            val writesBeforeReads = mgr.totalIndexWritesForTesting
            // Multiple rapid read hits must NOT synchronously rewrite vault_index.json per read
            repeat(5) { step ->
                val f = mgr.getVerifiedFile(entry.vaultRelativePath, clockMs = 10_000L + step)
                assertNotNull(f)
                assertEquals(expectedSha, VaultCacheManager.computeStreamingSha256(f!!))
            }
            assertEquals(
                "Debounced read hits should not synchronously write index on every read",
                writesBeforeReads,
                mgr.totalIndexWritesForTesting
            )

            mgr.flushIndexNow()
            assertEquals(writesBeforeReads + 1L, mgr.totalIndexWritesForTesting)

            // Tamper with on-disk bytes -> streaming SHA-256 verification must reject & purge immediately
            val fileOnDisk = File(dir, entry.vaultRelativePath)
            fileOnDisk.appendBytes(byteArrayOf(0x42))
            assertNull(mgr.getVerifiedFile(entry.vaultRelativePath))
            assertFalse(fileOnDisk.exists())
        } finally {
            dir.deleteRecursively()
        }
    }

    @Test
    fun vaultCacheManager_sourceHasZeroFullFileReadBytesCalls() {
        val root = findRepoRoot()
        val src = File(root, "app/src/main/java/app/codetovideo/studio/net/VaultCacheManager.kt").readText()
        assertFalse("VaultCacheManager must not call readBytes()", src.contains(".readBytes()"))
        assertTrue("VaultCacheManager must use DigestInputStream", src.contains("DigestInputStream"))
    }

    @Test
    fun secureKeyVault_zeroesTemporaryCharArrayCopiesAndRedactsSecrets() {
        val backing = mutableMapOf<String, String>()
        val store = object : SecretStore {
            override fun getSecret(key: String): String? = backing[key]
            override fun putSecret(key: String, value: String) { backing[key] = value }
            override fun removeSecret(key: String) { backing.remove(key) }
            override fun hasSecret(key: String): Boolean = backing.containsKey(key)
            override fun clearAll() { backing.clear() }
            override fun isHardwareBacked(): Boolean = true
        }
        val vault = SecureKeyVault(store)
        val fakeKey = "AIzaSyTestKey1234567890abcdef"
        vault.saveKey(ApiKeyProvider.GEMINI, fakeKey)

        var capturedRef: CharArray? = null
        val len = vault.withSecretChars(ApiKeyProvider.GEMINI) { chars ->
            capturedRef = chars
            assertEquals(fakeKey, String(chars))
            chars.size
        }
        assertEquals(fakeKey.length, len)
        assertNotNull(capturedRef)
        assertTrue("Temporary CharArray must be zeroed in finally", capturedRef!!.all { it == '\u0000' })

        val redacted = vault.redactSecrets("Error calling API with key=$fakeKey")
        assertFalse(redacted.contains(fakeKey))
        assertTrue(redacted.contains("[REDACTED"))
    }

    @Test
    fun instantProxy_isCompletelyPurgedFromAiAndUiSources() {
        val root = findRepoRoot()
        val aiSrc = File(root, "app/src/main/java/app/codetovideo/studio/ai/AiVideoDirector.kt").readText()
        val uiSrc = File(root, "app/src/main/java/app/codetovideo/studio/ui/AiCreatorScreen.kt").readText()
        assertFalse("INSTANT_PROXY must be removed from AiVideoDirector", aiSrc.contains("INSTANT_PROXY"))
        assertFalse("proxyUrl must be removed from AiVideoDirector", aiSrc.contains("val proxyUrl"))
        assertFalse("INSTANT_PROXY must be removed from AiCreatorScreen", uiSrc.contains("INSTANT_PROXY"))
        assertFalse("proxyUrl must be removed from AiCreatorScreen", uiSrc.contains("proxyUrl"))
    }

    @Test
    fun studioJs_hidesStudioNativeInsidePrivateClosureAndFailsClosedOnPreFlight() {
        val root = findRepoRoot()
        val studioJs = File(root, "app/src/main/assets/web/studio.js").readText()
        assertTrue("studio.js must capture nativeBridge in private closure", studioJs.contains("const nativeBridge ="))
        assertTrue("studio.js must strip/freeze global window.studioNative", studioJs.contains("Object.defineProperty(window, 'studioNative'"))
        assertTrue("studio.js must expose setProjectSession", studioJs.contains("window.setProjectSession ="))
        assertTrue("studio.js runPreFlight must fail closed", studioJs.contains("E_PREFLIGHT_UNAVAILABLE"))
    }

    private fun findRepoRoot(): File {
        var cur = File(System.getProperty("user.dir") ?: ".").canonicalFile
        repeat(5) {
            if (File(cur, "settings.gradle.kts").exists()) return cur
            cur = cur.parentFile ?: return cur
        }
        return cur
    }
}
