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
    fillRect() {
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
    save() {}, restore() {}, beginPath() {}, closePath() {},
    arc() {}, fill() {}, stroke() {}, moveTo() {}, lineTo() {},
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
    getContext(kind) { return kind === "2d" ? ctx : null; },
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
  let activeTarget = null;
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
    createTexture() { return {}; },
    bindTexture() {},
    texParameteri() {},
    texImage2D(_t, _l, internalFmt) { this._fmt = internalFmt; },
    createFramebuffer() { return {}; },
    bindFramebuffer() {},
    framebufferTexture2D(_t, att) { this._att = att; },
    checkFramebufferStatus() {
      if (this._fmt === 0x8814 && capsOverride.rgba32fComplete === false) return 0x8cd6;
      if (this._fmt === 0x881a && capsOverride.rgba16fComplete === false) return 0x8cd6;
      if (this._att === 0x8d00 && capsOverride.depthTextureComplete === false) return 0x8cd6;
      return 0x8cd5;
    },
    deleteFramebuffer() {},
    deleteTexture() {}
  };

  return {
    domElement: createCanvas2DStub(256, 256).canvas,
    toneMapping: 0,
    toneMappingExposure: 1.0,
    outputColorSpace: "srgb",
    shadowMap: { enabled: true, type: 2 },
    info: { render: { calls: 12, triangles: 2400 }, memory: { geometries: 4, textures: 2 } },
    capabilities: { isWebGL2: !capsOverride.webgl1, maxTextureSize: capsOverride.maxTextureSize || 8192 },
    getContext() { return gl; },
    setPixelRatio() {},
    setSize(w, h) { this.domElement.width = w; this.domElement.height = h; },
    getRenderTarget() { return activeTarget; },
    setRenderTarget(rt) { activeTarget = rt; },
    setClearColor() {},
    clear() {},
    render() { this.info.render.calls += 1; },
    dispose() {}
  };
}

function loadEngineSandbox(capsOverride = {}) {
  const ctx = {
    console,
    Math, Date, JSON, Object, Array, Map, Set, WeakSet, Number, String, Boolean, RegExp, Error, TypeError, RangeError,
    Float32Array, Uint8Array, Uint8ClampedArray, Uint16Array, Uint32Array, Int32Array, ArrayBuffer, DataView,
    Promise,
    performance: { now: () => Date.now() },
    setTimeout,
    clearTimeout,
    document: {
      createElement(tag) {
        if (tag === "canvas") return createCanvas2DStub(256, 256).canvas;
        return { style: {} };
      }
    }
  };
  ctx.globalThis = ctx;
  ctx.window = ctx;
  ctx.self = ctx;
  vm.createContext(ctx);
  vm.runInContext(THREE_SRC, ctx);
  vm.runInContext(LOADERS_SRC, ctx);
  ctx.THREE.WebGLRenderer = function MockWebGLRenderer() {
    return createFakeRenderer(capsOverride);
  };
  ctx.THREE.PMREMGenerator = function MockPMREMGenerator() {
    return {
      compileEquirectangularShader() {},
      fromScene() {
        return {
          texture: new ctx.THREE.Texture(),
          dispose() {}
        };
      },
      dispose() {}
    };
  };
  vm.runInContext(ENGINE_SRC, ctx);
  return { engine: ctx.StudioEngine, THREE: ctx.THREE, ctx };
}

function makeRuntimeEnv(capsOverride = {}) {
  const { engine, THREE } = loadEngineSandbox(capsOverride);
  const renderer = new THREE.WebGLRenderer();
  const capabilities = engine.detectRendererCapabilities(renderer);
  const scene = new THREE.Scene();
  const camera = new THREE.PerspectiveCamera(45, 9 / 16, 0.1, 200);
  camera.position.set(0, 1.5, 5);
  camera.lookAt(0, 0.5, 0);
  camera.updateMatrixWorld(true);
  const tracker = engine.createV12ResourceRegistry("phase3_test_proj", 1);
  const compositor = engine.createV12MultiPassCompositor(renderer, capabilities, tracker, { seed: 42 });
  const pmremCache = engine.createV12PmremCache(6);
  const sessionLike = {
    projectId: "phase3_test_proj",
    projectRevision: 1,
    setProjectRevision(r) { this.projectRevision = r; },
    renderer,
    scene,
    camera,
    tracker,
    capabilities,
    qualityTier: capabilities.qualityTier,
    renderMode: engine.V12_RENDER_MODES.VIEWPORT_PREVIEW,
    compositor,
    pmremCache,
    lookdev: null,
    iblNamespace: null,
    stage25d: null
  };
  sessionLike.lookdev = engine.createV12LookDevController(sessionLike);
  sessionLike.iblNamespace = engine.createV12IblNamespace(() => sessionLike);
  sessionLike.stage25d = engine.createV12Stage25DNamespace(() => sessionLike);
  const getCtx = () => sessionLike;
  return { engine, THREE, renderer, capabilities, scene, camera, tracker, compositor, sessionLike, getCtx };
}

