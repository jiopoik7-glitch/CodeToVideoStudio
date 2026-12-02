package app.codetovideo.studio.core

/**
 * CodeToVideoStudio v9.0.0 — Hybrid Cloud-Asset Studio & Zero-Trust Security Fortress
 *
 * 3 Official Hybrid v9 Showcase Templates (`schemaVersion: 90`):
 * 1. [HYBRID_V9_01_PHOTOREAL_HDRI_3D_STUDIO]:
 *    - "Hybrid v9 — Photoreal HDRI 3D Studio"
 *    - Uses `studio3D.online.loadHDRI` (Poly Haven CC0 HDRI) + `studio3D.online.loadPBR` (Poly Haven CC0 PBR)
 *      + `sc.product.addPackaging` (3D luxury packaging) + `online.font` / `online.fontSpec` (Google Fonts)
 *      + `online.icon` (Iconify Vector) + 4-Act cinematic camera & controlled exposure.
 *    - Offline Fallback: Procedural studio lighting preset + procedural 3D PBR packaging + bundled StudioSerif/StudioSans.
 *
 * 2. [HYBRID_V9_02_EDITORIAL_STOCK_REMOTION_TSX]:
 *    - "Hybrid v9 — Editorial Stock & Kinetic Remotion TSX"
 *    - Single-file Remotion React/TSX using `online.photo` / `staticFile` + `online.font` / `@remotion/google-fonts/Syne`
 *      + `online.icon` + 5-Layer Visual Depth Stack + parallax & kinetic spring typography.
 *    - Offline Fallback: Deterministic SVG fallback card + procedural SVG vector icon + bundled font.
 *
 * 3. [HYBRID_V9_03_3D_GLB_SHOWCASE_SPEC_CALLOUT]:
 *    - "Hybrid v9 — 3D GLB Showcase & Spec Callout"
 *    - Uses `studio3D.online.loadModel` (Poly Haven CC0 3D GLB/GLTF) + `studio3D.online.loadHDRI`
 *      + DKV Golden Ratio grid + `ui.affiliate.drawSpecCallout` leader lines + `ui.affiliate.drawSafeCta`.
 *    - Offline Fallback: Procedural multi-mesh 3D sculpture on marble pedestal + DKV spec callouts.
 *
 * All 3 templates are 100% scrub-safe, comply with Invariants I1–I5, contain zero raw network calls,
 * and render 0 black frames in both `NetworkMode.OFFLINE` (default) and `NetworkMode.ONLINE`.
 */
object StudioTemplatesV90 {

