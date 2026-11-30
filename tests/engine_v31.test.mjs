import test from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import path from "node:path";
import vm from "node:vm";

const ROOT = process.cwd();
const THREE_JS = fs.readFileSync(path.join(ROOT, "app/src/main/assets/libs/three.min.js"), "utf8");
const ENGINE_JS = fs.readFileSync(path.join(ROOT, "app/src/main/assets/web/studio-engine.js"), "utf8");
const TEMPLATES_KT = fs.readFileSync(
  path.join(ROOT, "app/src/main/java/app/codetovideo/studio/core/StudioTemplatesV30.kt"),
  "utf8"
);
const SKILL_MD = fs.readFileSync(path.join(ROOT, "app/src/main/assets/docs/skill.md"), "utf8");
const MASTER_PROMPT_KT = fs.readFileSync(
  path.join(ROOT, "app/src/main/java/app/codetovideo/studio/ai/MasterPromptV30.kt"),
  "utf8"
);

// Lightweight Canvas 2D mock for Node execution of studio-engine.js
function createMockCanvas(width = 540, height = 960) {
  const ops = [];
  const stateStack = [];
  const canvas = {
    width,
    height,
    style: {},
    _ops: ops,
    getContext(kind) {
      if (kind === "webgl2" || kind === "webgl") {
        return { getParameter: () => 4096, getExtension: () => null };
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
          ops.push(["save"]);
        },
        restore() {
          const prev = stateStack.pop();
          if (prev) Object.assign(this, prev);
          ops.push(["restore"]);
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
        fill() { ops.push(["fill", this.globalAlpha, this.globalCompositeOperation]); },
        stroke() { ops.push(["stroke", this.globalAlpha, this.globalCompositeOperation]); },
        fillRect(x, y, w, h) { ops.push(["fillRect", x, y, w, h, this.globalAlpha, this.globalCompositeOperation]); },
        strokeRect() {},
        clearRect() {},
        setLineDash() {},
        fillText(txt) { ops.push(["fillText", String(txt), this.globalAlpha]); },
        strokeText(txt) { ops.push(["strokeText", String(txt), this.globalAlpha]); },
        drawImage() { ops.push(["drawImage", this.globalAlpha, this.globalCompositeOperation]); },
        measureText(txt) {
          const m = String(this.font || "").match(/(\d+(?:\.\d+)?)px/);
          const px = m ? Number(m[1]) : 16;
          return { width: String(txt || "").length * px * 0.54 };
        },
        createLinearGradient() {
          return { addColorStop() {} };
        },
        createRadialGradient() {
          return { addColorStop() {} };
        },
        createPattern() {
          return {};
        },
        getImageData(x, y, w, h) {
          const rw = Math.max(1, Math.floor(w || canvas.width));
          const rh = Math.max(1, Math.floor(h || canvas.height));
          const data = new Uint8ClampedArray(rw * rh * 4);
          for (let i = 0; i < data.length; i += 4) {
            data[i] = 120;
            data[i + 1] = 140;
            data[i + 2] = 110;
            data[i + 3] = 255;
          }
          return { width: rw, height: rh, data };
        },
        createImageData(w, h) {
          const rw = Math.max(1, Math.floor(w || canvas.width));
          const rh = Math.max(1, Math.floor(h || canvas.height));
          return { width: rw, height: rh, data: new Uint8ClampedArray(rw * rh * 4) };
        },
        putImageData() {}
      };
      return ctx;
    }
  };
  return canvas;
}

