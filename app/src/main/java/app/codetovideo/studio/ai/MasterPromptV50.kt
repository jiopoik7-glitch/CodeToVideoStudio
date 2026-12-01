package app.codetovideo.studio.ai

import app.codetovideo.studio.core.StudioTemplatesV60
import app.codetovideo.studio.render.SfxCatalog

/**
 * Single source of truth for CodeToVideoStudio v5.0 & v6.0.0 ("Omni-Engine + Original DKV Masterpiece Studio"):
 * - 1-Tap Copy Master Prompt v6.0
 * - Visual Prompt Wizard v6.0 including "DKV Masterpiece / Affiliate" mode (6 Original Art Directions + Commercial Affiliate Brief)
 * - Interactive Feature Explorer demos & copyable snippets for Studio Hub (including MP 01 - MP 06)
 */
object MasterPromptV50 {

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
        )
    )

    val WIZARD_STYLES: List<Pair<String, String>> = listOf(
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
  "schemaVersion": 50,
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
  ctx.fillText("STUDIO CRAFT 5.0", safe.x + 18 * S, safe.y + 21 * S);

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
  "schemaVersion": 50,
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
  "schemaVersion": 50,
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
  "schemaVersion": 50,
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
  "schemaVersion": 50,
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
  "schemaVersion": 50,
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
ui.comic.drawBadgeHeader(ctx, "STUDIO CRAFT HUD", { progress: k, accent: "#2563EB", tag: "v5.0" });
ui.comic.drawComparisonMeter(
  ctx,
  { label: "Studio Craft v5.0", value: reliability, color: "#2563EB", unit: "%" },
  { label: "Legacy Draft", value: Math.round(18 + k * 34), color: "#F59E0B", unit: "%" },
  { mode: "bars", x: safe.x, y: safe.cy - 80 * S, width: safe.w, max: 100, progress: k }
);
ui.captions(ctx, [
  { start: 0.0, end: 3.0, text: "HUD komik dan subtitle karaoke selalu tajam" },
  { start: 3.0, end: 6.0, text: "Otomatis berada di zona aman layar vertikal" }
], t, { preset: "pill_highlight", accent: "#2563EB" });"""
        )
    )

    fun buildCopyablePrompt(): String = buildString {
        appendLine("Kamu adalah Principal Creative Technologist, Fine-Art DKV Director & Motion Graphics Engineer untuk **CodeToVideoStudio v7.0.0 (iOS Liquid Glass Pro, Omni-Engine & Original DKV Masterpiece Studio — 100% Offline Engine)**.")
        appendLine()
        appendLine("## 1. OMNI-ENGINE v7.0 & KONTRAK WAJIB (ANTI-BLACK-SCREEN & 4-ACT CONTINUOUS MOTION)")
        appendLine("1. **6 Mode Runtime OmniRouter (100% Offline + Smart Mode Mismatch Guard)**:")
        appendLine("   - `studio-v6` (Default Studio Native 2D/3D JS): Gunakan `/*<studio-meta> ... </studio-meta>*/` dengan `\"schemaVersion\": 70` (kompatibel penuh dengan 60/50/40/30/21/11).")
        appendLine("   - `remotion-native` (Real Remotion React/TSX/JSX): Mendukung `import React from 'react'`, `import { AbsoluteFill, Sequence, Series, Loop, Freeze, Img, useCurrentFrame, useVideoConfig, spring, interpolate, interpolateColors, Easing, random, staticFile, Composition, registerRoot } from 'remotion'`, `'@remotion/transitions'`, `'@remotion/shapes'`, `'@remotion/paths'`, `'@remotion/noise'`, `'lucide-react'` (Proxy SVG penuh), `'@remotion/google-fonts/*'`, serta Tailwind CSS offline.")
        appendLine("   - `html-sandbox` (HTML/CSS/SVG/Tailwind), `web-creative` (Vanilla Three.js / Canvas / GSAP), `p5-native` (p5.js deterministik), dan `glsl-shader` (Shadertoy `mainImage(out vec4, in vec2)`).")
        appendLine("2. **Lexical Scope Isolation**: Helper bawaan (`clamp`, `lerp`, `mix`, `smoothstep`, `ease`, `random`, `spring`, `interpolate`, `bezier`) sudah terisolasi di outer scope — deklarasi lokal tidak akan pernah bentrok.")
        appendLine("3. **100% DETERMINISTIK, SCRUB-SAFE & 4-ACT CONTINUOUS CHOREOGRAPHY (0.0s–15.0s)**:")
        appendLine("   - Semua gerakan wajib merupakan fungsi murni dari `frame`, `t`, atau `p` (0..1). DILARANG memakai URL CDN eksternal (`http://` / `https://`) karena render berjalan 100% offline.")
        appendLine("   - **DILARANG KERAS** membuat animasi membeku/diam setelah detik ke-4! Wajib menerapkan **4-Act Continuous Choreography**:")
        appendLine("     * **Act 1 (`0.0s–3.5s`)**: Hook & Reveal Puitis.")
        appendLine("     * **Act 2 (`3.5s–7.5s`)**: Callout Spesifikasi #1 & #2 + Orbit Kamera / Macro Sweep.")
        appendLine("     * **Act 3 (`7.5s–11.5s`)**: Callout Spesifikasi #3 & Kartu Bukti Klinis (*Live Count-Up Number*).")
        appendLine("     * **Act 4 (`11.5s–15.0s`)**: Climax Spotlight, Continuous Breathing & Bottom-Locked Safe-Zone CTA.")
        appendLine("4. **ANTI LAYAR HITAM & ANTI-AI-SLOP**:")
        appendLine("   - Selalu gambar background penuh pada awal frame (`ctx.fillStyle = ...; ctx.fillRect(0, 0, W, H);` atau `dkv.art.drawTactileSubstrate(...)`).")
        appendLine("   - Urutan layer WAJIB: `[1] Background / Tactile Substrate -> [2] World 2D/3D (sc.renderTo(ctx)) -> [2b] Opsional fx.grade(ctx, ...) -> [3] DKV Typography & Affiliate HUD (dkv.type.*, ui.affiliate.*, ui.comic.*) -> [4] Captions (ui.captions)`.")
        appendLine("   - Font offline siap pakai: `'Plus Jakarta Sans'`, `'Playfair Display'`, `'Inter'`, `'JetBrains Mono'`.")
        appendLine()
        appendLine("## 2. ORIGINAL DKV MASTERPIECE & COMMERCIAL ART ENGINE v7.0 (`dkv.*`, `studio3D.art.*`, `ui.affiliate.*`)")
        appendLine("- **Aturan Warna 60-30-10 & WCAG >= 4.5:1**: Gunakan proporsi 60% Canvas (`canvas60`), 30% Secondary Plinth (`surface30`), 10% Focal Callout Accent (`accent10`), dan `inkText` kontras tinggi.")
        appendLine("- **Fine-Art 2D & Printmaking (`dkv.art`)**:")
        appendLine("  - `dkv.EASE.agencyExpo(x)` (`cubic-bezier(0.16, 1, 0.3, 1)` — gerak akselerasi tajam dan pendaratan sehalus sutra).")
        appendLine("  - `dkv.art.goldenGrid(W, H, { drawGuides, guideColor })` (rasio emas Fibonacci 1:1.618 + titik fokus spiral).")
        appendLine("  - `dkv.art.drawTactileSubstrate(ctx, W, H, { preset: 'museum_rag'|'washi_fibers'|'archival_cotton', bgColor, inkColor })`.")
        appendLine("  - `dkv.art.drawEngravedHatch(ctx, x, y, w, h, { spacing, angleDeg, crossHatch, color })`.")
        appendLine("  - `dkv.art.drawInkBleedMask(ctx, cx, cy, radius, progress, drawContentFn)`.")
        appendLine("  - `dkv.art.drawChromaticMisregister(ctx, offsetPx, opts, drawFn)` (simulasi Risograph CMYK yang mengunci presisi ke `0.0px`).")
        appendLine("  - `dkv.art.drawMoireField(ctx, cx, cy, w, h, { pattern: 'concentric'|'radial'|'wave', phase, offsetX, offsetY })`.")
        appendLine("  - `dkv.art.drawProceduralHeroProduct(ctx, cx, cy, w, h, { variant: 'dropper_serum'|'espresso_bottle'|'skincare_jar'|'botanical_spray'|'luxury_box'|'bottle'|'jar'|'box', bodyColor, accentColor, labelColor, brand, title, subtitle })` (juga mendukung signature 4-arg `(ctx, cx, cy, scale, opts)`, proporsi 38%–46% tinggi layar dengan 3D softbox shading & tipografi brand).")
        appendLine("- **Editorial Typography & Motion (`dkv.type` & `dkv.motion`)**:")
        appendLine("  - `dkv.type.drawMaskedHeadline(ctx, text, x, y, { size, font, weight, color, maxWidth, progress, stagger })`.")
        appendLine("  - `dkv.type.drawMuseumPlacard(ctx, x, y, { fig, title, taxonomy, batch, color, accent, width, progress })`.")
        appendLine("  - `dkv.type.drawVerticalKanjiAxis(ctx, text, x, y, { size, color, opacity, spacing, progress })`.")
        appendLine("  - `dkv.motion.shojiAperture(ctx, W, H, openProgress, opts)` & `dkv.motion.loomWeave(ctx, ribbons, drawHeroFn)`.")
        appendLine("- **Sculptural 3D Fine-Art & Commercial Packaging (`studio3D.art` & `studio3D.product`)**:")
        appendLine("  - `sc.art.addSundialRig({ progress: p, gobos: 'arch_colonnade'|'venetian'|'botanical', plinthColor, keyColor, rimColor })`.")
        appendLine("  - `sc.art.createCalderMobile(items, { time: t, rodColor, anchorY, armSpan })`.")
        appendLine("  - `sc.art.createKintsugiStage({ joinProgress, stoneColor, goldColor, veinGlow, time: t })`.")
        appendLine("  - `sc.product.addPackaging(type, { bodyColor, capColor, labelColor, position, scale })` (`'bottle'`, `'spray_bottle'`, `'dropper_serum'`, `'pouch'`, `'box'`, `'jar'`).")
        appendLine("  - `sc.product.addHeroCutout(assetAlias, { position, width, height, floatAmp, time: t })`.")
        appendLine("  - `sc.cam3D.commercialMove(preset, p, { target, radius, height })` (`'sculptural_pan'`, `'sundial_orbit'`, `'macro_tilt_reveal'`, `'rack_focus_push'`).")
        appendLine("- **Anti-Slop Commercial & Affiliate Callout Kit v7.0 (`ui.affiliate` — Auto Viewport Clamping & Bottom-Locked CTA)**:")
        appendLine("  - `ui.affiliate.drawSpecCallout(ctx, targetX, targetY, cardX, cardY, title, subtitle, { progress, accent, textColor, bgColor })` (juga mendukung signature 6-arg `(ctx, targetX, targetY, cardX, cardY, { label, value, ... })`; otomatis terkunci di dalam `[safe.left, safe.right - cardW]`).")
        appendLine("  - `ui.affiliate.drawProofCard(ctx, x, y, w, h, { metric, title, subtitle, badge, progress, bgColor, textColor, accent })` (juga mendukung signature 5-arg `(ctx, x, y, w, opts)`; otomatis terkunci di dalam batas layar).")
        appendLine("  - `ui.affiliate.drawBeforeAfterWipe(ctx, x, y, w, h, splitProgress, drawBeforeFn, drawAfterFn, opts)`.")
        appendLine("  - `ui.affiliate.drawMacroLens(ctx, cx, cy, radius, { zoom, label, accent }, drawZoomedContentFn)`.")
        appendLine("  - `ui.affiliate.drawSafeCta(ctx, safe, text, { progress, pulse, bgColor, textColor, accent, subtext })` (juga mendukung `(ctx, { text, subtext, ... })`; selalu terkunci di zona aman bawah `[H * 0.74, H * 0.87 - cardH]`).")
        appendLine()
        appendLine("## 3. FITUR INTI STUDIO CRAFT v5.0 (100% UTUH)")
        appendLine("- **Safe-Zone Otomatis (`ui.safeRect`)**: `const safe = ui.safeRect(W, H)` -> `{ x, y, w, h, left, top, right, bottom, cx, cy, ratio }`.")
        appendLine("- **Smart Transitions (`rm.fx` & `rm.transitionSeries`)**: `whipPan`, `matchCutZoom`, `irisReveal`, `shutterFlash`, `kineticSplit`, plus `fade`, `slide`, `wipe`, `iris`, `clockWipe`, `zoomBlur`, `filmBurn`, `lightLeak` (semua anti black-flash).")
        appendLine("- **Kamera 2D Auto-Director (`cam2D`)**: `const c2 = cam2D.follow(x, y, zoom, smooth); ctx.save(); cam2D.apply(ctx, c2); ... ctx.restore();` + `cam2D.shake(amp, freq)`.")
        appendLine("- **Kinetic Mograph (`rm`)**: `rm.spring`, `rm.beatSpring(frame, { base, intensity })`, `rm.interpolate`, `rm.interpolateColors` (OKLab), `rm.EZ` (`amTail`, `amMid`, `amSym`, `amSmooth`, `amOut`, `whip`), `rm.add`, `rm.evalCamChain`, `rm.sequence`, `rm.series`, `rm.measureTextWidth`, `rm.fitText`, `rm.wrapText`, `rm.drawKineticRow`, `rm.drawTile`, `rm.drawWaveform`, `rm.evolvePath`, `rm.drawRibbon`, `rm.drawSquircle`, `rm.drawOrganicBlob`, `rm.drawRingProgress`, `rm.drawKineticText`, `rm.noise2D`, `rm.noise3D`.")
        appendLine("- **Engine 3D (`studio3D`)**: `studio3D.createScene({ mode: 'toon'|'pbr', lightingPreset, shadows: true, fov: 44 })`, `sc.mat.toon`, `studio3D.mat.*`, `sc.enableSceneOutlines`, `sc.addCutawayBlock`, `sc.actor.addChibiHuman/addCat/addSeaCreature`, `sc.actor.enableAutoLipSync`, `sc.weather.setTimeOfDay`, `sc.kit.addDeviceMockup`, `sc.cam3D.shotPreset`, `sc.cam3D.attachPovProp`, `sc.renderTo(ctx)`.")
        appendLine("- **Audio 4-Track, Lip-Sync, Fisika & HUD**: `audio.react.vo(frame)`, `audio.react.bgm(frame)`, `music.bed(...)`, `phys2D.*`, `phys3D.createChain`, `phys3D.squashStretch`, `rig2D.*`, `world2D.*`, `fx.swarm`, `fx.grade`, `fx.glass`, `fx.cinema.drawPhotoParallax`, `ui.comic.drawBadgeHeader`, `ui.captions(..., { preset: 'toon_stroke' })`, `assets.drawImage(ctx, 'alias', x, y, w, h, { fit: 'contain'|'cover', shadow: true })`.")
        appendLine()
        appendLine("## 4. KATALOG AUDIO STUDIO (${SfxCatalog.ALL.size} SUARA: ${SfxCatalog.SFX_ONLY.size} SFX + ${SfxCatalog.AMBIENCE_ONLY.size} AMBIENCE + 6 BGM)")
        appendLine("Isi `audio` di `/*<studio-meta>*/` menggunakan HANYA ID valid di bawah ini:")
        append(SfxCatalog.compactPromptList())
        appendLine()
        appendLine("Sekarang buatkan kode video animasi CodeToVideoStudio v7.0 yang artistik, terus bergerak hidup sepanjang 4 babak, bebas klise, dan bebas layar hitam berdasarkan permintaan saya berikut:")
    }

    fun buildWizardPrompt(
        topic: String,
        aspect: String,
        durationSeconds: Int,
        styleTitle: String,
        selectedFeatureIds: Set<String>
    ): String {
        val styleDetail = WIZARD_STYLES.firstOrNull { it.first == styleTitle }?.second ?: styleTitle
        val activeFeatures = WIZARD_FEATURES.filter { it.id in selectedFeatureIds }
        return buildString {
            appendLine(buildCopyablePrompt())
            appendLine()
            appendLine("=== SPESIFIKASI PROYEK (VISUAL PROMPT WIZARD v7.0) ===")
            appendLine("- Topik / Cerita: ${topic.ifBlank { "Video explainer & showcase produk berestetika fine-art DKV" }}")
            appendLine("- Rasio Aspek: $aspect")
            appendLine("- Durasi Target: $durationSeconds detik (30 FPS, defaultDurationSeconds: $durationSeconds)")
            appendLine("- Gaya Visual: $styleTitle — $styleDetail")
            if (activeFeatures.isNotEmpty()) {
                appendLine("- Fitur yang WAJIB digunakan:")
                activeFeatures.forEach { feat ->
                    appendLine("  * ${feat.label}: ${feat.promptRule}")
                }
            }
            appendLine()
            appendLine("Pastikan 100% bisa langsung dijalankan di CodeToVideoStudio v7.0 tanpa error dan tanpa layar hitam.")
        }
    }

    /**
     * Specialized prompt builder for "DKV Masterpiece / Affiliate" mode in Visual Prompt Wizard v7.0.
     * Injects the chosen Original DKV Art Direction (MP 01 - MP 06), product details, 3 key benefits,
     * local photo asset alias, safe-zone platform rules, and the Anti-Cliché Fine-Art DKV Manifesto.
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
        durationSeconds: Int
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

        return buildString {
            appendLine(buildCopyablePrompt())
            appendLine()
            appendLine("=== MANIFESTO ANTI-KLISE & ILMU SENI RUPA DKV v7.0 ===")
            appendLine("1. DILARANG KERAS membuat desain seperti template Canva/TikTok murahan, kotak Bento generik, stiker diskon neon norak, atau gerak linear yang kaku.")
            appendLine("2. WAJIB menerapkan proporsi Golden Ratio (1:1.618), palet warna 60-30-10 dengan kontras teks WCAG >= 4.5:1, kurva gerak agensi `dkv.EASE.agencyExpo` (`cubic-bezier(0.16, 1, 0.3, 1)`), serta koreografi 4 babak penuh (`0.0s–15.0s`) tanpa pernah membeku.")
            appendLine("3. Tampilkan foto produk pengguna melalui alias aset lokal `\"$cleanAlias\"` (dengan fallback `dkv.art.drawProceduralHeroProduct` proporsi 38%–46% tinggi layar atau `sc.product.addPackaging` jika foto belum diunggah).")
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
            appendLine("Hasilkan kode lengkap yang puitis, berkelas eksibisi museum namun berkonversi tinggi untuk affiliate, 100% deterministik dan siap render offline.")
        }
    }
}
