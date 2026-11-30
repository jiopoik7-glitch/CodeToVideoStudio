package app.codetovideo.studio

import app.codetovideo.studio.ai.MasterPromptV21
import app.codetovideo.studio.ai.MasterPromptV30
import app.codetovideo.studio.core.AudioCue
import app.codetovideo.studio.core.ProjectMetadataParser
import app.codetovideo.studio.core.PropType
import app.codetovideo.studio.core.RenderSettings
import app.codetovideo.studio.core.SrtSubtitleParser
import app.codetovideo.studio.core.StudioAudioConfig
import app.codetovideo.studio.core.StudioMetadata
import app.codetovideo.studio.core.StudioProject
import app.codetovideo.studio.core.StudioSubtitleConfig
import app.codetovideo.studio.core.StudioTemplates
import app.codetovideo.studio.core.StudioTemplatesV21
import app.codetovideo.studio.core.StudioTemplatesV30
import app.codetovideo.studio.core.SubtitleCue
import app.codetovideo.studio.render.ProceduralAudioEngine
import app.codetovideo.studio.render.SfxCatalog
import app.codetovideo.studio.render.WebCanvasRuntime
import org.junit.Assert.assertEquals
import org.junit.Assert.assertFalse
import org.junit.Assert.assertNotNull
import org.junit.Assert.assertNull
import org.junit.Assert.assertTrue
import org.junit.Test

class CinemaEngineV21Test {

    @Test
    fun sfxCatalog_containsAtLeast100SfxAnd15AmbienceBeds() {
        val sfxList = SfxCatalog.ALL.filter { !it.isAmbience }
        val ambienceList = SfxCatalog.ALL.filter { it.isAmbience }
        assertTrue("Expected >= 100 SFX presets, got ${sfxList.size}", sfxList.size >= 100)
        assertTrue("Expected >= 15 ambience beds, got ${ambienceList.size}", ambienceList.size >= 15)
        assertEquals(sfxList.size + ambienceList.size, SfxCatalog.ALL.size)
        // Unique IDs
        assertEquals(SfxCatalog.ALL.size, SfxCatalog.ALL.map { it.id }.toSet().size)
        // Impact detection for auto-ducking
        assertTrue(SfxCatalog.isImpactSfx("cinema_boom"))
        assertTrue(SfxCatalog.isImpactSfx("bass_hit"))
        assertTrue(SfxCatalog.isImpactSfx("impact_thud"))
        assertFalse(SfxCatalog.isImpactSfx("ui_click"))
    }

    @Test
    fun srtSubtitleParser_parsesStandardSrtAndQuickLinesAndRoundTrips() {
        val srt = """
            1
            00:00:00,250 --> 00:00:02,500
            Selamat datang di Cinema Engine Pro

            2
            00:00:02,600 --> 00:00:05,000
            Render 3D dan Liquid Glass 100% offline!
        """.trimIndent()
        val parsed = SrtSubtitleParser.parse(srt)
        assertEquals(2, parsed.size)
        assertEquals(0.25, parsed[0].start, 0.01)
        assertEquals(2.50, parsed[0].end, 0.01)
        assertEquals("Selamat datang di Cinema Engine Pro", parsed[0].text)

        val formatted = SrtSubtitleParser.formatToSrt(parsed)
        val reparsed = SrtSubtitleParser.parse(formatted)
        assertEquals(parsed.size, reparsed.size)
        assertEquals(parsed[1].text, reparsed[1].text)

        val quick = """
            0.2 - 1.8 : Baris pertama cepat
            2.0 - 4.5 : Baris kedua cepat
        """.trimIndent()
        val quickParsed = SrtSubtitleParser.parse(quick)
        assertEquals(2, quickParsed.size)
        assertEquals(0.2, quickParsed[0].start, 0.01)
        assertEquals("Baris kedua cepat", quickParsed[1].text)
    }

    @Test
    fun proceduralWaveform_computesNormalizedBarsUpTo180Seconds() {
        val cfg = StudioAudioConfig(
            ambience = "cinematic_drone",
            ambienceVolume = 0.2f,
            cues = listOf(
                AudioCue(atSeconds = 1.0, atProgress = null, sfx = "cinema_boom", gain = 0.9f),
                AudioCue(atSeconds = 3.5, atProgress = null, sfx = "glass_shimmer", gain = 0.7f)
            )
        )
        val bars = ProceduralAudioEngine.computeTimelineWaveform(durationSeconds = 5, config = cfg, bars = 48)
        assertEquals(48, bars.size)
        assertTrue(bars.all { it in 0f..1f })
        assertTrue("Expected waveform peaks above 0.5", bars.maxOrNull()!! > 0.5f)

        val longBars = ProceduralAudioEngine.computeTimelineWaveform(durationSeconds = 180, config = cfg, bars = 64)
        assertEquals(64, longBars.size)
        assertTrue(longBars.all { it in 0f..1f })
    }

