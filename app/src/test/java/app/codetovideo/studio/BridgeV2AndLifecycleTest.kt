package app.codetovideo.studio

import app.codetovideo.studio.render.BridgeChannel
import app.codetovideo.studio.render.BridgeDeliveryStatus
import app.codetovideo.studio.render.BridgeEnvelopeV2
import app.codetovideo.studio.render.BridgeError
import app.codetovideo.studio.render.BridgeErrorCode
import app.codetovideo.studio.render.BridgeProtocolException
import app.codetovideo.studio.render.BridgeProtocolV2
import app.codetovideo.studio.render.BridgeRequestTracker
import app.codetovideo.studio.render.CompactPreviewDelta
import app.codetovideo.studio.render.PreFlightDiagnosticReport
import app.codetovideo.studio.render.PreviewProfile
import app.codetovideo.studio.render.RendererRecoveryCallbacks
import app.codetovideo.studio.render.RuntimeLifecycleState
import app.codetovideo.studio.render.WebCanvasRuntime
import app.codetovideo.studio.render.WebViewLifecycleManager
import org.json.JSONObject
import org.junit.Assert.assertEquals
import org.junit.Assert.assertFalse
import org.junit.Assert.assertNotEquals
import org.junit.Assert.assertNotNull
import org.junit.Assert.assertTrue
import org.junit.Test
import java.io.File
import java.util.concurrent.ExecutionException

class BridgeV2AndLifecycleTest {

    @Test
    fun compactPreviewDelta_isStrictlyUnderTwoKilobytes() {
        val delta = CompactPreviewDelta(
            projectSessionId = BridgeRequestTracker.newSessionId(),
            requestId = "prev_42",
            sequence = 42L,
            generation = 99L,
            frame = 123,
            width = 540,
            height = 960,
            previewProfile = PreviewProfile.FAST_PLAYBACK,
            mode = "preview",
            token = "preview",
            livePreview = false,
            motionBlurSamples = 1
        )
        val json = delta.toJsonString()
        val byteLen = json.toByteArray(Charsets.UTF_8).size
        assertTrue("Expected < 2048 bytes, got $byteLen", byteLen < BridgeProtocolV2.MAX_PREVIEW_DELTA_BYTES)
        assertFalse("Preview delta must NOT contain full sourceBody", json.contains("sourceBody"))
        val parsed = JSONObject(json)
        assertEquals(2, parsed.getInt("protocolVersion"))
        assertEquals("fast_playback", parsed.getString("previewProfile"))
    }

    @Test
    fun bridgeEnvelopeV2_roundTripsCleanly() {
        val env = BridgeEnvelopeV2(
            protocolVersion = BridgeProtocolV2.PROTOCOL_VERSION,
            requestId = "req_100",
            channel = BridgeChannel.SESSION,
            type = "setProjectSession",
            projectSessionId = "sess_abcdef0123456789",
            sequence = 7L,
            payload = JSONObject().put("fps", 30)
        )
        val decoded = BridgeEnvelopeV2.fromJson(env.toJson())
        assertNotNull(decoded)
        assertEquals(env.requestId, decoded!!.requestId)
        assertEquals(env.channel, decoded.channel)
        assertEquals(env.projectSessionId, decoded.projectSessionId)
        assertEquals(env.sequence, decoded.sequence)
        assertEquals(30, decoded.payload.getInt("fps"))
    }

