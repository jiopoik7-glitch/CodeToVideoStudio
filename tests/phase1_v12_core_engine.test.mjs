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
const STUDIO_JS_SRC = fs.readFileSync(path.join(ROOT, "app/src/main/assets/web/studio.js"), "utf8");

/**
 * Deterministic WebGL2 + Canvas 2D harness for Node verification of Three.js r172+
 * and schemaVersion 120 persistent scene graph execution.
 */
function createWebGL2Stub(options = {}) {
  const {
    maxTextureSize = 8192,
    maxColorAttachments = 8,
    maxSamples = 4,
    extColorBufferFloat = true,
    extColorBufferHalfFloat = true,
    rgba32fComplete = true,
    rgba16fComplete = true,
    depthTextureComplete = true,
    rendererString = "Adreno (TM) 740"
  } = options;

  let boundTexInternalFormat = 0;
  let boundAttachment = 0;

  const gl = {
    VERSION: 0x1f02,
    RENDERER: 0x1f01,
    VENDOR: 0x1f00,
    SHADING_LANGUAGE_VERSION: 0x8b8c,
    MAX_TEXTURE_SIZE: 0x0d33,
    MAX_CUBE_MAP_TEXTURE_SIZE: 0x851c,
    MAX_RENDERBUFFER_SIZE: 0x84e8,
    MAX_VERTEX_ATTRIBS: 0x8869,
    MAX_VERTEX_UNIFORM_VECTORS: 0x8dfb,
    MAX_VARYING_VECTORS: 0x8dfc,
    MAX_FRAGMENT_UNIFORM_VECTORS: 0x8dfd,
    MAX_VERTEX_TEXTURE_IMAGE_UNITS: 0x8b4c,
    MAX_TEXTURE_IMAGE_UNITS: 0x8872,
    MAX_COMBINED_TEXTURE_IMAGE_UNITS: 0x8b4d,
    MAX_COLOR_ATTACHMENTS: 0x8cdf,
    MAX_DRAW_BUFFERS: 0x8824,
    MAX_SAMPLES: 0x8d57,
    FRAMEBUFFER_BINDING: 0x8ca6,
    TEXTURE_2D: 0x0de1,
    FRAMEBUFFER: 0x8d40,
    FRAMEBUFFER_COMPLETE: 0x8cd5,
    FRAMEBUFFER_INCOMPLETE_ATTACHMENT: 0x8cd6,
    TEXTURE_MIN_FILTER: 0x2801,
    TEXTURE_MAG_FILTER: 0x2800,
    TEXTURE_WRAP_S: 0x2802,
    TEXTURE_WRAP_T: 0x2803,
    NEAREST: 0x2600,
    CLAMP_TO_EDGE: 0x812f,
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
    getParameter(p) {
      if (p === 0x1f02) return "WebGL 2.0 (OpenGL ES 3.0 Chromium)";
      if (p === 0x1f01) return rendererString;
      if (p === 0x1f00) return "Qualcomm";
      if (p === 0x8b8c) return "WebGL GLSL ES 3.00";
      if (p === 0x0d33 || p === 0x851c || p === 0x84e8) return maxTextureSize;
      if (p === 0x8cdf || p === 0x8824) return maxColorAttachments;
      if (p === 0x8d57) return maxSamples;
      if (p === 0x8ca6) return null;
      return 32;
    },
    getExtension(name) {
      if (name === "EXT_color_buffer_float") return extColorBufferFloat ? {} : null;
      if (name === "EXT_color_buffer_half_float") return extColorBufferHalfFloat ? {} : null;
      if (name === "OES_texture_float_linear") return {};
      if (name === "OES_texture_half_float_linear") return {};
      if (name === "EXT_texture_filter_anisotropic") return { TEXTURE_MAX_ANISOTROPY_EXT: 0x84fe, MAX_TEXTURE_MAX_ANISOTROPY_EXT: 0x84ff };
      if (name === "WEBGL_compressed_texture_astc") return {};
      if (name === "WEBGL_compressed_texture_etc") return {};
      return null;
    },
    getContextAttributes() {
      return { alpha: true, antialias: true, depth: true, stencil: true, preserveDrawingBuffer: true };
    },
    getShaderPrecisionFormat() {
      return { rangeMin: 127, rangeMax: 127, precision: 23 };
    },
    createTexture() { return { __id: Math.random() }; },
    deleteTexture() {},
    bindTexture() {},
    texParameteri() {},
    texImage2D(_t, _l, internalFormat) {
      boundTexInternalFormat = internalFormat;
    },
    texImage3D() {},
    texSubImage2D() {},
    texSubImage3D() {},
    texStorage2D() {},
    texStorage3D() {},
    createFramebuffer() { return { __id: Math.random() }; },
    deleteFramebuffer() {},
    bindFramebuffer() {},
    framebufferTexture2D(_t, attachment) {
      boundAttachment = attachment;
    },
    checkFramebufferStatus() {
      if (boundAttachment === 0x8d00) {
        return depthTextureComplete ? 0x8cd5 : 0x8cd6;
      }
      if (boundTexInternalFormat === 0x8814) {
        return rgba32fComplete ? 0x8cd5 : 0x8cd6;
      }
      if (boundTexInternalFormat === 0x881a) {
        return rgba16fComplete ? 0x8cd5 : 0x8cd6;
      }
      return 0x8cd5;
    },
    createRenderbuffer() { return {}; },
    deleteRenderbuffer() {},
    bindRenderbuffer() {},
    renderbufferStorage() {},
    renderbufferStorageMultisample() {},
    framebufferRenderbuffer() {},
    createBuffer() { return {}; },
    deleteBuffer() {},
    bindBuffer() {},
    bufferData() {},
    bufferSubData() {},
    createShader() { return {}; },
    deleteShader() {},
    shaderSource() {},
    compileShader() {},
    getShaderParameter() { return true; },
    getShaderInfoLog() { return ""; },
    createProgram() { return {}; },
    deleteProgram() {},
    attachShader() {},
    linkProgram() {},
    useProgram() {},
    getProgramParameter() { return true; },
    getProgramInfoLog() { return ""; },
    getAttribLocation() { return 0; },
    getUniformLocation() { return {}; },
    enableVertexAttribArray() {},
    disableVertexAttribArray() {},
    vertexAttribPointer() {},
    vertexAttribDivisor() {},
    createVertexArray() { return {}; },
    deleteVertexArray() {},
    bindVertexArray() {},
    drawArrays() {},
    drawElements() {},
    drawArraysInstanced() {},
    drawElementsInstanced() {},
    drawBuffers() {},
    blitFramebuffer() {},
    readBuffer() {},
    activeTexture() {},
    pixelStorei() {},
    viewport() {},
    scissor() {},
    enable() {},
    disable() {},
    clear() {},
    clearColor() {},
    clearDepth() {},
    clearStencil() {},
    colorMask() {},
    depthMask() {},
    depthFunc() {},
    cullFace() {},
    frontFace() {},
    blendFunc() {},
    blendFuncSeparate() {},
    blendEquation() {},
    blendEquationSeparate() {},
    lineWidth() {},
    polygonOffset() {},
    stencilMask() {},
    stencilFunc() {},
    stencilOp() {},
    generateMipmap() {},
    uniform1i() {},
    uniform1f() {},
    uniform2f() {},
    uniform3f() {},
    uniform4f() {},
    uniformMatrix3fv() {},
    uniformMatrix4fv() {},
    uniform1fv() {},
    uniform2fv() {},
    uniform3fv() {},
    uniform4fv() {},
    isContextLost() { return false; }
  };
  return gl;
}

