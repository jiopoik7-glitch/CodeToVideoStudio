# CodeToVideo Studio v11.5.0 — Authoritative Engine Skill & API Contract (v11.5)

> **Identitas Engine**: **CodeToVideo Studio v11.5.0 (`v11.5` — Auteur Cinema & Editorial Masterpiece Edition)** adalah engine video programatik kelas Remotion untuk komposisi **2D Canvas, 3D Three.js r149/WebGL2, GLSL Shader, p5.js, HTML/SVG, dan Single-File Remotion TSX** yang 100% deterministik dan 100% **Offline-First** (dengan dukungan opsional Hybrid Online Vault).
> **Filosofi Kebebasan Kreatif**: Seluruh helper `sc.*` v11.5 (`sc.ik`, `sc.rig`, `sc.scatter`, `sc.mesh`, `sc.fx`, `sc.cam`, `sc.post`, `sc.hud`, `sc.ground`, `sc.mat`, `sc.light`, `sc.foliage`, `sc.cloth`) serta engine editorial 2D (`ktype`, `layout`, `vec2d`, `fx.*`) adalah **kekuatan tambahan opsional (*optional superpowers*), BUKAN kandang**.
> **Single Source of Truth**: Seluruh kontrak API di dokumen ini disinkronkan langsung dengan **`runtime-api-contract.json` (`11.5.0`)** serta kompatibel mundur penuh dengan skrip **`v10.0`–`v11.5`** (`schemaVersion: 1..115`).

---

## 0. Auteur Visual Craft & Anti-Generic Manifesto

1. **Anti-Generic Aesthetic**: Dilarang membuat komposisi generik berupa kotak-kotak polos, bola primitif tanpa karakter, latar gradien murahan, atau teks rata tengah tanpa hierarki editorial.
2. **Ground Truth Spatial Staging**: Setiap aktor dan properti 3D wajib berpijak di permukaan nyata (`sc.ground.createHeightfield` / `sc.ground.createStairSurface` / `sc.ground.snapObject` / `rig.lockFootToGround`), dengan kamera yang terbebas dari clipping lantai/tangga (`sc.ground.resolveCameraClearance`).
3. **Material Tactility & Atmospheric Depth**: Gunakan material PBR prosedural ber-cache (`sc.mat.createProceduralPBR`: `wood`, `brass`, `rock`, `fabric`, `plaster`, `botanical_leaf`), mannequin berpahat proporsional (`sc.rig.createSculptedMannequin` — default `warm_wood` dengan sendi kuningan), serta rig atmosfer terarah (`sc.light.createAtmosphereRig`) dan angin non-akumulatif (`sc.foliage.createGroundedMeadow`, `sc.cloth.createDeterministicRibbon`).
4. **Swiss Editorial & Kinetic Discipline**: Gunakan grid arsip yang dihitung dari dimensi komposisi aktual `W x H` (`layout.createGrid`, `layout.drawBlueprintGuides`, `layout.drawSpecimenCaption`), tipografi kinetik ber-kerning optik (`ktype.renderBlock`), jalur vektor organik (`vec2d.drawTrimPath`, `vec2d.morphPaths`, `vec2d.drawOrganicInkStroke`), serta kartu kaca cair non-destruktif (`fx.liquidGlassCard`, `fx.prismEdge`, `fx.motionBlurPass`).
5. **Preview vs Export Determinism**:
   - **`FAST_PLAYBACK`** (saat playback interaktif): PBR prosedural `256px`, kepadatan foliage `50%`, segmen cloth/sampel motion blur dioptimalkan untuk kelancaran mobile.
   - **`REFERENCE` & Final Export**: PBR prosedural `512px`, kepadatan foliage `100%`, kualitas penuh deterministik dari `frame`, `t`, `fps`, `seed`, dan `props`.

---

## 1. Mode Runtime OmniRouter (6 Mode Deterministik) & 4 Arsitektur Kreatif

Engine secara otomatis mendeteksi mode skrip dan menjalankannya secara deterministik (scrub-safe pada Frame `0` hingga `totalFrames - 1`) di dalam WebView Zero-Trust Air-Gapped:

| Mode Runtime | Deteksi Otomatis | Deskripsi |
|---|---|---|
| `studio-v6` | Default JavaScript 2D/3D Studio | Canvas 2D + Three.js r149 WebGL2 + Auteur Cinema 3D (`sc.*`) + Editorial 2D (`ktype`, `layout`, `vec2d`) + DKV Fine-Art + Motion `rm.*` + Physics + Hybrid Online Assets. |
| `remotion-native` | `import ... from 'remotion'` atau JSX/TSX | Single-file React 18 + Sucrase + `remotion_shim.js` pada kanvas logis kanonik 1080p (`1080x1920`, `1920x1080`, `1080x1080`). |
| `html-sandbox` | `<!DOCTYPE html>` atau root HTML/SVG | HTML/CSS/SVG/Tailwind lokal dengan sandbox CSP ketat (`sandbox="allow-scripts"`, tanpa `allow-same-origin`) dan bridge aset Vault lokal. |
| `web-creative` | Vanilla Three.js / GSAP / Canvas mandiri | Kreatif web deterministik tanpa panggilan jaringan. |
| `p5-native` | `function setup()` / `function draw()` | p5.js lokal dengan waktu tervirtualisasi per frame. |
| `glsl-shader` | `void mainImage(out vec4, in vec2)` | Shadertoy WebGL2 fragment shader dengan validator statis scope-aware & line-mapping presisi v11.5. |

### 4 Mode Arsitektur Kreatif yang Direkomendasikan
1. **2D Swiss Editorial & Kinetic Typography**: `layout.createGrid` + `ktype.renderBlock` + `vec2d.drawTrimPath` + `fx.liquidGlassCard` + `audio.react`.
2. **3D Auteur Narrative & Living Meadow**: `studio3D.createScene` + `sc.ground.createHeightfield` + `sc.rig.createSculptedMannequin` + `sc.foliage.createGroundedMeadow` + `sc.cloth.createDeterministicRibbon` + `sc.light.createAtmosphereRig` + `sc.cam.createSplineTrack`.
3. **3D Chiaroscuro Architectural Stage**: `sc.ground.createStairSurface` + `sc.rig.createSculptedMannequin` + `rig.lockFootToGround` + `sc.light.createAtmosphereRig("chiaroscuro_stage")` + `sc.fx.createLightShaft` + `sc.ground.resolveCameraClearance`.
4. **Hybrid 3D + 2D Specimen / Remotion TSX**: Integrasi layer 3D ke 2D compositor (`sc.renderTo(ctx)` sebelum HUD) atau TSX single-file deterministik dengan allowlist offline terverifikasi.

