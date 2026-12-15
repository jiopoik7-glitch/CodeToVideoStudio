# Golden Example 01 — Blender-Grade Macro Botanical Product Commercial

## Purpose
Demonstrates a photorealistic mobile-safe product commercial using AgX tone mapping, procedural offline PMREM studio softbox IBL, auto-beveled geometry, refractive Liquid Glass bottle shader/material, wet botanical foliage, relational `sc.place()` spatial blocking, and 85mm `f/1.8` optical camera grammar.

## Required APIs
- `sc.lookdev("blender_macro_botanical", ...)`
- `sc.ibl.createStudioSoftbox("botanical_conservatory", ...)`
- `sc.geo.studioCyclorama`, `sc.geo.sculptedPedestal`, `sc.geo.beveledBox`, `sc.geo.latheBottle`, `sc.geo.beveledCylinder`, `sc.geo.organicLeaf`
- `sc.mat.physical`, `sc.mat.ceramic`, `sc.mat.liquidGlass`, `sc.mat.sss`, `sc.mat.wetFoliage`, `sc.mat.getTransmissionProfile`
- `sc.place(subject).standingOn(...)`, `.onTopOf(...)`, `.nextTo(...)`
- `sc.cam.direct("macro_orbit_reveal", { lensMM: 85, fStop: 1.8 })`
- `sc.post.configure(...)`, `sc.post.getStatus()`
- `studio.getCapabilities()`, `studio.lint()`

## Project Structure
- `project.json` — `schemaVersion: 120` modular project manifest (`1080x1920`, `30fps`, `180` frames / `6.0s`).
- `lookdev.js` — Shared AgX LookDev preset, procedural `botanical_conservatory` IBL, and multi-pass compositor config.
- `overrides.json` — Non-destructive Inspector/Gizmo override container (`projectRevision: 1`).
- `scenes/scene_01.js` — Persistent `setup(studio)` / deterministic `onFrame(state)` macro commercial scene.
- `README.md` — This guide.

## How to Load
Open `examples/v12/01_macro_botanical/project.json` via `ModularProjectRepository` in Android or `createV12ModularProjectRunner().loadProject(...)` in the WebView runtime.

## How to Preview
Use `renderMode: "VIEWPORT_PREVIEW"` for adaptive-scale interactive scrubbing (`sampleCount: 1`). Frame evaluation is order-independent.

## How to Export
Switch to `renderMode: "CINEMA_EXPORT"` (`1080x1920`, full `1.0` resolution scale, optional `1..8` temporal accumulation samples) and export via the Android MediaCodec H.264/MP4 pipeline.

## Capability-Dependent Effects
- **True Scene-Texture Refraction:** Uses the Phase 2 WebGL2 multi-pass compositor background texture capture when available. When unavailable (e.g., headless Node/software GPU or constrained Adreno/Mali tier), falls back transparently to `MeshPhysicalMaterial` transmission/Fresnel and reports `trueSceneRefractionAvailable: false` in `studio.state.refractionReport`.
- **GTAO & Bokeh DoF:** Scaled or disabled automatically on `MOBILE_LOW` tiers; reported in `sc.post.getStatus()`.
- **PMREM IBL:** Cached locally by preset hash; falls back cleanly to a deterministic procedural studio light rig when headless.

## Known Limitations
- Mobile rasterized WebGL2 pipeline (not desktop ray-traced path tracing); caustics and multi-bounce glass internal reflections are physically inspired raster approximations.
- Headless unit tests verify deterministic scene graph state, placement, camera optics, and linter checks; physical device GPU shaders require on-device visual verification.
