import test from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import path from "node:path";
import vm from "node:vm";

const ENGINE_PATH = path.resolve("app/src/main/assets/web/studio-engine.js");
const ENGINE_SRC = fs.readFileSync(ENGINE_PATH, "utf8");

function loadStudioEngine() {
  const sandbox = {
    console,
    Math,
    Date,
    JSON,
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
    Float64Array,
    Int32Array,
    Uint32Array,
    Uint8Array,
    Uint8ClampedArray,
    ArrayBuffer,
    DataView,
    performance: { now: () => 0 },
    self: null,
    window: null,
    globalThis: null
  };
  sandbox.self = sandbox;
  sandbox.window = sandbox;
  sandbox.globalThis = sandbox;
  vm.createContext(sandbox);
  vm.runInContext(ENGINE_SRC, sandbox, { filename: "studio-engine.js" });
  return sandbox.StudioEngine;
}

test("Phase 5 JS Stage Interaction: HUD -> Rig2D/2.5D -> 3D MESH hit-test priority & clean miss", () => {
  const StudioEngine = loadStudioEngine();
  assert.equal(typeof StudioEngine.createV12StageInteractionRuntime, "function");

  const rt = StudioEngine.createV12StageInteractionRuntime({ projectId: "p1" });
  rt.registerSelectable(
    "mesh_hero",
    "MESH",
    { position: { x: 0, y: 0, z: -2 }, rotation: { x: 0, y: 0, z: 0 }, scale: { x: 1, y: 1, z: 1 } },
    () => ({ x0: 0.1, y0: 0.1, x1: 0.9, y1: 0.9 })
  );
  rt.registerSelectable(
    "rig_hero",
    "RIG2D_ACTOR",
    { position: { x: 0, y: 0, z: 0 }, rotation: { x: 0, y: 0, z: 0 }, scale: { x: 1, y: 1, z: 1 } },
    () => ({ x0: 0.25, y0: 0.25, x1: 0.75, y1: 0.75 })
  );
  rt.registerSelectable(
    "hud_title",
    "HUD_TEXT",
    { position: { x: 0, y: 0, z: 0 }, rotation: { x: 0, y: 0, z: 0 }, scale: { x: 1, y: 1, z: 1 } },
    () => ({ x0: 0.35, y0: 0.35, x1: 0.65, y1: 0.55 })
  );

  // Tap inside overlapping center hits highest priority HUD_TEXT first
  const hudHit = rt.selectAtNormalized({
    projectId: "p1",
    requestId: "r1",
    payload: { normalizedX: 0.5, normalizedY: 0.45 }
  });
  assert.equal(hudHit.ok, true);
  assert.equal(hudHit.type, "stage.select.result");
  assert.equal(hudHit.payload.selected, true);
  assert.equal(hudHit.payload.objectId, "hud_title");
  assert.equal(hudHit.payload.objectType, "HUD_TEXT");

  // Tap outside HUD but inside Rig2D hits RIG2D_ACTOR
  const rigHit = rt.selectAtNormalized({
    projectId: "p1",
    requestId: "r2",
    payload: { normalizedX: 0.3, normalizedY: 0.3 }
  });
  assert.equal(rigHit.payload.selected, true);
  assert.equal(rigHit.payload.objectId, "rig_hero");
  assert.equal(rigHit.payload.objectType, "RIG2D_ACTOR");

  // Tap outside Rig2D but inside 3D mesh bounds hits MESH
  const meshHit = rt.selectAtNormalized({
    projectId: "p1",
    requestId: "r3",
    payload: { normalizedX: 0.15, normalizedY: 0.15 }
  });
  assert.equal(meshHit.payload.selected, true);
  assert.equal(meshHit.payload.objectId, "mesh_hero");
  assert.equal(meshHit.payload.objectType, "MESH");

  // Tap outside all bounds returns clean miss
  const miss = rt.selectAtNormalized({
    projectId: "p1",
    requestId: "r4",
    payload: { normalizedX: 0.02, normalizedY: 0.02 }
  });
  assert.equal(miss.ok, true);
  assert.equal(miss.payload.selected, false);
  assert.equal(miss.payload.objectId, null);
});

