# CodeToVideoStudio v7.0.0 — iOS Liquid Glass Pro, Omni-Engine & Original DKV Masterpiece Studio Skill Manual

Panduan resmi **single-source-of-truth** untuk menulis skrip animasi 2D, 3D, Remotion React/TSX, HTML/CSS/SVG/Tailwind, p5.js, maupun GLSL Shadertoy **100% offline** di **CodeToVideoStudio v7.0.0 ("iOS Liquid Glass Pro & Visual Perfection Edition")** — kompatibel penuh dengan dokumen `v6.0.0` dan `v5.0.0`.

> **Tujuan dokumen ini**: Memastikan setiap kode yang ditulis manusia maupun AI langsung jalan mulus pada percobaan pertama — bebas layar hitam, bebas error `Identifier 'clamp' has already been declared`, 100% scrub-safe saat timeline digeser maju/mundur, terus bergerak hidup sepanjang **4-Act Continuous Choreography (0.0s–15.0s)**, dan tampil setara eksibisi seni rupa murni + agensi DKV komersial di rasio `9:16`, `16:9`, `1:1`, maupun `4:5`.

---

## 1. Omni-Engine Universal Runtime v7.0 (6 Mode Otomatis + Smart Mode Mismatch Guard — 100% Offline)

OmniRouter otomatis mendeteksi dan mengeksekusi **6 jenis kode animasi web** secara deterministik tanpa koneksi internet (0% panggilan CDN eksternal), dilengkapi **Smart Mode Mismatch Guard** yang otomatis mendeteksi ketidakcocokan antara format skrip intrinsik dan mode manual serta melakukan *auto-fallback* agar preview maupun ekspor tidak pernah menghasilkan layar hitam:

### 1.1 `studio-v6` (Studio Native 2D / 3D — Default)
- Mendukung `schemaVersion: 70` serta kompatibel 100% mundur dengan `schemaVersion: 60, 50, 40, 31, 30, 21, 11`.
- **Lexical Scope Isolation (Anti-Collision)**: Seluruh helper matematika bawaan (`clamp`, `lerp`, `mix`, `smoothstep`, `ease`, `random`, `spring`, `interpolate`, `bezier`) berada di *outer sandbox scope*. Jika skrip user mendeklarasikan `const clamp = ...` atau `function lerp(...)`, skrip **tidak akan pernah crash** dengan `SyntaxError: Identifier has already been declared`.

### 1.2 `remotion-native` (Real Remotion React / TSX / JSX — 100% Offline)
- Dikompilasi secara offline menggunakan **Sucrase** (real JSX/TSX + TypeScript transpiler) + **React 18** + **Offline Tailwind CSS JIT** + **`remotion_shim.js`**.
- **Module Resolver Offline**:
  - `'react'`, `'react-dom'`, `'react/jsx-runtime'`
  - `'remotion'`: `AbsoluteFill`, `Sequence`, `Series` (+ `Series.Sequence`), `Loop`, `Freeze`, `Img`, `Audio`, `OffthreadVideo` (safe fallback), `Video`, `Composition`, `registerRoot`, `useCurrentFrame`, `useVideoConfig`, `spring`, `interpolate`, `interpolateColors`, `Easing` (lengkap dengan `bezier`, `in`, `out`, `inOut`, `elastic`, `bounce`), `random`, `staticFile` (tersambung langsung ke **Media Aset Lokal** + fallback SVG elegan), `delayRender`, `continueRender`.
  - `'@remotion/transitions'` (+ subpath `/fade`, `/slide`, `/wipe`, `/flip`, `/clock-wipe`): `TransitionSeries`, `linearTiming`, `springTiming`.
  - `'@remotion/shapes'` (`Rect`, `Circle`, `Triangle`, `Star`, `Polygon`, `Pie`), `'@remotion/paths'` (`evolvePath`, `getLength`, `getPointAtLength`), `'@remotion/noise'` (`noise2D`, `noise3D`), `'three'`.
  - **Dynamic `'lucide-react'` ES6 Proxy Shim**: Ikon vektor SVG tajam untuk ikon populer (`Sparkles`, `ShieldCheck`, `ArrowUpRight`, `Star`, `Check`, `ShoppingBag`, dll.) + fallback `Proxy` otomatis sehingga nama ikon apa pun tidak pernah menyebabkan crash React.
  - **Wildcard `'@remotion/google-fonts/*'` Auto-Mapper**: Memetakan import font Google ke 4 font offline bawaan (`'Plus Jakarta Sans'`, `'Playfair Display'`, `'Inter'`, `'JetBrains Mono'`).
