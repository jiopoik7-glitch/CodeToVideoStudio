// =======================================================
// CINEMA ENGINE PRO v3.0 — STUDIO3D (THREE.JS WEBGL2 PBR, MGA KIT & CAM3D v3)
// Persistent Hardware WebGLRenderer Singleton + Procedural PBR Material Factory
// =======================================================
let __threeInitAttempted = false;
let __threeReady = false;
let __threeCanvas = null;
let __threeRenderer = null;
let __threeW = 0;
let __threeH = 0;
let __threeScene = null;
let __threeSkyMesh = null;
let __threeSkyMat = null;
let __threeEnvMap = null;
const __threeGeoCache = new Map();
const __threeMatCache = new Map();
const __threeTexCache = new Map();

function ensureThreeLoaded() {
  if (__threeReady && typeof THREE !== "undefined") return true;
  if (typeof THREE !== "undefined" && typeof THREE.WebGLRenderer === "function") {
    __threeReady = true;
    return true;
  }
  if (__threeInitAttempted) return __threeReady;
  __threeInitAttempted = true;
  try {
    if (typeof THREE === "undefined" && typeof importScripts === "function") {
      importScripts("/libs/three.min.js");
    }
    __threeReady = typeof THREE !== "undefined" && typeof THREE.WebGLRenderer === "function";
  } catch (_) {
    __threeReady = false;
  }
  return __threeReady;
}

function resetThreeContext() {
  try { __threeRenderer && __threeRenderer.dispose(); } catch (_) {}
  __threeGeoCache.forEach((g) => { try { g.dispose(); } catch (_) {} });
  __threeMatCache.forEach((m) => { try { m.dispose(); } catch (_) {} });
  __threeTexCache.forEach((tx) => { try { tx.dispose(); } catch (_) {} });
  __threeGeoCache.clear();
  __threeMatCache.clear();
  __threeTexCache.clear();
  if (__threeEnvMap) {
    try { __threeEnvMap.dispose && __threeEnvMap.dispose(); } catch (_) {}
    __threeEnvMap = null;
  }
  if (__threeSkyMesh) {
    try { __threeSkyMesh.geometry.dispose(); } catch (_) {}
    try { __threeSkyMat && __threeSkyMat.dispose(); } catch (_) {}
  }
  __threeRenderer = null;
  __threeCanvas = null;
  __threeScene = null;
  __threeSkyMesh = null;
  __threeSkyMat = null;
  __threeW = 0;
  __threeH = 0;
}

function getSharedStudioEnvMap(renderer) {
  if (__threeEnvMap) return __threeEnvMap;
  if (!renderer || typeof THREE === "undefined") return null;
  try {
    const ew = 256;
    const eh = 128;
    const c = createWorkCanvas(ew, eh);
    const g = c.getContext("2d");
    // Studio HDRI equirectangular map: soft overhead softboxes + warm key + cool rim + ground bounce
    const bg = g.createLinearGradient(0, 0, 0, eh);
    bg.addColorStop(0.0, "#1E293B");
    bg.addColorStop(0.42, "#334155");
    bg.addColorStop(0.5, "#64748B");
    bg.addColorStop(0.56, "#1E2430");
    bg.addColorStop(1.0, "#0F172A");
    g.fillStyle = bg;
    g.fillRect(0, 0, ew, eh);

    const drawSoftbox = (cx, cy, rx, ry, col, alpha) => {
      g.save();
      g.globalAlpha = alpha;
      const rg = g.createRadialGradient(cx, cy, 1, cx, cy, Math.max(rx, ry));
      rg.addColorStop(0.0, col);
      rg.addColorStop(0.55, col);
      rg.addColorStop(1.0, "rgba(0,0,0,0)");
      g.fillStyle = rg;
      g.beginPath();
      g.ellipse(cx, cy, rx, ry, 0, 0, Math.PI * 2);
      g.fill();
      g.restore();
    };
    drawSoftbox(ew * 0.25, eh * 0.22, 48, 22, "#FFF7ED", 0.95);
    drawSoftbox(ew * 0.72, eh * 0.28, 42, 20, "#E0F2FE", 0.85);
    drawSoftbox(ew * 0.50, eh * 0.12, 65, 16, "#FFFFFF", 0.90);
    drawSoftbox(ew * 0.15, eh * 0.46, 36, 14, "#FDE68A", 0.65);

    const tex = new THREE.CanvasTexture(c);
    if (typeof THREE.EquirectangularReflectionMapping !== "undefined") {
      tex.mapping = THREE.EquirectangularReflectionMapping;
    }
    if (typeof THREE.PMREMGenerator === "function") {
      const pmrem = new THREE.PMREMGenerator(renderer);
      if (typeof pmrem.compileEquirectangularShader === "function") {
        pmrem.compileEquirectangularShader();
      }
      const rt = pmrem.fromEquirectangular(tex);
      tex.dispose();
      pmrem.dispose();
      __threeEnvMap = rt ? rt.texture : null;
    } else {
      __threeEnvMap = tex;
    }
  } catch (_) {
    __threeEnvMap = null;
  }
  return __threeEnvMap;
}

function getSharedThreeRenderer(W, H, isExportMode) {
  if (!ensureThreeLoaded()) return null;
  try {
    if (__threeRenderer) {
      const ctxGl = __threeRenderer.getContext();
      if (ctxGl && typeof ctxGl.isContextLost === "function" && ctxGl.isContextLost()) {
        resetThreeContext();
      }
    }
    if (!__threeCanvas) {
      __threeCanvas = createWorkCanvas(W, H);
      if (!__threeCanvas.style) __threeCanvas.style = {};
      if (typeof __threeCanvas.addEventListener === "function") {
        __threeCanvas.addEventListener("webglcontextlost", (e) => { e.preventDefault(); resetThreeContext(); }, false);
      }
      __threeRenderer = new THREE.WebGLRenderer({
        canvas: __threeCanvas,
        antialias: true,
        alpha: true,
        preserveDrawingBuffer: true,
        powerPreference: "high-performance"
      });
      __threeRenderer.setPixelRatio(1);
      detectGpuProfile(__threeRenderer.getContext());
      __threeRenderer.shadowMap.type = THREE.PCFSoftShadowMap;
      if (typeof THREE.ACESFilmicToneMapping !== "undefined") {
        __threeRenderer.toneMapping = THREE.ACESFilmicToneMapping;
        __threeRenderer.toneMappingExposure = 1.15;
      }
      if (typeof THREE.SRGBColorSpace !== "undefined" && "outputColorSpace" in __threeRenderer) {
        __threeRenderer.outputColorSpace = THREE.SRGBColorSpace;
      } else if (typeof THREE.sRGBEncoding !== "undefined") {
        __threeRenderer.outputEncoding = THREE.sRGBEncoding;
      }
      __threeW = W;
      __threeH = H;
    }
    __threeRenderer.shadowMap.enabled = !shouldUseLightPreview(!!isExportMode);
    if (__threeW !== W || __threeH !== H) {
      __threeRenderer.setSize(W, H, false);
      __threeW = W;
      __threeH = H;
    }
    return __threeRenderer;
  } catch (_) {
    return null;
  }
}

function getPooledThreeGeo(key, factoryFn) {
  let g = __threeGeoCache.get(key);
  if (g) return g;
  g = factoryFn();
  if (__threeGeoCache.size >= 200) {
    const firstKey = __threeGeoCache.keys().next().value;
    const old = __threeGeoCache.get(firstKey);
    try { old && old.dispose(); } catch (_) {}
    __threeGeoCache.delete(firstKey);
  }
  __threeGeoCache.set(key, g);
  return g;
}

// =======================================================
// PROCEDURAL PBR TEXTURE & MATERIAL FACTORY (100% OFFLINE)
// =======================================================
function getProceduralPbrTexture(type, primaryCol, secondaryCol, scale) {
  const key = type + "|" + (primaryCol || "") + "|" + (secondaryCol || "") + "|" + Math.round((scale || 1) * 10);
  let cached = __threeTexCache.get(key);
  if (cached) return cached;

  const sz = 128;
  const c = createWorkCanvas(sz, sz);
  const g = c.getContext("2d");
  const c1 = primaryCol || "#CCCCCC";
  const c2 = secondaryCol || "#888888";

  g.fillStyle = c1;
  g.fillRect(0, 0, sz, sz);

  // Deterministic PRNG for texture generation
  let seed = 0x517cc1b7;
  for (let i = 0; i < key.length; i++) seed = ((seed << 5) - seed + key.charCodeAt(i)) | 0;
  const nextRnd = () => {
    seed = (seed + 0x6D2B79F5) | 0;
    let t = Math.imul(seed ^ (seed >>> 15), 1 | seed);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };

  if (type === "wood") {
    for (let y = 0; y < sz; y++) {
      const wave = Math.sin(y * 0.22 + Math.sin(y * 0.06) * 2.5) * 0.5 + 0.5;
      g.fillStyle = c2;
      g.globalAlpha = 0.12 + wave * 0.26;
      g.fillRect(0, y, sz, 1);
    }
    g.globalAlpha = 0.14;
    for (let i = 0; i < 65; i++) {
      g.fillStyle = nextRnd() > 0.5 ? c2 : "#000000";
      g.fillRect(nextRnd() * sz, nextRnd() * sz, 18 + nextRnd() * 40, 1 + nextRnd() * 1.5);
    }
  } else if (type === "marble") {
    for (let y = 0; y < sz; y += 2) {
      for (let x = 0; x < sz; x += 2) {
        const v = Math.sin((x * 0.06 + y * 0.09) + Math.sin(x * 0.05) * 2.2 + Math.cos(y * 0.05) * 2.2);
        const vein = Math.pow(Math.abs(v), 0.35);
        g.fillStyle = c2;
        g.globalAlpha = (1 - vein) * 0.55;
        g.fillRect(x, y, 2, 2);
      }
    }
  } else if (type === "brushed") {
    for (let y = 0; y < sz; y++) {
      g.fillStyle = (y % 2 === 0) ? "#FFFFFF" : "#000000";
      g.globalAlpha = 0.03 + nextRnd() * 0.05;
      g.fillRect(0, y, sz, 1);
    }
  } else if (type === "fabric") {
    g.fillStyle = c2;
    for (let y = 0; y < sz; y += 4) {
      g.globalAlpha = 0.14;
      g.fillRect(0, y, sz, 2);
    }
    for (let x = 0; x < sz; x += 4) {
      g.globalAlpha = 0.14;
      g.fillRect(x, 0, 2, sz);
    }
  } else {
    // Granular noise (clay, soil, moss, stone, concrete)
    const count = type === "clay" ? 320 : 650;
    for (let i = 0; i < count; i++) {
      const x = nextRnd() * sz;
      const y = nextRnd() * sz;
      const r = 1 + nextRnd() * (type === "stone" ? 4.2 : 2.6);
      g.fillStyle = nextRnd() > 0.45 ? c2 : "#FFFFFF";
      g.globalAlpha = type === "clay" ? (0.04 + nextRnd() * 0.06) : (0.12 + nextRnd() * 0.22);
      g.beginPath();
      g.arc(x, y, r, 0, Math.PI * 2);
      g.fill();
    }
  }
  g.globalAlpha = 1;

  const tex = new THREE.CanvasTexture(c);
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.RepeatWrapping;
  const rep = scale || 1;
  tex.repeat.set(rep, rep);
  if (__threeTexCache.size >= 96) {
    const firstKey = __threeTexCache.keys().next().value;
    const old = __threeTexCache.get(firstKey);
    try { old && old.dispose(); } catch (_) {}
    __threeTexCache.delete(firstKey);
  }
  __threeTexCache.set(key, tex);
  return tex;
}