/**
 * Deterministic software Canvas 2D + WebGL canvas pair that hashes rendered scene state
 * into actual RGBA pixel bytes so pixel-level determinism and temporal accumulation
 * averaging are truly verified end-to-end.
 */
function createDeterministicSandbox(glOptions = {}) {
  const glStub = createWebGL2Stub(glOptions);
  let lastRenderedSignature = { r: 16, g: 32, b: 48, a: 255 };
  let webglRenderCalls = 0;
  let webglRendererDisposes = 0;

  function makePixelCanvas(initW = 64, initH = 64) {
    let W = initW;
    let H = initH;
    let pixels = new Uint8ClampedArray(W * H * 4);
    const listeners = new Map();

    const resize = (nw, nh) => {
      const rw = Math.max(1, nw | 0);
      const rh = Math.max(1, nh | 0);
      if (rw !== W || rh !== H) {
        W = rw;
        H = rh;
        pixels = new Uint8ClampedArray(W * H * 4);
      }
    };

    const ctx2d = {
      setTransform() {},
      clearRect() { pixels.fill(0); },
      fillRect() {},
      drawImage(src) {
        const sig = src && src.__pixelSignature ? src.__pixelSignature : lastRenderedSignature;
        for (let i = 0; i < pixels.length; i += 4) {
          const pxIdx = (i >> 2);
          pixels[i] = Math.max(0, Math.min(255, (sig.r + (pxIdx % 7)) & 255));
          pixels[i + 1] = Math.max(0, Math.min(255, (sig.g + ((pxIdx >> 2) % 5)) & 255));
          pixels[i + 2] = Math.max(0, Math.min(255, sig.b & 255));
          pixels[i + 3] = 255;
        }
      },
      getImageData() {
        return { width: W, height: H, data: new Uint8ClampedArray(pixels) };
      },
      putImageData(imgData) {
        if (imgData && imgData.data) {
          pixels = new Uint8ClampedArray(imgData.data);
        }
      },
      measureText(s) { return { width: String(s || "").length * 8 }; }
    };

    const canvas = {
      get width() { return W; },
      set width(v) { resize(v, H); },
      get height() { return H; },
      set height(v) { resize(W, v); },
      style: {},
      __pixelSignature: { r: 16, g: 32, b: 48, a: 255 },
      getContext(kind) {
        if (kind === "2d") return ctx2d;
        return glStub;
      },
      addEventListener(type, fn) {
        if (!listeners.has(type)) listeners.set(type, new Set());
        listeners.get(type).add(fn);
      },
      removeEventListener(type, fn) {
        if (listeners.has(type)) listeners.get(type).delete(fn);
      },
      dispatchEvent(ev) {
        const set = listeners.get(ev.type);
        if (set) {
          for (const fn of set) fn(ev);
        }
      }
    };
    return canvas;
  }

  class ImageDataPolyfill {
    constructor(data, w, h) {
      this.data = data;
      this.width = w;
      this.height = h;
    }
  }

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
    WeakSet,
    WeakMap,
    Promise,
    Error,
    TypeError,
    RangeError,
    Float32Array,
    Int32Array,
    Uint8Array,
    Uint8ClampedArray,
    Uint16Array,
    Uint32Array,
    ArrayBuffer,
    DataView,
    JSON,
    RegExp,
    ImageData: ImageDataPolyfill,
    performance: { now: () => Date.now() },
    setTimeout,
    clearTimeout,
    document: {
      createElement(tag) {
        if (tag === "canvas") return makePixelCanvas(64, 64);
        return { style: {} };
      },
      getElementById() { return null; }
    },
    window: null,
    self: null,
    globalThis: null
  };
  sandbox.window = sandbox;
  sandbox.self = sandbox;
  sandbox.globalThis = sandbox;

  const ctx = vm.createContext(sandbox);
  vm.runInContext(THREE_SRC, ctx, { filename: "three.min.js" });
  vm.runInContext(LOADERS_SRC, ctx, { filename: "three-loaders.min.js" });

  // Wrap THREE.WebGLRenderer so real Three.js r172 objects (Scene, Camera, Mesh, InstancedMesh,
  // MeshPhysicalMaterial, PMREMGenerator, BufferGeometry) run natively while render() computes
  // a deterministic pixel signature from actual scene world matrices, material colors & camera pose.
  const RealTHREE = sandbox.THREE;
  const OrigWebGLRenderer = RealTHREE.WebGLRenderer;
  class InstrumentedWebGLRenderer {
    constructor(params = {}) {
      this.domElement = params.canvas || makePixelCanvas(64, 64);
      this.shadowMap = { enabled: false, type: RealTHREE.PCFSoftShadowMap };
      this.toneMapping = RealTHREE.NoToneMapping;
      this.toneMappingExposure = 1.0;
      this.outputColorSpace = RealTHREE.SRGBColorSpace;
      this.info = {
        render: { calls: 0, triangles: 0 },
        memory: { geometries: 0, textures: 0 }
      };
      this._width = this.domElement.width || 64;
      this._height = this.domElement.height || 64;
    }
    getContext() { return glStub; }
    setPixelRatio() {}
    setSize(w, h) {
      this._width = w;
      this._height = h;
      this.domElement.width = w;
      this.domElement.height = h;
    }
    setRenderTarget() {}
    setClearColor() {}
    clear() {}
    render(scene, camera) {
      webglRenderCalls++;
      scene.updateMatrixWorld(true);
      camera.updateMatrixWorld(true);
      let accR = Math.round((camera.position.x * 13 + camera.position.z * 7 + 80));
      let accG = Math.round((camera.position.y * 19 + 60));
      let accB = 40;
      let calls = 0;
      let tris = 0;
      let geos = 0;
      scene.traverse((obj) => {
        if (obj.isMesh) {
          calls++;
          geos++;
          if (obj.geometry && obj.geometry.attributes && obj.geometry.attributes.position) {
            tris += Math.floor(obj.geometry.attributes.position.count / 3);
          }
          accR += Math.round(obj.position.x * 23 + obj.rotation.y * 31);
          accG += Math.round(obj.position.y * 29 + obj.scale.x * 17);
          if (obj.material && obj.material.color) {
            accB += Math.round(obj.material.color.r * 100 + (obj.material.roughness || 0) * 50);
          }
          if (obj.isInstancedMesh && obj.instanceMatrix && obj.instanceMatrix.array) {
            accB += Math.round(obj.instanceMatrix.array[12] * 11 + obj.instanceMatrix.array[13] * 13);
          }
        }
      });
      this.info.render.calls = calls;
      this.info.render.triangles = tris;
      this.info.memory.geometries = geos;
      const sig = {
        r: ((accR % 256) + 256) % 256,
        g: ((accG % 256) + 256) % 256,
        b: ((accB % 256) + 256) % 256,
        a: 255
      };
      this.domElement.__pixelSignature = sig;
      lastRenderedSignature = sig;
    }
    dispose() {
      webglRendererDisposes++;
    }
  }
  RealTHREE.WebGLRenderer = InstrumentedWebGLRenderer;
  RealTHREE.__OrigWebGLRenderer = OrigWebGLRenderer;

  // Deterministic lightweight PMREMGenerator stub for Node (real PMREMGenerator runs on WebGL2 GPU)
  RealTHREE.PMREMGenerator = class MockPMREMGenerator {
    constructor(renderer) {
      this._renderer = renderer;
      this.disposed = false;
    }
    compileEquirectangularShader() {}
    fromScene() {
      const tex = new RealTHREE.Texture();
      tex.isTexture = true;
      return {
        isWebGLRenderTarget: true,
        width: 256,
        height: 256,
        texture: tex,
        disposed: false,
        dispose() { this.disposed = true; tex.dispose(); }
      };
    }
    dispose() { this.disposed = true; }
  };

  vm.runInContext(ENGINE_SRC, ctx, { filename: "studio-engine.js" });

  return {
    sandbox,
    THREE: RealTHREE,
    StudioEngine: sandbox.StudioEngine,
    makePixelCanvas,
    getStats: () => ({ webglRenderCalls, webglRendererDisposes })
  };
}

