// =======================================================
// CODETOVIDEO STUDIO v11.0.0 — CHARACTER MATHEMATICS
// Analytical 2-Bone IK (`sc.ik`) & Articulated Mannequin (`sc.rig`)
// Canonical Bone Axis: +Y | 100% Deterministic | 100% Offline
// =======================================================

function v11EnsureFiniteVec3(v, name) {
  if (!v || typeof v !== "object") {
    throw new Error(`[sc.ik] Invalid ${name}: expected THREE.Vector3 or finite {x, y, z}.`);
  }
  const x = Array.isArray(v) ? Number(v[0]) : Number(v.x);
  const y = Array.isArray(v) ? Number(v[1]) : Number(v.y);
  const z = Array.isArray(v) ? Number(v[2]) : Number(v.z);
  if (!Number.isFinite(x) || !Number.isFinite(y) || !Number.isFinite(z)) {
    throw new Error(`[sc.ik] Non-finite coordinates in ${name}: (${x}, ${y}, ${z}).`);
  }
  return { x, y, z };
}

function v11MakeVec3(x, y, z) {
  if (typeof THREE !== "undefined" && typeof THREE.Vector3 === "function") {
    return new THREE.Vector3(x || 0, y || 0, z || 0);
  }
  return {
    x: x || 0,
    y: y || 0,
    z: z || 0,
    isVector3: true,
    set(nx, ny, nz) { this.x = nx; this.y = ny; this.z = nz; return this; },
    copy(o) { this.x = o.x; this.y = o.y; this.z = o.z; return this; },
    clone() { return v11MakeVec3(this.x, this.y, this.z); }
  };
}

function v11MakeQuat(x, y, z, w) {
  if (typeof THREE !== "undefined" && typeof THREE.Quaternion === "function") {
    return new THREE.Quaternion(x || 0, y || 0, z || 0, w !== undefined ? w : 1);
  }
  return {
    x: x || 0,
    y: y || 0,
    z: z || 0,
    w: w !== undefined ? w : 1,
    isQuaternion: true,
    set(nx, ny, nz, nw) { this.x = nx; this.y = ny; this.z = nz; this.w = nw; return this; },
    copy(q) { this.x = q.x; this.y = q.y; this.z = q.z; this.w = q.w; return this; },
    normalize() {
      const len = Math.hypot(this.x, this.y, this.z, this.w) || 1;
      this.x /= len; this.y /= len; this.z /= len; this.w /= len;
      return this;
    },
    invert() {
      const l2 = this.x * this.x + this.y * this.y + this.z * this.z + this.w * this.w || 1;
      this.x = -this.x / l2; this.y = -this.y / l2; this.z = -this.z / l2; this.w = this.w / l2;
      return this;
    },
    multiply(q) {
      const ax = this.x, ay = this.y, az = this.z, aw = this.w;
      const bx = q.x, by = q.y, bz = q.z, bw = q.w;
      this.x = aw * bx + ax * bw + ay * bz - az * by;
      this.y = aw * by - ax * bz + ay * bw + az * bx;
      this.z = aw * bz + ax * by - ay * bx + az * bw;
      this.w = aw * bw - ax * bx - ay * by - az * bz;
      return this;
    }
  };
}

/**
 * Computes normalized swing quaternion rotating canonical +Y (0, 1, 0) onto unit vector (dx, dy, dz).
 * Deterministically handles anti-parallel (-Y) singularity using a 180-deg rotation about +X.
 */
function v11SetQuatFromPlusYToUnitDir(q, dx, dy, dz) {
  const len = Math.hypot(dx, dy, dz);
  if (!Number.isFinite(len) || len < 1e-12) {
    q.set(0, 0, 0, 1);
    return q;
  }
  const ux = dx / len;
  const uy = dy / len;
  const uz = dz / len;
  // dot((0,1,0), u) = uy
  if (uy >= 0.9999999) {
    q.set(0, 0, 0, 1);
    return q;
  }
  if (uy <= -0.9999999) {
    // Deterministic 180-deg rotation around +X maps +Y -> -Y
    q.set(1, 0, 0, 0);
    return q;
  }
  // cross((0,1,0), u) = (uz, 0, -ux); w = 1 + dot = 1 + uy
  const qx = uz;
  const qy = 0;
  const qz = -ux;
  const qw = 1 + uy;
  const qLen = Math.hypot(qx, qy, qz, qw);
  q.set(qx / qLen, qy / qLen, qz / qLen, qw / qLen);
  return q;
}

/**
 * Analytical 2-Bone Inverse Kinematics Solver (`sc.ik.solve2Bone`).
 * Stateless, deterministic, allocation-conscious, canonical bone axis +Y.
 * World-space fallback direction when root == target: (0, -1, 0).
 */
