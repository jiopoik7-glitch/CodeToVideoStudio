package app.codetovideo.studio

import app.codetovideo.studio.core.ModularProjectManifestV12
import app.codetovideo.studio.core.ModularProjectSettingsV12
import app.codetovideo.studio.core.ModularSceneEntryV12
import app.codetovideo.studio.core.PatchApplierV12
import app.codetovideo.studio.core.PatchInputV12
import app.codetovideo.studio.core.ProjectRevisionUndoEngine
import app.codetovideo.studio.core.RationalFpsV12
import app.codetovideo.studio.core.SceneTransitionSpecV12
import app.codetovideo.studio.render.ContactSheetCellInput
import app.codetovideo.studio.render.ContactSheetConfigV12
import app.codetovideo.studio.render.ContactSheetGeneratorV12
import app.codetovideo.studio.render.ContactSheetLinterWarningV12
import app.codetovideo.studio.render.Phase5BridgeEventV12
import app.codetovideo.studio.render.StageCoordinateMapper
import app.codetovideo.studio.render.StageGestureArbiter
import app.codetovideo.studio.render.StageGestureOwner
import app.codetovideo.studio.render.StageSelectionTracker
import app.codetovideo.studio.render.StageViewportLayout
import app.codetovideo.studio.render.TimelineEditValidatorV12
import app.codetovideo.studio.render.TimelineViewportState
import app.codetovideo.studio.render.VisualInspectorEngineV12
import app.codetovideo.studio.render.WebViewSandboxPolicy
import app.codetovideo.studio.ui.theme.AetherWorkspaceMode
import app.codetovideo.studio.ui.theme.DarkLiquidGlassTokens
import app.codetovideo.studio.ui.theme.GlassBlurBackend
import app.codetovideo.studio.ui.theme.LightLiquidGlassTokens
import app.codetovideo.studio.ui.theme.LiquidGlassBlurCompat
import org.json.JSONObject
import org.junit.Assert.assertEquals
import org.junit.Assert.assertFalse
import org.junit.Assert.assertNotEquals
import org.junit.Assert.assertNotNull
import org.junit.Assert.assertTrue
import org.junit.Rule
import org.junit.Test
import org.junit.rules.TemporaryFolder
import java.io.File
import kotlin.math.abs

/**
 * Comprehensive Phase 5 Verification Suite (Sections 12.1 - 12.6):
 * - Liquid Glass tokens & API 31+ vs API 29-30 RenderEffect compatibility guard
 * - Stage coordinate mapping, multi-touch gesture arbitration & stale selection rejection
 * - Visual Multi-Track NLE Timeline rational clock, anchor-preserving zoom, trim/transition & waveform downsampling
 * - One-Tap 9-Frame Contact Sheet canonical timestamps, PNG verification, overlays & atomic persistence
 * - AI Smart Diff / Patch Applier (all 16 security, syntax, conflict, journal crash-recovery & undo/redo fixtures)
 * - Bidirectional Visual Inspector non-destructive overrides & Phase 5 25-event bridge whitelist
 */
class Phase5V12StudioUiAndEnginesTest {

    @get:Rule
    val tempFolder = TemporaryFolder()

    // =========================================================================
    // 12.1 LIQUID GLASS DESIGN SYSTEM & API 29-30 FALLBACK
    // =========================================================================

