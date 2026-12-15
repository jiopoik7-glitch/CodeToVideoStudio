import test from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import path from "node:path";
import vm from "node:vm";
import { fileURLToPath } from "node:url";

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const ROOT = path.resolve(__dirname, "..");

const THREE_SRC = fs.readFileSync(path.join(ROOT, "app/src/main/assets/libs/three.min.js"), "utf8");
const LOADERS_SRC = fs.readFileSync(path.join(ROOT, "app/src/main/assets/libs/three-loaders.min.js"), "utf8");
const ENGINE_SRC = fs.readFileSync(path.join(ROOT, "app/src/main/assets/web/studio-engine.js"), "utf8");

function createCanvas2DStub(w = 128, h = 128) {
  const buf = new Uint8ClampedArray(w * h * 4);
  const ctx = {
    canvas: null,
    fillStyle: "#000",
    strokeStyle: "#000",
    globalAlpha: 1,
    globalCompositeOperation: "source-over",
    setTransform() {},
    clearRect() { buf.fill(0); },
    fillRect(x, y, rw, rh) {
      for (let i = 0; i < Math.min(buf.length, 64); i += 4) {
        buf[i] = 180; buf[i + 1] = 190; buf[i + 2] = 200; buf[i + 3] = 255;
      }
    },
    drawImage() {
      for (let i = 0; i < Math.min(buf.length, 64); i += 4) {
        buf[i] = 120; buf[i + 1] = 140; buf[i + 2] = 160; buf[i + 3] = 255;
      }
    },
    getImageData(_x, _y, gw, gh) {
      return { width: gw, height: gh, data: new Uint8ClampedArray(gw * gh * 4).fill(128) };
    },
    putImageData() {},
    save() {},
    restore() {},
    beginPath() {},
    closePath() {},
    arc() {},
    fill() {},
    stroke() {},
    moveTo() {},
    lineTo() {},
    createLinearGradient() { return { addColorStop() {} }; },
    createRadialGradient() { return { addColorStop() {} }; },
    measureText(s) { return { width: String(s || "").length * 10 }; },
    fillText() {}
  };
  const canvas = {
    width: w,
    height: h,
    style: {},
    listeners: new Map(),
    getContext(kind) {
      if (kind === "2d") return ctx;
      return null;
    },
    addEventListener(type, fn) {
      if (!this.listeners.has(type)) this.listeners.set(type, new Set());
      this.listeners.get(type).add(fn);
    },
    removeEventListener(type, fn) {
      if (this.listeners.has(type)) this.listeners.get(type).delete(fn);
    }
  };
  ctx.canvas = canvas;
  return { canvas, ctx };
}

function createFakeRenderer(capsOverride = {}) {
  const renderCalls = [];
  let activeTarget = null;
  let disposed = false;

  const gl = {
    VERSION: 0x1f02,
    RENDERER: 0x1f01,
    MAX_TEXTURE_SIZE: 0x0d33,
    MAX_RENDERBUFFER_SIZE: 0x84e8,
    MAX_COLOR_ATTACHMENTS: 0x8cdf,
    MAX_DRAW_BUFFERS: 0x8824,
    MAX_SAMPLES: 0x8d57,
    FRAMEBUFFER_BINDING: 0x8ca6,
    TEXTURE_2D: 0x0de1,
    FRAMEBUFFER: 0x8d40,
    FRAMEBUFFER_COMPLETE: 0x8cd5,
    FRAMEBUFFER_INCOMPLETE_ATTACHMENT: 0x8cd6,
    RGBA: 0x1908,
    RGBA16F: 0x881a,
    RGBA32F: 0x8814,
    HALF_FLOAT: 0x140b,
    FLOAT: 0x1406,
    COLOR_ATTACHMENT0: 0x8ce0,
    DEPTH_COMPONENT24: 0x81a6,
    DEPTH_COMPONENT: 0x1902,
    UNSIGNED_INT: 0x1405,
    DEPTH_ATTACHMENT: 0x8d00,
    _fmt: 0,
    _att: 0,
    texImage3D() {},
    getParameter(p) {
      if (p === 0x1f02) return capsOverride.webgl1 ? "WebGL 1.0" : "WebGL 2.0 (OpenGL ES 3.0 Chromium)";
      if (p === 0x1f01) return capsOverride.rendererString || "Adreno (TM) 740";
      if (p === 0x0d33 || p === 0x84e8) return capsOverride.maxTextureSize || 8192;
      if (p === 0x8cdf || p === 0x8824) return capsOverride.maxColorAttachments || 8;
      if (p === 0x8d57) return capsOverride.maxSamples !== undefined ? capsOverride.maxSamples : 4;
      if (p === 0x8ca6) return null;
      return 16;
    },
    getExtension(name) {
      if (name === "EXT_color_buffer_float") return capsOverride.extColorBufferFloat !== false ? {} : null;
      if (name === "EXT_color_buffer_half_float") return capsOverride.extColorBufferHalfFloat !== false ? {} : null;
      if (name === "OES_texture_float_linear") return {};
      if (name === "OES_texture_half_float_linear") return {};
      if (name === "EXT_texture_filter_anisotropic") return {};
      return null;
    },
    createTexture() { return { id: Math.random() }; },
    createFramebuffer() { return { id: Math.random() }; },
    bindTexture() {},
    texParameteri() {},
    texImage2D(_t, _l, internalFormat) { this._fmt = internalFormat; },
    bindFramebuffer() {},
    framebufferTexture2D(_t, attachment) { this._att = attachment; },
    checkFramebufferStatus() {
      if (this._att === 0x8d00) {
        return capsOverride.depthTextureComplete !== false ? 0x8cd5 : 0x8cd6;
      }
      if (this._fmt === 0x8814) {
        return capsOverride.rgba32fComplete !== false ? 0x8cd5 : 0x8cd6;
      }
      if (this._fmt === 0x881a) {
        return capsOverride.rgba16fComplete !== false ? 0x8cd5 : 0x8cd6;
      }
      return 0x8cd5;
    },
    deleteFramebuffer() {},
    deleteTexture() {}
  };

  if (capsOverride.webgl1) {
    delete gl.texImage3D;
  }

  return {
    toneMapping: 0,
    toneMappingExposure: 1.0,
    outputColorSpace: "srgb",
    shadowMap: { enabled: false, type: 0 },
    info: { render: { calls: 4, triangles: 1200 }, memory: { geometries: 3, textures: 2 } },
    renderCalls,
    getContext() { return gl; },
    setPixelRatio() {},
    setSize() {},
    getRenderTarget() { return activeTarget; },
    setRenderTarget(rt) { activeTarget = rt; },
    clear() {},
    render(scene, camera) {
      // Inspect visibility of scene children during each render pass
      const hiddenNames = [];
      const visibleNames = [];
      if (scene && typeof scene.traverse === "function") {
        scene.traverse((obj) => {
          if (obj && obj.isMesh) {
            if (obj.visible) visibleNames.push(obj.name);
            else hiddenNames.push(obj.name);
          }
        });
      }
      renderCalls.push({
        target: activeTarget,
        visibleNames,
        hiddenNames
      });
    },
    dispose() { disposed = true; },
    isDisposed() { return disposed; }
  };
}

