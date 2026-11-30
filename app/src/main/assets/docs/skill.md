# CodeToVideoStudio v3.1.0 — "Toon Cinema Pro" & Kinetic Mograph Master Reference

Engine rendering video JavaScript **100% OFFLINE** untuk Android & Web Preview (Durasi s/d 180 Detik + True Full HD 1080×1920 + Three.js r149 WebGL2 Calibrated PBR & Cel-Shaded Toon `studio3D` + Expressive Actor Rigs + Procedural Story Textures + Pure 2D Comic HUD `ui.comic` + Kinetic Mograph Overlapping Engine `rm` + Studio Sound Engine 108+ SFX & 15 Ambience Beds).

---

## 1. Arsitektur Wajib v3.1 (Single Color Path & Layer Isolation)
1. **Format Skrip**: Awali dengan `/*<studio-meta> ... </studio-meta>*/` (`"schemaVersion": 31`, `title`, `defaultDurationSeconds`, `seed`, `colorGrade`, `props`, `scenes`, `audio`).
2. **Urutan Render Wajib (Strict Layer Isolation)**:
   - `[1] Background 2D` -> `[2] World 3D (sc.renderTo(ctx))` -> `[2b] Opsional fx.grade(ctx, ...)` -> `[3] HUD 2D (ui.comic.*, rm.drawKineticRow, rm.drawTile)` -> `[4] Captions (ui.captions(..., { preset: 'toon_stroke' }))`.
   - **DILARANG** memanggil `fx.grade()` atau `fx.shader.postFx()` **setelah** menggambar HUD/teks (`[studio3D:E201]` akan memblokir dan memberi peringatan agar teks tidak overexposed/washed-out!).
   - **JANGAN** mengubah `renderer.toneMappingExposure` manual (dikelola tunggal oleh `configureRendererColorPipeline`) dan hindari albedo putih `#FFFFFF` (gunakan `#F2EFE6` atau `studio3D.safe.clampColor(...)`).
3. **100% Deterministik**: Semua frame murni fungsi dari `(t, frame, p, seed)`. Dilarang `Math.random()`, `Date.now()`, `performance.now()`, atau `fetch`. Gunakan `rand(i)`, `studio3D.rng(seed)`, `rm.noise2D(x,y)`, `rm.noise3D(x,y,z)`.
4. **Font Offline Preloaded**: `'Plus Jakarta Sans'`, `'Playfair Display'`, `'Inter'`, `'JetBrains Mono'`.

---

## 2. Toon Cinema Pro 3D Engine (`studio3D` v3.1 — Three.js r149 WebGL2)

### A. Scene, Lighting Presets & Calibration
- `const sc = studio3D.createScene({ mode: "toon" | "pbr", lightingPreset, shadows: true, fov: 44 })`
- **6 Preset v3.1 Baru**: `"studio_soft"`, `"warm_room"`, `"toon_day"`, `"toon_night"`, `"underwater_soft"`, `"cutaway_flat"`.
- **7 Preset Kalibrasi v3.0**: `"golden_hour"`, `"pixar_studio"`, `"moonlight_cinema"`, `"warm_editorial"`, `"neon_noir"`, `"sunlit_botanical"`, `"apple_keynote"`.
- `sc.addLightingPreset(name)` bersifat **idempotent** (tidak pernah menumpuk lampu).
- **Post Presets & Debug**:
  - `sc.post.preset("none" | "toon_clean" | "cinematic_soft")`
  - `studio3D.debug.exposureReport(ctx, W, H)` -> `{ clipPct, nearWhitePct, meanLuma, satMean }`
  - `studio3D.safe.clampColor(hex)` & `studio3D.safe.calibrateFromReport(report)`
  - `studio3D.anim.easeOutBack(u, s)`, `studio3D.anim.springDamped(t, opts)`, `studio3D.anim.squashStretch(u, amp)`

### B. Cel-Shaded Toon Material, Ink Outlines & Geometry Factory
- **Toon Material**: `sc.mat.toon({ color, bands: 3 | 4, shadowTint, rimStrength: 0.22, map })` (4/3-band `NearestFilter` ramp + cool/warm shadow tint).
- **Gapless Inverted-Hull Outlines (Constant Screen Pixel Width)**:
  - `sc.addOutline(obj, { pxWidth: 2.2, color: "#141820" })` (merged smooth normals -> 0 celah di sudut tajam).
  - `sc.enableSceneOutlines({ pxWidth: 2.2, color: "#141820" })` (idempotent; otomatis melewati `userData.noOutline` & `InstancedMesh` dengan `[studio3D:W202]`).
  - `sc.disposeOutlines()`
  - `sc.addEdgeLines(mesh, "#141820", 28)` (quad-ribbon screen-space tebal, bebas limit `gl.lineWidth = 1`).
  - `sc.addBlobShadow(target, { radius, opacity })`
