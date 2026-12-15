export const sceneMeta = {
  id: "scene_01",
  title: "Persistent Living 3D Meadow & Monument Ascent",
  persistentResources: true
};

export function setup(studio) {
  const { scene, sc } = studio;

  // 1. One-time persistent Heightfield terrain with flat clearing for stairs
  const terrain = sc.ground.createHeightfield({
    width: 22,
    depth: 22,
    amplitude: 0.85,
    frequency: 0.14,
    octaves: 3,
    baseY: 0,
    seed: 12003,
    flatCenterRadius: 4.5,
    buildMesh: true
  });
  if (terrain.mesh) {
    terrain.mesh.name = "living_meadow_heightfield";
    scene.add(terrain.mesh);
  }

  // 2. Architectural Stone Stair Surface rising toward the horizon
  const stairs = sc.ground.createStairSurface({
    stepCount: 8,
    rise: 0.18,
    run: 0.36,
    width: 2.6,
    landingDepth: 1.2,
    topLandingDepth: 1.8,
    direction: "-z",
    buildMesh: true
  });
  if (stairs.mesh) {
    stairs.mesh.name = "monument_stairway";
    scene.add(stairs.mesh);
  }

  // 3. Sculpted Articulated Mannequin (created once, zero per-frame allocations)
  const traveler = sc.rig.createSculptedMannequin({
    height: 1.72,
    materialPreset: "warm_wood",
    seed: 12003,
    castShadow: true,
    receiveShadow: true,
    attach: false
  });
  traveler.root.name = "traveler_mannequin";
  scene.add(traveler.root);

  // Position traveler at step 2 with deterministic foot-ground locking
  const startStep = stairs.getStepCenter(2);
  traveler.root.position.set(startStep.x, startStep.y, startStep.z);
  traveler.lockFootToGround("left", stairs, 0);
  traveler.lockFootToGround("right", stairs, 0);

  // 4. Deterministic Checkpointed Cloth Scarf Ribbon attached to traveler shoulder
  const scarf = sc.cloth.createDeterministicRibbon(
    (tSec) => {
      const stepFloat = clamp(1.0 + (tSec / 6.0) * 5.0, 0, 7);
      const stepIdx = Math.floor(stepFloat);
      const stepFrac = stepFloat - stepIdx;
      const cA = stairs.getStepCenter(stepIdx);
      const cB = stairs.getStepCenter(Math.min(7, stepIdx + 1));
      const x = lerp(cA.x, cB.x, stepFrac) + 0.14;
      const y = lerp(cA.y, cB.y, stepFrac) + 1.38;
      const z = lerp(cA.z, cB.z, stepFrac) + 0.08;
      return [x, y, z];
    },
    {
      segments: 14,
      length: 1.35,
      width: 0.16,
      gravity: -5.8,
      damping: 0.96,
      windStrength: 1.9,
      surface: terrain,
      seed: 12003
    }
  );
  if (scarf.mesh) {
    scarf.mesh.name = "traveler_cloth_scarf";
    scene.add(scarf.mesh);
  }

  // 5. Grounded Instanced Meadow Foliage with stair corridor exclusion zone
  const meadow = sc.foliage.createGroundedMeadow(terrain, {
    kind: "grass",
    count: 640,
    seed: 12003,
    exclusions: [
      { type: "box", minX: -2.0, maxX: 2.0, minZ: -6.2, maxZ: 2.0 }
    ]
  });
  if (meadow.mesh) {
    meadow.mesh.name = "grounded_meadow_foliage";
    scene.add(meadow.mesh);
  }

  // 6. Crane rise camera following the traveler's ascent
  const camController = sc.cam.direct("crane_rise", {
    target: traveler.root,
    lensMM: 35,
    fStop: 2.2,
    distance: 5.4,
    angleStart: -0.55,
    angleEnd: 0.35,
    elevation: 1.2,
    duration: 6.0,
    seed: 12003
  });

  studio.state.setupInvocationCount = (studio.state.setupInvocationCount || 0) + 1;
  studio.state.restPelvisY = traveler.bones && traveler.bones.pelvis ? traveler.bones.pelvis.position.y : (traveler.dims ? traveler.dims.hipHeight : 0.9);
  studio.state.terrain = terrain;
  studio.state.stairs = stairs;
  studio.state.traveler = traveler;
  studio.state.scarf = scarf;
  studio.state.meadow = meadow;
  studio.state.camController = camController;
}

export function onFrame(state) {
  const t = state.localTimeSec;
  const p = state.localProgress;
  const { stairs, traveler, scarf, meadow, camController } = state.state;

  // Pure absolute-time ascent along stair surface (works identically in arbitrary frame seek order)
  const stepFloat = clamp(1.0 + p * 5.0, 0, 7);
  const stepIdx = Math.floor(stepFloat);
  const stepFrac = stepFloat - stepIdx;
  const cA = stairs.getStepCenter(stepIdx);
  const cB = stairs.getStepCenter(Math.min(7, stepIdx + 1));

  const x = lerp(cA.x, cB.x, stepFrac);
  const y = lerp(cA.y, cB.y, stepFrac);
  const z = lerp(cA.z, cB.z, stepFrac);

  // Reset pelvis & head/neck before solving gaze + foot IK so every frame is 100% order-invariant
  traveler.resetPelvis();
  traveler.joints.neck.rotation.set(0, 0, 0);
  traveler.joints.head.rotation.set(0, 0, 0);
  traveler.root.position.set(x, y, z);
  traveler.root.rotation.y = Math.PI + Math.sin(t * 0.7) * 0.08;
  traveler.applyBreathing(t, 0.025);
  traveler.setGaze([0, y + 1.8, z - 4.0], 0.85);
  traveler.lockFootToGround("left", stairs, state.sceneLocalFrame, { x: x - 0.14, z, allowPelvisDrop: false });
  traveler.lockFootToGround("right", stairs, state.sceneLocalFrame, { x: x + 0.14, z, allowPelvisDrop: false });
  traveler.updateContactShadow(y, 0);

  // Checkpointed deterministic cloth evaluation (zero history drift under out-of-order seeking)
  if (scarf && typeof scarf.updateMesh === "function") {
    scarf.updateMesh(t);
  }

  // Zero-allocation instanced wind sway
  if (meadow && typeof meadow.updateWind === "function") {
    meadow.updateWind(t);
  }

  if (camController && typeof camController.evaluateAt === "function") {
    camController.evaluateAt(state);
  }
}

export function dispose(studio) {
  const s = studio.state || {};
  if (s.traveler && typeof s.traveler.dispose === "function") s.traveler.dispose();
  if (s.scarf && typeof s.scarf.dispose === "function") s.scarf.dispose();
  if (s.meadow && typeof s.meadow.dispose === "function") s.meadow.dispose();
  if (s.stairs && typeof s.stairs.dispose === "function") s.stairs.dispose();
  if (s.terrain && typeof s.terrain.dispose === "function") s.terrain.dispose();
}
