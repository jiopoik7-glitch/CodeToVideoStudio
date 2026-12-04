// =======================================================
// FINE-ART SCIENCE & ORIGINAL DKV MASTERPIECE ENGINE v6.0
// Classical & Modernist Fine-Art Primitives + Anti-Slop Commercial Affiliate Kit:
// - dkv.EASE.agencyExpo: cubic-bezier(0.16, 1, 0.3, 1)
// - dkv.art: goldenGrid (Phi 1.618), drawEngravedHatch, drawInkBleedMask,
//   drawChromaticMisregister, drawMoireField, drawTactileSubstrate, drawProceduralHeroProduct
// - dkv.type: drawMaskedHeadline, drawMuseumPlacard, drawVerticalKanjiAxis
// - dkv.motion: shojiAperture, loomWeave
// - studio3D.art: addSundialRig, createCalderMobile, createKintsugiStage
// - studio3D.product: addPackaging (bottle, spray_bottle, dropper_serum, pouch, box, jar), addHeroCutout
// - cam3D.commercialMove: sculptural_pan, sundial_orbit, macro_tilt_reveal, rack_focus_push
// - ui.affiliate: drawSpecCallout, drawProofCard, drawBeforeAfterWipe, drawMacroLens, drawSafeCta
// =======================================================

const DKV_PHI = 1.618033988749895;
const DKV_INV_PHI = 0.6180339887498949;
const DKV_AGENCY_EXPO = bezier(0.16, 1.0, 0.3, 1.0);
const DKV_SILK_QUINT = bezier(0.22, 1.0, 0.36, 1.0);
const DKV_SNAP_LOCK = bezier(0.34, 1.56, 0.64, 1.0);

const __dkvSubstrateCache = new Map();

function makeDkvSubstrateTile(preset, seed) {
  const key = `${preset}_${seed}`;
  if (__dkvSubstrateCache.has(key)) return __dkvSubstrateCache.get(key);
  const sz = 160;
  const c = makeCanvas(sz, sz);
  const g = c.getContext("2d");
  if (!g) return null;

  const isLimestone = preset === "limestone";
  const isLinen = preset === "archival_linen";
  g.clearRect(0, 0, sz, sz);

  // Subtle organic fibers / stone pores
  for (let i = 0; i < 420; i++) {
    const rx = seededRandom(seed + 11, i * 3) * sz;
    const ry = seededRandom(seed + 23, i * 3 + 1) * sz;
    const rv = seededRandom(seed + 37, i * 3 + 2);
    if (isLinen) {
      g.fillStyle = rv > 0.5 ? "rgba(255,255,255,0.045)" : "rgba(18,16,14,0.045)";
      if (i % 2 === 0) g.fillRect(rx, 0, 1, sz);
      else g.fillRect(0, ry, sz, 1);
    } else if (isLimestone) {
      const r = 0.6 + rv * 1.8;
      g.fillStyle = rv > 0.45 ? "rgba(15,13,11,0.065)" : "rgba(255,252,246,0.055)";
      g.beginPath();
      g.arc(rx, ry, r, 0, Math.PI * 2);
      g.fill();
    } else {
      // museum_rag cotton paper fibers
      const len = 3 + rv * 8;
      const ang = seededRandom(seed + 53, i) * Math.PI * 2;
      g.strokeStyle = rv > 0.5 ? "rgba(35,30,24,0.045)" : "rgba(255,255,255,0.05)";
      g.lineWidth = 0.7;
      g.beginPath();
      g.moveTo(rx, ry);
      g.lineTo(rx + Math.cos(ang) * len, ry + Math.sin(ang) * len);
      g.stroke();
    }
  }
  __dkvSubstrateCache.set(key, c);
  return c;
}

