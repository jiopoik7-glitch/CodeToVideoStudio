package app.codetovideo.studio.ai

import app.codetovideo.studio.core.StudioTemplatesV60
import app.codetovideo.studio.core.StudioTemplatesV90
import app.codetovideo.studio.render.SfxCatalog

/**
 * Single source of truth for CodeToVideoStudio v12.0.0 ("Aether Cinema Edition"):
 * - 1-Tap Copy Master Prompt v12.0 & Remotion TSX Skill Prompt v12.0
 * - Visual Prompt Wizard v12.0 supporting Offline 100% vs Hybrid Cloud (`onlineAssets` + Fail-Soft Offline Fallback)
 * - Interactive Feature Explorer demos & copyable snippets for Studio Hub (v12.0 Aether Cinema + preserved v11.5)
 */
object MasterPromptV50 {

    val HYBRID_ASSET_MODES: List<Pair<String, String>> = listOf(
        "offline_first" to "Offline 100%",
        "hybrid_v9" to "Hybrid Cloud v11"
    )

    data class WizardFeature(
        val id: String,
        val label: String,
        val shortDesc: String,
        val promptRule: String
    )

    data class DkvArtDirection(
        val id: String,
        val codeTag: String,
        val title: String,
        val discipline: String,
        val promptRule: String
    )

    data class FeatureDemoItem(
        val id: String,
        val category: String,
        val title: String,
        val apiTag: String,
        val purpose: String,
        val snippet: String,
        val demoScript: String
    )

    val DKV_ART_DIRECTIONS: List<DkvArtDirection> = listOf(
        DkvArtDirection(
            id = "mp_01_archival_herbarium",
            codeTag = "MP 01",
            title = "Archival Herbarium & Lithograph",
            discipline = "Golden Ratio Fibonacci Spiral + Copperplate Engraving + Organic Sumi-e Ink Bleed",
            promptRule = "Gunakan dkv.art.drawTactileSubstrate('museum_rag'), dkv.art.goldenGrid(W, H, { drawGuides: true }), dkv.art.drawEngravedHatch, dkv.art.drawInkBleedMask untuk reveal produk utama, dkv.type.drawMuseumPlacard, dkv.type.drawMaskedHeadline, ui.affiliate.drawSpecCallout, ui.affiliate.drawProofCard, dan ui.affiliate.drawSafeCta."
        ),
        DkvArtDirection(
            id = "mp_02_chiaroscuro_sundial",
            codeTag = "MP 02",
            title = "Chiaroscuro Sundial Sculpture (3D)",
            discipline = "Caravaggio High-Contrast Lighting + 180-deg Sweeping Architectural Gobo Shadow",
            promptRule = "Gunakan studio3D.createScene({ mode: 'pbr', lightingPreset: 'golden_hour' }), sc.art.addSundialRig({ progress: p, gobos: 'arch_colonnade' }), sc.product.addPackaging / addHeroCutout, sc.cam3D.commercialMove('sundial_orbit', p), dkv.type.drawMuseumPlacard, ui.affiliate.drawSpecCallout, dan ui.affiliate.drawSafeCta."
        ),
        DkvArtDirection(
            id = "mp_03_kinetic_calder",
            codeTag = "MP 03",
            title = "Kinetic Calder Mobile & Prism (3D)",
            discipline = "Alexander Calder Harmonic Pendulum Equilibrium + Optical Specular Hero",
            promptRule = "Gunakan studio3D.createScene({ mode: 'pbr', lightingPreset: 'apple_keynote' }), sc.art.createCalderMobile(items, { time: t }), sc.product.addPackaging, sc.cam3D.commercialMove('sculptural_pan', p), dkv.type.drawMaskedHeadline, ui.affiliate.drawProofCard, dan ui.affiliate.drawSafeCta."
        ),
        DkvArtDirection(
            id = "mp_04_risograph_op_art",
            codeTag = "MP 04",
            title = "Risograph Op-Art & Registration Snap",
            discipline = "Bridget Riley Moiré Interference + Soy Ink Chromatic Misregistration Locking to 0.0px",
            promptRule = "Gunakan dkv.art.drawTactileSubstrate('washi_fibers'), dkv.art.drawMoireField, dkv.art.drawChromaticMisregister(ctx, misregPx) yang mengunci ke 0.0px dengan dkv.EASE.agencyExpo, ui.affiliate.drawMacroLens, ui.affiliate.drawSpecCallout, dan ui.affiliate.drawSafeCta."
        ),
        DkvArtDirection(
            id = "mp_05_kintsugi_liquid_silk",
            codeTag = "MP 05",
            title = "Kintsugi Fracture & Liquid Silk (3D)",
            discipline = "24K Gold Lacquer Urushi Joinery + Vertical Kanji Editorial Axis",
            promptRule = "Gunakan studio3D.createScene({ mode: 'pbr', lightingPreset: 'warm_editorial' }), sc.art.createKintsugiStage({ joinProgress }), sc.product.addPackaging('jar'), sc.cam3D.commercialMove('macro_tilt_reveal', p), dkv.type.drawVerticalKanjiAxis, ui.affiliate.drawProofCard, dan ui.affiliate.drawSafeCta."
        ),
        DkvArtDirection(
            id = "mp_06_typographic_loom_remotion",
            codeTag = "MP 06",
            title = "Typographic Loom & Shoji (Real Remotion TSX)",
            discipline = "Shoji Sliding Aperture + Counter-Scrolling Warp & Weft Typographic Ribbons in Real React/TSX",
            promptRule = "Tulis dalam Real Remotion React/TSX (import React from 'react'; import { AbsoluteFill, Sequence, useCurrentFrame, useVideoConfig, spring, interpolate, Easing, staticFile, Img } from 'remotion'; import { Sparkles, ShieldCheck, ArrowUpRight } from 'lucide-react';) dengan pintu Shoji geser, pita tipografi yang menenun di belakang (zIndex: 10) dan di depan (zIndex: 25) produk utama (zIndex: 20), serta CTA Safe-Zone."
        )
    )

    val WIZARD_FEATURES: List<WizardFeature> = listOf(
        WizardFeature(
            id = "dkv_golden_ratio",
            label = "DKV Golden Ratio & Printmaking",
            shortDesc = "Grid Fibonacci 1:1.618, tekstur kertas arsip, ukiran hatch, dan bleed tinta Sumi-e.",
            promptRule = "Gunakan dkv.art.goldenGrid(W, H, { drawGuides: true }), dkv.art.drawTactileSubstrate, dkv.art.drawEngravedHatch, dan dkv.type.drawMuseumPlacard."
        ),
        WizardFeature(
            id = "affiliate_callout_kit",
            label = "Affiliate Spec & Proof Kit",
            shortDesc = "Pin spesifikasi L-leader presisi, kartu bukti klinis, kaca pembesar makro, dan CTA Safe-Zone.",
            promptRule = "Gunakan ui.affiliate.drawSpecCallout, ui.affiliate.drawProofCard, ui.affiliate.drawMacroLens, dan ui.affiliate.drawSafeCta dengan easing dkv.EASE.agencyExpo."
        ),
        WizardFeature(
            id = "safe_layout",
            label = "Safe-Zone Otomatis",
            shortDesc = "Jaga judul & UI agar tidak tertutup tombol TikTok/Reels/Shorts.",
            promptRule = "Gunakan const safe = ui.safeRect(W, H) untuk semua teks utama, kartu, dan HUD agar aman di 9:16 maupun 16:9."
        ),
        WizardFeature(
            id = "smart_transitions",
            label = "Transisi Pintar rm.fx",
            shortDesc = "Transisi whipPan, matchCutZoom, irisReveal, shutterFlash, kineticSplit bebas kedip hitam.",
            promptRule = "Gunakan rm.transitionSeries atau rm.fx (whipPan, matchCutZoom, irisReveal, shutterFlash, kineticSplit) antar adegan."
        ),
        WizardFeature(
            id = "cam2d_director",
            label = "Kamera 2D Auto-Director",
            shortDesc = "Kamera 2D halus yang mengikuti titik fokus & zoom dramatis otomatis.",
            promptRule = "Gunakan cam2D.follow(x, y, zoom, smooth) + cam2D.apply(ctx) untuk pengarahan fokus 2D yang sinematik."
        ),
        WizardFeature(
            id = "studio3d_toon",
            label = "3D Toon & Sculptural PBR",
            shortDesc = "Panggung Chiaroscuro Sundial, Calder Mobile, Kintsugi, atau karakter 3D cel-shading.",
            promptRule = "Gunakan studio3D.createScene({ mode: 'pbr' | 'toon' }), sc.art (addSundialRig / createCalderMobile / createKintsugiStage), sc.product.addPackaging, sc.cam3D.commercialMove, dan sc.renderTo(ctx) SEBELUM HUD 2D."
        ),
        WizardFeature(
            id = "lipsync_vo",
            label = "Auto Lip-Sync VO",
            shortDesc = "Mulut karakter & waveform bergerak otomatis mengikuti suara narasi.",
            promptRule = "Sinkronkan talk: audio.react.vo(frame).mouthOpen pada aktor 3D/2D dan tampilkan rm.drawWaveform bila relevan."
        ),
        WizardFeature(
            id = "beatsync_bgm",
            label = "Beat-Sync & Musik BGM",
            shortDesc = "Skala & ritme visual memantul mengikuti ketukan musik latar.",
            promptRule = "Gunakan rm.beatSpring(frame, { base: 1, intensity: 0.14 }) serta sertakan music.bed di /*<studio-meta>*/ (contoh: upbeat_explainer_marimba atau lofi_warm_piano)."
        ),
        WizardFeature(
            id = "physics_2d3d",
            label = "Fisika 2D/3D Deterministik",
            shortDesc = "Pantulan bola, pegas, gravitasi, dan gerak sekunder alami tiap frame.",
            promptRule = "Gunakan phys2D.bounceY / phys2D.pendulum atau phys3D.followSpring untuk gerak fisik sekunder yang realistis."
        ),
        WizardFeature(
            id = "comic_hud",
            label = "HUD Komik & Callout",
            shortDesc = "Badge header, alert mengambang, meter perbandingan, dan kartu data bersih.",
            promptRule = "Gunakan ui.comic.drawBadgeHeader, ui.comic.drawDocumentCard, ui.comic.drawComparisonMeter, atau ui.drawCallout SETELAH world 2D/3D."
        ),
        WizardFeature(
            id = "karaoke_subs",
            label = "Subtitle Karaoke Viral",
            shortDesc = "Teks narasi sorotan per kata di area aman bawah layar.",
            promptRule = "Sertakan blok subtitles di /*<studio-meta>*/ atau panggil ui.captions(ctx, cues, t, { preset: 'pill_highlight' | 'toon_stroke' | 'editorial_glass' }) sebagai layer paling akhir."
        ),
        WizardFeature(
            id = "studio_sfx",
            label = "300+ SFX & Foley Studio",
            shortDesc = "Efek suara kertas editorial, klik haptik, alam, komedi, dan transisi sinema.",
            promptRule = "Isi audio.cues di /*<studio-meta>*/ dengan ID SFX valid dari katalog (seperti silk_swoosh, editorial_paper_fold, haptic_confirm_double, apple_pay_chime, cinema_impact_deep) dengan pan/pitch/reverb."
        ),
        WizardFeature(
            id = "hybrid_v9_hdri_3d",
            label = "Hybrid Cloud: Poly Haven HDRI / GLB / PBR",
            shortDesc = "Pencahayaan HDRI CC0, model 3D GLB/GLTF, dan tekstur PBR Poly Haven dengan fallback prosedural Offline.",
            promptRule = "Deklarasikan onlineAssets (hdri, pbr, models) di /*<studio-meta>*/ (schemaVersion: 115) dan gunakan studio3D.online.loadHDRI / sc.online.setHDRI / sc.online.loadPBR / sc.online.loadModel / sc.addStagePedestal / sc.cameraRig.orbitHero dengan fallback prosedural sc.product.addPackaging agar bebas layar hitam saat Mode Offline."
        ),
        WizardFeature(
            id = "hybrid_v9_stock_fonts_icons",
            label = "Hybrid Cloud: Stock Photo, Fonts, Iconify & Lottie",
            shortDesc = "Foto editorial Pexels/Unsplash/Pixabay, Google Fonts, ikon Iconify, dan Lottie dengan fallback lokal.",
            promptRule = "Deklarasikan onlineAssets (photos, fonts, icons, lotties) di /*<studio-meta>*/ (schemaVersion: 115) dan gunakan online.photo / online.font / online.fontSpec / online.icon / online.lottie (atau @remotion/google-fonts/* di TSX) disertai fallback lokal/prosedural saat Mode Offline."
        ),
        WizardFeature(
            id = "v11_cinema_ik_rig_cam",
            label = "Cinema v11: Analytical IK, Rig & Camera Shots",
            shortDesc = "Mannequin 3D berartikulasi, foot ground-lock, scatter lingkungan, rok prosedural, dan kamera deterministik.",
            promptRule = "Gunakan sc.rig.createMannequin, sc.ik.solve2Bone, rig.lockFootToGround, rig.reachHand, sc.scatter.distribute, sc.mesh.createDrapedSkirt, dan sc.cam.applyShot(sc.camera, shotConfig, t) yang 100% offline-first."
        ),
        WizardFeature(
            id = "v11_cinema_fx_post_hud",
            label = "Cinema v11: Glass Fracture, ACES Bloom & Safe HUD",
            shortDesc = "Material kaca Voronoi prosedural, light shaft ringan, ACES + dither + selective bloom, dan HUD anti-tabrakan.",
            promptRule = "Gunakan sc.fx.createGlassFractureMaterial, sc.fx.createLightShaft, sc.post.configure({ toneMapping: 'aces', exposure: 1.02, dither: true, bloom: { enabled: true, threshold: 0.85, strength: 0.35, radius: 1.0 } }), serta sc.hud.title / sc.hud.subtitle dengan avoidRects."
        )
    )

