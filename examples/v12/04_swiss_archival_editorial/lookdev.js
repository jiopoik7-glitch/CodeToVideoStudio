export function setup(studio) {
  const { sc } = studio;

  // High-contrast editorial LookDev preset with AgX tone mapping
  sc.lookdev("midnight_neon_editorial", {
    toneMapping: "AGX",
    exposure: 1.02
  });

  sc.ibl.createStudioSoftbox("clean_cyclorama", {
    resolution: 256,
    environmentIntensity: 1.05,
    applyToScene: true,
    applyBackground: false
  });

  // Halation + Film Grain + Scene-Texture Refraction (HUD typography isolated from DoF blur)
  sc.post.configure({
    halation: { enabled: true, threshold: 0.86, strength: 0.32 },
    filmGrain: { enabled: true, intensity: 0.032, deterministicSeed: 12004 },
    refraction: { enabled: true, strength: 0.4, ior: 1.45 },
    bokehDof: { enabled: true, focusDistance: 3.4, aperture: 2.8, maxBlur: 0.008, excludeHud: true }
  });
}