function loadEngineSandbox(rendererFactory) {
  const sandbox = {
    console,
    Math,
    Date,
    Number,
    String,
    Boolean,
    Array,
    Object,
    Map,
    Set,
    WeakMap,
    WeakSet,
    Promise,
    Error,
    TypeError,
    RangeError,
    Float32Array,
    Uint8Array,
    Uint8ClampedArray,
    Uint16Array,
    Uint32Array,
    Int32Array,
    ArrayBuffer,
    DataView,
    TextDecoder,
    TextEncoder,
    performance: { now: () => Date.now() },
    setTimeout,
    clearTimeout,
    document: {
      createElement(tag) {
        if (tag === "canvas") return createCanvas2DStub(256, 256).canvas;
        return { style: {} };
      },
      getElementById() { return null; }
    },
    OffscreenCanvas: undefined
  };
  sandbox.window = sandbox;
  sandbox.self = sandbox;
  sandbox.globalThis = sandbox;

  vm.createContext(sandbox);
  vm.runInContext(THREE_SRC, sandbox);
  vm.runInContext(LOADERS_SRC, sandbox);

  // Patch WebGLRenderer & PMREMGenerator for deterministic headless Node verification
  const RealTHREE = sandbox.THREE;
  let pmremGenerationCalls = 0;
  let pmremDisposals = 0;

  RealTHREE.WebGLRenderer = function MockWebGLRenderer(opts) {
    const r = rendererFactory ? rendererFactory(opts) : createFakeRenderer();
    r.domElement = (opts && opts.canvas) || createCanvas2DStub(256, 256).canvas;
    return r;
  };
  RealTHREE.PMREMGenerator = function MockPMREMGenerator() {
    return {
      compileEquirectangularShader() {},
      fromScene(_envScene) {
        pmremGenerationCalls++;
        const tex = new RealTHREE.Texture();
        tex.isPMREM = true;
        return {
          texture: tex,
          isWebGLRenderTarget: true,
          width: 256,
          height: 256,
          disposed: false,
          dispose() {
            this.disposed = true;
            pmremDisposals++;
          }
        };
      },
      dispose() {}
    };
  };

  vm.runInContext(ENGINE_SRC, sandbox);
  return {
    sandbox,
    THREE: sandbox.THREE,
    StudioEngine: sandbox.StudioEngine,
    getPmremStats: () => ({ pmremGenerationCalls, pmremDisposals })
  };
}

/**
 * Constructs a real binary GLB v2 buffer containing:
 * - 1 Root bone ("root_bone") + 1 Child bone ("arm_bone")
 * - 1 SkinnedMesh with 3 vertices + 1 morph target ("smile")
 * - 1 AnimationClip ("idle", duration 2.0s) animating arm_bone translation, rotation, and morph weights
 * - Optional external URI injection for security rejection testing
 */
function buildTestGlbBuffer(options = {}) {
  const { injectExternalUri = false, injectUnsupportedExt = false } = options;

  // Binary payload (all 4-byte aligned)
  const positions = new Float32Array([0, 0, 0, 1, 0, 0, 0, 1, 0]);       // 36 bytes @ 0
  const morphDelta = new Float32Array([0, 0.2, 0, 0, 0.2, 0, 0, 0.2, 0]); // 36 bytes @ 36
  const times = new Float32Array([0.0, 1.0, 2.0]);                         // 12 bytes @ 72
  const transVals = new Float32Array([                                     // 36 bytes @ 84
    0, 1, 0,
    2, 3, 0,
    0, 1, 0
  ]);
  const rotVals = new Float32Array([                                       // 48 bytes @ 120
    0, 0, 0, 1,
    0, 0, Math.sin(Math.PI / 4), Math.cos(Math.PI / 4),
    0, 0, 0, 1
  ]);
  const morphVals = new Float32Array([0.0, 1.0, 0.2]);                     // 12 bytes @ 168
  const binLen = 180;
  const bin = new Uint8Array(binLen);
  const copyInto = (arr, offset) => bin.set(new Uint8Array(arr.buffer, arr.byteOffset, arr.byteLength), offset);
  copyInto(positions, 0);
  copyInto(morphDelta, 36);
  copyInto(times, 72);
  copyInto(transVals, 84);
  copyInto(rotVals, 120);
  copyInto(morphVals, 168);

  const gltf = {
    asset: { version: "2.0", generator: "CodeToVideoPhase2Test" },
    buffers: [
      injectExternalUri
        ? { byteLength: binLen, uri: "https://evil.example.com/payload.bin" }
        : { byteLength: binLen }
    ],
    bufferViews: [
      { buffer: 0, byteOffset: 0, byteLength: 36 },
      { buffer: 0, byteOffset: 36, byteLength: 36 },
      { buffer: 0, byteOffset: 72, byteLength: 12 },
      { buffer: 0, byteOffset: 84, byteLength: 36 },
      { buffer: 0, byteOffset: 120, byteLength: 48 },
      { buffer: 0, byteOffset: 168, byteLength: 12 }
    ],
    accessors: [
      { bufferView: 0, componentType: 5126, count: 3, type: "VEC3", min: [0, 0, 0], max: [1, 1, 0] },
      { bufferView: 1, componentType: 5126, count: 3, type: "VEC3" },
      { bufferView: 2, componentType: 5126, count: 3, type: "SCALAR", min: [0], max: [2] },
      { bufferView: 3, componentType: 5126, count: 3, type: "VEC3" },
      { bufferView: 4, componentType: 5126, count: 3, type: "VEC4" },
      { bufferView: 5, componentType: 5126, count: 3, type: "SCALAR" }
    ],
    meshes: [
      {
        name: "character_mesh",
        weights: [0.0],
        primitives: [
          {
            attributes: { POSITION: 0 },
            targets: [{ POSITION: 1 }]
          }
        ]
      }
    ],
    skins: [
      { joints: [0, 1] }
    ],
    nodes: [
      { name: "root_bone", translation: [0, 0, 0], children: [1] },
      { name: "arm_bone", translation: [0, 1, 0] },
      { name: "face_mesh", mesh: 0, skin: 0 }
    ],
    animations: [
      {
        name: "idle",
        samplers: [
          { input: 2, output: 3, interpolation: "LINEAR" },
          { input: 2, output: 4, interpolation: "LINEAR" },
          { input: 2, output: 5, interpolation: "LINEAR" }
        ],
        channels: [
          { sampler: 0, target: { node: 1, path: "translation" } },
          { sampler: 1, target: { node: 1, path: "rotation" } },
          { sampler: 2, target: { node: 2, path: "weights" } }
        ]
      }
    ]
  };

  if (injectUnsupportedExt) {
    gltf.extensionsRequired = ["KHR_draco_mesh_compression"];
  }

  const rawJson = new TextEncoder().encode(JSON.stringify(gltf));
  const paddedJsonLen = (rawJson.byteLength + 3) & ~3;
  const jsonChunk = new Uint8Array(paddedJsonLen);
  jsonChunk.fill(0x20); // JSON chunk padding = ASCII space
  jsonChunk.set(rawJson, 0);

  const paddedBinLen = (bin.byteLength + 3) & ~3;
  const binChunk = new Uint8Array(paddedBinLen);
  binChunk.set(bin, 0);

  const totalLen = 12 + 8 + paddedJsonLen + 8 + paddedBinLen;
  const out = new ArrayBuffer(totalLen);
  const dv = new DataView(out);
  const u8 = new Uint8Array(out);

  // Header
  dv.setUint32(0, 0x46546C67, true); // "glTF"
  dv.setUint32(4, 2, true);
  dv.setUint32(8, totalLen, true);
  // Chunk 0: JSON
  dv.setUint32(12, paddedJsonLen, true);
  dv.setUint32(16, 0x4E4F534A, true);
  u8.set(jsonChunk, 20);
  // Chunk 1: BIN
  const binOff = 20 + paddedJsonLen;
  dv.setUint32(binOff, paddedBinLen, true);
  dv.setUint32(binOff + 4, 0x004E4942, true);
  u8.set(binChunk, binOff + 8);

  return out;
}

