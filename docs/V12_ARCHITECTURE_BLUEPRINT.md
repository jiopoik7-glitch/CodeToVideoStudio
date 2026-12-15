# CodeToVideo Studio v12.0.0 ("Aether Cinema Edition") — Architecture Blueprint & Forensic Audit

- **Document Role:** Authoritative Phase 0 Forensic Repository Audit & Cross-Phase Architecture Lock
- **Upgrade Scope:** `v11.5.0` (`versionCode = 115`, `schemaVersion = 115`) → `v12.0.0` (`versionCode = 120`, `schemaVersion = 120`, *"Aether Cinema Edition"*)
- **Platform Target:** Android Application ONLY (`app.codetovideo.studio`, Kotlin, Jetpack Compose, Android WebView, WebGL2, Three.js r170+ offline, Canvas 2D, Android `MediaCodec`, Android SAF, GitHub Actions APK pipeline)
- **Out of Scope:** `desktop/` Electron/Node workspace (untouched throughout v12.0.0)
- **Target Mobile GPUs:** Qualcomm Adreno & ARM Mali (plus graceful software-GPU / SwiftShader fallback)
- **Architecture Invariants:** 100% Offline-First at runtime · 100% deterministic frame evaluation (`f(frame, seed, props, overrides, audio)`) · Backward compatibility with `schemaVersion 1..115` · Zero stubs · Zero runtime CDN dependencies

---

## 0. Baseline Repository Health Snapshot (Measured Read-Only)

All baseline verification gates on `v11.5.0` were executed read-only prior to authoring this blueprint:

| Verification Gate | Command | Result | Key Metrics |
|---|---|---|---|
| Engine Bundle Integrity | `python3 scripts/build_studio_engine.py --check` | **PASS** | `1,255,767` bytes, `30` parts, SHA-256 `aa7c95c097debf55cac79b3632d543575e710505b8c3a47cea37dad5d0c1765d` |
| Contract & Docs Parity | `python3 scripts/verify_contract_and_docs.py` | **PASS** | `13` v11 namespaces (`29` 3D+HUD methods), `4` editorial2D namespaces (`10` methods), SHA-256 synced, `0` hallucinations |
| Node Runtime Test Suite | `node --test tests/*.test.mjs` | **PASS** | `67/67` tests passed, `0` failed, `0` skipped (`21.26s`) |
| Container Toolchain | `node -v`, `python3 --version`, `java -version` | **READY** | Node `v22.24.0`, Python `3.11.2`, OpenJDK `21.0.13.1` (CI uses Temurin JDK 17) |
| Git Metadata | `.git` directory presence | **ABSENT** | Workspace snapshot has no `.git` directory (consistent with `V11_5_EXECUTION_HANDOFF.md`) |
| Android Emulator / ADB | Execution environment constraint | **UNAVAILABLE** | Cloud build environment has no emulator/ADB; verification relies on JVM unit/Robolectric tests, Node tests, Python contract checks, and Gradle APK assembly |

---

## 1. Complete Repository Overview

### 1.1 Actual Root Directory Structure

```text
/
├── .github/workflows/
│   ├── android-apk.yml          # Active Android CI/APK build workflow (11 steps)
│   └── build-windows.yml        # Desktop workflow (OUT OF SCOPE for v12 Android upgrade)
├── app/                         # Single Android application module (:app)
│   ├── build.gradle.kts         # AGP 9.1.1, Kotlin 2.4.21, compileSdk 36, minSdk 29
│   ├── proguard-rules.pro       # R8 keep rules for WebView/bridge/core/security/net
│   └── src/
│       ├── main/
│       │   ├── AndroidManifest.xml
│       │   ├── assets/
│       │   │   ├── docs/        # Mirrored runtime-api-contract.json & skill.md (SHA-256 enforced)
│       │   │   ├── fonts/       # 4 offline TTFs (207 KB): inter, jetbrains_mono, playfair_display, plus_jakarta_sans
│       │   │   ├── libs/        # 10 offline JS libraries (2.21 MB total)
│       │   │   ├── sfx/         # 24 offline WAV SFX assets (2.19 MB total)
│       │   │   └── web/         # index.html, studio.css, studio.js, studio-engine.js (bundled)
│       │   ├── java/app/codetovideo/studio/   # 59 Kotlin source files across 6 packages
│       │   └── res/             # Adaptive launcher icons, 4 mirrored TTF fonts, values/
│       └── test/java/app/codetovideo/studio/  # 26 JVM unit test files (12 root + 14 security/)
├── desktop/                     # Desktop app (OUT OF SCOPE — do not modify)
├── docs/
│   ├── MIGRATION_v3.1.md
│   ├── audit_v3.1.md
│   └── V12_ARCHITECTURE_BLUEPRINT.md          # THIS DOCUMENT (only Phase 0 creation)
├── gradle/
│   ├── libs.versions.toml       # Version catalog (not yet wired to all deps in app/build.gradle.kts)
│   └── wrapper/gradle-wrapper.properties      # Gradle 9.3.1
├── scripts/
│   ├── build_studio_engine.py   # Concatenates 30 worker_parts/*.js -> assets/web/studio-engine.js
│   ├── vendor_offline_libs.py   # Offline vendor downloader/verifier
│   ├── verify_contract_and_docs.py            # Enforces contract/engine/SKILL.md parity
│   ├── build_core_sfx.py / fetch_real_sfx.py / qa_and_audio_tools.py / serve_web_preview.py
│   └── worker_parts/            # 30 modular JS engine parts (01..05)
├── tests/                       # 11 Node test suites (*.test.mjs, 67 tests)
├── build.gradle.kts             # Root Gradle plugin declarations
├── settings.gradle.kts          # rootProject.name = "CodeToVideoStudio", includes :app
├── gradle.properties            # JVM args, AndroidX, nonTransitiveRClass
├── package.json                 # Node test runner metadata
├── runtime-api-contract.json    # Authoritative v11.5.0 API contract (737 lines)
├── SKILL.md                     # Authoritative v11.5.0 Engine Skill (841 lines)
├── metadata.json                # AI Studio platform metadata
├── CHANGELOG.md / README.md / V11_5_EXECUTION_HANDOFF.md
```

### 1.2 Offline Runtime Asset Inventory (`app/src/main/assets/`)

| Directory | Files | Total Size | Notes |
|---|---|---|---|
| `assets/libs/` | `three.min.js` (608 KB, **r149**), `three-loaders.min.js` (35 KB, custom r149 RGBELoader/GLTFLoader + Lottie), `p5.min.js` (1.03 MB, v1.9.4), `sucrase.min.js` (206 KB, v3.35.0), `react-dom.production.min.js` (131 KB, v18.3.1), `react.production.min.js` (10.7 KB, v18.3.1), `remotion_shim.js` (81 KB), `gsap.min.js` (72 KB, v3.12.5), `tailwind-offline.js` (17 KB), `time_virtualizer.js` (12 KB) | `2,209,278` bytes (`2.11 MiB`) | All served from `https://appassets.androidplatform.net/libs/` |
| `assets/web/` | `index.html`, `studio.css`, `studio.js` (469 lines), `studio-engine.js` (`1,255,767` bytes, built from 30 `scripts/worker_parts/*.js`) | `~1.28 MiB` | `studio-engine.js` is byte-verified against `scripts/worker_parts/` in CI |
| `assets/sfx/` | 24 WAV files (`air_whoosh.wav` .. `wood_tap.wav`) | `2,193,708` bytes (`2.09 MiB`) | Loaded by `ProceduralAudioEngine` / `SfxCatalog` |
| `assets/fonts/` | `inter.ttf`, `jetbrains_mono.ttf`, `playfair_display.ttf`, `plus_jakarta_sans.ttf` | `207,108` bytes (`202 KiB`) | Mirrored in `res/font/` for Jetpack Compose |
| `assets/docs/` | `runtime-api-contract.json`, `skill.md` | `~68 KiB` | SHA-256 parity enforced against root `runtime-api-contract.json` & `SKILL.md` |

---

## 2. Repository Responsibility Matrix & API Inventory

### 2.1 Subsystem Responsibility Matrix (Actual Files + Planned v12 New Files)

