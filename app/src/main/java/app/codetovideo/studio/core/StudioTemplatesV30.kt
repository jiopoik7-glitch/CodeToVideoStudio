package app.codetovideo.studio.core

/**
 * 5 Showcase Templates v3.0 Siap Render (Remotion & 3D Cinema Ultra):
 * 1. Remotion Kinetic Motion Graphics (rm.spring, OKLab rm.interpolateColors, rm.evolvePath, rm.drawKineticText)
 * 2. 3D Pixar/Diorama PBR + Volumetric Light (studio3D.mat clay/wood/gold, addLightingPreset("pixar_studio"), addCharacter3D, addVolumetricBeam, addParticleField3D)
 * 3. Botanical/Nature 3D Story (addLightingPreset("sunlit_botanical"), addPlant3D, rm.noise2D, studio3D.mat water/moss/stone, fx.grade("botanical_rich"))
 * 4. Liquid Glass & Color Grading Showcase (studio3D.mat.glass/chrome, fx.glass.refract, fx.grade("cinema_teal_orange"))
 * 5. Long-Form 90s Multi-Scene Explainer (90-second 6-scene video using rm.transitionSeries + scenes metadata for Scene Jump Bar)
 */
object StudioTemplatesV30 {

    const val REMOTION_KINETIC_MGA = """/*<studio-meta>
{
  "schemaVersion": 30,
  "title": "Remotion Kinetic Motion Graphics",
  "defaultDurationSeconds": 10,
  "seed": 301,
  "colorGrade": "apple_clean",
  "props": [
    {"key":"brand","label":"Nama Brand","type":"text","default":"REMOTION ULTRA"},
    {"key":"headline","label":"Headline Utama","type":"text","default":"Presisi Fisika Pegas & Warna OKLab"},
    {"key":"accent","label":"Warna Aksen","type":"color","default":"#38BDF8"},
    {"key":"accent2","label":"Warna Kedua","type":"color","default":"#F43F5E"},
    {"key":"showRings","label":"Tampilkan Ring","type":"boolean","default":true}
  ],
  "scenes": [
    {"id":"s1","label":"1. Hook Kinetic","start":0,"end":3.5},
    {"id":"s2","label":"2. Path & Metrics","start":3.5,"end":7.0},
    {"id":"s3","label":"3. Finale Showcase","start":7.0,"end":10.0}
  ],
  "audio": {
    "ambience": "apple_keynote_minimal",
    "ambienceVolume": 0.18,
    "cues": [
      {"p": 0.02, "sfx": "air_whoosh", "gain": 0.58},
      {"p": 0.12, "sfx": "taptic_thock", "gain": 0.55},
      {"p": 0.35, "sfx": "silk_swoosh", "gain": 0.62},
      {"p": 0.45, "sfx": "checklist_ding", "gain": 0.58},
      {"p": 0.70, "sfx": "whip_pan", "gain": 0.58},
      {"p": 0.85, "sfx": "crystal_bloom", "gain": 0.65}
    ]
  }
}
</studio-meta>*/

const accent = String(P.accent || "#38BDF8");
const accent2 = String(P.accent2 || "#F43F5E");
const pad = Math.min(W, H) * 0.07;
const innerW = W - pad * 2;

// Perceptual OKLab color blending background
const bgTop = rm.interpolateColors(p, [0, 0.5, 1], ["#080D1A", "#0F172A", "#140F2D"]);
const bgBot = rm.interpolateColors(p, [0, 0.5, 1], ["#0F2342", "#1E293B", "#1E1B4B"]);
const grad = ctx.createLinearGradient(0, 0, W, H);
grad.addColorStop(0, bgTop);
grad.addColorStop(1, bgBot);
ctx.fillStyle = grad;
ctx.fillRect(0, 0, W, H);

// Subtle Organic Blob with Simplex Noise
const blobCol = rm.interpolateColors(p, [0, 0.5, 1], [accent, "#818CF8", accent2]);
ctx.save();
ctx.globalAlpha = 0.16;
rm.drawOrganicBlob(ctx, W * 0.5, H * 0.42, Math.min(W, H) * 0.32, t * 0.85, {
  fill: blobCol,
  wobble: 0.18,
  points: 12
});
ctx.restore();
fx.grade(ctx, "apple_clean");

// Top Brand Pill with Remotion Spring
const pillPop = rm.spring({ frame, fps, config: rm.SPRINGS.snappy });
ctx.save();
ctx.translate(pad, H * 0.075 + (1 - pillPop) * -35 * S);
ctx.globalAlpha = clampNum(pillPop, 0, 1);
ui.drawPill(ctx, 0, 0, String(P.brand || "REMOTION ULTRA"), accent, "#08101D", Math.round(22 * S));
ctx.restore();

// Kinetic Staggered Headline
rm.drawKineticText(ctx, String(P.headline || "Presisi Fisika Pegas & Warna OKLab"), pad, H * 0.135, {
  maxWidth: innerW,
  fontSize: 64 * S,
  mode: "word_stagger",
  progress: rm.interpolate(p, [0.02, 0.32], [0, 1]),
  color: "#F8FAFC",
  accentColor: accent,
  highlightWord: 2
});

// Squircle Feature Cards + SVG Path Evolution & Ring Progress
const cardY = H * 0.34;
const cardH = H * 0.36;
const cardPop = rm.spring({ frame: frame - 14, fps, config: rm.SPRINGS.bouncy });

ctx.save();
ctx.translate(W * 0.5, cardY + cardH * 0.5);
ctx.scale(Math.max(0.01, cardPop), Math.max(0.01, cardPop));
ctx.translate(-W * 0.5, -(cardY + cardH * 0.5));

rm.drawSquircle(ctx, pad, cardY, innerW, cardH, 40 * S, {
  fill: "rgba(15, 23, 42, 0.78)",
  stroke: "rgba(148, 163, 184, 0.28)",
  lineWidth: 2.5 * S
});

// Evolving Bézier Wave Path inside card
const pathPts = [];
const steps = 28;
for (let i = 0; i <= steps; i++) {
  const u = i / steps;
  const px = pad + 42 * S + u * (innerW - 84 * S);
  const py = cardY + cardH * 0.58 + Math.sin(u * Math.PI * 2.5 - t * 3.0) * (cardH * 0.18) + rm.noise2D(u * 3, t) * 18 * S;
  pathPts.push([px, py]);
}
const pathProg = rm.interpolate(p, [0.10, 0.72], [0.05, 1]);
rm.evolvePath(ctx, pathPts, pathProg, {
  stroke: blobCol,
  lineWidth: 7 * S
});
const headPt = rm.getPointAtLength(pathPts, pathProg);
ctx.fillStyle = "#FFFFFF";
ctx.beginPath();
ctx.arc(headPt[0], headPt[1], 11 * S, 0, Math.PI * 2);
ctx.fill();

// Ring Progress Indicators
if (P.showRings !== false) {
  const rProg = rm.interpolate(p, [0.18, 0.85], [0, 0.96]);
  rm.drawRingProgress(ctx, pad + 115 * S, cardY + 110 * S, 58 * S, rProg, {
    color: accent,
    thickness: 12 * S,
    label: Math.round(rProg * 100) + "%"
  });
}

ctx.fillStyle = "#E2E8F0";
ctx.font = "700 " + Math.round(32 * S) + "px 'Plus Jakarta Sans', sans-serif";
ctx.fillText("Damped Harmonic Oscillator", pad + 205 * S, cardY + 95 * S, innerW - 230 * S);
ctx.fillStyle = "#94A3B8";
ctx.font = "500 " + Math.round(24 * S) + "px 'JetBrains Mono', monospace";
ctx.fillText("OKLab Blend • Simplex 3D • 60 FPS", pad + 205 * S, cardY + 136 * S, innerW - 230 * S);
ctx.restore();

// Bottom Glass Summary Banner
fx.glass.pill(ctx, pad, H * 0.76, innerW, 96 * S, "REMOTION ENGINE v3.0 • 100% OFFLINE", {
  ior: 1.48,
  chroma: 0.012,
  blur: 1.0,
  tint: "rgba(56, 189, 248, 0.14)",
  sweep: (p * 1.6) % 1
});
"""

