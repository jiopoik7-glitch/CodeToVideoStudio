package app.codetovideo.studio.core

/**
 * CodeToVideoStudio v11.5.0 — Five Verified Executable Golden Masterpiece Templates
 * Synchronized with SKILL.md and runtime-api-contract.json (contractVersion=11.5.0, schemaVersion=115).
 */
object StudioTemplatesV115 {

    val GOLDEN_01_EDITORIAL_SWISS_KINETIC: String = """
/*<studio-meta>
{
  "schemaVersion": 115,
  "title": "Golden 1 — Editorial Swiss Kinetic Typography",
  "defaultDurationSeconds": 8,
  "seed": 11501,
  "colorGrade": "none",
  "props": {
    "eyebrow": "EDITION NO. 11.5 · ZURICH ARCHIVE",
    "headline": "FORM FOLLOWS DETERMINISTIC RHYTHM",
    "accentColor": "#D95D39"
  },
  "audio": {
    "bgmPreset": "editorial_minimal_pad",
    "bgmVolume": 0.24,
    "cues": [
      { "at": 0.15, "sfx": "paper_flip", "gain": 0.65 },
      { "at": 3.5, "sfx": "haptic_tick", "gain": 0.58 }
    ]
  }
}
</studio-meta>*/
const grid = layout.createGrid(W, H, { columns: 6, rows: 12 });
const accent = props.accentColor || "#D95D39";
const energy = audio.react.energy(frame);
const beat = audio.react.beatPump(frame);

const bg = ctx.createLinearGradient(0, 0, W, H);
bg.addColorStop(0, "#F4EFE6");
bg.addColorStop(1, "#E5DDD0");
ctx.fillStyle = bg;
ctx.fillRect(0, 0, W, H);

layout.drawBlueprintGuides(ctx, grid, {
  color: "rgba(28, 26, 23, 0.10)",
  accentColor: "rgba(217, 93, 57, 0.30)",
  showColumns: true,
  showGolden: true,
  showCropMarks: true
});

const heroCell = grid.cell(0, 2, 6, 4);
const rulePath = [
  [grid.safeZone.left, heroCell.y - 16 * S],
  [grid.safeZone.right, heroCell.y - 16 * S],
  [grid.safeZone.right, heroCell.y + 42 * S]
];
vec2d.drawTrimPath(ctx, rulePath, 0, ease.outExpo(clamp(t / 1.4, 0, 1)), {
  color: accent,
  lineWidth: 3 * S,
  headDot: true
});

const inkArc = [];
for (let i = 0; i <= 24; i++) {
  const u = i / 24;
  inkArc.push([
    lerp(grid.safeZone.left, grid.safeZone.right, u),
    grid.golden.yMajor + Math.sin(u * Math.PI * 2 + p * 2.2) * (36 + beat * 18) * S
  ]);
}
vec2d.drawOrganicInkStroke(ctx, inkArc, {
  color: "#1B1917",
  width: 6 * S,
  progress: clamp(t / 2.2, 0.08, 1),
  seed: 11501
});

ktype.renderBlock(ctx, {
  text: String(props.headline || "FORM FOLLOWS DETERMINISTIC RHYTHM"),
  eyebrow: String(props.eyebrow || "EDITION NO. 11.5 · ZURICH ARCHIVE"),
  mode: "word",
  x: grid.safeZone.left,
  y: heroCell.y + 24 * S,
  maxWidth: grid.safeZone.width,
  fontSize: 64 * S,
  fontFamily: "editorial",
  color: "#171513",
  accentColor: accent,
  accentWords: ["DETERMINISTIC", "RHYTHM"],
  opticalKerning: true,
  clipReveal: true,
  t,
  startTime: 0.15,
  enterDuration: 0.65,
  stagger: 0.09,
  audioSync: { source: "bgm", mode: "energy", intensity: 0.18 + energy * 0.1 }
});

layout.drawSpecimenCaption(ctx, grid, {
  plateId: "SWISS ARCHIVE · SHEET 01",
  title: "Kinetic Grid Study",
  latin: "Optical Kerning & Arc-Length Vector Trim",
  meta: "FRAME " + String(frame).padStart(3, "0") + " · 100% OFFLINE",
  position: "bottom-left",
  color: "#F5F0E6",
  accentColor: accent,
  backdropColor: "rgba(23, 21, 19, 0.86)"
});
""".trimIndent()