// ============================================================================
// 7.1 PLACEMENT TESTS — sc.place()
// ============================================================================
test("7.1 Placement: onTopOf resolves real surface contact, rotated boxes, parent transforms, non-horizontal normal alignment, and measured residuals", () => {
  const { engine, THREE, scene, getCtx } = makeRuntimeEnv();
  const place = engine.createV12PlaceNamespace(getCtx);

  const table = new THREE.Mesh(new THREE.BoxGeometry(4, 1, 4), new THREE.MeshStandardMaterial());
  table.name = "table_surface";
  table.position.set(0, 0.5, 0); // top at world Y = 1.0
  scene.add(table);

  const parentGroup = new THREE.Group();
  parentGroup.position.set(2.0, 3.0, -1.5);
  parentGroup.rotation.y = Math.PI / 6;
  scene.add(parentGroup);

  const rotatedCube = new THREE.Mesh(new THREE.BoxGeometry(1, 1, 1), new THREE.MeshStandardMaterial());
  rotatedCube.name = "rotated_cube";
  rotatedCube.rotation.set(Math.PI / 4, 0, Math.PI / 4);
  rotatedCube.position.set(1.0, 4.0, 0.5);
  parentGroup.add(rotatedCube);

  const res = place(rotatedCube).onTopOf(table, { anchor: "BOTTOM_CENTER", offsetX: 0.25, offsetZ: -0.15 });
  assert.equal(res.ok, true);
  assert.equal(res.operation, "onTopOf");
  assert.ok(res.residualGapMm <= 0.5, `Expected near-zero contact gap, got ${res.residualGapMm} mm`);
  assert.ok(res.penetrationMm <= 0.5, `Expected zero penetration, got ${res.penetrationMm} mm`);

  rotatedCube.updateMatrixWorld(true);
  const worldBox = new THREE.Box3().setFromObject(rotatedCube);
  assert.ok(Math.abs(worldBox.min.y - 1.0) < 0.002, `Rotated child bottom Y=${worldBox.min.y} must touch table top 1.0`);

  const ramp = new THREE.Mesh(new THREE.BoxGeometry(4, 0.2, 4), new THREE.MeshStandardMaterial());
  ramp.name = "sloped_ramp";
  ramp.position.set(0, 0.5, 0);
  ramp.rotation.z = Math.PI / 8;
  scene.add(ramp);
  ramp.updateMatrixWorld(true);

  const crate = new THREE.Mesh(new THREE.BoxGeometry(0.4, 0.4, 0.4), new THREE.MeshStandardMaterial());
  crate.name = "crate";
  scene.add(crate);

  const slopeRes = place(crate).onTopOf(ramp, { alignNormal: true });
  assert.equal(slopeRes.ok, true);
  assert.ok(Math.abs(slopeRes.contactNormal.x) > 0.3, "Normal alignment must detect sloped surface normal");
  assert.ok(slopeRes.contactNormal.y > 0.85);
});

test("7.1 Placement: standingOn selects correct stair tread and rejects invalid step index with PLACEMENT_STEP_OUT_OF_RANGE", () => {
  const { engine, THREE, scene, getCtx } = makeRuntimeEnv();
  const place = engine.createV12PlaceNamespace(getCtx);

  const scTop = engine.getTopLevelSc();
  const stairSurface = scTop.ground.createStairSurface({
    stepCount: 5,
    rise: 0.2,
    run: 0.35,
    width: 2.0,
    baseY: 0,
    startZ: 0
  });

  const rig = new THREE.Group();
  rig.name = "hero_rig";
  const body = new THREE.Mesh(new THREE.BoxGeometry(0.3, 1.6, 0.25), new THREE.MeshStandardMaterial());
  body.position.y = 0.8;
  rig.add(body);
  scene.add(rig);

  const okRes = place(rig).standingOn(stairSurface, { step: 2, footAnchor: "CENTER", facingAngle: 0.2 });
  assert.equal(okRes.ok, true);
  assert.equal(okRes.operation, "standingOn");
  assert.equal(okRes.stepIndex, 2);
  assert.ok(okRes.residualGapMm < 1.0);
  const rigBox = new THREE.Box3().setFromObject(rig);
  assert.ok(Math.abs(rigBox.min.y - 0.6) < 0.002, `Rig feet Y=${rigBox.min.y} must stand on step 2 tread Y=0.6`);

  const badRes = place(rig).standingOn(stairSurface, { step: 9 });
  assert.equal(badRes.ok, false);
  assert.equal(badRes.error.code, "PLACEMENT_STEP_OUT_OF_RANGE");
});

