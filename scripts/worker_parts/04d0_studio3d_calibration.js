// =======================================================
// STUDIO3D v3.1 CALIBRATION, COLOR PIPELINE, EXPOSURE GUARD & ANIMATION
// Single source of truth for Three.js r149 color space, toneMappingExposure,
// albedo ceiling, layer isolation tracking, and exposure diagnostics.
// =======================================================

const STUDIO3D_CALIBRATION = Object.freeze({
  MAX_ALBEDO_LUMA: 0.88,
  MAX_PAPER_HEX: "#F2EFE6",
  MIN_MATTE_ROUGHNESS: 0.75,
  PBR_ENV_INTENSITY: 0.45,
  PBR_DEFAULT_EXPOSURE: 0.96,
  TOON_DEFAULT_EXPOSURE: 1.0,
  MIN_EXPOSURE: 0.55,
  MAX_EXPOSURE: 1.15,
  BLOOM_MIN_THRESHOLD: 0.88,
  BLOOM_MAX_STRENGTH: 0.35
});

const __studio3dWarnCache = new Set();

function studio3DWarn(code, message) {
  const key = code + ":" + message;
  if (__studio3dWarnCache.has(key)) return;
  if (__studio3dWarnCache.size > 200) __studio3dWarnCache.clear();
  __studio3dWarnCache.add(key);
  if (typeof console !== "undefined" && typeof console.warn === "function") {
    console.warn("[studio3D:" + code + "] " + message);
  }
}

// Layer isolation tracker reset each frame (Iron Rule #2)
const __studioLayerState = {
  stage: "bg", // 'bg' | 'world3d' | 'hud' | 'captions'
  hudDrawn: false,
  fxAfterHudWarned: false,
  reset() {
    this.stage = "bg";
    this.hudDrawn = false;
    this.fxAfterHudWarned = false;
  },
  markWorld3D() {
    this.stage = "world3d";
  },
  markHud() {
    this.stage = "hud";
    this.hudDrawn = true;
  },
  markCaptions() {
    this.stage = "captions";
  },
  assertFxAllowed(apiName) {
    if (this.hudDrawn) {
      if (!this.fxAfterHudWarned && typeof console !== "undefined" && typeof console.error === "function") {
        this.fxAfterHudWarned = true;
        console.error(
          "[studio3D:E201] Layer isolation violation: " + apiName +
          " called AFTER 2D HUD was drawn. Apply FX/grade before HUD or use world-only post preset."
        );
      }
      return false;
    }
    return true;
  }
};

