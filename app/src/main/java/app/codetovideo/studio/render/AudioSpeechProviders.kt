package app.codetovideo.studio.render

import android.content.Context
import android.os.Build
import android.speech.SpeechRecognizer
import app.codetovideo.studio.net.DomainAllowlist
import app.codetovideo.studio.net.SpeechByokHttpsTransport
import app.codetovideo.studio.security.ApiKeyProvider
import app.codetovideo.studio.security.SecureKeyVault
import org.json.JSONArray
import org.json.JSONObject
import java.util.Base64

/**
 * CodeToVideo Studio v12.0 (Phase 4) — Offline Speech Capability Probe & Optional BYOK Speech Providers.
 *
 * Security & Offline-First Guarantees (Section 3.1 & 3.2):
 * - Strictly optional; offline workflow works with zero API keys and zero network.
 * - Requires explicit user consent ([ByokConsentReceipt]) specifying exact audio asset disclosure
 *   before any audio bytes may leave the device.
 * - Reads keys solely from [SecureKeyVault] via [SecureKeyVault.withSecretChars] (wiping temporary
 *   character arrays immediately in `finally`).
 * - Redacts secrets from all errors/diagnostics and never persists keys in project JSON or wordTimestamps.json.
 * - Normalizes every provider response into one canonical [ProviderAlignmentResult] -> [WordTimestampsDocument]
 *   so raw provider JSON never leaks into the rendering API and confidence semantics remain explicitly labeled.
 */
data class OfflineSpeechAvailability(
    val bundledAcousticModelAvailable: Boolean = ForcedAlignmentEngine.BUNDLED_ACOUSTIC_MODEL_AVAILABLE,
    val androidOnDeviceRecognizerAvailable: Boolean,
    val note: String
)

data class ByokTransmissionDisclosure(
    val providerId: String,
    val endpointHost: String,
    val audioAssetId: String,
    val audioBytesLength: Int,
    val language: String,
    val summary: String
)

data class ByokConsentReceipt(
    val userExplicitlyApproved: Boolean,
    val disclosure: ByokTransmissionDisclosure,
    val approvedAtEpochMs: Long
)

data class ProviderAlignmentResult(
    val ok: Boolean,
    val provider: String,
    val modelId: String?,
    val providerRequestId: String?,
    val alignmentMethod: AlignmentMethod,
    val transcriptSource: TranscriptSource,
    val confidenceSemantics: String,
    val document: WordTimestampsDocument? = null,
    val errorCode: String? = null,
    val errorMessage: String? = null
)

interface SpeechAlignmentTransport {
    fun postMultipartWhisper(
        endpointUrl: String,
        authHeaderValue: CharArray,
        audioBytes: ByteArray,
        fileName: String,
        modelId: String,
        language: String
    ): Pair<Int, String>

    fun postJsonGemini(
        endpointUrl: String,
        apiKeyChars: CharArray,
        requestJson: String
    ): Pair<Int, String>
}

object OfflineSpeechCapabilityProbe {
    fun inspect(context: Context): OfflineSpeechAvailability {
        val onDeviceAvailable = if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.S) {
            runCatching { SpeechRecognizer.isOnDeviceRecognitionAvailable(context) }.getOrDefault(false)
        } else {
            false
        }
        return OfflineSpeechAvailability(
            bundledAcousticModelAvailable = ForcedAlignmentEngine.BUNDLED_ACOUSTIC_MODEL_AVAILABLE,
            androidOnDeviceRecognizerAvailable = onDeviceAvailable,
            note = if (onDeviceAvailable) {
                "Android API 31+ on-device SpeechRecognizer reports available; no bundled phoneme forced-alignment model is packaged in APK."
            } else {
                "No bundled offline ASR/forced-alignment model is packaged; use transcript-guided local alignment or optional BYOK."
            }
        )
    }
}

/**
 * Optional BYOK Speech Alignment Coordinator.
 * Enforces explicit consent, strict HTTPS allowlist, Keystore secret isolation, and canonical normalization.
 */
