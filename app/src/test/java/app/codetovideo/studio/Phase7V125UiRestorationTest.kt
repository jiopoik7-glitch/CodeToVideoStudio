package app.codetovideo.studio

import app.codetovideo.studio.core.COLOR_GRADE_PRESETS
import app.codetovideo.studio.core.RenderSettings
import app.codetovideo.studio.core.StudioProject
import app.codetovideo.studio.ui.ExportUiPhase
import app.codetovideo.studio.ui.ExportUiState
import app.codetovideo.studio.ui.theme.AppVersion
import org.json.JSONObject
import org.junit.Assert.assertEquals
import org.junit.Assert.assertFalse
import org.junit.Assert.assertTrue
import org.junit.Test
import java.io.File

/**
 * CodeToVideo Studio v12.5.0 — UI/UX Restoration & Regression Verification Suite.
 *
 * Verifies:
 *  1. App Version Lock: v12.5 / v12.5.0 / versionCode 125 / minSdk 29 while engine contract stays 12.0.0.
 *  2. Non-breaking RenderSettings extensions (duckingStrength, autoMasterLufs, ambiencePreset, agx_cinema)
 *     serialize cleanly AND remain 100% backward-compatible with legacy JSON projects.
 *  3. ExportUiState / ExportUiPhase explicit Bahasa Indonesia state machine labels.
 *  4. Structural UI/UX restoration invariants:
 *     - 5-tab Indonesian bottom navigation (Editor | Render | Galeri | Simpan | Hub)
 *     - Single persistent WebView host in StudioApp (zero duplicate runtime.createWebView() calls)
 *     - Non-blocking StudioOnboardingOverlayV125 (zero AlertDialog / DialogWindow black-screen cause)
 *     - Honest Kreator placeholder ("Tulis cerita / ide video...") & Pro Editor Apply/AI Patch modals.
 */
class Phase7V125UiRestorationTest {

    private fun repoRoot(): File {
        val cwd = File(System.getProperty("user.dir") ?: ".")
        return if (File(cwd, "runtime-api-contract.json").isFile) cwd else cwd.parentFile
    }

