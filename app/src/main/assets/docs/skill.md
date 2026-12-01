# CodeToVideoStudio v5.0.0 — Studio Craft Engine Skill Manual

Panduan resmi single-source-of-truth untuk menulis skrip animasi 100% offline di **CodeToVideoStudio v5.0.0 ("Studio Craft")** (Android & Desktop).

---

## 1. Kontrak Wajib, Metadata & Checklist Anti-Layar-Hitam

1. Output berupa **satu file JavaScript murni** (tanpa HTML, React, `import`, atau `export`).
2. Awali dengan blok metadata JSON valid `/*<studio-meta> ... </studio-meta>*/`:
   - `"schemaVersion": 50` (kompatibel penuh dengan `11, 21, 30, 31, 40`).
   - `"title"`: Judul proyek (otomatis menyinkronkan nama proyek di Top Bar & tab Simpan).
   - `"defaultDurationSeconds"`: `1..180`.
   - `"colorGrade"`: gunakan `"none"` untuk 2D Editorial & Toon 3D agar warna tajam 100% (opsi lain: `"apple_clean"`, `"cinema_warm"`, `"noir_contrast"`, `"pastel_air"`).
   - `"props"`, `"scenes"`, `"audio"` (`bgmPreset`, `bgmVolume`, `ambience`, `ambienceVolume`, `cues`), dan opsional `"subtitles"`.
3. **100% Deterministik & Scrub-Safe**:
   - Dilarang memakai `Math.random()`, `Date.now()`, `performance.now()`, `setTimeout`, `setInterval`, `requestAnimationFrame`, `window`, `document`, atau `fetch`.
   - Dilarang mengandalkan variabel mutable lintas frame (`let count = 0; count++`) — skrip dievaluasi per frame dan harus menghasilkan gambar identik saat Timeline di-scrub mundur atau maju. Gunakan `frame`, `t`, `p`, `rand(seed)`, atau `rm.noise2D(x, y)`.
   - Saat memakai `rm.transitionSeries`, selalu gunakan `sc.localFrame` / `sc.localTime` / `sc.progress` di dalam callback `render(sc)` (bukan `frame` global) agar animasi adegan mulai dari nol saat adegan masuk.
4. **Urutan Render Wajib (Layer Isolation)**:
   - `[1]` Background 2D (`ctx.fillStyle = ...; ctx.fillRect(0, 0, W, H);`)
   - `[2]` World 2D / 3D (`sc.renderTo(ctx)`)
   - `[2b]` Opsional `fx.grade(ctx, ...)` — **hanya sebelum HUD**, jangan pernah sesudah teks/HUD!
   - `[3]` HUD 2D (`ui.*`, `ui.comic.*`, `rm.drawKineticRow`, `rm.drawTile`)
   - `[4]` Captions (`ui.captions`)
5. **Safe 3D Auto-Isolation & Responsif**:
   - Skrip 2D murni berjalan 100% pada Canvas 2D tanpa overhead WebGL2. Jika skrip mendefinisikan `function render(...)` tanpa memanggilnya, Engine v5.0 otomatis menyelamatkannya agar tidak hitam kosong.
   - Selalu hitung ukuran & posisi relatif terhadap `W`, `H`, `S = Math.min(W, H) / 1080`, dan `const safe = ui.safeRect(W, H)` agar rapi di `9:16`, `16:9`, `1:1`, maupun `4:5`.

### Contoh Canonical `/*<studio-meta>*/`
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
*(Catatan: `subtitles` mendukung format array `[{ start, end, text }]`, objek `{ enabled, preset, accentColor, yRatio, cues: [...] }`, atau string SRT/baris waktu. `audio.bgmPreset` juga kompatibel dengan `music.bed`.)*

### Variabel Runtime Bawaan
`ctx`, `W`, `H`, `S` (`Math.min(W, H) / 1080`), `t`, `D`, `p` (`0..1`), `frame`, `fps`, `P` (props), `ease`, `rand(i)`, `spring`, `interpolate`, `bezier`, `clamp`, `lerp`, `clampNum`, `lerpNum`, `cam`, `cam2D`, `ui`, `fx`, `rm`, `Easing`, `studio3D`, `rig2D`, `world2D`, `assets`, `audio`, `sfx`, `music`, `phys2D`, `phys3D`.

Font offline preloaded: `'Plus Jakarta Sans'`, `'Playfair Display'`, `'Inter'`, `'JetBrains Mono'`.

