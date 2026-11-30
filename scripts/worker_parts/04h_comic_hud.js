// =======================================================
// STUDIO v3.1 — PURE 2D COMIC & STORYTELLING HUD (`ui.comic`)
// Strict Layer Isolation: source-over ONLY, zero ctx.filter, zero additive/screen,
// zero emojis (pure Canvas2D vector paths), safe-area clamped, auto-fit Indonesian text,
// returns { x, y, w, h } on every draw call.
// =======================================================

function makeComicHudApi(W, H, S, ui, currentT) {
  const INK = "#141820";
  const PAPER = "#F2EFE6";
  const WARN = "#E53935";
  const AMBER = "#F5B82E";
  const CYAN = "#2FA4D9";
  const MINT = "#26A669";
  const tNow = Number(currentT || 0);

  function markHud() {
    if (typeof __studioLayerState !== "undefined") {
      __studioLayerState.markHud();
    }
  }

  function getSafeRect() {
    const isPortrait = H > W;
    const left = Math.round(W * (isPortrait ? 0.055 : 0.045));
    const right = Math.round(W * (isPortrait ? 0.095 : 0.045));
    const top = Math.round(H * (isPortrait ? 0.075 : 0.055));
    const bottom = Math.round(H * (isPortrait ? 0.145 : 0.075));
    return {
      left,
      top,
      right: W - right,
      bottom: H - bottom,
      width: Math.max(80, W - left - right),
      height: Math.max(80, H - top - bottom)
    };
  }

  function clampBoxToSafe(x, y, w, h, clampEnabled) {
    if (clampEnabled === false) return { x, y, w, h };
    const safe = getSafeRect();
    const cx = clampNum(x, safe.left, Math.max(safe.left, safe.right - w));
    const cy = clampNum(y, safe.top, Math.max(safe.top, safe.bottom - h));
    return { x: cx, y: cy, w, h };
  }

  function comicPopScale(progress) {
    if (progress === undefined || progress === null) return 1;
    const u = clampNum(Number(progress), 0, 1);
    if (u <= 0.001) return 0;
    if (typeof STUDIO3D_ANIM_API !== "undefined" && typeof STUDIO3D_ANIM_API.easeOutBack === "function") {
      return Math.max(0.001, STUDIO3D_ANIM_API.easeOutBack(u, 1.55));
    }
    const c1 = 1.55;
    const c3 = c1 + 1;
    return Math.max(0.001, 1 + c3 * Math.pow(u - 1, 3) + c1 * Math.pow(u - 1, 2));
  }

  function fitSingleLineFont(c, text, maxW, maxPx, minPx, weight, family) {
    const str = String(text || "");
    const wgt = weight || "800";
    const fam = family || "'Plus Jakarta Sans', sans-serif";
    let sz = Math.round(maxPx);
    const minS = Math.max(11, Math.round(minPx || maxPx * 0.55));
    while (sz > minS) {
      c.font = wgt + " " + sz + "px " + fam;
      if (c.measureText(str).width <= maxW) break;
      sz = Math.max(minS, Math.floor(sz * 0.92));
    }
    c.font = wgt + " " + sz + "px " + fam;
    return { fontSize: sz, width: c.measureText(str).width, font: c.font };
  }

  function drawComicBox(c, x, y, w, h, rad, opts) {
    const o = opts || {};
    const shadowOffX = o.shadowX !== undefined ? o.shadowX : (4.5 * S);
    const shadowOffY = o.shadowY !== undefined ? o.shadowY : (5.5 * S);
    const borderW = o.borderWidth !== undefined ? o.borderWidth : Math.max(2.2, 3.2 * S);
    const borderCol = o.borderColor || INK;
    const fillCol = o.bg || PAPER;

    // Hard comic offset drop shadow (zero blur filter)
    if (o.shadow !== false) {
      c.fillStyle = o.shadowColor || "rgba(12, 16, 24, 0.85)";
      ui.rrect(c, x + shadowOffX, y + shadowOffY, w, h, rad);
      c.fill();
    }
    c.fillStyle = fillCol;
    ui.rrect(c, x, y, w, h, rad);
    c.fill();

    if (borderW > 0) {
      c.strokeStyle = borderCol;
      c.lineWidth = borderW;
      c.lineJoin = "round";
      ui.rrect(c, x, y, w, h, rad);
      c.stroke();
    }
  }

  // Vector icon helpers (zero emojis!)
  function drawVectorIcon(c, kind, cx, cy, r, fgColor, accentColor) {
    c.save();
    c.translate(cx, cy);
    c.lineCap = "round";
    c.lineJoin = "round";
    const fg = fgColor || INK;
    const acc = accentColor || WARN;
    const k = String(kind || "exclaim").toLowerCase();

    if (k === "warning") {
      // Bold equilateral triangle + exclamation mark
      c.beginPath();
      c.moveTo(0, -r * 0.85);
      c.lineTo(r * 0.86, r * 0.72);
      c.lineTo(-r * 0.86, r * 0.72);
      c.closePath();
      c.fillStyle = acc;
      c.fill();
      c.strokeStyle = fg;
      c.lineWidth = Math.max(2, r * 0.14);
      c.stroke();
      c.fillStyle = PAPER;
      c.fillRect(-r * 0.09, -r * 0.34, r * 0.18, r * 0.54);
      c.beginPath();
      c.arc(0, r * 0.42, r * 0.11, 0, Math.PI * 2);
      c.fill();
    } else if (k === "question") {
      // Bold vector '?' curve + dot
      c.strokeStyle = fg;
      c.lineWidth = Math.max(2.6, r * 0.24);
      c.beginPath();
      c.arc(0, -r * 0.24, r * 0.34, Math.PI * 1.05, Math.PI * 0.15, false);
      c.quadraticCurveTo(r * 0.32, r * 0.10, 0, r * 0.18);
      c.lineTo(0, r * 0.30);
      c.stroke();
      c.fillStyle = fg;
      c.beginPath();
      c.arc(0, r * 0.58, r * 0.14, 0, Math.PI * 2);
      c.fill();
    } else if (k === "exclaim") {
      // Bold vector '!'
      c.fillStyle = fg;
      c.beginPath();
      c.moveTo(-r * 0.18, -r * 0.68);
      c.lineTo(r * 0.18, -r * 0.68);
      c.lineTo(r * 0.11, r * 0.20);
      c.lineTo(-r * 0.11, r * 0.20);
      c.closePath();
      c.fill();
      c.beginPath();
      c.arc(0, r * 0.54, r * 0.16, 0, Math.PI * 2);
      c.fill();
    } else if (k === "signal") {
      // Triple directional sonar / acoustic arcs + emitter dot
      c.fillStyle = fg;
      c.beginPath();
      c.arc(-r * 0.36, 0, r * 0.16, 0, Math.PI * 2);
      c.fill();
      c.strokeStyle = fg;
      c.lineWidth = Math.max(2.2, r * 0.15);
      for (let i = 1; i <= 3; i++) {
        c.beginPath();
        c.arc(-r * 0.36, 0, r * (0.28 * i + 0.10), -Math.PI * 0.36, Math.PI * 0.36);
        c.stroke();
      }
    } else if (k === "heart") {
      c.beginPath();
      c.moveTo(0, r * 0.66);
      c.bezierCurveTo(-r * 0.95, r * 0.10, -r * 0.85, -r * 0.72, 0, -r * 0.24);
      c.bezierCurveTo(r * 0.85, -r * 0.72, r * 0.95, r * 0.10, 0, r * 0.66);
      c.closePath();
      c.fillStyle = acc;
      c.fill();
      c.strokeStyle = fg;
      c.lineWidth = Math.max(2, r * 0.12);
      c.stroke();
    } else if (k === "sweat") {
      // Anime/comic teardrop
      c.beginPath();
      c.moveTo(0, -r * 0.76);
      c.bezierCurveTo(r * 0.58, -r * 0.06, r * 0.62, r * 0.68, 0, r * 0.72);
      c.bezierCurveTo(-r * 0.62, r * 0.68, -r * 0.58, -r * 0.06, 0, -r * 0.76);
      c.closePath();
      c.fillStyle = CYAN;
      c.fill();
      c.strokeStyle = fg;
      c.lineWidth = Math.max(2, r * 0.13);
      c.stroke();
      // Crisp white specular crescent
      c.fillStyle = PAPER;
      c.beginPath();
      c.ellipse(-r * 0.18, r * 0.12, r * 0.10, r * 0.22, -0.25, 0, Math.PI * 2);
      c.fill();
    } else if (k === "replay") {
      // Curved circular replay arrow
      c.strokeStyle = fg;
      c.lineWidth = Math.max(2.2, r * 0.20);
      c.beginPath();
      c.arc(0, 0, r * 0.62, Math.PI * 0.22, Math.PI * 1.80, false);
      c.stroke();
      c.fillStyle = fg;
      c.beginPath();
      c.moveTo(r * 0.52, -r * 0.58);
      c.lineTo(r * 0.84, -r * 0.16);
      c.lineTo(r * 0.26, -r * 0.16);
      c.closePath();
      c.fill();
    } else if (k === "doc") {
      // Folded page vector icon
      c.fillStyle = PAPER;
      c.strokeStyle = fg;
      c.lineWidth = Math.max(1.8, r * 0.14);
      c.beginPath();
      c.moveTo(-r * 0.55, -r * 0.72);
      c.lineTo(r * 0.22, -r * 0.72);
      c.lineTo(r * 0.55, -r * 0.36);
      c.lineTo(r * 0.55, r * 0.72);
      c.lineTo(-r * 0.55, r * 0.72);
      c.closePath();
      c.fill();
      c.stroke();
      c.beginPath();
      c.moveTo(-r * 0.32, -r * 0.10);
      c.lineTo(r * 0.32, -r * 0.10);
      c.moveTo(-r * 0.32, r * 0.22);
      c.lineTo(r * 0.24, r * 0.22);
      c.stroke();
    }
    c.restore();
  }

  // 1. drawBadgeHeader(ctx, text, opts)
  function drawBadgeHeader(c, text, opts) {
    markHud();
    const o = opts || {};
    const safe = getSafeRect();
    const str = String(text || "").trim();
    const pop = comicPopScale(o.progress);
    if (pop <= 0.005 || !str) return { x: safe.left, y: safe.top, w: 0, h: 0 };

    const accent = o.accent || AMBER;
    const bg = o.bg || PAPER;
    const textColor = o.color || INK;
    const maxW = Math.min(o.maxWidth || safe.width * 0.94, safe.width);
    const padX = 26 * S;
    const padY = 14 * S;
    const tagW = o.tag ? (18 * S) : 0;

    c.save();
    c.globalCompositeOperation = "source-over";
    const fit = fitSingleLineFont(c, str, maxW - padX * 2 - tagW - 12 * S, o.fontSize || (34 * S), 18 * S, "900");
    const boxW = Math.min(maxW, fit.width + padX * 2 + (o.tag ? 26 * S : 0));
    const boxH = fit.fontSize + padY * 2;
    const rawX = o.x !== undefined ? Number(o.x) - boxW * 0.5 : (W * 0.5 - boxW * 0.5);
    const rawY = o.y !== undefined ? Number(o.y) : (safe.top + 8 * S);
    const rect = clampBoxToSafe(rawX, rawY, boxW, boxH, o.clamp);

    if (o.alpha !== undefined) c.globalAlpha *= clampNum(o.alpha, 0, 1);
    c.translate(rect.x + rect.w * 0.5, rect.y + rect.h * 0.5);
    c.scale(pop, pop);
    c.translate(-(rect.x + rect.w * 0.5), -(rect.y + rect.h * 0.5));

    drawComicBox(c, rect.x, rect.y, rect.w, rect.h, 14 * S, {
      bg,
      borderColor: o.borderColor || INK,
      borderWidth: Math.max(2.5, 3.6 * S)
    });

    // Left accent vertical ribbon inside box
    c.fillStyle = accent;
    ui.rrect(c, rect.x + 8 * S, rect.y + 8 * S, 10 * S, rect.h - 16 * S, 5 * S);
    c.fill();

    c.font = fit.font;
    c.fillStyle = textColor;
    c.textAlign = "center";
    c.textBaseline = "middle";
    c.fillText(str, rect.x + rect.w * 0.5 + 6 * S, rect.y + rect.h * 0.5 + 1 * S);
    c.restore();
    return rect;
  }

  // 2. drawFloatingAlert(ctx, x, y, kind, opts)
  function drawFloatingAlert(c, x, y, kind, opts) {
    markHud();
    const o = opts || {};
    const pop = comicPopScale(o.progress);
    const r = Math.max(22, Number(o.radius || o.size || (34 * S)));
    const boxW = r * 2.2;
    const boxH = r * 2.2;
    if (pop <= 0.005) return { x: x - r, y: y - r, w: 0, h: 0 };

    const k = String(kind || "exclaim").toLowerCase();
    const paletteMap = {
      warning: { bg: "#FFE57F", acc: WARN, fg: INK },
      question: { bg: "#E0F2FE", acc: CYAN, fg: INK },
      exclaim: { bg: "#FFE082", acc: WARN, fg: INK },
      signal: { bg: "#D7F9F1", acc: CYAN, fg: "#0E3A4A" },
      heart: { bg: "#FFE4EC", acc: "#E53967", fg: INK },
      sweat: { bg: "#E3F2FD", acc: CYAN, fg: INK }
    };
    const pal = paletteMap[k] || paletteMap.exclaim;
    const curT = o.t !== undefined ? Number(o.t) : tNow;
    const bob = o.bob !== false ? Math.sin(curT * 5.2) * (5 * S) : 0;
    const offY = o.offsetY !== undefined ? Number(o.offsetY) : (-r * 1.25);

    const rect = clampBoxToSafe(Number(x) - boxW * 0.5, Number(y) + offY - boxH * 0.5 + bob, boxW, boxH, o.clamp);
    const cx = rect.x + rect.w * 0.5;
    const cy = rect.y + rect.h * 0.5;

    c.save();
    c.globalCompositeOperation = "source-over";
    if (o.alpha !== undefined) c.globalAlpha *= clampNum(o.alpha, 0, 1);
    c.translate(cx, cy);
    c.scale(pop, pop);
    if (o.tilt) c.rotate(Number(o.tilt));

    // Hard comic offset shadow
    c.fillStyle = "rgba(12, 16, 24, 0.85)";
    c.beginPath();
    c.arc(4 * S, 5 * S, r, 0, Math.PI * 2);
    c.fill();

    // Pointer nib toward anchor
    c.fillStyle = o.bg || pal.bg;
    c.strokeStyle = INK;
    c.lineWidth = Math.max(2.4, 3.4 * S);
    c.beginPath();
    c.moveTo(-r * 0.24, r * 0.78);
    c.lineTo(0, r * 1.18);
    c.lineTo(r * 0.24, r * 0.78);
    c.closePath();
    c.fill();
    c.stroke();

    // Main comic badge circle
    c.beginPath();
    c.arc(0, 0, r, 0, Math.PI * 2);
    c.fillStyle = o.bg || pal.bg;
    c.fill();
    c.stroke();

    drawVectorIcon(c, k, 0, 0, r * 0.62, o.color || pal.fg, o.accent || pal.acc);
    c.restore();
    return rect;
  }

  // 3. drawDocumentCard(ctx, title, lines, opts)
  function drawDocumentCard(c, title, lines, opts) {
    markHud();
    const o = opts || {};
    const safe = getSafeRect();
    const pop = comicPopScale(o.progress);
    const list = Array.isArray(lines) ? lines : (lines ? [String(lines)] : []);
    if (pop <= 0.005) return { x: safe.left, y: safe.top, w: 0, h: 0 };

    const cardW = Math.min(o.width || safe.width * 0.88, safe.width);
    const padX = 24 * S;
    const headerH = 58 * S;
    const bodyFontSz = Math.round(o.bodySize || (24 * S));
    const lineH = bodyFontSz * 1.38;

    c.save();
    c.globalCompositeOperation = "source-over";
    c.font = "700 " + bodyFontSz + "px 'Plus Jakarta Sans', sans-serif";
    const wrapped = [];
    for (let i = 0; i < list.length; i++) {
      const subLines = ui.wrapText(c, String(list[i] || ""), cardW - padX * 2 - 22 * S);
      for (let j = 0; j < subLines.length; j++) {
        wrapped.push({ text: subLines[j], isBullet: j === 0, idx: i });
      }
    }
    const maxLines = clampNum(o.maxLines || 6, 1, 10);
    const visibleLines = wrapped.slice(0, maxLines);
    const cardH = headerH + visibleLines.length * lineH + 34 * S;

    const rawX = o.x !== undefined ? Number(o.x) : (W * 0.5 - cardW * 0.5);
    const rawY = o.y !== undefined ? Number(o.y) : (safe.top + safe.height * 0.16);
    const rect = clampBoxToSafe(rawX, rawY, cardW, cardH, o.clamp);

    if (o.alpha !== undefined) c.globalAlpha *= clampNum(o.alpha, 0, 1);
    c.translate(rect.x + rect.w * 0.5, rect.y + rect.h * 0.5);
    c.scale(pop, pop);
    if (o.tilt) c.rotate(Number(o.tilt));
    c.translate(-(rect.x + rect.w * 0.5), -(rect.y + rect.h * 0.5));

    drawComicBox(c, rect.x, rect.y, rect.w, rect.h, 18 * S, {
      bg: o.bg || PAPER,
      borderColor: INK,
      borderWidth: Math.max(2.6, 3.6 * S)
    });

    // Top colored dossier header bar
    c.save();
    ui.rrect(c, rect.x + 2 * S, rect.y + 2 * S, rect.w - 4 * S, headerH, 15 * S);
    c.clip();
    c.fillStyle = o.headerBg || "#1E293B";
    c.fillRect(rect.x, rect.y, rect.w, headerH);
    c.restore();

    // Divider line
    c.strokeStyle = INK;
    c.lineWidth = Math.max(2, 2.8 * S);
    c.beginPath();
    c.moveTo(rect.x, rect.y + headerH);
    c.lineTo(rect.x + rect.w, rect.y + headerH);
    c.stroke();

    // Document vector icon + title
    drawVectorIcon(c, "doc", rect.x + padX + 12 * S, rect.y + headerH * 0.5, 16 * S, INK, AMBER);
    const fitTitle = fitSingleLineFont(c, String(title || "DATA FAKTA"), rect.w - padX * 2 - 42 * S, o.titleSize || (28 * S), 16 * S, "900");
    c.font = fitTitle.font;
    c.fillStyle = o.headerColor || PAPER;
    c.textAlign = "left";
    c.textBaseline = "middle";
    c.fillText(String(title || "DATA FAKTA"), rect.x + padX + 34 * S, rect.y + headerH * 0.5 + 1 * S);

    // Body lines
    c.font = "700 " + bodyFontSz + "px 'Plus Jakarta Sans', sans-serif";
    c.textBaseline = "top";
    const startY = rect.y + headerH + 18 * S;
    for (let i = 0; i < visibleLines.length; i++) {
      const item = visibleLines[i];
      const ly = startY + i * lineH;
      const isHighlight = o.highlightIndex === item.idx;
      if (isHighlight) {
        c.fillStyle = "rgba(245, 184, 46, 0.28)";
        ui.rrect(c, rect.x + padX - 8 * S, ly - 3 * S, rect.w - padX * 2 + 16 * S, lineH - 2 * S, 8 * S);
        c.fill();
      }
      if (item.isBullet) {
        c.fillStyle = o.accent || WARN;
        c.beginPath();
        c.arc(rect.x + padX + 5 * S, ly + bodyFontSz * 0.52, 4.5 * S, 0, Math.PI * 2);
        c.fill();
      }
      c.fillStyle = o.bodyColor || "#1B2230";
      c.fillText(item.text, rect.x + padX + 20 * S, ly);
    }

    c.restore();
    return rect;
  }

  // 4. drawCrosshairHud(ctx, x, y, opts)
  function drawCrosshairHud(c, x, y, opts) {
    markHud();
    const o = opts || {};
    const pop = comicPopScale(o.progress);
    const r = Math.max(24, Number(o.radius || (56 * S)));
    if (pop <= 0.005) return { x: x - r, y: y - r, w: 0, h: 0 };

    const col = o.color || WARN;
    const curT = o.t !== undefined ? Number(o.t) : tNow;
    const spin = o.rotate !== false ? Math.sin(curT * 1.4) * 0.16 : 0;
    const pulse = 1 + Math.sin(curT * 6.0) * 0.04;
    const rect = clampBoxToSafe(Number(x) - r, Number(y) - r, r * 2, r * 2, o.clamp);
    const cx = rect.x + r;
    const cy = rect.y + r;

    c.save();
    c.globalCompositeOperation = "source-over";
    if (o.alpha !== undefined) c.globalAlpha *= clampNum(o.alpha, 0, 1);
    c.translate(cx, cy);
    c.scale(pop * pulse, pop * pulse);

    // Outer dashed ring (ink shadow + accent)
    c.save();
    c.rotate(spin);
    c.strokeStyle = INK;
    c.lineWidth = Math.max(3, 5.2 * S);
    c.setLineDash([14 * S, 10 * S]);
    c.beginPath();
    c.arc(0, 0, r * 0.86, 0, Math.PI * 2);
    c.stroke();

    c.strokeStyle = col;
    c.lineWidth = Math.max(2, 3.0 * S);
    c.beginPath();
    c.arc(0, 0, r * 0.86, 0, Math.PI * 2);
    c.stroke();
    c.setLineDash([]);
    c.restore();

    // 4 crisp cardinal ticks
    const tickIn = r * 0.42;
    const tickOut = r * 1.04;
    c.lineCap = "round";
    for (let pass = 0; pass < 2; pass++) {
      c.strokeStyle = pass === 0 ? INK : col;
      c.lineWidth = pass === 0 ? Math.max(3.5, 5.6 * S) : Math.max(2, 3.0 * S);
      c.beginPath();
      c.moveTo(0, -tickOut); c.lineTo(0, -tickIn);
      c.moveTo(0, tickIn); c.lineTo(0, tickOut);
      c.moveTo(-tickOut, 0); c.lineTo(-tickIn, 0);
      c.moveTo(tickIn, 0); c.lineTo(tickOut, 0);
      c.stroke();
    }

    // Center pinpoint dot
    c.fillStyle = INK;
    c.beginPath();
    c.arc(0, 0, 6 * S, 0, Math.PI * 2);
    c.fill();
    c.fillStyle = col;
    c.beginPath();
    c.arc(0, 0, 3.6 * S, 0, Math.PI * 2);
    c.fill();

    c.restore();

    if (o.label) {
      const lbl = String(o.label);
      c.save();
      c.globalCompositeOperation = "source-over";
      const fit = fitSingleLineFont(c, lbl, 240 * S, 20 * S, 13 * S, "800", "'JetBrains Mono', monospace");
      const lw = fit.width + 20 * S;
      const lh = fit.fontSize + 12 * S;
      const lRect = clampBoxToSafe(cx - lw * 0.5, cy + r + 8 * S, lw, lh, o.clamp);
      drawComicBox(c, lRect.x, lRect.y, lRect.w, lRect.h, 8 * S, { bg: INK, borderColor: col, borderWidth: 2 * S, shadow: false });
      c.font = fit.font;
      c.fillStyle = PAPER;
      c.textAlign = "center";
      c.textBaseline = "middle";
      c.fillText(lbl, lRect.x + lRect.w * 0.5, lRect.y + lRect.h * 0.5);
      c.restore();
    }
    return rect;
  }

  // 5. drawComparisonMeter(ctx, left, right, opts)
  function drawComparisonMeter(c, left, right, opts) {
    markHud();
    const o = opts || {};
    const safe = getSafeRect();
    const pop = comicPopScale(o.progress);
    if (pop <= 0.005) return { x: safe.left, y: safe.top, w: 0, h: 0 };

    const L = (left && typeof left === "object") ? left : { label: "A", value: Number(left || 50), color: CYAN };
    const R = (right && typeof right === "object") ? right : { label: "B", value: Number(right || 50), color: WARN };
    const lVal = Math.max(0, Number(L.value || 0));
    const rVal = Math.max(0, Number(R.value || 0));
    const maxVal = Math.max(1, Number(o.max || Math.max(lVal, rVal, 1)));
    const mode = String(o.mode || "bars").toLowerCase();

    const w = Math.min(o.width || safe.width * 0.90, safe.width);
    const h = mode === "tug" ? (108 * S) : (136 * S);
    const rawX = o.x !== undefined ? Number(o.x) : (W * 0.5 - w * 0.5);
    const rawY = o.y !== undefined ? Number(o.y) : (safe.top + safe.height * 0.62);
    const rect = clampBoxToSafe(rawX, rawY, w, h, o.clamp);

    c.save();
    c.globalCompositeOperation = "source-over";
    if (o.alpha !== undefined) c.globalAlpha *= clampNum(o.alpha, 0, 1);
    c.translate(rect.x + rect.w * 0.5, rect.y + rect.h * 0.5);
    c.scale(pop, pop);
    c.translate(-(rect.x + rect.w * 0.5), -(rect.y + rect.h * 0.5));

    drawComicBox(c, rect.x, rect.y, rect.w, rect.h, 16 * S, {
      bg: o.bg || PAPER,
      borderColor: INK,
      borderWidth: Math.max(2.5, 3.4 * S)
    });

    const padX = 20 * S;
    const innerW = rect.w - padX * 2;
    const lCol = L.color || CYAN;
    const rCol = R.color || WARN;

    if (mode === "tug") {
      const total = Math.max(0.001, lVal + rVal);
      const ratio = clampNum(lVal / total, 0.08, 0.92);
      const barY = rect.y + 46 * S;
      const barH = 34 * S;

      // Left / Right labels
      c.font = "800 " + Math.round(21 * S) + "px 'Plus Jakarta Sans', sans-serif";
      c.fillStyle = INK;
      c.textBaseline = "middle";
      c.textAlign = "left";
      c.fillText(String(L.label || "KIRI") + (L.unit ? " " + L.value + L.unit : ""), rect.x + padX, rect.y + 24 * S);
      c.textAlign = "right";
      c.fillText(String(R.label || "KANAN") + (R.unit ? " " + R.value + R.unit : ""), rect.x + rect.w - padX, rect.y + 24 * S);

      // Tug bar track
      c.fillStyle = rCol;
      ui.rrect(c, rect.x + padX, barY, innerW, barH, 10 * S);
      c.fill();
      c.fillStyle = lCol;
      ui.rrect(c, rect.x + padX, barY, innerW * ratio, barH, 10 * S);
      c.fill();
      c.strokeStyle = INK;
      c.lineWidth = Math.max(2, 2.8 * S);
      ui.rrect(c, rect.x + padX, barY, innerW, barH, 10 * S);
      c.stroke();

      // Divider pin
      const splitX = rect.x + padX + innerW * ratio;
      c.fillStyle = PAPER;
      c.strokeStyle = INK;
      c.lineWidth = 2.6 * S;
      c.beginPath();
      c.arc(splitX, barY + barH * 0.5, 11 * S, 0, Math.PI * 2);
      c.fill();
      c.stroke();
    } else if (mode === "thermo") {
      // Twin horizontal gauge meters with temperature bulb caps
      const rows = [
        { item: L, val: lVal, col: lCol, y: rect.y + 22 * S },
        { item: R, val: rVal, col: rCol, y: rect.y + 76 * S }
      ];
      for (let i = 0; i < rows.length; i++) {
        const rw = rows[i];
        const frac = clampNum(rw.val / maxVal, 0.04, 1);
        c.font = "800 " + Math.round(19 * S) + "px 'Plus Jakarta Sans', sans-serif";
        c.fillStyle = INK;
        c.textAlign = "left";
        c.textBaseline = "top";
        c.fillText(String(rw.item.label || ""), rect.x + padX + 26 * S, rw.y);
        c.textAlign = "right";
        c.fillText(String(rw.item.display || (rw.val + (rw.item.unit || ""))), rect.x + rect.w - padX, rw.y);

        const trackY = rw.y + 24 * S;
        const trackH = 18 * S;
        const trackX = rect.x + padX + 18 * S;
        const trackW = innerW - 18 * S;
        c.fillStyle = "#D7D2C6";
        ui.rrect(c, trackX, trackY, trackW, trackH, 9 * S);
        c.fill();
        c.fillStyle = rw.col;
        ui.rrect(c, trackX, trackY, Math.max(16 * S, trackW * frac), trackH, 9 * S);
        c.fill();
        c.strokeStyle = INK;
        c.lineWidth = 2.2 * S;
        ui.rrect(c, trackX, trackY, trackW, trackH, 9 * S);
        c.stroke();
        // Bulb
        c.fillStyle = rw.col;
        c.beginPath();
        c.arc(rect.x + padX + 12 * S, trackY + trackH * 0.5, 13 * S, 0, Math.PI * 2);
        c.fill();
        c.stroke();
      }
    } else {
      // Standard dual comparison bars
      const rows = [
        { item: L, val: lVal, col: lCol, y: rect.y + 20 * S },
        { item: R, val: rVal, col: rCol, y: rect.y + 76 * S }
      ];
      for (let i = 0; i < rows.length; i++) {
        const rw = rows[i];
        const frac = clampNum(rw.val / maxVal, 0.04, 1);
        c.font = "800 " + Math.round(20 * S) + "px 'Plus Jakarta Sans', sans-serif";
        c.fillStyle = INK;
        c.textAlign = "left";
        c.textBaseline = "top";
        c.fillText(String(rw.item.label || ""), rect.x + padX, rw.y);
        c.textAlign = "right";
        c.fillText(String(rw.item.display || (rw.val + (rw.item.unit || ""))), rect.x + rect.w - padX, rw.y);

        const barY = rw.y + 26 * S;
        const barH = 20 * S;
        c.fillStyle = "#DDD8CC";
        ui.rrect(c, rect.x + padX, barY, innerW, barH, 8 * S);
        c.fill();
        c.fillStyle = rw.col;
        ui.rrect(c, rect.x + padX, barY, Math.max(14 * S, innerW * frac), barH, 8 * S);
        c.fill();
        c.strokeStyle = INK;
        c.lineWidth = 2.2 * S;
        ui.rrect(c, rect.x + padX, barY, innerW, barH, 8 * S);
        c.stroke();
      }
    }
    c.restore();
    return rect;
  }

  // 6. drawStamp(ctx, text, opts)
  function drawStamp(c, text, opts) {
    markHud();
    const o = opts || {};
    const safe = getSafeRect();
    const str = String(text || "DI LUAR NALAR").toUpperCase();
    const prog = o.progress !== undefined ? clampNum(Number(o.progress), 0, 1) : 1;
    if (prog <= 0.005) return { x: W * 0.5, y: H * 0.5, w: 0, h: 0 };

    // Slam-in scale (starts large 1.85x and slams cleanly to 1.0x)
    const slamEase = typeof STUDIO3D_ANIM_API !== "undefined" ? STUDIO3D_ANIM_API.easeOutBack(prog, 1.35) : prog;
    const scale = lerpNum(1.75, 1.0, clampNum(slamEase, 0, 1.12));
    const col = o.color || "#C81E2B";
    const bg = o.bg || "rgba(242, 239, 230, 0.94)";
    const angle = o.angle !== undefined ? Number(o.angle) : -0.13;
    const maxW = Math.min(o.maxWidth || safe.width * 0.86, safe.width);

    c.save();
    c.globalCompositeOperation = "source-over";
    const fit = fitSingleLineFont(c, str, maxW - 56 * S, o.fontSize || (52 * S), 22 * S, "900");
    const boxW = Math.min(maxW, fit.width + 58 * S);
    const boxH = fit.fontSize + 36 * S;
    const rawX = o.x !== undefined ? Number(o.x) - boxW * 0.5 : (W * 0.5 - boxW * 0.5);
    const rawY = o.y !== undefined ? Number(o.y) - boxH * 0.5 : (safe.top + safe.height * 0.34);
    const rect = clampBoxToSafe(rawX, rawY, boxW, boxH, o.clamp);

    c.globalAlpha *= clampNum(prog * 2.2, 0, 1) * (o.alpha !== undefined ? clampNum(o.alpha, 0, 1) : 1);
    c.translate(rect.x + rect.w * 0.5, rect.y + rect.h * 0.5);
    c.rotate(angle);
    c.scale(scale, scale);

    // Hard ink shadow + crisp double stamp border
    c.fillStyle = "rgba(12, 16, 24, 0.72)";
    ui.rrect(c, -boxW * 0.5 + 5 * S, -boxH * 0.5 + 6 * S, boxW, boxH, 12 * S);
    c.fill();

    c.fillStyle = bg;
    ui.rrect(c, -boxW * 0.5, -boxH * 0.5, boxW, boxH, 12 * S);
    c.fill();

    c.strokeStyle = col;
    c.lineWidth = Math.max(4, 6.2 * S);
    ui.rrect(c, -boxW * 0.5, -boxH * 0.5, boxW, boxH, 12 * S);
    c.stroke();

    c.lineWidth = Math.max(1.8, 2.4 * S);
    ui.rrect(c, -boxW * 0.5 + 9 * S, -boxH * 0.5 + 9 * S, boxW - 18 * S, boxH - 18 * S, 7 * S);
    c.stroke();

    c.font = fit.font;
    c.fillStyle = col;
    c.textAlign = "center";
    c.textBaseline = "middle";
    c.fillText(str, 0, 2 * S);
    c.restore();
    return rect;
  }

  // 7. drawReplayBadge(ctx, text, opts)
  function drawReplayBadge(c, text, opts) {
    markHud();
    const o = opts || {};
    const safe = getSafeRect();
    const str = String(text || "REPLAY 0.3x").toUpperCase();
    const pop = comicPopScale(o.progress);
    if (pop <= 0.005) return { x: safe.left, y: safe.top, w: 0, h: 0 };

    const curT = o.t !== undefined ? Number(o.t) : tNow;
    const blink = Math.sin(curT * 8.0) > -0.25 ? 1 : 0.22;

    c.save();
    c.globalCompositeOperation = "source-over";
    const fit = fitSingleLineFont(c, str, safe.width * 0.62, o.fontSize || (24 * S), 14 * S, "900", "'JetBrains Mono', 'Plus Jakarta Sans', monospace");
    const boxW = fit.width + 78 * S;
    const boxH = fit.fontSize + 24 * S;
    const rawX = o.x !== undefined ? Number(o.x) : safe.left;
    const rawY = o.y !== undefined ? Number(o.y) : (safe.top + 8 * S);
    const rect = clampBoxToSafe(rawX, rawY, boxW, boxH, o.clamp);

    if (o.alpha !== undefined) c.globalAlpha *= clampNum(o.alpha, 0, 1);
    c.translate(rect.x + rect.w * 0.5, rect.y + rect.h * 0.5);
    c.scale(pop, pop);
    c.translate(-(rect.x + rect.w * 0.5), -(rect.y + rect.h * 0.5));

    drawComicBox(c, rect.x, rect.y, rect.w, rect.h, 12 * S, {
      bg: o.bg || "#141820",
      borderColor: o.borderColor || PAPER,
      borderWidth: Math.max(2, 2.8 * S),
      shadowColor: "rgba(0,0,0,0.65)"
    });

    // Pulsing REC dot
    c.save();
    c.globalAlpha *= blink;
    c.fillStyle = o.dotColor || WARN;
    c.beginPath();
    c.arc(rect.x + 22 * S, rect.y + rect.h * 0.5, 6.5 * S, 0, Math.PI * 2);
    c.fill();
    c.restore();

    // Vector replay icon
    drawVectorIcon(c, "replay", rect.x + 48 * S, rect.y + rect.h * 0.5, 11 * S, AMBER, AMBER);

    c.font = fit.font;
    c.fillStyle = o.color || PAPER;
    c.textAlign = "left";
    c.textBaseline = "middle";
    c.fillText(str, rect.x + 66 * S, rect.y + rect.h * 0.5 + 1 * S);
    c.restore();
    return rect;
  }

  // 8. drawSpeechBubble(ctx, x, y, text, opts)
  function drawSpeechBubble(c, x, y, text, opts) {
    markHud();
    const o = opts || {};
    const safe = getSafeRect();
    const str = String(text || "").trim();
    const pop = comicPopScale(o.progress);
    if (pop <= 0.005 || !str) return { x, y, w: 0, h: 0 };

    const fontSz = Math.round(o.fontSize || (26 * S));
    const maxW = Math.min(o.maxWidth || safe.width * 0.68, safe.width * 0.85);
    const padX = 22 * S;
    const padY = 16 * S;

    c.save();
    c.globalCompositeOperation = "source-over";
    c.font = "800 " + fontSz + "px 'Plus Jakarta Sans', sans-serif";
    const lines = ui.wrapText(c, str, maxW - padX * 2).slice(0, 3);
    let maxLineW = 0;
    for (let i = 0; i < lines.length; i++) {
      maxLineW = Math.max(maxLineW, c.measureText(lines[i]).width);
    }
    const lineH = fontSz * 1.28;
    const boxW = Math.max(120 * S, maxLineW + padX * 2);
    const boxH = lines.length * lineH + padY * 2;
    const tailH = 18 * S;

    const rawX = Number(x) - boxW * 0.5;
    const rawY = Number(y) - boxH - tailH - (o.offsetY || 10 * S);
    const rect = clampBoxToSafe(rawX, rawY, boxW, boxH, o.clamp);

    if (o.alpha !== undefined) c.globalAlpha *= clampNum(o.alpha, 0, 1);
    const pivotX = clampNum(Number(x), rect.x + 24 * S, rect.x + rect.w - 24 * S);
    c.translate(pivotX, rect.y + rect.h);
    c.scale(pop, pop);
    c.translate(-pivotX, -(rect.y + rect.h));

    // Shadow for bubble + tail
    c.fillStyle = "rgba(12, 16, 24, 0.82)";
    ui.rrect(c, rect.x + 4 * S, rect.y + 5 * S, rect.w, rect.h, 20 * S);
    c.fill();

    // Bubble fill & stroke
    c.fillStyle = o.bg || PAPER;
    c.strokeStyle = INK;
    c.lineWidth = Math.max(2.6, 3.6 * S);
    c.lineJoin = "round";
    ui.rrect(c, rect.x, rect.y, rect.w, rect.h, 20 * S);
    c.fill();
    c.stroke();

    // Tail pointing down toward anchor
    const tipX = clampNum(Number(x), rect.x + 22 * S, rect.x + rect.w - 22 * S);
    const tipY = rect.y + rect.h + tailH;
    c.beginPath();
    c.moveTo(tipX - 12 * S, rect.y + rect.h - 2 * S);
    c.lineTo(tipX, tipY);
    c.lineTo(tipX + 12 * S, rect.y + rect.h - 2 * S);
    c.closePath();
    c.fillStyle = o.bg || PAPER;
    c.fill();
    c.beginPath();
    c.moveTo(tipX - 12 * S, rect.y + rect.h);
    c.lineTo(tipX, tipY);
    c.lineTo(tipX + 12 * S, rect.y + rect.h);
    c.stroke();

    // Text
    c.fillStyle = o.color || INK;
    c.textAlign = "center";
    c.textBaseline = "top";
    for (let i = 0; i < lines.length; i++) {
      c.fillText(lines[i], rect.x + rect.w * 0.5, rect.y + padY + i * lineH);
    }
    c.restore();
    return rect;
  }

  // 9. drawNameTag(ctx, x, y, name, opts)
  function drawNameTag(c, x, y, name, opts) {
    markHud();
    const o = opts || {};
    const safe = getSafeRect();
    const title = String(name || "").trim();
    const sub = o.subtitle ? String(o.subtitle).trim() : "";
    const pop = comicPopScale(o.progress);
    if (pop <= 0.005 || !title) return { x, y, w: 0, h: 0 };

    const accent = o.accent || MINT;
    c.save();
    c.globalCompositeOperation = "source-over";
    const fitName = fitSingleLineFont(c, title, safe.width * 0.65, o.fontSize || (24 * S), 14 * S, "900");
    const subSz = Math.round((o.subSize || (16 * S)));
    c.font = "700 " + subSz + "px 'Plus Jakarta Sans', sans-serif";
    const subW = sub ? c.measureText(sub).width : 0;

    const padX = 20 * S;
    const boxW = Math.min(safe.width * 0.78, Math.max(fitName.width, subW) + padX * 2 + 16 * S);
    const boxH = sub ? (fitName.fontSize + subSz + 26 * S) : (fitName.fontSize + 20 * S);
    const rawX = Number(x) - boxW * 0.5;
    const rawY = Number(y) - boxH * 0.5;
    const rect = clampBoxToSafe(rawX, rawY, boxW, boxH, o.clamp);

    if (o.alpha !== undefined) c.globalAlpha *= clampNum(o.alpha, 0, 1);
    c.translate(rect.x + rect.w * 0.5, rect.y + rect.h * 0.5);
    c.scale(pop, pop);
    c.translate(-(rect.x + rect.w * 0.5), -(rect.y + rect.h * 0.5));

    drawComicBox(c, rect.x, rect.y, rect.w, rect.h, 12 * S, {
      bg: o.bg || PAPER,
      borderColor: INK,
      borderWidth: Math.max(2.2, 3.2 * S)
    });

    // Left color pill indicator
    c.fillStyle = accent;
    ui.rrect(c, rect.x + 8 * S, rect.y + 8 * S, 8 * S, rect.h - 16 * S, 4 * S);
    c.fill();

    c.textAlign = "left";
    c.textBaseline = "top";
    c.font = fitName.font;
    c.fillStyle = o.color || INK;
    c.fillText(title, rect.x + 26 * S, rect.y + 10 * S);
    if (sub) {
      c.font = "700 " + subSz + "px 'Plus Jakarta Sans', sans-serif";
      c.fillStyle = o.subColor || "#475569";
      c.fillText(sub, rect.x + 26 * S, rect.y + 14 * S + fitName.fontSize);
    }
    c.restore();
    return rect;
  }

  return Object.freeze({
    drawBadgeHeader,
    drawFloatingAlert,
    drawDocumentCard,
    drawCrosshairHud,
    drawComparisonMeter,
    drawStamp,
    drawReplayBadge,
    drawSpeechBubble,
    drawNameTag
  });
}
