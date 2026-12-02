package app.codetovideo.studio.core

/**
 * CodeToVideoStudio v7.0.0 — Original DKV Masterpiece & Commercial Art Templates (MP 01 – MP 06)
 *
 * All 6 Masterpiece Templates follow:
 * - Mandatory 4-Act Continuous Motion Choreography (0.0s – 15.0s, zero frozen frames):
 *   Act 1 (0.0s – 3.5s): Kinetic Art Hook & Spatial Opening
 *   Act 2 (3.5s – 8.0s): Hero Product Showcase (38%–46% height) & Viewport-Clamped Spec Callouts
 *   Act 3 (8.0s – 12.0s): Macro Detail / Count-Up Proof Card & Optical Inspection
 *   Act 4 (12.0s – 15.0s): Editorial Climax & Bottom Safe-Zone CTA
 * - Strict Vertical Layout Hierarchy (Header -> Hero Center -> Proof -> Bottom Safe CTA)
 * - Auto-Swap User Photo or 3D-Shaded Procedural Hero Packaging
 */
object StudioTemplatesV60 {

    /**
     * MP 01 — Archival Herbarium & Lithograph (2D Fine-Art Botanical & Luxury Affiliate Showcase)
     */
    const val MP_01_ARCHIVAL_HERBARIUM_2D = """/*<studio-meta>
{
  "schemaVersion": 70,
  "title": "MP 01: Archival Herbarium & Lithograph",
  "defaultDurationSeconds": 15,
  "seed": 601,
  "colorGrade": "none",
  "props": [
    { "key": "brand", "label": "Maison / Brand", "type": "text", "default": "ATELIER BOTANICA" },
    { "key": "productName", "label": "Nama Produk", "type": "text", "default": "SERUM NEROLI N°01" },
    { "key": "hookText", "label": "Hook 1.5 Detik", "type": "text", "default": "Cold-Pressed Botanical Alchemy" },
    { "key": "spec1", "label": "Benefit 1", "type": "text", "default": "99.4% Pure Neroli Distillate" },
    { "key": "spec2", "label": "Benefit 2", "type": "text", "default": "Micro-Barrier Lipid Lock 72H" },
    { "key": "spec3", "label": "Benefit 3", "type": "text", "default": "Dermatologist Archival Grade" },
    { "key": "photoAlias", "label": "Alias Foto Produk", "type": "text", "default": "produk" },
    { "key": "ctaText", "label": "Teks CTA", "type": "text", "default": "CEK KERANJANG KUNING — EDISI TERBATAS" },
    { "key": "canvas60", "label": "60% Archival Rag", "type": "color", "default": "#F3EDE1" },
    { "key": "surface30", "label": "30% Specimen Card", "type": "color", "default": "#E5DCCB" },
    { "key": "accent10", "label": "10% Copper Leaf", "type": "color", "default": "#9E472A" },
    { "key": "inkText", "label": "Lithograph Ink", "type": "color", "default": "#1C1916" }
  ],
  "audio": {
    "bgmPreset": "lofi_warm_piano",
    "bgmVolume": 0.25,
    "ambience": "warm_room_tone",
    "ambienceVolume": 0.14,
    "cues": [
      { "at": 0.15, "sfx": "editorial_paper_fold", "gain": 0.72 },
      { "at": 3.50, "sfx": "silk_swoosh", "gain": 0.65 },
      { "at": 8.00, "sfx": "crystal_tap", "gain": 0.68 },
      { "at": 12.00, "sfx": "apple_pay_chime", "gain": 0.70 }
    ]
  }
}
</studio-meta>*/

const safe = ui.safeRect(W, H);
const canvas60 = String(P.canvas60 || "#F3EDE1");
const surface30 = String(P.surface30 || "#E5DCCB");
const accent10 = String(P.accent10 || "#9E472A");
const inkText = String(P.inkText || "#1C1916");

// 4-Act Continuous Choreography Timeline (0.0s -> 15.0s)
const act1 = clamp(t / 3.5, 0, 1);
const act2 = clamp((t - 3.2) / 4.5, 0, 1);
const act3 = clamp((t - 7.8) / 4.0, 0, 1);
const act4 = clamp((t - 11.6) / 2.2, 0, 1);

// 1. 60% Tactile Museum Rag Substrate + Continuous Golden Ratio Fibonacci Construction
dkv.art.drawTactileSubstrate(ctx, W, H, {
  preset: "museum_rag",
  color: canvas60,
  grain: 0.042
});

const grid = dkv.art.goldenGrid(W, H, { columns: 6 });
grid.drawConstructionLines(ctx, clamp(t / 2.2, 0, 1), {
  color: "rgba(28, 25, 22, 0.12)",
  accentColor: "rgba(158, 71, 42, 0.26)",
  showSpiral: true
});

// Subtle camera breathing & Act 3 macro inspection dolly
ctx.save();
const camZoom = 1.0 + 0.035 * Math.sin(t * 0.55) + 0.04 * Math.sin(act3 * Math.PI);
const camPanX = Math.sin(t * 0.48) * 8 * S;
const camPanY = Math.cos(t * 0.42) * 6 * S;
ctx.translate(W * 0.5 + camPanX, H * 0.46 + camPanY);
ctx.scale(camZoom, camZoom);
ctx.translate(-W * 0.5, -H * 0.46);

// 2. 30% Archival Specimen Plinth with Animated Copperplate Hatching
const kPlinth = dkv.EASE.agencyExpo(clamp(t / 1.4, 0, 1));
const cardW = safe.w * 0.90;
const cardH = safe.h * 0.46;
const cardX = safe.cx - cardW * 0.5;
const cardY = safe.y + 185 * S + (1 - kPlinth) * 36 * S;

ctx.save();
ctx.fillStyle = surface30;
ui.rrect(ctx, cardX, cardY, cardW, cardH, 16 * S);
ctx.fill();
ctx.strokeStyle = "rgba(28, 25, 22, 0.24)";
ctx.lineWidth = 1.3 * S;
ctx.stroke();

dkv.art.drawEngravedHatch(ctx, cardX + 14 * S, cardY + 14 * S, cardW - 28 * S, cardH - 28 * S, {
  spacing: 8 * S,
  angle: -0.66 + Math.sin(t * 0.25) * 0.04,
  crossHatch: true,
  color: "rgba(28, 25, 22, 0.075)",
  progress: clamp(t / 2.5, 0, 1)
});
ctx.restore();

// 3. Act 1->4 Organic Sumi-e Ink Bleed Reveal + Rotating Botanical Astrolabe + 3D-Shaded Hero Product
const inkProgress = clamp((t - 0.12) / 1.9, 0, 1);
const prodCx = safe.cx;
const prodCy = cardY + cardH * 0.50;
const floatY = Math.sin(t * 1.65) * 7 * S;

dkv.art.drawInkBleedMask(ctx, prodCx, prodCy, Math.max(cardW, cardH) * 0.72, inkProgress, () => {
  // Continuously rotating botanical astrolabe rings behind hero flacon
  ctx.save();
  ctx.strokeStyle = accent10;
  ctx.globalAlpha = 0.28;
  ctx.lineWidth = 1.3 * S;
  ctx.beginPath();
  ctx.arc(prodCx, prodCy, cardW * 0.34, 0, Math.PI * 2);
  ctx.stroke();

  ctx.setLineDash([5 * S, 7 * S]);
  ctx.beginPath();
  ctx.arc(prodCx, prodCy, cardW * 0.41, t * 0.32, t * 0.32 + Math.PI * 1.68);
  ctx.stroke();
  ctx.restore();

  // Hero Product (Auto-swaps with uploaded photoAlias or renders 41% height 3D-shaded apothecary serum)
  dkv.art.drawProceduralHeroProduct(ctx, prodCx, prodCy + floatY, 1.0, {
    asset: String(P.photoAlias || "produk"),
    variant: "dropper_serum",
    bottleColor: "#261D16",
    accent: accent10,
    labelBg: "#FAF6EE",
    labelInk: inkText,
    brand: String(P.brand || "ATELIER BOTANICA"),
    title: String(P.productName || "SERUM NEROLI N°01"),
    subtitle: String(P.hookText || "COLD-PRESSED BOTANICAL ALCHEMY")
  });
});

// Act 3 Macro Botanical Loupe Inspection (8.0s -> 15.0s)
if (act3 > 0.02) {
  const loupeAngle = t * 0.9;
  const loupeX = prodCx + Math.cos(loupeAngle) * 72 * S;
  const loupeY = prodCy - 18 * S + Math.sin(loupeAngle * 1.3) * 34 * S;
  ui.affiliate.drawMacroLens(ctx, loupeX, loupeY, 82 * S * dkv.EASE.agencyExpo(clamp(act3 * 1.4, 0, 1)), {
    zoom: 1.95,
    label: "NEROLI LIPID MICRO-DROP 2.0X",
    accent: accent10
  });
}

ctx.restore();

// 4. Top Editorial Header Zone (11% – 23% H): Museum Exhibition Placard & Masked Headline
dkv.type.drawMuseumPlacard(ctx, safe.x, safe.y, safe.w, {
  figure: "HERBARIUM ARCHIVE N°01 // PHI 1.618",
  title: String(P.brand || "ATELIER BOTANICA"),
  specs: [
    ["BOTANICAL", "CITRUS AURANTIUM // COLD PRESS"],
    ["POTENCY", String(P.spec1 || "99.4% Pure Neroli Distillate")]
  ],
  color: inkText,
  accent: accent10,
  bg: "rgba(243, 237, 225, 0.92)",
  progress: clamp(t / 1.0, 0, 1)
});

dkv.type.drawMaskedHeadline(ctx, String(P.productName || "SERUM NEROLI N°01"), safe.x, safe.y + 132 * S, {
  size: 46 * S,
  font: "'Playfair Display', Georgia, serif",
  weight: "700",
  color: inkText,
  maxWidth: safe.w,
  progress: clamp((t - 0.25) / 1.0, 0, 1)
});

// 5. Act 2 Viewport-Clamped Orthogonal Spec Callouts (3.5s -> 15.0s)
const pSpec1 = clamp((t - 3.2) / 0.9, 0, 1);
const pSpec2 = clamp((t - 5.4) / 0.9, 0, 1);

if (pSpec1 > 0.01) {
  ui.affiliate.drawSpecCallout(
    ctx,
    prodCx - 54 * S,
    prodCy - 70 * S,
    safe.x + 8 * S,
    cardY + 18 * S,
    String(P.spec1 || "99.4% Pure Neroli Distillate"),
    "DISTILASI MURNI TANPA PELARUT SINTETIS",
    { label: "SPEC 01 // PURITY", progress: pSpec1, accent: accent10, color: inkText, bg: canvas60 }
  );
}

if (pSpec2 > 0.01) {
  ui.affiliate.drawSpecCallout(
    ctx,
    prodCx + 58 * S,
    prodCy + 34 * S,
    safe.right - 296 * S,
    cardY + cardH - 110 * S,
    String(P.spec2 || "Micro-Barrier Lipid Lock 72H"),
    "HIDRASI LAPISAN DERMIS TERKUNCI 72 JAM",
    { label: "SPEC 02 // BARRIER", progress: pSpec2, accent: accent10, color: inkText, bg: canvas60 }
  );
}

// 6. Act 3 Live Count-Up Clinical Proof Card (64% – 76% H)
const pProof = clamp((t - 7.8) / 1.0, 0, 1);
if (pProof > 0.01) {
  const countVal = (98.7 * dkv.EASE.agencyExpo(clamp((t - 7.8) / 2.2, 0, 1))).toFixed(1) + "%";
  ui.affiliate.drawProofCard(ctx, safe.x, cardY + cardH + 14 * S, safe.w, 122 * S, {
    metric: countVal,
    headline: String(P.spec3 || "Dermatologist Archival Grade"),
    detail: String(P.hookText || "Cold-Pressed Botanical Alchemy — Teruji klinis menjaga elastisitas & pH alami kulit."),
    source: "CLINICAL HERBARIUM DOSSIER N°104",
    progress: pProof,
    bg: surface30,
    color: inkText,
    accent: accent10
  });
}

// 7. Act 4 Bottom Safe-Zone Locked Affiliate CTA (78% – 86% H)
ui.affiliate.drawSafeCta(ctx, safe, String(P.ctaText || "CEK KERANJANG KUNING — EDISI TERBATAS"), {
  progress: clamp((t - 1.8) / 0.9, 0, 1),
  badge: act4 > 0.1 ? "FINAL BATCH ARCHIVE // READY STOCK" : "OFFICIAL ARCHIVE SELECTION",
  bg: inkText,
  color: canvas60,
  accent: accent10,
  sub: "GARANSI ORISINAL RESMI · PENGIRIMAN INSTAN HARI INI"
});
"""

