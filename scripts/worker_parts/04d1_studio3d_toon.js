// =======================================================
// STUDIO3D v3.1 — STYLIZED TOON SHADING, INK OUTLINES, EDGE LINES,
// BLOB SHADOW & ORGANIC/SOFT GEOMETRY BUILDERS (Phase 1 + Phase 2)
// =======================================================

const __toonGradientCache = new Map();
const __toonOutlineMatCache = new Map();
const __blobShadowTexCache = new Map();
const __monsteraTexCache = new Map();

function invalidateToonCaches() {
  __toonGradientCache.forEach((tex) => { try { tex && tex.dispose && tex.dispose(); } catch (_) {} });
  __toonOutlineMatCache.forEach((mat) => { try { mat && mat.dispose && mat.dispose(); } catch (_) {} });
  __blobShadowTexCache.forEach((tex) => { try { tex && tex.dispose && tex.dispose(); } catch (_) {} });
  __monsteraTexCache.forEach((tex) => { try { tex && tex.dispose && tex.dispose(); } catch (_) {} });
  __toonGradientCache.clear();
  __toonOutlineMatCache.clear();
  __blobShadowTexCache.clear();
  __monsteraTexCache.clear();
}

if (typeof __sceneResourceTracker !== "undefined" && __sceneResourceTracker) {
  __sceneResourceTracker.registerCacheInvalidator("studio3d_toon", invalidateToonCaches);
}

function getToonGradientTexture(stepsInput) {
  const steps = clampNum(Math.round(Number(stepsInput) || 3), 2, 5);
  let tex = __toonGradientCache.get(steps);
  if (tex) return tex;

  // Top band capped <= 0.95 (242/255) so toon highlights never clip to pure white
  const presets = {
    2: [118, 238],
    3: [96, 174, 240],
    4: [76, 134, 194, 242],
    5: [64, 112, 162, 206, 242]
  };
  const vals = presets[steps] || presets[3];
  const data = new Uint8Array(vals.length * 4);
  for (let i = 0; i < vals.length; i++) {
    const v = vals[i];
    data[i * 4] = v;
    data[i * 4 + 1] = v;
    data[i * 4 + 2] = v;
    data[i * 4 + 3] = 255;
  }
  tex = new THREE.DataTexture(data, vals.length, 1, THREE.RGBAFormat);
  tex.minFilter = THREE.NearestFilter;
  tex.magFilter = THREE.NearestFilter;
  tex.generateMipmaps = false;
  tex.wrapS = THREE.ClampToEdgeWrapping;
  tex.wrapT = THREE.ClampToEdgeWrapping;
  applyLinearTexEncoding(tex);
  tex.needsUpdate = true;
  __toonGradientCache.set(steps, tex);
  return tex;
}

