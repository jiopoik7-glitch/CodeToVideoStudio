// =======================================================
// CODETOVIDEO STUDIO v12.0 (PHASE 1) — PERSISTENT SCENE GRAPH
// LIFECYCLE FSM, CAPABILITY PROBE, QUALITY TIERS & GPU OWNERSHIP
// Schema Version 120 (Legacy schemaVersion 1..115 untouched)
// =======================================================

const V12_SCHEMA_VERSION = 120;
const V12_BRIDGE_PROTOCOL_VERSION = 120;

const V12_LIFECYCLE_STATES = Object.freeze({
  UNINITIALIZED: "UNINITIALIZED",
  INITIALIZING: "INITIALIZING",
  READY: "READY",
  CONTEXT_LOST: "CONTEXT_LOST",
  RESTORING: "RESTORING",
  FAILED: "FAILED",
  DISPOSED: "DISPOSED"
});

const V12_VALID_TRANSITIONS = Object.freeze({
  UNINITIALIZED: ["INITIALIZING", "FAILED", "DISPOSED"],
  INITIALIZING: ["READY", "FAILED", "CONTEXT_LOST", "DISPOSED"],
  READY: ["CONTEXT_LOST", "FAILED", "DISPOSED", "INITIALIZING"],
  CONTEXT_LOST: ["RESTORING", "FAILED", "DISPOSED"],
  RESTORING: ["READY", "FAILED", "CONTEXT_LOST", "DISPOSED"],
  FAILED: ["INITIALIZING", "RESTORING", "DISPOSED"],
  DISPOSED: ["INITIALIZING", "DISPOSED"]
});

const V12_RENDER_MODES = Object.freeze({
  VIEWPORT_PREVIEW: "VIEWPORT_PREVIEW",
  CINEMA_EXPORT: "CINEMA_EXPORT"
});

const V12_QUALITY_TIERS = Object.freeze({
  MOBILE_LOW: Object.freeze({
    id: "MOBILE_LOW",
    previewResolutionScale: 0.5,
    shadowMapSize: 512,
    maxLights: 3,
    maxTemporalSamples: 1,
    secondaryPassScale: 0.5,
    bloomEnabled: false,
    anisotropy: 2
  }),
  MOBILE_BALANCED: Object.freeze({
    id: "MOBILE_BALANCED",
    previewResolutionScale: 0.6,
    shadowMapSize: 1024,
    maxLights: 5,
    maxTemporalSamples: 4,
    secondaryPassScale: 0.5,
    bloomEnabled: true,
    anisotropy: 4
  }),
  MOBILE_HIGH: Object.freeze({
    id: "MOBILE_HIGH",
    previewResolutionScale: 0.7,
    shadowMapSize: 2048,
    maxLights: 8,
    maxTemporalSamples: 8,
    secondaryPassScale: 0.75,
    bloomEnabled: true,
    anisotropy: 8
  }),
  CINEMA_ULTRA: Object.freeze({
    id: "CINEMA_ULTRA",
    previewResolutionScale: 0.75,
    shadowMapSize: 2048,
    maxLights: 12,
    maxTemporalSamples: 8,
    secondaryPassScale: 1.0,
    bloomEnabled: true,
    anisotropy: 16
  })
});

function v12Throw(code, message) {
  const err = new Error("[" + code + "] " + message);
  err.code = code;
  throw err;
}

