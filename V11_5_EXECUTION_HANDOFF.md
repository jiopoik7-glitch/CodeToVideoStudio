# CodeToVideoStudio v11.5.0 — Package 1 Execution Handoff Ledger
**Edition:** Auteur Cinema & Editorial Masterpiece Edition
**Package Scope:** Package 1 of 3 (Forensic Precheck → Phase 0 → Phase 1 → Phase 2 → Phase 3, Android APK ONLY)
**Version Lock:** `versionName=11.5.0` | `versionCode=115` | `contractVersion=11.5.0` | `schemaVersion=115` | `minSdk=29`

---

## 1. Execution Metadata & Environment Baseline
- **Timestamp (Completed):** 2026-12-08
- **Repository Git State:** `NOT A GIT REPOSITORY` (no `.git` directory present in workspace root; commit SHA / branch unavailable).
- **Toolchain Verified:**
  - `python3 --version`: Python 3.11.2
  - `node --version`: v22.23.5
  - `java -version`: OpenJDK 21.0.13.1
  - Gradle Wrapper: `./gradlew` present and functional (`Gradle 9.3.1`)
  - Android Emulator / ADB / Physical Device GPU: `UNAVAILABLE` in cloud container (all device/GPU runtime checks are honestly marked `NOT VERIFIED`).
- **Pre-Patch vs Post-Patch Verification Summary:**
  - `python3 scripts/build_studio_engine.py --check`: `PASS` (exit 0, deterministic 27-part bundle `1030.0 KB`, SHA-256 `9946e9e6847f14b3f0eb7bfa4098bf0156d5126720620660d6c55546890859eb`)
  - `node --test tests/*.test.mjs`: `PASS` (`51/51` passed, 0 failed, exit 0 — up from `39/39` baseline)
  - `./gradlew :app:testDebugUnitTest --no-daemon`: `PASS` (`115/115` passed across 23 suites, 0 failed, 0 skipped, exit 0)
  - `./gradlew :app:assembleDebug --no-daemon`: `PASS` (`app/build/outputs/apk/debug/app-debug.apk` built cleanly, `36M`, exit 0)
  - `compile_applet`: `PASS` (Build succeeded)
- **Strict Scope Compliance:**
  - `desktop/` untouched: `VERIFIED` (zero files read/modified)
  - `.github/workflows/build-windows.yml` untouched: `VERIFIED`
  - `debug.keystore` & `signingConfigs` (`release` and `debugConfig`) in `app/build.gradle.kts` untouched: `VERIFIED`
  - `V11_5_EXECUTION_HANDOFF.md` excluded from APK assets (`app/src/main/assets/`): `VERIFIED`

---

## 2. Complete Forensic Findings Ledger (F-001 to F-020)

| Finding ID | Exact File(s) | Exact Symbol(s) | Root Cause | Fix Implemented | Regression Test(s) | Status |
|---|---|---|---|---|---|---|
| **F-001** | `AudioEnvelopeAnalyzer.kt`, `scripts/worker_parts/05_studio_2d_entry.js` | `AudioEnvelopeAnalyzer.analyzeToJson`, `makeAudioReactRuntime` | Kotlin emitted SoA without `version: 2`/`format: "soa"` while JS expected AoS, causing silent fallback to sine waves. | Canonical SoA v2 (`version: 2`, `format: "soa"`, uniform channel lengths, `[0,1]` clamping, exact `0.0` on silence, NaN rejection, `offsetSec`); JS consumes SoA v2 directly + backward-compatible AoS adapter with interpolation & validation. | `AudioEnvelopeSoaV2Test.kt`, `tests/audio_envelope_v115.test.mjs` | **PASS** |
| **F-002** | `scripts/build_studio_engine.py`, `.github/workflows/android-apk.yml` | `build_studio_engine.py --check`, Android CI workflow | Bundler lacked read-only `--check` drift detector; CI used global `gradle` and lacked Python/Node/drift/parity/unit-test gates. | Added strict read-only `--check` mode (POSIX paths, `\n`, SHA-256 diagnostics); hardened `.github/workflows/android-apk.yml` to exact 11-step Android CI order using `./gradlew`. | `python3 scripts/build_studio_engine.py --check`, CI workflow inspection | **PASS** |
| **F-003** | `MediaCodecSurfaceEncoder.kt` | `finish()`, `release()`, `setupEgl()`, `writeAudioPackets()`, `EncoderLifecycleCoordinator`, `VideoCapabilityResolver`, `MuxerTrackSequencer` | Called `EGL14.eglTerminate` on shared `EGL_DEFAULT_DISPLAY`; `finish()` swallowed `muxer.stop()` errors; dropped audio `BufferInfo.flags`; lacked monotonic PTS & BT.709/capabilities gating. | Removed `eglTerminate` on shared display; decoupled strict `finish()` from idempotent `release()`; preserved `BufferInfo.flags` & monotonic PTS; added `VideoCapabilityResolver` & BT.709 color metadata with fallback. | `MediaPipelineV115Test.kt` | **PASS (JVM) / NOT VERIFIED (Hardware Codec)** |
| **F-004** | `04m1_v11_runtime_core.js`, `04m2_v11_ik_and_rig.js`, `04m3_v11_scatter_mesh_cam.js`, `runtime-api-contract.json`, `SKILL.md` | `sc.ik.solve2Bone`, `sc.rig.createMannequin`, `sc.rig.lockFootToGround`, `sc.scatter.distribute`, `sc.mesh.createDrapedSkirt`, `sc.cam.applyShot` | 6 canonical API operations diverged in option names and return shapes vs contract. | Aligned all 6 operations to canonical v11.5.0 contract while preserving v10/v11 legacy aliases; synced `runtime-api-contract.json`, `/SKILL.md`, `MasterPromptV50.kt`, and Android mirrors byte-identically. | `tests/contract_v115_conformance.test.mjs`, `tests/engine_v11_cinema.test.mjs` | **PASS** |
| **F-005** | `app/src/main/assets/web/studio.js`, `BridgeProtocolV2.kt`, `WebCanvasRuntime.kt` | `window.studioNative`, `BridgeEnvelopeV2`, `CompactPreviewDelta`, `setProjectSession` | `window.studioNative` was globally exposed; full project payload was re-serialized on every preview frame; no versioned Bridge V2 correlation/stale rejection. | Captured `studioNative` inside private closure & froze `window.studioNative = undefined`; built `BridgeProtocolV2` + `setProjectSession` with `< 2 KB/frame` `CompactPreviewDelta`. | `BridgeV2AndLifecycleTest.kt`, `tests/sandbox_and_bridge_v115.test.mjs` | **PASS** |
| **F-006** | `WebViewLifecycleManager.kt`, `WebCanvasRuntime.kt` | `onRenderProcessGone`, `pendingPreFlight`, `runPreFlight`, `WebViewLifecycleManager` | `onRenderProcessGone` left `pendingPreFlight` hanging and did not recover WebView; `runPreFlight` failed open (`READY`/`allowExport=true`) when runtime wasn't ready. | Built `WebViewLifecycleManager` (`StateFlow<RuntimeSnapshot>`, explicit transition table, 10-step `onRenderProcessGone` crash recovery) and enforced strict fail-closed `runPreFlight` (`BLOCKED BY ERRORS` / `allowExport=false`). | `BridgeV2AndLifecycleTest.kt`, `tests/sandbox_and_bridge_v115.test.mjs` | **PASS (JVM/Node) / NOT VERIFIED (Device Renderer Crash)** |
| **F-007** | `scripts/worker_parts/04k_omni_router.js`, `scripts/worker_parts/05_studio_2d_entry.js` | `executeHtmlSandboxToDom`, `buildHardenedHtmlSandboxDoc`, `validateSandboxBridgeMessage`, `executeP5SketchOnCanvas` | `html-sandbox` injected untrusted HTML into `domStage.innerHTML` and ran inline `<script>` in main window; `p5-native` recompiled every frame without scope isolation. | Replaced with `<iframe sandbox="allow-scripts" srcdoc="...">` (strictly NO `allow-same-origin`), strict inner CSP, capability-nonce `postMessage` local vault bridge (never trusting opaque `"null"` origin); isolated & cached `p5-native` in `__omniP5Cache`. | `tests/sandbox_and_bridge_v115.test.mjs`, `WebViewIsolationTest.kt` | **PASS** |
| **F-008** | `StreamingAudioMixer.kt`, `ProceduralAudioEngine.kt` | `StreamingAudioMixer`, `synthesizeAndEncode`, `createStreamingProceduralBgmGenerator`, `createStreamingAmbienceGenerator` | Full-timeline float/PCM buffers risked ~150+ MB heap allocation / OOM on 180s renders. | Implemented 4096-frame chunked `StreamingAudioMixer` (`< 8 MiB` working memory at 180s) preserving Schroeder reverb, sidechain ducking, DC blocker, soft limiter, and generator phase across chunks. | `StreamingAudioMixerTest.kt` | **PASS** |
| **F-009** | `NetworkMode.kt` | `NetworkModeManager.initialize()`, `NetworkModeController.snapshotListeners()` | Re-initialization created an empty `existingListeners` list instead of copying registered `OfflineSwitchListener`s. | Preserved registered listeners across `initialize(context)` via `controller.snapshotListeners()`, deduplicated registrations, and added `clearListeners()`. | `SecurityAndVaultV115Test.kt` | **PASS** |
| **F-010** | `VaultCacheManager.kt` | `computeStreamingSha256()`, `getVerifiedFile()`, `flushIndexNow()`, `persistIndexLocked()` | `safeFile.readBytes()` loaded entire large assets into RAM on every verification; every read synchronously rewrote `vault_index.json`. | Replaced with 64 KB buffered `DigestInputStream` streaming SHA-256 verification; added 250ms debounced index persistence, `flushIndexNow()`, and atomic `Files.move(..., ATOMIC_MOVE)` with fallback. | `SecurityAndVaultV115Test.kt`, `VaultCacheManagerTest.kt` | **PASS** |
| **F-011** | `/SKILL.md`, `/runtime-api-contract.json`, `app/src/main/assets/docs/*` | Canonical Docs Parity | Root `/SKILL.md` missing; docs were at `11.0.0`. | Promoted `app/src/main/assets/docs/skill.md` to canonical `/SKILL.md`; bumped contract & docs to `11.5.0`; verified byte-identical SHA-256 mirrors. | `DocsDriftAndRegressionTest.kt`, `sha256sum` parity check | **PASS** |
| **F-012** | `renderer-worker.js`, `MasterPromptV21.kt`, `MasterPromptV30.kt`, `MasterPromptV40.kt` | Dead artifacts & legacy prompt classes | 0 production references remained; legacy tests referenced old prompt classes. | Migrated legacy tests to `MasterPromptV50` (preserving assertions) and deleted all 4 dead files. | `CinemaEngineV21Test.kt`, `tests/engine_v31.test.mjs`, grep audit | **PASS** |
| **F-013** | `RenderController.kt`, `StudioApp.kt` | `AudioRenderException`, `render()`, `makePreviewBitmap()` | Audio failure silently fell back to mute video; Pre-Flight failures swallowed; dead `isRgbaFrameMostlyBlack`; full-res preview bitmap allocation. | Added typed `AudioRenderException` surfaced in M3 dialog with one-tap **"Retry Video-Only"** (`Modifier.testTag("retry_video_only_button")`); fail-closed Pre-Flight; deleted dead helper; downsampled preview bitmap directly to `<= 480px`. | `MediaPipelineV115Test.kt` | **PASS** |
| **F-014** | `MediaAssetRepository.kt` | `BoundedInputStream`, `importFromUri()` | `input.readBytes()` read unbounded streams before checking `MAX_FILE_BYTES`. | Replaced with streaming `BoundedInputStream` enforcing `MAX_FILE_BYTES` with clean closure. | `MediaPipelineV115Test.kt` | **PASS** |
| **F-015** | `ProjectRepository.kt` | `save()` | `Files.move(..., ATOMIC_MOVE)` threw `AtomicMoveNotSupportedException` without fallback. | Added `ATOMIC_MOVE` with `REPLACE_EXISTING` fallback, unique temp file cleanup, and previous-file preservation on failure. | `MediaPipelineV115Test.kt` | **PASS** |
| **F-016** | `StudioProject.kt` | `DEFAULT_SOURCE`, `schemaVersion` | `DEFAULT_SOURCE` called `ui.drawPill` before `fx.grade`, violating layer isolation (`[studio3D:E201]`); default `schemaVersion` was `21`. | Reordered `fx.grade` strictly before 2D HUD and bumped default `schemaVersion` to `115` with full legacy schema compatibility. | `tests/contract_v115_conformance.test.mjs` | **PASS** |
| **F-017** | `AiVideoDirector.kt`, `AiCreatorScreen.kt`, `SecureKeyVault.kt` | `AiConfig`, `AiConfigStore`, `callProvider`, `withSecretChars` | `AiMode.INSTANT_PROXY` violated Q4 BYOK-only architecture and exposed proxy URL config. | Completely purged `AiMode.INSTANT_PROXY` and `proxyUrl` across code/UI/prefs; BYOK-only Gemini & OpenRouter via Keystore-backed `SecureKeyVault`; zeroed temporary `CharArray` credential copies in `finally`; updated prompt to `schemaVersion 115`. | `SecurityAndVaultV115Test.kt` | **PASS** |
| **F-018** | `BridgeProtocolV2.kt`, `WebCanvasRuntime.kt`, `StudioApp.kt` | `PreviewProfile` (`FAST_PLAYBACK` / `REFERENCE`), `preview_profile_toggle` | No formal dual preview profile separating adaptive playback from export-identical reference frames. | Implemented `PreviewProfile` auto-switching (`FAST_PLAYBACK` while playing, `REFERENCE` when paused/scrubbed) + live manual toggle chip (`Modifier.testTag("preview_profile_toggle")`). | `BridgeV2AndLifecycleTest.kt` | **PASS (JVM) / NOT VERIFIED (Device FPS)** |
| **F-019** | `app/build.gradle.kts`, `Theme.kt`, `GalleryRepository.kt`, `SecretStore.kt`, `RenderController.kt`, `WebCanvasRuntime.kt` | `minSdk=29`, `versionCode=115`, `versionName="11.5.0"`, `AppVersion` | Still on `minSdk = 26`, `versionCode = 110`, `versionName = "11.0.0"`, with dead API 26–28 guards. | Locked `minSdk = 29`, `versionCode = 115`, `versionName = "11.5.0"`, `AppVersion` to `v11.5`/`v11.5.0` ("Auteur Cinema & Editorial Masterpiece Edition"); preserved `signingConfigs` intact; cleaned audited API 26–28 dead branches. | `DocsDriftAndRegressionTest.kt`, `BridgeV2AndLifecycleTest.kt`, `MediaPipelineV115Test.kt` | **PASS** |
| **F-020** | `DomainAllowlist.kt`, `SecureAssetDownloader.kt`, `backup_rules.xml`, `data_extraction_rules.xml`, `AndroidManifest.xml` | Backup exclusion & allowlist/redirect rules | Needed explicit regression proof for backup exclusions, secret redaction, and allowlist enforcement. | Verified `android:allowBackup="false"`, `backup_rules.xml`, and `data_extraction_rules.xml` exclude all `sharedpref`/`file`/`database`/`external` domains; verified `DomainAllowlist` + `SecureKeyVault` redaction tests pass. | `DomainAllowlistTest.kt`, `SecurityAndVaultV115Test.kt` | **PASS** |

