# Audit v3.1.0 — CodeToVideoStudio "Toon Cinema Pro"

Tanggal Audit: 2026-11-30  
Baseline: v3.0.0 (`versionCode = 30`, `THREE.REVISION = "149"`, commit `323b9e7`)

---

## 1. Root-Cause Proof: Overexposure / White Glare Bug (Monstera Verde 3D & HUD Washout)

Analisis kode + simulasi matematis eksak terhadap pipeline Three.js r149 & shader GLSL di `04d_studio3d_three.js` dan `04e_optical_glass_shader.js` membuktikan **6 akar masalah kumulatif** yang saling menguatkan:

| # | Faktor | Lokasi Kode (v3.0.0) | Bukti Teknis & Efek Kuantitatif |
|---|--------|----------------------|----------------------------------|
| **(a)** | **Double-Gamma pada semua `CanvasTexture` & PMREM EnvMap** | `04d_studio3d_three.js:99` (`getSharedStudioEnvMap`), `:265` (`getProceduralPbrTexture`), `:1571` (`addFloatingCard3D`) | Three.js r149 tidak memiliki `tex.colorSpace` dan default `tex.encoding = THREE.LinearEncoding`. Seluruh tekstur prosedural (`moss`, `wood`, `soil`, `clay`, `stone`) & equirectangular HDRI dibuat tanpa `tex.encoding = THREE.sRGBEncoding`, lalu renderer menerapkan `outputEncoding = THREE.sRGBEncoding`. Nilai sRGB `0.63` (hijau daun `#38A169`) diperlakukan linear `0.63` (seharusnya `0.36`) lalu di-gamma lagi → naik hampir **2×** sebelum lighting. |
| **(b)** | **Over-Lighting Kumulatif + Hot PMREM + Exposure Tinggi** | `04d_studio3d_three.js:94-97`, `:148`, `:316`, `:584-619` | Preset `sunlit_botanical` menggabungkan `sunIntensity = 1.80` + `hemiIntensity = 0.95` + `rimIntensity = 0.72` + PMREM softbox `#FFFFFF`/`#FFF7ED` alpha `0.85–0.95` (un-linearized!) dengan `envMapIntensity = 1.1` (s/d `2.0` di glass/water) + `toneMappingExposure = 1.20` (default `1.15`, `pixar_studio` `1.22`). Total irradiance pada daun menghadap matahari mencapai ~`3.44×`. |
| **(c)** | **Additive Volumetric Beam + Additive Particles + Screen DoF** | `04d_studio3d_three.js:1276`, `:1342`, `:1600`; `StudioTemplatesV30.kt:356-371` | `addVolumetricBeam` (`AdditiveBlending`, `#FFF3B0`, opacity `0.20`) menumpuk langsung di atas daun Monstera; `renderTo()` memakai `globalCompositeOperation = "screen"` untuk DoF saat export. |
| **(d)** | **Pelanggaran Isolasi Layer: `fx.grade` & `fx.shader.postFx` dijalankan SETELAH HUD 2D** | `StudioTemplatesV30.kt:382-398`, `05_studio_2d_entry.js:859-863`, `04e_optical_glass_shader.js:323-329,374-402` | `fx.grade(ctx, "botanical_rich")` dijalankan pada seluruh canvas gabungan SETELAH `rm.drawKineticText` dan `fx.glass.pill`. Halation threshold terlalu rendah (`0.64`) + `uExposure = 1.05` + highlight lift `+0.55` + contrast `1.12` mendorong daun DAN card HUD ke `[1.0, 1.0, 1.0]`. Bloom `postFx` juga memiliki threshold terlalu rendah (`0.62`). |
| **(e)** | **Additive Sheen & Rim pada `fx.glass.refract` di atas background overexposed** | `04e_optical_glass_shader.js:262-276` | `fx.glass.pill` merefraksi background 3D yang sudah mendekati putih (`~0.88`), mencampur tint hijau `alpha = 0.24`, lalu menambahkan `topSheen (+0.14)` + `rimGlow (+0.48 * 0.85 = +0.41)`. Hasil: body pill `luma = 0.986`, rim `luma = 1.000` dengan teks `#FFFFFF` → **card bawah menyilaukan putih & tidak terbaca (kontras ~1.03:1)**. |
| **(f)** | **Geometri `addPlant3D` Primitif** | `04d_studio3d_three.js:1464-1529` | Pot berupa silinder polos tanpa bibir, 1 batang tunggal, dan daun hanya `SphereGeometry` yang digepengkan (`scale(1.6, 0.22, 0.72)`), bukan daun Monstera berlubang (fenestrated). |

