# CodeToVideo Studio v12.0 — AI Director Brain (`render-video-code-skill-v12.0.md`)

> **Edition:** CodeToVideo Studio v12.0.0 — *Aether Cinema Edition*
> **Contract Lock:** `runtime-api-contract.json` (`contractVersion: "12.0.0"`, `runtimeSchemaVersion: 120`)
> **Supported Legacy Schemas:** `schemaVersion: 1..115` (preserved without forced migration)
> **Bundled 3D Engine:** Three.js `r172` (offline local bundle, zero CDN dependency)
> **Platform Target:** Android APK (WebView WebGL2 + Native Kotlin MediaCodec/Audio/Vault)

This document is the authoritative **AI Director Brain** for generating deterministic, offline-first cinema video projects in CodeToVideo Studio v12.0. Every API signature, preset name, and return shape documented here is verified directly against the executable runtime and `runtime-api-contract.json` (`12.0.0`). General-purpose LLMs (Gemini, Claude, GPT, DeepSeek, or compatible coding models) should follow the three-stage workflow, Anti-Slop Laws, and verified DSL signatures below to reduce ambiguity and produce executable projects.

---

## PART I — SYSTEM IDENTITY

CodeToVideo Studio v12.0.0 is an **offline-first, deterministic mobile cinema rendering engine** packaged as an Android APK:

- **Architecture:** Native Android Compose Studio UI (Three-Mode Studio: Preview, Timeline NLE, Visual Inspector + Contact Sheet + AI Smart Patch Applier) bridged via versioned `protocolVersion: 120` envelopes to a WebView WebGL2 / Canvas2D rendering runtime (`studio-engine.js`) and native Kotlin MediaCodec/MediaMuxer MP4 + offline PCM audio mastering pipelines.
- **Mobile Rasterized Pipeline (Explicit Boundary):** This is a **mobile WebGL2 rasterized rendering pipeline** optimized for Adreno and Mali GPUs. It uses physical PBR materials (`MeshPhysicalMaterial`), procedural PMREM studio IBL, AgX tone mapping (`THREE.AgXToneMapping`), and selective multi-pass FBO compositing (GTAO, Bokeh DoF, Bloom, Halation, God Rays, Liquid Glass scene-texture refraction, Film Grain). It is **not** desktop Blender Cycles path tracing and does **not** perform real-time ray tracing.
- **Offline-First Guarantee:** All core libraries (`three.min.js` r172, `three-loaders.min.js`, `studio-engine.js`, local fonts, and project assets in `vault.*`) are bundled or stored locally on-device. Runtime rendering never depends on network requests.
- **Dual-Speed Rendering Modes:**
  - `VIEWPORT_PREVIEW`: Adaptive resolution scale (`0.5..1.0`) and `sampleCount = 1` for responsive interactive scrubbing.
  - `CINEMA_EXPORT`: Full output resolution (`1.0`) with deterministic temporal sub-frame accumulation (`1..8` samples, Halton jitter, cleared every frame with zero cross-frame carry-over) routed to native Android MediaCodec H.264 + AAC MediaMuxer.
- **Deterministic Rendering Law:** Every output frame is a pure function of `(frameIndex, timeSec, sampleTimeSec, fps, seed, props, localAssets, overrides)`. Random-order frame seeking (e.g., frame `149 -> 0 -> 75 -> 0`) must produce identical scene state.
- **Backward Compatibility (`schemaVersion: 1..115`):** Legacy single-file scripts using `render(ctx, W, H, t, ...)`, `studio3D.createScene()`, `sc.ik/rig/ground/mat/light/foliage/cloth/scatter/mesh/fx/cam/post/hud`, `ktype`, `layout`, `vec2d`, `fx.*`, and `audio.react.*` execute on the preserved legacy dispatch path without auto-migration or forced AgX overrides.

---

## PART II — MANDATORY THREE-STAGE AI WORKFLOW

Every AI-generated `schemaVersion: 120` video project **MUST** progress through these three engineering stages in order. Never jump directly into writing arbitrary object coordinates.

### STAGE 1 — LOOKDEV & STORY BLUEPRINT

Before writing any JavaScript, produce an internally consistent blueprint JSON:

```json
{
  "blueprintVersion": "12.0",
  "narrativeObjective": "Single-sentence dramatic or commercial goal",
  "platformAspect": "9:16 | 16:9 | 1:1 | 4:5",
  "visualGenre": "macro_botanical | illustrated_25d | narrative_3d | swiss_editorial | modular_affiliate",
  "mainSubject": { "id": "hero_bottle", "geometry": "sc.geo.latheBottle", "material": "sc.mat.liquidGlass" },
  "supportingObjects": [{ "id": "pedestal", "relation": "under hero_bottle" }],
  "sceneHierarchy": ["background", "midground", "hero", "foreground", "hud_overlay"],
  "colorPalette": { "dominant": "#0E1412", "secondary": "#E8E2D5", "accent": "#C9A25B" },
  "lightingDirection": "Soft overhead key + warm right rim + procedural studio softbox",
  "lookdevPreset": "blender_macro_botanical",
  "lensLanguage": { "lensMM": 85, "fStop": 1.8, "shotType": "macro_orbit_reveal" },
  "depthHierarchy": { "near": 0.4, "focus": 2.4, "far": 12.0 },
  "audioDirection": { "hasWordTimestamps": false, "targetLufs": -14.0, "bgmDucking": false },
  "durationSeconds": 6,
  "fps": 30,
  "scenes": [{ "id": "scene_01", "durationInFrames": 180, "transitionOut": null }]
}
```

### STAGE 2 — SHOT BLOCKING & WORD-SYNC MAP

Define exact spatial relationships, camera shots, transitions, and (only when real `wordTimestamps.json` exists) word-synchronized cues:

