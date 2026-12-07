# CodeToVideo Studio v11.5.0 — Master Cinematographer Skill & API Contract (v11.5)

> **Identitas Engine**: **CodeToVideo Studio v11.5.0 (`v11.5` — Studio Masterpiece Edition)** adalah engine video programatik kelas Remotion untuk komposisi **2D Canvas, 3D Three.js r149/WebGL2, GLSL Shader, p5.js, HTML/SVG, dan Single-File Remotion TSX** yang 100% deterministik, bebas `Math.random()` / `Date.now()`, dan 100% **Offline-First** (dengan dukungan opsional Hybrid Online Vault).
> **Filosofi Kebebasan Kreatif**: Seluruh helper `sc.*` (`sc.light`, `sc.anim`, `sc.ik`, `sc.rig`, `sc.scatter`, `sc.mesh`, `sc.fx`, `sc.cam`, `sc.post`, `sc.hud`) adalah **kekuatan tambahan opsional (*optional superpowers*), BUKAN kandang**. Kamu bebas menulis 2D murni, 3D custom Three.js mentah, atau memadukan ekosistem `v10.0`–`v11.5` secara bebas.
> **Single Source of Truth**: Seluruh kontrak API di dokumen ini disinkronkan 1:1 dengan **`runtime-api-contract.json` (`11.5.0`)** serta kompatibel mundur penuh dengan skrip **`v10.0` (`10.0`)** dan **`v11.0`** (`schemaVersion: 1..115`).

---

## 1. Manifesto Anti-Generik & Tata Bahasa Sinematografi (Film Grammar)

DILARANG KERAS menghasilkan visual AI murahan/generik:
1. **Dilarang pencahayaan putih datar (*flat unmotivated white light*)**: Selalu gunakan rig 3-titik termotivasi + IBL prosedural lewat `sc.light.applyPreset(scene, renderer, presetName, opts)` dan finishing optik terkalibrasi via `sc.post.configure(...)`.
2. **Dilarang gerak linear robotik**: Ganti interpolasi kaku dengan `sc.anim.spring(t, delay, opts)`, `sc.anim.ease('expoOut' | 'anticipation' | 'cinematicDrift', p)`, `sc.anim.waveChain(...)`, serta napas hidup `rig.applyIdleBreath(t, intensity)` dan lirikan natural `rig.lookAtTarget(targetVec3, weight)`.
3. **Dilarang komposisi statis mati-tengah (*dead-center static framing*)**: Terapkan **Kedalaman Spasial 3-Lapis**:
   - *Foreground Framing*: vignette halus, siluet daun/bingkai kaca Liquid Glass (`sc.hud.glassCard`), atau partikel bokeh tipis.
   - *Midground Subject*: produk 3D/2D atau karakter artikulasi pada sepertiga komposisi (*Rule of Thirds*).
   - *Atmospheric Background*: kabut kedalaman `FogExp2`, cahaya IBL prosedural, atau `sc.fx.createLightShaft`.
4. **Dilarang kotak hitam solid kaku atau tipografi bertabrakan**: Gunakan `sc.hud.squircle`, `sc.hud.glassCard`, `sc.hud.maskedText`, `sc.hud.title` / `sc.hud.subtitle` dengan `avoidRects` dan `sc.hud.getSafeZone(aspectRatio, W, H)`.
5. **Penceritaan Audio Disengaja (*Intentional Foley & SFX Sync*)**: Sinkronkan tepat ke momen dampak visual dan *whip-pan* menggunakan katalog 317 Foley/SFX studio (`audio.cues` / `sfxCues`).

### 6 Mode Runtime OmniRouter (Deterministik & Scrub-Safe Frame `0..totalFrames-1`)

| Mode Runtime | Deteksi Otomatis | Deskripsi |
|---|---|---|
| `studio-v6` | Default JavaScript 2D/3D Studio | Canvas 2D + Three.js r149 WebGL2 + Cinema Masterpiece v11.5 (`sc.*`) + DKV Fine-Art + Motion `rm.*` + Physics + Hybrid Online Assets. |
| `remotion-native` | `import ... from 'remotion'` atau JSX/TSX | Single-file React 18 + Sucrase + `remotion_shim.js` pada kanvas logis kanonik 1080p (`1080x1920`, `1920x1080`, `1080x1080`). |
| `html-sandbox` | `<!DOCTYPE html>` atau root HTML/SVG | HTML/CSS/SVG/Tailwind lokal dengan penskalaan logis 1080p dan virtualisasi waktu. |
| `web-creative` | Vanilla Three.js / GSAP / Canvas mandiri | Kreatif web deterministik tanpa panggilan jaringan. |
| `p5-native` | `function setup()` / `function draw()` | p5.js lokal dengan waktu tervirtualisasi per frame. |
| `glsl-shader` | `void mainImage(out vec4, in vec2)` | Shadertoy WebGL2 fragment shader dengan validator statis scope-aware & exact line-mapping. |