// =========================================================================
// 17.1 MATERIAL, AGX, IBL & PMREM CACHE TESTS
// =========================================================================

test("17.1 LookDev AgX default, 5 local IBL presets, PMREM cache hits & material validation", () => {
  const { THREE, StudioEngine, getPmremStats } = loadEngineSandbox();
  const renderer = createFakeRenderer();
  const scene = new THREE.Scene();
  const tracker = StudioEngine.createV12ResourceRegistry("proj_lookdev", 1);
  const pmremCache = StudioEngine.createV12PmremCache(6);

  const sessionRef = {
    renderer,
    scene,
    tracker,
    capabilities: { qualityTier: "MOBILE_HIGH", renderTargets: { rgba16fComplete: true } },
    contextGeneration: 1,
    pmremCache
  };

  const lookdev = StudioEngine.createV12LookDevController(sessionRef);
  const cfg = lookdev.getConfig();
  assert.equal(cfg.toneMapping, "AGX");
  assert.equal(renderer.toneMapping, THREE.AgXToneMapping);
  assert.equal(renderer.outputColorSpace, THREE.SRGBColorSpace);

  // Height fog deterministic configuration
  const fog = lookdev.setHeightFog({ color: "#1a2232", density: 0.03, baseHeight: 0.0, heightFalloff: 0.4 });
  assert.ok(scene.fog);
  assert.equal(fog.enabled, true);
  assert.equal(fog.density, 0.03);
  assert.equal(scene.fog.userData.isV12HeightFog, true);

  // All 5 required procedural IBL presets work 100% locally and hit PMREM cache on repeated calls
  const ibl = StudioEngine.createV12IblNamespace(() => sessionRef);
  const requiredPresets = [
    "clean_cyclorama",
    "warm_atelier",
    "dark_luxury",
    "botanical_conservatory",
    "golden_outdoor"
  ];
  for (const preset of requiredPresets) {
    const first = ibl.createStudioSoftbox(preset, { applyToScene: true });
    assert.equal(first.ok, true);
    assert.equal(first.preset, preset);
    assert.equal(first.metadata.source, "PROCEDURAL_LOCAL");
    assert.equal(first.metadata.cacheHit, false);
    assert.ok(first.environment);

    const second = ibl.createStudioSoftbox(preset, { applyToScene: true });
    assert.equal(second.metadata.cacheHit, true);
    assert.equal(second.environment, first.environment);
  }
  const pmremStats = getPmremStats();
  assert.equal(pmremStats.pmremGenerationCalls, 5, "PMREM must be generated once per preset, not regenerated per frame");

  // Material namespace: physical, glass, liquidGlass, ceramic, wetFoliage, velvet, sss, waterCaustics
  const matNs = StudioEngine.createV12MaterialNamespace(tracker, () => sessionRef);
  const glassMat = matNs.glass({ ior: 1.52, roughness: 0.04, thickness: 0.8 });
  assert.equal(glassMat.ior, 1.52);
  assert.ok(glassMat.transmission > 0);
  assert.equal(glassMat.userData.v12MaterialType, "physical_glass");

  const liquidGlassMat = matNs.liquidGlass({ ior: 1.48, thickness: 0.75, dispersion: 0.02 });
  assert.equal(liquidGlassMat.userData.isV12RefractiveLiquidGlass, true);

  // NaN / Infinity rejection
  assert.throws(() => matNs.physical({ roughness: NaN }), /E_V12_NON_FINITE/);
  assert.throws(() => matNs.physical({ ior: Infinity }), /E_V12_NON_FINITE/);

  // Low-tier transmission and SSS graceful degradation
  const lowCtx = {
    renderer,
    scene,
    tracker,
    qualityTier: "MOBILE_LOW",
    capabilities: { qualityTier: "MOBILE_LOW" }
  };
  const lowMatNs = StudioEngine.createV12MaterialNamespace(tracker, () => lowCtx);
  const lowGlass = lowMatNs.glass({ transmission: 0.95 });
  assert.equal(lowGlass.transmission, 0, "MOBILE_LOW must downgrade real transmission to safe transparent Fresnel");
  assert.equal(lowGlass.transparent, true);
  assert.ok(lowGlass.userData.transmission.fallbackReason);

  const lowSss = lowMatNs.sss({ color: "#ff8866" });
  assert.equal(lowSss.userData.sss.mode, "SIMPLE_BACKLIGHT_FALLBACK");
  assert.equal(lowSss.userData.sss.fallbackReason, "MOBILE_LOW_TIER_SIMPLIFIED_SSS");

  // Water caustics deterministic evaluation at absolute sampleTimeSec
  const caustics = matNs.waterCaustics({ scale: 3.0, intensity: 0.7 });
  caustics.updateAt(1.25);
  const tA = caustics.uniforms.uTimeSec.value;
  caustics.updateAt(5.0);
  caustics.updateAt(1.25);
  assert.equal(caustics.uniforms.uTimeSec.value, tA, "Caustics shader uniform must be pure function of sampleTimeSec");

  pmremCache.disposeAll();
  tracker.dispose();
  assert.ok(getPmremStats().pmremDisposals >= 5, "PMREM render targets must dispose cleanly");
});

// =========================================================================
// 17.2 AUTO-BEVEL GEOMETRY FACTORY TESTS
// =========================================================================

