# CodeToVideo Studio v11.0.0 — Authoritative Engine Skill & API Contract (v11.0)

> **Identitas Engine**: **CodeToVideo Studio v11.0.0 (`v11.0`)** adalah engine video programatik kelas Remotion untuk komposisi **2D Canvas, 3D Three.js r149/WebGL2, GLSL Shader, p5.js, HTML/SVG, dan Single-File Remotion TSX** yang 100% deterministik dan 100% **Offline-First** (dengan dukungan opsional Hybrid Online Vault).
> **Filosofi Kebebasan Kreatif**: Seluruh helper `sc.*` v11 (`sc.ik`, `sc.rig`, `sc.scatter`, `sc.mesh`, `sc.fx`, `sc.cam`, `sc.post`, `sc.hud`) adalah **kekuatan tambahan opsional (*optional superpowers*), BUKAN kandang**. Kamu bebas menulis 2D murni, 3D custom Three.js mentah, atau memadukan helper v11 sesuai kebutuhan artistik.
> **Single Source of Truth**: Seluruh kontrak API di dokumen ini disinkronkan langsung dengan **`runtime-api-contract.json` (`11.0.0`)** serta kompatibel mundur penuh dengan skrip **`v10.0`** (`schemaVersion: 1..110`).

---

## 1. Mode Runtime OmniRouter (6 Mode Deterministik) & 4 Arsitektur Kreatif

Engine secara otomatis mendeteksi mode skrip dan menjalankannya secara deterministik (scrub-safe pada Frame `0` hingga `totalFrames - 1`) di dalam WebView Zero-Trust Air-Gapped:

| Mode Runtime | Deteksi Otomatis | Deskripsi |
|---|---|---|
| `studio-v6` | Default JavaScript 2D/3D Studio | Canvas 2D + Three.js r149 WebGL2 + Cinema Precision v11 (`sc.*`) + DKV Fine-Art + Motion `rm.*` + Physics + Hybrid Online Assets. |
| `remotion-native` | `import ... from 'remotion'` atau JSX/TSX | Single-file React 18 + Sucrase + `remotion_shim.js` pada kanvas logis kanonik 1080p (`1080x1920`, `1920x1080`, `1080x1080`). |
| `html-sandbox` | `<!DOCTYPE html>` atau root HTML/SVG | HTML/CSS/SVG/Tailwind lokal dengan penskalaan logis 1080p dan virtualisasi waktu. |
| `web-creative` | Vanilla Three.js / GSAP / Canvas mandiri | Kreatif web deterministik tanpa panggilan jaringan. |
| `p5-native` | `function setup()` / `function draw()` | p5.js lokal dengan waktu tervirtualisasi per frame. |
| `glsl-shader` | `void mainImage(out vec4, in vec2)` | Shadertoy WebGL2 fragment shader dengan validator statis scope-aware & line-mapping presisi v11. |

### 4 Mode Arsitektur Kreatif yang Direkomendasikan
1. **2D Editorial Kinetic Motion Graphics**: Canvas 2D murni + `ui.safeRect` / `sc.hud` + `fx.timeline` + `rm.spring` / `dkv.*`.
2. **3D Character Narrative**: `studio3D.createScene` + `sc.rig.createMannequin` + `sc.ik.solve2Bone` + `sc.scatter.distribute` + `sc.cam.applyShot` + `sc.post.configure`.
3. **3D Product / Commercial Stage**: Panggung PBR + `sc.fx.createGlassFractureMaterial` / `sc.fx.createLightShaft` + `sc.addStagePedestal` + `sc.post.configure` + `sc.hud`.
4. **Hybrid 3D + 2D / Shader / Remotion TSX**: Integrasi layer 3D ke 2D compositor (`sc.renderTo(ctx)` sebelum HUD) atau TSX single-file deterministik.

---

## 2. Kontrak Metadata Wajib (`/*<studio-meta>*/`)

Letakkan blok `/*<studio-meta> ... </studio-meta>*/` di paling atas skrip. JSON wajib valid, menggunakan **`"schemaVersion": 100`** (kompatibel v10.0–v11.0), mendukung Dual-Format `props`, `scenes`, `criticalFrames`, `onlineAssets`, serta Dual-Format `audio.cues` / `sfxCues`.

### Contoh Skema Lengkap `/*<studio-meta>*/` + `onlineAssets`

