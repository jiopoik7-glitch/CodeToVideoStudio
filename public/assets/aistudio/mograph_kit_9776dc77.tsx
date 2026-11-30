import React from 'react';
import {AbsoluteFill, Easing, interpolate, useCurrentFrame} from 'remotion';

export const CLAMP = {
  extrapolateLeft: 'clamp' as const,
  extrapolateRight: 'clamp' as const,
};

/**
 * Kurva cubicBezier standar Alight Motion (hasil bedah New Project 22 & 23.xml)
 */
export const EZ = {
  amTail: Easing.bezier(0.42, 0.0, 0.356, 1.0), // Masuk tegas, ekor pengereman panjang
  amMid: Easing.bezier(0.42, 0.0, 0.439, 1.0), // Standar kamera estafet (Move 2 & 4)
  amSym: Easing.bezier(0.42, 0.0, 0.58, 1.0), // S-curve ease-in-out seimbang
  amSmooth: Easing.bezier(0.42, 0.0, 0.498, 1.0), // Settle & drift halus
  amOut: Easing.bezier(0.42, 0.0, 0.0, 1.0), // Pop elemen cepat lalu melambat panjang
  whip: Easing.bezier(0.68, 0.0, 0.28, 1.0), // Whip-pan antar scene
};

/**
 * Additive Keyframe Overlapping (equivalen parenting Null estafet di Alight Motion)
 */
export const add = (
  f: number,
  start: number,
  end: number,
  delta: number,
  easing: (t: number) => number = EZ.amMid
): number => interpolate(f, [start, end], [0, delta], {easing, ...CLAMP});

export type CamMove = {
  s: number; // start frame (mulai di 65%–84% segmen sebelumnya!)
  e: number; // end frame
  dx?: number;
  dy?: number;
  ds?: number;
  dr?: number;
  ez?: (t: number) => number;
};

/**
 * Evaluator Rantai Kamera Estafet (Ping-Pong Null Camera Rig).
 * Menjumlahkan seluruh vektor perpindahan sehingga V_total = sum(V_i)
 * -> momentum kontinu (tidak pernah 0) & belokan melengkung organik (inertia arc).
 */
export const evalCamChain = (
  f: number,
  moves: CamMove[],
  base: {x?: number; y?: number; s?: number; r?: number} = {}
) => {
  let x = base.x ?? 0;
  let y = base.y ?? 0;
  let s = base.s ?? 1;
  let r = base.r ?? 0;
  for (const m of moves) {
    const ez = m.ez ?? EZ.amMid;
    if (m.dx) x += add(f, m.s, m.e, m.dx, ez);
    if (m.dy) y += add(f, m.s, m.e, m.dy, ez);
    if (m.ds) s += add(f, m.s, m.e, m.ds, ez);
    if (m.dr) r += add(f, m.s, m.e, m.dr, ez);
  }
  return {x, y, s, r};
};

/** Hook frame lokal per scene agar tiap scene bisa ditulis mulai dari frame 0 */
export const useF = (sceneStartFrame: number): number => {
  const globalFrame = useCurrentFrame();
  return globalFrame - sceneStartFrame;
};

/**
 * Mengukur lebar teks presisi lewat HTML5 Canvas 2D (bukan menebak!)
 * agar animasi re-center pada Row selalu akurat.
 */
let _measureCtx: CanvasRenderingContext2D | null = null;
export const measureTextWidth = (text: string, font: string): number => {
  if (typeof document === 'undefined') {
    return text.length * 36;
  }
  if (!_measureCtx) {
    _measureCtx = document.createElement('canvas').getContext('2d');
  }
  if (!_measureCtx) return text.length * 36;
  _measureCtx.font = font;
  return _measureCtx.measureText(text).width;
};

/**
 * Row: Baris kata kinetic typography dengan blur-in per kata dan re-center otomatis.
 * Saat kata baru muncul, posisi seluruh baris bergeser halus ke tengah kanvas.
 */
