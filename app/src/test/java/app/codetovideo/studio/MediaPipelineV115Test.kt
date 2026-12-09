package app.codetovideo.studio

import android.media.MediaCodec
import app.codetovideo.studio.core.ProjectRepository
import app.codetovideo.studio.core.StudioProject
import app.codetovideo.studio.render.EncoderLifecycleCoordinator
import app.codetovideo.studio.render.MuxerTrackSequencer
import app.codetovideo.studio.render.VideoCapabilityResolver
import app.codetovideo.studio.render.VideoCodecCapabilitySpec
import app.codetovideo.studio.storage.BoundedInputStream
import app.codetovideo.studio.storage.BoundedStreamLimitExceededException
import org.junit.Assert.assertArrayEquals
import org.junit.Assert.assertEquals
import org.junit.Assert.assertFalse
import org.junit.Assert.assertTrue
import org.junit.Assert.fail
import org.junit.Test
import java.io.ByteArrayInputStream
import java.io.File
import java.io.InputStream
import java.nio.file.AtomicMoveNotSupportedException
import java.nio.file.Files
import java.util.concurrent.atomic.AtomicBoolean
import java.util.concurrent.atomic.AtomicInteger

class MediaPipelineV115Test {

    // -------------------------------------------------------------------------
    // 1. VideoCapabilityResolver
    // -------------------------------------------------------------------------
    @Test
    fun videoCapabilityResolver_prefersHardwareAndFallsBackWithAlignment() {
        val swCodec = VideoCodecCapabilitySpec(
            name = "c2.android.avc.encoder",
            isHardwareAccelerated = false,
            minWidth = 64, maxWidth = 1920,
            minHeight = 64, maxHeight = 1920,
            widthAlignment = 16, heightAlignment = 16,
            minBitrate = 250_000, maxBitrate = 20_000_000,
            supportsSizeAndRate = { w, h, fps -> w <= 1920 && h <= 1920 && fps <= 60.0 }
        )
        val hwCodec = VideoCodecCapabilitySpec(
            name = "c2.qti.avc.encoder",
            isHardwareAccelerated = true,
            minWidth = 96, maxWidth = 3840,
            minHeight = 96, maxHeight = 2160,
            widthAlignment = 16, heightAlignment = 16,
            minBitrate = 500_000, maxBitrate = 40_000_000,
            supportsSizeAndRate = { w, h, fps -> w <= 3840 && h <= 2160 && fps <= 60.0 }
        )

        val exact = VideoCapabilityResolver.resolve(listOf(swCodec, hwCodec), 1920, 1088, 30, "high")
        assertEquals("c2.qti.avc.encoder", exact.codecName)
        assertFalse(exact.adjustedFromRequested)
        assertEquals(1920, exact.width)
        assertEquals(1088, exact.height)

        // Unaligned height (1080 % 16 != 0) must fall back to aligned 1072
        val alignedFallback = VideoCapabilityResolver.resolve(listOf(swCodec, hwCodec), 1920, 1080, 30, "medium")
        assertEquals("c2.qti.avc.encoder", alignedFallback.codecName)
        assertTrue(alignedFallback.adjustedFromRequested)
        assertEquals(0, alignedFallback.width % 16)
        assertEquals(0, alignedFallback.height % 16)
        assertTrue(alignedFallback.bitRate in hwCodec.minBitrate..hwCodec.maxBitrate)
    }

    @Test
    fun videoCapabilityResolver_throwsClearErrorWhenNoCodecMatches() {
        val tinyCodec = VideoCodecCapabilitySpec(
            name = "c2.tiny.avc",
            isHardwareAccelerated = true,
            minWidth = 64, maxWidth = 640,
            minHeight = 64, maxHeight = 480,
            widthAlignment = 16, heightAlignment = 16,
            minBitrate = 100_000, maxBitrate = 2_000_000,
            supportsSizeAndRate = { _, _, fps -> fps <= 30.0 }
        )
        try {
            VideoCapabilityResolver.resolve(listOf(tinyCodec), 1920, 1080, 60, "high")
            fail("Expected IllegalStateException when no codec supports requested FPS")
        } catch (ex: IllegalStateException) {
            assertTrue(ex.message!!.contains("encoder H.264"))
        }
    }