// Parse loose CSS/hex/number/THREE.Color inputs safely into [r,g,b] in 0..1 sRGB
function parseLooseColorRgb(input, fallbackHex) {
  const fb = fallbackHex || "#CCCCCC";
  if (input && typeof input === "object" && typeof input.r === "number" && typeof input.g === "number" && typeof input.b === "number") {
    return [clampNum(input.r, 0, 1), clampNum(input.g, 0, 1), clampNum(input.b, 0, 1)];
  }
  if (typeof input === "number" && Number.isFinite(input)) {
    const n = (input >>> 0) & 0xffffff;
    return [((n >> 16) & 255) / 255, ((n >> 8) & 255) / 255, (n & 255) / 255];
  }
  const str = String(input !== undefined && input !== null ? input : fb).trim();
  const hexMatch = str.match(/^#([0-9a-f]{3}|[0-9a-f]{6})$/i);
  if (hexMatch) {
    let h = hexMatch[1];
    if (h.length === 3) h = h[0] + h[0] + h[1] + h[1] + h[2] + h[2];
    return [
      parseInt(h.slice(0, 2), 16) / 255,
      parseInt(h.slice(2, 4), 16) / 255,
      parseInt(h.slice(4, 6), 16) / 255
    ];
  }
  const rgbMatch = str.match(/^rgba?\(\s*([\d.]+)\s*,\s*([\d.]+)\s*,\s*([\d.]+)/i);
  if (rgbMatch) {
    return [
      clampNum(Number(rgbMatch[1]) / 255, 0, 1),
      clampNum(Number(rgbMatch[2]) / 255, 0, 1),
      clampNum(Number(rgbMatch[3]) / 255, 0, 1)
    ];
  }
  if (typeof THREE !== "undefined" && typeof THREE.Color === "function") {
    try {
      const c = new THREE.Color(str);
      return [clampNum(c.r, 0, 1), clampNum(c.g, 0, 1), clampNum(c.b, 0, 1)];
    } catch (_) {}
  }
  if (str !== fb) return parseLooseColorRgb(fb, "#CCCCCC");
  return [0.8, 0.8, 0.8];
}

function rgbToHexString(r, g, b) {
  const toHex = (v) => Math.round(clampNum(v, 0, 1) * 255).toString(16).padStart(2, "0");
  return "#" + toHex(r) + toHex(g) + toHex(b);
}

function computeRec709Luma(r, g, b) {
  return 0.2126 * r + 0.7152 * g + 0.0722 * b;
}

// Albedo ceiling clamp (luma <= 0.88) to prevent PBR/toon specular white clipping
function clampAlbedoHex(colorInput, opts) {
  const o = opts || {};
  const rgb = parseLooseColorRgb(colorInput, o.fallback || "#D8D4CC");
  if (o.allowBright) return rgbToHexString(rgb[0], rgb[1], rgb[2]);
  const luma = computeRec709Luma(rgb[0], rgb[1], rgb[2]);
  const maxLuma = o.maxLuma !== undefined ? o.maxLuma : STUDIO3D_CALIBRATION.MAX_ALBEDO_LUMA;
  if (luma <= maxLuma) return rgbToHexString(rgb[0], rgb[1], rgb[2]);
  const scale = maxLuma / Math.max(0.0001, luma);
  return rgbToHexString(rgb[0] * scale, rgb[1] * scale, rgb[2] * scale);
}

// Three.js r172+ color/linear texture colorSpace helpers with legacy r149 `.encoding` mirror
function applyColorTexEncoding(tex) {
  if (!tex || typeof THREE === "undefined") return tex;
  if (typeof THREE.SRGBColorSpace !== "undefined") {
    tex.colorSpace = THREE.SRGBColorSpace;
  }
  if (typeof THREE.sRGBEncoding !== "undefined") {
    tex.encoding = THREE.sRGBEncoding;
  }
  return tex;
}

function applyLinearTexEncoding(tex) {
  if (!tex || typeof THREE === "undefined") return tex;
  if (typeof THREE.NoColorSpace !== "undefined") {
    tex.colorSpace = THREE.NoColorSpace;
  }
  if (typeof THREE.LinearEncoding !== "undefined") {
    tex.encoding = THREE.LinearEncoding;
  }
  return tex;
}

// Single authoritative setter for renderer colorSpace, tone mapping & exposure (Three.js r172+ & legacy safe)
function configureRendererColorPipeline(renderer, opts) {
  if (!renderer || typeof THREE === "undefined") return;
  const o = opts || {};
  const mode = String(o.mode || "pbr").toLowerCase();
  const tmOpt = o.toneMapping ? String(o.toneMapping).toLowerCase() : "";

  if ("outputColorSpace" in renderer && typeof THREE.SRGBColorSpace !== "undefined") {
    renderer.outputColorSpace = THREE.SRGBColorSpace;
  }
  if ("outputEncoding" in renderer && typeof THREE.sRGBEncoding !== "undefined") {
    renderer.outputEncoding = THREE.sRGBEncoding;
  }

  if (mode === "toon" || tmOpt === "none") {
    if (typeof THREE.NoToneMapping !== "undefined") {
      renderer.toneMapping = THREE.NoToneMapping;
    }
    const exp = clampNum(
      o.exposure !== undefined ? Number(o.exposure) : STUDIO3D_CALIBRATION.TOON_DEFAULT_EXPOSURE,
      STUDIO3D_CALIBRATION.MIN_EXPOSURE,
      1.05
    );
    renderer.toneMappingExposure = exp;
  } else if (mode === "cinema" || tmOpt === "agx") {
    if (typeof THREE.AgXToneMapping !== "undefined") {
      renderer.toneMapping = THREE.AgXToneMapping;
    } else if (typeof THREE.ACESFilmicToneMapping !== "undefined") {
      renderer.toneMapping = THREE.ACESFilmicToneMapping;
    }
    const exp = clampNum(
      o.exposure !== undefined ? Number(o.exposure) : 1.0,
      STUDIO3D_CALIBRATION.MIN_EXPOSURE,
      1.35
    );
    renderer.toneMappingExposure = exp;
  } else if (tmOpt === "aces" || tmOpt === "acesfilmic") {
    if (typeof THREE.ACESFilmicToneMapping !== "undefined") {
      renderer.toneMapping = THREE.ACESFilmicToneMapping;
    }
    const exp = clampNum(
      o.exposure !== undefined ? Number(o.exposure) : STUDIO3D_CALIBRATION.PBR_DEFAULT_EXPOSURE,
      STUDIO3D_CALIBRATION.MIN_EXPOSURE,
      STUDIO3D_CALIBRATION.MAX_EXPOSURE
    );
    renderer.toneMappingExposure = exp;
  } else {
    if (typeof THREE.NeutralToneMapping !== "undefined") {
      renderer.toneMapping = THREE.NeutralToneMapping;
    } else if (typeof THREE.ACESFilmicToneMapping !== "undefined") {
      renderer.toneMapping = THREE.ACESFilmicToneMapping;
    }
    const exp = clampNum(
      o.exposure !== undefined ? Number(o.exposure) : STUDIO3D_CALIBRATION.PBR_DEFAULT_EXPOSURE,
      STUDIO3D_CALIBRATION.MIN_EXPOSURE,
      STUDIO3D_CALIBRATION.MAX_EXPOSURE
    );
    renderer.toneMappingExposure = exp;
  }
}

// Centralized Three.js r149 -> r172+ Compatibility Adapter
const STUDIO3D_R172_COMPAT = Object.freeze({
  getRevision() {
    return typeof THREE !== "undefined" && THREE && THREE.REVISION ? String(THREE.REVISION) : "0";
  },
  isR170Plus() {
    const rev = parseInt(this.getRevision(), 10);
    return Number.isFinite(rev) && rev >= 170;
  },
  applyColorTexEncoding,
  applyLinearTexEncoding,
  configureRendererColorPipeline,
  // Calibrates legacy schemaVersion < 120 point/spot lights under r172 physical lighting units
  calibrateLightForSchema(light, schemaVersion, opts) {
    if (!light || typeof THREE === "undefined") return light;
    const sv = Number(schemaVersion || 115);
    const o = opts || {};
    if (sv >= 120) {
      return light;
    }
    if ((light.isPointLight || light.isSpotLight) && !o.physicalUnits && this.isR170Plus()) {
      // Three.js r155+ removed useLegacyLights; legacy scripts authored for r149 expect decay=0 unless specified
      if (o.decay === undefined && light.decay === 2) {
        light.decay = 0;
      }
    }
    return light;
  }
});

// Scene albedo & emissive audit on scene render (warns [studio3D:W101], never throws)
function auditSceneMaterials(scene) {
  if (!scene || typeof scene.traverse !== "function") return 0;
  let warnCount = 0;
  scene.traverse((obj) => {
    if (!obj || !obj.isMesh || !obj.material) return;
    if (obj.userData && (obj.userData.allowBright || obj.userData.isFacePatch || obj.userData.isOutline || obj.userData.isSky)) return;
    const mats = Array.isArray(obj.material) ? obj.material : [obj.material];
    for (let i = 0; i < mats.length; i++) {
      const m = mats[i];
      if (!m || m.isShaderMaterial || m.isMeshBasicMaterial) continue;
      if (m.userData && m.userData.allowBright) continue;
      if (m.color && !m.map) {
        const luma = computeRec709Luma(m.color.r, m.color.g, m.color.b);
        if (luma > 0.90) {
          warnCount++;
          studio3DWarn("W101", "Material albedo exceeds 0.88 ceiling (luma=" + luma.toFixed(2) + "). Clamp to <= #F2EFE6 or set userData.allowBright=true.");
        }
      }
      if (m.emissiveIntensity !== undefined && m.emissiveIntensity > 1.8) {
        warnCount++;
        studio3DWarn("W102", "Material emissiveIntensity=" + m.emissiveIntensity.toFixed(2) + " may cause highlight clipping.");
      }
    }
  });
  return warnCount;
}

// Deterministic exposure diagnostics: works on Canvas, OffscreenCanvas, ImageData, or {data, width, height}
function computeExposureReport(canvasOrImageData, regionOpts) {
  let data = null;
  let width = 0;
  let height = 0;

  if (!canvasOrImageData) {
    return { clipPct: 0, nearWhitePct: 0, meanLuma: 0, satMean: 0, pixelCount: 0 };
  }

  if (canvasOrImageData.data && canvasOrImageData.width && canvasOrImageData.height) {
    data = canvasOrImageData.data;
    width = canvasOrImageData.width | 0;
    height = canvasOrImageData.height | 0;
  } else if (typeof canvasOrImageData.getImageData === "function") {
    const rw = (canvasOrImageData.canvas && canvasOrImageData.canvas.width) || (typeof regionOpts === "number" ? regionOpts : 0);
    const rh = (canvasOrImageData.canvas && canvasOrImageData.canvas.height) || (typeof arguments[2] === "number" ? arguments[2] : rw);
    if (rw > 0 && rh > 0) {
      const img = canvasOrImageData.getImageData(0, 0, rw, rh);
      data = img.data;
      width = img.width | 0;
      height = img.height | 0;
    }
  } else if (typeof canvasOrImageData.getContext === "function") {
    width = canvasOrImageData.width | 0;
    height = canvasOrImageData.height | 0;
    const c2d = canvasOrImageData.getContext("2d");
    if (c2d && width > 0 && height > 0) {
      data = c2d.getImageData(0, 0, width, height).data;
    } else if (width > 0 && height > 0) {
      // WebGL canvas fallback via temporary 2D readback
      const tmp = makeCanvas(width, height);
      const tCtx = tmp.getContext("2d");
      tCtx.drawImage(canvasOrImageData, 0, 0, width, height);
      data = tCtx.getImageData(0, 0, width, height).data;
    }
  }

  if (!data || width <= 0 || height <= 0) {
    return { clipPct: 0, nearWhitePct: 0, meanLuma: 0, satMean: 0, pixelCount: 0 };
  }

  const ro = regionOpts || {};
  const x0 = clampNum(Math.floor((ro.x0 !== undefined ? ro.x0 : 0) * width), 0, width - 1);
  const y0 = clampNum(Math.floor((ro.y0 !== undefined ? ro.y0 : 0) * height), 0, height - 1);
  const x1 = clampNum(Math.ceil((ro.x1 !== undefined ? ro.x1 : 1) * width), x0 + 1, width);
  const y1 = clampNum(Math.ceil((ro.y1 !== undefined ? ro.y1 : 1) * height), y0 + 1, height);
  const step = Math.max(1, ro.step | 0 || 1);

  let clipCount = 0;
  let nearWhiteCount = 0;
  let lumaSum = 0;
  let satSum = 0;
  let count = 0;

  for (let y = y0; y < y1; y += step) {
    for (let x = x0; x < x1; x += step) {
      const idx = (y * width + x) * 4;
      const a = data[idx + 3];
      if (ro.ignoreTransparent && a < 16) continue;
      const r = data[idx] / 255;
      const g = data[idx + 1] / 255;
      const b = data[idx + 2] / 255;
      const luma = 0.2126 * r + 0.7152 * g + 0.0722 * b;
      const mx = Math.max(r, g, b);
      const mn = Math.min(r, g, b);
      const sat = mx > 1e-4 ? (mx - mn) / mx : 0;

      if (luma >= 0.98) clipCount++;
      if (luma >= 0.92) nearWhiteCount++;
      lumaSum += luma;
      satSum += sat;
      count++;
    }
  }

  if (count === 0) {
    return { clipPct: 0, nearWhitePct: 0, meanLuma: 0, satMean: 0, pixelCount: 0 };
  }

  return {
    clipPct: Number(((clipCount / count) * 100).toFixed(3)),
    nearWhitePct: Number(((nearWhiteCount / count) * 100).toFixed(3)),
    meanLuma: Number((lumaSum / count).toFixed(4)),
    satMean: Number((satSum / count).toFixed(4)),
    pixelCount: count
  };
}

// Deterministic [P1] Auto-Exposure Guard controller (opt-out via studio3D.safe.disable())
const __studioSafeState = {
  enabled: true,
  lastCalibration: null
};

const STUDIO3D_SAFE_API = Object.freeze({
  enable() { __studioSafeState.enabled = true; },
  disable() { __studioSafeState.enabled = false; },
  isEnabled() { return __studioSafeState.enabled; },
  getLastCalibration() { return __studioSafeState.lastCalibration; },
  clampColor: clampAlbedoHex,
  // Calibrates exposure & envMapIntensity deterministically (max 3 iterations, <=12% exp & <=30% env drop)
  calibrateFromReport(report, baseExposure, baseEnvIntensity) {
    const bExp = baseExposure !== undefined ? Number(baseExposure) : STUDIO3D_CALIBRATION.TOON_DEFAULT_EXPOSURE;
    const bEnv = baseEnvIntensity !== undefined ? Number(baseEnvIntensity) : STUDIO3D_CALIBRATION.PBR_ENV_INTENSITY;
    let exposure = bExp;
    let envIntensity = bEnv;
    if (!__studioSafeState.enabled || !report) {
      return { exposure, envIntensity, adjusted: false, iterations: 0 };
    }
    const minExp = bExp * 0.88;
    const minEnv = bEnv * 0.70;
    let adjusted = false;
    let iterations = 0;
    let clip = report.clipPct || 0;
    let mean = report.meanLuma || 0;
    while (iterations < 3 && (clip > 1.5 || mean > 0.68)) {
      iterations++;
      exposure = Math.max(minExp, exposure * 0.955);
      envIntensity = Math.max(minEnv, envIntensity * 0.88);
      clip *= 0.62;
      mean *= 0.93;
      adjusted = true;
    }
    const res = {
      exposure: Number(exposure.toFixed(4)),
      envIntensity: Number(envIntensity.toFixed(4)),
      adjusted,
      iterations
    };
    __studioSafeState.lastCalibration = res;
    return res;
  }
});

// Pure-function animation helpers required by Phase 4 (`studio3D.anim`)
const STUDIO3D_ANIM_API = Object.freeze({
  easeOutBack(x, overshoot) {
    const u = clampNum(Number(x) || 0, 0, 1);
    const c1 = overshoot !== undefined ? Number(overshoot) : 1.70158;
    const c3 = c1 + 1;
    return 1 + c3 * Math.pow(u - 1, 3) + c1 * Math.pow(u - 1, 2);
  },
  springDamped(tSec, opts) {
    const o = opts || {};
    const t = Math.max(0, Number(tSec) || 0);
    const omega = Number(o.omega !== undefined ? o.omega : 14);
    const zeta = clampNum(Number(o.damping !== undefined ? o.damping : 0.42), 0.05, 1.5);
    const from = Number(o.from !== undefined ? o.from : 0);
    const to = Number(o.to !== undefined ? o.to : 1);
    let val;
    if (zeta < 1) {
      const wd = omega * Math.sqrt(1 - zeta * zeta);
      const decay = Math.exp(-zeta * omega * t);
      val = 1 - decay * (Math.cos(wd * t) + (zeta * omega / Math.max(1e-4, wd)) * Math.sin(wd * t));
    } else {
      val = 1 - Math.exp(-omega * t) * (1 + omega * t);
    }
    return from + (to - from) * val;
  },
  // Volume-preserving squash & stretch: supports (amount) or (phaseU, amplitude)
  squashStretch(amountOrU, optionalAmp) {
    let rawAmount;
    if (optionalAmp !== undefined) {
      const u = clampNum(Number(amountOrU) || 0, 0, 1);
      const amp = Number(optionalAmp) || 0;
      rawAmount = Math.sin(u * Math.PI) * amp;
    } else {
      rawAmount = Number(amountOrU) || 0;
    }
    const a = clampNum(rawAmount, -0.55, 0.75);
    const sy = Math.max(0.45, 1 + a);
    const sxz = 1 / Math.sqrt(sy);
    return { x: sxz, y: sy, z: sxz, sx: sxz, sy, sz: sxz };
  }
});

const STUDIO3D_DEBUG_API = Object.freeze({
  exposureReport: computeExposureReport,
  auditSceneMaterials,
  calibration: STUDIO3D_CALIBRATION
});
