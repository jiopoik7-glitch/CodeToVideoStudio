// =======================================================
// CODETOVIDEO STUDIO v12.0 (PHASE 2) — LOCAL ASSET VAULT (vault.*)
// & DETERMINISTIC GLB LOADER + ABSOLUTE-TIME POSE EVALUATOR (sc.model.*)
// Offline-First · Zero Remote Fetches · Strict Structural Validation
// =======================================================

const V12_VAULT_MANIFEST_FORMAT = "codetovideo-assets";
const V12_VAULT_LOCAL_BASE_URL = "https://appassets.androidplatform.net/project-vault/";

const V12_ALLOWED_GLTF_EXTENSIONS = Object.freeze([
  "KHR_materials_pbrSpecularGlossiness",
  "KHR_materials_unlit",
  "KHR_materials_clearcoat",
  "KHR_materials_transmission",
  "KHR_materials_ior",
  "KHR_materials_specular",
  "KHR_materials_sheen",
  "KHR_materials_emissive_strength",
  "KHR_texture_transform",
  "KHR_lights_punctual"
]);

function v12IsSafeVaultRelativePath(rawPath) {
  if (typeof rawPath !== "string") return false;
  const p = rawPath.trim();
  if (!p || p.length > 512) return false;
  if (p.startsWith("/") || p.includes("\\") || p.includes("\u0000")) return false;
  const lower = p.toLowerCase();
  if (
    lower.startsWith("http://") ||
    lower.startsWith("https://") ||
    lower.startsWith("//") ||
    lower.startsWith("file:") ||
    lower.startsWith("content:") ||
    lower.startsWith("javascript:") ||
    lower.startsWith("data:") ||
    lower.includes("%2e") ||
    lower.includes("%2f") ||
    lower.includes("%5c") ||
    lower.includes("..")
  ) {
    return false;
  }
  const segs = p.split("/");
  return segs.every((seg) => seg.length > 0 && seg !== "." && seg !== ".." && /^[A-Za-z0-9._\-]+$/.test(seg));
}

function validateV12VaultManifest(manifest) {
  if (!manifest || typeof manifest !== "object") {
    v12Throw("E_VAULT_INVALID_MANIFEST", "Vault manifest must be a JSON object.");
  }
  if (manifest.format !== V12_VAULT_MANIFEST_FORMAT) {
    v12Throw("E_VAULT_INVALID_MANIFEST", "Vault manifest format must be '" + V12_VAULT_MANIFEST_FORMAT + "'.");
  }
  if (Number(manifest.schemaVersion) !== 120) {
    v12Throw("E_VAULT_INVALID_MANIFEST", "Vault manifest schemaVersion must be 120.");
  }
  const projectId = String(manifest.projectId || "").trim();
  if (!projectId || !/^[A-Za-z0-9._\-]+$/.test(projectId)) {
    v12Throw("E_VAULT_INVALID_MANIFEST", "Vault manifest projectId is missing or unsafe.");
  }
  const assets = Array.isArray(manifest.assets) ? manifest.assets : [];
  const seenAliases = new Set();
  const normalizedAssets = [];

  for (let i = 0; i < assets.length; i++) {
    const a = assets[i];
    if (!a || typeof a !== "object") {
      v12Throw("E_VAULT_INVALID_ASSET", "Asset entry at index " + i + " must be an object.");
    }
    const alias = String(a.alias || "").trim();
    if (!alias || !/^[A-Za-z0-9._\-]+$/.test(alias)) {
      v12Throw("E_VAULT_INVALID_ALIAS", "Asset alias is missing or invalid: " + alias);
    }
    const aliasKey = alias.toLowerCase();
    if (seenAliases.has(aliasKey)) {
      v12Throw("E_VAULT_DUPLICATE_ALIAS", "Duplicate vault alias in manifest: " + alias);
    }
    seenAliases.add(aliasKey);

    const relPath = String(a.relativePath || "").trim();
    if (!v12IsSafeVaultRelativePath(relPath)) {
      v12Throw("E_VAULT_UNSAFE_PATH", "Vault asset '" + alias + "' has unsafe or non-relative path: " + relPath);
    }

    const type = String(a.type || "").trim().toLowerCase();
    if (!["image", "svg", "glb", "video", "cutout"].includes(type)) {
      v12Throw("E_VAULT_UNSUPPORTED_TYPE", "Vault asset '" + alias + "' has unsupported type: " + type);
    }

    normalizedAssets.push(Object.freeze({
      id: String(a.id || ("asset_" + aliasKey)),
      alias,
      type,
      mimeType: String(a.mimeType || "application/octet-stream"),
      relativePath: relPath,
      localUrl: V12_VAULT_LOCAL_BASE_URL + projectId + "/" + relPath,
      sha256: String(a.sha256 || ""),
      sizeBytes: Math.max(0, Number(a.sizeBytes || 0)),
      width: a.width !== undefined && a.width !== null ? Number(a.width) : null,
      height: a.height !== undefined && a.height !== null ? Number(a.height) : null,
      sourceType: String(a.sourceType || "LOCAL_IMPORT"),
      derivedFromAssetId: a.derivedFromAssetId ? String(a.derivedFromAssetId) : null,
      createdAtEpochMs: Number(a.createdAtEpochMs || 0)
    }));
  }

  return Object.freeze({
    format: V12_VAULT_MANIFEST_FORMAT,
    schemaVersion: 120,
    projectId,
    assets: Object.freeze(normalizedAssets)
  });
}

