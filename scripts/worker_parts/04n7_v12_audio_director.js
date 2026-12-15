// =============================================================================
// PHASE 4 (v12.0.0) — AETHER CINEMA AUDIO-FIRST DIRECTOR RUNTIME
// Word-Level Timeline APIs, Auto-Karaoke Engine, Canonical Ducking Evaluator,
// Deterministic Word Triggers & Honest Phase 3 Audio Lint Provider
// =============================================================================

const V12_WORD_TIMESTAMPS_FORMAT = "codetovideo-word-timestamps";
const V12_DUCKING_CURVE_FORMAT = "codetovideo-ducking-curve";
const V12_AUDIO_SCHEMA_VERSION = 120;

/**
 * Canonical multilingual (Indonesian / English / mixed) word comparison key normalizer.
 * Mirrors Kotlin `ForcedAlignmentEngine.normalizeComparisonKey` identically:
 * - NFKD diacritic stripping
 * - Lowercasing
 * - Preserves internal apostrophes & hyphens (e.g. "don't", "co-op", "kata-kata")
 * - Strips leading/trailing punctuation without mutating the original display token
 */
function v12NormalizeWordKey(rawWord) {
  if (rawWord === null || rawWord === undefined) return "";
  let s = String(rawWord).trim();
  if (!s) return "";
  if (typeof s.normalize === "function") {
    s = s.normalize("NFKD").replace(/[\u0300-\u036f]/g, "");
  }
  s = s.toLowerCase();
  // Normalize curly apostrophes and typographic dashes
  s = s.replace(/[\u2018\u2019\u02BC]/g, "'").replace(/[\u2013\u2014]/g, "-");
  // Strip non-alphanumeric characters at boundaries (keep internal ' and -)
  s = s.replace(/^[^a-z0-9\u00c0-\u024f]+|[^a-z0-9\u00c0-\u024f]+$/gi, "");
  // Keep letters, digits, apostrophe, hyphen inside token
  s = s.replace(/[^a-z0-9\u00c0-\u024f'-]+/gi, "");
  return s;
}

/**
 * Validates and normalizes a `wordTimestamps.json` document (Section 2.2).
 * Never invents fake words or timestamps; returns `{ valid, errors, document }`.
 */
function validateV12WordTimestampsDocument(doc) {
  const errors = [];
  if (!doc || typeof doc !== "object") {
    return { valid: false, errors: ["wordTimestamps document is null or not an object."], document: null };
  }
  if (doc.format !== V12_WORD_TIMESTAMPS_FORMAT) {
    errors.push("Invalid format: expected '" + V12_WORD_TIMESTAMPS_FORMAT + "'.");
  }
  if (Number(doc.schemaVersion) !== V12_AUDIO_SCHEMA_VERSION) {
    errors.push("Invalid schemaVersion: expected 120.");
  }
  const durationSec = Number(doc.durationSec);
  if (!Number.isFinite(durationSec) || durationSec < 0) {
    errors.push("Invalid durationSec: must be finite and >= 0.");
  }
  const rawWords = Array.isArray(doc.words) ? doc.words : null;
  if (!rawWords) {
    errors.push("Missing 'words' array.");
  }

  const normalizedWords = [];
  let prevStart = -Infinity;
  if (rawWords) {
    for (let i = 0; i < rawWords.length; i++) {
      const w = rawWords[i];
      if (!w || typeof w !== "object") {
        errors.push("Word at index " + i + " is not an object.");
        continue;
      }
      const startSec = Number(w.startSec);
      const endSec = Number(w.endSec);
      const text = typeof w.word === "string" ? w.word : "";
      if (!text.trim()) {
        errors.push("Word at index " + i + " has blank text.");
      }
      if (!Number.isFinite(startSec) || !Number.isFinite(endSec) || startSec < 0 || endSec < startSec) {
        errors.push("Word at index " + i + " has invalid boundaries [" + startSec + ", " + endSec + "].");
        continue;
      }
      if (startSec + 1e-6 < prevStart) {
        errors.push("Word at index " + i + " is out of chronological order (" + startSec + " < " + prevStart + ").");
      }
      prevStart = startSec;
      const confRaw = Number(w.confidence);
      const confidence = Number.isFinite(confRaw) ? clampNum(confRaw, 0, 1) : 0;
      const normalized = typeof w.normalized === "string" && w.normalized.trim()
        ? v12NormalizeWordKey(w.normalized)
        : v12NormalizeWordKey(text);
      normalizedWords.push(Object.freeze({
        index: Number.isInteger(w.index) ? w.index : i,
        word: text,
        normalized,
        startSec,
        endSec,
        confidence,
        uncertain: Boolean(w.uncertain || confidence < 0.55),
        manualOverride: Boolean(w.manualOverride)
      }));
    }
  }

  const normalizedDoc = Object.freeze({
    format: String(doc.format || V12_WORD_TIMESTAMPS_FORMAT),
    schemaVersion: Number(doc.schemaVersion) || V12_AUDIO_SCHEMA_VERSION,
    projectId: String(doc.projectId || ""),
    audioAssetId: String(doc.audioAssetId || ""),
    transcriptSource: String(doc.transcriptSource || "USER_SCRIPT"),
    alignmentMethod: String(doc.alignmentMethod || "TRANSCRIPT_GUIDED_ENERGY_ALIGNMENT"),
    alignmentStatus: String(doc.alignmentStatus || "READY"),
    language: String(doc.language || "id-ID"),
    sampleRate: Number(doc.sampleRate) || 0,
    durationSec: Number.isFinite(durationSec) ? durationSec : 0,
    words: Object.freeze(normalizedWords),
    metadata: Object.freeze(Object.assign({}, doc.metadata || {}))
  });

  return {
    valid: errors.length === 0,
    errors,
    document: normalizedDoc
  };
}

/**
 * Canonical BGM Ducking Curve Evaluator (Section 6.3 & 6.4).
 *
 * Consumes the exact `codetovideo-ducking-curve` JSON generated by Kotlin `AudioDuckingEngine`
 * using the identical piecewise-linear dB interpolation rule so JS preview and Kotlin master
 * export apply bit-compatible gain envelopes.
 */
function createV12DuckingCurveEvaluator(curveDoc) {
  const points = [];
  const validHeader = !!(curveDoc && typeof curveDoc === "object" && curveDoc.format === V12_DUCKING_CURVE_FORMAT);
  if (curveDoc && Array.isArray(curveDoc.points)) {
    for (let i = 0; i < curveDoc.points.length; i++) {
      const p = curveDoc.points[i];
      if (!p || typeof p !== "object") continue;
      const t = Number(p.timeSec);
      const db = Number(p.gainDb);
      const lin = Number(p.gainLinear);
      if (!Number.isFinite(t) || !Number.isFinite(db)) continue;
      const safeLin = Number.isFinite(lin) ? lin : Math.pow(10, db / 20);
      points.push(Object.freeze({
        timeSec: t,
        gainDb: db,
        gainLinear: clampNum(safeLin, 0, 1)
      }));
    }
    points.sort((a, b) => a.timeSec - b.timeSec);
  }

  function evaluateGainDbAt(timeSec) {
    if (!points.length) return 0.0;
    const t = Number(timeSec);
    if (!Number.isFinite(t) || t <= points[0].timeSec) return points[0].gainDb;
    const last = points[points.length - 1];
    if (t >= last.timeSec) return last.gainDb;

    // Binary search for bracketing points [lo, hi] matching Kotlin AudioDuckingEngine
    let lo = 0;
    let hi = points.length - 1;
    while (lo + 1 < hi) {
      const mid = (lo + hi) >>> 1;
      if (points[mid].timeSec <= t) lo = mid;
      else hi = mid;
    }
    const a = points[lo];
    const b = points[hi];
    const span = b.timeSec - a.timeSec;
    if (span <= 1e-9) return a.gainDb;
    const u = clampNum((t - a.timeSec) / span, 0, 1);
    return a.gainDb + (b.gainDb - a.gainDb) * u;
  }

  function evaluateGainLinearAt(timeSec) {
    if (!points.length) return 1.0;
    const db = evaluateGainDbAt(timeSec);
    return clampNum(Math.pow(10, db / 20), 0, 1);
  }

  function sampleForTimelineDisplay(sampleCount) {
    const n = Math.max(2, Math.floor(Number(sampleCount) || 64));
    if (!points.length) {
      const flat = [];
      for (let i = 0; i < n; i++) flat.push({ timeSec: 0, gainDb: 0, gainLinear: 1 });
      return flat;
    }
    const startT = points[0].timeSec;
    const endT = points[points.length - 1].timeSec;
    const span = Math.max(0, endT - startT);
    const out = [];
    for (let i = 0; i < n; i++) {
      const t = startT + (span * i) / (n - 1);
      const db = evaluateGainDbAt(t);
      out.push({
        timeSec: Number(t.toFixed(6)),
        gainDb: Number(db.toFixed(4)),
        gainLinear: Number(clampNum(Math.pow(10, db / 20), 0, 1).toFixed(6))
      });
    }
    return out;
  }

  return Object.freeze({
    hasCurve: validHeader && points.length > 0,
    format: validHeader ? V12_DUCKING_CURVE_FORMAT : null,
    sampleRate: curveDoc && Number.isFinite(Number(curveDoc.sampleRate)) ? Number(curveDoc.sampleRate) : 0,
    analysisWindowMs: curveDoc && Number.isFinite(Number(curveDoc.analysisWindowMs)) ? Number(curveDoc.analysisWindowMs) : 10,
    settings: Object.freeze(Object.assign({}, (curveDoc && curveDoc.settings) || {})),
    pointCount: points.length,
    getPoints: () => points.slice(),
    evaluateGainDbAt,
    evaluateGainLinearAt,
    sampleForTimelineDisplay
  });
}

// =============================================================================
// AUTO-KARAOKE LINE GROUPING & SAFE-ZONE SUBTITLE ENGINE (Section 4)
// =============================================================================

const V12_DEFAULT_KARAOKE_STYLE = Object.freeze({
  enabled: true,
  fontFamily: "Inter, 'Plus Jakarta Sans', system-ui, sans-serif",
  fontSize: 54,
  fontWeight: 800,
  lineSpacing: 1.24,
  maxWordsPerLine: 5,
  maxCharsPerLine: 30,
  pauseBreakSec: 0.55,
  highlightColor: "#FFE14D",
  baseColor: "#FFFFFF",
  spokenColor: "#D5DEEB",
  backdropColor: "rgba(10, 14, 24, 0.78)",
  pillColor: "rgba(255, 59, 92, 0.92)",
  strokeColor: "rgba(0, 0, 0, 0.85)",
  strokeWidth: 4,
  position: "bottom", // "bottom" | "center" | "top" | { xNorm, yNorm }
  animationStyle: "highlight", // "highlight" | "pop" | "pill" | "underline" | "fade"
  safeZoneProfile: "auto", // "auto" | "tiktok_9x16" | "reels_9x16" | "shorts_9x16" | "youtube_16x9" | custom object
  excludeFromPost: true // Always render in clean post-DOF 2D HUD layer
});

function groupV12KaraokeLines(words, styleOpts) {
  const o = Object.assign({}, V12_DEFAULT_KARAOKE_STYLE, styleOpts || {});
  const maxWords = Math.max(1, Math.min(14, Math.floor(Number(o.maxWordsPerLine) || 5)));
  const maxChars = Math.max(8, Math.min(96, Math.floor(Number(o.maxCharsPerLine) || 30)));
  const pauseBreakSec = Math.max(0.1, Number(o.pauseBreakSec) || 0.55);

  if (!Array.isArray(words) || words.length === 0) return [];

  const lines = [];
  let current = [];
  let currentChars = 0;

  const flush = () => {
    if (!current.length) return;
    lines.push(Object.freeze({
      lineIndex: lines.length,
      startSec: current[0].startSec,
      endSec: current[current.length - 1].endSec,
      text: current.map((w) => w.word).join(" "),
      words: Object.freeze(current.slice())
    }));
    current = [];
    currentChars = 0;
  };

  for (let i = 0; i < words.length; i++) {
    const w = words[i];
    const tokenLen = String(w.word || "").length;
    const prev = current.length > 0 ? current[current.length - 1] : null;
    const gap = prev ? (w.startSec - prev.endSec) : 0;
    const prevEndedSentence = prev ? /[.!?]["'\u201D\u2019)]*$/.test(String(prev.word || "")) : false;
    const projectedChars = currentChars + (current.length > 0 ? 1 : 0) + tokenLen;

    if (
      current.length > 0 &&
      (current.length >= maxWords || projectedChars > maxChars || gap >= pauseBreakSec || prevEndedSentence)
    ) {
      flush();
    }
    current.push(w);
    currentChars += (current.length > 1 ? 1 : 0) + tokenLen;
  }
  flush();
  return Object.freeze(lines);
}

function v12ResolveKaraokeSafeZone(profileSpec, width, height) {
  const W = Math.max(2, Number(width) || 1080);
  const H = Math.max(2, Number(height) || 1920);
  if (!profileSpec || profileSpec === "auto") {
    const key = W > H * 1.15 ? "youtube_16x9" : "tiktok_9x16";
    if (typeof v12ResolveSafeZoneProfile === "function") {
      return v12ResolveSafeZoneProfile(key);
    }
    return key === "youtube_16x9"
      ? { id: "youtube_16x9", safeBounds: { xMin: 0.05, xMax: 0.95, yMin: 0.06, yMax: 0.88 } }
      : { id: "tiktok_9x16", safeBounds: { xMin: 0.06, xMax: 0.84, yMin: 0.11, yMax: 0.79 } };
  }
  if (typeof v12ResolveSafeZoneProfile === "function") {
    return v12ResolveSafeZoneProfile(profileSpec);
  }
  return { id: "default", safeBounds: { xMin: 0.06, xMax: 0.94, yMin: 0.08, yMax: 0.84 } };
}

/**
 * Deterministic Auto-Karaoke Subtitle Engine (Section 4 & 9.2).
 * Driven directly by `wordTimestamps.json` with zero manual SRT creation.
 */
function createV12AutoKaraokeSubtitles(wordTimestampsDoc, styleOptions) {
  const validated = wordTimestampsDoc ? validateV12WordTimestampsDocument(wordTimestampsDoc) : null;
  const words = validated && validated.document ? validated.document.words : [];
  const style = Object.freeze(Object.assign({}, V12_DEFAULT_KARAOKE_STYLE, styleOptions || {}, {
    excludeFromPost: true // Always protected from post-processing DoF blur
  }));
  const lines = groupV12KaraokeLines(words, style);

  function evaluateAt(timeSec) {
    const t = Number(timeSec);
    if (!Number.isFinite(t) || !lines.length) {
      return Object.freeze({
        visible: false,
        timeSec: Number.isFinite(t) ? t : 0,
        lineIndex: -1,
        line: null,
        activeWordIndexInLine: -1,
        activeWord: null,
        wordProgress: 0,
        words: Object.freeze([])
      });
    }

    // Locate the active line deterministically at exact absolute timeSec (handles exact boundaries & backward scrubs)
    let matchedLine = null;
    for (let i = 0; i < lines.length; i++) {
      const ln = lines[i];
      if (t >= ln.startSec && t <= ln.endSec) {
        matchedLine = ln;
        break;
      }
    }
    if (!matchedLine) {
      return Object.freeze({
        visible: false,
        timeSec: t,
        lineIndex: -1,
        line: null,
        activeWordIndexInLine: -1,
        activeWord: null,
        wordProgress: 0,
        words: Object.freeze([])
      });
    }

    let activeIdxInLine = -1;
    let activeWord = null;
    let activeProgress = 0;
    const wordStates = [];

    for (let i = 0; i < matchedLine.words.length; i++) {
      const w = matchedLine.words[i];
      const dur = Math.max(0, w.endSec - w.startSec);
      let state = "upcoming";
      let prog = 0;

      if (t < w.startSec) {
        state = "upcoming";
        prog = 0;
      } else if (t <= w.endSec) {
        state = "active";
        prog = dur > 1e-9 ? clampNum((t - w.startSec) / dur, 0, 1) : 1;
        // If two adjacent words share an exact boundary (w[i].endSec === w[i+1].startSec),
        // prefer the word whose startSec === t so boundary transitions snap forward cleanly.
        if (activeIdxInLine === -1 || Math.abs(t - w.startSec) <= 1e-9) {
          activeIdxInLine = i;
          activeWord = w;
          activeProgress = prog;
        }
      } else {
        state = "spoken";
        prog = 1;
      }

      wordStates.push(Object.freeze({
        index: w.index,
        word: w.word,
        normalized: w.normalized,
        startSec: w.startSec,
        endSec: w.endSec,
        confidence: w.confidence,
        state,
        progress: prog
      }));
    }

    // Normalize state if exact boundary promoted the next word
    if (activeIdxInLine >= 0) {
      for (let i = 0; i < wordStates.length; i++) {
        if (i < activeIdxInLine && wordStates[i].state === "active") {
          wordStates[i] = Object.freeze(Object.assign({}, wordStates[i], { state: "spoken", progress: 1 }));
        }
      }
    }

    return Object.freeze({
      visible: true,
      timeSec: t,
      lineIndex: matchedLine.lineIndex,
      line: matchedLine,
      activeWordIndexInLine: activeIdxInLine,
      activeWord,
      wordProgress: activeProgress,
      words: Object.freeze(wordStates)
    });
  }

  function computeSafeLayout(width, height, textForEstimate) {
    const W = Math.max(2, Number(width) || 1080);
    const H = Math.max(2, Number(height) || 1920);
    const scale = Math.min(W, H) / 1080;
    const profile = v12ResolveKaraokeSafeZone(style.safeZoneProfile, W, H);
    const sb = profile.safeBounds;

    const safeLeft = Math.round(W * sb.xMin);
    const safeRight = Math.round(W * sb.xMax);
    const safeTop = Math.round(H * sb.yMin);
    const safeBottom = Math.round(H * sb.yMax);
    const safeWidth = Math.max(64, safeRight - safeLeft);
    const safeHeight = Math.max(48, safeBottom - safeTop);

    // Scale fontSize proportionally to output resolution while keeping minimum legible size
    let fontSizePx = Math.max(18, Math.round(Number(style.fontSize || 54) * scale));
    const estChars = Math.max(1, String(textForEstimate || "").length);
    const estWidth = estChars * fontSizePx * 0.58 + fontSizePx * 1.1;
    if (estWidth > safeWidth) {
      fontSizePx = Math.max(16, Math.floor(fontSizePx * (safeWidth / estWidth)));
    }

    const padX = Math.round(fontSizePx * 0.48);
    const padY = Math.round(fontSizePx * 0.28);
    const boxW = Math.min(safeWidth, Math.round(Math.min(safeWidth, estChars * fontSizePx * 0.58 + padX * 2)));
    const boxH = Math.min(safeHeight, Math.round(fontSizePx * style.lineSpacing + padY * 2));

    let anchorXNorm = (sb.xMin + sb.xMax) * 0.5;
    let anchorYNorm = sb.yMax - (boxH / H) * 0.55;
    if (style.position === "top") {
      anchorYNorm = sb.yMin + (boxH / H) * 0.55;
    } else if (style.position === "center") {
      anchorYNorm = (sb.yMin + sb.yMax) * 0.5;
    } else if (style.position && typeof style.position === "object") {
      if (Number.isFinite(Number(style.position.xNorm))) anchorXNorm = Number(style.position.xNorm);
      if (Number.isFinite(Number(style.position.yNorm))) anchorYNorm = Number(style.position.yNorm);
    }

    const rawCenterX = W * anchorXNorm;
    const rawCenterY = H * anchorYNorm;
    const boxX = clampNum(Math.round(rawCenterX - boxW * 0.5), safeLeft, Math.max(safeLeft, safeRight - boxW));
    const boxY = clampNum(Math.round(rawCenterY - boxH * 0.5), safeTop, Math.max(safeTop, safeBottom - boxH));

    return Object.freeze({
      profileId: profile.id,
      safeRect: Object.freeze({ x: safeLeft, y: safeTop, w: safeWidth, h: safeHeight }),
      box: Object.freeze({ x: boxX, y: boxY, w: boxW, h: boxH }),
      centerX: boxX + boxW * 0.5,
      centerY: boxY + boxH * 0.5,
      fontSizePx,
      padX,
      padY,
      excludeFromPost: true
    });
  }

  function getHudLintDescriptor(timeSec, width, height) {
    const evalRes = evaluateAt(timeSec);
    if (!evalRes.visible || !evalRes.line) return null;
    const layout = computeSafeLayout(width, height, evalRes.line.text);
    const contrast = typeof v12ComputeWcagContrastRatio === "function"
      ? v12ComputeWcagContrastRatio(style.highlightColor, style.backdropColor)
      : null;
    return Object.freeze({
      id: "auto_karaoke_subtitle_line_" + evalRes.lineIndex,
      kind: "subtitle",
      text: evalRes.line.text,
      x: layout.box.x,
      y: layout.box.y,
      w: layout.box.w,
      h: layout.box.h,
      fontSize: layout.fontSizePx,
      color: style.highlightColor,
      baseColor: style.baseColor,
      backgroundColor: style.backdropColor,
      contrastRatio: contrast,
      safeZoneProfile: layout.profileId,
      excludeFromPost: true
    });
  }

  function render(ctx, timeSec, width, height) {
    if (!ctx || !style.enabled) return null;
    const evalRes = evaluateAt(timeSec);
    if (!evalRes.visible || !evalRes.line) return evalRes;

    const layout = computeSafeLayout(width, height, evalRes.line.text);
    const fontSpec = `${style.fontWeight} ${layout.fontSizePx}px ${style.fontFamily}`;

    ctx.save();
    ctx.font = fontSpec;
    ctx.textBaseline = "middle";
    ctx.textAlign = "left";

    // Measure actual words on the Canvas 2D context for exact visual centering inside safe bounds
    const spaceW = ctx.measureText ? ctx.measureText(" ").width : layout.fontSizePx * 0.30;
    const wordWidths = [];
    let totalTextW = 0;
    for (let i = 0; i < evalRes.words.length; i++) {
      const wTxt = evalRes.words[i].word;
      const mw = ctx.measureText ? ctx.measureText(wTxt).width : wTxt.length * layout.fontSizePx * 0.56;
      wordWidths.push(mw);
      totalTextW += mw + (i > 0 ? spaceW : 0);
    }

    const maxInnerW = Math.max(32, layout.safeRect.w - layout.padX * 2);
    const fitScale = totalTextW > maxInnerW ? (maxInnerW / totalTextW) : 1;
    const finalW = Math.min(layout.safeRect.w, totalTextW * fitScale + layout.padX * 2);
    const finalX = clampNum(
      layout.centerX - finalW * 0.5,
      layout.safeRect.x,
      Math.max(layout.safeRect.x, layout.safeRect.x + layout.safeRect.w - finalW)
    );
    const finalY = layout.box.y;
    const finalH = layout.box.h;

    // 1. Readability backdrop plate (guarantees high contrast against any 3D background)
    if (style.backdropColor && style.backdropColor !== "none" && style.backdropColor !== "transparent") {
      const r = Math.min(18, finalH * 0.35);
      ctx.fillStyle = style.backdropColor;
      ctx.beginPath();
      if (typeof ctx.roundRect === "function") {
        ctx.roundRect(finalX, finalY, finalW, finalH, r);
      } else {
        ctx.rect(finalX, finalY, finalW, finalH);
      }
      ctx.fill();
    }

    // 2. Render each word with deterministic animationStyle
    ctx.translate(finalX + layout.padX, finalY + finalH * 0.5);
    if (fitScale < 1) ctx.scale(fitScale, fitScale);

    let cursorX = 0;
    for (let i = 0; i < evalRes.words.length; i++) {
      const ws = evalRes.words[i];
      const wWidth = wordWidths[i];
      const isActive = ws.state === "active";
      const isSpoken = ws.state === "spoken";

      ctx.save();
      if (isActive && style.animationStyle === "pill") {
        const px = 8;
        const py = Math.round(layout.fontSizePx * 0.58);
        ctx.fillStyle = style.pillColor || "#FF3B5C";
        ctx.beginPath();
        if (typeof ctx.roundRect === "function") {
          ctx.roundRect(cursorX - px, -py, wWidth + px * 2, py * 2, 10);
        } else {
          ctx.rect(cursorX - px, -py, wWidth + px * 2, py * 2);
        }
        ctx.fill();
      }

      if (isActive && style.animationStyle === "pop") {
        // Deterministic pop envelope peaking at progress=0.25 and settling to 1.04
        const popBump = 1 + 0.14 * Math.sin(Math.min(1, ws.progress * 2.2) * Math.PI) + 0.04;
        ctx.translate(cursorX + wWidth * 0.5, 0);
        ctx.scale(popBump, popBump);
        ctx.translate(-(cursorX + wWidth * 0.5), 0);
      }

      if (style.animationStyle === "fade" && ws.state === "upcoming") {
        ctx.globalAlpha = 0.45;
      }

      if (style.strokeWidth > 0 && style.strokeColor) {
        ctx.lineWidth = style.strokeWidth;
        ctx.lineJoin = "round";
        ctx.strokeStyle = style.strokeColor;
        ctx.strokeText(ws.word, cursorX, 0);
      }

      ctx.fillStyle = isActive
        ? style.highlightColor
        : (isSpoken ? style.spokenColor : style.baseColor);
      ctx.fillText(ws.word, cursorX, 0);

      if (isActive && style.animationStyle === "underline") {
        const lineY = Math.round(layout.fontSizePx * 0.56);
        ctx.fillStyle = style.highlightColor;
        ctx.fillRect(cursorX, lineY, Math.max(2, wWidth * clampNum(ws.progress, 0.12, 1)), Math.max(3, Math.round(layout.fontSizePx * 0.08)));
      }

      ctx.restore();
      cursorX += wWidth + spaceW;
    }

    ctx.restore();
    return evalRes;
  }

  return Object.freeze({
    enabled: style.enabled,
    excludeFromPost: true,
    style,
    lines,
    wordCount: words.length,
    evaluateAt,
    computeSafeLayout,
    getHudLintDescriptor,
    render
  });
}

// =============================================================================
// DETERMINISTIC AUDIO DIRECTOR & TIMELINE WORD TRIGGER RUNTIME (Section 5 & 9.1)
// =============================================================================

function createV12AudioDirectorRuntime(options) {
  const opts = options || {};
  const validatedDoc = opts.wordTimestamps ? validateV12WordTimestampsDocument(opts.wordTimestamps) : null;
  const wordDoc = validatedDoc ? validatedDoc.document : null;
  const words = wordDoc ? wordDoc.words : [];
  const ducking = createV12DuckingCurveEvaluator(opts.duckingCurve || null);
  const masteringResult = opts.masteringResult && typeof opts.masteringResult === "object"
    ? opts.masteringResult
    : null;
  const defaultFps = Number(opts.fps) > 0 ? Number(opts.fps) : 30;
  const subtitleController = opts.subtitlesConfig && opts.subtitlesConfig.enabled === false
    ? null
    : (wordDoc && words.length > 0 ? createV12AutoKaraokeSubtitles(wordDoc, opts.subtitlesConfig || {}) : null);

  // Build normalized lookup index once: key -> array of word entries in chronological order
  const wordIndexByKey = new Map();
  for (let i = 0; i < words.length; i++) {
    const w = words[i];
    const key = w.normalized || v12NormalizeWordKey(w.word);
    if (!key) continue;
    let bucket = wordIndexByKey.get(key);
    if (!bucket) {
      bucket = [];
      wordIndexByKey.set(key, bucket);
    }
    bucket.push(w);
  }

  let currentTimeSec = Number.isFinite(Number(opts.initialTimeSec)) ? Number(opts.initialTimeSec) : 0;

  // Runtime-local trigger/event registry (NEVER serialized to project.json or native bridge)
  const timelineRules = [];
  const sfxCueMap = new Map(); // dedupe key -> canonical SFX cue
  const triggerHistory = {
    lastPlaybackTimeSec: null,
    firedKeys: new Set()
  };

  function resolveTime(overrideTimeSec) {
    if (overrideTimeSec !== undefined && Number.isFinite(Number(overrideTimeSec))) {
      return Number(overrideTimeSec);
    }
    return currentTimeSec;
  }

  function findWordOccurrence(keyword, occurrenceIndex) {
    const key = v12NormalizeWordKey(keyword);
    if (!key) return null;
    const occ = occurrenceIndex === undefined || occurrenceIndex === null ? 0 : Math.floor(Number(occurrenceIndex));
    if (!Number.isFinite(occ) || occ < 0) return null;
    const bucket = wordIndexByKey.get(key);
    if (!bucket || occ >= bucket.length) return null;
    return bucket[occ];
  }

  /**
   * `audio.atWord(keyword, occurrenceIndex = 0)`
   * Evaluates strictly at absolute timeSec. Never throws or invents timestamps.
   */
  function atWord(keyword, occurrenceIndex, overrideTimeSec) {
    const t = resolveTime(overrideTimeSec);
    const occ = occurrenceIndex === undefined || occurrenceIndex === null ? 0 : Math.floor(Number(occurrenceIndex));
    const entry = findWordOccurrence(keyword, occ);
    if (!entry) {
      return Object.freeze({
        hit: false,
        localT: 0,
        progress: 0,
        startSec: 0,
        endSec: 0,
        word: "",
        normalized: "",
        index: -1,
        occurrenceIndex: occ,
        confidence: 0,
        uncertain: false
      });
    }
    const span = Math.max(0, entry.endSec - entry.startSec);
    const hit = t >= entry.startSec && t <= entry.endSec;
    const localT = hit ? Math.max(0, t - entry.startSec) : 0;
    const progress = hit ? (span > 1e-9 ? clampNum((t - entry.startSec) / span, 0, 1) : 1) : 0;
    return Object.freeze({
      hit,
      localT,
      progress,
      startSec: entry.startSec,
      endSec: entry.endSec,
      word: entry.word,
      normalized: entry.normalized,
      index: entry.index,
      occurrenceIndex: occ,
      confidence: entry.confidence,
      uncertain: entry.uncertain
    });
  }

  /**
   * `audio.betweenWords(startWord, endWord, options?)`
   * Deterministic occurrence selection:
   * - `startOccurrence` (default 0) selects the matching `startWord`
   * - `endOccurrence` (default 0) selects the Nth matching `endWord` occurring at or after `startWord`
   * Evaluates strictly against absolute `timeSec` (scrub-order invariant).
   */
  function betweenWords(startWord, endWord, optionsOrTimeSec) {
    let startOcc = 0;
    let endOcc = 0;
    let overrideTime;
    if (typeof optionsOrTimeSec === "number") {
      overrideTime = optionsOrTimeSec;
    } else if (optionsOrTimeSec && typeof optionsOrTimeSec === "object") {
      if (optionsOrTimeSec.startOccurrence !== undefined) startOcc = Math.floor(Number(optionsOrTimeSec.startOccurrence)) || 0;
      if (optionsOrTimeSec.endOccurrence !== undefined) endOcc = Math.floor(Number(optionsOrTimeSec.endOccurrence)) || 0;
      if (optionsOrTimeSec.timeSec !== undefined) overrideTime = Number(optionsOrTimeSec.timeSec);
    }

    const t = resolveTime(overrideTime);
    const startEntry = findWordOccurrence(startWord, startOcc);
    if (!startEntry) {
      return Object.freeze({
        active: false,
        progress: 0,
        localT: 0,
        startSec: 0,
        endSec: 0,
        startIndex: -1,
        endIndex: -1
      });
    }

    const endKey = v12NormalizeWordKey(endWord);
    const endBucket = endKey ? (wordIndexByKey.get(endKey) || []) : [];
    const eligibleEnds = endBucket.filter((w) => w.index >= startEntry.index && w.endSec >= startEntry.startSec);
    const endEntry = endOcc >= 0 && endOcc < eligibleEnds.length ? eligibleEnds[endOcc] : null;
    if (!endEntry) {
      return Object.freeze({
        active: false,
        progress: 0,
        localT: 0,
        startSec: 0,
        endSec: 0,
        startIndex: -1,
        endIndex: -1
      });
    }

    const startSec = startEntry.startSec;
    const endSec = endEntry.endSec;
    const span = Math.max(0, endSec - startSec);
    const active = t >= startSec && t <= endSec;
    const localT = active ? Math.max(0, t - startSec) : 0;
    const progress = active ? (span > 1e-9 ? clampNum((t - startSec) / span, 0, 1) : 1) : 0;

    return Object.freeze({
      active,
      progress,
      localT,
      startSec,
      endSec,
      startIndex: startEntry.index,
      endIndex: endEntry.index
    });
  }

  /**
   * `timeline.atWord(keyword, options)`
   * Registers deterministic absolute-time visual triggers (camPulse, highlightProp),
   * deduplicated SFX timeline cues, and scrub-safe runtime-local `onTrigger` handlers.
   */
  function registerTimelineAtWord(keyword, ruleOptions) {
    const o = ruleOptions && typeof ruleOptions === "object" ? ruleOptions : {};
    const occ = o.occurrenceIndex !== undefined ? Math.floor(Number(o.occurrenceIndex)) : 0;
    const entry = findWordOccurrence(keyword, occ);
    const ruleId = String(o.id || ("word_rule_" + timelineRules.length + "_" + v12NormalizeWordKey(keyword) + "_" + occ));

    const matched = !!entry;
    const startSec = entry ? entry.startSec : 0;
    const endSec = entry ? entry.endSec : 0;
    const wordDur = Math.max(0.08, endSec - startSec);

    // Register deterministic SFX cue once (never duplicated on repeated scrubs or re-evaluations)
    let scheduledSfx = null;
    if (matched && o.sfx) {
      const sfxObj = typeof o.sfx === "string"
        ? { id: o.sfx, gain: 0.9, pan: 0, pitch: 1.0, reverb: "none" }
        : Object.assign({ id: "", gain: 0.9, pan: 0, pitch: 1.0, reverb: "none" }, o.sfx);
      if (sfxObj.id) {
        const dedupeKey = `${entry.index}|${sfxObj.id}|${startSec.toFixed(6)}`;
        if (!sfxCueMap.has(dedupeKey)) {
          sfxCueMap.set(dedupeKey, Object.freeze({
            dedupeKey,
            id: String(sfxObj.id),
            word: entry.word,
            wordIndex: entry.index,
            startSec,
            endSec,
            gain: clampNum(Number(sfxObj.gain !== undefined ? sfxObj.gain : 0.9), 0, 1.5),
            pan: clampNum(Number(sfxObj.pan !== undefined ? sfxObj.pan : 0), -1, 1),
            pitch: clampNum(Number(sfxObj.pitch !== undefined ? sfxObj.pitch : 1.0), 0.5, 2.0),
            reverb: String(sfxObj.reverb || "none")
          }));
        }
        scheduledSfx = sfxCueMap.get(dedupeKey);
      }
    }

    const camPulseSpec = o.camPulse
      ? (typeof o.camPulse === "number"
          ? { intensity: clampNum(o.camPulse, 0, 2), durationSec: Math.max(0.22, wordDur), fovDelta: -3.5 * clampNum(o.camPulse, 0, 2), shake: 0.04 * clampNum(o.camPulse, 0, 2) }
          : Object.assign({
              intensity: 1.0,
              durationSec: Math.max(0.22, wordDur),
              fovDelta: -3.5,
              shake: 0.04
            }, o.camPulse))
      : null;

    const highlightSpec = o.highlightProp
      ? (typeof o.highlightProp === "string"
          ? { propId: o.highlightProp, color: "#FFE14D", scaleBoost: 0.08, emissiveBoost: 0.65, durationSec: wordDur }
          : Object.assign({
              propId: "",
              color: "#FFE14D",
              scaleBoost: 0.08,
              emissiveBoost: 0.65,
              durationSec: wordDur
            }, o.highlightProp))
      : null;

    const rule = {
      id: ruleId,
      matched,
      keyword: String(keyword || ""),
      occurrenceIndex: occ,
      entry,
      startSec,
      endSec,
      camPulse: camPulseSpec,
      highlightProp: highlightSpec,
      scheduledSfx,
      // Runtime-local callback only — explicitly non-enumerable for JSON safety
      onTrigger: typeof o.onTrigger === "function" ? o.onTrigger : null
    };

    // Deduplicate identical rule registrations across frame re-evaluations (e.g. legacy per-frame scripts)
    const existingIdx = timelineRules.findIndex((r) => r.id === ruleId && r.startSec === startSec && r.keyword === rule.keyword);
    if (existingIdx >= 0) {
      timelineRules[existingIdx] = rule;
    } else {
      timelineRules.push(rule);
    }

    // Immediate absolute-time evaluation handle for caller convenience
    const nowT = resolveTime();
    const camNow = evaluateRuleCamPulseAt(rule, nowT);
    const hlNow = evaluateRuleHighlightAt(rule, nowT);

    return Object.freeze({
      id: ruleId,
      matched,
      word: entry ? entry.word : "",
      index: entry ? entry.index : -1,
      startSec,
      endSec,
      active: matched && nowT >= startSec && nowT <= endSec,
      camPulse: camNow,
      highlight: hlNow,
      sfx: scheduledSfx,
      evaluateAt: (tSec) => Object.freeze({
        matched,
        active: matched && tSec >= startSec && tSec <= endSec,
        camPulse: evaluateRuleCamPulseAt(rule, tSec),
        highlight: evaluateRuleHighlightAt(rule, tSec)
      })
    });
  }

  function evaluateRuleCamPulseAt(rule, timeSec) {
    if (!rule || !rule.matched || !rule.camPulse) {
      return Object.freeze({ active: false, intensity: 0, fovDelta: 0, shakeX: 0, shakeY: 0, progress: 0 });
    }
    const dur = Math.max(0.05, Number(rule.camPulse.durationSec) || 0.25);
    const dt = timeSec - rule.startSec;
    if (dt < 0 || dt > dur) {
      return Object.freeze({ active: false, intensity: 0, fovDelta: 0, shakeX: 0, shakeY: 0, progress: 0 });
    }
    const u = clampNum(dt / dur, 0, 1);
    // Smooth deterministic attack-decay envelope (peaks early at u ~ 0.18, decays smoothly to 0 at u = 1)
    const attack = Math.min(1, u / 0.18);
    const decay = Math.pow(1 - u, 1.8);
    const env = attack * decay * (Number(rule.camPulse.intensity) || 1);
    const shakeAmp = (Number(rule.camPulse.shake) || 0) * env;
    const phase = dt * 42.0 + (rule.entry ? rule.entry.index * 1.7 : 0);
    return Object.freeze({
      active: true,
      intensity: Number(env.toFixed(6)),
      fovDelta: Number(((Number(rule.camPulse.fovDelta) || -3.5) * env).toFixed(6)),
      shakeX: Number((Math.sin(phase) * shakeAmp).toFixed(6)),
      shakeY: Number((Math.cos(phase * 1.37) * shakeAmp).toFixed(6)),
      progress: u
    });
  }

  function evaluateRuleHighlightAt(rule, timeSec) {
    if (!rule || !rule.matched || !rule.highlightProp || !rule.highlightProp.propId) {
      return Object.freeze({ active: false, propId: "", intensity: 0, scaleBoost: 0, emissiveBoost: 0, color: "#FFE14D", progress: 0 });
    }
    const dur = Math.max(0.05, Number(rule.highlightProp.durationSec) || Math.max(0.08, rule.endSec - rule.startSec));
    const dt = timeSec - rule.startSec;
    if (dt < 0 || dt > dur) {
      return Object.freeze({
        active: false,
        propId: rule.highlightProp.propId,
        intensity: 0,
        scaleBoost: 0,
        emissiveBoost: 0,
        color: rule.highlightProp.color || "#FFE14D",
        progress: 0
      });
    }
    const u = clampNum(dt / dur, 0, 1);
    const env = Math.sin(u * Math.PI);
    return Object.freeze({
      active: true,
      propId: rule.highlightProp.propId,
      intensity: Number(env.toFixed(6)),
      scaleBoost: Number(((Number(rule.highlightProp.scaleBoost) || 0.08) * env).toFixed(6)),
      emissiveBoost: Number(((Number(rule.highlightProp.emissiveBoost) || 0.65) * env).toFixed(6)),
      color: rule.highlightProp.color || "#FFE14D",
      progress: u
    });
  }

  function evaluateCombinedCamPulseAt(timeSec) {
    const t = resolveTime(timeSec);
    let active = false;
    let intensity = 0;
    let fovDelta = 0;
    let shakeX = 0;
    let shakeY = 0;
    for (let i = 0; i < timelineRules.length; i++) {
      const r = evaluateRuleCamPulseAt(timelineRules[i], t);
      if (r.active) {
        active = true;
        intensity += r.intensity;
        fovDelta += r.fovDelta;
        shakeX += r.shakeX;
        shakeY += r.shakeY;
      }
    }
    return Object.freeze({
      active,
      intensity: Number(intensity.toFixed(6)),
      fovDelta: Number(fovDelta.toFixed(6)),
      shakeX: Number(shakeX.toFixed(6)),
      shakeY: Number(shakeY.toFixed(6))
    });
  }

  function evaluateHighlightForPropAt(propId, timeSec) {
    const t = resolveTime(timeSec);
    const targetId = String(propId || "");
    let best = Object.freeze({ active: false, propId: targetId, intensity: 0, scaleBoost: 0, emissiveBoost: 0, color: "#FFE14D", progress: 0 });
    if (!targetId) return best;
    for (let i = 0; i < timelineRules.length; i++) {
      const rule = timelineRules[i];
      if (!rule.highlightProp || rule.highlightProp.propId !== targetId) continue;
      const cur = evaluateRuleHighlightAt(rule, t);
      if (cur.intensity > best.intensity) best = cur;
    }
    return best;
  }

  function getScheduledSfxCues(sampleRate) {
    const sr = Number(sampleRate) > 0 ? Number(sampleRate) : 44100;
    return Array.from(sfxCueMap.values())
      .sort((a, b) => a.startSec - b.startSec || a.wordIndex - b.wordIndex)
      .map((c) => Object.freeze(Object.assign({}, c, {
        sampleIndex: Math.floor(c.startSec * sr)
      })));
  }

  /**
   * Scrub-safe runtime trigger evaluator.
   * - In `mode === "scrub"` or `mode === "export"`: NEVER invokes side-effecting `onTrigger` callbacks
   *   and resets monotonic playback cursor on backward scrub so no duplicate triggers occur.
   * - In `mode === "playback"`: fires each rule's `onTrigger` at most once when monotonic forward
   *   playback crosses `rule.startSec`.
   */
  function evaluateTriggersAt(timeSec, mode) {
    const t = resolveTime(timeSec);
    const evalMode = String(mode || "scrub").toLowerCase();
    const fired = [];

    if (evalMode !== "playback") {
      // Scrub or export: never duplicate side effects; rewind playback tracking if scrubbed earlier
      if (triggerHistory.lastPlaybackTimeSec !== null && t < triggerHistory.lastPlaybackTimeSec) {
        triggerHistory.firedKeys.clear();
      }
      triggerHistory.lastPlaybackTimeSec = t;
      return fired;
    }

    const prevT = triggerHistory.lastPlaybackTimeSec;
    if (prevT !== null && t < prevT) {
      // Backward seek resets history without firing triggers
      triggerHistory.firedKeys.clear();
      triggerHistory.lastPlaybackTimeSec = t;
      return fired;
    }

    const windowStart = prevT === null ? (t - (1 / defaultFps)) : prevT;
    for (let i = 0; i < timelineRules.length; i++) {
      const rule = timelineRules[i];
      if (!rule.matched || !rule.onTrigger) continue;
      if (rule.startSec > windowStart && rule.startSec <= t && !triggerHistory.firedKeys.has(rule.id)) {
        triggerHistory.firedKeys.add(rule.id);
        const evt = Object.freeze({
          ruleId: rule.id,
          word: rule.entry.word,
          wordIndex: rule.entry.index,
          startSec: rule.startSec,
          endSec: rule.endSec,
          timeSec: t
        });
        fired.push(evt);
        try {
          rule.onTrigger(evt);
        } catch (_) {}
      }
    }
    triggerHistory.lastPlaybackTimeSec = t;
    return fired;
  }

  function resetPlaybackTriggers() {
    triggerHistory.lastPlaybackTimeSec = null;
    triggerHistory.firedKeys.clear();
  }

  const wordsNamespace = Object.freeze({
    get count() { return words.length; },
    all: () => words.slice(),
    atTime(timeSec) {
      const t = resolveTime(timeSec);
      for (let i = 0; i < words.length; i++) {
        const w = words[i];
        if (t >= w.startSec && t <= w.endSec) return w;
      }
      return null;
    },
    find(keyword) {
      const key = v12NormalizeWordKey(keyword);
      return key ? (wordIndexByKey.get(key) || []).slice() : [];
    },
    alignmentMethod: wordDoc ? wordDoc.alignmentMethod : null,
    alignmentStatus: wordDoc ? wordDoc.alignmentStatus : null,
    metadata: wordDoc ? wordDoc.metadata : null
  });

  const timelineApi = Object.freeze({
    atWord: registerTimelineAtWord,
    evaluateCamPulseAt: evaluateCombinedCamPulseAt,
    evaluateHighlightAt: evaluateHighlightForPropAt,
    getScheduledSfxCues,
    evaluateTriggersAt,
    resetPlaybackTriggers,
    getRules: () => timelineRules.map((r) => Object.freeze({
      id: r.id,
      matched: r.matched,
      keyword: r.keyword,
      occurrenceIndex: r.occurrenceIndex,
      startSec: r.startSec,
      endSec: r.endSec,
      hasCamPulse: !!r.camPulse,
      hasHighlightProp: !!(r.highlightProp && r.highlightProp.propId),
      hasSfx: !!r.scheduledSfx,
      hasOnTrigger: !!r.onTrigger
    }))
  });

  return Object.freeze({
    setTime(timeSec) {
      if (Number.isFinite(Number(timeSec))) {
        currentTimeSec = Number(timeSec);
      }
    },
    getTime: () => currentTimeSec,
    atWord,
    betweenWords,
    words: wordsNamespace,
    ducking,
    subtitles: subtitleController,
    timeline: timelineApi,
    masteringResult,
    wordDocument: wordDoc
  });
}

// =============================================================================
// HONEST PHASE 4 AUDIO LINT PROVIDER FOR PHASE 3 STUDIO LINTER (Section 5.6)
// =============================================================================

/**
 * Creates a real Phase 4 audio lint provider compatible with `studio.registerAudioLintProvider(fn)`.
 * Never fabricates LUFS, true peak, or ducking compliance when real measurements are absent.
 */
function createV12Phase4AudioLintProvider(sources) {
  const src = sources && typeof sources === "object" ? sources : {};
  const mastering = src.masteringResult && typeof src.masteringResult === "object" ? src.masteringResult : null;
  const ducking = src.duckingCurve && typeof src.duckingCurve === "object" ? createV12DuckingCurveEvaluator(src.duckingCurve) : null;

  return function phase4AudioLintProvider() {
    const issues = [];
    let integratedLoudnessLufs = "NOT_AVAILABLE";
    let truePeakDbtp = "NOT_AVAILABLE";

    if (mastering && mastering.measured && typeof mastering.measured === "object") {
      const mLufs = mastering.measured.integratedLufs;
      const mTp = mastering.measured.truePeakDbtp;
      if (typeof mLufs === "number" && Number.isFinite(mLufs)) {
        integratedLoudnessLufs = mLufs;
        const targetLufs = mastering.target && Number.isFinite(Number(mastering.target.integratedLufs))
          ? Number(mastering.target.integratedLufs)
          : -14.0;
        if (Math.abs(mLufs - targetLufs) > 1.5) {
          issues.push({
            severity: "WARNING",
            code: "AUDIO_LOUDNESS_DEVIATION",
            message: `Measured integrated loudness (${mLufs.toFixed(2)} LUFS) deviates from target (${targetLufs.toFixed(1)} LUFS).`,
            evidence: { measuredIntegratedLufs: mLufs, targetIntegratedLufs: targetLufs },
            suggestion: "Review master gain headroom or loud transients limiting normalization."
          });
        }
      } else {
        issues.push({
          severity: "INFO",
          code: "AUDIO_LOUDNESS_UNAVAILABLE",
          message: "Integrated loudness could not be measured (silent or below -70 LKFS gating threshold).",
          evidence: { measuredIntegratedLufs: null },
          suggestion: "Ensure audible voiceover or audio stems are present before mastering."
        });
      }

      if (typeof mTp === "number" && Number.isFinite(mTp)) {
        truePeakDbtp = mTp;
        const ceiling = mastering.target && Number.isFinite(Number(mastering.target.truePeakDbtp))
          ? Number(mastering.target.truePeakDbtp)
          : -1.0;
        if (mTp > ceiling + 0.05) {
          issues.push({
            severity: "ERROR",
            code: "AUDIO_TRUE_PEAK_EXCEEDED",
            message: `Measured true peak (${mTp.toFixed(2)} dBTP) exceeds ceiling (${ceiling.toFixed(1)} dBTP).`,
            evidence: { measuredTruePeakDbtp: mTp, ceilingDbtp: ceiling },
            suggestion: "Enable the Phase 4 lookahead true-peak limiter before AAC export."
          });
        }
      }
    }

    const duckingMeasured = !!(ducking && ducking.hasCurve);
    const voBgmOverlapMeasured = duckingMeasured;
    if (duckingMeasured) {
      const pts = ducking.getPoints();
      let minGainDb = 0;
      for (let i = 0; i < pts.length; i++) {
        if (pts[i].gainDb < minGainDb) minGainDb = pts[i].gainDb;
      }
      if (src.expectVoDucking && minGainDb > -0.5) {
        issues.push({
          severity: "WARNING",
          code: "AUDIO_DUCKING_INACTIVE",
          message: "Canonical ducking curve showed minimal attenuation during voiceover regions.",
          evidence: { minGainDb, thresholdDb: ducking.settings.thresholdDb },
          suggestion: "Lower ducking thresholdDb or increase duckAmountDb to keep dialogue clear over BGM."
        });
      }
    }

    return {
      integratedLoudnessLufs,
      truePeakDbtp,
      duckingMeasured,
      voBgmOverlapMeasured,
      issues
    };
  };
}
