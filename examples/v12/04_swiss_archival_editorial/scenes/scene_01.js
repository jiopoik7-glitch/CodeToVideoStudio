export const sceneMeta = {
  id: "scene_01",
  title: "Swiss Archival Editorial + Refractive Liquid Glass HUD",
  aspect: "9:16"
};

export function setup(studio) {
  const { THREE, scene, sc, layout, audio } = studio;

  // 1. Swiss 12-column editorial grid & 9:16 platform safe-zone geometry contract
  const grid = layout.createGrid(1080, 1920, {
    columns: 12,
    rows: 16,
    marginX: 72,
    marginTop: 210,
    marginBottom: 340,
    gutter: 20,
    baseline: 16
  });
  const safeZone = sc.hud.getSafeZone("9:16", 1080, 1920);

  // 2. Sculptural Swiss architectural backdrop monoliths (sampled behind Liquid Glass HUD)
  const monolithGroup = new THREE.Group();
  monolithGroup.name = "swiss_archival_monoliths";
  const accentMat = sc.mat.ceramic({ baseColor: "#d93829", roughness: 0.28, clearcoat: 0.65 });
  const ivoryMat = sc.mat.physical({ baseColor: "#ece7dc", roughness: 0.42, metalness: 0.05 });
  const obsidianMat = sc.mat.physical({ baseColor: "#14161a", roughness: 0.35, metalness: 0.25 });

  const pillarA = new THREE.Mesh(sc.geo.beveledBox({ width: 1.15, height: 2.8, depth: 0.45, bevelSize: 0.03, bevelSegments: 4 }), ivoryMat);
  pillarA.name = "monolith_ivory";
  pillarA.position.set(-0.95, 0.2, -1.6);
  monolithGroup.add(pillarA);

  const pillarB = new THREE.Mesh(sc.geo.beveledBox({ width: 0.72, height: 1.9, depth: 0.55, bevelSize: 0.03, bevelSegments: 4 }), accentMat);
  pillarB.name = "monolith_swiss_red";
  pillarB.position.set(0.65, -0.15, -1.2);
  monolithGroup.add(pillarB);

  const plinth = new THREE.Mesh(sc.geo.beveledBox({ width: 3.4, height: 0.24, depth: 2.2, bevelSize: 0.02, bevelSegments: 3 }), obsidianMat);
  plinth.name = "editorial_base_plinth";
  plinth.position.set(0, -1.35, -1.4);
  monolithGroup.add(plinth);
  scene.add(monolithGroup);

  // 3. Refractive Liquid Glass HUD slab floating in front of background monoliths
  const glassHudGeo = sc.geo.beveledBox({ width: 2.35, height: 1.05, depth: 0.08, bevelSize: 0.025, bevelSegments: 4 });
  const glassHudMat = sc.mat.liquidGlass({
    baseColor: "#f7fbff",
    ior: 1.45,
    thickness: 0.45,
    roughness: 0.05,
    clearcoat: 1.0,
    refractionStrength: 0.4,
    chromaticDispersion: 0.012
  });
  const glassHud = new THREE.Mesh(glassHudGeo, glassHudMat);
  glassHud.name = "liquid_glass_hud_panel";
  glassHud.position.set(0, 0.05, 0.25);
  glassHud.userData.excludeFromDof = true;
  scene.add(glassHud);

  // 4. Controlled dolly push camera keeping Swiss negative space balanced
  const camController = sc.cam.direct("dolly_push", {
    target: [0, 0.0, -0.4],
    lensMM: 50,
    fStop: 2.8,
    distance: 4.1,
    elevation: 0.08,
    duration: 6.0,
    seed: 12004
  });

  const postStatus = sc.post.getStatus();
  const wordGlass = audio && typeof audio.atWord === "function" ? audio.atWord("GLASS") : null;

  studio.state.grid = grid;
  studio.state.safeZone = safeZone;
  studio.state.monolithGroup = monolithGroup;
  studio.state.glassHud = glassHud;
  studio.state.camController = camController;
  studio.state.wordGlass = wordGlass;
  studio.state.refractionReport = {
    trueSceneRefractionAvailable: !!(postStatus && postStatus.trueSceneRefractionAvailable),
    fallbackActive: !(postStatus && postStatus.trueSceneRefractionAvailable),
    materialFallbackMode: glassHudMat.userData ? glassHudMat.userData.refractionFallbackMode || "PHYSICAL_TRANSMISSION" : "PHYSICAL_TRANSMISSION"
  };
}

export function onFrame(state) {
  const t = state.localTimeSec;
  const { monolithGroup, glassHud, camController, grid } = state.state;

  // Deterministic word-synced motion window between "OPTICAL" and "FORM"
  const phrase = state.audio && typeof state.audio.betweenWords === "function"
    ? state.audio.betweenWords("OPTICAL", "FORM", t)
    : { active: false, progress: 0 };

  const activeWord = state.audio && state.audio.words && typeof state.audio.words.atTime === "function"
    ? state.audio.words.atTime(t)
    : null;

  // Subtle architectural rotation behind the refractive Liquid Glass HUD
  if (monolithGroup) {
    monolithGroup.rotation.y = Math.sin(t * 0.45) * 0.22 + (phrase.active ? phrase.progress * 0.18 : 0);
  }
  if (glassHud) {
    glassHud.position.y = 0.05 + Math.sin(t * 0.8) * 0.04;
    glassHud.rotation.y = Math.cos(t * 0.5) * 0.06;
  }

  // Compute deterministic kinetic editorial headline metadata aligned to Swiss grid & safe-zone
  state.state.activeEditorialFrame = {
    headline: activeWord ? activeWord.word : "ARCHIVAL FORM",
    phraseActive: !!phrase.active,
    phraseProgress: phrase.progress || 0,
    gridColumns: grid ? grid.columns : 12,
    safeTopPx: state.state.safeZone ? state.state.safeZone.top : 210
  };

  if (camController && typeof camController.evaluateAt === "function") {
    camController.evaluateAt(state);
  }
}
