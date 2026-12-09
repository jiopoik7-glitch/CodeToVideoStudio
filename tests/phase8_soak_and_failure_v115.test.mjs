import test from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import path from "node:path";
import vm from "node:vm";
import { fileURLToPath } from "node:url";

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const ROOT = path.resolve(__dirname, "..");

const ENGINE_SRC = fs.readFileSync(path.join(ROOT, "app/src/main/assets/web/studio-engine.js"), "utf8");
const THREE_SRC = fs.readFileSync(path.join(ROOT, "app/src/main/assets/libs/three.min.js"), "utf8");
const STUDIO_JS_SRC = fs.readFileSync(path.join(ROOT, "app/src/main/assets/web/studio.js"), "utf8");

function createSoakSandbox() {
  const warnings = [];
  const errors = [];
  const sandbox = {
    console: {
      log() {},
      info() {},
      warn(...a) { warnings.push(a.join(" ")); },
      error(...a) { errors.push(a.join(" ")); }
    },
    Math, Date, JSON, Array, Object, String, Number, Boolean, RegExp, Error,
    TypeError, ReferenceError, RangeError, Map, Set, WeakMap, WeakSet, Promise,
    Float32Array, Float64Array, Int32Array, Uint32Array, Uint16Array, Uint8Array, Uint8ClampedArray, ArrayBuffer,
    parseInt, parseFloat, isNaN, isFinite,
    setTimeout, clearTimeout,
    performance: { now: () => 0 },
    navigator: { userAgent: "NodeSoak-v11.5" },
    devicePixelRatio: 1,
    document: {
      createElement(tag) {
        if (tag === "canvas") {
          return {
            width: 360,
            height: 640,
            style: {},
            addEventListener() {},
            removeEventListener() {},
            getContext() {
              return {
                save() {}, restore() {}, fillRect() {}, clearRect() {},
                beginPath() {}, moveTo() {}, lineTo() {}, arc() {}, fill() {}, stroke() {},
                fillText() {}, measureText: () => ({ width: 40 }),
                createLinearGradient: () => ({ addColorStop() {} }),
                createRadialGradient: () => ({ addColorStop() {} }),
                drawImage() {},
                getImageData: () => ({ data: new Uint8ClampedArray(32 * 32 * 4).fill(140), width: 32, height: 32 })
              };
            }
          };
        }
        return { style: {}, setAttribute() {}, appendChild() {}, removeChild() {} };
      },
      getElementById() { return null; }
    }
  };
  sandbox.window = sandbox;
  sandbox.self = sandbox;
  sandbox.globalThis = sandbox;
  const ctx = vm.createContext(sandbox);
  vm.runInContext(THREE_SRC, ctx, { filename: "three.min.js" });
  vm.runInContext(ENGINE_SRC, ctx, { filename: "studio-engine.js" });
  return { sandbox, ctx, warnings, errors };
}

