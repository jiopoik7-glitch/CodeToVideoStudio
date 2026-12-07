import test from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import path from "node:path";
import crypto from "node:crypto";
import vm from "node:vm";

const ROOT = process.cwd();
const THREE_JS = fs.readFileSync(path.join(ROOT, "app/src/main/assets/libs/three.min.js"), "utf8");
const ENGINE_PATH = path.join(ROOT, "app/src/main/assets/web/studio-engine.js");
const DESKTOP_ENGINE_PATH = path.join(ROOT, "desktop/public/engine/studio-engine.js");
const ROOT_SKILL_PATH = path.join(ROOT, "SKILL.md");
const ASSETS_SKILL_PATH = path.join(ROOT, "app/src/main/assets/docs/skill.md");
const ROOT_CONTRACT_PATH = path.join(ROOT, "runtime-api-contract.json");
const ASSETS_CONTRACT_PATH = path.join(ROOT, "app/src/main/assets/docs/runtime-api-contract.json");

function sha256File(p) {
  return crypto.createHash("sha256").update(fs.readFileSync(p)).digest("hex");
}

function createSmartMockCanvas(width = 540, height = 960) {
  let lastFillColor = null;
  let drawOps = 0;
  const stateStack = [];
  const drawnTexts = [];
  let pathOps = 0;

  const canvas = {
    width,
    height,
    style: {},
    clientWidth: width,
    clientHeight: height,
    _drawnTexts: drawnTexts,
    _getPathOps: () => pathOps,
    addEventListener() {},
    removeEventListener() {},
    getContext(kind) {
      if (kind === "webgl2" || kind === "webgl") {
        let shaderSeq = 0;
        let programSeq = 0;
        return {
          VERTEX_SHADER: 35633,
          FRAGMENT_SHADER: 35632,
          COMPILE_STATUS: 35713,
          LINK_STATUS: 35714,
          ARRAY_BUFFER: 34962,
          STATIC_DRAW: 35044,
          FLOAT: 5126,
          TEXTURE_2D: 3553,
          TEXTURE_WRAP_S: 10242,
          TEXTURE_WRAP_T: 10243,
          TEXTURE_MIN_FILTER: 10241,
          TEXTURE_MAG_FILTER: 10240,
          CLAMP_TO_EDGE: 33071,
          LINEAR: 9729,
          RGBA: 6408,
          UNSIGNED_BYTE: 5121,
          TRIANGLE_STRIP: 5,
          TEXTURE0: 33984,
          FRAMEBUFFER: 36160,
          COLOR_ATTACHMENT0: 36064,
          FRAMEBUFFER_COMPLETE: 36053,
          COLOR_BUFFER_BIT: 16384,
          DEPTH_BUFFER_BIT: 256,
          SCISSOR_TEST: 3089,
          BLEND: 3042,
          DEPTH_TEST: 2929,
          CULL_FACE: 2884,
          VIEWPORT: 2978,
          SCISSOR_BOX: 3088,
          FRAMEBUFFER_BINDING: 36006,
          CURRENT_PROGRAM: 35725,
          ACTIVE_TEXTURE: 34016,
          NO_ERROR: 0,
          isContextLost: () => false,
          getError: () => 0,
          getParameter(p) {
            if (p === 7937) return "Mock WebGL2 GPU";
            if (p === 2978 || p === 3088) return new Int32Array([0, 0, width, height]);
            if (p === 36006 || p === 35725) return null;
            if (p === 34016) return 33984;
            return 4096;
          },
          isEnabled: () => false,
          getExtension: () => null,
          getShaderPrecisionFormat: () => ({ precision: 23, rangeMin: 127, rangeMax: 127 }),
          getContextAttributes: () => ({ alpha: true, antialias: true, depth: true }),
          createShader: (type) => ({ id: ++shaderSeq, type }),
          shaderSource(sh, src) { sh.src = src; },
          compileShader() {},
          deleteShader() {},
          getShaderParameter: () => true,
          getShaderInfoLog: () => "",
          createProgram: () => ({ id: ++programSeq }),
          attachShader() {},
          linkProgram() {},
          deleteProgram() {},
          getProgramParameter: () => true,
          getProgramInfoLog: () => "",
          createBuffer: () => ({}),
          bindBuffer() {},
          bufferData() {},
          deleteBuffer() {},
          createFramebuffer: () => ({}),
          bindFramebuffer() {},
          framebufferTexture2D() {},
          framebufferRenderbuffer() {},
          checkFramebufferStatus: () => 36053,
          deleteFramebuffer() {},
          createRenderbuffer: () => ({}),
          bindRenderbuffer() {},
          renderbufferStorage() {},
          deleteRenderbuffer() {},
          createTexture: () => ({}),
          bindTexture() {},
          deleteTexture() {},
          texParameteri() {},
          texImage2D() {},
          pixelStorei() {},
          viewport() {},
          scissor() {},
          enable() {},
          disable() {},
          depthFunc() {},
          depthMask() {},
          colorMask() {},
          cullFace() {},
          frontFace() {},
          blendFunc() {},
          blendFuncSeparate() {},
          clearColor() {},
          clearDepth() {},
          clear() {},
          useProgram() {},
          getAttribLocation: () => 0,
          enableVertexAttribArray() {},
          vertexAttribPointer() {},
          activeTexture() {},
          getUniformLocation: () => ({}),
          uniform1i() {},
          uniform1f() {},
          uniform2f() {},
          uniform2fv() {},
          uniform3f() {},
          uniform3fv() {},
          uniform4f() {},
          uniform4fv() {},
          uniformMatrix3fv() {},
          uniformMatrix4fv() {},
          drawArrays() { drawOps++; },
          drawElements() { drawOps++; },
          flush() {},
          finish() {},
          readPixels(x, y, w, h, fmt, type, buf) {
            if (buf && buf.fill) buf.fill(160);
          }
        };
      }
      if (kind !== "2d") return null;
      return {
        canvas,
        fillStyle: "#000000",
        strokeStyle: "#000000",
        lineWidth: 1,
        lineCap: "butt",
        lineJoin: "miter",
        miterLimit: 10,
        globalAlpha: 1,
        globalCompositeOperation: "source-over",
        shadowColor: "transparent",
        shadowBlur: 0,
        shadowOffsetX: 0,
        shadowOffsetY: 0,
        font: "16px sans-serif",
        textAlign: "left",
        textBaseline: "alphabetic",
        imageSmoothingEnabled: true,
        imageSmoothingQuality: "high",
        save() {
          stateStack.push({
            globalAlpha: this.globalAlpha,
            globalCompositeOperation: this.globalCompositeOperation,
            fillStyle: this.fillStyle,
            strokeStyle: this.strokeStyle,
            lineWidth: this.lineWidth,
            shadowColor: this.shadowColor,
            shadowBlur: this.shadowBlur,
            shadowOffsetX: this.shadowOffsetX,
            shadowOffsetY: this.shadowOffsetY,
            font: this.font,
            textAlign: this.textAlign,
            textBaseline: this.textBaseline
          });
        },
        restore() {
          const prev = stateStack.pop();
          if (prev) Object.assign(this, prev);
        },
        setTransform() {},
        transform() {},
        resetTransform() {},
        translate() {},
        scale() {},
        rotate() {},
        beginPath() { pathOps++; },
        closePath() { pathOps++; },
        moveTo() { pathOps++; },
        lineTo() { pathOps++; },
        quadraticCurveTo() { pathOps++; },
        bezierCurveTo() { pathOps++; },
        arc() { pathOps++; },
        arcTo() { pathOps++; },
        ellipse() { pathOps++; },
        rect() { pathOps++; },
        roundRect() { pathOps++; },
        clip() { pathOps++; },
        setLineDash() {},
        getLineDash: () => [],
        clearRect() {
          drawOps = 0;
          lastFillColor = null;
        },
        fillRect() {
          drawOps++;
          lastFillColor = String(this.fillStyle || "").toLowerCase();
        },
        strokeRect() { drawOps++; },
        fill() { drawOps++; },
        stroke() { drawOps++; },
        fillText(text, x, y) {
          drawOps++;
          drawnTexts.push({ text: String(text), x, y, font: this.font, fillStyle: this.fillStyle });
        },
        strokeText(text, x, y) {
          drawOps++;
          drawnTexts.push({ text: String(text), x, y, font: this.font, strokeStyle: this.strokeStyle });
        },
        drawImage() {
          drawOps++;
          if (lastFillColor === null) lastFillColor = "#335577";
        },
        measureText(t) { return { width: String(t || "").length * 10 }; },
        createLinearGradient() { return { addColorStop() {} }; },
        createRadialGradient() { return { addColorStop() {} }; },
        createConicGradient() { return { addColorStop() {} }; },
        createPattern() { return {}; },
        createImageData(w, h) {
          return { width: w, height: h, data: new Uint8ClampedArray(Math.max(1, w * h * 4)) };
        },
        putImageData() { drawOps++; },
        getImageData(x, y, w, h) {
          const data = new Uint8ClampedArray(Math.max(1, w * h * 4));
          if (drawOps === 0) return { width: w, height: h, data };
          for (let i = 0; i < data.length; i += 4) {
            const px = (i >> 2);
            data[i] = 44 + ((px * 13) % 160);
            data[i + 1] = 74 + ((px * 29) % 150);
            data[i + 2] = 104 + ((px * 43) % 140);
            data[i + 3] = 255;
          }
          return { width: w, height: h, data };
        }
      };
    }
  };
  return canvas;
}

