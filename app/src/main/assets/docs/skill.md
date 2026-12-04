# CodeToVideo Studio v10.0.0 — Authoritative Engine Skill & API Contract (v10.0)

> **Single Source of Truth**: Dokumen ini adalah spesifikasi resmi satu-satunya untuk **CodeToVideo Studio v10.0.0 (`v10.0`)**. Seluruh kode yang dihasilkan oleh AI Director, Prompt Wizard, atau ditulis manual wajib mematuhi kontrak API terverifikasi di bawah ini.
> **Kompatibilitas Mundur**: Engine v10.0 tetap kompatibel penuh dengan skrip lama (`schemaVersion: 1..100` dari era v1.0 hingga v9.0), namun seluruh kode baru wajib menargetkan **`schemaVersion: 100`** dan spesifikasi **v10.0**.

---

## 1. Mode Runtime OmniRouter (6 Mode Deterministik)

Engine secara otomatis mendeteksi mode skrip dan menjalankannya secara deterministik (scrub-safe pada Frame `0` hingga `totalFrames - 1`) di dalam WebView Zero-Trust Air-Gapped:

| Mode Runtime | Deteksi Otomatis | Deskripsi |
|---|---|---|
| `studio-v6` | Default JavaScript 2D/3D Studio | Canvas 2D + Three.js r149 WebGL2 + DKV Fine-Art + Motion `rm.*` + Physics + Hybrid Online Assets. |
| `remotion-native` | `import ... from 'remotion'` atau JSX/TSX | Single-file React 18 + Sucrase + `remotion_shim.js` pada kanvas logis kanonik 1080p (`1080x1920`, `1920x1080`, `1080x1080`). |
| `html-sandbox` | `<!DOCTYPE html>` atau root HTML/SVG | HTML/CSS/SVG/Tailwind lokal dengan penskalaan logis 1080p dan virtualisasi waktu. |
| `web-creative` | Vanilla Three.js / GSAP / Canvas mandiri | Kreatif web deterministik tanpa panggilan jaringan. |
| `p5-native` | `function setup()` / `function draw()` | p5.js lokal dengan waktu tervirtualisasi per frame. |
| `glsl-shader` | `void mainImage(out vec4, in vec2)` | Shadertoy WebGL2 fragment shader deterministik. |

---

## 2. Kontrak Metadata Wajib (`/*<studio-meta>*/`)

Letakkan blok `/*<studio-meta> ... </studio-meta>*/` di bagian paling atas skrip. Format JSON harus valid, menggunakan **`"schemaVersion": 100`**, serta mendukung Dual-Format `props` (Array objek maupun Shorthand Object) dan Dual-Format `audio.cues` / `sfxCues`.

### Contoh Skema Lengkap `/*<studio-meta>*/` + `onlineAssets`