export const Row: React.FC<{
  words: string[];
  f: number;
  startFrame?: number;
  stagger?: number;
  dur?: number;
  y?: number;
  canvasWidth?: number;
  fontSize?: number;
  fontWeight?: number;
  fontFamily?: string;
  color?: string;
  gap?: number;
}> = ({
  words,
  f,
  startFrame = 0,
  stagger = 7,
  dur = 16,
  y = 540,
  canvasWidth = 1080,
  fontSize = 72,
  fontWeight = 700,
  fontFamily = '"Inter", -apple-system, sans-serif',
  color = '#111114',
  gap = 20,
}) => {
  const fontSpec = `${fontWeight} ${fontSize}px ${fontFamily}`;
  const widths = words.map((w) => measureTextWidth(w, fontSpec));
  const progs = words.map((_, i) =>
    interpolate(f, [startFrame + i * stagger, startFrame + i * stagger + dur], [0, 1], {
      easing: EZ.amOut,
      ...CLAMP,
    })
  );

  // Hitung lebar total efektif berdasarkan progres tiap kata yang sudah masuk
  let totalW = 0;
  words.forEach((_, i) => {
    const p = progs[i];
    if (p > 0.001) {
      totalW += widths[i] * p + (i > 0 ? gap * p : 0);
    }
  });

  let cursorX = (canvasWidth - totalW) / 2;

  return (
    <div style={{position: 'absolute', inset: 0, pointerEvents: 'none'}}>
      {words.map((word, i) => {
        const p = progs[i];
        const x = cursorX;
        cursorX += widths[i] * p + gap * p;
        if (p <= 0.001) return null;
        const blur = (1 - p) * 14;
        const ty = (1 - p) * 18;
        const sc = 0.94 + 0.06 * p;
        return (
          <span
            key={`${word}-${i}`}
            style={{
              position: 'absolute',
              left: x,
              top: y,
              fontFamily,
              fontSize,
              fontWeight,
              color,
              whiteSpace: 'nowrap',
              opacity: p,
              filter: blur > 0.2 ? `blur(${blur.toFixed(1)}px)` : undefined,
              transform: `translateY(${ty.toFixed(1)}px) scale(${sc.toFixed(4)})`,
              transformOrigin: 'left center',
            }}
          >
            {word}
          </span>
        );
      })}
    </div>
  );
};

/**
 * Tile: Kartu/ikon reusable dengan bayangan berlapis (layered depth shadow).
 */
export const Tile: React.FC<{
  width?: number;
  height?: number;
  radius?: number;
  bg?: string;
  style?: React.CSSProperties;
  children: React.ReactNode;
}> = ({width = 220, height = 220, radius = 36, bg = '#FFFFFF', style, children}) => {
  return (
    <div
      style={{
        width,
        height,
        borderRadius: radius,
        backgroundColor: bg,
        display: 'flex',
        alignItems: 'center',
        justifyContent: 'center',
        boxShadow:
          '0 4px 12px rgba(0,0,0,0.06), 0 18px 40px rgba(0,0,0,0.12), 0 32px 64px rgba(0,0,0,0.08)',
        ...style,
      }}
    >
      {children}
    </div>
  );
};

/**
 * Trans: Pembungkus transisi tumpang tindih (±8 frame) dengan blur-crossfade.
 * PENTING: Scene lama TETAP opaque (opacity = inP, BUKAN inP * (1 - outP)) agar di tengah
 * crossfade tidak ada tembus latar belakang / black flash! Scene lama cukup blur + sedikit membesar
 * sementara scene baru di atasnya melakukan fade-in dari blur.
 */
export const Trans: React.FC<{
  f: number;
  dur: number;
  overlap?: number;
  children: React.ReactNode;
}> = ({f, dur, overlap = 8, children}) => {
  if (f < -2 || f > dur + overlap + 2) return null;
  const inP = interpolate(f, [0, overlap], [0, 1], {easing: EZ.amOut, ...CLAMP});
  const outP = interpolate(f, [dur - overlap, dur], [0, 1], {easing: EZ.amMid, ...CLAMP});
  const opacity = inP; // Scene lama tetap opaque saat keluar!
  const blur = (1 - inP) * 10 + outP * 10;
  const scale = 1 + outP * 0.04;
  return (
    <AbsoluteFill
      style={{
        opacity,
        filter: blur > 0.2 ? `blur(${blur.toFixed(1)}px)` : undefined,
        transform: `scale(${scale.toFixed(4)})`,
      }}
    >
      {children}
    </AbsoluteFill>
  );
};

/** Komponen Live SVG Audio Waveform sinkron array RMS 30 fps */
export const LiveWaveform: React.FC<{
  f: number;
  rms: number[];
  dark?: boolean;
  bottom?: number;
}> = ({f, rms, dark = false, bottom = 34}) => {
  const idx = Math.max(0, Math.min(rms.length - 1, f));
  const amp = rms[idx] ?? 0.2;
  const pts: string[] = [];
  const count = 44;
  const w = 360;
  const h = 44;
  for (let i = 0; i <= count; i++) {
    const t = i / count;
    const x = t * w;
    const env = Math.sin(t * Math.PI);
    const wave =
      Math.sin(i * 1.65 + f * 0.65) * 0.6 +
      Math.cos(i * 2.9 - f * 0.9) * 0.4;
    const y = h / 2 + wave * env * amp * 19;
    pts.push(`${x.toFixed(1)},${y.toFixed(1)}`);
  }
  return (
    <div
      style={{
        position: 'absolute',
        left: 0,
        right: 0,
        bottom,
        display: 'flex',
        justifyContent: 'center',
        pointerEvents: 'none',
        zIndex: 50,
      }}
    >
      <svg width={w} height={h} viewBox={`0 0 ${w} ${h}`}>
        <polyline
          points={pts.join(' ')}
          fill="none"
          stroke={dark ? 'rgba(255,255,255,0.88)' : 'rgba(18,18,22,0.85)'}
          strokeWidth="2.4"
          strokeLinecap="round"
          strokeLinejoin="round"
        />
      </svg>
    </div>
  );
};
