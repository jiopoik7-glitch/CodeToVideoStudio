package app.codetovideo.studio.render

import org.json.JSONObject
import java.util.UUID
import java.util.concurrent.CompletableFuture
import java.util.concurrent.ConcurrentHashMap
import java.util.concurrent.atomic.AtomicLong

/**
 * Official preview rendering profiles (v11.5 Q3).
 *
 * - [FAST_PLAYBACK]: Adaptive interactive playback (<= 540px width, 1x motion blur, 24-30 FPS target).
 * - [REFERENCE]: Export-identical pipeline & evaluation resolution on the same device/config.
 */
enum class PreviewProfile(val wireName: String, val displayLabel: String) {
    FAST_PLAYBACK("fast_playback", "Fast"),
    REFERENCE("reference", "Reference");

    companion object {
        fun fromWireName(raw: String?): PreviewProfile {
            return when (raw?.trim()?.lowercase()) {
                "reference" -> REFERENCE
                else -> FAST_PLAYBACK
            }
        }
    }
}

enum class BridgeChannel(val wireName: String) {
    LIFECYCLE("lifecycle"),
    SESSION("session"),
    PREVIEW("preview"),
    EXPORT("export"),
    PREFLIGHT("preflight"),
    SANDBOX("sandbox"),
    TELEMETRY("telemetry");

    companion object {
        fun fromWireName(raw: String?): BridgeChannel? {
            val clean = raw?.trim()?.lowercase() ?: return null
            return entries.firstOrNull { it.wireName == clean }
        }
    }
}

enum class BridgeErrorCode(val code: String) {
    TIMEOUT("E_BRIDGE_TIMEOUT"),
    CANCELLED("E_BRIDGE_CANCELLED"),
    STALE_SESSION("E_BRIDGE_STALE_SESSION"),
    DUPLICATE_RESPONSE("E_BRIDGE_DUPLICATE_RESPONSE"),
    PAYLOAD_TOO_LARGE("E_BRIDGE_PAYLOAD_TOO_LARGE"),
    RENDERER_CRASH("E_BRIDGE_RENDERER_CRASH"),
    RUNTIME_NOT_READY("E_BRIDGE_RUNTIME_NOT_READY"),
    INVALID_ENVELOPE("E_BRIDGE_INVALID_ENVELOPE"),
    EXECUTION_ERROR("E_BRIDGE_EXECUTION_ERROR")
}

data class BridgeError(
    val code: BridgeErrorCode,
    val message: String,
    val recoverable: Boolean = true
) {
    fun toJson(): JSONObject = JSONObject().apply {
        put("code", code.code)
        put("message", message)
        put("recoverable", recoverable)
    }
}

/**
 * Versioned BridgeProtocolV2 message envelope (future-compatible with Worker transport v12
 * without breaking the public user-script API).
 */
data class BridgeEnvelopeV2(
    val protocolVersion: Int = BridgeProtocolV2.PROTOCOL_VERSION,
    val requestId: String,
    val channel: BridgeChannel,
    val type: String,
    val projectSessionId: String,
    val sequence: Long,
    val payload: JSONObject = JSONObject()
) {
    fun toJson(): JSONObject = JSONObject().apply {
        put("protocolVersion", protocolVersion)
        put("requestId", requestId)
        put("channel", channel.wireName)
        put("type", type)
        put("projectSessionId", projectSessionId)
        put("sequence", sequence)
        put("payload", payload)
    }

    fun toJsonString(): String = toJson().toString()

    companion object {
        fun fromJson(json: JSONObject): BridgeEnvelopeV2? {
            val version = json.optInt("protocolVersion", 0)
            if (version != BridgeProtocolV2.PROTOCOL_VERSION) return null
            val requestId = json.optString("requestId", "").trim()
            val channel = BridgeChannel.fromWireName(json.optString("channel", "")) ?: return null
            val type = json.optString("type", "").trim()
            val sessionId = json.optString("projectSessionId", "").trim()
            val sequence = json.optLong("sequence", -1L)
            if (requestId.isEmpty() || type.isEmpty() || sequence < 0L) return null
            val payloadObj = json.optJSONObject("payload") ?: JSONObject()
            return BridgeEnvelopeV2(
                protocolVersion = version,
                requestId = requestId,
                channel = channel,
                type = type,
                projectSessionId = sessionId,
                sequence = sequence,
                payload = payloadObj
            )
        }
    }
}

/**
 * Compact per-frame preview delta payload guaranteed to stay strictly under [MAX_PREVIEW_DELTA_BYTES] (< 2 KB).
 * Stable project payloads (`sourceBody`, `props`, `mediaAssets`, `subtitles`, `audioReact`, `onlineAssetMap`)
 * are pushed once per session via `setProjectSession(...)`.
 */
