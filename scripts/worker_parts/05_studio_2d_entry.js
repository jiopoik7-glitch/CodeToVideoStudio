// =======================================================
// SOFTWARE 3D FALLBACK (d3), 2D MOTION PRO SUITE (ui, fx) & WORKER ENTRY
// =======================================================
const d3 = Object.freeze({
  rotX(v, a) { const c = Math.cos(a), s = Math.sin(a); return [v[0], v[1]*c - v[2]*s, v[1]*s + v[2]*c]; },
  rotY(v, a) { const c = Math.cos(a), s = Math.sin(a); return [v[0]*c + v[2]*s, v[1], -v[0]*s + v[2]*c]; },
  rotZ(v, a) { const c = Math.cos(a), s = Math.sin(a); return [v[0]*c - v[1]*s, v[0]*s + v[1]*c, v[2]]; },
  norm(a) { const m = Math.hypot(a[0], a[1], a[2]) || 1; return [a[0]/m, a[1]/m, a[2]/m]; },
  dot(a, b) { return a[0]*b[0] + a[1]*b[1] + a[2]*b[2]; },
  cross(a, b) { return [a[1]*b[2]-a[2]*b[1], a[2]*b[0]-a[0]*b[2], a[0]*b[1]-a[1]*b[0]]; },
  sub(a, b) { return [a[0]-b[0], a[1]-b[1], a[2]-b[2]]; },
  camera(eye, target, fovRad, W, H, cyRatio) {
    const fwd = d3.norm(d3.sub(target, eye)), right = d3.norm(d3.cross(fwd, [0, 1, 0])), up = d3.cross(right, fwd);
    const focal = (Math.min(W, H) * 0.9) / Math.tan((fovRad || 0.72) * 0.5), cx = W * 0.5, cy = H * (cyRatio !== undefined ? cyRatio : 0.5);
    return (pt) => {
      const d = d3.sub(pt, eye), px = d3.dot(d, right), py = d3.dot(d, up), pz = d3.dot(d, fwd);
      if (pz < 0.25) return null;
      const k = focal / pz; return [cx + px * k, cy - py * k, pz];
    };
  },
  createScene(eye, target, fovRad, W, H, cyRatio) {
    const proj = d3.camera(eye, target, fovRad, W, H, cyRatio), q = [];
    return {
      project: proj,
      poly(verts, colHex, opts) {
        const o = opts || {}, ps = []; let sz = 0;
        for (let i = 0; i < verts.length; i++) { const pr = proj(verts[i]); if (!pr) return; ps.push(pr); sz += pr[2]; }
        q.push({ z: sz / verts.length, ps, c: rgbStr(parseHexRGB(colHex, [220, 60, 85]), o.alpha) });
      },
      render(c) {
        q.sort((a, b) => b.z - a.z);
        for (let i = 0; i < q.length; i++) {
          const it = q[i]; c.beginPath(); c.moveTo(it.ps[0][0], it.ps[0][1]);
          for (let k = 1; k < it.ps.length; k++) c.lineTo(it.ps[k][0], it.ps[k][1]);
          c.closePath(); c.fillStyle = it.c; c.fill();
        }
      }
    };
  }
});

function makeUiApi(S) {
  const rrectFn = (c, x, y, w, h, r) => {
    const rr = Math.max(0, Math.min(r || 0, w * 0.5, h * 0.5));
    c.beginPath();
    c.moveTo(x + rr, y); c.lineTo(x + w - rr, y); c.quadraticCurveTo(x + w, y, x + w, y + rr);
    c.lineTo(x + w, y + h - rr); c.quadraticCurveTo(x + w, y + h, x + w - rr, y + h);
    c.lineTo(x + rr, y + h); c.quadraticCurveTo(x, y + h, x, y + h - rr);
    c.lineTo(x, y + rr); c.quadraticCurveTo(x, y, x + rr, y); c.closePath();
  };

  const drawGlassBase = (c, x, y, w, h, r, opts) => {
    const o = opts || {}, light = !!o.light, rad = r !== undefined ? r : 28 * S, sweep = o.sweep !== undefined ? o.sweep : -1;
    c.save();
    c.shadowColor = light ? "rgba(18, 28, 42, 0.13)" : "rgba(0, 0, 0, 0.44)";
    c.shadowBlur = 40 * S; c.shadowOffsetY = 14 * S;
    const bg = c.createLinearGradient(x, y, x + w * 0.15, y + h);
    if (light) {
      bg.addColorStop(0, "rgba(255, 255, 255, 0.88)"); bg.addColorStop(0.5, "rgba(247, 250, 255, 0.72)"); bg.addColorStop(1, "rgba(255, 255, 255, 0.80)");
    } else {
      bg.addColorStop(0, "rgba(255, 255, 255, 0.16)"); bg.addColorStop(0.45, "rgba(255, 255, 255, 0.065)"); bg.addColorStop(1, "rgba(255, 255, 255, 0.11)");
    }
    c.fillStyle = bg; rrectFn(c, x, y, w, h, rad); c.fill(); c.restore();

    c.save(); rrectFn(c, x, y, w, h, rad); c.clip();
    const specR = Math.max(w, h) * 0.82;
    const sheen = c.createRadialGradient(x + w * 0.18, y - h * 0.12, 0, x + w * 0.18, y - h * 0.12, specR);
    sheen.addColorStop(0, light ? "rgba(255,255,255,0.72)" : "rgba(255,255,255,0.20)");
    sheen.addColorStop(0.42, light ? "rgba(255,255,255,0.18)" : "rgba(255,255,255,0.05)");
    sheen.addColorStop(1, "rgba(255,255,255,0)");
    c.fillStyle = sheen; c.fillRect(x, y, w, h);

    if (sweep >= 0) {
      const sx = lerpNum(x - w * 0.55, x + w * 1.55, sweep % 1);
      const beam = c.createLinearGradient(sx - w * 0.24, y, sx + w * 0.24, y + h);
      beam.addColorStop(0, "rgba(255,255,255,0)");
      beam.addColorStop(0.5, light ? "rgba(255,255,255,0.52)" : "rgba(215,236,255,0.18)");
      beam.addColorStop(1, "rgba(255,255,255,0)");
      c.fillStyle = beam; c.fillRect(x, y, w, h);
    }
    c.restore();

    c.save();
    const rim = c.createLinearGradient(x, y, x + w, y + h);
    if (o.chromatic !== false) {
      rim.addColorStop(0, light ? "rgba(255,255,255,0.98)" : "rgba(255,255,255,0.56)");
      rim.addColorStop(0.35, light ? "rgba(165,212,255,0.48)" : "rgba(155,212,255,0.24)");
      rim.addColorStop(0.70, light ? "rgba(255,198,224,0.32)" : "rgba(255,255,255,0.12)");
      rim.addColorStop(1, light ? "rgba(255,255,255,0.88)" : "rgba(255,255,255,0.38)");
    } else {
      rim.addColorStop(0, light ? "rgba(255,255,255,0.95)" : "rgba(255,255,255,0.42)");
      rim.addColorStop(1, light ? "rgba(255,255,255,0.72)" : "rgba(255,255,255,0.26)");
    }
    c.strokeStyle = rim; c.lineWidth = Math.max(1.3, 2.1 * S); rrectFn(c, x, y, w, h, rad); c.stroke(); c.restore();
  };

  const drawGlowFn = (c, x, y, r, hex, alpha) => {
    const g = c.createRadialGradient(x, y, 0, x, y, r), rgb = parseHexRGB(hex, [220, 230, 242]);
    g.addColorStop(0, "rgba(" + rgb[0] + "," + rgb[1] + "," + rgb[2] + "," + clampNum(alpha, 0, 1) + ")");
    g.addColorStop(0.55, "rgba(" + rgb[0] + "," + rgb[1] + "," + rgb[2] + "," + clampNum(alpha * 0.25, 0, 1) + ")");
    g.addColorStop(1, "rgba(" + rgb[0] + "," + rgb[1] + "," + rgb[2] + ",0)");
    c.fillStyle = g; c.beginPath(); c.arc(x, y, r, 0, Math.PI * 2); c.fill();
  };

  // After Effects-style Trim Path along polyline points [[x,y], ...] with arrow or glowing head!
  const drawTrimPathFn = (c, pts, prog, opts) => {
    if (!Array.isArray(pts) || pts.length < 2) return null;
    const o = opts || {}, k = clampNum(prog === undefined ? 1 : prog, 0, 1);
    if (k <= 0.002) return null;
    const segLens = []; let totalLen = 0;
    for (let i = 0; i < pts.length - 1; i++) {
      const l = Math.hypot(pts[i + 1][0] - pts[i][0], pts[i + 1][1] - pts[i][1]);
      segLens.push(l); totalLen += l;
    }
    if (totalLen < 0.001) return null;
    const targetLen = totalLen * k;
    let acc = 0, tip = pts[0], prev = pts[0];
    c.save();
    c.strokeStyle = o.color || "#FFFFFF";
    c.lineWidth = o.width || Math.max(2, 3.6 * S);
    c.lineCap = "round"; c.lineJoin = "round";
    if (o.dash) c.setLineDash(o.dash);
    c.beginPath(); c.moveTo(pts[0][0], pts[0][1]);
    for (let i = 0; i < segLens.length; i++) {
      if (acc + segLens[i] >= targetLen) {
        const u = (targetLen - acc) / Math.max(0.0001, segLens[i]);
        const nx = lerpNum(pts[i][0], pts[i + 1][0], u), ny = lerpNum(pts[i][1], pts[i + 1][1], u);
        c.lineTo(nx, ny); prev = pts[i]; tip = [nx, ny]; break;
      } else {
        c.lineTo(pts[i + 1][0], pts[i + 1][1]); acc += segLens[i]; prev = pts[i]; tip = pts[i + 1];
      }
    }
    c.stroke();
    c.setLineDash([]);
    if (o.arrow && k > 0.1) {
      const ang = Math.atan2(tip[1] - prev[1], tip[0] - prev[0]), asz = o.arrowSize || (14 * S);
      c.fillStyle = o.color || "#FFFFFF";
      c.beginPath(); c.moveTo(tip[0], tip[1]);
      c.lineTo(tip[0] - Math.cos(ang - 0.5) * asz, tip[1] - Math.sin(ang - 0.5) * asz);
      c.lineTo(tip[0] - Math.cos(ang + 0.5) * asz, tip[1] - Math.sin(ang + 0.5) * asz);
      c.closePath(); c.fill();
    }
    if (o.dot) {
      drawGlowFn(c, tip[0], tip[1], 16 * S, o.color || "#FFFFFF", 0.65);
      c.fillStyle = "#FFFFFF"; c.beginPath(); c.arc(tip[0], tip[1], 5 * S, 0, Math.PI * 2); c.fill();
    }
    c.restore();
    return { x: tip[0], y: tip[1] };
  };

  return Object.freeze({
    clamp: clampNum, lerp: lerpNum, seg: (val, a, b) => clampNum((val - a) / Math.max(0.0001, b - a), 0, 1),
    rgba(hex, alpha) { const c = parseHexRGB(hex, [17, 24, 20]); return "rgba(" + c[0] + "," + c[1] + "," + c[2] + "," + clampNum(alpha, 0, 1) + ")"; },
    mixColor(h1, h2, u) {
      const a = parseHexRGB(h1, [15, 23, 42]), b = parseHexRGB(h2, [235, 240, 246]), k = clampNum(u, 0, 1);
      return "rgb(" + Math.round(lerpNum(a[0],b[0],k)) + "," + Math.round(lerpNum(a[1],b[1],k)) + "," + Math.round(lerpNum(a[2],b[2],k)) + ")";
    },
    rrect: rrectFn,
    wrapText(c, text, maxW) {
      const words = String(text || "").trim().split(/\s+/).filter(Boolean);
      if (!words.length) return [""];
      const out = []; let cur = words[0];
      for (let i = 1; i < words.length; i++) {
        const nxt = cur + " " + words[i];
        if (c.measureText(nxt).width <= maxW) cur = nxt; else { out.push(cur); cur = words[i]; }
      }
      out.push(cur); return out;
    },
    drawGrid(c, W, H, stepPx, colStr) {
      const st = Math.max(24, stepPx || 120 * S);
      c.save(); c.strokeStyle = colStr || "rgba(255,255,255,0.038)"; c.lineWidth = Math.max(1, 1.1 * S); c.beginPath();
      for (let x = 0; x <= W; x += st) { c.moveTo(x, 0); c.lineTo(x, H); }
      for (let y = 0; y <= H; y += st) { c.moveTo(0, y); c.lineTo(W, y); }
      c.stroke(); c.restore();
    },
    drawVignette(c, W, H, strength, light) {
      const g = c.createRadialGradient(W * 0.5, H * 0.46, Math.min(W, H) * 0.34, W * 0.5, H * 0.5, Math.max(W, H) * 0.78);
      g.addColorStop(0, "rgba(0,0,0,0)");
      g.addColorStop(1, light ? ("rgba(28,36,48," + clampNum(strength || 0.10, 0, 0.6) + ")") : ("rgba(0,0,0," + clampNum(strength || 0.38, 0, 0.85) + ")"));
      c.fillStyle = g; c.fillRect(0, 0, W, H);
    },
    drawGlow: drawGlowFn,
    drawTrimPath: drawTrimPathFn,
    // SVG Path2D renderer with optional stroke Trim-Path animation!
    drawSvg(c, dStr, x, y, scale, opts) {
      if (typeof Path2D === "undefined" || !dStr) return;
      const o = opts || {}, sc = scale !== undefined ? scale : S, path = new Path2D(String(dStr));
      c.save();
      c.translate(x || 0, y || 0);
      if (o.rot) c.rotate(o.rot);
      c.scale(sc, sc);
      if (o.fill) { c.fillStyle = o.fill; c.fill(path); }
      if (o.stroke) {
        c.strokeStyle = o.stroke;
        c.lineWidth = o.lineWidth || 2.5;
        c.lineCap = "round"; c.lineJoin = "round";
        if (o.trim !== undefined && o.trim < 0.999) {
          const total = o.pathLength || 600;
          const drawn = Math.max(0.01, total * clampNum(o.trim, 0, 1));
          c.setLineDash([drawn, total + 10]);
        }
        c.stroke(path);
      }
      c.restore();
    },
    // Auto-Fit Display Typography with custom tracking, gradient fill & stroke
    drawDisplayText(c, text, x, y, maxW, opts) {
      const o = opts || {}, s = String(text || ""), weight = o.weight || "800", family = o.font || "sans-serif";
      let fSize = Math.round(o.size || 78 * S);
      const minSize = Math.round(o.minSize || 24 * S), track = o.tracking || 0;
      const measureTracked = (str, fs) => {
        c.font = weight + " " + fs + "px " + family;
        if (!track) return c.measureText(str).width;
        let w = 0; for (let i = 0; i < str.length; i++) w += c.measureText(str[i]).width + (i < str.length - 1 ? track : 0);
        return w;
      };
      while (fSize > minSize && measureTracked(s, fSize) > maxW) fSize = Math.max(minSize, Math.floor(fSize * 0.94));
      const tw = measureTracked(s, fSize);
      const sx = o.align === "center" ? x - tw * 0.5 : (o.align === "right" ? x - tw : x);
      c.save();
      c.font = weight + " " + fSize + "px " + family;
      c.textBaseline = o.baseline || "top"; c.textAlign = "left";
      if (o.shadow) { c.shadowColor = o.shadow; c.shadowBlur = 18 * S; c.shadowOffsetY = 6 * S; }
      if (Array.isArray(o.gradient) && o.gradient.length >= 2) {
        const gr = c.createLinearGradient(sx, y, sx + tw, y + fSize);
        gr.addColorStop(0, o.gradient[0]); gr.addColorStop(1, o.gradient[1]);
        c.fillStyle = gr;
      } else {
        c.fillStyle = o.color || "#FFFFFF";
      }
      if (!track) {
        if (o.stroke) { c.strokeStyle = o.stroke; c.lineWidth = o.strokeWidth || 3 * S; c.strokeText(s, sx, y); }
        c.fillText(s, sx, y);
      } else {
        let cx = sx;
        for (let i = 0; i < s.length; i++) {
          if (o.stroke) { c.strokeStyle = o.stroke; c.lineWidth = o.strokeWidth || 3 * S; c.strokeText(s[i], cx, y); }
          c.fillText(s[i], cx, y);
          cx += c.measureText(s[i]).width + track;
        }
      }
      c.restore();
      return { fontSize: fSize, width: tw };
    },
    // 3D-to-2D AR / Apple Keynote Callout Pin (anchors to sc.project() screen coordinates!)
    drawCallout(c, projPt, title, sub, opts) {
      if (!projPt || projPt.visible === false) return;
      const o = opts || {}, k = ease.snap(clampNum(o.prog === undefined ? 1 : o.prog, 0, 1));
      if (k <= 0.01) return;
      const dx = (o.dx !== undefined ? o.dx : 110) * S, dy = (o.dy !== undefined ? o.dy : -110) * S;
      const col = o.color || "#4AA3FF", light = !!o.light;
      const ax = projPt.x, ay = projPt.y;
      const mx = ax + dx * 0.42, my = ay + dy;
      const bx = ax + dx, by = my;

      // Anchor pulse dot on 3D object
      c.save();
      drawGlowFn(c, ax, ay, 18 * S, col, 0.75 * k);
      c.fillStyle = "#FFFFFF"; c.beginPath(); c.arc(ax, ay, 5.5 * S * k, 0, Math.PI * 2); c.fill();
      c.strokeStyle = col; c.lineWidth = 2.5 * S; c.beginPath(); c.arc(ax, ay, 10 * S * k, 0, Math.PI * 2); c.stroke();
      c.restore();

      // Animated Trim-Path leader line
      drawTrimPathFn(c, [[ax, ay], [mx, my], [bx, by]], clampNum(k * 1.4, 0, 1), { color: col, width: 2.6 * S });

      // Floating Glass Callout Tag
      const cardK = clampNum((k - 0.25) / 0.75, 0, 1);
      if (cardK > 0.02) {
        c.save();
        c.font = "800 " + Math.round(24 * S) + "px sans-serif";
        const w1 = c.measureText(String(title || "")).width;
        c.font = "500 " + Math.round(18 * S) + "px sans-serif";
        const w2 = sub ? c.measureText(String(sub)).width : 0;
        const cw = Math.max(w1, w2) + 42 * S, ch = sub ? 78 * S : 52 * S;
        const padC = 28 * S;
        const rawCx = dx >= 0 ? bx + 8 * S : bx - cw - 8 * S;
        const cx = clampNum(rawCx, padC, c.canvas.width - padC - cw);
        const cy = clampNum(by - ch * 0.5, padC, c.canvas.height - padC - ch);
        c.globalAlpha *= cardK;
        drawGlassBase(c, cx, cy, cw, ch, 16 * S, { light, chromatic: true });
        c.fillStyle = light ? "#0E141D" : "#FFFFFF";
        c.font = "800 " + Math.round(23 * S) + "px sans-serif";
        c.textAlign = "left"; c.textBaseline = "top";
        c.fillText(String(title || ""), cx + 20 * S, cy + (sub ? 14 * S : 14 * S));
        if (sub) {
          c.fillStyle = light ? "rgba(14,20,29,0.68)" : "rgba(218,232,248,0.75)";
          c.font = "600 " + Math.round(17 * S) + "px monospace, sans-serif";
          c.fillText(String(sub), cx + 20 * S, cy + 44 * S);
        }
        c.restore();
      }
    },
    drawMeshBg(c, W, H, baseHex, orbs, tSec) {
      c.fillStyle = baseHex || "#0B0E14"; c.fillRect(0, 0, W, H);
      const list = orbs || [{ x: 0.82, y: 0.18, r: 0.72, col: "#9EB6D4", a: 0.28 }, { x: 0.16, y: 0.80, r: 0.68, col: "#E5EAF0", a: 0.18 }];
      const sh = Math.min(W, H);
      for (let i = 0; i < list.length; i++) {
        const o = list[i];
        const ox = W * o.x + Math.sin((tSec || 0) * (0.6 + i * 0.2) + i) * 38 * S;
        const oy = H * o.y + Math.cos((tSec || 0) * (0.5 + i * 0.25) + i) * 32 * S;
        const g = c.createRadialGradient(ox, oy, 0, ox, oy, sh * (o.r || 0.65)), rgb = parseHexRGB(o.col, [200, 212, 226]);
        g.addColorStop(0, "rgba(" + rgb[0] + "," + rgb[1] + "," + rgb[2] + "," + clampNum(o.a || 0.24, 0, 1) + ")");
        g.addColorStop(0.58, "rgba(" + rgb[0] + "," + rgb[1] + "," + rgb[2] + "," + clampNum((o.a || 0.24) * 0.22, 0, 1) + ")");
        g.addColorStop(1, "rgba(0,0,0,0)");
        c.fillStyle = g; c.fillRect(0, 0, W, H);
      }
    },
    drawGlassCard: drawGlassBase,
    drawLiquidGlass: drawGlassBase,
    glassCard(c, x, y, w, h, radiusOrOpts, maybeOpts) {
      if (radiusOrOpts && typeof radiusOrOpts === "object") {
        const o = radiusOrOpts;
        const rad = o.radius !== undefined ? Number(o.radius) : 24 * S;
        c.save();
        if (o.alpha !== undefined) c.globalAlpha *= clampNum(Number(o.alpha), 0, 1);
        drawGlassBase(c, x, y, w, h, rad, o);
        if (o.borderColor) {
          c.strokeStyle = String(o.borderColor);
          c.lineWidth = Math.max(1.2, Number(o.borderWidth || 1.6 * S));
          rrectFn(c, x, y, w, h, rad);
          c.stroke();
        }
        c.restore();
        return;
      }
      drawGlassBase(c, x, y, w, h, radiusOrOpts, maybeOpts);
    },
    drawWaterDrop(c, cx, cy, r, colHex) {
      const rgb = parseHexRGB(colHex, [220, 238, 255]); c.save();
      const g = c.createRadialGradient(cx - r * 0.28, cy - r * 0.28, r * 0.08, cx, cy, r);
      g.addColorStop(0, "rgba(255,255,255,0.85)"); g.addColorStop(0.35, "rgba(" + rgb[0] + "," + rgb[1] + "," + rgb[2] + ",0.35)");
      g.addColorStop(0.85, "rgba(" + rgb[0] + "," + rgb[1] + "," + rgb[2] + ",0.12)"); g.addColorStop(1, "rgba(255,255,255,0.65)");
      c.fillStyle = g; c.beginPath(); c.arc(cx, cy, r, 0, Math.PI * 2); c.fill();
      c.fillStyle = "rgba(255,255,255,0.92)"; c.beginPath(); c.ellipse(cx - r * 0.30, cy - r * 0.30, r * 0.22, r * 0.12, -0.6, 0, Math.PI * 2); c.fill(); c.restore();
    },
    drawPill(c, x, y, label, bgCol, txtCol, fontSize) {
      const f = fontSize || Math.max(12, Math.round(22 * S)); c.save(); c.font = "700 " + f + "px sans-serif";
      const pw = c.measureText(String(label)).width + 32 * S, ph = f + 18 * S;
      c.fillStyle = bgCol || "rgba(255,255,255,0.14)"; rrectFn(c, x, y, pw, ph, ph * 0.5); c.fill();
      c.strokeStyle = "rgba(255,255,255,0.34)"; c.lineWidth = Math.max(1, 1.4 * S); c.stroke();
      c.fillStyle = txtCol || "#FFFFFF"; c.textAlign = "center"; c.textBaseline = "middle";
      c.fillText(String(label), x + pw * 0.5, y + ph * 0.52); c.restore(); return { w: pw, h: ph };
    },
    drawProgressBar(c, x, y, w, h, frac, col, trackCol) {
      c.save(); c.fillStyle = trackCol || "rgba(255,255,255,0.12)"; rrectFn(c, x, y, w, h, h * 0.5); c.fill();
      const fw = Math.max(h, w * clampNum(frac, 0, 1)); c.fillStyle = col || "#FFFFFF"; rrectFn(c, x, y, fw, h, h * 0.5); c.fill(); c.restore();
    },
    drawRing(c, cx, cy, rad, frac, col, label, bgCol, txtCol, lw) {
      c.save(); c.lineWidth = lw || Math.max(3, 5.5 * S); c.lineCap = "round";
      c.strokeStyle = bgCol || "rgba(255,255,255,0.12)"; c.beginPath(); c.arc(cx, cy, rad, 0, Math.PI * 2); c.stroke();
      if (frac > 0.005) {
        c.strokeStyle = col; c.beginPath(); c.arc(cx, cy, rad, -Math.PI * 0.5, -Math.PI * 0.5 + Math.PI * 2 * clampNum(frac, 0, 1)); c.stroke();
      }
      if (label !== undefined && label !== null && label !== "") {
        c.fillStyle = txtCol || "#FFFFFF"; c.font = "800 " + Math.max(11, Math.round(rad * 0.52)) + "px sans-serif";
        c.textAlign = "center"; c.textBaseline = "middle"; c.fillText(String(label), cx, cy + 1 * S);
      }
      c.restore();
    },
    drawRichText(c, tokens, x, y, maxW, fontSize, lineH, baseCol, prog, align) {
      const getFont = (tk) => tk.italic ? ("italic 500 " + Math.round(fontSize * 1.06) + "px Georgia, serif") : ("800 " + fontSize + "px sans-serif");
      c.font = "800 " + fontSize + "px sans-serif"; const spW = c.measureText(" ").width;
      const words = [];
      for (let i = 0; i < tokens.length; i++) {
        const tk = tokens[i], parts = String(tk.text || "").split(/\s+/).filter(Boolean);
        for (let j = 0; j < parts.length; j++) {
          const f = getFont(tk); c.font = f;
          words.push({ text: parts[j], italic: !!tk.italic, color: tk.color || baseCol, font: f, w: c.measureText(parts[j]).width });
        }
      }
      const lines = []; let line = [], lw = 0;
      for (let i = 0; i < words.length; i++) {
        const wd = words[i], add = line.length ? spW + wd.w : wd.w;
        if (line.length && lw + add > maxW) { lines.push({ items: line, width: lw }); line = [wd]; lw = wd.w; }
        else { line.push(wd); lw += add; }
      }
      if (line.length) lines.push({ items: line, width: lw });
      c.textBaseline = "top"; c.textAlign = "left"; const descPad = fontSize * 0.40;
      for (let li = 0; li < lines.length; li++) {
        const ln = lines[li], lp = ease.snap(clampNum((prog - li * 0.13) / 0.72, 0, 1));
        if (lp <= 0.008) continue;
        const ly = y + li * lineH, sx = align === "center" ? x - ln.width * 0.5 : x;
        c.save(); c.beginPath(); c.rect(sx - 24 * S, ly - fontSize * 0.18, ln.width + 54 * S, lineH + descPad); c.clip(); c.globalAlpha *= lp;
        let cx = sx;
        for (let wi = 0; wi < ln.items.length; wi++) {
          const it = ln.items[wi]; c.font = it.font; c.fillStyle = it.color;
          c.fillText(it.text, cx, ly + (1 - lp) * lineH * 0.78 + (it.italic ? -fontSize * 0.03 : 0)); cx += it.w + spW;
        }
        c.restore();
      }
      return lines.length * lineH;
    },
    drawGrain(c, W, H, randFn, count, alpha) {
      c.save(); c.fillStyle = "rgba(255,255,255," + clampNum(alpha || 0.04, 0, 1) + ")";
      const n = Math.min(count || 90, 200);
      for (let i = 0; i < n; i++) {
        const gx = randFn(i * 3 + 701) * W, gy = randFn(i * 3 + 702) * H, gs = (0.8 + randFn(i * 3 + 703) * 1.4) * S;
        c.fillRect(gx, gy, gs, gs);
      }
      c.restore();
    },
    // v5.0 Studio Craft: Safe-Zone Layout Helper (Reels/TikTok/Shorts/16:9/1:1/4:5)
    safeRect(w, h, ratio) {
      const cw = Number(w || 1080);
      const ch = Number(h || 1920);
      const rKey = String(ratio || (ch > cw * 1.4 ? "9:16" : (cw > ch * 1.3 ? "16:9" : (ch > cw * 1.1 ? "4:5" : "1:1")))).trim();
      let padLeft = cw * 0.06, padRight = cw * 0.06, padTop = ch * 0.08, padBottom = ch * 0.08;
      if (rKey === "9:16") {
        padLeft = cw * 0.07;
        padRight = cw * 0.13;
        padTop = ch * 0.11;
        padBottom = ch * 0.18;
      } else if (rKey === "4:5") {
        padLeft = cw * 0.065;
        padRight = cw * 0.065;
        padTop = ch * 0.085;
        padBottom = ch * 0.11;
      } else if (rKey === "1:1") {
        padLeft = cw * 0.07;
        padRight = cw * 0.07;
        padTop = ch * 0.07;
        padBottom = ch * 0.09;
      } else {
        // 16:9 broadcast title-safe
        padLeft = cw * 0.06;
        padRight = cw * 0.06;
        padTop = ch * 0.08;
        padBottom = ch * 0.10;
      }
      const sw = Math.max(10, cw - padLeft - padRight);
      const sh = Math.max(10, ch - padTop - padBottom);
      return Object.freeze({
        x: padLeft,
        y: padTop,
        w: sw,
        h: sh,
        left: padLeft,
        top: padTop,
        right: padLeft + sw,
        bottom: padTop + sh,
        cx: padLeft + sw * 0.5,
        cy: padTop + sh * 0.5,
        padX: padLeft,
        padTop,
        padBottom,
        ratio: rKey
      });
    }
  });
}

