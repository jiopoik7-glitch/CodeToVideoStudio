// =======================================================
// CODETOVIDEO STUDIO v11.5.0 — CINEMA LIGHTING, ANALYTICAL MOTION & SHUTTER MATH
// - sc.light: 6 calibrated offline 3-point + procedural PMREM IBL rigs
// - sc.anim: stateless analytical spring, cinema easings, waveChain follow-through
// - computeShutterSubFrames: deterministic export shutter motion blur math
// 100% Deterministic | 100% Offline-First | Zero Math.random() / Date.now()
// =======================================================

const V115_LIGHTING_PRESETS = Object.freeze({
  goldenHour: Object.freeze({
    name: "goldenHour",
    keyColor: "#F6B46A",
    keyIntensity: 1.18,
    keyPos: Object.freeze([12, 7.5, 9]),
    fillSkyColor: "#9CC6F0",
    fillGroundColor: "#3A291C",
    fillIntensity: 0.48,
    rimColor: "#F28C5E",
    rimIntensity: 0.42,
    rimPos: Object.freeze([-9, 6.5, -10]),
    fogColor: "#4A3528",
    fogDensity: 0.011,
    exposure: 0.96,
    envIntensity: 0.55,
    ibl: Object.freeze({
      zenith: "#1D2B4A",
      horizon: "#C8784A",
      ground: "#241812",
      spots: Object.freeze([
        { x: 0.24, y: 0.34, rx: 46, ry: 22, color: "#F6B46A", alpha: 0.62 },
        { x: 0.75, y: 0.24, rx: 42, ry: 18, color: "#8EC0EE", alpha: 0.38 },
        { x: 0.50, y: 0.48, rx: 64, ry: 14, color: "#F0A870", alpha: 0.34 }
      ])
    })
  }),
  midnightNoir: Object.freeze({
    name: "midnightNoir",
    keyColor: "#8AB8E6",
    keyIntensity: 1.06,
    keyPos: Object.freeze([-10, 14, 8]),
    fillSkyColor: "#334B6B",
    fillGroundColor: "#080D16",
    fillIntensity: 0.36,
    rimColor: "#E89A54",
    rimIntensity: 0.52,
    rimPos: Object.freeze([8, 5, -9]),
    fogColor: "#0A111E",
    fogDensity: 0.014,
    exposure: 0.94,
    envIntensity: 0.48,
    ibl: Object.freeze({
      zenith: "#050A14",
      horizon: "#162A48",
      ground: "#07090F",
      spots: Object.freeze([
        { x: 0.28, y: 0.22, rx: 38, ry: 18, color: "#8AB8E6", alpha: 0.52 },
        { x: 0.78, y: 0.38, rx: 28, ry: 14, color: "#E89A54", alpha: 0.48 },
        { x: 0.50, y: 0.14, rx: 44, ry: 12, color: "#4D74A6", alpha: 0.28 }
      ])
    })
  }),
  keynoteStudio: Object.freeze({
    name: "keynoteStudio",
    keyColor: "#EFF4FA",
    keyIntensity: 1.14,
    keyPos: Object.freeze([8, 14, 11]),
    fillSkyColor: "#CBD6E4",
    fillGroundColor: "#141B29",
    fillIntensity: 0.46,
    rimColor: "#68B5F8",
    rimIntensity: 0.44,
    rimPos: Object.freeze([-9, 8, -10]),
    fogColor: "#0E1420",
    fogDensity: 0.008,
    exposure: 0.96,
    envIntensity: 0.65,
    ibl: Object.freeze({
      zenith: "#101724",
      horizon: "#2B394F",
      ground: "#0C111B",
      spots: Object.freeze([
        { x: 0.25, y: 0.22, rx: 52, ry: 18, color: "#ECF2F8", alpha: 0.62 },
        { x: 0.72, y: 0.26, rx: 46, ry: 16, color: "#B8D8F5", alpha: 0.50 },
        { x: 0.50, y: 0.12, rx: 64, ry: 12, color: "#E2EAF4", alpha: 0.55 }
      ])
    })
  }),
  botanicalSunbeam: Object.freeze({
    name: "botanicalSunbeam",
    keyColor: "#F7E7BE",
    keyIntensity: 1.14,
    keyPos: Object.freeze([9, 13, 8]),
    fillSkyColor: "#CBE6D0",
    fillGroundColor: "#243826",
    fillIntensity: 0.50,
    rimColor: "#7AC792",
    rimIntensity: 0.36,
    rimPos: Object.freeze([-8, 7, -9]),
    fogColor: "#243A2E",
    fogDensity: 0.010,
    exposure: 0.96,
    envIntensity: 0.52,
    ibl: Object.freeze({
      zenith: "#152B21",
      horizon: "#3E6B52",
      ground: "#182419",
      spots: Object.freeze([
        { x: 0.26, y: 0.20, rx: 42, ry: 18, color: "#F7E7BE", alpha: 0.56 },
        { x: 0.42, y: 0.26, rx: 28, ry: 14, color: "#DCECC8", alpha: 0.40 },
        { x: 0.74, y: 0.40, rx: 48, ry: 20, color: "#68B884", alpha: 0.38 }
      ])
    })
  }),
  warmEditorial: Object.freeze({
    name: "warmEditorial",
    keyColor: "#F4DEC2",
    keyIntensity: 1.08,
    keyPos: Object.freeze([9, 13, 12]),
    fillSkyColor: "#EDE2D4",
    fillGroundColor: "#4A3C30",
    fillIntensity: 0.50,
    rimColor: "#D9945C",
    rimIntensity: 0.34,
    rimPos: Object.freeze([-10, 7, -8]),
    fogColor: "#524438",
    fogDensity: 0.007,
    exposure: 0.96,
    envIntensity: 0.50,
    ibl: Object.freeze({
      zenith: "#2C231B",
      horizon: "#7B6756",
      ground: "#282019",
      spots: Object.freeze([
        { x: 0.30, y: 0.24, rx: 56, ry: 24, color: "#F4DEC2", alpha: 0.52 },
        { x: 0.72, y: 0.30, rx: 44, ry: 20, color: "#DEC8B0", alpha: 0.38 },
        { x: 0.16, y: 0.46, rx: 32, ry: 14, color: "#D9945C", alpha: 0.30 }
      ])
    })
  }),
  overcastFilm: Object.freeze({
    name: "overcastFilm",
    keyColor: "#D6E2EE",
    keyIntensity: 0.98,
    keyPos: Object.freeze([5, 16, 9]),
    fillSkyColor: "#BCCAD8",
    fillGroundColor: "#2A313C",
    fillIntensity: 0.56,
    rimColor: "#94AEC8",
    rimIntensity: 0.32,
    rimPos: Object.freeze([-7, 9, -9]),
    fogColor: "#2E3844",
    fogDensity: 0.012,
    exposure: 0.98,
    envIntensity: 0.46,
    ibl: Object.freeze({
      zenith: "#35414F",
      horizon: "#69798A",
      ground: "#222933",
      spots: Object.freeze([
        { x: 0.50, y: 0.18, rx: 90, ry: 28, color: "#DCE6F0", alpha: 0.44 },
        { x: 0.22, y: 0.34, rx: 54, ry: 22, color: "#B8C8D8", alpha: 0.32 }
      ])
    })
  })
});