    @Test
    fun liquidGlass_blurBackendSelectsHardwareOnApi31PlusAndSpecularFallbackOnApi29_30() {
        assertEquals(GlassBlurBackend.TRANSLUCENT_SPECULAR_FALLBACK, LiquidGlassBlurCompat.evaluateCapability(29).backend)
        assertEquals(GlassBlurBackend.TRANSLUCENT_SPECULAR_FALLBACK, LiquidGlassBlurCompat.evaluateCapability(30).backend)
        assertEquals(GlassBlurBackend.RENDER_EFFECT_API_31, LiquidGlassBlurCompat.evaluateCapability(31).backend)
        assertEquals(GlassBlurBackend.RENDER_EFFECT_API_31, LiquidGlassBlurCompat.evaluateCapability(34).backend)
        assertEquals(GlassBlurBackend.RENDER_EFFECT_API_31, LiquidGlassBlurCompat.evaluateCapability(36).backend)

        assertTrue(DarkLiquidGlassTokens.isDark)
        assertFalse(LightLiquidGlassTokens.isDark)
        assertEquals(3, AetherWorkspaceMode.entries.size)
        assertEquals(listOf("Stage", "Timeline", "Bridge"), AetherWorkspaceMode.entries.map { it.shortLabel })
    }

    // =========================================================================
    // 12.2 STAGE COORDINATE MAPPING, GESTURE ARBITER & STALE SELECTION GUARD
    // =========================================================================

    @Test
    fun stageCoordinateMapper_handlesPortraitLetterboxAndDensityAccurately() {
        val layout = StageViewportLayout(
            viewWidthPx = 1080f,
            viewHeightPx = 1920f,
            deviceDensity = 3f,
            outputWidthPx = 1080,
            outputHeightPx = 1920,
            renderScale = 0.5f
        )
        val center = StageCoordinateMapper.mapViewTapToStage(540f, 960f, layout)
        assertTrue(center.insideContentRect)
        assertEquals(0.5, center.normalizedX, 1e-4)
        assertEquals(0.5, center.normalizedY, 1e-4)
        assertEquals(180.0, center.cssX, 1e-4)
        assertEquals(270.0, center.internalRenderX, 1e-4)
        assertEquals(540.0, center.outputX, 1e-4)

        // Landscape 16:9 letterboxed inside portrait viewport: top bar tap is outside content rect
        val letterboxedLayout = layout.copy(outputWidthPx = 1920, outputHeightPx = 1080)
        val topBarTap = StageCoordinateMapper.mapViewTapToStage(540f, 20f, letterboxedLayout)
        assertFalse(topBarTap.insideContentRect)
    }

    @Test
    fun stageGestureArbiter_twoFingerCameraPreemptsSingleTapSelection() {
        val arbiter = StageGestureArbiter()
        assertEquals(StageGestureOwner.SINGLE_TAP_SELECT, arbiter.onPointerCountChanged(1, gizmoActive = false))
        assertTrue(arbiter.canTriggerSingleTapSelection(isPlaying = false))
        assertFalse(arbiter.canTriggerSingleTapSelection(isPlaying = true))

        // Second finger down -> camera takes ownership and stays owner even if one finger lifts
        assertEquals(StageGestureOwner.TWO_FINGER_CAMERA, arbiter.onPointerCountChanged(2, gizmoActive = false))
        assertFalse(arbiter.canTriggerSingleTapSelection(isPlaying = false))
        assertEquals(StageGestureOwner.TWO_FINGER_CAMERA, arbiter.onPointerCountChanged(1, gizmoActive = false))
        assertFalse(arbiter.canTriggerSingleTapSelection(isPlaying = false))

        arbiter.reset()
        assertEquals(StageGestureOwner.NONE, arbiter.activeOwner)
    }

    @Test
    fun stageSelectionTracker_rejectsStaleRequestIdProjectOrFrame() {
        val tracker = StageSelectionTracker()
        val req1 = tracker.beginSelection("proj_a", frameIndex = 12)
        assertTrue(tracker.isResponseFresh(req1, "proj_a", 12))
        assertFalse(tracker.isResponseFresh(req1, "proj_b", 12))
        assertFalse(tracker.isResponseFresh(req1, "proj_a", 13))

        val req2 = tracker.beginSelection("proj_a", frameIndex = 12)
        assertFalse(tracker.isResponseFresh(req1, "proj_a", 12))
        assertTrue(tracker.isResponseFresh(req2, "proj_a", 12))
    }