// Probe real framebuffer completeness on a WebGL2 context for a given internalFormat/format/type
function probeFboCompleteness(gl, internalFormat, format, type, attachment) {
  if (!gl || typeof gl.createFramebuffer !== "function" || typeof gl.createTexture !== "function") {
    return false;
  }
  let fbo = null;
  let tex = null;
  const prevFbo = typeof gl.getParameter === "function" && gl.FRAMEBUFFER_BINDING !== undefined
    ? gl.getParameter(gl.FRAMEBUFFER_BINDING)
    : null;
  try {
    const texTarget = gl.TEXTURE_2D || 0x0de1;
    const fboTarget = gl.FRAMEBUFFER || 0x8d40;
    const completeCode = gl.FRAMEBUFFER_COMPLETE || 0x8cd5;
    tex = gl.createTexture();
    fbo = gl.createFramebuffer();
    if (!tex || !fbo) return false;

    gl.bindTexture(texTarget, tex);
    if (typeof gl.texParameteri === "function") {
      gl.texParameteri(texTarget, gl.TEXTURE_MIN_FILTER || 0x2801, gl.NEAREST || 0x2600);
      gl.texParameteri(texTarget, gl.TEXTURE_MAG_FILTER || 0x2800, gl.NEAREST || 0x2600);
      gl.texParameteri(texTarget, gl.TEXTURE_WRAP_S || 0x2802, gl.CLAMP_TO_EDGE || 0x812f);
      gl.texParameteri(texTarget, gl.TEXTURE_WRAP_T || 0x2803, gl.CLAMP_TO_EDGE || 0x812f);
    }
    gl.texImage2D(texTarget, 0, internalFormat, 4, 4, 0, format, type, null);
    gl.bindFramebuffer(fboTarget, fbo);
    gl.framebufferTexture2D(fboTarget, attachment, texTarget, tex, 0);
    const status = typeof gl.checkFramebufferStatus === "function"
      ? gl.checkFramebufferStatus(fboTarget)
      : 0;
    return status === completeCode;
  } catch (_) {
    return false;
  } finally {
    try {
      if (typeof gl.bindFramebuffer === "function") {
        gl.bindFramebuffer(gl.FRAMEBUFFER || 0x8d40, prevFbo || null);
      }
      if (fbo && typeof gl.deleteFramebuffer === "function") gl.deleteFramebuffer(fbo);
      if (tex && typeof gl.deleteTexture === "function") gl.deleteTexture(tex);
    } catch (_) {}
  }
}