| Subsystem | Actual Repository Path | Main Responsibility | Public Interface / Entry Points | Dependencies | Threading & Lifecycle | v12 Migration Impact |
|---|---|---|---|---|---|---|
| **App Entry & Activity** | `app/src/main/java/app/codetovideo/studio/MainActivity.kt` | Edge-to-edge Activity host, owns `WebCanvasRuntime`, `RenderController`, `SyncedPreviewPlayer`, `StudioViewModel` | `onCreate()`, `onPause()`, `onResume()`, `onDestroy()` | Compose, `StudioApp`, `WebCanvasRuntime`, `RenderController` | Main thread UI; flushes autosave & tears down WebView/audio in lifecycle callbacks | **MODIFIED (Phase 1, 5):** Wire v12 project workspace/vault manager, bridge v120, and 3-mode Compose host |
| **WebView Runtime & Sandbox** | `app/src/main/java/app/codetovideo/studio/render/WebCanvasRuntime.kt` | Owns single air-gapped `WebView` (`https://appassets.androidplatform.net/`), `WebViewAssetLoader`, Calibrated Strict CSP, `WebViewCompat.addWebMessageListener("studioNative")`, `evaluateJavascript` dispatch, preview/export/preflight promises | `attachWebView()`, `requestPreviewFrame()`, `requestExportFrame()`, `runPreFlight()`, `setProjectSession()`, `cancelPending()`, `destroy()`, `runtimeSnapshot: StateFlow` | `BridgeProtocolV2`, `WebViewLifecycleManager`, `MediaAssetRepository`, `VaultCacheManager` | Main thread WebView calls; background `CompletableFuture` completion; single WebView owned by Activity | **MODIFIED (Phase 1, 2, 3):** Add `/project-vault/` asset mount, extend `WebViewSandboxPolicy` for `protocolVersion: 120`, add persistent session lifecycle, `studio.lint()` & live `overrides.json` hot-patch calls |
| **Bridge Protocol** | `app/src/main/java/app/codetovideo/studio/render/BridgeProtocolV2.kt` | Protocol v2 typed channel envelopes, `CompactPreviewDelta` (< 2048 B), `BridgeRequestTracker` | `BridgeChannel`, `BridgeEnvelope`, `CompactPreviewDelta`, `BridgeRequestTracker` | `org.json` | Thread-safe concurrent maps | **MODIFIED (Phase 1):** Add additive `protocolVersion: 120` canonical envelope (`type`, `requestId`, `projectId`, `payload`, typed error codes) while preserving v2 |
| **WebView Lifecycle** | `app/src/main/java/app/codetovideo/studio/render/WebViewLifecycleManager.kt` | 9-state WebView lifecycle FSM + 10-step `onRenderProcessGone` crash recovery | `onWebViewCreated()`, `onPageFinished()`, `onEngineReady()`, `onRenderProcessGone()`, `onGpuContextLost()`, `state: StateFlow` | `BridgeProtocolV2` | Main thread + thread-safe `StateFlow` | **MODIFIED (Phase 1):** Bind `schemaVersion: 120` scene rebuild & cache-epoch recovery on `onRenderProcessGone` and `webglcontextlost` |
| **Export Orchestrator** | `app/src/main/java/app/codetovideo/studio/render/RenderController.kt` | Sequential MP4 export: audio synthesis/AAC → 6-stage Pre-Flight → frame loop (`0..totalFrames-1`) → `MediaCodecSurfaceEncoder` → `GalleryRepository` | `startExport()`, `cancelExport()`, `exportState: StateFlow` | `WebCanvasRuntime`, `MediaCodecSurfaceEncoder`, `ProceduralAudioEngine`, `GalleryRepository` | Dedicated single-thread `ExecutorService` (`ctv-render-export`) | **MODIFIED (Phase 1, 4):** Pipelined frame N+1 render overlap, reusable pixel buffers, v12 `-14 LUFS` mastered audio track integration, deterministic telemetry |
| **Hardware Video Encoder** | `app/src/main/java/app/codetovideo/studio/render/MediaCodecSurfaceEncoder.kt` | Hardware `video/avc` (`MediaCodec`) with `createInputSurface()`, EGL14 + GLES20 RGBA texture upload (`glTexSubImage2D`), `eglPresentationTimeANDROID`, `MediaMuxer` video+AAC interleaving | `start()`, `writeFrame(frameIndex, rgbaBytes)`, `writeAudioSamples()`, `finish()`, `release()` | `android.opengl.EGL14/EGLExt/GLES20`, `MediaCodec`, `MediaMuxer` | Render executor thread (EGL context bound to encoder thread) | **MODIFIED (Phase 1):** Add vertical-flip shader uniform for direct WebGL `readPixels` path, zero-reallocation `ByteBuffer` pool, clean EGL teardown |
| **Audio Analysis & SoA** | `app/src/main/java/app/codetovideo/studio/render/AudioEnvelopeAnalyzer.kt` | Decodes user VO/BGM via `MediaExtractor`/`MediaCodec` into deterministic SoA v2 per-frame envelopes (`vo.*`, `bgm.*`, `energy`) | `analyzeToSoaV2()`, `analyzeVo()`, `analyzeBgm()` | `MediaExtractor`, `MediaCodec` | `Dispatchers.IO` | **MODIFIED (Phase 4):** Expose PCM frames for forced alignment & loudness analysis while preserving SoA v2 schema |
| **Streaming Audio Mixer** | `app/src/main/java/app/codetovideo/studio/render/StreamingAudioMixer.kt` | Memory-bounded (< 8 MiB) 44.1 kHz stereo 4096-frame chunk mixer with Schroeder reverb, sidechain ducking, tanh soft limiter | `mixAndStream()` | `ProceduralAudioEngine`, `AudioEnvelopeAnalyzer` | Export executor / IO | **MODIFIED (Phase 4):** Add ITU-R BS.1770-4 / EBU R128 integrated `-14 LUFS` loudness normalizer + 4x oversampled true-peak (`-1.0 dBTP`) brickwall limiter |
| **Procedural Audio & Preview** | `app/src/main/java/app/codetovideo/studio/render/ProceduralAudioEngine.kt`, `SyncedPreviewPlayer.kt`, `SfxCatalog.kt`, `CustomSfxRepository.kt`, `AudioAuditionPlayer.kt` | Procedural BGM beds, 24 bundled SFX mixing, AAC encoding, synced AudioTrack preview playback | `synthesizeAndEncode()`, `prepareSyncedPreview()`, `seekToFrame()` | `StreamingAudioMixer`, `assets/sfx/` | IO / dedicated AudioTrack playback thread | **MODIFIED (Phase 4):** Support Audio-First master timeline, multi-track VO/BGM/SFX cues, loudness-matched preview & export |
| **Project Model & Parser** | `app/src/main/java/app/codetovideo/studio/core/StudioProject.kt`, `ProjectRepository.kt`, `ProjectMetadataParser.kt` | Single-file `StudioProject` JSON persistence (`filesDir/projects/`), `/*<studio-meta>*/` parser, `ScriptHealthValidator`, `ScriptAutoSanitizer` | `loadOrCreate()`, `save()`, `loadById()`, `parseMetadata()`, `validateScriptHealth()` | `AssetLock`, `org.json` | IO thread (`AutosaveCoordinator`) | **MODIFIED (Phase 1, 3):** Add `schemaVersion = 120` support, modular directory project layout (`project.json`, `lookdev.js`, `overrides.json`, `scenes/*.js`, `assets/manifest.json`), full backward compatibility for v1..v115 JSON projects |
| **Templates** | `app/src/main/java/app/codetovideo/studio/core/StudioTemplates*.kt` (`V21`, `V30`, `V60`, `V90`, `V115`) | Bundled runnable template gallery across versions (v11.5 has 5 Golden templates) | `StudioTemplatesV115.GOLDEN_01..05` | `StudioProject` | Pure immutable strings | **PRESERVED + NEW (Phase 6):** Keep all v2.1..v11.5 templates intact; add `StudioTemplatesV12.kt` (5 v12 Golden Examples) |
| **Local Media & Cutout** | `app/src/main/java/app/codetovideo/studio/storage/MediaAssetRepository.kt`, `SmartProductMediaTools.kt`, `ImportQuarantineManager.kt`, `GalleryRepository.kt` | SAF media import (`filesDir/media_assets`, 12 MB cap), border-seeded BFS flood-fill cutout, quarantine inspection, MediaStore MP4 gallery | `importFromUri()`, `removeBackgroundFloodFill()`, `inspectQuarantine()`, `saveMp4ToGallery()` | `AssetPayloadValidator`, `SvgSanitizer`, `ContentResolver` | `Dispatchers.IO` | **MODIFIED (Phase 2):** Upgrade into project-scoped local Asset Vault (`assets/manifest.json`), add GLB/video/audio SAF import & validation, add enhanced on-device cutout pipeline |
| **Online Vault & Security** | `app/src/main/java/app/codetovideo/studio/net/*`, `security/*` | Optional Hybrid Online Vault (`cacheDir/online_vault`, 300 MB LRU), SSRF/allowlist, magic-byte/malware validator, SVG/Lottie sanitizer, `ScriptSecurityScanner`, `SecureKeyVault` | `PreFlightResolver`, `VaultCacheManager`, `AssetPayloadValidator`, `ScriptSecurityScanner`, `NetworkModeManager` | `OkHttp`, Android Keystore | `Dispatchers.IO` | **MODIFIED (Phase 2, 3):** Extend `AssetPayloadValidator` for local WAV/MP3/MP4/GLB vault imports; ensure offline kill-switch stays default-safe and zero-egress during render |
| **AI Director & Prompting** | `app/src/main/java/app/codetovideo/studio/ai/AiVideoDirector.kt`, `CapabilityManifest.kt`, `PromptComposer.kt`, `MasterPromptV50.kt` | BYOK Gemini/OpenRouter 7-stage pipeline, contract-driven `CapabilityManifest`, 8-tier token-budgeted `PromptComposer`, targeted repair | `generateNew()`, `reviseExisting()`, `repairTargeted()`, `validateScriptCapabilities()` | `SecureAssetDownloader`, `SecureKeyVault`, `assets/docs/runtime-api-contract.json` | `Dispatchers.IO` | **MODIFIED (Phase 3, 6):** Emit `schemaVersion: 120` persistent/modular scenes, integrate `studio.lint()` feedback loop, update manifest to v12.0.0 (`threeRevision: "172"`) |
| **Compose UI & Theme** | `app/src/main/java/app/codetovideo/studio/ui/StudioApp.kt` (3,886 lines), `StudioProPanels.kt` (2,469 lines), `StudioViewModel.kt`, `AiCreatorScreen.kt`, `CodeEditorWithDiagnostics.kt`, `SecurityCenterModal.kt`, `SfxStudioModal.kt`, `StudioTelemetryHud.kt`, `theme/Theme.kt` | 5-tab Liquid Glass UI (`Editor`, `Render`, `Galeri`, `Simpan`, `Hub`), `UndoRedoManager` (30-deep), `AutosaveCoordinator`, `StudioTelemetrySnapshot`, translucent `Modifier.liquidGlass()` (no `RenderEffect` yet) | `StudioApp()`, `StudioViewModel`, `StudioTheme`, `Modifier.liquidGlass()` | Compose 1.8.3, M3 1.3.2, `Lifecycle` | Main thread Compose + `viewModelScope` | **REFACTORED (Phase 5):** Introduce 3-mode workspace (`Create` / `Direct` / `Code`), real API 31+ `RenderEffect` blur with API 29–30 specular fallback, live `overrides.json` inspector, Audio-First studio & modular scene drawer; decompose `StudioApp.kt` |
| **WebView Bootstrap & Bridge JS** | `app/src/main/assets/web/index.html`, `studio.js`, `studio.css` | Loads offline libs + `studio-engine.js`, captures `window.studioNative` in private IIFE closure, routes preview/export/preflight/session messages | `window.studioRunPreview`, `window.studioRunExportFrame`, `window.studioRunPreFlight`, `window.studioSetProjectSession` | `StudioEngine`, `assets/libs/*` | WebView JS main thread | **MODIFIED (Phase 1, 2, 3):** Add canonical `protocolVersion: 120` dispatcher (`window.studioBridgeV12`), live `overrides.json` apply, modular scene loader, `studio.lint()` bridge |
| **Modular JS Engine** | `scripts/worker_parts/*.js` (30 parts) → `app/src/main/assets/web/studio-engine.js` | Deterministic 2D/3D/Shader/p5/Remotion/HTML engine, GPU governance, 13 `sc.*` namespaces, 4 editorial2D namespaces, 6-stage Pre-Flight | `StudioEngine.init()`, `renderPreviewToCanvas()`, `renderExportFrame()`, `runPreFlight()`, `getStatus()` | `THREE`, `p5`, `Sucrase`, `React`, `RemotionOfflineEngine`, `TimeVirtualizer` | WebView JS main thread | **MODIFIED (Phase 1, 2, 3, 4):** Upgrade to Three.js r170+ + AgX + PMREM IBL + `MeshPhysicalMaterial` + `sc.geo.*` + multi-pass FBO compositor + persistent `schemaVersion: 120` lifecycle + `stage25d.*` + `rig2d.*` + `vault.*` + `sc.model.*` + `studio.lint()` + `audio.words.*` |
| **Build, Contract & CI Scripts** | `scripts/build_studio_engine.py`, `verify_contract_and_docs.py`, `vendor_offline_libs.py`, `.github/workflows/android-apk.yml` | Deterministic JS bundle assembly, SHA-256 contract/doc parity, CI APK pipeline | CLI scripts & GitHub Actions steps | Python 3.11, Node 22, Gradle 9.3.1, JDK 17 | Build/CI time | **MODIFIED (Phase 1, 6):** Update bundle order for new `worker_parts`, pin Three.js r170+ checksum, enforce v12.0.0 contract/docs parity in CI |

#### Planned New Files for v12.0.0 (`PLANNED NEW FILE — NOT YET CREATED`)

| Planned Phase | Planned File Path | Status | Planned Responsibility |
|---|---|---|---|
| Phase 1 | `scripts/worker_parts/04n1_v12_lifecycle_and_bridge.js` | `PLANNED NEW FILE — NOT YET CREATED` | `schemaVersion: 120` persistent `setup(studio)` / `onFrame(state)` engine, `protocolVersion: 120` bridge router, `overrides.json` hot-patcher |
| Phase 1 | `scripts/worker_parts/04n2_v12_cinema_pbr_and_ibl.js` | `PLANNED NEW FILE — NOT YET CREATED` | Three.js r172+ AgX tone mapping, procedural PMREM IBL studio presets, `MeshPhysicalMaterial` presets, `sc.geo.*` procedural cinema geometry, r149→r172 light-intensity compat adapter |
| Phase 1 | `scripts/worker_parts/04n3_v12_fbo_compositor.js` | `PLANNED NEW FILE — NOT YET CREATED` | WebGL2 multi-pass FBO compositor (bloom, color grade, vignette, chromatic aberration, DoF-lite, grain, Bayer dither) with capability-gated `HalfFloatType` → `UnsignedByteType` LDR fallback |
| Phase 1 | `app/src/main/java/app/codetovideo/studio/render/BridgeProtocolV12.kt` | `PLANNED NEW FILE — NOT YET CREATED` | Canonical `protocolVersion = 120` typed Kotlin request/response/event/error envelope & validator |
| Phase 2 | `scripts/worker_parts/04n4_v12_stage25d_and_rig2d.js` | `PLANNED NEW FILE — NOT YET CREATED` | `stage25d.*` multi-plane parallax + atmospheric depth + camera projection, `rig2d.*` hierarchical 2D bone/FK/IK rigging |
| Phase 2 | `scripts/worker_parts/04n5_v12_vault_and_glb_model.js` | `PLANNED NEW FILE — NOT YET CREATED` | `vault.*` offline project-scoped asset accessor, `sc.model.*` GLB/glTF 2.0 loader with normalized bounds, deterministic `AnimationMixer` seek (`setTime`), material overrides, & full disposal |
| Phase 2 | `app/src/main/java/app/codetovideo/studio/storage/ProjectVaultManager.kt` | `PLANNED NEW FILE — NOT YET CREATED` | Project-scoped `assets/manifest.json` + SHA-256 blob store for SAF-imported images, cutouts, GLBs, audio, and video |
| Phase 2 | `app/src/main/java/app/codetovideo/studio/storage/OnDeviceCutoutEngine.kt` | `PLANNED NEW FILE — NOT YET CREATED` | Deterministic on-device subject cutout pipeline (edge-aware multi-cue matting + border-flood fallback; honest capability flags) |
| Phase 3 | `scripts/worker_parts/04n6_v12_modular_and_lint.js` | `PLANNED NEW FILE — NOT YET CREATED` | Modular scene graph runner (`lookdev.js` + `scenes/*.js`), `studio.lint()` static + AST-light contract/determinism/budget analyzer |
| Phase 3 | `app/src/main/java/app/codetovideo/studio/core/ModularProjectRepository.kt` | `PLANNED NEW FILE — NOT YET CREATED` | Reads/writes `project.json`, `lookdev.js`, `overrides.json`, `scenes/*.js`, `assets/manifest.json` atomically alongside legacy single-file projects |
| Phase 3 | `app/src/main/java/app/codetovideo/studio/ai/DirectorDslV12.kt` | `PLANNED NEW FILE — NOT YET CREATED` | Structured AI Director v12 DSL planner, modular scene emitter, and `studio.lint()` repair integration |
| Phase 4 | `app/src/main/java/app/codetovideo/studio/render/LoudnessMasterProcessor.kt` | `PLANNED NEW FILE — NOT YET CREATED` | ITU-R BS.1770-4 K-weighted integrated LUFS meter (`-14.0 LUFS` target) + 4x oversampled `-1.0 dBTP` true-peak brickwall limiter |
| Phase 4 | `app/src/main/java/app/codetovideo/studio/render/ForcedAlignmentEngine.kt` | `PLANNED NEW FILE — NOT YET CREATED` | Deterministic offline transcript-to-audio forced aligner (energy/VAD + syllable-weighted DTW + SRT/VTT/word-JSON importer) emitting `wordTimestamps.json` |
| Phase 4 | `scripts/worker_parts/04n7_v12_word_sync.js` | `PLANNED NEW FILE — NOT YET CREATED` | Deterministic `audio.words.*` lookup API (`at(frame)`, `window()`, `progress()`) & karaoke/kinetic word-sync integration |
| Phase 5 | `app/src/main/java/app/codetovideo/studio/ui/theme/LiquidGlassV12.kt` | `PLANNED NEW FILE — NOT YET CREATED` | API 31+ `RenderEffect.createBlurEffect` (`asComposeRenderEffect()`) frosted glass + API 29–30 translucent specular rim fallback |
| Phase 5 | `app/src/main/java/app/codetovideo/studio/ui/workspace/StudioWorkspaceShell.kt` | `PLANNED NEW FILE — NOT YET CREATED` | 3-mode adaptive workspace (`Create` / `Direct` / `Code`), live `overrides.json` inspector, Audio-First studio panel, modular scene switcher |
| Phase 6 | `app/src/main/java/app/codetovideo/studio/core/StudioTemplatesV12.kt` | `PLANNED NEW FILE — NOT YET CREATED` | 5 verified executable `schemaVersion: 120` Golden Masterpiece Templates synchronized with `SKILL.md` v12 & `runtime-api-contract.json` v12.0.0 |

### 2.2 Existing Runtime API Inventory (`v11.5.0`) & Three.js r170+ Migration Impact

#### A. OmniRouter Execution Modes (All 6 Preserved Untouched for `schemaVersion 1..115`)

