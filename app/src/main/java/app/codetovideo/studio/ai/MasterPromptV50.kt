package app.codetovideo.studio.ai

import app.codetovideo.studio.render.SfxCatalog

/**
 * Single source of truth for CodeToVideoStudio v5.0.0 ("Studio Craft"):
 * - 1-Tap Copy Master Prompt v5.0
 * - Visual Prompt Wizard v5.0 feature definitions & generator (zero truncated labels, zero emojis)
 * - Interactive Feature Explorer demos & copyable snippets for Studio Hub
 */
object MasterPromptV50 {

    data class WizardFeature(
        val id: String,
        val label: String,
        val shortDesc: String,
        val promptRule: String
    )

    data class FeatureDemoItem(
        val id: String,
        val category: String,
        val title: String,
        val apiTag: String,
        val purpose: String,
        val snippet: String,
        val demoScript: String
    )

    val WIZARD_FEATURES: List<WizardFeature> = listOf(
        WizardFeature(
            id = "safe_layout",
            label = "Safe-Zone Otomatis",
            shortDesc = "Jaga judul & UI agar tidak tertutup tombol TikTok/Reels/Shorts.",
            promptRule = "Gunakan const safe = ui.safeRect(W, H) untuk semua teks utama, kartu, dan HUD agar aman di 9:16 maupun 16:9."
        ),
        WizardFeature(
            id = "smart_transitions",
            label = "Transisi Pintar rm.fx",
            shortDesc = "Transisi whipPan, matchCutZoom, irisReveal, shutterFlash, kineticSplit bebas kedip hitam.",
            promptRule = "Gunakan rm.transitionSeries atau rm.fx (whipPan, matchCutZoom, irisReveal, shutterFlash, kineticSplit) antar adegan."
        ),
        WizardFeature(
            id = "cam2d_director",
            label = "Kamera 2D Auto-Director",
            shortDesc = "Kamera 2D halus yang mengikuti titik fokus & zoom dramatis otomatis.",
            promptRule = "Gunakan cam2D.follow(x, y, zoom, smooth) + cam2D.apply(ctx) untuk pengarahan fokus 2D yang sinematik."
        ),
        WizardFeature(
            id = "studio3d_toon",
            label = "3D Toon & PBR (Three.js)",
            shortDesc = "Karakter 3D cel-shading, tinta outline, diorama, dan kamera 3D nyata.",
            promptRule = "Gunakan studio3D.createScene({ mode: 'toon' | 'pbr' }), sc.actor, sc.kit, sc.cam3D.shotPreset, dan sc.renderTo(ctx) SEBELUM HUD 2D."
        ),
        WizardFeature(
            id = "lipsync_vo",
            label = "Auto Lip-Sync VO",
            shortDesc = "Mulut karakter & waveform bergerak otomatis mengikuti suara narasi.",
            promptRule = "Sinkronkan talk: audio.react.vo(frame).mouthOpen pada aktor 3D/2D dan tampilkan rm.drawWaveform bila relevan."
        ),
        WizardFeature(
            id = "beatsync_bgm",
            label = "Beat-Sync & Musik BGM",
            shortDesc = "Skala & ritme visual memantul mengikuti ketukan musik latar.",
            promptRule = "Gunakan rm.beatSpring(frame, { base: 1, intensity: 0.14 }) serta sertakan music.bed di /*<studio-meta>*/ (contoh: upbeat_explainer_marimba atau lofi_warm_piano)."
        ),
        WizardFeature(
            id = "physics_2d3d",
            label = "Fisika 2D/3D Deterministik",
            shortDesc = "Pantulan bola, pegas, gravitasi, dan gerak sekunder alami tiap frame.",
            promptRule = "Gunakan phys2D.bounceY / phys2D.pendulum atau phys3D.followSpring untuk gerak fisik sekunder yang realistis."
        ),
        WizardFeature(
            id = "comic_hud",
            label = "HUD Komik & Callout",
            shortDesc = "Badge header, alert mengambang, meter perbandingan, dan kartu data bersih.",
            promptRule = "Gunakan ui.comic.drawBadgeHeader, ui.comic.drawDocumentCard, ui.comic.drawComparisonMeter, atau ui.drawCallout SETELAH world 2D/3D."
        ),
        WizardFeature(
            id = "karaoke_subs",
            label = "Subtitle Karaoke Viral",
            shortDesc = "Teks narasi sorotan per kata di area aman bawah layar.",
            promptRule = "Sertakan blok subtitles di /*<studio-meta>*/ atau panggil ui.captions(ctx, cues, t, { preset: 'pill_highlight' | 'toon_stroke' | 'editorial_glass' }) sebagai layer paling akhir."
        ),
        WizardFeature(
            id = "studio_sfx",
            label = "300+ SFX & Foley Studio",
            shortDesc = "Efek suara kertas editorial, klik haptik, alam, komedi, dan transisi sinema.",
            promptRule = "Isi audio.cues di /*<studio-meta>*/ dengan ID SFX valid dari katalog v5.0 (seperti silk_swoosh, editorial_paper_fold, haptic_confirm_double, apple_pay_chime, cinema_impact_deep) dengan pan/pitch/reverb."
        )
    )