function detectV12RendererCapabilities(rendererOrGl) {
  let gl = null;
  if (rendererOrGl) {
    if (typeof rendererOrGl.getContext === "function") {
      try { gl = rendererOrGl.getContext(); } catch (_) { gl = null; }
    } else if (typeof rendererOrGl.getParameter === "function") {
      gl = rendererOrGl;
    }
  }

  if (!gl) {
    return {
      webglVersion: 0,
      extensions: {
        extColorBufferFloat: false,
        extColorBufferHalfFloat: false,
        oesTextureFloatLinear: false,
        oesTextureHalfFloatLinear: false,
        anisotropy: false,
        astc: false,
        etc2: false
      },
      limits: {
        maxTextureSize: 0,
        maxRenderbufferSize: 0,
        maxColorAttachments: 0,
        maxDrawBuffers: 0,
        maxSamples: 0
      },
      renderTargets: {
        rgba16fComplete: false,
        rgba32fComplete: false,
        depthTextureComplete: false
      },
      qualityTier: "MOBILE_LOW",
      rendererString: "Unavailable"
    };
  }

  const safeParam = (code, fallback) => {
    try {
      if (code === undefined || typeof gl.getParameter !== "function") return fallback;
      const v = gl.getParameter(code);
      return v !== undefined && v !== null ? v : fallback;
    } catch (_) {
      return fallback;
    }
  };
  const hasExt = (name) => {
    try {
      return typeof gl.getExtension === "function" && gl.getExtension(name) !== null;
    } catch (_) {
      return false;
    }
  };

  const versionStr = String(safeParam(gl.VERSION || 0x1f02, ""));
  const rendererStr = String(safeParam(gl.RENDERER || 0x1f01, "WebGL"));
  const isWebGL2 =
    versionStr.toLowerCase().includes("webgl 2") ||
    typeof gl.texImage3D === "function" ||
    (typeof WebGL2RenderingContext !== "undefined" && gl instanceof WebGL2RenderingContext);

  const webglVersion = isWebGL2 ? 2 : 1;

  const extColorBufferFloat = hasExt("EXT_color_buffer_float");
  const extColorBufferHalfFloat = hasExt("EXT_color_buffer_half_float") || extColorBufferFloat;
  const oesTextureFloatLinear = hasExt("OES_texture_float_linear");
  const oesTextureHalfFloatLinear = hasExt("OES_texture_half_float_linear") || isWebGL2;
  const anisotropy = hasExt("EXT_texture_filter_anisotropic") || hasExt("WEBKIT_EXT_texture_filter_anisotropic");
  const astc = hasExt("WEBGL_compressed_texture_astc");
  const etc2 = hasExt("WEBGL_compressed_texture_etc");

  const maxTextureSize = Number(safeParam(gl.MAX_TEXTURE_SIZE || 0x0d33, 2048)) || 2048;
  const maxRenderbufferSize = Number(safeParam(gl.MAX_RENDERBUFFER_SIZE || 0x84e8, maxTextureSize)) || maxTextureSize;
  const maxColorAttachments = isWebGL2
    ? (Number(safeParam(gl.MAX_COLOR_ATTACHMENTS || 0x8cdf, 4)) || 4)
    : 1;
  const maxDrawBuffers = isWebGL2
    ? (Number(safeParam(gl.MAX_DRAW_BUFFERS || 0x8824, 4)) || 4)
    : 1;
  const maxSamples = isWebGL2
    ? (Number(safeParam(gl.MAX_SAMPLES || 0x8d57, 4)) || 0)
    : 0;

  const RGBA = gl.RGBA || 0x1908;
  const RGBA16F = gl.RGBA16F || 0x881a;
  const RGBA32F = gl.RGBA32F || 0x8814;
  const HALF_FLOAT = gl.HALF_FLOAT || 0x140b;
  const FLOAT = gl.FLOAT || 0x1406;
  const COLOR_ATTACHMENT0 = gl.COLOR_ATTACHMENT0 || 0x8ce0;
  const DEPTH_COMPONENT24 = gl.DEPTH_COMPONENT24 || 0x81a6;
  const DEPTH_COMPONENT = gl.DEPTH_COMPONENT || 0x1902;
  const UNSIGNED_INT = gl.UNSIGNED_INT || 0x1405;
  const DEPTH_ATTACHMENT = gl.DEPTH_ATTACHMENT || 0x8d00;

  const rgba16fComplete = isWebGL2 && extColorBufferHalfFloat
    ? probeFboCompleteness(gl, RGBA16F, RGBA, HALF_FLOAT, COLOR_ATTACHMENT0)
    : false;
  const rgba32fComplete = isWebGL2 && extColorBufferFloat
    ? probeFboCompleteness(gl, RGBA32F, RGBA, FLOAT, COLOR_ATTACHMENT0)
    : false;
  const depthTextureComplete = isWebGL2
    ? probeFboCompleteness(gl, DEPTH_COMPONENT24, DEPTH_COMPONENT, UNSIGNED_INT, DEPTH_ATTACHMENT)
    : hasExt("WEBGL_depth_texture");

  const isSoftware = /swiftshader|llvmpipe|software|angle.*basic/i.test(rendererStr);

  // Capability-driven quality tier (no hardcoded vendor/device-model branching)
  let qualityTier = "MOBILE_LOW";
  if (isWebGL2 && !isSoftware) {
    if (rgba32fComplete && maxTextureSize >= 8192 && maxColorAttachments >= 8 && maxSamples >= 4) {
      qualityTier = "CINEMA_ULTRA";
    } else if (rgba16fComplete && maxTextureSize >= 4096 && maxColorAttachments >= 4) {
      qualityTier = "MOBILE_HIGH";
    } else if (maxTextureSize >= 2048) {
      qualityTier = "MOBILE_BALANCED";
    }
  } else if (isWebGL2 && isSoftware) {
    qualityTier = rgba16fComplete ? "MOBILE_BALANCED" : "MOBILE_LOW";
  }

  return {
    webglVersion,
    extensions: {
      extColorBufferFloat,
      extColorBufferHalfFloat,
      oesTextureFloatLinear,
      oesTextureHalfFloatLinear,
      anisotropy,
      astc,
      etc2
    },
    limits: {
      maxTextureSize,
      maxRenderbufferSize,
      maxColorAttachments,
      maxDrawBuffers,
      maxSamples
    },
    renderTargets: {
      rgba16fComplete,
      rgba32fComplete,
      depthTextureComplete
    },
    qualityTier,
    rendererString: rendererStr
  };
}