| Mode | Detection Rule (`04k_omni_router.js`) | Runtime Path | Backward Compatibility Guarantee |
|---|---|---|---|
| `studio-v6` | Default JS composition | `compileUserBody` → `executeSingleSampleOn` | Preserved intact for `schemaVersion 1..115`; `schemaVersion 120` adds persistent `setup(studio)` / `onFrame(state)` path |
| `remotion-native` | `from 'remotion'` or JSX/TSX | `Sucrase` + `React 18` + `remotion_shim.js` on `#dom-stage` (canonical 1080p) | Preserved intact; offline module allowlist unchanged |
| `html-sandbox` | `<!DOCTYPE html>` or HTML/SVG root | Hardened `iframe` (`sandbox="allow-scripts"`, no `allow-same-origin`) + `TimeVirtualizer` + nonce bridge | Preserved intact |
| `web-creative` | Vanilla Three.js / GSAP / Canvas | `executeWebCreativeOnCanvas` + `TimeVirtualizer` | Preserved; Three.js r172+ global `window.THREE` compatible via color/light compat layer |
| `p5-native` | `function setup()` / `function draw()` | `p5.min.js` v1.9.4 + virtualized frame clock | Preserved intact |
| `glsl-shader` | `void mainImage(out vec4, in vec2)` | Standalone WebGL2 Shadertoy fragment compiler + line mapper | Preserved intact |

#### B. v11.5 `sc.*` Namespaces (13 Namespaces / 29 Methods), Editorial 2D (4 Namespaces / 10 Methods) & Core Legacy APIs

| Namespace | Verified Public Methods | Offline & Deterministic | Three.js r149 → r170+ Impact & Adapter Action |
|---|---|---|---|
| `sc.ik` | `solve2Bone`, `worldToLocalQuaternion` | Yes / Yes | Pure `THREE.Vector3`/`Quaternion` math — zero breaking changes |
| `sc.rig` | `createMannequin`, `createSculptedMannequin`, `lockFootToGround` | Yes / Yes | Uses `LatheGeometry`, `CapsuleGeometry`, `MeshStandardMaterial` — verified compatible in r170+ |
| `sc.scatter` | `distribute` | Yes / Yes | Pure math/PRNG — zero breaking changes |
| `sc.mesh` | `createDrapedSkirt` | Yes / Yes | `BufferGeometry` + `MeshStandardMaterial` — compatible |
| `sc.fx` | `createGlassFractureMaterial`, `createLightShaft` | Yes / Yes | Custom `ShaderMaterial` + `MeshPhysicalMaterial` — check GLSL precision & transmission params |
| `sc.cam` | `applyShot`, `createSplineTrack`, `applySpline` | Yes / Yes | Pure `PerspectiveCamera` + `CatmullRomCurve3` — compatible |
| `sc.post` | `configure`, `getConfig`, plus legacy `preset`, `getActive` | Yes / Yes | Uses `WebGLRenderTarget` (`HalfFloatType` / `UnsignedByteType`) & custom ACES/Bloom shaders — verify `colorSpace` on render targets in r170+; add `agx` option additively in v12 |
| `sc.hud` | `getSafeZone`, `title`, `subtitle` | Yes / Yes | Pure Canvas 2D — zero Three.js impact |
| `sc.ground` | `createHeightfield`, `createStairSurface`, `heightAt`, `normalAt`, `snapObject`, `resolveCameraClearance` | Yes / Yes | `PlaneGeometry` / `Box3` — compatible |
| `sc.mat` | `createProceduralPBR`, `getCacheStats`, `invalidateCache` | Yes / Yes | Already sets `tex.colorSpace = THREE.SRGBColorSpace` (`04m6:804`) — compatible |
| `sc.light` | `createAtmosphereRig` | Yes / Yes | **HIGH IMPACT:** r155+ removed `useLegacyLights`; `PointLight` defaults `decay = 2` and `DirectionalLight`/`HemisphereLight` intensity scaling changed (`π` factor). **Adapter required for `schemaVersion < 120`** |
| `sc.foliage` | `createGroundedMeadow` | Yes / Yes | `InstancedMesh` — compatible |
| `sc.cloth` | `createDeterministicRibbon` | Yes / Yes | `CheckpointedPhysicsSolver` + `BufferGeometry` — compatible |
| `ktype` | `renderBlock` | Yes / Yes | Pure Canvas 2D — zero Three.js impact |
| `layout` | `createGrid`, `drawBlueprintGuides`, `drawSpecimenCaption` | Yes / Yes | Pure Canvas 2D — zero Three.js impact |
| `vec2d` | `drawTrimPath`, `morphPaths`, `drawOrganicInkStroke` | Yes / Yes | Pure Canvas 2D — zero Three.js impact |
| `fx.*` (2D/optical) | `timeline`, `motionBlurPass`, `prismEdge`, `liquidGlassCard`, `glass`, `shader`, `grade`, `gradePresets`, `swarm`, `cinema`, `captions` | Yes / Yes | Preserved intact; `fx.grade` remains strictly upstream of HUD |
| `studio3D` (legacy) | `createScene`, `mat.toon`, `mat.pbr`, `addStagePedestal`, `setCamera`, `cameraRig.orbitHero`, `safe`, `anim`, `debug`, `online.*` | Yes / Yes | **HIGH IMPACT:** (1) `04d1_studio3d_toon.js:111` `onBeforeCompile` patches `#include <dithering_fragment>` and references `vViewPosition`/`normal` — must verify shader chunk validity against r172+ `MeshToonMaterial`. (2) `04d_studio3d_three.js:1468,2159` `PointLight` + `DirectionalLight`/`HemisphereLight` need legacy calibration adapter for `schemaVersion < 120`. (3) `04d0_studio3d_calibration.js` already prefers `outputColorSpace`/`SRGBColorSpace` and falls back to `sRGBEncoding`. |
| `g3d`, `d3`, `ui`, `rm`, `dkv`, `cam`, `cam2D`, `rig2D`, `world2D`, `phys2D`, `phys3D`, `assets`, `online`, `audio.react`, `sfx`, `music` | All v2.1–v11.5 methods | Offline-first (online fails soft) | Preserved intact; `online.*` / `studio3D.online.*` continue to read local `/vault/` only |

### 2.3 Existing Build, Packaging & Release Pipeline

| Configuration Item | Exact Current Value | Source File |
|---|---|---|
| Gradle Wrapper | `9.3.1` | `gradle/wrapper/gradle-wrapper.properties` |
| Android Gradle Plugin (AGP) | `9.1.1` | `build.gradle.kts` |
| Kotlin | `2.4.21` (with `org.jetbrains.kotlin.plugin.compose`) | `build.gradle.kts` |
| `namespace` / `applicationId` | `app.codetovideo.studio` / `app.codetovideo.studio` | `app/build.gradle.kts` |
| `compileSdk` / `targetSdk` / `minSdk` | `36` / `36` / `29` | `app/build.gradle.kts` |
| `versionCode` / `versionName` | `115` / `"11.5.0"` (Target v12: `120` / `"12.0.0"`) | `app/build.gradle.kts`, `ui/theme/Theme.kt` (`AppVersion`) |
| Jetpack Compose / Material 3 | `compose-ui 1.8.3`, `material3 1.3.2`, `activity-compose 1.10.1` | `app/build.gradle.kts` |
| Core AndroidX / Networking | `core-ktx 1.16.0`, `webkit 1.14.0`, `lifecycle 2.9.1`, `okhttp 4.12.0` | `app/build.gradle.kts` |
| Permissions (`AndroidManifest.xml`) | `INTERNET`, `WAKE_LOCK` only; `allowBackup="false"`, `usesCleartextTraffic="false"`, `EnableSafeBrowsing=false` | `app/src/main/AndroidManifest.xml` |
| Signing Configs | `debugConfig` → `${rootDir}/debug.keystore` (**IMMUTABLE — never modify**) | `app/build.gradle.kts` |
| Release Minification | `isMinifyEnabled = true`, `isShrinkResources = true`; keeps `androidx.webkit.**`, `@JavascriptInterface`, `core/security/net.**`, strips `Log.v/d` | `app/build.gradle.kts`, `app/proguard-rules.pro` |
| CI Workflow | `.github/workflows/android-apk.yml`: triggers `main`, PR, `workflow_dispatch`; JDK 17 Temurin, SDK 36, Python 3.11, Node 22 → `build_studio_engine.py --check` → `node --test tests/*.test.mjs` → SHA-256 parity (`runtime-api-contract.json`, `SKILL.md`) → `verify_contract_and_docs.py` → `./gradlew :app:testDebugUnitTest` → `./gradlew :app:assembleDebug` → uploads `app-debug.apk` | `.github/workflows/android-apk.yml` |

**APK Packaging & Size Risk Assessment:**
- Current offline assets in `app/src/main/assets/` total `~5.8 MiB` uncompressed (`libs/` 2.11 MiB + `web/` 1.28 MiB + `sfx/` 2.09 MiB + `fonts/` 0.20 MiB + `docs/` 0.07 MiB).
- Upgrading `three.min.js` from r149 (608 KB) to Three.js r172+ IIFE bundle (`~690–740 KB` minified) + official `GLTFLoader` + `RGBELoader` + `RoomEnvironment` (`~80 KB`) adds **< 220 KB** to the APK.
- **Cutout ML Model Warning:** Bundling a heavy native TFLite/ONNX segmentation model + runtime `.so` per ABI (`arm64-v8a`, `armeabi-v7a`, `x86_64`) can inflate APK size by `15–45 MiB`. Phase 2 must evaluate APK budget carefully and keep default cutout 100% pure-Kotlin/deterministic with optional lightweight segmentation only if within strict APK size caps (`< 25 MiB` total debug APK) and ABI-safe in GitHub Actions.

---

## 3. Forensic Technical Audits

### 3.1 Determinism, Wall-Clock & Network Egress Audit

A full line-level scan across all 30 `scripts/worker_parts/*.js` and `app/src/main/assets/web/*.js` revealed the following exact posture:

| Pattern | Hits (Worker Parts + Web) | Classification | Detailed Audit Finding |
|---|---|---|---|
| `Math.random()` | `0` direct calls in engine | **DETERMINISTIC-SAFE** | `05_studio_2d_entry.js:1586-1591` overrides `Math.random` per frame with `seededRandom(seed, detIdx)` during user script execution and restores it in `finally`. `createIsolatedPrngStream()` provides domain-isolated streams. |
| `Date.now()` / `performance.now()` | `22` / `18` hits | **TELEMETRY / BOOTSTRAP ONLY** | Used exclusively for render timing telemetry (`renderMs`), Pre-Flight duration measurement, and WebView session timestamps — **zero** hits inside frame geometry/pixel evaluation. `time_virtualizer.js` virtualizes `Date.now()` and `performance.now()` for DOM/GSAP/HTML modes. |
| `requestAnimationFrame` / `setTimeout` | `8` / `5` hits | **BOOTSTRAP / UI ONLY** | Used only in `studio.js` bridge ready-handshake/debounce and `05_studio_2d_entry.js:764` (`yieldAnimationFrame` during `init()`). Shadowed/blocked in user script lexical scope (`05_studio_2d_entry.js:1425-1426`). |
| `setInterval` / `import(` | `0` / `0` hits | **CLEAN** | Zero occurrences in engine or web bootstrap. |
| `fetch(` | `8` hits (`4` unique sites before bundling) | **LOCAL ORIGIN ONLY** | `05_studio_2d_entry.js:789,813` (local `/fonts/` & `/media/`), `04k_omni_router.js:886` (local vault SVG/HTML), `04l_hybrid_online_assets.js:190` (local `/vault/`). Blocked at OS level by `WebSettings.blockNetworkLoads = true` + `shouldInterceptRequest` allowlisting only `https://appassets.androidplatform.net/`. |
| `XMLHttpRequest` / `WebSocket` | `2` / `2` hits | **SANDBOX SHADOWING ONLY** | Appear solely as `undefined` parameter shadows in `compileUserBody` (`05_studio_2d_entry.js:1424`) to prevent user script access. |
| `new THREE.*` | `1,398` hits (includes bundled copy) | **MAJOR V11.5 PERF BOTTLENECK** | In v11.5 (`04d_studio3d_three.js`), `studio3D.createScene()` calls `__threeScene.clear()` and executes the user script top-to-bottom on **every single frame**. This causes per-frame object graph churn and GC pressure — the exact structural defect solved by v12 `schemaVersion: 120` persistent `setup(studio)` / `onFrame(state)`. |

### 3.2 Three.js r149 → r170+ Revision Selection & Offline Bundling Strategy

- **Current State:** `app/src/main/assets/libs/three.min.js` is **Three.js r149** (`608 KB`, legacy UMD build exposing `window.THREE`). `app/src/main/assets/libs/three-loaders.min.js` (`35 KB`) is a custom-authored v9.0 subset loader supporting basic `.hdr` (RGBE), basic static `.glb`/`.gltf` (`POSITION`/`NORMAL`/`TEXCOORD_0` + `MeshStandardMaterial`, **no skinning, no animations, no morph targets, no KHR_materials_transmission/clearcoat**), and expression-free `window.StudioLottiePlayer`.
- **Target Revision Pin:** **`three@0.172.0`** (r172, released Jan 2025; satisfies `r170+`, mature WebGL2/AgX/PMREM/`MeshPhysicalMaterial` implementation, pre-WebGPU-default churn). Exact version pinned in `scripts/vendor_offline_libs.py` and `runtime-api-contract.json` (`threeRevision: "172"`).
- **Critical Packaging Finding (Upstream UMD Removal):** Three.js removed the prebuilt global `build/three.min.js` UMD bundle after r150/r160 and ships ESM-only (`build/three.module.js` + `examples/jsm/*`).
  - **Phase 1 Solution:** Bundle `three@0.172.0` core (`three.module.js`) into a deterministic IIFE exposing `window.THREE` (`app/src/main/assets/libs/three.min.js`), and bundle official r172 `GLTFLoader` + `RGBELoader` + `RoomEnvironment` (plus preserved custom `window.StudioLottiePlayer`) into `app/src/main/assets/libs/three-loaders.min.js` with SHA-256 verification. Zero `<script type="module">` CORS/import-map fragility inside offline WebView.