function makeFxApi(W, H, S, t, frame, fps, rand, ui) {
  const transition = Object.freeze({
    whipPan(c, u, drawA, drawB, accentCol) {
      const k = ease.whip(u);
      c.save(); c.translate(-k * W * 0.35, 0); drawA(k); c.restore();
      c.save(); c.beginPath(); c.rect(W * (1 - k), 0, W * k + 2, H); c.clip(); c.translate((1 - k) * W * 0.35, 0); drawB(k); c.restore();
      if (accentCol) { c.fillStyle = accentCol; c.fillRect(W * (1 - k) - 3 * S, 0, 6 * S, H); }
    },
    craneSweep(c, u, drawA, drawB, accentCol) {
      const k = ease.whip(u), cutY = H * (1 - k);
      c.save(); c.translate(0, -k * H * 0.18); drawA(k); c.restore();
      c.save(); c.beginPath(); c.rect(0, cutY, W, H - cutY + 2); c.clip(); c.translate(0, (1 - k) * H * 0.18); drawB(k); c.restore();
      if (accentCol) { c.fillStyle = accentCol; c.fillRect(0, cutY - 3 * S, W, 6 * S); }
    },
    irisPortal(c, u, drawA, drawB, cx, cy, ringCol) {
      const k = ease.whip(u), ox = cx !== undefined ? cx : W * 0.5, oy = cy !== undefined ? cy : H * 0.5, r = Math.hypot(W, H) * 1.05 * k;
      drawA(k); c.save(); c.beginPath(); c.arc(ox, oy, r, 0, Math.PI * 2); c.clip(); drawB(k); c.restore();
      if (ringCol) { c.save(); c.strokeStyle = ui.rgba(ringCol, (1 - k) * 0.85); c.lineWidth = Math.max(3, 8 * S); c.beginPath(); c.arc(ox, oy, r, 0, Math.PI * 2); c.stroke(); c.restore(); }
    },
    glassSlide(c, u, drawA, drawB) {
      const k = ease.liquid(u); c.save(); c.translate(-k * W * 0.22, 0); drawA(k); c.restore();
      const x = W * (1 - k); c.save(); c.beginPath(); ui.rrect(c, x, 0, W + 40 * S, H, 38 * S * (1 - k)); c.clip(); drawB(k); c.restore();
      c.save(); c.strokeStyle = "rgba(255,255,255," + (0.65 * Math.sin(k * Math.PI)) + ")"; c.lineWidth = 4 * S; c.beginPath(); c.moveTo(x, 0); c.lineTo(x, H); c.stroke(); c.restore();
    },
    zoomThrough(c, u, drawA, drawB) {
      const k = ease.whip(u), sA = 1 + k * 0.55;
      c.save(); c.translate(W * 0.5, H * 0.5); c.scale(sA, sA); c.translate(-W * 0.5, -H * 0.5); drawA(k); c.restore();
      if (k > 0.15) {
        const kb = clampNum((k - 0.15) / 0.85, 0, 1), sB = lerpNum(0.86, 1.0, kb);
        c.save(); c.beginPath(); c.arc(W * 0.5, H * 0.5, Math.hypot(W, H) * 0.85 * kb, 0, Math.PI * 2); c.clip();
        c.translate(W * 0.5, H * 0.5); c.scale(sB, sB); c.translate(-W * 0.5, -H * 0.5); drawB(kb); c.restore();
      }
    },
    splitShutter(c, u, drawA, drawB, accentCol) {
      const k = ease.whip(u); drawB(k); const half = H * 0.5 * (1 - k);
      if (half > 1) {
        c.save(); c.beginPath(); c.rect(0, 0, W, half); c.clip(); drawA(k); c.restore();
        c.save(); c.beginPath(); c.rect(0, H - half, W, half); c.clip(); drawA(k); c.restore();
        if (accentCol) { c.fillStyle = accentCol; c.fillRect(0, half - 2 * S, W, 4 * S); c.fillRect(0, H - half - 2 * S, W, 4 * S); }
      }
    },
    liquidWipe(c, u, drawA, drawB) {
      const k = ease.liquid(u); drawA(k); const baseX = W * (1 - k);
      c.save(); c.beginPath(); c.moveTo(W + 10, 0); c.lineTo(W + 10, H);
      for (let i = 20; i >= 0; i--) { const ry = (i / 20) * H; c.lineTo(baseX + Math.sin(i * 0.55 + k * 7) * 65 * S * Math.sin(k * Math.PI), ry); }
      c.closePath(); c.clip(); drawB(k); c.restore();
    },
    cardFlip3D(c, u, drawA, drawB) {
      const k = ease.whip(u), sx = Math.max(0.02, Math.abs(Math.cos(k * Math.PI)));
      c.save(); c.translate(W * 0.5, H * 0.5); c.scale(sx, 1 - Math.sin(k * Math.PI) * 0.06); c.translate(-W * 0.5, -H * 0.5);
      if (k < 0.5) drawA(k * 2); else drawB((k - 0.5) * 2); c.restore();
    }
  });

  const text = Object.freeze({
    wordStagger(c, str, x, y, maxW, fontSize, col, startFrame, align) {
      const words = String(str || "").trim().split(/\s+/).filter(Boolean);
      c.font = "800 " + fontSize + "px sans-serif"; const spW = c.measureText(" ").width, lineH = fontSize * 1.20;
      const lines = []; let ln = [], lw = 0;
      for (let i = 0; i < words.length; i++) {
        const ww = c.measureText(words[i]).width, add = ln.length ? spW + ww : ww;
        if (ln.length && lw + add > maxW) { lines.push({ items: ln, w: lw }); ln = [{ t: words[i], w: ww, idx: i }]; lw = ww; }
        else { ln.push({ t: words[i], w: ww, idx: i }); lw += add; }
      }
      if (ln.length) lines.push({ items: ln, w: lw });
      c.textBaseline = "top"; c.textAlign = "left"; c.fillStyle = col || "#FFFFFF";
      for (let li = 0; li < lines.length; li++) {
        let cx = align === "center" ? x - lines[li].w * 0.5 : x; const ly = y + li * lineH;
        for (let wi = 0; wi < lines[li].items.length; wi++) {
          const it = lines[li].items[wi];
          const sp = spring({ frame: frame - (startFrame || 0) - it.idx * Math.max(2, Math.round(fps * 0.06)), fps, config: { damping: 14, stiffness: 170 } });
          if (sp > 0.01) { c.save(); c.globalAlpha *= clampNum(sp * 1.25, 0, 1); c.fillText(it.t, cx, ly + (1 - sp) * fontSize * 0.55); c.restore(); }
          cx += it.w + spW;
        }
      }
      return lines.length * lineH;
    },
    charWave(c, str, x, y, fontSize, col, amp, speed, align) {
      const s = String(str || ""); c.font = "800 " + fontSize + "px sans-serif";
      let cx = align === "center" ? x - c.measureText(s).width * 0.5 : x;
      c.fillStyle = col || "#FFFFFF"; c.textBaseline = "top"; c.textAlign = "left";
      for (let i = 0; i < s.length; i++) { const ch = s[i]; c.fillText(ch, cx, y + Math.sin(t * (speed || 4.2) + i * 0.48) * (amp || 10 * S)); cx += c.measureText(ch).width; }
    },
    counterRoll(c, val, x, y, fontSize, col, suffix, align) {
      const v = Math.max(0, Number(val || 0)), base = Math.floor(v), frac = v - base;
      const txtA = String(base) + (suffix || ""), txtB = String(base + 1) + (suffix || "");
      c.save(); c.font = "800 " + fontSize + "px sans-serif";
      const mw = Math.max(c.measureText(txtA).width, c.measureText(txtB).width) + 28 * S;
      const sx = align === "center" ? x - mw * 0.5 : (align === "right" ? x - mw : x);
      c.beginPath(); c.rect(sx, y - fontSize * 0.08, mw, fontSize * 1.22); c.clip();
      c.fillStyle = col || "#FFFFFF"; c.textAlign = align || "left"; c.textBaseline = "top";
      const k = ease.ios(frac), stepY = fontSize * 1.24;
      c.save(); c.globalAlpha *= (1 - k); c.fillText(txtA, x, y - k * stepY); c.restore();
      if (frac > 0.01) { c.save(); c.globalAlpha *= k; c.fillText(txtB, x, y + (1 - k) * stepY); c.restore(); }
      c.restore();
    },
    highlightSweep(c, str, x, y, fontSize, bgCol, txtCol, prog, align) {
      c.save(); c.font = "800 " + fontSize + "px sans-serif";
      const tw = c.measureText(String(str)).width, padX = 20 * S, padY = 10 * S, bw = tw + padX * 2, bh = fontSize * 1.24 + padY * 2;
      const sx = align === "center" ? x - bw * 0.5 : x;
      c.fillStyle = bgCol || "#23C483"; ui.rrect(c, sx, y - padY, bw * ease.snap(prog), bh, 16 * S); c.fill();
      c.fillStyle = txtCol || "#0A1014"; c.textAlign = "left"; c.textBaseline = "top"; c.fillText(String(str), sx + padX, y + fontSize * 0.06); c.restore();
    },
    typewriter(c, str, x, y, fontSize, col, prog, showCursor) {
      const s = String(str || ""), sub = s.slice(0, Math.round(clampNum(prog, 0, 1) * s.length));
      c.save(); c.font = "700 " + fontSize + "px monospace, sans-serif"; c.fillStyle = col || "#FFFFFF"; c.textAlign = "left"; c.textBaseline = "top";
      c.fillText(sub, x, y);
      if (showCursor !== false && Math.floor(t * 2.5) % 2 === 0) c.fillRect(x + c.measureText(sub).width + 4 * S, y + 2 * S, Math.max(3, fontSize * 0.12), fontSize * 1.05);
      c.restore();
    },
    kineticMask(c, str, x, y, fontSize, col, prog, align) {
      const k = ease.snap(prog); c.save(); c.font = "800 " + fontSize + "px sans-serif";
      const w = c.measureText(String(str)).width + 24 * S, sx = align === "center" ? x - w * 0.5 : x;
      c.beginPath(); c.rect(sx, y - fontSize * 0.15, w, fontSize * 1.48); c.clip();
      c.fillStyle = col || "#FFFFFF"; c.textAlign = align || "left"; c.textBaseline = "top"; c.globalAlpha *= k;
      c.fillText(String(str), x, y + (1 - k) * fontSize * 1.02); c.restore();
    }
  });

  const particles = Object.freeze({
    bokeh(c, count, colHex, alpha) {
      const n = Math.min(count || 16, 40), rgb = parseHexRGB(colHex, [210, 232, 255]);
      for (let i = 0; i < n; i++) {
        const px = rand(800 + i * 3) * W + Math.sin(t * (0.5 + (i % 3) * 0.2) + i) * 32 * S;
        const py = ((rand(801 + i * 3) * H - t * (16 + (i % 4) * 8) * S) % (H + 80 * S) + H + 80 * S) % (H + 80 * S) - 40 * S;
        const r = (10 + rand(802 + i * 3) * 28) * S, a = (alpha || 0.16) * (0.45 + 0.55 * Math.sin(t + i));
        const g = c.createRadialGradient(px, py, 0, px, py, r);
        g.addColorStop(0, rgbStr(rgb, a)); g.addColorStop(0.65, rgbStr(rgb, a * 0.35)); g.addColorStop(1, rgbStr(rgb, 0));
        c.fillStyle = g; c.beginPath(); c.arc(px, py, r, 0, Math.PI * 2); c.fill();
      }
    },
    petals(c, count, colHex, alpha) {
      const n = Math.min(count || 14, 36), rgb = parseHexRGB(colHex, [226, 68, 92]);
      for (let i = 0; i < n; i++) {
        const px = ((rand(850 + i * 3) * W + Math.sin(t * 1.2 + i) * 45 * S) % W + W) % W;
        const py = ((rand(851 + i * 3) * H + t * (32 + (i % 4) * 14) * S) % (H + 60 * S)) - 30 * S;
        const sz = (7 + rand(852 + i * 3) * 11) * S;
        c.save(); c.translate(px, py); c.rotate(t * (0.8 + (i % 3) * 0.3) + i);
        c.fillStyle = rgbStr(rgb, alpha || 0.32); c.beginPath(); c.ellipse(0, 0, sz * 1.4, sz * 0.65, 0.25, 0, Math.PI * 2); c.fill(); c.restore();
      }
    },
    confetti(c, count, colors, prog) {
      const cols = colors || ["#FF6B6B", "#FFD166", "#23C483", "#64B5F6", "#FFFFFF"], n = Math.min(count || 20, 48);
      const vis = clampNum(prog === undefined ? 1 : prog, 0, 1); if (vis <= 0.01) return;
      for (let i = 0; i < n; i++) {
        const u = ((t * (0.28 + (i % 3) * 0.08) + rand(900 + i)) % 1);
        const cx = rand(940 + i) * W + Math.sin(t * 3 + i) * 28 * S, cy = lerpNum(-20 * S, H + 20 * S, u), sz = (7 + rand(980 + i) * 8) * S;
        c.save(); c.translate(cx, cy); c.rotate(t * (2.2 + (i % 3)) + i); c.globalAlpha *= vis;
        c.fillStyle = cols[i % cols.length]; ui.rrect(c, -sz * 0.6, -sz * 0.32, sz * 1.2, sz * 0.64, 2 * S); c.fill(); c.restore();
      }
    },
    sparkles(c, count, colHex, alpha) {
      const n = Math.min(count || 14, 36), col = colHex || "#FFF4CC";
      for (let i = 0; i < n; i++) {
        const px = rand(1020 + i * 3) * W, py = rand(1021 + i * 3) * H;
        const pulse = Math.pow(0.5 + 0.5 * Math.sin(t * (2.6 + (i % 3)) + i * 1.7), 3), r = (4 + rand(1022 + i * 3) * 10) * S * pulse;
        if (r < 0.8) continue;
        c.save(); c.translate(px, py); c.rotate(t * 0.6 + i); c.globalAlpha *= (alpha || 0.85) * pulse; c.fillStyle = col; c.beginPath();
        for (let k = 0; k < 4; k++) { const a = (k * Math.PI) / 2; c.lineTo(Math.cos(a) * r, Math.sin(a) * r); c.lineTo(Math.cos(a + Math.PI / 4) * r * 0.25, Math.sin(a + Math.PI / 4) * r * 0.25); }
        c.closePath(); c.fill(); c.restore();
      }
    }
  });

  const chart = Object.freeze({
    spline(c, values, x, y, w, h, col, prog) {
      if (!values || values.length < 2) return;
      const k = ease.apple(prog === undefined ? 1 : prog), minV = Math.min(...values), span = Math.max(0.0001, Math.max(...values) - minV);
      const pts = values.map((v, i) => [x + (i / (values.length - 1)) * w, y + h - ((v - minV) / span) * h]);
      c.save();
      c.strokeStyle = "rgba(180,200,220,0.12)"; c.lineWidth = Math.max(1, 1.2 * S);
      for (let g = 0; g <= 3; g++) { const gy = y + (h * g) / 3; c.beginPath(); c.moveTo(x, gy); c.lineTo(x + w, gy); c.stroke(); }
      c.beginPath(); c.rect(x - 10 * S, y - 24 * S, (w + 20 * S) * k, h + 48 * S); c.clip();
      const grad = c.createLinearGradient(0, y, 0, y + h); grad.addColorStop(0, ui.rgba(col, 0.34)); grad.addColorStop(1, ui.rgba(col, 0));
      c.beginPath(); c.moveTo(pts[0][0], y + h); c.lineTo(pts[0][0], pts[0][1]);
      for (let i = 0; i < pts.length - 1; i++) c.quadraticCurveTo(pts[i][0], pts[i][1], (pts[i][0] + pts[i + 1][0]) * 0.5, (pts[i][1] + pts[i + 1][1]) * 0.5);
      c.lineTo(pts[pts.length - 1][0], pts[pts.length - 1][1]); c.lineTo(pts[pts.length - 1][0], y + h); c.closePath(); c.fillStyle = grad; c.fill();
      c.strokeStyle = col; c.lineWidth = Math.max(3, 5 * S); c.lineCap = "round"; c.beginPath(); c.moveTo(pts[0][0], pts[0][1]);
      for (let i = 0; i < pts.length - 1; i++) c.quadraticCurveTo(pts[i][0], pts[i][1], (pts[i][0] + pts[i + 1][0]) * 0.5, (pts[i][1] + pts[i + 1][1]) * 0.5);
      c.lineTo(pts[pts.length - 1][0], pts[pts.length - 1][1]); c.stroke();
      const lp = pts[pts.length - 1]; ui.drawGlow(c, lp[0], lp[1], 22 * S, col, 0.75); c.fillStyle = "#FFFFFF"; c.beginPath(); c.arc(lp[0], lp[1], 6.5 * S, 0, Math.PI * 2); c.fill(); c.restore();
    },
    bars(c, items, x, y, w, h, startFrame, opts) {
      if (!items || !items.length) return;
      const o = opts || {}, lblCol = o.labelColor || (o.light ? "rgba(14,20,29,0.72)" : "rgba(255,255,255,0.78)"), valCol = o.valueColor || (o.light ? "#0E141D" : "#FFFFFF");
      const gap = 20 * S, bw = (w - gap * (items.length - 1)) / items.length;
      c.save(); c.strokeStyle = o.light ? "rgba(14,20,29,0.08)" : "rgba(255,255,255,0.08)"; c.lineWidth = Math.max(1, 1.2 * S);
      c.beginPath(); c.moveTo(x, y + h); c.lineTo(x + w, y + h); c.stroke();
      for (let i = 0; i < items.length; i++) {
        const it = items[i], sp = spring({ frame: frame - (startFrame || 0) - i * 4, fps, config: { damping: 14, stiffness: 145 } });
        const frac = clampNum(it.value || 0, 0, 1) * clampNum(sp, 0, 1.06), bh = Math.max(8 * S, (h - 32 * S) * frac), bx = x + i * (bw + gap), by = y + h - bh;
        c.fillStyle = it.color || "#32D74B"; ui.rrect(c, bx, by, bw, bh, 14 * S); c.fill();
        if (o.showValues !== false && sp > 0.05) { c.fillStyle = valCol; c.font = "800 " + Math.max(11, Math.round(21 * S)) + "px sans-serif"; c.textAlign = "center"; c.textBaseline = "bottom"; c.fillText(Math.round(frac * 100) + "%", bx + bw * 0.5, by - 8 * S); }
        if (it.label) { c.fillStyle = lblCol; c.font = "700 " + Math.max(11, Math.round(20 * S)) + "px sans-serif"; c.textAlign = "center"; c.textBaseline = "top"; c.fillText(String(it.label), bx + bw * 0.5, y + h + 12 * S); }
      }
      c.restore();
    }
  });

  // Kinetic Storytelling Captions / Karaoke Subtitle Engine
  const captions = (c, cues, tSec, opts) => {
    if (!Array.isArray(cues) || !cues.length) return;
    const o = opts || {}, curT = tSec !== undefined ? tSec : t;
    let active = null;
    for (let i = 0; i < cues.length; i++) {
      if (curT >= cues[i].start && curT <= cues[i].end) { active = cues[i]; break; }
    }
    if (!active) return;
    const words = String(active.text || "").trim().split(/\s+/).filter(Boolean);
    if (!words.length) return;
    const dur = Math.max(0.1, active.end - active.start);
    const localU = clampNum((curT - active.start) / dur, 0, 0.999);
    const activeIdx = Math.floor(localU * words.length);
    const fSize = Math.round(o.size || 40 * S);
    const maxW = o.maxW || (W * 0.84);
    const cy = o.y !== undefined ? o.y : (H * 0.84);
    const light = !!o.light, accentCol = o.accent || "#32D74B";
    const inP = ease.snap(clampNum((curT - active.start) / 0.16, 0, 1));
    const outP = ease.snap(clampNum((active.end - curT) / 0.14, 0, 1));
    const vis = Math.min(inP, outP);

    c.save();
    c.font = "800 " + fSize + "px sans-serif";
    const spW = c.measureText(" ").width;
    const lines = []; let ln = [], lw = 0;
    for (let i = 0; i < words.length; i++) {
      const ww = c.measureText(words[i]).width, add = ln.length ? spW + ww : ww;
      if (ln.length && lw + add > maxW) { lines.push({ items: ln, w: lw }); ln = [{ t: words[i], w: ww, idx: i }]; lw = ww; }
      else { ln.push({ t: words[i], w: ww, idx: i }); lw += add; }
    }
    if (ln.length) lines.push({ items: ln, w: lw });

    const lineH = fSize * 1.32;
    const boxW = Math.min(maxW + 52 * S, Math.max(...lines.map((l) => l.w)) + 56 * S);
    const boxH = lines.length * lineH + 34 * S;
    const bx = W * 0.5 - boxW * 0.5, by = cy - boxH * 0.5 + (1 - vis) * 20 * S;

    c.globalAlpha *= vis;
    if (o.glass !== false) {
      ui.drawLiquidGlass(c, bx, by, boxW, boxH, 24 * S, { light, chromatic: true });
    }

    c.textBaseline = "middle"; c.textAlign = "left";
    for (let li = 0; li < lines.length; li++) {
      let wx = W * 0.5 - lines[li].w * 0.5;
      const wy = by + 18 * S + (li + 0.5) * lineH;
      for (let wi = 0; wi < lines[li].items.length; wi++) {
        const it = lines[li].items[wi];
        const isCur = it.idx === activeIdx;
        if (isCur && o.pill !== false) {
          c.fillStyle = ui.rgba(accentCol, light ? 0.20 : 0.28);
          ui.rrect(c, wx - 10 * S, wy - fSize * 0.62, it.w + 20 * S, fSize * 1.22, 12 * S);
          c.fill();
        }
        c.fillStyle = isCur ? accentCol : (it.idx < activeIdx ? (light ? "#0E141D" : "#FFFFFF") : (light ? "rgba(14,20,29,0.48)" : "rgba(255,255,255,0.52)"));
        c.fillText(it.t, wx, wy);
        wx += it.w + spW;
      }
    }
    c.restore();
  };

  // Cinema Motion Trail / Smear Layer (180-degree shutter echo)
  const trail = (c, steps, dtStep, drawAtFn) => {
    const n = clampNum(steps || 5, 2, 12), dt = dtStep || (0.5 / Math.max(24, fps));
    for (let i = n; i >= 0; i--) {
      const tPrev = Math.max(0, t - i * dt);
      const a = i === 0 ? 1.0 : ((1 - i / (n + 1)) * 0.34);
      c.save(); c.globalAlpha *= a;
      drawAtFn(tPrev, a, i);
      c.restore();
    }
  };

  const cameraRig = (pVal, keys, breathAmp) => {
    if (!Array.isArray(keys) || !keys.length) return { x: 0, y: 0, zoom: 1, rot: 0 };
    let k0 = keys[0], k1 = keys[keys.length - 1];
    for (let i = 0; i < keys.length - 1; i++) { if (pVal >= keys[i].p && pVal <= keys[i + 1].p) { k0 = keys[i]; k1 = keys[i + 1]; break; } }
    const u = k1.p > k0.p ? ease.smooth(clampNum((pVal - k0.p) / (k1.p - k0.p), 0, 1)) : 0, b = breathAmp !== undefined ? breathAmp : 4.5 * S;
    return {
      x: lerpNum(k0.x || 0, k1.x || 0, u) + Math.sin(t * 1.15) * b,
      y: lerpNum(k0.y || 0, k1.y || 0, u) + Math.cos(t * 0.92) * b * 0.8,
      zoom: lerpNum(k0.zoom !== undefined ? k0.zoom : 1, k1.zoom !== undefined ? k1.zoom : 1, u) + Math.sin(t * 0.7) * 0.005,
      rot: lerpNum(k0.rot || 0, k1.rot || 0, u) + Math.sin(t * 0.8) * 0.002
    };
  };

  return Object.freeze({
    stagger(frameVal, index, delayFrames, cfg) {
      const df = delayFrames !== undefined ? delayFrames : Math.max(3, Math.round(fps * 0.12));
      return spring({ frame: frameVal - index * df, fps, config: cfg || { damping: 14, stiffness: 160 } });
    },
    scene(pVal, start, end) {
      const sp = clampNum((pVal - start) / Math.max(0.0001, end - start), 0, 1);
      return { p: sp, in: ease.snap(clampNum(sp / 0.18, 0, 1)), out: 1 - ease.whip(clampNum((sp - 0.85) / 0.15, 0, 1)), active: pVal >= start && pVal <= end };
    },
    cameraRig, transition, text, particles, chart, captions, trail
  });
}