// ===========================================================================
// 8.3 THREE.JS r172+ REGRESSION, OFFLINE ADDONS & CAPABILITY PROBING TESTS
// ===========================================================================

test("Phase1-8.3: Bundled Three.js is r172+ offline with AgX, SRGBColorSpace, addons, and zero CDN refs", () => {
  const { THREE, StudioEngine } = createDeterministicSandbox();
  assert.ok(Number(THREE.REVISION) >= 170, `Expected THREE.REVISION >= 170, got ${THREE.REVISION}`);
  assert.equal(THREE.REVISION, "172");
  assert.notEqual(THREE.AgXToneMapping, undefined, "AgXToneMapping must exist in Three.js r172");
  assert.equal(THREE.SRGBColorSpace, "srgb");

  // Local addons bundled in three-loaders.min.js without duplicate Three.js core
  assert.equal(typeof THREE.GLTFLoader, "function", "THREE.GLTFLoader must be bundled offline");
  assert.equal(typeof THREE.RGBELoader, "function", "THREE.RGBELoader must be bundled offline");
  assert.equal(typeof THREE.HDRLoader, "function", "THREE.HDRLoader alias must be available");
  assert.equal(typeof THREE.BufferGeometryUtils?.mergeGeometries, "function", "BufferGeometryUtils must be bundled offline");
  assert.equal(typeof THREE.RoomEnvironment, "function", "RoomEnvironment must be bundled offline");

  // Verify zero CDN URLs in Three.js bundles
  assert.equal(/https?:\/\/(?:cdn|unpkg|jsdelivr|esm\.sh)/i.test(THREE_SRC), false);
  assert.equal(/https?:\/\/(?:cdn|unpkg|jsdelivr|esm\.sh)/i.test(LOADERS_SRC), false);

  // Verify centralized r172 compatibility adapter methods
  assert.equal(StudioEngine.threeR172Compat.getRevision(), "172");
  assert.equal(StudioEngine.threeR172Compat.isR170Plus(), true);
  const legacyPtLight = new THREE.PointLight(0xffffff, 1);
  StudioEngine.threeR172Compat.calibrateLightForSchema(legacyPtLight, 115, {});
  assert.equal(legacyPtLight.decay, 0, "Legacy schema < 120 point lights should calibrate decay=0 under r172");
  const v12PtLight = new THREE.PointLight(0xffffff, 1);
  StudioEngine.threeR172Compat.calibrateLightForSchema(v12PtLight, 120, {});
  assert.equal(v12PtLight.decay, 2, "Schema 120 point lights must preserve physical decay=2");
});

