// =======================================================
// CODETOVIDEO STUDIO v11.5.0 — PHASE 7.2 MODULE B
// PRO EDITORIAL & KINETIC 2D ENGINE
// - Kinetic Typography: ktype.renderBlock (char/word/line, optical kerning,
//   clip-mask reveal, spring easing, cached metrics, real Audio SoA sync)
// - Swiss Archival Grid: layout.createGrid, layout.drawBlueprintGuides,
//   layout.drawSpecimenCaption
// - Vector Trim Path & Topology-Aware Morph: vec2d.drawTrimPath,
//   vec2d.morphPaths, vec2d.drawOrganicInkStroke
// - Optical Compositing & Liquid Glass: fx.motionBlurPass, fx.prismEdge,
//   fx.liquidGlassCard (with clean Canvas 2D state isolation)
// =======================================================

const V115_GOLDEN_RATIO = 1.61803398875;

const V115_OPTICAL_KERN_PAIRS = Object.freeze({
  AV: -0.065, VA: -0.065, AW: -0.055, WA: -0.055, AT: -0.055, TA: -0.055,
  AY: -0.060, YA: -0.060, LT: -0.055, LY: -0.055, To: -0.045, Tr: -0.040,
  Te: -0.040, Ta: -0.045, Ty: -0.045, Va: -0.045, Ve: -0.045, Vo: -0.045,
  We: -0.035, Wa: -0.035, Wo: -0.035, Yo: -0.045, Ya: -0.045, Ye: -0.045,
  FA: -0.050, PA: -0.055, KO: -0.025, RO: -0.020, fi: -0.025, fl: -0.025
});

const V115_OFFLINE_FONT_STACK = Object.freeze({
  sans: '"Plus Jakarta Sans", "Inter", sans-serif',
  editorial: '"Playfair Display", "Instrument Serif", Georgia, serif',
  serif: '"Instrument Serif", "Playfair Display", Georgia, serif',
  mono: '"JetBrains Mono", monospace',
  inter: '"Inter", "Plus Jakarta Sans", sans-serif'
});

const __v115TextMeasureCache = new Map();
const V115_MAX_TEXT_CACHE = 4096;

function v115MeasureTextCached(ctx, font, text) {
  const key = `${font}|${text}`;
  const cached = __v115TextMeasureCache.get(key);
  if (cached !== undefined) return cached;
  if (__v115TextMeasureCache.size >= V115_MAX_TEXT_CACHE) {
    __v115TextMeasureCache.clear();
  }
  let w = text.length * 10;
  try {
    if (ctx && typeof ctx.measureText === "function") {
      ctx.font = font;
      const m = ctx.measureText(text);
      if (m && Number.isFinite(m.width)) w = m.width;
    }
  } catch (_) {}
  __v115TextMeasureCache.set(key, w);
  return w;
}

function v115ResolveFontFamily(fontOpt) {
  if (!fontOpt) return V115_OFFLINE_FONT_STACK.sans;
  const k = String(fontOpt).trim().toLowerCase();
  if (V115_OFFLINE_FONT_STACK[k]) return V115_OFFLINE_FONT_STACK[k];
  return String(fontOpt);
}

function v115SpringEase(u, overshoot) {
  const x = clampNum(Number(u), 0, 1);
  if (x <= 0) return 0;
  if (x >= 1) return 1;
  const ov = clampNum(Number(overshoot ?? 0.14), 0, 0.5);
  const decay = Math.exp(-6.2 * x);
  return 1 - decay * Math.cos(x * Math.PI * (2.2 + ov * 4));
}

function v115ReadAudioSyncMod(audioSync, tSec) {
  if (!audioSync || audioSync === false) {
    return { scaleBoost: 0, liftY: 0, glowBoost: 0, active: false, value: 0, source: "none", mode: "none" };
  }
  const cfg = typeof audioSync === "object" ? audioSync : { source: "vo", mode: "energy", intensity: 0.25 };
  const source = String(cfg.source || "vo").toLowerCase();
  const mode = String(cfg.mode || "energy").toLowerCase();
  const intensity = clampNum(Number(cfg.intensity ?? 0.25), 0, 1.5);
  const react = typeof globalThis !== "undefined" ? globalThis.__currentAudioReact : null;
  let val = 0;

  if (react && typeof react === "object") {
    if (mode === "mouthopen") {
      if (typeof react.mouthOpen === "function") val = Number(react.mouthOpen(source === "bgm" ? "bgm" : "vo")) || 0;
      else if (typeof react.energy === "function") val = Number(react.energy(source)) || 0;
    } else if (mode === "beatpulse") {
      if (typeof react.beatPulse === "function") val = Number(react.beatPulse(source === "vo" ? "vo" : "bgm")) || 0;
      else if (typeof react.energy === "function") val = Number(react.energy(source)) || 0;
    } else {
      if (typeof react.energy === "function") val = Number(react.energy(source)) || 0;
      else if (typeof react.rms === "function") val = Number(react.rms(source)) || 0;
    }
  }

  val = clampNum(Number.isFinite(val) ? val : 0, 0, 1.5);
  return {
    active: true,
    source,
    mode,
    value: val,
    scaleBoost: val * intensity * 0.14,
    liftY: -val * intensity * 8,
    glowBoost: val * intensity
  };
}

function v115SafeCanvasRun(ctx, fn) {
  if (typeof withIsolatedCanvas2D === "function") {
    return withIsolatedCanvas2D(ctx, fn);
  }
  ctx.save();
  try {
    return fn();
  } finally {
    ctx.restore();
  }
}

// =======================================================
// 1. KINETIC TYPOGRAPHY (ktype.renderBlock)
// =======================================================