function createV12VaultNamespace(getContextFn) {
  let activeManifest = null;
  const byAlias = new Map();
  const byId = new Map();
  const inMemoryPayloads = new Map(); // Optional local binary buffers preloaded for offline/Node usage

  function syncManifest(manifest) {
    const validated = validateV12VaultManifest(manifest);
    activeManifest = validated;
    byAlias.clear();
    byId.clear();
    for (let i = 0; i < validated.assets.length; i++) {
      const entry = validated.assets[i];
      byAlias.set(entry.alias.toLowerCase(), entry);
      byId.set(entry.id, entry);
    }
    return validated;
  }

  function registerLocalPayload(alias, payload) {
    const key = String(alias || "").trim().toLowerCase();
    if (!key) v12Throw("E_VAULT_INVALID_ALIAS", "Alias must be non-empty.");
    inMemoryPayloads.set(key, payload);
  }

  function resolveEntry(alias, allowedTypes, apiName) {
    const raw = String(alias || "").trim();
    if (!raw) {
      v12Throw("E_VAULT_INVALID_ALIAS", apiName + " requires a non-empty asset alias.");
    }
    if (v12IsRemoteAssetUrl(raw) || raw.includes("..") || raw.startsWith("/") || raw.includes("\\")) {
      v12Throw("E_VAULT_UNSAFE_PATH", apiName + " rejects path traversal or remote URL: " + raw);
    }
    const entry = byAlias.get(raw.toLowerCase());
    if (!entry) {
      v12Throw(
        "E_VAULT_ASSET_NOT_FOUND",
        apiName + ": Asset alias '" + raw + "' not found in local project vault manifest. Import it into the Project Vault first."
      );
    }
    if (allowedTypes && allowedTypes.indexOf(entry.type) === -1) {
      v12Throw(
        "E_VAULT_TYPE_MISMATCH",
        apiName + ": Asset '" + raw + "' is of type '" + entry.type + "', expected one of [" + allowedTypes.join(", ") + "]."
      );
    }
    return Object.freeze(Object.assign({}, entry, {
      ok: true,
      payload: inMemoryPayloads.get(entry.alias.toLowerCase()) || null
    }));
  }

  function img(alias) {
    return resolveEntry(alias, ["image", "cutout"], "vault.img");
  }

  function svg(alias) {
    return resolveEntry(alias, ["svg"], "vault.svg");
  }

  function glb(alias) {
    return resolveEntry(alias, ["glb"], "vault.glb");
  }

  function video(alias) {
    return resolveEntry(alias, ["video"], "vault.video");
  }

  function has(alias) {
    const k = String(alias || "").trim().toLowerCase();
    return k.length > 0 && byAlias.has(k);
  }

  function list() {
    return activeManifest ? activeManifest.assets.slice() : [];
  }

  function getManifest() {
    return activeManifest;
  }

  function clear() {
    activeManifest = null;
    byAlias.clear();
    byId.clear();
    inMemoryPayloads.clear();
  }

  return Object.freeze({
    syncManifest,
    registerLocalPayload,
    img,
    svg,
    glb,
    video,
    has,
    list,
    getManifest,
    clear
  });
}

// =======================================================
// SECTION 15: DETERMINISTIC GLB LOADER & ABSOLUTE-TIME ANIMATION ENGINE (sc.model.*)
// =======================================================