---

## 2. Prinsip Koreografi Gerak (Anti-PowerPoint)

1. **3 Fase Wajib per Elemen (`Masuk -> Hidup -> Keluar`)**: setiap judul, kartu, atau aktor harus punya animasi masuk (`rm.spring`), gerak mikro saat diam (*breathing* / drift halus, jangan biarkan subjek utama statis > 6 frame), dan transisi keluar yang disengaja.
2. **Overlapping Camera Physics (65%–84%)**: mulai gerakan kamera/adegan berikutnya sebelum gerakan sebelumnya berhenti total memakai `rm.evalCamChain` + `rm.EZ` agar energi tidak pernah "mati-berhenti-jalan lagi":
```js
const camChain = rm.evalCamChain(frame, [
  { s: 0,  e: 36, dy: -40 * S, ds: 0.08, ez: rm.EZ.amTail },
  { s: 24, e: 66, dx: 120 * S, ds: 0.14, ez: rm.EZ.amMid }, // overlap di 67% gerak pertama
  { s: 52, e: 90, dx: -80 * S, ds: -0.10, ez: rm.EZ.amOut }
], { x: 0, y: 0, s: 1 });
// Return: { x, y, z, s, r, vx, vy, speed }
```
3. **Kontras & Tipografi Terukur**: maksimal 1–2 keluarga warna aksen + latar netral bersih (`#F6F7F9` atau `#0B0D11`). Gunakan `rm.measureTextWidth(text, fontSpec)` / `ui.wrapText(ctx, text, maxW)` agar teks tidak pernah keluar `safe.w`.

---

## 3. API Inti v5.0 Studio Craft

### A. Safe-Zone Otomatis (`ui.safeRect`)
```js
const safe = ui.safeRect(W, H); // atau ui.safeRect(W, H, "9:16")
// Return: { x, y, w, h, left, top, right, bottom, cx, cy, padX, padTop, padBottom, ratio }
```

### B. Smart Transitions (`rm.fx` & `rm.transitionSeries`)
Bebas kedipan hitam (*anti-black-flash*) antar adegan:
- `rm.fx.whipPan(ctx, u, drawA, drawB, { direction: "left"|"right", accentColor })`
- `rm.fx.matchCutZoom(ctx, u, drawA, drawB)`
- `rm.fx.irisReveal(ctx, u, drawA, drawB, { cx, cy, ringColor })`
- `rm.fx.shutterFlash(ctx, u, drawA, drawB, { flashColor })`
- `rm.fx.kineticSplit(ctx, u, drawA, drawB, { axis: "horizontal"|"vertical", accentColor })`
- Di `rm.transitionSeries([{ id, label, durationInSeconds, transition, transitionFrames: 14, transitionOpts, render: (sc) => { ... } }])`, `transition` menerima: `"whipPan"`, `"matchCutZoom"`, `"irisReveal"`, `"shutterFlash"`, `"kineticSplit"`, `"fade"`, `"slide"`, `"wipe"`, `"iris"`, `"clockWipe"`, `"zoomBlur"`, `"filmBurn"`, `"lightLeak"`.
- Objek konteks `sc` pada `render(sc)` berisi: `{ localFrame, localTime, progress, p, t, durationInFrames, inProgress, outProgress, index, id, name }`.

### C. Kamera 2D Auto-Director (`cam2D`)
```js
const c2 = cam2D.follow(targetX, targetY, 1.45, ease.apple(p));
cam2D.shake(6 * S, 18); // opsional micro-shake deterministik
ctx.save();
cam2D.apply(ctx, c2);
// Gambar adegan 2D di sini
ctx.restore();
```

---

## 4. Kamus API Lengkap Terverifikasi (v3.1 / v4.0 / v5.0)