---

## 2. Kontrak Metadata Wajib (`/*<studio-meta>*/`)

Letakkan blok `/*<studio-meta> ... </studio-meta>*/` di paling atas skrip. JSON wajib valid, menggunakan **`"schemaVersion": 115`** (kompatibel v10.0–v11.5), mendukung Dual-Format `props`, `scenes`, `criticalFrames`, `onlineAssets`, serta Dual-Format `audio.cues` / `sfxCues`.

```javascript
/*<studio-meta>
{
  "schemaVersion": 115,
  "title": "Atelier Chronometer — Auteur Studio v11.5",
  "defaultDurationSeconds": 12,
  "seed": 11501,
  "colorGrade": "none",
  "props": {
    "brand": "MAISON ATELIER",
    "headline": "TIMELESS PRECISION",
    "accentColor": "#C89B3C"
  },
  "audio": {
    "bgmPreset": "editorial_minimal_pad",
    "bgmVolume": 0.24,
    "cues": [
      { "at": 0.2, "sfx": "silk_swoosh", "gain": 0.72 },
      { "at": 4.0, "sfx": "apple_pay_chime", "gain": 0.68 }
    ]
  }
}
</studio-meta>*/
```

---

## 3. Variabel Global, Matematika & Easing Terverifikasi (`studio-v6`)

Setiap frame menyediakan variabel berikut langsung di lexical scope:

- **Konteks Kanvas & Waktu**: `ctx`, `W`, `H`, `S` (`Math.min(W, H) / 1080`), `t` (detik), `p` (progres `0..1`), `frame`, `fps`, `duration`, `totalFrames`, `props`, `assets`, `meta`, **`sc`** (top-level controller v11.5), **`ktype`**, **`layout`**, dan **`vec2d`**.
- **Matematika Deterministik**: `clamp(v, min, max)`, `Math.clamp(v, min, max)`, `lerp(a, b, x)`, `mapRange(v, inMin, inMax, outMin, outMax, doClamp)`, `smoothstep(edge0, edge1, x)`, `degToRad(deg)`, `radToDeg(rad)`, `rand(index)`.
- **Timeline Multi-Adegan (`fx.timeline`)**: `fx.timeline(t, [{ id, dur, trans }])` -> `{ id, index, localT, localP, dur, isTransition, transU, fromId, toId, scenes, active(id), at(id) }`.
- **Dual-Mode `ease` (Callable + Property Map)**: `ease("inOutCubic", x)` atau `ease.inOutCubic(x)`, `ease.outCubic(x)`, `ease.outExpo(x)`, `ease.inOutExpo(x)`, `ease.inOutSine(x)`, `ease.outBack(x)`, `ease.outElastic(x)`, `ease.outBounce(x)`, `ease.linear(x)`.
- **Font Lokal Bawaan (100% Offline)**: `'Plus Jakarta Sans'`, `'Inter'`, `'Playfair Display'`, `'Instrument Serif'`, `'JetBrains Mono'`.

---

## 4. Canonical API Cheat-Sheet v11.5 — Director-Grade 3D (`sc.*` — 100% Offline-First)

Seluruh 13 namespace `sc.*` tersedia di **top-level `sc`** maupun pada **instance `const sc = studio3D.createScene(...)`**:

### 4.1 Analytical 2-Bone IK (`sc.ik`)
- `sc.ik.solve2Bone(rootPos, targetPos, len1, len2, poleVector, out)` — Sumbu tulang kanonik `+Y`, scale-aware clamping, non-mutating.
- `sc.ik.worldToLocalQuaternion(parentWorldQuat, childWorldQuat, out)` -> `THREE.Quaternion`.

### 4.2 Articulated & Sculpted Mannequin Rig (`sc.rig`)
- `sc.rig.createSculptedMannequin(options)` — Mannequin anatomis berpahat (`LatheGeometry` / tapered capsules — bukan box/sphere kasar).
  - Preset material: `'warm_wood'` (**default**: kayu hangat + sendi kuningan), `'matte_plaster'`, `'sculpted_ceramic'`, `'botanical_accent'`.
  - Metode ekspresif: `rig.setGaze(targetVec3, weight)`, `rig.applyBreathing(t, amp)`, `rig.lockFootToGround(side, surfaceOrGroundY, frame, opts)`, `rig.reachHand(side, targetVec3, opts)`, `rig.stepFoot(side, targetVec3, opts)`, `rig.updateContactShadow(groundY, footElevation)`, `rig.dispose()`.
- `sc.rig.createMannequin(options)` — Rig v11 kompatibel mundur (`root`, `bones`, `limbs`, `measurements`, `contactShadow`, `lockFootToGround`, `reachHand`, `stepFoot`, `updateContactShadow`, `dispose`).
- `sc.rig.lockFootToGround(rig, side, groundYOrFn, frame)` — Penguncian telapak kaki presisi untuk lantai datar, lereng, dan tangga.

### 4.3 Unified Grounding & Surface Clearance (`sc.ground`)
- `sc.ground.createHeightfield(options)` — Medan noise multi-oktaf deterministik (`width`, `depth`, `amplitude`, `frequency`, `octaves`, `baseY`, `seed`, `flatCenterRadius`, `buildMesh`).
- `sc.ground.createStairSurface(options)` — Tangga arsitektural eksplisit riser/tread/landing (`stepCount`, `rise`, `run`, `width`, `landingDepth`, `topLandingDepth`, `direction: '+z'|'-z'|'+x'|'-x'`).
- `sc.ground.heightAt(surface, x, z)` — Elevasi tanah pasti untuk heightfield, tangga, fungsi, atau angka konstan.
- `sc.ground.normalAt(surface, x, z)` — Vektor normal unit `{ x, y, z }`.
- `sc.ground.snapObject(obj, surface, x, z, opts)` — Mengukur `THREE.Box3` lokal/world agar dasar objek menempel rapat (`residualGap ~ 0`), mendukung `alignNormal` & `contactOffset`.
- `sc.ground.resolveCameraClearance(camPos, surface, minHeight, opts)` — Mencegah kamera menembus medan, lereng, maupun anak tangga dengan sampling radial footprint + margin normal.

### 4.4 Procedural PBR Materials (`sc.mat`)
- `sc.mat.createProceduralPBR(kind, options)` — Jenis: `'wood'`, `'brass'`, `'rock'`, `'fabric'`, `'plaster'`, `'botanical_leaf'`.
  - Menghasilkan peta albedo, roughness, dan bump secara offline (`256px` di `FAST_PLAYBACK`, `512px` di `REFERENCE` & export).
  - Cached di `SceneResourceTracker` (`ownership: "cached"`) dengan canonical cache key & invalidasi otomatis saat context loss.