function parseV12GlbBinary(bufferInput) {
  let u8;
  if (bufferInput instanceof ArrayBuffer) {
    u8 = new Uint8Array(bufferInput);
  } else if (ArrayBuffer.isView(bufferInput)) {
    u8 = new Uint8Array(bufferInput.buffer, bufferInput.byteOffset, bufferInput.byteLength);
  } else {
    v12Throw("E_MODEL_INVALID_GLB", "GLB input must be an ArrayBuffer or TypedArray.");
  }

  if (u8.byteLength < 20) {
    v12Throw("E_MODEL_INVALID_GLB", "GLB buffer too small (" + u8.byteLength + " bytes).");
  }

  const dv = new DataView(u8.buffer, u8.byteOffset, u8.byteLength);
  const magic = dv.getUint32(0, true);
  const version = dv.getUint32(4, true);
  const totalLength = dv.getUint32(8, true);

  // "glTF" in little-endian = 0x46546C67
  if (magic !== 0x46546C67) {
    v12Throw("E_MODEL_INVALID_GLB", "Invalid GLB magic header (expected 0x46546C67).");
  }
  if (version !== 2) {
    v12Throw("E_MODEL_UNSUPPORTED_VERSION", "Unsupported GLB version: " + version + " (expected 2).");
  }
  if (totalLength !== u8.byteLength) {
    v12Throw("E_MODEL_INVALID_GLB", "GLB declared length (" + totalLength + ") does not match buffer size (" + u8.byteLength + ").");
  }

  const chunk0Len = dv.getUint32(12, true);
  const chunk0Type = dv.getUint32(16, true);
  if (chunk0Type !== 0x4E4F534A) {
    v12Throw("E_MODEL_INVALID_GLB", "GLB chunk 0 must be JSON (0x4E4F534A).");
  }
  if (20 + chunk0Len > u8.byteLength) {
    v12Throw("E_MODEL_INVALID_GLB", "GLB JSON chunk length exceeds file bounds.");
  }

  const jsonBytes = u8.subarray(20, 20 + chunk0Len);
  const jsonText = typeof TextDecoder !== "undefined"
    ? new TextDecoder("utf-8").decode(jsonBytes)
    : String.fromCharCode.apply(null, Array.from(jsonBytes));

  let gltf;
  try {
    gltf = JSON.parse(jsonText);
  } catch (e) {
    v12Throw("E_MODEL_INVALID_GLB", "Failed to parse GLB JSON chunk: " + (e && e.message || e));
  }

  if (!gltf || !gltf.asset || !String(gltf.asset.version || "").startsWith("2.")) {
    v12Throw("E_MODEL_UNSUPPORTED_VERSION", "GLB asset.version must be 2.x.");
  }

  // Enforce supported extensionsRequired
  if (Array.isArray(gltf.extensionsRequired)) {
    for (let i = 0; i < gltf.extensionsRequired.length; i++) {
      const ext = String(gltf.extensionsRequired[i] || "");
      if (ext && V12_ALLOWED_GLTF_EXTENSIONS.indexOf(ext) === -1) {
        v12Throw("E_MODEL_UNSUPPORTED_EXTENSION", "GLB requires unbundled extension '" + ext + "'.");
      }
    }
  }

  // Reject external / remote / traversal URIs inside GLB JSON buffers or images (100% offline guarantee)
  const checkUriList = (arr, kind) => {
    if (!Array.isArray(arr)) return;
    for (let i = 0; i < arr.length; i++) {
      const item = arr[i];
      if (!item || typeof item.uri !== "string" || !item.uri.trim()) continue;
      const uri = item.uri.trim();
      const lower = uri.toLowerCase();
      const isAllowedEmbeddedData =
        lower.startsWith("data:application/octet-stream") ||
        lower.startsWith("data:image/png") ||
        lower.startsWith("data:image/jpeg") ||
        lower.startsWith("data:image/webp");
      if (!isAllowedEmbeddedData) {
        v12Throw("E_MODEL_EXTERNAL_URI_FORBIDDEN", "GLB " + kind + "[" + i + "] contains disallowed external URI: " + uri);
      }
    }
  };
  checkUriList(gltf.buffers, "buffers");
  checkUriList(gltf.images, "images");

  // Optional Chunk 1: BIN (0x004E4942)
  let binChunk = null;
  const chunk1Offset = 20 + chunk0Len;
  if (chunk1Offset + 8 <= u8.byteLength) {
    const chunk1Len = dv.getUint32(chunk1Offset, true);
    const chunk1Type = dv.getUint32(chunk1Offset + 4, true);
    if (chunk1Type === 0x004E4942) {
      if (chunk1Offset + 8 + chunk1Len > u8.byteLength) {
        v12Throw("E_MODEL_INVALID_GLB", "GLB BIN chunk length exceeds file bounds.");
      }
      binChunk = u8.subarray(chunk1Offset + 8, chunk1Offset + 8 + chunk1Len);
    }
  }

  return { gltf, binChunk, totalBytes: u8.byteLength };
}