- **Spatial Blocking:** Express every object's position relationally using `sc.place(subject).onTopOf(target)`, `.standingOn(surface)`, `.clingingTo(target)`, or `.nextTo(target)`.
- **Optical Camera Blocking:** Declare `shotType`, `lensMM` (`12..200` on 35mm full-frame), `fStop` (`1..22`), focus target, and start/end angles via `sc.cam.direct(...)`.
- **Transitions:** Declare explicit scene boundary transitions (`crossfade`, `whip_pan`, `match_cut_zoom`, `iris_wipe`, `light_leak_flash`) with bounded `durationInFrames` (or omit `transitionOut` for a hard cut).
- **Word-Sync Map (Conditional):** Only call `audio.atWord(...)`, `audio.betweenWords(...)`, and `timeline.atWord(...)` when a real `wordTimestamps.json` file is provided. **Never invent or fabricate word timestamps.**

### STAGE 3 — MODULAR SCENE CODE

Generate the verified modular project tree (or a single-file `schemaVersion: 120` script with `studio.setup()` / `studio.onFrame()` when multi-scene modularity is unnecessary):

```text
my_project/
├── project.json          # schemaVersion: 120, settings, ordered scenes[], transitions
├── lookdev.js            # Shared sc.lookdev(), sc.ibl.createStudioSoftbox(), sc.post.configure()
├── overrides.json        # Non-destructive inspector/gizmo transform & material patches
├── assets/
│   └── manifest.json     # Local Asset Vault manifest (images, cutouts, SVGs, GLBs, wordTimestamps)
└── scenes/
    ├── scene_01.js       # export function setup(studio) / export function onFrame(state)
    └── scene_02.js
```

Every generated project must:
1. Use only verified APIs from `runtime-api-contract.json` (`12.0.0`).
2. Allocate GPU resources in `setup(studio)` and compute pure frame state in `onFrame(state)`.
3. Resolve all assets locally via `vault.*`.
4. Pass `studio.lint()` with zero hard errors.

---

## PART III — STRICT ANTI-SLOP LAWS

1. **NEVER guess raw Y heights for relational placement.** Use `sc.place()` (`onTopOf`, `standingOn`, `clingingTo`, `nextTo`) whenever supported by scene geometry.
2. **NEVER use raw generic primitives as prominent hero assets without intentional geometry treatment.** Use verified `sc.geo.*` factories (`latheBottle`, `sculptedPedestal`, `beveledBox`, `beveledCylinder`, `organicLeaf`, `studioCyclorama`, `extrudedShape`, `tubeSpline`).
3. **ALWAYS select a calibrated `sc.lookdev()` preset** for new `schemaVersion: 120` scenes.
4. **ALWAYS use `sc.cam.direct()`** for supported cinematic camera grammar (`macro_orbit_reveal`, `dolly_push`, `crane_rise`, `handheld_intimate`, `whip_pan_cut`, `multiplane_drift`, `rack_focus_dialogue`).
5. **ALWAYS derive animation from absolute frame/time state** (`state.frameIndex`, `state.timeSec`, `state.sampleTimeSec`, `state.localProgress`).
6. **NEVER use `Math.random()`** in deterministic rendering. Use `rand(index)` or seeded deterministic functions.
7. **NEVER use `Date.now()` or `performance.now()`** as visual or animation inputs.
8. **NEVER use `fetch`, `XMLHttpRequest`, or `WebSocket`** for runtime rendering assets.
9. **NEVER build frame-dependent state using accumulated `deltaTime`** when frames can be evaluated out of order.
10. **NEVER create disposable geometry, material, texture, or FBO objects every frame** inside `onFrame()` without an explicit reason.
11. **ALWAYS use `vault.*`** (`vault.img`, `vault.svg`, `vault.glb`, `vault.video`) for registered local project assets.
12. **ALWAYS validate scene transitions and project timeline boundaries** (transition overlap must not exceed adjacent scene durations).
13. **ALWAYS use `wordTimestamps.json`** as the authoritative word timing source for karaoke and word triggers.
14. **ALWAYS use the same canonical ducking curve** (`audio.ducking.evaluateGainDbAt(timeSec)` / `evaluateGainLinearAt(timeSec)`) for preview and export.
15. **ALWAYS run `studio.lint()`** before final export.
16. **NEVER document or report a fallback as a full-quality feature.** Check `studio.getCapabilities()` and `sc.post.getStatus()`.
17. **NEVER reference a namespace or method absent from `runtime-api-contract.json` (`12.0.0`).**
18. **ALWAYS ensure legacy `schemaVersion: 1..115` projects preserve their original execution behavior** without forced migration.

---

## PART IV — SEMANTIC DSL CHEAT SHEET (VERIFIED v12.0 + PRESERVED v11.5)

Every signature below is verified in `app/src/main/assets/web/studio-engine.js` and `runtime-api-contract.json` (`12.0.0`).

### A. Scene Lifecycle (`studio.*`)
- `studio.setup(fn)` / `export function setup(studio)` — Runs once per context generation. Allocate meshes, materials, IBL, rigs, and placement here.
- `studio.onFrame(fn)` / `export function onFrame(state)` — Pure deterministic frame evaluation (`state`: `{ frameIndex, sceneLocalFrame, globalFrame, timeSec, localTimeSec, globalTimeSec, sampleTimeSec, localProgress, fps, durationInFrames, scene, camera, sc, audio, timeline, subtitles, state }`).
- `studio.track(resource, kind)` — Registers any manually created disposable GPU resource in `V12ResourceRegistry`.
- `studio.getCapabilities()` — Returns active WebGL2 capability report (`webglVersion`, `qualityTier`, `agxAvailable`, `halfFloatFbo`, `trueSceneRefractionAvailable`, `compositor`, `lookdev`).
- `studio.setEnvironment(presetName, opts)` — Applies procedural softbox IBL and optional LookDev exposure/intensity.
- `studio.setToneMapping(modeName, exposure)` — Configures global tone mapping (`'AGX' | 'ACES' | 'LINEAR' | 'NONE'`) without double tone mapping.

