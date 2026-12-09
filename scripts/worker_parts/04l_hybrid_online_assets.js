// =======================================================
// HYBRID CLOUD-ASSET STUDIO RUNTIME v9.0 (`online.*` & `studio3D.online.*`)
// Pre-Flight Readiness Barrier (Invariant I3) + Fail-Soft Procedural Fallbacks (Invariant I4)
// 100% Local /vault/ Execution during Render — Zero Network Requests from JS
// =======================================================

const __onlineAssetCache = {
  lastManifestSignature: "",
  isOnlineModeActive: false,
  fontCssInjected: "",
  fontFamilies: [],
  photos: new Map(),         // alias -> { url, img }
  icons: new Map(),          // iconId -> { url, img }
  tintedIconCanvases: new Map(), // "iconId|size|color" -> Canvas
  lotties: new Map(),        // alias -> { url, data }
  hdriTextures: new Map(),   // urlOrId -> { url, rawTex, pmremTex }
  pbrMaps: new Map(),        // matId -> { urlsKey, diffuseTex, roughnessTex, normalTex }
  gltfScenes: new Map(),     // aliasOrId -> { url, rootGroup }
  fallbacks: []
};

function invalidateOnlineGpuCaches() {
  __onlineAssetCache.hdriTextures.forEach((entry) => {
    try { entry && entry.rawTex && entry.rawTex.dispose && entry.rawTex.dispose(); } catch (_) {}
    try { entry && entry.pmremTex && entry.pmremTex.dispose && entry.pmremTex.dispose(); } catch (_) {}
  });
  __onlineAssetCache.hdriTextures.clear();

  __onlineAssetCache.pbrMaps.forEach((entry) => {
    try { entry && entry.diffuseTex && entry.diffuseTex.dispose && entry.diffuseTex.dispose(); } catch (_) {}
    try { entry && entry.roughnessTex && entry.roughnessTex.dispose && entry.roughnessTex.dispose(); } catch (_) {}
    try { entry && entry.normalTex && entry.normalTex.dispose && entry.normalTex.dispose(); } catch (_) {}
  });
  __onlineAssetCache.pbrMaps.clear();

  __onlineAssetCache.gltfScenes.forEach((entry) => {
    if (entry && entry.rootGroup && typeof entry.rootGroup.traverse === "function") {
      entry.rootGroup.traverse((child) => {
        try { child.geometry && child.geometry.dispose && child.geometry.dispose(); } catch (_) {}
        if (child.material) {
          if (Array.isArray(child.material)) child.material.forEach((m) => { try { m && m.dispose && m.dispose(); } catch (_) {} });
          else { try { child.material.dispose && child.material.dispose(); } catch (_) {} }
        }
      });
    }
  });
  __onlineAssetCache.gltfScenes.clear();
  __onlineAssetCache.lastManifestSignature = "";
}

if (typeof __sceneResourceTracker !== "undefined" && __sceneResourceTracker) {
  __sceneResourceTracker.registerCacheInvalidator("hybrid_online_gpu", invalidateOnlineGpuCaches);
}

function normalizeLocalVaultUrl(rawUrl) {
  const s = String(rawUrl || "").trim();
  if (!s) return "";
  const vIdx = s.indexOf("/vault/");
  if (vIdx !== -1) return s.slice(vIdx);
  const mIdx = s.indexOf("/media/");
  if (mIdx !== -1) return s.slice(mIdx);
  return s;
}

function loadVaultImageDecode(rawUrl) {
  const url = normalizeLocalVaultUrl(rawUrl);
  if (!url || typeof Image === "undefined") return Promise.resolve(null);
  return new Promise((resolve) => {
    const img = new Image();
    img.decoding = "async";
    img.onload = async () => {
      if (typeof img.decode === "function") {
        try { await img.decode(); } catch (_) {}
      }
      resolve(img);
    };
    img.onerror = () => resolve(null);
    img.src = url;
  });
}

function injectOnlineFontFaceCss(cssText, families) {
  if (typeof document === "undefined") return Promise.resolve();
  const cleanCss = String(cssText || "").trim();
  if (__onlineAssetCache.fontCssInjected !== cleanCss) {
    let styleEl = document.getElementById("studio-online-fonts");
    if (!styleEl) {
      styleEl = document.createElement("style");
      styleEl.id = "studio-online-fonts";
      document.head.appendChild(styleEl);
    }
    styleEl.textContent = cleanCss;
    __onlineAssetCache.fontCssInjected = cleanCss;
  }
  if (!cleanCss || !document.fonts) return Promise.resolve();
  const loadPromises = [];
  if (Array.isArray(families)) {
    for (let i = 0; i < families.length; i++) {
      const fam = String(families[i] || "").trim();
      if (fam && typeof document.fonts.load === "function") {
        loadPromises.push(document.fonts.load(`400 24px "${fam}"`).catch(() => {}));
        loadPromises.push(document.fonts.load(`700 24px "${fam}"`).catch(() => {}));
      }
    }
  }
  if (document.fonts.ready) {
    loadPromises.push(document.fonts.ready.catch(() => {}));
  }
  return Promise.all(loadPromises);
}

/**
 * Pre-Flight Readiness Barrier (Invariant I3):
 * Awaits local `/vault/` decoding for all photos, SVG icons, Google Fonts, Lottie JSONs,
 * Poly Haven `.hdr` HDRIs, PBR texture maps, and `.glb`/`.gltf` 3D models BEFORE Frame 0 renders.
 */
