/*
 * CodeToVideoStudio — Deterministic Expression-Free Lottie 2D Canvas Renderer
 * Preserved offline module bundled with three-loaders.min.js.
 * Security: Never executes Lottie expressions (zero eval / Function).
 */
(function (global) {
  'use strict';

  function clamp01(v) {
    return Math.max(0, Math.min(1, Number(v) || 0));
  }

  function lerpValue(a, b, u) {
    if (typeof a === 'number' && typeof b === 'number') {
      return a + (b - a) * u;
    }
    if (Array.isArray(a) && Array.isArray(b)) {
      var len = Math.min(a.length, b.length);
      var out = new Array(len);
      for (var i = 0; i < len; i++) {
        out[i] = (Number(a[i]) || 0) + ((Number(b[i]) || 0) - (Number(a[i]) || 0)) * u;
      }
      return out;
    }
    return a !== undefined ? a : b;
  }

  function evalLottieProp(prop, frameNum, defaultVal) {
    if (!prop || typeof prop !== 'object') return defaultVal;
    var k = prop.k;
    if (k === undefined || k === null) return defaultVal;
    if (!prop.a || !Array.isArray(k) || k.length === 0 || typeof k[0] === 'number') {
      return k;
    }
    if (typeof k[0] !== 'object' || k[0].t === undefined) {
      return k;
    }
    if (frameNum <= Number(k[0].t || 0)) {
      return k[0].s !== undefined ? k[0].s : defaultVal;
    }
    for (var i = 0; i < k.length - 1; i++) {
      var kf0 = k[i];
      var kf1 = k[i + 1];
      var t0 = Number(kf0.t || 0);
      var t1 = Number(kf1.t !== undefined ? kf1.t : t0 + 1);
      if (frameNum >= t0 && frameNum <= t1) {
        var sVal = kf0.s !== undefined ? kf0.s : defaultVal;
        var eVal = kf0.e !== undefined ? kf0.e : (kf1.s !== undefined ? kf1.s : sVal);
        if (kf0.h === 1 || t1 <= t0) return sVal;
        var u = clamp01((frameNum - t0) / (t1 - t0));
        return lerpValue(sVal, eVal, u);
      }
    }
    var last = k[k.length - 1];
    return (last && (last.s !== undefined ? last.s : last.e)) || defaultVal;
  }

  function lottieColorToRgba(colArr, opacity100) {
    var c = Array.isArray(colArr) ? colArr : [1, 1, 1, 1];
    var scale = (c[0] > 1 || c[1] > 1 || c[2] > 1) ? 1 : 255;
    var r = Math.round(clamp01((Number(c[0]) || 0) * (scale === 255 ? 1 : 1 / 255)) * 255);
    var g = Math.round(clamp01((Number(c[1]) || 0) * (scale === 255 ? 1 : 1 / 255)) * 255);
    var b = Math.round(clamp01((Number(c[2]) || 0) * (scale === 255 ? 1 : 1 / 255)) * 255);
    var a = clamp01((Number(opacity100 !== undefined ? opacity100 : 100) / 100));
    return 'rgba(' + r + ',' + g + ',' + b + ',' + a.toFixed(3) + ')';
  }

  function applyLottieTransform(ctx, ks, frameNum) {
    if (!ks) return 1.0;
    var p = evalLottieProp(ks.p, frameNum, [0, 0, 0]);
    var a = evalLottieProp(ks.a, frameNum, [0, 0, 0]);
    var s = evalLottieProp(ks.s, frameNum, [100, 100, 100]);
    var r = evalLottieProp(ks.r, frameNum, 0);
    var o = evalLottieProp(ks.o, frameNum, 100);

    var px = Array.isArray(p) ? Number(p[0] || 0) : 0;
    var py = Array.isArray(p) ? Number(p[1] || 0) : 0;
    var ax = Array.isArray(a) ? Number(a[0] || 0) : 0;
    var ay = Array.isArray(a) ? Number(a[1] || 0) : 0;
    var sx = (Array.isArray(s) ? Number(s[0] !== undefined ? s[0] : 100) : 100) / 100;
    var sy = (Array.isArray(s) ? Number(s[1] !== undefined ? s[1] : 100) : 100) / 100;
    var rotDeg = Array.isArray(r) ? Number(r[0] || 0) : Number(r || 0);
    var opVal = Array.isArray(o) ? Number(o[0] !== undefined ? o[0] : 100) : Number(o !== undefined ? o : 100);

    ctx.translate(px, py);
    if (rotDeg) ctx.rotate((rotDeg * Math.PI) / 180);
    if (sx !== 1 || sy !== 1) ctx.scale(sx, sy);
    if (ax || ay) ctx.translate(-ax, -ay);
    return clamp01(opVal / 100);
  }

  function traceLottieShapeGeometry(ctx, item, frameNum) {
    var ty = item.ty;
    if (ty === 'rc') {
      var sz = evalLottieProp(item.s, frameNum, [100, 100]);
      var pos = evalLottieProp(item.p, frameNum, [0, 0]);
      var rad = evalLottieProp(item.r, frameNum, 0);
      var rw = Number(sz[0] || 0);
      var rh = Number(sz[1] || 0);
      var rx = Number(pos[0] || 0) - rw * 0.5;
      var ry = Number(pos[1] || 0) - rh * 0.5;
      var rr = Math.min(rw * 0.5, rh * 0.5, Math.max(0, Number(Array.isArray(rad) ? rad[0] : rad) || 0));
      if (rr > 0 && typeof ctx.roundRect === 'function') {
        ctx.roundRect(rx, ry, rw, rh, rr);
      } else {
        ctx.rect(rx, ry, rw, rh);
      }
    } else if (ty === 'el') {
      var esz = evalLottieProp(item.s, frameNum, [100, 100]);
      var epos = evalLottieProp(item.p, frameNum, [0, 0]);
      var erx = Math.max(0.1, Number(esz[0] || 0) * 0.5);
      var ery = Math.max(0.1, Number(esz[1] || 0) * 0.5);
      ctx.ellipse(Number(epos[0] || 0), Number(epos[1] || 0), erx, ery, 0, 0, Math.PI * 2);
    } else if (ty === 'sr') {
      var pts = Math.max(3, Math.round(Number(evalLottieProp(item.pt, frameNum, 5)) || 5));
      var spos = evalLottieProp(item.p, frameNum, [0, 0]);
      var srot = ((Number(evalLottieProp(item.r, frameNum, 0)) || 0) - 90) * (Math.PI / 180);
      var outerR = Number(evalLottieProp(item.or, frameNum, 50)) || 50;
      var innerR = Number(evalLottieProp(item.ir, frameNum, outerR * 0.5)) || (outerR * 0.5);
      var isPolygon = item.sy === 2;
      var totalSteps = isPolygon ? pts : pts * 2;
      for (var i = 0; i < totalSteps; i++) {
        var r = (!isPolygon && i % 2 === 1) ? innerR : outerR;
        var ang = srot + (i * Math.PI * 2) / totalSteps;
        var vx = Number(spos[0] || 0) + Math.cos(ang) * r;
        var vy = Number(spos[1] || 0) + Math.sin(ang) * r;
        if (i === 0) ctx.moveTo(vx, vy);
        else ctx.lineTo(vx, vy);
      }
      ctx.closePath();
    } else if (ty === 'sh') {
      var ks = item.ks;
      var pathObj = evalLottieProp(ks, frameNum, null);
      if (Array.isArray(pathObj) && pathObj[0] && pathObj[0].v) {
        pathObj = pathObj[0];
      }
      if (pathObj && Array.isArray(pathObj.v) && pathObj.v.length > 0) {
        var v = pathObj.v;
        var inTan = pathObj.i || [];
        var outTan = pathObj.o || [];
        ctx.moveTo(v[0][0], v[0][1]);
        for (var j = 0; j < v.length - 1; j++) {
          var p0 = v[j];
          var p1 = v[j + 1];
          var o0 = outTan[j] || [0, 0];
          var i1 = inTan[j + 1] || [0, 0];
          ctx.bezierCurveTo(
            p0[0] + o0[0], p0[1] + o0[1],
            p1[0] + i1[0], p1[1] + i1[1],
            p1[0], p1[1]
          );
        }
        if (pathObj.c) {
          var pLast = v[v.length - 1];
          var pFirst = v[0];
          var oLast = outTan[v.length - 1] || [0, 0];
          var iFirst = inTan[0] || [0, 0];
          ctx.bezierCurveTo(
            pLast[0] + oLast[0], pLast[1] + oLast[1],
            pFirst[0] + iFirst[0], pFirst[1] + iFirst[1],
            pFirst[0], pFirst[1]
          );
          ctx.closePath();
        }
      }
    }
  }

  function renderLottieShapeItems(ctx, items, frameNum, parentAlpha) {
    if (!Array.isArray(items) || items.length === 0) return;

    var trItem = null;
    var geomItems = [];
    var paintItems = [];

    for (var i = 0; i < items.length; i++) {
      var it = items[i];
      if (!it || it.hd) continue;
      if (it.ty === 'tr') trItem = it;
      else if (it.ty === 'gr') {
        ctx.save();
        renderLottieShapeItems(ctx, it.it || [], frameNum, parentAlpha);
        ctx.restore();
      } else if (it.ty === 'rc' || it.ty === 'el' || it.ty === 'sr' || it.ty === 'sh') {
        geomItems.push(it);
      } else if (it.ty === 'fl' || it.ty === 'st' || it.ty === 'gf') {
        paintItems.push(it);
      }
    }

    ctx.save();
    var groupAlpha = parentAlpha;
    if (trItem) {
      groupAlpha *= applyLottieTransform(ctx, trItem, frameNum);
    }

    if (geomItems.length > 0 && paintItems.length > 0 && groupAlpha > 0.001) {
      ctx.beginPath();
      for (var g = 0; g < geomItems.length; g++) {
        traceLottieShapeGeometry(ctx, geomItems[g], frameNum);
      }
      for (var p = paintItems.length - 1; p >= 0; p--) {
        var paint = paintItems[p];
        var pOp = evalLottieProp(paint.o, frameNum, 100);
        var effectiveOp = (Array.isArray(pOp) ? Number(pOp[0]) : Number(pOp)) * groupAlpha;
        if (paint.ty === 'fl') {
          var fCol = evalLottieProp(paint.c, frameNum, [1, 1, 1, 1]);
          ctx.fillStyle = lottieColorToRgba(fCol, effectiveOp);
          ctx.fill();
        } else if (paint.ty === 'gf') {
          ctx.fillStyle = 'rgba(56, 189, 248, ' + clamp01(effectiveOp / 100).toFixed(3) + ')';
          ctx.fill();
        } else if (paint.ty === 'st') {
          var sCol = evalLottieProp(paint.c, frameNum, [1, 1, 1, 1]);
          var sWidth = evalLottieProp(paint.w, frameNum, 2);
          ctx.strokeStyle = lottieColorToRgba(sCol, effectiveOp);
          ctx.lineWidth = Math.max(0.5, Number(Array.isArray(sWidth) ? sWidth[0] : sWidth) || 2);
          ctx.lineCap = 'round';
          ctx.lineJoin = 'round';
          ctx.stroke();
        }
      }
    }
    ctx.restore();
  }

  function renderLottieToCanvas(ctx, lottieData, progress, x, y, w, h, opts) {
    if (!ctx || !lottieData || typeof lottieData !== 'object') return false;
    var ip = Number(lottieData.ip || 0);
    var op = Number(lottieData.op !== undefined ? lottieData.op : 60);
    var lw = Math.max(1, Number(lottieData.w || 512));
    var lh = Math.max(1, Number(lottieData.h || 512));
    var u = clamp01(progress);
    var frameNum = ip + u * Math.max(1, op - ip);

    var layers = Array.isArray(lottieData.layers) ? lottieData.layers : [];
    if (layers.length === 0) return false;

    ctx.save();
    ctx.beginPath();
    ctx.rect(x, y, w, h);
    ctx.clip();

    var scale = Math.min(w / lw, h / lh);
    var offsetX = x + (w - lw * scale) * 0.5;
    var offsetY = y + (h - lh * scale) * 0.5;
    ctx.translate(offsetX, offsetY);
    ctx.scale(scale, scale);

    for (var i = layers.length - 1; i >= 0; i--) {
      var layer = layers[i];
      if (!layer || layer.hd) continue;
      var lIp = layer.ip !== undefined ? Number(layer.ip) : ip;
      var lOp = layer.op !== undefined ? Number(layer.op) : op;
      if (frameNum < lIp || frameNum > lOp) continue;

      ctx.save();
      var layerAlpha = applyLottieTransform(ctx, layer.ks, frameNum);
      if (layerAlpha > 0.001) {
        if (layer.ty === 1 && layer.sc) {
          ctx.globalAlpha *= layerAlpha;
          ctx.fillStyle = String(layer.sc);
          ctx.fillRect(0, 0, Number(layer.sw || lw), Number(layer.sh || lh));
        } else if (layer.ty === 4 && Array.isArray(layer.shapes)) {
          renderLottieShapeItems(ctx, layer.shapes, frameNum, layerAlpha);
        }
      }
      ctx.restore();
    }

    ctx.restore();
    return true;
  }

  global.StudioLottiePlayer = Object.freeze({
    renderToCanvas: renderLottieToCanvas
  });
})(typeof window !== 'undefined' ? window : globalThis);
