package app.codetovideo.studio

import app.codetovideo.studio.core.ProjectMetadataParser
import app.codetovideo.studio.render.BoundedExportPipelineQueue
import app.codetovideo.studio.render.BridgeProtocolV12
import app.codetovideo.studio.render.ExportEventV12
import app.codetovideo.studio.render.FramePixelBufferValidator
import app.codetovideo.studio.render.QualityTierV12
import app.codetovideo.studio.render.RationalFrameClock
import app.codetovideo.studio.render.RenderModeV12
import app.codetovideo.studio.render.RenderTelemetryV12
import app.codetovideo.studio.render.TemporalAccumulationConfig
import app.codetovideo.studio.render.WebViewSandboxPolicy
import org.json.JSONObject
import org.junit.Assert.assertEquals
import org.junit.Assert.assertFalse
import org.junit.Assert.assertNotNull
import org.junit.Assert.assertNull
import org.junit.Assert.assertTrue
import org.junit.Assert.fail
import org.junit.Test
import java.io.File
import java.util.concurrent.CountDownLatch
import java.util.concurrent.TimeUnit
import java.util.concurrent.atomic.AtomicReference

class Phase1V12CoreEngineTest {

    @Test
    fun rationalFrameClock_isStrictlyMonotonicWithZeroDriftAcrossStandardAndBroadcastFps() {
        val clocks = listOf(
            RationalFrameClock(24L, 1L),
            RationalFrameClock(30L, 1L),
            RationalFrameClock(60L, 1L),
            RationalFrameClock.NTSC_29_97,
            RationalFrameClock.FILM_23_976
        )

        for (clock in clocks) {
            assertEquals("Frame 0 must align with audio origin 0 us", 0L, clock.ptsUs(0))
            assertEquals("Frame 0 must align with audio origin 0 ns", 0L, clock.ptsNs(0))

            var prevUs = -1L
            var prevNs = -1L
            // 10,800 frames = 6 minutes @ 30fps, 3 minutes @ 60fps — verifies zero drift & zero overflow
            for (f in 0..10_800) {
                val us = clock.ptsUs(f)
                val ns = clock.ptsNs(f)
                assertTrue("PTS us must strictly increase at frame $f ($us <= $prevUs)", us > prevUs)
                assertTrue("PTS ns must strictly increase at frame $f ($ns <= $prevNs)", ns > prevNs)
                prevUs = us
                prevNs = ns
            }
        }

        // Exact spot checks:
        // 30fps frame 30 = exactly 1,000,000 us
        assertEquals(1_000_000L, RationalFrameClock(30L, 1L).ptsUs(30))
        // 29.97fps (30000/1001) frame 30,000 = exactly 1,001,000,000 us (1001 seconds)
        assertEquals(1_001_000_000L, RationalFrameClock.NTSC_29_97.ptsUs(30_000))
        // 23.976fps (24000/1001) frame 24,000 = exactly 1,001,000,000 us
        assertEquals(1_001_000_000L, RationalFrameClock.FILM_23_976.ptsUs(24_000))
    }

    @Test
    fun boundedExportPipelineQueue_enforcesBackpressureFifoOrderAndFailurePropagation() {
        val queue = BoundedExportPipelineQueue<Int>(capacity = 1)
        val totalFrames = 48
        val received = mutableListOf<Int>()
        val producerDone = CountDownLatch(1)
        val consumerError = AtomicReference<Throwable?>(null)

        val consumer = Thread {
            try {
                while (true) {
                    val item = queue.takeNext(5_000L) ?: break
                    // Simulate slower MediaCodec encode so bounded capacity=1 exercises real backpressure
                    Thread.sleep(2L)
                    received.add(item)
                }
            } catch (t: Throwable) {
                consumerError.set(t)
            }
        }
        consumer.start()

        val producer = Thread {
            try {
                for (f in 0 until totalFrames) {
                    assertTrue(queue.offerBlocking(f, 5_000L))
                }
                queue.signalEndOfStream()
            } finally {
                producerDone.countDown()
            }
        }
        producer.start()

        assertTrue(producerDone.await(15L, TimeUnit.SECONDS))
        consumer.join(15_000L)
        assertNull("Consumer should finish cleanly", consumerError.get())
        assertEquals("Zero frame drops or duplicates", (0 until totalFrames).toList(), received)
        assertTrue(
            "Bounded capacity=1 queue must pause producer under slower consumer (waits=${queue.producerBackpressureWaits})",
            queue.producerBackpressureWaits > 0
        )

        // Failure propagation test
        val failQueue = BoundedExportPipelineQueue<Int>(capacity = 1)
        failQueue.fail(IllegalStateException("Simulated MediaCodec failure"))
        try {
            failQueue.takeNext(1_000L)
            fail("Expected failure to propagate to consumer")
        } catch (ex: IllegalStateException) {
            assertTrue(ex.message!!.contains("Simulated MediaCodec failure"))
        }
    }

