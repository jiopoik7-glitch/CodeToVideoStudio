/**
 * CodeToVideoStudio v6.0 — Offline Remotion Compatibility Shim & TSX Runner (100% Offline)
 * Provides a real offline Remotion React runtime supporting:
 * - 'react', 'react-dom', 'react/jsx-runtime'
 * - 'remotion': AbsoluteFill, Sequence, Series (+ Series.Sequence), Loop, Freeze, Img,
 *   Audio, OffthreadVideo, Video, Composition, registerRoot, useCurrentFrame, useVideoConfig,
 *   spring, interpolate, interpolateColors, Easing, random, staticFile, delayRender, continueRender
 * - '@remotion/transitions' (+ /fade, /slide, /wipe, /flip, /clock-wipe): TransitionSeries, linearTiming, springTiming
 * - '@remotion/shapes', '@remotion/paths', '@remotion/noise', 'three'
 * - Dynamic 'lucide-react' Proxy Shim: crisp vector SVGs for popular icons + ES6 Proxy fallback so React NEVER crashes
 * - Wildcard '@remotion/google-fonts/*' auto-mapper to the 4 bundled offline fonts
 * - Auto-Entry Resolver: registerRoot, <Composition component={...}/>, export default, or main PascalCase component
 */
(function () {
  "use strict";

  let currentVideoConfig = {
    frame: 0,
    fps: 30,
    width: 1080,
    height: 1920,
    durationInFrames: 150,
    id: "StudioComposition",
    defaultProps: {},
    props: {},
    mediaAssets: {}
  };

  let registeredRootComponent = null;
  let capturedCompositions = [];
  let reactRootInstance = null;
  let activeDomContainer = null;
  let compiledModuleCache = {
    source: null,
    exportsObj: null,
    entryComponent: null
  };

  function clampVal(v, lo, hi) {
    return v < lo ? lo : v > hi ? hi : v;
  }

  // Deterministic Mulberry32 PRNG for Remotion random(seed)
  function remotionRandom(seed) {
    let str = String(seed ?? "remotion");
    let h = 2166136261 >>> 0;
    for (let i = 0; i < str.length; i++) {
      h ^= str.charCodeAt(i);
      h = Math.imul(h, 16777619);
    }
    let a = h >>> 0;
    a = (a + 0x6D2B79F5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  }

  // Cubic-bezier solver for Easing.bezier(x1, y1, x2, y2)
  function makeCubicBezier(x1, y1, x2, y2) {
    return function (t) {
      const x = clampVal(Number(t) || 0, 0, 1);
      if (x <= 0) return 0;
      if (x >= 1) return 1;
      let u = x;
      for (let i = 0; i < 8; i++) {
        const cx = 3 * x1;
        const bx = 3 * (x2 - x1) - cx;
        const ax = 1 - cx - bx;
        const xEst = ((ax * u + bx) * u + cx) * u - x;
        if (Math.abs(xEst) < 1e-6) break;
        const dx = (3 * ax * u + 2 * bx) * u + cx;
        if (Math.abs(dx) < 1e-6) break;
        u -= xEst / dx;
      }
      u = clampVal(u, 0, 1);
      const cy = 3 * y1;
      const by = 3 * (y2 - y1) - cy;
      const ay = 1 - cy - by;
      return ((ay * u + by) * u + cy) * u;
    };
  }

  const RemotionEasing = {
    linear: (t) => t,
    quad: (t) => t * t,
    cubic: (t) => t * t * t,
    poly: (n = 4) => (t) => Math.pow(t, n),
    sin: (t) => 1 - Math.cos((t * Math.PI) / 2),
    circle: (t) => 1 - Math.sqrt(1 - t * t),
    exp: (t) => (t === 0 ? 0 : Math.pow(2, 10 * (t - 1))),
    elastic: (bounciness = 1) => {
      const p = bounciness * Math.PI;
      return (t) => 1 - Math.pow(Math.cos((t * Math.PI) / 2), 3) * Math.cos(t * p);
    },
    back: (s = 1.70158) => (t) => t * t * ((s + 1) * t - s),
    bounce: (t) => {
      const n1 = 7.5625;
      const d1 = 2.75;
      let x = t;
      if (x < 1 / d1) return n1 * x * x;
      if (x < 2 / d1) return n1 * (x -= 1.5 / d1) * x + 0.75;
      if (x < 2.5 / d1) return n1 * (x -= 2.25 / d1) * x + 0.9375;
      return n1 * (x -= 2.625 / d1) * x + 0.984375;
    },
    bezier: makeCubicBezier,
    in: (fn) => (t) => (typeof fn === "function" ? fn(t) : t),
    out: (fn) => (t) => (typeof fn === "function" ? 1 - fn(1 - t) : t),
    inOut: (fn) => (t) => {
      if (typeof fn !== "function") return t;
      return t < 0.5 ? fn(t * 2) / 2 : 1 - fn((1 - t) * 2) / 2;
    },
    ease: makeCubicBezier(0.25, 0.1, 0.25, 1)
  };

  function remotionInterpolate(input, inputRange, outputRange, options) {
    const x = Number(input) || 0;
    if (!Array.isArray(inputRange) || !Array.isArray(outputRange) || inputRange.length < 2) {
      return Number(outputRange && outputRange[0]) || 0;
    }
    const opts = options || {};
    const extLeft = opts.extrapolateLeft || "extend";
    const extRight = opts.extrapolateRight || "extend";
    const easingFn = typeof opts.easing === "function" ? opts.easing : null;

    if (x <= inputRange[0]) {
      if (extLeft === "clamp" || extLeft === "identity") {
        return extLeft === "identity" ? x : outputRange[0];
      }
    }
    const lastIdx = inputRange.length - 1;
    if (x >= inputRange[lastIdx]) {
      if (extRight === "clamp" || extRight === "identity") {
        return extRight === "identity" ? x : outputRange[lastIdx];
      }
    }

    let seg = 0;
    for (let i = 0; i < lastIdx; i++) {
      if (x >= inputRange[i] && x <= inputRange[i + 1]) {
        seg = i;
        break;
      }
      if (x > inputRange[i + 1]) seg = i;
    }

    const in0 = Number(inputRange[seg]);
    const in1 = Number(inputRange[seg + 1]);
    const out0 = Number(outputRange[seg]);
    const out1 = Number(outputRange[seg + 1]);
    const span = in1 - in0;
    if (Math.abs(span) < 1e-9) return out1;
    let t = (x - in0) / span;
    if (extLeft === "clamp" && t < 0) t = 0;
    if (extRight === "clamp" && t > 1) t = 1;
    if (easingFn) {
      t = easingFn(clampVal(t, 0, 1));
    }
    return out0 + (out1 - out0) * t;
  }

  function parseColorToRgb(col) {
    const s = String(col || "#000000").trim();
    if (s.startsWith("#")) {
      const h = s.slice(1);
      if (h.length === 3) {
        return [
          parseInt(h[0] + h[0], 16) || 0,
          parseInt(h[1] + h[1], 16) || 0,
          parseInt(h[2] + h[2], 16) || 0,
          1
        ];
      }
      if (h.length >= 6) {
        return [
          parseInt(h.slice(0, 2), 16) || 0,
          parseInt(h.slice(2, 4), 16) || 0,
          parseInt(h.slice(4, 6), 16) || 0,
          h.length === 8 ? (parseInt(h.slice(6, 8), 16) || 255) / 255 : 1
        ];
      }
    }
    const m = s.match(/rgba?\(\s*([\d.]+)\s*,\s*([\d.]+)\s*,\s*([\d.]+)(?:\s*,\s*([\d.]+))?\s*\)/i);
    if (m) {
      return [
        Number(m[1]) || 0,
        Number(m[2]) || 0,
        Number(m[3]) || 0,
        m[4] !== undefined ? Number(m[4]) : 1
      ];
    }
    return [255, 255, 255, 1];
  }

  function remotionInterpolateColors(input, inputRange, outputColors) {
    if (!Array.isArray(inputRange) || !Array.isArray(outputColors) || outputColors.length === 0) {
      return "#ffffff";
    }
    if (outputColors.length === 1) return outputColors[0];
    const parsed = outputColors.map(parseColorToRgb);
    const r = Math.round(
      remotionInterpolate(input, inputRange, parsed.map((c) => c[0]), {
        extrapolateLeft: "clamp",
        extrapolateRight: "clamp"
      })
    );
    const g = Math.round(
      remotionInterpolate(input, inputRange, parsed.map((c) => c[1]), {
        extrapolateLeft: "clamp",
        extrapolateRight: "clamp"
      })
    );
    const b = Math.round(
      remotionInterpolate(input, inputRange, parsed.map((c) => c[2]), {
        extrapolateLeft: "clamp",
        extrapolateRight: "clamp"
      })
    );
    const a = remotionInterpolate(input, inputRange, parsed.map((c) => c[3]), {
      extrapolateLeft: "clamp",
      extrapolateRight: "clamp"
    });
    return a >= 0.999 ? `rgb(${r}, ${g}, ${b})` : `rgba(${r}, ${g}, ${b}, ${a.toFixed(3)})`;
  }

  function remotionSpring(args) {
    const opts = args || {};
    const rawFrame = Number(opts.frame ?? currentVideoConfig.frame) - Number(opts.delay ?? 0);
    const fps = Math.max(1, Number(opts.fps ?? currentVideoConfig.fps) || 30);
    const from = Number(opts.from ?? 0);
    const to = Number(opts.to ?? 1);
    if (rawFrame <= 0) return from;

    let effFrame = rawFrame;
    if (opts.durationInFrames && Number(opts.durationInFrames) > 0) {
      const durF = Number(opts.durationInFrames);
      if (rawFrame >= durF) return to;
      effFrame = (rawFrame / durF) * (fps * 0.85);
    }

    const cfg = opts.config || {};
    const stiffness = Math.max(1, Number(cfg.stiffness ?? 100));
    const damping = Math.max(0.5, Number(cfg.damping ?? 10));
    const mass = Math.max(0.05, Number(cfg.mass ?? 1));
    const overshootClamping = Boolean(cfg.overshootClamping);

    const t = effFrame / fps;
    const w0 = Math.sqrt(stiffness / mass);
    const zeta = damping / (2 * Math.sqrt(stiffness * mass));
    let norm = 1;
    if (zeta < 1) {
      const wd = w0 * Math.sqrt(1 - zeta * zeta);
      const env = Math.exp(-zeta * w0 * t);
      norm = 1 - env * (Math.cos(wd * t) + ((zeta * w0) / wd) * Math.sin(wd * t));
    } else {
      const env = Math.exp(-w0 * t);
      norm = 1 - env * (1 + w0 * t);
    }
    if (overshootClamping) norm = clampVal(norm, 0, 1);
    return from + (to - from) * norm;
  }

  function resolveStaticFile(nameOrPath) {
    const raw = String(nameOrPath || "").trim();
    if (!raw) return "";
    if (raw.startsWith("data:") || raw.startsWith("blob:") || raw.startsWith("file:")) return raw;
    const cleanKey = raw.replace(/^\/+/, "").replace(/\.[a-z0-9]+$/i, "").toLowerCase();
    const assetsSource = currentVideoConfig.mediaAssets || {};
    if (Array.isArray(assetsSource)) {
      for (let i = 0; i < assetsSource.length; i++) {
        const item = assetsSource[i];
        if (!item) continue;
        const alias = String(item.alias || item.name || "").trim();
        const url = String(item.url || item.dataUrl || "").trim();
        if (!alias || !url) continue;
        if (alias.toLowerCase() === cleanKey || alias.toLowerCase() === raw.toLowerCase()) {
          return url;
        }
      }
    } else if (typeof assetsSource === "object") {
      if (assetsSource[raw]) return assetsSource[raw];
      if (assetsSource[cleanKey]) return assetsSource[cleanKey];
      const keys = Object.keys(assetsSource);
      for (let i = 0; i < keys.length; i++) {
        if (keys[i].toLowerCase() === cleanKey || keys[i].toLowerCase() === raw.toLowerCase()) {
          return assetsSource[keys[i]];
        }
      }
    }
    // Built-in SVG data URL fallback so <Img src={staticFile("product")} /> never renders a broken image icon
    const svg = `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 400 500" width="400" height="500">
      <defs>
        <linearGradient id="bg" x1="0" y1="0" x2="1" y2="1">
          <stop offset="0%" stop-color="#2A2622"/>
          <stop offset="50%" stop-color="#1A1715"/>
          <stop offset="100%" stop-color="#0E0C0A"/>
        </linearGradient>
        <linearGradient id="gold" x1="0" y1="0" x2="1" y2="0">
          <stop offset="0%" stop-color="#C8A25A"/>
          <stop offset="50%" stop-color="#F1D99B"/>
          <stop offset="100%" stop-color="#A67E38"/>
        </linearGradient>
      </defs>
      <rect width="400" height="500" rx="28" fill="url(#bg)"/>
      <rect x="135" y="68" width="130" height="44" rx="8" fill="url(#gold)"/>
      <rect x="155" y="112" width="90" height="24" fill="#181512"/>
      <rect x="96" y="136" width="208" height="292" rx="34" fill="#231F1B" stroke="url(#gold)" stroke-width="2.5"/>
      <rect x="118" y="188" width="164" height="172" rx="10" fill="#F5F0E6"/>
      <text x="200" y="256" text-anchor="middle" font-family="Georgia,serif" font-size="22" font-weight="bold" fill="#181512">ATELIER</text>
      <text x="200" y="284" text-anchor="middle" font-family="monospace" font-size="11" letter-spacing="3" fill="#6E655A">EDITION N°06</text>
      <line x1="144" y1="306" x2="256" y2="306" stroke="#C8A25A" stroke-width="1.5"/>
      <text x="200" y="332" text-anchor="middle" font-family="sans-serif" font-size="10" letter-spacing="2" fill="#4A433B">EXTRAIT DE PARFUM</text>
    </svg>`;
    return "data:image/svg+xml;utf8," + encodeURIComponent(svg);
  }

  // Crisp vector icon paths for Lucide React Proxy Shim
  const LUCIDE_ICON_PATHS = {
    Sparkles: '<path d="m12 3-1.9 5.8a2 2 0 0 1-1.3 1.3L3 12l5.8 1.9a2 2 0 0 1 1.3 1.3L12 21l1.9-5.8a2 2 0 0 1 1.3-1.3L21 12l-5.8-1.9a2 2 0 0 1-1.3-1.3Z"/><path d="M5 3v4"/><path d="M3 5h4"/>',
    Star: '<polygon points="12 2 15.09 8.26 22 9.27 17 14.14 18.18 21.02 12 17.77 5.82 21.02 7 14.14 2 9.27 8.91 8.26 12 2"/>',
    Check: '<path d="M20 6 9 17l-5-5"/>',
    CheckCircle: '<path d="M22 11.08V12a10 10 0 1 1-5.93-9.14"/><path d="m9 11 3 3L22 4"/>',
    CheckCircle2: '<circle cx="12" cy="12" r="10"/><path d="m9 12 2 2 4-4"/>',
    ArrowRight: '<path d="M5 12h14"/><path d="m12 5 7 7-7 7"/>',
    ArrowUpRight: '<path d="M7 7h10v10"/><path d="M7 17 17 7"/>',
    ArrowDownLeft: '<path d="M17 7 7 17"/><path d="M17 17H7V7"/>',
    ShoppingBag: '<path d="M6 2 3 6v14a2 2 0 0 0 2 2h14a2 2 0 0 0 2-2V6l-3-4Z"/><path d="M3 6h18"/><path d="M16 10a4 4 0 0 1-8 0"/>',
    ShoppingCart: '<circle cx="8" cy="21" r="1"/><circle cx="19" cy="21" r="1"/><path d="M2.05 2.05h2l2.66 12.42a2 2 0 0 0 2 1.58h9.78a2 2 0 0 0 1.95-1.57l1.65-7.43H5.12"/>',
    Shield: '<path d="M20 13c0 5-3.5 7.5-7.66 8.95a1 1 0 0 1-.67-.01C7.5 20.5 4 18 4 13V6a1 1 0 0 1 1-1c2 0 4.5-1.2 6.24-2.72a1.17 1.17 0 0 1 1.52 0C14.51 3.81 17 5 19 5a1 1 0 0 1 1 1z"/>',
    ShieldCheck: '<path d="M20 13c0 5-3.5 7.5-7.66 8.95a1 1 0 0 1-.67-.01C7.5 20.5 4 18 4 13V6a1 1 0 0 1 1-1c2 0 4.5-1.2 6.24-2.72a1.17 1.17 0 0 1 1.52 0C14.51 3.81 17 5 19 5a1 1 0 0 1 1 1z"/><path d="m9 12 2 2 4-4"/>',
    Zap: '<path d="M4 14a1 1 0 0 1-.78-1.63l9.9-10.2a.5.5 0 0 1 .86.46l-1.92 6.02A1 1 0 0 0 13 10h7a1 1 0 0 1 .78 1.63l-9.9 10.2a.5.5 0 0 1-.86-.46l1.92-6.02A1 1 0 0 0 11 14z"/>',
    Award: '<circle cx="12" cy="8" r="6"/><path d="M15.477 12.89 17 22l-5-3-5 3 1.523-9.11"/>',
    Crown: '<path d="M11.562 3.266a.5.5 0 0 1 .876 0L15.39 8.87a1 1 0 0 0 1.516.294L21.183 5.5a.5.5 0 0 1 .798.519l-2.834 10.246a1 1 0 0 1-.956.734H5.81a1 1 0 0 1-.957-.734L2.02 6.02a.5.5 0 0 1 .798-.519l4.276 3.664a1 1 0 0 0 1.516-.294z"/><path d="M5 21h14"/>',
    Droplets: '<path d="M7 16.3c2.2 0 4-1.83 4-4.05 0-1.16-.57-2.26-1.71-3.19S7.29 6.75 7 5.3c-.29 1.45-1.14 2.84-2.29 3.76S3 11.1 3 12.25c0 2.22 1.8 4.05 4 4.05z"/><path d="M12.56 6.6A10.97 10.97 0 0 0 14 3.02c.5 2.5 2 4.9 4 6.5s3 3.5 3 5.5a6.98 6.98 0 0 1-11.91 4.97"/>',
    Layers: '<path d="m12.83 2.18a2 2 0 0 0-1.66 0L2.6 6.08a1 1 0 0 0 0 1.83l8.58 3.91a2 2 0 0 0 1.66 0l8.58-3.9a1 1 0 0 0 0-1.83Z"/><path d="m22 17.65-9.17 4.16a2 2 0 0 1-1.66 0L2 17.65"/><path d="m22 12.65-9.17 4.16a2 2 0 0 1-1.66 0L2 12.65"/>',
    Compass: '<circle cx="12" cy="12" r="10"/><polygon points="16.24 7.76 14.12 14.12 7.76 16.24 9.88 9.88 16.24 7.76"/>',
    Feather: '<path d="M12.67 19a2 2 0 0 0 1.416-.588l6.154-6.172a6 6 0 0 0-8.49-8.49L5.586 9.914A2 2 0 0 0 5 11.328V18a1 1 0 0 0 1 1z"/><path d="M16 8 2 22"/><path d="M17.5 15H9"/>',
    Aperture: '<circle cx="12" cy="12" r="10"/><path d="m14.31 8 5.74 9.94"/><path d="M9.69 8h11.48"/><path d="m7.38 12 5.74-9.94"/><path d="M9.69 16 3.95 6.06"/><path d="M14.31 16H2.83"/><path d="m16.62 12-5.74 9.94"/>',
    Eye: '<path d="M2.062 12.348a1 1 0 0 1 0-.696 10.75 10.75 0 0 1 19.876 0 1 1 0 0 1 0 .696 10.75 10.75 0 0 1-19.876 0"/><circle cx="12" cy="12" r="3"/>',
    Heart: '<path d="M19 14c1.49-1.46 3-3.21 3-5.5A5.5 5.5 0 0 0 16.5 3c-1.76 0-3 .5-4.5 2-1.5-1.5-2.74-2-4.5-2A5.5 5.5 0 0 0 2 8.5c0 2.3 1.5 4.05 3 5.5l7 7Z"/>',
    Flame: '<path d="M8.5 14.5A2.5 2.5 0 0 0 11 12c0-1.38-.5-2-1-3-1.072-2.143-.224-4.054 2-6 .5 2.5 2 4.9 4 6.5 2 1.6 3 3.5 3 5.5a7 7 0 1 1-14 0c0-1.153.433-2.294 1-3a2.5 2.5 0 0 0 2.5 2.5z"/>',
    Sun: '<circle cx="12" cy="12" r="4"/><path d="M12 2v2"/><path d="M12 20v2"/><path d="m4.93 4.93 1.41 1.41"/><path d="m17.66 17.66 1.41 1.41"/><path d="M2 12h2"/><path d="M20 12h2"/><path d="m6.34 17.66-1.41 1.41"/><path d="m19.07 4.93-1.41 1.41"/>',
    Moon: '<path d="M12 3a6 6 0 0 0 9 9 9 9 0 1 1-9-9Z"/>',
    Tag: '<path d="M12.586 2.586A2 2 0 0 0 11.172 2H4a2 2 0 0 0-2 2v7.172a2 2 0 0 0 .586 1.414l8.704 8.704a2.426 2.426 0 0 0 3.42 0l6.58-6.58a2.426 2.426 0 0 0 0-3.42z"/><circle cx="7.5" cy="7.5" r=".5" fill="currentColor"/>'
  };

  function buildModules(React) {
    const FrameContext = React.createContext({
      frame: 0,
      fps: 30,
      width: 1080,
      height: 1920,
      durationInFrames: 150
    });

    function useCurrentFrame() {
      const ctx = React.useContext(FrameContext);
      return ctx ? ctx.frame : currentVideoConfig.frame;
    }

    function useVideoConfig() {
      const ctx = React.useContext(FrameContext);
      return {
        fps: ctx ? ctx.fps : currentVideoConfig.fps,
        width: ctx ? ctx.width : currentVideoConfig.width,
        height: ctx ? ctx.height : currentVideoConfig.height,
        durationInFrames: ctx ? ctx.durationInFrames : currentVideoConfig.durationInFrames,
        id: currentVideoConfig.id,
        defaultProps: currentVideoConfig.defaultProps,
        props: currentVideoConfig.props
      };
    }

    function AbsoluteFill(props) {
      const { children, style, className, ...rest } = props || {};
      const mergedStyle = Object.assign(
        {
          position: "absolute",
          top: 0,
          left: 0,
          right: 0,
          bottom: 0,
          width: "100%",
          height: "100%",
          display: "flex",
          flexDirection: "column",
          boxSizing: "border-box"
        },
        style || {}
      );
      return React.createElement("div", Object.assign({ className, style: mergedStyle }, rest), children);
    }

    function Sequence(props) {
      const {
        from = 0,
        durationInFrames = Infinity,
        layout = "absolute-fill",
        style,
        className,
        children
      } = props || {};
      const parentCtx = React.useContext(FrameContext);
      const localFrame = parentCtx.frame - Number(from || 0);
      const dur = Number.isFinite(Number(durationInFrames)) ? Number(durationInFrames) : parentCtx.durationInFrames;
      if (localFrame < 0 || localFrame >= dur) return null;

      const nextCtx = Object.assign({}, parentCtx, {
        frame: localFrame,
        durationInFrames: Number.isFinite(dur) ? dur : parentCtx.durationInFrames
      });

      const content = layout === "none"
        ? children
        : React.createElement(AbsoluteFill, { style, className }, children);
      return React.createElement(FrameContext.Provider, { value: nextCtx }, content);
    }

    function SeriesSequence(props) {
      return React.createElement(React.Fragment, null, props && props.children);
    }
    SeriesSequence.__isSeriesSequence = true;

    function Series(props) {
      const items = React.Children.toArray(props && props.children);
      let offsetCursor = 0;
      const rendered = [];
      for (let i = 0; i < items.length; i++) {
        const child = items[i];
        if (!child || !child.props) continue;
        const dur = Number(child.props.durationInFrames) || 60;
        const shift = Number(child.props.offset) || 0;
        const startFrame = offsetCursor + shift;
        rendered.push(
          React.createElement(
            Sequence,
            {
              key: child.key || `series_${i}`,
              from: startFrame,
              durationInFrames: dur,
              layout: child.props.layout || "absolute-fill",
              style: child.props.style,
              className: child.props.className
            },
            child.props.children
          )
        );
        offsetCursor = startFrame + dur;
      }
      return React.createElement(AbsoluteFill, { style: props && props.style, className: props && props.className }, rendered);
    }
    Series.Sequence = SeriesSequence;

    function Loop(props) {
      const { durationInFrames = 60, times = Infinity, layout = "absolute-fill", style, children } = props || {};
      const parentCtx = React.useContext(FrameContext);
      const loopDur = Math.max(1, Number(durationInFrames) || 60);
      const iteration = Math.floor(parentCtx.frame / loopDur);
      if (iteration >= Number(times)) return null;
      const localFrame = ((parentCtx.frame % loopDur) + loopDur) % loopDur;
      const nextCtx = Object.assign({}, parentCtx, { frame: localFrame, durationInFrames: loopDur });
      const content = layout === "none" ? children : React.createElement(AbsoluteFill, { style }, children);
      return React.createElement(FrameContext.Provider, { value: nextCtx }, content);
    }

    function Freeze(props) {
      const { frame = 0, children } = props || {};
      const parentCtx = React.useContext(FrameContext);
      const nextCtx = Object.assign({}, parentCtx, { frame: Number(frame) || 0 });
      return React.createElement(FrameContext.Provider, { value: nextCtx }, children);
    }

    function Img(props) {
      const { src, style, className, ...rest } = props || {};
      const resolvedSrc = resolveStaticFile(src);
      return React.createElement(
        "img",
        Object.assign(
          {
            src: resolvedSrc,
            className,
            style: Object.assign({ display: "block" }, style || {})
          },
          rest
        )
      );
    }

    function AudioStub() {
      return null;
    }

    function OffthreadVideoStub(props) {
      const { src, style, className } = props || {};
      const resolved = resolveStaticFile(src);
      if (resolved && resolved.startsWith("data:image")) {
        return React.createElement("img", { src: resolved, style, className });
      }
      return React.createElement("div", {
        className,
        style: Object.assign({ background: "#141820", width: "100%", height: "100%" }, style || {})
      });
    }

    function Composition(props) {
      if (props && props.component) {
        capturedCompositions.push(props);
        const Comp = props.component;
        return React.createElement(Comp, Object.assign({}, props.defaultProps || {}, currentVideoConfig.props || {}));
      }
      return null;
    }

    function registerRoot(RootComp) {
      registeredRootComponent = RootComp;
    }

    // @remotion/transitions support
    function TransitionSeriesSequence(props) {
      return React.createElement(React.Fragment, null, props && props.children);
    }
    TransitionSeriesSequence.__isTransitionSequence = true;

    function TransitionSeriesTransition() {
      return null;
    }
    TransitionSeriesTransition.__isTransitionMarker = true;

    function computeTransitionStyle(presentation, progress, isExiting) {
      const p = clampVal(progress, 0, 1);
      const easeP = 1 - Math.pow(1 - p, 3);
      const type = (presentation && presentation.type) || "fade";
      const dir = (presentation && presentation.direction) || "from-right";

      if (type === "slide") {
        const pct = isExiting ? -easeP * 100 : (1 - easeP) * 100;
        if (dir === "from-left") return { transform: `translateX(${-pct}%)` };
        if (dir === "from-bottom") return { transform: `translateY(${pct}%)` };
        if (dir === "from-top") return { transform: `translateY(${-pct}%)` };
        return { transform: `translateX(${pct}%)` };
      }
      if (type === "wipe") {
        const clipPct = isExiting ? easeP * 100 : (1 - easeP) * 100;
        return {
          clipPath: isExiting
            ? `inset(0 ${clipPct.toFixed(1)}% 0 0)`
            : `inset(0 0 0 ${clipPct.toFixed(1)}%)`
        };
      }
      if (type === "flip") {
        const deg = isExiting ? easeP * 90 : (1 - easeP) * -90;
        return {
          transform: `perspective(1200px) rotateY(${deg.toFixed(1)}deg)`,
          opacity: isExiting ? 1 - easeP : easeP
        };
      }
      return { opacity: isExiting ? 1 - easeP : easeP };
    }

    function TransitionSeries(props) {
      const rawChildren = React.Children.toArray(props && props.children);
      const parentCtx = React.useContext(FrameContext);
      const sequences = [];
      for (let i = 0; i < rawChildren.length; i++) {
        const node = rawChildren[i];
        if (!node || !node.props) continue;
        const isTrans =
          (node.type && node.type.__isTransitionMarker) ||
          node.props.timing !== undefined ||
          node.props.presentation !== undefined;
        if (isTrans) {
          if (sequences.length > 0) {
            const timingObj = node.props.timing || {};
            const transDur = Number(timingObj.durationInFrames) || 15;
            sequences[sequences.length - 1].outTransition = {
              durationInFrames: transDur,
              presentation: node.props.presentation || { type: "fade" }
            };
          }
        } else {
          sequences.push({
            key: node.key || `tseq_${i}`,
            durationInFrames: Number(node.props.durationInFrames) || 60,
            style: node.props.style,
            className: node.props.className,
            children: node.props.children,
            outTransition: null
          });
        }
      }

      let cursor = 0;
      const elements = [];
      for (let i = 0; i < sequences.length; i++) {
        const seq = sequences[i];
        const prevTrans = i > 0 ? sequences[i - 1].outTransition : null;
        const nextTrans = seq.outTransition;
        const startFrame = cursor;
        const localF = parentCtx.frame - startFrame;
        let transStyle = {};

        if (prevTrans && localF >= 0 && localF < prevTrans.durationInFrames) {
          const prog = localF / Math.max(1, prevTrans.durationInFrames);
          transStyle = Object.assign(transStyle, computeTransitionStyle(prevTrans.presentation, prog, false));
        }
        if (nextTrans && localF >= seq.durationInFrames - nextTrans.durationInFrames && localF < seq.durationInFrames) {
          const prog = (localF - (seq.durationInFrames - nextTrans.durationInFrames)) / Math.max(1, nextTrans.durationInFrames);
          transStyle = Object.assign(transStyle, computeTransitionStyle(nextTrans.presentation, prog, true));
        }

        elements.push(
          React.createElement(
            Sequence,
            {
              key: seq.key,
              from: startFrame,
              durationInFrames: seq.durationInFrames,
              style: Object.assign({}, seq.style || {}, transStyle),
              className: seq.className
            },
            seq.children
          )
        );
        const overlap = nextTrans ? nextTrans.durationInFrames : 0;
        cursor += Math.max(1, seq.durationInFrames - overlap);
      }

      return React.createElement(AbsoluteFill, { style: props && props.style, className: props && props.className }, elements);
    }
    TransitionSeries.Sequence = TransitionSeriesSequence;
    TransitionSeries.Transition = TransitionSeriesTransition;

    const transitionsMod = {
      TransitionSeries,
      linearTiming: (opts) => ({ type: "linear", durationInFrames: Number(opts && opts.durationInFrames) || 15 }),
      springTiming: (opts) => ({ type: "spring", durationInFrames: Number(opts && opts.durationInFrames) || 18, config: opts && opts.config }),
      fade: (opts) => Object.assign({ type: "fade" }, opts || {}),
      slide: (opts) => Object.assign({ type: "slide" }, opts || {}),
      wipe: (opts) => Object.assign({ type: "wipe" }, opts || {}),
      flip: (opts) => Object.assign({ type: "flip" }, opts || {}),
      clockWipe: (opts) => Object.assign({ type: "wipe" }, opts || {})
    };

    // @remotion/shapes
    const shapesMod = {
      Rect: ({ width = 100, height = 100, fill = "#fff", stroke = "none", strokeWidth = 0, cornerRadius = 0, style }) =>
        React.createElement(
          "svg",
          { width, height, viewBox: `0 0 ${width} ${height}`, style },
          React.createElement("rect", { x: 0, y: 0, width, height, rx: cornerRadius, fill, stroke, strokeWidth })
        ),
      Circle: ({ radius = 50, fill = "#fff", stroke = "none", strokeWidth = 0, style }) =>
        React.createElement(
          "svg",
          { width: radius * 2, height: radius * 2, viewBox: `0 0 ${radius * 2} ${radius * 2}`, style },
          React.createElement("circle", { cx: radius, cy: radius, r: radius, fill, stroke, strokeWidth })
        ),
      Triangle: ({ length = 100, fill = "#fff", stroke = "none", strokeWidth = 0, style }) =>
        React.createElement(
          "svg",
          { width: length, height: length, viewBox: "0 0 100 100", style },
          React.createElement("polygon", { points: "50,8 94,92 6,92", fill, stroke, strokeWidth })
        ),
      Star: ({ points = 5, innerRadius = 25, outerRadius = 50, fill = "#fff", stroke = "none", strokeWidth = 0, style }) => {
        const size = outerRadius * 2;
        const pts = [];
        for (let i = 0; i < points * 2; i++) {
          const r = i % 2 === 0 ? outerRadius : innerRadius;
          const a = (i * Math.PI) / points - Math.PI / 2;
          pts.push(`${(outerRadius + Math.cos(a) * r).toFixed(1)},${(outerRadius + Math.sin(a) * r).toFixed(1)}`);
        }
        return React.createElement(
          "svg",
          { width: size, height: size, viewBox: `0 0 ${size} ${size}`, style },
          React.createElement("polygon", { points: pts.join(" "), fill, stroke, strokeWidth })
        );
      }
    };

    // @remotion/paths
    const pathsMod = {
      getLength: () => 1000,
      evolvePath: (progress, path) => ({
        strokeDasharray: "1000 1000",
        strokeDashoffset: String((1 - clampVal(Number(progress) || 0, 0, 1)) * 1000),
        d: path
      }),
      interpolatePath: (_p, a) => a
    };

    // @remotion/noise
    function hashNoise(seed, x, y, z) {
      const n = Math.sin(x * 12.9898 + y * 78.233 + z * 37.719 + remotionRandom(seed) * 100) * 43758.5453;
      return (n - Math.floor(n)) * 2 - 1;
    }
    const noiseMod = {
      noise2D: (seed, x, y) => hashNoise(seed, Number(x) || 0, Number(y) || 0, 0),
      noise3D: (seed, x, y, z) => hashNoise(seed, Number(x) || 0, Number(y) || 0, Number(z) || 0),
      noise4D: (seed, x, y, z, w) => hashNoise(seed, (Number(x) || 0) + (Number(w) || 0), Number(y) || 0, Number(z) || 0)
    };

    // Dynamic 'lucide-react' ES6 Proxy Shim
    const lucideCache = {};
    const lucideProxy = new Proxy(
      { __esModule: true },
      {
        get(target, prop) {
          if (prop in target) return target[prop];
          if (typeof prop !== "string" || prop === "then") return undefined;
          if (!lucideCache[prop]) {
            lucideCache[prop] = function LucideIconShim(iconProps) {
              const {
                size = 24,
                color = "currentColor",
                strokeWidth = 2,
                className = "",
                style = {},
                ...rest
              } = iconProps || {};
              const svgMarkup =
                LUCIDE_ICON_PATHS[prop] ||
                '<circle cx="12" cy="12" r="9"/><path d="M12 8v8"/><path d="M8 12h8"/>';
              return React.createElement(
                "svg",
                Object.assign(
                  {
                    xmlns: "http://www.w3.org/2000/svg",
                    width: size,
                    height: size,
                    viewBox: "0 0 24 24",
                    fill: "none",
                    stroke: color,
                    strokeWidth,
                    strokeLinecap: "round",
                    strokeLinejoin: "round",
                    className,
                    style: Object.assign({ display: "inline-block", flexShrink: 0 }, style),
                    dangerouslySetInnerHTML: { __html: svgMarkup }
                  },
                  rest
                )
              );
            };
          }
          return lucideCache[prop];
        }
      }
    );

    const remotionMod = {
      __esModule: true,
      AbsoluteFill,
      Sequence,
      Series,
      Loop,
      Freeze,
      Img,
      Audio: AudioStub,
      Html5Audio: AudioStub,
      Video: OffthreadVideoStub,
      OffthreadVideo: OffthreadVideoStub,
      Composition,
      Still: Composition,
      Folder: ({ children }) => React.createElement(React.Fragment, null, children),
      registerRoot,
      useCurrentFrame,
      useVideoConfig,
      spring: remotionSpring,
      interpolate: remotionInterpolate,
      interpolateColors: remotionInterpolateColors,
      Easing: RemotionEasing,
      random: remotionRandom,
      staticFile: resolveStaticFile,
      delayRender: () => 1,
      continueRender: () => {},
      cancelRender: () => {},
      FrameContext
    };

    function createGoogleFontFamily(pkgName) {
      const low = String(pkgName || "").toLowerCase();
      let fontFamily = "'Plus Jakarta Sans', sans-serif";
      if (low.includes("playfair") || low.includes("serif") || low.includes("cormorant") || low.includes("instrument") || low.includes("garamond") || low.includes("lora") || low.includes("merriweather")) {
        fontFamily = "'Playfair Display', Georgia, serif";
      } else if (low.includes("mono") || low.includes("jetbrains") || low.includes("fira") || low.includes("space")) {
        fontFamily = "'JetBrains Mono', monospace";
      } else if (low.includes("inter") || low.includes("roboto") || low.includes("geist")) {
        fontFamily = "'Inter', sans-serif";
      }
      return {
        loadFont: () => ({
          fontFamily,
          waitUntilDone: () => Promise.resolve()
        }),
        fontFamily
      };
    }

    function customRequire(moduleId) {
      const id = String(moduleId || "").trim();
      if (id === "react") return React;
      if (id === "react-dom" || id === "react-dom/client") return globalThis.ReactDOM;
      if (id === "react/jsx-runtime" || id === "react/jsx-dev-runtime") {
        return {
          jsx: (type, config, maybeKey) => {
            const { children, ...rest } = config || {};
            if (maybeKey !== undefined) rest.key = maybeKey;
            return React.createElement(type, rest, children);
          },
          jsxs: (type, config, maybeKey) => {
            const { children, ...rest } = config || {};
            if (maybeKey !== undefined) rest.key = maybeKey;
            return Array.isArray(children)
              ? React.createElement(type, rest, ...children)
              : React.createElement(type, rest, children);
          },
          jsxDEV: (type, config, maybeKey) => {
            const { children, ...rest } = config || {};
            if (maybeKey !== undefined) rest.key = maybeKey;
            return React.createElement(type, rest, children);
          },
          Fragment: React.Fragment
        };
      }
      if (id === "remotion") return remotionMod;
      if (id === "@remotion/transitions" || id.startsWith("@remotion/transitions/")) return transitionsMod;
      if (id === "@remotion/shapes") return shapesMod;
      if (id === "@remotion/paths") return pathsMod;
      if (id === "@remotion/noise") return noiseMod;
      if (id.startsWith("@remotion/google-fonts")) return createGoogleFontFamily(id);
      if (id === "lucide-react") return lucideProxy;
      if (id === "three") return globalThis.THREE || {};
      if (id === "gsap") return globalThis.gsap || {};
      return new Proxy(
        { __esModule: true },
        {
          get(t, k) {
            if (k in t) return t[k];
            return () => null;
          }
        }
      );
    }

    return { remotionMod, customRequire, FrameContext };
  }

  /**
   * Auto-Entry Resolver: finds the primary React component from:
   * 1. registerRoot(Comp)
   * 2. exports.default
   * 3. Any exported PascalCase component (or last declared PascalCase component)
   */
  function resolveEntryComponent(exportsObj) {
    if (typeof registeredRootComponent === "function") return registeredRootComponent;
    if (exportsObj && typeof exportsObj.default === "function") return exportsObj.default;
    if (exportsObj && typeof exportsObj === "object") {
      const keys = Object.keys(exportsObj);
      for (let i = 0; i < keys.length; i++) {
        const k = keys[i];
        if (/^[A-Z]/.test(k) && typeof exportsObj[k] === "function") {
          return exportsObj[k];
        }
      }
      for (let i = 0; i < keys.length; i++) {
        const k = keys[i];
        if (typeof exportsObj[k] === "function") return exportsObj[k];
      }
    }
    return null;
  }

  function transpileAndLoadModule(sourceCode, customRequire, React, remotionMod) {
    if (compiledModuleCache.source === sourceCode && compiledModuleCache.entryComponent) {
      return compiledModuleCache;
    }

    const sucrase = (typeof window !== "undefined" && window.Sucrase) || globalThis.Sucrase;
    if (!sucrase || typeof sucrase.transform !== "function") {
      throw new Error("Offline TSX Transpiler (Sucrase) belum siap.");
    }

    // Strip any /*<studio-meta>...*/ header before TSX compilation if needed, or Sucrase handles block comments automatically
    let codeToCompile = String(sourceCode || "");

    // Auto-export fallback if the user defined a PascalCase component without `export default` or `registerRoot`
    const hasExport =
      /\bexport\s+default\b/.test(codeToCompile) ||
      /\bexport\s+(?:const|function|class)\s+[A-Z]/.test(codeToCompile) ||
      /\bregisterRoot\s*\(/.test(codeToCompile) ||
      /\bmodule\.exports\b/.test(codeToCompile);

    if (!hasExport) {
      const matches = [...codeToCompile.matchAll(/\b(?:const|function|class)\s+([A-Z][A-Za-z0-9_]*)\b/g)];
      if (matches.length > 0) {
        const lastComp = matches[matches.length - 1][1];
        codeToCompile += `\nexport default ${lastComp};\n`;
      }
    }

    const transformed = sucrase.transform(codeToCompile, {
      transforms: ["typescript", "jsx", "imports"],
      jsxPragma: "React.createElement",
      jsxFragmentPragma: "React.Fragment",
      production: true
    }).code;

    registeredRootComponent = null;
    capturedCompositions = [];
    const exportsObj = {};
    const moduleObj = { exports: exportsObj };

    // Execute transpiled CommonJS module with React, Remotion & Studio Props pre-bound in outer scope
    const runner = new Function(
      "exports",
      "module",
      "require",
      "React",
      "AbsoluteFill",
      "Sequence",
      "Series",
      "Loop",
      "Freeze",
      "Img",
      "Audio",
      "Video",
      "OffthreadVideo",
      "Composition",
      "registerRoot",
      "useCurrentFrame",
      "useVideoConfig",
      "spring",
      "interpolate",
      "interpolateColors",
      "Easing",
      "random",
      "staticFile",
      "P",
      transformed
    );

    runner(
      exportsObj,
      moduleObj,
      customRequire,
      React,
      remotionMod.AbsoluteFill,
      remotionMod.Sequence,
      remotionMod.Series,
      remotionMod.Loop,
      remotionMod.Freeze,
      remotionMod.Img,
      remotionMod.Audio,
      remotionMod.Video,
      remotionMod.OffthreadVideo,
      remotionMod.Composition,
      remotionMod.registerRoot,
      remotionMod.useCurrentFrame,
      remotionMod.useVideoConfig,
      remotionMod.spring,
      remotionMod.interpolate,
      remotionMod.interpolateColors,
      remotionMod.Easing,
      remotionMod.random,
      remotionMod.staticFile,
      currentVideoConfig.props
    );

    const finalExports = moduleObj.exports || exportsObj;
    const entryComponent = resolveEntryComponent(finalExports);
    if (!entryComponent) {
      throw new Error(
        "Komponen utama Remotion tidak ditemukan. Pastikan menggunakan 'export default MyComponent' atau 'registerRoot(MyComponent)'."
      );
    }

    compiledModuleCache = {
      source: sourceCode,
      exportsObj: finalExports,
      entryComponent
    };
    return compiledModuleCache;
  }

  /**
   * Renders a Remotion TSX / JSX script deterministically at the given frame into domStage.
   */
  function renderFrameToDom(domStage, message) {
    const React = (typeof window !== "undefined" && window.React) || globalThis.React;
    const ReactDOM = (typeof window !== "undefined" && window.ReactDOM) || globalThis.ReactDOM;
    if (!React || !ReactDOM) {
      throw new Error("Offline React 18 / ReactDOM 18 belum dimuat.");
    }

    const W = (message.W || message.width || 1080) | 0;
    const H = (message.H || message.height || 1920) | 0;
    const frame = (message.frame || 0) | 0;
    const fps = (message.fps || 30) | 0;
    const totalFrames = (message.totalFrames || 150) | 0;
    const props = Object.assign({}, message.props || {});

    currentVideoConfig = {
      frame,
      fps,
      width: W,
      height: H,
      durationInFrames: totalFrames,
      id: "StudioComposition",
      defaultProps: props,
      props,
      mediaAssets: message.mediaAssets || {}
    };

    const { remotionMod, customRequire, FrameContext } = buildModules(React);
    const mod = transpileAndLoadModule(message.sourceBody, customRequire, React, remotionMod);
    const EntryComp = mod.entryComponent;

    domStage.style.width = `${W}px`;
    domStage.style.height = `${H}px`;
    domStage.style.display = "block";
    domStage.style.overflow = "hidden";

    if (activeDomContainer !== domStage) {
      activeDomContainer = domStage;
      domStage.innerHTML = "";
      reactRootInstance = typeof ReactDOM.createRoot === "function" ? ReactDOM.createRoot(domStage) : null;
    }

    const tree = React.createElement(
      FrameContext.Provider,
      {
        value: {
          frame,
          fps,
          width: W,
          height: H,
          durationInFrames: totalFrames
        }
      },
      React.createElement(
        remotionMod.AbsoluteFill,
        {
          style: {
            width: `${W}px`,
            height: `${H}px`,
            overflow: "hidden",
            position: "relative"
          }
        },
        React.createElement(EntryComp, Object.assign({ P: props }, props))
      )
    );

    if (typeof ReactDOM.flushSync === "function" && reactRootInstance) {
      ReactDOM.flushSync(() => {
        reactRootInstance.render(tree);
      });
    } else if (reactRootInstance) {
      reactRootInstance.render(tree);
    } else if (typeof ReactDOM.render === "function") {
      ReactDOM.render(tree, domStage);
    }

    if (typeof window !== "undefined" && window.TailwindOffline) {
      window.TailwindOffline.refresh(domStage);
    }
    if (typeof window !== "undefined" && window.TimeVirtualizer) {
      window.TimeVirtualizer.seekToFrame(frame, fps, domStage);
    }

    return {
      frame,
      width: W,
      height: H,
      compositions: capturedCompositions
    };
  }

  function unmountDom(domStage) {
    if (reactRootInstance && typeof reactRootInstance.unmount === "function") {
      try {
        reactRootInstance.unmount();
      } catch (_) {}
    }
    reactRootInstance = null;
    activeDomContainer = null;
    if (domStage) {
      domStage.innerHTML = "";
      domStage.style.display = "none";
    }
  }

  const RemotionOfflineEngine = {
    renderFrameToDom,
    unmountDom,
    remotionSpring,
    remotionInterpolate,
    remotionInterpolateColors,
    RemotionEasing,
    remotionRandom,
    resolveStaticFile
  };

  if (typeof window !== "undefined") window.RemotionOfflineEngine = RemotionOfflineEngine;
  if (typeof globalThis !== "undefined") globalThis.RemotionOfflineEngine = RemotionOfflineEngine;
})();
