#!/usr/bin/env python3
"""
Render Video Code / CodeToVideoStudio v5.0.0 ("Studio Craft") — Port 3000 Interactive Web Preview & APK Server.
Serves the real v5.0 Canvas 2D + WebGL2 Three.js + Director's Cut OS engine from app/src/main/assets/
along with an interactive Studio UI and direct APK download.
"""
import http.server
import json
import os
import re
import socketserver
from urllib.parse import urlparse

ROOT_DIR = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
ASSETS_DIR = os.path.join(ROOT_DIR, "app", "src", "main", "assets")
APK_PATH = os.path.join(ROOT_DIR, ".build-outputs", "app-debug.apk")
TEMPLATES_KT = os.path.join(ROOT_DIR, "app", "src", "main", "java", "app", "codetovideo", "studio", "core", "StudioTemplatesV30.kt")
TEMPLATES_V60_KT = os.path.join(ROOT_DIR, "app", "src", "main", "java", "app", "codetovideo", "studio", "core", "StudioTemplatesV60.kt")


def load_showcase_templates():
    templates = []
    if os.path.exists(TEMPLATES_V60_KT):
        content60 = open(TEMPLATES_V60_KT, "r", encoding="utf-8").read()
        pattern60 = re.compile(r'const val ([A-Z0-9_]+)\s*=\s*"""([\s\S]*?)"""')
        titles60 = {
            "MP_01_ARCHIVAL_HERBARIUM_2D": "★ v6.0 MP 01: Archival Herbarium & Lithograph (15s)",
            "MP_02_CHIAROSCURO_SUNDIAL_3D": "★ v6.0 MP 02: Chiaroscuro Sundial Sculpture 3D (15s)",
            "MP_03_KINETIC_CALDER_PRISM_3D": "★ v6.0 MP 03: Kinetic Calder Mobile & Prism 3D (15s)",
            "MP_04_RISOGRAPH_OP_ART_2D": "★ v6.0 MP 04: Risograph Op-Art & Registration Snap (15s)",
            "MP_05_KINTSUGI_LIQUID_SILK_3D": "★ v6.0 MP 05: Kintsugi Fracture & Liquid Silk 3D (15s)",
            "MP_06_TYPOGRAPHIC_LOOM_REMOTION_TSX": "★ v6.0 MP 06: Typographic Loom & Shoji (Real Remotion TSX 15s)",
        }
        for match in pattern60.finditer(content60):
            key, code = match.group(1), match.group(2)
            templates.append({
                "id": key,
                "title": titles60.get(key, key),
                "code": code.replace("\\$", "$")
            })
    if os.path.exists(TEMPLATES_KT):
        content = open(TEMPLATES_KT, "r", encoding="utf-8").read()
        pattern = re.compile(r'const val ([A-Z0-9_]+)\s*=\s*"""([\s\S]*?)"""')
        titles = {
            "V40_DIRECTORS_CUT_LIPSYNC_PHYSICS_3D": "★ v4.0 Director's Cut: Lip-Sync & Physics Toon 3D (15s)",
            "V40_BEAT_SYNC_LIQUID_GLASS_DEVICE_3D": "★ v4.0 Beat-Sync Liquid Glass & 3D Device Showcase (12s)",
            "V40_BOTANICAL_CUTAWAY_ASMR_FOLEY_3D": "★ v4.0 Botanical Cutaway & ASMR Foley (12s)",
            "TOON_3D_STORY_SHOWCASE": "Toon 3D Story Showcase (15s · v3.1)",
            "REMOTION_KINETIC_MGA": "1. Remotion Kinetic MGA Showreel (10s)",
            "PIXAR_DIORAMA_PBR_3D": "2. Pixar 3D PBR Character & Architecture (12s)",
            "BOTANICAL_NATURE_3D": "3. Botanical & Organic Nature 3D (12s · v3.1)",
            "LIQUID_GLASS_COLOR_GRADE": "4. Liquid Glass & Cinema Color Grading (10s)",
            "LONG_FORM_90S_EXPLAINER": "5. Long-Form 90s Multi-Scene Explainer (90s)",
            "V31_API_SMOKE_TEST": "[DEV] v3.1 API Smoke Test (6s)",
        }
        order = [
            "V40_DIRECTORS_CUT_LIPSYNC_PHYSICS_3D",
            "V40_BEAT_SYNC_LIQUID_GLASS_DEVICE_3D",
            "V40_BOTANICAL_CUTAWAY_ASMR_FOLEY_3D",
            "TOON_3D_STORY_SHOWCASE",
            "REMOTION_KINETIC_MGA",
            "PIXAR_DIORAMA_PBR_3D",
            "BOTANICAL_NATURE_3D",
            "LIQUID_GLASS_COLOR_GRADE",
            "LONG_FORM_90S_EXPLAINER",
            "V31_API_SMOKE_TEST",
        ]
        found = {}
        for match in pattern.finditer(content):
            key, code = match.group(1), match.group(2)
            found[key] = {
                "id": key,
                "title": titles.get(key, key),
                "code": code.replace("\\$", "$")
            }
        for k in order:
            if k in found:
                templates.append(found.pop(k))
        for k, val in found.items():
            templates.append(val)
    v50_swiss_demo = {
        "id": "V50_SWISS_EDITORIAL_2D_SAFE",
        "title": "v5.0 Studio Craft: Swiss Editorial 2D + Safe-Zone + rm.fx (6s)",
        "code": """/*<studio-meta>
{
  "schemaVersion": 50,
  "title": "v5.0 Swiss Editorial Safe-Zone",
  "defaultDurationSeconds": 6,
  "seed": 501,
  "colorGrade": "apple_clean",
  "props": [
    { "key": "headline", "label": "Judul Utama", "type": "text", "default": "STUDIO CRAFT 5.0" },
    { "key": "accent", "label": "Warna Aksen", "type": "color", "default": "#2563EB" }
  ],
  "scenes": [
    { "id": "s1", "label": "Hero Editorial", "start": 0.0, "end": 3.0 },
    { "id": "s2", "label": "Metrik Presisi", "start": 3.0, "end": 6.0 }
  ]
}
</studio-meta>*/
const safe = ui.safeRect(W, H);
const accent = P.accent || "#2563EB";
function drawSceneA(sc) {
  ctx.fillStyle = "#F6F7F9";
  ctx.fillRect(0, 0, W, H);
  ui.drawGrid(ctx, W, H, 96 * S, "rgba(15,23,42,0.05)");
  const kIn = rm.spring({ frame: sc.localFrame, fps, config: "apple" });
  ctx.fillStyle = accent;
  ui.rrect(ctx, safe.x, safe.y, 260 * S * clamp(kIn, 0.1, 1), 46 * S, 10 * S);
  ctx.fill();
  ctx.fillStyle = "#FFFFFF";
  ctx.font = "700 " + Math.round(22 * S) + "px 'JetBrains Mono', monospace";
  ctx.textBaseline = "middle";
  ctx.textAlign = "left";
  ctx.fillText("ANTI-BLACK-SCREEN", safe.x + 16 * S, safe.y + 23 * S);
  ui.drawDisplayText(ctx, P.headline || "STUDIO CRAFT 5.0", safe.x, safe.y + 84 * S, safe.w, {
    size: 86 * S, color: "#0F172A", weight: "800"
  });
  rm.drawTile(ctx, safe.x, safe.y + 290 * S, safe.w, 360 * S, {
    bg: "#FFFFFF", borderColor: "rgba(15,23,42,0.12)", radius: 26 * S,
    renderContent: (c, x, y, w, h) => {
      c.fillStyle = "#0F172A";
      c.font = "700 " + Math.round(34 * S) + "px 'Plus Jakarta Sans', sans-serif";
      c.fillText("2D Auto-Isolated + fx.grade Safe", x + 32 * S, y + 66 * S);
      ui.drawProgressBar(c, x + 32 * S, y + h - 76 * S, w - 64 * S, 18 * S, 0.86, accent, "rgba(15,23,42,0.08)");
    }
  });
}
function drawSceneB(sc) {
  ctx.fillStyle = "#0B0D11";
  ctx.fillRect(0, 0, W, H);
  ui.drawDisplayText(ctx, "ZERO BLACK FLASH", safe.x, safe.y + 40 * S, safe.w, {
    size: 76 * S, color: "#F3F5F8", weight: "800"
  });
  fx.chart.bars(ctx, [
    { label: "2D", value: 0.96, color: accent },
    { label: "3D", value: 0.92, color: "#22C55E" },
    { label: "SFX", value: 1.0, color: "#F59E0B" }
  ], safe.x, safe.y + 210 * S, safe.w, 420 * S, Math.max(0, frame - sc.localFrame), { light: false });
}
rm.transitionSeries([
  { id: "s1", durationInSeconds: 3.2, transition: "kineticSplit", transitionFrames: 16, transitionOpts: { accentColor: accent }, render: drawSceneA },
  { id: "s2", durationInSeconds: 3.2, render: drawSceneB }
]);"""
    }
    templates.insert(0, v50_swiss_demo)
    return templates