async function prepareOnlineAssetsForJob(onlineAssetMap) {
  const map = (onlineAssetMap && typeof onlineAssetMap === "object") ? onlineAssetMap : {};
  __onlineAssetCache.isOnlineModeActive = !!map.isOnlineModeActive;
  __onlineAssetCache.fallbacks = Array.isArray(map.fallbacks) ? map.fallbacks : [];
  __onlineAssetCache.fontFamilies = Array.isArray(map.fontFamilies) ? map.fontFamilies : [];

  const sig = JSON.stringify({
    hdri: map.hdri || "",
    pbr: map.pbr || {},
    models: map.models || {},
    photos: map.photos || {},
    icons: map.icons || {},
    lotties: map.lotties || {},
    fontFaceCss: map.fontFaceCss || ""
  });

  if (typeof window !== "undefined") {
    window.__STUDIO_ONLINE_ASSET_MAP__ = map;
  }

  if (sig === __onlineAssetCache.lastManifestSignature) {
    return;
  }

  const tasks = [];

  // 1. Google Fonts CSS injection & font readiness
  tasks.push(injectOnlineFontFaceCss(map.fontFaceCss || "", __onlineAssetCache.fontFamilies));

  // 2. Stock Photos
  const photosObj = (map.photos && typeof map.photos === "object") ? map.photos : {};
  Object.keys(photosObj).forEach((alias) => {
    const url = normalizeLocalVaultUrl(photosObj[alias]);
    if (!url) return;
    const key = String(alias).trim();
    const existing = __onlineAssetCache.photos.get(key);
    if (existing && existing.url === url && existing.img) return;
    tasks.push(
      loadVaultImageDecode(url).then((img) => {
        if (img) {
          __onlineAssetCache.photos.set(key, { url, img });
          __onlineAssetCache.photos.set(key.toLowerCase(), { url, img });
        }
      })
    );
  });

  // 3. Iconify SVG Icons
  const iconsObj = (map.icons && typeof map.icons === "object") ? map.icons : {};
  Object.keys(iconsObj).forEach((iconId) => {
    const url = normalizeLocalVaultUrl(iconsObj[iconId]);
    if (!url) return;
    const key = String(iconId).trim().toLowerCase();
    const existing = __onlineAssetCache.icons.get(key);
    if (existing && existing.url === url && existing.img) return;
    tasks.push(
      loadVaultImageDecode(url).then((img) => {
        if (img) {
          __onlineAssetCache.icons.set(key, { url, img });
        }
      })
    );
  });

  // 4. Lottie JSON animations
  const lottiesObj = (map.lotties && typeof map.lotties === "object") ? map.lotties : {};
  Object.keys(lottiesObj).forEach((alias) => {
    const url = normalizeLocalVaultUrl(lottiesObj[alias]);
    if (!url || typeof fetch !== "function") return;
    const key = String(alias).trim();
    const existing = __onlineAssetCache.lotties.get(key);
    if (existing && existing.url === url && existing.data) return;
    tasks.push(
      fetch(url)
        .then((r) => (r.ok ? r.json() : null))
        .then((json) => {
          if (json && typeof json === "object") {
            __onlineAssetCache.lotties.set(key, { url, data: json });
            __onlineAssetCache.lotties.set(key.toLowerCase(), { url, data: json });
          }
        })
        .catch(() => {})
    );
  });

  // 5. Poly Haven HDRI (.hdr)
  const hdriUrl = normalizeLocalVaultUrl(map.hdri || "");
  if (hdriUrl) {
    ensureThreeLoaded();
    const existingHdri = __onlineAssetCache.hdriTextures.get("default");
    if (!existingHdri || existingHdri.url !== hdriUrl || !existingHdri.rawTex) {
      if (typeof THREE !== "undefined" && typeof THREE.RGBELoader === "function") {
        const loader = new THREE.RGBELoader();
        tasks.push(
          loader
            .loadAsync(hdriUrl)
            .then((rawTex) => {
              if (rawTex) {
                const entry = { url: hdriUrl, rawTex, pmremTex: null };
                __onlineAssetCache.hdriTextures.set("default", entry);
                __onlineAssetCache.hdriTextures.set(hdriUrl, entry);
              }
            })
            .catch(() => {})
        );
      }
    }
  }

  // 6. Poly Haven PBR Material Maps (diffuse, roughness, normal)
  const pbrObj = (map.pbr && typeof map.pbr === "object") ? map.pbr : {};
  Object.keys(pbrObj).forEach((matId) => {
    const mapUrls = pbrObj[matId];
    if (!mapUrls || typeof mapUrls !== "object") return;
    ensureThreeLoaded();
    if (typeof THREE === "undefined") return;
    const diffUrl = normalizeLocalVaultUrl(mapUrls.diffuse || "");
    const roughUrl = normalizeLocalVaultUrl(mapUrls.roughness || "");
    const normUrl = normalizeLocalVaultUrl(mapUrls.normal || "");
    const urlsKey = `${diffUrl}|${roughUrl}|${normUrl}`;
    const key = String(matId).trim().toLowerCase();
    const existingPbr = __onlineAssetCache.pbrMaps.get(key);
    if (existingPbr && existingPbr.urlsKey === urlsKey && existingPbr.diffuseTex) return;

    tasks.push(
      Promise.all([
        diffUrl ? loadVaultImageDecode(diffUrl) : Promise.resolve(null),
        roughUrl ? loadVaultImageDecode(roughUrl) : Promise.resolve(null),
        normUrl ? loadVaultImageDecode(normUrl) : Promise.resolve(null)
      ]).then(([diffImg, roughImg, normImg]) => {
        if (!diffImg) return;
        const makeThreeTex = (img, isSrgb) => {
          if (!img) return null;
          const tx = new THREE.Texture(img);
          tx.wrapS = THREE.RepeatWrapping;
          tx.wrapT = THREE.RepeatWrapping;
          if (isSrgb) applyColorTexEncoding(tx);
          else applyLinearTexEncoding(tx);
          tx.needsUpdate = true;
          return tx;
        };
        const entry = {
          urlsKey,
          diffuseTex: makeThreeTex(diffImg, true),
          roughnessTex: makeThreeTex(roughImg, false),
          normalTex: makeThreeTex(normImg, false)
        };
        __onlineAssetCache.pbrMaps.set(key, entry);
      })
    );
  });

  // 7. Poly Haven 3D Models (.glb / multi-file .gltf)
  const modelsObj = (map.models && typeof map.models === "object") ? map.models : {};
  Object.keys(modelsObj).forEach((aliasOrId) => {
    const modelUrl = normalizeLocalVaultUrl(modelsObj[aliasOrId]);
    if (!modelUrl) return;
    ensureThreeLoaded();
    if (typeof THREE === "undefined" || typeof THREE.GLTFLoader !== "function") return;
    const key = String(aliasOrId).trim().toLowerCase();
    const existingModel = __onlineAssetCache.gltfScenes.get(key);
    if (existingModel && existingModel.url === modelUrl && existingModel.rootGroup) return;

    const loader = new THREE.GLTFLoader();
    tasks.push(
      loader
        .loadAsync(modelUrl)
        .then((gltf) => {
          if (gltf && gltf.scene) {
            __onlineAssetCache.gltfScenes.set(key, { url: modelUrl, rootGroup: gltf.scene });
          }
        })
        .catch(() => {})
    );
  });

  await Promise.all(tasks);
  __onlineAssetCache.lastManifestSignature = sig;
}