- `sc.mat.getCacheStats()` & `sc.mat.invalidateCache()`.

### 4.5 Cinematic Atmosphere & Lighting (`sc.light`)
- `sc.light.createAtmosphereRig(preset, options)` — Preset: `'golden_hour_meadow'`, `'chiaroscuro_stage'`, `'overcast_melancholy'`, `'botanical_greenhouse'`, `'midnight_noir'`.
  - Sky dome gradien mobile-safe (nol fullscreen raymarching), lampu pooled (`LightRigPool`), light shaft translusen opsional, ACES tone-mapping config, serta DoF metadata yang otomatis nonaktif di software GPU / `FAST_PLAYBACK`.

### 4.6 Grounded Instanced Foliage (`sc.foliage`)
- `sc.foliage.createGroundedMeadow(surface, options)` — `THREE.InstancedMesh` untuk `'grass'`, `'flowers'`, `'rocks'`, `'botanical_clusters'`.
  - Kepadatan otomatis `50%` di `FAST_PLAYBACK` dan `100%` di `REFERENCE` / export.
  - Setiap instance terikat ke `sc.ground.heightAt` + `sc.ground.normalAt` (0 melayang), menghormati `exclusions` (`circle`, `box`, `path`) dan `footZones`.
  - `meadow.updateWind(t, opts)` bersifat frame-driven deterministik dengan 0 alokasi memori per frame.

### 4.7 Deterministic Cloth & Ribbon (`sc.cloth`)
- `sc.cloth.createDeterministicRibbon(anchorFn, options)` — Pita/selendang kain deterministik berbasis `CheckpointedPhysicsSolver` (checkpoint tiap 60 langkah di rentang `0–180s`, 100% scrub-identik maju/mundur/acak), mendukung `evaluateAtTime(t)`, `evaluateAtFrame(frame, fps)`, `updateMesh(t)`, dan `dispose()`.

### 4.8 Deterministic Scattering, Procedural Mesh & FX (`sc.scatter`, `sc.mesh`, `sc.fx`)
- `sc.scatter.distribute({ count, seed, bounds, minSpacing, y, exclusions })` -> `{ items, requested, placed, complete }`.
- `sc.mesh.createDrapedSkirt({ waistRadius, hemRadius, height, pleatCount, pleatDepth, waveAmp, seed, color, material })` -> `THREE.Mesh` (`+Y` atas, `userData.dispose()`).
- `sc.fx.createGlassFractureMaterial(options)` — Shader Voronoi fracture offline (`userData.trueSceneRefractionAvailable === false`).
- `sc.fx.createLightShaft(options)` — Kerucut cahaya translusen ringan (`userData.isVolumetricRayMarch === false`, `userData.dispose()`).

### 4.9 Camera Choreography, Post-Processing & Safe-Zone HUD (`sc.cam`, `sc.post`, `sc.hud`)
- `sc.cam.applyShot(camera, shotConfig, t)` — Shot stateless `'orbit'`, `'pushIn'`, `'crane'`, `'pan'`, `'static'`.
- `sc.cam.createSplineTrack(options)` & `sc.cam.applySpline(camera, track, frame, config)` — Track spline Catmull-Rom / Hermite untuk posisi & target independen, mode `'tracking'`, `'dolly'`, `'orbit'`, `'whipPan'`, `'dollyZoom'`, `'rackFocus'`, handheld breathing seeded deterministik (nol akumulasi `+= velocity`), dan clearance tanah opsional via `config.surface`.
- `sc.post.configure({ toneMapping: "none" | "aces", exposure, dither, bloom })` & `sc.post.getConfig()`, plus legacy `sc.post.preset` & `sc.post.getActive`.
- `sc.hud.getSafeZone(aspectRatio, width, height)`, `sc.hud.title(ctx, text, opts)`, `sc.hud.subtitle(ctx, text, opts)`.

---

## 5. Canonical API Cheat-Sheet v11.5 — Pro Editorial & Kinetic 2D (`ktype`, `layout`, `vec2d`, `fx.*`)

### 5.1 Kinetic Typography (`ktype`)
- `ktype.renderBlock(ctx, opts)` — Mode `'char' | 'word' | 'line'`, animasi masuk/keluar spring, clip-mask reveal, optical kerning pairs, tracking/letterSpacing, cached `measureText`, font lokal offline, serta sinkronisasi Audio SoA nyata (`audioSync: { source: 'vo' | 'bgm', mode: 'beatPulse' | 'mouthOpen' | 'energy', intensity }`).

### 5.2 Swiss Archival Grid (`layout`)
- `layout.createGrid(W, H, opts)` — Dihitung murni dari dimensi komposisi aktual `W x H` (safe zone 9:16 & 16:9, rule of thirds, golden ratio `1.618`, kolom editorial, baseline grid, helper `grid.col`, `grid.row`, `grid.cell`).
- `layout.drawBlueprintGuides(ctx, grid, opts)` — Garis kolom, golden ratio, thirds, dan crop marks registrasi arsip.
- `layout.drawSpecimenCaption(ctx, grid, opts)` — Plakat caption spesimen bergaya museum/editorial dengan hairline rule.

### 5.3 Vector Trim Path, Topology-Aware Morph & Organic Ink (`vec2d`)
- `vec2d.drawTrimPath(ctx, points, startU, endU, opts)` — Stroke arc-length progresif deterministik dengan opsi `headDot`.
- `vec2d.morphPaths(pathA, pathB, t, opts)` — Resampling arc-length + penyelarasan rotasi/winding tertutup agar morph antar jalur dengan jumlah titik berbeda mulus tanpa terpelintir.
- `vec2d.drawOrganicInkStroke(ctx, points, opts)` — Garis tinta botanikal organik seeded dengan tekanan ujung meruncing.

### 5.4 Optical Compositing & Liquid Glass (`fx.*`)
- `fx.motionBlurPass(ctx, drawFn, opts)` — Sampling shutter-angle deterministik (skala `FAST_PLAYBACK` vs `REFERENCE`), mereset transform/alpha/composite secara ketat antar sampel.
- `fx.prismEdge(ctx, drawFn, opts)` — Dispersi tepi RGB kromatik halus dengan inti tajam yang menjaga keterbacaan tipografi.
- `fx.liquidGlassCard(ctx, x, y, w, h, opts)` — Kartu kaca cair ber-highlight spekular, frosted backdrop, dan sheen tepi yang terintegrasi penuh dengan layer state (0 konflik `[studio3D:E201]`).

