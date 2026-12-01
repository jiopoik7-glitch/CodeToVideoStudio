package app.codetovideo.studio.core

/**
 * CodeToVideoStudio v6.0.0 — Original DKV Masterpiece & Commercial Art Templates (MP 01 – MP 06)
 *
 * 6 Original Art Directions blending Pure Fine Art Science (Golden Ratio Fibonacci Spiral,
 * Chiaroscuro Sundial Lighting, Kinetic Calder Mobile Sculpture, Op-Art Risograph Registration Lock,
 * Kintsugi Gold Lacquer Joinery, and Shoji Aperture + Typographic Loom in Real Remotion TSX)
 * with High-Converting Commercial Affiliate DKV Discipline (0% AI slop, 0% stiff motion, 100% offline).
 */
object StudioTemplatesV60 {

    /**
     * MP 01 — Archival Herbarium & Lithograph (2D Fine-Art Botanical & Luxury Affiliate Showcase)
     */
    const val MP_01_ARCHIVAL_HERBARIUM_2D = """/*<studio-meta>
{
  "schemaVersion": 60,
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
      { "at": 2.40, "sfx": "silk_swoosh", "gain": 0.65 },
      { "at": 5.80, "sfx": "crystal_tap", "gain": 0.68 },
      { "at": 9.50, "sfx": "haptic_confirm_double", "gain": 0.64 },
      { "at": 12.20, "sfx": "apple_pay_chime", "gain": 0.70 }
    ]
  }
}
</studio-meta>*/

const safe = ui.safeRect(W, H);
const canvas60 = String(P.canvas60 || "#F3EDE1");
const surface30 = String(P.surface30 || "#E5DCCB");
const accent10 = String(P.accent10 || "#9E472A");
const inkText = String(P.inkText || "#1C1916");

// 1. 60% Tactile Museum Rag Substrate + Golden Ratio Fibonacci Grid
dkv.art.drawTactileSubstrate(ctx, W, H, {
  preset: "museum_rag",
  bgColor: canvas60,
  inkColor: inkText,
  grainOpacity: 0.055,
  fiberCount: 44
});

const grid = dkv.art.goldenGrid(W, H, {
  drawGuides: true,
  guideColor: "rgba(28, 25, 22, 0.11)",
  spiralTurns: 4
});

// 2. 30% Archival Specimen Plinth with Engraved Copperplate Hatching
const kPlinth = dkv.EASE.agencyExpo(clamp(t / 1.4, 0, 1));
const cardW = safe.w * 0.90;
const cardH = safe.h * 0.56;
const cardX = safe.cx - cardW * 0.5;
const cardY = safe.y + safe.h * 0.18 + (1 - kPlinth) * 42 * S;

ctx.save();
ctx.fillStyle = surface30;
ui.rrect(ctx, cardX, cardY, cardW, cardH, 16 * S);
ctx.fill();
ctx.strokeStyle = "rgba(28, 25, 22, 0.22)";
ctx.lineWidth = 1.25 * S;
ctx.stroke();

dkv.art.drawEngravedHatch(ctx, cardX + 14 * S, cardY + 14 * S, cardW - 28 * S, cardH - 28 * S, {
  spacing: 8 * S,
  angleDeg: 38,
  crossHatch: true,
  color: "rgba(28, 25, 22, 0.065)",
  lineWidth: 0.85 * S
});
ctx.restore();

// 3. Organic Sumi-e Ink Bleed Reveal of the Hero Product + Botanical Lithograph Rings
const inkProgress = clamp((t - 0.15) / 1.8, 0, 1);
const prodCx = safe.cx;
const prodCy = cardY + cardH * 0.50;
const prodW = Math.min(safe.w * 0.44, cardH * 0.48);
const prodH = prodW * 1.45;

dkv.art.drawInkBleedMask(ctx, prodCx, prodCy, Math.max(cardW, cardH) * 0.65, inkProgress, () => {
  // Fine botanical astrolabe rings behind product
  ctx.save();
  ctx.strokeStyle = accent10;
  ctx.globalAlpha = 0.26;
  ctx.lineWidth = 1.2 * S;
  ctx.beginPath();
  ctx.arc(prodCx, prodCy, prodW * 0.72, 0, Math.PI * 2);
  ctx.stroke();
  ctx.setLineDash([4 * S, 6 * S]);
  ctx.beginPath();
  ctx.arc(prodCx, prodCy, prodW * 0.88, t * 0.18, t * 0.18 + Math.PI * 1.65);
  ctx.stroke();
  ctx.restore();

  // Draw uploaded product cutout if available, otherwise procedural fine-art dropper serum
  const floatY = Math.sin(t * 1.6) * 6 * S;
  const hasUserPhoto = assets.drawImage(
    ctx,
    String(P.photoAlias || "produk"),
    prodCx - prodW * 0.5,
    prodCy - prodH * 0.5 + floatY,
    prodW,
    prodH,
    { fit: "contain", shadow: true }
  );
  if (!hasUserPhoto) {
    dkv.art.drawProceduralHeroProduct(ctx, prodCx, prodCy + floatY, prodW, prodH, {
      variant: "dropper_serum",
      bodyColor: "#2C221A",
      accentColor: accent10,
      labelColor: "#FAF6EE",
      brand: String(P.brand || "ATELIER BOTANICA"),
      subBrand: String(P.productName || "SERUM NEROLI N°01")
    });
  }
});

// 4. Museum Exhibition Placard & Masked Editorial Headline
dkv.type.drawMuseumPlacard(ctx, safe.x, safe.y + 8 * S, {
  fig: "HERBARIUM ARCHIVE N°01",
  title: String(P.brand || "ATELIER BOTANICA"),
  taxonomy: "CITRUS AURANTIUM // COLD EXTRACTION",
  batch: "LOT 2026-A // PHI 1.618",
  color: inkText,
  accent: accent10,
  width: safe.w,
  progress: clamp(t / 1.1, 0, 1)
});

dkv.type.drawMaskedHeadline(ctx, String(P.productName || "SERUM NEROLI N°01"), safe.x, safe.y + 74 * S, {
  size: 56 * S,
  font: "'Playfair Display', Georgia, serif",
  weight: "700",
  color: inkText,
  maxWidth: safe.w,
  progress: clamp((t - 0.25) / 1.1, 0, 1),
  stagger: 0.14
});

// 5. Anti-Slop Commercial Spec Callout Pins & Proof Card (Phase-Timed)
const pSpec1 = clamp((t - 1.6) / 0.85, 0, 1);
const pSpec2 = clamp((t - 4.2) / 0.85, 0, 1);
const pSpec3 = clamp((t - 7.0) / 0.85, 0, 1);

if (pSpec1 > 0.01) {
  ui.affiliate.drawSpecCallout(
    ctx,
    prodCx - prodW * 0.18,
    prodCy - prodH * 0.18,
    safe.x + 12 * S,
    cardY + 42 * S,
    "DISTILASI MURNI",
    String(P.spec1 || "99.4% Pure Neroli Distillate"),
    { progress: pSpec1, accent: accent10, textColor: inkText, bgColor: canvas60 }
  );
}

if (pSpec2 > 0.01) {
  ui.affiliate.drawSpecCallout(
    ctx,
    prodCx + prodW * 0.20,
    prodCy + prodH * 0.04,
    safe.right - 295 * S,
    cardY + cardH * 0.56,
    "HIDRASI MIKRO",
    String(P.spec2 || "Micro-Barrier Lipid Lock 72H"),
    { progress: pSpec2, accent: accent10, textColor: inkText, bgColor: canvas60 }
  );
}

if (pSpec3 > 0.01) {
  ui.affiliate.drawProofCard(ctx, safe.x, cardY + cardH + 18 * S, safe.w, 108 * S, {
    metric: "98.7%",
    title: String(P.spec3 || "Dermatologist Archival Grade"),
    subtitle: String(P.hookText || "Cold-Pressed Botanical Alchemy"),
    badge: "CLINICAL VERIFIED",
    progress: pSpec3,
    bgColor: surface30,
    textColor: inkText,
    accent: accent10
  });
}

// 6. Platform Safe-Zone Affiliate CTA
const pCta = clamp((t - 2.2) / 0.9, 0, 1);
ui.affiliate.drawSafeCta(ctx, safe, String(P.ctaText || "CEK KERANJANG KUNING — EDISI TERBATAS"), {
  progress: pCta,
  pulse: 0.5 + 0.5 * Math.sin(t * 3.2),
  bgColor: inkText,
  textColor: canvas60,
  accent: accent10,
  subtext: "GARANSI RESMI // PENGIRIMAN INSTAN"
});
"""

