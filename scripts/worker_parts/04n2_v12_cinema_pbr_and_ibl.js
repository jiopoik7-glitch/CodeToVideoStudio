// =======================================================
// CODETOVIDEO STUDIO v12.0 (PHASE 2) — MOBILE LOOKDEV CORE,
// AgX TONE MAPPING, PROCEDURAL STUDIO IBL (5 PRESETS + CACHED PMREM),
// PHYSICAL MATERIALS (sc.mat.*), HEIGHT FOG & AUTO-BEVEL GEOMETRY (sc.geo.*)
// =======================================================

// ---------------------------------------------------------------------------
// 1. PROCEDURAL STUDIO IBL PRESETS (5 REQUIRED + PHASE 1 COMPAT ALIASES)
// ---------------------------------------------------------------------------
const V12_IBL_PRESETS = Object.freeze({
  clean_cyclorama: Object.freeze({
    id: "clean_cyclorama",
    bg: "#161A22",
    key: { color: "#FFFFFF", intensity: 4.8, pos: [4.2, 5.2, 4.0], size: [5.5, 3.5] },
    fill: { color: "#D4E4FF", intensity: 2.2, pos: [-5.0, 2.8, 2.5], size: [6.5, 4.2] },
    rim: { color: "#FFF2DC", intensity: 3.4, pos: [0.0, 4.2, -5.2], size: [6.8, 2.2] },
    accent: { color: "#E8F0FF", intensity: 1.4, pos: [0.0, 6.2, 0.5], size: [7.0, 5.0] },
    floor: { color: "#222733", intensity: 0.52 }
  }),
  warm_atelier: Object.freeze({
    id: "warm_atelier",
    bg: "#1F1B17",
    key: { color: "#FFF0D8", intensity: 4.4, pos: [4.0, 4.2, 4.0], size: [6.0, 4.0] },
    fill: { color: "#D6C5B2", intensity: 1.95, pos: [-4.2, 3.0, 2.2], size: [5.2, 4.0] },
    rim: { color: "#FFDFB8", intensity: 2.8, pos: [1.0, 4.0, -5.0], size: [6.0, 2.5] },
    accent: { color: "#FFE8C6", intensity: 1.2, pos: [-1.5, 5.8, -1.0], size: [5.0, 3.5] },
    floor: { color: "#2A241E", intensity: 0.50 }
  }),
  dark_luxury: Object.freeze({
    id: "dark_luxury",
    bg: "#07090E",
    key: { color: "#FFF6E8", intensity: 5.4, pos: [2.8, 5.5, 2.8], size: [2.6, 3.2] },
    fill: { color: "#435370", intensity: 0.72, pos: [-4.5, 2.2, 3.0], size: [3.8, 2.8] },
    rim: { color: "#FFD59A", intensity: 4.2, pos: [-0.8, 3.6, -5.0], size: [5.5, 1.2] },
    accent: { color: "#9CC2FF", intensity: 1.6, pos: [4.2, 2.6, -3.2], size: [2.2, 4.0] },
    floor: { color: "#0B0D14", intensity: 0.18 }
  }),
  botanical_conservatory: Object.freeze({
    id: "botanical_conservatory",
    bg: "#131D18",
    key: { color: "#F4FFE8", intensity: 4.5, pos: [1.5, 6.2, 2.5], size: [7.5, 6.0] },
    fill: { color: "#B8DEC4", intensity: 2.1, pos: [-5.0, 3.0, 1.5], size: [6.5, 4.5] },
    rim: { color: "#FFF0B8", intensity: 3.1, pos: [3.5, 4.0, -4.5], size: [5.0, 3.0] },
    accent: { color: "#8ED1A8", intensity: 1.3, pos: [-2.0, 5.5, -2.5], size: [5.5, 4.0] },
    floor: { color: "#1C2920", intensity: 0.45 }
  }),
  golden_outdoor: Object.freeze({
    id: "golden_outdoor",
    bg: "#211610",
    key: { color: "#FFC27A", intensity: 6.0, pos: [5.5, 3.0, 3.2], size: [4.0, 3.2] },
    fill: { color: "#7CA8E0", intensity: 2.0, pos: [-5.2, 4.5, -1.0], size: [7.5, 5.0] },
    rim: { color: "#FFE0A8", intensity: 4.0, pos: [2.0, 2.5, -5.5], size: [6.0, 2.4] },
    accent: { color: "#9EC4F0", intensity: 1.8, pos: [0.0, 6.5, 0.0], size: [9.0, 9.0] },
    floor: { color: "#302116", intensity: 0.48 }
  }),
  // Phase 1 backward-compatible aliases
  studio_softbox: Object.freeze({
    id: "studio_softbox",
    aliasOf: "clean_cyclorama",
    bg: "#12151C",
    key: { color: "#FFFFFF", intensity: 4.5, pos: [4, 5, 4], size: [5, 3] },
    fill: { color: "#C8DCFF", intensity: 2.0, pos: [-5, 2.5, 2], size: [6, 4] },
    rim: { color: "#FFE8C8", intensity: 3.2, pos: [0, 4, -5], size: [6, 2] },
    floor: { color: "#1A1E28", intensity: 0.4 }
  }),
  golden_cyclorama: Object.freeze({
    id: "golden_cyclorama",
    aliasOf: "golden_outdoor",
    bg: "#1D140E",
    key: { color: "#FFC88A", intensity: 5.2, pos: [5, 4.5, 3], size: [5, 4] },
    fill: { color: "#7AA4D8", intensity: 1.6, pos: [-5, 3, -1], size: [6, 4] },
    rim: { color: "#FFD9A0", intensity: 3.6, pos: [-1, 3.5, -5], size: [7, 2.5] },
    floor: { color: "#281C14", intensity: 0.45 }
  }),
  dark_gallery: Object.freeze({
    id: "dark_gallery",
    aliasOf: "dark_luxury",
    bg: "#090B10",
    key: { color: "#F4F6FF", intensity: 4.2, pos: [2, 6, 2], size: [3, 3] },
    fill: { color: "#4D5D7A", intensity: 0.8, pos: [-4, 2, 3], size: [4, 3] },
    rim: { color: "#9CC2FF", intensity: 2.8, pos: [0, 3, -5], size: [5, 1.5] },
    floor: { color: "#0B0D14", intensity: 0.2 }
  }),
  overcast_sky: Object.freeze({
    id: "overcast_sky",
    aliasOf: "clean_cyclorama",
    bg: "#262C36",
    key: { color: "#EEF3FA", intensity: 3.2, pos: [0, 6, 1], size: [9, 9] },
    fill: { color: "#C9D6E6", intensity: 2.2, pos: [-5, 2, 0], size: [7, 5] },
    rim: { color: "#DCE6F2", intensity: 2.0, pos: [5, 2, -2], size: [7, 5] },
    floor: { color: "#2E333B", intensity: 0.6 }
  }),
  neon_cyber: Object.freeze({
    id: "neon_cyber",
    aliasOf: "dark_luxury",
    bg: "#0B0718",
    key: { color: "#22E8FF", intensity: 4.8, pos: [5, 3, 2], size: [4, 5] },
    fill: { color: "#FF2E93", intensity: 4.0, pos: [-5, 2.5, 1], size: [4, 5] },
    rim: { color: "#9E6BFF", intensity: 3.5, pos: [0, 5, -4], size: [6, 2] },
    floor: { color: "#140D24", intensity: 0.35 }
  })
});

const V12_REQUIRED_IBL_PRESETS = Object.freeze([
  "clean_cyclorama",
  "warm_atelier",
  "dark_luxury",
  "botanical_conservatory",
  "golden_outdoor"
]);

const V12_TRANSMISSION_PROFILES = Object.freeze({
  OFF: Object.freeze({ id: "OFF", enabled: false, resolutionScale: 0, maxObjects: 0, samples: 0, refractionQuality: "NONE" }),
  LOW: Object.freeze({ id: "LOW", enabled: true, resolutionScale: 0.25, maxObjects: 2, samples: 1, refractionQuality: "APPROXIMATE" }),
  BALANCED: Object.freeze({ id: "BALANCED", enabled: true, resolutionScale: 0.5, maxObjects: 4, samples: 2, refractionQuality: "SHARED_BUFFER" }),
  HIGH: Object.freeze({ id: "HIGH", enabled: true, resolutionScale: 0.75, maxObjects: 8, samples: 4, refractionQuality: "SHARED_BUFFER_HQ" })
});

function v12AssertFinite(val, name) {
  const n = Number(val);
  if (!Number.isFinite(n)) {
    v12Throw("E_V12_INVALID_PARAM", "Parameter '" + name + "' must be a finite number (got " + String(val) + ").");
  }
  return n;
}

function v12OptFinite(val, fallback, name) {
  if (val === undefined || val === null) return fallback;
  return v12AssertFinite(val, name);
}

// ---------------------------------------------------------------------------
// 2. BOUNDED PMREM CACHE & PROCEDURAL STUDIO SOFTBOX IBL (sc.ibl.*)
// ---------------------------------------------------------------------------
function createV12PmremCache(maxEntries) {
  const cap = Math.max(2, Math.min(12, Number(maxEntries) || 6));
  const map = new Map();
  let hits = 0;
  let misses = 0;
  let evictions = 0;

  function makeKey(contextGen, preset, resolution, rotationY) {
    const rotQ = Math.round((Number(rotationY) || 0) * 1000) / 1000;
    return String(contextGen | 0) + "|" + preset + "|" + (resolution | 0) + "|" + rotQ;
  }

  function get(key) {
    if (!map.has(key)) return null;
    const entry = map.get(key);
    // Refresh LRU order
    map.delete(key);
    map.set(key, entry);
    hits++;
    return entry;
  }

  function put(key, entry) {
    misses++;
    if (map.has(key)) {
      map.delete(key);
    } else if (map.size >= cap) {
      const oldestKey = map.keys().next().value;
      const oldest = map.get(oldestKey);
      map.delete(oldestKey);
      evictions++;
      if (oldest && oldest.renderTarget && typeof oldest.renderTarget.dispose === "function") {
        try { oldest.renderTarget.dispose(); } catch (_) {}
      }
    }
    map.set(key, entry);
    return entry;
  }

  function disposeEntry(key) {
    const entry = map.get(key);
    if (!entry) return false;
    map.delete(key);
    if (entry.renderTarget && typeof entry.renderTarget.dispose === "function") {
      try { entry.renderTarget.dispose(); } catch (_) {}
    }
    return true;
  }

  function disposeAll() {
    let count = 0;
    map.forEach((entry) => {
      if (entry && entry.renderTarget && typeof entry.renderTarget.dispose === "function") {
        try { entry.renderTarget.dispose(); count++; } catch (_) {}
      }
    });
    map.clear();
    return count;
  }

  function getStats() {
    return Object.freeze({
      size: map.size,
      capacity: cap,
      hits,
      misses,
      evictions
    });
  }

  return Object.freeze({
    makeKey,
    get,
    put,
    disposeEntry,
    disposeAll,
    getStats
  });
}