// Creates a calibrated 3-band / 4-band MeshToonMaterial with cool/warm shadow tint & subtle rim
function createToonMaterial(colorInput, opts) {
  if (!ensureThreeLoaded()) return null;
  let colVal = colorInput;
  let o = opts || {};
  if (colorInput && typeof colorInput === "object" && !colorInput.isColor) {
    o = colorInput;
    colVal = o.color || "#D8D4CC";
  }
  const safeHex = clampAlbedoHex(colVal !== undefined ? colVal : "#D8D4CC", { allowBright: !!o.allowBright });
  const steps = clampNum(Math.round(Number(o.steps) || 3), 2, 5);
  const gradMap = getToonGradientTexture(steps);

  const shadowTintHex = o.shadowTint || "#2A3554";
  const rimColHex = o.rimColor || "#DCEBFF";
  const rimStrength = clampNum(o.rimStrength !== undefined ? Number(o.rimStrength) : 0.18, 0, 0.35);
  const rimPower = clampNum(o.rimPower !== undefined ? Number(o.rimPower) : 3.2, 1.2, 8.0);
  const shadowMix = clampNum(o.shadowTintStrength !== undefined ? Number(o.shadowTintStrength) : 0.24, 0, 0.55);

  const matParams = {
    color: o.map ? "#FFFFFF" : safeHex,
    gradientMap: gradMap,
    transparent: !!o.transparent,
    opacity: o.opacity !== undefined ? clampNum(o.opacity, 0, 1) : 1,
    side: o.side !== undefined ? o.side : THREE.FrontSide
  };
  if (o.map) {
    applyColorTexEncoding(o.map);
    matParams.map = o.map;
    if (o.color) matParams.color = safeHex;
  }
  if (o.alphaMap) {
    applyLinearTexEncoding(o.alphaMap);
    matParams.alphaMap = o.alphaMap;
  }
  if (o.alphaTest !== undefined) matParams.alphaTest = clampNum(o.alphaTest, 0, 1);
  if (o.emissive) {
    matParams.emissive = new THREE.Color(o.emissive);
    matParams.emissiveIntensity = clampNum(o.emissiveIntensity !== undefined ? o.emissiveIntensity : 0.4, 0, 1.4);
  }

  const mat = new THREE.MeshToonMaterial(matParams);
  mat.userData = Object.assign({}, mat.userData, {
    isToon: true,
    steps,
    allowBright: !!o.allowBright,
    noEnvMap: true
  });

  // Inject subtle cool/warm shadow tint & controlled Fresnel rim light (r149 MeshToonMaterial safe)
  const shCol = new THREE.Color(shadowTintHex);
  const rmCol = new THREE.Color(rimColHex);
  mat.onBeforeCompile = (shader) => {
    shader.uniforms.uToonShadowTint = { value: shCol };
    shader.uniforms.uToonShadowMix = { value: shadowMix };
    shader.uniforms.uToonRimColor = { value: rmCol };
    shader.uniforms.uToonRimStrength = { value: rimStrength };
    shader.uniforms.uToonRimPower = { value: rimPower };

    shader.fragmentShader =
      "uniform vec3 uToonShadowTint;\n" +
      "uniform float uToonShadowMix;\n" +
      "uniform vec3 uToonRimColor;\n" +
      "uniform float uToonRimStrength;\n" +
      "uniform float uToonRimPower;\n" +
      shader.fragmentShader;

    shader.fragmentShader = shader.fragmentShader.replace(
      "#include <dithering_fragment>",
      `
      float toonLuma = dot(gl_FragColor.rgb, vec3(0.2126, 0.7152, 0.0722));
      float shadowFactor = clamp(1.0 - smoothstep(0.12, 0.48, toonLuma), 0.0, 1.0);
      gl_FragColor.rgb = mix(gl_FragColor.rgb, gl_FragColor.rgb * (vec3(0.72) + uToonShadowTint * 0.55), shadowFactor * uToonShadowMix);
      #ifdef USE_NORMAL
      #endif
      vec3 toonViewDir = normalize(vViewPosition);
      vec3 toonNorm = normalize(normal);
      float rimTerm = pow(1.0 - clamp(abs(dot(toonNorm, toonViewDir)), 0.0, 1.0), uToonRimPower);
      float rimBand = smoothstep(0.45, 0.62, rimTerm);
      gl_FragColor.rgb = min(gl_FragColor.rgb + uToonRimColor * (rimBand * uToonRimStrength), vec3(0.95));
      #include <dithering_fragment>
      `
    );
  };
  mat.customProgramCacheKey = () => "toon_v31_" + steps + "_" + shadowTintHex + "_" + rimColHex + "_" + Math.round(rimStrength * 100);
  return mat;
}

// =======================================================
// MERGED SMOOTH-NORMAL INVERTED-HULL OUTLINE (GAPLESS CORNERS)
// =======================================================
function computeMergedSmoothNormals(geometry) {
  if (!geometry || !geometry.attributes || !geometry.attributes.position) return null;
  const pos = geometry.attributes.position;
  const norm = geometry.attributes.normal;
  const count = pos.count;
  const smooth = new Float32Array(count * 3);

  // Group vertices sharing the same quantized 3D position to average split face normals
  const buckets = new Map();
  const q = 10000;
  for (let i = 0; i < count; i++) {
    const kx = Math.round(pos.getX(i) * q);
    const ky = Math.round(pos.getY(i) * q);
    const kz = Math.round(pos.getZ(i) * q);
    const key = kx + "," + ky + "," + kz;
    let acc = buckets.get(key);
    if (!acc) {
      acc = [0, 0, 0, []];
      buckets.set(key, acc);
    }
    const nx = norm ? norm.getX(i) : 0;
    const ny = norm ? norm.getY(i) : 1;
    const nz = norm ? norm.getZ(i) : 0;
    acc[0] += nx;
    acc[1] += ny;
    acc[2] += nz;
    acc[3].push(i);
  }

  buckets.forEach((acc) => {
    let ax = acc[0], ay = acc[1], az = acc[2];
    const len = Math.hypot(ax, ay, az);
    if (len > 1e-6) {
      ax /= len;
      ay /= len;
      az /= len;
    } else {
      ax = 0; ay = 1; az = 0;
    }
    const indices = acc[3];
    for (let j = 0; j < indices.length; j++) {
      const idx = indices[j] * 3;
      smooth[idx] = ax;
      smooth[idx + 1] = ay;
      smooth[idx + 2] = az;
    }
  });
  return smooth;
}

function getOutlineGeometryWithSmoothNormals(srcGeo) {
  if (!srcGeo || !srcGeo.attributes || !srcGeo.attributes.position) return null;
  if (!srcGeo.attributes.normal && typeof srcGeo.computeVertexNormals === "function") {
    srcGeo.computeVertexNormals();
  }
  if (!srcGeo.attributes.smoothNormal) {
    const smoothArr = computeMergedSmoothNormals(srcGeo);
    if (smoothArr) {
      srcGeo.setAttribute("smoothNormal", new THREE.BufferAttribute(smoothArr, 3));
    }
  }
  return srcGeo;
}