    @Test
    fun bridgeRequestTracker_enforcesCorrelationDuplicatesStaleSessionsAndTimeouts() {
        var now = 1_000L
        val tracker = BridgeRequestTracker<String>(clockMs = { now })
        val sessionA = tracker.activeSessionId

        val req1 = tracker.registerRequest(BridgeChannel.PREVIEW, timeoutMs = 500L, requestId = "r1")
        assertEquals(1, tracker.pendingCount())

        // Channel mismatch rejected
        assertEquals(
            BridgeDeliveryStatus.REJECTED_CHANNEL_MISMATCH,
            tracker.completeResponse("r1", BridgeChannel.EXPORT, sessionA, "wrong")
        )
        assertFalse(req1.future.isDone)

        // Valid completion succeeds
        assertEquals(
            BridgeDeliveryStatus.COMPLETED,
            tracker.completeResponse("r1", BridgeChannel.PREVIEW, sessionA, "ok_frame_1")
        )
        assertEquals("ok_frame_1", req1.future.get())

        // Duplicate response rejected
        assertEquals(
            BridgeDeliveryStatus.REJECTED_DUPLICATE_RESPONSE,
            tracker.completeResponse("r1", BridgeChannel.PREVIEW, sessionA, "dup")
        )

        // Timeout sweep fails expired request
        val req2 = tracker.registerRequest(BridgeChannel.EXPORT, timeoutMs = 300L, requestId = "r2")
        now += 350L
        assertEquals(1, tracker.sweepExpired(now))
        assertTrue(req2.future.isCompletedExceptionally)
        val err = try {
            req2.future.get()
            null
        } catch (ex: ExecutionException) {
            ex.cause as? BridgeProtocolException
        }
        assertNotNull(err)
        assertEquals(BridgeErrorCode.TIMEOUT, err!!.bridgeError.code)

        // Session rotation cancels pending requests and rejects stale session responses
        val req3 = tracker.registerRequest(BridgeChannel.PREFLIGHT, timeoutMs = 1_000L, requestId = "r3")
        val sessionB = tracker.rotateSession("Project switched")
        assertNotEquals(sessionA, sessionB)
        assertTrue(req3.future.isCompletedExceptionally)
        assertEquals(
            BridgeDeliveryStatus.REJECTED_STALE_SESSION,
            tracker.completeResponse("r3", BridgeChannel.PREFLIGHT, sessionA, "late")
        )
    }

    @Test
    fun bridgeRequestTracker_supportsExplicitCancellationAndErrorSerialization() {
        val tracker = BridgeRequestTracker<Int>()
        val req = tracker.registerRequest(BridgeChannel.EXPORT, requestId = "c1")
        assertTrue(tracker.cancelRequest("c1", "User stopped export"))
        assertTrue(req.future.isCompletedExceptionally)

        val errJson = BridgeError(BridgeErrorCode.CANCELLED, "User stopped export", recoverable = true).toJson()
        assertEquals("E_BRIDGE_CANCELLED", errJson.getString("code"))
        assertTrue(errJson.getBoolean("recoverable"))
    }

    @Test
    fun lifecycleManager_enforcesExplicitTransitionTableAndEmitsStateFlowSnapshots() {
        val mgr = WebViewLifecycleManager(initialSessionId = "sess_init")
        assertEquals(RuntimeLifecycleState.Initializing, mgr.snapshot.value.state)

        // Invalid direct transition Initializing -> Rendering must be rejected
        assertFalse(mgr.transitionTo(RuntimeLifecycleState.Rendering))
        assertEquals(RuntimeLifecycleState.Initializing, mgr.currentState)

        // Valid transition Initializing -> Ready -> Preflighting -> Rendering -> Paused -> Ready -> Destroyed
        assertTrue(mgr.transitionTo(RuntimeLifecycleState.Ready))
        assertTrue(mgr.snapshot.value.ready)
        assertTrue(mgr.transitionTo(RuntimeLifecycleState.Preflighting))
        assertTrue(mgr.transitionTo(RuntimeLifecycleState.Rendering))
        assertTrue(mgr.transitionTo(RuntimeLifecycleState.Paused))
        assertTrue(mgr.transitionTo(RuntimeLifecycleState.Ready))
        assertTrue(mgr.transitionTo(RuntimeLifecycleState.Destroyed))
        assertFalse(mgr.snapshot.value.ready)

        // Destroyed is terminal
        assertFalse(mgr.transitionTo(RuntimeLifecycleState.Ready))
    }