let __fontsLoaded = false;
let __fontsLoadingPromise = null;
const __mediaUrlCache = new Map();
let __accumBuf = null;
let __accumSize = 0;
let __compiledCacheSource = null;
let __compiledCacheFn = null;
let __renderCancelToken = 0;
let __hasWarm3dStarted = false;

function yieldAnimationFrame() {
  return new Promise((resolve) => {
    if (typeof requestAnimationFrame === "function") {
      requestAnimationFrame(() => resolve());
    } else {
      setTimeout(resolve, 0);
    }
  });
}

async function preloadFontsOnce() {
  if (__fontsLoaded) return true;
  if (__fontsLoadingPromise) return __fontsLoadingPromise;
  __fontsLoadingPromise = (async () => {
    const specs = [
      { family: "Plus Jakarta Sans", url: "/fonts/plus_jakarta_sans.ttf", weight: "100 900", style: "normal" },
      { family: "Playfair Display", url: "/fonts/playfair_display.ttf", weight: "100 900", style: "normal" },
      { family: "Playfair Display", url: "/fonts/playfair_display.ttf", weight: "100 900", style: "italic" },
      { family: "Instrument Serif", url: "/fonts/playfair_display.ttf", weight: "100 900", style: "normal" },
      { family: "Instrument Serif", url: "/fonts/playfair_display.ttf", weight: "100 900", style: "italic" },
      { family: "Inter", url: "/fonts/inter.ttf", weight: "100 900", style: "normal" },
      { family: "JetBrains Mono", url: "/fonts/jetbrains_mono.ttf", weight: "100 900", style: "normal" }
    ];
    const fontSet = (typeof document !== "undefined" && document.fonts) ? document.fonts : (typeof self !== "undefined" ? self.fonts : null);
    if (typeof FontFace !== "undefined" && fontSet && typeof fetch === "function") {
      await Promise.all(specs.map(async (sp) => {
        try {
          const res = await fetch(sp.url);
          if (!res.ok) return;
          const buf = await res.arrayBuffer();
          const ff = new FontFace(sp.family, buf, { weight: sp.weight, style: sp.style });
          const loaded = await ff.load();
          fontSet.add(loaded);
        } catch (_) {}
      }));
      try { await fontSet.ready; } catch (_) {}
    }
    __fontsLoaded = true;
    return true;
  })();
  return __fontsLoadingPromise;
}

