package app.codetovideo.studio

import app.codetovideo.studio.ai.AiSourceMode
import app.codetovideo.studio.render.ContactSheetCellInput
import app.codetovideo.studio.render.ContactSheetConfigV12
import app.codetovideo.studio.render.ContactSheetFrameSampleSpec
import app.codetovideo.studio.render.ContactSheetGeneratorV12
import app.codetovideo.studio.ui.resolveAiStatusPillLabel
import org.junit.Assert.assertEquals
import org.junit.Assert.assertFalse
import org.junit.Assert.assertTrue
import org.junit.Test
import java.io.File

class Phase9BugHuntRegressionTest {

    private fun projectRoot(): File {
        val cwd = File(System.getProperty("user.dir") ?: ".")
        return if (File(cwd, "app/build.gradle.kts").exists()) cwd else cwd.parentFile
    }

    @Test
    fun `contact sheet memory budget stays strictly under 6MB for all standard and 4K resolutions`() {
        val cases = listOf(
            1920 to 1080,  // 16:9 Full HD
            1080 to 1920,  // 9:16 Reels / TikTok
            3840 to 2160,  // 16:9 4K UHD
            2160 to 3840,  // 9:16 4K Portrait
            1080 to 1080,  // 1:1 Square
            1080 to 1350   // 4:5 Feed
        )
        for ((w, h) in cases) {
            val budget = ContactSheetGeneratorV12.computeContactSheetBudget(w, h)
            assertTrue(
                "Contact sheet for ${w}x$h must be < 6MB (got ${budget.sheetByteSize} bytes, ${budget.sheetWidth}x${budget.sheetHeight})",
                budget.sheetByteSize < 6_000_000L
            )
            assertTrue("Cell dimensions must be positive", budget.cellWidth >= 64 && budget.cellHeight >= 64)
            assertTrue("Cell long edge must stay capped <= 440px", budget.cellLongEdge <= 440)

            // Verify OOM fallback scale factor (0.75x) reduces memory further
            val fallbackBudget = ContactSheetGeneratorV12.computeContactSheetBudget(w, h, scaleFactor = 0.75f)
            assertTrue(
                "0.75x OOM fallback must allocate strictly fewer bytes than default budget for ${w}x$h",
                fallbackBudget.sheetByteSize < budget.sheetByteSize
            )
            assertTrue(fallbackBudget.sheetByteSize < 4_500_000L)
        }
    }

    @Test
    fun `composeContactSheetRgba downsamples oversized full-HD inputs so output stays under 6MB`() {
        val cellW = 1080
        val cellH = 1920
        // Single reusable dummy RGBA frame representing 1080x1920 (~8.3MB per frame if naive, ~74MB for 9 frames!)
        val singleFrameRgba = ByteArray(cellW * cellH * 4)
        for (i in singleFrameRgba.indices step 4) {
            singleFrameRgba[i] = 0x33
            singleFrameRgba[i + 1] = 0x66
            singleFrameRgba[i + 2] = 0x99.toByte()
            singleFrameRgba[i + 3] = 0xFF.toByte()
        }
        val config = ContactSheetConfigV12(
            projectId = "oom_regression_test",
            projectName = "OOM Safe 9:16",
            outputWidth = cellW,
            outputHeight = cellH
        )
        val cells = List(9) { idx ->
            ContactSheetCellInput(
                sample = ContactSheetFrameSampleSpec(
                    slotIndex = idx,
                    percentageLabel = "${(idx * 12.5).toInt()}%",
                    frameIndex = idx * 30,
                    timestampSec = idx.toDouble(),
                    isDuplicateTimestamp = false
                ),
                width = cellW,
                height = cellH,
                rgbaBytes = singleFrameRgba
            )
        }
        val sheet = ContactSheetGeneratorV12.composeContactSheetRgba(config = config, cells = cells)
        assertTrue(
            "Composed 3x3 RGBA buffer must stay strictly < 6MB (was ${sheet.rgbaBytes.size} bytes, ${sheet.width}x${sheet.height})",
            sheet.rgbaBytes.size < 6_000_000
        )
        assertEquals(sheet.width * sheet.height * 4, sheet.rgbaBytes.size)
        assertTrue(sheet.cellWidth < cellW && sheet.cellHeight < cellH)
    }

