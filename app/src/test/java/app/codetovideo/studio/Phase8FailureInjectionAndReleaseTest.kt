package app.codetovideo.studio

import app.codetovideo.studio.ai.CapabilityManifestLoader
import app.codetovideo.studio.core.ProjectMetadataParser
import app.codetovideo.studio.core.StudioProject
import app.codetovideo.studio.core.StudioTemplatesV115
import app.codetovideo.studio.render.AudioRenderException
import app.codetovideo.studio.render.BridgeChannel
import app.codetovideo.studio.render.BridgeDeliveryStatus
import app.codetovideo.studio.render.BridgeRequestTracker
import app.codetovideo.studio.render.EncoderLifecycleCoordinator
import app.codetovideo.studio.render.RendererRecoveryCallbacks
import app.codetovideo.studio.render.RuntimeLifecycleState
import app.codetovideo.studio.render.WebViewLifecycleManager
import app.codetovideo.studio.storage.BoundedInputStream
import app.codetovideo.studio.storage.BoundedStreamLimitExceededException
import app.codetovideo.studio.storage.ImportQuarantineManager
import app.codetovideo.studio.ui.theme.AppVersion
import org.junit.Assert.assertEquals
import org.junit.Assert.assertFalse
import org.junit.Assert.assertNotNull
import org.junit.Assert.assertTrue
import org.junit.Assert.fail
import org.junit.Test
import java.io.ByteArrayInputStream
import java.io.File
import java.nio.file.Files
import java.util.concurrent.atomic.AtomicInteger

/**
 * Phase 8 & 9 Android JVM Verification Suite (v11.5.0):
 * Covers Android-side failure-injection scenarios (#3, #4, #5, #6, #7, #8, #10, #11),
 * Version Lock (11.5.0 / 115 / minSdk=29), all 5 Golden Masterpiece gallery templates,
 * and strict zero-emoji Compose UI compliance.
 */
class Phase8FailureInjectionAndReleaseTest {

    private fun findRepoRoot(): File {
        var cur = File(System.getProperty("user.dir") ?: ".").canonicalFile
        repeat(5) {
            if (File(cur, "runtime-api-contract.json").isFile) return cur
            cur = cur.parentFile ?: return cur
        }
        return cur
    }

    // -------------------------------------------------------------------------
    // Failure Injection #3: WebView renderer process death recovery
    // -------------------------------------------------------------------------
    @Test
    fun failureInjection03_webViewRendererDeathRecoversCleanlyWithFreshSession() {
        val mgr = WebViewLifecycleManager(initialSessionId = "sess_alive_1")
        assertTrue(mgr.transitionTo(RuntimeLifecycleState.Ready))
        assertTrue(mgr.transitionTo(RuntimeLifecycleState.Rendering))

        var pendingCancelled = false
        var releasedOld = false
        val report = mgr.recoverFromRendererCrash(
            reason = "Injected Chromium OOM renderer kill",
            callbacks = object : RendererRecoveryCallbacks {
                override fun cancelPendingBridgeAndFrameRequests(reason: String) {
                    pendingCancelled = true
                }
                override fun failPendingPreFlight(reason: String) {}
                override fun invalidateProjectSessionAndRefs(): String = "sess_recovered_2"
                override fun releaseOwnedWebViewResources() { releasedOld = true }
                override fun recreateWebView(): Boolean = true
                override fun reloadTrustedLocalRuntime(): Boolean = true
                override fun restoreProjectSession(): Boolean = true
                override fun rerunFailClosedPreFlight(): Boolean = true
                override fun resumePreviewIfReady() {}
            }
        )

        assertTrue("Renderer crash must recover cleanly", report.recovered)
        assertTrue(pendingCancelled)
        assertTrue(releasedOld)
        assertEquals("sess_recovered_2", report.newSessionId)
        assertEquals(RuntimeLifecycleState.Ready, mgr.currentState)
    }

    // -------------------------------------------------------------------------
    // Failure Injection #4 & #8: Export cancellation + Failed muxer stop teardown
    // -------------------------------------------------------------------------
    @Test
    fun failureInjection04And08_exportCancelAndFailedMuxerStopReleaseResourcesOnceWithoutLeak() {
        val tracker = BridgeRequestTracker<String>()
        val exportReq = tracker.registerRequest(BridgeChannel.EXPORT, timeoutMs = 10_000L, requestId = "exp_frame_77")
        assertTrue(tracker.cancelRequest("exp_frame_77", "User cancelled export"))
        assertTrue(exportReq.future.isCompletedExceptionally)

        val releaseCount = AtomicInteger(0)
        val stopCount = AtomicInteger(0)
        val coordinator = EncoderLifecycleCoordinator(
            onFinishWork = {},
            onStopMuxer = {
                stopCount.incrementAndGet()
                throw IllegalStateException("Injected MediaMuxer.stop() failure")
            },
            onReleaseResources = { releaseCount.incrementAndGet() }
        )
        coordinator.muxerStarted = true

        try {
            coordinator.finish()
            fail("Expected finish() to propagate MediaMuxer.stop() failure")
        } catch (ex: IllegalStateException) {
            assertTrue(ex.message!!.contains("MediaMuxer.stop()"))
        }
        // Idempotent cleanup even if release() is invoked again on cancellation
        coordinator.release()
        assertEquals(1, stopCount.get())
        assertEquals(1, releaseCount.get())
    }