    /**
     * MP 02 — Chiaroscuro Sundial Sculpture (3D Caravaggio Architectural Shadow & Luxury Product)
     */
    const val MP_02_CHIAROSCURO_SUNDIAL_3D = """/*<studio-meta>
{
  "schemaVersion": 70,
  "title": "MP 02: Chiaroscuro Sundial Sculpture (3D)",
  "defaultDurationSeconds": 15,
  "seed": 602,
  "colorGrade": "none",
  "props": [
    { "key": "brand", "label": "Maison / Brand", "type": "text", "default": "SOLARIS OBSCURA" },
    { "key": "productName", "label": "Nama Produk", "type": "text", "default": "EXTRAIT D'AMBRE N°08" },
    { "key": "spec1", "label": "Top Note / Spec 1", "type": "text", "default": "Calabrian Bergamot & Smoked Labdanum" },
    { "key": "spec2", "label": "Longevity / Spec 2", "type": "text", "default": "32% Extrait Concentration — 18H Trail" },
    { "key": "photoAlias", "label": "Alias Foto Cutout", "type": "text", "default": "produk_cutout" },
    { "key": "ctaText", "label": "Teks CTA", "type": "text", "default": "KLAIM VOUCHER EKSKLUSIF DI KERANJANG" },
    { "key": "canvas60", "label": "60% Chiaroscuro Void", "type": "color", "default": "#12100E" },
    { "key": "surface30", "label": "30% Travertine Monolith", "type": "color", "default": "#2A2521" },
    { "key": "accent10", "label": "10% Sundial Gold", "type": "color", "default": "#D4A359" },
    { "key": "inkText", "label": "Alabaster Ink", "type": "color", "default": "#F5EFE6" }
  ],
  "audio": {
    "bgmPreset": "cinematic_emotional_strings",
    "bgmVolume": 0.28,
    "ambience": "warm_room_tone",
    "ambienceVolume": 0.15,
    "cues": [
      { "at": 0.10, "sfx": "cinema_impact_deep", "gain": 0.68 },
      { "at": 3.50, "sfx": "glass_slide", "gain": 0.62 },
      { "at": 8.00, "sfx": "crystal_tap", "gain": 0.66 },
      { "at": 12.00, "sfx": "apple_pay_chime", "gain": 0.68 }
    ]
  }
}
</studio-meta>*/

const safe = ui.safeRect(W, H);
const canvas60 = String(P.canvas60 || "#12100E");
const surface30 = String(P.surface30 || "#2A2521");
const accent10 = String(P.accent10 || "#D4A359");
const inkText = String(P.inkText || "#F5EFE6");

// 1. 60% Chiaroscuro Obsidian Substrate with Warm Sundial Radial Glow
dkv.art.drawTactileSubstrate(ctx, W, H, {
  preset: "obsidian_slate",
  color: canvas60,
  grain: 0.04
});

// Continuous 180-degree sweeping golden sundial light beam across the backdrop
const sunAngle = -0.65 + p * 1.35;
const beamCx = W * (0.28 + p * 0.44);
const beamCy = H * 0.44;
ui.drawGlow(ctx, beamCx, beamCy, W * 0.62, accent10, 0.22 + 0.06 * Math.sin(t * 1.8));

// 2. 3D Chiaroscuro Sundial Rig + Architectural Gobo Shadow Sweeping 180 deg across 15s
const sc = studio3D.createScene({
  mode: "pbr",
  lightingPreset: "golden_hour",
  shadows: true,
  fov: 36
});

sc.art.addSundialRig({
  progress: p,
  gobos: "arch_colonnade",
  plinthColor: surface30,
  keyColor: "#FFE3B8",
  rimColor: accent10,
  radius: 4.8
});

// 3. 3D Hero Perfume Flacon on the Travertine Sundial Monolith
const bottle = sc.product.addPackaging("bottle", {
  bodyColor: "#1A1512",
  capColor: accent10,
  labelBg: inkText,
  accent: accent10,
  brand: String(P.brand || "SOLARIS OBSCURA"),
  title: String(P.productName || "EXTRAIT D'AMBRE N°08"),
  position: [0, 0.42, 0],
  scale: 1.38
});
bottle.rotation.y = sunAngle * 0.85 + Math.sin(t * 0.9) * 0.18;

sc.product.addHeroCutout(String(P.photoAlias || "produk_cutout"), {
  position: [0, 1.35, 0.42],
  width: 1.55,
  height: 2.05,
  floatAmp: 0.04,
  time: t
});

sc.cam3D.commercialMove("sundial_orbit", p, {
  target: [0, 1.05, 0],
  radius: 4.2 - 0.35 * Math.sin(p * Math.PI),
  height: 1.42 + Math.cos(t * 0.6) * 0.08
});

sc.renderTo(ctx);

// 2D Hero Reinforcement Layer: ensures unmistakable 40% height luxury flacon presence & crisp label typography
const heroY = safe.y + safe.h * 0.46 + Math.sin(t * 1.5) * 6 * S;
dkv.art.drawProceduralHeroProduct(ctx, safe.cx, heroY, 0.96, {
  asset: String(P.photoAlias || "produk_cutout"),
  variant: "botanical_spray",
  bottleColor: "#1B1410",
  capColor: accent10,
  accent: accent10,
  labelBg: "#F5EFE6",
  labelInk: "#12100E",
  brand: String(P.brand || "SOLARIS OBSCURA"),
  title: String(P.productName || "EXTRAIT D'AMBRE N°08"),
  subtitle: "32% EXTRAIT DE PARFUM · MILANO"
});

// 4. Golden Ratio Architectural Construction Overlay & Header Placard
const grid = dkv.art.goldenGrid(W, H);
grid.drawConstructionLines(ctx, clamp(t / 2.0, 0, 1), {
  color: "rgba(212, 163, 89, 0.15)",
  accentColor: "rgba(212, 163, 89, 0.32)"
});

dkv.type.drawMuseumPlacard(ctx, safe.x, safe.y, safe.w, {
  figure: "CHIAROSCURO STUDY N°02 // SUNDIAL AZIMUTH " + Math.round(p * 180) + "°",
  title: String(P.brand || "SOLARIS OBSCURA"),
  specs: [
    ["LIGHTING", "CARAVAGGIO GOBO // GOLDEN HOUR"],
    ["CONCENTRATION", "EXTRAIT DE PARFUM 32%"]
  ],
  color: inkText,
  mutedColor: "rgba(245, 239, 230, 0.68)",
  accent: accent10,
  bg: "rgba(26, 22, 19, 0.90)",
  progress: clamp(t / 1.0, 0, 1)
});

dkv.type.drawMaskedHeadline(ctx, String(P.productName || "EXTRAIT D'AMBRE N°08"), safe.x, safe.y + 132 * S, {
  size: 46 * S,
  font: "'Playfair Display', Georgia, serif",
  weight: "700",
  color: inkText,
  maxWidth: safe.w,
  progress: clamp((t - 0.2) / 1.0, 0, 1)
});

// 5. Act 2 Orthogonal Spec Callouts (3.5s -> 15.0s)
const pCall1 = clamp((t - 3.3) / 0.9, 0, 1);
const pCall2 = clamp((t - 5.6) / 0.9, 0, 1);

if (pCall1 > 0.01) {
  ui.affiliate.drawSpecCallout(
    ctx,
    safe.cx - 48 * S,
    heroY - 75 * S,
    safe.x + 10 * S,
    heroY - 195 * S,
    String(P.spec1 || "Calabrian Bergamot & Smoked Labdanum"),
    "TOP & HEART NOTES DENGAN RESIN AMBER MURNI",
    { label: "OLFACTORY PYRAMID", progress: pCall1, accent: accent10, color: inkText, bg: "rgba(42, 37, 33, 0.95)" }
  );
}

if (pCall2 > 0.01) {
  ui.affiliate.drawSpecCallout(
    ctx,
    safe.cx + 54 * S,
    heroY + 25 * S,
    safe.right - 296 * S,
    heroY + 55 * S,
    "Maserasi 90 Hari",
    "BEJANA KACA GELAP ITALIA — SILLAGE 2 METER",
    { label: "AGING ARCHIVE", progress: pCall2, accent: accent10, color: inkText, bg: "rgba(42, 37, 33, 0.95)" }
  );
}

// 6. Act 3 Count-Up Longevity Proof Card (8.0s -> 15.0s)
const pProof = clamp((t - 7.8) / 1.0, 0, 1);
if (pProof > 0.01) {
  const hoursCount = Math.max(1, Math.round(18 * dkv.EASE.agencyExpo(clamp((t - 7.8) / 2.0, 0, 1))));
  ui.affiliate.drawProofCard(ctx, safe.x, safe.bottom - 245 * S, safe.w, 120 * S, {
    metric: hoursCount + " JAM",
    headline: String(P.spec2 || "32% Extrait Concentration — 18H Trail"),
    detail: "Ketahanan aroma hingga 18 jam di kulit dan 48 jam pada serat kain alami.",
    source: "OLFACTORY LONGEVITY TEST N°08",
    progress: pProof,
    bg: "rgba(42, 37, 33, 0.95)",
    color: inkText,
    accent: accent10
  });
}

// 7. Act 4 Bottom Safe-Zone CTA
ui.affiliate.drawSafeCta(ctx, safe, String(P.ctaText || "KLAIM VOUCHER EKSKLUSIF DI KERANJANG"), {
  progress: clamp((t - 1.8) / 0.9, 0, 1),
  badge: "SOLARIS OBSCURA // LIMITED BATCH",
  bg: "#1C1815",
  color: inkText,
  accent: accent10,
  sub: "READY STOCK · FREE DISCOVERY VIAL 2ML SETIAP PEMBELIAN"
});
"""

