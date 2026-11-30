// =======================================================
// STUDIO3D v3.1 — PROCEDURAL STORY TEXTURES (studio3D.tex),
// CUTAWAY BLOCK & SCENE DIORAMA KITS (studio3D.kit) — Phase 3
// =======================================================

const __storyTexCache = new Map();
let __storyTexEstBytes = 0;
const STORY_TEX_MAX_BYTES = 96 * 1024 * 1024; // 96 MB budget (Iron Rule #7)

function canonicalTexKey(kind, size, opts) {
  const o = opts || {};
  const keys = Object.keys(o).sort();
  let s = kind + "@" + size;
  for (let i = 0; i < keys.length; i++) {
    const k = keys[i];
    const v = o[k];
    if (typeof v === "function") continue;
    s += "|" + k + "=" + String(v);
  }
  return s;
}

function registerStoryTexture(key, tex, estBytes) {
  if (__storyTexCache.has(key)) return __storyTexCache.get(key);
  while (__storyTexEstBytes + estBytes > STORY_TEX_MAX_BYTES && __storyTexCache.size > 0) {
    const oldestKey = __storyTexCache.keys().next().value;
    const oldEntry = __storyTexCache.get(oldestKey);
    if (oldEntry) {
      try {
        if (oldEntry.tex && oldEntry.tex.dispose) oldEntry.tex.dispose();
        if (oldEntry.tex && oldEntry.tex.map && oldEntry.tex.map.dispose) oldEntry.tex.map.dispose();
        if (oldEntry.tex && oldEntry.tex.alphaMap && oldEntry.tex.alphaMap.dispose) oldEntry.tex.alphaMap.dispose();
      } catch (_) {}
      __storyTexEstBytes = Math.max(0, __storyTexEstBytes - (oldEntry.bytes || 0));
    }
    __storyTexCache.delete(oldestKey);
  }
  __storyTexCache.set(key, { tex, bytes: estBytes });
  __storyTexEstBytes += estBytes;
  return { tex, bytes: estBytes };
}

function finalizeStoryCanvasTex(canvas, isLinear, repeatX, repeatY) {
  const tex = new THREE.CanvasTexture(canvas);
  if (isLinear) applyLinearTexEncoding(tex);
  else applyColorTexEncoding(tex);
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.RepeatWrapping;
  tex.repeat.set(repeatX !== undefined ? repeatX : 1, repeatY !== undefined ? repeatY : 1);
  tex.generateMipmaps = true;
  if (__threeRenderer && __threeRenderer.capabilities && typeof __threeRenderer.capabilities.getMaxAnisotropy === "function") {
    tex.anisotropy = Math.min(4, __threeRenderer.capabilities.getMaxAnisotropy());
  }
  tex.needsUpdate = true;
  return tex;
}

// Helper for periodic seamless 2D drawing (stamps across wrap borders so tile edges match 100%)
function drawWrappedCircle(g, sz, x, y, r, fillStyle, alpha) {
  g.save();
  g.globalAlpha = alpha !== undefined ? alpha : 1;
  g.fillStyle = fillStyle;
  for (let ox = -1; ox <= 1; ox++) {
    for (let oy = -1; oy <= 1; oy++) {
      const px = x + ox * sz;
      const py = y + oy * sz;
      if (px + r < 0 || px - r > sz || py + r < 0 || py - r > sz) continue;
      g.beginPath();
      g.arc(px, py, r, 0, Math.PI * 2);
      g.fill();
    }
  }
  g.restore();
}