INDEX_HTML = """<!doctype html>
<html lang="id">
<head>
  <meta charset="utf-8">
  <meta name="viewport" content="width=device-width, initial-scale=1">
  <title>Render Video Code v5.0.0 — Studio Craft Preview</title>
  <style>
    :root { color-scheme: dark; }
    * { box-sizing: border-box; }
    body {
      margin: 0;
      font-family: 'Plus Jakarta Sans', -apple-system, BlinkMacSystemFont, system-ui, sans-serif;
      background: radial-gradient(circle at 18% 12%, #132038 0%, #090d16 55%, #05070c 100%);
      color: #f1f5f9;
      min-height: 100vh;
      display: flex;
      flex-direction: column;
    }
    header {
      display: flex;
      align-items: center;
      justify-content: space-between;
      padding: 12px 20px;
      background: rgba(15, 23, 42, 0.72);
      backdrop-filter: blur(18px);
      border-bottom: 1px solid rgba(255, 255, 255, 0.12);
    }
    .brand { display: flex; align-items: center; gap: 12px; }
    .badge {
      background: rgba(56, 189, 248, 0.16);
      border: 1px solid rgba(56, 189, 248, 0.45);
      color: #7dd3fc;
      font-size: 11px;
      font-weight: 700;
      padding: 4px 10px;
      border-radius: 999px;
    }
    .apk-btn {
      background: linear-gradient(135deg, #38bdf8, #2563eb);
      color: #fff;
      text-decoration: none;
      font-size: 12px;
      font-weight: 700;
      padding: 8px 14px;
      border-radius: 999px;
      border: 1px solid rgba(255,255,255,0.3);
    }
    main {
      display: grid;
      grid-template-columns: 360px 1fr;
      gap: 16px;
      padding: 16px 20px;
      flex: 1;
    }
    @media (max-width: 900px) {
      main { grid-template-columns: 1fr; }
    }
    .panel {
      background: rgba(15, 23, 42, 0.62);
      backdrop-filter: blur(16px);
      border: 1px solid rgba(255, 255, 255, 0.12);
      border-radius: 20px;
      padding: 14px;
      display: flex;
      flex-direction: column;
      gap: 12px;
    }
    .canvas-wrap {
      width: 100%;
      height: 440px;
      background: #05070c;
      border-radius: 16px;
      border: 1px solid rgba(255,255,255,0.14);
      display: flex;
      align-items: center;
      justify-content: center;
      overflow: hidden;
      position: relative;
    }
    canvas {
      max-width: 100%;
      max-height: 100%;
      object-fit: contain;
    }
    .hud {
      position: absolute;
      top: 10px;
      left: 10px;
      background: rgba(6, 10, 18, 0.78);
      border: 1px solid rgba(255,255,255,0.22);
      border-radius: 999px;
      padding: 4px 10px;
      font-size: 11px;
      font-family: monospace;
      color: #7dd3fc;
    }
    .row { display: flex; align-items: center; gap: 8px; flex-wrap: wrap; }
    button, select, input[type="text"] {
      background: rgba(30, 41, 59, 0.85);
      color: #f8fafc;
      border: 1px solid rgba(255,255,255,0.18);
      border-radius: 12px;
      padding: 7px 11px;
      font-size: 12px;
      cursor: pointer;
    }
    button.primary {
      background: linear-gradient(135deg, #0ea5e9, #2563eb);
      font-weight: 700;
    }
    button.chip.active {
      background: #0284c7;
      border-color: #7dd3fc;
      font-weight: 700;
    }
    textarea {
      width: 100%;
      flex: 1;
      min-height: 360px;
      background: rgba(6, 10, 18, 0.88);
      color: #e2e8f0;
      border: 1px solid rgba(255,255,255,0.14);
      border-radius: 14px;
      padding: 12px;
      font-family: 'JetBrains Mono', monospace;
      font-size: 12px;
      line-height: 1.5;
      resize: vertical;
    }
    .label { font-size: 11px; color: #94a3b8; font-weight: 600; text-transform: uppercase; letter-spacing: 0.6px; }
  </style>
</head>
<body>
  <header>
    <div class="brand">
      <strong>Render Video Code · CodeToVideoStudio</strong>
      <span class="badge">v6.0.0 · Omni-Engine + Original DKV Masterpiece Studio</span>
    </div>
    <div class="row">
      <a class="apk-btn" href="/download/app-debug.apk">Unduh Android APK (v6.0.0)</a>
    </div>
  </header>
  <main>
    <section class="panel">
      <div class="label">Live Omni-Engine (Remotion TSX · HTML/SVG · Three.js · p5.js · GLSL · DKV Masterpiece v6.0)</div>
      <div class="canvas-wrap">
        <div id="dom-stage" style="position:fixed;left:-9999px;top:0;width:540px;height:960px;overflow:hidden;pointer-events:none;"></div>
        <canvas id="preview" width="540" height="960"></canvas>
        <div class="hud" id="hud">READY · 1080×1920 (9:16)</div>
      </div>
      <div class="row" style="justify-content: space-between;">
        <span id="frameLabel" style="font-size:12px;font-family:monospace;">Frame 1 / 360 (0.00s)</span>
        <span id="durBadge" class="badge">15s (00:15)</span>
      </div>
      <input id="scrubber" type="range" min="0" max="449" value="30" style="width:100%;">
      <div class="row" id="sceneBar"></div>
      <div class="row">
        <button class="primary" id="playBtn">Putar Preview</button>
        <select id="gradeSelect" title="Cinema Color Grading (fx.grade)">
          <option value="none">Grade: Script Default</option>
          <option value="cinema_teal_orange">cinema_teal_orange</option>
          <option value="kodak_2383">kodak_2383</option>
          <option value="fuji_warm_film">fuji_warm_film</option>
          <option value="pixar_vibrant">pixar_vibrant</option>
          <option value="kinfolk_editorial">kinfolk_editorial</option>
          <option value="apple_clean">apple_clean</option>
          <option value="moonlight_blue">moonlight_blue</option>
          <option value="botanical_rich">botanical_rich</option>
          <option value="noir_gold">noir_gold</option>
        </select>
        <input id="durInput" type="text" value="15" placeholder="Detik / mm:ss (maks 180s)" style="width:92px;">
      </div>
    </section>
    <section class="panel">
      <div class="row" style="justify-content: space-between;">
        <span class="label">DKV Masterpiece v6.0 & Showcase Templates · SOURCE.JS / .TSX</span>
        <select id="templateSelect"></select>
      </div>
      <textarea id="codeEditor" spellcheck="false"></textarea>
    </section>
  </main>
  <script src="/libs/time_virtualizer.js"></script>
  <script src="/libs/tailwind-offline.js"></script>
  <script src="/libs/three.min.js"></script>
  <script src="/libs/gsap.min.js"></script>
  <script src="/libs/p5.min.js"></script>
  <script src="/libs/react.production.min.js"></script>
  <script src="/libs/react-dom.production.min.js"></script>
  <script src="/libs/sucrase.min.js"></script>
  <script src="/libs/remotion_shim.js"></script>
  <script src="/web/studio-engine.js"></script>
  <script>
    (async () => {
      const canvas = document.getElementById('preview');
      const hud = document.getElementById('hud');
      const scrubber = document.getElementById('scrubber');
      const frameLabel = document.getElementById('frameLabel');
      const durBadge = document.getElementById('durBadge');
      const playBtn = document.getElementById('playBtn');
      const gradeSelect = document.getElementById('gradeSelect');
      const durInput = document.getElementById('durInput');
      const templateSelect = document.getElementById('templateSelect');
      const codeEditor = document.getElementById('codeEditor');
      const sceneBar = document.getElementById('sceneBar');

      const res = await fetch('/api/templates');
      const templates = await res.json();
      templates.forEach((t, i) => {
        const opt = document.createElement('option');
        opt.value = i;
        opt.textContent = t.title;
        templateSelect.appendChild(opt);
      });

      let fps = 30;
      let durationSec = 12;
      let currentFrame = 30;
      let playing = false;
      let propsMap = {};
      let scenes = [];

      function parseDurationInput(raw) {
        const s = String(raw || '').trim().replace(/s$/i, '');
        if (!s) return null;
        if (s.includes(':')) {
          const [m, sec] = s.split(':').map(Number);
          if (Number.isFinite(m) && Number.isFinite(sec)) return Math.min(180, Math.max(1, m * 60 + sec));
        }
        const n = Number(s);
        return Number.isFinite(n) && n > 0 ? Math.min(180, Math.max(1, Math.round(n))) : null;
      }

      function parseMeta(source) {
        propsMap = {};
        scenes = [];
        const m = source.match(/\\/\\*\\s*<studio-meta>([\\s\\S]*?)<\\/studio-meta>\\s*\\*\\//i);
        if (!m) return;
        try {
          const meta = JSON.parse(m[1].trim());
          if (meta.defaultDurationSeconds) {
            durationSec = Math.min(180, Math.max(1, Number(meta.defaultDurationSeconds)));
            durInput.value = String(durationSec);
          }
          if (Array.isArray(meta.props)) {
            meta.props.forEach(p => { if (p && p.key) propsMap[p.key] = String(p.default ?? ''); });
          } else if (meta.props && typeof meta.props === 'object') {
            Object.entries(meta.props).forEach(([k, v]) => {
              propsMap[k] = String((v && typeof v === 'object') ? (v.default ?? '') : v);
            });
          }
          if (Array.isArray(meta.scenes)) {
            scenes = meta.scenes;
          }
        } catch (_) {}
        renderSceneChips();
        updateDurationUI();
      }

      function renderSceneChips() {
        sceneBar.innerHTML = '';
        scenes.forEach(sc => {
          const btn = document.createElement('button');
          btn.className = 'chip';
          btn.textContent = (sc.label || sc.id) + ' (' + sc.start + 's)';
          btn.onclick = () => {
            playing = false;
            playBtn.textContent = '▶ Putar Preview';
            currentFrame = Math.min(durationSec * fps - 1, Math.max(0, Math.round((sc.start || 0) * fps)));
            scrubber.value = currentFrame;
            renderFrame();
          };
          sceneBar.appendChild(btn);
        });
      }

      function updateDurationUI() {
        const totalFrames = durationSec * fps;
        scrubber.max = Math.max(1, totalFrames - 1);
        if (currentFrame >= totalFrames) currentFrame = 0;
        const mm = String(Math.floor(durationSec / 60)).padStart(2, '0');
        const ss = String(durationSec % 60).padStart(2, '0');
        durBadge.textContent = `${durationSec}s (${mm}:${ss})`;
      }

      async function renderFrame() {
        if (!window.StudioEngine) return;
        const totalFrames = durationSec * fps;
        const t = currentFrame / fps;
        frameLabel.textContent = `Frame ${currentFrame + 1} / ${totalFrames} (${t.toFixed(2)}s)`;
        try {
          const out = await window.StudioEngine.renderPreviewToCanvas(canvas, {
            mode: 'preview',
            W: canvas.width || 540,
            H: canvas.height || 960,
            D: durationSec,
            width: canvas.width || 540,
            height: canvas.height || 960,
            fullWidth: 1080,
            fullHeight: 1920,
            previewScale: 0.5,
            frame: currentFrame,
            totalFrames,
            fps,
            seed: 30,
            motionBlurSamples: 1,
            colorGradePreset: gradeSelect.value,
            props: propsMap,
            subtitles: { enabled: false, cues: [] },
            sourceBody: codeEditor.value
          });
          const modeTag = out && out.uses3d ? '3D' : '2D';
          const blankTag = out && out.blankFrame ? ' · BLANK!' : '';
          hud.textContent = `READY · 1080×1920 · ${Math.round((out && out.renderMs) || 0)}ms · ${modeTag}${blankTag}`;
        } catch (err) {
          hud.textContent = 'ERROR: ' + String(err && err.message || err).slice(0, 64);
        }
      }

      if (window.StudioEngine) {
        await window.StudioEngine.init();
      }
      if (templates.length > 0) {
        codeEditor.value = templates[0].code;
        parseMeta(codeEditor.value);
        await renderFrame();
      }

      templateSelect.onchange = () => {
        const t = templates[Number(templateSelect.value)];
        if (!t) return;
        codeEditor.value = t.code;
        currentFrame = 15;
        parseMeta(codeEditor.value);
        renderFrame();
      };
      scrubber.oninput = () => {
        currentFrame = Number(scrubber.value);
        renderFrame();
      };
      gradeSelect.onchange = () => renderFrame();
      durInput.oninput = () => {
        const parsed = parseDurationInput(durInput.value);
        if (parsed) {
          durationSec = parsed;
          updateDurationUI();
          renderFrame();
        }
      };
      codeEditor.oninput = () => {
        parseMeta(codeEditor.value);
        renderFrame();
      };
      playBtn.onclick = () => {
        playing = !playing;
        playBtn.textContent = playing ? '⏸ Jeda' : '▶ Putar Preview';
      };
      setInterval(() => {
        if (!playing) return;
        const totalFrames = durationSec * fps;
        currentFrame = (currentFrame + 2) % totalFrames;
        scrubber.value = currentFrame;
        renderFrame();
      }, 80);
    })();
  </script>
</body>
</html>
"""