function ktypeRenderBlock(ctx, opts) {
  if (!ctx || typeof ctx.fillText !== "function") {
    v115Throw("E_KTYPE_INVALID_CTX", "ktype.renderBlock requires a valid Canvas 2D context.");
  }
  const o = opts && typeof opts === "object" ? opts : {};
  const text = String(o.text ?? "");
  if (!text.trim()) {
    return { drawn: false, tokenCount: 0, mode: String(o.mode || "word"), bounds: { x: 0, y: 0, width: 0, height: 0 }, audioSync: null };
  }

  const mode = String(o.mode || "word").trim().toLowerCase();
  if (mode !== "char" && mode !== "word" && mode !== "line") {
    v115Throw("E_KTYPE_INVALID_MODE", `Unsupported ktype mode '${o.mode}'. Expected 'char', 'word', or 'line'.`);
  }

  const x = Number(o.x ?? 80);
  const y = Number(o.y ?? 200);
  const maxWidth = Math.max(40, Number(o.maxWidth ?? (ctx.canvas ? ctx.canvas.width * 0.82 : 800)));
  const fontSize = clampNum(Number(o.fontSize ?? o.size ?? 64), 10, 320);
  const fontWeight = String(o.fontWeight ?? o.weight ?? "700");
  const fontStyle = String(o.fontStyle ?? "normal");
  const fontFamily = v115ResolveFontFamily(o.fontFamily || o.font || "editorial");
  const lineHeight = Number(o.lineHeight ?? fontSize * 1.14);
  const letterSpacing = Number(o.letterSpacing ?? o.tracking ?? 0);
  const opticalKerning = o.opticalKerning !== false;
  const align = String(o.align || "left").toLowerCase();
  const color = String(o.color || "#F5F2EB");
  const accentColor = o.accentColor ? String(o.accentColor) : null;
  const accentWords = new Set((Array.isArray(o.accentWords) ? o.accentWords : []).map((w) => String(w).toLowerCase()));
  const clipReveal = o.clipReveal !== false;
  const tSec = Number(o.t ?? 0);
  const enterStart = Number(o.startTime ?? o.enterStart ?? 0);
  const enterDuration = Math.max(0.05, Number(o.enterDuration ?? 0.55));
  const exitStart = o.exitTime !== undefined ? Number(o.exitTime) : (o.exitStart !== undefined ? Number(o.exitStart) : Infinity);
  const exitDuration = Math.max(0.05, Number(o.exitDuration ?? 0.35));
  const stagger = Math.max(0, Number(o.stagger ?? (mode === "char" ? 0.025 : (mode === "word" ? 0.065 : 0.12))));
  const slideOffsetY = Number(o.slideY ?? fontSize * 0.65);
  const baseAlpha = clampNum(Number(o.alpha ?? 1), 0, 1);
  const overshoot = clampNum(Number(o.overshoot ?? 0.12), 0, 0.45);
  const audioMod = v115ReadAudioSyncMod(o.audioSync, tSec);

  const fontSpec = `${fontStyle} ${fontWeight} ${fontSize}px ${fontFamily}`;

  // Word-wrap into lines deterministically using cached metrics
  const rawParagraphs = text.split(/\r?\n/);
  const lines = [];
  for (let p = 0; p < rawParagraphs.length; p++) {
    const words = rawParagraphs[p].split(/\s+/).filter(Boolean);
    if (words.length === 0) {
      lines.push("");
      continue;
    }
    let current = words[0];
    for (let i = 1; i < words.length; i++) {
      const cand = current + " " + words[i];
      const candW = v115MeasureTextCached(ctx, fontSpec, cand) + Math.max(0, cand.length - 1) * letterSpacing;
      if (candW <= maxWidth) {
        current = cand;
      } else {
        lines.push(current);
        current = words[i];
      }
    }
    lines.push(current);
  }

  let tokenIndex = 0;
  let minX = Infinity, minY = Infinity, maxX = -Infinity, maxY = -Infinity;

  function measureCharAdvance(str, idx) {
    const ch = str[idx];
    let adv = v115MeasureTextCached(ctx, fontSpec, ch) + letterSpacing;
    if (opticalKerning && idx + 1 < str.length) {
      const pair = ch + str[idx + 1];
      if (V115_OPTICAL_KERN_PAIRS[pair]) {
        adv += V115_OPTICAL_KERN_PAIRS[pair] * fontSize;
      }
    }
    return adv;
  }

  function measureLineWidth(str) {
    if (!str) return 0;
    let total = 0;
    for (let i = 0; i < str.length; i++) {
      total += measureCharAdvance(str, i);
    }
    return total;
  }

  function computeTokenAnim(idx) {
    const localIn = clampNum((tSec - (enterStart + idx * stagger)) / enterDuration, 0, 1);
    const inEase = v115SpringEase(localIn, overshoot);
    let outEase = 1;
    if (Number.isFinite(exitStart) && tSec >= exitStart) {
      const localOut = clampNum((tSec - (exitStart + idx * stagger * 0.5)) / exitDuration, 0, 1);
      outEase = 1 - (localOut * localOut * (3 - 2 * localOut));
    }
    const alpha = clampNum(baseAlpha * clampNum(localIn * 1.6, 0, 1) * outEase, 0, 1);
    const dy = (1 - inEase) * slideOffsetY + (1 - outEase) * (-slideOffsetY * 0.45) + audioMod.liftY;
    const scale = (0.94 + 0.06 * inEase) * (1 + audioMod.scaleBoost);
    return { alpha, dy, scale, progress: inEase * outEase };
  }

  v115SafeCanvasRun(ctx, () => {
    ctx.font = fontSpec;
    ctx.textBaseline = "top";
    ctx.textAlign = "left";
    ctx.globalCompositeOperation = "source-over";

    // Optional editorial eyebrow / kicker hierarchy above main block
    let blockStartY = y;
    if (o.eyebrow) {
      const ebSize = Math.max(11, Math.round(fontSize * 0.24));
      const ebFont = `600 ${ebSize}px ${V115_OFFLINE_FONT_STACK.mono}`;
      const ebAnim = computeTokenAnim(0);
      ctx.save();
      ctx.font = ebFont;
      ctx.fillStyle = String(o.eyebrowColor || accentColor || color);
      ctx.globalAlpha = ebAnim.alpha * 0.78;
      const ebText = String(o.eyebrow).toUpperCase();
      const ebW = v115MeasureTextCached(ctx, ebFont, ebText);
      const ebX = align === "center" ? x - ebW * 0.5 : (align === "right" ? x - ebW : x);
      ctx.fillText(ebText, ebX, blockStartY - ebSize * 1.55 + ebAnim.dy * 0.35);
      ctx.restore();
      minY = Math.min(minY, blockStartY - ebSize * 1.55);
      minX = Math.min(minX, ebX);
      maxX = Math.max(maxX, ebX + ebW);
    }

    for (let li = 0; li < lines.length; li++) {
      const lineStr = lines[li];
      const lineW = measureLineWidth(lineStr);
      const lineX = align === "center" ? x - lineW * 0.5 : (align === "right" ? x - lineW : x);
      const lineY = blockStartY + li * lineHeight;

      minX = Math.min(minX, lineX);
      minY = Math.min(minY, lineY);
      maxX = Math.max(maxX, lineX + lineW);
      maxY = Math.max(maxY, lineY + lineHeight);

      ctx.save();
      if (clipReveal) {
        ctx.beginPath();
        ctx.rect(lineX - fontSize * 0.2, lineY - fontSize * 0.15, lineW + fontSize * 0.4, lineHeight + fontSize * 0.25);
        ctx.clip();
      }

      if (mode === "line") {
        const anim = computeTokenAnim(tokenIndex++);
        if (anim.alpha > 0.004) {
          ctx.globalAlpha = anim.alpha;
          ctx.fillStyle = color;
          ctx.translate(lineX, lineY + anim.dy);
          if (Math.abs(anim.scale - 1) > 0.001) ctx.scale(anim.scale, anim.scale);
          let cx = 0;
          for (let ci = 0; ci < lineStr.length; ci++) {
            ctx.fillText(lineStr[ci], cx, 0);
            cx += measureCharAdvance(lineStr, ci);
          }
        }
      } else if (mode === "word") {
        const parts = lineStr.split(/(\s+)/);
        let cx = lineX;
        for (let pi = 0; pi < parts.length; pi++) {
          const part = parts[pi];
          if (!part) continue;
          const partW = measureLineWidth(part);
          if (/^\s+$/.test(part)) {
            cx += partW;
            continue;
          }
          const anim = computeTokenAnim(tokenIndex++);
          if (anim.alpha > 0.004) {
            const cleanWord = part.replace(/[^a-zA-Z0-9_-]/g, "").toLowerCase();
            const useAccent = accentColor && accentWords.has(cleanWord);
            ctx.save();
            ctx.globalAlpha = anim.alpha;
            ctx.fillStyle = useAccent ? accentColor : color;
            ctx.translate(cx + partW * 0.5, lineY + lineHeight * 0.5 + anim.dy);
            if (Math.abs(anim.scale - 1) > 0.001) ctx.scale(anim.scale, anim.scale);
            let localX = -partW * 0.5;
            for (let ci = 0; ci < part.length; ci++) {
              ctx.fillText(part[ci], localX, -lineHeight * 0.5);
              localX += measureCharAdvance(part, ci);
            }
            ctx.restore();
          }
          cx += partW;
        }
      } else {
        // mode === "char"
        let cx = lineX;
        for (let ci = 0; ci < lineStr.length; ci++) {
          const ch = lineStr[ci];
          const adv = measureCharAdvance(lineStr, ci);
          if (ch !== " ") {
            const anim = computeTokenAnim(tokenIndex++);
            if (anim.alpha > 0.004) {
              ctx.save();
              ctx.globalAlpha = anim.alpha;
              ctx.fillStyle = color;
              ctx.translate(cx + adv * 0.5, lineY + lineHeight * 0.5 + anim.dy);
              if (Math.abs(anim.scale - 1) > 0.001) ctx.scale(anim.scale, anim.scale);
              ctx.fillText(ch, -adv * 0.5, -lineHeight * 0.5);
              ctx.restore();
            }
          }
          cx += adv;
        }
      }
      ctx.restore();
    }

    if (o.markHud !== false && typeof __studioLayerState !== "undefined") {
      __studioLayerState.markHud();
    }
  });

  const bounds = {
    x: Number.isFinite(minX) ? Math.round(minX) : Math.round(x),
    y: Number.isFinite(minY) ? Math.round(minY) : Math.round(y),
    width: Number.isFinite(maxX - minX) ? Math.max(0, Math.round(maxX - minX)) : 0,
    height: Number.isFinite(maxY - minY) ? Math.max(0, Math.round(maxY - minY)) : 0
  };

  return {
    drawn: true,
    mode,
    tokenCount: tokenIndex,
    lines,
    bounds,
    audioSync: audioMod
  };
}