    val WIZARD_STYLES: List<Pair<String, String>> = listOf(
        "Hybrid v9: Photoreal HDRI 3D & PBR Studio" to "Panggung 3D PBR fotorealistik dengan Poly Haven HDRI, tekstur PBR marble/wood, Google Fonts, dan fallback prosedural Offline.",
        "Hybrid v9: Editorial Stock & Kinetic Remotion TSX" to "Real Remotion React/TSX v9.0 dengan Stock Photo Vault, @remotion/google-fonts/*, Iconify vector badge, dan fallback gradien editorial Offline.",
        "Hybrid v9: 3D GLB Showcase & Spec Callout" to "Pameran model 3D GLB/GLTF Poly Haven dengan pin spesifikasi L-leader DKV Affiliate dan fallback monolith 3D Offline.",
        "DKV Masterpiece: Archival Herbarium (MP 01)" to "Aliran seni rupa murni Golden Ratio + Copperplate Lithograph + Sumi-e Ink Bleed + Callout Affiliate mewah.",
        "DKV Masterpiece: Chiaroscuro Sundial 3D (MP 02)" to "Aliran pencahayaan kontras Caravaggio + bayangan arsitektur Gobo 180 derajat + orbit kamera komersial.",
        "DKV Masterpiece: Kinetic Calder Mobile 3D (MP 03)" to "Patung kinetik keseimbangan pendulum Alexander Calder + kemasan 3D + Proof Card.",
        "DKV Masterpiece: Risograph Op-Art (MP 04)" to "Interferensi optik Moiré Bridget Riley + Chromatic Misregistration yang mengunci presisi ke 0.0px.",
        "DKV Masterpiece: Kintsugi & Liquid Silk 3D (MP 05)" to "Sambungan emas 24K Kintsugi Urushi + aksara vertikal Jepang + Macro Tilt Reveal.",
        "DKV Masterpiece: Typographic Loom Remotion TSX (MP 06)" to "Kode Real Remotion React/TSX dengan pintu Shoji geser dan pita tipografi tenun depan-belakang produk.",
        "Swiss Editorial 2D (Bersih & Tajam)" to "Gaya Swiss Editorial / Apple Keynote 2D dengan grid presisi, tipografi kontras tinggi, palet tenang (tanpa neon norak), dan gerak rm.spring + cam2D.",
        "3D Toon Story & Karakter" to "Gaya 3D Toon Cel-Shaded memakai studio3D.createScene({ mode: 'toon', lightingPreset: 'toon_day' }), sc.enableSceneOutlines, sc.actor, dan HUD komik bersih.",
        "3D PBR Produk & Diorama" to "Gaya 3D PBR sinematik memakai studio3D.createScene({ mode: 'pbr', lightingPreset: 'apple_keynote' }), material studio3D.mat, dan callout teknis.",
        "Botanical / Sains Cutaway" to "Gaya edukasi cutaway berlapis (tanah, akar, air, sel) dengan foley alam ASMR dan diagram perbandingan presisi.",
        "Kinetic Typography & Data" to "Gaya tipografi kinetik & infografis data memakai rm.drawKineticRow, chart.spline/bars, dan transisi rm.fx."
    )