    /**
     * MP 03 — Kinetic Calder Mobile & Prism (3D Alexander Calder Balanced Equilibrium & Optical Hero)
     */
    const val MP_03_KINETIC_CALDER_PRISM_3D = """/*<studio-meta>
{
  "schemaVersion": 70,
  "title": "MP 03: Kinetic Calder Mobile & Prism (3D)",
  "defaultDurationSeconds": 15,
  "seed": 603,
  "colorGrade": "none",
  "props": [
    { "key": "brand", "label": "Brand / Studio", "type": "text", "default": "KINETICA OPTICS" },
    { "key": "productName", "label": "Nama Produk", "type": "text", "default": "LUMEN ESSENCE SPF 50+" },
    { "key": "spec1", "label": "Keunggulan 1", "type": "text", "default": "Zero Whitecast Prism Dispersion" },
    { "key": "spec2", "label": "Keunggulan 2", "type": "text", "default": "PA++++ Broad Spectrum Shield" },
    { "key": "photoAlias", "label": "Alias Foto Produk", "type": "text", "default": "produk" },
    { "key": "ctaText", "label": "Teks CTA", "type": "text", "default": "BELI SEKARANG DI KERANJANG KUNING" },
    { "key": "canvas60", "label": "60% Gallery Alabaster", "type": "color", "default": "#EFECE6" },
    { "key": "surface30", "label": "30% Stone Plinth", "type": "color", "default": "#DCD5C9" },
    { "key": "accent10", "label": "10% Calder Vermilion", "type": "color", "default": "#C83E2B" },
    { "key": "inkText", "label": "Obsidian Ink", "type": "color", "default": "#181715" }
  ],
  "audio": {
    "bgmPreset": "editorial_minimal_pad",
    "bgmVolume": 0.26,
    "ambience": "warm_room_tone",
    "ambienceVolume": 0.12,
    "cues": [
      { "at": 0.20, "sfx": "silk_swoosh", "gain": 0.65 },
      { "at": 3.60, "sfx": "glass_clink", "gain": 0.62 },
      { "at": 8.00, "sfx": "haptic_confirm_double", "gain": 0.65 },
      { "at": 12.00, "sfx": "apple_pay_chime", "gain": 0.68 }
    ]
  }
}
</studio-meta>*/

const safe = ui.safeRect(W, H);
const canvas60 = String(P.canvas60 || "#EFECE6");
const surface30 = String(P.surface30 || "#DCD5C9");
const accent10 = String(P.accent10 || "#C83E2B");
const inkText = String(P.inkText || "#181715");

// 1. 60% Gallery Alabaster Background + Fibonacci Grid
dkv.art.drawTactileSubstrate(ctx, W, H, {
  preset: "archival_linen",
  color: canvas60,
  grain: 0.038
});

const grid = dkv.art.goldenGrid(W, H);
grid.drawConstructionLines(ctx, clamp(t / 1.8, 0, 1), {
  color: "rgba(24, 23, 21, 0.11)",
  accentColor: "rgba(200, 62, 43, 0.26)"
});

// 2. 3D Kinetic Calder Mobile Sculpture in Continuous Harmonic Pendulum Equilibrium
const sc = studio3D.createScene({
  mode: "pbr",
  lightingPreset: "apple_keynote",
  shadows: true,
  fov: 38
});

sc.art.createCalderMobile(
  [
    { label: "SPF 50+", color: accent10, radius: 0.44, shape: "disc" },
    { label: "PA++++", color: "#1F4E78", radius: 0.38, shape: "crescent" },
    { label: "PRISM", color: "#D9A441", radius: 0.40, shape: "lens" },
    { label: "UV-A/B", color: "#2A2623", radius: 0.35, shape: "disc" }
  ],
  {
    time: t,
    rodColor: "#2C2824",
    anchorY: 2.38,
    armSpan: 2.25
  }
);

const productMesh = sc.product.addPackaging("spray_bottle", {
  bodyColor: "#F7F4EE",
  capColor: accent10,
  labelBg: inkText,
  accent: accent10,
  brand: String(P.brand || "KINETICA OPTICS"),
  title: String(P.productName || "LUMEN SPF 50+"),
  position: [0, 0.18, 0],
  scale: 1.25
});
productMesh.rotation.y = Math.sin(t * 0.85) * 0.42;

sc.cam3D.commercialMove("sculptural_pan", p, {
  target: [0, 1.22, 0],
  radius: 4.5 - 0.3 * Math.sin(p * Math.PI),
  height: 1.35
});

sc.renderTo(ctx);

// 2D Hero Product Anchor & Calder Equilibrium Balance Arcs
const heroY = safe.y + safe.h * 0.47 + Math.sin(t * 1.7) * 7 * S;
dkv.art.drawProceduralHeroProduct(ctx, safe.cx, heroY, 0.96, {
  asset: String(P.photoAlias || "produk"),
  variant: "botanical_spray",
  bottleColor: "#201E1C",
  capColor: accent10,
  accent: accent10,
  labelBg: "#FAF7F0",
  labelInk: inkText,
  brand: String(P.brand || "KINETICA OPTICS"),
  title: String(P.productName || "LUMEN ESSENCE SPF 50+"),
  subtitle: "BROAD SPECTRUM PA++++ · PRISM FLUID"
});

// 3. Top Header Zone: Editorial Museum Placard & Agency-Ease Headline
dkv.type.drawMuseumPlacard(ctx, safe.x, safe.y, safe.w, {
  figure: "KINETIC EQUILIBRIUM N°03 // CALDER PENDULUM",
  title: String(P.brand || "KINETICA OPTICS"),
  specs: [
    ["SCULPTURE", "HARMONIC MOBILE // 4-AXIS BALANCE"],
    ["UV SHIELD", "SPF 50+ PA++++ // ZERO WHITECAST"]
  ],
  color: inkText,
  accent: accent10,
  bg: "rgba(239, 236, 230, 0.92)",
  progress: clamp(t / 1.0, 0, 1)
});

dkv.type.drawMaskedHeadline(ctx, String(P.productName || "LUMEN ESSENCE SPF 50+"), safe.x, safe.y + 132 * S, {
  size: 45 * S,
  font: "'Plus Jakarta Sans', sans-serif",
  weight: "800",
  color: inkText,
  maxWidth: safe.w,
  progress: clamp((t - 0.2) / 1.0, 0, 1)
});

// 4. Act 2 Orthogonal Spec Callouts (3.5s -> 15.0s)
const pSpec1 = clamp((t - 3.2) / 0.85, 0, 1);
const pSpec2 = clamp((t - 5.5) / 0.85, 0, 1);

if (pSpec1 > 0.01) {
  ui.affiliate.drawSpecCallout(
    ctx,
    safe.cx - 48 * S,
    heroY - 70 * S,
    safe.x + 10 * S,
    heroY - 190 * S,
    String(P.spec1 || "Zero Whitecast Prism Dispersion"),
    "MIKRO-PRISMA MENYATU INSTAN DI SEMUA WARNA KULIT",
    { label: "OPTICAL DISPERSION", progress: pSpec1, accent: accent10, color: inkText, bg: surface30 }
  );
}

if (pSpec2 > 0.01) {
  ui.affiliate.drawSpecCallout(
    ctx,
    safe.cx + 52 * S,
    heroY + 20 * S,
    safe.right - 296 * S,
    heroY + 52 * S,
    "Ultra-Light Breathable",
    "TIDAK LENGKET & TAHAN KERINGAT HINGGA 12 JAM",
    { label: "SKIN FEEL INDEX", progress: pSpec2, accent: "#1F4E78", color: inkText, bg: surface30 }
  );
}

// 5. Act 3 Clinical UV Protection Proof Card (8.0s -> 15.0s)
const pProof = clamp((t - 7.8) / 0.95, 0, 1);
if (pProof > 0.01) {
  const spfCount = Math.max(15, Math.round(50 * dkv.EASE.agencyExpo(clamp((t - 7.8) / 1.8, 0, 1))));
  ui.affiliate.drawProofCard(ctx, safe.x, safe.bottom - 245 * S, safe.w, 120 * S, {
    metric: "SPF " + spfCount + "+",
    headline: String(P.spec2 || "PA++++ Broad Spectrum Shield"),
    detail: "Melindungi dari UVA/UVB & Blue Light tanpa menyumbat pori (Non-Comedogenic).",
    source: "IN-VIVO PHOTOPROTECTION LAB N°309",
    progress: pProof,
    bg: surface30,
    color: inkText,
    accent: accent10
  });
}

// 6. Act 4 Bottom Safe-Zone CTA
ui.affiliate.drawSafeCta(ctx, safe, String(P.ctaText || "BELI SEKARANG DI KERANJANG KUNING"), {
  progress: clamp((t - 1.8) / 0.9, 0, 1),
  badge: "KINETICA OPTICS // LAUNCH BUNDLE",
  bg: inkText,
  color: canvas60,
  accent: accent10,
  sub: "DISKON LAUNCHING · BUNDLING HEMAT 2 PCS GRATIS POUCH"
});
"""

    /**
     * MP 04 — Risograph Op-Art & Registration Snap (2D Bridget Riley Moiré & CMYK Registration Lock)
     */
    const val MP_04_RISOGRAPH_OP_ART_2D = """/*<studio-meta>
{
  "schemaVersion": 70,
  "title": "MP 04: Risograph Op-Art & Registration Snap",
  "defaultDurationSeconds": 15,
  "seed": 604,
  "colorGrade": "none",
  "props": [
    { "key": "brand", "label": "Brand / Roastery", "type": "text", "default": "PRESSURE LABS" },
    { "key": "productName", "label": "Nama Produk", "type": "text", "default": "ESPRESSO CONCENTRATE N°04" },
    { "key": "spec1", "label": "Spesifikasi 1", "type": "text", "default": "Triple Cold-Brewed Arabica Gayo" },
    { "key": "spec2", "label": "Spesifikasi 2", "type": "text", "default": "0g Gula Tambahan — 35 Detik Siap Saji" },
    { "key": "photoAlias", "label": "Alias Foto Produk", "type": "text", "default": "produk" },
    { "key": "ctaText", "label": "Teks CTA", "type": "text", "default": "CHECKOUT DI KERANJANG KUNING SEKARANG" },
    { "key": "canvas60", "label": "60% Risograph Washi", "type": "color", "default": "#F4EFE4" },
    { "key": "surface30", "label": "30% Overprint Card", "type": "color", "default": "#E6DEC8" },
    { "key": "accent10", "label": "10% Fluorescent Crimson", "type": "color", "default": "#E03C31" },
    { "key": "inkText", "label": "Soy Cobalt Ink", "type": "color", "default": "#14213D" }
  ],
  "audio": {
    "bgmPreset": "upbeat_explainer_marimba",
    "bgmVolume": 0.26,
    "ambience": "warm_room_tone",
    "ambienceVolume": 0.12,
    "cues": [
      { "at": 0.15, "sfx": "kinetic_split_slide", "gain": 0.72 },
      { "at": 1.45, "sfx": "haptic_confirm_double", "gain": 0.78 },
      { "at": 8.00, "sfx": "magnifier_whoosh", "gain": 0.68 },
      { "at": 12.00, "sfx": "apple_pay_chime", "gain": 0.70 }
    ]
  }
}
</studio-meta>*/

const safe = ui.safeRect(W, H);
const canvas60 = String(P.canvas60 || "#F4EFE4");
const surface30 = String(P.surface30 || "#E6DEC8");
const accent10 = String(P.accent10 || "#E03C31");
const inkText = String(P.inkText || "#14213D");

// 4-Act Continuous Choreography Timeline (0.0s -> 15.0s)
const act1 = clamp(t / 3.5, 0, 1);
const act2 = clamp((t - 3.2) / 4.5, 0, 1);
const act3 = clamp((t - 7.8) / 4.0, 0, 1);
const act4 = clamp((t - 11.8) / 2.2, 0, 1);

// 1. 60% Risograph Washi Substrate + Golden Ratio Construction Grid
dkv.art.drawTactileSubstrate(ctx, W, H, {
  preset: "museum_rag",
  color: canvas60,
  grain: 0.048
});

const grid = dkv.art.goldenGrid(W, H);
grid.drawConstructionLines(ctx, clamp(t / 1.8, 0, 1), {
  color: "rgba(20, 33, 61, 0.12)",
  accentColor: "rgba(224, 60, 49, 0.25)"
});

const centerX = safe.cx;
const centerY = safe.y + safe.h * 0.45;

// Continuous Op-Art Moiré Interference Field (rotates and breathes across all 15 seconds)
dkv.art.drawMoireField(ctx, centerX, centerY, safe.w * 0.44, t * 1.65, {
  rings: 30,
  drift: (16 + Math.sin(t * 1.4) * 8) * S,
  colorA: "rgba(20, 33, 61, 0.19)",
  colorB: "rgba(224, 60, 49, 0.19)",
  lineWidth: 1.45
});

// 2. Act 1 Risograph Chromatic Misregistration that SNAPS into 0.0px Lock + subtle harmonic pulse in Act 4
const snapProgress = dkv.EASE.agencyExpo(clamp(t / 1.5, 0, 1));
const harmonicPulse = act4 > 0.01 ? Math.sin((t - 11.8) * 5.0) * Math.exp(-(t - 11.8) * 1.2) * 3.5 * S : 0;
const misregPx = (1 - snapProgress) * 20 * S + harmonicPulse;

dkv.art.drawChromaticMisregister(
  ctx,
  misregPx,
  (c, layerCol, channelName) => {
    // Architectural Risograph Specimen Frame
    const frameW = safe.w * 0.88;
    const frameH = safe.h * 0.45;
    const frameX = centerX - frameW * 0.5;
    const frameY = centerY - frameH * 0.5;

    c.save();
    if (channelName === "master") {
      c.fillStyle = surface30;
      ui.rrect(c, frameX, frameY, frameW, frameH, 18 * S);
      c.fill();
    }
    c.strokeStyle = layerCol;
    c.lineWidth = 2.2 * S;
    ui.rrect(c, frameX, frameY, frameW, frameH, 18 * S);
    c.stroke();

    // Corner Risograph crop/registration marks
    const mk = 14 * S;
    c.beginPath();
    c.moveTo(frameX - mk, frameY); c.lineTo(frameX + mk, frameY);
    c.moveTo(frameX, frameY - mk); c.lineTo(frameX, frameY + mk);
    c.moveTo(frameX + frameW - mk, frameY + frameH); c.lineTo(frameX + frameW + mk, frameY + frameH);
    c.moveTo(frameX + frameW, frameY + frameH - mk); c.lineTo(frameX + frameW, frameY + frameH + mk);
    c.stroke();
    c.restore();

    // Hero Product (Full 3D-Shaded Cold-Brew Espresso Concentrate Bottle or Uploaded Photo)
    const floatY = Math.sin(t * 1.8) * 6.5 * S;
    dkv.art.drawProceduralHeroProduct(c, centerX, centerY + floatY, 1.0, {
      asset: String(P.photoAlias || "produk"),
      variant: "espresso_bottle",
      bottleColor: inkText,
      capColor: accent10,
      accent: accent10,
      labelBg: canvas60,
      labelInk: inkText,
      brand: String(P.brand || "PRESSURE LABS"),
      title: String(P.productName || "ESPRESSO N°04"),
      subtitle: "TRIPLE COLD-BREWED ARABICA GAYO",
      volume: "500 ML · 20 CUPS CONCENTRATE"
    });
  },
  {
    channelA: "#E03C31",
    channelB: "#0088A9",
    baseInk: inkText
  }
);

// 3. Top Header Zone (11% – 23% H): Museum Registration Placard & Headline
dkv.type.drawMuseumPlacard(ctx, safe.x, safe.y, safe.w, {
  figure: "RISOGRAPH OP-ART N°04 // REG OFFSET " + Math.abs(misregPx / S).toFixed(1) + "PX",
  title: String(P.brand || "PRESSURE LABS"),
  specs: [
    ["PRINT DRUM", "COBALT SOY INK + FLUORESCENT CRIMSON"],
    ["EXTRACTION", String(P.spec1 || "Triple Cold-Brewed Arabica Gayo")]
  ],
  color: inkText,
  accent: accent10,
  bg: "rgba(244, 239, 228, 0.94)",
  progress: clamp(t / 0.9, 0, 1)
});

dkv.type.drawMaskedHeadline(ctx, String(P.productName || "ESPRESSO CONCENTRATE N°04"), safe.x, safe.y + 132 * S, {
  size: 44 * S,
  font: "'Plus Jakarta Sans', sans-serif",
  weight: "800",
  color: inkText,
  maxWidth: safe.w,
  progress: clamp((t - 0.15) / 1.0, 0, 1)
});

// 4. Act 2 Viewport-Clamped Orthogonal Spec Callouts (3.5s -> 15.0s)
const pSpec1 = clamp((t - 3.2) / 0.85, 0, 1);
const pSpec2 = clamp((t - 5.4) / 0.85, 0, 1);

if (pSpec1 > 0.01) {
  ui.affiliate.drawSpecCallout(
    ctx,
    centerX - 55 * S,
    centerY - 45 * S,
    safe.x + 10 * S,
    centerY - 190 * S,
    String(P.spec1 || "Triple Cold-Brewed Arabica Gayo"),
    "EKSTRAKSI DINGIN 18 JAM — RENDAH ASAM LAMBUNG",
    { label: "SPEC 01 // EXTRACTION", progress: pSpec1, accent: accent10, color: inkText, bg: canvas60 }
  );
}

if (pSpec2 > 0.01) {
  ui.affiliate.drawSpecCallout(
    ctx,
    centerX + 55 * S,
    centerY + 40 * S,
    safe.right - 296 * S,
    centerY + 55 * S,
    String(P.spec2 || "0g Gula Tambahan — 35 Detik Siap Saji"),
    "TUANG 25ML KONSENTRAT + SUSU ATAU AIR ES",
    { label: "SPEC 02 // ZERO SUGAR", progress: pSpec2, accent: accent10, color: inkText, bg: canvas60 }
  );
}

// 5. Act 3 Macro Crema Loupe & Live Count-Up Proof Card (8.0s -> 15.0s)
if (act3 > 0.02) {
  const orbitA = t * 1.15;
  const lx = centerX + 78 * S + Math.cos(orbitA) * 22 * S;
  const ly = centerY - 62 * S + Math.sin(orbitA) * 18 * S;
  ui.affiliate.drawMacroLens(
    ctx,
    lx,
    ly,
    78 * S * dkv.EASE.agencyExpo(clamp(act3 * 1.5, 0, 1)),
    {
      zoom: 2.2,
      label: "CREMA MICRO-FOAM 2.2X",
      accent: accent10
    }
  );
}

const pProof = clamp((t - 7.8) / 0.95, 0, 1);
if (pProof > 0.01) {
  const cupCount = Math.max(1, Math.round(20 * dkv.EASE.agencyExpo(clamp((t - 7.8) / 1.8, 0, 1))));
  ui.affiliate.drawProofCard(ctx, safe.x, safe.bottom - 245 * S, safe.w, 120 * S, {
    metric: cupCount + " CUP",
    headline: String(P.spec2 || "0g Gula Tambahan — 35 Detik Siap Saji"),
    detail: "1 Botol = 20 Cup Specialty Latte/Americano (Hemat Rp 3.500 per sajian di rumah).",
    source: "ROASTERY YIELD AUDIT N°04",
    progress: pProof,
    bg: surface30,
    color: inkText,
    accent: accent10
  });
}

// 6. Act 4 Bottom Safe-Zone Locked Affiliate CTA (78% – 86% H)
ui.affiliate.drawSafeCta(ctx, safe, String(P.ctaText || "CHECKOUT DI KERANJANG KUNING SEKARANG"), {
  progress: clamp((t - 1.8) / 0.9, 0, 1),
  badge: "FRESH ROAST BATCH // READY STOCK",
  bg: inkText,
  color: canvas60,
  accent: accent10,
  sub: "BELI 2 GRATIS GELAS TAKAR SHOT · PENGIRIMAN AMAN"
});
"""