    /**
     * MP 02 — Chiaroscuro Sundial Sculpture (3D Caravaggio Architectural Shadow & Luxury Product)
     */
    const val MP_02_CHIAROSCURO_SUNDIAL_3D = """/*<studio-meta>
{
  "schemaVersion": 60,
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
      { "at": 7.20, "sfx": "crystal_tap", "gain": 0.66 },
      { "at": 11.40, "sfx": "apple_pay_chime", "gain": 0.68 }
    ]
  }
}
</studio-meta>*/

const safe = ui.safeRect(W, H);
const canvas60 = String(P.canvas60 || "#12100E");
const surface30 = String(P.surface30 || "#2A2521");
const accent10 = String(P.accent10 || "#D4A359");
const inkText = String(P.inkText || "#F5EFE6");

// 1. 60% Chiaroscuro Void Background
ctx.fillStyle = canvas60;
ctx.fillRect(0, 0, W, H);

// 2. 3D Chiaroscuro Sundial Rig + Architectural Gobo Shadow Sweeping 180 deg
const sc = studio3D.createScene({
  mode: "pbr",
  lightingPreset: "golden_hour",
  shadows: true,
  fov: 38
});

const sundial = sc.art.addSundialRig({
  progress: p,
  gobos: "arch_colonnade",
  plinthColor: surface30,
  keyColor: "#FFE3B8",
  rimColor: accent10,
  radius: 4.8
});

// 3. Hero Product Packaging on the Sundial Monolith
const bottle = sc.product.addPackaging("bottle", {
  bodyColor: "#1A1512",
  capColor: accent10,
  labelColor: inkText,
  position: [0, 0.42, 0],
  scale: 1.18
});
bottle.rotation.y = Math.sin(p * Math.PI * 1.4) * 0.38;

// Optional floating Hero Cutout billboard if user imported a cutout PNG
sc.product.addHeroCutout(String(P.photoAlias || "produk_cutout"), {
  position: [0, 1.35, 0.42],
  width: 1.5,
  height: 2.0,
  floatAmp: 0.04,
  time: t
});

sc.cam3D.commercialMove("sundial_orbit", p, {
  target: [0, 1.05, 0],
  radius: 4.5,
  height: 1.45
});

sc.renderTo(ctx);

// 4. Golden Ratio Overlay & Museum Placard
dkv.art.goldenGrid(W, H, {
  drawGuides: true,
  guideColor: "rgba(212, 163, 89, 0.12)"
});

dkv.type.drawMuseumPlacard(ctx, safe.x, safe.y + 8 * S, {
  fig: "CHIAROSCURO STUDY N°02",
  title: String(P.brand || "SOLARIS OBSCURA"),
  taxonomy: "CARAVAGGIO GOBO // SUNDIAL SWEEP",
  batch: "EXTRAIT 32% // MILANO",
  color: inkText,
  accent: accent10,
  width: safe.w,
  progress: clamp(t / 1.0, 0, 1)
});

dkv.type.drawMaskedHeadline(ctx, String(P.productName || "EXTRAIT D'AMBRE N°08"), safe.x, safe.y + 74 * S, {
  size: 56 * S,
  font: "'Playfair Display', Georgia, serif",
  weight: "700",
  color: inkText,
  maxWidth: safe.w,
  progress: clamp((t - 0.2) / 1.1, 0, 1)
});

// 5. High-Converting Spec Callouts & Proof Card
const pCall1 = clamp((t - 1.5) / 0.85, 0, 1);
const pCall2 = clamp((t - 4.8) / 0.85, 0, 1);

if (pCall1 > 0.01) {
  ui.affiliate.drawSpecCallout(
    ctx,
    safe.cx - 40 * S,
    safe.cy - 30 * S,
    safe.x + 10 * S,
    safe.cy - 180 * S,
    " OLFACTORY ARCHITECTURE",
    String(P.spec1 || "Calabrian Bergamot & Smoked Labdanum"),
    { progress: pCall1, accent: accent10, textColor: inkText, bgColor: surface30 }
  );
}

if (pCall2 > 0.01) {
  ui.affiliate.drawProofCard(ctx, safe.x, safe.bottom - 245 * S, safe.w, 106 * S, {
    metric: "18 JAM",
    title: String(P.spec2 || "32% Extrait Concentration — 18H Trail"),
    subtitle: "Maserasi 90 Hari dalam Bejana Kaca Gelap",
    badge: "EXTRAIT DE PARFUM",
    progress: pCall2,
    bgColor: surface30,
    textColor: inkText,
    accent: accent10
  });
}

ui.affiliate.drawSafeCta(ctx, safe, String(P.ctaText || "KLAIM VOUCHER EKSKLUSIF DI KERANJANG"), {
  progress: clamp((t - 2.0) / 0.9, 0, 1),
  pulse: 0.5 + 0.5 * Math.sin(t * 3.0),
  bgColor: accent10,
  textColor: "#12100E",
  accent: inkText,
  subtext: "READY STOCK // FREE DISCOVERY VIAL"
});
"""