### 5.5 API 2D/3D Studio Craft Terverifikasi (v5.0–v11.5)
- **Safe-Zone, Motion & DKV**: `ui.safeRect(W, H)`, `ui.glassCard`, `ui.drawDisplayText`, `ui.drawCallout`, `ui.captions` (termasuk `"toon_stroke"`), `ui.drawKineticRow`, `ui.drawTile`, `ui.drawWaveform`, `ui.drawPhotoParallax`, `ui.comic.*` (`drawBadgeHeader`, `drawFloatingAlert`, `drawDocumentCard`, `drawCrosshairHud`, `drawComparisonMeter`, `drawStamp`, `drawReplayBadge`, `drawSpeechBubble`, `drawNameTag`), `ui.affiliate.*` (`ui.affiliate.drawSpecCallout`, `ui.affiliate.drawProofCard`, `ui.affiliate.drawBeforeAfterWipe`, `ui.affiliate.drawMacroLens`, `ui.affiliate.drawSafeCta`).
- **Motion, Kamera & DKV Fine-Art**: `rm.spring`, `rm.beatSpring`, `rm.evalCamChain`, `rm.interpolate`, `rm.interpolateColors`, `rm.noise2D`, `rm.evolvePath`, `rm.transitionSeries`, `rm.fx` (`whipPan`, `matchCutZoom`, `irisReveal`, `shutterFlash`, `kineticSplit`), `cam2D.follow`, `cam2D.apply`, `cam2D.shake`, `cam2D.setFocus`, `dkv.EASE.agencyExpo`, `dkv.art.goldenGrid` (hierarki 60-30-10), `dkv.art.drawTactileSubstrate`, `dkv.art.drawEngravedHatch`, `dkv.art.drawInkBleedMask`, `dkv.art.drawChromaticMisregister`, `dkv.art.drawMoireField`, `dkv.art.drawProceduralHeroProduct`, `dkv.type.drawMaskedHeadline`, `dkv.type.drawMuseumPlacard`, `dkv.type.drawVerticalKanjiAxis`, `dkv.motion.shojiAperture`, `dkv.motion.loomWeave`.
- **3D Studio & Audio SoA v2**: `studio3D.createScene`, `sc.addStagePedestal`, `sc.setCamera`, `sc.cameraRig.orbitHero`, `sc.cam3D.commercialMove`, `sc.cam3D.shotPreset`, `sc.cam3D.attachPovProp`, `sc.projectToScreen`, `sc.worldToScreenRect`, `sc.renderTo(ctx)`, `sc.dispose()`, `studio3D.mat.toon`, `studio3D.tex.*` (`monsteraLeaf`, `sandCaustics`, `wireMesh`), `sc.enableSceneOutlines`, `sc.addEdgeLines`, `sc.addBlobShadow`, `sc.addCutawayBlock`, `sc.weather.setTimeOfDay`, `sc.actor.*` (`addChibiHuman`, `addCat`, `addSeaCreature`, `enableAutoLipSync`, `squashStretch`), `sc.kit.*` (`addDeviceMockup`, `addAnimatedBook`, `addChart3D`, `addRoomStage`, `addSoilCrossSection`), `sc.art.addSundialRig`, `sc.art.createCalderMobile`, `sc.art.createKintsugiStage`, `sc.product.addPackaging`, `sc.product.addHeroCutout`, `audio.react.vo`, `audio.react.bgm`, `audio.react.energy`, `audio.react.beatPump` (SoA v2: `{ version: 2, format: "soa", fps, totalFrames, offsetSec, vo, bgm, energy }`, keheningan persis `0.0`, backward-compatible AoS), `music.bed`, `phys2D.*`, `phys3D.createChain`.
- **Hybrid Online Vault**: `online.photo`, `online.drawPhoto`, `online.font`, `online.fontSpec`, `online.icon`, `online.drawIcon`, `online.lottie`, `online.drawLottie`, `online.isReady`, `online.isOnlineMode`, `online.getFallbacks`, `online.loadHDRI`, `online.setHDRI`, `online.loadPBR`, `online.loadModel`, `online.addModel`.

---

## 6. GLSL ES 3.00 & Runtime Safety Law

1. **Reserved Output & Uniforms**: Shader `glsl-shader` berjalan pada wrapper WebGL2 GLSL ES 3.00. Output warna kanonik menggunakan `void mainImage(out vec4 fragColor, in vec2 fragCoord)` yang dipetakan oleh wrapper ke **`__studioFragColor`**. Dilarang mendeklarasikan ulang `__studioFragColor`, `iResolution`, `iTime`, `iTimeDelta`, `iFrame`, `iMouse`, `iChannel0`, `a_pos`, atau sintaks legacy WebGL1 (`gl_FragColor`, `texture2D`, `varying`).
2. **Precision & Mobile GPU (Adreno/Mali) Safety**: Wrapper menyuntikkan `precision highp float;` secara otomatis—dilarang menduplikasi deklarasi `precision`. Hindari loop tak terbatas atau raymarch fullscreen berat tanpa guard iterasi agar stabil pada GPU mobile Adreno/Mali.
3. **Syntax & Token-Aware GLSL Validation**: Validator GLSL v11.5 memeriksa keseimbangan kurung, simbol terlarang, duplikasi output/precision, serta memetakan nomor baris error tepat ke baris kode pengguna.
4. **Strict 3D -> FX -> HUD Layer Ordering (`[studio3D:E201]`)**: Panggil `sc.renderTo(ctx)` dan `fx.grade(ctx, preset)` **SEBELUM** menggambar HUD (`sc.hud.title`, `ktype.renderBlock`, `fx.liquidGlassCard`, `ui.captions`). Jika grading memang disengaja setelah HUD, wajib eksplisit `fx.grade(ctx, preset, { allowAfterHud: true })`.
5. **Zero-Network, Determinism & Resource Ownership**: Dilarang `fetch()`, `XMLHttpRequest`, `WebSocket`, `Math.random()`, `Date.now()`, `performance.now()`. Semua resource 3D kustom wajib dibersihkan via `dispose()` atau `SceneResourceTracker` tanpa membuang material/tekstur pinjaman atau cache bersama.

---

## 7. Anti-Slop & Performance Checklist (Mobile GPU & Determinism)