```javascript
/*<studio-meta>
{
  "schemaVersion": 100,
  "title": "Atelier Chronometer — Hybrid Studio v11",
  "defaultDurationSeconds": 12,
  "seed": 1101,
  "colorGrade": "apple_clean",
  "onlineAssets": {
    "hdri": "studio_small_09",
    "pbr": [
      { "id": "aerial_rocks_02", "resolution": "1k" }
    ],
    "models": [
      { "alias": "hero_statue", "id": "marble_bust_01", "resolution": "1k" }
    ],
    "photos": [
      { "alias": "hero_bg", "provider": "pexels", "query": "minimalist architectural stone light" }
    ],
    "fonts": [
      { "family": "Cinzel", "weights": [600, 700] }
    ],
    "icons": [
      "lucide:sparkles",
      "lucide:shield-check"
    ],
    "lotties": [
      { "alias": "pulse_badge", "id": "pulse_ring_minimal" }
    ]
  },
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

- **Konteks Kanvas & Waktu**: `ctx`, `W`, `H`, `S` (`Math.min(W, H) / 1080`), `t` (detik), `p` (progres `0..1`), `frame`, `fps`, `duration`, `totalFrames`, `props`, `assets`, `meta`, dan **`sc`** (top-level controller v11 yang tersedia di skrip 2D; dapat di-shadow secara aman oleh `const sc = studio3D.createScene(...)` di skrip 3D).
- **Matematika Deterministik**: `clamp(v, min, max)`, `Math.clamp(v, min, max)`, `lerp(a, b, x)`, `mapRange(v, inMin, inMax, outMin, outMax, doClamp)`, `smoothstep(edge0, edge1, x)`, `degToRad(deg)`, `radToDeg(rad)`, `rand(index)`.
- **Timeline Multi-Adegan (`fx.timeline`)**: `fx.timeline(t, [{ id, dur, trans }])` -> `{ id, index, localT, localP, dur, isTransition, transU, fromId, toId, scenes, active(id), at(id) }`.
- **Dual-Mode `ease` (Callable + Property Map)**: `ease("inOutCubic", x)` atau `ease.inOutCubic(x)`, `ease.outCubic(x)`, `ease.outExpo(x)`, `ease.inOutExpo(x)`, `ease.inOutSine(x)`, `ease.outBack(x)`, `ease.outElastic(x)`, `ease.outBounce(x)`, `ease.linear(x)`.
- **Font Lokal Bawaan (100% Offline)**: `'Plus Jakarta Sans'`, `'Inter'`, `'Playfair Display'`, `'Instrument Serif'`, `'JetBrains Mono'`.

---

## 4. Cinema-Precision Graphics Engine v11.0 (`sc.*` — 100% Offline-First)

Semua 8 modul v11 di bawah ini tersedia di **top-level `sc`** (untuk skrip 2D) MAUPUN pada **instance `const sc = studio3D.createScene(...)`** (untuk skrip 3D) tanpa merusak kontrak v10:

### 4.1 Analytical 2-Bone Inverse Kinematics (`sc.ik`)
- `sc.ik.solve2Bone(rootPos, targetPos, len1, len2, poleVector, out)`
  - Menggunakan sumbu tulang kanonik **`+Y`**, epsilon adaptif terhadap skala, clamping target aman `[|len1 - len2| + eps, len1 + len2 - eps]`, dan tidak pernah memutasi input.
  - Mengembalikan `{ upperQuat, lowerQuat, midPos, endPos, clamped, reachable, poleDegenerate }`.
- `sc.ik.worldToLocalQuaternion(parentWorldQuat, childWorldQuat, out)` -> `THREE.Quaternion` ternormalisasi.

### 4.2 Articulated Character Mannequin & Ground Contact (`sc.rig`)
- `sc.rig.createMannequin(options)` (`{ height, color, accentColor, material, castShadow, receiveShadow, contactShadow, attach }`)
  - Hierarki sendi penuh: `root -> pelvis -> spine -> chest -> neck -> head`, bahu/lengan/tangan kiri & kanan, tungkai/kaki kiri & kanan.
  - Mengembalikan `{ root, bones, limbs, measurements, contactShadow, lockFootToGround, reachHand, stepFoot, updateContactShadow, dispose }`.
  - `rig.lockFootToGround(side, groundYOrFn, frame)` -> Mengunci telapak kaki presisi di lantai datar, ramp, maupun tangga (`groundYOrFn(x, z, frame)`).
  - `rig.reachHand(side, targetVec3, poleVec3, opts)` -> Menggerakkan lengan via 2-bone IK dengan opsi `{ clearance, targetMode: "wrist" | "tip" }`.
  - `rig.stepFoot(side, targetVec3, poleVec3, opts)` -> Melangkahkan kaki via 2-bone IK.
  - `rig.updateContactShadow(groundYOrFn, frame)` -> Bayangan kontak radial prosedural 100% offline.
  - `rig.dispose()` -> Hanya membuang resource milik rig; **TIDAK PERNAH** membuang material pinjaman (`options.material`).

### 4.3 Deterministic Environmental Scattering (`sc.scatter`)
- `sc.scatter.distribute({ count, seed, bounds: { minX, maxX, minZ, maxZ }, minSpacing, maxAttemptsPerItem, y, scaleRange, rotationYRange, exclusions })`
  - PRNG terisolasi per stream + spatial hashing + zona eksklusi (`{ type: "box" | "circle" | "predicate", ..., padding }`).
  - Mengembalikan `{ items: [{ x, y, z, rotationY, scale, index }], requested, placed, complete }`.

### 4.4 Procedural Hero Geometry (`sc.mesh`)
- `sc.mesh.createDrapedSkirt({ waistRadius, hemRadius, height, radialSegments, heightSegments, pleatCount, pleatDepth, waveAmp, seed, color, material })`
  - Mengembalikan `THREE.Mesh` (`+Y` ke atas, pinggang di `y=0`, ujung bawah di `y=-height`), normal & UV valid, segmen terikat batas aman mobile (`radialSegments: 8..128`, `heightSegments: 1..32`), serta `mesh.userData.dispose()`.

### 4.5 Procedural Material & Atmospheric FX (`sc.fx`)
- `sc.fx.createGlassFractureMaterial({ color, edgeColor, crackColor, seed, cellScale, crackWidth, crackIntensity, roughness, fresnelPower, fresnelStrength, opacity, forceFallback })`
  - Shader Voronoi fracture prosedural 100% offline dengan retakan multi-skala, Fresnel rim, pantulan studio prosedural, dan fallback otomatis bila shader gagal.
  - Melaporkan kapabilitas secara jujur di `material.userData`: `proceduralGlassActive`, `environmentReflectionAvailable`, `trueSceneRefractionAvailable: false`, `fallbackModeActive`, `shaderCompilationStatus`.
- `sc.fx.createLightShaft({ color, opacity, length, topRadius, bottomRadius, radialSegments, seed, position, rotation })`
  - Kerucut cahaya translusen ringan (`blending: THREE.AdditiveBlending`, `depthWrite: false`, `userData.isVolumetricRayMarch === false`, `userData.dispose()`).

### 4.6 Deterministic Camera Choreography (`sc.cam`)
- `sc.cam.applyShot(camera, shotConfig, t)`
  - Tanpa state tersembunyi (scrub maju/mundur/acak 100% identik) untuk tipe shot: `'orbit'`, `'pushIn'`, `'crane'`, `'pan'`, `'static'`.
  - Mendukung interpolasi target (`targetStart`/`targetEnd`), interpolasi FOV (`fovStart`/`fovEnd`), handheld micro-drift seeded deterministik (`handheld: { amplitude, frequency, seed }`), dan fallback aman jika arah pandang sejajar vektor up.

### 4.7 Opt-In Single-Pass Post-Processing (`sc.post`)
- `sc.post.configure({ toneMapping: "none" | "aces", exposure, dither, bloom: { enabled, threshold, strength, radius } })`
  - **Opt-in** (scene v10 tanpa panggilan `configure()` berjalan persis seperti v10).
  - Menjalankan ACES Filmic tunggal (tanpa double tone-mapping), selective bloom downsampled, dan ordered Bayer 4×4 quantization dithering khusus kanal RGB (tidak pernah menyentuh kanal alpha).
- `sc.post.getConfig()`, plus mempertahankan v10 `sc.post.preset(name, opts)` dan `sc.post.getActive()`.

### 4.8 Safe-Zone Typography & Hero Collision Avoidance (`sc.hud`)
- `sc.hud.getSafeZone(aspectRatio, width, height)` -> Mendukung `"9:16"` (`left: 0.08, top: 0.14, right: 0.86, bottom: 0.78`), `"16:9"`, `"1:1"`, `"4:5"`, dan rasio numerik; mengembalikan koordinat ternormalisasi + objek `px` bila dimensi piksel diberikan.
- `sc.hud.title(ctx, text, opts)` & `sc.hud.subtitle(ctx, text, opts)`
  - Anchor (`"top-center"`, `"center"`, `"bottom-center"`, `"top-left"`, `"bottom-left"`), legibilitas (`"shadow"`, `"scrim"`, `"none"`), multiline word-wrap nyata via `ctx.measureText`, isolasi state Canvas 2D penuh, serta `avoidRects` untuk menghindari tabrakan teks dengan objek hero!

---

## 5. API 2D/3D Studio Craft Terverifikasi (v5.0–v10.0)

### 5.1 Safe-Zone, Liquid Glass HUD, Motion (`rm`), Kamera (`cam2D`) & DKV Fine-Art
- `ui.safeRect(W, H)` -> `{ x, y, w, h, left, top, right, bottom, cx, cy, ratio }`.
- `ui.glassCard(ctx, x, y, w, h, opts)`, `ui.drawDisplayText`, `ui.drawCallout`, `ui.captions` (termasuk preset `"toon_stroke"`), `ui.drawKineticRow`, `ui.drawTile`, `ui.drawWaveform`, `ui.drawPhotoParallax`.
- `ui.comic.*` (`drawBadgeHeader`, `drawFloatingAlert`, `drawDocumentCard`, `drawCrosshairHud`, `drawComparisonMeter`, `drawStamp`, `drawReplayBadge`, `drawSpeechBubble`, `drawNameTag`) & `ui.affiliate.*` (`ui.affiliate.drawSpecCallout`, `ui.affiliate.drawProofCard`, `ui.affiliate.drawBeforeAfterWipe`, `ui.affiliate.drawMacroLens`, `ui.affiliate.drawSafeCta`).
- `rm.spring`, `rm.beatSpring`, `rm.evalCamChain`, `rm.interpolate`, `rm.interpolateColors` (OKLab), `rm.noise2D`, `rm.evolvePath`, `rm.transitionSeries`, `rm.fx` (`whipPan`, `matchCutZoom`, `irisReveal`, `shutterFlash`, `kineticSplit`).
- `cam2D.follow`, `cam2D.apply`, `cam2D.shake`, `cam2D.setFocus`.
- `dkv.EASE.agencyExpo`, `dkv.art.goldenGrid` (hierarki warna 60-30-10), `dkv.art.drawTactileSubstrate`, `dkv.art.drawEngravedHatch`, `dkv.art.drawInkBleedMask`, `dkv.art.drawChromaticMisregister`, `dkv.art.drawMoireField`, `dkv.art.drawProceduralHeroProduct`, `dkv.type.drawMaskedHeadline`, `dkv.type.drawMuseumPlacard`, `dkv.type.drawVerticalKanjiAxis`, `dkv.motion.shojiAperture`, `dkv.motion.loomWeave`.

### 5.2 API 3D Three.js Studio (`studio3D.*` & `sc.*`)
- `studio3D.createScene({ width: W, height: H, mode: "pbr" | "toon", lightingPreset, bg, fov })`.
- `sc.addStagePedestal(opts)`, `sc.setCamera(pos, target, fov)`, `sc.cameraRig.orbitHero(opts)`, `sc.cam3D.commercialMove`, `sc.cam3D.shotPreset`, `sc.cam3D.attachPovProp`, `sc.projectToScreen`, `sc.worldToScreenRect`, `sc.renderTo(ctx)`, `sc.dispose()`.
- `studio3D.mat.toon(opts)`, `studio3D.tex.*` (`monsteraLeaf`, `sandCaustics`, `wireMesh`), `sc.enableSceneOutlines`, `sc.addEdgeLines`, `sc.addBlobShadow`, `sc.addCutawayBlock`, `sc.weather.setTimeOfDay`.
- `sc.actor.*` (`addChibiHuman`, `addCat`, `addSeaCreature`, `enableAutoLipSync`, `squashStretch`), `sc.kit.*` (`addDeviceMockup`, `addAnimatedBook`, `addChart3D`, `addRoomStage`, `addSoilCrossSection`), `sc.art.addSundialRig`, `sc.art.createCalderMobile`, `sc.art.createKintsugiStage`, `sc.product.addPackaging`, `sc.product.addHeroCutout`.
- `audio.react.vo`, `audio.react.bgm`, `audio.react.beatPump`, `music.bed`, `phys2D.*`, `phys3D.createChain`.

---

## 6. HYBRID ONLINE ASSET SYSTEM v11.0 (`online.*` & `studio3D.online.*`)

WebView beroperasi dalam arsitektur **Zero-Trust Air-Gapped**. Seluruh aset online dideklarasikan di `onlineAssets` dalam `/*<studio-meta>*/` dan di-resolve oleh `PreFlightResolver` ke Vault lokal sebelum Frame 0. Saat Offline Kill-Switch aktif, seluruh fitur v11 beroperasi 100% offline tanpa permintaan jaringan.

- **API 2D (`online.*`)**: `online.photo`, `online.drawPhoto`, `online.font`, `online.fontSpec`, `online.icon`, `online.drawIcon`, `online.lottie`, `online.drawLottie`, `online.isReady`, `online.isOnlineMode`, `online.getFallbacks`.
- **API 3D (`studio3D.online.*` & `sc.online.*`)**: `online.loadHDRI`, `online.setHDRI`, `online.loadPBR`, `online.loadModel`, `online.addModel`.
- **Allowlist Real Remotion TSX (`remotion-native`)**: `'react'`, `'remotion'`, `'@remotion/transitions'`, `'@remotion/shapes'`, `'@remotion/paths'`, `'@remotion/noise'`, `'lucide-react'`, `'three'`, `'@remotion/google-fonts/*'`.

---

## 7. ANTI-CRASH AND DETERMINISTIC AUTHORING RULES & MANDATORY 5-POINT SPATIAL CHECKLIST

### Aturan Anti-Crash & Deterministik
1. **NOL API GHOST**: Gunakan HANYA metode yang tercatat di `runtime-api-contract.json` dan dokumen `SKILL.md` v11.0 ini.
2. **NOL JARINGAN DI KODE RENDER**: Dilarang `fetch()`, `XMLHttpRequest`, `WebSocket`, `importScripts`, atau CDN eksternal.
3. **100% DETERMINISTIK**: Dilarang `Math.random()`, `Date.now()`, `performance.now()`, `setTimeout`, `setInterval`, `requestAnimationFrame`. Gunakan `t`, `frame`, `p`, `rand(i)`, dan `sc.scatter` / `sc.cam`.
4. **ISOLASI PIPELINE 3D -> 2D**: Panggil `sc.renderTo(ctx)` SEBELUM menggambar HUD 2D (`sc.hud.title`, `ui.glassCard`, `ui.captions`).
5. **KEPEMILIKAN RESOURCE**: Selalu panggil `rig.dispose()` / `mesh.userData.dispose()` / `sc.dispose()` untuk resource yang kamu buat sendiri; jangan membuang material pinjaman milik sistem/pool.
6. **PRE-FLIGHT GATE v11**: Ekspor hanya diblokir jika ada kesalahan teknis fatal (`BLOCKED BY ERRORS`: syntax/GLSL/framebuffer/NaN). Peringatan (`READY WITH WARNINGS`, mis. adegan noir gelap atau studio high-key putih >98%) tetap mengizinkan ekspor tanpa memutasi pencahayaan artistik.

### Mandatory 5-Point Spatial Checklist (Wajib Diverifikasi Sebelum Render)
1. **Ground Contact**: Karakter/objek berdiri di bidang lantai nyata (gunakan `rig.lockFootToGround` + `rig.updateContactShadow` atau koordinat pedestal pasti — tidak melayang).
2. **Camera Framing & Target**: Kamera menatap subjek utama di jarak/FOV aman (`sc.cam.applyShot` / `sc.setCamera`), bebas clipping near/far dan bebas NaN.
3. **Lighting & Contrast**: Pencahayaan terkalibrasi (key + rim + ambient) dengan ACES tunggal bila memakai `sc.post.configure({ toneMapping: "aces" })`.
4. **Safe-Zone HUD & Anti-Collision**: Judul & subtitle berada di dalam `sc.hud.getSafeZone` / `ui.safeRect` dan memakai `avoidRects` agar tidak menutupi wajah/produk hero.
5. **Clean Disposal & Offline Parity**: Tidak bergantung CDN dan membersihkan resource sementara setiap frame.

---

## 8. Canonical Golden Examples (100% Offline-Verified pada Engine v11.0)

### Golden Example 1: 2D Editorial Kinetic Motion Graphics (`sc.hud` + `ui.safeRect` + `fx.timeline`)

```js
/*<studio-meta>
{
  "schemaVersion": 100,
  "title": "Golden Example 1 — Editorial Kinetic 2D v11",
  "defaultDurationSeconds": 8,
  "seed": 1101,
  "colorGrade": "none",
  "props": {
    "brand": "ATELIER V11",
    "headline": "CINEMA PRECISION",
    "subtitle": "Deterministik 100% Offline dengan Safe-Zone HUD",
    "accentColor": "#38BDF8"
  },
  "audio": {
    "bgmPreset": "editorial_minimal_pad",
    "bgmVolume": 0.24,
    "cues": [
      { "at": 0.2, "sfx": "silk_swoosh", "gain": 0.72 },
      { "at": 4.0, "sfx": "apple_pay_chime", "gain": 0.65 }
    ]
  }
}
</studio-meta>*/
const safe = ui.safeRect(W, H);
const tl = fx.timeline(t, [
  { id: "intro", dur: 4.0, trans: 0.4 },
  { id: "metric", dur: 4.0 }
]);
const accent = props.accentColor || "#38BDF8";