test("7.1 Placement: clingingTo produces stable deterministic same-seed transforms and nextTo respects side and gap", () => {
  const { engine, THREE, scene, getCtx } = makeRuntimeEnv();
  const place = engine.createV12PlaceNamespace(getCtx);

  const leaf = new THREE.Mesh(new THREE.BoxGeometry(2, 0.08, 1.2), new THREE.MeshStandardMaterial());
  leaf.name = "botanical_leaf";
  scene.add(leaf);

  const dropGeo = new THREE.SphereGeometry(0.03, 8, 8);
  const dropMat = new THREE.MeshStandardMaterial();
  const dropsA = new THREE.InstancedMesh(dropGeo, dropMat, 12);
  const dropsB = new THREE.InstancedMesh(dropGeo, dropMat, 12);
  scene.add(dropsA, dropsB);

  const rA = place(dropsA).clingingTo(leaf, { count: 12, seed: 2026, scaleRange: [0.5, 1.3], normalOffset: 0.01 });
  const rB = place(dropsB).clingingTo(leaf, { count: 12, seed: 2026, scaleRange: [0.5, 1.3], normalOffset: 0.01 });
  assert.equal(rA.ok, true);
  assert.equal(rB.ok, true);
  assert.equal(rA.count, 12);
  assert.deepEqual(rA.transforms, rB.transforms, "Repeated same-seed clingingTo placement must match bit-for-bit");

  const refBox = new THREE.Mesh(new THREE.BoxGeometry(1.0, 1.0, 1.0), new THREE.MeshStandardMaterial());
  refBox.name = "ref_box";
  refBox.position.set(0, 0.5, 0);
  const sideBox = new THREE.Mesh(new THREE.BoxGeometry(0.6, 0.8, 0.6), new THREE.MeshStandardMaterial());
  sideBox.name = "side_box";
  scene.add(refBox, sideBox);

  const nextRes = place(sideBox).nextTo(refBox, { side: "right", gap: 0.25, alignBottom: true });
  assert.equal(nextRes.ok, true);
  assert.equal(nextRes.side, "right");
  assert.ok(Math.abs(nextRes.measuredSeparationMeters - 0.25) < 0.002, `Expected 0.25m gap, got ${nextRes.measuredSeparationMeters}`);
  const bRef = new THREE.Box3().setFromObject(refBox);
  const bSide = new THREE.Box3().setFromObject(sideBox);
  assert.ok(Math.abs(bSide.min.y - bRef.min.y) < 0.002, "alignBottom must align bottom planes");
});

// ============================================================================
// 7.2 LOOKDEV PRESET TESTS — sc.lookdev()
// ============================================================================
test("7.2 LookDev: all 6 presets exist, configure actual renderer/compositor/IBL/lights, validate overrides, and report degraded features honestly", () => {
  const { engine, getCtx } = makeRuntimeEnv();
  const lookdevDir = engine.createV12LookDevPresetDirector(getCtx);

  const requiredPresets = [
    "blender_macro_botanical",
    "atelier_product_glass",
    "chiaroscuro_cinema",
    "golden_hour_story",
    "midnight_neon_editorial",
    "illustrated_25d_history"
  ];
  for (const name of requiredPresets) {
    assert.ok(engine.V12_LOOKDEV_PRESETS[name], `Missing preset ${name}`);
    const applied = lookdevDir(name);
    assert.equal(applied.ok, true, `Preset ${name} failed`);
    assert.equal(applied.preset, name);
    assert.ok(applied.activeFeatures.includes("agx_tonemapping"));
    assert.ok(applied.activeFeatures.includes("three_point_lighting"));
    assert.ok(applied.activeFeatures.some((f) => f.startsWith("procedural_ibl:")));
  }

  const badKey = lookdevDir("chiaroscuro_cinema", { unknownMagicSetting: 99 });
  assert.equal(badKey.ok, true);
  assert.ok(badKey.warnings.some((w) => w.includes("unknownMagicSetting")), "Unknown override key must emit warning");

  const badExp = lookdevDir("chiaroscuro_cinema", { exposure: Number.NaN });
  assert.equal(badExp.ok, false);
  assert.equal(badExp.error.code, "E_LOOKDEV_INVALID_OVERRIDE");

  const lowEnv = makeRuntimeEnv({ webgl1: true, rgba16fComplete: false, rgba32fComplete: false, depthTextureComplete: false });
  const lowLookdev = engine.createV12LookDevPresetDirector(lowEnv.getCtx);
  const lowRes = lowLookdev("blender_macro_botanical");
  assert.equal(lowRes.ok, true);
  assert.ok(lowRes.degradedFeatures.length > 0, "Constrained GPU must report degraded features honestly");
  assert.ok(lowRes.warnings.length > 0);
});

