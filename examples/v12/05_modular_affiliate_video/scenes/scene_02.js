export const sceneMeta = {
  id: "scene_02",
  title: "Act 2 — Clinical Proof & Word-Synced Highlight",
  durationInFrames: 90
};

export function setup(studio) {
  const { THREE, scene, sc, vault } = studio;

  const stageSlab = new THREE.Mesh(
    sc.geo.beveledBox({ width: 2.2, height: 0.22, depth: 1.4, bevelSize: 0.025, bevelSegments: 4 }),
    sc.mat.ceramic({ baseColor: "#e8e2d7", roughness: 0.28, clearcoat: 0.65 })
  );
  stageSlab.name = "proof_stage_slab";
  scene.add(stageSlab);
  sc.place(stageSlab).standingOn(0, { x: 0, z: 0 });

  const cutoutAsset = vault.img("serum_cutout", { fallbackColor: "#306c4a" });
  const heroBottle = new THREE.Mesh(
    sc.geo.latheBottle({ height: 1.42, bodyRadius: 0.32, neckRadius: 0.11, radialSegments: 44 }),
    sc.mat.liquidGlass({ baseColor: "#eaf8f0", ior: 1.46, thickness: 0.72, roughness: 0.05 })
  );
  heroBottle.name = "proof_3d_bottle";
  scene.add(heroBottle);
  sc.place(heroBottle).onTopOf(stageSlab, { alignCenter: true });

  // Supporting brass metric badge positioned relationally next to hero bottle
  const badge = new THREE.Mesh(
    sc.geo.beveledBox({ width: 0.58, height: 0.72, depth: 0.08, bevelSize: 0.015, bevelSegments: 3 }),
    sc.mat.physical({ baseColor: "#c9a25b", roughness: 0.24, metalness: 0.88 })
  );
  badge.name = "clinical_proof_badge";
  scene.add(badge);
  sc.place(badge).nextTo(heroBottle, { side: "right", gap: 0.24, alignBottom: true });

  const camController = sc.cam.direct("dolly_push", {
    target: heroBottle,
    lensMM: 50,
    fStop: 2.2,
    distance: 2.85,
    elevation: 0.24,
    duration: 3.0,
    seed: 12005
  });

  studio.state.heroBottle = heroBottle;
  studio.state.badge = badge;
  studio.state.cutoutId = cutoutAsset.id;
  studio.state.camController = camController;
}

export function onFrame(state) {
  const t = state.globalTimeSec;
  const { heroBottle, badge, camController } = state.state;

  // Deterministic phrase window across "absorbs" -> "seconds"
  const phrase = state.audio && typeof state.audio.betweenWords === "function"
    ? state.audio.betweenWords("absorbs", "seconds", t)
    : { active: false, progress: 0 };
  const duckGainDb = state.audio && state.audio.ducking && typeof state.audio.ducking.evaluateGainDbAt === "function"
    ? state.audio.ducking.evaluateGainDbAt(t)
    : 0;

  if (heroBottle) {
    heroBottle.rotation.y = (state.localProgress - 0.5) * 0.65;
  }
  if (badge) {
    const lift = phrase.active ? Math.sin(phrase.progress * Math.PI) * 0.14 : 0;
    badge.rotation.y = -0.18 + lift * 0.5;
  }

  state.state.activePhraseTelemetry = {
    phraseActive: !!phrase.active,
    phraseProgress: phrase.progress || 0,
    duckGainDb
  };

  if (camController && typeof camController.evaluateAt === "function") {
    camController.evaluateAt(state);
  }
}