    val GOLDEN_02_GOLDEN_HOUR_MEADOW: String = """
/*<studio-meta>
{
  "schemaVersion": 115,
  "title": "Golden 2 — Golden-Hour Meadow Auteur 3D",
  "defaultDurationSeconds": 10,
  "seed": 11502,
  "colorGrade": "none",
  "props": {
    "headline": "GOLDEN-HOUR MEADOW",
    "subtitle": "Sculpted Wood Mannequin · Grounded Foliage · Checkpointed Ribbon"
  },
  "audio": {
    "bgmPreset": "cinematic_emotional_strings",
    "bgmVolume": 0.28,
    "cues": [
      { "at": 0.25, "sfx": "air_whoosh", "gain": 0.55 }
    ]
  }
}
</studio-meta>*/
ctx.fillStyle = "#2A3648";
ctx.fillRect(0, 0, W, H);

const sc = studio3D.createScene({
  width: W,
  height: H,
  mode: "pbr",
  sky: false,
  fov: 40
});

const atmo = sc.light.createAtmosphereRig("golden_hour_meadow", {
  lightShafts: true
});

const ground = sc.ground.createHeightfield({
  width: 24,
  depth: 24,
  amplitude: 1.15,
  frequency: 0.14,
  flatCenterRadius: 1.4,
  seed: 11502,
  color: "#556B3E"
});

const mannequin = sc.rig.createSculptedMannequin({
  height: 1.72,
  materialPreset: "warm_wood",
  seed: 11502
});
const charX = Math.sin(p * Math.PI * 0.5) * 0.45;
const charZ = 0;
sc.ground.snapObject(mannequin.root, ground, charX, charZ);
mannequin.applyBreathing(t, 1.0);
mannequin.setGaze([Math.sin(t * 0.6) * 2.5, 1.55, 3.2], 0.85);
mannequin.lockFootToGround("left", ground, frame);
mannequin.lockFootToGround("right", ground, frame);
mannequin.updateContactShadow(sc.ground.heightAt(ground, charX, charZ), 0);

const fabricMat = sc.mat.createProceduralPBR("fabric", { color: "#EADBC8", seed: 11502 });
const skirt = sc.mesh.createDrapedSkirt({
  waistRadius: 0.16,
  hemRadius: 0.48,
  height: 0.68,
  pleatCount: 12,
  pleatDepth: 0.045,
  material: fabricMat,
  seed: 11502
});
skirt.position.set(0, -0.02, 0);
mannequin.joints.pelvis.add(skirt);

const ribbon = sc.cloth.createDeterministicRibbon(
  (tSec) => [charX + 0.18, sc.ground.heightAt(ground, charX, charZ) + 1.38 + Math.sin(tSec * 1.4) * 0.03, charZ - 0.04],
  { segments: 12, length: 1.25, width: 0.14, windStrength: 2.2, color: "#D46B48", surface: ground, seed: 11502 }
);
ribbon.updateMesh(t);

const grass = sc.foliage.createGroundedMeadow(ground, {
  kind: "grass",
  count: 260,
  width: 14,
  depth: 14,
  footZones: [{ x: charX, z: charZ, radius: 0.65 }],
  seed: 11502
});
grass.updateWind(t, { strength: 0.28, speed: 1.7 });

const flowers = sc.foliage.createGroundedMeadow(ground, {
  kind: "flowers",
  count: 70,
  width: 12,
  depth: 12,
  color: "#F2C45A",
  footZones: [{ x: charX, z: charZ, radius: 0.85 }],
  seed: 11509
});
flowers.updateWind(t, { strength: 0.22, speed: 1.5 });

const track = sc.cam.createSplineTrack({
  mode: "tracking",
  positions: [
    [-2.6, 1.35, 4.4],
    [-0.4, 1.55, 3.6],
    [2.2, 1.65, 3.9]
  ],
  targets: [
    [charX, 1.05, charZ],
    [charX, 1.18, charZ],
    [charX, 1.12, charZ]
  ],
  fovStart: 42,
  fovEnd: 36,
  durationFrames: totalFrames,
  seed: 11502
});
sc.cam.applySpline(sc.camera, track, frame, { fps, surface: ground, minHeight: 0.65 });

sc.post.configure({
  toneMapping: "aces",
  exposure: 1.06,
  dither: true,
  bloom: { enabled: true, threshold: 0.86, strength: 0.30, radius: 1.0 }
});

sc.renderTo(ctx);

skirt.userData.dispose();
ribbon.dispose();
flowers.dispose();
grass.dispose();
mannequin.dispose();
ground.dispose();
atmo.dispose();
sc.dispose();

sc.hud.title(ctx, String(props.headline || "GOLDEN-HOUR MEADOW"), {
  anchor: "top-center",
  legibility: "shadow"
});
sc.hud.subtitle(ctx, String(props.subtitle || "Sculpted Wood Mannequin · Grounded Foliage"), {
  anchor: "bottom-center",
  legibility: "scrim"
});
""".trimIndent()