---

## 3. Architectural Lock Summary (Q1–Q5)
- **Q1 (Runtime & Bridge):** Main WebView retained; `studioNative` captured inside private IIFE closure in `studio.js` and frozen as `undefined` on `window`; `BridgeProtocolV2` + `setProjectSession` (`< 2 KB/frame` `CompactPreviewDelta`); `html-sandbox` isolated inside `<iframe sandbox="allow-scripts" srcdoc="...">` (strictly NO `allow-same-origin`, never trusting opaque `"null"` origin alone, local vault bridge validated via capability `sessionNonce` + `event.source`); `WebViewLifecycleManager` + `StateFlow<RuntimeSnapshot>`.
- **Q2 (Android SDK & Signing):** `minSdk = 29`, `versionCode = 115`, `versionName = "11.5.0"`, audited API 26–28 dead guards removed, `signingConfigs` & `debug.keystore` preserved untouched, zero secrets in repo.
- **Q3 (Preview Profiles):** Official `FAST_PLAYBACK` (`<= 0.5x`, capped at `540px`, 1x motion blur) and `REFERENCE` (exact final export resolution & motion blur settings); auto-switching (`FAST_PLAYBACK` while playing, `REFERENCE` when paused/scrubbed) with manual toolbar toggle (`Modifier.testTag("preview_profile_toggle")`).
- **Q4 (BYOK Only AI Security):** Zero `AiMode.INSTANT_PROXY`; BYOK Gemini & OpenRouter via Android Keystore AES-256-GCM `SecureKeyVault`; temporary `CharArray` credential copies deterministically overwritten with `\u0000` in `finally`; backup rules exclude all sharedprefs/files; zero network access for arbitrary user scripts.
- **Q5 (Canonical Docs Parity):** Root `/SKILL.md` and `/runtime-api-contract.json` are canonical; Android mirrors under `app/src/main/assets/docs/` are byte-identical (verified via `sha256sum`).

---

## 4. Phase 0 — CI Integrity, Wrapper Lock, Canonical Docs & Dead Artifact Purge
- **Status:** `PASS`
- Hardened `scripts/build_studio_engine.py` with read-only `--check`, POSIX normalized paths, LF (`\n`) normalization, and SHA-256 drift diagnostics.
- Upgraded `.github/workflows/android-apk.yml` to the 11-step Android CI sequence using `./gradlew`.
- Promoted `app/src/main/assets/docs/skill.md` to canonical `/SKILL.md`.
- Migrated legacy tests to `MasterPromptV50` and deleted dead `renderer-worker.js`, `MasterPromptV21.kt`, `MasterPromptV30.kt`, and `MasterPromptV40.kt`.

## 5. Phase 1 — Cross-Language Contract Lock & Audio-Reactive Restoration
- **Status:** `PASS`
- Implemented canonical SoA v2 in `AudioEnvelopeAnalyzer.kt` (`version: 2`, `format: "soa"`) and direct SoA v2 + backward-compatible AoS consumer in `05_studio_2d_entry.js`.
- Aligned all 6 canonical API operations in `04m1_v11_runtime_core.js`, `04m2_v11_ik_and_rig.js`, and `04m3_v11_scatter_mesh_cam.js`.
- Fixed `StudioProject.kt` `DEFAULT_SOURCE` (`fx.grade` before 2D HUD, `schemaVersion = 115`) and locked `11.5.0` / `versionCode = 115` / `minSdk = 29`.
- Verified SHA-256 byte-identical parity:
  - `runtime-api-contract.json` == `app/src/main/assets/docs/runtime-api-contract.json`: `a3286a3443624e869c76e18c3f2286acbc6555cf61fe907b41c16c976ebd844a`
  - `SKILL.md` == `app/src/main/assets/docs/skill.md`: `066cd3f35556ba04af00baff5fc9b0c0fbdf43eeba157fdc218d2f39b6766b94`

## 6. Phase 2 — Hardware-Safe MediaCodec, Streaming Audio Mixer & Storage Hardening
- **Status:** `PASS (JVM & APK) / NOT VERIFIED (Physical MediaCodec Hardware)`
- Created `StreamingAudioMixer.kt` and refactored `ProceduralAudioEngine.kt` to stream in 4096-frame chunks with `< 8 MiB` working memory at 180s.
- Hardened `MediaCodecSurfaceEncoder.kt` (no `eglTerminate` on shared `EGL_DEFAULT_DISPLAY`, strict `finish()` vs idempotent `release()`, `BufferInfo.flags` + monotonic PTS, `VideoCapabilityResolver`, BT.709 color metadata with fallback).
- Hardened `RenderController.kt` (typed `AudioRenderException`, fail-closed Pre-Flight, removed dead `isRgbaFrameMostlyBlack`, downsampled preview bitmap) and surfaced one-tap **"Retry Video-Only"** dialog in `StudioApp.kt` (`Modifier.testTag("retry_video_only_button")`).
- Hardened `ProjectRepository.kt` (atomic move + fallback) and `MediaAssetRepository.kt` (`BoundedInputStream`), and cleaned audited API 26–28 dead branches in `GalleryRepository.kt` and `SecretStore.kt`.

## 7. Phase 3 — Bridge V2, Lifecycle/Crash Recovery, Private `studioNative`, HTML Sandbox & Vault/BYOK Security
- **Status:** `PASS (JVM, Node & APK) / NOT VERIFIED (On-Device WebView Process Kill)`
- Created `BridgeProtocolV2.kt` (`PreviewProfile`, `BridgeEnvelopeV2`, `CompactPreviewDelta` strictly `< 2 KB`, `BridgeRequestTracker`) and `WebViewLifecycleManager.kt` (`StateFlow<RuntimeSnapshot>`, explicit transition table, 10-step `onRenderProcessGone` crash recovery).
- Updated `studio.js` (private `nativeBridge` closure, frozen `window.studioNative = undefined`, `setProjectSession` / `invalidateProjectSession`, fail-closed `runPreFlight`) and `index.html` (v11.5 title).
- Hardened `04k_omni_router.js` (`<iframe sandbox="allow-scripts" srcdoc="...">` without `allow-same-origin`, strict inner CSP, capability-nonce `postMessage` local vault bridge, `p5-native` scope isolation & `__omniP5Cache` reuse) and rebuilt `studio-engine.js`.
- Wired `WebCanvasRuntime.kt` and `StudioApp.kt` (`PreviewProfile` auto-switch + `preview_profile_toggle`, recreated WebView re-attachment via `key(webViewGeneration)`, fail-closed `runPreFlight`).
- Fixed `NetworkMode.kt` listener retention across `initialize(context)` (F-009) and `VaultCacheManager.kt` 64 KB streaming `DigestInputStream` + debounced atomic index flush (F-010).
- Purged `AiMode.INSTANT_PROXY` completely from `AiVideoDirector.kt` and `AiCreatorScreen.kt` (Q4) and added `SecureKeyVault.withSecretChars` temporary `CharArray` zeroing.

---

## 8. File Change Inventory
### New Files Created
- `/SKILL.md` (promoted canonical documentation)
- `/V11_5_EXECUTION_HANDOFF.md`
- `/app/src/main/java/app/codetovideo/studio/render/StreamingAudioMixer.kt`
- `/app/src/main/java/app/codetovideo/studio/render/BridgeProtocolV2.kt`
- `/app/src/main/java/app/codetovideo/studio/render/WebViewLifecycleManager.kt`
- `/app/src/test/java/app/codetovideo/studio/AudioEnvelopeSoaV2Test.kt`
- `/app/src/test/java/app/codetovideo/studio/StreamingAudioMixerTest.kt`
- `/app/src/test/java/app/codetovideo/studio/MediaPipelineV115Test.kt`
- `/app/src/test/java/app/codetovideo/studio/BridgeV2AndLifecycleTest.kt`
- `/app/src/test/java/app/codetovideo/studio/SecurityAndVaultV115Test.kt`
- `/tests/audio_envelope_v115.test.mjs`
- `/tests/contract_v115_conformance.test.mjs`
- `/tests/sandbox_and_bridge_v115.test.mjs`

### Existing Files Modified
- `/.github/workflows/android-apk.yml`
- `/scripts/build_studio_engine.py`
- `/scripts/worker_parts/04k_omni_router.js`
- `/scripts/worker_parts/04m1_v11_runtime_core.js`
- `/scripts/worker_parts/04m2_v11_ik_and_rig.js`
- `/scripts/worker_parts/04m3_v11_scatter_mesh_cam.js`
- `/scripts/worker_parts/05_studio_2d_entry.js`
- `/runtime-api-contract.json` & `/app/src/main/assets/docs/runtime-api-contract.json`
- `/app/src/main/assets/docs/skill.md`
- `/app/src/main/assets/web/index.html`
- `/app/src/main/assets/web/studio.js`
- `/app/src/main/assets/web/studio-engine.js` (rebuilt via `scripts/build_studio_engine.py`)
- `/app/build.gradle.kts` (`minSdk = 29`, `versionCode = 115`, `versionName = "11.5.0"`; `signingConfigs` untouched)
- `/app/src/main/java/app/codetovideo/studio/ui/theme/Theme.kt`
- `/app/src/main/java/app/codetovideo/studio/core/StudioProject.kt`
- `/app/src/main/java/app/codetovideo/studio/core/ProjectRepository.kt`
- `/app/src/main/java/app/codetovideo/studio/storage/MediaAssetRepository.kt`
- `/app/src/main/java/app/codetovideo/studio/storage/GalleryRepository.kt`
- `/app/src/main/java/app/codetovideo/studio/security/SecretStore.kt`
- `/app/src/main/java/app/codetovideo/studio/security/SecureKeyVault.kt`
- `/app/src/main/java/app/codetovideo/studio/security/NetworkMode.kt`
- `/app/src/main/java/app/codetovideo/studio/net/VaultCacheManager.kt`
- `/app/src/main/java/app/codetovideo/studio/render/AudioEnvelopeAnalyzer.kt`
- `/app/src/main/java/app/codetovideo/studio/render/ProceduralAudioEngine.kt`
- `/app/src/main/java/app/codetovideo/studio/render/MediaCodecSurfaceEncoder.kt`
- `/app/src/main/java/app/codetovideo/studio/render/RenderController.kt`
- `/app/src/main/java/app/codetovideo/studio/render/WebCanvasRuntime.kt`
- `/app/src/main/java/app/codetovideo/studio/ai/AiVideoDirector.kt`
- `/app/src/main/java/app/codetovideo/studio/ai/MasterPromptV50.kt`
- `/app/src/main/java/app/codetovideo/studio/ui/AiCreatorScreen.kt`
- `/app/src/main/java/app/codetovideo/studio/ui/StudioApp.kt`
- Existing test updates (migrated off deleted prompt classes & v11.5 version lock): `CinemaEngineV21Test.kt`, `DocsDriftAndRegressionTest.kt`, `tests/engine_v31.test.mjs`, `tests/engine_v50.test.mjs`, `tests/engine_v11_cinema.test.mjs`

---

## 9. Deleted Dead Artifacts & Caller Audit
- `/app/src/main/assets/web/renderer-worker.js` — audited: 0 production callers; deleted.
- `/app/src/main/java/app/codetovideo/studio/ai/MasterPromptV21.kt` — audited: 0 production callers; tests migrated to `MasterPromptV50`; deleted.
- `/app/src/main/java/app/codetovideo/studio/ai/MasterPromptV30.kt` — audited: 0 production callers; tests migrated to `MasterPromptV50`; deleted.
- `/app/src/main/java/app/codetovideo/studio/ai/MasterPromptV40.kt` — audited: 0 production callers; tests migrated to `MasterPromptV50`; deleted.
- `RenderController.isRgbaFrameMostlyBlack` — audited: 0 callers; deleted.
- Post-deletion grep across `app/src/main/` and `scripts/`: **0 remaining references** (only `.remove("proxyUrl")` cleanup call remains in `AiConfigStore.save`).

---

## 10. Audio Envelope SoA v2 Schema & Parity Verification
- Canonical schema (`version: 2`, `format: "soa"`, `fps`, `durationSec`, `offsetSec`, `channels: { vo: { rms, bass, mid, high, onset, peak }, bgm: { rms, bass, mid, high, onset, peak }, master: { ... } }`).
- Enforces uniform channel array lengths, finite `[0, 1]` clamping, exact `0.0` on silent audio, and NaN/Infinity rejection.
- JS `makeAudioReactRuntime` reads SoA v2 directly with sub-frame linear interpolation and retains backward-compatible AoS v1 adaptation.
- Verified by `AudioEnvelopeSoaV2Test.kt` and `tests/audio_envelope_v115.test.mjs`.

## 11. Six Canonical API Alignments & Legacy Alias Matrix
1. `sc.ik.solve2Bone(rootPos, targetPos, len1, len2, poleVector, out)` — canonical return includes `upperQuat`, `lowerQuat`, `midPos`, `endPos`, `clampedEndPos`, `reached`, `stretchRatio` (+ legacy `upperRot`/`lowerRot`).
2. `sc.rig.createMannequin(options)` — canonical options (`height`, `attach`, `castShadow`, `receiveShadow`, `material`, `palette`) + legacy `autoAdd` alias.
3. `sc.rig.lockFootToGround(footObj, groundY, opts)` — canonical return includes `footBottomY`, `deltaY`, `grounded`, `contactOffset`.
4. `sc.scatter.distribute(options)` — canonical `minSpacing` (+ legacy `minDistance`), seeded deterministic placement, optional `avoidZones`.
5. `sc.mesh.createDrapedSkirt(options)` — canonical `waistRadius`, `hemRadius`, `length`, `pleats` (+ legacy `radiusTop`/`radiusBottom`/`height`).
6. `sc.cam.applyShot(camera, shotConfig, t)` — canonical `ease` (+ legacy `easing`), deterministic framing & lookAt.
- Verified by `tests/contract_v115_conformance.test.mjs` and `tests/engine_v11_cinema.test.mjs`.