async function preloadMediaAssets(mediaList) {
  if (!Array.isArray(mediaList) || !mediaList.length || typeof fetch !== "function") return;
  await Promise.all(mediaList.map(async (item) => {
    if (!item || !item.alias || !item.url) return;
    const alias = String(item.alias).trim().toLowerCase();
    const url = String(item.url);
    if (__mediaUrlCache.get(alias) === url && __loadedMediaBitmaps.has(alias)) return;
    try {
      const res = await fetch(url);
      if (!res.ok) return;
      const blob = await res.blob();
      const bmp = await createImageBitmap(blob);
      const prev = __loadedMediaBitmaps.get(alias);
      if (prev && typeof prev.close === "function") prev.close();
      __loadedMediaBitmaps.set(alias, bmp);
      __mediaUrlCache.set(alias, url);
    } catch (_) {}
  }));
}

const __USER_BODY_PREAMBLE =
  '"use strict";\n' +
  'const mix = lerp;\n' +
  'const random = rand;\n' +
  'const mapRange = (v, inMin, inMax, outMin, outMax, shouldClamp) => { const span = (inMax - inMin) || 1; let u = (Number(v) - inMin) / span; if (shouldClamp !== false) u = clamp(u, 0, 1); return outMin + (outMax - outMin) * u; };\n' +
  'const degToRad = (deg) => (Number(deg) || 0) * (Math.PI / 180);\n' +
  'const radToDeg = (rad) => (Number(rad) || 0) * (180 / Math.PI);\n' +
  'const smoothstep = (e0, e1, x) => { const u = clamp((x - e0) / Math.max(1e-9, e1 - e0), 0, 1); return u * u * (3 - 2 * u); };\n' +
  'return (() => {\n';

let __calibratedUserLineOffset = null;

function getCalibratedUserLineOffset() {
  if (__calibratedUserLineOffset !== null) return __calibratedUserLineOffset;
  try {
    const probeFn = new Function(
      "lerp", "rand", "clamp",
      __USER_BODY_PREAMBLE + 'throw new Error("__STUDIO_LINE_PROBE__");\n})();'
    );
    probeFn(lerpNum, () => 0.5, clampNum);
  } catch (probeErr) {
    if (probeErr && probeErr.message === "__STUDIO_LINE_PROBE__") {
      const stack = String(probeErr.stack || "");
      const m = stack.match(/<anonymous>:(\d+):(\d+)/) || stack.match(/Function:(\d+):(\d+)/);
      if (m) {
        // Probe throws on exact user line 1, so rawLine - 1 is the exact engine+wrapper line offset
        __calibratedUserLineOffset = Math.max(0, parseInt(m[1], 10) - 1);
        return __calibratedUserLineOffset;
      }
    }
  }
  // Fallback: V8 Function wrapper (2 lines) + preamble newline count
  __calibratedUserLineOffset = 2 + (__USER_BODY_PREAMBLE.match(/\n/g) || []).length;
  return __calibratedUserLineOffset;
}

function extractLineColumn(error) {
  if (error && typeof error.userLine === "number" && error.userLine >= 1) {
    return {
      line: error.userLine,
      column: typeof error.userColumn === "number" ? error.userColumn : null
    };
  }
  const stack = String(error?.stack || "");
  const offset = getCalibratedUserLineOffset();
  const re = /(?:<anonymous>|Function):(\d+):(\d+)/g;
  let match;
  while ((match = re.exec(stack)) !== null) {
    const rawLine = parseInt(match[1], 10);
    const col = parseInt(match[2], 10);
    if (rawLine > offset) {
      return { line: Math.max(1, rawLine - offset), column: col };
    }
  }
  const fallbackMatch = stack.match(/(?:<anonymous>|Function):(\d+):(\d+)/);
  if (fallbackMatch) {
    const rawLine = parseInt(fallbackMatch[1], 10);
    const col = parseInt(fallbackMatch[2], 10);
    return { line: Math.max(1, rawLine - offset), column: col };
  }
  return { line: null, column: null };
}

function ensureExportCanvas(width, height) {
  if (!canvas || width !== currentWidth || height !== currentHeight) {
    canvas = createWorkCanvas(width, height);
    ctx = canvas.getContext("2d", { alpha: true, willReadFrequently: true });
    if (!ctx) throw new Error("Canvas 2D context is not supported.");
    currentWidth = width;
    currentHeight = height;
  }
  return { c: canvas, c2d: ctx };
}

const __AUDIO_SOA_VO_CHANNELS = ["rms", "peak", "active", "mouthOpen", "syllablePulse"];
const __AUDIO_SOA_BGM_CHANNELS = ["rms", "bass", "mid", "treble", "beat", "beatIntensity", "onset"];

function __isValidFiniteChannel(arr, expectedLen, isBinary) {
  if (!arr || (typeof arr.length !== "number")) return { ok: false, reason: "channel is not array-like" };
  if (expectedLen !== null && arr.length !== expectedLen) {
    return { ok: false, reason: `channel length ${arr.length} != expected ${expectedLen}` };
  }
  for (let i = 0; i < arr.length; i++) {
    const v = Number(arr[i]);
    if (!Number.isFinite(v)) {
      return { ok: false, reason: `non-finite value at index ${i}` };
    }
    if (isBinary) {
      if (v !== 0 && v !== 1) return { ok: false, reason: `non-binary flag ${v} at index ${i}` };
    } else if (v < -0.001 || v > 1.001) {
      return { ok: false, reason: `out-of-range sample ${v} at index ${i}` };
    }
  }
  return { ok: true };
}

function validateAudioEnvelopeTable(table) {
  const errors = [];
  if (!table || typeof table !== "object") {
    return { valid: false, format: "none", frameCount: 0, errors: ["audioReact table is null or non-object"] };
  }
  const hasSoaFormat = table.format === "soa" || table.version === 2 ||
    (table.vo && typeof table.vo === "object" && !Array.isArray(table.vo)) ||
    (table.bgm && typeof table.bgm === "object" && !Array.isArray(table.bgm));

  if (hasSoaFormat) {
    if (table.format !== undefined && table.format !== "soa") {
      errors.push(`Unsupported format '${table.format}' (expected 'soa')`);
    }
    if (table.version !== undefined && Number(table.version) !== 2) {
      errors.push(`Unsupported SoA version '${table.version}' (expected 2)`);
    }
    if (table.offsetSec !== undefined && !Number.isFinite(Number(table.offsetSec))) {
      errors.push("offsetSec must be finite");
    }
    let expectedLen = Number.isInteger(table.totalFrames) && table.totalFrames >= 0 ? table.totalFrames : null;
    if (table.vo !== undefined) {
      if (!table.vo || typeof table.vo !== "object" || Array.isArray(table.vo)) {
        errors.push("SoA vo must be a channel object");
      } else {
        for (const key of __AUDIO_SOA_VO_CHANNELS) {
          const ch = table.vo[key];
          if (!ch || typeof ch.length !== "number") {
            errors.push(`SoA vo.${key} is missing or not array-like`);
          } else {
            if (expectedLen === null) expectedLen = ch.length;
            const check = __isValidFiniteChannel(ch, expectedLen, key === "active");
            if (!check.ok) errors.push(`SoA vo.${key}: ${check.reason}`);
          }
        }
      }
    }
    if (table.bgm !== undefined) {
      if (!table.bgm || typeof table.bgm !== "object" || Array.isArray(table.bgm)) {
        errors.push("SoA bgm must be a channel object");
      } else {
        for (const key of __AUDIO_SOA_BGM_CHANNELS) {
          const ch = table.bgm[key];
          if (!ch || typeof ch.length !== "number") {
            errors.push(`SoA bgm.${key} is missing or not array-like`);
          } else {
            if (expectedLen === null) expectedLen = ch.length;
            const check = __isValidFiniteChannel(ch, expectedLen, key === "beat");
            if (!check.ok) errors.push(`SoA bgm.${key}: ${check.reason}`);
          }
        }
      }
    }
    if (table.energy !== undefined) {
      const check = __isValidFiniteChannel(table.energy, expectedLen, false);
      if (!check.ok) errors.push(`SoA energy: ${check.reason}`);
      else if (expectedLen === null) expectedLen = table.energy.length;
    }
    return {
      valid: errors.length === 0,
      format: "soa",
      version: Number(table.version ?? 2),
      frameCount: expectedLen ?? 0,
      errors
    };
  }

  // Backward-compatible AoS format validation
  const voArr = Array.isArray(table.vo) ? table.vo : null;
  const bgmArr = Array.isArray(table.bgm) ? table.bgm : null;
  const energyArr = Array.isArray(table.energy) ? table.energy : null;
  if (!voArr && !bgmArr && !energyArr) {
    return { valid: false, format: "unknown", frameCount: 0, errors: ["Unrecognized audioReact schema"] };
  }
  const len = voArr ? voArr.length : (bgmArr ? bgmArr.length : energyArr.length);
  if (voArr && bgmArr && voArr.length !== bgmArr.length) {
    errors.push(`AoS length mismatch: vo=${voArr.length}, bgm=${bgmArr.length}`);
  }
  if (energyArr && energyArr.length !== len) {
    errors.push(`AoS length mismatch: energy=${energyArr.length}, expected=${len}`);
  }
  if (voArr) {
    for (let i = 0; i < voArr.length; i++) {
      const it = voArr[i];
      if (!it || typeof it !== "object" || !Number.isFinite(Number(it.rms ?? 0))) {
        errors.push(`AoS vo[${i}] contains invalid or non-finite rms`);
        break;
      }
    }
  }
  if (bgmArr) {
    for (let i = 0; i < bgmArr.length; i++) {
      const it = bgmArr[i];
      if (!it || typeof it !== "object" || !Number.isFinite(Number(it.rms ?? 0))) {
        errors.push(`AoS bgm[${i}] contains invalid or non-finite rms`);
        break;
      }
    }
  }
  if (energyArr) {
    const check = __isValidFiniteChannel(energyArr, energyArr.length, false);
    if (!check.ok) errors.push(`AoS energy: ${check.reason}`);
  }
  return { valid: errors.length === 0, format: "aos", version: 1, frameCount: len, errors };
}

function __toFloat32Channel(arr, len) {
  const out = new Float32Array(len);
  if (!arr) return out;
  const n = Math.min(len, arr.length);
  for (let i = 0; i < n; i++) {
    out[i] = clampNum(Number(arr[i]), 0, 1);
  }
  return out;
}

function __sampleChannelLinear(arr, fFloat) {
  const n = arr.length;
  if (n === 0) return 0;
  if (fFloat <= 0) return arr[0];
  if (fFloat >= n - 1) return arr[n - 1];
  const i0 = Math.floor(fFloat);
  const i1 = Math.min(n - 1, i0 + 1);
  const frac = fFloat - i0;
  return arr[i0] + (arr[i1] - arr[i0]) * frac;
}

function __sampleFlagNearest(arr, fFloat) {
  const n = arr.length;
  if (n === 0) return false;
  const idx = Math.max(0, Math.min(n - 1, Math.round(fFloat)));
  return arr[idx] >= 0.5;
}

