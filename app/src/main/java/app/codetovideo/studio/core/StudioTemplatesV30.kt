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

fx.grade(ctx, "apple_clean");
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

const leafCol = String(P.leafColor || "#38A169");
const wind = Number(P.windStrength || 1.2);
const pad = Math.min(W, H) * 0.07;
const innerW = W - pad * 2;

const sc = studio3D.createScene({
  lightingPreset: "sunlit_botanical",
  shadows: true
});

// Moss & Soil Island Base + Reflective Water Pool
sc.addCylinder([0, -0.25, 0], 5.6, 5.2, 0.5, { material: "stone", color: "#475569" });
sc.addCylinder([0, 0.06, 0], 4.5, 4.7, 0.18, { material: "moss", color: "#2F6B26" });
sc.addPool({ pos: [0, 0.05, 2.2], width: 4.8, depth: 1.8, waterColor: "#38BDF8" });

// Hero Growing 3D Botanical Plant
const growthProg = rm.interpolate(p, [0.02, 0.65], [0.18, 1.0]);
sc.addPlant3D({
  pos: [0, 0.15, -0.2],
  scale: 1.55,
  leaves: 8,
  stemHeight: 2.1,
  leafColor: leafCol,
  potColor: "#C86D51",
  wind: wind,
  growth: growthProg
});

// Surrounding Saplings & Rocks
sc.addPlant3D({ pos: [-2.1, 0.15, -1.1], scale: 0.95, pot: false, leafColor: "#48BB78", wind: wind * 1.1, growth: rm.interpolate(p, [0.12, 0.75], [0.1, 1]) });
sc.addPlant3D({ pos: [2.2, 0.15, -0.9], scale: 1.05, pot: false, leafColor: "#2F855A", wind: wind * 0.9, growth: rm.interpolate(p, [0.18, 0.80], [0.1, 1]) });

// 3D Organic Root / Vine Tube growing around the base
const vinePts = [];
for (let i = 0; i <= 16; i++) {
  const u = i / 16;
  const ang = u * Math.PI * 2.2;
  const r = 1.4 + u * 1.2;
  vinePts.push([Math.cos(ang) * r, 0.22 + Math.sin(u * Math.PI * 3) * 0.18, Math.sin(ang) * r - 0.2]);
}
sc.addTubePath(vinePts, {
  radius: 0.08,
  material: "wood",
  color: "#6E4732",
  progress: rm.interpolate(p, [0.10, 0.80], [0.05, 1])
});

// Sunlight Volumetric Rays & Floating Pollen/Petals
sc.addVolumetricBeam({
  from: [5.5, 12.0, 2.5],
  to: [0, 0.5, 0],
  topRadius: 0.8,
  bottomRadius: 4.5,
  color: "#FFF3B0",
  opacity: 0.20
});
sc.addParticleField3D({
  type: "petals",
  count: 95,
  area: [10, 7, 10],
  center: [0, 3.0, 0],
  color: "#E6FCEB",
  speed: 0.28
});

sc.cam3D.splineDolly(p, [
  [-5.5, 3.8, 8.8],
  [0.0, 3.2, 7.6],
  [4.8, 4.1, 8.4]
], [0, 1.5, 0], { shake: 0.035 });

sc.renderTo(ctx);

// Editorial Kinetic Overlay inside Safe Zone
rm.drawKineticText(ctx, String(P.species || "MONSTERA VERDE 3D"), pad, H * 0.08, {
  maxWidth: innerW,
  fontSize: 56 * S,
  mode: "word_stagger",
  progress: rm.interpolate(p, [0.04, 0.30], [0, 1]),
  color: "#F0FDF4",
  accentColor: "#86EFAC",
  highlightWord: 1
});

fx.glass.pill(ctx, pad, H * 0.80, innerW, 88 * S, String(P.subtitle || "Pertumbuhan Organik & Simplex Wind Field"), {
  ior: 1.44,
  blur: 0.9,
  tint: "rgba(20, 83, 45, 0.24)"
});

fx.grade(ctx, "botanical_rich");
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

fx.grade(ctx, String(P.gradePreset || "cinema_teal_orange"));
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
      renderChapterBanner(c, 6, "SIAP MENUJU MASA DEPAN 2030", "Bab 6: Kesimpulan & Implementasi Penuh (01:15 - 01:30)", lp);
    }
  }
]);

fx.grade(ctx, "kodak_2383");
"""

    val ALL: List<Pair<String, String>> = listOf(
        "Remotion Kinetic Motion Graphics (v3.0)" to REMOTION_KINETIC_MGA,
        "3D Pixar/Diorama PBR + Volumetric (v3.0)" to PIXAR_DIORAMA_PBR_3D,
        "Botanical/Nature 3D Story (v3.0)" to BOTANICAL_NATURE_3D,
        "Liquid Glass & Color Grading (v3.0)" to LIQUID_GLASS_COLOR_GRADE,
        "Long-Form 90s Multi-Scene Explainer (v3.0)" to LONG_FORM_90S_EXPLAINER
    )
}