// ============================================================================
// 7.3 CAMERA GRAMMAR TESTS — sc.cam.direct()
// ============================================================================
test("7.3 Camera: all 7 shots exist, documented 35mm lens math maps to vFov, focus drives Phase 2 DoF, handheld is seeded, whip_pan bounded, clearObstacles warns, order-independent", () => {
  const { engine, THREE, scene, camera, compositor, getCtx } = makeRuntimeEnv();
  const camDir = engine.createV12CameraDirector(getCtx);

  const hero = new THREE.Mesh(new THREE.BoxGeometry(0.6, 0.8, 0.6), new THREE.MeshStandardMaterial());
  hero.name = "cam_hero";
  hero.position.set(0, 0.4, 0);
  scene.add(hero);

  const requiredShots = [
    "macro_orbit_reveal",
    "dolly_push",
    "crane_rise",
    "handheld_intimate",
    "whip_pan_cut",
    "multiplane_drift",
    "rack_focus_dialogue"
  ];
  assert.deepEqual([...engine.V12_CAMERA_SHOT_TYPES], requiredShots);

  const expected85Fov = 2 * Math.atan(12 / 85) * (180 / Math.PI);
  const ctrl = camDir.direct({
    shot: "macro_orbit_reveal",
    focusTarget: hero,
    lensMM: 85,
    fStop: 2.0,
    durationInFrames: 120
  });
  assert.equal(ctrl.ok, true);
  const evalMid = ctrl.evaluateAt({ frameIndex: 60, timeSec: 2.0, durationInFrames: 120, fps: 30 });
  assert.equal(evalMid.ok, true);
  assert.equal(evalMid.dofSynced, true);
  assert.ok(Math.abs(camera.fov - expected85Fov) < 0.01, `85mm lens should produce vFov=${expected85Fov}, got ${camera.fov}`);
  const compStatus = compositor.getStatus();
  assert.equal(compStatus.postProcessing.depthOfField.active, true, "fStop 2.0 must activate Phase 2 DoF");

  // Order-independence: 110 -> 15 -> 60 matches 60 fresh
  ctrl.evaluateAt({ frameIndex: 110, timeSec: 110 / 30, durationInFrames: 120, fps: 30 });
  ctrl.evaluateAt({ frameIndex: 15, timeSec: 15 / 30, durationInFrames: 120, fps: 30 });
  const evalMidAgain = ctrl.evaluateAt({ frameIndex: 60, timeSec: 2.0, durationInFrames: 120, fps: 30 });
  assert.deepEqual(evalMid.position, evalMidAgain.position);
  assert.deepEqual(evalMid.rotation, evalMidAgain.rotation);

  // Handheld seeded determinism
  const hh1 = camDir.direct({ shot: "handheld_intimate", focusTarget: [0, 0.5, 0], handheldMicro: { enabled: true, seed: 777 }, distance: 2.5 });
  const hha = hh1.evaluateAt({ frameIndex: 41, timeSec: 1.37 });
  const hh2 = camDir.direct({ shot: "handheld_intimate", focusTarget: [0, 0.5, 0], handheldMicro: { enabled: true, seed: 777 }, distance: 2.5 });
  const hhb = hh2.evaluateAt({ frameIndex: 41, timeSec: 1.37 });
  assert.deepEqual(hha.position, hhb.position, "Seeded handheld motion must be bit-for-bit reproducible");

  // Whip pan bounded sweep (sweeps yaw rotation cleanly within +/- PI)
  const wp = camDir.direct({ shot: "whip_pan_cut", focusTarget: [0, 0, 0], panAngleRad: Math.PI * 0.5, durationInFrames: 30 });
  const wp0 = wp.evaluateAt({ frameIndex: 0, timeSec: 0 });
  const wp1 = wp.evaluateAt({ frameIndex: 30, timeSec: 1.0 });
  assert.notEqual(wp0.rotation.y, wp1.rotation.y, "Whip pan must sweep camera yaw rotation cleanly");
  assert.ok(Math.abs(wp1.rotation.y - wp0.rotation.y) <= Math.PI + 0.01, "Whip pan yaw excursion must be bounded");

  // Multiplane drift respects layer depth
  const mp = camDir.direct({ shot: "multiplane_drift", focusTarget: [0, 0, 0], layerDepthSpan: 6.0, driftMeters: 0.9, durationInFrames: 90 });
  const mpMid = mp.evaluateAt({ frameIndex: 45, timeSec: 1.5 });
  assert.ok(mpMid.position.z > 2.0, "Multiplane drift must frame 2.5D layers cleanly");

  // Rack focus dialogue shifts focus between two subjects
  const subA = new THREE.Mesh(new THREE.BoxGeometry(0.4, 0.4, 0.4), new THREE.MeshStandardMaterial());
  subA.position.set(-0.5, 0.5, 1.5);
  const subB = new THREE.Mesh(new THREE.BoxGeometry(0.4, 0.4, 0.4), new THREE.MeshStandardMaterial());
  subB.position.set(0.5, 0.5, -2.5);
  scene.add(subA, subB);
  const rf = camDir.direct({ shot: "rack_focus_dialogue", focusTarget: subA, secondaryFocusTarget: subB, durationInFrames: 60 });
  const rfStart = rf.evaluateAt({ frameIndex: 0, timeSec: 0 });
  const rfEnd = rf.evaluateAt({ frameIndex: 60, timeSec: 2.0 });
  assert.ok(rfEnd.focusDistance > rfStart.focusDistance + 1.5, "Rack focus must shift focal plane from near subject to far subject");

  // clearObstacles detects blocking wall & adjusts / warns
  const blockerWall = new THREE.Mesh(new THREE.BoxGeometry(6, 6, 0.2), new THREE.MeshStandardMaterial());
  blockerWall.position.set(0, 1.0, 2.0);
  blockerWall.name = "blocking_wall";
  scene.add(blockerWall);
  blockerWall.updateMatrixWorld(true);

  const blockedCam = camDir.direct({
    shot: "dolly_push",
    focusTarget: [0, 0.5, 0],
    distance: 4.0,
    clearObstacles: true
  });
  const obsEval = blockedCam.evaluateAt({ frameIndex: 0, timeSec: 0 });
  assert.equal(obsEval.ok, true);
  assert.equal(obsEval.obstacleAdjusted, true, "clearObstacles must adjust around blocking geometry");
  assert.equal(obsEval.blockedBy, "blocking_wall");

  const serialized = JSON.stringify(ctrl.serialize());
  assert.ok(serialized.includes("macro_orbit_reveal"));
});