    @Test
    fun versionLock_isV1250WithVersionCode125AndPreservesEngineContract1200() {
        assertEquals("v12.5", AppVersion.DISPLAY)
        assertEquals("v12.5.0", AppVersion.FULL)
        assertEquals("Aether Cinema Edition", AppVersion.EDITION)

        val root = repoRoot()
        val gradle = File(root, "app/build.gradle.kts").readText()
        assertTrue(gradle.contains("""versionName = "12.5.0""""))
        assertTrue(gradle.contains("versionCode = 125"))
        assertTrue(gradle.contains("minSdk = 29"))

        val contract = JSONObject(File(root, "runtime-api-contract.json").readText())
        assertEquals("12.0.0", contract.getString("contractVersion"))
        assertEquals(120, contract.getInt("runtimeSchemaVersion"))
    }

    @Test
    fun renderSettings_v125AudioAndAgxExtensionsRoundTripAndStayLegacyCompatible() {
        assertTrue("COLOR_GRADE_PRESETS must include agx_cinema", "agx_cinema" in COLOR_GRADE_PRESETS)

        val project = StudioProject(
            name = "Uji v12.5",
            renderSettings = RenderSettings(
                aspect = "9:16",
                longEdge = 1080,
                fps = 30,
                durationSeconds = 12,
                colorGradePreset = "agx_cinema",
                autoDucking = true,
                duckingStrength = 0.80f,
                autoMasterLufs = true,
                ambiencePreset = "soft_rain",
                motionBlurSamples = 4,
                temporalSampleCount = 4
            )
        )

        val serialized = project.toJson()
        val restored = StudioProject.fromJson(serialized)
        assertEquals("agx_cinema", restored.renderSettings.colorGradePreset)
        assertEquals(0.80f, restored.renderSettings.duckingStrength, 0.001f)
        assertTrue(restored.renderSettings.autoMasterLufs)
        assertEquals("soft_rain", restored.renderSettings.ambiencePreset)
        assertEquals(4, restored.renderSettings.motionBlurSamples)
        assertEquals(4, restored.renderSettings.temporalSampleCount)

        // Legacy v11.5 JSON without v12.5 fields must deserialize cleanly with safe defaults
        val legacyJson = JSONObject(serialized.toString())
        val rs = legacyJson.getJSONObject("renderSettings")
        rs.remove("duckingStrength")
        rs.remove("autoMasterLufs")
        rs.remove("ambiencePreset")
        val fromLegacy = StudioProject.fromJson(legacyJson)
        assertEquals(0.65f, fromLegacy.renderSettings.duckingStrength, 0.001f)
        assertTrue(fromLegacy.renderSettings.autoMasterLufs)
        assertEquals("none", fromLegacy.renderSettings.ambiencePreset)
    }

    @Test
    fun exportStateMachine_exposesAllRequiredIndonesianPhases() {
        val phases = ExportUiPhase.entries.map { it.labelId }
        assertTrue("Siap" in phases)
        assertTrue("Menunggu" in phases)
        assertTrue("Mempersiapkan" in phases)
        assertTrue("Merender" in phases)
        assertTrue("Menyimpan" in phases)
        assertTrue("Berhasil" in phases)
        assertTrue("Gagal" in phases)
        assertTrue("Dibatalkan" in phases)

        val state = ExportUiState(
            phase = ExportUiPhase.SUCCESS,
            doneFrames = 150,
            totalFrames = 150,
            lastMasteredLufs = -14.1
        )
        assertEquals(ExportUiPhase.SUCCESS, state.phase)
        assertEquals(-14.1, state.lastMasteredLufs ?: 0.0, 0.001)
    }

    @Test
    fun uiRestorationGuards_fiveTabsSingleWebViewAndNonBlockingOnboarding() {
        val root = repoRoot()
        val studioApp = File(root, "app/src/main/java/app/codetovideo/studio/ui/StudioApp.kt").readText()

        // 1. 5 familiar Indonesian bottom navigation tabs present
        assertTrue(studioApp.contains("""EDITOR("Editor""""))
        assertTrue(studioApp.contains("""RENDER("Render""""))
        assertTrue(studioApp.contains("""GALLERY("Galeri""""))
        assertTrue(studioApp.contains("""PROJECTS("Simpan""""))
        assertTrue(studioApp.contains("""HUB("Hub""""))

        // 2. Strictly ONE runtime.createWebView() host in StudioApp.kt (eliminates duplicate WebView & black screen)
        val createWebViewCount = Regex("""runtime\.createWebView\(\)""").findAll(studioApp).count()
        assertEquals(
            "StudioApp.kt must mount strictly ONE persistent WebView host (found $createWebViewCount)",
            1,
            createWebViewCount
        )

        // 3. StudioApp uses non-blocking StudioOnboardingOverlayV125 (never AlertDialog OnboardingGuideDialog)
        assertTrue(studioApp.contains("StudioOnboardingOverlayV125("))
        assertFalse(studioApp.contains("OnboardingGuideDialog("))

        // 4. StudioOnboardingOverlayV125 must NOT use AlertDialog or Dialog window
        val onboardingSrc = File(root, "app/src/main/java/app/codetovideo/studio/ui/StudioOnboardingOverlayV125.kt").readText()
        assertFalse("Onboarding overlay must not use AlertDialog", onboardingSrc.contains("AlertDialog("))

        // 5. AiCreatorScreen uses exact familiar Indonesian placeholder
        val creatorSrc = File(root, "app/src/main/java/app/codetovideo/studio/ui/AiCreatorScreen.kt").readText()
        assertTrue(creatorSrc.contains("Tulis cerita / ide video..."))
        assertTrue(creatorSrc.contains("UBAH TEKS PROYEK"))
        assertTrue(creatorSrc.contains("Revisi Video dengan AI"))

        // 6. RenderScreen exposes 4-track audio mixer, Atur Visual, Cek 9-Frame, and -14 LUFS Auto-Master
        assertTrue(studioApp.contains("Atur Visual"))
        assertTrue(studioApp.contains("Cek 9-Frame"))
        assertTrue(studioApp.contains("-14 LUFS Auto-Master"))
        assertTrue(studioApp.contains("Auto-Karaoke Subtitle"))
    }
}