- **Nol Primitif Generik**: Hindari box/sphere polos untuk karakter; gunakan `sc.rig.createSculptedMannequin` dengan material PBR prosedural (`sc.mat.createProceduralPBR`).
- **Grounding & Clearance**: Ikat setiap aktor, dedaunan, dan properti ke `sc.ground.heightAt` / `sc.ground.snapObject` dan proteksi kamera lewat `sc.ground.resolveCameraClearance`.
- **Budget Memori & Frame**: Manfaatkan `FAST_PLAYBACK` (`256px` PBR, `50%` foliage) untuk preview mulus dan `REFERENCE` (`512px` PBR, `100%` foliage) untuk kualitas ekspor akhir, serta panggil `dispose()` atau `SceneResourceTracker` di akhir lifecycle.
- **Audio SoA & Sinkronisasi**: Gunakan `audio.react.vo(frame)`, `audio.react.bgm(frame)`, `audio.react.energy(frame)`, dan `audio.react.beatPump(frame)` (nilai keheningan `0.0`, nol NaN).

---

## 8. Canonical Golden Examples (v11.5.0 — 5 Verified Executable Masterpieces)

### Golden Example 1 — Editorial Swiss Kinetic Typography (`ktype` + `vec2d` + `layout` + Audio SoA)

```js
/*<studio-meta>
{
  "schemaVersion": 115,
  "title": "Golden 1 — Editorial Swiss Kinetic Typography",
  "defaultDurationSeconds": 8,
  "seed": 11501,
  "colorGrade": "none",
  "props": {
    "eyebrow": "EDITION NO. 11.5 · ZURICH ARCHIVE",
    "headline": "FORM FOLLOWS DETERMINISTIC RHYTHM",
    "accentColor": "#D95D39"
  },
  "audio": {
    "bgmPreset": "editorial_minimal_pad",
    "bgmVolume": 0.24,
    "cues": [
      { "at": 0.15, "sfx": "paper_flip", "gain": 0.65 },
      { "at": 3.5, "sfx": "haptic_tick", "gain": 0.58 }
    ]
  }
}
</studio-meta>*/
const grid = layout.createGrid(W, H, { columns: 6, rows: 12 });
const accent = props.accentColor || "#D95D39";
const energy = audio.react.energy(frame);
const beat = audio.react.beatPump(frame);

// Warm archival rag-paper background
const bg = ctx.createLinearGradient(0, 0, W, H);
bg.addColorStop(0, "#F4EFE6");
bg.addColorStop(1, "#E5DDD0");
ctx.fillStyle = bg;
ctx.fillRect(0, 0, W, H);

// Architectural blueprint & golden-ratio registration guides
layout.drawBlueprintGuides(ctx, grid, {
  color: "rgba(28, 26, 23, 0.10)",
  accentColor: "rgba(217, 93, 57, 0.30)",
  showColumns: true,
  showGolden: true,
  showCropMarks: true
});

// Progressive vector trim rule + organic botanical ink accent curve
const heroCell = grid.cell(0, 2, 6, 4);
const rulePath = [
  [grid.safeZone.left, heroCell.y - 16 * S],
  [grid.safeZone.right, heroCell.y - 16 * S],
  [grid.safeZone.right, heroCell.y + 42 * S]
];
vec2d.drawTrimPath(ctx, rulePath, 0, ease.outExpo(clamp(t / 1.4, 0, 1)), {
  color: accent,
  lineWidth: 3 * S,
  headDot: true
});

const inkArc = [];
for (let i = 0; i <= 24; i++) {
  const u = i / 24;
  inkArc.push([
    lerp(grid.safeZone.left, grid.safeZone.right, u),
    grid.golden.yMajor + Math.sin(u * Math.PI * 2 + p * 2.2) * (36 + beat * 18) * S
  ]);
}
vec2d.drawOrganicInkStroke(ctx, inkArc, {
  color: "#1B1917",
  width: 6 * S,
  progress: clamp(t / 2.2, 0.08, 1),
  seed: 11501
});

// Swiss kinetic typography with optical kerning, clip reveal & Audio SoA modulation
ktype.renderBlock(ctx, {
  text: String(props.headline || "FORM FOLLOWS DETERMINISTIC RHYTHM"),
  eyebrow: String(props.eyebrow || "EDITION NO. 11.5 · ZURICH ARCHIVE"),
  mode: "word",
  x: grid.safeZone.left,
  y: heroCell.y + 24 * S,
  maxWidth: grid.safeZone.width,
  fontSize: 64 * S,
  fontFamily: "editorial",
  color: "#171513",
  accentColor: accent,
  accentWords: ["DETERMINISTIC", "RHYTHM"],
  opticalKerning: true,
  clipReveal: true,
  t,
  startTime: 0.15,
  enterDuration: 0.65,
  stagger: 0.09,
  audioSync: { source: "bgm", mode: "energy", intensity: 0.18 + energy * 0.1 }
});

layout.drawSpecimenCaption(ctx, grid, {
  plateId: "SWISS ARCHIVE · SHEET 01",
  title: "Kinetic Grid Study",
  latin: "Optical Kerning & Arc-Length Vector Trim",
  meta: `FRAME ${String(frame).padStart(3, "0")} · 100% OFFLINE`,
  position: "bottom-left",
  color: "#F5F0E6",
  accentColor: accent,
  backdropColor: "rgba(23, 21, 19, 0.86)"
});
```

### Golden Example 2 — Golden-Hour Meadow (`createSculptedMannequin` + `createHeightfield` + `createGroundedMeadow` + `createDeterministicRibbon` + `createSplineTrack`)

