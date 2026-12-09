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
    if (typeof THREE !== "undefined" && typeof THREE.RGBELoader === "undefined" && typeof importScripts === "function") {
      try { importScripts("/libs/three-loaders.min.js"); } catch (_) {}
    }
    __threeReady = typeof THREE !== "undefined" && typeof THREE.WebGLRenderer === "function";
  } catch (_) {
    __threeReady = false;
  }
  return __threeReady;
}

function resetThreeContext() {
  if (typeof __lightRigPool !== "undefined" && __lightRigPool) {
    __lightRigPool.invalidateAll();
  }
  if (typeof __sceneResourceTracker !== "undefined" && __sceneResourceTracker) {
    __sceneResourceTracker.invalidateCaches("resetThreeContext");
  }
  try { __threeRenderer && __threeRenderer.dispose(); } catch (_) {}
  __threeGeoCache.forEach((g) => { try { g.dispose(); } catch (_) {} });
  __threeMatCache.forEach((m) => { try { m.dispose(); } catch (_) {} });
  __threeTexCache.forEach((tx) => { try { tx.dispose(); } catch (_) {} });
  __threeGeoCache.clear();
  __threeMatCache.clear();
  __threeTexCache.clear();
  if (typeof __v11MaterialPoolCache !== "undefined" && __v11MaterialPoolCache) {
    __v11MaterialPoolCache.clear();
  }
  if (typeof bumpV11RendererContextEpoch === "function") {
    bumpV11RendererContextEpoch();
  }
  if (typeof disposeV11PostResources === "function") {
    disposeV11PostResources();
  }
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
    const c = makeCanvas(ew, eh);
    const g = c.getContext("2d");
    // Calibrated neutral studio HDRI equirectangular map (no hot pure-white softboxes)
    const bg = g.createLinearGradient(0, 0, 0, eh);
    bg.addColorStop(0.0, "#1C2536");
    bg.addColorStop(0.44, "#303D52");
    bg.addColorStop(0.50, "#4B596E");
    bg.addColorStop(0.56, "#202733");
    bg.addColorStop(1.0, "#101520");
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
    drawSoftbox(ew * 0.25, eh * 0.22, 44, 20, "#E8DFD2", 0.52);
    drawSoftbox(ew * 0.72, eh * 0.28, 38, 18, "#C9DFF0", 0.45);
    drawSoftbox(ew * 0.50, eh * 0.14, 56, 14, "#E2E6EC", 0.48);
    drawSoftbox(ew * 0.15, eh * 0.46, 30, 12, "#DEC89A", 0.32);

    const tex = new THREE.CanvasTexture(c);
    // CRITICAL (r149): mark equirectangular CanvasTexture as sRGB so PMREM linearizes properly
    applyColorTexEncoding(tex);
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
      if (typeof __webglContextArbiter !== "undefined" && __webglContextArbiter) {
        const lease = __webglContextArbiter.acquire("three_pbr", {
          owner: "studio3D",
          priority: isExportMode ? 100 : 90,
          locked: !!isExportMode,
          onSuspend: () => resetThreeContext()
        });
        if (!lease.granted) return null;
      }
      __threeCanvas = makeCanvas(W, H);
      if (!__threeCanvas.style) __threeCanvas.style = {};
      if (typeof __threeCanvas.addEventListener === "function") {
        __threeCanvas.addEventListener("webglcontextlost", (e) => {
          e.preventDefault();
          if (typeof __webglContextArbiter !== "undefined" && __webglContextArbiter) {
            __webglContextArbiter.notifyContextLost("three_pbr");
          } else {
            resetThreeContext();
          }
        }, false);
        __threeCanvas.addEventListener("webglcontextrestored", () => {
          if (typeof __webglContextArbiter !== "undefined" && __webglContextArbiter && __threeRenderer) {
            __webglContextArbiter.notifyContextRestored("three_pbr", __threeRenderer.getContext());
          }
        }, false);
      }
      __threeRenderer = new THREE.WebGLRenderer({
        canvas: __threeCanvas,
        antialias: true,
        alpha: true,
        preserveDrawingBuffer: true,
        powerPreference: "high-performance"
      });
      __threeRenderer.setPixelRatio(1);
      const glCtx = __threeRenderer.getContext();
      if (typeof __webglContextArbiter !== "undefined" && __webglContextArbiter) {
        __webglContextArbiter.attachContext("three_pbr", __threeCanvas, glCtx);
      }
      detectGpuProfile(glCtx);
      __threeRenderer.shadowMap.type = THREE.PCFSoftShadowMap;
      configureRendererColorPipeline(__threeRenderer, { mode: "pbr" });
      __threeW = W;
      __threeH = H;
    } else if (typeof __webglContextArbiter !== "undefined" && __webglContextArbiter) {
      __webglContextArbiter.setLocked("three_pbr", !!isExportMode);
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
function getProceduralPbrTexture(type, primaryCol, secondaryCol, scale, isLinearData) {
  const c1 = isLinearData ? (primaryCol || "#808080") : clampAlbedoHex(primaryCol || "#C8C4BC");
  const c2 = isLinearData ? (secondaryCol || "#505050") : clampAlbedoHex(secondaryCol || "#7C7870");
  const key = type + "|" + c1 + "|" + c2 + "|" + Math.round((scale || 1) * 10) + "|" + (isLinearData ? "lin" : "srgb");
  let cached = __threeTexCache.get(key);
  if (cached) return cached;

  const sz = 128;
  const c = makeCanvas(sz, sz);
  const g = c.getContext("2d");

  g.fillStyle = c1;
  g.fillRect(0, 0, sz, sz);

  const nextRnd = createSeededRng(key);

  if (type === "wood") {
    for (let y = 0; y < sz; y++) {
      const wave = Math.sin(y * 0.22 + Math.sin(y * 0.06) * 2.5) * 0.5 + 0.5;
      g.fillStyle = c2;
      g.globalAlpha = 0.12 + wave * 0.24;
      g.fillRect(0, y, sz, 1);
    }
    g.globalAlpha = 0.14;
    for (let i = 0; i < 65; i++) {
      g.fillStyle = nextRnd() > 0.5 ? c2 : "#1A120B";
      g.fillRect(nextRnd() * sz, nextRnd() * sz, 18 + nextRnd() * 40, 1 + nextRnd() * 1.5);
    }
  } else if (type === "marble") {
    for (let y = 0; y < sz; y += 2) {
      for (let x = 0; x < sz; x += 2) {
        const v = Math.sin((x * 0.06 + y * 0.09) + Math.sin(x * 0.05) * 2.2 + Math.cos(y * 0.05) * 2.2);
        const vein = Math.pow(Math.abs(v), 0.35);
        g.fillStyle = c2;
        g.globalAlpha = (1 - vein) * 0.45;
        g.fillRect(x, y, 2, 2);
      }
    }
  } else if (type === "brushed") {
    for (let y = 0; y < sz; y++) {
      g.fillStyle = (y % 2 === 0) ? "#E6E4DC" : "#222428";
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
    const count = type === "clay" ? 320 : 620;
    for (let i = 0; i < count; i++) {
      const x = nextRnd() * sz;
      const y = nextRnd() * sz;
      const r = 1 + nextRnd() * (type === "stone" ? 4.0 : 2.4);
      g.fillStyle = nextRnd() > 0.45 ? c2 : "#EAE6DC";
      g.globalAlpha = type === "clay" ? (0.04 + nextRnd() * 0.06) : (0.10 + nextRnd() * 0.18);
      g.beginPath();
      g.arc(x, y, r, 0, Math.PI * 2);
      g.fill();
    }
  }
  g.globalAlpha = 1;

  const tex = new THREE.CanvasTexture(c);
  if (isLinearData) applyLinearTexEncoding(tex);
  else applyColorTexEncoding(tex);
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.RepeatWrapping;
  tex.generateMipmaps = true;
  if (__threeRenderer && __threeRenderer.capabilities && typeof __threeRenderer.capabilities.getMaxAnisotropy === "function") {
    tex.anisotropy = Math.min(4, __threeRenderer.capabilities.getMaxAnisotropy());
  }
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
    const presetStr = o.material;
    const stripped = Object.assign({}, o);
    delete stripped.material;
    return createPbrMaterial(presetStr, stripped);
  }
  if (o.material && o.material.isMaterial) {
    return o.material;
  }
  const rawColor = o.map ? (o.color || "#FFFFFF") : clampAlbedoHex(o.color || "#D8D4CC", { allowBright: !!o.allowBright });
  const c = String(rawColor);
  const e = String(o.emissive || "#000000");
  const ei = Math.round(clampNum(o.emissiveIntensity || 0, 0, 1.6) * 100);
  const r = Math.round(clampNum(o.roughness !== undefined ? o.roughness : 0.62, 0.04, 1.0) * 100);
  const m = Math.round(clampNum(o.metalness !== undefined ? o.metalness : 0.06, 0, 1.0) * 100);
  const f = o.flatShading ? 1 : 0;
  const tr = o.transparent ? 1 : 0;
  const op = Math.round((o.opacity !== undefined ? o.opacity : 1) * 100);
  const defaultEnvI = STUDIO3D_CALIBRATION.PBR_ENV_INTENSITY;
  const envI = Math.round(clampNum(o.envMapIntensity !== undefined ? o.envMapIntensity : defaultEnvI, 0, 1.2) * 100);
  const texKey = o._texKey || "";
  const bumpS = Math.round((o.bumpScale || 0) * 1000);
  const sideVal = o.side !== undefined ? o.side : THREE.FrontSide;
  const mapId = o.map && typeof getStableObjectIdentityId === "function" ? getStableObjectIdentityId(o.map) : "";
  const bumpId = o.bumpMap && typeof getStableObjectIdentityId === "function" ? getStableObjectIdentityId(o.bumpMap) : "";
  const roughId = o.roughnessMap && typeof getStableObjectIdentityId === "function" ? getStableObjectIdentityId(o.roughnessMap) : "";
  const matClass = (o.physical && typeof THREE.MeshPhysicalMaterial === "function") ? "Physical" : "Standard";
  const key = typeof buildCanonicalCacheKey === "function"
    ? buildCanonicalCacheKey("mat", matClass, {
        c, e, ei, r, m, f, tr, op, envI, texKey, bumpS, sideVal,
        mapId, bumpId, roughId,
        cc: o.clearcoat, ccr: o.clearcoatRoughness, transm: o.transmission, ior: o.ior,
        ab: !!o.allowBright
      })
    : (c + "|" + e + "|" + ei + "|" + r + "|" + m + "|" + f + "|" + tr + "|" + op + "|" + envI + "|" + texKey + "|" + bumpS + "|" + sideVal);

  const buildMaterial = () => {
    const matParams = {
      color: c,
      emissive: e,
      emissiveIntensity: clampNum(o.emissiveIntensity || 0, 0, 1.6),
      roughness: clampNum(o.roughness !== undefined ? o.roughness : 0.62, 0.04, 1.0),
      metalness: clampNum(o.metalness !== undefined ? o.metalness : 0.06, 0, 1.0),
      flatShading: !!o.flatShading,
      transparent: !!o.transparent,
      opacity: o.opacity !== undefined ? o.opacity : 1,
      envMapIntensity: clampNum(o.envMapIntensity !== undefined ? o.envMapIntensity : defaultEnvI, 0, 1.2),
      side: sideVal
    };
    if (o.map) matParams.map = o.map;
    if (o.bumpMap) {
      matParams.bumpMap = o.bumpMap;
      matParams.bumpScale = o.bumpScale !== undefined ? o.bumpScale : 0.02;
    }
    if (o.roughnessMap) matParams.roughnessMap = o.roughnessMap;

    let created;
    if (o.physical && typeof THREE.MeshPhysicalMaterial === "function") {
      if (o.clearcoat !== undefined) matParams.clearcoat = clampNum(o.clearcoat, 0, 0.85);
      if (o.clearcoatRoughness !== undefined) matParams.clearcoatRoughness = clampNum(o.clearcoatRoughness, 0.08, 1.0);
      if (o.transmission !== undefined) matParams.transmission = o.transmission;
      if (o.ior !== undefined) matParams.ior = o.ior;
      created = new THREE.MeshPhysicalMaterial(matParams);
    } else {
      created = new THREE.MeshStandardMaterial(matParams);
    }
    created.userData = Object.assign({}, created.userData, {
      __ownership: "pool",
      ...(o.allowBright ? { allowBright: true } : {})
    });
    return created;
  };

  if (typeof __v11MaterialPoolCache !== "undefined" && __v11MaterialPoolCache) {
    return __v11MaterialPoolCache.getOrCreateSync(key, buildMaterial, { ownership: "pool" });
  }

  let mat = __threeMatCache.get(key);
  if (mat) return mat;
  mat = buildMaterial();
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

  if (p === "toon") {
    return createToonMaterial(o.color || "#D8D4CC", o);
  }
  if (p === "clay" || p === "pixarmatte" || p === "pixar_matte") {
    const col = clampAlbedoHex(o.color || "#C86D51", { allowBright: !!o.allowBright });
    const bump = getProceduralPbrTexture("clay", "#808080", "#4A4A4A", o.scale || 2, true);
    return getPooledStdMat({
      color: col,
      roughness: Math.max(STUDIO3D_CALIBRATION.MIN_MATTE_ROUGHNESS, o.roughness !== undefined ? o.roughness : 0.80),
      metalness: 0.02,
      bumpMap: bump,
      bumpScale: o.bumpScale !== undefined ? o.bumpScale : 0.012,
      envMapIntensity: o.envMapIntensity !== undefined ? o.envMapIntensity : 0.35,
      _texKey: "clay:" + col
    });
  }
  if (p === "wood") {
    const col = clampAlbedoHex(o.color || "#966540", { allowBright: !!o.allowBright });
    const grain = clampAlbedoHex(o.grainColor || "#583101");
    const tex = getProceduralPbrTexture("wood", col, grain, o.scale || 1.5, false);
    const bump = getProceduralPbrTexture("wood", "#808080", "#484848", o.scale || 1.5, true);
    return getPooledStdMat({
      color: "#FFFFFF",
      map: tex,
      bumpMap: bump,
      bumpScale: o.bumpScale !== undefined ? o.bumpScale : 0.02,
      roughness: Math.max(STUDIO3D_CALIBRATION.MIN_MATTE_ROUGHNESS, o.roughness !== undefined ? o.roughness : 0.78),
      metalness: 0.03,
      envMapIntensity: o.envMapIntensity !== undefined ? o.envMapIntensity : 0.38,
      _texKey: "wood:" + col + ":" + grain
    });
  }
  if (p === "marble") {
    const col = clampAlbedoHex(o.color || "#E6E4DC", { allowBright: !!o.allowBright });
    const vein = clampAlbedoHex(o.veinColor || "#8B95A5");
    const tex = getProceduralPbrTexture("marble", col, vein, o.scale || 1.2, false);
    const bump = getProceduralPbrTexture("marble", "#808080", "#555555", o.scale || 1.2, true);
    return getPooledStdMat({
      color: "#FFFFFF",
      map: tex,
      bumpMap: bump,
      bumpScale: 0.006,
      roughness: o.roughness !== undefined ? o.roughness : 0.24,
      metalness: 0.05,
      physical: true,
      clearcoat: 0.45,
      clearcoatRoughness: 0.20,
      envMapIntensity: o.envMapIntensity !== undefined ? o.envMapIntensity : 0.55,
      _texKey: "marble:" + col + ":" + vein
    });
  }
  if (p === "gold") {
    const col = clampAlbedoHex(o.color || "#DFB24E", { allowBright: !!o.allowBright });
    const bump = getProceduralPbrTexture("brushed", "#808080", "#585858", 2, true);
    return getPooledStdMat({
      color: col,
      roughness: o.roughness !== undefined ? o.roughness : 0.24,
      metalness: o.metalness !== undefined ? o.metalness : 0.92,
      bumpMap: bump,
      bumpScale: 0.005,
      envMapIntensity: o.envMapIntensity !== undefined ? o.envMapIntensity : 0.90,
      _texKey: "gold:" + col
    });
  }
  if (p === "brass") {
    const col = clampAlbedoHex(o.color || "#C8984E", { allowBright: !!o.allowBright });
    const bump = getProceduralPbrTexture("brushed", "#808080", "#525252", 2.5, true);
    return getPooledStdMat({
      color: col,
      roughness: o.roughness !== undefined ? o.roughness : 0.30,
      metalness: o.metalness !== undefined ? o.metalness : 0.88,
      bumpMap: bump,
      bumpScale: 0.008,
      envMapIntensity: o.envMapIntensity !== undefined ? o.envMapIntensity : 0.80,
      _texKey: "brass:" + col
    });
  }
  if (p === "chrome" || p === "silver") {
    const col = clampAlbedoHex(o.color || "#CFD6DF", { allowBright: !!o.allowBright });
    return getPooledStdMat({
      color: col,
      roughness: o.roughness !== undefined ? o.roughness : 0.14,
      metalness: o.metalness !== undefined ? o.metalness : 0.94,
      envMapIntensity: o.envMapIntensity !== undefined ? o.envMapIntensity : 0.95,
      _texKey: "chrome:" + col
    });
  }
  if (p === "glass") {
    const col = clampAlbedoHex(o.color || "#CBE4F2", { allowBright: !!o.allowBright });
    return getPooledStdMat({
      color: col,
      roughness: o.roughness !== undefined ? o.roughness : 0.10,
      metalness: 0.08,
      transparent: true,
      opacity: o.opacity !== undefined ? o.opacity : 0.38,
      physical: true,
      clearcoat: 0.65,
      clearcoatRoughness: 0.10,
      ior: 1.48,
      envMapIntensity: o.envMapIntensity !== undefined ? o.envMapIntensity : 0.72,
      _texKey: "glass:" + col
    });
  }
  if (p === "frostedglass" || p === "frosted_glass") {
    const col = clampAlbedoHex(o.color || "#DCE4EE", { allowBright: !!o.allowBright });
    const bump = getProceduralPbrTexture("clay", "#808080", "#606060", 3, true);
    return getPooledStdMat({
      color: col,
      roughness: o.roughness !== undefined ? o.roughness : 0.44,
      metalness: 0.05,
      transparent: true,
      opacity: o.opacity !== undefined ? o.opacity : 0.64,
      bumpMap: bump,
      bumpScale: 0.008,
      physical: true,
      clearcoat: 0.35,
      clearcoatRoughness: 0.30,
      envMapIntensity: o.envMapIntensity !== undefined ? o.envMapIntensity : 0.58,
      _texKey: "frosted:" + col
    });
  }
  if (p === "water") {
    const col = clampAlbedoHex(o.color || "#2B9BC8", { allowBright: !!o.allowBright });
    return getPooledStdMat({
      color: col,
      emissive: o.emissive || "#074B6E",
      emissiveIntensity: o.emissiveIntensity !== undefined ? o.emissiveIntensity : 0.12,
      roughness: 0.12,
      metalness: 0.22,
      transparent: true,
      opacity: o.opacity !== undefined ? o.opacity : 0.84,
      physical: true,
      clearcoat: 0.65,
      clearcoatRoughness: 0.08,
      envMapIntensity: o.envMapIntensity !== undefined ? o.envMapIntensity : 0.68,
      _texKey: "water:" + col
    });
  }
  if (p === "soil" || p === "earth") {
    const col = clampAlbedoHex(o.color || "#4A3326");
    const tex = getProceduralPbrTexture("soil", col, "#261810", o.scale || 2.5, false);
    const bump = getProceduralPbrTexture("soil", "#808080", "#383838", o.scale || 2.5, true);
    return getPooledStdMat({
      color: "#FFFFFF",
      map: tex,
      bumpMap: bump,
      bumpScale: 0.04,
      roughness: 0.94,
      metalness: 0.01,
      envMapIntensity: 0.24,
      _texKey: "soil:" + col
    });
  }
  if (p === "moss") {
    const col = clampAlbedoHex(o.color || "#2F6E3C");
    const tex = getProceduralPbrTexture("moss", col, "#1B4322", o.scale || 3, false);
    const bump = getProceduralPbrTexture("moss", "#808080", "#454545", o.scale || 3, true);
    return getPooledStdMat({
      color: "#FFFFFF",
      map: tex,
      bumpMap: bump,
      bumpScale: 0.032,
      roughness: 0.86,
      metalness: 0.01,
      envMapIntensity: 0.30,
      _texKey: "moss:" + col
    });
  }
  if (p === "stone" || p === "concrete") {
    const col = clampAlbedoHex(o.color || (p === "concrete" ? "#8A95A5" : "#606E80"));
    const tex = getProceduralPbrTexture("stone", col, "#334155", o.scale || 2, false);
    const bump = getProceduralPbrTexture("stone", "#808080", "#404040", o.scale || 2, true);
    return getPooledStdMat({
      color: "#FFFFFF",
      map: tex,
      bumpMap: bump,
      bumpScale: p === "concrete" ? 0.02 : 0.035,
      roughness: Math.max(STUDIO3D_CALIBRATION.MIN_MATTE_ROUGHNESS, o.roughness !== undefined ? o.roughness : 0.84),
      metalness: 0.03,
      envMapIntensity: 0.32,
      _texKey: p + ":" + col
    });
  }
  if (p === "fabric") {
    const col = clampAlbedoHex(o.color || "#585BD6");
    const tex = getProceduralPbrTexture("fabric", col, "#1E1B4B", o.scale || 3.5, false);
    const bump = getProceduralPbrTexture("fabric", "#808080", "#454545", o.scale || 3.5, true);
    return getPooledStdMat({
      color: "#FFFFFF",
      map: tex,
      bumpMap: bump,
      bumpScale: 0.022,
      roughness: 0.88,
      metalness: 0.01,
      envMapIntensity: 0.28,
      _texKey: "fabric:" + col
    });
  }
  if (p === "emissiveglow" || p === "emissive_glow" || p === "glow") {
    const col = o.color || "#38BDF8";
    return getPooledStdMat({
      color: col,
      emissive: o.emissive || col,
      emissiveIntensity: clampNum(o.emissiveIntensity !== undefined ? o.emissiveIntensity : 1.15, 0, 1.6),
      roughness: 0.30,
      metalness: 0.08,
      envMapIntensity: 0.35,
      allowBright: true,
      _texKey: "glow:" + col
    });
  }
  if (o && typeof o === "object" && typeof o.material === "string") {
    const safeOpts = Object.assign({}, o);
    delete safeOpts.material;
    return getPooledStdMat(safeOpts);
  }
  return getPooledStdMat(o);
}

const STUDIO3D_MAT_FACTORY = Object.freeze({
  create: (preset, opts) => createPbrMaterial(preset, opts),
  toon: (color, opts) => createToonMaterial(color, opts),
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
// CALIBRATED STUDIO LIGHTING PRESETS (v3.1 — ZERO OVEREXPOSURE)
// =======================================================
const STUDIO3D_LIGHTING_PRESETS = Object.freeze({
  // New v3.1 calibrated presets
  studio_soft: {
    mode: "pbr", envMap: true,
    skyTop: "#1B2E28", skyHorizon: "#3E5D50", fogColor: "#2C453B", fogDensity: 0.010,
    hemiSky: "#D9ECE2", hemiGround: "#3B3228", hemiIntensity: 0.48,
    sunColor: "#FFF2DC", sunIntensity: 1.12, sunPos: [8, 13, 9],
    rimColor: "#B7E4C7", rimIntensity: 0.30, exposure: 0.96
  },
  warm_room: {
    mode: "toon", envMap: false,
    skyTop: "#2E251F", skyHorizon: "#5B4A3E", fogColor: "#4A3C32", fogDensity: 0.006,
    hemiSky: "#F4E6D4", hemiGround: "#544032", hemiIntensity: 0.52,
    sunColor: "#FFE6C4", sunIntensity: 1.05, sunPos: [7, 11, 8],
    rimColor: "#D8E8F8", rimIntensity: 0.24, exposure: 1.0
  },
  toon_day: {
    mode: "toon", envMap: false,
    skyTop: "#3B78B8", skyHorizon: "#9EC9E6", fogColor: "#8DBCD9", fogDensity: 0.004,
    hemiSky: "#E8F1FA", hemiGround: "#5D5248", hemiIntensity: 0.54,
    sunColor: "#FFF5E4", sunIntensity: 1.08, sunPos: [9, 14, 10],
    rimColor: "#C5E3FA", rimIntensity: 0.26, exposure: 1.0
  },
  toon_night: {
    mode: "toon", envMap: false,
    skyTop: "#0B1328", skyHorizon: "#1D3256", fogColor: "#14233F", fogDensity: 0.010,
    hemiSky: "#6C8EC2", hemiGround: "#15192A", hemiIntensity: 0.42,
    sunColor: "#9FC6ED", sunIntensity: 0.94, sunPos: [-8, 13, 8],
    rimColor: "#58B8F0", rimIntensity: 0.40, exposure: 1.0
  },
  underwater_soft: {
    mode: "toon", envMap: false,
    skyTop: "#0B3B4E", skyHorizon: "#1E6F82", fogColor: "#145466", fogDensity: 0.014,
    hemiSky: "#7CCCE0", hemiGround: "#3B4A44", hemiIntensity: 0.52,
    sunColor: "#BCEBF5", sunIntensity: 0.98, sunPos: [4, 15, 6],
    rimColor: "#6CD9E8", rimIntensity: 0.34, exposure: 0.98
  },
  cutaway_flat: {
    mode: "toon", envMap: false,
    skyTop: "#1F2937", skyHorizon: "#334155", fogColor: "#273447", fogDensity: 0.0,
    hemiSky: "#E5EAF0", hemiGround: "#475569", hemiIntensity: 0.58,
    sunColor: "#F5F2EA", sunIntensity: 1.00, sunPos: [6, 12, 11],
    rimColor: "#B6D2EE", rimIntensity: 0.22, exposure: 1.0
  },
  // Legacy v3.0 presets (re-calibrated to eliminate white clipping)
  golden_hour: {
    mode: "pbr", envMap: true,
    skyTop: "#1B1938", skyHorizon: "#B86B44", fogColor: "#A66A4A", fogDensity: 0.012,
    hemiSky: "#F2D5AE", hemiGround: "#3D2B1F", hemiIntensity: 0.48,
    sunColor: "#F5B06B", sunIntensity: 1.18, sunPos: [14, 11, 11],
    rimColor: "#E87A68", rimIntensity: 0.36, exposure: 0.96
  },
  pixar_studio: {
    mode: "pbr", envMap: true,
    skyTop: "#131C31", skyHorizon: "#2F4C78", fogColor: "#223656", fogDensity: 0.009,
    hemiSky: "#D6E6F5", hemiGround: "#3E3444", hemiIntensity: 0.52,
    sunColor: "#F7EBDA", sunIntensity: 1.15, sunPos: [10, 16, 12],
    rimColor: "#7ACCE8", rimIntensity: 0.42, exposure: 0.98
  },
  moonlight_cinema: {
    mode: "pbr", envMap: true,
    skyTop: "#050B14", skyHorizon: "#16325B", fogColor: "#0F2342", fogDensity: 0.015,
    hemiSky: "#729CBE", hemiGround: "#0A111B", hemiIntensity: 0.42,
    sunColor: "#8FC2DF", sunIntensity: 1.02, sunPos: [-12, 16, 10],
    rimColor: "#38BDF8", rimIntensity: 0.48, exposure: 0.95
  },
  warm_editorial: {
    mode: "pbr", envMap: true,
    skyTop: "#2B2118", skyHorizon: "#9A826E", fogColor: "#8C7664", fogDensity: 0.009,
    hemiSky: "#EFE5DA", hemiGround: "#4F3F32", hemiIntensity: 0.50,
    sunColor: "#F5DEC4", sunIntensity: 1.10, sunPos: [10, 16, 13],
    rimColor: "#DE955B", rimIntensity: 0.34, exposure: 0.96
  },
  neon_noir: {
    mode: "pbr", envMap: true,
    skyTop: "#05050A", skyHorizon: "#1A102E", fogColor: "#110B22", fogDensity: 0.016,
    hemiSky: "#7430B2", hemiGround: "#090814", hemiIntensity: 0.40,
    sunColor: "#22D3C5", sunIntensity: 1.05, sunPos: [10, 14, 10],
    rimColor: "#E83882", rimIntensity: 0.58, exposure: 0.96
  },
  sunlit_botanical: {
    mode: "pbr", envMap: true,
    skyTop: "#132920", skyHorizon: "#3E6852", fogColor: "#2E5240", fogDensity: 0.010,
    hemiSky: "#CFE8D6", hemiGround: "#2A3425", hemiIntensity: 0.48,
    sunColor: "#F7E9C4", sunIntensity: 1.14, sunPos: [10, 15, 9],
    rimColor: "#7CC994", rimIntensity: 0.32, exposure: 0.96
  },
  apple_keynote: {
    mode: "pbr", envMap: true,
    skyTop: "#07090E", skyHorizon: "#182232", fogColor: "#101622", fogDensity: 0.010,
    hemiSky: "#CBD5E1", hemiGround: "#0F172A", hemiIntensity: 0.48,
    sunColor: "#EEF2F7", sunIntensity: 1.15, sunPos: [10, 18, 13],
    rimColor: "#60A5FA", rimIntensity: 0.42, exposure: 0.96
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
      fragmentShader: "uniform vec3 topColor; uniform vec3 bottomColor; uniform vec3 sunDir; uniform vec3 sunColor; varying vec3 vWorldPos; void main(){ vec3 d = normalize(vWorldPos); float h = clamp(d.y * 1.45 + 0.12, 0.0, 1.0); vec3 col = mix(bottomColor, topColor, pow(h, 0.65)); float s = max(dot(d, sunDir), 0.0); col += sunColor * (pow(s, 48.0) * 0.22 + pow(s, 8.0) * 0.05); gl_FragColor = vec4(min(col, vec3(0.88)), 1.0); }"
    });
    __threeSkyMesh = new THREE.Mesh(skyGeo, __threeSkyMat);
    __threeSkyMesh.userData = { isSky: true, noOutline: true };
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
    if (child && child.shadow && typeof disposeThreeShadowResources === "function") {
      // Do not destroy shadow maps on pooled active lights; only ephemeral lights
      if (!child.userData || !child.userData.__poolOwnerId) {
        disposeThreeShadowResources(child);
      }
    }
    if (child.userData && child.userData.__ephemeralGeo && child.geometry && typeof child.geometry.dispose === "function") {
      try { child.geometry.dispose(); } catch (_) {}
    }
    if (child.userData && child.userData.__ephemeralMat && child.material) {
      if (Array.isArray(child.material)) child.material.forEach((m) => { try { m && m.dispose && m.dispose(); } catch (_) {} });
      else if (typeof child.material.dispose === "function") { try { child.material.dispose(); } catch (_) {} }
    }
    if (child.userData && child.userData.__ephemeralTex && child.userData.__ephemeralTex.dispose) {
      try { child.userData.__ephemeralTex.dispose(); } catch (_) {}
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
      const noopRig = {
        splineDolly() {}, orbit() {}, pan() {}, tilt() {}, focusOn() {},
        shake() {}, handheld() {}, autoFrame() {}, dof() {}, setFocus() {},
        beatPump() { return 0; }, commercialMove() {}, orbitHero() {}
      };
      const noopOnline = Object.freeze({
        setHDRI: () => false,
        loadHDRI: () => false,
        loadPBR: (id, o) => createPbrMaterial(id, o),
        addModel: noop,
        loadModel: noop
      });
      const fallbackSc = {
        available: false,
        THREE: typeof THREE !== "undefined" ? THREE : null,
        scene: null,
        camera: null,
        mat: STUDIO3D_MAT_FACTORY,
        cam3D: noopRig,
        cameraRig: noopRig,
        online: noopOnline,
        product: Object.freeze({ addPackaging: noop, addHeroCutout: noop }),
        art: Object.freeze({ buildChiaroscuroPodium: noop, buildSculpturalArch: noop, buildKintsugiSilkStage: noop }),
        setCamera() {},
        addStagePedestal: noop,
        addLightingPreset: noop,
        addTerrain: noop, addVilla: noop, addBuilding: noop,
        addTree: noop, addPool: noop, addExtrude: noop, addBeveledExtrude: noop,
        addBox: noop, addRoundedBox: noop, addSphere: noop, addCylinder: noop,
        addTubePath: noop, addLathe: noop, addContactShadow: noop,
        addVolumetricBeam: noop, addParticleField3D: noop,
        addCharacter3D: noop, addPlant3D: noop, addFloatingCard3D: noop,
        addLight: noop, addGlowOrb: noop, addGroup: noop,
        dispose() {},
        renderTo(targetCtx) {
          targetCtx.save();
          targetCtx.fillStyle = "#101724";
          targetCtx.fillRect(0, 0, W, H);
          targetCtx.restore();
        }
      };
      if (typeof makeV11TopLevelScController === "function") {
        const top = makeV11TopLevelScController();
        fallbackSc.ik = top.ik;
        fallbackSc.rig = top.rig;
        fallbackSc.scatter = top.scatter;
        fallbackSc.mesh = top.mesh;
        fallbackSc.fx = top.fx;
        fallbackSc.cam = top.cam;
        fallbackSc.post = top.post;
        fallbackSc.hud = top.hud;
        fallbackSc.ground = top.ground;
        fallbackSc.mat = top.mat;
        fallbackSc.light = top.light;
        fallbackSc.foliage = top.foliage;
        fallbackSc.cloth = top.cloth;
      }
      return fallbackSc;
    }

    const sceneMode = String(o.mode || presetCfg.mode || "pbr").toLowerCase();
    configureRendererColorPipeline(renderer, { mode: sceneMode, exposure: o.exposure });

    const useLight = shouldUseLightPreview(!!isExportMode);
    if (!__threeScene) __threeScene = new THREE.Scene();
    else __threeScene.clear();
    const scene = __threeScene;
    scene.fog = null;
    scene.environment = null;

    // Attach calibrated Studio PBR EnvMap only in PBR mode (toon never uses envMap)
    const useEnv = sceneMode !== "toon" && o.envMap !== false && presetCfg.envMap !== false;
    const envMap = useEnv ? getSharedStudioEnvMap(renderer) : null;
    if (envMap) {
      scene.environment = envMap;
    }

    let skyTop = o.skyTop || "#1B2E28";
    let skyHorizon = o.skyHorizon || "#436358";
    let fogColor = o.fogColor || skyHorizon;
    let fogDensity = o.fogDensity !== undefined ? o.fogDensity : 0.010;
    if (o.transparent !== true && fogDensity > 0) {
      scene.fog = new THREE.FogExp2(fogColor, fogDensity);
    }

    if (o.transparent !== true && o.sky !== false) {
      scene.add(getPooledSkyMesh(skyTop, skyHorizon, o.sunColor || "#F5E8CE"));
    }

    const sceneOwnerId = `studio3d_scene_${frame}_${Math.round(t * 1000)}`;
    if (typeof __lightRigPool !== "undefined" && __lightRigPool) {
      // Release any previously active scene-owned pooled lights before building fresh frame scene
      if (__threeScene && __threeScene.userData && __threeScene.userData.__activeOwnerId) {
        __lightRigPool.releaseOwner(__threeScene.userData.__activeOwnerId);
      }
      if (__threeScene) {
        __threeScene.userData = Object.assign({}, __threeScene.userData, { __activeOwnerId: sceneOwnerId });
      }
    }

    // Calibrated Lighting Rig tagged userData.rig = "preset" (idempotent preset switching & pooled)
    const hemi = (typeof __lightRigPool !== "undefined" && __lightRigPool
      ? __lightRigPool.acquire("hemisphere", sceneOwnerId, () => new THREE.HemisphereLight("#D9ECFF", "#3C4654", 0.48))
      : null) || new THREE.HemisphereLight("#D9ECFF", "#3C4654", 0.48);
    hemi.color.set(o.hemiSky || "#D9ECFF");
    hemi.groundColor.set(o.hemiGround || "#3C4654");
    hemi.intensity = o.hemiIntensity !== undefined ? o.hemiIntensity : 0.48;
    hemi.userData.rig = "preset";
    scene.add(hemi);

    const sun = (typeof __lightRigPool !== "undefined" && __lightRigPool
      ? __lightRigPool.acquire("directional", sceneOwnerId, () => new THREE.DirectionalLight("#FFF1D6", 1.12))
      : null) || new THREE.DirectionalLight("#FFF1D6", 1.12);
    sun.color.set(o.sunColor || "#FFF1D6");
    sun.intensity = o.sunIntensity !== undefined ? o.sunIntensity : 1.12;
    const sunPos = o.sunPos || [10, 15, 9];
    sun.position.set(sunPos[0], sunPos[1], sunPos[2]);
    const enableShadows = o.shadows !== false && !useLight;
    sun.castShadow = enableShadows;
    const shadowSize = isExportMode ? 2048 : 512;
    sun.shadow.mapSize.width = shadowSize;
    sun.shadow.mapSize.height = shadowSize;
    const ext = o.shadowExtent || 14;
    sun.shadow.camera.near = 1;
    sun.shadow.camera.far = 65;
    sun.shadow.camera.left = -ext;
    sun.shadow.camera.right = ext;
    sun.shadow.camera.top = ext;
    sun.shadow.camera.bottom = -ext;
    sun.shadow.bias = -0.0005;
    sun.userData.rig = "preset";
    scene.add(sun);

    const rim = (typeof __lightRigPool !== "undefined" && __lightRigPool
      ? __lightRigPool.acquire("directional", sceneOwnerId, () => new THREE.DirectionalLight("#9ECDF5", 0.32))
      : null) || new THREE.DirectionalLight("#9ECDF5", 0.32);
    rim.color.set(o.rimColor || "#9ECDF5");
    rim.intensity = o.rimIntensity !== undefined ? o.rimIntensity : 0.32;
    rim.position.set(-10, 9, -12);
    rim.userData.rig = "preset";
    scene.add(rim);

    function addLightingPreset(presetName, customPresetOpts) {
      const pCfg = Object.assign({}, STUDIO3D_LIGHTING_PRESETS[presetName] || STUDIO3D_LIGHTING_PRESETS.studio_soft, customPresetOpts || {});
      // Idempotently remove any extra preset-tagged lights before updating canonical rig
      for (let i = scene.children.length - 1; i >= 0; i--) {
        const ch = scene.children[i];
        if (ch && ch.userData && ch.userData.rig === "preset" && ch !== hemi && ch !== sun && ch !== rim) {
          scene.remove(ch);
        }
      }
      hemi.color.set(pCfg.hemiSky);
      hemi.groundColor.set(pCfg.hemiGround);
      hemi.intensity = pCfg.hemiIntensity;
      sun.color.set(pCfg.sunColor);
      sun.intensity = pCfg.sunIntensity;
      if (pCfg.sunPos) sun.position.set(pCfg.sunPos[0], pCfg.sunPos[1], pCfg.sunPos[2]);
      rim.color.set(pCfg.rimColor);
      rim.intensity = pCfg.rimIntensity;
      const pMode = String(pCfg.mode || sceneMode || "pbr").toLowerCase();
      scene.environment = (pMode !== "toon" && pCfg.envMap !== false) ? getSharedStudioEnvMap(renderer) : null;
      configureRendererColorPipeline(renderer, { mode: pMode, exposure: pCfg.exposure });
      if (o.transparent !== true && pCfg.fogDensity > 0) {
        scene.fog = new THREE.FogExp2(pCfg.fogColor, pCfg.fogDensity);
      } else if (pCfg.fogDensity === 0) {
        scene.fog = null;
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
      },
      setFocus(distanceOrTarget, aperture) {
        dofBlurAmount = clampNum(aperture !== undefined ? Number(aperture) : 0.08, 0, 1);
      },
      beatPump() { return 0; }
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
      const col = cfg.color || "#F5E2AE";
      // Clamp volumetric beam opacity and use NormalBlending so hero foliage never washes out
      const op = clampNum(cfg.opacity !== undefined ? cfg.opacity : 0.08, 0.01, 0.12);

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
        blending: THREE.NormalBlending,
        uniforms: {
          uColor: { value: new THREE.Color(col) },
          uOpacity: { value: op }
        },
        vertexShader: "varying vec2 vUv; varying vec3 vNorm; void main(){ vUv = uv; vNorm = normalize(normalMatrix * normal); gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }",
        fragmentShader: "uniform vec3 uColor; uniform float uOpacity; varying vec2 vUv; varying vec3 vNorm; void main(){ float vFade = smoothstep(0.0, 0.25, vUv.y) * (1.0 - smoothstep(0.55, 1.0, vUv.y)); float edge = pow(max(0.0, abs(vNorm.z)), 1.5); gl_FragColor = vec4(uColor, uOpacity * vFade * edge); }"
      });

      const mesh = new THREE.Mesh(geo, mat);
      mesh.userData = { __ephemeralGeo: true, __ephemeralMat: true, noOutline: true };
      mesh.position.copy(mid);
      const up = new THREE.Vector3(0, -1, 0);
      mesh.quaternion.setFromUnitVectors(up, dir.clone().normalize());
      scene.add(mesh);
      return mesh;
    }

    function addParticleField3D(opts) {
      const cfg = opts || {};
      const type = String(cfg.type || "dust").toLowerCase();
      const count = clampNum(cfg.count || (isExportMode ? 120 : 65), 10, 350);
      const area = cfg.area || [14, 10, 14];
      const center = cfg.center || [0, 3.5, 0];
      const col = clampAlbedoHex(cfg.color || (type === "fireflies" ? "#F0D060" : (type === "rain" ? "#93C5FD" : "#E6E2D5")));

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
        size: cfg.size !== undefined ? cfg.size : (type === "fireflies" ? 0.14 : 0.08),
        transparent: true,
        opacity: clampNum(cfg.opacity !== undefined ? cfg.opacity : 0.52, 0.05, 0.85),
        blending: cfg.additive ? THREE.AdditiveBlending : THREE.NormalBlending,
        depthWrite: false
      });
      const pts = new THREE.Points(geo, mat);
      pts.userData = { __ephemeralGeo: true, __ephemeralMat: true, noOutline: true };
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
      const growth = cfg.growth !== undefined ? clampNum(cfg.growth, 0.05, 1) : 1;
      const windAmt = cfg.wind !== undefined ? Number(cfg.wind) : 0.85;
      const seed = cfg.seed !== undefined ? cfg.seed : Math.round((pos[0] || 0) * 31 + (pos[2] || 0) * 17 + 42);
      const rng = createSeededRng(seed);

      // Matte terracotta LatheGeometry pot with rolled lip rim & subtle mineral grain
      if (cfg.pot !== false) {
        const potMat = createPbrMaterial("clay", {
          color: cfg.potColor || "#B5603A",
          roughness: 0.82,
          envMapIntensity: 0.28
        });
        const potProfile = [
          new THREE.Vector2(0.01, 0.0),
          new THREE.Vector2(0.36, 0.0),
          new THREE.Vector2(0.39, 0.05),
          new THREE.Vector2(0.49, 0.56),
          new THREE.Vector2(0.55, 0.60),
          new THREE.Vector2(0.57, 0.68),
          new THREE.Vector2(0.55, 0.72),
          new THREE.Vector2(0.47, 0.72),
          new THREE.Vector2(0.44, 0.62)
        ];
        const potGeo = getPooledThreeGeo("terracotta_pot_v31", () => new THREE.LatheGeometry(potProfile, 26));
        const potMesh = new THREE.Mesh(potGeo, potMat);
        potMesh.castShadow = enableShadows;
        potMesh.receiveShadow = enableShadows;
        grp.add(potMesh);
      }

      // Dark moist soil mound + deterministic decorative river pebbles
      const soilMat = createPbrMaterial("soil", { color: cfg.soilColor || "#3B281E" });
      const mound = new THREE.Mesh(sphGeo(0.44, 16, 10), soilMat);
      mound.position.y = cfg.pot !== false ? 0.63 : 0.04;
      mound.scale.set(1.0, 0.26, 1.0);
      mound.receiveShadow = enableShadows;
      grp.add(mound);

      const pebbleMat = createPbrMaterial("stone", { color: "#6B645C", roughness: 0.86 });
      for (let k = 0; k < 6; k++) {
        const a = (k / 6) * Math.PI * 2 + rng() * 0.4;
        const rad = 0.16 + rng() * 0.20;
        const peb = new THREE.Mesh(sphGeo(0.032 + rng() * 0.022, 8, 6), pebbleMat);
        peb.scale.set(1.3, 0.55, 1.0);
        peb.position.set(Math.cos(a) * rad, (cfg.pot !== false ? 0.66 : 0.07), Math.sin(a) * rad);
        grp.add(peb);
      }

      const baseY = cfg.pot !== false ? 0.64 : 0.06;
      const stemBaseH = (cfg.stemHeight || 1.65) * growth;
      const leafCount = clampNum(Math.round(cfg.leaves !== undefined ? cfg.leaves : 8), 3, 12);
      const leafHex = clampAlbedoHex(cfg.leafColor || "#247345");
      const leafPair = getMonsteraLeafTextures(leafHex);

      const stemMat = createPbrMaterial("moss", {
        color: cfg.stemColor || "#1E5B37",
        roughness: 0.78,
        envMapIntensity: 0.28
      });
      const leafMat = getPooledStdMat({
        color: "#FFFFFF",
        map: leafPair.map,
        bumpMap: leafPair.bumpMap,
        bumpScale: 0.014,
        roughness: 0.64,
        metalness: 0.02,
        envMapIntensity: 0.34,
        side: THREE.DoubleSide,
        _texKey: "monstera_leaf:" + leafHex
      });

      // Radial arching petioles + fenestrated Monstera deliciosa blades
      for (let i = 0; i < leafCount; i++) {
        const tier = i / Math.max(1, leafCount - 1);
        const azimuth = i * 2.39996 + rng() * 0.18;
        const leafGrowth = clampNum(growth * 1.18 - tier * 0.16, 0.12, 1.0);
        const reach = (0.34 + (1.0 - tier * 0.35) * 0.42) * leafGrowth;
        const tipH = (0.48 + tier * 0.56) * stemBaseH;

        // Deterministic pure-from-t wind sway (stiffer near base, looser on outer leaves)
        const swayAmp = (0.045 + tier * 0.055) * windAmt;
        const swX = Math.sin(t * 1.7 + i * 1.13) * swayAmp;
        const swZ = Math.cos(t * 1.35 + i * 0.87) * swayAmp * 0.8;

        const dirX = Math.cos(azimuth);
        const dirZ = Math.sin(azimuth);

        const p0 = new THREE.Vector3(dirX * 0.04, baseY, dirZ * 0.04);
        const p1 = new THREE.Vector3(dirX * reach * 0.45 + swX * 0.4, baseY + tipH * 0.64, dirZ * reach * 0.45 + swZ * 0.4);
        const p2 = new THREE.Vector3(dirX * reach + swX, baseY + tipH, dirZ * reach + swZ);
        const petioleCurve = new THREE.CatmullRomCurve3([p0, p1, p2]);
        const petioleGeo = new THREE.TubeGeometry(petioleCurve, isExportMode ? 14 : 9, 0.028 * (1.05 - tier * 0.25), 6, false);
        const petioleMesh = new THREE.Mesh(petioleGeo, stemMat);
        petioleMesh.userData.__ephemeralGeo = true;
        petioleMesh.castShadow = enableShadows;
        grp.add(petioleMesh);

        const bladeLen = (0.62 + (1.0 - Math.abs(tier - 0.45)) * 0.36) * leafGrowth;
        const bladeKey = "monstera_blade:" + Math.round(bladeLen * 20) + ":" + (i % 3);
        const bladeGeo = getPooledThreeGeo(bladeKey, () => buildMonsteraLeafGeo({
          length: bladeLen,
          width: bladeLen * 0.84,
          holes: bladeLen > 0.52 ? 3 : 2,
          cup: 0.13,
          droop: 0.26 + (1 - tier) * 0.10,
          seed: seed + i * 13
        }));
        const leafMesh = new THREE.Mesh(bladeGeo, leafMat);
        leafMesh.position.copy(p2);
        // Orient blade outward along azimuth and pitch gracefully
        leafMesh.rotation.order = "YXZ";
        leafMesh.rotation.y = Math.atan2(dirX, dirZ);
        leafMesh.rotation.x = 0.26 - tier * 0.22 + Math.sin(t * 2.1 + i * 1.4) * 0.045 * windAmt;
        leafMesh.rotation.z = Math.cos(t * 1.6 + i) * 0.04 * windAmt;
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
      const c = makeCanvas(cw, ch);
      const g = c.getContext("2d");

      g.fillStyle = cfg.bgColor || "rgba(15, 23, 42, 0.90)";
      g.fillRect(0, 0, cw, ch);
      g.strokeStyle = cfg.accentColor || "#38BDF8";
      g.lineWidth = 10;
      g.strokeRect(5, 5, cw - 10, ch - 10);

      g.fillStyle = cfg.accentColor || "#38BDF8";
      g.fillRect(28, 28, 84, 8);

      g.fillStyle = "#EAE6DC";
      g.font = "700 38px 'Plus Jakarta Sans', sans-serif";
      g.fillText(String(cfg.title || "STUDIO 3D"), 28, 82);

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
      applyColorTexEncoding(tex);
      const mat = new THREE.MeshStandardMaterial({
        map: tex,
        roughness: 0.68,
        metalness: 0.08,
        envMapIntensity: 0.25,
        transparent: true,
        opacity: cfg.opacity !== undefined ? cfg.opacity : 0.96
      });
      const mesh = new THREE.Mesh(boxGeo(w, h, 0.08), mat);
      mesh.userData = { __ephemeralMat: true, __ephemeralTex: tex, noOutline: true };
      mesh.position.set(pos[0], pos[1] + Math.sin(t * 2.0 + pos[0]) * 0.06, pos[2]);
      if (cfg.rot) mesh.rotation.set(cfg.rot[0], cfg.rot[1], cfg.rot[2]);
      else if (cfg.lookAtCamera !== false) mesh.lookAt(camera.position);
      mesh.scale.set(pop, pop, pop);
      mesh.castShadow = enableShadows;
      scene.add(mesh);
      return mesh;
    }

    // Optional POV viewmodel pass (populated by cam3D.attachPovProp in Phase 5)
    let __povScene = null;
    let __povCamera = null;
    let __activePostPreset = "none";

    function setPovRig(povSceneObj, povCamObj) {
      __povScene = povSceneObj;
      __povCamera = povCamObj;
    }

    const v11PostState = typeof createV11PostState === "function" ? createV11PostState() : null;

    const postApi = Object.freeze({
      preset(name, postOpts) {
        const key = String(name || "none").toLowerCase().trim();
        __activePostPreset = STUDIO3D_POST_PRESETS[key] ? key : "none";
        const cfg = Object.assign({}, STUDIO3D_POST_PRESETS[__activePostPreset], postOpts || {});
        if (cfg.mode) {
          configureRendererColorPipeline(renderer, { mode: cfg.mode, exposure: cfg.exposure });
        }
        return cfg;
      },
      getActive: () => __activePostPreset,
      configure(options) {
        if (!v11PostState || typeof validateAndMergeV11PostConfig !== "function") {
          return Object.freeze({ enabled: false, toneMapping: "none", exposure: 1.0, dither: false, bloom: Object.freeze({ enabled: false, threshold: 0.85, strength: 0.45, radius: 1.0 }) });
        }
        return validateAndMergeV11PostConfig(v11PostState, options);
      },
      getConfig() {
        if (!v11PostState || typeof cloneFrozenPostConfig !== "function") {
          return Object.freeze({ enabled: false, toneMapping: "none", exposure: 1.0, dither: false, bloom: Object.freeze({ enabled: false, threshold: 0.85, strength: 0.45, radius: 1.0 }) });
        }
        return cloneFrozenPostConfig(v11PostState);
      }
    });

    function renderTo(targetCtx, alpha) {
      auditSceneMaterials(scene);
      // Validate camera finite state before WebGL draw
      if (
        !Number.isFinite(camera.position.x) ||
        !Number.isFinite(camera.position.y) ||
        !Number.isFinite(camera.position.z) ||
        !Number.isFinite(camera.fov)
      ) {
        const err = new Error("[BLOCKED_NONFINITE_GRAPHICS_STATE] Camera position or FOV is non-finite (NaN/Infinity).");
        err.code = "BLOCKED_NONFINITE_GRAPHICS_STATE";
        throw err;
      }

      const usedV11Post = !!(
        v11PostState &&
        v11PostState.optedIn &&
        typeof renderV11PostProcess === "function" &&
        renderV11PostProcess(renderer, scene, camera, __povScene, __povCamera, W, H, !!o.transparent, v11PostState)
      );

      if (!usedV11Post) {
        renderer.setClearColor(0x000000, o.transparent ? 0 : 1);
        renderer.autoClear = true;
        renderer.render(scene, camera);

        // Second pass for first-person POV props (clearDepth prevents wall clipping)
        if (__povScene && __povCamera) {
          renderer.autoClear = false;
          renderer.clearDepth();
          renderer.render(__povScene, __povCamera);
          renderer.autoClear = true;
        }
      }

      // Single color path: strictly source-over copy into 2D compositor (with optional 3D-only DoF bokeh)
      targetCtx.save();
      targetCtx.globalCompositeOperation = "source-over";
      if (alpha !== undefined) targetCtx.globalAlpha *= clampNum(alpha, 0, 1);
      const activeDof = cam3D.__dofState && cam3D.__dofState.enabled
        ? cam3D.__dofState
        : (dofBlurAmount > 0.001 ? { enabled: true, focusDistance: 4.5, aperture: dofBlurAmount } : null);
      if (activeDof && typeof applyStudio3DDepthOfFieldPost === "function") {
        applyStudio3DDepthOfFieldPost(targetCtx, __threeCanvas, camera, activeDof, W, H, !!isExportMode);
      } else {
        targetCtx.drawImage(__threeCanvas, 0, 0, W, H);
      }
      targetCtx.restore();

      __studioLayerState.markWorld3D();
      if (__povScene) disposeEphemeralObjects(__povScene);
      disposeEphemeralObjects(scene);
    }

    // Bind Phase 5 cam3D extensions if loaded
    if (typeof enhanceCam3DApi === "function") {
      enhanceCam3DApi(cam3D, camera, lookTarget, scene, W, H, t, fps, aspect, setPovRig);
    }

    const sceneOutlinesApi = {
      addOutline: (targetObj, oOpts) => addOutlineToObject(targetObj, oOpts, W, H),
      enableSceneOutlines: (oOpts) => enableSceneOutlinesHelper(scene, oOpts, W, H),
      disposeOutlines: () => disposeOutlinesInRoot(scene),
      addEdgeLines: (mesh, col, angle, eOpts) => addThickEdgeLines(mesh, col, angle, eOpts, W, H),
      addBlobShadow: (target, bOpts) => addBlobShadowHelper(scene, target, bOpts)
    };

    const baseKitApi = typeof makeStudio3DKitApi === "function" ? makeStudio3DKitApi(scene, enableShadows, W, H, t) : {};
    const kitApi = typeof enhanceStudio3DKitV40 === "function"
      ? enhanceStudio3DKitV40(baseKitApi, scene, enableShadows, W, H, t, !!isExportMode)
      : baseKitApi;
    const weatherApi = typeof makeStudio3DWeatherApi === "function"
      ? makeStudio3DWeatherApi(scene, renderer, hemi, sun, rim, W, H, t, rand, !!isExportMode)
      : null;

    function setCamera(pos, target, fov) {
      if (Array.isArray(pos) && pos.length >= 3) {
        camera.position.set(Number(pos[0]) || 0, Number(pos[1]) || 0, Number(pos[2]) || 0);
      } else if (pos && typeof pos === "object" && pos.x !== undefined) {
        camera.position.set(Number(pos.x) || 0, Number(pos.y) || 0, Number(pos.z) || 0);
      }
      if (Array.isArray(target) && target.length >= 3) {
        lookTarget.set(Number(target[0]) || 0, Number(target[1]) || 0, Number(target[2]) || 0);
      } else if (target && typeof target === "object" && target.x !== undefined) {
        lookTarget.set(Number(target.x) || 0, Number(target.y) || 0, Number(target.z) || 0);
      }
      if (typeof fov === "number" && isFinite(fov) && fov >= 10 && fov <= 120) {
        camera.fov = fov;
        camera.updateProjectionMatrix();
      }
      camera.lookAt(lookTarget);
      camera.updateMatrixWorld(true);
      return camera;
    }

    function addStagePedestal(pOpts) {
      const cfg = pOpts || {};
      const grp = new THREE.Group();
      grp.name = "stage_pedestal";
      const radius = Math.max(0.2, Number(cfg.radius !== undefined ? cfg.radius : 1.75));
      const height = Math.max(0.08, Number(cfg.height !== undefined ? cfg.height : 0.42));
      const segs = isExportMode ? 56 : 36;
      const mat = (cfg.material && cfg.material.isMaterial)
        ? cfg.material
        : createPbrMaterial(cfg.preset || "marble", {
          color: cfg.color || "#E6E4DC",
          roughness: cfg.roughness !== undefined ? Number(cfg.roughness) : 0.28,
          metalness: cfg.metalness !== undefined ? Number(cfg.metalness) : 0.06
        });

      const bodyGeo = cylGeo(radius, radius * 1.06, height, segs);
      const bodyMesh = new THREE.Mesh(bodyGeo, mat);
      bodyMesh.position.y = height * 0.5;
      bodyMesh.castShadow = enableShadows && cfg.castShadow !== false;
      bodyMesh.receiveShadow = enableShadows && cfg.receiveShadow !== false;
      grp.add(bodyMesh);

      // Subtle architectural top bevel lip
      const topGeo = cylGeo(radius * 0.96, radius * 1.0, Math.min(0.05, height * 0.14), segs);
      const topMesh = new THREE.Mesh(topGeo, mat);
      topMesh.position.y = height + Math.min(0.025, height * 0.07);
      topMesh.receiveShadow = enableShadows && cfg.receiveShadow !== false;
      grp.add(topMesh);

      // Optional metallic rim accent ring
      if (cfg.rimColor !== false) {
        const rimMat = getPooledStdMat({
          color: cfg.rimColor || "#D4AF37",
          roughness: 0.24,
          metalness: 0.88
        });
        const rimKey = "ped_rim:" + Math.round(radius * 100);
        const rimGeo = getPooledThreeGeo(rimKey, () => new THREE.TorusGeometry(radius * 0.985, 0.018, 10, segs));
        const rimMesh = new THREE.Mesh(rimGeo, rimMat);
        rimMesh.rotation.x = Math.PI * 0.5;
        rimMesh.position.y = height;
        grp.add(rimMesh);
      }

      if (Array.isArray(cfg.pos) && cfg.pos.length >= 3) {
        grp.position.set(Number(cfg.pos[0]) || 0, Number(cfg.pos[1]) || 0, Number(cfg.pos[2]) || 0);
      } else {
        const px = Number(cfg.x || 0);
        const py = cfg.y !== undefined ? Number(cfg.y) : 0;
        const pz = Number(cfg.z || 0);
        grp.position.set(px, py, pz);
      }
      scene.add(grp);
      return grp;
    }

    const cameraRigApi = Object.freeze({
      orbitHero(rOpts) {
        const ro = rOpts || {};
        const tgt = Array.isArray(ro.target) ? ro.target : [0, 1.0, 0];
        const radius = Number(ro.radius !== undefined ? ro.radius : 4.2);
        const height = Number(ro.height !== undefined ? ro.height : 1.5);
        const angle = ro.angle !== undefined ? Number(ro.angle) : (t * 0.45);
        const effRadius = (ro.autoAspect !== false && aspect < 0.8) ? radius * 1.15 : radius;
        camera.position.set(
          tgt[0] + Math.sin(angle) * effRadius,
          tgt[1] + height + (ro.breath !== false ? Math.sin(t * 0.9) * 0.03 : 0),
          tgt[2] + Math.cos(angle) * effRadius
        );
        lookTarget.set(tgt[0], tgt[1], tgt[2]);
        if (typeof ro.fov === "number" && isFinite(ro.fov) && ro.fov >= 10 && ro.fov <= 120) {
          camera.fov = ro.fov;
          camera.updateProjectionMatrix();
        }
        camera.lookAt(lookTarget);
        camera.updateMatrixWorld(true);
      },
      orbit: cam3D.orbit,
      pan: cam3D.pan,
      splineDolly: cam3D.splineDolly,
      focusOn: cam3D.focusOn,
      setCamera
    });

    let sceneDisposed = false;
    function disposeSceneResources() {
      if (sceneDisposed) return;
      sceneDisposed = true;
      if (typeof __lightRigPool !== "undefined" && __lightRigPool) {
        __lightRigPool.releaseOwner(sceneOwnerId);
      }
      if (typeof __sceneResourceTracker !== "undefined" && __sceneResourceTracker) {
        __sceneResourceTracker.disposeOwner(sceneOwnerId);
      }
      if (__povScene) disposeEphemeralObjects(__povScene);
      disposeEphemeralObjects(scene);
    }

    const sceneApi = {
      available: true,
      THREE: typeof THREE !== "undefined" ? THREE : null,
      mat: STUDIO3D_MAT_FACTORY,
      geo: STUDIO3D_GEO_FACTORY,
      tex: typeof STUDIO3D_TEX_API !== "undefined" ? STUDIO3D_TEX_API : null,
      kit: kitApi,
      weather: weatherApi,
      actor: typeof makeStudio3DActorApi === "function" ? makeStudio3DActorApi(scene, enableShadows, W, H, t) : null,
      post: postApi,
      debug: STUDIO3D_DEBUG_API,
      safe: STUDIO3D_SAFE_API,
      anim: STUDIO3D_ANIM_API,
      rng: createSeededRng,
      scene,
      camera,
      cam3D,
      cameraRig: cameraRigApi,
      setCamera,
      addStagePedestal,
      addLightingPreset,
      addOutline: sceneOutlinesApi.addOutline,
      enableSceneOutlines: sceneOutlinesApi.enableSceneOutlines,
      disposeOutlines: sceneOutlinesApi.disposeOutlines,
      addEdgeLines: sceneOutlinesApi.addEdgeLines,
      addBlobShadow: sceneOutlinesApi.addBlobShadow,
      toon: Object.freeze({
        mat: createToonMaterial,
        addOutline: sceneOutlinesApi.addOutline,
        enableSceneOutlines: sceneOutlinesApi.enableSceneOutlines,
        disposeOutlines: sceneOutlinesApi.disposeOutlines,
        addEdgeLines: sceneOutlinesApi.addEdgeLines
      }),
      addCutawayBlock: typeof addCutawayBlockHelper === "function" ? (cOpts) => addCutawayBlockHelper(scene, enableShadows, cOpts, t) : () => null,
      projectToScreen: typeof projectToScreenHelper === "function" ? (targetObj, camArg, wArg, hArg) => projectToScreenHelper(targetObj, camArg || camera, wArg || W, hArg || H) : null,
      worldToScreenRect: typeof worldToScreenRectHelper === "function" ? (obj3d, camArg, wArg, hArg) => worldToScreenRectHelper(obj3d, camArg || camera, wArg || W, hArg || H) : null,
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
        const pt = (typeof __lightRigPool !== "undefined" && __lightRigPool
          ? __lightRigPool.acquire("point", sceneOwnerId, () => new THREE.PointLight("#FFF5E4", 0.85, 14))
          : null);
        if (!pt) return null;
        pt.color.set(color || "#FFF5E4");
        pt.intensity = clampNum(intensity || 0.85, 0, 2.0);
        pt.distance = distance || 14;
        pt.position.set(pos[0], pos[1], pos[2]);
        scene.add(pt);
        return pt;
      },
      addGroup() { const g = new THREE.Group(); scene.add(g); return g; },
      dispose: disposeSceneResources,
      renderTo
    };
    if (typeof attachStudio3DDkvExtensions === "function") {
      attachStudio3DDkvExtensions(sceneApi, scene, camera, cam3D, enableShadows, W, H, t, p, rand);
    }
    if (typeof makeStudio3DOnlineApi === "function") {
      sceneApi.online = makeStudio3DOnlineApi(sceneApi, scene, () => renderer, enableShadows, t);
    }
    // v11/v11.5 Additive Cinema-Precision & Auteur 3D Namespaces (collision-safe registration on sceneApi)
    if (typeof registerAdditiveNamespace === "function") {
      if (typeof V11_IK_NAMESPACE !== "undefined") registerAdditiveNamespace(sceneApi, "ik", V11_IK_NAMESPACE);
      if (typeof makeV11RigNamespace === "function") registerAdditiveNamespace(sceneApi, "rig", makeV11RigNamespace(scene));
      if (typeof V11_SCATTER_NAMESPACE !== "undefined") registerAdditiveNamespace(sceneApi, "scatter", V11_SCATTER_NAMESPACE);
      if (typeof V11_MESH_NAMESPACE !== "undefined") registerAdditiveNamespace(sceneApi, "mesh", V11_MESH_NAMESPACE);
      if (typeof makeV11FxNamespace === "function") registerAdditiveNamespace(sceneApi, "fx", makeV11FxNamespace(scene));
      if (typeof V11_CAM_NAMESPACE !== "undefined") registerAdditiveNamespace(sceneApi, "cam", V11_CAM_NAMESPACE);
      if (typeof V11_HUD_NAMESPACE !== "undefined") registerAdditiveNamespace(sceneApi, "hud", V11_HUD_NAMESPACE);
      if (typeof makeV115GroundNamespace === "function") registerAdditiveNamespace(sceneApi, "ground", makeV115GroundNamespace(scene));
      if (typeof V115_MAT_NAMESPACE !== "undefined") registerAdditiveNamespace(sceneApi, "mat", V115_MAT_NAMESPACE);
      if (typeof makeV115LightNamespace === "function") registerAdditiveNamespace(sceneApi, "light", makeV115LightNamespace(scene));
      if (typeof makeV115FoliageNamespace === "function") registerAdditiveNamespace(sceneApi, "foliage", makeV115FoliageNamespace(scene));
      if (typeof makeV115ClothNamespace === "function") registerAdditiveNamespace(sceneApi, "cloth", makeV115ClothNamespace(scene));
    }
    return sceneApi;
  }

  return Object.freeze({
    isAvailable: () => ensureThreeLoaded(),
    mat: STUDIO3D_MAT_FACTORY,
    geo: STUDIO3D_GEO_FACTORY,
    tex: typeof STUDIO3D_TEX_API !== "undefined" ? STUDIO3D_TEX_API : null,
    online: typeof makeStudio3DOnlineApi === "function"
      ? makeStudio3DOnlineApi(null, null, () => __threeRenderer, !shouldUseLightPreview(!!isExportMode), t)
      : Object.freeze({ setHDRI: () => false, loadHDRI: () => false, loadPBR: (id, o) => createPbrMaterial(id, o), addModel: () => null, loadModel: () => null }),
    post: Object.freeze({
      presets: Object.keys(STUDIO3D_POST_PRESETS),
      preset: (name, opts) => {
        const key = String(name || "none").toLowerCase().trim();
        return Object.assign({}, STUDIO3D_POST_PRESETS[key] || STUDIO3D_POST_PRESETS.none, opts || {});
      }
    }),
    toon: Object.freeze({
      mat: createToonMaterial,
      addOutline: (obj, opts) => addOutlineToObject(obj, opts, W, H),
      enableSceneOutlines: (scObj, opts) => enableSceneOutlinesHelper(scObj, opts, W, H),
      disposeOutlines: (rootObj) => disposeOutlinesInRoot(rootObj),
      addEdgeLines: (mesh, col, angle, opts) => addThickEdgeLines(mesh, col, angle, opts, W, H)
    }),
    addOutline: (obj, opts) => addOutlineToObject(obj, opts, W, H),
    enableSceneOutlines: (scObj, opts) => enableSceneOutlinesHelper(scObj, opts, W, H),
    disposeOutlines: (rootObj) => disposeOutlinesInRoot(rootObj),
    addEdgeLines: (mesh, col, angle, opts) => addThickEdgeLines(mesh, col, angle, opts, W, H),
    addBlobShadow: (sceneObj, target, opts) => addBlobShadowHelper(sceneObj, target, opts),
    projectToScreen: typeof projectToScreenHelper === "function" ? (targetObj, camArg, wArg, hArg) => projectToScreenHelper(targetObj, camArg, wArg || W, hArg || H) : null,
    worldToScreenRect: typeof worldToScreenRectHelper === "function" ? (obj3d, camArg, wArg, hArg) => worldToScreenRectHelper(obj3d, camArg, wArg || W, hArg || H) : null,
    debug: STUDIO3D_DEBUG_API,
    safe: STUDIO3D_SAFE_API,
    anim: STUDIO3D_ANIM_API,
    rng: createSeededRng,
    presets: Object.keys(STUDIO3D_LIGHTING_PRESETS),
    createScene,
    springPop
  });
}