const V115_KTYPE_NAMESPACE = Object.freeze({
  renderBlock: ktypeRenderBlock,
  fonts: V115_OFFLINE_FONT_STACK
});

// =======================================================
// 2. SWISS ARCHIVAL GRID (layout.*)
// =======================================================

function layoutCreateGrid(W, H, opts) {
  const width = Number(W);
  const height = Number(H);
  if (!Number.isFinite(width) || width < 16 || !Number.isFinite(height) || height < 16) {
    v115Throw("E_LAYOUT_INVALID_DIMENSIONS", `layout.createGrid requires finite W and H >= 16, got ${W}x${H}.`);
  }

  const o = opts && typeof opts === "object" ? opts : {};
  const isPortrait = height >= width;
  const aspect = width / height;
  const columns = clampNum(Math.round(Number(o.columns ?? (isPortrait ? 6 : 12))), 1, 24);
  const rows = clampNum(Math.round(Number(o.rows ?? (isPortrait ? 12 : 8))), 1, 24);

  // Composition-relative safe zones (9:16 social vs 16:9 cinema vs 1:1 editorial)
  const safeTopFrac = isPortrait ? 0.11 : 0.08;
  const safeBottomFrac = isPortrait ? 0.15 : 0.09;
  const safeSideFrac = isPortrait ? 0.07 : 0.065;

  const marginX = Number(o.marginX ?? Math.round(width * safeSideFrac));
  const marginTop = Number(o.marginTop ?? Math.round(height * safeTopFrac));
  const marginBottom = Number(o.marginBottom ?? Math.round(height * safeBottomFrac));
  const gutter = Math.max(0, Number(o.gutter ?? Math.round(Math.min(width, height) * 0.018)));
  const baseline = Math.max(4, Number(o.baseline ?? Math.round(Math.min(width, height) / 135)));

  const contentX = marginX;
  const contentY = marginTop;
  const contentW = Math.max(16, width - marginX * 2);
  const contentH = Math.max(16, height - marginTop - marginBottom);
  const colWidth = (contentW - gutter * (columns - 1)) / columns;
  const rowHeight = (contentH - gutter * (rows - 1)) / rows;

  const colEdges = [];
  for (let c = 0; c < columns; c++) {
    const cx = contentX + c * (colWidth + gutter);
    colEdges.push(Object.freeze({ index: c, x: cx, right: cx + colWidth, width: colWidth }));
  }

  const safeZone = Object.freeze({
    left: contentX,
    top: contentY,
    right: width - marginX,
    bottom: height - marginBottom,
    width: contentW,
    height: contentH
  });

  const thirds = Object.freeze({
    x1: width / 3,
    x2: (width * 2) / 3,
    y1: height / 3,
    y2: (height * 2) / 3
  });

  const phiInv = 1 / V115_GOLDEN_RATIO;
  const golden = Object.freeze({
    ratio: V115_GOLDEN_RATIO,
    xMinor: width * (1 - phiInv),
    xMajor: width * phiInv,
    yMinor: height * (1 - phiInv),
    yMajor: height * phiInv
  });

  function col(startCol, spanCols) {
    const sc = clampNum(Math.round(Number(startCol) || 0), 0, columns - 1);
    const sp = clampNum(Math.round(Number(spanCols) || 1), 1, columns - sc);
    const x = contentX + sc * (colWidth + gutter);
    const w = sp * colWidth + (sp - 1) * gutter;
    return { x, width: w, right: x + w };
  }

  function row(startRow, spanRows) {
    const sr = clampNum(Math.round(Number(startRow) || 0), 0, rows - 1);
    const sp = clampNum(Math.round(Number(spanRows) || 1), 1, rows - sr);
    const y = contentY + sr * (rowHeight + gutter);
    const h = sp * rowHeight + (sp - 1) * gutter;
    return { y, height: h, bottom: y + h };
  }

  function cell(startCol, startRow, spanCols, spanRows) {
    const c = col(startCol, spanCols || 1);
    const r = row(startRow, spanRows || 1);
    return { x: c.x, y: r.y, width: c.width, height: r.height, right: c.right, bottom: r.bottom };
  }

  return Object.freeze({
    kind: "swiss_archival_grid",
    W: width,
    H: height,
    aspect,
    isPortrait,
    columns,
    rows,
    gutter,
    baseline,
    colWidth,
    rowHeight,
    colEdges: Object.freeze(colEdges),
    safeZone,
    thirds,
    golden,
    col,
    row,
    cell
  });
}