    // =========================================================================
    // 12.3 MULTI-TRACK TIMELINE CLOCK, ZOOM, TRIM, TRANSITIONS & WAVEFORM
    // =========================================================================

    @Test
    fun timelineViewport_rationalClockZoomAnchorAndWaveformDownsampling() {
        val vp = TimelineViewportState(
            totalFrames = 300,
            fpsNumerator = 30L,
            fpsDenominator = 1L,
            sampleRate = 48_000,
            pixelsPerFrame = 6.0,
            scrollOffsetPx = 100.0
        )
        assertEquals(48_000L, vp.frameToSample(30))
        assertEquals(30, vp.sampleToFrame(48_000L))
        assertEquals(15, vp.timeSecToFrame(0.5))

        val anchorFrame = 60
        val beforeScreenX = vp.frameToX(anchorFrame)
        val zoomed = vp.zoomPreservingAnchor(14.0, anchorFrame)
        assertEquals(beforeScreenX, zoomed.frameToX(anchorFrame), 1e-6)

        // Downsampled display waveform never exceeds 256 bins even for huge PCM input
        val hugePcm = FloatArray(48_000 * 10) { i -> if (i % 1000 == 0) 0.9f else 0.1f }
        val bins = TimelineEditValidatorV12.downsampleWaveformForDisplay(hugePcm, targetBins = 9999)
        assertEquals(256, bins.size)
        assertTrue(bins.all { it in 0f..1f })
        assertTrue(bins.maxOrNull()!! >= 0.89f)
    }

    @Test
    fun timelineEditValidator_enforcesOverlapStartAndTransitionBounds() {
        val manifest = ModularProjectManifestV12(
            projectId = "p_tl",
            projectRevision = 1,
            name = "Timeline Test",
            settings = ModularProjectSettingsV12(fps = RationalFpsV12(30, 1), durationInFrames = 165, width = 1080, height = 1920),
            entry = "scenes/scene_01.js",
            scenes = listOf(
                ModularSceneEntryV12("scene_01", "scenes/scene_01.js", 0, 90, SceneTransitionSpecV12("crossfade", 15)),
                ModularSceneEntryV12("scene_02", "scenes/scene_02.js", 75, 90, null)
            )
        )

        val extended = TimelineEditValidatorV12.updateSceneDuration(manifest, "scene_01", 120).getOrThrow()
        assertEquals(2, extended.projectRevision)
        assertEquals(105, extended.scenes[1].startFrame) // 120 - 15 overlap
        assertEquals(195, extended.settings.durationInFrames)

        // Trim below minimum fails
        assertTrue(TimelineEditValidatorV12.updateSceneDuration(manifest, "scene_01", 2).isFailure)

        // Valid transition update recalculates next scene startFrame
        val trUpdated = TimelineEditValidatorV12.updateSceneTransition(manifest, "scene_01", "whip_pan", 30).getOrThrow()
        assertEquals(60, trUpdated.scenes[1].startFrame)
        assertEquals(150, trUpdated.settings.durationInFrames)

        // Transition exceeding neighboring scene duration fails
        assertTrue(TimelineEditValidatorV12.updateSceneTransition(manifest, "scene_01", "crossfade", 95).isFailure)
    }

    // =========================================================================
    // 12.4 ONE-TAP 9-FRAME CONTACT SHEET AUDIT
    // =========================================================================