- **Auto-Entry Resolver**: Mendeteksi otomatis komponen utama dari `registerRoot(...)`, `<Composition component={...} />`, `export default`, atau komponen PascalCase utama.

### 1.3 `html-sandbox` (HTML / CSS / SVG / Tailwind + Deterministic Time Virtualizer)
- Menerima dokumen `<!DOCTYPE html>`, potongan `<style> + <div> + <script>`, maupun `<svg>` animasi dan otomatis membungkusnya (`normalizeHtmlSandboxDocument`) ke dalam kontainer `W × H` (`overflow: hidden`) dengan sanitasi `<script>` sebelum serialisasi SVG `<foreignObject>`.
- **Deterministic Time Virtualizer (`time_virtualizer.js`)**: Membajak `performance.now()`, `Date.now()`, `requestAnimationFrame()`, `setTimeout()`, `setInterval()`, Web Animations API (`document.getAnimations()`), dan GSAP `globalTimeline` agar terkunci deterministik ke `tMs = (frame / fps) * 1000`.

### 1.4 `web-creative` (Vanilla Three.js / Canvas 2D / GSAP Offline)
- Menyediakan `THREE` (Three.js r149 WebGL2), `gsap` (GSAP 3.12.5 offline core), `canvas`, `ctx`, `W`, `H`, `t`, `frame`, `fps`.

### 1.5 `p5-native` (p5.js Sketch Deterministik)
- Menjalankan sketsa `function setup()` & `function draw()` (maupun instance mode) menggunakan **p5.js 1.9.4 offline** dengan `randomSeed(seed)`, `noiseSeed(seed)`, `frameCount = frame + 1`, dan `noLoop()` + `redraw()` per frame.

### 1.6 `glsl-shader` (GLSL Shadertoy Fragment Shader)
- Otomatis mendeteksi `void mainImage(out vec4 fragColor, in vec2 fragCoord)` dan merender di WebGL2 dengan uniform standar `iResolution`, `iTime`, `iTimeDelta`, `iFrame`, `iMouse`, serta `iChannel0` dari aset media lokal.

---

## 2. Original DKV Masterpiece & Commercial Art Engine v7.0 (`dkv.*`, `studio3D.art.*`, `ui.affiliate.*`)

Alih-alih menggunakan template pasaran yang kaku, CodeToVideoStudio v7.0 menerapkan **Ilmu Seni Rupa Murni, Disiplin DKV Komersial & Koreografi 4 Babak Penuh (`0.0s–15.0s`)**:
- **Aturan Komposisi Warna 60-30-10 & WCAG Contrast >= 4.5:1**:
  - `60%` **Canvas / Gallery Void** (`canvas60` — contoh `#F3EDE1` Museum Rag atau `#12100E` Chiaroscuro Obsidian)
  - `30%` **Architectural Plinth / Secondary Surface** (`surface30` — contoh `#E5DCCB` atau `#2A2521`)
  - `10%` **Focal Callout / Spec Pin / CTA Accent** (`accent10` — contoh `#9E472A` Copper Leaf atau `#D4A359` Sundial Gold)
  - **Primary Typographic Ink** (`inkText` — wajib rasio kontras WCAG >= 4.5:1 terhadap `canvas60`).
- **Kurva Easing Standar Agensi (`dkv.EASE.agencyExpo`)**:
  - `dkv.EASE.agencyExpo(x)` (`cubic-bezier(0.16, 1, 0.3, 1)`): akselerasi awal tegas dengan pendaratan akhir sehalus sutra (0% gerak linear kaku).
- **Mandatory 4-Act Continuous Motion Choreography (`0.0s–15.0s`)**:
  - **Act 1 (`0.0s–3.5s`)**: Hook & Reveal Puitis (Ink-Bleed Mask / Shoji Aperture / Sundial Dawn / CMYK Misregistration -> Lock).
  - **Act 2 (`3.5s–7.5s`)**: Callout Spesifikasi #1 & #2 + Orbit Kamera / Macro Sweep.
  - **Act 3 (`7.5s–11.5s`)**: Callout Spesifikasi #3 + Kartu Bukti Klinis (*Live Count-Up Number* `0% -> 99.4%`).
  - **Act 4 (`11.5s–15.0s`)**: Climax Spotlight, Continuous Breathing & Bottom-Locked Safe-Zone CTA.