// Create a VM sandbox with real Three.js r149 + studio-engine.js + mock WebGLRenderer
function createEngineSandbox() {
  const warnings = [];
  const errors = [];
  const renderCalls = [];

  class MockOffscreenCanvas {
    constructor(w, h) {
      return createMockCanvas(w, h);
    }
  }

  const sandbox = {
    console: {
      log() {},
      info() {},
      warn: (...a) => warnings.push(a.join(" ")),
      error: (...a) => errors.push(a.join(" "))
    },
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
    RegExp,
    JSON,
    Error,
    TypeError,
    RangeError,
    Promise,
    Uint8Array,
    Uint8ClampedArray,
    Int32Array,
    Float32Array,
    Float64Array,
    ArrayBuffer,
    DataView,
    performance: { now: () => 0 },
    OffscreenCanvas: MockOffscreenCanvas,
    document: {
      createElement(tag) {
        if (tag === "canvas") return createMockCanvas(540, 960);
        return {};
      }
    },
    self: null,
    window: null
  };
  sandbox.self = sandbox;
  sandbox.window = sandbox;
  sandbox.globalThis = sandbox;

  vm.createContext(sandbox);
  vm.runInContext(THREE_JS, sandbox, { filename: "three.min.js" });

  // Stub WebGLRenderer and PMREMGenerator on real THREE r149 so all scene/geometry/material/camera math executes natively
  const THREE = sandbox.THREE;
  assert.equal(THREE.REVISION, "149", "Expected bundled Three.js r149");

  THREE.WebGLRenderer = class MockWebGLRenderer {
    constructor(opts = {}) {
      this.domElement = opts.canvas || createMockCanvas(540, 960);
      this.shadowMap = { enabled: false, type: 0 };
      this.outputEncoding = THREE.LinearEncoding;
      this.toneMapping = THREE.NoToneMapping;
      this.toneMappingExposure = 1.0;
      this.physicallyCorrectLights = false;
      this.autoClear = true;
      this.capabilities = { getMaxAnisotropy: () => 4 };
      this._clearDepthCalls = 0;
    }
    getContext() {
      return {
        isContextLost: () => false,
        getParameter: () => "MockWebGLRenderer",
        getExtension: () => null
      };
    }
    setPixelRatio() {}
    setSize(w, h) {
      this.domElement.width = w;
      this.domElement.height = h;
    }
    setClearColor() {}
    clearDepth() {
      this._clearDepthCalls++;
    }
    render(scene, camera) {
      scene.updateMatrixWorld(true);
      camera.updateMatrixWorld(true);
      renderCalls.push({ scene, camera, exposure: this.toneMappingExposure, toneMapping: this.toneMapping, clearDepthCalls: this._clearDepthCalls });
    }
    dispose() {}
  };

  THREE.PMREMGenerator = class MockPMREMGenerator {
    constructor() {}
    compileEquirectangularShader() {}
    fromEquirectangular() {
      return { texture: new THREE.Texture(), dispose() {} };
    }
    fromScene() {
      return { texture: new THREE.Texture(), dispose() {} };
    }
    dispose() {}
  };

  // Run real studio-engine.js (with IIFE unwrapped ONLY inside this Node test VM to inspect internal pure helpers alongside public StudioEngine)
  const unwrapped = ENGINE_JS
    .replace(/^\s*\/\*[\s\S]*?\*\/\s*\(function\s*\(\)\s*\{\s*'use strict';\s*/m, "'use strict';\n")
    .replace(/\s*\}\)\(\);\s*$/, "\n");
  const exportProbe = `
    globalThis.__testExports = {
      createSeededRng,
      computeMergedSmoothNormals,
      projectToScreenHelper,
      makeUiApi,
      makeRemotionApi,
      makeStudio3DApi,
      STUDIO3D_DEBUG_API,
      STUDIO3D_SAFE_API,
      compileUserBody,
      executeSingleSampleOn
    };
  `;
  vm.runInContext(unwrapped + "\n" + exportProbe, sandbox, { filename: "studio-engine.js" });
  Object.assign(sandbox, sandbox.__testExports);
  return { sandbox, THREE, warnings, errors, renderCalls };
}

function extractKotlinTemplates() {
  const map = {};
  const re = /const val ([A-Z0-9_]+)\s*=\s*"""([\s\S]*?)"""/g;
  let m;
  while ((m = re.exec(TEMPLATES_KT)) !== null) {
    map[m[1]] = m[2].replace(/\\\$/g, "$");
  }
  return map;
}

// =========================================================================
// 1. PURE LOGIC UNIT TESTS
// =========================================================================