    val HYBRID_V9_01_PHOTOREAL_HDRI_3D_STUDIO = """
/*<studio-meta>
{
  "schemaVersion": 90,
  "title": "Hybrid v9 — Photoreal HDRI 3D Studio",
  "defaultDurationSeconds": 15,
  "colorGrade": "none",
  "onlineAssets": {
    "hdri": "studio_small_09",
    "hdriResolution": "1k",
    "pbr": [
      { "id": "aerial_rocks_02", "resolution": "1k" }
    ],
    "fonts": [
      { "family": "Cinzel", "weights": [400, 700] },
      { "family": "Plus Jakarta Sans", "weights": [500, 700] }
    ],
    "icons": [
      "lucide:sparkles",
      "lucide:shield-check"
    ]
  },
  "props": [
    { "key": "brandName", "label": "Maison / Brand", "type": "text", "default": "ATELIER LUMIÈRE" },
    { "key": "productName", "label": "Nama Produk", "type": "text", "default": "ELIXIR N°09 HDRI" },
    { "key": "hookText", "label": "Hook Babak 1", "type": "text", "default": "Photoreal Cloud HDRI & PBR Alchemy" },
    { "key": "spec1", "label": "Spesifikasi 1", "type": "text", "default": "Poly Haven 1K HDRI Equirectangular" },
    { "key": "spec2", "label": "Spesifikasi 2", "type": "text", "default": "CC0 PBR Roughness & Normal Maps" },
    { "key": "ctaText", "label": "Teks CTA", "type": "text", "default": "EKSPLORASI STUDIO V9 — KLIK DI SINI" },
    { "key": "canvas60", "label": "60% Canvas", "type": "color", "default": "#0C0E14" },
    { "key": "surface30", "label": "30% Plinth", "type": "color", "default": "#181C26" },
    { "key": "accent10", "label": "10% Accent", "type": "color", "default": "#D4AF37" },
    { "key": "inkText", "label": "Ink Text", "type": "color", "default": "#F8FAFC" }
  ],
  "scenes": [
    { "label": "1. HDRI Rim Reveal", "start": 0.0, "end": 3.5 },
    { "label": "2. PBR Packaging Hero", "start": 3.5, "end": 8.0 },
    { "label": "3. Optical Proof", "start": 8.0, "end": 11.5 },
    { "label": "4. Safe-Zone Lockup", "start": 11.5, "end": 15.0 }
  ],
  "audio": {
    "bgmPreset": "editorial_minimal_pad",
    "ambience": "none",
    "cues": [
      { "time": 0.15, "id": "cinema_boom", "volume": 0.85 },
      { "time": 3.55, "id": "glass_clink", "volume": 0.82 },
      { "time": 8.05, "id": "sparkle_chime", "volume": 0.80 },
      { "time": 11.55, "id": "taptic_thock", "volume": 0.85 }
    ]
  }
}
</studio-meta>*/

const safe = ui.safeRect(W, H);
const grid = dkv.art.goldenGrid(W, H);

const brandName = String(P.brandName || "ATELIER LUMIÈRE");
const productName = String(P.productName || "ELIXIR N°09 HDRI");
const hookText = String(P.hookText || "Photoreal Cloud HDRI & PBR Alchemy");
const spec1 = String(P.spec1 || "Poly Haven 1K HDRI Equirectangular");
const spec2 = String(P.spec2 || "CC0 PBR Roughness & Normal Maps");
const ctaText = String(P.ctaText || "EKSPLORASI STUDIO V9 — KLIK DI SINI");

const colCanvas = String(P.canvas60 || "#0C0E14");
const colSurface = String(P.surface30 || "#181C26");
const colAccent = String(P.accent10 || "#D4AF37");
const colInk = String(P.inkText || "#F8FAFC");

// Layer 1: 60-30-10 Editorial Backdrop & Tactile Substrate
const bgGrad = ctx.createLinearGradient(0, 0, 0, H);
bgGrad.addColorStop(0, colCanvas);
bgGrad.addColorStop(0.55, colSurface);
bgGrad.addColorStop(1, "#07090E");
ctx.fillStyle = bgGrad;
ctx.fillRect(0, 0, W, H);

dkv.art.drawTactileSubstrate(ctx, W, H, {
  preset: "obsidian_matte",
  baseColor: colCanvas,
  grain: 0.035
});

// Subtle Golden Ratio Aura behind 3D stage
const aura = ctx.createRadialGradient(W * 0.5, grid.phiTopY + 120 * S, 20 * S, W * 0.5, grid.phiTopY + 120 * S, W * 0.56);
aura.addColorStop(0, "rgba(212, 175, 55, 0.24)");
aura.addColorStop(0.55, "rgba(212, 175, 55, 0.06)");
aura.addColorStop(1, "rgba(0, 0, 0, 0)");
ctx.fillStyle = aura;
ctx.fillRect(0, 0, W, H);

// Layer 2 & 3: Photoreal 3D HDRI + PBR Studio Stage (with automatic Offline Procedural Fallback)
const act1 = clamp(t / 3.5, 0, 1);
const act2 = clamp((t - 3.5) / 4.5, 0, 1);
const act3 = clamp((t - 8.0) / 3.5, 0, 1);
const act4 = clamp((t - 11.5) / 3.5, 0, 1);

const sc = studio3D.createScene({
  mode: "pbr",
  lightingPreset: "apple_keynote",
  shadows: true,
  contactShadow: true,
  bloom: 0.14
});

// Hybrid v9 HDRI Environment Map (Poly Haven CC0 in Online Mode; Procedural Studio Env in Offline Mode)
const hdriLoaded = studio3D.online.loadHDRI(sc, "studio_small_09", {
  exposure: 1.04,
  background: false,
  fallbackPreset: "apple_keynote"
});

// Hybrid v9 PBR Material for architectural plinth
const rockPbrMat = studio3D.online.loadPBR("aerial_rocks_02", {
  repeat: 2,
  roughness: 0.52,
  metalness: 0.12,
  fallbackPreset: "marble",
  color: "#E2E8F0"
});

sc.addStagePedestal({
  radius: 2.35,
  height: 0.34,
  y: -1.18,
  preset: "marble",
  color: "#1E2433",
  accentColor: colAccent
});

if (typeof THREE !== "undefined" && rockPbrMat) {
  const slabMesh = new THREE.Mesh(
    new THREE.CylinderGeometry(1.58, 1.66, 0.18, 48),
    rockPbrMat
  );
  slabMesh.position.set(0, -0.92, 0);
  slabMesh.receiveShadow = true;
  slabMesh.castShadow = true;
  sc.scene.add(slabMesh);
}

// 3D Product Packaging Hero (42%+ vertical focal dominance)
const turnAngle = t * 0.42 + ease("inOutCubic", act2) * 0.65;
sc.product.addPackaging("dropper_bottle", {
  pos: [0, -0.82, 0],
  rot: [0.04 * Math.sin(t * 1.1), turnAngle, 0.03 * Math.cos(t * 0.9)],
  scale: 1.48,
  glassColor: "#1E293B",
  liquidColor: colAccent,
  capColor: "#0F172A",
  accentColor: colAccent,
  labelTitle: brandName,
  labelSubtitle: productName
});

// 4-Act Controlled Camera Choreography
if (t < 3.5) {
  const k = ease("outCubic", act1);
  sc.setCamera(
    [lerp(2.8, 1.4, k), lerp(1.1, 0.45, k), lerp(4.8, 4.1, k)],
    [0, 0.25, 0],
    34
  );
} else if (t < 8.0) {
  sc.cameraRig.orbitHero({
    radius: 4.15,
    height: 0.38,
    speed: 0.28,
    target: [0, 0.22, 0],
    fov: 33
  });
} else if (t < 11.5) {
  const k = ease("inOutCubic", act3);
  sc.setCamera(
    [lerp(-1.2, 0.65, k), lerp(0.55, 0.48, k), lerp(3.55, 3.35, k)],
    [0, 0.36, 0],
    30
  );
} else {
  const k = ease("outCubic", act4);
  sc.setCamera(
    [0, lerp(0.45, 0.28, k), lerp(3.65, 4.25, k)],
    [0, 0.22, 0],
    34
  );
}

sc.renderTo(ctx);

// Layer 4: Editorial Typography (`online.font` / `online.fontSpec`) & Iconify Badges (`online.icon`)
const headerY = safe.y + 18 * S;
ui.glassCard(ctx, safe.x, headerY, safe.w, 84 * S, {
  radius: 20 * S,
  fill: "rgba(12, 14, 20, 0.68)",
  stroke: "rgba(212, 175, 55, 0.42)"
});

online.icon(ctx, "lucide:sparkles", safe.x + 22 * S, headerY + 22 * S, 40 * S, colAccent);

ctx.save();
ctx.fillStyle = colAccent;
ctx.font = online.fontSpec(19 * S, "Plus Jakarta Sans", 700);
ctx.fillText(brandName.toUpperCase(), safe.x + 76 * S, headerY + 34 * S);

ctx.fillStyle = colInk;
ctx.font = online.fontSpec(22 * S, "Cinzel", 700);
ctx.fillText(
  hdriLoaded ? "HYBRID CLOUD HDRI • ONLINE VAULT" : "HYBRID STUDIO • OFFLINE PROCEDURAL",
  safe.x + 76 * S,
  headerY + 64 * S
);
ctx.restore();

// Headline Block
const titleY = headerY + 114 * S;
ctx.save();
ctx.fillStyle = colInk;
ctx.font = online.fontSpec(54 * S, "Cinzel", 700);
ctx.fillText(productName, safe.x, titleY + 46 * S);

ctx.fillStyle = "rgba(248, 250, 252, 0.82)";
ctx.font = online.fontSpec(25 * S, "Plus Jakarta Sans", 500);
ctx.fillText(hookText, safe.x, titleY + 86 * S);
ctx.restore();

// Act 2 & 3: Leader-Line Spec Callouts & Optical Proof Card
if (t >= 2.2) {
  const c1Prog = clamp((t - 2.2) / 0.85, 0, 1);
  ui.affiliate.drawSpecCallout(ctx, {
    targetX: W * 0.52,
    targetY: H * 0.44,
    cardX: safe.x,
    cardY: H * 0.56,
    cardW: safe.w * 0.56,
    title: "POLY HAVEN CC0 HDRI",
    subtitle: spec1,
    accent: colAccent,
    progress: c1Prog
  });
}

if (t >= 5.2) {
  const c2Prog = clamp((t - 5.2) / 0.85, 0, 1);
  ui.affiliate.drawSpecCallout(ctx, {
    targetX: W * 0.48,
    targetY: H * 0.61,
    cardX: safe.x + safe.w * 0.38,
    cardY: H * 0.67,
    cardW: safe.w * 0.62,
    title: "PBR SURFACE ALCHEMY",
    subtitle: spec2,
    accent: "#38BDF8",
    progress: c2Prog
  });
}

// Layer 5: Safe-Zone Footer Badge & Commercial CTA Lockup
const cardY = safe.bottom - 208 * S;
ui.glassCard(ctx, safe.x, cardY, safe.w, 86 * S, {
  radius: 18 * S,
  fill: "rgba(15, 23, 42, 0.76)",
  stroke: "rgba(148, 163, 184, 0.30)"
});
online.icon(ctx, "lucide:shield-check", safe.x + 20 * S, cardY + 23 * S, 40 * S, "#22C55E");
ctx.save();
ctx.fillStyle = colInk;
ctx.font = online.fontSpec(22 * S, "Plus Jakarta Sans", 700);
ctx.fillText("ZERO-TRUST PRE-FLIGHT VERIFIED", safe.x + 74 * S, cardY + 38 * S);
ctx.fillStyle = "rgba(203, 213, 225, 0.85)";
ctx.font = online.fontSpec(18 * S, "Plus Jakarta Sans", 500);
ctx.fillText("SHA-256 AssetLock • Fail-Soft Procedural Ready", safe.x + 74 * S, cardY + 66 * S);
ctx.restore();

ui.affiliate.drawSafeCta(ctx, ctaText, {
  accent: colAccent,
  pulse: 0.5 + 0.5 * Math.sin(t * 4.0)
});
""".trimIndent()