function layoutDrawBlueprintGuides(ctx, grid, opts) {
  if (!ctx || typeof ctx.beginPath !== "function") {
    v115Throw("E_LAYOUT_INVALID_CTX", "layout.drawBlueprintGuides requires a valid Canvas 2D context.");
  }
  if (!grid || grid.kind !== "swiss_archival_grid") {
    v115Throw("E_LAYOUT_INVALID_GRID", "layout.drawBlueprintGuides requires a grid from layout.createGrid().");
  }

  const o = opts && typeof opts === "object" ? opts : {};
  const color = String(o.color || "rgba(235, 228, 212, 0.22)");
  const accentColor = String(o.accentColor || "rgba(218, 165, 92, 0.38)");
  const lineWidth = clampNum(Number(o.lineWidth ?? 1), 0.5, 4);
  const showColumns = o.showColumns !== false;
  const showGolden = o.showGolden !== false;
  const showThirds = !!o.showThirds;
  const showCropMarks = o.showCropMarks !== false;
  const showBaseline = !!o.showBaseline;

  v115SafeCanvasRun(ctx, () => {
    ctx.strokeStyle = color;
    ctx.lineWidth = lineWidth;

    // Outer safe-zone frame
    ctx.strokeRect(grid.safeZone.left, grid.safeZone.top, grid.safeZone.width, grid.safeZone.height);

    // Editorial columns
    if (showColumns) {
      ctx.beginPath();
      for (let i = 0; i < grid.colEdges.length; i++) {
        const ce = grid.colEdges[i];
        ctx.moveTo(ce.x, grid.safeZone.top);
        ctx.lineTo(ce.x, grid.safeZone.bottom);
        ctx.moveTo(ce.right, grid.safeZone.top);
        ctx.lineTo(ce.right, grid.safeZone.bottom);
      }
      ctx.stroke();
    }

    // Baseline rhythm
    if (showBaseline) {
      ctx.save();
      ctx.globalAlpha = 0.45;
      ctx.beginPath();
      const step = Math.max(12, grid.baseline * 4);
      for (let y = grid.safeZone.top; y <= grid.safeZone.bottom; y += step) {
        ctx.moveTo(grid.safeZone.left, y);
        ctx.lineTo(grid.safeZone.right, y);
      }
      ctx.stroke();
      ctx.restore();
    }

    // Golden ratio lines
    if (showGolden) {
      ctx.save();
      ctx.strokeStyle = accentColor;
      if (typeof ctx.setLineDash === "function") ctx.setLineDash([6, 6]);
      ctx.beginPath();
      ctx.moveTo(grid.golden.xMajor, 0);
      ctx.lineTo(grid.golden.xMajor, grid.H);
      ctx.moveTo(0, grid.golden.yMajor);
      ctx.lineTo(grid.W, grid.golden.yMajor);
      ctx.stroke();
      ctx.restore();
    }

    // Rule of thirds
    if (showThirds) {
      ctx.save();
      ctx.strokeStyle = accentColor;
      ctx.beginPath();
      ctx.moveTo(grid.thirds.x1, 0); ctx.lineTo(grid.thirds.x1, grid.H);
      ctx.moveTo(grid.thirds.x2, 0); ctx.lineTo(grid.thirds.x2, grid.H);
      ctx.moveTo(0, grid.thirds.y1); ctx.lineTo(grid.W, grid.thirds.y1);
      ctx.moveTo(0, grid.thirds.y2); ctx.lineTo(grid.W, grid.thirds.y2);
      ctx.stroke();
      ctx.restore();
    }

    // Archival registration crosshairs at safe-zone corners
    if (showCropMarks) {
      const m = Math.max(10, Math.round(Math.min(grid.W, grid.H) * 0.018));
      const corners = [
        [grid.safeZone.left, grid.safeZone.top],
        [grid.safeZone.right, grid.safeZone.top],
        [grid.safeZone.left, grid.safeZone.bottom],
        [grid.safeZone.right, grid.safeZone.bottom]
      ];
      ctx.strokeStyle = accentColor;
      ctx.lineWidth = Math.max(1, lineWidth * 1.25);
      ctx.beginPath();
      for (let i = 0; i < corners.length; i++) {
        const [cx, cy] = corners[i];
        ctx.moveTo(cx - m, cy); ctx.lineTo(cx + m, cy);
        ctx.moveTo(cx, cy - m); ctx.lineTo(cx, cy + m);
      }
      ctx.stroke();
    }
  });

  return { drawn: true, safeZone: grid.safeZone };
}