- **Exact r149 → r172 Breaking Changes & Compatibility Adapters:**
  1. **Color Management:** `renderer.outputEncoding` / `THREE.sRGBEncoding` / `tex.encoding` removed in r162+. `04d0_studio3d_calibration.js` already branches on `"outputColorSpace" in renderer` and `"colorSpace" in tex`; add compatibility shim on `THREE` only for legacy user scripts that explicitly reference `THREE.sRGBEncoding` or `THREE.LinearEncoding` (mapped with non-fatal warning in `schemaVersion < 120`).
  2. **Physically-Correct Lighting (`useLegacyLights` removed in r165):** In r155+, `PointLight`/`SpotLight` default `decay = 2` (was `1`), and `DirectionalLight`/`HemisphereLight`/`AmbientLight` removed the `π` attenuation factor. For `schemaVersion < 120`, `studio3D` and `sc.light.createAtmosphereRig` MUST apply a deterministic compatibility adapter (`decay = 1` on legacy `PointLight` unless explicitly specified, calibrated intensity scaling) so existing v1..v115 projects render with matching exposure. `schemaVersion: 120` uses pure physically-based Three.js r172 lighting + `THREE.AgXToneMapping`.
  3. **Tone Mapping:** `THREE.AgXToneMapping` is natively built into Three.js r172+ (added in r160). Phase 1 enables `AgXToneMapping` as the default for `schemaVersion: 120` (`studio3D` & `sc.post`), while keeping `NeutralToneMapping`/`ACESFilmicToneMapping` for `schemaVersion < 120`.
  4. **Custom Shader Patch Audit:** `04d1_studio3d_toon.js:111-142` injects `#include <dithering_fragment>` with `vViewPosition` and `normal` into `MeshToonMaterial.onBeforeCompile`. Must be verified against r172 `MeshToonMaterial` fragment shader chunks in Phase 1 (unit + headless verification).

### 3.3 Mobile GPU (Qualcomm Adreno & ARM Mali) & WebGL2 Capability Audit

| Capability / Risk | Adreno / Mali Behavior | Current v11.5 Handling | Mandatory v12.0 Requirement |
|---|---|---|---|
| **Single WebGL2 Context** | Mobile WebViews evict oldest WebGL contexts when > 4–8 exist; memory pressure spikes with multiple canvases | `WebGLContextArbiter` (`01b_gpu_governance.js`) enforces single active context + `WEBGL_lose_context` | Retain single shared WebGL2 renderer for `studio3D` + v12 persistent engine + FBO compositor |
| **Half-Float Render Targets** | `EXT_color_buffer_float` / `EXT_color_buffer_half_float` absent on older Mali-G52/G72 or software SwiftShader; silent incomplete FBO yields black frames | `04m5_v11_post_hud_preflight.js:308-315` checks extension only (does **not** verify `checkFramebufferStatus` after creating `HalfFloatType` RT!) | Phase 1 FBO compositor MUST probe `EXT_color_buffer_half_float` / `EXT_color_buffer_float`, create probe FBO, verify `gl.checkFramebufferStatus(gl.FRAMEBUFFER) === gl.FRAMEBUFFER_COMPLETE`, and fall back deterministically to `THREE.UnsignedByteType` LDR with telemetry flag `hdrTargetAvailable: false` |
| **Texture Size & Precision** | Mali/Adreno `MAX_TEXTURE_SIZE` varies (`4096`–`16384`); `mediump` fragment floats band on gradients & depth | Procedural PBR capped at `256px`/`512px`; shaders declare `precision highp float;` | Clamp all imported/procedural textures to `min(2048, gl.MAX_TEXTURE_SIZE)`; enforce `precision highp float;` in all custom GLSL passes |
| **Context Loss (`webglcontextlost`)** | Happens on backgrounding, thermal throttling, or WebView renderer OOM | `bumpV11RendererContextEpoch()` invalidates caches (`04m1_v11_runtime_core.js:25`) | Phase 1 persistent lifecycle MUST handle `webglcontextlost` → `CONTEXT_LOST` → `webglcontextrestored` → re-run `setup(studio)` cleanly with current `overrides.json` and report bridge event `runtime.contextRestored` |
| **Per-Frame GPU Allocation** | Creating geometries/textures/materials per frame causes driver stall & OOM on 1080p export | `SceneResourceTracker` tracks & disposes per-frame objects | `schemaVersion: 120` allocates once in `setup(studio)`, mutates transforms/uniforms in `onFrame(state)` (zero per-frame GPU allocation), disposes deterministically on project switch/teardown |

### 3.4 MediaCodec Direct Surface Pipe Feasibility Audit (Honest Engineering Assessment)

> **ARCHITECTURAL REALITY CHECK (Android WebView Process Isolation):**
> Android `WebView` executes Chromium's WebGL2/Skia compositor inside a sandboxed renderer/GPU process. The Android SDK exposes **NO public API** to:
> 1. Bind an Android `MediaCodec.createInputSurface()` (`android.view.Surface`) directly as the default framebuffer of an HTML `<canvas>` WebGL2 context inside `WebView`, OR
> 2. Extract a zero-copy `EGLImage` / `AHardwareBuffer` handle from a `WebView` HTML `<canvas>` into the app process.
>
> Calling `webView.draw(surface.lockHardwareCanvas())` only captures the visible View hierarchy at screen density asynchronously relative to Chromium compositor commits — it is **non-deterministic**, cannot render arbitrary offscreen resolutions (e.g., 1080x1920 or 1920x1080 on a smaller phone viewport), and breaks frame-exact export parity.