const V115_LIGHTING_PRESET_NAMES = Object.freeze(Object.keys(V115_LIGHTING_PRESETS));

function buildProceduralStudioIblEnvMap(renderer, presetSpec) {
  if (typeof THREE === "undefined") return { envMap: null, ownedTargets: [] };
  const ownedTargets = [];
  const ew = 256;
  const eh = 128;
  const c = makeCanvas(ew, eh);
  const g = c.getContext("2d");
  const ibl = presetSpec.ibl;

  if (g) {
    const bg = g.createLinearGradient(0, 0, 0, eh);
    bg.addColorStop(0.0, ibl.zenith);
    bg.addColorStop(0.46, ibl.horizon);
    bg.addColorStop(0.54, ibl.ground);
    bg.addColorStop(1.0, ibl.ground);
    g.fillStyle = bg;
    g.fillRect(0, 0, ew, eh);

    for (let i = 0; i < ibl.spots.length; i++) {
      const sp = ibl.spots[i];
      g.save();
      g.globalAlpha = clampNum(sp.alpha, 0, 0.78);
      const cx = sp.x * ew;
      const cy = sp.y * eh;
      const rg = g.createRadialGradient(cx, cy, 1, cx, cy, Math.max(sp.rx, sp.ry));
      rg.addColorStop(0.0, sp.color);
      rg.addColorStop(0.55, sp.color);
      rg.addColorStop(1.0, "rgba(0,0,0,0)");
      g.fillStyle = rg;
      g.beginPath();
      if (typeof g.ellipse === "function") {
        g.ellipse(cx, cy, sp.rx, sp.ry, 0, 0, Math.PI * 2);
      } else {
        g.arc(cx, cy, Math.max(sp.rx, sp.ry), 0, Math.PI * 2);
      }
      g.fill();
      g.restore();
    }
  }

  const tex = new THREE.CanvasTexture(c);
  if (typeof applyColorTexEncoding === "function") {
    applyColorTexEncoding(tex);
  }
  if (typeof THREE.EquirectangularReflectionMapping !== "undefined") {
    tex.mapping = THREE.EquirectangularReflectionMapping;
  }
  tex.needsUpdate = true;

  if (renderer && typeof THREE.PMREMGenerator === "function") {
    try {
      const pmrem = new THREE.PMREMGenerator(renderer);
      if (typeof pmrem.compileEquirectangularShader === "function") {
        pmrem.compileEquirectangularShader();
      }
      const rt = pmrem.fromEquirectangular(tex);
      try { tex.dispose(); } catch (_) {}
      try { pmrem.dispose(); } catch (_) {}
      if (rt && rt.texture) {
        ownedTargets.push(rt);
        return { envMap: rt.texture, ownedTargets };
      }
    } catch (_) {
      // Fallback cleanly to equirectangular CanvasTexture in mock/limited WebGL environments
    }
  }

  ownedTargets.push(tex);
  return { envMap: tex, ownedTargets };
}

