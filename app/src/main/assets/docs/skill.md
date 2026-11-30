# CodeToVideoStudio v5.0.0 — Studio Craft Engine Skill Manual

Panduan resmi single-source-of-truth untuk menulis skrip animasi 100% offline di **CodeToVideoStudio v5.0.0 ("Studio Craft")**.

---

## 1. Kontrak Wajib & Checklist Anti-Layar-Hitam

1. Output berupa **satu file JavaScript murni** (tanpa HTML, React, `import`, atau `export`).
2. Awali dengan blok metadata JSON valid `/*<studio-meta> ... </studio-meta>*/`:
   - `"schemaVersion": 50` (kompatibel penuh dengan `11, 21, 30, 31, 40`).
   - `"title"`: Judul proyek (otomatis menyinkronkan nama proyek di Top Bar & tab Simpan).
   - `"defaultDurationSeconds"`: `1..180`.
   - `"colorGrade"`: gunakan `"none"` untuk 2D Editorial & Toon 3D agar warna tajam 100%.
   - `"props"`, `"scenes"`, `"audio"`, dan opsional `"subtitles"`.
3. **100% Deterministik**: dilarang memakai `Math.random()`, `Date.now()`, `performance.now()`, `setTimeout`, `setInterval`, `requestAnimationFrame`, `window`, `document`, atau `fetch`.
4. **Urutan Render Wajib (Layer Isolation)**:
   - `[1]` Background 2D (`ctx.fillStyle = ...; ctx.fillRect(0, 0, W, H);`)
   - `[2]` World 2D / 3D (`sc.renderTo(ctx)`)
   - `[2b]` Opsional `fx.grade(ctx, ...)` — hanya sebelum HUD!
   - `[3]` HUD 2D (`ui.*`, `ui.comic.*`, `rm.drawKineticRow`, `rm.drawTile`)
   - `[4]` Captions (`ui.captions`)
5. **Safe 3D Auto-Isolation**: skrip 2D murni berjalan 100% pada Canvas 2D tanpa overhead WebGL2. Jika skrip mendefinisikan `function render(...)` tanpa memanggilnya, Engine v5.0 otomatis menyelamatkannya agar tidak pernah hitam kosong.

### Variabel Runtime Bawaan
`ctx`, `W`, `H`, `S` (`Math.min(W,H)/1080`), `t`, `D`, `p` (`0..1`), `frame`, `fps`, `P` (props), `ease`, `rand(i)`, `spring`, `interpolate`, `bezier`, `clamp`, `lerp`, `clampNum`, `lerpNum`, `cam`, `cam2D`, `ui`, `fx`, `rm`, `Easing`, `studio3D`, `rig2D`, `world2D`, `assets`, `audio`, `sfx`, `music`, `phys2D`, `phys3D`.

Font offline preloaded: `'Plus Jakarta Sans'`, `'Playfair Display'`, `'Inter'`, `'JetBrains Mono'`.

---

## 2. API Baru v5.0 Studio Craft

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
- Semua nama di atas juga bisa langsung dipakai di `rm.transitionSeries([{ durationInSeconds, transition: "whipPan"|"matchCutZoom"|"irisReveal"|"shutterFlash"|"kineticSplit"|"fade"|"slide"|"wipe"|"iris"|"clockWipe"|"zoomBlur"|"filmBurn"|"lightLeak", transitionFrames: 14, render }])`.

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

## 3. Kamus API Lengkap (v3.1 / v4.0 / v5.0)

### Kinetic Mograph (`rm`)
- `rm.spring({ frame, fps, delay, config: "snappy"|"bouncy"|"smooth"|"heavy"|"apple"|"gentle" })`
- `rm.beatPump(frame, { base: 1.0, intensity: 0.18 })` & `rm.beatSpring(frame, { base: 1.0, intensity: 0.22 })` — memantul sinkron dengan beat BGM
- `rm.interpolate(input, inRange, outRange, { extrapolateLeft: "clamp", extrapolateRight: "clamp", easing })`
- `rm.interpolateColors(input, inRange, ["#0B0D11", "#3B82F6"])` (OKLab perceptual)
- `rm.EZ`: `amTail`, `amMid`, `amSym`, `amSmooth`, `amOut`, `whip`
- `rm.add`, `rm.evalCamChain(frame, moves, base)` (overlapping camera physics 65%-84%)
- `rm.measureTextWidth(text, fontSpec)`, `rm.drawKineticRow(ctx, words, opts)`, `rm.drawTile(ctx, x, y, w, h, opts)`, `rm.drawWaveform(ctx, frame, rmsArray, opts)`
- `rm.evolvePath`, `rm.drawSquircle`, `rm.drawOrganicBlob`, `rm.drawRingProgress`, `rm.drawKineticText`, `rm.noise2D`, `rm.noise3D`

