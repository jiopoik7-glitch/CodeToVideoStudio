export function setup(studio) {
  const { sc } = studio;

  // 1. Authoritative calibrated LookDev preset (AgX tone mapping + studio key/fill/rim + fog)
  const lookdevResult = sc.lookdev("blender_macro_botanical", {
    toneMapping: "AGX",
    exposure: 1.06
  });

  // 2. Procedural offline Studio IBL softbox (PMREM cached, zero remote HDRI)
  const iblResult = sc.ibl.createStudioSoftbox("botanical_conservatory", {
    resolution: 256,
    environmentIntensity: 1.1,
    backgroundIntensity: 0.3,
    rotationY: 0.35,
    applyToScene: true,
    applyBackground: false
  });

  // 3. Multi-pass WebGL2 compositor configuration (graceful fallback on constrained GPUs)
  const postResult = sc.post.configure({
    gtao: { enabled: true, radius: 0.45, intensity: 0.55 },
    bokehDof: { enabled: true, focusDistance: 2.55, aperture: 1.8, maxBlur: 0.012, excludeHud: true },
    bloom: { enabled: true, threshold: 0.92, strength: 0.22, radius: 0.45 },
    refraction: { enabled: true, strength: 0.38, ior: 1.48 },
    filmGrain: { enabled: true, intensity: 0.025, deterministicSeed: 12001 }
  });

  studio.state.lookdevSummary = {
    preset: lookdevResult.preset,
    iblPreset: iblResult.preset,
    iblFallback: !!(iblResult.metadata && iblResult.metadata.fallback),
    postStatus: sc.post.getStatus(),
    postConfigured: !!postResult
  };
}