// Project-scoped GPU Resource Ownership Registry with explicit memory estimation & idempotent disposal
function createV12ResourceRegistry(projectId, contextGeneration) {
  const buckets = {
    geometry: new Set(),
    material: new Set(),
    texture: new Set(),
    renderTarget: new Set(),
    depthTexture: new Set(),
    shaderMaterial: new Set(),
    pmrem: new Set(),
    instancedBuffer: new Set(),
    postResource: new Set(),
    custom: new Set()
  };
  const disposedSet = new WeakSet();
  let disposedFlag = false;
  let totalDisposedCount = 0;

  function inferKind(res, explicitKind) {
    if (explicitKind && buckets[explicitKind]) return explicitKind;
    if (!res || typeof res !== "object") return "custom";
    if (res.isWebGLRenderTarget) return "renderTarget";
    if (res.isDepthTexture) return "depthTexture";
    if (res.isTexture) return "texture";
    if (res.isBufferGeometry) return "geometry";
    if (res.isShaderMaterial) return "shaderMaterial";
    if (res.isMaterial) return "material";
    if (res.isInstancedBufferAttribute || res.isInstancedMesh) return "instancedBuffer";
    return "custom";
  }

  function track(resource, explicitKind) {
    if (!resource || (typeof resource !== "object" && typeof resource !== "function")) return resource;
    if (disposedFlag) return resource;
    const kind = inferKind(resource, explicitKind);
    buckets[kind].add(resource);
    return resource;
  }

  function trackSceneTree(root) {
    if (!root || typeof root.traverse !== "function") return;
    root.traverse((obj) => {
      if (!obj) return;
      if (obj.geometry) track(obj.geometry, "geometry");
      if (obj.isInstancedMesh && obj.instanceMatrix) track(obj.instanceMatrix, "instancedBuffer");
      if (obj.material) {
        const mats = Array.isArray(obj.material) ? obj.material : [obj.material];
        for (let i = 0; i < mats.length; i++) {
          const m = mats[i];
          if (!m) continue;
          track(m, m.isShaderMaterial ? "shaderMaterial" : "material");
          const texKeys = [
            "map", "alphaMap", "aoMap", "bumpMap", "displacementMap",
            "emissiveMap", "envMap", "lightMap", "metalnessMap", "normalMap",
            "roughnessMap", "clearcoatMap", "clearcoatNormalMap", "clearcoatRoughnessMap",
            "sheenColorMap", "sheenRoughnessMap", "specularMap", "transmissionMap", "thicknessMap"
          ];
          for (let k = 0; k < texKeys.length; k++) {
            if (m[texKeys[k]] && m[texKeys[k]].isTexture) {
              track(m[texKeys[k]], "texture");
            }
          }
        }
      }
    });
  }

  function estimateGpuMemoryBytes() {
    let bytes = 0;
    buckets.geometry.forEach((g) => {
      if (!g || !g.attributes) return;
      const keys = Object.keys(g.attributes);
      for (let i = 0; i < keys.length; i++) {
        const attr = g.attributes[keys[i]];
        if (attr && attr.array && attr.array.byteLength) bytes += attr.array.byteLength;
      }
      if (g.index && g.index.array && g.index.array.byteLength) bytes += g.index.array.byteLength;
    });
    buckets.texture.forEach((t) => {
      if (!t || !t.image) return;
      const w = Number(t.image.width || 0);
      const h = Number(t.image.height || 0);
      if (w > 0 && h > 0) bytes += w * h * 4;
    });
    buckets.renderTarget.forEach((rt) => {
      if (!rt) return;
      const w = Number(rt.width || 0);
      const h = Number(rt.height || 0);
      const bpp = (rt.texture && typeof THREE !== "undefined" && rt.texture.type === THREE.FloatType)
        ? 16
        : (rt.texture && typeof THREE !== "undefined" && rt.texture.type === THREE.HalfFloatType)
          ? 8
          : 4;
      if (w > 0 && h > 0) bytes += w * h * bpp;
    });
    return bytes;
  }

  function getCounts() {
    let totalActive = 0;
    const byKind = {};
    const keys = Object.keys(buckets);
    for (let i = 0; i < keys.length; i++) {
      const k = keys[i];
      byKind[k] = buckets[k].size;
      totalActive += buckets[k].size;
    }
    return {
      projectId,
      contextGeneration,
      disposed: disposedFlag,
      totalActive,
      totalDisposed: totalDisposedCount,
      byKind,
      gpuMemoryEstimateBytes: estimateGpuMemoryBytes()
    };
  }

  function disposeSingle(res) {
    if (!res || typeof res !== "object") return false;
    if (disposedSet.has(res)) return false;
    disposedSet.add(res);
    try {
      if (typeof res.dispose === "function") {
        res.dispose();
        return true;
      }
    } catch (_) {}
    return false;
  }

  function dispose() {
    if (disposedFlag) return { alreadyDisposed: true, disposedNow: 0, totalDisposed: totalDisposedCount };
    disposedFlag = true;
    let disposedNow = 0;
    // Dispose order: post/RTs -> PMREM -> textures -> materials/shaders -> geometries -> custom
    const order = [
      "postResource",
      "renderTarget",
      "depthTexture",
      "pmrem",
      "texture",
      "shaderMaterial",
      "material",
      "geometry",
      "instancedBuffer",
      "custom"
    ];
    for (let o = 0; o < order.length; o++) {
      const set = buckets[order[o]];
      set.forEach((res) => {
        if (disposeSingle(res)) {
          disposedNow++;
          totalDisposedCount++;
        }
      });
      set.clear();
    }
    return { alreadyDisposed: false, disposedNow, totalDisposed: totalDisposedCount };
  }

  function isTracked(resource) {
    if (!resource || typeof resource !== "object") return false;
    const keys = Object.keys(buckets);
    for (let i = 0; i < keys.length; i++) {
      if (buckets[keys[i]].has(resource)) return true;
    }
    return false;
  }

  return Object.freeze({
    projectId,
    contextGeneration,
    track,
    trackSceneTree,
    isTracked,
    getCounts,
    estimateGpuMemoryBytes,
    dispose,
    isDisposed: () => disposedFlag
  });
}