test("Phase1-8.3: Capability probing derives quality tiers strictly from real WebGL2 probes & FBO completeness", () => {
  const { StudioEngine } = createDeterministicSandbox();

  const ultraCaps = StudioEngine.detectRendererCapabilities(createWebGL2Stub({
    maxTextureSize: 8192,
    maxColorAttachments: 8,
    maxSamples: 4,
    rgba32fComplete: true,
    rgba16fComplete: true,
    depthTextureComplete: true,
    rendererString: "Adreno (TM) 740"
  }));
  assert.equal(ultraCaps.webglVersion, 2);
  assert.equal(ultraCaps.renderTargets.rgba32fComplete, true);
  assert.equal(ultraCaps.renderTargets.rgba16fComplete, true);
  assert.equal(ultraCaps.renderTargets.depthTextureComplete, true);
  assert.equal(ultraCaps.qualityTier, "CINEMA_ULTRA");

  const highCaps = StudioEngine.detectRendererCapabilities(createWebGL2Stub({
    maxTextureSize: 4096,
    maxColorAttachments: 4,
    maxSamples: 4,
    extColorBufferFloat: false,
    extColorBufferHalfFloat: true,
    rgba32fComplete: false,
    rgba16fComplete: true,
    rendererString: "Mali-G78"
  }));
  assert.equal(highCaps.renderTargets.rgba32fComplete, false);
  assert.equal(highCaps.renderTargets.rgba16fComplete, true);
  assert.equal(highCaps.qualityTier, "MOBILE_HIGH");

  const balancedCaps = StudioEngine.detectRendererCapabilities(createWebGL2Stub({
    maxTextureSize: 2048,
    maxColorAttachments: 4,
    extColorBufferFloat: false,
    extColorBufferHalfFloat: false,
    rgba32fComplete: false,
    rgba16fComplete: false,
    rendererString: "Mali-G57"
  }));
  assert.equal(balancedCaps.qualityTier, "MOBILE_BALANCED");

  const unavailableCaps = StudioEngine.detectRendererCapabilities(null);
  assert.equal(unavailableCaps.webglVersion, 0);
  assert.equal(unavailableCaps.qualityTier, "MOBILE_LOW");
});

test("Phase1-8.3: Offline procedural PMREM IBL presets, MeshPhysicalMaterial, and procedural geo factory work cleanly", () => {
  const { THREE, StudioEngine } = createDeterministicSandbox();
  const tracker = StudioEngine.createV12ResourceRegistry("proj_pbr", 1);
  const renderer = new THREE.WebGLRenderer({ canvas: { width: 64, height: 64 } });

  const presets = [
    "studio_softbox",
    "golden_cyclorama",
    "dark_gallery",
    "overcast_sky",
    "neon_cyber",
    "warm_atelier"
  ];
  for (const preset of presets) {
    const ibl = StudioEngine.createV12ProceduralIbl(renderer, preset, tracker);
    assert.ok(ibl && ibl.texture, `Preset ${preset} must generate PMREM texture`);
    assert.equal(ibl.preset, preset);
  }

  const geoFactory = StudioEngine.createV12GeoFactory(tracker);
  const geos = [
    geoFactory.beveledBox(1, 1, 1, 0.1, 3),
    geoFactory.latheProfile([[0.05, -0.5], [0.4, 0], [0.2, 0.5]], 24),
    geoFactory.extrudedShape([[-0.5, -0.5], [0.5, -0.5], [0, 0.5]], { depth: 0.2 }),
    geoFactory.tubeSpline([[-1, 0, 0], [0, 0.5, 0], [1, 0, 0]], { radius: 0.08 }),
    geoFactory.chamferCylinder(0.5, 1.0, 0.08, 24),
    geoFactory.studioCyclorama({ width: 12, depth: 8, height: 6 }),
    geoFactory.pedestal(1.0, 0.4, 0.05)
  ];
  for (const g of geos) {
    assert.ok(g && g.isBufferGeometry, "Procedural factory must return BufferGeometry");
    assert.ok(g.attributes.position.count > 0, "Geometry must have non-empty vertex buffer");
  }

  assert.ok(tracker.estimateGpuMemoryBytes() > 0, "GPU memory estimate must reflect tracked buffers");
  const disp = tracker.dispose();
  assert.equal(disp.alreadyDisposed, false);
  assert.equal(tracker.getCounts().totalActive, 0);
});

// ===========================================================================
// 8.1 PERSISTENT SCENE GRAPH LIFECYCLE TESTS (schemaVersion 120)
// ===========================================================================

test("Phase1-8.1: setup() runs exactly once per project across non-linear scrubbing; both module-export and studio.setup styles deduplicate", async () => {
  const { StudioEngine, makePixelCanvas } = createDeterministicSandbox();
  const canvas = makePixelCanvas(64, 64);

  // 1) ES Module export style
  const moduleScript = `
    export function setup(studio) {
      studio.state.setupCalls = (studio.state.setupCalls || 0) + 1;
      const geo = studio.geo.beveledBox(1, 1, 1, 0.1, 2);
      const mat = studio.mat.physical({ color: "#e85d3f", roughness: 0.25, metalness: 0.4 });
      const mesh = new THREE.Mesh(geo, mat);
      studio.scene.add(mesh);
      studio.state.hero = mesh;
      studio.setEnvironment("studio_softbox", { exposure: 1.1 });
    }
    export function onFrame(state) {
      state.state.hero.rotation.y = state.timeSec * 1.5;
      state.state.hero.position.x = Math.sin(state.timeSec) * 0.5;
    }
  `;

  const scrubOrder = [0, 30, 5, 90, 30, 1, 89, 0];
  for (const frame of scrubOrder) {
    const res = await StudioEngine.renderPreviewToCanvas(canvas, {
      schemaVersion: 120,
      projectId: "proj_scrub_export",
      sourceBody: moduleScript,
      width: 64,
      height: 64,
      frame,
      fps: 30,
      totalFrames: 120,
      seed: 42
    });
    assert.equal(res.schemaVersion, 120);
    assert.equal(res.runtimeMode, "v12-persistent");
    assert.equal(res.telemetry.setupCount, 1, `setup() must execute exactly once at frame ${frame}`);
  }
  assert.equal(StudioEngine.getV12LifecycleState().state, "READY");
  assert.equal(StudioEngine.getV12LifecycleState().setupCount, 1);
  assert.equal(StudioEngine.getV12LifecycleState().frameCount, scrubOrder.length);

  // 2) studio.setup / studio.onFrame registration style
  const registerScript = `
    studio.setup((ctx) => {
      ctx.state.setupInvocations = (ctx.state.setupInvocations || 0) + 1;
      ctx.state.box = new THREE.Mesh(new THREE.BoxGeometry(1, 1, 1), ctx.mat.physical({ color: "#4aa3ff" }));
      ctx.scene.add(ctx.state.box);
    });
    studio.onFrame((st) => {
      st.state.box.rotation.x = st.timeSec;
    });
  `;
  const r1 = await StudioEngine.renderPreviewToCanvas(canvas, {
    schemaVersion: 120,
    projectId: "proj_register_style",
    sourceBody: registerScript,
    width: 64,
    height: 64,
    frame: 0,
    fps: 30,
    totalFrames: 60
  });
  assert.equal(r1.telemetry.setupCount, 1);

  // 3) Mixed style (both export and studio.setup/onFrame) must NEVER double-invoke
  const mixedScript = `
    export function setup(s) {
      s.state.calls = (s.state.calls || 0) + 1;
      s.state.m = new THREE.Mesh(new THREE.BoxGeometry(1, 1, 1), s.mat.physical({ color: "#22cc88" }));
      s.scene.add(s.state.m);
    }
    studio.setup((s) => {
      s.state.calls = (s.state.calls || 0) + 100;
    });
    export function onFrame(st) {
      st.state.m.rotation.z = st.timeSec;
      st.state.frameInvocations = (st.state.frameInvocations || 0) + 1;
    }
    studio.onFrame((st) => {
      st.state.frameInvocations = (st.state.frameInvocations || 0) + 100;
    });
  `;
  const rMix = await StudioEngine.renderPreviewToCanvas(canvas, {
    schemaVersion: 120,
    projectId: "proj_mixed_dedup",
    sourceBody: mixedScript,
    width: 64,
    height: 64,
    frame: 5,
    fps: 30,
    totalFrames: 60
  });
  assert.equal(rMix.telemetry.setupCount, 1);
  assert.equal(StudioEngine.v12Session.getActiveScene().children.length, 1);

  // Explicit disposal is idempotent
  const d1 = StudioEngine.disposeV12Session("test_done");
  assert.equal(d1.alreadyDisposed, false);
  const d2 = StudioEngine.disposeV12Session("test_done_again");
  assert.equal(d2.alreadyDisposed, true);
  assert.equal(StudioEngine.getV12LifecycleState().state, "DISPOSED");
});