### Simulasi Eksak Pipeline v3.0.0 (BEFORE) vs Target v3.1.0 (Node.js Shader Math)
- **Daun Monstera (`#38A169`, N·L=0.85) — v3.0.0 3D saja**: RGB `[0.920, 0.977, 0.959]`, `luma = 0.964` (near-white washout)
- **Daun Monstera — v3.0.0 + `fx.grade("botanical_rich")`**: RGB `[1.000, 1.000, 1.000]`, `luma = 1.000` (**clipped pure white**)
- **HUD Pill Bawah (`fx.glass.pill`) — v3.0.0 + `fx.grade`**: Body RGB `[0.936, 1.000, 1.000]` (`luma = 0.986`), Rim `luma = 1.000` (**blinding white glare**)
- **Target Daun Monstera — v3.1.0 (`studio_soft`, sRGB-decoded texture, `exposure=0.96`, `envI=0.40`)**: RGB `[0.265, 0.818, 0.597]`, `luma = 0.684`, saturasi hijau terjaga, zero clipping.

### Catatan Lingkungan Pengujian (Iron Rule #10 — Honest Reporting)
- Sandbox Linux gVisor tidak memiliki headless Chromium (`playwright-cli`/`chromium`) maupun Android Emulator (`/opt/android/sdk/emulator` tidak terpasang).
- Verifikasi otomatis dilakukan menggunakan: (1) Three.js r149 + `studio-engine.js` di Node.js v22, (2) Gradle Android build + JUnit (`./gradlew clean assembleDebug testDebugUnitTest`), (3) `scripts/qa_and_audio_tools.py` + `ffmpeg`, dan (4) `scripts/serve_web_preview.py` di port 3000 untuk preview WebGL2 langsung. Manual visual verification checklist pada perangkat Android/browser disediakan di laporan akhir.

---

## 2. File Map, Worker Concat Order & Three.js r149 Inventory

### Three.js Bundle Inventory (`app/src/main/assets/libs/three.min.js`, 608 KB)
- **Revision**: `THREE.REVISION === "149"` (UMD global `THREE`, tanpa addons `EffectComposer`/`LineSegments2`/`OutputPass`).
- **Color Space / ToneMapping**:
  - `renderer.outputEncoding = THREE.sRGBEncoding` (3001) — **tidak ada** `outputColorSpace`.
  - `texture.encoding = THREE.sRGBEncoding` — **tidak ada** `texture.colorSpace`.
  - `THREE.NeutralToneMapping` **tidak tersedia** di r149 → gunakan `ACESFilmicToneMapping` (PBR, exposure `0.92–1.05`) dan `NoToneMapping` (Toon, exposure `1.0`).
  - `scene.environmentIntensity` **tidak tersedia** di r149 → kontrol via `material.envMapIntensity` (PBR default `0.45`, Toon `0`).
- **Built-in Primitives & Materials**: `MeshToonMaterial`, `DataTexture`, `RedFormat`, `EdgesGeometry`, `CapsuleGeometry`, `ExtrudeGeometry`, `LatheGeometry`, `TubeGeometry`, `PMREMGenerator`, `HalfFloatType`, `ShaderMaterial`.