// Validate canonical schemaVersion 120 frame state object (Section 1.3)
function validateV12FrameState(state) {
  if (!state || typeof state !== "object") {
    v12Throw("E_V12_INVALID_FRAME_STATE", "Frame state must be a non-null object.");
  }
  if (Number(state.schemaVersion) !== V12_SCHEMA_VERSION) {
    v12Throw("E_V12_INVALID_FRAME_STATE", "schemaVersion must be 120.");
  }
  if (typeof state.projectId !== "string" || state.projectId.trim().length === 0) {
    v12Throw("E_V12_INVALID_FRAME_STATE", "projectId must be a non-empty string.");
  }
  if (!Number.isInteger(state.durationInFrames) || state.durationInFrames < 1) {
    v12Throw("E_V12_INVALID_FRAME_STATE", "durationInFrames must be a positive integer.");
  }
  if (!Number.isInteger(state.frameIndex) || state.frameIndex < 0 || state.frameIndex >= state.durationInFrames) {
    v12Throw("E_V12_INVALID_FRAME_STATE", "frameIndex out of range: " + state.frameIndex);
  }
  if (!Number.isFinite(state.fps) || state.fps <= 0) {
    v12Throw("E_V12_INVALID_FRAME_STATE", "fps must be a positive finite number.");
  }
  if (!Number.isFinite(state.timeSec) || state.timeSec < 0) {
    v12Throw("E_V12_INVALID_FRAME_STATE", "timeSec must be a non-negative finite number.");
  }
  if (state.renderMode !== V12_RENDER_MODES.VIEWPORT_PREVIEW && state.renderMode !== V12_RENDER_MODES.CINEMA_EXPORT) {
    v12Throw("E_V12_INVALID_FRAME_STATE", "Invalid renderMode: " + state.renderMode);
  }
  if (!Number.isInteger(state.sampleCount) || state.sampleCount < 1 || state.sampleCount > 16) {
    v12Throw("E_V12_INVALID_FRAME_STATE", "sampleCount must be an integer between 1 and 16.");
  }
  if (!Number.isInteger(state.sampleIndex) || state.sampleIndex < 0 || state.sampleIndex >= state.sampleCount) {
    v12Throw("E_V12_INVALID_FRAME_STATE", "sampleIndex out of range: " + state.sampleIndex);
  }
  if (!Number.isFinite(state.sampleTimeSec) || state.sampleTimeSec < 0) {
    v12Throw("E_V12_INVALID_FRAME_STATE", "sampleTimeSec must be a non-negative finite number.");
  }
  if (!V12_QUALITY_TIERS[state.qualityTier]) {
    v12Throw("E_V12_INVALID_FRAME_STATE", "Invalid qualityTier: " + state.qualityTier);
  }
  return state;
}