    val FEATURE_DEMOS: List<FeatureDemoItem> = listOf(
        FeatureDemoItem(
            id = "hybrid_v9_photoreal_hdri_3d",
            category = "Hybrid v9",
            title = "Hybrid v9 — Photoreal HDRI 3D Studio",
            apiTag = "sc.online.loadHDRI + sc.online.loadPBR + online.font + online.icon",
            purpose = "Panggung 3D PBR fotorealistik dengan Poly Haven CC0 HDRI & tekstur PBR Marble, tipografi Google Fonts Cinzel, ikon Iconify, dan fallback prosedural 100% bebas layar hitam saat Offline.",
            snippet = """const hdriInfo = sc.online.loadHDRI("studio_small_09", { intensity: 1.35, fallbackPreset: "warm_editorial" });
const plinthMat = sc.online.loadPBR("marble_01", { repeat: 2, metalness: 0.08, roughness: 0.24 });
ctx.font = online.fontSpec("Cinzel", 700, 44 * S, "Playfair Display");""",
            demoScript = StudioTemplatesV90.HYBRID_V9_01_PHOTOREAL_HDRI_3D_STUDIO
        ),
        FeatureDemoItem(
            id = "hybrid_v9_editorial_stock_remotion",
            category = "Hybrid v9",
            title = "Hybrid v9 — Editorial Stock & Kinetic Remotion TSX",
            apiTag = "online.photo + @remotion/google-fonts/Syne + online.icon + TransitionSeries",
            purpose = "Single-file Remotion TSX v9.0 yang menggabungkan foto editorial ter-cache Vault (Pexels/Unsplash/Pixabay), Google Fonts Syne, dan transisi clockWipe dengan fallback SVG/gradien saat Offline.",
            snippet = """import { loadFont as loadSyne } from '@remotion/google-fonts/Syne';
const { fontFamily: syneFont } = loadSyne();
const resolvedPhotoUrl = onlineApi?.photo ? onlineApi.photo('editorial_hero', { fallbackUrl: '' }) : '';""",
            demoScript = StudioTemplatesV90.HYBRID_V9_02_EDITORIAL_STOCK_REMOTION_TSX
        ),
        FeatureDemoItem(
            id = "hybrid_v9_3d_glb_showcase",
            category = "Hybrid v9",
            title = "Hybrid v9 — 3D GLB Showcase & Spec Callout",
            apiTag = "sc.online.loadModel + sc.online.loadPBR + ui.affiliate.drawSpecCallout",
            purpose = "Showcase model 3D GLB/GLTF Poly Haven di atas plinth kayu PBR dengan pin spesifikasi L-leader DKV Affiliate, kartu bukti klinis, dan fallback monolith 3D otomatis saat Offline.",
            snippet = """const heroModel = sc.online.loadModel("hero_artifact", {
  id: "vintage_pocket_watch",
  y: -0.10,
  scale: 1.25,
  fallbackType: "monolith",
  color: "#1B1917",
  accent: accentColor
});""",
            demoScript = StudioTemplatesV90.HYBRID_V9_03_3D_GLB_SHOWCASE_SPEC_CALLOUT
        ),
        FeatureDemoItem(
            id = "remotion_v8_product_launch",
            category = "Remotion v8",
            title = "Remotion v8 — Kinetic Product Launch (9:16)",
            apiTag = "TransitionSeries + slide/clockWipe + @remotion/shapes + @remotion/noise",
            purpose = "Showcase peluncuran produk Real Remotion React/TSX dengan TransitionSeries (slide & clockWipe), Dual-Format shorthand props/sfxCues, dan 5-Layer Visual Depth Stack.",
            snippet = """import { TransitionSeries, linearTiming } from '@remotion/transitions';
import { slide } from '@remotion/transitions/slide';
import { clockWipe } from '@remotion/transitions/clock-wipe';
import { Circle, Star } from '@remotion/shapes';
import { noise2D } from '@remotion/noise';""",
            demoScript = StudioTemplatesV60.REMOTION_V8_01_KINETIC_PRODUCT_LAUNCH_TSX
        ),
        FeatureDemoItem(
            id = "remotion_v8_editorial_data",
            category = "Remotion v8",
            title = "Remotion v8 — Editorial Data & Motion Story (9:16)",
            apiTag = "@remotion/paths evolvePath + getPointAtLength + @remotion/shapes Pie",
            purpose = "Animasi kurva telemetri SVG deterministik menggunakan evolvePath, getPointAtLength, Pie chart, dan interpolasi warna OKLab.",
            snippet = """import { evolvePath, getLength, getPointAtLength } from '@remotion/paths';
import { Pie } from '@remotion/shapes';
const evolved = evolvePath(pathProgress, CHART_PATH);
const tip = getPointAtLength(CHART_PATH, getLength(CHART_PATH) * pathProgress);""",
            demoScript = StudioTemplatesV60.REMOTION_V8_02_EDITORIAL_DATA_STORY_TSX
        ),
        FeatureDemoItem(
            id = "remotion_v8_hybrid_three",
            category = "Remotion v8",
            title = "Remotion v8 — Hybrid React + Three.js 3D Stage (9:16)",
            apiTag = "import * as THREE from 'three' + Remotion useCurrentFrame()",
            purpose = "Menggabungkan panggung 3D Three.js WebGL deterministik di dalam komponen React dengan HUD kaca dan tipografi spring Remotion.",
            snippet = """import React, { useEffect, useRef } from 'react';
import { AbsoluteFill, useCurrentFrame, useVideoConfig, spring } from 'remotion';
import * as THREE from 'three';""",
            demoScript = StudioTemplatesV60.REMOTION_V8_03_HYBRID_THREE_3D_STAGE_TSX
        ),
        FeatureDemoItem(
            id = "mp_01_archival_herbarium",
            category = "DKV Masterpiece",
            title = "MP 01: Archival Herbarium & Lithograph",
            apiTag = "dkv.art.goldenGrid + drawInkBleedMask + ui.affiliate",
            purpose = "Memadukan grid Fibonacci Golden Ratio (1:1.618), kertas arsip museum, ukiran copperplate cross-hatching, dan reveal tinta Sumi-e dengan pin spesifikasi affiliate.",
            snippet = """dkv.art.drawTactileSubstrate(ctx, W, H, { preset: "museum_rag", bgColor: "#F3EDE1" });
dkv.art.goldenGrid(W, H, { drawGuides: true });
dkv.art.drawInkBleedMask(ctx, safe.cx, safe.cy, 420 * S, clamp(t / 1.5, 0, 1), () => {
  dkv.art.drawProceduralHeroProduct(ctx, safe.cx, safe.cy, 240 * S, 340 * S, { variant: "dropper_serum" });
});""",
            demoScript = StudioTemplatesV60.MP_01_ARCHIVAL_HERBARIUM_2D
        ),
        FeatureDemoItem(
            id = "mp_02_chiaroscuro_sundial",
            category = "DKV Masterpiece",
            title = "MP 02: Chiaroscuro Sundial Sculpture (3D)",
            apiTag = "studio3D.art.addSundialRig + cam3D.commercialMove",
            purpose = "Pencahayaan chiaroscuro Caravaggio 3D dengan bayangan gobo arsitektur yang menyapu 180 derajat mengelilingi produk utama di atas monolit travertine.",
            snippet = """const sc = studio3D.createScene({ mode: "pbr", lightingPreset: "golden_hour", shadows: true });
sc.art.addSundialRig({ progress: p, gobos: "arch_colonnade" });
sc.product.addPackaging("bottle", { position: [0, 0.42, 0] });
sc.cam3D.commercialMove("sundial_orbit", p, { target: [0, 1.05, 0] });
sc.renderTo(ctx);""",
            demoScript = StudioTemplatesV60.MP_02_CHIAROSCURO_SUNDIAL_3D
        ),
        FeatureDemoItem(
            id = "mp_03_kinetic_calder",
            category = "DKV Masterpiece",
            title = "MP 03: Kinetic Calder Mobile & Prism (3D)",
            apiTag = "studio3D.art.createCalderMobile + studio3D.product",
            purpose = "Instalasi patung kinetik Alexander Calder 3D yang berayun harmonis di sekitar kemasan produk dengan callout optik dan kartu bukti klinis.",
            snippet = """const sc = studio3D.createScene({ mode: "pbr", lightingPreset: "apple_keynote" });
sc.art.createCalderMobile([{ label: "SPF 50+", color: "#C83E2B", radius: 0.42 }], { time: t });
sc.product.addPackaging("spray_bottle", { position: [0, 0.15, 0] });
sc.renderTo(ctx);""",
            demoScript = StudioTemplatesV60.MP_03_KINETIC_CALDER_PRISM_3D
        ),
        FeatureDemoItem(
            id = "mp_04_risograph_op_art",
            category = "DKV Masterpiece",
            title = "MP 04: Risograph Op-Art & Registration Snap",
            apiTag = "dkv.art.drawMoireField + drawChromaticMisregister + drawMacroLens",
            purpose = "Seni optik Moiré Bridget Riley berpadu dengan simulasi cetak Risograph CMYK yang mengunci presisi ke 0.0px (Registration Snap) dan kaca pembesar makro 2.4x.",
            snippet = """dkv.art.drawMoireField(ctx, safe.cx, safe.cy, safe.w * 0.9, safe.h * 0.5, { pattern: "concentric", phase: t });
const misregPx = (1 - dkv.EASE.agencyExpo(clamp(t / 1.35, 0, 1))) * 18 * S;
dkv.art.drawChromaticMisregister(ctx, misregPx, {}, () => {
  dkv.art.drawProceduralHeroProduct(ctx, safe.cx, safe.cy, 240 * S, 340 * S, { variant: "bottle" });
});""",
            demoScript = StudioTemplatesV60.MP_04_RISOGRAPH_OP_ART_2D
        ),
        FeatureDemoItem(
            id = "mp_05_kintsugi_liquid_silk",
            category = "DKV Masterpiece",
            title = "MP 05: Kintsugi Fracture & Liquid Silk (3D)",
            apiTag = "studio3D.art.createKintsugiStage + drawVerticalKanjiAxis",
            purpose = "Filosofi Kintsugi Jepang 3D di mana fragmen keramik basalt menyatu kembali melalui urat emas 24K berkilau dengan aksara vertikal editorial.",
            snippet = """const sc = studio3D.createScene({ mode: "pbr", lightingPreset: "warm_editorial" });
sc.art.createKintsugiStage({ joinProgress: dkv.EASE.agencyExpo(clamp(t / 3.2, 0, 1)), goldColor: "#DFB15B" });
sc.product.addPackaging("jar", { position: [0, 0.35, 0] });
sc.renderTo(ctx);""",
            demoScript = StudioTemplatesV60.MP_05_KINTSUGI_LIQUID_SILK_3D
        ),
        FeatureDemoItem(
            id = "mp_06_typographic_loom_remotion",
            category = "DKV Masterpiece",
            title = "MP 06: Typographic Loom & Shoji (Remotion TSX)",
            apiTag = "Real Remotion React/TSX + staticFile + Lucide Proxy",
            purpose = "Komposisi Real Remotion React/TSX 100% offline dengan pintu Shoji geser dan pita tipografi yang menenun secara bergantian di belakang dan di depan produk utama.",
            snippet = """import React from 'react';
import { AbsoluteFill, useCurrentFrame, useVideoConfig, spring, staticFile, Img } from 'remotion';
import { Sparkles, ShieldCheck } from 'lucide-react';""",
            demoScript = StudioTemplatesV60.MP_06_TYPOGRAPHIC_LOOM_REMOTION_TSX
        ),
        FeatureDemoItem(
            id = "swiss_editorial_safe",
            category = "Layout & Tipografi",
            title = "Swiss Editorial + Safe-Zone",
            apiTag = "ui.safeRect + rm.fx",
            purpose = "Menjaga tata letak headline, kartu data, dan CTA selalu berada di area aman 9:16 maupun 16:9 tanpa pernah terpotong tombol sosial media.",
            snippet = """const safe = ui.safeRect(W, H);
ctx.fillStyle = "#F6F7F9";
ctx.fillRect(0, 0, W, H);
ui.drawDisplayText(ctx, "STUDIO CRAFT", safe.x, safe.y + 40 * S, safe.w, {
  size: 76 * S, color: "#0F172A", weight: "800"
});""",
            demoScript = """/*<studio-meta>
{
  "schemaVersion": 80,
  "title": "Demo: Swiss Editorial Safe-Zone",
  "defaultDurationSeconds": 6,
  "seed": 501,
  "colorGrade": "none",
  "props": [
    { "key": "headline", "label": "Judul Utama", "type": "text", "default": "PRESISI TANPA NOISE" },
    { "key": "sub", "label": "Subjudul", "type": "text", "default": "Layout otomatis aman di Reels, Shorts, dan YouTube 16:9." },
    { "key": "accent", "label": "Warna Aksen", "type": "color", "default": "#2563EB" }
  ],
  "scenes": [
    { "id": "s1", "label": "Hero Editorial", "start": 0.0, "end": 3.0 },
    { "id": "s2", "label": "Metrik Presisi", "start": 3.0, "end": 6.0 }
  ],
  "audio": {
    "bgmPreset": "editorial_minimal_pad",
    "bgmVolume": 0.28,
    "ambience": "warm_room_tone",
    "ambienceVolume": 0.14,
    "cues": [
      { "at": 0.2, "sfx": "editorial_paper_fold", "gain": 0.72 },
      { "at": 3.0, "sfx": "kinetic_split_slide", "gain": 0.78 },
      { "at": 4.4, "sfx": "apple_pay_chime", "gain": 0.65 }
    ]
  }
}
</studio-meta>*/
const safe = ui.safeRect(W, H);
const accent = P.accent || "#2563EB";

function drawSceneA(sc) {
  ctx.fillStyle = "#F6F7F9";
  ctx.fillRect(0, 0, W, H);
  ui.drawGrid(ctx, W, H, 96 * S, "rgba(15,23,42,0.045)");

  const kIn = rm.spring({ frame: sc.localFrame, fps, config: "apple" });
  const kCard = rm.spring({ frame: sc.localFrame, fps, delay: 8, config: "snappy" });

  // Header tag
  ctx.fillStyle = accent;
  ui.rrect(ctx, safe.x, safe.y, 210 * S * kIn, 42 * S, 10 * S);
  ctx.fill();
  ctx.fillStyle = "#FFFFFF";
  ctx.font = "700 " + Math.round(20 * S) + "px 'JetBrains Mono', monospace";
  ctx.textBaseline = "middle";
  ctx.textAlign = "left";
  ctx.fillText("STUDIO CRAFT 8.0", safe.x + 18 * S, safe.y + 21 * S);

  // Main Headline inside safe zone
  ctx.save();
  ctx.globalAlpha = clamp(kIn, 0, 1);
  ui.drawDisplayText(ctx, P.headline || "PRESISI TANPA NOISE", safe.x, safe.y + 76 * S + (1 - kIn) * 32 * S, safe.w, {
    size: 84 * S, color: "#0F172A", weight: "800", font: "'Plus Jakarta Sans', sans-serif"
  });
  ctx.restore();

  // Editorial card
  const cardY = safe.y + 240 * S;
  const cardH = Math.min(safe.h * 0.44, 420 * S);
  rm.drawTile(ctx, safe.x, cardY + (1 - kCard) * 44 * S, safe.w, cardH, {
    bg: "#FFFFFF",
    borderColor: "rgba(15,23,42,0.10)",
    radius: 26 * S,
    renderContent: (c, x, y, w, h) => {
      c.fillStyle = "#475569";
      c.font = "500 " + Math.round(28 * S) + "px 'Inter', sans-serif";
      const lines = ui.wrapText(c, P.sub || "Layout otomatis aman di semua rasio layar.", w - 64 * S);
      lines.forEach((ln, idx) => {
        c.fillText(ln, x + 32 * S, y + 48 * S + idx * 40 * S);
      });
      const barProg = ease.apple(clamp((sc.localTime - 0.5) / 1.4, 0, 1));
      ui.drawProgressBar(c, x + 32 * S, y + h - 72 * S, w - 64 * S, 16 * S, barProg, accent, "rgba(15,23,42,0.08)");
    }
  });
}

function drawSceneB(sc) {
  ctx.fillStyle = "#0B0D11";
  ctx.fillRect(0, 0, W, H);
  ui.drawGrid(ctx, W, H, 96 * S, "rgba(255,255,255,0.04)");

  const kIn = rm.spring({ frame: sc.localFrame, fps, config: "snappy" });
  ui.drawDisplayText(ctx, "100% PRESISI", safe.x, safe.y + 24 * S, safe.w, {
    size: 72 * S, color: "#F3F5F8", weight: "800", font: "'Plus Jakarta Sans', sans-serif"
  });

  const barY = safe.y + 180 * S;
  const barH = Math.min(safe.h * 0.48, 440 * S);
  fx.chart.bars(ctx, [
    { label: "2D", value: 0.96, color: accent },
    { label: "3D", value: 0.92, color: "#22C55E" },
    { label: "SFX", value: 1.0, color: "#F59E0B" }
  ], safe.x, barY, safe.w, barH, Math.max(0, frame - sc.localFrame), { light: false });

  ctx.save();
  ctx.globalAlpha = clamp(kIn, 0, 1);
  ctx.fillStyle = "#8B95A7";
  ctx.font = "600 " + Math.round(24 * S) + "px 'JetBrains Mono', monospace";
  ctx.textAlign = "left";
  ctx.fillText("SAFE AREA: " + safe.ratio + " • READY", safe.x, safe.bottom - 36 * S);
  ctx.restore();
}

rm.transitionSeries([
  { id: "s1", label: "Hero", durationInSeconds: 3.3, transition: "kineticSplit", transitionFrames: 16, transitionOpts: { accentColor: accent }, render: drawSceneA },
  { id: "s2", label: "Metrik", durationInSeconds: 3.3, render: drawSceneB }
]);"""
        ),
        FeatureDemoItem(
            id = "cam2d_director_demo",
            category = "Kamera & Gerak",
            title = "Kamera 2D Auto-Director",
            apiTag = "cam2D.follow + rm.spring",
            purpose = "Mengarahkan fokus kamera 2D ke objek berbeda dengan zoom dan panning mulus tanpa menulis matriks transform manual.",
            snippet = """const focus = cam2D.follow(targetX, targetY, 1.35, ease.apple(p));
ctx.save();
cam2D.apply(ctx, focus);
// Gambar diagram / panggung di sini
ctx.restore();""",
            demoScript = """/*<studio-meta>
{
  "schemaVersion": 80,
  "title": "Demo: Kamera 2D Auto-Director",
  "defaultDurationSeconds": 6,
  "seed": 502,
  "colorGrade": "none",
  "props": [
    { "key": "zoomLevel", "label": "Kekuatan Zoom", "type": "range", "default": "1.55", "min": 1.1, "max": 2.2, "step": 0.05 }
  ],
  "audio": {
    "bgmPreset": "lofi_warm_piano",
    "bgmVolume": 0.28,
    "cues": [
      { "at": 0.3, "sfx": "soft_ui_focus", "gain": 0.7 },
      { "at": 2.4, "sfx": "match_cut_whoosh", "gain": 0.75 },
      { "at": 4.4, "sfx": "haptic_confirm_double", "gain": 0.7 }
    ]
  }
}
</studio-meta>*/
const safe = ui.safeRect(W, H);
ctx.fillStyle = "#0E1218";
ctx.fillRect(0, 0, W, H);

const nodes = [
  { x: W * 0.28, y: H * 0.34, label: "INPUT", val: "01", col: "#3B82F6" },
  { x: W * 0.72, y: H * 0.50, label: "PROSES", val: "02", col: "#22C55E" },
  { x: W * 0.42, y: H * 0.68, label: "EXPORT", val: "03", col: "#F59E0B" }
];
const segIdx = p < 0.35 ? 0 : (p < 0.70 ? 1 : 2);
const nextIdx = Math.min(2, segIdx + 1);
const localU = segIdx === 0 ? ease.apple(p / 0.35) : (segIdx === 1 ? ease.apple((p - 0.35) / 0.35) : ease.apple((p - 0.70) / 0.30));
const fxX = lerp(nodes[segIdx].x, nodes[nextIdx].x, segIdx === 2 ? 0 : localU * 0.25);
const fxY = lerp(nodes[segIdx].y, nodes[nextIdx].y, segIdx === 2 ? 0 : localU * 0.25);
const zoomMax = Number(P.zoomLevel || 1.55);

const camState = cam2D.follow(fxX, fxY, lerp(1.05, zoomMax, Math.sin(p * Math.PI)), 0.85);
ctx.save();
cam2D.apply(ctx, camState);
ui.drawGrid(ctx, W, H, 72 * S, "rgba(255,255,255,0.05)");
ui.drawTrimPath(ctx, nodes.map((n) => [n.x, n.y]), clamp(p * 1.35, 0, 1), { color: "#3B82F6", width: 5 * S, dot: true });
nodes.forEach((n, idx) => {
  const active = idx === segIdx;
  const r = (active ? 68 : 54) * S;
  ctx.fillStyle = active ? n.col : "#1A202C";
  ctx.beginPath(); ctx.arc(n.x, n.y, r, 0, Math.PI * 2); ctx.fill();
  ctx.strokeStyle = n.col; ctx.lineWidth = 3 * S; ctx.stroke();
  ctx.fillStyle = "#FFFFFF";
  ctx.font = "800 " + Math.round(30 * S) + "px 'JetBrains Mono', monospace";
  ctx.textAlign = "center"; ctx.textBaseline = "middle";
  ctx.fillText(n.val, n.x, n.y - 8 * S);
  ctx.font = "700 " + Math.round(16 * S) + "px 'Plus Jakarta Sans', sans-serif";
  ctx.fillText(n.label, n.x, n.y + 22 * S);
});
ctx.restore();

// Fixed HUD outside camera transform
ui.comic.drawBadgeHeader(ctx, "CAM2D AUTO-DIRECTOR", { progress: clamp(t / 0.6, 0, 1), accent: "#3B82F6", tag: "NODE " + nodes[segIdx].val });"""
        ),
        FeatureDemoItem(
            id = "audio_react_physics",
            category = "Audio & Fisika",
            title = "Beat-Sync + Fisika Pantulan 2D",
            apiTag = "audio.react + rm.beatSpring + phys2D",
            purpose = "Menggerakkan visual dan partikel secara deterministik mengikuti beat BGM, suara VO, dan gravitasi pantulan.",
            snippet = """const beatScale = rm.beatSpring(frame, { base: 1.0, intensity: 0.22 });
const vo = audio.react.vo(frame);
const bounceY = phys2D.bounceY(t, { height: 220 * S, restitution: 0.72 });""",
            demoScript = """/*<studio-meta>
{
  "schemaVersion": 80,
  "title": "Demo: Beat-Sync & Fisika 2D",
  "defaultDurationSeconds": 6,
  "seed": 503,
  "colorGrade": "none",
  "props": [
    { "key": "title", "label": "Judul", "type": "text", "default": "AUDIO + FISIKA" },
    { "key": "accent", "label": "Warna Energi", "type": "color", "default": "#22C55E" }
  ],
  "audio": {
    "bgmPreset": "upbeat_explainer_marimba",
    "bgmVolume": 0.40,
    "cues": [
      { "at": 0.4, "sfx": "shutter_flash_snap", "gain": 0.75 },
      { "at": 2.0, "sfx": "haptic_confirm_double", "gain": 0.7 },
      { "at": 4.2, "sfx": "stinger_clean_resolve", "gain": 0.75 }
    ]
  }
}
</studio-meta>*/
const safe = ui.safeRect(W, H);
const accent = P.accent || "#22C55E";
const bgm = audio.react.bgm(frame);
const vo = audio.react.vo(frame);
const pulse = rm.beatSpring(frame, { base: 1.0, intensity: 0.24 });

ctx.fillStyle = "#0B0D11";
ctx.fillRect(0, 0, W, H);
ui.drawGrid(ctx, W, H, 84 * S, "rgba(255,255,255,0.035)");

// Beat-reactive center ring
const cy = safe.cy - 40 * S;
ui.drawGlow(ctx, safe.cx, cy, 240 * S * pulse, accent, 0.35 + bgm.bass * 0.25);
ui.drawRing(ctx, safe.cx, cy, 132 * S * pulse, clamp(0.25 + bgm.rms * 0.75, 0.1, 1), accent, Math.round(bgm.bass * 100) + "%", "rgba(255,255,255,0.10)", "#F3F5F8", 14 * S);

// Deterministic bouncing physics spheres
const floorY = safe.bottom - 140 * S;
ctx.strokeStyle = "rgba(255,255,255,0.14)";
ctx.lineWidth = 2 * S;
ctx.beginPath(); ctx.moveTo(safe.x, floorY); ctx.lineTo(safe.right, floorY); ctx.stroke();

for (let i = 0; i < 4; i++) {
  const bx = lerp(safe.x + 80 * S, safe.right - 80 * S, i / 3);
  const drop = phys2D.bounceY((t + i * 0.35) % 2.4, { height: 220 * S, gravity: 1500 * S, restitution: 0.68 });
  const by = floorY - 26 * S - Math.max(0, drop.y);
  ctx.fillStyle = i % 2 === 0 ? accent : "#3B82F6";
  ctx.beginPath(); ctx.arc(bx, by, 24 * S, 0, Math.PI * 2); ctx.fill();
}

ui.drawDisplayText(ctx, P.title || "AUDIO + FISIKA", safe.cx, safe.y + 24 * S, safe.w, {
  size: 64 * S, align: "center", color: "#F3F5F8", weight: "800"
});
rm.drawWaveform(ctx, frame, [vo.rms, bgm.bass, bgm.mid, bgm.treble], { y: safe.bottom - 52 * S, color: accent, dark: true });"""
        ),
        FeatureDemoItem(
            id = "toon_3d_stage",
            category = "3D Cinema (Three.js)",
            title = "3D Toon Actor + Proyeksi HUD",
            apiTag = "studio3D.createScene + sc.actor + ui.comic",
            purpose = "Membangun panggung 3D cel-shaded offline lengkap dengan karakter ekspresif, kamera sinema, dan label 2D yang menempel akurat pada posisi 3D.",
            snippet = """const sc = studio3D.createScene({ mode: "toon", lightingPreset: "toon_day" });
const cat = sc.actor.addCat({ pos: [0, 0, 0], fur: "calico", mood: "happy", talk: audio.react.vo(frame).mouthOpen, t });
sc.cam3D.shotPreset("medium", cat.anchors.chest, { distance: 4.2 });
sc.renderTo(ctx);
const headPt = sc.projectToScreen(cat.anchors.headTop);
ui.comic.drawFloatingAlert(ctx, headPt.x, headPt.y - 40 * S, "exclaim", { progress: 1, t });""",
            demoScript = """/*<studio-meta>
{
  "schemaVersion": 80,
  "title": "Demo: 3D Toon Actor & HUD",
  "defaultDurationSeconds": 6,
  "seed": 504,
  "colorGrade": "none",
  "props": [
    { "key": "badge", "label": "Judul Header", "type": "text", "default": "TOON CINEMA 3D" },
    { "key": "mood", "label": "Ekspresi (happy/shocked/smug)", "type": "text", "default": "happy" }
  ],
  "audio": {
    "bgmPreset": "playful_toon_plucks",
    "bgmVolume": 0.34,
    "cues": [
      { "at": 0.4, "sfx": "cat_meow_cute", "gain": 0.72 },
      { "at": 3.0, "sfx": "magic_poof", "gain": 0.70 }
    ]
  }
}
</studio-meta>*/
ctx.fillStyle = "#DDE8F4";
ctx.fillRect(0, 0, W, H);

const sc = studio3D.createScene({ mode: "toon", lightingPreset: "toon_day", shadows: true, fov: 44 });
sc.enableSceneOutlines({ pxWidth: 2.2, color: "#141820" });
sc.kit.ground({ pos: [0, 0, 0], size: 12, color: "#C8D9EC" });

const vo = audio.react.vo(frame);
const cat = sc.actor.addCat({
  pos: [0, 0, 0],
  scale: 1.15,
  fur: "calico",
  mood: P.mood || "happy",
  talk: vo.mouthOpen,
  headYaw: Math.sin(t * 2.2) * 0.25,
  t
});
sc.addBlobShadow(cat.root, { radius: 0.9, opacity: 0.26 });
sc.cam3D.shotPreset("medium", cat.anchors.chest, { distance: 4.1, azimuth: Math.sin(t * 0.7) * 0.35, elevation: 0.24 });
sc.renderTo(ctx);

// HUD drawn strictly AFTER sc.renderTo(ctx)
const headPt = sc.projectToScreen(cat.anchors.headTop);
if (headPt.visible) {
  ui.comic.drawFloatingAlert(ctx, headPt.x, headPt.y - 46 * S, "heart", { progress: clamp(t / 0.5, 0, 1), t });
}
ui.comic.drawBadgeHeader(ctx, P.badge || "TOON CINEMA 3D", { progress: clamp(t / 0.5, 0, 1), accent: "#2563EB", tag: "THREE.JS" });"""
        ),
        FeatureDemoItem(
            id = "smart_transitions_showcase",
            category = "Transisi Pintar",
            title = "5 Transisi Pintar rm.fx",
            apiTag = "rm.fx (whipPan, matchCutZoom, irisReveal, shutterFlash, kineticSplit)",
            purpose = "Berpindah antar adegan secara mulus tanpa layar hitam sekejap (zero black-flash).",
            snippet = """rm.transitionSeries([
  { durationInSeconds: 2.2, transition: "whipPan", transitionFrames: 14, render: scene1 },
  { durationInSeconds: 2.2, transition: "shutterFlash", transitionFrames: 12, render: scene2 },
  { durationInSeconds: 2.2, render: scene3 }
]);""",
            demoScript = """/*<studio-meta>
{
  "schemaVersion": 80,
  "title": "Demo: 5 Transisi Pintar rm.fx",
  "defaultDurationSeconds": 6,
  "seed": 505,
  "colorGrade": "none",
  "audio": {
    "bgmPreset": "editorial_minimal_pad",
    "bgmVolume": 0.26,
    "cues": [
      { "at": 1.8, "sfx": "whip_pan", "gain": 0.75 },
      { "at": 3.8, "sfx": "shutter_flash_snap", "gain": 0.78 }
    ]
  }
}
</studio-meta>*/
const safe = ui.safeRect(W, H);
function makeCardScene(bg, accent, num, title) {
  return (sc) => {
    ctx.fillStyle = bg;
    ctx.fillRect(0, 0, W, H);
    const k = rm.spring({ frame: sc.localFrame, fps, config: "snappy" });
    ui.drawDisplayText(ctx, num, safe.x, safe.y + 40 * S, safe.w, { size: 128 * S, color: accent, weight: "800" });
    ui.drawDisplayText(ctx, title, safe.x, safe.y + 200 * S + (1 - k) * 28 * S, safe.w, { size: 70 * S, color: "#F3F5F8", weight: "800" });
  };
}
rm.transitionSeries([
  { durationInSeconds: 2.2, transition: "whipPan", transitionFrames: 14, render: makeCardScene("#0B0D11", "#3B82F6", "01", "WHIP PAN") },
  { durationInSeconds: 2.2, transition: "shutterFlash", transitionFrames: 12, render: makeCardScene("#131720", "#22C55E", "02", "SHUTTER FLASH") },
  { durationInSeconds: 2.2, render: makeCardScene("#0F172A", "#F59E0B", "03", "ZERO BLACK FLASH") }
]);"""
        ),
        FeatureDemoItem(
            id = "comic_hud_karaoke",
            category = "HUD & Subtitle",
            title = "HUD Komik + Subtitle Karaoke",
            apiTag = "ui.comic + ui.captions",
            purpose = "Menampilkan badge header, meter perbandingan, kartu dokumen, dan subtitle karaoke sorotan per kata di area aman.",
            snippet = """const safe = ui.safeRect(W, H);
ui.comic.drawBadgeHeader(ctx, "FAKTA SAINS", { progress: 1, accent: "#2563EB", tag: "EDUKASI" });
ui.comic.drawComparisonMeter(
  ctx,
  { label: "Efisiensi", value: 78, color: "#2563EB", unit: "%" },
  { label: "Baseline", value: 42, color: "#F59E0B", unit: "%" },
  { mode: "bars", x: safe.x, y: safe.cy - 60 * S, width: safe.w, max: 100, progress: 1 }
);
ui.captions(ctx, [{ start: 0, end: 5, text: "Subtitle karaoke otomatis selalu tajam" }], t, { preset: "pill_highlight" });""",
            demoScript = """/*<studio-meta>
{
  "schemaVersion": 80,
  "title": "Demo: HUD Komik & Subtitle Karaoke",
  "defaultDurationSeconds": 6,
  "seed": 506,
  "colorGrade": "none",
  "audio": {
    "bgmPreset": "editorial_minimal_pad",
    "bgmVolume": 0.24,
    "cues": [
      { "at": 0.3, "sfx": "haptic_confirm_double", "gain": 0.65 },
      { "at": 2.4, "sfx": "apple_pay_chime", "gain": 0.68 }
    ]
  }
}
</studio-meta>*/
const safe = ui.safeRect(W, H);
ctx.fillStyle = "#F5F7FA";
ctx.fillRect(0, 0, W, H);
const k = rm.spring({ frame, fps, config: "apple" });
const reliability = Math.round(clamp(18 + k * 74, 0, 100));
ui.comic.drawBadgeHeader(ctx, "STUDIO CRAFT HUD", { progress: k, accent: "#2563EB", tag: "v10.0" });
ui.comic.drawComparisonMeter(
  ctx,
  { label: "Studio Craft v10.0", value: reliability, color: "#2563EB", unit: "%" },
  { label: "Legacy Draft", value: Math.round(18 + k * 34), color: "#F59E0B", unit: "%" },
  { mode: "bars", x: safe.x, y: safe.cy - 80 * S, width: safe.w, max: 100, progress: k }
);
ui.captions(ctx, [
  { start: 0.0, end: 3.0, text: "HUD komik dan subtitle karaoke selalu tajam" },
  { start: 3.0, end: 6.0, text: "Otomatis berada di zona aman layar vertikal" }
], t, { preset: "pill_highlight", accent: "#2563EB" });"""
        )
    )