---

## 2. Kontrak Metadata Wajib (`/*<studio-meta>*/`)

Letakkan blok `/*<studio-meta> ... </studio-meta>*/` di paling atas skrip. JSON wajib valid, menggunakan **`"schemaVersion": 100`** (kompatibel penuh `v10.0`–`v11.5`), mendukung Dual-Format `props`, `scenes`, `criticalFrames`, `onlineAssets`, serta Dual-Format `audio.cues` / `sfxCues`.

```javascript
/*<studio-meta>
{
  "schemaVersion": 100,
  "title": "Atelier Chronometer — Studio Masterpiece v11.5",
  "defaultDurationSeconds": 12,
  "seed": 1150,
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

- **Konteks Kanvas & Waktu**: `ctx`, `W`, `H`, `S` (`Math.min(W, H) / 1080`), `t` (detik), `p` (progres `0..1`), `frame`, `fps`, `duration`, `totalFrames`, `props`, `assets`, `meta`, dan **`sc`** (top-level controller v11.5 di skrip 2D; dapat di-shadow oleh `const sc = studio3D.createScene(...)` di skrip 3D).
- **Matematika Deterministik**: `clamp(v, min, max)`, `Math.clamp(v, min, max)`, `lerp(a, b, x)`, `mapRange(v, inMin, inMax, outMin, outMax, doClamp)`, `smoothstep(edge0, edge1, x)`, `degToRad(deg)`, `radToDeg(rad)`, `rand(index)`.
- **Timeline Multi-Adegan (`fx.timeline`)**: `fx.timeline(t, [{ id, dur, trans }])` -> `{ id, index, localT, localP, dur, isTransition, transU, fromId, toId, scenes, active(id), at(id) }`.
- **Dual-Mode `ease` (Callable + Property Map)**: `ease("inOutCubic", x)` atau `ease.inOutCubic(x)`, `ease.outCubic(x)`, `ease.outExpo(x)`, `ease.inOutExpo(x)`, `ease.inOutSine(x)`, `ease.outBack(x)`, `ease.outElastic(x)`, `ease.outBounce(x)`, `ease.linear(x)`.
- **Font Lokal Bawaan (100% Offline)**: `'Plus Jakarta Sans'`, `'Inter'`, `'Playfair Display'`, `'Instrument Serif'`, `'JetBrains Mono'`.

---

## 4. Kontrak API Terverifikasi 1:1 (`v11.0` + `v11.5` `sc.*` — 100% Offline-First)

Semua 10 modul di bawah ini tersedia di **top-level `sc`** maupun pada **instance `const sc = studio3D.createScene(...)`** tanpa merusak kontrak v10:

### 4.1 `sc.light` — Pencahayaan Sinema & Studio IBL Offline (v11.5)
- `sc.light.applyPreset(scene, renderer, presetName, opts)` (juga mendukung `sc.light.applyPreset(presetName, opts)` saat dipanggil dari instance `studio3D.createScene()`):
  - **6 Preset Terkalibrasi 100% Offline**: `'goldenHour'`, `'midnightNoir'`, `'keynoteStudio'`, `'botanicalSunbeam'`, `'warmEditorial'`, `'overcastFilm'`.
  - Membangun rig 3-titik (`key`, `fill`, `rim`), map refleksi PMREM prosedural deterministik (nol HDRI eksternal), `FogExp2` atmosferik, dan tuning bayangan (`shadowBias: -0.0004`, `shadowNormalBias: 0.025`, `shadowRadius: 2.5`) serta batas anti-overexposure.
  - Mengembalikan `{ preset, group, lights: { key, fill, rim }, envMap, fog, exposure, envIntensity, shadowConfig, dispose(), isDisposed() }`.
- `sc.light.listPresets()` -> `['goldenHour', 'midnightNoir', 'keynoteStudio', 'botanicalSunbeam', 'warmEditorial', 'overcastFilm']`.

### 4.2 `sc.post` v2 — Optik Kamera Fisik & Finishing Film (Opt-In)
- `sc.post.configure(options)` (seluruh fitur default `enabled: false`, aman untuk proyek lama):
  - `toneMapping`: `'none' | 'aces'` (default `'none'`; Narkowicz ACES tunggal tanpa double tone-mapping)
  - `exposure`: angka `(0, 8]` (default `1.0`)
  - `dither`: `boolean` (Bayer 4×4 RGB-only)
  - `bloom`: `boolean | { enabled: false, threshold: 0.85, strength: 0.45, radius: 1.0 }`
  - `dof`: `boolean | { enabled: false, focusDistance: 5.0, aperture: 0.025, maxBlur: 0.012 }` (Optical Depth of Field WebGL2 ringan)
  - `grain`: `boolean | { enabled: false, intensity: 0.035, size: 1.0 }` (Hash deterministik per `(uv, frame)`)
  - `vignette`: `boolean | { enabled: false, offset: 0.95, darkness: 0.42 }`
  - `chromaticAberration`: `boolean | { enabled: false, strength: 0.0018 }`
  - `motionBlur`: `boolean | { enabled: false, samples: 3, shutterAngle: 180 }` (Mode khusus Ekspor MP4: mengevaluasi sub-frame `t_sub = t + (k / samples - 0.5) * (shutterAngle / 360) / fps`; Preview tetap 1x cepat)
- `sc.post.getConfig()` -> snapshot config ter-freeze.
- Warisan v10 tetap utuh: `sc.post.preset(name, postOpts)`, `sc.post.getActive()`.

### 4.3 `sc.anim` & `sc.rig` v2 — Gerak Sekunder & Fisika Karakter Hidup (v11.5)
- `sc.anim.spring(t, delay, { stiffness, damping, mass })`: pegas harmonik teredam analitik murni (default `delay = 0`, `stiffness = 180`, `damping = 18`, `mass = 1.0`).
- `sc.anim.ease(type, p)`: kurva sinema `'expoOut'`, `'quintInOut'`, `'backOut'`, `'anticipation'`, `'cinematicDrift'`.
- `sc.anim.waveChain(index, count, t, opts)`: rambatan *follow-through* / *drag* deterministik untuk kain, pita, daun, atau rambut -> `{ angle, offset, ratio, velocity }`.
- `sc.rig.createMannequin(options)` -> `{ root, joints, bones, dimensions, lockFootToGround, reachHand, stepFoot, updateContactShadow, applyIdleBreath, lookAtTarget, dispose, isDisposed }`:
  - `rig.applyIdleBreath(t, intensity)`: gerak naik-turun dada, relaksasi bahu, dan *micro-sway* deterministik.
  - `rig.lookAtTarget(targetVec3, weight)`: distribusi rotasi leher (35%) + kepala (65%) dengan batas anatomis (`±75°` yaw, `-40°..+35°` pitch).
  - `rig.lockFootToGround(side, groundYOrFn, frame)`, `rig.reachHand(side, targetVec3, poleVec3, opts)`, `rig.stepFoot(side, targetVec3, poleVec3, opts)`, `rig.updateContactShadow(groundYOrFn, frame)`, `rig.dispose()`.

### 4.4 `sc.ik`, `sc.scatter`, `sc.mesh`, `sc.fx`, `sc.cam`
- `sc.ik.solve2Bone(rootPos, targetPos, len1, len2, poleVector, out)` (sumbu tulang kanonik `+Y`), `sc.ik.worldToLocalQuaternion(parentWorldQuat, childWorldQuat, out)`.
- `sc.scatter.distribute({ count, seed, bounds, minDistance, maxAttemptsPerItem, y, scale, rotationY, excludeZones })` -> `{ items, requested, placed, complete }`.
- `sc.mesh.createDrapedSkirt(options)` -> `THREE.Mesh` (`+Y` ke atas, pinggang `y=0`, ujung `-height`, `userData.dispose()`).
- `sc.fx.createGlassFractureMaterial(options)` (`userData.trueSceneRefractionAvailable === false`), `sc.fx.createLightShaft(options)` (`userData.isVolumetricRayMarch === false`).
- `sc.cam.applyShot(camera, shotConfig, t)` (`'orbit' | 'pushIn' | 'crane' | 'pan' | 'static'` + seeded `handheld` + proteksi paralel-up).

### 4.5 `sc.hud` v2 — Native Optical Liquid Glass & Tipografi Kinetik
- `sc.hud.getSafeZone(aspectRatio, width, height)` -> `{ aspectRatio, left, top, right, bottom, width, height, safeWidth, safeHeight, cx, cy, px }`.
- `sc.hud.title(ctx, text, opts)` & `sc.hud.subtitle(ctx, text, opts)` (auto-wrap, `legibility: 'shadow' | 'scrim' | 'none'`, `avoidRects`).
- `sc.hud.squircle(ctx, cx, cy, rx, ry, n)`: path superellipse kontinu sejati (`n = 4.2` default).
- `sc.hud.glassCard(ctx, rect, opts)`: kartu Liquid Glass berlapis (bayangan lembut, isi buram, kilau diagonal `sheenProgress`, highlight kaustik, dan rim kromatik ganda) dengan isolasi `try...finally` -> `{ x, y, width, height, innerRect }`.
- `sc.hud.maskedText(ctx, text, x, y, progress, opts)`: *slide-up* terklip garis dasar editorial dengan opsi `tabularNums: true` dan `clampToSafeZone`.

---

## 5. Ekosistem v10/v4/v3 Terverifikasi (`ui`, `rm`, `cam2D`, `studio3D`, `dkv`, `audio`, `phys`)

- **Safe Zone & Transisi 2D**: `ui.safeRect(W, H, ratio)`, `ui.glassCard(...)`, `cam2D.follow`, `cam2D.apply`, `cam2D.shake`, `rm.spring`, `rm.beatSpring`, `rm.evalCamChain`, `rm.drawKineticRow`, `rm.drawTile`, `rm.drawWaveform`, serta `rm.fx` (`whipPan`, `matchCutZoom`, `irisReveal`, `shutterFlash`, `kineticSplit`) dan `rm.transitionSeries`.
- **3D Toon, PBR, Aktor & Smart Props (`studio3D`)**: `studio3D.createScene`, `mat.toon`, `enableSceneOutlines`, `addEdgeLines`, `addBlobShadow`, `monsteraLeaf`, `sandCaustics`, `wireMesh`, `addCutawayBlock`, `addChibiHuman`, `addCat`, `addSeaCreature`, `projectToScreen`, `worldToScreenRect`, `shotPreset`, `attachPovProp`, `setFocus`, `addStagePedestal`, `setCamera`, `cameraRig.orbitHero`, `sc.dispose()`, `sc.weather.setTimeOfDay`, `sc.kit.addDeviceMockup`, `sc.kit.addAnimatedBook`, `sc.kit.addChart3D`, `sc.kit.addRoomStage`, `sc.kit.addSoilCrossSection`, `sc.cam3D.beatPump`.
- **HUD Komik & Caption (`ui.comic` & `ui.captions`)**: `drawBadgeHeader`, `drawFloatingAlert`, `drawDocumentCard`, `drawCrosshairHud`, `drawComparisonMeter`, `drawStamp`, `drawReplayBadge`, `drawSpeechBubble`, `drawNameTag`, dan `ui.captions(..., { preset: 'toon_stroke' | 'pill_highlight' | 'editorial_glass' })`.
- **DKV Fine-Art & Parallax**: `dkv.art`, `dkv.type`, `dkv.motion`, `ui.affiliate`, `fx.cinema.drawPhotoParallax`.
- **Audio & Fisika**: `audio.react.vo`, `audio.react.bgm`, `enableAutoLipSync`, `sfx.play`, `music.bed`, `phys2D.*`, `phys3D.createChain`, `phys3D.squashStretch`.

---

## 6. HYBRID ONLINE ASSET SYSTEM v11.5 (`online.*` & `studio3D.online.*`) + Fail-Soft Offline Fallback

DILARANG KERAS `fetch()`, `XMLHttpRequest`, `WebSocket`, atau URL eksternal mentah. Deklarasikan aset di `onlineAssets` dalam `/*<studio-meta>*/`:
- **2D & Tipografi**: `online.photo`, `online.drawPhoto`, `online.font`, `online.fontSpec`, `online.icon`, `online.drawIcon`, `online.lottie`, `online.drawLottie`, `online.isReady`, `online.isOnlineMode`, `online.getFallbacks`, serta `@remotion/google-fonts/` di TSX.
- **3D Poly Haven**: `studio3D.online.loadHDRI` / `sc.online.loadHDRI`, `studio3D.online.setHDRI` / `sc.online.setHDRI`, `studio3D.online.loadModel` / `sc.online.loadModel`, `studio3D.online.addModel` / `sc.online.addModel`, `studio3D.online.loadPBR` / `sc.online.loadPBR`.

---

## 7. Checklist QC 5-Titik Anti-Clipping & Diagnostik Pre-Flight

1. **Ground / Stair Lock**: Kunci telapak kaki dengan `rig.lockFootToGround` & panggil `rig.updateContactShadow`.
2. **IK Radial Clearance**: Aktifkan `{ clearance: true }` di `rig.reachHand` agar tangan tidak menembus kepala/dada.
3. **Exclusion Zones `sc.scatter`**: Selalu pasang `excludeZones` di sekitar jalur karakter & panggung hero.
4. **Exposure & Optics Terkalibrasi**: Gunakan `sc.light.applyPreset` + albedo `<= #F2EFE6` + `sc.post.configure({ toneMapping: 'aces', dither: true })`.
5. **Safe-Zone HUD & `avoidRects`**: Semua judul/kartu berada di dalam `sc.hud.getSafeZone(aspectRatio, W, H)` / `ui.safeRect(W, H)` dan menjauhi proyeksi hero 3D.