    val GOLDEN_03_CHIAROSCURO_STAIRS: String = """
/*<studio-meta>
{
  "schemaVersion": 115,
  "title": "Golden 3 — Chiaroscuro Architectural Stairs",
  "defaultDurationSeconds": 9,
  "seed": 11503,
  "style": "chiaroscuro_noir",
  "colorGrade": "none",
  "props": {
    "headline": "CHIAROSCURO ASCENT",
    "subtitle": "Piecewise Stair Grounding · Camera Riser Clearance · Light Shaft"
  },
  "audio": {
    "bgmPreset": "dark_suspense_pulse",
    "bgmVolume": 0.25,
    "cues": [
      { "at": 0.4, "sfx": "wood_tap", "gain": 0.62 },
      { "at": 2.4, "sfx": "cinema_boom", "gain": 0.7 }
    ]
  }
}
</studio-meta>*/
ctx.fillStyle = "#080A0F";
ctx.fillRect(0, 0, W, H);

const sc = studio3D.createScene({
  width: W,
  height: H,
  mode: "pbr",
  sky: false,
  fov: 38
});

const atmo = sc.light.createAtmosphereRig("chiaroscuro_stage", {
  lightShafts: true
});

const stoneMat = sc.mat.createProceduralPBR("rock", { color: "#8E8A82", seed: 11503 });
const stairs = sc.ground.createStairSurface({
  stepCount: 8,
  rise: 0.20,
  run: 0.38,
  width: 3.4,
  landingDepth: 1.8,
  topLandingDepth: 2.2,
  direction: "-z",
  material: stoneMat
});

const actor = sc.rig.createSculptedMannequin({
  height: 1.72,
  materialPreset: "matte_plaster",
  seed: 11503
});
const stepProgress = ease.inOutSine(p) * 5.2;
const actorZ = -stepProgress * stairs.run;
const actorY = sc.ground.heightAt(stairs, 0, actorZ);
actor.root.position.set(0, actorY, actorZ);
actor.root.rotation.y = Math.PI;
actor.applyBreathing(t, 0.9);
actor.setGaze([0.8, actorY + 1.8, actorZ - 2.0], 0.9);

const stride = Math.sin(p * Math.PI * 6);
actor.lockFootToGround("left", stairs, frame, { x: -0.14, z: actorZ + stride * 0.16, lift: Math.max(0, stride) * 0.08 });
actor.lockFootToGround("right", stairs, frame, { x: 0.14, z: actorZ - stride * 0.16, lift: Math.max(0, -stride) * 0.08 });
actor.updateContactShadow(actorY, 0);

const heroShaft = sc.fx.createLightShaft({
  color: "#FFE3B3",
  opacity: 0.24,
  length: 7.5,
  topRadius: 0.32,
  bottomRadius: 1.9,
  position: [1.4, actorY + 4.4, actorZ - 0.6],
  rotation: [0.12, 0, 0.26]
});

const camTrack = sc.cam.createSplineTrack({
  mode: "dolly",
  positions: [
    [1.8, 0.65, 2.2],
    [1.35, 1.35, 0.4],
    [-1.4, 2.35, -1.2]
  ],
  targets: [
    [0, actorY + 0.95, actorZ],
    [0, actorY + 1.15, actorZ],
    [0, actorY + 1.25, actorZ]
  ],
  fovStart: 40,
  fovEnd: 34,
  durationFrames: totalFrames,
  seed: 11503
});
sc.cam.applySpline(sc.camera, camTrack, frame, {
  fps,
  surface: stairs,
  minHeight: 0.72,
  footprintRadius: 0.42
});

sc.post.configure({
  toneMapping: "aces",
  exposure: 1.04,
  dither: true,
  bloom: { enabled: true, threshold: 0.85, strength: 0.34, radius: 1.0 }
});

sc.renderTo(ctx);

heroShaft.userData.dispose();
actor.dispose();
stairs.dispose();
atmo.dispose();
sc.dispose();

sc.hud.title(ctx, String(props.headline || "CHIAROSCURO ASCENT"), {
  anchor: "top-left",
  legibility: "shadow"
});
sc.hud.subtitle(ctx, String(props.subtitle || "Piecewise Stair Surface · Riser-Safe Camera"), {
  anchor: "bottom-left",
  legibility: "scrim"
});
""".trimIndent()