```js
/*<studio-meta>
{
  "schemaVersion": 115,
  "title": "Golden 2 — Golden-Hour Meadow Auteur 3D",
  "defaultDurationSeconds": 10,
  "seed": 11502,
  "colorGrade": "none",
  "props": {
    "headline": "GOLDEN-HOUR MEADOW",
    "subtitle": "Sculpted Wood Mannequin · Grounded Foliage · Checkpointed Ribbon"
  },
  "audio": {
    "bgmPreset": "cinematic_emotional_strings",
    "bgmVolume": 0.28,
    "cues": [
      { "at": 0.25, "sfx": "air_whoosh", "gain": 0.55 }
    ]
  }
}
</studio-meta>*/
ctx.fillStyle = "#2A3648";
ctx.fillRect(0, 0, W, H);

const sc = studio3D.createScene({
  width: W,
  height: H,
  mode: "pbr",
  sky: false,
  fov: 40
});

// 1. Golden-hour atmospheric lighting rig + sky dome
const atmo = sc.light.createAtmosphereRig("golden_hour_meadow", {
  lightShafts: true
});

// 2. Deterministic heightfield terrain with calm center glade
const ground = sc.ground.createHeightfield({
  width: 24,
  depth: 24,
  amplitude: 1.15,
  frequency: 0.14,
  flatCenterRadius: 1.4,
  seed: 11502,
  color: "#556B3E"
});

// 3. Sculpted wood-and-brass mannequin grounded directly to terrain
const mannequin = sc.rig.createSculptedMannequin({
  height: 1.72,
  materialPreset: "warm_wood",
  seed: 11502
});
const charX = Math.sin(p * Math.PI * 0.5) * 0.45;
const charZ = 0;
sc.ground.snapObject(mannequin.root, ground, charX, charZ);
mannequin.applyBreathing(t, 1.0);
mannequin.setGaze([Math.sin(t * 0.6) * 2.5, 1.55, 3.2], 0.85);
mannequin.lockFootToGround("left", ground, frame);
mannequin.lockFootToGround("right", ground, frame);
mannequin.updateContactShadow(sc.ground.heightAt(ground, charX, charZ), 0);

// 4. Draped woven skirt attached to mannequin pelvis
const fabricMat = sc.mat.createProceduralPBR("fabric", { color: "#EADBC8", seed: 11502 });
const skirt = sc.mesh.createDrapedSkirt({
  waistRadius: 0.16,
  hemRadius: 0.48,
  height: 0.68,
  pleatCount: 12,
  pleatDepth: 0.045,
  material: fabricMat,
  seed: 11502
});
skirt.position.set(0, -0.02, 0);
mannequin.joints.pelvis.add(skirt);

// 5. Checkpointed deterministic scarf ribbon anchored to right shoulder
const ribbon = sc.cloth.createDeterministicRibbon(
  (tSec) => [charX + 0.18, sc.ground.heightAt(ground, charX, charZ) + 1.38 + Math.sin(tSec * 1.4) * 0.03, charZ - 0.04],
  { segments: 12, length: 1.25, width: 0.14, windStrength: 2.2, color: "#D46B48", surface: ground, seed: 11502 }
);
ribbon.updateMesh(t);

// 6. Grounded instanced grass + wildflowers honoring mannequin foot exclusion zone
const grass = sc.foliage.createGroundedMeadow(ground, {
  kind: "grass",
  count: 260,
  width: 14,
  depth: 14,
  footZones: [{ x: charX, z: charZ, radius: 0.65 }],
  seed: 11502
});
grass.updateWind(t, { strength: 0.28, speed: 1.7 });

const flowers = sc.foliage.createGroundedMeadow(ground, {
  kind: "flowers",
  count: 70,
  width: 12,
  depth: 12,
  color: "#F2C45A",
  footZones: [{ x: charX, z: charZ, radius: 0.85 }],
  seed: 11509
});
flowers.updateWind(t, { strength: 0.22, speed: 1.5 });

// 7. Cinematic spline camera with automatic ground clearance
const track = sc.cam.createSplineTrack({
  mode: "tracking",
  positions: [
    [-2.6, 1.35, 4.4],
    [-0.4, 1.55, 3.6],
    [2.2, 1.65, 3.9]
  ],
  targets: [
    [charX, 1.05, charZ],
    [charX, 1.18, charZ],
    [charX, 1.12, charZ]
  ],
  fovStart: 42,
  fovEnd: 36,
  durationFrames: totalFrames,
  seed: 11502
});
sc.cam.applySpline(sc.camera, track, frame, { fps, surface: ground, minHeight: 0.65 });

sc.post.configure({
  toneMapping: "aces",
  exposure: 1.06,
  dither: true,
  bloom: { enabled: true, threshold: 0.86, strength: 0.30, radius: 1.0 }
});

sc.renderTo(ctx);

// Clean teardown before 2D HUD
skirt.userData.dispose();
ribbon.dispose();
flowers.dispose();
grass.dispose();
mannequin.dispose();
ground.dispose();
atmo.dispose();
sc.dispose();

sc.hud.title(ctx, String(props.headline || "GOLDEN-HOUR MEADOW"), {
  anchor: "top-center",
  legibility: "shadow"
});
sc.hud.subtitle(ctx, String(props.subtitle || "Sculpted Wood Mannequin · Grounded Foliage"), {
  anchor: "bottom-center",
  legibility: "scrim"
});
```

### Golden Example 3 — Chiaroscuro Architectural Stairs (`createStairSurface` + `lockFootToGround` + `chiaroscuro_stage` + `resolveCameraClearance`)

```js
/*<studio-meta>
{
  "schemaVersion": 115,
  "title": "Golden 3 — Chiaroscuro Architectural Stairs",
  "defaultDurationSeconds": 9,
  "seed": 11503,
  "style": "chiaroscuro_noir",
  "colorGrade": "none",
  "props": {
    "headline": "CHIAROSCURO ASCENT",
    "subtitle": "Piecewise Stair Grounding · Camera Riser Clearance · Light Shaft"
  },
  "audio": {
    "bgmPreset": "dark_suspense_pulse",
    "bgmVolume": 0.25,
    "cues": [
      { "at": 0.4, "sfx": "wood_tap", "gain": 0.62 },
      { "at": 2.4, "sfx": "cinema_boom", "gain": 0.7 }
    ]
  }
}
</studio-meta>*/
ctx.fillStyle = "#080A0F";
ctx.fillRect(0, 0, W, H);

const sc = studio3D.createScene({
  width: W,
  height: H,
  mode: "pbr",
  sky: false,
  fov: 38
});

// 1. Dramatic chiaroscuro lighting rig with volumetric-style translucent shaft
const atmo = sc.light.createAtmosphereRig("chiaroscuro_stage", {
  lightShafts: true
});

// 2. Architectural stone staircase with explicit riser/tread math
const stoneMat = sc.mat.createProceduralPBR("rock", { color: "#8E8A82", seed: 11503 });
const stairs = sc.ground.createStairSurface({
  stepCount: 8,
  rise: 0.20,
  run: 0.38,
  width: 3.4,
  landingDepth: 1.8,
  topLandingDepth: 2.2,
  direction: "-z",
  material: stoneMat
});

// 3. Sculpted plaster mannequin ascending the stairs with foot ground-lock
const actor = sc.rig.createSculptedMannequin({
  height: 1.72,
  materialPreset: "matte_plaster",
  seed: 11503
});
const stepProgress = ease.inOutSine(p) * 5.2;
const actorZ = -stepProgress * stairs.run;
const actorY = sc.ground.heightAt(stairs, 0, actorZ);
actor.root.position.set(0, actorY, actorZ);
actor.root.rotation.y = Math.PI;
actor.applyBreathing(t, 0.9);
actor.setGaze([0.8, actorY + 1.8, actorZ - 2.0], 0.9);

const stride = Math.sin(p * Math.PI * 6);
actor.lockFootToGround("left", stairs, frame, { x: -0.14, z: actorZ + stride * 0.16, lift: Math.max(0, stride) * 0.08 });
actor.lockFootToGround("right", stairs, frame, { x: 0.14, z: actorZ - stride * 0.16, lift: Math.max(0, -stride) * 0.08 });
actor.updateContactShadow(actorY, 0);

// 4. Additional focused dramatic gallery beam
const heroShaft = sc.fx.createLightShaft({
  color: "#FFE3B3",
  opacity: 0.24,
  length: 7.5,
  topRadius: 0.32,
  bottomRadius: 1.9,
  position: [1.4, actorY + 4.4, actorZ - 0.6],
  rotation: [0.12, 0, 0.26]
});

// 5. Low-angle ascending camera protected against stair riser clipping
const camTrack = sc.cam.createSplineTrack({
  mode: "dolly",
  positions: [
    [1.8, 0.65, 2.2],
    [1.35, 1.35, 0.4],
    [-1.4, 2.35, -1.2]
  ],
  targets: [
    [0, actorY + 0.95, actorZ],
    [0, actorY + 1.15, actorZ],
    [0, actorY + 1.25, actorZ]
  ],
  fovStart: 40,
  fovEnd: 34,
  durationFrames: totalFrames,
  seed: 11503
});
sc.cam.applySpline(sc.camera, camTrack, frame, {
  fps,
  surface: stairs,
  minHeight: 0.72,
  footprintRadius: 0.42
});

sc.post.configure({
  toneMapping: "aces",
  exposure: 1.04,
  dither: true,
  bloom: { enabled: true, threshold: 0.85, strength: 0.34, radius: 1.0 }
});

sc.renderTo(ctx);

heroShaft.userData.dispose();
actor.dispose();
stairs.dispose();
atmo.dispose();
sc.dispose();

sc.hud.title(ctx, String(props.headline || "CHIAROSCURO ASCENT"), {
  anchor: "top-left",
  legibility: "shadow"
});
sc.hud.subtitle(ctx, String(props.subtitle || "Piecewise Stair Surface · Riser-Safe Camera"), {
  anchor: "bottom-left",
  legibility: "scrim"
});
```

