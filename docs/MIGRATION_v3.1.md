# Migration Guide: CodeToVideoStudio v3.0.0 -> v3.1.0 ("Toon Cinema Pro")

v3.1.0 preserves 100% compatibility with v1.1, v2.1, and v3.0 script APIs (`g3d`, `d3`, `rig2D`, `world2D`, `fx.swarm`, `fx.glass`, `fx.grade`, `rm.*`, `studio3D.*`) while introducing deliberate visual-quality and layer-isolation fixes.

---

## 1. Intentional Behavior Changes (Why & How to Adapt)

### A. Strict Layer Isolation (`[studio3D:E201]`)
- **What changed**: Calling `fx.grade(ctx, ...)` or `fx.shader.postFx(ctx, ...)` **after** drawing HUD/text (`ui.comic.*`, `rm.drawKineticText`, `rm.drawKineticRow`, `rm.drawTile`, `ui.captions`) is now skipped and logs `[studio3D:E201]`.
- **Why**: Post-processing color grades and halation on top of 2D HUD/subtitles caused washed-out text and clipped highlights.
- **How to update scripts**: Place `fx.grade(ctx, preset)` immediately after `sc.renderTo(ctx)` (world layer), and draw all HUD + `ui.captions` afterward. For cel-shaded Toon 3D scripts, set `"colorGrade": "none"` in `/*<studio-meta>*/` and use `sc.post.preset("toon_clean")`.

### B. Calibrated Exposure & Albedo Range
- **What changed**:
  - `renderer.toneMappingExposure` is calibrated in one place (`configureRendererColorPipeline`: `1.0` for ACES PBR, `1.0` with `NoToneMapping` for Toon).
  - PBR lighting presets and `envMapIntensity` (`0.45`) were lowered so bright scenes no longer clip to pure white.
  - `fx.glass` glare/rim highlight intensity was reduced and default tint shifted darker so text inside glass cards stays legible.
- **How to update scripts**: Avoid pure `#FFFFFF` albedo on 3D meshes (`[studio3D:W101]`); use warm off-white `#F2EFE6` or `studio3D.safe.clampColor(hex)`.

### C. Anti-Black-Flash Crossfades in `rm.transitionSeries`
- **What changed**: `fade` and `zoomBlur` transitions now keep outgoing Scene A opaque while incoming Scene B fades in over top (`scale(1 + k * 0.04)`). Additionally, `makeSceneContext` now supplies `{ ctx, W, H, S }` inside `render: ({ ctx, localFrame, progress }) => ...`.
- **Why**: Fading both Scene A (`1 - k`) and Scene B (`k`) simultaneously caused a 50% opacity dark/black dip at mid-transition.

### D. `sc.addPlant3D()` Geometry Upgrade
- **What changed**: `addPlant3D` now builds a Lathe terracotta pot, pebbled soil mound, arching petioles, and curved fenestrated Monstera deliciosa leaves instead of simple stacked cones. Existing call signatures (`{ pos, scale, leaves, stemHeight, leafColor, potColor, wind, growth }`) remain fully compatible.

---

## 2. New v3.1.0 APIs Quick-Start

| Category | New API |
| :--- | :--- |
| **Toon & Outlines** | `sc.mat.toon`, `sc.addOutline`, `sc.enableSceneOutlines`, `sc.addEdgeLines`, `sc.addBlobShadow` |
| **Story Textures & Kits** | `sc.tex.{sandCaustics,cardboard,wireMesh,ceramicTile,woodPlank,furPattern,soilCutaway}`, `sc.addCutawayBlock`, `sc.kit.{room,cardboardBox,wireCage,aquarium,ground}` |
| **Actors** | `sc.actor.{addChibiHuman,addCat,addQuadruped,addSeaCreature}` + `actor.anchors.*` |
| **Story Camera** | `sc.projectToScreen`, `sc.worldToScreenRect`, `sc.cam3D.{shotPreset,sequence,evalCamChain,follow,shake,attachPovProp}` |
| **Pure 2D Comic HUD** | `ui.comic.{drawBadgeHeader,drawFloatingAlert,drawDocumentCard,drawCrosshairHud,drawComparisonMeter,drawStamp,drawReplayBadge,drawSpeechBubble,drawNameTag}` |
| **Captions** | `ui.captions(..., { preset: "toon_stroke" | "toon_stroke_yellow" })` |
| **Kinetic Mograph** | `rm.EZ.*`, `rm.add`, `rm.evalCamChain`, `rm.measureTextWidth`, `rm.drawKineticRow`, `rm.drawTile`, `rm.drawWaveform` |
| **Diagnostics** | `studio3D.debug.exposureReport`, `studio3D.safe.{clampColor,calibrateFromReport}`, `studio3D.anim.*`, `studio3D.rng` |