---

## 8. Canonical Golden Examples

### Golden Example 1: GE-01 Apple Keynote Liquid Glass 2D Ad

```js
/*<studio-meta>
{
  "schemaVersion": 100,
  "title": "GE-01 Apple Keynote Liquid Glass 2D",
  "defaultDurationSeconds": 6,
  "seed": 1151,
  "colorGrade": "none",
  "audio": {
    "bgmPreset": "editorial_minimal_pad",
    "bgmVolume": 0.24,
    "cues": [
      { "at": 0.25, "sfx": "silk_swoosh", "gain": 0.72 },
      { "at": 2.6, "sfx": "whip_pan", "gain": 0.76 },
      { "at": 4.2, "sfx": "apple_pay_chime", "gain": 0.68 }
    ]
  }
}
</studio-meta>*/
const safe = sc.hud.getSafeZone("9:16", W, H).px;
const tl = fx.timeline(t, [
  { id: "intro", dur: 2.8, trans: 0.45 },
  { id: "specs", dur: 3.2, trans: 0 }
]);

// Layer 1: Atmospheric Studio Mesh Backdrop
const bgGrad = ctx.createLinearGradient(0, 0, W, H);
bgGrad.addColorStop(0, "#070B14");
bgGrad.addColorStop(0.5, "#0D1528");
bgGrad.addColorStop(1, "#070A12");
ctx.fillStyle = bgGrad;
ctx.fillRect(0, 0, W, H);

const driftX = W * (0.28 + Math.sin(t * 0.6) * 0.08);
const driftY = H * (0.34 + Math.cos(t * 0.5) * 0.06);
const orb = ctx.createRadialGradient(driftX, driftY, 10, driftX, driftY, W * 0.72);
orb.addColorStop(0, "rgba(56, 189, 248, 0.28)");
orb.addColorStop(0.55, "rgba(99, 102, 241, 0.12)");
orb.addColorStop(1, "rgba(0, 0, 0, 0)");
ctx.fillStyle = orb;
ctx.fillRect(0, 0, W, H);

// Layer 2: Spatial Whip-Pan Camera Transform
const panOffset = tl.isTransition ? -sc.anim.ease("expoOut", tl.transU) * W * 0.12 : 0;
ctx.save();
ctx.translate(panOffset, 0);

// Layer 3: Optical Squircle Liquid Glass Card
const cardSpring = sc.anim.spring(t, 0.15, { stiffness: 190, damping: 19, mass: 1.0 });
const cardW = safe.width * 0.94;
const cardH = Math.round(H * 0.34);
const cardX = safe.cx - cardW * 0.5;
const cardY = safe.cy - cardH * 0.45 + (1 - cardSpring) * 80 * S;

const card = sc.hud.glassCard(ctx, { x: cardX, y: cardY, width: cardW, height: cardH }, {
  light: false,
  squircleN: 4.5,
  sheenProgress: (t * 0.28) % 1,
  caustic: true,
  chromatic: true,
  alpha: clamp(cardSpring, 0, 1)
});

// Decorative inner squircle badge
ctx.save();
sc.hud.squircle(ctx, card.innerRect.x + 56 * S, card.innerRect.y + 42 * S, 42 * S, 24 * S, 4.2);
ctx.fillStyle = "rgba(56, 189, 248, 0.22)";
ctx.fill();
ctx.restore();

// Layer 4: Masked Editorial Kinetic Typography + Tabular Metric
sc.hud.maskedText(ctx, "STUDIO PRO M4", card.innerRect.x + 24 * S, card.innerRect.y + 88 * S, clamp((t - 0.3) / 0.8, 0, 1), {
  fontSize: Math.round(48 * S),
  fontWeight: "800",
  color: "#F8FAFC",
  ease: "expoOut"
});
const metricVal = Math.round(lerp(120, 240, sc.anim.ease("cinematicDrift", clamp((t - 0.5) / 1.4, 0, 1))));
sc.hud.maskedText(ctx, metricVal + " FPS", card.innerRect.x + 24 * S, card.innerRect.y + 158 * S, clamp((t - 0.55) / 0.85, 0, 1), {
  fontSize: Math.round(64 * S),
  fontWeight: "800",
  fontFamily: "'JetBrains Mono', monospace",
  color: "#38BDF8",
  tabularNums: true,
  ease: "backOut"
});
ctx.restore();

sc.hud.title(ctx, "Liquid Glass Optics", {
  anchor: "top-center",
  aspectRatio: "9:16",
  width: W,
  height: H,
  avoidRects: [card],
  fontSize: Math.round(52 * S)
});
```