### A. Fine-Art 2D Composition & Printmaking (`dkv.art`)
- `dkv.art.goldenGrid(W, H, { drawGuides: true, guideColor, spiralTurns: 4 })`:
  - Menghitung pembagian **Golden Ratio Fibonacci (`1 : 1.618`)**, mengembalikan `{ phi, colMajor, colMinor, rowMajor, rowMinor, focalA, focalB, focalC, focalD }`, dan menggambar garis bantu spiral Fibonacci tipis.
- `dkv.art.drawTactileSubstrate(ctx, W, H, { preset: "museum_rag" | "washi_fibers" | "archival_cotton", bgColor, inkColor, grainOpacity, fiberCount })`:
  - Merender latar kertas arsip museum dan serat kapas/washi mikro secara deterministik.
- `dkv.art.drawEngravedHatch(ctx, x, y, w, h, { spacing, angleDeg, crossHatch, color, lineWidth })`:
  - Efek arsiran ukiran tembaga (*copperplate / lithograph cross-hatching*) untuk bayangan arsitektural.
- `dkv.art.drawInkBleedMask(ctx, cx, cy, radius, progress, drawContentFn)`:
  - Masking reveal organik bertinta *Sumi-e / Watercolor Bloom* untuk membuka foto produk secara puitis.
- `dkv.art.drawChromaticMisregister(ctx, offsetPx, { cyanColor, magentaColor }, drawFn)`:
  - Simulasi cetak *Risograph / Silkscreen* di mana layer warna CMYK terpisah saat bergerak lalu mengunci tajam (`offsetPx -> 0.0px`) saat berhenti (*Registration Lock*). Mendukung baik `(ctx, offsetPx, opts, drawFn)` maupun `(ctx, offsetPx, drawFn)`.
- `dkv.art.drawMoireField(ctx, cx, cy, w, h, { pattern: "concentric" | "radial" | "wave", rings, phase, offsetX, offsetY, colorA, colorB, lineWidth })`:
  - Pola gelombang interferensi optik (*Bridget Riley / Victor Vasarely Op-Art*) yang mengarahkan mata ke pusat produk. Mendukung baik `(ctx, cx, cy, w, h, opts)` maupun `(ctx, cx, cy, radius, opts)`.
- `dkv.art.drawProceduralHeroProduct(ctx, cx, cy, w, h, { variant: "dropper_serum" | "espresso_bottle" | "skincare_jar" | "botanical_spray" | "luxury_box" | "bottle" | "jar" | "box", bodyColor, accentColor, labelColor, brand, title, subtitle })`:
  - Ilustrasi kemasan produk 3D-shaded megah (**38%–46% tinggi layar**) dengan pencahayaan silinder softbox, pipet/tutup metalik, bayangan kontak berlapis, dan label tipografi `P.brand` & `P.productName` jika user belum mengunggah foto produk lokal. Mendukung signature 5-arg `(ctx, cx, cy, scale, opts)` maupun 6-arg `(ctx, cx, cy, w, h, opts)`.

### B. Editorial Typography & Fine-Art Motion (`dkv.type` & `dkv.motion`)
- `dkv.type.drawMaskedHeadline(ctx, text, x, y, { size, font, weight, color, maxWidth, progress, stagger })`:
  - Animasi judul *overflow-hidden baseline reveal* per baris dengan kurva `dkv.EASE.agencyExpo`.
- `dkv.type.drawMuseumPlacard(ctx, x, y, { fig, title, taxonomy, batch, color, accent, width, progress })`:
  - Header kartu katalog pameran museum (`FIG. 01 // ARCHIVE`, nomor batch, garis tipis `1px`, dan tanda registrasi cetak `+`) dengan Auto Viewport Clamping.
- `dkv.type.drawVerticalKanjiAxis(ctx, text, x, y, { size, color, opacity, spacing, progress })`:
  - Tipografi aksis vertikal bergaya editorial Jepang/Swiss.