function applyLightPreset(sceneOrPreset, rendererOrOpts, maybePresetName, maybeOpts) {
  if (typeof THREE === "undefined") {
    const err = new Error("[E_LIGHT_NO_THREE] Three.js runtime is required for sc.light.applyPreset.");
    err.code = "E_LIGHT_NO_THREE";
    throw err;
  }

  let scene = sceneOrPreset;
  let renderer = rendererOrOpts;
  let presetName = maybePresetName;
  let opts = maybeOpts;

  // Support shorthand signature (presetName, opts) when called on bound sceneApi.light
  if (typeof sceneOrPreset === "string") {
    presetName = sceneOrPreset;
    opts = rendererOrOpts;
    scene = this && this.__boundScene ? this.__boundScene : null;
    renderer = this && this.__boundRenderer ? this.__boundRenderer : null;
  }

  if (!scene || typeof scene.add !== "function") {
    const err = new Error("[E_LIGHT_INVALID_INPUT] Valid THREE.Scene is required for sc.light.applyPreset(scene, renderer, presetName, opts).");
    err.code = "E_LIGHT_INVALID_INPUT";
    throw err;
  }

  const rawName = String(presetName || "keynoteStudio").trim();
  const spec = V115_LIGHTING_PRESETS[rawName];
  if (!spec) {
    const err = new Error(
      `[E_LIGHT_UNKNOWN_PRESET] Unknown lighting preset '${rawName}'. Available: ${V115_LIGHTING_PRESET_NAMES.join(", ")}.`
    );
    err.code = "E_LIGHT_UNKNOWN_PRESET";
    throw err;
  }

  const o = opts && typeof opts === "object" ? opts : {};
  const intensityScale = clampNum(Number(o.intensity !== undefined ? o.intensity : 1.0), 0.2, 1.35);
  const shadowMapSize = clampNum(Math.round(Number(o.shadowMapSize !== undefined ? o.shadowMapSize : 1024)), 256, 2048);
  const shadowBias = Number.isFinite(Number(o.shadowBias)) ? Number(o.shadowBias) : -0.0004;
  const shadowNormalBias = Number.isFinite(Number(o.shadowNormalBias)) ? Number(o.shadowNormalBias) : 0.025;
  const shadowRadius = clampNum(Number(o.shadowRadius !== undefined ? o.shadowRadius : 2.5), 0.5, 8.0);
  const castShadow = o.castShadow !== false;
  const applyFog = o.fog !== false;
  const targetExposure = clampNum(
    Number(o.exposure !== undefined ? o.exposure : spec.exposure),
    STUDIO3D_CALIBRATION.MIN_EXPOSURE,
    STUDIO3D_CALIBRATION.MAX_EXPOSURE
  );

  // Remove any previously applied sc.light rig on this scene so repeated calls remain clean
  const prevEnv = scene.environment || null;
  const prevFog = scene.fog || null;
  if (Array.isArray(scene.children)) {
    for (let i = scene.children.length - 1; i >= 0; i--) {
      const ch = scene.children[i];
      if (ch && ch.userData && ch.userData.__v115LightRig) {
        if (typeof scene.remove === "function") scene.remove(ch);
      }
    }
  }

  const group = new THREE.Group();
  group.name = "v115_light_rig_" + spec.name;
  group.userData = { __v115LightRig: true, preset: spec.name };

  const keyLight = new THREE.DirectionalLight(
    spec.keyColor,
    clampNum(spec.keyIntensity * intensityScale, 0.1, 1.35)
  );
  keyLight.name = "v115_key_light";
  keyLight.position.set(spec.keyPos[0], spec.keyPos[1], spec.keyPos[2]);
  keyLight.castShadow = castShadow;
  if (keyLight.shadow) {
    if (keyLight.shadow.mapSize && typeof keyLight.shadow.mapSize.set === "function") {
      keyLight.shadow.mapSize.set(shadowMapSize, shadowMapSize);
    }
    keyLight.shadow.bias = shadowBias;
    keyLight.shadow.normalBias = shadowNormalBias;
    keyLight.shadow.radius = shadowRadius;
    if (keyLight.shadow.camera) {
      keyLight.shadow.camera.near = 0.5;
      keyLight.shadow.camera.far = 40;
      keyLight.shadow.camera.left = -10;
      keyLight.shadow.camera.right = 10;
      keyLight.shadow.camera.top = 10;
      keyLight.shadow.camera.bottom = -10;
      if (typeof keyLight.shadow.camera.updateProjectionMatrix === "function") {
        keyLight.shadow.camera.updateProjectionMatrix();
      }
    }
  }
  group.add(keyLight);

  const fillLight = new THREE.HemisphereLight(
    spec.fillSkyColor,
    spec.fillGroundColor,
    clampNum(spec.fillIntensity * intensityScale, 0.08, 0.72)
  );
  fillLight.name = "v115_fill_light";
  group.add(fillLight);

  const rimLight = new THREE.DirectionalLight(
    spec.rimColor,
    clampNum(spec.rimIntensity * intensityScale, 0.05, 0.75)
  );
  rimLight.name = "v115_rim_light";
  rimLight.position.set(spec.rimPos[0], spec.rimPos[1], spec.rimPos[2]);
  rimLight.castShadow = false;
  group.add(rimLight);

  scene.add(group);

  // Build deterministic offline PMREM IBL environment
  const { envMap, ownedTargets } = buildProceduralStudioIblEnvMap(renderer, spec);
  if (envMap) {
    scene.environment = envMap;
  }

  let appliedFog = null;
  if (applyFog && typeof THREE.FogExp2 === "function") {
    const density = clampNum(
      Number(o.fogDensity !== undefined ? o.fogDensity : spec.fogDensity),
      0,
      0.08
    );
    if (density > 0) {
      appliedFog = new THREE.FogExp2(o.fogColor || spec.fogColor, density);
      scene.fog = appliedFog;
    }
  }

  if (renderer && typeof renderer === "object" && typeof configureRendererColorPipeline === "function") {
    configureRendererColorPipeline(renderer, { mode: "pbr", exposure: targetExposure });
  }

  let disposed = false;
  const dispose = () => {
    if (disposed) return;
    disposed = true;
    if (group.parent && typeof group.parent.remove === "function") {
      group.parent.remove(group);
    }
    if (scene.environment === envMap) {
      scene.environment = prevEnv;
    }
    if (appliedFog && scene.fog === appliedFog) {
      scene.fog = prevFog;
    }
    for (let i = 0; i < ownedTargets.length; i++) {
      try {
        if (ownedTargets[i] && typeof ownedTargets[i].dispose === "function") {
          ownedTargets[i].dispose();
        }
      } catch (_) {}
    }
    ownedTargets.length = 0;
  };

  return Object.freeze({
    preset: spec.name,
    group,
    lights: Object.freeze({ key: keyLight, fill: fillLight, rim: rimLight }),
    envMap,
    fog: appliedFog,
    exposure: targetExposure,
    envIntensity: spec.envIntensity,
    shadowConfig: Object.freeze({
      castShadow,
      mapSize: shadowMapSize,
      bias: shadowBias,
      normalBias: shadowNormalBias,
      radius: shadowRadius
    }),
    dispose,
    isDisposed: () => disposed
  });
}

