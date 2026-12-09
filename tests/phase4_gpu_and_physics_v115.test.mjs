import test from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import path from "node:path";
import vm from "node:vm";

const ROOT = process.cwd();
const ENGINE_PATH = path.join(ROOT, "app", "src", "main", "assets", "web", "studio-engine.js");
const ENGINE_SOURCE = fs.readFileSync(ENGINE_PATH, "utf8");

function loadFreshStudioEngine() {
  const ctx = {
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
    JSON,
    RegExp,
    Error,
    Float32Array,
    Uint8Array,
    Uint8ClampedArray,
    Int32Array,
    Promise,
    performance: { now: () => 1000 },
    setTimeout,
    clearTimeout,
    document: {
      createElement(tag) {
        if (tag === "canvas") {
          return {
            width: 32,
            height: 32,
            style: {},
            addEventListener() {},
            getContext() {
              return {
                save() {}, restore() {}, setTransform() {}, clearRect() {},
                fillRect() {}, drawImage() {},
                getImageData(_x, _y, w, h) {
                  return { width: w, height: h, data: new Uint8ClampedArray(w * h * 4) };
                }
              };
            }
          };
        }
        return { style: {}, addEventListener() {} };
      },
      getElementById() { return null; },
      head: { appendChild() {} }
    }
  };
  ctx.window = ctx;
  ctx.globalThis = ctx;
  ctx.self = ctx;
  vm.createContext(ctx);
  vm.runInContext(ENGINE_SOURCE, ctx, { filename: "studio-engine.js" });
  return ctx.StudioEngine;
}

test("Phase 4.1: SceneResourceTracker ownership policies, idempotent cleanup, shadows, and cache invalidation", () => {
  const engine = loadFreshStudioEngine();
  assert.equal(typeof engine.createSceneResourceTracker, "function");
  const tracker = engine.createSceneResourceTracker();

  let ownedDisposed = 0;
  let sharedDisposed = 0;
  let cachedDisposed = 0;
  let borrowedDisposed = 0;
  let shadowMapDisposed = 0;
  let invalidatorCalls = 0;

  const ownedObj = {
    dispose() { ownedDisposed++; },
    shadow: { map: { dispose() { shadowMapDisposed++; } }, mapPass: null }
  };
  const sharedObj = { dispose() { sharedDisposed++; } };
  const cachedObj = { dispose() { cachedDisposed++; } };
  const borrowedObj = { dispose() { borrowedDisposed++; } };

  const idOwned = tracker.register(ownedObj, { ownerId: "scene_1", kind: "light", ownership: "owned" });
  const idShared1 = tracker.register(sharedObj, { ownerId: "scene_1", kind: "material", ownership: "shared" });
  const idShared2 = tracker.register(sharedObj, { ownerId: "scene_2", kind: "material", ownership: "shared" });
  assert.equal(idShared1, idShared2, "Shared resource deduplicates and increments refCount");

  tracker.register(cachedObj, { ownerId: "scene_1", kind: "texture", ownership: "cached" });
  tracker.register(borrowedObj, { ownerId: "scene_1", kind: "envmap", ownership: "borrowed" });
  tracker.registerCacheInvalidator("toon_test", () => { invalidatorCalls++; });

  // Disposing scene_1 disposes owned + shadow map, decrements shared (still alive for scene_2), leaves cached & borrowed intact
  tracker.disposeOwner("scene_1");
  assert.equal(ownedDisposed, 1);
  assert.equal(shadowMapDisposed, 1);
  assert.equal(sharedDisposed, 0, "Shared resource stays alive while scene_2 still holds a ref");
  assert.equal(cachedDisposed, 0, "Cached resource survives owner disposal");
  assert.equal(borrowedDisposed, 0, "Borrowed resource is NEVER disposed by borrower");

  // Double-release is strictly idempotent
  assert.equal(tracker.release(idOwned), false);
  assert.equal(ownedDisposed, 1);
  assert.ok(tracker.getDiagnostics().doubleDisposePrevented >= 1);

  // Disposing scene_2 releases final shared ref
  tracker.disposeOwner("scene_2");
  assert.equal(sharedDisposed, 1);

  // Explicit cache invalidation clears cached resources and calls registered invalidators
  tracker.invalidateCaches("webglcontextlost");
  assert.equal(cachedDisposed, 1);
  assert.equal(invalidatorCalls, 1);
  assert.equal(borrowedDisposed, 0);
});