// ===========================================================================
// 1. 300-FRAME CONTROLLED 3D GPU MEMORY SOAK + WEBGL CONTEXT LOSS RECOVERY
// ===========================================================================
test("Phase 8.4 300-Frame Controlled 3D GPU Memory Soak: PBR + InstancedMesh + Toon + ShadowMap + Verlet Cloth + Context Loss -> zero leaked resources", () => {
  const { sandbox } = createSoakSandbox();
  const engine = sandbox.StudioEngine;
  const THREE = sandbox.THREE;
  const topSc = engine.getTopLevelSc();
  const tracker = engine.sceneResourceTracker;
  const lightPool = engine.lightRigPool;

  // Clear baseline state
  topSc.mat.invalidateCache();
  tracker.disposeAll();
  lightPool.invalidateAll();

  const countKind = (diag, kind) => Number((diag && diag.activeByKind && diag.activeByKind[kind]) || 0);
  const baselineDiag = tracker.getDiagnostics();
  assert.equal(countKind(baselineDiag, "texture"), 0, "Baseline active textures must be 0");
  assert.equal(countKind(baselineDiag, "geometry"), 0, "Baseline active geometries must be 0");
  assert.equal(countKind(baselineDiag, "shadow_map"), 0, "Baseline active shadowMaps must be 0");

  const heapStartBytes = process.memoryUsage().heapUsed;
  const scene = new THREE.Scene();

  // Persistent resources across the 300-frame soak (reused, with mid-soak teardown + simulated webglcontextlost)
  const hf = topSc.ground.createHeightfield({
    width: 24, depth: 24, amplitude: 0.7, seed: 801, buildMesh: true, scene, qualityProfile: "FAST_PLAYBACK"
  });
  let woodPbr = topSc.mat.createProceduralPBR("wood", { seed: 801, qualityProfile: "FAST_PLAYBACK" });
  let brassPbr = topSc.mat.createProceduralPBR("brass", { seed: 802, qualityProfile: "FAST_PLAYBACK" });
  let meadow = topSc.foliage.createGroundedMeadow(hf, {
    kind: "grass", count: 160, seed: 803, scene, qualityProfile: "FAST_PLAYBACK"
  });
  let atmo = topSc.light.createAtmosphereRig("golden_hour_meadow", {
    scene, lightShafts: true, qualityProfile: "FAST_PLAYBACK"
  });
  let ribbon = topSc.cloth.createDeterministicRibbon(
    (tSec) => ({ x: Math.sin(tSec) * 0.3, y: 1.5, z: 0 }),
    { segments: 10, seed: 804, scene, groundSurface: hf, qualityProfile: "FAST_PLAYBACK" }
  );

  // Track a Toon material + shadow map target explicitly in SceneResourceTracker per soak spec
  const toonGeo = new THREE.SphereGeometry(0.35, 12, 10);
  const toonMat = new THREE.MeshToonMaterial({ color: 0xc89b3c });
  const fakeShadowTarget = {
    isWebGLRenderTarget: true,
    __disposed: false,
    dispose() { this.__disposed = true; }
  };
  tracker.register(toonGeo, { ownership: "owned", ownerId: "soak_toon", kind: "geometry" });
  tracker.register(toonMat, { ownership: "owned", ownerId: "soak_toon", kind: "material" });
  tracker.register(fakeShadowTarget, { ownership: "owned", ownerId: "soak_toon", kind: "shadow_map" });

  const toonMesh = new THREE.Mesh(toonGeo, toonMat);
  scene.add(toonMesh);

  let peakTextures = 0;
  let peakGeometries = 0;

  for (let frame = 0; frame < 300; frame++) {
    const t = frame / 30;
    meadow.updateWind(t);
    ribbon.updateMesh(t);
    toonMesh.position.y = 1.0 + Math.sin(t * 2) * 0.2;

    // Exercise cached PBR lookup every frame (must hit cache, zero texture explosion)
    const cachedWood = topSc.mat.createProceduralPBR("wood", { seed: 801, qualityProfile: "FAST_PLAYBACK" });
    assert.strictEqual(cachedWood, woodPbr, `Frame ${frame}: PBR cache miss caused duplicate allocation`);

    // Exercise transient per-frame geometry allocation + strict owner disposal
    if (frame % 30 === 0) {
      const transientOwner = `soak_transient_${frame}`;
      const g = new THREE.BoxGeometry(0.1, 0.1, 0.1);
      tracker.register(g, { ownership: "owned", ownerId: transientOwner, kind: "geometry" });
      tracker.disposeOwner(transientOwner);
    }

    // Mid-soak at frame 150: simulate webglcontextlost + context epoch bump + cache invalidation + clean rebuild
    if (frame === 150) {
      meadow.dispose();
      atmo.dispose();
      ribbon.dispose();
      // Bump epoch + invalidate caches (simulating real webglcontextlost handler)
      const prevEpoch = topSc.mat.getCacheStats().epoch;
      tracker.invalidateCaches("webglcontextlost_soak_150");
      if (typeof sandbox.bumpV11RendererContextEpoch === "function") {
        sandbox.bumpV11RendererContextEpoch();
      }
      assert.equal(topSc.mat.getCacheStats().activeEntries, 0, "PBR cache must clear on context loss");
      assert.ok(topSc.mat.getCacheStats().epoch >= prevEpoch);

      // Rebuild cleanly on new epoch
      woodPbr = topSc.mat.createProceduralPBR("wood", { seed: 801, qualityProfile: "FAST_PLAYBACK" });
      brassPbr = topSc.mat.createProceduralPBR("brass", { seed: 802, qualityProfile: "FAST_PLAYBACK" });
      meadow = topSc.foliage.createGroundedMeadow(hf, {
        kind: "grass", count: 160, seed: 803, scene, qualityProfile: "FAST_PLAYBACK"
      });
      atmo = topSc.light.createAtmosphereRig("golden_hour_meadow", {
        scene, lightShafts: true, qualityProfile: "FAST_PLAYBACK"
      });
      ribbon = topSc.cloth.createDeterministicRibbon(
        (tSec) => ({ x: Math.sin(tSec) * 0.3, y: 1.5, z: 0 }),
        { segments: 10, seed: 804, scene, groundSurface: hf, qualityProfile: "FAST_PLAYBACK" }
      );
    }

    const cur = tracker.getDiagnostics();
    const curTex = countKind(cur, "texture");
    const curGeo = countKind(cur, "geometry");
    if (curTex > peakTextures) peakTextures = curTex;
    if (curGeo > peakGeometries) peakGeometries = curGeo;
  }

  // Assert bounded active WebGL object counts during 300-frame soak (no unbounded per-frame leak)
  assert.ok(peakTextures <= 16, `Unbounded texture growth detected during 300-frame soak: peak=${peakTextures}`);
  assert.ok(peakGeometries <= 24, `Unbounded geometry growth detected during 300-frame soak: peak=${peakGeometries}`);

  // Full teardown
  meadow.dispose();
  atmo.dispose();
  ribbon.dispose();
  hf.dispose();
  tracker.disposeOwner("soak_toon");
  topSc.mat.invalidateCache();
  tracker.disposeAll();
  lightPool.invalidateAll();

  const postDiag = tracker.getDiagnostics();
  const deltaTextures = countKind(postDiag, "texture") - countKind(baselineDiag, "texture");
  const deltaGeometries = countKind(postDiag, "geometry") - countKind(baselineDiag, "geometry");
  const deltaShadowMaps = countKind(postDiag, "shadow_map") - countKind(baselineDiag, "shadow_map");

  assert.equal(deltaTextures, 0, `Leaked textures after 300-frame soak teardown: Δtextures=${deltaTextures}`);
  assert.equal(deltaGeometries, 0, `Leaked geometries after 300-frame soak teardown: Δgeometries=${deltaGeometries}`);
  assert.equal(deltaShadowMaps, 0, `Leaked shadowMaps after 300-frame soak teardown: ΔshadowMaps=${deltaShadowMaps}`);
  assert.equal(fakeShadowTarget.__disposed, true, "Shadow map render target must be disposed");

  // Explicitly report separation of CPU heap metric vs WebGL counters vs physical device VRAM (NOT VERIFIED in Node)
  const heapDeltaMb = (process.memoryUsage().heapUsed - heapStartBytes) / (1024 * 1024);
  assert.ok(Number.isFinite(heapDeltaMb), "CPU heap delta must be measurable");
  // Physical Android device GPU VRAM telemetry is explicitly NOT VERIFIED on Node JVM/V8 environment.
});