// 1. Seamless Sand + Underwater Caustics (intensity clamped <= 0.35, scroll update(t))
function createSandCausticsTex(opts) {
  const o = opts || {};
  const size = clampNum(Math.round(Number(o.size) || 256), 64, 1024);
  const sandHex = clampAlbedoHex(o.sandColor || "#D6BE92");
  const causticHex = clampAlbedoHex(o.causticColor || "#7EE2E8");
  const intensity = clampNum(o.intensity !== undefined ? Number(o.intensity) : 0.28, 0.0, 0.35);
  const seed = o.seed !== undefined ? o.seed : 101;
  const repeat = o.repeat !== undefined ? Number(o.repeat) : 2;
  const key = canonicalTexKey("sandCaustics", size, { sandHex, causticHex, intensity: Math.round(intensity * 100), seed, repeat });
  const hit = __storyTexCache.get(key);
  if (hit) return hit.tex;

  const c = makeCanvas(size, size);
  const g = c.getContext("2d");
  const rng = createSeededRng("sand_" + seed);
  const baseRgb = parseLooseColorRgb(sandHex, "#D6BE92");
  const caustRgb = parseLooseColorRgb(causticHex, "#7EE2E8");

  const img = g.createImageData(size, size);
  const d = img.data;
  const tau = Math.PI * 2;
  for (let y = 0; y < size; y++) {
    const v = y / size;
    for (let x = 0; x < size; x++) {
      const u = x / size;
      // Seamless periodic sand ripples
      const ripple = Math.sin(v * tau * 4 + Math.sin(u * tau * 2) * 0.7) * 0.045;
      const grain = (Math.sin(u * tau * 23 + v * tau * 17) * Math.cos(u * tau * 19 - v * tau * 29)) * 0.025;
      // Seamless periodic dual-wave Voronoi-like caustic web
      const w1 = Math.sin(u * tau * 3 + Math.cos(v * tau * 3) * 1.15);
      const w2 = Math.cos(v * tau * 3 - Math.sin(u * tau * 3) * 1.15);
      const w3 = Math.sin((u + v) * tau * 2 + Math.cos((u - v) * tau * 2));
      const ridge = 1.0 - Math.min(1.0, Math.abs(w1 + w2) * 0.65 + Math.abs(w3) * 0.25);
      const caustic = Math.pow(Math.max(0, ridge), 3.4) * intensity;

      const r = clampNum(baseRgb[0] + ripple + grain + (caustRgb[0] - baseRgb[0] * 0.5) * caustic, 0, 0.92);
      const gr = clampNum(baseRgb[1] + ripple + grain + (caustRgb[1] - baseRgb[1] * 0.5) * caustic, 0, 0.92);
      const b = clampNum(baseRgb[2] + ripple * 0.8 + grain + (caustRgb[2] - baseRgb[2] * 0.5) * caustic, 0, 0.92);
      const idx = (y * size + x) * 4;
      d[idx] = Math.round(r * 255);
      d[idx + 1] = Math.round(gr * 255);
      d[idx + 2] = Math.round(b * 255);
      d[idx + 3] = 255;
    }
  }
  g.putImageData(img, 0, 0);

  // Subtle seamless sand pebbles
  for (let i = 0; i < Math.round(size * 0.25); i++) {
    const px = rng() * size;
    const py = rng() * size;
    drawWrappedCircle(g, size, px, py, 1 + rng() * 2.2, rng() > 0.5 ? "#8F7755" : "#E4D3AE", 0.24);
  }

  const tex = finalizeStoryCanvasTex(c, false, repeat, repeat);
  tex.userData = { kind: "sandCaustics", size, seamless: true };
  tex.update = (tSec) => {
    const tt = Number(tSec) || 0;
    tex.offset.set((tt * 0.045) % 1, (tt * 0.032) % 1);
  };
  registerStoryTexture(key, tex, size * size * 4 * 1.33);
  return tex;
}

// 2. Seamless Kraft Cardboard Texture
function createCardboardTex(opts) {
  const o = opts || {};
  const size = clampNum(Math.round(Number(o.size) || 256), 64, 1024);
  const baseHex = clampAlbedoHex(o.color || "#B99164");
  const tape = o.tape !== false;
  const seed = o.seed !== undefined ? o.seed : 202;
  const key = canonicalTexKey("cardboard", size, { baseHex, tape, seed });
  const hit = __storyTexCache.get(key);
  if (hit) return hit.tex;

  const c = makeCanvas(size, size);
  const g = c.getContext("2d");
  const rng = createSeededRng("cardboard_" + seed);
  g.fillStyle = baseHex;
  g.fillRect(0, 0, size, size);

  // Subtle corrugation ribs (periodic across height)
  const ribs = 32;
  for (let y = 0; y < size; y++) {
    const wave = Math.sin((y / size) * Math.PI * 2 * ribs) * 0.5 + 0.5;
    g.fillStyle = wave > 0.5 ? "#D4B185" : "#7F5E3C";
    g.globalAlpha = 0.055;
    g.fillRect(0, y, size, 1);
  }
  // Kraft paper pulp flecks (wrapped seamlessly)
  for (let i = 0; i < Math.round(size * 2.2); i++) {
    const px = rng() * size;
    const py = rng() * size;
    const len = 3 + rng() * 9;
    g.fillStyle = rng() > 0.45 ? "#6E4E2E" : "#D9BE98";
    g.globalAlpha = 0.10 + rng() * 0.12;
    g.fillRect(px, py, len, 1.3);
    if (px + len > size) g.fillRect(px - size, py, len, 1.3);
  }
  g.globalAlpha = 1;

  if (tape) {
    const tapeW = Math.round(size * 0.14);
    const tx = Math.round((size - tapeW) * 0.5);
    g.fillStyle = "rgba(218, 198, 158, 0.48)";
    g.fillRect(tx, 0, tapeW, size);
    g.fillStyle = "rgba(120, 92, 58, 0.25)";
    g.fillRect(tx, 0, 2, size);
    g.fillRect(tx + tapeW - 2, 0, 2, size);
  }

  const tex = finalizeStoryCanvasTex(c, false, o.repeat || 1, o.repeat || 1);
  tex.userData = { kind: "cardboard", size, seamless: true };
  registerStoryTexture(key, tex, size * size * 4 * 1.33);
  return tex;
}