    /**
     * MP 03 — Kinetic Calder Mobile & Prism (3D Alexander Calder Balanced Equilibrium & Optical Hero)
     */
    const val MP_03_KINETIC_CALDER_PRISM_3D = """/*<studio-meta>
{
  "schemaVersion": 60,
  "title": "MP 03: Kinetic Calder Mobile & Prism (3D)",
  "defaultDurationSeconds": 15,
  "seed": 603,
  "colorGrade": "none",
  "props": [
    { "key": "brand", "label": "Brand / Studio", "type": "text", "default": "KINETICA OPTICS" },
    { "key": "productName", "label": "Nama Produk", "type": "text", "default": "LUMEN ESSENCE SPF 50+" },
    { "key": "spec1", "label": "Keunggulan 1", "type": "text", "default": "Zero Whitecast Prism Dispersion" },
    { "key": "spec2", "label": "Keunggulan 2", "type": "text", "default": "PA++++ Broad Spectrum Shield" },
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
      { "at": 3.80, "sfx": "glass_clink", "gain": 0.62 },
      { "at": 7.50, "sfx": "haptic_confirm_double", "gain": 0.65 },
      { "at": 11.20, "sfx": "apple_pay_chime", "gain": 0.68 }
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
  preset: "archival_cotton",
  bgColor: canvas60,
  inkColor: inkText,
  grainOpacity: 0.045
});

dkv.art.goldenGrid(W, H, {
  drawGuides: true,
  guideColor: "rgba(24, 23, 21, 0.09)"
});

// 2. 3D Kinetic Calder Mobile Sculpture in Harmonic Pendulum Equilibrium
const sc = studio3D.createScene({
  mode: "pbr",
  lightingPreset: "apple_keynote",
  shadows: true,
  fov: 40
});

sc.art.createCalderMobile(
  [
    { label: "SPF 50+", color: accent10, radius: 0.42, shape: "disc" },
    { label: "PA++++", color: "#1F4E78", radius: 0.36, shape: "crescent" },
    { label: "PRISM", color: "#D9A441", radius: 0.38, shape: "lens" },
    { label: "UV-A/B", color: "#2A2623", radius: 0.34, shape: "disc" }
  ],
  {
    time: t,
    rodColor: "#2C2824",
    anchorY: 2.35,
    armSpan: 2.15
  }
);

const productMesh = sc.product.addPackaging("spray_bottle", {
  bodyColor: "#F7F4EE",
  capColor: accent10,
  labelColor: inkText,
  position: [0, 0.15, 0],
  scale: 1.15
});
productMesh.rotation.y = Math.sin(t * 0.85) * 0.35;

sc.cam3D.commercialMove("sculptural_pan", p, {
  target: [0, 1.25, 0],
  radius: 4.8,
  height: 1.35
});

sc.renderTo(ctx);

// 3. Editorial Museum Placard & Agency-Ease Headline
dkv.type.drawMuseumPlacard(ctx, safe.x, safe.y + 8 * S, {
  fig: "KINETIC EQUILIBRIUM N°03",
  title: String(P.brand || "KINETICA OPTICS"),
  taxonomy: "ALEXANDER CALDER MOBILE // HARMONIC PENDULUM",
  batch: "OPTICAL UV FILTER // LAB TESTED",
  color: inkText,
  accent: accent10,
  width: safe.w,
  progress: clamp(t / 1.0, 0, 1)
});

dkv.type.drawMaskedHeadline(ctx, String(P.productName || "LUMEN ESSENCE SPF 50+"), safe.x, safe.y + 74 * S, {
  size: 54 * S,
  font: "'Plus Jakarta Sans', sans-serif",
  weight: "800",
  color: inkText,
  maxWidth: safe.w,
  progress: clamp((t - 0.2) / 1.0, 0, 1)
});

// 4. Affiliate Callouts & Before/After Proof Card
const pSpec = clamp((t - 1.4) / 0.85, 0, 1);
if (pSpec > 0.01) {
  ui.affiliate.drawSpecCallout(
    ctx,
    safe.cx + 35 * S,
    safe.cy - 40 * S,
    safe.x + 12 * S,
    safe.cy - 190 * S,
    "OPTICAL FINISH",
    String(P.spec1 || "Zero Whitecast Prism Dispersion"),
    { progress: pSpec, accent: accent10, textColor: inkText, bgColor: surface30 }
  );
}

const pProof = clamp((t - 3.6) / 0.9, 0, 1);
if (pProof > 0.01) {
  ui.affiliate.drawProofCard(ctx, safe.x, safe.bottom - 245 * S, safe.w, 106 * S, {
    metric: "PA++++",
    title: String(P.spec2 || "PA++++ Broad Spectrum Shield"),
    subtitle: "Tidak Lengket // Melembapkan Tanpa Kilap Minyak",
    badge: "IN-VIVO TESTED",
    progress: pProof,
    bgColor: surface30,
    textColor: inkText,
    accent: accent10
  });
}

ui.affiliate.drawSafeCta(ctx, safe, String(P.ctaText || "BELI SEKARANG DI KERANJANG KUNING"), {
  progress: clamp((t - 1.8) / 0.9, 0, 1),
  pulse: 0.5 + 0.5 * Math.sin(t * 3.4),
  bgColor: inkText,
  textColor: canvas60,
  accent: accent10,
  subtext: "DISKON LAUNCHING // BUNDLING HEMAT"
});
"""