    /**
     * MP 05 — Kintsugi Fracture & Liquid Silk (3D Japanese Gold Lacquer Joinery & Luxury Jar)
     */
    const val MP_05_KINTSUGI_LIQUID_SILK_3D = """/*<studio-meta>
{
  "schemaVersion": 70,
  "title": "MP 05: Kintsugi Fracture & Liquid Silk (3D)",
  "defaultDurationSeconds": 15,
  "seed": 605,
  "colorGrade": "none",
  "props": [
    { "key": "brand", "label": "Maison / Brand", "type": "text", "default": "KIN-URUSHI LAB" },
    { "key": "productName", "label": "Nama Produk", "type": "text", "default": "CERAMIDE GOLD BALM N°05" },
    { "key": "kanjiAxis", "label": "Aksara Vertikal", "type": "text", "default": "金継ぎ美学" },
    { "key": "spec1", "label": "Manfaat 1", "type": "text", "default": "5X Biomimetic Ceramide + 24K Gold Leaf" },
    { "key": "spec2", "label": "Manfaat 2", "type": "text", "default": "Restores Compromised Skin Barrier in 8H" },
    { "key": "photoAlias", "label": "Alias Foto Produk", "type": "text", "default": "produk" },
    { "key": "ctaText", "label": "Teks CTA", "type": "text", "default": "AMBIL PROMO BUNDLING DI KERANJANG" },
    { "key": "canvas60", "label": "60% Sumi Charcoal", "type": "color", "default": "#151413" },
    { "key": "surface30", "label": "30% Basalt Ceramic", "type": "color", "default": "#282522" },
    { "key": "accent10", "label": "10% Urushi Gold", "type": "color", "default": "#DFB15B" },
    { "key": "inkText", "label": "Washi Cream Ink", "type": "color", "default": "#F4EFE6" }
  ],
  "audio": {
    "bgmPreset": "lofi_warm_piano",
    "bgmVolume": 0.26,
    "ambience": "warm_room_tone",
    "ambienceVolume": 0.14,
    "cues": [
      { "at": 0.15, "sfx": "cinema_impact_deep", "gain": 0.65 },
      { "at": 3.50, "sfx": "crystal_bloom", "gain": 0.68 },
      { "at": 8.00, "sfx": "glass_slide", "gain": 0.62 },
      { "at": 12.00, "sfx": "apple_pay_chime", "gain": 0.70 }
    ]
  }
}
</studio-meta>*/

const safe = ui.safeRect(W, H);
const canvas60 = String(P.canvas60 || "#151413");
const surface30 = String(P.surface30 || "#282522");
const accent10 = String(P.accent10 || "#DFB15B");
const inkText = String(P.inkText || "#F4EFE6");

// 1. 60% Sumi Charcoal Substrate with Kintsugi Gold Dust Glow
dkv.art.drawTactileSubstrate(ctx, W, H, {
  preset: "obsidian_slate",
  color: canvas60,
  grain: 0.042
});
ui.drawGlow(ctx, safe.cx, safe.cy - 20 * S, W * 0.56, accent10, 0.18 + 0.05 * Math.sin(t * 2.2));

// 2. 3D Kintsugi Ceramic Stage with Luminous Gold Veins & Orbiting Shards Re-Joining
const joinProgress = dkv.EASE.agencyExpo(clamp(t / 3.4, 0, 1));
const sc = studio3D.createScene({
  mode: "pbr",
  lightingPreset: "warm_editorial",
  shadows: true,
  fov: 37
});

sc.art.createKintsugiStage({
  joinProgress: joinProgress,
  stoneColor: surface30,
  goldColor: accent10,
  veinGlow: 0.75 + 0.25 * Math.sin(t * 2.4),
  time: t
});

const jarMesh = sc.product.addPackaging("jar", {
  bodyColor: "#1E1B18",
  capColor: accent10,
  labelBg: inkText,
  accent: accent10,
  brand: String(P.brand || "KIN-URUSHI LAB"),
  title: String(P.productName || "CERAMIDE BALM"),
  position: [0, 0.35 + (1 - joinProgress) * 0.45, 0],
  scale: 1.32
});
jarMesh.rotation.y = t * 0.38;

sc.cam3D.commercialMove("macro_tilt_reveal", p, {
  target: [0, 0.85, 0],
  radius: 4.2 - 0.25 * Math.sin(p * Math.PI),
  height: 1.35
});

sc.renderTo(ctx);

// 2D Hero Luxury Jar Anchor + Luminous Kintsugi Gold Vein Halo
const heroY = safe.y + safe.h * 0.48 + Math.sin(t * 1.6) * 6 * S;
dkv.art.drawProceduralHeroProduct(ctx, safe.cx, heroY, 0.98, {
  asset: String(P.photoAlias || "produk"),
  variant: "skincare_jar",
  bottleColor: "#1E1A17",
  capColor: accent10,
  accent: accent10,
  labelBg: "#F4EFE6",
  labelInk: "#151413",
  brand: String(P.brand || "KIN-URUSHI LAB"),
  title: String(P.productName || "CERAMIDE GOLD BALM N°05"),
  subtitle: "5X BIOMIMETIC CERAMIDE · 24K GOLD LEAF",
  volume: "60 ML · BARRIER REPAIR CONCENTRATE"
});

// 3. Vertical Japanese Typographic Axis & Museum Placard
dkv.type.drawVerticalKanjiAxis(
  ctx,
  String(P.kanjiAxis || "金継ぎ美学"),
  safe.right - 26 * S,
  safe.y + 180 * S,
  {
    size: 34 * S,
    color: accent10,
    spacing: 42 * S,
    progress: clamp(t / 1.6, 0, 1)
  }
);

dkv.type.drawMuseumPlacard(ctx, safe.x, safe.y, safe.w, {
  figure: "KINTSUGI URUSHI N°05 // GOLD JOINERY " + Math.round(joinProgress * 100) + "%",
  title: String(P.brand || "KIN-URUSHI LAB"),
  specs: [
    ["ART PHILOSOPHY", "24K GOLD LACQUER // BARRIER REPAIR"],
    ["FORMULATION", "KYOTO CERAMIDE MATRIX // PH 5.2"]
  ],
  color: inkText,
  mutedColor: "rgba(244, 239, 230, 0.68)",
  accent: accent10,
  bg: "rgba(30, 27, 24, 0.92)",
  progress: clamp(t / 1.0, 0, 1)
});

dkv.type.drawMaskedHeadline(ctx, String(P.productName || "CERAMIDE GOLD BALM N°05"), safe.x, safe.y + 132 * S, {
  size: 44 * S,
  font: "'Playfair Display', Georgia, serif",
  weight: "700",
  color: inkText,
  maxWidth: safe.w * 0.88,
  progress: clamp((t - 0.2) / 1.0, 0, 1)
});

// 4. Act 2 Viewport-Clamped Orthogonal Spec Callouts (3.5s -> 15.0s)
const pSpec1 = clamp((t - 3.3) / 0.85, 0, 1);
const pSpec2 = clamp((t - 5.5) / 0.85, 0, 1);

if (pSpec1 > 0.01) {
  ui.affiliate.drawSpecCallout(
    ctx,
    safe.cx - 56 * S,
    heroY - 40 * S,
    safe.x + 10 * S,
    heroY - 185 * S,
    String(P.spec1 || "5X Biomimetic Ceramide + 24K Gold Leaf"),
    "MENambal CELAH SKIN BARRIER SEPERTI EMAS KINTSUGI",
    { label: "KINTSUGI PEPTIDE MATRIX", progress: pSpec1, accent: accent10, color: inkText, bg: "rgba(40, 37, 34, 0.95)" }
  );
}

if (pSpec2 > 0.01) {
  ui.affiliate.drawSpecCallout(
    ctx,
    safe.cx + 58 * S,
    heroY + 25 * S,
    safe.right - 296 * S,
    heroY + 55 * S,
    "Balm-to-Liquid Silk",
    "MELELEH INSTAN DI SUHU KULIT TANPA RASA BERMINYAK",
    { label: "TEXTURE ALCHEMY", progress: pSpec2, accent: accent10, color: inkText, bg: "rgba(40, 37, 34, 0.95)" }
  );
}

// 5. Act 3 Clinical Barrier Recovery Proof Card (8.0s -> 15.0s)
const pProof = clamp((t - 7.8) / 0.95, 0, 1);
if (pProof > 0.01) {
  const recPct = Math.max(10, Math.round(94 * dkv.EASE.agencyExpo(clamp((t - 7.8) / 1.9, 0, 1))));
  ui.affiliate.drawProofCard(ctx, safe.x, safe.bottom - 245 * S, safe.w, 120 * S, {
    metric: "+" + recPct + "%",
    headline: String(P.spec2 || "Restores Compromised Skin Barrier in 8H"),
    detail: "Teruji klinis mengurangi kemerahan & mengunci kelembapan epidermis semalaman.",
    source: "KYOTO DERMA ARCHIVE N°501",
    progress: pProof,
    bg: "rgba(40, 37, 34, 0.95)",
    color: inkText,
    accent: accent10
  });
}

// 6. Act 4 Bottom Safe-Zone CTA
ui.affiliate.drawSafeCta(ctx, safe, String(P.ctaText || "AMBIL PROMO BUNDLING DI KERANJANG"), {
  progress: clamp((t - 1.8) / 0.9, 0, 1),
  badge: "KIN-URUSHI LAB // EXCLUSIVE EDITION",
  bg: "#1F1C19",
  color: inkText,
  accent: accent10,
  sub: "STOK TERBATAS · GRATIS SPATULA KUNINGAN & TRAVEL JAR"
});
"""

