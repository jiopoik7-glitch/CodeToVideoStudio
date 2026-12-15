export function setup(studio) {
  const { sc } = studio;

  // Golden hour atmospheric LookDev preset + outdoor procedural softbox
  sc.lookdev("golden_hour_story", {
    toneMapping: "AGX",
    exposure: 1.04
  });

  sc.ibl.createStudioSoftbox("golden_outdoor", {
    resolution: 256,
    environmentIntensity: 1.0,
    applyToScene: true,
    applyBackground: false
  });

  // Mobile-safe GTAO + Bokeh DoF (graceful fallback on MOBILE_LOW)
  sc.post.configure({
    gtao: { enabled: true, radius: 0.65, intensity: 0.6 },
    bokehDof: { enabled: true, focusDistance: 5.5, aperture: 2.2, maxBlur: 0.011, excludeHud: true },
    bloom: { enabled: true, threshold: 0.9, strength: 0.24, radius: 0.5 },
    filmGrain: { enabled: true, intensity: 0.02, deterministicSeed: 12003 }
  });
}