// =======================================================
// DETERMINISTIC FAIL-SOFT PROCEDURAL FALLBACKS (Invariant I4)
// =======================================================

function hashStringDeterministic(str) {
  let h = 2166136261 >>> 0;
  const s = String(str || "studio");
  for (let i = 0; i < s.length; i++) {
    h ^= s.charCodeAt(i);
    h = Math.imul(h, 16777619) >>> 0;
  }
  return h >>> 0;
}

function drawProceduralPhotoFallbackCard(c, alias, x, y, w, h, S, t, ui, opts) {
  const o = opts || {};
  const rad = o.radius !== undefined ? Number(o.radius) : 20 * S;
  const hSeed = hashStringDeterministic(alias);
  const palettes = [
    ["#141E30", "#243B55", "#38BDF8"],
    ["#1F1C2C", "#4A3F6B", "#E879F9"],
    ["#132A21", "#244D3D", "#34D399"],
    ["#2B1B17", "#523229", "#F59E0B"],
    ["#1A202C", "#2D3748", "#60A5FA"]
  ];
  const pal = palettes[hSeed % palettes.length];
  const colA = o.fallbackColorA || pal[0];
  const colB = o.fallbackColorB || pal[1];
  const accent = o.accentColor || pal[2];

  c.save();
  if (o.opacity !== undefined) c.globalAlpha *= clampNum(Number(o.opacity), 0, 1);
  ui.rrect(c, x, y, w, h, rad);
  c.clip();

  const bg = c.createLinearGradient(x, y, x + w, y + h);
  bg.addColorStop(0, colA);
  bg.addColorStop(0.55, colB);
  bg.addColorStop(1, colA);
  c.fillStyle = bg;
  c.fillRect(x, y, w, h);

  // Subtle animated ambient light orb
  const orbX = x + w * (0.35 + 0.25 * Math.cos((t || 0) * 0.7 + (hSeed % 11)));
  const orbY = y + h * (0.35 + 0.20 * Math.sin((t || 0) * 0.6 + (hSeed % 7)));
  const orbR = Math.max(w, h) * 0.65;
  const rg = c.createRadialGradient(orbX, orbY, 1, orbX, orbY, orbR);
  const rgb = parseHexRGB(accent, [56, 189, 248]);
  rg.addColorStop(0, `rgba(${rgb[0]},${rgb[1]},${rgb[2]},0.32)`);
  rg.addColorStop(0.6, `rgba(${rgb[0]},${rgb[1]},${rgb[2]},0.08)`);
  rg.addColorStop(1, "rgba(0,0,0,0)");
  c.fillStyle = rg;
  c.fillRect(x, y, w, h);

  // Editorial golden-ratio grid hairlines
  c.strokeStyle = "rgba(255,255,255,0.08)";
  c.lineWidth = Math.max(1, 1.2 * S);
  const step = Math.max(24, Math.min(w, h) * 0.2);
  c.beginPath();
  for (let gx = x + step; gx < x + w; gx += step) {
    c.moveTo(gx, y);
    c.lineTo(gx, y + h);
  }
  for (let gy = y + step; gy < y + h; gy += step) {
    c.moveTo(x, gy);
    c.lineTo(x + w, gy);
  }
  c.stroke();

  // Center geometric frame & caption
  const cx = x + w * 0.5;
  const cy = y + h * 0.5;
  const iconR = Math.min(w, h) * 0.14;
  c.strokeStyle = `rgba(${rgb[0]},${rgb[1]},${rgb[2]},0.65)`;
  c.lineWidth = Math.max(1.5, 2.2 * S);
  c.beginPath();
  c.arc(cx, cy - iconR * 0.25, iconR, 0, Math.PI * 2);
  c.stroke();

  const label = String(o.label || alias || "STUDIO VISUAL")
    .replace(/[_-]+/g, " ")
    .toUpperCase()
    .slice(0, 24);
  const fSize = Math.max(11, Math.min(24 * S, w * 0.065));
  c.fillStyle = "rgba(248,250,252,0.92)";
  c.font = `700 ${Math.round(fSize)}px 'Plus Jakarta Sans', 'Inter', sans-serif`;
  c.textAlign = "center";
  c.textBaseline = "middle";
  c.fillText(label, cx, cy + iconR * 1.15);

  c.strokeStyle = "rgba(255,255,255,0.22)";
  c.lineWidth = Math.max(1, 1.5 * S);
  ui.rrect(c, x + 1, y + 1, w - 2, h - 2, rad);
  c.stroke();
  c.restore();
}