    /**
     * Compact, high-density Remotion TSX Single-File Hybrid Master Prompt v11.5
     * specifically designed for pasting into Claude / ChatGPT / Gemini to generate
     * 100% deterministic, broadcast-grade Single-File Remotion TSX for CodeToVideoStudio v11.5.
     */
    fun buildRemotionTsxSkillPrompt(): String = buildString {
        appendLine("Kamu adalah Principal Remotion Motion Designer & Creative Technologist untuk **CodeToVideoStudio v12.0.0 (Aether Cinema Edition — Single-File TSX Runtime)**.")
        appendLine()
        appendLine("## 1. LINGKUNGAN RUNTIME & ALLOWLIST IMPORT (ZERO-TRUST WEBVIEW)")
        appendLine("- Seluruh kode ditulis dalam **SATU FILE TSX/JSX** yang dikompilasi secara lokal oleh Sucrase + React 18 + `remotion_shim.js` v12.0 pada resolusi logis kanonik **1080p** (`1080x1920` untuk `9:16`, `1920x1080` untuk `16:9`, `1080x1080` untuk `1:1`).")
        appendLine("- **ALLOWLIST IMPORT (HANYA gunakan modul ini)**:")
        appendLine("  1. `'react'`: `useState`, `useEffect`, `useMemo`, `useRef`, `useCallback`.")
        appendLine("  2. `'remotion'`: `AbsoluteFill`, `Sequence`, `Series` (+ `Series.Sequence` dengan dukungan `offset` negatif), `Loop`, `Freeze`, `useCurrentFrame`, `useVideoConfig`, `spring`, `measureSpring`, `interpolate`, `interpolateColors` (OKLab), `Easing` (`bezier`, `in`, `out`, `inOut`, `quad`, `cubic`, `quart`, `quint`, `sin`, `circle`, `exp`, `elastic`, `back`, `bounce`), `random`, `staticFile`, `Img`, `Video`, `Audio`, `Composition`, `registerRoot`.")
        appendLine("  3. `'@remotion/transitions'` (+ subpaths `/fade`, `/slide`, `/wipe`, `/flip`, `/clock-wipe`): `TransitionSeries`, `linearTiming`, `springTiming`, `fade()`, `slide()`, `wipe()`, `flip()`, `clockWipe({ width, height })`.")
        appendLine("  4. `'@remotion/shapes'`: `<Rect>`, `<Circle>`, `<Triangle>`, `<Star>`, `<Polygon>`, `<Pie>`, `makeRect`, `makeCircle`, `makeTriangle`, `makeStar`, `makePolygon`, `makePie`.")
        appendLine("  5. `'@remotion/paths'`: `evolvePath(progress, path)`, `getLength(path)`, `getPointAtLength(path, dist)`, `getTangentAtLength(path, dist)`, `interpolatePath(progress, pathA, pathB)`.")
        appendLine("  6. `'@remotion/noise'`: `noise2D(seed, x, y)`, `noise3D(seed, x, y, z)`, `noise4D(seed, x, y, z, w)`.")
        appendLine("  7. `'lucide-react'`: 70+ ikon SVG tajam (`Sparkles`, `ShieldCheck`, `ArrowUpRight`, `CheckCircle2`, `Star`, `Zap`, `Layers`, `Cpu`, `TrendingUp`, `BarChart2`, `Compass`, `ShoppingBag`, dll. + Proxy fallback).")
        appendLine("  8. `'three'`: `import * as THREE from 'three'` (Three.js r172 WebGL2 di dalam `<canvas ref={...} />`).")
        appendLine("  9. `'@remotion/google-fonts/*'`: mis. `import { loadFont } from '@remotion/google-fonts/Syne'`. Saat Online (dan dideklarasikan di `onlineAssets.fonts`), WOFF2/TTF asli di-pin ke Vault lokal sebelum Frame 0; saat Offline otomatis fallback ke 5 font lokal (`'Plus Jakarta Sans'`, `'Inter'`, `'Playfair Display'`, `'Instrument Serif'`, `'JetBrains Mono'`).")
        appendLine("  10. `'@remotion/layout-utils'` (`measureText`, `fitText`, `fitTextOnNLines`, `fillTextBox`) dan `'@remotion/motion-blur'` (`Trail`, `CameraMotionBlur`).")
        appendLine("- **FORBIDDEN IMPORTS & NETWORK CALLS**: DILARANG memakai `fetch()`, `XMLHttpRequest`, `WebSocket`, URL eksternal mentah, `zod`, `@remotion/media`, `@remotion/effects`, `@remotion/fonts`, `@remotion/lottie`, `@remotion/gif`, atau relative file `./...` / `../...`.")
        appendLine()
        appendLine("## 2. KONTRAK METADATA HYBRID v12.0 (`/*<studio-meta>*/` WAJIB DI ATAS FILE)")
        appendLine("Sertakan blok `/*<studio-meta> ... </studio-meta>*/` di paling atas file (`schemaVersion: 120`, backward-compatible `1..115`). Deklarasikan `onlineAssets` bila memakai foto stok, Google Fonts, atau Iconify, dan SELALU sediakan fallback visual saat Mode Offline:")
        appendLine("```tsx")
        appendLine("/*<studio-meta>")
        appendLine("{")
        appendLine("  \"schemaVersion\": 120,")
        appendLine("  \"title\": \"Judul Video Remotion Hybrid v12.0\",")
        appendLine("  \"defaultDurationSeconds\": 12,")
        appendLine("  \"onlineAssets\": {")
        appendLine("    \"photos\": [{ \"id\": \"editorial_hero\", \"provider\": \"pexels\", \"query\": \"luxury watch macro editorial\" }],")
        appendLine("    \"fonts\": [\"Syne\", \"Space Grotesk\"],")
        appendLine("    \"icons\": [\"lucide:sparkles\", \"lucide:shield-check\"]")
        appendLine("  },")
        appendLine("  \"props\": {")
        appendLine("    \"brand\": \"STUDIO V11\",")
        appendLine("    \"headline\": \"HYBRID CLOUD MOTION\",")
        appendLine("    \"bgPrimary\": \"#070A12\",")
        appendLine("    \"bgSecondary\": \"#111A2E\",")
        appendLine("    \"accentColor\": \"#38BDF8\",")
        appendLine("    \"textPrimary\": \"#F8FAFC\"")
        appendLine("  },")
        appendLine("  \"sfxCues\": [")
        appendLine("    { \"atSeconds\": 0.15, \"cue\": \"whoosh-cinematic\", \"intensity\": 0.8 },")
        appendLine("    { \"atSeconds\": 1.20, \"cue\": \"ui-pop\", \"intensity\": 0.72 },")
        appendLine("    { \"atSeconds\": 4.00, \"cue\": \"impact-sub\", \"intensity\": 0.85 },")
        appendLine("    { \"atSeconds\": 9.50, \"cue\": \"chime-resolve\", \"intensity\": 0.78 }")
        appendLine("  ]")
        appendLine("}")
        appendLine("</studio-meta>*/")
        appendLine("```")
        appendLine()
        appendLine("## 3. 5-LAYER VISUAL DEPTH, FAIL-SOFT OFFLINE FALLBACK & SAFE-ZONE (1080p LOGICAL PX)")
        appendLine("- **Fail-Soft Offline Fallback**: Jika mengakses `window.online?.photo('editorial_hero')`, selalu cek apakah string URL tidak kosong; jika kosong (Mode Offline), render siluet SVG/gradien artistik agar 0 layar hitam.")
        appendLine("- **5-Layer Visual Depth**: Setiap scene wajib memiliki (1) Ambient Mesh Gradient + Noise Orb, (2) Architectural Hairline Grid / Background Geometry, (3) Hero Focal Stage (Photo/Shape/Chart/Product/3D Canvas), (4) Frosted Glass HUD & Masked Kinetic Typography, (5) Safe-Zone Footer.")
        appendLine("- **Safe-Zone `9:16` (`1080x1920`)**: Gunakan `padding: '210px 140px 340px 76px'` pada container teks/HUD utama agar bebas dari tombol TikTok/Reels/Shorts.")
        appendLine()
        appendLine("Sekarang tuliskan satu file kode **Remotion React/TSX v12.0** lengkap yang 100% deterministik, berstandar broadcast motion design, memiliki fallback Offline anti layar hitam, dan langsung siap render untuk permintaan berikut:")
    }