function makeV115LightNamespace(boundScene, boundRenderer) {
  const ctxHolder = {
    __boundScene: boundScene || null,
    __boundRenderer: boundRenderer || null
  };
  return Object.freeze({
    applyPreset: (sceneOrPreset, rendererOrOpts, presetName, opts) =>
      applyLightPreset.call(ctxHolder, sceneOrPreset, rendererOrOpts, presetName, opts),
    listPresets: () => V115_LIGHTING_PRESET_NAMES
  });
}

const V115_LIGHT_NAMESPACE = makeV115LightNamespace(null, null);

// =======================================================
// SECONDARY MOTION & ANALYTICAL ANIMATION (`sc.anim`)
// Pure, stateless, deterministic analytical functions
// =======================================================

function animSpring(t, delay, config) {
  const tNum = Number(t);
  if (!Number.isFinite(tNum)) {
    throw new Error(`[sc.anim.spring] Time t must be finite, got ${t}.`);
  }
  let del = 0;
  let cfg = config;
  if (typeof delay === "object" && delay !== null && config === undefined) {
    cfg = delay;
    del = 0;
  } else {
    del = Number(delay || 0);
    if (!Number.isFinite(del)) del = 0;
  }

  const c = cfg && typeof cfg === "object" ? cfg : {};
  const stiffness = Number(c.stiffness !== undefined ? c.stiffness : 180);
  const damping = Number(c.damping !== undefined ? c.damping : 18);
  const mass = Number(c.mass !== undefined ? c.mass : 1.0);
  if (!Number.isFinite(stiffness) || stiffness <= 0 || !Number.isFinite(mass) || mass <= 0) {
    throw new Error(`[sc.anim.spring] stiffness and mass must be positive finite numbers.`);
  }
  const safeDamping = Math.max(0.01, Number.isFinite(damping) ? damping : 18);

  const dt = tNum - del;
  if (dt <= 0) return 0;

  const omega0 = Math.sqrt(stiffness / mass);
  const zeta = safeDamping / (2 * Math.sqrt(stiffness * mass));

  let val;
  if (zeta < 0.9999) {
    const wd = omega0 * Math.sqrt(1 - zeta * zeta);
    const env = Math.exp(-zeta * omega0 * dt);
    val = 1 - env * (Math.cos(wd * dt) + (zeta * omega0 / Math.max(1e-6, wd)) * Math.sin(wd * dt));
  } else if (zeta <= 1.0001) {
    val = 1 - Math.exp(-omega0 * dt) * (1 + omega0 * dt);
  } else {
    const sq = Math.sqrt(zeta * zeta - 1);
    const r1 = -omega0 * (zeta - sq);
    const r2 = -omega0 * (zeta + sq);
    val = 1 - (r2 * Math.exp(r1 * dt) - r1 * Math.exp(r2 * dt)) / (r2 - r1);
  }

  if (Math.abs(1 - val) < 1e-5 && dt > 0.5) return 1;
  return val;
}