function layoutDrawSpecimenCaption(ctx, grid, opts) {
  if (!ctx || typeof ctx.fillText !== "function") {
    v115Throw("E_LAYOUT_INVALID_CTX", "layout.drawSpecimenCaption requires a valid Canvas 2D context.");
  }
  if (!grid || grid.kind !== "swiss_archival_grid") {
    v115Throw("E_LAYOUT_INVALID_GRID", "layout.drawSpecimenCaption requires a grid from layout.createGrid().");
  }

  const o = opts && typeof opts === "object" ? opts : {};
  const plateId = String(o.plateId || o.catalog || "PLATE IV · NO. 014");
  const title = String(o.title || "Monstera Deliciosa");
  const latin = String(o.latin || o.subtitle || "Araceae — Botanical Archival Study");
  const meta = String(o.meta || "SCALE 1:1 · ARCHIVE EDITION");
  const position = String(o.position || "bottom-left").toLowerCase();
  const color = String(o.color || "#F2EDE2");
  const accentColor = String(o.accentColor || "#D5A863");
  const scaleUnit = Math.min(grid.W, grid.H) / 1080;

  const boxW = Math.min(grid.safeZone.width * 0.86, Number(o.width ?? grid.col(0, Math.min(4, grid.columns)).width));
  const titleSize = Math.max(18, Math.round(Number(o.titleSize ?? 34 * scaleUnit)));
  const subSize = Math.max(12, Math.round(Number(o.subtitleSize ?? 18 * scaleUnit)));
  const metaSize = Math.max(10, Math.round(Number(o.metaSize ?? 13 * scaleUnit)));
  const pad = Math.max(10, Math.round(16 * scaleUnit));
  const boxH = pad * 2 + metaSize * 1.6 + titleSize * 1.25 + subSize * 1.45 + metaSize * 1.4;

  let bx = grid.safeZone.left;
  let by = grid.safeZone.bottom - boxH;
  if (position.includes("right")) bx = grid.safeZone.right - boxW;
  if (position.includes("top")) by = grid.safeZone.top;
  if (Number.isFinite(Number(o.x))) bx = Number(o.x);
  if (Number.isFinite(Number(o.y))) by = Number(o.y);

  v115SafeCanvasRun(ctx, () => {
    ctx.globalAlpha = clampNum(Number(o.alpha ?? 1), 0, 1);
    if (o.backdrop !== false) {
      ctx.fillStyle = String(o.backdropColor || "rgba(12, 16, 14, 0.56)");
      ctx.fillRect(bx, by, boxW, boxH);
    }
    // Hairline archival top rule
    ctx.strokeStyle = accentColor;
    ctx.lineWidth = Math.max(1, 1.5 * scaleUnit);
    ctx.beginPath();
    ctx.moveTo(bx, by);
    ctx.lineTo(bx + boxW, by);
    ctx.stroke();

    let curY = by + pad;
    ctx.textAlign = "left";
    ctx.textBaseline = "top";

    ctx.font = `600 ${metaSize}px ${V115_OFFLINE_FONT_STACK.mono}`;
    ctx.fillStyle = accentColor;
    ctx.fillText(plateId.toUpperCase(), bx + pad, curY);
    curY += metaSize * 1.6;

    ctx.font = `700 ${titleSize}px ${V115_OFFLINE_FONT_STACK.editorial}`;
    ctx.fillStyle = color;
    ctx.fillText(title, bx + pad, curY);
    curY += titleSize * 1.25;

    ctx.font = `italic 400 ${subSize}px ${V115_OFFLINE_FONT_STACK.serif}`;
    ctx.fillStyle = color;
    ctx.globalAlpha = clampNum(Number(o.alpha ?? 1) * 0.85, 0, 1);
    ctx.fillText(latin, bx + pad, curY);
    curY += subSize * 1.45;

    ctx.font = `500 ${metaSize}px ${V115_OFFLINE_FONT_STACK.mono}`;
    ctx.globalAlpha = clampNum(Number(o.alpha ?? 1) * 0.65, 0, 1);
    ctx.fillText(meta, bx + pad, curY);

    if (typeof __studioLayerState !== "undefined") {
      __studioLayerState.markHud();
    }
  });

  return {
    drawn: true,
    bounds: { x: Math.round(bx), y: Math.round(by), width: Math.round(boxW), height: Math.round(boxH) }
  };
}

const V115_LAYOUT_NAMESPACE = Object.freeze({
  createGrid: layoutCreateGrid,
  drawBlueprintGuides: layoutDrawBlueprintGuides,
  drawSpecimenCaption: layoutDrawSpecimenCaption,
  GOLDEN_RATIO: V115_GOLDEN_RATIO
});

// =======================================================
// 3. VECTOR TRIM PATH, MORPH & ORGANIC INK (vec2d.*)
// =======================================================

function v115NormalizePathPoints(points, label) {
  if (!Array.isArray(points) || points.length < 2) {
    v115Throw("E_VEC2D_INVALID_PATH", `${label || "points"} must be an array of at least 2 points.`);
  }
  const out = new Array(points.length);
  for (let i = 0; i < points.length; i++) {
    const p = points[i];
    let x, y;
    if (Array.isArray(p) && p.length >= 2) {
      x = Number(p[0]); y = Number(p[1]);
    } else if (p && typeof p === "object") {
      x = Number(p.x); y = Number(p.y);
    } else {
      v115Throw("E_VEC2D_INVALID_POINT", `${label || "points"}[${i}] must be [x,y] or {x,y}.`);
    }
    if (!Number.isFinite(x) || !Number.isFinite(y)) {
      v115Throw("E_VEC2D_INVALID_POINT", `${label || "points"}[${i}] contains non-finite coordinates.`);
    }
    out[i] = { x, y };
  }
  return out;
}

function v115MeasurePolyline(pts, closed) {
  const segLens = [];
  const cum = [0];
  let total = 0;
  const limit = closed ? pts.length : pts.length - 1;
  for (let i = 0; i < limit; i++) {
    const a = pts[i];
    const b = pts[(i + 1) % pts.length];
    const d = Math.hypot(b.x - a.x, b.y - a.y);
    segLens.push(d);
    total += d;
    cum.push(total);
  }
  return { segLens, cum, total };
}