function resolveIblResolutionForTier(requestedRes, qualityTier) {
  const req = v12OptFinite(requestedRes, 256, "resolution");
  const maxByTier = qualityTier === "MOBILE_LOW"
    ? 128
    : qualityTier === "MOBILE_BALANCED"
      ? 256
      : 512;
  const clamped = Math.min(maxByTier, Math.max(64, req));
  // Snap to power-of-two (64, 128, 256, 512)
  if (clamped <= 64) return 64;
  if (clamped <= 128) return 128;
  if (clamped <= 256) return 256;
  return 512;
}

function createV12ProceduralIbl(renderer, presetName, tracker, opts) {
  const o = opts && typeof opts === "object" ? opts : {};
  const presetKey = V12_IBL_PRESETS[presetName] ? presetName : "clean_cyclorama";
  const cfg = V12_IBL_PRESETS[presetKey];
  const qualityTier = o.qualityTier || "MOBILE_BALANCED";
  const resolution = resolveIblResolutionForTier(o.resolution, qualityTier);
  const rotationY = v12OptFinite(o.rotationY, 0, "rotationY");
  const environmentIntensity = clampNum(v12OptFinite(o.environmentIntensity, 1.0, "environmentIntensity"), 0.0, 4.0);
  const backgroundIntensity = clampNum(v12OptFinite(o.backgroundIntensity, 0.35, "backgroundIntensity"), 0.0, 4.0);
  const contextGen = Number(o.contextGeneration || 0) | 0;
  const pmremCache = o.pmremCache || null;

  if (typeof THREE === "undefined" || !renderer) {
    return {
      ok: false,
      preset: presetKey,
      environment: null,
      texture: null,
      renderTarget: null,
      background: null,
      dispose() {},
      metadata: {
        resolution,
        source: "PROCEDURAL_LOCAL",
        cacheHit: false,
        fallbackReason: "THREE_OR_RENDERER_UNAVAILABLE"
      }
    };
  }

  const cacheKey = pmremCache ? pmremCache.makeKey(contextGen, presetKey, resolution, rotationY) : null;
  if (pmremCache && cacheKey) {
    const cached = pmremCache.get(cacheKey);
    if (cached && cached.renderTarget && cached.texture) {
      if (o.scene) {
        o.scene.environment = cached.texture;
        if ("environmentIntensity" in o.scene) o.scene.environmentIntensity = environmentIntensity;
        if (o.applyBackground) {
          o.scene.background = cached.texture;
          if ("backgroundIntensity" in o.scene) o.scene.backgroundIntensity = backgroundIntensity;
        }
      }
      return {
        ok: true,
        preset: presetKey,
        environment: cached.texture,
        texture: cached.texture,
        renderTarget: cached.renderTarget,
        background: o.applyBackground ? cached.texture : null,
        dispose() {
          if (pmremCache && cacheKey) pmremCache.disposeEntry(cacheKey);
        },
        metadata: {
          resolution,
          source: "PROCEDURAL_LOCAL",
          cacheHit: true,
          environmentIntensity,
          backgroundIntensity,
          rotationY,
          fallbackReason: null
        }
      };
    }
  }

  let pmrem = null;
  let envScene = null;
  try {
    if (typeof THREE.PMREMGenerator !== "function") {
      return {
        ok: false,
        preset: presetKey,
        environment: null,
        texture: null,
        renderTarget: null,
        background: null,
        dispose() {},
        metadata: {
          resolution,
          source: "PROCEDURAL_LOCAL",
          cacheHit: false,
          fallbackReason: "PMREM_GENERATOR_UNAVAILABLE"
        }
      };
    }

    pmrem = new THREE.PMREMGenerator(renderer);
    if (typeof pmrem.compileEquirectangularShader === "function") {
      pmrem.compileEquirectangularShader();
    }

    envScene = new THREE.Scene();
    envScene.background = new THREE.Color(cfg.bg);
    const rigRoot = new THREE.Group();
    rigRoot.rotation.y = rotationY;
    envScene.add(rigRoot);

    const addEmitterPanel = (spec) => {
      if (!spec) return;
      const geo = new THREE.PlaneGeometry(spec.size[0], spec.size[1]);
      const col = new THREE.Color(spec.color);
      col.multiplyScalar(spec.intensity);
      const mat = new THREE.MeshBasicMaterial({ color: col, side: THREE.DoubleSide, toneMapped: false });
      const mesh = new THREE.Mesh(geo, mat);
      mesh.position.set(spec.pos[0], spec.pos[1], spec.pos[2]);
      mesh.lookAt(0, 0, 0);
      rigRoot.add(mesh);
    };

    addEmitterPanel(cfg.key);
    addEmitterPanel(cfg.fill);
    addEmitterPanel(cfg.rim);
    if (cfg.accent) addEmitterPanel(cfg.accent);

    const floorGeo = new THREE.PlaneGeometry(14, 14);
    const floorCol = new THREE.Color(cfg.floor.color).multiplyScalar(cfg.floor.intensity);
    const floorMat = new THREE.MeshBasicMaterial({ color: floorCol, side: THREE.DoubleSide, toneMapped: false });
    const floorMesh = new THREE.Mesh(floorGeo, floorMat);
    floorMesh.position.set(0, -3.5, 0);
    floorMesh.rotation.x = -Math.PI * 0.5;
    rigRoot.add(floorMesh);

    const envRT = pmrem.fromScene(envScene, 0.04, 0.1, 100);

    // Dispose temporary emitter scene and PMREMGenerator only AFTER PMREM generation succeeds
    envScene.traverse((obj) => {
      if (obj.geometry && typeof obj.geometry.dispose === "function") obj.geometry.dispose();
      if (obj.material && typeof obj.material.dispose === "function") obj.material.dispose();
    });
    if (typeof pmrem.dispose === "function") pmrem.dispose();

    const envTex = envRT ? envRT.texture : null;
    if (tracker && envRT) {
      tracker.track(envRT, "pmrem");
    }
    if (pmremCache && cacheKey && envRT) {
      pmremCache.put(cacheKey, { renderTarget: envRT, texture: envTex, preset: presetKey, resolution });
    }
    if (o.scene && envTex) {
      o.scene.environment = envTex;
      if ("environmentIntensity" in o.scene) o.scene.environmentIntensity = environmentIntensity;
      if (o.applyBackground) {
        o.scene.background = envTex;
        if ("backgroundIntensity" in o.scene) o.scene.backgroundIntensity = backgroundIntensity;
      }
    }

    let disposed = false;
    const dispose = () => {
      if (disposed) return;
      disposed = true;
      if (pmremCache && cacheKey) {
        pmremCache.disposeEntry(cacheKey);
      } else if (envRT && typeof envRT.dispose === "function") {
        try { envRT.dispose(); } catch (_) {}
      }
    };

    return {
      ok: !!envTex,
      preset: presetKey,
      environment: envTex,
      texture: envTex,
      renderTarget: envRT,
      background: o.applyBackground ? envTex : null,
      dispose,
      metadata: {
        resolution,
        source: "PROCEDURAL_LOCAL",
        cacheHit: false,
        environmentIntensity,
        backgroundIntensity,
        rotationY,
        fallbackReason: null
      }
    };
  } catch (err) {
    if (envScene) {
      try {
        envScene.traverse((obj) => {
          if (obj.geometry && typeof obj.geometry.dispose === "function") obj.geometry.dispose();
          if (obj.material && typeof obj.material.dispose === "function") obj.material.dispose();
        });
      } catch (_) {}
    }
    if (pmrem && typeof pmrem.dispose === "function") {
      try { pmrem.dispose(); } catch (_) {}
    }
    return {
      ok: false,
      preset: presetKey,
      environment: null,
      texture: null,
      renderTarget: null,
      background: null,
      dispose() {},
      metadata: {
        resolution,
        source: "PROCEDURAL_LOCAL",
        cacheHit: false,
        fallbackReason: "PMREM_GENERATION_FAILED:" + String(err && err.message || err)
      }
    };
  }
}

function createV12IblNamespace(getContextFn) {
  return Object.freeze({
    presets: V12_REQUIRED_IBL_PRESETS,
    createStudioSoftbox(preset, options) {
      const ctx = typeof getContextFn === "function" ? getContextFn() : {};
      const merged = Object.assign({}, options || {}, {
        qualityTier: ctx.qualityTier || "MOBILE_BALANCED",
        contextGeneration: ctx.contextGeneration || 0,
        pmremCache: ctx.pmremCache || null,
        scene: (options && options.applyToScene === false) ? null : ctx.scene
      });
      return createV12ProceduralIbl(ctx.renderer, preset, ctx.tracker, merged);
    },
    getCacheStats() {
      const ctx = typeof getContextFn === "function" ? getContextFn() : {};
      return ctx.pmremCache ? ctx.pmremCache.getStats() : { size: 0, capacity: 0, hits: 0, misses: 0, evictions: 0 };
    }
  });
}