    @Test
    fun contactSheet_canonicalTimestampsShortProjectPngVerifyAndAtomicWrite() {
        // Canonical 9 timestamps for N = 90
        val samples90 = ContactSheetGeneratorV12.selectSampleFrames(totalFrames = 90, fpsNumerator = 30L)
        assertEquals(9, samples90.size)
        assertEquals(0, samples90.first().frameIndex)
        assertEquals(89, samples90.last().frameIndex)
        assertTrue(samples90.none { it.isDuplicateTimestamp })

        // Short project N = 4 marks duplicate timestamps honestly
        val samples4 = ContactSheetGeneratorV12.selectSampleFrames(totalFrames = 4, fpsNumerator = 30L)
        assertEquals(9, samples4.size)
        assertEquals(0, samples4.first().frameIndex)
        assertEquals(3, samples4.last().frameIndex)
        assertTrue(samples4.any { it.isDuplicateTimestamp })

        // Validated 9-entry criticalFrames override
        val custom = listOf(0, 5, 10, 20, 40, 55, 70, 80, 89)
        val overrideSamples = ContactSheetGeneratorV12.selectSampleFrames(90, 30L, 1L, criticalFramesOverride = custom)
        assertEquals(custom, overrideSamples.map { it.frameIndex })

        // Compose real 3x3 RGBA + verify genuine PNG bytes + atomic write with zero leftover .tmp
        val cellW = 72
        val cellH = 128
        val cells = samples90.map { s ->
            val rgba = ByteArray(cellW * cellH * 4) { idx ->
                when (idx % 4) {
                    0 -> ((s.slotIndex * 25 + 40) and 0xFF).toByte()
                    1 -> 90.toByte()
                    2 -> 180.toByte()
                    else -> 0xFF.toByte()
                }
            }
            ContactSheetCellInput(sample = s, width = cellW, height = cellH, rgbaBytes = rgba, sceneName = "scene_01")
        }
        val config = ContactSheetConfigV12(
            projectId = "proj_audit",
            projectName = "Cinema Audit",
            outputWidth = cellW,
            outputHeight = cellH,
            showSafeZoneOverlay = true,
            showLinterOverlay = true
        )
        val warnings = listOf(
            ContactSheetLinterWarningV12("scene_01", 0, "CONTRAST", "WARN", "Check highlight clipping")
        )
        val composed = ContactSheetGeneratorV12.composeContactSheetRgba(config, cells, warnings)
        assertTrue(composed.width >= cellW * 3)
        assertTrue(composed.height >= cellH * 3 + composed.headerHeight + composed.footerHeight * 3)

        val outDir = tempFolder.newFolder("audits")
        val result = ContactSheetGeneratorV12.writeContactSheetAtomic(outDir, config, composed, samples90, warnings)
        assertTrue(result.ok)
        assertNotNull(result.image)
        val pngFile = File(outDir, result.image!!.path)
        assertTrue(pngFile.isFile)
        val verified = ContactSheetGeneratorV12.verifyPngBytes(pngFile.readBytes())
        assertTrue(verified.valid)
        assertEquals(composed.width, verified.width)
        assertEquals(composed.height, verified.height)
        val sheetsDir = File(outDir, "exports/contact_sheets")
        assertTrue(sheetsDir.listFiles()?.none { it.name.endsWith(".tmp") } == true)

        // Interrupted write simulation must leave zero partial PNG or leftover .tmp files
        val interruptDir = tempFolder.newFolder("audits_interrupt")
        val interrupted = ContactSheetGeneratorV12.writeContactSheetAtomic(
            projectDir = interruptDir,
            config = config,
            composed = composed,
            frames = samples90,
            warnings = warnings,
            simulateInterruptForTest = true
        )
        assertFalse(interrupted.ok)
        val interruptSheets = File(interruptDir, "exports/contact_sheets")
        assertTrue(interruptSheets.listFiles()?.none { it.name.endsWith(".png") || it.name.endsWith(".tmp") } == true)
    }

    // =========================================================================
    // 12.5 AI SMART DIFF / PATCH APPLIER — ALL 16 FIXTURES & CRASH RECOVERY
    // =========================================================================