function createOutlineShaderMaterial(opts, W, H) {
  const o = opts || {};
  const colorHex = o.color || "#111318";
  const mode = String(o.mode || "screen").toLowerCase() === "world" ? 1.0 : 0.0;
  // Default 3px @ 1080p baseline, scaled cleanly for preview resolutions
  const refScale = Math.max(0.4, Math.min(W || 1080, H || 1920) / 1080);
  const widthPx = clampNum((o.widthPx !== undefined ? Number(o.widthPx) : 3.0) * refScale, 0.5, 16.0);
  const worldWidth = clampNum(o.worldWidth !== undefined ? Number(o.worldWidth) : 0.028, 0.002, 0.35);
  const taper = clampNum(o.taper !== undefined ? Number(o.taper) : 0.15, 0.0, 0.85);
  const opacity = clampNum(o.opacity !== undefined ? Number(o.opacity) : 1.0, 0.05, 1.0);

  const mat = new THREE.ShaderMaterial({
    side: THREE.BackSide,
    depthWrite: true,
    transparent: opacity < 0.99,
    toneMapped: false,
    fog: false,
    polygonOffset: true,
    polygonOffsetFactor: 1.5,
    polygonOffsetUnits: 1.5,
    uniforms: {
      uOutlineColor: { value: new THREE.Color(colorHex) },
      uOpacity: { value: opacity },
      uResolution: { value: new THREE.Vector2(Math.max(1, W || 1080), Math.max(1, H || 1920)) },
      uWidthPx: { value: widthPx },
      uWorldWidth: { value: worldWidth },
      uMode: { value: mode },
      uTaper: { value: taper }
    },
    vertexShader: `
      attribute vec3 smoothNormal;
      uniform vec2 uResolution;
      uniform float uWidthPx;
      uniform float uWorldWidth;
      uniform float uMode;
      uniform float uTaper;

      void main() {
        vec3 nObj = length(smoothNormal) > 0.001 ? normalize(smoothNormal) : normalize(normal);
        if (uMode > 0.5) {
          vec3 displaced = position + nObj * uWorldWidth;
          gl_Position = projectionMatrix * modelViewMatrix * vec4(displaced, 1.0);
        } else {
          vec4 mvPos = modelViewMatrix * vec4(position, 1.0);
          vec4 clipPos = projectionMatrix * mvPos;
          vec3 viewNorm = normalize(normalMatrix * nObj);
          vec4 clipNorm = projectionMatrix * vec4(viewNorm, 0.0);
          vec2 screenDir = clipNorm.xy;
          float sLen = length(screenDir);
          if (sLen > 1e-5) {
            screenDir /= sLen;
          } else {
            screenDir = vec2(0.0, 1.0);
          }
          // Distance taper keeps far silhouettes crisp without bloating
          float dist = max(1.0, -mvPos.z);
          float distScale = mix(1.0, clamp(7.0 / dist, 0.55, 1.15), uTaper);
          vec2 ndcOffset = screenDir * ((uWidthPx * distScale * 2.0) / max(uResolution, vec2(1.0)));
          clipPos.xy += ndcOffset * clipPos.w;
          // Tiny depth bias back prevents z-fighting on thin silhouettes
          clipPos.z += 0.00015 * clipPos.w;
          gl_Position = clipPos;
        }
      }
    `,
    fragmentShader: `
      uniform vec3 uOutlineColor;
      uniform float uOpacity;
      void main() {
        gl_FragColor = vec4(uOutlineColor, uOpacity);
      }
    `
  });
  mat.userData = { isOutlineMat: true, __ephemeralMat: true };
  return mat;
}

function shouldSkipOutlineForObject(obj) {
  if (!obj || !obj.isMesh) return true;
  if (obj.isInstancedMesh) {
    studio3DWarn("W202", "studio3D.addOutline skipped InstancedMesh (not supported on instanced batches; mark userData.noOutline=true to silence).");
    return true;
  }
  if (obj.userData && (
    obj.userData.noOutline ||
    obj.userData.isOutline ||
    obj.userData.isEdgeLines ||
    obj.userData.isBlobShadow ||
    obj.userData.isFacePatch ||
    obj.userData.isSky ||
    obj.userData.isGround ||
    obj.userData.isShadowCatcher
  )) return true;
  const mat = Array.isArray(obj.material) ? obj.material[0] : obj.material;
  if (!mat) return true;
  if (mat.isShaderMaterial && !mat.userData?.allowOutline) return true;
  if (mat.transparent && (mat.opacity === undefined || mat.opacity < 0.92)) return true;
  if (mat.alphaMap || (mat.alphaTest !== undefined && mat.alphaTest > 0.01)) return true;
  return false;
}