function animEase(type, p) {
  const u = clampNum(Number(p) || 0, 0, 1);
  if (u <= 0) return 0;
  if (u >= 1) return 1;
  const key = String(type || "expoOut").trim();
  switch (key) {
    case "expoOut":
      return u >= 1 ? 1 : 1 - Math.pow(2, -10 * u);
    case "quintInOut":
      return u < 0.5 ? 16 * u * u * u * u * u : 1 - Math.pow(-2 * u + 2, 5) / 2;
    case "backOut": {
      const c1 = 1.70158;
      const c3 = c1 + 1;
      return 1 + c3 * Math.pow(u - 1, 3) + c1 * Math.pow(u - 1, 2);
    }
    case "anticipation": {
      if (u <= 0) return 0;
      if (u >= 1) return 1;
      // Smooth wind-up dip (-0.11 around u=0.22) followed by decisive acceleration to 1.0
      if (u < 0.28) {
        const s = u / 0.28;
        return -0.11 * Math.sin(s * Math.PI * 0.85);
      }
      const k = (u - 0.28) / 0.72;
      const endDip = -0.11 * Math.sin(0.85 * Math.PI);
      const easeK = 1 - Math.pow(1 - k, 3);
      return endDip + (1 - endDip) * easeK;
    }
    case "cinematicDrift": {
      // Silky asymmetric S-curve ideal for slow architectural pans and hero reveals
      const s = u * u * (3 - 2 * u);
      return s * 0.65 + (1 - Math.pow(1 - u, 2.4)) * 0.35;
    }
    default:
      if (typeof ease === "function") {
        return ease(key, u);
      }
      return u * u * (3 - 2 * u);
  }
}