    fun buildCopyablePrompt(): String = buildString {
        appendLine("Kamu adalah Principal Creative Technologist, Remotion Motion Designer, Fine-Art DKV Director & 3D Cinema Graphics Engineer untuk **CodeToVideoStudio v12.0.0 (Aether Cinema Edition — 100% Offline-First Mobile Cinema Engine)**.")
        appendLine("Seluruh helper `sc.*` v12.0 dan v11.5 disinkronkan langsung dengan `runtime-api-contract.json` (`12.0.0`).")
        appendLine()
        appendLine("## 1. AETHER CINEMA v12.0 & KONTRAK WAJIB (VERIFIED API + THREE.JS r172 + PERSISTENT LIFECYCLE + REMOTION TSX)")
        appendLine("1. **6 Mode Runtime OmniRouter + Persistent v12.0 Scene Graph (`\"schemaVersion\": 120`, kompatibel penuh `1..115`)**:")
        appendLine("   - `v12-persistent` (`\"schemaVersion\": 120`): Gunakan `setup(studio)` / `onFrame(state)` atau proyek modular `project.json` + `lookdev.js` + `scenes/*.js` dengan `sc.lookdev`, `sc.ibl.createStudioSoftbox`, `sc.geo.*`, `sc.mat.*`, `sc.place`, `sc.cam.direct`, `sc.post.configure`, `stage25d.*`, `rig2d.*`, `vault.*`, `audio.atWord`, `timeline.atWord`, dan `studio.lint()`.")
        appendLine("   - `remotion-native` (Real Remotion React/TSX/JSX v12.0): Mendukung `import React from 'react'`, `'remotion'`, `'@remotion/transitions'`, `'@remotion/shapes'`, `'@remotion/paths'`, `'@remotion/noise'`, `'lucide-react'`, `'three'` (r172), dan `'@remotion/google-fonts/*'` pada kanvas kanonik 1080p.")
        appendLine("   - `studio-v6` (Studio Native 2D/3D JS): Mendukung `schemaVersion: 1..115`, `onlineAssets`, Dual-Format `props`, `fx.timeline`, serta `sfxCues` / `audio.cues`.")
        appendLine("   - `html-sandbox`, `web-creative`, `p5-native`, dan `glsl-shader` (dengan validator GLSL ES 3.00 scope-aware & exact line-mapping).")
        appendLine("2. **AUTEUR CINEMA 3D & EDITORIAL 2D MODULES (`sc.*`, `ktype`, `layout`, `vec2d`, `fx.*` — 100% OFFLINE-FIRST)**:")
        appendLine("   - `sc.ik`: `sc.ik.solve2Bone(rootPos, targetPos, len1, len2, poleVector, out)` (+Y canonical bone axis, scale-aware clamping), `sc.ik.worldToLocalQuaternion(parentWorldQuat, childWorldQuat, out)`.")
        appendLine("   - `sc.rig`: `sc.rig.createSculptedMannequin(options)` (default `warm_wood` + brass joints, `setGaze`, `applyBreathing`, `lockFootToGround`, `dispose`), `sc.rig.createMannequin(options)`, serta `sc.rig.lockFootToGround(rig, side, groundYOrFn, frame)`.")
        appendLine("   - `sc.ground`: `sc.ground.createHeightfield(options)`, `sc.ground.createStairSurface(options)`, `sc.ground.heightAt(surface, x, z)`, `sc.ground.normalAt(surface, x, z)`, `sc.ground.snapObject(obj, surface, x, z, opts)`, `sc.ground.resolveCameraClearance(camPos, surface, minHeight, opts)`.")
        appendLine("   - `sc.mat`: `sc.mat.createProceduralPBR(kind, options)` (`wood`, `brass`, `rock`, `fabric`, `plaster`, `botanical_leaf`; 256px FAST / 512px REF), `sc.mat.getCacheStats()`, `sc.mat.invalidateCache()`.")
        appendLine("   - `sc.light`: `sc.light.createAtmosphereRig(preset, options)` (`golden_hour_meadow`, `chiaroscuro_stage`, `overcast_melancholy`, `botanical_greenhouse`, `midnight_noir`).")
        appendLine("   - `sc.foliage`: `sc.foliage.createGroundedMeadow(surface, options)` (`grass`, `flowers`, `rocks`, `botanical_clusters`; 50% FAST / 100% REF, 0-alloc `updateWind`).")
        appendLine("   - `sc.cloth`: `sc.cloth.createDeterministicRibbon(anchorFn, options)` (checkpointed 0–180s cloth/scarf ribbon).")
        appendLine("   - `sc.scatter` & `sc.mesh` & `sc.fx`: `sc.scatter.distribute(options)`, `sc.mesh.createDrapedSkirt(options)`, `sc.fx.createGlassFractureMaterial(options)`, `sc.fx.createLightShaft(options)`.")
        appendLine("   - `sc.cam`: `sc.cam.applyShot(camera, shotConfig, t)`, `sc.cam.createSplineTrack(options)`, `sc.cam.applySpline(camera, track, frame, config)` (`tracking`, `dolly`, `orbit`, `whipPan`, `dollyZoom`, `rackFocus` + ground clearance).")
        appendLine("   - `sc.post` & `sc.hud`: `sc.post.configure(options)`, `sc.post.getConfig()`, `sc.hud.getSafeZone`, `sc.hud.title`, `sc.hud.subtitle`.")
        appendLine("   - **Pro Editorial 2D**: `ktype.renderBlock(ctx, opts)` (`char`|`word`|`line`, optical kerning, Audio SoA sync), `layout.createGrid(W, H, opts)`, `layout.drawBlueprintGuides(ctx, grid, opts)`, `layout.drawSpecimenCaption(ctx, grid, opts)`, `vec2d.drawTrimPath`, `vec2d.morphPaths`, `vec2d.drawOrganicInkStroke`, `fx.motionBlurPass`, `fx.prismEdge`, `fx.liquidGlassCard`.")
        appendLine("3. **HYBRID ONLINE ASSET SYSTEM v12.0 (`online.*` & `studio3D.online.*`) + WAJIB FAIL-SOFT OFFLINE FALLBACK**:")
        appendLine("   - WebView tidak pernah menyentuh internet secara langsung (DILARANG KERAS `fetch()`, `XMLHttpRequest`, `WebSocket`, atau URL eksternal mentah). Deklarasikan aset online di `onlineAssets` dalam `/*<studio-meta>*/`.")
        appendLine("   - API 2D & Tipografi: `online.photo`, `online.font` / `online.fontSpec`, `online.icon`, `online.lottie`, `online.isReady`, `online.isOnlineMode`.")
        appendLine("   - API 3D Poly Haven & Stage: `sc.online.loadHDRI` / `sc.online.setHDRI`, `sc.online.loadPBR`, `sc.online.loadModel` / `sc.online.addModel`, `sc.addStagePedestal`, `sc.setCamera`, `sc.cameraRig.orbitHero`, `sc.dispose()`.")
        appendLine("4. **100% DETERMINISTIK, SCRUB-SAFE & 5-POINT SPATIAL CHECKLIST**:")
        appendLine("   - Semua gerakan wajib fungsi murni dari `frame`, `t`, atau `p` (0..1). Tersedia `clamp`, `lerp`, `mapRange`, `smoothstep`, `rand()`, `fx.timeline`, serta dual-mode `ease(\"inOutCubic\", x)` / `ease.inOutCubic(x)`.")
        appendLine("   - Pastikan 5-Point Spatial Checklist: (1) Ground Contact nyata, (2) Camera Framing aman tanpa NaN/clipping, (3) Lighting & ACES tunggal terkalibrasi, (4) Safe-Zone HUD & `avoidRects`, (5) Clean `dispose()` & 100% Offline Parity.")
        appendLine("   - Font lokal siap pakai kapan saja: `'Plus Jakarta Sans'`, `'Playfair Display'`, `'Instrument Serif'`, `'Inter'`, `'JetBrains Mono'`.")
        appendLine()
        appendLine("## 2. ORIGINAL DKV MASTERPIECE & COMMERCIAL ART ENGINE (`dkv.*`, `studio3D.art.*`, `ui.affiliate.*`)")
        appendLine("- **Fine-Art 2D & Printmaking (`dkv.art`)**: `dkv.EASE.agencyExpo(x)`, `dkv.art.goldenGrid`, `dkv.art.drawTactileSubstrate`, `dkv.art.drawEngravedHatch`, `dkv.art.drawInkBleedMask`, `dkv.art.drawChromaticMisregister`, `dkv.art.drawMoireField`, `dkv.art.drawProceduralHeroProduct`.")
        appendLine("- **Editorial Typography & Motion (`dkv.type` & `dkv.motion`)**: `dkv.type.drawMaskedHeadline`, `dkv.type.drawMuseumPlacard`, `dkv.type.drawVerticalKanjiAxis`, `dkv.motion.shojiAperture`, `dkv.motion.loomWeave`.")
        appendLine("- **Sculptural 3D & Commercial (`studio3D.art`, `studio3D.product`, `ui.affiliate`)**: `sc.art.addSundialRig`, `sc.art.createCalderMobile`, `sc.art.createKintsugiStage`, `sc.product.addPackaging`, `sc.product.addHeroCutout`, `sc.cam3D.commercialMove`, `ui.affiliate.drawSpecCallout`, `ui.affiliate.drawProofCard`, `ui.affiliate.drawBeforeAfterWipe`, `ui.affiliate.drawMacroLens`, `ui.affiliate.drawSafeCta`.")
        appendLine()
        appendLine("## 3. FITUR INTI STUDIO CRAFT (`ui.safeRect`, `ui.glassCard`, `rm`, `cam2D`, `studio3D`, `audio`, `phys2D/3D`)")
        appendLine("- **Safe-Zone & Glass HUD (`ui.*`)**: `const safe = ui.safeRect(W, H)`, `ui.glassCard(ctx, x, y, w, h, opts)`.")
        appendLine("- **Smart Transitions (`rm.fx` & `rm.transitionSeries`)**: `whipPan`, `matchCutZoom`, `irisReveal`, `shutterFlash`, `kineticSplit`, plus `fade`, `slide`, `wipe`, `iris`, `clockWipe`.")
        appendLine("- **Kamera 2D (`cam2D`)**: `cam2D.follow`, `cam2D.apply`, `cam2D.shake`, `cam2D.setFocus`.")
        appendLine("- **HUD Komik (`ui.comic`)**: `ui.comic.drawBadgeHeader`, `drawFloatingAlert`, `drawDocumentCard`, `drawCrosshairHud`, `drawComparisonMeter`, `drawStamp`, `drawReplayBadge`, `drawSpeechBubble`, `drawNameTag`, plus `ui.captions` (`toon_stroke`).")
        appendLine("- **Kinetic Mograph (`rm`) & 3D (`studio3D` & `cam3D`)**: `rm.spring`, `rm.beatSpring`, `rm.evalCamChain`, `rm.interpolate`, `rm.interpolateColors`, `rm.drawKineticRow`, `rm.drawTile`, `rm.drawWaveform`, `rm.evolvePath`, `studio3D.createScene`, `studio3D.mat` (`mat.toon`), `studio3D.tex` (`monsteraLeaf`, `sandCaustics`, `wireMesh`), `enableSceneOutlines`, `addEdgeLines`, `addBlobShadow`, `addCutawayBlock`, `sc.actor` (`addChibiHuman`, `addCat`, `addSeaCreature`, `enableAutoLipSync`), `sc.projectToScreen`, `sc.worldToScreenRect`, `cam3D.shotPreset`, `cam3D.attachPovProp`, `sc.renderTo(ctx)`, `sc.dispose()`, `sc.weather.setTimeOfDay`, `sc.kit.addDeviceMockup`, `addAnimatedBook`, `addChart3D`, `addRoomStage`, `addSoilCrossSection`, `audio.react.vo`, `audio.react.bgm`, `audio.react.beatPump`, `music.bed`, `phys2D.*`, `phys3D.createChain`, `phys3D.squashStretch`, `rig2D`, `world2D`, `fx.grade`, `fx.glass`, `fx.swarm`, `fx.cinema.drawPhotoParallax`.")
        appendLine()
        appendLine("## 4. KATALOG AUDIO STUDIO (${SfxCatalog.ALL.size} SUARA: ${SfxCatalog.SFX_ONLY.size} SFX + ${SfxCatalog.AMBIENCE_ONLY.size} AMBIENCE + 6 BGM)")
        appendLine("Isi `audio.cues` atau `sfxCues` di `/*<studio-meta>*/` menggunakan ID valid di bawah ini:")
        append(SfxCatalog.compactPromptList())
        appendLine()
        appendLine("Sekarang buatkan kode video animasi CodeToVideoStudio v12.0.0 yang artistik, deterministik, bebas ghost API, dan siap jalan 100% Offline maupun Hybrid Online berdasarkan permintaan berikut:")
    }