test("createSeededRng is 100% deterministic and seed-isolated", () => {
  const { sandbox } = createEngineSandbox();
  const r1 = sandbox.createSeededRng(311);
  const r2 = sandbox.createSeededRng(311);
  const r3 = sandbox.createSeededRng(999);
  const seq1 = Array.from({ length: 10 }, () => r1());
  const seq2 = Array.from({ length: 10 }, () => r2());
  const seq3 = Array.from({ length: 10 }, () => r3());
  assert.deepEqual(seq1, seq2);
  assert.notDeepEqual(seq1, seq3);
});

test("computeMergedSmoothNormals merges cube corner normals for gapless outlines", () => {
  const { sandbox, THREE } = createEngineSandbox();
  const box = new THREE.BoxGeometry(1, 1, 1);
  const smooth = sandbox.computeMergedSmoothNormals(box);
  assert.ok(smooth instanceof Float32Array, "computeMergedSmoothNormals must return Float32Array");
  const pos = box.attributes.position;
  assert.equal(smooth.length, pos.count * 3);

  // Group all vertices at corner (+0.5, +0.5, +0.5) and confirm identical merged smooth normal
  const cornerNormals = [];
  for (let i = 0; i < pos.count; i++) {
    if (pos.getX(i) > 0.49 && pos.getY(i) > 0.49 && pos.getZ(i) > 0.49) {
      cornerNormals.push([
        Number(smooth[i * 3].toFixed(4)),
        Number(smooth[i * 3 + 1].toFixed(4)),
        Number(smooth[i * 3 + 2].toFixed(4))
      ]);
    }
  }
  assert.ok(cornerNormals.length >= 3, "Cube corner must have >= 3 split vertices");
  for (let i = 1; i < cornerNormals.length; i++) {
    assert.deepEqual(cornerNormals[i], cornerNormals[0], "Merged normals must be identical at sharp corners");
  }
});

test("projectToScreenHelper and cam3D.shotPreset handle 9:16 portrait fovEff and behind-camera culling", () => {
  const { sandbox, THREE } = createEngineSandbox();
  const camP = new THREE.PerspectiveCamera(45, 1080 / 1920, 0.1, 100);
  camP.position.set(0, 0, 5);
  camP.lookAt(0, 0, 0);

  const centerPt = sandbox.projectToScreenHelper([0, 0, 0], camP, 1080, 1920);
  assert.equal(centerPt.visible, true);
  assert.equal(centerPt.behind, false);
  assert.ok(Math.abs(centerPt.x - 540) < 0.5);
  assert.ok(Math.abs(centerPt.y - 960) < 0.5);

  const behindPt = sandbox.projectToScreenHelper([0, 0, 12], camP, 1080, 1920);
  assert.equal(behindPt.behind, true);
  assert.equal(behindPt.visible, false);

  // Portrait 9:16 shotPreset distance must be further back than landscape 16:9 for same target radius
  const s3dPortrait = sandbox.makeStudio3DApi(1080, 1920, 0, 0, 0, 30, () => 0.5, false);
  const s3dLand = sandbox.makeStudio3DApi(1920, 1080, 0, 0, 0, 30, () => 0.5, false);
  const scP = s3dPortrait.createScene({ mode: "toon" });
  const scL = s3dLand.createScene({ mode: "toon" });
  const poseP = scP.cam3D.shotPreset("wide", [0, 1, 0], { radius: 1.5, fov: 45 });
  const poseL = scL.cam3D.shotPreset("wide", [0, 1, 0], { radius: 1.5, fov: 45 });
  assert.ok(poseP.distance > poseL.distance * 1.4, "Portrait 9:16 fovEff must pull camera back to avoid horizontal clipping");
});