function makeAudioReactRuntime(message, currentFrame, fps, totalFrames, opts) {
  const rawTable = message && message.audioReact !== undefined ? message.audioReact : null;
  const seed = (message && message.seed) ? (message.seed | 0) : 42;
  const safeFps = Math.max(1, Number(fps) || 30);
  const safeTotalFrames = Math.max(1, Number(totalFrames) || 1);

  const ZERO_VO = Object.freeze({ rms: 0, peak: 0, active: false, mouthOpen: 0, syllablePulse: 0 });
  const ZERO_BGM = Object.freeze({ rms: 0, bass: 0, mid: 0, treble: 0, beat: false, beatIntensity: 0, onset: 0 });

  // Case 1: Explicit audio envelope table supplied (SoA v2 or legacy AoS) — NEVER substitute synthetic sine waves!
  if (rawTable !== null) {
    const validation = validateAudioEnvelopeTable(rawTable);
    if (!validation.valid) {
      if (opts && opts.strict) {
        throw new Error(`Invalid audio envelope table: ${validation.errors.join("; ")}`);
      }
      const errList = Object.freeze(validation.errors.slice());
      return Object.freeze({
        fps: safeFps,
        totalFrames: safeTotalFrames,
        format: validation.format,
        valid: false,
        validationErrors: errList,
        vo: () => ZERO_VO,
        bgm: () => ZERO_BGM,
        energy: () => 0,
        beatPump: () => 0
      });
    }

    const frameCount = validation.frameCount;
    const offsetFrames = Number.isFinite(Number(rawTable.offsetSec))
      ? Number(rawTable.offsetSec) * safeFps
      : 0;

    let voRms, voPeak, voActive, voMouth, voSyllable;
    let bgmRms, bgmBass, bgmMid, bgmTreble, bgmBeat, bgmBeatInt, bgmOnset;
    let energyBuf;

    if (validation.format === "soa") {
      voRms = __toFloat32Channel(rawTable.vo && rawTable.vo.rms, frameCount);
      voPeak = __toFloat32Channel(rawTable.vo && rawTable.vo.peak, frameCount);
      voActive = __toFloat32Channel(rawTable.vo && rawTable.vo.active, frameCount);
      voMouth = __toFloat32Channel(rawTable.vo && rawTable.vo.mouthOpen, frameCount);
      voSyllable = __toFloat32Channel(rawTable.vo && rawTable.vo.syllablePulse, frameCount);

      bgmRms = __toFloat32Channel(rawTable.bgm && rawTable.bgm.rms, frameCount);
      bgmBass = __toFloat32Channel(rawTable.bgm && rawTable.bgm.bass, frameCount);
      bgmMid = __toFloat32Channel(rawTable.bgm && rawTable.bgm.mid, frameCount);
      bgmTreble = __toFloat32Channel(rawTable.bgm && rawTable.bgm.treble, frameCount);
      bgmBeat = __toFloat32Channel(rawTable.bgm && rawTable.bgm.beat, frameCount);
      bgmBeatInt = __toFloat32Channel(rawTable.bgm && rawTable.bgm.beatIntensity, frameCount);
      bgmOnset = __toFloat32Channel(rawTable.bgm && rawTable.bgm.onset, frameCount);

      if (rawTable.energy) {
        energyBuf = __toFloat32Channel(rawTable.energy, frameCount);
      } else {
        energyBuf = new Float32Array(frameCount);
        for (let i = 0; i < frameCount; i++) {
          energyBuf[i] = clampNum(voRms[i] * 0.55 + bgmRms[i] * 0.45, 0, 1);
        }
      }
    } else {
      // Legacy AoS adapter -> compiled once into Float32Array SoA buffers
      const voArr = Array.isArray(rawTable.vo) ? rawTable.vo : [];
      const bgmArr = Array.isArray(rawTable.bgm) ? rawTable.bgm : [];
      const energyArr = Array.isArray(rawTable.energy) ? rawTable.energy : null;
      voRms = new Float32Array(frameCount);
      voPeak = new Float32Array(frameCount);
      voActive = new Float32Array(frameCount);
      voMouth = new Float32Array(frameCount);
      voSyllable = new Float32Array(frameCount);
      bgmRms = new Float32Array(frameCount);
      bgmBass = new Float32Array(frameCount);
      bgmMid = new Float32Array(frameCount);
      bgmTreble = new Float32Array(frameCount);
      bgmBeat = new Float32Array(frameCount);
      bgmBeatInt = new Float32Array(frameCount);
      bgmOnset = new Float32Array(frameCount);
      energyBuf = new Float32Array(frameCount);

      for (let i = 0; i < frameCount; i++) {
        const v = voArr[i] || {};
        voRms[i] = clampNum(Number(v.rms ?? 0), 0, 1);
        voPeak[i] = clampNum(Number(v.peak ?? v.rms ?? 0), 0, 1);
        voActive[i] = v.active ? 1 : 0;
        voMouth[i] = clampNum(Number(v.mouthOpen ?? v.rms ?? 0), 0, 1);
        voSyllable[i] = clampNum(Number(v.syllablePulse ?? v.mouthOpen ?? 0), 0, 1);

        const b = bgmArr[i] || {};
        bgmRms[i] = clampNum(Number(b.rms ?? 0), 0, 1);
        bgmBass[i] = clampNum(Number(b.bass ?? 0), 0, 1);
        bgmMid[i] = clampNum(Number(b.mid ?? 0), 0, 1);
        bgmTreble[i] = clampNum(Number(b.treble ?? 0), 0, 1);
        bgmBeat[i] = b.beat ? 1 : 0;
        bgmBeatInt[i] = clampNum(Number(b.beatIntensity ?? b.bass ?? 0), 0, 1);
        bgmOnset[i] = clampNum(Number(b.onset ?? 0), 0, 1);

        energyBuf[i] = energyArr && i < energyArr.length
          ? clampNum(Number(energyArr[i] ?? 0), 0, 1)
          : clampNum(voRms[i] * 0.55 + bgmRms[i] * 0.45, 0, 1);
      }
    }

    function resolveSampleFrame(fArg) {
      const raw = fArg !== undefined ? Number(fArg) : Number(currentFrame);
      if (!Number.isFinite(raw)) return 0;
      const shifted = raw - offsetFrames;
      if (frameCount <= 0) return -1;
      return clampNum(shifted, 0, Math.max(0, frameCount - 1));
    }

    function evalVoAt(fArg) {
      if (frameCount === 0) return ZERO_VO;
      const f = resolveSampleFrame(fArg);
      return {
        rms: clampNum(__sampleChannelLinear(voRms, f), 0, 1),
        peak: clampNum(__sampleChannelLinear(voPeak, f), 0, 1),
        active: __sampleFlagNearest(voActive, f),
        mouthOpen: clampNum(__sampleChannelLinear(voMouth, f), 0, 1),
        syllablePulse: clampNum(__sampleChannelLinear(voSyllable, f), 0, 1)
      };
    }

    function evalBgmAt(fArg) {
      if (frameCount === 0) return ZERO_BGM;
      const f = resolveSampleFrame(fArg);
      return {
        rms: clampNum(__sampleChannelLinear(bgmRms, f), 0, 1),
        bass: clampNum(__sampleChannelLinear(bgmBass, f), 0, 1),
        mid: clampNum(__sampleChannelLinear(bgmMid, f), 0, 1),
        treble: clampNum(__sampleChannelLinear(bgmTreble, f), 0, 1),
        beat: __sampleFlagNearest(bgmBeat, f),
        beatIntensity: clampNum(__sampleChannelLinear(bgmBeatInt, f), 0, 1),
        onset: clampNum(__sampleChannelLinear(bgmOnset, f), 0, 1)
      };
    }

    function evalEnergyAt(fArg) {
      if (frameCount === 0) return 0;
      const f = resolveSampleFrame(fArg);
      return clampNum(__sampleChannelLinear(energyBuf, f), 0, 1);
    }

    function evalBeatPump(fArg) {
      if (frameCount === 0) return 0;
      const b = evalBgmAt(fArg);
      return clampNum(b.beatIntensity * 0.7 + b.bass * 0.3, 0, 1);
    }

    return Object.freeze({
      fps: safeFps,
      totalFrames: frameCount,
      format: validation.format,
      valid: true,
      validationErrors: Object.freeze([]),
      vo: evalVoAt,
      bgm: evalBgmAt,
      energy: evalEnergyAt,
      beatPump: evalBeatPump
    });
  }

  // Case 2: No audioReact payload supplied at all -> deterministic preview-only fallback
  function evalVoFallback(fArg) {
    const f = clampNum(fArg !== undefined ? Number(fArg) : currentFrame, 0, Math.max(0, safeTotalFrames - 1));
    const tSec = f / safeFps;
    const phraseGate = Math.sin(tSec * 1.45 + (seed % 7) * 0.3) > -0.22 ? 1 : 0;
    const sylA = Math.max(0, Math.sin(tSec * 11.8));
    const sylB = Math.max(0, Math.cos(tSec * 6.4 + 0.7));
    const rms = clampNum(phraseGate * (0.25 + sylA * 0.45 + sylB * 0.25), 0, 1);
    const mouthOpen = clampNum(rms * 1.15, 0, 1);
    return {
      rms,
      peak: clampNum(rms * 1.22, 0, 1),
      active: rms > 0.14,
      mouthOpen,
      syllablePulse: clampNum(sylA * phraseGate, 0, 1)
    };
  }

  function evalBgmFallback(fArg) {
    const f = clampNum(fArg !== undefined ? Number(fArg) : currentFrame, 0, Math.max(0, safeTotalFrames - 1));
    const tSec = f / safeFps;
    const beatPhase = (tSec * 2.0) % 1;
    const beatPulse = Math.exp(-beatPhase * 5.2);
    const bass = clampNum(0.22 + beatPulse * 0.74, 0, 1);
    const mid = clampNum(0.28 + 0.25 * Math.sin(tSec * 4.2), 0, 1);
    const treble = clampNum(0.18 + 0.22 * Math.abs(Math.cos(tSec * 8.4)), 0, 1);
    const rms = clampNum(bass * 0.5 + mid * 0.35 + treble * 0.15, 0, 1);
    return {
      rms,
      bass,
      mid,
      treble,
      beat: beatPhase < (1.8 / Math.max(24, safeFps)),
      beatIntensity: clampNum(beatPulse, 0, 1),
      onset: clampNum(beatPulse * 0.9, 0, 1)
    };
  }

  function evalEnergyFallback(fArg) {
    const v = evalVoFallback(fArg);
    const b = evalBgmFallback(fArg);
    return clampNum(v.rms * 0.55 + b.rms * 0.45, 0, 1);
  }

  return Object.freeze({
    fps: safeFps,
    totalFrames: safeTotalFrames,
    format: "fallback",
    valid: true,
    validationErrors: Object.freeze([]),
    vo: evalVoFallback,
    bgm: evalBgmFallback,
    energy: evalEnergyFallback,
    beatPump: (fArg) => {
      const b = evalBgmFallback(fArg);
      return clampNum(b.beatIntensity * 0.7 + b.bass * 0.3, 0, 1);
    }
  });
}

// v5.0 Studio Craft: Deterministic 2D Camera Auto-Director (`cam2D`)
function makeCam2DApi(W, H, S, t) {
  let curState = { x: W * 0.5, y: H * 0.5, zoom: 1, rot: 0, sx: 0, sy: 0 };

  function follow(targetX, targetY, zoomVal, smoothVal) {
    const tx = targetX !== undefined ? Number(targetX) : W * 0.5;
    const ty = targetY !== undefined ? Number(targetY) : H * 0.5;
    const z = clampNum(zoomVal !== undefined ? Number(zoomVal) : 1.0, 0.35, 6.0);
    const sm = clampNum(smoothVal !== undefined ? Number(smoothVal) : 1.0, 0.02, 1.0);
    const fx = lerpNum(W * 0.5, tx, sm);
    const fy = lerpNum(H * 0.5, ty, sm);
    const fz = lerpNum(1.0, z, sm);
    curState = { x: fx, y: fy, zoom: fz, rot: curState.rot, sx: curState.sx, sy: curState.sy };
    return Object.freeze({
      x: fx,
      y: fy,
      zoom: fz,
      tx: W * 0.5 - fx * fz,
      ty: H * 0.5 - fy * fz,
      apply(c) {
        if (!c) return;
        c.translate(W * 0.5 + curState.sx, H * 0.5 + curState.sy);
        if (curState.rot) c.rotate(curState.rot);
        c.scale(fz, fz);
        c.translate(-fx, -fy);
      }
    });
  }

  return Object.freeze({
    follow,
    shake(ampPx, freqHz) {
      const a = Number(ampPx !== undefined ? ampPx : 6 * S);
      const f = Number(freqHz !== undefined ? freqHz : 18);
      const sx = Math.sin(t * f * 2.1) * a * 0.65 + Math.cos(t * f * 3.7) * a * 0.35;
      const sy = Math.cos(t * f * 2.5) * a * 0.65 + Math.sin(t * f * 4.1) * a * 0.35;
      curState = Object.assign({}, curState, { sx, sy });
      return { x: sx, y: sy };
    },
    apply(c, stateOrX, y, zoomVal, rotVal) {
      if (!c) return;
      if (stateOrX && typeof stateOrX === "object" && typeof stateOrX.apply === "function") {
        stateOrX.apply(c);
        return;
      }
      const fx = typeof stateOrX === "number" ? stateOrX : curState.x;
      const fy = typeof y === "number" ? y : curState.y;
      const fz = typeof zoomVal === "number" ? clampNum(zoomVal, 0.35, 6.0) : curState.zoom;
      const rot = typeof rotVal === "number" ? rotVal : curState.rot;
      c.translate(W * 0.5 + curState.sx, H * 0.5 + curState.sy);
      if (rot) c.rotate(rot);
      c.scale(fz, fz);
      c.translate(-fx, -fy);
    },
    reset(c) {
      curState = { x: W * 0.5, y: H * 0.5, zoom: 1, rot: 0, sx: 0, sy: 0 };
      if (c && typeof c.setTransform === "function") c.setTransform(1, 0, 0, 1, 0, 0);
    },
    state() {
      return Object.freeze({ x: curState.x, y: curState.y, zoom: curState.zoom, rot: curState.rot });
    }
  });
}

// Phase 4.4: Single-pass 32x32 downsampled blank-frame & noir-safe diagnostic
function inspectCanvasBlankness(targetCtx, W, H, overlayMode, opts) {
  if (overlayMode === "pure_black") {
    return { blankFrame: false, blankReason: null, readbackCalls: 0, classification: "PURE_BLACK_ALLOWED" };
  }
  if (!targetCtx || typeof targetCtx.getImageData !== "function" || W < 4 || H < 4) {
    return { blankFrame: false, blankReason: null, readbackCalls: 0, classification: "SKIPPED" };
  }
  try {
    const px = typeof analyzeCanvasDownsampled32x32 === "function"
      ? analyzeCanvasDownsampled32x32(targetCtx, W, H)
      : { validBuffer: false, readbackCalls: 0 };
    if (!px.validBuffer) {
      return { blankFrame: false, blankReason: null, readbackCalls: px.readbackCalls || 0, classification: "UNREADABLE" };
    }
    const verdict = typeof evaluateBlackFramePolicy === "function"
      ? evaluateBlackFramePolicy(px, opts || {})
      : { isBlank: px.nonBlackRatio === 0, classification: px.nonTransparentRatio === 0 ? "TRANSPARENT_EMPTY" : "SOLID_BLACK_SUSPECTED" };
    if (verdict.isBlank) {
      const reason = verdict.classification === "TRANSPARENT_EMPTY"
        ? "Frame kosong/transparan (0 piksel tergambar). Pastikan kode menggambar ke ctx pada frame saat ini."
        : "Frame merender hitam polos (0 piksel berwarna, 0 kontras). Pastikan latar & objek digambar ke ctx, atau cek apakah fungsi render() dipanggil.";
      return {
        blankFrame: true,
        blankReason: reason,
        readbackCalls: px.readbackCalls,
        classification: verdict.classification,
        lumaStdDev: px.lumaStdDev,
        avgLuma: px.avgLuma
      };
    }
    return {
      blankFrame: false,
      blankReason: null,
      readbackCalls: px.readbackCalls,
      classification: verdict.classification,
      lumaStdDev: px.lumaStdDev,
      avgLuma: px.avgLuma
    };
  } catch (_) {
    return { blankFrame: false, blankReason: null, readbackCalls: 0, classification: "ERROR" };
  }
}

function sanitizeUserSourceJS(raw) {
  const s = String(raw || "").trim();
  if (!s.includes("```")) return raw;
  const m = s.match(/```(?:tsx|jsx|typescript|ts|javascript|js|html|glsl|shader|react|remotion)?\s*\n([\s\S]*?)```/i);
  if (m && m[1] && m[1].trim().length >= 8) {
    return m[1].trim();
  }
  return s.replace(/^\s*```[A-Za-z0-9_-]*\s*\n?/, "").replace(/\n?\s*```\s*$/, "");
}

function createCallableStudioMeta(initialMeta) {
  const metaFn = function studioMeta(patch) {
    if (patch && typeof patch === "object") {
      try { Object.assign(metaFn, patch); } catch (_) {}
    }
    return metaFn;
  };
  if (initialMeta && typeof initialMeta === "object") {
    try { Object.assign(metaFn, initialMeta); } catch (_) {}
  }
  return metaFn;
}

function createBaselineStudioGlobal() {
  return {
    version: "12.5.0",
    schemaVersion: 120,
    meta: createCallableStudioMeta({}),
    props: Object.freeze({}),
    config: Object.freeze({ W: 1080, H: 1920, fps: 30, duration: 10, totalFrames: 300, seed: 0, schemaVersion: 120 }),
    state: {},
    setup(fn) {
      if (typeof fn === "function") this.__pendingSetup = fn;
      return this;
    },
    onFrame(fn) {
      if (typeof fn === "function") this.__pendingOnFrame = fn;
      return this;
    },
    lint() {
      return {
        ok: true,
        passed: true,
        protocolVersion: "12.0.0",
        counts: { error: 0, warning: 0, info: 0 },
        issues: [],
        appliedFixes: []
      };
    },
    createOffscreenCanvas(w, h) {
      return typeof createSafeOffscreenCanvas === "function"
        ? createSafeOffscreenCanvas(w, h)
        : createWorkCanvas(w, h);
    }
  };
}

let __studioCompatCache = {
  sourceHash: null,
  setupDone: false,
  state: {},
  scene: null,
  camera: null,
  sc: null
};

