package app.codetovideo.studio

import app.codetovideo.studio.ai.MasterPromptV50
import app.codetovideo.studio.core.HealthSeverity
import app.codetovideo.studio.core.ProjectMetadataParser
import app.codetovideo.studio.core.ScriptAutoSanitizer
import app.codetovideo.studio.core.ScriptHealthValidator
import app.codetovideo.studio.core.StudioProject
import app.codetovideo.studio.core.StudioTemplatesV60
import app.codetovideo.studio.storage.SmartProductMediaTools
import org.junit.Assert.assertEquals
import org.junit.Assert.assertFalse
import org.junit.Assert.assertNotNull
import org.junit.Assert.assertTrue
import org.junit.Test
import java.io.File

/**
 * Comprehensive verification suite for CodeToVideoStudio v6.0.0 ("Omni-Engine + Original DKV Masterpiece Studio"):
 * 1. Scope Collision Immunity (`const clamp = ...`, `function lerp(...)`, `const spring = ...`)
 * 2. Offline Zero-CDN Guard across `app/src/main/assets/web/` and `app/src/main/assets/libs/`
 * 3. OmniRouter Auto-Detection for all 6 runtime modes (`remotion-native`, `html-sandbox`, `web-creative`, `p5-native`, `glsl-shader`, `studio-v6`)
 * 4. Offline Remotion TSX Transpiler & Shim + Auto-Sanitizer markdown fence stripping & `<Composition>` extraction
 * 5. Border-Seeded Flood-Fill Cutout (Anti-Bolong: interior white label inside product box stays 100% opaque while outer border background becomes transparent) & 60-30-10 Color Harmonizer (WCAG >= 4.5:1)
 * 6. 6 Original DKV Masterpiece Templates (`MP 01` - `MP 06`) & `SKILL.md` v6.0 Docs-Drift Guard
 */
class OmniEngineV60Test {

    private fun resolveRepoDir(relPath: String): File {
        val candidates = listOf(
            File(relPath),
            File("app/$relPath"),
            File("../$relPath")
        )
        return candidates.firstOrNull { it.exists() }
            ?: error("Could not locate '$relPath' from ${File(".").absolutePath}")
    }

    @Test
    fun scopeCollisionImmunity_userRedeclaringClampLerpSpringDoesNotCollide() {
        val engineFile = resolveRepoDir("src/main/assets/web/studio-engine.js")
        val engineCode = engineFile.readText()

        // Verify outer/inner lexical scope isolation wrapper exists in built studio-engine.js
        assertTrue(
            "studio-engine.js must isolate user script in nested lexical scope 'return (() => {'",
            engineCode.contains("return (() => {")
        )

        val userCollisionScript = """
            /*<studio-meta>
            { "schemaVersion": 60, "title": "Collision Test", "defaultDurationSeconds": 5 }
            </studio-meta>*/
            const clamp = (v, a, b) => Math.min(b, Math.max(a, v));
            function lerp(a, b, t) { return a + (b - a) * t; }
            const spring = 0.85;
            const mix = (x, y, k) => x * (1 - k) + y * k;
            const smoothstep = (a, b, x) => clamp((x - a) / (b - a), 0, 1);
            ctx.fillStyle = "#12100E";
            ctx.fillRect(0, 0, W, H);
        """.trimIndent()

        val report = ScriptHealthValidator.validate(userCollisionScript)
        assertEquals(
            "User script declaring const clamp / function lerp / const spring must validate as OK without collision errors: ${report.issues}",
            HealthSeverity.OK,
            report.status
        )
    }

