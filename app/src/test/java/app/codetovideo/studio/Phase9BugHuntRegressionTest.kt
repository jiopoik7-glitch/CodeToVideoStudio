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
}
