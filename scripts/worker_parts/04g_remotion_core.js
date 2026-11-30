// =======================================================
// CINEMA ENGINE ULTRA v3.0 — REMOTION-GRADE CORE ENGINE OFFLINE (`rm` API)
// 100% Deterministic Physics Springs, OKLab Perceptual Colors, Series & Transitions,
// SVG Path Evolution & Sampling, Seeded 2D/3D Simplex Noise, and Smart Kinetic Typography
// =======================================================

const RM_SPRING_PRESETS = Object.freeze({
  snappy: Object.freeze({ mass: 0.7, damping: 14, stiffness: 220, overshootClamping: false }),
  bouncy: Object.freeze({ mass: 1.0, damping: 8.5, stiffness: 185, overshootClamping: false }),
  smooth: Object.freeze({ mass: 1.0, damping: 22, stiffness: 125, overshootClamping: false }),
  heavy: Object.freeze({ mass: 1.85, damping: 19, stiffness: 110, overshootClamping: false }),
  apple: Object.freeze({ mass: 0.9, damping: 16, stiffness: 170, overshootClamping: false }),
  gentle: Object.freeze({ mass: 1.1, damping: 18, stiffness: 100, overshootClamping: false })
});

// Deterministic string/number hash combined with project seed
function rmHashSeed(projectSeed, key) {
  let h = (2166136261 ^ (projectSeed | 0)) >>> 0;
  const s = String(key === undefined || key === null ? "default" : key);
  for (let i = 0; i < s.length; i++) {
    h ^= s.charCodeAt(i);
    h = Math.imul(h, 16777619) >>> 0;
  }
  return h >>> 0;
}

// Permutation table cache per seed for fast 2D/3D Simplex Noise
const __rmNoisePermCache = new Map();
function getSimplexPerm(seedInt) {
  const k = seedInt >>> 0;
  let perm = __rmNoisePermCache.get(k);
  if (perm) return perm;
  const p = new Uint8Array(256);
  for (let i = 0; i < 256; i++) p[i] = i;
  let s = (k || 0x9E3779B9) >>> 0;
  for (let i = 255; i > 0; i--) {
    s = (Math.imul(s, 1664525) + 1013904223) >>> 0;
    const j = s % (i + 1);
    const tmp = p[i];
    p[i] = p[j];
    p[j] = tmp;
  }
  perm = new Uint8Array(512);
  for (let i = 0; i < 512; i++) perm[i] = p[i & 255];
  if (__rmNoisePermCache.size >= 32) {
    const first = __rmNoisePermCache.keys().next().value;
    __rmNoisePermCache.delete(first);
  }
  __rmNoisePermCache.set(k, perm);
  return perm;
}

const __GRAD3 = [
  [1,1,0],[-1,1,0],[1,-1,0],[-1,-1,0],
  [1,0,1],[-1,0,1],[1,0,-1],[-1,0,-1],
  [0,1,1],[0,-1,1],[0,1,-1],[0,-1,-1]
];

function simplex2D(perm, xin, yin) {
  const F2 = 0.5 * (Math.sqrt(3.0) - 1.0);
  const G2 = (3.0 - Math.sqrt(3.0)) / 6.0;
  const s = (xin + yin) * F2;
  const i = Math.floor(xin + s);
  const j = Math.floor(yin + s);
  const t = (i + j) * G2;
  const X0 = i - t;
  const Y0 = j - t;
  const x0 = xin - X0;
  const y0 = yin - Y0;
  const i1 = x0 > y0 ? 1 : 0;
  const j1 = x0 > y0 ? 0 : 1;
  const x1 = x0 - i1 + G2;
  const y1 = y0 - j1 + G2;
  const x2 = x0 - 1.0 + 2.0 * G2;
  const y2 = y0 - 1.0 + 2.0 * G2;
  const ii = i & 255;
  const jj = j & 255;
  const gi0 = perm[ii + perm[jj]] % 12;
  const gi1 = perm[ii + i1 + perm[jj + j1]] % 12;
  const gi2 = perm[ii + 1 + perm[jj + 1]] % 12;

  let n0 = 0, n1 = 0, n2 = 0;
  let t0 = 0.5 - x0 * x0 - y0 * y0;
  if (t0 >= 0) {
    t0 *= t0;
    n0 = t0 * t0 * (__GRAD3[gi0][0] * x0 + __GRAD3[gi0][1] * y0);
  }
  let t1 = 0.5 - x1 * x1 - y1 * y1;
  if (t1 >= 0) {
    t1 *= t1;
    n1 = t1 * t1 * (__GRAD3[gi1][0] * x1 + __GRAD3[gi1][1] * y1);
  }
  let t2 = 0.5 - x2 * x2 - y2 * y2;
  if (t2 >= 0) {
    t2 *= t2;
    n2 = t2 * t2 * (__GRAD3[gi2][0] * x2 + __GRAD3[gi2][1] * y2);
  }
  return clampNum(70.0 * (n0 + n1 + n2), -1, 1);
}

function simplex3D(perm, xin, yin, zin) {
  const F3 = 1.0 / 3.0;
  const G3 = 1.0 / 6.0;
  const s = (xin + yin + zin) * F3;
  const i = Math.floor(xin + s);
  const j = Math.floor(yin + s);
  const k = Math.floor(zin + s);
  const t = (i + j + k) * G3;
  const x0 = xin - (i - t);
  const y0 = yin - (j - t);
  const z0 = zin - (k - t);
  let i1, j1, k1, i2, j2, k2;
  if (x0 >= y0) {
    if (y0 >= z0) { i1=1; j1=0; k1=0; i2=1; j2=1; k2=0; }
    else if (x0 >= z0) { i1=1; j1=0; k1=0; i2=1; j2=0; k2=1; }
    else { i1=0; j1=0; k1=1; i2=1; j2=0; k2=1; }
  } else {
    if (y0 < z0) { i1=0; j1=0; k1=1; i2=0; j2=1; k2=1; }
    else if (x0 < z0) { i1=0; j1=1; k1=0; i2=0; j2=1; k2=1; }
    else { i1=0; j1=1; k1=0; i2=1; j2=1; k2=0; }
  }
  const x1 = x0 - i1 + G3, y1 = y0 - j1 + G3, z1 = z0 - k1 + G3;
  const x2 = x0 - i2 + 2.0 * G3, y2 = y0 - j2 + 2.0 * G3, z2 = z0 - k2 + 2.0 * G3;
  const x3 = x0 - 1.0 + 3.0 * G3, y3 = y0 - 1.0 + 3.0 * G3, z3 = z0 - 1.0 + 3.0 * G3;
  const ii = i & 255, jj = j & 255, kk = k & 255;
  const gi0 = perm[ii + perm[jj + perm[kk]]] % 12;
  const gi1 = perm[ii + i1 + perm[jj + j1 + perm[kk + k1]]] % 12;
  const gi2 = perm[ii + i2 + perm[jj + j2 + perm[kk + k2]]] % 12;
  const gi3 = perm[ii + 1 + perm[jj + 1 + perm[kk + 1]]] % 12;

  const contrib = (gi, x, y, z) => {
    let tt = 0.6 - x * x - y * y - z * z;
    if (tt < 0) return 0;
    tt *= tt;
    const g = __GRAD3[gi];
    return tt * tt * (g[0] * x + g[1] * y + g[2] * z);
  };
  return clampNum(32.0 * (contrib(gi0, x0, y0, z0) + contrib(gi1, x1, y1, z1) + contrib(gi2, x2, y2, z2) + contrib(gi3, x3, y3, z3)), -1, 1);
}