function makeDkvApi(targetCtx, W, H, S, t, D, p, frame, fps, totalFrames, seed, ui, fx, assets) {
  const safeRect = ui && typeof ui.safeRect === "function"
    ? ui.safeRect(W, H)
    : { x: W * 0.065, y: H * 0.11, w: W * 0.775, h: H * 0.67 };

  const EASE = Object.freeze({
    agencyExpo: DKV_AGENCY_EXPO,
    silkQuint: DKV_SILK_QUINT,
    snapLock: DKV_SNAP_LOCK,
    inOutCubic: (x) => (x < 0.5 ? 4 * x * x * x : 1 - Math.pow(-2 * x + 2, 3) / 2)
  });

  /**
   * 1. Golden Ratio & Swiss Grid System (Phi = 1.6180339887)
   */
  function goldenGrid(wArg, hArg, opts = {}) {
    const w = Number(wArg || W);
    const h = Number(hArg || H);
    const padX = opts.padX !== undefined ? Number(opts.padX) : w * 0.068;
    const padTop = opts.padTop !== undefined ? Number(opts.padTop) : h * 0.115;
    const padBot = opts.padBot !== undefined ? Number(opts.padBot) : h * 0.22;
    const innerW = w - padX * 2;
    const innerH = h - padTop - padBot;

    const phiX1 = padX + innerW * (1 - DKV_INV_PHI);
    const phiX2 = padX + innerW * DKV_INV_PHI;
    const phiY1 = padTop + innerH * (1 - DKV_INV_PHI);
    const phiY2 = padTop + innerH * DKV_INV_PHI;

    const thirdX1 = padX + innerW / 3;
    const thirdX2 = padX + (innerW * 2) / 3;
    const thirdY1 = padTop + innerH / 3;
    const thirdY2 = padTop + (innerH * 2) / 3;

    const cols = Math.max(2, Number(opts.columns || 6));
    const gutter = opts.gutter !== undefined ? Number(opts.gutter) : 16 * S;
    const colW = (innerW - gutter * (cols - 1)) / cols;

    function colX(index) {
      const idx = clampNum(index | 0, 0, cols - 1);
      return padX + idx * (colW + gutter);
    }

    function colSpanW(span) {
      const sp = clampNum(span | 0, 1, cols);
      return sp * colW + (sp - 1) * gutter;
    }

    function drawConstructionLines(ctxArg, progress = 1, lineOpts = {}) {
      const c = ctxArg || targetCtx;
      const prog = DKV_AGENCY_EXPO(clampNum(Number(progress ?? 1), 0, 1));
      if (prog <= 0.001) return;
      const col = lineOpts.color || "rgba(26, 24, 21, 0.16)";
      const accentCol = lineOpts.accentColor || "rgba(184, 93, 56, 0.28)";
      const lw = lineOpts.lineWidth || Math.max(1, 1.15 * S);

      c.save();
      c.strokeStyle = col;
      c.lineWidth = lw;

      // Outer archival frame
      c.beginPath();
      c.moveTo(padX, padTop);
      c.lineTo(padX + innerW * prog, padTop);
      c.moveTo(padX, padTop + innerH);
      c.lineTo(padX + innerW * prog, padTop + innerH);
      c.moveTo(padX, padTop);
      c.lineTo(padX, padTop + innerH * prog);
      c.moveTo(padX + innerW, padTop);
      c.lineTo(padX + innerW, padTop + innerH * prog);
      c.stroke();

      // Phi golden section dividers
      c.save();
      c.setLineDash([4 * S, 6 * S]);
      c.beginPath();
      c.moveTo(phiX1, padTop);
      c.lineTo(phiX1, padTop + innerH * prog);
      c.moveTo(phiX2, padTop);
      c.lineTo(phiX2, padTop + innerH * prog);
      c.moveTo(padX, phiY1);
      c.lineTo(padX + innerW * prog, phiY1);
      c.moveTo(padX, phiY2);
      c.lineTo(padX + innerW * prog, phiY2);
      c.stroke();
      c.restore();

      // Fibonacci Golden Spiral Arc & Focal Crosshairs
      if (lineOpts.showSpiral !== false) {
        c.strokeStyle = accentCol;
        c.lineWidth = lw * 1.15;
        const cx = phiX2;
        const cy = phiY1;
        const maxR = Math.min(innerW, innerH) * 0.42;
        c.beginPath();
        const steps = Math.max(12, Math.floor(72 * prog));
        for (let i = 0; i <= steps; i++) {
          const u = (i / 72) * Math.PI * 2.5;
          const r = maxR * Math.pow(DKV_INV_PHI, u / (Math.PI * 0.5));
          const px = cx + Math.cos(u + Math.PI * 0.25) * r;
          const py = cy + Math.sin(u + Math.PI * 0.25) * r;
          if (i === 0) c.moveTo(px, py);
          else c.lineTo(px, py);
        }
        c.stroke();

        // Focal intersection precision ticks
        const pts = [
          [phiX1, phiY1],
          [phiX2, phiY1],
          [phiX1, phiY2],
          [phiX2, phiY2]
        ];
        const tick = 7 * S;
        c.beginPath();
        for (let i = 0; i < pts.length; i++) {
          const [px, py] = pts[i];
          c.moveTo(px - tick, py);
          c.lineTo(px + tick, py);
          c.moveTo(px, py - tick);
          c.lineTo(px, py + tick);
        }
        c.stroke();
      }
      c.restore();
    }

    return {
      x: padX,
      y: padTop,
      w: innerW,
      h: innerH,
      marginX: padX,
      marginTop: padTop,
      marginBottom: padBot,
      phiX1,
      phiX2,
      phiLeftX: phiX1,
      phiRightX: phiX2,
      phiY1,
      phiY2,
      phiTopY: phiY1,
      phiBottomY: phiY2,
      phiBottomY: phiY2,
      thirdX1,
      thirdX2,
      thirdY1,
      thirdY2,
      focalTopLeft: { x: phiX1, y: phiY1 },
      focalTopRight: { x: phiX2, y: phiY1 },
      focalBottomLeft: { x: phiX1, y: phiY2 },
      focalBottomRight: { x: phiX2, y: phiY2 },
      colW,
      gutter,
      colX,
      colSpanW,
      drawConstructionLines
    };
  }

  /**
   * 2. Tactile Fine-Art Substrate & 35mm Optical Grain
   */
  function drawTactileSubstrate(ctxArg, wArg, hArg, opts = {}) {
    const c = ctxArg || targetCtx;
    const w = Number(wArg || W);
    const h = Number(hArg || H);
    const preset = String(opts.preset || "museum_rag").toLowerCase();
    const baseColor = opts.color || (
      preset === "limestone" ? "#EAE4D8" :
      preset === "archival_linen" ? "#F1ECE1" :
      preset === "obsidian_slate" ? "#121316" :
      "#F5F0E6"
    );

    c.save();
    c.fillStyle = baseColor;
    c.fillRect(0, 0, w, h);

    // Subtle museum directional lighting vignette
    const grad = c.createRadialGradient(w * 0.46, h * 0.36, w * 0.08, w * 0.5, h * 0.5, Math.max(w, h) * 0.78);
    const isDark = baseColor.startsWith("#0") || baseColor.startsWith("#1") || baseColor.startsWith("#2");
    grad.addColorStop(0, isDark ? "rgba(255,250,240,0.05)" : "rgba(255,253,248,0.32)");
    grad.addColorStop(0.65, "rgba(0,0,0,0)");
    grad.addColorStop(1, isDark ? "rgba(0,0,0,0.42)" : "rgba(38,32,24,0.11)");
    c.fillStyle = grad;
    c.fillRect(0, 0, w, h);

    // Tileable physical paper / stone texture
    const tile = makeDkvSubstrateTile(preset, seed);
    if (tile) {
      const pat = c.createPattern(tile, "repeat");
      if (pat) {
        c.globalAlpha = clampNum(Number(opts.textureAlpha ?? 0.85), 0, 1);
        c.fillStyle = pat;
        c.fillRect(0, 0, w, h);
      }
    }

    // 35mm optical micro-grain
    const grainAmt = clampNum(Number(opts.grain ?? 0.035), 0, 0.2);
    if (grainAmt > 0.002) {
      const count = Math.min(280, Math.round(180 * (grainAmt / 0.035)));
      c.fillStyle = isDark ? "rgba(255,250,242,0.06)" : "rgba(24,20,16,0.045)";
      const fSeed = (seed * 31 + (frame & 7) * 97) | 0;
      for (let i = 0; i < count; i++) {
        const gx = seededRandom(fSeed, i * 2) * w;
        const gy = seededRandom(fSeed, i * 2 + 1) * h;
        c.fillRect(gx, gy, 1.5 * S, 1.5 * S);
      }
    }
    c.restore();
  }

  /**
   * 3. Copperplate Engraving & Botanical Cross-Hatching
   */
  function drawEngravedHatch(ctxArg, x, y, w, h, opts = {}) {
    const c = ctxArg || targetCtx;
    const angle = Number(opts.angle ?? -Math.PI / 4);
    const spacing = Math.max(3 * S, Number(opts.spacing ?? 7 * S));
    const color = opts.color || "rgba(26, 24, 21, 0.22)";
    const cross = Boolean(opts.crossHatch);
    const progress = DKV_AGENCY_EXPO(clampNum(Number(opts.progress ?? 1), 0, 1));
    if (progress <= 0.001) return;

    c.save();
    c.beginPath();
    if (opts.shape === "circle") {
      c.arc(x + w * 0.5, y + h * 0.5, Math.min(w, h) * 0.5, 0, Math.PI * 2);
    } else {
      c.rect(x, y, w, h);
    }
    c.clip();

    const cx = x + w * 0.5;
    const cy = y + h * 0.5;
    const diag = Math.hypot(w, h) * 0.65;
    const renderPass = (ang, alphaMul) => {
      c.save();
      c.translate(cx, cy);
      c.rotate(ang);
      c.strokeStyle = color;
      c.globalAlpha *= alphaMul;
      c.lineWidth = opts.lineWidth || Math.max(0.85, 1.05 * S);
      c.beginPath();
      for (let pos = -diag; pos <= diag; pos += spacing) {
        const span = diag * 2 * progress;
        c.moveTo(pos, -diag);
        c.lineTo(pos, -diag + span);
      }
      c.stroke();
      c.restore();
    };

    renderPass(angle, 1.0);
    if (cross) {
      renderPass(angle + Math.PI * 0.5, 0.65);
    }
    c.restore();
  }

  /**
   * 4. Organic Sumi-e / Watercolor Ink Bleed Reveal Mask
   */
  function drawInkBleedMask(ctxArg, cx, cy, radius, progress, drawContentFn, opts = {}) {
    const c = ctxArg || targetCtx;
    const prog = DKV_AGENCY_EXPO(clampNum(Number(progress ?? 1), 0, 1));
    if (prog <= 0.001) return;
    const rBase = Math.max(1, Number(radius || 240 * S) * prog);
    const lobes = Math.max(16, Number(opts.lobes || 36));
    const roughness = clampNum(Number(opts.roughness ?? 0.14), 0, 0.45);

    c.save();
    c.beginPath();
    for (let i = 0; i <= lobes; i++) {
      const a = (i / lobes) * Math.PI * 2;
      const n1 = Math.sin(a * 5 + seed * 0.7) * 0.5 + Math.cos(a * 11 - prog * 2.2) * 0.5;
      const r = rBase * (1 + n1 * roughness * (1 - prog * 0.45));
      const px = cx + Math.cos(a) * r;
      const py = cy + Math.sin(a) * r;
      if (i === 0) c.moveTo(px, py);
      else c.lineTo(px, py);
    }
    c.closePath();

    if (opts.rimColor) {
      c.save();
      c.strokeStyle = opts.rimColor;
      c.lineWidth = (opts.rimWidth || 3.5) * S;
      c.stroke();
      c.restore();
    }

    c.clip();
    if (typeof drawContentFn === "function") {
      drawContentFn(c, prog);
    }
    c.restore();
  }

  /**
   * 5. Risograph Chromatic Misregistration & Registration Snap (v7.0 Dual-Signature Compatible)
   * Supports both:
   * - drawChromaticMisregister(ctx, offsetPx, drawLayerFn, opts)
   * - drawChromaticMisregister(ctx, offsetPx, opts, drawLayerFn)
   */
  function drawChromaticMisregister(ctxArg, offsetPx, arg3, arg4) {
    const c = ctxArg || targetCtx;
    const off = Number(offsetPx ?? 6 * S);
    const drawLayerFn = typeof arg3 === "function" ? arg3 : (typeof arg4 === "function" ? arg4 : null);
    const opts = (arg3 && typeof arg3 === "object" ? arg3 : (arg4 && typeof arg4 === "object" ? arg4 : {})) || {};
    const colA = opts.channelA || opts.colorA || "#FF3E6C"; // Fluorescent Pink
    const colB = opts.channelB || opts.colorB || "#0078BF"; // Risograph Blue
    const colBase = opts.baseInk || opts.colorBase || "#181615";

    if (typeof drawLayerFn !== "function") return;

    if (Math.abs(off) > 0.35) {
      c.save();
      c.globalAlpha = opts.channelAlpha ?? 0.72;
      c.translate(-off, -off * 0.45);
      drawLayerFn(c, colA, "channelA");
      c.restore();

      c.save();
      c.globalAlpha = opts.channelAlpha ?? 0.72;
      c.translate(off, off * 0.45);
      drawLayerFn(c, colB, "channelB");
      c.restore();
    }

    c.save();
    drawLayerFn(c, colBase, "master");
    c.restore();
  }

  /**
   * 6. Kinetic Moiré Interference Field (Victor Vasarely / Bridget Riley Op-Art, v7.0 Dual-Signature)
   * Supports both:
   * - drawMoireField(ctx, cx, cy, radius, phase, opts)
   * - drawMoireField(ctx, x, y, w, h, opts)
   */
  function drawMoireField(ctxArg, a1, a2, a3, a4, a5 = {}) {
    const c = ctxArg || targetCtx;
    const isRectSig = a5 && typeof a5 === "object" && (a5.phase !== undefined || a5.spacing !== undefined || a3 > W * 0.55);
    const opts = (a5 && typeof a5 === "object" ? a5 : {}) || {};
    const cx = isRectSig ? Number(a1 || 0) + Number(a3 || W) * 0.5 : Number(a1 || W * 0.5);
    const cy = isRectSig ? Number(a2 || 0) + Number(a4 || H) * 0.5 : Number(a2 || H * 0.46);
    const rMax = Math.max(
      28 * S,
      isRectSig ? Math.min(Number(a3 || W), Number(a4 || H)) * 0.46 : Number(a3 || 320 * S)
    );
    const phase = isRectSig ? Number(opts.phase ?? t) : Number(a4 ?? t);
    const rings = clampNum(Number(opts.rings || (opts.spacing ? Math.round(rMax / Math.max(4, Number(opts.spacing))) : 30)), 10, 68);
    const colA = opts.colorA || opts.color || "rgba(24, 22, 21, 0.28)";
    const colB = opts.colorB || opts.accentColor || "rgba(255, 62, 108, 0.24)";
    const drift = Number(opts.drift ?? 20 * S);
    const shiftX = Math.cos(phase * 1.4) * drift;
    const shiftY = Math.sin(phase * 1.1) * drift * 0.72;

    c.save();
    c.lineWidth = (opts.lineWidth || 1.4) * S;

    // Primary concentric field
    c.strokeStyle = colA;
    for (let i = 1; i <= rings; i++) {
      const r = (i / rings) * rMax;
      c.beginPath();
      c.arc(cx, cy, r, 0, Math.PI * 2);
      c.stroke();
    }

    // Displaced interference field
    c.strokeStyle = colB;
    for (let i = 1; i <= rings; i++) {
      const r = (i / rings) * rMax;
      c.beginPath();
      c.arc(cx + shiftX, cy + shiftY, r, 0, Math.PI * 2);
      c.stroke();
    }
    c.restore();
  }

  /**
   * 7. High-Craft 3D-Shaded Procedural Hero Product Engine v7.0
   * Supports both signatures:
   * - drawProceduralHeroProduct(ctx, cx, cy, scale, opts)
   * - drawProceduralHeroProduct(ctx, cx, cy, w, h, opts)
   * Always occupies 38%–46% of screen height by default so the hero product is unmistakable,
   * or auto-swaps with user-uploaded media asset (`opts.asset` or `product`).
   */
  function drawProceduralHeroProduct(ctxArg, cx, cy, arg4 = 1, arg5 = {}, arg6 = {}) {
    const c = ctxArg || targetCtx;
    let opts = {};
    let targetH = H * 0.41; // 41% screen height default (within 38%–46% mandate)
    let targetW = targetH * 0.54;

    if (typeof arg5 === "number") {
      // Called as (ctx, cx, cy, w, h, opts)
      opts = (arg6 && typeof arg6 === "object" ? arg6 : {}) || {};
      const rawW = Number(arg4 || 360 * S);
      const rawH = Number(arg5 || H * 0.41);
      targetH = Math.max(H * 0.36, rawH);
      targetW = Math.max(targetH * 0.44, rawW);
    } else {
      // Called as (ctx, cx, cy, scale, opts)
      opts = (arg5 && typeof arg5 === "object" ? arg5 : {}) || {};
      const userScale = clampNum(Number(arg4 || 1), 0.55, 2.2);
      targetH = H * 0.40 * userScale;
      targetW = targetH * 0.54;
    }

    const sc = targetH / 540;
    const assetKey = opts.asset ? String(opts.asset).trim() : "product";

    // Auto-swap with uploaded photo if available in MediaAssetRepository
    if (assetKey && assets && typeof assets.has === "function" && assets.has(assetKey)) {
      const imgW = targetW * 1.18;
      const imgH = targetH * 1.06;
      c.save();
      c.shadowColor = "rgba(10, 8, 6, 0.34)";
      c.shadowBlur = 38 * sc;
      c.shadowOffsetY = 20 * sc;
      assets.drawImage(c, assetKey, cx - imgW * 0.5, cy - imgH * 0.5, imgW, imgH, {
        fit: "contain",
        radius: (opts.radius || 0) * sc
      });
      c.restore();
      return { isCustomAsset: true, cx, cy, w: imgW, h: imgH };
    }

    const variant = String(opts.variant || opts.type || "dropper_serum").toLowerCase();
    const accent = opts.accent || "#B85D38";
    const labelBg = opts.labelBg || "#F7F3EA";
    const labelInk = opts.labelInk || "#181512";
    const bottleCol = opts.bottleColor || opts.bodyColor || "#221A14";
    const capCol = opts.capColor || "#C5A059";
    const brand = String(opts.brand || "ATELIER BOTANICA").toUpperCase();
    const title = String(opts.title || opts.productName || "ELIXIR N°01");
    const subtitle = String(opts.subtitle || opts.tagline || "COLD-PRESSED BOTANICAL CONCENTRATE").toUpperCase();
    const volumeText = String(opts.volume || "50 ML · 1.7 FL.OZ. · ARCHIVAL GRADE").toUpperCase();

    const rrect = (x, y, w, h, r) => {
      if (ui && typeof ui.rrect === "function") ui.rrect(c, x, y, w, h, r);
      else if (ui && typeof ui.roundRect === "function") ui.roundRect(c, x, y, w, h, r);
      else {
        c.beginPath();
        c.rect(x, y, w, h);
      }
    };

    c.save();

    // Determine silhouette dimensions by packaging variant
    const isJar = variant.includes("jar") || variant.includes("cream");
    const isBox = variant.includes("box") || variant.includes("monolith") || variant.includes("carton");
    const isSpray = variant.includes("spray") || variant.includes("parfum") || variant.includes("perfume");
    const isBottle = variant.includes("bottle") || variant.includes("espresso") || variant.includes("coffee");

    const bw = isJar ? 320 * sc : isBox ? 286 * sc : isBottle ? 248 * sc : 258 * sc;
    const bh = isJar ? 270 * sc : isBox ? 430 * sc : isBottle ? 405 * sc : 378 * sc;
    const bx = cx - bw * 0.5;
    const by = isJar ? cy - bh * 0.35 : isBox ? cy - bh * 0.48 : cy - bh * 0.38;

    // 1. Multi-layer ambient occlusion & directional contact shadow on floor
    const shadowY = by + bh + 14 * sc;
    const ambientGrad = c.createRadialGradient(cx + 12 * sc, shadowY, 8 * sc, cx + 12 * sc, shadowY, bw * 0.96);
    ambientGrad.addColorStop(0, "rgba(12, 10, 8, 0.44)");
    ambientGrad.addColorStop(0.48, "rgba(12, 10, 8, 0.18)");
    ambientGrad.addColorStop(1, "rgba(12, 10, 8, 0)");
    c.fillStyle = ambientGrad;
    c.beginPath();
    c.ellipse(cx + 12 * sc, shadowY, bw * 0.88, 30 * sc, 0, 0, Math.PI * 2);
    c.fill();

    // Tight contact core shadow
    c.fillStyle = "rgba(8, 6, 5, 0.52)";
    c.beginPath();
    c.ellipse(cx + 4 * sc, by + bh + 5 * sc, bw * 0.48, 11 * sc, 0, 0, Math.PI * 2);
    c.fill();

    // 2. Main 3D-shaded vessel body
    const bodyGrad = c.createLinearGradient(bx, by, bx + bw, by);
    bodyGrad.addColorStop(0.0, "#100C09");
    bodyGrad.addColorStop(0.16, bottleCol);
    bodyGrad.addColorStop(0.44, ui && ui.mixColor ? ui.mixColor(bottleCol, "#8A6240", 0.38) : "#4A3222");
    bodyGrad.addColorStop(0.76, bottleCol);
    bodyGrad.addColorStop(1.0, "#0D0A08");

    const cornerR = isBox ? 12 * sc : isJar ? 34 * sc : 44 * sc;
    rrect(bx, by, bw, bh, cornerR);
    c.fillStyle = bodyGrad;
    c.fill();

    // Outer specular glass/ceramic rim
    c.lineWidth = 2.0 * sc;
    c.strokeStyle = "rgba(255, 244, 224, 0.34)";
    c.stroke();

    // Internal glowing liquid / sub-surface scatter
    if (!isBox) {
      const liqGrad = c.createRadialGradient(cx, by + bh * 0.62, 12 * sc, cx, by + bh * 0.62, bw * 0.68);
      liqGrad.addColorStop(0, ui && ui.rgba ? ui.rgba(accent, 0.45) : "rgba(218, 132, 62, 0.42)");
      liqGrad.addColorStop(1, "rgba(0,0,0,0)");
      c.fillStyle = liqGrad;
      rrect(bx + 10 * sc, by + 22 * sc, bw - 20 * sc, bh - 34 * sc, Math.max(8 * sc, cornerR - 8 * sc));
      c.fill();
    } else {
      // Isometric right side depth bevel for luxury packaging box
      c.fillStyle = "rgba(0, 0, 0, 0.28)";
      c.fillRect(bx + bw - 24 * sc, by + 4 * sc, 20 * sc, bh - 8 * sc);
      c.strokeStyle = accent;
      c.lineWidth = 1.4 * sc;
      c.strokeRect(bx + 12 * sc, by + 12 * sc, bw - 24 * sc, bh - 24 * sc);
    }

    // Left Studio Softbox Specular Reflection Bar
    const hlGrad = c.createLinearGradient(bx + 16 * sc, by + 20 * sc, bx + 44 * sc, by + 20 * sc);
    hlGrad.addColorStop(0, "rgba(255,255,255,0.03)");
    hlGrad.addColorStop(0.45, "rgba(255,250,240,0.34)");
    hlGrad.addColorStop(1, "rgba(255,255,255,0)");
    c.fillStyle = hlGrad;
    rrect(bx + 16 * sc, by + 24 * sc, 26 * sc, bh - 48 * sc, 12 * sc);
    c.fill();

    // Right subtle bounce rim highlight
    c.fillStyle = "rgba(255, 240, 218, 0.12)";
    rrect(bx + bw - 24 * sc, by + 32 * sc, 8 * sc, bh - 64 * sc, 4 * sc);
    c.fill();

    // 3. Variant-specific Top Closure / Cap / Dropper / Atomizer
    if (isJar) {
      // Wide brushed gold/obsidian jar lid
      const lidW = bw * 0.94;
      const lidH = 64 * sc;
      const lidX = cx - lidW * 0.5;
      const lidY = by - lidH + 10 * sc;
      const lidGrad = c.createLinearGradient(lidX, 0, lidX + lidW, 0);
      lidGrad.addColorStop(0, "#5C4726");
      lidGrad.addColorStop(0.28, "#F0D9A8");
      lidGrad.addColorStop(0.55, capCol);
      lidGrad.addColorStop(0.85, "#E5C88E");
      lidGrad.addColorStop(1, "#4B391D");
      rrect(lidX, lidY, lidW, lidH, 16 * sc);
      c.fillStyle = lidGrad;
      c.fill();
      c.strokeStyle = "rgba(255,255,255,0.35)";
      c.lineWidth = 1.4 * sc;
      c.stroke();
    } else if (isBox) {
      // Top gold foil seal band on luxury box
      c.fillStyle = accent;
      c.fillRect(cx - 46 * sc, by, 92 * sc, 22 * sc);
    } else if (isSpray) {
      // Perfumery neck + metallic atomizer nozzle + crystal overcap
      const neckW = 74 * sc;
      const neckH = 54 * sc;
      const brassGrad = c.createLinearGradient(cx - neckW * 0.5, 0, cx + neckW * 0.5, 0);
      brassGrad.addColorStop(0, "#755A2F");
      brassGrad.addColorStop(0.35, "#F2DCAC");
      brassGrad.addColorStop(0.7, "#C29B53");
      brassGrad.addColorStop(1, "#584220");
      rrect(cx - neckW * 0.5, by - neckH + 6 * sc, neckW, neckH, 6 * sc);
      c.fillStyle = brassGrad;
      c.fill();

      // Nozzle eye
      c.fillStyle = "#181512";
      c.beginPath();
      c.arc(cx, by - neckH * 0.52, 6 * sc, 0, Math.PI * 2);
      c.fill();

      // Translucent crystal overcap
      const capW = 94 * sc;
      const capH = 76 * sc;
      rrect(cx - capW * 0.5, by - neckH - capH * 0.55, capW, capH, 10 * sc);
      c.fillStyle = "rgba(255, 252, 245, 0.24)";
      c.fill();
      c.strokeStyle = "rgba(255, 252, 245, 0.55)";
      c.lineWidth = 1.6 * sc;
      c.stroke();
    } else if (isBottle) {
      // Cold brew / elixir bottle neck + ribbed metallic crown cap
      const neckW = 76 * sc;
      const neckH = 56 * sc;
      c.fillStyle = "#18130F";
      rrect(cx - neckW * 0.5, by - neckH + 8 * sc, neckW, neckH, 8 * sc);
      c.fill();

      const capW = 88 * sc;
      const capH = 48 * sc;
      const capGrad = c.createLinearGradient(cx - capW * 0.5, 0, cx + capW * 0.5, 0);
      capGrad.addColorStop(0, "#6E5329");
      capGrad.addColorStop(0.35, "#F0D8A6");
      capGrad.addColorStop(0.7, accent);
      capGrad.addColorStop(1, "#4A3518");
      rrect(cx - capW * 0.5, by - neckH - capH + 16 * sc, capW, capH, 10 * sc);
      c.fillStyle = capGrad;
      c.fill();
    } else {
      // Default: Apothecary Dropper Serum (metallic collar + tactile rubber pipette bulb)
      const neckW = 74 * sc;
      const neckH = 34 * sc;
      c.fillStyle = "#1A1410";
      c.fillRect(cx - neckW * 0.5, by - neckH + 4 * sc, neckW, neckH);

      const collarW = 96 * sc;
      const collarH = 48 * sc;
      const brassGrad = c.createLinearGradient(cx - collarW * 0.5, 0, cx + collarW * 0.5, 0);
      brassGrad.addColorStop(0, "#7E6032");
      brassGrad.addColorStop(0.32, "#F2DCAC");
      brassGrad.addColorStop(0.65, "#C5A059");
      brassGrad.addColorStop(1, "#5E4622");
      rrect(cx - collarW * 0.5, by - neckH - collarH + 8 * sc, collarW, collarH, 8 * sc);
      c.fillStyle = brassGrad;
      c.fill();

      // Pipette rubber bulb with specular highlight
      const bulbW = 58 * sc;
      const bulbH = 66 * sc;
      const bulbY = by - neckH - collarH - bulbH + 18 * sc;
      const bulbGrad = c.createLinearGradient(cx - bulbW * 0.5, 0, cx + bulbW * 0.5, 0);
      bulbGrad.addColorStop(0, "#121110");
      bulbGrad.addColorStop(0.35, "#322E2B");
      bulbGrad.addColorStop(1, "#0E0D0C");
      rrect(cx - bulbW * 0.5, bulbY, bulbW, bulbH, 28 * sc);
      c.fillStyle = bulbGrad;
      c.fill();
    }

    // 4. Archival Cotton Paper Front Label with Custom Brand & Product Typography
    const lw = bw * 0.80;
    const lh = bh * (isJar ? 0.56 : 0.58);
    const lx = cx - lw * 0.5;
    const ly = by + bh * (isJar ? 0.24 : 0.22);

    c.fillStyle = labelBg;
    c.shadowColor = "rgba(0,0,0,0.18)";
    c.shadowBlur = 10 * sc;
    c.fillRect(lx, ly, lw, lh);
    c.shadowColor = "transparent";

    // Inner double archival border
    c.strokeStyle = accent;
    c.lineWidth = 1.5 * sc;
    c.strokeRect(lx + 7 * sc, ly + 7 * sc, lw - 14 * sc, lh - 14 * sc);
    c.strokeStyle = "rgba(24, 21, 18, 0.22)";
    c.lineWidth = 0.8 * sc;
    c.strokeRect(lx + 11 * sc, ly + 11 * sc, lw - 22 * sc, lh - 22 * sc);

    // Brand overline
    c.fillStyle = accent;
    c.textAlign = "center";
    c.textBaseline = "middle";
    c.font = `700 ${Math.max(9, Math.round(11 * sc))}px 'JetBrains Mono', monospace`;
    c.fillText(brand, cx, ly + lh * 0.18, lw - 26 * sc);

    // Main Product Name (auto-fitted editorial serif)
    c.fillStyle = labelInk;
    c.font = `700 ${Math.max(14, Math.round(24 * sc))}px 'Playfair Display', Georgia, serif`;
    c.fillText(title, cx, ly + lh * 0.44, lw - 26 * sc);

    // Hairline rule with diamond center tick
    c.strokeStyle = accent;
    c.lineWidth = 1.2 * sc;
    c.beginPath();
    c.moveTo(cx - lw * 0.30, ly + lh * 0.60);
    c.lineTo(cx + lw * 0.30, ly + lh * 0.60);
    c.stroke();

    // Subtitle & Volume specification
    c.fillStyle = "rgba(24, 21, 18, 0.78)";
    c.font = `600 ${Math.max(8, Math.round(9.5 * sc))}px 'Plus Jakarta Sans', sans-serif`;
    c.fillText(subtitle, cx, ly + lh * 0.74, lw - 28 * sc);

    c.fillStyle = "rgba(24, 21, 18, 0.56)";
    c.font = `600 ${Math.max(7, Math.round(8.5 * sc))}px 'JetBrains Mono', monospace`;
    c.fillText(volumeText, cx, ly + lh * 0.87, lw - 28 * sc);

    c.restore();
    return { isCustomAsset: false, cx, cy, w: bw, h: bh + 120 * sc };
  }

  /**
   * 8. Editorial Typography Kit (dkv.type)
   */
  function drawMaskedHeadline(ctxArg, text, x, y, opts = {}) {
    const c = ctxArg || targetCtx;
    const str = String(text || "");
    if (!str) return 0;
    const size = Number(opts.size || 68 * S);
    const lineHeight = Number(opts.lineHeight || size * 1.08);
    const maxWidth = Number(opts.maxWidth || W * 0.84);
    const font = opts.font || "'Playfair Display', Georgia, serif";
    const weight = opts.weight || "700";
    const italic = opts.italic ? "italic " : "";
    const color = opts.color || "#181615";
    const align = opts.align || "left";
    const progress = clampNum(Number(opts.progress ?? 1), 0, 1);
    const stagger = Number(opts.stagger ?? 0.12);

    c.save();
    c.font = `${italic}${weight} ${Math.round(size)}px ${font}`;
    c.textAlign = align;
    c.textBaseline = "top";

    // Word wrap into lines
    const rawLines = str.split("\n");
    const lines = [];
    for (let r = 0; r < rawLines.length; r++) {
      const words = rawLines[r].trim().split(/\s+/);
      let currentLine = "";
      for (let i = 0; i < words.length; i++) {
        const test = currentLine ? `${currentLine} ${words[i]}` : words[i];
        if (c.measureText(test).width > maxWidth && currentLine) {
          lines.push(currentLine);
          currentLine = words[i];
        } else {
          currentLine = test;
        }
      }
      if (currentLine) lines.push(currentLine);
    }

    for (let i = 0; i < lines.length; i++) {
      const localP = clampNum((progress - i * stagger) / Math.max(0.01, 1 - lines.length * stagger * 0.6), 0, 1);
      const eased = DKV_AGENCY_EXPO(localP);
      if (eased <= 0.001) continue;
      const ly = y + i * lineHeight;

      c.save();
      c.beginPath();
      const clipX = align === "center" ? x - maxWidth * 0.55 : align === "right" ? x - maxWidth * 1.05 : x - 8 * S;
      c.rect(clipX, ly - size * 0.18, maxWidth * 1.15, lineHeight * 1.15);
      c.clip();

      const yOffset = (1 - eased) * lineHeight * 1.05;
      c.fillStyle = color;
      c.globalAlpha *= eased;
      c.fillText(lines[i], x, ly + yOffset);
      c.restore();
    }
    c.restore();
    return lines.length * lineHeight;
  }

  function drawMuseumPlacard(ctxArg, x, y, w, opts = {}) {
    const c = ctxArg || targetCtx;
    const progress = DKV_AGENCY_EXPO(clampNum(Number(opts.progress ?? 1), 0, 1));
    if (progress <= 0.001) return 0;

    const figNo = String(opts.figure || "FIG. 01 // ARCHIVAL EDITION");
    const title = String(opts.title || "BOTANICAL SPECIMEN");
    const specs = Array.isArray(opts.specs)
      ? opts.specs
      : [
          ["ORIGIN", String(opts.origin || "GRASSE, FRANCE")],
          ["INDEX", String(opts.index || "PHI 1.618 / 60-30-10")],
          ["BATCH", String(opts.batch || "LOT N° 06-2026")]
        ];
    const ink = opts.color || "#181615";
    const muted = opts.mutedColor || "rgba(24, 22, 21, 0.64)";
    const accent = opts.accent || "#B85D38";
    const bg = opts.bg || "rgba(247, 243, 234, 0.90)";
    const rowH = 26 * S;
    const totalH = (76 + specs.length * 26) * S;

    const clampedX = clampNum(x, 16 * S, Math.max(16 * S, W - w - 16 * S));
    const clampedY = clampNum(y, 16 * S, Math.max(16 * S, H - totalH - 16 * S));

    c.save();
    c.globalAlpha *= progress;
    c.translate(0, (1 - progress) * 18 * S);

    c.fillStyle = bg;
    c.fillRect(clampedX, clampedY, w, totalH);
    c.strokeStyle = ink;
    c.lineWidth = Math.max(1, 1.15 * S);
    c.strokeRect(clampedX, clampedY, w, totalH);

    // Top index bar
    c.fillStyle = accent;
    c.fillRect(clampedX, clampedY, w * progress, 3.5 * S);

    const pad = 16 * S;
    c.textAlign = "left";
    c.textBaseline = "top";
    c.fillStyle = accent;
    c.font = `700 ${Math.round(11 * S)}px 'JetBrains Mono', monospace`;
    c.fillText(figNo, clampedX + pad, clampedY + 13 * S, w - pad * 2);

    c.fillStyle = ink;
    c.font = `700 ${Math.round(21 * S)}px 'Playfair Display', Georgia, serif`;
    c.fillText(title, clampedX + pad, clampedY + 32 * S, w - pad * 2);

    // Hairline divider
    c.strokeStyle = "rgba(24, 22, 21, 0.18)";
    c.beginPath();
    c.moveTo(clampedX + pad, clampedY + 64 * S);
    c.lineTo(clampedX + w - pad, clampedY + 64 * S);
    c.stroke();

    for (let i = 0; i < specs.length; i++) {
      const ry = clampedY + 73 * S + i * rowH;
      const [k, v] = specs[i];
      c.textAlign = "left";
      c.fillStyle = muted;
      c.font = `600 ${Math.round(10.5 * S)}px 'JetBrains Mono', monospace`;
      c.fillText(String(k), clampedX + pad, ry);

      c.textAlign = "right";
      c.fillStyle = ink;
      c.font = `600 ${Math.round(11 * S)}px 'Plus Jakarta Sans', sans-serif`;
      c.fillText(String(v), clampedX + w - pad, ry);
    }

    c.restore();
    return totalH;
  }

  function drawVerticalKanjiAxis(ctxArg, text, x, y, opts = {}) {
    const c = ctxArg || targetCtx;
    const chars = Array.from(String(text || "美・静寂・黄金比"));
    const step = Number(opts.spacing || 32 * S);
    const size = Number(opts.size || 22 * S);
    const color = opts.color || "rgba(24, 22, 21, 0.72)";
    const progress = DKV_AGENCY_EXPO(clampNum(Number(opts.progress ?? 1), 0, 1));

    c.save();
    c.fillStyle = color;
    c.font = `600 ${Math.round(size)}px 'Playfair Display', serif`;
    c.textAlign = "center";
    c.textBaseline = "top";

    for (let i = 0; i < chars.length; i++) {
      const charP = clampNum((progress * chars.length - i), 0, 1);
      if (charP <= 0.01) continue;
      c.save();
      c.globalAlpha *= charP;
      c.fillText(chars[i], x, y + i * step);
      c.restore();
    }
    c.restore();
  }

  /**
   * 9. Architectural Shoji Screen Aperture & Typographic Loom Weave (dkv.motion)
   */
  function shojiAperture(ctxArg, openProgress, drawInsideFn, opts = {}) {
    const c = ctxArg || targetCtx;
    const prog = DKV_AGENCY_EXPO(clampNum(Number(openProgress ?? 1), 0, 1));
    const frameColor = opts.frameColor || "#181512";
    const paperColor = opts.paperColor || "#EFE9DC";
    const accent = opts.accent || "#B85D38";

    if (typeof drawInsideFn === "function") {
      c.save();
      drawInsideFn(c, prog);
      c.restore();
    }

    const slideOffset = prog * W * 0.54;
    const halfW = W * 0.5;
    if (slideOffset >= halfW + 10 * S) return;

    const drawPanel = (px, pw, isLeft) => {
      c.save();
      c.fillStyle = paperColor;
      c.fillRect(px, 0, pw, H);

      // Subtle shoji cedar lattice ribs
      c.strokeStyle = "rgba(24, 21, 18, 0.14)";
      c.lineWidth = 1.5 * S;
      const rows = 8;
      for (let r = 1; r < rows; r++) {
        const ry = (r / rows) * H;
        c.beginPath();
        c.moveTo(px, ry);
        c.lineTo(px + pw, ry);
        c.stroke();
      }
      const midX = px + pw * 0.5;
      c.beginPath();
      c.moveTo(midX, 0);
      c.lineTo(midX, H);
      c.stroke();

      // Inner vertical edge stiles
      const edgeX = isLeft ? px + pw - 8 * S : px;
      c.fillStyle = frameColor;
      c.fillRect(edgeX, 0, 8 * S, H);
      c.fillStyle = accent;
      c.fillRect(isLeft ? edgeX - 2 * S : edgeX + 8 * S, H * 0.35, 2 * S, H * 0.3);
      c.restore();
    };

    drawPanel(-slideOffset, halfW, true);
    drawPanel(halfW + slideOffset, halfW, false);
  }

  function loomWeave(ctxArg, ribbons, drawCenterpieceFn, opts = {}) {
    const c = ctxArg || targetCtx;
    const list = Array.isArray(ribbons) ? ribbons : [];

    const renderRibbon = (rb, idx) => {
      const y = Number(rb.y ?? H * (0.28 + idx * 0.14));
      const bandH = Number(rb.height ?? 78 * S);
      const angle = Number(rb.angle ?? (idx % 2 === 0 ? -0.07 : 0.06));
      const bg = rb.bg || (idx % 2 === 0 ? "#181512" : "#B85D38");
      const fg = rb.color || "#F7F3EA";
      const text = String(rb.text || "ORIGINAL DKV LOOM WEAVE · ARCHIVAL PRECISION · ").toUpperCase();
      const speed = Number(rb.speed ?? (idx % 2 === 0 ? 110 : -95)) * S;

      c.save();
      c.translate(W * 0.5, y);
      c.rotate(angle);

      const spanW = W * 1.45;
      c.fillStyle = bg;
      c.shadowColor = "rgba(0,0,0,0.22)";
      c.shadowBlur = 18 * S;
      c.shadowOffsetY = 6 * S;
      c.fillRect(-spanW * 0.5, -bandH * 0.5, spanW, bandH);

      // Top/bottom selvedge thread lines
      c.shadowColor = "transparent";
      c.strokeStyle = "rgba(247, 243, 234, 0.28)";
      c.lineWidth = 1 * S;
      c.beginPath();
      c.moveTo(-spanW * 0.5, -bandH * 0.5 + 5 * S);
      c.lineTo(spanW * 0.5, -bandH * 0.5 + 5 * S);
      c.moveTo(-spanW * 0.5, bandH * 0.5 - 5 * S);
      c.lineTo(spanW * 0.5, bandH * 0.5 - 5 * S);
      c.stroke();

      c.fillStyle = fg;
      c.font = `700 ${Math.round(bandH * 0.44)}px ${rb.font || "'Playfair Display', Georgia, serif"}`;
      c.textAlign = "left";
      c.textBaseline = "middle";
      const repeated = `${text}   ${text}   ${text}   ${text}`;
      const singleW = Math.max(120 * S, c.measureText(`${text}   `).width);
      const scrollX = ((t * speed) % singleW) - singleW;
      c.fillText(repeated, -spanW * 0.5 + scrollX, 2 * S);
      c.restore();
    };

    // Pass 1: Back ribbons (layer === "back" or even indices)
    for (let i = 0; i < list.length; i++) {
      const isFront = list[i].layer ? list[i].layer === "front" : i % 2 === 1;
      if (!isFront) renderRibbon(list[i], i);
    }

    // Pass 2: Hero Centerpiece
    if (typeof drawCenterpieceFn === "function") {
      c.save();
      drawCenterpieceFn(c);
      c.restore();
    }

    // Pass 3: Front ribbons weaving over the hero product
    for (let i = 0; i < list.length; i++) {
      const isFront = list[i].layer ? list[i].layer === "front" : i % 2 === 1;
      if (isFront) renderRibbon(list[i], i);
    }
  }

  return Object.freeze({
    PHI: DKV_PHI,
    INV_PHI: DKV_INV_PHI,
    EASE,
    safeRect,
    art: Object.freeze({
      goldenGrid,
      drawTactileSubstrate,
      drawEngravedHatch,
      drawInkBleedMask,
      drawChromaticMisregister,
      drawMoireField,
      drawProceduralHeroProduct
    }),
    type: Object.freeze({
      drawMaskedHeadline,
      drawMuseumPlacard,
      drawVerticalKanjiAxis
    }),
    motion: Object.freeze({
      shojiAperture,
      loomWeave
    })
  });
}

