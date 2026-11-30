# CodeToVideoStudio v4.0.0 ("Director's Cut OS") — Master Technical Reference

Engine rendering video & Mini-NLE JavaScript **100% OFFLINE** untuk Android & Web Preview (Durasi s/d 180 Detik + True Full HD 1080×1920 + 4-Track Audio Mixer & Sidechain Auto-Ducking + Pre-Decoded Deterministic Audio-Reactive `audio.react` + 1-Line Auto Lip-Sync & Beat-Sync + Deterministic Physics `phys2D`/`phys3D` + 269 Studio SFX/Ambience & Procedural BGM `music.bed` + Three.js r149 WebGL2 Calibrated PBR & Cel-Shaded Toon `studio3D` + Weather/Time-of-Day + 3D Smart Props + 3D Bokeh Rack Focus + 2.5D Photo Parallax + Pure 2D Comic HUD `ui.comic` + Kinetic Mograph `rm`).

---

## 1. Arsitektur Wajib v4.0 (Single Color Path & Layer Isolation)
1. **Format Skrip**: Awali dengan `/*<studio-meta> ... </studio-meta>*/` (`"schemaVersion": 40`, `title`, `defaultDurationSeconds`, `seed`, `colorGrade`, `props`, `scenes`, `audio`: `{ ambience, ambienceVolume, bgmPreset, bgmVolume, cues }`).
2. **Urutan Render Wajib (Strict Layer Isolation)**:
   - `[1] Background 2D` -> `[2] World 3D (sc.renderTo(ctx))` -> `[2b] Opsional fx.grade(ctx, ...)` -> `[3] HUD 2D (ui.comic.*, rm.drawKineticRow, rm.drawTile)` -> `[4] Captions (ui.captions(..., { preset: 'toon_stroke' }))`.
   - **DILARANG** memanggil `fx.grade()` atau `fx.shader.postFx()` **setelah** menggambar HUD/teks (`[studio3D:E201]` akan memblokir dan memberi peringatan agar teks tidak overexposed/washed-out!).
   - **JANGAN** mengubah `renderer.toneMappingExposure` manual (dikelola tunggal oleh `configureRendererColorPipeline`) dan hindari albedo putih `#FFFFFF` (gunakan `#F2EFE6` atau `studio3D.safe.clampColor(...)`).
3. **100% Deterministik & Scrub-Safe**: Semua frame murni fungsi dari `(t, frame, p, seed)`. Dilarang `Math.random()`, `Date.now()`, `performance.now()`, atau `fetch`. Gunakan `rand(i)`, `studio3D.rng(seed)`, `rm.noise2D(x,y)`, `rm.noise3D(x,y,z)`.
4. **Font Offline Preloaded**: `'Plus Jakarta Sans'`, `'Playfair Display'`, `'Inter'`, `'JetBrains Mono'`.

---

## 2. 4-Track Audio Mixer, Deterministic Audio-Reactive (`audio.react`), Auto Lip-Sync & Beat-Sync
- **4 Track Audio Independen**:
  1. `Track 1: Voiceover (VO)` — impor MP3/WAV/M4A + volume + offset detik (`voiceoverOffsetSec`).
  2. `Track 2: BGM / Musik` — pilih **Procedural BGM (`music.bed`)** bawaan atau impor MP3/WAV/M4A + volume.
  3. `Track 3: Studio SFX (248 SFX & Foley)` — trigger dari kode `sfx.play(...)` atau pin timeline + spatial pan/pitch/reverb.
  4. `Track 4: Ambience Bed (21 Beds)` — latar atmosfer kontinu + volume.
- **True Sidechain Auto-Ducking**: Saat track `Voiceover` aktif berbicara atau SFX bertanda `impact/boom` berbunyi, volume `BGM` dan `Ambience` otomatis turun mulus (smooth attack/release) dan naik kembali.
- **Pre-Decoded Deterministic Audio Analysis (`audio.react`)**:
  - `audio.react.vo(frame)` -> `{ rms, peak, active, mouthOpen, syllablePulse }`
  - `audio.react.bgm(frame)` -> `{ rms, bass, mid, treble, beat, beatIntensity, onset }`
  - `audio.react.energy(frame)` -> gabungan energi audio `0..1`
