# CodeToVideoStudio v5.0.0 — Studio Craft Engine Skill Manual

Panduan resmi **single-source-of-truth** untuk menulis skrip animasi 2D & 3D 100% offline di **CodeToVideoStudio v5.0.0 ("Studio Craft")** — berlaku identik di **Android** maupun **Windows Desktop**.

> **Tujuan dokumen ini**: Memastikan setiap skrip yang ditulis manusia maupun AI langsung jalan mulus pada percobaan pertama — bebas layar hitam, bebas error runtime, 100% scrub-safe saat timeline digeser maju/mundur, dan tampil setara studio motion-graphics profesional di rasio `9:16`, `16:9`, `1:1`, maupun `4:5`.

---

## 1. Kontrak Wajib, Metadata & Checklist Anti-Layar-Hitam

### A. Kontrak Output & Determinisme
1. **Satu File JavaScript Murni**: Tanpa HTML, React, JSX, `import`, atau `export`.
2. **Awali dengan Blok Metadata Valid** `/*<studio-meta> ... </studio-meta>*/`:
   - `"schemaVersion": 50` (kompatibel penuh dengan `11, 21, 30, 31, 40`).
   - `"title"`: Judul proyek singkat & jelas (otomatis menyinkronkan nama proyek di Top Bar & tab Simpan).
   - `"defaultDurationSeconds"`: `1..180` detik.
   - `"seed"`: Angka deterministik (contoh `501`).
   - `"colorGrade"`: Gunakan `"none"` untuk 2D Swiss Editorial & 3D Toon agar warna 100% tajam tanpa pudar. Opsi grade lain: `"apple_clean"`, `"cinema_warm"`, `"noir_contrast"`, `"pastel_air"`, `"kodak_2383"`, `"fuji_warm_film"`, `"pixar_vibrant"`, `"kinfolk_editorial"`, `"moonlight_blue"`, `"botanical_rich"`, `"noir_gold"`, `"cinema_teal_orange"`.
   - `"props"`, `"scenes"`, `"audio"` (`bgmPreset`, `bgmVolume`, `ambience`, `ambienceVolume`, `cues`), dan opsional `"subtitles"`.
3. **100% Deterministik & Scrub-Safe**:
   - **DILARANG** memakai `Math.random()`, `Date.now()`, `performance.now()`, `setTimeout`, `setInterval`, `requestAnimationFrame`, `window`, `document`, atau `fetch`.
   - **DILARANG** menyimpan state mutable lintas frame (`let x = 0; x += 2;`) — setiap frame dievaluasi independen sehingga scrubbing timeline maju/mundur harus menghasilkan piksel identik. Gunakan `frame`, `t`, `p`, `rand(seed)`, `studio3D.rng(seed)`, atau `rm.noise2D(x, y)`.
   - Di dalam callback `rm.transitionSeries` / `rm.series`, **selalu gunakan `sc.localFrame`, `sc.localTime`, atau `sc.progress`** (bukan `frame` global) agar tiap adegan selalu masuk dari awal.
4. **Urutan Render Wajib (Strict Layer Isolation & Single Color Path)**:
   - `[1]` **Background 2D Penuh**: selalu isi kanvas dulu (`ctx.fillStyle = "#F6F7F9"; ctx.fillRect(0, 0, W, H);`) agar bebas layar hitam.
   - `[2]` **World 2D / 3D**: gambar panggung 2D atau panggil `sc.renderTo(ctx)` untuk 3D WebGL2.
   - `[2b]` **Color Grade Opsional**: `fx.grade(ctx, ...)` **HANYA boleh dipanggil sebelum HUD 2D**. Memanggil `fx.grade()` setelah HUD/teks akan ditolak oleh guard `[studio3D:E201]`.
   - `[3]` **HUD & Tipografi 2D Tajam**: `ui.*`, `ui.comic.*`, `rm.drawKineticRow`, `rm.drawTile` — **tanpa `ctx.filter`** dan tanpa composite `lighter`/`screen`/`overlay` agar teks tidak pernah buram atau wash-out.
   - `[4]` **Captions / Subtitle**: `ui.captions(ctx, cues, t, opts)` sebagai layer paling akhir di zona aman bawah.
5. **Safe 3D Auto-Isolation & Tata Letak Responsif**:
   - Skrip 2D murni berjalan 100% di Canvas 2D tanpa overhead WebGL2 (WebGL2 hanya aktif otomatis bila skrip memanggil `studio3D.*`).
   - Eksekusi gambar langsung di top-level skrip (jika membuat fungsi `function render()`, pastikan dipanggil di akhir skrip).
   - Selalu ukur koordinat & font relatif terhadap `W`, `H`, `S = Math.min(W, H) / 1080`, dan `const safe = ui.safeRect(W, H)` agar tidak pernah terpotong tombol TikTok/Reels/Shorts.