// 3. Seamless Wire Mesh (hex | square) with crisp alphaTest=0.5 & DoubleSide
function createWireMeshTex(opts) {
  const o = opts || {};
  const size = clampNum(Math.round(Number(o.size) || 256), 64, 1024);
  const type = String(o.type || "square").toLowerCase() === "hex" ? "hex" : "square";
  const wireColor = clampAlbedoHex(o.wireColor || "#4E5968");
  const cells = clampNum(Math.round(Number(o.cells) || (type === "hex" ? 6 : 8)), 2, 24);
  const lineWidth = Math.max(2, Number(o.lineWidth) || Math.max(2.5, size / 96));
  const repeat = o.repeat !== undefined ? Number(o.repeat) : 2;
  const key = canonicalTexKey("wireMesh", size, { type, wireColor, cells, lineWidth: Math.round(lineWidth * 10), repeat });
  const hit = __storyTexCache.get(key);
  if (hit) return hit.tex;

  const colCanvas = makeCanvas(size, size);
  const cg = colCanvas.getContext("2d");
  const alphaCanvas = makeCanvas(size, size);
  const ag = alphaCanvas.getContext("2d");

  cg.fillStyle = wireColor;
  cg.fillRect(0, 0, size, size);
  ag.fillStyle = "#000000";
  ag.fillRect(0, 0, size, size);

  const strokeBoth = (drawFn) => {
    ag.save();
    ag.strokeStyle = "#FFFFFF";
    ag.lineWidth = lineWidth;
    ag.lineCap = "round";
    ag.lineJoin = "round";
    drawFn(ag);
    ag.restore();

    cg.save();
    cg.strokeStyle = "#8C98A8";
    cg.lineWidth = Math.max(1, lineWidth * 0.45);
    drawFn(cg);
    cg.restore();
  };

  if (type === "square") {
    const step = size / cells;
    strokeBoth((ctx2) => {
      for (let i = 0; i <= cells; i++) {
        const p = i * step;
        ctx2.beginPath();
        ctx2.moveTo(p, 0); ctx2.lineTo(p, size);
        ctx2.moveTo(0, p); ctx2.lineTo(size, p);
        ctx2.stroke();
      }
    });
  } else {
    // Seamless hexagonal chicken-wire grid
    const cols = cells;
    const rows = Math.max(2, Math.round(cells * 0.866));
    const dx = size / cols;
    const dy = size / rows;
    const rx = dx * 0.52;
    const ry = dy * 0.58;
    strokeBoth((ctx2) => {
      for (let r = -1; r <= rows + 1; r++) {
        for (let col = -1; col <= cols + 1; col++) {
          const cx = (col + (r % 2 === 0 ? 0 : 0.5)) * dx;
          const cy = r * dy;
          ctx2.beginPath();
          for (let k = 0; k < 6; k++) {
            const ang = (k / 6) * Math.PI * 2 + Math.PI / 6;
            const px = cx + Math.cos(ang) * rx;
            const py = cy + Math.sin(ang) * ry;
            if (k === 0) ctx2.moveTo(px, py);
            else ctx2.lineTo(px, py);
          }
          ctx2.closePath();
          ctx2.stroke();
        }
      }
    });
  }

  const map = finalizeStoryCanvasTex(colCanvas, false, repeat, repeat);
  const alphaMap = finalizeStoryCanvasTex(alphaCanvas, true, repeat, repeat);
  // Crisp alphaTest=0.5 + DoubleSide + NOT transparent (avoids WebGL depth-sorting glitches)
  const createMaterial = (extra) => {
    const mat = createToonMaterial("#FFFFFF", Object.assign({
      map,
      alphaMap,
      alphaTest: 0.5,
      transparent: false,
      side: THREE.DoubleSide
    }, extra || {}));
    return mat;
  };
  const bundle = {
    map,
    alphaMap,
    material: createMaterial(),
    createMaterial,
    dispose() {
      map.dispose();
      alphaMap.dispose();
    },
    userData: { kind: "wireMesh", type, size, seamless: true }
  };
  registerStoryTexture(key, bundle, size * size * 8 * 1.33);
  return bundle;
}

// 4. Seamless Ceramic Tile Texture
function createCeramicTileTex(opts) {
  const o = opts || {};
  const size = clampNum(Math.round(Number(o.size) || 256), 64, 1024);
  const cols = clampNum(Math.round(Number(o.cols) || 4), 2, 16);
  const rows = clampNum(Math.round(Number(o.rows) || 4), 2, 16);
  const tileHex = clampAlbedoHex(o.tileColor || "#E4E0D6");
  const groutHex = clampAlbedoHex(o.groutColor || "#949EA8");
  const seed = o.seed !== undefined ? o.seed : 404;
  const repeat = o.repeat !== undefined ? Number(o.repeat) : 2;
  const key = canonicalTexKey("ceramicTile", size, { cols, rows, tileHex, groutHex, seed, repeat });
  const hit = __storyTexCache.get(key);
  if (hit) return hit.tex;

  const c = makeCanvas(size, size);
  const g = c.getContext("2d");
  const rng = createSeededRng("tile_" + seed);
  const baseRgb = parseLooseColorRgb(tileHex, "#E4E0D6");
  g.fillStyle = groutHex;
  g.fillRect(0, 0, size, size);

  const tw = size / cols;
  const th = size / rows;
  const grout = Math.max(2, Math.round(size * 0.014));

  for (let r = 0; r < rows; r++) {
    for (let col = 0; col < cols; col++) {
      const jitter = (rng() - 0.5) * 0.05;
      const tr = clampNum(baseRgb[0] + jitter, 0.05, 0.89);
      const tg = clampNum(baseRgb[1] + jitter, 0.05, 0.89);
      const tb = clampNum(baseRgb[2] + jitter, 0.05, 0.89);
      const x = col * tw + grout * 0.5;
      const y = r * th + grout * 0.5;
      const w = tw - grout;
      const h = th - grout;
      g.fillStyle = rgbToHexString(tr, tg, tb);
      g.fillRect(x, y, w, h);
      // Soft bevel highlight on top/left tile edge
      g.fillStyle = "rgba(255,255,255,0.12)";
      g.fillRect(x, y, w, 2);
      g.fillStyle = "rgba(0,0,0,0.08)";
      g.fillRect(x, y + h - 2, w, 2);
    }
  }

  const tex = finalizeStoryCanvasTex(c, false, repeat, repeat);
  tex.userData = { kind: "ceramicTile", size, seamless: true };
  registerStoryTexture(key, tex, size * size * 4 * 1.33);
  return tex;
}