    const val PIXAR_DIORAMA_PBR_3D = """/*<studio-meta>
{
  "schemaVersion": 30,
  "title": "3D Pixar/Diorama PBR + Volumetric Light",
  "defaultDurationSeconds": 12,
  "seed": 302,
  "colorGrade": "pixar_vibrant",
  "props": [
    {"key":"title","label":"Judul Cerita","type":"text","default":"STUDIO 3D PBR DIORAMA"},
    {"key":"outfitColor","label":"Warna Baju Karakter","type":"color","default":"#3B82F6"},
    {"key":"clayColor","label":"Warna Monumen Clay","type":"color","default":"#F4845F"},
    {"key":"beamIntensity","label":"Cahaya Volumetrik","type":"range","min":0.05,"max":0.45,"step":0.02,"default":0.22}
  ],
  "scenes": [
    {"id":"intro","label":"1. Golden Reveal","start":0,"end":4.0},
    {"id":"character","label":"2. Karakter & PBR","start":4.0,"end":8.0},
    {"id":"climax","label":"3. Orbit Finale","start":8.0,"end":12.0}
  ],
  "audio": {
    "ambience": "acoustic_studio",
    "ambienceVolume": 0.18,
    "cues": [
      {"p": 0.02, "sfx": "swoosh_soft", "gain": 0.55},
      {"p": 0.18, "sfx": "soft_boing", "gain": 0.56},
      {"p": 0.42, "sfx": "sparkle_chime", "gain": 0.60},
      {"p": 0.72, "sfx": "harp_gliss", "gain": 0.62}
    ]
  }
}
</studio-meta>*/

const sc = studio3D.createScene({
  lightingPreset: "pixar_studio",
  shadows: true,
  shadowExtent: 14
});

// Wood & Marble Diorama Platform
sc.addRoundedBox([0, -0.35, 0], [11.5, 0.7, 11.5], {
  material: "wood",
  color: "#A47148",
  radius: 0.18
});
sc.addCylinder([0, 0.08, 0], 4.6, 4.8, 0.16, {
  material: "marble",
  color: "#F8FAFC"
});

// Stylized 3D Character (Blinking eyes, breathing & waving)
sc.addCharacter3D({
  pos: [-1.4, 0.16, 0.8],
  scale: 1.18,
  outfitColor: String(P.outfitColor || "#3B82F6"),
  skinColor: "#F7C59F",
  action: p < 0.45 ? "wave" : "idle",
  progress: rm.interpolate(p, [0.0, 0.22], [0, 1])
});

// Sculpted PBR Showcase Objects (Clay, Gold, Glass)
sc.addRoundedBox([1.5, 1.05, -0.4], [1.65, 1.8, 1.65], {
  material: "clay",
  color: String(P.clayColor || "#F4845F"),
  radius: 0.28,
  rot: [0, t * 0.45, 0],
  progress: rm.interpolate(p, [0.06, 0.30], [0, 1]),
  contactShadow: true
});

sc.addSphere([1.5, 2.48 + Math.sin(t * 2.5) * 0.14, -0.4], 0.52, {
  material: "gold",
  color: "#FFD166"
});

// 3D Botanical Plant in Ceramic Pot
sc.addPlant3D({
  pos: [-2.8, 0.16, -1.8],
  scale: 1.15,
  potColor: "#E07A5F",
  leafColor: "#38A169",
  growth: rm.interpolate(p, [0.08, 0.45], [0.2, 1])
});

// Floating 3D Perspective Card
sc.addFloatingCard3D({
  pos: [0.3, 3.55, -1.2],
  width: 3.4,
  height: 1.55,
  title: String(P.title || "STUDIO 3D PBR DIORAMA"),
  value: "ACES + PMREM",
  subtitle: "Clay • Wood • 24K Gold • Volumetric",
  accentColor: "#38BDF8",
  progress: rm.interpolate(p, [0.15, 0.40], [0, 1])
});

// Volumetric God-Ray Spotlight Beam & 3D Floating Dust Motes
sc.addVolumetricBeam({
  from: [4.5, 11.0, 3.5],
  to: [0.2, 0.2, 0.0],
  topRadius: 0.6,
  bottomRadius: 4.2,
  color: "#FFE599",
  opacity: Number(P.beamIntensity || 0.22)
});
sc.addParticleField3D({
  type: "fireflies",
  count: 110,
  area: [10, 7, 10],
  center: [0, 2.8, 0],
  color: "#FFE066"
});

// Cinema Camera v3 Orbit + Organic Handheld Micro-Shake
sc.cam3D.orbit(p, [0, 1.45, 0], [10.8, 8.6], [4.6, 3.8], -0.55, 0.72, {
  shake: 0.04
});
sc.renderTo(ctx);

fx.grade(ctx, "pixar_vibrant");
"""

    const val BOTANICAL_NATURE_3D = """/*<studio-meta>
{
  "schemaVersion": 30,
  "title": "Botanical/Nature 3D Story",
  "defaultDurationSeconds": 12,
  "seed": 303,
  "colorGrade": "botanical_rich",
  "props": [
    {"key":"species","label":"Nama Tanaman","type":"text","default":"MONSTERA VERDE 3D"},
    {"key":"subtitle","label":"Subjudul","type":"text","default":"Pertumbuhan Organik & Simplex Wind Field"},
    {"key":"leafColor","label":"Warna Daun","type":"color","default":"#38A169"},
    {"key":"windStrength","label":"Hembusan Angin","type":"range","min":0.2,"max":2.5,"step":0.1,"default":1.2}
  ],
  "scenes": [
    {"id":"seed","label":"1. Tunas & Tanah","start":0,"end":4.0},
    {"id":"bloom","label":"2. Pertumbuhan Batang","start":4.0,"end":8.0},
    {"id":"canopy","label":"3. Kanopi & Cahaya","start":8.0,"end":12.0}
  ],
  "audio": {
    "ambience": "lofi_garden",
    "ambienceVolume": 0.20,
    "cues": [
      {"p": 0.03, "sfx": "soil_crunch", "gain": 0.55},
      {"p": 0.28, "sfx": "water_drop", "gain": 0.58},
      {"p": 0.55, "sfx": "leaf_rustle", "gain": 0.56},
      {"p": 0.82, "sfx": "crystal_bloom", "gain": 0.62}
    ]
  }
}
</studio-meta>*/

const leafCol = String(P.leafColor || "#247345");
const wind = Number(P.windStrength || 0.9);
const pad = Math.min(W, H) * 0.065;
const innerW = W - pad * 2;

const sc = studio3D.createScene({
  lightingPreset: "studio_soft",
  shadows: true
});

// Warm Wooden Botanical Table + Soft Contact Shadow (no glaring white water or additive beam)
sc.addCylinder([0, -0.30, 0], 4.6, 4.4, 0.42, { material: "wood", color: "#7C5234", roughness: 0.80 });
sc.addCylinder([0, -0.58, 0], 4.85, 4.85, 0.16, { material: "stone", color: "#36404A", roughness: 0.88 });
sc.addBlobShadow([0, 0, -0.15], { radius: 1.55, opacity: 0.36, y: -0.075 });

// Hero Organic Fenestrated Monstera Deliciosa in Matte Terracotta Pot
const growthProg = rm.interpolate(p, [0.02, 0.58], [0.28, 1.0]);
sc.addPlant3D({
  pos: [0, -0.09, -0.15],
  scale: 1.48,
  leaves: 9,
  stemHeight: 2.05,
  leafColor: leafCol,
  potColor: "#B5603A",
  soilColor: "#38261B",
  wind: wind,
  growth: growthProg,
  seed: 303
});

// Subtle Companion Saplings & Pebbles
sc.addPlant3D({ pos: [-2.15, -0.09, -0.95], scale: 0.78, pot: true, leaves: 5, leafColor: "#2C7E4E", potColor: "#9E5333", wind: wind * 0.85, growth: rm.interpolate(p, [0.10, 0.70], [0.22, 1]), seed: 311 });
sc.addPlant3D({ pos: [2.15, -0.09, -0.85], scale: 0.72, pot: true, leaves: 5, leafColor: "#1E5F3A", potColor: "#A85936", wind: wind * 0.80, growth: rm.interpolate(p, [0.16, 0.76], [0.22, 1]), seed: 319 });

// Gentle Dust Motes (NormalBlending, soft warm cream — zero white washout)
sc.addParticleField3D({
  type: "dust",
  count: 65,
  area: [9, 6, 9],
  center: [0, 2.4, 0],
  color: "#E8E2CE",
  opacity: 0.38,
  size: 0.065
});

sc.cam3D.splineDolly(p, [
  [-4.4, 2.8, 7.2],
  [0.0, 2.5, 6.4],
  [4.1, 3.0, 7.0]
], [0, 1.45, -0.15], { shake: 0.018 });

// Layer 1: 3D World Render + World-Only Subtle Botanical Grade (STRICTLY BEFORE HUD)
sc.renderTo(ctx);
fx.grade(ctx, "botanical_rich", { intensity: 0.55 });

// Layer 2: Crisp Isolated 2D HUD (never touched by 3D lighting, bloom, or fx.grade)
const titleProg = rm.interpolate(p, [0.03, 0.25], [0, 1]);
ctx.save();
ctx.globalCompositeOperation = "source-over";
ctx.globalAlpha = titleProg;
ctx.fillStyle = "rgba(11, 24, 18, 0.84)";
ctx.beginPath();
ctx.roundRect(pad, H * 0.065, innerW, 108 * S, 22 * S);
ctx.fill();
ctx.strokeStyle = "rgba(134, 239, 172, 0.55)";
ctx.lineWidth = 2.5 * S;
ctx.stroke();

ctx.fillStyle = "#86EFAC";
ctx.font = "700 " + Math.round(22 * S) + "px 'JetBrains Mono', monospace";
ctx.textAlign = "left";
ctx.textBaseline = "middle";
ctx.fillText("STUDIO SOFT PBR · FENESTRATED LEAF", pad + 26 * S, H * 0.065 + 32 * S, innerW - 52 * S);

ctx.fillStyle = "#F2EFE6";
ctx.font = "800 " + Math.round(42 * S) + "px 'Plus Jakarta Sans', sans-serif";
ctx.fillText(String(P.species || "MONSTERA VERDE 3D"), pad + 26 * S, H * 0.065 + 74 * S, innerW - 52 * S);

// High-contrast bottom botanical card (>= 10:1 contrast ratio, crisp readable white/mint on deep forest charcoal)
const cardY = H * 0.82;
const cardH = 104 * S;
ctx.fillStyle = "rgba(10, 22, 16, 0.90)";
ctx.beginPath();
ctx.roundRect(pad, cardY, innerW, cardH, 22 * S);
ctx.fill();
ctx.strokeStyle = "#4ADE80";
ctx.lineWidth = 2.5 * S;
ctx.stroke();

ctx.fillStyle = "#4ADE80";
ctx.fillRect(pad + 22 * S, cardY + 22 * S, 7 * S, cardH - 44 * S);

ctx.fillStyle = "#F2EFE6";
ctx.font = "700 " + Math.round(30 * S) + "px 'Plus Jakarta Sans', sans-serif";
ctx.fillText(String(P.subtitle || "Pertumbuhan Organik & Simplex Wind Field"), pad + 44 * S, cardY + 42 * S, innerW - 68 * S);

ctx.fillStyle = "#A7F3D0";
ctx.font = "600 " + Math.round(21 * S) + "px 'JetBrains Mono', monospace";
ctx.fillText("GROWTH " + Math.round(growthProg * 100) + "%  ·  TERRACOTTA POT  ·  0% CLIPPING", pad + 44 * S, cardY + 76 * S, innerW - 68 * S);
ctx.restore();
"""