    @Test
    fun offlineZeroCdnGuard_allVendoredLibsExistAndZeroExternalScriptLoads() {
        val libsDir = resolveRepoDir("src/main/assets/libs")
        val webDir = resolveRepoDir("src/main/assets/web")

        val requiredLibs = listOf(
            "three.min.js",
            "react.production.min.js",
            "react-dom.production.min.js",
            "sucrase.min.js",
            "gsap.min.js",
            "p5.min.js",
            "tailwind-offline.js",
            "time_virtualizer.js",
            "remotion_shim.js"
        )
        requiredLibs.forEach { libName ->
            val f = File(libsDir, libName)
            assertTrue("Missing offline vendored library: ${f.path}", f.exists() && f.length() > 1024)
        }

        val externalCdnRegex = Regex("""(src|href)\s*=\s*["']https?://|import\s*\(\s*["']https?://|fetch\s*\(\s*["']https?://""", RegexOption.IGNORE_CASE)
        val filesToScan = (libsDir.listFiles()?.toList().orEmpty() + webDir.listFiles()?.toList().orEmpty())
            .filter { it.isFile && (it.name.endsWith(".js") || it.name.endsWith(".html") || it.name.endsWith(".css")) }

        filesToScan.forEach { file ->
            val content = file.readText()
            assertFalse(
                "Zero-CDN violation: found external HTTP/HTTPS script/asset load in ${file.name}",
                externalCdnRegex.containsMatchIn(content)
            )
            assertFalse(
                "Forbidden html2canvas dependency found in ${file.name}",
                content.contains("html2canvas", ignoreCase = true)
            )
        }
    }

    @Test
    fun omniRouterAutoDetection_accuratelyClassifiesAll6RuntimeModes() {
        assertTrue(StudioProject.RUNTIME_MODES.containsAll(listOf(
            "auto", "remotion-native", "html-sandbox", "web-creative", "p5-native", "glsl-shader", "studio-v6"
        )))

        // 1. Remotion React / TSX
        val remotionCode = """
            import React from 'react';
            import { AbsoluteFill, useCurrentFrame, useVideoConfig } from 'remotion';
            export const MyVideo: React.FC = () => {
              const frame = useCurrentFrame();
              return <AbsoluteFill className="bg-[#12100E] text-white">{frame}</AbsoluteFill>;
            };
            export default MyVideo;
        """.trimIndent()
        assertEquals("remotion-native", ScriptAutoSanitizer.detectRuntimeMode(remotionCode))
        assertEquals(HealthSeverity.OK, ScriptHealthValidator.validate(remotionCode).status)

        // 2. HTML / CSS / SVG Sandbox
        val htmlCode = """
            <!DOCTYPE html>
            <html>
            <head><style>.card { background: #181512; color: #F4EFE6; }</style></head>
            <body><div class="card">Hello HTML Sandbox</div></body>
            </html>
        """.trimIndent()
        assertEquals("html-sandbox", ScriptAutoSanitizer.detectRuntimeMode(htmlCode))
        assertEquals(HealthSeverity.OK, ScriptHealthValidator.validate(htmlCode).status)

        // 3. GLSL Shadertoy
        val glslCode = """
            void mainImage(out vec4 fragColor, in vec2 fragCoord) {
                vec2 uv = fragCoord / iResolution.xy;
                fragColor = vec4(uv, 0.5 + 0.5 * sin(iTime), 1.0);
            }
        """.trimIndent()
        assertEquals("glsl-shader", ScriptAutoSanitizer.detectRuntimeMode(glslCode))
        assertEquals(HealthSeverity.OK, ScriptHealthValidator.validate(glslCode).status)

        // 4. p5.js Sketch
        val p5Code = """
            function setup() {
              createCanvas(1080, 1920);
            }
            function draw() {
              background(20);
              circle(width * 0.5, height * 0.5, 180);
            }
        """.trimIndent()
        assertEquals("p5-native", ScriptAutoSanitizer.detectRuntimeMode(p5Code))
        assertEquals(HealthSeverity.OK, ScriptHealthValidator.validate(p5Code).status)

        // 5. Web Creative (Vanilla Three.js / GSAP)
        val webCreativeCode = """
            const scene = new THREE.Scene();
            const camera = new THREE.PerspectiveCamera(45, W / H, 0.1, 100);
            gsap.to(camera.position, { z: 5, duration: 2 });
        """.trimIndent()
        assertEquals("web-creative", ScriptAutoSanitizer.detectRuntimeMode(webCreativeCode))
        assertEquals(HealthSeverity.OK, ScriptHealthValidator.validate(webCreativeCode).status)

        // 6. Studio Native v6.0
        val studioV6Code = StudioTemplatesV60.MP_01_ARCHIVAL_HERBARIUM_2D
        assertEquals("studio-v6", ScriptAutoSanitizer.detectRuntimeMode(studioV6Code))
        assertEquals(HealthSeverity.OK, ScriptHealthValidator.validate(studioV6Code).status)
    }