    @Test
    fun studioProject_effectiveOverridesAndTrueFullHdRenderDimensionsWork() {
        val settings = RenderSettings(longEdge = 1080, aspect = "9:16", fps = 60, durationSeconds = 5, motionBlurSamples = 4, showSafeZone = true)
        assertEquals(1080 to 1920, settings.dimensions())
        assertEquals(300, settings.totalFrames())

        // Verify all v3.0 Standard Short-Edge Resolution Tiers
        assertEquals(480 to 854, RenderSettings(longEdge = 480, aspect = "9:16").dimensions())
        assertEquals(854 to 480, RenderSettings(longEdge = 480, aspect = "16:9").dimensions())
        assertEquals(480 to 480, RenderSettings(longEdge = 480, aspect = "1:1").dimensions())
        assertEquals(720 to 1280, RenderSettings(longEdge = 720, aspect = "9:16").dimensions())
        assertEquals(1280 to 720, RenderSettings(longEdge = 720, aspect = "16:9").dimensions())
        assertEquals(720 to 720, RenderSettings(longEdge = 720, aspect = "1:1").dimensions())
        assertEquals(1080 to 1920, RenderSettings(longEdge = 1080, aspect = "9:16").dimensions())
        assertEquals(1920 to 1080, RenderSettings(longEdge = 1080, aspect = "16:9").dimensions())
        assertEquals(1080 to 1080, RenderSettings(longEdge = 1080, aspect = "1:1").dimensions())
        assertEquals(1080 to 1350, RenderSettings(longEdge = 1080, aspect = "4:5").dimensions())
        assertEquals(1440 to 2560, RenderSettings(longEdge = 1440, aspect = "9:16").dimensions())
        assertEquals(2560 to 1440, RenderSettings(longEdge = 1440, aspect = "16:9").dimensions())
        assertEquals(2160 to 3840, RenderSettings(longEdge = 2160, aspect = "9:16").dimensions())
        assertEquals(3840 to 2160, RenderSettings(longEdge = 2160, aspect = "16:9").dimensions())

        // Verify 180s duration support (3 minutes @ 60fps = 10800 frames)
        val longSettings = RenderSettings(longEdge = 1080, aspect = "9:16", fps = 60, durationSeconds = 180)
        assertEquals(10800, longSettings.totalFrames())

        val baseMeta = StudioMetadata(
            title = "Test",
            defaultDurationSeconds = 5,
            seed = 1,
            props = emptyList(),
            audio = StudioAudioConfig(ambience = "soft_lofi_pad", cues = listOf(AudioCue(0.5, null, "ui_click"))),
            subtitles = StudioSubtitleConfig(enabled = false, preset = "pill_highlight", cues = emptyList())
        )
        val overrideCues = listOf(AudioCue(1.2, null, "cinema_boom", 0.9f))
        val overrideSubs = StudioSubtitleConfig(
            enabled = true,
            preset = "universe_bold",
            cues = listOf(SubtitleCue(0.0, 2.0, "Hook Viral"))
        )
        val proj = StudioProject(
            renderSettings = settings,
            audioCueOverrides = overrideCues,
            subtitleConfig = overrideSubs
        )
        val effAudio = proj.effectiveAudioConfig(baseMeta)
        assertEquals("soft_lofi_pad", effAudio.ambience)
        assertEquals(1, effAudio.cues.size)
        assertEquals("cinema_boom", effAudio.cues[0].sfx)

        val effSub = proj.effectiveSubtitles(baseMeta)
        assertTrue(effSub.enabled)
        assertEquals("universe_bold", effSub.preset)
        assertEquals(1, effSub.cues.size)
    }

    @Test
    fun flexibleDurationParser_supportsSecondsAndMmSsAndClampsTo180() {
        assertEquals(524_288, ProjectMetadataParser.MAX_SOURCE_CHARS)
        assertEquals(180, ProjectMetadataParser.MAX_DURATION_SECONDS)

        assertEquals(45, ProjectMetadataParser.parseFlexibleDurationSeconds("45"))
        assertEquals(90, ProjectMetadataParser.parseFlexibleDurationSeconds("90s"))
        assertEquals(105, ProjectMetadataParser.parseFlexibleDurationSeconds("01:45"))
        assertEquals(150, ProjectMetadataParser.parseFlexibleDurationSeconds("2:30"))
        assertEquals(180, ProjectMetadataParser.parseFlexibleDurationSeconds("03:00"))
        assertEquals(180, ProjectMetadataParser.parseFlexibleDurationSeconds("05:00"))
        assertEquals(180, ProjectMetadataParser.parseFlexibleDurationSeconds("999"))
        assertEquals(1, ProjectMetadataParser.parseFlexibleDurationSeconds("1"))
        assertNull(ProjectMetadataParser.parseFlexibleDurationSeconds("0"))
        assertNull(ProjectMetadataParser.parseFlexibleDurationSeconds(""))
        assertEquals("01:45", ProjectMetadataParser.formatDurationMmSs(105))
        assertEquals("03:00", ProjectMetadataParser.formatDurationMmSs(180))
    }