### Golden Example 4 — Botanical Specimen Showcase (`botanical_leaf` PBR + `layout` + `fx.liquidGlassCard` + `fx.prismEdge` + `fx.motionBlurPass`)

```js
/*<studio-meta>
{
  "schemaVersion": 115,
  "title": "Golden 4 — Botanical Specimen Showcase",
  "defaultDurationSeconds": 8,
  "seed": 11504,
  "colorGrade": "none",
  "props": {
    "specimen": "MONSTERA SPECIMEN IV",
    "catalog": "HERBARIUM PLATE 04 · v11.5"
  },
  "audio": {
    "bgmPreset": "lofi_warm_piano",
    "bgmVolume": 0.25,
    "cues": [
      { "at": 0.2, "sfx": "glass_clink", "gain": 0.62 }
    ]
  }
}
</studio-meta>*/
ctx.fillStyle = "#16241D";
ctx.fillRect(0, 0, W, H);

const sc = studio3D.createScene({
  width: W,
  height: H,
  mode: "pbr",
  sky: false,
  fov: 36
});

const atmo = sc.light.createAtmosphereRig("botanical_greenhouse", { lightShafts: true });
const leafMat = sc.mat.createProceduralPBR("botanical_leaf", {
  color: "#3F7D4A",
  accentColor: "#1F4829",
  seed: 11504
});
const brassMat = sc.mat.createProceduralPBR("brass", { seed: 11504 });

// Sculpted botanical specimen sculpture on brushed brass plinth
const plinthGeo = new THREE.CylinderGeometry(0.85, 0.98, 0.22, 32);
const plinth = new THREE.Mesh(plinthGeo, brassMat);
plinth.position.set(0, -0.11, 0);
sc.scene.add(plinth);

const specimenGroup = new THREE.Group();
const leafGeo = new THREE.SphereGeometry(0.52, 20, 14);
leafGeo.scale(0.82, 1.35, 0.14);
for (let i = 0; i < 5; i++) {
  const leaf = new THREE.Mesh(leafGeo, leafMat);
  const a = (i / 5) * Math.PI * 2;
  leaf.position.set(Math.cos(a) * 0.28, 0.72 + (i % 2) * 0.18, Math.sin(a) * 0.28);
  leaf.rotation.set(-0.28, a, 0.18 * Math.sin(t + i));
  specimenGroup.add(leaf);
}
specimenGroup.rotation.y = ease.inOutSine(p) * Math.PI * 1.4;
sc.scene.add(specimenGroup);

sc.cam.applyShot(sc.camera, {
  type: "orbit",
  startTime: 0,
  duration: duration || 8,
  radius: 3.4,
  height: 1.25,
  startAngle: -0.4,
  endAngle: 0.75,
  target: [0, 0.75, 0],
  fovStart: 38,
  fovEnd: 33
}, t);

sc.post.configure({
  toneMapping: "aces",
  exposure: 1.05,
  dither: true,
  bloom: { enabled: true, threshold: 0.88, strength: 0.26, radius: 0.9 }
});

// 1. Render 3D scene FIRST (strict layer ordering)
sc.renderTo(ctx);

leafGeo.dispose();
plinthGeo.dispose();
atmo.dispose();
sc.dispose();

// 2. Editorial Swiss grid + motion-blurred morph ring + liquid glass HUD
const grid = layout.createGrid(W, H, { columns: 6, rows: 12 });
layout.drawBlueprintGuides(ctx, grid, {
  color: "rgba(232, 240, 228, 0.14)",
  accentColor: "rgba(213, 168, 99, 0.34)",
  showGolden: true
});

// Morph between hexagon and diamond specimen emblem with shutter motion blur
const hex = Array.from({ length: 6 }, (_, i) => [
  grid.safeZone.right - 90 * S + Math.cos((i / 6) * Math.PI * 2) * 52 * S,
  grid.safeZone.top + 90 * S + Math.sin((i / 6) * Math.PI * 2) * 52 * S
]);
const diamond = [
  [grid.safeZone.right - 90 * S, grid.safeZone.top + 32 * S],
  [grid.safeZone.right - 36 * S, grid.safeZone.top + 90 * S],
  [grid.safeZone.right - 90 * S, grid.safeZone.top + 148 * S],
  [grid.safeZone.right - 144 * S, grid.safeZone.top + 90 * S]
];
fx.motionBlurPass(ctx, (subT) => {
  const morph = vec2d.morphPaths(hex, diamond, 0.5 + 0.5 * Math.sin(subT * 2.4), { closed: true, samples: 24 });
  vec2d.drawTrimPath(ctx, morph.points, 0, 1, { closed: true, color: "rgba(218, 182, 114, 0.85)", lineWidth: 2.2 * S });
}, { samples: 4, shutterAngle: 180 });

// Liquid Glass editorial specimen card (marks HUD cleanly, 0 E201 conflicts)
const cardX = grid.safeZone.left;
const cardY = grid.safeZone.top + 12 * S;
const cardW = grid.safeZone.width * 0.68;
const cardH = 148 * S;
fx.liquidGlassCard(ctx, cardX, cardY, cardW, cardH, {
  radius: 22 * S,
  specular: 0.34,
  borderColor: "rgba(235, 244, 232, 0.44)"
});

fx.prismEdge(ctx, (channelColor) => {
  ctx.font = `700 ${Math.round(34 * S)}px "Playfair Display", serif`;
  ctx.fillStyle = channelColor;
  ctx.textBaseline = "top";
  ctx.fillText(String(props.specimen || "MONSTERA SPECIMEN IV"), cardX + 24 * S, cardY + 34 * S);
}, { offset: 1.6 * S, coreColor: "#F5F2EA" });

layout.drawSpecimenCaption(ctx, grid, {
  plateId: String(props.catalog || "HERBARIUM PLATE 04 · v11.5"),
  title: "Botanical Greenhouse PBR",
  latin: "Procedural Veined Albedo · Roughness · Bump",
  meta: "512PX REFERENCE · 256PX FAST PLAYBACK",
  position: "bottom-left"
});
```