test("17.2 Auto-bevel sc.geo.* factories produce finite geometry, clamp invalid bevels, cache & dispose", () => {
  const { StudioEngine } = loadEngineSandbox();
  const tracker = StudioEngine.createV12ResourceRegistry("proj_geo", 1);
  const geo = StudioEngine.createV12GeoFactory(tracker, 16);

  const cases = [
    ["beveledBox", () => geo.beveledBox({ width: 1.2, height: 2.0, depth: 0.8, bevel: 0.9 })], // oversize bevel auto-clamped!
    ["beveledCylinder", () => geo.beveledCylinder({ radiusTop: 0.5, radiusBottom: 0.6, height: 1.6, bevel: 0.12 })],
    ["latheBottle", () => geo.latheBottle({ height: 2.2, radius: 0.45, neckRadius: 0.14 })],
    ["sculptedPedestal", () => geo.sculptedPedestal({ radius: 1.4, height: 0.5, fluted: true })],
    ["organicLeaf", () => geo.organicLeaf({ length: 1.4, width: 0.5, curl: 0.35 })]
  ];

  for (const [name, fn] of cases) {
    const g = fn();
    const pos = g.attributes.position;
    const norm = g.attributes.normal;
    const uv = g.attributes.uv;
    assert.ok(pos && pos.count > 0, `${name} must have nonzero vertices`);
    assert.ok(norm && norm.count === pos.count, `${name} must have finite normals matching vertex count`);
    assert.ok(uv && uv.count === pos.count, `${name} must have UVs`);
    for (let i = 0; i < pos.array.length; i++) {
      assert.ok(Number.isFinite(pos.array[i]), `${name} position[${i}] must be finite`);
    }
    for (let i = 0; i < norm.array.length; i++) {
      assert.ok(Number.isFinite(norm.array[i]), `${name} normal[${i}] must be finite`);
    }
    if (g.index) {
      for (let i = 0; i < g.index.array.length; i++) {
        assert.ok(g.index.array[i] < pos.count, `${name} index out of bounds`);
      }
    }
  }

  // Deterministic LRU cache hit
  const box1 = geo.beveledBox({ width: 2, height: 2, depth: 2, bevel: 0.1 });
  const box2 = geo.beveledBox({ width: 2, height: 2, depth: 2, bevel: 0.1 });
  assert.equal(box1, box2, "Identical geometry params must hit bounded LRU cache");
  assert.ok(geo.getCacheStats().hits >= 1);

  geo.disposeCache();
  assert.equal(geo.getCacheStats().size, 0);
  tracker.dispose();
});

// =========================================================================
// 17.3 & 17.4 MULTI-PASS WEBGL2 COMPOSITOR, TIERS, FEEDBACK LOOP & POST PASSES
// =========================================================================