function getPooledStdMat(opts) {
  const o = opts || {};
  if (o.isMaterial) return o;
  if (typeof o === "string") {
    return createPbrMaterial(o, {});
  }
  if (o.material && typeof o.material === "string") {
    return createPbrMaterial(o.material, o);
  }
  if (o.material && o.material.isMaterial) {
    return o.material;
  }
  const c = String(o.color || "#E2E8F0");
  const e = String(o.emissive || "#000000");
  const ei = Math.round((o.emissiveIntensity || 0) * 100);
  const r = Math.round((o.roughness !== undefined ? o.roughness : 0.45) * 100);
  const m = Math.round((o.metalness !== undefined ? o.metalness : 0.1) * 100);
  const f = o.flatShading ? 1 : 0;
  const tr = o.transparent ? 1 : 0;
  const op = Math.round((o.opacity !== undefined ? o.opacity : 1) * 100);
  const envI = Math.round((o.envMapIntensity !== undefined ? o.envMapIntensity : 1.1) * 100);
  const texKey = o._texKey || "";
  const bumpS = Math.round((o.bumpScale || 0) * 1000);
  const key = c + "|" + e + "|" + ei + "|" + r + "|" + m + "|" + f + "|" + tr + "|" + op + "|" + envI + "|" + texKey + "|" + bumpS;
  let mat = __threeMatCache.get(key);
  if (mat) return mat;

  const matParams = {
    color: c,
    emissive: e,
    emissiveIntensity: o.emissiveIntensity || 0,
    roughness: o.roughness !== undefined ? o.roughness : 0.45,
    metalness: o.metalness !== undefined ? o.metalness : 0.1,
    flatShading: !!o.flatShading,
    transparent: !!o.transparent,
    opacity: o.opacity !== undefined ? o.opacity : 1,
    envMapIntensity: o.envMapIntensity !== undefined ? o.envMapIntensity : 1.1
  };
  if (o.map) matParams.map = o.map;
  if (o.bumpMap) {
    matParams.bumpMap = o.bumpMap;
    matParams.bumpScale = o.bumpScale !== undefined ? o.bumpScale : 0.02;
  }
  if (o.roughnessMap) matParams.roughnessMap = o.roughnessMap;

  if (o.physical && typeof THREE.MeshPhysicalMaterial === "function") {
    if (o.clearcoat !== undefined) matParams.clearcoat = o.clearcoat;
    if (o.clearcoatRoughness !== undefined) matParams.clearcoatRoughness = o.clearcoatRoughness;
    if (o.transmission !== undefined) matParams.transmission = o.transmission;
    if (o.ior !== undefined) matParams.ior = o.ior;
    mat = new THREE.MeshPhysicalMaterial(matParams);
  } else {
    mat = new THREE.MeshStandardMaterial(matParams);
  }

  if (__threeMatCache.size >= 160) {
    const firstKey = __threeMatCache.keys().next().value;
    const old = __threeMatCache.get(firstKey);
    try { old && old.dispose(); } catch (_) {}
    __threeMatCache.delete(firstKey);
  }
  __threeMatCache.set(key, mat);
  return mat;
}

function createPbrMaterial(presetName, customOpts) {
  if (!ensureThreeLoaded()) return null;
  const o = customOpts || {};
  const p = String(presetName || "clay").toLowerCase().trim();

  if (p === "clay" || p === "pixarmatte" || p === "pixar_matte") {
    const col = o.color || "#F4845F";
    const tex = getProceduralPbrTexture("clay", col, "#000000", o.scale || 2);
    return getPooledStdMat({
      color: col,
      roughness: o.roughness !== undefined ? o.roughness : 0.62,
      metalness: 0.03,
      physical: true,
      clearcoat: 0.14,
      clearcoatRoughness: 0.55,
      bumpMap: tex,
      bumpScale: o.bumpScale !== undefined ? o.bumpScale : 0.012,
      envMapIntensity: 0.95,
      _texKey: "clay:" + col
    });
  }
  if (p === "wood") {
    const col = o.color || "#A47148";
    const grain = o.grainColor || "#583101";
    const tex = getProceduralPbrTexture("wood", col, grain, o.scale || 1.5);
    return getPooledStdMat({
      color: "#FFFFFF",
      map: tex,
      bumpMap: tex,
      bumpScale: o.bumpScale !== undefined ? o.bumpScale : 0.025,
      roughness: o.roughness !== undefined ? o.roughness : 0.52,
      metalness: 0.04,
      physical: true,
      clearcoat: 0.22,
      clearcoatRoughness: 0.4,
      _texKey: "wood:" + col + ":" + grain
    });
  }
  if (p === "marble") {
    const col = o.color || "#F8FAFC";
    const vein = o.veinColor || "#94A3B8";
    const tex = getProceduralPbrTexture("marble", col, vein, o.scale || 1.2);
    return getPooledStdMat({
      color: "#FFFFFF",
      map: tex,
      bumpMap: tex,
      bumpScale: 0.008,
      roughness: o.roughness !== undefined ? o.roughness : 0.14,
      metalness: 0.08,
      physical: true,
      clearcoat: 0.75,
      clearcoatRoughness: 0.12,
      envMapIntensity: 1.35,
      _texKey: "marble:" + col + ":" + vein
    });
  }
  if (p === "gold") {
    const col = o.color || "#FFD166";
    const tex = getProceduralPbrTexture("brushed", col, "#B45309", 2);
    return getPooledStdMat({
      color: col,
      roughness: o.roughness !== undefined ? o.roughness : 0.18,
      metalness: o.metalness !== undefined ? o.metalness : 0.96,
      bumpMap: tex,
      bumpScale: 0.005,
      envMapIntensity: 1.75,
      _texKey: "gold:" + col
    });
  }
  if (p === "brass") {
    const col = o.color || "#D4A359";
    const tex = getProceduralPbrTexture("brushed", col, "#78350F", 2.5);
    return getPooledStdMat({
      color: col,
      roughness: o.roughness !== undefined ? o.roughness : 0.28,
      metalness: o.metalness !== undefined ? o.metalness : 0.92,
      bumpMap: tex,
      bumpScale: 0.009,
      envMapIntensity: 1.45,
      _texKey: "brass:" + col
    });
  }
  if (p === "chrome" || p === "silver") {
    const col = o.color || "#E2E8F0";
    return getPooledStdMat({
      color: col,
      roughness: o.roughness !== undefined ? o.roughness : 0.08,
      metalness: o.metalness !== undefined ? o.metalness : 0.98,
      envMapIntensity: 1.9,
      _texKey: "chrome:" + col
    });
  }
  if (p === "glass") {
    const col = o.color || "#E0F2FE";
    return getPooledStdMat({
      color: col,
      roughness: o.roughness !== undefined ? o.roughness : 0.06,
      metalness: 0.12,
      transparent: true,
      opacity: o.opacity !== undefined ? o.opacity : 0.42,
      physical: true,
      clearcoat: 1.0,
      clearcoatRoughness: 0.05,
      ior: 1.52,
      envMapIntensity: 2.0,
      _texKey: "glass:" + col
    });
  }
  if (p === "frostedglass" || p === "frosted_glass") {
    const col = o.color || "#F1F5F9";
    const tex = getProceduralPbrTexture("clay", col, "#CBD5E1", 3);
    return getPooledStdMat({
      color: col,
      roughness: o.roughness !== undefined ? o.roughness : 0.38,
      metalness: 0.08,
      transparent: true,
      opacity: o.opacity !== undefined ? o.opacity : 0.68,
      bumpMap: tex,
      bumpScale: 0.008,
      physical: true,
      clearcoat: 0.6,
      clearcoatRoughness: 0.25,
      envMapIntensity: 1.4,
      _texKey: "frosted:" + col
    });
  }
  if (p === "water") {
    const col = o.color || "#38BDF8";
    return getPooledStdMat({
      color: col,
      emissive: o.emissive || "#0369A1",
      emissiveIntensity: o.emissiveIntensity !== undefined ? o.emissiveIntensity : 0.22,
      roughness: 0.06,
      metalness: 0.35,
      transparent: true,
      opacity: o.opacity !== undefined ? o.opacity : 0.86,
      physical: true,
      clearcoat: 1.0,
      clearcoatRoughness: 0.04,
      envMapIntensity: 1.85,
      _texKey: "water:" + col
    });
  }
  if (p === "soil" || p === "earth") {
    const col = o.color || "#5C4033";
    const tex = getProceduralPbrTexture("soil", col, "#2B1B12", o.scale || 2.5);
    return getPooledStdMat({
      color: "#FFFFFF",
      map: tex,
      bumpMap: tex,
      bumpScale: 0.045,
      roughness: 0.92,
      metalness: 0.02,
      _texKey: "soil:" + col
    });
  }
  if (p === "moss") {
    const col = o.color || "#3F7D20";
    const tex = getProceduralPbrTexture("moss", col, "#1E4611", o.scale || 3);
    return getPooledStdMat({
      color: "#FFFFFF",
      map: tex,
      bumpMap: tex,
      bumpScale: 0.038,
      roughness: 0.86,
      metalness: 0.02,
      _texKey: "moss:" + col
    });
  }
  if (p === "stone" || p === "concrete") {
    const col = o.color || (p === "concrete" ? "#94A3B8" : "#64748B");
    const tex = getProceduralPbrTexture("stone", col, "#334155", o.scale || 2);
    return getPooledStdMat({
      color: "#FFFFFF",
      map: tex,
      bumpMap: tex,
      bumpScale: p === "concrete" ? 0.022 : 0.04,
      roughness: 0.78,
      metalness: 0.05,
      _texKey: p + ":" + col
    });
  }
  if (p === "fabric") {
    const col = o.color || "#6366F1";
    const tex = getProceduralPbrTexture("fabric", col, "#1E1B4B", o.scale || 3.5);
    return getPooledStdMat({
      color: "#FFFFFF",
      map: tex,
      bumpMap: tex,
      bumpScale: 0.025,
      roughness: 0.85,
      metalness: 0.02,
      _texKey: "fabric:" + col
    });
  }
  if (p === "emissiveglow" || p === "emissive_glow" || p === "glow") {
    const col = o.color || "#38BDF8";
    return getPooledStdMat({
      color: col,
      emissive: o.emissive || col,
      emissiveIntensity: o.emissiveIntensity !== undefined ? o.emissiveIntensity : 1.65,
      roughness: 0.2,
      metalness: 0.1,
      _texKey: "glow:" + col
    });
  }
  return getPooledStdMat(o);
}