    val WIZARD_STYLES: List<Pair<String, String>> = listOf(
        "Swiss Editorial 2D (Bersih & Tajam)" to "Gaya Swiss Editorial / Apple Keynote 2D dengan grid presisi, tipografi kontras tinggi, palet tenang (tanpa neon norak), dan gerak rm.spring + cam2D.",
        "3D Toon Story & Karakter" to "Gaya 3D Toon Cel-Shaded memakai studio3D.createScene({ mode: 'toon', lightingPreset: 'toon_day' }), sc.enableSceneOutlines, sc.actor, dan HUD komik bersih.",
        "3D PBR Produk & Diorama" to "Gaya 3D PBR sinematik memakai studio3D.createScene({ mode: 'pbr', lightingPreset: 'apple_keynote' }), material studio3D.mat, dan callout teknis.",
        "Botanical / Sains Cutaway" to "Gaya edukasi cutaway berlapis (tanah, akar, air, sel) dengan foley alam ASMR dan diagram perbandingan presisi.",
        "Kinetic Typography & Data" to "Gaya tipografi kinetik & infografis data memakai rm.drawKineticRow, chart.spline/bars, dan transisi rm.fx."
    )

    val FEATURE_DEMOS: List<FeatureDemoItem> = listOf(
        FeatureDemoItem(
            id = "swiss_editorial_safe",
            category = "Layout & Tipografi",
            title = "Swiss Editorial + Safe-Zone",
            apiTag = "ui.safeRect + rm.fx",
            purpose = "Menjaga tata letak headline, kartu data, dan CTA selalu berada di area aman 9:16 maupun 16:9 tanpa pernah terpotong tombol sosial media.",
            snippet = """const safe = ui.safeRect(W, H);
ctx.fillStyle = "#F6F7F9";
ctx.fillRect(0, 0, W, H);
ui.drawDisplayText(ctx, "STUDIO CRAFT", safe.x, safe.y + 40 * S, safe.w, {
  size: 76 * S, color: "#0F172A", weight: "800"
});""",
            demoScript = """/*<studio-meta>
{
  "schemaVersion": 50,
  "title": "Demo: Swiss Editorial Safe-Zone",
  "defaultDurationSeconds": 6,
  "seed": 501,
  "colorGrade": "none",
  "props": [
    { "key": "headline", "label": "Judul Utama", "type": "text", "default": "PRESISI TANPA NOISE" },
    { "key": "sub", "label": "Subjudul", "type": "text", "default": "Layout otomatis aman di Reels, Shorts, dan YouTube 16:9." },
    { "key": "accent", "label": "Warna Aksen", "type": "color", "default": "#2563EB" }
  ],
  "scenes": [
    { "id": "s1", "label": "Hero Editorial", "start": 0.0, "end": 3.0 },
    { "id": "s2", "label": "Metrik Presisi", "start": 3.0, "end": 6.0 }
  ],
  "audio": {
    "bgmPreset": "editorial_minimal_pad",
    "bgmVolume": 0.28,
    "ambience": "warm_room_tone",
    "ambienceVolume": 0.14,
    "cues": [
      { "at": 0.2, "sfx": "editorial_paper_fold", "gain": 0.72 },
      { "at": 3.0, "sfx": "kinetic_split_slide", "gain": 0.78 },
      { "at": 4.4, "sfx": "apple_pay_chime", "gain": 0.65 }
    ]
  }
}
</studio-meta>*/
const safe = ui.safeRect(W, H);
const accent = P.accent || "#2563EB";

function drawSceneA(sc) {
  ctx.fillStyle = "#F6F7F9";
  ctx.fillRect(0, 0, W, H);
  ui.drawGrid(ctx, W, H, 96 * S, "rgba(15,23,42,0.045)");

  const kIn = rm.spring({ frame: sc.localFrame, fps, config: "apple" });
  const kCard = rm.spring({ frame: sc.localFrame, fps, delay: 8, config: "snappy" });

  // Header tag
  ctx.fillStyle = accent;
  ui.rrect(ctx, safe.x, safe.y, 210 * S * kIn, 42 * S, 10 * S);
  ctx.fill();
  ctx.fillStyle = "#FFFFFF";
  ctx.font = "700 " + Math.round(20 * S) + "px 'JetBrains Mono', monospace";
  ctx.textBaseline = "middle";
  ctx.textAlign = "left";
  ctx.fillText("STUDIO CRAFT 5.0", safe.x + 18 * S, safe.y + 21 * S);

  // Main Headline inside safe zone
  ctx.save();
  ctx.globalAlpha = clamp(kIn, 0, 1);
  ui.drawDisplayText(ctx, P.headline || "PRESISI TANPA NOISE", safe.x, safe.y + 76 * S + (1 - kIn) * 32 * S, safe.w, {
    size: 84 * S, color: "#0F172A", weight: "800", font: "'Plus Jakarta Sans', sans-serif"
  });
  ctx.restore();

  // Editorial card
  const cardY = safe.y + 240 * S;
  const cardH = Math.min(safe.h * 0.44, 420 * S);
  rm.drawTile(ctx, safe.x, cardY + (1 - kCard) * 44 * S, safe.w, cardH, {
    bg: "#FFFFFF",
    borderColor: "rgba(15,23,42,0.10)",
    radius: 26 * S,
    renderContent: (c, x, y, w, h) => {
      c.fillStyle = "#475569";
      c.font = "500 " + Math.round(28 * S) + "px 'Inter', sans-serif";
      const lines = ui.wrapText(c, P.sub || "Layout otomatis aman di semua rasio layar.", w - 64 * S);
      lines.forEach((ln, idx) => {
        c.fillText(ln, x + 32 * S, y + 48 * S + idx * 40 * S);
      });
      const barProg = ease.apple(clamp((sc.localTime - 0.5) / 1.4, 0, 1));
      ui.drawProgressBar(c, x + 32 * S, y + h - 72 * S, w - 64 * S, 16 * S, barProg, accent, "rgba(15,23,42,0.08)");
    }
  });
}

function drawSceneB(sc) {
  ctx.fillStyle = "#0B0D11";
  ctx.fillRect(0, 0, W, H);
  ui.drawGrid(ctx, W, H, 96 * S, "rgba(255,255,255,0.04)");

  const kIn = rm.spring({ frame: sc.localFrame, fps, config: "snappy" });
  ui.drawDisplayText(ctx, "100% PRESISI", safe.x, safe.y + 24 * S, safe.w, {
    size: 72 * S, color: "#F3F5F8", weight: "800", font: "'Plus Jakarta Sans', sans-serif"
  });

  const barY = safe.y + 180 * S;
  const barH = Math.min(safe.h * 0.48, 440 * S);
  fx.chart.bars(ctx, [
    { label: "2D", value: 0.96, color: accent },
    { label: "3D", value: 0.92, color: "#22C55E" },
    { label: "SFX", value: 1.0, color: "#F59E0B" }
  ], safe.x, barY, safe.w, barH, Math.max(0, frame - sc.localFrame), { light: false });

  ctx.save();
  ctx.globalAlpha = clamp(kIn, 0, 1);
  ctx.fillStyle = "#8B95A7";
  ctx.font = "600 " + Math.round(24 * S) + "px 'JetBrains Mono', monospace";
  ctx.textAlign = "left";
  ctx.fillText("SAFE AREA: " + safe.ratio + " • READY", safe.x, safe.bottom - 36 * S);
  ctx.restore();
}

rm.transitionSeries([
  { id: "s1", label: "Hero", durationInSeconds: 3.3, transition: "kineticSplit", transitionFrames: 16, transitionOpts: { accentColor: accent }, render: drawSceneA },
  { id: "s2", label: "Metrik", durationInSeconds: 3.3, render: drawSceneB }
]);"""
        ),
        FeatureDemoItem(
            id = "cam2d_director_demo",
            category = "Kamera & Gerak",
            title = "Kamera 2D Auto-Director",
            apiTag = "cam2D.follow + rm.spring",
            purpose = "Mengarahkan fokus kamera 2D ke objek berbeda dengan zoom dan panning mulus tanpa menulis matriks transform manual.",
            snippet = """const focus = cam2D.follow(targetX, targetY, 1.35, ease.apple(p));
ctx.save();
cam2D.apply(ctx, focus);
// Gambar diagram / panggung di sini
ctx.restore();""",
            demoScript = """/*<studio-meta>
{
  "schemaVersion": 50,
  "title": "Demo: Kamera 2D Auto-Director",
  "defaultDurationSeconds": 6,
  "seed": 502,
  "colorGrade": "none",
  "props": [
    { "key": "zoomLevel", "label": "Kekuatan Zoom", "type": "range", "default": "1.55", "min": 1.1, "max": 2.2, "step": 0.05 }
  ],
  "audio": {
    "bgmPreset": "lofi_warm_piano",
    "bgmVolume": 0.28,
    "cues": [
      { "at": 0.3, "sfx": "soft_ui_focus", "gain": 0.7 },
      { "at": 2.4, "sfx": "match_cut_whoosh", "gain": 0.75 },
      { "at": 4.4, "sfx": "haptic_confirm_double", "gain": 0.7 }
    ]
  }
}
</studio-meta>*/
const safe = ui.safeRect(W, H);
ctx.fillStyle = "#0E1218";
ctx.fillRect(0, 0, W, H);

const nodes = [
  { x: W * 0.28, y: H * 0.34, label: "INPUT", val: "01", col: "#3B82F6" },
  { x: W * 0.72, y: H * 0.50, label: "PROSES", val: "02", col: "#22C55E" },
  { x: W * 0.42, y: H * 0.68, label: "EXPORT", val: "03", col: "#F59E0B" }
];
const segIdx = p < 0.35 ? 0 : (p < 0.70 ? 1 : 2);
const nextIdx = Math.min(2, segIdx + 1);
const localU = segIdx === 0 ? ease.apple(p / 0.35) : (segIdx === 1 ? ease.apple((p - 0.35) / 0.35) : ease.apple((p - 0.70) / 0.30));
const fxX = lerp(nodes[segIdx].x, nodes[nextIdx].x, segIdx === 2 ? 0 : localU * 0.25);
const fxY = lerp(nodes[segIdx].y, nodes[nextIdx].y, segIdx === 2 ? 0 : localU * 0.25);
const zoomMax = Number(P.zoomLevel || 1.55);

const camState = cam2D.follow(fxX, fxY, lerp(1.05, zoomMax, Math.sin(p * Math.PI)), 0.85);
ctx.save();
cam2D.apply(ctx, camState);
ui.drawGrid(ctx, W, H, 72 * S, "rgba(255,255,255,0.05)");
ui.drawTrimPath(ctx, nodes.map((n) => [n.x, n.y]), clamp(p * 1.35, 0, 1), { color: "#3B82F6", width: 5 * S, dot: true });
nodes.forEach((n, idx) => {
  const active = idx === segIdx;
  const r = (active ? 68 : 54) * S;
  ctx.fillStyle = active ? n.col : "#1A202C";
  ctx.beginPath(); ctx.arc(n.x, n.y, r, 0, Math.PI * 2); ctx.fill();
  ctx.strokeStyle = n.col; ctx.lineWidth = 3 * S; ctx.stroke();
  ctx.fillStyle = "#FFFFFF";
  ctx.font = "800 " + Math.round(30 * S) + "px 'JetBrains Mono', monospace";
  ctx.textAlign = "center"; ctx.textBaseline = "middle";
  ctx.fillText(n.val, n.x, n.y - 8 * S);
  ctx.font = "700 " + Math.round(16 * S) + "px 'Plus Jakarta Sans', sans-serif";
  ctx.fillText(n.label, n.x, n.y + 22 * S);
});
ctx.restore();

// Fixed HUD outside camera transform
ui.comic.drawBadgeHeader(ctx, "CAM2D AUTO-DIRECTOR", { progress: clamp(t / 0.6, 0, 1), accent: "#3B82F6", tag: "NODE " + nodes[segIdx].val });"""
        ),
        FeatureDemoItem(
            id = "audio_react_physics",
            category = "Audio & Fisika",
            title = "Beat-Sync + Fisika Pantulan 2D",
            apiTag = "audio.react + rm.beatSpring + phys2D",
            purpose = "Menggerakkan visual dan partikel secara deterministik mengikuti beat BGM, suara VO, dan gravitasi pantulan.",
            snippet = """const beatScale = rm.beatSpring(frame, { base: 1.0, intensity: 0.22 });
const vo = audio.react.vo(frame);
const bounceY = phys2D.bounceY(t, { height: 220 * S, restitution: 0.72 });""",
            demoScript = """/*<studio-meta>
{
  "schemaVersion": 50,
  "title": "Demo: Beat-Sync & Fisika 2D",
  "defaultDurationSeconds": 6,
  "seed": 503,
  "colorGrade": "none",
  "props": [
    { "key": "title", "label": "Judul", "type": "text", "default": "AUDIO + FISIKA" },
    { "key": "accent", "label": "Warna Energi", "type": "color", "default": "#22C55E" }
  ],
  "audio": {
    "bgmPreset": "upbeat_explainer_marimba",
    "bgmVolume": 0.40,
    "cues": [
      { "at": 0.4, "sfx": "shutter_flash_snap", "gain": 0.75 },
      { "at": 2.0, "sfx": "haptic_confirm_double", "gain": 0.7 },
      { "at": 4.2, "sfx": "stinger_clean_resolve", "gain": 0.75 }
    ]
  }
}
</studio-meta>*/
const safe = ui.safeRect(W, H);
const accent = P.accent || "#22C55E";
const bgm = audio.react.bgm(frame);
const vo = audio.react.vo(frame);
const pulse = rm.beatSpring(frame, { base: 1.0, intensity: 0.24 });

ctx.fillStyle = "#0B0D11";
ctx.fillRect(0, 0, W, H);
ui.drawGrid(ctx, W, H, 84 * S, "rgba(255,255,255,0.035)");

// Beat-reactive center ring
const cy = safe.cy - 40 * S;
ui.drawGlow(ctx, safe.cx, cy, 240 * S * pulse, accent, 0.35 + bgm.bass * 0.25);
ui.drawRing(ctx, safe.cx, cy, 132 * S * pulse, clamp(0.25 + bgm.rms * 0.75, 0.1, 1), accent, Math.round(bgm.bass * 100) + "%", "rgba(255,255,255,0.10)", "#F3F5F8", 14 * S);

// Deterministic bouncing physics spheres
const floorY = safe.bottom - 140 * S;
ctx.strokeStyle = "rgba(255,255,255,0.14)";
ctx.lineWidth = 2 * S;
ctx.beginPath(); ctx.moveTo(safe.x, floorY); ctx.lineTo(safe.right, floorY); ctx.stroke();

for (let i = 0; i < 4; i++) {
  const bx = lerp(safe.x + 80 * S, safe.right - 80 * S, i / 3);
  const drop = phys2D.bounceY((t + i * 0.35) % 2.4, { height: 220 * S, gravity: 1500 * S, restitution: 0.68 });
  const by = floorY - 26 * S - Math.max(0, drop.y);
  ctx.fillStyle = i % 2 === 0 ? accent : "#3B82F6";
  ctx.beginPath(); ctx.arc(bx, by, 24 * S, 0, Math.PI * 2); ctx.fill();
}

ui.drawDisplayText(ctx, P.title || "AUDIO + FISIKA", safe.cx, safe.y + 24 * S, safe.w, {
  size: 64 * S, align: "center", color: "#F3F5F8", weight: "800"
});
rm.drawWaveform(ctx, frame, [vo.rms, bgm.bass, bgm.mid, bgm.treble], { y: safe.bottom - 52 * S, color: accent, dark: true });"""
        ),
        FeatureDemoItem(
            id = "toon_3d_stage",
            category = "3D Cinema (Three.js)",
            title = "3D Toon Actor + Proyeksi HUD",
            apiTag = "studio3D.createScene + sc.actor + ui.comic",
            purpose = "Membangun panggung 3D cel-shaded offline lengkap dengan karakter ekspresif, kamera sinema, dan label 2D yang menempel akurat pada posisi 3D.",
            snippet = """const sc = studio3D.createScene({ mode: "toon", lightingPreset: "toon_day" });
const cat = sc.actor.addCat({ pos: [0, 0, 0], fur: "calico", mood: "happy", talk: audio.react.vo(frame).mouthOpen, t });
sc.cam3D.shotPreset("medium", cat.anchors.chest, { distance: 4.2 });
sc.renderTo(ctx);
const headPt = sc.projectToScreen(cat.anchors.headTop);
ui.comic.drawFloatingAlert(ctx, headPt.x, headPt.y - 40 * S, "exclaim", { progress: 1, t });""",
            demoScript = """/*<studio-meta>
{
  "schemaVersion": 50,
  "title": "Demo: 3D Toon Actor & HUD",
  "defaultDurationSeconds": 6,
  "seed": 504,
  "colorGrade": "none",
  "props": [
    { "key": "badge", "label": "Judul Header", "type": "text", "default": "TOON CINEMA 3D" },
    { "key": "mood", "label": "Ekspresi (happy/shocked/smug)", "type": "text", "default": "happy" }
  ],
  "audio": {
    "bgmPreset": "playful_toon_plucks",
    "bgmVolume": 0.34,
    "cues": [
      { "at": 0.4, "sfx": "cat_meow_cute", "gain": 0.72 },
      { "at": 3.0, "sfx": "magic_poof", "gain": 0.70 }
    ]
  }
}
</studio-meta>*/
ctx.fillStyle = "#DDE8F4";
ctx.fillRect(0, 0, W, H);

const sc = studio3D.createScene({ mode: "toon", lightingPreset: "toon_day", shadows: true, fov: 44 });
sc.enableSceneOutlines({ pxWidth: 2.2, color: "#141820" });
sc.kit.ground({ pos: [0, 0, 0], size: 12, color: "#C8D9EC" });

const vo = audio.react.vo(frame);
const cat = sc.actor.addCat({
  pos: [0, 0, 0],
  scale: 1.15,
  fur: "calico",
  mood: P.mood || "happy",
  talk: vo.mouthOpen,
  headYaw: Math.sin(t * 2.2) * 0.25,
  t
});
sc.addBlobShadow(cat.root, { radius: 0.9, opacity: 0.26 });
sc.cam3D.shotPreset("medium", cat.anchors.chest, { distance: 4.1, azimuth: Math.sin(t * 0.7) * 0.35, elevation: 0.24 });
sc.renderTo(ctx);

// HUD drawn strictly AFTER sc.renderTo(ctx)
const headPt = sc.projectToScreen(cat.anchors.headTop);
if (headPt.visible) {
  ui.comic.drawFloatingAlert(ctx, headPt.x, headPt.y - 46 * S, "heart", { progress: clamp(t / 0.5, 0, 1), t });
}
ui.comic.drawBadgeHeader(ctx, P.badge || "TOON CINEMA 3D", { progress: clamp(t / 0.5, 0, 1), accent: "#2563EB", tag: "THREE.JS" });"""
        ),
        FeatureDemoItem(
            id = "smart_transitions_showcase",
            category = "Transisi Pintar",
            title = "5 Transisi Pintar rm.fx",
            apiTag = "rm.fx (whipPan, matchCutZoom, irisReveal, shutterFlash, kineticSplit)",
            purpose = "Berpindah antar adegan secara mulus tanpa layar hitam sekejap (zero black-flash).",
            snippet = """rm.transitionSeries([
  { durationInSeconds: 2.2, transition: "whipPan", transitionFrames: 14, render: scene1 },
  { durationInSeconds: 2.2, transition: "shutterFlash", transitionFrames: 12, render: scene2 },
  { durationInSeconds: 2.2, render: scene3 }
]);""",
            demoScript = """/*<studio-meta>
{
  "schemaVersion": 50,
  "title": "Demo: 5 Transisi Pintar rm.fx",
  "defaultDurationSeconds": 6,
  "seed": 505,
  "colorGrade": "none",
  "audio": {
    "bgmPreset": "editorial_minimal_pad",
    "bgmVolume": 0.26,
    "cues": [
      { "at": 1.8, "sfx": "whip_pan", "gain": 0.75 },
      { "at": 3.8, "sfx": "shutter_flash_snap", "gain": 0.78 }
    ]
  }
}
</studio-meta>*/
const safe = ui.safeRect(W, H);
function makeCardScene(bg, accent, num, title) {
  return (sc) => {
    ctx.fillStyle = bg;
    ctx.fillRect(0, 0, W, H);
    const k = rm.spring({ frame: sc.localFrame, fps, config: "snappy" });
    ui.drawDisplayText(ctx, num, safe.x, safe.y + 40 * S, safe.w, { size: 128 * S, color: accent, weight: "800" });
    ui.drawDisplayText(ctx, title, safe.x, safe.y + 200 * S + (1 - k) * 28 * S, safe.w, { size: 70 * S, color: "#F3F5F8", weight: "800" });
  };
}
rm.transitionSeries([
  { durationInSeconds: 2.2, transition: "whipPan", transitionFrames: 14, render: makeCardScene("#0B0D11", "#3B82F6", "01", "WHIP PAN") },
  { durationInSeconds: 2.2, transition: "shutterFlash", transitionFrames: 12, render: makeCardScene("#131720", "#22C55E", "02", "SHUTTER FLASH") },
  { durationInSeconds: 2.2, render: makeCardScene("#0F172A", "#F59E0B", "03", "ZERO BLACK FLASH") }
]);"""
        ),
        FeatureDemoItem(
            id = "comic_hud_karaoke",
            category = "HUD & Subtitle",
            title = "HUD Komik + Subtitle Karaoke",
            apiTag = "ui.comic + ui.captions",
            purpose = "Menampilkan badge header, meter perbandingan, kartu dokumen, dan subtitle karaoke sorotan per kata di area aman.",
            snippet = """const safe = ui.safeRect(W, H);
ui.comic.drawBadgeHeader(ctx, "FAKTA SAINS", { progress: 1, accent: "#2563EB", tag: "EDUKASI" });
ui.comic.drawComparisonMeter(
  ctx,
  { label: "Efisiensi", value: 78, color: "#2563EB", unit: "%" },
  { label: "Baseline", value: 42, color: "#F59E0B", unit: "%" },
  { mode: "bars", x: safe.x, y: safe.cy - 60 * S, width: safe.w, max: 100, progress: 1 }
);
ui.captions(ctx, [{ start: 0, end: 5, text: "Subtitle karaoke otomatis selalu tajam" }], t, { preset: "pill_highlight" });""",
            demoScript = """/*<studio-meta>
{
  "schemaVersion": 50,
  "title": "Demo: HUD Komik & Subtitle Karaoke",
  "defaultDurationSeconds": 6,
  "seed": 506,
  "colorGrade": "none",
  "audio": {
    "bgmPreset": "editorial_minimal_pad",
    "bgmVolume": 0.24,
    "cues": [
      { "at": 0.3, "sfx": "haptic_confirm_double", "gain": 0.65 },
      { "at": 2.4, "sfx": "apple_pay_chime", "gain": 0.68 }
    ]
  }
}
</studio-meta>*/
const safe = ui.safeRect(W, H);
ctx.fillStyle = "#F5F7FA";
ctx.fillRect(0, 0, W, H);
const k = rm.spring({ frame, fps, config: "apple" });
const reliability = Math.round(clamp(18 + k * 74, 0, 100));
ui.comic.drawBadgeHeader(ctx, "STUDIO CRAFT HUD", { progress: k, accent: "#2563EB", tag: "v5.0" });
ui.comic.drawComparisonMeter(
  ctx,
  { label: "Studio Craft v5.0", value: reliability, color: "#2563EB", unit: "%" },
  { label: "Legacy Draft", value: Math.round(18 + k * 34), color: "#F59E0B", unit: "%" },
  { mode: "bars", x: safe.x, y: safe.cy - 80 * S, width: safe.w, max: 100, progress: k }
);
ui.captions(ctx, [
  { start: 0.0, end: 3.0, text: "HUD komik dan subtitle karaoke selalu tajam" },
  { start: 3.0, end: 6.0, text: "Otomatis berada di zona aman layar vertikal" }
], t, { preset: "pill_highlight", accent: "#2563EB" });"""
        )
    )