### Golden Example 2: GE-02 A24-Style Atmospheric 3D Character Short

```js
/*<studio-meta>
{
  "schemaVersion": 100,
  "title": "GE-02 A24 Atmospheric 3D Character",
  "defaultDurationSeconds": 6,
  "seed": 1152,
  "colorGrade": "none",
  "audio": {
    "bgmPreset": "cinematic_emotional_strings",
    "bgmVolume": 0.22,
    "cues": [
      { "at": 0.1, "sfx": "cinema_boom", "gain": 0.55 }
    ]
  }
}
</studio-meta>*/
const sc = studio3D.createScene({ fov: 38, shadows: true, transparent: false });
const lightRig = sc.light.applyPreset(sc.scene, null, "midnightNoir", {
  intensity: 1.08,
  shadowBias: -0.0004,
  shadowNormalBias: 0.025
});

sc.post.configure({
  toneMapping: "aces",
  exposure: 1.05,
  dither: true,
  bloom: { enabled: true, threshold: 0.85, strength: 0.28, radius: 0.9 },
  dof: { enabled: true, focusDistance: 4.8, aperture: 0.02, maxBlur: 0.008 },
  vignette: { enabled: true, offset: 0.95, darkness: 0.36 }
});

// Ground plane + atmospheric shafts
const floorMat = sc.mat.stone({ color: "#1A2230", roughness: 0.88 });
const floorGeo = new sc.THREE.PlaneGeometry(18, 18);
const floor = new sc.THREE.Mesh(floorGeo, floorMat);
floor.rotation.x = -Math.PI * 0.5;
floor.receiveShadow = true;
sc.scene.add(floor);

const shaft = sc.fx.createLightShaft({
  color: "#9AC8F5",
  opacity: 0.22,
  length: 7.5,
  topRadius: 0.4,
  bottomRadius: 2.1,
  position: [-1.4, 5.2, -1.2],
  rotation: [0.15, 0, -0.22]
});

// Living articulated character with breathing, head lookAt, and ground-locked feet
const rig = sc.rig.createMannequin({ height: 1.72, bodyColor: "#C8B8A8", accentColor: "#2C3E55" });
rig.applyIdleBreath(t, 1.15);
rig.lockFootToGround("left", 0, frame);
rig.lockFootToGround("right", 0, frame);
rig.reachHand("right", [0.42, 1.32 + Math.sin(t * 1.4) * 0.08, 0.45], null, { clearance: true });
rig.lookAtTarget([Math.sin(t * 0.8) * 1.6, 1.55, 3.2], 0.85);
rig.updateContactShadow(0, frame);

sc.cam.applyShot(sc.camera, {
  type: "pushIn",
  startTime: 0,
  duration: 6,
  from: [0.9, 1.62, 5.2],
  to: [0.45, 1.52, 3.8],
  target: [0, 1.28, 0],
  ease: "cinematicDrift",
  handheld: { amplitude: 0.015, frequency: 1.1, seed: 1152 }
}, t);

sc.renderTo(ctx);

// Safe-Zone Title & Subtitle strictly AFTER sc.renderTo(ctx)
const heroRect = sc.worldToScreenRect ? sc.worldToScreenRect(rig.root) : null;
sc.hud.title(ctx, "NOCTURNE STUDY", {
  anchor: "top-left",
  aspectRatio: "9:16",
  width: W,
  height: H,
  legibility: "shadow",
  avoidRects: heroRect ? [heroRect] : []
});
sc.hud.subtitle(ctx, "Living Rig • Midnight Noir • ACES + DoF", {
  anchor: "bottom-center",
  aspectRatio: "9:16",
  width: W,
  height: H,
  legibility: "scrim"
});

shaft.userData.dispose();
floorGeo.dispose();
rig.dispose();
lightRig.dispose();
sc.dispose();
```