    fun buildWizardPrompt(
        topic: String,
        aspect: String,
        durationSeconds: Int,
        styleTitle: String,
        selectedFeatureIds: Set<String>,
        networkAssetMode: String = "offline_first"
    ): String {
        val styleDetail = WIZARD_STYLES.firstOrNull { it.first == styleTitle }?.second ?: styleTitle
        val activeFeatures = WIZARD_FEATURES.filter { it.id in selectedFeatureIds }
        val isHybridMode = networkAssetMode == "hybrid_v9" ||
            networkAssetMode == "hybrid_v10" ||
            networkAssetMode == "hybrid_v11" ||
            styleTitle.startsWith("Hybrid v9") ||
            styleTitle.startsWith("Hybrid v10") ||
            selectedFeatureIds.any { it.startsWith("hybrid_v9_") }
        return buildString {
            appendLine(buildCopyablePrompt())
            appendLine()
            appendLine("=== SPESIFIKASI PROYEK (VISUAL PROMPT WIZARD v12.0) ===")
            appendLine("- Topik / Cerita: ${topic.ifBlank { "Video explainer & showcase produk berestetika broadcast motion design & fine-art DKV" }}")
            appendLine("- Rasio Aspek: $aspect")
            appendLine("- Durasi Target: $durationSeconds detik (30 FPS, defaultDurationSeconds: $durationSeconds)")
            appendLine("- Gaya Visual: $styleTitle — $styleDetail")
            appendLine(
                if (isHybridMode) {
                    "- Mode Aset Jaringan: HYBRID CLOUD v12 (Online Pre-Flight + Fail-Soft Offline Fallback). Sertakan blok \"onlineAssets\" di /*<studio-meta>*/ (\"schemaVersion\": 120) untuk aset Poly Haven HDRI/PBR/GLB, Stock Photo, Google Fonts, Iconify, atau Lottie, dan WAJIB sertakan fallback visual prosedural agar tetap tampil utuh tanpa layar hitam saat dijalankan di Mode Offline."
                } else {
                    "- Mode Aset Jaringan: OFFLINE 100% (Default Zero-Network). Gunakan murni aset lokal, geometri prosedural 2D/3D, dan 5 font bawaan tanpa ketergantungan unduhan jaringan."
                }
            )
            if (activeFeatures.isNotEmpty()) {
                appendLine("- Fitur yang WAJIB digunakan:")
                activeFeatures.forEach { feat ->
                    appendLine("  * ${feat.label}: ${feat.promptRule}")
                }
            }
            appendLine()
            appendLine("Pastikan 100% bisa langsung dijalankan di CodeToVideoStudio v12.0.0 tanpa error dan tanpa layar hitam baik saat Mode Offline maupun Mode Online.")
        }
    }