// ============================================================================
// 7.4 MODULAR MULTI-SCENE PROJECT RUNNER & TRANSITIONS TESTS (3 SCENES)
// ============================================================================
test("7.4 Project Runner: 3-scene modular project validates, resolves OVERLAP_START timeline, evaluates all 5 transitions deterministically in random order, isolates scene failures, disposes on reload, and preserves legacy v11.5 scripts", async () => {
  const { engine, renderer, capabilities } = makeRuntimeEnv();
  const events = [];
  const runner = engine.createV12ModularProjectRunner({
    onEvent: (ev) => events.push(ev),
    renderer,
    capabilities
  });

  const makeThreeSceneManifest = () => ({
    format: "codetovideo-project",
    schemaVersion: 120,
    projectId: "aether_3scene_demo",
    projectRevision: 1,
    name: "Aether Three-Scene Demo",
    settings: {
      width: 64,
      height: 64,
      fps: { numerator: 30, denominator: 1 },
      durationInFrames: 156,
      colorSpace: "srgb",
      renderMode: "CINEMA_EXPORT",
      qualityTier: "MOBILE_BALANCED"
    },
    entry: "scenes/scene_01.js",
    lookdev: "lookdev.js",
    scenes: [
      { id: "scene_01", source: "scenes/scene_01.js", startFrame: 0, durationInFrames: 60, transitionOut: { type: "crossfade", durationInFrames: 12 } },
      { id: "scene_02", source: "scenes/scene_02.js", startFrame: 48, durationInFrames: 60, transitionOut: { type: "match_cut_zoom", durationInFrames: 12 } },
      { id: "scene_03", source: "scenes/scene_03.js", startFrame: 96, durationInFrames: 60 }
    ],
    assetsManifest: "assets/manifest.json",
    overrides: "overrides.json"
  });

  const files = {
    "lookdev.js": `
      export function applyLookDev(ctx) {
        ctx.lookdevApplied = true;
      }
    `,
    "scenes/scene_01.js": `
      export const sceneMeta = { id: "scene_01", schemaVersion: 120 };
      export function setup(ctx) {
        const m = new THREE.Mesh(new THREE.BoxGeometry(1,1,1), new THREE.MeshStandardMaterial());
        m.name = "hero_cube";
        ctx.track(m.geometry, "geometry");
        ctx.track(m.material, "material");
        ctx.scene.add(m);
        ctx.state.hero = m;
      }
      export function onFrame(state) {
        state.state.hero.rotation.y = state.localTimeSec * 2.0;
      }
    `,
    "scenes/scene_02.js": `
      export const sceneMeta = { id: "scene_02", schemaVersion: 120 };
      export function setup(ctx) {
        const s = new THREE.Mesh(new THREE.SphereGeometry(0.5, 16, 16), new THREE.MeshStandardMaterial());
        s.name = "hero_orb";
        ctx.track(s.geometry, "geometry");
        ctx.track(s.material, "material");
        ctx.scene.add(s);
        ctx.state.orb = s;
      }
      export function onFrame(state) {
        state.state.orb.position.y = Math.sin(state.localTimeSec * 3.0) * 0.5;
      }
    `,
    "scenes/scene_03.js": `
      export const sceneMeta = { id: "scene_03", schemaVersion: 120 };
      export function setup(ctx) {
        const c = new THREE.Mesh(new THREE.CylinderGeometry(0.3, 0.3, 1.2, 16), new THREE.MeshStandardMaterial());
        c.name = "hero_pillar";
        ctx.track(c.geometry, "geometry");
        ctx.track(c.material, "material");
        ctx.scene.add(c);
        ctx.state.pillar = c;
      }
      export function onFrame(state) {
        state.state.pillar.rotation.z = state.localTimeSec;
      }
    `
  };

  const loadRes = runner.loadProject({
    requestId: "req-load-1",
    projectJson: makeThreeSceneManifest(),
    files,
    overridesJson: {
      projectId: "aether_3scene_demo",
      projectRevision: 1,
      objects: {
        hero_cube: { position: { x: 1.5, y: 2.0, z: 0.0 } }
      }
    }
  });
  assert.equal(loadRes.ok, true);
  assert.equal(loadRes.loadedSceneIds.length, 3);
  assert.equal(runner.TIMELINE_MODEL, "OVERLAP_START");
  assert.ok(events.some((e) => e.type === "project.load.request" && e.protocolVersion === 120));
  assert.ok(events.some((e) => e.type === "project.load.started"));
  assert.ok(events.some((e) => e.type === "project.load.progress"));
  assert.ok(events.some((e) => e.type === "project.load.completed"));

  // Check global/local timeline math without transition double-counting
  const f10 = runner.evaluateGlobalFrame(10);
  assert.equal(f10.ok, true);
  assert.equal(f10.primary.sceneId, "scene_01");
  assert.equal(f10.primary.sceneLocalFrame, 10);
  assert.equal(f10.transition, null);
  assert.equal(f10.primary.overrideReport.applied, 1, "Non-destructive override must apply to hero_cube");

  // Frame 54 is inside 12-frame crossfade overlap between scene_01 (48..59) and scene_02 (local 6)
  const f54a = runner.evaluateGlobalFrame(54);
  assert.equal(f54a.ok, true);
  assert.ok(f54a.transition && f54a.transition.active);
  assert.equal(f54a.transition.type, "crossfade");
  assert.equal(f54a.primary.sceneId, "scene_01");
  assert.equal(f54a.primary.sceneLocalFrame, 54);
  assert.equal(f54a.secondary.sceneId, "scene_02");
  assert.equal(f54a.secondary.sceneLocalFrame, 6);
  assert.equal(f54a.transitionExecution.feedbackLoopSafe, true);

  // Random-order scrubbing: jump to scene 3, scene 1, back to transition frame 54 -> identical!
  runner.evaluateGlobalFrame(120);
  runner.evaluateGlobalFrame(2);
  const f54b = runner.evaluateGlobalFrame(54);
  assert.deepEqual(f54a.transition, f54b.transition);
  assert.equal(f54a.primary.scene.getObjectByName("hero_cube").rotation.y, f54b.primary.scene.getObjectByName("hero_cube").rotation.y);
  assert.equal(f54a.secondary.scene.getObjectByName("hero_orb").position.y, f54b.secondary.scene.getObjectByName("hero_orb").position.y);

  // Verify ALL 5 GPU transition types deterministically
  const bufA = new Uint8ClampedArray(16 * 16 * 4);
  const bufB = new Uint8ClampedArray(16 * 16 * 4);
  for (let i = 0; i < 16 * 16; i++) {
    bufA[i * 4] = 200; bufA[i * 4 + 1] = 30; bufA[i * 4 + 2] = 30; bufA[i * 4 + 3] = 255;
    bufB[i * 4] = 30; bufB[i * 4 + 1] = 60; bufB[i * 4 + 2] = 220; bufB[i * 4 + 3] = 255;
  }
  assert.equal(engine.V12_TRANSITION_TYPES.length, 5);
  for (const tType of engine.V12_TRANSITION_TYPES) {
    const out1 = engine.evaluateV12SceneTransitionPixels(tType, bufA, bufB, 16, 16, 0.5);
    const out2 = engine.evaluateV12SceneTransitionPixels(tType, bufA, bufB, 16, 16, 0.5);
    assert.deepEqual(Array.from(out1), Array.from(out2), `Transition ${tType} must be deterministic`);
    assert.notDeepEqual(Array.from(out1), Array.from(bufA), `Transition ${tType} must transform scene outputs`);
  }

  // Non-destructive overrides rejects stale revision (< activeRevision)
  const staleRes = runner.setOverrides({ projectId: "aether_3scene_demo", projectRevision: 0, objects: {} });
  assert.equal(staleRes.ok, false);
  assert.equal(staleRes.error.code, "E_OVERRIDES_STALE_REVISION");

  // Scene runtime exception isolation: failing scene_02 does not corrupt scene_01
  const faultFiles = Object.assign({}, files, {
    "scenes/scene_02.js": `
      export function setup(ctx) {}
      export function onFrame() { throw new Error("Simulated scene_02 crash"); }
    `
  });
  const faultRunner = engine.createV12ModularProjectRunner({ renderer, capabilities });
  const faultLoad = faultRunner.loadProject({ projectJson: makeThreeSceneManifest(), files: faultFiles });
  assert.equal(faultLoad.ok, true);
  const badFrame = faultRunner.evaluateGlobalFrame(70);
  assert.equal(badFrame.ok, false);
  assert.equal(badFrame.primary.error.code, "E_SCENE_FRAME_FAILED");
  const goodFrame = faultRunner.evaluateGlobalFrame(10);
  assert.equal(goodFrame.ok, true);
  assert.equal(goodFrame.primary.sceneId, "scene_01");

  // Project reload disposes previous scene GPU resources
  const reloadRes = runner.loadProject({ requestId: "req-load-2", projectJson: makeThreeSceneManifest(), files });
  assert.equal(reloadRes.ok, true);
  const unloadEv = events.find((e) => e.type === "project.unload.completed");
  assert.ok(unloadEv && unloadEv.payload.disposedResources > 0, "Reload must dispose old scene GPU resources");
  faultRunner.unloadProject();
  runner.unloadProject();

  // Legacy single-file v11.5 compatibility check
  const { canvas } = createCanvas2DStub(128, 128);
  const legacyPromise = engine.renderPreviewToCanvas(canvas, {
    schemaVersion: 115,
    sourceBody: `ctx.fillStyle = "#224488"; ctx.fillRect(0, 0, W, H);`,
    W: 128,
    H: 128,
    frame: 0,
    fps: 30,
    D: 3,
    totalFrames: 90
  });
  assert.equal(typeof legacyPromise.then, "function");
  const legacyRes = await legacyPromise;
  assert.equal(legacyRes.width, 128);
  assert.equal(legacyRes.height, 128);
});