function v115SamplePolylineAtDist(pts, metrics, dist, closed) {
  if (metrics.total <= 1e-6) return { x: pts[0].x, y: pts[0].y };
  const target = clampNum(dist, 0, metrics.total);
  const segCount = metrics.segLens.length;
  for (let i = 0; i < segCount; i++) {
    const d0 = metrics.cum[i];
    const d1 = metrics.cum[i + 1];
    if (target <= d1 || i === segCount - 1) {
      const span = Math.max(1e-6, d1 - d0);
      const u = clampNum((target - d0) / span, 0, 1);
      const a = pts[i];
      const b = pts[(i + 1) % pts.length];
      return { x: lerpNum(a.x, b.x, u), y: lerpNum(a.y, b.y, u) };
    }
  }
  const last = closed ? pts[0] : pts[pts.length - 1];
  return { x: last.x, y: last.y };
}

function v115ResamplePathByArcLength(pts, sampleCount, closed) {
  const count = Math.max(2, sampleCount | 0);
  const metrics = v115MeasurePolyline(pts, closed);
  const resampled = new Array(count);
  const denom = closed ? count : (count - 1);
  for (let i = 0; i < count; i++) {
    const dist = (i / Math.max(1, denom)) * metrics.total;
    resampled[i] = v115SamplePolylineAtDist(pts, metrics, dist, closed);
  }
  return resampled;
}

function vec2dDrawTrimPath(ctx, points, startU, endU, opts) {
  if (!ctx || typeof ctx.beginPath !== "function") {
    v115Throw("E_VEC2D_INVALID_CTX", "vec2d.drawTrimPath requires a valid Canvas 2D context.");
  }
  const pts = v115NormalizePathPoints(points, "points");
  const o = opts && typeof opts === "object" ? opts : {};
  const closed = !!o.closed;
  const sU = clampNum(Number(startU ?? 0), 0, 1);
  const eU = clampNum(Number(endU ?? 1), 0, 1);
  const lo = Math.min(sU, eU);
  const hi = Math.max(sU, eU);

  const metrics = v115MeasurePolyline(pts, closed);
  if (hi - lo <= 1e-5 || metrics.total <= 1e-5) {
    return { drawn: false, lengthDrawn: 0, totalLength: metrics.total, pointCount: 0 };
  }

  const startDist = lo * metrics.total;
  const endDist = hi * metrics.total;
  const subPts = [v115SamplePolylineAtDist(pts, metrics, startDist, closed)];
  const segCount = metrics.segLens.length;
  for (let i = 1; i <= segCount; i++) {
    const d = metrics.cum[i];
    if (d > startDist + 1e-5 && d < endDist - 1e-5) {
      const p = pts[i % pts.length];
      subPts.push({ x: p.x, y: p.y });
    }
  }
  subPts.push(v115SamplePolylineAtDist(pts, metrics, endDist, closed));

  v115SafeCanvasRun(ctx, () => {
    ctx.strokeStyle = String(o.color || o.strokeStyle || "#F2EDE2");
    ctx.lineWidth = clampNum(Number(o.lineWidth ?? 3), 0.25, 120);
    ctx.lineCap = String(o.lineCap || "round");
    ctx.lineJoin = String(o.lineJoin || "round");
    ctx.globalAlpha = clampNum(Number(o.alpha ?? 1), 0, 1);
    if (Array.isArray(o.dash) && typeof ctx.setLineDash === "function") {
      ctx.setLineDash(o.dash);
    }
    ctx.beginPath();
    ctx.moveTo(subPts[0].x, subPts[0].y);
    for (let i = 1; i < subPts.length; i++) {
      ctx.lineTo(subPts[i].x, subPts[i].y);
    }
    ctx.stroke();

    if (o.headDot) {
      const tip = subPts[subPts.length - 1];
      ctx.fillStyle = String(o.headColor || o.color || "#F2EDE2");
      ctx.beginPath();
      ctx.arc(tip.x, tip.y, Number(o.headRadius ?? ctx.lineWidth * 1.35), 0, Math.PI * 2);
      ctx.fill();
    }
  });

  return {
    drawn: true,
    lengthDrawn: endDist - startDist,
    totalLength: metrics.total,
    pointCount: subPts.length,
    head: subPts[subPts.length - 1]
  };
}

function vec2dMorphPaths(pathA, pathB, t, opts) {
  const ptsA = v115NormalizePathPoints(pathA, "pathA");
  const ptsB = v115NormalizePathPoints(pathB, "pathB");
  const u = clampNum(Number(t ?? 0.5), 0, 1);
  const o = opts && typeof opts === "object" ? opts : {};
  const closed = !!o.closed;
  const sampleCount = clampNum(
    Math.round(Number(o.samples ?? Math.max(ptsA.length, ptsB.length, 32))),
    4,
    512
  );

  const resA = v115ResamplePathByArcLength(ptsA, sampleCount, closed);
  let resB = v115ResamplePathByArcLength(ptsB, sampleCount, closed);

  // Topology-aware alignment for closed paths: find minimal total squared vertex displacement
  // across cyclic shifts (and optional reversed winding) to prevent bow-tie twisting.
  let bestShift = 0;
  let reversed = false;
  if (closed) {
    let bestCost = Infinity;
    const revB = resB.slice().reverse();
    const candidates = [resB, revB];
    for (let dir = 0; dir < 2; dir++) {
      const cand = candidates[dir];
      for (let shift = 0; shift < sampleCount; shift++) {
        let cost = 0;
        for (let i = 0; i < sampleCount; i++) {
          const a = resA[i];
          const b = cand[(i + shift) % sampleCount];
          const dx = a.x - b.x;
          const dy = a.y - b.y;
          cost += dx * dx + dy * dy;
          if (cost >= bestCost) break;
        }
        if (cost < bestCost) {
          bestCost = cost;
          bestShift = shift;
          reversed = dir === 1;
        }
      }
    }
    const baseB = reversed ? revB : resB;
    const aligned = new Array(sampleCount);
    for (let i = 0; i < sampleCount; i++) {
      aligned[i] = baseB[(i + bestShift) % sampleCount];
    }
    resB = aligned;
  }

  const morphed = new Array(sampleCount);
  for (let i = 0; i < sampleCount; i++) {
    morphed[i] = {
      x: lerpNum(resA[i].x, resB[i].x, u),
      y: lerpNum(resA[i].y, resB[i].y, u)
    };
  }

  return {
    points: morphed,
    t: u,
    sampleCount,
    closed,
    alignedShift: bestShift,
    reversed
  };
}