    val GOLDEN_04_BOTANICAL_SPECIMEN: String = """
/*<studio-meta>
{
  "schemaVersion": 115,
  "title": "Golden 4 — Botanical Specimen Showcase",
  "defaultDurationSeconds": 8,
  "seed": 11504,
  "colorGrade": "none",
  "props": {
    "specimen": "MONSTERA SPECIMEN IV",
    "catalog": "HERBARIUM PLATE 04 · v11.5"
  },
  "audio": {
    "bgmPreset": "lofi_warm_piano",
    "bgmVolume": 0.25,
    "cues": [
      { "at": 0.2, "sfx": "glass_clink", "gain": 0.62 }
    ]
  }
}
</studio-meta>*/
ctx.fillStyle = "#16241D";
ctx.fillRect(0, 0, W, H);

const sc = studio3D.createScene({
  width: W,
  height: H,
  mode: "pbr",
  sky: false,
  fov: 36
});

const atmo = sc.light.createAtmosphereRig("botanical_greenhouse", { lightShafts: true });
const leafMat = sc.mat.createProceduralPBR("botanical_leaf", {
  color: "#3F7D4A",
  accentColor: "#1F4829",
  seed: 11504
});
const brassMat = sc.mat.createProceduralPBR("brass", { seed: 11504 });

const plinthGeo = new THREE.CylinderGeometry(0.85, 0.98, 0.22, 32);
const plinth = new THREE.Mesh(plinthGeo, brassMat);
plinth.position.set(0, -0.11, 0);
sc.scene.add(plinth);

const specimenGroup = new THREE.Group();
const leafGeo = new THREE.SphereGeometry(0.52, 20, 14);
leafGeo.scale(0.82, 1.35, 0.14);
for (let i = 0; i < 5; i++) {
  const leaf = new THREE.Mesh(leafGeo, leafMat);
  const a = (i / 5) * Math.PI * 2;
  leaf.position.set(Math.cos(a) * 0.28, 0.72 + (i % 2) * 0.18, Math.sin(a) * 0.28);
  leaf.rotation.set(-0.28, a, 0.18 * Math.sin(t + i));
  specimenGroup.add(leaf);
}
specimenGroup.rotation.y = ease.inOutSine(p) * Math.PI * 1.4;
sc.scene.add(specimenGroup);

sc.cam.applyShot(sc.camera, {
  type: "orbit",
  startTime: 0,
  duration: duration || 8,
  radius: 3.4,
  height: 1.25,
  startAngle: -0.4,
  endAngle: 0.75,
  target: [0, 0.75, 0],
  fovStart: 38,
  fovEnd: 33
}, t);

sc.post.configure({
  toneMapping: "aces",
  exposure: 1.05,
  dither: true,
  bloom: { enabled: true, threshold: 0.88, strength: 0.26, radius: 0.9 }
});

sc.renderTo(ctx);

leafGeo.dispose();
plinthGeo.dispose();
atmo.dispose();
sc.dispose();

const grid = layout.createGrid(W, H, { columns: 6, rows: 12 });
layout.drawBlueprintGuides(ctx, grid, {
  color: "rgba(232, 240, 228, 0.14)",
  accentColor: "rgba(213, 168, 99, 0.34)",
  showGolden: true
});

const hex = Array.from({ length: 6 }, (_, i) => [
  grid.safeZone.right - 90 * S + Math.cos((i / 6) * Math.PI * 2) * 52 * S,
  grid.safeZone.top + 90 * S + Math.sin((i / 6) * Math.PI * 2) * 52 * S
]);
const diamond = [
  [grid.safeZone.right - 90 * S, grid.safeZone.top + 32 * S],
  [grid.safeZone.right - 36 * S, grid.safeZone.top + 90 * S],
  [grid.safeZone.right - 90 * S, grid.safeZone.top + 148 * S],
  [grid.safeZone.right - 144 * S, grid.safeZone.top + 90 * S]
];
fx.motionBlurPass(ctx, (subT) => {
  const morph = vec2d.morphPaths(hex, diamond, 0.5 + 0.5 * Math.sin(subT * 2.4), { closed: true, samples: 24 });
  vec2d.drawTrimPath(ctx, morph.points, 0, 1, { closed: true, color: "rgba(218, 182, 114, 0.85)", lineWidth: 2.2 * S });
}, { samples: 4, shutterAngle: 180 });

const cardX = grid.safeZone.left;
const cardY = grid.safeZone.top + 12 * S;
const cardW = grid.safeZone.width * 0.68;
const cardH = 148 * S;
fx.liquidGlassCard(ctx, cardX, cardY, cardW, cardH, {
  radius: 22 * S,
  specular: 0.34,
  borderColor: "rgba(235, 244, 232, 0.44)"
});

fx.prismEdge(ctx, (channelColor) => {
  ctx.font = "700 " + Math.round(34 * S) + "px \"Playfair Display\", serif";
  ctx.fillStyle = channelColor;
  ctx.textBaseline = "top";
  ctx.fillText(String(props.specimen || "MONSTERA SPECIMEN IV"), cardX + 24 * S, cardY + 34 * S);
}, { offset: 1.6 * S, coreColor: "#F5F2EA" });

layout.drawSpecimenCaption(ctx, grid, {
  plateId: String(props.catalog || "HERBARIUM PLATE 04 · v11.5"),
  title: "Botanical Greenhouse PBR",
  latin: "Procedural Veined Albedo · Roughness · Bump",
  meta: "512PX REFERENCE · 256PX FAST PLAYBACK",
  position: "bottom-left"
});
""".trimIndent()