    /**
     * MP 06 — Typographic Loom & Shoji Aperture (Written in REAL REMOTION REACT/TSX!)
     * Demonstrates 100% offline Remotion React/TSX compilation via Sucrase + remotion_shim.js
     * with built-in SVG Apothecary Hero Product fallback when no external photo is uploaded.
     */
    const val MP_06_TYPOGRAPHIC_LOOM_REMOTION_TSX = """/*<studio-meta>
{
  "schemaVersion": 70,
  "title": "MP 06: Typographic Loom & Shoji (Remotion TSX)",
  "defaultDurationSeconds": 15,
  "seed": 606,
  "colorGrade": "none",
  "props": [
    { "key": "brand", "label": "Maison / Brand", "type": "text", "default": "ATELIER TISSAGE" },
    { "key": "productName", "label": "Nama Produk", "type": "text", "default": "SILK ELIXIR N°06" },
    { "key": "ribbonText", "label": "Teks Pita Tenun", "type": "text", "default": "GOLDEN RATIO 1.618 • PURE MULBERRY SILK PEPTIDE • ARCHIVAL GRADE •" },
    { "key": "spec1", "label": "Benefit Utama 1", "type": "text", "default": "Hydrolyzed Silk Fibroin 98.2% Bio-Active" },
    { "key": "spec2", "label": "Benefit Utama 2", "type": "text", "default": "Instant Glass-Skin Luminosity in 14 Days" },
    { "key": "photoAlias", "label": "Alias Foto Produk", "type": "text", "default": "produk" },
    { "key": "ctaText", "label": "Teks CTA", "type": "text", "default": "KLIK KERANJANG KUNING — VOUCHER AKTIF" },
    { "key": "canvas60", "label": "60% Washi Gallery", "type": "color", "default": "#F4EFE6" },
    { "key": "surface30", "label": "30% Shoji Frame", "type": "color", "default": "#E5DDD0" },
    { "key": "accent10", "label": "10% Vermilion Seal", "type": "color", "default": "#B83A24" },
    { "key": "inkText", "label": "Sumi Ink", "type": "color", "default": "#181512" }
  ],
  "audio": {
    "bgmPreset": "editorial_minimal_pad",
    "bgmVolume": 0.25,
    "ambience": "warm_room_tone",
    "ambienceVolume": 0.14,
    "cues": [
      { "at": 0.20, "sfx": "editorial_paper_fold", "gain": 0.72 },
      { "at": 3.50, "sfx": "silk_swoosh", "gain": 0.68 },
      { "at": 8.00, "sfx": "haptic_confirm_double", "gain": 0.66 },
      { "at": 12.00, "sfx": "apple_pay_chime", "gain": 0.72 }
    ]
  }
}
</studio-meta>*/

import React from 'react';
import {
  AbsoluteFill,
  Sequence,
  useCurrentFrame,
  useVideoConfig,
  spring,
  interpolate,
  Easing,
  Composition
} from 'remotion';
import { Sparkles, ShieldCheck, ArrowUpRight } from 'lucide-react';

export const TypographicLoomMasterpiece: React.FC<Record<string, any>> = (props) => {
  const frame = useCurrentFrame();
  const { fps, width } = useVideoConfig();
  const t = frame / Math.max(1, fps);

  const brand = String(props.brand || 'ATELIER TISSAGE');
  const productName = String(props.productName || 'SILK ELIXIR N°06');
  const ribbonText = String(props.ribbonText || 'GOLDEN RATIO 1.618 • PURE MULBERRY SILK PEPTIDE • ARCHIVAL GRADE •');
  const spec1 = String(props.spec1 || 'Hydrolyzed Silk Fibroin 98.2% Bio-Active');
  const spec2 = String(props.spec2 || 'Instant Glass-Skin Luminosity in 14 Days');
  const ctaText = String(props.ctaText || 'KLIK KERANJANG KUNING — VOUCHER AKTIF');

  const canvas60 = String(props.canvas60 || '#F4EFE6');
  const surface30 = String(props.surface30 || '#E5DDD0');
  const accent10 = String(props.accent10 || '#B83A24');
  const inkText = String(props.inkText || '#181512');

  // Act 1 (0.0s - 3.5s): Shoji Sliding Screen Aperture Opening (Agency Cubic-Bezier Easing)
  const shojiOpen = interpolate(frame, [0, 68], [0, 1], {
    extrapolateLeft: 'clamp',
    extrapolateRight: 'clamp',
    easing: Easing.bezier(0.16, 1, 0.3, 1)
  });

  // Act 2 (3.5s - 8.0s): Hero Product Levitation & Counter-Scrolling Typographic Loom
  const heroSpring = spring({
    frame: frame - 10,
    fps,
    config: { damping: 16, stiffness: 110, mass: 0.9 }
  });
  const floatY = Math.sin(t * 2.1) * 12;
  const heroRotate = Math.sin(t * 1.1) * 2.2;

  const ribbonScrollA = -(frame * 3.2) % 960;
  const ribbonScrollB = ((frame * 2.8) % 960) - 480;

  // Act 3 (8.0s - 12.0s): Clinical Proof Matrix & Count-Up Purity Metric
  const specSpring = spring({
    frame: frame - 95,
    fps,
    config: { damping: 15, stiffness: 120 }
  });
  const purityCount = interpolate(frame, [95, 195], [75.0, 98.2], {
    extrapolateLeft: 'clamp',
    extrapolateRight: 'clamp',
    easing: Easing.bezier(0.16, 1, 0.3, 1)
  });

  // Act 4 (12.0s - 15.0s): Climax CTA Pulse
  const ctaSpring = spring({
    frame: frame - 48,
    fps,
    config: { damping: 14, stiffness: 130 }
  });
  const act4Pulse = t > 11.5 ? 1 + Math.sin((t - 11.5) * 5.0) * 0.02 : 1;

  const leftPanelX = -shojiOpen * (width * 0.48);
  const rightPanelX = shojiOpen * (width * 0.48);

  return (
    <AbsoluteFill
      style={{
        backgroundColor: canvas60,
        color: inkText,
        fontFamily: "'Plus Jakarta Sans', sans-serif",
        overflow: 'hidden'
      }}
    >
      {/* Golden Ratio Architectural Hairline Grid */}
      <div
        style={{
          position: 'absolute',
          inset: '48px',
          border: '1.5px solid ' + inkText + '22',
          pointerEvents: 'none'
        }}
      >
        <div
          style={{
            position: 'absolute',
            left: '61.8%',
            top: 0,
            bottom: 0,
            width: '1px',
            backgroundColor: inkText + '1F'
          }}
        />
        <div
          style={{
            position: 'absolute',
            top: '38.2%',
            left: 0,
            right: 0,
            height: '1px',
            backgroundColor: inkText + '1F'
          }}
        />
      </div>

      {/* Top Header Zone: Museum Exhibition Placard */}
      <div
        style={{
          position: 'absolute',
          top: '132px',
          left: '72px',
          right: '72px',
          display: 'flex',
          flexDirection: 'column',
          gap: '10px',
          zIndex: 30
        }}
      >
        <div
          style={{
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'space-between',
            borderBottom: '1.5px solid ' + inkText + '33',
            paddingBottom: '10px'
          }}
        >
          <span
            style={{
              fontFamily: "'JetBrains Mono', monospace",
              fontSize: '20px',
              fontWeight: 700,
              letterSpacing: '3px',
              color: accent10
            }}
          >
            REMOTION TSX LOOM N°06
          </span>
          <span
            style={{
              fontFamily: "'JetBrains Mono', monospace",
              fontSize: '18px',
              color: inkText,
              opacity: 0.72
            }}
          >
            {brand} // PHI 1.618
          </span>
        </div>

        <h1
          style={{
            fontFamily: "'Playfair Display', Georgia, serif",
            fontSize: '60px',
            fontWeight: 700,
            lineHeight: 1.08,
            margin: '8px 0 0 0',
            color: inkText,
            transform: 'translateY(' + ((1 - heroSpring) * 28) + 'px)',
            opacity: heroSpring
          }}
        >
          {productName}
        </h1>
      </div>

      {/* BACK LAYER (WARP): Typographic Ribbon Passing BEHIND the Product */}
      <div
        style={{
          position: 'absolute',
          top: '41%',
          left: '-200px',
          width: '2400px',
          transform: 'translateX(' + ribbonScrollA + 'px) rotate(-7deg)',
          backgroundColor: surface30,
          borderTop: '2px solid ' + inkText + '33',
          borderBottom: '2px solid ' + inkText + '33',
          padding: '16px 0',
          zIndex: 10,
          whiteSpace: 'nowrap'
        }}
      >
        <span
          style={{
            fontFamily: "'JetBrains Mono', monospace",
            fontSize: '28px',
            fontWeight: 700,
            letterSpacing: '5px',
            color: inkText,
            opacity: 0.78
          }}
        >
          {ribbonText} {ribbonText} {ribbonText}
        </span>
      </div>

      {/* MIDDLE LAYER: Architectural Plinth & 3D-Shaded Procedural SVG Hero Flacon */}
      <div
        style={{
          position: 'absolute',
          top: '27%',
          left: '50%',
          transform:
            'translate(-50%, ' +
            floatY +
            'px) rotate(' +
            heroRotate +
            'deg) scale(' +
            (0.86 + heroSpring * 0.14) +
            ')',
          width: '460px',
          height: '650px',
          display: 'flex',
          alignItems: 'center',
          justifyContent: 'center',
          zIndex: 20
        }}
      >
        <div
          style={{
            position: 'absolute',
            width: '400px',
            height: '540px',
            borderRadius: '28px',
            backgroundColor: surface30,
            border: '2px solid ' + inkText + '29',
            boxShadow: '0 28px 60px rgba(24, 21, 18, 0.18)'
          }}
        />
        {/* Built-in Vector 3D-Shaded Apothecary Silk Elixir Flacon (Never Broken Image!) */}
        <svg
          width="340"
          height="520"
          viewBox="0 0 340 520"
          style={{ position: 'relative', filter: 'drop-shadow(0 24px 32px rgba(24,21,18,0.28))' }}
        >
          <defs>
            <linearGradient id="flaconBody" x1="0" y1="0" x2="1" y2="0">
              <stop offset="0%" stopColor="#120E0B" />
              <stop offset="22%" stopColor="#2A2019" />
              <stop offset="48%" stopColor="#5C3B28" />
              <stop offset="78%" stopColor="#241B15" />
              <stop offset="100%" stopColor="#0E0B09" />
            </linearGradient>
            <linearGradient id="brassCollar" x1="0" y1="0" x2="1" y2="0">
              <stop offset="0%" stopColor="#755A2F" />
              <stop offset="35%" stopColor="#F2DCAC" />
              <stop offset="70%" stopColor="#C5A059" />
              <stop offset="100%" stopColor="#584220" />
            </linearGradient>
          </defs>
          {/* Pipette Rubber Bulb */}
          <rect x="136" y="18" width="68" height="74" rx="32" fill="#181615" />
          {/* Brushed Brass Dropper Collar */}
          <rect x="116" y="76" width="108" height="48" rx="8" fill="url(#brassCollar)" />
          {/* Bottle Neck */}
          <rect x="128" y="122" width="84" height="28" fill="#1A1410" />
          {/* Main Amber Glass Flacon Body */}
          <rect
            x="44"
            y="144"
            width="252"
            height="344"
            rx="42"
            fill="url(#flaconBody)"
            stroke="#FFF2DC"
            strokeOpacity="0.35"
            strokeWidth="2.5"
          />
          {/* Left Softbox Specular Highlight */}
          <rect x="64" y="172" width="24" height="288" rx="12" fill="#FFF8EC" fillOpacity="0.26" />
          {/* Archival Cotton Paper Label */}
          <rect x="68" y="218" width="204" height="206" fill={canvas60} />
          <rect
            x="76"
            y="226"
            width="188"
            height="190"
            fill="none"
            stroke={accent10}
            strokeWidth="2"
          />
          <text
            x="170"
            y="262"
            textAnchor="middle"
            fill={accent10}
            fontFamily="'JetBrains Mono', monospace"
            fontSize="13"
            fontWeight="700"
            letterSpacing="2"
          >
            {brand}
          </text>
          <text
            x="170"
            y="314"
            textAnchor="middle"
            fill={inkText}
            fontFamily="'Playfair Display', Georgia, serif"
            fontSize="24"
            fontWeight="700"
          >
            {productName}
          </text>
          <line x1="108" y1="338" x2="232" y2="338" stroke={accent10} strokeWidth="1.5" />
          <text
            x="170"
            y="366"
            textAnchor="middle"
            fill={inkText}
            fillOpacity="0.76"
            fontFamily="'Plus Jakarta Sans', sans-serif"
            fontSize="11"
            fontWeight="600"
            letterSpacing="1"
          >
            PURE MULBERRY SILK PEPTIDE
          </text>
          <text
            x="170"
            y="394"
            textAnchor="middle"
            fill={inkText}
            fillOpacity="0.55"
            fontFamily="'JetBrains Mono', monospace"
            fontSize="10"
            fontWeight="600"
          >
            50 ML · 1.7 FL.OZ.
          </text>
        </svg>
      </div>

      {/* FRONT LAYER (WEFT): Counter-Scrolling Typographic Ribbon Passing IN FRONT of the Product */}
      <div
        style={{
          position: 'absolute',
          top: '55%',
          left: '-240px',
          width: '2400px',
          transform: 'translateX(' + ribbonScrollB + 'px) rotate(6deg)',
          backgroundColor: accent10,
          color: canvas60,
          padding: '14px 0',
          boxShadow: '0 14px 28px rgba(24, 21, 18, 0.22)',
          zIndex: 25,
          whiteSpace: 'nowrap'
        }}
      >
        <span
          style={{
            fontFamily: "'Plus Jakarta Sans', sans-serif",
            fontSize: '26px',
            fontWeight: 800,
            letterSpacing: '4px'
          }}
        >
          {spec1.toUpperCase()} • {spec2.toUpperCase()} • {spec1.toUpperCase()} •
        </span>
      </div>

      {/* Act 3 Commercial Proof & Live Count-Up Spec Callout Card */}
      <Sequence from={45}>
        <div
          style={{
            position: 'absolute',
            bottom: '335px',
            left: '72px',
            right: '72px',
            display: 'flex',
            flexDirection: 'column',
            gap: '16px',
            transform: 'translateY(' + ((1 - specSpring) * 32) + 'px)',
            opacity: Math.max(0.85, specSpring),
            zIndex: 30
          }}
        >
          <div
            style={{
              backgroundColor: surface30,
              border: '1.5px solid ' + inkText + '2E',
              borderRadius: '18px',
              padding: '22px 26px',
              display: 'flex',
              alignItems: 'center',
              justifyContent: 'space-between',
              boxShadow: '0 14px 32px rgba(24, 21, 18, 0.12)'
            }}
          >
            <div style={{ display: 'flex', flexDirection: 'column', gap: '6px', maxWidth: '68%' }}>
              <div style={{ display: 'flex', alignItems: 'center', gap: '8px' }}>
                <ShieldCheck size={24} color={accent10} />
                <span
                  style={{
                    fontFamily: "'JetBrains Mono', monospace",
                    fontSize: '18px',
                    fontWeight: 700,
                    color: accent10,
                    letterSpacing: '2px'
                  }}
                >
                  CLINICAL SILK MATRIX
                </span>
              </div>
              <span style={{ fontSize: '25px', fontWeight: 700, color: inkText }}>{spec1}</span>
              <span style={{ fontSize: '20px', color: inkText, opacity: 0.78 }}>{spec2}</span>
            </div>
            <div
              style={{
                backgroundColor: inkText,
                color: canvas60,
                borderRadius: '14px',
                padding: '16px 22px',
                textAlign: 'center'
              }}
            >
              <div style={{ fontSize: '34px', fontWeight: 800, fontFamily: "'JetBrains Mono', monospace" }}>
                {purityCount.toFixed(1)}%
              </div>
              <div style={{ fontSize: '14px', letterSpacing: '2px', opacity: 0.8 }}>BIO-PURITY</div>
            </div>
          </div>
        </div>
      </Sequence>

      {/* Act 4 Bottom Safe-Zone Affiliate CTA Footer */}
      <div
        style={{
          position: 'absolute',
          bottom: '180px',
          left: '72px',
          right: '72px',
          transform: 'scale(' + (0.92 + ctaSpring * 0.08) * act4Pulse + ')',
          opacity: ctaSpring,
          zIndex: 35
        }}
      >
        <div
          style={{
            backgroundColor: inkText,
            color: canvas60,
            borderRadius: '18px',
            padding: '24px 28px',
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'space-between',
            border: '2px solid ' + accent10,
            boxShadow: '0 18px 38px rgba(24, 21, 18, 0.24)'
          }}
        >
          <div style={{ display: 'flex', alignItems: 'center', gap: '14px' }}>
            <Sparkles size={28} color={accent10} />
            <div>
              <div style={{ fontSize: '23px', fontWeight: 800, letterSpacing: '1px' }}>{ctaText}</div>
              <div style={{ fontSize: '16px', opacity: 0.75, fontFamily: "'JetBrains Mono', monospace" }}>
                GARANSI ORISINAL · FREE SILK TRAVEL SACHET
              </div>
            </div>
          </div>
          <ArrowUpRight size={32} color={accent10} />
        </div>
      </div>

      {/* Shoji Architectural Lattice Doors (Left & Right Sliding Aperture) */}
      <div
        style={{
          position: 'absolute',
          top: 0,
          bottom: 0,
          left: 0,
          width: '50%',
          backgroundColor: surface30,
          borderRight: '4px solid ' + inkText,
          transform: 'translateX(' + leftPanelX + 'px)',
          zIndex: 40,
          opacity: 1 - shojiOpen * 0.92
        }}
      />
      <div
        style={{
          position: 'absolute',
          top: 0,
          bottom: 0,
          right: 0,
          width: '50%',
          backgroundColor: surface30,
          borderLeft: '4px solid ' + inkText,
          transform: 'translateX(' + rightPanelX + 'px)',
          zIndex: 40,
          opacity: 1 - shojiOpen * 0.92
        }}
      />
    </AbsoluteFill>
  );
};

export const RemotionRoot: React.FC = () => {
  return (
    <Composition
      id="TypographicLoomMasterpiece"
      component={TypographicLoomMasterpiece}
      durationInFrames={450}
      fps={30}
      width={1080}
      height={1920}
    />
  );
};

export default TypographicLoomMasterpiece;
"""