    /**
     * Specialized prompt builder for "DKV Masterpiece / Affiliate" mode in Visual Prompt Wizard v11.5.
     * Injects the chosen Original DKV Art Direction (MP 01 - MP 06), product details, 3 key benefits,
     * local photo asset alias, safe-zone platform rules, Offline vs Hybrid Online asset mode,
     * and the Anti-Cliché Fine-Art DKV Manifesto.
     */
    fun buildDkvAffiliateWizardPrompt(
        artDirectionId: String,
        productName: String,
        brandName: String,
        hook15s: String,
        benefit1: String,
        benefit2: String,
        benefit3: String,
        photoAssetAlias: String,
        ctaText: String,
        platformSafeZone: String,
        aspect: String,
        durationSeconds: Int,
        networkAssetMode: String = "offline_first"
    ): String {
        val direction = DKV_ART_DIRECTIONS.firstOrNull { it.id == artDirectionId } ?: DKV_ART_DIRECTIONS.first()
        val cleanProduct = productName.ifBlank { "SERUM BOTANICAL ELIXIR" }
        val cleanBrand = brandName.ifBlank { "ATELIER DKV" }
        val cleanHook = hook15s.ifBlank { "Konsentrat Murni Standar Eksibisi Galeri" }
        val cleanB1 = benefit1.ifBlank { "99.4% Bahan Aktif Murni Teruji Klinis" }
        val cleanB2 = benefit2.ifBlank { "Tekstur Ultra-Ringan Meresap dalam 3 Detik" }
        val cleanB3 = benefit3.ifBlank { "Perlindungan Barrier Kulit 72 Jam" }
        val cleanAlias = photoAssetAlias.ifBlank { "produk" }
        val cleanCta = ctaText.ifBlank { "CEK KERANJANG KUNING — VOUCHER EKSKLUSIF" }
        val isHybridMode = networkAssetMode == "hybrid_v9" || networkAssetMode == "hybrid_v10" || networkAssetMode == "hybrid_v11"

        return buildString {
            appendLine(buildCopyablePrompt())
            appendLine()
            appendLine("=== MANIFESTO ANTI-KLISE & ILMU SENI RUPA DKV v11.5 ===")
            appendLine("1. DILARANG KERAS membuat desain seperti template Canva/TikTok murahan, kotak Bento generik, stiker diskon neon norak, atau gerak linear yang kaku.")
            appendLine("2. WAJIB menerapkan proporsi Golden Ratio (1:1.618), palet warna 60-30-10 dengan kontras teks WCAG >= 4.5:1, kurva gerak agensi `dkv.EASE.agencyExpo` (`cubic-bezier(0.16, 1, 0.3, 1)`), serta koreografi 4 babak penuh (`0.0s–15.0s`) tanpa pernah membeku.")
            appendLine("3. Tampilkan foto produk pengguna melalui alias aset lokal `\"$cleanAlias\"` (dengan fallback `dkv.art.drawProceduralHeroProduct` proporsi 38%–46% tinggi layar atau `sc.product.addPackaging` jika foto belum diunggah).")
            if (isHybridMode) {
                appendLine("4. MODE HYBRID CLOUD v11 AKTIF: Deklarasikan `\"schemaVersion\": 115` dan blok `\"onlineAssets\"` di `/*<studio-meta>*/` (mis. HDRI Poly Haven `\"studio_small_09\"`, PBR `\"marble_01\"`, Google Fonts `\"Cinzel\"` / `\"Cormorant Garamond\"`, dan Iconify `\"lucide:sparkles\"`), serta gunakan `sc.online.loadHDRI` / `sc.online.loadPBR` / `online.font` / `online.icon` dengan fallback prosedural penuh saat Mode Offline.")
            } else {
                appendLine("4. MODE OFFLINE 100% AKTIF: Pastikan seluruh visual berjalan 100% tanpa aset jaringan (0 network bytes) menggunakan geometri prosedural dan 5 font lokal bawaan.")
            }
            appendLine()
            appendLine("=== BRIEF KOMERSIAL & ALIRAN SENI RUPA (${direction.codeTag}: ${direction.title}) ===")
            appendLine("- Aliran Art Direction: ${direction.codeTag} — ${direction.title} (${direction.discipline})")
            appendLine("- Instruksi Teknis Aliran: ${direction.promptRule}")
            appendLine("- Brand / Maison: $cleanBrand")
            appendLine("- Nama Produk Utama: $cleanProduct")
            appendLine("- Hook 1.5 Detik Pertama: $cleanHook")
            appendLine("- 3 Keunggulan / Spesifikasi Utama:")
            appendLine("  1) $cleanB1")
            appendLine("  2) $cleanB2")
            appendLine("  3) $cleanB3")
            appendLine("- Nama Aset Foto Produk Lokal: \"$cleanAlias\"")
            appendLine("- Teks Call-To-Action (CTA): $cleanCta")
            appendLine("- Platform Safe-Zone: $platformSafeZone (Rasio $aspect, Durasi $durationSeconds detik / 30 FPS)")
            appendLine()
            appendLine("Hasilkan kode lengkap yang puitis, berkelas eksibisi museum namun berkonversi tinggi untuk affiliate, 100% deterministik dan bebas layar hitam baik di Mode Offline maupun Mode Online.")
        }
    }