    /**
     * MP 04 — Risograph Op-Art & Registration Snap (2D Bridget Riley Moiré & CMYK Registration Lock)
     */
    const val MP_04_RISOGRAPH_OP_ART_2D = """/*<studio-meta>
{
  "schemaVersion": 60,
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
      { "at": 1.35, "sfx": "haptic_confirm_double", "gain": 0.78 },
      { "at": 5.20, "sfx": "magnifier_whoosh", "gain": 0.68 },
      { "at": 10.80, "sfx": "apple_pay_chime", "gain": 0.70 }
    ]
  }
}
</studio-meta>*/

const safe = ui.safeRect(W, H);
const canvas60 = String(P.canvas60 || "#F4EFE4");
const surface30 = String(P.surface30 || "#E6DEC8");
const accent10 = String(P.accent10 || "#E03C31");
const inkText = String(P.inkText || "#14213D");

// 1. 60% Risograph Washi Substrate + Op-Art Moire Interference Field
dkv.art.drawTactileSubstrate(ctx, W, H, {
  preset: "washi_fibers",
  bgColor: canvas60,
  inkColor: inkText,
  grainOpacity: 0.055
});

const centerX = safe.cx;
const centerY = safe.cy - 30 * S;

dkv.art.drawMoireField(ctx, centerX, centerY, safe.w * 0.92, safe.h * 0.52, {
  pattern: "concentric",
  rings: 24,
  phase: t * 1.4,
  offsetX: Math.sin(t * 1.8) * 14 * S,
  offsetY: Math.cos(t * 1.3) * 10 * S,
  colorA: "rgba(20, 33, 61, 0.16)",
  colorB: "rgba(224, 60, 49, 0.16)",
  lineWidth: 1.5 * S
});

// 2. Risograph Chromatic Misregistration that SNAPS into 0.0px Registration Lock at t = 1.35s!
const snapProgress = dkv.EASE.agencyExpo(clamp(t / 1.35, 0, 1));
const misregPx = (1 - snapProgress) * 18 * S;

dkv.art.drawChromaticMisregister(ctx, misregPx, {
  cyanColor: "rgba(0, 136, 169, 0.45)",
  magentaColor: "rgba(224, 60, 49, 0.45)"
}, () => {
  // Architectural Risograph Frame
  ctx.save();
  ctx.fillStyle = surface30;
  ui.rrect(ctx, safe.x + 24 * S, centerY - safe.h * 0.22, safe.w - 48 * S, safe.h * 0.44, 18 * S);
  ctx.fill();
  ctx.strokeStyle = inkText;
  ctx.lineWidth = 2.2 * S;
  ctx.stroke();
  ctx.restore();

  // Hero Product (Uploaded photo or Procedural Bottle)
  const prodW = safe.w * 0.38;
  const prodH = prodW * 1.42;
  const hasPhoto = assets.drawImage(
    ctx,
    String(P.photoAlias || "produk"),
    centerX - prodW * 0.5,
    centerY - prodH * 0.5,
    prodW,
    prodH,
    { fit: "contain", shadow: true }
  );
  if (!hasPhoto) {
    dkv.art.drawProceduralHeroProduct(ctx, centerX, centerY, prodW, prodH, {
      variant: "bottle",
      bodyColor: inkText,
      accentColor: accent10,
      labelColor: canvas60,
      brand: String(P.brand || "PRESSURE LABS"),
      subBrand: String(P.productName || "ESPRESSO N°04")
    });
  }
});

// 3. Museum Registration Marks & Headline
dkv.type.drawMuseumPlacard(ctx, safe.x, safe.y + 8 * S, {
  fig: "RISOGRAPH OP-ART N°04",
  title: String(P.brand || "PRESSURE LABS"),
  taxonomy: "SOY INK OVERPRINT // REGISTRATION LOCK " + misregPx.toFixed(1) + "PX",
  batch: "DRUM A: COBALT // DRUM B: CRIMSON",
  color: inkText,
  accent: accent10,
  width: safe.w,
  progress: clamp(t / 0.9, 0, 1)
});

dkv.type.drawMaskedHeadline(ctx, String(P.productName || "ESPRESSO CONCENTRATE N°04"), safe.x, safe.y + 74 * S, {
  size: 52 * S,
  font: "'Plus Jakarta Sans', sans-serif",
  weight: "800",
  color: inkText,
  maxWidth: safe.w,
  progress: clamp((t - 0.15) / 1.0, 0, 1)
});

// 4. Optical Macro Zoom Loupe & Affiliate Callouts
const pMacro = clamp((t - 2.2) / 0.9, 0, 1);
if (pMacro > 0.01) {
  ui.affiliate.drawMacroLens(
    ctx,
    centerX + 95 * S,
    centerY - 70 * S,
    74 * S * pMacro,
    {
      zoom: 2.4,
      label: "CREMA MICRO-FOAM",
      accent: accent10,
      bgColor: canvas60,
      textColor: inkText
    },
    () => {
      dkv.art.drawEngravedHatch(ctx, centerX + 20 * S, centerY - 140 * S, 150 * S, 150 * S, {
        spacing: 5 * S,
        angleDeg: 25,
        crossHatch: true,
        color: accent10
      });
    }
  );
}

const pSpec1 = clamp((t - 1.5) / 0.85, 0, 1);
if (pSpec1 > 0.01) {
  ui.affiliate.drawSpecCallout(
    ctx,
    centerX - 60 * S,
    centerY + 30 * S,
    safe.x + 12 * S,
    centerY + safe.h * 0.15,
    "EKSTRAKSI DINGIN 18 JAM",
    String(P.spec1 || "Triple Cold-Brewed Arabica Gayo"),
    { progress: pSpec1, accent: accent10, textColor: inkText, bgColor: canvas60 }
  );
}

const pProof = clamp((t - 3.4) / 0.85, 0, 1);
if (pProof > 0.01) {
  ui.affiliate.drawProofCard(ctx, safe.x, safe.bottom - 245 * S, safe.w, 106 * S, {
    metric: "20 CUP",
    title: String(P.spec2 || "0g Gula Tambahan — 35 Detik Siap Saji"),
    subtitle: "Rp 3.500 per Cup Setara Specialty Cafe",
    badge: "BEST SELLER",
    progress: pProof,
    bgColor: surface30,
    textColor: inkText,
    accent: accent10
  });
}

ui.affiliate.drawSafeCta(ctx, safe, String(P.ctaText || "CHECKOUT DI KERANJANG KUNING SEKARANG"), {
  progress: clamp((t - 1.8) / 0.9, 0, 1),
  pulse: 0.5 + 0.5 * Math.sin(t * 3.5),
  bgColor: inkText,
  textColor: canvas60,
  accent: accent10,
  subtext: "BELI 2 GRATIS GELAS TAKAR // COD TERSEDIA"
});
"""