    @Test
    fun `AI status pill label accurately reflects active mode and readiness state`() {
        assertEquals(
            "✦ Gemini Aktif",
            resolveAiStatusPillLabel(AiSourceMode.FIREBASE_BUILTIN, aiReady = true)
        )
        assertEquals(
            "✦ BYOK Aktif",
            resolveAiStatusPillLabel(AiSourceMode.BYOK, aiReady = true)
        )
        assertEquals(
            "✦ AI Belum Siap",
            resolveAiStatusPillLabel(AiSourceMode.FIREBASE_BUILTIN, aiReady = false)
        )
        assertEquals(
            "✦ AI Belum Siap",
            resolveAiStatusPillLabel(AiSourceMode.BYOK, aiReady = false)
        )
    }

    @Test
    fun `studio-engine bundle injects studio global, safe canvas document shim, and hardened 3D geometry`() {
        val engineFile = File(projectRoot(), "app/src/main/assets/web/studio-engine.js")
        assertTrue("Expected built studio-engine.js asset", engineFile.isFile)
        val src = engineFile.readText(Charsets.UTF_8)

        assertTrue("studio-engine.js must define createBaselineStudioGlobal", src.contains("function createBaselineStudioGlobal"))
        assertTrue("studio-engine.js must define createSafeSandboxDocument", src.contains("function createSafeSandboxDocument"))
        assertTrue("studio-engine.js must define createSafeOffscreenCanvas", src.contains("function createSafeOffscreenCanvas"))
        assertTrue("studio-engine.js must bind window.studio", src.contains("window.studio ="))
        assertTrue("studio-engine.js must harden latheProfile opts/segments", src.contains("latheProfile(points2D, segmentsOrOpts)"))
    }

    @Test
    fun `UI modals avoid transparent 8-percent surfaceTier1 AlertDialog backgrounds and blank preview shows ERROR`() {
        val uiDir = File(projectRoot(), "app/src/main/java/app/codetovideo/studio/ui")
        val ktFiles = uiDir.listFiles { f -> f.extension == "kt" }.orEmpty()
        assertTrue("Expected Compose UI source files", ktFiles.isNotEmpty())
        for (file in ktFiles) {
            val content = file.readText(Charsets.UTF_8)
            assertFalse(
                "${file.name} must not use transparent surfaceTier1 as AlertDialog containerColor",
                content.contains("containerColor = p.surfaceTier1")
            )
        }
        val studioAppSrc = File(uiDir, "StudioApp.kt").readText(Charsets.UTF_8)
        assertTrue(
            "RenderScreen status badge must flag blankFrameWarning as ERROR instead of READY",
            studioAppSrc.contains("!blankFrameWarning.isNullOrBlank() -> \"ERROR • Layar Hitam\"")
        )
        assertTrue(
            "RenderScreen toolbar must use FlowRow to prevent horizontal right-edge clipping",
            studioAppSrc.contains("FlowRow(\n                modifier = Modifier.fillMaxWidth()")
        )
    }

    @Test
    fun `CI build safety avoids compile-time Firebase R string references and uses JDK 21 in android-apk workflow`() {
        val srcRoot = File(projectRoot(), "app/src/main/java")
        val ktFiles = srcRoot.walkTopDown().filter { it.isFile && it.extension == "kt" }.toList()
        assertTrue("Expected Kotlin main source files", ktFiles.isNotEmpty())
        val forbiddenRefs = listOf(
            "R.string.default_web_client_id",
            "R.string.google_app_id",
            "R.string.gcm_defaultSenderId",
            "R.string.recaptcha_site_key",
            "R.string.firestore_database_id"
        )
        for (file in ktFiles) {
            val codeOnly = file.readText(Charsets.UTF_8)
                .replace(Regex("/\\*[\\s\\S]*?\\*/"), "")
                .replace(Regex("//.*"), "")
            for (ref in forbiddenRefs) {
                assertFalse(
                    "${file.name} must resolve $ref via resources.getIdentifier() instead of direct compile-time R reference",
                    codeOnly.contains(ref)
                )
            }
        }
        val workflow = File(projectRoot(), ".github/workflows/android-apk.yml").readText(Charsets.UTF_8)
        assertTrue("GitHub Actions workflow must run JDK 21 for Gradle 9 / AGP 9", workflow.contains("java-version: \"21\""))
        assertTrue("JUnit report upload should not emit warning if test results are absent", workflow.contains("if-no-files-found: ignore"))
    }