### B. Contoh Canonical `/*<studio-meta>*/`
```js
/*<studio-meta>
{
  "schemaVersion": 50,
  "title": "Contoh Studio Craft v5.0",
  "defaultDurationSeconds": 8,
  "seed": 501,
  "colorGrade": "none",
  "props": [
    { "key": "headline", "label": "Judul Utama", "type": "text", "default": "PRESISI TANPA NOISE" },
    { "key": "accent", "label": "Warna Aksen", "type": "color", "default": "#2563EB" },
    { "key": "speed", "label": "Kecepatan", "type": "range", "default": "1.0", "min": 0.5, "max": 2.0, "step": 0.1 }
  ],
  "scenes": [
    { "id": "s1", "label": "Pembuka", "start": 0.0, "end": 4.0 },
    { "id": "s2", "label": "Data Utama", "start": 4.0, "end": 8.0 }
  ],
  "audio": {
    "bgmPreset": "editorial_minimal_pad",
    "bgmVolume": 0.28,
    "ambience": "warm_room_tone",
    "ambienceVolume": 0.12,
    "cues": [
      { "at": 0.2, "sfx": "editorial_paper_fold", "gain": 0.72, "pan": 0.0, "pitch": 1.0, "reverb": "room" },
      { "at": 4.0, "sfx": "kinetic_split_slide", "gain": 0.78 }
    ]
  },
  "subtitles": [
    { "start": 0.2, "end": 3.8, "text": "Visual tajam yang selalu berada di zona aman" },
    { "start": 4.1, "end": 7.8, "text": "Dengan transisi mulus tanpa layar hitam" }
  ]
}
</studio-meta>*/
```
*(Catatan: `subtitles` mendukung array `[{ start, end, text }]`, objek `{ enabled, preset, accentColor, yRatio, cues: [...] }`, atau teks SRT. `audio.bgmPreset` juga kompatibel dengan `music.bed`.)*

### C. Variabel Runtime Global & Font Offline
| Kategori | Variabel Tersedia |
| --- | --- |
| **Kanvas & Dimensi** | `ctx`, `W`, `H`, `S` (`Math.min(W, H) / 1080`) |
| **Waktu & Frame** | `t` (detik), `D` (total durasi), `p` (`0..1`), `frame`, `fps` |
| **Properti & Math** | `P` (objek props), `ease`, `Easing`, `rand(i)`, `spring`, `interpolate`, `bezier`, `clamp`, `lerp`, `clampNum`, `lerpNum` |
| **Engine & Modul** | `cam`, `cam2D`, `ui`, `fx`, `rm`, `studio3D`, `rig2D`, `world2D`, `assets`, `audio`, `sfx`, `music`, `phys2D`, `phys3D` |
| **Font Offline Preloaded** | `'Plus Jakarta Sans'`, `'Playfair Display'`, `'Inter'`, `'JetBrains Mono'` |

---

## 2. Prinsip Koreografi Gerak & Kalibrasi Visual (Anti-PowerPoint)

1. **3 Fase Wajib per Elemen (`Masuk -> Hidup -> Keluar`)**:
   - Setiap judul, kartu data, atau karakter wajib memiliki animasi masuk (`rm.spring`), gerak mikro saat diam (*breathing*, drift halus, atau pantulan beat — **jangan biarkan subjek utama statis > 6 frame**), dan transisi keluar yang disengaja.
   - Setiap pergantian adegan membawa *visual bridge* (warna aksen, arah gerak, atau objek yang nyambung) agar tidak terasa seperti slide presentasi kaku.
2. **Overlapping Camera Physics (65%–84%)**:
   - Jangan pernah membiarkan kamera berhenti total (`V = 0`) sebelum gerak berikutnya dimulai. Mulai segmen kamera baru pada **65%–84%** progres segmen sebelumnya memakai `rm.evalCamChain` + kurva `rm.EZ` (`amTail`, `amMid`, `amSym`, `amSmooth`, `amOut`, `whip`):