function drawProceduralVectorIconFallback(c, iconId, x, y, size, colorStr) {
  const idLower = String(iconId || "sparkles").toLowerCase();
  const cx = x + size * 0.5;
  const cy = y + size * 0.5;
  const r = size * 0.40;

  c.save();
  c.strokeStyle = colorStr || "#FFFFFF";
  c.fillStyle = colorStr || "#FFFFFF";
  c.lineWidth = Math.max(1.5, size * 0.085);
  c.lineCap = "round";
  c.lineJoin = "round";

  if (idLower.includes("shield") || idLower.includes("lock") || idLower.includes("security")) {
    c.beginPath();
    c.moveTo(cx, cy - r);
    c.lineTo(cx + r * 0.85, cy - r * 0.55);
    c.lineTo(cx + r * 0.85, cy + r * 0.15);
    c.quadraticCurveTo(cx + r * 0.85, cy + r * 0.85, cx, cy + r * 1.05);
    c.quadraticCurveTo(cx - r * 0.85, cy + r * 0.85, cx - r * 0.85, cy + r * 0.15);
    c.lineTo(cx - r * 0.85, cy - r * 0.55);
    c.closePath();
    c.stroke();
    // Checkmark inside shield
    c.beginPath();
    c.moveTo(cx - r * 0.32, cy + r * 0.02);
    c.lineTo(cx - r * 0.06, cy + r * 0.28);
    c.lineTo(cx + r * 0.38, cy - r * 0.18);
    c.stroke();
  } else if (idLower.includes("check") || idLower.includes("verify")) {
    c.beginPath();
    c.arc(cx, cy, r, 0, Math.PI * 2);
    c.stroke();
    c.beginPath();
    c.moveTo(cx - r * 0.42, cy + r * 0.02);
    c.lineTo(cx - r * 0.10, cy + r * 0.34);
    c.lineTo(cx + r * 0.45, cy - r * 0.26);
    c.stroke();
  } else if (idLower.includes("bolt") || idLower.includes("zap") || idLower.includes("flash")) {
    c.beginPath();
    c.moveTo(cx + r * 0.12, cy - r);
    c.lineTo(cx - r * 0.72, cy + r * 0.12);
    c.lineTo(cx - r * 0.05, cy + r * 0.12);
    c.lineTo(cx - r * 0.15, cy + r);
    c.lineTo(cx + r * 0.72, cy - r * 0.12);
    c.lineTo(cx + r * 0.05, cy - r * 0.12);
    c.closePath();
    c.stroke();
  } else if (idLower.includes("heart") || idLower.includes("like")) {
    c.beginPath();
    c.moveTo(cx, cy + r * 0.85);
    c.bezierCurveTo(cx - r * 1.2, cy + r * 0.1, cx - r * 0.95, cy - r * 0.85, cx, cy - r * 0.32);
    c.bezierCurveTo(cx + r * 0.95, cy - r * 0.85, cx + r * 1.2, cy + r * 0.1, cx, cy + r * 0.85);
    c.stroke();
  } else if (idLower.includes("globe") || idLower.includes("world") || idLower.includes("web")) {
    c.beginPath();
    c.arc(cx, cy, r, 0, Math.PI * 2);
    c.stroke();
    c.beginPath();
    c.ellipse(cx, cy, r * 0.48, r, 0, 0, Math.PI * 2);
    c.moveTo(cx - r, cy);
    c.lineTo(cx + r, cy);
    c.stroke();
  } else if (idLower.includes("play") || idLower.includes("video")) {
    c.beginPath();
    c.moveTo(cx - r * 0.45, cy - r * 0.65);
    c.lineTo(cx + r * 0.75, cy);
    c.lineTo(cx - r * 0.45, cy + r * 0.65);
    c.closePath();
    c.stroke();
  } else {
    // 4-point studio sparkle star
    c.beginPath();
    for (let i = 0; i < 8; i++) {
      const rad = i % 2 === 0 ? r : r * 0.34;
      const ang = (i * Math.PI) / 4 - Math.PI * 0.5;
      const px = cx + Math.cos(ang) * rad;
      const py = cy + Math.sin(ang) * rad;
      if (i === 0) c.moveTo(px, py);
      else c.lineTo(px, py);
    }
    c.closePath();
    c.stroke();
  }
  c.restore();
}

function drawProceduralLottieFallback(c, alias, x, y, w, h, progress, S, opts) {
  const o = opts || {};
  const u = clampNum(Number(progress !== undefined ? progress : 0), 0, 1);
  const cx = x + w * 0.5;
  const cy = y + h * 0.5;
  const maxR = Math.min(w, h) * 0.42;
  const accent = o.color || o.accentColor || "#38BDF8";
  const secondary = o.secondaryColor || "#E2E8F0";

  c.save();
  // Orbiting outer kinetic arc
  c.strokeStyle = accent;
  c.lineWidth = Math.max(2, maxR * 0.10);
  c.lineCap = "round";
  const startA = u * Math.PI * 2 - Math.PI * 0.5;
  const sweepA = Math.PI * (0.65 + 0.85 * Math.sin(u * Math.PI));
  c.beginPath();
  c.arc(cx, cy, maxR, startA, startA + sweepA);
  c.stroke();

  // Counter-rotating inner ring
  c.strokeStyle = secondary;
  c.globalAlpha *= 0.75;
  c.lineWidth = Math.max(1.5, maxR * 0.06);
  const innerA = -u * Math.PI * 2;
  c.beginPath();
  c.arc(cx, cy, maxR * 0.68, innerA, innerA + Math.PI * 1.15);
  c.stroke();

  // Pulsing geometric core star
  c.globalAlpha = 1;
  c.fillStyle = accent;
  const pulse = 0.78 + 0.22 * Math.sin(u * Math.PI * 2);
  const coreR = maxR * 0.38 * pulse;
  c.beginPath();
  for (let i = 0; i < 8; i++) {
    const rad = i % 2 === 0 ? coreR : coreR * 0.38;
    const ang = u * Math.PI + (i * Math.PI) / 4;
    const px = cx + Math.cos(ang) * rad;
    const py = cy + Math.sin(ang) * rad;
    if (i === 0) c.moveTo(px, py);
    else c.lineTo(px, py);
  }
  c.closePath();
  c.fill();
  c.restore();
}