    const val LIQUID_GLASS_COLOR_GRADE = """/*<studio-meta>
{
  "schemaVersion": 30,
  "title": "Liquid Glass & Color Grading Showcase",
  "defaultDurationSeconds": 10,
  "seed": 304,
  "colorGrade": "cinema_teal_orange",
  "props": [
    {"key":"headline","label":"Judul Utama","type":"text","default":"OPTICAL GLASS & LUT"},
    {"key":"gradePreset","label":"Preset Color Grade","type":"text","default":"cinema_teal_orange"},
    {"key":"accent","label":"Warna Aksen","type":"color","default":"#38BDF8"},
    {"key":"glassIor","label":"Indeks Refraksi (IOR)","type":"range","min":1.15,"max":1.85,"step":0.05,"default":1.52}
  ],
  "scenes": [
    {"id":"s1","label":"1. Chrome & Glass 3D","start":0,"end":5.0},
    {"id":"s2","label":"2. Optical Lens & LUT","start":5.0,"end":10.0}
  ],
  "audio": {
    "ambience": "ios_glass_chimes",
    "ambienceVolume": 0.18,
    "cues": [
      {"p": 0.03, "sfx": "glass_slide", "gain": 0.60},
      {"p": 0.32, "sfx": "crystal_tap", "gain": 0.56},
      {"p": 0.64, "sfx": "prism_ping", "gain": 0.58},
      {"p": 0.88, "sfx": "crystal_bloom", "gain": 0.62}
    ]
  }
}
</studio-meta>*/

const accent = String(P.accent || "#38BDF8");
const ior = Number(P.glassIor || 1.52);
const pad = Math.min(W, H) * 0.07;
const innerW = W - pad * 2;

const sc = studio3D.createScene({
  lightingPreset: "apple_keynote",
  shadows: true
});

// 3D Chrome, Gold & Glass Sculptures reflecting PMREM Studio Softboxes
sc.addSphere([0, 1.4, 0], 1.15, { material: "chrome", color: "#F8FAFC" });
sc.addRoundedBox([-2.0, 1.2, -0.6], [1.3, 1.3, 1.3], {
  material: "gold",
  color: "#FFD166",
  rot: [t * 0.6, t * 0.8, 0]
});
sc.addLathe([[0.0, 0.0], [0.65, 0.1], [0.42, 0.8], [0.75, 1.6], [0.55, 2.1]], {
  pos: [2.0, 0.2, -0.5],
  material: "glass",
  color: accent,
  rot: [0, -t * 0.5, 0]
});
sc.addParticleField3D({ type: "dust", count: 90, color: "#BAE6FD" });
sc.cam3D.orbit(p, [0, 1.3, 0], 8.8, 3.2, -0.5, 0.65);
sc.renderTo(ctx);
fx.grade(ctx, String(P.gradePreset || "cinema_teal_orange"));

// Foreground WebGL2 Refractive Liquid Glass Card & Moving Optical Lens
const cardW = innerW;
const cardH = H * 0.24;
const cardY = H * 0.56;
fx.glass.refract(ctx, pad, cardY, cardW, cardH, 38 * S, {
  ior: ior,
  chroma: 0.018,
  blur: 1.1,
  rimGlow: 0.95,
  tint: "rgba(15, 23, 42, 0.22)",
  sweep: (p * 1.8) % 1
});

rm.drawKineticText(ctx, String(P.headline || "OPTICAL GLASS & LUT"), pad + 36 * S, cardY + 34 * S, {
  maxWidth: cardW - 72 * S,
  fontSize: 54 * S,
  mode: "char_wave",
  progress: rm.interpolate(p, [0.02, 0.40], [0, 1]),
  color: "#FFFFFF",
  accentColor: accent
});

ctx.fillStyle = "#BAE6FD";
ctx.font = "600 " + Math.round(25 * S) + "px 'JetBrains Mono', monospace";
ctx.fillText("Grade: " + String(P.gradePreset || "cinema_teal_orange") + " • IOR " + ior.toFixed(2), pad + 36 * S, cardY + cardH - 44 * S);

// Moving Refractive Magnifier Lens
const lensX = W * (0.5 + 0.26 * Math.cos(t * 1.4));
const lensY = H * (0.32 + 0.10 * Math.sin(t * 2.1));
fx.glass.lens(ctx, lensX, lensY, 130 * S, {
  ior: ior + 0.1,
  chroma: 0.024,
  blur: 0.45,
  rimGlow: 1.0
});
"""

    const val LONG_FORM_90S_EXPLAINER = """/*<studio-meta>
{
  "schemaVersion": 30,
  "title": "Long-Form 90s Multi-Scene Explainer",
  "defaultDurationSeconds": 90,
  "seed": 305,
  "colorGrade": "kodak_2383",
  "props": [
    {"key":"topic","label":"Topik Dokumenter","type":"text","default":"ARSITEKTUR ENERGI MASA DEPAN"},
    {"key":"presenter","label":"Nama Narator","type":"text","default":"STUDIO CINEMA v3.0"},
    {"key":"accent","label":"Warna Aksen","type":"color","default":"#F59E0B"},
    {"key":"cameraShake","label":"Getaran Kamera","type":"range","default":0.03,"min":0.0,"max":0.15,"step":0.01}
  ],
  "scenes": [
    {"id":"act1","label":"1. Hook & Masalah (0-15s)","start":0,"end":15},
    {"id":"act2","label":"2. Analisis Data (15-30s)","start":15,"end":30},
    {"id":"act3","label":"3. Solusi 3D PBR (30-45s)","start":30,"end":45},
    {"id":"act4","label":"4. Ekosistem Hijau (45-60s)","start":45,"end":60},
    {"id":"act5","label":"5. Dampak Global (60-75s)","start":60,"end":75},
    {"id":"act6","label":"6. Kesimpulan & CTA (75-90s)","start":75,"end":90}
  ],
  "audio": {
    "ambience": "documentary_pulse",
    "ambienceVolume": 0.18,
    "cues": [
      {"t": 0.4, "sfx": "cinema_boom", "gain": 0.65},
      {"t": 15.0, "sfx": "silk_swoosh", "gain": 0.60},
      {"t": 30.0, "sfx": "air_whoosh", "gain": 0.62},
      {"t": 45.0, "sfx": "leaf_rustle", "gain": 0.58},
      {"t": 60.0, "sfx": "sparkle_chime", "gain": 0.60},
      {"t": 75.0, "sfx": "crystal_bloom", "gain": 0.68}
    ]
  }
}
</studio-meta>*/

const accent = String(P.accent || "#F59E0B");
const pad = Math.min(W, H) * 0.07;
const innerW = W - pad * 2;
const secFrames = 15 * fps;

function renderChapterBanner(c, chapterNum, title, subtitle, localP) {
  ui.drawPill(c, pad, H * 0.075, "BAB 0" + chapterNum + " • " + String(P.presenter || "STUDIO CINEMA v3.0"), accent, "#0F172A", Math.round(21 * S));
  rm.drawKineticText(c, title, pad, H * 0.13, {
    maxWidth: innerW,
    fontSize: 58 * S,
    mode: "word_stagger",
    progress: rm.interpolate(localP, [0, 0.25], [0, 1]),
    color: "#F8FAFC",
    accentColor: accent,
    highlightWord: 1
  });
  fx.glass.pill(c, pad, H * 0.82, innerW, 88 * S, subtitle, {
    ior: 1.46,
    blur: 0.95,
    tint: "rgba(15, 23, 42, 0.35)"
  });
}

rm.transitionSeries([
  {
    durationInFrames: secFrames,
    transition: "fade",
    transitionFrames: Math.round(fps * 0.8),
    render: ({ ctx: c, progress: lp, localFrame: lf }) => {
      const sc = studio3D.createScene({ lightingPreset: "golden_hour" });
      sc.addTerrain({ size: 22, material: "stone", color: "#334155" });
      sc.addVilla({ pos: [0, 0, 0], floors: 2, progress: lp });
      sc.addVolumetricBeam({ from: [6, 12, 4], to: [0, 0, 0], opacity: 0.20 });
      sc.cam3D.orbit(lp, [0, 1.5, 0], 12, 4.5, -0.6, 0.4, { shake: 0.03 });
      sc.renderTo(c);
      fx.grade(c, "kodak_2383");
      renderChapterBanner(c, 1, String(P.topic || "ARSITEKTUR ENERGI MASA DEPAN"), "Bab 1: Transformasi Kota Berkelanjutan (00:00 - 00:15)", lp);
    }
  },
  {
    durationInFrames: secFrames,
    transition: "slide",
    transitionFrames: Math.round(fps * 0.8),
    render: ({ ctx: c, progress: lp, localFrame: lf }) => {
      c.fillStyle = "#0B132B";
      c.fillRect(0, 0, W, H);
      const vals = [38, 64, 82, 96];
      const labels = ["2023", "2024", "2025", "2026"];
      vals.forEach((v, idx) => {
        const bp = rm.spring({ frame: lf - idx * 8, fps, config: rm.SPRINGS.snappy });
        const bx = pad + idx * (innerW / 4) + 18 * S;
        const bw = (innerW / 4) - 36 * S;
        const bh = (v / 100) * (H * 0.36) * bp;
        const by = H * 0.68 - bh;
        rm.drawSquircle(c, bx, by, bw, Math.max(12 * S, bh), 18 * S, { fill: idx === 3 ? accent : "#38BDF8" });
        c.fillStyle = "#F8FAFC";
        c.font = "700 " + Math.round(26 * S) + "px 'JetBrains Mono', monospace";
        c.fillText(Math.round(v * bp) + "%", bx + 12 * S, by - 16 * S);
        c.fillStyle = "#94A3B8";
        c.fillText(labels[idx], bx + 12 * S, H * 0.72);
      });
      renderChapterBanner(c, 2, "LONJAKAN EFISIENSI ENERGI +96%", "Bab 2: Analisis Telemetri & Kurva Pertumbuhan (00:15 - 00:30)", lp);
    }
  },
  {
    durationInFrames: secFrames,
    transition: "wipe",
    transitionFrames: Math.round(fps * 0.8),
    render: ({ ctx: c, progress: lp }) => {
      const sc = studio3D.createScene({ lightingPreset: "pixar_studio" });
      sc.addRoundedBox([0, -0.3, 0], [10, 0.6, 10], { material: "marble" });
      sc.addCharacter3D({ pos: [-1.5, 0, 0.5], scale: 1.2, outfitColor: "#2563EB", action: "wave", progress: lp });
      sc.addFloatingCard3D({ pos: [1.4, 2.4, -0.4], title: "REAKTOR BERSIH", value: "4.8 GW", subtitle: "Zero Emission Core", accentColor: accent, progress: lp });
      sc.cam3D.orbit(lp, [0, 1.4, 0], 10, 3.8, -0.4, 0.5);
      sc.renderTo(c);
      fx.grade(c, "kodak_2383");
      renderChapterBanner(c, 3, "DESAIN MODULAR & MATERIAL PBR", "Bab 3: Simulasi Karakter & Reaktor Bersih (00:30 - 00:45)", lp);
    }
  },
  {
    durationInFrames: secFrames,
    transition: "iris",
    transitionFrames: Math.round(fps * 0.8),
    render: ({ ctx: c, progress: lp }) => {
      const sc = studio3D.createScene({ lightingPreset: "sunlit_botanical" });
      sc.addCylinder([0, -0.2, 0], 5.5, 5.2, 0.4, { material: "moss" });
      sc.addPlant3D({ pos: [0, 0, 0], scale: 1.5, leaves: 8, growth: rm.interpolate(lp, [0, 0.6], [0.25, 1]) });
      sc.addParticleField3D({ type: "fireflies", count: 100 });
      sc.cam3D.orbit(lp, [0, 1.5, 0], 9.2, 3.5, -0.5, 0.6);
      sc.renderTo(c);
      fx.grade(c, "kodak_2383");
      renderChapterBanner(c, 4, "HARMONI EKOSISTEM BOTANI 3D", "Bab 4: Integrasi Alam & Sensor Biometrik (00:45 - 01:00)", lp);
    }
  },
  {
    durationInFrames: secFrames,
    transition: "filmBurn",
    transitionFrames: Math.round(fps * 0.8),
    render: ({ ctx: c, progress: lp }) => {
      const sc = studio3D.createScene({ lightingPreset: "moonlight_cinema" });
      sc.addSphere([0, 1.6, 0], 1.45, { material: "glass", color: "#38BDF8" });
      sc.addSphere([0, 1.6, 0], 0.85, { material: "gold", color: accent });
      sc.addParticleField3D({ type: "dust", count: 140, color: "#93C5FD" });
      sc.cam3D.orbit(lp, [0, 1.6, 0], 8.5, 3.0, -0.7, 0.7);
      sc.renderTo(c);
      fx.grade(c, "kodak_2383");
      renderChapterBanner(c, 5, "JARINGAN DISTRIBUSI GLOBAL", "Bab 5: Sinkronisasi Jaringan Lintas Benua (01:00 - 01:15)", lp);
    }
  },
  {
    durationInFrames: secFrames,
    render: ({ ctx: c, progress: lp }) => {
      const sc = studio3D.createScene({ lightingPreset: "apple_keynote" });
      sc.addRoundedBox([0, 1.2, 0], [2.4, 2.4, 2.4], { material: "gold", color: accent, rot: [lp * 1.2, lp * 2.4, 0] });
      sc.addVolumetricBeam({ from: [0, 11, 2], to: [0, 0, 0], color: "#FDE68A", opacity: 0.25 });
      sc.cam3D.orbit(lp, [0, 1.2, 0], 9.0, 3.2, -0.3, 0.5);
      sc.renderTo(c);
      fx.grade(c, "kodak_2383");
      renderChapterBanner(c, 6, "SIAP MENUJU MASA DEPAN 2030", "Bab 6: Kesimpulan & Implementasi Penuh (01:15 - 01:30)", lp);
    }
  }
]);
"""