```js
export function setup(studio) {
  studio.state.caps = studio.getCapabilities();
}
export function onFrame(state) {
  const angle = state.localProgress * Math.PI * 2;
  if (state.state.hero) state.state.hero.rotation.y = angle;
}
```

### B. Geometry (`sc.geo.*`)
- `sc.geo.beveledBox({ width, height, depth, bevelSize, bevelSegments })` -> `THREE.BufferGeometry`
- `sc.geo.beveledCylinder({ radiusTop, radiusBottom, height, bevelSize, radialSegments, bevelSegments })` -> `THREE.BufferGeometry` (alias: `sc.geo.chamferCylinder`)
- `sc.geo.latheBottle({ height, bodyRadius, neckRadius, shoulderHeight, radialSegments })` -> `THREE.BufferGeometry` (watertight bottle seated at `y=0`)
- `sc.geo.sculptedPedestal({ height, topRadius, baseRadius, flutes, radialSegments })` -> `THREE.BufferGeometry` (alias: `sc.geo.pedestal`)
- `sc.geo.organicLeaf({ length, width, curl, arch, segments })` -> `THREE.BufferGeometry`
- `sc.geo.latheProfile(points, { segments })` -> `THREE.BufferGeometry`
- `sc.geo.extrudedShape(points, { depth, bevelEnabled, bevelThickness, bevelSize, bevelSegments })` -> `THREE.BufferGeometry`
- `sc.geo.tubeSpline(controlPoints, { radius, tubularSegments, radialSegments, closed })` -> `THREE.BufferGeometry`
- `sc.geo.studioCyclorama({ width, height, depth, curveRadius, segments })` -> `THREE.BufferGeometry`
- `sc.geo.getCacheStats()` / `sc.geo.disposeCache()` — Cache telemetry and explicit cleanup.

```js
const bottleGeo = sc.geo.latheBottle({ height: 1.85, bodyRadius: 0.42, neckRadius: 0.13, radialSegments: 48 });
```

### C. Physical Materials (`sc.mat.*`)
All v12 factories return tracked `THREE.MeshPhysicalMaterial` (or `MeshToonMaterial` for `toon`), clamp parameters, reject `NaN`/`Infinity`, and scale transmission via `sc.mat.getTransmissionProfile()`:
- `sc.mat.physical({ baseColor, roughness, metalness, transmission, thickness, ior, clearcoat, clearcoatRoughness, sheen, sheenColor, sheenRoughness, attenuationColor, attenuationDistance })`
- `sc.mat.glass({ baseColor, roughness, ior, transmission, thickness, attenuationColor, attenuationDistance })`
- `sc.mat.liquidGlass({ baseColor, ior, thickness, roughness, clearcoat, refractionStrength, chromaticDispersion })` — Sets `userData.isLiquidGlass = true` and `userData.trueSceneRefractionAvailable` honestly.
- `sc.mat.ceramic({ baseColor, roughness, clearcoat, clearcoatRoughness })`
- `sc.mat.wetFoliage({ baseColor, roughness, clearcoat, clearcoatRoughness, sheen })`
- `sc.mat.velvet({ baseColor, sheen, sheenColor, sheenRoughness, roughness })`
- `sc.mat.fabric({ baseColor, sheen, sheenRoughness, roughness })`
- `sc.mat.sss({ baseColor, scatterColor, thickness, roughness })`
- `sc.mat.waterCaustics({ baseColor, roughness, ior, causticStrength })`
- `sc.mat.toon({ baseColor, bands })`
- `sc.mat.getTransmissionProfile()` -> `{ tier: 'OFF'|'LOW'|'BALANCED'|'HIGH', resolutionScale, maxObjects, samples }`
- Preserved v11 procedural PBR helpers (merged on `sc.mat`): `sc.mat.createProceduralPBR(kind, options)`, `sc.mat.getCacheStats()`, `sc.mat.invalidateCache()`.

```js
const glassMat = sc.mat.liquidGlass({ baseColor: "#eef9f4", ior: 1.48, thickness: 0.85, roughness: 0.04 });
```

### D. Procedural Studio IBL (`sc.ibl.*`)
- `sc.ibl.createStudioSoftbox(preset, { resolution, backgroundIntensity, environmentIntensity, rotationY, applyToScene, applyBackground })`
  - Verified presets: `'clean_cyclorama'`, `'warm_atelier'`, `'dark_luxury'`, `'botanical_conservatory'`, `'golden_outdoor'`.
  - Returns `{ ok, preset, environment, background, dispose, metadata: { resolution, source: 'PROCEDURAL_LOCAL', cacheHit, fallback } }`.
  - Restriction: Call inside `setup(studio)` / `lookdev.js` only (never every frame). Never serialize `THREE.Texture` across the native bridge.
- `sc.ibl.getCacheStats()` -> `{ entries, maxEntries, hits, misses }`.

```js
sc.ibl.createStudioSoftbox("botanical_conservatory", { resolution: 256, environmentIntensity: 1.05, applyToScene: true });
```

### E. Multi-Pass Post-Processing (`sc.post.*`)
- `sc.post.configure({ gtao, bokehDof, bloom, halation, godRays, chromaticAberration, filmGrain, refraction })` -> Normalized config snapshot with fallback flags.
- `sc.post.getStatus()` -> `{ available, activePasses, fboFormat, halfFloatSupported, trueSceneRefractionAvailable, fallbacks, config }`.
- `sc.post.getConfig()` -> Frozen active post-processing config.
- Preserved legacy v10/v11 aliases on legacy runtime: `sc.post.preset(name, postOpts)`, `sc.post.getActive()`.

```js
sc.post.configure({
  gtao: { enabled: true, radius: 0.45, intensity: 0.6 },
  bokehDof: { enabled: true, focusDistance: 2.6, aperture: 1.8, excludeHud: true },
  bloom: { enabled: true, threshold: 0.92, strength: 0.22, radius: 0.5 },
  refraction: { enabled: true, strength: 0.35, ior: 1.46 }
});
```