function readV12GltfAccessor(gltf, binChunk, accessorIndex) {
  const acc = gltf.accessors && gltf.accessors[accessorIndex];
  if (!acc) v12Throw("E_MODEL_INVALID_GLB", "Missing glTF accessor " + accessorIndex);
  const bv = gltf.bufferViews && gltf.bufferViews[acc.bufferView];
  if (!bv || !binChunk) v12Throw("E_MODEL_INVALID_GLB", "Missing glTF bufferView or BIN chunk for accessor " + accessorIndex);

  const compCounts = { SCALAR: 1, VEC2: 2, VEC3: 3, VEC4: 4, MAT4: 16 };
  const itemSize = compCounts[acc.type] || 1;
  const byteOffset = (bv.byteOffset || 0) + (acc.byteOffset || 0);
  const count = Number(acc.count || 0);
  const dv = new DataView(binChunk.buffer, binChunk.byteOffset, binChunk.byteLength);

  let out;
  if (acc.componentType === 5126) { // FLOAT
    out = new Float32Array(count * itemSize);
    for (let i = 0; i < count * itemSize; i++) out[i] = dv.getFloat32(byteOffset + i * 4, true);
  } else if (acc.componentType === 5123) { // UNSIGNED_SHORT
    out = new Uint16Array(count * itemSize);
    for (let i = 0; i < count * itemSize; i++) out[i] = dv.getUint16(byteOffset + i * 2, true);
  } else if (acc.componentType === 5125) { // UNSIGNED_INT
    out = new Uint32Array(count * itemSize);
    for (let i = 0; i < count * itemSize; i++) out[i] = dv.getUint32(byteOffset + i * 4, true);
  } else if (acc.componentType === 5121) { // UNSIGNED_BYTE
    out = new Uint8Array(count * itemSize);
    for (let i = 0; i < count * itemSize; i++) out[i] = dv.getUint8(byteOffset + i);
  } else {
    v12Throw("E_MODEL_INVALID_GLB", "Unsupported glTF accessor componentType: " + acc.componentType);
  }
  return { array: out, itemSize, count, componentType: acc.componentType };
}

