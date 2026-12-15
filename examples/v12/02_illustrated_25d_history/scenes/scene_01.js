export const sceneMeta = {
  id: "scene_01",
  title: "Illustrated 2.5D Archival Library Chronicle",
  usesStage25D: true,
  usesRig2D: true
};

export function setup(studio) {
  const { THREE, scene, sc, stage25d, rig2d, timeline } = studio;

  // 1. Multiplane 2.5D Stage with true camera-space depth convention
  const stage = stage25d.createStage({
    id: "history_library_stage",
    baseCameraZ: 6.0,
    referencePlaneZ: -2.4,
    focalPlaneZ: -2.1,
    autoPerspectiveScale: true
  });

  // Real world-space Z-layers (NOT fake 2D screen X-translation)
  stage25d.addLayer(stage, {
    id: "bg_vaulted_sky",
    z: -8.5,
    width: 18,
    height: 10.5,
    color: "#1b202e",
    opacity: 1.0,
    lit: false
  });
  stage25d.addLayer(stage, {
    id: "bg_distant_arches",
    z: -5.8,
    width: 14.5,
    height: 8.2,
    color: "#2b2a37",
    opacity: 0.96,
    lit: true,
    rimColor: "#ffd89b",
    rimIntensity: 0.35
  });
  stage25d.addLayer(stage, {
    id: "mg_manuscript_desk",
    z: -2.4,
    width: 9.2,
    height: 4.8,
    color: "#4a3728",
    opacity: 1.0,
    lit: true,
    rimColor: "#ffd89b",
    rimIntensity: 0.45
  });
  stage25d.addLayer(stage, {
    id: "fg_archway_silhouette",
    z: 1.15,
    width: 12.0,
    height: 7.4,
    color: "#121015",
    opacity: 0.42,
    lit: false
  });
  stage25d.addLayer(stage, {
    id: "hud_caption_plate",
    z: 1.85,
    width: 4.2,
    height: 0.65,
    color: "#f4ead5",
    opacity: 0.14,
    isHud: true,
    excludeFromPost: true
  });

  // 2. Inter-layer volumetric light shaft positioned between BG (-5.8) and MG (-2.4)
  const lightShaft = sc.fx.createLightShaft({
    color: "#ffdfa8",
    opacity: 0.24,
    length: 7.2,
    topRadius: 0.45,
    bottomRadius: 2.1,
    radialSegments: 24,
    seed: 12002,
    position: [1.6, 1.4, -4.1],
    rotation: [0.08, 0.0, 0.34]
  });
  lightShaft.name = "interlayer_god_ray_shaft";
  scene.add(lightShaft);

  // 3. Hierarchical 2.5D Cutout Puppet (rig2d) placed on midground Z = -2.1
  const scholarRig = rig2d.createRig({
    id: "archivist_puppet",
    defaultExpression: "calm",
    sway: { enabled: true, amplitudeRad: 0.06, frequencyHz: 0.75, phasePerDepth: 0.55 }
  });
  scholarRig.root.position.set(-0.65, -0.55, -2.1);

  rig2d.addBone(scholarRig, { id: "torso", parentId: null, x: 0, y: 0, length: 1.05, rotation: 0, swayWeight: 0.25 });
  rig2d.addBone(scholarRig, { id: "head", parentId: "torso", x: 0, y: 1.05, length: 0.48, rotation: 0.04, swayWeight: 0.55 });
  rig2d.addBone(scholarRig, { id: "arm_right", parentId: "torso", x: 0.32, y: 0.78, length: 0.62, rotation: -0.35, swayWeight: 0.85 });
  rig2d.addBone(scholarRig, { id: "forearm_right", parentId: "arm_right", x: 0.48, y: -0.18, length: 0.52, rotation: 0.25, swayWeight: 1.1 });

  rig2d.attachSprite(scholarRig, "torso", null, {
    slot: "torso_cloak",
    width: 0.78,
    height: 1.15,
    color: "#6d4834",
    offsetY: 0.52,
    deformable: true,
    segmentsX: 4,
    segmentsY: 6,
    influenceBones: ["torso", "head"]
  });
  rig2d.attachSprite(scholarRig, "head", null, { slot: "head_face", width: 0.46, height: 0.52, color: "#dfc1a1", offsetY: 0.24, offsetZ: 0.02 });
  rig2d.attachSprite(scholarRig, "arm_right", null, { slot: "arm_sleeve", width: 0.58, height: 0.22, color: "#5c3b29", offsetX: 0.24, offsetZ: 0.03 });
  rig2d.attachSprite(scholarRig, "forearm_right", null, { slot: "hand_scroll", width: 0.52, height: 0.18, color: "#dfc1a1", offsetX: 0.22, offsetZ: 0.04 });

  const calmFaceSpec = { tone: "calm" };
  const wonderFaceSpec = { tone: "wonder" };
  rig2d.registerExpression(scholarRig, "calm", { head_face: calmFaceSpec });
  rig2d.registerExpression(scholarRig, "wonder", { head_face: wonderFaceSpec });
  rig2d.setExpression(scholarRig, "calm");

  // 4. Deterministic suspended archival dust motes (InstancedMesh, zero per-frame allocations)
  const moteCount = 48;
  const moteGeo = sc.geo.beveledBox({ width: 0.035, height: 0.035, depth: 0.035, bevelSize: 0.008, bevelSegments: 2 });
  const moteMat = sc.mat.physical({ baseColor: "#ffe8bc", roughness: 0.4, metalness: 0.1 });
  const motesMesh = new THREE.InstancedMesh(moteGeo, moteMat, moteCount);
  motesMesh.name = "deterministic_dust_motes";
  const moteSeeds = [];
  for (let i = 0; i < moteCount; i++) {
    moteSeeds.push({
      x: (rand(i * 4 + 1) - 0.5) * 9.0,
      y: (rand(i * 4 + 2) - 0.5) * 4.8,
      z: -5.2 + rand(i * 4 + 3) * 5.6,
      phase: rand(i * 4 + 4) * Math.PI * 2,
      scale: 0.55 + rand(i * 4 + 5) * 0.9
    });
  }
  scene.add(motesMesh);

  // 5. Word-synchronized dramatic lighting & camera pulse trigger
  if (timeline && typeof timeline.atWord === "function") {
    timeline.atWord("sunlight", { camPulse: { intensity: 0.35, durationSec: 0.85 } });
    timeline.atWord("awakens", { highlightProp: { propId: "archivist_puppet", durationSec: 1.1 } });
  }

  // 6. True perspective multiplane drift camera (real parallax across Z-layers)
  const camController = sc.cam.direct("multiplane_drift", {
    target: [0, 0.15, -2.4],
    lensMM: 50,
    fStop: 2.8,
    distance: 5.4,
    angleStart: -0.14,
    angleEnd: 0.16,
    elevation: 0.06,
    duration: 6.0,
    seed: 12002
  });

  studio.state.stage = stage;
  studio.state.rig = scholarRig;
  studio.state.lightShaft = lightShaft;
  studio.state.motesMesh = motesMesh;
  studio.state.moteSeeds = moteSeeds;
  studio.state.dummy = new THREE.Object3D();
  studio.state.camController = camController;
}