- **Auto Lip-Sync & Beat-Sync 1 Baris**:
  - `actor.enableAutoLipSync(true)` atau `sc.actor.addChibiHuman({ ..., autoLipSync: true, frame })` (juga untuk `addCat` & `rig2D.enableAutoLipSync(true)`).
  - `sc.cam3D.beatPump(intensity, opts)` — kamera memompa halus sinkron ketukan bass/beat BGM.
  - `rm.beatSpring(frame, { intensity: 0.25 })` — pegas teredam otomatis memompa pada setiap ketukan BGM.

---

## 3. Deterministic Physics & Secondary Motion Engine (`phys2D` & `phys3D`)
Solver fisika *fixed-timestep* berbasis `seed` dengan state cache (100% aman saat *scrubbing* maju-mundur):
- **Verlet Chain Simulation (`phys3D.createChain` & `phys2D.createChain`)**:
  - `const chain3 = phys3D.createChain({ id: "scarf", anchor: [x,y,z], segments: 6, segmentLength: 0.16, gravity: [0,-7,0], windForce: [1.2,0,0.3], damping: 0.94, frame, fps, seed })` -> `{ points, applyToGroup(meshes) }`
  - `const chain2 = phys2D.createChain({ id: "ribbon", anchor: [x,y], segments: 7, segmentLength: 22*S, gravity: [0,600*S], windForce: [30,0], frame, fps, seed })` -> `chain2.draw(ctx, { color, width })`
- **Lightweight Rigid-Body 2D/3D (`phys2D.world` & `phys3D.world`)**:
  - `const w3 = phys3D.world({ id: "orbs", frame, fps, seed, floorY: 0, restitution: 0.72, friction: 0.88, bodies: [{ id: "b1", pos: [0,3,0], vel: [0.3,0,0], radius: 0.2 }] })`
  - `const w2 = phys2D.world({ id: "coins", frame, fps, seed, floorY: H*0.85, restitution: 0.72, bodies: [...] })`
- **Volume-Preserving 3D Squash-Stretch & Jelly Deformer**:
  - `phys3D.squashStretch(meshOrRoot, amount, "y" | "x" | "z")` (`scale_main = 1 + amount`, `scale_perp = 1 / sqrt(1 + amount)`).

---

## 4. Studio Sound Engine v4.0: 269 SFX/Ambience, 3D Spatial Audio & Procedural BGM (`music.bed`)
- **3D Spatial SFX Trigger**:
  - `sfx.play(id, { time, volume: 0.7, pan: -1..1, pitch: 0.5..2.0, reverb: "none"|"room"|"hall"|"underwater" })`
- **Offline Procedural BGM Composer (`music.bed`)**:
  - `music.bed("lofi_warm_piano" | "editorial_minimal_pad" | "upbeat_explainer_marimba" | "dark_suspense_pulse" | "cinematic_emotional_strings" | "playful_toon_plucks", { volume: 0.25 })`
- **Kategori 248 Studio SFX & Foley + 21 Ambience Beds**:
  - *Botanical & ASMR Foley*: `pruning_snip`, `mist_spray`, `soil_pour`, `root_grow_creak`, `leaf_rustle`, `soil_crunch`, `dew_drop_plink`, `seed_pop`, `branch_snap`, `watering_can_shower`, `cardboard_open`, `scissor_cut`, dll.
  - *Comedy & Storytelling Timing*: `record_scratch`, `cricket_awkward`, `sad_trombone`, `boing_cartoon`, `eye_blink_pop`, `lightbulb_idea_ding`, `jaw_drop_slide`, `thought_cloud_puff`, `slapstick_whack`, `cartoon_tiptoe`, `confetti_cannon`, `magic_poof`, dll.
  - *Animal & Creature Foley*: `cat_meow_cute`, `cat_meow_shock`, `cat_purr_loop`, `cat_hiss_short`, `shrimp_sonic_snap`, `underwater_bubble_stream`, `sonar_ping`, `whale_distant_call`, `crab_claw_click`, `bird_wing_flap`, `bee_buzz_pass`, dll.
  - *Cinema & Documentary Tension*: `cinema_boom`, `sub_drop`, `heartbeat_slow`, `heartbeat_fast`, `clock_tick_tense`, `camera_shutter_pro`, `tape_rewind`, `stamp_slam`, `apple_pay_chime`, `notification_harmony`, dll.

---