- `dkv.motion.shojiAperture(ctx, W, H, openProgress, { panelColor, borderColor, latticeColor })`:
  - Transisi pintu geser arsitektural *Shoji* yang membuka ruang pamer.
- `dkv.motion.loomWeave(ctx, ribbons, drawHeroFn)`:
  - Menenun pita-pita tipografi secara bergantian di **belakang** (*warp*) dan di **depan** (*weft*) produk utama untuk menciptakan kedalaman 2.5D sejati.

### C. Sculptural 3D Fine-Art & Commercial Packaging (`studio3D.art` & `studio3D.product`)
Di dalam scene `const sc = studio3D.createScene({ mode: "pbr", lightingPreset: "golden_hour", shadows: true })`:
- `sc.art.addSundialRig({ progress: p, gobos: "arch_colonnade" | "venetian" | "botanical", plinthColor, keyColor, rimColor, radius })`:
  - Pencahayaan *Chiaroscuro Caravaggio* dengan bayangan arsitektur Gobo yang menyapu 180 derajat mengelilingi monolit produk.
- `sc.art.createCalderMobile(items, { time: t, rodColor, anchorY, armSpan })`:
  - Instalasi patung kinetik gantung *Alexander Calder* yang berayun dalam keseimbangan pendulum harmonik.
- `sc.art.createKintsugiStage({ joinProgress, stoneColor, goldColor, veinGlow, time: t })`:
  - Panggung keramik basalt terbelah dengan urat sambungan emas 24K (*Kintsugi Urushi*) dan kepingan orbital yang menyatu kembali.
- `sc.product.addPackaging(type, { bodyColor, capColor, labelColor, position, scale })`:
  - Primitif kemasan produk 3D PBR siap pakai: `"bottle"`, `"spray_bottle"`, `"dropper_serum"`, `"pouch"`, `"box"`, `"jar"`.
- `sc.product.addHeroCutout(assetAlias, { position, width, height, floatAmp, time: t })`:
  - Memasang foto produk transparan hasil **Smart Product Cutout** ke panggung 3D dengan *alpha-test shadow* dan *rim-light* yang mengikuti bentuk asli botol/produk.
- `sc.cam3D.commercialMove(preset, p, { target, radius, height })`:
  - Koreografi kamera komersial mewah: `"sculptural_pan"`, `"sundial_orbit"`, `"macro_tilt_reveal"`, `"rack_focus_push"`.

### D. Anti-Slop Commercial & Affiliate Callout Kit v7.0 (`ui.affiliate` — Auto Viewport Clamping & Bottom-Locked Safe-Zone)
- `ui.affiliate.drawSpecCallout(ctx, targetX, targetY, cardX, cardY, title, subtitle, { progress, accent, textColor, bgColor })`:
  - Pin titik fokus berdenyut halus pada produk dengan garis penunjuk *L-leader* yang tumbuh (`0 -> 1`) menuju kartu spesifikasi editorial. Mendukung signature 8-arg maupun 6-arg `(ctx, targetX, targetY, cardX, cardY, { label, value, ... })`, serta menerapkan **Auto Viewport Clamping** (`cardX = clamp(cardX, safe.left, safe.right - cardW)`) agar tidak pernah terpotong keluar batas layar.
- `ui.affiliate.drawProofCard(ctx, x, y, w, h, { metric, title, subtitle, badge, progress, bgColor, textColor, accent })`:
  - Kartu bukti klinis / klaim utama berdesain monospaced bersih dan lencana verifikasi dengan Auto Viewport Clamping. Mendukung signature 6-arg maupun 5-arg `(ctx, x, y, w, opts)`.
- `ui.affiliate.drawBeforeAfterWipe(ctx, x, y, w, h, splitProgress, drawBeforeFn, drawAfterFn, { accent, labelBefore, labelAfter })`:
  - Komparasi *Before vs After* dengan garis pembagi emas yang menyapu mulus.
- `ui.affiliate.drawMacroLens(ctx, cx, cy, radius, { zoom: 2.4, label, accent, bgColor, textColor }, drawZoomedContentFn)`:
  - Kaca pembesar optik melingkar untuk menonjolkan detail tekstur bahan/produk.