### Golden Example 5 — Remotion TSX Native Composition (`remotion-native`, 100% Offline Verified Allowlist)

```tsx
/*<studio-meta>
{
  "schemaVersion": 115,
  "title": "Golden 5 — Remotion TSX Editorial Poster",
  "defaultDurationSeconds": 8,
  "seed": 11505,
  "props": {
    "brand": "ATELIER V11.5",
    "headline": "OFFLINE REMOTION TSX",
    "accentColor": "#E0A458"
  },
  "sfxCues": [
    { "atSeconds": 0.15, "cue": "whoosh-cinematic", "intensity": 0.72 }
  ]
}
</studio-meta>*/
import React from 'react';
import { AbsoluteFill, useCurrentFrame, useVideoConfig, spring, interpolate } from 'remotion';
import { Circle } from '@remotion/shapes';
import { evolvePath } from '@remotion/paths';
import { noise2D } from '@remotion/noise';
import { loadFont as loadSyne } from '@remotion/google-fonts/Syne';
import { Sparkles } from 'lucide-react';

const { fontFamily: syneFont } = loadSyne();

export default function GoldenRemotionV115(inputProps: Record<string, string>) {
  const frame = useCurrentFrame();
  const { fps } = useVideoConfig();
  const enter = spring({ frame, fps, config: { damping: 16, stiffness: 120 } });
  const translateY = interpolate(enter, [0, 1], [40, 0]);
  const accent = inputProps?.accentColor || '#E0A458';
  const brand = inputProps?.brand || 'ATELIER V11.5';
  const headline = inputProps?.headline || 'OFFLINE REMOTION TSX';
  const drift = noise2D('editorial_orb', frame / 60, 0.35) * 18;
  const evolved = evolvePath(Math.min(1, frame / (fps * 1.4)), 'M 0 24 Q 240 0 480 24 T 900 24');

  return (
    <AbsoluteFill
      style={{
        background: 'linear-gradient(155deg, #090C12 0%, #141C2B 58%, #0D121D 100%)',
        padding: '210px 120px 320px 76px',
        justifyContent: 'center',
        fontFamily: syneFont,
        color: '#F6F3EC',
      }}
    >
      <div style={{ position: 'absolute', right: 86, top: 210 + drift, opacity: 0.28 }}>
        <Circle radius={120} fill={accent} />
      </div>
      <div
        style={{
          padding: 46,
          borderRadius: 28,
          background: 'rgba(255,255,255,0.07)',
          border: '1px solid rgba(255,255,255,0.22)',
          transform: `translateY(${translateY}px)`,
          opacity: enter,
        }}
      >
        <div style={{ display: 'flex', alignItems: 'center', gap: 14, color: accent, fontSize: 26, fontWeight: 700 }}>
          <Sparkles size={28} color={accent} />
          <span>{brand}</span>
        </div>
        <div style={{ marginTop: 22, fontSize: 64, fontWeight: 800, lineHeight: 1.06 }}>
          {headline}
        </div>
        <svg width="860" height="48" viewBox="0 0 900 48" style={{ marginTop: 24 }}>
          <path
            d="M 0 24 Q 240 0 480 24 T 900 24"
            fill="none"
            stroke={accent}
            strokeWidth="3"
            strokeDasharray={evolved.strokeDasharray}
            strokeDashoffset={evolved.strokeDashoffset}
          />
        </svg>
      </div>
    </AbsoluteFill>
  );
}
```

---

## 9. HYBRID ONLINE ASSET SYSTEM v11.5 (Pre-Flight Vault & Offline Fallback)

Scripts MUST NEVER call `fetch()`, `XMLHttpRequest`, or external URLs inside user code. Instead, declare external HDRI, PBR, 3D GLB, stock photo, Google Font, Iconify icon, and Lottie assets inside `/*<studio-meta>*/` under `onlineAssets`. The native Android `PreFlightResolver` downloads, validates, and caches approved assets into the local `VaultCacheManager` before frame 0, while offline renders automatically fall back to procedural PBR/Canvas equivalents via `online.*` and `studio3D.online.*`.

```json
/*<studio-meta>
{
  "schemaVersion": 115,
  "title": "Hybrid v11.5 Studio Reference",
  "defaultDurationSeconds": 10,
  "seed": 11509,
  "onlineAssets": {
    "hdri": "studio_small_09:1k",
    "pbr": [{ "id": "aerial_rocks_02", "resolution": "1k" }],
    "models": [{ "alias": "hero_statue", "id": "marble_bust_01", "resolution": "1k" }],
    "photos": [{ "alias": "hero_bg", "query": "minimal architectural studio", "orientation": "portrait" }],
    "fonts": [{ "family": "Cinzel", "weights": [400, 700] }],
    "icons": ["lucide:sparkles"],
    "lotties": [{ "alias": "pulse_badge", "src": "pulse_badge" }]
  }
}
</studio-meta>*/
```

