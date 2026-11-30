# CodeToVideoStudio v5.0 — Windows 11 Desktop

Native Electron + React + TypeScript + WebGL2 desktop video production suite sharing 100% engine parity with the Android v5.0 monorepo (`app/` and `scripts/worker_parts/` remain strictly untouched).

## Architecture Highlights
- **Shared Engine Parity:** `scripts/sync-engine.mjs` builds `public/engine/studio-engine.js` directly from `../scripts/worker_parts/*.js` in exact ASCII order (`04d0..04d5` before `04d_studio3d_three.js`), verified SHA-256 byte-identical to Android's `app/src/main/assets/web/studio-engine.js`.
- **Offline Assets & Custom Protocol:** `studio-asset://app/*` serves Three.js r149, 4 bundled `.ttf` fonts, and 24 core `.wav` files cleanly with zero external network dependencies.
- **48 kHz 4-Track Offline Audio DSP:** Full TypeScript port supporting Voice Over, 6 Procedural BGM Composers, 296 SFX & Foley + 21 Ambience Beds (317 catalog entries), dynamic Sidechain Ducking, Freeverb (`room` / `hall` / `underwater`), soft limiter, and AoS `audio.react` envelope extraction.
- **Hardware FFmpeg Export Pipeline:** Runtime 4-frame GPU encoder probe (`h264_nvenc` → `h264_qsv` → `h264_amf` → `libx264`), raw RGBA stdin pipe with backpressure, 48 kHz AAC 192 kbps muxing, mid-export cancellation & process-tree cleanup, and automated `ffprobe` stream validation.

## Commands (run inside `desktop/`)
```bash
npm install
npm run sync:engine      # Sync shared engine, fonts, WAVs, catalog & 25 templates
node scripts/generate-icon.mjs
npm run fetch:ffmpeg     # Download Windows x64 BtbN win64-gpl ffmpeg.exe + ffprobe.exe
npm run typecheck        # Type-check renderer + Electron main
npm test                 # Parity + Unit + 48 kHz Audio + E2E FFmpeg/ffprobe tests
npm run build            # Build Vite renderer + esbuild Electron main/preload/worker
npm run dist:win         # Build Windows x64 NSIS Installer & Portable .exe
```