**Verified Production Export Architecture (Existing + Phase 1 Hardened Optimization):**
1. **Verified Transport:** WebView WebGL2 / Canvas 2D renders exact `W × H` deterministic frame → binary `ArrayBuffer` sent via `WebViewCompat.addWebMessageListener("studioNative")` (`WebMessageCompat.TYPE_ARRAY_BUFFER`) → `RenderController` passes RGBA bytes to `MediaCodecSurfaceEncoder.writeFrame(frame, rgba)` → `GLES20.glTexSubImage2D` uploads to an EGL texture bound to `MediaCodec.createInputSurface()` → `EGLExt.eglPresentationTimeANDROID(display, windowSurface, ptsNs)` → `eglSwapBuffers` → hardware `video/avc` `MediaCodec` drain → `MediaMuxer` interleaved with AAC audio.
2. **Concrete Phase 1 Optimizations (No Fake Zero-Copy Claims):**
   - **Pure-3D Direct Readback Path:** When a `schemaVersion: 120` frame has no 2D Canvas overlay, read directly from WebGL2 default framebuffer (`gl.readPixels` into a reusable `Uint8Array`, flipping Y in `MediaCodecSurfaceEncoder`'s existing GLES20 quad shader via a `uFlipY` uniform) to eliminate the WebGL→Canvas2D `drawImage` + `getImageData` copy!
   - **Reusable Buffer Pool:** Pre-allocate reusable JS `Uint8Array` / `ArrayBuffer` (or ping-pong pair) and Kotlin direct `ByteBuffer` in `MediaCodecSurfaceEncoder` to eliminate per-frame 8 MiB GC churn at 1080p.
   - **1-Frame Pipelined Overlap:** Request WebView to render frame `N+1` immediately after receiving `ArrayBuffer` for frame `N`, overlapping JS/GPU rendering of `N+1` with `MediaCodecSurfaceEncoder` EGL upload + hardware H.264 encode of `N` (preserving strict deterministic frame ordering and `ptsNs = frame * 1_000_000_000L / fps`).
   - **Honest Capability Reporting:** Bridge telemetry reports `exportTransport: "webview_arraybuffer_to_egl_mediacodec"` (never falsely claiming zero-copy direct surface binding).

---

## 4. Canonical Cross-Phase Contracts (Locked for Phases 1–6)

All six upgrade phases MUST conform to these exact locked contracts. Breaking changes to these schemas require an explicit architectural revision.

### 4.1 Runtime Schema Contract (`schemaVersion: 120` vs `1..115`)

- **Supported Schema Versions:**
  - `1..115`: Legacy per-frame execution model (`studio-v6`, `remotion-native`, `html-sandbox`, `web-creative`, `p5-native`, `glsl-shader`). Runs identically through existing v11.5 execution pipeline with r149→r172 lighting/color compatibility adapter.
  - `120`: **Aether Cinema v12** persistent lifecycle, AgX PBR/IBL pipeline, WebGL2 multi-pass FBO compositor, modular scenes, `overrides.json` hot-patch, `vault.*`, `stage25d.*`, `rig2d.*`, `sc.model.*`, `audio.words.*`, and `studio.lint()`.
- **Schema Resolution Precedence:**
  1. `project.json` top-level `"schemaVersion"` (modular project)
  2. `/*<studio-meta> { "schemaVersion": 120 } </studio-meta>*/` (single-file project)
  3. Default fallback: `115` (legacy single-file behavior — **never silently migrates old scripts into v12 persistent execution**).
- **Additive Rule:** Every v11.5 namespace (`sc.*`, `ktype`, `layout`, `vec2d`, `fx.*`, `audio.react.*`, `ui.*`, `rm.*`, `dkv.*`, `online.*`) remains callable inside both `schemaVersion 1..115` and `schemaVersion: 120`.

### 4.2 Persistent Lifecycle Contract (`schemaVersion: 120`)

In `schemaVersion: 120`, a project initializes its GPU scene graph **once** per session (or context restore / hard code edit) and evaluates each frame **purely and deterministically** from frame index without recreating GPU objects.

#### Script Entry Forms (Both Supported)

```javascript
// Form A: Named hooks (preferred for single-file & modular scene scripts)
function setup(studio) {
  // Allocate meshes, materials, IBL, FBO passes, rigs, GLB models ONCE.
  // Return an immutable/owned state handle (optional).
  return { hero, rig, lightRig };
}

function onFrame(state, ctxState) {
  // Pure deterministic evaluation of frame `state.frame` at `state.t`.
  // Zero GPU allocations; mutate transforms/uniforms/2D overlays only.
}

// Form B: Imperative registration (identical semantics)
studio.setup((s) => { /* ... */ });
studio.onFrame((state) => { /* ... */ });
```

#### Canonical `onFrame(state)` Payload

```json
{
  "schemaVersion": 120,
  "frame": 45,
  "totalFrames": 300,
  "fps": 30,
  "t": 1.5,
  "dt": 0.03333333333333333,
  "duration": 10.0,
  "progress": 0.1505016722408027,
  "width": 1080,
  "height": 1920,
  "scale": 1.0,
  "seed": 12001,
  "isExport": false,
  "qualityProfile": "REFERENCE",
  "props": {},
  "overrides": {},
  "scene": { "id": "act1_intro", "index": 0, "localFrame": 45, "localT": 1.5, "localProgress": 0.375 },
  "audio": { "vo": {}, "bgm": {}, "energy": 0.42, "beatPump": 0.61 },
  "words": { "active": null, "index": -1, "progress": 0.0 }
}
```

#### Lifecycle State Machine & Strict Invariants

```text
UNINITIALIZED ──(session.load)──▶ INITIALIZING ──(setup ok)──▶ READY
      ▲                                │                         │
      │                          (setup error)           (frame.render)
      │                                ▼                         ▼
  DISPOSED ◀──(session.dispose)── ERROR_STATE ◀────────── RENDERING_FRAME
      ▲                                                          │
      └──(webglcontextlost)── CONTEXT_LOST ──(restored)──▶ INITIALIZING
```

1. **Random-Access Scrubbing Invariant:** `renderFrame(120)` followed by `renderFrame(0)` followed by `renderFrame(120)` MUST produce identical transforms, uniforms, physics checkpoints, and pixels (within GPU floating-point tolerance). No frame-to-frame state accumulation (`x += v` forbidden; always derive from `t`, `frame`, or `CheckpointedPhysicsSolver`).
2. **Zero Per-Frame GPU Allocation Invariant:** `SceneResourceTracker` records baseline GPU resource counts after `setup(studio)` completes; `onFrame(state)` allocating untracked `BufferGeometry`/`Texture`/`Material`/`WebGLRenderTarget` triggers a `W_V12_PER_FRAME_GPU_ALLOC` telemetry & Pre-Flight warning.
3. **Deterministic Disposal Invariant:** Every resource created via `studio.*` / `sc.*` / `vault.*` / `sc.model.*` registers with `SceneResourceTracker` under `sessionId` and is unconditionally disposed on `session.dispose`, project switch, or `webglcontextlost`.

### 4.3 Canonical Bridge Message Contract (`protocolVersion: 120`)

**Transport Mapping onto Real Repository Infrastructure:**
- **Kotlin → JS:** `webView.evaluateJavascript("window.studioBridgeV12.receive(<escapedJson>)", null)` (in `WebCanvasRuntime.kt`).
- **JS → Kotlin (Control/JSON):** `studioNative.postMessage(JSON.stringify(envelope))` via existing `WebViewCompat.addWebMessageListener(webView, "studioNative", setOf(ALLOWED_ORIGIN))` captured inside `studio.js`'s private closure.
- **JS → Kotlin (Binary Frame Pixels):** `studioNative.postMessage(rgbaArrayBuffer)` (`WebMessageCompat.TYPE_ARRAY_BUFFER`) paired with `frame.renderExportResult` metadata envelope carrying `{ requestId, frame, width, height, byteLength, verticalFlipped }`.
- **Backward Compatibility:** `BridgeProtocolV2` (`protocolVersion: 2`) stays active for v1..v115 calls; `WebViewSandboxPolicy.ALLOWED_BRIDGE_MESSAGE_TYPES` is extended additively to accept `"bridge_v12"` alongside the existing 8 v2 types, with validated per-type size limits (`<= 256 KiB` for lint/metadata responses, `<= 64 KiB` for standard control messages).

#### Canonical Envelopes

```json
// 1. Request (Kotlin -> JS or JS -> Kotlin)
{
  "protocolVersion": 120,
  "kind": "request",
  "type": "frame.renderPreview",
  "requestId": "req_000042",
  "projectId": "proj_aether_01",
  "timestampMs": 1735689600000,
  "payload": {
    "frame": 45,
    "width": 540,
    "height": 960,
    "qualityProfile": "FAST_PLAYBACK"
  }
}

// 2. Success Response
{
  "protocolVersion": 120,
  "kind": "response",
  "type": "frame.renderPreview",
  "requestId": "req_000042",
  "projectId": "proj_aether_01",
  "ok": true,
  "payload": {
    "frame": 45,
    "renderMs": 8.4,
    "blankFrame": false,
    "gpuResources": { "geometries": 12, "textures": 6, "programs": 4 },
    "hdrTargetAvailable": true
  }
}

// 3. Error Response (Fail-Closed)
{
  "protocolVersion": 120,
  "kind": "response",
  "type": "frame.renderPreview",
  "requestId": "req_000042",
  "projectId": "proj_aether_01",
  "ok": false,
  "error": {
    "code": "E_RUNTIME_SETUP_FAILED",
    "message": "setup(studio) threw ReferenceError at line 18.",
    "recoverable": true,
    "line": 18,
    "column": 5,
    "details": {}
  }
}
```

#### Canonical `protocolVersion: 120` Action Registry

| Domain | Action `type` | Direction | Responsibility |
|---|---|---|---|
| `runtime` | `runtime.init`, `runtime.capabilities`, `runtime.contextLost`, `runtime.contextRestored`, `runtime.dispose` | Bi-dir | Engine init, WebGL2/GPU capability report, context loss recovery |
| `project` | `project.loadSession`, `project.patchOverrides`, `project.updateAudioData`, `project.disposeSession` | K→JS | Load single-file or modular `schemaVersion: 120` session; hot-patch `overrides.json` without re-running `setup()` |
| `frame` | `frame.renderPreview`, `frame.renderExport`, `frame.cancel` | K→JS | Deterministic preview/export rendering; binary pixel delivery via `TYPE_ARRAY_BUFFER` |
| `preflight` | `preflight.run` | K→JS | 6-stage isolated Pre-Flight + v12 persistent allocation & capability checks |
| `lint` | `lint.analyze` | K→JS | Execute `studio.lint()` static + contract + determinism + budget diagnostics |
| `vault` | `vault.syncManifest` | K→JS | Push project-scoped `assets/manifest.json` index so `vault.*` resolves `/project-vault/<projectId>/<sha256>.<ext>` |
| `telemetry` | `telemetry.snapshot` | JS→K | Measured GPU tier, frame time, FBO mode (`HDR_HALF_FLOAT` vs `LDR_RGBA8`), resource leak counters |

#### Standardized Error Codes
`E_BRIDGE_INVALID_ENVELOPE`, `E_BRIDGE_TIMEOUT`, `E_BRIDGE_UNSUPPORTED_VERSION`, `E_RUNTIME_CONTEXT_LOST`, `E_RUNTIME_SETUP_FAILED`, `E_RUNTIME_FRAME_FAILED`, `E_RUNTIME_CAPABILITY_MISSING`, `E_VAULT_ASSET_NOT_FOUND`, `E_VAULT_HASH_MISMATCH`, `E_VAULT_UNSAFE_PAYLOAD`, `E_EXPORT_PREFLIGHT_BLOCKED`, `E_EXPORT_ENCODER_FAILED`, `E_LINT_SYNTAX_ERROR`, `E_LINT_CONTRACT_VIOLATION`, `E_LINT_NONDETERMINISTIC`.

### 4.4 `project.json` Contract (`schemaVersion: 120`)

Stored at `filesDir/projects/<projectId>/project.json` (modular project) or embedded in `StudioProject` metadata for backward compatibility:

```json
{
  "schemaVersion": 120,
  "projectId": "proj_aether_01",
  "title": "Aether Chronometer",
  "mode": "modular",
  "runtimeMode": "studio-v6",
  "createdAtEpochMs": 1735689600000,
  "updatedAtEpochMs": 1735689600000,
  "render": {
    "width": 1080,
    "height": 1920,
    "aspect": "9:16",
    "fps": 30,
    "durationSeconds": 12.0,
    "seed": 12001,
    "motionBlurSamples": 1,
    "overlayExportMode": "normal"
  },
  "lookdev": {
    "file": "lookdev.js",
    "toneMapping": "agx",
    "exposure": 1.0,
    "iblPreset": "studio_softbox",
    "post": {
      "bloom": { "enabled": true, "threshold": 0.9, "strength": 0.35, "radius": 0.8 },
      "vignette": 0.18,
      "grain": 0.04,
      "chromaticAberration": 0.0
    }
  },
  "entry": {
    "singleFile": null,
    "scenes": [
      { "id": "intro", "file": "scenes/01_intro.js", "durationSeconds": 4.0, "transition": { "type": "crossfade", "durationSeconds": 0.5 } },
      { "id": "hero", "file": "scenes/02_hero.js", "durationSeconds": 8.0, "transition": null }
    ]
  },
  "props": {
    "headline": "AETHER CINEMA",
    "accentColor": "#38BDF8"
  },
  "overridesFile": "overrides.json",
  "assetsManifestFile": "assets/manifest.json",
  "audio": {
    "masterLufsTarget": -14.0,
    "truePeakCeilingDbtp": -1.0,
    "bgmPreset": "editorial_minimal_pad",
    "bgmVolume": 0.25,
    "voiceoverAssetId": null,
    "bgmAssetId": null,
    "wordTimestampsFile": "audio/wordTimestamps.json",
    "cues": []
  },
  "subtitles": {
    "enabled": false,
    "preset": "pill_highlight",
    "accentColor": "#38BDF8",
    "yRatio": 0.82
  }
}
```

**Validation Rules:** `schemaVersion === 120`; `fps ∈ {24, 30, 60}`; `width, height ∈ [2, 3840]` and `width * height * 4 <= 40_000_000`; `durationSeconds ∈ [1, 180]`; all relative file paths MUST match `^[a-zA-Z0-9_./-]+$` with zero `..` traversal segments; sum of scene durations equals `render.durationSeconds` (clamped deterministically if overridden).

### 4.5 `overrides.json` Contract (`schemaVersion: 120`)

Enables real-time non-destructive parameter tweaking in the Phase 5 `Direct` workspace without editing JS source or re-running `setup(studio)`:

```json
{
  "schemaVersion": 120,
  "projectId": "proj_aether_01",
  "revision": 7,
  "updatedAtEpochMs": 1735689650000,
  "props": {
    "headline": "TIMELESS PRECISION",
    "accentColor": "#F59E0B"
  },
  "lookdev": {
    "toneMapping": "agx",
    "exposure": 1.08,
    "iblPreset": "golden_cyclorama",
    "bloomStrength": 0.42,
    "vignette": 0.22,
    "grain": 0.03
  },
  "camera": {
    "fovOffsetDeg": 0.0,
    "dollyOffset": 0.0,
    "orbitYawOffsetDeg": 12.0,
    "orbitPitchOffsetDeg": -3.5
  },
  "transforms": {
    "hero_product": {
      "position": [0.0, 0.15, 0.0],
      "rotationDeg": [0.0, 15.0, 0.0],
      "scale": [1.05, 1.05, 1.05]
    }
  },
  "captions": {
    "enabled": true,
    "yRatio": 0.80,
    "accentColor": "#F59E0B"
  },
  "audio": {
    "bgmVolume": 0.20,
    "voGainDb": 0.0,
    "masterLufsTarget": -14.0
  }
}
```

**Precedence & Ownership:** `scene script defaults` < `project.json` < `overrides.json`. Kotlin `StudioViewModel` owns mutations (recorded in `UndoRedoManager` metadata snapshots, persisted via `AutosaveCoordinator`) and pushes deltas over `project.patchOverrides` (`protocolVersion: 120`).

### 4.6 `wordTimestamps.json` Contract (`schemaVersion: 120`)

Provides deterministic frame-exact word timing for kinetic typography (`ktype`) and captions driven by real voiceover audio:

```json
{
  "schemaVersion": 120,
  "audioAssetId": "vo_narration_01",
  "audioSha256": "e3b0c44298fc1c149afbf4c8996fb92427ae41e4649b934ca495991b7852b855",
  "fps": 30,
  "durationSec": 8.40,
  "language": "en",
  "alignmentSource": "offline_vad_syllable_dtw",
  "transcript": "Form follows deterministic rhythm.",
  "words": [
    {
      "id": 0,
      "word": "Form",
      "normalized": "form",
      "startSec": 0.120,
      "endSec": 0.480,
      "startFrame": 4,
      "endFrame": 14,
      "confidence": 0.92,
      "emphasis": 0.78,
      "lineIndex": 0
    }
  ]
}
```

**Validation Rules:** `words` MUST be strictly monotonic (`words[i].startSec <= words[i].endSec <= words[i+1].startSec`), finite non-negative numbers, `startFrame = Math.round(startSec * fps)`, `endFrame = Math.max(startFrame, Math.round(endSec * fps))`, `alignmentSource ∈ {"imported_word_json", "imported_srt_vtt", "offline_vad_syllable_dtw", "manual_editor"}`.

### 4.7 Modular Scene Project Contract (`schemaVersion: 120`)

On-disk layout under `context.filesDir/projects/<projectId>/`:

```text
filesDir/projects/<projectId>/
├── project.json                 # Authoritative project metadata & scene graph manifest
├── lookdev.js                   # Shared lighting, IBL preset, materials, post-processing lookdev
├── overrides.json               # Live non-destructive parameter overrides
├── scenes/
│   ├── 01_intro.js              # Isolated scene module exporting setup(studio) & onFrame(state)
│   └── 02_hero.js
├── assets/
│   ├── manifest.json            # Project-scoped local Asset Vault index (logicalId -> sha256, mime, dims, cutout)
│   └── blobs/
│       └── <sha256>.<ext>       # Validated immutable local assets (png/webp/jpg/svg/glb/wav/mp3/mp4)
└── audio/
    └── wordTimestamps.json      # Optional forced-aligned word timing
```

**Runtime Resolution & Security:**
- Kotlin `ModularProjectRepository` loads `project.json`, `lookdev.js`, `overrides.json`, `scenes/*.js`, and `assets/manifest.json` from disk, scans all `.js` files with `ScriptSecurityScanner`, and sends the validated bundle over `project.loadSession` (`protocolVersion: 120`).
- Binary assets under `assets/blobs/` are served strictly read-only via `WebViewAssetLoader` mounted at `https://appassets.androidplatform.net/project-vault/<projectId>/<sha256>.<ext>` (with strict path canonicalization + `projectId` allowlist preventing cross-project traversal).
- Zero dynamic ES `import()` over network; zero `file://` URIs.

---

## 5. Phase 1 – Phase 6 Detailed Migration Architecture

### Phase 1 — Core Cinema Engine, Three.js r172+, Persistent Lifecycle & Hardened Export Pipe
- **Goal:** Upgrade the core 3D/WebGL2 rendering engine to Three.js r172+, introduce `schemaVersion: 120` persistent `setup(studio)`/`onFrame(state)` lifecycle, canonical `protocolVersion: 120` bridge, AgX tone mapping, procedural PMREM IBL presets, `MeshPhysicalMaterial`, `sc.geo.*` procedural cinema geometry, WebGL2 multi-pass FBO compositor with honest `HalfFloatType`→`UnsignedByteType` fallback, and pipelined/optimized `MediaCodecSurfaceEncoder` export.
- **Actual Files Modified:**
  - `app/src/main/assets/libs/three.min.js` (upgrade r149 → r172 IIFE bundle)
  - `app/src/main/assets/libs/three-loaders.min.js` (upgrade loaders to r172 `RGBELoader`/`GLTFLoader`/`RoomEnvironment` + preserve `StudioLottiePlayer`)
  - `scripts/vendor_offline_libs.py` (pin `three@0.172.0` + SHA-256 verification)
  - `scripts/build_studio_engine.py` (register `04n1..04n3` worker parts)
  - `scripts/worker_parts/04d0_studio3d_calibration.js`, `04d1_studio3d_toon.js`, `04d_studio3d_three.js`, `04m5_v11_post_hud_preflight.js`, `05_studio_2d_entry.js` (r172 lighting/toon compat adapter for `schemaVersion < 120`; `schemaVersion: 120` dispatch)
  - `app/src/main/assets/web/studio.js` (register `window.studioBridgeV12`)
  - `app/src/main/java/app/codetovideo/studio/render/WebCanvasRuntime.kt`, `BridgeProtocolV2.kt`, `WebViewLifecycleManager.kt`, `RenderController.kt`, `MediaCodecSurfaceEncoder.kt`
  - `app/src/main/java/app/codetovideo/studio/core/StudioProject.kt`, `ProjectMetadataParser.kt` (recognize `schemaVersion = 120`)
- **Planned New Files (`PLANNED NEW FILE — NOT YET CREATED`):**
  - `scripts/worker_parts/04n1_v12_lifecycle_and_bridge.js`
  - `scripts/worker_parts/04n2_v12_cinema_pbr_and_ibl.js`
  - `scripts/worker_parts/04n3_v12_fbo_compositor.js`
  - `app/src/main/java/app/codetovideo/studio/render/BridgeProtocolV12.kt`
- **Key Interfaces & Resource Ownership:**
  - `sc.lookdev.setIBL(presetName, opts)` (`studio_softbox`, `golden_cyclorama`, `dark_gallery`, `overcast_sky`, `neon_cyber`, `warm_atelier` — 100% procedural offscreen PMREM, zero HDR network fetch).
  - `sc.mat.physical(opts)` (`clearcoat`, `transmission`, `ior`, `thickness`, `sheen`, `iridescence`, `anisotropy`, `roughness`, `metalness`).
  - `sc.geo.*` (`beveledBox`, `latheProfile`, `extrudedShape`, `tubeSpline`, `chamferCylinder`, `studioCyclorama`, `pedestal` — all tracked in `SceneResourceTracker`).
  - `sc.post.configure({ toneMapping: "agx" | "aces" | "neutral" | "none", exposure, bloom, vignette, grain, chromaticAberration, dither })`.
- **Honest Fallbacks & Threading:**
  - FBO `HalfFloatType` probe runs `checkFramebufferStatus`; falls back to `UnsignedByteType` LDR with `hdrTargetAvailable: false`.
  - Export uses verified `TYPE_ARRAY_BUFFER` → `MediaCodecSurfaceEncoder` EGL ES2 texture upload with reusable buffer pool, 1-frame render/encode pipeline overlap, and direct WebGL `readPixels` + EGL shader Y-flip for pure-3D frames.
  - Main thread owns WebView; dedicated `ctv-render-export` thread owns EGL/MediaCodec; zero cross-thread GL calls.
- **Backward Compatibility:** All 67 existing Node tests and 26 Kotlin unit tests MUST pass without regression; `schemaVersion 1..115` retains legacy light calibration & per-frame execution.

### Phase 2 — 2.5D Cinema Stage, 2D Hierarchical Rigging, Local Project Asset Vault, On-Device Cutout & Full GLB Loader
- **Goal:** Build the offline production asset & 2.5D/2D animation layer: `stage25d.*`, `rig2d.*`, project-scoped local Asset Vault (`vault.*` + SAF import), upgraded on-device cutout engine, and full glTF 2.0 / GLB support (`sc.model.*`).
- **Actual Files Modified:**
  - `scripts/build_studio_engine.py` (register `04n4..04n5`)
  - `app/src/main/java/app/codetovideo/studio/render/WebCanvasRuntime.kt` (mount `/project-vault/` handler with path traversal & projectId isolation)
  - `app/src/main/java/app/codetovideo/studio/storage/MediaAssetRepository.kt`, `SmartProductMediaTools.kt`, `ImportQuarantineManager.kt`
  - `app/src/main/java/app/codetovideo/studio/security/AssetPayloadValidator.kt` (add audio WAV/MP3/M4A & video MP4 magic-byte validation for local vault)
- **Planned New Files (`PLANNED NEW FILE — NOT YET CREATED`):**
  - `scripts/worker_parts/04n4_v12_stage25d_and_rig2d.js`
  - `scripts/worker_parts/04n5_v12_vault_and_glb_model.js`
  - `app/src/main/java/app/codetovideo/studio/storage/ProjectVaultManager.kt`
  - `app/src/main/java/app/codetovideo/studio/storage/OnDeviceCutoutEngine.kt`
- **Key Interfaces:**
  - `stage25d.createStage(opts)`, `stage.addLayer(id, imageOrDrawFn, { z, parallax, scale, blend, fogWeight })`, `stage.setCamera({ x, y, z, fov, focusZ, aperture })`, `stage.render(ctx, t)`.
  - `rig2d.createSkeleton(bonesDef)`, `rig.setPose(poseMap)`, `rig.solveIK(chainId, targetXY, poleDir)`, `rig.attachSprite(boneId, assetOrDrawFn, anchor)`, `rig.draw(ctx)`.
  - `vault.image(id)`, `vault.cutout(id)`, `vault.model(id)`, `vault.audio(id)`, `vault.list()`, `vault.has(id)`.
  - `sc.model.load(vaultId, opts)` → normalizes bounding box to target height/pivot, registers all child geometries/materials/textures in `SceneResourceTracker`, exposes `model.setAnimation(clipNameOrIndex, timeSec)` using deterministic `AnimationMixer.setTime(t)` (never incremental `update(dt)`!), and `model.dispose()`.
- **Honest On-Device Cutout Architecture:**
  - Current `SmartProductMediaTools.kt` implements border-seeded BFS flood-fill (fast, ~15 ms, 0 KB APK overhead, great for clean studio backgrounds, weak on cluttered natural backgrounds).
  - Phase 2 upgrades cutout via `OnDeviceCutoutEngine.kt` with **two deterministic offline tiers**:
    1. **Studio Chroma/Luminance + Edge-Guided Alpha Matting** (upgraded perceptual Lab color distance + Sobel edge-preserving guided alpha feather + spill suppression + morphological hole cleanup — 100% deterministic, zero native binary bloat).
    2. **Optional On-Device Semantic Segmentation Strategy:** If Google Play Services ML Kit Subject Segmentation is NOT guaranteed offline on all Android devices (it downloads a dynamic model via Play Services!), we **MUST NOT** depend on Play Services dynamic model downloads. Instead, either stay 100% self-contained pure-Kotlin multi-cue matting (`cutoutEngine: "deterministic_edge_matting"`) with interactive foreground/background seed strokes in Phase 5 UI, OR only bundle an offline TFLite model if explicitly approved for APK size budget (`+6–12 MiB`). The UI and metadata MUST honestly report the active engine mode (`"edge_guided_matting"` vs `"border_flood_fill"`).

### Phase 3 — Modular Scene Projects, AI Director v12 DSL & `studio.lint()` Engine
- **Goal:** Enable multi-file modular projects (`project.json`, `lookdev.js`, `overrides.json`, `scenes/*.js`, `assets/manifest.json`), ship `studio.lint()` static/contract/determinism diagnostics, and upgrade `AiVideoDirector` to generate & self-repair `schemaVersion: 120` persistent/modular scenes.
- **Actual Files Modified:**
  - `scripts/build_studio_engine.py` (register `04n6`)
  - `app/src/main/java/app/codetovideo/studio/core/ProjectRepository.kt`, `StudioProject.kt`, `ProjectMetadataParser.kt`
  - `app/src/main/java/app/codetovideo/studio/ai/AiVideoDirector.kt`, `CapabilityManifest.kt`, `PromptComposer.kt`
  - `app/src/main/java/app/codetovideo/studio/security/ScriptSecurityScanner.kt` (scan all modular scene files + `lookdev.js`)
- **Planned New Files (`PLANNED NEW FILE — NOT YET CREATED`):**
  - `scripts/worker_parts/04n6_v12_modular_and_lint.js`
  - `app/src/main/java/app/codetovideo/studio/core/ModularProjectRepository.kt`
  - `app/src/main/java/app/codetovideo/studio/ai/DirectorDslV12.kt`
- **Key Interfaces:**
  - `studio.lint(sourceOrBundle, opts)` → `{ ok, score, errors: [{ code, severity, file, line, column, message, fixHint }], warnings: [...], metrics: { estimatedGpuAllocs, usesPersistentLifecycle, usesWallClock, unknownApis } }`.
  - Runs deterministically in JS (`WebCanvasRuntime` + Node tests) AND mirrors contract checks in Kotlin `CapabilityManifest.validateScriptCapabilities()`.
  - `AiVideoDirector` remains **100% optional BYOK** (zero mandatory cloud dependency); offline authoring, templates, modular editing, and `studio.lint()` work with zero network.

### Phase 4 — Audio-First Pipeline, Forced Alignment (`wordTimestamps.json`) & `-14 LUFS` Broadcast Mastering
- **Goal:** Upgrade audio from secondary accompaniment to an Audio-First mastering & word-sync pipeline with deterministic offline forced alignment (`wordTimestamps.json`) and broadcast loudness compliance (`-14.0 LUFS` integrated, `-1.0 dBTP` true-peak ceiling).
- **Actual Files Modified:**
  - `app/src/main/java/app/codetovideo/studio/render/StreamingAudioMixer.kt` (integrate `LoudnessMasterProcessor`)
  - `app/src/main/java/app/codetovideo/studio/render/AudioEnvelopeAnalyzer.kt` (expose PCM & voiced-energy frames for alignment)
  - `app/src/main/java/app/codetovideo/studio/render/ProceduralAudioEngine.kt`, `SyncedPreviewPlayer.kt`, `RenderController.kt`
  - `scripts/build_studio_engine.py` (register `04n7`)
  - `scripts/worker_parts/04m7_v115_editorial_2d.js` (wire `ktype.renderBlock` optional `wordSync: true` to `audio.words.*`)
- **Planned New Files (`PLANNED NEW FILE — NOT YET CREATED`):**
  - `app/src/main/java/app/codetovideo/studio/render/LoudnessMasterProcessor.kt`
  - `app/src/main/java/app/codetovideo/studio/render/ForcedAlignmentEngine.kt`
  - `scripts/worker_parts/04n7_v12_word_sync.js`
- **Honest Forced Alignment Strategy (100% Offline, Deterministic, Zero Model Bloat):**
  - Supports three verified offline inputs producing identical `wordTimestamps.json` schema:
    1. **Direct Import** of user `.srt` / `.vtt` / Whisper `.json` word timestamps (zero guesswork, highest precision).
    2. **Offline Acoustic Forced Aligner (`offline_vad_syllable_dtw`):** Given an imported VO audio file + user transcript text, segments voiced regions via deterministic RMS/zero-crossing VAD + spectral-flux syllable onset detection, then aligns transcript words proportionally by syllable/character weight using deterministic dynamic programming (DTW) — 100% offline, fast (< 250 ms for 60s audio), zero 50+ MB ASR model download, and honestly tagged `alignmentSource: "offline_vad_syllable_dtw"`.
    3. **Manual Word-Timing Nudge:** Editable per-word start/end ms in Phase 5 Audio-First panel.
- **Broadcast Loudness Math:** Two-pass streaming measurement on mixed PCM (ITU-R BS.1770-4 K-weighting biquad pre-filter + RLB high-pass → 400 ms gating blocks at `-70 LKFS` absolute and `-10 LU` relative threshold → compute integrated LUFS → apply gain to `-14.0 LUFS` clamped to safe headroom → 4x Hermite/polyphase oversampled true-peak brickwall limiter at `-1.0 dBTP`). Memory stays `< 8 MiB` by streaming pass 1 (measure) and pass 2 (gain + limit + AAC encode) or temp PCM ring file in `cacheDir`.

### Phase 5 — Liquid Glass 3-Mode Workspace UI (`Create` / `Direct` / `Code`) & Real API 31+ `RenderEffect`
- **Goal:** Refactor the monolithic 3,886-line `StudioApp.kt` into a calm, responsive, Liquid Glass 3-mode creative workstation (`Create` · `Direct` · `Code`) with real Android 12+ (API 31+) `RenderEffect` blur, graceful API 29–30 specular fallback, live `overrides.json` inspector, Vault/Cutout manager, Audio-First studio, and modular scene switcher.
- **Actual Files Modified:**
  - `app/src/main/java/app/codetovideo/studio/ui/StudioApp.kt` (slim down to host `StudioWorkspaceShell`)
  - `app/src/main/java/app/codetovideo/studio/ui/StudioViewModel.kt` (add `WorkspaceMode`, `overrides` state & debounced `project.patchOverrides`, `vaultAssets`, `lintReport`, `wordTimestamps`)
  - `app/src/main/java/app/codetovideo/studio/ui/theme/Theme.kt` (update `AppVersion` to `v12.0` / `v12.0.0` / `"Aether Cinema Edition"`; delegate blur to `LiquidGlassV12`)
  - `app/src/main/java/app/codetovideo/studio/ui/StudioProPanels.kt`, `StudioTelemetryHud.kt`, `CodeEditorWithDiagnostics.kt`
- **Planned New Files (`PLANNED NEW FILE — NOT YET CREATED`):**
  - `app/src/main/java/app/codetovideo/studio/ui/theme/LiquidGlassV12.kt`
  - `app/src/main/java/app/codetovideo/studio/ui/workspace/StudioWorkspaceShell.kt`
  - Modular pane files under `app/src/main/java/app/codetovideo/studio/ui/workspace/` (`CreateModePane.kt`, `DirectModePane.kt`, `CodeModePane.kt`, `OverridesInspectorSheet.kt`, `VaultAndCutoutSheet.kt`, `AudioFirstStudioSheet.kt`)
- **API 31+ `RenderEffect` vs API 29–30 Fallback:**
  - On `Build.VERSION.SDK_INT >= Build.VERSION_CODES.S` (API 31+): Apply hardware-accelerated `android.graphics.RenderEffect.createBlurEffect(radiusPx, radiusPx, Shader.TileMode.CLAMP).asComposeRenderEffect()` on dedicated backdrop/ambient glass layers (never blurring interactive foreground text or the WebView `<canvas>` preview itself!).
  - On API 29–30 (Android 10–11): Automatically use the calibrated multi-stop translucent glass fill + 1 dp specular rim gradient + top inner lens gloss from `Theme.kt` with zero runtime `NoClassDefFoundError` or crash.
  - Adaptive Layout: Support `Compact` (bottom floating pill dock + collapsible inspector sheet) and `Medium`/`Expanded` (side `NavigationRail` + split preview/inspector pane).

### Phase 6 — Contract Parity, `SKILL.md` v12, 5 Golden Examples, ProGuard/R8 & Release Verification
- **Goal:** Lock v12.0.0 release parity across `runtime-api-contract.json`, `SKILL.md`, `app/src/main/assets/docs/*`, 5 verified `schemaVersion: 120` Golden Masterpiece Templates, `app/build.gradle.kts` (`versionCode = 120`, `versionName = "12.0.0"`), ProGuard rules, soak/regression tests, and full CI pass.
- **Actual Files Modified:**
  - `runtime-api-contract.json` & `app/src/main/assets/docs/runtime-api-contract.json` (v12.0.0, SHA-256 identical)
  - `SKILL.md` & `app/src/main/assets/docs/skill.md` (v12.0.0, SHA-256 identical)
  - `scripts/verify_contract_and_docs.py` (enforce all v12 namespaces, `schemaVersion: 120`, `threeRevision: "172"`, 5 Golden templates, zero ghost APIs)
  - `app/build.gradle.kts` (`versionCode = 120`, `versionName = "12.0.0"`)
  - `app/proguard-rules.pro` (keep new v12 bridge/vault/audio/DSL models)
  - `CHANGELOG.md`, `README.md`
- **Planned New Files (`PLANNED NEW FILE — NOT YET CREATED`):**
  - `app/src/main/java/app/codetovideo/studio/core/StudioTemplatesV12.kt` (5 Golden Examples covering: (1) AgX PBR/IBL Luxury Product Cinema, (2) 2.5D Parallax + Cutout Editorial Film, (3) 2D Rigged Character + Audio-First Word-Synced Kinetic Story, (4) Modular Multi-Scene Auteur 3D + GLB Showcase, (5) Hybrid WebGL2 FBO + Swiss Typography Commercial)
  - `tests/v12_aether_cinema.test.mjs` & `app/src/test/java/app/codetovideo/studio/V12ReleaseVerificationTest.kt`

---

## 6. Technical Risk Register (All 22 Mandatory Risks)

| # | Risk | Severity | Probability | Affected Layer | Failure Mode | Prevention Strategy | Detection Mechanism | Required Fallback | Required Verification Test |
|---|---|---|---|---|---|---|---|---|---|
| 1 | **Three.js r149 → r170+ breaking API changes** | Critical | High | JS Engine (`04d*`, `04m*`, `libs/`) | Removed `outputEncoding`/`sRGBEncoding`, changed light units (`decay=2`, `π` factor), broken `MeshToonMaterial` `onBeforeCompile` chunks causing black/blown-out v1..v115 renders | Pin `three@0.172.0` IIFE bundle; write `schemaVersion < 120` lighting & colorSpace compat adapter; audit every `onBeforeCompile` shader chunk | Node r172 contract & shader-compile tests + v1..v115 Golden template dry-run | Legacy calibration adapter for `schemaVersion < 120`; fallback to clean `MeshToonMaterial` if custom chunk fails | `tests/v12_three_compat.test.mjs` + all 67 existing Node tests |
| 2 | **WebGL2 context loss on mobile GPUs** | Critical | Medium | WebView / JS (`01b`, `04n1`, `WebViewLifecycleManager`) | Backgrounding/OOM fires `webglcontextlost`; stale GPU handles throw GL errors or render permanently black | Increment `contextEpoch`, dispose tracked resources, transition lifecycle to `CONTEXT_LOST`, rebuild scene via `setup(studio)` on `webglcontextrestored` | `webglcontextlost` listener + `WebViewLifecycleManager` telemetry event | Re-initialize WebView runtime cleanly & replay current `overrides.json` + frame | Simulated `webglcontextlost`/`restored` Node & Kotlin lifecycle test |
| 3 | **Adreno / Mali shader precision & FBO incompatibility** | Critical | High | JS WebGL2 (`04n3_v12_fbo_compositor.js`) | `EXT_color_buffer_half_float` missing or FBO incomplete → black screen; `mediump` banding on Mali | Always declare `precision highp float;`; explicitly probe `checkFramebufferStatus === FRAMEBUFFER_COMPLETE` before enabling `HalfFloatType` | Capability probe + Pre-Flight Stage E pixel check | Automatic downgrade to `THREE.UnsignedByteType` LDR FBO or direct render pass | Mock-GL FBO-incomplete fallback unit test in Node |
| 4 | **Non-deterministic frame evaluation during scrubbing/export** | Critical | Medium | JS Runtime (`04n1`, `04n4`, `04n5`, `04n7`) | Frame `N` differs when scrubbed forward vs backward due to `+= dt`, `AnimationMixer.update(dt)`, `Math.random()`, or `Date.now()` | Enforce pure `onFrame(state)`, seeded PRNG streams, `AnimationMixer.setTime(t)`, `CheckpointedPhysicsSolver`, `studio.lint()` wall-clock ban | `studio.lint()` + deterministic scrub-parity test (`frame 0 -> 90 -> 0 -> 90` hash check) | Reject/warn in `studio.lint()` & Pre-Flight before export | Forward vs random-order frame equivalence test in Node |
| 5 | **Per-frame GPU memory leaks / OOM during 1080p export** | Critical | Medium | JS Engine + `RenderController` + `MediaCodecSurfaceEncoder` | Unreleased geometries/textures/RTs or per-frame 8 MiB `ArrayBuffer` churn triggers renderer crash mid-export | Allocate once in `setup(studio)`; track baseline GPU count in `SceneResourceTracker`; reuse pixel `Uint8Array` & native direct `ByteBuffer` | Telemetry GPU delta check (`delta > 0` across frames warns); soak test (300+ frames) | Force GC/cache eviction & abort cleanly with actionable `E_RUNTIME_OOM_GUARD` | 300-frame soak test asserting zero unbounded resource growth |
| 6 | **MediaCodec color-format / stride / EGL surface failure** | High | Medium | Kotlin (`MediaCodecSurfaceEncoder.kt`) | Device codec rejects dimensions/profile/bitrate or flips/skews stride | Use `COLOR_FormatSurface` via EGL14/GLES20 (avoids vendor YUV stride bugs); align dims to even pixels; negotiate codec profile/bitrate fallbacks | `MediaCodec.CodecException` capture & encoder status telemetry | Fallback bitrate/profile (`Baseline`/`Main`) and clear error message (`E_EXPORT_ENCODER_FAILED`) | `MediaPipelineV115Test` + v12 encoder config unit tests |
| 7 | **WebView → MediaCodec export bottleneck** | High | High | Kotlin/JS (`WebCanvasRuntime`, `studio.js`, `RenderController`) | Serialized WebGL→Canvas2D→`getImageData`→`ArrayBuffer`→EGL copy stalls at 1080p/60fps | Direct WebGL `readPixels` + EGL shader Y-flip for pure-3D frames, reusable buffers, 1-frame render/encode pipeline overlap | Measured `renderMs` & `encodeMs` split telemetry | Fall back to Canvas 2D readback when 2D/HUD compositing is active | Benchmark/unit test verifying pipelined ordering & exact PTS monotonicity |
| 8 | **WebView renderer process termination (`onRenderProcessGone`)** | High | Medium | Kotlin (`WebViewLifecycleManager`, `WebCanvasRuntime`) | Chromium kills WebView process under memory pressure; app crashes if unhandled | Maintain existing 10-step recovery in `WebViewLifecycleManager`, recreate WebView, reload `project.loadSession` + `overrides.json` | `onRenderProcessGone` callback + crash counter | Graceful session restore + abort in-flight export with resumable error banner | `BridgeV2AndLifecycleTest` extended for `protocolVersion: 120` recovery |
| 9 | **Offline bundle bloat / APK size growth** | Medium | High | `app/src/main/assets/`, `app/build.gradle.kts` | Oversized Three.js addons, ML cutout models, or ASR weights bloat APK past mobile CI/install limits | Minify IIFE Three.js + loaders (< 850 KB combined); avoid bundling 30–50 MB ML/ASR blobs; audit `assets/` byte budget in CI | CI asset-size gate in `verify_contract_and_docs.py` | Pure-Kotlin deterministic cutout + VAD/DTW aligner (0 MB external models) | Automated asset-size ceiling check in verification script |
| 10 | **Backward compatibility breakage for `schemaVersion 1..115`** | Critical | Medium | JS Engine (`05_studio_2d_entry.js`), Kotlin `StudioProject` | Existing user projects or v2.1–v11.5 templates fail to parse, compile, or visually regress | Strict schema dispatch (`< 120` → v11.5 path); additive-only namespaces; never remove or rename existing public signatures | Full regression run of all 67 v11.5 Node tests + 26 Kotlin unit tests | Isolate v12 features strictly under `schemaVersion: 120` / new `04n*` modules | Full v11.5 test suite + legacy template parse/render tests |
| 11 | **Bridge protocol race conditions / dropped messages** | High | Medium | Kotlin/JS (`BridgeProtocolV12`, `WebCanvasRuntime`, `studio.js`) | Rapid scrubbing or concurrent preview + override patch interleaves stale responses | Strict monotonic `requestId` correlation, cancel-in-flight preview token, single active export lock, bounded request timeouts | `BridgeRequestTracker` orphan/timeout diagnostics | Drop stale preview frames silently; fail-closed on export timeout | Concurrent scrub + cancellation tests in Kotlin & Node |
| 12 | **Local Asset Vault path traversal / corrupt SAF imports** | Critical | Low | Kotlin (`ProjectVaultManager`, `WebCanvasRuntime`, `AssetPayloadValidator`) | Crafted filenames (`../`), polyglot executables, or truncated GLBs escape project dir or crash loader | Content-address blobs by SHA-256 (`assets/blobs/<sha256>.<ext>`), canonicalize `WebViewAssetLoader` paths per active `projectId`, validate magic bytes & size via `CountingInputStream` | `AssetPayloadValidator` + path canonicalization unit tests | Quarantine & reject invalid imports with `E_VAULT_UNSAFE_PAYLOAD` | `PathTraversalAndLruCacheTest` + `ProjectVaultSecurityTest` |
| 13 | **On-device cutout inaccuracy or OOM on high-res photos** | Medium | High | Kotlin (`OnDeviceCutoutEngine`, `SmartProductMediaTools`) | 12–48 MP camera photos cause `OutOfMemoryError` or jagged hair/edges | Downsample decode via `BitmapFactory.Options.inSampleSize` to `<= 2048px` max edge before matting; use edge-guided alpha feather + spill suppression | Memory guard & alpha coverage check (reject all-empty or all-opaque cutouts) | Fall back to border-seeded flood-fill or return original image with clear user warning | Unit tests on synthetic edge/transparency/high-res bitmaps |
| 14 | **GLB / glTF 2.0 malformed geometry, missing UVs, or runaway scale** | Medium | High | JS (`04n5_v12_vault_and_glb_model.js`, `three-loaders.min.js`) | Imported GLBs arrive at 1000x scale, NaN vertices, huge textures, or unsupported KHR extensions (e.g., Draco) | Normalize bounding box to unit/target height, clamp textures to `<= 2048px`, validate finite bounds, detect Draco/Meshopt and report actionable unsupported-extension error | `sc.model.load` structural & bounds validator + Pre-Flight | Render clear diagnostic error (`E_MODEL_UNSUPPORTED_EXTENSION`) rather than silent blank scene | Node GLB parser, normalization, animation seek & disposal tests |
| 15 | **Modular scene cyclic dependencies or missing scene files** | Medium | Medium | Kotlin (`ModularProjectRepository`), JS (`04n6_v12_modular_and_lint.js`) | Missing `scenes/02.js`, malformed `project.json`, or overlapping scene durations break timeline | Validate full manifest graph in Kotlin before loading WebView; reject missing files or non-positive durations | `ModularProjectRepository` schema validator + `studio.lint()` | Refuse launch with structured error listing missing file; preserve last known good project | Modular project validation & timeline routing tests |
| 16 | **AI Director hallucinated APIs or invalid v12 lifecycle** | High | High | Kotlin (`AiVideoDirector`, `CapabilityManifest`), JS (`studio.lint()`) | LLM invents non-existent `sc.*` methods, calls `Math.random()`, or puts GPU allocs inside `onFrame()` | Inject contract-driven `CapabilityManifest` v12 into `PromptComposer`; gate output through `ScriptSecurityScanner` + `studio.lint()` + targeted repair loop | `studio.lint()` + `CapabilityManifest.validateScriptCapabilities()` | Surface structured lint report in Code Editor without corrupting saved project | `Phase6AiAndContractV115Test` extended for v12 DSL & lint repair |
| 17 | **Audio/Video A/V drift or broken forced alignment** | High | Medium | Kotlin (`ForcedAlignmentEngine`, `SyncedPreviewPlayer`, `RenderController`), JS (`04n7`) | Frame-rate rounding drift (`29.97` vs `30`), mismatched `audioSha256`, or silent VO yields misaligned captions | Strict integer fps (`24/30/60`), anchor `ptsNs` and audio sample counts to exact `totalFrames / fps`, verify `audioSha256`, clamp word bounds to `[0, durationSec]` | Monotonicity & duration-bounds validator on `wordTimestamps.json` | Fall back to uniform line-level timing or disable word highlight with warning | `ForcedAlignmentEngineTest` + `AudioEnvelopeSoaV2Test` |
| 18 | **Loudness mastering clipping or excessive RAM usage** | High | Medium | Kotlin (`LoudnessMasterProcessor`, `StreamingAudioMixer`) | Buffering 180s float stereo PCM (~63 MiB) OOMs mid-range devices; naive gain clips inter-sample peaks | Stream 4096-frame chunks (< 8 MiB RAM); 2-pass BS.1770-4 measurement + 4x oversampled `-1.0 dBTP` true-peak limiter | Automated integrated LUFS (`-14.0 ± 0.5 LU`) & true-peak (`<= -1.0 dBTP`) assertion | Hard-cap gain to avoid > +18 dB noise boost on near-silent tracks; fallback tanh soft limiter | `LoudnessMasterProcessorTest` with sine, speech, impulse, and silence fixtures |
| 19 | **Compose `RenderEffect` crash or jank on Android 10–11 (API 29–30)** | High | High | Kotlin UI (`LiquidGlassV12.kt`, `Theme.kt`) | Calling API 31 `RenderEffect.createBlurEffect` on API 29/30 throws `NoClassDefFoundError`; blurring live WebView tanks FPS | Strict `Build.VERSION.SDK_INT >= Build.VERSION_CODES.S` runtime guard in isolated helper; apply blur only to static/low-frequency ambient glass backdrops, never the preview canvas | Robolectric/JVM API-level guard tests + `StudioTelemetryHud` FPS tracking | Translucent multi-stop gradient + 1 dp specular rim glass on API 29–30 and battery-saver mode | `LiquidGlassV12ApiGuardTest` |
| 20 | **Live `overrides.json` desync with Undo/Redo & Autosave** | Medium | Medium | Kotlin (`StudioViewModel`, `UndoRedoManager`, `AutosaveCoordinator`) | Rapid slider drags flood bridge, corrupt undo stack, or drop final override on backgrounding | Coalesce/throttle bridge `project.patchOverrides` at 30–60 Hz; commit undo snapshot on gesture end; flush `AutosaveCoordinator` in `onPause()` | `StudioViewModel` unit tests for rapid mutation + undo/redo + flush | Re-send full `overrides.json` snapshot on bridge reconnect | `StudioViewModelV12OverridesTest` |
| 21 | **ProGuard / R8 stripping v12 bridge/serialization classes in release APK** | High | Medium | Build (`app/proguard-rules.pro`) | Release APK crashes on reflection/JSON/WebView bridge calls that worked in debug APK | Add explicit `-keep` rules for `app.codetovideo.studio.render.BridgeProtocolV12**`, `storage.ProjectVault**`, `core.Modular**`, `ai.DirectorDsl**` | Review R8 mapping & run release-config verification | Conservative package keep rules for data contracts | Release-rule lint & serialization round-trip JVM tests |
| 22 | **Documentation / Contract / Runtime drift (`SKILL.md` vs engine)** | Medium | High | Repo-wide (`runtime-api-contract.json`, `SKILL.md`, `StudioTemplatesV12.kt`) | Engine adds v12 APIs not mirrored in contract/assets/SKILL.md, causing AI hallucinations or CI failure | Single-source contract check in `scripts/verify_contract_and_docs.py` verifying SHA-256 sync, every v12 method presence in `studio-engine.js`, and 5 Golden examples lint-passing | CI workflow step (`verify_contract_and_docs.py` + SHA-256 check) | CI blocks merge on any parity mismatch | `tests/contract_v12_conformance.test.mjs` + `verify_contract_and_docs.py` |

---

## 7. Phase 1 – Phase 6 Measurable Definitions of Done

Every phase is complete **only** when all listed automated gates pass with zero skipped regressions:

### Phase 1 DoD (Core Cinema Engine, Three.js r172+, Persistent Lifecycle & Bridge v120)
- [ ] `three.min.js` pinned to `three@0.172.0` IIFE and `three-loaders.min.js` upgraded with official r172 `GLTFLoader` + `RGBELoader` + `RoomEnvironment` while preserving `StudioLottiePlayer`.
- [ ] `schemaVersion: 120` runs `setup(studio)` once and `onFrame(state)` purely per frame; scrubbing `0 -> 60 -> 0 -> 60` produces identical deterministic state & zero untracked per-frame GPU allocations.
- [ ] `AgXToneMapping`, 6 offline procedural PMREM IBL presets, `MeshPhysicalMaterial` helpers, `sc.geo.*`, and WebGL2 multi-pass FBO compositor (with verified `HalfFloatType` → `UnsignedByteType` fallback) implemented & unit tested.
- [ ] `BridgeProtocolV12` (`protocolVersion: 120`) operational alongside `BridgeProtocolV2`; `MediaCodecSurfaceEncoder` supports reusable buffers, direct-readback Y-flip uniform, and 1-frame pipelined overlap.
- [ ] All 67 existing Node tests + new Phase 1 Node tests + `./gradlew :app:testDebugUnitTest` + `./gradlew :app:assembleDebug` PASS.

### Phase 2 DoD (2.5D Stage, 2D Rigging, Project Asset Vault, On-Device Cutout & GLB Loader)
- [ ] `stage25d.*`, `rig2d.*`, `vault.*`, and `sc.model.*` (normalized bounds, deterministic `AnimationMixer.setTime(t)`, full disposal) implemented and passing Node tests.
- [ ] `ProjectVaultManager` persists SAF-imported images, cutouts, GLBs, audio, and video under `filesDir/projects/<projectId>/assets/blobs/<sha256>.<ext>` with `assets/manifest.json` and zero path traversal.
- [ ] `OnDeviceCutoutEngine` produces clean alpha-matted PNG cutouts offline with honest capability metadata and memory-bounded decoding (`<= 2048px`).
- [ ] `python3 scripts/build_studio_engine.py --check`, `node --test tests/*.test.mjs`, `./gradlew :app:testDebugUnitTest`, and `./gradlew :app:assembleDebug` PASS.

### Phase 3 DoD (Modular Scene Projects, AI Director v12 DSL & `studio.lint()`)
- [ ] `ModularProjectRepository` creates, loads, validates, and atomically saves `project.json`, `lookdev.js`, `overrides.json`, `scenes/*.js`, and `assets/manifest.json` while keeping all legacy single-file projects loadable.
- [ ] `studio.lint()` catches syntax errors, hallucinated APIs, wall-clock nondeterminism, and per-frame GPU allocations in both JS and Kotlin Pre-Flight.
- [ ] `AiVideoDirector` & `DirectorDslV12` generate valid `schemaVersion: 120` persistent/modular scenes and execute `studio.lint()`-guided targeted repair (BYOK optional, offline workflow unaffected).
- [ ] All Node, Kotlin unit, and Gradle build checks PASS.

### Phase 4 DoD (Audio-First Pipeline, Forced Alignment & `-14 LUFS` Broadcast Mastering)
- [ ] `LoudnessMasterProcessor` measures ITU-R BS.1770-4 integrated loudness and masters output to `-14.0 ± 0.5 LUFS` with true-peak `<= -1.0 dBTP` under `< 8 MiB` working RAM.
- [ ] `ForcedAlignmentEngine` generates schema-valid monotonic `wordTimestamps.json` from offline VO + transcript (`offline_vad_syllable_dtw`) as well as `.srt`/`.vtt`/word-JSON imports.
- [ ] `audio.words.*` provides deterministic frame-indexed lookup integrated with `ktype.renderBlock` and subtitle overlays; preview and export remain frame-locked.
- [ ] All audio/alignment JVM & Node tests and Gradle build PASS.

### Phase 5 DoD (Liquid Glass 3-Mode Workspace UI & API 31+ `RenderEffect`)
- [ ] 3-mode workspace (`Create` / `Direct` / `Code`) replaces monolithic navigation; `StudioApp.kt` decomposed into clean modular workspace files (< 500 lines each for new modules).
- [ ] `LiquidGlassV12` applies real `RenderEffect.createBlurEffect` on API 31+ and calibrated translucent specular glass on API 29–30 without runtime crashes or WebView canvas blur degradation.
- [ ] Live `overrides.json` inspector updates preview in real time without re-running `setup()`, integrated with `UndoRedoManager` and `AutosaveCoordinator`.
- [ ] Vault/Cutout manager, Audio-First studio, modular scene switcher, and `studio.lint()` diagnostics UI wired cleanly with `testTag`s and 48 dp touch targets.
- [ ] All Compose/ViewModel/API-guard unit tests and `./gradlew :app:assembleDebug` PASS.

### Phase 6 DoD (Contract Parity, `SKILL.md` v12, 5 Golden Examples, R8 & CI Release)
- [ ] `app/build.gradle.kts` (`versionCode = 120`, `versionName = "12.0.0"`) and `AppVersion` synchronized; `runtime-api-contract.json` & `SKILL.md` upgraded to `12.0.0` and SHA-256 synced with `app/src/main/assets/docs/`.
- [ ] `StudioTemplatesV12.kt` ships 5 executable `schemaVersion: 120` Golden Examples that all pass `studio.lint()`, 6-stage Pre-Flight, and deterministic scrub-parity tests.
- [ ] `app/proguard-rules.pro` updated for all v12 classes; `verify_contract_and_docs.py` enforces 100% v12 parity + APK asset budget.
- [ ] Full CI-equivalent gate (`build_studio_engine.py --check`, `verify_contract_and_docs.py`, `node --test tests/*.test.mjs`, `./gradlew :app:testDebugUnitTest`, `./gradlew :app:assembleDebug`) PASSES with zero failures.

---

## 8. Cross-Phase Dependency Graph

```mermaid
flowchart TD
    P0["Phase 0: Forensic Audit & Architecture Lock\n(docs/V12_ARCHITECTURE_BLUEPRINT.md)\nSchemas: 120, Bridge v120, project/overrides/wordTimestamps"]

    P1["Phase 1: Core Cinema & Persistent Engine\n- Three.js r172+ IIFE + Loaders\n- schemaVersion 120 setup/onFrame\n- AgX + PMREM IBL + MeshPhysical + sc.geo\n- WebGL2 FBO Compositor (HDR->LDR fallback)\n- BridgeProtocolV12 + Pipelined MediaCodec"]

    P2["Phase 2: 2.5D/2D Rigging, Vault, Cutout & GLB\n- stage25d.* & rig2d.*\n- ProjectVaultManager (SAF + assets/manifest.json)\n- OnDeviceCutoutEngine (offline matting)\n- sc.model.* (glTF 2.0 + setTime)"]

    P3["Phase 3: Modular Scenes, AI Director & Lint\n- ModularProjectRepository (project/lookdev/scenes)\n- studio.lint() static + contract + determinism\n- DirectorDslV12 + CapabilityManifest v12"]

    P4["Phase 4: Audio-First, Alignment & Mastering\n- ForcedAlignmentEngine -> wordTimestamps.json\n- LoudnessMasterProcessor (-14 LUFS / -1 dBTP)\n- audio.words.* + ktype word-sync"]

    P5["Phase 5: Liquid Glass 3-Mode Workspace UI\n- Create / Direct / Code Shell\n- API 31+ RenderEffect + API 29-30 fallback\n- Live overrides.json Inspector + Vault/Audio/Lint UI"]

    P6["Phase 6: Contract, SKILL.md, Golden 5 & Release\n- v12.0.0 Contract & SKILL.md SHA-256 parity\n- 5 Golden Examples (StudioTemplatesV12)\n- ProGuard/R8 + Soak Tests + CI APK Gate"]

    P0 -->|"Locks Schemas 4.1-4.7 & Compat Rules"| P1
    P1 -->|"Exposes Persistent Runtime, r172 Three/GLTFLoader, Bridge v120"| P2
    P1 -->|"Exposes setup/onFrame, Overrides & Bridge v120"| P3
    P2 -->|"Exposes vault.* & assets/manifest.json"| P3
    P2 -->|"Exposes Vault Audio Assets"| P4
    P3 -->|"Exposes Modular Project, studio.lint() & Director DSL"| P5
    P4 -->|"Exposes wordTimestamps.json, -14 LUFS & audio.words.*"| P5
    P5 -->|"Exposes Final v12 Surface, Version 12.0.0 & UI Flows"| P6
```

**Dependency Discipline Verification:**
- Strictly acyclic DAG (`Phase 0 → Phase 1 → Phase 2 → Phase 3 → Phase 4 → Phase 5 → Phase 6`) with zero circular dependencies.
- Every cross-phase handoff crosses a locked contract defined in Section 4 (`schemaVersion: 120`, `protocolVersion: 120`, `project.json`, `overrides.json`, `wordTimestamps.json`, `assets/manifest.json`).

---

## 9. Phase 0 Acceptance Criteria Verification Matrix

| # | Acceptance Criterion | Verified Status | Blueprint Section |
|---|---|---|---|
| 1 | Repository inspected recursively across Android, WebView, JS/WebGL, assets, scripts, tests, CI | **PASS** | Sections 0, 1, 2 |
| 2 | Exact Gradle, AGP, Kotlin, SDK, Compose, WebKit, CI versions documented from actual files | **PASS** | Section 2.3 |
| 3 | Responsibility Matrix maps actual repo paths (zero invented paths); planned new files labeled `PLANNED NEW FILE — NOT YET CREATED` | **PASS** | Section 2.1 |
| 4 | Complete existing v11.5 runtime API inventory (13 `sc.*`, 4 editorial2D, legacy, 6 Omni modes) | **PASS** | Section 2.2 |
| 5 | Backward compatibility strategy for `schemaVersion 1..115` with zero silent migration | **PASS** | Sections 2.2, 4.1 |
| 6 | Exact Three.js current revision (`r149`) and pinned target (`three@0.172.0` IIFE) with breaking-change adapter plan | **PASS** | Section 3.2 |
| 7 | Forensic determinism, wall-clock, and network egress audit distinguishing render loop vs UI/telemetry | **PASS** | Section 3.1 |
| 8 | Mobile GPU (Adreno/Mali) WebGL2 FBO `HalfFloatType` → `UnsignedByteType` fallback & context-loss strategy | **PASS** | Section 3.3 |
| 9 | Honest MediaCodec Direct Surface Pipe feasibility audit + verified production export optimization plan | **PASS** | Section 3.4 |
| 10 | Canonical Runtime Schema Contract (`schemaVersion: 120`) | **PASS** | Section 4.1 |
| 11 | Canonical Persistent Lifecycle Contract (`setup(studio)` / `onFrame(state)` + state machine) | **PASS** | Section 4.2 |
| 12 | Canonical Bridge Message Contract (`protocolVersion: 120`) mapped to real `WebViewCompat` + `evaluateJavascript` | **PASS** | Section 4.3 |
| 13 | Canonical `project.json` Contract | **PASS** | Section 4.4 |
| 14 | Canonical `overrides.json` Contract | **PASS** | Section 4.5 |
| 15 | Canonical `wordTimestamps.json` Contract | **PASS** | Section 4.6 |
| 16 | Canonical Modular Scene Project Contract (`project.json`, `lookdev.js`, `overrides.json`, `scenes/*.js`, `assets/manifest.json`) | **PASS** | Section 4.7 |
| 17 | Detailed Phase 1–6 migration plans (files modified, planned new files, interfaces, ownership, threading, fallbacks) | **PASS** | Section 5 |
| 18 | Honest offline Cutout & Forced Alignment architectures documented with zero fake ML/ASR claims | **PASS** | Section 5 (Phases 2 & 4) |
| 19 | Honest API 31+ `RenderEffect` + API 29–30 translucent glass fallback specified | **PASS** | Section 5 (Phase 5) |
| 20 | Complete Technical Risk Register covering all 22 mandatory risks | **PASS** | Section 6 |
| 21 | Measurable Phase 1–6 Definitions of Done mapped to real repo test/build gates | **PASS** | Section 7 |
| 22 | Cross-Phase Mermaid Dependency Graph with zero circular dependencies | **PASS** | Section 8 |
| 23 | Strict Phase 0 read-only lock honored: ZERO production files modified; ONLY `docs/V12_ARCHITECTURE_BLUEPRINT.md` created | **PASS** | Verified in Step 6 |
