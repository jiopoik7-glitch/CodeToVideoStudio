package app.codetovideo.studio.security

import android.content.Context
import android.content.SharedPreferences

/**
 * Supported Bring-Your-Own-Key (BYOK) providers in CodeToVideoStudio v9.0.
 */
enum class ApiKeyProvider(
    val slotId: String,
    val displayName: String,
    val authHeaderName: String,
    val allowedHosts: Set<String>
) {
    GEMINI(
        slotId = "gemini_api_key",
        displayName = "Google Gemini AI",
        authHeaderName = "x-goog-api-key",
        allowedHosts = setOf("generativelanguage.googleapis.com")
    ),
    OPENROUTER(
        slotId = "openrouter_api_key",
        displayName = "OpenRouter AI",
        authHeaderName = "Authorization",
        allowedHosts = setOf("openrouter.ai")
    ),
    PEXELS(
        slotId = "pexels_api_key",
        displayName = "Pexels Stock",
        authHeaderName = "Authorization",
        allowedHosts = setOf("api.pexels.com")
    ),
    UNSPLASH(
        slotId = "unsplash_api_key",
        displayName = "Unsplash Stock",
        authHeaderName = "Authorization",
        allowedHosts = setOf("api.unsplash.com")
    ),
    PIXABAY(
        slotId = "pixabay_api_key",
        displayName = "Pixabay Stock",
        authHeaderName = "X-Pixabay-Key",
        allowedHosts = setOf("pixabay.com")
    ),
    WHISPER(
        slotId = "whisper_speech_api_key",
        displayName = "Whisper-Compatible Speech BYOK",
        authHeaderName = "Authorization",
        allowedHosts = setOf("api.openai.com", "api.groq.com")
    );

    companion object {
        fun fromSlotId(slotId: String): ApiKeyProvider? =
            entries.firstOrNull { it.slotId.equals(slotId.trim(), ignoreCase = true) }
    }
}

sealed class KeyValidationResult {
    data class Valid(val sanitizedKey: String) : KeyValidationResult()
    data class Invalid(val reasonIndonesian: String) : KeyValidationResult()
}

/**
 * Zero-Trust API Key Vault (Invariant I5 & Threat T4 Mitigation).
 *
 * Security Guarantees:
 * - Keys are encrypted at rest via [SecretStore] (AES-256-GCM).
 * - Basic format validation blocks control characters, whitespace injection, URL query strings,
 *   and HTML/script injection before storage.
 * - Keys are never serialized to Project Export JSON, never exposed to WebView JavascriptInterface,
 *   and are automatically redacted from logs/diagnostics via [redactAllKnownSecrets].
 * - Legacy plaintext keys in `"ctv_ai_director_prefs_v1"` are migrated and wiped on startup.
 */
class SecureKeyVault(private val secretStore: SecretStore) {

    fun validateKeyFormat(provider: ApiKeyProvider, rawInput: String): KeyValidationResult {
        val trimmed = rawInput.trim()
        if (trimmed.isEmpty()) {
            return KeyValidationResult.Invalid("API Key ${provider.displayName} tidak boleh kosong.")
        }
        if (trimmed.length < MIN_KEY_LENGTH) {
            return KeyValidationResult.Invalid("API Key ${provider.displayName} terlalu pendek (minimal $MIN_KEY_LENGTH karakter).")
        }
        if (trimmed.length > MAX_KEY_LENGTH) {
            return KeyValidationResult.Invalid("API Key ${provider.displayName} melebihi batas panjang maksimum ($MAX_KEY_LENGTH karakter).")
        }
        if (trimmed.any { it.isISOControl() || it == '\n' || it == '\r' || it == '\t' || it == ' ' }) {
            return KeyValidationResult.Invalid("API Key tidak boleh mengandung spasi, baris baru, atau karakter kontrol.")
        }
        if (trimmed.contains("http://", ignoreCase = true) ||
            trimmed.contains("https://", ignoreCase = true) ||
            trimmed.contains("?key=", ignoreCase = true) ||
            trimmed.contains("&key=", ignoreCase = true) ||
            trimmed.contains('<') ||
            trimmed.contains('>') ||
            trimmed.contains('"') ||
            trimmed.contains('\'')
        ) {
            return KeyValidationResult.Invalid("Masukkan hanya string API Key murni (tanpa URL, parameter query, atau tanda kutip).")
        }
        return KeyValidationResult.Valid(trimmed)
    }

    fun saveKey(provider: ApiKeyProvider, rawKey: String): KeyValidationResult {
        when (val result = validateKeyFormat(provider, rawKey)) {
            is KeyValidationResult.Valid -> {
                secretStore.putSecret(provider.slotId, result.sanitizedKey)
                return result
            }
            is KeyValidationResult.Invalid -> return result
        }
    }

    fun getKey(provider: ApiKeyProvider): String? {
        return secretStore.getSecret(provider.slotId)?.takeIf { it.isNotBlank() }
    }

    /**
     * Provides a temporary [CharArray] copy of the secret for header/request construction and
     * deterministically overwrites every character with `\u0000` in `finally` immediately after use.
     */
    fun <T> withSecretChars(provider: ApiKeyProvider, block: (CharArray) -> T): T? {
        val secret = getKey(provider) ?: return null
        val chars = secret.toCharArray()
        return try {
            block(chars)
        } finally {
            java.util.Arrays.fill(chars, '\u0000')
        }
    }

    fun hasKey(provider: ApiKeyProvider): Boolean {
        return secretStore.hasSecret(provider.slotId)
    }

    fun deleteKey(provider: ApiKeyProvider) {
        secretStore.removeSecret(provider.slotId)
    }