    // -------------------------------------------------------------------------
    // 2. EncoderLifecycleCoordinator (strict finish vs idempotent release)
    // -------------------------------------------------------------------------
    @Test
    fun encoderLifecycleCoordinator_finishPropagatesMuxerErrorAndReleaseIsIdempotent() {
        val stopCalls = AtomicInteger(0)
        val releaseCalls = AtomicInteger(0)
        val cleanupWarnings = mutableListOf<String>()

        val coordinator = EncoderLifecycleCoordinator(
            onFinishWork = { /* EOS drained */ },
            onStopMuxer = {
                stopCalls.incrementAndGet()
                throw IllegalStateException("muxer.stop failed: disk full")
            },
            onReleaseResources = {
                releaseCalls.incrementAndGet()
                throw RuntimeException("secondary gl release warning")
            },
            onLogCleanupWarning = { msg, _ -> cleanupWarnings += msg }
        )
        coordinator.muxerStarted = true

        try {
            coordinator.finish()
            fail("finish() must propagate muxer.stop() failure")
        } catch (err: IllegalStateException) {
            assertTrue(err.message!!.contains("muxer.stop failed"))
            // Cleanup must have run without masking primary exception
            assertEquals(1, releaseCalls.get())
            assertTrue(cleanupWarnings.isNotEmpty())
        }

        // Subsequent release() calls must be strictly idempotent (no double stop / double release)
        coordinator.release()
        coordinator.release()
        assertEquals(1, stopCalls.get())
        assertEquals(1, releaseCalls.get())
    }

    @Test
    fun encoderLifecycleCoordinator_happyPathStopsOnceAndReleasesOnce() {
        val stopCalls = AtomicInteger(0)
        val releaseCalls = AtomicInteger(0)
        val coordinator = EncoderLifecycleCoordinator(
            onFinishWork = {},
            onStopMuxer = { stopCalls.incrementAndGet() },
            onReleaseResources = { releaseCalls.incrementAndGet() }
        )
        coordinator.muxerStarted = true
        coordinator.finish()
        coordinator.release()
        assertEquals(1, stopCalls.get())
        assertEquals(1, releaseCalls.get())
        assertTrue(coordinator.muxerStopped)
        assertTrue(coordinator.released)
    }

    // -------------------------------------------------------------------------
    // 3. MuxerTrackSequencer (monotonic PTS & BufferInfo.flags preservation)
    // -------------------------------------------------------------------------
    @Test
    fun muxerTrackSequencer_enforcesMonotonicPtsAndPreservesKeyframeFlags() {
        val seq = MuxerTrackSequencer("video")
        assertEquals(0L, seq.nextMonotonicPtsUs(0L))
        assertEquals(33_333L, seq.nextMonotonicPtsUs(33_333L))
        // Duplicate or regressing timestamp must strictly advance
        assertEquals(33_334L, seq.nextMonotonicPtsUs(33_333L))
        assertEquals(33_335L, seq.nextMonotonicPtsUs(10_000L))

        val combined = MediaCodec.BUFFER_FLAG_KEY_FRAME or MediaCodec.BUFFER_FLAG_END_OF_STREAM or MediaCodec.BUFFER_FLAG_CODEC_CONFIG
        val cleaned = seq.preserveSampleFlags(combined)
        assertEquals(MediaCodec.BUFFER_FLAG_KEY_FRAME, cleaned)
    }

    // -------------------------------------------------------------------------
    // 4. BoundedInputStream (oversized unknown-length, exact limit, empty, partial, close)
    // -------------------------------------------------------------------------
    @Test
    fun boundedInputStream_handlesExactEmptyPartialAndRejectsOversizedUnknownLength() {
        // Exact limit passes
        val exactData = ByteArray(1024) { (it and 0x7F).toByte() }
        val exactRead = BoundedInputStream.readAllBounded(ByteArrayInputStream(exactData), 1024L, bufferSize = 256)
        assertArrayEquals(exactData, exactRead)

        // Empty stream passes
        val emptyRead = BoundedInputStream.readAllBounded(ByteArrayInputStream(ByteArray(0)), 1024L)
        assertEquals(0, emptyRead.size)

        // Partial 1-byte-at-a-time stream passes & closes underlying stream
        val closedPartial = AtomicBoolean(false)
        val partialStream = object : InputStream() {
            private var pos = 0
            private val payload = "hello-bounded-stream".toByteArray()
            override fun read(): Int = if (pos < payload.size) payload[pos++].toInt() and 0xFF else -1
            override fun read(b: ByteArray, off: Int, len: Int): Int {
                if (pos >= payload.size) return -1
                b[off] = payload[pos++]
                return 1
            }
            override fun close() { closedPartial.set(true) }
        }
        val partialOut = BoundedInputStream.readAllBounded(partialStream, 100L)
        assertEquals("hello-bounded-stream", String(partialOut))
        assertTrue("Underlying stream must be closed after readAllBounded", closedPartial.get())

        // Oversized infinite/unknown-length stream fails immediately without OOM & closes stream
        val closedInfinite = AtomicBoolean(false)
        var bytesProduced = 0L
        val infiniteStream = object : InputStream() {
            override fun read(): Int {
                bytesProduced++
                return 0x41
            }
            override fun read(b: ByteArray, off: Int, len: Int): Int {
                val n = minOf(len, 512)
                for (i in 0 until n) b[off + i] = 0x41
                bytesProduced += n
                return n
            }
            override fun close() { closedInfinite.set(true) }
        }
        try {
            BoundedInputStream.readAllBounded(infiniteStream, maxBytes = 2048L, bufferSize = 512)
            fail("Expected BoundedStreamLimitExceededException for oversized stream")
        } catch (ex: BoundedStreamLimitExceededException) {
            assertEquals(2048L, ex.limitBytes)
            assertTrue("Must stop reading immediately past limit (produced=$bytesProduced)", bytesProduced <= 4096L)
            assertTrue("Underlying stream must be closed even on limit exception", closedInfinite.get())
        }
    }