test("Phase 4.2: LightRigPool reuses lights, enforces active cap, and never pools disposed objects", () => {
  const engine = loadFreshStudioEngine();
  const pool = engine.createLightRigPool(3);
  let created = 0;
  const factory = () => ({
    id: `L_${++created}`,
    intensity: 1,
    visible: true,
    castShadow: false,
    position: { x: 0, y: 0, z: 0, set(x, y, z) { this.x = x; this.y = y; this.z = z; } },
    userData: {},
    dispose() { this.__disposed = true; }
  });

  const l1 = pool.acquire("point", "scene_A", factory);
  const l2 = pool.acquire("point", "scene_A", factory);
  const l3 = pool.acquire("directional", "scene_A", factory);
  const l4 = pool.acquire("point", "scene_A", factory);

  assert.ok(l1 && l2 && l3);
  assert.equal(l4, null, "Active light cap strictly enforced");
  assert.equal(pool.getDiagnostics().capHits, 1);

  // Mark l2 disposed before release — pool MUST NOT return disposed objects to pool
  l2.__disposed = true;
  assert.equal(pool.releaseOwner("scene_A"), 2, "Only non-disposed l1 & l3 returned to pool");
  assert.equal(pool.getDiagnostics().disposedSkipped, 1);

  // Re-acquire reuses l1 without creating a new point light
  const reused = pool.acquire("point", "scene_B", factory);
  assert.equal(reused, l1);
  assert.equal(created, 3);

  // Context reset invalidation marks all pooled & active lights disposed
  pool.invalidateAll();
  assert.equal(l1.__disposed, true);
  assert.equal(l3.__disposed, true);
  assert.equal(pool.getDiagnostics().activeCount, 0);
  assert.equal(pool.getDiagnostics().pooledCount, 0);
});

test("Phase 4.3: WebGLContextArbiter enforces <= 2 active WebGL contexts with priority eviction and context loss recovery", () => {
  const engine = loadFreshStudioEngine();
  const arbiter = engine.createWebGLContextArbiter(2);
  const events = [];

  const r1 = arbiter.acquire("three_pbr", {
    priority: 90,
    onSuspend: (reason) => events.push(`three:${reason}`),
    onRestore: () => events.push("three:restored")
  });
  const r2 = arbiter.acquire("fx_optical", {
    priority: 60,
    onSuspend: (reason) => events.push(`fx:${reason}`)
  });
  assert.equal(r1.granted, true);
  assert.equal(r2.granted, true);
  assert.equal(arbiter.getStats().activeCount, 2);

  // Acquiring 3rd context (omni_glsl, priority 85) MUST evict lowest-priority active (fx_optical, 60)
  const r3 = arbiter.acquire("omni_glsl", {
    priority: 85,
    onSuspend: (reason) => events.push(`glsl:${reason}`)
  });
  assert.equal(r3.granted, true);
  assert.deepEqual(Array.from(r3.evicted), ["fx_optical"]);
  assert.equal(arbiter.getStats().activeCount, 2);
  assert.ok(events.includes("fx:evicted_by_omni_glsl"));

  // Locking both high-priority contexts blocks a lower-priority 3rd acquisition cleanly
  arbiter.setLocked("three_pbr", true);
  arbiter.setLocked("omni_glsl", true);
  const r4 = arbiter.acquire("legacy_g3d", { priority: 40 });
  assert.equal(r4.granted, false);
  assert.equal(r4.reason, "max_contexts_locked");
  assert.equal(arbiter.getStats().activeCount, 2);

  // Context loss & restoration flow
  arbiter.notifyContextLost("three_pbr");
  assert.equal(arbiter.getStats().activeCount, 1);
  assert.ok(arbiter.getStats().lostIds.includes("three_pbr"));
  assert.equal(arbiter.notifyContextRestored("three_pbr", { restored: true }), true);
  assert.equal(arbiter.getStats().activeCount, 2);
  assert.ok(events.includes("three:restored"));
});