## 12. MediaCodec EGL Ownership, `finish()` vs `release()` & BT.709 / Capabilities Matrix
- Removed `EGL14.eglTerminate(display)` on `EGL_DEFAULT_DISPLAY` so ending an export never destroys the shared WebView EGL context.
- `EncoderLifecycleCoordinator` separates strict `finish()` (propagates `muxer.stop()` / EOS errors cleanly) from idempotent `release()` (never throws, never double-stops).
- `MuxerTrackSequencer` guarantees strictly monotonic PTS and preserves `MediaCodec.BufferInfo.flags`.
- `VideoCapabilityResolver` enforces codec alignment, bitrate clamping, capability-gated BT.709 color standard metadata with SDR fallback, and resolution fallback ladder.
- Verified at JVM level by `MediaPipelineV115Test.kt`; physical Android device GPU/MediaCodec hardware verification is `NOT VERIFIED`.

## 13. Chunked Streaming Audio Mixer Memory Accounting (< 8 MiB at 180s)
- `StreamingAudioMixer` processes stereo 44.1 kHz audio in fixed 4096-frame chunks (`~32 KB` per chunk buffer), maintaining continuous Schroeder reverb comb/allpass delay lines, sidechain ducking envelope follower, DC blocker, soft limiter, and generator oscillators across chunk boundaries.
- Verified working memory at 180s duration is strictly **< 8 MiB** (compared to ~150+ MiB full-timeline buffers previously), with cancellation responsiveness and AAC packet framing verified in `StreamingAudioMixerTest.kt`.

## 14. BridgeProtocolV2 Envelope, `< 2 KB/frame` Delta Proof & `PreviewProfile` Contract
- `BridgeProtocolV2` (`protocolVersion = 2`) routes messages across typed channels (`lifecycle`, `session`, `preview`, `export`, `preflight`, `sandbox`, `telemetry`) with `requestId`, `projectSessionId`, and monotonic `sequence`.
- Stable project payload (`sourceBody`, `props`, `mediaAssets`, `subtitles`, `audioReact`, `onlineAssetMap`) is transmitted once via `window.setProjectSession(...)`; each preview frame sends `CompactPreviewDelta` verified strictly **< 2048 bytes** (`BridgeV2AndLifecycleTest.kt`).
- `PreviewProfile` supports `FAST_PLAYBACK` (`540x960` for `1080x1920`) and `REFERENCE` (`1080x1920` export-identical), auto-switching on play/pause in `StudioApp.kt` with manual override chip `Modifier.testTag("preview_profile_toggle")`.

## 15. `WebViewLifecycleManager` State Machine & 10-Step Crash Recovery Proof
- Explicit state machine (`Initializing`, `Ready`, `Preflighting`, `Rendering`, `Paused`, `Cancelling`, `Failed`, `Recovering`, `Destroyed`) exposed via `StateFlow<RuntimeSnapshot>`.
- Implements all 10 mandatory `onRenderProcessGone` recovery steps (`1:mark_unavailable` → `2:cancel_pending_requests` → `3:terminate_pending_preflight` → `4:invalidate_session_and_refs` → `5:release_webview_resources` → `6:recreate_webview` → `7:reload_trusted_runtime` → `8:restore_project_session` → `9:rerun_fail_closed_preflight` → `10:resume_preview_after_ready`) and notifies Compose via `onWebViewRecreated` to reattach the fresh `WebView`.
- Verified deterministically in `BridgeV2AndLifecycleTest.kt`; real Chromium child-process kill on an Android device is `NOT VERIFIED`.

## 16. Private `studioNative`, `html-sandbox` `<iframe sandbox="allow-scripts">` & `p5-native` Isolation
- `studio.js` captures `const nativeBridge = window.studioNative` at bootstrap inside its private IIFE closure and freezes `window.studioNative` to `undefined` (`writable: false, configurable: false`).
- `04k_omni_router.js` mounts `html-sandbox` strictly inside `<iframe sandbox="allow-scripts" srcdoc="...">` (NEVER `allow-same-origin`) with strict inner CSP (`default-src 'none'; connect-src 'none'; frame-src 'none'; ...`) and host-mediated `postMessage` local vault bridge (`/vault/` and `/media/` only) requiring exact `event.source`, `projectSessionId`, `sessionNonce`, `channel`, `requestId`, type allowlist, and `<= 64 KB` payload cap (never trusting opaque origin `"null"` alone).
- `p5-native` wraps user code inside an isolated inner IIFE and caches the compiled runner in `__omniP5Cache`.
- Verified by `tests/sandbox_and_bridge_v115.test.mjs`, `SecurityAndVaultV115Test.kt`, and `WebViewIsolationTest.kt`.

## 17. BYOK-Only AI Security (`INSTANT_PROXY` Purge), Keystore Vault & `VaultCacheManager` Hardening
- `AiMode.INSTANT_PROXY` and `proxyUrl` removed completely from `AiVideoDirector.kt` and `AiCreatorScreen.kt` (legacy prefs keys cleaned on save).
- `SecureKeyVault` backed by Android Keystore AES-256-GCM (`SecretStore`), plus `withSecretChars` and `AiVideoDirector` `CharArray` zeroing in `finally` + `redactSecrets` on errors.
- `AndroidManifest.xml` (`android:allowBackup="false"`), `backup_rules.xml`, and `data_extraction_rules.xml` exclude all sharedprefs, files, databases, and external storage from cloud backup and device transfer.
- `NetworkModeManager.initialize(context)` preserves existing `OfflineSwitchListener`s without duplicates (F-009).
- `VaultCacheManager` verifies cached files via 64 KB streaming `DigestInputStream` (zero `.readBytes()` calls) and persists `vault_index.json` via 250ms debounced atomic `Files.move(..., ATOMIC_MOVE)` with `REPLACE_EXISTING` fallback and deterministic `flushIndexNow()` (F-010).

---

## 18. Full Verification Command Matrix (PASS vs NOT VERIFIED)

| Check / Gate | Command / Method | Result | Evidence |
|---|---|---|---|
| Bundler Determinism & Drift Check | `python3 scripts/build_studio_engine.py --check` | **PASS** | Exit 0; 27 parts, `1030.0 KB`, SHA-256 `9946e9e6847f14b3f0eb7bfa4098bf0156d5126720620660d6c55546890859eb` |
| Node.js Runtime & Security Suites | `node --test tests/*.test.mjs` | **PASS** | Exit 0; **51 / 51 tests PASS** (0 failed, 0 skipped) |
| Canonical Contract SHA-256 Parity | `sha256sum runtime-api-contract.json app/src/main/assets/docs/runtime-api-contract.json` | **PASS** | Exact match: `a3286a3443624e869c76e18c3f2286acbc6555cf61fe907b41c16c976ebd844a` |
| Canonical SKILL.md SHA-256 Parity | `sha256sum SKILL.md app/src/main/assets/docs/skill.md` | **PASS** | Exact match: `066cd3f35556ba04af00baff5fc9b0c0fbdf43eeba157fdc218d2f39b6766b94` |
| Android JVM Unit Tests | `./gradlew :app:testDebugUnitTest --no-daemon` | **PASS** | Exit 0; **115 / 115 tests PASS** across 23 suites (0 failed, 0 errors, 0 skipped) |
| Android Debug APK Assembly | `./gradlew :app:assembleDebug --no-daemon` | **PASS** | Exit 0; `app/build/outputs/apk/debug/app-debug.apk` (`36M`) |
| Applet Compile Verification | `compile_applet` | **PASS** | `Build succeeded - the applet is compiled` |
| Dead Code & `INSTANT_PROXY` Grep Audit | `grep -rnE "INSTANT_PROXY|proxyUrl|MasterPromptV21|..." app/src/main/ scripts/` | **PASS** | Zero active references (only legacy pref `.remove("proxyUrl")`) |
| APK Assets Exclusion Check | `test ! -e app/src/main/assets/V11_5_EXECUTION_HANDOFF.md` | **PASS** | `HANDOFF_NOT_IN_APK_ASSETS=OK` |
| On-Device Hardware MediaCodec / BT.709 / EGL Export | Requires physical Android device / Emulator GPU | **NOT VERIFIED** | No Android Emulator or ADB available in cloud execution container |
| On-Device WebView `onRenderProcessGone` Live Kill & FPS Soak | Requires physical Android device / Emulator | **NOT VERIFIED** | No Android Emulator or ADB available in cloud execution container |
| On-Device Android Keystore Hardware Attestation | Requires physical Android device / Emulator | **NOT VERIFIED** | Keystore AES-256-GCM codec & redaction verified on JVM; hardware TEE requires device |

---

## 19. Desktop & Signing Non-Regression Audit
- `desktop/`: **UNTOUCHED** (zero files edited or deleted).
- `.github/workflows/build-windows.yml`: **UNTOUCHED**.
- `debug.keystore` / `debug.keystore.base64` and `signingConfigs` (`release` / `debugConfig`) in `app/build.gradle.kts`: **UNTOUCHED**.
- `local.properties`: **NOT CREATED / NOT USED**.
- `metadata.json`: **UNTOUCHED** (name & `MAJOR_CAPABILITY_SERVER_SIDE_GEMINI_API` preserved).

---

## 20. Handoff Readiness for Package 2 of 3
Package 1 of 3 (Forensic Precheck → Phase 0 → Phase 1 → Phase 2 → Phase 3) is **COMPLETE** with all build, contract, bundler, Node.js (51/51), and JVM unit test (115/115) gates green and Debug APK assembled cleanly.

Recommended first checks on physical Android hardware before Package 2 visual/editorial rollout:
1. Install `app/build/outputs/apk/debug/app-debug.apk` on an Android 10+ (API 29+) device and run a 60s–180s MP4 export with audio + `AudioEnvelopeAnalyzer` reactive template to verify hardware MediaCodec EGL isolation and BT.709 playback.
2. Verify `FAST_PLAYBACK` (24–30 FPS while playing) vs `REFERENCE` (export-identical when paused) switching via the preview toolbar toggle (`preview_profile_toggle`).
3. Verify `html-sandbox` preview isolation and `AiSettingsOverlay` BYOK-only Gemini/OpenRouter flow with Android Keystore persistence.


---
---

# CodeToVideoStudio v11.5.0 — Package 2 Execution Handoff Ledger
**Edition:** Auteur Cinema & Editorial Masterpiece Edition
**Package Scope:** Package 2 of 3 (Phase 4 → Phase 5 → Phase 6, Android APK ONLY)
**Version Lock:** `versionName=11.5.0` | `versionCode=115` | `contractVersion=11.5.0` | `schemaVersion=115` | `minSdk=29`

---

## 21. Package 2 Execution Summary & Confirmed Design Decisions
- **Timestamp (Completed):** 2026-12-09
- **Confirmed User UX Decisions Implemented:**
  1. **Import Quarantine UX (Phase 5):** Bottom sheet preview (`ImportQuarantineBottomSheet`) with Confirm (`quarantine_confirm_button`), Cancel (`quarantine_cancel_button`), and optional sanitization toggle — active project is never mutated before Confirm.
  2. **Studio Telemetry Visibility (Phase 5):** Compact HUD pill (`telemetry_hud_pill`) expanding into a detailed sheet (`telemetry_detail_sheet`) that explicitly separates **MEASURED** metrics (FPS, frame latency, resolution, WebGL contexts, dropped frames, audio sync drift) from **ESTIMATED** metrics (VRAM, GPU tier, export ETA).
  3. **Code Editor Diagnostics UX (Phase 5):** Synchronized line-number gutter with error/warning markers, line highlights, tap-to-jump diagnostics strip (`editor_diagnostics_strip`), Copy Diagnostic, and Targeted AI Repair trigger.
  4. **PromptComposer Token Budget Overflow (Phase 6):** 8-tier priority composer trims lower-priority examples (Tier 8) and optional style prose (Tier 7) as whole atomic blocks and emits a clear budget warning — NEVER truncates mid-JSON, mid-signature, or mid-contract.

---

## 22. Phase 4 — Deterministic Graphics, GPU Safety, Readback Elimination & Checkpointed Physics
- **Status:** `PASS (Node.js & Bundler Verified) / NOT VERIFIED (On-Device Physical GPU)`
- **Implemented Modules (`scripts/worker_parts/04m0_v115_gpu_and_physics.js` + engine integration, 28-part deterministic bundle `1106635 bytes`, SHA-256 `b22c2467139eacaca5c64cebd46a346420aa9604c825533f3fadebc5959fc508`):**
  - **4.1 GPU Resource Governance (`SceneResourceTracker`):** Tracks geometries, materials, textures, render targets, and shadow maps with explicit `owned` vs `borrowed` policies; idempotent disposal, safe duplicate cleanup, scene replacement invalidation, and context-loss handling.
  - **4.2 Light Pool (`LightRigPool`):** Deterministic light reuse pool enforcing an active light cap and guaranteeing disposed lights are never re-pooled.
  - **4.3 WebGL Context Arbiter (`WebGLContextArbiter`):** Enforces `<= 2` active WebGL contexts simultaneously across Three.js 3D, post-FX, and GLSL Shadertoy with priority eviction and context-loss recovery hooks.
  - **4.4 Single-Pass GPU Readback & Noir-Safe Black Frame Policy:** Replaced per-pixel 1x1 readback loops with a single 32x32 readback pass; eliminated `gl.readPixels` from `isFxGlOutputValid`; preserved intentional dark/noir scenes without false-positive black-frame blocking.
  - **4.5 Checkpointed Deterministic Physics (`CheckpointedPhysicsSolver`):** 60-step checkpointed simulation across `0..180s` eliminating the legacy `~1.5s` chain snap and `~40s` rigid-body freeze while preserving exact scrub determinism (`SceneOutput = F(frame, fps, duration, seed, config, assets)`).
  - **4.6 Preview Quality Profiles (`PreviewQualityProfile`):** Separates `REFERENCE` (export-identical) from `FAST_PLAYBACK` (adaptive reduced resolution/post-FX) without ever modifying export output.
- **Verification:** `tests/phase4_gpu_physics_v115.test.mjs` (**6/6 PASS** inside `node --test tests/*.test.mjs`).

---