class StudioPreviewHandler(http.server.SimpleHTTPRequestHandler):
    def log_message(self, format, *args):
        pass

    def do_GET(self):
        parsed = urlparse(self.path)
        path = parsed.path

        if path in ("/", "/index.html"):
            body = INDEX_HTML.encode("utf-8")
            self.send_response(200)
            self.send_header("Content-Type", "text/html; charset=utf-8")
            self.send_header("Content-Length", str(len(body)))
            self.end_headers()
            self.wfile.write(body)
            return

        if path == "/api/templates":
            data = json.dumps(load_showcase_templates()).encode("utf-8")
            self.send_response(200)
            self.send_header("Content-Type", "application/json; charset=utf-8")
            self.send_header("Content-Length", str(len(data)))
            self.end_headers()
            self.wfile.write(data)
            return

        if path == "/download/app-debug.apk" and os.path.exists(APK_PATH):
            size = os.path.getsize(APK_PATH)
            self.send_response(200)
            self.send_header("Content-Type", "application/vnd.android.package-archive")
            self.send_header("Content-Disposition", 'attachment; filename="CodeToVideoStudio-v5.0.0-debug.apk"')
            self.send_header("Content-Length", str(size))
            self.end_headers()
            with open(APK_PATH, "rb") as f:
                while chunk := f.read(65536):
                    self.wfile.write(chunk)
            return

        # Serve assets from app/src/main/assets/
        rel = path.lstrip("/")
        candidate = os.path.join(ASSETS_DIR, rel)
        if os.path.isfile(candidate):
            ext = os.path.splitext(candidate)[1].lower()
            ctype = {
                ".js": "application/javascript; charset=utf-8",
                ".css": "text/css; charset=utf-8",
                ".html": "text/html; charset=utf-8",
                ".ttf": "font/ttf",
                ".wav": "audio/wav",
                ".md": "text/markdown; charset=utf-8",
            }.get(ext, "application/octet-stream")
            data = open(candidate, "rb").read()
            self.send_response(200)
            self.send_header("Content-Type", ctype)
            self.send_header("Content-Length", str(len(data)))
            self.end_headers()
            self.wfile.write(data)
            return

        self.send_response(404)
        self.end_headers()


if __name__ == "__main__":
    port = 3000
    with http.server.ThreadingHTTPServer(("0.0.0.0", port), StudioPreviewHandler) as httpd:
        print(f"Render Video Code v5.0.0 preview server listening on http://0.0.0.0:{port}", flush=True)
        httpd.serve_forever()