    fun buildCopyablePrompt(): String = buildString {
        appendLine("Kamu adalah Principal Creative Technologist & Motion Graphics Director untuk **CodeToVideoStudio v5.0.0 (Studio Craft — 100% Offline Engine)**.")
        appendLine()
        appendLine("## 1. KONTRAK WAJIB & ANTI-BLACK-SCREEN CHECKLIST")
        appendLine("1. Kembalikan **HANYA SATU blok kode JavaScript murni** siap tempel (tanpa HTML, React, `import`, atau `export`).")
        appendLine("2. WAJIB awali dengan blok JSON valid `/*<studio-meta> ... </studio-meta>*/` menggunakan `\"schemaVersion\": 50`, `title` (singkat & jelas — otomatis menjadi judul proyek), `defaultDurationSeconds` (1..180), `seed`, `colorGrade` (gunakan `\"none\"` untuk 2D Editorial/Toon 3D agar warna 100% akurat), `props`, `scenes`, `audio` (`bgmPreset`, `bgmVolume`, `ambience`, `cues`), dan opsional `subtitles`.")
        appendLine("3. **100% DETERMINISTIK & SCRUB-SAFE**: DILARANG memakai `Math.random()`, `Date.now()`, `performance.now()`, `setTimeout`, `requestAnimationFrame`, `window`, `document`, `fetch`, atau state mutable lintas frame (`let count = 0; count++`). Di dalam `rm.transitionSeries`, selalu pakai `sc.localFrame` / `sc.localTime` / `sc.progress`.")
        appendLine("4. **ANTI LAYAR HITAM & ANTI-POWERPOINT**:")
        appendLine("   - Selalu gambar background penuh pada awal frame (`ctx.fillStyle = ...; ctx.fillRect(0, 0, W, H);`) sebelum elemen lain.")
        appendLine("   - Eksekusi gambar langsung di top-level skrip (atau panggil fungsi `render()` di bagian bawah skrip).")
        appendLine("   - Terapkan 3 fase per elemen (Masuk -> Hidup/micro-motion -> Keluar) dan overlap gerak kamera 65%-84% (`rm.evalCamChain` + `rm.EZ`). Jangan biarkan subjek utama statis terlalu lama.")
        appendLine("   - Urutan layer WAJIB: `[1] Background 2D -> [2] World 2D/3D (sc.renderTo(ctx)) -> [2b] Opsional fx.grade(ctx, ...) -> [3] HUD 2D (ui.*, ui.comic.*, rm.drawKineticRow, rm.drawTile) -> [4] Captions (ui.captions)`.")
        appendLine("   - DILARANG memanggil `fx.grade()` / `fx.shader.postFx()` SETELAH HUD/teks. DILARANG memakai `ctx.filter` pada HUD/teks.")
        appendLine("   - Variabel runtime bawaan: `ctx`, `W`, `H`, `S = Math.min(W,H)/1080`, `t`, `D`, `p` (0..1), `frame`, `fps`, `P` (props), `ease`, `rand(i)`, `spring`, `interpolate`, `bezier`, `clamp`, `lerp`, `clampNum`, `lerpNum`, `cam`, `cam2D`, `ui`, `fx`, `rm`, `Easing`, `studio3D`, `rig2D`, `world2D`, `assets`, `audio`, `sfx`, `music`, `phys2D`, `phys3D`.")
        appendLine("   - Font offline siap pakai: `'Plus Jakarta Sans'`, `'Playfair Display'`, `'Inter'`, `'JetBrains Mono'`.")
        appendLine()
        appendLine("## 2. FITUR INTI STUDIO CRAFT v5.0")
        appendLine("- **Safe-Zone Otomatis (`ui.safeRect`)**: `const safe = ui.safeRect(W, H)` -> `{ x, y, w, h, left, top, right, bottom, cx, cy, ratio }`. Gunakan agar teks & kartu tidak tertutup UI Reels/TikTok/Shorts/YouTube.")
        appendLine("- **Smart Transitions (`rm.fx` & `rm.transitionSeries`)**: `whipPan`, `matchCutZoom`, `irisReveal`, `shutterFlash`, `kineticSplit`, plus `fade`, `slide`, `wipe`, `iris`, `clockWipe`, `zoomBlur`, `filmBurn`, `lightLeak` (semua anti black-flash).")
        appendLine("- **Kamera 2D Auto-Director (`cam2D`)**: `const c2 = cam2D.follow(x, y, zoom, smooth); ctx.save(); cam2D.apply(ctx, c2); ... ctx.restore();` + `cam2D.shake(amp, freq)`.")
        appendLine("- **Kinetic Mograph (`rm`)**: `rm.spring`, `rm.beatSpring(frame, { base, intensity })`, `rm.interpolate`, `rm.interpolateColors` (OKLab), `rm.EZ` (`amTail`, `amMid`, `amSym`, `amSmooth`, `amOut`, `whip`), `rm.add`, `rm.evalCamChain`, `rm.sequence`, `rm.series`, `rm.measureTextWidth`, `rm.fitText`, `rm.wrapText`, `rm.drawKineticRow`, `rm.drawTile`, `rm.drawWaveform`, `rm.evolvePath`, `rm.drawRibbon`, `rm.drawSquircle`, `rm.drawOrganicBlob`, `rm.drawRingProgress`, `rm.drawKineticText`, `rm.noise2D`, `rm.noise3D`.")
        appendLine()
        appendLine("## 3. ENGINE 3D OFFLINE (`studio3D` — Three.js r149 WebGL2)")
        appendLine("- **Auto-Isolation**: Engine hanya mengaktifkan WebGL2 jika skrip memanggil `studio3D.*` / `g3d.*` (skrip 2D murni berjalan 100% di Canvas 2D tanpa overhead GPU).")
        appendLine("- `const sc = studio3D.createScene({ mode: 'toon'|'pbr', lightingPreset, shadows: true, fov: 44 })`")
        appendLine("  - Preset lighting: `'studio_soft'`, `'warm_room'`, `'toon_day'`, `'toon_night'`, `'underwater_soft'`, `'cutaway_flat'`, `'apple_keynote'`, `'sunlit_botanical'`, `'pixar_studio'`, `'golden_hour'`, `'moonlight_cinema'`, `'warm_editorial'`, `'neon_noir'`.")
        appendLine("- Material & Outline: `sc.mat.toon`, `studio3D.toon.mat`, `studio3D.mat.*` (16 PBR: clay, pixarMatte, wood, marble, brass, gold, chrome, glass, frostedGlass, water, soil, moss, stone, fabric, concrete, emissiveGlow), `sc.enableSceneOutlines`, `sc.addOutline`, `sc.addEdgeLines`, `sc.addBlobShadow`, `sc.addContactShadow`.")
        appendLine("- Primitif Pooled, Aktor, Tekstur & Diorama: `sc.addRoundedBox`, `sc.addBox`, `sc.addCylinder`, `sc.addSphere`, `sc.addExtrude`, `sc.addBeveledExtrude`, `sc.addTubePath`, `sc.addLathe`, `sc.addGlowOrb`, `sc.addVolumetricBeam`, `sc.addParticleField3D`, `sc.addFloatingCard3D`, `sc.actor.addChibiHuman`, `sc.actor.addCat`, `sc.actor.addSeaCreature({ type: 'shrimp'|'fish' })`, `sc.tex.*`, `sc.kit.room`, `sc.kit.ground`, `sc.kit.aquarium`, `sc.kit.addDeviceMockup`, `sc.kit.addAnimatedBook`, `sc.kit.addChart3D`, `sc.kit.addRoomStage`, `sc.kit.addSoilCrossSection`, `sc.weather.setTimeOfDay`, `sc.addPlant3D`, `sc.addCutawayBlock`, `sc.addTerrain`.")
        appendLine("- Kamera 3D & Proyeksi: `sc.cam3D.shotPreset`, `sc.cam3D.sequence`, `sc.cam3D.setFocus`, `sc.cam3D.attachPovProp`, `sc.cam3D.beatPump`, `sc.cam3D.shake`, `sc.cam3D.handheld`, `sc.cam3D.autoFrame`, `sc.projectToScreen(anchor)`, `sc.worldToScreenRect(obj)`, `sc.renderTo(ctx)`.")
        appendLine()
        appendLine("## 4. AUDIO 4-TRACK, AUTO LIP-SYNC, FISIKA & HUD")
        appendLine("- **Audio-Reactive & BGM**: `audio.react.vo(frame)` (`rms, peak, active, mouthOpen, syllablePulse`), `audio.react.bgm(frame)` (`rms, bass, mid, treble, beat, beatIntensity, onset`), `audio.react.energy(frame)`, `music.bed('lofi_warm_piano'|'editorial_minimal_pad'|'upbeat_explainer_marimba'|'dark_suspense_pulse'|'cinematic_emotional_strings'|'playful_toon_plucks')`.")
        appendLine("- **Physics 2D/3D**: `phys2D.bounceY(t, opts)` (return `{ y, vy, bounceCount, impact }`), `phys2D.createChain`, `phys2D.pendulum`, `phys2D.projectile`, `phys2D.spring1D`, `phys2D.waveField`, `phys2D.world(opts)`; `phys3D.createChain`, `phys3D.squashStretch`, `phys3D.followSpring`, `phys3D.orbit`, `phys3D.gravityArc`, `phys3D.turbulence`, `phys3D.jiggle`, `phys3D.jellyPulse`, `phys3D.world(opts)`.")
        appendLine("- **2D Rig, World & HUD**: `rig2D` (`drawCharacter`, `drawSpeechBubble`, `drawChecklist`, `drawHalftoneBg`, `enableAutoLipSync`), `world2D` (`keyframeCamera`, `applyCamera`, `drawOrganicTexture`, `drawTunnel`, `drawRoomLight`), `ui.drawCallout`, `ui.drawMagnifier`, `ui.drawTrimPath`, `ui.comic.drawBadgeHeader`, `ui.comic.drawFloatingAlert`, `ui.comic.drawDocumentCard`, `ui.comic.drawCrosshairHud`, `ui.comic.drawComparisonMeter(ctx, leftObj, rightObj, opts)`, `ui.comic.drawStamp`, `ui.comic.drawReplayBadge`, `ui.comic.drawSpeechBubble`, `ui.comic.drawNameTag`, `ui.captions(ctx, cues, t, { preset: 'pill_highlight'|'universe_bold'|'toon_stroke'|'editorial_glass' })`, `fx.chart.spline/bars`, `fx.text.*`, `fx.particles.*`, `fx.swarm.drawSwarm`, `fx.cinema.drawPhotoParallax`, `fx.glass.refract`, `fx.grade`, `assets.drawImage(ctx, 'alias', x, y, w, h, { fit: 'cover', radius })`.")
        appendLine()
        appendLine("## 5. KATALOG AUDIO STUDIO v5.0 (${SfxCatalog.ALL.size} SUARA: ${SfxCatalog.SFX_ONLY.size} SFX + ${SfxCatalog.AMBIENCE_ONLY.size} AMBIENCE + 6 BGM)")
        appendLine("Isi `audio` di `/*<studio-meta>*/` menggunakan HANYA ID valid di bawah ini:")
        append(SfxCatalog.compactPromptList())
        appendLine()
        appendLine("Sekarang buatkan kode video animasi CodeToVideoStudio v5.0 yang stabil, sinematik, dan bebas layar hitam berdasarkan permintaan saya berikut:")
    }