```js
const camChain = rm.evalCamChain(frame, [
  { s: 0,  e: 36, dy: -40 * S, ds: 0.08, ez: rm.EZ.amTail },
  { s: 24, e: 66, dx: 120 * S, ds: 0.14, ez: rm.EZ.amMid }, // overlap di 67% gerak pertama
  { s: 52, e: 90, dx: -80 * S, ds: -0.10, ez: rm.EZ.amOut }
], { x: 0, y: 0, s: 1, r: 0 });
// Return: { x, y, z, s, r, vx, vy, speed }
```
3. **Kalibrasi Warna, Kontras & Anti-Overexposure**:
   - Gunakan maksimal **1–2 warna aksen** dengan latar bersih (`#F6F7F9` terang atau `#0B0D11` gelap).
   - Di 3D, **hindari albedo putih murni `#FFFFFF`** karena mudah clipping/silau; pakai `#F2EFE6` atau `studio3D.safe.clampColor(hex)`.
   - Ukur lebar teks sebelum menggambar dengan `rm.measureTextWidth(text, fontSpec)` atau bungkus otomatis dengan `ui.wrapText(ctx, text, maxW)` agar teks tidak pernah keluar `safe.w`.

---

## 3. Fitur Inti Studio Craft v5.0

### A. Safe-Zone Otomatis (`ui.safeRect`)
Menjamin teks, kartu, dan HUD aman dari overlay UI TikTok, Reels, YouTube Shorts, maupun widescreen:
```js
const safe = ui.safeRect(W, H); // atau ui.safeRect(W, H, "9:16")
// Return: { x, y, w, h, left, top, right, bottom, cx, cy, padX, padTop, padBottom, ratio }
```

### B. Smart Transitions (`rm.fx` & `rm.transitionSeries`)
Semua transisi dirender di kanvas komposit anti-kedipan-hitam (*zero black-flash*):
- `rm.fx.whipPan(ctx, u, drawA, drawB, { direction: "left" | "right", accentColor })`
- `rm.fx.matchCutZoom(ctx, u, drawA, drawB)`
- `rm.fx.irisReveal(ctx, u, drawA, drawB, { cx, cy, ringColor })`
- `rm.fx.shutterFlash(ctx, u, drawA, drawB, { flashColor })`
- `rm.fx.kineticSplit(ctx, u, drawA, drawB, { axis: "horizontal" | "vertical", accentColor })`
- **Multi-Scene Director**:
```js
rm.transitionSeries([
  { id: "s1", label: "Hook", durationInSeconds: 3.2, transition: "kineticSplit", transitionFrames: 14, transitionOpts: { accentColor: "#2563EB" }, render: (sc) => { /* pakai sc.localFrame, sc.localTime, sc.progress */ } },
  { id: "s2", label: "Isi", durationInSeconds: 3.2, transition: "whipPan", transitionFrames: 14, render: (sc) => { /* ... */ } },
  { id: "s3", label: "Penutup", durationInSeconds: 3.0, render: (sc) => { /* ... */ } }
]);
```
  - Nilai `transition` valid: `"whipPan"`, `"matchCutZoom"`, `"irisReveal"`, `"shutterFlash"`, `"kineticSplit"`, `"fade"`, `"slide"`, `"wipe"`, `"iris"`, `"clockWipe"`, `"zoomBlur"`, `"filmBurn"`, `"lightLeak"`.
  - Konteks `sc` dalam `render(sc)`: `{ ctx, localFrame, localTime, progress, p, t, durationInFrames, inProgress, outProgress, index, id, name }`.

### C. Kamera 2D Auto-Director (`cam2D`)
```js
const c2 = cam2D.follow(targetX, targetY, 1.45, ease.apple(p));
cam2D.shake(6 * S, 18); // opsional micro-shake deterministik
ctx.save();
cam2D.apply(ctx, c2);
// Gambar adegan 2D yang ikut kamera di sini
ctx.restore();
// Gambar HUD tetap di luar ctx.restore()
```

---

## 4. Kamus API Lengkap Terverifikasi (v3.1 / v4.0 / v5.0)

### A. Kinetic Mograph (`rm`)
- **Timing & Easing**:
  - `rm.spring({ frame, fps, delay, config: "snappy" | "bouncy" | "smooth" | "heavy" | "apple" | "gentle" })` -> `number`
  - `rm.beatSpring(frame, { base: 1.0, intensity: 0.22 })` -> `number` (memompa sinkron beat BGM)
  - `rm.interpolate(input, inRange, outRange, { extrapolateLeft: "clamp", extrapolateRight: "clamp", easing })` -> `number`
  - `rm.interpolateColors(input, inRange, ["#0B0D11", "#3B82F6"])` -> hex string (interpolasi perceptual OKLab)
  - `rm.sequence(from, dur, renderFn)` | `rm.series(items)`
- **Overlapping Camera Physics**:
  - `rm.EZ`: `amTail`, `amMid`, `amSym`, `amSmooth`, `amOut`, `whip`
  - `rm.add(frame, startF, endF, delta, ez)` | `rm.evalCamChain(frame, moves, base)`