    const val TOON_3D_STORY_SHOWCASE = """/*<studio-meta>
{
  "schemaVersion": 31,
  "title": "Toon 3D Story Showcase",
  "defaultDurationSeconds": 15,
  "seed": 311,
  "colorGrade": "none",
  "props": [
    {"key":"badge","label":"Header Badge","type":"text","default":"FAKTA HEWAN DI LUAR NALAR"},
    {"key":"stampText","label":"Stamp Penutup","type":"text","default":"DI LUAR NALAR"},
    {"key":"catName","label":"Nama Kucing","type":"text","default":"Mochi"},
    {"key":"shrimpPower","label":"Tekanan Jet (dB)","type":"text","default":"210 dB"}
  ],
  "scenes": [
    {"id":"b1","label":"1. Wide Room","start":0,"end":3},
    {"id":"b2","label":"2. Closeup Worry","start":3,"end":6},
    {"id":"b3","label":"3. Cutaway Shrimp","start":6,"end":9},
    {"id":"b4","label":"4. OTS Dossier","start":9,"end":12},
    {"id":"b5","label":"5. Stamp & Replay","start":12,"end":15}
  ],
  "audio": {
    "ambience": "room_tone",
    "ambienceVolume": 0.14,
    "cues": [
      {"t": 0.15, "sfx": "bubble_pop", "gain": 0.55},
      {"t": 3.05, "sfx": "comic_zip", "gain": 0.52},
      {"t": 6.10, "sfx": "water_drop", "gain": 0.60},
      {"t": 7.55, "sfx": "impact_thud", "gain": 0.72},
      {"t": 9.10, "sfx": "paper_flip", "gain": 0.58},
      {"t": 12.20, "sfx": "stamp_hit", "gain": 0.78},
      {"t": 13.80, "sfx": "sparkle_chime", "gain": 0.60}
    ]
  }
}
</studio-meta>*/

// 15s 9:16 30fps Toon Cinema Pro 5-Beat Storyboard
const beat = t < 3 ? 1 : (t < 6 ? 2 : (t < 9 ? 3 : (t < 12 ? 4 : 5)));
const catName = String(P.catName || "Mochi");
const badgeTitle = String(P.badge || "FAKTA HEWAN DI LUAR NALAR");
const stampLabel = String(P.stampText || "DI LUAR NALAR");
const shrimpDb = String(P.shrimpPower || "210 dB");

const cues = [
  { start: 0.15, end: 2.90, text: "Kucing ini kira cuma udang kecil biasa!" },
  { start: 3.10, end: 5.90, text: "Tunggu... kenapa air di akuarium bergetar?" },
  { start: 6.10, end: 8.90, text: "Udang pistol menembak gelembung sonik 210 dB!" },
  { start: 9.10, end: 11.90, text: "Suhunya sempat menyamai permukaan matahari!" },
  { start: 12.10, end: 14.85, text: "Kecil-kecil, kekuatannya benar-benar di luar nalar!" }
];

// --- LAYER 1 & 2: 3D WORLD (STRICT SINGLE COLOR PATH) ---
if (beat === 3) {
  // BEAT 3 (6-9s): Underwater Cutaway + Pistol Shrimp IK Antenna + Snap Claw
  const sc = studio3D.createScene({ mode: "toon", lightingPreset: "underwater_soft", shadows: true, fov: 44 });
  sc.post.preset("toon_clean");

  const sandTex = sc.tex.sandCaustics({ seed: 311, repeat: [2, 2] });
  sandTex.update(t);

  sc.kit.aquarium({ pos: [0, 0, 0], width: 5.2, height: 3.4, depth: 3.6, waterLevel: 0.85, seed: 311 });
  sc.addCutawayBlock({ pos: [0, -0.45, 0], width: 4.8, height: 1.1, depth: 3.2, topTex: sandTex, sideTex: "soilCutaway", seed: 311 });

  const targetPebble = sc.addSphere([1.15, 0.35, 0.35], 0.24, { material: "stone", color: "#5C6B73" });
  sc.addBlobShadow(targetPebble, { radius: 0.34, opacity: 0.34 });

  const local3 = t - 6.0;
  const shrimp = sc.actor.addSeaCreature("shrimp", {
    pos: [-0.85, 0.28, 0.15],
    scale: 1.15,
    color: "#D95D39",
    accentColor: "#F2A65A",
    rotY: 0.22,
    t
  });
  shrimp.aimAntenna([1.15, 0.35 + Math.sin(local3 * 3.2) * 0.14, 0.35]);
  const snapProg = clampNum((local3 - 1.35) / 0.55, 0, 1);
  shrimp.snapClaw(snapProg);
  sc.addBlobShadow(shrimp.root, { radius: 0.85, opacity: 0.36 });
  sc.enableSceneOutlines({ pxWidth: 2.2, color: "#141820" });

  // Low-angle hero shot with impact shake right at claw snap
  sc.cam3D.shotPreset("low_angle", shrimp.root, { distance: 3.85, azimuth: 0.28, elevation: -0.06, fov: 44, t: local3 });
  if (local3 > 1.40 && local3 < 2.35) {
    sc.cam3D.shake({ amp: 0.14, freq: 2.4, decay: 2.8, t: local3 - 1.40 });
  }
  sc.renderTo(ctx);

  // --- LAYER 3: PURE 2D COMIC HUD (ZERO FX/FILTER) ---
  const antPt = sc.projectToScreen(shrimp.anchors.antennaTip);
  const tgtPt = sc.projectToScreen(targetPebble);
  if (antPt.visible) {
    ui.comic.drawFloatingAlert(ctx, antPt.x, antPt.y, "signal", {
      progress: clampNum(local3 / 0.32, 0, 1),
      radius: 34 * S,
      t
    });
  }
  if (tgtPt.visible) {
    ui.comic.drawCrosshairHud(ctx, tgtPt.x, tgtPt.y, {
      progress: clampNum((local3 - 0.35) / 0.35, 0, 1),
      radius: 46 * S,
      label: snapProg > 0.2 ? ("SONIK " + shrimpDb) : "TARGET TERKUNCI",
      t
    });
  }
  ui.comic.drawNameTag(ctx, W * 0.5, H * 0.13, "Udang Pistol (Alpheidae)", {
    subtitle: "Kecepatan jepitan 100 km/jam",
    accent: "#E55934",
    progress: clampNum(local3 / 0.35, 0, 1)
  });
} else {
  // BEATS 1, 2, 4, 5: Warm Toon Room + Calico Cat
  const sc = studio3D.createScene({ mode: "toon", lightingPreset: "warm_room", shadows: true, fov: 44 });
  sc.post.preset("toon_clean");

  sc.kit.room({ width: 7.4, height: 4.8, depth: 6.4, wallColor: "#E8DFC8", floorTex: "ceramicTile", seed: 311 });
  sc.kit.cardboardBox({ pos: [-1.75, 0, -1.15], size: [1.35, 0.95, 1.15], openLid: true, rotY: 0.32, seed: 311 });
  sc.kit.aquarium({ pos: [1.55, 0, -1.35], width: 1.9, height: 1.25, depth: 1.15, waterLevel: 0.82, seed: 311 });

  let catMood = "happy";
  let catTalk = 0;
  let headYaw = Math.sin(t * 1.4) * 0.15;
  let headPitch = 0;
  if (beat === 2) {
    catMood = "worry";
    headYaw = 0.28 + Math.sin(t * 3.1) * 0.08;
    headPitch = -0.06;
  } else if (beat === 4) {
    catMood = "shocked";
    catTalk = 0.45 + 0.35 * Math.abs(Math.sin(t * 9.0));
    headYaw = -0.16;
  } else if (beat === 5) {
    catMood = t < 13.45 ? "crying" : "happy";
    headPitch = t < 13.45 ? -0.12 : 0.08;
  }

  const cat = sc.actor.addCat({
    pos: [-0.15, 0, 0.15],
    scale: 1.05,
    fur: "calico",
    mood: catMood,
    talk: catTalk,
    headYaw,
    headPitch,
    squash: beat === 5 && t >= 13.45 ? studio3D.anim.squashStretch(clampNum((t - 13.45) / 0.45, 0, 1), 0.18).sy : 1.0,
    seed: 311,
    t
  });
  sc.addBlobShadow(cat.root, { radius: 0.88, opacity: 0.34 });
  sc.enableSceneOutlines({ pxWidth: 2.3, color: "#141820" });

  // Story Camera Sequence with overlapping camera chain
  sc.cam3D.sequence([
    {
      from: 0, to: 3, preset: "wide", target: cat.root, distance: 5.2, azimuth: 0.26, elevation: 0.22,
      moves: [
        { s: 0, e: 54, dx: -0.35, dz: -0.32, ez: "amTail" },
        { s: 38, e: 90, dx: 0.28, dy: -0.08, ez: "amMid" }
      ]
    },
    { from: 3, to: 6, preset: "closeup", target: cat.root, distance: 2.35, azimuth: 0.14, elevation: 0.12, blend: 0.45, ease: "amMid" },
    { from: 6, to: 9, preset: "wide", target: cat.root, distance: 4.5 },
    { from: 9, to: 12, preset: "ots", target: cat.root, distance: 3.15, azimuth: -0.58, elevation: 0.16, blend: 0.35 },
    { from: 12, to: 15, preset: "closeup", target: cat.root, distance: 2.75, azimuth: 0.10, elevation: 0.14, blend: 0.40 }
  ], t);
  sc.renderTo(ctx);

  // --- LAYER 3: PURE 2D COMIC HUD (ZERO FX/FILTER) ---
  const headPt = sc.projectToScreen(cat.anchors.headTop);
  if (beat === 1) {
    ui.comic.drawBadgeHeader(ctx, badgeTitle, {
      progress: clampNum(t / 0.40, 0, 1),
      accent: "#F5B82E",
      tag: true
    });
    ui.comic.drawNameTag(ctx, headPt.x, H * 0.66, catName + " si Kucing", {
      subtitle: "Saksi mata kejadian",
      accent: "#26A669",
      progress: clampNum((t - 0.55) / 0.35, 0, 1)
    });
  } else if (beat === 2) {
    const local2 = t - 3.0;
    const alertKind = local2 < 1.5 ? "question" : "exclaim";
    if (headPt.visible) {
      ui.comic.drawFloatingAlert(ctx, headPt.x, headPt.y, alertKind, {
        progress: clampNum((local2 % 1.5) / 0.28, 0, 1),
        radius: 38 * S,
        t
      });
    }
    ui.comic.drawSpeechBubble(ctx, headPt.x, headPt.y - 44 * S, local2 < 1.5 ? "Suara apa barusan?" : "LHO, AIRNYA BERGETAR!", {
      progress: clampNum((local2 - 0.25) / 0.30, 0, 1)
    });
  } else if (beat === 4) {
    const local4 = t - 9.0;
    ui.comic.drawDocumentCard(ctx, "LAPORAN SONIK UDANG PISTOL", [
      "Suara ledakan mencapai " + shrimpDb + " (lebih keras dari konser).",
      "Gelembung kavitasi kolaps menghasilkan kilatan panas 4.700°C.",
      "Cukup untuk melumpuhkan mangsa tanpa menyentuhnya!"
    ], {
      y: H * 0.11,
      highlightIndex: local4 > 1.1 ? 1 : 0,
      progress: clampNum(local4 / 0.35, 0, 1)
    });
    ui.comic.drawComparisonMeter(ctx,
      { label: "Konser Rock", value: 120, unit: " dB", color: "#2FA4D9" },
      { label: "Udang Pistol", value: 210, unit: " dB", color: "#E53935" },
      { y: H * 0.58, max: 230, mode: "bars", progress: clampNum((local4 - 0.45) / 0.38, 0, 1) }
    );
  } else if (beat === 5) {
    const local5 = t - 12.0;
    ui.comic.drawReplayBadge(ctx, "REPLAY 0.3x", {
      progress: clampNum(local5 / 0.28, 0, 1),
      t
    });
    ui.comic.drawStamp(ctx, stampLabel, {
      y: H * 0.28,
      progress: clampNum((local5 - 0.25) / 0.30, 0, 1),
      color: "#C81E2B"
    });
    if (headPt.visible && t >= 13.45) {
      ui.comic.drawFloatingAlert(ctx, headPt.x, headPt.y, "heart", {
        progress: clampNum((t - 13.45) / 0.30, 0, 1),
        radius: 34 * S,
        t
      });
    }
  }
}

// --- LAYER 4: TOON STROKE CAPTIONS (9:16 SAFE BOTTOM) ---
ui.captions(ctx, cues, t, {
  preset: beat === 5 ? "toon_stroke_yellow" : "toon_stroke",
  size: 46 * S
});
"""

