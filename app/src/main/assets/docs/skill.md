# CodeToVideoStudio v9.0.0 — Hybrid Cloud-Asset Studio, Zero-Trust Security Fortress, Remotion Offline Mastery & DKV Masterpiece Skill Manual (v9.0)

Panduan resmi **single-source-of-truth** untuk menulis skrip animasi **Hybrid Cloud-Asset v9.0 (`online.*` & `studio3D.online.*`)**, **Remotion React/TSX Single-File (v4 Parity)**, Studio Native 2D/3D, HTML/CSS/SVG/Tailwind, p5.js, maupun GLSL Shadertoy di **CodeToVideoStudio v9.0.0 ("Hybrid Cloud-Asset Studio & Security Fortress Edition")** — kompatibel penuh dengan dokumen `v8.0.0`, `v7.0.0`, `v6.0.0`, dan `v5.0.0`.

> **Tujuan dokumen ini**: Menjadikan setiap skrip **Hybrid v9.0**, **Remotion React/TSX Single-File**, maupun **Studio Native 2D/3D** jalan sempurna pada percobaan pertama — 100% deterministik, Offline-First (`NetworkMode.OFFLINE` default dengan 0 layar hitam), bebas halusinasi API (`ZERO DOCS-DRIFT`), 100% scrub-safe saat timeline digeser maju/mundur, dan berstandar broadcast motion design di rasio `9:16`, `16:9`, `1:1`, maupun `4:5`.

---

## 1. REMOTION REACT/TSX SINGLE-FILE OFFLINE MASTER GUIDE (v8.0 — 100% Offline Remotion v4 Parity)

Di mode `remotion-native` (atau `auto`), aplikasi mengompilasi kode **TypeScript / TSX / JSX** secara instan di dalam perangkat menggunakan **Sucrase + React 18 + Offline Tailwind CSS JIT + `remotion_shim.js` v8.0**.
Seluruh komponen dirender pada resolusi logis kanonik **1080p** (`1080×1920` untuk `9:16`, `1920×1080` untuk `16:9`, `1080×1080` untuk `1:1`, `1080×1350` untuk `4:5`) sehingga ukuran `px` dan tipografi selalu konsisten tajam antara Live Preview dan Export MP4.

### 1.1 Allowlist vs Forbidden Imports (Aturan Keras 100% Offline)

#### A. ALLOWLIST (Modul Offline yang Didukung Penuh)
1. **`'react'` & `'react-dom'`**:
   - `useState`, `useEffect`, `useMemo`, `useRef`, `useCallback`, `Fragment`, `createElement`.
2. **`'remotion'` (100% Deterministik)**:
   - Layout & Timeline: `AbsoluteFill`, `Sequence` (mereset `useCurrentFrame()` lokal ke `0` di dalam tiap blok, mendukung `from`, `durationInFrames`, `layout="none"`), `Series` + `Series.Sequence` (mendukung **`offset` negatif** untuk overlap transisi!), `Loop`, `Freeze`.
   - Hooks: `useCurrentFrame()`, `useVideoConfig()` (selalu mengembalikan `{ fps, width, height, durationInFrames }` sesuai proyek aktif).
   - Animasi & Fisika:
     - `interpolate(input, inputRange, outputRange, { extrapolateLeft, extrapolateRight, easing })` (`'clamp' | 'extend' | 'identity'`).
     - `interpolateColors(input, inputRange, outputColors)` (interpolasi ruang warna perseptual **OKLab** yang halus untuk `#HEX`, `rgb()`, `rgba()`, `hsl()`).
     - `spring({ frame, fps, config: { damping, stiffness, mass, overshootClamping }, durationInFrames, durationRestThreshold, delay, from, to, reverse })` + `measureSpring({ fps, config, threshold })` (solver fisika harmonik Remotion v4 presisi).
     - `Easing` lengkap: `Easing.bezier(x1, y1, x2, y2)`, `Easing.in(fn)`, `Easing.out(fn)`, `Easing.inOut(fn)`, `Easing.linear`, `Easing.ease`, `Easing.quad`, `Easing.cubic`, `Easing.quart`, `Easing.quint`, `Easing.poly(n)`, `Easing.sin`, `Easing.circle`, `Easing.exp`, `Easing.elastic(bounciness)`, `Easing.back(s)`, `Easing.bounce`.
     - `random(seed)` (PRNG deterministik berbasis string/angka seed; dilarang memakai `Math.random()`).
   - Media & Aset Lokal:
     - `staticFile(path)` -> otomatis menyelesaikan alias/nama file dari **Local Media Asset Manager** aplikasi (mendukung nama file dengan/tanpa ekstensi atau awalan `media/`, dilengkapi fallback vektor SVG bersih jika user belum mengunggah file).
     - `<Img src={...} />` -> otomatis memblokir *frame capture* sampai gambar selesai `.decode()` via `__REMOTION_AWAIT_DECODES__` sehingga tidak pernah blank atau kedip!
     - `<Video src={...} />` & `<Audio src={...} />` -> komponen media lokal yang aman dengan fallback visual bersih tanpa crash.
   - Entry Point: `Composition`, `registerRoot`, `Still`, `delayRender`, `continueRender`, `cancelRender`.
3. **`'@remotion/transitions'` & Subpaths (`/fade`, `/slide`, `/wipe`, `/flip`, `/clock-wipe`)**:
   - `<TransitionSeries>`, `<TransitionSeries.Sequence durationInFrames={...}>`, `<TransitionSeries.Transition presentation={...} timing={...} />`.
   - Timing: `linearTiming({ durationInFrames, easing })`, `springTiming({ config, durationInFrames, durationRestThreshold })`.
   - Presentations (komposisi dual-scene simultan bebas kedip hitam):
     - `fade()` (dari `'@remotion/transitions/fade'` atau `'@remotion/transitions'`)
     - `slide({ direction: 'from-left' | 'from-right' | 'from-top' | 'from-bottom' })` (dari `'@remotion/transitions/slide'`)
     - `wipe({ direction })` (dari `'@remotion/transitions/wipe'`)
     - `flip({ direction })` (dari `'@remotion/transitions/flip'`)
     - `clockWipe({ width, height })` (sapuan poligon radial jarum jam 0..360 derajat nyata dari `'@remotion/transitions/clock-wipe'`).