// ---------------------------------------------------------------------------
// 3. SHARED MOBILE LOOKDEV CORE (SINGLE AUTHORITATIVE COLOR & LIGHTING CONFIG)
// ---------------------------------------------------------------------------
function createV12LookDevController(sessionRef) {
  const tier = (sessionRef && sessionRef.capabilities && sessionRef.capabilities.qualityTier) || "MOBILE_BALANCED";
  const config = {
    schemaVersion: 120,
    toneMapping: "AGX",
    exposure: 1.0,
    colorManagement: {
      linearWorkflow: true,
      outputColorSpace: "srgb",
      doubleToneMappingGuard: true,
      doubleGammaGuard: true
    },
    environment: {
      preset: "clean_cyclorama",
      resolution: resolveIblResolutionForTier(256, tier),
      intensity: 1.0,
      backgroundIntensity: 0.35,
      rotationY: 0
    },
    materialQuality: tier === "MOBILE_LOW" ? "LOW" : (tier === "CINEMA_ULTRA" ? "HIGH" : "BALANCED"),
    transmissionProfile: tier === "MOBILE_LOW" ? "OFF" : (tier === "MOBILE_BALANCED" ? "LOW" : "BALANCED"),
    fog: {
      enabled: false,
      color: "#161C26",
      density: 0.035,
      heightFalloff: 0.35,
      baseHeight: 0.0,
      maxOpacity: 0.85,
      mode: "LAYERED_HEIGHT"
    },
    postProcessing: {
      gtao: tier !== "MOBILE_LOW",
      dof: tier !== "MOBILE_LOW",
      godRays: false,
      sceneRefraction: tier !== "MOBILE_LOW",
      halation: true,
      grain: true
    },
    qualityTier: tier
  };

  function applyColorPipeline() {
    if (!sessionRef || !sessionRef.renderer || typeof THREE === "undefined") return { ok: false, agxActive: false };
    const renderer = sessionRef.renderer;
    const tmKey = String(config.toneMapping || "AGX").toUpperCase();
    let mode = "cinema";
    let tmName = "agx";
    if (tmKey === "NONE") { mode = "toon"; tmName = "none"; }
    else if (tmKey === "ACES" || tmKey === "ACES_FILMIC") { mode = "pbr"; tmName = "aces"; }
    else if (tmKey === "NEUTRAL") { mode = "pbr"; tmName = "neutral"; }
    configureRendererColorPipeline(renderer, {
      mode,
      toneMapping: tmName,
      exposure: config.exposure
    });
    // Ensure Three.js ColorManagement is enabled once and never double-converted
    if (THREE.ColorManagement && typeof THREE.ColorManagement.enabled === "boolean") {
      THREE.ColorManagement.enabled = true;
    }
    const agxActive = tmKey === "AGX" &&
      typeof THREE.AgXToneMapping !== "undefined" &&
      renderer.toneMapping === THREE.AgXToneMapping &&
      renderer.outputColorSpace === THREE.SRGBColorSpace;
    return {
      ok: true,
      agxActive,
      toneMapping: tmKey,
      exposure: renderer.toneMappingExposure,
      outputColorSpace: renderer.outputColorSpace
    };
  }

  function applyHeightFogToScene() {
    if (!sessionRef || !sessionRef.scene || typeof THREE === "undefined") return null;
    if (!config.fog.enabled) {
      sessionRef.scene.fog = null;
      return { enabled: false, mode: "NONE" };
    }
    const fogColor = new THREE.Color(config.fog.color);
    const density = clampNum(v12OptFinite(config.fog.density, 0.035, "fog.density"), 0.0, 2.0);
    const heightFalloff = clampNum(v12OptFinite(config.fog.heightFalloff, 0.35, "fog.heightFalloff"), 0.01, 10.0);
    const baseHeight = v12OptFinite(config.fog.baseHeight, 0.0, "fog.baseHeight");
    const maxOpacity = clampNum(v12OptFinite(config.fog.maxOpacity, 0.85, "fog.maxOpacity"), 0.0, 1.0);

    // Three.js FogExp2 provides exact color-space-managed base exponential fog + height metadata
    // consumed by both standard PBR shaders and the v12 compositor height-fog resolve.
    const fog = new THREE.FogExp2(fogColor, density);
    const isLowTier = config.qualityTier === "MOBILE_LOW";
    const activeMode = isLowTier ? "EXPONENTIAL_HEIGHT_FALLBACK" : "LAYERED_HEIGHT";
    fog.userData = {
      isV12HeightFog: true,
      mode: activeMode,
      density,
      heightFalloff,
      baseHeight,
      maxOpacity,
      linearColor: [fogColor.r, fogColor.g, fogColor.b],
      deterministic: true
    };
    sessionRef.scene.fog = fog;
    config.fog.mode = activeMode;
    return {
      enabled: true,
      mode: activeMode,
      density,
      heightFalloff,
      baseHeight,
      maxOpacity,
      colorHex: "#" + fogColor.getHexString()
    };
  }

  function configure(partial) {
    if (!partial || typeof partial !== "object") return getConfig();
    if (partial.toneMapping !== undefined) {
      const tm = String(partial.toneMapping).toUpperCase();
      if (["AGX", "ACES", "ACES_FILMIC", "NEUTRAL", "NONE"].indexOf(tm) === -1) {
        v12Throw("E_V12_INVALID_LOOKDEV", "Unsupported toneMapping: " + partial.toneMapping);
      }
      config.toneMapping = tm;
    }
    if (partial.exposure !== undefined) {
      config.exposure = clampNum(v12AssertFinite(partial.exposure, "exposure"), 0.25, 3.0);
    }
    if (partial.materialQuality !== undefined) {
      const mq = String(partial.materialQuality).toUpperCase();
      if (["LOW", "BALANCED", "HIGH"].indexOf(mq) >= 0) config.materialQuality = mq;
    }
    if (partial.transmissionProfile !== undefined) {
      const tp = String(partial.transmissionProfile).toUpperCase();
      if (V12_TRANSMISSION_PROFILES[tp]) config.transmissionProfile = tp;
    }
    if (partial.qualityTier !== undefined && V12_QUALITY_TIERS[partial.qualityTier]) {
      config.qualityTier = partial.qualityTier;
    }
    if (partial.environment && typeof partial.environment === "object") {
      if (partial.environment.preset) config.environment.preset = String(partial.environment.preset);
      if (partial.environment.resolution !== undefined) {
        config.environment.resolution = resolveIblResolutionForTier(partial.environment.resolution, config.qualityTier);
      }
      if (partial.environment.intensity !== undefined) {
        config.environment.intensity = clampNum(v12AssertFinite(partial.environment.intensity, "environment.intensity"), 0, 4);
      }
      if (partial.environment.backgroundIntensity !== undefined) {
        config.environment.backgroundIntensity = clampNum(v12AssertFinite(partial.environment.backgroundIntensity, "environment.backgroundIntensity"), 0, 4);
      }
      if (partial.environment.rotationY !== undefined) {
        config.environment.rotationY = v12AssertFinite(partial.environment.rotationY, "environment.rotationY");
      }
    }
    if (partial.fog && typeof partial.fog === "object") {
      Object.assign(config.fog, partial.fog);
      applyHeightFogToScene();
    }
    if (partial.postProcessing && typeof partial.postProcessing === "object") {
      Object.assign(config.postProcessing, partial.postProcessing);
      if (sessionRef && sessionRef.compositor && typeof sessionRef.compositor.configure === "function") {
        sessionRef.compositor.configure(partial.postProcessing);
      }
    }
    applyColorPipeline();
    return getConfig();
  }

  function setHeightFog(fogOpts) {
    const o = fogOpts && typeof fogOpts === "object" ? fogOpts : {};
    config.fog.enabled = o.enabled !== false;
    if (o.color !== undefined) config.fog.color = String(o.color);
    if (o.density !== undefined) config.fog.density = clampNum(v12AssertFinite(o.density, "density"), 0, 2);
    if (o.heightFalloff !== undefined) config.fog.heightFalloff = clampNum(v12AssertFinite(o.heightFalloff, "heightFalloff"), 0.01, 10);
    if (o.baseHeight !== undefined) config.fog.baseHeight = v12AssertFinite(o.baseHeight, "baseHeight");
    if (o.maxOpacity !== undefined) config.fog.maxOpacity = clampNum(v12AssertFinite(o.maxOpacity, "maxOpacity"), 0, 1);
    return applyHeightFogToScene();
  }

  function createKeyFillRimRig(opts) {
    if (!sessionRef || !sessionRef.scene || typeof THREE === "undefined") return null;
    const o = opts && typeof opts === "object" ? opts : {};
    const group = new THREE.Group();
    group.name = "v12_lookdev_light_rig";
    const shadowSize = (V12_QUALITY_TIERS[config.qualityTier] || V12_QUALITY_TIERS.MOBILE_BALANCED).shadowMapSize;

    const key = new THREE.DirectionalLight(o.keyColor || "#FFF7EC", clampNum(v12OptFinite(o.keyIntensity, 2.8, "keyIntensity"), 0, 12));
    key.position.set(4, 6, 4);
    key.castShadow = shadowSize >= 512 && o.castShadow !== false;
    if (key.shadow && key.shadow.mapSize) {
      key.shadow.mapSize.set(shadowSize, shadowSize);
      key.shadow.bias = -0.0005;
    }

    const fill = new THREE.DirectionalLight(o.fillColor || "#C4D9FF", clampNum(v12OptFinite(o.fillIntensity, 1.1, "fillIntensity"), 0, 8));
    fill.position.set(-5, 3, 2);

    const rim = new THREE.DirectionalLight(o.rimColor || "#FFE0B2", clampNum(v12OptFinite(o.rimIntensity, 1.8, "rimIntensity"), 0, 10));
    rim.position.set(0, 4, -5);

    group.add(key, fill, rim);
    if (o.attach !== false) sessionRef.scene.add(group);
    return { group, key, fill, rim, shadowMapSize: shadowSize };
  }

  function getConfig() {
    return JSON.parse(JSON.stringify(config));
  }

  // Apply authoritative AgX color pipeline immediately on construction
  applyColorPipeline();

  return Object.freeze({
    configure,
    applyColorPipeline,
    setHeightFog,
    createKeyFillRimRig,
    getConfig,
    getTransmissionProfile() {
      return V12_TRANSMISSION_PROFILES[config.transmissionProfile] || V12_TRANSMISSION_PROFILES.LOW;
    }
  });
}