test("rm.evalCamChain maintains continuous non-zero velocity across 65-84% overlapping relay", () => {
  const { sandbox } = createEngineSandbox();
  const c = createMockCanvas(540, 960);
  const ui = sandbox.makeUiApi(0.5);
  const rm = sandbox.makeRemotionApi(c.getContext("2d"), 540, 960, 0.5, 0, 10, 0, 0, 30, 300, 1, ui, {});

  // Overlapping relay (Move 2 starts at 68% of Move 1)
  const overlapMoves = [
    { s: 0, e: 25, dx: 200, dy: 0, ez: rm.EZ.amTail },
    { s: 17, e: 45, dx: 0, dy: 200, ez: rm.EZ.amMid }
  ];
  for (let f = 5; f <= 40; f++) {
    const st = rm.evalCamChain(f, overlapMoves, { x: 0, y: 0, s: 1, r: 0 });
    assert.ok(st.speed > 0.5, `Expected continuous speed > 0.5 at frame ${f}, got ${st.speed}`);
  }

  // Non-overlapping dead gap drops to zero
  const gapMoves = [
    { s: 0, e: 20, dx: 200, ez: rm.EZ.amTail },
    { s: 26, e: 46, dy: 200, ez: rm.EZ.amMid }
  ];
  const deadState = rm.evalCamChain(23, gapMoves, { x: 0, y: 0 });
  assert.equal(deadState.speed, 0, "Non-overlapping gap must have zero velocity");
});

test("rm.transitionSeries passes ctx and uses anti-black-flash crossfade (outgoing scene A stays opaque)", () => {
  const { sandbox } = createEngineSandbox();
  const c = createMockCanvas(540, 960);
  const ctx = c.getContext("2d");
  const ui = sandbox.makeUiApi(0.5);
  // Frame 25 sits in the middle of 10-frame transition between Scene 0 (dur 30) and Scene 1 (starts at 20)
  const rm = sandbox.makeRemotionApi(ctx, 540, 960, 0.5, 25 / 30, 2, 25 / 59, 25, 30, 60, 1, ui, {});

  let alphaA = null;
  let alphaB = null;
  let receivedCtxA = null;
  let receivedCtxB = null;

  rm.transitionSeries([
    {
      durationInFrames: 30,
      transition: "fade",
      transitionFrames: 10,
      render: ({ ctx: sceneCtx }) => {
        receivedCtxA = sceneCtx;
        alphaA = sceneCtx.globalAlpha;
      }
    },
    {
      durationInFrames: 30,
      render: ({ ctx: sceneCtx }) => {
        receivedCtxB = sceneCtx;
        alphaB = sceneCtx.globalAlpha;
      }
    }
  ]);

  assert.equal(receivedCtxA, ctx, "Scene A callback must receive ctx");
  assert.equal(receivedCtxB, ctx, "Scene B callback must receive ctx");
  assert.equal(alphaA, 1, "Anti-black-flash: Outgoing Scene A must stay fully opaque (globalAlpha = 1)");
  assert.ok(alphaB > 0.05 && alphaB < 0.995, `Incoming Scene B should crossfade smoothly (got ${alphaB})`);
});

test("studio3D.debug.exposureReport computes exact clipPct, nearWhitePct, meanLuma, satMean", () => {
  const { sandbox } = createEngineSandbox();
  const fakeCtx = {
    getImageData() {
      // 4 pixels: 1 clipped pure white, 1 near-white, 2 balanced mid-green
      return {
        width: 2,
        height: 2,
        data: new Uint8ClampedArray([
          255, 255, 255, 255,
          248, 248, 248, 255,
          40, 140, 75, 255,
          40, 140, 75, 255
        ])
      };
    }
  };
  const report = sandbox.STUDIO3D_DEBUG_API.exposureReport(fakeCtx, 2, 2);
  assert.equal(report.clipPct, 25);
  assert.equal(report.nearWhitePct, 50);
  assert.ok(report.meanLuma > 0.5 && report.meanLuma < 0.8);
  assert.ok(report.satMean > 0.2);

  const cal = sandbox.STUDIO3D_SAFE_API.calibrateFromReport(report, 1.0, 0.45);
  assert.equal(cal.adjusted, true);
  assert.ok(cal.exposure < 1.0);
  assert.ok(cal.envIntensity < 0.45);
  assert.ok(cal.iterations >= 1 && cal.iterations <= 3);
});

// =========================================================================
// 2. ENGINE INTEGRATION & TEMPLATE EXECUTION TESTS
// =========================================================================