### Kinetic Mograph (`rm`)
- **Timing & Easing**: `rm.spring({ frame, fps, delay, config: "snappy"|"bouncy"|"smooth"|"heavy"|"apple"|"gentle" })`, `rm.beatSpring(frame, { base: 1.0, intensity: 0.22 })` (return `number`, sinkron beat BGM), `rm.interpolate(input, inRange, outRange, { extrapolateLeft: "clamp", extrapolateRight: "clamp", easing })`, `rm.interpolateColors(input, inRange, ["#0B0D11", "#3B82F6"])` (OKLab perceptual), `rm.sequence(from, dur, renderFn)`, `rm.series(items)`.
- **Overlapping Physics**: `rm.EZ` (`amTail`, `amMid`, `amSym`, `amSmooth`, `amOut`, `whip`), `rm.add(frame, startF, endF, delta, ez)`, `rm.evalCamChain(frame, moves, base)`.
- **Tipografi, Path & Grafis**: `rm.measureTextWidth(text, fontSpec)`, `rm.fitText`, `rm.wrapText`, `rm.drawKineticRow(ctx, words, opts)`, `rm.drawKineticText`, `rm.drawTile(ctx, x, y, w, h, opts)`, `rm.drawWaveform(ctx, frame, rmsArray, opts)`, `rm.evolvePath`, `rm.getLength`, `rm.getPointAtLength`, `rm.getTangentAtLength`, `rm.drawRibbon`, `rm.drawSquircle`, `rm.drawOrganicBlob`, `rm.drawRingProgress`, `rm.noise2D`, `rm.noise3D`.

### 3D Cinema Pro (`studio3D` — Three.js r149 WebGL2)
- **Scene**: `const sc = studio3D.createScene({ mode: "toon"|"pbr", lightingPreset, shadows: true, fov: 44 })`
  - Lighting presets: `studio_soft`, `warm_room`, `toon_day`, `toon_night`, `underwater_soft`, `cutaway_flat`, `apple_keynote`, `sunlit_botanical`, `pixar_studio`, `golden_hour`, `moonlight_cinema`, `warm_editorial`, `neon_noir`.
  - Di dalam scene `sc`, tersedia juga `sc.THREE`, `sc.scene`, `sc.camera`, `sc.addLight`, `sc.addGroup`, `sc.addLightingPreset`.
- **Toon, Material PBR & Outline**:
  - `sc.mat.toon(opts)` / `studio3D.toon.mat(opts)`
  - `studio3D.mat.*` (16 PBR): `clay`, `pixarMatte`, `wood`, `marble`, `brass`, `gold`, `chrome`, `glass`, `frostedGlass`, `water`, `soil`, `moss`, `stone`, `fabric`, `concrete`, `emissiveGlow`
  - Outline & Shadow: `sc.enableSceneOutlines({ pxWidth, color })`, `sc.addOutline(mesh, opts)`, `sc.addEdgeLines(mesh, opts)`, `sc.addBlobShadow(obj, { radius, opacity })`, `sc.addContactShadow(pos, radius, opacity)`
- **Geometri & Primitif Pooled** (selalu gunakan helper `sc.add*` agar resource WebGL otomatis di-pool tanpa bocor memori):
  - `sc.addRoundedBox(pos, size, { radius, material, color, rot, progress, contactShadow })` -> returns `THREE.Mesh`
  - `sc.addBox`, `sc.addCylinder`, `sc.addSphere`, `sc.addExtrude`, `sc.addBeveledExtrude`, `sc.addTubePath`, `sc.addLathe`, `sc.addGlowOrb`, `sc.addVolumetricBeam({ from, to, topRadius, bottomRadius, color, opacity })`, `sc.addParticleField3D`, `sc.addFloatingCard3D`
  - `sc.geo.*` (termasuk `roundedBox`, `monsteraLeaf`) & `sc.tex.*` (`sandCaustics`, `cardboard`, `wireMesh`, `ceramicTile`, `woodPlank`, `furPattern`, `soilCutaway`)
- **Aktor, Alam & Diorama**:
  - `sc.actor.addChibiHuman({ pos, scale, mood, talk, headYaw, t })` -> `{ group, anchors: { headTop, chest, ... } }`
  - `sc.actor.addCat({ pos, scale, fur, mood, talk, headYaw, t })`
  - `sc.actor.addSeaCreature("shrimp"|"fish", opts)`
  - `sc.addCharacter3D`, `sc.addPlant3D`, `sc.addCutawayBlock`, `sc.addTerrain`, `sc.addVilla`, `sc.addBuilding`, `sc.addTree`, `sc.addPool`
  - `sc.kit.*`: `room`, `cardboardBox`, `wireCage`, `aquarium`, `ground`, `addDeviceMockup`, `addAnimatedBook`, `addChart3D`, `addRoomStage`, `addSoilCrossSection`
  - `sc.weather.setTimeOfDay(hour)`