// ---------------------------------------------------------------------------
// 4. PHYSICAL MATERIAL SYSTEM (sc.mat.*) — PBR, GLASS, CERAMIC, FOLIAGE,
//    VELVET, MOBILE SSS, DETERMINISTIC WATER CAUSTICS, HEIGHT FOG
// ---------------------------------------------------------------------------
function resolveTransmissionQuality(requestedProfile, capabilities, qualityTier) {
  const tierId = qualityTier || (capabilities && capabilities.qualityTier) || "MOBILE_BALANCED";
  const reqKey = String(requestedProfile || (tierId === "MOBILE_LOW" ? "OFF" : "BALANCED")).toUpperCase();
  const order = ["OFF", "LOW", "BALANCED", "HIGH"];
  const capMaxKey = (!capabilities || capabilities.webglVersion < 2)
    ? "OFF"
    : tierId === "MOBILE_LOW"
      ? "OFF"
      : tierId === "MOBILE_BALANCED"
        ? "LOW"
        : tierId === "MOBILE_HIGH"
          ? "BALANCED"
          : "HIGH";
  const reqIdx = Math.max(0, order.indexOf(reqKey));
  const capIdx = Math.max(0, order.indexOf(capMaxKey));
  const effectiveKey = order[Math.min(reqIdx, capIdx)];
  const profile = V12_TRANSMISSION_PROFILES[effectiveKey];
  const fallbackReason = reqIdx > capIdx
    ? ("TRANSMISSION_SCALED_FROM_" + reqKey + "_TO_" + effectiveKey)
    : null;
  return Object.freeze({
    requestedProfile: reqKey,
    activeProfile: effectiveKey,
    enabled: profile.enabled,
    resolutionScale: profile.resolutionScale,
    maxObjects: profile.maxObjects,
    refractionQuality: profile.refractionQuality,
    fallbackReason
  });
}

function createV12PhysicalMaterial(opts, tracker, runtimeCtx) {
  if (typeof THREE === "undefined") return null;
  const o = opts && typeof opts === "object" ? opts : {};
  const ctx = runtimeCtx || {};

  // Strictly validate numeric parameters (reject NaN and Infinity)
  const roughness = clampNum(v12OptFinite(o.roughness, 0.35, "roughness"), 0, 1);
  const metalness = clampNum(v12OptFinite(o.metalness, 0.0, "metalness"), 0, 1);
  const clearcoat = clampNum(v12OptFinite(o.clearcoat, 0.0, "clearcoat"), 0, 1);
  const clearcoatRoughness = clampNum(v12OptFinite(o.clearcoatRoughness, 0.1, "clearcoatRoughness"), 0, 1);
  const sheen = clampNum(v12OptFinite(o.sheen, 0.0, "sheen"), 0, 1);
  const sheenRoughness = clampNum(v12OptFinite(o.sheenRoughness, 0.5, "sheenRoughness"), 0, 1);
  const iridescence = clampNum(v12OptFinite(o.iridescence, 0.0, "iridescence"), 0, 1);
  const iridescenceIOR = clampNum(v12OptFinite(o.iridescenceIOR, 1.3, "iridescenceIOR"), 1.0, 2.333);
  const requestedTransmission = clampNum(v12OptFinite(o.transmission, 0.0, "transmission"), 0, 1);
  const ior = clampNum(v12OptFinite(o.ior, 1.5, "ior"), 1.0, 2.333);
  const thickness = clampNum(v12OptFinite(o.thickness, 0.0, "thickness"), 0, 20);
  const attenuationDistance = clampNum(v12OptFinite(o.attenuationDistance, 1000, "attenuationDistance"), 0.001, 10000);
  const reflectivity = clampNum(v12OptFinite(o.reflectivity, 0.5, "reflectivity"), 0, 1);
  const envMapIntensity = clampNum(v12OptFinite(o.envMapIntensity, 1.0, "envMapIntensity"), 0, 4);
  const opacity = clampNum(v12OptFinite(o.opacity, 1.0, "opacity"), 0, 1);

  const effectiveTier = ctx.qualityTier || (ctx.capabilities && ctx.capabilities.qualityTier) || "MOBILE_BALANCED";
  const transPlan = resolveTransmissionQuality(
    o.transmissionQuality || (ctx.lookdev && ctx.lookdev.getConfig().transmissionProfile) || "BALANCED",
    ctx.capabilities,
    effectiveTier
  );

  // Quality-scale transmission cleanly; fall back to translucent glass if transmission is OFF
  let effectiveTransmission = requestedTransmission;
  let effectiveTransparent = !!o.transparent || opacity < 1.0;
  let effectiveOpacity = opacity;
  let transmissionFallbackReason = transPlan.fallbackReason;

  if (requestedTransmission > 0.01 && !transPlan.enabled) {
    effectiveTransmission = 0;
    effectiveTransparent = true;
    effectiveOpacity = clampNum(1.0 - requestedTransmission * 0.65, 0.2, 0.92);
    transmissionFallbackReason = transmissionFallbackReason || "TRANSMISSION_OFF_TRANSLUCENT_FALLBACK";
  }

  const baseColorInput = o.baseColor !== undefined ? o.baseColor : (o.color !== undefined ? o.color : "#D8D4CC");
  const params = {
    color: new THREE.Color(baseColorInput),
    roughness,
    metalness,
    clearcoat,
    clearcoatRoughness,
    sheen,
    sheenRoughness,
    iridescence,
    iridescenceIOR,
    transmission: effectiveTransmission,
    thickness,
    attenuationDistance,
    envMapIntensity,
    transparent: effectiveTransparent,
    opacity: effectiveOpacity,
    side: o.side !== undefined ? o.side : THREE.FrontSide
  };
  if (o.reflectivity !== undefined && o.ior === undefined) {
    params.reflectivity = reflectivity;
  } else {
    params.ior = ior;
  }
  if (o.sheenColor !== undefined) params.sheenColor = new THREE.Color(o.sheenColor);
  if (o.attenuationColor !== undefined) params.attenuationColor = new THREE.Color(o.attenuationColor);
  if (o.emissive !== undefined) {
    params.emissive = new THREE.Color(o.emissive);
    params.emissiveIntensity = clampNum(v12OptFinite(o.emissiveIntensity, 1.0, "emissiveIntensity"), 0, 20);
  }
  if (o.map) { applyColorTexEncoding(o.map); params.map = o.map; }
  if (o.normalMap) { applyLinearTexEncoding(o.normalMap); params.normalMap = o.normalMap; }
  if (o.roughnessMap) { applyLinearTexEncoding(o.roughnessMap); params.roughnessMap = o.roughnessMap; }
  if (o.metalnessMap) { applyLinearTexEncoding(o.metalnessMap); params.metalnessMap = o.metalnessMap; }
  if (o.aoMap) { applyLinearTexEncoding(o.aoMap); params.aoMap = o.aoMap; }

  const mat = new THREE.MeshPhysicalMaterial(params);
  mat.userData = Object.assign({}, mat.userData || {}, {
    v12MaterialType: o.__v12MaterialType || "physical",
    transmission: {
      requested: requestedTransmission,
      active: effectiveTransmission,
      profile: transPlan.activeProfile,
      resolutionScale: transPlan.resolutionScale,
      fallbackReason: transmissionFallbackReason
    }
  });
  if (tracker) tracker.track(mat, "material");
  return mat;
}

// Mobile-safe deterministic Subsurface Scattering approximation (Section 3.3)
function createV12SssMaterial(opts, tracker, runtimeCtx) {
  const o = opts && typeof opts === "object" ? opts : {};
  const ctx = runtimeCtx || {};
  const tierId = ctx.qualityTier || (ctx.capabilities && ctx.capabilities.qualityTier) || "MOBILE_BALANCED";
  const sssStrength = clampNum(v12OptFinite(o.sssStrength, 0.55, "sssStrength"), 0, 2.0);
  const thickness = clampNum(v12OptFinite(o.thickness, 0.65, "thickness"), 0.05, 5.0);
  const sssColor = new THREE.Color(o.sssColor || o.subsurfaceColor || "#FF6B4A");
  const isLowTier = tierId === "MOBILE_LOW";

  const mat = createV12PhysicalMaterial(Object.assign({}, o, {
    __v12MaterialType: "sss_approx",
    roughness: o.roughness !== undefined ? o.roughness : 0.45,
    metalness: 0.0,
    sheen: o.sheen !== undefined ? o.sheen : 0.25,
    sheenColor: o.sheenColor || ("#" + sssColor.getHexString()),
    emissive: isLowTier ? ("#" + sssColor.getHexString()) : (o.emissive || "#000000"),
    emissiveIntensity: isLowTier ? (sssStrength * 0.14) : (o.emissiveIntensity || 0.0)
  }), tracker, ctx);

  if (!isLowTier && mat && typeof mat.onBeforeCompile === "function") {
    const sssUniforms = {
      uSssColor: { value: sssColor },
      uSssStrength: { value: sssStrength },
      uSssThickness: { value: thickness },
      uSssLightDir: { value: new THREE.Vector3(0.45, 0.75, -0.48).normalize() }
    };
    mat.onBeforeCompile = (shader) => {
      Object.assign(shader.uniforms, sssUniforms);
      shader.fragmentShader =
        "uniform vec3 uSssColor;\nuniform float uSssStrength;\nuniform float uSssThickness;\nuniform vec3 uSssLightDir;\n" +
        shader.fragmentShader.replace(
          "#include <dithering_fragment>",
          "vec3 vDirSss = normalize(vViewPosition);\n" +
          "vec3 nDirSss = normalize(normal);\n" +
          "float backScatter = pow(clamp(dot(vDirSss, -normalize(uSssLightDir + nDirSss * 0.45)), 0.0, 1.0), 3.0);\n" +
          "float wrapDiff = clamp((dot(nDirSss, uSssLightDir) + 0.5) / 1.5, 0.0, 1.0);\n" +
          "float atten = exp(-uSssThickness * 0.65);\n" +
          "gl_FragColor.rgb += uSssColor * (backScatter * 0.75 + wrapDiff * 0.25) * uSssStrength * atten;\n" +
          "#include <dithering_fragment>"
        );
    };
    mat.userData.sssUniforms = sssUniforms;
  }

  mat.userData.sss = {
    mode: isLowTier ? "SIMPLE_BACKLIGHT_FALLBACK" : "BACKLIGHT_THICKNESS_APPROX",
    active: true,
    isPhysicallyExactMultiScatter: false,
    strength: sssStrength,
    thickness,
    fallbackReason: isLowTier ? "MOBILE_LOW_TIER_SIMPLIFIED_SSS" : null
  };
  return mat;
}