## 5. Cinema 3D VFX, Weather, Smart Props & Toon Cinema Pro (`studio3D` v4.0)

### A. Dynamic Weather & Time-of-Day (`sc.weather`)
- `sc.weather.setTimeOfDay(hour0to24)` — transisi mulus langit, posisi matahari/bulan, fog, dan suhu cahaya dari fajar (05:30) -> siang (12:00) -> golden hour (17:30) -> malam berbintang (22:00).
- `sc.weather.enable("rain" | "snow" | "underwater" | "sunbeams" | "falling_leaves" | "fireflies", { intensity: 1.0, lightning: false, t })`

### B. True 3D Depth-of-Field (Bokeh) & Rack Focus (`sc.cam3D.setFocus`)
- `sc.cam3D.setFocus(distanceOrTarget, aperture)` — efek rack focus bokeh khusus pada layer 3D (tidak pernah memblur HUD 2D, otomatis hemat di Adaptive Preview).

### C. 3D Smart Props Library (`sc.kit` v4.0 + v3.1)
- `sc.kit.addDeviceMockup("phone" | "laptop", { pos, rot, scale, title, subtitle, accentColor, bodyColor, screenCanvasOrAsset })`
- `sc.kit.addAnimatedBook({ pos, scale, openProgress, flipProgress, title, coverColor })`
- `sc.kit.addChart3D("bar" | "line" | "pie", [38, 64, 88, 100], progress, { pos, width, height, labels, colors })`
- `sc.kit.addRoomStage({ width, height, depth, wallColor, floorTex, windowGodRays: true, desk: true, seed })`
- `sc.kit.addSoilCrossSection({ pos, width, height, depth, roots: 7, waterFlowProgress })`
- Plus v3.1 kits: `sc.kit.room`, `sc.kit.cardboardBox`, `sc.kit.wireCage`, `sc.kit.aquarium`, `sc.kit.ground`, `sc.addCutawayBlock`, `sc.addPlant3D`.

### D. 2.5D Photo Parallax & Overlay Export Mode
- `fx.cinema.drawPhotoParallax(ctx, assetName, { x, y, w, h, tiltX, tiltY, zoom: 1.08, depthShadow: true, lightSweep: p, radius })`
- **Overlay Export Mode**: `normal`, `pure_black` (`#000000` untuk Screen/Add blend di CapCut/Alight Motion), `chroma_green` (`#00FF00`).

### E. Expressive Actors, Procedural Textures, Comic HUD & Kinetic Mograph (v3.1 / v3.0 Active 100%)
- **Toon Material & Outlines**: `studio3D.mat`, `sc.mat.toon`, `sc.enableSceneOutlines`, `sc.addEdgeLines`, `sc.addBlobShadow`, `sc.geo.monsteraLeaf`, `sc.addPlant3D`, `sc.addCutawayBlock`.
- **Procedural Story Textures (`sc.tex`)**: `sandCaustics` (`.update(t)`), `cardboard`, `wireMesh`, `ceramicTile`, `woodPlank`, `furPattern`, `soilCutaway`.
- **Expressive Actors (`sc.actor`)**: `addChibiHuman`, `addCat`, `addSeaCreature` (`.aimAntenna`, `.snapClaw`).
- **Story Camera & Projection (`sc.cam3D`)**: `projectToScreen`, `worldToScreenRect`, `shotPreset`, `sequence`, `evalCamChain`, `attachPovProp`, `setFocus`, `beatPump`.
- **Pure 2D Comic HUD (`ui.comic`)**: `drawBadgeHeader`, `drawFloatingAlert`, `drawDocumentCard`, `drawCrosshairHud`, `drawComparisonMeter`, `drawStamp`, `drawReplayBadge`, `drawSpeechBubble`, `drawNameTag`, `ui.captions` (`toon_stroke`, `toon_stroke_yellow`).
- **Kinetic Mograph (`rm`)**: `rm.EZ`, `rm.add`, `rm.evalCamChain`, `rm.drawKineticRow`, `rm.drawTile`, `rm.drawWaveform`, `rm.beatSpring`, `rm.spring`, `rm.interpolate`, `rm.interpolateColors`, `rm.evolvePath`, `rm.transitionSeries`, `fx.grade`, `fx.glass`, `rig2D`, `world2D`, `fx.swarm`.