// 5. Seamless Wood Plank Texture
function createWoodPlankTex(opts) {
  const o = opts || {};
  const size = clampNum(Math.round(Number(o.size) || 256), 64, 1024);
  const planks = clampNum(Math.round(Number(o.planks) || 4), 2, 12);
  const baseHex = clampAlbedoHex(o.color || "#9E7048");
  const grainHex = clampAlbedoHex(o.grainColor || "#5D3B20");
  const seed = o.seed !== undefined ? o.seed : 505;
  const repeat = o.repeat !== undefined ? Number(o.repeat) : 2;
  const key = canonicalTexKey("woodPlank", size, { planks, baseHex, grainHex, seed, repeat });
  const hit = __storyTexCache.get(key);
  if (hit) return hit.tex;

  const c = makeCanvas(size, size);
  const g = c.getContext("2d");
  const rng = createSeededRng("woodplank_" + seed);
  const baseRgb = parseLooseColorRgb(baseHex, "#9E7048");
  const ph = size / planks;

  for (let p = 0; p < planks; p++) {
    const y0 = p * ph;
    const tint = (rng() - 0.5) * 0.07;
    g.fillStyle = rgbToHexString(baseRgb[0] + tint, baseRgb[1] + tint * 0.8, baseRgb[2] + tint * 0.6);
    g.fillRect(0, y0, size, ph);

    // Periodic seamless horizontal wood grain
    const freq = 2 + Math.floor(rng() * 3);
    const phase = rng() * Math.PI * 2;
    g.strokeStyle = grainHex;
    for (let s = 0; s < 10; s++) {
      const gy = y0 + ((s + 0.5) / 10) * ph;
      g.globalAlpha = 0.14 + rng() * 0.12;
      g.lineWidth = 1.2 + rng() * 1.4;
      g.beginPath();
      for (let x = 0; x <= size; x += 8) {
        const u = x / size;
        const wy = gy + Math.sin(u * Math.PI * 2 * freq + phase + s) * (ph * 0.06);
        if (x === 0) g.moveTo(x, wy);
        else g.lineTo(x, wy);
      }
      g.stroke();
    }
    g.globalAlpha = 1;

    // Plank seams
    g.fillStyle = "#3E2614";
    g.fillRect(0, y0, size, 2);
    const jointX = ((p * 0.37 + 0.25) % 1) * size;
    g.fillRect(jointX, y0, 2, ph);
  }

  const tex = finalizeStoryCanvasTex(c, false, repeat, repeat);
  tex.userData = { kind: "woodPlank", size, seamless: true };
  registerStoryTexture(key, tex, size * size * 4 * 1.33);
  return tex;
}