```javascript
/*<studio-meta>
{
  "schemaVersion": 100,
  "title": "Atelier Chronometer — Hybrid Studio v10",
  "defaultDurationSeconds": 12,
  "seed": 1001,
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

Setiap frame menjalankan fungsi skrip dengan variabel global berikut tersedia langsung di lexical scope:

- **Konteks Kanvas & Waktu**: `ctx`, `W`, `H`, `S` (`Math.min(W, H) / 1080`), `t` (detik), `p` (progres `0..1`), `frame`, `fps`, `duration`, `totalFrames`, `props`, `assets`, `meta`.
- **Matematika Deterministik**: `clamp(v, min, max)`, `Math.clamp(v, min, max)`, `lerp(a, b, x)`, `mapRange(v, inMin, inMax, outMin, outMax, doClamp)`, `smoothstep(edge0, edge1, x)`, `degToRad(deg)`, `radToDeg(rad)`, `rand()` (seeded PRNG — **DILARANG** `Math.random()`).
- **Dual-Mode `ease` (Callable + Property Map)**:
  - Bisa dipanggil sebagai fungsi: `ease("inOutCubic", x)` atau `ease("outExpo", x)`.
  - Bisa dipanggil sebagai metode langsung: `ease.inOutCubic(x)`, `ease.outCubic(x)`, `ease.inCubic(x)`, `ease.outExpo(x)`, `ease.inOutExpo(x)`, `ease.outQuad(x)`, `ease.inQuad(x)`, `ease.inOutQuad(x)`, `ease.inSine(x)`, `ease.outSine(x)`, `ease.inOutSine(x)`, `ease.inQuart(x)`, `ease.outQuart(x)`, `ease.inOutQuart(x)`, `ease.inQuint(x)`, `ease.outQuint(x)`, `ease.inOutQuint(x)`, `ease.inBack(x)`, `ease.outBack(x)`, `ease.inOutBack(x)`, `ease.outElastic(x)`, `ease.outBounce(x)`, `ease.linear(x)`.
- **Polifil Canvas**: `ctx.roundRect(x, y, w, h, radii)` dijamin tersedia di semua versi WebView Android.
- **Font Lokal Bawaan (100% Offline)**: `'Plus Jakarta Sans'`, `'Inter'`, `'Playfair Display'`, `'Instrument Serif'`, `'JetBrains Mono'`.

---

## 4. API 2D, Safe-Zone, Liquid Glass HUD, Motion (`rm`), Kamera (`cam2D`) & DKV Fine-Art

### 4.1 Safe-Zone, Tipografi & Liquid Glass (`ui.*`)
- `ui.safeRect(W, H)` -> `{ x, y, w, h, left, top, right, bottom, cx, cy, ratio }`. Wajib digunakan agar teks tidak tertutup antarmuka TikTok/Reels/Shorts.
- `ui.glassCard(ctx, x, y, w, h, opts)` -> Kartu kaca Liquid Glass berlapis dengan specular rim (`radius`, `fill`, `border`, `highlight`, `shadow`, `alpha`).
- `ui.drawDisplayText(ctx, text, x, y, maxW, opts)`, `ui.drawCallout(ctx, opts)`.
- `ui.captions(ctx, cues, t, { preset: "pill_highlight" | "toon_stroke" | "editorial_glass", accent })`.
- **HUD Komik & Data (`ui.comic.*`)**: `ui.comic.drawBadgeHeader`, `ui.comic.drawFloatingAlert`, `ui.comic.drawDocumentCard`, `ui.comic.drawCrosshairHud`, `ui.comic.drawComparisonMeter`, `ui.comic.drawStamp`, `ui.comic.drawReplayBadge`, `ui.comic.drawSpeechBubble`, `ui.comic.drawNameTag`.
- **Commercial & Affiliate Kit (`ui.affiliate.*`)**: `ui.affiliate.drawSpecCallout`, `ui.affiliate.drawProofCard`, `ui.affiliate.drawBeforeAfterWipe`, `ui.affiliate.drawMacroLens`, `ui.affiliate.drawSafeCta`.

### 4.2 Motion Graphics, Transisi & Kamera 2D (`rm.*`, `cam2D.*`, `fx.*`)
- `rm.spring({ frame, fps, config })`, `rm.beatSpring(frame, opts)`, `rm.interpolate(v, inputRange, outputRange, opts)`, `rm.interpolateColors(v, inputRange, outputColors)` (OKLab), `rm.noise2D(seed, x, y)`, `rm.evolvePath(progress, path)`.
- `rm.transitionSeries(scenes)` dan `rm.fx`: `whipPan`, `matchCutZoom`, `irisReveal`, `shutterFlash`, `kineticSplit`, plus `fade`, `slide`, `wipe`, `iris`, `clockWipe`, `zoomBlur`, `filmBurn`, `lightLeak`.
- `rm.evalCamChain(stops, t)`, `rm.drawKineticRow(ctx, opts)`, `rm.drawTile(ctx, opts)`, `rm.drawWaveform(ctx, opts)`.
- `cam2D.follow(x, y, zoom, smooth)`, `cam2D.apply(ctx, state)`, `cam2D.shake(amp, freq)`.
- `fx.grade`, `fx.glass`, `fx.swarm`, `fx.cinema.drawPhotoParallax`.

### 4.3 Fine-Art DKV Masterpiece (`dkv.*`) — Aturan Warna 60-30-10 & WCAG >= 4.5:1
- **Kurva Gerak**: `dkv.EASE.agencyExpo(x)`.
- **Fine-Art & Printmaking (`dkv.art.*`)**: `dkv.art.goldenGrid(W, H, opts)` (mengembalikan `phiX`, `phiY`, `phiLeftX`, `phiRightX`, `phiBottomY`, `marginX`, `marginY`), `dkv.art.drawTactileSubstrate`, `dkv.art.drawEngravedHatch`, `dkv.art.drawInkBleedMask`, `dkv.art.drawChromaticMisregister`, `dkv.art.drawMoireField`, `dkv.art.drawProceduralHeroProduct`.
- **Editorial Typography & Motion (`dkv.type.*`, `dkv.motion.*`)**: `dkv.type.drawMaskedHeadline`, `dkv.type.drawMuseumPlacard`, `dkv.type.drawVerticalKanjiAxis`, `dkv.motion.shojiAperture`, `dkv.motion.loomWeave`.

---

## 5. API 3D Three.js Studio (`studio3D.*` & `sc.*`)

Buat scene deterministik dengan `const sc = studio3D.createScene({ width: W, height: H, mode: "pbr" | "toon", lightingPreset: "apple_keynote" | "warm_editorial" | "golden_hour" | "toon_day", bg: "#0B0F19", fov: 38 })`. Selalu panggil `sc.renderTo(ctx)` **sebelum** menggambar HUD 2D, dan `sc.dispose()` bila selesai atau berganti scene besar.

- **Stage, Kamera & Lifecycle (Terverifikasi v10.0)**:
  - `sc.addStagePedestal({ radius, height, y, color, roughness, metalness, rimColor, material, segments })` -> Mengembalikan `{ group, topMesh, bodyMesh, rimMesh, topY }`.
  - `sc.setCamera(pos, target, fov)` -> Mengatur posisi kamera `[x,y,z]` atau `{x,y,z}`, `lookAt`, dan opsional `fov` dalam satu panggilan.
  - `sc.cameraRig.orbitHero({ angle, radius, height, targetY, target, fov, progress, turns, sway })` -> Orbit kamera sinematik halus mengelilingi objek hero.
  - `sc.cam3D.commercialMove(preset, p)`, `sc.cam3D.shotPreset(name, opts)`, `sc.cam3D.setFocus(target)`, `sc.projectToScreen(vec3)`, `sc.worldToScreenRect(obj)`.
  - `sc.dispose()` -> Membebaskan sumber daya scene sementara secara aman tanpa merusak renderer WebGL global.
- **Material, Outlines & Pencahayaan**:
  - `studio3D.mat.toon(opts)` / `mat.toon`, `sc.enableSceneOutlines(opts)`, `sc.addEdgeLines(mesh, opts)`, `sc.addBlobShadow(opts)`, `sc.weather.setTimeOfDay(hour)`.
- **Sculptural Art, Kemasan Produk & Props Cerdas**:
  - `sc.art.addSundialRig(opts)`, `sc.art.createCalderMobile(items, opts)`, `sc.art.createKintsugiStage(opts)`.
  - `sc.product.addPackaging(type, opts)` -> Mengembalikan `THREE.Group` langsung (properti `.rotation`, `.position`, `.scale`, serta `.root` dan `.isCustomAsset` tersedia).
  - `sc.product.addHeroCutout(alias, opts)` -> Mengembalikan `THREE.Group` langsung dengan fallback prosedural bila foto belum diunggah.
  - `sc.actor.addChibiHuman`, `sc.actor.addCat`, `sc.actor.addSeaCreature`, `sc.actor.attachPovProp`, `sc.enableAutoLipSync`.
  - `sc.kit.addCutawayBlock`, `sc.kit.addDeviceMockup`, `sc.kit.addAnimatedBook`, `sc.kit.addChart3D`, `sc.kit.addRoomStage`, `sc.kit.addSoilCrossSection`, `studio3D.tex.monsteraLeaf`, `studio3D.tex.sandCaustics`, `studio3D.geo.wireMesh`.
- **Audio Reaktif & Fisika Deterministik**:
  - `audio.react.vo(frame)`, `audio.react.bgm(frame)`, `beatPump` (helper reaktif bass via `audio.react.bgm`), `music.bed`.
  - `phys2D.bounceY`, `phys2D.pendulum`, `phys3D.createChain`, `phys3D.squashStretch`, `phys3D.followSpring`.

---

## 6. HYBRID ONLINE ASSET SYSTEM v10.0 (`online.*` & `studio3D.online.*`)

WebView beroperasi dalam arsitektur **Zero-Trust Air-Gapped**. Skrip **TIDAK PERNAH** memanggil jaringan secara langsung; seluruh aset online dideklarasikan di `onlineAssets` dalam `/*<studio-meta>*/` dan diunduh terlebih dahulu oleh `PreFlightResolver` ke Vault lokal sebelum Frame 0.

### 6.1 API 2D, Foto, Font, Ikon & Lottie (`online.*`)
- `online.photo(ctx, alias, x, y, w, h, opts)` atau `online.photo(alias)` (mengembalikan URL Vault di mode TSX).
- `online.drawPhoto(ctx, alias, x, y, w, h, opts)`.
- `online.font(family, fallback)` -> Mengembalikan nama font siap pakai (otomatis fallback ke font lokal saat Offline).
- `online.fontSpec(sizePx, family, weight, style)` atau `online.fontSpec(family, weight, sizePx, fallback)` -> Mengembalikan CSS font string valid untuk `ctx.font`.
- `online.icon(ctx, iconId, x, y, size, opts)` & `online.drawIcon(ctx, iconId, x, y, size, opts)`.
- `online.lottie(ctx, alias, x, y, w, h, progress, opts)` & `online.drawLottie(ctx, alias, x, y, w, h, progress, opts)`.
- `online.isReady(kind, id)`, `online.isOnlineMode()`, `online.getFallbacks()`.

### 6.2 API 3D Poly Haven (`studio3D.online.*` & `sc.online.*`)
- `studio3D.online.loadHDRI(scene, id, opts)` / `sc.online.loadHDRI(id, opts)` & `studio3D.online.setHDRI(scene, id, opts)` / `sc.online.setHDRI(id, opts)` -> Memasang PMREM HDRI CC0 dengan kalibrasi pipeline eksposur tunggal dan fallback rig studio prosedural saat Offline.
- `studio3D.online.loadPBR(id, opts)` / `sc.online.loadPBR(id, opts)` -> Mengembalikan `THREE.MeshStandardMaterial` dengan tekstur PBR Vault atau tekstur prosedural saat Offline.
- `studio3D.online.loadModel(scene, alias, opts)` / `sc.online.loadModel(alias, opts)` & `studio3D.online.addModel(scene, alias, opts)` / `sc.online.addModel(alias, opts)` -> Memuat GLB/GLTF dari Vault lokal dengan fallback geometri 3D terkurasi saat Offline.

### 6.3 Allowlist Modul Real Remotion TSX (`remotion-native`)
1. `'react'`: `useState`, `useEffect`, `useMemo`, `useRef`, `useCallback`.
2. `'remotion'`: `AbsoluteFill`, `Sequence`, `Series`, `Loop`, `Freeze`, `useCurrentFrame`, `useVideoConfig`, `spring`, `measureSpring`, `interpolate`, `interpolateColors`, `Easing`, `random`, `staticFile`, `Img`, `Video`, `Audio`, `Composition`, `registerRoot`.
3. `'@remotion/transitions'` (+ `/fade`, `/slide`, `/wipe`, `/flip`, `/clock-wipe`): `TransitionSeries`, `linearTiming`, `springTiming`, `fade`, `slide`, `wipe`, `flip`, `clockWipe`.
4. `'@remotion/shapes'`, `'@remotion/paths'` (`evolvePath`, `getLength`, `getPointAtLength`, `getTangentAtLength`, `interpolatePath`), `'@remotion/noise'` (`noise2D`, `noise3D`, `noise4D`).
5. `'lucide-react'` (70+ ikon SVG tajam), `'three'`, dan `'@remotion/google-fonts/*'` (mis. `@remotion/google-fonts/Syne`).

---

## 7. ANTI-CRASH RULES FOR AI CODE GENERATORS

1. **NOL API GHOST**: Gunakan HANYA metode yang tertulis pada dokumen `v10.0` ini. Jangan pernah mengarang metode yang tidak ada pada `sc.*`, `studio3D.*`, `rm.*`, `ui.*`, `dkv.*`, atau `online.*`.
2. **NOL PANGGILAN JARINGAN & URL EKSTERNAL**: Dilarang keras memakai `fetch()`, `XMLHttpRequest`, `WebSocket`, `importScripts`, atau menulis tautan web eksternal di dalam kode render.
3. **100% DETERMINISTIK & SCRUB-SAFE**: Dilarang menggunakan `Math.random()`, `Date.now()`, `performance.now()`, `setTimeout`, `setInterval`, atau `requestAnimationFrame`. Semua posisi/animasi wajib merupakan fungsi murni dari `frame`, `t`, atau `p`.
4. **FAIL-SOFT OFFLINE FALLBACK WAJIB**: Setiap penggunaan `online.*` atau `sc.online.*` wajib tetap merender visual penuh dan tajam meskipun `online.isOnlineMode()` bernilai `false` (0 byte jaringan).
5. **ANTI LAYAR HITAM PADA FRAME 0**: Gambar latar penuh sejak Frame `0` (`ctx.fillRect(0, 0, W, H)`, `dkv.art.drawTactileSubstrate`, atau `<AbsoluteFill style={{ background }}>`). Jangan mulai video dengan layar hitam pekat pada `frame === 0`.
6. **GUARD NULL & SAFE-ZONE**: Selalu gunakan `const safe = ui.safeRect(W, H)` untuk seluruh judul, kartu data, dan CTA; pastikan objek `props` selalu memiliki fallback default (`props.headline || "..."`).
7. **KOREOGRAFI 4 BABAK BERKELANJUTAN**: Pastikan animasi terus bergerak elegan sepanjang durasi penuh dan tidak pernah membeku diam di tengah video.

---

## 8. Canonical Golden Examples (Teruji Eksekusi Engine v10.0)

### Golden Example 1: 2D Canvas Studio JS (`studio-v6`)

```js
/*<studio-meta>
{
  "schemaVersion": 100,
  "title": "Golden Example 1 — Swiss Liquid Glass 2D",
  "defaultDurationSeconds": 8,
  "seed": 101,
  "colorGrade": "apple_clean",
  "props": {
    "brand": "ATELIER V10",
    "headline": "PRESISI VISUAL",
    "accentColor": "#38BDF8"
  },
  "audio": {
    "bgmPreset": "editorial_minimal_pad",
    "bgmVolume": 0.24,
    "cues": [
      { "at": 0.2, "sfx": "silk_swoosh", "gain": 0.7 }
    ]
  }
}
</studio-meta>*/
const safe = ui.safeRect(W, H);
const grid = dkv.art.goldenGrid(W, H, { drawGuides: false });
const accent = props.accentColor || "#38BDF8";