    /**
     * MP 05 — Kintsugi Fracture & Liquid Silk (3D Japanese Gold Lacquer Joinery & Luxury Jar)
     */
    const val MP_05_KINTSUGI_LIQUID_SILK_3D = """/*<studio-meta>
{
  "schemaVersion": 60,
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
      { "at": 2.80, "sfx": "crystal_bloom", "gain": 0.68 },
      { "at": 6.40, "sfx": "glass_slide", "gain": 0.62 },
      { "at": 11.00, "sfx": "apple_pay_chime", "gain": 0.70 }
    ]
  }
}
</studio-meta>*/

const safe = ui.safeRect(W, H);
const canvas60 = String(P.canvas60 || "#151413");
const surface30 = String(P.surface30 || "#282522");
const accent10 = String(P.accent10 || "#DFB15B");
const inkText = String(P.inkText || "#F4EFE6");

// 1. 60% Sumi Charcoal Background
ctx.fillStyle = canvas60;
ctx.fillRect(0, 0, W, H);

// 2. 3D Kintsugi Ceramic Stage with Luminous Gold Veins & Orbiting Shards Re-Joining
const joinProgress = dkv.EASE.agencyExpo(clamp(t / 3.2, 0, 1));
const sc = studio3D.createScene({
  mode: "pbr",
  lightingPreset: "warm_editorial",
  shadows: true,
  fov: 38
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
  labelColor: inkText,
  position: [0, 0.35 + (1 - joinProgress) * 0.45, 0],
  scale: 1.22
});
jarMesh.rotation.y = t * 0.35;

sc.cam3D.commercialMove("macro_tilt_reveal", p, {
  target: [0, 0.85, 0],
  radius: 4.3,
  height: 1.35
});

sc.renderTo(ctx);

// 3. Vertical Japanese Typographic Axis & Museum Placard
dkv.type.drawVerticalKanjiAxis(
  ctx,
  String(P.kanjiAxis || "金継ぎ美学"),
  safe.right - 36 * S,
  safe.y + 150 * S,
  {
    size: 42 * S,
    color: accent10,
    opacity: 0.32,
    spacing: 1.28,
    progress: clamp(t / 1.5, 0, 1)
  }
);

dkv.type.drawMuseumPlacard(ctx, safe.x, safe.y + 8 * S, {
  fig: "KINTSUGI URUSHI N°05",
  title: String(P.brand || "KIN-URUSHI LAB"),
  taxonomy: "24K GOLD LACQUER JOINERY // BARRIER REPAIR",
  batch: "KYOTO FORMULATION // PH 5.2",
  color: inkText,
  accent: accent10,
  width: safe.w,
  progress: clamp(t / 1.0, 0, 1)
});

dkv.type.drawMaskedHeadline(ctx, String(P.productName || "CERAMIDE GOLD BALM N°05"), safe.x, safe.y + 74 * S, {
  size: 54 * S,
  font: "'Playfair Display', Georgia, serif",
  weight: "700",
  color: inkText,
  maxWidth: safe.w * 0.88,
  progress: clamp((t - 0.2) / 1.0, 0, 1)
});

// 4. Before/After Split Comparison & Proof Card
const pSpec = clamp((t - 1.6) / 0.85, 0, 1);
if (pSpec > 0.01) {
  ui.affiliate.drawSpecCallout(
    ctx,
    safe.cx - 30 * S,
    safe.cy - 20 * S,
    safe.x + 12 * S,
    safe.cy - 185 * S,
    "KINTSUGI PEPTIDE MATRIX",
    String(P.spec1 || "5X Biomimetic Ceramide + 24K Gold Leaf"),
    { progress: pSpec, accent: accent10, textColor: inkText, bgColor: surface30 }
  );
}

const pProof = clamp((t - 3.6) / 0.9, 0, 1);
if (pProof > 0.01) {
  ui.affiliate.drawProofCard(ctx, safe.x, safe.bottom - 245 * S, safe.w, 106 * S, {
    metric: "+94%",
    title: String(P.spec2 || "Restores Compromised Skin Barrier in 8H"),
    subtitle: "Tekstur Balm-to-Silk // Mengunci Kelembapan Semalaman",
    badge: "DERMA APPROVED",
    progress: pProof,
    bgColor: surface30,
    textColor: inkText,
    accent: accent10
  });
}

ui.affiliate.drawSafeCta(ctx, safe, String(P.ctaText || "AMBIL PROMO BUNDLING DI KERANJANG"), {
  progress: clamp((t - 2.0) / 0.9, 0, 1),
  pulse: 0.5 + 0.5 * Math.sin(t * 3.1),
  bgColor: accent10,
  textColor: "#151413",
  accent: inkText,
  subtext: "STOK TERBATAS // GRATIS SPATULA KUNINGAN"
});
"""

