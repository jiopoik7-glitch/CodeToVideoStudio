# Golden Example 05 — Modular Multi-Scene Affiliate Video

## Purpose
Demonstrates a complete three-scene modular affiliate commercial with `project.json` (`OVERLAP_START` timeline), shared `lookdev.js`, non-destructive `overrides.json`, local `assets/manifest.json` referencing a real transparent RGBA PNG cutout (`assets/product_serum_cutout.png`) loaded through `vault.img("serum_cutout")`, relational `sc.place()`, Auto-Karaoke subtitles (`audio.subtitles`), canonical Auto-Ducking (`audio.ducking`), `crossfade` and `whip_pan` transitions, and `studio.lint()`.

## Required APIs
- `createV12ModularProjectRunner` (`loadProject`, `evaluateGlobalFrame`, `setOverrides`, `lintProject`, `unloadProject`)
- `vault.syncManifest`, `vault.img("serum_cutout")`
- `sc.lookdev("atelier_product_glass", ...)`, `sc.ibl.createStudioSoftbox("warm_atelier", ...)`
- `sc.geo.sculptedPedestal`, `sc.geo.beveledBox`, `sc.geo.latheBottle`, `sc.geo.organicLeaf`
- `sc.mat.ceramic`, `sc.mat.liquidGlass`, `sc.mat.physical`, `sc.mat.wetFoliage`
- `sc.place(subject).standingOn(...)`, `.onTopOf(...)`, `.nextTo(...)`
- `sc.cam.direct("macro_orbit_reveal" | "dolly_push" | "crane_rise", ...)`
- `audio.atWord`, `audio.betweenWords`, `audio.ducking.gainAt`, `audio.subtitles.getActiveCue`, `timeline.atWord`
- `studio.lint()`

## Project Structure
- `project.json` — Three-scene `schemaVersion: 120` manifest (`1080x1920`, `30fps`, `240` frames / `8.0s`):
  - `scene_01`: frames `0..89` (`transitionOut: crossfade 15f`)
  - `scene_02`: frames `75..164` (`transitionOut: whip_pan 15f`)
  - `scene_03`: frames `150..239`
- `lookdev.js` — Shared `atelier_product_glass` LookDev & `warm_atelier` studio IBL.
- `overrides.json` — Non-destructive scale override on `hero_product_cutout` (`projectRevision: 1`).
- `assets/manifest.json` — Local Asset Vault manifest with SHA-256 verified cutout PNG.
- `assets/product_serum_cutout.png` — Local 128x256 RGBA transparent PNG product cutout (zero remote URLs).
- `assets/wordTimestamps.json` & `assets/duckingCurve.json` — Authoritative word timing and canonical BGM ducking curve.
- `scenes/scene_01.js`, `scenes/scene_02.js`, `scenes/scene_03.js` — Isolated scene modules.
- `README.md` — This guide.

## How to Load
Load `examples/v12/05_modular_affiliate_video/project.json` and all referenced local files via `ModularProjectRepository` (Android) or `createV12ModularProjectRunner().loadProject(...)` (WebView/Node).

## How to Preview
Scrub across scene boundaries (`frame 75..89` crossfade overlap, `frame 150..164` whip_pan overlap) in `VIEWPORT_PREVIEW`. Both scenes evaluate deterministically with isolated scene graphs and shared LookDev.

## How to Export
Render in `CINEMA_EXPORT` mode (`1080x1920`, `30fps`), applying the same canonical `duckingCurve.json` and offline `-14 LUFS` PCM mastering into the final Android MediaCodec MP4.

## Capability-Dependent Effects
- **Scene Transitions (`crossfade`, `whip_pan`):** Execute via `DUAL_FBO_GPU_SHADER` when WebGL2 `maxTextureSize >= 2048`, or transparently switch to `SEQUENTIAL_FALLBACK` on constrained devices.
- **Auto-Karaoke HUD:** Rendered post-FBO (`excludeFromPost: true`) so text stays crisp over Bokeh DoF and Bloom.

## Known Limitations
- The bundled `product_serum_cutout.png` is a lightweight 128x256 RGBA reference cutout suitable for automated verification; production affiliate videos replace it via the Android Local Background Cutout pipeline.