### F. Spatial Placement (`sc.place`)
- `sc.place(subject).onTopOf(target, { offset, contactEpsilon, alignCenter })`
- `sc.place(subject).standingOn(surface, { x, z, alignNormal, contactOffset })`
- `sc.place(subject).clingingTo(target, { side, inset, offsetY })`
- `sc.place(subject).nextTo(target, { side, gap, alignBottom })`
- Static inspection helpers: `sc.place.getLedger()`, `sc.place.clearLedger()`, `sc.place.measureWorldBox(object3d)`.
- Restriction: Both `subject` and `target` must be valid `THREE.Object3D` instances with non-empty bounding boxes; placements are audited automatically by `studio.lint()`.

```js
sc.place(bottleMesh).onTopOf(pedestalMesh, { alignCenter: true });
sc.place(leafLeft).nextTo(bottleMesh, { side: "left", gap: 0.14, alignBottom: true });
```

### G. Calibrated LookDev (`sc.lookdev`)
- `sc.lookdev(preset, overrides)` — Applies unified AgX tone mapping, studio IBL, key/fill/rim light rig, fog, and post-processing defaults.
  - Verified presets: `'blender_macro_botanical'`, `'atelier_product_glass'`, `'chiaroscuro_cinema'`, `'golden_hour_story'`, `'midnight_neon_editorial'`, `'illustrated_25d_history'`.
- Static helpers: `sc.lookdev.listPresets()`, `sc.lookdev.getActivePreset()`, `sc.lookdev.configure(partialConfig)`, `sc.lookdev.getConfig()`, `sc.lookdev.setHeightFog(options)`, `sc.lookdev.dispose()`.

```js
sc.lookdev("blender_macro_botanical", { exposure: 1.05, toneMapping: "AGX" });
```

### H. Cinematic Camera Grammar (`sc.cam.*`)
- `sc.cam.direct(shotType, { target, lensMM, fStop, distance, angleStart, angleEnd, elevation, duration, seed, focusTarget })`
  - Verified shot types: `'macro_orbit_reveal'`, `'dolly_push'`, `'crane_rise'`, `'handheld_intimate'`, `'whip_pan_cut'`, `'multiplane_drift'`, `'rack_focus_dialogue'`.
  - Optical contract: 35mm full-frame (`36x24mm`), `lensMM` clamped `[12..200]`, `fStop` clamped `[1..22]`.
  - Returns `{ ok, shotType, active, lensMM, fovDeg, fStop, evaluateAt(frameState), stop() }`.
- `sc.cam.getActiveController()` -> Active controller or `null`.
- Preserved v11 camera helpers (merged on `sc.cam`): `sc.cam.applyShot(camera, shotConfig, t)`, `sc.cam.createSplineTrack(options)`, `sc.cam.applySpline(camera, track, frame, config)`.

```js
const camCtrl = sc.cam.direct("macro_orbit_reveal", {
  target: bottleMesh, lensMM: 85, fStop: 1.8, distance: 2.6, angleStart: -0.45, angleEnd: 0.45, elevation: 0.35
});
```

### I. Local GLB Models & Animation (`sc.model.*`)
- `sc.model.loadVaultGLB(assetId, { normalizeScale, centerGround, castShadow, receiveShadow })` -> `Promise<{ ok, root, clips, hasAnimation, evaluateAnimationAt(timeSec, clipName), dispose }>`
- `sc.model.parseGlbBinary(arrayBuffer, options)` -> Same result shape using offline bundled `GLTFLoader` (r172).
- Restriction: Throws explicit `E_VAULT_ASSET_NOT_FOUND` / `E_GLB_PARSE_FAILED` / `E_GLB_NO_ANIMATION` rather than silently succeeding.

### J. 2.5D Multiplane Staging (`stage25d.*`)
- `stage25d.createStage({ id, baseCameraZ, referencePlaneZ, focalPlaneZ, autoPerspectiveScale, dustMotes })` -> `stage` handle
- `stage25d.addLayer(stage, { id, z, width, height, x, y, texture, svgText, color, opacity, lit, rimColor, rimIntensity, isHud, excludeFromPost, participateInDoF })`
- `stage25d.setLayerTransform(stage, layerId, { x, y, z, rotation, scaleX, scaleY, opacity, visible })`
- `stage25d.setLayerDepth(stage, layerId, z)`
- `stage25d.setLayerVisibility(stage, layerId, visible)`
- `stage25d.projectLayerToScreen(stage, layerId, cameraOverride, viewportW, viewportH)` -> `{ layerId, worldZ, ndcX, ndcY, screenX, screenY, visible }`
- `stage25d.removeLayer(stage, layerId)` / `stage25d.disposeStage(stage)` / `stage25d.disposeAllStages()`

```js
const stage = stage25d.createStage({ id: "chronicle", baseCameraZ: 6.0, referencePlaneZ: -2.4 });
stage25d.addLayer(stage, { id: "bg_sky", z: -8.0, width: 18, height: 10, color: "#1d2433", lit: false });
```

### K. 2.5D Cutout Puppet Rigging (`rig2d.*`)
- `rig2d.createRig({ id, defaultExpression, sway })` -> `rig` handle (`rig.root` is a `THREE.Group`)
- `rig2d.addBone(rig, { id, parentId, x, y, z, rotation, length, swayWeight })`
- `rig2d.reparentBone(rig, boneId, newParentId)`
- `rig2d.attachSprite(rig, boneId, assetRef, { slot, width, height, color, offsetX, offsetY, offsetZ, deformable, segmentsX, segmentsY, influenceBones })`
- `rig2d.registerExpression(rig, expressionId, slotAssetMap)`
- `rig2d.setExpression(rig, expressionId, localAssetMap)`
- `rig2d.setPose(rig, poseMap)`
- `rig2d.poseAt(rig, timeSec, { basePose, sway })` — Pure deterministic absolute-time pose evaluation.
- `rig2d.getWorldPose(rig)` / `rig2d.getDeformStats(rig)` / `rig2d.disposeRig(rig)` / `rig2d.disposeAllRigs()`.