### Golden Example 3: GE-03 Macro Botanical / Product Commercial Hybrid 3D+2D

```js
/*<studio-meta>
{
  "schemaVersion": 100,
  "title": "GE-03 Macro Botanical Commercial Hybrid",
  "defaultDurationSeconds": 6,
  "seed": 1153,
  "colorGrade": "none",
  "audio": {
    "bgmPreset": "lofi_warm_piano",
    "bgmVolume": 0.25,
    "cues": [
      { "at": 0.3, "sfx": "water_drop", "gain": 0.72 },
      { "at": 2.4, "sfx": "glass_clink", "gain": 0.65 }
    ]
  }
}
</studio-meta>*/
const sc = studio3D.createScene({ fov: 36, shadows: true });
const lightRig = sc.light.applyPreset(sc.scene, null, "botanicalSunbeam", { intensity: 1.05 });
sc.post.configure({
  toneMapping: "aces",
  exposure: 1.0,
  dither: true,
  bloom: { enabled: true, threshold: 0.88, strength: 0.26, radius: 0.8 }
});

sc.addStagePedestal({ radius: 1.4, height: 0.35, preset: "marble", color: "#E6E2D8", rimColor: "#C89B3C" });
const fractureMat = sc.fx.createGlassFractureMaterial({
  color: "#B4E4D0",
  edgeColor: "#E8F8F0",
  seed: 1153,
  opacity: 0.68
});
const prismGeo = new sc.THREE.CylinderGeometry(0.42, 0.46, 1.35, 28);
const prism = new sc.THREE.Mesh(prismGeo, fractureMat);
prism.position.set(0, 1.08 + Math.sin(t * 1.8) * 0.04, 0);
prism.rotation.y = t * 0.45;
sc.scene.add(prism);

// Scatter botanical stones outside pedestal exclusion zone
const scatter = sc.scatter.distribute({
  count: 24,
  seed: 1153,
  bounds: { minX: -4.5, maxX: 4.5, minZ: -4.5, maxZ: 4.5 },
  minDistance: 0.6,
  excludeZones: [{ type: "circle", x: 0, z: 0, radius: 1.8, padding: 0.3 }]
});
const pebbleGeo = new sc.THREE.DodecahedronGeometry(0.14, 0);
const pebbleMat = sc.mat.moss({ color: "#3A6E44" });
for (let i = 0; i < scatter.items.length; i++) {
  const it = scatter.items[i];
  const m = new sc.THREE.Mesh(pebbleGeo, pebbleMat);
  m.position.set(it.x, 0.08, it.z);
  m.scale.setScalar(it.scale);
  m.rotation.y = it.rotationY;
  sc.scene.add(m);
}

sc.cam.applyShot(sc.camera, {
  type: "orbit",
  startTime: 0,
  duration: 6,
  target: [0, 0.95, 0],
  startRadius: 4.6,
  endRadius: 3.8,
  startAngle: -0.4,
  endAngle: 0.45,
  height: 1.35,
  ease: "cinematicDrift"
}, t);

sc.renderTo(ctx);

// Hybrid 2D Liquid Glass Callout Card
const safe = sc.hud.getSafeZone("9:16", W, H).px;
const cardIn = sc.anim.spring(t, 0.25, { stiffness: 175, damping: 18 });
const callout = sc.hud.glassCard(ctx, {
  x: safe.left,
  y: safe.bottom - 185 * S + (1 - cardIn) * 40 * S,
  width: safe.width,
  height: 165 * S
}, { light: false, sheenProgress: (t * 0.35) % 1 });

sc.hud.maskedText(ctx, "BOTANICAL ELIXIR", callout.innerRect.x + 12 * S, callout.innerRect.y + 8 * S, clamp(t / 0.8, 0, 1), {
  fontSize: Math.round(34 * S),
  fontWeight: "800",
  color: "#ECFDF5"
});
sc.hud.maskedText(ctx, "99.4% PURITY", callout.innerRect.x + 12 * S, callout.innerRect.y + 56 * S, clamp((t - 0.3) / 0.8, 0, 1), {
  fontSize: Math.round(28 * S),
  fontWeight: "700",
  fontFamily: "'JetBrains Mono', monospace",
  color: "#6EE7B7",
  tabularNums: true
});

prismGeo.dispose();
fractureMat.dispose();
pebbleGeo.dispose();
lightRig.dispose();
sc.dispose();
```