- **Geometry Factory (`sc.geo` / `studio3D.geo`)**:
  - `roundedBox(w, h, d, r)`, `capsule(r, len, capSegs, radSegs)`, `bean(r, h)`, `monsteraLeaf({ length, width, holes: 3, cup, droop, seed })`
  - `sc.addPlant3D({ pos, scale, leaves: 8, leafColor, potColor, wind, growth, seed })` (Lathe pot terakota + tanah + kerikil + daun Monstera berlubang fenestrasi nyata).

### C. Procedural Story Textures (`sc.tex`), Cutaway & Diorama Kits (`sc.kit`)
- **7 Tekstur Prosedural Offline (Seeded, Seamless, Cached, Budget <= 96 MB)**:
  - `sc.tex.sandCaustics({ seed, repeat })` — memanggil `.update(t)` untuk animasi kaustik air!
  - `sc.tex.cardboard({ seed })`
  - `sc.tex.wireMesh({ type: "hex" | "square", seed })` (opaque alpha cutout `alphaTest: 0.5`, `DoubleSide`)
  - `sc.tex.ceramicTile({ seed })`
  - `sc.tex.woodPlank({ seed })`
  - `sc.tex.furPattern({ kind: "solid"|"tabby"|"calico"|"tuxedo"|"siamese"|"spotted"|"striped", seed })`
  - `sc.tex.soilCutaway({ seed })`
  - Manajemen cache: `studio3D.tex.preload(names, seed)`, `studio3D.tex.dispose()`, `studio3D.tex.stats()`.
- **Cutaway & Diorama Kits**:
  - `sc.addCutawayBlock({ pos, width, height, depth, topTex, sideTex, seed })`
  - `sc.kit.room({ width, height, depth, wallColor, floorTex, seed })`
  - `sc.kit.cardboardBox({ pos, size, openLid, rotY, seed })`
  - `sc.kit.wireCage({ pos, size, meshType: "hex"|"square", seed })`
  - `sc.kit.aquarium({ pos, width, height, depth, waterLevel, seed })`
  - `sc.kit.ground({ pos, size, tex, seed })`

### D. Expressive Story Actors (`sc.actor`)
- Curved 512px Face Canvas Patch (`MeshBasicMaterial`, `toneMapped: false`, bebas outline, quantized cache, blink deterministik, visemes bicara, air mata, blush).
- **9 Mood**: `"neutral"`, `"happy"`, `"worry"`, `"shocked"`, `"angry"`, `"crying"`, `"smug"`, `"sleepy"`, `"excited"`.
- **Builders**:
  - `sc.actor.addChibiHuman({ pos, scale, mood, talk, headYaw, headPitch, outfitColor, skinColor, hairColor, squash, seed, t })`
  - `sc.actor.addCat({ pos, scale, fur: "calico"|"tabby"|"tuxedo"|..., mood, talk, headYaw, headPitch, squash, seed, t })` (alias `sc.actor.addQuadruped`)
  - `sc.actor.addSeaCreature("shrimp" | "fish", { pos, scale, color, accentColor, rotY, t })` — Udang pistol memiliki `.aimAntenna(targetPos)` (6-iter stateless CCD IK) & `.snapClaw(progress)` (jepitan + cincin shockwave!).
- **World-Space Anchors (`actor.anchors`)**: `headTop`, `eyeL`, `eyeR`, `mouth`, `chest`, `feet`, `handL`, `handR`, `tailTip`, `antennaTip`, `clawL`, `clawR`.

### E. Story Camera, 3D->2D Projection & POV Prop (`sc.cam3D`)
- `sc.projectToScreen(targetOrVec3)` -> `{ x, y, visible, depth, distance, scale, behind }`
- `sc.worldToScreenRect(object3D)` -> `{ x, y, w, h, cx, cy, visible }`
- `sc.cam3D.shotPreset("closeup"|"wide"|"topdown"|"ots"|"low_angle"|"medium", target, opts)` — memakai `fovEff = min(vFov, hFov)` agar framing 9:16 portrait aman!
- `sc.cam3D.sequence([{ from, to, preset, target, distance, blend, ease, moves, shake }, ...], t)`
- `sc.cam3D.evalCamChain(frame, moves, base)` -> `{ x, y, z, s, r, vx, vy, vz, speed }`
- `sc.cam3D.follow(target, offset, opts)` & `sc.cam3D.shake({ amp, freq, decay, t })`
- `sc.cam3D.attachPovProp(mesh, offset, { fov: 62, rot, scale, sway })` — render pass kedua setelah `clearDepth()` (FOV 55–70°, anti tembus dinding!).