// 1. Background penuh sejak Frame 0
const bgGrad = ctx.createLinearGradient(0, 0, W, H);
bgGrad.addColorStop(0, "#080D1A");
bgGrad.addColorStop(1, "#13223D");
ctx.fillStyle = bgGrad;
ctx.fillRect(0, 0, W, H);

// 2. Hero visual di tengah layar (sebagai avoidRect agar HUD tidak menabrak)
const enter = rm.spring({ frame, fps, config: "apple" });
const heroW = safe.w * 0.82;
const heroH = 260 * S;
const heroX = safe.cx - heroW * 0.5;
const heroY = safe.cy - heroH * 0.5 + (1 - enter) * 28 * S;

ui.glassCard(ctx, heroX, heroY, heroW, heroH, {
  radius: 28 * S,
  fill: "rgba(255,255,255,0.09)",
  border: "rgba(255,255,255,0.24)"
});

const barP = ease("inOutCubic", clamp(tl.localP * 1.2, 0, 1));
ctx.fillStyle = accent;
ctx.beginPath();
ctx.roundRect(heroX + 32 * S, heroY + heroH * 0.56, (heroW - 64 * S) * (0.2 + 0.8 * barP), 16 * S, 8 * S);
ctx.fill();

ctx.fillStyle = "#E2E8F0";
ctx.font = `700 ${Math.round(28 * S)}px "Plus Jakarta Sans", sans-serif`;
ctx.fillText(String(props.brand || "ATELIER V11") + " • " + tl.id.toUpperCase(), heroX + 32 * S, heroY + 78 * S);

