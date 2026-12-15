export const sceneMeta = {
  id: "scene_01",
  title: "Act 1 — Hero Product Cutout Hook",
  durationInFrames: 90
};

export function setup(studio) {
  const { THREE, scene, sc, vault, timeline } = studio;

  // Pedestal base seated cleanly at y = 0
  const pedestal = new THREE.Mesh(
    sc.geo.sculptedPedestal({ height: 0.65, topRadius: 0.68, baseRadius: 0.8, flutes: 14, radialSegments: 42 }),
    sc.mat.ceramic({ baseColor: "#efe9df", roughness: 0.25, clearcoat: 0.72 })
  );
  pedestal.name = "affiliate_pedestal_01";
  scene.add(pedestal);
  sc.place(pedestal).standingOn(0, { x: 0, z: 0 });

  // Local transparent cutout product asset loaded from Asset Vault (zero remote URLs)
  const cutoutAsset = vault.img("serum_cutout", { fallbackColor: "#306c4a" });
  const cardGeo = new THREE.PlaneGeometry(0.92, 1.84);
  const cardMat = new THREE.MeshStandardMaterial({
    map: cutoutAsset.texture || null,
    color: "#ffffff",
    transparent: true,
    alphaTest: 0.05,
    roughness: 0.28,
    metalness: 0.05,
    side: THREE.DoubleSide
  });
  studio.track(cardGeo, "geometry");
  studio.track(cardMat, "material");

  const productCutout = new THREE.Mesh(cardGeo, cardMat);
  productCutout.name = "hero_product_cutout";
  scene.add(productCutout);
  sc.place(productCutout).onTopOf(pedestal, { alignCenter: true });

  if (timeline && typeof timeline.atWord === "function") {
    timeline.atWord("radiance", { type: "camPulse", intensity: 0.3, durationSec: 0.55 });
  }

  const camController = sc.cam.direct("macro_orbit_reveal", {
    target: productCutout,
    lensMM: 65,
    fStop: 2.0,
    distance: 3.1,
    angleStart: -0.25,
    angleEnd: 0.22,
    elevation: 0.22,
    duration: 3.0,
    seed: 12005
  });

  studio.state.productCutout = productCutout;
  studio.state.cutoutAsset = cutoutAsset;
  studio.state.camController = camController;
}

export function onFrame(state) {
  const t = state.globalTimeSec;
  const { productCutout, camController } = state.state;

  const karaoke = state.audio && state.audio.subtitles && typeof state.audio.subtitles.evaluateAt === "function"
    ? state.audio.subtitles.evaluateAt(t)
    : null;
  const duckGainDb = state.audio && state.audio.ducking && typeof state.audio.ducking.evaluateGainDbAt === "function"
    ? state.audio.ducking.evaluateGainDbAt(t)
    : 0;

  if (productCutout) {
    productCutout.rotation.y = Math.sin(state.localProgress * Math.PI) * 0.14;
  }

  state.state.activeAudioTelemetry = {
    karaokeLine: karaoke && karaoke.line ? karaoke.line.text : "",
    duckGainDb,
    isDucked: duckGainDb < -0.5
  };

  if (camController && typeof camController.evaluateAt === "function") {
    camController.evaluateAt(state);
  }
}