### Modular `scripts/worker_parts/` Concat Order (`scripts/build_studio_engine.py`)
`build_studio_engine.py` menggabungkan file secara alfabetis ke `app/src/main/assets/web/studio-engine.js`:
1. `01_math_core.js` — `makeCanvas`, `createWorkCanvas`, `createSeededRng`, math/ease/spring/cam2D.
2. `02_g3d_pipeline.js` — Legacy software 3D pipeline (v1/v2 compat).
3. `03_g3d_world.js` — Legacy world primitives.
4. `04a_g3d_scene_fx.js` — Legacy scene FX.
5. `04b_g3d_actors.js` — Legacy 2.5D actors.
6. `04c_cinema_pro.js` — `enhanceProUi` (`ui.safe`, `ui.drawLiquidGlass`, dll.) & `enhanceProFx`.
7. `04d0_studio3d_calibration.js` — **[NEW v3.1]** Single color calibration, `toneMappingExposure` guard, albedo ceiling clamp (`luma <= 0.88`), `studio3D.rng`, `studio3D.debug.exposureReport`, `studio3D.safe`, layer isolation tracker, `studio3D.anim`.
8. `04d1_studio3d_toon.js` — **[NEW v3.1]** `studio3D.mat.toon`, `studio3D.addOutline` (merged `smoothNormal` + screen-space constant px), `studio3D.enableSceneOutlines`, `disposeOutlines`, `studio3D.addEdgeLines` (screen-space thick edge shader), `studio3D.addBlobShadow`, `studio3D.geo.{roundedBox,capsule,bean,monsteraLeaf}`, `studio3D.post.preset`.
9. `04d2_studio3d_textures.js` — **[NEW v3.1]** `studio3D.tex` (7 procedural story textures + `preload`/`dispose`) + `studio3D.addCutawayBlock` + `studio3D.kit` (5 diorama builders).
10. `04d3_studio3d_actors.js` — **[NEW v3.1]** `studio3D.actor` (`addChibiHuman`, `addCat`, `addQuadruped`, `addSeaCreature`) + curved 512px face rig patch + 9 moods + deterministic blink/viseme/tears + world-aware anchors + `snapClaw` & CCD IK-lite `aimAntenna`.
11. `04d4_studio3d_camera.js` — **[NEW v3.1]** `studio3D.projectToScreen`, `studio3D.worldToScreenRect`, `cam3D.{shotPreset,sequence,evalCamChain,shake,follow,attachPovProp}`.
12. `04d_studio3d_three.js` — Three.js renderer singleton, calibrated PMREM, calibrated lighting presets, rebuilt `addPlant3D`, wiring all `studio3D` v3.1 APIs & `studio3D.toon` alias.
13. `04e_optical_glass_shader.js` — Hardened bloom (`threshold >= 0.88`, `strength <= 0.35`), world-layer-only `fx.grade`/`fx.shader.postFx`, non-glare `fx.glass`.
14. `04f_pro2d_rig_world_swarm.js` — `rig2D`, `world2D`, `swarm`, `drawViralCaptions` (+ `toon_stroke`, `toon_stroke_yellow`).
15. `04g_remotion_core.js` — `rm` engine + Kinetic Mograph Master (`rm.EZ`, `rm.add`, `rm.evalCamChain`, fixed `rm.transitionSeries` with `ctx` & anti-black-flash crossfade, `rm.measureTextWidth`, `rm.drawKineticRow`, `rm.drawTile`, `rm.drawWaveform`).
16. `04h_comic_hud.js` — **[NEW v3.1]** Pure 2D `ui.comic.*` HUD kit (9 helpers, path icons, safe-area clamp, zero additive/filter).
17. `05_studio_2d_entry.js` — Frame execution, layer isolation enforcement, `StudioEngine` entry point.

---