    fun buildWizardPrompt(
        topic: String,
        aspect: String,
        durationSeconds: Int,
        styleTitle: String,
        selectedFeatureIds: Set<String>
    ): String {
        val styleDetail = WIZARD_STYLES.firstOrNull { it.first == styleTitle }?.second ?: styleTitle
        val activeFeatures = WIZARD_FEATURES.filter { it.id in selectedFeatureIds }
        return buildString {
            appendLine(buildCopyablePrompt())
            appendLine()
            appendLine("=== SPESIFIKASI PROYEK (VISUAL PROMPT WIZARD v5.0) ===")
            appendLine("- Topik / Cerita: ${topic.ifBlank { "Video explainer visual modern tentang teknologi & sains" }}")
            appendLine("- Rasio Aspek: $aspect")
            appendLine("- Durasi Target: $durationSeconds detik (30 FPS, defaultDurationSeconds: $durationSeconds)")
            appendLine("- Gaya Visual: $styleTitle — $styleDetail")
            if (activeFeatures.isNotEmpty()) {
                appendLine("- Fitur v5.0 yang WAJIB digunakan:")
                activeFeatures.forEach { feat ->
                    appendLine("  * ${feat.label}: ${feat.promptRule}")
                }
            }
            appendLine()
            appendLine("Pastikan 100% bisa langsung dijalankan di CodeToVideoStudio v5.0 tanpa error dan tanpa layar hitam.")
        }
    }
}