- **Tipografi, Path & Grafis**:
  - `rm.measureTextWidth(text, fontSpec)` | `rm.fitText(text, maxW, opts)` | `rm.wrapText(ctx, text, maxW, opts)`
  - `rm.drawKineticRow(ctx, ["KATA", "SATU", "DUA"], { frame, startFrame, stagger: 7, dur: 16, y, fontSize, color, strokeColor })`
  - `rm.drawKineticText(ctx, text, x, y, maxW, opts)`
  - `rm.drawTile(ctx, x, y, w, h, { bg, borderColor, radius, renderContent: (c, x, y, w, h) => {} })`
  - `rm.drawWaveform(ctx, frame, rmsArray, { y, color, dark })`
  - `rm.evolvePath`, `rm.getLength`, `rm.getPointAtLength`, `rm.getTangentAtLength`, `rm.drawRibbon`, `rm.drawSquircle`, `rm.drawOrganicBlob`, `rm.drawRingProgress`, `rm.noise2D`, `rm.noise3D`

### B. 3D Cinema Pro (`studio3D` — Three.js r149 WebGL2)
- **Scene & Lighting**:
  - `const sc = studio3D.createScene({ mode: "toon" | "pbr", lightingPreset, shadows: true, fov: 44 })`
  - Lighting presets: `"studio_soft"`, `"warm_room"`, `"toon_day"`, `"toon_night"`, `"underwater_soft"`, `"cutaway_flat"`, `"apple_keynote"`, `"sunlit_botanical"`, `"pixar_studio"`, `"golden_hour"`, `"moonlight_cinema"`, `"warm_editorial"`, `"neon_noir"`.
  - Properti & helper scene: `sc.THREE`, `sc.scene`, `sc.camera`, `sc.post.preset("none" | "toon_clean" | "cinematic_soft")`, `sc.addLight(pos, color, intensity, distance)`, `sc.addGroup()`, `sc.addLightingPreset(name)`.
- **Material Toon, PBR & Outline**:
  - `sc.mat.toon({ color, steps: 3, shadowTint: "#2A3554", rimStrength: 0.18, map })` (atau `studio3D.toon.mat(opts)`) — `steps` bernilai `2..5`.
  - 16 PBR `studio3D.mat.*`: `clay`, `pixarMatte`, `wood`, `marble`, `brass`, `gold`, `chrome`, `glass`, `frostedGlass`, `water`, `soil`, `moss`, `stone`, `fabric`, `concrete`, `emissiveGlow`.
  - Outline & Shadow: `sc.enableSceneOutlines({ pxWidth: 2.2, color: "#141820" })`, `sc.addOutline(mesh, opts)`, `sc.addEdgeLines(mesh, "#141820", 28)`, `sc.addBlobShadow(obj, { radius, opacity })`, `sc.addContactShadow(pos, radius, opacity)`.
- **Geometri & Primitif Pooled** *(selalu pakai `sc.add*` agar resource WebGL otomatis dikelola tanpa bocor memori)*:
  - `sc.addRoundedBox(pos, size, { radius, material, color, rot, progress, contactShadow })` -> `THREE.Mesh`
  - `sc.addBox`, `sc.addCylinder`, `sc.addSphere`, `sc.addExtrude`, `sc.addBeveledExtrude`, `sc.addTubePath`, `sc.addLathe`, `sc.addGlowOrb`, `sc.addVolumetricBeam({ from, to, topRadius, bottomRadius, color, opacity })`, `sc.addParticleField3D`, `sc.addFloatingCard3D`
  - `sc.geo.*` (`roundedBox`, `capsule`, `bean`, `monsteraLeaf`) & `sc.tex.*` (`sandCaustics` — panggil `.update(t)` tiap frame, `cardboard`, `wireMesh`, `ceramicTile`, `woodPlank`, `furPattern`, `soilCutaway`)
