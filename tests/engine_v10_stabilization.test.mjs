import test from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import path from "node:path";
import vm from "node:vm";

const ROOT = process.cwd();
const THREE_JS = fs.readFileSync(path.join(ROOT, "app/src/main/assets/libs/three.min.js"), "utf8");
const ENGINE_JS = fs.readFileSync(path.join(ROOT, "app/src/main/assets/web/studio-engine.js"), "utf8");
const SUCRASE_JS = fs.readFileSync(path.join(ROOT, "app/src/main/assets/libs/sucrase.min.js"), "utf8");
const REACT_JS = fs.readFileSync(path.join(ROOT, "app/src/main/assets/libs/react.production.min.js"), "utf8");
const REACT_DOM_JS = fs.readFileSync(path.join(ROOT, "app/src/main/assets/libs/react-dom.production.min.js"), "utf8");
const REMOTION_SHIM_JS = fs.readFileSync(path.join(ROOT, "app/src/main/assets/libs/remotion_shim.js"), "utf8");

function createFullMockCanvas(width = 540, height = 960) {
  let hasNonBlackDraw = false;
  const stateStack = [];
  const canvas = {
    width,
    height,
    style: {},
    clientWidth: width,
    clientHeight: height,
    addEventListener() {},
    removeEventListener() {},
    getContext(kind) {
      if (kind === "webgl2" || kind === "webgl") {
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
          NO_ERROR: 0,
          isContextLost: () => false,
          getError: () => 0,
          getParameter: (p) => (p === 7937 ? "Mock WebGL GPU" : 4096),
          getExtension: () => null,
          getShaderPrecisionFormat: () => ({ precision: 23, rangeMin: 127, rangeMax: 127 }),
          getContextAttributes: () => ({ alpha: true, antialias: true, depth: true }),
          createShader: () => ({}),
          shaderSource() {},
          compileShader() {},
          deleteShader() {},
          getShaderParameter: () => true,
          getShaderInfoLog: () => "",
          createProgram: () => ({}),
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
          drawArrays() { hasNonBlackDraw = true; },
          drawElements() { hasNonBlackDraw = true; },
          flush() {},
          finish() {},
          readPixels(x, y, w, h, fmt, type, buf) {
            if (buf && buf.fill) buf.fill(160);
          }
        };
      }
      if (kind !== "2d") return null;
      const ctx = {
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
            font: this.font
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
        beginPath() {},
        closePath() {},
        moveTo() {},
        lineTo() {},
        quadraticCurveTo() {},
        bezierCurveTo() {},
        arc() {},
        arcTo() {},
        ellipse() {},
        rect() {},
        roundRect() {},
        clip() {},
        setLineDash() {},
        getLineDash: () => [],
        clearRect() { hasNonBlackDraw = false; },
        fillRect() {
          const s = String(this.fillStyle || "").toLowerCase();
          if (s !== "#000" && s !== "#000000" && s !== "rgba(0,0,0,0)" && s !== "transparent") {
            hasNonBlackDraw = true;
          }
        },
        strokeRect() { hasNonBlackDraw = true; },
        fill() { hasNonBlackDraw = true; },
        stroke() { hasNonBlackDraw = true; },
        fillText() { hasNonBlackDraw = true; },
        strokeText() { hasNonBlackDraw = true; },
        drawImage() { hasNonBlackDraw = true; },
        measureText(t) { return { width: String(t || "").length * 9 }; },
        createLinearGradient() { return { addColorStop() {} }; },
        createRadialGradient() { return { addColorStop() {} }; },
        createConicGradient() { return { addColorStop() {} }; },
        createPattern() { return {}; },
        createImageData(w, h) {
          return { width: w, height: h, data: new Uint8ClampedArray(Math.max(1, w * h * 4)) };
        },
        putImageData() { hasNonBlackDraw = true; },
        getImageData(x, y, w, h) {
          const data = new Uint8ClampedArray(Math.max(1, w * h * 4));
          if (hasNonBlackDraw) {
            for (let i = 0; i < data.length; i += 4) {
              data[i] = 140; data[i + 1] = 180; data[i + 2] = 220; data[i + 3] = 255;
            }
          }
          return { width: w, height: h, data };
        }
      };
      return ctx;
    }
  };
  return canvas;
}