    @Test
    fun autoSanitizerAndRemotionCompositionExtractor_stripsMarkdownFencesAndReadsComposition() {
        val noisyAiOutput = """
            Tentu! Berikut kode Remotion TSX untuk produk Anda:
            ```tsx
            import React from 'react';
            import { AbsoluteFill, Composition, useCurrentFrame } from 'remotion';
            import { Sparkles, NonExistentFutureIcon2099 } from 'lucide-react';

            export const HeroComp: React.FC = () => {
              const f = useCurrentFrame();
              return (
                <AbsoluteFill>
                  <Sparkles />
                  <NonExistentFutureIcon2099 />
                  <span>Frame {f}</span>
                </AbsoluteFill>
              );
            };

            export const Root: React.FC = () => (
              <Composition
                id="PromoLuxury"
                component={HeroComp}
                durationInFrames={360}
                fps={60}
                width={1080}
                height={1920}
              />
            );
            ```
            Semoga membantu!
        """.trimIndent()

        val fixRes = ScriptAutoSanitizer.instantOfflineAutoFix(noisyAiOutput)
        assertTrue("Expected instantOfflineAutoFix to clean markdown fences", fixRes.changed)
        assertFalse("Cleaned code must not contain ``` fence", fixRes.code.contains("```"))
        assertFalse("Cleaned code must not contain conversational prefix", fixRes.code.contains("Tentu! Berikut"))

        val compMeta = ScriptAutoSanitizer.extractRemotionCompositionMeta(fixRes.code)
        assertNotNull("Expected Remotion <Composition> metadata to be extracted", compMeta)
        assertEquals("PromoLuxury", compMeta?.id)
        assertEquals(360, compMeta?.durationInFrames)
        assertEquals(60, compMeta?.fps)
        assertEquals(1080, compMeta?.width)
        assertEquals(1920, compMeta?.height)
    }

    @Test
    fun borderSeededFloodFillCutout_preservesInteriorWhiteLabelAndRemovesOuterBackground() {
        val w = 32
        val h = 32
        val white = (0xFF shl 24) or (0xFA shl 16) or (0xFA shl 8) or 0xFA
        val darkBottle = (0xFF shl 24) or (0x22 shl 16) or (0x1B shl 8) or 0x16
        val pixels = IntArray(w * h) { white }

        // Draw a dark product bottle box from x in 8..23, y in 6..25
        for (y in 6..25) {
            for (x in 8..23) {
                pixels[y * w + x] = darkBottle
            }
        }
        // Draw an INTERIOR WHITE LABEL inside the bottle (x in 12..19, y in 11..19)
        // Because it is surrounded by darkBottle pixels and NOT connected to the outer border,
        // Border-Seeded Flood-Fill MUST preserve it 100% opaque (Anti-Bolong)!
        for (y in 11..19) {
            for (x in 12..19) {
                pixels[y * w + x] = white
            }
        }

        val cutout = SmartProductMediaTools.removeBackgroundPixelsBorderFloodFill(
            srcPixels = pixels,
            width = w,
            height = h,
            tolerance = 0.22f,
            featherPx = 0,
            spillCleanup = 0.3f
        )

        // 1. Outer border background pixel (0, 0) and (3, 3) must be transparent (alpha == 0)
        val outerAlpha = (cutout[3 * w + 3] ushr 24) and 0xFF
        assertEquals("Outer background connected to border must become transparent (alpha 0)", 0, outerAlpha)

        // 2. Dark product body pixel (10, 10) must remain 100% opaque (alpha == 255)
        val bodyAlpha = (cutout[10 * w + 10] ushr 24) and 0xFF
        assertEquals("Product body pixel must remain opaque (alpha 255)", 255, bodyAlpha)

        // 3. Interior white label pixel (15, 15) inside the product MUST remain 100% opaque (alpha == 255, NOT hollowed out!)
        val interiorWhiteLabelAlpha = (cutout[15 * w + 15] ushr 24) and 0xFF
        assertEquals(
            "Anti-Bolong invariant violated: interior white label inside product must remain 100% opaque (alpha 255)",
            255,
            interiorWhiteLabelAlpha
        )

        // 4. Test Auto 60-30-10 Fine-Art Color Harmonizer on the cutout
        val palette = SmartProductMediaTools.extractHarmonizedPaletteFromPixels(cutout, w, h)
        assertTrue("Expected valid hex canvas60", palette.canvas60.matches(Regex("^#[0-9A-F]{6}$")))
        assertTrue("Expected valid hex surface30", palette.surface30.matches(Regex("^#[0-9A-F]{6}$")))
        assertTrue("Expected valid hex accent10", palette.accent10.matches(Regex("^#[0-9A-F]{6}$")))
        assertTrue("Expected valid hex inkText", palette.inkText.matches(Regex("^#[0-9A-F]{6}$")))
        assertTrue(
            "60-30-10 Harmonizer must guarantee WCAG contrast >= 4.5:1, got ${palette.contrastRatio}",
            palette.contrastRatio >= 4.5
        )
    }