// 6. Seamless Stylized Animal / Sea Creature Fur & Shell Patterns (7 kinds)
function createFurPatternTex(kindInput, opts) {
  const kind = String(kindInput || "calico").toLowerCase().trim();
  const o = opts || {};
  const size = clampNum(Math.round(Number(o.size) || 256), 64, 1024);
  const seed = o.seed !== undefined ? o.seed : 606;
  const key = canonicalTexKey("furPattern_" + kind, size, { seed, base: o.baseColor || "" });
  const hit = __storyTexCache.get(key);
  if (hit) return hit.tex;

  const c = makeCanvas(size, size);
  const g = c.getContext("2d");
  const rng = createSeededRng("fur_" + kind + "_" + seed);

  const palettes = {
    tabby_orange: { base: "#DF8F48", stripe: "#A85620", accent: "#ECC99C" },
    calico: { base: "#ECE6D8", patch1: "#D97A36", patch2: "#2C303A" },
    tuxedo: { base: "#252932", chest: "#ECE8DF", accent: "#3C4250" },
    grey_stripe: { base: "#9BA3AE", stripe: "#565E6A", accent: "#C6CCD4" },
    white_soft: { base: "#EAE6DC", accent: "#D5CFC2" },
    fish_stripe: { base: "#E6833A", stripe: "#ECE8DE", dark: "#22262E" },
    shrimp_shell: { base: "#DC6A48", band: "#EFE4D0", dark: "#A84228" }
  };
  const pal = palettes[kind] || palettes.calico;
  g.fillStyle = clampAlbedoHex(o.baseColor || pal.base);
  g.fillRect(0, 0, size, size);

  if (kind === "calico") {
    // Symmetric organic orange & charcoal calico patches (wrapped seamlessly)
    const patches = [
      [0.20, 0.28, 0.16, pal.patch1],
      [0.80, 0.28, 0.16, pal.patch1],
      [0.32, 0.68, 0.14, pal.patch2],
      [0.68, 0.68, 0.14, pal.patch2],
      [0.50, 0.18, 0.12, pal.patch1],
      [0.14, 0.72, 0.11, pal.patch2],
      [0.86, 0.72, 0.11, pal.patch2]
    ];
    for (let i = 0; i < patches.length; i++) {
      const p = patches[i];
      drawWrappedCircle(g, size, p[0] * size, p[1] * size, p[2] * size, p[3], 0.94);
    }
  } else if (kind === "tabby_orange" || kind === "grey_stripe") {
    const bands = 8;
    for (let i = 0; i < bands; i++) {
      const y = (i / bands) * size;
      g.fillStyle = pal.stripe;
      g.globalAlpha = 0.62;
      g.beginPath();
      for (let x = 0; x <= size; x += 8) {
        const u = x / size;
        const wy = y + Math.sin(u * Math.PI * 2 * 2) * (size * 0.035);
        if (x === 0) g.moveTo(x, wy);
        else g.lineTo(x, wy);
      }
      g.lineTo(size, y + size * 0.045);
      g.lineTo(0, y + size * 0.045);
      g.closePath();
      g.fill();
    }
    g.globalAlpha = 1;
  } else if (kind === "tuxedo") {
    // Soft bib/chest oval in center
    drawWrappedCircle(g, size, size * 0.5, size * 0.62, size * 0.22, pal.chest, 0.96);
  } else if (kind === "fish_stripe") {
    // Clownfish / tropical vertical bands with dark edge trim
    const stripes = [0.22, 0.52, 0.80];
    for (let i = 0; i < stripes.length; i++) {
      const sx = stripes[i] * size;
      const sw = size * 0.095;
      g.fillStyle = pal.dark;
      g.fillRect(sx - sw * 0.62, 0, sw * 1.24, size);
      g.fillStyle = pal.stripe;
      g.fillRect(sx - sw * 0.45, 0, sw * 0.90, size);
    }
  } else if (kind === "shrimp_shell") {
    // Segmented translucent coral/cream banded shell rings
    const segs = 7;
    for (let i = 0; i < segs; i++) {
      const y = (i / segs) * size;
      g.fillStyle = pal.band;
      g.globalAlpha = 0.72;
      g.fillRect(0, y, size, (size / segs) * 0.34);
      g.fillStyle = pal.dark;
      g.globalAlpha = 0.45;
      g.fillRect(0, y + (size / segs) * 0.34, size, 2.5);
    }
    g.globalAlpha = 1;
  }

  // Soft painterly fur/scale micro-strokes (wrapped)
  for (let i = 0; i < Math.round(size * 1.6); i++) {
    const px = rng() * size;
    const py = rng() * size;
    g.fillStyle = rng() > 0.5 ? "rgba(255,255,255,0.08)" : "rgba(20,24,32,0.08)";
    g.fillRect(px, py, 2.5, 6);
  }

  const tex = finalizeStoryCanvasTex(c, false, 1, 1);
  tex.userData = { kind: "furPattern", subKind: kind, size, seamless: true };
  registerStoryTexture(key, tex, size * size * 4 * 1.33);
  return tex;
}

// 7. Stratified Soil / Seabed Cutaway Texture
function createSoilCutawayTex(opts) {
  const o = opts || {};
  const size = clampNum(Math.round(Number(o.size) || 256), 64, 1024);
  const topHex = clampAlbedoHex(o.topColor || "#9C7B52");
  const midHex = clampAlbedoHex(o.midColor || "#6E4D33");
  const deepHex = clampAlbedoHex(o.deepColor || "#3D2B22");
  const seed = o.seed !== undefined ? o.seed : 707;
  const key = canonicalTexKey("soilCutaway", size, { topHex, midHex, deepHex, seed });
  const hit = __storyTexCache.get(key);
  if (hit) return hit.tex;

  const c = makeCanvas(size, size);
  const g = c.getContext("2d");
  const rng = createSeededRng("soilcut_" + seed);

  // Stratified layers with periodic wavy boundaries (seamless horizontally)
  const layers = [
    { y0: 0.0, y1: 0.24, col: topHex },
    { y0: 0.24, y1: 0.62, col: midHex },
    { y0: 0.62, y1: 1.0, col: deepHex }
  ];
  g.fillStyle = deepHex;
  g.fillRect(0, 0, size, size);

  for (let li = 0; li < layers.length; li++) {
    const lay = layers[li];
    g.fillStyle = lay.col;
    g.beginPath();
    g.moveTo(0, lay.y1 * size);
    for (let x = 0; x <= size; x += 8) {
      const u = x / size;
      const wy = lay.y0 * size + (li === 0 ? 0 : Math.sin(u * Math.PI * 2 * 2 + li * 1.7) * size * 0.03);
      g.lineTo(x, wy);
    }
    g.lineTo(size, lay.y1 * size);
    g.closePath();
    g.fill();
  }

  // Embedded stones & pebbles (wrapped horizontally)
  for (let i = 0; i < 65; i++) {
    const px = rng() * size;
    const py = (0.14 + rng() * 0.80) * size;
    const r = 2 + rng() * 6.5;
    drawWrappedCircle(g, size, px, py, r, rng() > 0.5 ? "#57493E" : "#8E7B68", 0.55);
  }

  const tex = finalizeStoryCanvasTex(c, false, 1, 1);
  tex.userData = { kind: "soilCutaway", size, seamless: true };
  registerStoryTexture(key, tex, size * size * 4 * 1.33);
  return tex;
}