test("Phase1-8.1: Simulated webglcontextlost suspends rendering and webglcontextrestored rebuilds scene cleanly", async () => {
  const { StudioEngine, makePixelCanvas } = createDeterministicSandbox();
  const canvas = makePixelCanvas(64, 64);
  const events = [];
  StudioEngine.v12Session.setBridgeEventListener((ev) => events.push(ev));

  const script = `
    export function setup(studio) {
      studio.state.mesh = new THREE.Mesh(studio.geo.pedestal(1, 0.4, 0.05), studio.mat.physical({ color: "#f59e0b" }));
      studio.scene.add(studio.state.mesh);
    }
    export function onFrame(state) {
      state.state.mesh.rotation.y = state.timeSec;
    }
  `;

  await StudioEngine.renderPreviewToCanvas(canvas, {
    schemaVersion: 120,
    projectId: "proj_ctx_loss",
    sourceBody: script,
    width: 64,
    height: 64,
    frame: 10,
    fps: 30,
    totalFrames: 90
  });
  const genBefore = StudioEngine.getV12LifecycleState().contextGeneration;
  assert.equal(StudioEngine.getV12LifecycleState().state, "READY");

  // Trigger webglcontextlost with preventDefault verification
  let defaultPrevented = false;
  assert.equal(StudioEngine.v12Session.triggerContextLost({ preventDefault() { defaultPrevented = true; } }), true);
  assert.equal(defaultPrevented, true, "webglcontextlost handler MUST call event.preventDefault()");
  assert.equal(StudioEngine.getV12LifecycleState().state, "CONTEXT_LOST");
  assert.ok(StudioEngine.getV12LifecycleState().contextGeneration > genBefore);

  // Frame evaluation while context is lost must suspend cleanly without crashing
  const suspendedRes = await StudioEngine.renderPreviewToCanvas(canvas, {
    schemaVersion: 120,
    projectId: "proj_ctx_loss",
    sourceBody: script,
    width: 64,
    height: 64,
    frame: 11,
    fps: 30,
    totalFrames: 90
  });
  assert.equal(suspendedRes.suspended, true);
  assert.equal(suspendedRes.lifecycleState, "CONTEXT_LOST");

  // Trigger webglcontextrestored -> transitions RESTORING -> READY and re-runs setup()
  assert.equal(StudioEngine.v12Session.triggerContextRestored(), true);
  assert.equal(StudioEngine.getV12LifecycleState().state, "READY");
  assert.equal(StudioEngine.getV12LifecycleState().setupCount, 1);

  const lostEvent = events.find((e) => e.type === "runtime.contextLost");
  const restoredEvent = events.find((e) => e.type === "runtime.contextRestored");
  assert.ok(lostEvent && lostEvent.protocolVersion === 120);
  assert.ok(restoredEvent && restoredEvent.protocolVersion === 120);

  // Normal frame rendering resumes cleanly
  const resumed = await StudioEngine.renderPreviewToCanvas(canvas, {
    schemaVersion: 120,
    projectId: "proj_ctx_loss",
    sourceBody: script,
    width: 64,
    height: 64,
    frame: 12,
    fps: 30,
    totalFrames: 90
  });
  assert.equal(resumed.suspended, undefined);
  assert.equal(resumed.telemetry.lifecycleState, "READY");
});

test("Phase1-8.1: Failed setup() cleans up partial allocations, enters FAILED state, and allows recovery on next valid project", async () => {
  const { StudioEngine, makePixelCanvas } = createDeterministicSandbox();
  const canvas = makePixelCanvas(64, 64);

  const failingScript = `
    export function setup(studio) {
      studio.geo.beveledBox(1, 1, 1, 0.1, 2);
      throw new Error("Simulated setup explosion");
    }
    export function onFrame() {}
  `;

  await assert.rejects(
    () => StudioEngine.renderPreviewToCanvas(canvas, {
      schemaVersion: 120,
      projectId: "proj_fail",
      sourceBody: failingScript,
      width: 64,
      height: 64,
      frame: 0,
      fps: 30,
      totalFrames: 30
    }),
    /Simulated setup explosion/
  );
  assert.equal(StudioEngine.getV12LifecycleState().state, "FAILED");

  // Subsequent valid project recovers cleanly to READY
  const okScript = `
    export function setup(studio) {
      studio.scene.add(new THREE.Mesh(new THREE.BoxGeometry(1, 1, 1), studio.mat.physical({ color: "#38bdf8" })));
    }
    export function onFrame() {}
  `;
  const ok = await StudioEngine.renderPreviewToCanvas(canvas, {
    schemaVersion: 120,
    projectId: "proj_recover",
    sourceBody: okScript,
    width: 64,
    height: 64,
    frame: 0,
    fps: 30,
    totalFrames: 30
  });
  assert.equal(ok.telemetry.lifecycleState, "READY");
});

