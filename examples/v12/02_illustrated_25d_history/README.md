# Golden Example 02 — Volumetric 2.5D Illustrated Historical Storytelling Scene

## Purpose
Demonstrates genuine camera-space 2.5D depth staging (`stage25d`), a hierarchical cutout puppet (`rig2d`) evaluated deterministically via `rig2d.poseAt()`, inter-layer volumetric light shafts, archival rim lighting, deterministic floating dust motes, `timeline.atWord()` narrative triggers, perspective `multiplane_drift` parallax, selective DoF, and the `illustrated_25d_history` LookDev preset.

## Required APIs
- `stage25d.createStage`, `stage25d.addLayer`
- `rig2d.createRig`, `rig2d.addBone`, `rig2d.attachSprite`, `rig2d.registerExpression`, `rig2d.setExpression`, `rig2d.poseAt`
- `sc.lookdev("illustrated_25d_history", ...)`, `sc.ibl.createStudioSoftbox("warm_atelier", ...)`
- `sc.fx.createLightShaft`, `sc.geo.beveledBox`, `sc.mat.physical`
- `sc.cam.direct("multiplane_drift", ...)`
- `sc.post.configure({ bokehDof, godRays, bloom, filmGrain })`
- `timeline.atWord`, `timeline.evaluateCamPulseAt`, `timeline.evaluateHighlightAt`

## Project Structure
- `project.json` — `schemaVersion: 120` manifest (`1920x1080`, `30fps`, `180` frames / `6.0s`).
- `lookdev.js` — `illustrated_25d_history` preset, warm studio softbox, selective DoF & God Rays config.
- `overrides.json` — Non-destructive transform override file.
- `assets/manifest.json` & `assets/wordTimestamps.json` — Local word timing manifest (`AUTHORED_TIMECODE_IMPORT`).
- `scenes/scene_01.js` — Multiplane stage, puppet hierarchy, dust motes, and word-synced triggers.
- `README.md` — This guide.

## How to Load
Load `examples/v12/02_illustrated_25d_history/project.json` together with `assets/wordTimestamps.json` via `createV12ModularProjectRunner().loadProject(...)` or Android `ModularProjectRepository`.

## How to Preview
Run in `VIEWPORT_PREVIEW` mode; scrubbing to any frame computes identical layer positions, puppet poses, dust mote matrices, and word trigger states.

## How to Export
Render in `CINEMA_EXPORT` mode (`1920x1080`, `30fps`) with full resolution scale into Android MediaCodec MP4.

## Capability-Dependent Effects
- **Screen-Space God Rays & Bokeh DoF:** Executed in WebGL2 multi-pass FBO when supported; on `MOBILE_LOW` or headless environments, the scene retains its lightweight additive inter-layer light shaft cone (`sc.fx.createLightShaft`) and reports pass fallback status in `sc.post.getStatus()`.
- **HUD DoF Exclusion:** `hud_caption_plate` sets `excludeFromDof: true`.

## Known Limitations
- Uses procedural colored illustration planes by default so the example is 100% self-contained and offline; custom transparent PNG artwork can be swapped in via `vault.img(...)`.