    @Test
    fun `AiEngineRouter treats stream timeouts and UnknownException as transient failover without masking 400 or 403 App Check errors`() {
        val timeout = java.net.SocketTimeoutException("read timed out")
        val wrappedTimeout = IllegalStateException("Something unexpected happened.", timeout)
        val wrappedEof = IllegalStateException("stream truncated", java.io.EOFException("unexpected EOF"))
        val appCheckFailure = IllegalStateException("403 App Check token rejected")
        val invalidArgFailure = IllegalStateException("400 Invalid argument in prompt")
        val noDns = java.net.UnknownHostException("Unable to resolve host")

        assertTrue(
            "Direct SocketTimeoutException must trigger model failover",
            app.codetovideo.studio.ai.AiEngineRouter.isTransientAiFailure(timeout)
        )
        assertTrue(
            "Wrapped SocketTimeoutException must trigger model failover",
            app.codetovideo.studio.ai.AiEngineRouter.isTransientAiFailure(wrappedTimeout)
        )
        assertTrue(
            "Wrapped EOFException must trigger model failover",
            app.codetovideo.studio.ai.AiEngineRouter.isTransientAiFailure(wrappedEof)
        )
        assertFalse(
            "SocketTimeoutException should fail over instead of aborting early as offline",
            app.codetovideo.studio.ai.AiEngineRouter.isNetworkConnectivityError(timeout)
        )
        assertTrue(
            "UnknownHostException must still be classified as offline connectivity error",
            app.codetovideo.studio.ai.AiEngineRouter.isNetworkConnectivityError(noDns)
        )
        assertTrue(
            "App Check 403 error must be flagged as non-transient auth/client error",
            app.codetovideo.studio.ai.AiEngineRouter.isNonTransientAuthOrClientError(appCheckFailure)
        )
        assertFalse(
            "App Check 403 error must NEVER be masked as transient failover",
            app.codetovideo.studio.ai.AiEngineRouter.isTransientAiFailure(appCheckFailure)
        )
        assertFalse(
            "HTTP 400 invalid argument must NEVER be masked as transient failover",
            app.codetovideo.studio.ai.AiEngineRouter.isTransientAiFailure(invalidArgFailure)
        )

        val routerSrc = File(
            projectRoot(),
            "app/src/main/java/app/codetovideo/studio/ai/AiEngineRouter.kt"
        ).readText(Charsets.UTF_8)
        assertTrue(
            "AiEngineRouter must treat Firebase AI UnknownException as transient when not caused by 400/401/403/App Check",
            routerSrc.contains("if (e is UnknownException)")
        )
        assertTrue(
            "AiEngineRouter must retry once via unary generateContent when stream fails before emitting chunks",
            routerSrc.contains("model.generateContent(promptContent)")
        )
    }

    @Test
    fun `WebCanvasRuntime marks WebView renderer important and avoids detached background crash-recreate loops`() {
        val runtimeSrc = File(
            projectRoot(),
            "app/src/main/java/app/codetovideo/studio/render/WebCanvasRuntime.kt"
        ).readText(Charsets.UTF_8)
        assertTrue(
            "WebCanvasRuntime must request RENDERER_PRIORITY_IMPORTANT to reduce Android LMK renderer kills (code -1)",
            runtimeSrc.contains("setRendererPriorityPolicy(WebView.RENDERER_PRIORITY_IMPORTANT, false)")
        )
        assertTrue(
            "WebCanvasRuntime must gate auto-recreate after renderer crash on active RenderScreen attachment",
            runtimeSrc.contains("onWebViewRecreated != null")
        )
    }

    @Test
    fun `ProjectRepository blocks path traversal on save, loadById, and delete`() {
        val tempRoot = java.nio.file.Files.createTempDirectory("ctv_proj_repo_test").toFile()
        try {
            val repo = app.codetovideo.studio.core.ProjectRepository(tempRoot)
            val outsideSentinel = File(tempRoot, "outside.json").apply { writeText("sentinel") }
            val evilIds = listOf("../outside", "..\\outside", "sub/dir", "bad..id", "   ")
            for (badId in evilIds) {
                var threw = false
                try {
                    repo.save(app.codetovideo.studio.core.StudioProject(projectId = badId, name = "Evil"))
                } catch (_: IllegalArgumentException) {
                    threw = true
                }
                assertTrue("save() must reject traversal projectId '$badId'", threw)
                assertEquals("loadById() must reject '$badId'", null, repo.loadById(badId))
                repo.delete(badId)
            }
            assertTrue("Outside sentinel file must remain untouched after traversal delete attempts", outsideSentinel.isFile)
        } finally {
            tempRoot.deleteRecursively()
        }
    }