    // -------------------------------------------------------------------------
    // 5. ProjectRepository atomic save + fallback + previous file preserved on failure
    // -------------------------------------------------------------------------
    @Test
    fun projectRepository_atomicSaveFallbackAndPreservationOnFailure() {
        val tempRoot = Files.createTempDirectory("ctv_proj_repo_test").toFile()
        try {
            val repo = ProjectRepository(tempRoot)
            val initial = repo.save(StudioProject(name = "Original Project"))
            val savedFile = File(File(tempRoot, "projects"), "${initial.projectId}.json")
            assertTrue(savedFile.exists())
            val originalContent = savedFile.readText()

            // No leftover .tmp files
            val leftoverTmp = File(tempRoot, "projects").listFiles { f -> f.name.contains(".tmp") }.orEmpty()
            assertTrue("No temporary files should remain after save", leftoverTmp.isEmpty())

            // Verify fallback path when AtomicMoveNotSupportedException is thrown
            val src = File(tempRoot, "src_fallback.tmp").apply { writeText("fallback-ok") }
            val dst = File(tempRoot, "dst_fallback.json")
            var fallbackInvoked = false
            repo.moveAtomicallyWithFallback(
                temp = src,
                destination = dst,
                atomicMover = { a, b -> throw AtomicMoveNotSupportedException(a.path, b.path, "Cross-fs") },
                fallbackMover = { a, b ->
                    fallbackInvoked = true
                    Files.move(a.toPath(), b.toPath(), java.nio.file.StandardCopyOption.REPLACE_EXISTING)
                }
            )
            assertTrue(fallbackInvoked)
            assertEquals("fallback-ok", dst.readText())

            // Verify previous file stays intact if replacement fails
            val badSrc = File(tempRoot, "bad_src.tmp").apply { writeText("corrupted-attempt") }
            try {
                repo.moveAtomicallyWithFallback(
                    temp = badSrc,
                    destination = savedFile,
                    atomicMover = { _, _ -> throw java.io.IOException("Simulated I/O failure") }
                )
                fail("Expected IOException")
            } catch (_: java.io.IOException) {
                assertEquals("Previous project file must stay intact on failed replacement", originalContent, savedFile.readText())
            }
        } finally {
            tempRoot.deleteRecursively()
        }
    }

    // -------------------------------------------------------------------------
    // 6. Phase 2 Source-Level Regression Guards
    // -------------------------------------------------------------------------
    @Test
    fun sourceGuards_noEglTerminate_noSilentAudioFallback_noDeadBlackFrameHelper() {
        val encoderCodeLines = resolveAppFile("src/main/java/app/codetovideo/studio/render/MediaCodecSurfaceEncoder.kt")
            .readLines()
            .filterNot { val t = it.trim(); t.startsWith("//") || t.startsWith("*") || t.startsWith("/*") }
            .joinToString("\n")
        assertFalse(
            "MediaCodecSurfaceEncoder must NEVER call eglTerminate on shared EGL_DEFAULT_DISPLAY",
            encoderCodeLines.contains("eglTerminate(")
        )

        val renderCtrlSrc = resolveAppFile("src/main/java/app/codetovideo/studio/render/RenderController.kt").readText()
        assertTrue("RenderController must throw typed AudioRenderException", renderCtrlSrc.contains("throw AudioRenderException"))
        assertFalse("RenderController must not silently bypass Pre-Flight with .getOrNull()", renderCtrlSrc.contains("runPreFlight(project).get(25, TimeUnit.SECONDS)\n            }.getOrNull()"))
        assertFalse("Dead helper isRgbaFrameMostlyBlack must be removed", renderCtrlSrc.contains("isRgbaFrameMostlyBlack"))
    }

    private fun resolveAppFile(relativeFromApp: String): File {
        val direct = File(relativeFromApp)
        if (direct.exists()) return direct
        val fromRoot = File("app", relativeFromApp)
        if (fromRoot.exists()) return fromRoot
        error("Could not locate $relativeFromApp from ${File(".").absolutePath}")
    }
}