    val HYBRID_V9_02_EDITORIAL_STOCK_REMOTION_TSX = """
/*<studio-meta>
{
  "schemaVersion": 90,
  "title": "Hybrid v9 — Editorial Stock & Kinetic Remotion TSX",
  "defaultDurationSeconds": 12,
  "colorGrade": "none",
  "onlineAssets": {
    "photos": [
      { "alias": "editorial_hero", "query": "minimalist architectural concrete sunlight shadow", "orientation": "portrait" }
    ],
    "fonts": [
      { "family": "Syne", "weights": [700, 800] },
      { "family": "Plus Jakarta Sans", "weights": [500, 700] }
    ],
    "icons": [
      "lucide:sparkles",
      "lucide:shield-check"
    ]
  },
  "props": [
    { "key": "editionTag", "label": "Tag Edisi", "type": "text", "default": "HYBRID V9 EDITORIAL • CC0 VAULT" },
    { "key": "headline", "label": "Headline Utama", "type": "text", "default": "ARCHITECTURAL MOTION ARCHIVE" },
    { "key": "subheadline", "label": "Subheadline", "type": "text", "default": "Pre-Flight Cloud Photography + Deterministic Remotion v4 Spring Physics" },
    { "key": "metricValue", "label": "Metrik Utama", "type": "text", "default": "100%" },
    { "key": "metricLabel", "label": "Label Metrik", "type": "text", "default": "Zero-Trust Local Vault Frame Sync" },
    { "key": "ctaText", "label": "Teks CTA", "type": "text", "default": "BUKA PRE-FLIGHT SHEET V9" },
    { "key": "accentColor", "label": "Warna Aksen", "type": "color", "default": "#F59E0B" }
  ],
  "sfxCues": [
    { "time": 0.12, "id": "whip_pan", "volume": 0.85 },
    { "time": 3.80, "id": "glass_slide", "volume": 0.80 },
    { "time": 7.60, "id": "sparkle_chime", "volume": 0.82 },
    { "time": 10.20, "id": "chime", "volume": 0.78 }
  ]
}
</studio-meta>*/
import React from 'react';
import {
  AbsoluteFill,
  Img,
  useCurrentFrame,
  useVideoConfig,
  spring,
  interpolate,
  interpolateColors,
  staticFile
} from 'remotion';
import { TransitionSeries, springTiming } from '@remotion/transitions';
import { slide } from '@remotion/transitions/slide';
import { clockWipe } from '@remotion/transitions/clock-wipe';
import { loadFont as loadSyne } from '@remotion/google-fonts/Syne';
import { Sparkles, ShieldCheck, ArrowUpRight, Layers } from 'lucide-react';

const { fontFamily: syneFamily } = loadSyne();

interface EditorialProps {
  editionTag?: string;
  headline?: string;
  subheadline?: string;
  metricValue?: string;
  metricLabel?: string;
  ctaText?: string;
  accentColor?: string;
}

export const MainVideo: React.FC<EditorialProps> = (rawProps) => {
  const frame = useCurrentFrame();
  const { fps, width, height, durationInFrames } = useVideoConfig();

  const editionTag = rawProps.editionTag || 'HYBRID V9 EDITORIAL • CC0 VAULT';
  const headline = rawProps.headline || 'ARCHITECTURAL MOTION ARCHIVE';
  const subheadline =
    rawProps.subheadline ||
    'Pre-Flight Cloud Photography + Deterministic Remotion v4 Spring Physics';
  const metricValue = rawProps.metricValue || '100%';
  const metricLabel = rawProps.metricLabel || 'Zero-Trust Local Vault Frame Sync';
  const ctaText = rawProps.ctaText || 'BUKA PRE-FLIGHT SHEET V9';
  const accent = rawProps.accentColor || '#F59E0B';

  // Resolve hybrid online photo & icon via global `online` API (with automatic staticFile fallback)
  const globalOnline = (typeof window !== 'undefined' && (window as any).online) || null;
  const heroPhotoSrc = globalOnline
    ? globalOnline.photo('editorial_hero')
    : staticFile('editorial_hero');
  const badgeIconSrc = globalOnline
    ? globalOnline.icon('lucide:sparkles')
    : staticFile('lucide:sparkles');
  const displayFont = globalOnline
    ? globalOnline.font('Syne', 'sans-serif')
    : syneFamily;

  const bgTop = interpolateColors(frame, [0, durationInFrames], ['#090D16', '#131C2E']);
  const bgBottom = interpolateColors(frame, [0, durationInFrames], ['#05070B', '#0B111E']);
  const parallaxScale = interpolate(frame, [0, durationInFrames], [1.0, 1.12], {
    extrapolateRight: 'clamp'
  });
  const parallaxY = interpolate(frame, [0, durationInFrames], [0, -28], {
    extrapolateRight: 'clamp'
  });

  const entrySpring = spring({
    frame,
    fps,
    config: { damping: 16, stiffness: 130, mass: 0.9 }
  });

  const cardSpring = spring({
    frame: Math.max(0, frame - 14),
    fps,
    config: { damping: 18, stiffness: 120 }
  });

  return (
    <AbsoluteFill
      style={{
        background: 'linear-gradient(165deg, ' + bgTop + ' 0%, ' + bgBottom + ' 100%)',
        color: '#F8FAFC',
        fontFamily: "'Plus Jakarta Sans', 'Inter', sans-serif",
        overflow: 'hidden'
      }}
    >
      {/* Layer 1 & 2: Architectural Swiss Grid + Ambient Radial Glow */}
      <div
        style={{
          position: 'absolute',
          inset: 0,
          backgroundImage:
            'linear-gradient(to right, rgba(255,255,255,0.04) 1px, transparent 1px), linear-gradient(to bottom, rgba(255,255,255,0.04) 1px, transparent 1px)',
          backgroundSize: '90px 90px'
        }}
      />
      <div
        style={{
          position: 'absolute',
          width: 860,
          height: 860,
          borderRadius: '50%',
          left: 110,
          top: 240,
          background: 'radial-gradient(circle, ' + accent + '33 0%, transparent 70%)'
        }}
      />

      {/* Safe-Zone Content Container (1080x1920 canonical margins) */}
      <AbsoluteFill
        style={{
          paddingTop: 210,
          paddingBottom: 340,
          paddingLeft: 76,
          paddingRight: 140,
          display: 'flex',
          flexDirection: 'column',
          justifyContent: 'space-between'
        }}
      >
        {/* Top Editorial Pill Header */}
        <div
          style={{
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'space-between',
            padding: '18px 26px',
            borderRadius: 24,
            background: 'rgba(15, 23, 42, 0.76)',
            border: '1.5px solid ' + accent + '66',
            transform: 'translateY(' + ((1 - entrySpring) * -36) + 'px)',
            opacity: entrySpring
          }}
        >
          <div style={{ display: 'flex', alignItems: 'center', gap: 14 }}>
            <Img
              src={badgeIconSrc}
              style={{ width: 32, height: 32, borderRadius: 8, objectFit: 'contain' }}
            />
            <span
              style={{
                fontSize: 21,
                fontWeight: 800,
                letterSpacing: 2.2,
                color: accent
              }}
            >
              {editionTag}
            </span>
          </div>
          <Sparkles size={28} color={accent} />
        </div>

        {/* Layer 3: Multi-Sequence Editorial Visual Stage */}
        <div style={{ flex: 1, position: 'relative', marginTop: 28, marginBottom: 28 }}>
          <TransitionSeries>
            <TransitionSeries.Sequence durationInFrames={210}>
              <AbsoluteFill style={{ display: 'flex', flexDirection: 'column', gap: 26 }}>
                {/* Hybrid Stock Photo Card with Parallax & Procedural Offline Fallback */}
                <div
                  style={{
                    position: 'relative',
                    width: '100%',
                    height: 540,
                    borderRadius: 36,
                    overflow: 'hidden',
                    border: '1.5px solid rgba(255,255,255,0.18)',
                    boxShadow: '0 28px 60px rgba(0,0,0,0.55)',
                    transform: 'scale(' + (0.92 + 0.08 * cardSpring) + ')'
                  }}
                >
                  <Img
                    src={heroPhotoSrc}
                    style={{
                      width: '100%',
                      height: '100%',
                      objectFit: 'cover',
                      transform: 'scale(' + parallaxScale + ') translateY(' + parallaxY + 'px)'
                    }}
                  />
                  <div
                    style={{
                      position: 'absolute',
                      inset: 0,
                      background:
                        'linear-gradient(180deg, rgba(9,13,22,0.10) 0%, rgba(9,13,22,0.82) 100%)'
                    }}
                  />
                  <div
                    style={{
                      position: 'absolute',
                      left: 32,
                      right: 32,
                      bottom: 28,
                      display: 'flex',
                      alignItems: 'center',
                      justifyContent: 'space-between'
                    }}
                  >
                    <div>
                      <div
                        style={{
                          fontSize: 18,
                          fontWeight: 700,
                          color: accent,
                          letterSpacing: 2
                        }}
                      >
                        STOCK PHOTO VAULT • CC0
                      </div>
                      <div style={{ fontSize: 24, fontWeight: 700, color: '#F8FAFC' }}>
                        editorial_hero • Pre-Flight Locked
                      </div>
                    </div>
                    <Layers size={34} color="#F8FAFC" />
                  </div>
                </div>

                {/* Kinetic Editorial Typography */}
                <div
                  style={{
                    display: 'flex',
                    flexDirection: 'column',
                    gap: 14,
                    transform: 'translateY(' + ((1 - cardSpring) * 42) + 'px)'
                  }}
                >
                  <h1
                    style={{
                      margin: 0,
                      fontFamily: displayFont,
                      fontSize: 64,
                      fontWeight: 800,
                      lineHeight: 1.04,
                      letterSpacing: -1.5,
                      color: '#F8FAFC'
                    }}
                  >
                    {headline}
                  </h1>
                  <p
                    style={{
                      margin: 0,
                      fontSize: 27,
                      lineHeight: 1.38,
                      color: 'rgba(226, 232, 240, 0.86)',
                      fontWeight: 500
                    }}
                  >
                    {subheadline}
                  </p>
                </div>
              </AbsoluteFill>
            </TransitionSeries.Sequence>

            <TransitionSeries.Transition
              presentation={clockWipe({ width, height })}
              timing={springTiming({ config: { damping: 200 }, durationInFrames: 24 })}
            />

            <TransitionSeries.Sequence durationInFrames={174}>
              <AbsoluteFill
                style={{
                  display: 'flex',
                  flexDirection: 'column',
                  justifyContent: 'center',
                  gap: 28
                }}
              >
                <div
                  style={{
                    padding: '42px 38px',
                    borderRadius: 36,
                    background: 'rgba(15, 23, 42, 0.86)',
                    border: '2px solid ' + accent,
                    boxShadow: '0 24px 54px rgba(0,0,0,0.45)'
                  }}
                >
                  <div style={{ display: 'flex', alignItems: 'center', gap: 16 }}>
                    <ShieldCheck size={44} color="#22C55E" />
                    <span
                      style={{
                        fontSize: 22,
                        fontWeight: 800,
                        letterSpacing: 2,
                        color: '#22C55E'
                      }}
                    >
                      INVARIANT I1–I5 VERIFIED
                    </span>
                  </div>
                  <div
                    style={{
                      fontFamily: displayFont,
                      fontSize: 112,
                      fontWeight: 800,
                      color: accent,
                      lineHeight: 1.0,
                      marginTop: 18
                    }}
                  >
                    {metricValue}
                  </div>
                  <div
                    style={{
                      fontSize: 32,
                      fontWeight: 700,
                      color: '#F8FAFC',
                      marginTop: 10
                    }}
                  >
                    {metricLabel}
                  </div>
                </div>
              </AbsoluteFill>
            </TransitionSeries.Sequence>
          </TransitionSeries>
        </div>

        {/* Layer 5: Safe-Zone CTA Footer */}
        <div
          style={{
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'space-between',
            padding: '24px 32px',
            borderRadius: 28,
            background: accent,
            color: '#090D16',
            fontWeight: 800,
            fontSize: 26,
            letterSpacing: 1.2,
            boxShadow: '0 18px 42px ' + accent + '55'
          }}
        >
          <span>{ctaText}</span>
          <ArrowUpRight size={34} color="#090D16" />
        </div>
      </AbsoluteFill>
    </AbsoluteFill>
  );
};

export default MainVideo;
""".trimIndent()