function addOutlineToObject(meshOrGroup, opts, W, H) {
  if (!meshOrGroup || !ensureThreeLoaded()) return [];
  const o = opts || {};
  const created = [];
  const targets = [];

  if (meshOrGroup.isMesh) {
    targets.push(meshOrGroup);
  } else if (typeof meshOrGroup.traverse === "function") {
    meshOrGroup.traverse((child) => {
      if (child.isMesh) targets.push(child);
    });
  }

  for (let i = 0; i < targets.length; i++) {
    const mesh = targets[i];
    if (shouldSkipOutlineForObject(mesh)) continue;
    // Idempotency: remove existing auto-outline child before re-adding
    for (let c = mesh.children.length - 1; c >= 0; c--) {
      const ch = mesh.children[c];
      if (ch && ch.userData && ch.userData.isOutline) {
        if (ch.material && ch.material.dispose) ch.material.dispose();
        mesh.remove(ch);
      }
    }
    const geo = getOutlineGeometryWithSmoothNormals(mesh.geometry);
    if (!geo) continue;
    const outlineMat = createOutlineShaderMaterial(o, W, H);
    const hull = new THREE.Mesh(geo, outlineMat);
    hull.name = (mesh.name || "mesh") + "_outline";
    hull.castShadow = false;
    hull.receiveShadow = false;
    hull.frustumCulled = mesh.frustumCulled;
    hull.userData = { isOutline: true, noOutline: true, __ephemeralMat: true };
    mesh.add(hull);
    created.push(hull);
  }
  return created;
}

function disposeOutlinesInRoot(rootObj) {
  if (!rootObj || typeof rootObj.traverse !== "function") return 0;
  const toRemove = [];
  rootObj.traverse((child) => {
    if (child && child.userData && child.userData.isOutline) {
      toRemove.push(child);
    }
  });
  for (let i = 0; i < toRemove.length; i++) {
    const ch = toRemove[i];
    if (ch.parent) ch.parent.remove(ch);
    if (ch.material && typeof ch.material.dispose === "function") ch.material.dispose();
  }
  return toRemove.length;
}

function enableSceneOutlinesHelper(sceneObj, opts, W, H) {
  if (!sceneObj || !ensureThreeLoaded()) return [];
  // Idempotent: clear previous outlines before attaching fresh ones
  disposeOutlinesInRoot(sceneObj);
  return addOutlineToObject(sceneObj, opts, W, H);
}

// =======================================================
// THICK SCREEN-SPACE EDGE LINES (NO LineSegments2 DEPENDENCY)
// =======================================================
function addThickEdgeLines(mesh, colorHex, thresholdAngle, opts, W, H) {
  if (!mesh || !mesh.geometry || !ensureThreeLoaded()) return null;
  const o = opts || {};
  const angle = thresholdAngle !== undefined ? Number(thresholdAngle) : 24;
  const edgesGeo = new THREE.EdgesGeometry(mesh.geometry, angle);
  const srcPos = edgesGeo.attributes.position;
  const segCount = Math.floor((srcPos ? srcPos.count : 0) / 2);
  if (segCount === 0) {
    edgesGeo.dispose();
    return null;
  }

  // Expand each segment into a 2-triangle screen-space quad ribbon
  const positions = new Float32Array(segCount * 4 * 3);
  const nextPositions = new Float32Array(segCount * 4 * 3);
  const dirs = new Float32Array(segCount * 4);
  const indices = new Uint32Array(segCount * 6);

  for (let s = 0; s < segCount; s++) {
    const i0 = s * 2;
    const i1 = i0 + 1;
    const ax = srcPos.getX(i0), ay = srcPos.getY(i0), az = srcPos.getZ(i0);
    const bx = srcPos.getX(i1), by = srcPos.getY(i1), bz = srcPos.getZ(i1);
    const vBase = s * 4;

    // 4 vertices per segment: (A,-1), (A,+1), (B,-1), (B,+1)
    const pArr = [ax, ay, az, ax, ay, az, bx, by, bz, bx, by, bz];
    const nArr = [bx, by, bz, bx, by, bz, ax, ay, az, ax, ay, az];
    const dArr = [-1, 1, 1, -1];
    for (let k = 0; k < 4; k++) {
      positions[(vBase + k) * 3] = pArr[k * 3];
      positions[(vBase + k) * 3 + 1] = pArr[k * 3 + 1];
      positions[(vBase + k) * 3 + 2] = pArr[k * 3 + 2];
      nextPositions[(vBase + k) * 3] = nArr[k * 3];
      nextPositions[(vBase + k) * 3 + 1] = nArr[k * 3 + 1];
      nextPositions[(vBase + k) * 3 + 2] = nArr[k * 3 + 2];
      dirs[vBase + k] = dArr[k];
    }
    const idxBase = s * 6;
    indices[idxBase] = vBase;
    indices[idxBase + 1] = vBase + 1;
    indices[idxBase + 2] = vBase + 2;
    indices[idxBase + 3] = vBase + 2;
    indices[idxBase + 4] = vBase + 1;
    indices[idxBase + 5] = vBase + 3;
  }
  edgesGeo.dispose();

  const ribbonGeo = new THREE.BufferGeometry();
  ribbonGeo.setAttribute("position", new THREE.BufferAttribute(positions, 3));
  ribbonGeo.setAttribute("aNextPos", new THREE.BufferAttribute(nextPositions, 3));
  ribbonGeo.setAttribute("aSide", new THREE.BufferAttribute(dirs, 1));
  ribbonGeo.setIndex(new THREE.BufferAttribute(indices, 1));

  const refScale = Math.max(0.4, Math.min(W || 1080, H || 1920) / 1080);
  const widthPx = clampNum((o.widthPx !== undefined ? Number(o.widthPx) : 2.0) * refScale, 0.5, 10.0);
  const opacity = clampNum(o.opacity !== undefined ? Number(o.opacity) : 0.92, 0.05, 1.0);

  const mat = new THREE.ShaderMaterial({
    side: THREE.DoubleSide,
    transparent: opacity < 0.99,
    depthWrite: false,
    toneMapped: false,
    fog: false,
    uniforms: {
      uColor: { value: new THREE.Color(colorHex || "#181C24") },
      uOpacity: { value: opacity },
      uResolution: { value: new THREE.Vector2(Math.max(1, W || 1080), Math.max(1, H || 1920)) },
      uWidthPx: { value: widthPx }
    },
    vertexShader: `
      attribute vec3 aNextPos;
      attribute float aSide;
      uniform vec2 uResolution;
      uniform float uWidthPx;
      void main() {
        vec4 c0 = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
        vec4 c1 = projectionMatrix * modelViewMatrix * vec4(aNextPos, 1.0);
        vec2 s0 = (c0.xy / max(0.0001, abs(c0.w))) * uResolution * 0.5;
        vec2 s1 = (c1.xy / max(0.0001, abs(c1.w))) * uResolution * 0.5;
        vec2 dir = s1 - s0;
        float len = length(dir);
        vec2 perp = len > 1e-4 ? vec2(-dir.y, dir.x) / len : vec2(0.0, 1.0);
        vec2 ndcOff = (perp * aSide * uWidthPx) / max(uResolution, vec2(1.0));
        c0.xy += ndcOff * c0.w;
        c0.z -= 0.0003 * c0.w;
        gl_Position = c0;
      }
    `,
    fragmentShader: `
      uniform vec3 uColor;
      uniform float uOpacity;
      void main() {
        gl_FragColor = vec4(uColor, uOpacity);
      }
    `
  });

  const edgeMesh = new THREE.Mesh(ribbonGeo, mat);
  edgeMesh.castShadow = false;
  edgeMesh.receiveShadow = false;
  edgeMesh.userData = { isEdgeLines: true, noOutline: true, __ephemeralGeo: true, __ephemeralMat: true };
  mesh.add(edgeMesh);
  return edgeMesh;
}