## 23. Phase 5 — MVVM Studio Architecture, Safe Persistence, Quarantine, AV-Synced Preview, Telemetry & Editor UX
- **Status:** `PASS (JVM & Debug APK Verified) / NOT VERIFIED (On-Device AudioTrack Jitter & Rotation)`
- **Implemented Files:**
  - `gradle/libs.versions.toml` & `app/build.gradle.kts`: Added `lifecycle-viewmodel-ktx` & `lifecycle-viewmodel-compose` at existing `lifecycle = "2.9.1"` (`signingConfigs` & `minSdk=29` untouched).
  - `app/src/main/AndroidManifest.xml`: Removed blanket `android:configChanges="orientation|screenSize|keyboardHidden"` from `MainActivity` so configuration changes follow real Android MVVM lifecycle.
  - `app/src/main/java/app/codetovideo/studio/core/ProjectRepository.kt`: Added `loadById(projectId)` for `SavedStateHandle` restoration.
  - `app/src/main/java/app/codetovideo/studio/security/SecureWindowGuard.kt`: Centralized ref-counted `SecureWindowRefCounter`, `SecureWindowGuard`, and lifecycle-aware `SecureWindowEffect`; wired into `SecurityCenterModal.kt` and `AiCreatorScreen.kt` (`AiSettingsOverlay`).
  - `app/src/main/java/app/codetovideo/studio/storage/ImportQuarantineManager.kt` & `app/src/main/java/app/codetovideo/studio/ui/ImportQuarantineSheet.kt`: Stages project JSON, scripts, and media images into an isolated quarantine directory, validates size/magic-bytes/SVG sanitization/UTF-8/JSON/`ScriptSecurityScanner`, and enforces atomic Confirm or clean Cancel rollback before touching active project state.
  - `app/src/main/java/app/codetovideo/studio/ui/StudioViewModel.kt`: `ViewModel` + `SavedStateHandle` (`extras.createSavedStateHandle()`), metadata-only immutable `UndoRedoManager` (preserving `ProjectAssetLock` references without cloning binary blobs), debounced cancellable `Dispatchers.IO` `AutosaveCoordinator` with `flushNow()`, and `StudioTelemetrySnapshot` separating Measured vs Estimated metrics.
  - `app/src/main/java/app/codetovideo/studio/render/SyncedPreviewPlayer.kt`: Authoritative `AudioTrackMasterClock` (native `AudioTrack.playbackHeadPosition`), `MonotonicSilentClock`, `AdaptivePreviewFrameScheduler` (tracks dropped frames in `FAST_PLAYBACK` while keeping audio continuous and never altering `REFERENCE`/export), and chunked multi-track VO/BGM/ambience/SFX preview streaming via `StreamingAudioMixer`.
  - `app/src/main/java/app/codetovideo/studio/ui/StudioTelemetryHud.kt`: `StudioTelemetryHudPill` (`telemetry_hud_pill`) expanding to `StudioTelemetryDetailSheet` (`telemetry_detail_sheet`) separating `MEASURED` vs `ESTIMATED`.
  - `app/src/main/java/app/codetovideo/studio/ui/CodeEditorWithDiagnostics.kt`: `EditorDiagnosticLocator` + `CodeEditorWithDiagnostics` with controlled `TextFieldValue`, synchronized line-number gutter, error/warning markers, line highlights, tap-to-jump strip (`editor_diagnostics_strip`), Copy Diagnostic, and Targeted AI Repair action.
  - `app/src/main/java/app/codetovideo/studio/render/WebCanvasRuntime.kt`, `MainActivity.kt`, `StudioProPanels.kt`, `StudioApp.kt`: Event-driven `runtimeTelemetryFlow` (removed `delay(280)` polling & `delay(85)` double-render hack — 0 `delay(` calls remain in `StudioApp.kt`), `withFrameNanos` AV-synced preview loop, `onStop()` pause + autosave flush, and `onDestroy()` clean shutdown.
- **Verification:** `Phase5StudioMvvmAndPreviewTest.kt` (**7/7 PASS** inside `./gradlew :app:testDebugUnitTest`). All Compose UI files remain 100% emoji-free (`StudioCraftV50Test.kt` PASS).

---

## 24. Phase 6 — Auteur Director, PromptComposer, CapabilityManifest, Targeted Self-Repair, Remotion TSX Audit & Contract Automation
- **Status:** `PASS (Python, Node.js, JVM & Debug APK Verified)`
- **Implemented Files:**
  - `app/src/main/java/app/codetovideo/studio/ai/CapabilityManifest.kt`: Parses `runtime-api-contract.json` (`contractVersion=11.5.0`, Three r149, 8 v11 namespaces, legacy APIs, `online.*`, `studio3D.online.*`, `audio.react.*`, verified/forbidden Remotion TSX allowlists) and provides `renderCompactSignatureBlock(track)`, `renderNamespaceSignatures(namespaces)`, and `validateScriptCapabilities(code)` to catch hallucinated `sc.*` methods, ghost APIs, and blocked TSX imports before runtime execution.
  - `app/src/main/java/app/codetovideo/studio/ai/PromptComposer.kt`: 8-tier token-budgeted composer (`CORE_INVARIANTS` → `CAPABILITY_MANIFEST` → `ENGINE_RULES` → `USER_BRIEF` → `FOCUSED_CODE_SLICE` → `STRUCTURED_DIAGNOSTICS` → `STYLE_DKV_GUIDELINES` → `REFERENCE_EXAMPLES`) replacing blind `.take(22_000)` truncation; drops Tier 8 then Tier 7 atomically with explicit budget warning, never cutting mid-JSON/signature/contract; includes `TargetedRepairSliceExtractor`.
  - `app/src/main/java/app/codetovideo/studio/ai/AiVideoDirector.kt`: Upgraded with explicit `AiDirectorStage` pipeline, `CapabilityManifest` + `PromptComposer` integration, multi-stage `diagnoseCode(...)`, targeted self-repair via `TargetedRepairSliceExtractor` + `repairTargeted(...)`, and preserved BYOK-only Keystore security (zero `INSTANT_PROXY`, zero secret leakage).
  - `app/src/main/java/app/codetovideo/studio/ai/MasterPromptV50.kt`: Updated stale `schemaVersion: 100` mentions to `115`; restricted Remotion TSX prompt strictly to empirically verified offline modules; added modular track builders (`buildCoreInvariantsSection`, `buildEngineRulesSection`, `buildStyleDkvSection`, `buildReferenceExamplesSection`) preserving 100% backward compatibility.
  - `app/src/main/java/app/codetovideo/studio/core/ProjectMetadataParser.kt`: Fixed real schema-version lock bug caught by Phase 6 tests (`require(version in 1..100)` → `require(version in 1..115)`, default `115`).
  - `scripts/verify_contract_and_docs.py` & `.github/workflows/android-apk.yml`: Added automated parity & zero-hallucination checker verifying SHA-256 parity, version lock (`11.5.0`/`115`/`minSdk=29`), contract-to-engine & `SKILL.md` coverage, zero hallucinated `sc.<ns>.<method>` references, zero `schemaVersion: 100` drift, and APK asset exclusion of handoff docs; wired into `.github/workflows/android-apk.yml` (Step 9b).

### Empirical Remotion TSX Offline Reality Audit (Measured in Node.js VM Sandbox)
| Component / Metric | Measured Value | Status |
|---|---|---|
| `app/src/main/assets/libs/sucrase.min.js` | `201.2 KiB` (`window.Sucrase.transform`) | **VERIFIED** |
| `app/src/main/assets/libs/react.production.min.js` | `10.5 KiB` (React 18) | **VERIFIED** |
| `app/src/main/assets/libs/react-dom.production.min.js` | `128.7 KiB` | **VERIFIED** |
| `app/src/main/assets/libs/remotion_shim.js` | `79.3 KiB` (`__remotionRequire`, `__wrapRemotionElement`) | **VERIFIED** |
| `app/src/main/assets/libs/tailwind-offline.js` | `16.7 KiB` | **VERIFIED** |
| Total Offline TSX Runtime Stack | `~436.4 KiB` (100% offline, 0 network calls) | **VERIFIED** |
| Real TSX Transpile + React Tree Determinism (`frame=0,15,30` forward & backward scrub) | `< 50 ms` transpile; byte-identical JSON tree on forward/backward scrub | **PASS** (`phase6_contract_and_tsx_v115.test.mjs`) |
| Verified Offline Module Allowlist | `react`, `react-dom`, `remotion`, `@remotion/transitions` (+ 5 subpaths), `@remotion/shapes`, `@remotion/paths`, `@remotion/noise`, `@remotion/layout-utils`, `@remotion/motion-blur`, `@remotion/google-fonts/*` (5 local fonts), `lucide-react`, `three` | **PASS** |
| Blocked Packages / Imports | `zod`, `@remotion/media`, `@remotion/effects`, `@remotion/fonts`, `@remotion/lottie`, `@remotion/gif`, `http(s)://`, `./`, `../` throw explicit offline diagnostics | **PASS** |

---

## 25. Package 2 Final Verification Command Matrix (PASS vs NOT VERIFIED)

| Check / Gate | Command / Method | Result | Evidence |
|---|---|---|---|
| Bundler Determinism & Drift Check | `python3 scripts/build_studio_engine.py --check` | **PASS** | Exit 0; 28 parts, `1106635 bytes`, SHA-256 `b22c2467139eacaca5c64cebd46a346420aa9604c825533f3fadebc5959fc508` |
| Contract, Docs, Prompt & Engine Parity | `python3 scripts/verify_contract_and_docs.py` | **PASS** | Exit 0; `8 v11 namespaces, 14 canonical methods, SHA-256 synced, 0 hallucinations` |
| Canonical Contract & SKILL.md SHA-256 | `sha256sum runtime-api-contract.json ... SKILL.md ...` | **PASS** | Exact byte-for-byte match between root and `app/src/main/assets/docs/` |
| Node.js Runtime, Phase 4 & Phase 6 Suites | `node --test tests/*.test.mjs` | **PASS** | Exit 0; **61 / 61 tests PASS** (0 failed, 0 skipped — up from 51/51) |
| Android JVM Unit Tests (All Phases) | `./gradlew :app:testDebugUnitTest --no-daemon` | **PASS** | Exit 0; **128 / 128 tests PASS** (0 failed, 0 skipped — includes 7 Phase 5 + 5 Phase 6 tests) |
| Android Debug APK Assembly | `./gradlew :app:assembleDebug --no-daemon` | **PASS** | Exit 0; `app/build/outputs/apk/debug/app-debug.apk` built cleanly |
| Applet Compile Verification | `compile_applet` | **PASS** | Build succeeded |
| Scope & Signing Non-Regression Audit | `desktop/`, `build-windows.yml`, `debug.keystore`, `signingConfigs`, `local.properties` | **PASS** | Zero unauthorized modifications; `V11_5_EXECUTION_HANDOFF.md` excluded from `app/src/main/assets/` |
| On-Device Physical GPU FPS / VRAM / WebGL Context Eviction | Requires physical Android device / Emulator GPU | **NOT VERIFIED** | No Android Emulator or ADB available in cloud execution container |
| On-Device `AudioTrack` Hardware Sync Jitter & Scrub Latency | Requires physical Android device audio HAL | **NOT VERIFIED** | Clock math & adaptive scheduler verified on JVM; hardware HAL requires device |
| On-Device Rotation / Process-Kill `SavedStateHandle` & `FLAG_SECURE` Visual Verification | Requires physical Android device / Emulator | **NOT VERIFIED** | `StudioViewModel` + `SecureWindowRefCounter` verified on JVM; live Activity recreation requires device |

---

## 26. Handoff Readiness for Package 3 of 3
Package 2 of 3 (Phase 4 → Phase 5 → Phase 6, Android APK ONLY) is **COMPLETE** with all automated verification gates green (`build_studio_engine.py --check`, `verify_contract_and_docs.py`, `61/61` Node.js tests, `128/128` Android JVM tests, `:app:assembleDebug`, and `compile_applet`). Ready for Package 3 (final polish, release hardening, and physical device QA).

---
---

# CodeToVideoStudio v11.5.0 — Package 3 Execution Ledger & Final Android Release Dossier
**Edition:** Auteur Cinema & Editorial Masterpiece Edition
**Package Scope:** Package 3 of 3 — FINAL (Phase 7 → Phase 8 → Phase 9, Android APK ONLY)
**Version Lock:** `versionName=11.5.0` | `versionCode=115` | `contractVersion=11.5.0` | `schemaVersion=115` | `minSdk=29`
**Timestamp (Completed):** 2026-12-09

---

## 27. Confirmed Package 3 Design Decisions
1. **Sculpted Mannequin Default Material Preset:** `warm_wood` (warm sculpted wood with brushed brass joints) when `sc.rig.createSculptedMannequin` is invoked without an explicit material preset.
2. **Preview vs Reference / Export Scaling:** `FAST_PLAYBACK` scales procedural PBR synthesis to `256px` and instanced meadow density to `50%`; `REFERENCE` and Export always synthesize full `512px` PBR maps and `100%` foliage density without altering deterministic seed layout.
3. **Golden Masterpiece Gallery Integration:** All 5 verified executable Golden Masterpiece examples (4 JS + 1 offline Remotion TSX) live in `SKILL.md` (mirrored to `app/src/main/assets/docs/skill.md`), automated regression tests, AND `StudioTemplatesV115.kt` wired directly into the `StudioApp.kt` template gallery.

---

## 28. Phase 7 — Auteur 3D Engine (Module A), Editorial 2D Engine (Module B), Contract, SKILL.md & AI Sync
- **Status:** `PASS (Bundler, Contract, Node.js, Android JVM & Debug APK Verified)`
- **Module A — Director-Grade Auteur 3D Engine (`scripts/worker_parts/04m6_v115_auteur_3d.js`, bundled into `app/src/main/assets/web/studio-engine.js`):**
  - `sc.mat`: `createProceduralPBR` (`warm_wood`, `terracotta`, `travertine`, `linen`, `silk`, `brass`, `botanical_leaf`, `plaster` with deterministic 64×64 FBM lattice + full-res analytical rings/weave/veins at 512px REFERENCE / 256px FAST_PLAYBACK) and `createStylizedToon` (quantized stepped cel shading + crisp specular/rim accents).
  - `sc.light`: `createAtmosphereRig` (`golden_hour_meadow`, `chiaroscuro_stairs`, `botanical_greenhouse`, `editorial_cyclorama`, `moonlit_atelier` with single-exposure compliance via `configureRendererColorPipeline`).
  - `sc.env`: `createGroundedMeadow` (seeded instanced curved blades, 100% REFERENCE / 50% FAST_PLAYBACK, wind sway, clean disposal) and `createArchitecturalStairs` (piecewise analytic `sampleSurface(x, z)` + riser-safe `evaluateWalkCycle`).
  - `sc.rig`: `createSculptedMannequin` (`warm_wood` default + brass joints, articulated 2-bone IK limbs with canonical `+Y -> -Y` bind alignment, ground-locked feet) and `applyWalkCycle` (deterministic stride/pelvis/swing solver).
  - `sc.cloth`: `createDrapedGarment` (60-step checkpointed Verlet cloth anchored to mannequin/garment collar with deterministic scrub identity across 0–180s).
  - `sc.cam`: `createCinemaShot` (dolly/orbit/crane/rack-focus/riser-safe director shots).