    val HYBRID_V9_03_3D_GLB_SHOWCASE_SPEC_CALLOUT = """
/*<studio-meta>
{
  "schemaVersion": 90,
  "title": "Hybrid v9 — 3D GLB Showcase & Spec Callout",
  "defaultDurationSeconds": 15,
  "colorGrade": "none",
  "onlineAssets": {
    "hdri": "royal_esplanade",
    "hdriResolution": "1k",
    "models": [
      { "alias": "hero_artifact", "id": "brass_vase_01", "resolution": "1k" }
    ],
    "pbr": [
      { "id": "wood_table_001", "resolution": "1k" }
    ],
    "fonts": [
      { "family": "Cinzel", "weights": [700] },
      { "family": "JetBrains Mono", "weights": [600] }
    ],
    "icons": [
      "lucide:sparkles",
      "mdi:crown-outline"
    ]
  },
  "props": [
    { "key": "collectionTag", "label": "Koleksi", "type": "text", "default": "POLY HAVEN CC0 3D GLB ARCHIVE" },
    { "key": "artifactTitle", "label": "Judul Artefak", "type": "text", "default": "SCULPTURAL ARTIFACT N°03" },
    { "key": "callout1Title", "label": "Judul Pin 1", "type": "text", "default": "NORMALIZED GLB MESH" },
    { "key": "callout1Detail", "label": "Detail Pin 1", "type": "text", "default": "Auto Bounding-Box 2.6u • Real Soft Shadows" },
    { "key": "callout2Title", "label": "Judul Pin 2", "type": "text", "default": "CC0 PBR WOOD PLINTH" },
    { "key": "callout2Detail", "label": "Detail Pin 2", "type": "text", "default": "Diffuse + Roughness + Normal Maps (/vault/)" },
    { "key": "callout3Title", "label": "Judul Pin 3", "type": "text", "default": "FAIL-SOFT 3D FALLBACK" },
    { "key": "callout3Detail", "label": "Detail Pin 3", "type": "text", "default": "0 Black Frames in Offline Kill-Switch Mode" },
    { "key": "ctaText", "label": "Teks CTA", "type": "text", "default": "UNDUH ASET 3D DI PRE-FLIGHT SHEET" },
    { "key": "accentColor", "label": "Warna Aksen", "type": "color", "default": "#38BDF8" }
  ],
  "scenes": [
    { "label": "1. 3D GLB Arrival", "start": 0.0, "end": 3.8 },
    { "label": "2. Spec Callout Pins", "start": 3.8, "end": 9.5 },
    { "label": "3. Macro Orbit Inspection", "start": 9.5, "end": 12.5 },
    { "label": "4. Safe CTA Lockup", "start": 12.5, "end": 15.0 }
  ],
  "audio": {
    "bgmPreset": "cinematic_emotional_strings",
    "ambience": "none",
    "cues": [
      { "time": 0.15, "id": "cinema_boom", "volume": 0.85 },
      { "time": 3.85, "id": "mech_key_click", "volume": 0.80 },
      { "time": 6.40, "id": "crystal_tap", "volume": 0.80 },
      { "time": 9.55, "id": "magnifier_whoosh", "volume": 0.82 },
      { "time": 12.55, "id": "checklist_ding", "volume": 0.85 }
    ]
  }
}
</studio-meta>*/

const safe = ui.safeRect(W, H);
const grid = dkv.art.goldenGrid(W, H);

const collectionTag = String(P.collectionTag || "POLY HAVEN CC0 3D GLB ARCHIVE");
const artifactTitle = String(P.artifactTitle || "SCULPTURAL ARTIFACT N°03");
const callout1Title = String(P.callout1Title || "NORMALIZED GLB MESH");
const callout1Detail = String(P.callout1Detail || "Auto Bounding-Box 2.6u • Real Soft Shadows");
const callout2Title = String(P.callout2Title || "CC0 PBR WOOD PLINTH");
const callout2Detail = String(P.callout2Detail || "Diffuse + Roughness + Normal Maps (/vault/)");
const callout3Title = String(P.callout3Title || "FAIL-SOFT 3D FALLBACK");
const callout3Detail = String(P.callout3Detail || "0 Black Frames in Offline Kill-Switch Mode");
const ctaText = String(P.ctaText || "UNDUH ASET 3D DI PRE-FLIGHT SHEET");
const accent = String(P.accentColor || "#38BDF8");

// Layer 1: Deep Museum Exhibition Slate Backdrop + Golden Ratio Blueprint Hairlines
const bg = ctx.createLinearGradient(0, 0, 0, H);
bg.addColorStop(0, "#0A0F1A");
bg.addColorStop(0.5, "#111A2E");
bg.addColorStop(1, "#070B12");
ctx.fillStyle = bg;
ctx.fillRect(0, 0, W, H);

ctx.save();
ctx.strokeStyle = "rgba(56, 189, 248, 0.10)";
ctx.lineWidth = 1.5 * S;
ctx.beginPath();
ctx.moveTo(grid.phiLeftX, safe.y);
ctx.lineTo(grid.phiLeftX, safe.bottom);
ctx.moveTo(grid.phiRightX, safe.y);
ctx.lineTo(grid.phiRightX, safe.bottom);
ctx.moveTo(safe.x, grid.phiTopY);
ctx.lineTo(safe.right, grid.phiTopY);
ctx.stroke();
ctx.restore();

// Layer 2 & 3: 3D GLB/GLTF Model Showcase + HDRI + PBR Plinth
const sc = studio3D.createScene({
  mode: "pbr",
  lightingPreset: "golden_hour",
  shadows: true,
  contactShadow: true,
  bloom: 0.16
});

studio3D.online.loadHDRI(sc, "royal_esplanade", {
  exposure: 1.06,
  background: false,
  fallbackPreset: "golden_hour"
});

const woodMat = studio3D.online.loadPBR("wood_table_001", {
  repeat: 2,
  roughness: 0.48,
  metalness: 0.08,
  fallbackPreset: "wood",
  color: "#8B5A2B"
});

sc.addStagePedestal({
  radius: 2.25,
  height: 0.36,
  y: -1.22,
  preset: "wood",
  color: "#231B15",
  accentColor: accent
});

if (typeof THREE !== "undefined" && woodMat) {
  const topPlinth = new THREE.Mesh(
    new THREE.CylinderGeometry(1.52, 1.58, 0.16, 48),
    woodMat
  );
  topPlinth.position.set(0, -0.96, 0);
  topPlinth.receiveShadow = true;
  topPlinth.castShadow = true;
  sc.scene.add(topPlinth);
}

// Hybrid v9 3D GLB/GLTF Model Loader (Loads Poly Haven GLB/GLTF in Online Mode; Multi-Mesh Sculpture in Offline Mode)
const modelEnter = ease("outBack", clamp(t / 1.8, 0, 1));
studio3D.online.loadModel(sc, "hero_artifact", {
  pos: [0, -0.88 + (1 - modelEnter) * 0.45, 0],
  rot: [0, t * 0.46, 0],
  scale: 0.35 + 0.65 * modelEnter,
  targetSize: 2.55,
  preset: "gold",
  color: "#E5B84B"
});

// 4-Act Camera Choreography
if (t < 3.8) {
  const k = ease("outCubic", clamp(t / 3.8, 0, 1));
  sc.setCamera(
    [lerp(2.4, 0.9, k), lerp(1.0, 0.45, k), lerp(4.7, 3.9, k)],
    [0, 0.25, 0],
    34
  );
} else if (t < 9.5) {
  sc.cameraRig.orbitHero({
    radius: 4.05,
    height: 0.42,
    speed: 0.24,
    target: [0, 0.22, 0],
    fov: 33
  });
} else if (t < 12.5) {
  const k = ease("inOutCubic", clamp((t - 9.5) / 3.0, 0, 1));
  sc.setCamera(
    [lerp(-0.9, 0.5, k), lerp(0.65, 0.48, k), lerp(3.4, 3.25, k)],
    [0, 0.34, 0],
    29
  );
} else {
  const k = ease("outCubic", clamp((t - 12.5) / 2.5, 0, 1));
  sc.setCamera(
    [0, lerp(0.45, 0.30, k), lerp(3.5, 4.15, k)],
    [0, 0.22, 0],
    34
  );
}

sc.renderTo(ctx);

// Layer 4: Museum Catalog Header & DKV Leader-Line Spec Callouts
const topY = safe.y + 16 * S;
ui.glassCard(ctx, safe.x, topY, safe.w, 82 * S, {
  radius: 18 * S,
  fill: "rgba(10, 15, 26, 0.74)",
  stroke: "rgba(56, 189, 248, 0.42)"
});

online.icon(ctx, "mdi:crown-outline", safe.x + 22 * S, topY + 21 * S, 40 * S, accent);

ctx.save();
ctx.fillStyle = accent;
ctx.font = online.fontSpec(18 * S, "JetBrains Mono", 600);
ctx.fillText(collectionTag, safe.x + 76 * S, topY + 34 * S);

ctx.fillStyle = "#F8FAFC";
ctx.font = online.fontSpec(26 * S, "Cinzel", 700);
ctx.fillText(artifactTitle, safe.x + 76 * S, topY + 64 * S);
ctx.restore();

// Spec Callout 1: Upper 3D Mesh Pin
if (t >= 2.0) {
  const p1 = clamp((t - 2.0) / 0.8, 0, 1);
  ui.affiliate.drawSpecCallout(ctx, {
    targetX: W * 0.52,
    targetY: H * 0.40,
    cardX: safe.x,
    cardY: H * 0.24,
    cardW: safe.w * 0.58,
    title: callout1Title,
    subtitle: callout1Detail,
    accent: accent,
    progress: p1
  });
}

// Spec Callout 2: Plinth PBR Pin
if (t >= 4.4) {
  const p2 = clamp((t - 4.4) / 0.8, 0, 1);
  ui.affiliate.drawSpecCallout(ctx, {
    targetX: W * 0.48,
    targetY: H * 0.60,
    cardX: safe.x + safe.w * 0.36,
    cardY: H * 0.63,
    cardW: safe.w * 0.64,
    title: callout2Title,
    subtitle: callout2Detail,
    accent: "#F59E0B",
    progress: p2
  });
}

// Spec Callout 3: Hybrid Fail-Soft Telemetry Pin
if (t >= 7.0) {
  const p3 = clamp((t - 7.0) / 0.8, 0, 1);
  ui.affiliate.drawSpecCallout(ctx, {
    targetX: W * 0.50,
    targetY: H * 0.50,
    cardX: safe.x,
    cardY: H * 0.74,
    cardW: safe.w * 0.66,
    title: callout3Title,
    subtitle: callout3Detail,
    accent: "#22C55E",
    progress: p3
  });
}

// Layer 5: Safe-Zone CTA Footer
ui.affiliate.drawSafeCta(ctx, ctaText, {
  accent: accent,
  pulse: 0.5 + 0.5 * Math.sin(t * 4.2)
});
""".trimIndent()