    const val V31_API_SMOKE_TEST = """/*<studio-meta>
{
  "schemaVersion": 31,
  "title": "v3.1 API Smoke Test (Dev)",
  "defaultDurationSeconds": 6,
  "seed": 3199,
  "colorGrade": "none",
  "props": []
}
</studio-meta>*/

// Dev-only comprehensive smoke test exercising every v3.1 API >= 1x
studio3D.tex.preload(["sandCaustics", "cardboard", "wireMesh", "ceramicTile", "woodPlank", "furPattern", "soilCutaway"], 3199);

const sc = studio3D.createScene({ mode: "toon", lightingPreset: "toon_day", shadows: true, fov: 45 });
sc.post.preset("toon_clean");

// All 7 procedural story textures + cutaway + all 5 diorama kits
const tSand = sc.tex.sandCaustics({ seed: 3199 });
tSand.update(t);
const tCard = sc.tex.cardboard({ seed: 3199 });
const tWire = sc.tex.wireMesh({ type: "hex", seed: 3199 });
const tTile = sc.tex.ceramicTile({ seed: 3199 });
const tWood = sc.tex.woodPlank({ seed: 3199 });
const tFur = sc.tex.furPattern({ kind: "calico", seed: 3199 });
const tSoil = sc.tex.soilCutaway({ seed: 3199 });

sc.kit.ground({ pos: [0, -0.05, 0], size: 12, tex: tWood, seed: 3199 });
sc.kit.room({ pos: [0, 0, -2.5], width: 7, height: 4.5, depth: 6, floorTex: tTile, seed: 3199 });
sc.kit.cardboardBox({ pos: [-2.1, 0, -0.6], size: [1.0, 0.8, 0.9], seed: 3199 });
sc.kit.wireCage({ pos: [2.1, 0, -0.6], size: [1.1, 1.0, 1.0], meshType: "hex", seed: 3199 });
sc.kit.aquarium({ pos: [0, 0, -1.6], width: 2.0, height: 1.2, depth: 1.2, seed: 3199 });
sc.addCutawayBlock({ pos: [0, -0.5, 1.2], width: 2.0, height: 0.7, depth: 1.2, topTex: tSand, sideTex: tSoil, seed: 3199 });

// All geo factories + toon mat + outlines + edge lines + blob shadow
const toonMat = sc.mat.toon({ color: studio3D.safe.clampColor("#FFFFFF"), bands: 3, map: tCard });
const gBox = new sc.THREE.Mesh(sc.geo.roundedBox(0.6, 0.6, 0.6, 0.1), toonMat);
gBox.position.set(-1.1, 0.4, 0.6);
sc.scene.add(gBox);
sc.addOutline(gBox, { pxWidth: 2.2 });
sc.addEdgeLines(gBox, "#141820", 28);
sc.addBlobShadow(gBox, { radius: 0.5 });

const gCap = new sc.THREE.Mesh(sc.geo.capsule(0.18, 0.38, 6, 12), sc.mat.toon({ color: "#38BDF8", map: tFur }));
gCap.position.set(1.1, 0.45, 0.6);
sc.scene.add(gCap);

const gBean = new sc.THREE.Mesh(sc.geo.bean(0.24, 0.42), sc.mat.toon({ color: "#F5B82E", map: tWire }));
gBean.position.set(0.0, 0.45, 0.9);
sc.scene.add(gBean);

const gLeaf = new sc.THREE.Mesh(sc.geo.monsteraLeaf({ length: 0.75, holes: 3, seed: 3199 }), sc.mat.toon({ color: "#2D7A4F" }));
gLeaf.position.set(0.55, 0.8, 0.5);
sc.scene.add(gLeaf);

// All 3 expressive actor types
const human = sc.actor.addChibiHuman({ pos: [-0.9, 0, 0.0], mood: "excited", talk: 0.4, seed: 3199, t });
const cat = sc.actor.addCat({ pos: [0.0, 0, 0.1], fur: "calico", mood: "happy", seed: 3199, t });
const shrimp = sc.actor.addSeaCreature("shrimp", { pos: [0.95, 0.3, 0.2], seed: 3199, t });
shrimp.aimAntenna([0.0, 0.6, 0.1]);
shrimp.snapClaw(clampNum(p * 1.4, 0, 1));
sc.enableSceneOutlines({ pxWidth: 2.0 });

// POV prop 2nd pass + Story Camera APIs
const povProp = new sc.THREE.Mesh(sc.geo.roundedBox(0.22, 0.12, 0.34, 0.03), sc.mat.toon({ color: "#2E3A4D" }));
sc.cam3D.attachPovProp(povProp, [0.34, -0.32, -0.82], { fov: 62 });

const chain3 = sc.cam3D.evalCamChain(frame, [
  { s: 0, e: 40, dx: 0.2, dz: -0.3, ez: "amTail" },
  { s: 28, e: 70, dx: -0.2, dy: 0.1, ez: "amMid" }
], { x: 0, y: 0, z: 0 });
sc.cam3D.sequence([
  { from: 0, to: 2, preset: "wide", target: cat.root, distance: 5.0 },
  { from: 2, to: 4, preset: "closeup", target: cat.root, distance: 2.5, blend: 0.3 },
  { from: 4, to: 6, preset: "ots", target: human.root, distance: 3.2, blend: 0.3 }
], t);
if (t > 5.2) sc.cam3D.follow(cat.root, [0, 1.8, 4.2]);
sc.cam3D.shake({ amp: 0.03, freq: 1.8, decay: 1.2, t });
sc.renderTo(ctx);

// 3D->2D projection & bounding rect
const ptHead = sc.projectToScreen(cat.anchors.headTop);
const rectCat = sc.worldToScreenRect(cat.root);

// Remotion Kinetic Mograph Addendum A/C APIs
const cam2 = rm.evalCamChain(frame, [
  { s: 0, e: 30, dx: 24, dy: -8, ds: 0.04, dr: 0.5, ez: rm.EZ.amTail },
  { s: 21, e: 55, dx: -24, dy: 8, ds: -0.02, dr: -0.5, ez: rm.EZ.amMid }
]);
const measW = rm.measureTextWidth("SMOKE TEST", "800 32px 'Plus Jakarta Sans', sans-serif");
rm.drawTile(ctx, W * 0.06, H * 0.72, Math.max(200 * S, measW), 72 * S, { bg: "#F2EFE6" });
rm.drawKineticRow(ctx, ["TOON", "CINEMA", "PRO"], { frame, y: H * 0.67, fontSize: 38 * S, color: "#F2EFE6", strokeColor: "#141820" });
rm.drawWaveform(ctx, frame, [0.2, 0.5, 0.8, 0.6, 0.4, 0.9, 0.5], { y: H * 0.93, dark: true });

// All 9 ui.comic HUD primitives
ui.comic.drawBadgeHeader(ctx, "V3.1 SMOKE TEST", { progress: studio3D.anim.easeOutBack(clampNum(p * 4, 0, 1)) });
ui.comic.drawFloatingAlert(ctx, ptHead.x, ptHead.y, "warning", { progress: 1, t });
ui.comic.drawDocumentCard(ctx, "API CHECK", ["Textures: " + sc.tex.stats().count, "CamSpeed: " + (chain3.speed + cam2.speed).toFixed(2)], { y: H * 0.14, width: W * 0.44, x: W * 0.05 });
ui.comic.drawCrosshairHud(ctx, rectCat.cx, rectCat.cy, { radius: 42 * S, label: "CAT", t });
ui.comic.drawComparisonMeter(ctx, { label: "A", value: 60 }, { label: "B", value: 90 }, { y: H * 0.48, mode: "tug", width: W * 0.44, x: W * 0.52 });
ui.comic.drawStamp(ctx, "VERIFIED", { y: H * 0.34, x: W * 0.74, fontSize: 30 * S });
ui.comic.drawReplayBadge(ctx, "REPLAY 0.3x", { x: W * 0.56, y: H * 0.08, t });
ui.comic.drawSpeechBubble(ctx, ptHead.x, ptHead.y - 30 * S, "Semua API v3.1 aktif!");
ui.comic.drawNameTag(ctx, W * 0.25, H * 0.62, "Mochi", { subtitle: "Calico Actor" });

// toon_stroke & toon_stroke_yellow captions
ui.captions(ctx, [{ start: 0, end: 6, text: "Verifikasi Toon Cinema Pro v3.1 berhasil!" }], t, {
  preset: t < 3 ? "toon_stroke" : "toon_stroke_yellow"
});
"""