- `ui.affiliate.drawSafeCta(ctx, safe, text, { progress, pulse, bgColor, textColor, accent, subtext })`:
  - Footer Call-To-Action elegan yang **terkunci ketat di zona aman bawah layar** (`[H * 0.74, H * 0.87 - cardH]` pada 9:16) sehingga tidak pernah menimpa judul di atas layar maupun tertutup tombol TikTok/Reels/Shopee. Mendukung signature `(ctx, safe, text, opts)` maupun `(ctx, { text, subtext, ... })`.

### E. Smart Product Media Tools (di Dialog `Media`)
1. **1-Tap Smart Product Cutout (Border-Seeded Flood-Fill — Anti-Bolong)**:
   - Algoritma *Breadth-First Flood-Fill* yang dimulai **hanya dari 4 sisi tepi luar gambar** (`x=0, x=w-1, y=0, y=h-1`) menggunakan jarak warna perseptual, dilengkapi slider **Sensitivitas Tepi (Tolerance)**, **Feather Tepi (0–3px)**, dan **Spill Cleanup**.
   - Warna putih/terang di **dalam** bodi produk atau teks kemasan yang tidak menyambung ke tepi luar gambar dijamin **100% utuh (tidak pernah bolong)**.
2. **Auto 60-30-10 Fine-Art Color Harmonizer**:
   - Mengekstrak palet `canvas60`, `surface30`, `accent10`, dan `inkText` (dengan jaminan kontras WCAG >= 4.5:1) langsung dari foto produk, lengkap dengan tombol 1-tap **"Terapkan Palet 60-30-10 ke Props"**.

---

## 3. Kontrak Metadata & Checklist Anti-Layar-Hitam

### A. Contoh Canonical `/*<studio-meta>*/` (v7.0)
```js
/*<studio-meta>
{
  "schemaVersion": 70,
  "title": "MP 01: Archival Herbarium & Lithograph",
  "defaultDurationSeconds": 15,
  "seed": 701,
  "colorGrade": "none",
  "props": [
    { "key": "brand", "label": "Maison / Brand", "type": "text", "default": "ATELIER BOTANICA" },
    { "key": "productName", "label": "Nama Produk", "type": "text", "default": "SERUM NEROLI N°01" },
    { "key": "canvas60", "label": "60% Archival Rag", "type": "color", "default": "#F3EDE1" },
    { "key": "surface30", "label": "30% Specimen Card", "type": "color", "default": "#E5DCCB" },
    { "key": "accent10", "label": "10% Copper Leaf", "type": "color", "default": "#9E472A" },
    { "key": "inkText", "label": "Lithograph Ink", "type": "color", "default": "#1C1916" }
  ],
  "audio": {
    "bgmPreset": "lofi_warm_piano",
    "bgmVolume": 0.25,
    "ambience": "warm_room_tone",
    "ambienceVolume": 0.14,
    "cues": [
      { "at": 0.15, "sfx": "editorial_paper_fold", "gain": 0.72 },
      { "at": 3.50, "sfx": "silk_swoosh", "gain": 0.65 },
      { "at": 11.60, "sfx": "apple_pay_chime", "gain": 0.70 }
    ]
  }
}
</studio-meta>*/
```

### B. Variabel Runtime Global & Font Offline
| Kategori | Variabel Tersedia |
| --- | --- |
| **Kanvas & Dimensi** | `ctx`, `W`, `H`, `S` (`Math.min(W, H) / 1080`) |
| **Waktu & Frame** | `t` (detik), `D` (total durasi), `p` (`0..1`), `frame`, `fps` |
| **Properti & Math** | `P` (objek props), `ease`, `Easing`, `rand(i)`, `random(seed)`, `spring`, `interpolate`, `bezier`, `clamp`, `lerp`, `mix`, `smoothstep`, `clampNum`, `lerpNum` |
| **DKV & Affiliate v7.0** | `dkv` (`dkv.EASE`, `dkv.art`, `dkv.type`, `dkv.motion`), `ui.affiliate`, `studio3D.art`, `studio3D.product`, `sc.cam3D.commercialMove` |
| **Engine & Modul v5.0** | `cam`, `cam2D`, `ui`, `fx`, `rm`, `studio3D`, `rig2D`, `world2D`, `assets`, `audio`, `sfx`, `music`, `phys2D`, `phys3D` |
| **Font Offline Preloaded** | `'Plus Jakarta Sans'`, `'Playfair Display'`, `'Inter'`, `'JetBrains Mono'` |