test("17.3 & 17.4 Compositor tiers A/B/C/D, zero feedback loop, HUD exclusion, refraction & context loss", () => {
  const { THREE, StudioEngine } = loadEngineSandbox();

  // Tier A: Full WebGL2 + RGBA16F + DepthTexture
  const tierACaps = StudioEngine.resolveCompositorCapabilities({
    webglVersion: 2,
    qualityTier: "MOBILE_HIGH",
    renderTargets: { rgba16fComplete: true, depthTextureComplete: true }
  }, true);
  assert.equal(tierACaps.compositorTier, "TIER_A");
  assert.equal(tierACaps.trueSceneRefractionAvailable, true);
  assert.equal(tierACaps.postProcessing.gtao.available, true);
  assert.equal(tierACaps.postProcessing.depthOfField.available, true);
  assert.equal(tierACaps.postProcessing.godRays.available, true);
  assert.equal(tierACaps.postProcessing.sceneRefraction.available, true);

  // Tier C: WebGL2 without DepthTexture -> depth-dependent passes honestly unavailable
  const tierCCaps = StudioEngine.resolveCompositorCapabilities({
    webglVersion: 2,
    qualityTier: "MOBILE_BALANCED",
    limits: { maxTextureSize: 4096 },
    renderTargets: { rgba16fComplete: false, depthTextureComplete: false }
  }, true);
  assert.equal(tierCCaps.compositorTier, "TIER_C");
  assert.equal(tierCCaps.postProcessing.gtao.available, false);
  assert.equal(tierCCaps.postProcessing.depthOfField.available, false);
  assert.equal(tierCCaps.postProcessing.godRays.available, false);
  assert.equal(tierCCaps.postProcessing.halation.available, true);

  // Tier D: FBO alloc failed -> direct fallback, zero fake active passes
  const tierDCaps = StudioEngine.resolveCompositorCapabilities({
    webglVersion: 2,
    qualityTier: "MOBILE_HIGH",
    renderTargets: { rgba16fComplete: true, depthTextureComplete: true }
  }, false);
  assert.equal(tierDCaps.compositorTier, "TIER_D");
  assert.equal(tierDCaps.trueSceneRefractionAvailable, false);
  assert.equal(tierDCaps.postProcessing.halation.available, false);

  // Full compositor execute() with opaque mesh, refractive glass mesh, and HUD mesh
  const renderer = createFakeRenderer();
  const tracker = StudioEngine.createV12ResourceRegistry("proj_comp", 1);
  const comp = StudioEngine.createV12MultiPassCompositor(renderer, {
    webglVersion: 2,
    qualityTier: "MOBILE_HIGH",
    renderTargets: { rgba16fComplete: true, depthTextureComplete: true }
  }, tracker);

  comp.configure({
    gtao: { enabled: true, intensity: 0.7 },
    dof: { enabled: true, focusDistance: 4.5, fStop: 2.0 },
    godRays: { enabled: true, density: 0.8 },
    sceneRefraction: { enabled: true, ior: 1.5 },
    halation: { enabled: true, threshold: 0.8, strength: 0.3 },
    grain: { enabled: true, intensity: 0.05 }
  });

  const scene = new THREE.Scene();
  const cam = new THREE.PerspectiveCamera(45, 9 / 16, 0.1, 100);
  cam.position.set(0, 0, 5);

  const opaqueMesh = new THREE.Mesh(new THREE.BoxGeometry(1, 1, 1), new THREE.MeshStandardMaterial());
  opaqueMesh.name = "opaque_pedestal";
  const glassMesh = new THREE.Mesh(new THREE.SphereGeometry(0.5), new THREE.MeshPhysicalMaterial({ transmission: 0.92 }));
  glassMesh.name = "hero_glass";
  glassMesh.userData.v12Refractive = true;
  const hudMesh = new THREE.Mesh(new THREE.PlaneGeometry(2, 0.5), new THREE.MeshBasicMaterial());
  hudMesh.name = "editorial_hud_title";
  hudMesh.userData.v12ExcludeFromPost = true;
  hudMesh.userData.v12HudOverlay = true;
  scene.add(opaqueMesh, glassMesh, hudMesh);

  const execRes = comp.execute(scene, cam, 360, 640, { frameIndex: 12, seed: 77 });
  assert.equal(execRes.executed, true);
  assert.equal(execRes.directFallback, false);
  assert.ok(execRes.activePassIds.includes("OPAQUE_COLOR_DEPTH"));
  assert.ok(execRes.activePassIds.includes("GTAO_SSAO"));
  assert.ok(execRes.activePassIds.includes("DEPTH_OF_FIELD"));
  assert.ok(execRes.activePassIds.includes("GOD_RAY_OCCLUSION"));
  assert.ok(execRes.activePassIds.includes("TRANSMISSION_REFRACTION"));
  assert.ok(execRes.activePassIds.includes("HALATION_AND_FILM_GRAIN"));
  assert.ok(execRes.activePassIds.includes("HUD_UNBLURRED_OVERLAY"));

  // Verify opaque pass hid both refractive glass and HUD so glass never self-samples & HUD is unblurred
  const firstPass = renderer.renderCalls[0];
  assert.ok(firstPass.visibleNames.includes("opaque_pedestal"));
  assert.ok(firstPass.hiddenNames.includes("hero_glass"), "Glass mesh must be hidden during opaque scene-color capture");
  assert.ok(firstPass.hiddenNames.includes("editorial_hud_title"), "HUD mesh must be excluded from DoF/post opaque capture");

  // Verify all meshes restored visible after execute()
  assert.equal(opaqueMesh.visible, true);
  assert.equal(glassMesh.visible, true);
  assert.equal(hudMesh.visible, true);

  // Verify real pixel-buffer post-pass evaluation (non-trivial reference verification on 8x8 RGBA + Depth buffers)
  const W = 8, H = 8;
  const makeBuf = (fillR, fillG, fillB, fillDepth) => {
    const color = new Float32Array(W * H * 4);
    const depth = new Float32Array(W * H);
    for (let i = 0; i < W * H; i++) {
      color[i * 4] = fillR; color[i * 4 + 1] = fillG; color[i * 4 + 2] = fillB; color[i * 4 + 3] = 1.0;
      depth[i] = fillDepth;
    }
    return { width: W, height: H, color, depth };
  };

  // GTAO darkens contact crease where neighbors are closer than center pixel
  const gtaoFlat = makeBuf(0.8, 0.8, 0.8, 5.0);
  const gtaoCrease = makeBuf(0.8, 0.8, 0.8, 4.0);
  gtaoCrease.depth[4 * W + 4] = 5.5; // recessed contact crevice at (4,4)
  const gtaoFlatOut = StudioEngine.evaluateV12PostPassReference("gtao", gtaoFlat, { radius: 1, bias: 0.1, intensity: 1.0 });
  const gtaoCreaseOut = StudioEngine.evaluateV12PostPassReference("gtao", gtaoCrease, { radius: 1, bias: 0.1, intensity: 1.0 });
  assert.ok(gtaoCreaseOut[(4 * W + 4) * 4] < gtaoFlatOut[(4 * W + 4) * 4], "GTAO must darken contact creases relative to flat geometry");

  // DoF blurs out-of-focus checkerboard while keeping in-focus region sharp
  const dofFix = makeBuf(0, 0, 0, 12.0);
  for (let y = 0; y < H; y++) {
    for (let x = 0; x < W; x++) {
      const bright = ((x + y) % 2 === 0) ? 1.0 : 0.0;
      const idx = (y * W + x) * 4;
      dofFix.color[idx] = bright; dofFix.color[idx + 1] = bright; dofFix.color[idx + 2] = bright;
      dofFix.depth[y * W + x] = y < 4 ? 3.0 : 12.0; // top half in focus (3m), bottom half far (12m)
    }
  }
  const dofOut = StudioEngine.evaluateV12PostPassReference("dof", dofFix, { focusDistance: 3.0, fStop: 1.8, focalLengthMM: 85, maxBlurPixels: 3 });
  const inFocusDiff = Math.abs(dofOut[(1 * W + 1) * 4] - dofFix.color[(1 * W + 1) * 4]);
  const outFocusDiff = Math.abs(dofOut[(6 * W + 4) * 4] - dofFix.color[(6 * W + 4) * 4]);
  assert.ok(inFocusDiff < 0.001, "In-focus pixels must remain razor sharp");
  assert.ok(outFocusDiff > 0.2, "Out-of-focus pixels must exhibit depth-driven blur");

  // God rays respond to foreground depth occlusion
  const raysOpen = makeBuf(0.1, 0.1, 0.1, 100.0); // unoccluded sky
  const raysBlocked = makeBuf(0.1, 0.1, 0.1, 2.0); // occluded foreground wall
  const raysOpenOut = StudioEngine.evaluateV12PostPassReference("godRays", raysOpen, { lightScreenPos: [0.5, 0.0], sampleCount: 8, exposure: 0.6, skyDepth: 50.0 });
  const raysBlockedOut = StudioEngine.evaluateV12PostPassReference("godRays", raysBlocked, { lightScreenPos: [0.5, 0.0], sampleCount: 8, exposure: 0.6, skyDepth: 50.0 });
  assert.ok(raysOpenOut[(4 * W + 4) * 4] > raysBlockedOut[(4 * W + 4) * 4], "God rays must respond to foreground depth occlusion");

  // Refraction shifts background UV sample through refractive mask
  const refFix = makeBuf(0.0, 0.0, 0.0, 5.0);
  for (let y = 0; y < H; y++) {
    for (let x = 0; x < W; x++) {
      refFix.color[(y * W + x) * 4] = x / (W - 1); // horizontal red gradient
    }
  }
  refFix.refractionMask = new Float32Array(W * H * 4);
  const centerIdx = (4 * W + 3) * 4;
  refFix.refractionMask[centerIdx] = 1.0;     // nx = +1 -> shift right into brighter red
  refFix.refractionMask[centerIdx + 1] = 0.5; // ny = 0
  refFix.refractionMask[centerIdx + 2] = 0.5;
  refFix.refractionMask[centerIdx + 3] = 1.0; // full glass coverage
  const refOut = StudioEngine.evaluateV12PostPassReference("refraction", refFix, { ior: 1.5, thickness: 1.0 });
  assert.ok(refOut[centerIdx] > refFix.color[centerIdx], "Refraction must bend background scene color based on normal and IOR");

  // Halation bleeds warm highlight glow only above threshold
  const halDark = makeBuf(0.2, 0.2, 0.2, 5.0);
  const halBright = makeBuf(0.2, 0.2, 0.2, 5.0);
  const bIdx = (4 * W + 4) * 4;
  halBright.color[bIdx] = 1.6; halBright.color[bIdx + 1] = 1.5; halBright.color[bIdx + 2] = 1.4;
  const halDarkOut = StudioEngine.evaluateV12PostPassReference("halation", halDark, { threshold: 0.8, strength: 0.5 });
  const halBrightOut = StudioEngine.evaluateV12PostPassReference("halation", halBright, { threshold: 0.8, strength: 0.5 });
  assert.equal(halDarkOut[(4 * W + 3) * 4], halDark.color[(4 * W + 3) * 4]);
  assert.ok(halBrightOut[(4 * W + 3) * 4] > halBright.color[(4 * W + 3) * 4], "Halation must bleed warm glow into neighbors of bright highlights");

  // Deterministic grain repeatability
  const g1 = StudioEngine.v12DeterministicGrainHash(42, 99, 12, 77);
  const g2 = StudioEngine.v12DeterministicGrainHash(42, 99, 12, 77);
  const g3 = StudioEngine.v12DeterministicGrainHash(42, 99, 13, 77);
  assert.equal(g1, g2);
  assert.notEqual(g1, g3);

  // Context loss & restoration disposes old targets cleanly
  comp.handleContextLost();
  assert.equal(comp.getStatus().contextLost, true);
  const lostRes = comp.execute(scene, cam, 360, 640, { frameIndex: 13 });
  assert.equal(lostRes.skipped, true);
  comp.handleContextRestored({
    webglVersion: 2,
    qualityTier: "MOBILE_HIGH",
    renderTargets: { rgba16fComplete: true, depthTextureComplete: true }
  }, renderer);
  assert.equal(comp.getStatus().contextLost, false);
  const restoredRes = comp.execute(scene, cam, 360, 640, { frameIndex: 14 });
  assert.equal(restoredRes.executed, true);
  assert.equal(restoredRes.directFallback, false);

  // Full Phase 2 capability report matches actual compositor state
  const report = StudioEngine.buildV12Phase2CapabilityReport(
    { webglVersion: 2, qualityTier: "MOBILE_HIGH", renderTargets: { rgba16fComplete: true, depthTextureComplete: true } },
    comp.getStatus(),
    { toneMapping: "AGX", exposure: 1.0 }
  );
  assert.equal(report.schemaVersion, 120);
  assert.equal(report.features.agx.available, true);
  assert.equal(report.features.sceneRefraction.available, true);
  assert.equal(report.features.stage25dDepth.available, true);
  assert.equal(report.features.rig2dDeformation.available, true);

  comp.dispose();
  tracker.dispose();
});