- **Kamera 3D & Proyeksi**:
  - `sc.cam3D.shotPreset(preset, target, opts)`, `sc.cam3D.sequence(shots, t)`, `sc.cam3D.setFocus(pos)`, `sc.cam3D.attachPovProp(obj, opts)`, `sc.cam3D.beatPump(intensity, opts)`, `sc.cam3D.shake(amp, freq)`, `sc.cam3D.handheld(amp)`, `sc.cam3D.autoFrame(obj)`, `sc.cam3D.dof(opts)`
  - `sc.projectToScreen(anchor)` -> `{ x, y, visible }`, `sc.worldToScreenRect(obj)`, `sc.renderTo(ctx)`.

### Audio-Reactive, Physics 2D/3D, Rig/World 2D, HUD & Cinema FX
- **Audio-Reactive (`audio.react`)**:
  - `audio.react.vo(frame)` -> `{ rms, peak, active, mouthOpen, syllablePulse }`
  - `audio.react.bgm(frame)` -> `{ rms, bass, mid, treble, beat, beatIntensity, onset }`
  - `audio.react.energy(frame)` -> `0..1`
  - `music.bed("lofi_warm_piano"|"editorial_minimal_pad"|"upbeat_explainer_marimba"|"dark_suspense_pulse"|"cinematic_emotional_strings"|"playful_toon_plucks")`
- **Physics (`phys2D` & `phys3D`)**:
  - `phys2D.bounceY(t, { height, gravity, restitution })` -> **`{ y, vy, bounceCount, impact }`** (gunakan `.y` untuk tinggi pantulan!)
  - `phys2D.createChain`, `phys2D.pendulum`, `phys2D.projectile`, `phys2D.spring1D`, `phys2D.waveField`, `phys2D.world(opts)` (rigid-body 2D: `addBody`, `stepTo`, `draw`)
  - `phys3D.createChain`, `phys3D.squashStretch`, `phys3D.followSpring`, `phys3D.orbit`, `phys3D.gravityArc`, `phys3D.turbulence`, `phys3D.jiggle`, `phys3D.jellyPulse`, `phys3D.world(opts)` (rigid-body 3D)
- **2D Character Rig & World (`rig2D`, `world2D`)**:
  - `rig2D.drawCharacter`, `rig2D.drawSpeechBubble`, `rig2D.drawChecklist`, `rig2D.drawHalftoneBg`, `rig2D.enableAutoLipSync(true)`
  - `world2D.keyframeCamera`, `world2D.applyCamera`, `world2D.drawOrganicTexture`, `world2D.drawTunnel`, `world2D.drawRoomLight`
- **UI Primitives & HUD Komik (`ui` & `ui.comic`)**:
  - `ui`: `safeRect`, `drawDisplayText`, `drawRichText`, `drawGlassCard`, `drawLiquidGlass`, `drawMeshBg`, `drawPill`, `drawProgressBar`, `drawRing`, `drawGrid`, `drawVignette`, `drawGlow`, `drawCallout(ctx, pt, title, sub, opts)`, `drawMagnifier(ctx, cx, cy, r, opts)`, `drawTrimPath(ctx, pts, prog, opts)`, `drawSvg`, `wrapText`, `rrect`, `rgba`, `mixColor`
  - `ui.comic`: `drawBadgeHeader(ctx, title, opts)`, `drawFloatingAlert(ctx, x, y, type, opts)`, `drawDocumentCard`, `drawCrosshairHud`, `drawStamp`, `drawReplayBadge`, `drawSpeechBubble`, `drawNameTag`
  - `ui.comic.drawComparisonMeter(ctx, { label, value, color, unit }, { label, value, color, unit }, { mode: "bars"|"tug"|"thermo", x, y, width, max, progress })`
  - `ui.captions(ctx, cues, t, { preset: "pill_highlight"|"universe_bold"|"toon_stroke"|"editorial_glass", accent })`
- **Charts, Text FX, Particles, Swarm, Glass, Grade & Media (`fx`, `assets`)**:
  - `fx.chart.spline`, `fx.chart.bars`
  - `fx.text.*` (`wordStagger`, `charWave`, `counterRoll`, `highlightSweep`, `typewriter`, `kineticMask`)
  - `fx.particles.*` (`bokeh`, `petals`, `confetti`, `sparkles`), `fx.swarm.drawSwarm`, `fx.stagger`, `fx.scene`, `fx.trail`, `fx.cameraRig`
  - `fx.cinema.drawPhotoParallax`, `fx.cinema.*` (parallax, anamorphic, speed lines, handheld)
  - `fx.glass.refract`, `fx.glass.lens`, `fx.glass.pill`, `fx.grade`
  - `assets.drawImage(ctx, "alias", x, y, w, h, { fit: "cover"|"contain", radius })`

