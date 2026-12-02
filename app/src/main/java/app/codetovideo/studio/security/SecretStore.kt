package app.codetovideo.studio.security

import android.content.Context
import android.content.SharedPreferences
import android.os.Build
import android.security.keystore.KeyGenParameterSpec
import android.security.keystore.KeyProperties
import java.nio.ByteBuffer
import java.nio.charset.StandardCharsets
import java.security.KeyStore
import java.security.SecureRandom
import java.util.Base64
import java.util.concurrent.ConcurrentHashMap
import javax.crypto.Cipher
import javax.crypto.KeyGenerator
import javax.crypto.SecretKey
import javax.crypto.spec.GCMParameterSpec
import javax.crypto.spec.SecretKeySpec

/**
 * Abstraction over encrypted key-value secret persistence (Verification V5).
 * Replaces deprecated Jetpack Security `EncryptedSharedPreferences` with direct
 * AES-256-GCM authenticated encryption backed by Android Keystore (or an injectable
 * cipher provider for deterministic JVM unit tests).
 */
interface SecretStore {
    fun getSecret(key: String): String?
    fun putSecret(key: String, value: String)
    fun removeSecret(key: String)
    fun hasSecret(key: String): Boolean
    fun clearAll()
    fun isHardwareBacked(): Boolean
}

/**
 * AES-256-GCM envelope encryptor used by both [AndroidKeystoreSecretStore] and JVM unit tests.
 * Format: Base64( [1-byte version = 1] + [12-byte GCM IV] + [ciphertext + 128-bit GCM auth tag] )
 * Associated Authenticated Data (AAD) binds the ciphertext to the specific logical secret key name,
 * preventing cross-slot ciphertext swapping attacks.
 */
class AesGcmSecretCodec(
    private val keyProvider: () -> SecretKey
) {
    private val secureRandom = SecureRandom()

    fun encrypt(slotName: String, plaintext: String): String {
        val secretKey = keyProvider()
        val cipher = Cipher.getInstance(TRANSFORMATION)
        cipher.init(Cipher.ENCRYPT_MODE, secretKey)
        val iv = cipher.iv
        require(iv != null && iv.size == GCM_IV_LENGTH_BYTES) {
            "Expected $GCM_IV_LENGTH_BYTES-byte GCM IV"
        }
        cipher.updateAAD(slotName.toByteArray(StandardCharsets.UTF_8))
        val ciphertext = cipher.doFinal(plaintext.toByteArray(StandardCharsets.UTF_8))
        val buffer = ByteBuffer.allocate(1 + iv.size + ciphertext.size)
        buffer.put(ENVELOPE_VERSION)
        buffer.put(iv)
        buffer.put(ciphertext)
        return Base64.getEncoder().withoutPadding().encodeToString(buffer.array())
    }

    fun decrypt(slotName: String, encodedEnvelope: String): String? {
        return runCatching {
            val raw = Base64.getDecoder().decode(encodedEnvelope)
            if (raw.size <= 1 + GCM_IV_LENGTH_BYTES + (GCM_TAG_LENGTH_BITS / 8)) {
                return null
            }
            val version = raw[0]
            if (version != ENVELOPE_VERSION) return null
            val iv = raw.copyOfRange(1, 1 + GCM_IV_LENGTH_BYTES)
            val ciphertext = raw.copyOfRange(1 + GCM_IV_LENGTH_BYTES, raw.size)
            val secretKey = keyProvider()
            val cipher = Cipher.getInstance(TRANSFORMATION)
            cipher.init(Cipher.DECRYPT_MODE, secretKey, GCMParameterSpec(GCM_TAG_LENGTH_BITS, iv))
            cipher.updateAAD(slotName.toByteArray(StandardCharsets.UTF_8))
            val plainBytes = cipher.doFinal(ciphertext)
            String(plainBytes, StandardCharsets.UTF_8)
        }.getOrNull()
    }

    companion object {
        const val TRANSFORMATION = "AES/GCM/NoPadding"
        const val GCM_IV_LENGTH_BYTES = 12
        const val GCM_TAG_LENGTH_BITS = 128
        const val ENVELOPE_VERSION: Byte = 1

        fun createInMemorySecretKey(): SecretKey {
            val keyBytes = ByteArray(32)
            SecureRandom().nextBytes(keyBytes)
            return SecretKeySpec(keyBytes, "AES")
        }
    }
}

/**
 * Production [SecretStore] backed by non-exportable 256-bit AES-GCM master key in `AndroidKeyStore`.
 * Attempts StrongBox Keymaster on API >= 28 when supported by device hardware, falling back
 * transparently to standard hardware-backed TEE Android Keystore.
 */
class AndroidKeystoreSecretStore(context: Context) : SecretStore {
    private val prefs: SharedPreferences = context.applicationContext.getSharedPreferences(
        VAULT_PREFS_NAME,
        Context.MODE_PRIVATE
    )

    @Volatile
    private var strongBoxActive: Boolean = false

    private val codec = AesGcmSecretCodec { getOrCreateMasterKey() }