// 3. Safe-Zone Typography v11 dengan collision avoidance terhadap hero card
sc.hud.title(ctx, String(props.headline || "CINEMA PRECISION"), {
  anchor: "top-center",
  legibility: "shadow",
  avoidRects: [{ x: heroX, y: heroY, width: heroW, height: heroH }]
});
sc.hud.subtitle(ctx, String(props.subtitle || "Deterministik 100% Offline dengan Safe-Zone HUD"), {
  anchor: "bottom-center",
  legibility: "scrim",
  avoidRects: [{ x: heroX, y: heroY, width: heroW, height: heroH }]
});
```

### Golden Example 2: 3D Character Narrative (`sc.rig` + `sc.ik` + `sc.scatter` + `sc.mesh` + `sc.cam` + `sc.post`)

```js
/*<studio-meta>
{
  "schemaVersion": 100,
  "title": "Golden Example 2 — 3D Character & Ground IK v11",
  "defaultDurationSeconds": 8,
  "seed": 1102,
  "colorGrade": "none",
  "props": {
    "title": "ANALYTICAL IK STAGE",
    "accentColor": "#38BDF8"
  },
  "audio": {
    "bgmPreset": "editorial_minimal_pad",
    "bgmVolume": 0.22,
    "cues": [
      { "at": 0.25, "sfx": "silk_swoosh", "gain": 0.65 }
    ]
  }
}
</studio-meta>*/
ctx.fillStyle = "#0A101E";
ctx.fillRect(0, 0, W, H);