// =========================================================================
// 17.5 2.5D DEPTH STAGE TESTS (stage25d.*)
// =========================================================================

test("17.5 stage25d.* supports PNG/SVG/canvas/cutout layers, camera parallax, DoF, HUD exclusion & disposal", () => {
  const { THREE, StudioEngine } = loadEngineSandbox();
  const scene = new THREE.Scene();
  const cam = new THREE.PerspectiveCamera(45, 16 / 9, 0.1, 100);
  cam.position.set(0, 0, 6);
  cam.lookAt(0, 0, 0);
  cam.updateMatrixWorld(true);
  const tracker = StudioEngine.createV12ResourceRegistry("proj_25d", 1);

  const stage25d = StudioEngine.createV12Stage25DNamespace(() => ({ scene, camera: cam, tracker }));
  const stage = stage25d.createStage({ id: "editorial_stage", baseCameraZ: 6, dustMotes: { count: 24, seed: 5 } });

  const bgLayer = stage25d.addLayer(stage, { id: "bg_card", x: 1, y: 0, z: -4.0, width: 4, height: 2.5, assetType: "png" });
  const midSvg = stage25d.addLayer(stage, {
    id: "mid_svg",
    x: 1,
    y: 0,
    z: 0.0,
    width: 2,
    height: 2,
    svgText: '<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 100 100"><circle cx="50" cy="50" r="40"/></svg>'
  });
  const fgCutout = stage25d.addLayer(stage, { id: "fg_cutout", x: 1, y: 0, z: 2.5, cutout: true, participateInDoF: true });
  const hudTitle = stage25d.addLayer(stage, { id: "hud_title", x: 0, y: 0, z: 1.0, isHud: true });

  // Unsafe SVG with <script> or remote href MUST be rejected
  assert.throws(() => stage25d.addLayer(stage, { id: "bad_svg", svgText: "<svg><script>alert(1)</script></svg>" }), /E_STAGE25D_UNSAFE_SVG/);
  assert.throws(() => stage25d.addLayer(stage, { id: "remote_svg", svgText: '<svg><image href="https://evil.test/x.png"/></svg>' }), /E_STAGE25D_REMOTE_SVG_REF/);

  // HUD exclusion & DoF participation flags
  assert.equal(fgCutout.participateInDoF, true);
  assert.equal(fgCutout.mesh.userData.v12ExcludeFromPost, false);
  assert.equal(hudTitle.participateInDoF, false);
  assert.equal(hudTitle.mesh.userData.v12ExcludeFromPost, true);

  // Near-plane clipping protection
  stage25d.setLayerDepth(stage, "fg_cutout", 50.0); // behind camera!
  assert.equal(fgCutout.wasClamped, true);
  assert.ok(fgCutout.effectiveZ < cam.position.z - cam.near, "Layer depth must clamp safely in front of camera near plane");
  stage25d.setLayerDepth(stage, "fg_cutout", 2.5);

  // Verify camera-driven parallax: moving camera X shifts foreground screenX more than background screenX!
  const bg0 = stage25d.projectLayerToScreen(stage, "bg_card", cam, 1920, 1080);
  const fg0 = stage25d.projectLayerToScreen(stage, "fg_cutout", cam, 1920, 1080);
  cam.position.set(2.0, 0, 6);
  cam.lookAt(2.0, 0, 0);
  cam.updateMatrixWorld(true);
  const bg1 = stage25d.projectLayerToScreen(stage, "bg_card", cam, 1920, 1080);
  const fg1 = stage25d.projectLayerToScreen(stage, "fg_cutout", cam, 1920, 1080);

  const bgShift = Math.abs(bg1.screenX - bg0.screenX);
  const fgShift = Math.abs(fg1.screenX - fg0.screenX);
  assert.ok(fgShift > bgShift * 1.8, `Foreground parallax (${fgShift}) must be significantly larger than background parallax (${bgShift})`);

  // Deterministic visibility & clean disposal
  stage25d.setLayerVisibility(stage, "mid_svg", false);
  assert.equal(midSvg.mesh.visible, false);
  const disp = stage25d.disposeStage(stage);
  assert.equal(disp.disposedLayers, 4);
  assert.equal(stage.disposed, true);
  tracker.dispose();
});

// =========================================================================
// 17.6 2D RIGGING & DEFORMATION TESTS (rig2d.*)
// =========================================================================