4. **`'@remotion/shapes'`**:
   - Komponen SVG tajam: `<Rect>`, `<Circle>`, `<Triangle>`, `<Star>`, `<Polygon>`, `<Pie>`.
   - Helper: `makeRect`, `makeCircle`, `makeTriangle`, `makeStar`, `makePolygon`, `makePie` (mengembalikan `{ path, width, height, transformOrigin, instructions }`).
5. **`'@remotion/paths'`**:
   - `getLength(path)`, `getPointAtLength(path, distance)`, `getTangentAtLength(path, distance)`, `evolvePath(progress, path)` (mengembalikan `{ strokeDasharray, strokeDashoffset }`), `interpolatePath(progress, pathA, pathB)`, `reversePath(path)`, `resetPath(path)`.
6. **`'@remotion/noise'`**:
   - Simplex/lattice gradient noise deterministik: `noise2D(seed, x, y)`, `noise3D(seed, x, y, z)`, `noise4D(seed, x, y, z, w)` (mengembalikan nilai mulus di rentang `[-1, 1]`).
7. **`'lucide-react'`**:
   - 70+ ikon vektor SVG tajam (`Sparkles`, `ShieldCheck`, `ArrowUpRight`, `ArrowRight`, `Check`, `CheckCircle2`, `Star`, `Heart`, `ShoppingBag`, `ShoppingCart`, `Zap`, `Flame`, `Award`, `Crown`, `Layers`, `Cpu`, `Smartphone`, `Globe`, `TrendingUp`, `BarChart2`, `PieChart`, `Activity`, `Play`, `Volume2`, `Music`, `Camera`, `Aperture`, `Compass`, `Sun`, `Moon`, `Droplet`, `Feather`, `Flower2`, `Leaf`, `Package`, `Gift`, `Tag`, `BadgeCheck`, `Rocket`, `Target`, `Eye`, `Send`, dll.) + **ES6 Proxy Fallback** sehingga nama ikon apa pun dijamin tidak pernah crash.
8. **`'three'`**:
   - `import * as THREE from 'three'` -> terhubung langsung ke **Three.js r149 WebGL2 offline** untuk merender `<canvas>` 3D di dalam komponen React (otomatis dikonversi menjadi snapshot tajam saat ekspor MP4!).
9. **`'@remotion/google-fonts/*'`**:
   - Wildcard auto-mapper ke 5 font offline preloaded: `'Plus Jakarta Sans'`, `'Inter'`, `'Playfair Display'`, `'Instrument Serif'`, `'JetBrains Mono'`.

#### B. FORBIDDEN IMPORTS (Dilarang di Mode Single-File Offline)
- DILARANG mengimpor `zod`, `@remotion/media`, `@remotion/effects`, `@remotion/fonts`, `@remotion/lottie`, `@remotion/gif`, atau `@remotion/three` (gunakan `import * as THREE from 'three'` + `useRef` `<canvas>` secara langsung, dan gunakan `<Video>` / `<Audio>` dari `'remotion'`).
- DILARANG menggunakan relative import (`import ... from './...'`) karena seluruh kode dieksekusi sebagai **Single-File TSX**.
- DILARANG memuat gambar, font, atau script dari internet/CDN eksternal.

---

### 1.2 Dual-Format `/*<studio-meta>*/` Contract (Array & Shorthand Object)

Parser `ProjectMetadataParser` v8.0 mendukung **dua format penulisan `props` dan `sfxCues`** sekaligus agar baik prompt ringkas maupun prompt lengkap langsung terbaca sebagai slider/color-picker di tab **Properti** dan track audio 48kHz di **ProceduralAudioEngine**:

#### Format A — Shorthand Object (Sangat Ringkas untuk Remotion TSX)
```tsx
/*<studio-meta>
{
  "schemaVersion": 80,
  "title": "Remotion v8 — Kinetic Product Launch",
  "defaultDurationSeconds": 12,
  "props": {
    "brand": "ATELIER V8",
    "headline": "PRECISION MOTION",
    "subheadline": "100% Offline Deterministic Broadcast Engine",
    "metricValue": 99.4,
    "bgPrimary": "#090D16",
    "bgSecondary": "#131C2E",
    "accentColor": "#38BDF8",
    "textPrimary": "#F8FAFC"
  },
  "sfxCues": [
    { "atSeconds": 0.15, "cue": "whoosh-cinematic", "intensity": 0.78 },
    { "atSeconds": 1.20, "cue": "ui-pop", "intensity": 0.70 },
    { "atSeconds": 4.00, "cue": "impact-sub", "intensity": 0.85 },
    { "atSeconds": 8.20, "cue": "chime-resolve", "intensity": 0.75 }
  ]
}
</studio-meta>*/
```

#### Format B — Explicit Schema Array (Lengkap dengan BGM & Ambience)
```tsx
/*<studio-meta>
{
  "schemaVersion": 80,
  "title": "Remotion v8 — Broadcast Showcase",
  "defaultDurationSeconds": 15,
  "seed": 801,
  "colorGrade": "none",
  "props": [
    { "key": "headline", "label": "Headline Utama", "type": "text", "default": "BROADCAST MOTION" },
    { "key": "accentColor", "label": "Warna Aksen", "type": "color", "default": "#38BDF8" },
    { "key": "zoom", "label": "Zoom Kamera", "type": "range", "default": "1.15", "min": 0.8, "max": 1.6, "step": 0.05 }
  ],
  "audio": {
    "bgmPreset": "editorial_minimal_pad",
    "bgmVolume": 0.28,
    "ambience": "warm_room_tone",
    "ambienceVolume": 0.14,
    "cues": [
      { "at": 0.15, "sfx": "editorial_paper_fold", "gain": 0.75 },
      { "at": 3.50, "sfx": "silk_swoosh", "gain": 0.70 },
      { "at": 11.50, "sfx": "apple_pay_chime", "gain": 0.72 }
    ]
  }
}
</studio-meta>*/
```

> **Smart SFX Alias Resolver**: Selain 317+ ID asli di `SfxCatalog`, mesin audio v8.0 otomatis menerjemahkan nama alias generik seperti `"whoosh-cinematic"` -> `"match_cut_whoosh"`, `"impact-sub"` -> `"cinema_impact_deep"`, `"ui-pop"` -> `"haptic_confirm_double"`, `"riser-hit"` -> `"cinema_riser_braam"`, `"click-soft"` -> `"soft_ui_focus"`, `"shutter-snap"` -> `"shutter_flash_snap"`, dan `"chime-resolve"` -> `"apple_pay_chime"`.