    private fun createModularFixtureDir(): File {
        val dir = tempFolder.newFolder("mod_proj_${System.nanoTime()}")
        File(dir, "scenes").mkdirs()
        File(dir, "project.json").writeText(
            """
            {
              "format": "codetovideo-project",
              "schemaVersion": 120,
              "projectId": "proj_patch",
              "projectRevision": 1,
              "name": "Patch Fixture",
              "timelineModel": "OVERLAP_START",
              "settings": { "fps": { "numerator": 30, "denominator": 1 }, "durationInFrames": 90, "width": 1080, "height": 1920 },
              "entry": "scenes/scene_01.js",
              "lookdev": "lookdev.js",
              "scenes": [
                { "id": "scene_01", "source": "scenes/scene_01.js", "startFrame": 0, "durationInFrames": 90 }
              ],
              "assetsManifest": "assets/manifest.json",
              "overrides": "overrides.json"
            }
            """.trimIndent()
        )
        File(dir, "lookdev.js").writeText("export const LOOKDEV = { exposure: 0.0, bloom: 20 };\n")
        File(dir, "scenes/scene_01.js").writeText("export function setup(studio) {\n  const speed = 1;\n  return speed;\n}\n")
        File(dir, "overrides.json").writeText("""{"projectId":"proj_patch","projectRevision":1,"lookdev":{"exposure":0.0},"audio":{"duckAmountDb":8.0}}""")
        return dir
    }

    @Test
    fun patchApplier_fixtures1To8_unifiedDiffTargetedJsonApprovalAndSecurityGuards() {
        val dir = createModularFixtureDir()
        val undoEngine = ProjectRevisionUndoEngine()
        val sceneFile = File(dir, "scenes/scene_01.js")
        val initialSceneText = sceneFile.readText()
        val initialHash = PatchApplierV12.sha256Hex(sceneFile.readBytes())

        // 1. Valid Unified Diff -> Stage A/B preview writes ZERO bytes to disk
        val diff = """
            --- a/scenes/scene_01.js
            +++ b/scenes/scene_01.js
            @@ -1,4 +1,4 @@
             export function setup(studio) {
            -  const speed = 1;
            +  const speed = 2.5;
               return speed;
             }
        """.trimIndent()
        val preview1 = PatchApplierV12.previewPatch(
            dir,
            "proj_patch",
            PatchInputV12.UnifiedDiff("scenes/scene_01.js", diff, expectedBaseSha256 = initialHash, expectedBaseRevision = 1)
        )
        assertTrue(preview1.ok)
        assertEquals(initialSceneText, sceneFile.readText()) // Stage B zero disk write!

        // 4. Unapproved apply is strictly blocked
        val blocked = PatchApplierV12.applyPreview(dir, preview1, userExplicitlyApproved = false, undoEngine = undoEngine)
        assertFalse(blocked.ok)
        assertEquals("E_APPROVAL_REQUIRED", blocked.errorCode)
        assertEquals(initialSceneText, sceneFile.readText())

        // Approved apply commits atomically & bumps revision
        val applied1 = PatchApplierV12.applyPreview(dir, preview1, userExplicitlyApproved = true, undoEngine = undoEngine)
        assertTrue(applied1.ok)
        assertEquals(2, applied1.newRevision)
        assertTrue(sceneFile.readText().contains("const speed = 2.5;"))

        // 2. Valid Targeted Scene Update
        val lookdevFile = File(dir, "lookdev.js")
        val lookdevSha = PatchApplierV12.sha256Hex(lookdevFile.readBytes())
        val preview2 = PatchApplierV12.previewPatch(
            dir,
            "proj_patch",
            PatchInputV12.TargetedSceneUpdate("lookdev.js", "export const LOOKDEV = { exposure: 0.4, bloom: 35 };\n", lookdevSha, 2)
        )
        assertTrue(preview2.ok)
        val applied2 = PatchApplierV12.applyPreview(dir, preview2, userExplicitlyApproved = true, undoEngine = undoEngine)
        assertTrue(applied2.ok)
        assertEquals(3, applied2.newRevision)

        // 3. Valid RFC 6902 JSON Patch (test + replace + add)
        val jsonOps = """
            [
              {"op":"test","path":"/lookdev/exposure","value":0.0},
              {"op":"replace","path":"/lookdev/exposure","value":0.75},
              {"op":"add","path":"/lookdev/palette","value":"golden_hour"}
            ]
        """.trimIndent()
        val preview3 = PatchApplierV12.previewPatch(
            dir,
            "proj_patch",
            PatchInputV12.JsonPatch("overrides.json", jsonOps, expectedBaseRevision = 3)
        )
        assertTrue(preview3.ok)
        val applied3 = PatchApplierV12.applyPreview(dir, preview3, userExplicitlyApproved = true, undoEngine = undoEngine)
        assertTrue(applied3.ok)
        val ovAfter = JSONObject(File(dir, "overrides.json").readText())
        assertEquals(0.75, ovAfter.getJSONObject("lookdev").getDouble("exposure"), 1e-6)
        assertEquals("golden_hour", ovAfter.getJSONObject("lookdev").getString("palette"))

        // 5. Stale SHA-256 rejected
        val staleShaPreview = PatchApplierV12.previewPatch(
            dir,
            "proj_patch",
            PatchInputV12.TargetedSceneUpdate("lookdev.js", "export const X = 1;\n", expectedBaseSha256 = "0".repeat(64))
        )
        assertFalse(staleShaPreview.ok)

        // 6. Stale revision rejected
        val staleRevPreview = PatchApplierV12.previewPatch(
            dir,
            "proj_patch",
            PatchInputV12.JsonPatch("overrides.json", """[{"op":"replace","path":"/lookdev/exposure","value":0.1}]""", expectedBaseRevision = 1)
        )
        assertFalse(staleRevPreview.ok)

        // 7. Path traversal rejected
        assertFalse(PatchApplierV12.previewPatch(dir, "proj_patch", PatchInputV12.TargetedSceneUpdate("../escape.js", "const a=1;", "abc")).ok)

        // 8. Absolute path & unsupported extension rejected
        assertFalse(PatchApplierV12.previewPatch(dir, "proj_patch", PatchInputV12.TargetedSceneUpdate("/etc/passwd", "x", "abc")).ok)
        assertFalse(PatchApplierV12.previewPatch(dir, "proj_patch", PatchInputV12.TargetedSceneUpdate("evil.sh", "rm -rf /", "abc")).ok)
    }