function compileUserBody(rawSourceBody) {
  let sourceBody = sanitizeUserSourceJS(rawSourceBody);
  if (__compiledCacheSource === sourceBody && __compiledCacheFn) {
    return __compiledCacheFn;
  }
  const compiledInput = (/\bexport\s+(?:default|function|const|let|var)\b/.test(sourceBody) && typeof transformV12ModuleSource === "function")
    ? transformV12ModuleSource(sourceBody)
    : sourceBody;

  const trailer =
    '\n;return { ' +
    'render: (typeof render === "function" ? render : null), ' +
    'draw: (typeof draw === "function" ? draw : null), ' +
    'renderFrame: (typeof renderFrame === "function" ? renderFrame : null), ' +
    'setup: (typeof setup === "function" ? setup : (typeof __v12DefaultExport === "object" && __v12DefaultExport && typeof __v12DefaultExport.setup === "function" ? __v12DefaultExport.setup : null)), ' +
    'onFrame: (typeof onFrame === "function" ? onFrame : (typeof __v12DefaultExport === "object" && __v12DefaultExport && typeof __v12DefaultExport.onFrame === "function" ? __v12DefaultExport.onFrame : null)) ' +
    '};';

  // v6.0 Lexical Scope Isolation (Anti-Collision):
  // Outer formal parameters live in the outer sandbox function scope;
  // User sourceBody runs inside a nested arrow block so user declarations like
  // `const clamp = ...`, `function lerp(...)`, `const spring = ...`, `const mix = ...`
  // shadow the outer helpers cleanly with ZERO "Identifier has already been declared" SyntaxErrors.
  const isolatedBody =
    __USER_BODY_PREAMBLE +
    compiledInput +
    trailer +
    '\n})();';

  const fn = new Function(
    "ctx", "W", "H", "S", "t", "D", "p", "frame", "fps", "P", "ease", "rand",
    "spring", "interpolate", "bezier", "cam", "cam2D", "ui", "fx", "d3", "g3d",
    "studio3D", "rig2D", "world2D", "assets", "lerpNum", "clampNum", "lerp", "clamp", "rm", "Easing",
    "audio", "sfx", "music", "phys2D", "phys3D", "dkv", "online", "sc",
    "props", "duration", "totalFrames", "meta", "ktype", "layout", "vec2d",
    "studio", "stage25d", "rig2d", "vault", "createOffscreenCanvas",
    "globalThis", "self", "fetch", "XMLHttpRequest", "WebSocket", "importScripts",
    "indexedDB", "caches", "BroadcastChannel", "Worker", "WebAssembly", "setTimeout",
    "setInterval", "requestAnimationFrame", "document", "window",
    isolatedBody
  );
  __compiledCacheSource = sourceBody;
  __compiledCacheFn = fn;
  return fn;
}

function executeSingleSampleOn(targetCanvas, targetCtx, body, message, W, H, frameFloat, fps, D, totalFrames, isExportMode) {
  if (targetCanvas.width !== W || targetCanvas.height !== H) {
    targetCanvas.width = W;
    targetCanvas.height = H;
  }
  targetCtx.setTransform(1, 0, 0, 1, 0, 0);
  targetCtx.globalAlpha = 1;
  targetCtx.globalCompositeOperation = "source-over";
  targetCtx.shadowColor = "transparent";
  targetCtx.shadowBlur = 0;
  targetCtx.shadowOffsetX = 0;
  targetCtx.shadowOffsetY = 0;
  targetCtx.imageSmoothingEnabled = true;
  targetCtx.imageSmoothingQuality = isExportMode ? "high" : "medium";
  targetCtx.clearRect(0, 0, W, H);
  if (typeof __studioLayerState !== "undefined") __studioLayerState.reset();

  const overlayMode = message && message.overlayExportMode
    ? String(message.overlayExportMode).trim().toLowerCase()
    : "normal";
  if (overlayMode === "pure_black") {
    targetCtx.fillStyle = "#000000";
    targetCtx.fillRect(0, 0, W, H);
  } else if (overlayMode === "chroma_green") {
    targetCtx.fillStyle = "#00FF00";
    targetCtx.fillRect(0, 0, W, H);
  }

  const S = Math.min(W, H) / 1080;
  const clampedFrame = clampNum(frameFloat, 0, Math.max(0, totalFrames - 1));
  const t = clampedFrame / fps;
  const p = clampedFrame / Math.max(totalFrames - 1, 1);
  const P = Object.freeze(message.props || {});
  const rand = (index) => seededRandom(message.seed | 0, index | 0);
  const cam = makeCameraApi(W, H);
  const cam2D = makeCam2DApi(W, H, S, t);

  const baseUi = typeof enhanceProUi === "function" ? enhanceProUi(makeUiApi(S), W, H, S) : makeUiApi(S);
  const assets = makeAssetsApi(S, baseUi);
  const comicApi = typeof makeComicHudApi === "function" ? makeComicHudApi(W, H, S, baseUi, t) : null;
  const affiliateApi = typeof makeAffiliateUiApi === "function"
    ? makeAffiliateUiApi(targetCtx, W, H, S, t, p, baseUi, assets)
    : null;
  const ui = Object.freeze(Object.assign({}, baseUi, {
    comic: comicApi,
    affiliate: affiliateApi,
    drawMagnifier(c, cx, cy, radius, opts) {
      if (typeof __studioLayerState !== "undefined") __studioLayerState.markHud();
      return drawMagnifierCallout(c, W, H, S, baseUi, cx, cy, radius, opts);
    },
    captions(c, cues, tSec, opts) {
      if (typeof __studioLayerState !== "undefined") __studioLayerState.markCaptions();
      return drawViralCaptions(c, W, H, S, t, baseUi, cues, tSec, opts);
    }
  }));

  const uses3d = scriptUses3d(message.sourceBody);
  const baseFx = typeof enhanceProFx === "function" ? enhanceProFx(makeFxApi(W, H, S, t, clampedFrame, fps, rand, ui), W, H, S, t, clampedFrame, fps, rand, ui) : makeFxApi(W, H, S, t, clampedFrame, fps, rand, ui);
  // Safe 3D Auto-Isolation: allow WebGL grading only when script actively uses 3D or explicit WebGL glass/shader.
  const optical = makeOpticalShaderApis(W, H, S, t, ui, isExportMode, uses3d);
  const swarmApi = makeSwarmApi(S, t);
  const cinema25DApi = typeof makeCinema25DApi === "function" ? makeCinema25DApi(W, H, S, t, ui) : null;
  const fx = Object.freeze(Object.assign({}, baseFx, {
    glass: optical.glass,
    shader: optical.shader,
    grade: optical.grade,
    gradePresets: optical.presets,
    swarm: swarmApi,
    cinema: cinema25DApi,
    motionBlurPass: typeof fxMotionBlurPass === "function"
      ? (c, drawFn, opts) => fxMotionBlurPass(c, drawFn, Object.assign({ t, fps, isExportMode }, opts || {}))
      : null,
    prismEdge: typeof fxPrismEdge === "function" ? fxPrismEdge : null,
    liquidGlassCard: typeof fxLiquidGlassCard === "function" ? fxLiquidGlassCard : null,
    captions(c, cues, tSec, opts) {
      if (typeof __studioLayerState !== "undefined") __studioLayerState.markCaptions();
      return drawViralCaptions(c, W, H, S, t, ui, cues, tSec, opts);
    }
  }));

  // v4.0/v5.0 Deterministic Audio-Reactive & Sound Runtime APIs
  const audioReactApi = makeAudioReactRuntime(message, clampedFrame, fps, totalFrames);
  if (typeof globalThis !== "undefined") {
    globalThis.__currentAudioReact = audioReactApi;
  }
  const recordedCues = [];
  const sfx = Object.freeze({
    play(id, opts = {}) {
      if (!id) return null;
      const cue = {
        id: String(id),
        time: Number(opts.time ?? opts.atSeconds ?? t),
        volume: clampNum(Number(opts.volume ?? opts.gain ?? 0.9), 0, 1.5),
        pan: clampNum(Number(opts.pan ?? 0), -1, 1),
        pitch: clampNum(Number(opts.pitch ?? 1.0), 0.5, 2.0),
        reverb: String(opts.reverb || "none")
      };
      if (typeof isV11DryRunActive !== "function" || !isV11DryRunActive()) {
        recordedCues.push(cue);
      }
      return cue;
    },
    cues: recordedCues
  });
  const music = Object.freeze({
    bed(presetName, opts = {}) {
      return {
        preset: String(presetName || "lofi_warm_piano"),
        volume: clampNum(Number(opts.volume ?? 0.36), 0, 1.5)
      };
    },
    presets: [
      "lofi_warm_piano",
      "editorial_minimal_pad",
      "upbeat_explainer_marimba",
      "dark_suspense_pulse",
      "cinematic_emotional_strings",
      "playful_toon_plucks"
    ]
  });
  const v12AudioDirector = typeof createV12AudioDirectorRuntime === "function"
    ? createV12AudioDirectorRuntime({
        wordTimestamps: message && message.wordTimestamps ? message.wordTimestamps : null,
        duckingCurve: message && message.duckingCurve ? message.duckingCurve : null,
        masteringResult: message && message.masteringResult ? message.masteringResult : null,
        subtitlesConfig: (message && (message.karaokeSubtitles || (message.subtitles && message.subtitles.karaoke))) || null,
        fps,
        initialTimeSec: t
      })
    : null;
  const audio = Object.freeze(Object.assign({
    react: audioReactApi,
    sfx,
    music
  }, v12AudioDirector ? {
    atWord: v12AudioDirector.atWord,
    betweenWords: v12AudioDirector.betweenWords,
    words: v12AudioDirector.words,
    ducking: v12AudioDirector.ducking,
    subtitles: v12AudioDirector.subtitles,
    timeline: v12AudioDirector.timeline
  } : {}));

  // v4.0/v5.0 Deterministic Physics & Secondary Motion Runtime APIs
  const phys2D = typeof makePhysics2DApi === "function" ? makePhysics2DApi(t) : null;
  const phys3D = typeof makePhysics3DApi === "function" ? makePhysics3DApi(t) : null;

  const g3d = makeG3dApi(W, H, t, p, rand, isExportMode);
  const studio3D = makeStudio3DApi(W, H, t, p, clampedFrame, fps, rand, isExportMode);
  const rig2D = makeRig2DApi(W, H, S, t, clampedFrame, fps, ui);
  const world2D = makeWorld2DApi(W, H, S, t, rand);
  const rm = makeRemotionApi(targetCtx, W, H, S, t, D, p, clampedFrame, fps, totalFrames, message.seed | 0, ui, fx);
  const dkv = typeof makeDkvApi === "function"
    ? makeDkvApi(targetCtx, W, H, S, t, D, p, clampedFrame, fps, totalFrames, message.seed | 0, ui, fx, assets)
    : null;
  const online = typeof makeOnline2DApi === "function"
    ? makeOnline2DApi(targetCtx, W, H, S, t, p, ui, assets)
    : null;
  if (typeof window !== "undefined") {
    window.online = online;
  }

  const topLevelSc = typeof makeV11TopLevelScController === "function" ? makeV11TopLevelScController() : null;

  const ktypeApi = typeof V115_KTYPE_NAMESPACE !== "undefined" ? V115_KTYPE_NAMESPACE : null;
  const layoutApi = typeof V115_LAYOUT_NAMESPACE !== "undefined" ? V115_LAYOUT_NAMESPACE : null;
  const vec2dApi = typeof V115_VEC2D_NAMESPACE !== "undefined" ? V115_VEC2D_NAMESPACE : null;
  const stage25dApi = typeof createV12Stage25DNamespace === "function"
    ? createV12Stage25DNamespace(null, null)
    : (cinema25DApi || {});
  const rig2dApi = typeof createV12Rig2DNamespace === "function"
    ? createV12Rig2DNamespace(null)
    : rig2D;
  const vaultApi = (typeof window !== "undefined" && window.studioVault) ? window.studioVault : Object.freeze({
    img: () => null,
    svg: () => null,
    model: () => null,
    list: () => []
  });
  const frozenMeta = Object.freeze(message.meta || {});
  const safeOffscreenHelper = typeof createSafeOffscreenCanvas === "function"
    ? createSafeOffscreenCanvas
    : createWorkCanvas;
  const safeSandboxDoc = typeof createSafeSandboxDocument === "function"
    ? createSafeSandboxDocument()
    : undefined;

  let registeredStudioSetup = null;
  let registeredStudioOnFrame = null;
  const srcHash = typeof v12HashString === "function"
    ? v12HashString(String(message.sourceBody || ""))
    : String((message.sourceBody || "").length);
  const isDryRun = typeof isV11DryRunActive === "function" && isV11DryRunActive();
  if (__studioCompatCache.sourceHash !== srcHash || (isDryRun && clampedFrame === 0)) {
    __studioCompatCache = {
      sourceHash: srcHash,
      setupDone: false,
      state: {},
      scene: null,
      camera: null,
      sc: null
    };
  }

  const studioObj = {
    version: "12.5.0",
    schemaVersion: 120,
    meta: createCallableStudioMeta(frozenMeta),
    props: P,
    config: Object.freeze({ W, H, fps, duration: D, totalFrames, seed: message.seed | 0, schemaVersion: 120 }),
    state: __studioCompatCache.state,
    ctx: targetCtx,
    canvas: targetCanvas,
    sc: topLevelSc,
    stage25d: stage25dApi,
    rig2d: rig2dApi,
    vault: vaultApi,
    audio,
    ktype: ktypeApi,
    layout: layoutApi,
    vec2d: vec2dApi,
    ui,
    fx,
    createOffscreenCanvas: safeOffscreenHelper,
    setup(fn) {
      if (typeof fn === "function") registeredStudioSetup = fn;
      return studioObj;
    },
    onFrame(fn) {
      if (typeof fn === "function") registeredStudioOnFrame = fn;
      return studioObj;
    },
    lint(opts) {
      if (typeof runV12StudioLinter === "function") {
        try {
          return runV12StudioLinter({
            scene: __studioCompatCache.scene,
            camera: __studioCompatCache.camera,
            width: W,
            height: H,
            options: opts || {}
          });
        } catch (_) {}
      }
      return {
        ok: true,
        passed: true,
        protocolVersion: "12.0.0",
        counts: { error: 0, warning: 0, info: 0 },
        issues: [],
        appliedFixes: []
      };
    }
  };
  if (typeof window !== "undefined") window.studio = studioObj;
  if (typeof globalThis !== "undefined") globalThis.studio = studioObj;

  // Scoped deterministic Math.random so Three.js generateUUID & user scripts remain 100% deterministic
  const origMathRandom = Math.random;
  let detIdx = ((message.seed | 0) ^ (Math.round(clampedFrame * 100) * 2654435761)) | 0;
  Math.random = () => {
    detIdx = (detIdx + 1) | 0;
    return seededRandom(message.seed | 0, detIdx);
  };
  let exportedHooks = null;
  try {
    exportedHooks = body(
      targetCtx, W, H, S, t, D, p, clampedFrame, fps, P, ease, rand,
      spring, interpolate, bezier, cam, cam2D, ui, fx, d3, g3d,
      studio3D, rig2D, world2D, assets, lerpNum, clampNum, lerpNum, clampNum, rm, rm.Easing,
      audio, sfx, music, phys2D, phys3D, dkv, online, topLevelSc,
      P, D, totalFrames, frozenMeta, ktypeApi, layoutApi, vec2dApi,
      studioObj, stage25dApi, rig2dApi, vaultApi, safeOffscreenHelper,
      undefined, undefined, undefined, undefined, undefined, undefined,
      undefined, undefined, undefined, undefined, undefined, undefined,
      undefined, undefined, safeSandboxDoc, undefined
    );

    // Execute studio.setup / studio.onFrame (or exported setup / onFrame) if script uses v12 lifecycle inside studio-v6/web-creative/pre-flight
    const activeSetupFn = registeredStudioSetup || (exportedHooks && exportedHooks.setup) || null;
    const activeOnFrameFn = registeredStudioOnFrame || (exportedHooks && exportedHooks.onFrame) || null;
    if (activeSetupFn || activeOnFrameFn) {
      let compatScene = __studioCompatCache.scene;
      let compatCamera = __studioCompatCache.camera;
      if (!compatScene && typeof THREE !== "undefined" && typeof THREE.Scene === "function") {
        compatScene = new THREE.Scene();
        compatCamera = new THREE.PerspectiveCamera(45, W / Math.max(1, H), 0.1, 1000);
        compatCamera.position.set(0, 1.4, 5.2);
        compatCamera.lookAt(0, 0, 0);
        __studioCompatCache.scene = compatScene;
        __studioCompatCache.camera = compatCamera;
      }
      const lifecycleCtx = {
        schemaVersion: 120,
        frameIndex: Math.round(clampedFrame),
        frame: clampedFrame,
        sceneLocalFrame: Math.round(clampedFrame),
        globalFrame: Math.round(clampedFrame),
        timeSec: t,
        t,
        localTimeSec: t,
        globalTimeSec: t,
        sampleTimeSec: t,
        localProgress: p,
        p,
        fps,
        duration: D,
        durationInFrames: totalFrames,
        totalFrames,
        W,
        H,
        S,
        ctx: targetCtx,
        canvas: targetCanvas,
        scene: compatScene,
        camera: compatCamera,
        sc: topLevelSc,
        stage25d: stage25dApi,
        rig2d: rig2dApi,
        vault: vaultApi,
        audio,
        timeline: audio && audio.timeline ? audio.timeline : null,
        subtitles: audio && audio.subtitles ? audio.subtitles : null,
        ktype: ktypeApi,
        layout: layoutApi,
        vec2d: vec2dApi,
        ui,
        fx,
        props: P,
        P,
        meta: frozenMeta,
        state: __studioCompatCache.state,
        studio: studioObj
      };
      if (activeSetupFn && !__studioCompatCache.setupDone) {
        activeSetupFn(lifecycleCtx);
        __studioCompatCache.setupDone = true;
      }
      if (activeOnFrameFn) {
        activeOnFrameFn(lifecycleCtx);
      }
    }

    // v5.0 Auto-Invocation Rescue: if an AI script defined function render()/draw()/renderFrame()
    // without calling it at top-level and canvas is still blank, invoke it safely!
    if (exportedHooks && (exportedHooks.render || exportedHooks.draw || exportedHooks.renderFrame)) {
      const checkBefore = inspectCanvasBlankness(targetCtx, W, H, overlayMode);
      if (checkBefore.blankFrame) {
        const entryFn = exportedHooks.render || exportedHooks.renderFrame || exportedHooks.draw;
        entryFn(targetCtx, W, H, t, p, clampedFrame, fps, D);
      }
    }
  } finally {
    Math.random = origMathRandom;
  }

  // Apply project-level Cinema Color Grading ONLY if HUD has not already been drawn (Iron Rule #2)
  const gradePreset = message.colorGradePreset ? String(message.colorGradePreset).trim().toLowerCase() : "none";
  const hudAlreadyDrawn = typeof __studioLayerState !== "undefined" && __studioLayerState.hudDrawn;
  if (gradePreset && gradePreset !== "none" && !optical.wasGradeApplied() && !hudAlreadyDrawn && overlayMode === "normal") {
    optical.grade(targetCtx, gradePreset);
  }

  // Automatic UI Subtitle Overlay if enabled in project settings (always final caption layer)
  const subs = message.subtitles;
  if (subs && subs.enabled && Array.isArray(subs.cues) && subs.cues.length > 0) {
    if (typeof __studioLayerState !== "undefined") __studioLayerState.markCaptions();
    drawViralCaptions(targetCtx, W, H, S, t, ui, subs.cues, t, {
      preset: subs.preset || "pill_highlight",
      accent: subs.accentColor || "#FF3B5C",
      yRatio: subs.yRatio !== undefined ? subs.yRatio : 0.82
    });
  } else if (
    v12AudioDirector &&
    v12AudioDirector.subtitles &&
    v12AudioDirector.subtitles.enabled &&
    message &&
    message.wordTimestamps &&
    !(message.karaokeSubtitles && message.karaokeSubtitles.autoRender === false)
  ) {
    if (typeof __studioLayerState !== "undefined") __studioLayerState.markCaptions();
    v12AudioDirector.subtitles.render(targetCtx, t, W, H);
  }
}