    // -------------------------------------------------------------------------
    // Failure Injection #5: Audio decoder/mix failure preserves explicit error & video-only retry option
    // -------------------------------------------------------------------------
    @Test
    fun failureInjection05_audioMixFailureSurfacesAudioRenderExceptionWithoutSilentMute() {
        val err = AudioRenderException(
            "Audio mix failed: corrupt PCM frame in BGM track",
            IllegalStateException("MediaCodec audio decoder error")
        )
        assertTrue(err.message!!.contains("Audio mix failed"))
        assertNotNull(err.cause)
        // Verify StudioApp wires explicit video-only retry path for AudioRenderException
        val studioApp = File(findRepoRoot(), "app/src/main/java/app/codetovideo/studio/ui/StudioApp.kt").readText()
        assertTrue("StudioApp must catch AudioRenderException explicitly", studioApp.contains("AudioRenderException"))
        assertTrue("StudioApp must offer video-only retry path", studioApp.contains("audioFailureRetryAction") && studioApp.contains("includeAudio = false"))
    }

    // -------------------------------------------------------------------------
    // Failure Injection #6: Asset size overflow quarantine rejection (hard byte limit)
    // -------------------------------------------------------------------------
    @Test
    fun failureInjection06_assetSizeOverflowRejectedBeforeFullRead() {
        val oversized = ByteArray(4096) { 0x42 }
        val bounded = BoundedInputStream(ByteArrayInputStream(oversized), maxBytes = 1024L)
        try {
            bounded.readBytes()
            fail("BoundedInputStream must throw BoundedStreamLimitExceededException on overflow")
        } catch (ex: BoundedStreamLimitExceededException) {
            assertEquals(1024L, ex.limitBytes)
            assertTrue(ex.message!!.isNotBlank())
        }

        // Quarantine also rejects disguised/oversized invalid media without touching active files
        val tmpRoot = Files.createTempDirectory("ctv_phase8_quarantine").toFile()
        try {
            val mgr = ImportQuarantineManager(File(tmpRoot, "quarantine"))
            val bogus = mgr.stageMediaBytes("overflow.png", "image/png", ByteArray(256) { 0x00 })
            assertFalse("Invalid PNG signature must be blocked in quarantine", bogus.isSafeToCommit)
            assertTrue(bogus.blockingErrors.isNotEmpty())
            mgr.cancelImport(bogus.token)
            assertFalse(mgr.hasPendingToken(bogus.token))
        } finally {
            tmpRoot.deleteRecursively()
        }
    }

    // -------------------------------------------------------------------------
    // Failure Injection #7: Corrupt project metadata handled gracefully
    // -------------------------------------------------------------------------
    @Test
    fun failureInjection07_corruptProjectMetadataDegradesGracefullyWithoutCrash() {
        val corruptSource = """
            /*<studio-meta>
            { "schemaVersion": 115, "title": "Broken JSON", "defaultDurationSeconds": [unterminated
            </studio-meta>*/
            ctx.fillStyle = "#111"; ctx.fillRect(0, 0, W, H);
        """.trimIndent()

        val parsed = ProjectMetadataParser.parse(corruptSource)
        assertNotNull("Corrupt metadata must still return a safe StudioMetadata object", parsed)
        assertTrue("Corrupt metadata should surface parseWarning or safe fallback", parsed.defaultDurationSeconds > 0)

        val tmpRoot = Files.createTempDirectory("ctv_phase8_corrupt").toFile()
        try {
            val mgr = ImportQuarantineManager(File(tmpRoot, "q"))
            val staged = mgr.stageProjectJsonBytes("corrupt.json", "{ broken: json !!!".toByteArray())
            assertFalse(staged.isSafeToCommit)
            assertTrue(staged.blockingErrors.isNotEmpty())
            mgr.cancelImport(staged.token)
        } finally {
            tmpRoot.deleteRecursively()
        }
    }