// ============================================================================
// 7.5 LINTER TESTS — studio.lint()
// ============================================================================
test("7.5 Linter: detects unbeveled primitives, invalid materials, floating & penetrating meshes, WCAG contrast, safe-zone overflow, audio provider contract, reversible autoFix, revision bump, and autoFix=false non-mutation", () => {
  const { engine, THREE, scene, sessionLike, getCtx } = makeRuntimeEnv();
  const lintEvents = [];
  const linter = engine.createV12StudioLinter(getCtx, (ev) => lintEvents.push(ev));

  sessionLike.lookdev.configure({ toneMapping: "AGX", exposure: 1.0 });

  const heroBad = new THREE.Mesh(
    new THREE.BoxGeometry(1.0, 1.0, 1.0),
    new THREE.MeshStandardMaterial({ roughness: 1.8, metalness: -0.2 })
  );
  heroBad.name = "hero_box_floating";
  heroBad.userData.v12Role = "hero";
  heroBad.position.set(0, 0.55, 0); // bottom at +0.05m (+50mm)
  scene.add(heroBad);

  const sunkProp = new THREE.Mesh(
    new THREE.BoxGeometry(0.4, 0.4, 0.4),
    new THREE.MeshPhysicalMaterial({ roughness: 0.4, metalness: 0.1, ior: 1.5 })
  );
  sunkProp.name = "sunk_prop";
  sunkProp.userData.v12Beveled = true;
  sunkProp.position.set(1.2, 0.12, 0); // bottom at -0.08m (-80mm)
  scene.add(sunkProp);

  const hudList = [
    {
      id: "hud_cta_overflow",
      x: 0.72,
      y: 0.86,
      w: 0.26,
      h: 0.08,
      normalized: true,
      fontSizePx: 18,
      fgColor: "#777777",
      bgColor: "#888888"
    },
    {
      id: "hud_dynamic_title",
      x: 0.10,
      y: 0.18,
      w: 0.65,
      h: 0.10,
      normalized: true,
      fontSizePx: 42,
      fgColor: "#FFFFFF",
      backgroundMode: "scene_dependent"
    }
  ];

  // Preview run (autoFix: false) -> MUST NOT mutate objects or bump revision
  const posBeforeY = heroBad.position.y;
  const roughBefore = heroBad.material.roughness;
  const hudBeforeX = hudList[0].x;
  const previewReport = linter.lint({
    autoFix: false,
    hudElements: hudList,
    safeZoneProfile: "tiktok_9x16"
  });

  assert.equal(previewReport.ok, true);
  assert.equal(previewReport.revision, 1, "autoFix=false must not bump revision");
  assert.equal(previewReport.autoFixes.length, 0);
  assert.equal(heroBad.position.y, posBeforeY, "autoFix=false must not mutate position");
  assert.equal(heroBad.material.roughness, roughBefore, "autoFix=false must not mutate material");
  assert.equal(hudList[0].x, hudBeforeX, "autoFix=false must not mutate HUD");

  const codes = new Set(previewReport.issues.map((i) => i.code));
  assert.ok(codes.has("UNBEVELED_PRIMITIVE"));
  assert.ok(codes.has("INVALID_MATERIAL_PARAMETER"));
  assert.ok(codes.has("FLOATING_OBJECT"));
  assert.ok(codes.has("FLOOR_PENETRATION"));
  assert.ok(codes.has("HUD_LOW_CONTRAST"));
  assert.ok(codes.has("HUD_CONTRAST_REQUIRES_VISUAL_REVIEW"));
  assert.ok(codes.has("SAFE_ZONE_OVERFLOW"));
  assert.ok(codes.has("AUDIO_MEASUREMENT_NOT_AVAILABLE"));
  assert.equal(previewReport.capabilities.audio.integratedLoudness, "NOT_AVAILABLE");
  assert.equal(previewReport.capabilities.audio.truePeak, "NOT_AVAILABLE");

  assert.equal(engine.v12ComputeWcagContrastRatio("#FFFFFF", "#000000"), 21);
  assert.ok(lintEvents.some((e) => e.type === "studio.lint.completed" && e.protocolVersion === 120));

  // Verify Phase 4 audio provider integration contract
  linter.registerAudioProvider(() => ({
    integratedLoudnessLufs: -11.2,
    truePeakDbtp: -0.2,
    duckingMeasured: true,
    voBgmOverlapMeasured: true,
    issues: [
      {
        severity: "WARNING",
        code: "AUDIO_LOUDNESS_EXCEEDS_TARGET",
        message: "Integrated loudness -11.2 LUFS exceeds -14.0 LUFS target.",
        evidence: { integratedLoudnessLufs: -11.2, targetLufs: -14.0 }
      }
    ]
  }));
  const withAudioReport = linter.lint({ autoFix: false, categories: ["audio"] });
  assert.equal(withAudioReport.capabilities.audio.providerRegistered, true);
  assert.equal(withAudioReport.capabilities.audio.integratedLoudness, -11.2);
  assert.ok(withAudioReport.issues.some((i) => i.code === "AUDIO_LOUDNESS_EXCEEDS_TARGET"));
  linter.registerAudioProvider(null);

  // Run with autoFix: true -> applies safe fixes, increments revision, and is 100% reversible
  const fixedReport = linter.lint({
    autoFix: true,
    hudElements: hudList,
    safeZoneProfile: "tiktok_9x16"
  });
  assert.equal(fixedReport.ok, true);
  assert.equal(fixedReport.revision, 2, "autoFix=true must increment project revision");
  assert.ok(fixedReport.autoFixes.length >= 4, "Should apply material clamp + floating snap + penetration lift + safe-zone clamp");
  assert.equal(heroBad.material.roughness, 1.0);
  assert.equal(heroBad.material.metalness, 0.0);
  assert.ok(Math.abs(new THREE.Box3().setFromObject(heroBad).min.y) < 0.001, "Floating hero must snap to groundY=0");
  assert.ok(Math.abs(new THREE.Box3().setFromObject(sunkProp).min.y) < 0.001, "Penetrating prop must lift to groundY=0");
  assert.ok(hudList[0].x + hudList[0].w <= 0.8401 && hudList[0].y + hudList[0].h <= 0.7901);

  const revertRes = linter.revertFixes(fixedReport.autoFixes);
  assert.equal(revertRes.ok, true);
  assert.equal(revertRes.revertedCount, fixedReport.autoFixes.length);
  assert.equal(heroBad.material.roughness, roughBefore);
  assert.ok(Math.abs(heroBad.position.y - posBeforeY) < 1e-6);
  assert.equal(hudList[0].x, hudBeforeX);
});