    @Test
    fun framePixelBufferValidator_validatesDimensionsStrideAndOrientation() {
        val packed = FramePixelBufferValidator.validateRgbaFrame(
            width = 1080,
            height = 1920,
            actualByteLength = 1080 * 1920 * 4,
            verticalFlipped = true
        )
        assertEquals(1080 * 4, packed.rowStrideBytes)
        assertTrue(packed.verticalFlipped)

        // Custom aligned row stride (e.g., 64-byte aligned GPU readback)
        val alignedStride = 128 * 4
        val aligned = FramePixelBufferValidator.validateRgbaFrame(
            width = 120,
            height = 100,
            actualByteLength = alignedStride * 100,
            rowStrideBytes = alignedStride,
            verticalFlipped = false
        )
        assertEquals(alignedStride, aligned.rowStrideBytes)

        // Reject truncated buffer
        try {
            FramePixelBufferValidator.validateRgbaFrame(100, 100, 100 * 100 * 4 - 4)
            fail("Truncated buffer must be rejected")
        } catch (_: IllegalArgumentException) {
            // Expected
        }

        // Reject misaligned stride
        try {
            FramePixelBufferValidator.validateRgbaFrame(100, 100, 401 * 100, rowStrideBytes = 401)
            fail("Non-4-byte aligned stride must be rejected")
        } catch (_: IllegalArgumentException) {
            // Expected
        }
    }

    @Test
    fun renderTelemetryV12_preservesNullUnavailableMetricsAndExplicitMemoryEstimate() {
        val raw = JSONObject().apply {
            put("protocolVersion", BridgeProtocolV12.PROTOCOL_VERSION)
            put("schemaVersion", BridgeProtocolV12.SCHEMA_VERSION_V12)
            put("projectId", "proj_cinema_1")
            put("lifecycleState", "READY")
            put("contextGeneration", 2)
            put("renderMode", "CINEMA_EXPORT")
            put("qualityTier", "MOBILE_HIGH")
            put("frameIndex", 42)
            put("renderWidth", 1080)
            put("renderHeight", 1920)
            put("outputWidth", 1080)
            put("outputHeight", 1920)
            put("resolutionScale", 1.0)
            put("frameTimeMs", 18.4)
            put("jsEvalMs", 1.2)
            put("gpuSubmitMs", 9.8)
            put("readbackMs", 7.4)
            put("encodeMs", JSONObject.NULL)
            put("drawCalls", JSONObject.NULL)
            put("gpuMemoryEstimateBytes", 16_777_216L)
            put("requestedSampleCount", 8)
            put("activeSampleCount", 4)
            put("accumulationFormat", "RGBA16F")
            put("fallbackReason", "rgba32f_unavailable_using_rgba16f")
        }

        val parsed = RenderTelemetryV12.fromJson(raw)
        assertEquals(120, parsed.protocolVersion)
        assertEquals(RenderModeV12.CINEMA_EXPORT, parsed.renderMode)
        assertEquals(QualityTierV12.MOBILE_HIGH, parsed.qualityTier)
        assertEquals(18.4, parsed.frameTimeMs!!, 1e-6)
        assertNull("Unavailable encodeMs must remain null", parsed.encodeMs)
        assertNull("Unavailable drawCalls must remain null", parsed.drawCalls)
        assertEquals(16_777_216L, parsed.gpuMemoryEstimateBytes)
        assertEquals(8, parsed.requestedSampleCount)
        assertEquals(4, parsed.activeSampleCount)
        assertEquals("RGBA16F", parsed.accumulationFormat)
        assertNotNull(parsed.fallbackReason)

        val roundTrip = RenderTelemetryV12.fromJson(parsed.toJson())
        assertEquals(parsed, roundTrip)
    }