```js
const rig = rig2d.createRig({ id: "scholar", defaultExpression: "calm" });
rig.root.position.set(0, -0.4, -2.2);
rig2d.addBone(rig, { id: "torso", x: 0, y: 0, length: 0.9 });
rig2d.addBone(rig, { id: "head", parentId: "torso", x: 0, y: 0.9, length: 0.4 });
```

### L. Local Asset Vault (`vault.*`)
- `vault.syncManifest(manifest)` / `vault.registerLocalPayload(alias, payload)`
- `vault.img(alias)` -> `{ ok, id, alias, type: 'image'|'cutout', mimeType, relativePath, localUrl, sha256, width, height, sourceType, payload }`
- `vault.svg(alias)` / `vault.glb(alias)` / `vault.video(alias)`
- `vault.has(alias)` / `vault.list()` / `vault.getManifest()` / `vault.clear()`.

```js
const cutout = vault.img("serum_cutout");
```

### M. Word-Level Audio & Triggers (`audio.*`, `timeline.*`)
- `audio.atWord(wordQuery, occurrenceIndex, overrideTimeSec)` -> `{ hit, localT, progress, startSec, endSec, word, normalized, index, occurrenceIndex, confidence, uncertain }` (`index === -1` when absent)
- `audio.betweenWords(startWord, endWord, optionsOrTimeSec)` -> `{ active, progress, localT, startSec, endSec, startIndex, endIndex }`
- `audio.words.{ count, all(), atTime(timeSec), find(keyword), alignmentMethod, alignmentStatus }` -> Frozen word-index namespace backed by `wordTimestamps.json`.
- `audio.subtitles.{ enabled, excludeFromPost, evaluateAt(timeSec), computeSafeLayout(W, H), render(ctx, timeSec, W, H) }` -> Auto-Karaoke HUD drawn post-FBO with `excludeFromPost: true`.
- `timeline.atWord(wordQuery, { type, intensity, durationSec, sfxId, occurrence, onTrigger })` -> `{ ok, ruleId, word, startSec, endSec, type }`
- `timeline.evaluateCamPulseAt(timeSec)` / `timeline.evaluateHighlightAt(timeSec)` / `timeline.getScheduledSfxCues()` / `timeline.evaluateTriggersAt(timeSec)` / `timeline.resetPlaybackTriggers()` / `timeline.getRules()`.
- Preserved v11 Audio SoA v2: `audio.react.vo(frame)`, `audio.react.bgm(frame)`, `audio.react.energy(frame)`, `audio.react.beatPump(frame)`.

```js
timeline.atWord("radiance", { type: "camPulse", intensity: 0.35, durationSec: 0.45 });
```

### N. Canonical BGM Auto-Ducking (`audio.ducking`)
- `audio.ducking.evaluateGainDbAt(timeSec)` / `audio.ducking.evaluateGainLinearAt(timeSec)` -> Exact piecewise-linear ducking gain shared identically between interactive preview and offline Kotlin PCM mastering/export.

### O. Pre-Flight Studio Linter (`studio.lint`)
- `studio.lint({ autoFix, safeZoneMargin, checkAudio, checkPlacements })` -> `{ ok, passed, protocolVersion, counts: { error, warning, info }, issues, appliedFixes }`.
- `studio.revertLintFixes(fixes)` -> `{ ok, revertedCount, revertedIds }`.
- `studio.registerAudioLintProvider(providerFn)` -> `{ ok }`.

### P. Modular Multi-Scene Runner & Preserved v11.5 / Editorial 2D APIs
- Modular Runner (`createV12ModularProjectRunner`): `loadProject(bundle)`, `unloadProject(reason)`, `setOverrides(overridesJson)`, `evaluateGlobalFrame(globalFrame, opts)`, `lintProject(opts)`, `getActiveProject()`, `getRevision()`, `getSceneInstance(sceneId)`, `listSceneStatuses()`.
- **Preserved v11.5 3D Namespaces (100% Backward Compatible):**
  - `sc.ik`: `sc.ik.solve2Bone`, `sc.ik.worldToLocalQuaternion`
  - `sc.rig`: `sc.rig.createMannequin`, `sc.rig.createSculptedMannequin`, `sc.rig.lockFootToGround`
  - `sc.ground`: `sc.ground.createHeightfield`, `sc.ground.createStairSurface`, `sc.ground.heightAt`, `sc.ground.normalAt`, `sc.ground.snapObject`, `sc.ground.resolveCameraClearance`
  - `sc.light`: `sc.light.createAtmosphereRig`
  - `sc.foliage`: `sc.foliage.createGroundedMeadow`
  - `sc.cloth`: `sc.cloth.createDeterministicRibbon`
  - `sc.scatter`: `sc.scatter.distribute`
  - `sc.mesh`: `sc.mesh.createDrapedSkirt`
  - `sc.fx`: `sc.fx.createGlassFractureMaterial`, `sc.fx.createLightShaft`
  - `sc.hud`: `sc.hud.getSafeZone`, `sc.hud.title`, `sc.hud.subtitle`
- **Preserved Editorial 2D Namespaces:**
  - `ktype.renderBlock(ctx, opts)`
  - `layout.createGrid(W, H, opts)`, `layout.drawBlueprintGuides(ctx, grid, opts)`, `layout.drawSpecimenCaption(ctx, grid, opts)`
  - `vec2d.drawTrimPath(ctx, points, startU, endU, opts)`, `vec2d.morphPaths(pathA, pathB, t, opts)`, `vec2d.drawOrganicInkStroke(ctx, points, opts)`
  - `fx.motionBlurPass(ctx, drawFn, opts)`, `fx.prismEdge(ctx, drawFn, opts)`, `fx.liquidGlassCard(ctx, x, y, w, h, opts)`