function createV115Sandbox({ blockNetwork = true } = {}) {
  let networkCalls = 0;
  const engineSrc = fs.readFileSync(ENGINE_PATH, "utf8");
  const sandbox = {
    console, Math, Date, Number, String, Boolean, Array, Object, Map, Set, WeakMap, WeakSet,
    Float32Array, Uint8Array, Uint8ClampedArray, Uint16Array, Uint32Array, Int32Array,
    ArrayBuffer, DataView, Promise, Error, TypeError, RangeError, SyntaxError, RegExp, JSON,
    Infinity, NaN, isFinite, isNaN, parseInt, parseFloat,
    performance: { now: () => 0 },
    setTimeout, clearTimeout, requestAnimationFrame: (cb) => cb(),
    Path2D: class Path2D { constructor() {} },
    fetch: () => {
      networkCalls++;
      if (blockNetwork) throw new Error("OFFLINE_TEST_NETWORK_BLOCKED: fetch() prohibited");
      return Promise.reject(new Error("No network in test"));
    },
    XMLHttpRequest: class BlockedXHR {
      open() {
        networkCalls++;
        throw new Error("OFFLINE_TEST_NETWORK_BLOCKED: XHR prohibited");
      }
    },
    WebSocket: class BlockedWS {
      constructor() {
        networkCalls++;
        throw new Error("OFFLINE_TEST_NETWORK_BLOCKED: WebSocket prohibited");
      }
    },
    Image: class MockImage {
      constructor() { this.width = 256; this.height = 256; this.naturalWidth = 256; this.naturalHeight = 256; }
      set src(v) {
        this._src = v;
        if (/^https?:\/\//i.test(String(v || ""))) {
          networkCalls++;
          if (blockNetwork) throw new Error("OFFLINE_TEST_NETWORK_BLOCKED: Image.src external URL");
        }
        if (this.onload) Promise.resolve().then(() => this.onload());
      }
      get src() { return this._src || ""; }
      decode() { return Promise.resolve(); }
    },
    document: {
      head: { appendChild() {} },
      createElement(tag) {
        if (tag === "canvas") return createSmartMockCanvas(540, 960);
        return { id: "", style: {}, textContent: "" };
      },
      getElementById() { return null; }
    }
  };
  sandbox.window = sandbox;
  sandbox.self = sandbox;
  sandbox.globalThis = sandbox;

  vm.createContext(sandbox);
  vm.runInContext(THREE_JS, sandbox, { filename: "three.min.js" });

  sandbox.THREE.WebGLRenderer = class MockWebGLRenderer {
    constructor(opts) {
      this.domElement = (opts && opts.canvas) || createSmartMockCanvas(540, 960);
      this.shadowMap = { enabled: false, type: 0 };
      this.toneMapping = 0;
      this.toneMappingExposure = 1.0;
      this.outputEncoding = 3001;
      this.autoClear = true;
      this._renderTarget = null;
      this.capabilities = { isWebGL2: true, maxTextures: 16 };
    }
    setPixelRatio() {}
    setSize(w, h) { this.domElement.width = w; this.domElement.height = h; }
    setClearColor() {}
    clear() {}
    clearDepth() {}
    setRenderTarget(rt) { this._renderTarget = rt || null; }
    getRenderTarget() { return this._renderTarget; }
    getContext() { return this.domElement.getContext("webgl2"); }
    render(scene, camera) {
      scene.updateMatrixWorld(true);
      camera.updateMatrixWorld(true);
    }
    dispose() {}
  };

  sandbox.THREE.PMREMGenerator = class MockPMREMGenerator {
    constructor() {}
    compileEquirectangularShader() {}
    fromScene() { return { texture: new sandbox.THREE.Texture(), dispose() {} }; }
    fromEquirectangular() { return { texture: new sandbox.THREE.Texture(), dispose() {} }; }
    dispose() {}
  };

  vm.runInContext(engineSrc, sandbox, { filename: "studio-engine.js" });
  return { sandbox, getNetworkCalls: () => networkCalls };
}