data class CompactPreviewDelta(
    val projectSessionId: String,
    val requestId: String,
    val sequence: Long,
    val generation: Long,
    val frame: Int,
    val width: Int,
    val height: Int,
    val previewProfile: PreviewProfile,
    val mode: String = "preview",
    val token: String = "preview",
    val livePreview: Boolean = false,
    val motionBlurSamples: Int = 1
) {
    fun toJsonObject(): JSONObject = JSONObject().apply {
        put("protocolVersion", BridgeProtocolV2.PROTOCOL_VERSION)
        put("channel", if (mode == "export") BridgeChannel.EXPORT.wireName else if (mode == "preflight") BridgeChannel.PREFLIGHT.wireName else BridgeChannel.PREVIEW.wireName)
        put("requestId", requestId)
        put("projectSessionId", projectSessionId)
        put("sequence", sequence)
        put("generation", generation)
        put("frame", frame)
        put("W", width)
        put("H", height)
        put("previewProfile", previewProfile.wireName)
        put("mode", mode)
        put("token", token)
        put("livePreview", livePreview)
        put("motionBlurSamples", motionBlurSamples)
    }

    fun toJsonString(): String {
        val raw = toJsonObject().toString()
        val byteLen = raw.toByteArray(Charsets.UTF_8).size
        require(byteLen < BridgeProtocolV2.MAX_PREVIEW_DELTA_BYTES) {
            "CompactPreviewDelta exceeded 2 KB budget: $byteLen bytes"
        }
        return raw
    }
}

enum class BridgeDeliveryStatus {
    COMPLETED,
    IGNORED_UNKNOWN_REQUEST,
    REJECTED_STALE_SESSION,
    REJECTED_DUPLICATE_RESPONSE,
    REJECTED_CHANNEL_MISMATCH
}

/**
 * Pure JVM-testable BridgeProtocolV2 request/response tracker supporting:
 * - requestId correlation & channel routing
 * - monotonic sequence generation
 * - duplicate response protection
 * - stale session rejection & session invalidation
 * - explicit timeout & cancellation handling
 */
