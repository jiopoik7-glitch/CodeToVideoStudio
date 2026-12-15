export function setup(studio) {
  const { sc } = studio;

  // Consistent commercial LookDev across all three scenes
  sc.lookdev("atelier_product_glass", {
    toneMapping: "AGX",
    exposure: 1.05
  });

  sc.ibl.createStudioSoftbox("warm_atelier", {
    resolution: 256,
    environmentIntensity: 1.08,
    applyToScene: true,
    applyBackground: false
  });

  sc.post.configure({
    gtao: { enabled: true, radius: 0.45, intensity: 0.5 },
    bokehDof: { enabled: true, focusDistance: 2.9, aperture: 2.0, maxBlur: 0.009, excludeHud: true },
    bloom: { enabled: true, threshold: 0.9, strength: 0.24, radius: 0.45 },
    filmGrain: { enabled: true, intensity: 0.02, deterministicSeed: 12005 }
  });
}