test("v11.5 sc.light: all 6 offline studio lighting presets + procedural PMREM + clean dispose on both sc surfaces", () => {
  const { sandbox, getNetworkCalls } = createV115Sandbox({ blockNetwork: true });
  const sc = sandbox.window.StudioEngine.getTopLevelSc();
  const THREE = sandbox.THREE;

  const expectedPresets = [
    "goldenHour",
    "midnightNoir",
    "keynoteStudio",
    "botanicalSunbeam",
    "warmEditorial",
    "overcastFilm"
  ];
  assert.deepEqual(sc.light.listPresets(), expectedPresets);

  for (const presetName of expectedPresets) {
    const scene = new THREE.Scene();
    const renderer = new THREE.WebGLRenderer();
    const handle = sc.light.applyPreset(scene, renderer, presetName, { intensity: 1.0 });
    assert.equal(handle.preset, presetName);
    assert.ok(handle.lights && handle.lights.key && handle.lights.fill && handle.lights.rim, `${presetName} must add key/fill/rim lights`);
    assert.ok(handle.envMap, `${presetName} must create deterministic procedural envMap`);
    assert.ok(scene.environment, `${presetName} must bind scene.environment`);
    assert.ok(handle.lights.key.shadow.bias < 0, `${presetName} key light must set calibrated shadow.bias`);
    assert.ok(handle.lights.key.shadow.normalBias > 0, `${presetName} key light must set calibrated shadow.normalBias`);
    handle.dispose();
    assert.equal(handle.isDisposed(), true, `${presetName} dispose() must mark handle disposed`);
    assert.equal(scene.environment, null, `${presetName} dispose() must restore scene.environment`);
  }

  assert.throws(() => sc.light.applyPreset(new THREE.Scene(), null, "unknownRig"), /E_LIGHT_UNKNOWN_PRESET/);
  assert.equal(getNetworkCalls(), 0);
});

