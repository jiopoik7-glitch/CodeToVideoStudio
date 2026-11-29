# CodeToVideoStudio v3.0.0 — Remotion & 3D Cinema Ultra Reference

Engine rendering video JavaScript 100% OFFLINE untuk Android (Durasi hingga 180 Detik / 3 Menit + True Full HD 1080×1920 + Remotion Core `rm` + Three.js WebGL2 PBR `studio3D` v3.0 + Cinema Color Grading `fx.grade` + Optical Liquid Glass + Studio Sound Engine 108+ SFX & 15 Ambience Beds).

## 1. Struktur Wajib Skrip & Standar Resolusi v3.0
- Awali skrip dengan blok `/*<studio-meta> ... </studio-meta>*/` (`"schemaVersion": 30`).
- Mendukung durasi fleksibel `1` hingga **`180` detik (3 menit)** dan ukuran kode hingga **512 KB (`524.288` karakter)**.
- Standar Resolusi Video Asli (Sisi Pendek):
  - `480p SD` → 9:16 = `480×854` | 16:9 = `854×480` | 1:1 = `480×480` | 4:5 = `480×600`
  - `720p HD` → 9:16 = `720×1280` | 16:9 = `1280×720` | 1:1 = `720×720` | 4:5 = `720×900`
  - `1080p Full HD` → 9:16 = `1080×1920` | 16:9 = `1920×1080` | 1:1 = `1080×1080` | 4:5 = `1080×1350`
  - `1440p 2K` → 9:16 = `1440×2560` | 16:9 = `2560×1440`
  - `2160p 4K` → 9:16 = `2160×3840` | 16:9 = `3840×2160`
- Variabel global deterministik: `ctx`, `W`, `H`, `S = Math.min(W, H) / 1080`, `t` (detik), `D` (durasi), `p` (`0..1`), `frame`, `fps`, `P` (props), `rand(i)`, `rm`, `Easing`, `studio3D`, `fx`, `ui`, `rig2D`, `world2D`, `assets`, `ease`, `spring`, `interpolate`, `bezier`.
- Font offline yang otomatis dimuat sebelum Frame 0:
  - `'Plus Jakarta Sans'` (Bold Display Sans)
  - `'Playfair Display'` (Editorial Serif / Italic)
  - `'Inter'` (Clean UI Sans)
  - `'JetBrains Mono'` (HUD / Timecode Mono)

## 2. Remotion-Grade Core Engine Offline (`rm` & `Easing`)
- **Damped Harmonic Oscillator Spring**:
  - `rm.spring({ frame, fps, config: rm.SPRINGS.snappy | bouncy | smooth | heavy | apple, delay: 0, durationInFrames, from: 0, to: 1 })`
- **Interpolate & Kurva Easing**:
  - `rm.interpolate(input, [0, 1], [0, 100], { extrapolateLeft: "clamp", extrapolateRight: "clamp", easing: Easing.bezier(0.16, 1, 0.3, 1) | Easing.inOut(Easing.cubic) | Easing.elastic(1) | Easing.back(1.5) })`
- **OKLab Perceptual Color Blending**:
  - `rm.interpolateColors(p, [0, 0.5, 1], ["#0F172A", "#38BDF8", "#F43F5E"])` (transisi warna cerah tanpa pernah abu-abu kusam di tengah).
- **Multi-Scene Orchestrator (Untuk Video 15s – 180s)**:
  - `rm.sequence({ from: 0, durationInFrames: 90 }, ({ localFrame, progress }) => { ... })`
  - `rm.series([{ durationInFrames: 180, render: ({ localFrame, progress }) => { ... } }, ...])`
  - `rm.transitionSeries([{ durationInFrames: 15*fps, transition: "fade"|"slide"|"wipe"|"iris"|"clockWipe"|"zoomBlur"|"filmBurn"|"lightLeak", transitionFrames: 24, render: ({ ctx, localFrame, progress }) => { ... } }, ...])`
  - Tambahkan `"scenes": [{"id":"s1","label":"1. Intro","start":0,"end":15}]` di dalam `/*<studio-meta>*/` untuk menampilkan **Scene Jump Bar** di bawah slider Preview.
- **SVG Paths & Motion Shapes**:
  - `rm.evolvePath(ctx, pointsOrSvgD, progress, { stroke, lineWidth })`
  - `rm.getPointAtLength(pointsOrSvgD, progress)` & `rm.getTangentAtLength(pointsOrSvgD, progress)`
  - `rm.drawSquircle(ctx, x, y, w, h, radius, { fill, stroke, lineWidth })`
  - `rm.drawOrganicBlob(ctx, cx, cy, radius, timePhase, { fill, stroke, wobble, points })`
  - `rm.drawRingProgress(ctx, cx, cy, radius, progress, { color, trackColor, thickness, label })`
  - `rm.drawRibbon(ctx, points, width, { fill, progress })`
