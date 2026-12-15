# CodeToVideo Studio v12.5.0 — Phase 0 Repository Forensic Audit

**Audit Target:** CodeToVideo Studio v12.0.0 (`versionCode = 120`) → v12.5.0 (`versionCode = 125`)
**Execution Policy:** Restore the Familiar v11.5 Indonesian 5-Tab Experience × Preserve 100% of Aether v12.0 Engine Capabilities
**Platform:** Android APK Only (`minSdk = 29`, `compileSdk = 36`, `targetSdk = 36`)

---

## 1. Kondisi Awal Repository (Initial State)

- **Build & Version Metadata (`app/build.gradle.kts`, `Theme.kt`):**
  - `versionName = "12.0.0"`, `versionCode = 120`.
  - `AppVersion`: `DISPLAY = "v12.0"`, `FULL = "v12.0.0"`, `EDITION = "Aether Cinema Edition"`.
  - `signingConfigs` (`release` & `debugConfig`) and `buildTypes` are intact and untouched.
- **Backend & Engine Verification Status (Phase 1–6 v12.0.0):**
  - Persistent Scene Architecture (`setup` / `onFrame`), Three.js r172 offline bundle, WebGL2 FBO compositor, AgX tone mapping, procedural studio IBL, PBR materials, `stage25d.*`, `rig2d.*`, `sc.place`, `sc.lookdev`, `sc.cam.direct`, local Asset Vault (`ProjectVaultManager`, `OnDeviceCutoutEngine`), modular project layout (`project.json`, `lookdev.js`, `scenes/*.js`, `overrides.json`), `PatchApplierV12` + `ProjectRevisionUndoEngine`, `ContactSheetGeneratorV12` (9-frame PNG), `VisualInspectorEngineV12`, `AudioDuckingEngine`, `LoudnessMasterProcessor` (`-14 LUFS`), `ForcedAlignmentEngine`, `MediaCodecSurfaceEncoder`, and `RenderController` (MP4 / Draft 480p / Batch 9:16 + 16:9) are all implemented and tested (`111/111` JS tests, `173/173` JVM tests).

---

## 2. Arsitektur UI & Engine Saat Ini (Current Architecture Findings)

1. **Root Navigation Regression in v12.0:**
   - `StudioApp.kt` replaced the familiar v11.5 Indonesian 5-tab navigation (`Editor | Render | Galeri | Simpan | Hub`) with a 3-mode English switcher (`AetherWorkspaceMode`: `STAGE`, `TIMELINE`, `STUDIO_BRIDGE`) rendered inside `AetherFloatingWorkspacePill`.
   - Crucially, the v11.5 UI structures (`StudioTab`, `RenderSubTab`, `CraftBottomNavBar`, `EditorScreen`, `RenderScreen`, `GalleryScreen`, `ProjectsScreen`, `StudioHubScreen`, `AiCreatorScreen`) **still exist** in `StudioApp.kt`, `StudioProPanels.kt`, and `AiCreatorScreen.kt`, but `EditorScreen` and `RenderScreen` were orphaned while `Gallery`, `Projects`, `Hub`, and `AI Creator` were buried behind modal overlay sheets inside `STUDIO_BRIDGE`.
2. **Single-Instance WebView & Lifecycle Findings (`WebCanvasRuntime.kt`):**
   - `WebCanvasRuntime.createWebView()` maintains a single `WebView` instance (`cachedWebView`) and calls `(it.parent as? ViewGroup)?.removeView(it)` when re-parented.
   - If `AndroidView(factory = { runtime.createWebView() })` is composed inside a conditional `when (selectedTab)` branch, switching tabs detaches and re-attaches the hardware WebGL2 `WebView`, triggering surface loss or black frames.
   - **Solution for v12.5:** Mount a **single persistent WebView host** inside the Render tab layer that stays composed across all 5 tabs (never removed from the view hierarchy on tab switch), while non-Render tabs render cleanly above it in an opaque Deep Slate container.
3. **Welcome Dialog Black-Screen Root Cause (`StudioProPanels.kt:2398`, `StudioApp.kt:682`):**
   - `OnboardingGuideDialog` uses Material 3 `AlertDialog`, which creates a separate Android `DialogWindow` on top of the Activity window during cold start while the WebGL2 `WebView` is initializing under `enableEdgeToEdge()`.
   - Dismissing a separate `DialogWindow` over a hardware-accelerated WebGL2 surface can invalidate the WebView compositor frame without forcing a repaint, causing a persistent black canvas.
   - **Solution for v12.5:** Replace `AlertDialog` with a **non-blocking in-window Compose overlay** (`Box` inside the same Activity window, zero separate `DialogWindow`), decoupled from `WebView` initialization, triggering a safe preview frame refresh on dismiss, and persisting `ctv_v125_onboarding_seen` (while honoring legacy `ctv_v50_onboarding_seen`).