const bgGrad = ctx.createLinearGradient(0, 0, W, H);
bgGrad.addColorStop(0, "#090E1A");
bgGrad.addColorStop(1, "#121D33");
ctx.fillStyle = bgGrad;
ctx.fillRect(0, 0, W, H);

const enter = rm.spring({ frame, fps, config: "apple" });
const sweep = ease("inOutCubic", clamp(p * 1.35, 0, 1));

ui.glassCard(ctx, safe.x, safe.y + 80 * S, safe.w, 340 * S, {
  radius: 28 * S,
  fill: "rgba(255,255,255,0.08)",
  border: "rgba(255,255,255,0.22)"
});

ctx.fillStyle = accent;
ctx.font = `700 ${Math.round(24 * S)}px "Plus Jakarta Sans", sans-serif`;
ctx.fillText(String(props.brand || "ATELIER V10"), safe.x + 36 * S, safe.y + 150 * S);

ctx.fillStyle = "#F8FAFC";
ctx.font = `800 ${Math.round(64 * S)}px "Plus Jakarta Sans", sans-serif`;
ctx.fillText(
  String(props.headline || "PRESISI VISUAL"),
  safe.x + 36 * S,
  safe.y + 240 * S + (1 - enter) * 24 * S
);

ctx.fillStyle = accent;
ctx.beginPath();
ctx.roundRect(safe.x + 36 * S, safe.y + 310 * S, (safe.w - 72 * S) * (0.25 + 0.75 * sweep), 12 * S, 6 * S);
ctx.fill();
```

### Golden Example 2: 3D Three.js Product Studio (`studio-v6` + Hybrid Online/Offline Fallback)

```js
/*<studio-meta>
{
  "schemaVersion": 100,
  "title": "Golden Example 2 — Hybrid 3D Pedestal Studio",
  "defaultDurationSeconds": 10,
  "seed": 202,
  "colorGrade": "apple_clean",
  "onlineAssets": {
    "hdri": "studio_small_09",
    "pbr": [{ "id": "marble_01", "resolution": "1k" }],
    "fonts": [{ "family": "Cinzel", "weights": [700] }]
  },
  "props": {
    "productName": "CHRONO NO. 10",
    "accentColor": "#D4AF37"
  },
  "audio": {
    "bgmPreset": "editorial_minimal_pad",
    "bgmVolume": 0.22,
    "cues": [
      { "at": 0.3, "sfx": "apple_pay_chime", "gain": 0.65 }
    ]
  }
}
</studio-meta>*/
const safe = ui.safeRect(W, H);
const accent = props.accentColor || "#D4AF37";