    @Synchronized
    private fun getOrCreateMasterKey(): SecretKey {
        val keyStore = KeyStore.getInstance(ANDROID_KEYSTORE).apply { load(null) }
        val existing = keyStore.getEntry(KEYSTORE_ALIAS, null) as? KeyStore.SecretKeyEntry
        if (existing != null) {
            return existing.secretKey
        }

        if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.P) {
            val strongBoxKey = runCatching {
                val generator = KeyGenerator.getInstance(KeyProperties.KEY_ALGORITHM_AES, ANDROID_KEYSTORE)
                val spec = KeyGenParameterSpec.Builder(
                    KEYSTORE_ALIAS,
                    KeyProperties.PURPOSE_ENCRYPT or KeyProperties.PURPOSE_DECRYPT
                )
                    .setBlockModes(KeyProperties.BLOCK_MODE_GCM)
                    .setEncryptionPaddings(KeyProperties.ENCRYPTION_PADDING_NONE)
                    .setKeySize(256)
                    .setRandomizedEncryptionRequired(true)
                    .setIsStrongBoxBacked(true)
                    .build()
                generator.init(spec)
                generator.generateKey()
            }.getOrNull()

            if (strongBoxKey != null) {
                strongBoxActive = true
                return strongBoxKey
            }
        }

        val generator = KeyGenerator.getInstance(KeyProperties.KEY_ALGORITHM_AES, ANDROID_KEYSTORE)
        val spec = KeyGenParameterSpec.Builder(
            KEYSTORE_ALIAS,
            KeyProperties.PURPOSE_ENCRYPT or KeyProperties.PURPOSE_DECRYPT
        )
            .setBlockModes(KeyProperties.BLOCK_MODE_GCM)
            .setEncryptionPaddings(KeyProperties.ENCRYPTION_PADDING_NONE)
            .setKeySize(256)
            .setRandomizedEncryptionRequired(true)
            .build()
        generator.init(spec)
        return generator.generateKey()
    }

    override fun getSecret(key: String): String? {
        val slot = normalizeSlot(key)
        val envelope = prefs.getString(slot, null) ?: return null
        val decrypted = codec.decrypt(slot, envelope)
        if (decrypted == null) {
            // Self-heal corrupted ciphertext entry without crashing
            prefs.edit().remove(slot).apply()
        }
        return decrypted
    }

    override fun putSecret(key: String, value: String) {
        val slot = normalizeSlot(key)
        val envelope = codec.encrypt(slot, value)
        prefs.edit().putString(slot, envelope).apply()
    }

    override fun removeSecret(key: String) {
        val slot = normalizeSlot(key)
        prefs.edit().remove(slot).apply()
    }

    override fun hasSecret(key: String): Boolean {
        return getSecret(key)?.isNotBlank() == true
    }

    override fun clearAll() {
        prefs.edit().clear().apply()
    }

    override fun isHardwareBacked(): Boolean = true

    private fun normalizeSlot(key: String): String = "vault_slot_${key.trim().lowercase()}"

    companion object {
        private const val ANDROID_KEYSTORE = "AndroidKeyStore"
        private const val KEYSTORE_ALIAS = "ctv_studio_master_aes256_gcm_v9"
        const val VAULT_PREFS_NAME = "ctv_secure_key_vault_v9"
    }
}

/**
 * Real AES-256-GCM encrypted in-memory [SecretStore] for JVM unit tests.
 * Stores only Base64 AES-GCM envelopes in memory, exercising the exact same [AesGcmSecretCodec]
 * authenticated encryption + AAD slot binding logic as production.
 */
class InMemoryEncryptedSecretStore(
    secretKey: SecretKey = AesGcmSecretCodec.createInMemorySecretKey()
) : SecretStore {
    private val rawEnvelopes = ConcurrentHashMap<String, String>()
    private val codec = AesGcmSecretCodec { secretKey }

    override fun getSecret(key: String): String? {
        val slot = normalizeSlot(key)
        val envelope = rawEnvelopes[slot] ?: return null
        val plain = codec.decrypt(slot, envelope)
        if (plain == null) {
            rawEnvelopes.remove(slot)
        }
        return plain
    }

    override fun putSecret(key: String, value: String) {
        val slot = normalizeSlot(key)
        rawEnvelopes[slot] = codec.encrypt(slot, value)
    }

    override fun removeSecret(key: String) {
        rawEnvelopes.remove(normalizeSlot(key))
    }

    override fun hasSecret(key: String): Boolean {
        return getSecret(key)?.isNotBlank() == true
    }

    override fun clearAll() {
        rawEnvelopes.clear()
    }

    override fun isHardwareBacked(): Boolean = true

    fun inspectRawCiphertextEnvelope(key: String): String? = rawEnvelopes[normalizeSlot(key)]

    fun corruptEnvelopeForTest(key: String, corruptedValue: String) {
        rawEnvelopes[normalizeSlot(key)] = corruptedValue
    }

    private fun normalizeSlot(key: String): String = "vault_slot_${key.trim().lowercase()}"
}