const sc = studio3D.createScene({
  width: W,
  height: H,
  mode: "pbr",
  lightingPreset: "apple_keynote",
  bg: "#0A101E",
  fov: 40
});

// 1. Lantai & lingkungan scattered deterministik dengan zona eksklusi karakter
const groundY = (x, z) => Math.sin(x * 0.25) * 0.04;
const floorGeo = new THREE.PlaneGeometry(18, 18);
const floorMat = new THREE.MeshStandardMaterial({ color: "#1A2438", roughness: 0.72, metalness: 0.08 });
const floor = new THREE.Mesh(floorGeo, floorMat);
floor.rotation.x = -Math.PI * 0.5;
floor.receiveShadow = true;
sc.scene.add(floor);

const propsDist = sc.scatter.distribute({
  count: 14,
  seed: 1102,
  bounds: { minX: -5, maxX: 5, minZ: -5, maxZ: 5 },
  minSpacing: 0.9,
  y: (x, z) => groundY(x, z) + 0.18,
  exclusions: [{ type: "circle", x: 0, z: 0, radius: 1.5, padding: 0.2 }]
});
const pillarGeo = new THREE.CylinderGeometry(0.14, 0.18, 0.36, 12);
const pillarMat = new THREE.MeshStandardMaterial({ color: "#334155", roughness: 0.5, metalness: 0.2 });
for (const item of propsDist.items) {
  const m = new THREE.Mesh(pillarGeo, pillarMat);
  m.position.set(item.x, item.y, item.z);
  m.scale.setScalar(item.scale);
  m.rotation.y = item.rotationY;
  sc.scene.add(m);
}

