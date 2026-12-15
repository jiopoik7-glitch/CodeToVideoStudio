export const sceneMeta = {
  id: "scene_01",
  title: "Macro Botanical Liquid Glass Bottle Reveal",
  lensMM: 85,
  fStop: 1.8
};

export function setup(studio) {
  const { THREE, scene, sc } = studio;

  // Seamless studio cyclorama floor & backdrop
  const cycGeo = sc.geo.studioCyclorama({ width: 14, height: 8, depth: 12, curveRadius: 2.4, segments: 20 });
  const cycMat = sc.mat.physical({ baseColor: "#141c18", roughness: 0.88, metalness: 0.0 });
  const cyclorama = new THREE.Mesh(cycGeo, cycMat);
  cyclorama.name = "studio_cyclorama";
  cyclorama.receiveShadow = true;
  scene.add(cyclorama);

  // Sculpted travertine ceramic pedestal seated at y = 0
  const pedestalGeo = sc.geo.sculptedPedestal({ height: 0.72, topRadius: 0.62, baseRadius: 0.76, flutes: 16, radialSegments: 48 });
  const pedestalMat = sc.mat.ceramic({ baseColor: "#e6dfd4", roughness: 0.24, clearcoat: 0.78, clearcoatRoughness: 0.12 });
  const pedestal = new THREE.Mesh(pedestalGeo, pedestalMat);
  pedestal.name = "hero_pedestal";
  pedestal.castShadow = true;
  pedestal.receiveShadow = true;
  scene.add(pedestal);
  sc.place(pedestal).standingOn(0, { x: 0, z: 0 });

  // Auto-beveled brass plinth collar seated cleanly on pedestal
  const collarGeo = sc.geo.beveledBox({ width: 0.92, height: 0.06, depth: 0.92, bevelSize: 0.015, bevelSegments: 4 });
  const collarMat = sc.mat.physical({ baseColor: "#c9a25b", roughness: 0.22, metalness: 0.92, clearcoat: 0.35 });
  const collar = new THREE.Mesh(collarGeo, collarMat);
  collar.name = "brass_collar";
  collar.castShadow = true;
  collar.receiveShadow = true;
  scene.add(collar);
  sc.place(collar).onTopOf(pedestal, { alignCenter: true });

  // Hero Refractive Liquid Glass Botanical Bottle
  const bottleGeo = sc.geo.latheBottle({ height: 1.48, bodyRadius: 0.34, neckRadius: 0.11, shoulderHeight: 0.68, radialSegments: 48 });
  const bottleMat = sc.mat.liquidGlass({
    baseColor: "#ebf9f2",
    ior: 1.48,
    thickness: 0.85,
    roughness: 0.04,
    clearcoat: 1.0,
    refractionStrength: 0.38,
    chromaticDispersion: 0.016
  });
  const bottle = new THREE.Mesh(bottleGeo, bottleMat);
  bottle.name = "hero_liquid_glass_bottle";
  bottle.castShadow = true;
  bottle.receiveShadow = true;
  scene.add(bottle);
  sc.place(bottle).onTopOf(collar, { alignCenter: true });

  // Inner botanical elixir core visible through refractive glass
  const elixirGeo = sc.geo.beveledCylinder({ radiusTop: 0.25, radiusBottom: 0.26, height: 0.86, bevelSize: 0.04, radialSegments: 36, bevelSegments: 4 });
  const elixirMat = sc.mat.sss({ baseColor: "#89b56c", scatterColor: "#c8e38a", thickness: 0.55, roughness: 0.18 });
  const elixir = new THREE.Mesh(elixirGeo, elixirMat);
  elixir.name = "botanical_elixir_core";
  scene.add(elixir);
  sc.place(elixir).onTopOf(collar, { alignCenter: true, offset: [0, 0.04, 0] });

  // Controlled wet botanical foliage framing left and right
  const leafGeo = sc.geo.organicLeaf({ length: 0.78, width: 0.28, curl: 0.24, arch: 0.2, segments: 18 });
  const leafMat = sc.mat.wetFoliage({ baseColor: "#264d32", roughness: 0.24, clearcoat: 0.72, clearcoatRoughness: 0.14, sheen: 0.25 });

  const leaves = [];
  const leafConfigs = [
    { id: "botanical_leaf_left", side: "left", gap: 0.12, rotY: 0.55, rotZ: -0.22 },
    { id: "botanical_leaf_right", side: "right", gap: 0.14, rotY: -2.45, rotZ: 0.18 },
    { id: "botanical_leaf_back", side: "back", gap: 0.18, rotY: 1.65, rotZ: -0.14 }
  ];
  for (let i = 0; i < leafConfigs.length; i++) {
    const cfg = leafConfigs[i];
    const leaf = new THREE.Mesh(leafGeo, leafMat);
    leaf.name = cfg.id;
    leaf.rotation.set(0.15, cfg.rotY, cfg.rotZ);
    leaf.castShadow = true;
    leaf.receiveShadow = true;
    scene.add(leaf);
    sc.place(leaf).nextTo(bottle, { side: cfg.side, gap: cfg.gap, alignBottom: true });
    leaves.push({ mesh: leaf, baseRotZ: cfg.rotZ, phase: i * 1.35 });
  }

  // Cinematic 85mm f/1.8 macro orbit camera grammar
  const camController = sc.cam.direct("macro_orbit_reveal", {
    target: bottle,
    lensMM: 85,
    fStop: 1.8,
    distance: 2.65,
    angleStart: -0.42,
    angleEnd: 0.48,
    elevation: 0.28,
    duration: 6.0,
    seed: 12001
  });

  // Record honest capability & refraction fallback telemetry
  const caps = studio.getCapabilities();
  const postStatus = sc.post.getStatus();
  const transmissionProfile = sc.mat.getTransmissionProfile();

  studio.state.bottle = bottle;
  studio.state.elixir = elixir;
  studio.state.leaves = leaves;
  studio.state.camController = camController;
  studio.state.refractionReport = {
    trueSceneRefractionAvailable: !!(postStatus && postStatus.trueSceneRefractionAvailable),
    materialFallbackMode: bottleMat.userData ? bottleMat.userData.refractionFallbackMode || "NONE" : "PHYSICAL_TRANSMISSION",
    transmissionTier: transmissionProfile ? transmissionProfile.tier : "BALANCED",
    qualityTier: caps ? caps.qualityTier : "MOBILE_BALANCED"
  };
}

export function onFrame(state) {
  const t = state.localTimeSec;
  const p = state.localProgress;
  const { bottle, elixir, leaves, camController } = state.state;

  // Pure deterministic bottle turntable accent & gentle botanical micro-sway
  const heroSpin = ease("inOutCubic", p) * 0.55 - 0.275;
  if (bottle) bottle.rotation.y = heroSpin;
  if (elixir) elixir.rotation.y = heroSpin;

  if (Array.isArray(leaves)) {
    for (let i = 0; i < leaves.length; i++) {
      const entry = leaves[i];
      entry.mesh.rotation.z = entry.baseRotZ + Math.sin(t * 1.4 + entry.phase) * 0.045;
    }
  }

  if (camController && typeof camController.evaluateAt === "function") {
    camController.evaluateAt(state);
  }
}