---

### 1.3 5-Layer Visual Depth Stack & Spring Physics Presets

Setiap scene Remotion berstandar broadcast WAJIB memiliki kedalaman visual 5 lapis (bukan teks mengambang di atas warna solid polos):
1. **Layer 1 — Base Canvas & Ambient Mesh**: Gradien dasar gelap/terang (`bgPrimary` -> `bgSecondary`) + 2–3 radial glow orb yang bergerak perlahan dengan `noise2D('orb', frame * 0.01, 0)`.
2. **Layer 2 — Architectural Grid / Background Geometry**: Grid SVG tipis (`opacity: 0.05..0.08`) atau pita tipografi latar (*background kinetic ribbon*) dengan parallax lambat (`0.35x`).
3. **Layer 3 — Hero Focal Stage (38%–48% Viewport)**: Produk utama (`<Img src={staticFile('produk')} />` dengan fallback SVG/3D elegan), kanvas Three.js 3D, atau grafik data utama (`@remotion/shapes` + `@remotion/paths`).
4. **Layer 4 — Foreground Glass HUD & Kinetic Typography**: Judul *masked line-by-line reveal*, kartu spesifikasi *frosted glass*, dan *live number counter* dengan parallax cepat (`1.0x`).
5. **Layer 5 — Optical Vignette, Micro-Grain & Safe-Zone Footer**: Vignette radial halus di tepi layar + badge/CTA yang terkunci di dalam Safe-Zone.

#### Tabel Preset Spring Remotion v8.0
| Nama Preset | Config `{ damping, stiffness, mass }` | Karakter & Penggunaan Ideal |
| --- | --- | --- |
| **`snappy`** | `{ damping: 18, stiffness: 220, mass: 0.9 }` | Reveal kartu UI, badge spesifikasi, transisi teks cepat tanpa pantulan berlebih |
| **`bouncy`** | `{ damping: 11, stiffness: 180, mass: 1.0 }` | Ikon aksen, lencana verifikasi, elemen perhatian tinggi |
| **`smooth`** | `{ damping: 24, stiffness: 120, mass: 1.0 }` | Pergerakan kamera, geseran panel besar, bukaan tirai/pintu |
| **`heavy`** | `{ damping: 28, stiffness: 90, mass: 1.6 }` | Monolit 3D, produk mewah berukuran besar, pendaratan bobot berat |
| **`cinematic`** | `{ damping: 34, stiffness: 70, mass: 1.3 }` | Dolly zoom sinematik, sapuan cahaya latar, gerakan lambat elegan |

---

### 1.4 Skala Tipografi & Safe-Zone `px` Kanonik (Basis 1080p)

Karena `#dom-stage` selalu dirender pada resolusi logis **1080p** (`useVideoConfig()` mengembalikan `width: 1080, height: 1920` pada `9:16`), patuhi batas **Safe-Zone** dan ukuran font berikut agar tidak pernah tertutup tombol TikTok/Reels/Shorts:

- **Safe-Zone Padding (`9:16` Vertical — `1080×1920`)**:
  - `paddingTop: 210` (`11%`), `paddingBottom: 340` (`18%`), `paddingLeft: 76` (`7%`), `paddingRight: 140` (`13%` — memberi ruang aman untuk tombol Like/Share di kanan).
- **Safe-Zone Padding (`16:9` Landscape — `1920×1080`)**:
  - `paddingTop: 86`, `paddingBottom: 108`, `paddingLeft: 115`, `paddingRight: 115`.
- **Safe-Zone Padding (`1:1` Square — `1080×1080`)**:
  - `padding: 76`.
- **Skala Tipografi Kanonik**:
  - **Hero Display / Metric**: `68px – 108px`, `fontWeight: 800`, `lineHeight: 0.98`, `letterSpacing: '-0.03em'`.
  - **Section Title / Headline**: `44px – 62px`, `fontWeight: 700`, `lineHeight: 1.08`, `letterSpacing: '-0.02em'`.
  - **Card Title / Spec Callout**: `26px – 34px`, `fontWeight: 700`, `lineHeight: 1.25`.
  - **Body / Subtitle**: `22px – 26px`, `fontWeight: 500`, `lineHeight: 1.45`.
  - **Micro Label / Monospace Tag**: `16px – 20px`, `fontFamily: "'JetBrains Mono', monospace"`, `letterSpacing: '0.12em'`.

---

### 1.5 Pola Hybrid React + Three.js 3D (`import * as THREE from 'three'`)

Untuk menggabungkan panggung 3D WebGL dengan tipografi React/Remotion:
- Buat `<canvas ref={canvasRef} width={width} height={height} />` di dalam `<AbsoluteFill>`.
- Simpan instance `THREE.WebGLRenderer`, `THREE.Scene`, dan `THREE.PerspectiveCamera` di dalam `useRef` agar tidak dibuat ulang setiap frame.
- Di dalam `useEffect(() => { ... }, [frame, width, height])`, perbarui rotasi/posisi mesh secara deterministik berdasarkan `frame / fps` dan nilai `spring()`, lalu panggil `renderer.render(scene, camera)`.
- Saat ekspor MP4, `rasterizeDomStageToCanvas` v8.0 otomatis mengambil snapshot piksel `<canvas>` Three.js dan menggabungkannya dengan layer DOM/SVG React di atasnya!

---

## 2. OMNI-ENGINE UNIVERSAL RUNTIME v8.0 (6 Mode Otomatis — 100% Offline)

Selain `remotion-native`, OmniRouter mendukung 5 mode runtime offline lainnya dengan **Smart Mode Mismatch Guard**:

1. **`studio-v6` (Studio Native 2D / 3D — Default JS)**:
   - Mendukung `schemaVersion: 80, 70, 60, 50, 40, 30, 21, 11` dengan **Lexical Scope Isolation** (deklarasi lokal `const clamp = ...` atau `function lerp(...)` tidak pernah bentrok).