- **Aktor Ekspresif (`sc.actor`), Alam, Cuaca & Diorama (`sc.kit`)**:
  - `sc.actor.addChibiHuman({ pos, scale, mood, talk, autoLipSync, headYaw, headPitch, outfitColor, skinColor, hairColor, squash, seed, t })`
  - `sc.actor.addCat({ pos, scale, fur: "calico" | "tabby" | "tuxedo" | "siamese" | "solid", mood, talk, autoLipSync, headYaw, headPitch, squash, seed, t })`
  - `sc.actor.addSeaCreature({ type: "shrimp" | "fish", pos, scale, finColor, seed, t })` — untuk `"shrimp"` tersedia `.aimAntenna(targetPos)` & `.snapClaw(progress)`.
  - **Nilai balik semua aktor**: `{ root, anchors: { headTop, eyeL, eyeR, mouth, chest, feet, handL, handR, tailTip, antennaTip }, faceRig, setExpression, enableAutoLipSync, expressionTrack, lookAt, pose, update, dispose }` *(pakai **`actor.root`** untuk `addBlobShadow` / `shotPreset`, bukan `.group`!)*.
  - **9 Mood**: `"neutral"`, `"happy"`, `"worry"`, `"shocked"`, `"angry"`, `"crying"`, `"smug"`, `"sleepy"`, `"excited"`.
  - Alam & Arsitektur: `sc.addCharacter3D`, `sc.addPlant3D({ pos, scale, leaves, wind, growth, seed })`, `sc.addCutawayBlock({ pos, width, height, depth, seed })`, `sc.addTerrain`, `sc.addVilla`, `sc.addBuilding`, `sc.addTree`, `sc.addPool`.
  - Smart Diorama Kits (`sc.kit`):
    - `sc.kit.room({ width, height, depth, wallColor, floorTex })`, `sc.kit.cardboardBox`, `sc.kit.wireCage`, `sc.kit.aquarium`, `sc.kit.ground`
    - `sc.kit.addDeviceMockup("phone" | "laptop", { pos, rot, scale, title, subtitle, accentColor, screenAsset })`
    - `sc.kit.addAnimatedBook({ pos, scale, openProgress, flipProgress, title })`
    - `sc.kit.addChart3D("bar" | "line" | "pie", [35, 68, 92, 100], progress, { pos, labels })`
    - `sc.kit.addRoomStage({ width, height, depth, windowGodRays, desk, floorTex })`
    - `sc.kit.addSoilCrossSection({ pos, width, height, depth, roots, waterFlowProgress })`
  - Cuaca & Waktu (`sc.weather`): `sc.weather.setTimeOfDay(hour0to24)`, `sc.weather.enable("rain" | "snow" | "underwater" | "sunbeams" | "falling_leaves" | "fireflies", { intensity, lightning, t })`.
- **Kamera 3D & Proyeksi ke HUD 2D**:
  - `sc.cam3D.shotPreset("closeup" | "medium" | "wide" | "topdown" | "ots" | "low_angle", target, { distance, azimuth, elevation, fov })`
  - `sc.cam3D.sequence([{ from, to, preset, target, distance, blend, ease, moves, shake }], t)`
  - `sc.cam3D.setFocus(distanceOrTarget, aperture)` (bokeh/rack focus khusus 3D, tidak memblur HUD 2D)
  - `sc.cam3D.attachPovProp(mesh, [0.34, -0.30, -0.78], { fov: 62 })` (render pass kedua anti tembus dinding)
  - `sc.cam3D.beatPump(intensity, opts)` | `sc.cam3D.shake({ amp, freq, decay, t })` | `sc.cam3D.handheld(amp)` | `sc.cam3D.autoFrame(obj)`
  - `sc.projectToScreen(anchor)` -> `{ x, y, visible, depth, distance, scale, behind }` | `sc.worldToScreenRect(obj)` | `sc.renderTo(ctx)`

### C. Audio-Reactive, Fisika 2D/3D, Rig 2D, HUD Komik & Cinema FX
- **Audio-Reactive (`audio.react`) & Musik (`music`, `sfx`)**:
  - `audio.react.vo(frame)` -> `{ rms, peak, active, mouthOpen, syllablePulse }`
  - `audio.react.bgm(frame)` -> `{ rms, bass, mid, treble, beat, beatIntensity, onset }`
  - `audio.react.energy(frame)` -> `0..1`
  - `music.bed("lofi_warm_piano" | "editorial_minimal_pad" | "upbeat_explainer_marimba" | "dark_suspense_pulse" | "cinematic_emotional_strings" | "playful_toon_plucks", { volume })`
  - `sfx.play(id, { time, volume, pan, pitch, reverb })`
- **Fisika Deterministik (`phys2D` & `phys3D`)**:
  - `phys2D.bounceY(t, { height, gravity, restitution })` -> **`{ y, vy, bounceCount, impact }`** *(ambil `.y` untuk tinggi pantulan!)*
  - `phys2D.pendulum(t, { amplitude, freq, damping, length })` -> `{ angle, x, y }`
  - `phys2D.projectile(t, { vx, vy, gravity })` -> `{ x, y, vx, vy }`
  - `phys2D.spring1D(t, { from, to, stiffness, damping })` -> `number`
  - `phys2D.waveField(xNorm, t, { amplitude, freq, speed })` -> `number`
  - `phys2D.createChain(opts)` | `phys2D.world(opts)` (`addBody`, `stepTo`, `draw`) | `phys2D.squashStretch(amount, axis)`
  - `phys3D.createChain(opts)` (`points`, `applyToGroup`) | `phys3D.world(opts)` | `phys3D.squashStretch(meshOrActor, amount, "y")` (volume-preserving) | `phys3D.jellyPulse` | `phys3D.jiggle` | `phys3D.followSpring` | `phys3D.orbit` | `phys3D.gravityArc` | `phys3D.turbulence`
