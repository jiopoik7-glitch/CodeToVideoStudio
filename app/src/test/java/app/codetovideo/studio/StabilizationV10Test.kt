package app.codetovideo.studio

import app.codetovideo.studio.ai.MasterPromptV50
import app.codetovideo.studio.core.ProjectMetadataParser
import app.codetovideo.studio.render.AiDebugBundleBuilder
import app.codetovideo.studio.render.RuntimeErrorInfo
import app.codetovideo.studio.render.RuntimeExecutionCoordinator
import app.codetovideo.studio.render.RuntimeExecutionPhase
import app.codetovideo.studio.ui.theme.AppVersion
import org.junit.Assert.assertEquals
import org.junit.Assert.assertFalse
import org.junit.Assert.assertNotNull
import org.junit.Assert.assertNull
import org.junit.Assert.assertTrue
import org.junit.Test

/**
 * CodeToVideo Studio v10.0 Stabilization Regression Suite:
 * 1. Metadata schemaVersion 1..100 compatibility & trailing-comma JSON recovery.
 * 2. Authoritative RuntimeExecutionCoordinator generation fencing against stale async callbacks.
 * 3. AiDebugBundleBuilder 11-field output & secret redaction.
 * 4. MasterPromptV50 v10.0 sync, non-truncated mode labels, and zero ghost APIs.
 */
class StabilizationV10Test {

    @Test
    fun metadataParser_acceptsSchemaVersion100LegacyVersionsAndTrailingCommas() {
        val v100WithTrailingCommas = """
            /*<studio-meta>
            {
              "schemaVersion": 100,
              "title": "Chrono V10 Showcase",
              "defaultDurationSeconds": 10,
              "props": {
                "headline": "PRECISION",
              },
              "audio": {
                "bgmPreset": "editorial_minimal_pad",
                "cues": [
                  { "at": 0.2, "sfx": "silk_swoosh", "gain": 0.7, },
                ],
              },
            }
            </studio-meta>*/
            ctx.fillStyle = "#0B0D14";
            ctx.fillRect(0, 0, W, H);
        """.trimIndent()

        val parsed = ProjectMetadataParser.parse(v100WithTrailingCommas)
        assertEquals("Chrono V10 Showcase", parsed.title)
        assertEquals(10, parsed.defaultDurationSeconds)
        assertEquals(1, parsed.props.size)
        assertEquals("headline", parsed.props.first().key)
        assertEquals(1, parsed.audio.cues.size)

        // Legacy schemaVersion 21 & 70 & 90 remain fully compatible
        for (legacyVer in listOf(1, 21, 50, 70, 90)) {
            val legacyScript = """
                /*<studio-meta>
                { "schemaVersion": $legacyVer, "title": "Legacy v$legacyVer", "defaultDurationSeconds": 6 }
                </studio-meta>*/
                ctx.fillRect(0, 0, W, H);
            """.trimIndent()
            val legacyParsed = ProjectMetadataParser.parse(legacyScript)
            assertEquals("Legacy v$legacyVer", legacyParsed.title)
        }
    }

    @Test
    fun runtimeExecutionCoordinator_rejectsStaleGenerationsAndEnforcesAuthoritativeHealth() {
        val coord = RuntimeExecutionCoordinator()
        assertEquals(RuntimeExecutionPhase.INITIALIZING, coord.state.phase)

        val gen1 = coord.beginRun(sourceHash = 111, frame = 0)
        assertEquals(RuntimeExecutionPhase.RUNNING, coord.state.phase)

        val gen2 = coord.beginRun(sourceHash = 222, frame = 15)
        assertTrue(gen2 > gen1)

        // Gen 2 fails with an error
        val err2 = RuntimeErrorInfo(
            rawMessage = "TypeError: sc.missingFn is not a function",
            indonesianExplanation = "Anda memanggil fungsi yang tidak tersedia.",
            lineNumber = 42,
            columnNumber = 8,
            codeSnippet = "42 | sc.missingFn()",
            frame = 15,
            runtimeMode = "studio-v6",
            generation = gen2
        )
        assertTrue(coord.markError(gen2, err2))
        assertEquals(RuntimeExecutionPhase.ERROR, coord.state.phase)
        assertNotNull(coord.state.activeError)

        // A stale success from gen1 MUST NOT clear gen2's ERROR state!
        assertFalse(coord.markHealthy(gen1, frame = 0, runtimeMode = "studio-v6", blankWarning = null))
        assertEquals(RuntimeExecutionPhase.ERROR, coord.state.phase)
        assertEquals(42, coord.state.activeError?.lineNumber)

        // A new run gen3 succeeds -> clears error cleanly
        val gen3 = coord.beginRun(sourceHash = 333, frame = 0)
        assertTrue(coord.markHealthy(gen3, frame = 0, runtimeMode = "studio-v6", blankWarning = null))
        assertEquals(RuntimeExecutionPhase.HEALTHY, coord.state.phase)
        assertNull(coord.state.activeError)

        // A stale error from gen1 or gen2 MUST NOT overwrite gen3's HEALTHY state!
        assertFalse(coord.markError(gen1, err2))
        assertFalse(coord.markError(gen2, err2))
        assertEquals(RuntimeExecutionPhase.HEALTHY, coord.state.phase)
        assertNull(coord.state.activeError)
    }