test("v11.5 sc.post v2 & shutter motionBlur: opt-in optics defaults, clamping, and sub-frame scheduling", () => {
  const { sandbox } = createV115Sandbox();
  const engine = sandbox.window.StudioEngine;
  const sc = engine.getTopLevelSc();

  const initial = sc.post.getConfig();
  assert.equal(initial.toneMapping, "none");
  assert.equal(initial.dof.enabled, false);
  assert.equal(initial.grain.enabled, false);
  assert.equal(initial.vignette.enabled, false);
  assert.equal(initial.chromaticAberration.enabled, false);
  assert.equal(initial.motionBlur.enabled, false);

  const updated = sc.post.configure({
    toneMapping: "aces",
    exposure: 1.05,
    dither: true,
    dof: { enabled: true, focusDistance: 4.5, aperture: 0.03, maxBlur: 0.015 },
    grain: { enabled: true, intensity: 0.04, size: 1.2 },
    vignette: { enabled: true, offset: 0.9, darkness: 0.4 },
    chromaticAberration: { enabled: true, strength: 0.002 },
    motionBlur: { enabled: true, samples: 4, shutterAngle: 180 }
  });
  assert.equal(updated.dof.enabled, true);
  assert.equal(updated.grain.enabled, true);
  assert.equal(updated.vignette.enabled, true);
  assert.equal(updated.chromaticAberration.enabled, true);
  assert.equal(updated.motionBlur.enabled, true);
  assert.equal(updated.motionBlur.samples, 4);

  const plan = engine.computeShutterSubFrames(30, 30, 180, { enabled: true, samples: 3, shutterAngle: 180 });
  assert.equal(plan.enabled, true);
  assert.equal(plan.samples, 3);
  assert.equal(plan.subTimes.length, 3);
  assert.equal(plan.subFrames.length, 3);
  assert.ok(plan.subFrames[0] < plan.subFrames[1] && plan.subFrames[1] < plan.subFrames[2]);
});

