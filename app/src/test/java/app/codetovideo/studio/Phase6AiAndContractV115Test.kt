package app.codetovideo.studio

import app.codetovideo.studio.ai.AiVideoDirector
import app.codetovideo.studio.ai.CapabilityManifestLoader
import app.codetovideo.studio.ai.MasterPromptV50
import app.codetovideo.studio.ai.PromptComposer
import app.codetovideo.studio.ai.PromptSection
import app.codetovideo.studio.ai.PromptTier
import app.codetovideo.studio.ai.PromptTrack
import app.codetovideo.studio.ai.StructuredDiagnostic
import app.codetovideo.studio.ai.TargetedRepairSliceExtractor
import org.junit.Assert.assertEquals
import org.junit.Assert.assertFalse
import org.junit.Assert.assertNotNull
import org.junit.Assert.assertNull
import org.junit.Assert.assertTrue
import org.junit.Test
import java.io.File

/**
 * Phase 6 JVM Verification Suite (v11.5.0):
 * - Schema-driven CapabilityManifest loaded from runtime-api-contract.json
 * - 8-tier token-budgeted PromptComposer (atomic trimming + warning, zero mid-JSON truncation)
 * - TargetedRepairSliceExtractor (isolated failing window + metadata + sc.* namespaces)
 * - AiVideoDirector structured diagnostics & BYOK-only integrity
 * - MasterPromptV50 modular tracks & schemaVersion 115 lock
 */
class Phase6AiAndContractV115Test {

    private fun resolveRepoRoot(): File {
        val cwd = File(System.getProperty("user.dir") ?: ".")
        return if (File(cwd, "runtime-api-contract.json").isFile) cwd else cwd.parentFile ?: cwd
    }

    @Test
    fun capabilityManifest_parsesContractJsonAndDetectsHallucinatedAndForbiddenCalls() {
        val contractFile = File(resolveRepoRoot(), "runtime-api-contract.json")
        assertTrue("runtime-api-contract.json must exist at repo root", contractFile.isFile)

        val manifest = CapabilityManifestLoader.fromJson(contractFile.readText(Charsets.UTF_8))
        assertEquals("11.5.0", manifest.contractVersion)
        assertEquals("149", manifest.threeRevision)
        assertEquals(
            setOf("ik", "rig", "scatter", "mesh", "fx", "cam", "post", "hud", "ground", "mat", "light", "foliage", "cloth"),
            manifest.v11Namespaces.keys
        )
        assertEquals(setOf("ktype", "layout", "vec2d", "fx"), manifest.editorial2dNamespaces.keys)
        assertTrue(manifest.legacyApis.containsKey("fx.timeline"))
        assertTrue(manifest.legacyApis.containsKey("ui.safeRect"))

        val validCode = """
            /*<studio-meta>{"schemaVersion":115,"title":"Valid","defaultDurationSeconds":6}</studio-meta>*/
            const sc = studio3D.createScene({ mode: "pbr" });
            sc.post.configure({ toneMapping: "aces", exposure: 1.0, dither: true });
            sc.cam.applyShot(sc.camera, { type: "orbit", duration: 6 }, t);
            sc.hud.title(ctx, "OK", { anchor: "top_left" });
        """.trimIndent()
        assertTrue("Valid contract calls should report 0 issues", manifest.validateScriptCapabilities(validCode).isEmpty())

        val badCode = """
            import { z } from 'zod';
            import helper from './local';
            const x = sc.ik.solveMagicChain();
            sc.addMesh(foo);
        """.trimIndent()
        val issues = manifest.validateScriptCapabilities(badCode)
        assertTrue(issues.any { it.code == "E_REMOTION_FORBIDDEN_IMPORT" && it.symbol == "zod" })
        assertTrue(issues.any { it.code == "E_REMOTION_FORBIDDEN_IMPORT" && it.symbol == "./local" })
        assertTrue(issues.any { it.code == "W_UNKNOWN_SC_METHOD" && it.symbol == "sc.ik.solveMagicChain" })
        assertTrue(issues.any { it.code == "E_CAPABILITY_GHOST_API" && it.symbol == "sc.addMesh" })
    }

    @Test
    fun promptComposer_trimsLowerPriorityExamplesFirstWithWarningAndNeverTruncatesContractOrJson() {
        val contractJsonBlock = """{"schemaVersion":115,"contractVersion":"11.5.0","required":true}"""
        val hugeExample = "const demo = " + "'x'.repeat(200);\n".repeat(120)
        val sections = listOf(
            PromptSection(PromptTier.CORE_INVARIANTS, "core", "Core", "Determinism required: $contractJsonBlock"),
            PromptSection(PromptTier.CAPABILITY_MANIFEST, "manifest", "Manifest", "sc.ik.solve2Bone(rootPos, targetPos, len1, len2)"),
            PromptSection(PromptTier.ENGINE_RULES, "rules", "Rules", "Use ui.safeRect(W, H) and schemaVersion 115."),
            PromptSection(PromptTier.USER_BRIEF, "brief", "Brief", "Create a 10-second editorial showcase."),
            PromptSection(PromptTier.STYLE_DKV_GUIDELINES, "style", "Style", "Use 60-30-10 color balance."),
            PromptSection(PromptTier.REFERENCE_EXAMPLES, "example_big", "Reference Example", hugeExample)
        )

        val composer = PromptComposer(maxTokens = 260)
        val result = composer.compose(sections)

        // Tier 8 example must be dropped cleanly, emitting a warning
        assertTrue("Tier 8 example should be trimmed under budget pressure", "example_big" in result.budgetReport.trimmedSectionIds)
        assertNotNull("Budget warning must be emitted when sections are trimmed", result.budgetReport.warning)

        // Tiers 1..4 must be preserved completely intact (zero mid-JSON or mid-signature slicing)
        assertTrue(result.systemPrompt.contains(contractJsonBlock))
        assertTrue(result.systemPrompt.contains("sc.ik.solve2Bone(rootPos, targetPos, len1, len2)"))
        assertTrue(result.userPrompt.contains("Create a 10-second editorial showcase."))
    }

