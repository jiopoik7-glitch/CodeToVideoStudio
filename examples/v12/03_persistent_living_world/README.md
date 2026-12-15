# Golden Example 03 — Persistent Living 3D Narrative World

## Purpose
Demonstrates the persistent `setup()` / `onFrame()` / `dispose()` lifecycle with one-time scene construction, a sculpted articulated mannequin (`sc.rig.createSculptedMannequin`), procedural heightfield terrain (`sc.ground.createHeightfield`), architectural stairs (`sc.ground.createStairSurface`), checkpointed deterministic cloth ribbon (`sc.cloth.createDeterministicRibbon`), instanced grounded meadow foliage (`sc.foliage.createGroundedMeadow`), GTAO + Bokeh DoF post-processing, and arbitrary-order frame determinism.

## Required APIs
- `setup(studio)`, `onFrame(state)`, `dispose(studio)`
- `sc.lookdev("golden_hour_story", ...)`, `sc.ibl.createStudioSoftbox("golden_outdoor", ...)`
- `sc.ground.createHeightfield`, `sc.ground.createStairSurface`
- `sc.rig.createSculptedMannequin` (`applyBreathing`, `setGaze`, `lockFootToGround`, `updateContactShadow`, `dispose`)
- `sc.cloth.createDeterministicRibbon` (`updateMesh`, `dispose`)
- `sc.foliage.createGroundedMeadow` (`updateWind`, `dispose`)
- `sc.cam.direct("crane_rise", ...)`
- `sc.post.configure({ gtao, bokehDof, bloom, filmGrain })`

## Project Structure
- `project.json` — `schemaVersion: 120` manifest (`1920x1080`, `30fps`, `180` frames / `6.0s`).
- `lookdev.js` — `golden_hour_story` LookDev preset, `golden_outdoor` procedural IBL, GTAO + Bokeh DoF.
- `overrides.json` — Non-destructive override container.
- `scenes/scene_01.js` — Persistent living 3D world with explicit `dispose(studio)` teardown.
- `README.md` — This guide.

## How to Load
Load `examples/v12/03_persistent_living_world/project.json` via `createV12ModularProjectRunner().loadProject(...)` or Android `ModularProjectRepository`.

## How to Preview
Evaluate frames in any order (e.g. `179 -> 0 -> 90 -> 45 -> 90`); checkpointed cloth physics and absolute-time mannequin ascent guarantee bit-identical transforms regardless of seek sequence.

## How to Export
Render in `CINEMA_EXPORT` mode (`1920x1080`, `30fps`, full foliage density) via Android MediaCodec MP4 export.

## Capability-Dependent Effects
- **GTAO & Bokeh DoF:** Enabled in WebGL2 multi-pass FBO when supported; gracefully disabled on `MOBILE_LOW` / software GPU and reported in `sc.post.getStatus()`.
- **Foliage Instance Density:** Scales cleanly between `VIEWPORT_PREVIEW` and `CINEMA_EXPORT` quality profiles.

## Known Limitations
- Checkpointed cloth solver operates within `0..180s` timeline range and uses deterministic wind approximation rather than full self-collision mesh simulation.
