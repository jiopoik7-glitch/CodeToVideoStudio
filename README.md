# Code-to-Video Studio v4.0.0 ("Director's Cut OS") — Android Project

100% Offline Mobile Cinema Studio & Mini-NLE for Android (**Render Video Code / CodeToVideoStudio v4.0.0**, `versionCode = 40`).

## Stack

- Kotlin + Jetpack Compose / Material 3 with iOS 26 Liquid Glass UI.
- WebViewAssetLoader + Dedicated Web Worker / Persistent WebGL2 Context + Three.js r149 + Remotion Core (`rm`) + Toon Cinema Pro (`studio3D`) + Deterministic Physics (`phys2D` & `phys3D`).
- Pre-decoded deterministic audio analysis (`AudioEnvelopeAnalyzer` -> `audio.react`) + 4-Track Offline PCM Audio Mixer (`ProceduralAudioEngine`) with 269 Studio SFX/Ambience + 6 Offline Procedural BGM (`music.bed`) + True Sidechain Auto-Ducking.
- AndroidX WebMessageListener + ArrayBuffer for the RGBA frame bridge (no Base64).
- EGL14 / OpenGL ES + MediaCodec Surface input + MediaMuxer for H.264 + AAC MP4 export (480p SD to 2160p 4K, up to 180s duration, Fast Draft 480p, Batch 9:16 + 16:9 Auto-Reframe, and 1-Tap HD Cover Snapshot).
- App-private JSON projects; MediaStore output at `Movies/CodeToVideoStudio` and `Pictures/CodeToVideoStudio`.
- GitHub Actions debug APK workflow.

Dependency versions and the Android API baseline are pinned in `gradle/libs.versions.toml` and `app/build.gradle.kts` in line with the blueprint's November 23, 2026 baseline.

## Key Capabilities in v4.0.0 ("Director's Cut OS")

- **Five Native Tabs**: Editor (with Visual Prompt Wizard `🪄 Wizard`), Render (with 4-Track Audio Mixer & Interactive Mini-NLE Timeline), Galeri, Simpan, Docs (`skill.md` v4.0).
- **4-Track Audio Mixer & Deterministic `audio.react`**: Independent tracks for Voiceover (VO), BGM / Musik (`music.bed` or custom MP3/WAV), Studio SFX (269 entries with 3D spatial pan, pitch & reverb), and Ambience Bed, with True Sidechain Auto-Ducking and 1-line Auto Lip-Sync (`actor.enableAutoLipSync(true)`).
- **Deterministic Physics (`phys2D` & `phys3D`)**: Scrub-safe Verlet chains (`createChain`), Rigid-Body gravity/bounce worlds (`world`), and volume-preserving 3D jelly squash-stretch (`squashStretch`).
- **Cinema 3D VFX, Weather & Smart Props**: True 3D Depth-of-Field (`cam3D.setFocus`), 24-hour Time-of-Day & Weather (`sc.weather`), 3D Smart Props (`addDeviceMockup`, `addAnimatedBook`, `addChart3D`, `addRoomStage`, `addSoilCrossSection`), 2.5D Photo Parallax (`fx.cinema.drawPhotoParallax`), and Overlay Export Mode (`normal`, `pure_black`, `chroma_green`).

## Build requirements

- JDK 17.
- Android SDK Platform 37 and Build Tools 36.0.0.
- Gradle 9.5.0 (the included `gradlew` bootstrap downloads this distribution when it is not already cached).
- Android System WebView with OffscreenCanvas Worker and WebMessage ArrayBuffer support for export.

### Build from Android Studio or a shell

Open this directory as an Android Gradle project, make sure the Android SDK is installed, then run:

```bash
./gradlew --no-daemon assembleDebug
```

Debug APK output:

```text
app/build/outputs/apk/debug/app-debug.apk
```

The build requires downloading Gradle and Android dependencies at least once. The installed app itself is designed to render locally and does not need an application server or Internet permission.

### Build with GitHub Actions

Push the project to a GitHub repository on branch `main`, or run the workflow manually from the Actions tab. Download the `Code-to-Video-Studio-debug` artifact after the build succeeds. This workflow builds a debug-signed APK for internal testing; it is not a production release signing pipeline.

## Current limitations and test gates

This package is an **implementation baseline for device testing**, not a claim of a fully certified/stable release. The build environment used to generate this ZIP did not contain Android SDK/Gradle or network access, so an APK could not be compiled here.

Before calling the MVP stable, run the blueprint acceptance matrix on at least two or three real Android devices:

1. Confirm OffscreenCanvas 2D, `transferToImageBitmap`, `WEB_MESSAGE_LISTENER`, and `WEB_MESSAGE_ARRAY_BUFFER` in that device's WebView.
2. Confirm H.264 encoder capability for exact dimensions/FPS; some device/codec combinations will reject high resolution or frame rate.
3. Inspect exported video orientation, color, timestamps, playback duration, and final frame in a real player.
4. Exercise cancellation, worker infinite-loop termination, WebView renderer crash recovery, storage-full behavior, and thermal throttling.
5. Profile RAM and frame throughput; the renderer intentionally holds only one RGBA frame in flight.

Additional scope not included in this baseline: audio/SFX mixing (Blueprint P6), optional PWA (P7), broad cross-device pixel identity, 4K/60 FPS guarantees, and Android 8–9 Save As fallback via SAF. On Android 10+, the app writes to MediaStore. For a device that does not support the selected codec/size/FPS, lower the output settings rather than forcing another codec silently.

## Safety and trust boundaries

User code runs in a dedicated Worker, without DOM access or a direct native bridge. Common network/storage/timer APIs are disabled, source size is bounded, and the host can terminate a stuck Worker. This is a constrained execution environment, **not a general-purpose security sandbox**: do not paste secrets or execute code from untrusted parties.

## Project structure

```text
CodeToVideoStudio/
├── app/
│   └── src/main/
│       ├── assets/web/             # Local HTML/CSS/JS worker runtime
│       ├── assets/docs/            # Canvas Body Contract
│       ├── java/app/codetovideo/studio/
│       │   ├── core/               # Project model, repository, metadata parser
│       │   ├── render/             # WebView runtime, MediaCodec/EGL export
│       │   ├── storage/            # MediaStore gallery
│       │   └── ui/                 # Compose screens and theme
│       └── AndroidManifest.xml
├── gradle/
├── .github/workflows/android-apk.yml
└── README.md
```
