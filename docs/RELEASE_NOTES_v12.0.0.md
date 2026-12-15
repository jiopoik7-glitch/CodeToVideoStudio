# CodeToVideo Studio v12.0.0 — Aether Cinema Edition
## Release Notes

### 1. Release Identity
- **Application:** CodeToVideo Studio
- **Edition:** Aether Cinema Edition
- **Android `versionName`:** `12.0.0`
- **Android `versionCode`:** `120` (monotonic progression from `115`)
- **Target Platform:** Android APK (`minSdk = 29`, `targetSdk = 36`, `compileSdk = 36`)
- **Runtime `schemaVersion`:** `120` (with zero-breaking backward compatibility for legacy `schemaVersion 1..115`)
- **API Contract Version:** `12.0.0` (`runtime-api-contract.json` & `app/src/main/assets/docs/runtime-api-contract.json`, SHA-256 synchronized)
- **Authoritative AI Director Skill:** `v12.0` (`render-video-code-skill-v12.0.md`, `SKILL.md`, and `app/src/main/assets/docs/skill.md`, SHA-256 synchronized)
- **Bundled 3D Engine:** Three.js `r172` (offline local bundle `app/src/main/assets/libs/three.min.js` + `three-loaders.min.js`; zero external CDN dependencies)

---

### 2. Implementation Status Matrix (Strict Honesty Separation)

#### Implemented (Deterministic, Offline, Verified by Automated Tests)
- **Persistent v12.0 Scene Lifecycle (`schemaVersion: 120`):** Explicit state machine (`UNINITIALIZED`, `INITIALIZING`, `READY`, `CONTEXT_LOST`, `RESTORING`, `DISPOSED`, `FAILED`) separating one-time `setup(studio)` construction from pure deterministic `onFrame(state)` evaluation, tracked via `V12ResourceRegistry` with `webglcontextlost`/`webglcontextrestored` generation tracking.
- **Dual-Speed Rendering Pipeline:** Dedicated `VIEWPORT_PREVIEW` (adaptive `0.5..1.0` resolution scale, `1` temporal sample) and `CINEMA_EXPORT` (`1.0` full resolution, configurable `1..8` deterministic Halton sub-frame temporal accumulation samples cleared cleanly per frame).
- **Authoritative Mobile LookDev Core (`sc.lookdev`, `sc.ibl`, `sc.mat`, `sc.geo`):**
  - Default `THREE.AgXToneMapping` (`r172`) + `THREE.SRGBColorSpace` linear-light pipeline for `schemaVersion: 120` projects (never forced onto legacy `1..115` scripts).
  - 6 calibrated LookDev presets: `blender_macro_botanical`, `atelier_product_glass`, `chiaroscuro_cinema`, `golden_hour_story`, `midnight_neon_editorial`, `illustrated_25d_history`.
  - 5 offline deterministic procedural softbox IBL presets via `sc.ibl.createStudioSoftbox()` (`clean_cyclorama`, `warm_atelier`, `dark_luxury`, `botanical_conservatory`, `golden_outdoor`) with bounded PMREM cache.
  - Physical material factory (`sc.mat.physical`, `glass`, `liquidGlass`, `ceramic`, `wetFoliage`, `velvet`, `fabric`, `sss`, `waterCaustics`, `toon`) with mobile transmission quality profiles (`OFF`, `LOW`, `BALANCED`, `HIGH`).
  - Procedural auto-bevel & sculpted geometry (`sc.geo.beveledBox`, `beveledCylinder`, `chamferCylinder`, `latheBottle`, `sculptedPedestal`, `pedestal`, `organicLeaf`, `latheProfile`, `extrudedShape`, `tubeSpline`, `studioCyclorama`) with bounded geometry caching.
- **2.5D Multiplane Depth Stage & Cutout Puppet Rigging (`stage25d.*`, `rig2d.*`):**
  - Real camera-space right-handed Z-depth layers with perspective scale compensation, rim lighting, DoF participation/HUD exclusion (`excludeFromPost`), and deterministic dust motes.
  - Hierarchical `rig2d` bone chains, expression slot swapping, pure absolute-time `poseAt()`, and zero-allocation in-place `Float32Array` vertex skinning (`getDeformStats()`).
- **Offline Local Asset Vault & GLB Engine (`vault.*`, `sc.model.*`):**
  - Strict project-root path containment, `codetovideo-assets` manifest validation, local asset aliases (`vault.img`, `vault.svg`, `vault.glb`, `vault.video`), and offline `GLTFLoader` (`r172`) with deterministic animation evaluation (`sc.model.loadVaultGLB`, `parseGlbBinary`).