---

## 3. File Relevan (Relevant Files Inventory)

| Area | Files |
|---|---|
| Build & Metadata | `/app/build.gradle.kts`, `/metadata.json` |
| Theme & Liquid Glass | `/app/src/main/java/app/codetovideo/studio/ui/theme/Theme.kt`, `/app/src/main/java/app/codetovideo/studio/ui/theme/LiquidGlassV12.kt` |
| Core Models | `/app/src/main/java/app/codetovideo/studio/core/StudioProject.kt`, `StudioTemplates.kt`, `MasterPromptV50.kt` |
| ViewModel & State | `/app/src/main/java/app/codetovideo/studio/ui/StudioViewModel.kt` |
| Root Shell & Legacy Screens | `/app/src/main/java/app/codetovideo/studio/ui/StudioApp.kt` |
| Editor (Kreator & Pro) | `/app/src/main/java/app/codetovideo/studio/ui/AiCreatorScreen.kt`, `AetherStudioBridgeWorkspace.kt`, new modular `EditorWorkspaceV125.kt` |
| Render, Inspector & Gizmo | `/app/src/main/java/app/codetovideo/studio/ui/AetherStageWorkspace.kt`, `AetherInspectorAndContactSheetUi.kt`, `AetherTimelineWorkspace.kt`, new modular `RenderWorkspaceV125.kt` |
| Hub, Gallery, Projects, Onboarding | `/app/src/main/java/app/codetovideo/studio/ui/StudioProPanels.kt`, `StudioApp.kt`, new modular `StudioOnboardingOverlayV125.kt` |
| Render & Audio Pipeline | `/app/src/main/java/app/codetovideo/studio/render/RenderController.kt`, `ProceduralAudioEngine.kt`, `StreamingAudioMixer.kt`, `AudioDuckingEngine.kt`, `LoudnessMasterProcessor.kt` |
| Contract & Tests | `/scripts/verify_contract_and_docs.py`, `/app/src/test/java/app/codetovideo/studio/*Test.kt` |

---

## 4. Fitur yang Sudah Berfungsi vs Belum Terhubung ke UI 5-Tab

### Sudah Berfungsi di Engine v12.0
- WebGL2 + Three.js r172 persistent `setup`/`onFrame`, AgX, studio IBL, PBR, `stage25d.*`, `rig2d.*`, `sc.place`, `sc.lookdev`, `sc.cam.direct`.
- `PatchApplierV12` (Unified Diff / Targeted Scene / JSON Patch) + `ProjectRevisionUndoEngine`.
- `ContactSheetGeneratorV12` (9-frame PNG audit + linter).
- `VisualInspectorEngineV12` (`overrides.json` non-destructive LookDev overrides) + Tap-to-Gizmo (`MOVE` / `ROTATE` / `SCALE` via `Phase5BridgeEventV12`).
- `ProjectVaultManager` & `OnDeviceCutoutEngine`.
- `ProceduralAudioEngine.synthesizeMasteredAndEncode` (`AudioDuckingEngine` + `LoudnessMasterProcessor` `-14 LUFS`), `StreamingAudioMixer`, `SfxCatalog` (300+ presets), `SyncedPreviewPlayer`, `ForcedAlignmentEngine`.
- `RenderController` (MP4, Draft 480p, Batch 9:16 + 16:9, Pre-Flight gate).

### Kesenjangan / Belum Terhubung Optimal (Gap to Fix in v12.5)
1. **5-Tab Indonesian Navigation** (`Editor | Render | Galeri | Simpan | Hub`) was bypassed by 3-tab English switcher.
2. **Kreator Prompt Persistence:** `storyPrompt` and `selectedStyle` were local `remember` state inside `AiCreatorScreen`, lost on tab switch — must be hoisted to `StudioViewModel`.
3. **BYOK Status Honesty:** `AiCreatorScreen` needs real API-key/connection validation via `AiConfigStore`.
4. **Render Audio Wiring:**
   - `RenderController.kt` still invoked `ProceduralAudioEngine.synthesizeAndEncode` directly instead of routing to `synthesizeMasteredAndEncode` when `-14 LUFS Auto-Master` is enabled.
   - `RenderSettings` lacked explicit `duckingStrength: Float` (mapped to `DuckingSettings.duckAmountDb` and `StreamingAudioMixer`), `autoMasterLufs: Boolean`, `ambiencePreset: String`, and `"agx_cinema"` in `COLOR_GRADE_PRESETS`.
   - Audition BGM playback in Audio tab must auto-stop when leaving Render/Audio tab to prevent double audio.