// =======================================================
// ANTI-SLOP COMMERCIAL & AFFILIATE CALLOUT KIT v7.0 (ui.affiliate)
// High-converting product callouts with 0% cheap starburst/emoji stickers,
// dual-signature support, Auto Viewport Clamping, and Bottom-Locked Safe CTA.
// =======================================================
function makeAffiliateUiApi(targetCtx, W, H, S, t, p, ui, assets) {
  function getSafeBounds() {
    if (ui && typeof ui.safeRect === "function") {
      return ui.safeRect(W, H);
    }
    const left = W * 0.068;
    const top = H * 0.11;
    const w = W * 0.80;
    const h = H * 0.71;
    return { x: left, y: top, w, h, left, top, right: left + w, bottom: top + h };
  }

  /**
   * Architectural Orthogonal Spec Callout (v7.0 Dual-Signature + Auto Viewport Clamping)
   * Supports both:
   * - drawSpecCallout(ctx, anchorX, anchorY, cardX, cardY, opts)
   * - drawSpecCallout(ctx, anchorX, anchorY, cardX, cardY, title, sub, opts)
   */
  function drawSpecCallout(ctxArg, anchorX, anchorY, cardX, cardY, arg6 = {}, arg7, arg8) {
    const c = ctxArg || targetCtx;
    let opts = {};
    let ax = anchorX;
    let ay = anchorY;
    let lx = cardX;
    let ly = cardY;

    if (anchorX && typeof anchorX === "object") {
      // Object-config form: drawSpecCallout(ctx, { targetX, targetY, cardX, cardY, cardW, title, subtitle, accent, progress })
      opts = anchorX;
      ax = Number(opts.targetX !== undefined ? opts.targetX : (opts.anchorX !== undefined ? opts.anchorX : W * 0.5));
      ay = Number(opts.targetY !== undefined ? opts.targetY : (opts.anchorY !== undefined ? opts.anchorY : H * 0.5));
      lx = Number(opts.cardX !== undefined ? opts.cardX : ax + 80 * S);
      ly = Number(opts.cardY !== undefined ? opts.cardY : ay - 60 * S);
    } else if (typeof arg6 === "string") {
      // 8-arg signature: (ctx, ax, ay, lx, ly, title, sub, opts)
      opts = Object.assign({}, (arg8 && typeof arg8 === "object" ? arg8 : {}), {
        value: arg6,
        sub: typeof arg7 === "string" ? arg7 : ((arg8 && arg8.sub) || "CLINICALLY CALIBRATED")
      });
    } else {
      opts = (arg6 && typeof arg6 === "object" ? arg6 : {}) || {};
    }

    const prog = DKV_AGENCY_EXPO(clampNum(Number(opts.progress ?? 1), 0, 1));
    if (prog <= 0.001) return;

    const safe = getSafeBounds();
    const label = String(opts.label || "SPECIFICATION INDEX");
    const value = String(opts.value || opts.title || "98.4% PURE EXTRACT");
    const sub = String(opts.sub || opts.subtitle || "CLINICALLY CALIBRATED");
    const accent = opts.accent || "#B85D38";
    const ink = opts.color || "#181615";
    const bg = opts.bg || "rgba(247, 243, 234, 0.95)";
    const cardW = Math.min(Number(opts.cardW || opts.width || 292 * S), safe.w - 24 * S);
    const cardH = Number(opts.cardH || opts.height || 92 * S);
    anchorX = ax;
    anchorY = ay;
    cardX = lx;
    cardY = ly;

    // v7.0 Auto Viewport Clamping: never allow card to clip off left/right/top/bottom screen edges
    const minX = Math.max(16 * S, safe.left);
    const maxX = Math.min(W - cardW - 16 * S, safe.right - cardW);
    const minY = Math.max(16 * S, safe.top);
    const maxY = Math.min(H - cardH - 16 * S, safe.bottom - cardH);

    const rawCx = opts.align === "right" ? (cardX - cardW) : (cardX >= anchorX ? cardX : cardX - cardW);
    const cx = clampNum(rawCx, minX, Math.max(minX, maxX));
    const cy = clampNum(cardY, minY, Math.max(minY, maxY));

    // Connect leader line to the nearest horizontal edge of the clamped card
    const connectX = (cx + cardW * 0.5 >= anchorX) ? cx : (cx + cardW);
    const elbowX = anchorX + (connectX - anchorX) * 0.45;
    const elbowY = cy + cardH * 0.5;

    c.save();
    // Anchor pulse ring
    c.fillStyle = accent;
    c.beginPath();
    c.arc(anchorX, anchorY, 4.5 * S * prog, 0, Math.PI * 2);
    c.fill();
    c.strokeStyle = accent;
    c.lineWidth = 1.4 * S;
    c.beginPath();
    c.arc(anchorX, anchorY, (9 + Math.sin(t * 4) * 2.5) * S * prog, 0, Math.PI * 2);
    c.stroke();

    // Leader line path
    c.strokeStyle = ink;
    c.lineWidth = 1.35 * S;
    c.beginPath();
    c.moveTo(anchorX, anchorY);
    const p1 = clampNum(prog * 1.8, 0, 1);
    c.lineTo(lerpNum(anchorX, elbowX, p1), lerpNum(anchorY, elbowY, p1));
    if (prog > 0.45) {
      const p2 = clampNum((prog - 0.45) / 0.55, 0, 1);
      c.lineTo(lerpNum(elbowX, connectX, p2), elbowY);
    }
    c.stroke();

    // Callout Card
    if (prog > 0.25) {
      const cardP = DKV_AGENCY_EXPO(clampNum((prog - 0.25) / 0.75, 0, 1));
      c.globalAlpha *= cardP;

      c.fillStyle = bg;
      c.shadowColor = "rgba(0,0,0,0.18)";
      c.shadowBlur = 18 * S;
      c.shadowOffsetY = 6 * S;
      c.fillRect(cx, cy, cardW, cardH);
      c.shadowColor = "transparent";

      c.strokeStyle = ink;
      c.lineWidth = 1.15 * S;
      c.strokeRect(cx, cy, cardW, cardH);
      c.fillStyle = accent;
      c.fillRect(cx, cy, 4.5 * S, cardH);

      c.textAlign = "left";
      c.textBaseline = "top";
      c.fillStyle = accent;
      c.font = `700 ${Math.round(10 * S)}px 'JetBrains Mono', monospace`;
      c.fillText(label.toUpperCase(), cx + 15 * S, cy + 12 * S, cardW - 24 * S);

      c.fillStyle = ink;
      c.font = `700 ${Math.round(19 * S)}px 'Playfair Display', Georgia, serif`;
      c.fillText(value, cx + 15 * S, cy + 31 * S, cardW - 24 * S);

      c.fillStyle = "rgba(24, 22, 21, 0.68)";
      c.font = `500 ${Math.round(10.5 * S)}px 'Plus Jakarta Sans', sans-serif`;
      c.fillText(sub, cx + 15 * S, cy + 63 * S, cardW - 24 * S);
    }
    c.restore();
  }

  /**
   * Clinical / Social Proof Card (v7.0 Dual-Signature + Auto Viewport Clamping)
   * Supports both:
   * - drawProofCard(ctx, x, y, w, opts)
   * - drawProofCard(ctx, x, y, w, h, opts)
   */
  function drawProofCard(ctxArg, x, y, w, arg5 = {}, arg6 = {}) {
    const c = ctxArg || targetCtx;
    const is6Arg = typeof arg5 === "number";
    const opts = (is6Arg ? arg6 : arg5) || {};
    const h = is6Arg ? Number(arg5 || 138 * S) : Number(opts.height || 138 * S);

    const prog = DKV_AGENCY_EXPO(clampNum(Number(opts.progress ?? 1), 0, 1));
    if (prog <= 0.001) return 0;

    const safe = getSafeBounds();
    const cardW = Math.min(Number(w || safe.w), W - 32 * S);
    const cx = clampNum(Number(x || safe.x), 16 * S, Math.max(16 * S, W - cardW - 16 * S));
    const cy = clampNum(Number(y || safe.y), 16 * S, Math.max(16 * S, H - h - 16 * S));

    const metric = String(opts.metric || opts.score || opts.rating || "97.8%");
    const headline = String(opts.headline || opts.title || "TERUJI KLINIS DALAM 14 HARI");
    const detail = String(opts.detail || opts.quote || opts.sub || "Tekstur kulit lebih halus, pori tampak rapat, dan hidrasi terkunci 24 jam.");
    const source = String(opts.source || opts.badge || "DERMATOLOGICAL ARCHIVE REPORT N°402");
    const accent = opts.accent || "#B85D38";
    const ink = opts.color || "#181615";
    const bg = opts.bg || "rgba(247, 243, 234, 0.95)";

    c.save();
    c.globalAlpha *= prog;
    c.translate(0, (1 - prog) * 20 * S);

    c.fillStyle = bg;
    c.shadowColor = "rgba(0,0,0,0.16)";
    c.shadowBlur = 18 * S;
    c.shadowOffsetY = 6 * S;
    c.fillRect(cx, cy, cardW, h);
    c.shadowColor = "transparent";

    c.strokeStyle = ink;
    c.lineWidth = 1.2 * S;
    c.strokeRect(cx, cy, cardW, h);

    // Left metric column
    const leftW = cardW * 0.34;
    c.fillStyle = ink;
    c.fillRect(cx, cy, leftW, h);

    c.fillStyle = "#F7F3EA";
    c.textAlign = "center";
    c.textBaseline = "middle";
    c.font = `700 ${Math.round(34 * S)}px 'Playfair Display', Georgia, serif`;
    c.fillText(metric, cx + leftW * 0.5, cy + h * 0.44, leftW - 16 * S);

    c.fillStyle = accent;
    c.font = `700 ${Math.round(9.5 * S)}px 'JetBrains Mono', monospace`;
    c.fillText("VERIFIED SCORE", cx + leftW * 0.5, cy + h * 0.74, leftW - 16 * S);

    // Right editorial copy
    const rx = cx + leftW + 18 * S;
    const rw = cardW - leftW - 32 * S;
    c.textAlign = "left";
    c.textBaseline = "top";
    c.fillStyle = accent;
    c.font = `700 ${Math.round(10 * S)}px 'JetBrains Mono', monospace`;
    c.fillText(source.toUpperCase(), rx, cy + 16 * S, rw);

    c.fillStyle = ink;
    c.font = `700 ${Math.round(16 * S)}px 'Plus Jakarta Sans', sans-serif`;
    c.fillText(headline, rx, cy + 36 * S, rw);

    c.fillStyle = "rgba(24, 22, 21, 0.78)";
    c.font = `400 ${Math.round(12 * S)}px 'Plus Jakarta Sans', sans-serif`;
    if (ui && typeof ui.wrapText === "function") {
      const wrapped = ui.wrapText(c, detail, rw);
      if (Array.isArray(wrapped)) {
        for (let i = 0; i < Math.min(2, wrapped.length); i++) {
          c.fillText(wrapped[i], rx, cy + (62 + i * 17) * S, rw);
        }
      }
    } else {
      c.fillText(detail, rx, cy + 64 * S, rw);
    }

    c.restore();
    return h;
  }

  function drawBeforeAfterWipe(ctxArg, x, y, w, h, splitProgress, drawBeforeFn, drawAfterFn, opts = {}) {
    const c = ctxArg || targetCtx;
    const split = clampNum(Number(splitProgress ?? 0.5), 0.05, 0.95);
    const splitX = x + w * split;
    const accent = opts.accent || "#B85D38";

    c.save();
    // Before layer
    c.save();
    c.beginPath();
    c.rect(x, y, w, h);
    c.clip();
    if (typeof drawBeforeFn === "function") drawBeforeFn(c);
    c.restore();

    // After layer clipped to left side
    c.save();
    c.beginPath();
    c.rect(x, y, w * split, h);
    c.clip();
    if (typeof drawAfterFn === "function") drawAfterFn(c);
    c.restore();

    // Precision optical divider bar
    c.strokeStyle = "#F7F3EA";
    c.lineWidth = 2.5 * S;
    c.beginPath();
    c.moveTo(splitX, y);
    c.lineTo(splitX, y + h);
    c.stroke();

    // Center reticle handle
    const handleY = y + h * 0.5;
    c.fillStyle = "#181615";
    c.beginPath();
    c.arc(splitX, handleY, 18 * S, 0, Math.PI * 2);
    c.fill();
    c.strokeStyle = accent;
    c.lineWidth = 2 * S;
    c.stroke();

    c.fillStyle = "#F7F3EA";
    c.font = `700 ${Math.round(10 * S)}px 'JetBrains Mono', monospace`;
    c.textAlign = "center";
    c.textBaseline = "middle";
    c.fillText("<>", splitX, handleY);
    c.restore();
  }

  function drawMacroLens(ctxArg, cx, cy, radius, opts = {}) {
    const c = ctxArg || targetCtx;
    const r = Math.max(24 * S, Number(radius || 115 * S));
    const zoom = clampNum(Number(opts.zoom || 1.75), 1.15, 3.5);
    const accent = opts.accent || "#B85D38";
    const label = String(opts.label || "MACRO TEXTURE 2.0X");

    c.save();
    // Magnified sample from current canvas
    const srcW = (r * 2) / zoom;
    const srcH = (r * 2) / zoom;
    const sx = clampNum(cx - srcW * 0.5, 0, Math.max(0, W - srcW));
    const sy = clampNum(cy - srcH * 0.5, 0, Math.max(0, H - srcH));

    c.save();
    c.beginPath();
    c.arc(cx, cy, r, 0, Math.PI * 2);
    c.clip();
    try {
      c.drawImage(c.canvas, sx, sy, srcW, srcH, cx - r, cy - r, r * 2, r * 2);
    } catch (_) {}

    // Subtle optical lens reflection gradient
    const lensGrad = c.createLinearGradient(cx - r, cy - r, cx + r, cy + r);
    lensGrad.addColorStop(0, "rgba(255,255,255,0.22)");
    lensGrad.addColorStop(0.45, "rgba(255,255,255,0)");
    lensGrad.addColorStop(1, "rgba(18,15,12,0.18)");
    c.fillStyle = lensGrad;
    c.fillRect(cx - r, cy - r, r * 2, r * 2);
    c.restore();

    // Precision optical brass bezel & degree ticks
    c.strokeStyle = "#181615";
    c.lineWidth = 3.5 * S;
    c.beginPath();
    c.arc(cx, cy, r, 0, Math.PI * 2);
    c.stroke();

    c.strokeStyle = accent;
    c.lineWidth = 1.4 * S;
    c.beginPath();
    c.arc(cx, cy, r + 5 * S, -0.8, 1.8);
    c.stroke();

    // Label tag below lens
    const tagW = 168 * S;
    const tagH = 26 * S;
    c.fillStyle = "#181615";
    c.fillRect(cx - tagW * 0.5, cy + r - 10 * S, tagW, tagH);
    c.fillStyle = "#F7F3EA";
    c.font = `700 ${Math.round(9.5 * S)}px 'JetBrains Mono', monospace`;
    c.textAlign = "center";
    c.textBaseline = "middle";
    c.fillText(label, cx, cy + r + 3 * S);
    c.restore();
  }

  /**
   * Bottom-Locked Safe-Zone Editorial CTA (v7.0 Dual-Signature)
   * Supports both:
   * - drawSafeCta(ctx, opts)
   * - drawSafeCta(ctx, safeRect, text, opts)
   * Strictly locks Y to the bottom safe zone ([H * 0.76, H * 0.86 - cardH] on 9:16) so it NEVER
   * collides with top headlines even if a caller passes `safeRect` (`y = H * 0.11`).
   */
  function drawSafeCta(ctxArg, arg2 = {}, arg3, arg4) {
    const c = ctxArg || targetCtx;
    let opts = {};
    let passedSafe = null;

    if (typeof arg2 === "string") {
      // Called as drawSafeCta(ctx, text, opts)
      opts = Object.assign({}, (arg3 && typeof arg3 === "object" ? arg3 : {}), { text: arg2 });
    } else if (typeof arg3 === "string" || (arg2 && typeof arg2 === "object" && arg2.w !== undefined && arg2.h !== undefined)) {
      // Called as drawSafeCta(ctx, safe, text, opts)
      passedSafe = arg2;
      opts = Object.assign({}, (arg4 && typeof arg4 === "object" ? arg4 : {}), {
        text: typeof arg3 === "string" ? arg3 : ((arg4 && arg4.text) || "CEK KERANJANG KUNING SEKARANG")
      });
    } else {
      opts = (arg2 && typeof arg2 === "object" ? arg2 : {}) || {};
    }

    const prog = DKV_AGENCY_EXPO(clampNum(Number(opts.progress ?? 1), 0, 1));
    if (prog <= 0.001) return;

    const safe = (passedSafe && passedSafe.w && passedSafe.h) ? passedSafe : getSafeBounds();

    const headline = String(opts.text || opts.headline || "CEK KERANJANG KUNING SEKARANG");
    const sub = String(opts.sub || "EDISI TERBATAS · JAMINAN ORISINAL RESMI");
    const badge = String(opts.badge || "OFFICIAL ARCHIVE SELECTION");
    const accent = opts.accent || "#B85D38";
    const bg = opts.bg || "#181615";
    const fg = opts.color || opts.textColor || "#F7F3EA";

    const cardH = 106 * S;
    const cardW = Math.min(safe.w, W * 0.78);
    const cardX = clampNum(safe.x || W * 0.07, 16 * S, Math.max(16 * S, W - cardW - 16 * S));

    // Bottom Safe-Zone Lock: ensure CTA always sits near the bottom of the safe area, never at the top!
    const isPortrait = H > W * 1.25;
    const minBottomY = isPortrait ? H * 0.74 : H * 0.68;
    const maxBottomY = isPortrait ? (H * 0.87 - cardH) : (H * 0.90 - cardH);
    const defaultBottomY = (safe.y + safe.h) - cardH - 8 * S;
    const rawY = opts.y !== undefined ? Number(opts.y) : defaultBottomY;
    const cardY = clampNum(rawY, minBottomY, Math.max(minBottomY, maxBottomY));

    c.save();
    c.globalAlpha *= prog;
    c.translate(0, (1 - prog) * 24 * S);

    // Architectural dark monolith card
    c.fillStyle = bg;
    c.shadowColor = "rgba(0,0,0,0.28)";
    c.shadowBlur = 24 * S;
    c.shadowOffsetY = 10 * S;
    c.fillRect(cardX, cardY, cardW, cardH);
    c.shadowColor = "transparent";

    c.strokeStyle = accent;
    c.lineWidth = 1.5 * S;
    c.strokeRect(cardX, cardY, cardW, cardH);

    // Left directional vector block pointing toward bottom-left yellow cart anchor
    const arrowBoxW = 74 * S;
    c.fillStyle = accent;
    c.fillRect(cardX, cardY, arrowBoxW, cardH);

    // Animated diagonal arrow pointing bottom-left
    const bob = Math.sin(t * 5.2) * 4.5 * S;
    const ax = cardX + arrowBoxW * 0.5 - bob * 0.5;
    const ay = cardY + cardH * 0.5 + bob * 0.5;
    c.strokeStyle = "#F7F3EA";
    c.lineWidth = 2.8 * S;
    c.lineCap = "round";
    c.lineJoin = "round";
    c.beginPath();
    c.moveTo(ax + 12 * S, ay - 12 * S);
    c.lineTo(ax - 10 * S, ay + 10 * S);
    c.moveTo(ax - 10 * S, ay - 4 * S);
    c.lineTo(ax - 10 * S, ay + 10 * S);
    c.lineTo(ax + 4 * S, ay + 10 * S);
    c.stroke();

    // Editorial CTA Copy
    const tx = cardX + arrowBoxW + 18 * S;
    const tw = cardW - arrowBoxW - 30 * S;
    c.textAlign = "left";
    c.textBaseline = "top";
    c.fillStyle = accent;
    c.font = `700 ${Math.round(9.5 * S)}px 'JetBrains Mono', monospace`;
    c.fillText(badge.toUpperCase(), tx, cardY + 15 * S, tw);

    c.fillStyle = fg;
    c.font = `700 ${Math.round(18.5 * S)}px 'Playfair Display', Georgia, serif`;
    c.fillText(headline, tx, cardY + 35 * S, tw);

    c.fillStyle = "rgba(247, 243, 234, 0.74)";
    c.font = `500 ${Math.round(11 * S)}px 'Plus Jakarta Sans', sans-serif`;
    c.fillText(sub, tx, cardY + 70 * S, tw);

    c.restore();
    return { x: cardX, y: cardY, w: cardW, h: cardH };
  }

  return Object.freeze({
    drawSpecCallout,
    drawProofCard,
    drawBeforeAfterWipe,
    drawMacroLens,
    drawSafeCta
  });
}