// =======================================================
// COOL-TINTED BLOB CONTACT SHADOW
// =======================================================
function getBlobShadowTexture(tintHex) {
  const key = String(tintHex || "#1B2438");
  let tex = __blobShadowTexCache.get(key);
  if (tex) return tex;

  const sz = 128;
  const c = makeCanvas(sz, sz);
  const g = c.getContext("2d");
  const rgb = parseLooseColorRgb(key, "#1B2438");
  const r = Math.round(rgb[0] * 255);
  const gr = Math.round(rgb[1] * 255);
  const b = Math.round(rgb[2] * 255);

  const grad = g.createRadialGradient(sz * 0.5, sz * 0.5, sz * 0.04, sz * 0.5, sz * 0.5, sz * 0.5);
  grad.addColorStop(0.0, "rgba(" + r + "," + gr + "," + b + ",0.88)");
  grad.addColorStop(0.45, "rgba(" + r + "," + gr + "," + b + ",0.52)");
  grad.addColorStop(0.78, "rgba(" + r + "," + gr + "," + b + ",0.16)");
  grad.addColorStop(1.0, "rgba(" + r + "," + gr + "," + b + ",0.0)");
  g.fillStyle = grad;
  g.fillRect(0, 0, sz, sz);

  tex = new THREE.CanvasTexture(c);
  applyColorTexEncoding(tex);
  tex.needsUpdate = true;
  __blobShadowTexCache.set(key, tex);
  return tex;
}