// Deterministic restrained procedural water & caustics approximation (Section 3.4)
const V12_WATER_CAUSTICS_VERT = [
  "precision highp float;",
  "varying vec2 vUv;",
  "varying vec3 vWorldPos;",
  "varying vec3 vNormalDir;",
  "uniform float uTimeSec;",
  "uniform float uWaveAmp;",
  "uniform float uWaveFreq;",
  "void main() {",
  "  vUv = uv;",
  "  vec3 pos = position;",
  "  float w = sin(pos.x * uWaveFreq + uTimeSec * 1.6) * cos(pos.z * uWaveFreq * 0.85 - uTimeSec * 1.25);",
  "  pos.y += w * uWaveAmp;",
  "  vec4 wp = modelMatrix * vec4(pos, 1.0);",
  "  vWorldPos = wp.xyz;",
  "  vNormalDir = normalize(mat3(modelMatrix) * normal);",
  "  gl_Position = projectionMatrix * viewMatrix * wp;",
  "}"
].join("\n");

const V12_WATER_CAUSTICS_FRAG = [
  "precision highp float;",
  "varying vec2 vUv;",
  "varying vec3 vWorldPos;",
  "varying vec3 vNormalDir;",
  "uniform float uTimeSec;",
  "uniform vec3 uDeepColor;",
  "uniform vec3 uShallowColor;",
  "uniform vec3 uCausticColor;",
  "uniform float uCausticIntensity;",
  "uniform float uScale;",
  "uniform float uOpacity;",
  "float causticPattern(vec2 p, float t) {",
  "  vec2 a = p * 3.2 + vec2(t * 0.42, -t * 0.31);",
  "  vec2 b = p * 4.7 + vec2(-t * 0.36, t * 0.48);",
  "  float c1 = abs(sin(a.x + sin(a.y * 1.3 + t * 0.5)));",
  "  float c2 = abs(cos(b.y + cos(b.x * 1.4 - t * 0.45)));",
  "  float ridge = 1.0 - min(c1, c2);",
  "  return pow(clamp(ridge, 0.0, 1.0), 4.0);",
  "}",
  "void main() {",
  "  vec2 p = vUv * uScale;",
  "  float caustics = causticPattern(p, uTimeSec) * 0.65 + causticPattern(p * 1.45 + 1.7, uTimeSec * 0.85) * 0.35;",
  "  vec3 baseCol = mix(uDeepColor, uShallowColor, clamp(vUv.y, 0.0, 1.0));",
  "  vec3 finalCol = baseCol + uCausticColor * (caustics * uCausticIntensity);",
  "  gl_FragColor = vec4(finalCol, uOpacity);",
  "}"
].join("\n");

function createV12WaterCausticsMaterial(opts, tracker, runtimeCtx) {
  if (typeof THREE === "undefined") return null;
  const o = opts && typeof opts === "object" ? opts : {};
  const ctx = runtimeCtx || {};
  const tierId = ctx.qualityTier || (ctx.capabilities && ctx.capabilities.qualityTier) || "MOBILE_BALANCED";
  const intensity = clampNum(v12OptFinite(o.intensity, 0.45, "intensity"), 0, 2.5);
  const scale = clampNum(v12OptFinite(o.scale, 3.0, "scale"), 0.25, 24.0);
  const waveAmp = clampNum(v12OptFinite(o.waveAmplitude, 0.025, "waveAmplitude"), 0, 0.5);
  const waveFreq = clampNum(v12OptFinite(o.waveFrequency, 3.2, "waveFrequency"), 0.1, 20.0);
  const opacity = clampNum(v12OptFinite(o.opacity, 0.88, "opacity"), 0.05, 1.0);
  const useSimpleFallback = tierId === "MOBILE_LOW" && o.forceShader !== true;

  if (useSimpleFallback) {
    const fallbackMat = createV12PhysicalMaterial({
      __v12MaterialType: "water_caustics_fallback",
      baseColor: o.shallowColor || "#2A7A8C",
      roughness: 0.12,
      metalness: 0.05,
      clearcoat: 0.8,
      clearcoatRoughness: 0.08,
      opacity,
      transparent: opacity < 1.0
    }, tracker, ctx);
    fallbackMat.userData.waterCaustics = {
      mode: "ANIMATED_PHYSICAL_FALLBACK",
      deterministic: true,
      intensity,
      sampleTimeSec: 0,
      fallbackReason: "MOBILE_LOW_TIER_WATER_FALLBACK"
    };
    fallbackMat.updateAt = function (sampleTimeSec) {
      const t = v12AssertFinite(sampleTimeSec, "sampleTimeSec");
      fallbackMat.userData.waterCaustics.sampleTimeSec = t;
      fallbackMat.clearcoatRoughness = clampNum(0.08 + 0.03 * Math.sin(t * 2.0), 0.02, 0.25);
      return t;
    };
    return fallbackMat;
  }

  const uniforms = {
    uTimeSec: { value: 0.0 },
    uWaveAmp: { value: waveAmp },
    uWaveFreq: { value: waveFreq },
    uDeepColor: { value: new THREE.Color(o.deepColor || "#0B3246") },
    uShallowColor: { value: new THREE.Color(o.shallowColor || "#1E6F85") },
    uCausticColor: { value: new THREE.Color(o.causticColor || "#B9F3FF") },
    uCausticIntensity: { value: intensity },
    uScale: { value: scale },
    uOpacity: { value: opacity }
  };

  const mat = new THREE.ShaderMaterial({
    uniforms,
    vertexShader: V12_WATER_CAUSTICS_VERT,
    fragmentShader: V12_WATER_CAUSTICS_FRAG,
    transparent: opacity < 1.0,
    side: o.side !== undefined ? o.side : THREE.DoubleSide
  });

  mat.userData.waterCaustics = {
    mode: "PROCEDURAL_CAUSTICS_SHADER",
    deterministic: true,
    intensity,
    scale,
    sampleTimeSec: 0,
    fallbackReason: null
  };

  // Pure absolute-time evaluation (zero delta accumulation!)
  mat.updateAt = function (sampleTimeSec) {
    const t = v12AssertFinite(sampleTimeSec, "sampleTimeSec");
    uniforms.uTimeSec.value = t;
    mat.userData.waterCaustics.sampleTimeSec = t;
    return t;
  };

  if (tracker) tracker.track(mat, "shaderMaterial");
  return mat;
}

