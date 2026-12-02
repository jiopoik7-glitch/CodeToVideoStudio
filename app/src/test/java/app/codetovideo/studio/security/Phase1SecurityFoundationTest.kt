package app.codetovideo.studio.security

import org.junit.Assert.assertEquals
import org.junit.Assert.assertFalse
import org.junit.Assert.assertNotEquals
import org.junit.Assert.assertNotNull
import org.junit.Assert.assertNull
import org.junit.Assert.assertTrue
import org.junit.Test
import java.io.File
import java.util.concurrent.atomic.AtomicInteger

class Phase1SecurityFoundationTest {

    private fun resolveRepoFile(relativePath: String): File {
        val candidates = listOf(
            File(relativePath),
            File("..", relativePath)
        )
        return candidates.firstOrNull { it.exists() }
            ?: throw IllegalStateException("Cannot locate $relativePath from working directory ${File(".").absolutePath}")
    }

    @Test
    fun networkMode_defaultsStrictlyToOfflineAndFiresKillSwitchListeners() {
        val controller = NetworkModeController(preferences = null)
        assertEquals(NetworkMode.OFFLINE, controller.currentMode)
        assertFalse(controller.isOnlineAllowed)

        val abortCount = AtomicInteger(0)
        val listener = OfflineSwitchListener { abortCount.incrementAndGet() }
        controller.registerOfflineSwitchListener(listener)

        // Transition to ONLINE
        assertEquals(NetworkMode.ONLINE, controller.setMode(NetworkMode.ONLINE))
        assertTrue(controller.isOnlineAllowed)
        assertEquals(0, abortCount.get())

        // Transition back to OFFLINE must immediately fire abort callback
        assertEquals(NetworkMode.OFFLINE, controller.setMode(NetworkMode.OFFLINE))
        assertFalse(controller.isOnlineAllowed)
        assertEquals(1, abortCount.get())

        // Explicit forceOfflineKillSwitch also fires callback
        controller.forceOfflineKillSwitch()
        assertEquals(2, abortCount.get())

        // Feature flag lock forces OFFLINE even if ONLINE is requested
        controller.onlineFeatureEnabled = false
        assertEquals(NetworkMode.OFFLINE, controller.setMode(NetworkMode.ONLINE))
        assertFalse(controller.isOnlineAllowed)
    }

    @Test
    fun aesGcmSecretCodec_usesRandomizedIvAndEnforcesAadSlotBinding() {
        val secretKey = AesGcmSecretCodec.createInMemorySecretKey()
        val codec = AesGcmSecretCodec { secretKey }

        val plainKey = "AIza" + "SyTestKey1234567890AbCdEfGhIjKlMnOp"
        val enc1 = codec.encrypt("vault_slot_gemini_api_key", plainKey)
        val enc2 = codec.encrypt("vault_slot_gemini_api_key", plainKey)

        // Randomized 12-byte GCM IV ensures identical plaintext produces distinct ciphertexts
        assertNotEquals(enc1, enc2)
        assertFalse(enc1.contains(plainKey))

        // Valid decryption with matching slot AAD
        assertEquals(plainKey, codec.decrypt("vault_slot_gemini_api_key", enc1))
        assertEquals(plainKey, codec.decrypt("vault_slot_gemini_api_key", enc2))

        // Cross-slot AAD mismatch must fail authentication and return null
        assertNull(codec.decrypt("vault_slot_pexels_api_key", enc1))

        // Tampered ciphertext must fail GCM tag verification and return null
        val tampered = enc1.dropLast(4) + "AAAA"
        assertNull(codec.decrypt("vault_slot_gemini_api_key", tampered))
    }