- **2D Rig & World (`rig2D`, `world2D`)**:
  - `rig2D.drawCharacter`, `rig2D.drawSpeechBubble`, `rig2D.drawChecklist`, `rig2D.drawHalftoneBg`, `rig2D.enableAutoLipSync(true)`
  - `world2D.keyframeCamera`, `world2D.applyCamera`, `world2D.drawOrganicTexture`, `world2D.drawTunnel`, `world2D.drawRoomLight`
- **UI Primitives & HUD Komik (`ui` & `ui.comic`)**:
  - `ui`: `safeRect`, `drawDisplayText`, `drawRichText`, `drawGlassCard`, `drawLiquidGlass`, `drawMeshBg`, `drawPill`, `drawProgressBar`, `drawRing`, `drawGrid`, `drawVignette`, `drawGlow`, `drawCallout(ctx, pt, title, sub, opts)`, `drawMagnifier(ctx, cx, cy, r, opts)`, `drawTrimPath(ctx, pts, prog, opts)`, `drawSvg`, `wrapText`, `rrect`, `rgba`, `mixColor`
  - `ui.comic`:
    - `ui.comic.drawBadgeHeader(ctx, title, { progress, accent, tag })`
    - `ui.comic.drawFloatingAlert(ctx, x, y, "warning" | "question" | "exclaim" | "signal" | "heart" | "sweat", { progress, radius, t })`
    - `ui.comic.drawDocumentCard(ctx, title, lines, { y, highlightIndex, progress })`
    - `ui.comic.drawCrosshairHud(ctx, x, y, { radius, label, progress, t })`
    - `ui.comic.drawComparisonMeter(ctx, { label, value, unit, color }, { label, value, unit, color }, { mode: "bars" | "thermo" | "tug", x, y, width, max, progress })`
    - `ui.comic.drawStamp(ctx, text, { y, color, progress })` | `ui.comic.drawReplayBadge(ctx, text, { progress, t })`
    - `ui.comic.drawSpeechBubble(ctx, x, y, text, { progress })` | `ui.comic.drawNameTag(ctx, x, y, name, { subtitle, accent, progress })`
  - **Subtitle Karaoke / Viral**: `ui.captions(ctx, cues, t, { preset: "pill_highlight" | "universe_bold" | "toon_stroke" | "toon_stroke_yellow" | "editorial_glass", accent, size })`
- **Charts, Text FX, Particles, Swarm, Glass, Grade & Media (`fx`, `assets`)**:
  - `fx.chart.spline(ctx, values, x, y, w, h, color, progress)` | `fx.chart.bars(ctx, items, x, y, w, h, startFrame, opts)`
  - `fx.text.*` (`wordStagger`, `charWave`, `counterRoll`, `highlightSweep`, `typewriter`, `kineticMask`)
  - `fx.particles.*` (`bokeh`, `petals`, `confetti`, `sparkles`) | `fx.swarm.drawSwarm` | `fx.stagger` | `fx.scene` | `fx.trail` | `fx.cameraRig`
  - `fx.cinema.drawPhotoParallax(ctx, "photo1", { x, y, w, h, tiltX, tiltY, zoom, depthShadow, lightSweep })`
  - `fx.glass.refract`, `fx.glass.lens`, `fx.glass.pill`, `fx.grade`
  - `assets.drawImage(ctx, "alias", x, y, w, h, { fit: "cover" | "contain", radius })`

### D. Tabel Jebakan Umum -> Cara Benar
| Kesalahan Umum | Cara Benar di Studio Craft v5.0 |
| --- | --- |
| Memakai `cat.group` untuk bayangan/kamera | Aktor mengembalikan **`cat.root`** dan **`cat.anchors.*`** (`sc.addBlobShadow(cat.root, ...)`). |
| Memanggil `sc.actor.addSeaCreature("fish", opts)` | Kirim objek tunggal: `sc.actor.addSeaCreature({ type: "fish", pos: [0, 0.5, 0], t })`. |
| Memakai `phys2D.bounceY(t, opts)` langsung sebagai angka | Return-nya objek `{ y, vy, bounceCount, impact }` — ambil **`drop.y`**. |
| Memanggil `ui.comic.drawComparisonMeter(ctx, x, y, w, val, ...)` | Argumen 2 & 3 adalah objek `{ label, value, unit, color }`, dan posisi/mode masuk di argumen 4 (`opts`). |
| Memakai `frame` global di dalam `rm.transitionSeries` | Selalu pakai **`sc.localFrame`**, **`sc.localTime`**, dan **`sc.progress`**. |
| Memanggil `fx.grade(ctx, ...)` setelah menggambar HUD/teks | Selalu panggil `fx.grade()` **sebelum** `ui.*` / `ui.comic.*` / `ui.captions`. |
| Menggunakan `Math.random()` atau `let state = 0; state++` | Gunakan `rand(seed)`, `rm.noise2D`, dan ekspresi murni berbasis `t`/`frame`. |