test("v11.5 sc.anim & sc.rig v2: stateless spring/ease/waveChain + living idle breath and anatomical lookAtTarget", () => {
  const { sandbox } = createV115Sandbox();
  const sc = sandbox.window.StudioEngine.getTopLevelSc();
  const THREE = sandbox.THREE;

  assert.equal(sc.anim.spring(0, 0.5), 0);
  const sA = sc.anim.spring(0.8, 0, { stiffness: 190, damping: 18, mass: 1 });
  const sB = sc.anim.spring(0.8, 0, { stiffness: 190, damping: 18, mass: 1 });
  assert.equal(sA, sB, "sc.anim.spring must be strictly deterministic");
  assert.ok(sc.anim.spring(5.0, 0) > 0.99);

  for (const curve of ["expoOut", "quintInOut", "backOut", "anticipation", "cinematicDrift"]) {
    assert.equal(sc.anim.ease(curve, 0), 0);
    assert.ok(Math.abs(sc.anim.ease(curve, 1) - 1) < 1e-6);
  }
  const w0 = sc.anim.waveChain(2, 6, 1.25, { amplitude: 0.25, frequency: 2.0, phaseLag: 0.45 });
  assert.ok(Math.abs(w0.offset) <= 0.35);
  assert.equal(typeof w0.angle, "number");
  assert.equal(typeof w0.velocity, "number");

  const rig = sc.rig.createMannequin({ height: 1.75 });
  rig.applyIdleBreath(0.75, 1.0);
  const chestY1 = rig.bones.chest.position.y;
  rig.applyIdleBreath(2.1, 1.0);
  rig.applyIdleBreath(0.75, 1.0);
  const chestY2 = rig.bones.chest.position.y;
  assert.equal(chestY1, chestY2, "applyIdleBreath must be stateless with zero accumulation");

  // Target straight behind character (-Z) must stay clamped to anatomical yaw limit (<= 75 deg total)
  rig.root.updateMatrixWorld(true);
  rig.lookAtTarget(new THREE.Vector3(0, 1.65, -5.0), 1.0);
  const totalYawDeg = Math.abs((rig.bones.neck.rotation.y + rig.bones.head.rotation.y) * 180 / Math.PI);
  assert.ok(totalYawDeg <= 75.5, `Head+neck yaw snapped too far (${totalYawDeg} deg)`);
  rig.dispose();
});

test("v11.5 sc.hud v2: squircle, glassCard, maskedText & canvas state isolation", () => {
  const { sandbox } = createV115Sandbox();
  const sc = sandbox.window.StudioEngine.getTopLevelSc();
  const canvas = createSmartMockCanvas(540, 960);
  const ctx = canvas.getContext("2d");

  ctx.fillStyle = "#123456";
  ctx.globalAlpha = 0.77;
  ctx.shadowBlur = 3;

  sc.hud.squircle(ctx, 270, 200, 180, 90, 4.2);
  assert.ok(canvas._getPathOps() > 10, "squircle should trace superellipse curve");

  sc.hud.glassCard(ctx, { x: 48, y: 120, w: 444, h: 180, r: 28 }, { specularPhase: 0.4, caustic: true });
  sc.hud.maskedText(ctx, "STUDIO MASTERPIECE", 72, 210, 0.85, { font: "700 32px 'Plus Jakarta Sans', sans-serif" });

  assert.equal(ctx.fillStyle, "#123456");
  assert.equal(ctx.globalAlpha, 0.77);
  assert.equal(ctx.shadowBlur, 3);
  assert.ok(canvas._drawnTexts.some((t) => t.text === "STUDIO MASTERPIECE"));
});