2. **`remotion-native` (Real Remotion React / TSX / JSX — 100% Offline)**.
3. **`html-sandbox` (HTML / CSS / SVG / Tailwind + Deterministic Time Virtualizer)**:
   - Dirender pada resolusi logis 1080p dan disinkronkan oleh `time_virtualizer.js`.
4. **`web-creative` (Vanilla Three.js / Canvas 2D / GSAP Offline)**.
5. **`p5-native` (p5.js 1.9.4 Sketch Deterministik)**.
6. **`glsl-shader` (GLSL Shadertoy Fragment Shader `mainImage(out vec4, in vec2)`)**.

---

## 3. ORIGINAL DKV MASTERPIECE & COMMERCIAL ART ENGINE (`dkv.*`, `studio3D.art.*`, `ui.affiliate.*`)

Semua API **Original DKV Masterpiece v7.0** tetap 100% utuh untuk skrip Studio Native 2D/3D:
- **Aturan Komposisi Warna 60-30-10 & WCAG Contrast >= 4.5:1**: `canvas60` (60%), `surface30` (30%), `accent10` (10%), dan `inkText`.
- **Kurva Easing Standar Agensi**: `dkv.EASE.agencyExpo(x)` (`cubic-bezier(0.16, 1, 0.3, 1)`).
- **Fine-Art 2D & Printmaking (`dkv.art`)**:
  - `dkv.art.goldenGrid(W, H, { drawGuides: true, guideColor, spiralTurns: 4 })`
  - `dkv.art.drawTactileSubstrate(ctx, W, H, { preset: "museum_rag" | "washi_fibers" | "archival_cotton", bgColor, inkColor })`
  - `dkv.art.drawEngravedHatch(ctx, x, y, w, h, { spacing, angleDeg, crossHatch, color, lineWidth })`
  - `dkv.art.drawInkBleedMask(ctx, cx, cy, radius, progress, drawContentFn)`
  - `dkv.art.drawChromaticMisregister(ctx, offsetPx, { cyanColor, magentaColor }, drawFn)`
  - `dkv.art.drawMoireField(ctx, cx, cy, w, h, { pattern: "concentric" | "radial" | "wave", rings, phase })`
  - `dkv.art.drawProceduralHeroProduct(ctx, cx, cy, w, h, { variant: "dropper_serum" | "espresso_bottle" | "skincare_jar" | "botanical_spray" | "luxury_box" | "bottle" | "jar" | "box", bodyColor, accentColor, labelColor, brand, title, subtitle })`
- **Editorial Typography & Fine-Art Motion (`dkv.type` & `dkv.motion`)**:
  - `dkv.type.drawMaskedHeadline(ctx, text, x, y, { size, font, weight, color, maxWidth, progress, stagger })`
  - `dkv.type.drawMuseumPlacard(ctx, x, y, { fig, title, taxonomy, batch, color, accent, width, progress })`
  - `dkv.type.drawVerticalKanjiAxis(ctx, text, x, y, { size, color, opacity, spacing, progress })`
  - `dkv.motion.shojiAperture(ctx, W, H, openProgress, opts)` & `dkv.motion.loomWeave(ctx, ribbons, drawHeroFn)`
- **Sculptural 3D Fine-Art & Commercial Packaging (`studio3D.art` & `studio3D.product`)**:
  - `sc.art.addSundialRig({ progress: p, gobos: "arch_colonnade" | "venetian" | "botanical" })`
  - `sc.art.createCalderMobile(items, { time: t, rodColor, anchorY, armSpan })`
  - `sc.art.createKintsugiStage({ joinProgress, stoneColor, goldColor, veinGlow, time: t })`
  - `sc.product.addPackaging(type, { bodyColor, capColor, labelColor, position, scale })`
  - `sc.product.addHeroCutout(assetAlias, { position, width, height, floatAmp, time: t })`
  - `sc.cam3D.commercialMove(preset, p, { target, radius, height })` (`"sculptural_pan"`, `"sundial_orbit"`, `"macro_tilt_reveal"`, `"rack_focus_push"`)
- **Commercial & Affiliate Callout Kit (`ui.affiliate`)**:
  - `ui.affiliate.drawSpecCallout`, `ui.affiliate.drawProofCard`, `ui.affiliate.drawBeforeAfterWipe`, `ui.affiliate.drawMacroLens`, `ui.affiliate.drawSafeCta`.

---

## 4. FITUR INTI STUDIO CRAFT (`ui`, `rm`, `cam2D`, `studio3D`, `audio`, `phys2D/3D`)

### A. Variabel Runtime Global & Font Offline
| Kategori | Variabel Tersedia |
| --- | --- |
| **Kanvas & Dimensi** | `ctx`, `W`, `H`, `S` (`Math.min(W, H) / 1080`) |
| **Waktu & Frame** | `t` (detik), `D` (total durasi), `p` (`0..1`), `frame`, `fps` |
| **Properti & Math** | `P` (objek props), `ease`, `Easing`, `rand(i)`, `random(seed)`, `spring`, `interpolate`, `bezier`, `clamp`, `lerp`, `mix`, `smoothstep`, `clampNum`, `lerpNum` |
| **DKV & Affiliate** | `dkv` (`dkv.EASE`, `dkv.art`, `dkv.type`, `dkv.motion`), `ui.affiliate`, `studio3D.art`, `studio3D.product`, `sc.cam3D.commercialMove` |
| **Engine & Modul** | `cam`, `cam2D`, `ui`, `fx`, `rm`, `studio3D`, `rig2D`, `world2D`, `assets`, `audio`, `sfx`, `music`, `phys2D`, `phys3D` |
| **Font Offline Preloaded** | `'Plus Jakarta Sans'`, `'Playfair Display'`, `'Instrument Serif'`, `'Inter'`, `'JetBrains Mono'` |