### 3D Cinema Pro (`studio3D` — Three.js r149 WebGL2)
- `const sc = studio3D.createScene({ mode: "toon"|"pbr", lightingPreset, shadows: true, fov: 44 })`
  - Lighting presets: `studio_soft`, `warm_room`, `toon_day`, `toon_night`, `underwater_soft`, `cutaway_flat`, `apple_keynote`, `sunlit_botanical`, `pixar_studio`, `golden_hour`, `moonlight_cinema`, `warm_editorial`, `neon_noir`.
- Toon & PBR: `sc.mat.toon`, `studio3D.buildToonMaterial`, `studio3D.addToonOutline`, `studio3D.mat.*` (`clay`, `pixarMatte`, `wood`, `marble`, `brass`, `gold`, `chrome`, `glass`, `frostedGlass`, `water`, `soil`, `moss`, `stone`, `fabric`, `concrete`, `emissiveGlow`), `sc.enableSceneOutlines`, `sc.addEdgeLines`, `sc.addBlobShadow`.
- Actors, Limbs, Textures & Diorama: `sc.actor.addChibiHuman`, `sc.actor.addCat`, `sc.actor.addSeaCreature("shrimp"|"fish")`, `studio3D.buildCharacter`, `studio3D.animateCharacter`, `studio3D.addLimb`, `studio3D.createProceduralTexture`, `sc.geo.monsteraLeaf`, `sc.tex.*` (`sandCaustics`, `cardboard`, `wireMesh`, `ceramicTile`, `woodPlank`, `furPattern`, `soilCutaway`), `sc.kit.*` (`room`, `cardboardBox`, `wireCage`, `aquarium`, `ground`, `addDeviceMockup`, `addAnimatedBook`, `addChart3D`, `addRoomStage`, `addSoilCrossSection`), `sc.weather.setTimeOfDay`, `sc.addPlant3D`, `sc.addCutawayBlock`, `studio3D.addVolumetricBeam`, `studio3D.addGroundFog`, `studio3D.buildProp`.
- Kamera 3D & Proyeksi: `sc.cam3D.shotPreset`, `sc.cam3D.sequence`, `sc.cam3D.setFocus`, `studio3D.setCameraRig`, `sc.cam3D.attachPovProp`, `sc.projectToScreen(anchor)`, `sc.worldToScreenRect(obj)`, `sc.renderTo(ctx)`.

### Audio-Reactive, Physics 2D/3D, Comic HUD & Cinema FX
- **Audio-Reactive (`audio.react`)**:
  - `audio.react.vo(frame)` -> `{ rms, peak, active, mouthOpen, syllablePulse }` + `enableAutoLipSync` pada aktor 3D/2D
  - `audio.react.bgm(frame)` -> `{ rms, bass, mid, treble, beat, beatIntensity, onset }`
  - `audio.react.energy(frame)` -> `0..1`
  - `music.bed("lofi_warm_piano"|"editorial_minimal_pad"|"upbeat_explainer_marimba"|"dark_suspense_pulse"|"cinematic_emotional_strings"|"playful_toon_plucks")`
- **Physics (`phys2D` & `phys3D`)**:
  - `phys2D.createChain`, `phys2D.bounceY`, `phys2D.pendulum`, `phys2D.projectile`, `phys2D.spring1D`, `phys2D.waveField`
  - `phys3D.createChain`, `phys3D.squashStretch`, `phys3D.followSpring`, `phys3D.orbit`, `phys3D.gravityArc`, `phys3D.turbulence`, `phys3D.jiggle`
- **HUD Komik & Captions**:
  - `ui.comic.drawBadgeHeader`, `drawFloatingAlert`, `drawDocumentCard`, `drawCrosshairHud`, `drawComparisonMeter`, `drawStamp`, `drawReplayBadge`, `drawSpeechBubble`, `drawNameTag`
  - `ui.captions(ctx, cues, t, { preset: "pill_highlight"|"universe_bold"|"toon_stroke"|"editorial_glass" })`
