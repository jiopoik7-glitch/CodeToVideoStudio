export function setup(studio) {
  const { sc } = studio;

  // Calibrated illustrated 2.5D storytelling LookDev preset
  sc.lookdev("illustrated_25d_history", {
    toneMapping: "AGX",
    exposure: 1.02
  });

  sc.ibl.createStudioSoftbox("warm_atelier", {
    resolution: 256,
    environmentIntensity: 0.85,
    applyToScene: true,
    applyBackground: false
  });

  // Selective DoF + inter-layer volumetric God Rays (degrades cleanly on constrained GPUs)
  sc.post.configure({
    bokehDof: { enabled: true, focusDistance: 5.2, aperture: 2.8, maxBlur: 0.01, excludeHud: true },
    godRays: { enabled: true, intensity: 0.42, decay: 0.94, lightScreenPos: [0.68, 0.78] },
    bloom: { enabled: true, threshold: 0.88, strength: 0.26, radius: 0.5 },
    filmGrain: { enabled: true, intensity: 0.03, deterministicSeed: 12002 }
  });
}