### Golden Example 4: GE-04 Swiss Archival Kinetic Typography 2D

```js
/*<studio-meta>
{
  "schemaVersion": 100,
  "title": "GE-04 Swiss Archival Kinetic Typography",
  "defaultDurationSeconds": 6,
  "seed": 1154,
  "colorGrade": "none",
  "audio": {
    "bgmPreset": "editorial_minimal_pad",
    "bgmVolume": 0.20,
    "cues": [
      { "at": 0.15, "sfx": "paper_flip", "gain": 0.70 },
      { "at": 2.90, "sfx": "haptic_tick", "gain": 0.62 }
    ]
  }
}
</studio-meta>*/
const safe = sc.hud.getSafeZone("9:16", W, H).px;
const tl = fx.timeline(t, [
  { id: "grid", dur: 3.0, trans: 0.35 },
  { id: "data", dur: 3.0, trans: 0 }
]);

// Archival warm paper substrate (calibrated <= #F2EFE6)
ctx.fillStyle = "#EFECE4";
ctx.fillRect(0, 0, W, H);

// Crisp Swiss editorial hairline grid
ctx.save();
ctx.strokeStyle = "rgba(20, 24, 32, 0.12)";
ctx.lineWidth = Math.max(1, 1.5 * S);
const cols = 4;
for (let i = 0; i <= cols; i++) {
  const gx = safe.left + (safe.width * i) / cols;
  ctx.beginPath();
  ctx.moveTo(gx, safe.top);
  ctx.lineTo(gx, safe.bottom);
  ctx.stroke();
}
ctx.restore();

// Accent Swiss vermilion bar with analytical anticipation ease
const barP = sc.anim.ease("anticipation", clamp(t / 1.1, 0, 1));
ctx.fillStyle = "#D93829";
ctx.fillRect(safe.left, safe.top + 12 * S, safe.width * clamp(barP, 0, 1), 10 * S);

// Kinetic Masked Editorial Headlines
sc.hud.maskedText(ctx, "SWISS ARCHIVE", safe.left, safe.top + 48 * S, clamp(t / 0.75, 0, 1), {
  fontSize: Math.round(62 * S),
  fontWeight: "800",
  color: "#11161F",
  ease: "expoOut"
});
sc.hud.maskedText(ctx, "TYPOGRAPHIC RIGOR", safe.left, safe.top + 128 * S, clamp((t - 0.2) / 0.8, 0, 1), {
  fontSize: Math.round(44 * S),
  fontWeight: "600",
  fontFamily: "'Playfair Display', serif",
  color: "#D93829",
  ease: "quintInOut"
});

// Secondary follow-through wave bars
for (let i = 0; i < 6; i++) {
  const w = sc.anim.waveChain(i, 6, t, { amplitude: 24 * S, frequency: 2.2, phaseLag: 0.4 });
  const bx = safe.left + i * (safe.width / 6) + 8 * S;
  const bh = 90 * S + w.offset;
  ctx.fillStyle = i === 0 ? "#D93829" : "#1D2430";
  ctx.fillRect(bx, safe.cy + 80 * S - bh * 0.5, safe.width / 6 - 16 * S, Math.max(12 * S, bh));
}

// Tabular archival index counter
const idxNum = String(Math.round(lerp(1001, 1150, tl.active("data") ? tl.localP : p * 0.4))).padStart(4, "0");
sc.hud.maskedText(ctx, "INDEX NO. " + idxNum, safe.left, safe.bottom - 76 * S, clamp((t - 0.4) / 0.7, 0, 1), {
  fontSize: Math.round(32 * S),
  fontWeight: "700",
  fontFamily: "'JetBrains Mono', monospace",
  color: "#11161F",
  tabularNums: true
});
```