    @Test
    fun dkvMasterpieceTemplatesAndSkillMdV60_areValidAndZeroDocsDrift() {
        val templates = listOf(
            "MP_01" to StudioTemplatesV60.MP_01_ARCHIVAL_HERBARIUM_2D,
            "MP_02" to StudioTemplatesV60.MP_02_CHIAROSCURO_SUNDIAL_3D,
            "MP_03" to StudioTemplatesV60.MP_03_KINETIC_CALDER_PRISM_3D,
            "MP_04" to StudioTemplatesV60.MP_04_RISOGRAPH_OP_ART_2D,
            "MP_05" to StudioTemplatesV60.MP_05_KINTSUGI_LIQUID_SILK_3D,
            "MP_06" to StudioTemplatesV60.MP_06_TYPOGRAPHIC_LOOM_REMOTION_TSX
        )

        templates.forEach { (id, code) ->
            val meta = ProjectMetadataParser.parse(code)
            assertTrue("Template $id must have non-blank title", meta.title.isNotBlank())
            assertEquals("Template $id must have defaultDurationSeconds = 15", 15, meta.defaultDurationSeconds)
            val health = ScriptHealthValidator.validate(code)
            assertFalse(
                "Template $id failed health validation: ${health.issues}",
                health.status == HealthSeverity.ERROR
            )
            // Verify 4-Act Continuous Choreography markers exist in every MP 01 - MP 06 template
            val hasFourActs = (code.contains("act2", ignoreCase = true) || code.contains("Act 2", ignoreCase = true)) &&
                (code.contains("act3", ignoreCase = true) || code.contains("Act 3", ignoreCase = true)) &&
                (code.contains("act4", ignoreCase = true) || code.contains("Act 4", ignoreCase = true))
            assertTrue(
                "Template $id must implement 4-Act Continuous Choreography across 0..15s",
                hasFourActs
            )
        }
        assertEquals(
            "MP 06 must be detected as Real Remotion TSX (remotion-native)",
            "remotion-native",
            ScriptAutoSanitizer.detectRuntimeMode(StudioTemplatesV60.MP_06_TYPOGRAPHIC_LOOM_REMOTION_TSX)
        )

        // Verify SKILL.md v7.0 documents all required v7.0 & v6.0 capabilities
        val skillFile = resolveRepoDir("src/main/assets/docs/skill.md")
        val skillText = skillFile.readText()
        val requiredDocTokens = listOf(
            "v7.0.0",
            "v6.0.0",
            "remotion-native",
            "html-sandbox",
            "web-creative",
            "p5-native",
            "glsl-shader",
            "studio-v6",
            "dkv.art.goldenGrid",
            "dkv.art.drawTactileSubstrate",
            "dkv.art.drawEngravedHatch",
            "dkv.art.drawInkBleedMask",
            "dkv.art.drawChromaticMisregister",
            "dkv.art.drawMoireField",
            "dkv.art.drawProceduralHeroProduct",
            "dkv.type.drawMaskedHeadline",
            "dkv.type.drawMuseumPlacard",
            "dkv.type.drawVerticalKanjiAxis",
            "dkv.motion.shojiAperture",
            "dkv.motion.loomWeave",
            "sc.art.addSundialRig",
            "sc.art.createCalderMobile",
            "sc.art.createKintsugiStage",
            "sc.product.addPackaging",
            "sc.product.addHeroCutout",
            "sc.cam3D.commercialMove",
            "ui.affiliate.drawSpecCallout",
            "ui.affiliate.drawProofCard",
            "ui.affiliate.drawBeforeAfterWipe",
            "ui.affiliate.drawMacroLens",
            "ui.affiliate.drawSafeCta",
            "60-30-10"
        )
        requiredDocTokens.forEach { token ->
            assertTrue("SKILL.md v7.0 is missing documentation for '$token'", skillText.contains(token))
        }

        // Verify DKV Affiliate Wizard Prompt Builder
        val dkvPrompt = MasterPromptV50.buildDkvAffiliateWizardPrompt(
            artDirectionId = "mp_01_archival_herbarium",
            productName = "SERUM NEROLI N°01",
            brandName = "ATELIER BOTANICA",
            hook15s = "Cold-Pressed Botanical Alchemy",
            benefit1 = "99.4% Pure Neroli Distillate",
            benefit2 = "Micro-Barrier Lipid Lock 72H",
            benefit3 = "Dermatologist Archival Grade",
            photoAssetAlias = "produk_cutout",
            ctaText = "CEK KERANJANG KUNING",
            platformSafeZone = "TikTok Affiliate",
            aspect = "9:16",
            durationSeconds = 15
        )
        assertTrue(dkvPrompt.contains("MP 01"))
        assertTrue(dkvPrompt.contains("SERUM NEROLI N°01"))
        assertTrue(dkvPrompt.contains("produk_cutout"))
        assertTrue(dkvPrompt.contains("60-30-10"))
    }