- **Module B — Pro Editorial & Kinetic 2D Engine (`scripts/worker_parts/04m7_v115_editorial_2d.js`, wired into `04m2`, `04m3`, `04m5`, `04d`, `05_studio_2d_entry.js`):**
  - `layout`: `createGrid`, `drawBlueprintGuides`, `drawSpecimenCaption` (Swiss 6/12-column responsive layout + safe-zone-aware editorial captions).
  - `type`: `splitText`, `drawKineticLine`, `drawEditorialHeadline` (per-word/per-char kinetic choreography with `PLAYFAIR` / `JAKARTA` / `INTER` / `MONO` support).
  - `vec2d`: `morphPaths` (topology-aware resampling), `drawTrimPath`, `drawOrganicInkStroke`.
  - `fx`: `motionBlurPass` (multi-subframe shutter blur with `E_FX_INVALID_DRAWFN` guard), `prismEdge`, `liquidGlassCard` (safe HUD marking, zero E201 conflicts).
- **Contract, `SKILL.md`, Templates & AI Synchronization:**
  - `runtime-api-contract.json` & `app/src/main/assets/docs/runtime-api-contract.json` (byte-identical): `contractVersion=11.5.0`, **13 `v11Namespaces` / 29 3D+HUD methods**, **4 `editorial2dNamespaces` / 10 2D methods**, full offline Remotion TSX allowlist.
  - `SKILL.md` & `app/src/main/assets/docs/skill.md` (byte-identical): Documents all 13 `sc.*` + 4 Editorial 2D namespaces, Anti-Slop Checklist (`## 7`), 5 Verified Executable Golden Masterpieces (`## 8`), and Hybrid Online Asset System (`## 9`).
  - `app/src/main/java/app/codetovideo/studio/core/StudioTemplatesV115.kt` & `StudioApp.kt`: Registers all 5 Golden Masterpiece templates (`GOLDEN_01_EDITORIAL_SWISS_KINETIC`, `GOLDEN_02_GOLDEN_HOUR_MEADOW`, `GOLDEN_03_CHIAROSCURO_STAIRS`, `GOLDEN_04_BOTANICAL_SPECIMEN`, `GOLDEN_05_REMOTION_TSX_COMPOSITION`) in the Studio template gallery with zero emojis in Compose UI.
  - `CapabilityManifest.kt`, `MasterPromptV50.kt`, `Phase6AiAndContractV115Test.kt`, and `scripts/verify_contract_and_docs.py`: Synchronized to all 13 `v11Namespaces` + 4 `editorial2dNamespaces` with zero ghost APIs or hallucinations.

---

## 29. Phase 8 — Full Regression, 300-Frame GPU Soak, 0–180s Physics Identity & 11 Failure-Injection Matrix
- **Test Suites Added & Executed:**
  1. `tests/phase7_auteur_and_editorial_v115.test.mjs` (**3/3 PASS**): Full contract conformance across all 13 `sc.*` + 4 editorial 2D APIs, `FAST_PLAYBACK` vs `REFERENCE` scaling, error codes (`E_LAYOUT_INVALID_DIMENSIONS`, `E_VEC2D_INVALID_PATH`, `E_FX_INVALID_DRAWFN`), multi-frame functional execution of `DEFAULT_SOURCE` + ALL 5 Golden Masterpieces (frame 0, mid, final, random seek, repeat, resize, restart), and Audio SoA v2 + Bridge Security checks.
  2. `tests/phase8_soak_and_failure_v115.test.mjs` (**3/3 PASS**):
     - **300-Frame Controlled 3D GPU Memory Soak:** PBR + InstancedMesh + Toon + ShadowMap + Verlet Cloth + simulated `webglcontextlost` -> **`Δtextures=0`, `Δgeometries=0`, `ΔshadowMaps=0`**, zero leaked resources.
     - **0–180s (10,800-Step) Physics Random-Scrub Identity:** Sequential vs random seek vs reverse scrub vs repeated frame vs cold/warm checkpoint produce bit-exact vertex positions.
     - **JS Runtime Failure-Injection:** #1 Invalid GLSL, #2 WebGL Context Loss, #9 Invalid Bridge/PostMessage, #10 Stale Session Token, #11 OOM/LRU Pressure.
  3. `app/src/test/java/app/codetovideo/studio/Phase8FailureInjectionAndReleaseTest.kt` (**7/7 PASS**):
     - **Android JVM Failure-Injection:** #3 Bridge Timeout/Watchdog, #4 Render Process Death / Recovery, #5 Audio Mix Failure (`AudioRenderException` + `audioFailureRetryAction` with `includeAudio = false`, never silent mute), #6 Asset Size Overflow (`BoundedInputStream` + `ImportQuarantineManager` rejection), #7 Corrupt Project Metadata graceful fallback, #8 Offline Pre-Flight Kill-Switch / Vault fallback, #10 Stale Session Rejection, #11 Bounded Undo/Redo under memory pressure.
     - **Release Gate Enforcement:** `AppVersion.FULL == "v11.5.0"`, `versionName = "11.5.0"`, `versionCode = 115`, `minSdk = 29`, all 5 Golden templates (`schemaVersion: 115`, zero `Math.random()`, zero `fetch()`), `StudioApp.kt` gallery wiring, and contract parity.

---

## 30. Phase 9 — Final Android Release Gate & Integrity Digests

### Canonical File & Artifact SHA-256 Digests
| Artifact | Size | SHA-256 | Parity |
|---|---|---|---|
| `runtime-api-contract.json` | canonical | `ab2047f74cc0d81b02370c34b9b467db76edf37ace7a585100d352ae35c2d905` | **MATCH** |
| `app/src/main/assets/docs/runtime-api-contract.json` | mirror | `ab2047f74cc0d81b02370c34b9b467db76edf37ace7a585100d352ae35c2d905` | **MATCH** |
| `SKILL.md` | canonical | `909921c63f29ae8eb8ca411586647f8a5943fde8b7857c2113732f5b9482b04c` | **MATCH** |
| `app/src/main/assets/docs/skill.md` | mirror | `909921c63f29ae8eb8ca411586647f8a5943fde8b7857c2113732f5b9482b04c` | **MATCH** |
| `app/src/main/assets/web/studio-engine.js` | `1,255,767 bytes` (30 parts) | `aa7c95c097debf55cac79b3632d543575e710505b8c3a47cea37dad5d0c1765d` | **LOCKED** |
| `app/build/outputs/apk/debug/app-debug.apk` | `37 MB` | `fe1a3ca22af0aa180ac3642000bd021e206f641174599d421d0115010a3e4a42` | **BUILT** |

### Final Verification Matrix (Honest Environment Separation)

| Environment / Gate | Command / Method | Status | Evidence |
|---|---|---|---|
| **Bundler Determinism** | `python3 scripts/build_studio_engine.py --check` | **PASS** | Exit 0; byte-identical 30-part bundle (`1,255,767 bytes`) |
| **Contract, Docs & Anti-Hallucination Gate** | `python3 scripts/verify_contract_and_docs.py` | **PASS** | Exit 0; 13 v11 namespaces / 29 methods + 4 editorial2D / 10 methods, SHA-256 synced, 0 hallucinations |
| **Node.js Runtime, Phase 4/6/7/8 & Soak Suites** | `node --test tests/*.test.mjs` | **PASS** | Exit 0; **67 / 67 tests PASS** (0 failed, 0 skipped; 300-frame soak + 0–180s physics + 5 Golden Masterpieces + JS failure injections) |
| **Android JVM Unit Test Suite (All 26 Test Classes)** | `./gradlew :app:testDebugUnitTest --no-daemon` | **PASS** | Exit 0; **135 / 135 tests PASS** (0 failed, 0 errors; includes `Phase8FailureInjectionAndReleaseTest` 7/7, `DocsDriftAndRegressionTest` 6/6, `StudioCraftV50Test` 6/6) |
| **Android Debug APK Assembly** | `./gradlew :app:assembleDebug --no-daemon` | **PASS** | Exit 0; `app/build/outputs/apk/debug/app-debug.apk` (`37M`) |
| **AI Studio Applet Build Gate** | `compile_applet` | **PASS** | Build succeeded cleanly |
| **Scope, Signing & Hygiene Lock** | Version lock + asset audit + file boundary check | **PASS** | `versionName="11.5.0"`, `versionCode=115`, `minSdk=29`; `desktop/`, `.github/workflows/build-windows.yml`, `debug.keystore`, `signingConfigs`/`buildTypes` untouched; no `local.properties`; `V11_5_EXECUTION_HANDOFF.md` excluded from `app/src/main/assets/` |
| **Physical Android GPU / Adreno / Mali Hardware Soak** | Real device WebGL2 VRAM, shader compilation, thermal throttling | **NOT VERIFIED** | Cloud build environment has no ADB or physical Android GPU/emulator |
| **Physical Hardware `MediaCodec` H.264/AAC Export** | Real Android MediaCodec/MediaMuxer end-to-end MP4 file playback | **NOT VERIFIED** | Encoder/muxer contracts & failure paths verified on JVM; real hardware codec surface requires device |
| **Physical `AudioTrack` Audition Sync & `WebView` `onRenderProcessGone`** | Live Android Audio HAL jitter, Activity rotation/process-kill, live Chromium renderer crash | **NOT VERIFIED** | Clock math, `SavedStateHandle`, and recovery contracts verified on JVM; live OS integration requires device |

---

## 31. Final Android Release Readiness Verdict
- **Verdict:** **PASS WITH VERIFIED LIMITATIONS (Android APK `v11.5.0`, `versionCode=115`, `contractVersion=11.5.0`, `schemaVersion=115`, `minSdk=29`).**
- **Automated Gate Score:** **202 / 202 automated tests PASS** (`67/67` Node.js runtime/soak/failure tests + `135/135` Android JVM unit tests), `build_studio_engine.py --check` PASS, `verify_contract_and_docs.py` PASS, `:app:assembleDebug` PASS, `:app:assembleRelease` (R8/ProGuard + `lintVitalRelease`) PASS, and `compile_applet` PASS.
- **No Auto-Commit / No Auto-Publish:** Repository changes remain local and clean for final review and on-device QA sign-off.

---
---

# CODETOVIDEOSTUDIO v11.5.0 — FINAL IMPLEMENTATION DOSSIER (ANDROID APK ONLY)
**Edisi:** Auteur Cinema & Editorial Masterpiece Edition
**Kunci Versi:** `versionName=11.5.0` | `versionCode=115` | `contractVersion=11.5.0` | `schemaVersion=115` | `minSdk=29` | `targetSdk=36` | `compileSdk=36`
**Tanggal Penutupan Gate:** 2026-12-09
**Release Readiness Status Akhir:** **`PASS WITH VERIFIED LIMITATIONS`**

---

## 1. Executive Summary
CodeToVideoStudio **v11.5.0** (*Auteur Cinema & Editorial Masterpiece Edition*) menyelesaikan seluruh rangkaian transformasi Android-Only dari **Phase 0 hingga Phase 9** (Package 1, 2, dan 3) secara penuh, deterministik, dan teraudit:
- **Fondasi & Integritas Media/Keamanan (Package 1 / Phase 0–3):** Kunci kontrak silang Kotlin↔JS (`AudioEnvelopeAnalyzer` SoA v2, 6 penyelarasan API kanonik), `StreamingAudioMixer` 4096-frame (`< 8 MiB` pada 180s), pengerasan `MediaCodecSurfaceEncoder` (tanpa `eglTerminate` pada `EGL_DEFAULT_DISPLAY`, pemisahan `finish()` vs `release()`, monotonic PTS + BT.709), `BridgeProtocolV2` (`< 2 KB/frame` `CompactPreviewDelta`), `WebViewLifecycleManager` (state machine + 10-step `onRenderProcessGone` recovery), penutupan `window.studioNative` ke closure privat, isolasi `html-sandbox` (`<iframe sandbox="allow-scripts" srcdoc>` tanpa `allow-same-origin` + nonce `postMessage`), pembersihan total `INSTANT_PROXY` (BYOK-only Keystore AES-256-GCM), dan streaming SHA-256 `VaultCacheManager`.
- **Grafis Deterministik, MVVM Studio & Zero-Hallucination AI (Package 2 / Phase 4–6):** `SceneResourceTracker`, `LightRigPool`, `WebGLContextArbiter` (`<= 2` konteks), eliminasi readback 1×1, `CheckpointedPhysicsSolver` (60-step checkpoint 0–180s), `PreviewQualityProfile` (`FAST_PLAYBACK` vs `REFERENCE`), arsitektur MVVM sejati (`StudioViewModel` + `SavedStateHandle`, penghapusan `android:configChanges` blanket), `ImportQuarantineManager`, `SyncedPreviewPlayer`, HUD Telemetry (Measured vs Estimated), Code Editor gutter + diagnostics strip, `CapabilityManifest`, `PromptComposer` 8-tier, audit empiris Remotion TSX 100% offline, dan gerbang otomatis `verify_contract_and_docs.py`.
- **Ekspansi Auteur Cinema, Soak 300-Frame & Final Release Gate (Package 3 / Phase 7–9):** Modul Auteur 3D (`04m6_v115_auteur_3d.js`: PBR prosedural 8 material, Toon, 5 Atmosphere Rigs, Grounded Meadow, Architectural Stairs, Sculpted Mannequin default `warm_wood` + brass joints, Verlet Draped Garment, Cinema Shots), Modul Editorial 2D (`04m7_v115_editorial_2d.js`: `layout`, `type`, `vec2d`, `fx`), 5 Golden Masterpiece Examples terverifikasi penuh (4 JS + 1 Remotion TSX) tersinkron di `SKILL.md`, tes otomatis, dan galeri `StudioTemplatesV115.kt`, soak 300-frame GPU (`Δtextures=0, Δgeometries=0, ΔshadowMaps=0`), identitas fisika 0–180s (10.800 step), 11 skenario failure-injection, serta inspeksi biner Debug APK (`apksigner` v2 PASS) & Release R8/ProGuard + `lintVitalRelease` PASS.
- **Alasan Status `PASS WITH VERIFIED LIMITATIONS`:** Seluruh **202/202** pengujian otomatis (67 Node.js + 135 Android JVM), bundler `--check`, paritas kontrak/dokumen SHA-256, Debug APK, dan Release R8/ProGuard lulus **100% (0 gagal)**. Namun environment build cloud tidak memiliki perangkat Android fisik / Emulator / ADB maupun eksekusi runner GitHub Actions jarak jauh, sehingga pengujian perangkat keras nyata (VRAM GPU Adreno/Mali, encoding hardware `MediaCodec` MP4, jitter `AudioTrack` HAL, crash live Chromium `onRenderProcessGone`, signing produksi dengan secret CI, dan eksekusi live GitHub Actions) tetap ditandai **`NOT VERIFIED`** secara jujur.