// =======================================================
// OKLab Perceptual Color Space Conversion & Interpolation
// =======================================================
function parseCssColorRgba(colStr) {
  if (!colStr) return [1, 1, 1, 1];
  if (Array.isArray(colStr)) {
    return [
      clampNum(Number(colStr[0] || 0) / (colStr[0] > 1 ? 255 : 1), 0, 1),
      clampNum(Number(colStr[1] || 0) / (colStr[1] > 1 ? 255 : 1), 0, 1),
      clampNum(Number(colStr[2] || 0) / (colStr[2] > 1 ? 255 : 1), 0, 1),
      colStr[3] !== undefined ? clampNum(Number(colStr[3]), 0, 1) : 1
    ];
  }
  const s = String(colStr).trim();
  const m = s.match(/rgba?\s*\(\s*([\d.]+)\s*,\s*([\d.]+)\s*,\s*([\d.]+)(?:\s*,\s*([\d.]+))?\s*\)/i);
  if (m) {
    return [
      clampNum(Number(m[1]) / 255, 0, 1),
      clampNum(Number(m[2]) / 255, 0, 1),
      clampNum(Number(m[3]) / 255, 0, 1),
      m[4] !== undefined ? clampNum(Number(m[4]), 0, 1) : 1
    ];
  }
  const clean = s.replace(/^#/, "");
  if (clean.length === 8 && /^[0-9a-fA-F]{8}$/.test(clean)) {
    return [
      parseInt(clean.slice(0, 2), 16) / 255,
      parseInt(clean.slice(2, 4), 16) / 255,
      parseInt(clean.slice(4, 6), 16) / 255,
      parseInt(clean.slice(6, 8), 16) / 255
    ];
  }
  const rgb = parseHexRGB(s, [255, 255, 255]);
  return [rgb[0] / 255, rgb[1] / 255, rgb[2] / 255, 1];
}

function srgbToLinear(c) {
  return c <= 0.04045 ? c / 12.92 : Math.pow((c + 0.055) / 1.055, 2.4);
}

function linearToSrgb(c) {
  const v = clampNum(c, 0, 1);
  return v <= 0.0031308 ? 12.92 * v : 1.055 * Math.pow(v, 1.0 / 2.4) - 0.055;
}

function rgbaToOklab(rgba) {
  const r = srgbToLinear(rgba[0]);
  const g = srgbToLinear(rgba[1]);
  const b = srgbToLinear(rgba[2]);
  const l = Math.cbrt(0.4122214708 * r + 0.5363325363 * g + 0.0514459929 * b);
  const m = Math.cbrt(0.2119034982 * r + 0.6806995451 * g + 0.1073969566 * b);
  const s = Math.cbrt(0.0883024619 * r + 0.2817188376 * g + 0.6299787005 * b);
  return [
    0.2104542553 * l + 0.7936177850 * m - 0.0040720468 * s,
    1.9779984951 * l - 2.4285922050 * m + 0.4505937099 * s,
    0.0259040371 * l + 0.7827717662 * m - 0.8086757660 * s,
    rgba[3]
  ];
}

function oklabToCss(L, a, b, alpha) {
  const l_ = L + 0.3963377774 * a + 0.2158037573 * b;
  const m_ = L - 0.1055613458 * a - 0.0638541728 * b;
  const s_ = L - 0.0894841775 * a - 1.2914855480 * b;
  const l = l_ * l_ * l_;
  const m = m_ * m_ * m_;
  const s = s_ * s_ * s_;
  const r = Math.round(clampNum(linearToSrgb(+4.0767416621 * l - 3.3077115913 * m + 0.2309699292 * s) * 255, 0, 255));
  const g = Math.round(clampNum(linearToSrgb(-1.2684380046 * l + 2.6097574011 * m - 0.3413193965 * s) * 255, 0, 255));
  const bl = Math.round(clampNum(linearToSrgb(-0.0041960863 * l - 0.7034186147 * m + 1.7076147010 * s) * 255, 0, 255));
  if (alpha !== undefined && alpha < 0.999) {
    return "rgba(" + r + "," + g + "," + bl + "," + (Math.round(clampNum(alpha, 0, 1) * 1000) / 1000) + ")";
  }
  const hx = (n) => n.toString(16).padStart(2, "0").toUpperCase();
  return "#" + hx(r) + hx(g) + hx(bl);
}

// =======================================================
// Remotion Easing Suite (`rm.Easing`)
// =======================================================
const RmEasing = Object.freeze({
  linear: (t) => t,
  quad: (t) => t * t,
  cubic: (t) => t * t * t,
  sin: (t) => 1 - Math.cos((t * Math.PI) / 2),
  exp: (t) => (t <= 0 ? 0 : Math.pow(2, 10 * (t - 1))),
  circle: (t) => 1 - Math.sqrt(1 - clampNum(t * t, 0, 1)),
  bezier: (x1, y1, x2, y2) => bezier(x1, y1, x2, y2),
  back: (s) => {
    const c1 = s !== undefined ? Number(s) : 1.70158;
    const c3 = c1 + 1;
    return (t) => c3 * t * t * t - c1 * t * t;
  },
  elastic: (bounciness) => {
    const b = Math.max(0.1, bounciness !== undefined ? Number(bounciness) : 1);
    const p = 0.3 / b;
    return (t) => {
      if (t <= 0) return 0;
      if (t >= 1) return 1;
      return -Math.pow(2, 10 * (t - 1)) * Math.sin(((t - 1 - p / 4) * (2 * Math.PI)) / p);
    };
  },
  bounce: (t) => {
    const n1 = 7.5625, d1 = 2.75;
    let u = t;
    if (u < 1 / d1) return n1 * u * u;
    if (u < 2 / d1) return n1 * (u -= 1.5 / d1) * u + 0.75;
    if (u < 2.5 / d1) return n1 * (u -= 2.25 / d1) * u + 0.9375;
    return n1 * (u -= 2.625 / d1) * u + 0.984375;
  },
  in: (easingFn) => (t) => easingFn(clampNum(t, 0, 1)),
  out: (easingFn) => (t) => 1 - easingFn(1 - clampNum(t, 0, 1)),
  inOut: (easingFn) => (t) => {
    const u = clampNum(t, 0, 1);
    return u < 0.5 ? easingFn(u * 2) / 2 : 1 - easingFn((1 - u) * 2) / 2;
  },
  apple: ease.apple,
  snap: ease.snap,
  whip: ease.whip,
  smooth: ease.smooth,
  ios: ease.ios,
  liquid: ease.liquid
});

// Alight Motion / Kinetic Mograph cubic-bezier standard curves (Addendum A)
const RM_EZ = Object.freeze({
  amTail: bezier(0.42, 0.0, 0.356, 1.0),
  amMid: bezier(0.42, 0.0, 0.439, 1.0),
  amSym: bezier(0.42, 0.0, 0.58, 1.0),
  amSmooth: bezier(0.42, 0.0, 0.498, 1.0),
  amOut: bezier(0.42, 0.0, 0.0, 1.0),
  whip: bezier(0.68, 0.0, 0.28, 1.0)
});

let __rmMeasureCtx = null;
function rmMeasureTextWidthCore(text, fontSpec) {
  const s = String(text === undefined || text === null ? "" : text);
  if (!s) return 0;
  if (!__rmMeasureCtx && typeof makeCanvas === "function") {
    try {
      const c = makeCanvas(16, 16);
      __rmMeasureCtx = c.getContext("2d");
    } catch (_e) {
      __rmMeasureCtx = null;
    }
  }
  if (__rmMeasureCtx && typeof __rmMeasureCtx.measureText === "function") {
    if (fontSpec) __rmMeasureCtx.font = String(fontSpec);
    return __rmMeasureCtx.measureText(s).width;
  }
  const pxMatch = String(fontSpec || "").match(/(\d+(?:\.\d+)?)px/);
  const px = pxMatch ? Number(pxMatch[1]) : 48;
  return s.length * px * 0.56;
}

// =======================================================
// SVG Path Parser & Sampler (`rm.evolvePath`, `rm.getPointAtLength`, `rm.getTangentAtLength`)
// =======================================================
const __svgSampleCache = new Map();

function parseAndSampleSvgPath(svgPathData) {
  const key = String(svgPathData || "").trim();
  if (!key) return { totalLength: 0, points: [[0, 0]], cumLengths: [0] };
  const cached = __svgSampleCache.get(key);
  if (cached) return cached;

  const tokens = key.match(/[a-zA-Z]|[-+]?(?:\d+\.?\d*|\.\d+)(?:e[-+]?\d+)?/g) || [];
  const pts = [];
  let cx = 0, cy = 0, sx = 0, sy = 0, prevCx = 0, prevCy = 0;
  let i = 0, cmd = "M";

  const pushPt = (x, y) => {
    if (!pts.length || Math.hypot(x - pts[pts.length - 1][0], y - pts[pts.length - 1][1]) > 0.05) {
      pts.push([x, y]);
    }
  };

  const sampleCubic = (x0, y0, x1, y1, x2, y2, x3, y3) => {
    const steps = 20;
    for (let s = 1; s <= steps; s++) {
      const u = s / steps, inv = 1 - u;
      const px = inv*inv*inv*x0 + 3*inv*inv*u*x1 + 3*inv*u*u*x2 + u*u*u*x3;
      const py = inv*inv*inv*y0 + 3*inv*inv*u*y1 + 3*inv*u*u*y2 + u*u*u*y3;
      pushPt(px, py);
    }
  };

  const sampleQuad = (x0, y0, x1, y1, x2, y2) => {
    const steps = 14;
    for (let s = 1; s <= steps; s++) {
      const u = s / steps, inv = 1 - u;
      const px = inv*inv*x0 + 2*inv*u*x1 + u*u*x2;
      const py = inv*inv*y0 + 2*inv*u*y1 + u*u*y2;
      pushPt(px, py);
    }
  };

  while (i < tokens.length) {
    const tk = tokens[i];
    if (/^[a-zA-Z]$/.test(tk)) {
      cmd = tk;
      i++;
      if (cmd === "Z" || cmd === "z") {
        pushPt(sx, sy);
        cx = sx; cy = sy;
      }
      continue;
    }
    const readNum = () => Number(tokens[i++] || 0);
    switch (cmd) {
      case "M": cx = readNum(); cy = readNum(); sx = cx; sy = cy; pushPt(cx, cy); cmd = "L"; break;
      case "m": cx += readNum(); cy += readNum(); sx = cx; sy = cy; pushPt(cx, cy); cmd = "l"; break;
      case "L": cx = readNum(); cy = readNum(); pushPt(cx, cy); break;
      case "l": cx += readNum(); cy += readNum(); pushPt(cx, cy); break;
      case "H": cx = readNum(); pushPt(cx, cy); break;
      case "h": cx += readNum(); pushPt(cx, cy); break;
      case "V": cy = readNum(); pushPt(cx, cy); break;
      case "v": cy += readNum(); pushPt(cx, cy); break;
      case "C": {
        const x1 = readNum(), y1 = readNum(), x2 = readNum(), y2 = readNum(), x3 = readNum(), y3 = readNum();
        sampleCubic(cx, cy, x1, y1, x2, y2, x3, y3);
        prevCx = x2; prevCy = y2; cx = x3; cy = y3;
        break;
      }
      case "c": {
        const x1 = cx + readNum(), y1 = cy + readNum(), x2 = cx + readNum(), y2 = cy + readNum(), x3 = cx + readNum(), y3 = cy + readNum();
        sampleCubic(cx, cy, x1, y1, x2, y2, x3, y3);
        prevCx = x2; prevCy = y2; cx = x3; cy = y3;
        break;
      }
      case "S": {
        const x1 = 2 * cx - prevCx, y1 = 2 * cy - prevCy;
        const x2 = readNum(), y2 = readNum(), x3 = readNum(), y3 = readNum();
        sampleCubic(cx, cy, x1, y1, x2, y2, x3, y3);
        prevCx = x2; prevCy = y2; cx = x3; cy = y3;
        break;
      }
      case "s": {
        const x1 = 2 * cx - prevCx, y1 = 2 * cy - prevCy;
        const x2 = cx + readNum(), y2 = cy + readNum(), x3 = cx + readNum(), y3 = cy + readNum();
        sampleCubic(cx, cy, x1, y1, x2, y2, x3, y3);
        prevCx = x2; prevCy = y2; cx = x3; cy = y3;
        break;
      }
      case "Q": {
        const x1 = readNum(), y1 = readNum(), x2 = readNum(), y2 = readNum();
        sampleQuad(cx, cy, x1, y1, x2, y2);
        prevCx = x1; prevCy = y1; cx = x2; cy = y2;
        break;
      }
      case "q": {
        const x1 = cx + readNum(), y1 = cy + readNum(), x2 = cx + readNum(), y2 = cy + readNum();
        sampleQuad(cx, cy, x1, y1, x2, y2);
        prevCx = x1; prevCy = y1; cx = x2; cy = y2;
        break;
      }
      default:
        i++;
        break;
    }
  }
  if (!pts.length) pts.push([0, 0]);
  const cum = [0];
  let total = 0;
  for (let k = 1; k < pts.length; k++) {
    total += Math.hypot(pts[k][0] - pts[k - 1][0], pts[k][1] - pts[k - 1][1]);
    cum.push(total);
  }
  const result = { totalLength: total, points: pts, cumLengths: cum };
  if (__svgSampleCache.size >= 64) {
    __svgSampleCache.delete(__svgSampleCache.keys().next().value);
  }
  __svgSampleCache.set(key, result);
  return result;
}

function samplePointAndTangent(svgPathData, lengthOrProgress, isNormalized) {
  const data = parseAndSampleSvgPath(svgPathData);
  const pts = data.points;
  const cum = data.cumLengths;
  const total = data.totalLength;
  if (pts.length < 2 || total <= 0.0001) {
    return { x: pts[0][0], y: pts[0][1], tx: 1, ty: 0, angle: 0, length: 0, totalLength: total };
  }
  const raw = Number(lengthOrProgress || 0);
  const targetLen = isNormalized
    ? clampNum(raw, 0, 1) * total
    : (raw <= 1.0 && raw >= 0.0 && total > 2.5 ? raw * total : clampNum(raw, 0, total));

  let idx = 0;
  while (idx < cum.length - 2 && cum[idx + 1] < targetLen) idx++;
  const l0 = cum[idx], l1 = cum[idx + 1];
  const segLen = Math.max(0.0001, l1 - l0);
  const u = clampNum((targetLen - l0) / segLen, 0, 1);
  const p0 = pts[idx], p1 = pts[idx + 1];
  const dx = p1[0] - p0[0], dy = p1[1] - p0[1];
  const dm = Math.hypot(dx, dy) || 1;
  return {
    x: lerpNum(p0[0], p1[0], u),
    y: lerpNum(p0[1], p1[1], u),
    tx: dx / dm,
    ty: dy / dm,
    angle: Math.atan2(dy, dx),
    length: targetLen,
    totalLength: total,
    progress: targetLen / total
  };
}

// =======================================================
// Factory for `rm` API per frame
// =======================================================
function makeRemotionApi(targetCtx, W, H, S, t, D, p, frame, fps, totalFrames, projectSeed, ui, fx) {
  // 1. rm.spring
  function rmSpring(opts) {
    const o = opts || {};
    const curFrame = o.frame !== undefined ? Number(o.frame) : frame;
    const curFps = Math.max(1, o.fps !== undefined ? Number(o.fps) : fps);
    const delay = Number(o.delay || 0);
    const from = o.from !== undefined ? Number(o.from) : 0;
    const to = o.to !== undefined ? Number(o.to) : 1;
    const cfg = typeof o.config === "string"
      ? (RM_SPRING_PRESETS[o.config] || RM_SPRING_PRESETS.apple)
      : (o.config || RM_SPRING_PRESETS.apple);

    let effectiveFrame = curFrame - delay;
    if (effectiveFrame <= 0) return o.reverse ? to : from;

    if (o.durationInFrames !== undefined && Number(o.durationInFrames) > 0) {
      const targetDurF = Math.max(1, Number(o.durationInFrames));
      // Remotion durationInFrames stretches the spring timeline so settling occurs at durationInFrames
      const naturalFrames = curFps * 0.65;
      effectiveFrame = (effectiveFrame / targetDurF) * naturalFrames;
    }

    let unit = spring({
      frame: effectiveFrame,
      fps: curFps,
      from: 0,
      to: 1,
      config: cfg
    });
    if (o.durationInFrames !== undefined && (curFrame - delay) >= Number(o.durationInFrames)) {
      unit = 1;
    }
    if (o.reverse) unit = 1 - unit;
    return from + (to - from) * unit;
  }

  // 2. rm.interpolate
  function rmInterpolate(input, inputRange, outputRange, opts) {
    if (!Array.isArray(inputRange) || !Array.isArray(outputRange) || inputRange.length < 2) return Number(input || 0);
    // Support color strings automatically if outputRange contains hex/rgb strings
    if (typeof outputRange[0] === "string") {
      return rmInterpolateColors(input, inputRange, outputRange);
    }
    const o = opts || {};
    const exL = o.extrapolateLeft || "extend";
    const exR = o.extrapolateRight || "extend";
    const easingFn = typeof o.easing === "function" ? o.easing : null;
    const x = Number(input);

    if (x < inputRange[0]) {
      if (exL === "identity") return x;
      if (exL === "clamp") return Number(outputRange[0]);
    }
    const lastIdx = inputRange.length - 1;
    if (x > inputRange[lastIdx]) {
      if (exR === "identity") return x;
      if (exR === "clamp") return Number(outputRange[lastIdx]);
    }

    let idx = 0;
    for (let i = 1; i < lastIdx; i++) {
      if (x >= inputRange[i]) idx = i;
    }
    const inMin = Number(inputRange[idx]);
    const inMax = Number(inputRange[idx + 1]);
    const outMin = Number(outputRange[idx]);
    const outMax = Number(outputRange[idx + 1]);
    const span = inMax - inMin;
    let u = Math.abs(span) < 1e-9 ? 0 : (x - inMin) / span;
    if (u < 0 && exL === "clamp") u = 0;
    if (u > 1 && exR === "clamp") u = 1;
    if (easingFn) {
      if (u >= 0 && u <= 1) u = easingFn(u);
      else if (u < 0) u = -easingFn(clampNum(-u, 0, 1));
      else u = 1 + easingFn(clampNum(u - 1, 0, 1));
    }
    return outMin + (outMax - outMin) * u;
  }

  // 3. rm.interpolateColors (OKLab perceptual color blending)
  function rmInterpolateColors(input, inputRange, colorArray) {
    if (!Array.isArray(inputRange) || !Array.isArray(colorArray) || inputRange.length < 2 || colorArray.length < 2) {
      return (Array.isArray(colorArray) && colorArray[0]) || "#FFFFFF";
    }
    const x = Number(input);
    if (x <= inputRange[0]) return String(colorArray[0]);
    const last = Math.min(inputRange.length, colorArray.length) - 1;
    if (x >= inputRange[last]) return String(colorArray[last]);

    let idx = 0;
    for (let i = 1; i < last; i++) {
      if (x >= inputRange[i]) idx = i;
    }
    const inMin = Number(inputRange[idx]);
    const inMax = Number(inputRange[idx + 1]);
    const u = clampNum((x - inMin) / Math.max(1e-6, inMax - inMin), 0, 1);
    const labA = rgbaToOklab(parseCssColorRgba(colorArray[idx]));
    const labB = rgbaToOklab(parseCssColorRgba(colorArray[idx + 1]));
    return oklabToCss(
      lerpNum(labA[0], labB[0], u),
      lerpNum(labA[1], labB[1], u),
      lerpNum(labA[2], labB[2], u),
      lerpNum(labA[3], labB[3], u)
    );
  }

  // 4. Transition Renderer (`fade`, `slide`, `wipe`, `iris`, `clockWipe`, `zoomBlur`, `filmBurn`, `lightLeak`)
  function renderTransition(c, type, progressVal, drawA, drawB, opts) {
    const ctxToUse = c || targetCtx;
    const o = opts || {};
    const u = clampNum(progressVal, 0, 1);
    const k = o.easing ? o.easing(u) : RmEasing.apple(u);
    const trType = String(type || "fade").trim().toLowerCase();

    if (u <= 0.001) { if (typeof drawA === "function") drawA(0); return; }
    if (u >= 0.999) { if (typeof drawB === "function") drawB(1); return; }

    switch (trType) {
      case "slide": {
        const dir = String(o.direction || "left").toLowerCase();
        const dx = dir === "right" ? W : (dir === "left" ? -W : 0);
        const dy = dir === "down" ? H : (dir === "up" ? -H : 0);
        ctxToUse.save();
        ctxToUse.translate(dx * k, dy * k);
        if (typeof drawA === "function") drawA(k);
        ctxToUse.restore();
        ctxToUse.save();
        ctxToUse.translate(-dx * (1 - k), -dy * (1 - k));
        if (typeof drawB === "function") drawB(k);
        ctxToUse.restore();
        break;
      }
      case "wipe": {
        if (typeof drawA === "function") drawA(k);
        const dir = String(o.direction || "left").toLowerCase();
        ctxToUse.save();
        ctxToUse.beginPath();
        if (dir === "right") ctxToUse.rect(0, 0, W * k, H);
        else if (dir === "down") ctxToUse.rect(0, 0, W, H * k);
        else if (dir === "up") ctxToUse.rect(0, H * (1 - k), W, H * k);
        else ctxToUse.rect(W * (1 - k), 0, W * k, H);
        ctxToUse.clip();
        if (typeof drawB === "function") drawB(k);
        ctxToUse.restore();
        break;
      }
      case "iris": {
        if (typeof drawA === "function") drawA(k);
        const cx = o.cx !== undefined ? o.cx : W * 0.5;
        const cy = o.cy !== undefined ? o.cy : H * 0.5;
        const maxR = Math.hypot(W, H) * 0.75;
        const r = Math.max(0.5, maxR * k);
        ctxToUse.save();
        ctxToUse.beginPath();
        ctxToUse.arc(cx, cy, r, 0, Math.PI * 2);
        ctxToUse.clip();
        if (typeof drawB === "function") drawB(k);
        ctxToUse.restore();
        if (o.ringColor !== false) {
          ctxToUse.save();
          ctxToUse.strokeStyle = o.ringColor || "rgba(255,255,255,0.45)";
          ctxToUse.lineWidth = 3 * S;
          ctxToUse.beginPath();
          ctxToUse.arc(cx, cy, r, 0, Math.PI * 2);
          ctxToUse.stroke();
          ctxToUse.restore();
        }
        break;
      }
      case "clockwipe":
      case "clock_wipe": {
        if (typeof drawA === "function") drawA(k);
        const cx = W * 0.5, cy = H * 0.5;
        const maxR = Math.hypot(W, H);
        const startAng = -Math.PI * 0.5;
        const endAng = startAng + k * Math.PI * 2;
        ctxToUse.save();
        ctxToUse.beginPath();
        ctxToUse.moveTo(cx, cy);
        ctxToUse.arc(cx, cy, maxR, startAng, endAng, false);
        ctxToUse.closePath();
        ctxToUse.clip();
        if (typeof drawB === "function") drawB(k);
        ctxToUse.restore();
        break;
      }
      case "zoomblur":
      case "zoom_blur": {
        // Anti-black-flash crossfade: old scene A stays opaque while gently zooming out,
        // new scene B fades in cleanly on top (zero background bleed / black dip).
        const sA = 1 + k * 0.14;
        ctxToUse.save();
        ctxToUse.translate(W * 0.5, H * 0.5);
        ctxToUse.scale(sA, sA);
        ctxToUse.translate(-W * 0.5, -H * 0.5);
        if (typeof drawA === "function") drawA(k);
        ctxToUse.restore();

        const sB = lerpNum(0.88, 1.0, k);
        ctxToUse.save();
        ctxToUse.globalAlpha *= k;
        ctxToUse.translate(W * 0.5, H * 0.5);
        ctxToUse.scale(sB, sB);
        ctxToUse.translate(-W * 0.5, -H * 0.5);
        if (typeof drawB === "function") drawB(k);
        ctxToUse.restore();
        break;
      }
      case "filmburn":
      case "film_burn":
      case "lightleak":
      case "light_leak": {
        ctxToUse.save();
        if (typeof drawA === "function") drawA(k);
        if (k > 0.01) {
          const bAlpha = clampNum((k - 0.15) / 0.7, 0, 1);
          if (bAlpha > 0) {
            ctxToUse.save();
            ctxToUse.globalAlpha *= bAlpha;
            if (typeof drawB === "function") drawB(k);
            ctxToUse.restore();
          }
        }
        const flash = Math.pow(Math.sin(u * Math.PI), 1.45);
        if (flash > 0.01) {
          const isLeak = trType.indexOf("leak") !== -1;
          const colCore = o.color || (isLeak ? "#FFB347" : "#FF6E42");
          const colOuter = isLeak ? "#FF4E88" : "#FF9E00";
          ctxToUse.save();
          ctxToUse.globalCompositeOperation = "source-over";
          const gx = W * (0.25 + 0.5 * u);
          const gy = H * (0.35 + 0.3 * Math.sin(u * Math.PI));
          const rad = Math.max(W, H) * (0.60 + 0.30 * flash);
          const g = ctxToUse.createRadialGradient(gx, gy, 0, gx, gy, rad);
          g.addColorStop(0, ui.rgba("#FFF4DF", flash * 0.52));
          g.addColorStop(0.38, ui.rgba(colCore, flash * 0.36));
          g.addColorStop(0.74, ui.rgba(colOuter, flash * 0.18));
          g.addColorStop(1, "rgba(0,0,0,0)");
          ctxToUse.fillStyle = g;
          ctxToUse.fillRect(0, 0, W, H);
          ctxToUse.restore();
        }
        ctxToUse.restore();
        break;
      }
      case "whippan":
      case "whip_pan": {
        const kw = ease.whip(u);
        const dir = String(o.direction || "left").toLowerCase();
        const sign = dir === "right" ? 1 : -1;
        ctxToUse.save();
        ctxToUse.translate(sign * W * kw * 0.42, 0);
        if (typeof drawA === "function") drawA(kw);
        ctxToUse.restore();

        const cutX = dir === "right" ? W * kw : W * (1 - kw);
        ctxToUse.save();
        ctxToUse.beginPath();
        if (dir === "right") ctxToUse.rect(0, 0, cutX + 2, H);
        else ctxToUse.rect(cutX, 0, W - cutX + 2, H);
        ctxToUse.clip();
        ctxToUse.translate(-sign * W * (1 - kw) * 0.42, 0);
        if (typeof drawB === "function") drawB(kw);
        ctxToUse.restore();

        const seamA = Math.sin(u * Math.PI);
        if (seamA > 0.02) {
          ctxToUse.save();
          ctxToUse.fillStyle = o.accentColor || ("rgba(255,255,255," + (seamA * 0.45).toFixed(3) + ")");
          ctxToUse.fillRect(cutX - 3 * S, 0, 6 * S, H);
          ctxToUse.restore();
        }
        break;
      }
      case "matchcutzoom":
      case "match_cut_zoom": {
        const kz = ease.whip(u);
        const sA = 1 + kz * 0.42;
        ctxToUse.save();
        ctxToUse.translate(W * 0.5, H * 0.5);
        ctxToUse.scale(sA, sA);
        ctxToUse.translate(-W * 0.5, -H * 0.5);
        if (typeof drawA === "function") drawA(kz);
        ctxToUse.restore();

        const bAlpha = clampNum((kz - 0.12) / 0.88, 0, 1);
        const sB = lerpNum(0.76, 1.0, bAlpha);
        ctxToUse.save();
        ctxToUse.globalAlpha *= bAlpha;
        ctxToUse.translate(W * 0.5, H * 0.5);
        ctxToUse.scale(sB, sB);
        ctxToUse.translate(-W * 0.5, -H * 0.5);
        if (typeof drawB === "function") drawB(bAlpha);
        ctxToUse.restore();
        break;
      }
      case "irisreveal":
      case "iris_reveal": {
        const ki = ease.apple(u);
        if (typeof drawA === "function") drawA(ki);
        const cx = o.cx !== undefined ? o.cx : W * 0.5;
        const cy = o.cy !== undefined ? o.cy : H * 0.5;
        const maxR = Math.hypot(W, H) * 0.82;
        const r = Math.max(0.5, maxR * ki);
        ctxToUse.save();
        ctxToUse.beginPath();
        ctxToUse.arc(cx, cy, r, 0, Math.PI * 2);
        ctxToUse.clip();
        if (typeof drawB === "function") drawB(ki);
        ctxToUse.restore();
        ctxToUse.save();
        ctxToUse.strokeStyle = o.ringColor || ("rgba(255,255,255," + ((1 - ki) * 0.65).toFixed(3) + ")");
        ctxToUse.lineWidth = Math.max(2, 4 * S);
        ctxToUse.beginPath();
        ctxToUse.arc(cx, cy, r, 0, Math.PI * 2);
        ctxToUse.stroke();
        ctxToUse.restore();
        break;
      }
      case "shutterflash":
      case "shutter_flash": {
        const ks = ease.snap(u);
        if (ks < 0.5) {
          if (typeof drawA === "function") drawA(ks * 2);
        } else {
          if (typeof drawB === "function") drawB((ks - 0.5) * 2);
        }
        const flash = Math.pow(Math.sin(u * Math.PI), 2.2);
        if (flash > 0.01) {
          ctxToUse.save();
          ctxToUse.fillStyle = o.flashColor || ("rgba(255,250,240," + (flash * 0.68).toFixed(3) + ")");
          ctxToUse.fillRect(0, 0, W, H);
          ctxToUse.restore();
        }
        break;
      }
      case "kineticsplit":
      case "kinetic_split": {
        const kk = ease.whip(u);
        if (typeof drawB === "function") drawB(kk);
        const vertical = String(o.axis || "horizontal").toLowerCase() === "vertical";
        if (vertical) {
          const halfW = W * 0.5 * (1 - kk);
          if (halfW > 1) {
            ctxToUse.save(); ctxToUse.beginPath(); ctxToUse.rect(0, 0, halfW, H); ctxToUse.clip(); if (typeof drawA === "function") drawA(kk); ctxToUse.restore();
            ctxToUse.save(); ctxToUse.beginPath(); ctxToUse.rect(W - halfW, 0, halfW, H); ctxToUse.clip(); if (typeof drawA === "function") drawA(kk); ctxToUse.restore();
            if (o.accentColor) {
              ctxToUse.fillStyle = o.accentColor;
              ctxToUse.fillRect(halfW - 2 * S, 0, 4 * S, H);
              ctxToUse.fillRect(W - halfW - 2 * S, 0, 4 * S, H);
            }
          }
        } else {
          const halfH = H * 0.5 * (1 - kk);
          if (halfH > 1) {
            ctxToUse.save(); ctxToUse.beginPath(); ctxToUse.rect(0, 0, W, halfH); ctxToUse.clip(); if (typeof drawA === "function") drawA(kk); ctxToUse.restore();
            ctxToUse.save(); ctxToUse.beginPath(); ctxToUse.rect(0, H - halfH, W, halfH); ctxToUse.clip(); if (typeof drawA === "function") drawA(kk); ctxToUse.restore();
            if (o.accentColor) {
              ctxToUse.fillStyle = o.accentColor;
              ctxToUse.fillRect(0, halfH - 2 * S, W, 4 * S);
              ctxToUse.fillRect(0, H - halfH - 2 * S, W, 4 * S);
            }
          }
        }
        break;
      }
      case "fade":
      default: {
        // Anti-black-flash crossfade (Addendum B): Scene A remains 100% opaque with subtle
        // scale(1 + k * 0.04) while Scene B fades in over top.
        const sA = 1 + k * 0.04;
        ctxToUse.save();
        ctxToUse.translate(W * 0.5, H * 0.5);
        ctxToUse.scale(sA, sA);
        ctxToUse.translate(-W * 0.5, -H * 0.5);
        if (typeof drawA === "function") drawA(k);
        ctxToUse.restore();

        ctxToUse.save();
        ctxToUse.globalAlpha *= k;
        if (typeof drawB === "function") drawB(k);
        ctxToUse.restore();
        break;
      }
    }
  }

  // 5. Scene Orchestrators: rm.sequence, rm.series, rm.transitionSeries
  function rmSequence(arg0, arg1, arg2) {
    let fromF = 0, durF = totalFrames, renderFn = null, name = "";
    if (arg0 && typeof arg0 === "object") {
      fromF = arg0.from !== undefined ? Number(arg0.from) : Math.round(Number(arg0.fromSeconds || 0) * fps);
      durF = arg0.durationInFrames !== undefined
        ? Number(arg0.durationInFrames)
        : (arg0.durationInSeconds !== undefined ? Math.round(Number(arg0.durationInSeconds) * fps) : (totalFrames - fromF));
      renderFn = arg0.render || arg0.draw || arg1;
      name = arg0.name || arg0.label || "";
    } else {
      fromF = Number(arg0 || 0);
      durF = Number(arg1 || (totalFrames - fromF));
      renderFn = arg2;
    }
    const localFrame = frame - fromF;
    const active = localFrame >= 0 && localFrame < durF;
    const progress = clampNum(localFrame / Math.max(1, durF - 1), 0, 1);
    const state = {
      active,
      localFrame: clampNum(localFrame, 0, Math.max(0, durF - 1)),
      durationInFrames: Math.max(1, durF),
      progress,
      localTime: clampNum(localFrame, 0, Math.max(0, durF)) / fps,
      inProgress: clampNum(localFrame / Math.max(1, Math.min(18, durF * 0.2)), 0, 1),
      outProgress: clampNum((durF - 1 - localFrame) / Math.max(1, Math.min(18, durF * 0.2)), 0, 1),
      name
    };
    if (active && typeof renderFn === "function") {
      targetCtx.save();
      renderFn(state);
      targetCtx.restore();
    }
    return state;
  }

  function resolveSceneDurationFrames(sc, fallbackFrames) {
    if (!sc) return fallbackFrames;
    if (sc.durationInFrames !== undefined) return Math.max(1, Math.round(Number(sc.durationInFrames)));
    if (sc.durationInSeconds !== undefined) return Math.max(1, Math.round(Number(sc.durationInSeconds) * fps));
    if (sc.duration !== undefined) {
      const d = Number(sc.duration);
      return Math.max(1, d <= 180 ? Math.round(d * fps) : Math.round(d));
    }
    if (sc.sec !== undefined) return Math.max(1, Math.round(Number(sc.sec) * fps));
    return Math.max(1, fallbackFrames);
  }

  function makeSceneContext(sc, index, startF, durF, localF) {
    const lf = clampNum(localF, 0, Math.max(0, durF - 1));
    const prog = clampNum(lf / Math.max(1, durF - 1), 0, 1);
    return {
      ctx: targetCtx,
      W,
      H,
      S,
      index,
      id: sc.id || ("scene_" + (index + 1)),
      name: sc.name || sc.label || sc.title || ("Scene " + (index + 1)),
      fromFrame: startF,
      localFrame: lf,
      durationInFrames: durF,
      progress: prog,
      p: prog,
      localTime: lf / fps,
      t: lf / fps,
      fps,
      inProgress: rmSpring({ frame: lf, fps, config: RM_SPRING_PRESETS.apple }),
      outProgress: clampNum((durF - 1 - lf) / Math.max(1, Math.min(fps * 0.5, durF * 0.25)), 0, 1)
    };
  }

  function rmSeries(scenesArray) {
    if (!Array.isArray(scenesArray) || !scenesArray.length) return null;
    const defaultDur = Math.max(1, Math.floor(totalFrames / scenesArray.length));
    let cursor = 0;
    for (let i = 0; i < scenesArray.length; i++) {
      const sc = scenesArray[i];
      if (!sc) continue;
      let durF = resolveSceneDurationFrames(sc, defaultDur);
      if (i === scenesArray.length - 1 && cursor + durF < totalFrames && sc.durationInFrames === undefined && sc.durationInSeconds === undefined && sc.duration === undefined) {
        durF = totalFrames - cursor;
      }
      if (frame >= cursor && (frame < cursor + durF || i === scenesArray.length - 1)) {
        const ctxObj = makeSceneContext(sc, i, cursor, durF, frame - cursor);
        const fn = sc.render || sc.draw || sc.component || sc.fn;
        if (typeof fn === "function") {
          targetCtx.save();
          fn(ctxObj);
          targetCtx.restore();
        }
        return ctxObj;
      }
      cursor += durF;
    }
    return null;
  }

  function rmTransitionSeries(scenesArray, opts) {
    if (!Array.isArray(scenesArray) || !scenesArray.length) return null;
    const o = opts || {};
    const defaultTransitionType = o.transition || o.type || "fade";
    const defaultTransitionFrames = o.transitionFrames !== undefined
      ? Math.max(1, Math.round(Number(o.transitionFrames)))
      : Math.max(4, Math.round(Number(o.transitionSeconds || 0.45) * fps));

    const defaultDur = Math.max(1, Math.floor((totalFrames + defaultTransitionFrames * Math.max(0, scenesArray.length - 1)) / scenesArray.length));
    const layouts = [];
    let cursor = 0;
    for (let i = 0; i < scenesArray.length; i++) {
      const sc = scenesArray[i] || {};
      const durF = resolveSceneDurationFrames(sc, defaultDur);
      const trFrames = i < scenesArray.length - 1
        ? Math.min(
            Math.floor(durF * 0.48),
            sc.transitionFrames !== undefined
              ? Math.max(1, Math.round(Number(sc.transitionFrames)))
              : (sc.transitionSeconds !== undefined ? Math.max(1, Math.round(Number(sc.transitionSeconds) * fps)) : defaultTransitionFrames)
          )
        : 0;
      const trType = sc.transition || defaultTransitionType;
      const trOpts = sc.transitionOpts || o.transitionOpts || {};
      layouts.push({ sc, index: i, startF: cursor, durF, endF: cursor + durF, trFrames, trType, trOpts });
      cursor += durF - trFrames;
    }

    // Check if current frame sits inside an overlap transition window between scene i and scene i+1
    for (let i = 0; i < layouts.length - 1; i++) {
      const A = layouts[i];
      const B = layouts[i + 1];
      if (A.trFrames > 0 && frame >= B.startF && frame < A.endF) {
        const trProgress = clampNum((frame - B.startF) / Math.max(1, A.trFrames), 0, 1);
        const ctxA = makeSceneContext(A.sc, A.index, A.startF, A.durF, frame - A.startF);
        const ctxB = makeSceneContext(B.sc, B.index, B.startF, B.durF, frame - B.startF);
        const fnA = A.sc.render || A.sc.draw || A.sc.fn;
        const fnB = B.sc.render || B.sc.draw || B.sc.fn;
        renderTransition(
          targetCtx,
          A.trType,
          trProgress,
          () => { if (typeof fnA === "function") { targetCtx.save(); fnA(ctxA); targetCtx.restore(); } },
          () => { if (typeof fnB === "function") { targetCtx.save(); fnB(ctxB); targetCtx.restore(); } },
          A.trOpts
        );
        return ctxB;
      }
    }

    // Otherwise render active single scene
    for (let i = 0; i < layouts.length; i++) {
      const L = layouts[i];
      if (frame >= L.startF && (frame < L.endF || i === layouts.length - 1)) {
        const ctxObj = makeSceneContext(L.sc, L.index, L.startF, L.durF, frame - L.startF);
        const fn = L.sc.render || L.sc.draw || L.sc.fn;
        if (typeof fn === "function") {
          targetCtx.save();
          fn(ctxObj);
          targetCtx.restore();
        }
        return ctxObj;
      }
    }
    return null;
  }

  // 6. SVG Paths & Shapes (`rm.evolvePath`, `rm.getPointAtLength`, `rm.getTangentAtLength`, shapes)
  function rmEvolvePath(arg0, arg1, arg2, arg3) {
    // Support both (progress, svgPathData, ctx?, opts?) and (ctx, ptsOrSvgPath, progress, opts?)
    let progressVal = arg0;
    let svgPathData = arg1;
    let drawCtxOrOpts = arg2;
    let maybeOpts = arg3;
    if (arg0 && typeof arg0.beginPath === "function") {
      drawCtxOrOpts = arg0;
      svgPathData = arg1;
      progressVal = arg2;
      maybeOpts = arg3;
    }
    const pClamped = clampNum(progressVal, 0, 1);
    let data;
    if (Array.isArray(svgPathData)) {
      const pts = svgPathData.map((pt) => Array.isArray(pt) ? [Number(pt[0] || 0), Number(pt[1] || 0)] : [Number(pt.x || 0), Number(pt.y || 0)]);
      const cum = [0];
      let total = 0;
      for (let i = 1; i < pts.length; i++) {
        total += Math.hypot(pts[i][0] - pts[i - 1][0], pts[i][1] - pts[i - 1][1]);
        cum.push(total);
      }
      data = { totalLength: total, points: pts.length ? pts : [[0, 0]], cumLengths: cum };
    } else {
      data = parseAndSampleSvgPath(svgPathData);
    }
    const len = Math.max(0.001, data.totalLength);
    const drawn = len * pClamped;
    const dashArray = drawn + " " + (len + 16);
    const tip = Array.isArray(svgPathData)
      ? {
          x: data.points[Math.min(data.points.length - 1, Math.floor(pClamped * (data.points.length - 1)))][0],
          y: data.points[Math.min(data.points.length - 1, Math.floor(pClamped * (data.points.length - 1)))][1],
          tx: 1,
          ty: 0,
          angle: 0
        }
      : samplePointAndTangent(svgPathData, pClamped, true);

    const drawFn = (c, opts) => {
      const ctxToUse = c || targetCtx;
      const o = opts || {};
      const pts = data.points;
      if (pts.length < 2 || pClamped <= 0.001) return tip;
      ctxToUse.save();
      if (o.x || o.y) ctxToUse.translate(o.x || 0, o.y || 0);
      if (o.scale && o.scale !== 1) ctxToUse.scale(o.scale, o.scale);
      ctxToUse.strokeStyle = o.stroke || o.color || "#FFFFFF";
      ctxToUse.lineWidth = o.lineWidth || o.width || (3.5 * S);
      ctxToUse.lineCap = o.lineCap || "round";
      ctxToUse.lineJoin = o.lineJoin || "round";
      if (typeof Path2D !== "undefined" && typeof svgPathData === "string") {
        const p2d = new Path2D(svgPathData);
        if (o.fill && pClamped > 0.85) {
          ctxToUse.save();
          ctxToUse.globalAlpha *= clampNum((pClamped - 0.85) / 0.15, 0, 1);
          ctxToUse.fillStyle = o.fill;
          ctxToUse.fill(p2d);
          ctxToUse.restore();
        }
        ctxToUse.setLineDash([drawn, len + 20]);
        ctxToUse.stroke(p2d);
      } else {
        ui.drawTrimPath(ctxToUse, pts, pClamped, { color: o.stroke || o.color || "#FFFFFF", width: o.lineWidth || o.width || (3.5 * S) });
      }
      ctxToUse.restore();
      return tip;
    };

    if (drawCtxOrOpts && typeof drawCtxOrOpts.beginPath === "function") {
      drawFn(drawCtxOrOpts, maybeOpts);
    }

    return {
      strokeDasharray: dashArray,
      strokeDashoffset: 0,
      length: len,
      drawnLength: drawn,
      point: { x: tip.x, y: tip.y },
      tangent: { x: tip.tx, y: tip.ty, angle: tip.angle },
      draw: drawFn
    };
  }

  function rmGetLength(svgPathData) {
    return parseAndSampleSvgPath(svgPathData).totalLength;
  }

  function rmGetPointAtLength(svgPathData, lengthOrProgress) {
    const s = samplePointAndTangent(svgPathData, lengthOrProgress, false);
    return { x: s.x, y: s.y, length: s.length, totalLength: s.totalLength, progress: s.progress };
  }

  function rmGetTangentAtLength(svgPathData, lengthOrProgress) {
    const s = samplePointAndTangent(svgPathData, lengthOrProgress, false);
    return { x: s.tx, y: s.ty, angle: s.angle };
  }

  function drawSquircle(c, x, y, w, h, radius, opts) {
    const ctxToUse = c || targetCtx;
    const o = opts || {};
    const r = Math.min(radius !== undefined ? radius : Math.min(w, h) * 0.26, w * 0.5, h * 0.5);
    const k = clampNum(o.smoothing !== undefined ? o.smoothing : 0.88, 0.55, 1.0);
    ctxToUse.save();
    ctxToUse.beginPath();
    ctxToUse.moveTo(x + r, y);
    ctxToUse.lineTo(x + w - r, y);
    ctxToUse.bezierCurveTo(x + w - r * (1 - k), y, x + w, y + r * (1 - k), x + w, y + r);
    ctxToUse.lineTo(x + w, y + h - r);
    ctxToUse.bezierCurveTo(x + w, y + h - r * (1 - k), x + w - r * (1 - k), y + h, x + w - r, y + h);
    ctxToUse.lineTo(x + r, y + h);
    ctxToUse.bezierCurveTo(x + r * (1 - k), y + h, x, y + h - r * (1 - k), x, y + h - r);
    ctxToUse.lineTo(x, y + r);
    ctxToUse.bezierCurveTo(x, y + r * (1 - k), x + r * (1 - k), y, x + r, y);
    ctxToUse.closePath();
    if (o.fill) { ctxToUse.fillStyle = o.fill; ctxToUse.fill(); }
    if (o.stroke) { ctxToUse.strokeStyle = o.stroke; ctxToUse.lineWidth = o.lineWidth || (2 * S); ctxToUse.stroke(); }
    ctxToUse.restore();
  }

  function drawOrganicBlob(c, cx, cy, radius, tOrOpts, maybeOpts) {
    const ctxToUse = c || targetCtx;
    const explicitTime = typeof tOrOpts === "number" ? tOrOpts : t;
    const o = (typeof tOrOpts === "number" ? maybeOpts : tOrOpts) || {};
    const ptsCount = clampNum(o.points || 12, 6, 32);
    const amp = (o.irregularity !== undefined ? o.irregularity : 0.18) * radius;
    const speed = o.speed !== undefined ? o.speed : 0.65;
    const seedStr = o.seed || "blob";
    const perm = getSimplexPerm(rmHashSeed(projectSeed, seedStr));
    const pts = [];
    for (let i = 0; i < ptsCount; i++) {
      const ang = (i / ptsCount) * Math.PI * 2;
      const n = simplex2D(perm, Math.cos(ang) * 1.3 + explicitTime * speed, Math.sin(ang) * 1.3 + explicitTime * speed);
      const r = Math.max(2, radius + n * amp);
      pts.push([cx + Math.cos(ang) * r, cy + Math.sin(ang) * r]);
    }
    ctxToUse.save();
    ctxToUse.beginPath();
    const len = pts.length;
    const mid0 = [(pts[len - 1][0] + pts[0][0]) * 0.5, (pts[len - 1][1] + pts[0][1]) * 0.5];
    ctxToUse.moveTo(mid0[0], mid0[1]);
    for (let i = 0; i < len; i++) {
      const next = pts[(i + 1) % len];
      const mid = [(pts[i][0] + next[0]) * 0.5, (pts[i][1] + next[1]) * 0.5];
      ctxToUse.quadraticCurveTo(pts[i][0], pts[i][1], mid[0], mid[1]);
    }
    ctxToUse.closePath();
    if (o.fill !== false) { ctxToUse.fillStyle = o.fill || o.color || "#7AC8FF"; ctxToUse.fill(); }
    if (o.stroke) { ctxToUse.strokeStyle = o.stroke; ctxToUse.lineWidth = o.lineWidth || (2 * S); ctxToUse.stroke(); }
    ctxToUse.restore();
  }

  function drawRingProgress(c, cx, cy, radius, progressVal, opts) {
    const ctxToUse = c || targetCtx;
    const o = opts || {};
    ui.drawRing(
      ctxToUse,
      cx,
      cy,
      Math.max(1, radius),
      clampNum(progressVal, 0, 1),
      o.color || "#7AC8FF",
      o.label !== undefined ? o.label : "",
      o.trackColor || "rgba(255,255,255,0.12)",
      o.textColor || "#FFFFFF",
      o.lineWidth || (8 * S)
    );
  }

  function drawRibbon(c, points, progressVal, opts) {
    const ctxToUse = c || targetCtx;
    const o = opts || {};
    return ui.drawTrimPath(ctxToUse, points, clampNum(progressVal === undefined ? 1 : progressVal, 0, 1), {
      color: o.color || "#7AC8FF",
      width: o.width || (6 * S),
      arrow: !!o.arrow,
      dot: o.dot !== false
    });
  }

  // 7. Deterministic Simplex Noise (`rm.noise2D`, `rm.noise3D`)
  function rmNoise2D(seedOrX, xOrY, maybeY) {
    if (maybeY === undefined) {
      const perm = getSimplexPerm(rmHashSeed(projectSeed, "default2d"));
      return simplex2D(perm, Number(seedOrX || 0), Number(xOrY || 0));
    }
    const perm = getSimplexPerm(rmHashSeed(projectSeed, seedOrX));
    return simplex2D(perm, Number(xOrY || 0), Number(maybeY || 0));
  }

  function rmNoise3D(seedOrX, xOrY, yOrZ, maybeZ) {
    if (maybeZ === undefined) {
      const perm = getSimplexPerm(rmHashSeed(projectSeed, "default3d"));
      return simplex3D(perm, Number(seedOrX || 0), Number(xOrY || 0), Number(yOrZ || 0));
    }
    const perm = getSimplexPerm(rmHashSeed(projectSeed, seedOrX));
    return simplex3D(perm, Number(xOrY || 0), Number(yOrZ || 0), Number(maybeZ || 0));
  }

  // 8. Smart Typography Layout (`rm.fitText`, `rm.wrapText`, `rm.drawKineticText`)
  function rmFitText(arg0, arg1, arg2, arg3, arg4) {
    let c = targetCtx, text = "", withinWidth = W * 0.84, maxFontSize = 96 * S, minFontSize = 18 * S, weight = "800", family = "'Plus Jakarta Sans', sans-serif";
    if (arg0 && typeof arg0 === "object" && typeof arg0.measureText !== "function") {
      c = arg0.ctx || targetCtx;
      text = String(arg0.text || "");
      withinWidth = Number(arg0.withinWidth || arg0.maxWidth || (W * 0.84));
      maxFontSize = Number(arg0.maxFontSize || arg0.fontSize || (96 * S));
      minFontSize = Number(arg0.minFontSize || (18 * S));
      weight = String(arg0.fontWeight || arg0.weight || "800");
      family = String(arg0.fontFamily || arg0.font || "'Plus Jakarta Sans', sans-serif");
    } else {
      if (arg0 && typeof arg0.measureText === "function") {
        c = arg0; text = String(arg1 || ""); withinWidth = Number(arg2 || (W * 0.84)); maxFontSize = Number(arg3 || (88 * S)); family = String(arg4 || "'Plus Jakarta Sans', sans-serif");
      } else {
        text = String(arg0 || ""); withinWidth = Number(arg1 || (W * 0.84)); maxFontSize = Number(arg2 || (88 * S));
      }
    }
    let fSize = Math.round(maxFontSize);
    const minF = Math.round(minFontSize);
    c.save();
    while (fSize > minF) {
      c.font = weight + " " + fSize + "px " + family;
      if (c.measureText(text).width <= withinWidth) break;
      fSize = Math.max(minF, Math.floor(fSize * 0.94));
    }
    c.font = weight + " " + fSize + "px " + family;
    const width = c.measureText(text).width;
    c.restore();
    return { fontSize: fSize, width, font: weight + " " + fSize + "px " + family };
  }

  function rmWrapText(c, text, maxW, opts) {
    const ctxToUse = (c && typeof c.measureText === "function") ? c : targetCtx;
    const str = (c && typeof c.measureText === "function") ? text : c;
    const mw = (c && typeof c.measureText === "function") ? maxW : text;
    const o = ((c && typeof c.measureText === "function") ? opts : maxW) || {};
    ctxToUse.save();
    if (o.font || o.size) {
      const fSize = Math.round(o.size || 36 * S);
      const weight = o.weight || "700";
      const fam = o.font || "'Plus Jakarta Sans', sans-serif";
      ctxToUse.font = weight + " " + fSize + "px " + fam;
    }
    const lines = ui.wrapText(ctxToUse, str, mw || (W * 0.84));
    ctxToUse.restore();
    return lines;
  }

  function rmDrawKineticText(c, text, x, y, maxWOrOpts, maybeOpts) {
    const ctxToUse = (c && typeof c.measureText === "function") ? c : targetCtx;
    const isFiveArg = maxWOrOpts && typeof maxWOrOpts === "object";
    const o = (isFiveArg ? maxWOrOpts : maybeOpts) || {};
    const maxW = isFiveArg ? (o.maxWidth || o.maxW || 0) : Number(maxWOrOpts || 0);
    const str = String(text || "").trim();
    if (!str) return 0;

    if (typeof __studioLayerState !== "undefined") __studioLayerState.markHud();
    // Safe Zone guard: keep text inside horizontal & vertical safe bounds unless disabled
    const safePadX = o.safeZone !== false ? Math.min(W, H) * 0.055 : 0;
    const safeMaxW = Math.min(maxW || (W - safePadX * 2), W - safePadX * 2);
    const weight = (o.italic ? "italic " : "") + (o.weight || "800");
    const family = o.font || "'Plus Jakarta Sans', sans-serif";
    const baseSize = Math.round(o.size || 68 * S);
    const mode = String(o.mode || "word_stagger").toLowerCase().replace(/[-_]/g, "");
    const curFrame = o.frame !== undefined ? Number(o.frame) : frame;
    const delayF = Number(o.delayFrames || o.startFrame || 0);
    const col = o.color || "#FFFFFF";
    const align = o.align || "left";

    ctxToUse.save();
    ctxToUse.globalCompositeOperation = "source-over";
    ctxToUse.font = weight + " " + baseSize + "px " + family;
    const lines = ui.wrapText(ctxToUse, str, safeMaxW);
    const lineH = baseSize * (o.lineHeight || 1.2);
    ctxToUse.textBaseline = "top";
    ctxToUse.textAlign = "left";

    if (mode === "highlightsweep" || mode === "highlight") {
      const prog = o.progress !== undefined
        ? clampNum(o.progress, 0, 1)
        : rmSpring({ frame: curFrame - delayF, fps, config: RM_SPRING_PRESETS.snappy });
      for (let li = 0; li < lines.length; li++) {
        fx.text.highlightSweep(
          ctxToUse,
          lines[li],
          x,
          y + li * lineH,
          baseSize,
          o.highlightColor || "#7AC8FF",
          col,
          clampNum(prog - li * 0.12, 0, 1),
          align
        );
      }
      ctxToUse.restore();
      return lines.length * lineH;
    }

    if (mode === "charwave" || mode === "wave") {
      const inSp = rmSpring({ frame: curFrame - delayF, fps, config: RM_SPRING_PRESETS.apple });
      for (let li = 0; li < lines.length; li++) {
        const line = lines[li];
        const lw = ctxToUse.measureText(line).width;
        let cx = align === "center" ? x - lw * 0.5 : (align === "right" ? x - lw : x);
        const ly = y + li * lineH;
        for (let ci = 0; ci < line.length; ci++) {
          const ch = line[ci];
          const wave = Math.sin(t * (o.speed || 4.2) + ci * 0.42) * (o.amp || (7 * S)) * inSp;
          ctxToUse.fillStyle = col;
          ctxToUse.globalAlpha = clampNum(inSp, 0, 1);
          ctxToUse.fillText(ch, cx, ly + (1 - inSp) * baseSize * 0.45 + wave);
          cx += ctxToUse.measureText(ch).width;
        }
      }
      ctxToUse.restore();
      return lines.length * lineH;
    }

    if (mode === "maskreveal" || mode === "mask") {
      for (let li = 0; li < lines.length; li++) {
        const sp = rmSpring({ frame: curFrame - delayF - li * 4, fps, config: RM_SPRING_PRESETS.apple });
        const line = lines[li];
        const lw = ctxToUse.measureText(line).width;
        const sx = align === "center" ? x - lw * 0.5 : (align === "right" ? x - lw : x);
        const ly = y + li * lineH;
        ctxToUse.save();
        ctxToUse.beginPath();
        ctxToUse.rect(sx - 12 * S, ly - baseSize * 0.15, lw + 24 * S, lineH * 1.15);
        ctxToUse.clip();
        ctxToUse.fillStyle = col;
        ctxToUse.globalAlpha = clampNum(sp, 0, 1);
        ctxToUse.fillText(line, sx, ly + (1 - sp) * lineH * 0.95);
        ctxToUse.restore();
      }
      ctxToUse.restore();
      return lines.length * lineH;
    }

    // Default: word_stagger
    const spW = ctxToUse.measureText(" ").width;
    let wordIdx = 0;
    for (let li = 0; li < lines.length; li++) {
      const words = lines[li].split(/\s+/).filter(Boolean);
      const lw = ctxToUse.measureText(lines[li]).width;
      let cx = align === "center" ? x - lw * 0.5 : (align === "right" ? x - lw : x);
      const ly = y + li * lineH;
      for (let wi = 0; wi < words.length; wi++) {
        const wStr = words[wi];
        const sp = rmSpring({
          frame: curFrame - delayF - wordIdx * Math.max(2, Math.round(fps * 0.055)),
          fps,
          config: o.springConfig || RM_SPRING_PRESETS.snappy
        });
        if (sp > 0.01) {
          ctxToUse.save();
          ctxToUse.fillStyle = col;
          ctxToUse.globalAlpha = clampNum(sp * 1.2, 0, 1);
          ctxToUse.fillText(wStr, cx, ly + (1 - sp) * baseSize * 0.52);
          ctxToUse.restore();
        }
        cx += ctxToUse.measureText(wStr).width + spW;
        wordIdx++;
      }
    }
    ctxToUse.restore();
    return lines.length * lineH;
  }

  // 9. Kinetic Mograph Master Engine (Addendum A & C)
  // Additive overlapping physics (`rm.EZ`, `rm.add`, `rm.evalCamChain`) + precision HUD primitives
  function rmAdd(fVal, startF, endF, delta, easingFn) {
    const fn = typeof easingFn === "function"
      ? easingFn
      : (typeof easingFn === "string" && RM_EZ[easingFn] ? RM_EZ[easingFn] : RM_EZ.amMid);
    const span = Math.max(0.0001, Number(endF) - Number(startF));
    const u = clampNum((Number(fVal) - Number(startF)) / span, 0, 1);
    return Number(delta || 0) * fn(u);
  }

  function rmEvalCamChain(fVal, moves, base) {
    const b = base || {};
    const list = Array.isArray(moves) ? moves : [];
    const curF = fVal !== undefined ? Number(fVal) : frame;

    const evalAt = (fv) => {
      let x = Number(b.x || 0);
      let y = Number(b.y || 0);
      let z = b.z !== undefined ? Number(b.z) : 0;
      let s = b.s !== undefined ? Number(b.s) : 1;
      let r = Number(b.r || 0);
      for (let i = 0; i < list.length; i++) {
        const m = list[i];
        if (!m) continue;
        const start = m.s !== undefined ? m.s : (m.start || 0);
        const end = m.e !== undefined ? m.e : (m.end !== undefined ? m.end : start + 1);
        const ez = m.ez || RM_EZ.amMid;
        if (m.dx) x += rmAdd(fv, start, end, m.dx, ez);
        if (m.dy) y += rmAdd(fv, start, end, m.dy, ez);
        if (m.dz) z += rmAdd(fv, start, end, m.dz, ez);
        if (m.ds) s += rmAdd(fv, start, end, m.ds, ez);
        if (m.dr) r += rmAdd(fv, start, end, m.dr, ez);
      }
      return { x, y, z, s, r };
    };

    const cur = evalAt(curF);
    const df = 0.25;
    const prev = evalAt(curF - df);
    const next = evalAt(curF + df);
    const vx = (next.x - prev.x) / (2 * df);
    const vy = (next.y - prev.y) / (2 * df);
    const vz = (next.z - prev.z) / (2 * df);
    const speed = Math.hypot(vx, vy, vz);
    return { x: cur.x, y: cur.y, z: cur.z, s: cur.s, r: cur.r, vx, vy, speed };
  }

  function rmMeasureTextWidth(text, fontSpec) {
    return rmMeasureTextWidthCore(text, fontSpec);
  }

  function rmDrawKineticRow(c, wordsOrOpts, maybeOpts) {
    const isCtx = c && typeof c.fillText === "function";
    const ctxToUse = isCtx ? c : targetCtx;
    const words = isCtx ? (Array.isArray(wordsOrOpts) ? wordsOrOpts : String(wordsOrOpts || "").split(/\s+/).filter(Boolean)) : (Array.isArray(c) ? c : []);
    const o = (isCtx ? maybeOpts : wordsOrOpts) || {};
    if (!words.length) return { x: W * 0.5, y: H * 0.5, w: 0, h: 0 };

    if (typeof __studioLayerState !== "undefined") __studioLayerState.markHud();
    const curF = o.frame !== undefined ? Number(o.frame) : (o.f !== undefined ? Number(o.f) : frame);
    const startFrame = Number(o.startFrame || 0);
    const stagger = Number(o.stagger !== undefined ? o.stagger : 7);
    const dur = Math.max(1, Number(o.dur !== undefined ? o.dur : 16));
    const y = o.y !== undefined ? Number(o.y) : H * 0.5;
    const centerX = o.centerX !== undefined ? Number(o.centerX) : W * 0.5;
    const maxWidth = o.maxWidth !== undefined ? Number(o.maxWidth) : W * 0.88;
    const fontWeight = String(o.fontWeight || o.weight || 800);
    const fontFamily = String(o.fontFamily || o.font || "'Plus Jakarta Sans', sans-serif");
    let fontSize = Math.round(Number(o.fontSize || o.size || (68 * S)));
    const gapBase = Number(o.gap !== undefined ? o.gap : (fontSize * 0.28));
    const color = o.color || "#F2EFE6";
    const accentColor = o.accentColor || null;
    const accentIndices = Array.isArray(o.accentIndices) ? o.accentIndices : [];
    const ez = typeof o.easing === "function" ? o.easing : RM_EZ.amOut;

    // Auto-fit entire row inside maxWidth
    let fontSpec = fontWeight + " " + fontSize + "px " + fontFamily;
    let widths = words.map((w) => rmMeasureTextWidthCore(w, fontSpec));
    let fullRowW = widths.reduce((a, b) => a + b, 0) + gapBase * Math.max(0, words.length - 1);
    if (fullRowW > maxWidth && fullRowW > 1) {
      const shrink = clampNum(maxWidth / fullRowW, 0.45, 1);
      fontSize = Math.max(18, Math.floor(fontSize * shrink));
      fontSpec = fontWeight + " " + fontSize + "px " + fontFamily;
      widths = words.map((w) => rmMeasureTextWidthCore(w, fontSpec));
    }
    const gap = gapBase * (fontSize / Math.max(1, Number(o.fontSize || o.size || (68 * S))));

    const progs = [];
    let totalW = 0;
    for (let i = 0; i < words.length; i++) {
      const u = clampNum((curF - (startFrame + i * stagger)) / dur, 0, 1);
      const pv = ez(u);
      progs.push(pv);
      if (pv > 0.001) {
        totalW += widths[i] * pv + (i > 0 ? gap * pv : 0);
      }
    }

    const startX = centerX - totalW * 0.5;
    let cursorX = startX;
    ctxToUse.save();
    ctxToUse.globalCompositeOperation = "source-over";
    ctxToUse.font = fontSpec;
    ctxToUse.textBaseline = "middle";
    ctxToUse.textAlign = "left";

    for (let i = 0; i < words.length; i++) {
      const pv = progs[i];
      const wx = cursorX;
      cursorX += widths[i] * pv + gap * pv;
      if (pv <= 0.001) continue;
      const ty = (1 - pv) * (18 * S);
      const sc = 0.94 + 0.06 * pv;
      const fillCol = (accentColor && accentIndices.indexOf(i) !== -1) ? accentColor : color;
      ctxToUse.save();
      ctxToUse.globalAlpha *= clampNum(pv, 0, 1);
      ctxToUse.translate(wx, y + ty);
      ctxToUse.scale(sc, sc);
      if (o.strokeColor) {
        ctxToUse.lineJoin = "round";
        ctxToUse.miterLimit = 2;
        ctxToUse.strokeStyle = o.strokeColor;
        ctxToUse.lineWidth = Math.max(2, fontSize * (o.strokeRatio || 0.12));
        ctxToUse.strokeText(words[i], 0, 0);
      }
      ctxToUse.fillStyle = fillCol;
      ctxToUse.fillText(words[i], 0, 0);
      ctxToUse.restore();
    }
    ctxToUse.restore();
    return { x: startX, y: y - fontSize * 0.6, w: totalW, h: fontSize * 1.2 };
  }

  function rmDrawTile(c, x, y, w, h, opts) {
    const ctxToUse = (c && typeof c.beginPath === "function") ? c : targetCtx;
    const o = opts || {};
    if (typeof __studioLayerState !== "undefined") __studioLayerState.markHud();
    const radius = Math.min(o.radius !== undefined ? Number(o.radius) : (28 * S), w * 0.48, h * 0.48);
    const bg = o.bg || o.fill || "#F2EFE6";
    const borderColor = o.borderColor || "rgba(18, 22, 30, 0.12)";
    const borderWidth = o.borderWidth !== undefined ? Number(o.borderWidth) : (1.5 * S);

    ctxToUse.save();
    ctxToUse.globalCompositeOperation = "source-over";
    if (o.alpha !== undefined) ctxToUse.globalAlpha *= clampNum(o.alpha, 0, 1);

    // Multi-layer physical depth shadow (zero ctx.filter)
    const shadows = o.shadow !== false ? [
      { dy: 24 * S, spread: 6 * S, alpha: 0.08 },
      { dy: 12 * S, spread: 2 * S, alpha: 0.11 },
      { dy: 4 * S, spread: 0, alpha: 0.08 }
    ] : [];
    for (let i = 0; i < shadows.length; i++) {
      const sh = shadows[i];
      drawSquircle(ctxToUse, x - sh.spread, y + sh.dy - sh.spread * 0.4, w + sh.spread * 2, h + sh.spread * 1.4, radius + sh.spread, {
        fill: "rgba(10, 14, 22, " + sh.alpha + ")"
      });
    }

    drawSquircle(ctxToUse, x, y, w, h, radius, {
      fill: bg,
      stroke: borderWidth > 0 ? borderColor : null,
      lineWidth: borderWidth
    });

    if (typeof o.renderContent === "function") {
      ctxToUse.save();
      o.renderContent(ctxToUse, x, y, w, h);
      ctxToUse.restore();
    }
    ctxToUse.restore();
    return { x, y, w, h };
  }

  function rmDrawWaveform(c, fVal, rmsArray, opts) {
    const isCtx = c && typeof c.beginPath === "function";
    const ctxToUse = isCtx ? c : targetCtx;
    const curF = isCtx ? Number(fVal !== undefined ? fVal : frame) : Number(c !== undefined ? c : frame);
    const rms = isCtx ? (Array.isArray(rmsArray) ? rmsArray : []) : (Array.isArray(fVal) ? fVal : []);
    const o = (isCtx ? opts : rmsArray) || {};

    if (typeof __studioLayerState !== "undefined") __studioLayerState.markHud();
    const w = Number(o.width || (360 * S));
    const h = Number(o.height || (48 * S));
    const cx = o.x !== undefined ? Number(o.x) : W * 0.5;
    const cy = o.y !== undefined ? Number(o.y) : (H - (o.bottom !== undefined ? Number(o.bottom) : 84 * S));
    const idx = rms.length ? clampNum(Math.round(curF), 0, rms.length - 1) : 0;
    const amp = rms.length ? clampNum(Number(rms[idx] || 0), 0.04, 1) : (0.28 + 0.16 * Math.abs(Math.sin(curF * 0.18)));
    const count = clampNum(Math.round(o.points || 44), 16, 96);
    const strokeCol = o.color || (o.dark ? "rgba(242,239,230,0.90)" : "rgba(18,18,22,0.86)");

    ctxToUse.save();
    ctxToUse.globalCompositeOperation = "source-over";
    ctxToUse.strokeStyle = strokeCol;
    ctxToUse.lineWidth = Number(o.lineWidth || (2.8 * S));
    ctxToUse.lineCap = "round";
    ctxToUse.lineJoin = "round";
    ctxToUse.beginPath();
    const x0 = cx - w * 0.5;
    for (let i = 0; i <= count; i++) {
      const u = i / count;
      const px = x0 + u * w;
      const env = Math.sin(u * Math.PI);
      const wave = Math.sin(i * 1.65 + curF * 0.65) * 0.6 + Math.cos(i * 2.9 - curF * 0.9) * 0.4;
      const py = cy + wave * env * amp * (h * 0.44);
      if (i === 0) ctxToUse.moveTo(px, py);
      else ctxToUse.lineTo(px, py);
    }
    ctxToUse.stroke();
    ctxToUse.restore();
    return { x: x0, y: cy - h * 0.5, w, h };
  }

  const pathsNamespace = Object.freeze({
    evolvePath: rmEvolvePath,
    getLength: rmGetLength,
    getPointAtLength: rmGetPointAtLength,
    getTangentAtLength: rmGetTangentAtLength
  });

  const shapesNamespace = Object.freeze({
    drawSquircle,
    drawOrganicBlob,
    drawRingProgress,
    drawRibbon
  });

  const transitionsNamespace = Object.freeze({
    render: renderTransition,
    fade: (c, u, a, b, o) => renderTransition(c, "fade", u, a, b, o),
    slide: (c, u, a, b, o) => renderTransition(c, "slide", u, a, b, o),
    wipe: (c, u, a, b, o) => renderTransition(c, "wipe", u, a, b, o),
    iris: (c, u, a, b, o) => renderTransition(c, "iris", u, a, b, o),
    clockWipe: (c, u, a, b, o) => renderTransition(c, "clockWipe", u, a, b, o),
    zoomBlur: (c, u, a, b, o) => renderTransition(c, "zoomBlur", u, a, b, o),
    filmBurn: (c, u, a, b, o) => renderTransition(c, "filmBurn", u, a, b, o),
    lightLeak: (c, u, a, b, o) => renderTransition(c, "lightLeak", u, a, b, o),
    whipPan: (c, u, a, b, o) => renderTransition(c, "whipPan", u, a, b, o),
    matchCutZoom: (c, u, a, b, o) => renderTransition(c, "matchCutZoom", u, a, b, o),
    irisReveal: (c, u, a, b, o) => renderTransition(c, "irisReveal", u, a, b, o),
    shutterFlash: (c, u, a, b, o) => renderTransition(c, "shutterFlash", u, a, b, o),
    kineticSplit: (c, u, a, b, o) => renderTransition(c, "kineticSplit", u, a, b, o)
  });

  // v5.0 Studio Craft Smart Transitions namespace (`rm.fx.*`)
  const fxNamespace = Object.freeze({
    render: renderTransition,
    whipPan: (c, u, a, b, o) => renderTransition(c, "whipPan", u, a, b, o),
    matchCutZoom: (c, u, a, b, o) => renderTransition(c, "matchCutZoom", u, a, b, o),
    irisReveal: (c, u, a, b, o) => renderTransition(c, "irisReveal", u, a, b, o),
    shutterFlash: (c, u, a, b, o) => renderTransition(c, "shutterFlash", u, a, b, o),
    kineticSplit: (c, u, a, b, o) => renderTransition(c, "kineticSplit", u, a, b, o)
  });

  function rmBeatSpring(frameOrOpts, maybeOpts) {
    let fIdx = frame;
    let o = {};
    if (typeof frameOrOpts === "number") {
      fIdx = Math.round(frameOrOpts);
      o = maybeOpts || {};
    } else if (frameOrOpts && typeof frameOrOpts === "object") {
      o = frameOrOpts;
      if (o.frame !== undefined) fIdx = Math.round(Number(o.frame));
    }
    const base = o.base !== undefined ? Number(o.base) : 1.0;
    const amp = o.intensity !== undefined ? Number(o.intensity) : (o.amp !== undefined ? Number(o.amp) : 0.22);
    const react = typeof globalThis !== "undefined" ? globalThis.__currentAudioReact : null;
    let pulse = 0;
    if (react && typeof react.bgm === "function") {
      const b0 = react.bgm(fIdx);
      const b1 = react.bgm(Math.max(0, fIdx - 1));
      const b2 = react.bgm(Math.max(0, fIdx - 2));
      const p0 = Number(b0.beatIntensity ?? b0.bass ?? 0);
      const p1 = Number(b1.beatIntensity ?? b1.bass ?? 0);
      const p2 = Number(b2.beatIntensity ?? b2.bass ?? 0);
      // Smooth spring-like envelope with slight overshoot ring
      pulse = clampNum(p0 * 0.65 + p1 * 0.28 + p2 * 0.12, 0, 1.35);
    } else {
      const curT = fIdx / Math.max(1, fps);
      pulse = Math.pow(Math.max(0, Math.sin(curT * Math.PI * 4)), 4);
    }
    return base + pulse * amp;
  }

  return Object.freeze({
    SPRINGS: RM_SPRING_PRESETS,
    Easing: RmEasing,
    EZ: RM_EZ,
    add: rmAdd,
    evalCamChain: rmEvalCamChain,
    measureTextWidth: rmMeasureTextWidth,
    drawKineticRow: rmDrawKineticRow,
    drawTile: rmDrawTile,
    drawWaveform: rmDrawWaveform,
    spring: rmSpring,
    beatSpring: rmBeatSpring,
    interpolate: rmInterpolate,
    interpolateColors: rmInterpolateColors,
    sequence: rmSequence,
    series: rmSeries,
    transitionSeries: rmTransitionSeries,
    transitions: transitionsNamespace,
    fx: fxNamespace,
    paths: pathsNamespace,
    shapes: shapesNamespace,
    evolvePath: rmEvolvePath,
    getLength: rmGetLength,
    getPointAtLength: rmGetPointAtLength,
    getTangentAtLength: rmGetTangentAtLength,
    drawSquircle,
    drawOrganicBlob,
    drawRingProgress,
    drawRibbon,
    noise2D: rmNoise2D,
    noise3D: rmNoise3D,
    fitText: rmFitText,
    wrapText: rmWrapText,
    drawKineticText: rmDrawKineticText
  });
}