---

## 5. 5 Resep Produksi Cepat (100% Terverifikasi)

### Resep 1 — 2D Swiss Editorial & Data
```js
const safe = ui.safeRect(W, H);
ctx.fillStyle = "#F6F7F9"; ctx.fillRect(0, 0, W, H);
ui.drawGrid(ctx, W, H, 96 * S, "rgba(15,23,42,0.045)");
const k = rm.spring({ frame, fps, config: "apple" });
ui.drawDisplayText(ctx, P.headline || "JUDUL BERSIH", safe.x, safe.y + 32 * S + (1 - k) * 24 * S, safe.w, { size: 78 * S, color: "#0F172A", weight: "800" });
fx.chart.spline(ctx, [12, 28, 44, 62, 88], safe.x, safe.cy, safe.w, 320 * S, P.accent || "#2563EB", k);
```

### Resep 2 — 3D PBR Product Showcase
```js
ctx.fillStyle = "#0B0D11"; ctx.fillRect(0, 0, W, H);
const sc = studio3D.createScene({ mode: "pbr", lightingPreset: "apple_keynote", shadows: true });
const mesh = sc.addRoundedBox([0, 0, 0], [1.4, 2.2, 0.22], {
  radius: 0.16,
  material: studio3D.mat.chrome({ color: "#D8E0EA" }),
  contactShadow: true
});
mesh.rotation.y = t * 0.8;
sc.cam3D.shotPreset("medium", [0, 0, 0], { distance: 4.5 });
sc.renderTo(ctx);
```

### Resep 3 — 3D Toon Story + Lip-Sync VO
```js
ctx.fillStyle = "#E6EFF8"; ctx.fillRect(0, 0, W, H);
const sc = studio3D.createScene({ mode: "toon", lightingPreset: "toon_day" });
sc.enableSceneOutlines({ pxWidth: 2.2, color: "#141820" });
const hero = sc.actor.addChibiHuman({ pos: [0, 0, 0], mood: "happy", talk: audio.react.vo(frame).mouthOpen, t });
sc.addBlobShadow(hero.root, { radius: 0.85, opacity: 0.26 });
sc.cam3D.shotPreset("closeup", hero.anchors.headTop, { distance: 3.0 });
sc.renderTo(ctx);
ui.comic.drawBadgeHeader(ctx, "CERITA 3D TOON", { progress: clamp(t / 0.6, 0, 1) });
```

### Resep 4 — Botanical / Lab Cutaway
```js
ctx.fillStyle = "#E8F0E6"; ctx.fillRect(0, 0, W, H);
const sc = studio3D.createScene({ mode: "pbr", lightingPreset: "sunlit_botanical" });
sc.addCutawayBlock({ pos: [0, -0.7, 0], width: 3.4, height: 1.4, depth: 2.2, seed: 7 });
sc.addPlant3D({ pos: [0, 0, 0], scale: 1.15, leaves: 8, wind: Math.sin(t * 2) * 0.25, growth: ease.apple(p) });
sc.cam3D.shotPreset("medium", [0, 0.1, 0], { distance: 5.2, elevation: 0.25 });
sc.renderTo(ctx);
```

### Resep 5 — Audio-Reactive Lyric / Beat Graphic
```js
const safe = ui.safeRect(W, H);
const beat = rm.beatSpring(frame, { base: 1, intensity: 0.22 });
const bgm = audio.react.bgm(frame);
ctx.fillStyle = "#0B0D11"; ctx.fillRect(0, 0, W, H);
ui.drawGlow(ctx, safe.cx, safe.cy, 220 * S * beat, "#3B82F6", 0.32 + bgm.bass * 0.25);
ui.drawRing(ctx, safe.cx, safe.cy, 150 * S * beat, clamp(bgm.bass, 0.12, 1), "#3B82F6", "BEAT");
rm.drawWaveform(ctx, frame, [audio.react.energy(frame)], { y: safe.bottom - 70 * S, dark: true });
```

---