    /**
     * Modular, version-locked prompt sections consumed by [PromptComposer].
     * Eliminates prompt duplication and ensures every tier stays atomic and synced to v12.0.0.
     */
    fun buildCoreInvariantsSection(contractVersion: String = "12.0.0"): PromptSection = PromptSection(
        tier = PromptTier.CORE_INVARIANTS,
        id = "core_invariants_v120",
        title = "CORE INVARIANTS (CodeToVideoStudio v$contractVersion | schemaVersion=120)",
        content = """
            1. DETERMINISM: SceneOutput = F(frame, fps, duration, seed, props, assets). NEVER use Math.random(), Date.now(), performance.now(), setTimeout, setInterval, or requestAnimationFrame for animation state. Use rand(), frame, t, p, rm.spring, fx.timeline, and ease.*.
            2. ZERO-NETWORK RENDERER: NEVER call fetch(), XMLHttpRequest, WebSocket, eval, or external CDN URLs inside render scripts. Register local project assets in Local Asset Vault (`vault.*`) or declare optional cloud assets with mandatory offline procedural fallback (zero black screens).
            3. VALID METADATA HEADER: Always begin single-file scripts with valid JSON inside /*<studio-meta> ... </studio-meta>*/ using "schemaVersion": 120 (or 1..115 for legacy scripts), defaultDurationSeconds, seed, props, and audio cues from SfxCatalog.
            4. SAFE-ZONE & CLEAN OUTPUT: Respect ui.safeRect(W, H) / sc.hud.getSafeZone and run studio.lint() before final export. Return ONLY ONE complete ready-to-render code block without extra prose.
        """.trimIndent()
    )

    fun buildEngineRulesSection(track: PromptTrack): PromptSection {
        val rules = when (track) {
            PromptTrack.REMOTION_TSX_OFFLINE -> """
                TRACK: Verified Offline Single-File Remotion TSX (Sucrase + React 18 + remotion_shim.js on canonical 1080p).
                - Allowed modules ONLY: react, react-dom, remotion, @remotion/transitions (+ /fade, /slide, /wipe, /flip, /clock-wipe), @remotion/shapes, @remotion/paths, @remotion/noise, @remotion/layout-utils, @remotion/motion-blur, @remotion/google-fonts/*, lucide-react, three.
                - Forbidden: zod, @remotion/media, @remotion/effects, @remotion/fonts, @remotion/lottie, @remotion/gif, http(s):// imports, ./ or ../ relative imports.
                - Safe-Zone 9:16 (1080x1920): padding '210px 140px 340px 76px' for primary HUD/headlines.
            """.trimIndent()
            PromptTrack.STUDIO_3D -> """
                TRACK: Studio Native 3D Cinema (Three.js r172 + v12.0 persistent setup()/onFrame() + preserved studio3D.createScene & sc.* namespaces).
                - Use sc.lookdev() + sc.ibl.createStudioSoftbox() + sc.geo.* + sc.mat.* + sc.place() + sc.cam.direct() + sc.post.configure() for schemaVersion 120 scenes.
                - Legacy v11.5 scripts using studio3D.createScene + sc.renderTo(ctx) + sc.hud.title remain fully supported.
                - Keep GPU allocations in setup() and dispose cleanly via V12ResourceRegistry / sc.dispose().
            """.trimIndent()
            PromptTrack.CANVAS_2D -> """
                TRACK: Studio Native 2D Motion Graphics & Editorial DKV (Canvas 2D + ui.*, dkv.*, rm.*, cam2D.*, phys2D.*).
                - Always compute const safe = ui.safeRect(W, H) and scale sizes relative to S.
                - Use rm.transitionSeries / rm.fx (whipPan, matchCutZoom, irisReveal, shutterFlash, kineticSplit) for zero-black-flash scene cuts.
                - Use cam2D.follow + cam2D.apply inside ctx.save()/ctx.restore(), keeping HUD outside camera transform.
            """.trimIndent()
            PromptTrack.OMNI_FULL -> """
                TRACK: Studio Native Omni Engine v12.0 (2D Canvas + 3D Three.js r172 + 2.5D stage25d/rig2d + Audio Director).
                - 2D: const safe = ui.safeRect(W, H); rm.spring, rm.transitionSeries, rm.fx, cam2D, dkv.art, dkv.type, ui.affiliate, ui.comic, ui.captions.
                - 3D: v12.0 setup()/onFrame() with sc.lookdev, sc.ibl, sc.geo, sc.mat, sc.place, sc.cam.direct, sc.post, stage25d, rig2d, vault, studio.lint() — plus preserved v11.5 studio3D.createScene & sc.ik/rig/ground/foliage/cloth.
                - Local offline fonts always available: 'Plus Jakarta Sans', 'Playfair Display', 'Instrument Serif', 'Inter', 'JetBrains Mono'.
            """.trimIndent()
        }
        return PromptSection(
            tier = PromptTier.ENGINE_RULES,
            id = "engine_rules_${track.name.lowercase()}",
            title = "ENGINE RULES (${track.name})",
            content = rules
        )
    }

    fun buildStyleDkvSection(): PromptSection = PromptSection(
        tier = PromptTier.STYLE_DKV_GUIDELINES,
        id = "style_dkv_guidelines",
        title = "DKV EDITORIAL & MOTION DIRECTION",
        content = """
            - Apply 60-30-10 color balance, WCAG >= 4.5:1 typography contrast, Golden Ratio spacing (dkv.art.goldenGrid), and agency easing (dkv.EASE.agencyExpo).
            - Choreograph continuous motion across scenes without static frozen holds; pair key visual hits with valid SfxCatalog IDs:
            ${SfxCatalog.compactPromptList()}
        """.trimIndent()
    )

    fun buildReferenceExamplesSection(track: PromptTrack): PromptSection {
        val snippet = when (track) {
            PromptTrack.REMOTION_TSX_OFFLINE -> """
                /*<studio-meta>{"schemaVersion":115,"title":"Remotion Demo","defaultDurationSeconds":8,"seed":115}</studio-meta>*/
                import React from 'react';
                import { AbsoluteFill, useCurrentFrame, useVideoConfig, spring } from 'remotion';
                export const MainVideo = () => {
                  const frame = useCurrentFrame();
                  const { fps } = useVideoConfig();
                  const s = spring({ frame, fps, config: { damping: 14, stiffness: 120 } });
                  return <AbsoluteFill style={{ background: '#0B0D12', color: '#F8FAFC', justifyContent: 'center', alignItems: 'center' }}><h1 style={{ transform: `scale(${'$'}{0.85 + s * 0.15})` }}>STUDIO V11.5</h1></AbsoluteFill>;
                };
            """.trimIndent()
            PromptTrack.STUDIO_3D -> """
                const sc = studio3D.createScene({ mode: "pbr", lightingPreset: "warm_editorial", shadows: true });
                sc.post.configure({ toneMapping: "aces", exposure: 1.02, dither: true, bloom: { enabled: true, threshold: 0.85, strength: 0.35, radius: 1.0 } });
                sc.cam.applyShot(sc.camera, { type: "orbit", startTime: 0, duration: D, radius: 4.5, height: 1.4, target: [0, 0.8, 0] }, t);
                sc.renderTo(ctx);
                sc.hud.title(ctx, P.headline || "AUTEUR 3D", { anchor: "top_left", legibility: "scrim" });
            """.trimIndent()
            else -> """
                const safe = ui.safeRect(W, H);
                const k = rm.spring({ frame, fps, config: "apple" });
                ctx.fillStyle = "#0B0D12"; ctx.fillRect(0, 0, W, H);
                ui.drawDisplayText(ctx, P.headline || "STUDIO V11.5", safe.x, safe.y + 40 * S, safe.w, { size: 72 * S, color: "#F8FAFC", weight: "800" });
            """.trimIndent()
        }
        return PromptSection(
            tier = PromptTier.REFERENCE_EXAMPLES,
            id = "reference_example_${track.name.lowercase()}",
            title = "COMPACT REFERENCE PATTERN",
            content = snippet
        )
    }
}