function addBlobShadowHelper(sceneObj, target, opts) {
  if (!sceneObj || !ensureThreeLoaded()) return null;
  const o = opts || {};
  const radius = o.radius !== undefined ? Number(o.radius) : 1.0;
  const radiusZ = o.radiusZ !== undefined ? Number(o.radiusZ) : radius;
  const opacity = clampNum(o.opacity !== undefined ? Number(o.opacity) : 0.42, 0.05, 0.85);
  const tint = o.color || "#1B2438";
  const yFloor = o.y !== undefined ? Number(o.y) : 0.015;

  let tx = 0, tz = 0;
  if (Array.isArray(target)) {
    tx = Number(target[0]) || 0;
    tz = Number(target[2]) || 0;
  } else if (target && target.position) {
    tx = target.position.x || 0;
    tz = target.position.z || 0;
  }

  const geo = new THREE.PlaneGeometry(radius * 2, radiusZ * 2);
  const mat = new THREE.MeshBasicMaterial({
    map: getBlobShadowTexture(tint),
    transparent: true,
    opacity,
    depthWrite: false,
    toneMapped: false
  });
  const mesh = new THREE.Mesh(geo, mat);
  mesh.rotation.x = -Math.PI * 0.5;
  mesh.position.set(tx, yFloor, tz);
  mesh.userData = { isBlobShadow: true, noOutline: true, __ephemeralGeo: true, __ephemeralMat: true };
  sceneObj.add(mesh);
  return mesh;
}

// =======================================================
// SOFT / ORGANIC GEOMETRY BUILDERS (studio3D.geo.*)
// =======================================================
function buildRoundedBoxGeo(w, h, d, radius, segments) {
  const bw = Math.max(0.04, Number(w) || 1);
  const bh = Math.max(0.04, Number(h) || 1);
  const bd = Math.max(0.04, Number(d) || 1);
  const r = clampNum(radius !== undefined ? Number(radius) : Math.min(bw, bh, bd) * 0.16, 0.005, Math.min(bw, bh, bd) * 0.46);
  const segs = clampNum(Math.round(Number(segments) || 3), 1, 8);
  const hw = Math.max(0.005, bw * 0.5 - r);
  const hh = Math.max(0.005, bh * 0.5 - r);
  const shape = new THREE.Shape();
  shape.moveTo(-hw, -hh - r);
  shape.lineTo(hw, -hh - r);
  shape.absarc(hw, -hh, r, -Math.PI * 0.5, 0, false);
  shape.lineTo(hw + r, hh);
  shape.absarc(hw, hh, r, 0, Math.PI * 0.5, false);
  shape.lineTo(-hw, hh + r);
  shape.absarc(-hw, hh, r, Math.PI * 0.5, Math.PI, false);
  shape.lineTo(-hw - r, -hh);
  shape.absarc(-hw, -hh, r, Math.PI, Math.PI * 1.5, false);
  const depth = Math.max(0.01, bd - r * 2);
  const geo = new THREE.ExtrudeGeometry(shape, {
    depth,
    bevelEnabled: true,
    bevelSegments: segs,
    steps: 1,
    bevelSize: r,
    bevelThickness: r
  });
  geo.center();
  geo.computeVertexNormals();
  return geo;
}

function buildCapsuleGeo(radius, length, capSubdivisions, radialSegments) {
  const r = Math.max(0.02, Number(radius) || 0.35);
  const len = Math.max(0.02, Number(length) || 0.8);
  const capS = clampNum(Math.round(Number(capSubdivisions) || 6), 3, 16);
  const radS = clampNum(Math.round(Number(radialSegments) || 14), 6, 32);
  if (typeof THREE.CapsuleGeometry === "function") {
    const geo = new THREE.CapsuleGeometry(r, len, capS, radS);
    geo.computeVertexNormals();
    return geo;
  }
  const geo = new THREE.CylinderGeometry(r, r, len + r * 2, radS);
  geo.computeVertexNormals();
  return geo;
}

// Soft curved chibi/animal bean torso (tapered organic capsule)
function buildBeanGeo(opts) {
  const o = opts || {};
  const rx = Number(o.rx !== undefined ? o.rx : 0.42);
  const ry = Number(o.ry !== undefined ? o.ry : 0.56);
  const rz = Number(o.rz !== undefined ? o.rz : 0.38);
  const belly = Number(o.belly !== undefined ? o.belly : 0.12);
  const taper = Number(o.taper !== undefined ? o.taper : 0.16);
  const geo = new THREE.SphereGeometry(1, o.widthSegments || 18, o.heightSegments || 14);
  const pos = geo.attributes.position;
  for (let i = 0; i < pos.count; i++) {
    let x = pos.getX(i);
    let y = pos.getY(i);
    let z = pos.getZ(i);
    // Pear/bean taper: slightly wider bottom, narrower shoulders, gentle forward belly
    const widthMod = 1.0 - y * taper;
    x *= rx * widthMod;
    z *= rz * widthMod;
    z += Math.cos(y * Math.PI * 0.5) * belly * rz * (z > 0 ? 1.15 : 0.4);
    y *= ry;
    pos.setXYZ(i, x, y, z);
  }
  geo.computeVertexNormals();
  return geo;
}

