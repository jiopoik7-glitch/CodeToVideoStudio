package app.codetovideo.studio

import app.codetovideo.studio.ai.MasterPromptV50
import app.codetovideo.studio.core.HealthSeverity
import app.codetovideo.studio.core.ProjectMetadataParser
import app.codetovideo.studio.core.ScriptHealthValidator
import app.codetovideo.studio.core.SrtSubtitleParser
import app.codetovideo.studio.render.SfxCatalog
import org.junit.Assert.assertEquals
import org.junit.Assert.assertFalse
import org.junit.Assert.assertTrue
import org.junit.Test
import java.io.File

class StudioCraftV50Test {

    @Test
    fun sfxCatalogV50_has310PlusUniqueCleanIds() {
        assertTrue("Expected >= 310 Studio Audio items, got ${SfxCatalog.ALL.size}", SfxCatalog.ALL.size >= 310)
        assertTrue("Expected >= 290 SFX entries, got ${SfxCatalog.SFX_ONLY.size}", SfxCatalog.SFX_ONLY.size >= 290)
        assertTrue("Expected >= 20 Ambience beds, got ${SfxCatalog.AMBIENCE_ONLY.size}", SfxCatalog.AMBIENCE_ONLY.size >= 20)

        val ids = SfxCatalog.ALL.map { it.id }
        assertEquals("All SFX/Ambience IDs must be unique", ids.size, ids.toSet().size)
        val badIds = ids.filter { it.isBlank() || it.contains(" ") || it != it.lowercase() }
        assertTrue("Found malformed SFX IDs (spaces/uppercase/blank): $badIds", badIds.isEmpty())
        assertTrue("Fixed hologram_hum_burst must exist", SfxCatalog.ALL.any { it.id == "hologram_hum_burst" })
    }

    @Test
    fun metadataParserV50_supportsSchema50AndAutoTitleSync() {
        val src = """
            /*<studio-meta>
            {
              "schemaVersion": 50,
              "title": "Swiss Editorial Fintech 2026",
              "defaultDurationSeconds": 12,
              "seed": 501,
              "colorGrade": "apple_clean",
              "props": [
                { "key": "headline", "label": "Judul", "type": "text", "default": "STUDIO CRAFT" }
              ]
            }
            </studio-meta>*/
            const safe = ui.safeRect(W, H);
            ctx.fillStyle = "#F5F7FA";
            ctx.fillRect(0, 0, W, H);
        """.trimIndent()

        val meta = ProjectMetadataParser.parse(src)
        assertEquals("Swiss Editorial Fintech 2026", meta.title)
        assertEquals(12, meta.defaultDurationSeconds)
        assertEquals("apple_clean", meta.colorGrade)

        val synced = ProjectMetadataParser.resolveSyncedTitle(src, "Template Lama v4.0")
        assertEquals("Swiss Editorial Fintech 2026", synced)

        val fallback = ProjectMetadataParser.resolveSyncedTitle("ctx.fillRect(0,0,W,H);", "Nama Proyek Aktif")
        assertEquals("Nama Proyek Aktif", fallback)
    }

    @Test
    fun scriptHealthValidator_detectsErrorsWarningsAnd3dModeAccurately() {
        val emptyReport = ScriptHealthValidator.validate("   ")
        assertEquals(HealthSeverity.ERROR, emptyReport.status)

        val brokenBraces = ScriptHealthValidator.validate("ctx.fillRect(0, 0, W, H); if (true) {")
        assertEquals(HealthSeverity.ERROR, brokenBraces.status)
        assertTrue(brokenBraces.issues.any { it.message.contains("Kurung kurawal") })

        val blockedApi = ScriptHealthValidator.validate("window.alert('x'); ctx.fillRect(0, 0, W, H);")
        assertEquals(HealthSeverity.WARNING, blockedApi.status)
        assertTrue(blockedApi.issues.any { it.message.contains("window") })

        val healthy2d = ScriptHealthValidator.validate(
            """
            const safe = ui.safeRect(W, H);
            ctx.fillStyle = "#F8FAFC";
            ctx.fillRect(0, 0, W, H);
            """.trimIndent()
        )
        assertEquals(HealthSeverity.OK, healthy2d.status)
        assertFalse(healthy2d.uses3d)
        assertTrue(healthy2d.summaryLabel.contains("2D"))

        val healthy3d = ScriptHealthValidator.validate(
            """
            const sc = studio3D.createScene({ mode: "toon" });
            sc.renderTo(ctx);
            """.trimIndent()
        )
        assertEquals(HealthSeverity.OK, healthy3d.status)
        assertTrue(healthy3d.uses3d)
        assertTrue(healthy3d.summaryLabel.contains("3D"))
    }