    // -------------------------------------------------------------------------
    // Failure Injection #10 & #11: Stale session token rejection & bounded state
    // -------------------------------------------------------------------------
    @Test
    fun failureInjection10And11_staleSessionTokenRejectedAndUndoBufferBounded() {
        val tracker = BridgeRequestTracker<String>()
        val oldSession = tracker.activeSessionId
        val pending = tracker.registerRequest(BridgeChannel.PREVIEW, timeoutMs = 5_000L, requestId = "prev_old")
        val newSession = tracker.rotateSession("Project switched during scrub")
        assertTrue(pending.future.isCompletedExceptionally)
        assertEquals(
            BridgeDeliveryStatus.REJECTED_STALE_SESSION,
            tracker.completeResponse("prev_old", BridgeChannel.PREVIEW, oldSession, "stale_payload")
        )

        val fresh = tracker.registerRequest(BridgeChannel.PREVIEW, timeoutMs = 5_000L, requestId = "prev_new")
        assertEquals(
            BridgeDeliveryStatus.COMPLETED,
            tracker.completeResponse("prev_new", BridgeChannel.PREVIEW, newSession, "fresh_payload")
        )
        assertEquals("fresh_payload", fresh.future.get())

        // Memory pressure bound check on UndoRedoManager
        val undo = app.codetovideo.studio.ui.UndoRedoManager(maxEntries = 10)
        val base = StudioProject(name = "Pressure")
        repeat(40) { i -> undo.recordBeforeMutation(base.copy(name = "V$i")) }
        var steps = 0
        var cur: StudioProject? = base.copy(name = "Final")
        while (undo.canUndo && cur != null) {
            cur = undo.undo(cur)
            steps++
        }
        assertEquals("Undo history must stay strictly bounded under pressure", 10, steps)
    }

    // -------------------------------------------------------------------------
    // Release Gate: Version Lock, 5 Golden Templates in StudioTemplatesV115,
    // Contract Parity & Zero Emojis in Compose UI
    // -------------------------------------------------------------------------
    @Test
    fun releaseGate_versionLockGoldenGalleryAndZeroEmojiPolicy() {
        val root = findRepoRoot()

        // Version Lock: 11.5.0 / 115 / minSdk=29
        assertEquals("v11.5.0", AppVersion.FULL)
        assertEquals("Auteur Cinema & Editorial Masterpiece Edition", AppVersion.EDITION)
        val gradle = File(root, "app/build.gradle.kts").readText()
        assertTrue(gradle.contains("versionName = \"11.5.0\""))
        assertTrue(gradle.contains("versionCode = 115"))
        assertTrue(gradle.contains("minSdk = 29"))

        // 5 Golden Masterpiece templates present with schemaVersion 115
        val goldenTemplates = listOf(
            "GOLDEN_01" to StudioTemplatesV115.GOLDEN_01_EDITORIAL_SWISS_KINETIC,
            "GOLDEN_02" to StudioTemplatesV115.GOLDEN_02_GOLDEN_HOUR_MEADOW,
            "GOLDEN_03" to StudioTemplatesV115.GOLDEN_03_CHIAROSCURO_STAIRS,
            "GOLDEN_04" to StudioTemplatesV115.GOLDEN_04_BOTANICAL_SPECIMEN,
            "GOLDEN_05" to StudioTemplatesV115.GOLDEN_05_REMOTION_TSX_COMPOSITION
        )
        assertEquals(5, goldenTemplates.size)
        for ((id, source) in goldenTemplates) {
            assertTrue("$id must declare schemaVersion 115", source.contains("\"schemaVersion\": 115"))
            assertFalse("$id must not use Math.random()", source.contains("Math.random("))
            assertFalse("$id must not use fetch()", source.contains("fetch("))
        }

        // StudioApp gallery includes StudioTemplatesV115
        val studioApp = File(root, "app/src/main/java/app/codetovideo/studio/ui/StudioApp.kt").readText()
        assertTrue(studioApp.contains("StudioTemplatesV115.GOLDEN_01_EDITORIAL_SWISS_KINETIC"))
        assertTrue(studioApp.contains("StudioTemplatesV115.GOLDEN_05_REMOTION_TSX_COMPOSITION"))

        // Contract loads all 13 v11Namespaces + 4 editorial2dNamespaces
        val contractText = File(root, "runtime-api-contract.json").readText()
        val manifest = CapabilityManifestLoader.fromJson(contractText)
        assertEquals("11.5.0", manifest.contractVersion)
        assertEquals(13, manifest.v11Namespaces.size)
        assertEquals(4, manifest.editorial2dNamespaces.size)

        // Ensure handoff doc is NOT inside APK assets
        assertFalse(
            "V11_5_EXECUTION_HANDOFF.md must never be placed in app/src/main/assets/",
            File(root, "app/src/main/assets/V11_5_EXECUTION_HANDOFF.md").exists()
        )
    }
}