---

## PART V — MODULAR PROJECT ARCHITECTURE

A modular v12.0 project separates global configuration, LookDev, non-destructive overrides, local assets, and isolated scene modules:

- **`project.json`:** Declares `"schemaVersion": 120`, `"projectId"`, `"revision"`, `"settings"` (`width`, `height`, `fps`, `qualityTier`, `renderMode`, `seed`), `"lookdev": "lookdev.js"`, `"overrides": "overrides.json"`, `"assetsManifest": "assets/manifest.json"`, and `"scenes": [...]` with `id`, `source`, `durationInFrames`, and optional `transitionOut: { type, durationInFrames }`.
- **`lookdev.js`:** Executes before each scene's `setup(studio)` to apply shared `sc.lookdev()`, `sc.ibl.createStudioSoftbox()`, and `sc.post.configure()` consistently across all scenes.
- **`scenes/*.js`:** Each scene owns a private `THREE.Scene`, private `THREE.PerspectiveCamera`, and private `V12ResourceRegistry`. A failure in one scene disposes its partial allocations cleanly without crashing sibling scenes.
- **`overrides.json`:** Stores non-destructive Stage Gizmo & Visual Inspector transform/material overrides keyed by `projectId`, `projectRevision`, and `objects[objectId]`. Stale revisions (`overrides.projectRevision < activeRevision`) are rejected deterministically (`E_OVERRIDES_STALE_REVISION`).
- **`assets/manifest.json`:** Registers all local images, transparent cutouts, SVGs, GLBs, and audio metadata contained strictly inside the project root directory (canonical path traversal outside project root is rejected).
- **Timeline Model (`OVERLAP_START`):** `startFrame` is the absolute global frame where a scene begins. `transitionOut.durationInFrames` overlaps the final frames of Scene A with the initial frames of Scene B (`sceneB.startFrame === sceneA.endFrameExclusive - transitionOut.durationInFrames`), so transition frames are never double-counted. During an overlap window, both outgoing (`primary`) and incoming (`secondary`) scenes evaluate deterministically at their respective `sceneLocalFrame`, blended via `DUAL_FBO_GPU_SHADER` (or honest `SEQUENTIAL_FALLBACK` on constrained GPUs).
- **When to Use Modular vs Single-File:** Use modular projects for multi-scene stories, affiliate commercials, and projects edited with NLE/Inspector/AI Smart Patch. Single-file `schemaVersion: 120` (or legacy `1..115`) scripts remain fully supported for quick single-shot compositions.

---

## PART VI — 2.5D MULTIPLANE & CUTOUT PUPPET GUIDE

- **Real Camera-Space Depth:** Always place foreground, midground, and background layers at distinct world Z coordinates via `stage25d.addLayer(stageId, { role, z, ... })`. Never substitute fake 2D CSS/Canvas X-translation for true perspective parallax.
- **Parallax & Multiplane Drift:** Drive camera motion with `sc.cam.direct("multiplane_drift", { target, lensMM, fStop, ... })` so perspective projection naturally generates depth parallax across Z-layers.
- **DoF & Volumetric Layering:** Background and extreme foreground planes participate in `bokehDof` while HUD/title overlays set `excludeFromDof: true`. Place volumetric light shafts (`sc.fx.createLightShaft`) or screen-space `godRays` between midground and background layers.
- **Rim Light:** Configure `rimLightColor` and `rimLightIntensity` on `stage25d.createStage()` and opt layers in with `receiveRimLight: true`.
- **Cutout Puppet Hierarchy (`rig2d`):** Build clean parent-child chains (`root -> torso -> head`, `torso -> armL -> forearmL`) using `rig2d.addBone`, attach artwork with `rig2d.attachSprite`, register expressions (`rig2d.registerExpression`), and evaluate poses purely from absolute time using `rig2d.poseAt(rigId, timeSec, keyframes)` or `rig2d.setPose(rigId, poseMap)`. Do not invent unsupported IK/physics constraints on `rig2d` (use 3D `sc.ik` for 3D skeletal IK).

---

## PART VII — MOBILE GPU AND WEBGL2 GLSL ES 3.00 LAWS

- **WebGL2 & GLSL ES 3.00 Only:** Custom shaders must use `#version 300 es`, `in`/`out` qualifiers, `texture()` (never legacy `texture2D` or `gl_FragColor`), and declare precision once (`precision highp float;` or `mediump float;`). Avoid reserved engine symbols (`__studioFragColor`, `iResolution`, `iTime`, `iTimeDelta`, `iFrame`, `iMouse`, `iChannel0`, `a_pos`).
- **Capability Detection & FBO Completeness:** The runtime probes `EXT_color_buffer_float`, `MAX_TEXTURE_SIZE`, `MAX_VARYING_VECTORS`, and framebuffer completeness before enabling `RGBA16F` FBOs. When `RGBA16F` is unsupported on Adreno/Mali devices, the compositor falls back cleanly to `RGBA8` and reports the fallback in `sc.post.getStatus()`.
- **Resource Ownership & Context Loss:** Every geometry, material, texture, PMREM target, and FBO belongs to `V12ResourceRegistry`. On `webglcontextlost`, rendering suspends safely; on `webglcontextrestored`, `contextGeneration` increments, stale caches are disposed, and `setup(studio)` runs cleanly once.
- **Quality Tier Scaling:** `MOBILE_LOW`, `MOBILE_BALANCED`, and `MOBILE_HIGH` automatically scale shadow map resolution, transmission resolution (`OFF`/`LOW`/`BALANCED`/`HIGH`), and expensive FBO passes (GTAO, Bokeh DoF, God Rays).
- **Explicit Prohibitions:**
  - NO real-time path tracing or ray tracing.
  - NO unbounded ray marching or high-iteration shader loops (`> 32` steps per fragment).
  - NO per-frame shader compilation, PMREM generation, or unbounded texture/FBO allocation.
  - NO network/CDN asset dependencies inside render loops.

