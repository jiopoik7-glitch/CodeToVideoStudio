package app.codetovideo.studio

import app.codetovideo.studio.ai.AiConfig
import app.codetovideo.studio.ai.AiEngineRouter
import app.codetovideo.studio.ai.AiModelTier
import app.codetovideo.studio.ai.AiSourceMode
import app.codetovideo.studio.ai.AiVideoDirector
import app.codetovideo.studio.ai.StudioContextAssembler
import com.google.firebase.ai.type.ThinkingLevel
import org.junit.Assert.assertEquals
import org.junit.Assert.assertFalse
import org.junit.Assert.assertTrue
import org.junit.Test
import java.io.File

class Phase8FirebaseAiLogicTest {

    private fun projectRoot(): File {
        val cwd = File(System.getProperty("user.dir") ?: ".")
        return if (File(cwd, "app/build.gradle.kts").exists()) cwd else cwd.parentFile
    }

    @Test
    fun `default AI config uses Firebase built-in with visual preview enabled and preserves BYOK`() {
        val defaults = AiConfig()
        assertEquals(AiSourceMode.FIREBASE_BUILTIN, defaults.sourceMode)
        assertEquals(AiModelTier.SMART, defaults.modelTier)
        assertTrue(defaults.includePreviewImageOnVisualRevise)
        assertTrue(AiSourceMode.entries.contains(AiSourceMode.BYOK))
    }

    @Test
    fun `thinking level invariant never pairs gemini-4-hydrogen with MINIMAL`() {
        for (tier in AiModelTier.entries) {
            if (tier.primaryModelName.contains("gemini-4-hydrogen") || tier.primaryModelName.contains("pro")) {
                assertTrue(
                    "Primary model ${tier.primaryModelName} must use LOW/MEDIUM/HIGH thinking level",
                    tier.primaryThinking != ThinkingLevel.MINIMAL
                )
            }
            if (tier.fallbackModelName.contains("gemini-4-hydrogen") || tier.fallbackModelName.contains("pro")) {
                assertTrue(
                    "Fallback model ${tier.fallbackModelName} must use LOW/MEDIUM/HIGH thinking level",
                    tier.fallbackThinking != ThinkingLevel.MINIMAL
                )
            }
        }
        assertEquals(ThinkingLevel.MINIMAL, AiModelTier.FAST.primaryThinking)
        assertEquals(ThinkingLevel.LOW, AiModelTier.SMART.primaryThinking)
    }

    @Test
    fun `transient failure classifier distinguishes 429 or 503 from 403 or App Check errors`() {
        assertTrue(AiEngineRouter.isTransientServerMessage("HTTP 429 RESOURCE_EXHAUSTED"))
        assertTrue(AiEngineRouter.isTransientServerMessage("503 Service Unavailable"))
        assertFalse(AiEngineRouter.isTransientServerMessage("403 App Check token invalid"))
        assertFalse(AiEngineRouter.isTransientServerMessage("400 Invalid API argument"))
        assertFalse(AiEngineRouter.isTransientAiFailure(IllegalArgumentException("non-server error")))
    }

    @Test
    fun `environment brain extracts compact skill digest respecting token budget`() {
        val skillFile = File(projectRoot(), "app/src/main/assets/docs/skill.md")
        assertTrue("Expected bundled skill.md asset", skillFile.isFile)
        val raw = skillFile.readText(Charsets.UTF_8)
        val digest = StudioContextAssembler.extractCompactSkillDigest(raw)
        assertTrue(digest.isNotBlank())
        assertTrue("Skill digest should stay compact (< 4200 chars)", digest.length <= 4200)
        assertTrue(
            "Skill digest should include core engine API guidance",
            digest.contains("onFrame") || digest.contains("sc.") || digest.contains("stage25d") || digest.contains("setup")
        )
    }

    @Test
    fun `visual audit parser parses structured Indonesian JSON report cleanly`() {
        val sampleJson = """
            {
              "overallScore": 78,
              "summaryId": "Komposisi utama sudah baik, namun headline agak terlalu dekat tepi atas.",
              "findings": [
                {
                  "severity": "HIGH",
                  "category": "SAFE_ZONE",
                  "descriptionId": "Frame #1-3: Judul utama terpotong area UI atas TikTok/Reels."
                },
                {
                  "severity": "MEDIUM",
                  "category": "GROUNDING",
                  "descriptionId": "Frame #5: Produk tampak sedikit melayang dari alas studio."
                }
              ],
              "fixDirective": "Turunkan headline ke safe-zone dan ground produk dengan sc.place."
            }
        """.trimIndent()
        val report = AiVideoDirector.parseVisualAuditReport(sampleJson, "gemini-4-hydrogen")
        assertEquals(78, report.overallScore)
        assertEquals(2, report.findings.size)
        assertEquals("HIGH", report.findings[0].severity)
        assertEquals("SAFE_ZONE", report.findings[0].category)
        assertTrue(report.summaryId.contains("headline"))
        assertTrue(report.fixDirective.contains("sc.place"))
    }

    @Test
    fun `summary line extractor parses RINGKASAN marker cleanly`() {
        val raw = """
            RINGKASAN: Warna aksen diubah menjadi emas sinematik dan hook dipercepat 20%.
            ```js
            function onFrame(ctx, w, h, t) {}
            ```
        """.trimIndent()
        assertEquals(
            "Warna aksen diubah menjadi emas sinematik dan hook dipercepat 20%.",
            AiVideoDirector.extractSummaryLine(raw)
        )
        assertTrue(AiVideoDirector.extractCodeBlock(raw).contains("function onFrame"))
    }

    @Test
    fun `App Check initialization, CI build safety, and 5-tab Indonesian nav invariants hold`() {
        val mainActivity = File(projectRoot(), "app/src/main/java/app/codetovideo/studio/MainActivity.kt").readText()
        assertTrue(
            "MainActivity.onCreate must call configureAppCheck(this, intent)",
            mainActivity.contains("configureAppCheck(this, intent)")
        )

        val appCheckInit = File(projectRoot(), "app/src/main/java/app/codetovideo/studio/ai/FirebaseAppCheckInitializer.kt").readText()
        assertTrue("Debug App Check secret seeding must use synchronous .commit()", appCheckInit.contains(".commit()"))
        assertTrue("Release must use RecaptchaAppCheckProviderFactory", appCheckInit.contains("RecaptchaAppCheckProviderFactory"))

        val appGradle = File(projectRoot(), "app/build.gradle.kts").readText()
        assertTrue(
            "app/build.gradle.kts must conditionally apply google-services when google-services.json exists",
            appGradle.contains("file(\"google-services.json\").exists()") &&
                appGradle.contains("com.google.gms.google-services")
        )

        val workflow = File(projectRoot(), ".github/workflows/android-apk.yml").readText()
        assertTrue("GitHub Actions workflow should support optional GOOGLE_SERVICES_JSON secret", workflow.contains("GOOGLE_SERVICES_JSON"))

        val studioApp = File(projectRoot(), "app/src/main/java/app/codetovideo/studio/ui/StudioApp.kt").readText()
        listOf("\"Editor\"", "\"Render\"", "\"Galeri\"", "\"Simpan\"", "\"Hub\"").forEach { tabLabel ->
            assertTrue("Must preserve Indonesian bottom tab $tabLabel", studioApp.contains(tabLabel))
        }
        assertTrue("Must include floating AI Undo bar", studioApp.contains("Revisi AI Diterapkan") && studioApp.contains("Urungkan"))
        assertTrue("Must include 1-tap AI fix button on Render preview overlay", studioApp.contains("Perbaiki dengan AI"))
    }
}