// =======================================================
// SCULPTURAL 3D FINE-ART & COMMERCIAL ENGINE (studio3D.art & studio3D.product)
// =======================================================
function makeProductLabelCanvasTexture(opts = {}) {
  if (typeof THREE === "undefined") return null;
  const brand = String(opts.brand || "ATELIER DKV");
  const title = String(opts.title || "EDITION N°06");
  const sub = String(opts.subtitle || "SCULPTURAL FORMULATION");
  const bg = opts.labelBg || "#F5EFE4";
  const ink = opts.labelInk || "#181512";
  const accent = opts.accent || "#B85D38";

  const c = makeCanvas(512, 512);
  const g = c.getContext("2d");
  if (!g) return null;

  g.fillStyle = bg;
  g.fillRect(0, 0, 512, 512);

  g.strokeStyle = accent;
  g.lineWidth = 4;
  g.strokeRect(24, 24, 464, 464);
  g.strokeStyle = "rgba(24,21,18,0.22)";
  g.lineWidth = 1.5;
  g.strokeRect(36, 36, 440, 440);

  g.fillStyle = accent;
  g.textAlign = "center";
  g.textBaseline = "middle";
  g.font = "700 22px 'JetBrains Mono', monospace";
  g.fillText(brand.toUpperCase(), 256, 110, 400);

  g.fillStyle = ink;
  g.font = "700 52px 'Playfair Display', Georgia, serif";
  g.fillText(title, 256, 235, 410);

  g.strokeStyle = accent;
  g.lineWidth = 3;
  g.beginPath();
  g.moveTo(136, 300);
  g.lineTo(376, 300);
  g.stroke();

  g.fillStyle = "rgba(24,21,18,0.75)";
  g.font = "600 19px 'Plus Jakarta Sans', sans-serif";
  g.fillText(sub.toUpperCase(), 256, 355, 400);
  g.font = "500 16px 'JetBrains Mono', monospace";
  g.fillText("PHI 1.618 · ARCHIVAL CRAFT", 256, 420, 400);

  const tex = new THREE.CanvasTexture(c);
  if (typeof applyColorTexEncoding === "function") applyColorTexEncoding(tex);
  return tex;
}