// Transform ES module export syntax (`export function setup`, `export function onFrame`, `export const ...`)
// into sandbox-executable code while preserving line numbers cleanly.
function transformV12ModuleSource(rawSource) {
  let src = sanitizeUserSourceJS(rawSource);
  // Strip `export default` into `__v12DefaultExport =`
  src = src.replace(/\bexport\s+default\s+/g, "const __v12DefaultExport = ");
  // Strip `export async function` / `export function`
  src = src.replace(/\bexport\s+(async\s+)?function\s+/g, "$1function ");
  // Strip `export const` / `export let` / `export var`
  src = src.replace(/\bexport\s+(const|let|var)\s+/g, "$1 ");
  // Strip trailing `export { setup, onFrame }` list safely
  src = src.replace(/\bexport\s*\{[^}]*\}\s*;?/g, "");
  return src;
}

// Compile schemaVersion 120 script into canonical { setupFn, onFrameFn } adapter with zero double-registration
function compileV12PersistentScript(rawSourceBody) {
  const transformed = transformV12ModuleSource(rawSourceBody);
  const trailer =
    "\n;return {\n" +
    '  setup: (typeof setup === "function" ? setup : (typeof __v12DefaultExport === "object" && __v12DefaultExport && typeof __v12DefaultExport.setup === "function" ? __v12DefaultExport.setup : null)),\n' +
    '  onFrame: (typeof onFrame === "function" ? onFrame : (typeof __v12DefaultExport === "object" && __v12DefaultExport && typeof __v12DefaultExport.onFrame === "function" ? __v12DefaultExport.onFrame : null))\n' +
    "};";

  const body = '"use strict";\nreturn (() => {\n' + transformed + trailer + "\n})();";

  const moduleFactory = new Function(
    "studio", "THREE", "sc", "stage25d", "rig2d", "vault",
    "ease", "spring", "interpolate", "bezier",
    "lerp", "clamp", "rand", "ktype", "layout", "vec2d", "ui", "fx", "audio",
    "globalThis", "self", "fetch", "XMLHttpRequest", "WebSocket", "importScripts",
    "indexedDB", "caches", "BroadcastChannel", "Worker", "WebAssembly",
    "setTimeout", "setInterval", "requestAnimationFrame", "document", "window",
    body
  );

  return function resolveLifecycleCallbacks(studioObj, helpers) {
    let registeredSetup = null;
    let registeredOnFrame = null;
    let setupRegCount = 0;
    let onFrameRegCount = 0;

    studioObj.__bindRegistrars(
      (fn) => {
        if (typeof fn !== "function") {
          v12Throw("E_V12_INVALID_CALLBACK", "studio.setup(fn) requires a function.");
        }
        setupRegCount++;
        registeredSetup = fn;
      },
      (fn) => {
        if (typeof fn !== "function") {
          v12Throw("E_V12_INVALID_CALLBACK", "studio.onFrame(fn) requires a function.");
        }
        onFrameRegCount++;
        registeredOnFrame = fn;
      }
    );

    const safeDoc = typeof createSafeSandboxDocument === "function" ? createSafeSandboxDocument() : undefined;
    const exported = moduleFactory(
      studioObj,
      helpers.THREE,
      helpers.sc,
      helpers.stage25d,
      helpers.rig2d,
      helpers.vault,
      helpers.ease,
      helpers.spring,
      helpers.interpolate,
      helpers.bezier,
      helpers.lerp,
      helpers.clamp,
      helpers.rand,
      helpers.ktype,
      helpers.layout,
      helpers.vec2d,
      helpers.ui,
      helpers.fx,
      helpers.audio,
      undefined, undefined, undefined, undefined, undefined, undefined,
      undefined, undefined, undefined, undefined, undefined,
      undefined, undefined, undefined, safeDoc, undefined
    ) || {};

    // Canonical deduplication: never invoke both export and studio.setup/onFrame twice.
    // Registration takes precedence only if exported wasn't defined; if both exist, prefer exported once.
    const setupFn = typeof exported.setup === "function" ? exported.setup : registeredSetup;
    const onFrameFn = typeof exported.onFrame === "function" ? exported.onFrame : registeredOnFrame;

    if (typeof exported.setup === "function" && registeredSetup && exported.setup !== registeredSetup) {
      studio3DWarn("W120_DUPLICATE_SETUP", "Both export setup() and studio.setup() were provided; using canonical export setup() once.");
    }
    if (typeof exported.onFrame === "function" && registeredOnFrame && exported.onFrame !== registeredOnFrame) {
      studio3DWarn("W120_DUPLICATE_ONFRAME", "Both export onFrame() and studio.onFrame() were provided; using canonical export onFrame() once.");
    }
    if (setupRegCount > 1 || onFrameRegCount > 1) {
      studio3DWarn("W120_MULTI_REGISTER", "Multiple studio.setup/onFrame registrations detected; keeping latest canonical handler once.");
    }

    if (typeof onFrameFn !== "function") {
      v12Throw("E_V12_MISSING_ONFRAME", "schemaVersion 120 script must provide export function onFrame(state) or studio.onFrame(fn).");
    }

    return {
      setupFn: typeof setupFn === "function" ? setupFn : null,
      onFrameFn,
      syntaxStyle: (typeof exported.onFrame === "function") ? "module-export" : "studio-register"
    };
  };
}