class BridgeRequestTracker<T>(
    private val clockMs: () -> Long = { System.currentTimeMillis() }
) {
    data class PendingRequest<T>(
        val requestId: String,
        val channel: BridgeChannel,
        val projectSessionId: String,
        val sequence: Long,
        val createdAtMs: Long,
        val timeoutMs: Long,
        val future: CompletableFuture<T>
    )

    private val sequenceGen = AtomicLong(0L)
    private val pending = ConcurrentHashMap<String, PendingRequest<T>>()
    private val completedIds = ConcurrentHashMap.newKeySet<String>()

    @Volatile
    var activeSessionId: String = newSessionId()
        private set

    fun nextSequence(): Long = sequenceGen.incrementAndGet()

    fun rotateSession(reason: String = "Session invalidated"): String {
        val next = newSessionId()
        activeSessionId = next
        cancelAll(BridgeError(BridgeErrorCode.STALE_SESSION, reason, recoverable = true))
        completedIds.clear()
        return next
    }

    fun registerRequest(
        channel: BridgeChannel,
        timeoutMs: Long = BridgeProtocolV2.DEFAULT_REQUEST_TIMEOUT_MS,
        requestId: String = UUID.randomUUID().toString(),
        projectSessionId: String = activeSessionId
    ): PendingRequest<T> {
        val seq = nextSequence()
        val req = PendingRequest<T>(
            requestId = requestId,
            channel = channel,
            projectSessionId = projectSessionId,
            sequence = seq,
            createdAtMs = clockMs(),
            timeoutMs = timeoutMs.coerceAtLeast(1L),
            future = CompletableFuture<T>()
        )
        pending[requestId] = req
        return req
    }

    fun completeResponse(
        requestId: String,
        channel: BridgeChannel,
        projectSessionId: String,
        value: T
    ): BridgeDeliveryStatus {
        if (projectSessionId.isNotEmpty() && projectSessionId != activeSessionId) {
            return BridgeDeliveryStatus.REJECTED_STALE_SESSION
        }
        val req = pending[requestId]
        if (req == null) {
            return if (completedIds.contains(requestId)) {
                BridgeDeliveryStatus.REJECTED_DUPLICATE_RESPONSE
            } else {
                BridgeDeliveryStatus.IGNORED_UNKNOWN_REQUEST
            }
        }
        if (req.channel != channel) {
            return BridgeDeliveryStatus.REJECTED_CHANNEL_MISMATCH
        }
        if (req.projectSessionId != projectSessionId && projectSessionId.isNotEmpty()) {
            return BridgeDeliveryStatus.REJECTED_STALE_SESSION
        }
        val removed = pending.remove(requestId, req)
        if (!removed) {
            return BridgeDeliveryStatus.REJECTED_DUPLICATE_RESPONSE
        }
        rememberCompleted(requestId)
        req.future.complete(value)
        return BridgeDeliveryStatus.COMPLETED
    }

    fun failResponse(
        requestId: String,
        channel: BridgeChannel,
        projectSessionId: String,
        error: BridgeError
    ): BridgeDeliveryStatus {
        if (projectSessionId.isNotEmpty() && projectSessionId != activeSessionId) {
            return BridgeDeliveryStatus.REJECTED_STALE_SESSION
        }
        val req = pending[requestId]
        if (req == null) {
            return if (completedIds.contains(requestId)) {
                BridgeDeliveryStatus.REJECTED_DUPLICATE_RESPONSE
            } else {
                BridgeDeliveryStatus.IGNORED_UNKNOWN_REQUEST
            }
        }
        if (req.channel != channel) {
            return BridgeDeliveryStatus.REJECTED_CHANNEL_MISMATCH
        }
        val removed = pending.remove(requestId, req)
        if (!removed) {
            return BridgeDeliveryStatus.REJECTED_DUPLICATE_RESPONSE
        }
        rememberCompleted(requestId)
        req.future.completeExceptionally(BridgeProtocolException(error))
        return BridgeDeliveryStatus.COMPLETED
    }

    fun cancelRequest(requestId: String, reason: String = "Request cancelled"): Boolean {
        val req = pending.remove(requestId) ?: return false
        rememberCompleted(requestId)
        req.future.completeExceptionally(
            BridgeProtocolException(BridgeError(BridgeErrorCode.CANCELLED, reason, recoverable = true))
        )
        return true
    }

    fun cancelAll(error: BridgeError = BridgeError(BridgeErrorCode.CANCELLED, "All pending requests cancelled")): Int {
        var count = 0
        val keys = pending.keys.toList()
        for (id in keys) {
            val req = pending.remove(id) ?: continue
            rememberCompleted(id)
            req.future.completeExceptionally(BridgeProtocolException(error))
            count++
        }
        return count
    }

    fun sweepExpired(nowMs: Long = clockMs()): Int {
        var expired = 0
        val snapshot = pending.values.toList()
        for (req in snapshot) {
            if (nowMs - req.createdAtMs >= req.timeoutMs) {
                if (pending.remove(req.requestId, req)) {
                    rememberCompleted(req.requestId)
                    req.future.completeExceptionally(
                        BridgeProtocolException(
                            BridgeError(
                                code = BridgeErrorCode.TIMEOUT,
                                message = "Bridge request ${req.requestId} (${req.channel.wireName}) timed out after ${req.timeoutMs}ms.",
                                recoverable = true
                            )
                        )
                    )
                    expired++
                }
            }
        }
        return expired
    }

    fun pendingCount(): Int = pending.size

    private fun rememberCompleted(requestId: String) {
        if (completedIds.size > 2048) {
            completedIds.clear()
        }
        completedIds.add(requestId)
    }

    companion object {
        fun newSessionId(): String = "sess_${UUID.randomUUID().toString().replace("-", "").take(16)}"
    }
}

class BridgeProtocolException(val bridgeError: BridgeError) : IllegalStateException(
    "[${bridgeError.code.code}] ${bridgeError.message}"
)

object BridgeProtocolV2 {
    const val PROTOCOL_VERSION = 2
    const val MAX_PREVIEW_DELTA_BYTES = 2048
    const val MAX_INBOUND_PAYLOAD_BYTES = WebViewSandboxPolicy.MAX_BRIDGE_PAYLOAD_CHARS
    const val DEFAULT_REQUEST_TIMEOUT_MS = 6_000L

    fun validatePayloadSize(rawJson: String, maxBytes: Int = MAX_INBOUND_PAYLOAD_BYTES): Boolean {
        return rawJson.toByteArray(Charsets.UTF_8).size <= maxBytes
    }

    fun buildSessionEnvelope(
        projectSessionId: String,
        sequence: Long,
        sessionPayload: JSONObject
    ): BridgeEnvelopeV2 {
        return BridgeEnvelopeV2(
            protocolVersion = PROTOCOL_VERSION,
            requestId = "session_$sequence",
            channel = BridgeChannel.SESSION,
            type = "setProjectSession",
            projectSessionId = projectSessionId,
            sequence = sequence,
            payload = sessionPayload
        )
    }
}