    /**
     * REMOTION V8 01 — Kinetic Product Launch (9:16)
     * Uses <TransitionSeries> + slide/fade/clockWipe + spring({ config: { damping: 18, stiffness: 220 } })
     * + Dual-Format shorthand props & sfxCues + 5-Layer Visual Depth Stack.
     */
    const val REMOTION_V8_01_KINETIC_PRODUCT_LAUNCH_TSX = """/*<studio-meta>
{
  "schemaVersion": 80,
  "title": "Remotion v8 — Kinetic Product Launch (9:16)",
  "defaultDurationSeconds": 12,
  "props": {
    "brand": "AETHERIA AUDIO",
    "headline": "SONIC ARCHITECTURE",
    "subheadline": "Planar Magnetic Reference Monitor N°08",
    "spec1": "0.02% Total Harmonic Distortion",
    "spec2": "CNC Aerospace Titanium Chassis",
    "ctaText": "PRE-ORDER BATCH 08 — FREE DAC CABLE",
    "bgPrimary": "#070A12",
    "bgSecondary": "#111A2E",
    "accentColor": "#38BDF8",
    "textPrimary": "#F8FAFC"
  },
  "sfxCues": [
    { "atSeconds": 0.15, "cue": "whoosh-cinematic", "intensity": 0.80 },
    { "atSeconds": 1.10, "cue": "ui-pop", "intensity": 0.72 },
    { "atSeconds": 3.80, "cue": "impact-sub", "intensity": 0.85 },
    { "atSeconds": 7.60, "cue": "shutter-snap", "intensity": 0.75 },
    { "atSeconds": 9.80, "cue": "chime-resolve", "intensity": 0.78 }
  ]
}
</studio-meta>*/

import React from 'react';
import {
  AbsoluteFill,
  useCurrentFrame,
  useVideoConfig,
  spring,
  interpolate,
  interpolateColors,
  Easing,
  Composition
} from 'remotion';
import { TransitionSeries, linearTiming } from '@remotion/transitions';
import { slide } from '@remotion/transitions/slide';
import { clockWipe } from '@remotion/transitions/clock-wipe';
import { Circle, Star } from '@remotion/shapes';
import { noise2D } from '@remotion/noise';
import { Sparkles, ShieldCheck, ArrowUpRight, Zap, Layers } from 'lucide-react';

const AmbientLayer: React.FC<{ bgA: string; bgB: string; accent: string; frame: number }> = ({
  bgA,
  bgB,
  accent,
  frame
}) => {
  const ox = noise2D('orb-x', frame * 0.008, 0) * 90;
  const oy = noise2D('orb-y', 0, frame * 0.008) * 90;
  return (
    <AbsoluteFill
      style={{
        background: `linear-gradient(160deg, ${'$'}{bgA} 0%, ${'$'}{bgB} 55%, ${'$'}{bgA} 100%)`,
        overflow: 'hidden'
      }}
    >
      <div
        style={{
          position: 'absolute',
          top: 260 + oy,
          left: 140 + ox,
          width: 720,
          height: 720,
          borderRadius: '50%',
          background: `radial-gradient(circle, ${'$'}{accent}33 0%, transparent 70%)`
        }}
      />
      <div
        style={{
          position: 'absolute',
          inset: 56,
          border: '1px solid rgba(248,250,252,0.10)',
          borderRadius: 28
        }}
      />
    </AbsoluteFill>
  );
};

const SceneHook: React.FC<Record<string, any>> = (P) => {
  const frame = useCurrentFrame();
  const { fps } = useVideoConfig();
  const kTitle = spring({ frame, fps, config: { damping: 18, stiffness: 220, mass: 0.9 } });
  const kBadge = spring({ frame: frame - 8, fps, config: { damping: 14, stiffness: 180 } });
  const ringRot = frame * 1.4;

  return (
    <AbsoluteFill style={{ padding: '210px 140px 340px 76px', color: P.textPrimary, fontFamily: "'Plus Jakarta Sans', sans-serif" }}>
      <AmbientLayer bgA={P.bgPrimary} bgB={P.bgSecondary} accent={P.accentColor} frame={frame} />
      <div style={{ position: 'relative', zIndex: 10, display: 'flex', flexDirection: 'column', height: '100%', justifyContent: 'space-between' }}>
        <div
          style={{
            display: 'inline-flex',
            alignItems: 'center',
            gap: 12,
            alignSelf: 'flex-start',
            padding: '12px 22px',
            borderRadius: 999,
            backgroundColor: 'rgba(255,255,255,0.08)',
            border: `1.5px solid ${'$'}{P.accentColor}66`,
            transform: `scale(${'$'}{0.85 + kBadge * 0.15})`,
            opacity: kBadge
          }}
        >
          <Zap size={22} color={P.accentColor} />
          <span style={{ fontFamily: "'JetBrains Mono', monospace", fontSize: 18, fontWeight: 700, letterSpacing: '0.14em' }}>
            {P.brand} // N°08
          </span>
        </div>

        <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'center', position: 'relative', height: 520 }}>
          <div style={{ position: 'absolute', transform: `rotate(${'$'}{ringRot}deg)` }}>
            <Circle radius={210} fill="none" stroke={P.accentColor} strokeWidth={3} />
          </div>
          <div style={{ position: 'absolute', transform: `rotate(${'$'}{-ringRot * 0.7}deg) scale(${'$'}{0.8 + kTitle * 0.2})` }}>
            <Star points={8} innerRadius={110} outerRadius={155} fill={`${'$'}{P.accentColor}22`} stroke={P.accentColor} strokeWidth={2} />
          </div>
          <div
            style={{
              width: 240,
              height: 240,
              borderRadius: 56,
              background: `linear-gradient(135deg, ${'$'}{P.accentColor} 0%, #1E293B 100%)`,
              display: 'flex',
              alignItems: 'center',
              justifyContent: 'center',
              boxShadow: `0 28px 64px ${'$'}{P.accentColor}44`,
              transform: `scale(${'$'}{0.75 + kTitle * 0.25})`
            }}
          >
            <Layers size={108} color="#04101C" />
          </div>
        </div>

        <div style={{ transform: `translateY(${'$'}{(1 - kTitle) * 48}px)`, opacity: kTitle }}>
          <div style={{ fontSize: 76, fontWeight: 800, lineHeight: 0.98, letterSpacing: '-0.03em' }}>{P.headline}</div>
          <div style={{ fontSize: 28, fontWeight: 500, opacity: 0.78, marginTop: 18 }}>{P.subheadline}</div>
        </div>
      </div>
    </AbsoluteFill>
  );
};

const SceneSpecs: React.FC<Record<string, any>> = (P) => {
  const frame = useCurrentFrame();
  const { fps } = useVideoConfig();
  const kCard1 = spring({ frame: frame - 4, fps, config: { damping: 18, stiffness: 200 } });
  const kCard2 = spring({ frame: frame - 14, fps, config: { damping: 18, stiffness: 200 } });
  const freqMetric = interpolate(frame, [0, 75], [12.0, 99.8], {
    extrapolateLeft: 'clamp',
    extrapolateRight: 'clamp',
    easing: Easing.bezier(0.16, 1, 0.3, 1)
  });

  return (
    <AbsoluteFill style={{ padding: '210px 140px 340px 76px', color: P.textPrimary, fontFamily: "'Plus Jakarta Sans', sans-serif" }}>
      <AmbientLayer bgA={P.bgSecondary} bgB={P.bgPrimary} accent={P.accentColor} frame={frame + 120} />
      <div style={{ position: 'relative', zIndex: 10, display: 'flex', flexDirection: 'column', gap: 28, height: '100%', justifyContent: 'center' }}>
        <div style={{ fontFamily: "'JetBrains Mono', monospace", fontSize: 20, color: P.accentColor, letterSpacing: '0.16em', fontWeight: 700 }}>
          ACOUSTIC TELEMETRY // VERIFIED
        </div>
        <div style={{ fontSize: 96, fontWeight: 800, fontFamily: "'JetBrains Mono', monospace", color: P.textPrimary }}>
          {freqMetric.toFixed(1)}%
        </div>

        <div
          style={{
            padding: '32px 34px',
            borderRadius: 26,
            backgroundColor: 'rgba(255,255,255,0.07)',
            border: '1.5px solid rgba(255,255,255,0.18)',
            transform: `translateX(${'$'}{(1 - kCard1) * -60}px)`,
            opacity: kCard1
          }}
        >
          <div style={{ fontSize: 18, fontFamily: "'JetBrains Mono', monospace", color: P.accentColor }}>SPEC 01 // TRANSDUCER</div>
          <div style={{ fontSize: 34, fontWeight: 700, marginTop: 8 }}>{P.spec1}</div>
        </div>

        <div
          style={{
            padding: '32px 34px',
            borderRadius: 26,
            backgroundColor: 'rgba(255,255,255,0.07)',
            border: '1.5px solid rgba(255,255,255,0.18)',
            transform: `translateX(${'$'}{(1 - kCard2) * 60}px)`,
            opacity: kCard2
          }}
        >
          <div style={{ fontSize: 18, fontFamily: "'JetBrains Mono', monospace", color: P.accentColor }}>SPEC 02 // ENCLOSURE</div>
          <div style={{ fontSize: 34, fontWeight: 700, marginTop: 8 }}>{P.spec2}</div>
        </div>
      </div>
    </AbsoluteFill>
  );
};

const SceneClimaxCta: React.FC<Record<string, any>> = (P) => {
  const frame = useCurrentFrame();
  const { fps } = useVideoConfig();
  const kIn = spring({ frame, fps, config: { damping: 16, stiffness: 180 } });
  const badgeCol = interpolateColors(frame, [0, 60], [P.accentColor, '#34D399']);

  return (
    <AbsoluteFill style={{ padding: '210px 140px 340px 76px', color: P.textPrimary, fontFamily: "'Plus Jakarta Sans', sans-serif" }}>
      <AmbientLayer bgA={P.bgPrimary} bgB={P.bgSecondary} accent={badgeCol} frame={frame + 240} />
      <div style={{ position: 'relative', zIndex: 10, display: 'flex', flexDirection: 'column', height: '100%', justifyContent: 'space-between' }}>
        <div style={{ display: 'flex', alignItems: 'center', gap: 12 }}>
          <ShieldCheck size={28} color={badgeCol} />
          <span style={{ fontFamily: "'JetBrains Mono', monospace", fontSize: 20, fontWeight: 700, color: badgeCol }}>
            LIMITED STUDIO ALLOCATION
          </span>
        </div>

        <div style={{ transform: `scale(${'$'}{0.9 + kIn * 0.1})`, opacity: kIn }}>
          <div style={{ fontSize: 78, fontWeight: 800, lineHeight: 1.02 }}>{P.brand}</div>
          <div style={{ fontSize: 44, fontWeight: 700, color: badgeCol, marginTop: 14 }}>{P.headline}</div>
        </div>

        <div
          style={{
            padding: '28px 32px',
            borderRadius: 24,
            backgroundColor: P.accentColor,
            color: '#04101C',
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'space-between',
            transform: `translateY(${'$'}{(1 - kIn) * 40}px)`,
            boxShadow: `0 24px 48px ${'$'}{P.accentColor}44`
          }}
        >
          <div style={{ display: 'flex', alignItems: 'center', gap: 14 }}>
            <Sparkles size={30} color="#04101C" />
            <span style={{ fontSize: 26, fontWeight: 800 }}>{P.ctaText}</span>
          </div>
          <ArrowUpRight size={34} color="#04101C" />
        </div>
      </div>
    </AbsoluteFill>
  );
};

export const KineticProductLaunchV8: React.FC<Record<string, any>> = (rawProps) => {
  const P = {
    brand: rawProps.brand || 'AETHERIA AUDIO',
    headline: rawProps.headline || 'SONIC ARCHITECTURE',
    subheadline: rawProps.subheadline || 'Planar Magnetic Reference Monitor N°08',
    spec1: rawProps.spec1 || '0.02% Total Harmonic Distortion',
    spec2: rawProps.spec2 || 'CNC Aerospace Titanium Chassis',
    ctaText: rawProps.ctaText || 'PRE-ORDER BATCH 08 — FREE DAC CABLE',
    bgPrimary: rawProps.bgPrimary || '#070A12',
    bgSecondary: rawProps.bgSecondary || '#111A2E',
    accentColor: rawProps.accentColor || '#38BDF8',
    textPrimary: rawProps.textPrimary || '#F8FAFC'
  };
  const { width, height } = useVideoConfig();

  return (
    <AbsoluteFill style={{ backgroundColor: P.bgPrimary }}>
      <TransitionSeries>
        <TransitionSeries.Sequence durationInFrames={135}>
          <SceneHook {...P} />
        </TransitionSeries.Sequence>
        <TransitionSeries.Transition
          presentation={slide({ direction: 'from-right' })}
          timing={linearTiming({ durationInFrames: 18 })}
        />
        <TransitionSeries.Sequence durationInFrames={135}>
          <SceneSpecs {...P} />
        </TransitionSeries.Sequence>
        <TransitionSeries.Transition
          presentation={clockWipe({ width, height })}
          timing={linearTiming({ durationInFrames: 20 })}
        />
        <TransitionSeries.Sequence durationInFrames={128}>
          <SceneClimaxCta {...P} />
        </TransitionSeries.Sequence>
      </TransitionSeries>
    </AbsoluteFill>
  );
};

export const RemotionRoot: React.FC = () => (
  <Composition
    id="KineticProductLaunchV8"
    component={KineticProductLaunchV8}
    durationInFrames={360}
    fps={30}
    width={1080}
    height={1920}
  />
);

export default KineticProductLaunchV8;
"""