// Pure deterministic Three.js Scene + Skeleton + Morph Targets + AnimationClip builder from validated GLB
function buildThreeModelFromValidatedGlb(parsed, tracker) {
  ensureThreeLoaded();
  const { gltf, binChunk } = parsed;
  const root = new THREE.Group();
  root.name = "v12_glb_root";

  const ownedGeometries = new Set();
  const ownedMaterials = new Set();
  const ownedTextures = new Set();
  const nodeObjects = [];
  const skinJointNodeSet = new Set();

  if (Array.isArray(gltf.skins)) {
    for (let s = 0; s < gltf.skins.length; s++) {
      const joints = gltf.skins[s].joints || [];
      for (let j = 0; j < joints.length; j++) skinJointNodeSet.add(joints[j]);
    }
  }

  const rawNodes = Array.isArray(gltf.nodes) ? gltf.nodes : [];
  for (let i = 0; i < rawNodes.length; i++) {
    const nDef = rawNodes[i] || {};
    let obj;
    if (skinJointNodeSet.has(i)) {
      obj = new THREE.Bone();
    } else if (nDef.mesh !== undefined && gltf.meshes && gltf.meshes[nDef.mesh]) {
      const mDef = gltf.meshes[nDef.mesh];
      const prim = Array.isArray(mDef.primitives) ? mDef.primitives[0] : null;
      const geo = new THREE.BufferGeometry();
      if (prim && prim.attributes) {
        if (prim.attributes.POSITION !== undefined) {
          const pAcc = readV12GltfAccessor(gltf, binChunk, prim.attributes.POSITION);
          geo.setAttribute("position", new THREE.BufferAttribute(pAcc.array, pAcc.itemSize));
        }
        if (prim.attributes.NORMAL !== undefined) {
          const nAcc = readV12GltfAccessor(gltf, binChunk, prim.attributes.NORMAL);
          geo.setAttribute("normal", new THREE.BufferAttribute(nAcc.array, nAcc.itemSize));
        }
        if (prim.attributes.TEXCOORD_0 !== undefined) {
          const uvAcc = readV12GltfAccessor(gltf, binChunk, prim.attributes.TEXCOORD_0);
          geo.setAttribute("uv", new THREE.BufferAttribute(uvAcc.array, uvAcc.itemSize));
        }
        if (prim.attributes.JOINTS_0 !== undefined) {
          const jAcc = readV12GltfAccessor(gltf, binChunk, prim.attributes.JOINTS_0);
          geo.setAttribute("skinIndex", new THREE.Uint16BufferAttribute(new Uint16Array(jAcc.array), jAcc.itemSize));
        }
        if (prim.attributes.WEIGHTS_0 !== undefined) {
          const wAcc = readV12GltfAccessor(gltf, binChunk, prim.attributes.WEIGHTS_0);
          geo.setAttribute("skinWeight", new THREE.Float32BufferAttribute(new Float32Array(wAcc.array), wAcc.itemSize));
        }
        if (prim.indices !== undefined) {
          const idxAcc = readV12GltfAccessor(gltf, binChunk, prim.indices);
          geo.setIndex(new THREE.BufferAttribute(idxAcc.array, 1));
        }
        if (Array.isArray(prim.targets) && prim.targets.length > 0) {
          geo.morphAttributes.position = [];
          for (let t = 0; t < prim.targets.length; t++) {
            const targ = prim.targets[t];
            if (targ && targ.POSITION !== undefined) {
              const tAcc = readV12GltfAccessor(gltf, binChunk, targ.POSITION);
              geo.morphAttributes.position.push(new THREE.BufferAttribute(tAcc.array, tAcc.itemSize));
            }
          }
        }
      }
      if (!geo.attributes.normal && geo.attributes.position) {
        geo.computeVertexNormals();
      }
      if (nDef.skin !== undefined && geo.attributes.position) {
        const vCount = geo.attributes.position.count;
        if (!geo.attributes.skinIndex) {
          geo.setAttribute("skinIndex", new THREE.Uint16BufferAttribute(new Uint16Array(vCount * 4), 4));
        }
        if (!geo.attributes.skinWeight) {
          const weights = new Float32Array(vCount * 4);
          for (let v = 0; v < vCount; v++) weights[v * 4] = 1.0;
          geo.setAttribute("skinWeight", new THREE.Float32BufferAttribute(weights, 4));
        }
      }
      const mat = new THREE.MeshStandardMaterial({ color: "#e5e7eb", roughness: 0.45, metalness: 0.05 });
      ownedGeometries.add(geo);
      ownedMaterials.add(mat);
      if (tracker) {
        tracker.track(geo, "geometry");
        tracker.track(mat, "material");
      }
      obj = (nDef.skin !== undefined && typeof THREE.SkinnedMesh === "function")
        ? new THREE.SkinnedMesh(geo, mat)
        : new THREE.Mesh(geo, mat);

      if (geo.morphAttributes.position && geo.morphAttributes.position.length > 0) {
        obj.morphTargetInfluences = new Array(geo.morphAttributes.position.length).fill(0);
        if (Array.isArray(mDef.weights)) {
          for (let w = 0; w < Math.min(mDef.weights.length, obj.morphTargetInfluences.length); w++) {
            obj.morphTargetInfluences[w] = Number(mDef.weights[w]) || 0;
          }
        }
      }
    } else {
      obj = new THREE.Group();
    }

    obj.name = String(nDef.name || ("node_" + i));
    if (Array.isArray(nDef.translation) && nDef.translation.length === 3) {
      obj.position.set(Number(nDef.translation[0]), Number(nDef.translation[1]), Number(nDef.translation[2]));
    }
    if (Array.isArray(nDef.rotation) && nDef.rotation.length === 4) {
      obj.quaternion.set(Number(nDef.rotation[0]), Number(nDef.rotation[1]), Number(nDef.rotation[2]), Number(nDef.rotation[3]));
    }
    if (Array.isArray(nDef.scale) && nDef.scale.length === 3) {
      obj.scale.set(Number(nDef.scale[0]), Number(nDef.scale[1]), Number(nDef.scale[2]));
    }
    nodeObjects.push(obj);
  }

  // Wire parent-child hierarchy
  const hasParent = new Set();
  for (let i = 0; i < rawNodes.length; i++) {
    const children = rawNodes[i] && rawNodes[i].children;
    if (!Array.isArray(children)) continue;
    for (let c = 0; c < children.length; c++) {
      const childIdx = children[c];
      if (nodeObjects[childIdx] && childIdx !== i) {
        nodeObjects[i].add(nodeObjects[childIdx]);
        hasParent.add(childIdx);
      }
    }
  }
  for (let i = 0; i < nodeObjects.length; i++) {
    if (!hasParent.has(i)) root.add(nodeObjects[i]);
  }

  // Bind skins if present
  const skeletons = [];
  if (Array.isArray(gltf.skins)) {
    for (let s = 0; s < gltf.skins.length; s++) {
      const sDef = gltf.skins[s];
      const bones = (sDef.joints || []).map((idx) => nodeObjects[idx]).filter(Boolean);
      const skeleton = new THREE.Skeleton(bones);
      skeletons.push(skeleton);
      for (let i = 0; i < rawNodes.length; i++) {
        if (rawNodes[i].skin === s && nodeObjects[i] && nodeObjects[i].isSkinnedMesh) {
          nodeObjects[i].bind(skeleton);
        }
      }
    }
  }

  // Parse animations into deterministic structured clips
  const clips = [];
  if (Array.isArray(gltf.animations)) {
    for (let a = 0; a < gltf.animations.length; a++) {
      const aDef = gltf.animations[a] || {};
      const clipName = String(aDef.name || ("clip_" + a));
      const samplers = Array.isArray(aDef.samplers) ? aDef.samplers : [];
      const channels = Array.isArray(aDef.channels) ? aDef.channels : [];
      const tracks = [];
      let duration = 0;

      for (let c = 0; c < channels.length; c++) {
        const ch = channels[c];
        if (!ch || !ch.target || ch.target.node === undefined) continue;
        const samp = samplers[ch.sampler];
        if (!samp) continue;
        const timesAcc = readV12GltfAccessor(gltf, binChunk, samp.input);
        const valsAcc = readV12GltfAccessor(gltf, binChunk, samp.output);
        const targetNode = nodeObjects[ch.target.node];
        if (!targetNode) continue;

        const times = Array.from(timesAcc.array);
        if (times.length > 0) {
          duration = Math.max(duration, Number(times[times.length - 1]) || 0);
        }
        const path = String(ch.target.path || "");
        const valueStride = path === "weights"
          ? (targetNode.morphTargetInfluences ? targetNode.morphTargetInfluences.length : 1)
          : valsAcc.itemSize;

        tracks.push({
          nodeIndex: ch.target.node,
          nodeName: targetNode.name,
          node: targetNode,
          path,
          interpolation: String(samp.interpolation || "LINEAR"),
          times,
          values: Float32Array.from(valsAcc.array),
          stride: Math.max(1, valueStride)
        });
      }

      clips.push({
        name: clipName,
        duration,
        tracks
      });
    }
  }

  return {
    root,
    nodeObjects,
    skeletons,
    clips,
    ownedGeometries,
    ownedMaterials,
    ownedTextures
  };
}