test("17.6 rig2d.* bone hierarchy, cycle rejection, out-of-order poseAt, in-place vertex reuse & expressions", () => {
  const { THREE, StudioEngine } = loadEngineSandbox();
  const scene = new THREE.Scene();
  const tracker = StudioEngine.createV12ResourceRegistry("proj_rig2d", 1);
  const rig2d = StudioEngine.createV12Rig2DNamespace(() => ({ scene, tracker }));

  const rig = rig2d.createRig({
    id: "mascot",
    expressions: {
      neutral: { eyes: "eyes_neutral" },
      happy: { eyes: "eyes_happy" },
      broken: { eyes: "missing_eyes_asset" }
    }
  });

  rig2d.addBone(rig, { id: "torso", x: 0, y: 0 });
  rig2d.addBone(rig, { id: "head", parentId: "torso", x: 0, y: 1.0 });
  rig2d.addBone(rig, { id: "hair", parentId: "head", x: 0, y: 0.6, swayWeight: 1.5 });

  // Duplicate bone, missing parent, cyclic hierarchy, and NaN rejection
  assert.throws(() => rig2d.addBone(rig, { id: "head" }), /E_RIG2D_DUPLICATE_BONE/);
  assert.throws(() => rig2d.addBone(rig, { id: "arm", parentId: "ghost_bone" }), /E_RIG2D_MISSING_PARENT/);
  assert.throws(() => rig2d.reparentBone(rig, "torso", "hair"), /E_RIG2D_CYCLE/);
  assert.throws(() => rig2d.setPose(rig, { head: { rotation: NaN } }), /E_RIG2D_INVALID_POSE/);

  // Attach rigid sprite & bounded deformable mesh
  rig2d.attachSprite(rig, "head", "eyes_neutral", { slot: "eyes", width: 0.8, height: 0.4 });
  rig2d.attachSprite(rig, "hair", "hair_local_sprite", {
    slot: "hair_ribbon",
    width: 0.6,
    height: 1.2,
    deformable: true,
    segmentsX: 4,
    segmentsY: 6,
    influenceBones: ["head", "hair"]
  });

  // Reject remote URLs on sprite or expression
  assert.throws(() => rig2d.attachSprite(rig, "torso", "https://cdn.example.com/a.png"), /E_RIG2D_REMOTE_ASSET_FORBIDDEN/);

  // Out-of-order poseAt(t) determinism + in-place vertex buffer reuse (ZERO per-frame buffer allocations)
  const allocsBefore = rig2d.getDeformStats(rig).vertexBufferAllocations;
  const poseRef = rig2d.poseAt(rig, 1.5);
  const vertsRef = rig2d.getDeformStats(rig).meshes.hair_ribbon.firstVertex.slice();

  rig2d.poseAt(rig, 0.2);
  rig2d.poseAt(rig, 5.0);
  rig2d.poseAt(rig, 3.0);
  const poseRepeat = rig2d.poseAt(rig, 1.5);
  const vertsRepeat = rig2d.getDeformStats(rig).meshes.hair_ribbon.firstVertex.slice();

  assert.deepEqual(poseRepeat, poseRef, "Out-of-order poseAt(1.5) must produce exact identical world bone transforms");
  assert.deepEqual(vertsRepeat, vertsRef, "Deformable mesh vertices must be exact identical for poseAt(1.5)");

  const deformStats = rig2d.getDeformStats(rig);
  assert.equal(deformStats.vertexBufferAllocations, allocsBefore, "Vertex buffers must NOT be reallocated per frame");
  assert.equal(deformStats.meshes.hair_ribbon.sameBufferReused, true);
  assert.equal(deformStats.meshes.hair_ribbon.inPlaceUpdates, 5);

  // Local expression sprite swap & missing-sprite controlled fallback
  const localAssets = { eyes_neutral: { isTexture: false, name: "neutral" }, eyes_happy: { isTexture: false, name: "happy" } };
  const okSwap = rig2d.setExpression(rig, "happy", localAssets);
  assert.equal(okSwap.ok, true);
  assert.equal(okSwap.activeExpression, "happy");

  const fallbackSwap = rig2d.setExpression(rig, "broken", localAssets);
  assert.equal(fallbackSwap.ok, false);
  assert.equal(fallbackSwap.fallbackApplied, true);
  assert.deepEqual(Array.from(fallbackSwap.missingAssets), ["missing_eyes_asset"]);

  const disp = rig2d.disposeRig(rig);
  assert.equal(disp.disposedSprites, 2);
  assert.equal(rig.disposed, true);
  tracker.dispose();
});

// =========================================================================
// 17.7 LOCAL ASSET VAULT JS CONTRACT TESTS (vault.*)
// =========================================================================

test("17.7 vault.* manifest validation, relative-path enforcement, missing-asset & remote-URL rejection", () => {
  const { StudioEngine } = loadEngineSandbox();
  const vault = StudioEngine.createV12VaultNamespace(() => ({ projectId: "demo_proj" }));

  vault.syncManifest({
    format: "codetovideo-assets",
    schemaVersion: 120,
    projectId: "demo_proj",
    assets: [
      { id: "a1", alias: "hero_photo", type: "image", mimeType: "image/png", relativePath: "assets/blobs/abc123.png", sha256: "abc123", sizeBytes: 1024 },
      { id: "a2", alias: "logo_vec", type: "svg", mimeType: "image/svg+xml", relativePath: "assets/blobs/def456.svg", sha256: "def456", sizeBytes: 512 },
      { id: "a3", alias: "bottle_3d", type: "glb", mimeType: "model/gltf-binary", relativePath: "assets/blobs/789aaa.glb", sha256: "789aaa", sizeBytes: 4096 },
      { id: "a4", alias: "broll_clip", type: "video", mimeType: "video/mp4", relativePath: "assets/blobs/999bbb.mp4", sha256: "999bbb", sizeBytes: 8192 }
    ]
  });

  const img = vault.img("hero_photo");
  assert.equal(img.ok, true);
  assert.equal(img.localUrl, "https://appassets.androidplatform.net/project-vault/demo_proj/assets/blobs/abc123.png");
  assert.equal(vault.svg("logo_vec").type, "svg");
  assert.equal(vault.glb("bottle_3d").type, "glb");
  assert.equal(vault.video("broll_clip").type, "video");

  // Missing asset returns explicit structured error, never silently substitutes
  assert.throws(() => vault.img("nonexistent"), /E_VAULT_ASSET_NOT_FOUND/);
  assert.throws(() => vault.glb("hero_photo"), /E_VAULT_TYPE_MISMATCH/);
  assert.throws(() => vault.img("https://cdn.example.com/x.png"), /E_VAULT_UNSAFE_PATH/);
  assert.throws(() => vault.img("../secret.png"), /E_VAULT_UNSAFE_PATH/);

  // Manifest with path traversal or duplicate aliases rejected
  assert.throws(() => StudioEngine.validateV12VaultManifest({
    format: "codetovideo-assets",
    schemaVersion: 120,
    projectId: "p1",
    assets: [{ id: "x", alias: "bad", type: "image", relativePath: "../../etc/passwd" }]
  }), /E_VAULT_UNSAFE_PATH/);

  assert.throws(() => StudioEngine.validateV12VaultManifest({
    format: "codetovideo-assets",
    schemaVersion: 120,
    projectId: "p1",
    assets: [
      { id: "x1", alias: "dup", type: "image", relativePath: "assets/blobs/1.png" },
      { id: "x2", alias: "DUP", type: "image", relativePath: "assets/blobs/2.png" }
    ]
  }), /E_VAULT_DUPLICATE_ALIAS/);
});