- **Cinema 2.5D, Glass, Grade & Media**:
  - `fx.cinema.drawPhotoParallax`, `fx.cinema.*` (parallax, anamorphic, speed lines, handheld)
  - `fx.glass.refract`, `fx.glass.lens`, `fx.glass.pill`, `fx.grade`
  - `assets.drawImage(ctx, "alias", x, y, w, h, { fit: "cover"|"contain", radius })`

---

## 4. 5 Resep Produksi Cepat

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
const mesh = sc.addMesh(sc.geo.roundedBox(1.4, 2.2, 0.22, 0.16), studio3D.mat.chrome({ color: "#D8E0EA" }));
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
const sc = studio3D.createScene({ mode: "pbr", lightingPreset: "sunlit_botanical" });
sc.addCutawayBlock({ pos: [0, -0.7, 0], width: 3.4, height: 1.4, depth: 2.2, seed: 7 });
sc.addPlant3D({ pos: [0, 0, 0], scale: 1.15, leaves: 8, wind: Math.sin(t * 2) * 0.25, growth: ease.apple(p) });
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

## 5. Katalog Audio Studio v5.0 (300+ SFX & Foley + 21 Ambience + 6 BGM)

### Procedural BGM (`audio.bgmPreset`)
- `lofi_warm_piano` (84 BPM), `editorial_minimal_pad` (108 BPM), `upbeat_explainer_marimba` (116 BPM), `dark_suspense_pulse` (96 BPM), `cinematic_emotional_strings` (78 BPM), `playful_toon_plucks` (120 BPM).

### SFX Populer Pilihan (semua ID 100% terverifikasi di SfxCatalog)
- **Editorial & Lab Foley**: `editorial_paper_fold`, `blueprint_ruler_slide`, `drafting_pen_stroke`, `page_flip`, `paper_slide`, `lab_pipette_drop`, `microscope_dial_click`, `glass_beaker_tap`, `cardboard_open`, `scissor_cut`.
- **Micro-Haptics & UI**: `haptic_tick`, `haptic_subtle_tick`, `haptic_confirm_double`, `haptic_error_thud`, `soft_ui_focus`, `dial_detent_pro`, `camera_shutter_pro`, `apple_pay_chime`, `notification_harmony`, `glass_tap`, `crystal_tap`, `mech_key_click`.
- **Cinema & Transisi**: `silk_swoosh`, `whip_pan`, `match_cut_whoosh`, `shutter_flash_snap`, `kinetic_split_slide`, `iris_portal_open`, `cinema_riser_braam`, `cinema_impact_deep`, `sub_swell_clean`, `sub_drop`, `impact_thud`, `braam_low`, `tape_rewind`, `hologram_hum_burst`, `sonar_ping`.
- **Botanical, Alam & Makhluk**: `water_drop`, `dew_drop_plink`, `root_grow_creak`, `seed_pop`, `branch_snap`, `pruning_snip`, `mist_spray`, `soil_crunch`, `leaf_rustle`, `shrimp_sonic_snap`, `whale_distant_call`, `crab_claw_click`, `bee_buzz_pass`.
- **Komedi & Cerita**: `cat_meow_cute`, `cat_meow_shock`, `cat_hiss_short`, `sad_trombone`, `cricket_awkward`, `jaw_drop_slide`, `thought_cloud_puff`, `slapstick_whack`, `cartoon_tiptoe`, `magic_poof`, `record_scratch`, `comic_bonk`.
- **Melodik & Stinger**: `stinger_clean_resolve`, `marimba_editorial_cue`, `felt_piano_cadence`, `acoustic_snap_clean`, `harp_bloom_soft`, `chime`, `sparkle`, `chord_resolve`, `outro_logo_mnemonic`.
- **Ambience Beds (21)**: `warm_room_tone`, `editorial_minimal_pad` (BGM), `botanical_air`, `lofi_garden`, `keynote_pulse`, `documentary_pulse`, `ios_glass_chimes`, `warm_pad`, `dark_cinema`, `dark_cinema_drone`, `warm_editorial_hum`, `room_tone`, `soft_wind`, `soil_nature`, `night_rain`, `soft_rain`, `heavy_thunder_rumble`, `underwater_bubbles`, `night_crickets`, `deep_space`, `tech_minimal`, `acoustic_studio`.