// Organic fenestrated Monstera deliciosa leaf geometry (heart shape + basal sinus + oval holes + arched drape)
function buildMonsteraLeafGeo(opts) {
  const o = opts || {};
  const length = clampNum(Number(o.length !== undefined ? o.length : 1.0), 0.3, 3.0);
  const width = clampNum(Number(o.width !== undefined ? o.width : length * 0.84), 0.25, 2.8);
  const thickness = clampNum(Number(o.thickness !== undefined ? o.thickness : 0.018), 0.006, 0.08);
  const seed = o.seed !== undefined ? o.seed : 42;
  const rng = createSeededRng(seed);
  const holePairs = clampNum(Math.round(Number(o.holes !== undefined ? o.holes : 3)), 0, 5);
  const cup = Number(o.cup !== undefined ? o.cup : 0.14);
  const droop = Number(o.droop !== undefined ? o.droop : 0.28);

  // Heart silhouette with basal sinus at y=0, tip at y=length, subtle margin indentations (splits)
  const hw = width * 0.5;
  const shape = new THREE.Shape();
  shape.moveTo(0, 0.04 * length);
  // Right basal lobe curving outward and up to tip with margin lobes
  shape.bezierCurveTo(hw * 0.35, -0.14 * length, hw * 0.96, -0.02 * length, hw * 0.98, 0.26 * length);
  // Subtle right margin fenestration notches
  shape.lineTo(hw * 0.72, 0.33 * length);
  shape.lineTo(hw * 0.95, 0.40 * length);
  shape.bezierCurveTo(hw * 0.96, 0.52 * length, hw * 0.88, 0.62 * length, hw * 0.80, 0.66 * length);
  shape.lineTo(hw * 0.54, 0.70 * length);
  shape.lineTo(hw * 0.72, 0.76 * length);
  shape.bezierCurveTo(hw * 0.54, 0.88 * length, hw * 0.24, 0.96 * length, 0, length);
  // Left mirror back to basal sinus
  shape.bezierCurveTo(-hw * 0.24, 0.96 * length, -hw * 0.54, 0.88 * length, -hw * 0.72, 0.76 * length);
  shape.lineTo(-hw * 0.54, 0.70 * length);
  shape.lineTo(-hw * 0.80, 0.66 * length);
  shape.bezierCurveTo(-hw * 0.88, 0.62 * length, -hw * 0.96, 0.52 * length, -hw * 0.95, 0.40 * length);
  shape.lineTo(-hw * 0.72, 0.33 * length);
  shape.lineTo(-hw * 0.98, 0.26 * length);
  shape.bezierCurveTo(-hw * 0.96, -0.02 * length, -hw * 0.35, -0.14 * length, 0, 0.04 * length);

  // Seeded oval fenestration holes on left & right sides of midrib
  for (let i = 0; i < holePairs; i++) {
    const frac = 0.24 + (i / Math.max(1, holePairs)) * 0.46;
    const hy = frac * length;
    const spread = (1.0 - frac * 0.52) * hw * 0.48;
    const rx = hw * (0.11 + rng() * 0.04) * (1.0 - frac * 0.25);
    const ry = length * (0.045 + rng() * 0.02);
    for (let side = -1; side <= 1; side += 2) {
      const hole = new THREE.Path();
      const cx = side * (spread * (0.85 + rng() * 0.2));
      const cy = hy + (rng() - 0.5) * 0.04 * length;
      const tilt = side * -0.28;
      const segs = 12;
      for (let s = 0; s <= segs; s++) {
        const a = (s / segs) * Math.PI * 2;
        const lx = Math.cos(a) * rx;
        const ly = Math.sin(a) * ry;
        const px = cx + lx * Math.cos(tilt) - ly * Math.sin(tilt);
        const py = cy + lx * Math.sin(tilt) + ly * Math.cos(tilt);
        if (s === 0) hole.moveTo(px, py);
        else hole.lineTo(px, py);
      }
      shape.holes.push(hole);
    }
  }

  const geo = new THREE.ExtrudeGeometry(shape, {
    depth: thickness,
    bevelEnabled: true,
    bevelThickness: thickness * 0.35,
    bevelSize: thickness * 0.35,
    bevelSegments: 1,
    curveSegments: 10
  });

  // Bend & cup the leaf blade naturally along length (Y -> forward Z, curve droop -Y, cup along X)
  const pos = geo.attributes.position;
  const uvAttr = geo.attributes.uv;
  for (let i = 0; i < pos.count; i++) {
    const x = pos.getX(i);
    const y = pos.getY(i);
    const z = pos.getZ(i);
    const u = clampNum(y / Math.max(0.01, length), -0.15, 1.0);
    const nx = x / Math.max(0.01, hw);
    // Arch up near base, then gracefully droop toward tip
    const archY = Math.sin(u * Math.PI * 0.75) * 0.12 * length - u * u * droop * length;
    // Slight V-shaped cupping along the midrib + gentle edge ripple
    const cupY = Math.abs(nx) * cup * length * (0.4 + 0.6 * (1 - u)) + Math.sin(u * 9.0 + nx * 3.0) * 0.012 * length;
    // Rotate plane so leaf extends forward along +Z, thickness along Y
    const worldX = x;
    const worldY = archY + cupY + (z - thickness * 0.5);
    const worldZ = y;
    pos.setXYZ(i, worldX, worldY, worldZ);
    if (uvAttr) {
      uvAttr.setXY(i, clampNum(nx * 0.5 + 0.5, 0, 1), clampNum(u, 0, 1));
    }
  }
  geo.computeVertexNormals();
  return geo;
}