test("v11.5 Parity, Offline Golden Examples (GE-01..GE-04) & Export Motion Blur execution", async () => {
  assert.equal(sha256File(ROOT_SKILL_PATH), sha256File(ASSETS_SKILL_PATH), "SKILL.md & assets/docs/skill.md must match SHA-256");
  assert.equal(sha256File(ROOT_CONTRACT_PATH), sha256File(ASSETS_CONTRACT_PATH), "runtime-api-contract.json parity check failed");
  assert.equal(sha256File(ENGINE_PATH), sha256File(DESKTOP_ENGINE_PATH), "Android & Desktop studio-engine.js must match SHA-256");

  // Verify no worker_part outside 04d0 sets renderer.toneMappingExposure directly
  const partsDir = path.join(ROOT, "scripts/worker_parts");
  for (const file of fs.readdirSync(partsDir).filter((f) => f.endsWith(".js"))) {
    if (file === "04d0_studio3d_calibration.js") continue;
    const src = fs.readFileSync(path.join(partsDir, file), "utf8");
    assert.equal(src.includes("toneMappingExposure"), false, `${file} must route exposure through configureRendererColorPipeline`);
  }

  const { sandbox, getNetworkCalls } = createV115Sandbox({ blockNetwork: true });
  const engine = sandbox.window.StudioEngine;
  assert.equal(engine.VERSION, "11.5.0");

  const skillMd = fs.readFileSync(ASSETS_SKILL_PATH, "utf8").replace(/\r\n/g, "\n");
  const section = skillMd.split("## 8. Canonical Golden Examples")[1] || "";
  const jsRe = /###\s+(Golden Example\s+\d+[^\n]*)\n\n```js\n([\s\S]*?)```/g;
  const jsExamples = [];
  let m;
  while ((m = jsRe.exec(section)) !== null) jsExamples.push({ name: m[1].trim(), code: m[2].trim() });
  assert.equal(jsExamples.length, 4, "SKILL.md must contain 4 JS Golden Examples (GE-01..GE-04)");

  for (const ex of jsExamples) {
    const canvas = createSmartMockCanvas(540, 960);
    for (const f of [0, 90, 179]) {
      const res = await engine.renderPreviewToCanvas(canvas, {
        sourceBody: ex.code, W: 540, H: 960, frame: f, fps: 30, totalFrames: 180, D: 6, seed: 115,
        props: {}, onlineAssetMap: { isOnlineModeActive: false }
      });
      assert.equal(res.blankFrame, false, `${ex.name} failed blank check at frame ${f}`);
    }
    const pf = await engine.runPreFlight({
      sourceBody: ex.code, W: 540, H: 960, fps: 30, totalFrames: 180, D: 6, seed: 115,
      onlineAssetMap: { isOnlineModeActive: false }
    });
    assert.equal(pf.allowExport, true, `${ex.name} Pre-Flight failed: ${JSON.stringify(pf.errors)}`);
  }

  // Test renderExportFrame with motionBlur enabled using GE-01
  const expRes = await engine.renderExportFrame({
    sourceBody: jsExamples[0].code,
    W: 360, H: 640, frame: 30, fps: 30, totalFrames: 180, D: 6, seed: 115,
    motionBlur: true, motionBlurSamples: 3, shutterAngle: 180,
    props: {}, onlineAssetMap: { isOnlineModeActive: false }
  });
  assert.equal(expRes.width, 360);
  assert.equal(expRes.height, 640);
  assert.ok(expRes.buffer && expRes.buffer.byteLength === 360 * 640 * 4);
  assert.equal(getNetworkCalls(), 0);
});