function createStudioSandbox() {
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
    Float32Array,
    Uint8Array,
    Uint8ClampedArray,
    Uint16Array,
    Uint32Array,
    Int32Array,
    ArrayBuffer,
    DataView,
    Promise,
    Error,
    TypeError,
    RangeError,
    SyntaxError,
    RegExp,
    JSON,
    Infinity,
    NaN,
    isFinite,
    isNaN,
    parseInt,
    parseFloat,
    performance: { now: () => Date.now() },
    setTimeout,
    clearTimeout,
    requestAnimationFrame: (cb) => cb(),
    Path2D: class Path2D { constructor() {} },
    Image: class MockImage {
      constructor() {
        this.width = 640;
        this.height = 640;
        this.naturalWidth = 640;
        this.naturalHeight = 640;
      }
      set src(v) {
        this._src = v;
        if (this.onload) Promise.resolve().then(() => this.onload());
      }
      get src() { return this._src || ""; }
      decode() { return Promise.resolve(); }
    },
    document: {
      head: { appendChild() {} },
      createElement(tag) {
        if (tag === "canvas") return createFullMockCanvas(540, 960);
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

  // Headless WebGLRenderer stub using real THREE scene/camera/geometry/material classes
  sandbox.THREE.WebGLRenderer = class MockWebGLRenderer {
    constructor(opts) {
      this.domElement = (opts && opts.canvas) || createFullMockCanvas(540, 960);
      this.shadowMap = { enabled: false, type: 0 };
      this.toneMapping = 0;
      this.toneMappingExposure = 1.0;
      this.outputEncoding = 3001;
      this.autoClear = true;
      this.capabilities = { isWebGL2: true, maxTextures: 16 };
    }
    setPixelRatio() {}
    setSize(w, h) { this.domElement.width = w; this.domElement.height = h; }
    setClearColor() {}
    clearDepth() {}
    getContext() { return this.domElement.getContext("webgl2"); }
    render(scene, camera) {
      assert.ok(scene && scene.isScene, "WebGLRenderer.render requires a valid THREE.Scene");
      assert.ok(camera && camera.isCamera, "WebGLRenderer.render requires a valid THREE.Camera");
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

  sandbox.THREE.RGBELoader = class MockRGBELoader {
    loadAsync() { return Promise.resolve(new sandbox.THREE.Texture()); }
  };

  sandbox.THREE.GLTFLoader = class MockGLTFLoader {
    loadAsync() {
      const grp = new sandbox.THREE.Group();
      const m = new sandbox.THREE.Mesh(
        new sandbox.THREE.BoxGeometry(1, 1, 1),
        new sandbox.THREE.MeshStandardMaterial({ color: "#D4AF37" })
      );
      grp.add(m);
      return Promise.resolve({ scene: grp });
    }
  };

  vm.runInContext(ENGINE_JS, sandbox, { filename: "studio-engine.js" });
  return sandbox;
}

function extractKotlinTemplates() {
  const files = [
    "app/src/main/java/app/codetovideo/studio/core/StudioTemplates.kt",
    "app/src/main/java/app/codetovideo/studio/core/StudioTemplatesV21.kt",
    "app/src/main/java/app/codetovideo/studio/core/StudioTemplatesV30.kt",
    "app/src/main/java/app/codetovideo/studio/core/StudioTemplatesV60.kt",
    "app/src/main/java/app/codetovideo/studio/core/StudioTemplatesV90.kt"
  ];
  const templates = [];
  for (const rel of files) {
    const src = fs.readFileSync(path.join(ROOT, rel), "utf8");
    const re = /(?:const\s+)?val\s+([A-Z0-9_]+)(?:\s*:\s*String)?\s*=\s*"""([\s\S]*?)"""(?:\.trimIndent\(\))?/g;
    let m;
    while ((m = re.exec(src)) !== null) {
      const name = m[1];
      let code = m[2].replace(/\$\{'\$'\}/g, "$");
      if (!code.includes("<studio-meta>") && !code.includes("ctx.") && !code.includes("studio3D.") && !code.includes("remotion")) {
        continue;
      }
      const metaMatch = code.match(/\/\*<studio-meta>([\s\S]*?)<\/studio-meta>\*\//);
      let meta = {};
      if (metaMatch) {
        try { meta = JSON.parse(metaMatch[1].trim()); } catch (_) {}
      }
      templates.push({
        file: path.basename(rel),
        name,
        code,
        props: meta.props || {},
        width: meta.width || 540,
        height: meta.height || 960,
        fps: meta.fps || 30,
        durationSec: meta.durationSec || 6
      });
    }
  }
  return templates;
}

test("v10.0 Baris 124 regression: HYBRID_V9_01 and HYBRID_V9_03 render cleanly in Offline and Online modes", async () => {
  const sandbox = createStudioSandbox();
  const engine = sandbox.window.StudioEngine;
  const templates = extractKotlinTemplates();
  const targets = templates.filter(
    (t) => t.name === "HYBRID_V9_01_PHOTOREAL_HDRI_3D_STUDIO" || t.name === "HYBRID_V9_03_3D_GLB_SHOWCASE_SPEC_CALLOUT"
  );
  assert.equal(targets.length, 2, "Expected both HYBRID_V9_01 and HYBRID_V9_03 templates");

  for (const tpl of targets) {
    const totalFrames = Math.round(tpl.fps * tpl.durationSec);
    const canvas = createFullMockCanvas(tpl.width, tpl.height);

    // 1. Offline mode across Frame 0, Mid, Last, and backward scrub
    for (const frame of [0, Math.floor(totalFrames / 2), totalFrames - 1, 0]) {
      const res = await engine.renderPreviewToCanvas(canvas, {
        sourceBody: tpl.code,
        W: tpl.width,
        H: tpl.height,
        frame,
        fps: tpl.fps,
        totalFrames,
        D: tpl.durationSec,
        seed: 42,
        props: tpl.props,
        onlineAssetMap: { isOnlineModeActive: false }
      });
      assert.equal(res.blankFrame, false, `${tpl.name} offline frame ${frame} must not be blank`);
    }

    // 2. Mocked Online mode with pre-fetched vault HDRI, PBR, GLB, photo & icons
    const resOnline = await engine.renderPreviewToCanvas(canvas, {
      sourceBody: tpl.code,
      W: tpl.width,
      H: tpl.height,
      frame: Math.floor(totalFrames / 2),
      fps: tpl.fps,
      totalFrames,
      D: tpl.durationSec,
      seed: 42,
      props: tpl.props,
      onlineAssetMap: {
        isOnlineModeActive: true,
        hdri: "/vault/studio_small_09.hdr",
        pbr: {
          white_marble_03: {
            diffuse: "/vault/marble_diff.png",
            roughness: "/vault/marble_rough.png",
            normal: "/vault/marble_norm.png"
          },
          brushed_gold: {
            diffuse: "/vault/gold_diff.png"
          }
        },
        models: {
          vintage_watch: "/vault/vintage_watch.glb",
          hero_model: "/vault/vintage_watch.glb"
        },
        icons: {
          "lucide:sparkles": "/vault/sparkles.svg"
        }
      }
    });
    assert.equal(resOnline.blankFrame, false, `${tpl.name} online frame must not be blank`);
  }
});

test("v10.0 exact user-code line mapping in extractLineColumn (Line 1, Line 2, Line 25, Line 121)", async () => {
  const sandbox = createStudioSandbox();
  const engine = sandbox.window.StudioEngine;
  const canvas = createFullMockCanvas(360, 640);

  const testLines = [1, 2, 10, 25, 121];
  for (const targetLine of testLines) {
    const padding = Array(targetLine - 1).fill("// spacer line").join("\n");
    const src = `${padding}${targetLine > 1 ? "\n" : ""}const obj = {}; obj.missingMethod();`;
    let caught = null;
    try {
      await engine.renderPreviewToCanvas(canvas, {
        sourceBody: src,
        W: 360,
        H: 640,
        frame: 0,
        fps: 30,
        totalFrames: 90,
        D: 3,
        seed: 7,
        props: {}
      });
    } catch (err) {
      caught = err;
    }
    assert.ok(caught, `Expected runtime error on user line ${targetLine}`);
    const loc = engine.extractLineColumn(caught);
    assert.equal(loc.line, targetLine, `Expected exact user line ${targetLine}, got ${loc.line}`);
  }
});

test("v10.0 API contract: ease dual mode, math utils, roundRect polyfill, sc.addStagePedestal, sc.setCamera, sc.cameraRig, sc.dispose, sc.product.addPackaging", async () => {
  const sandbox = createStudioSandbox();
  const engine = sandbox.window.StudioEngine;
  const canvas = createFullMockCanvas(540, 960);

  const script = `
    // Math utilities
    if (Math.clamp(15, 0, 10) !== 10) throw new Error("Math.clamp failed");
    if (Math.abs(mapRange(5, 0, 10, 100, 200) - 150) > 1e-6) throw new Error("mapRange failed");
    if (Math.abs(degToRad(180) - Math.PI) > 1e-6) throw new Error("degToRad failed");
    if (smoothstep(0, 1, 0.5) !== 0.5) throw new Error("smoothstep failed");

    // ease dual callable + property access
    if (Math.abs(ease("inOutCubic", 0.5) - ease.inOutCubic(0.5)) > 1e-6) throw new Error("ease callable mismatch");
    if (Math.abs(ease("outBack", 0.5) - ease.outBack(0.5)) > 1e-6) throw new Error("ease outBack mismatch");

    // 3D scene API
    const sc = studio3D.createScene({ lightingPreset: "apple_keynote", shadows: true });
    studio3D.online.setHDRI(sc, "studio_small_09", { fallbackPreset: "apple_keynote" });
    const ped = sc.addStagePedestal({ radius: 1.6, height: 0.4, y: -0.4 });
    if (!ped || !ped.position) throw new Error("addStagePedestal must return THREE.Group");

    const pkg = sc.product.addPackaging("dropper_serum", { position: [0, 0.42, 0], capColor: "#D4AF37" });
    if (!pkg || !pkg.rotation || !pkg.root) throw new Error("addPackaging must expose .rotation and .root");
    pkg.rotation.y = 0.5;

    sc.setCamera([0, 2, 5], [0, 0.5, 0], 40);
    sc.cameraRig.orbitHero({ radius: 4.5, height: 1.4, angle: 0.3, target: [0, 0.6, 0] });
    sc.renderTo(ctx);
    sc.dispose();

    // 2D UI & DKV aliases
    const grid = dkv.art.goldenGrid(W, H);
    if (!Number.isFinite(grid.phiLeftX) || !Number.isFinite(grid.phiRightX)) throw new Error("goldenGrid phiLeftX/phiRightX missing");
    ui.glassCard(ctx, 40, 40, 320, 120, { radius: 20, alpha: 0.85 });
    ui.affiliate.drawSpecCallout(ctx, { targetX: 270, targetY: 480, cardX: 60, cardY: 200, cardW: 260, title: "TITANIUM", subtitle: "GRADE 5", progress: 1 });
    ui.affiliate.drawSafeCta(ctx, "BELI SEKARANG", { accent: "#38BDF8" });
    ctx.font = online.fontSpec("Playfair Display", 700, 42, "serif");
    ctx.fillStyle = "#FFFFFF";
    ctx.fillText("V10 VERIFIED", 60, 100);
  `;

  const res = await engine.renderPreviewToCanvas(canvas, {
    sourceBody: script,
    W: 540,
    H: 960,
    frame: 15,
    fps: 30,
    totalFrames: 90,
    D: 3,
    seed: 100,
    props: {}
  });
  assert.equal(res.blankFrame, false);
});

test("v10.0 ALL 26 built-in JS/3D templates render cleanly across Frame 0, Mid, Last, and backward scrub", async () => {
  const sandbox = createStudioSandbox();
  const engine = sandbox.window.StudioEngine;
  const allTemplates = extractKotlinTemplates();
  const nonTsx = allTemplates.filter(
    (t) => engine.detectRuntimeMode(t.code) !== "remotion-native" && engine.detectRuntimeMode(t.code) !== "html-sandbox"
  );
  assert.ok(nonTsx.length >= 25, `Expected >=25 non-TSX templates, found ${nonTsx.length}`);

  for (const tpl of nonTsx) {
    const totalFrames = Math.max(10, Math.round(tpl.fps * tpl.durationSec));
    const canvas = createFullMockCanvas(Math.min(540, tpl.width), Math.min(960, tpl.height));
    const checkFrames = [0, Math.floor(totalFrames / 2), totalFrames - 1, 0];

    for (const frame of checkFrames) {
      const res = await engine.renderPreviewToCanvas(canvas, {
        sourceBody: tpl.code,
        W: canvas.width,
        H: canvas.height,
        frame,
        fps: tpl.fps,
        totalFrames,
        D: tpl.durationSec,
        seed: 42,
        props: tpl.props,
        onlineAssetMap: { isOnlineModeActive: false }
      });
      assert.equal(res.blankFrame, false, `${tpl.file}::${tpl.name} frame ${frame} rendered blank`);
    }
  }
});

test("v10.0 ALL 5 built-in Remotion TSX templates transpile via Sucrase and evaluate cleanly across frames", () => {
  const allTemplates = extractKotlinTemplates();
  const engineSandbox = createStudioSandbox();
  const engine = engineSandbox.window.StudioEngine;
  const tsxTemplates = allTemplates.filter((t) => engine.detectRuntimeMode(t.code) === "remotion-native");
  assert.equal(tsxTemplates.length, 5, `Expected 5 Remotion TSX templates, found ${tsxTemplates.length}`);

  // Build lightweight Sucrase + React + Remotion shim VM to execute each TSX component function cleanly
  const tsxVm = {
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
    JSON,
    Error,
    TypeError,
    RegExp,
    parseInt,
    parseFloat,
    isFinite,
    isNaN,
    setTimeout,
    clearTimeout,
    document: {
      createElement: () => ({ style: {}, setAttribute() {}, appendChild() {} }),
      getElementById: () => null,
      head: { appendChild() {} }
    }
  };
  tsxVm.window = tsxVm;
  tsxVm.self = tsxVm;
  tsxVm.globalThis = tsxVm;
  vm.createContext(tsxVm);
  vm.runInContext(THREE_JS, tsxVm, { filename: "three.min.js" });
  vm.runInContext(SUCRASE_JS, tsxVm, { filename: "sucrase.min.js" });
  vm.runInContext(REACT_JS, tsxVm, { filename: "react.production.min.js" });
  vm.runInContext(REACT_DOM_JS, tsxVm, { filename: "react-dom.production.min.js" });
  vm.runInContext(REMOTION_SHIM_JS, tsxVm, { filename: "remotion_shim.js" });
  tsxVm.window.online = engineSandbox.window.online;

  for (const tpl of tsxTemplates) {
    assert.ok(tsxVm.window.Sucrase && typeof tsxVm.window.Sucrase.transform === "function", "Sucrase must be loaded");
    const transformed = tsxVm.window.Sucrase.transform(tpl.code, {
      transforms: ["typescript", "jsx", "imports"],
      production: true
    });
    assert.ok(transformed && transformed.code && transformed.code.length > 50, `${tpl.name} failed Sucrase transpile`);

    // Execute module with the real production window.__remotionRequire allowlist resolver
    const modExports = {};
    const mod = { exports: modExports };
    const factory = vm.runInContext(
      `(function(require, module, exports, React, online) {\n${transformed.code}\n})`,
      tsxVm,
      { filename: `${tpl.name}.tsx` }
    );
    factory(tsxVm.window.__remotionRequire, mod, modExports, tsxVm.React, tsxVm.window.online);

    const Comp = mod.exports.default || mod.exports.MainVideo || mod.exports.Main ||
      Object.values(mod.exports).find((v) => typeof v === "function");
    assert.equal(typeof Comp, "function", `${tpl.name} must export a React component`);

    // Verify component can instantiate across Frame 0, Mid, and Last frame cleanly
    const totalFrames = Math.max(30, Math.round(tpl.fps * tpl.durationSec));
    for (const f of [0, Math.floor(totalFrames / 2), totalFrames - 1]) {
      tsxVm.window.__setRemotionFrameContext(f, {
        width: tpl.width,
        height: tpl.height,
        fps: tpl.fps,
        durationInFrames: totalFrames
      });
      const el = tsxVm.window.__wrapRemotionElement(
        tsxVm.React.createElement(Comp, tpl.props || {}),
        f,
        { width: tpl.width, height: tpl.height, fps: tpl.fps, durationInFrames: totalFrames }
      );
      assert.ok(el && typeof el === "object", `${tpl.name} frame ${f} must return valid React element`);
    }
  }
});

test("v10.0/v11.5/v12.0 SKILL.md & Preserved Golden Examples: all canonical examples execute cleanly with zero external URLs or ghost APIs", async () => {
  const skillMd = fs.readFileSync(path.join(ROOT, "app/src/main/assets/docs/skill.md"), "utf8");
  assert.ok(skillMd.includes("v12.0.0"), "SKILL.md must declare v12.0.0");
  assert.ok(!/https?:\/\/[a-zA-Z0-9]/.test(skillMd), "SKILL.md must contain zero external URLs");

  const tplSrc = fs.readFileSync(
    path.join(ROOT, "app/src/main/java/app/codetovideo/studio/core/StudioTemplatesV115.kt"),
    "utf8"
  );
  const tplRe = /val\s+(GOLDEN_0\d_[A-Z0-9_]+):\s*String\s*=\s*"""([\s\S]*?)"""\.trimIndent\(\)/g;
  const jsExamples = [];
  const tsxExamples = [];
  let m;
  while ((m = tplRe.exec(tplSrc)) !== null) {
    const name = m[1].trim();
    const code = m[2].replace(/\$\{'\$'\}/g, "$").trim();
    if (name.includes("REMOTION_TSX")) tsxExamples.push({ name, code });
    else jsExamples.push({ name, code });
  }

  assert.ok(jsExamples.length >= 4, `Expected >= 4 preserved JS Golden Examples in StudioTemplatesV115.kt, found ${jsExamples.length}`);
  assert.equal(tsxExamples.length, 1, "Expected 1 preserved Remotion TSX Golden Example in StudioTemplatesV115.kt");

  const sandbox = createStudioSandbox();
  const engine = sandbox.window.StudioEngine;
  for (const ex of jsExamples) {
    const canvas = createFullMockCanvas(540, 960);
    for (const f of [0, 90]) {
      const res = await engine.renderPreviewToCanvas(canvas, {
        sourceBody: ex.code,
        W: 540,
        H: 960,
        frame: f,
        fps: 30,
        totalFrames: 240,
        D: 8,
        seed: 101,
        props: {},
        onlineAssetMap: { isOnlineModeActive: false }
      });
      assert.equal(res.blankFrame, false, `${ex.name} rendered blank at frame ${f}`);
    }
  }

  const tsxVm = {
    console, Math, Date, JSON, Array, Object, String, Number, Boolean, RegExp, Error,
    TypeError, ReferenceError, RangeError, Map, Set, Promise, Float32Array, Uint8Array,
    Uint8ClampedArray, Int32Array, parseInt, parseFloat, isNaN, isFinite,
    navigator: { userAgent: "NodeTest" },
    devicePixelRatio: 1,
    document: {
      createElement: () => ({
        setAttribute() {},
        appendChild() {},
        removeChild() {},
        addEventListener() {},
        removeEventListener() {},
        style: {},
        getContext: () => createFullMockCanvas(540, 960).getContext("2d")
      }),
      getElementById: () => null,
      head: { appendChild() {} },
      documentElement: { style: {} }
    }
  };
  tsxVm.window = tsxVm;
  tsxVm.self = tsxVm;
  tsxVm.globalThis = tsxVm;
  vm.createContext(tsxVm);
  vm.runInContext(THREE_JS, tsxVm, { filename: "three.min.js" });
  vm.runInContext(SUCRASE_JS, tsxVm, { filename: "sucrase.min.js" });
  vm.runInContext(REACT_JS, tsxVm, { filename: "react.production.min.js" });
  vm.runInContext(REACT_DOM_JS, tsxVm, { filename: "react-dom.production.min.js" });
  vm.runInContext(REMOTION_SHIM_JS, tsxVm, { filename: "remotion_shim.js" });
  tsxVm.window.online = sandbox.window.online;

  for (const ex of tsxExamples) {
    const transformed = tsxVm.window.Sucrase.transform(ex.code, {
      transforms: ["typescript", "jsx", "imports"],
      production: true
    });
    const modExports = {};
    const mod = { exports: modExports };
    const factory = vm.runInContext(
      `(function(require, module, exports, React, online) {\n${transformed.code}\n})`,
      tsxVm,
      { filename: "GoldenExample3.tsx" }
    );
    factory(tsxVm.window.__remotionRequire, mod, modExports, tsxVm.React, tsxVm.window.online);
    const Comp = mod.exports.default;
    assert.equal(typeof Comp, "function", `${ex.name} must export a default React component`);
    for (const f of [0, 90]) {
      tsxVm.window.__setRemotionFrameContext(f, { width: 1080, height: 1920, fps: 30, durationInFrames: 240 });
      const el = tsxVm.window.__wrapRemotionElement(
        tsxVm.React.createElement(Comp, {}),
        f,
        { width: 1080, height: 1920, fps: 30, durationInFrames: 240 }
      );
      assert.ok(el && typeof el === "object", `${ex.name} frame ${f} must return valid React element`);
    }
  }
});