    @Test
    fun lifecycleManager_executesCompleteTenStepOnRenderProcessGoneRecovery() {
        val mgr = WebViewLifecycleManager(initialSessionId = "sess_before_crash")
        assertTrue(mgr.transitionTo(RuntimeLifecycleState.Ready))

        val trace = mutableListOf<String>()
        var previewResumedState: RuntimeLifecycleState? = null

        val report = mgr.recoverFromRendererCrash(
            reason = "Simulated Chromium renderer OOM crash",
            callbacks = object : RendererRecoveryCallbacks {
                override fun cancelPendingBridgeAndFrameRequests(reason: String) {
                    assertEquals(RuntimeLifecycleState.Recovering, mgr.currentState)
                    trace += "cancelPending"
                }

                override fun failPendingPreFlight(reason: String) {
                    trace += "failPreFlight"
                }

                override fun invalidateProjectSessionAndRefs(): String {
                    trace += "invalidateSession"
                    return "sess_after_crash"
                }

                override fun releaseOwnedWebViewResources() {
                    trace += "releaseWebView"
                }

                override fun recreateWebView(): Boolean {
                    trace += "recreateWebView"
                    return true
                }

                override fun reloadTrustedLocalRuntime(): Boolean {
                    trace += "reloadRuntime"
                    return true
                }

                override fun restoreProjectSession(): Boolean {
                    trace += "restoreSession"
                    return true
                }

                override fun rerunFailClosedPreFlight(): Boolean {
                    trace += "rerunPreFlight"
                    return true
                }

                override fun resumePreviewIfReady() {
                    previewResumedState = mgr.currentState
                    trace += "resumePreview"
                }
            }
        )

        assertTrue(report.recovered)
        assertEquals(RuntimeLifecycleState.Ready, report.finalState)
        assertEquals("sess_after_crash", report.newSessionId)
        assertEquals(RuntimeLifecycleState.Ready, previewResumedState)
        assertEquals(10, report.completedSteps.size)
        assertEquals(
            listOf(
                "cancelPending",
                "failPreFlight",
                "invalidateSession",
                "releaseWebView",
                "recreateWebView",
                "reloadRuntime",
                "restoreSession",
                "rerunPreFlight",
                "resumePreview"
            ),
            trace
        )
        assertEquals(1, mgr.snapshot.value.recoveryAttempts)
    }

    @Test
    fun previewProfiles_differentiateFastPlaybackAndReferenceDimensions() {
        val (fastW, fastH) = WebCanvasRuntime.computePreviewDimensions(1080, 1920, PreviewProfile.FAST_PLAYBACK)
        val (refW, refH) = WebCanvasRuntime.computePreviewDimensions(1080, 1920, PreviewProfile.REFERENCE)

        assertEquals(540, fastW)
        assertEquals(960, fastH)
        assertEquals(1080, refW)
        assertEquals(1920, refH)
    }

    @Test
    fun preFlightBlockedFactory_isStrictlyFailClosed() {
        val blocked = PreFlightDiagnosticReport.blocked(
            summaryLabelId = "Pre-Flight Diblokir",
            errors = listOf("[E_TEST] Runtime tidak siap")
        )
        assertFalse(blocked.allowExport)
        assertEquals("BLOCKED BY ERRORS", blocked.status)
        assertTrue(blocked.blockingErrors.isNotEmpty())
    }

    @Test
    fun webCanvasRuntime_sourceEnforcesFailClosedPreFlightAndRemovesApi26Guard() {
        val root = findRepoRoot()
        val src = File(root, "app/src/main/java/app/codetovideo/studio/render/WebCanvasRuntime.kt").readText()
        assertFalse("Dead Build.VERSION_CODES.O guard should be removed for minSdk=29", src.contains("Build.VERSION_CODES.O"))
        assertTrue("BridgeProtocolV2 compact preview delta must be used", src.contains("CompactPreviewDelta("))
        assertTrue("setProjectSession must be wired", src.contains("window.setProjectSession"))
        assertTrue("PreFlight must fail closed when runtime is not ready", src.contains("E_PREFLIGHT_RUNTIME_NOT_READY"))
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