    /**
     * REMOTION V8 02 — Editorial Data & Motion Story (9:16)
     * Uses @remotion/paths (evolvePath, getPointAtLength), @remotion/shapes (Pie, Rect),
     * @remotion/noise (noise2D), and OKLab interpolateColors.
     */
    const val REMOTION_V8_02_EDITORIAL_DATA_STORY_TSX = """/*<studio-meta>
{
  "schemaVersion": 80,
  "title": "Remotion v8 — Editorial Data & Motion Story (9:16)",
  "defaultDurationSeconds": 12,
  "props": {
    "issueTag": "ANNUAL TELEMETRY REPORT // 2026",
    "headline": "RENEWABLE GRID VELOCITY",
    "subtitle": "Kurva efisiensi penyimpanan energi solid-state meningkat 3.4x dalam 24 bulan.",
    "peakMetric": 94.6,
    "bgPrimary": "#F4F1EA",
    "bgSecondary": "#E7E0D3",
    "accentColor": "#0284C7",
    "inkColor": "#0F172A"
  },
  "sfxCues": [
    { "atSeconds": 0.15, "cue": "paper-fold", "intensity": 0.75 },
    { "atSeconds": 2.40, "cue": "click-soft", "intensity": 0.70 },
    { "atSeconds": 6.20, "cue": "whoosh-cinematic", "intensity": 0.74 },
    { "atSeconds": 9.80, "cue": "chime-resolve", "intensity": 0.72 }
  ]
}
</studio-meta>*/

import React from 'react';
import {
  AbsoluteFill,
  useCurrentFrame,
  useVideoConfig,
  spring,
  interpolate,
  interpolateColors,
  Easing,
  Composition
} from 'remotion';
import { evolvePath, getLength, getPointAtLength } from '@remotion/paths';
import { Pie } from '@remotion/shapes';
import { noise2D } from '@remotion/noise';
import { TrendingUp, BarChart2, CheckCircle2 } from 'lucide-react';

const CHART_PATH = 'M 60 360 C 210 340, 280 220, 420 230 C 560 240, 650 95, 840 64';

export const EditorialDataStoryV8: React.FC<Record<string, any>> = (rawProps) => {
  const frame = useCurrentFrame();
  const { fps } = useVideoConfig();

  const P = {
    issueTag: rawProps.issueTag || 'ANNUAL TELEMETRY REPORT // 2026',
    headline: rawProps.headline || 'RENEWABLE GRID VELOCITY',
    subtitle: rawProps.subtitle || 'Kurva efisiensi penyimpanan energi solid-state meningkat 3.4x dalam 24 bulan.',
    peakMetric: Number(rawProps.peakMetric ?? 94.6),
    bgPrimary: rawProps.bgPrimary || '#F4F1EA',
    bgSecondary: rawProps.bgSecondary || '#E7E0D3',
    accentColor: rawProps.accentColor || '#0284C7',
    inkColor: rawProps.inkColor || '#0F172A'
  };

  const kHeader = spring({ frame, fps, config: { damping: 20, stiffness: 180 } });
  const pathProgress = interpolate(frame, [18, 165], [0, 1], {
    extrapolateLeft: 'clamp',
    extrapolateRight: 'clamp',
    easing: Easing.bezier(0.16, 1, 0.3, 1)
  });

  const evolved = evolvePath(pathProgress, CHART_PATH);
  const totalLen = getLength(CHART_PATH);
  const tipPoint = getPointAtLength(CHART_PATH, totalLen * pathProgress);

  const liveMetric = interpolate(pathProgress, [0, 1], [28.0, P.peakMetric]);
  const liveColor = interpolateColors(pathProgress, [0, 0.5, 1], ['#64748B', P.accentColor, '#059669']);
  const driftY = noise2D('card-drift', frame * 0.01, 1) * 8;

  return (
    <AbsoluteFill
      style={{
        backgroundColor: P.bgPrimary,
        color: P.inkColor,
        fontFamily: "'Plus Jakarta Sans', sans-serif",
        padding: '210px 140px 340px 76px',
        display: 'flex',
        flexDirection: 'column',
        justifyContent: 'space-between'
      }}
    >
      {/* Header Editorial Placard */}
      <div style={{ transform: `translateY(${'$'}{(1 - kHeader) * 30}px)`, opacity: kHeader }}>
        <div
          style={{
            display: 'inline-flex',
            alignItems: 'center',
            gap: 10,
            padding: '10px 18px',
            borderRadius: 12,
            backgroundColor: P.bgSecondary,
            border: `1.5px solid ${'$'}{P.inkColor}22`
          }}
        >
          <BarChart2 size={20} color={P.accentColor} />
          <span style={{ fontFamily: "'JetBrains Mono', monospace", fontSize: 17, fontWeight: 700, letterSpacing: '0.12em' }}>
            {P.issueTag}
          </span>
        </div>
        <div style={{ fontSize: 66, fontWeight: 800, lineHeight: 1.02, letterSpacing: '-0.03em', marginTop: 22 }}>
          {P.headline}
        </div>
        <div style={{ fontSize: 25, fontWeight: 500, opacity: 0.76, marginTop: 14, lineHeight: 1.4 }}>
          {P.subtitle}
        </div>
      </div>

      {/* SVG Spline Chart Card with @remotion/paths evolvePath */}
      <div
        style={{
          backgroundColor: '#FFFFFF',
          borderRadius: 28,
          padding: '32px 28px',
          border: `1.5px solid ${'$'}{P.inkColor}1A`,
          boxShadow: '0 24px 52px rgba(15,23,42,0.08)',
          transform: `translateY(${'$'}{driftY}px)`
        }}
      >
        <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', marginBottom: 16 }}>
          <div>
            <div style={{ fontFamily: "'JetBrains Mono', monospace", fontSize: 16, opacity: 0.65 }}>EFFICIENCY INDEX</div>
            <div style={{ fontSize: 58, fontWeight: 800, fontFamily: "'JetBrains Mono', monospace", color: liveColor }}>
              {liveMetric.toFixed(1)}%
            </div>
          </div>
          <Pie radius={46} progress={pathProgress} fill={liveColor} stroke={P.bgSecondary} strokeWidth={2} />
        </div>

        <svg width="860" height="400" viewBox="0 0 900 420" style={{ width: '100%', height: 320, overflow: 'visible' }}>
          <line x1="60" y1="90" x2="840" y2="90" stroke="#E2E8F0" strokeWidth="2" strokeDasharray="8 8" />
          <line x1="60" y1="220" x2="840" y2="220" stroke="#E2E8F0" strokeWidth="2" strokeDasharray="8 8" />
          <line x1="60" y1="360" x2="840" y2="360" stroke="#CBD5E1" strokeWidth="2.5" />
          <path
            d={CHART_PATH}
            fill="none"
            stroke={liveColor}
            strokeWidth="9"
            strokeLinecap="round"
            strokeDasharray={evolved.strokeDasharray}
            strokeDashoffset={evolved.strokeDashoffset}
          />
          <circle cx={tipPoint.x} cy={tipPoint.y} r="14" fill={liveColor} stroke="#FFFFFF" strokeWidth="5" />
        </svg>
      </div>

      {/* Bottom Safe-Zone Summary Footer */}
      <div
        style={{
          backgroundColor: P.inkColor,
          color: P.bgPrimary,
          borderRadius: 22,
          padding: '24px 28px',
          display: 'flex',
          alignItems: 'center',
          justifyContent: 'space-between'
        }}
      >
        <div style={{ display: 'flex', alignItems: 'center', gap: 14 }}>
          <CheckCircle2 size={28} color={liveColor} />
          <div>
            <div style={{ fontSize: 22, fontWeight: 700 }}>VERIFIED TELEMETRY BENCHMARK</div>
            <div style={{ fontSize: 16, opacity: 0.72, fontFamily: "'JetBrains Mono', monospace" }}>
              ZERO CARBON DRIFT • DETERMINISTIC PATH ENGINE
            </div>
          </div>
        </div>
        <TrendingUp size={30} color={liveColor} />
      </div>
    </AbsoluteFill>
  );
};

export const RemotionRoot: React.FC = () => (
  <Composition
    id="EditorialDataStoryV8"
    component={EditorialDataStoryV8}
    durationInFrames={360}
    fps={30}
    width={1080}
    height={1920}
  />
);

export default EditorialDataStoryV8;
"""