    // =========================================================================
    // 3 NEW SHOWCASE TEMPLATES v4.0 ("DIRECTOR'S CUT OS")
    // =========================================================================

    const val V40_DIRECTORS_CUT_LIPSYNC_PHYSICS_3D = """/*<studio-meta>
{
  "schemaVersion": 40,
  "title": "v4.0 Director's Cut: Lip-Sync & Physics Toon 3D",
  "defaultDurationSeconds": 15,
  "seed": 401,
  "colorGrade": "none",
  "props": [
    {"key":"hostName","label":"Nama Host","type":"text","default":"Alya"},
    {"key":"catName","label":"Nama Kucing","type":"text","default":"Mochi"},
    {"key":"scarfColor","label":"Warna Syal Verlet","type":"color","default":"#EF4444"},
    {"key":"windPower","label":"Angin Fisika","type":"range","min":0.2,"max":2.5,"step":0.1,"default":1.15}
  ],
  "scenes": [
    {"id":"b1","label":"1. Studio Lip-Sync","start":0,"end":5},
    {"id":"b2","label":"2. Verlet Chain & Gravity","start":5,"end":10},
    {"id":"b3","label":"3. Golden Hour Finale","start":10,"end":15}
  ],
  "audio": {
    "ambience": "room_tone",
    "ambienceVolume": 0.14,
    "bgmPreset": "playful_toon_plucks",
    "bgmVolume": 0.22,
    "cues": [
      {"t": 0.20, "sfx": "bubble_pop", "gain": 0.62, "pan": -0.25, "pitch": 1.0, "reverb": "room"},
      {"t": 2.40, "sfx": "cat_meow_cute", "gain": 0.68, "pan": 0.35, "pitch": 1.05, "reverb": "room"},
      {"t": 5.05, "sfx": "boing_cartoon", "gain": 0.65, "pan": 0.0, "pitch": 1.0, "reverb": "none"},
      {"t": 6.40, "sfx": "coin_drop_spin", "gain": 0.62, "pan": -0.3, "pitch": 1.1, "reverb": "room"},
      {"t": 10.10, "sfx": "lightbulb_idea_ding", "gain": 0.66, "pan": 0.2, "pitch": 1.0, "reverb": "hall"},
      {"t": 12.80, "sfx": "stamp_slam", "gain": 0.75, "pan": 0.0, "pitch": 0.95, "reverb": "room"}
    ]
  }
}
</studio-meta>*/

// v4.0 Director's Cut Showcase: 1-Line Auto Lip-Sync VO + Verlet Physics Scarf/Tail + RigidBody Bounce + Weather Time-of-Day
const sc = studio3D.createScene({ mode: "toon", lightingPreset: "warm_room", shadows: true, fov: 44 });
sc.post.preset("toon_clean");

// Dynamic Time-of-Day transition in Scene 3 (Afternoon -> Golden Hour) + Sunbeams
const hour = t < 10 ? 14.5 : rm.interpolate(t, [10, 15], [15.0, 17.8]);
sc.weather.setTimeOfDay(hour);
sc.weather.enable(t < 10 ? "sunbeams" : "fireflies", { intensity: 0.85, t });

// 3D Smart Prop: Room Stage with Window God-Rays & Desk + Animated 3D Book
sc.kit.addRoomStage({ width: 7.8, height: 4.8, depth: 6.4, wallColor: "#EBE2CC", floorTex: "woodPlank", windowGodRays: true, desk: true, seed: 401 });
sc.kit.addAnimatedBook({
  pos: [0, 0.98, -1.65],
  scale: 0.92,
  openProgress: clampNum(t / 1.8, 0.15, 1),
  flipProgress: (t * 0.45) % 1,
  title: "DIRECTOR'S CUT v4.0"
});

// Audio-Reactive VO & BGM Envelopes
const vo = audio.react.vo(frame);
const bgm = audio.react.bgm(frame);
const wind = Number(P.windPower || 1.15);

// Chibi Human Host with 1-Line Auto Lip-Sync + Volume-Preserving Squash-Stretch on Beat
const host = sc.actor.addChibiHuman({
  pos: [-0.95, 0, 0.15],
  scale: 1.08,
  mood: t < 5 ? "excited" : (t < 10 ? "happy" : "smug"),
  autoLipSync: true,
  outfitColor: "#2563EB",
  headYaw: Math.sin(t * 1.6) * 0.18,
  headPitch: vo.syllablePulse * 0.08,
  seed: 401,
  t,
  frame
});
host.enableAutoLipSync(true);
phys3D.squashStretch(host.root, bgm.beatIntensity * 0.10, "y");
sc.addBlobShadow(host.root, { radius: 0.82, opacity: 0.34 });

// Verlet Physics Chain: Flowing Scarf attached to Host's Neck reacting to inertia & wind
const scarfAnchor = [-0.95 + Math.sin(t * 2.2) * 0.08, 1.15, 0.22];
const scarfChain = phys3D.createChain({
  id: "host_scarf",
  anchor: scarfAnchor,
  segments: 6,
  segmentLength: 0.15,
  gravity: [0, -6.5, 0],
  windForce: [wind * 1.4 + Math.sin(t * 3.1) * 0.6, 0.2, 0.35],
  damping: 0.94,
  frame,
  fps,
  seed: 401
});
const scarfColor = String(P.scarfColor || "#EF4444");
scarfChain.points.forEach((pt, idx) => {
  if (idx === 0) return;
  sc.addSphere(pt, 0.085 - idx * 0.007, { material: "clay", color: scarfColor });
});

// Expressive Calico Cat Co-Host with Auto Lip-Sync & Jelly Bounce
const cat = sc.actor.addCat({
  pos: [0.95, 0, 0.25],
  scale: 1.02,
  fur: "calico",
  mood: t < 5 ? "happy" : (t < 10 ? "shocked" : "excited"),
  autoLipSync: true,
  headYaw: -0.22 + Math.cos(t * 1.8) * 0.12,
  seed: 401,
  t,
  frame
});
phys3D.squashStretch(cat.root, Math.sin(t * 4.5) * 0.06 + bgm.beatIntensity * 0.08, "y");
sc.addBlobShadow(cat.root, { radius: 0.82, opacity: 0.34 });

// Deterministic 3D Rigid-Body World: Bouncing Golden Orbs & Cubes in Scene 2+
if (t >= 4.5) {
  const rbWorld = phys3D.world({
    id: "studio_orbs",
    frame: Math.max(0, frame - Math.round(4.5 * fps)),
    fps,
    seed: 401,
    floorY: 0.18,
    restitution: 0.74,
    friction: 0.88,
    bodies: [
      { id: "o1", pos: [-0.3, 2.8, 0.7], vel: [0.35, 0, -0.15], radius: 0.18, mass: 1 },
      { id: "o2", pos: [0.25, 3.3, 0.6], vel: [-0.28, 0, 0.18], radius: 0.18, mass: 1 },
      { id: "o3", pos: [0.0, 3.8, 0.8], vel: [0.12, 0, -0.22], radius: 0.20, mass: 1.2 }
    ]
  });
  rbWorld.bodies.forEach((b, i) => {
    sc.addSphere(b.pos, b.radius, { material: i === 2 ? "gold" : "clay", color: i === 2 ? "#F59E0B" : "#38BDF8" });
  });
}

sc.enableSceneOutlines({ pxWidth: 2.2, color: "#141820" });

// Story Camera Sequence + 3D Bokeh Rack Focus + Beat Pump
sc.cam3D.sequence([
  { from: 0, to: 5, preset: "wide", target: [0, 0.9, 0], distance: 5.2, azimuth: 0.18, elevation: 0.18 },
  { from: 5, to: 10, preset: "medium", target: host.root, distance: 3.6, azimuth: -0.22, elevation: 0.15, blend: 0.45 },
  { from: 10, to: 15, preset: "closeup", target: cat.root, distance: 3.1, azimuth: 0.24, elevation: 0.14, blend: 0.45 }
], t);
sc.cam3D.setFocus(t < 10 ? host.root : cat.root, 0.18);
sc.cam3D.beatPump(0.32);

// LAYER 1 & 2: Render 3D World
sc.renderTo(ctx);

// LAYER 3: Pure 2D Comic HUD (Never blurred by 3D DoF or altered by 3D lighting)
const hostPt = sc.projectToScreen(host.anchors.headTop);
const catPt = sc.projectToScreen(cat.anchors.headTop);

ui.comic.drawBadgeHeader(ctx, "DIRECTOR'S CUT v4.0 • AUTO LIP-SYNC & PHYSICS", {
  progress: clampNum(t / 0.45, 0, 1),
  accent: "#F59E0B",
  tag: true
});

if (t < 5 && hostPt.visible) {
  ui.comic.drawNameTag(ctx, hostPt.x, H * 0.68, String(P.hostName || "Alya") + " & " + String(P.catName || "Mochi"), {
    subtitle: "Auto Lip-Sync VO + Verlet Scarf",
    accent: "#38BDF8",
    progress: clampNum((t - 0.3) / 0.35, 0, 1)
  });
} else if (t >= 5 && t < 10 && hostPt.visible) {
  ui.comic.drawSpeechBubble(ctx, hostPt.x, hostPt.y - 36 * S, "Syal Verlet & bola 3D memantul 100% deterministik!", {
    progress: clampNum((t - 5.1) / 0.35, 0, 1)
  });
} else if (t >= 10 && catPt.visible) {
  ui.comic.drawFloatingAlert(ctx, catPt.x, catPt.y, "heart", {
    progress: clampNum((t - 10.1) / 0.35, 0, 1),
    radius: 36 * S,
    t
  });
  ui.comic.drawStamp(ctx, "100% OFFLINE v4.0", {
    y: H * 0.26,
    progress: clampNum((t - 12.6) / 0.30, 0, 1),
    color: "#E11D48"
  });
}

// Live VO Waveform HUD at bottom
const waveBars = [];
for (let i = -8; i <= 8; i++) {
  waveBars.push(audio.react.vo(Math.max(0, frame + i * 2)).rms);
}
rm.drawWaveform(ctx, frame, waveBars, { y: H * 0.93, dark: true, color: "#38BDF8" });

// LAYER 4: Toon Stroke Captions
ui.captions(ctx, [
  { start: 0.15, end: 4.90, text: "Mulut karakter 3D kini otomatis lip-sync mengikuti suara Voiceover!" },
  { start: 5.05, end: 9.90, text: "Syal Verlet & bola gravitasi bereaksi nyata saat scrubbing timeline!" },
  { start: 10.05, end: 14.85, text: "Director's Cut v4.0: 260+ Spatial SFX & Procedural BGM 100% Offline!" }
], t, { preset: "toon_stroke_yellow", size: 44 * S });
"""