const STUDIO3D_MAT_FACTORY = Object.freeze({
  create: (preset, opts) => createPbrMaterial(preset, opts),
  clay: (opts) => createPbrMaterial("clay", opts),
  pixarMatte: (opts) => createPbrMaterial("pixarMatte", opts),
  wood: (opts) => createPbrMaterial("wood", opts),
  marble: (opts) => createPbrMaterial("marble", opts),
  brass: (opts) => createPbrMaterial("brass", opts),
  gold: (opts) => createPbrMaterial("gold", opts),
  chrome: (opts) => createPbrMaterial("chrome", opts),
  glass: (opts) => createPbrMaterial("glass", opts),
  frostedGlass: (opts) => createPbrMaterial("frostedGlass", opts),
  water: (opts) => createPbrMaterial("water", opts),
  soil: (opts) => createPbrMaterial("soil", opts),
  moss: (opts) => createPbrMaterial("moss", opts),
  stone: (opts) => createPbrMaterial("stone", opts),
  fabric: (opts) => createPbrMaterial("fabric", opts),
  concrete: (opts) => createPbrMaterial("concrete", opts),
  emissiveGlow: (opts) => createPbrMaterial("emissiveGlow", opts)
});

// =======================================================
// 7 STUDIO LIGHTING PRESETS
// =======================================================
const STUDIO3D_LIGHTING_PRESETS = Object.freeze({
  golden_hour: {
    skyTop: "#1B1938", skyHorizon: "#F28C52", fogColor: "#E89B6C", fogDensity: 0.015,
    hemiSky: "#FFE3B3", hemiGround: "#4A3525", hemiIntensity: 0.85,
    sunColor: "#FFB35C", sunIntensity: 1.85, sunPos: [15, 11, 12],
    rimColor: "#FF6B6B", rimIntensity: 0.65, exposure: 1.18
  },
  pixar_studio: {
    skyTop: "#131C31", skyHorizon: "#38598B", fogColor: "#253A5E", fogDensity: 0.010,
    hemiSky: "#E8F4FF", hemiGround: "#483C4E", hemiIntensity: 1.0,
    sunColor: "#FFF5E4", sunIntensity: 1.65, sunPos: [11, 18, 13],
    rimColor: "#72DDF7", rimIntensity: 0.85, exposure: 1.22
  },
  moonlight_cinema: {
    skyTop: "#050B14", skyHorizon: "#16325B", fogColor: "#0F2342", fogDensity: 0.018,
    hemiSky: "#78A6C8", hemiGround: "#0A111B", hemiIntensity: 0.65,
    sunColor: "#9AD0EC", sunIntensity: 1.35, sunPos: [-12, 16, 10],
    rimColor: "#38BDF8", rimIntensity: 0.90, exposure: 1.05
  },
  warm_editorial: {
    skyTop: "#2B2118", skyHorizon: "#C6A992", fogColor: "#B79B84", fogDensity: 0.011,
    hemiSky: "#FFF8F0", hemiGround: "#5E4B3C", hemiIntensity: 0.95,
    sunColor: "#FFE8CC", sunIntensity: 1.55, sunPos: [10, 17, 14],
    rimColor: "#F4A261", rimIntensity: 0.55, exposure: 1.16
  },
  neon_noir: {
    skyTop: "#05050A", skyHorizon: "#1A102E", fogColor: "#110B22", fogDensity: 0.020,
    hemiSky: "#7B2CBF", hemiGround: "#090814", hemiIntensity: 0.60,
    sunColor: "#00F5D4", sunIntensity: 1.40, sunPos: [10, 14, 10],
    rimColor: "#FF2A85", rimIntensity: 1.15, exposure: 1.14
  },
  sunlit_botanical: {
    skyTop: "#0F291E", skyHorizon: "#65A37E", fogColor: "#4D8464", fogDensity: 0.014,
    hemiSky: "#E6FCEB", hemiGround: "#2D3A27", hemiIntensity: 0.95,
    sunColor: "#FFF3B0", sunIntensity: 1.80, sunPos: [13, 19, 10],
    rimColor: "#80ED99", rimIntensity: 0.72, exposure: 1.20
  },
  apple_keynote: {
    skyTop: "#07090E", skyHorizon: "#182232", fogColor: "#101622", fogDensity: 0.012,
    hemiSky: "#E2E8F0", hemiGround: "#0F172A", hemiIntensity: 0.90,
    sunColor: "#FFFFFF", sunIntensity: 1.75, sunPos: [10, 20, 14],
    rimColor: "#60A5FA", rimIntensity: 0.85, exposure: 1.18
  }
});

function getPooledSkyMesh(skyTop, skyHorizon, sunColor) {
  if (!__threeSkyMesh) {
    const skyGeo = new THREE.SphereGeometry(140, 20, 14);
    __threeSkyMat = new THREE.ShaderMaterial({
      side: THREE.BackSide,
      depthWrite: false,
      uniforms: {
        topColor: { value: new THREE.Color(skyTop) },
        bottomColor: { value: new THREE.Color(skyHorizon) },
        sunDir: { value: new THREE.Vector3(0.55, 0.45, -0.6).normalize() },
        sunColor: { value: new THREE.Color(sunColor || "#FFE7BA") }
      },
      vertexShader: "varying vec3 vWorldPos; void main(){ vec4 wp = modelMatrix * vec4(position, 1.0); vWorldPos = wp.xyz; gl_Position = projectionMatrix * viewMatrix * wp; }",
      fragmentShader: "uniform vec3 topColor; uniform vec3 bottomColor; uniform vec3 sunDir; uniform vec3 sunColor; varying vec3 vWorldPos; void main(){ vec3 d = normalize(vWorldPos); float h = clamp(d.y * 1.45 + 0.12, 0.0, 1.0); vec3 col = mix(bottomColor, topColor, pow(h, 0.65)); float s = max(dot(d, sunDir), 0.0); col += sunColor * (pow(s, 36.0) * 0.65 + pow(s, 6.0) * 0.14); gl_FragColor = vec4(col, 1.0); }"
    });
    __threeSkyMesh = new THREE.Mesh(skyGeo, __threeSkyMat);
  } else {
    __threeSkyMat.uniforms.topColor.value.set(skyTop);
    __threeSkyMat.uniforms.bottomColor.value.set(skyHorizon);
    __threeSkyMat.uniforms.sunColor.value.set(sunColor || "#FFE7BA");
  }
  return __threeSkyMesh;
}

function disposeEphemeralObjects(sceneObj) {
  if (!sceneObj) return;
  sceneObj.traverse((child) => {
    if (child.userData && child.userData.__ephemeralGeo && child.geometry && typeof child.geometry.dispose === "function") {
      child.geometry.dispose();
    }
    if (child.userData && child.userData.__ephemeralMat && child.material) {
      if (Array.isArray(child.material)) child.material.forEach((m) => m && m.dispose && m.dispose());
      else if (typeof child.material.dispose === "function") child.material.dispose();
    }
    if (child.userData && child.userData.__ephemeralTex && child.userData.__ephemeralTex.dispose) {
      child.userData.__ephemeralTex.dispose();
    }
  });
  sceneObj.clear();
}