    @Test
    fun universalMetadataParser_parsesObjectMapPropsScenesAndAutoInfersFromCode() {
        // 1. Object map format for props + leading comments before studio-meta + scenes
        val scriptWithMapProps = """
            // Leading comment before studio-meta
            /*<studio-meta>
            {
              "schemaVersion": 30,
              "title": "Remotion Test",
              "defaultDurationSeconds": 120,
              "colorGrade": "kodak_2383",
              "scenes": [
                { "id": "intro", "label": "1. Hook", "start": 0, "end": 30 },
                { "id": "core", "label": "2. Inti", "start": 30, "end": 120 }
              ],
              "props": {
                "headline": { "type": "text", "label": "Judul", "default": "Halo v3.0" },
                "accentColor": "#38BDF8",
                "cameraZoom": { "type": "number", "min": 0.5, "max": 2.0, "default": 1.1 },
                "enableBloom": true
              }
            }
            </studio-meta>*/
            const h = P.headline;
        """.trimIndent()
        val meta1 = ProjectMetadataParser.parse(scriptWithMapProps)
        assertNotNull(meta1)
        assertEquals(120, meta1.defaultDurationSeconds)
        assertEquals("kodak_2383", meta1.colorGrade)
        assertEquals(2, meta1.scenes.size)
        assertEquals("1. Hook", meta1.scenes[0].label)
        assertEquals(4, meta1.props.size)
        assertEquals(PropType.TEXT, meta1.props.first { it.key == "headline" }.type)
        assertEquals(PropType.COLOR, meta1.props.first { it.key == "accentColor" }.type)
        assertEquals(PropType.RANGE, meta1.props.first { it.key == "cameraZoom" }.type)
        assertEquals(PropType.BOOLEAN, meta1.props.first { it.key == "enableBloom" }.type)

        // 2. Auto-inference of P.<key> when props array is omitted
        val scriptWithoutMetaProps = """
            const title = P.heroText || "Default Hero";
            const col = P.primaryColor || "#FF6B8B";
            const speed = P.animSpeed || 1.25;
        """.trimIndent()
        val meta2 = ProjectMetadataParser.parse(scriptWithoutMetaProps)
        assertNotNull(meta2)
        assertEquals(3, meta2.props.size)
        assertEquals(PropType.COLOR, meta2.props.first { it.key == "primaryColor" }.type)
        assertEquals(PropType.RANGE, meta2.props.first { it.key == "animSpeed" }.type)
    }

    @Test
    fun smartErrorDebugger_producesIndonesianExplanationAndSnippet() {
        val source = """
            line1();
            const r = -10;
            ctx.arc(100, 100, r, 0, Math.PI * 2);
            line4();
        """.trimIndent()
        val info = WebCanvasRuntime.buildSmartError(
            rawMessage = "IndexSizeError: Failed to execute 'arc' on 'CanvasRenderingContext2D': The radius provided (-10) is negative.",
            line = 3,
            col = 5,
            sourceBody = source
        )
        assertEquals(3, info.lineNumber)
        assertTrue(info.indonesianExplanation.contains("radius", ignoreCase = true))
        assertTrue(info.codeSnippet.contains(">>> 3:"))
    }