---

## 3. Pure 2D Comic HUD (`ui.comic`) & Toon Stroke Captions (`ui.captions`)
Semua helper `ui.comic` 100% vector Canvas2D (tanpa emoji, tanpa `ctx.filter`, tanpa blending additive, otomatis clamped ke safe-area 9:16/16:9, mengembalikan `{ x, y, w, h }`):
- `ui.comic.drawBadgeHeader(ctx, text, { progress, accent, tag })`
- `ui.comic.drawFloatingAlert(ctx, x, y, "warning"|"question"|"exclaim"|"signal"|"heart"|"sweat", { progress, radius, t })`
- `ui.comic.drawDocumentCard(ctx, title, lines, { y, width, highlightIndex, progress })`
- `ui.comic.drawCrosshairHud(ctx, x, y, { radius, label, color, progress, t })`
- `ui.comic.drawComparisonMeter(ctx, left, right, { mode: "bars"|"thermo"|"tug", max, y, progress })`
- `ui.comic.drawStamp(ctx, text, { y, color, angle, progress })`
- `ui.comic.drawReplayBadge(ctx, text, { x, y, progress, t })`
- `ui.comic.drawSpeechBubble(ctx, x, y, text, { progress, maxWidth })`
- `ui.comic.drawNameTag(ctx, x, y, name, { subtitle, accent, progress })`
- **Subtitle Toon**: `ui.captions(ctx, cues, t, { preset: "toon_stroke" | "toon_stroke_yellow" | "pill_highlight" | "universe_bold" | "editorial_glass", size })` — stroke-before-fill (`lineJoin='round'`, `miterLimit=2`), drop shadow tajam, auto-fit maks 2 baris di safe-zone bawah 9:16.

---

## 4. Kinetic Mograph Master Engine (`rm` v3.1 — Overlapping Physics & Anti-PowerPoint)
- **Kurva Standar Alight Motion (`rm.EZ`)**: `amTail`, `amMid`, `amSym`, `amSmooth`, `amOut`, `whip`.
- **Additive Keyframe Overlapping (65%–84% Relay)**:
  - `rm.add(f, start, end, delta, easing)`
  - `rm.evalCamChain(f, moves, base)` -> `{ x, y, z, s, r, vx, vy, speed }` (kecepatan tidak pernah jatuh ke 0 di sambungan gerak -> belokan melengkung organik!).
- **HUD & Audio Mograph Primitives**:
  - `rm.measureTextWidth(text, fontSpec)`
  - `rm.drawKineticRow(ctx, words, { frame, startFrame, stagger, dur, y, fontSize, color, strokeColor })` (stagger + auto re-center presisi).
  - `rm.drawTile(ctx, x, y, w, h, { bg, radius, renderContent })` (multi-layer depth shadow tanpa filter blur).
  - `rm.drawWaveform(ctx, frame, rmsArray, { y, dark, color })`
- **Multi-Scene Anti Black-Flash**: `rm.transitionSeries([...])` kini menyertakan `{ ctx, W, H, S, localFrame, progress }` di setiap callback dan mempertahankan scene lama tetap opaque saat crossfade (`fade`/`zoomBlur`) sehingga bebas kedipan hitam!
- **Aturan Anti-PowerPoint**: Setiap elemen wajib punya fase Masuk -> Hidup -> Keluar; maksimal 6 frame tanpa perubahan visual pada subjek utama; tiap scene membawa elemen jembatan; hindari pola "fade-in lalu diam".

---

## 5. Audio Offline (108+ SFX + 15 Ambience Beds) & Kompatibilitas
Semua API v1.1 / v2.1 / v3.0 (`g3d`, `d3`, `rig2D`, `world2D`, `fx.swarm`, `fx.glass`, `fx.grade`, `rm.spring`, `rm.interpolate`, `rm.interpolateColors`, `rm.evolvePath`, `rm.noise2D/3D`, 16 PBR materials) tetap aktif 100%.
Tool QA Python offline tersedia di `scripts/qa_and_audio_tools.py` (`audio`, `sheet`, `metrics --fps 10 --center 0.5`).