### B. Safe-Zone (`ui.safeRect`), Smart Transitions (`rm.fx`) & Kinetic Mograph (`rm`)
- `const safe = ui.safeRect(W, H)` -> `{ x, y, w, h, left, top, right, bottom, cx, cy, padX, padTop, padBottom, ratio }`.
- `rm.transitionSeries([...])` & `rm.fx` (`whipPan`, `matchCutZoom`, `irisReveal`, `shutterFlash`, `kineticSplit`, `fade`, `slide`, `wipe`, `iris`, `clockWipe`, `zoomBlur`, `filmBurn`, `lightLeak`).
- `cam2D.follow(targetX, targetY, zoom, smooth)` + `cam2D.apply(ctx, c2)` + `cam2D.shake(amp, freq)`.
- `rm.spring`, `rm.beatSpring(frame, { base: 1.0, intensity: 0.22 })`, `rm.interpolate`, `rm.interpolateColors` (OKLab), `rm.sequence`, `rm.series`, `rm.EZ` (`amTail`, `amMid`, `amSym`, `amSmooth`, `amOut`, `whip`), `rm.add`, `rm.evalCamChain`, `rm.measureTextWidth`, `rm.fitText`, `rm.wrapText`, `rm.drawKineticRow`, `rm.drawKineticText`, `rm.drawTile`, `rm.drawWaveform`, `rm.evolvePath`, `rm.drawRibbon`, `rm.drawSquircle`, `rm.drawOrganicBlob`, `rm.drawRingProgress`, `rm.noise2D`, `rm.noise3D`.

### C. 3D Cinema Pro (`studio3D` — Three.js r149 WebGL2)
- `const sc = studio3D.createScene({ mode: "toon" | "pbr", lightingPreset, shadows: true, fov: 44 })`
- Lighting presets: `"studio_soft"`, `"warm_room"`, `"toon_day"`, `"toon_night"`, `"underwater_soft"`, `"cutaway_flat"`, `"apple_keynote"`, `"sunlit_botanical"`, `"pixar_studio"`, `"golden_hour"`, `"moonlight_cinema"`, `"warm_editorial"`, `"neon_noir"`.
- Material & Outline: `sc.mat.toon`, `studio3D.mat.*` (`clay`, `pixarMatte`, `wood`, `marble`, `brass`, `gold`, `chrome`, `glass`, `frostedGlass`, `water`, `soil`, `moss`, `stone`, `fabric`, `concrete`, `emissiveGlow`), `sc.enableSceneOutlines`, `sc.addOutline`, `sc.addEdgeLines`, `sc.addBlobShadow`, `sc.addContactShadow`.
- Primitif, Aktor & Diorama: `sc.addRoundedBox`, `sc.addBox`, `sc.addCylinder`, `sc.addSphere`, `sc.addExtrude`, `sc.addBeveledExtrude`, `sc.addTubePath`, `sc.addLathe`, `sc.addGlowOrb`, `sc.addVolumetricBeam`, `sc.addParticleField3D`, `sc.addFloatingCard3D`, `sc.actor.addChibiHuman`, `sc.actor.addCat`, `sc.actor.addSeaCreature`, `sc.kit.room`, `sc.kit.addDeviceMockup`, `sc.kit.addAnimatedBook`, `sc.kit.addChart3D`, `sc.kit.addRoomStage`, `sc.kit.addSoilCrossSection`, `sc.weather.setTimeOfDay`, `sc.addPlant3D`, `sc.addCutawayBlock`.
- Kamera 3D: `sc.cam3D.shotPreset`, `sc.cam3D.sequence`, `sc.cam3D.commercialMove`, `sc.cam3D.setFocus`, `sc.cam3D.attachPovProp`, `sc.cam3D.beatPump`, `sc.cam3D.shake`, `sc.cam3D.handheld`, `sc.cam3D.autoFrame`, `sc.projectToScreen`, `sc.worldToScreenRect`, `sc.renderTo(ctx)`.

### D. Audio-Reactive, Fisika 2D/3D, Rig 2D, HUD Komik & Cinema FX
- `audio.react.vo(frame)` (`rms, peak, active, mouthOpen, syllablePulse`), `audio.react.bgm(frame)` (`rms, bass, mid, treble, beat, beatIntensity, onset`), `audio.react.energy(frame)`, `music.bed(...)`, `sfx.play(...)`.
- `phys2D.bounceY(t, opts)` (return `{ y, vy, bounceCount, impact }`), `phys2D.pendulum`, `phys2D.projectile`, `phys2D.spring1D`, `phys2D.waveField`, `phys2D.createChain`, `phys2D.world`; `phys3D.createChain`, `phys3D.squashStretch`, `phys3D.followSpring`, `phys3D.orbit`, `phys3D.gravityArc`, `phys3D.turbulence`, `phys3D.jiggle`, `phys3D.jellyPulse`.
- `rig2D.*`, `world2D.*`, `ui.comic.*` (`drawBadgeHeader`, `drawFloatingAlert`, `drawDocumentCard`, `drawCrosshairHud`, `drawComparisonMeter`, `drawStamp`, `drawReplayBadge`, `drawSpeechBubble`, `drawNameTag`), `ui.captions(...)`, `fx.chart.spline/bars`, `fx.text.*`, `fx.particles.*`, `fx.swarm.drawSwarm`, `fx.cinema.drawPhotoParallax`, `fx.glass.refract`, `fx.grade`, `assets.drawImage(ctx, "alias", x, y, w, h, { fit: "contain" | "cover", radius, shadow: true })`.

---

## 5. KATALOG AUDIO STUDIO (317+ SFX & Foley + 21 Ambience + 6 BGM + Smart Alias)