    @Test
    fun showcaseTemplatesV30_V21_V11_andMasterPromptV30ContainRequiredBlocks() {
        assertEquals(9, StudioTemplatesV30.ALL.size)
        StudioTemplatesV30.ALL.forEach { (title, code) ->
            assertTrue("Template $title missing studio-meta", code.contains("/*<studio-meta>"))
            val parsed = ProjectMetadataParser.parse(code)
            assertNotNull("Template $title failed to parse metadata", parsed)
            assertTrue("Template $title has 0 props", parsed.props.size >= 3)
            assertTrue("Template $title has 0 scenes", parsed.scenes.isNotEmpty())
            assertTrue("Template $title duration invalid", parsed.defaultDurationSeconds in 5..180)
        }
        assertEquals(1, StudioTemplatesV30.DEV_TEMPLATES.size)
        val smokeParsed = ProjectMetadataParser.parse(StudioTemplatesV30.V31_API_SMOKE_TEST)
        assertNotNull(smokeParsed)
        assertTrue(StudioTemplatesV30.TOON_3D_STORY_SHOWCASE.contains("ui.comic.drawStamp"))
        assertTrue(StudioTemplatesV30.TOON_3D_STORY_SHOWCASE.contains("toon_stroke"))

        // Verify v4.0 expanded SFX catalog (248 SFX + 21 Ambience = 269 total) & 6 active Procedural BGM presets
        assertTrue("Expected >= 245 SFX entries, got ${SfxCatalog.SFX_ONLY.size}", SfxCatalog.SFX_ONLY.size >= 245)
        assertTrue("Expected >= 20 Ambience beds, got ${SfxCatalog.AMBIENCE_ONLY.size}", SfxCatalog.AMBIENCE_ONLY.size >= 20)
        assertTrue("Expected >= 265 total catalog entries, got ${SfxCatalog.ALL.size}", SfxCatalog.ALL.size >= 265)
        assertEquals(6, SfxCatalog.BGM_PRESETS.count { it.id != "none" })

        val v21Templates = listOf(
            StudioTemplatesV21.EXPLAINER_2D_PRODUCT,
            StudioTemplatesV21.CUTAWAY_2D_SWARM,
            StudioTemplatesV21.DIORAMA_3D_ARCHITECTURE,
            StudioTemplatesV21.LIQUID_GLASS_REFRACTION
        )
        v21Templates.forEach { tpl ->
            assertTrue(tpl.contains("/*<studio-meta>"))
            assertTrue(tpl.contains("</studio-meta>*/"))
            assertTrue(tpl.contains("\"schemaVersion\": 21"))
        }
        // v1.1 templates remain intact
        assertTrue(StudioTemplates.PIXAR_GARDEN_3D.contains("/*<studio-meta>"))
        assertTrue(StudioTemplates.LIQUID_GLASS_SHADER.contains("/*<studio-meta>"))

        val prompt = MasterPromptV30.buildCopyablePrompt()
        listOf(
            "rm.spring",
            "rm.interpolateColors",
            "rm.transitionSeries",
            "rm.evalCamChain",
            "rm.drawKineticRow",
            "studio3D.mat",
            "mat.toon",
            "enableSceneOutlines",
            "addCutawayBlock",
            "addSeaCreature",
            "shotPreset",
            "attachPovProp",
            "ui.comic.drawBadgeHeader",
            "toon_stroke",
            "fx.grade",
            "studio3D",
            "cam3D",
            "fx.glass",
            "rig2D",
            "world2D",
            "fx.swarm",
            "ui.captions",
            // v4.0 tokens
            "audio.react.vo",
            "audio.react.bgm",
            "enableAutoLipSync",
            "phys3D.createChain",
            "phys3D.squashStretch",
            "music.bed",
            "sc.weather.setTimeOfDay",
            "sc.kit.addDeviceMockup",
            "fx.cinema.drawPhotoParallax"
        ).forEach { token ->
            assertTrue("Master prompt v4.0 missing $token", prompt.contains(token))
        }
    }

    @Test
    fun adaptivePreviewDimensions_scalesEvenlyAndPreservesAspectRatio() {
        val cases = listOf(
            RenderSettings(longEdge = 1080, aspect = "9:16"),
            RenderSettings(longEdge = 1080, aspect = "16:9"),
            RenderSettings(longEdge = 1080, aspect = "1:1"),
            RenderSettings(longEdge = 1080, aspect = "4:5"),
            RenderSettings(longEdge = 720, aspect = "9:16")
        )
        cases.forEach { settings ->
            val (fullW, fullH) = settings.dimensions()
            val (pw, ph) = WebCanvasRuntime.computePreviewDimensions(fullW, fullH)
            assertTrue("Preview width $pw must be even", pw % 2 == 0)
            assertTrue("Preview height $ph must be even", ph % 2 == 0)
            assertTrue("Preview width $pw must be <= 540", pw <= 540)
            assertTrue("Preview width $pw must be >= 64", pw >= 64)
            assertTrue("Preview height $ph must be >= 64", ph >= 64)
            val fullRatio = fullW.toDouble() / fullH.toDouble()
            val prevRatio = pw.toDouble() / ph.toDouble()
            assertEquals("Aspect ratio drifted for ${settings.aspect}", fullRatio, prevRatio, 0.02)
        }

        val timeoutErr = WebCanvasRuntime.buildSmartError("Render timeout", null, null, "")
        assertFalse(timeoutErr.indonesianExplanation.contains("4.5"))
    }
}