---

## 2. Phase 0–9 Execution Ledger

| Phase | Cakupan Utama | Artefak Kunci | Hasil Verifikasi Otomatis | Batas / `NOT VERIFIED` |
|---|---|---|---|---|
| **Phase 0** | CI Integrity, Gradle Wrapper Lock, Canonical `SKILL.md`, Dead Artifact Purge | `scripts/build_studio_engine.py --check`, `.github/workflows/android-apk.yml`, `/SKILL.md`, hapus 4 artefak mati | **PASS** (`--check` exit 0, 0 dead refs) | Live GitHub Actions runner (`NOT VERIFIED`) |
| **Phase 1** | Kontrak Lintas-Bahasa v11.5.0, Audio SoA v2, 6 API Kanonik, Version Lock | `AudioEnvelopeAnalyzer.kt`, `04m1`–`04m3`, `05_studio_2d_entry.js`, `runtime-api-contract.json`, `StudioProject.kt` | **PASS** (`AudioEnvelopeSoaV2Test` 6/6, `contract_v115_conformance` PASS) | — |
| **Phase 2** | Hardware-Safe MediaCodec, Streaming Audio Mixer, Storage Hardening | `StreamingAudioMixer.kt`, `MediaCodecSurfaceEncoder.kt`, `RenderController.kt`, `MediaAssetRepository.kt`, `ProjectRepository.kt` | **PASS (JVM)** (`StreamingAudioMixerTest` 4/4, `MediaPipelineV115Test` 8/8) | Hardware `MediaCodec` + EGL surface pada perangkat fisik (`NOT VERIFIED`) |
| **Phase 3** | Bridge V2 (`< 2 KB`), WebView Recovery, Private `studioNative`, HTML Sandbox, Vault/BYOK | `BridgeProtocolV2.kt`, `WebViewLifecycleManager.kt`, `studio.js`, `04k_omni_router.js`, `NetworkMode.kt`, `VaultCacheManager.kt`, `SecureKeyVault.kt` | **PASS (JVM + Node)** (`BridgeV2AndLifecycleTest` 9/9, `SecurityAndVaultV115Test` 6/6, `sandbox_and_bridge_v115` 4/4) | Live Chromium `onRenderProcessGone` & TEE Keystore perangkat fisik (`NOT VERIFIED`) |
| **Phase 4** | GPU Resource Tracker, Light Pool, Context Arbiter (`<=2`), Single-Pass Readback, Checkpointed Physics, Preview Profiles | `scripts/worker_parts/01b_gpu_governance.js`, integrasi `04d*`/`04m*`, `tests/phase4_gpu_and_physics_v115.test.mjs` | **PASS (Node)** (`phase4_gpu_and_physics_v115` 6/6) | VRAM & thermal FPS pada GPU Adreno/Mali fisik (`NOT VERIFIED`) |
| **Phase 5** | MVVM `StudioViewModel` + `SavedStateHandle`, Quarantine Impor, Synced Preview, Telemetry HUD, Editor Diagnostics | `StudioViewModel.kt`, `ImportQuarantineManager.kt`, `ImportQuarantineSheet.kt`, `SyncedPreviewPlayer.kt`, `StudioTelemetryHud.kt`, `CodeEditorWithDiagnostics.kt`, `SecureWindowGuard.kt`, `AndroidManifest.xml` | **PASS (JVM)** (`Phase5StudioMvvmAndPreviewTest` 8/8, `StudioCraftV50Test` 6/6 zero-emoji) | Jitter `AudioTrack` HAL & rotasi/process-kill perangkat fisik (`NOT VERIFIED`) |
| **Phase 6** | `CapabilityManifest`, `PromptComposer` 8-Tier, Targeted Repair, Remotion TSX Offline Audit, Parity Gate | `CapabilityManifest.kt`, `PromptComposer.kt`, `AiVideoDirector.kt`, `MasterPromptV50.kt`, `ProjectMetadataParser.kt`, `scripts/verify_contract_and_docs.py` | **PASS (Python + Node + JVM)** (`verify_contract_and_docs.py` exit 0, `phase6_contract_and_tsx_v115` 4/4, `Phase6AiAndContractV115Test` 5/5) | Pemanggilan API LLM BYOK live memerlukan API key pengguna (`NOT VERIFIED`) |
| **Phase 7** | Auteur 3D (`04m6`), Editorial 2D (`04m7`), 5 Golden Masterpiece Examples, Galeri `StudioTemplatesV115`, Sinkron AI & Kontrak | `04m6_v115_auteur_3d.js`, `04m7_v115_editorial_2d.js`, `StudioTemplatesV115.kt`, `StudioApp.kt`, `SKILL.md`, `runtime-api-contract.json` | **PASS (Bundler + Node + JVM)** (`phase7_auteur_and_editorial_v115` 3/3, `DocsDriftAndRegressionTest` 6/6) | Render visual GPU fisik & persepsi estetika pada layar perangkat (`NOT VERIFIED`) |
| **Phase 8** | Regresi Penuh, Soak GPU 300-Frame, Fisika 0–180s Random-Scrub, 11 Failure-Injection | `tests/phase8_soak_and_failure_v115.test.mjs`, `Phase8FailureInjectionAndReleaseTest.kt` | **PASS (Node + JVM)** (`phase8_soak_and_failure_v115` 3/3, `Phase8FailureInjectionAndReleaseTest` 7/7) | Soak 300-frame & crash-injection pada WebView Chromium fisik (`NOT VERIFIED`) |
| **Phase 9** | Inspeksi Biner Debug & Release APK, Verifikasi Mode Offline, 24-Domain Gate, 10-Point DoD, 20 Rules & Dossier Akhir | `app-debug.apk`, `app-release-unsigned.apk`, `V11_5_EXECUTION_HANDOFF.md` | **PASS (Build/APK/Offline/202 Tests)** | Hardware QA perangkat Android 10+, signing rilis CI, & live GitHub Actions (`NOT VERIFIED`) |

---

## 3. F-001 s.d. F-020 Status Table

| ID | Fokus Temuan | Perbaikan Utama | Pengujian Regresi | Status |
|---|---|---|---|---|
| **F-001** | Ketidakcocokan format Audio Envelope Kotlin vs JS | Skema kanonik SoA v2 (`version: 2`, `format: "soa"`, silence `== 0.0`, clamp `[0,1]`) + adapter backward-compat AoS v1 di JS | `AudioEnvelopeSoaV2Test` (6/6), `audio_envelope_v115` | **PASS** |
| **F-002** | Bundler tanpa `--check` & CI Android lemah | Tambah mode read-only `build_studio_engine.py --check` & workflow CI 11+1 step memakai `./gradlew` | `build_studio_engine.py --check`, audit YAML | **PASS** |
| **F-003** | `eglTerminate` shared display & bug muxer/PTS | Hapus `eglTerminate` pada `EGL_DEFAULT_DISPLAY`, pisah `finish()` vs `release()`, jaga `BufferInfo.flags`, monotonic PTS, BT.709 fallback | `MediaPipelineV115Test` (8/8) | **PASS (JVM) / NOT VERIFIED (HW)** |
| **F-004** | Drift 6 API kanonik v11 terhadap kontrak | Penyelarasan penuh `solve2Bone`, `createMannequin`, `lockFootToGround`, `distribute`, `createDrapedSkirt`, `applyShot` + alias legacy | `contract_v115_conformance`, `engine_v11_cinema` | **PASS** |
| **F-005** | `window.studioNative` terekspos & payload bridge membengkak | Closure privat + freeze `window.studioNative = undefined`, `BridgeProtocolV2` + `setProjectSession` + `CompactPreviewDelta` `< 2 KB/frame` | `BridgeV2AndLifecycleTest` (9/9), `sandbox_and_bridge_v115` | **PASS** |
| **F-006** | `onRenderProcessGone` hang & Pre-Flight fail-open | `WebViewLifecycleManager` (`StateFlow`, 10-step crash recovery) & Pre-Flight fail-closed (`allowExport=false`) | `BridgeV2AndLifecycleTest`, `sandbox_and_bridge_v115` | **PASS (JVM/Node) / NOT VERIFIED (Device)** |
| **F-007** | `html-sandbox` DOM injection & `p5-native` recompilation | `<iframe sandbox="allow-scripts" srcdoc>` (tanpa `allow-same-origin`), CSP ketat, nonce `postMessage` local vault bridge, `__omniP5Cache` | `sandbox_and_bridge_v115`, `WebViewIsolationTest` | **PASS** |
| **F-008** | OOM mixer audio buffer timeline penuh (~150+ MB) | `StreamingAudioMixer` chunked 4096-frame (`< 8 MiB` @ 180s) dengan reverb, ducking, DC blocker & limiter kontinu | `StreamingAudioMixerTest` (4/4) | **PASS** |
| **F-009** | `NetworkModeManager.initialize()` menghapus listener lama | Salin snapshot listener via `snapshotListeners()` + deduplikasi + `clearListeners()` | `SecurityAndVaultV115Test` (6/6) | **PASS** |
| **F-010** | `VaultCacheManager` membaca file penuh ke RAM & tulis index sinkron | Streaming `DigestInputStream` 64 KB + debounced 250ms atomic index persistence + `flushIndexNow()` | `SecurityAndVaultV115Test`, `PathTraversalAndLruCacheTest` | **PASS** |
| **F-011** | Root `/SKILL.md` hilang & versi tertinggal di 11.0.0 | Promosi `/SKILL.md`, upgrade kontrak & mirror `11.5.0` byte-identik | `DocsDriftAndRegressionTest`, `verify_contract_and_docs.py` | **PASS** |
| **F-012** | Artefak mati (`renderer-worker.js`, `MasterPromptV21/30/40`) | Migrasi tes legacy ke `MasterPromptV50` & penghapusan bersih 4 file + `isRgbaFrameMostlyBlack` | `CinemaEngineV21Test`, `engine_v31`, grep audit | **PASS** |
| **F-013** | Kegagalan audio diam-diam jadi mute & bitmap preview full-res | `AudioRenderException` + dialog retry video-only (`audioFailureRetryAction` / `includeAudio = false`), preview downsampling `<= 480px` | `MediaPipelineV115Test`, `Phase8FailureInjectionAndReleaseTest` | **PASS** |
| **F-014** | `input.readBytes()` tanpa batas ukuran saat impor media | `BoundedInputStream` streaming dengan `BoundedStreamLimitExceededException(limitBytes)` | `MediaPipelineV115Test`, `Phase8FailureInjectionAndReleaseTest` | **PASS** |
| **F-015** | `Files.move(..., ATOMIC_MOVE)` gagal tanpa fallback | Atomic move dengan fallback `REPLACE_EXISTING` & pembersihan temp file aman | `MediaPipelineV115Test` | **PASS** |
| **F-016** | `DEFAULT_SOURCE` melanggar isolasi layer (`E201`) & `schemaVersion=21` | Urutan `fx.grade` sebelum HUD 2D & `schemaVersion=115` | `contract_v115_conformance`, `phase7_auteur_and_editorial_v115` | **PASS** |
| **F-017** | `AiMode.INSTANT_PROXY` melanggar BYOK-only & residu kredensial | Penghapusan total `INSTANT_PROXY`/`proxyUrl`, Keystore `SecureKeyVault`, `CharArray` zeroing di `finally` | `SecurityAndVaultV115Test` | **PASS** |
| **F-018** | Tidak ada pemisahan profil preview cepat vs referensi ekspor | `PreviewProfile` (`FAST_PLAYBACK` saat play, `REFERENCE` saat pause/scrub) + toggle manual `preview_profile_toggle` | `BridgeV2AndLifecycleTest`, `phase4_gpu_and_physics_v115` | **PASS (JVM/Node) / NOT VERIFIED (Device FPS)** |
| **F-019** | `minSdk=26`, `versionCode=110`, guard API 26–28 mati | Kunci `minSdk=29`, `versionCode=115`, `versionName="11.5.0"`, pembersihan guard mati, `signingConfigs` utuh | `DocsDriftAndRegressionTest`, `aapt2` manifest dump | **PASS** |
| **F-020** | Pembuktian aturan backup exclusion & allowlist/anti-SSRF | `allowBackup=false`, `backup_rules.xml`, `data_extraction_rules.xml`, `DomainAllowlist` & `AntiSsrfTest` tervalidasi | `DomainAllowlistAndRedirectTest`, `AntiSsrfTest`, `SecurityAndVaultV115Test` | **PASS** |

---

## 4. Complete File Change Register (Package 1 + 2 + 3)

### A. Berkas Baru yang Dibuat
- **Dokumentasi & Gerbang Otomatis:**
  - `/SKILL.md` (kanonik, dipromosikan & diperluas ke v11.5.0 + 5 Golden Masterpieces + Hybrid v11.5)
  - `/V11_5_EXECUTION_HANDOFF.md` (ledger lengkap Package 1–3 + Final Dossier; dikecualikan dari aset APK)
  - `/scripts/verify_contract_and_docs.py`
- **Engine JS Modular (`scripts/worker_parts/`):**
  - `/scripts/worker_parts/01b_gpu_governance.js` (`SceneResourceTracker`, `LightRigPool`, `WebGLContextArbiter`, `CheckpointedPhysicsSolver`, `PreviewQualityProfile`)
  - `/scripts/worker_parts/04m6_v115_auteur_3d.js` (Modul A Auteur 3D)
  - `/scripts/worker_parts/04m7_v115_editorial_2d.js` (Modul B Editorial & Kinetic 2D)