// Unified sc.mat.* factory namespace (Section 3)
function createV12MaterialNamespace(tracker, runtimeCtxProvider) {
  const getCtx = () => (typeof runtimeCtxProvider === "function" ? runtimeCtxProvider() : (runtimeCtxProvider || {}));

  return Object.freeze({
    physical(opts) {
      return createV12PhysicalMaterial(opts, tracker, getCtx());
    },
    glass(opts) {
      const o = opts && typeof opts === "object" ? opts : {};
      return createV12PhysicalMaterial(Object.assign({
        baseColor: "#FFFFFF",
        roughness: 0.05,
        metalness: 0.0,
        transmission: 0.94,
        thickness: 0.6,
        ior: 1.5,
        clearcoat: 0.4,
        clearcoatRoughness: 0.04,
        __v12MaterialType: "physical_glass"
      }, o), tracker, getCtx());
    },
    liquidGlass(opts) {
      const o = opts && typeof opts === "object" ? opts : {};
      const ctx = getCtx();
      const trueRefraction = !!(ctx.compositor && ctx.compositor.isTrueSceneRefractionAvailable && ctx.compositor.isTrueSceneRefractionAvailable());
      const ior = clampNum(v12OptFinite(o.ior, 1.48, "ior"), 1.0, 2.333);
      const thickness = clampNum(v12OptFinite(o.thickness, 0.75, "thickness"), 0.02, 10.0);
      const dispersion = clampNum(v12OptFinite(o.dispersion, 0.018, "dispersion"), 0.0, 0.08);
      const mat = createV12PhysicalMaterial(Object.assign({
        baseColor: "#F8FBFF",
        roughness: 0.06,
        metalness: 0.0,
        transmission: 0.96,
        thickness,
        ior,
        clearcoat: 0.85,
        clearcoatRoughness: 0.04,
        __v12MaterialType: "liquid_glass"
      }, o), tracker, ctx);
      mat.userData.isV12RefractiveLiquidGlass = true;
      mat.userData.refractionParams = {
        ior,
        thickness,
        roughness: mat.roughness,
        dispersion,
        trueSceneRefractionAvailable: trueRefraction,
        activeMode: trueRefraction ? "TRUE_SCENE_TEXTURE_REFRACTION" : "PHYSICAL_TRANSMISSION_FALLBACK",
        fallbackReason: trueRefraction ? null : "SCENE_COLOR_CAPTURE_TARGET_UNAVAILABLE"
      };
      return mat;
    },
    ceramic(opts) {
      const o = opts && typeof opts === "object" ? opts : {};
      return createV12PhysicalMaterial(Object.assign({
        baseColor: "#EDEAE2",
        roughness: 0.24,
        metalness: 0.0,
        clearcoat: 0.92,
        clearcoatRoughness: 0.07,
        reflectivity: 0.68,
        __v12MaterialType: "clearcoat_ceramic"
      }, o), tracker, getCtx());
    },
    wetFoliage(opts) {
      const o = opts && typeof opts === "object" ? opts : {};
      return createV12PhysicalMaterial(Object.assign({
        baseColor: "#2C5E3B",
        roughness: 0.28,
        metalness: 0.0,
        clearcoat: 0.78,
        clearcoatRoughness: 0.12,
        sheen: 0.22,
        sheenColor: "#63A66F",
        sheenRoughness: 0.45,
        side: typeof THREE !== "undefined" ? THREE.DoubleSide : 2,
        __v12MaterialType: "wet_foliage"
      }, o), tracker, getCtx());
    },
    velvet(opts) {
      const o = opts && typeof opts === "object" ? opts : {};
      return createV12PhysicalMaterial(Object.assign({
        baseColor: "#4A1C2F",
        roughness: 0.86,
        metalness: 0.0,
        sheen: 1.0,
        sheenColor: o.sheenColor || "#C97A9A",
        sheenRoughness: 0.38,
        __v12MaterialType: "velvet_fabric"
      }, o), tracker, getCtx());
    },
    fabric(opts) {
      const o = opts && typeof opts === "object" ? opts : {};
      return createV12PhysicalMaterial(Object.assign({
        baseColor: "#B8AEA0",
        roughness: 0.90,
        metalness: 0.0,
        sheen: 0.65,
        sheenColor: o.sheenColor || "#E4DDD2",
        sheenRoughness: 0.65,
        __v12MaterialType: "woven_fabric"
      }, o), tracker, getCtx());
    },
    sss(opts) {
      return createV12SssMaterial(opts, tracker, getCtx());
    },
    waterCaustics(opts) {
      return createV12WaterCausticsMaterial(opts, tracker, getCtx());
    },
    toon(color, opts) {
      const m = typeof createToonMaterial === "function"
        ? createToonMaterial(color, opts)
        : new THREE.MeshToonMaterial({ color });
      if (tracker) tracker.track(m, "material");
      return m;
    },
    getTransmissionProfile(requested) {
      const ctx = getCtx();
      return resolveTransmissionQuality(requested, ctx.capabilities, ctx.qualityTier);
    }
  });
}

// ---------------------------------------------------------------------------
// 5. AUTO-BEVEL GEOMETRY FACTORY (sc.geo.*) — VALIDATED, BOUNDED CACHE,
//    SAFE BEVEL CLAMPING, FINITE NORMALS & UVS
// ---------------------------------------------------------------------------
function validateAndTagGeometry(geo, geoType, meta) {
  if (!geo || !geo.isBufferGeometry) {
    v12Throw("E_V12_INVALID_GEOMETRY", "Factory '" + geoType + "' did not produce a valid BufferGeometry.");
  }
  const posAttr = geo.attributes && geo.attributes.position;
  if (!posAttr || posAttr.count <= 0) {
    v12Throw("E_V12_INVALID_GEOMETRY", "Geometry '" + geoType + "' has zero vertices.");
  }
  if (!geo.attributes.normal) {
    geo.computeVertexNormals();
  }
  const normAttr = geo.attributes.normal;
  const pArr = posAttr.array;
  for (let i = 0; i < pArr.length; i++) {
    if (!Number.isFinite(pArr[i])) {
      v12Throw("E_V12_INVALID_GEOMETRY", "Non-finite position coordinate in '" + geoType + "'.");
    }
  }
  if (normAttr && normAttr.array) {
    const nArr = normAttr.array;
    for (let i = 0; i < nArr.length; i++) {
      if (!Number.isFinite(nArr[i])) nArr[i] = (i % 3 === 1 ? 1 : 0);
    }
  }
  if (!geo.attributes.uv) {
    // Generate deterministic planar/box UVs if absent
    const uvArr = new Float32Array(posAttr.count * 2);
    geo.computeBoundingBox();
    const bb = geo.boundingBox;
    const dx = Math.max(1e-5, bb.max.x - bb.min.x);
    const dy = Math.max(1e-5, bb.max.y - bb.min.y);
    for (let i = 0; i < posAttr.count; i++) {
      uvArr[i * 2] = (pArr[i * 3] - bb.min.x) / dx;
      uvArr[i * 2 + 1] = (pArr[i * 3 + 1] - bb.min.y) / dy;
    }
    geo.setAttribute("uv", new THREE.BufferAttribute(uvArr, 2));
  }
  geo.computeBoundingBox();
  geo.computeBoundingSphere();

  const triCount = geo.index ? Math.floor(geo.index.count / 3) : Math.floor(posAttr.count / 3);
  geo.userData = Object.assign({}, geo.userData || {}, {
    v12GeometryType: geoType,
    vertexCount: posAttr.count,
    triangleCount: triCount,
    hasUV: !!geo.attributes.uv,
    hasNormals: !!geo.attributes.normal
  }, meta || {});
  return geo;
}