test("Phase1-8.1: Legacy schemaVersion 115 project remains completely unaffected by v12 dispatch", async () => {
  const { StudioEngine, makePixelCanvas } = createDeterministicSandbox();
  const canvas = makePixelCanvas(64, 64);
  const legacyScript = `
    ctx.fillStyle = "#112233";
    ctx.fillRect(0, 0, W, H);
    ctx.fillStyle = "#ff4466";
    ctx.fillRect(10, 10, 40, 40);
  `;
  const res = await StudioEngine.renderPreviewToCanvas(canvas, {
    schemaVersion: 115,
    sourceBody: legacyScript,
    width: 64,
    height: 64,
    frame: 0,
    fps: 30,
    totalFrames: 60
  });
  assert.equal(res.runtimeMode, "studio-v6");
  assert.notEqual(res.schemaVersion, 120);
});

// ===========================================================================
// 8.2 DETERMINISM TESTS — NON-LINEAR SCRUBBING + INSTANCED MESH + PIXELS
// ===========================================================================

test("Phase1-8.2: Non-linear frame sequence [0, 30, 5, 90, 30, 1, 89, 0] produces exact identical transforms, InstancedMesh buffers, and pixels", async () => {
  const { StudioEngine, makePixelCanvas } = createDeterministicSandbox();
  const canvas = makePixelCanvas(32, 32);

  const deterministicScene = `
    export function setup(studio) {
      const heroGeo = studio.geo.beveledBox(1.2, 0.8, 0.5, 0.1, 2);
      const heroMat = studio.mat.physical({ color: "#3b82f6", roughness: 0.3, metalness: 0.2 });
      const hero = new THREE.Mesh(heroGeo, heroMat);
      studio.scene.add(hero);

      const instGeo = new THREE.BoxGeometry(0.15, 0.15, 0.15);
      const instMat = studio.mat.physical({ color: "#eab308", roughness: 0.4 });
      const inst = new THREE.InstancedMesh(instGeo, instMat, 8);
      studio.scene.add(inst);

      studio.state.hero = hero;
      studio.state.heroMat = heroMat;
      studio.state.inst = inst;
      studio.state.dummy = new THREE.Object3D();
    }
    export function onFrame(state) {
      const t = state.sampleTimeSec;
      const hero = state.state.hero;
      hero.position.set(Math.sin(t * 2.0) * 1.4, Math.cos(t * 1.3) * 0.6, Math.sin(t * 0.7) * 0.5);
      hero.rotation.set(t * 0.8, t * 1.4, t * 0.3);
      hero.scale.setScalar(1.0 + 0.15 * Math.sin(t * 3.0));

      state.state.heroMat.roughness = 0.2 + 0.5 * (0.5 + 0.5 * Math.sin(t * 2.5));
      state.state.heroMat.color.setHSL((t * 0.2) % 1, 0.7, 0.5);

      state.camera.position.set(Math.sin(t * 0.5) * 3.0, 1.2 + Math.cos(t) * 0.4, 5.0 + Math.cos(t * 0.5));
      state.camera.lookAt(0, 0, 0);

      const dummy = state.state.dummy;
      const inst = state.state.inst;
      for (let i = 0; i < 8; i++) {
        const ang = t * 1.2 + (i * Math.PI * 2) / 8;
        dummy.position.set(Math.cos(ang) * 2.0, Math.sin(ang * 2.0) * 0.5, Math.sin(ang) * 2.0);
        dummy.rotation.set(ang, ang * 0.5, 0);
        dummy.updateMatrix();
        inst.setMatrixAt(i, dummy.matrix);
      }
      inst.instanceMatrix.needsUpdate = true;
    }
  `;

  const sequence = [0, 30, 5, 90, 30, 1, 89, 0];
  const snapshots = new Map();

  for (const frame of sequence) {
    const res = await StudioEngine.renderExportFrame({
      schemaVersion: 120,
      projectId: "proj_determinism",
      sourceBody: deterministicScene,
      width: 32,
      height: 32,
      frame,
      fps: 30,
      totalFrames: 120,
      seed: 1337,
      temporalSampleCount: 1
    });

    const scene = StudioEngine.v12Session.getActiveScene();
    const camera = StudioEngine.v12Session.getActiveCamera();
    const hero = scene.children[0];
    const inst = scene.children[1];

    const snap = {
      heroPos: [hero.position.x, hero.position.y, hero.position.z],
      heroRot: [hero.rotation.x, hero.rotation.y, hero.rotation.z],
      heroRoughness: hero.material.roughness,
      camMatrix: Array.from(camera.matrixWorld.elements),
      instMatrix: Array.from(inst.instanceMatrix.array),
      pixels: Array.from(new Uint8Array(res.buffer))
    };

    if (snapshots.has(frame)) {
      const prev = snapshots.get(frame);
      assert.deepEqual(snap.heroPos, prev.heroPos, `Hero position diverged on repeat of frame ${frame}`);
      assert.deepEqual(snap.heroRot, prev.heroRot, `Hero rotation diverged on repeat of frame ${frame}`);
      assert.equal(snap.heroRoughness, prev.heroRoughness, `Material roughness diverged on repeat of frame ${frame}`);
      assert.deepEqual(snap.camMatrix, prev.camMatrix, `Camera matrix diverged on repeat of frame ${frame}`);
      assert.deepEqual(snap.instMatrix, prev.instMatrix, `InstancedMesh matrix buffer diverged on repeat of frame ${frame}`);
      assert.deepEqual(snap.pixels, prev.pixels, `Rendered pixel buffer diverged on repeat of frame ${frame}`);
    } else {
      snapshots.set(frame, snap);
    }
  }
  assert.ok(snapshots.has(0) && snapshots.has(30));
});