function makeStudio3DApi(W, H, t, p, frame, fps, rand, isExportMode) {
  const springPop = (prog, delay) => {
    const localP = clampNum((prog - (delay || 0)) / Math.max(0.001, 1 - (delay || 0)), 0, 1);
    return spring({ frame: localP * fps * 0.85, fps, config: { damping: 12, stiffness: 170, mass: 0.9 } });
  };

  function createScene(opts) {
    const rawOpts = opts || {};
    const presetCfg = rawOpts.lightingPreset && STUDIO3D_LIGHTING_PRESETS[rawOpts.lightingPreset]
      ? STUDIO3D_LIGHTING_PRESETS[rawOpts.lightingPreset]
      : {};
    const o = Object.assign({}, presetCfg, rawOpts);

    const renderer = getSharedThreeRenderer(W, H, !!isExportMode);
    if (!renderer) {
      const noop = () => null;
      return {
        available: false,
        mat: STUDIO3D_MAT_FACTORY,
        cam3D: {
          splineDolly() {}, orbit() {}, pan() {}, tilt() {}, focusOn() {},
          shake() {}, handheld() {}, autoFrame() {}, dof() {}
        },
        addLightingPreset: noop,
        addTerrain: noop, addVilla: noop, addBuilding: noop,
        addTree: noop, addPool: noop, addExtrude: noop, addBeveledExtrude: noop,
        addBox: noop, addRoundedBox: noop, addSphere: noop, addCylinder: noop,
        addTubePath: noop, addLathe: noop, addContactShadow: noop,
        addVolumetricBeam: noop, addParticleField3D: noop,
        addCharacter3D: noop, addPlant3D: noop, addFloatingCard3D: noop,
        addLight: noop, addGlowOrb: noop, addGroup: noop,
        renderTo(targetCtx) {
          targetCtx.save();
          targetCtx.fillStyle = "#101724";
          targetCtx.fillRect(0, 0, W, H);
          targetCtx.restore();
        }
      };
    }

    if (o.exposure !== undefined && typeof THREE.ACESFilmicToneMapping !== "undefined") {
      renderer.toneMappingExposure = o.exposure;
    }

    const useLight = shouldUseLightPreview(!!isExportMode);
    if (!__threeScene) __threeScene = new THREE.Scene();
    else __threeScene.clear();
    const scene = __threeScene;
    scene.fog = null;

    // Attach Studio PBR HDRI Environment Map for realistic metallic/glass/ceramic reflections
    const envMap = getSharedStudioEnvMap(renderer);
    if (envMap && o.envMap !== false) {
      scene.environment = envMap;
    }

    let skyTop = o.skyTop || "#10203A";
    let skyHorizon = o.skyHorizon || "#6FA8DC";
    let fogColor = o.fogColor || skyHorizon;
    let fogDensity = o.fogDensity !== undefined ? o.fogDensity : 0.015;
    if (o.transparent !== true && fogDensity > 0) {
      scene.fog = new THREE.FogExp2(fogColor, fogDensity);
    }

    if (o.transparent !== true && o.sky !== false) {
      scene.add(getPooledSkyMesh(skyTop, skyHorizon, o.sunColor || "#FFE7BA"));
    }

    // PBR Lighting Rig: Hemisphere + Sun Directional (Adaptive Shadow Map) + Rim Light
    const hemi = new THREE.HemisphereLight(o.hemiSky || "#D9ECFF", o.hemiGround || "#3C4654", o.hemiIntensity !== undefined ? o.hemiIntensity : 0.9);
    scene.add(hemi);

    const sun = new THREE.DirectionalLight(o.sunColor || "#FFF1D6", o.sunIntensity !== undefined ? o.sunIntensity : 1.6);
    const sunPos = o.sunPos || [12, 18, 10];
    sun.position.set(sunPos[0], sunPos[1], sunPos[2]);
    const enableShadows = o.shadows !== false && !useLight;
    sun.castShadow = enableShadows;
    const shadowSize = isExportMode ? 2048 : 512;
    sun.shadow.mapSize.width = shadowSize;
    sun.shadow.mapSize.height = shadowSize;
    const ext = o.shadowExtent || 16;
    sun.shadow.camera.near = 1;
    sun.shadow.camera.far = 65;
    sun.shadow.camera.left = -ext;
    sun.shadow.camera.right = ext;
    sun.shadow.camera.top = ext;
    sun.shadow.camera.bottom = -ext;
    sun.shadow.bias = -0.0005;
    scene.add(sun);

    const rim = new THREE.DirectionalLight(o.rimColor || "#7AC8FF", o.rimIntensity !== undefined ? o.rimIntensity : 0.65);
    rim.position.set(-10, 9, -12);
    scene.add(rim);

    function addLightingPreset(presetName, customPresetOpts) {
      const pCfg = Object.assign({}, STUDIO3D_LIGHTING_PRESETS[presetName] || STUDIO3D_LIGHTING_PRESETS.pixar_studio, customPresetOpts || {});
      hemi.color.set(pCfg.hemiSky);
      hemi.groundColor.set(pCfg.hemiGround);
      hemi.intensity = pCfg.hemiIntensity;
      sun.color.set(pCfg.sunColor);
      sun.intensity = pCfg.sunIntensity;
      if (pCfg.sunPos) sun.position.set(pCfg.sunPos[0], pCfg.sunPos[1], pCfg.sunPos[2]);
      rim.color.set(pCfg.rimColor);
      rim.intensity = pCfg.rimIntensity;
      if (pCfg.exposure !== undefined) renderer.toneMappingExposure = pCfg.exposure;
      if (o.transparent !== true && pCfg.fogDensity > 0) {
        scene.fog = new THREE.FogExp2(pCfg.fogColor, pCfg.fogDensity);
      }
      if (o.transparent !== true && o.sky !== false && __threeSkyMat) {
        __threeSkyMat.uniforms.topColor.value.set(pCfg.skyTop);
        __threeSkyMat.uniforms.bottomColor.value.set(pCfg.skyHorizon);
        __threeSkyMat.uniforms.sunColor.value.set(pCfg.sunColor);
      }
      return { hemi, sun, rim };
    }

    const aspect = W / Math.max(1, H);
    // Auto widen vertical FOV slightly on portrait 9:16 so 3D scenes stay framed properly
    const defaultFov = aspect < 0.8 ? 48 : 42;
    const camera = new THREE.PerspectiveCamera(o.fov || defaultFov, aspect, 0.1, 280);
    camera.position.set(10, 8, 14);
    camera.lookAt(0, 1.2, 0);
    const lookTarget = new THREE.Vector3(0, 1.2, 0);
    let dofBlurAmount = 0;

    const applyShakeOffset = (shakeAmt, speed) => {
      if (!shakeAmt || shakeAmt <= 0) return;
      const spd = speed || 1.35;
      const nx = (Math.sin(t * 2.3 * spd) * 0.6 + Math.cos(t * 5.1 * spd) * 0.4) * shakeAmt;
      const ny = (Math.cos(t * 1.9 * spd) * 0.6 + Math.sin(t * 4.7 * spd) * 0.4) * shakeAmt * 0.8;
      const nz = Math.sin(t * 1.7 * spd) * shakeAmt * 0.5;
      camera.position.x += nx;
      camera.position.y += ny;
      camera.position.z += nz;
    };

    const cam3D = {
      splineDolly(progress, controlPts, targetPt, opts) {
        const co = opts || {};
        if (!Array.isArray(controlPts) || controlPts.length < 2) return;
        const vecs = controlPts.map((pt) => new THREE.Vector3(pt[0], pt[1], pt[2]));
        const curve = new THREE.CatmullRomCurve3(vecs);
        const u = co.ease ? co.ease(clampNum(progress, 0, 1)) : ease.apple(clampNum(progress, 0, 1));
        const pos = curve.getPoint(u);
        const breath = co.breath !== undefined ? co.breath : 0.08;
        camera.position.set(
          pos.x + Math.sin(t * 1.1) * breath,
          pos.y + Math.cos(t * 0.85) * breath * 0.7,
          pos.z
        );
        if (co.shake) applyShakeOffset(co.shake, co.shakeSpeed);
        if (typeof targetPt === "function") {
          const tp = targetPt(u);
          if (tp) lookTarget.set(tp[0], tp[1], tp[2]);
        } else if (Array.isArray(targetPt)) {
          lookTarget.set(targetPt[0], targetPt[1], targetPt[2]);
        }
        camera.lookAt(lookTarget);
      },
      orbit(progress, center, radius, height, startAz, endAz, opts) {
        const co = opts || {};
        const c = center || [0, 1, 0];
        const u = co.ease ? co.ease(clampNum(progress, 0, 1)) : ease.apple(clampNum(progress, 0, 1));
        const az = lerpNum(startAz !== undefined ? startAz : -0.6, endAz !== undefined ? endAz : 0.9, u);
        let r = Array.isArray(radius) ? lerpNum(radius[0], radius[1], u) : (radius || 14);
        if (co.autoAspect !== false && aspect < 0.8) r *= 1.16;
        const h = Array.isArray(height) ? lerpNum(height[0], height[1], u) : (height !== undefined ? height : 7.5);
        camera.position.set(c[0] + Math.sin(az) * r, c[1] + h + Math.sin(t * 0.9) * 0.06, c[2] + Math.cos(az) * r);
        if (co.shake) applyShakeOffset(co.shake, co.shakeSpeed);
        lookTarget.set(c[0], c[1], c[2]);
        camera.lookAt(lookTarget);
      },
      pan(progress, fromPos, toPos, targetPos, opts) {
        const co = opts || {};
        const u = co.ease ? co.ease(clampNum(progress, 0, 1)) : ease.apple(clampNum(progress, 0, 1));
        camera.position.set(
          lerpNum(fromPos[0], toPos[0], u),
          lerpNum(fromPos[1], toPos[1], u),
          lerpNum(fromPos[2], toPos[2], u)
        );
        if (co.shake) applyShakeOffset(co.shake, co.shakeSpeed);
        if (targetPos) lookTarget.set(targetPos[0], targetPos[1], targetPos[2]);
        camera.lookAt(lookTarget);
      },
      tilt(progress, fromPitch, toPitch, dist) {
        const u = ease.apple(clampNum(progress, 0, 1));
        const pitch = lerpNum(fromPitch, toPitch, u);
        const d = dist || 10;
        lookTarget.set(camera.position.x, camera.position.y + Math.sin(pitch) * d, camera.position.z - Math.cos(pitch) * d);
        camera.lookAt(lookTarget);
      },
      focusOn(target, opts) {
        const co = opts || {};
        let dist = co.distance || 8.5;
        if (co.autoAspect !== false && aspect < 0.8) dist *= 1.18;
        const az = co.azimuth !== undefined ? co.azimuth : 0.45;
        const elev = co.elevation !== undefined ? co.elevation : 0.36;
        const sp = co.progress !== undefined ? ease.apple(clampNum(co.progress, 0, 1)) : 1;
        const tx = target[0], ty = target[1], tz = target[2];
        const gx = tx + Math.sin(az) * Math.cos(elev) * dist;
        const gy = ty + Math.sin(elev) * dist;
        const gz = tz + Math.cos(az) * Math.cos(elev) * dist;
        camera.position.lerp(new THREE.Vector3(gx, gy, gz), sp);
        lookTarget.lerp(new THREE.Vector3(tx, ty, tz), sp);
        if (co.shake) applyShakeOffset(co.shake, co.shakeSpeed);
        camera.lookAt(lookTarget);
      },
      shake(intensity, speed) {
        applyShakeOffset(intensity !== undefined ? intensity : 0.08, speed || 1.4);
        camera.lookAt(lookTarget);
      },
      handheld(intensity, speed) {
        applyShakeOffset(intensity !== undefined ? intensity : 0.06, speed || 1.1);
        camera.lookAt(lookTarget);
      },
      autoFrame(target, opts) {
        const co = opts || {};
        const subjectRadius = co.radius || 3.5;
        const fovRad = (camera.fov * Math.PI) / 180;
        const minFov = aspect < 1 ? fovRad * aspect : fovRad;
        const idealDist = (subjectRadius / Math.sin(Math.max(0.15, minFov * 0.5))) * (co.padding || 1.18);
        this.focusOn(target || [0, 1.2, 0], Object.assign({}, co, { distance: idealDist, autoAspect: false }));
      },
      dof(opts) {
        const co = opts || {};
        dofBlurAmount = clampNum(co.aperture !== undefined ? co.aperture : (co.blur || 0), 0, 1);
      }
    };

    const boxGeo = (w, h, d) => getPooledThreeGeo("b:" + Math.round(w * 100) + ":" + Math.round(h * 100) + ":" + Math.round(d * 100), () => new THREE.BoxGeometry(w, h, d));
    const cylGeo = (rt, rb, h, s) => getPooledThreeGeo("c:" + Math.round(rt * 100) + ":" + Math.round(rb * 100) + ":" + Math.round(h * 100) + ":" + s, () => new THREE.CylinderGeometry(rt, rb, h, s));
    const coneGeo = (r, h, s) => getPooledThreeGeo("k:" + Math.round(r * 100) + ":" + Math.round(h * 100) + ":" + s, () => new THREE.ConeGeometry(r, h, s));
    const sphGeo = (r, ws, hs) => getPooledThreeGeo("s:" + Math.round(r * 100) + ":" + ws + ":" + hs, () => new THREE.SphereGeometry(r, ws, hs));

    function addContactShadow(pos, radius, opacity) {
      const r = radius || 1.4;
      const op = opacity !== undefined ? opacity : 0.34;
      const geo = getPooledThreeGeo("cshadow:" + Math.round(r * 100), () => new THREE.CircleGeometry(r, 24));
      const mat = getPooledStdMat({
        color: "#000000",
        roughness: 1,
        metalness: 0,
        transparent: true,
        opacity: op
      });
      const mesh = new THREE.Mesh(geo, mat);
      mesh.rotation.x = -Math.PI * 0.5;
      mesh.position.set(pos[0], (pos[1] || 0) + 0.012, pos[2]);
      scene.add(mesh);
      return mesh;
    }

    function addRoundedBox(pos, size, opts) {
      const cfg = opts || {};
      const w = size[0] || 1;
      const h = size[1] || 1;
      const d = size[2] || 1;
      const rad = Math.min(cfg.radius !== undefined ? cfg.radius : Math.min(w, h, d) * 0.16, Math.min(w, h, d) * 0.48);
      const segs = isExportMode ? 4 : 2;
      const key = "rbox:" + Math.round(w * 100) + ":" + Math.round(h * 100) + ":" + Math.round(d * 100) + ":" + Math.round(rad * 100) + ":" + segs;
      const geo = getPooledThreeGeo(key, () => {
        const hw = Math.max(0.01, w * 0.5 - rad);
        const hh = Math.max(0.01, h * 0.5 - rad);
        const shape = new THREE.Shape();
        shape.moveTo(-hw, -hh - rad);
        shape.lineTo(hw, -hh - rad);
        shape.absarc(hw, -hh, rad, -Math.PI * 0.5, 0, false);
        shape.lineTo(hw + rad, hh);
        shape.absarc(hw, hh, rad, 0, Math.PI * 0.5, false);
        shape.lineTo(-hw, hh + rad);
        shape.absarc(-hw, hh, rad, Math.PI * 0.5, Math.PI, false);
        shape.lineTo(-hw - rad, -hh);
        shape.absarc(-hw, -hh, rad, Math.PI, Math.PI * 1.5, false);
        const extrudeDepth = Math.max(0.02, d - rad * 2);
        const g = new THREE.ExtrudeGeometry(shape, {
          depth: extrudeDepth,
          bevelEnabled: true,
          bevelSegments: segs,
          steps: 1,
          bevelSize: rad,
          bevelThickness: rad
        });
        g.center();
        return g;
      });
      const mat = getPooledStdMat(cfg);
      const mesh = new THREE.Mesh(geo, mat);
      mesh.position.set(pos[0], pos[1], pos[2]);
      if (cfg.rot) mesh.rotation.set(cfg.rot[0], cfg.rot[1], cfg.rot[2]);
      if (cfg.progress !== undefined) {
        const pop = Math.max(0.001, springPop(cfg.progress, cfg.delay || 0));
        mesh.scale.set(pop, pop, pop);
      }
      mesh.castShadow = enableShadows && cfg.castShadow !== false;
      mesh.receiveShadow = enableShadows && cfg.receiveShadow !== false;
      scene.add(mesh);
      if (cfg.contactShadow) {
        addContactShadow([pos[0], 0, pos[2]], Math.max(w, d) * 0.65, 0.28);
      }
      return mesh;
    }

    function addTerrain(to) {
      const cfg = to || {};
      const grp = new THREE.Group();
      const size = cfg.size || 24;
      const th = cfg.thickness || 1.2;
      const mat = cfg.material ? getPooledStdMat(cfg) : getPooledStdMat({
        color: cfg.color || "#3B5E42",
        roughness: cfg.roughness !== undefined ? cfg.roughness : 0.88,
        metalness: 0.04
      });
      const base = new THREE.Mesh(boxGeo(size, th, size), mat);
      base.position.y = -th * 0.5;
      base.receiveShadow = enableShadows;
      grp.add(base);

      if (cfg.grid !== false) {
        const grid = new THREE.GridHelper(size, cfg.divisions || 16, cfg.gridCenter || "#88C9A1", cfg.gridColor || "#2A4230");
        grid.position.y = 0.015;
        grid.userData.__ephemeralGeo = true;
        grid.userData.__ephemeralMat = true;
        if (grid.material) {
          grid.material.transparent = true;
          grid.material.opacity = cfg.gridOpacity !== undefined ? cfg.gridOpacity : 0.32;
        }
        grp.add(grid);
      }
      if (cfg.pos) grp.position.set(cfg.pos[0], cfg.pos[1], cfg.pos[2]);
      scene.add(grp);
      return grp;
    }

    function addVilla(vo) {
      const cfg = vo || {};
      const grp = new THREE.Group();
      const pop = cfg.progress !== undefined ? Math.max(0.001, springPop(cfg.progress, cfg.delay || 0)) : 1;
      const w = cfg.width || 4.8;
      const h = cfg.height || 2.8;
      const d = cfg.depth || 3.8;
      const floors = clampNum(cfg.floors || 2, 1, 5);
      const wallMat = createPbrMaterial("concrete", { color: cfg.wallColor || "#F3EFE8", roughness: 0.62 });
      const woodMat = createPbrMaterial("wood", { color: cfg.woodColor || "#9C6B43" });
      const roofMat = getPooledStdMat({ color: cfg.roofColor || "#252B36", roughness: 0.42, metalness: 0.28 });
      const glassMat = getPooledStdMat({
        color: cfg.windowColor || "#9ED6FF",
        emissive: cfg.glowColor || "#FFB86C",
        emissiveIntensity: cfg.glowIntensity !== undefined ? cfg.glowIntensity : 0.52,
        roughness: 0.1,
        metalness: 0.4
      });

      const deck = new THREE.Mesh(boxGeo(w + 1.2, 0.28, d + 1.2), woodMat);
      deck.position.y = 0.14;
      deck.castShadow = enableShadows;
      deck.receiveShadow = enableShadows;
      grp.add(deck);

      for (let f = 0; f < floors; f++) {
        const fw = f === 0 ? w : w * 0.84;
        const fd = f === 0 ? d : d * 0.82;
        const fy = 0.28 + f * (h * 0.62) + (h * 0.31);
        const fPop = cfg.progress !== undefined ? Math.max(0.001, springPop(cfg.progress, (cfg.delay || 0) + f * 0.12)) : 1;
        const floorGrp = new THREE.Group();
        floorGrp.scale.set(fPop, fPop, fPop);

        const body = new THREE.Mesh(boxGeo(fw, h * 0.62, fd), wallMat);
        body.position.set(f === 1 ? -w * 0.06 : 0, fy, 0);
        body.castShadow = enableShadows;
        body.receiveShadow = enableShadows;
        floorGrp.add(body);

        const win = new THREE.Mesh(boxGeo(fw * 0.72, h * 0.38, 0.08), glassMat);
        win.position.set(body.position.x, fy + 0.04, fd * 0.5 + 0.01);
        floorGrp.add(win);

        const slab = new THREE.Mesh(boxGeo(fw + 0.75, 0.18, fd + 0.85), roofMat);
        slab.position.set(body.position.x, fy + h * 0.31 + 0.09, 0.12);
        slab.castShadow = enableShadows;
        slab.receiveShadow = enableShadows;
        floorGrp.add(slab);

        grp.add(floorGrp);
      }

      grp.scale.set(pop, pop, pop);
      if (cfg.pos) grp.position.set(cfg.pos[0], cfg.pos[1], cfg.pos[2]);
      if (cfg.rotY) grp.rotation.y = cfg.rotY;
      scene.add(grp);
      return grp;
    }

    function addTree(to) {
      const cfg = to || {};
      const grp = new THREE.Group();
      const sc = (cfg.scale || 1) * (cfg.progress !== undefined ? Math.max(0.001, springPop(cfg.progress, cfg.delay || 0)) : 1);
      const trunk = new THREE.Mesh(
        cylGeo(0.11, 0.18, 0.95, 8),
        createPbrMaterial("wood", { color: cfg.trunkColor || "#6E4732" })
      );
      trunk.position.y = 0.47;
      trunk.castShadow = enableShadows;
      grp.add(trunk);

      const leafMat = createPbrMaterial("moss", { color: cfg.leafColor || "#2E9E5B" });
      const tiers = cfg.tiers || 3;
      for (let i = 0; i < tiers; i++) {
        const cone = new THREE.Mesh(coneGeo(0.85 - i * 0.18, 1.15 - i * 0.12, 9), leafMat);
        cone.position.y = 1.15 + i * 0.55;
        cone.castShadow = enableShadows;
        cone.receiveShadow = enableShadows;
        grp.add(cone);
      }
      const sway = Math.sin(t * 1.8 + (cfg.pos ? cfg.pos[0] : 0)) * 0.038;
      grp.rotation.z = sway;
      grp.scale.set(sc, sc, sc);
      if (cfg.pos) grp.position.set(cfg.pos[0], cfg.pos[1], cfg.pos[2]);
      scene.add(grp);
      return grp;
    }

    function addPool(po) {
      const cfg = po || {};
      const grp = new THREE.Group();
      const pw = cfg.width || 4.2;
      const pd = cfg.depth || 2.4;
      const pop = cfg.progress !== undefined ? Math.max(0.001, springPop(cfg.progress, cfg.delay || 0)) : 1;

      const rimMesh = new THREE.Mesh(
        boxGeo(pw + 0.45, 0.24, pd + 0.45),
        createPbrMaterial("marble", { color: cfg.rimColor || "#E4E8EE" })
      );
      rimMesh.position.y = 0.12;
      rimMesh.receiveShadow = enableShadows;
      grp.add(rimMesh);

      const wSegX = isExportMode ? 24 : 12;
      const wSegY = isExportMode ? 16 : 8;
      const waterGeo = new THREE.PlaneGeometry(pw, pd, wSegX, wSegY);
      const posAttr = waterGeo.attributes.position;
      for (let i = 0; i < posAttr.count; i++) {
        const vx = posAttr.getX(i);
        const vy = posAttr.getY(i);
        const wave = Math.sin(vx * 3.2 + t * 3.4) * 0.025 + Math.cos(vy * 4.0 - t * 2.8) * 0.02;
        posAttr.setZ(i, wave);
      }
      waterGeo.computeVertexNormals();
      const waterMat = createPbrMaterial("water", { color: cfg.waterColor || "#22B8E6" });
      const water = new THREE.Mesh(waterGeo, waterMat);
      water.userData.__ephemeralGeo = true;
      water.rotation.x = -Math.PI * 0.5;
      water.position.y = 0.25;
      water.receiveShadow = enableShadows;
      grp.add(water);

      grp.scale.set(pop, pop, pop);
      if (cfg.pos) grp.position.set(cfg.pos[0], cfg.pos[1], cfg.pos[2]);
      scene.add(grp);
      return grp;
    }

    function addExtrude(points2D, eo) {
      const cfg = eo || {};
      if (!Array.isArray(points2D) || points2D.length < 3) return null;
      const shape = new THREE.Shape();
      shape.moveTo(points2D[0][0], points2D[0][1]);
      for (let i = 1; i < points2D.length; i++) shape.lineTo(points2D[i][0], points2D[i][1]);
      shape.closePath();
      const geo = new THREE.ExtrudeGeometry(shape, {
        depth: cfg.depth || 0.6,
        bevelEnabled: cfg.bevel !== false,
        bevelThickness: cfg.bevelThickness || 0.08,
        bevelSize: cfg.bevelSize || 0.06,
        bevelSegments: isExportMode ? 4 : 2
      });
      if (cfg.center) geo.center();
      const mat = getPooledStdMat(cfg);
      const mesh = new THREE.Mesh(geo, mat);
      mesh.userData.__ephemeralGeo = true;
      mesh.castShadow = enableShadows && cfg.castShadow !== false;
      mesh.receiveShadow = enableShadows && cfg.receiveShadow !== false;
      if (cfg.pos) mesh.position.set(cfg.pos[0], cfg.pos[1], cfg.pos[2]);
      if (cfg.rot) mesh.rotation.set(cfg.rot[0], cfg.rot[1], cfg.rot[2]);
      if (cfg.progress !== undefined) {
        const pop = Math.max(0.001, springPop(cfg.progress, cfg.delay || 0));
        mesh.scale.set(pop, pop, pop);
      }
      scene.add(mesh);
      return mesh;
    }

    function addTubePath(points3D, opts) {
      const cfg = opts || {};
      if (!Array.isArray(points3D) || points3D.length < 2) return null;
      const prog = cfg.progress !== undefined ? clampNum(cfg.progress, 0.02, 1) : 1;
      const vecs = points3D.map((pt) => new THREE.Vector3(pt[0], pt[1], pt[2]));
      const fullCurve = new THREE.CatmullRomCurve3(vecs, !!cfg.closed);
      let activeCurve = fullCurve;
      if (prog < 0.999) {
        const subCount = Math.max(2, Math.round(points3D.length * 4));
        const subPts = [];
        for (let i = 0; i <= subCount; i++) {
          subPts.push(fullCurve.getPoint((i / subCount) * prog));
        }
        activeCurve = new THREE.CatmullRomCurve3(subPts);
      }
      const tSegs = cfg.tubularSegments || (isExportMode ? 48 : 24);
      const rSegs = cfg.radialSegments || (isExportMode ? 12 : 8);
      const radius = cfg.radius !== undefined ? cfg.radius : 0.14;
      const geo = new THREE.TubeGeometry(activeCurve, tSegs, radius, rSegs, !!cfg.closed);
      const mat = getPooledStdMat(cfg);
      const mesh = new THREE.Mesh(geo, mat);
      mesh.userData.__ephemeralGeo = true;
      mesh.castShadow = enableShadows && cfg.castShadow !== false;
      mesh.receiveShadow = enableShadows && cfg.receiveShadow !== false;
      if (cfg.pos) mesh.position.set(cfg.pos[0], cfg.pos[1], cfg.pos[2]);
      scene.add(mesh);
      return mesh;
    }

    function addLathe(points2D, opts) {
      const cfg = opts || {};
      if (!Array.isArray(points2D) || points2D.length < 2) return null;
      const lathePts = points2D.map((pt) => new THREE.Vector2(pt[0], pt[1]));
      const segs = cfg.segments || (isExportMode ? 32 : 18);
      const geo = new THREE.LatheGeometry(lathePts, segs);
      const mat = getPooledStdMat(cfg);
      const mesh = new THREE.Mesh(geo, mat);
      mesh.userData.__ephemeralGeo = true;
      mesh.castShadow = enableShadows && cfg.castShadow !== false;
      mesh.receiveShadow = enableShadows && cfg.receiveShadow !== false;
      if (cfg.pos) mesh.position.set(cfg.pos[0], cfg.pos[1], cfg.pos[2]);
      if (cfg.rot) mesh.rotation.set(cfg.rot[0], cfg.rot[1], cfg.rot[2]);
      if (cfg.progress !== undefined) {
        const pop = Math.max(0.001, springPop(cfg.progress, cfg.delay || 0));
        mesh.scale.set(pop, pop, pop);
      }
      scene.add(mesh);
      return mesh;
    }

    function addBox(pos, size, matCfg) {
      const m = matCfg || {};
      if (m.rounded) return addRoundedBox(pos, size, m);
      const mesh = new THREE.Mesh(boxGeo(size[0], size[1], size[2]), getPooledStdMat(m));
      mesh.position.set(pos[0], pos[1], pos[2]);
      if (m.rot) mesh.rotation.set(m.rot[0], m.rot[1], m.rot[2]);
      mesh.castShadow = enableShadows && m.castShadow !== false;
      mesh.receiveShadow = enableShadows && m.receiveShadow !== false;
      scene.add(mesh);
      return mesh;
    }

    function addCylinder(pos, radiusTop, radiusBottom, height, matCfg) {
      const m = matCfg || {};
      const segs = m.segments || (isExportMode ? 24 : 14);
      const mesh = new THREE.Mesh(cylGeo(radiusTop || 0.5, radiusBottom !== undefined ? radiusBottom : 0.5, height || 1.0, segs), getPooledStdMat(m));
      mesh.position.set(pos[0], pos[1], pos[2]);
      if (m.rot) mesh.rotation.set(m.rot[0], m.rot[1], m.rot[2]);
      mesh.castShadow = enableShadows && m.castShadow !== false;
      mesh.receiveShadow = enableShadows && m.receiveShadow !== false;
      scene.add(mesh);
      return mesh;
    }

    function addSphere(pos, radius, matCfg) {
      const m = matCfg || {};
      const segW = isExportMode ? 28 : 16;
      const segH = isExportMode ? 20 : 12;
      const mesh = new THREE.Mesh(sphGeo(radius || 0.6, segW, segH), getPooledStdMat(m));
      mesh.position.set(pos[0], pos[1], pos[2]);
      mesh.castShadow = enableShadows && m.castShadow !== false;
      mesh.receiveShadow = enableShadows && m.receiveShadow !== false;
      scene.add(mesh);
      return mesh;
    }

    function addGlowOrb(pos, radius, color, intensity) {
      const orb = addSphere(pos, radius || 0.25, {
        color: color || "#FFE08A",
        emissive: color || "#FFE08A",
        emissiveIntensity: 1.85,
        castShadow: false
      });
      const pt = new THREE.PointLight(color || "#FFE08A", intensity || 1.6, 12);
      pt.position.set(pos[0], pos[1], pos[2]);
      scene.add(pt);
      return orb;
    }

    // =======================================================
    // VOLUMETRIC GOD-RAY BEAM & 3D PARTICLE FIELD
    // =======================================================
    function addVolumetricBeam(opts) {
      const cfg = opts || {};
      const from = cfg.from || [4, 11, 3];
      const to = cfg.to || [0, 0, 0];
      const topR = cfg.topRadius !== undefined ? cfg.topRadius : 0.45;
      const botR = cfg.bottomRadius !== undefined ? cfg.bottomRadius : 3.2;
      const col = cfg.color || "#FFE599";
      const op = cfg.opacity !== undefined ? cfg.opacity : 0.16;

      const vFrom = new THREE.Vector3(from[0], from[1], from[2]);
      const vTo = new THREE.Vector3(to[0], to[1], to[2]);
      const dir = new THREE.Vector3().subVectors(vTo, vFrom);
      const len = Math.max(0.5, dir.length());
      const mid = new THREE.Vector3().addVectors(vFrom, vTo).multiplyScalar(0.5);

      const geo = new THREE.CylinderGeometry(topR, botR, len, 20, 1, true);
      const mat = new THREE.ShaderMaterial({
        transparent: true,
        depthWrite: false,
        side: THREE.DoubleSide,
        blending: THREE.AdditiveBlending,
        uniforms: {
          uColor: { value: new THREE.Color(col) },
          uOpacity: { value: op }
        },
        vertexShader: "varying vec2 vUv; varying vec3 vNorm; void main(){ vUv = uv; vNorm = normalize(normalMatrix * normal); gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }",
        fragmentShader: "uniform vec3 uColor; uniform float uOpacity; varying vec2 vUv; varying vec3 vNorm; void main(){ float vFade = smoothstep(0.0, 0.25, vUv.y) * (1.0 - smoothstep(0.55, 1.0, vUv.y)); float edge = pow(max(0.0, abs(vNorm.z)), 1.35); gl_FragColor = vec4(uColor, uOpacity * vFade * edge); }"
      });

      const mesh = new THREE.Mesh(geo, mat);
      mesh.userData.__ephemeralGeo = true;
      mesh.userData.__ephemeralMat = true;
      mesh.position.copy(mid);
      const up = new THREE.Vector3(0, -1, 0);
      mesh.quaternion.setFromUnitVectors(up, dir.clone().normalize());
      scene.add(mesh);
      return mesh;
    }

    function addParticleField3D(opts) {
      const cfg = opts || {};
      const type = String(cfg.type || "dust").toLowerCase();
      const count = clampNum(cfg.count || (isExportMode ? 140 : 75), 10, 400);
      const area = cfg.area || [14, 10, 14];
      const center = cfg.center || [0, 3.5, 0];
      const col = cfg.color || (type === "fireflies" ? "#FFE066" : (type === "rain" ? "#93C5FD" : "#FFF8E7"));

      const geo = new THREE.BufferGeometry();
      const positions = new Float32Array(count * 3);
      for (let i = 0; i < count; i++) {
        const s1 = Math.sin(i * 12.9898 + 78.233) * 43758.5453;
        const s2 = Math.sin(i * 45.164 + 19.13) * 23421.631;
        const s3 = Math.sin(i * 93.719 + 51.77) * 65432.123;
        const rx = (s1 - Math.floor(s1)) - 0.5;
        const ry = (s2 - Math.floor(s2)) - 0.5;
        const rz = (s3 - Math.floor(s3)) - 0.5;

        let px = center[0] + rx * area[0];
        let py = center[1] + ry * area[1];
        let pz = center[2] + rz * area[2];

        if (type === "rain") {
          const fall = ((ry + 0.5) - (t * (cfg.speed || 2.8)) % 1.0 + 1.0) % 1.0;
          py = (center[1] - area[1] * 0.5) + fall * area[1];
        } else if (type === "petals") {
          const fall = ((ry + 0.5) - (t * (cfg.speed || 0.35)) % 1.0 + 1.0) % 1.0;
          py = (center[1] - area[1] * 0.5) + fall * area[1];
          px += Math.sin(t * 1.6 + i) * 0.65;
          pz += Math.cos(t * 1.3 + i) * 0.65;
        } else {
          px += Math.sin(t * 0.85 + i * 1.7) * 0.35;
          py += Math.cos(t * 0.72 + i * 2.1) * 0.28;
          pz += Math.sin(t * 0.65 + i * 1.3) * 0.35;
        }

        positions[i * 3] = px;
        positions[i * 3 + 1] = py;
        positions[i * 3 + 2] = pz;
      }
      geo.setAttribute("position", new THREE.BufferAttribute(positions, 3));

      const mat = new THREE.PointsMaterial({
        color: col,
        size: cfg.size !== undefined ? cfg.size : (type === "fireflies" ? 0.16 : 0.09),
        transparent: true,
        opacity: cfg.opacity !== undefined ? cfg.opacity : 0.72,
        blending: THREE.AdditiveBlending,
        depthWrite: false
      });
      const pts = new THREE.Points(geo, mat);
      pts.userData.__ephemeralGeo = true;
      pts.userData.__ephemeralMat = true;
      scene.add(pts);
      return pts;
    }

    // =======================================================
    // 3D STYLIZED CHARACTER, BOTANICAL PLANT & FLOATING CARD
    // =======================================================
    function addCharacter3D(opts) {
      const cfg = opts || {};
      const grp = new THREE.Group();
      const pos = cfg.pos || [0, 0, 0];
      const sc = (cfg.scale || 1) * (cfg.progress !== undefined ? Math.max(0.001, springPop(cfg.progress, cfg.delay || 0)) : 1);

      const skinMat = createPbrMaterial("clay", { color: cfg.skinColor || "#F7C59F" });
      const outfitMat = createPbrMaterial("clay", { color: cfg.outfitColor || "#3B82F6" });
      const hairMat = createPbrMaterial("clay", { color: cfg.hairColor || "#2B2D42" });
      const darkMat = getPooledStdMat({ color: "#1E293B", roughness: 0.25, metalness: 0.1 });
      const whiteMat = getPooledStdMat({ color: "#FFFFFF", roughness: 0.2, metalness: 0.05 });

      const action = String(cfg.action || "idle").toLowerCase();
      const walkCycle = action === "walk" ? Math.sin(t * 6.5) : 0;
      const breathe = Math.sin(t * 2.4) * 0.035;

      // Legs
      const legL = new THREE.Mesh(cylGeo(0.13, 0.11, 0.75, 12), darkMat);
      legL.position.set(-0.18, 0.37, 0);
      legL.rotation.x = walkCycle * 0.45;
      legL.castShadow = enableShadows;
      grp.add(legL);

      const legR = new THREE.Mesh(cylGeo(0.13, 0.11, 0.75, 12), darkMat);
      legR.position.set(0.18, 0.37, 0);
      legR.rotation.x = -walkCycle * 0.45;
      legR.castShadow = enableShadows;
      grp.add(legR);

      // Torso
      const torso = new THREE.Mesh(cylGeo(0.34, 0.40, 0.92, 16), outfitMat);
      torso.position.set(0, 1.12 + breathe, 0);
      torso.castShadow = enableShadows;
      torso.receiveShadow = enableShadows;
      grp.add(torso);

      // Arms
      const armL = new THREE.Mesh(cylGeo(0.10, 0.09, 0.72, 12), outfitMat);
      armL.position.set(-0.46, 1.18 + breathe, 0);
      armL.rotation.z = 0.18;
      armL.rotation.x = -walkCycle * 0.35;
      armL.castShadow = enableShadows;
      grp.add(armL);

      const armR = new THREE.Mesh(cylGeo(0.10, 0.09, 0.72, 12), outfitMat);
      armR.position.set(0.46, 1.18 + breathe, 0);
      if (action === "wave") {
        armR.position.y = 1.48 + breathe;
        armR.rotation.z = -2.35 + Math.sin(t * 8.0) * 0.28;
      } else {
        armR.rotation.z = -0.18;
        armR.rotation.x = walkCycle * 0.35;
      }
      armR.castShadow = enableShadows;
      grp.add(armR);

      // Head Group
      const headGrp = new THREE.Group();
      headGrp.position.set(0, 1.92 + breathe, 0);
      const headMesh = new THREE.Mesh(sphGeo(0.42, 22, 18), skinMat);
      headMesh.castShadow = enableShadows;
      headGrp.add(headMesh);

      // Hair Cap
      const hairCap = new THREE.Mesh(sphGeo(0.44, 18, 14), hairMat);
      hairCap.position.set(0, 0.08, -0.05);
      hairCap.scale.set(1.02, 0.92, 1.02);
      headGrp.add(hairCap);

      // Blinking Eyes
      const blinkCycle = Math.sin(t * 1.45 + (pos[0] || 0));
      const eyeScaleY = blinkCycle > 0.96 ? 0.12 : 1.0;
      const eyeL = new THREE.Mesh(sphGeo(0.068, 12, 10), whiteMat);
      eyeL.position.set(-0.14, 0.04, 0.36);
      eyeL.scale.set(1, eyeScaleY, 0.6);
      headGrp.add(eyeL);

      const pupilL = new THREE.Mesh(sphGeo(0.036, 10, 8), darkMat);
      pupilL.position.set(-0.14, 0.04, 0.40);
      pupilL.scale.set(1, eyeScaleY, 0.6);
      headGrp.add(pupilL);

      const eyeR = new THREE.Mesh(sphGeo(0.068, 12, 10), whiteMat);
      eyeR.position.set(0.14, 0.04, 0.36);
      eyeR.scale.set(1, eyeScaleY, 0.6);
      headGrp.add(eyeR);

      const pupilR = new THREE.Mesh(sphGeo(0.036, 10, 8), darkMat);
      pupilR.position.set(0.14, 0.04, 0.40);
      pupilR.scale.set(1, eyeScaleY, 0.6);
      headGrp.add(pupilR);

      if (cfg.lookAt && Array.isArray(cfg.lookAt)) {
        headGrp.lookAt(cfg.lookAt[0], cfg.lookAt[1], cfg.lookAt[2]);
      } else {
        headGrp.rotation.y = Math.sin(t * 1.2) * 0.15;
        headGrp.rotation.x = Math.cos(t * 0.9) * 0.06;
      }

      grp.add(headGrp);
      addContactShadow([pos[0], 0, pos[2]], 0.65 * sc, 0.32);

      grp.position.set(pos[0], pos[1], pos[2]);
      if (cfg.rotY !== undefined) grp.rotation.y = cfg.rotY;
      grp.scale.set(sc, sc, sc);
      scene.add(grp);
      return grp;
    }

    function addPlant3D(opts) {
      const cfg = opts || {};
      const grp = new THREE.Group();
      const pos = cfg.pos || [0, 0, 0];
      const growth = cfg.growth !== undefined ? clampNum(cfg.growth, 0.01, 1) : 1;
      const sc = (cfg.scale || 1) * growth;

      // Soil mound or ceramic pot
      if (cfg.pot !== false) {
        const potMat = createPbrMaterial("clay", { color: cfg.potColor || "#C86D51" });
        const pot = new THREE.Mesh(cylGeo(0.55, 0.38, 0.68, 18), potMat);
        pot.position.y = 0.34;
        pot.castShadow = enableShadows;
        pot.receiveShadow = enableShadows;
        grp.add(pot);
      }
      const soilMat = createPbrMaterial("soil", { color: cfg.soilColor || "#4A3222" });
      const mound = new THREE.Mesh(sphGeo(0.48, 16, 12), soilMat);
      mound.position.y = cfg.pot !== false ? 0.64 : 0.05;
      mound.scale.set(1, 0.35, 1);
      grp.add(mound);

      const baseY = cfg.pot !== false ? 0.66 : 0.1;
      const stemH = (cfg.stemHeight || 1.65) * growth;
      const swayX = Math.sin(t * 1.9 + pos[0]) * 0.08 * (cfg.wind !== undefined ? cfg.wind : 1);
      const swayZ = Math.cos(t * 1.5 + pos[2]) * 0.06 * (cfg.wind !== undefined ? cfg.wind : 1);

      const stemMat = createPbrMaterial("moss", { color: cfg.stemColor || "#38A169" });
      const stemCurve = new THREE.CatmullRomCurve3([
        new THREE.Vector3(0, baseY, 0),
        new THREE.Vector3(swayX * 0.5, baseY + stemH * 0.5, swayZ * 0.5),
        new THREE.Vector3(swayX, baseY + stemH, swayZ)
      ]);
      const stemGeo = new THREE.TubeGeometry(stemCurve, 16, 0.065, 8, false);
      const stemMesh = new THREE.Mesh(stemGeo, stemMat);
      stemMesh.userData.__ephemeralGeo = true;
      stemMesh.castShadow = enableShadows;
      grp.add(stemMesh);

      const leafCount = clampNum(cfg.leaves || 5, 2, 12);
      const leafMat = createPbrMaterial("moss", { color: cfg.leafColor || "#48BB78" });
      for (let i = 0; i < leafCount; i++) {
        const frac = (i + 1) / leafCount;
        const pt = stemCurve.getPoint(frac * 0.92);
        const angle = i * 2.39996; // Golden angle
        const leafLen = (0.45 + (1 - frac * 0.4) * 0.35) * clampNum(growth * 1.2 - frac * 0.25, 0.05, 1);
        const leafMesh = new THREE.Mesh(sphGeo(leafLen * 0.5, 12, 10), leafMat);
        leafMesh.scale.set(1.6, 0.22, 0.72);
        leafMesh.position.set(
          pt.x + Math.cos(angle) * leafLen * 0.52,
          pt.y,
          pt.z + Math.sin(angle) * leafLen * 0.52
        );
        leafMesh.rotation.y = -angle;
        leafMesh.rotation.z = 0.25 + Math.sin(t * 2.4 + i) * 0.09;
        leafMesh.castShadow = enableShadows;
        leafMesh.receiveShadow = enableShadows;
        grp.add(leafMesh);
      }

      grp.position.set(pos[0], pos[1], pos[2]);
      const overallScale = cfg.scale || 1;
      grp.scale.set(overallScale, overallScale, overallScale);
      scene.add(grp);
      return grp;
    }

    function addFloatingCard3D(opts) {
      const cfg = opts || {};
      const pos = cfg.pos || [0, 2.2, 0];
      const w = cfg.width || 2.8;
      const h = cfg.height || 1.5;
      const pop = cfg.progress !== undefined ? Math.max(0.001, springPop(cfg.progress, cfg.delay || 0)) : 1;

      const cw = 512;
      const ch = Math.round(512 * (h / w));
      const c = createWorkCanvas(cw, ch);
      const g = c.getContext("2d");

      // Frosted dark glass card surface
      g.fillStyle = cfg.bgColor || "rgba(15, 23, 42, 0.86)";
      g.fillRect(0, 0, cw, ch);
      g.strokeStyle = cfg.accentColor || "#38BDF8";
      g.lineWidth = 10;
      g.strokeRect(5, 5, cw - 10, ch - 10);

      // Accent top bar
      g.fillStyle = cfg.accentColor || "#38BDF8";
      g.fillRect(28, 28, 84, 8);

      // Title
      g.fillStyle = "#F8FAFC";
      g.font = "700 38px 'Plus Jakarta Sans', sans-serif";
      g.fillText(String(cfg.title || "STUDIO 3D"), 28, 82);

      // Subtitle / Value
      if (cfg.value) {
        g.fillStyle = cfg.accentColor || "#38BDF8";
        g.font = "800 54px 'JetBrains Mono', monospace";
        g.fillText(String(cfg.value), 28, 152);
      }
      if (cfg.subtitle) {
        g.fillStyle = "#94A3B8";
        g.font = "500 26px 'Inter', sans-serif";
        g.fillText(String(cfg.subtitle), 28, cfg.value ? 196 : 132);
      }

      const tex = new THREE.CanvasTexture(c);
      const mat = new THREE.MeshStandardMaterial({
        map: tex,
        roughness: 0.22,
        metalness: 0.15,
        transparent: true,
        opacity: cfg.opacity !== undefined ? cfg.opacity : 0.95
      });
      const mesh = new THREE.Mesh(boxGeo(w, h, 0.08), mat);
      mesh.userData.__ephemeralMat = true;
      mesh.userData.__ephemeralTex = tex;
      mesh.position.set(pos[0], pos[1] + Math.sin(t * 2.0 + pos[0]) * 0.06, pos[2]);
      if (cfg.rot) mesh.rotation.set(cfg.rot[0], cfg.rot[1], cfg.rot[2]);
      else if (cfg.lookAtCamera !== false) mesh.lookAt(camera.position);
      mesh.scale.set(pop, pop, pop);
      mesh.castShadow = enableShadows;
      scene.add(mesh);
      return mesh;
    }

    function renderTo(targetCtx, alpha) {
      renderer.setClearColor(0x000000, o.transparent ? 0 : 1);
      renderer.render(scene, camera);
      targetCtx.save();
      if (alpha !== undefined) targetCtx.globalAlpha *= clampNum(alpha, 0, 1);
      targetCtx.drawImage(__threeCanvas, 0, 0, W, H);
      // Optional simulated optical bokeh / selective bloom glow pass
      if (dofBlurAmount > 0.01 && isExportMode) {
        targetCtx.globalAlpha = clampNum(dofBlurAmount * 0.28, 0, 0.35);
        targetCtx.globalCompositeOperation = "screen";
        targetCtx.drawImage(__threeCanvas, -2, -2, W + 4, H + 4);
      }
      targetCtx.restore();
      disposeEphemeralObjects(scene);
    }

    return {
      available: true,
      THREE: typeof THREE !== "undefined" ? THREE : null,
      mat: STUDIO3D_MAT_FACTORY,
      scene,
      camera,
      cam3D,
      addLightingPreset,
      addTerrain,
      addVilla,
      addBuilding: addVilla,
      addTree,
      addPool,
      addExtrude,
      addBeveledExtrude: addExtrude,
      addTubePath,
      addLathe,
      addBox,
      addRoundedBox,
      addCylinder,
      addSphere,
      addContactShadow,
      addGlowOrb,
      addVolumetricBeam,
      addParticleField3D,
      addCharacter3D,
      addPlant3D,
      addFloatingCard3D,
      addLight(pos, color, intensity, distance) {
        const pt = new THREE.PointLight(color || "#FFFFFF", intensity || 1.2, distance || 14);
        pt.position.set(pos[0], pos[1], pos[2]);
        scene.add(pt);
        return pt;
      },
      addGroup() { const g = new THREE.Group(); scene.add(g); return g; },
      renderTo
    };
  }

  return Object.freeze({
    isAvailable: () => ensureThreeLoaded(),
    mat: STUDIO3D_MAT_FACTORY,
    presets: Object.keys(STUDIO3D_LIGHTING_PRESETS),
    createScene,
    springPop
  });
}