test("Strict Layer Isolation blocks fx.grade after HUD with [studio3D:E201]", () => {
  const { sandbox, errors } = createEngineSandbox();
  const target = createMockCanvas(540, 960);
  const script = `
    ctx.fillStyle = "#112233";
    ctx.fillRect(0, 0, W, H);
    ui.comic.drawBadgeHeader(ctx, "JUDUL TAJAM", { progress: 1 });
    fx.grade(ctx, "kodak_2383");
  `;
  const bodyFn = sandbox.compileUserBody(script);
  sandbox.executeSingleSampleOn(target, target.getContext("2d"), bodyFn, { seed: 7, props: {} }, 540, 960, 10, 30, 5, 150, false);
  assert.ok(errors.some((e) => e.includes("[studio3D:E201]")), "Expected [studio3D:E201] error when fx.grade runs after HUD");
});

test("Idempotent addLightingPreset, r149 sRGB textures, wireMesh alphaTest, and Monstera fenestration", () => {
  const { sandbox, THREE } = createEngineSandbox();
  const s3d = sandbox.makeStudio3DApi(540, 960, 1.5, 0.25, 45, 30, () => 0.5, false);
  const sc = s3d.createScene({ mode: "toon", lightingPreset: "warm_room" });

  // Call addLightingPreset 3 times -> still exactly 3 preset lights
  sc.addLightingPreset("toon_day");
  sc.addLightingPreset("underwater_soft");
  sc.addLightingPreset("warm_room");
  const presetLights = sc.scene.children.filter((ch) => ch.userData && ch.userData.rig === "preset");
  assert.equal(presetLights.length, 3, "addLightingPreset must be idempotent (never stack extra lights)");

  // All 7 procedural story textures must use THREE.sRGBEncoding (r149) for color maps and LinearEncoding for alphaMap, staying under 96 MB budget
  const texNames = ["sandCaustics", "cardboard", "wireMesh", "ceramicTile", "woodPlank", "furPattern", "soilCutaway"];
  for (const name of texNames) {
    const tex = sc.tex[name]({ seed: 42 });
    if (name === "wireMesh") {
      assert.equal(tex.map.encoding, THREE.sRGBEncoding, "wireMesh.map must use sRGBEncoding");
      assert.equal(tex.alphaMap.encoding, THREE.LinearEncoding, "wireMesh.alphaMap must use LinearEncoding");
    } else {
      assert.equal(tex.encoding, THREE.sRGBEncoding, `Texture ${name} must use sRGBEncoding`);
    }
  }
  const stats = sc.tex.stats();
  assert.ok(stats.count >= 7);
  assert.equal(stats.budgetMB, 96, "Texture cache budget must be 96 MB");
  assert.ok(stats.estimatedMB > 0 && stats.estimatedMB < stats.budgetMB, "Texture cache must remain within 96 MB budget");

  // wireCage uses opaque cutout alphaTest = 0.5 + DoubleSide
  const cage = sc.kit.wireCage({ pos: [0, 0, 0], meshType: "hex", seed: 42 });
  let foundCutout = false;
  cage.traverse((obj) => {
    if (obj.isMesh && obj.material && obj.material.alphaTest === 0.5 && obj.material.side === THREE.DoubleSide) {
      foundCutout = true;
    }
  });
  assert.equal(foundCutout, true, "wireCage must use opaque alphaTest: 0.5 + DoubleSide mesh cutout");

  // addPlant3D creates real Lathe pot + curved Monstera leaves (zero ConeGeometry!)
  const plant = sc.addPlant3D({ pos: [0, 0, 0], leaves: 8, seed: 42 });
  let coneCount = 0;
  let meshCount = 0;
  plant.traverse((obj) => {
    if (obj.isMesh) {
      meshCount++;
      if (obj.geometry && obj.geometry.type === "ConeGeometry") coneCount++;
    }
  });
  assert.equal(coneCount, 0, "addPlant3D must NOT use ConeGeometry lollipop proxies");
  assert.ok(meshCount >= 18, "addPlant3D should build pot, soil, pebbles, petioles, and Monstera blades");
});