test("Phase1-8.2: validateV12FrameState rejects NaN, Infinity, negative frameIndex, and invalid sampleIndex", () => {
  const { StudioEngine } = createDeterministicSandbox();
  const valid = {
    schemaVersion: 120,
    projectId: "p1",
    frameIndex: 10,
    timeSec: 10 / 30,
    fps: 30,
    durationInFrames: 120,
    renderMode: "VIEWPORT_PREVIEW",
    sampleIndex: 0,
    sampleCount: 1,
    sampleTimeSec: 10 / 30,
    qualityTier: "MOBILE_HIGH"
  };
  assert.equal(StudioEngine.validateV12FrameState(valid).frameIndex, 10);
  assert.throws(() => StudioEngine.validateV12FrameState({ ...valid, timeSec: NaN }), /E_V12_INVALID_FRAME_STATE/);
  assert.throws(() => StudioEngine.validateV12FrameState({ ...valid, fps: Infinity }), /E_V12_INVALID_FRAME_STATE/);
  assert.throws(() => StudioEngine.validateV12FrameState({ ...valid, frameIndex: -1 }), /E_V12_INVALID_FRAME_STATE/);
  assert.throws(() => StudioEngine.validateV12FrameState({ ...valid, sampleIndex: 2, sampleCount: 1 }), /E_V12_INVALID_FRAME_STATE/);
});

// ===========================================================================
// 8.4 DUAL-SPEED MODE & TEMPORAL ACCUMULATION TESTS
// ===========================================================================

test("Phase1-8.4: VIEWPORT_PREVIEW scales resolution dynamically while CINEMA_EXPORT always enforces fixed output resolution", async () => {
  const { StudioEngine, makePixelCanvas } = createDeterministicSandbox();
  const canvas = makePixelCanvas(360, 640);

  const script = `
    export function setup(studio) {
      studio.state.box = new THREE.Mesh(new THREE.BoxGeometry(1, 1, 1), studio.mat.physical({ color: "#a855f7" }));
      studio.scene.add(studio.state.box);
    }
    export function onFrame(state) {
      state.state.box.rotation.y = state.sampleTimeSec * 2;
    }
  `;

  // Preview at 360x640 on CINEMA_ULTRA (scale 0.75 -> 270x480)
  const preview = await StudioEngine.renderPreviewToCanvas(canvas, {
    schemaVersion: 120,
    projectId: "proj_dual_speed",
    sourceBody: script,
    width: 360,
    height: 640,
    frame: 4,
    fps: 30,
    totalFrames: 60
  });
  assert.equal(preview.telemetry.renderMode, "VIEWPORT_PREVIEW");
  assert.equal(preview.telemetry.outputWidth, 360);
  assert.equal(preview.telemetry.outputHeight, 640);
  assert.ok(preview.telemetry.renderWidth < 360 && preview.telemetry.renderHeight < 640, "Preview must render at scaled resolution");
  assert.equal(preview.telemetry.activeSampleCount, 1);

  // Export at 360x640 MUST render at exact 360x640 (never inherit viewport preview scale!)
  const exp = await StudioEngine.renderExportFrame({
    schemaVersion: 120,
    projectId: "proj_dual_speed",
    sourceBody: script,
    width: 360,
    height: 640,
    frame: 4,
    fps: 30,
    totalFrames: 60,
    temporalSampleCount: 4,
    shutterAngle: 180
  });
  assert.equal(exp.telemetry.renderMode, "CINEMA_EXPORT");
  assert.equal(exp.telemetry.renderWidth, 360);
  assert.equal(exp.telemetry.renderHeight, 640);
  assert.equal(exp.telemetry.resolutionScale, 1.0);
  assert.equal(exp.telemetry.requestedSampleCount, 4);
  assert.equal(exp.telemetry.activeSampleCount, 4);
  assert.equal(exp.telemetry.accumulationFormat, "RGBA32F");
  assert.equal(exp.buffer.byteLength, 360 * 640 * 4);
});