const STUDIO3D_TEX_API = Object.freeze({
  sandCaustics: createSandCausticsTex,
  cardboard: createCardboardTex,
  wireMesh: createWireMeshTex,
  ceramicTile: createCeramicTileTex,
  woodPlank: createWoodPlankTex,
  furPattern: createFurPatternTex,
  soilCutaway: createSoilCutawayTex,
  preload(specs) {
    if (!Array.isArray(specs)) return [];
    const out = [];
    for (let i = 0; i < specs.length; i++) {
      const sp = specs[i];
      if (!sp) continue;
      if (typeof sp === "string") {
        if (typeof this[sp] === "function") out.push(this[sp]());
      } else if (sp.kind && typeof this[sp.kind] === "function") {
        if (sp.kind === "furPattern") out.push(this.furPattern(sp.subKind || sp.pattern || "calico", sp.opts || sp));
        else out.push(this[sp.kind](sp.opts || sp));
      }
    }
    return out;
  },
  dispose() {
    __storyTexCache.forEach((entry) => {
      try {
        if (entry.tex && entry.tex.dispose) entry.tex.dispose();
      } catch (_) {}
    });
    __storyTexCache.clear();
    __storyTexEstBytes = 0;
  },
  stats() {
    return {
      count: __storyTexCache.size,
      estimatedMB: Number((__storyTexEstBytes / (1024 * 1024)).toFixed(2)),
      budgetMB: Number((STORY_TEX_MAX_BYTES / (1024 * 1024)).toFixed(2))
    };
  }
});

// =======================================================
// [P1] CUTAWAY BLOCK & SCENE DIORAMA KITS (studio3D.kit)
// =======================================================
function addCutawayBlockHelper(sceneObj, enableShadows, opts, tSec) {
  const o = opts || {};
  const w = Number(o.width || 6.0);
  const h = Number(o.height || 1.6);
  const d = Number(o.depth || 4.0);
  const pos = o.pos || [0, -h * 0.5, 0];
  const grp = new THREE.Group();

  const topTex = o.topKind === "soil"
    ? createSoilCutawayTex({ size: 256, seed: o.seed || 7 })
    : createSandCausticsTex({ size: 256, sandColor: o.sandColor || "#D6BE92", intensity: o.causticIntensity !== undefined ? o.causticIntensity : 0.28, seed: o.seed || 7 });
  if (typeof topTex.update === "function") topTex.update(tSec || 0);

  const sideTex = createSoilCutawayTex({
    size: 256,
    topColor: o.sandColor || "#C8AD82",
    midColor: o.midColor || "#75553A",
    deepColor: o.deepColor || "#3D2D24",
    seed: (o.seed || 7) + 3
  });

  const topMat = createToonMaterial("#FFFFFF", { map: topTex, steps: 3 });
  const sideMat = createToonMaterial("#FFFFFF", { map: sideTex, steps: 3 });
  const bottomMat = createToonMaterial("#2C221C", { steps: 2 });

  const materials = [sideMat, sideMat, topMat, bottomMat, sideMat, sideMat];
  const geo = new THREE.BoxGeometry(w, h, d);
  const block = new THREE.Mesh(geo, materials);
  block.receiveShadow = enableShadows;
  block.userData = { isGround: true, noOutline: true, __ephemeralGeo: true };
  grp.add(block);

  if (o.waterHeight && o.waterHeight > 0) {
    const wh = Number(o.waterHeight);
    const waterGeo = new THREE.BoxGeometry(w - 0.02, wh, d - 0.02);
    const waterMat = new THREE.MeshBasicMaterial({
      color: o.waterColor || "#1E88A8",
      transparent: true,
      opacity: clampNum(o.waterOpacity !== undefined ? o.waterOpacity : 0.22, 0.05, 0.45),
      depthWrite: false,
      side: THREE.DoubleSide
    });
    const waterMesh = new THREE.Mesh(waterGeo, waterMat);
    waterMesh.position.y = h * 0.5 + wh * 0.5;
    waterMesh.userData = { noOutline: true, __ephemeralGeo: true, __ephemeralMat: true };
    grp.add(waterMesh);
  }

  grp.position.set(pos[0], pos[1], pos[2]);
  sceneObj.add(grp);
  return grp;
}