    @Test
    fun patchApplier_fixtures9To16_syntaxErrorsOversizedJournalCrashRollbackAndUndoRedo() {
        val dir = createModularFixtureDir()
        val undoEngine = ProjectRevisionUndoEngine()

        // 10. Malformed Unified Diff context mismatch rejected
        val badDiff = """
            --- a/scenes/scene_01.js
            +++ b/scenes/scene_01.js
            @@ -1,2 +1,2 @@
            -  const nonexistent = 999;
            +  const speed = 2;
        """.trimIndent()
        assertFalse(PatchApplierV12.previewPatch(dir, "proj_patch", PatchInputV12.UnifiedDiff("scenes/scene_01.js", badDiff)).ok)

        // 11. Invalid JSON Patch (failing test op) rejected
        val badJsonPatch = """[{"op":"test","path":"/lookdev/exposure","value":999.0}]"""
        assertFalse(PatchApplierV12.previewPatch(dir, "proj_patch", PatchInputV12.JsonPatch("overrides.json", badJsonPatch)).ok)

        // 12. Invalid JS syntax (unbalanced braces) statically rejected without executing JS
        val sceneSha = PatchApplierV12.sha256Hex(File(dir, "scenes/scene_01.js").readBytes())
        assertFalse(
            PatchApplierV12.previewPatch(
                dir,
                "proj_patch",
                PatchInputV12.TargetedSceneUpdate("scenes/scene_01.js", "export function broken( { const x = 1;", sceneSha)
            ).ok
        )

        // 13. Oversized patch (> 1 MiB) rejected
        val huge = "const x = '" + "a".repeat(1_200_000) + "';"
        assertFalse(
            PatchApplierV12.previewPatch(
                dir,
                "proj_patch",
                PatchInputV12.TargetedSceneUpdate("scenes/scene_01.js", huge, sceneSha)
            ).ok
        )

        // 14. Malformed UTF-8 bytes rejected
        var utf8Failed = false
        try {
            PatchApplierV12.decodeStrictUtf8(byteArrayOf(0xFF.toByte(), 0xFE.toByte(), 0x80.toByte()))
        } catch (_: Exception) {
            utf8Failed = true
        }
        assertTrue(utf8Failed)

        // 15. Multi-file Transaction Journal mid-commit failure rolls back first file atomically
        val originalLookdev = File(dir, "lookdev.js").readText()
        val originalScene = File(dir, "scenes/scene_01.js").readText()
        val pA = PatchApplierV12.previewPatch(
            dir,
            "proj_patch",
            PatchInputV12.TargetedSceneUpdate(
                "lookdev.js",
                "export const LOOKDEV = { exposure: 1.2 };\n",
                PatchApplierV12.sha256Hex(File(dir, "lookdev.js").readBytes())
            )
        )
        val pB = PatchApplierV12.previewPatch(
            dir,
            "proj_patch",
            PatchInputV12.TargetedSceneUpdate(
                "scenes/scene_01.js",
                "export function setup(studio) { return 42; }\n",
                PatchApplierV12.sha256Hex(File(dir, "scenes/scene_01.js").readBytes())
            )
        )
        assertTrue(pA.ok && pB.ok)
        val failBatch = PatchApplierV12.applyMultiFileBatch(
            projectDir = dir,
            projectId = "proj_patch",
            previews = listOf(pA, pB),
            userExplicitlyApproved = true,
            undoEngine = undoEngine,
            failMidCommitIndexForTest = 1
        )
        assertFalse(failBatch.ok)
        assertEquals(originalLookdev, File(dir, "lookdev.js").readText())
        assertEquals(originalScene, File(dir, "scenes/scene_01.js").readText())

        // Startup crash recovery rolls back simulated uncommitted transaction journal
        val txDir = File(dir, "transactions").apply { mkdirs() }
        File(txDir, "lookdev.bak").apply { writeText(originalLookdev) }
        File(dir, "lookdev.js").writeText("CORRUPTED_PARTIAL_WRITE")
        File(txDir, "tx_crashed.json").writeText(
            """
            {
              "transactionId": "tx_crashed",
              "projectId": "proj_patch",
              "baseRevision": 1,
              "state": "COMMITTING",
              "affectedFiles": ["lookdev.js"],
              "backupPaths": { "lookdev.js": "transactions/lookdev.bak" },
              "tempPaths": {}
            }
            """.trimIndent()
        )
        val recovery = PatchApplierV12.recoverIncompleteTransactions(dir)
        assertEquals(1, recovery.rolledBackCount)
        assertEquals(originalLookdev, File(dir, "lookdev.js").readText())

        // 16. Persistent Undo/Redo round-trip + external mutation conflict detection
        val okBatch = PatchApplierV12.applyMultiFileBatch(dir, "proj_patch", listOf(pA, pB), true, undoEngine)
        assertTrue(okBatch.ok)
        assertTrue(undoEngine.canUndo)

        // Reload history into fresh engine instance to verify persistence
        val reloadedUndo = ProjectRevisionUndoEngine().apply { loadPersistedHistory(dir) }
        assertTrue(reloadedUndo.canUndo)
        val undone = reloadedUndo.undo(dir)
        assertTrue(undone.ok)
        assertEquals(originalLookdev, File(dir, "lookdev.js").readText())
        assertEquals(originalScene, File(dir, "scenes/scene_01.js").readText())

        val redone = reloadedUndo.redo(dir)
        assertTrue(redone.ok)
        assertTrue(File(dir, "lookdev.js").readText().contains("1.2"))

        // External mutation breaks SHA precondition -> Undo detects conflict cleanly instead of clobbering
        File(dir, "lookdev.js").writeText("export const EXTERNAL_EDIT = true;\n")
        val conflictUndo = reloadedUndo.undo(dir)
        assertFalse(conflictUndo.ok)
        assertEquals("E_UNDO_EXTERNAL_CHANGE", conflictUndo.errorCode)
    }