- **Smart SFX Aliases**: `whoosh-cinematic`, `impact-sub`, `ui-pop`, `riser-hit`, `click-soft`, `shutter-snap`, `chime-resolve`, `paper-fold`, `glass-clink`, `water-drop`, `sub-drop`, `whip-pan`.
- **Procedural BGM (`audio.bgmPreset` / `music.bed`)**: `lofi_warm_piano`, `editorial_minimal_pad`, `upbeat_explainer_marimba`, `dark_suspense_pulse`, `cinematic_emotional_strings`, `playful_toon_plucks`.
- **Editorial & Lab Foley**: `editorial_paper_fold`, `blueprint_ruler_slide`, `drafting_pen_stroke`, `page_flip`, `paper_slide`, `lab_pipette_drop`, `microscope_dial_click`, `glass_beaker_tap`, `cardboard_open`, `scissor_cut`.
- **Micro-Haptics & UI**: `haptic_tick`, `haptic_subtle_tick`, `haptic_confirm_double`, `haptic_error_thud`, `soft_ui_focus`, `dial_detent_pro`, `camera_shutter_pro`, `apple_pay_chime`, `notification_harmony`, `glass_tap`, `crystal_tap`, `mech_key_click`.
- **Cinema & Transisi**: `silk_swoosh`, `whip_pan`, `match_cut_whoosh`, `shutter_flash_snap`, `kinetic_split_slide`, `iris_portal_open`, `cinema_riser_braam`, `cinema_impact_deep`, `sub_swell_clean`, `sub_drop`, `impact_thud`, `braam_low`, `tape_rewind`, `hologram_hum_burst`, `sonar_ping`.
- **Botanical, Alam & Makhluk**: `water_drop`, `dew_drop_plink`, `root_grow_creak`, `seed_pop`, `branch_snap`, `pruning_snip`, `mist_spray`, `soil_crunch`, `leaf_rustle`, `shrimp_sonic_snap`, `whale_distant_call`, `crab_claw_click`, `bee_buzz_pass`.
- **Ambience Beds (21)**: `warm_room_tone`, `botanical_air`, `lofi_garden`, `keynote_pulse`, `documentary_pulse`, `ios_glass_chimes`, `warm_pad`, `dark_cinema`, `dark_cinema_drone`, `warm_editorial_hum`, `room_tone`, `soft_wind`, `soil_nature`, `night_rain`, `soft_rain`, `heavy_thunder_rumble`, `underwater_bubbles`, `night_crickets`, `deep_space`, `tech_minimal`, `acoustic_studio`.

---

## 6. PRE-DELIVERY CHECKLIST (Wajib Lulus Sebelum Kode Dikirim)

1. **Zero Forbidden Imports**: Hanya gunakan modul dari Allowlist (`'react'`, `'remotion'`, `'@remotion/transitions'`, `'@remotion/shapes'`, `'@remotion/paths'`, `'@remotion/noise'`, `'lucide-react'`, `'three'`, `'@remotion/google-fonts/*'`).
2. **100% Deterministik**: Semua posisi, skala, rotasi, dan warna dihitung murni dari `useCurrentFrame()` (atau `frame`, `t`, `p`). Gunakan `random('seed-key')` dari `'remotion'`.
3. **5-Layer Visual Depth**: Setiap scene memiliki Base Mesh Gradient + Grid/Geometry + Hero Focal Stage + Glass HUD/Kinetic Typography + Safe-Zone Footer.
4. **Dual-Format `/*<studio-meta>*/` Valid**: Sertakan blok `/*<studio-meta> ... </studio-meta>*/` di paling atas file dengan `props` dan `sfxCues` (atau `audio.cues`) yang sinkron dengan variabel yang dibaca kode.
5. **Safe-Zone Compliance**: Semua teks utama, kartu bukti, dan CTA berada di dalam margin aman (`paddingTop: 210, paddingBottom: 340, paddingLeft: 76, paddingRight: 140` pada `1080×1920`).

---

## 11. HYBRID ONLINE ASSET SYSTEM v9.0 (`schemaVersion: 90`)

CodeToVideoStudio **v9.0.0** (**v9.0** — *Hybrid Cloud-Asset Studio & Zero-Trust Security Fortress*) memperkenalkan arsitektur **Hybrid Offline-First Cloud-Asset Pipeline** yang menggabungkan kemurnian render deterministik offline dengan kekayaan aset cloud berlisensi terbuka (Poly Haven CC0 HDRI / 3D GLB-GLTF / PBR, Stock Photo CC0, Google Fonts OFL, Iconify Vector SVG, dan Lottie Vector Motion).

### 11.1 Filosofi Hybrid Offline-First & Siklus Pre-Flight Sebelum Frame 0
1. **Default 100% Offline (`NetworkMode.OFFLINE`)**: Secara bawaan, aplikasi berjalan dengan **Hard Kill-Switch Offline** aktif (`0 byte` trafik jaringan). Seluruh skrip — termasuk skrip yang mendeklarasikan `onlineAssets` dan memanggil API `online.*` serta `studio3D.online.*` — wajib langsung tampil utuh dan artistik di Mode Offline menggunakan **Deterministic Procedural Fallback** (`0 layar hitam`).
2. **Siklus Pre-Flight Sebelum Frame 0 (Invarian I3)**: Saat pengguna mengaktifkan `NetworkMode.ONLINE`, `PreFlightResolver` di sisi Kotlin memeriksa deklarasi `onlineAssets` dan pemanggilan kode **sebelum Frame 0 dimulai**:
   - Mengunduh aset hanya melalui gerbang tunggal paket `net/` (`SecureAssetDownloader` + `DomainAllowlist` + `SsrfValidator` + `AssetPayloadValidator`).
   - Memvalidasi *magic bytes* biner, sanitasi SVG (`SvgSanitizer`), sanitasi Lottie (`LottieSanitizer`), dan mengunci hash SHA-256 ke `ProjectAssetLock` di cache lokal `/vault/`.
   - Menyuntikkan peta aset lokal (`onlineAssetMap` -> `/vault/<sha256>.<ext>`) ke `prepareOnlineAssetsForJob()` di engine sebelum Frame 0 dirender.
   - Saat frame `0..N` dirender, pembacaan tekstur, gambar, font, ikon, dan model 3D terjadi **100% secara sinkron dari memori/penyimpanan lokal** tanpa jeda jaringan di tengah frame.
3. **WebView Zero-Internet Isolation (Invarian I1)**: WebView render *tidak pernah* mengakses internet secara langsung pada mode apa pun (`blockNetworkLoads = true`, CSP ketat, serta pemblokiran objek global `fetch`, `XMLHttpRequest`, `WebSocket`, `EventSource`, dan `importScripts`).

### 11.2 Skema Deklarasi `onlineAssets` di `/*<studio-meta>*/`
Deklarasikan kebutuhan aset cloud di dalam blok `/*<studio-meta> ... </studio-meta>*/` menggunakan `schemaVersion: 90` dan objek `onlineAssets`:

