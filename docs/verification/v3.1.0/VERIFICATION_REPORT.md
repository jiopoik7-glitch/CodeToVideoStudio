# Verification Report — CodeToVideoStudio v3.1.0 ("Toon Cinema Pro")

- **Version**: `3.1.0` (`versionCode = 31`, `versionName = "3.1.0"`)
- **Branch**: `feature/v3.1.0-toon-cinema`
- **Engine Bundle**: `app/src/main/assets/web/studio-engine.js` (578,265 bytes / 564.7 KB, assembled from 17 deterministic modular parts)
- **Bundled Three.js**: `app/src/main/assets/libs/three.min.js` (`THREE.REVISION === "149"`, 100% offline)
- **Built Android APK**: `app/build/outputs/apk/debug/app-debug.apk` (14,006,480 bytes / 13.36 MiB; mirrored to `.build-outputs/app-debug.apk`)

---

## 1. Automated Verification Summary

| Suite / Tool | Command | Result | Details |
|---|---|---|---|
| Engine Build & Syntax Check | `python3 scripts/build_studio_engine.py && node --check app/src/main/assets/web/studio-engine.js` | **PASS** | 17 parts → 564.7 KB, zero syntax errors |
| Node.js v3.1 Unit, Integration & Static Guards | `node --test tests/engine_v31.test.mjs` | **PASS (12/12)** | 4.52 s; 0 fail, 0 skip (real Three.js r149 execution across all 7 templates & all v3.1 APIs) |
| Android Gradle Build + JUnit | `./gradlew clean assembleDebug testDebugUnitTest --no-daemon` | **PASS (9/9 JUnit + APK)** | `BUILD SUCCESSFUL in 59s`; APK built & signed (`versionCode=31`, `versionName="3.1.0"`) |
| Python Tools Syntax Check | `python3 -m py_compile scripts/build_studio_engine.py scripts/qa_and_audio_tools.py scripts/serve_web_preview.py` | **PASS** | All 3 scripts compile cleanly |
| `qa_and_audio_tools.py` + `ffmpeg` E2E | `audio` / `sheet` / `metrics --fps 10 --center 0.5` | **PASS** | Generated MP3 + `wave.json` (60 frames @ 30 fps), 4×1 contact sheet PNG, full + center-50% motion metrics |

---

## 2. Node.js Test Suite Breakdown (`tests/engine_v31.test.mjs` — 12/12 PASS)

1. **`createSeededRng` determinism & seed isolation** — bit-identical sequences for identical seeds, distinct sequences across seeds.
2. **`computeMergedSmoothNormals` gapless outline normals** — cube corner split vertices merge to identical smooth normals (`Float32Array`) so inverted-hull outlines never crack at 90° edges.
3. **`projectToScreenHelper` & `cam3D.shotPreset` portrait 9:16 `fovEff` + behind-camera culling** — center world point projects to `(540, 960)`, behind-camera point returns `{ behind: true, visible: false }`, and 9:16 portrait distance pulls back `> 1.4x` vs 16:9 landscape for the same target radius.
4. **`rm.evalCamChain` additive overlapping camera physics** — continuous velocity (`speed > 0.5`) across a 68% overlapping relay move; non-overlapping dead gap drops to `speed === 0`.
5. **`rm.transitionSeries` `ctx` injection & anti-black-flash crossfade** — scene callbacks receive valid `ctx`, outgoing Scene A stays opaque (`globalAlpha === 1`), incoming Scene B smoothly fades over A.
6. **`studio3D.debug.exposureReport` & `studio3D.safe.calibrateFromReport`** — exact `clipPct = 25%`, `nearWhitePct = 50%`, `meanLuma`, `satMean`; deterministic auto-exposure guard reduces `exposure` and `envIntensity` within bounded `<= 3` iterations (`adjusted === true`).
7. **Strict Layer Isolation (`[studio3D:E201]`)** — calling `fx.grade(ctx, ...)` after `ui.comic.drawBadgeHeader` triggers coded `[studio3D:E201]` error and blocks destructive post-FX over HUD.
8. **Idempotent `addLightingPreset`, r149 sRGB textures, `wireMesh` cutout & 3D Monstera** — 3× preset calls keep exactly 3 preset lights; all 7 procedural story textures use `THREE.sRGBEncoding` (with `wireMesh.alphaMap` using `THREE.LinearEncoding`); texture cache stays inside `96 MB` budget; `kit.wireCage` uses opaque `alphaTest: 0.5` + `DoubleSide`; `addPlant3D` builds `>= 18` meshes with **0** `ConeGeometry` proxies.
9. **Actor world anchor determinism & shrimp IK antenna** — `cat.anchors.headTop` and `shrimp.anchors.antennaTip` are bit-for-bit identical across scrub (`t=4.0 → 8.0 → 4.0`); CCD IK-lite `aimAntenna` converges toward target `+X`.
10. **Full Template Execution (all 7 `StudioTemplatesV30.kt` templates)** — `TOON_3D_STORY_SHOWCASE` (all 5 story beats: frames `30, 120, 225, 315, 415`), `V31_API_SMOKE_TEST` (verified 2nd-pass POV `clearDepth() > 0`), `BOTANICAL_NATURE_3D`, `REMOTION_KINETIC_MGA`, `PIXAR_DIORAMA_PBR_3D`, `LIQUID_GLASS_COLOR_GRADE`, and `LONG_FORM_90S_EXPLAINER` all execute cleanly with **0 runtime errors** and **0 `[studio3D:E201]` violations**.
11. **Static Guards** — zero `Math.random()`, `Date.now()`, `performance.now()`, or `document.createElement('canvas')` across all 7 v3.1 engine modules; `toneMappingExposure =` mutated exclusively in `04d0_studio3d_calibration.js`; `04h_comic_hud.js` has zero `ctx.filter` and zero additive/screen/overlay composite operations.
12. **Docs-Drift Guard** — all 29 v3.1 public API tokens verified simultaneously present in `studio-engine.js`, `app/src/main/assets/docs/skill.md`, and `MasterPromptV30.kt`.