    // =========================================================================
    // 12.6 VISUAL INSPECTOR & PHASE 5 25-EVENT BRIDGE WHITELIST
    // =========================================================================

    @Test
    fun visualInspector_nonDestructiveOverridesAndAll25BridgeEventsWhitelisted() {
        val base = mapOf("lensMm" to 50.0, "exposure" to 0.0, "duckAmountDb" to 8.0)
        val overrides = JSONObject("""{"projectRevision":4,"lookdev":{"exposure":0.8},"audio":{}}""")
        val resolved = VisualInspectorEngineV12.resolveParameters(base, overrides)
        val expParam = resolved.first { it.spec.key == "exposure" }
        val lensParam = resolved.first { it.spec.key == "lensMm" }
        assertTrue(expParam.isOverridden)
        assertEquals(0.8, expParam.effectiveValue, 1e-6)
        assertFalse(lensParam.isOverridden)
        assertEquals(50.0, lensParam.effectiveValue, 1e-6)

        // Stale revision rejected
        val stale = VisualInspectorEngineV12.applyInspectorOverride(overrides, 3, 4, "bloom", 55.0)
        assertTrue(stale.isFailure)

        // Valid update + clamp + reset (null)
        val updated = VisualInspectorEngineV12.applyInspectorOverride(overrides, 4, 4, "bloom", 150.0).getOrThrow()
        assertEquals(100.0, updated.getJSONObject("lookdev").getDouble("bloom"), 1e-6)
        assertEquals(5, updated.getInt("projectRevision"))

        val reset = VisualInspectorEngineV12.applyInspectorOverride(updated, 5, 5, "bloom", null).getOrThrow()
        assertFalse(reset.getJSONObject("lookdev").has("bloom"))

        // Verify all 25 Phase 5 bridge events pass Zero-Trust WebViewSandboxPolicy validation
        assertEquals(25, Phase5BridgeEventV12.ALL_PHASE5_EVENT_TYPES.size)
        Phase5BridgeEventV12.ALL_PHASE5_EVENT_TYPES.forEach { evtType ->
            val accepted = WebViewSandboxPolicy.validateBridgeOriginAndPayload(
                isMainFrame = true,
                sourceScheme = WebViewSandboxPolicy.ALLOWED_SCHEME,
                sourceHost = WebViewSandboxPolicy.ALLOWED_HOST,
                rawPayload = """{"type":"$evtType"}"""
            )
            assertNotNull("Phase 5 bridge event '$evtType' must be whitelisted", accepted)
        }
        // Forged unknown event type & spoofed host are still strictly rejected
        assertEquals(
            null,
            WebViewSandboxPolicy.validateBridgeOriginAndPayload(
                isMainFrame = true,
                sourceScheme = WebViewSandboxPolicy.ALLOWED_SCHEME,
                sourceHost = WebViewSandboxPolicy.ALLOWED_HOST,
                rawPayload = """{"type":"stage.forged.rce"}"""
            )
        )
        assertEquals(
            null,
            WebViewSandboxPolicy.validateBridgeOriginAndPayload(
                isMainFrame = true,
                sourceScheme = "https",
                sourceHost = "evil.example.com",
                rawPayload = """{"type":"stage.select.request"}"""
            )
        )
    }
}