// 2. Karakter articulated mannequin + rok prosedural + foot ground lock + hand reach IK
const rig = sc.rig.createMannequin({
  height: 1.72,
  color: "#E2E8F0",
  accentColor: props.accentColor || "#38BDF8"
});
const skirt = sc.mesh.createDrapedSkirt({
  waistRadius: 0.19,
  hemRadius: 0.44,
  height: 0.58,
  pleatCount: 10,
  seed: 1102,
  color: "#1E3A5F"
});
rig.bones.pelvis.add(skirt);

rig.lockFootToGround("left", groundY, frame);
rig.lockFootToGround("right", groundY, frame);
const waveY = 1.25 + Math.sin(t * 2.4) * 0.18;
rig.reachHand("right", [0.48, waveY, 0.42], [0.65, 1.0, -0.35], { clearance: 0.04 });
rig.updateContactShadow(groundY, frame);

// 3. Kamera deterministik + post-processing ACES tunggal + dithering
sc.cam.applyShot(sc.camera, {
  type: "orbit",
  startTime: 0,
  duration: duration || 8,
  target: [0, 0.95, 0],
  radiusStart: 3.8,
  radiusEnd: 3.2,
  startAngle: -0.45,
  endAngle: 0.55,
  height: 1.35,
  fovStart: 42,
  fovEnd: 36
}, t);