function solve2BoneIK(rootPos, targetPos, len1, len2, poleVector, out) {
  const r = v11EnsureFiniteVec3(rootPos, "rootPos");
  const t = v11EnsureFiniteVec3(targetPos, "targetPos");
  const L1 = Number(len1);
  const L2 = Number(len2);
  if (!Number.isFinite(L1) || L1 <= 0) {
    throw new Error(`[sc.ik.solve2Bone] Invalid len1: expected positive finite number, got ${len1}.`);
  }
  if (!Number.isFinite(L2) || L2 <= 0) {
    throw new Error(`[sc.ik.solve2Bone] Invalid len2: expected positive finite number, got ${len2}.`);
  }

  let pole = null;
  if (poleVector !== undefined && poleVector !== null) {
    pole = v11EnsureFiniteVec3(poleVector, "poleVector");
  }

  // Scale-aware reach stability epsilon (Section 4.5)
  const sumL = L1 + L2;
  const minL = Math.min(L1, L2);
  const eps = Math.min(
    Math.max(1e-8 * Math.max(1, sumL), 1e-4 * sumL),
    0.25 * minL
  );
  const dMin = Math.abs(L1 - L2) + eps;
  const dMax = sumL - eps;
  if (!(dMin < dMax) || !Number.isFinite(dMin) || !Number.isFinite(dMax)) {
    throw new Error(`[sc.ik.solve2Bone] Numerically unusable bone lengths: len1=${L1}, len2=${L2} (dMin=${dMin}, dMax=${dMax}).`);
  }

  const diffX = t.x - r.x;
  const diffY = t.y - r.y;
  const diffZ = t.z - r.z;
  const D = Math.hypot(diffX, diffY, diffZ);
  const scaleTol = 1e-10 * Math.max(1, sumL);

  let dx, dy, dz;
  if (D < scaleTol) {
    // Fixed documented world-space fallback axis when root and target coincide
    dx = 0; dy = -1; dz = 0;
  } else {
    dx = diffX / D;
    dy = diffY / D;
    dz = diffZ / D;
  }

  const Dc = clampNum(D, dMin, dMax);
  const clamped = D < dMin || D > dMax;

  // Law of cosines in the (D_hat, P_hat) plane
  const a = (L1 * L1 - L2 * L2 + Dc * Dc) / (2 * Dc);
  const hSq = L1 * L1 - a * a;
  const h = Math.sqrt(hSq > 0 ? hSq : 0);

  // Project poleVector (evaluated as world-space pole POSITION relative to rootPos) perpendicular to D_hat
  let px = 0, py = 0, pz = 0;
  let pLen = 0;
  let poleDegenerate = false;
  if (pole) {
    const relX = pole.x - r.x;
    const relY = pole.y - r.y;
    const relZ = pole.z - r.z;
    const dotDP = relX * dx + relY * dy + relZ * dz;
    px = relX - dotDP * dx;
    py = relY - dotDP * dy;
    pz = relZ - dotDP * dz;
    pLen = Math.hypot(px, py, pz);
  }

  if (pLen < 1e-9 * Math.max(1, sumL)) {
    poleDegenerate = true;
    // Deterministic least-aligned world basis fallback
    const absZ = Math.abs(dz);
    const absX = Math.abs(dx);
    const absY = Math.abs(dy);
    let bx = 0, by = 0, bz = 1;
    if (absX < absZ && absX <= absY) {
      bx = 1; by = 0; bz = 0;
    } else if (absY < absZ && absY < absX) {
      bx = 0; by = 1; bz = 0;
    }
    const dotDB = bx * dx + by * dy + bz * dz;
    px = bx - dotDB * dx;
    py = by - dotDB * dy;
    pz = bz - dotDB * dz;
    pLen = Math.hypot(px, py, pz) || 1;
  }
  px /= pLen;
  py /= pLen;
  pz /= pLen;

  const midX = r.x + a * dx + h * px;
  const midY = r.y + a * dy + h * py;
  const midZ = r.z + a * dz + h * pz;

  const endX = r.x + Dc * dx;
  const endY = r.y + Dc * dy;
  const endZ = r.z + Dc * dz;

  // Reusable output container without aliasing any caller input vectors
  const targetOut = (out && typeof out === "object") ? out : {};
  const isAliased = (v) => v === rootPos || v === targetPos || v === poleVector;

  const outRoot = (targetOut.rootPos && typeof targetOut.rootPos.set === "function" && !isAliased(targetOut.rootPos))
    ? targetOut.rootPos.set(r.x, r.y, r.z)
    : v11MakeVec3(r.x, r.y, r.z);

  const outMid = (targetOut.midPos && typeof targetOut.midPos.set === "function" && !isAliased(targetOut.midPos))
    ? targetOut.midPos.set(midX, midY, midZ)
    : v11MakeVec3(midX, midY, midZ);

  const endReuse = (targetOut.endPos && typeof targetOut.endPos.set === "function" && !isAliased(targetOut.endPos))
    ? targetOut.endPos
    : ((targetOut.clampedEndPos && typeof targetOut.clampedEndPos.set === "function" && !isAliased(targetOut.clampedEndPos))
        ? targetOut.clampedEndPos
        : null);
  const outEnd = endReuse ? endReuse.set(endX, endY, endZ) : v11MakeVec3(endX, endY, endZ);

  const outUpperRot = (targetOut.upperQuat && typeof targetOut.upperQuat.set === "function")
    ? targetOut.upperQuat
    : ((targetOut.upperRot && typeof targetOut.upperRot.set === "function") ? targetOut.upperRot : v11MakeQuat());
  const outLowerRot = (targetOut.lowerQuat && typeof targetOut.lowerQuat.set === "function")
    ? targetOut.lowerQuat
    : ((targetOut.lowerRot && typeof targetOut.lowerRot.set === "function") ? targetOut.lowerRot : v11MakeQuat());

  v11SetQuatFromPlusYToUnitDir(outUpperRot, midX - r.x, midY - r.y, midZ - r.z);
  v11SetQuatFromPlusYToUnitDir(outLowerRot, endX - midX, endY - midY, endZ - midZ);

  const reachObj = (targetOut.reach && typeof targetOut.reach === "object") ? targetOut.reach : {};
  reachObj.requested = D;
  reachObj.used = Dc;
  reachObj.min = dMin;
  reachObj.max = dMax;
  reachObj.clamped = clamped;

  // Canonical v11.5 fields
  targetOut.upperQuat = outUpperRot;
  targetOut.lowerQuat = outLowerRot;
  targetOut.midPos = outMid;
  targetOut.endPos = outEnd;
  targetOut.clamped = clamped;
  targetOut.reachable = !clamped;
  targetOut.poleDegenerate = poleDegenerate;
  // Preserved v11.0 legacy aliases
  targetOut.rootPos = outRoot;
  targetOut.clampedEndPos = outEnd;
  targetOut.upperRot = outUpperRot;
  targetOut.lowerRot = outLowerRot;
  targetOut.reach = reachObj;

  return targetOut;
}