// Veined organic Monstera leaf albedo + bump texture (sRGB albedo, linear bump)
function getMonsteraLeafTextures(baseHex) {
  const safeHex = clampAlbedoHex(baseHex || "#267346");
  let pair = __monsteraTexCache.get(safeHex);
  if (pair) return pair;

  const sz = 256;
  const c = makeCanvas(sz, sz);
  const g = c.getContext("2d");
  const rgb = parseLooseColorRgb(safeHex, "#267346");
  const baseR = Math.round(rgb[0] * 255);
  const baseG = Math.round(rgb[1] * 255);
  const baseB = Math.round(rgb[2] * 255);

  const grad = g.createLinearGradient(0, 0, 0, sz);
  grad.addColorStop(0.0, "rgb(" + Math.round(baseR * 0.78) + "," + Math.round(baseG * 0.84) + "," + Math.round(baseB * 0.78) + ")");
  grad.addColorStop(0.55, "rgb(" + baseR + "," + baseG + "," + baseB + ")");
  grad.addColorStop(1.0, "rgb(" + Math.min(220, Math.round(baseR * 1.12)) + "," + Math.min(220, Math.round(baseG * 1.14)) + "," + Math.min(220, Math.round(baseB * 1.05)) + ")");
  g.fillStyle = grad;
  g.fillRect(0, 0, sz, sz);

  // Bump canvas (linear grayscale)
  const bc = makeCanvas(sz, sz);
  const bg = bc.getContext("2d");
  bg.fillStyle = "#808080";
  bg.fillRect(0, 0, sz, sz);

  // Central midrib & lateral botanical veins
  g.strokeStyle = "rgba(182, 224, 174, 0.42)";
  g.lineWidth = 4.5;
  g.beginPath();
  g.moveTo(sz * 0.5, sz);
  g.lineTo(sz * 0.5, sz * 0.04);
  g.stroke();

  bg.strokeStyle = "#D0D0D0";
  bg.lineWidth = 5;
  bg.beginPath();
  bg.moveTo(sz * 0.5, sz);
  bg.lineTo(sz * 0.5, sz * 0.04);
  bg.stroke();

  for (let i = 0; i < 8; i++) {
    const vy = sz * (0.14 + i * 0.105);
    const span = sz * (0.28 + Math.sin((i / 7) * Math.PI) * 0.22);
    for (let side = -1; side <= 1; side += 2) {
      g.strokeStyle = "rgba(176, 218, 168, 0.28)";
      g.lineWidth = 2.2;
      g.beginPath();
      g.moveTo(sz * 0.5, vy);
      g.quadraticCurveTo(sz * 0.5 + side * span * 0.55, vy - 10, sz * 0.5 + side * span, vy - 26);
      g.stroke();

      bg.strokeStyle = "#B0B0B0";
      bg.lineWidth = 2.5;
      bg.beginPath();
      bg.moveTo(sz * 0.5, vy);
      bg.quadraticCurveTo(sz * 0.5 + side * span * 0.55, vy - 10, sz * 0.5 + side * span, vy - 26);
      bg.stroke();
    }
  }

  // Subtle organic mottling
  const rng = createSeededRng("monstera_" + safeHex);
  for (let i = 0; i < 180; i++) {
    g.fillStyle = rng() > 0.5 ? "rgba(14, 52, 28, 0.08)" : "rgba(160, 215, 160, 0.06)";
    g.beginPath();
    g.arc(rng() * sz, rng() * sz, 2 + rng() * 6, 0, Math.PI * 2);
    g.fill();
  }

  const map = new THREE.CanvasTexture(c);
  applyColorTexEncoding(map);
  map.needsUpdate = true;

  const bumpMap = new THREE.CanvasTexture(bc);
  applyLinearTexEncoding(bumpMap);
  bumpMap.needsUpdate = true;

  pair = { map, bumpMap };
  __monsteraTexCache.set(safeHex, pair);
  return pair;
}

const STUDIO3D_GEO_FACTORY = Object.freeze({
  roundedBox: buildRoundedBoxGeo,
  capsule: buildCapsuleGeo,
  bean: buildBeanGeo,
  monsteraLeaf: buildMonsteraLeafGeo
});

// Post-FX preset table (strictly 3D-layer settings; HUD untouched)
const STUDIO3D_POST_PRESETS = Object.freeze({
  none: { bloom: 0, vignette: 0, grain: 0, aa: "msaa", mode: "toon" },
  toon_clean: { bloom: 0, vignette: 0.08, grain: 0.0, aa: "msaa", mode: "toon" },
  cinematic_soft: { bloom: 0.18, bloomThreshold: 0.88, vignette: 0.16, grain: 0.012, aa: "msaa", mode: "pbr" }
});