function sampleV12TrackAtTime(track, sampleTime) {
  const times = track.times;
  const vals = track.values;
  const stride = track.stride;
  const n = times.length;
  if (n === 0) return null;
  if (n === 1 || sampleTime <= times[0]) {
    return vals.subarray(0, stride);
  }
  if (sampleTime >= times[n - 1]) {
    return vals.subarray((n - 1) * stride, n * stride);
  }

  // Exact binary search for enclosing keyframe interval [lo, lo + 1]
  let lo = 0;
  let hi = n - 1;
  while (hi - lo > 1) {
    const mid = (lo + hi) >> 1;
    if (times[mid] <= sampleTime) lo = mid;
    else hi = mid;
  }

  const t0 = times[lo];
  const t1 = times[hi];
  const span = t1 - t0;
  const alpha = span > 1e-9 ? clampNum((sampleTime - t0) / span, 0, 1) : 0;

  if (track.interpolation === "STEP") {
    return vals.subarray(lo * stride, (lo + 1) * stride);
  }

  const out = new Float32Array(stride);
  const off0 = lo * stride;
  const off1 = hi * stride;

  if (track.path === "rotation" && stride === 4 && typeof THREE !== "undefined" && typeof THREE.Quaternion === "function") {
    const q0 = new THREE.Quaternion(vals[off0], vals[off0 + 1], vals[off0 + 2], vals[off0 + 3]).normalize();
    const q1 = new THREE.Quaternion(vals[off1], vals[off1 + 1], vals[off1 + 2], vals[off1 + 3]).normalize();
    q0.slerp(q1, alpha);
    out[0] = q0.x;
    out[1] = q0.y;
    out[2] = q0.z;
    out[3] = q0.w;
    return out;
  }

  for (let k = 0; k < stride; k++) {
    out[k] = lerpNum(vals[off0 + k], vals[off1 + k], alpha);
  }
  return out;
}

