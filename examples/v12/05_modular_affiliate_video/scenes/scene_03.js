export const sceneMeta = {
  id: "scene_03",
  title: "Act 3 — Call-to-Action & Studio Linter Verification",
  durationInFrames: 90
};

export function setup(studio) {
  const { THREE, scene, sc, vault, timeline } = studio;

  const plinth = new THREE.Mesh(
    sc.geo.sculptedPedestal({ height: 0.58, topRadius: 0.72, baseRadius: 0.84, flutes: 16, radialSegments: 42 }),
    sc.mat.ceramic({ baseColor: "#f3ede2", roughness: 0.22, clearcoat: 0.8 })
  );
  plinth.name = "cta_plinth";
  scene.add(plinth);
  sc.place(plinth).standingOn(0, { x: 0, z: 0 });

  const cutoutAsset = vault.img("serum_cutout", { fallbackColor: "#306c4a" });
  const cutoutGeo = new THREE.PlaneGeometry(0.98, 1.96);
  const cutoutMat = new THREE.MeshStandardMaterial({
    map: cutoutAsset.texture || null,
    color: "#ffffff",
    transparent: true,
    alphaTest: 0.05,
    roughness: 0.24,
    metalness: 0.05,
    side: THREE.DoubleSide
  });
  studio.track(cutoutGeo, "geometry");
  studio.track(cutoutMat, "material");

  const ctaProduct = new THREE.Mesh(cutoutGeo, cutoutMat);
  ctaProduct.name = "cta_product_cutout";
  scene.add(ctaProduct);
  sc.place(ctaProduct).onTopOf(plinth, { alignCenter: true });

  const leafAccent = new THREE.Mesh(
    sc.geo.organicLeaf({ length: 0.72, width: 0.26, curl: 0.2, arch: 0.16, segments: 16 }),
    sc.mat.wetFoliage({ baseColor: "#295437", roughness: 0.24, clearcoat: 0.7 })
  );
  leafAccent.name = "cta_botanical_leaf";
  scene.add(leafAccent);
  sc.place(leafAccent).nextTo(ctaProduct, { side: "left", gap: 0.16, alignBottom: true });

  if (timeline && typeof timeline.atWord === "function") {
    timeline.atWord("Shop", { type: "highlight", intensity: 0.9, durationSec: 1.2 });
  }

  const camController = sc.cam.direct("crane_rise", {
    target: ctaProduct,
    lensMM: 55,
    fStop: 2.0,
    distance: 3.0,
    angleStart: -0.18,
    angleEnd: 0.18,
    elevation: 0.25,
    duration: 3.0,
    seed: 12005
  });

  // Execute studio.lint() pre-flight verification
  const lintReport = typeof studio.lint === "function" ? studio.lint({ checkPlacements: true }) : null;

  studio.state.ctaProduct = ctaProduct;
  studio.state.camController = camController;
  studio.state.lintReport = lintReport;
}

export function onFrame(state) {
  const t = state.globalTimeSec;
  const { ctaProduct, camController } = state.state;

  const shopWord = state.audio && typeof state.audio.atWord === "function"
    ? state.audio.atWord("Shop")
    : null;
  const ctaActive = !!(shopWord && shopWord.index >= 0 && t >= shopWord.startSec);

  if (ctaProduct) {
    const pulse = ctaActive ? 1.0 + Math.sin((t - shopWord.startSec) * 4.5) * 0.025 : 1.0;
    ctaProduct.scale.set(pulse, pulse, 1.0);
  }

  state.state.ctaActive = ctaActive;

  if (camController && typeof camController.evaluateAt === "function") {
    camController.evaluateAt(state);
  }
}