    @Test
    fun aiDebugBundleBuilder_includesAll11FieldsAndRedactsSecrets() {
        val err = RuntimeErrorInfo(
            rawMessage = "TypeError with leaked key AIzaSyD12345678901234567890123456789012",
            indonesianExplanation = "Pemanggilan properti bukan fungsi",
            lineNumber = 2,
            columnNumber = 14,
            codeSnippet = "   1 | const a = 1;\n>> 2 | sc.badCall();\n   3 | const b = 2;",
            frame = 0,
            runtimeMode = "studio-v6",
            stackTrace = "TypeError: sk-or-v1-abcdefghijklmnopqrstuvwxyz1234567890 at eval:2:14",
            templateName = "Hybrid v9 — Photoreal HDRI 3D Studio",
            networkMode = "OFFLINE",
            generation = 4L
        )
        val bundle = AiDebugBundleBuilder.build(
            error = err,
            sourceCode = "const a = 1;\nsc.badCall();\nconst b = 2;",
            projectName = "Hybrid v9 — Photoreal HDRI 3D Studio",
            networkModeLabel = "OFFLINE",
            runtimeVersion = AppVersion.FULL
        )

        // Verify all 11 structured fields exist
        val requiredFields = listOf(
            "1. PESAN ERROR:",
            "2. LOKASI BARIS & KOLOM KODE USER:",
            "3. KUTIPAN KODE SEKITAR (~15 BARIS):",
            "4. MODE JARINGAN:",
            "5. NAMA TEMPLATE / PROYEK:",
            "6. VERSI RUNTIME & MODE ENGINE:",
            "7. NOMOR FRAME:",
            "8. SIGNATURE API v10.0 TERVERIFIKASI YANG RELEVAN:",
            "9. PERILAKU DIHARAPKAN VS AKTUAL:",
            "10. STACK TRACE:",
            "11. LANGKAH REPRODUKSI:"
        )
        requiredFields.forEach { field ->
            assertTrue("Debug bundle missing required field '$field'", bundle.contains(field))
        }
        assertTrue(bundle.contains(AppVersion.FULL))
        assertTrue(bundle.contains("Baris: 2 | Kolom: 14"))

        // Verify secret redaction
        assertFalse("Gemini key must be redacted", bundle.contains("AIzaSyD1234567890"))
        assertFalse("OpenRouter key must be redacted", bundle.contains("sk-or-v1-abcdefghij"))
    }

    @Test
    fun masterPromptV50_isSyncedToV100WithNonTruncatedModesAndZeroGhostApis() {
        assertEquals("v10.0", AppVersion.DISPLAY)
        assertEquals("v10.0.0", AppVersion.FULL)

        // Compact labels that never truncate in mobile segmented toggles
        MasterPromptV50.HYBRID_ASSET_MODES.forEach { (_, label) ->
            assertTrue("Mode label '$label' should be concise (<= 20 chars)", label.length <= 20)
        }

        val prompt = MasterPromptV50.buildCopyablePrompt()
        assertTrue(prompt.contains("v10.0.0"))
        assertTrue(prompt.contains("\"schemaVersion\": 100"))
        assertTrue(prompt.contains("sc.addStagePedestal"))
        assertTrue(prompt.contains("sc.cameraRig.orbitHero"))
        assertTrue(prompt.contains("ui.glassCard"))
        assertTrue(prompt.contains("sc.dispose()"))

        val tsxPrompt = MasterPromptV50.buildRemotionTsxSkillPrompt()
        assertTrue(tsxPrompt.contains("v10.0.0"))
        assertTrue(tsxPrompt.contains("\"schemaVersion\": 100"))

        val ghostApis = listOf(
            "sc.addMesh",
            "rm.beatPump",
            "studio3D.buildToonMaterial",
            "studio3D.setCameraRig"
        )
        ghostApis.forEach { ghost ->
            assertFalse("MasterPrompt must not contain ghost API $ghost", prompt.contains(ghost))
            assertFalse("TSX Prompt must not contain ghost API $ghost", tsxPrompt.contains(ghost))
        }
    }
}