    val GOLDEN_05_REMOTION_TSX_COMPOSITION: String = """
/*<studio-meta>
{
  "schemaVersion": 115,
  "title": "Golden 5 — Remotion TSX Editorial Poster",
  "defaultDurationSeconds": 8,
  "seed": 11505,
  "props": {
    "brand": "ATELIER V11.5",
    "headline": "OFFLINE REMOTION TSX",
    "accentColor": "#E0A458"
  },
  "sfxCues": [
    { "atSeconds": 0.15, "cue": "whoosh-cinematic", "intensity": 0.72 }
  ]
}
</studio-meta>*/
import React from 'react';
import { AbsoluteFill, useCurrentFrame, useVideoConfig, spring, interpolate } from 'remotion';
import { Circle } from '@remotion/shapes';
import { evolvePath } from '@remotion/paths';
import { noise2D } from '@remotion/noise';
import { loadFont as loadSyne } from '@remotion/google-fonts/Syne';
import { Sparkles } from 'lucide-react';

const { fontFamily: syneFont } = loadSyne();

export default function GoldenRemotionV115(inputProps: Record<string, string>) {
  const frame = useCurrentFrame();
  const { fps } = useVideoConfig();
  const enter = spring({ frame, fps, config: { damping: 16, stiffness: 120 } });
  const translateY = interpolate(enter, [0, 1], [40, 0]);
  const accent = inputProps?.accentColor || '#E0A458';
  const brand = inputProps?.brand || 'ATELIER V11.5';
  const headline = inputProps?.headline || 'OFFLINE REMOTION TSX';
  const drift = noise2D('editorial_orb', frame / 60, 0.35) * 18;
  const evolved = evolvePath(Math.min(1, frame / (fps * 1.4)), 'M 0 24 Q 240 0 480 24 T 900 24');

  return (
    <AbsoluteFill
      style={{
        background: 'linear-gradient(155deg, #090C12 0%, #141C2B 58%, #0D121D 100%)',
        padding: '210px 120px 320px 76px',
        justifyContent: 'center',
        fontFamily: syneFont,
        color: '#F6F3EC',
      }}
    >
      <div style={{ position: 'absolute', right: 86, top: 210 + drift, opacity: 0.28 }}>
        <Circle radius={120} fill={accent} />
      </div>
      <div
        style={{
          padding: 46,
          borderRadius: 28,
          background: 'rgba(255,255,255,0.07)',
          border: '1px solid rgba(255,255,255,0.22)',
          transform: `translateY(${'$'}{translateY}px)`,
          opacity: enter,
        }}
      >
        <div style={{ display: 'flex', alignItems: 'center', gap: 14, color: accent, fontSize: 26, fontWeight: 700 }}>
          <Sparkles size={28} color={accent} />
          <span>{brand}</span>
        </div>
        <div style={{ marginTop: 22, fontSize: 64, fontWeight: 800, lineHeight: 1.06 }}>
          {headline}
        </div>
        <svg width="860" height="48" viewBox="0 0 900 48" style={{ marginTop: 24 }}>
          <path
            d="M 0 24 Q 240 0 480 24 T 900 24"
            fill="none"
            stroke={accent}
            strokeWidth="3"
            strokeDasharray={evolved.strokeDasharray}
            strokeDashoffset={evolved.strokeDashoffset}
          />
        </svg>
      </div>
    </AbsoluteFill>
  );
}
""".trimIndent()
}