---

## 5. 5 Resep Produksi Cepat (100% Terverifikasi)

### Resep 1 — 2D Swiss Editorial & Data
```js
const safe = ui.safeRect(W, H);
ctx.fillStyle = "#F6F7F9"; ctx.fillRect(0, 0, W, H);
const k = rm.spring({ frame, fps, config: "apple" });
ui.drawDisplayText(ctx, P.headline || "JUDUL BERSIH", safe.x, safe.y + 32 * S, safe.w, { size: 78 * S, color: "#0F172A" });
fx.chart.spline(ctx, [12, 28, 44, 62, 88], safe.x, safe.cy, safe.w, 320 * S, "#2563EB", k);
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
ctx.fillStyle = "#0B0D11"; ctx.fillRect(0, 0, W, H);
ui.drawRing(ctx, safe.cx, safe.cy, 150 * S * beat, clamp(audio.react.bgm(frame).bass, 0.1, 1), "#3B82F6", "BEAT");
rm.drawWaveform(ctx, frame, [audio.react.energy(frame)], { y: safe.bottom - 70 * S, dark: true });
```

---

## 6. Katalog Audio Studio v5.0 (300+ SFX & Foley + 21 Ambience + 6 BGM)

### Procedural BGM (`audio.bgmPreset` / `music.bed`)
- `lofi_warm_piano` (84 BPM), `editorial_minimal_pad` (108 BPM), `upbeat_explainer_marimba` (116 BPM), `dark_suspense_pulse` (96 BPM), `cinematic_emotional_strings` (78 BPM), `playful_toon_plucks` (120 BPM).

### SFX Populer Pilihan (semua ID 100% terverifikasi di SfxCatalog)
- **Editorial & Lab Foley**: `editorial_paper_fold`, `blueprint_ruler_slide`, `drafting_pen_stroke`, `page_flip`, `paper_slide`, `lab_pipette_drop`, `microscope_dial_click`, `glass_beaker_tap`, `cardboard_open`, `scissor_cut`.
- **Micro-Haptics & UI**: `haptic_tick`, `haptic_subtle_tick`, `haptic_confirm_double`, `haptic_error_thud`, `soft_ui_focus`, `dial_detent_pro`, `camera_shutter_pro`, `apple_pay_chime`, `notification_harmony`, `glass_tap`, `crystal_tap`, `mech_key_click`.
- **Cinema & Transisi**: `silk_swoosh`, `whip_pan`, `match_cut_whoosh`, `shutter_flash_snap`, `kinetic_split_slide`, `iris_portal_open`, `cinema_riser_braam`, `cinema_impact_deep`, `sub_swell_clean`, `sub_drop`, `impact_thud`, `braam_low`, `tape_rewind`, `hologram_hum_burst`, `sonar_ping`.
- **Botanical, Alam & Makhluk**: `water_drop`, `dew_drop_plink`, `root_grow_creak`, `seed_pop`, `branch_snap`, `pruning_snip`, `mist_spray`, `soil_crunch`, `leaf_rustle`, `shrimp_sonic_snap`, `whale_distant_call`, `crab_claw_click`, `bee_buzz_pass`.
- **Komedi & Cerita**: `cat_meow_cute`, `cat_meow_shock`, `cat_hiss_short`, `sad_trombone`, `cricket_awkward`, `jaw_drop_slide`, `thought_cloud_puff`, `slapstick_whack`, `cartoon_tiptoe`, `magic_poof`, `record_scratch`, `comic_bonk`.
- **Melodik & Stinger**: `stinger_clean_resolve`, `marimba_editorial_cue`, `felt_piano_cadence`, `acoustic_snap_clean`, `harp_bloom_soft`, `chime`, `sparkle`, `chord_resolve`, `outro_logo_mnemonic`.
- **Ambience Beds (21)**: `warm_room_tone`, `botanical_air`, `lofi_garden`, `keynote_pulse`, `documentary_pulse`, `ios_glass_chimes`, `warm_pad`, `dark_cinema`, `dark_cinema_drone`, `warm_editorial_hum`, `room_tone`, `soft_wind`, `soil_nature`, `night_rain`, `soft_rain`, `heavy_thunder_rumble`, `underwater_bubbles`, `night_crickets`, `deep_space`, `tech_minimal`, `acoustic_studio`.
