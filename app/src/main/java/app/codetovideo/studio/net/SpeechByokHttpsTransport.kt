package app.codetovideo.studio.net

import app.codetovideo.studio.render.SpeechAlignmentTransport
import app.codetovideo.studio.storage.BoundedInputStream
import app.codetovideo.studio.security.NetworkModeManager
import app.codetovideo.studio.security.OfflineBlockedException
import java.io.ByteArrayOutputStream
import java.io.DataOutputStream
import java.net.HttpURLConnection
import java.net.URL
import java.nio.charset.StandardCharsets
import java.util.UUID

/**
 * Single-Egress (Invariant I2) HTTPS transport for optional BYOK speech word-alignment providers
 * (Whisper-compatible & Gemini multimodal).
 *
 * Strictly confined inside `app.codetovideo.studio.net` and guarded by [NetworkModeManager] + [DomainAllowlist].
 */
object SpeechByokHttpsTransport : SpeechAlignmentTransport {
    private const val MAX_RESPONSE_BYTES = 5L * 1024L * 1024L

    override fun postMultipartWhisper(
        endpointUrl: String,
        authHeaderValue: CharArray,
        audioBytes: ByteArray,
        fileName: String,
        modelId: String,
        language: String
    ): Pair<Int, String> {
        if (!NetworkModeManager.currentController.isOnlineAllowed) {
            throw OfflineBlockedException()
        }
        DomainAllowlist.validateAndParseUrl(
            endpointUrl,
            allowByokStockDomains = false,
            allowAiProviders = true
        )
        val safeFileName = fileName.replace(Regex("[^A-Za-z0-9._-]"), "_").ifBlank { "audio.wav" }.take(80)
        val boundary = "----CTVBoundary${UUID.randomUUID().toString().replace("-", "")}"
        val bodyBytes = ByteArrayOutputStream().use { baos ->
            DataOutputStream(baos).use { dos ->
                fun writeField(name: String, value: String) {
                    dos.writeBytes("--$boundary\r\n")
                    dos.writeBytes("Content-Disposition: form-data; name=\"$name\"\r\n\r\n")
                    dos.write(value.toByteArray(StandardCharsets.UTF_8))
                    dos.writeBytes("\r\n")
                }
                writeField("model", modelId)
                writeField("response_format", "verbose_json")
                writeField("timestamp_granularities[]", "word")
                if (language.isNotBlank()) writeField("language", language.substringBefore('-'))
                dos.writeBytes("--$boundary\r\n")
                dos.writeBytes("Content-Disposition: form-data; name=\"file\"; filename=\"$safeFileName\"\r\n")
                dos.writeBytes("Content-Type: audio/wav\r\n\r\n")
                dos.write(audioBytes)
                dos.writeBytes("\r\n--$boundary--\r\n")
            }
            baos.toByteArray()
        }

        val conn = (URL(endpointUrl).openConnection() as HttpURLConnection).apply {
            requestMethod = "POST"
            connectTimeout = 15_000
            readTimeout = 60_000
            doOutput = true
            instanceFollowRedirects = false
            setRequestProperty("Authorization", "Bearer ${String(authHeaderValue)}")
            setRequestProperty("Content-Type", "multipart/form-data; boundary=$boundary")
        }
        return try {
            conn.outputStream.use { it.write(bodyBytes) }
            val code = conn.responseCode
            val stream = if (code in 200..299) conn.inputStream else conn.errorStream
            val text = stream?.use { input ->
                BoundedInputStream.readAllBounded(input, MAX_RESPONSE_BYTES).toString(StandardCharsets.UTF_8)
            }.orEmpty()
            code to text
        } finally {
            java.util.Arrays.fill(bodyBytes, 0.toByte())
            conn.disconnect()
        }
    }

    override fun postJsonGemini(
        endpointUrl: String,
        apiKeyChars: CharArray,
        requestJson: String
    ): Pair<Int, String> {
        if (!NetworkModeManager.currentController.isOnlineAllowed) {
            throw OfflineBlockedException()
        }
        DomainAllowlist.validateAndParseUrl(
            endpointUrl,
            allowByokStockDomains = false,
            allowAiProviders = true
        )
        val payloadBytes = requestJson.toByteArray(StandardCharsets.UTF_8)
        val conn = (URL(endpointUrl).openConnection() as HttpURLConnection).apply {
            requestMethod = "POST"
            connectTimeout = 15_000
            readTimeout = 60_000
            doOutput = true
            instanceFollowRedirects = false
            setRequestProperty("x-goog-api-key", String(apiKeyChars))
            setRequestProperty("Content-Type", "application/json; charset=utf-8")
        }
        return try {
            conn.outputStream.use { it.write(payloadBytes) }
            val code = conn.responseCode
            val stream = if (code in 200..299) conn.inputStream else conn.errorStream
            val text = stream?.use { input ->
                BoundedInputStream.readAllBounded(input, MAX_RESPONSE_BYTES).toString(StandardCharsets.UTF_8)
            }.orEmpty()
            code to text
        } finally {
            java.util.Arrays.fill(payloadBytes, 0.toByte())
            conn.disconnect()
        }
    }
}