    @Test
    fun targetedRepairSliceExtractor_isolatesFailingWindowInsteadOfFullLargeFile() {
        val script = buildString {
            appendLine("/*<studio-meta>")
            appendLine("""{"schemaVersion":115,"title":"Long Scene","defaultDurationSeconds":12}""")
            appendLine("</studio-meta>*/")
            for (i in 4..140) {
                if (i == 95) {
                    appendLine("const bad = sc.ik.nonExistentMethod(); // failing line")
                } else {
                    appendLine("const step$i = lerp(0, 1, clamp(p, 0, 1));")
                }
            }
        }

        val diag = StructuredDiagnostic(
            code = "W_UNKNOWN_SC_METHOD",
            message = "Method sc.ik.nonExistentMethod not found on line 95",
            line = 95,
            failingExcerpt = "sc.ik.nonExistentMethod()"
        )
        val slice = TargetedRepairSliceExtractor.extract(script, diag, contextRadius = 15)

        assertFalse("Large script repair should extract targeted slice, not full file", slice.isFullFile)
        assertEquals(80, slice.startLine)
        assertEquals(110, slice.endLine)
        assertNotNull("Metadata header should be preserved when outside failing window", slice.metadataHeader)
        assertTrue(slice.numberedCodeSlice.contains("  95 | const bad = sc.ik.nonExistentMethod()"))
        assertFalse(slice.numberedCodeSlice.contains("const step10 ="))
        assertTrue("ik" in slice.referencedNamespaces)
    }

    @Test
    fun aiVideoDirector_diagnoseCodeAndTargetedRepairPromptUseCapabilityManifest() {
        val manifest = CapabilityManifestLoader.defaultFallback()

        val valid = """
            /*<studio-meta>
            {
              "schemaVersion": 115,
              "title": "Clean Studio Scene",
              "defaultDurationSeconds": 8,
              "seed": 115
            }
            </studio-meta>*/
            const safe = ui.safeRect(W, H);
            ctx.fillStyle = "#0B0D12";
            ctx.fillRect(0, 0, W, H);
            ui.drawDisplayText(ctx, "READY", safe.x, safe.y + 40 * S, safe.w, { size: 64 * S, color: "#FFFFFF" });
        """.trimIndent()
        assertNull("Valid script should pass diagnoseCode", AiVideoDirector.diagnoseCode(valid, manifest))

        val brokenCap = valid + "\nsc.fx.inventedVolumetricFog();"
        val diag = AiVideoDirector.diagnoseCode(brokenCap, manifest)
        assertNotNull("Hallucinated sc.fx method must be diagnosed", diag)
        assertEquals("W_UNKNOWN_SC_METHOD", diag?.code)

        val repairPrompt = AiVideoDirector.composeTargetedRepairPrompt(
            manifest = manifest,
            track = PromptTrack.STUDIO_3D,
            sourceCode = brokenCap,
            diagnostic = diag!!
        )
        assertTrue(repairPrompt.userPrompt.contains("W_UNKNOWN_SC_METHOD"))
        assertTrue(repairPrompt.userPrompt.contains("sc.fx.createGlassFractureMaterial"))
        assertTrue(repairPrompt.systemPrompt.contains("schemaVersion=115"))
    }

    @Test
    fun masterPromptV50_hasNoStaleSchemaVersion100AndBuildsAllModularTracks() {
        val source = File(resolveRepoRoot(), "app/src/main/java/app/codetovideo/studio/ai/MasterPromptV50.kt")
            .readText(Charsets.UTF_8)
        assertFalse(
            "MasterPromptV50.kt must not contain stale schemaVersion: 100",
            Regex(""""?schemaVersion"?\s*:\s*100\b""").containsMatchIn(source)
        )

        PromptTrack.entries.forEach { track ->
            val rules = MasterPromptV50.buildEngineRulesSection(track)
            val example = MasterPromptV50.buildReferenceExamplesSection(track)
            assertTrue(rules.content.isNotBlank())
            assertTrue(example.content.isNotBlank())
        }

        // Verify AiVideoDirector no longer uses blind .take(22_000)
        val directorSrc = File(resolveRepoRoot(), "app/src/main/java/app/codetovideo/studio/ai/AiVideoDirector.kt")
            .readText(Charsets.UTF_8)
        assertFalse("AiVideoDirector must not use blind .take(22_000) truncation", directorSrc.contains(".take(22_000)"))
        assertFalse("AiVideoDirector must stay BYOK-only without INSTANT_PROXY", directorSrc.contains("INSTANT_PROXY"))
    }
}