    @Test
    fun exportEventsV12_andTemporalConfig_serializeCanonicalProtocol120Envelopes() {
        val temporal = TemporalAccumulationConfig(enabled = true, sampleCount = 8, shutterAngle = 180.0)
        assertEquals(8, temporal.toJson().getInt("sampleCount"))

        val events: List<ExportEventV12> = listOf(
            ExportEventV12.Started("job_1", 1080, 1920, 30000L, 1001L, 180, 4),
            ExportEventV12.Progress("job_1", 45, 180, 25.0),
            ExportEventV12.FrameCompleted("job_1", 44, 1_468_133L, 14.5, 4.2),
            ExportEventV12.Warning("job_1", "W_TEMPORAL", "Downgraded to RGBA16F"),
            ExportEventV12.Failed("job_1", "E_CODEC", "Codec reset", recoverable = true),
            ExportEventV12.Completed("job_1", "content://media/video/1", 180, 4_200L)
        )
        val expectedTypes = listOf(
            "export.started",
            "export.progress",
            "export.frame.completed",
            "export.warning",
            "export.failed",
            "export.completed"
        )
        assertEquals(expectedTypes, events.map { it.toEnvelopeJson().getString("type") })
        assertTrue(events.all { it.toEnvelopeJson().getInt("protocolVersion") == 120 })
    }

    @Test
    fun webViewSandboxPolicy_allowsV12TelemetryAndContextEventsWhileRejectingUnknownTypes() {
        val allowed = listOf(
            "render.telemetry",
            "runtime.contextLost",
            "runtime.contextRestored",
            "runtime.contextRestoreFailed",
            "frame",
            "previewOk"
        )
        for (msgType in allowed) {
            val payload = JSONObject().put("protocolVersion", 120).put("type", msgType).toString()
            val validated = WebViewSandboxPolicy.validateBridgeOriginAndPayload(
                isMainFrame = true,
                sourceScheme = WebViewSandboxPolicy.ALLOWED_SCHEME,
                sourceHost = WebViewSandboxPolicy.ALLOWED_HOST,
                rawPayload = payload
            )
            assertNotNull("Allowed bridge message type '$msgType' must pass validation", validated)
        }

        // Untrusted message types and non-main-frame / foreign origins remain strictly blocked
        for (blockedType in listOf("execShell", "evalArbitrary")) {
            val payload = JSONObject().put("protocolVersion", 120).put("type", blockedType).toString()
            assertNull(
                "Untrusted type '$blockedType' must be rejected",
                WebViewSandboxPolicy.validateBridgeOriginAndPayload(
                    isMainFrame = true,
                    sourceScheme = WebViewSandboxPolicy.ALLOWED_SCHEME,
                    sourceHost = WebViewSandboxPolicy.ALLOWED_HOST,
                    rawPayload = payload
                )
            )
        }
        assertNull(
            "Foreign host must be rejected even for allowed v12 message types",
            WebViewSandboxPolicy.validateBridgeOriginAndPayload(
                isMainFrame = true,
                sourceScheme = "https",
                sourceHost = "evil.example.com",
                rawPayload = JSONObject().put("type", "render.telemetry").toString()
            )
        )
    }

    @Test
    fun projectMetadataParser_acceptsSchemaVersion120AndPreservesLegacySchemas() {
        val v120Source = """
            /*<studio-meta>
            {"schemaVersion":120,"title":"Aether Cinema Test","fps":30,"duration":6,"width":1080,"height":1920}
            </studio-meta>*/
            export function setup(studio) {}
            export function onFrame(state) {}
        """.trimIndent()
        val parsed120 = ProjectMetadataParser.parse(v120Source)
        assertEquals(120, parsed120.schemaVersion)
        assertEquals("Aether Cinema Test", parsed120.title)

        val v115Source = """
            /*<studio-meta>
            {"schemaVersion":115,"title":"Legacy 115","fps":30,"duration":5}
            </studio-meta>*/
            ctx.fillRect(0, 0, W, H);
        """.trimIndent()
        val parsed115 = ProjectMetadataParser.parse(v115Source)
        assertEquals(115, parsed115.schemaVersion)

        val v21Source = """
            /*<studio-meta>
            {"schemaVersion":21,"title":"Legacy 21","fps":24,"duration":4}
            </studio-meta>*/
            ctx.fillRect(0, 0, W, H);
        """.trimIndent()
        val parsed21 = ProjectMetadataParser.parse(v21Source)
        assertEquals(21, parsed21.schemaVersion)
    }

    @Test
    fun mediaCodecSurfaceEncoder_usesRationalClockAndHardwareGlesVerticalFlipUniform() {
        val root = findRepoRoot()
        val encoderSrc = File(root, "app/src/main/java/app/codetovideo/studio/render/MediaCodecSurfaceEncoder.kt").readText()
        assertTrue("MediaCodecSurfaceEncoder must use RationalFrameClock", encoderSrc.contains("RationalFrameClock"))
        assertTrue("MediaCodecSurfaceEncoder must validate RGBA frames", encoderSrc.contains("FramePixelBufferValidator.validateRgbaFrame"))
        assertTrue("EncoderEglRenderer must support hardware GLES uFlipY orientation correction", encoderSrc.contains("uFlipY"))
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