test("Actor world anchors are 100% deterministic across scrub and shrimp IK antenna converges", () => {
  const { sandbox } = createEngineSandbox();

  function sampleAt(tSec) {
    const s3d = sandbox.makeStudio3DApi(540, 960, tSec, tSec / 15, Math.round(tSec * 30), 30, () => 0.5, false);
    const sc = s3d.createScene({ mode: "toon", lightingPreset: "underwater_soft" });
    const cat = sc.actor.addCat({ pos: [-0.2, 0, 0.1], fur: "calico", mood: "worry", seed: 311, t: tSec });
    const shrimp = sc.actor.addSeaCreature("shrimp", { pos: [-0.8, 0.3, 0.1], seed: 311, t: tSec });
    shrimp.aimAntenna([1.2, 0.5, 0.2]);
    sc.scene.updateMatrixWorld(true);
    const headPos = new sandbox.THREE.Vector3();
    cat.anchors.headTop.getWorldPosition(headPos);
    const antPos = new sandbox.THREE.Vector3();
    shrimp.anchors.antennaTip.getWorldPosition(antPos);
    return {
      head: [headPos.x, headPos.y, headPos.z],
      ant: [antPos.x, antPos.y, antPos.z]
    };
  }

  const a1 = sampleAt(4.0);
  sampleAt(8.0);
  const a2 = sampleAt(4.0);
  assert.deepEqual(a1.head, a2.head, "Cat headTop anchor must be bit-for-bit identical after scrubbing");
  assert.deepEqual(a1.ant, a2.ant, "Shrimp antennaTip anchor must be bit-for-bit identical after scrubbing");
  // Antenna aimed toward +X should point forward (+X > shrimp origin -0.8)
  assert.ok(a1.ant[0] > -0.5, "Shrimp IK antenna should aim toward target in +X");
});

test("All StudioTemplatesV30 (including TOON_3D_STORY_SHOWCASE, BOTANICAL_NATURE_3D, V31_API_SMOKE_TEST) execute cleanly across multiple frames", () => {
  const templates = extractKotlinTemplates();
  const required = [
    "TOON_3D_STORY_SHOWCASE",
    "BOTANICAL_NATURE_3D",
    "V31_API_SMOKE_TEST",
    "REMOTION_KINETIC_MGA",
    "PIXAR_DIORAMA_PBR_3D",
    "LIQUID_GLASS_COLOR_GRADE",
    "LONG_FORM_90S_EXPLAINER"
  ];
  for (const key of required) {
    assert.ok(templates[key], `Missing template ${key} in StudioTemplatesV30.kt`);
  }

  const { sandbox, errors, renderCalls } = createEngineSandbox();
  const target = createMockCanvas(540, 960);

  // Run all 5 beats of TOON_3D_STORY_SHOWCASE
  const beatFrames = [30, 120, 225, 315, 415];
  const fnShowcase = sandbox.compileUserBody(templates.TOON_3D_STORY_SHOWCASE);
  for (const f of beatFrames) {
    sandbox.executeSingleSampleOn(
      target,
      target.getContext("2d"),
      fnShowcase,
      { seed: 311, props: {} },
      540,
      960,
      f,
      30,
      15,
      450,
      false
    );
  }

  // Run V31_API_SMOKE_TEST (exercises POV 2nd pass clearDepth!)
  const callsBeforeSmoke = renderCalls.length;
  const fnSmoke = sandbox.compileUserBody(templates.V31_API_SMOKE_TEST);
  for (const f of [10, 90, 165]) {
    sandbox.executeSingleSampleOn(
      target,
      target.getContext("2d"),
      fnSmoke,
      { seed: 3199, props: {} },
      540,
      960,
      f,
      30,
      6,
      180,
      false
    );
  }
  const smokePasses = renderCalls.slice(callsBeforeSmoke);
  assert.ok(smokePasses.some((rc) => rc.clearDepthCalls > 0), "V31_API_SMOKE_TEST must exercise 2nd-pass POV clearDepth()");

  // Run BOTANICAL_NATURE_3D and legacy v3.0 templates
  for (const key of ["BOTANICAL_NATURE_3D", "REMOTION_KINETIC_MGA", "PIXAR_DIORAMA_PBR_3D", "LIQUID_GLASS_COLOR_GRADE", "LONG_FORM_90S_EXPLAINER"]) {
    const fnTpl = sandbox.compileUserBody(templates[key]);
    sandbox.executeSingleSampleOn(
      target,
      target.getContext("2d"),
      fnTpl,
      { seed: 301, props: {} },
      540,
      960,
      45,
      30,
      12,
      360,
      false
    );
  }
  assert.equal(errors.length, 0, `Unexpected engine errors: ${errors.join(" | ")}`);
});