test("Phase 5 JS Gizmo lifecycle: started -> updated -> cancelled restores exact pre-drag transform; committed persists", () => {
  const StudioEngine = loadStudioEngine();
  const rt = StudioEngine.createV12StageInteractionRuntime({ projectId: "p2" });
  const targetObj = {
    position: { x: 1.0, y: 2.0, z: 3.0 },
    rotation: { x: 0.0, y: 0.0, z: 0.0 },
    scale: { x: 1.0, y: 1.0, z: 1.0 }
  };
  rt.registerSelectable("mesh_bottle", "MESH", targetObj, () => ({ x0: 0.4, y0: 0.4, x1: 0.6, y1: 0.6 }));

  // Start -> Update -> Cancel must restore exact original coordinates
  const start1 = rt.handleGizmoEvent({
    type: "gizmo.interaction.started",
    requestId: "g1",
    baseRevision: 1,
    payload: { objectId: "mesh_bottle", mode: "MOVE", axis: "X" }
  });
  assert.equal(start1.ok, true);
  assert.equal(start1.state, "STARTED");

  const upd1 = rt.handleGizmoEvent({
    type: "gizmo.interaction.updated",
    requestId: "g1",
    payload: {
      objectId: "mesh_bottle",
      mode: "MOVE",
      axis: "X",
      position: { x: 3.5, y: 2.0, z: 3.0 },
      rotation: { x: 0.0, y: 0.0, z: 0.0 },
      scale: { x: 1.0, y: 1.0, z: 1.0 }
    }
  });
  assert.equal(upd1.ok, true);
  assert.equal(targetObj.position.x, 3.5);

  const cancelRes = rt.handleGizmoEvent({
    type: "gizmo.interaction.cancelled",
    requestId: "g1",
    payload: { objectId: "mesh_bottle" }
  });
  assert.equal(cancelRes.ok, true);
  assert.equal(cancelRes.state, "CANCELLED");
  assert.equal(targetObj.position.x, 1.0);
  assert.equal(targetObj.position.y, 2.0);
  assert.equal(targetObj.position.z, 3.0);

  // Start -> Update -> Commit persists final transform & increments revision cleanly
  rt.handleGizmoEvent({
    type: "gizmo.interaction.started",
    requestId: "g2",
    baseRevision: 1,
    payload: { objectId: "mesh_bottle", mode: "SCALE", axis: "X" }
  });
  rt.handleGizmoEvent({
    type: "gizmo.interaction.updated",
    requestId: "g2",
    payload: {
      objectId: "mesh_bottle",
      mode: "SCALE",
      axis: "X",
      position: { x: 1.0, y: 2.0, z: 3.0 },
      rotation: { x: 0.0, y: 0.0, z: 0.0 },
      scale: { x: 1.5, y: 1.0, z: 1.0 }
    }
  });
  const commitRes = rt.handleGizmoEvent({
    type: "gizmo.interaction.committed",
    requestId: "g2",
    payload: {
      objectId: "mesh_bottle",
      mode: "SCALE",
      position: { x: 1.0, y: 2.0, z: 3.0 },
      rotation: { x: 0.0, y: 0.0, z: 0.0 },
      scale: { x: 1.5, y: 1.0, z: 1.0 },
      newRevision: 2
    }
  });
  assert.equal(commitRes.ok, true);
  assert.equal(commitRes.state, "COMMITTED");
  assert.equal(commitRes.newRevision, 2);
  assert.equal(targetObj.scale.x, 1.5);
  assert.equal(rt.getCommittedOverrides().objects.mesh_bottle.scale.x, 1.5);
});

test("Phase 5 JS Camera Gesture isolation & Visual Inspector revision guard", () => {
  const StudioEngine = loadStudioEngine();
  const rt = StudioEngine.createV12StageInteractionRuntime({ projectId: "p3" });

  // Camera orbit/zoom + reset
  const cam1 = rt.applyCameraGesture({ orbitDeltaX: 0.4, orbitDeltaY: -0.2, zoomDelta: 0.5 });
  assert.equal(cam1.ok, true);
  assert.ok(Math.abs(cam1.cameraOverride.orbitYawRad - 0.4) < 1e-6);
  assert.ok(Math.abs(cam1.cameraOverride.orbitPitchRad - (-0.2)) < 1e-6);
  assert.ok(Math.abs(cam1.cameraOverride.zoomFactor - 1.5) < 1e-6);

  const camReset = rt.applyCameraGesture({ reset: true });
  assert.equal(camReset.ok, true);
  assert.equal(camReset.cameraOverride.orbitYawRad, 0);
  assert.equal(camReset.cameraOverride.orbitPitchRad, 0);
  assert.equal(camReset.cameraOverride.zoomFactor, 1.0);

  // Visual inspector overrides accept newer revision & reject stale revision
  const ins1 = rt.syncInspectorOverrides({
    projectId: "p3",
    baseRevision: 5,
    overrides: { projectRevision: 5, lookdev: { exposure: 0.65 }, audio: { duckAmountDb: 12.0 } }
  });
  assert.equal(ins1.ok, true);
  assert.equal(ins1.projectRevision, 5);
  assert.equal(rt.getEffectiveInspectorValues().effective.exposure, 0.65);
  assert.equal(rt.getEffectiveInspectorValues().effective.duckAmountDb, 12.0);
  assert.equal(rt.getEffectiveInspectorValues().base.exposure, 0.0);

  const stale = rt.syncInspectorOverrides({
    projectId: "p3",
    baseRevision: 3,
    overrides: { projectRevision: 3, lookdev: { exposure: -1.0 }, audio: {} }
  });
  assert.equal(stale.ok, false);
  assert.equal(stale.errorCode, "E_STALE_INSPECTOR_REVISION");
  assert.equal(rt.getEffectiveInspectorValues().effective.exposure, 0.65);
});