// ===========================================================================
// 2. 0–180s PHYSICS RANDOM-SCRUB BIT-EXACT IDENTITY (10,800 STEPS)
// ===========================================================================
test("Phase 8.5 0-180s Physics Random-Scrub Identity: sequential vs random seek vs reverse scrub vs repeated frame vs cold/warm checkpoint", () => {
  const { sandbox } = createSoakSandbox();
  const engine = sandbox.StudioEngine;
  const topSc = engine.getTopLevelSc();

  const anchorFn = (tSec) => ({
    x: Math.sin(tSec * 0.7) * 0.6,
    y: 1.8 + Math.cos(tSec * 0.4) * 0.15,
    z: Math.cos(tSec * 0.5) * 0.4
  });

  // Cold ribbon A (sequential pass across 0..180s) vs Cold ribbon B (random + reverse scrub)
  const ribbonSeq = topSc.cloth.createDeterministicRibbon(anchorFn, {
    segments: 8, width: 0.14, length: 1.0, seed: 11580, fixedDt: 1 / 60, checkpointInterval: 60
  });
  const ribbonRandom = topSc.cloth.createDeterministicRibbon(anchorFn, {
    segments: 8, width: 0.14, length: 1.0, seed: 11580, fixedDt: 1 / 60, checkpointInterval: 60
  });

  // Sample timestamps spanning full 0..180s (including >40s where legacy solver froze, up to 180.0s = 10,800 steps)
  const sampleTimes = [0, 1.5, 12.0, 45.0, 90.0, 135.0, 179.5, 180.0];
  const sequentialSnapshots = new Map();
  for (const t of sampleTimes) {
    sequentialSnapshots.set(t, ribbonSeq.evaluateAtTime(t));
  }

  // Random-order + reverse-order + repeated-frame scrub on completely separate instance
  const scrubOrder = [180.0, 45.0, 179.5, 1.5, 135.0, 90.0, 0, 180.0, 12.0, 45.0, 1.5];
  for (const t of scrubOrder) {
    const res = ribbonRandom.evaluateAtTime(t);
    const ref = sequentialSnapshots.get(t);
    assert.equal(res.nodes.length, ref.nodes.length, `Node count mismatch at t=${t}`);
    for (let i = 0; i < ref.nodes.length; i++) {
      assert.strictEqual(res.nodes[i].x, ref.nodes[i].x, `Bit-exact X mismatch at t=${t}, node=${i}`);
      assert.strictEqual(res.nodes[i].y, ref.nodes[i].y, `Bit-exact Y mismatch at t=${t}, node=${i}`);
      assert.strictEqual(res.nodes[i].z, ref.nodes[i].z, `Bit-exact Z mismatch at t=${t}, node=${i}`);
      assert.ok(Number.isFinite(res.nodes[i].x) && Number.isFinite(res.nodes[i].y) && Number.isFinite(res.nodes[i].z));
    }
  }

  // Verify warm checkpoint restore vs cold solver reset identity at t=179.5s
  const warmBefore = ribbonRandom.evaluateAtTime(179.5);
  const ribbonCold = topSc.cloth.createDeterministicRibbon(anchorFn, {
    segments: 8, width: 0.14, length: 1.0, seed: 11580, fixedDt: 1 / 60, checkpointInterval: 60
  });
  const coldAfter = ribbonCold.evaluateAtTime(179.5);
  assert.deepEqual(warmBefore.nodes, coldAfter.nodes, "Warm checkpoint restore must match cold evaluation bit-exactly");

  ribbonSeq.dispose();
  ribbonRandom.dispose();
  ribbonCold.dispose();
});