    const val V40_BEAT_SYNC_LIQUID_GLASS_DEVICE_3D = """/*<studio-meta>
{
  "schemaVersion": 40,
  "title": "v4.0 Beat-Sync Liquid Glass & 3D Device Showcase",
  "defaultDurationSeconds": 12,
  "seed": 402,
  "colorGrade": "apple_clean",
  "props": [
    {"key":"productName","label":"Nama Produk","type":"text","default":"STUDIO OS v4.0"},
    {"key":"tagline","label":"Tagline","type":"text","default":"Beat-Sync 3D Mockup • Chart 3D • Liquid Glass"},
    {"key":"accent","label":"Warna Aksen","type":"color","default":"#38BDF8"}
  ],
  "scenes": [
    {"id":"s1","label":"1. 3D Phone Reveal","start":0,"end":4},
    {"id":"s2","label":"2. 3D Bar Chart & Laptop","start":4,"end":8},
    {"id":"s3","label":"3. Beat-Sync Glass Finale","start":8,"end":12}
  ],
  "audio": {
    "ambience": "apple_keynote_minimal",
    "ambienceVolume": 0.16,
    "bgmPreset": "upbeat_explainer_marimba",
    "bgmVolume": 0.28,
    "cues": [
      {"t": 0.15, "sfx": "glass_slide", "gain": 0.65, "pan": -0.3, "pitch": 1.0, "reverb": "hall"},
      {"t": 2.10, "sfx": "apple_pay_chime", "gain": 0.65, "pan": 0.2, "pitch": 1.0, "reverb": "hall"},
      {"t": 4.05, "sfx": "whip_pan", "gain": 0.65, "pan": 0.35, "pitch": 1.05, "reverb": "none"},
      {"t": 5.60, "sfx": "notification_harmony", "gain": 0.62, "pan": -0.2, "pitch": 1.0, "reverb": "hall"},
      {"t": 8.05, "sfx": "sub_drop", "gain": 0.72, "pan": 0.0, "pitch": 1.0, "reverb": "hall"},
      {"t": 10.20, "sfx": "crystal_bloom", "gain": 0.68, "pan": 0.0, "pitch": 1.05, "reverb": "hall"}
    ]
  }
}
</studio-meta>*/

const accent = String(P.accent || "#38BDF8");
const pad = Math.min(W, H) * 0.065;
const innerW = W - pad * 2;
const bgm = audio.react.bgm(frame);
const beatPulse = rm.beatSpring(frame, { intensity: 0.26 });

const sc = studio3D.createScene({ mode: "pbr", lightingPreset: "apple_keynote", shadows: true, fov: 42 });

// Sleek Dark Studio Stage
sc.addCylinder([0, -0.25, 0], 5.6, 5.8, 0.32, { material: "marble", color: "#1E293B" });

// 3D Smart Prop 1: Smartphone Mockup with Dynamic Canvas Screen + Beat-Sync Float
const phone = sc.kit.addDeviceMockup("phone", {
  pos: [-1.25, 1.35 + Math.sin(t * 2.4) * 0.10, 0.35],
  rot: [-0.08, 0.32 + Math.sin(t * 1.1) * 0.14, 0.03],
  scale: 1.08 + beatPulse * 0.06,
  title: String(P.productName || "STUDIO OS v4.0"),
  subtitle: "60 FPS Offline Render",
  accentColor: accent,
  bodyColor: "#0F172A"
});

// 3D Smart Prop 2: Laptop Mockup
const laptop = sc.kit.addDeviceMockup("laptop", {
  pos: [1.35, 0.35, -0.35],
  rot: [0, -0.36 + Math.cos(t * 0.9) * 0.10, 0],
  scale: 1.02,
  title: "4-TRACK MINI-NLE",
  subtitle: "269 SFX • Auto-Ducking",
  accentColor: "#22C55E",
  bodyColor: "#1E293B"
});

// 3D Smart Prop 3: Animated 3D Bar Chart growing with spring physics
sc.kit.addChart3D("bar", [48, 72, 91, 100], rm.interpolate(p, [0.15, 0.65], [0.05, 1.0]), {
  pos: [0.1, 0.0, 1.25],
  width: 2.8,
  height: 1.65,
  labels: ["v1.1", "v2.1", "v3.1", "v4.0"],
  colors: ["#64748B", "#38BDF8", "#818CF8", "#22C55E"]
});

sc.weather.enable("fireflies", { intensity: 0.7, t });

// Camera Orbit + Rack Focus + Automatic BGM Beat Pump
sc.cam3D.orbit(p, [0, 1.25, 0], [8.8, 7.6], [3.1, 2.7], -0.42, 0.48, { shake: 0.02 });
sc.cam3D.setFocus(t < 5 ? phone.root : laptop.root, 0.14);
sc.cam3D.beatPump(0.45);

// LAYER 1 & 2: 3D Render + Apple Clean Grade
sc.renderTo(ctx);
fx.grade(ctx, "apple_clean", { intensity: 0.55 });

// LAYER 3: Refractive WebGL2 Liquid Glass HUD synchronized with BGM Beat
const cardH = 148 * S;
const cardY = H * 0.74;
fx.glass.refract(ctx, pad, cardY, innerW, cardH, 32 * S, {
  ior: 1.48 + bgm.bass * 0.08,
  chroma: 0.015,
  blur: 1.0,
  rimGlow: 0.92,
  tint: "rgba(15, 23, 42, 0.34)",
  sweep: (p * 1.8) % 1
});

ui.drawPill(ctx, pad, H * 0.07, "BEAT-SYNC 3D SMART PROPS • BPM REACTIVE", accent, "#08101D", Math.round(21 * S));

rm.drawKineticText(ctx, String(P.productName || "STUDIO OS v4.0"), pad + 28 * S, cardY + 26 * S, {
  maxWidth: innerW - 56 * S,
  fontSize: (46 + beatPulse * 14) * S,
  mode: "word_stagger",
  progress: rm.interpolate(p, [0.02, 0.30], [0, 1]),
  color: "#F8FAFC",
  accentColor: accent
});

ctx.fillStyle = "#BAE6FD";
ctx.font = "600 " + Math.round(23 * S) + "px 'JetBrains Mono', monospace";
ctx.fillText(String(P.tagline || "Beat-Sync 3D Mockup • Chart 3D • Liquid Glass"), pad + 28 * S, cardY + 108 * S, innerW - 56 * S);

// LAYER 4: Captions
ui.captions(ctx, [
  { start: 0.15, end: 3.90, text: "Mockup 3D Phone & Laptop dirender langsung dengan layar kanvas hidup!" },
  { start: 4.05, end: 7.90, text: "Grafik 3D tumbuh presisi sementara kamera memompa sinkron ketukan musik!" },
  { start: 8.05, end: 11.85, text: "Refraksi Liquid Glass & Rack Focus Bokeh 100% deterministik di HP!" }
], t, { preset: "toon_stroke", size: 42 * S });
"""