- **Semantic AI Director DSL & Modular Multi-Scene Projects:**
  - World-bounding-box relational placement (`sc.place(subject).onTopOf / standingOn / clingingTo / nextTo`) with placement ledger audited by `studio.lint()`.
  - Optical camera grammar (`sc.cam.direct` supporting `macro_orbit_reveal`, `dolly_push`, `crane_rise`, `handheld_intimate`, `whip_pan_cut`, `multiplane_drift`, `rack_focus_dialogue` with 35mm full-frame `lensMM` & `fStop`).
  - Modular multi-scene runner (`project.json`, `lookdev.js`, `overrides.json`, `assets/manifest.json`, `scenes/*.js`) using canonical `OVERLAP_START` timeline semantics and 5 deterministic transitions (`crossfade`, `whip_pan`, `match_cut_zoom`, `iris_wipe`, `light_leak_flash`) with per-scene failure isolation and strict disposal.
  - Pre-flight Visual & Audio Studio Linter (`studio.lint()`, `studio.revertLintFixes()`, `studio.registerAudioLintProvider()`).
- **Audio-First Director & Broadcast Mastering:**
  - Validated `wordTimestamps.json` (`codetovideo-word-timestamps`), multilingual word normalization, `audio.atWord()`, `audio.betweenWords()`, `audio.words.*`, and scrub-safe `timeline.atWord()` triggers (`camPulse`, `highlightProp`, deduplicated SFX cues).
  - Auto-Karaoke subtitle engine (`audio.subtitles.*`) with safe-zone layout and `excludeFromPost: true`.
  - Canonical piecewise-linear BGM auto-ducking curve (`codetovideo-ducking-curve`) shared identically between JS preview (`audio.ducking.evaluateGainDbAt/LinearAt`) and native Kotlin offline PCM mastering.
  - Native Kotlin ITU-R BS.1770-4 K-weighted offline PCM mastering targeting `-14.0 LUFS` with lookahead true-peak limiting (`<= -1.0 dBTP`), real measured LUFS & true-peak output, and A/V drift checks.
- **Three-Mode Mobile Studio UI & Visual NLE:**
  - `Direct`, `Stage`, and `Code` studio modes wired to native bridge contracts (`BridgeProtocolV12.kt`, `Phase5StageTimelineContracts.kt`).
  - Interactive Stage selection, non-destructive transform gizmo, and Visual Inspector persisted to `overrides.json` with revision locking.
  - Multi-track Visual NLE timeline scrubbing, scene trimming/reordering, and word-marker navigation.
  - Deterministic `3x3` (9-frame) Visual Audit Contact Sheet generator with optional safe-zone & linter overlays.
  - Atomic AI Smart Patch Applier with diff preview, validation, revision safety, and undo/redo history.
- **Five Verified Executable v12.0 Golden Examples (`examples/v12/`):**
  - `01_macro_botanical` — Blender-Grade Macro Botanical Product Commercial
  - `02_illustrated_25d_history` — Volumetric 2.5D Illustrated Historical Storytelling Scene
  - `03_persistent_living_world` — Persistent Living 3D Narrative World
  - `04_swiss_archival_editorial` — Swiss Archival Editorial + Refractive Liquid Glass HUD
  - `05_modular_affiliate_video` — Modular Multi-Scene Affiliate Video (3 scenes, `OVERLAP_START` transitions, local transparent RGBA cutout PNG, Auto-Karaoke, Auto-Ducking, `studio.lint()`)
- **Zero-Breaking Backward Compatibility (`schemaVersion 1..115`):**
  - All 5 preserved v11.5 Golden Examples (`StudioTemplatesV115.kt`), all 13 `v11Namespaces`, all 4 `editorial2dNamespaces`, Remotion TSX shim, and Audio Envelope SoA v2 execute intact without forced migration.

#### Implemented with Fallback (Explicitly Reported by Runtime)
- **Multi-Pass WebGL2 FBO Compositor (`sc.post.configure` / `sc.post.getStatus`):**
  - Half-float HDR FBO (`RGBA16F`) falls back to `RGBA8` when `EXT_color_buffer_float` or FBO completeness fails on constrained mobile GPUs.
  - True Scene-Texture Liquid Glass Refraction falls back to `MeshPhysicalMaterial` transmission/Fresnel specular transparency (`trueSceneRefractionAvailable: false`, `refractionFallbackMode: "PHYSICAL_TRANSMISSION"`).
  - GTAO, Bokeh DoF, Halation, Chromatic Aberration, and Inter-Layer God Rays degrade or disable per quality tier (`MOBILE_HIGH` / `MOBILE_BALANCED` / `MOBILE_LOW`) and report active passes honestly in `sc.post.getStatus()`.