### Golden Example 5: GE-05 Hybrid Remotion TSX Kinetic Editorial (Single-File TSX)

```tsx
/*<studio-meta>
{
  "schemaVersion": 115,
  "title": "GE-05 Remotion TSX Kinetic Editorial",
  "defaultDurationSeconds": 6,
  "seed": 1155
}
</studio-meta>*/
import React from 'react';
import { AbsoluteFill, useCurrentFrame, useVideoConfig, spring, interpolate } from 'remotion';
import { Sparkles } from 'lucide-react';

export default function MasterpieceTsx() {
  const frame = useCurrentFrame();
  const { fps } = useVideoConfig();
  const enter = spring({ frame, fps, config: { damping: 16, stiffness: 180 } });
  const slideY = interpolate(enter, [0, 1], [60, 0]);
  return (
    <AbsoluteFill style={{ backgroundColor: '#070A12', color: '#F8FAFC', padding: '180px 90px', justifyContent: 'center' }}>
      <div style={{ transform: `translateY(${slideY}px)`, opacity: enter, display: 'flex', alignItems: 'center', gap: 18 }}>
        <Sparkles size={44} color="#38BDF8" />
        <div style={{ fontSize: 64, fontWeight: 800, fontFamily: 'Plus Jakarta Sans, sans-serif' }}>
          STUDIO MASTERPIECE v11.5
        </div>
      </div>
    </AbsoluteFill>
  );
}
```