    const val V40_BOTANICAL_CUTAWAY_ASMR_FOLEY_3D = """/*<studio-meta>
{
  "schemaVersion": 40,
  "title": "v4.0 Botanical Cutaway & ASMR Foley",
  "defaultDurationSeconds": 12,
  "seed": 403,
  "colorGrade": "botanical_rich",
  "props": [
    {"key":"plantTitle","label":"Judul Tanaman","type":"text","default":"ANATOMI AKAR & NUTRISI 3D"},
    {"key":"leafColor","label":"Warna Daun Monstera","type":"color","default":"#247345"},
    {"key":"windForce","label":"Angin Verlet","type":"range","min":0.3,"max":2.5,"step":0.1,"default":1.25}
  ],
  "scenes": [
    {"id":"s1","label":"1. Soil Cutaway & Roots","start":0,"end":4},
    {"id":"s2","label":"2. Water Flow & Sprout","start":4,"end":8},
    {"id":"s3","label":"3. Golden Canopy & Rain","start":8,"end":12}
  ],
  "audio": {
    "ambience": "lofi_garden",
    "ambienceVolume": 0.20,
    "bgmPreset": "lofi_warm_piano",
    "bgmVolume": 0.24,
    "cues": [
      {"t": 0.20, "sfx": "soil_pour", "gain": 0.65, "pan": -0.25, "pitch": 1.0, "reverb": "room"},
      {"t": 2.10, "sfx": "root_grow_creak", "gain": 0.62, "pan": 0.15, "pitch": 0.95, "reverb": "room"},
      {"t": 4.10, "sfx": "watering_can_shower", "gain": 0.66, "pan": -0.2, "pitch": 1.0, "reverb": "room"},
      {"t": 6.20, "sfx": "pruning_snip", "gain": 0.68, "pan": 0.35, "pitch": 1.05, "reverb": "none"},
      {"t": 8.15, "sfx": "mist_spray", "gain": 0.64, "pan": -0.3, "pitch": 1.0, "reverb": "room"},
      {"t": 10.10, "sfx": "dew_drop_plink", "gain": 0.68, "pan": 0.2, "pitch": 1.1, "reverb": "hall"}
    ]
  }
}
</studio-meta>*/

const leafCol = String(P.leafColor || "#247345");
const wind = Number(P.windForce || 1.25);
const pad = Math.min(W, H) * 0.065;
const innerW = W - pad * 2;

const sc = studio3D.createScene({ mode: "pbr", lightingPreset: "studio_soft", shadows: true, fov: 44 });

// Dynamic Weather & Time-of-Day: Morning Dawn -> Noon Sunbeams -> Gentle Botanical Mist/Leaves
sc.weather.setTimeOfDay(rm.interpolate(p, [0, 0.5, 1], [7.2, 11.5, 16.5]));
sc.weather.enable(t < 8 ? "sunbeams" : "falling_leaves", { intensity: 0.9, t });

// 3D Smart Prop: Multi-Layer Soil Cross-Section with Animated Roots & Water Percolation
const waterFlow = rm.interpolate(p, [0.15, 0.85], [0.05, 1.0]);
sc.kit.addSoilCrossSection({
  pos: [0, -0.55, 0],
  width: 4.8,
  height: 2.3,
  depth: 3.0,
  roots: 8,
  waterFlowProgress: waterFlow
});

// Hero Fenestrated Monstera growing out of the top humus layer
const growthProg = rm.interpolate(p, [0.05, 0.72], [0.25, 1.0]);
sc.addPlant3D({
  pos: [0, 0.60, 0],
  scale: 1.42,
  pot: false,
  leaves: 9,
  stemHeight: 2.0,
  leafColor: leafCol,
  wind: wind,
  growth: growthProg,
  seed: 403
});

// Verlet Chain Hanging Vine / Aerial Root swaying in wind
const vineChain = phys3D.createChain({
  id: "aerial_vine",
  anchor: [0.85, 1.75, 0.45],
  segments: 7,
  segmentLength: 0.18,
  gravity: [0, -5.8, 0],
  windForce: [wind * 1.1 + Math.sin(t * 2.5) * 0.5, 0, 0.25],
  frame,
  fps,
  seed: 403
});
vineChain.points.forEach((pt, idx) => {
  sc.addSphere(pt, 0.065 - idx * 0.005, { material: "moss", color: "#4ADE80" });
});

sc.cam3D.splineDolly(p, [
  [-4.2, 1.6, 6.8],
  [0.0, 1.3, 6.0],
  [3.8, 2.2, 6.6]
], [0, 0.85, 0], { shake: 0.015 });
sc.cam3D.setFocus([0, 0.9, 0], 0.14);

// LAYER 1 & 2: Render 3D World + Subtle Botanical Rich Grade
sc.renderTo(ctx);
fx.grade(ctx, "botanical_rich", { intensity: 0.50 });

// LAYER 3: High-Contrast Isolated 2D Botanical HUD
ui.comic.drawBadgeHeader(ctx, String(P.plantTitle || "ANATOMI AKAR & NUTRISI 3D"), {
  progress: clampNum(t / 0.45, 0, 1),
  accent: "#4ADE80",
  tag: true
});

ui.comic.drawDocumentCard(ctx, "LAPISAN TANAH & ASMR FOLEY v4.0", [
  "1. Humus Organik: Menyerap semprotan embun & tetesan air (" + Math.round(waterFlow * 100) + "%).",
  "2. Subsoil Lempung: Jaringan akar tumbuh menembus mineral.",
  "3. Batuan Dasar: Drainase alami + Verlet Aerial Root."
], {
  y: H * 0.64,
  highlightIndex: t < 4 ? 0 : (t < 8 ? 1 : 2),
  progress: clampNum((t - 0.4) / 0.4, 0, 1)
});

// LAYER 4: Captions
ui.captions(ctx, [
  { start: 0.15, end: 3.90, text: "Penampang tanah 3D memperlihatkan akar menembus 3 lapisan bumi!" },
  { start: 4.05, end: 7.90, text: "Air mengalir turun memberi nutrisi saat Monstera tumbuh mekar!" },
  { start: 8.05, end: 11.85, text: "Lengkap dengan ASMR Foley gunting ranting, semprotan kabut & Lofi Piano!" }
], t, { preset: "toon_stroke", size: 42 * S });
"""

    val ALL: List<Pair<String, String>> = listOf(
        "★ v4.0 Director's Cut: Lip-Sync & Physics Toon 3D" to V40_DIRECTORS_CUT_LIPSYNC_PHYSICS_3D,
        "★ v4.0 Beat-Sync Liquid Glass & 3D Device Showcase" to V40_BEAT_SYNC_LIQUID_GLASS_DEVICE_3D,
        "★ v4.0 Botanical Cutaway & ASMR Foley" to V40_BOTANICAL_CUTAWAY_ASMR_FOLEY_3D,
        "Toon 3D Story Showcase (v3.1)" to TOON_3D_STORY_SHOWCASE,
        "Remotion Kinetic Motion Graphics (v3.0)" to REMOTION_KINETIC_MGA,
        "3D Pixar/Diorama PBR + Volumetric (v3.0)" to PIXAR_DIORAMA_PBR_3D,
        "Botanical/Nature 3D Story (v3.1)" to BOTANICAL_NATURE_3D,
        "Liquid Glass & Color Grading (v3.0)" to LIQUID_GLASS_COLOR_GRADE,
        "Long-Form 90s Multi-Scene Explainer (v3.0)" to LONG_FORM_90S_EXPLAINER
    )

    val DEV_TEMPLATES: List<Pair<String, String>> = listOf(
        "v3.1 API Smoke Test (Dev)" to V31_API_SMOKE_TEST
    )
}