```js
/*<studio-meta>
{
  "schemaVersion": 90,
  "title": "Hybrid v9 — Photoreal HDRI 3D Studio",
  "defaultDurationSeconds": 15,
  "onlineAssets": {
    "hdri": "studio_small_09",
    "hdriResolution": "1k",
    "pbr": [
      { "id": "aerial_rocks_02", "resolution": "1k" },
      { "id": "wood_table_001", "resolution": "1k" }
    ],
    "models": [
      { "alias": "hero_statue", "id": "marble_bust_01", "resolution": "1k" }
    ],
    "photos": [
      { "alias": "hero_bg", "query": "minimalist concrete architecture shadow", "orientation": "portrait" }
    ],
    "fonts": [
      { "family": "Cinzel", "weights": [400, 700] },
      { "family": "Syne", "weights": [700, 800] }
    ],
    "icons": [
      "lucide:sparkles",
      "lucide:shield-check",
      "mdi:crown-outline"
    ],
    "lotties": [
      { "alias": "pulse_badge", "id": "pulse_badge" }
    ]
  },
  "props": [
    { "key": "headline", "label": "Headline", "type": "text", "default": "ATELIER V9" },
    { "key": "accentColor", "label": "Accent", "type": "color", "default": "#D4AF37" }
  ],
  "sfxCues": [
    { "time": 0.15, "id": "cinema_boom", "volume": 0.85 },
    { "time": 3.50, "id": "sparkle_chime", "volume": 0.80 }
  ]
}
</studio-meta>*/
```

**Detail Field `onlineAssets` (Sesuai `ProjectMetadataParser`):**
- `hdri` *(String)*: ID environment HDRI CC0 dari Poly Haven (contoh: `"studio_small_09"`, `"royal_esplanade"`, `"venice_sunset"`).
- `hdriResolution` *(String)*: `"1k"` (default, direkomendasikan) atau `"2k"`.
- `pbr` *(Array)*: Daftar material PBR CC0 Poly Haven `{ "id": "<material_id>", "resolution": "1k" }` (mendukung peta `diffuse`, `roughness`, dan `normal`).
- `models` *(Array)*: Daftar model 3D GLB/GLTF CC0 Poly Haven `{ "alias": "<alias_lokal>", "id": "<polyhaven_model_id>", "resolution": "1k" }`.
- `photos` *(Array)*: Daftar foto stok bebas royalti `{ "alias": "<alias_lokal>", "query": "<kata_kunci>", "orientation": "portrait" | "landscape" | "square" }` (mendukung Wikimedia Commons CC0 tanpa API key, atau Pexels/Pixabay jika key diatur di `SecureKeyVault`).
- `fonts` *(Array)*: Daftar keluarga Google Fonts OFL `{ "family": "<Nama Font>", "weights": [400, 700] }`.
- `icons` *(Array)*: Daftar ID ikon vektor Iconify berformat `"<prefix>:<name>"` (contoh: `"lucide:sparkles"`, `"lucide:shield-check"`, `"mdi:star-four-points"`, `"ph:seal-check-fill"`).
- `lotties` *(Array)*: Daftar animasi vektor Lottie `{ "alias": "<alias_lokal>", "id": "<id_atau_path_lottie>" }` (disanitasi oleh `LottieSanitizer`).

### 11.3 Referensi Lengkap Runtime API `online.*` (2D, Tipografi, Ikon & Remotion TSX)
Objek `online` tersedia secara otomatis di parameter scope Studio 2D/3D serta `window.online` di mode Remotion TSX:

- **`online.photo(ctx, alias, x, y, w, h, opts)`** & **`online.drawPhoto(ctx, alias, x, y, w, h, opts)`**:
  - Menggambar foto dari cache `/vault/` dengan opsi `{ radius: 24 * S, fit: "cover" | "contain", zoom: 1.08, alignX: 0.5, alignY: 0.5, opacity: 1.0, tint: "rgba(0,0,0,0.22)", borderColor: "#D4AF37", borderWidth: 2 * S }`.
  - Argumen `ctx` bersifat opsional (`online.photo("hero_bg", x, y, w, h, opts)` otomatis menggambar ke kanvas utama).
  - **Mode Remotion TSX / 1 Argumen**: Memanggil `online.photo("hero_bg")` (atau `staticFile("hero_bg")`) dengan 1 argumen string mengembalikan URL `/vault/` (saat sudah di-resolve) atau SVG Data-URI kartu fallback deterministik untuk dipakai langsung pada `<Img src={online.photo("hero_bg")} />` atau `<Img src={staticFile("hero_bg")} />`.
- **`online.font(familyName, weightOrCategory)`** & **`online.fontSpec(sizePx, familyName, weight, style)`**:
  - `online.font("Cinzel", "serif")` mengembalikan deklarasi CSS `font-family` lengkap dengan rantai fallback offline (`'Cinzel', 'Playfair Display', 'Instrument Serif', Georgia, serif`).
  - `online.fontSpec(64 * S, "Syne", 800)` mengembalikan string shorthand `ctx.font` lengkap (`"800 64px 'Syne', 'Plus Jakarta Sans', 'Inter', sans-serif"`).
  - Di **Remotion TSX**, Anda juga dapat mengimpor `@remotion/google-fonts/<FamilyName>` (contoh: `import { loadFont } from '@remotion/google-fonts/Cinzel'`) atau memanggil `window.online.font("Cinzel")`.
- **`online.icon(ctx, iconId, x, y, size, colorOrOpts)`** & **`online.drawIcon(ctx, iconId, x, y, size, colorOrOpts)`**:
  - Menggambar ikon SVG Iconify yang sudah disanitasi dan diwarnai secara dinamis (`colorOrOpts` dapat berupa string hex `"#D4AF37"` atau objek `{ color: "#D4AF37", opacity: 0.95 }`).
  - Jika dipanggil dengan 1 argumen `online.icon("lucide:sparkles")`, mengembalikan URL `/vault/` atau SVG fallback Data-URI untuk `<Img />`.
- **`online.lottie(ctx, alias, x, y, w, h, progress, opts)`** & **`online.drawLottie(ctx, alias, x, y, w, h, progress, opts)`**:
  - Merender frame ke-`progress` (`0..1`) dari animasi vektor Lottie ke kanvas 2D secara deterministik.
- **`online.isReady(aliasOrKey)`**, **`online.isOnlineMode()`**, **`online.getFallbacks()`**:
  - `online.isReady("hero_bg")` mengembalikan `true` bila aset sudah tersedia di cache `/vault/`.
  - `online.isOnlineMode()` mengembalikan status boolean apakah job saat ini dirender dengan Mode Online aktif.
  - `online.getFallbacks()` mengembalikan daftar info aset yang sedang menggunakan fallback prosedural.