    fun clearAllKeys() {
        secretStore.clearAll()
    }

    fun isVaultHealthy(): Boolean = secretStore.isHardwareBacked()

    /**
     * Returns a masked preview for UI display only (e.g. `AIza••••••9xQ2`),
     * never exposing the middle secret characters.
     */
    fun getMaskedPreview(provider: ApiKeyProvider): String? {
        val secret = getKey(provider) ?: return null
        return maskSecretValue(secret)
    }

    /**
     * Redacts all currently stored API keys and common key patterns from any log, error, or diagnostic string.
     */
    fun redactSecrets(message: String?): String {
        if (message.isNullOrEmpty()) return ""
        var sanitized: String = message
        for (provider in ApiKeyProvider.entries) {
            val secret = getKey(provider)
            if (!secret.isNullOrBlank() && secret.length >= 8) {
                sanitized = sanitized.replace(secret, "[REDACTED_${provider.name}_KEY]")
            }
        }
        return redactCommonKeyPatterns(sanitized)
    }

    /**
     * One-way migration from v8.0 plaintext SharedPreferences (`ctv_ai_director_prefs_v1`).
     * Migrates non-blank keys into AES-256-GCM [SecretStore] and immediately removes the plaintext entries.
     */
    fun migrateLegacyPlaintextKeys(legacyPrefs: SharedPreferences) {
        val geminiKeys = listOf(LEGACY_KEY_GEMINI, LEGACY_KEY_GEMINI_CAMEL)
        val openRouterKeys = listOf(LEGACY_KEY_OPENROUTER, LEGACY_KEY_OPENROUTER_CAMEL)

        val editor = legacyPrefs.edit()
        var modified = false

        for (keyName in geminiKeys) {
            val raw = runCatching { legacyPrefs.getString(keyName, null) }.getOrNull()?.trim()
            if (!raw.isNullOrEmpty()) {
                if (!hasKey(ApiKeyProvider.GEMINI)) {
                    saveKey(ApiKeyProvider.GEMINI, raw)
                }
                editor.remove(keyName)
                modified = true
            } else if (legacyPrefs.contains(keyName)) {
                editor.remove(keyName)
                modified = true
            }
        }
        for (keyName in openRouterKeys) {
            val raw = runCatching { legacyPrefs.getString(keyName, null) }.getOrNull()?.trim()
            if (!raw.isNullOrEmpty()) {
                if (!hasKey(ApiKeyProvider.OPENROUTER)) {
                    saveKey(ApiKeyProvider.OPENROUTER, raw)
                }
                editor.remove(keyName)
                modified = true
            } else if (legacyPrefs.contains(keyName)) {
                editor.remove(keyName)
                modified = true
            }
        }
        if (modified) {
            editor.apply()
        }
    }

    companion object {
        const val MIN_KEY_LENGTH = 12
        const val MAX_KEY_LENGTH = 256
        private const val LEGACY_PREFS_NAME = "ctv_ai_director_prefs_v1"
        const val LEGACY_KEY_GEMINI = "gemini_key"
        const val LEGACY_KEY_OPENROUTER = "openrouter_key"
        const val LEGACY_KEY_GEMINI_CAMEL = "geminiKey"
        const val LEGACY_KEY_OPENROUTER_CAMEL = "openRouterKey"

        private val QUERY_KEY_REGEX = Regex("""([?&](?:key|api_key|apikey|client_id|access_token)=)(?!\[REDACTED)([^&\s"']+)""", RegexOption.IGNORE_CASE)
        private val BEARER_REGEX = Regex("""(Bearer\s+|Client-ID\s+)(?!\[REDACTED)([A-Za-z0-9._\-]{12,})""", RegexOption.IGNORE_CASE)
        private val GOOGLE_KEY_REGEX = Regex("""AIza[0-9A-Za-z_\-]{20,}""")
        private val SK_KEY_REGEX = Regex("""sk-[0-9A-Za-z_\-]{16,}""")

        fun maskSecretValue(secret: String): String {
            val clean = secret.trim()
            if (clean.length <= 8) return "••••••••"
            val prefix = clean.take(4)
            val suffix = clean.takeLast(4)
            return "$prefix••••••$suffix"
        }

        fun redactCommonKeyPatterns(input: String): String {
            var out = QUERY_KEY_REGEX.replace(input) { "${it.groupValues[1]}[REDACTED_KEY]" }
            out = BEARER_REGEX.replace(out) { "${it.groupValues[1]}[REDACTED_TOKEN]" }
            out = GOOGLE_KEY_REGEX.replace(out, "[REDACTED_GEMINI_KEY]")
            out = SK_KEY_REGEX.replace(out, "[REDACTED_API_KEY]")
            return out
        }

        fun redactSecrets(input: String?): String {
            if (input.isNullOrEmpty()) return ""
            val activeVault = instance
            return if (activeVault != null) {
                activeVault.redactSecrets(input)
            } else {
                redactCommonKeyPatterns(input)
            }
        }

        @Volatile
        private var instance: SecureKeyVault? = null

        fun getInstance(context: Context): SecureKeyVault {
            return instance ?: synchronized(this) {
                instance ?: SecureKeyVault(AndroidKeystoreSecretStore(context.applicationContext)).also { vault ->
                    val legacyPrefs = context.applicationContext.getSharedPreferences(
                        LEGACY_PREFS_NAME,
                        Context.MODE_PRIVATE
                    )
                    runCatching { vault.migrateLegacyPlaintextKeys(legacyPrefs) }
                    instance = vault
                }
            }
        }

        fun replaceInstanceForTesting(testVault: SecureKeyVault?) {
            instance = testVault
        }
    }
}
