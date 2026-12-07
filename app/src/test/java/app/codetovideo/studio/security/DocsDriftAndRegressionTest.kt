package app.codetovideo.studio.security

import app.codetovideo.studio.ai.MasterPromptV50
import app.codetovideo.studio.core.HealthSeverity
import app.codetovideo.studio.core.ProjectMetadataParser
import app.codetovideo.studio.core.ScriptAutoSanitizer
import app.codetovideo.studio.core.ScriptHealthValidator
import app.codetovideo.studio.core.StudioTemplatesV60
import app.codetovideo.studio.core.StudioTemplatesV90
import app.codetovideo.studio.net.PreFlightResolver
import app.codetovideo.studio.net.VaultCacheManager
import app.codetovideo.studio.ui.theme.AppVersion
import org.junit.Assert.assertEquals
import org.junit.Assert.assertFalse
import org.junit.Assert.assertNotNull
import org.junit.Assert.assertTrue
import org.junit.Test
import java.io.File

/**
 * Phase 7 — Final Release & Verification Test Suite for CodeToVideoStudio v9.0.0:
 * 1. Centralized version lock (`AppVersion.DISPLAY == "v9.0"`, `AppVersion.FULL == "v9.0.0"`, `build.gradle.kts`, `skill.md`).
 * 2. Zero Docs-Drift between `skill.md` ("HYBRID ONLINE ASSET SYSTEM v9.0") and actual JS runtime (`studio-engine.js`, `remotion_shim.js`).
 * 3. `/*<studio-meta>*/` `onlineAssets` schema example in `skill.md` parses cleanly via `ProjectMetadataParser.parse()`.
 * 4. All 3 `Hybrid v9` Showcase Templates (`StudioTemplatesV90`) are registered under category `Hybrid v9`,
 *    pass `ScriptSecurityScanner`, `ScriptHealthValidator`, `ProjectMetadataParser`, `PreFlightResolver`,
 *    and implement deterministic Offline fallbacks.
 * 5. Zero regression across v8.0 Remotion TSX templates, 6 DKV Masterpiece templates, Visual Prompt Wizard v9.0,
 *    and the 5 Hard Invariants (I1–I5).
 */
class DocsDriftAndRegressionTest {

    private fun resolveRepoFile(relPath: String): File {
        val candidates = listOf(
            File(relPath),
            File("app/$relPath"),
            File("../$relPath")
        )
        return candidates.firstOrNull { it.exists() }
            ?: error("Could not locate '$relPath' from ${File(".").absolutePath}")
    }

    @Test
    fun centralizedVersionLock_appVersionGradleAndSkillMdAreStrictlyV1150() {
        assertEquals("v11.5", AppVersion.DISPLAY)
        assertEquals("v11.5.0", AppVersion.FULL)

        val gradleFile = resolveRepoFile("build.gradle.kts")
        val gradleText = gradleFile.readText()
        assertTrue(
            "app/build.gradle.kts must declare versionName = \"11.5.0\"",
            gradleText.contains("versionName = \"11.5.0\"")
        )
        assertTrue(
            "app/build.gradle.kts must declare versionCode >= 115",
            Regex("""versionCode\s*=\s*11[5-9]|versionCode\s*=\s*1[2-9]\d""").containsMatchIn(gradleText)
        )

        val skillFile = resolveRepoFile("src/main/assets/docs/skill.md")
        val skillText = skillFile.readText()
        assertTrue(
            "skill.md header must match AppVersion.FULL (${AppVersion.FULL})",
            skillText.contains(AppVersion.FULL)
        )
        assertTrue(
            "skill.md must match AppVersion.DISPLAY (${AppVersion.DISPLAY})",
            skillText.contains(AppVersion.DISPLAY)
        )
        assertTrue(
            "skill.md must contain section 'HYBRID ONLINE ASSET SYSTEM v11.5'",
            skillText.contains("HYBRID ONLINE ASSET SYSTEM v11.5")
        )
    }

    @Test
    fun v11ContractSync_rootAndAssetsContractAreByteIdenticalAndMatchSkillAndEngine() {
        val rootContract = resolveRepoFile("runtime-api-contract.json")
        val assetsContract = resolveRepoFile("src/main/assets/docs/runtime-api-contract.json")
        val rootBytes = rootContract.readBytes()
        val assetsBytes = assetsContract.readBytes()
        assertTrue(
            "runtime-api-contract.json at repo root and assets/docs/ must be byte-identical",
            rootBytes.contentEquals(assetsBytes)
        )
        val contractText = rootContract.readText()
        assertTrue(
            "runtime-api-contract.json must declare contractVersion 11.5.0",
            contractText.contains("\"contractVersion\": \"11.5.0\"")
        )

        val skillText = resolveRepoFile("src/main/assets/docs/skill.md").readText()
        val engineText = resolveRepoFile("src/main/assets/web/studio-engine.js").readText()

        val v11Apis = listOf(
            "sc.light" to listOf("applyPreset", "listPresets"),
            "sc.anim" to listOf("spring", "ease", "waveChain"),
            "sc.ik" to listOf("solve2Bone", "worldToLocalQuaternion"),
            "sc.rig" to listOf("createMannequin", "applyIdleBreath", "lookAtTarget"),
            "sc.scatter" to listOf("distribute"),
            "sc.mesh" to listOf("createDrapedSkirt"),
            "sc.fx" to listOf("createGlassFractureMaterial", "createLightShaft"),
            "sc.cam" to listOf("applyShot"),
            "sc.post" to listOf("configure", "getConfig"),
            "sc.hud" to listOf("getSafeZone", "title", "subtitle", "squircle", "glassCard", "maskedText")
        )
        v11Apis.forEach { (ns, methods) ->
            assertTrue("skill.md must document namespace $ns", skillText.contains(ns))
            methods.forEach { m ->
                val expectedDocToken = if (ns == "sc.rig" && (m == "applyIdleBreath" || m == "lookAtTarget")) {
                    m
                } else {
                    "$ns.$m"
                }
                assertTrue("skill.md must document $expectedDocToken", skillText.contains(expectedDocToken))
                assertTrue(
                    "studio-engine.js must implement v11/v11.5 method $m",
                    Regex("""\b$m\b""").containsMatchIn(engineText)
                )
            }
        }
        assertTrue(
            "studio-engine.js must expose STUDIO_RUNTIME_VERSION 11.5.0",
            engineText.contains("\"11.5.0\"")
        )
    }

    @Test
    fun zeroDocsDrift_everyDocumentedOnlineApiInSkillMdExistsInStudioEngineAndShim() {
        val skillText = resolveRepoFile("src/main/assets/docs/skill.md").readText()
        val engineText = resolveRepoFile("src/main/assets/web/studio-engine.js").readText()
        val shimText = resolveRepoFile("src/main/assets/libs/remotion_shim.js").readText()

        // 1. Verify all documented 2D/3D Hybrid v9 APIs exist in both skill.md and studio-engine.js
        val documentedOnline2dApis = listOf(
            "photo",
            "drawPhoto",
            "font",
            "fontSpec",
            "icon",
            "drawIcon",
            "lottie",
            "drawLottie",
            "isReady",
            "isOnlineMode",
            "getFallbacks"
        )
        documentedOnline2dApis.forEach { method ->
            assertTrue(
                "skill.md must document online.$method",
                skillText.contains("online.$method")
            )
            assertTrue(
                "studio-engine.js must implement online.$method",
                Regex("""\b$method\b""").containsMatchIn(engineText)
            )
        }

        val documentedOnline3dApis = listOf(
            "loadHDRI",
            "setHDRI",
            "loadModel",
            "addModel",
            "loadPBR"
        )
        documentedOnline3dApis.forEach { method ->
            assertTrue(
                "skill.md must document studio3D.online.$method or sc.online.$method",
                skillText.contains("online.$method")
            )
            assertTrue(
                "studio-engine.js must implement 3D online method '$method'",
                Regex("""\b$method\b""").containsMatchIn(engineText)
            )
        }

        // 2. Verify @remotion/google-fonts/* is documented and shimmed
        assertTrue(
            "skill.md must document @remotion/google-fonts/*",
            skillText.contains("@remotion/google-fonts/")
        )
        assertTrue(
            "remotion_shim.js must support @remotion/google-fonts/",
            shimText.contains("@remotion/google-fonts/")
        )
    }

    @Test
    fun skillMdOnlineAssetsExample_parsesCleanlyWithProjectMetadataParser() {
        val skillText = resolveRepoFile("src/main/assets/docs/skill.md").readText()

        // Locate the Section 11.2 /*<studio-meta> ... </studio-meta>*/ block containing "onlineAssets"
        val metaRegex = Regex("""/\*<studio-meta>[\s\S]*?</studio-meta>\*/""")
        val hybridMetaBlocks = metaRegex.findAll(skillText)
            .map { it.value }
            .filter { it.contains("\"onlineAssets\"") }
            .toList()

        assertTrue(
            "skill.md must contain at least one /*<studio-meta>*/ example with \"onlineAssets\"",
            hybridMetaBlocks.isNotEmpty()
        )

        val canonicalExample = hybridMetaBlocks.first()
        val parsed = ProjectMetadataParser.parse(canonicalExample)

        assertTrue("Parsed title from skill.md example must not be blank", parsed.title.isNotBlank())
        assertEquals("studio_small_09", parsed.onlineAssets.hdri)
        assertTrue(
            "Parsed onlineAssets.pbr must contain aerial_rocks_02",
            parsed.onlineAssets.pbr.any { it.id == "aerial_rocks_02" }
        )
        assertTrue(
            "Parsed onlineAssets.models must contain hero_statue / marble_bust_01",
            parsed.onlineAssets.models.any { it.alias == "hero_statue" && it.id == "marble_bust_01" }
        )
        assertTrue(
            "Parsed onlineAssets.photos must contain hero_bg",
            parsed.onlineAssets.photos.any { it.alias == "hero_bg" }
        )
        assertTrue(
            "Parsed onlineAssets.fonts must contain Cinzel",
            parsed.onlineAssets.fonts.any { it.family == "Cinzel" }
        )
        assertTrue(
            "Parsed onlineAssets.icons must contain lucide:sparkles",
            parsed.onlineAssets.icons.contains("lucide:sparkles")
        )
        assertTrue(
            "Parsed onlineAssets.lotties must contain pulse_badge",
            parsed.onlineAssets.lotties.any { it.alias == "pulse_badge" }
        )
    }

    @Test
    fun hybridV9Templates_allThreeAreValidSecureOfflineFallbackReadyAndRegisteredInCatalog() {
        val templates = StudioTemplatesV90.ALL_HYBRID_V9_TEMPLATES
        assertEquals("Expected exactly 3 Hybrid v9 showcase templates", 3, templates.size)

        val expectedTitles = listOf(
            "Hybrid v9 — Photoreal HDRI 3D Studio",
            "Hybrid v9 — Editorial Stock & Kinetic Remotion TSX",
            "Hybrid v9 — 3D GLB Showcase & Spec Callout"
        )
        assertEquals(expectedTitles, templates.map { it.title })

        val studioAppText = resolveRepoFile("src/main/java/app/codetovideo/studio/ui/StudioApp.kt").readText()
        assertTrue(
            "StudioApp.kt must register templates under group \"Hybrid v9\"",
            studioAppText.contains("\"Hybrid v9\"")
        )

        val tempVaultDir = File(System.getProperty("java.io.tmpdir"), "ctv_phase7_verify_${System.nanoTime()}")
        val resolver = PreFlightResolver(VaultCacheManager(tempVaultDir))

        try {
            templates.forEach { tpl ->
                // 1. Metadata & onlineAssets validation
                val meta = ProjectMetadataParser.parse(tpl.code)
                assertEquals("Template '${tpl.title}' metadata title must match catalog title", tpl.title, meta.title)
                assertFalse("Template '${tpl.title}' must declare onlineAssets", meta.onlineAssets.isEmpty())
                assertTrue("Template '${tpl.title}' must declare editable props", meta.props.size >= 4)
                assertTrue("Template '${tpl.title}' must declare audio SFX cues", meta.audio.cues.size >= 4)

                // 2. Zero-Trust ScriptSecurityScanner validation (no raw fetch/XHR/WebSocket/eval)
                val securityReport = ScriptSecurityScanner.scan(tpl.code)
                assertEquals(
                    "Template '${tpl.title}' failed ScriptSecurityScanner: ${securityReport.findings}",
                    ScriptRiskStatus.SAFE,
                    securityReport.status
                )
                assertFalse(securityReport.isBlocked)

                // 3. ScriptHealthValidator validation
                val health = ScriptHealthValidator.validate(tpl.code)
                assertFalse(
                    "Template '${tpl.title}' has syntax/health errors: ${health.issues}",
                    health.status == HealthSeverity.ERROR
                )
                assertEquals(
                    "Template '${tpl.title}' runtime mode mismatch",
                    tpl.runtimeMode,
                    ScriptAutoSanitizer.detectRuntimeMode(tpl.code)
                )

                // 4. PreFlightResolver extraction validation
                val extracted = resolver.extractMergedConfig(tpl.code)
                assertFalse(
                    "PreFlightResolver must detect onlineAssets from '${tpl.title}'",
                    extracted.isEmpty()
                )

                // 5. Catalog registration check in StudioApp.kt
                assertTrue(
                    "StudioApp.kt must register '${tpl.title}'",
                    studioAppText.contains(tpl.title)
                )
            }
        } finally {
            tempVaultDir.deleteRecursively()
        }
    }

    @Test
    fun visualPromptWizardV90_generatesOfflineAndHybridV9PromptsAndPreservesV80AndDkvTemplates() {
        // 1. Verify Visual Prompt Wizard v9.0 supports both Offline 100% and Hybrid Cloud v9 modes
        val hybridWizardPrompt = MasterPromptV50.buildWizardPrompt(
            topic = "Showcase jam tangan mekanik",
            aspect = "9:16",
            durationSeconds = 15,
            styleTitle = MasterPromptV50.WIZARD_STYLES.first().first,
            selectedFeatureIds = setOf("safe_layout", "hybrid_v9_hdri_3d", "hybrid_v9_stock_fonts_icons"),
            networkAssetMode = "hybrid_v9"
        )
        assertTrue(hybridWizardPrompt.contains("v11.5.0"))
        assertTrue(hybridWizardPrompt.contains("onlineAssets"))
        assertTrue(hybridWizardPrompt.contains("loadHDRI"))
        assertTrue(hybridWizardPrompt.contains("online.photo"))

        val dkvHybridPrompt = MasterPromptV50.buildDkvAffiliateWizardPrompt(
            artDirectionId = "mp_02_chiaroscuro_sundial",
            productName = "CHRONO ATELIER V11",
            brandName = "MAISON HORLOGERIE",
            hook15s = "Architectural Light & Shadow",
            benefit1 = "Poly Haven CC0 HDRI Reflection",
            benefit2 = "Sapphire Crystal Tourbillon",
            benefit3 = "99.4% Chronometer Precision",
            photoAssetAlias = "produk",
            ctaText = "RESERVE COLLECTION",
            platformSafeZone = "TikTok Affiliate",
            aspect = "9:16",
            durationSeconds = 15,
            networkAssetMode = "hybrid_v9"
        )
        assertTrue(dkvHybridPrompt.contains("MODE HYBRID CLOUD v11.5 AKTIF"))
        assertTrue(dkvHybridPrompt.contains("onlineAssets"))

        // 2. Verify zero regression on all 6 DKV Masterpiece templates & 3 Remotion v8 templates
        val existingTemplates = listOf(
            StudioTemplatesV60.MP_01_ARCHIVAL_HERBARIUM_2D,
            StudioTemplatesV60.MP_02_CHIAROSCURO_SUNDIAL_3D,
            StudioTemplatesV60.MP_03_KINETIC_CALDER_PRISM_3D,
            StudioTemplatesV60.MP_04_RISOGRAPH_OP_ART_2D,
            StudioTemplatesV60.MP_05_KINTSUGI_LIQUID_SILK_3D,
            StudioTemplatesV60.MP_06_TYPOGRAPHIC_LOOM_REMOTION_TSX,
            StudioTemplatesV60.REMOTION_V8_01_KINETIC_PRODUCT_LAUNCH_TSX,
            StudioTemplatesV60.REMOTION_V8_02_EDITORIAL_DATA_STORY_TSX,
            StudioTemplatesV60.REMOTION_V8_03_HYBRID_THREE_3D_STAGE_TSX
        )
        existingTemplates.forEach { code ->
            val meta = ProjectMetadataParser.parse(code)
            assertNotNull(meta)
            assertTrue(meta.title.isNotBlank())
            val health = ScriptHealthValidator.validate(code)
            assertFalse("Existing template '${meta.title}' regressed: ${health.issues}", health.status == HealthSeverity.ERROR)
        }
    }
}