function makeStudio3DKitApi(sceneObj, enableShadows, W, H, tSec) {
  return Object.freeze({
    room(opts) {
      const o = opts || {};
      const w = Number(o.width || 9);
      const h = Number(o.height || 5.5);
      const d = Number(o.depth || 8);
      const pos = o.pos || [0, 0, 0];
      const grp = new THREE.Group();

      const floorTex = o.floorStyle === "tile"
        ? createCeramicTileTex({ size: 256, repeat: 3, tileColor: o.floorColor || "#DDD7CA" })
        : createWoodPlankTex({ size: 256, repeat: 3, color: o.floorColor || "#9C714A" });
      const floorMat = createToonMaterial("#FFFFFF", { map: floorTex, steps: 3 });
      const floor = new THREE.Mesh(new THREE.PlaneGeometry(w, d), floorMat);
      floor.rotation.x = -Math.PI * 0.5;
      floor.receiveShadow = enableShadows;
      floor.userData = { isGround: true, noOutline: true, __ephemeralGeo: true };
      grp.add(floor);

      const wallMat = createToonMaterial(o.wallColor || "#E4D7C5", { steps: 3, shadowTint: "#4E4036" });
      const backWall = new THREE.Mesh(new THREE.PlaneGeometry(w, h), wallMat);
      backWall.position.set(0, h * 0.5, -d * 0.5);
      backWall.receiveShadow = enableShadows;
      backWall.userData = { isGround: true, noOutline: true, __ephemeralGeo: true };
      grp.add(backWall);

      const leftWall = new THREE.Mesh(new THREE.PlaneGeometry(d, h), wallMat);
      leftWall.rotation.y = Math.PI * 0.5;
      leftWall.position.set(-w * 0.5, h * 0.5, 0);
      leftWall.receiveShadow = enableShadows;
      leftWall.userData = { isGround: true, noOutline: true, __ephemeralGeo: true };
      grp.add(leftWall);

      // Baseboard trim
      const trimMat = createToonMaterial(o.trimColor || "#7C5A3E", { steps: 3 });
      const backTrim = new THREE.Mesh(new THREE.BoxGeometry(w, 0.24, 0.08), trimMat);
      backTrim.position.set(0, 0.12, -d * 0.5 + 0.04);
      backTrim.userData = { noOutline: true, __ephemeralGeo: true };
      grp.add(backTrim);

      const leftTrim = new THREE.Mesh(new THREE.BoxGeometry(0.08, 0.24, d), trimMat);
      leftTrim.position.set(-w * 0.5 + 0.04, 0.12, 0);
      leftTrim.userData = { noOutline: true, __ephemeralGeo: true };
      grp.add(leftTrim);

      // Stylized window light patch on back wall
      if (o.window !== false) {
        const frameMat = createToonMaterial("#F0E9DC", { steps: 2 });
        const glassMat = new THREE.MeshBasicMaterial({ color: o.windowColor || "#B9DCF2", toneMapped: false });
        const winPane = new THREE.Mesh(new THREE.PlaneGeometry(2.2, 2.0), glassMat);
        winPane.position.set(1.2, 2.8, -d * 0.5 + 0.03);
        winPane.userData = { noOutline: true, __ephemeralGeo: true, __ephemeralMat: true };
        grp.add(winPane);
        const barH = new THREE.Mesh(new THREE.BoxGeometry(2.32, 0.1, 0.08), frameMat);
        barH.position.set(1.2, 2.8, -d * 0.5 + 0.05);
        barH.userData = { noOutline: true, __ephemeralGeo: true };
        grp.add(barH);
        const barV = new THREE.Mesh(new THREE.BoxGeometry(0.1, 2.12, 0.08), frameMat);
        barV.position.set(1.2, 2.8, -d * 0.5 + 0.05);
        barV.userData = { noOutline: true, __ephemeralGeo: true };
        grp.add(barV);
      }

      grp.position.set(pos[0], pos[1], pos[2]);
      sceneObj.add(grp);
      return grp;
    },

    cardboardBox(opts) {
      const o = opts || {};
      const w = Number(o.width || 1.6);
      const h = Number(o.height || 1.0);
      const d = Number(o.depth || 1.4);
      const pos = o.pos || [0, 0, 0];
      const grp = new THREE.Group();
      const tex = createCardboardTex({ size: 256, color: o.color || "#BA9264", tape: o.tape !== false });
      const mat = createToonMaterial("#FFFFFF", { map: tex, steps: 3, side: THREE.DoubleSide });
      const tWall = 0.05;

      const addWall = (bw, bh, bd, px, py, pz) => {
        const m = new THREE.Mesh(new THREE.BoxGeometry(bw, bh, bd), mat);
        m.position.set(px, py, pz);
        m.castShadow = enableShadows;
        m.receiveShadow = enableShadows;
        m.userData.__ephemeralGeo = true;
        grp.add(m);
        return m;
      };
      addWall(w, tWall, d, 0, tWall * 0.5, 0);
      addWall(w, h, tWall, 0, h * 0.5, -d * 0.5 + tWall * 0.5);
      addWall(w, h, tWall, 0, h * 0.5, d * 0.5 - tWall * 0.5);
      addWall(tWall, h, d, -w * 0.5 + tWall * 0.5, h * 0.5, 0);
      addWall(tWall, h, d, w * 0.5 - tWall * 0.5, h * 0.5, 0);

      if (o.openFlaps !== false) {
        const flapL = new THREE.Mesh(new THREE.BoxGeometry(w * 0.45, tWall, d), mat);
        flapL.position.set(-w * 0.58, h + 0.14, 0);
        flapL.rotation.z = 0.48;
        flapL.userData.__ephemeralGeo = true;
        grp.add(flapL);

        const flapR = new THREE.Mesh(new THREE.BoxGeometry(w * 0.45, tWall, d), mat);
        flapR.position.set(w * 0.58, h + 0.14, 0);
        flapR.rotation.z = -0.48;
        flapR.userData.__ephemeralGeo = true;
        grp.add(flapR);
      }

      grp.position.set(pos[0], pos[1], pos[2]);
      if (o.rotY) grp.rotation.y = o.rotY;
      sceneObj.add(grp);
      return grp;
    },

    wireCage(opts) {
      const o = opts || {};
      const w = Number(o.width || 2.0);
      const h = Number(o.height || 1.6);
      const d = Number(o.depth || 1.6);
      const pos = o.pos || [0, 0, 0];
      const grp = new THREE.Group();
      const wire = createWireMeshTex({ size: 256, type: o.type || "square", cells: o.cells || 8, wireColor: o.wireColor || "#4E5968" });
      const panelMat = wire.createMaterial();
      const frameMat = createToonMaterial(o.frameColor || "#39424E", { steps: 3 });

      const addPanel = (pw, ph, px, py, pz, ry) => {
        const m = new THREE.Mesh(new THREE.PlaneGeometry(pw, ph), panelMat);
        m.position.set(px, py, pz);
        m.rotation.y = ry || 0;
        m.userData = { noOutline: true, __ephemeralGeo: true };
        grp.add(m);
      };
      addPanel(w, h, 0, h * 0.5, d * 0.5, 0);
      addPanel(w, h, 0, h * 0.5, -d * 0.5, 0);
      addPanel(d, h, -w * 0.5, h * 0.5, 0, Math.PI * 0.5);
      addPanel(d, h, w * 0.5, h * 0.5, 0, Math.PI * 0.5);

      // 4 vertical corner posts + top/bottom rim
      const r = 0.04;
      const corners = [[-1, -1], [1, -1], [-1, 1], [1, 1]];
      for (let i = 0; i < corners.length; i++) {
        const post = new THREE.Mesh(new THREE.CylinderGeometry(r, r, h, 8), frameMat);
        post.position.set(corners[i][0] * w * 0.5, h * 0.5, corners[i][1] * d * 0.5);
        post.userData.__ephemeralGeo = true;
        grp.add(post);
      }

      grp.position.set(pos[0], pos[1], pos[2]);
      sceneObj.add(grp);
      return grp;
    },

    aquarium(opts) {
      const o = opts || {};
      const block = addCutawayBlockHelper(sceneObj, enableShadows, Object.assign({
        width: 7.2,
        height: 1.4,
        depth: 4.8,
        waterHeight: 3.4,
        waterColor: "#1B7A96",
        waterOpacity: 0.18,
        causticIntensity: 0.30
      }, o), tSec);
      // Decorative underwater rocks
      const rockMat = createToonMaterial("#636B76", { steps: 3 });
      const rockPositions = [[-2.0, 0.24, -1.1, 0.55], [1.9, 0.22, -0.8, 0.48], [1.3, 0.15, 0.9, 0.32]];
      for (let i = 0; i < rockPositions.length; i++) {
        const rp = rockPositions[i];
        const rock = new THREE.Mesh(new THREE.DodecahedronGeometry(rp[3], 1), rockMat);
        rock.scale.set(1.25, 0.72, 1.0);
        rock.position.set(rp[0], 0.7 + rp[1], rp[2]);
        rock.userData.__ephemeralGeo = true;
        block.add(rock);
      }
      return block;
    },

    ground(opts) {
      const o = opts || {};
      const size = Number(o.size || 16);
      const style = String(o.style || "solid").toLowerCase();
      let mat;
      if (style === "wood" || style === "woodplank") {
        mat = createToonMaterial("#FFFFFF", { map: createWoodPlankTex({ size: 256, repeat: o.repeat || 4, color: o.color }), steps: 3 });
      } else if (style === "tile" || style === "ceramictile") {
        mat = createToonMaterial("#FFFFFF", { map: createCeramicTileTex({ size: 256, repeat: o.repeat || 4, tileColor: o.color }), steps: 3 });
      } else if (style === "sand" || style === "sandcaustics") {
        const stex = createSandCausticsTex({ size: 256, repeat: o.repeat || 3, sandColor: o.color });
        if (typeof stex.update === "function") stex.update(tSec || 0);
        mat = createToonMaterial("#FFFFFF", { map: stex, steps: 3 });
      } else {
        mat = createToonMaterial(o.color || "#6B8F67", { steps: 3 });
      }
      const mesh = new THREE.Mesh(new THREE.PlaneGeometry(size, size), mat);
      mesh.rotation.x = -Math.PI * 0.5;
      mesh.position.y = o.y !== undefined ? Number(o.y) : 0;
      mesh.receiveShadow = enableShadows;
      mesh.userData = { isGround: true, noOutline: true, __ephemeralGeo: true };
      sceneObj.add(mesh);
      return mesh;
    }
  });
}