function worldToLocalQuaternion(parentWorldQuat, worldQuat, outQuat) {
  const dst = (outQuat && typeof outQuat.copy === "function") ? outQuat : v11MakeQuat();
  dst.copy(parentWorldQuat).invert().multiply(worldQuat).normalize();
  return dst;
}

const V11_IK_NAMESPACE = Object.freeze({
  solve2Bone: solve2BoneIK,
  worldToLocalQuaternion
});

// =======================================================
// ARTICULATED STYLIZED MANNEQUIN RIG (`sc.rig`)
// =======================================================

function v11CreateProceduralContactShadowTexture() {
  const sz = 128;
  const c = makeCanvas(sz, sz);
  const g = c.getContext("2d");
  if (g) {
    g.clearRect(0, 0, sz, sz);
    const rg = g.createRadialGradient(sz * 0.5, sz * 0.5, sz * 0.04, sz * 0.5, sz * 0.5, sz * 0.48);
    rg.addColorStop(0.0, "rgba(0, 0, 0, 0.55)");
    rg.addColorStop(0.45, "rgba(0, 0, 0, 0.28)");
    rg.addColorStop(0.78, "rgba(0, 0, 0, 0.08)");
    rg.addColorStop(1.0, "rgba(0, 0, 0, 0.0)");
    g.fillStyle = rg;
    g.fillRect(0, 0, sz, sz);
  }
  const tex = new THREE.CanvasTexture(c);
  tex.needsUpdate = true;
  return tex;
}

function v11ValidatePosProp(val, fallback, name) {
  if (val === undefined || val === null) return fallback;
  const n = Number(val);
  if (!Number.isFinite(n) || n <= 0) {
    throw new Error(`[sc.rig.createMannequin] Option "${name}" must be a positive finite number, got ${val}.`);
  }
  return n;
}