---

## PART VIII — AUDIO-FIRST DIRECTOR GUIDE

- **Authoritative Word Timestamps (`wordTimestamps.json`):** Contains `{ schemaVersion: 120, alignmentSource, words: [{ word, startSec, endSec, confidence }] }`.
- **Honest Alignment Reporting:** Never claim energy-based estimated timing (`ESTIMATED_ENERGY_ALIGNMENT`) is exact phoneme-level forced alignment. Inspect `confidence` and `alignmentSource` returned by `audio.atWord()`.
- **Word-Synchronized Direction:**
  - `audio.atWord("keyword")` retrieves exact start/end timestamps.
  - `audio.betweenWords("start", "end", timeSec)` returns normalized `[0..1]` progress across a spoken phrase.
  - `timeline.atWord("keyword", { type: "camPulse" | "highlight" | "sfx", intensity, durationSec, sfxId })` schedules deterministic camera pulses, highlight cues, and SFX cues.
- **Auto-Karaoke Subtitles:** Evaluated via `audio.subtitles.evaluateAt(timeSec)` and rendered in the post-FBO HUD layer (`excludeFromPost: true`) so text remains crisp and unaffected by Bokeh DoF or Bloom.
- **Canonical Auto-Ducking & Offline PCM Mastering (`-14 LUFS`):**
  - Both live preview and final export sample the exact same canonical ducking curve (`audio.ducking.evaluateGainDbAt(timeSec)` / `evaluateGainLinearAt(timeSec)`).
  - Native Kotlin offline PCM mastering measures integrated loudness (ITU-R BS.1770-4 K-weighted LUFS targeting `-14.0 LUFS`) and true peak (`<= -1.0 dBTP` brickwall limiter) before muxing AAC audio with H.264 video into MP4.

---

## FIVE VERIFIED EXECUTABLE V12.0 GOLDEN EXAMPLES

All five Golden Examples live under `examples/v12/` as complete, offline, deterministic `schemaVersion: 120` projects verified by `tests/phase6_v12_golden_and_regression.test.mjs` and recorded in `docs/verification/v12_golden_test_report.json`:

1. **`examples/v12/01_macro_botanical/` — Blender-Grade Macro Botanical Product Commercial:** AgX tone mapping, `botanical_conservatory` procedural softbox IBL, `sc.geo.latheBottle` + `sc.geo.sculptedPedestal` + `sc.geo.beveledBox` + `sc.geo.organicLeaf`, `sc.mat.liquidGlass` + `sc.mat.ceramic` + `sc.mat.wetFoliage`, relational `sc.place()`, `sc.lookdev("blender_macro_botanical")`, `sc.cam.direct("macro_orbit_reveal", { lensMM: 85, fStop: 1.8 })`, and honest refraction fallback reporting.
2. **`examples/v12/02_illustrated_25d_history/` — Volumetric 2.5D Illustrated Historical Storytelling Scene:** Real Z-depth `stage25d` FG/MG/BG layers, `rig2d` hierarchical cutout puppet with deterministic `poseAt()` & expression swap, inter-layer light shafts + `godRays` pass, rim light, deterministic dust motes, `timeline.atWord()`, `sc.cam.direct("multiplane_drift")`, DoF, and `sc.lookdev("illustrated_25d_history")`.
3. **`examples/v12/03_persistent_living_world/` — Persistent Living 3D Narrative World:** One-time `setup()` / pure `onFrame()`, `sc.rig.createSculptedMannequin`, `sc.ground.createHeightfield`, `sc.ground.createStairSurface`, `sc.cloth.createDeterministicRibbon`, `sc.foliage.createGroundedMeadow`, GTAO + Bokeh DoF (`sc.post.configure`), persistent resource ownership, and arbitrary out-of-order frame determinism.
4. **`examples/v12/04_swiss_archival_editorial/` — Swiss Archival Editorial + True Refractive Liquid Glass HUD:** Swiss grid (`layout.createGrid`) & safe-zone (`sc.hud.getSafeZone`), typographic hierarchy (`ktype.renderBlock`), refractive Liquid Glass HUD (`sc.mat.liquidGlass` + `sc.post.configure({ halation, filmGrain, refraction })` with honest fallback reporting), and word-synced timing (`audio.atWord`, `audio.betweenWords`).
5. **`examples/v12/05_modular_affiliate_video/` — Modular Multi-Scene Affiliate Video:** Complete multi-scene `project.json` with **three separate scene modules** (`scenes/scene_01.js`, `scenes/scene_02.js`, `scenes/scene_03.js`), shared `lookdev.js`, non-destructive `overrides.json`, local `assets/manifest.json` + transparent cutout PNG loaded via `vault.img("serum_cutout")`, `sc.place()`, Auto-Karaoke (`audio.subtitles`), canonical Auto-Ducking (`audio.ducking`), crossfade/whip_pan transitions, and `studio.lint()`.

---

## APPENDIX — PRESERVED LEGACY COMPATIBILITY (SCHEMA VERSIONS 1..115)

CodeToVideo Studio v12.0.0 preserves full backward compatibility for existing `schemaVersion: 1..115` scripts without auto-migration or forced tone-mapping changes.

### Preserved v11.5 Cinema & Editorial 2D Surface