## 6. Katalog Audio Studio v5.0 (300+ SFX & Foley + 21 Ambience + 6 BGM)

### Procedural BGM (`audio.bgmPreset` / `music.bed`)
- `lofi_warm_piano` (84 BPM) — hangat, santai, cocok untuk edukasi & storytelling.
- `editorial_minimal_pad` (108 BPM) — bersih & modern, cocok untuk Swiss Editorial & data.
- `upbeat_explainer_marimba` (116 BPM) — ritmis & ceria, cocok untuk explainer & tips cepat.
- `dark_suspense_pulse` (96 BPM) — tegang & misterius, cocok untuk fakta mengejutkan & sains kriminal.
- `cinematic_emotional_strings` (78 BPM) — emosional & megah, cocok untuk dokumenter & narasi mendalam.
- `playful_toon_plucks` (120 BPM) — lucu & ekspresif, cocok untuk 3D Toon Story & komedi.

### SFX Populer Pilihan (100% Terverifikasi di SfxCatalog)
- **Editorial & Lab Foley**: `editorial_paper_fold`, `blueprint_ruler_slide`, `drafting_pen_stroke`, `page_flip`, `paper_slide`, `lab_pipette_drop`, `microscope_dial_click`, `glass_beaker_tap`, `cardboard_open`, `scissor_cut`.
- **Micro-Haptics & UI**: `haptic_tick`, `haptic_subtle_tick`, `haptic_confirm_double`, `haptic_error_thud`, `soft_ui_focus`, `dial_detent_pro`, `camera_shutter_pro`, `apple_pay_chime`, `notification_harmony`, `glass_tap`, `crystal_tap`, `mech_key_click`.
- **Cinema & Transisi**: `silk_swoosh`, `whip_pan`, `match_cut_whoosh`, `shutter_flash_snap`, `kinetic_split_slide`, `iris_portal_open`, `cinema_riser_braam`, `cinema_impact_deep`, `sub_swell_clean`, `sub_drop`, `impact_thud`, `braam_low`, `tape_rewind`, `hologram_hum_burst`, `sonar_ping`.
- **Botanical, Alam & Makhluk**: `water_drop`, `dew_drop_plink`, `root_grow_creak`, `seed_pop`, `branch_snap`, `pruning_snip`, `mist_spray`, `soil_crunch`, `leaf_rustle`, `shrimp_sonic_snap`, `whale_distant_call`, `crab_claw_click`, `bee_buzz_pass`.
- **Komedi & Cerita**: `cat_meow_cute`, `cat_meow_shock`, `cat_hiss_short`, `sad_trombone`, `cricket_awkward`, `jaw_drop_slide`, `thought_cloud_puff`, `slapstick_whack`, `cartoon_tiptoe`, `magic_poof`, `record_scratch`, `comic_bonk`.
- **Melodik & Stinger**: `stinger_clean_resolve`, `marimba_editorial_cue`, `felt_piano_cadence`, `acoustic_snap_clean`, `harp_bloom_soft`, `chime`, `sparkle`, `chord_resolve`, `outro_logo_mnemonic`.
- **Ambience Beds (21)**: `warm_room_tone`, `botanical_air`, `lofi_garden`, `keynote_pulse`, `documentary_pulse`, `ios_glass_chimes`, `warm_pad`, `dark_cinema`, `dark_cinema_drone`, `warm_editorial_hum`, `room_tone`, `soft_wind`, `soil_nature`, `night_rain`, `soft_rain`, `heavy_thunder_rumble`, `underwater_bubbles`, `night_crickets`, `deep_space`, `tech_minimal`, `acoustic_studio`.

---

## 7. Checklist QA Cepat Sebelum Finalisasi Skrip
- [ ] Blok `/*<studio-meta>*/` berupa JSON valid dengan `"schemaVersion": 50` dan ID audio yang ada di katalog.
- [ ] Frame 0 langsung menggambar background penuh (`ctx.fillRect(0, 0, W, H)`), tanpa layar hitam.
- [ ] Nol pemanggilan `Math.random()`, `Date.now()`, `window`, `document`, atau state mutable lintas frame.
- [ ] Semua teks & kartu berada di dalam `ui.safeRect(W, H)` dan memakai font offline preloaded.
- [ ] Jika memakai 3D, `sc.renderTo(ctx)` dipanggil **sebelum** HUD 2D (`ui.*`, `ui.comic.*`, `ui.captions`), dan tidak ada `fx.grade()` setelah HUD.
- [ ] Semua elemen utama memiliki gerak hidup (masuk -> micro-motion -> keluar) dan transisi antar adegan bebas black-flash (`rm.transitionSeries` / `rm.fx`).