    data class HybridV9TemplateSpec(
        val id: String,
        val category: String,
        val badge: String,
        val title: String,
        val actsSummary: String,
        val durationSeconds: Int,
        val bgm: String,
        val runtimeMode: String,
        val code: String
    )

    val ALL_HYBRID_V9_TEMPLATES: List<HybridV9TemplateSpec> = listOf(
        HybridV9TemplateSpec(
            id = "hybrid_v9_01_photoreal_hdri_3d_studio",
            category = "Hybrid v9",
            badge = "3D HDRI + PBR",
            title = "Hybrid v9 — Photoreal HDRI 3D Studio",
            actsSummary = "Poly Haven CC0 HDRI & Marble PBR + 3D Packaging + Google Fonts Cinzel • Fail-Soft Offline",
            durationSeconds = 15,
            bgm = "editorial_minimal_pad",
            runtimeMode = "studio-v6",
            code = HYBRID_V9_01_PHOTOREAL_HDRI_3D_STUDIO
        ),
        HybridV9TemplateSpec(
            id = "hybrid_v9_02_editorial_stock_remotion_tsx",
            category = "Hybrid v9",
            badge = "Remotion TSX",
            title = "Hybrid v9 — Editorial Stock & Kinetic Remotion TSX",
            actsSummary = "Stock Photo Vault + @remotion/google-fonts/Syne + Iconify + ClockWipe • Fail-Soft Offline",
            durationSeconds = 12,
            bgm = "lofi_warm_piano",
            runtimeMode = "remotion-native",
            code = HYBRID_V9_02_EDITORIAL_STOCK_REMOTION_TSX
        ),
        HybridV9TemplateSpec(
            id = "hybrid_v9_03_3d_glb_showcase_spec_callout",
            category = "Hybrid v9",
            badge = "3D GLB + DKV",
            title = "Hybrid v9 — 3D GLB Showcase & Spec Callout",
            actsSummary = "Poly Haven 3D GLB Model + Wood PBR Plinth + DKV Spec Callout Pins & Safe CTA • Fail-Soft Offline",
            durationSeconds = 15,
            bgm = "cinematic_emotional_strings",
            runtimeMode = "studio-v6",
            code = HYBRID_V9_03_3D_GLB_SHOWCASE_SPEC_CALLOUT
        )
    )
}