    /**
     * REMOTION V8 03 — Hybrid React + Three.js 3D Stage (9:16)
     * Combines deterministic Three.js WebGL/Canvas rendering inside React useEffect([frame])
     * with Remotion spring typography & glass HUD overlay.
     */
    const val REMOTION_V8_03_HYBRID_THREE_3D_STAGE_TSX = """/*<studio-meta>
{
  "schemaVersion": 80,
  "title": "Remotion v8 — Hybrid React + Three.js 3D Stage (9:16)",
  "defaultDurationSeconds": 12,
  "props": {
    "brand": "CHRONOS ATELIER",
    "headline": "ORBITAL GYRO TOURBILLON",
    "subheadline": "Deterministic Three.js 3D Stage inside Remotion React/TSX",
    "ctaText": "EXPLORE CALIBRE 08 ARCHITECTURE",
    "bgPrimary": "#060911",
    "accentColor": "#38BDF8",
    "goldColor": "#F59E0B",
    "textPrimary": "#F8FAFC"
  },
  "sfxCues": [
    { "atSeconds": 0.15, "cue": "whoosh-cinematic", "intensity": 0.78 },
    { "atSeconds": 2.00, "cue": "click-soft", "intensity": 0.72 },
    { "atSeconds": 5.50, "cue": "impact-sub", "intensity": 0.82 },
    { "atSeconds": 9.50, "cue": "chime-resolve", "intensity": 0.76 }
  ]
}
</studio-meta>*/

import React, { useEffect, useRef } from 'react';
import {
  AbsoluteFill,
  useCurrentFrame,
  useVideoConfig,
  spring,
  interpolate,
  Composition
} from 'remotion';
import * as THREE from 'three';
import { Compass, Sparkles, ArrowUpRight, Cpu } from 'lucide-react';

export const HybridThreeStageV8: React.FC<Record<string, any>> = (rawProps) => {
  const frame = useCurrentFrame();
  const { fps, width, height } = useVideoConfig();
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const rigRef = useRef<any>(null);

  const P = {
    brand: rawProps.brand || 'CHRONOS ATELIER',
    headline: rawProps.headline || 'ORBITAL GYRO TOURBILLON',
    subheadline: rawProps.subheadline || 'Deterministic Three.js 3D Stage inside Remotion React/TSX',
    ctaText: rawProps.ctaText || 'EXPLORE CALIBRE 08 ARCHITECTURE',
    bgPrimary: rawProps.bgPrimary || '#060911',
    accentColor: rawProps.accentColor || '#38BDF8',
    goldColor: rawProps.goldColor || '#F59E0B',
    textPrimary: rawProps.textPrimary || '#F8FAFC'
  };

  const kIntro = spring({ frame, fps, config: { damping: 20, stiffness: 140, mass: 1.1 } });
  const kHud = spring({ frame: frame - 18, fps, config: { damping: 18, stiffness: 180 } });
  const rpmMetric = Math.round(interpolate(frame, [0, 180], [1400, 28800], { extrapolateRight: 'clamp' }));

  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas || !THREE || !THREE.Scene) return;

    if (!rigRef.current) {
      let renderer: any = null;
      try {
        renderer = new THREE.WebGLRenderer({ canvas, antialias: true, alpha: true, preserveDrawingBuffer: true });
        renderer.setSize(width, height, false);
      } catch (_) {
        renderer = null;
      }

      const scene = new THREE.Scene();
      const camera = new THREE.PerspectiveCamera(40, width / height, 0.1, 100);
      camera.position.set(0, 0.3, 6.2);

      const keyLight = new THREE.DirectionalLight(0xffffff, 1.35);
      keyLight.position.set(4, 6, 5);
      scene.add(keyLight);

      const rimLight = new THREE.PointLight(0x38bdf8, 1.6, 18);
      rimLight.position.set(-4, -3, 3);
      scene.add(rimLight);

      const ambLight = new THREE.AmbientLight(0x334155, 0.9);
      scene.add(ambLight);

      const group = new THREE.Group();
      const coreGeo = new THREE.OctahedronGeometry(1.05, 1);
      const coreMat = new THREE.MeshStandardMaterial({ color: 0x38bdf8, metalness: 0.75, roughness: 0.2 });
      const coreMesh = new THREE.Mesh(coreGeo, coreMat);
      group.add(coreMesh);

      const ringGeo1 = new THREE.TorusGeometry(1.65, 0.07, 20, 72);
      const ringMat1 = new THREE.MeshStandardMaterial({ color: 0xf59e0b, metalness: 0.85, roughness: 0.18 });
      const ring1 = new THREE.Mesh(ringGeo1, ringMat1);
      group.add(ring1);

      const ringGeo2 = new THREE.TorusGeometry(2.05, 0.05, 18, 72);
      const ringMat2 = new THREE.MeshStandardMaterial({ color: 0xe2e8f0, metalness: 0.8, roughness: 0.25 });
      const ring2 = new THREE.Mesh(ringGeo2, ringMat2);
      group.add(ring2);

      scene.add(group);
      rigRef.current = { renderer, scene, camera, group, coreMesh, ring1, ring2 };
    }

    const rig = rigRef.current;
    const t = frame / Math.max(1, fps);
    if (rig && rig.renderer) {
      const scaleVal = Math.max(0.1, 0.65 + kIntro * 0.35);
      rig.group.scale.set(scaleVal, scaleVal, scaleVal);
      rig.coreMesh.rotation.y = t * 1.1;
      rig.coreMesh.rotation.x = t * 0.7;
      rig.ring1.rotation.x = Math.PI * 0.32 + t * 0.9;
      rig.ring1.rotation.y = t * 0.5;
      rig.ring2.rotation.y = -t * 0.8;
      rig.ring2.rotation.z = Math.PI * 0.25 + t * 0.4;
      rig.renderer.render(rig.scene, rig.camera);
    } else if (canvas) {
      // Software 2D Canvas Fallback if WebGL context is unavailable in headless environment
      const ctx = canvas.getContext('2d');
      if (ctx) {
        ctx.clearRect(0, 0, width, height);
        const cx = width * 0.5;
        const cy = height * 0.48;
        ctx.save();
        ctx.translate(cx, cy);
        ctx.strokeStyle = P.goldColor;
        ctx.lineWidth = 8;
        ctx.beginPath();
        ctx.ellipse(0, 0, 290, 170, t * 0.8, 0, Math.PI * 2);
        ctx.stroke();
        ctx.strokeStyle = P.accentColor;
        ctx.lineWidth = 6;
        ctx.beginPath();
        ctx.ellipse(0, 0, 220, 250, -t * 0.6, 0, Math.PI * 2);
        ctx.stroke();
        ctx.restore();
      }
    }
  }, [frame, fps, width, height, kIntro, P.accentColor, P.goldColor]);

  return (
    <AbsoluteFill
      style={{
        background: `radial-gradient(circle at 50% 45%, #13203B 0%, ${'$'}{P.bgPrimary} 72%)`,
        color: P.textPrimary,
        fontFamily: "'Plus Jakarta Sans', sans-serif"
      }}
    >
      {/* Layer 2: Deterministic Three.js Canvas */}
      <canvas
        ref={canvasRef}
        width={width}
        height={height}
        style={{ position: 'absolute', inset: 0, width: '100%', height: '100%' }}
      />

      {/* Layer 3: Safe-Zone Broadcast Glass HUD Overlay */}
      <AbsoluteFill
        style={{
          padding: '210px 140px 340px 76px',
          display: 'flex',
          flexDirection: 'column',
          justifyContent: 'space-between',
          pointerEvents: 'none'
        }}
      >
        <div style={{ transform: `translateY(${'$'}{(1 - kIntro) * -32}px)`, opacity: kIntro }}>
          <div
            style={{
              display: 'inline-flex',
              alignItems: 'center',
              gap: 10,
              padding: '10px 20px',
              borderRadius: 999,
              backgroundColor: 'rgba(15,23,42,0.72)',
              border: `1.5px solid ${'$'}{P.accentColor}66`
            }}
          >
            <Compass size={20} color={P.accentColor} />
            <span style={{ fontFamily: "'JetBrains Mono', monospace", fontSize: 17, fontWeight: 700, letterSpacing: '0.14em' }}>
              {P.brand} // THREE.JS + REACT
            </span>
          </div>
          <div style={{ fontSize: 64, fontWeight: 800, lineHeight: 1.02, marginTop: 20, letterSpacing: '-0.03em' }}>
            {P.headline}
          </div>
          <div style={{ fontSize: 24, opacity: 0.78, marginTop: 10 }}>{P.subheadline}</div>
        </div>

        <div
          style={{
            display: 'flex',
            flexDirection: 'column',
            gap: 18,
            transform: `translateY(${'$'}{(1 - kHud) * 36}px)`,
            opacity: kHud
          }}
        >
          <div
            style={{
              backgroundColor: 'rgba(15,23,42,0.78)',
              border: '1.5px solid rgba(255,255,255,0.16)',
              borderRadius: 24,
              padding: '24px 28px',
              display: 'flex',
              alignItems: 'center',
              justifyContent: 'space-between'
            }}
          >
            <div style={{ display: 'flex', alignItems: 'center', gap: 14 }}>
              <Cpu size={32} color={P.goldColor} />
              <div>
                <div style={{ fontFamily: "'JetBrains Mono', monospace", fontSize: 16, color: P.goldColor }}>
                  ESCAPEMENT FREQUENCY
                </div>
                <div style={{ fontSize: 26, fontWeight: 700 }}>Bi-Axial Titanium Cage</div>
              </div>
            </div>
            <div style={{ fontFamily: "'JetBrains Mono', monospace", fontSize: 38, fontWeight: 800, color: P.accentColor }}>
              {rpmMetric} VPH
            </div>
          </div>

          <div
            style={{
              backgroundColor: P.accentColor,
              color: '#04101C',
              borderRadius: 22,
              padding: '24px 28px',
              display: 'flex',
              alignItems: 'center',
              justifyContent: 'space-between'
            }}
          >
            <div style={{ display: 'flex', alignItems: 'center', gap: 12 }}>
              <Sparkles size={28} color="#04101C" />
              <span style={{ fontSize: 24, fontWeight: 800 }}>{P.ctaText}</span>
            </div>
            <ArrowUpRight size={32} color="#04101C" />
          </div>
        </div>
      </AbsoluteFill>
    </AbsoluteFill>
  );
};

export const RemotionRoot: React.FC = () => (
  <Composition
    id="HybridThreeStageV8"
    component={HybridThreeStageV8}
    durationInFrames={360}
    fps={30}
    width={1080}
    height={1920}
  />
);

export default HybridThreeStageV8;
"""
}