## 3. Legacy Public API Surface to Preserve
- **Templates**: `StudioTemplates.kt` (v1.1), `StudioTemplatesV21.kt` (v2.1), `StudioTemplatesV30.kt` (v3.0 — 5 templates + new v3.1 Showcase & hidden Smoke Test).
- **Prompts**: `MasterPromptV21.kt` (delegates to `MasterPromptV30`), `MasterPromptV30.kt` (updated to v3.1.0 contract, synced with `app/src/main/assets/docs/skill.md`).
- **Engine APIs**: `g3d.*`, `d3.*`, `rig2D.*`, `world2D.*`, `fx.*`, `ui.*`, `cam.*`, `rm.*`, `studio3D.createScene`, `studio3D.mat.*` (16 PBR presets + new `toon`), `cam3D.{splineDolly,orbit,pan,tilt,focusOn,shake,handheld,autoFrame,dof}`.
- **Bugfixes in v3.0 Remotion Core**:
  - `makeSceneContext()` in `04g_remotion_core.js` omitted `ctx: targetCtx` (fixed so `rm.transitionSeries` callbacks destructuring `{ ctx }` work).
  - `05_studio_2d_entry.js:844` omitted `fx` arg to `makeRemotionApi(...)` (fixed).
  - Flexible argument normalization for `rm.drawKineticText`, `rm.drawOrganicBlob`, `rm.evolvePath` so v3.0 templates render cleanly.

---

## 4. Key Architectural Decisions
1. **Single Color Pipeline & Layer Isolation**: Tone mapping & sRGB happen strictly inside Three.js renderer. 2D compositor copies pixels `source-over`. `__studioLayerState` tracks `bg -> world3d -> hud -> captions` and logs `[studio3D:E201]` + skips destructive post-FX if invoked after HUD.
2. **Merged Smooth Normal Inverted-Hull Outlines**: Cube/bevel edges split vertex normals in Three.js, causing outline corner gaps. We build a deterministic spatial-hash merged `smoothNormal` attribute (`1e-4` quantization) on a dedicated outline geometry so corners stay 100% sealed, extruded in clip space by `widthPx / resolution * 2.0 * clip.w` for constant pixel thickness across zoom & aspect ratios.
3. **Thick Screen-Space Edge Lines without `LineSegments2`**: Since r149 bundle has no `LineSegments2`, `addEdgeLines` expands `THREE.EdgesGeometry` pairs into camera-facing quad ribbons in a custom `ShaderMaterial` for true constant-pixel thickness on WebGL1/WebGL2.
4. **Curved Face Canvas Patch + Quantized Redraw Cache**: Actors attach a slightly offset curved sphere/cylinder face patch (`MeshBasicMaterial`, `toneMapped:false`, `depthWrite:false`, `polygonOffset`, `userData.noOutline=true`) backed by a 512×512 `makeCanvas` redrawn only when quantized state key `(mood, blinkBucket, mouthOpenBucket, viseme, lookBucket, tearBucket, blushBucket)` changes.
5. **Additive Overlapping Camera Physics (`evalCamChain`)**: Supports 65%–84% overlapping keyframe deltas via Alight Motion cubic-bezier curves (`rm.EZ`) so camera motion maintains continuous non-zero velocity between beats without PowerPoint-style dead stops.

---

## 5. Risks & Mitigations
- **Risk 1: `THREE.REVISION = 149` missing r152+ APIs** → Mitigated via explicit r149 shims (`applyColorTexEncoding`, per-material `envMapIntensity`, `ACESFilmic`/`NoToneMapping`, custom quad-ribbon `addEdgeLines`).
- **Risk 2: Android WebView software GPU / budget devices** → Mitigated by `makeCanvas` (Worker/OffscreenCanvas-safe), texture LRU cache + `dispose()`, 512px face canvas with quantized dirty flag, <= 250 draw calls/frame, and `low|medium|high` quality tiers.
- **Risk 3: Breaking v3.0/v2.1 templates** → Mitigated by preserving all legacy signatures, shimming `fx.grade` safely, and testing legacy templates in Node + JUnit.
- **Risk 4: No headless Chromium / Android Emulator in sandbox** → Mitigated by comprehensive Node.js Three.js r149 + engine test suite, full Gradle APK + JUnit verification, port 3000 preview server, and transparent manual device checklist.