// =======================================================
// 2D & TYPOGRAPHY HYBRID API (`online.*`)
// =======================================================
function makeOnline2DApi(targetCtx, W, H, S, t, p, ui, assets) {
  function drawPhoto(arg0, arg1, arg2, arg3, arg4, arg5, arg6) {
    let c = targetCtx;
    let alias, x, y, w, h, opts;
    if (arg0 && typeof arg0.drawImage === "function") {
      c = arg0;
      alias = arg1;
      x = Number(arg2 || 0);
      y = Number(arg3 || 0);
      w = Number(arg4 !== undefined ? arg4 : W);
      h = Number(arg5 !== undefined ? arg5 : H);
      opts = arg6 || {};
    } else {
      alias = arg0;
      x = Number(arg1 || 0);
      y = Number(arg2 || 0);
      w = Number(arg3 !== undefined ? arg3 : W);
      h = Number(arg4 !== undefined ? arg4 : H);
      opts = arg5 || {};
    }

    const key = String(alias || "").trim();
    const hit = __onlineAssetCache.photos.get(key) || __onlineAssetCache.photos.get(key.toLowerCase());
    if (hit && hit.img && hit.img.width > 0 && hit.img.height > 0) {
      const img = hit.img;
      const rad = opts.radius !== undefined ? Number(opts.radius) : 0;
      const fit = String(opts.fit || "cover").toLowerCase();
      const zoom = Math.max(0.1, Number(opts.zoom !== undefined ? opts.zoom : (opts.scale !== undefined ? opts.scale : 1.0)));

      c.save();
      if (opts.opacity !== undefined) {
        c.globalAlpha *= clampNum(Number(opts.opacity), 0, 1);
      }
      if (rad > 0) {
        ui.rrect(c, x, y, w, h, rad);
        c.clip();
      } else {
        c.beginPath();
        c.rect(x, y, w, h);
        c.clip();
      }

      const iw = img.naturalWidth || img.width;
      const ih = img.naturalHeight || img.height;
      const scale = (fit === "contain" ? Math.min(w / iw, h / ih) : Math.max(w / iw, h / ih)) * zoom;
      const dw = iw * scale;
      const dh = ih * scale;
      const dx = x + (w - dw) * (opts.alignX !== undefined ? Number(opts.alignX) : 0.5);
      const dy = y + (h - dh) * (opts.alignY !== undefined ? Number(opts.alignY) : 0.5);

      c.drawImage(img, dx, dy, dw, dh);

      if (opts.tint) {
        c.fillStyle = String(opts.tint);
        c.fillRect(x, y, w, h);
      }
      if (opts.borderColor) {
        c.strokeStyle = String(opts.borderColor);
        c.lineWidth = Number(opts.borderWidth || 2 * S);
        if (rad > 0) ui.rrect(c, x, y, w, h, rad);
        else c.strokeRect(x, y, w, h);
        c.stroke();
      }
      c.restore();
      return true;
    }

    // Check if local user media asset exists with the same alias before falling back to procedural card
    if (assets && typeof assets.has === "function" && assets.has(key)) {
      assets.draw(c, key, x, y, w, h, opts);
      return true;
    }

    // Fail-Soft Procedural Fallback (Invariant I4): 0 black screens
    drawProceduralPhotoFallbackCard(c, key, x, y, w, h, S, t, ui, opts);
    return false;
  }

  function drawIcon(arg0, arg1, arg2, arg3, arg4, arg5, arg6) {
    let c = targetCtx;
    let iconId, x, y, size, colorOrOpts, maybeOpts;
    if (arg0 && typeof arg0.drawImage === "function") {
      c = arg0;
      iconId = arg1;
      x = Number(arg2 || 0);
      y = Number(arg3 || 0);
      size = Number(arg4 || 48 * S);
      colorOrOpts = arg5;
      maybeOpts = arg6;
    } else {
      iconId = arg0;
      x = Number(arg1 || 0);
      y = Number(arg2 || 0);
      size = Number(arg3 || 48 * S);
      colorOrOpts = arg4;
      maybeOpts = arg5;
    }

    const opts = (typeof colorOrOpts === "object" && colorOrOpts !== null) ? colorOrOpts : (maybeOpts || {});
    const colorStr = typeof colorOrOpts === "string" ? colorOrOpts : (opts.color || "#FFFFFF");
    const key = String(iconId || "").trim().toLowerCase();
    const hit = __onlineAssetCache.icons.get(key);

    if (hit && hit.img && hit.img.width > 0) {
      const sz = Math.max(4, Math.round(size));
      c.save();
      if (opts.opacity !== undefined) c.globalAlpha *= clampNum(Number(opts.opacity), 0, 1);

      if (colorStr && typeof makeCanvas === "function") {
        const cacheKey = `${key}|${sz}|${colorStr}`;
        let tinted = __onlineAssetCache.tintedIconCanvases.get(cacheKey);
        if (!tinted) {
          tinted = makeCanvas(sz, sz);
          const tc = tinted.getContext("2d");
          if (tc) {
            tc.clearRect(0, 0, sz, sz);
            tc.drawImage(hit.img, 0, 0, sz, sz);
            tc.globalCompositeOperation = "source-in";
            tc.fillStyle = colorStr;
            tc.fillRect(0, 0, sz, sz);
          }
          if (__onlineAssetCache.tintedIconCanvases.size >= 96) {
            const firstK = __onlineAssetCache.tintedIconCanvases.keys().next().value;
            __onlineAssetCache.tintedIconCanvases.delete(firstK);
          }
          __onlineAssetCache.tintedIconCanvases.set(cacheKey, tinted);
        }
        c.drawImage(tinted, x, y, size, size);
      } else {
        c.drawImage(hit.img, x, y, size, size);
      }
      c.restore();
      return true;
    }

    // Fail-Soft Procedural Vector Icon Fallback (Invariant I4)
    drawProceduralVectorIconFallback(c, key, x, y, size, colorStr);
    return false;
  }

  function font(familyName, weightOrCategory, maybeCategory) {
    const clean = String(familyName || "Plus Jakarta Sans").replace(/['";]/g, "").trim() || "Plus Jakarta Sans";
    const catHint = typeof weightOrCategory === "string" ? weightOrCategory : (maybeCategory || "");
    const lower = (clean + " " + catHint).toLowerCase();

    if (lower.includes("mono") || lower.includes("code") || lower.includes("courier")) {
      return `'${clean}', 'JetBrains Mono', monospace`;
    }
    if (
      lower.includes("serif") ||
      lower.includes("playfair") ||
      lower.includes("cinzel") ||
      lower.includes("cormorant") ||
      lower.includes("bodoni") ||
      lower.includes("fraunces") ||
      lower.includes("lora") ||
      lower.includes("merriweather")
    ) {
      return `'${clean}', 'Playfair Display', 'Instrument Serif', Georgia, serif`;
    }
    return `'${clean}', 'Plus Jakarta Sans', 'Inter', sans-serif`;
  }

  function fontSpec(arg0, arg1, arg2, arg3) {
    // Support both canonical fontSpec(sizePx, familyName, weight, style)
    // and alternate fontSpec(familyName, weight, sizePx, fallback)
    if (typeof arg0 === "string" && typeof arg2 === "number") {
      const fam = arg0;
      const w = arg1 !== undefined ? String(arg1) : "700";
      const px = Math.max(8, Math.round(Number(arg2 || 36)));
      return `${w} ${px}px ${font(fam, arg3)}`;
    }
    const w = arg2 !== undefined ? String(arg2) : "700";
    const st = arg3 ? `${String(arg3)} ` : "";
    const px = Math.max(8, Math.round(Number(arg0 || 36)));
    return `${st}${w} ${px}px ${font(arg1)}`;
  }

  function drawLottie(arg0, arg1, arg2, arg3, arg4, arg5, arg6, arg7) {
    let c = targetCtx;
    let alias, x, y, w, h, prog, opts;
    if (arg0 && typeof arg0.drawImage === "function") {
      c = arg0;
      alias = arg1;
      x = Number(arg2 || 0);
      y = Number(arg3 || 0);
      w = Number(arg4 || 200 * S);
      h = Number(arg5 || 200 * S);
      prog = arg6 !== undefined ? Number(arg6) : p;
      opts = arg7 || {};
    } else {
      alias = arg0;
      x = Number(arg1 || 0);
      y = Number(arg2 || 0);
      w = Number(arg3 || 200 * S);
      h = Number(arg4 || 200 * S);
      prog = arg5 !== undefined ? Number(arg5) : p;
      opts = arg6 || {};
    }

    const key = String(alias || "").trim();
    const hit = __onlineAssetCache.lotties.get(key) || __onlineAssetCache.lotties.get(key.toLowerCase());
    if (
      hit &&
      hit.data &&
      typeof window !== "undefined" &&
      window.StudioLottiePlayer &&
      typeof window.StudioLottiePlayer.renderToCanvas === "function"
    ) {
      const ok = window.StudioLottiePlayer.renderToCanvas(c, hit.data, prog, x, y, w, h, opts);
      if (ok) return true;
    }

    // Fail-Soft Procedural Kinetic Vector Fallback (Invariant I4)
    drawProceduralLottieFallback(c, key, x, y, w, h, prog, S, opts);
    return false;
  }

  function isReady(keyOrAlias) {
    const k = String(keyOrAlias || "").trim();
    const kl = k.toLowerCase();
    return (
      __onlineAssetCache.photos.has(k) ||
      __onlineAssetCache.photos.has(kl) ||
      __onlineAssetCache.icons.has(kl) ||
      __onlineAssetCache.lotties.has(k) ||
      __onlineAssetCache.lotties.has(kl) ||
      __onlineAssetCache.pbrMaps.has(kl) ||
      __onlineAssetCache.gltfScenes.has(kl) ||
      (kl === "hdri" && __onlineAssetCache.hdriTextures.has("default"))
    );
  }

  function photo(arg0, arg1, arg2, arg3, arg4, arg5, arg6) {
    // Dual-mode support:
    // 1. Canvas 2D draw call: online.photo(ctx, alias, x, y, w, h, opts) or online.photo(alias, x, y, w, h, opts)
    // 2. URL / DataURI resolver in Remotion TSX / DOM when called with 1 argument: online.photo("hero_bg")
    if (arguments.length === 1 && typeof arg0 === "string") {
      const key = String(arg0 || "").trim();
      const hit = __onlineAssetCache.photos.get(key) || __onlineAssetCache.photos.get(key.toLowerCase());
      if (hit && hit.url) return String(hit.url);
      if (typeof window !== "undefined" && window.Remotion && typeof window.Remotion.staticFile === "function") {
        return window.Remotion.staticFile(key);
      }
      return key;
    }
    return drawPhoto(arg0, arg1, arg2, arg3, arg4, arg5, arg6);
  }

  function icon(arg0, arg1, arg2, arg3, arg4, arg5, arg6) {
    // Dual-mode support:
    // 1. Canvas 2D draw call: online.icon(ctx, "lucide:sparkles", x, y, size, color)
    // 2. URL / DataURI resolver in Remotion TSX / DOM when called with 1 argument: online.icon("lucide:sparkles")
    if (arguments.length === 1 && typeof arg0 === "string") {
      const key = String(arg0 || "").trim().toLowerCase();
      const hit = __onlineAssetCache.icons.get(key);
      if (hit && hit.url) return String(hit.url);
      if (typeof window !== "undefined" && window.Remotion && typeof window.Remotion.staticFile === "function") {
        return window.Remotion.staticFile(key);
      }
      return key;
    }
    return drawIcon(arg0, arg1, arg2, arg3, arg4, arg5, arg6);
  }

  function lottie(arg0, arg1, arg2, arg3, arg4, arg5, arg6, arg7) {
    return drawLottie(arg0, arg1, arg2, arg3, arg4, arg5, arg6, arg7);
  }

  return Object.freeze({
    drawPhoto,
    photo,
    drawIcon,
    icon,
    font,
    fontSpec,
    drawLottie,
    lottie,
    isReady,
    isOnlineMode: () => __onlineAssetCache.isOnlineModeActive,
    getFallbacks: () => __onlineAssetCache.fallbacks.slice()
  });
}

// Ensure global `window.online` is available even in DOM-based Remotion TSX mode before any canvas sample runs
if (typeof window !== "undefined" && !window.online) {
  window.online = makeOnline2DApi(null, 1080, 1920, 1, 0, 0, null, null);
}

// =======================================================
// 3D HYBRID API (`studio3D.online.*` & `sc.online.*`)
// =======================================================
function inferOfflinePbrPresetName(materialId) {
  const id = String(materialId || "").toLowerCase();
  if (id.includes("marble") || id.includes("granite") || id.includes("terrazzo")) return "marble";
  if (id.includes("wood") || id.includes("plank") || id.includes("oak") || id.includes("walnut") || id.includes("bark")) return "wood";
  if (id.includes("gold")) return "gold";
  if (id.includes("brass") || id.includes("copper") || id.includes("bronze")) return "brass";
  if (id.includes("chrome") || id.includes("steel") || id.includes("silver") || id.includes("metal")) return "chrome";
  if (id.includes("fabric") || id.includes("cloth") || id.includes("leather") || id.includes("velvet") || id.includes("denim")) return "fabric";
  if (id.includes("moss") || id.includes("grass") || id.includes("leaf")) return "moss";
  if (id.includes("soil") || id.includes("mud") || id.includes("sand") || id.includes("dirt") || id.includes("earth")) return "soil";
  if (id.includes("glass") || id.includes("ice")) return "glass";
  if (id.includes("concrete") || id.includes("plaster") || id.includes("asphalt")) return "concrete";
  if (id.includes("rock") || id.includes("stone") || id.includes("brick") || id.includes("cobble") || id.includes("slate")) return "stone";
  return "clay";
}

function createProcedural3DModelFallback(threeScene, aliasOrId, opts, enableShadows, t) {
  if (!threeScene || typeof THREE === "undefined") return null;
  const o = opts || {};
  const pos = Array.isArray(o.pos) ? o.pos : [0, 0, 0];
  const rot = Array.isArray(o.rot) ? o.rot : [0, 0, 0];
  const sc = typeof o.scale === "number" ? [o.scale, o.scale, o.scale] : (Array.isArray(o.scale) ? o.scale : [1, 1, 1]);

  const group = new THREE.Group();
  group.name = "procedural_fallback_" + String(aliasOrId || "model");

  const pedestalMat = createPbrMaterial("marble", { color: "#E6E4DC", roughness: 0.28 });
  const heroMat = o.material && o.material.isMaterial
    ? o.material
    : createPbrMaterial(o.preset || "gold", { color: o.color || "#DFB24E", roughness: 0.22, metalness: 0.90 });
  const accentMat = createPbrMaterial("chrome", { color: "#CBD5E1", roughness: 0.18 });

  // Stepped circular plinth resting on Y=0
  const baseCyl = new THREE.Mesh(
    getPooledThreeGeo("fb_plinth_base", () => new THREE.CylinderGeometry(1.05, 1.15, 0.24, 32)),
    pedestalMat
  );
  baseCyl.position.y = 0.12;
  baseCyl.castShadow = enableShadows;
  baseCyl.receiveShadow = enableShadows;
  group.add(baseCyl);

  // Hero sculptural torus knot / artifact
  const knotGeo = getPooledThreeGeo("fb_torus_knot", () => new THREE.TorusKnotGeometry(0.62, 0.18, 64, 16));
  const knotMesh = new THREE.Mesh(knotGeo, heroMat);
  knotMesh.position.y = 1.22;
  knotMesh.rotation.y = (t || 0) * 0.45;
  knotMesh.castShadow = enableShadows;
  knotMesh.receiveShadow = enableShadows;
  group.add(knotMesh);

  // Orbiting gimbal ring
  const ringGeo = getPooledThreeGeo("fb_gimbal_ring", () => new THREE.TorusGeometry(0.96, 0.035, 12, 48));
  const ringMesh = new THREE.Mesh(ringGeo, accentMat);
  ringMesh.position.y = 1.22;
  ringMesh.rotation.x = 0.55;
  ringMesh.rotation.z = -(t || 0) * 0.3;
  ringMesh.castShadow = enableShadows;
  group.add(ringMesh);

  group.position.set(pos[0] || 0, pos[1] || 0, pos[2] || 0);
  group.rotation.set(rot[0] || 0, rot[1] || 0, rot[2] || 0);
  group.scale.set(sc[0] || 1, sc[1] || 1, sc[2] || 1);

  threeScene.add(group);
  return group;
}

function makeStudio3DOnlineApi(defaultSceneWrapper, defaultThreeScene, rendererOrGetter, enableShadows, t) {
  function getActiveRenderer() {
    if (typeof rendererOrGetter === "function") return rendererOrGetter() || __threeRenderer || null;
    return rendererOrGetter || __threeRenderer || null;
  }

  function resolveSceneAndWrapper(arg0) {
    if (arg0 && typeof arg0 === "object" && (arg0.isScene || arg0.scene)) {
      return {
        wrapper: arg0.scene ? arg0 : defaultSceneWrapper,
        threeScene: arg0.isScene ? arg0 : arg0.scene
      };
    }
    return {
      wrapper: defaultSceneWrapper,
      threeScene: defaultThreeScene || (defaultSceneWrapper && defaultSceneWrapper.scene) || __threeScene
    };
  }

  function setHDRI(arg0, arg1, arg2) {
    let hdriId, opts, target;
    if (typeof arg0 === "string" || arg0 === undefined || arg0 === null) {
      target = resolveSceneAndWrapper(null);
      hdriId = arg0;
      opts = arg1 || {};
    } else {
      target = resolveSceneAndWrapper(arg0);
      hdriId = arg1;
      opts = arg2 || {};
    }

    const sc = target.threeScene;
    const wrapper = target.wrapper;
    const activeRenderer = getActiveRenderer();
    if (!sc || typeof THREE === "undefined") return false;

    const entry = __onlineAssetCache.hdriTextures.get("default");
    if (entry && entry.rawTex) {
      let envTex = entry.pmremTex;
      if (!envTex && activeRenderer && typeof THREE.PMREMGenerator === "function") {
        try {
          const pmrem = new THREE.PMREMGenerator(activeRenderer);
          if (typeof pmrem.compileEquirectangularShader === "function") {
            pmrem.compileEquirectangularShader();
          }
          const rt = pmrem.fromEquirectangular(entry.rawTex);
          pmrem.dispose();
          envTex = rt ? rt.texture : entry.rawTex;
          entry.pmremTex = envTex;
        } catch (_) {
          envTex = entry.rawTex;
        }
      } else if (!envTex) {
        envTex = entry.rawTex;
      }

      sc.environment = envTex;
      if (opts.background === true) {
        sc.background = entry.rawTex;
      }
      if (activeRenderer && opts.exposure !== undefined && typeof configureRendererColorPipeline === "function") {
        configureRendererColorPipeline(activeRenderer, {
          mode: "pbr",
          exposure: clampNum(Number(opts.exposure), 0.35, 1.8)
        });
      }
      return true;
    }

    // Fail-Soft Procedural Lighting Fallback (Invariant I4): 0 black screens
    const fallbackPreset = opts.fallbackPreset || "apple_keynote";
    if (wrapper && typeof wrapper.addLightingPreset === "function") {
      wrapper.addLightingPreset(fallbackPreset, opts);
    } else if (activeRenderer) {
      sc.environment = getSharedStudioEnvMap(activeRenderer);
    }
    return false;
  }

  function loadPBR(materialId, opts) {
    ensureThreeLoaded();
    const o = opts || {};
    const key = String(materialId || "marble").trim().toLowerCase();
    const hit = __onlineAssetCache.pbrMaps.get(key);

    if (hit && hit.diffuseTex && typeof THREE !== "undefined") {
      const rep = Number(o.repeat !== undefined ? o.repeat : (o.scale !== undefined ? o.scale : 1));
      [hit.diffuseTex, hit.roughnessTex, hit.normalTex].forEach((tx) => {
        if (tx && tx.repeat) {
          tx.repeat.set(rep, rep);
        }
      });

      const matParams = {
        color: o.color || "#FFFFFF",
        map: hit.diffuseTex,
        roughness: clampNum(o.roughness !== undefined ? Number(o.roughness) : 0.72, 0.04, 1.0),
        metalness: clampNum(o.metalness !== undefined ? Number(o.metalness) : 0.08, 0.0, 1.0),
        envMapIntensity: clampNum(
          o.envMapIntensity !== undefined ? Number(o.envMapIntensity) : STUDIO3D_CALIBRATION.PBR_ENV_INTENSITY,
          0.0,
          1.4
        )
      };
      if (hit.roughnessTex) {
        matParams.roughnessMap = hit.roughnessTex;
      }
      if (hit.normalTex) {
        matParams.normalMap = hit.normalTex;
        if (o.normalScale !== undefined && typeof THREE.Vector2 === "function") {
          const ns = Number(o.normalScale);
          matParams.normalScale = new THREE.Vector2(ns, ns);
        }
      }
      return new THREE.MeshStandardMaterial(matParams);
    }

    // Fail-Soft Procedural PBR Material Fallback (Invariant I4)
    const fallbackPreset = o.fallbackPreset || inferOfflinePbrPresetName(key);
    return createPbrMaterial(fallbackPreset, o);
  }

  function addModel(arg0, arg1, arg2) {
    let aliasOrId, opts, target;
    if (typeof arg0 === "string") {
      target = resolveSceneAndWrapper(null);
      aliasOrId = arg0;
      opts = arg1 || {};
    } else {
      target = resolveSceneAndWrapper(arg0);
      aliasOrId = arg1;
      opts = arg2 || {};
    }

    const sc = target.threeScene;
    if (!sc || typeof THREE === "undefined") return null;

    const key = String(aliasOrId || "").trim().toLowerCase();
    const hit = __onlineAssetCache.gltfScenes.get(key);
    const o = opts || {};

    if (hit && hit.rootGroup) {
      const cloned = hit.rootGroup.clone(true);
      const wrapperGroup = new THREE.Group();
      wrapperGroup.name = "online_model_" + key;

      // Auto-normalize bounding box scale so downloaded Poly Haven models fit studio coordinates predictably
      if (o.normalize !== false && typeof THREE.Box3 === "function") {
        try {
          const box = new THREE.Box3().setFromObject(cloned);
          const sz = new THREE.Vector3();
          const center = new THREE.Vector3();
          box.getSize(sz);
          box.getCenter(center);
          const maxDim = Math.max(sz.x, sz.y, sz.z);
          if (maxDim > 0.0001 && isFinite(maxDim)) {
            const targetSize = Number(o.targetSize !== undefined ? o.targetSize : 2.6);
            const normScale = targetSize / maxDim;
            cloned.scale.multiplyScalar(normScale);
            cloned.position.set(
              -center.x * normScale,
              -box.min.y * normScale,
              -center.z * normScale
            );
          }
        } catch (_) {}
      }

      cloned.traverse((node) => {
        if (node && node.isMesh) {
          node.castShadow = enableShadows && o.castShadow !== false;
          node.receiveShadow = enableShadows && o.receiveShadow !== false;
          if (o.material && o.material.isMaterial) {
            node.material = o.material;
          }
        }
      });

      wrapperGroup.add(cloned);

      const pos = Array.isArray(o.pos) ? o.pos : [0, 0, 0];
      const rot = Array.isArray(o.rot) ? o.rot : [0, 0, 0];
      const scaleArr = typeof o.scale === "number"
        ? [o.scale, o.scale, o.scale]
        : (Array.isArray(o.scale) ? o.scale : [1, 1, 1]);

      wrapperGroup.position.set(pos[0] || 0, pos[1] || 0, pos[2] || 0);
      wrapperGroup.rotation.set(rot[0] || 0, rot[1] || 0, rot[2] || 0);
      wrapperGroup.scale.set(scaleArr[0] || 1, scaleArr[1] || 1, scaleArr[2] || 1);

      sc.add(wrapperGroup);
      return wrapperGroup;
    }

    // Fail-Soft Procedural 3D Sculpture Fallback (Invariant I4): 0 black screens
    return createProcedural3DModelFallback(sc, key, o, enableShadows, t);
  }

  return Object.freeze({
    setHDRI,
    loadHDRI: setHDRI,
    loadPBR,
    addModel,
    loadModel: addModel
  });
}