ctx.fillStyle = "#0B0D14";
ctx.fillRect(0, 0, W, H);

const sc = studio3D.createScene({
  width: W,
  height: H,
  mode: "pbr",
  lightingPreset: "warm_editorial",
  bg: "#0B0D14",
  fov: 38
});

sc.online.setHDRI("studio_small_09", { intensity: 1.2, fallbackPreset: "warm_editorial" });
const plinthMat = sc.online.loadPBR("marble_01", { repeat: 2, metalness: 0.08, roughness: 0.28 });

sc.addStagePedestal({
  radius: 1.65,
  height: 0.42,
  y: -1.1,
  material: plinthMat,
  rimColor: accent
});

const hero = sc.product.addPackaging("bottle", {
  y: -0.25,
  scale: 1.0,
  color: "#1B2230",
  capColor: accent
});
hero.rotation.y = ease.inOutSine(p) * Math.PI * 1.5;

sc.cameraRig.orbitHero({
  progress: p,
  radius: 4.3,
  height: 0.85,
  targetY: -0.2,
  turns: 0.35
});
sc.renderTo(ctx);
sc.dispose();

ui.glassCard(ctx, safe.x, safe.bottom - 190 * S, safe.w, 150 * S, { radius: 24 * S });
ctx.fillStyle = "#F8FAFC";
ctx.font = online.fontSpec("Cinzel", 700, 42 * S, "Playfair Display");
ctx.fillText(String(props.productName || "CHRONO NO. 10"), safe.x + 32 * S, safe.bottom - 102 * S);
```

### Golden Example 3: Real Remotion TSX Single-File (`remotion-native`)

```tsx
/*<studio-meta>
{
  "schemaVersion": 100,
  "title": "Golden Example 3 — Remotion TSX Kinetic Card",
  "defaultDurationSeconds": 8,
  "seed": 303,
  "onlineAssets": {
    "fonts": ["Syne"],
    "icons": ["lucide:sparkles"]
  },
  "props": {
    "brand": "STUDIO V10",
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

export default function GoldenRemotionV10(inputProps: Record<string, string>) {
  const frame = useCurrentFrame();
  const { fps } = useVideoConfig();
  const enter = spring({ frame, fps, config: { damping: 16, stiffness: 120 } });
  const translateY = interpolate(enter, [0, 1], [36, 0]);
  const accent = inputProps?.accentColor || '#38BDF8';
  const brand = inputProps?.brand || 'STUDIO V10';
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