function resolve3DAssetTexture(assetName, fallbackOpts) {
  if (typeof THREE === "undefined") return null;
  if (assetName && typeof __mediaAssetImages !== "undefined") {
    const key = String(assetName).trim();
    const clean = key.replace(/\.[a-z0-9]+$/i, "").toLowerCase();
    let img = __mediaAssetImages.get(key) || __mediaAssetImages.get(clean);
    if (!img) {
      __mediaAssetImages.forEach((v, k) => {
        if (!img && k.toLowerCase() === clean) img = v;
      });
    }
    if (img && img.width > 0) {
      const tex = new THREE.Texture(img);
      tex.needsUpdate = true;
      if (typeof applyColorTexEncoding === "function") applyColorTexEncoding(tex);
      return { texture: tex, isCustom: true, width: img.width, height: img.height };
    }
  }
  return { texture: makeProductLabelCanvasTexture(fallbackOpts), isCustom: false, width: 512, height: 512 };
}

function attachStudio3DDkvExtensions(sceneApi, scene, camera, cam3D, enableShadows, W, H, t, p, rand) {
  if (!sceneApi || typeof THREE === "undefined") return sceneApi;

  const art3D = {
    /**
     * 1. Chiaroscuro Sundial Monolith & Architectural Gobo Light Rig
     */
    addSundialRig(opts = {}) {
      const group = new THREE.Group();
      const stoneCol = opts.stoneColor || "#DCD3C4";
      const plinthCol = opts.plinthColor || "#C8BFA8";
      const sunAngle = Number(opts.sunAngle ?? (p * Math.PI * 0.72 - 0.36));

      const stoneMat = new THREE.MeshStandardMaterial({
        color: stoneCol,
        roughness: 0.88,
        metalness: 0.04
      });
      const plinthMat = new THREE.MeshStandardMaterial({
        color: plinthCol,
        roughness: 0.82,
        metalness: 0.06
      });

      // Stepped travertine floor & circular sundial dais
      const floor = new THREE.Mesh(new THREE.PlaneGeometry(36, 36), stoneMat);
      floor.rotation.x = -Math.PI * 0.5;
      floor.receiveShadow = enableShadows;
      group.add(floor);

      const dais = new THREE.Mesh(new THREE.CylinderGeometry(2.35, 2.55, 0.42, 64), plinthMat);
      dais.position.set(0, 0.21, 0);
      dais.castShadow = enableShadows;
      dais.receiveShadow = enableShadows;
      group.add(dais);

      const innerPlinth = new THREE.Mesh(new THREE.CylinderGeometry(1.35, 1.42, 0.56, 64), stoneMat);
      innerPlinth.position.set(0, 0.68, 0);
      innerPlinth.castShadow = enableShadows;
      innerPlinth.receiveShadow = enableShadows;
      group.add(innerPlinth);

      // Architectural gobo colonnade fins that cast razor-sharp diagonal light slits
      const goboGroup = new THREE.Group();
      for (let i = -3; i <= 3; i++) {
        const fin = new THREE.Mesh(new THREE.BoxGeometry(0.42, 9.5, 1.8), stoneMat);
        fin.position.set(i * 1.45, 4.75, -3.6);
        fin.rotation.y = 0.28;
        fin.castShadow = enableShadows;
        fin.receiveShadow = enableShadows;
        goboGroup.add(fin);
      }
      // Arch lintel
      const lintel = new THREE.Mesh(new THREE.BoxGeometry(12, 1.4, 2.0), stoneMat);
      lintel.position.set(0, 8.8, -3.6);
      lintel.castShadow = enableShadows;
      goboGroup.add(lintel);
      group.add(goboGroup);

      // Rotating sundial brass degree ring
      const brassMat = new THREE.MeshStandardMaterial({
        color: opts.accent || "#C8A25A",
        roughness: 0.26,
        metalness: 0.88
      });
      const ring = new THREE.Mesh(new THREE.TorusGeometry(1.85, 0.025, 16, 96), brassMat);
      ring.rotation.x = Math.PI * 0.5;
      ring.position.y = 0.43;
      group.add(ring);

      // Dynamic sundial directional key light
      const keyLight = new THREE.DirectionalLight(opts.lightColor || "#FFF3DC", Number(opts.lightIntensity ?? 1.45));
      keyLight.position.set(Math.sin(sunAngle) * 8.5, 6.8, Math.cos(sunAngle) * 7.2 - 1.5);
      if (enableShadows) {
        keyLight.castShadow = true;
        keyLight.shadow.mapSize.width = 1024;
        keyLight.shadow.mapSize.height = 1024;
        keyLight.shadow.bias = -0.0005;
      }
      group.add(keyLight);

      scene.add(group);
      return { root: group, dais, innerPlinth, keyLight, podiumTopY: 0.96 };
    },

    /**
     * 2. Kinetic Calder Mobile & Optical Glass Prism Rig
     */
    createCalderMobile(items = [], opts = {}) {
      const root = new THREE.Group();
      const pos = opts.pos || [0, 3.8, 0];
      root.position.set(pos[0], pos[1], pos[2]);

      const brassMat = new THREE.MeshStandardMaterial({
        color: opts.wireColor || "#D4AF37",
        roughness: 0.22,
        metalness: 0.92
      });
      const glassMat = new THREE.MeshPhysicalMaterial({
        color: opts.glassColor || "#EBF4FF",
        roughness: 0.08,
        metalness: 0.05,
        transmission: 0.78,
        transparent: true,
        opacity: 0.88,
        ior: 1.5
      });

      // Primary suspension stem
      const stem = new THREE.Mesh(new THREE.CylinderGeometry(0.022, 0.022, 2.2, 16), brassMat);
      stem.position.y = 1.1;
      root.add(stem);

      // Primary balanced cross-arm with damped harmonic oscillation
      const arm1 = new THREE.Group();
      arm1.rotation.y = Math.sin(t * 0.85) * 0.42 + t * 0.22;
      arm1.rotation.z = Math.sin(t * 1.35) * 0.08;
      root.add(arm1);

      const bar1 = new THREE.Mesh(new THREE.CylinderGeometry(0.02, 0.02, 4.4, 20), brassMat);
      bar1.rotation.z = Math.PI * 0.5;
      arm1.add(bar1);

      // Left counterweight: Optical Glass Disc Lens
      const lensPivot = new THREE.Group();
      lensPivot.position.set(-2.1, -0.9, 0);
      lensPivot.rotation.y = -t * 0.65;
      const lensWire = new THREE.Mesh(new THREE.CylinderGeometry(0.015, 0.015, 1.8, 12), brassMat);
      lensWire.position.y = 0.9;
      lensPivot.add(lensWire);

      const lensDisc = new THREE.Mesh(new THREE.CylinderGeometry(0.82, 0.82, 0.12, 48), glassMat);
      lensDisc.rotation.x = Math.PI * 0.5;
      const lensRim = new THREE.Mesh(new THREE.TorusGeometry(0.82, 0.03, 16, 64), brassMat);
      lensPivot.add(lensDisc);
      lensPivot.add(lensRim);
      arm1.add(lensPivot);

      // Right sub-arm holding counterweight capsules
      const arm2 = new THREE.Group();
      arm2.position.set(2.1, -0.75, 0);
      arm2.rotation.y = Math.cos(t * 1.1) * 0.55;
      arm2.rotation.z = Math.cos(t * 1.6) * 0.11;
      const wire2 = new THREE.Mesh(new THREE.CylinderGeometry(0.016, 0.016, 1.5, 12), brassMat);
      wire2.position.y = 0.75;
      arm2.add(wire2);

      const bar2 = new THREE.Mesh(new THREE.CylinderGeometry(0.016, 0.016, 2.6, 16), brassMat);
      bar2.rotation.z = Math.PI * 0.5;
      arm2.add(bar2);

      const palette = opts.colors || ["#B85D38", "#1E3A5F", "#E6D7C3"];
      for (let i = 0; i < 2; i++) {
        const side = i === 0 ? -1.25 : 1.25;
        const pMat = new THREE.MeshStandardMaterial({
          color: palette[i % palette.length],
          roughness: 0.35,
          metalness: 0.18
        });
        const drop = new THREE.Mesh(
          i === 0 ? new THREE.SphereGeometry(0.42, 32, 32) : new THREE.OctahedronGeometry(0.46, 0),
          pMat
        );
        drop.position.set(side, -0.85, 0);
        drop.castShadow = enableShadows;
        const w = new THREE.Mesh(new THREE.CylinderGeometry(0.012, 0.012, 1.7, 10), brassMat);
        w.position.set(side, -0.42, 0);
        arm2.add(w);
        arm2.add(drop);
      }
      arm1.add(arm2);

      scene.add(root);
      return { root, arm1, arm2, lensPivot };
    },

    /**
     * 3. Wabi-Sabi Kintsugi Fracture Stage & Liquid Silk Wave
     */
    createKintsugiStage(opts = {}) {
      const root = new THREE.Group();
      const fractureProg = DKV_AGENCY_EXPO(clampNum(Number(opts.progress ?? p), 0, 1));
      const goldCol = opts.goldColor || "#F2C96D";
      const ceramicCol = opts.ceramicColor || "#18191D";

      const ceramicMat = new THREE.MeshStandardMaterial({
        color: ceramicCol,
        roughness: 0.68,
        metalness: 0.12
      });
      const goldMat = new THREE.MeshStandardMaterial({
        color: goldCol,
        emissive: goldCol,
        emissiveIntensity: 0.55 + Math.sin(t * 3.2) * 0.18,
        roughness: 0.18,
        metalness: 0.96
      });

      // Flowing liquid silk floor mesh displaced by smooth harmonic waves
      const silkGeo = new THREE.PlaneGeometry(26, 26, 44, 44);
      const posAttr = silkGeo.attributes.position;
      for (let i = 0; i < posAttr.count; i++) {
        const vx = posAttr.getX(i);
        const vy = posAttr.getY(i);
        const dist = Math.hypot(vx, vy);
        const wave = Math.sin(dist * 0.85 - t * 2.1) * 0.16 * Math.exp(-dist * 0.08);
        posAttr.setZ(i, wave);
      }
      silkGeo.computeVertexNormals();
      const silkMat = new THREE.MeshStandardMaterial({
        color: opts.silkColor || "#121317",
        roughness: 0.24,
        metalness: 0.62
      });
      const silkFloor = new THREE.Mesh(silkGeo, silkMat);
      silkFloor.rotation.x = -Math.PI * 0.5;
      silkFloor.receiveShadow = enableShadows;
      root.add(silkFloor);

      // Fractured volcanic ceramic pedestal slabs with golden Kintsugi veins between them
      const slabCount = 6;
      const spread = (1 - fractureProg) * 0.45 + 0.04;
      for (let i = 0; i < slabCount; i++) {
        const ang = (i / slabCount) * Math.PI * 2;
        const slab = new THREE.Mesh(new THREE.CylinderGeometry(1.45, 1.58, 0.82, 6, 1, false, ang, (Math.PI * 2) / slabCount - 0.04), ceramicMat);
        slab.position.set(Math.cos(ang + 0.5) * spread, 0.42 + (1 - fractureProg) * (i % 2) * 0.18, Math.sin(ang + 0.5) * spread);
        slab.castShadow = enableShadows;
        slab.receiveShadow = enableShadows;
        root.add(slab);

        // Glowing Kintsugi gold vein along the seam
        const vein = new THREE.Mesh(new THREE.BoxGeometry(0.055, 0.86, 1.48), goldMat);
        vein.position.set(Math.cos(ang) * 0.72, 0.44, Math.sin(ang) * 0.72);
        vein.rotation.y = -ang;
        root.add(vein);
      }

      // Top golden Kintsugi crown ring
      const crown = new THREE.Mesh(new THREE.TorusGeometry(1.42, 0.032, 16, 72), goldMat);
      crown.rotation.x = Math.PI * 0.5;
      crown.position.y = 0.84;
      root.add(crown);

      scene.add(root);
      return { root, silkFloor, crown, podiumTopY: 0.86 };
    }
  };

  const product3D = {
    /**
     * High-segment 3D Product Packaging Primitives with automatic UV label or local photo texture
     * Types: bottle | spray_bottle | dropper_serum | pouch | box | jar
     */
    addPackaging(type = "dropper_serum", opts = {}) {
      const kind = String(type || "dropper_serum").toLowerCase().trim();
      const group = new THREE.Group();
      const pos = opts.pos || opts.position || [0, 0.9, 0];
      const rot = opts.rot || opts.rotation || [0, t * 0.45, 0];
      const scale = Number(opts.scale ?? 1.0);
      group.position.set(pos[0] || 0, pos[1] || 0, pos[2] || 0);
      group.rotation.set(rot[0] || 0, rot[1] || 0, rot[2] || 0);
      group.scale.setScalar(scale);

      const bodyCol = opts.bodyColor || "#241C16";
      const accentCol = opts.capColor || opts.accent || "#C8A25A";
      const resolvedTex = resolve3DAssetTexture(opts.asset, opts);

      const bodyMat = new THREE.MeshPhysicalMaterial({
        color: bodyCol,
        roughness: Number(opts.roughness ?? 0.16),
        metalness: Number(opts.metalness ?? 0.08),
        clearcoat: 0.85,
        clearcoatRoughness: 0.12
      });
      const capMat = new THREE.MeshStandardMaterial({
        color: accentCol,
        roughness: 0.24,
        metalness: 0.9
      });
      const labelMat = new THREE.MeshStandardMaterial({
        map: resolvedTex ? resolvedTex.texture : null,
        roughness: 0.42,
        metalness: 0.04
      });

      if (kind === "box") {
        const boxMesh = new THREE.Mesh(new THREE.BoxGeometry(1.35, 2.1, 0.85), bodyMat);
        boxMesh.position.y = 1.05;
        boxMesh.castShadow = enableShadows;
        boxMesh.receiveShadow = enableShadows;
        group.add(boxMesh);

        const frontPlate = new THREE.Mesh(new THREE.PlaneGeometry(1.18, 1.75), labelMat);
        frontPlate.position.set(0, 1.05, 0.432);
        group.add(frontPlate);
      } else if (kind === "jar") {
        const jarBody = new THREE.Mesh(new THREE.CylinderGeometry(0.95, 0.88, 1.05, 48), bodyMat);
        jarBody.position.y = 0.525;
        jarBody.castShadow = enableShadows;
        group.add(jarBody);

        const jarLabel = new THREE.Mesh(new THREE.CylinderGeometry(0.96, 0.90, 0.62, 48, 1, true, -Math.PI * 0.45, Math.PI * 0.9), labelMat);
        jarLabel.position.y = 0.525;
        group.add(jarLabel);

        const lid = new THREE.Mesh(new THREE.CylinderGeometry(0.98, 0.98, 0.34, 48), capMat);
        lid.position.y = 1.18;
        lid.castShadow = enableShadows;
        group.add(lid);
      } else if (kind === "pouch") {
        const pouchGeo = new THREE.CylinderGeometry(0.68, 0.88, 2.15, 36);
        pouchGeo.scale(1.15, 1.0, 0.48);
        const pouchMesh = new THREE.Mesh(pouchGeo, bodyMat);
        pouchMesh.position.y = 1.08;
        pouchMesh.castShadow = enableShadows;
        group.add(pouchMesh);

        const frontLabel = new THREE.Mesh(new THREE.PlaneGeometry(1.05, 1.35), labelMat);
        frontLabel.position.set(0, 1.05, 0.42);
        group.add(frontLabel);

        const cap = new THREE.Mesh(new THREE.CylinderGeometry(0.18, 0.22, 0.28, 24), capMat);
        cap.position.y = 2.28;
        group.add(cap);
      } else {
        // High-segment lathe silhouette for bottle / spray_bottle / dropper_serum
        const pts = [
          new THREE.Vector2(0.0, 0.0),
          new THREE.Vector2(0.72, 0.0),
          new THREE.Vector2(0.78, 0.12),
          new THREE.Vector2(0.78, 1.45),
          new THREE.Vector2(0.64, 1.72),
          new THREE.Vector2(0.28, 1.88),
          new THREE.Vector2(0.28, 2.08)
        ];
        const latheGeo = new THREE.LatheGeometry(pts, 56);
        const bottleMesh = new THREE.Mesh(latheGeo, bodyMat);
        bottleMesh.castShadow = enableShadows;
        bottleMesh.receiveShadow = enableShadows;
        group.add(bottleMesh);

        // Cylindrical wrap-around label
        const labelCyl = new THREE.Mesh(
          new THREE.CylinderGeometry(0.788, 0.788, 1.08, 56, 1, true, -Math.PI * 0.55, Math.PI * 1.1),
          labelMat
        );
        labelCyl.position.y = 0.82;
        group.add(labelCyl);

        // Metallic collar
        const collar = new THREE.Mesh(new THREE.CylinderGeometry(0.34, 0.34, 0.32, 36), capMat);
        collar.position.y = 2.16;
        collar.castShadow = enableShadows;
        group.add(collar);

        if (kind === "dropper_serum") {
          const bulbMat = new THREE.MeshStandardMaterial({ color: "#151413", roughness: 0.72, metalness: 0.05 });
          const bulb = new THREE.Mesh(new THREE.SphereGeometry(0.24, 32, 24), bulbMat);
          bulb.scale.set(1, 1.45, 1);
          bulb.position.y = 2.48;
          group.add(bulb);
        } else if (kind === "spray_bottle") {
          const nozzle = new THREE.Mesh(new THREE.CylinderGeometry(0.22, 0.26, 0.28, 32), capMat);
          nozzle.position.y = 2.42;
          group.add(nozzle);
        }
      }

      scene.add(group);
      // Expose THREE.Group directly (with .rotation/.position/.scale) PLUS backward-compatible .root & .isCustomAsset
      group.root = group;
      group.isCustomAsset = Boolean(resolvedTex && resolvedTex.isCustom);
      return group;
    },

    /**
     * 2.5D / 3D Hero Cutout Plane with volumetric rim backing (or automatic 3D packaging fallback if asset isn't uploaded yet)
     */
    addHeroCutout(assetName, opts = {}) {
      const resolved = resolve3DAssetTexture(assetName, opts);
      if (!resolved || !resolved.isCustom) {
        return this.addPackaging(opts.fallbackType || "dropper_serum", opts);
      }
      const group = new THREE.Group();
      const pos = opts.pos || opts.position || [0, 1.1, 0];
      group.position.set(pos[0] || 0, pos[1] || 0, pos[2] || 0);

      const aspectImg = resolved.width / Math.max(1, resolved.height);
      const h = Number(opts.height ?? 2.35);
      const w = h * aspectImg;

      const mat = new THREE.MeshStandardMaterial({
        map: resolved.texture,
        transparent: true,
        alphaTest: 0.05,
        roughness: 0.32,
        metalness: 0.06,
        side: THREE.DoubleSide
      });
      const plane = new THREE.Mesh(new THREE.PlaneGeometry(w, h), mat);
      plane.position.y = h * 0.5;
      plane.castShadow = enableShadows;
      group.add(plane);

      const rot = opts.rot || opts.rotation;
      if (rot) {
        group.rotation.set(rot[0] || 0, rot[1] || 0, rot[2] || 0);
      }
      scene.add(group);
      group.root = group;
      group.isCustomAsset = true;
      return group;
    }
  };

  // Commercial Camera Choreography Presets on cam3D
  if (cam3D) {
    cam3D.commercialMove = function (presetName, progressArg, opts = {}) {
      const mode = String(presetName || "sculptural_pan").toLowerCase().trim();
      const prog = clampNum(Number(progressArg ?? p), 0, 1);
      const eased = DKV_SILK_QUINT(prog);
      const tgt = opts.target || [0, 1.35, 0];
      const baseDist = Number(opts.distance ?? 5.4);

      if (mode === "sundial_orbit") {
        const az = lerpNum(-0.58, 0.64, eased);
        const elev = lerpNum(0.36, 0.16, eased);
        const dist = lerpNum(baseDist * 1.12, baseDist * 0.92, eased);
        camera.position.set(
          tgt[0] + Math.sin(az) * Math.cos(elev) * dist,
          tgt[1] + Math.sin(elev) * dist,
          tgt[2] + Math.cos(az) * Math.cos(elev) * dist
        );
        camera.lookAt(tgt[0], tgt[1], tgt[2]);
      } else if (mode === "macro_tilt_reveal") {
        const yPos = lerpNum(tgt[1] - 0.65, tgt[1] + 0.55, eased);
        const lookY = lerpNum(tgt[1] - 0.35, tgt[1] + 0.25, eased);
        const dist = lerpNum(baseDist * 0.78, baseDist * 0.96, eased);
        camera.position.set(tgt[0] + Math.sin(prog * 0.8) * 0.6, yPos, tgt[2] + dist);
        camera.lookAt(tgt[0], lookY, tgt[2]);
      } else if (mode === "rack_focus_push") {
        const dist = lerpNum(baseDist * 1.28, baseDist * 0.82, eased);
        camera.position.set(tgt[0] + (1 - eased) * 0.8, tgt[1] + 0.35, tgt[2] + dist);
        camera.lookAt(tgt[0], tgt[1], tgt[2]);
        if (typeof cam3D.setFocus === "function") {
          cam3D.setFocus(dist, lerpNum(0.14, 0.03, eased));
        }
      } else {
        // sculptural_pan
        const az = lerpNum(-0.38, 0.42, eased);
        const dist = lerpNum(baseDist * 1.08, baseDist * 0.9, eased);
        camera.position.set(
          tgt[0] + Math.sin(az) * dist,
          tgt[1] + lerpNum(0.55, 0.25, eased),
          tgt[2] + Math.cos(az) * dist
        );
        camera.lookAt(tgt[0], tgt[1], tgt[2]);
      }
      camera.updateMatrixWorld(true);
    };
  }

  sceneApi.art = Object.freeze(art3D);
  sceneApi.product = Object.freeze(product3D);
  return sceneApi;
}