    /**
     * MP 06 — Typographic Loom & Shoji Aperture (Written in REAL REMOTION REACT/TSX!)
     * Demonstrates 100% offline Remotion React/TSX compilation via Sucrase + remotion_shim.js + Tailwind CSS + Lucide React Proxy.
     */
    const val MP_06_TYPOGRAPHIC_LOOM_REMOTION_TSX = """/*<studio-meta>
{
  "schemaVersion": 60,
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
      { "at": 1.60, "sfx": "silk_swoosh", "gain": 0.68 },
      { "at": 4.80, "sfx": "haptic_confirm_double", "gain": 0.66 },
      { "at": 10.50, "sfx": "apple_pay_chime", "gain": 0.72 }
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
  staticFile,
  Img,
  Composition
} from 'remotion';
import { Sparkles, ShieldCheck, ArrowUpRight, Layers, Award } from 'lucide-react';

export const TypographicLoomMasterpiece: React.FC<Record<string, any>> = (props) => {
  const frame = useCurrentFrame();
  const { fps, width, height } = useVideoConfig();

  const brand = String(props.brand || 'ATELIER TISSAGE');
  const productName = String(props.productName || 'SILK ELIXIR N°06');
  const ribbonText = String(props.ribbonText || 'GOLDEN RATIO 1.618 • PURE MULBERRY SILK PEPTIDE • ARCHIVAL GRADE •');
  const spec1 = String(props.spec1 || 'Hydrolyzed Silk Fibroin 98.2% Bio-Active');
  const spec2 = String(props.spec2 || 'Instant Glass-Skin Luminosity in 14 Days');
  const photoAlias = String(props.photoAlias || 'produk');
  const ctaText = String(props.ctaText || 'KLIK KERANJANG KUNING — VOUCHER AKTIF');

  const canvas60 = String(props.canvas60 || '#F4EFE6');
  const surface30 = String(props.surface30 || '#E5DDD0');
  const accent10 = String(props.accent10 || '#B83A24');
  const inkText = String(props.inkText || '#181512');

  // 1. Shoji Sliding Screen Aperture Opening (Agency Cubic-Bezier Easing)
  const shojiOpen = interpolate(frame, [0, 38], [0, 1], {
    extrapolateLeft: 'clamp',
    extrapolateRight: 'clamp',
    easing: Easing.bezier(0.16, 1, 0.3, 1)
  });

  // 2. Hero Product Levitation & Spring Entrance
  const heroSpring = spring({
    frame: frame - 8,
    fps,
    config: { damping: 16, stiffness: 110, mass: 0.9 }
  });
  const floatY = Math.sin((frame / fps) * 2.1) * 10;

  // 3. Counter-Scrolling Typographic Loom Ribbons (Warp & Weft Depth Interlacing)
  const ribbonScrollA = -(frame * 2.6) % 900;
  const ribbonScrollB = ((frame * 2.2) % 900) - 450;

  // 4. Staggered Callout & CTA Entrances
  const specSpring = spring({
    frame: frame - 28,
    fps,
    config: { damping: 15, stiffness: 120 }
  });
  const ctaSpring = spring({
    frame: frame - 42,
    fps,
    config: { damping: 14, stiffness: 130 }
  });

  const leftPanelX = -shojiOpen * (width * 0.44);
  const rightPanelX = shojiOpen * (width * 0.44);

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

      {/* Museum Exhibition Placard Header */}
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
            fontSize: '64px',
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
          top: '44%',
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

      {/* MIDDLE LAYER: Architectural Plinth & Hero Product Cutout */}
      <div
        style={{
          position: 'absolute',
          top: '31%',
          left: '50%',
          transform: 'translate(-50%, ' + floatY + 'px) scale(' + (0.86 + heroSpring * 0.14) + ')',
          width: '440px',
          height: '580px',
          display: 'flex',
          alignItems: 'center',
          justifyContent: 'center',
          zIndex: 20
        }}
      >
        <div
          style={{
            position: 'absolute',
            width: '380px',
            height: '490px',
            borderRadius: '28px',
            backgroundColor: surface30,
            border: '2px solid ' + inkText + '29',
            boxShadow: '0 28px 60px rgba(24, 21, 18, 0.16)'
          }}
        />
        <Img
          src={staticFile(photoAlias)}
          style={{
            position: 'relative',
            width: '340px',
            height: '450px',
            objectFit: 'contain',
            filter: 'drop-shadow(0 22px 32px rgba(24,21,18,0.25))'
          }}
        />
      </div>

      {/* FRONT LAYER (WEFT): Counter-Scrolling Typographic Ribbon Passing IN FRONT of the Product */}
      <div
        style={{
          position: 'absolute',
          top: '57%',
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

      {/* Commercial Proof & Spec Callout Cards */}
      <Sequence from={18}>
        <div
          style={{
            position: 'absolute',
            bottom: '340px',
            left: '72px',
            right: '72px',
            display: 'flex',
            flexDirection: 'column',
            gap: '16px',
            transform: 'translateY(' + ((1 - specSpring) * 32) + 'px)',
            opacity: specSpring,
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
              justifyContent: 'space-between'
            }}
          >
            <div style={{ display: 'flex', flexDirection: 'column', gap: '6px' }}>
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
              <span style={{ fontSize: '26px', fontWeight: 700, color: inkText }}>{spec1}</span>
              <span style={{ fontSize: '21px', color: inkText, opacity: 0.78 }}>{spec2}</span>
            </div>
            <div
              style={{
                backgroundColor: inkText,
                color: canvas60,
                borderRadius: '14px',
                padding: '14px 20px',
                textAlign: 'center'
              }}
            >
              <div style={{ fontSize: '34px', fontWeight: 800, fontFamily: "'JetBrains Mono', monospace" }}>98.2%</div>
              <div style={{ fontSize: '14px', letterSpacing: '2px', opacity: 0.8 }}>PURITY</div>
            </div>
          </div>
        </div>
      </Sequence>

      {/* Safe-Zone Affiliate CTA Footer */}
      <div
        style={{
          position: 'absolute',
          bottom: '185px',
          left: '72px',
          right: '72px',
          transform: 'scale(' + (0.92 + ctaSpring * 0.08) + ')',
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
              <div style={{ fontSize: '24px', fontWeight: 800, letterSpacing: '1px' }}>{ctaText}</div>
              <div style={{ fontSize: '16px', opacity: 0.75, fontFamily: "'JetBrains Mono', monospace" }}>
                GARANSI ORISINAL // FREE GIFT SACHET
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
          opacity: 1 - shojiOpen * 0.88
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
          opacity: 1 - shojiOpen * 0.88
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
}