function validateMessage(message) {
  const W = (message.W !== undefined ? message.W : message.width) | 0;
  const H = (message.H !== undefined ? message.H : message.height) | 0;
  const frame = message.frame | 0;
  const fps = message.fps | 0;
  const totalFrames = message.totalFrames | 0;
  const rawD = message.D !== undefined ? message.D : (message.durationSec !== undefined ? message.durationSec : totalFrames / Math.max(1, fps));
  const D = Number(rawD);
  if (W < 2 || H < 2 || W > 3840 || H > 3840 || W * H * 4 > 40_000_000) throw new Error("Output dimensions exceed the runtime safety limit.");
  if (![24, 30, 60].includes(fps) || totalFrames < 1 || totalFrames > 10800 || frame < 0 || frame >= totalFrames) throw new Error("Invalid frame settings (max 180s / 10800 frames).");
  if (typeof message.sourceBody !== "string" || message.sourceBody.length > 524288) throw new Error("Source body must be 512 KiB or smaller.");
  return { W, H, frame, fps, D, totalFrames };
}

function stripJsCommentsForScan(src) {
  return String(src || "")
    .replace(/\/\*[\s\S]*?\*\//g, " ")
    .replace(/(^|[^:\\])\/\/[^\n]*/g, "$1 ");
}

function scriptUses3d(sourceBody) {
  if (typeof sourceBody !== "string") return false;
  const clean = stripJsCommentsForScan(sourceBody);
  return (
    clean.indexOf("g3d.") !== -1 ||
    clean.indexOf("studio3D.") !== -1
  );
}

const StudioEngine = {
  VERSION: typeof STUDIO_RUNTIME_VERSION !== "undefined" ? STUDIO_RUNTIME_VERSION : "11.5.0",
  CONTRACT_VERSION: typeof STUDIO_CONTRACT_VERSION !== "undefined" ? STUDIO_CONTRACT_VERSION : "11.5.0",

  async init(onProgress) {
    if (typeof onProgress === "function") onProgress("Memuat Font Offline…");
    await preloadFontsOnce();
    if (typeof onProgress === "function") onProgress("Menyiapkan Cinema Engine v11.5…");
    ensureThreeLoaded();
    await yieldAnimationFrame();
    return {
      version: StudioEngine.VERSION,
      contractVersion: StudioEngine.CONTRACT_VERSION,
      fontsLoaded: __fontsLoaded,
      threeLoaded: __threeReady,
      softwareGpu: __gpuProfile.isSoftware,
      gpuRenderer: __gpuProfile.renderer
    };
  },

  needsWarmup(sourceBody) {
    return !__hasWarm3dStarted && scriptUses3d(sourceBody);
  },

  detectRuntimeMode(sourceBody, explicitMode) {
    return typeof detectOmniRuntimeMode === "function"
      ? detectOmniRuntimeMode(sourceBody, explicitMode)
      : "studio-v6";
  },

  getStatus() {
    return {
      version: StudioEngine.VERSION,
      contractVersion: StudioEngine.CONTRACT_VERSION,
      fontsLoaded: __fontsLoaded,
      threeLoaded: __threeReady,
      softwareGpu: __gpuProfile.isSoftware,
      lightPreview: shouldUseLightPreview(false),
      previewProfile: typeof getPreviewQualityProfile === "function" ? getPreviewQualityProfile() : "REFERENCE",
      gpuRenderer: __gpuProfile.renderer,
      webglContexts: typeof __webglContextArbiter !== "undefined" ? __webglContextArbiter.getStats() : null,
      gpuResources: typeof __sceneResourceTracker !== "undefined" ? __sceneResourceTracker.getDiagnostics() : null,
      lightPool: typeof __lightRigPool !== "undefined" ? __lightRigPool.getDiagnostics() : null,
      physicsCache: typeof getPhysicsCheckpointStats === "function" ? getPhysicsCheckpointStats() : null
    };
  },

  cancel() {
    __renderCancelToken++;
  },

  extractLineColumn,
  inspectCanvasBlankness,
  analyzeCanvasDownsampled32x32: typeof analyzeCanvasDownsampled32x32 === "function" ? analyzeCanvasDownsampled32x32 : null,
  evaluateBlackFramePolicy: typeof evaluateBlackFramePolicy === "function" ? evaluateBlackFramePolicy : null,
  setPreviewQualityProfile: typeof setPreviewQualityProfile === "function" ? setPreviewQualityProfile : null,
  getPreviewQualityProfile: typeof getPreviewQualityProfile === "function" ? getPreviewQualityProfile : null,
  createSceneResourceTracker: typeof createSceneResourceTracker === "function" ? createSceneResourceTracker : null,
  sceneResourceTracker: typeof __sceneResourceTracker !== "undefined" ? __sceneResourceTracker : null,
  createLightRigPool: typeof createLightRigPool === "function" ? createLightRigPool : null,
  lightRigPool: typeof __lightRigPool !== "undefined" ? __lightRigPool : null,
  createWebGLContextArbiter: typeof createWebGLContextArbiter === "function" ? createWebGLContextArbiter : null,
  webglContextArbiter: typeof __webglContextArbiter !== "undefined" ? __webglContextArbiter : null,
  createCheckpointedPhysicsSolver: typeof createCheckpointedPhysicsSolver === "function" ? createCheckpointedPhysicsSolver : null,
  createPhysics3DApi: typeof makePhysics3DApi === "function" ? makePhysics3DApi : null,
  createPhysics2DApi: typeof makePhysics2DApi === "function" ? makePhysics2DApi : null,
  getPhysicsCheckpointStats: typeof getPhysicsCheckpointStats === "function" ? getPhysicsCheckpointStats : null,
  clearPhysicsCheckpointCache: typeof clearPhysicsCheckpointCache === "function" ? clearPhysicsCheckpointCache : null,
  createAudioReactRuntime: makeAudioReactRuntime,
  validateAudioEnvelope: validateAudioEnvelopeTable,
  runPreFlight: typeof runV11PreFlight === "function" ? runV11PreFlight : null,
  validateGlsl: typeof validateGlslSource === "function" ? validateGlslSource : null,
  buildGlslFragmentWithLineMap: typeof buildGlslFragmentWithLineMap === "function" ? buildGlslFragmentWithLineMap : null,
  mapGlslInfoLog: typeof mapGlslInfoLog === "function" ? mapGlslInfoLog : null,
  compileAndLinkGlslProgram: typeof compileAndLinkGlslProgram === "function" ? compileAndLinkGlslProgram : null,
  createResourceCacheMachine: typeof createResourceCacheMachine === "function" ? createResourceCacheMachine : null,
  getTopLevelSc: typeof makeV11TopLevelScController === "function" ? makeV11TopLevelScController : null,
  disposeV11PostResources: typeof disposeV11PostResources === "function" ? disposeV11PostResources : null,
  invalidateSandboxSession: typeof invalidateHtmlSandboxSession === "function" ? invalidateHtmlSandboxSession : null,
  buildHardenedHtmlSandboxDoc: typeof buildHardenedHtmlSandboxDoc === "function" ? buildHardenedHtmlSandboxDoc : null,
  validateSandboxBridgeMessage: typeof validateSandboxBridgeMessage === "function" ? validateSandboxBridgeMessage : null,
  isAllowedLocalVaultPath: typeof isAllowedLocalVaultPath === "function" ? isAllowedLocalVaultPath : null,
  htmlSandboxInnerCsp: typeof HTML_SANDBOX_INNER_CSP === "string" ? HTML_SANDBOX_INNER_CSP : "",
  ktype: typeof V115_KTYPE_NAMESPACE !== "undefined" ? V115_KTYPE_NAMESPACE : null,
  layout: typeof V115_LAYOUT_NAMESPACE !== "undefined" ? V115_LAYOUT_NAMESPACE : null,
  vec2d: typeof V115_VEC2D_NAMESPACE !== "undefined" ? V115_VEC2D_NAMESPACE : null,
  opticalFx: typeof V115_OPTICAL_FX_EXTENSIONS !== "undefined" ? V115_OPTICAL_FX_EXTENSIONS : null,
  // Phase 1 v12.0 Core Engine APIs (schemaVersion 120 persistent scene graph + dual-speed pipe)
  V12_SCHEMA_VERSION: typeof V12_SCHEMA_VERSION !== "undefined" ? V12_SCHEMA_VERSION : 120,
  V12_LIFECYCLE_STATES: typeof V12_LIFECYCLE_STATES !== "undefined" ? V12_LIFECYCLE_STATES : null,
  V12_QUALITY_TIERS: typeof V12_QUALITY_TIERS !== "undefined" ? V12_QUALITY_TIERS : null,
  V12_RENDER_MODES: typeof V12_RENDER_MODES !== "undefined" ? V12_RENDER_MODES : null,
  threeR172Compat: typeof STUDIO3D_R172_COMPAT !== "undefined" ? STUDIO3D_R172_COMPAT : null,
  detectRendererCapabilities: typeof detectV12RendererCapabilities === "function" ? detectV12RendererCapabilities : null,
  validateV12FrameState: typeof validateV12FrameState === "function" ? validateV12FrameState : null,
  validateV12RuntimeModeConfig: typeof validateV12RuntimeModeConfig === "function" ? validateV12RuntimeModeConfig : null,
  computeV12TemporalSampleSchedule: typeof computeV12TemporalSampleSchedule === "function" ? computeV12TemporalSampleSchedule : null,
  resolveV12AccumulationPlan: typeof resolveV12AccumulationPlan === "function" ? resolveV12AccumulationPlan : null,
  createV12ResourceRegistry: typeof createV12ResourceRegistry === "function" ? createV12ResourceRegistry : null,
  createV12ProceduralIbl: typeof createV12ProceduralIbl === "function" ? createV12ProceduralIbl : null,
  createV12PmremCache: typeof createV12PmremCache === "function" ? createV12PmremCache : null,
  createV12LookDevController: typeof createV12LookDevController === "function" ? createV12LookDevController : null,
  createV12IblNamespace: typeof createV12IblNamespace === "function" ? createV12IblNamespace : null,
  createV12MaterialNamespace: typeof createV12MaterialNamespace === "function" ? createV12MaterialNamespace : null,
  createV12GeoFactory: typeof createV12GeoFactory === "function" ? createV12GeoFactory : null,
  createV12MultiPassCompositor: typeof createV12MultiPassCompositor === "function" ? createV12MultiPassCompositor : null,
  resolveCompositorCapabilities: typeof resolveCompositorCapabilities === "function" ? resolveCompositorCapabilities : null,
  evaluateV12PostPassReference: typeof evaluateV12PostPassReference === "function" ? evaluateV12PostPassReference : null,
  buildV12Phase2CapabilityReport: typeof buildV12Phase2CapabilityReport === "function" ? buildV12Phase2CapabilityReport : null,
  v12DeterministicGrainHash: typeof v12DeterministicGrainHash === "function" ? v12DeterministicGrainHash : null,
  createV12Stage25DNamespace: typeof createV12Stage25DNamespace === "function" ? createV12Stage25DNamespace : null,
  createV12Rig2DNamespace: typeof createV12Rig2DNamespace === "function" ? createV12Rig2DNamespace : null,
  createV12VaultNamespace: typeof createV12VaultNamespace === "function" ? createV12VaultNamespace : null,
  validateV12VaultManifest: typeof validateV12VaultManifest === "function" ? validateV12VaultManifest : null,
  createV12ModelNamespace: typeof createV12ModelNamespace === "function" ? createV12ModelNamespace : null,
  parseV12GlbBinary: typeof parseV12GlbBinary === "function" ? parseV12GlbBinary : null,
  V12_REQUIRED_IBL_PRESETS: typeof V12_REQUIRED_IBL_PRESETS !== "undefined" ? V12_REQUIRED_IBL_PRESETS : null,
  v12Session: typeof __v12SessionController !== "undefined" ? __v12SessionController : null,
  configureV12RuntimeMode: (cfg) => (typeof __v12SessionController !== "undefined" ? __v12SessionController.configureRuntimeMode(cfg) : null),
  getV12LifecycleState: () => (typeof __v12SessionController !== "undefined" ? __v12SessionController.getLifecycleState() : null),
  getV12Telemetry: () => (typeof __v12SessionController !== "undefined" ? __v12SessionController.getLastTelemetry() : null),
  getV12Phase2Capabilities: () => (typeof __v12SessionController !== "undefined" ? __v12SessionController.getPhase2Capabilities() : null),
  syncV12VaultManifest: (manifest) => (typeof __v12SessionController !== "undefined" ? __v12SessionController.syncVaultManifest(manifest) : null),
  disposeV12Session: (reason) => (typeof __v12SessionController !== "undefined" ? __v12SessionController.dispose(reason) : null),
  // Phase 3 v12.0 AI Director APIs (Semantic Placement, LookDev Presets, Physical Camera Grammar, Modular Runner, Studio Linter)
  V12_COORDINATE_CONTRACT: typeof V12_COORDINATE_CONTRACT !== "undefined" ? V12_COORDINATE_CONTRACT : null,
  V12_LOOKDEV_PRESETS: typeof V12_LOOKDEV_PRESETS !== "undefined" ? V12_LOOKDEV_PRESETS : null,
  V12_OPTICAL_SENSOR_CONTRACT: typeof V12_OPTICAL_SENSOR_CONTRACT !== "undefined" ? V12_OPTICAL_SENSOR_CONTRACT : null,
  V12_CAMERA_SHOT_TYPES: typeof V12_CAMERA_SHOT_TYPES !== "undefined" ? V12_CAMERA_SHOT_TYPES : null,
  V12_TRANSITION_TYPES: typeof V12_TRANSITION_TYPES !== "undefined" ? V12_TRANSITION_TYPES : null,
  V12_SAFE_ZONE_PROFILES: typeof V12_SAFE_ZONE_PROFILES !== "undefined" ? V12_SAFE_ZONE_PROFILES : null,
  V12_LINT_CATEGORIES: typeof V12_LINT_CATEGORIES !== "undefined" ? V12_LINT_CATEGORIES : null,
  createV12PlaceNamespace: typeof createV12PlaceNamespace === "function" ? createV12PlaceNamespace : null,
  createV12LookDevPresetDirector: typeof createV12LookDevPresetDirector === "function" ? createV12LookDevPresetDirector : null,
  createV12CameraDirector: typeof createV12CameraDirector === "function" ? createV12CameraDirector : null,
  createV12ModularProjectRunner: typeof createV12ModularProjectRunner === "function" ? createV12ModularProjectRunner : null,
  validateV12ModularProject: typeof validateV12ModularProject === "function" ? validateV12ModularProject : null,
  resolveV12TimelineAtFrame: typeof resolveV12TimelineAtFrame === "function" ? resolveV12TimelineAtFrame : null,
  evaluateV12SceneTransitionPixels: typeof evaluateV12SceneTransitionPixels === "function" ? evaluateV12SceneTransitionPixels : null,
  validateAndApplyV12Overrides: typeof validateAndApplyV12Overrides === "function" ? validateAndApplyV12Overrides : null,
  createV12StudioLinter: typeof createV12StudioLinter === "function" ? createV12StudioLinter : null,
  v12ComputeWcagContrastRatio: typeof v12ComputeWcagContrastRatio === "function" ? v12ComputeWcagContrastRatio : null,
  runV12Lint: (opts) => (typeof __v12SessionController !== "undefined" ? __v12SessionController.runLint(opts) : null),
  revertV12LintFixes: (fixes) => (typeof __v12SessionController !== "undefined" ? __v12SessionController.revertLintFixes(fixes) : null),
  registerV12AudioLintProvider: (fn) => (typeof __v12SessionController !== "undefined" ? __v12SessionController.registerAudioLintProvider(fn) : null),
  // Phase 4 v12.0 Audio-First Director APIs (Word Timeline, Auto-Karaoke, Canonical Ducking, Honest Audio Lint Provider)
  V12_WORD_TIMESTAMPS_FORMAT: typeof V12_WORD_TIMESTAMPS_FORMAT !== "undefined" ? V12_WORD_TIMESTAMPS_FORMAT : null,
  V12_DUCKING_CURVE_FORMAT: typeof V12_DUCKING_CURVE_FORMAT !== "undefined" ? V12_DUCKING_CURVE_FORMAT : null,
  V12_DEFAULT_KARAOKE_STYLE: typeof V12_DEFAULT_KARAOKE_STYLE !== "undefined" ? V12_DEFAULT_KARAOKE_STYLE : null,
  v12NormalizeWordKey: typeof v12NormalizeWordKey === "function" ? v12NormalizeWordKey : null,
  validateV12WordTimestampsDocument: typeof validateV12WordTimestampsDocument === "function" ? validateV12WordTimestampsDocument : null,
  createV12DuckingCurveEvaluator: typeof createV12DuckingCurveEvaluator === "function" ? createV12DuckingCurveEvaluator : null,
  groupV12KaraokeLines: typeof groupV12KaraokeLines === "function" ? groupV12KaraokeLines : null,
  createV12AutoKaraokeSubtitles: typeof createV12AutoKaraokeSubtitles === "function" ? createV12AutoKaraokeSubtitles : null,
  createV12AudioDirectorRuntime: typeof createV12AudioDirectorRuntime === "function" ? createV12AudioDirectorRuntime : null,
  createV12Phase4AudioLintProvider: typeof createV12Phase4AudioLintProvider === "function" ? createV12Phase4AudioLintProvider : null,
  createV12StageInteractionRuntime: typeof createV12StageInteractionRuntime === "function" ? createV12StageInteractionRuntime : null,
  stageInteraction: typeof _v12GlobalStageInteraction !== "undefined" ? _v12GlobalStageInteraction : null,
  getV11ApiSurface() {
    const top = typeof makeV11TopLevelScController === "function" ? makeV11TopLevelScController() : {};
    return {
      version: StudioEngine.VERSION,
      contractVersion: StudioEngine.CONTRACT_VERSION,
      sc: top,
      ktype: typeof V115_KTYPE_NAMESPACE !== "undefined" ? V115_KTYPE_NAMESPACE : null,
      layout: typeof V115_LAYOUT_NAMESPACE !== "undefined" ? V115_LAYOUT_NAMESPACE : null,
      vec2d: typeof V115_VEC2D_NAMESPACE !== "undefined" ? V115_VEC2D_NAMESPACE : null,
      fx: typeof V115_OPTICAL_FX_EXTENSIONS !== "undefined" ? V115_OPTICAL_FX_EXTENSIONS : null
    };
  },

  async renderPreviewToCanvas(displayCanvas, message) {
    const t0 = typeof performance !== "undefined" ? performance.now() : Date.now();
    if (message && message.previewProfile && typeof setPreviewQualityProfile === "function") {
      setPreviewQualityProfile(message.previewProfile);
    }
    const { W, H, frame, fps, D, totalFrames } = validateMessage(message);
    await preloadFontsOnce();
    await preloadMediaAssets(message.mediaAssets);
    if (typeof prepareOnlineAssetsForJob === "function") {
      await prepareOnlineAssetsForJob(message.onlineAssetMap);
    }

    const mode = typeof detectOmniRuntimeMode === "function"
      ? detectOmniRuntimeMode(message.sourceBody, message.runtimeMode)
      : "studio-v6";
    const hasGetById = typeof document !== "undefined" && typeof document.getElementById === "function";
    const domStage = hasGetById ? document.getElementById("dom-stage") : null;
    const dCtx = displayCanvas.getContext("2d", { alpha: true, willReadFrequently: true });
    if (!dCtx) throw new Error("Canvas 2D context tidak tersedia.");

    // Phase 1 v12.0 Persistent Scene Graph Dispatch (schemaVersion === 120)
    // Legacy schemaVersion 1..115 remains strictly untouched below.
    if (Number(message && message.schemaVersion) === 120 && typeof __v12SessionController !== "undefined") {
      if (domStage && domStage.style) domStage.style.display = "none";
      if (displayCanvas.style) displayCanvas.style.display = "block";
      const v12Res = __v12SessionController.evaluateFrame(displayCanvas, dCtx, message, false);
      const overlayMode12 = message && message.overlayExportMode
        ? String(message.overlayExportMode).trim().toLowerCase()
        : "normal";
      const blank12 = v12Res.suspended
        ? { blankFrame: false, blankReason: null }
        : inspectCanvasBlankness(dCtx, W, H, overlayMode12);
      return Object.assign({}, v12Res, {
        blankFrame: blank12.blankFrame,
        blankReason: blank12.blankReason
      });
    }

    // DOM-based modes: remotion-native & html-sandbox
    if (mode === "remotion-native" || mode === "html-sandbox") {
      if (!domStage) throw new Error("DOM Stage (#dom-stage) tidak tersedia.");
      if (displayCanvas.style) displayCanvas.style.display = "none";
      if (domStage.style) domStage.style.display = "block";

      const { logicalW, logicalH } = typeof computeCanonicalLogicalDims === "function"
        ? computeCanonicalLogicalDims(W, H)
        : { logicalW: W, logicalH: H };

      if (mode === "remotion-native") {
        if (/\b(?:from\s+["']three["']|require\s*\(\s*["']three["']\s*\)|THREE\.)/.test(String(message.sourceBody || ""))) {
          ensureThreeLoaded();
        }
        if (typeof window === "undefined" || !window.RemotionOfflineEngine) {
          throw new Error("Offline Remotion Engine belum dimuat.");
        }
        window.RemotionOfflineEngine.renderFrameToDom(domStage, {
          ...message,
          W: logicalW,
          H: logicalH,
          frame,
          fps,
          totalFrames
        });
        if (typeof window !== "undefined" && typeof window.__REMOTION_AWAIT_DECODES__ === "function") {
          await window.__REMOTION_AWAIT_DECODES__(180);
        }
      } else {
        executeHtmlSandboxToDom(domStage, message, logicalW, logicalH, frame, fps);
      }

      // Scale #dom-stage proportionally inside #stage so preview fits the viewport cleanly
      const stageEl = hasGetById ? document.getElementById("stage") : null;
      if (stageEl) {
        const availW = Math.max(64, stageEl.clientWidth - 12);
        const availH = Math.max(64, stageEl.clientHeight - 12);
        const scale = Math.min(availW / logicalW, availH / logicalH);
        domStage.style.transformOrigin = "center center";
        domStage.style.transform = `scale(${scale.toFixed(4)})`;
      }

      const hasDomVisuals = domStage.children.length > 0 && (
        domStage.textContent.trim().length > 0 ||
        domStage.querySelector("iframe,div,svg,canvas,img,p,h1,h2,h3,span,section") !== null
      );
      const renderMs = (typeof performance !== "undefined" ? performance.now() : Date.now()) - t0;
      recordPreviewRenderTime(renderMs);
      return {
        frame,
        width: W,
        height: H,
        renderMs,
        runtimeMode: mode,
        isDomMode: true,
        fontsLoaded: __fontsLoaded,
        threeLoaded: __threeReady,
        uses3d: false,
        blankFrame: !hasDomVisuals,
        blankReason: hasDomVisuals ? null : "DOM Stage tidak memiliki elemen visual yang tampak.",
        softwareGpu: __gpuProfile.isSoftware
      };
    }

    // Canvas-based modes: hide #dom-stage and show <canvas id="preview">
    if (domStage) {
      if (typeof window !== "undefined" && window.RemotionOfflineEngine && __omniHtmlCache) {
        __omniHtmlCache.mounted = false;
      }
      domStage.style.display = "none";
    }
    displayCanvas.style.display = "block";

    const is3d = mode === "glsl-shader" || mode === "web-creative" || scriptUses3d(message.sourceBody);
    if (is3d) ensureThreeLoaded();
    const wasFirst3d = is3d && !__hasWarm3dStarted;
    if (is3d) __hasWarm3dStarted = true;

    if (mode === "glsl-shader") {
      executeGlslShaderOnCanvas(displayCanvas, dCtx, message, W, H, frame, fps, D, totalFrames);
    } else if (mode === "p5-native") {
      executeP5SketchOnCanvas(displayCanvas, dCtx, message, W, H, frame, fps, D, totalFrames);
    } else if (mode === "web-creative") {
      executeWebCreativeOnCanvas(displayCanvas, dCtx, message, W, H, frame, fps, D, totalFrames, false);
    } else {
      const body = compileUserBody(message.sourceBody);
      executeSingleSampleOn(displayCanvas, dCtx, body, message, W, H, frame, fps, D, totalFrames, false);
    }

    const overlayMode = message && message.overlayExportMode
      ? String(message.overlayExportMode).trim().toLowerCase()
      : "normal";
    const blankCheck = inspectCanvasBlankness(dCtx, W, H, overlayMode);

    const renderMs = (typeof performance !== "undefined" ? performance.now() : Date.now()) - t0;
    if (!wasFirst3d) {
      recordPreviewRenderTime(renderMs);
    }
    return {
      frame,
      width: W,
      height: H,
      renderMs,
      runtimeMode: mode,
      isDomMode: false,
      fontsLoaded: __fontsLoaded,
      threeLoaded: is3d ? __threeReady : false,
      uses3d: is3d,
      blankFrame: blankCheck.blankFrame,
      blankReason: blankCheck.blankReason,
      softwareGpu: __gpuProfile.isSoftware || shouldUseLightPreview(false)
    };
  },

  async renderExportFrame(message) {
    const myCancel = __renderCancelToken;
    const t0 = typeof performance !== "undefined" ? performance.now() : Date.now();
    const { W, H, frame, fps, D, totalFrames } = validateMessage(message);
    await preloadFontsOnce();
    await preloadMediaAssets(message.mediaAssets);
    if (typeof prepareOnlineAssetsForJob === "function") {
      await prepareOnlineAssetsForJob(message.onlineAssetMap);
    }

    const mode = typeof detectOmniRuntimeMode === "function"
      ? detectOmniRuntimeMode(message.sourceBody, message.runtimeMode)
      : "studio-v6";
    const { c: expCanvas, c2d: expCtx } = ensureExportCanvas(W, H);

    // Phase 1 v12.0 Persistent Scene Graph Export Dispatch (schemaVersion === 120)
    if (Number(message && message.schemaVersion) === 120 && typeof __v12SessionController !== "undefined") {
      if (myCancel !== __renderCancelToken) throw new Error("Render dibatalkan.");
      return __v12SessionController.evaluateFrame(expCanvas, expCtx, message, true);
    }

    // DOM-based export (remotion-native & html-sandbox):
    // 1. Flush DOM state at canonical 1080p logical dimensions (`logicalW` x `logicalH`) and seek TimeVirtualizer
    // 2. Rasterize cleanly into expCanvas (W x H) via sanitized SVG <foreignObject> / direct fallback
    if (mode === "remotion-native" || mode === "html-sandbox") {
      const hasGetById = typeof document !== "undefined" && typeof document.getElementById === "function";
      const domStage = hasGetById ? document.getElementById("dom-stage") : null;
      if (!domStage) throw new Error("DOM Stage (#dom-stage) tidak tersedia untuk ekspor.");
      const displayCanvas = hasGetById ? document.getElementById("preview") : null;
      if (displayCanvas && displayCanvas.style) displayCanvas.style.display = "none";
      if (domStage.style) domStage.style.display = "block";

      const { logicalW, logicalH } = typeof computeCanonicalLogicalDims === "function"
        ? computeCanonicalLogicalDims(W, H)
        : { logicalW: W, logicalH: H };

      if (mode === "remotion-native") {
        if (/\b(?:from\s+["']three["']|require\s*\(\s*["']three["']\s*\)|THREE\.)/.test(String(message.sourceBody || ""))) {
          ensureThreeLoaded();
        }
        window.RemotionOfflineEngine.renderFrameToDom(domStage, {
          ...message,
          W: logicalW,
          H: logicalH,
          frame,
          fps,
          totalFrames
        });
      } else {
        executeHtmlSandboxToDom(domStage, message, logicalW, logicalH, frame, fps);
      }

      const stageEl = typeof document !== "undefined" ? document.getElementById("stage") : null;
      if (stageEl) {
        const availW = Math.max(64, stageEl.clientWidth - 12);
        const availH = Math.max(64, stageEl.clientHeight - 12);
        const scale = Math.min(availW / logicalW, availH / logicalH);
        domStage.style.transformOrigin = "center center";
        domStage.style.transform = `scale(${scale.toFixed(4)})`;
      }

      await rasterizeDomStageToCanvas(domStage, expCanvas, expCtx, W, H, logicalW, logicalH);

      // Draw project-level Viral Subtitles if enabled
      const S = Math.min(W, H) / 1080;
      const t = frame / fps;
      const subs = message.subtitles;
      if (subs && subs.enabled && Array.isArray(subs.cues) && subs.cues.length > 0) {
        const baseUi = typeof enhanceProUi === "function" ? enhanceProUi(makeUiApi(S), W, H, S) : makeUiApi(S);
        drawViralCaptions(expCtx, W, H, S, t, baseUi, subs.cues, t, {
          preset: subs.preset || "pill_highlight",
          accent: subs.accentColor || "#FF3B5C",
          yRatio: subs.yRatio !== undefined ? subs.yRatio : 0.82
        });
      }

      const pixels = expCtx.getImageData(0, 0, W, H).data;
      const buffer = (pixels.byteOffset === 0 && pixels.byteLength === pixels.buffer.byteLength)
        ? pixels.buffer
        : pixels.buffer.slice(pixels.byteOffset, pixels.byteOffset + pixels.byteLength);
      const renderMs = (typeof performance !== "undefined" ? performance.now() : Date.now()) - t0;
      return {
        frame,
        token: message.token,
        width: W,
        height: H,
        buffer,
        renderMs,
        runtimeMode: mode,
        isDomMode: true
      };
    }

    const is3d = mode === "glsl-shader" || mode === "web-creative" || scriptUses3d(message.sourceBody);
    if (is3d) ensureThreeLoaded();

    const runCanvasSample = (subFrame) => {
      if (mode === "glsl-shader") {
        executeGlslShaderOnCanvas(expCanvas, expCtx, message, W, H, subFrame, fps, D, totalFrames);
      } else if (mode === "p5-native") {
        executeP5SketchOnCanvas(expCanvas, expCtx, message, W, H, subFrame, fps, D, totalFrames);
      } else if (mode === "web-creative") {
        executeWebCreativeOnCanvas(expCanvas, expCtx, message, W, H, subFrame, fps, D, totalFrames, true);
      } else {
        const body = compileUserBody(message.sourceBody);
        executeSingleSampleOn(expCanvas, expCtx, body, message, W, H, subFrame, fps, D, totalFrames, true);
      }
    };

    const mbSamples = (message.motionBlurSamples === 4 ? 4 : message.motionBlurSamples === 2 ? 2 : 1);

    if (mbSamples > 1 && frame > 0) {
      const byteLen = W * H * 4;
      if (!__accumBuf || __accumSize !== byteLen) {
        __accumBuf = new Float32Array(byteLen);
        __accumSize = byteLen;
      } else {
        __accumBuf.fill(0);
      }
      const shutterSpan = 0.5;
      for (let s = 0; s < mbSamples; s++) {
        if (myCancel !== __renderCancelToken) throw new Error("Render dibatalkan.");
        const subFrame = Math.max(0, frame - (s / mbSamples) * shutterSpan);
        runCanvasSample(subFrame);
        const px = expCtx.getImageData(0, 0, W, H).data;
        for (let i = 0; i < byteLen; i++) __accumBuf[i] += px[i];
      }
      const out = new Uint8ClampedArray(byteLen);
      const inv = 1 / mbSamples;
      for (let i = 0; i < byteLen; i++) out[i] = Math.round(__accumBuf[i] * inv);
      const renderMs = (typeof performance !== "undefined" ? performance.now() : Date.now()) - t0;
      return { frame, token: message.token, width: W, height: H, buffer: out.buffer, renderMs, runtimeMode: mode };
    }

    runCanvasSample(frame);
    const pixels = expCtx.getImageData(0, 0, W, H).data;
    const buffer = (pixels.byteOffset === 0 && pixels.byteLength === pixels.buffer.byteLength)
      ? pixels.buffer
      : pixels.buffer.slice(pixels.byteOffset, pixels.byteOffset + pixels.byteLength);
    const renderMs = (typeof performance !== "undefined" ? performance.now() : Date.now()) - t0;
    return { frame, token: message.token, width: W, height: H, buffer, renderMs, runtimeMode: mode };
  }
};

if (typeof window !== "undefined") {
  window.StudioEngine = StudioEngine;
  if (!window.studio && typeof createBaselineStudioGlobal === "function") {
    window.studio = createBaselineStudioGlobal();
  }
}
if (typeof globalThis !== "undefined") {
  globalThis.StudioEngine = StudioEngine;
  if (!globalThis.studio && typeof createBaselineStudioGlobal === "function") {
    globalThis.studio = createBaselineStudioGlobal();
  }
}