test("Phase 4.4: Single-pass 32x32 readback (zero 1x1 loops), zero gl.readPixels in isFxGlOutputValid, and Noir-Safe Black Frame Policy", () => {
  const engine = loadFreshStudioEngine();

  // Static check: no 1x1 getImageData loop or hot-path gl.readPixels in optical FX
  const fxPart = fs.readFileSync(path.join(ROOT, "scripts", "worker_parts", "04e_optical_glass_shader.js"), "utf8");
  assert.equal(/gl\.readPixels\s*\(/.test(fxPart), false, "isFxGlOutputValid must not perform hot-path gl.readPixels");
  const pfPart = fs.readFileSync(path.join(ROOT, "scripts", "worker_parts", "04m5_v11_post_hud_preflight.js"), "utf8");
  assert.equal(/getImageData\([^)]*,\s*1\s*,\s*1\s*\)/.test(pfPart), false, "PreFlight must not loop getImageData(x,y,1,1)");
  const entryPart = fs.readFileSync(path.join(ROOT, "scripts", "worker_parts", "05_studio_2d_entry.js"), "utf8");
  assert.equal(/getImageData\([^)]*,\s*1\s*,\s*1\s*\)/.test(entryPart), false, "inspectCanvasBlankness must not loop getImageData(x,y,1,1)");

  // Behavioral check: Noir / Chiaroscuro low-key frame (very dark RGB(2,2,2) + subtle rim highlight in 1.5% pixels)
  let readbackCalls = 0;
  const noirData = new Uint8ClampedArray(32 * 32 * 4);
  for (let i = 0; i < 32 * 32; i++) {
    noirData[i * 4] = 2;
    noirData[i * 4 + 1] = 2;
    noirData[i * 4 + 2] = 3;
    noirData[i * 4 + 3] = 255;
  }
  // Subtle chiaroscuro rim highlight (16 pixels out of 1024 = 1.56%)
  for (let y = 10; y < 18; y++) {
    for (let x = 14; x < 16; x++) {
      const p = (y * 32 + x) * 4;
      noirData[p] = 28;
      noirData[p + 1] = 34;
      noirData[p + 2] = 44;
      noirData[p + 3] = 255;
    }
  }
  const noirCtx = {
    canvas: null,
    getImageData(_x, _y, w, h) {
      readbackCalls++;
      return { width: w, height: h, data: noirData };
    }
  };

  const noirStats = engine.analyzeCanvasDownsampled32x32(noirCtx, 1080, 1920);
  assert.equal(readbackCalls, 1, "Exactly ONE 32x32 getImageData readback call");
  assert.equal(noirStats.readbackCalls, 1);
  assert.ok(noirStats.avgLuma < 5, "Noir frame has very low average luminance");
  const noirVerdict = engine.evaluateBlackFramePolicy(noirStats, { isDarkIntent: false });
  assert.equal(noirVerdict.isBlank, false, "Noir/chiaroscuro frame with rim contrast MUST NOT be rejected as black frame");
  assert.equal(noirVerdict.classification, "VALID_LOW_KEY_NOIR");
  assert.equal(noirVerdict.severity, "ok");

  // Uniform solid black (zero contrast, zero lit pixels) -> flagged properly
  const blackData = new Uint8ClampedArray(32 * 32 * 4);
  for (let i = 0; i < 32 * 32; i++) blackData[i * 4 + 3] = 255;
  let blackCalls = 0;
  const blackCtx = {
    canvas: null,
    getImageData(_x, _y, w, h) {
      blackCalls++;
      return { width: w, height: h, data: blackData };
    }
  };
  const blankCheck = engine.inspectCanvasBlankness(blackCtx, 1080, 1920, "normal");
  assert.equal(blackCalls, 1);
  assert.equal(blankCheck.blankFrame, true);
  assert.equal(blankCheck.classification, "SOLID_BLACK_SUSPECTED");
});