function vec2dDrawOrganicInkStroke(ctx, points, opts) {
  if (!ctx || typeof ctx.beginPath !== "function") {
    v115Throw("E_VEC2D_INVALID_CTX", "vec2d.drawOrganicInkStroke requires a valid Canvas 2D context.");
  }
  const pts = v115NormalizePathPoints(points, "points");
  const o = opts && typeof opts === "object" ? opts : {};
  const seed = (Number(o.seed ?? 11580) | 0);
  const baseWidth = clampNum(Number(o.width ?? o.lineWidth ?? 5), 0.5, 80);
  const taper = clampNum(Number(o.taper ?? 0.65), 0, 0.95);
  const jitter = clampNum(Number(o.jitter ?? 0.9), 0, 12);
  const progress = clampNum(Number(o.progress ?? 1), 0, 1);
  const color = String(o.color || "#1E1C1A");
  const alpha = clampNum(Number(o.alpha ?? 0.94), 0, 1);

  if (progress <= 1e-4) {
    return { drawn: false, segmentsDrawn: 0 };
  }

  const denseCount = clampNum(Math.round(Number(o.samples ?? Math.max(24, pts.length * 4))), 8, 320);
  const sampled = v115ResamplePathByArcLength(pts, denseCount, false);
  const activeCount = Math.max(2, Math.round(sampled.length * progress));

  v115SafeCanvasRun(ctx, () => {
    ctx.strokeStyle = color;
    ctx.lineCap = "round";
    ctx.lineJoin = "round";
    ctx.globalAlpha = alpha;

    for (let i = 0; i < activeCount - 1; i++) {
      const u = i / Math.max(1, sampled.length - 1);
      const pressureEnv = Math.sin(u * Math.PI);
      const organicNoise = v115ValueNoise2D(u * 11.5, 0.5, seed) * 0.45 + 0.78;
      const w = Math.max(0.4, baseWidth * (1 - taper * (1 - pressureEnv)) * organicNoise);

      const jx0 = (v115ValueNoise2D(i * 0.7, 1.3, seed + 17) - 0.5) * jitter;
      const jy0 = (v115ValueNoise2D(i * 0.7, 3.7, seed + 31) - 0.5) * jitter;
      const jx1 = (v115ValueNoise2D((i + 1) * 0.7, 1.3, seed + 17) - 0.5) * jitter;
      const jy1 = (v115ValueNoise2D((i + 1) * 0.7, 3.7, seed + 31) - 0.5) * jitter;

      ctx.lineWidth = w;
      ctx.beginPath();
      ctx.moveTo(sampled[i].x + jx0, sampled[i].y + jy0);
      ctx.lineTo(sampled[i + 1].x + jx1, sampled[i + 1].y + jy1);
      ctx.stroke();
    }
  });

  return { drawn: true, segmentsDrawn: activeCount - 1, progress };
}

const V115_VEC2D_NAMESPACE = Object.freeze({
  drawTrimPath: vec2dDrawTrimPath,
  morphPaths: vec2dMorphPaths,
  drawOrganicInkStroke: vec2dDrawOrganicInkStroke
});

// =======================================================
// 4. OPTICAL COMPOSITING & LIQUID GLASS (fx.*)
// =======================================================

function fxMotionBlurPass(ctx, drawFn, opts) {
  if (!ctx || typeof ctx.save !== "function") {
    v115Throw("E_FX_INVALID_CTX", "fx.motionBlurPass requires a valid Canvas 2D context.");
  }
  if (typeof drawFn !== "function") {
    v115Throw("E_FX_INVALID_DRAWFN", "fx.motionBlurPass requires a drawFn(subT, sampleIndex, weight) callback.");
  }
  const o = opts && typeof opts === "object" ? opts : {};
  const fast = v115IsFastPlayback(o);
  const reqSamples = clampNum(Math.round(Number(o.samples ?? (fast ? 3 : 6))), 1, 16);
  const samples = fast ? Math.min(reqSamples, 3) : reqSamples;
  const shutterAngle = clampNum(Number(o.shutterAngle ?? 180), 0, 360);
  const fps = clampNum(Number(o.fps ?? 30), 1, 120);
  const baseT = Number(o.t ?? 0);
  const baseAlpha = clampNum(Number(o.alpha ?? 1), 0, 1);
  const spanSec = (shutterAngle / 360) * (1 / fps);

  const savedTransform = typeof ctx.getTransform === "function" ? ctx.getTransform() : null;
  const savedAlpha = ctx.globalAlpha;
  const savedComp = ctx.globalCompositeOperation;

  try {
    for (let i = 0; i < samples; i++) {
      const frac = samples === 1 ? 0 : (i / (samples - 1) - 0.5);
      const subT = baseT + frac * spanSec;
      const weight = 1 / samples;
      ctx.save();
      try {
        if (savedTransform && typeof ctx.setTransform === "function") {
          ctx.setTransform(savedTransform);
        }
        ctx.globalCompositeOperation = String(o.composite || "source-over");
        ctx.globalAlpha = clampNum(baseAlpha * (i === 0 ? 1 / Math.max(1, samples * 0.65) : 1 / (i + 1)), 0.04, 1);
        drawFn(subT, i, weight);
      } finally {
        ctx.restore();
      }
    }
  } finally {
    if (savedTransform && typeof ctx.setTransform === "function") {
      try { ctx.setTransform(savedTransform); } catch (_) {}
    }
    ctx.globalAlpha = savedAlpha;
    ctx.globalCompositeOperation = savedComp;
  }

  return { drawn: true, samples, shutterAngle, spanSec, qualityProfile: fast ? "FAST_PLAYBACK" : "REFERENCE" };
}

function fxPrismEdge(ctx, drawFn, opts) {
  if (!ctx || typeof ctx.save !== "function") {
    v115Throw("E_FX_INVALID_CTX", "fx.prismEdge requires a valid Canvas 2D context.");
  }
  if (typeof drawFn !== "function") {
    v115Throw("E_FX_INVALID_DRAWFN", "fx.prismEdge requires a drawFn(channelColor, offsetX, offsetY) callback.");
  }
  const o = opts && typeof opts === "object" ? opts : {};
  const offset = clampNum(Number(o.offset ?? 2.2), 0, 18);
  const angle = Number(o.angle ?? 0);
  const ox = Math.cos(angle) * offset;
  const oy = Math.sin(angle) * offset;
  const edgeAlpha = clampNum(Number(o.edgeAlpha ?? 0.28), 0.02, 0.75);
  const coreColor = String(o.coreColor || "#F5F2EB");

  v115SafeCanvasRun(ctx, () => {
    // Subtle cyan/warm chromatic fringe channels
    ctx.save();
    ctx.globalCompositeOperation = "screen";
    ctx.globalAlpha = edgeAlpha;
    ctx.translate(-ox, -oy);
    drawFn("rgba(90, 210, 255, 1)", -ox, -oy);
    ctx.restore();

    ctx.save();
    ctx.globalCompositeOperation = "screen";
    ctx.globalAlpha = edgeAlpha;
    ctx.translate(ox, oy);
    drawFn("rgba(255, 118, 92, 1)", ox, oy);
    ctx.restore();

    // Crisp unshifted core preserves typography legibility
    ctx.save();
    ctx.globalCompositeOperation = "source-over";
    ctx.globalAlpha = clampNum(Number(o.alpha ?? 1), 0, 1);
    drawFn(coreColor, 0, 0);
    ctx.restore();
  });

  return { drawn: true, offset, edgeAlpha };
}