function createV12ModelNamespace(getContextFn) {
  const sharedResourceRefCounts = new WeakMap();

  function retainShared(res) {
    if (!res || typeof res !== "object") return;
    sharedResourceRefCounts.set(res, (sharedResourceRefCounts.get(res) || 0) + 1);
  }

  function releaseResource(res) {
    if (!res || typeof res !== "object") return false;
    const refs = sharedResourceRefCounts.get(res) || 0;
    if (refs > 1) {
      sharedResourceRefCounts.set(res, refs - 1);
      return false; // Still referenced by another live model!
    }
    sharedResourceRefCounts.delete(res);
    if (typeof res.dispose === "function") {
      try { res.dispose(); return true; } catch (_) {}
    }
    return false;
  }

  function getCtx() {
    return typeof getContextFn === "function" ? (getContextFn() || {}) : {};
  }

  function buildDeterministicModelHandle(alias, built, options) {
    const o = options || {};
    const { root, nodeObjects, skeletons, clips, ownedGeometries, ownedMaterials, ownedTextures } = built;

    // Validate finite bounding box & optional scale normalization
    root.updateMatrixWorld(true);
    const box = new THREE.Box3().setFromObject(root);
    let normalizedScale = 1.0;
    if (!box.isEmpty()) {
      const size = new THREE.Vector3();
      box.getSize(size);
      if (!Number.isFinite(size.x) || !Number.isFinite(size.y) || !Number.isFinite(size.z)) {
        v12Throw("E_MODEL_INVALID_BOUNDS", "GLB model has non-finite bounding box.");
      }
      if (o.normalizeScale && size.y > 1e-5) {
        const targetH = Math.max(0.1, Number(o.targetHeight || 2.0));
        normalizedScale = targetH / size.y;
        root.scale.setScalar(normalizedScale);
        root.updateMatrixWorld(true);
      }
    }

    // Capture immutable canonical rest pose for ALL nodes/bones and morphTargetInfluences
    const restPoseSnapshot = nodeObjects.map((node) => ({
      node,
      position: [node.position.x, node.position.y, node.position.z],
      quaternion: [node.quaternion.x, node.quaternion.y, node.quaternion.z, node.quaternion.w],
      scale: [node.scale.x, node.scale.y, node.scale.z],
      morphWeights: Array.isArray(node.morphTargetInfluences) ? node.morphTargetInfluences.slice() : null
    }));

    const clipMap = new Map();
    for (let i = 0; i < clips.length; i++) {
      clipMap.set(clips[i].name, clips[i]);
    }

    // Retain all owned resources in ref-count map
    ownedGeometries.forEach(retainShared);
    ownedMaterials.forEach(retainShared);
    ownedTextures.forEach(retainShared);

    let disposed = false;

    function resetToCanonicalRestPose() {
      for (let i = 0; i < restPoseSnapshot.length; i++) {
        const snap = restPoseSnapshot[i];
        snap.node.position.set(snap.position[0], snap.position[1], snap.position[2]);
        snap.node.quaternion.set(snap.quaternion[0], snap.quaternion[1], snap.quaternion[2], snap.quaternion[3]);
        snap.node.scale.set(snap.scale[0], snap.scale[1], snap.scale[2]);
        if (snap.morphWeights && Array.isArray(snap.node.morphTargetInfluences)) {
          for (let w = 0; w < snap.morphWeights.length; w++) {
            snap.node.morphTargetInfluences[w] = snap.morphWeights[w];
          }
        }
      }
    }

    function setPoseAt(timeSec, clipName, poseOpts) {
      if (disposed) v12Throw("E_MODEL_DISPOSED", "Cannot call setPoseAt() on disposed GLB model.");
      const t = v12AssertFinite(timeSec, "timeSec", "E_MODEL_INVALID_TIME");
      if (t < 0) v12Throw("E_MODEL_INVALID_TIME", "model.setPoseAt timeSec must be >= 0 (got " + t + ").");

      const po = poseOpts || {};
      const resolvedName = clipName !== undefined && clipName !== null && String(clipName).trim() !== ""
        ? String(clipName).trim()
        : (clips.length > 0 ? clips[0].name : null);

      if (!resolvedName || !clipMap.has(resolvedName)) {
        // Explicit error BEFORE mutating model state -> never leaves model partially updated!
        v12Throw("E_MODEL_CLIP_NOT_FOUND", "Animation clip '" + String(clipName) + "' not found in GLB model '" + alias + "'.");
      }

      const clip = clipMap.get(resolvedName);
      const loop = po.loop !== undefined ? !!po.loop : true;
      let sampleTime = 0;
      if (clip.duration > 1e-9) {
        if (loop) {
          sampleTime = t % clip.duration;
          if (sampleTime === 0 && t > 0 && po.preserveLoopEnd) sampleTime = clip.duration;
        } else {
          sampleTime = clampNum(t, 0, clip.duration);
        }
      } else {
        // Safe zero-duration clip handling
        sampleTime = 0;
      }

      // Reset ALL bones & morphTargetInfluences to canonical rest pose before sampling
      resetToCanonicalRestPose();

      for (let i = 0; i < clip.tracks.length; i++) {
        const track = clip.tracks[i];
        const sampled = sampleV12TrackAtTime(track, sampleTime);
        if (!sampled) continue;
        if (track.path === "translation") {
          track.node.position.set(sampled[0], sampled[1], sampled[2]);
        } else if (track.path === "rotation") {
          track.node.quaternion.set(sampled[0], sampled[1], sampled[2], sampled[3]).normalize();
        } else if (track.path === "scale") {
          track.node.scale.set(sampled[0], sampled[1], sampled[2]);
        } else if (track.path === "weights" && Array.isArray(track.node.morphTargetInfluences)) {
          const count = Math.min(sampled.length, track.node.morphTargetInfluences.length);
          for (let w = 0; w < count; w++) {
            track.node.morphTargetInfluences[w] = sampled[w];
          }
        }
      }

      root.updateMatrixWorld(true);
      for (let s = 0; s < skeletons.length; s++) {
        if (typeof skeletons[s].update === "function") skeletons[s].update();
      }

      return Object.freeze({
        ok: true,
        clipName: clip.name,
        timeSec: t,
        sampleTime: Number(sampleTime.toFixed(9)),
        duration: clip.duration
      });
    }

    function getPoseSnapshot() {
      root.updateMatrixWorld(true);
      const bones = {};
      const morphTargets = {};
      for (let i = 0; i < nodeObjects.length; i++) {
        const node = nodeObjects[i];
        const wp = new THREE.Vector3();
        node.getWorldPosition(wp);
        bones[node.name] = Object.freeze({
          localPos: [
            Number(node.position.x.toFixed(6)),
            Number(node.position.y.toFixed(6)),
            Number(node.position.z.toFixed(6))
          ],
          localQuat: [
            Number(node.quaternion.x.toFixed(6)),
            Number(node.quaternion.y.toFixed(6)),
            Number(node.quaternion.z.toFixed(6)),
            Number(node.quaternion.w.toFixed(6))
          ],
          localScale: [
            Number(node.scale.x.toFixed(6)),
            Number(node.scale.y.toFixed(6)),
            Number(node.scale.z.toFixed(6))
          ],
          worldPos: [
            Number(wp.x.toFixed(6)),
            Number(wp.y.toFixed(6)),
            Number(wp.z.toFixed(6))
          ]
        });
        if (Array.isArray(node.morphTargetInfluences)) {
          morphTargets[node.name] = Object.freeze(node.morphTargetInfluences.map((w) => Number(w.toFixed(6))));
        }
      }
      return Object.freeze({
        bones: Object.freeze(bones),
        morphTargets: Object.freeze(morphTargets)
      });
    }

    function dispose() {
      if (disposed) return { alreadyDisposed: true, disposedResources: 0 };
      disposed = true;
      let count = 0;
      ownedTextures.forEach((t) => { if (releaseResource(t)) count++; });
      ownedMaterials.forEach((m) => { if (releaseResource(m)) count++; });
      ownedGeometries.forEach((g) => { if (releaseResource(g)) count++; });
      if (root.parent && typeof root.parent.remove === "function") {
        root.parent.remove(root);
      }
      return { alreadyDisposed: false, disposedResources: count };
    }

    return Object.freeze({
      alias,
      scene: root,
      root,
      clips: Object.freeze(clips.map((c) => Object.freeze({ name: c.name, duration: c.duration, trackCount: c.tracks.length }))),
      clipNames: Object.freeze(clips.map((c) => c.name)),
      skeletonCount: skeletons.length,
      normalizedScale,
      setPoseAt,
      resetToRestPose: resetToCanonicalRestPose,
      getPoseSnapshot,
      dispose,
      isDisposed: () => disposed
    });
  }

  function loadVaultGLB(aliasOrDescriptor, options) {
    const o = options || {};
    const ctx = getCtx();
    let alias = "inline_glb";
    let binaryBuffer = o.buffer || null;

    if (typeof aliasOrDescriptor === "string") {
      if (v12IsRemoteAssetUrl(aliasOrDescriptor)) {
        v12Throw("E_MODEL_REMOTE_FETCH_FORBIDDEN", "sc.model.loadVaultGLB forbids remote URLs: " + aliasOrDescriptor);
      }
      alias = aliasOrDescriptor.trim();
      if (!binaryBuffer && ctx.vault && typeof ctx.vault.glb === "function") {
        const entry = ctx.vault.glb(alias);
        binaryBuffer = entry.payload || null;
        if (!binaryBuffer && typeof fetch === "function" && entry.localUrl && entry.localUrl.startsWith(V12_VAULT_LOCAL_BASE_URL)) {
          // Local WebViewAssetLoader origin ONLY — never external network
          return fetch(entry.localUrl)
            .then((res) => {
              if (!res.ok) v12Throw("E_MODEL_LOCAL_READ_FAILED", "Failed to read local vault GLB '" + alias + "' (" + res.status + ").");
              return res.arrayBuffer();
            })
            .then((ab) => {
              const parsed = parseV12GlbBinary(ab);
              const built = buildThreeModelFromValidatedGlb(parsed, o.tracker || ctx.tracker || null);
              return buildDeterministicModelHandle(alias, built, o);
            });
        }
      }
    } else if (aliasOrDescriptor instanceof ArrayBuffer || ArrayBuffer.isView(aliasOrDescriptor)) {
      binaryBuffer = aliasOrDescriptor;
    } else if (aliasOrDescriptor && typeof aliasOrDescriptor === "object") {
      alias = String(aliasOrDescriptor.alias || "vault_glb");
      binaryBuffer = aliasOrDescriptor.payload || aliasOrDescriptor.buffer || binaryBuffer;
    }

    if (!binaryBuffer) {
      v12Throw("E_MODEL_MISSING_BINARY", "No local GLB binary payload available for alias '" + alias + "'.");
    }

    const parsed = parseV12GlbBinary(binaryBuffer);
    const built = buildThreeModelFromValidatedGlb(parsed, o.tracker || ctx.tracker || null);
    return buildDeterministicModelHandle(alias, built, o);
  }

  return Object.freeze({
    loadVaultGLB,
    parseGlbBinary: parseV12GlbBinary
  });
}