    @Test
    fun `ContactSheetGeneratorV12 flipRgbaRowsVertically reverses rows for WebGL2 frames`() {
        // 2x2 RGBA image: top row red (255,0,0,255), bottom row blue (0,0,255,255)
        val topRed = byteArrayOf(255.toByte(), 0, 0, 255.toByte(), 255.toByte(), 0, 0, 255.toByte())
        val botBlue = byteArrayOf(0, 0, 255.toByte(), 255.toByte(), 0, 0, 255.toByte(), 255.toByte())
        val src = topRed + botBlue
        val flipped = ContactSheetGeneratorV12.flipRgbaRowsVertically(src, width = 2, height = 2)
        assertEquals(src.size, flipped.size)
        // After vertical flip: row 0 must be blue, row 1 must be red
        assertEquals(0.toByte(), flipped[0])
        assertEquals(255.toByte(), flipped[2])
        assertEquals(255.toByte(), flipped[8])
        assertEquals(0.toByte(), flipped[10])
    }

    @Test
    fun `Full-app audit invariants hold across manifest, encoder, render, cloud, and UI layers`() {
        val manifest = File(projectRoot(), "app/src/main/AndroidManifest.xml").readText(Charsets.UTF_8)
        assertTrue(
            "AndroidManifest must declare ACCESS_NETWORK_STATE for ConnectivityManager offline checks",
            manifest.contains("android.permission.ACCESS_NETWORK_STATE")
        )

        val encoderSrc = File(projectRoot(), "app/src/main/java/app/codetovideo/studio/render/MediaCodecSurfaceEncoder.kt").readText(Charsets.UTF_8)
        assertTrue(
            "MediaCodecSurfaceEncoder must configure AVC format using codec-aligned resolved.width/height",
            encoderSrc.contains("val encWidth = resolved.width") && encoderSrc.contains("val encHeight = resolved.height")
        )

        val renderCtrlSrc = File(projectRoot(), "app/src/main/java/app/codetovideo/studio/render/RenderController.kt").readText(Charsets.UTF_8)
        assertTrue(
            "RenderController must guard active export/snapshot jobs atomically with AtomicBoolean",
            renderCtrlSrc.contains("running.compareAndSet(false, true)")
        )

        val cloudPanelSrc = File(projectRoot(), "app/src/main/java/app/codetovideo/studio/ui/CloudSyncPanel.kt").readText(Charsets.UTF_8)
        assertTrue(
            "CloudSyncPanel must remember authStateFlow so FirebaseAuth listener is not recreated every recomposition",
            cloudPanelSrc.contains("remember(auth) { auth.authStateFlow() }")
        )

        val studioAppSrc = File(projectRoot(), "app/src/main/java/app/codetovideo/studio/ui/StudioApp.kt").readText(Charsets.UTF_8)
        assertTrue("StudioApp must wire BackHandler for overlays and non-editor tabs", studioAppSrc.contains("BackHandler(enabled ="))
        assertTrue("GalleryScreen VideoView must stopPlayback onRelease", studioAppSrc.contains("view.stopPlayback()"))
        assertTrue("GalleryScreen VideoView must setOnErrorListener", studioAppSrc.contains("setOnErrorListener"))
    }