- **Deterministic Simplex Noise & Kinetic Typography**:
  - `rm.noise2D(x, y)` & `rm.noise3D(x, y, z)`
  - `rm.fitText(ctx, text, maxWidth, { maxFontSize, minFontSize, fontFamily, fontWeight })`
  - `rm.wrapText(ctx, text, maxWidth)`
  - `rm.drawKineticText(ctx, text, x, y, { maxWidth, fontSize, mode: "word_stagger"|"char_wave"|"mask_reveal"|"highlight_sweep", progress, color, accentColor, highlightWord })`

## 3. 3D MGA & Cinema PBR Engine (`studio3D` v3.0 + `cam3D` v3)
Menggunakan **Three.js WebGL2 Offline** dengan `ACESFilmicToneMapping`, `SRGBColorSpace`, **Procedural PMREM Studio HDRI Environment Map**, dan `PCFSoftShadowMap`:
- `const sc = studio3D.createScene({ lightingPreset: "golden_hour"|"pixar_studio"|"moonlight_cinema"|"warm_editorial"|"neon_noir"|"sunlit_botanical"|"apple_keynote", shadows: true })`
- **Procedural PBR Material Factory (`studio3D.mat` atau `{ material: "nama" }`)**:
  - 16 Material PBR siap pakai: `clay`, `pixarMatte`, `wood`, `marble`, `brass`, `gold`, `chrome`, `glass`, `frostedGlass`, `water`, `soil`, `moss`, `stone`, `fabric`, `concrete`, `emissiveGlow`.
- **3D MGA Primitives, Rig & Environment Kit**:
  - `sc.addRoundedBox(pos, [w, h, d], { material: "clay"|"gold"|"wood", color, radius, rot, progress, contactShadow: true })`
  - `sc.addBeveledExtrude(points2D, { depth, bevelThickness, bevelSize, material, color, pos, rot, progress })`
  - `sc.addTubePath(points3D, { radius, material, color, progress })`
  - `sc.addLathe(points2D, { segments, material: "glass"|"clay", color, pos, rot, progress })`
  - `sc.addCharacter3D({ pos, scale, outfitColor, skinColor, hairColor, action: "idle"|"wave"|"walk", lookAt, progress })`
  - `sc.addPlant3D({ pos, scale, leaves, stemHeight, leafColor, potColor, wind, growth })`
  - `sc.addFloatingCard3D({ pos, width, height, title, value, subtitle, accentColor, progress })`
  - `sc.addVolumetricBeam({ from: [x,y,z], to: [x,y,z], topRadius, bottomRadius, color, opacity })`
  - `sc.addParticleField3D({ type: "dust"|"fireflies"|"rain"|"petals", count, area: [w,h,d], center: [x,y,z], color })`
  - Builder arsitektur tetap aktif: `sc.addTerrain(...)`, `sc.addVilla(...)`, `sc.addTree(...)`, `sc.addPool(...)`, `sc.addBox(...)`, `sc.addSphere(...)`, `sc.addCylinder(...)`, `sc.addGlowOrb(...)`
- **Cinema Camera v3 (`sc.cam3D`)**:
  - `sc.cam3D.splineDolly(p, [[x,y,z], ...], [tx,ty,tz], { shake: 0.04 })`
  - `sc.cam3D.orbit(p, center, radius, height, startAz, endAz, { shake: 0.04 })`
  - `sc.cam3D.focusOn(target, { distance: 8, azimuth: 0.5, elevation: 0.35, progress, shake: 0.03 })`
  - `sc.cam3D.autoFrame(target, { radius: 3.5, padding: 1.18 })`
  - `sc.cam3D.handheld(0.05, 1.2)` & `sc.cam3D.dof({ aperture: 0.3 })`
- `sc.renderTo(ctx)` — komposit tajam ke layer 2D.

## 4. Cinema Color Grading & Film Finish (`fx.grade`, `fx.glass`, `fx.shader`)
- **10 Preset Color Grading Sinematik (`fx.grade`)**:
  - `fx.grade(ctx, preset, { intensity: 1.0, exposure, contrast, saturation, warmth, halation, grain, vignette })`
  - Preset: `none`, `cinema_teal_orange`, `kodak_2383`, `fuji_warm_film`, `pixar_vibrant`, `kinfolk_editorial`, `apple_clean`, `moonlight_blue`, `botanical_rich`, `noir_gold`.