sc.post.configure({
  toneMapping: "aces",
  exposure: 1.02,
  dither: true,
  bloom: { enabled: true, threshold: 0.88, strength: 0.32, radius: 1.0 }
});

sc.renderTo(ctx);

// 4. Cleanup resource lokal + HUD Safe-Zone
rig.dispose();
skirt.userData.dispose();
floorGeo.dispose();
floorMat.dispose();
pillarGeo.dispose();
pillarMat.dispose();
sc.dispose();

sc.hud.title(ctx, String(props.title || "ANALYTICAL IK STAGE"), {
  anchor: "top-center",
  legibility: "shadow"
});
```

### Golden Example 3: Hybrid 3D Glass Product Commercial (`sc.fx` + `sc.cam` + `sc.post` + `sc.hud` + SFX)

```js
/*<studio-meta>
{
  "schemaVersion": 100,
  "title": "Golden Example 3 — Crystalline Glass Product Stage v11",
  "defaultDurationSeconds": 8,
  "seed": 1103,
  "colorGrade": "none",
  "props": {
    "productName": "PRISM ELIXIR V11",
    "tagline": "Voronoi Procedural Glass • 100% Offline",
    "accentColor": "#D4AF37"
  },
  "audio": {
    "bgmPreset": "editorial_minimal_pad",
    "bgmVolume": 0.24,
    "cues": [
      { "at": 0.2, "sfx": "silk_swoosh", "gain": 0.7 },
      { "at": 3.2, "sfx": "apple_pay_chime", "gain": 0.68 }
    ]
  }
}
</studio-meta>*/
ctx.fillStyle = "#080B12";
ctx.fillRect(0, 0, W, H);

const sc = studio3D.createScene({
  width: W,
  height: H,
  mode: "pbr",
  lightingPreset: "warm_editorial",
  bg: "#080B12",
  fov: 38
});

const accent = props.accentColor || "#D4AF37";
sc.addStagePedestal({ radius: 1.55, height: 0.36, y: -0.36, rimColor: accent });