---

## 3. Android JUnit Suite Breakdown (`CinemaEngineV21Test` — 9/9 PASS)

- `studioProject_effectiveOverridesAndTrueFullHdRenderDimensionsWork` — PASS
- `smartErrorDebugger_producesIndonesianExplanationAndSnippet` — PASS
- `sfxCatalog_containsAtLeast100SfxAnd15AmbienceBeds` — PASS
- `showcaseTemplatesV30_V21_V11_andMasterPromptV30ContainRequiredBlocks` — PASS (validates `schemaVersion = 31` parsing, all 6 public templates + `DEV_TEMPLATES`, and v3.1 `MasterPromptV30`)
- `universalMetadataParser_parsesObjectMapPropsScenesAndAutoInfersFromCode` — PASS
- `srtSubtitleParser_parsesStandardSrtAndQuickLinesAndRoundTrips` — PASS
- `proceduralWaveform_computesNormalizedBarsUpTo180Seconds` — PASS
- `flexibleDurationParser_supportsSecondsAndMmSsAndClampsTo180` — PASS
- `adaptivePreviewDimensions_scalesEvenlyAndPreservesAspectRatio` — PASS

---

## 4. Exposure Calibration (BEFORE v3.0.0 vs AFTER v3.1.0)

Measured via exact Three.js r149 shader math (documented in `docs/audit_v3.1.md`):

| Target Element | v3.0.0 (BEFORE) | v3.1.0 (AFTER) | Fix Root Cause |
|---|---|---|---|
| Monstera Leaf (`#38A169`, 3D pass) | RGB `[0.920, 0.977, 0.959]`, `luma = 0.964` | RGB `[0.265, 0.818, 0.597]`, `luma = 0.684` | Fixed r149 double-gamma (`applyColorTexEncoding`), calibrated PMREM + `envMapIntensity = 0.45`, `exposure = 0.96`, albedo ceiling `<= 0.88` |
| Monstera Leaf + `fx.grade("botanical_rich")` | RGB `[1.000, 1.000, 1.000]`, `luma = 1.000` (clipped white) | Preserved midtone green, `clipPct < 1%` | Re-calibrated grade exposure/halation (`threshold >= 0.88`) + world-only application |
| Bottom HUD Card / Badge | Body `luma = 0.986`, rim `luma = 1.000` (contrast `~1.03:1`) | Pure isolated 2D vector HUD (`source-over`, untouched by 3D/bloom/grade) | Strict Layer Isolation `[BG] -> [3D + world grade] -> [HUD 2D] -> [Captions]` + `[studio3D:E201]` runtime guard |

---

## 5. `qa_and_audio_tools.py` Recorded Output

Verified end-to-end with `ffmpeg` in pure-stdlib mode (no external `numpy`/`PIL` dependency required):
- `audio`: `Saved /tmp/qa_test/out.mp3 & /tmp/qa_test/wave.json (60 frames @ 30 fps)`
- `sheet`: `Saved contact sheet: /tmp/qa_test/sheet.png (2.0 fps, 4x1)`
- `metrics --fps 10 --center 0.5`:
  `FULL FRAME: mean_diff=1.045, near_static=0.00%, mean_jerk=0.223 | CENTER (50%x50%): mean_diff=0.008, near_static=100.00%, mean_jerk=0.002`

---

## 6. Environment Limitations & Manual Visual Verification Checklist (Honest Reporting)

### Sandbox Limitations
- This container environment does **not** have Chromium/Chrome, `playwright-cli`, Android Emulator, or Python `numpy`/`PIL` installed.
- Therefore, **no live GPU/WebGL2 pixel screenshots or MP4 screen recordings were rendered inside this sandbox**, and none are fabricated.

### Manual Visual Verification Checklist (Run on Android Device or Desktop Browser)
1. **Desktop WebGL2 Preview (Port 3000)**:
   - Run `python3 scripts/serve_web_preview.py` and open `http://localhost:3000` in Chrome/Edge.
   - Select **`Toon 3D Story Showcase (v3.1)`** (9:16 portrait): verify all 5 beats (aquarium cutaway with animated sand caustics + shrimp IK antenna + snapping claw, warm living room with 3D fenestrated Monstera + sleeping calico cat + crisp 2D comic badge/speech bubble, alert zoom + floating `!`, comparison meter + `toon_stroke` subtitles, outro stamp) render with crisp black ink outlines, zero white glare, and zero hazy HUD.
   - Select **`Botanical/Nature 3D Story`**: confirm lush non-clipped Monstera fenestrated leaves, visible terracotta lathe pot, and crisp legible bottom HUD card.
2. **Android Device APK Test**:
   - Install `app/build/outputs/apk/debug/app-debug.apk` via `adb install -r app/build/outputs/apk/debug/app-debug.apk`.
   - Open template picker → verify **`Toon 3D Story Showcase`** appears and plays smoothly without WebGL errors.
   - Export a 15s 9:16 MP4 and inspect with:
     - `python3 scripts/qa_and_audio_tools.py sheet export.mp4 sheet.png --fps 1.0 --cols 5`
     - `python3 scripts/qa_and_audio_tools.py metrics export.mp4 --fps 10 --center 0.5`
   - Verify no overexposed frames, crisp outlines across zoom levels, and smooth non-dead-stop camera transitions.