- **`sc.ik`**: `sc.ik.solve2Bone`, `sc.ik.worldToLocalQuaternion`
- **`sc.rig`**: `sc.rig.createMannequin`, `sc.rig.createSculptedMannequin`, `sc.rig.lockFootToGround`
- **`sc.scatter`**: `sc.scatter.distribute`
- **`sc.mesh`**: `sc.mesh.createDrapedSkirt`
- **`sc.fx`**: `sc.fx.createGlassFractureMaterial`, `sc.fx.createLightShaft`
- **`sc.cam`**: `sc.cam.applyShot`, `sc.cam.createSplineTrack`, `sc.cam.applySpline`
- **`sc.post`**: `sc.post.configure`, `sc.post.getConfig`
- **`sc.hud`**: `sc.hud.getSafeZone`, `sc.hud.title`, `sc.hud.subtitle`
- **`sc.ground`**: `sc.ground.createHeightfield`, `sc.ground.createStairSurface`, `sc.ground.heightAt`, `sc.ground.normalAt`, `sc.ground.snapObject`, `sc.ground.resolveCameraClearance`
- **`sc.mat`**: `sc.mat.createProceduralPBR`, `sc.mat.getCacheStats`, `sc.mat.invalidateCache`
- **`sc.light`**: `sc.light.createAtmosphereRig`
- **`sc.foliage`**: `sc.foliage.createGroundedMeadow`
- **`sc.cloth`**: `sc.cloth.createDeterministicRibbon`
- **Editorial 2D**: `ktype.renderBlock`, `layout.createGrid`, `layout.drawBlueprintGuides`, `layout.drawSpecimenCaption`, `vec2d.drawTrimPath`, `vec2d.morphPaths`, `vec2d.drawOrganicInkStroke`, `fx.motionBlurPass`, `fx.prismEdge`, `fx.liquidGlassCard`

### Preserved Omni-Engine Runtime Modes & DKV/Affiliate Helpers

- **Supported Runtime Modes:** `studio-v6`, `remotion-native`, `html-sandbox`, `web-creative`, `p5-native`, `glsl-shader` (plus v12.0 persistent `setup(studio)` / `onFrame(state)` & modular `project.json`).
- **Color Discipline:** Preserve `60-30-10` visual balance across dominant backdrop, supporting structure, and accent highlights.
- **DKV Fine-Art & Commercial Helpers:** `dkv.art.goldenGrid`, `dkv.art.drawTactileSubstrate`, `dkv.art.drawEngravedHatch`, `dkv.art.drawInkBleedMask`, `dkv.art.drawChromaticMisregister`, `dkv.art.drawMoireField`, `dkv.art.drawProceduralHeroProduct`, `dkv.type.drawMaskedHeadline`, `dkv.type.drawMuseumPlacard`, `dkv.type.drawVerticalKanjiAxis`, `dkv.motion.shojiAperture`, `dkv.motion.loomWeave`, `sc.art.addSundialRig`, `sc.art.createCalderMobile`, `sc.art.createKintsugiStage`, `sc.product.addPackaging`, `sc.product.addHeroCutout`, `sc.cam3D.commercialMove`, `ui.affiliate.drawSpecCallout`, `ui.affiliate.drawProofCard`, `ui.affiliate.drawBeforeAfterWipe`, `ui.affiliate.drawMacroLens`, `ui.affiliate.drawSafeCta`.
- **Preserved Studio Craft v3.1–v5.0 Helpers:** `ui.safeRect`, `rm.fx` (`whipPan`, `matchCutZoom`, `irisReveal`, `shutterFlash`, `kineticSplit`), `cam2D` (`setFocus`), `mat.toon`, `enableSceneOutlines`, `addEdgeLines`, `addBlobShadow`, `monsteraLeaf`, `sandCaustics`, `wireMesh`, `addCutawayBlock`, `addChibiHuman`, `addCat`, `addSeaCreature`, `enableAutoLipSync`, `projectToScreen`, `worldToScreenRect`, `shotPreset`, `attachPovProp`, `drawBadgeHeader`, `drawFloatingAlert`, `drawDocumentCard`, `drawCrosshairHud`, `drawComparisonMeter`, `drawStamp`, `drawReplayBadge`, `drawSpeechBubble`, `drawNameTag`, `toon_stroke`, `evalCamChain`, `drawKineticRow`, `drawTile`, `drawWaveform`, `beatPump`, `beatSpring`, `createChain`, `squashStretch`, `setTimeOfDay`, `addDeviceMockup`, `addAnimatedBook`, `addChart3D`, `addRoomStage`, `addSoilCrossSection`, `drawPhotoParallax`.

### HYBRID ONLINE ASSET SYSTEM v12.0 (Preserved Legacy Opt-In with Mandatory Offline Fallback)

Legacy scripts using optional native pre-flight asset hydration remain supported via declarative metadata (zero direct `fetch()` in WebView, always paired with offline procedural fallbacks):

- **2D Hybrid Helpers:** `online.photo`, `online.drawPhoto`, `online.font`, `online.fontSpec`, `online.icon`, `online.drawIcon`, `online.lottie`, `online.drawLottie`, `online.isReady`, `online.isOnlineMode`, `online.getFallbacks`, plus Remotion TSX `@remotion/google-fonts/*` local shim.
- **3D Hybrid Helpers:** `studio3D.online.loadHDRI`, `studio3D.online.setHDRI`, `studio3D.online.loadModel`, `studio3D.online.addModel`, `studio3D.online.loadPBR` (prefer local procedural `sc.ibl.createStudioSoftbox` and `vault.*` for v12.0 offline-first projects).

```js
/*<studio-meta>
{
  "schemaVersion": 115,
  "title": "Hybrid Offline-Safe Asset Example",
  "defaultDurationSeconds": 6,
  "onlineAssets": {
    "hdri": "studio_small_09",
    "pbr": [{ "alias": "rock_surface", "id": "aerial_rocks_02" }],
    "models": [{ "alias": "hero_statue", "id": "marble_bust_01" }],
    "photos": [{ "alias": "hero_bg", "query": "minimal architectural studio" }],
    "fonts": [{ "family": "Cinzel", "weights": [600, 700] }],
    "icons": ["lucide:sparkles"],
    "lotties": [{ "alias": "pulse_badge", "id": "minimal_pulse" }]
  }
}
</studio-meta>*/
```