    @Test
    fun secureKeyVault_validatesFormatEncryptsAtRestAndRedactsLeaks() {
        val store = InMemoryEncryptedSecretStore()
        val vault = SecureKeyVault(store)

        // Reject invalid key formats
        assertTrue(vault.saveKey(ApiKeyProvider.GEMINI, "   ") is KeyValidationResult.Invalid)
        assertTrue(vault.saveKey(ApiKeyProvider.GEMINI, "short123") is KeyValidationResult.Invalid)
        assertTrue(vault.saveKey(ApiKeyProvider.GEMINI, "AIza" + "SyKeyWith\nNewline12345678") is KeyValidationResult.Invalid)
        assertTrue(vault.saveKey(ApiKeyProvider.GEMINI, "https://evil.com/?key=" + "AIza" + "Sy1234567890") is KeyValidationResult.Invalid)
        assertTrue(vault.saveKey(ApiKeyProvider.GEMINI, "<script>alert(1)</script>") is KeyValidationResult.Invalid)

        // Accept and encrypt valid keys
        val geminiSecret = "AIza" + "SyD9876543210ZyXwVuTsRqPoNmLkJiHgFe"
        val pexelsSecret = "563492ad6f91700001000001abcdef1234567890"
        assertTrue(vault.saveKey(ApiKeyProvider.GEMINI, "  $geminiSecret  ") is KeyValidationResult.Valid)
        assertTrue(vault.saveKey(ApiKeyProvider.PEXELS, pexelsSecret) is KeyValidationResult.Valid)

        assertTrue(vault.hasKey(ApiKeyProvider.GEMINI))
        assertEquals(geminiSecret, vault.getKey(ApiKeyProvider.GEMINI))

        // Raw stored envelope in memory must be encrypted ciphertext, not plaintext
        val rawEnvelope = store.inspectRawCiphertextEnvelope(ApiKeyProvider.GEMINI.slotId)
        assertNotNull(rawEnvelope)
        assertFalse(rawEnvelope!!.contains(geminiSecret))

        // Masked preview never exposes middle secret characters
        val masked = vault.getMaskedPreview(ApiKeyProvider.GEMINI)
        assertEquals("AIza••••••HgFe", masked)

        // Log / diagnostic redaction strips stored secrets and query/header token patterns
        val leakyLog = "Failed call to https://generativelanguage.googleapis.com/v1beta?key=$geminiSecret with header Authorization: Bearer $pexelsSecret"
        val redacted = vault.redactSecrets(leakyLog)
        assertFalse(redacted.contains(geminiSecret))
        assertFalse(redacted.contains(pexelsSecret))
        assertTrue(redacted.contains("[REDACTED_GEMINI_KEY]"))
        assertTrue(redacted.contains("[REDACTED_PEXELS_KEY]"))

        // Corrupting ciphertext self-heals cleanly without throwing
        store.corruptEnvelopeForTest(ApiKeyProvider.GEMINI.slotId, "corrupted_not_base64_gcm!!!")
        assertNull(vault.getKey(ApiKeyProvider.GEMINI))
        assertFalse(vault.hasKey(ApiKeyProvider.GEMINI))
    }

    @Test
    fun manifestAndProGuardHardening_enforcesCleartextBlockBackupExclusionAndLogStripping() {
        val manifest = resolveRepoFile("app/src/main/AndroidManifest.xml").readText()
        assertTrue(manifest.contains("""android:allowBackup="false""""))
        assertTrue(manifest.contains("""android:usesCleartextTraffic="false""""))
        assertTrue(manifest.contains("""android:networkSecurityConfig="@xml/network_security_config""""))
        assertTrue(manifest.contains("""android:dataExtractionRules="@xml/data_extraction_rules""""))
        assertTrue(manifest.contains("""android:fullBackupContent="@xml/backup_rules""""))
        assertTrue(manifest.contains("""android.webkit.WebView.EnableSafeBrowsing"""))

        val netConfig = resolveRepoFile("app/src/main/res/xml/network_security_config.xml").readText()
        assertTrue(netConfig.contains("""cleartextTrafficPermitted="false""""))
        assertTrue(netConfig.contains("""<certificates src="system" />"""))
        assertFalse(netConfig.contains("""<certificates src="user" />"""))

        val extractionRules = resolveRepoFile("app/src/main/res/xml/data_extraction_rules.xml").readText()
        assertTrue(extractionRules.contains("""<exclude domain="sharedpref" path="." />"""))

        val proguard = resolveRepoFile("app/proguard-rules.pro").readText()
        assertTrue(proguard.contains("-assumenosideeffects class android.util.Log"))
        assertTrue(proguard.contains("public static int d(...);"))
        assertTrue(proguard.contains("public static int v(...);"))
    }
}