function createArticulatedMannequin(options, attachScene) {
  if (typeof THREE === "undefined") {
    throw new Error("[sc.rig.createMannequin] Three.js runtime is required to create a 3D mannequin.");
  }
  const opts = options || {};
  const height = v11ValidatePosProp(opts.height, 1.72, "height");
  const scale = height / 1.72;

  const dims = Object.freeze({
    height,
    pelvisWidth: v11ValidatePosProp(opts.pelvisWidth, 0.24 * scale, "pelvisWidth"),
    shoulderWidth: v11ValidatePosProp(opts.shoulderWidth, 0.38 * scale, "shoulderWidth"),
    torsoLength: v11ValidatePosProp(opts.torsoLength, 0.46 * scale, "torsoLength"),
    neckLength: v11ValidatePosProp(opts.neckLength, 0.09 * scale, "neckLength"),
    headRadius: v11ValidatePosProp(opts.headRadius, 0.115 * scale, "headRadius"),
    upperArmLength: v11ValidatePosProp(opts.upperArmLength, 0.28 * scale, "upperArmLength"),
    lowerArmLength: v11ValidatePosProp(opts.lowerArmLength, 0.26 * scale, "lowerArmLength"),
    handLength: v11ValidatePosProp(opts.handLength, 0.11 * scale, "handLength"),
    upperLegLength: v11ValidatePosProp(opts.upperLegLength, 0.42 * scale, "upperLegLength"),
    lowerLegLength: v11ValidatePosProp(opts.lowerLegLength, 0.40 * scale, "lowerLegLength"),
    footLength: v11ValidatePosProp(opts.footLength, 0.20 * scale, "footLength"),
    footHeight: v11ValidatePosProp(opts.footHeight, 0.07 * scale, "footHeight"),
    soleOffset: v11ValidatePosProp(opts.soleOffset, 0.07 * scale, "soleOffset")
  });

  const ownedGeos = [];
  const ownedMats = [];
  const ownedTextures = [];
  let disposed = false;

  const trackGeo = (g) => { ownedGeos.push(g); return g; };
  const makeOwnedMat = (hex, rough, metal) => {
    const m = new THREE.MeshStandardMaterial({
      color: clampAlbedoHex(hex || "#D8C8B8"),
      roughness: clampNum(rough !== undefined ? rough : 0.72, 0.08, 1.0),
      metalness: clampNum(metal !== undefined ? metal : 0.05, 0, 1.0)
    });
    m.userData = Object.assign({}, m.userData, { __ownership: "rig_owned" });
    ownedMats.push(m);
    return m;
  };

  // Respect borrowed caller-supplied materials (never disposed by rig.dispose())
  const resolveMat = (custom, defaultHex, rough, metal) => {
    if (custom && custom.isMaterial) return custom;
    return makeOwnedMat(defaultHex, rough, metal);
  };

  const bodyMat = resolveMat(opts.material || opts.bodyMaterial, opts.color || opts.bodyColor || "#D8DCE6", 0.76, 0.04);
  const jointMat = resolveMat(opts.jointMaterial, opts.jointColor || "#3D4756", 0.55, 0.22);
  const accentMat = resolveMat(opts.accentMaterial, opts.accentColor || "#38BDF8", 0.68, 0.08);
  const footMat = resolveMat(opts.footMaterial, opts.footColor || "#2C3440", 0.62, 0.12);
  const castShadowOpt = opts.castShadow !== false;
  const receiveShadowOpt = opts.receiveShadow !== false;
  const enableContactShadow = opts.contactShadow !== false;
  const shouldAttach = opts.attach !== undefined ? opts.attach !== false : (opts.autoAdd !== false);

  // Build exact required anatomical hierarchy
  const root = new THREE.Group();
  root.name = opts.name || "v11_mannequin_root";

  const pelvisY = dims.soleOffset + dims.upperLegLength + dims.lowerLegLength;
  const pelvis = new THREE.Group();
  pelvis.name = "pelvis";
  pelvis.position.set(0, pelvisY, 0);
  root.add(pelvis);

  const pelvisMesh = new THREE.Mesh(
    trackGeo(new THREE.CylinderGeometry(dims.pelvisWidth * 0.46, dims.pelvisWidth * 0.50, dims.torsoLength * 0.28, 16)),
    accentMat
  );
  pelvisMesh.position.y = dims.torsoLength * 0.12;
  pelvisMesh.castShadow = true;
  pelvisMesh.receiveShadow = true;
  pelvis.add(pelvisMesh);

  const spineLen = dims.torsoLength * 0.45;
  const chestLen = dims.torsoLength * 0.55;

  const spine = new THREE.Group();
  spine.name = "spine";
  spine.position.set(0, dims.torsoLength * 0.20, 0);
  pelvis.add(spine);

  const spineMesh = new THREE.Mesh(
    trackGeo(new THREE.CylinderGeometry(dims.pelvisWidth * 0.40, dims.pelvisWidth * 0.42, spineLen, 16)),
    bodyMat
  );
  spineMesh.position.y = spineLen * 0.5;
  spineMesh.castShadow = true;
  spine.add(spineMesh);

  const chest = new THREE.Group();
  chest.name = "chest";
  chest.position.set(0, spineLen, 0);
  spine.add(chest);

  const chestMesh = new THREE.Mesh(
    trackGeo(new THREE.CylinderGeometry(dims.shoulderWidth * 0.44, dims.pelvisWidth * 0.40, chestLen, 18)),
    accentMat
  );
  chestMesh.position.y = chestLen * 0.5;
  chestMesh.castShadow = true;
  chest.add(chestMesh);

  const neck = new THREE.Group();
  neck.name = "neck";
  neck.position.set(0, chestLen, 0);
  chest.add(neck);

  const neckMesh = new THREE.Mesh(
    trackGeo(new THREE.CylinderGeometry(dims.headRadius * 0.34, dims.headRadius * 0.40, dims.neckLength, 12)),
    bodyMat
  );
  neckMesh.position.y = dims.neckLength * 0.5;
  neck.add(neckMesh);

  const head = new THREE.Group();
  head.name = "head";
  head.position.set(0, dims.neckLength, 0);
  neck.add(head);

  const headMesh = new THREE.Mesh(
    trackGeo(new THREE.SphereGeometry(dims.headRadius, 18, 14)),
    bodyMat
  );
  headMesh.position.y = dims.headRadius * 0.95;
  headMesh.scale.set(0.92, 1.08, 0.96);
  headMesh.castShadow = true;
  head.add(headMesh);

  // Helper to create +Y canonical limb segment (pivot at y=0, visual extends 0 -> +len)
  function addLimbSegmentMesh(parentGrp, len, rTop, rBot, mat) {
    const jointSphere = new THREE.Mesh(trackGeo(new THREE.SphereGeometry(Math.max(rTop, rBot) * 0.96, 12, 10)), jointMat);
    parentGrp.add(jointSphere);
    const seg = new THREE.Mesh(trackGeo(new THREE.CylinderGeometry(rTop, rBot, len, 14)), mat);
    seg.position.y = len * 0.5;
    seg.castShadow = true;
    seg.receiveShadow = true;
    parentGrp.add(seg);
    return seg;
  }

  function buildArm(sideSign, sideName) {
    const shoulder = new THREE.Group();
    shoulder.name = sideName + "Shoulder";
    shoulder.position.set(sideSign * dims.shoulderWidth * 0.52, chestLen * 0.86, 0);
    chest.add(shoulder);

    const upperArm = new THREE.Group();
    upperArm.name = sideName + "UpperArm";
    // Natural hanging rest pose: canonical +Y rotated downward (-Y) with slight outward offset
    upperArm.rotation.z = sideSign * (Math.PI - 0.10);
    shoulder.add(upperArm);
    addLimbSegmentMesh(upperArm, dims.upperArmLength, 0.036 * scale, 0.044 * scale, bodyMat);

    const lowerArm = new THREE.Group();
    lowerArm.name = sideName + "LowerArm";
    lowerArm.position.set(0, dims.upperArmLength, 0);
    upperArm.add(lowerArm);
    addLimbSegmentMesh(lowerArm, dims.lowerArmLength, 0.028 * scale, 0.035 * scale, bodyMat);

    const hand = new THREE.Group();
    hand.name = sideName + "Hand";
    hand.position.set(0, dims.lowerArmLength, 0);
    lowerArm.add(hand);
    const handMesh = new THREE.Mesh(
      trackGeo(new THREE.BoxGeometry(0.055 * scale, dims.handLength, 0.028 * scale)),
      bodyMat
    );
    handMesh.position.y = dims.handLength * 0.45;
    handMesh.castShadow = true;
    hand.add(handMesh);

    return { shoulder, upperArm, lowerArm, hand };
  }

  function buildLeg(sideSign, sideName) {
    const upperLeg = new THREE.Group();
    upperLeg.name = sideName + "UpperLeg";
    upperLeg.position.set(sideSign * dims.pelvisWidth * 0.36, 0, 0);
    // Natural standing rest pose: canonical +Y points straight down (-Y)
    upperLeg.rotation.z = Math.PI;
    pelvis.add(upperLeg);
    addLimbSegmentMesh(upperLeg, dims.upperLegLength, 0.052 * scale, 0.068 * scale, accentMat);

    const lowerLeg = new THREE.Group();
    lowerLeg.name = sideName + "LowerLeg";
    lowerLeg.position.set(0, dims.upperLegLength, 0);
    upperLeg.add(lowerLeg);
    addLimbSegmentMesh(lowerLeg, dims.lowerLegLength, 0.038 * scale, 0.050 * scale, bodyMat);

    const foot = new THREE.Group();
    foot.name = sideName + "Foot";
    foot.position.set(0, dims.lowerLegLength, 0);
    // Counter-rotate foot so local +Y of foot points up while leg +Y points down
    foot.rotation.z = Math.PI;
    lowerLeg.add(foot);

    const footMesh = new THREE.Mesh(
      trackGeo(new THREE.BoxGeometry(0.082 * scale, dims.footHeight, dims.footLength)),
      footMat
    );
    // Ankle pivot is at foot local (0, 0, 0); sole sits at y = -soleOffset
    footMesh.position.set(0, -dims.soleOffset + dims.footHeight * 0.5, dims.footLength * 0.24);
    footMesh.castShadow = true;
    footMesh.receiveShadow = true;
    foot.add(footMesh);

    return { upperLeg, lowerLeg, foot };
  }

  const leftArm = buildArm(-1, "left");
  const rightArm = buildArm(1, "right");
  const leftLeg = buildLeg(-1, "left");
  const rightLeg = buildLeg(1, "right");

  const joints = Object.freeze({
    root,
    pelvis,
    spine,
    chest,
    neck,
    head,
    leftShoulder: leftArm.shoulder,
    leftUpperArm: leftArm.upperArm,
    leftLowerArm: leftArm.lowerArm,
    leftHand: leftArm.hand,
    rightShoulder: rightArm.shoulder,
    rightUpperArm: rightArm.upperArm,
    rightLowerArm: rightArm.lowerArm,
    rightHand: rightArm.hand,
    leftUpperLeg: leftLeg.upperLeg,
    leftLowerLeg: leftLeg.lowerLeg,
    leftFoot: leftLeg.foot,
    rightUpperLeg: rightLeg.upperLeg,
    rightLowerLeg: rightLeg.lowerLeg,
    rightFoot: rightLeg.foot
  });

  // Pre-allocated scratch buffers so per-frame IK calls avoid allocations
  const scratch = {
    vRoot: new THREE.Vector3(),
    vTarget: new THREE.Vector3(),
    vPole: new THREE.Vector3(),
    vFootWorld: new THREE.Vector3(),
    vPelvisWorld: new THREE.Vector3(),
    vHeadWorld: new THREE.Vector3(),
    vChestWorld: new THREE.Vector3(),
    vDiff: new THREE.Vector3(),
    qParent: new THREE.Quaternion(),
    qUpperWorld: new THREE.Quaternion(),
    qLowerWorld: new THREE.Quaternion(),
    qLocal: new THREE.Quaternion(),
    qRootWorld: new THREE.Quaternion(),
    ikOut: {
      rootPos: new THREE.Vector3(),
      midPos: new THREE.Vector3(),
      clampedEndPos: new THREE.Vector3(),
      upperRot: new THREE.Quaternion(),
      lowerRot: new THREE.Quaternion(),
      reach: { requested: 0, used: 0, min: 0, max: 0, clamped: false }
    }
  };

  let contactShadowMesh = null;

  function ensureNotDisposed(methodName) {
    if (disposed) {
      throw new Error(`[sc.rig.${methodName}] Rig has already been disposed.`);
    }
  }

  function resolveSide(side, methodName) {
    const s = String(side || "").toLowerCase().trim();
    if (s !== "left" && s !== "right") {
      throw new Error(`[sc.rig.${methodName}] Invalid side "${side}": expected "left" or "right".`);
    }
    return s;
  }

  function evalGroundY(groundYOrFn, x, z, frameVal) {
    if (typeof groundYOrFn === "function") {
      const y = Number(groundYOrFn(x, z, frameVal !== undefined ? frameVal : 0));
      if (!Number.isFinite(y)) {
        throw new Error(`[sc.rig] groundYFn(${x}, ${z}, ${frameVal}) returned non-finite value ${y}.`);
      }
      return y;
    }
    const y = Number(groundYOrFn !== undefined ? groundYOrFn : 0);
    if (!Number.isFinite(y)) {
      throw new Error(`[sc.rig] groundY must be finite, got ${groundYOrFn}.`);
    }
    return y;
  }

  function apply2BoneToLimb(upperBone, lowerBone, endBone, len1, len2, targetVec, poleVec, keepEndUpright) {
    root.updateMatrixWorld(true);
    upperBone.getWorldPosition(scratch.vRoot);

    const ik = solve2BoneIK(scratch.vRoot, targetVec, len1, len2, poleVec, scratch.ikOut);

    // Convert upper world quaternion -> upper local quaternion relative to actual parent world quaternion
    if (upperBone.parent) {
      upperBone.parent.getWorldQuaternion(scratch.qParent);
    } else {
      scratch.qParent.identity();
    }
    worldToLocalQuaternion(scratch.qParent, ik.upperRot, scratch.qLocal);
    upperBone.quaternion.copy(scratch.qLocal);
    upperBone.updateMatrixWorld(true);

    // Convert lower world quaternion -> lower local quaternion relative to updated upperBone world quaternion
    upperBone.getWorldQuaternion(scratch.qUpperWorld);
    worldToLocalQuaternion(scratch.qUpperWorld, ik.lowerRot, scratch.qLocal);
    lowerBone.quaternion.copy(scratch.qLocal);
    lowerBone.updateMatrixWorld(true);

    if (keepEndUpright && endBone) {
      root.getWorldQuaternion(scratch.qRootWorld);
      lowerBone.getWorldQuaternion(scratch.qLowerWorld);
      worldToLocalQuaternion(scratch.qLowerWorld, scratch.qRootWorld, scratch.qLocal);
      endBone.quaternion.copy(scratch.qLocal);
      endBone.updateMatrixWorld(true);
    }

    return ik;
  }

  function stepFoot(side, targetVec3, poleVec3, stepOpts) {
    ensureNotDisposed("stepFoot");
    const s = resolveSide(side, "stepFoot");
    const o = stepOpts || {};
    const leg = s === "left" ? leftLeg : rightLeg;
    const tgt = v11EnsureFiniteVec3(targetVec3, "targetVec3");
    const ankleY = o.isSoleTarget ? (tgt.y + dims.soleOffset) : tgt.y;
    scratch.vTarget.set(tgt.x, ankleY, tgt.z);

    if (poleVec3) {
      const pv = v11EnsureFiniteVec3(poleVec3, "poleVec3");
      scratch.vPole.set(pv.x, pv.y, pv.z);
    } else {
      // Forward knee pole relative to root facing (+Z)
      root.updateMatrixWorld(true);
      leg.upperLeg.getWorldPosition(scratch.vRoot);
      scratch.vPole.set(0, -dims.upperLegLength * 0.5, 0.85 * scale);
      root.getWorldQuaternion(scratch.qRootWorld);
      scratch.vPole.applyQuaternion(scratch.qRootWorld).add(scratch.vRoot);
    }

    const ik = apply2BoneToLimb(
      leg.upperLeg,
      leg.lowerLeg,
      leg.foot,
      dims.upperLegLength,
      dims.lowerLegLength,
      scratch.vTarget,
      scratch.vPole,
      o.keepFootLevel !== false
    );

    return {
      side: s,
      anklePos: ik.clampedEndPos.clone(),
      kneePos: ik.midPos.clone(),
      soleY: ik.clampedEndPos.y - dims.soleOffset,
      clamped: ik.reach.clamped,
      reach: Object.assign({}, ik.reach)
    };
  }

  function lockFootToGround(side, groundYOrFn, frameOrTarget) {
    ensureNotDisposed("lockFootToGround");
    const s = resolveSide(side, "lockFootToGround");
    const leg = s === "left" ? leftLeg : rightLeg;
    root.updateMatrixWorld(true);
    leg.foot.getWorldPosition(scratch.vFootWorld);
    let fx = scratch.vFootWorld.x;
    let fz = scratch.vFootWorld.z;
    let frameVal = 0;
    if (frameOrTarget && typeof frameOrTarget === "object") {
      if (Number.isFinite(Number(frameOrTarget.x))) fx = Number(frameOrTarget.x);
      if (Number.isFinite(Number(frameOrTarget.z))) fz = Number(frameOrTarget.z);
      if (Number.isFinite(Number(frameOrTarget.frame))) frameVal = Number(frameOrTarget.frame);
    } else if (frameOrTarget !== undefined && frameOrTarget !== null) {
      frameVal = Number(frameOrTarget) || 0;
    }
    const prevSoleY = scratch.vFootWorld.y - dims.soleOffset;
    const groundY = evalGroundY(groundYOrFn, fx, fz, frameVal);
    const res = stepFoot(s, { x: fx, y: groundY + dims.soleOffset, z: fz }, null, { keepFootLevel: true });
    const soleY = res.anklePos.y - dims.soleOffset;
    return {
      side: s,
      groundY,
      soleOffset: dims.soleOffset,
      anklePos: res.anklePos,
      kneePos: res.kneePos,
      soleY,
      footBottomY: soleY,
      deltaY: soleY - prevSoleY,
      clamped: res.clamped,
      reach: res.reach
    };
  }

  function reachHand(side, targetVec3, poleVec3, reachOpts) {
    ensureNotDisposed("reachHand");
    const s = resolveSide(side, "reachHand");
    const o = reachOpts || {};
    const arm = s === "left" ? leftArm : rightArm;
    const tgt = v11EnsureFiniteVec3(targetVec3, "targetVec3");
    scratch.vTarget.set(tgt.x, tgt.y, tgt.z);

    let clearanceApplied = false;
    // Explicit radial clearance protection against head/torso/prop collisions
    if (o.clearance) {
      root.updateMatrixWorld(true);
      const spheres = [];
      if (o.clearance === true) {
        head.getWorldPosition(scratch.vHeadWorld);
        scratch.vHeadWorld.y += dims.headRadius * 0.95;
        chest.getWorldPosition(scratch.vChestWorld);
        scratch.vChestWorld.y += chestLen * 0.5;
        spheres.push(
          { cx: scratch.vHeadWorld.x, cy: scratch.vHeadWorld.y, cz: scratch.vHeadWorld.z, r: dims.headRadius * 1.35 },
          { cx: scratch.vChestWorld.x, cy: scratch.vChestWorld.y, cz: scratch.vChestWorld.z, r: dims.shoulderWidth * 0.45 }
        );
      } else if (typeof o.clearance === "object") {
        const list = Array.isArray(o.clearance) ? o.clearance : [o.clearance];
        for (let i = 0; i < list.length; i++) {
          const item = list[i];
          if (item && item.center && Number.isFinite(Number(item.radius)) && Number(item.radius) > 0) {
            const c = v11EnsureFiniteVec3(item.center, "clearance.center");
            spheres.push({ cx: c.x, cy: c.y, cz: c.z, r: Number(item.radius) });
          }
        }
      }
      for (let i = 0; i < spheres.length; i++) {
        const sp = spheres[i];
        const dx = scratch.vTarget.x - sp.cx;
        const dy = scratch.vTarget.y - sp.cy;
        const dz = scratch.vTarget.z - sp.cz;
        const dist = Math.hypot(dx, dy, dz);
        if (dist < sp.r) {
          const nx = dist > 1e-6 ? dx / dist : (s === "left" ? -1 : 1);
          const ny = dist > 1e-6 ? dy / dist : 0;
          const nz = dist > 1e-6 ? dz / dist : 1;
          scratch.vTarget.set(sp.cx + nx * sp.r, sp.cy + ny * sp.r, sp.cz + nz * sp.r);
          clearanceApplied = true;
        }
      }
    }

    // Target mode: "wrist" (default canonical) or "tip" (adjusts inward by handLength along shoulder->target)
    if (o.targetMode === "tip") {
      root.updateMatrixWorld(true);
      arm.upperArm.getWorldPosition(scratch.vRoot);
      scratch.vDiff.copy(scratch.vTarget).sub(scratch.vRoot);
      const len = scratch.vDiff.length();
      if (len > dims.handLength) {
        scratch.vDiff.multiplyScalar((len - dims.handLength) / len);
        scratch.vTarget.copy(scratch.vRoot).add(scratch.vDiff);
      }
    }

    if (poleVec3) {
      const pv = v11EnsureFiniteVec3(poleVec3, "poleVec3");
      scratch.vPole.set(pv.x, pv.y, pv.z);
    } else {
      // Natural outward-and-back elbow pole relative to shoulder
      root.updateMatrixWorld(true);
      arm.upperArm.getWorldPosition(scratch.vRoot);
      const sideSign = s === "left" ? -1 : 1;
      scratch.vPole.set(sideSign * 0.45 * scale, -0.35 * scale, -0.55 * scale);
      root.getWorldQuaternion(scratch.qRootWorld);
      scratch.vPole.applyQuaternion(scratch.qRootWorld).add(scratch.vRoot);
    }

    const ik = apply2BoneToLimb(
      arm.upperArm,
      arm.lowerArm,
      arm.hand,
      dims.upperArmLength,
      dims.lowerArmLength,
      scratch.vTarget,
      scratch.vPole,
      false
    );

    return {
      side: s,
      targetMode: o.targetMode === "tip" ? "tip" : "wrist",
      wristPos: ik.clampedEndPos.clone(),
      elbowPos: ik.midPos.clone(),
      clamped: ik.reach.clamped,
      clearanceApplied,
      reach: Object.assign({}, ik.reach)
    };
  }

  function updateContactShadow(groundYOrFn, frame) {
    ensureNotDisposed("updateContactShadow");
    if (!contactShadowMesh) {
      const shadowTex = v11CreateProceduralContactShadowTexture();
      ownedTextures.push(shadowTex);
      const shadowGeo = trackGeo(new THREE.PlaneGeometry(0.95 * scale, 0.95 * scale));
      const shadowMat = new THREE.MeshBasicMaterial({
        map: shadowTex,
        transparent: true,
        opacity: clampNum(opts.shadowOpacity !== undefined ? Number(opts.shadowOpacity) : 0.72, 0, 1),
        depthWrite: false
      });
      shadowMat.userData = Object.assign({}, shadowMat.userData, { __ownership: "rig_owned", isOutline: true });
      ownedMats.push(shadowMat);
      contactShadowMesh = new THREE.Mesh(shadowGeo, shadowMat);
      contactShadowMesh.name = "v11_contact_shadow";
      contactShadowMesh.rotation.x = -Math.PI * 0.5;
      contactShadowMesh.renderOrder = 1;
      const targetParent = root.parent || attachScene || root;
      targetParent.add(contactShadowMesh);
    }

    root.updateMatrixWorld(true);
    pelvis.getWorldPosition(scratch.vPelvisWorld);
    const gx = scratch.vPelvisWorld.x;
    const gz = scratch.vPelvisWorld.z;
    const gy = evalGroundY(groundYOrFn, gx, gz, frame);
    const heightAboveGround = Math.max(0, scratch.vPelvisWorld.y - pelvisY - gy);
    const spread = 1 + Math.min(0.6, heightAboveGround * 0.35);
    const fade = clampNum(1 - heightAboveGround * 0.45, 0.15, 1.0);

    if (contactShadowMesh.parent === root) {
      // Convert world position to root-local when shadow is parented under root
      scratch.vTarget.set(gx, gy + 0.008, gz);
      root.worldToLocal(scratch.vTarget);
      contactShadowMesh.position.copy(scratch.vTarget);
    } else {
      contactShadowMesh.position.set(gx, gy + 0.008, gz);
    }
    contactShadowMesh.scale.set(spread, spread, 1);
    contactShadowMesh.material.opacity = clampNum((opts.shadowOpacity !== undefined ? Number(opts.shadowOpacity) : 0.72) * fade, 0, 1);
    return contactShadowMesh;
  }

  function dispose() {
    if (disposed) return;
    disposed = true;
    if (contactShadowMesh && contactShadowMesh.parent) {
      contactShadowMesh.parent.remove(contactShadowMesh);
    }
    if (root.parent) {
      root.parent.remove(root);
    }
    for (let i = 0; i < ownedGeos.length; i++) {
      try { ownedGeos[i].dispose(); } catch (_) {}
    }
    for (let i = 0; i < ownedMats.length; i++) {
      try { ownedMats[i].dispose(); } catch (_) {}
    }
    for (let i = 0; i < ownedTextures.length; i++) {
      try { ownedTextures[i].dispose(); } catch (_) {}
    }
    ownedGeos.length = 0;
    ownedMats.length = 0;
    ownedTextures.length = 0;
    contactShadowMesh = null;
  }

  root.traverse((obj) => {
    if (obj && obj.isMesh) {
      obj.castShadow = castShadowOpt;
      obj.receiveShadow = receiveShadowOpt;
    }
  });

  if (attachScene && typeof attachScene.add === "function" && shouldAttach) {
    attachScene.add(root);
  }
  root.updateMatrixWorld(true);

  if (enableContactShadow) {
    updateContactShadow(0, 0);
  }

  const limbs = Object.freeze({
    leftArm: Object.freeze({
      shoulder: leftArm.shoulder,
      upper: leftArm.upperArm,
      lower: leftArm.lowerArm,
      end: leftArm.hand,
      len1: dims.upperArmLength,
      len2: dims.lowerArmLength
    }),
    rightArm: Object.freeze({
      shoulder: rightArm.shoulder,
      upper: rightArm.upperArm,
      lower: rightArm.lowerArm,
      end: rightArm.hand,
      len1: dims.upperArmLength,
      len2: dims.lowerArmLength
    }),
    leftLeg: Object.freeze({
      upper: leftLeg.upperLeg,
      lower: leftLeg.lowerLeg,
      end: leftLeg.foot,
      len1: dims.upperLegLength,
      len2: dims.lowerLegLength
    }),
    rightLeg: Object.freeze({
      upper: rightLeg.upperLeg,
      lower: rightLeg.lowerLeg,
      end: rightLeg.foot,
      len1: dims.upperLegLength,
      len2: dims.lowerLegLength
    })
  });

  return Object.freeze({
    root,
    joints,
    bones: joints,
    limbs,
    measurements: dims,
    dimensions: dims,
    get contactShadow() { return contactShadowMesh; },
    lockFootToGround,
    reachHand,
    stepFoot,
    updateContactShadow,
    dispose,
    isDisposed: () => disposed
  });
}

function lockMannequinFootToGround(rig, side, groundYOrFn, frame) {
  if (!rig || typeof rig.lockFootToGround !== "function") {
    throw new Error("[sc.rig.lockFootToGround] First argument must be a mannequin rig created by sc.rig.createMannequin().");
  }
  return rig.lockFootToGround(side, groundYOrFn, frame);
}

function makeV11RigNamespace(attachScene) {
  return Object.freeze({
    createMannequin: (options) => createArticulatedMannequin(options, attachScene || null),
    createSculptedMannequin: (options) => createSculptedMannequinRig(options, attachScene || null),
    lockFootToGround: lockMannequinFootToGround
  });
}

const V11_RIG_NAMESPACE = makeV11RigNamespace(null);