    @Test
    fun v70SmartModeMismatchAndEngineVisualPerfection_detectsMismatchAndValidatesBuiltEngine() {
        val studioCode = StudioTemplatesV60.MP_04_RISOGRAPH_OP_ART_2D
        val remotionCode = StudioTemplatesV60.MP_06_TYPOGRAPHIC_LOOM_REMOTION_TSX

        // 1. Intrinsic mode vs explicit mode mismatch detection
        assertEquals("studio-v6", ScriptAutoSanitizer.detectIntrinsicRuntimeMode(studioCode))
        assertEquals("remotion-native", ScriptAutoSanitizer.detectIntrinsicRuntimeMode(remotionCode))

        assertTrue(
            "Forcing Studio JS script into html-sandbox must trigger mode mismatch",
            ScriptAutoSanitizer.isRuntimeModeMismatch(studioCode, "html-sandbox")
        )
        assertFalse(
            "Auto mode must never trigger mode mismatch",
            ScriptAutoSanitizer.isRuntimeModeMismatch(studioCode, "auto")
        )

        val mismatchReport = ScriptHealthValidator.validate(studioCode, explicitMode = "html-sandbox")
        assertTrue("Health report must flag isModeMismatch = true", mismatchReport.isModeMismatch)
        assertEquals("studio-v6", mismatchReport.intrinsicMode)
        assertEquals(HealthSeverity.WARNING, mismatchReport.status)
        assertTrue(
            "Summary label must warn 'Mode Tidak Cocok', got: ${mismatchReport.summaryLabel}",
            mismatchReport.summaryLabel.contains("Mode Tidak Cocok")
        )

        // 2. Verify built studio-engine.js contains v7.0 visual & runtime safeguards
        val engineFile = resolveRepoDir("src/main/assets/web/studio-engine.js")
        val engineCode = engineFile.readText()
        val requiredEngineSymbols = listOf(
            "detectIntrinsicOmniRuntimeMode",
            "normalizeHtmlSandboxDocument",
            "drawProceduralHeroProduct",
            "drawSpecCallout",
            "drawProofCard",
            "drawSafeCta",
            "dropper_serum"
        )
        requiredEngineSymbols.forEach { sym ->
            assertTrue("Built studio-engine.js is missing v7.0 symbol '$sym'", engineCode.contains(sym))
        }
    }