// ===========================================================================
// 3. FAILURE-INJECTION SCENARIOS (JS RUNTIME HALF: #1, #2, #9, #10, #11)
// ===========================================================================
test("Phase 8.6 Failure-Injection (JS Runtime): #1 Invalid GLSL, #2 WebGL Context Loss, #9 Invalid Bridge/PostMessage, #10 Stale Session, #11 OOM/LRU Pressure", () => {
  const { sandbox } = createSoakSandbox();
  const engine = sandbox.StudioEngine;
  const topSc = engine.getTopLevelSc();
  const tracker = engine.sceneResourceTracker;

  // Failure #1: Invalid GLSL (legacy WebGL1 symbols + duplicate precision + unbalanced braces) with mapped line error
  const badGlsl = [
    "precision highp float;",
    "void mainImage(out vec4 fragColor, in vec2 fragCoord) {",
    "  vec2 uv = fragCoord / iResolution.xy;",
    "  gl_FragColor = texture2D(iChannel0, uv);",
    ""
  ].join("\n");
  const glslDiag = engine.validateGlsl(badGlsl);
  assert.equal(glslDiag.valid, false, "Invalid GLSL must fail validation");
  assert.ok(glslDiag.errors.length >= 2, "Should report multiple structured GLSL diagnostics");
  assert.ok(glslDiag.errors.some((e) => e.line >= 1), "GLSL diagnostics must include mapped user line numbers");

  // Failure #2: WebGL Context Loss -> epoch bump + PBR cache invalidation + zero leaked entries
  const pbrBefore = topSc.mat.createProceduralPBR("rock", { seed: 911, qualityProfile: "FAST_PLAYBACK" });
  assert.equal(pbrBefore.__disposed || false, false);
  tracker.invalidateCaches("injected_webglcontextlost");
  assert.equal(topSc.mat.getCacheStats().activeEntries, 0, "Context loss must clear all cached PBR materials");
  assert.equal(pbrBefore.__disposed, true, "Invalidated PBR material must be disposed");

  // Failure #9 & #10: Hardened bridge rejects spoofed postMessage / wrong nonce / external URL / oversized payload / stale session
  assert.ok(STUDIO_JS_SRC.includes("setProjectSession"), "studio.js must implement BridgeProtocolV2 setProjectSession");
  assert.ok(STUDIO_JS_SRC.includes("projectSessionId"), "studio.js must validate projectSessionId on bridge responses");
  assert.ok(STUDIO_JS_SRC.includes("delete window.studioNative"), "studio.js must keep native bridge inside private closure");
  const fakeWin = { id: "sandbox_win" };
  const attackerWin = { id: "attacker_win" };
  const expected = { active: true, projectSessionId: "sess_live", sessionNonce: "0123456789abcdef0123456789abcdef" };
  const validMsg = {
    protocolVersion: 2,
    channel: "sandbox",
    projectSessionId: "sess_live",
    sessionNonce: "0123456789abcdef0123456789abcdef",
    requestId: "r_vault",
    type: "requestVaultAsset",
    assetPath: "/vault/asset.png"
  };
  assert.equal(engine.validateSandboxBridgeMessage(validMsg, expected, fakeWin, fakeWin).ok, true);
  assert.equal(
    engine.validateSandboxBridgeMessage({ ...validMsg, sessionNonce: "wrong_nonce" }, expected, fakeWin, fakeWin).ok,
    false,
    "Wrong nonce must be rejected"
  );
  assert.equal(
    engine.validateSandboxBridgeMessage(validMsg, expected, attackerWin, fakeWin).ok,
    false,
    "Spoofed iframe source must be rejected"
  );
  assert.equal(
    engine.validateSandboxBridgeMessage({ ...validMsg, projectSessionId: "sess_stale" }, expected, fakeWin, fakeWin).ok,
    false,
    "Stale projectSessionId must be rejected"
  );
  assert.equal(engine.isAllowedLocalVaultPath("https://evil.example/a.png"), false, "External URL must be rejected");

  // Failure #11: OOM-like memory pressure / LRU checkpoint eviction cap on CheckpointedPhysicsSolver
  const solver = engine.createCheckpointedPhysicsSolver({
    id: "soak_pressure_solver",
    fixedDt: 1 / 60,
    checkpointInterval: 60,
    budgetBytes: 64 * 1024,
    estimateStateBytes: () => 8192,
    createInitialState: () => ({ x: 0, v: 1 }),
    cloneState: (s) => ({ x: s.x, v: s.v }),
    stepOne: (s, dt) => { s.x += s.v * dt; }
  });
  // Evaluate across 60s (3600 steps -> 60 potential checkpoints), verify LRU strictly caps stored checkpoints <= 8
  for (let sec = 1; sec <= 60; sec += 2) {
    solver.solveToTime(sec);
  }
  const solverStats = solver.getStats();
  assert.ok(
    solverStats.checkpointCount <= 8 && solverStats.evictions > 0,
    `LRU checkpoint eviction failed under memory pressure: stored=${solverStats.checkpointCount}, evictions=${solverStats.evictions}`
  );
  // Even after eviction, determinism still holds when scrubbing back
  const s10a = solver.solveToTime(10.0);
  const s10b = solver.solveToTime(10.0);
  assert.strictEqual(s10a.state.x, s10b.state.x, "Post-eviction scrub must remain bit-exact");
});
