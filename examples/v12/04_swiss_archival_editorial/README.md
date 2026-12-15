# Golden Example 04 — Swiss Archival Editorial + True Refractive Liquid Glass HUD

## Purpose
Demonstrates International Typographic Style (Swiss grid) composition, `9:16` safe-zone awareness (`sc.hud.getSafeZone`), a floating refractive Liquid Glass HUD panel (`sc.mat.liquidGlass`) sampling background architectural monoliths, Halation and deterministic Film Grain (`sc.post.configure`), and word-synchronized editorial cues (`audio.atWord`, `audio.betweenWords`).

## Required APIs
- `layout.createGrid`, `ktype.renderBlock`, `sc.hud.getSafeZone`
- `sc.lookdev("midnight_neon_editorial", ...)`, `sc.ibl.createStudioSoftbox("clean_cyclorama", ...)`
- `sc.geo.beveledBox`, `sc.mat.liquidGlass`, `sc.mat.ceramic`, `sc.mat.physical`
- `sc.post.configure({ halation, filmGrain, refraction, bokehDof })`, `sc.post.getStatus()`
- `sc.cam.direct("dolly_push", ...)`
- `audio.atWord`, `audio.betweenWords`, `audio.words`

## Project Structure
- `project.json` — `schemaVersion: 120` manifest (`1080x1920`, `30fps`, `180` frames / `6.0s`).
- `lookdev.js` — `midnight_neon_editorial` LookDev, Halation, Film Grain, and scene-texture refraction configuration.
- `overrides.json` — Non-destructive override file.
- `assets/manifest.json` & `assets/wordTimestamps.json` — Local word timing manifest.
- `scenes/scene_01.js` — Swiss monolith stage, Liquid Glass HUD panel (`excludeFromDof: true`), and word-synced editorial state.
- `README.md` — This guide.

## How to Load
Load `examples/v12/04_swiss_archival_editorial/project.json` with `assets/wordTimestamps.json` via `createV12ModularProjectRunner().loadProject(...)` or Android `ModularProjectRepository`.

## How to Preview
Scrub freely in `VIEWPORT_PREVIEW`; `audio.betweenWords("OPTICAL", "FORM", t)` and `audio.words()` evaluate purely from absolute time.

## How to Export
Export at `1080x1920` (`CINEMA_EXPORT`) with post-FBO HUD isolation so crisp Swiss typography is excluded from DoF blur.

## Capability-Dependent Effects
- **True Scene-Texture Refraction:** Uses Phase 2 compositor background texture capture when available. When running without a full WebGL2 FBO compositor (or on constrained mobile GPUs), the panel degrades gracefully to `MeshPhysicalMaterial` transmission/Fresnel and explicitly sets `studio.state.refractionReport.trueSceneRefractionAvailable = false` (never claiming true refraction when only alpha/transmission is active).
- **Halation & Film Grain:** Applied in the WebGL2 post-processing chain when supported; deterministic seed `12004` guarantees identical grain patterns per frame.

## Known Limitations
- 2D canvas kinetic typography (`ktype.renderBlock`) renders onto the post-FBO 2D HUD overlay during WebView canvas composition; headless 3D-only Node runs validate the grid/safe-zone/word-timing state without rasterizing 2D glyphs.