test("Phase1-8.4: Temporal accumulation 1x/4x/8x uses deterministic Halton(2,3) weights summing to 1.0, zero cross-frame carry-over, and honest fallback", async () => {
  const { StudioEngine } = createDeterministicSandbox();

  // Verify Halton schedule math for 1x, 4x, 8x
  for (const count of [1, 4, 8]) {
    const sA = StudioEngine.computeV12TemporalSampleSchedule(15, 30, count, 180);
    const sB = StudioEngine.computeV12TemporalSampleSchedule(15, 30, count, 180);
    assert.equal(sA.length, count);
    assert.deepEqual(sA, sB, `Schedule for ${count}x must be strictly deterministic`);
    const weightSum = sA.reduce((acc, s) => acc + s.weight, 0);
    assert.ok(Math.abs(weightSum - 1.0) < 1e-9, `Weights must normalize to 1.0 (got ${weightSum})`);
  }

  // Verify exact fallback hierarchy: RGBA32F -> RGBA16F -> RGBA8_BOUNDED -> SINGLE_SAMPLE_1X
  const caps32 = StudioEngine.detectRendererCapabilities(createWebGL2Stub({ rgba32fComplete: true, rgba16fComplete: true }));
  const caps16 = StudioEngine.detectRendererCapabilities(createWebGL2Stub({ extColorBufferFloat: false, rgba32fComplete: false, rgba16fComplete: true }));
  const caps8 = StudioEngine.detectRendererCapabilities(createWebGL2Stub({ extColorBufferFloat: false, extColorBufferHalfFloat: false, rgba32fComplete: false, rgba16fComplete: false }));

  const cfg8 = StudioEngine.validateV12RuntimeModeConfig({
    renderMode: "CINEMA_EXPORT",
    outputWidth: 1080,
    outputHeight: 1920,
    temporal: { enabled: true, sampleCount: 8, shutterAngle: 180 }
  }, caps32);
  const plan32 = StudioEngine.resolveV12AccumulationPlan(caps32, cfg8);
  assert.equal(plan32.accumulationFormat, "RGBA32F");
  assert.equal(plan32.activeSampleCount, 8);

  const cfg16 = StudioEngine.validateV12RuntimeModeConfig({
    renderMode: "CINEMA_EXPORT",
    outputWidth: 1080,
    outputHeight: 1920,
    temporal: { enabled: true, sampleCount: 8, shutterAngle: 180 }
  }, caps16);
  const plan16 = StudioEngine.resolveV12AccumulationPlan(caps16, cfg16);
  assert.equal(plan16.accumulationFormat, "RGBA16F");
  assert.equal(plan16.activeSampleCount, 8);
  assert.ok(plan16.fallbackReason.includes("rgba32f_unavailable"));

  const cfg8Only = StudioEngine.validateV12RuntimeModeConfig({
    renderMode: "CINEMA_EXPORT",
    outputWidth: 1080,
    outputHeight: 1920,
    temporal: { enabled: true, sampleCount: 4, shutterAngle: 180 }
  }, caps8);
  const plan8 = StudioEngine.resolveV12AccumulationPlan(caps8, cfg8Only);
  assert.equal(plan8.accumulationFormat, "RGBA8_BOUNDED");
  assert.equal(plan8.activeSampleCount, 4);

  // Forced allocation failure MUST downgrade honestly to 1x (never claim 4x/8x!)
  const planFail = StudioEngine.resolveV12AccumulationPlan(caps32, cfg8, { forceAllocationFailure: true });
  assert.equal(planFail.requestedSampleCount, 8);
  assert.equal(planFail.activeSampleCount, 1);
  assert.equal(planFail.accumulationFormat, "SINGLE_SAMPLE_1X");
  assert.ok(planFail.fallbackReason.includes("downgraded_to_1x"));

  // End-to-end 8x accumulation determinism across different frame order (zero cross-frame carry-over)
  const sampleRecorderScript = `
    export function setup(studio) {
      studio.state.m = new THREE.Mesh(new THREE.BoxGeometry(1, 1, 1), studio.mat.physical({ color: "#10b981" }));
      studio.scene.add(studio.state.m);
    }
    export function onFrame(state) {
      state.state.m.position.x = state.sampleTimeSec * 3.0;
      state.state.m.rotation.y = state.sampleTimeSec * 4.0;
    }
  `;
  const f10First = await StudioEngine.renderExportFrame({
    schemaVersion: 120,
    projectId: "proj_accum_order",
    sourceBody: sampleRecorderScript,
    width: 16,
    height: 16,
    frame: 10,
    fps: 30,
    totalFrames: 60,
    temporalSampleCount: 8,
    shutterAngle: 180
  });
  await StudioEngine.renderExportFrame({
    schemaVersion: 120,
    projectId: "proj_accum_order",
    sourceBody: sampleRecorderScript,
    width: 16,
    height: 16,
    frame: 45,
    fps: 30,
    totalFrames: 60,
    temporalSampleCount: 8,
    shutterAngle: 180
  });
  const f10Second = await StudioEngine.renderExportFrame({
    schemaVersion: 120,
    projectId: "proj_accum_order",
    sourceBody: sampleRecorderScript,
    width: 16,
    height: 16,
    frame: 10,
    fps: 30,
    totalFrames: 60,
    temporalSampleCount: 8,
    shutterAngle: 180
  });
  assert.equal(f10First.telemetry.activeSampleCount, 8);
  assert.equal(f10First.telemetry.encodeMs, null, "Unavailable native encodeMs must be null in JS telemetry, never fabricated");
  assert.equal(typeof f10First.telemetry.gpuMemoryEstimateBytes, "number");
  assert.deepEqual(Array.from(new Uint8Array(f10First.buffer)), Array.from(new Uint8Array(f10Second.buffer)));
});

// ===========================================================================
// 8.6 GPU RESOURCE & SOAK TESTS
// ===========================================================================

test("Phase1-8.6: Repeated 16-cycle project load/unload soak leaks zero GPU resources and maintains idempotent disposal", async () => {
  const { StudioEngine, makePixelCanvas, getStats } = createDeterministicSandbox();
  const canvas = makePixelCanvas(32, 32);

  for (let cycle = 0; cycle < 16; cycle++) {
    const script = `
      export function setup(studio) {
        studio.setEnvironment("golden_cyclorama");
        const g1 = studio.geo.beveledBox(1, 1, 1, 0.1, 2);
        const g2 = studio.geo.chamferCylinder(0.4, 0.8, 0.05, 16);
        const m = studio.mat.physical({ color: "#${(0x224466 + cycle * 111).toString(16).slice(0, 6)}" });
        studio.scene.add(new THREE.Mesh(g1, m));
        studio.scene.add(new THREE.Mesh(g2, m));
      }
      export function onFrame(state) {
        state.scene.rotation.y = state.timeSec;
      }
    `;
    const res = await StudioEngine.renderPreviewToCanvas(canvas, {
      schemaVersion: 120,
      projectId: `soak_project_${cycle}`,
      sourceBody: script,
      width: 32,
      height: 32,
      frame: cycle % 10,
      fps: 30,
      totalFrames: 60
    });
    assert.equal(res.telemetry.setupCount, 1);
    assert.ok(res.telemetry.trackedGpuResources > 0);

    const disp = StudioEngine.disposeV12Session(`soak_end_${cycle}`);
    assert.equal(disp.alreadyDisposed, false);
    assert.ok(disp.disposedResources > 0);
    assert.equal(StudioEngine.getV12LifecycleState().state, "DISPOSED");

    // Repeated dispose must be a safe no-op
    const dispAgain = StudioEngine.disposeV12Session(`soak_end_${cycle}_dup`);
    assert.equal(dispAgain.alreadyDisposed, true);
    assert.equal(dispAgain.disposedResources, 0);
  }

  assert.equal(getStats().webglRendererDisposes, 16, "Every project cycle must dispose its WebGLRenderer cleanly");
});

test("Phase1-Bridge: studio.js forwards v120 telemetry/context events and propagates schemaVersion/temporal config", () => {
  assert.ok(STUDIO_JS_SRC.includes("window.studioBridgeV12"), "studio.js must expose studioBridgeV12");
  assert.ok(STUDIO_JS_SRC.includes("setBridgeEventListener"), "studio.js must subscribe to v12Session bridge events");
  assert.ok(STUDIO_JS_SRC.includes("protocolVersion: 120"), "studio.js must forward v120 protocol envelopes");
  assert.ok(STUDIO_JS_SRC.includes("render.telemetry"), "studio.js must classify render.telemetry channel");
  assert.ok(STUDIO_JS_SRC.includes("disposeV12Session"), "studio.js must dispose v12 session on invalidateProjectSession");
  assert.ok(STUDIO_JS_SRC.includes("temporalSampleCount"), "studio.js must propagate temporalSampleCount");
});