// =========================================================================
// 17.9 DETERMINISTIC GLB LOADER & ABSOLUTE-TIME setPoseAt() TESTS (sc.model.*)
// =========================================================================

test("17.9 sc.model.loadVaultGLB offline load, security rejection & order-independent setPoseAt(1.5)", () => {
  const { StudioEngine } = loadEngineSandbox();
  const tracker = StudioEngine.createV12ResourceRegistry("proj_glb", 1);
  const vault = StudioEngine.createV12VaultNamespace(() => ({ projectId: "proj_glb" }));
  const glbBytes = buildTestGlbBuffer();

  vault.syncManifest({
    format: "codetovideo-assets",
    schemaVersion: 120,
    projectId: "proj_glb",
    assets: [
      { id: "m1", alias: "hero_char", type: "glb", mimeType: "model/gltf-binary", relativePath: "assets/blobs/char.glb", sha256: "char", sizeBytes: glbBytes.byteLength }
    ]
  });
  vault.registerLocalPayload("hero_char", glbBytes);

  const modelNs = StudioEngine.createV12ModelNamespace(() => ({ tracker, vault }));

  // Reject remote URLs, external URIs inside GLB, and unbundled extensions
  assert.throws(() => modelNs.loadVaultGLB("https://cdn.example.com/char.glb"), /E_MODEL_REMOTE_FETCH_FORBIDDEN/);
  assert.throws(() => modelNs.loadVaultGLB(buildTestGlbBuffer({ injectExternalUri: true })), /E_MODEL_EXTERNAL_URI_FORBIDDEN/);
  assert.throws(() => modelNs.loadVaultGLB(buildTestGlbBuffer({ injectUnsupportedExt: true })), /E_MODEL_UNSUPPORTED_EXTENSION/);

  const model = modelNs.loadVaultGLB("hero_char");
  assert.equal(model.skeletonCount, 1);
  assert.deepEqual(Array.from(model.clipNames), ["idle"]);

  // Direct call at t = 1.5s
  model.setPoseAt(1.5, "idle");
  const snapDirect = model.getPoseSnapshot();

  // Order-independent verification: 0.2 -> 5.0 -> 3.0 -> 1.5 MUST equal direct 1.5s!
  model.setPoseAt(0.2, "idle");
  const snapAt02 = model.getPoseSnapshot();
  assert.notDeepEqual(snapAt02, snapDirect, "Pose at 0.2s must differ from pose at 1.5s");

  model.setPoseAt(5.0, "idle");
  model.setPoseAt(3.0, "idle");
  model.setPoseAt(1.5, "idle");
  const snapAfterScrub = model.getPoseSnapshot();
  assert.deepEqual(snapAfterScrub, snapDirect, "setPoseAt(1.5, 'idle') must be byte-identical regardless of prior frame order");

  // Missing clipName throws explicit error WITHOUT corrupting existing pose
  assert.throws(() => model.setPoseAt(0.8, "nonexistent_clip"), /E_MODEL_CLIP_NOT_FOUND/);
  assert.deepEqual(model.getPoseSnapshot(), snapDirect, "Failed clip lookup must not partially mutate bone or morph state");

  // Negative / NaN time rejected
  assert.throws(() => model.setPoseAt(-0.1, "idle"), /E_MODEL_INVALID_TIME/);
  assert.throws(() => model.setPoseAt(NaN, "idle"), /E_MODEL_INVALID_TIME/);

  // Clean disposal
  const disp = model.dispose();
  assert.equal(disp.alreadyDisposed, false);
  assert.ok(disp.disposedResources >= 2);
  assert.equal(model.isDisposed(), true);
  tracker.dispose();
});

// =========================================================================
// SECTION 18: GPU RESOURCE STABILITY SOAK TEST (REPEATED LOAD / UNLOAD)
// =========================================================================

test("Section 18 Repeated LookDev + Compositor + Stage25D + Rig2D + GLB load/unload has zero resource growth", () => {
  const { StudioEngine } = loadEngineSandbox();
  const glbBytes = buildTestGlbBuffer();
  const { canvas, ctx } = createCanvas2DStub(180, 320);

  const scriptSource = `
    export function setup(studio) {
      studio.lookdev.configure({ toneMapping: "AGX", exposure: 1.05 });
      studio.ibl.createStudioSoftbox("warm_atelier", { applyToScene: true });
      const ped = new THREE.Mesh(
        sc.geo.sculptedPedestal({ radius: 1.2, height: 0.4 }),
        sc.mat.ceramic({ color: "#f4efe6" })
      );
      studio.scene.add(ped);
      const stage = stage25d.createStage({ baseCameraZ: 5 });
      stage25d.addLayer(stage, { id: "card", z: -1.5, width: 2, height: 1.2 });
      const rig = rig2d.createRig({ id: "char" });
      rig2d.addBone(rig, { id: "root" });
      rig2d.addBone(rig, { id: "tip", parentId: "root", y: 1.0 });
      rig2d.attachSprite(rig, "tip", "local_tex", { slot: "wing", deformable: true });
      studio.state.rig = rig;
      studio.state.model = sc.model.loadVaultGLB("char_glb", { buffer: studio.props.glbBuf });
      studio.scene.add(studio.state.model.scene);
    }
    export function onFrame(state) {
      rig2d.poseAt(state.state.rig, state.sampleTimeSec);
      state.state.model.setPoseAt(state.sampleTimeSec, "idle");
    }
  `;

  for (let cycle = 0; cycle < 6; cycle++) {
    const res = StudioEngine.v12Session.evaluateFrame(canvas, ctx, {
      schemaVersion: 120,
      projectId: "soak_proj_" + cycle,
      sourceBody: scriptSource,
      W: 180,
      H: 320,
      frame: cycle * 3,
      fps: 30,
      D: 3,
      totalFrames: 90,
      seed: 120,
      props: { glbBuf: glbBytes }
    }, false);
    assert.equal(res.schemaVersion, 120);
    const activeCount = StudioEngine.getV12LifecycleState().resources.totalActive;
    assert.ok(activeCount > 0 && activeCount < 64, "Active tracked resources must remain tightly bounded");

    const disposed = StudioEngine.disposeV12Session("soak_cycle_" + cycle);
    assert.equal(disposed.alreadyDisposed, false);
    assert.equal(StudioEngine.getV12LifecycleState().state, "DISPOSED");
  }
});