function createV12GeoFactory(tracker, cacheMaxEntries) {
  const maxCache = Math.max(4, Math.min(64, Number(cacheMaxEntries) || 32));
  const geoCache = new Map();
  let cacheHits = 0;
  let cacheMisses = 0;

  const getOrBuild = (cacheKey, builder) => {
    if (geoCache.has(cacheKey)) {
      const existing = geoCache.get(cacheKey);
      // Refresh LRU order
      geoCache.delete(cacheKey);
      geoCache.set(cacheKey, existing);
      cacheHits++;
      return existing;
    }
    cacheMisses++;
    const built = builder();
    if (geoCache.size >= maxCache) {
      const oldestKey = geoCache.keys().next().value;
      const oldest = geoCache.get(oldestKey);
      geoCache.delete(oldestKey);
      if (oldest && typeof oldest.dispose === "function") {
        try { oldest.dispose(); } catch (_) {}
      }
    }
    geoCache.set(cacheKey, built);
    if (tracker && built) tracker.track(built, "geometry");
    return built;
  };

  function buildBeveledBox(optsOrW, h, d, radius, segments) {
    const isObj = optsOrW && typeof optsOrW === "object";
    const width = v12OptFinite(isObj ? optsOrW.width : optsOrW, 1.0, "width");
    const height = v12OptFinite(isObj ? optsOrW.height : h, 1.0, "height");
    const depth = v12OptFinite(isObj ? optsOrW.depth : d, 1.0, "depth");
    if (width <= 0 || height <= 0 || depth <= 0) {
      v12Throw("E_V12_INVALID_GEOMETRY", "beveledBox dimensions must be strictly positive.");
    }
    const minDim = Math.min(width, height, depth);
    const reqBevel = v12OptFinite(
      isObj ? (optsOrW.bevelSize !== undefined ? optsOrW.bevelSize : optsOrW.radius) : radius,
      Math.min(0.05, minDim * 0.12),
      "bevelSize"
    );
    const maxSafeBevel = minDim * 0.44;
    const bevelSize = clampNum(reqBevel, 0.001, maxSafeBevel);
    const bevelClamped = reqBevel > maxSafeBevel;
    const bevelSegments = clampNum(
      Math.round(v12OptFinite(isObj ? (optsOrW.bevelSegments !== undefined ? optsOrW.bevelSegments : optsOrW.segments) : segments, 3, "bevelSegments")),
      1,
      8
    );

    const key = "beveledBox|" + width.toFixed(4) + "|" + height.toFixed(4) + "|" + depth.toFixed(4) + "|" + bevelSize.toFixed(4) + "|" + bevelSegments;
    return getOrBuild(key, () => {
      // Construct an exact watertight beveled box via rounded-rectangle extrusion so bounding box
      // matches requested width/height/depth cleanly and never produces inverted faces.
      const hw = Math.max(0.001, width * 0.5 - bevelSize);
      const hh = Math.max(0.001, height * 0.5 - bevelSize);
      const coreDepth = Math.max(0.002, depth - bevelSize * 2);
      const shape = new THREE.Shape();
      shape.moveTo(-hw, -hh);
      shape.lineTo(hw, -hh);
      shape.lineTo(hw, hh);
      shape.lineTo(-hw, hh);
      shape.closePath();

      const geo = new THREE.ExtrudeGeometry(shape, {
        depth: coreDepth,
        bevelEnabled: true,
        bevelSegments,
        steps: 1,
        bevelSize,
        bevelThickness: bevelSize
      });
      geo.center();
      geo.computeVertexNormals();
      return validateAndTagGeometry(geo, "beveledBox", {
        width,
        height,
        depth,
        bevelSize,
        bevelSegments,
        bevelClamped
      });
    });
  }

  function buildBeveledCylinder(optsOrR, h, bevel, segments) {
    const isObj = optsOrR && typeof optsOrR === "object";
    const radiusTop = v12OptFinite(isObj ? (optsOrR.radiusTop !== undefined ? optsOrR.radiusTop : optsOrR.radius) : optsOrR, 0.5, "radiusTop");
    const radiusBottom = v12OptFinite(isObj ? (optsOrR.radiusBottom !== undefined ? optsOrR.radiusBottom : optsOrR.radius) : optsOrR, radiusTop, "radiusBottom");
    const height = v12OptFinite(isObj ? optsOrR.height : h, 1.0, "height");
    if (radiusTop <= 0 || radiusBottom <= 0 || height <= 0) {
      v12Throw("E_V12_INVALID_GEOMETRY", "beveledCylinder dimensions must be strictly positive.");
    }
    const minRadius = Math.min(radiusTop, radiusBottom);
    const maxSafeBevel = Math.min(minRadius * 0.42, height * 0.42);
    const reqBevel = v12OptFinite(isObj ? (optsOrR.bevelSize !== undefined ? optsOrR.bevelSize : optsOrR.bevel) : bevel, Math.min(0.05, maxSafeBevel * 0.5), "bevelSize");
    const bevelSize = clampNum(reqBevel, 0.001, maxSafeBevel);
    const radialSegments = clampNum(Math.round(v12OptFinite(isObj ? (optsOrR.radialSegments !== undefined ? optsOrR.radialSegments : optsOrR.segments) : segments, 32, "radialSegments")), 8, 96);
    const bevelSegments = clampNum(Math.round(v12OptFinite(isObj ? optsOrR.bevelSegments : 3, 3, "bevelSegments")), 1, 8);

    const key = "beveledCylinder|" + radiusTop.toFixed(4) + "|" + radiusBottom.toFixed(4) + "|" + height.toFixed(4) + "|" + bevelSize.toFixed(4) + "|" + radialSegments + "|" + bevelSegments;
    return getOrBuild(key, () => {
      const hh = height * 0.5;
      const pts = [];
      pts.push(new THREE.Vector2(0.0005, -hh));
      pts.push(new THREE.Vector2(Math.max(0.002, radiusBottom - bevelSize), -hh));
      for (let i = 1; i <= bevelSegments; i++) {
        const a = (i / bevelSegments) * (Math.PI * 0.5);
        pts.push(new THREE.Vector2(
          (radiusBottom - bevelSize) + Math.sin(a) * bevelSize,
          -hh + bevelSize - Math.cos(a) * bevelSize
        ));
      }
      for (let i = 0; i <= bevelSegments; i++) {
        const a = (i / bevelSegments) * (Math.PI * 0.5);
        pts.push(new THREE.Vector2(
          (radiusTop - bevelSize) + Math.cos(a) * bevelSize,
          hh - bevelSize + Math.sin(a) * bevelSize
        ));
      }
      pts.push(new THREE.Vector2(0.0005, hh));
      const geo = new THREE.LatheGeometry(pts, radialSegments);
      geo.computeVertexNormals();
      return validateAndTagGeometry(geo, "beveledCylinder", {
        radiusTop,
        radiusBottom,
        height,
        bevelSize,
        radialSegments,
        bevelClamped: reqBevel > maxSafeBevel
      });
    });
  }

  function buildLatheBottle(opts) {
    const o = opts && typeof opts === "object" ? opts : {};
    const bodyRadius = v12OptFinite(o.bodyRadius !== undefined ? o.bodyRadius : o.radius, 0.42, "bodyRadius");
    const neckRadius = v12OptFinite(o.neckRadius, bodyRadius * 0.36, "neckRadius");
    const height = v12OptFinite(o.height, 1.85, "height");
    const shoulderRatio = clampNum(v12OptFinite(o.shoulderRatio, 0.62, "shoulderRatio"), 0.25, 0.85);
    const segments = clampNum(Math.round(v12OptFinite(o.segments, 36, "segments")), 12, 96);
    if (bodyRadius <= 0 || neckRadius <= 0 || height <= 0) {
      v12Throw("E_V12_INVALID_GEOMETRY", "latheBottle dimensions must be strictly positive.");
    }
    const safeNeck = Math.min(neckRadius, bodyRadius * 0.92);
    const key = "latheBottle|" + bodyRadius.toFixed(4) + "|" + safeNeck.toFixed(4) + "|" + height.toFixed(4) + "|" + shoulderRatio.toFixed(3) + "|" + segments;
    return getOrBuild(key, () => {
      const hh = height * 0.5;
      const shoulderY = -hh + height * shoulderRatio;
      const neckStartY = -hh + height * Math.min(0.84, shoulderRatio + 0.16);
      const lipY = hh - height * 0.03;
      const pts = [
        new THREE.Vector2(0.0005, -hh),
        new THREE.Vector2(bodyRadius * 0.86, -hh),
        new THREE.Vector2(bodyRadius * 0.98, -hh + height * 0.03),
        new THREE.Vector2(bodyRadius, -hh + height * 0.10),
        new THREE.Vector2(bodyRadius, shoulderY),
        new THREE.Vector2(bodyRadius * 0.86, shoulderY + (neckStartY - shoulderY) * 0.42),
        new THREE.Vector2(safeNeck * 1.12, shoulderY + (neckStartY - shoulderY) * 0.82),
        new THREE.Vector2(safeNeck, neckStartY),
        new THREE.Vector2(safeNeck, lipY),
        new THREE.Vector2(safeNeck * 1.12, lipY + height * 0.012),
        new THREE.Vector2(safeNeck * 1.08, hh),
        new THREE.Vector2(safeNeck * 0.84, hh)
      ];
      const geo = new THREE.LatheGeometry(pts, segments);
      geo.computeVertexNormals();
      return validateAndTagGeometry(geo, "latheBottle", {
        bodyRadius,
        neckRadius: safeNeck,
        height,
        segments
      });
    });
  }

  function buildSculptedPedestal(opts) {
    const o = opts && typeof opts === "object" ? opts : {};
    const radius = v12OptFinite(o.radius, 1.15, "radius");
    const height = v12OptFinite(o.height, 0.55, "height");
    const bevel = clampNum(v12OptFinite(o.bevelSize !== undefined ? o.bevelSize : o.bevel, 0.05, "bevelSize"), 0.005, Math.min(radius, height) * 0.3);
    const tiers = clampNum(Math.round(v12OptFinite(o.tiers, 2, "tiers")), 1, 4);
    const segments = clampNum(Math.round(v12OptFinite(o.segments, 48, "segments")), 12, 96);
    if (radius <= 0 || height <= 0) {
      v12Throw("E_V12_INVALID_GEOMETRY", "sculptedPedestal dimensions must be strictly positive.");
    }
    const key = "sculptedPedestal|" + radius.toFixed(4) + "|" + height.toFixed(4) + "|" + bevel.toFixed(4) + "|" + tiers + "|" + segments;
    return getOrBuild(key, () => {
      const hh = height * 0.5;
      const pts = [
        new THREE.Vector2(0.0005, -hh),
        new THREE.Vector2(radius * 1.08, -hh),
        new THREE.Vector2(radius * 1.08, -hh + height * 0.14),
        new THREE.Vector2(radius * 1.02, -hh + height * 0.20)
      ];
      if (tiers >= 2) {
        pts.push(new THREE.Vector2(radius * 0.96, -hh + height * 0.26));
        pts.push(new THREE.Vector2(radius * 0.96, hh - height * 0.18));
      }
      pts.push(new THREE.Vector2(radius, hh - bevel));
      pts.push(new THREE.Vector2(Math.max(0.02, radius - bevel), hh));
      pts.push(new THREE.Vector2(0.0005, hh));

      const geo = new THREE.LatheGeometry(pts, segments);
      geo.computeVertexNormals();
      return validateAndTagGeometry(geo, "sculptedPedestal", {
        radius,
        height,
        bevelSize: bevel,
        tiers,
        segments
      });
    });
  }

  function buildOrganicLeaf(opts) {
    const o = opts && typeof opts === "object" ? opts : {};
    const length = v12OptFinite(o.length, 1.2, "length");
    const width = v12OptFinite(o.width, 0.48, "width");
    const arch = clampNum(v12OptFinite(o.arch, 0.18, "arch"), -1.0, 1.0);
    const cup = clampNum(v12OptFinite(o.cup, 0.08, "cup"), -0.5, 0.5);
    const lengthSegs = clampNum(Math.round(v12OptFinite(o.lengthSegments, 14, "lengthSegments")), 4, 48);
    const widthSegs = clampNum(Math.round(v12OptFinite(o.widthSegments, 6, "widthSegments")), 2, 24);
    if (length <= 0 || width <= 0) {
      v12Throw("E_V12_INVALID_GEOMETRY", "organicLeaf length and width must be strictly positive.");
    }
    const key = "organicLeaf|" + length.toFixed(4) + "|" + width.toFixed(4) + "|" + arch.toFixed(3) + "|" + cup.toFixed(3) + "|" + lengthSegs + "|" + widthSegs;
    return getOrBuild(key, () => {
      const rows = lengthSegs + 1;
      const cols = widthSegs + 1;
      const positions = new Float32Array(rows * cols * 3);
      const uvs = new Float32Array(rows * cols * 2);
      const indices = [];

      for (let r = 0; r < rows; r++) {
        const v = r / lengthSegs; // 0 = stem base, 1 = tip
        // Botanical profile: smooth taper at stem & pointed apex
        const halfW = (width * 0.5) * Math.sin(Math.pow(v, 0.78) * Math.PI);
        const yArch = Math.sin(v * Math.PI) * arch;
        const z = v * length;
        for (let c = 0; c < cols; c++) {
          const u = c / widthSegs; // 0..1 across width
          const s = (u - 0.5) * 2.0; // -1..+1
          const x = s * halfW;
          const yCup = (1.0 - Math.abs(s)) * -cup + (s * s) * cup * 0.5;
          const idx = r * cols + c;
          positions[idx * 3] = x;
          positions[idx * 3 + 1] = yArch + yCup;
          positions[idx * 3 + 2] = z;
          uvs[idx * 2] = u;
          uvs[idx * 2 + 1] = v;
        }
        if (r < lengthSegs) {
          for (let c = 0; c < widthSegs; c++) {
            const a = r * cols + c;
            const b = a + 1;
            const d = a + cols;
            const e = d + 1;
            indices.push(a, d, b, b, d, e);
          }
        }
      }

      const geo = new THREE.BufferGeometry();
      geo.setAttribute("position", new THREE.BufferAttribute(positions, 3));
      geo.setAttribute("uv", new THREE.BufferAttribute(uvs, 2));
      geo.setIndex(indices);
      geo.computeVertexNormals();
      return validateAndTagGeometry(geo, "organicLeaf", {
        length,
        width,
        arch,
        cup,
        lengthSegments: lengthSegs,
        widthSegments: widthSegs
      });
    });
  }

  return Object.freeze({
    // Required Phase 2 sc.geo.* factories
    beveledBox: buildBeveledBox,
    beveledCylinder: buildBeveledCylinder,
    latheBottle: buildLatheBottle,
    sculptedPedestal: buildSculptedPedestal,
    organicLeaf: buildOrganicLeaf,
    // Phase 1 backward-compatible factories
    chamferCylinder(radius, height, bevel, segments) {
      return buildBeveledCylinder(radius, height, bevel, segments);
    },
    pedestal(radius, height, bevel) {
      return buildSculptedPedestal({
        radius: radius !== undefined ? radius : 1.2,
        height: height !== undefined ? height : 0.5,
        bevelSize: bevel !== undefined ? bevel : 0.06
      });
    },
    latheProfile(points2D, segmentsOrOpts) {
      const safeNum = (v, fb) => {
        const n = Number(v);
        return Number.isFinite(n) ? n : fb;
      };
      const rawSegs = (segmentsOrOpts && typeof segmentsOrOpts === "object")
        ? (segmentsOrOpts.segments !== undefined ? segmentsOrOpts.segments : 32)
        : (segmentsOrOpts !== undefined ? segmentsOrOpts : 32);
      const phiStart = (segmentsOrOpts && typeof segmentsOrOpts === "object")
        ? safeNum(segmentsOrOpts.phiStart, 0)
        : 0;
      const phiLength = (segmentsOrOpts && typeof segmentsOrOpts === "object")
        ? clampNum(safeNum(segmentsOrOpts.phiLength, Math.PI * 2), 0.05, Math.PI * 2)
        : Math.PI * 2;
      const parsedPts = [];
      if (Array.isArray(points2D)) {
        for (let i = 0; i < points2D.length; i++) {
          const item = points2D[i];
          if (!item) continue;
          const rx = Array.isArray(item) ? item[0] : item.x;
          const ry = Array.isArray(item) ? item[1] : item.y;
          const x = Math.max(0.001, Math.abs(safeNum(rx, NaN)));
          const y = safeNum(ry, NaN);
          if (!Number.isFinite(x) || !Number.isFinite(y)) continue;
          const prev = parsedPts[parsedPts.length - 1];
          if (prev && Math.hypot(x - prev.x, y - prev.y) < 1e-4) continue;
          parsedPts.push(new THREE.Vector2(clampNum(x, 0.001, 500), clampNum(y, -500, 500)));
        }
      }
      const pts = parsedPts.length >= 2
        ? parsedPts
        : [new THREE.Vector2(0.01, -0.5), new THREE.Vector2(0.45, -0.2), new THREE.Vector2(0.35, 0.5)];
      const segs = clampNum(Math.round(safeNum(rawSegs, 32)), 8, 96);
      const geo = new THREE.LatheGeometry(pts, segs, phiStart, phiLength);
      geo.computeVertexNormals();
      if (tracker) tracker.track(geo, "geometry");
      return validateAndTagGeometry(geo, "latheProfile", { segments: segs });
    },
    extrudedShape(points2D, opts) {
      const safeNum = (v, fb) => {
        const n = Number(v);
        return Number.isFinite(n) ? n : fb;
      };
      const o = (opts && typeof opts === "object") ? opts : {};
      const parsedPts = [];
      if (Array.isArray(points2D)) {
        for (let i = 0; i < points2D.length; i++) {
          const item = points2D[i];
          if (!item) continue;
          const rx = Array.isArray(item) ? item[0] : item.x;
          const ry = Array.isArray(item) ? item[1] : item.y;
          const x = safeNum(rx, NaN);
          const y = safeNum(ry, NaN);
          if (!Number.isFinite(x) || !Number.isFinite(y)) continue;
          const cx = clampNum(x, -500, 500);
          const cy = clampNum(y, -500, 500);
          const prev = parsedPts[parsedPts.length - 1];
          if (prev && Math.hypot(cx - prev[0], cy - prev[1]) < 1e-4) continue;
          parsedPts.push([cx, cy]);
        }
      }
      const pts = parsedPts.length >= 3
        ? parsedPts
        : [[-0.5, -0.5], [0.5, -0.5], [0.5, 0.5], [-0.5, 0.5]];
      const shape = new THREE.Shape();
      shape.moveTo(pts[0][0], pts[0][1]);
      for (let i = 1; i < pts.length; i++) {
        shape.lineTo(pts[i][0], pts[i][1]);
      }
      shape.closePath();
      const geo = new THREE.ExtrudeGeometry(shape, {
        depth: clampNum(safeNum(o.depth, 0.25), 0.01, 200),
        bevelEnabled: o.bevelEnabled !== false,
        bevelThickness: clampNum(safeNum(o.bevelThickness, 0.04), 0.001, 0.5),
        bevelSize: clampNum(safeNum(o.bevelSize, 0.03), 0.001, 0.5),
        bevelSegments: clampNum(Math.round(safeNum(o.bevelSegments, 3)), 1, 8),
        curveSegments: clampNum(Math.round(safeNum(o.curveSegments, 12)), 4, 64),
        steps: 1
      });
      if (o.center !== false) geo.center();
      geo.computeVertexNormals();
      if (tracker) tracker.track(geo, "geometry");
      return validateAndTagGeometry(geo, "extrudedShape", {});
    },
    tubeSpline(points3D, opts) {
      const safeNum = (v, fb) => {
        const n = Number(v);
        return Number.isFinite(n) ? n : fb;
      };
      const o = (opts && typeof opts === "object") ? opts : {};
      const parsedPts = [];
      if (Array.isArray(points3D)) {
        for (let i = 0; i < points3D.length; i++) {
          const item = points3D[i];
          if (!item) continue;
          const rx = Array.isArray(item) ? item[0] : item.x;
          const ry = Array.isArray(item) ? item[1] : item.y;
          const rz = Array.isArray(item) ? item[2] : item.z;
          const x = safeNum(rx, NaN);
          const y = safeNum(ry, NaN);
          const z = safeNum(rz, NaN);
          if (!Number.isFinite(x) || !Number.isFinite(y) || !Number.isFinite(z)) continue;
          const vec = new THREE.Vector3(clampNum(x, -500, 500), clampNum(y, -500, 500), clampNum(z, -500, 500));
          const prev = parsedPts[parsedPts.length - 1];
          if (prev && prev.distanceTo(vec) < 1e-4) continue;
          parsedPts.push(vec);
        }
      }
      const pts = parsedPts.length >= 2
        ? parsedPts
        : [new THREE.Vector3(-1, 0, 0), new THREE.Vector3(0, 0.5, 0), new THREE.Vector3(1, 0, 0)];
      const curve = new THREE.CatmullRomCurve3(pts, !!o.closed);
      const geo = new THREE.TubeGeometry(
        curve,
        clampNum(Math.round(safeNum(o.tubularSegments, 48)), 8, 200),
        clampNum(safeNum(o.radius, 0.08), 0.005, 50),
        clampNum(Math.round(safeNum(o.radialSegments, 12)), 4, 32),
        !!o.closed
      );
      geo.computeVertexNormals();
      if (tracker) tracker.track(geo, "geometry");
      return validateAndTagGeometry(geo, "tubeSpline", {});
    },
    studioCyclorama(opts) {
      const o = opts || {};
      const width = Math.max(2, v12OptFinite(o.width, 16, "width"));
      const depth = Math.max(2, v12OptFinite(o.depth, 12, "depth"));
      const height = Math.max(2, v12OptFinite(o.height, 10, "height"));
      const curveR = clampNum(v12OptFinite(o.curveRadius, 3.2, "curveRadius"), 0.5, Math.min(depth, height) * 0.65);
      const curveSegs = 16;
      const profile = [];
      profile.push([0, depth * 0.5]);
      profile.push([0, -depth * 0.5 + curveR]);
      for (let i = 1; i <= curveSegs; i++) {
        const ang = (i / curveSegs) * (Math.PI * 0.5);
        const y = curveR - Math.cos(ang) * curveR;
        const z = -depth * 0.5 + curveR - Math.sin(ang) * curveR;
        profile.push([y, z]);
      }
      profile.push([height, -depth * 0.5]);
      const cols = 2;
      const rows = profile.length;
      const positions = new Float32Array(rows * cols * 3);
      const uvs = new Float32Array(rows * cols * 2);
      const indices = [];
      for (let r = 0; r < rows; r++) {
        const y = profile[r][0];
        const z = profile[r][1];
        const v = r / Math.max(1, rows - 1);
        for (let c = 0; c < cols; c++) {
          const x = (c === 0 ? -0.5 : 0.5) * width;
          const idx = r * cols + c;
          positions[idx * 3] = x;
          positions[idx * 3 + 1] = y;
          positions[idx * 3 + 2] = z;
          uvs[idx * 2] = c;
          uvs[idx * 2 + 1] = v;
        }
        if (r < rows - 1) {
          const a = r * cols;
          const b = a + 1;
          const d = a + cols;
          const e = d + 1;
          indices.push(a, b, d, b, e, d);
        }
      }
      const geo = new THREE.BufferGeometry();
      geo.setAttribute("position", new THREE.BufferAttribute(positions, 3));
      geo.setAttribute("uv", new THREE.BufferAttribute(uvs, 2));
      geo.setIndex(indices);
      geo.computeVertexNormals();
      if (tracker) tracker.track(geo, "geometry");
      return validateAndTagGeometry(geo, "studioCyclorama", { width, depth, height });
    },
    getCacheStats() {
      return Object.freeze({ size: geoCache.size, capacity: maxCache, hits: cacheHits, misses: cacheMisses });
    },
    disposeCache() {
      let count = 0;
      geoCache.forEach((g) => {
        if (g && typeof g.dispose === "function") {
          try { g.dispose(); count++; } catch (_) {}
        }
      });
      geoCache.clear();
      return count;
    }
  });
}