// ============================================================================
// 7.6 RANDOM-ORDER DETERMINISM ACROSS ALL PHASE 3 SYSTEMS
// ============================================================================
test("7.6 Determinism: random-order evaluation produces bit-identical placement, camera, lookdev, transition, and linter outputs", () => {
  const envA = makeRuntimeEnv();
  const envB = makeRuntimeEnv();

  const setupWorld = (env) => {
    const place = env.engine.createV12PlaceNamespace(env.getCtx);
    const lookdev = env.engine.createV12LookDevPresetDirector(env.getCtx);
    const camDir = env.engine.createV12CameraDirector(env.getCtx);
    const linter = env.engine.createV12StudioLinter(env.getCtx);

    const ld = lookdev("golden_hour_story");
    const ground = new env.THREE.Mesh(new env.THREE.BoxGeometry(6, 0.2, 6), new env.THREE.MeshStandardMaterial());
    ground.name = "det_ground";
    ground.position.y = -0.1;
    ground.userData.v12Role = "ground";
    env.scene.add(ground);

    const hero = new env.THREE.Mesh(new env.THREE.BoxGeometry(0.8, 0.8, 0.8), new env.THREE.MeshStandardMaterial({ roughness: 0.4 }));
    hero.name = "det_hero";
    hero.userData.v12Role = "hero";
    hero.userData.v12Beveled = true;
    env.scene.add(hero);

    const placed = place(hero).onTopOf(ground);
    const cam = camDir.direct({ shot: "handheld_intimate", focusTarget: hero, handheldMicro: { enabled: true, seed: 1337 }, durationInFrames: 120 });
    return { ld, placed, cam, linter };
  };

  const wA = setupWorld(envA);
  const wB = setupWorld(envB);

  assert.equal(JSON.stringify(wA.placed), JSON.stringify(wB.placed));
  assert.equal(JSON.stringify(wA.ld.activeFeatures), JSON.stringify(wB.ld.activeFeatures));

  const framesForward = [0, 15, 30, 60, 90, 119];
  const framesRandom = [90, 15, 119, 0, 60, 30];
  const mapA = new Map();
  const mapB = new Map();
  for (const f of framesForward) mapA.set(f, wA.cam.evaluateAt({ frameIndex: f, timeSec: f / 30 }));
  for (const f of framesRandom) mapB.set(f, wB.cam.evaluateAt({ frameIndex: f, timeSec: f / 30 }));

  for (const f of framesForward) {
    assert.equal(JSON.stringify(mapA.get(f).position), JSON.stringify(mapB.get(f).position), `Camera mismatch at frame ${f}`);
    assert.equal(JSON.stringify(mapA.get(f).rotation), JSON.stringify(mapB.get(f).rotation), `Rotation mismatch at frame ${f}`);
  }

  const lintA = wA.linter.lint({ autoFix: false });
  const lintB = wB.linter.lint({ autoFix: false });
  assert.equal(JSON.stringify(lintA), JSON.stringify(lintB), "Linter output on unchanged identical scenes must be deterministic");
});