    @Test
    fun v80RemotionOfflineMastery_dualFormatMetadataShimAndTemplatesAreValid() {
        // 1. Verify Smart SFX Alias Resolver maps all Remotion SKILL v8.0 aliases to real catalog IDs
        val remotionAliases = mapOf(
            "whoosh-cinematic" to "whip_pan",
            "impact-sub" to "sub_drop",
            "ui-pop" to "bubble_pop",
            "riser-hit" to "cinema_riser_braam",
            "click-soft" to "haptic_tick",
            "shutter-snap" to "camera_shutter_pro",
            "chime-resolve" to "chime_resolve"
        )
        remotionAliases.forEach { (alias, expectedCatalogId) ->
            val resolved = app.codetovideo.studio.render.SfxCatalog.resolveAlias(alias)
            assertEquals("Alias '$alias' must resolve to '$expectedCatalogId'", expectedCatalogId, resolved)
            assertTrue(
                "Resolved SFX ID '$resolved' must exist in SfxCatalog",
                app.codetovideo.studio.render.SfxCatalog.ALL.any { it.id == resolved }
            )
        }

        // 2. Verify Dual-Format Metadata Parser (shorthand props object + top-level sfxCues)
        val dualFormatScript = """
            // @studio-meta {"schemaVersion":80,"title":"Test V8 Dual Format","engineMode":"remotion-native","aspect":"9:16","fps":30,"durationSeconds":10,"props":{"headline":"KINETIC V8","accentColor":"#2563EB","heroScale":1.15,"showBadge":true},"sfxCues":[{"atSeconds":0.15,"cue":"whoosh-cinematic","intensity":0.85},{"at":1.4,"sfx":"impact-sub","gain":0.95}]}
            import React from 'react';
            import { AbsoluteFill, useCurrentFrame } from 'remotion';
            export default function Video(rawProps) {
              const frame = useCurrentFrame();
              return <AbsoluteFill>{rawProps.headline} {frame}</AbsoluteFill>;
            }
        """.trimIndent()

        val parsedDual = ProjectMetadataParser.parse(dualFormatScript)
        assertEquals("Test V8 Dual Format", parsedDual.title)
        assertEquals(10, parsedDual.defaultDurationSeconds)
        assertEquals(4, parsedDual.props.size)
        assertEquals("KINETIC V8", parsedDual.props.first { it.key == "headline" }.defaultValue)
        assertEquals(app.codetovideo.studio.core.PropType.COLOR, parsedDual.props.first { it.key == "accentColor" }.type)
        assertEquals(app.codetovideo.studio.core.PropType.RANGE, parsedDual.props.first { it.key == "heroScale" }.type)
        assertEquals(app.codetovideo.studio.core.PropType.BOOLEAN, parsedDual.props.first { it.key == "showBadge" }.type)
        assertEquals(2, parsedDual.audio.cues.size)
        assertEquals("whip_pan", parsedDual.audio.cues[0].sfx)
        assertEquals(0.15, parsedDual.audio.cues[0].atSeconds, 0.001)
        assertEquals("sub_drop", parsedDual.audio.cues[1].sfx)
        assertEquals(1.40, parsedDual.audio.cues[1].atSeconds, 0.001)

        // Verify writeBackMetadata preserves shorthand object props format when updated
        val updatedScript = ProjectMetadataParser.writeBackMetadata(
            source = dualFormatScript,
            propsDefaultsOverride = mapOf("headline" to "UPDATED V8 HEADLINE", "heroScale" to "1.35")
        )
        val reparsed = ProjectMetadataParser.parse(updatedScript)
        assertEquals("UPDATED V8 HEADLINE", reparsed.props.first { it.key == "headline" }.defaultValue)
        assertEquals(2, reparsed.audio.cues.size)

        // 3. Verify Stage 1 Instant Offline Auto-Fix & Forbidden-Import Diagnostic Guard
        val dirtyRemotionCode = """
            import React from 'react';
            import { z } from 'zod';
            import { OffthreadVideo } from '@remotion/media';
            import { AbsoluteFill } from 'remotion';
            export default function Comp() {
              return <AbsoluteFill><OffthreadVideo src="product.mp4" /></AbsoluteFill>;
            }
        """.trimIndent()
        val autoFixed = ScriptAutoSanitizer.instantOfflineAutoFix(dirtyRemotionCode)
        assertFalse("Stage 1 Auto-Fix must strip zod import", autoFixed.code.contains("from 'zod'"))
        assertTrue("Stage 1 Auto-Fix must rewrite OffthreadVideo to Video", autoFixed.code.contains("<Video"))

        val forbiddenRelativeImportCode = """
            import React from 'react';
            import { AbsoluteFill } from 'remotion';
            import { SubScene } from './SubScene';
            export default function Comp() { return <AbsoluteFill><SubScene /></AbsoluteFill>; }
        """.trimIndent()
        val forbiddenReport = ScriptHealthValidator.validate(forbiddenRelativeImportCode)
        assertTrue(
            "Relative multi-file import must be flagged by Forbidden-Import Diagnostic Guard",
            forbiddenReport.issues.any { it.message.contains("Relative import") }
        )

        // 4. Verify all 3 new Remotion v8 Showcase Templates
        val remotionV8Templates = listOf(
            "REMOTION_V8_01" to StudioTemplatesV60.REMOTION_V8_01_KINETIC_PRODUCT_LAUNCH_TSX,
            "REMOTION_V8_02" to StudioTemplatesV60.REMOTION_V8_02_EDITORIAL_DATA_STORY_TSX,
            "REMOTION_V8_03" to StudioTemplatesV60.REMOTION_V8_03_HYBRID_THREE_3D_STAGE_TSX
        )
        remotionV8Templates.forEach { (id, code) ->
            assertEquals(
                "Template $id must be detected as remotion-native",
                "remotion-native",
                ScriptAutoSanitizer.detectRuntimeMode(code)
            )
            val report = ScriptHealthValidator.validate(code)
            assertEquals(
                "Template $id failed health validation: ${report.issues}",
                HealthSeverity.OK,
                report.status
            )
            val meta = ProjectMetadataParser.parse(code)
            assertTrue("Template $id must define editable props", meta.props.size >= 4)
            assertTrue("Template $id must define synchronized audio cues", meta.audio.cues.size >= 4)
        }

        // 5. Verify remotion_shim.js v8.0 & SKILL.md v8.0 Zero Docs-Drift and 100% Offline compliance
        val shimFile = resolveRepoDir("src/main/assets/libs/remotion_shim.js")
        val shimCode = shimFile.readText()
        val requiredShimSymbols = listOf(
            "clockWipe",
            "interpolatePath",
            "evolvePath",
            "noise4D",
            "measureSpring",
            "__REMOTION_AWAIT_DECODES__",
            "OffthreadVideo",
            "@remotion/transitions/clock-wipe",
            "@remotion/shapes",
            "@remotion/paths",
            "@remotion/noise"
        )
        requiredShimSymbols.forEach { sym ->
            assertTrue("remotion_shim.js v8.0 is missing required symbol '$sym'", shimCode.contains(sym))
        }

        val skillFile = resolveRepoDir("src/main/assets/docs/skill.md")
        val skillText = skillFile.readText()
        assertTrue("SKILL.md must be updated to v8.0.0", skillText.contains("v8.0.0"))
        assertFalse(
            "SKILL.md v8.0 must be 100% offline with zero external http:// or https:// URLs",
            Regex("""https?://[a-zA-Z0-9]""").containsMatchIn(skillText)
        )
    }
}