test("Phase 4.5: CheckpointedPhysicsSolver fixes ~1.5s chain snap & ~40s rigid-body freeze across 0-180s with 60-step checkpoints", () => {
  const engine = loadFreshStudioEngine();
  assert.equal(typeof engine.createPhysics3DApi, "function");
  assert.equal(typeof engine.clearPhysicsCheckpointCache, "function");

  // 1. Chain smoothness across the old 1.5s snap boundary (steps 84..96) + determinism on random scrub
  engine.clearPhysicsCheckpointCache();
  const ch = engine.createPhysics3DApi(0).createChain({
    id: "snap_test_chain",
    segments: 8,
    segmentLength: 0.2,
    gravity: [0, -9.8, 0],
    windForce: [3.2, 0, 0.8],
    anchor: [0, 2.0, 0],
    seed: 777
  });
  const samples = [];
  for (let step = 84; step <= 96; step++) {
    const pts = ch.update(step / 60);
    const tip = pts[pts.length - 1];
    samples.push({ step, x: tip.x, y: tip.y, z: tip.z });
  }
  const at150Pts = ch.update(150.0);
  const at150Tip = Array.from(at150Pts[at150Pts.length - 1].pos);
  const chainStats = ch.getSolverStats();

  // Verify no sudden discontinuity/snap between step 89 (1.483s), 90 (1.500s), 91 (1.517s), 92 (1.533s)
  for (let i = 1; i < samples.length; i++) {
    const prev = samples[i - 1];
    const curr = samples[i];
    const delta = Math.hypot(curr.x - prev.x, curr.y - prev.y, curr.z - prev.z);
    assert.ok(delta < 0.08, `Smooth tip step at ${curr.step}/60s (delta=${delta.toFixed(5)} must have zero ~1.5s snap)`);
  }
  assert.equal(chainStats.checkpointInterval, 60);
  assert.ok(chainStats.storedSteps.includes(0) && chainStats.storedSteps.includes(60) && chainStats.storedSteps.includes(5400));

  // Cold scrub directly to t = 1.55s (step 93) and t = 150s MUST match forward run bit-identically
  engine.clearPhysicsCheckpointCache();
  const ch2 = engine.createPhysics3DApi(0).createChain({
    id: "snap_test_chain",
    segments: 8,
    segmentLength: 0.2,
    gravity: [0, -9.8, 0],
    windForce: [3.2, 0, 0.8],
    anchor: [0, 2.0, 0],
    seed: 777
  });
  const tip93Pts = ch2.update(93 / 60);
  const tip93 = Array.from(tip93Pts[tip93Pts.length - 1].pos);
  const tip150ColdPts = ch2.update(150.0);
  const tip150Cold = Array.from(tip150ColdPts[tip150ColdPts.length - 1].pos);

  const fwd93 = samples.find((s) => s.step === 93);
  assert.equal(tip93[0], fwd93.x);
  assert.equal(tip93[1], fwd93.y);
  assert.equal(tip150Cold[0], at150Tip[0]);
  assert.equal(tip150Cold[1], at150Tip[1]);

  // 2. Rigid-body 3D world MUST NOT freeze after 40s — verify active physics at 50-180s
  engine.clearPhysicsCheckpointCache();
  const w3 = engine.createPhysics3DApi(0).world({
    seed: 99,
    floorY: 0,
    bodies: [
      { id: "early", pos: [0, 5, 0], vel: [0.4, 0, 0], spawnTime: 0 },
      { id: "late50", pos: [1, 6, 0], vel: [0.5, 0, 0], spawnTime: 50.0 },
      { id: "late120", pos: [-1, 8, 0], vel: [-0.3, 0, 0], spawnTime: 120.0 }
    ]
  });
  const bAt50 = w3.stepTo(50.0).find((b) => b.id === "late50");
  const bAt505 = w3.stepTo(50.5).find((b) => b.id === "late50");
  const bAt120 = w3.stepTo(120.0).find((b) => b.id === "late120");
  const bAt121 = w3.stepTo(121.0).find((b) => b.id === "late120");
  const bAt179 = w3.stepTo(179.0).find((b) => b.id === "late120");
  const stats3 = w3.getSolverStats();
  const bScrub505 = w3.stepTo(50.5).find((b) => b.id === "late50");

  assert.ok(bAt505.y < bAt50.y - 0.5, "Body spawned at 50s MUST fall past old 40s freeze boundary");
  assert.ok(bAt121.y < bAt120.y - 2.0, "Body spawned at 120s MUST actively fall");
  assert.ok(bAt179.bounces >= 1, "Body spawned at 120s MUST bounce and settle by 179s");
  assert.equal(bScrub505.y, bAt505.y, "Backward scrub matches forward run bit-identically");
  assert.equal(stats3.maxSteps, 10800);
  assert.ok(stats3.checkpointCount >= 100);
});

test("Phase 4.6: PreviewQualityProfile separates REFERENCE and FAST_PLAYBACK without altering export", () => {
  const engine = loadFreshStudioEngine();
  assert.equal(engine.getPreviewQualityProfile(), "REFERENCE");
  assert.equal(engine.getStatus().lightPreview, false);

  engine.setPreviewQualityProfile("FAST_PLAYBACK");
  assert.equal(engine.getPreviewQualityProfile(), "FAST_PLAYBACK");
  assert.equal(engine.getStatus().lightPreview, true);

  engine.setPreviewQualityProfile("REFERENCE");
  assert.equal(engine.getPreviewQualityProfile(), "REFERENCE");
  assert.equal(engine.getStatus().lightPreview, false);
});