- **Optical Liquid Glass (`fx.glass`)**:
  - `fx.glass.refract(ctx, x, y, w, h, radius, { ior: 1.48, chroma: 0.014, blur: 1.1, rimGlow: 0.9, tint: "rgba(220,238,255,0.12)", sweep })`
  - `fx.glass.lens(ctx, cx, cy, r, opts)` & `fx.glass.pill(ctx, x, y, w, h, label, opts)`

## 5. Pro 2D Character, Cutaway World, Swarm & Subtitles
- `rig2D.drawCharacter(ctx, { x, y, scale, expression: "happy"|"excited"|"thinking"|"surprised"|"focus", talk: true, lookAt: [tx,ty], wave: true, squash, stretch, glasses })`
- `rig2D.drawSpeechBubble(ctx, x, y, text, { progress, tail })` & `rig2D.drawChecklist(ctx, x, y, w, items, progress, { title, accent, glass })`
- `ui.drawMagnifier(ctx, cx, cy, r, { srcX, srcY, zoom: 2.2, ringColor, label })`
- `world2D.keyframeCamera(p, keys)` & `world2D.applyCamera(ctx, camState)`
- `world2D.drawOrganicTexture(ctx, x, y, w, h, "soil"|"rock"|"paper", color)` & `world2D.drawTunnel(ctx, pts, width, opts)`
- `fx.swarm.drawSwarm(ctx, paths, { count: 80, type: "ant"|"cell"|"leaf"|"spark", speed: 0.14, spread, size, carryFood, bidirectional })`
- `ui.captions(ctx, [{ start: 0.2, end: 2.8, text: "Render video sinematik langsung dari HP!" }], t, { preset: "pill_highlight"|"universe_bold"|"editorial_glass", accent: "#FF3B5C", yRatio: 0.84 })`

## 6. Studio Sound Engine (108+ SFX + 15 Ambience Beds)
- **Explainer & Pop**: `bubble_pop`, `soft_boing`, `checklist_ding`, `magnifier_whoosh`, `paper_flip`, `sparkle_chime`, `pop`, `bubble`, `boing_high`, `boing_low`, `comic_zip`, `bulb_idea`, `pencil_sketch`, `marker_swipe`, `badge_unlock`, `step_complete`, `counter_tick`, `chart_rise`, `card_flip`, `card_deal`, `sticky_note`, `stamp_hit`, `chalk_write`, `bell_soft`, `marimba_up`, `marimba_down`
- **Liquid Glass & UI**: `glass_clink`, `crystal_tap`, `mech_key_click`, `haptic_tick`, `glass_slide`, `taptic_thock`, `tactile_tick`, `glass_tap`, `click`, `type_key`, `snap`, `glass_shimmer`, `crystal_bloom`, `prism_ping`, `ice_chime`, `lens_focus`, `shutter`, `camera_focus`, `dial_notch`, `toggle_on`, `toggle_off`, `drawer_open`, `drawer_close`, `frosted_brush`
- **Cinema & Transition**: `sub_drop`, `silk_swoosh`, `whip_pan`, `tension_riser`, `impact_thud`, `tape_stop`, `glitch_burst`, `cinema_boom`, `air_whoosh`, `whoosh`, `whip`, `swoosh_soft`, `swoosh_deep`, `liquid_morph`, `bass_hit`, `thud`, `riser`, `braam_low`, `reverse_cymbal`, `trailer_hit`, `metal_slam`, `power_down`, `power_up`, `warp_sweep`
- **Foley & Alam**: `water_drop`, `soil_crunch`, `soft_wind_gust`, `wood_tap`, `paper_slide`, `page_flip`, `leaf_rustle`, `stone_clack`, `footstep_gravel`, `footstep_wood`, `rain_plip`, `stream_splash`, `ceramic_clink`, `fabric_brush`, `zipper_fast`, `coin_spin`, `match_strike`, `fire_crackle`, `heartbeat_sub`, `clock_tick`
- **Akustik**: `felt_pluck`, `kalimba_note`, `chime`, `ding`, `bloom`, `sparkle`, `harp_gliss`, `piano_warm`, `piano_high`, `cello_swell`, `guitar_harmonic`, `celesta_twinkle`, `bell_crystal`, `chord_resolve`
- **Ambience Beds**: `keynote_pulse`, `documentary_pulse`, `botanical_air`, `lofi_garden`, `ios_glass_chimes`, `warm_pad`, `dark_cinema`, `warm_editorial_hum`, `room_tone`, `soft_wind`, `soil_nature`, `night_rain`, `deep_space`, `tech_minimal`, `acoustic_studio`

## 7. Kompatibilitas v1.1 & v2.1 Penuh
Semua API v1.1 dan v2.1 (`g3d`, `d3`, `ui.drawMeshBg`, `ui.drawLiquidGlass`, `cam.apply`, `fx.particles`, `fx.chart`) tetap didukung 100%.