5. **Render Preview & Inspector Integration:**
   - Legacy `RenderScreen` lacked v12.0 `Preview Cepat` / `Cinema HD` toggle, `Cek 9-Frame`, `Atur Visual` (friendly Indonesian Visual Inspector without exposing `Rev #` / `overrides.json`), floating `Transform Gizmo` when paused + object selected, and multi-scene clip track in Timeline.
6. **Galeri & Simpan Confirmation Guards:** Delete actions need explicit confirmation dialogs; Galeri needs an actionable empty-state CTA to Editor; Simpan cards need updated timestamp formatting.
7. **Welcome Dialog Black Screen:** Must replace `AlertDialog` with in-window non-blocking Compose overlay.

---

## 5. Risiko Kompatibilitas (Compatibility Risks & Guardrails)

- **Runtime Contract Freeze:** Keep `runtime-api-contract.json` (`contractVersion = "12.0.0"`, `runtimeSchemaVersion = 120`, `threeRevision = "172"`) and `studio-engine.js` unchanged so zero v12.0 scripts or JS tests break.
- **Backward-Compatible `RenderSettings` JSON:** All new fields (`duckingStrength`, `autoMasterLufs`, `ambiencePreset`) must have safe defaults on deserialization so v11.5 and v12.0 saved `.json` projects load without migration loss.
- **Single Source of Truth:** `project.renderSettings` drives Aspect Ratio, Resolution, FPS, Duration, Motion Blur/Temporal Samples, Bitrate, Overlay Export, Color Grading, and Audio settings across Kreator, Pro, Render, and Export.
- **Version-Lock Tests:** Update Gradle/AppVersion assertions (`12.5.0` / `125`) in `DocsDriftAndRegressionTest.kt`, `StabilizationV10Test.kt`, `Phase6V12ReleaseLockTest.kt`, `Phase8FailureInjectionAndReleaseTest.kt`, and `scripts/verify_contract_and_docs.py` while keeping runtime schema/contract `12.0.0` / `120` checks untouched.

---

## 6. Strategi Restorasi & Urutan Perubahan File (Execution Sequence)

1. **Phase 1 — Design System, State & 5-Tab Foundation:**
   - `Theme.kt` (`AppVersion` `12.5.0` / `v12.5`, refined Deep Slate tokens).
   - `LiquidGlassV12.kt` (reusable `StudioGlassCard`, `StudioSectionHeader`, `StudioStatusBadge`, `StudioEmptyState`, `StudioConfirmDialog`).
   - `StudioProject.kt` (non-breaking `RenderSettings` extensions + `"agx_cinema"` grade).
   - `StudioViewModel.kt` (clean Project / UI / Preview / Export state separation + persisted Kreator state + `ExportUiState`).
   - `StudioApp.kt` (5-tab Indonesian `CraftBottomNavBar` + persistent single-WebView host).
2. **Phase 2 — Editor Restoration (`Kreator` & `Pro`):**
   - `AiCreatorScreen.kt` (persistent prompt, honest BYOK badge, synced aspect/duration, categorized v11.5+v12.0 styles, Quick Edit cards).
   - `EditorWorkspaceV125.kt` (Pro workspace with modular file switcher, `Apply & Preview` validation gate, dedicated `AI Patch` modal with diff preview + rollback, `Media / Vault`, bottom utility bar).
3. **Phase 3 — Render, Audio & Export Pipeline Integration:**
   - `StreamingAudioMixer.kt`, `ProceduralAudioEngine.kt`, `RenderController.kt` (wire `duckingStrength`, `autoMasterLufs` → `synthesizeMasteredAndEncode`, `ambiencePreset`).
   - `RenderWorkspaceV125.kt` (Live Preview Card with `Preview Cepat`/`Cinema HD`, `SafeZone`, `Cek 9-Frame`, `Atur Visual`, Floating `Transform Gizmo`, deterministic Playback Controls + 4 sub-tabs: `Timeline | Audio | Tampilan | Export`).
4. **Phase 4 — Galeri & Simpan Restoration:**
   - Upgrade `GalleryScreen` & `ProjectsScreen` with delete confirmation dialogs, friendly empty-state CTA, timestamps, and error handling.
5. **Phase 5 — Hub & Non-Blocking Onboarding Fix:**
   - Upgrade `StudioHubScreen` (`Fitur & Demo` v11.5+v12.0, `Prompt Wizard` with `Salin Skill v12.5` + `Salin Master Prompt`, `SKILL.md` viewer).
   - Create `StudioOnboardingOverlayV125.kt` (non-blocking in-window Compose overlay) and replace `OnboardingGuideDialog`.
6. **Phase 6 — Versioning, Regression Suite & Full Verification:**
   - Bump `app/build.gradle.kts` (`versionCode = 125`, `versionName = "12.5.0"`), update version-lock tests, add `Phase7V125UiRestorationTest.kt`, run JS + JVM + Gradle + `compile_applet`.