    @Test
    fun `SpeechByokHttpsTransport enforces offline kill-switch on both Whisper and Gemini calls`() {
        val prev = app.codetovideo.studio.security.NetworkModeManager.currentMode
        try {
            app.codetovideo.studio.security.NetworkModeManager.setMode(app.codetovideo.studio.security.NetworkMode.OFFLINE)
            var whisperBlocked = false
            try {
                app.codetovideo.studio.net.SpeechByokHttpsTransport.postMultipartWhisper(
                    endpointUrl = "https://api.openai.com/v1/audio/transcriptions",
                    authHeaderValue = "sk-test".toCharArray(),
                    audioBytes = ByteArray(4),
                    fileName = "evil\r\nheader.wav",
                    modelId = "whisper-1",
                    language = "id"
                )
            } catch (_: app.codetovideo.studio.security.OfflineBlockedException) {
                whisperBlocked = true
            }
            assertTrue("Whisper BYOK transport must throw OfflineBlockedException when OFFLINE", whisperBlocked)

            var geminiBlocked = false
            try {
                app.codetovideo.studio.net.SpeechByokHttpsTransport.postJsonGemini(
                    endpointUrl = "https://generativelanguage.googleapis.com/v1beta/models/gemini-2.5-flash:generateContent",
                    apiKeyChars = "AIza-test".toCharArray(),
                    requestJson = "{}"
                )
            } catch (_: app.codetovideo.studio.security.OfflineBlockedException) {
                geminiBlocked = true
            }
            assertTrue("Gemini BYOK speech transport must throw OfflineBlockedException when OFFLINE", geminiBlocked)
        } finally {
            app.codetovideo.studio.security.NetworkModeManager.setMode(prev)
        }
    }

    @Test
    fun `Second-pass lifecycle, codec, stream, and UI crash safeguards remain intact`() {
        val mainActivitySrc = File(projectRoot(), "app/src/main/java/app/codetovideo/studio/MainActivity.kt").readText(Charsets.UTF_8)
        assertTrue("MainActivity must stop audition audio on background/destroy", mainActivitySrc.contains("AudioAuditionPlayer.stop()"))

        val timelineSrc = File(projectRoot(), "app/src/main/java/app/codetovideo/studio/ui/AetherTimelineWorkspace.kt").readText(Charsets.UTF_8)
        assertTrue("AetherTimelineWorkspace must guard ProjectMetadataParser.parse against malformed JSON", timelineSrc.contains("runCatching { ProjectMetadataParser.parse(project.sourceBody) }"))

        val mediaRepoSrc = File(projectRoot(), "app/src/main/java/app/codetovideo/studio/storage/MediaAssetRepository.kt").readText(Charsets.UTF_8)
        assertTrue("MediaAssetRepository must close ContentResolver InputStream with .use", mediaRepoSrc.contains("resolver.openInputStream(uri)?.use"))

        val audioEngineSrc = File(projectRoot(), "app/src/main/java/app/codetovideo/studio/render/ProceduralAudioEngine.kt").readText(Charsets.UTF_8)
        assertTrue("ProceduralAudioEngine must guard MediaCodec loops against infinite stalls", audioEngineSrc.contains("stalledPolls < 500"))

        val speechTransportSrc = File(projectRoot(), "app/src/main/java/app/codetovideo/studio/net/SpeechByokHttpsTransport.kt").readText(Charsets.UTF_8)
        assertTrue("SpeechByokHttpsTransport must read responses via BoundedInputStream", speechTransportSrc.contains("BoundedInputStream.readAllBounded"))
        assertTrue("SpeechByokHttpsTransport must sanitize multipart filenames", speechTransportSrc.contains("val safeFileName ="))
    }

    @Test
    fun `EncoderLifecycleCoordinator skips muxer stop when tracks have no written samples and encoder defers muxer start`() {
        var stopCalls = 0
        var releaseCalls = 0
        val coordinator = app.codetovideo.studio.render.EncoderLifecycleCoordinator(
            onFinishWork = {},
            onStopMuxer = { stopCalls++ },
            onReleaseResources = { releaseCalls++ },
            canStopMuxer = { false }
        )
        coordinator.muxerStarted = true
        coordinator.release()
        assertEquals("muxer.stop() must be skipped when canStopMuxer() is false", 0, stopCalls)
        assertEquals("Resources must still be released exactly once", 1, releaseCalls)

        val encoderSrc = File(projectRoot(), "app/src/main/java/app/codetovideo/studio/render/MediaCodecSurfaceEncoder.kt").readText(Charsets.UTF_8)
        assertTrue("MediaCodecSurfaceEncoder must defer muxer.start() via startMuxerIfNeeded()", encoderSrc.contains("private fun startMuxerIfNeeded()"))
        assertTrue("MediaCodecSurfaceEncoder must filter out empty audio packets before adding audio track", encoderSrc.contains("audioTrack?.packets?.filter { it.data.isNotEmpty() }"))
        assertTrue("MediaCodecSurfaceEncoder must gate muxer.stop() on hasSamplesForAllTracks()", encoderSrc.contains("canStopMuxer = { hasSamplesForAllTracks() }"))
    }
}