    @Test
    fun srtSubtitleParser_autoTimesPlainLinesAcrossDuration() {
        val plain = """
            Halo kreator Indonesia
            Ini contoh teks biasa tanpa timestamp
            Otomatis terbagi rapi sepanjang durasi video
        """.trimIndent()

        val cues = SrtSubtitleParser.parse(plain, totalDurationSeconds = 9.0)
        assertEquals(3, cues.size)
        assertEquals(0.0, cues[0].start, 0.05)
        assertTrue(cues[0].end > 2.5 && cues[0].end <= 3.1)
        assertTrue(cues[2].end <= 9.05 && cues[2].end >= 8.5)
        assertEquals("Otomatis terbagi rapi sepanjang durasi video", cues[2].text)
    }

    @Test
    fun masterPromptV50_wizardAndFeatureDemosAreValidAndZeroDocsDrift() {
        assertTrue(MasterPromptV50.WIZARD_FEATURES.size >= 8)
        assertTrue(MasterPromptV50.FEATURE_DEMOS.size >= 6)

        val validAudioIds = SfxCatalog.ALL.map { it.id }.toSet() + SfxCatalog.BGM_PRESETS.map { it.id }.toSet() + "none"
        MasterPromptV50.FEATURE_DEMOS.forEach { demo ->
            val parsed = ProjectMetadataParser.parse(demo.demoScript)
            assertTrue("Demo ${demo.id} must have valid title", parsed.title.isNotBlank())
            val health = ScriptHealthValidator.validate(demo.demoScript)
            assertFalse("Demo ${demo.id} has syntax errors: ${health.issues}", health.status == HealthSeverity.ERROR)
            parsed.audio.cues.forEach { cue ->
                assertTrue("Demo ${demo.id} references unknown SFX '${cue.sfx}'", cue.sfx in validAudioIds)
            }
            if (parsed.audio.ambience.isNotBlank()) {
                assertTrue("Demo ${demo.id} references unknown ambience '${parsed.audio.ambience}'", parsed.audio.ambience in validAudioIds)
            }
        }

        val generatedWizardPrompt = MasterPromptV50.buildWizardPrompt(
            topic = "Cara kerja baterai solid-state",
            styleTitle = MasterPromptV50.WIZARD_STYLES.first().first,
            aspect = "9:16",
            durationSeconds = 15,
            selectedFeatureIds = setOf("safe_layout", "smart_transitions", "cam2d_director")
        )
        assertTrue(generatedWizardPrompt.contains("Cara kerja baterai solid-state"))
        assertTrue(generatedWizardPrompt.contains("ui.safeRect"))
        assertTrue(generatedWizardPrompt.contains("rm.fx"))
        assertTrue(generatedWizardPrompt.contains("cam2D"))
    }

    @Test
    fun antiAiSlopUiAudit_zeroEmojisAcrossAllComposeUiFiles() {
        val candidateRoots = listOf(
            File("src/main/java/app/codetovideo/studio/ui"),
            File("app/src/main/java/app/codetovideo/studio/ui")
        )
        val uiDir = candidateRoots.firstOrNull { it.exists() && it.isDirectory }
            ?: error("Could not locate UI source directory from ${File(".").absolutePath}")

        val uiFiles = listOf(
            File(uiDir, "StudioApp.kt"),
            File(uiDir, "StudioProPanels.kt"),
            File(uiDir, "SfxStudioModal.kt"),
            File(uiDir, "AiCreatorScreen.kt"),
            File(uiDir, "SecurityCenterModal.kt"),
            File(uiDir, "StudioIcons.kt"),
            File(uiDir, "theme/Theme.kt")
        )

        val forbiddenChars = setOf(
            '\u2728', // sparkles
            '\u2699', // gear
            '\u25B6', // play triangle
            '\u23F8', // pause
            '\u25A0', // square stop
            '\u2605', // star
            '\u26A1', // lightning
            '\u2705', // check mark emoji
            '\u274C', // cross mark emoji
            '\u26A0', // warning sign emoji
            '\u23F1', // stopwatch
            '\u23F3', // hourglass
            '\uFE0F'  // emoji variation selector
        )

        val violations = mutableListOf<String>()
        uiFiles.forEach { file ->
            assertTrue("Missing UI file: ${file.path}", file.exists())
            file.readLines().forEachIndexed { idx, line ->
                val hasSurrogateEmoji = line.any { it.code in 0xD83C..0xD83E }
                val hasForbidden = line.any { it in forbiddenChars }
                if (hasSurrogateEmoji || hasForbidden) {
                    violations += "${file.name}:${idx + 1}: ${line.trim().take(90)}"
                }
            }
        }
        assertTrue(
            "Anti-AI-Slop rule violated! Found emoji/symbol glyphs in Compose UI:\n${violations.joinToString("\n")}",
            violations.isEmpty()
        )
    }
}