function fxLiquidGlassCard(ctx, x, y, w, h, opts) {
  if (!ctx || typeof ctx.beginPath !== "function") {
    v115Throw("E_FX_INVALID_CTX", "fx.liquidGlassCard requires a valid Canvas 2D context.");
  }
  const nx = Number(x), ny = Number(y), nw = Number(w), nh = Number(h);
  if (!Number.isFinite(nx) || !Number.isFinite(ny) || !Number.isFinite(nw) || nw <= 0 || !Number.isFinite(nh) || nh <= 0) {
    v115Throw("E_FX_INVALID_BOUNDS", "fx.liquidGlassCard requires finite x, y and positive w, h.");
  }
  const o = opts && typeof opts === "object" ? opts : {};
  const radius = clampNum(Number(o.radius ?? Math.min(nw, nh) * 0.12), 0, Math.min(nw, nh) * 0.5);
  const tint = String(o.tint || "rgba(250, 248, 242, 0.14)");
  const darkTint = String(o.darkTint || "rgba(12, 18, 24, 0.36)");
  const borderColor = String(o.borderColor || "rgba(255, 255, 255, 0.42)");
  const specularStrength = clampNum(Number(o.specular ?? 0.32), 0, 0.85);
  const sheenAngle = Number(o.sheenAngle ?? 0.35);
  const alpha = clampNum(Number(o.alpha ?? 1), 0, 1);
  const frostTint = o.frost !== false;

  const traceRounded = () => {
    ctx.beginPath();
    if (typeof ctx.roundRect === "function") {
      ctx.roundRect(nx, ny, nw, nh, radius);
    } else {
      ctx.moveTo(nx + radius, ny);
      ctx.lineTo(nx + nw - radius, ny);
      ctx.quadraticCurveTo(nx + nw, ny, nx + nw, ny + radius);
      ctx.lineTo(nx + nw, ny + nh - radius);
      ctx.quadraticCurveTo(nx + nw, ny + nh, nx + nw - radius, ny + nh);
      ctx.lineTo(nx + radius, ny + nh);
      ctx.quadraticCurveTo(nx, ny + nh, nx, ny + nh - radius);
      ctx.lineTo(nx, ny + radius);
      ctx.quadraticCurveTo(nx, ny, nx + radius, ny);
      ctx.closePath();
    }
  };

  v115SafeCanvasRun(ctx, () => {
    ctx.globalAlpha = alpha;
    ctx.globalCompositeOperation = "source-over";

    // Soft grounded shadow behind card
    if (o.shadow !== false) {
      ctx.save();
      ctx.shadowColor = String(o.shadowColor || "rgba(4, 8, 14, 0.34)");
      ctx.shadowBlur = clampNum(Number(o.shadowBlur ?? 26), 0, 64);
      ctx.shadowOffsetY = Number(o.shadowOffsetY ?? 10);
      traceRounded();
      ctx.fillStyle = darkTint;
      ctx.fill();
      ctx.restore();
    }

    // Clip to card interior for mobile-safe frosted sheen & refraction highlights
    ctx.save();
    traceRounded();
    ctx.clip();

    // Base frosted translucent glass layer
    if (frostTint && typeof ctx.createLinearGradient === "function") {
      const grad = ctx.createLinearGradient(nx, ny, nx + nw * Math.cos(sheenAngle), ny + nh);
      grad.addColorStop(0, tint);
      grad.addColorStop(0.45, darkTint);
      grad.addColorStop(1, tint);
      ctx.fillStyle = grad;
    } else {
      ctx.fillStyle = darkTint;
    }
    ctx.fillRect(nx, ny, nw, nh);

    // Subtle specular liquid-glass diagonal sheen band
    if (specularStrength > 0 && typeof ctx.createLinearGradient === "function") {
      const spec = ctx.createLinearGradient(nx, ny, nx + nw * 0.65, ny + nh * 0.55);
      spec.addColorStop(0, `rgba(255, 255, 255, ${(specularStrength * 0.85).toFixed(3)})`);
      spec.addColorStop(0.28, `rgba(255, 255, 255, ${(specularStrength * 0.22).toFixed(3)})`);
      spec.addColorStop(0.65, "rgba(255, 255, 255, 0.0)");
      spec.addColorStop(1, `rgba(220, 238, 255, ${(specularStrength * 0.16).toFixed(3)})`);
      ctx.fillStyle = spec;
      ctx.fillRect(nx, ny, nw, nh);
    }

    // Inner top-edge refraction highlight
    ctx.strokeStyle = `rgba(255, 255, 255, ${(specularStrength * 0.95).toFixed(3)})`;
    ctx.lineWidth = 1.5;
    ctx.beginPath();
    ctx.moveTo(nx + radius, ny + 1);
    ctx.lineTo(nx + nw - radius, ny + 1);
    ctx.stroke();

    ctx.restore();

    // Crisp specular border rim
    traceRounded();
    ctx.strokeStyle = borderColor;
    ctx.lineWidth = clampNum(Number(o.borderWidth ?? 1.25), 0.5, 4);
    ctx.stroke();

    // Properly integrate with layer state so HUD ordering never triggers E201
    if (o.markHud !== false && typeof __studioLayerState !== "undefined") {
      __studioLayerState.markHud();
    }
  });

  return {
    drawn: true,
    bounds: { x: nx, y: ny, width: nw, height: nh, radius }
  };
}

const V115_OPTICAL_FX_EXTENSIONS = Object.freeze({
  motionBlurPass: fxMotionBlurPass,
  prismEdge: fxPrismEdge,
  liquidGlassCard: fxLiquidGlassCard
});