export function onFrame(state) {
  const t = state.localTimeSec;
  const p = state.localProgress;
  const { rig, lightShaft, motesMesh, moteSeeds, dummy, camController } = state.state;

  // Pure absolute-time puppet pose + expression transition synced to word timeline
  const armLift = ease("inOutCubic", clamp(p * 1.15, 0, 1));
  rig2d.poseAt(rig, t, {
    basePose: {
      torso: { rotation: lerp(-0.04, 0.05, armLift) },
      head: { rotation: lerp(-0.06, 0.09, armLift) },
      arm_right: { rotation: lerp(-0.45, 0.18, armLift) },
      forearm_right: { rotation: lerp(0.20, 0.58, armLift) }
    }
  });

  const pulse = state.timeline && typeof state.timeline.evaluateCamPulseAt === "function"
    ? state.timeline.evaluateCamPulseAt(t)
    : { active: false, intensity: 0 };
  const highlight = state.timeline && typeof state.timeline.evaluateHighlightAt === "function"
    ? state.timeline.evaluateHighlightAt("archivist_puppet", t)
    : { active: false, intensity: 0 };

  rig2d.setExpression(rig, highlight.active ? "wonder" : "calm");

  // Modulate inter-layer god-ray shaft deterministically on the spoken word "sunlight"
  if (lightShaft && lightShaft.material) {
    lightShaft.material.opacity = clamp(0.22 + (pulse.active ? pulse.intensity * 0.25 : 0) + Math.sin(t * 0.9) * 0.03, 0.12, 0.55);
  }

  // Update deterministic dust motes with pre-allocated dummy Object3D (0 per-frame allocations)
  if (motesMesh && moteSeeds) {
    for (let i = 0; i < moteSeeds.length; i++) {
      const m = moteSeeds[i];
      dummy.position.set(
        m.x + Math.sin(t * 0.45 + m.phase) * 0.22,
        m.y + Math.cos(t * 0.35 + m.phase) * 0.16,
        m.z
      );
      dummy.rotation.set(t * 0.2 + m.phase, t * 0.15, 0);
      dummy.scale.setScalar(m.scale);
      dummy.updateMatrix();
      motesMesh.setMatrixAt(i, dummy.matrix);
    }
    motesMesh.instanceMatrix.needsUpdate = true;
  }

  if (camController && typeof camController.evaluateAt === "function") {
    camController.evaluateAt(state);
  }
}