class ByokSpeechAlignmentCoordinator(
    private val keyVault: SecureKeyVault,
    private val transport: SpeechAlignmentTransport = SpeechByokHttpsTransport
) {
    fun buildDisclosure(
        providerId: String,
        endpointUrl: String,
        audioAssetId: String,
        audioBytes: ByteArray,
        language: String
    ): ByokTransmissionDisclosure {
        val (uri, _) = DomainAllowlist.validateAndParseUrl(
            endpointUrl,
            allowByokStockDomains = false,
            allowAiProviders = true
        )
        return ByokTransmissionDisclosure(
            providerId = providerId,
            endpointHost = uri.host.lowercase(),
            audioAssetId = audioAssetId,
            audioBytesLength = audioBytes.size,
            language = language,
            summary = "Will transmit ${audioBytes.size} bytes of audio asset '$audioAssetId' ($language) over HTTPS to ${uri.host.lowercase()} using your local BYOK key."
        )
    }

    fun requestWhisperWordAlignment(
        projectId: String,
        audioAssetId: String,
        audioBytes: ByteArray,
        sampleRate: Int,
        durationSec: Double,
        language: String,
        consent: ByokConsentReceipt?,
        endpointUrl: String = DEFAULT_WHISPER_ENDPOINT,
        modelId: String = "whisper-1"
    ): ProviderAlignmentResult {
        if (consent == null || !consent.userExplicitlyApproved || consent.disclosure.audioAssetId != audioAssetId) {
            return ProviderAlignmentResult(
                ok = false,
                provider = "whisper_byok",
                modelId = modelId,
                providerRequestId = null,
                alignmentMethod = AlignmentMethod.SPEECH_RECOGNITION_THEN_ALIGNMENT,
                transcriptSource = TranscriptSource.BYOK_PROVIDER,
                confidenceSemantics = "UNAVAILABLE_CONSENT_REQUIRED",
                errorCode = "E_BYOK_CONSENT_REQUIRED",
                errorMessage = "Explicit user consent disclosing audio transmission is required before calling a BYOK speech provider."
            )
        }
        if (!keyVault.hasKey(ApiKeyProvider.WHISPER)) {
            return ProviderAlignmentResult(
                ok = false,
                provider = "whisper_byok",
                modelId = modelId,
                providerRequestId = null,
                alignmentMethod = AlignmentMethod.SPEECH_RECOGNITION_THEN_ALIGNMENT,
                transcriptSource = TranscriptSource.BYOK_PROVIDER,
                confidenceSemantics = "UNAVAILABLE_KEY_MISSING",
                errorCode = "E_BYOK_KEY_MISSING",
                errorMessage = "Whisper BYOK API key is not configured in SecureKeyVault."
            )
        }

        return try {
            DomainAllowlist.validateAndParseUrl(endpointUrl, allowByokStockDomains = false, allowAiProviders = true)
            val responsePair = keyVault.withSecretChars(ApiKeyProvider.WHISPER) { keyChars ->
                transport.postMultipartWhisper(
                    endpointUrl = endpointUrl,
                    authHeaderValue = keyChars,
                    audioBytes = audioBytes,
                    fileName = "$audioAssetId.wav",
                    modelId = modelId,
                    language = language
                )
            } ?: return ProviderAlignmentResult(
                ok = false,
                provider = "whisper_byok",
                modelId = modelId,
                providerRequestId = null,
                alignmentMethod = AlignmentMethod.SPEECH_RECOGNITION_THEN_ALIGNMENT,
                transcriptSource = TranscriptSource.BYOK_PROVIDER,
                confidenceSemantics = "UNAVAILABLE_KEY_MISSING",
                errorCode = "E_BYOK_KEY_MISSING",
                errorMessage = "Whisper BYOK API key could not be read from SecureKeyVault."
            )

            val (statusCode, body) = responsePair
            if (statusCode !in 200..299) {
                return ProviderAlignmentResult(
                    ok = false,
                    provider = "whisper_byok",
                    modelId = modelId,
                    providerRequestId = null,
                    alignmentMethod = AlignmentMethod.SPEECH_RECOGNITION_THEN_ALIGNMENT,
                    transcriptSource = TranscriptSource.BYOK_PROVIDER,
                    confidenceSemantics = "PROVIDER_ERROR",
                    errorCode = "E_BYOK_HTTP_$statusCode",
                    errorMessage = keyVault.redactSecrets("Whisper BYOK request failed with HTTP $statusCode: ${body.take(240)}")
                )
            }
            normalizeWhisperResponse(
                rawJsonText = body,
                projectId = projectId,
                audioAssetId = audioAssetId,
                sampleRate = sampleRate,
                durationSec = durationSec,
                language = language,
                modelId = modelId
            )
        } catch (err: Throwable) {
            ProviderAlignmentResult(
                ok = false,
                provider = "whisper_byok",
                modelId = modelId,
                providerRequestId = null,
                alignmentMethod = AlignmentMethod.SPEECH_RECOGNITION_THEN_ALIGNMENT,
                transcriptSource = TranscriptSource.BYOK_PROVIDER,
                confidenceSemantics = "PROVIDER_ERROR",
                errorCode = "E_BYOK_PROVIDER_FAILED",
                errorMessage = keyVault.redactSecrets(err.message ?: err.javaClass.simpleName)
            )
        }
    }

    fun requestGeminiWordAlignment(
        projectId: String,
        audioAssetId: String,
        audioBytes: ByteArray,
        sampleRate: Int,
        durationSec: Double,
        language: String,
        consent: ByokConsentReceipt?,
        modelId: String = "gemini-2.5-flash"
    ): ProviderAlignmentResult {
        if (consent == null || !consent.userExplicitlyApproved || consent.disclosure.audioAssetId != audioAssetId) {
            return ProviderAlignmentResult(
                ok = false,
                provider = "gemini_byok",
                modelId = modelId,
                providerRequestId = null,
                alignmentMethod = AlignmentMethod.SPEECH_RECOGNITION_THEN_ALIGNMENT,
                transcriptSource = TranscriptSource.BYOK_PROVIDER,
                confidenceSemantics = "UNAVAILABLE_CONSENT_REQUIRED",
                errorCode = "E_BYOK_CONSENT_REQUIRED",
                errorMessage = "Explicit user consent disclosing audio transmission is required before calling Gemini BYOK."
            )
        }
        if (!keyVault.hasKey(ApiKeyProvider.GEMINI)) {
            return ProviderAlignmentResult(
                ok = false,
                provider = "gemini_byok",
                modelId = modelId,
                providerRequestId = null,
                alignmentMethod = AlignmentMethod.SPEECH_RECOGNITION_THEN_ALIGNMENT,
                transcriptSource = TranscriptSource.BYOK_PROVIDER,
                confidenceSemantics = "UNAVAILABLE_KEY_MISSING",
                errorCode = "E_BYOK_KEY_MISSING",
                errorMessage = "Gemini BYOK API key is not configured in SecureKeyVault."
            )
        }
        val endpointUrl = "https://generativelanguage.googleapis.com/v1beta/models/$modelId:generateContent"
        val encodedAudio = Base64.getEncoder().encodeToString(audioBytes)
        val reqObj = JSONObject().apply {
            put("contents", JSONArray().put(JSONObject().apply {
                put("parts", JSONArray().apply {
                    put(JSONObject().put("text", "Transcribe the audio ($language) and return strict JSON: {\"words\":[{\"word\":\"...\",\"startSec\":0.0,\"endSec\":0.3,\"confidence\":0.9}]}"))
                    put(JSONObject().put("inlineData", JSONObject().apply {
                        put("mimeType", "audio/wav")
                        put("data", encodedAudio)
                    }))
                })
            }))
        }

        return try {
            DomainAllowlist.validateAndParseUrl(endpointUrl, allowByokStockDomains = false, allowAiProviders = true)
            val responsePair = keyVault.withSecretChars(ApiKeyProvider.GEMINI) { keyChars ->
                transport.postJsonGemini(endpointUrl, keyChars, reqObj.toString())
            } ?: return ProviderAlignmentResult(
                ok = false,
                provider = "gemini_byok",
                modelId = modelId,
                providerRequestId = null,
                alignmentMethod = AlignmentMethod.SPEECH_RECOGNITION_THEN_ALIGNMENT,
                transcriptSource = TranscriptSource.BYOK_PROVIDER,
                confidenceSemantics = "UNAVAILABLE_KEY_MISSING",
                errorCode = "E_BYOK_KEY_MISSING",
                errorMessage = "Gemini BYOK key could not be read from SecureKeyVault."
            )
            val (code, body) = responsePair
            if (code !in 200..299) {
                return ProviderAlignmentResult(
                    ok = false,
                    provider = "gemini_byok",
                    modelId = modelId,
                    providerRequestId = null,
                    alignmentMethod = AlignmentMethod.SPEECH_RECOGNITION_THEN_ALIGNMENT,
                    transcriptSource = TranscriptSource.BYOK_PROVIDER,
                    confidenceSemantics = "PROVIDER_ERROR",
                    errorCode = "E_BYOK_HTTP_$code",
                    errorMessage = keyVault.redactSecrets("Gemini BYOK failed with HTTP $code: ${body.take(240)}")
                )
            }
            normalizeGeminiResponse(body, projectId, audioAssetId, sampleRate, durationSec, language, modelId)
        } catch (err: Throwable) {
            ProviderAlignmentResult(
                ok = false,
                provider = "gemini_byok",
                modelId = modelId,
                providerRequestId = null,
                alignmentMethod = AlignmentMethod.SPEECH_RECOGNITION_THEN_ALIGNMENT,
                transcriptSource = TranscriptSource.BYOK_PROVIDER,
                confidenceSemantics = "PROVIDER_ERROR",
                errorCode = "E_BYOK_PROVIDER_FAILED",
                errorMessage = keyVault.redactSecrets(err.message ?: err.javaClass.simpleName)
            )
        }
    }

    /**
     * Normalizes Whisper verbose_json response into canonical [WordTimestampsDocument].
     */
    fun normalizeWhisperResponse(
        rawJsonText: String,
        projectId: String,
        audioAssetId: String,
        sampleRate: Int,
        durationSec: Double,
        language: String,
        modelId: String
    ): ProviderAlignmentResult {
        val root = JSONObject(rawJsonText)
        val reqId = root.optString("request_id", "").takeIf { it.isNotBlank() }
        val wordsArr = root.optJSONArray("words")
            ?: return ProviderAlignmentResult(
                ok = false,
                provider = "whisper_byok",
                modelId = modelId,
                providerRequestId = reqId,
                alignmentMethod = AlignmentMethod.SPEECH_RECOGNITION_THEN_ALIGNMENT,
                transcriptSource = TranscriptSource.BYOK_PROVIDER,
                confidenceSemantics = "PROVIDER_REPORTED",
                errorCode = "E_BYOK_NO_WORDS",
                errorMessage = "Provider response did not include word-level timestamps."
            )

        val entries = mutableListOf<WordTimestampEntry>()
        for (i in 0 until wordsArr.length()) {
            val item = wordsArr.getJSONObject(i)
            val rawWord = item.optString("word", "").trim()
            if (rawWord.isEmpty()) continue
            val start = item.optDouble("start", Double.NaN).coerceIn(0.0, durationSec)
            val end = item.optDouble("end", start + 0.05).coerceIn(start + 0.005, durationSec + 0.01)
            val hasProb = item.has("probability") && !item.isNull("probability")
            val conf = if (hasProb) item.optDouble("probability", 0.75).coerceIn(0.0, 1.0) else 0.75
            entries += WordTimestampEntry(
                index = entries.size,
                word = rawWord,
                normalized = ForcedAlignmentEngine.normalizeComparisonKey(rawWord).ifBlank { rawWord.lowercase() },
                startSec = start,
                endSec = end,
                confidence = conf,
                confidenceType = WordTimestampEntry.CONFIDENCE_TYPE_PROVIDER,
                method = WordTimestampEntry.METHOD_BYOK_PROVIDER_WORD_TIMING,
                manualOverride = false,
                uncertain = conf < ForcedAlignmentEngine.UNCERTAIN_CONFIDENCE_THRESHOLD
            )
        }

        val doc = WordTimestampsDocument(
            projectId = projectId,
            audioAssetId = audioAssetId,
            transcriptSource = TranscriptSource.BYOK_PROVIDER,
            alignmentMethod = AlignmentMethod.SPEECH_RECOGNITION_THEN_ALIGNMENT,
            alignmentStatus = if (entries.isEmpty()) AlignmentStatus.FAILED else AlignmentStatus.READY,
            language = root.optString("language", language).ifBlank { language },
            sampleRate = sampleRate,
            durationSec = durationSec,
            words = entries,
            metadata = WordTimestampsMetadata(
                modelId = modelId,
                modelVersion = "provider-managed",
                alignmentParameters = mapOf("confidenceSemantics" to "PROVIDER_REPORTED_NOT_EQUIVALENT_TO_HEURISTIC"),
                warnings = listOf("Timestamps produced by external BYOK Whisper provider; confidence scores reflect provider-specific semantics."),
                providerName = "whisper_byok",
                providerRequestId = reqId
            )
        )
        return ProviderAlignmentResult(
            ok = entries.isNotEmpty(),
            provider = "whisper_byok",
            modelId = modelId,
            providerRequestId = reqId,
            alignmentMethod = doc.alignmentMethod,
            transcriptSource = doc.transcriptSource,
            confidenceSemantics = "PROVIDER_REPORTED_NOT_EQUIVALENT_TO_HEURISTIC",
            document = doc
        )
    }

    private fun normalizeGeminiResponse(
        rawJsonText: String,
        projectId: String,
        audioAssetId: String,
        sampleRate: Int,
        durationSec: Double,
        language: String,
        modelId: String
    ): ProviderAlignmentResult {
        val root = JSONObject(rawJsonText)
        val reqId = root.optString("responseId", "").takeIf { it.isNotBlank() }
        val text = root.optJSONArray("candidates")
            ?.optJSONObject(0)
            ?.optJSONObject("content")
            ?.optJSONArray("parts")
            ?.optJSONObject(0)
            ?.optString("text", "")
            ?.trim()
            .orEmpty()
        val jsonStart = text.indexOf('{')
        val jsonEnd = text.lastIndexOf('}')
        if (jsonStart < 0 || jsonEnd <= jsonStart) {
            return ProviderAlignmentResult(
                ok = false,
                provider = "gemini_byok",
                modelId = modelId,
                providerRequestId = reqId,
                alignmentMethod = AlignmentMethod.SPEECH_RECOGNITION_THEN_ALIGNMENT,
                transcriptSource = TranscriptSource.BYOK_PROVIDER,
                confidenceSemantics = "PROVIDER_REPORTED",
                errorCode = "E_BYOK_INVALID_JSON",
                errorMessage = "Gemini BYOK response did not contain valid JSON word timestamps."
            )
        }
        val parsed = JSONObject(text.substring(jsonStart, jsonEnd + 1))
        val wordsArr = parsed.optJSONArray("words") ?: JSONArray()
        val entries = mutableListOf<WordTimestampEntry>()
        for (i in 0 until wordsArr.length()) {
            val item = wordsArr.getJSONObject(i)
            val rawWord = item.optString("word", "").trim()
            if (rawWord.isEmpty()) continue
            val start = item.optDouble("startSec", 0.0).coerceIn(0.0, durationSec)
            val end = item.optDouble("endSec", start + 0.05).coerceIn(start + 0.005, durationSec + 0.01)
            val conf = item.optDouble("confidence", 0.7).coerceIn(0.0, 1.0)
            entries += WordTimestampEntry(
                index = entries.size,
                word = rawWord,
                normalized = ForcedAlignmentEngine.normalizeComparisonKey(rawWord).ifBlank { rawWord.lowercase() },
                startSec = start,
                endSec = end,
                confidence = conf,
                confidenceType = WordTimestampEntry.CONFIDENCE_TYPE_PROVIDER,
                method = WordTimestampEntry.METHOD_BYOK_PROVIDER_WORD_TIMING,
                manualOverride = false,
                uncertain = conf < ForcedAlignmentEngine.UNCERTAIN_CONFIDENCE_THRESHOLD
            )
        }
        val doc = WordTimestampsDocument(
            projectId = projectId,
            audioAssetId = audioAssetId,
            transcriptSource = TranscriptSource.BYOK_PROVIDER,
            alignmentMethod = AlignmentMethod.SPEECH_RECOGNITION_THEN_ALIGNMENT,
            alignmentStatus = if (entries.isEmpty()) AlignmentStatus.FAILED else AlignmentStatus.READY,
            language = language,
            sampleRate = sampleRate,
            durationSec = durationSec,
            words = entries,
            metadata = WordTimestampsMetadata(
                modelId = modelId,
                modelVersion = "provider-managed",
                alignmentParameters = mapOf("confidenceSemantics" to "PROVIDER_REPORTED_NOT_EQUIVALENT_TO_HEURISTIC"),
                warnings = listOf("Timestamps produced by external BYOK Gemini provider; confidence scores reflect provider-specific semantics."),
                providerName = "gemini_byok",
                providerRequestId = reqId
            )
        )
        return ProviderAlignmentResult(
            ok = entries.isNotEmpty(),
            provider = "gemini_byok",
            modelId = modelId,
            providerRequestId = reqId,
            alignmentMethod = doc.alignmentMethod,
            transcriptSource = doc.transcriptSource,
            confidenceSemantics = "PROVIDER_REPORTED_NOT_EQUIVALENT_TO_HEURISTIC",
            document = doc
        )
    }

    companion object {
        const val DEFAULT_WHISPER_ENDPOINT = "https://api.openai.com/v1/audio/transcriptions"
    }
}