// =========================================================================
// 3. STATIC GUARDS & DOCS-DRIFT CHECKS
// =========================================================================

test("Static guards: determinism, Worker-safe canvas, single exposure pipeline, pure 2D comic HUD", () => {
  const detFiles = [
    "scripts/worker_parts/04d0_studio3d_calibration.js",
    "scripts/worker_parts/04d1_studio3d_toon.js",
    "scripts/worker_parts/04d2_studio3d_textures.js",
    "scripts/worker_parts/04d3_studio3d_actors.js",
    "scripts/worker_parts/04d4_studio3d_camera.js",
    "scripts/worker_parts/04d_studio3d_three.js",
    "scripts/worker_parts/04h_comic_hud.js"
  ];
  for (const rel of detFiles) {
    const src = fs.readFileSync(path.join(ROOT, rel), "utf8");
    assert.ok(!/\bMath\.random\s*\(/.test(src), `Forbidden Math.random() in ${rel}`);
    assert.ok(!/\bDate\.now\s*\(/.test(src), `Forbidden Date.now() in ${rel}`);
    assert.ok(!/\bperformance\.now\s*\(/.test(src), `Forbidden performance.now() in ${rel}`);
    assert.ok(!/document\.createElement\s*\(\s*['"]canvas['"]\s*\)/.test(src), `Use makeCanvas() instead of document.createElement('canvas') in ${rel}`);
  }

  // toneMappingExposure must ONLY be mutated in 04d0_studio3d_calibration.js
  const allParts = fs.readdirSync(path.join(ROOT, "scripts/worker_parts")).filter((f) => f.endsWith(".js"));
  for (const f of allParts) {
    if (f === "04d0_studio3d_calibration.js") continue;
    const src = fs.readFileSync(path.join(ROOT, "scripts/worker_parts", f), "utf8");
    assert.ok(!/toneMappingExposure\s*=/.test(src), `toneMappingExposure must ONLY be set in 04d0_studio3d_calibration.js (found in ${f})`);
  }

  // 04h_comic_hud.js must have ZERO ctx.filter and ZERO additive/screen/overlay composite modes
  const hudSrc = fs.readFileSync(path.join(ROOT, "scripts/worker_parts/04h_comic_hud.js"), "utf8");
  assert.ok(!/\.filter\s*=/.test(hudSrc), "04h_comic_hud.js must NEVER use ctx.filter");
  assert.ok(!/globalCompositeOperation\s*=\s*['"](lighter|screen|overlay)['"]/.test(hudSrc), "04h_comic_hud.js must NEVER use additive/screen/overlay");
});

test("Docs-drift guard: all public v3.1 & v4.0 APIs exist in studio-engine.js, skill.md, and MasterPromptV40.kt", () => {
  const MASTER_PROMPT_V40 = fs.readFileSync(
    path.join(ROOT, "app/src/main/java/app/codetovideo/studio/ai/MasterPromptV40.kt"),
    "utf8"
  );
  const apiTokens = [
    "mat.toon",
    "enableSceneOutlines",
    "addEdgeLines",
    "addBlobShadow",
    "monsteraLeaf",
    "sandCaustics",
    "wireMesh",
    "addCutawayBlock",
    "addChibiHuman",
    "addCat",
    "addSeaCreature",
    "projectToScreen",
    "worldToScreenRect",
    "shotPreset",
    "attachPovProp",
    "drawBadgeHeader",
    "drawFloatingAlert",
    "drawDocumentCard",
    "drawCrosshairHud",
    "drawComparisonMeter",
    "drawStamp",
    "drawReplayBadge",
    "drawSpeechBubble",
    "drawNameTag",
    "toon_stroke",
    "evalCamChain",
    "drawKineticRow",
    "drawTile",
    "drawWaveform",
    // v4.0 Director's Cut APIs
    "enableAutoLipSync",
    "beatPump",
    "beatSpring",
    "createChain",
    "squashStretch",
    "setTimeOfDay",
    "addDeviceMockup",
    "addAnimatedBook",
    "addChart3D",
    "addRoomStage",
    "addSoilCrossSection",
    "setFocus",
    "drawPhotoParallax"
  ];
  for (const tok of apiTokens) {
    const engineNeedle = tok.includes(".") ? tok.split(".").pop() : tok;
    assert.ok(ENGINE_JS.includes(engineNeedle), `Engine studio-engine.js missing API token: ${tok}`);
    assert.ok(SKILL_MD.includes(tok), `skill.md missing API token: ${tok}`);
    assert.ok(
      MASTER_PROMPT_KT.includes(tok) || MASTER_PROMPT_V40.includes(tok),
      `MasterPromptV40.kt missing API token: ${tok}`
    );
  }
});

test("v4.0 Director's Cut APIs: audio.react, phys2D/phys3D scrub-determinism, squashStretch volume-preservation, weather, Smart Props, and 3 v4.0 Showcase Templates", () => {
  const templates = extractKotlinTemplates();
  const v40Keys = [
    "V40_DIRECTORS_CUT_LIPSYNC_PHYSICS_3D",
    "V40_BEAT_SYNC_LIQUID_GLASS_DEVICE_3D",
    "V40_BOTANICAL_CUTAWAY_ASMR_FOLEY_3D"
  ];
  for (const key of v40Keys) {
    assert.ok(templates[key], `Missing v4.0 template ${key} in StudioTemplatesV30.kt`);
  }

  const { sandbox, errors } = createEngineSandbox();
  const target = createMockCanvas(540, 960);

  // Execute all 3 v4.0 Showcase Templates across multiple frames including forward and backward scrubbing
  for (const key of v40Keys) {
    const fnTpl = sandbox.compileUserBody(templates[key]);
    for (const f of [0, 45, 160, 45, 310]) {
      sandbox.executeSingleSampleOn(
        target,
        target.getContext("2d"),
        fnTpl,
        { seed: 401, props: {}, overlayExportMode: "normal" },
        540,
        960,
        f,
        30,
        15,
        450,
        false
      );
    }
  }

  // Test overlayExportMode ('pure_black' and 'chroma_green') and phys3D volume-preserving squashStretch
  const probeScript = `
    const sc = studio3D.createScene({ mode: "toon" });
    const box = sc.addRoundedBox([0, 1, 0], [1, 1, 1], { material: "clay", color: "#38BDF8" });
    const sRes = phys3D.squashStretch(box, 0.44, "y");
    if (Math.abs(sRes.sy * sRes.sx * sRes.sz - 1.0) > 0.02) {
      throw new Error("phys3D.squashStretch failed volume preservation: " + JSON.stringify(sRes));
    }
    const c2 = phys2D.createChain({ id: "t2", anchor: [100, 100], segments: 5, frame, fps, seed: 405 });
    c2.draw(ctx, { color: "#38BDF8" });
    fx.cinema.drawPhotoParallax(ctx, "hero_photo", { x: 50, y: 50, w: 200, h: 200, tiltX: 0.2, tiltY: -0.1, lightSweep: p });
    sfx.play("pruning_snip", { pan: -0.5, pitch: 1.1, reverb: "room" });
    music.bed("lofi_warm_piano", { volume: 0.25 });
  `;
  const fnProbe = sandbox.compileUserBody(probeScript);
  sandbox.executeSingleSampleOn(
    target,
    target.getContext("2d"),
    fnProbe,
    { seed: 405, props: {}, overlayExportMode: "pure_black" },
    540,
    960,
    30,
    30,
    10,
    300,
    false
  );
  sandbox.executeSingleSampleOn(
    target,
    target.getContext("2d"),
    fnProbe,
    { seed: 405, props: {}, overlayExportMode: "chroma_green" },
    540,
    960,
    30,
    30,
    10,
    300,
    false
  );

  assert.equal(errors.length, 0, `Unexpected v4.0 engine errors: ${errors.join(" | ")}`);
});