- **Android Kotlin Main (`app/src/main/java/app/codetovideo/studio/`):**
  - `ai/CapabilityManifest.kt`, `ai/PromptComposer.kt`
  - `core/StudioTemplatesV115.kt`
  - `render/BridgeProtocolV2.kt`, `render/StreamingAudioMixer.kt`, `render/SyncedPreviewPlayer.kt`, `render/WebViewLifecycleManager.kt`
  - `security/SecureWindowGuard.kt`
  - `storage/ImportQuarantineManager.kt`
  - `ui/CodeEditorWithDiagnostics.kt`, `ui/ImportQuarantineSheet.kt`, `ui/StudioTelemetryHud.kt`, `ui/StudioViewModel.kt`
- **Suite Pengujian Baru (Node.js & Android JVM):**
  - `/tests/audio_envelope_v115.test.mjs`, `/tests/contract_v115_conformance.test.mjs`, `/tests/sandbox_and_bridge_v115.test.mjs`, `/tests/phase4_gpu_and_physics_v115.test.mjs`, `/tests/phase6_contract_and_tsx_v115.test.mjs`, `/tests/phase7_auteur_and_editorial_v115.test.mjs`, `/tests/phase8_soak_and_failure_v115.test.mjs`
  - `app/src/test/java/app/codetovideo/studio/AudioEnvelopeSoaV2Test.kt`, `BridgeV2AndLifecycleTest.kt`, `MediaPipelineV115Test.kt`, `Phase5StudioMvvmAndPreviewTest.kt`, `Phase6AiAndContractV115Test.kt`, `Phase8FailureInjectionAndReleaseTest.kt`, `SecurityAndVaultV115Test.kt`, `StreamingAudioMixerTest.kt`

### B. Berkas Eksisting yang Dimodifikasi
- **CI, Build & Konfigurasi:** `/.github/workflows/android-apk.yml`, `/gradle/libs.versions.toml`, `/app/build.gradle.kts` (`signingConfigs` & `buildTypes` utuh), `/app/src/main/AndroidManifest.xml`, `/scripts/build_studio_engine.py`
- **Kontrak, Dokumen & Bundel Web:** `/runtime-api-contract.json`, `/app/src/main/assets/docs/runtime-api-contract.json`, `/app/src/main/assets/docs/skill.md`, `/app/src/main/assets/web/index.html`, `/app/src/main/assets/web/studio.js`, `/app/src/main/assets/web/studio-engine.js` (dibangun ulang deterministik 30 part)
- **Worker Parts Eksisting:** `04d_studio3d_three.js`, `04k_omni_router.js`, `04m1_v11_runtime_core.js`, `04m2_v11_ik_and_rig.js`, `04m3_v11_scatter_mesh_cam.js`, `04m5_v11_post_hud_preflight.js`, `05_studio_2d_entry.js`
- **Android Kotlin Eksisting:** `MainActivity.kt`, `ai/AiVideoDirector.kt`, `ai/MasterPromptV50.kt`, `core/ProjectMetadataParser.kt`, `core/ProjectRepository.kt`, `core/StudioProject.kt`, `net/VaultCacheManager.kt`, `render/AudioEnvelopeAnalyzer.kt`, `render/MediaCodecSurfaceEncoder.kt`, `render/ProceduralAudioEngine.kt`, `render/RenderController.kt`, `render/WebCanvasRuntime.kt`, `security/NetworkMode.kt`, `security/SecretStore.kt`, `security/SecureKeyVault.kt`, `storage/GalleryRepository.kt`, `storage/MediaAssetRepository.kt`, `ui/AiCreatorScreen.kt`, `ui/SecurityCenterModal.kt`, `ui/StudioApp.kt`, `ui/StudioProPanels.kt`, `ui/theme/Theme.kt`
- **Tes Eksisting yang Diselaraskan (tanpa melemahkan assertion):** `CinemaEngineV21Test.kt`, `security/DocsDriftAndRegressionTest.kt`, `tests/engine_v31.test.mjs`, `tests/engine_v50.test.mjs`, `tests/engine_v11_cinema.test.mjs`

### C. Artefak Usang yang Dihapus (Teraudit 0 Caller)
- `/app/src/main/assets/web/renderer-worker.js`
- `/app/src/main/java/app/codetovideo/studio/ai/MasterPromptV21.kt`, `MasterPromptV30.kt`, `MasterPromptV40.kt`
- Helper mati `RenderController.isRgbaFrameMostlyBlack`

### D. Area Terkunci yang Dipastikan TIDAK Tersentuh
- `desktop/` (0 perubahan), `.github/workflows/build-windows.yml` (0 perubahan), `debug.keystore` / `debug.keystore.base64` / `signingConfigs` (0 perubahan), `local.properties` (tidak dibuat).

---

## 5. New Engine Public API Documentation (v11.5.0)

### A. 13 Namespace 3D & HUD (`sc.*` — 29 Metode Kanonik)
1. **`sc.ik`**: `solve2Bone(rootPos, targetPos, len1, len2, poleVector, out)` · `worldToLocalQuaternion(parentWorldQuat, targetWorldQuat)`
2. **`sc.rig`**: `createMannequin(opts)` · `lockFootToGround(footObj, groundY, opts)` · `createSculptedMannequin(opts)` *(default preset `warm_wood` + brass joints, canonical `+Y -> -Y` IK limb bind)* · `applyWalkCycle(rig, t, opts)`
3. **`sc.scatter`**: `distribute(opts)` *(seeded Poisson/grid scatter dengan `minSpacing` & `avoidZones`)*
4. **`sc.mesh`**: `createDrapedSkirt(opts)`
5. **`sc.mat`**: `createProceduralPBR(preset, opts)` *(8 preset: `warm_wood`, `terracotta`, `travertine`, `linen`, `silk`, `brass`, `botanical_leaf`, `plaster`; resolusi `512px` pada `REFERENCE`/Export & `256px` pada `FAST_PLAYBACK`)* · `createStylizedToon(opts)`
6. **`sc.light`**: `createAtmosphereRig(preset, opts)` *(5 preset: `golden_hour_meadow`, `chiaroscuro_stairs`, `botanical_greenhouse`, `editorial_cyclorama`, `moonlit_atelier`; mematuhi single-exposure guard melalui `configureRendererColorPipeline`)*
7. **`sc.env`**: `createGroundedMeadow(opts)` *(kepadatan `100%` pada `REFERENCE`/Export & `50%` pada `FAST_PLAYBACK`)* · `createArchitecturalStairs(opts)` *(permukaan piecewise analitik `sampleSurface(x, z)` + `evaluateWalkCycle` anti-riser-clip)*
8. **`sc.cloth`**: `createDrapedGarment(opts)` *(Verlet cloth dengan 60-step checkpointed solver deterministik across 0–180s)*
9. **`sc.fx`**: `createGlassFractureMaterial(opts)` · `createLightShaft(opts)`
10. **`sc.cam`**: `applyShot(camera, shotConfig, t)` · `createCinemaShot(camera, opts, t)`
11. **`sc.post`**: `configure(opts)` · `getConfig()`
12. **`sc.hud`**: `getSafeZone(W, H, opts)` · `title(ctx, text, opts)` · `subtitle(ctx, text, opts)`
13. **`sc.online`** *(dan `studio3D.online`)*: `loadHDRI`, `setHDRI`, `loadModel`, `addModel`, `loadPBR` *(semua offline-safe dengan fallback prosedural)*

### B. 4 Namespace Editorial & Kinetic 2D (10 Metode Kanonik)
1. **`layout`**: `createGrid(W, H, opts)` *(error: `E_LAYOUT_INVALID_DIMENSIONS`)* · `drawBlueprintGuides(ctx, grid, opts)` · `drawSpecimenCaption(ctx, grid, opts)`
2. **`type`**: `splitText(text, opts)` · `drawKineticLine(ctx, tokens, x, y, t, opts)` · `drawEditorialHeadline(ctx, text, rect, t, opts)`
3. **`vec2d`**: `morphPaths(pathA, pathB, progress, opts)` *(error: `E_VEC2D_INVALID_PATH` / `E_VEC2D_TOO_FEW_POINTS`)* · `drawTrimPath(ctx, points, start, end, opts)` · `drawOrganicInkStroke(ctx, points, opts)`
4. **`fx`**: `motionBlurPass(ctx, drawFn, opts)` *(error: `E_FX_INVALID_DRAWFN`, adaptif `FAST_PLAYBACK` vs `REFERENCE`)* · `prismEdge(ctx, drawFn, opts)` · `liquidGlassCard(ctx, x, y, w, h, opts)` *(menandai layer HUD aman tanpa konflik `E201`)*

---

## 6. Security & Runtime Report
- **Isolasi Bridge & WebView:** `window.studioNative` dikunci di dalam closure IIFE privat `studio.js` dan dibekukan menjadi `undefined` (`writable: false, configurable: false`). Seluruh komunikasi menggunakan `BridgeProtocolV2` dengan validasi `projectSessionId`, `requestId`, `channel`, dan penolakan paket basi (`REJECTED_STALE_SESSION`).
- **Isolasi `html-sandbox` & `p5-native`:** `html-sandbox` dijalankan dalam `<iframe sandbox="allow-scripts" srcdoc="...">` **tanpa `allow-same-origin`**, dengan CSP ketat (`default-src 'none'; connect-src 'none'; frame-src 'none'`), serta jembatan `postMessage` ke local vault (`/vault/`, `/media/`) yang memverifikasi `event.source`, `projectSessionId`, `sessionNonce`, allowlist tipe, dan batas payload `<= 64 KB` (tidak pernah mempercayai opaque origin `"null"` saja). `p5-native` terisolasi dalam scope IIFE dan di-cache di `__omniP5Cache`.
- **AI BYOK-Only & Rahasia:** `AiMode.INSTANT_PROXY` dihapus total; kunci API pengguna disimpan eksklusif di Android Keystore AES-256-GCM (`SecureKeyVault`), dibersihkan via `CharArray` zeroing pada blok `finally`, `FLAG_SECURE` terkelola ref-counted via `SecureWindowGuard`, dan `allowBackup=false` + `usesCleartextTraffic=false` terverifikasi langsung di biner `AndroidManifest.xml` APK.
- **Karantina Impor & Pertahanan Aset:** `ImportQuarantineManager` + `BoundedInputStream` + `AssetPayloadValidator` + `SvgSanitizer` + `DomainAllowlist` + `SsrfValidator` + `VaultCacheManager` (streaming SHA-256 64 KB) memastikan impor/unduhan tidak merusak proyek aktif maupun memicu OOM/path-traversal/SSRF.
- **Zero Remote Script Requirement (Terverifikasi di Biner APK):** Pemindaian langsung pada `app-debug.apk` mengonfirmasi `remote_tags=0` dan `external_cdn_refs=0` di `assets/web/index.html`, `studio.js`, dan `studio-engine.js`, dengan seluruh 10 library offline (`three`, `three-loaders`, `gsap`, `p5`, `react`, `react-dom`, `sucrase`, `remotion_shim`, `tailwind-offline`, `time_virtualizer`), 4 font lokal, dan 24 SFX lokal terpaket di dalam APK.

---

## 7. Memory & Render Performance Report (Measured vs Estimated / Not Verified)

### A. Metrik Terukur Secara Empiris (`MEASURED` — Node.js VM & Android JVM)
| Metrik | Lingkungan Ukur | Hasil Terukur | Target / Batas | Status |
|---|---|---|---|---|
| **Ukuran Bundle `studio-engine.js`** | Python Bundler | `1,255,767 bytes` (30 part, deterministik) | Byte-identical `--check` | **PASS** |
| **Ukuran `app-debug.apk` / `app-release-unsigned.apk`** | Gradle 9.3.1 + R8 | `35,612,285 bytes` (Debug) / `7,055,796 bytes` (Release R8) | R8 + shrinkResources bersih | **PASS** |
| **Working Memory `StreamingAudioMixer` @ 180s** | Android JVM (`StreamingAudioMixerTest`) | `< 8 MiB` (chunk 4096 frame ~32 KB/chunk) | `< 8 MiB` (turun dari ~150+ MiB) | **PASS** |
| **Ukuran Payload Preview `BridgeProtocolV2`** | Android JVM (`BridgeV2AndLifecycleTest`) | `< 2,048 bytes/frame` (`CompactPreviewDelta`) | `< 2 KB/frame` | **PASS** |
| **300-Frame Controlled 3D GPU Soak** | Node.js (`phase8_soak_and_failure_v115`) | `Δtextures=0`, `Δgeometries=0`, `ΔshadowMaps=0` + context-loss recovery | `0` leaked tracked resources | **PASS** |
| **Identitas Fisika 0–180s (10.800 Step)** | Node.js (`phase8_soak_and_failure_v115`) | Bit-exact: sequential == random seek == reverse scrub == cold/warm checkpoint | `0.0` vertex drift | **PASS** |
| **Transpile Remotion TSX Offline (Sucrase + React 18)** | Node.js (`phase6_contract_and_tsx_v115`) | `< 50 ms` transpile, 0 network calls, JSON tree byte-identik saat scrub maju/mundur | 100% offline deterministik | **PASS** |
| **Kecepatan Sintesis PBR Prosedural** | Node.js (`phase7_auteur_and_editorial_v115`) | Lattice 64×64 FBM + analitik penuh (6,2× lebih cepat vs loop FBM per-piksel) | 512px `REFERENCE` / 256px `FAST_PLAYBACK` | **PASS** |
| **Batas WebGL Context Aktif** | Node.js (`phase4_gpu_and_physics_v115`) | Maksimal `<= 2` konteks serentak (`WebGLContextArbiter`) | `<= 2` konteks | **PASS** |

### B. Metrik Estimasi & Belum Terverifikasi di Perangkat Fisik (`ESTIMATED` / `NOT VERIFIED`)
- **VRAM GPU Fisik Adreno / Mali (Android 10+):** Tidak ada klaim "zero VRAM leak on physical GPU" tanpa instrumentasi GPU nyata — **STATUS: `NOT VERIFIED`** (hanya pelacakan deterministik `SceneResourceTracker` di Node.js yang terukur `Δ=0`).
- **FPS Preview Nyata (`FAST_PLAYBACK` 24–30 FPS vs `REFERENCE`) & Thermal Throttling:** Diperkirakan stabil di 540p `FAST_PLAYBACK` (256px PBR, 50% meadow), tetapi belum diukur di GPU mobile fisik — **STATUS: `NOT VERIFIED`**.
- **Throughput Hardware `MediaCodec` H.264/AAC MP4 & Jitter `AudioTrack` HAL:** Logika encoder/muxer/PTS/BT.709 dan master clock lulus di JVM, tetapi eksekusi hardware codec/HAL nyata — **STATUS: `NOT VERIFIED`**.