---

## 4. Fitur Inti Studio Craft v5.0 (100% Kompatibel di v7.0 & v6.0)

### A. Safe-Zone Otomatis (`ui.safeRect`) & Smart Transitions (`rm.fx`)
- `const safe = ui.safeRect(W, H)` -> `{ x, y, w, h, left, top, right, bottom, cx, cy, padX, padTop, padBottom, ratio }`.
- `rm.transitionSeries([...])` & `rm.fx` (`whipPan`, `matchCutZoom`, `irisReveal`, `shutterFlash`, `kineticSplit`, `fade`, `slide`, `wipe`, `iris`, `clockWipe`, `zoomBlur`, `filmBurn`, `lightLeak`).
- **Kamera 2D Auto-Director (`cam2D`)**: `const c2 = cam2D.follow(targetX, targetY, 1.45, ease.apple(p)); cam2D.apply(ctx, c2);` + `cam2D.shake(amp, freq)`.

### B. Kinetic Mograph (`rm`)
- `rm.spring`, `rm.beatSpring(frame, { base: 1.0, intensity: 0.22 })`, `rm.interpolate`, `rm.interpolateColors` (OKLab), `rm.sequence`, `rm.series`.
- `rm.EZ` (`amTail`, `amMid`, `amSym`, `amSmooth`, `amOut`, `whip`), `rm.add`, `rm.evalCamChain`.
- `rm.measureTextWidth`, `rm.fitText`, `rm.wrapText`, `rm.drawKineticRow`, `rm.drawKineticText`, `rm.drawTile`, `rm.drawWaveform`, `rm.evolvePath`, `rm.drawRibbon`, `rm.drawSquircle`, `rm.drawOrganicBlob`, `rm.drawRingProgress`, `rm.noise2D`, `rm.noise3D`.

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

## 5. Katalog Audio Studio (317+ SFX & Foley + 21 Ambience + 6 BGM)

- **Procedural BGM (`audio.bgmPreset` / `music.bed`)**: `lofi_warm_piano`, `editorial_minimal_pad`, `upbeat_explainer_marimba`, `dark_suspense_pulse`, `cinematic_emotional_strings`, `playful_toon_plucks`.
- **Editorial & Lab Foley**: `editorial_paper_fold`, `blueprint_ruler_slide`, `drafting_pen_stroke`, `page_flip`, `paper_slide`, `lab_pipette_drop`, `microscope_dial_click`, `glass_beaker_tap`, `cardboard_open`, `scissor_cut`.
- **Micro-Haptics & UI**: `haptic_tick`, `haptic_subtle_tick`, `haptic_confirm_double`, `haptic_error_thud`, `soft_ui_focus`, `dial_detent_pro`, `camera_shutter_pro`, `apple_pay_chime`, `notification_harmony`, `glass_tap`, `crystal_tap`, `mech_key_click`.
- **Cinema & Transisi**: `silk_swoosh`, `whip_pan`, `match_cut_whoosh`, `shutter_flash_snap`, `kinetic_split_slide`, `iris_portal_open`, `cinema_riser_braam`, `cinema_impact_deep`, `sub_swell_clean`, `sub_drop`, `impact_thud`, `braam_low`, `tape_rewind`, `hologram_hum_burst`, `sonar_ping`.
- **Botanical, Alam & Makhluk**: `water_drop`, `dew_drop_plink`, `root_grow_creak`, `seed_pop`, `branch_snap`, `pruning_snip`, `mist_spray`, `soil_crunch`, `leaf_rustle`, `shrimp_sonic_snap`, `whale_distant_call`, `crab_claw_click`, `bee_buzz_pass`.
- **Ambience Beds (21)**: `warm_room_tone`, `botanical_air`, `lofi_garden`, `keynote_pulse`, `documentary_pulse`, `ios_glass_chimes`, `warm_pad`, `dark_cinema`, `dark_cinema_drone`, `warm_editorial_hum`, `room_tone`, `soft_wind`, `soil_nature`, `night_rain`, `soft_rain`, `heavy_thunder_rumble`, `underwater_bubbles`, `night_crickets`, `deep_space`, `tech_minimal`, `acoustic_studio`.