function animWaveChain(index, count, t, opts) {
  const idx = Math.max(0, Number(index) || 0);
  const total = Math.max(1, Number(count) || 1);
  const tNum = Number(t);
  if (!Number.isFinite(tNum)) {
    throw new Error(`[sc.anim.waveChain] Time t must be finite, got ${t}.`);
  }
  const o = opts && typeof opts === "object" ? opts : {};
  const ratio = total > 1 ? clampNum(idx / (total - 1), 0, 1) : 1;
  const amplitude = Number(o.amplitude !== undefined ? o.amplitude : 0.25);
  const frequency = Number(o.frequency !== undefined ? o.frequency : 2.4);
  const phaseLag = Number(o.phaseLag !== undefined ? o.phaseLag : 0.45);
  const damping = clampNum(Number(o.damping !== undefined ? o.damping : 0.12), 0, 2.5);
  const falloff = clampNum(Number(o.stiffnessFalloff !== undefined ? o.stiffnessFalloff : 1.35), 0.3, 4.0);
  const windBias = Number(o.windBias !== undefined ? o.windBias : 0);
  const seed = o.seed !== undefined ? o.seed : 1150;

  const rng = createIsolatedPrngStream(seed, "wave_chain");
  const basePhase = rng() * Math.PI * 2;
  const env = Math.pow(Math.max(0.05, ratio), falloff) * Math.exp(-damping * ratio);
  const phase = tNum * frequency - idx * phaseLag + basePhase;
  const primary = Math.sin(phase);
  const secondary = Math.cos(phase * 1.7 + idx * 0.25) * 0.28;
  const wave = (primary + secondary) * amplitude * env;
  const angle = windBias * ratio + wave;
  const velocity = (Math.cos(phase) * frequency - Math.sin(phase * 1.7 + idx * 0.25) * frequency * 1.7 * 0.28) * amplitude * env;

  return {
    angle,
    offset: wave,
    ratio,
    velocity
  };
}

const V115_ANIM_NAMESPACE = Object.freeze({
  spring: animSpring,
  ease: animEase,
  waveChain: animWaveChain
});

// =======================================================
// DETERMINISTIC EXPORT SHUTTER MOTION BLUR MATH
// Evaluates fractional sub-frame timestamps:
//   t_sub = t + (k / samples - 0.5) * (shutterAngle / 360) / fps
// =======================================================

function computeShutterSubFrames(frame, fps, totalFrames, mbOpts) {
  const f = Number(frame);
  const safeFps = [24, 30, 60].includes(Number(fps)) ? Number(fps) : Math.max(1, Number(fps) || 30);
  const safeTotal = Math.max(1, Math.round(Number(totalFrames) || 1));
  const maxFrame = Math.max(0, safeTotal - 1);
  const clampedFrame = clampNum(Number.isFinite(f) ? f : 0, 0, maxFrame);
  const baseTime = clampedFrame / safeFps;
  const maxTime = maxFrame / safeFps;

  let enabled = false;
  let samples = 1;
  let shutterAngle = 180;

  if (typeof mbOpts === "number") {
    samples = clampNum(Math.round(mbOpts), 1, 8);
    enabled = samples > 1;
  } else if (mbOpts && typeof mbOpts === "object") {
    enabled = !!mbOpts.enabled;
    const rawSamples = mbOpts.samples !== undefined ? Number(mbOpts.samples) : (enabled ? 3 : 1);
    samples = enabled ? clampNum(Math.round(rawSamples), 1, 8) : 1;
    shutterAngle = clampNum(Number(mbOpts.shutterAngle !== undefined ? mbOpts.shutterAngle : 180), 15, 360);
    if (samples <= 1) enabled = false;
  }

  if (!enabled) {
    return Object.freeze({
      enabled: false,
      samples: 1,
      shutterAngle,
      baseTime,
      subTimes: Object.freeze([baseTime]),
      subFrames: Object.freeze([clampedFrame])
    });
  }

  const subTimes = [];
  const subFrames = [];
  const shutterWindowSec = (shutterAngle / 360) / safeFps;
  for (let k = 0; k < samples; k++) {
    const tSub = clampNum(baseTime + (k / samples - 0.5) * shutterWindowSec, 0, maxTime);
    subTimes.push(tSub);
    subFrames.push(clampNum(tSub * safeFps, 0, maxFrame));
  }

  return Object.freeze({
    enabled: true,
    samples,
    shutterAngle,
    baseTime,
    subTimes: Object.freeze(subTimes),
    subFrames: Object.freeze(subFrames)
  });
}