const glassMat = sc.fx.createGlassFractureMaterial({
  color: "#B8DCFF",
  edgeColor: "#E8F6FF",
  crackColor: "#FFFFFF",
  seed: 1103,
  cellScale: 7.0,
  crackWidth: 0.042,
  opacity: 0.62
});
const crystalGeo = new THREE.OctahedronGeometry(0.68, 2);
const crystal = new THREE.Mesh(crystalGeo, glassMat);
crystal.position.set(0, 0.78 + Math.sin(t * 1.6) * 0.05, 0);
crystal.rotation.y = ease.inOutSine(p) * Math.PI * 1.8;
sc.scene.add(crystal);

const shaft = sc.fx.createLightShaft({
  color: "#FFE8C2",
  opacity: 0.22,
  length: 4.5,
  topRadius: 0.35,
  bottomRadius: 1.45,
  position: [0.8, 3.4, -0.4],
  rotation: [0, 0, 0.24]
});

sc.cam.applyShot(sc.camera, {
  type: "pushIn",
  startTime: 0,
  duration: duration || 8,
  from: [0.6, 1.35, 4.1],
  to: [-0.35, 1.15, 3.15],
  target: [0, 0.72, 0],
  fovStart: 40,
  fovEnd: 34,
  handheld: { amplitude: 0.015, frequency: 1.4, seed: 1103 }
}, t);

sc.post.configure({
  toneMapping: "aces",
  exposure: 1.05,
  dither: true,
  bloom: { enabled: true, threshold: 0.84, strength: 0.38, radius: 1.1 }
});

sc.renderTo(ctx);

shaft.userData.dispose();
crystalGeo.dispose();
glassMat.dispose();
sc.dispose();

sc.hud.title(ctx, String(props.productName || "PRISM ELIXIR V11"), {
  anchor: "top-center",
  legibility: "shadow"
});
sc.hud.subtitle(ctx, String(props.tagline || "Voronoi Procedural Glass • 100% Offline"), {
  anchor: "bottom-center",
  legibility: "scrim"
});
```

### Golden Example 4: Real Remotion TSX Single-File (`remotion-native`)

```tsx
/*<studio-meta>
{
  "schemaVersion": 100,
  "title": "Golden Example 4 — Remotion TSX Kinetic Card v11",
  "defaultDurationSeconds": 8,
  "seed": 1104,
  "onlineAssets": {
    "fonts": ["Syne"],
    "icons": ["lucide:sparkles"]
  },
  "props": {
    "brand": "STUDIO V11",
    "headline": "REAL REMOTION TSX",
    "accentColor": "#38BDF8"
  },
  "sfxCues": [
    { "atSeconds": 0.2, "cue": "whoosh-cinematic", "intensity": 0.72 }
  ]
}
</studio-meta>*/
import React from 'react';
import { AbsoluteFill, useCurrentFrame, useVideoConfig, spring, interpolate } from 'remotion';
import { loadFont as loadSyne } from '@remotion/google-fonts/Syne';
import { Sparkles } from 'lucide-react';

const { fontFamily: syneFont } = loadSyne();

export default function GoldenRemotionV11(inputProps: Record<string, string>) {
  const frame = useCurrentFrame();
  const { fps } = useVideoConfig();
  const enter = spring({ frame, fps, config: { damping: 16, stiffness: 120 } });
  const translateY = interpolate(enter, [0, 1], [36, 0]);
  const accent = inputProps?.accentColor || '#38BDF8';
  const brand = inputProps?.brand || 'STUDIO V11';
  const headline = inputProps?.headline || 'REAL REMOTION TSX';

  return (
    <AbsoluteFill
      style={{
        background: 'linear-gradient(155deg, #070B14 0%, #101B33 60%, #091122 100%)',
        padding: '210px 140px 340px 76px',
        justifyContent: 'center',
        fontFamily: syneFont,
        color: '#F8FAFC',
      }}
    >
      <div
        style={{
          padding: 44,
          borderRadius: 32,
          background: 'rgba(255,255,255,0.08)',
          border: '1px solid rgba(255,255,255,0.22)',
          transform: `translateY(${translateY}px)`,
          opacity: enter,
        }}
      >
        <div style={{ display: 'flex', alignItems: 'center', gap: 14, color: accent, fontSize: 28, fontWeight: 700 }}>
          <Sparkles size={30} color={accent} />
          <span>{brand}</span>
        </div>
        <div style={{ marginTop: 22, fontSize: 68, fontWeight: 800, lineHeight: 1.08 }}>
          {headline}
        </div>
      </div>
    </AbsoluteFill>
  );
}
```