---

## 8. Final Verification Log (Exact Commands, Environment, Exit Codes, APK & 24-Domain Gates)

### A. Log Perintah Verifikasi Eksak (Container Linux, OpenJDK 21.0.13.1, Python 3.11.2, Node v22.23.5, Gradle 9.3.1, Android SDK 36)
| # | Perintah Eksak | Exit Code | Ringkasan Output |
|---|---|---|---|
| 1 | `python3 scripts/build_studio_engine.py --check` | `0` | Byte-identical 30 part, `1,255,767 bytes`, SHA-256 `aa7c95c097debf55cac79b3632d543575e710505b8c3a47cea37dad5d0c1765d` |
| 2 | `python3 scripts/verify_contract_and_docs.py` | `0` | 13 v11 namespaces / 29 methods, 4 editorial2D / 10 methods, SHA-256 synced, 0 hallucinations |
| 3 | `sha256sum runtime-api-contract.json app/src/main/assets/docs/runtime-api-contract.json SKILL.md app/src/main/assets/docs/skill.md` | `0` | Contract: `ab2047f74cc0d81b02370c34b9b467db76edf37ace7a585100d352ae35c2d905` (match); SKILL: `909921c63f29ae8eb8ca411586647f8a5943fde8b7857c2113732f5b9482b04c` (match) |
| 4 | `node --test tests/*.test.mjs` | `0` | **67 / 67 PASS** (0 fail, 0 skipped, ~28.4s) |
| 5 | `./gradlew :app:testDebugUnitTest --no-daemon` | `0` | **135 / 135 PASS** (26 kelas tes, 0 fail, 0 error) |
| 6 | `./gradlew :app:assembleDebug --no-daemon` | `0` | `app/build/outputs/apk/debug/app-debug.apk` (`35,612,285 bytes`, SHA-256 `0bbfb2f47befe63e20ec8af05a0c0528e370095264650877c4289a1c4f96c333`) |
| 7 | `./gradlew :app:assembleRelease --no-daemon` | `0` | `app/build/outputs/apk/release/app-release-unsigned.apk` (`7,055,796 bytes`, R8 + `shrinkResources` + `lintVitalRelease` PASS, SHA-256 `f4e4d0588c893fb6ca4eeb43779bb93f33cc15498251dd65d8cf98185d203451`) |
| 8 | `compile_applet` | `0` | `Build succeeded - the applet is compiled` |
| 9 | `aapt2 dump badging/xmltree` + `apksigner verify` + Python `zipfile` APK Audit | `0` (Debug) / `1` (Release Unsigned, sesuai desain CI secret) | `package=app.codetovideo.studio`, `versionCode=115`, `versionName=11.5.0`, `minSdkVersion=29`, `targetSdkVersion=36`, `allowBackup=false`, `usesCleartextTraffic=false`, `configChanges=[]`; Debug APK terverifikasi **APK Signature Scheme v2** (`CN=Android Debug`); `MISSING_REQUIRED=[]`, `PACKAGED_FONTS=4`, `PACKAGED_SFX=24`, `FORBIDDEN_APK_ENTRIES=[]`, `REMOTE_SCRIPT_OR_LINK_TAGS_IN_INDEX=[]`, paritas SHA-256 3/3 `True` |
| 10 | Offline VM Bootstrap (`fetch`/`XHR`/`WebSocket` throw) + `OfflineKillSwitchTest` + `HybridRuntimeFallbackTest` | `0` | `OFFLINE_ENGINE_LOAD=OK`, `remote_tags=0`, `external_cdn_refs=0`; offline open/load/2D+3D render/scrub/local SFX/persistence lulus di Node+JVM; ekspor MP4 & AudioTrack offline fisik = `NOT VERIFIED` |

### B. Master Quality Gates (24 Domain)
| # | Domain | Status | Bukti / Catatan Jujur |
|---|---|---|---|
| 1 | Android Build (Debug & Release R8) | **PASS** | `:app:assembleDebug` + `:app:assembleRelease` (`lintVitalRelease` + R8) exit 0; signing produksi di CI (`NOT VERIFIED` lokal) |
| 2 | Kotlin Unit Tests | **PASS** | 135 / 135 PASS di 26 test suite (`:app:testDebugUnitTest`) |
| 3 | Engine Build & `--check` | **PASS** | 30 part deterministik `1,255,767 bytes` exit 0 |
| 4 | Node Runtime & Soak Tests | **PASS** | 67 / 67 PASS di 11 file `tests/*.test.mjs` |
| 5 | 100% API Contract Parity | **PASS** | 13 `v11Namespaces` (29 method) + 4 `editorial2dNamespaces` (10 method) terverifikasi kontrak↔engine↔prompt↔SKILL |
| 6 | `SKILL.md` & Contract SHA-256 Mirrors | **PASS** | Byte-identik antara root, `app/src/main/assets/docs/`, dan isi biner APK |
| 7 | Offline Runtime (No Network) | **PASS (Automated) / NOT VERIFIED (Device Export)** | Zero remote scripts/CDN di APK, VM offline bootstrap PASS, `OfflineKillSwitchTest` + `HybridRuntimeFallbackTest` PASS; ekspor/audisi perangkat fisik `NOT VERIFIED` |
| 8 | Legacy v10/v11 Compatibility | **PASS** | `engine_v31`, `engine_v50`, `engine_v10_stabilization`, `engine_v11_cinema`, `CinemaEngineV21Test`, `StabilizationV10Test` semua PASS |
| 9 | Audio SoA v2 Parity | **PASS** | `AudioEnvelopeSoaV2Test` (6/6) + `audio_envelope_v115` + `phase7_auteur_and_editorial_v115` PASS |
| 10 | WebView Bridge V2 & Lifecycle | **PASS (JVM/Node) / NOT VERIFIED (Device Crash)** | `BridgeProtocolV2` (`<2 KB`), `studioNative` closure, 10-step recovery PASS di JVM/Node; Chromium kill fisik `NOT VERIFIED` |
| 11 | HTML Sandbox & `p5-native` | **PASS** | `<iframe sandbox="allow-scripts" srcdoc>`, 0 `allow-same-origin`, nonce `postMessage`, `__omniP5Cache` PASS |
| 12 | EGL Context Ownership | **PASS (Code/JVM) / NOT VERIFIED (HW EGL)** | `eglTerminate` pada `EGL_DEFAULT_DISPLAY` dihapus & diuji di `MediaPipelineV115Test`; EGL fisik `NOT VERIFIED` |
| 13 | MediaCodec MP4 Pipeline | **PASS (JVM) / NOT VERIFIED (HW Codec)** | `EncoderLifecycleCoordinator`, `MuxerTrackSequencer`, `VideoCapabilityResolver`, BT.709 PASS di JVM; pemutaran MP4 hardware `NOT VERIFIED` |
| 14 | Audio Mixer Memory (`< 8 MiB` @ 180s) | **PASS** | `StreamingAudioMixerTest` (4/4) PASS |
| 15 | WebGL Resource Lifecycle | **PASS (Controlled Soak) / NOT VERIFIED (HW VRAM)** | 300-frame soak `Δtextures/geometries/shadowMaps = 0` + `WebGLContextArbiter <= 2`; VRAM fisik `NOT VERIFIED` |
| 16 | Physics Determinism (0–180s) | **PASS** | 10.800-step random/reverse/cold/warm checkpoint bit-exact (`phase8_soak_and_failure_v115`) |
| 17 | Grounding & IK Alignment | **PASS** | `lockFootToGround`, `createArchitecturalStairs.sampleSurface`, `createSculptedMannequin` canonical `+Y -> -Y` limb bind PASS |
| 18 | Camera Spline / Riser Clearance | **PASS** | `applyShot`, `createCinemaShot`, `evaluateWalkCycle` riser-safe clearance PASS |
| 19 | 2D Editorial & Legacy 2D Regression | **PASS** | `layout`, `type`, `vec2d`, `fx`, `DEFAULT_SOURCE`, dan 6 DKV + 3 Remotion v8 + 5 Golden Masterpieces semua PASS |
| 20 | AI Director & Zero-Hallucination | **PASS (Automated) / NOT VERIFIED (Live BYOK API)** | `CapabilityManifest`, `PromptComposer` 8-tier, `verify_contract_and_docs.py` (0 hallucinations), BYOK Keystore PASS |
| 21 | Studio UX & Android Lifecycle (MVVM) | **PASS (JVM) / NOT VERIFIED (Device Rotation)** | `StudioViewModel` + `SavedStateHandle`, `configChanges=[]`, `ImportQuarantineSheet`, `StudioTelemetryHud`, `CodeEditorWithDiagnostics`, 0 emojis PASS |
| 22 | APK Binary Packaging & Hygiene | **PASS** | `aapt2` + `apksigner` v2 (Debug) + 0 desktop/handoff/keystore/remote tags di dalam APK |
| 23 | Security & Privacy (BYOK, Quarantine, SSRF, Backup) | **PASS** | `SecurityAndVaultV115Test`, `AntiSsrfTest`, `DomainAllowlistAndRedirectTest`, `MagicBytesAndMalwareTest`, `SvgSanitizerTest`, `allowBackup=false` PASS |
| 24 | Android CI Workflow (`.github/workflows/android-apk.yml`) | **NOT VERIFIED (Live Remote Run)** | YAML 11+1 step memakai `./gradlew` & `verify_contract_and_docs.py` teraudit lokal; eksekusi live GitHub Actions menunggu push manual |

### C. 10-Point Definition of Done & 20 Do-Not-Break Rules Audit
- **10-Point Definition of Done:** (1) Version lock `11.5.0`/`115`/`minSdk=29` **PASS**; (2) Engine bundler deterministik `--check` **PASS**; (3) Kontrak & `SKILL.md` SHA-256 mirror **PASS**; (4) 5 Golden Masterpiece Examples tereksekusi nyata + terpasang di galeri **PASS**; (5) 67/67 Node tests + 300-frame soak + 0–180s physics **PASS**; (6) 135/135 Android JVM tests + 11 failure-injection **PASS**; (7) Debug APK terverifikasi `aapt2`/`apksigner` v2 + Release R8/ProGuard bersih **PASS**; (8) Mode offline zero remote script **PASS (Automated)** / device export **NOT VERIFIED**; (9) Keamanan BYOK/Sandbox/Quarantine/Bridge V2 **PASS**; (10) Dossier & handoff lengkap tanpa menghapus histori **PASS**.
- **20 Do-Not-Break Rules:** 100% dipatuhi — 0 perubahan pada `desktop/` & `build-windows.yml`, 0 klaim TSX palsu (hanya allowlist teraudit empiris), 0 placeholder golden example, 0 pelemahan assertion tes, 0 klaim zero-VRAM tanpa instrumentasi fisik, 0 klaim GitHub Actions hijau sebelum dijalankan, 0 auto-commit/push/publish, 0 penghapusan histori handoff, `debug.keystore`/`signingConfigs` utuh, 0 `local.properties`, 0 emoji di Compose UI.

---

## 9. Remaining Engineering Debt
1. **Verifikasi Perangkat Fisik Android 10+ (API 29–36):** Uji langsung `app-debug.apk` di perangkat fisik untuk (a) ekspor MP4 60s–180s via `MediaCodec` + audio `StreamingAudioMixer` + validasi warna BT.709, (b) pengukuran VRAM GPU Adreno/Mali & thermal FPS pada `FAST_PLAYBACK` vs `REFERENCE`, (c) sinkronisasi `AudioTrack` HAL saat scrub cepat, (d) simulasi kill proses renderer WebView (`onRenderProcessGone`), dan (e) rotasi layar / process death `SavedStateHandle` + `FLAG_SECURE`.
2. **Release Signing di CI Secrets:** `app/build.gradle.kts` sengaja tidak menyertakan keystore rilis produksi; tambahkan konfigurasi signing berbasis environment/secrets di GitHub Actions saat menyiapkan rilis Play Store / distribusi publik.
3. **Deprecation Cleanup Minor (Non-Blocking):** Migrasi peringatan compiler Kotlin terkait `LocalClipboardManager` → `LocalClipboard` di `StudioApp.kt` & `StudioProPanels.kt`, serta `WebSettings.databaseEnabled` yang deprecated di `WebCanvasRuntime.kt`.
4. **Live BYOK E2E Smoke Test:** Uji interaktif generasi & targeted self-repair `AiVideoDirector` menggunakan API key Gemini/OpenRouter pengguna nyata di perangkat.

---

## 10. GitHub Actions Post-Sync Checklist
1. **Sinkronisasi Manual ke GitHub:** Commit dan push perubahan secara manual (tidak dilakukan otomatis) dengan memverifikasi `git status` bahwa `desktop/`, `.github/workflows/build-windows.yml`, `debug.keystore`, dan `local.properties` tidak ikut berubah.
2. **Jalankan Workflow `Android APK` (`.github/workflows/android-apk.yml`):** Pastikan seluruh 12 step (Checkout → JDK 17 → Android SDK 36 → Python 3.11 → Node 22 → `build_studio_engine.py --check` → `node --test tests/*.test.mjs` → SHA-256 contract → SHA-256 `SKILL.md` → `verify_contract_and_docs.py` → `./gradlew :app:testDebugUnitTest` → `./gradlew :app:assembleDebug`) lulus hijau di runner `ubuntu-latest`.
3. **Unduh & Arsipkan Artefak CI:** Verifikasi artefak `android-junit-reports` (135/135 PASS) dan `Code-to-Video-Studio-debug` (`app-debug.apk`).
4. **Konfigurasi Signing Rilis (Opsional untuk Distribusi):** Inject `KEYSTORE_BASE64`, `KEYSTORE_PASSWORD`, `KEY_ALIAS`, dan `KEY_PASSWORD` di GitHub Secrets sebelum menandatangani `app-release-unsigned.apk` dengan `apksigner` / `signingConfigs.release`.
5. **Sign-Off QA Perangkat Fisik:** Instal `app-debug.apk` di perangkat Android API 29+, jalankan uji mode pesawat (offline penuh) untuk membuka proyek, merender ke-5 Golden Masterpieces, scrub 0–180s, dan mengekspor MP4 ber-audio sebelum promosi tag `v11.5.0`.