### 11.4 Referensi Lengkap Runtime API `studio3D.online.*` (3D HDRI, GLB/GLTF & PBR)
Tersedia melalui `studio3D.online.*` maupun `sc.online.*` setelah `const sc = studio3D.createScene(...)`:

- **`studio3D.online.loadHDRI(sc, hdriId, opts)`** & **`studio3D.online.setHDRI(sc, hdriId, opts)`**:
  - Memasang tekstur HDRI Equirectangular dari Poly Haven melalui `THREE.PMREMGenerator` sebagai `sc.scene.environment` (dan opsional `sc.scene.background` jika `opts.background === true`).
  - Opsi: `{ exposure: 1.05, background: false, fallbackPreset: "apple_keynote" }`.
  - **Fail-Soft Offline Fallback**: Jika Offline atau HDRI belum diunduh, otomatis memasang pencahayaan studio `fallbackPreset` (`"apple_keynote"`, `"golden_hour"`, `"neon_cyber"`, atau `"rembrandt"`) + environment map prosedural sehingga objek 3D PBR tetap berkilau tanpa layar hitam.
- **`studio3D.online.loadPBR(materialId, opts)`**:
  - Mengembalikan `THREE.MeshStandardMaterial` dengan peta `map` (diffuse), `roughnessMap`, dan `normalMap` dari Poly Haven CC0.
  - Opsi: `{ color: "#FFFFFF", repeat: 2, roughness: 0.65, metalness: 0.10, normalScale: 0.85, envMapIntensity: 0.95, fallbackPreset: "marble" }`.
  - **Fail-Soft Offline Fallback**: Jika Offline, otomatis menginferensi nama material (`marble`, `wood`, `gold`, `brass`, `chrome`, `fabric`, `glass`, `concrete`, `stone`, `clay`) dan mengembalikan material PBR prosedural `createPbrMaterial()`.
- **`studio3D.online.loadModel(sc, aliasOrId, opts)`** & **`studio3D.online.addModel(sc, aliasOrId, opts)`**:
  - Memuat klon model 3D `.glb` / `.gltf` dari cache `/vault/`, menormalisasi *bounding box* secara otomatis ke ukuran studio (`opts.targetSize = 2.6`), mengaktifkan bayangan (`castShadow` & `receiveShadow`), dan menambahkannya ke `sc.scene`.
  - Opsi: `{ pos: [0, 0, 0], rot: [0, t * 0.4, 0], scale: 1.0, targetSize: 2.6, material: optionalCustomMat, preset: "gold", color: "#DFB24E" }`.
  - **Fail-Soft Offline Fallback**: Jika Offline atau model belum diunduh, otomatis merakit patung 3D prosedural multi-mesh (pedestal marmer berundak + pahatan torus knot metalik + cincin gimbal berputar) di koordinat yang sama.

### 11.5 Pola Wajib Penulisan Skrip Hybrid Offline-Fallback (Zero Black Screen)
Setiap skrip Hybrid v9.0 wajib mengikuti pola **Zero-Branching Fail-Soft** berikut agar 100% langsung tampil indah saat `NetworkMode.OFFLINE` dan otomatis naik kelas ke aset cloud saat `NetworkMode.ONLINE`:

```js
// 1. 3D Scene: Panggil loadHDRI / setHDRI + loadPBR + loadModel secara langsung.
// Engine otomatis beralih antara HDRI/PBR/GLB asli (/vault/) dan fallback prosedural!
const sc = studio3D.createScene({ mode: "pbr", lightingPreset: "apple_keynote", shadows: true, bloom: 0.16 });
studio3D.online.loadHDRI(sc, "studio_small_09", { exposure: 1.05, fallbackPreset: "apple_keynote" });

const plinthMat = studio3D.online.loadPBR("aerial_rocks_02", { repeat: 2, roughness: 0.45, fallbackPreset: "marble" });
const heroGroup = studio3D.online.loadModel(sc, "hero_statue", {
  pos: [0, 0.2, 0],
  rot: [0, t * 0.35, 0],
  targetSize: 2.5,
  preset: "gold"
});
sc.renderTo(ctx);

// 2. 2D & Tipografi: Panggil online.photo, online.icon, dan online.fontSpec secara langsung.
online.photo(ctx, "hero_bg", safe.x, safe.y, safe.w, 360 * S, { radius: 24 * S, fit: "cover", opacity: 0.92 });
online.icon(ctx, "lucide:sparkles", safe.x + 28 * S, safe.y + 28 * S, 44 * S, "#D4AF37");
ctx.font = online.fontSpec(56 * S, "Cinzel", 700);
```

### 11.6 Batasan Keamanan Zero-Trust & Atribusi Lisensi (Invarian I1–I5)
1. **Larangan Keras Pemanggilan Jaringan di JS/TSX**:
   - **DILARANG KERAS** menulis `fetch(...)`, `XMLHttpRequest`, `WebSocket`, `EventSource`, `importScripts(...)`, atau menyisipkan tag `<script src="...">` / `<img src="...">` dengan URL web eksternal mentah.
   - `ScriptSecurityScanner` akan memflag dan memblokir pola jaringan langsung di dalam skrip pengguna. Seluruh aset eksternal **wajib** dideklarasikan melalui `onlineAssets` dan diakses via `online.*`, `studio3D.online.*`, `staticFile(alias)`, atau `@remotion/google-fonts/*`.
2. **Isolasi Rahasia `SecureKeyVault` (Invarian I5)**:
   - API Key pengguna (Gemini, OpenAI, Anthropic, OpenRouter, Groq, DeepSeek, Pexels, Pixabay) disimpan terenkripsi AES-256-GCM di `AndroidKeyStore` (`SecureKeyVault`) dan **tidak pernah** dapat diakses dari JavaScript WebView maupun diekspor ke file proyek `.json`.
3. **Lisensi & Atribusi Otomatis**:
   - Aset 3D/HDRI/PBR Poly Haven berlisensi **CC0 (Public Domain)**.
   - Google Fonts berlisensi **SIL Open Font License (OFL)**.
   - Foto stok Wikimedia Commons / Pexels / Pixabay beserta atribusi fotografernya tercatat otomatis di `ProjectAssetLock` dan dapat dilihat kapan saja di **Security Center & Pre-Flight Sheet**.