// Compute simple deterministic source hash for session change detection
function v12HashString(str) {
  let h = 2166136261 >>> 0;
  const s = String(str || "");
  for (let i = 0; i < s.length; i++) {
    h ^= s.charCodeAt(i);
    h = Math.imul(h, 16777619) >>> 0;
  }
  return h.toString(16);
}

// Apply quality-tier degradation policy in exact budget order (never silently lowers final output resolution)
function computeV12DegradationPlan(capabilities, requestedTier, requestedTemporalSamples) {
  const capTierId = (capabilities && capabilities.qualityTier && V12_QUALITY_TIERS[capabilities.qualityTier])
    ? capabilities.qualityTier
    : "MOBILE_LOW";
  const order = ["MOBILE_LOW", "MOBILE_BALANCED", "MOBILE_HIGH", "CINEMA_ULTRA"];
  const capIdx = order.indexOf(capTierId);
  const reqIdx = requestedTier && order.indexOf(requestedTier) >= 0 ? order.indexOf(requestedTier) : capIdx;
  const effectiveTierId = order[Math.min(capIdx, reqIdx)];
  const tier = V12_QUALITY_TIERS[effectiveTierId];

  const degradationReasons = [];
  if (reqIdx > capIdx) {
    degradationReasons.push("tier_clamped_to_device_capability:" + capTierId);
  }
  const reqSamples = Math.max(1, Number(requestedTemporalSamples || 1) | 0);
  const cappedSamples = Math.min(reqSamples, tier.maxTemporalSamples);
  if (cappedSamples < reqSamples) {
    degradationReasons.push("temporal_samples_clamped_by_tier:" + effectiveTierId);
  }

  return Object.freeze({
    tierId: effectiveTierId,
    previewResolutionScale: tier.previewResolutionScale,
    shadowMapSize: tier.shadowMapSize,
    maxLights: tier.maxLights,
    secondaryPassScale: tier.secondaryPassScale,
    bloomEnabled: tier.bloomEnabled,
    anisotropy: tier.anisotropy,
    maxTemporalSamples: tier.maxTemporalSamples,
    effectiveTemporalSamples: cappedSamples,
    degradationReasons: Object.freeze(degradationReasons)
  });
}