- **Procedural Studio IBL (PMREM):** Falls back to deterministic procedural studio hemisphere/directional lighting when headless or when WebGL2 `PMREMGenerator` is unavailable (`metadata.fallback: true`).
- **Local Background Cutout:** Uses deterministic local border-chroma/luminance segmentation + alpha matte feathering when device ML segmentation delegate is unavailable.
- **Word Alignment:** Supports imported timecodes and local transcript-guided energy alignment (`TRANSCRIPT_GUIDED_ENERGY_ALIGNMENT` / `AUTHORED_TIMECODE_IMPORT`); reports confidence & alignment method honestly and never mislabels energy-based timing as phoneme-level ASR.
- **MediaCodec Export Path:** Uses the verified deterministic RGBA frame readback -> Android `MediaCodec` H.264 + AAC `MediaMuxer` MP4 pipeline.

#### Device Dependent (Requires Physical Android Adreno/Mali Hardware Validation)
- Real-time GPU shader frame timing under thermal load on physical Adreno and Mali GPUs (`RGBA16F` FBO completeness, GTAO, Bokeh DoF, true scene-texture Liquid Glass refraction).
- Live WebView touch gesture ergonomics for the 3D Stage Gizmo and multi-track NLE scrubbing.
- Hardware `MediaCodec` H.264/AAC encoding & MP4 playback verification on physical Android 10–15 devices (`minSdk = 29`).

#### Not Available (Explicitly Out of Scope for v12.0.0)
- Real-time desktop path tracing or hardware ray tracing.
- Zero-copy direct WebGL-to-`MediaCodec` `Surface` pipe (verified deterministic RGBA readback -> `MediaCodec`/`MediaMuxer` pipeline is used instead).
- Unbounded ray marching or cloud-dependent runtime asset fetching during render loops.

---

### 3. GPU Capability Matrix
| Feature | Runtime Available | Device Dependent | Fallback Behavior | Automated Test Status |
|---|---|---|---|---|
| AgX Tone Mapping (`r172`) | Yes | No | `ACESFilmicToneMapping` if unsupported | Verified (JS + JVM) |
| Procedural Studio IBL (PMREM) | Yes | Yes | Deterministic procedural light rig | Verified (JS) |
| Half-Float HDR FBO (`RGBA16F`) | Yes | Yes | `RGBA8` FBO with reduced headroom | Verified (JS) |
| GTAO Ambient Occlusion | Yes | Yes | Disabled on `MOBILE_LOW` / headless | Verified (JS) |
| Bokeh DoF (HUD Excluded) | Yes | Yes | Reduced tap kernel / disabled on `MOBILE_LOW` | Verified (JS) |
| True Scene-Texture Refraction | Yes | Yes | `MeshPhysicalMaterial` transmission/Fresnel | Verified (JS) |
| Inter-Layer Volumetric God Rays | Yes | Yes | Lightweight additive light shaft cone | Verified (JS) |
| Temporal Sub-Frame Accumulation | Yes | Yes | CPU buffer or `sampleCount = 1` fallback | Verified (JS) |
| Direct MediaCodec GL Pipe | No | Yes | Deterministic RGBA readback -> `MediaCodec` | Verified (JVM contract) |

---

### 4. Known Limitations
1. **Headless Container Verification Scope:** Automated Node.js and JVM unit test suites verify engine compilation, live API contracts, scene-graph execution, forward/reverse-seek determinism, transitions, linting, audio DSP/LUFS math, and APK packaging, but cannot execute live Adreno/Mali WebGL2 pixel shaders or hardware `MediaCodec` silicon. Physical device testing is required before public distribution.
2. **No Pixel-Diff Baseline Images:** Because no physical GPU golden pixel snapshots exist in this headless environment, backward-compatibility checks for v11.5 and v12.0 Golden Examples distinguish **Runtime Execution & Determinism PASS** from **GPU Pixel-Regression** (not yet captured on hardware).
3. **GitHub Actions CI:** `.github/workflows/android-apk.yml` has been updated and locally validated against equivalent commands, but remote GitHub Actions execution cannot be triggered from this workspace (`REMOTE CI EXECUTION NOT VERIFIED`).

---

### 5. Verification Summary
- **Engine Bundle Parity:** `python3 scripts/build_studio_engine.py --check` (42 parts -> `app/src/main/assets/web/studio-engine.js`).
- **Contract, Skill & Docs Parity:** `python3 scripts/verify_contract_and_docs.py` (SHA-256 parity across root & Android assets).
- **JavaScript Runtime & Golden Suites:** `node --test tests/*.test.mjs` (all v10, v11, v11.5, and v12 Phase 1–6 suites, emitting `docs/verification/v12_golden_test_report.json`).
- **Android JVM Unit Tests & APK Build:** `./gradlew :app:testDebugUnitTest` and `./gradlew :app:assembleDebug` verified locally with full asset packaging audit.
