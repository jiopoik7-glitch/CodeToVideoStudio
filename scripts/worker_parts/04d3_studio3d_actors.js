// =======================================================
// STUDIO3D v3.1 — EXPRESSIVE ACTOR RIG SYSTEM (studio3D.actor)
// Curved 512px Face Canvas Patch (9 Moods + Quantized Redraw Cache),
// Chibi Human, Cat/Quadruped, and Sea Creature (Fish & Pistol Shrimp
// with snapClaw + stateless CCD IK-lite aimAntenna) — Phase 4
// =======================================================

const ACTOR_MOOD_PRESETS = Object.freeze({
  neutral: { browTilt: 0.0, browRaise: 0.0, eyeOpen: 1.0, pupilScale: 1.0, mouth: "smile_soft", blush: 0.15, tears: 0 },
  happy:   { browTilt: -0.1, browRaise: 0.25, eyeOpen: 0.85, eyeArc: "happy", pupilScale: 1.05, mouth: "open_happy", blush: 0.55, tears: 0 },
  sad:     { browTilt: -0.45, browRaise: 0.15, eyeOpen: 0.78, pupilScale: 1.08, mouth: "frown", blush: 0.1, tears: 0.25 },
  crying:  { browTilt: -0.55, browRaise: 0.20, eyeOpen: 0.65, eyeArc: "wavy", pupilScale: 1.15, mouth: "wail", blush: 0.45, tears: 1.0 },
  shocked: { browTilt: 0.05, browRaise: 0.55, eyeOpen: 1.25, pupilScale: 0.58, mouth: "o_shock", blush: 0.1, tears: 0 },
  angry:   { browTilt: 0.65, browRaise: -0.25, eyeOpen: 0.78, pupilScale: 0.85, mouth: "grit", blush: 0.3, tears: 0 },
  smug:    { browTilt: 0.22, browRaise: 0.10, eyeOpen: 0.58, pupilScale: 0.95, mouth: "smirk", blush: 0.2, tears: 0 },
  sleepy:  { browTilt: -0.15, browRaise: -0.15, eyeOpen: 0.28, pupilScale: 0.90, mouth: "yawn", blush: 0.25, tears: 0 },
  worry:   { browTilt: -0.50, browRaise: 0.30, eyeOpen: 1.05, pupilScale: 0.88, mouth: "wobble", blush: 0.25, tears: 0.35 }
});

// Pure deterministic auto-blink (0 = open, 1 = closed)
function evalDeterministicBlink(tSec, seed) {
  const period = 3.1 + (createSeededRng(seed)() * 1.4);
  const phase = ((Number(tSec) || 0) + (seed % 7) * 0.37) % period;
  const dur = 0.16;
  if (phase > period - dur) {
    const u = (phase - (period - dur)) / dur;
    return Math.sin(u * Math.PI);
  }
  return 0;
}

// Quantized face state key to skip redundant 512px canvas redraws
function quantizeFaceStateKey(st) {
  const q = (v, n) => Math.round(clampNum(Number(v) || 0, -2, 2) * n);
  return [
    st.mood || "neutral",
    st.species || "human",
    q(st.blink, 10),
    q(st.mouthOpen, 10),
    st.viseme || "rest",
    q(st.lookX, 12),
    q(st.lookY, 12),
    q(st.tears, 8),
    q(st.blush, 8),
    q(st.tearPhase, 8),
    st.eyeColor || "#181C24"
  ].join("|");
}

function createExpressiveFacePatch(opts) {
  const o = opts || {};
  const sz = clampNum(Math.round(Number(o.canvasSize) || 512), 256, 768);
  const c = makeCanvas(sz, sz);
  const g = c.getContext("2d");
  const tex = new THREE.CanvasTexture(c);
  applyColorTexEncoding(tex);
  tex.generateMipmaps = false;
  tex.minFilter = THREE.LinearFilter;
  tex.magFilter = THREE.LinearFilter;

  const species = String(o.species || "human").toLowerCase();
  const eyeColor = o.eyeColor || "#161B24";
  const irisColor = o.irisColor || (species === "cat" ? "#3B8256" : "#2563EB");
  const radius = Number(o.radius || 0.44);
  const phiSpan = Number(o.phiSpan || Math.PI * 0.56);
  const thetaStart = Number(o.thetaStart || Math.PI * 0.24);
  const thetaSpan = Number(o.thetaSpan || Math.PI * 0.52);

  // Curved spherical patch centered on +Z face direction (phi = +PI/2 in Three.js SphereGeometry maps to +Z? Wait: x=-R*cos(phi)*sin(theta), z=R*sin(phi)*sin(theta))
  // So phi = PI/2 -> x=0, z=+R! Center phiStart = PI/2 - phiSpan/2
  const geo = new THREE.SphereGeometry(radius, 18, 12, Math.PI * 0.5 - phiSpan * 0.5, phiSpan, thetaStart, thetaSpan);
  const mat = new THREE.MeshBasicMaterial({
    map: tex,
    transparent: true,
    depthWrite: false,
    toneMapped: false,
    polygonOffset: true,
    polygonOffsetFactor: -2,
    polygonOffsetUnits: -2
  });
  const mesh = new THREE.Mesh(geo, mat);
  mesh.userData = { isFacePatch: true, noOutline: true, __ephemeralGeo: true, __ephemeralMat: true, __ephemeralTex: tex };

  const state = {
    mood: "neutral",
    species,
    eyeColor,
    irisColor,
    blink: 0,
    mouthOpen: 0,
    viseme: "rest",
    lookX: 0,
    lookY: 0,
    tears: 0,
    blush: 0.18,
    tearPhase: 0
  };
  let lastKey = "";

  function drawFaceCanvas(st) {
    const k = quantizeFaceStateKey(st);
    if (k === lastKey) return false;
    lastKey = k;

    const preset = ACTOR_MOOD_PRESETS[st.mood] || ACTOR_MOOD_PRESETS.neutral;
    g.clearRect(0, 0, sz, sz);
    g.save();
    g.lineCap = "round";
    g.lineJoin = "round";

    const cx = sz * 0.5;
    const eyeY = sz * 0.46;
    const eyeDx = sz * (species === "cat" ? 0.19 : 0.175);
    const eyeR = sz * (species === "cat" ? 0.088 : 0.076);
    const openAmt = clampNum((preset.eyeOpen || 1) * (1 - clampNum(st.blink, 0, 1)), 0.04, 1.3);
    const lx = clampNum(st.lookX, -1, 1) * eyeR * 0.34;
    const ly = clampNum(-st.lookY, -1, 1) * eyeR * 0.28;

    // 1. Cheek Blush
    const blushA = clampNum(st.blush !== undefined ? st.blush : preset.blush, 0, 1);
    if (blushA > 0.03) {
      for (let side = -1; side <= 1; side += 2) {
        const bx = cx + side * sz * 0.24;
        const by = sz * 0.59;
        const rg = g.createRadialGradient(bx, by, 2, bx, by, sz * 0.085);
        rg.addColorStop(0, "rgba(244, 114, 132, " + (blushA * 0.58).toFixed(3) + ")");
        rg.addColorStop(1, "rgba(244, 114, 132, 0)");
        g.fillStyle = rg;
        g.beginPath();
        g.ellipse(bx, by, sz * 0.085, sz * 0.052, 0, 0, Math.PI * 2);
        g.fill();
      }
    }

    // 2. Eyes (Left & Right)
    for (let side = -1; side <= 1; side += 2) {
      const ex = cx + side * eyeDx;
      if (preset.eyeArc === "happy" && st.blink < 0.5) {
        // Joyful curved "^ ^" arc eyes
        g.strokeStyle = "#161B24";
        g.lineWidth = sz * 0.024;
        g.beginPath();
        g.arc(ex, eyeY + eyeR * 0.28, eyeR * 0.78, Math.PI * 1.15, Math.PI * 1.85);
        g.stroke();
      } else if (openAmt < 0.16) {
        // Closed blink arc
        g.strokeStyle = "#161B24";
        g.lineWidth = sz * 0.022;
        g.beginPath();
        g.moveTo(ex - eyeR * 0.85, eyeY);
        g.quadraticCurveTo(ex, eyeY + eyeR * 0.24, ex + eyeR * 0.85, eyeY);
        g.stroke();
      } else {
        const ry = eyeR * Math.min(1.15, openAmt);
        // Sclera (max albedo #F2EFE6)
        g.fillStyle = "#F2EFE6";
        g.beginPath();
        g.ellipse(ex, eyeY, eyeR, ry, 0, 0, Math.PI * 2);
        g.fill();
        g.strokeStyle = "#161B24";
        g.lineWidth = sz * 0.015;
        g.stroke();

        // Clip iris/pupil inside sclera
        g.save();
        g.beginPath();
        g.ellipse(ex, eyeY, eyeR * 0.94, ry * 0.94, 0, 0, Math.PI * 2);
        g.clip();

        const pScale = preset.pupilScale || 1.0;
        const irisR = eyeR * 0.64 * pScale;
        g.fillStyle = st.irisColor;
        g.beginPath();
        g.arc(ex + lx, eyeY + ly, irisR, 0, Math.PI * 2);
        g.fill();

        g.fillStyle = "#12151C";
        g.beginPath();
        if (species === "cat" && st.mood !== "shocked") {
          g.ellipse(ex + lx, eyeY + ly, irisR * 0.44, irisR * 0.76, 0, 0, Math.PI * 2);
        } else {
          g.arc(ex + lx, eyeY + ly, irisR * 0.56, 0, Math.PI * 2);
        }
        g.fill();

        // Crisp anime specular catchlight
        g.fillStyle = "#F2EFE6";
        g.beginPath();
        g.arc(ex + lx - irisR * 0.30, eyeY + ly - irisR * 0.32, eyeR * 0.22, 0, Math.PI * 2);
        g.fill();
        g.beginPath();
        g.arc(ex + lx + irisR * 0.25, eyeY + ly + irisR * 0.28, eyeR * 0.10, 0, Math.PI * 2);
        g.fill();
        g.restore();

        // Upper eyelash thickness
        g.strokeStyle = "#141820";
        g.lineWidth = sz * 0.022;
        g.beginPath();
        g.ellipse(ex, eyeY, eyeR, ry, 0, Math.PI * 1.12, Math.PI * 1.88);
        g.stroke();
      }

      // 3. Eyebrows
      const bY = eyeY - eyeR * 1.38 - (preset.browRaise || 0) * sz * 0.055;
      const tilt = (preset.browTilt || 0) * side * sz * 0.048;
      g.strokeStyle = "#1B202C";
      g.lineWidth = sz * 0.022;
      g.beginPath();
      g.moveTo(ex - eyeR * 0.82, bY - tilt);
      g.quadraticCurveTo(ex, bY - sz * 0.018, ex + eyeR * 0.82, bY + tilt);
      g.stroke();

      // 4. Tears (for sad / crying / worry)
      const tearAmt = clampNum(st.tears !== undefined ? st.tears : preset.tears, 0, 1);
      if (tearAmt > 0.1) {
        g.fillStyle = "rgba(116, 206, 245, " + (0.65 + tearAmt * 0.3).toFixed(2) + ")";
        g.strokeStyle = "#2A6B8F";
        g.lineWidth = sz * 0.008;
        // Glistening tear pool at lower lid
        g.beginPath();
        g.ellipse(ex, eyeY + eyeR * 0.82, eyeR * 0.52, eyeR * 0.22 * tearAmt, 0, 0, Math.PI * 2);
        g.fill();
        if (tearAmt > 0.5) {
          // Animated falling teardrop pure from tearPhase
          const dropY = eyeY + eyeR * 1.0 + ((st.tearPhase + (side > 0 ? 0.45 : 0)) % 1) * sz * 0.24;
          const dropX = ex + side * sz * 0.03;
          g.beginPath();
          g.moveTo(dropX, dropY - sz * 0.032);
          g.quadraticCurveTo(dropX + sz * 0.026, dropY + sz * 0.015, dropX, dropY + sz * 0.032);
          g.quadraticCurveTo(dropX - sz * 0.026, dropY + sz * 0.015, dropX, dropY - sz * 0.032);
          g.fill();
          g.stroke();
        }
      }
    }

    // 5. Species Nose & Whiskers (for Cat)
    if (species === "cat") {
      const ny = sz * 0.575;
      g.fillStyle = "#E58796";
      g.strokeStyle = "#161B24";
      g.lineWidth = sz * 0.010;
      g.beginPath();
      g.moveTo(cx - sz * 0.028, ny - sz * 0.014);
      g.lineTo(cx + sz * 0.028, ny - sz * 0.014);
      g.lineTo(cx, ny + sz * 0.018);
      g.closePath();
      g.fill();
      g.stroke();

      g.strokeStyle = "#242A36";
      g.lineWidth = sz * 0.010;
      for (let side = -1; side <= 1; side += 2) {
        for (let wi = -1; wi <= 1; wi++) {
          g.beginPath();
          g.moveTo(cx + side * sz * 0.22, sz * 0.59 + wi * sz * 0.028);
          g.lineTo(cx + side * sz * 0.37, sz * 0.58 + wi * sz * 0.044);
          g.stroke();
        }
      }
    }

    // 6. Mouth / Visemes
    const my = sz * (species === "cat" ? 0.655 : 0.67);
    const mOpen = clampNum(st.mouthOpen || 0, 0, 1);
    const vis = String(st.viseme || "rest").toUpperCase();
    const mouthStyle = preset.mouth || "smile_soft";

    g.strokeStyle = "#161B24";
    g.lineWidth = sz * 0.020;

    if (vis === "O" || mouthStyle === "o_shock" || (mouthStyle === "yawn" && mOpen > 0.2)) {
      const rx = sz * (mouthStyle === "o_shock" ? 0.058 : 0.046);
      const ry = sz * (mouthStyle === "o_shock" ? 0.072 : 0.056) * (0.75 + mOpen * 0.45);
      g.fillStyle = "#8A2B3B";
      g.beginPath();
      g.ellipse(cx, my + sz * 0.01, rx, ry, 0, 0, Math.PI * 2);
      g.fill();
      g.stroke();
    } else if (vis === "A" || mouthStyle === "open_happy" || mouthStyle === "wail" || mOpen > 0.35) {
      const w = sz * (mouthStyle === "wail" ? 0.105 : 0.095);
      const h = sz * (0.045 + Math.max(mOpen, mouthStyle === "wail" ? 0.72 : 0.55) * 0.06);
      g.fillStyle = "#8C2D3D";
      g.beginPath();
      if (mouthStyle === "wail") {
        g.moveTo(cx - w, my + h * 0.4);
        g.quadraticCurveTo(cx, my - h * 0.9, cx + w, my + h * 0.4);
        g.quadraticCurveTo(cx, my + h * 0.75, cx - w, my + h * 0.4);
      } else {
        g.moveTo(cx - w, my - h * 0.25);
        g.lineTo(cx + w, my - h * 0.25);
        g.quadraticCurveTo(cx, my + h * 1.15, cx - w, my - h * 0.25);
      }
      g.closePath();
      g.fill();
      g.stroke();
      // Tongue accent
      g.fillStyle = "#E56B7F";
      g.beginPath();
      g.ellipse(cx, my + h * 0.38, w * 0.48, h * 0.24, 0, 0, Math.PI * 2);
      g.fill();
    } else if (mouthStyle === "frown" || mouthStyle === "wobble") {
      g.beginPath();
      if (mouthStyle === "wobble") {
        g.moveTo(cx - sz * 0.075, my + sz * 0.015);
        g.bezierCurveTo(cx - sz * 0.03, my - sz * 0.025, cx + sz * 0.03, my + sz * 0.035, cx + sz * 0.075, my + sz * 0.005);
      } else {
        g.moveTo(cx - sz * 0.07, my + sz * 0.028);
        g.quadraticCurveTo(cx, my - sz * 0.026, cx + sz * 0.07, my + sz * 0.028);
      }
      g.stroke();
    } else if (mouthStyle === "grit") {
      g.fillStyle = "#F2EFE6";
      g.beginPath();
      g.roundRect(cx - sz * 0.08, my - sz * 0.026, sz * 0.16, sz * 0.052, sz * 0.016);
      g.fill();
      g.stroke();
      g.lineWidth = sz * 0.010;
      g.beginPath();
      g.moveTo(cx - sz * 0.08, my);
      g.lineTo(cx + sz * 0.08, my);
      g.stroke();
    } else if (mouthStyle === "smirk") {
      g.beginPath();
      g.moveTo(cx - sz * 0.06, my + sz * 0.012);
      g.quadraticCurveTo(cx + sz * 0.02, my + sz * 0.016, cx + sz * 0.08, my - sz * 0.024);
      g.stroke();
    } else if (species === "cat") {
      // Cute ":3" cat mouth
      g.beginPath();
      g.moveTo(cx - sz * 0.075, my - sz * 0.008);
      g.quadraticCurveTo(cx - sz * 0.035, my + sz * 0.038, cx, my);
      g.quadraticCurveTo(cx + sz * 0.035, my + sz * 0.038, cx + sz * 0.075, my - sz * 0.008);
      g.stroke();
    } else {
      g.beginPath();
      g.moveTo(cx - sz * 0.065, my - sz * 0.006);
      g.quadraticCurveTo(cx, my + sz * 0.038, cx + sz * 0.065, my - sz * 0.006);
      g.stroke();
    }

    g.restore();
    tex.needsUpdate = true;
    return true;
  }

  drawFaceCanvas(state);

  return {
    mesh,
    canvas: c,
    texture: tex,
    state,
    apply(nameOrOpts) {
      if (typeof nameOrOpts === "string") {
        const m = nameOrOpts.toLowerCase().trim();
        state.mood = ACTOR_MOOD_PRESETS[m] ? m : "neutral";
        const pr = ACTOR_MOOD_PRESETS[state.mood];
        state.tears = pr.tears || 0;
        state.blush = pr.blush !== undefined ? pr.blush : 0.18;
      } else if (nameOrOpts && typeof nameOrOpts === "object") {
        if (nameOrOpts.mood !== undefined) {
          const m = String(nameOrOpts.mood).toLowerCase().trim();
          state.mood = ACTOR_MOOD_PRESETS[m] ? m : "neutral";
          const pr = ACTOR_MOOD_PRESETS[state.mood];
          if (nameOrOpts.tears === undefined) state.tears = pr.tears || 0;
          if (nameOrOpts.blush === undefined) state.blush = pr.blush !== undefined ? pr.blush : 0.18;
        }
        if (nameOrOpts.blink !== undefined) state.blink = clampNum(nameOrOpts.blink, 0, 1);
        if (nameOrOpts.mouthOpen !== undefined) state.mouthOpen = clampNum(nameOrOpts.mouthOpen, 0, 1);
        if (nameOrOpts.viseme !== undefined) state.viseme = String(nameOrOpts.viseme);
        if (nameOrOpts.lookX !== undefined) state.lookX = clampNum(nameOrOpts.lookX, -1, 1);
        if (nameOrOpts.lookY !== undefined) state.lookY = clampNum(nameOrOpts.lookY, -1, 1);
        if (nameOrOpts.tears !== undefined) state.tears = clampNum(nameOrOpts.tears, 0, 1);
        if (nameOrOpts.blush !== undefined) state.blush = clampNum(nameOrOpts.blush, 0, 1);
        if (nameOrOpts.tearPhase !== undefined) state.tearPhase = Number(nameOrOpts.tearPhase) || 0;
      }
      return drawFaceCanvas(state);
    },
    getStateKey: () => lastKey,
    dispose() {
      try { geo.dispose(); } catch (_) {}
      try { mat.dispose(); } catch (_) {}
      try { tex.dispose(); } catch (_) {}
    }
  };
}

function makeAnchorNode(parent, name, x, y, z) {
  const node = new THREE.Object3D();
  node.name = "anchor_" + name;
  node.position.set(x, y, z);
  parent.add(node);
  return node;
}

function applyExpressionTrack(faceRig, keyframes, tSec, seed) {
  if (!Array.isArray(keyframes) || keyframes.length === 0) return;
  const tt = Number(tSec) || 0;
  let active = keyframes[0];
  for (let i = 0; i < keyframes.length; i++) {
    if ((keyframes[i].t || 0) <= tt) active = keyframes[i];
  }
  const autoBlink = active.blink !== undefined ? active.blink : evalDeterministicBlink(tt, seed || 1);
  faceRig.apply(Object.assign({}, active, {
    blink: autoBlink,
    tearPhase: (tt * 1.45) % 1
  }));
}

function evalActorAutoLipSync(tt) {
  const react = typeof globalThis !== "undefined" ? globalThis.__currentAudioReact : null;
  const fpsVal = (react && react.fps) ? Number(react.fps) : 30;
  const fIdx = Math.max(0, Math.round((Number(tt) || 0) * fpsVal));
  if (react && typeof react.vo === "function") {
    const vo = react.vo(fIdx);
    if (vo) {
      const mOpen = clampNum(Number(vo.mouthOpen ?? vo.rms ?? 0), 0, 1);
      const vis = mOpen > 0.58 ? "A" : (mOpen > 0.24 ? "O" : "rest");
      return {
        active: !!vo.active || mOpen > 0.12,
        mouthOpen: mOpen,
        viseme: vis,
        syllablePulse: clampNum(Number(vo.syllablePulse ?? mOpen), 0, 1)
      };
    }
  }
  const wave = Math.max(0, Math.sin(tt * 11.5) * 0.65 + Math.sin(tt * 5.3) * 0.35);
  return {
    active: wave > 0.15,
    mouthOpen: clampNum(wave, 0, 1),
    viseme: wave > 0.55 ? "A" : (wave > 0.22 ? "O" : "rest"),
    syllablePulse: clampNum(wave, 0, 1)
  };
}


function clampHeadLookAt(headPivot, root, targetVecOrArr, maxYaw, maxPitch) {
  if (!headPivot || !targetVecOrArr) return;
  let tx, ty, tz;
  if (Array.isArray(targetVecOrArr)) {
    tx = Number(targetVecOrArr[0]) || 0;
    ty = Number(targetVecOrArr[1]) || 0;
    tz = Number(targetVecOrArr[2]) || 0;
  } else if (targetVecOrArr.isVector3 || typeof targetVecOrArr.x === "number") {
    tx = Number(targetVecOrArr.x) || 0;
    ty = Number(targetVecOrArr.y) || 0;
    tz = Number(targetVecOrArr.z) || 0;
  } else {
    return;
  }
  root.updateMatrixWorld(true);
  const worldHead = new THREE.Vector3();
  headPivot.getWorldPosition(worldHead);
  const localTarget = new THREE.Vector3(tx - worldHead.x, ty - worldHead.y, tz - worldHead.z);
  // Rotate direction into root's local frame
  const invQ = root.quaternion.clone().invert();
  localTarget.applyQuaternion(invQ);
  const yaw = Math.atan2(localTarget.x, Math.max(0.05, localTarget.z));
  const horiz = Math.hypot(localTarget.x, localTarget.z);
  const pitch = -Math.atan2(localTarget.y, Math.max(0.05, horiz));
  headPivot.rotation.y = clampNum(yaw, -(maxYaw || 0.72), maxYaw || 0.72);
  headPivot.rotation.x = clampNum(pitch, -(maxPitch || 0.45), maxPitch || 0.45);
}

// =======================================================
// ACTOR BUILDERS: ChibiHuman, Cat/Quadruped, SeaCreature
// =======================================================
function makeStudio3DActorApi(sceneObj, enableShadows, W, H, frameT) {

  // 1. Stylized Chibi Human Builder
  function addChibiHuman(opts) {
    const o = opts || {};
    const root = new THREE.Group();
    const pos = o.pos || [0, 0, 0];
    const scale = Number(o.scale !== undefined ? o.scale : 1.0);
    const seed = o.seed !== undefined ? o.seed : 401;

    const skinMat = createToonMaterial(o.skinColor || "#EFC4A4", { steps: 3, shadowTint: "#6D3B32" });
    const shirtMat = createToonMaterial(o.shirtColor || o.outfitColor || "#3B7BD6", { steps: 3 });
    const pantsMat = createToonMaterial(o.pantsColor || "#2B3444", { steps: 3 });
    const hairMat = createToonMaterial(o.hairColor || "#282328", { steps: 3 });
    const shoeMat = createToonMaterial(o.shoeColor || "#D64550", { steps: 3 });

    const bodyPivot = new THREE.Group();
    root.add(bodyPivot);

    // Legs & shoes
    const legGeo = buildCapsuleGeo(0.11, 0.34, 5, 12);
    const legL = new THREE.Mesh(legGeo, pantsMat);
    legL.position.set(-0.15, 0.28, 0);
    legL.castShadow = enableShadows;
    bodyPivot.add(legL);

    const legR = new THREE.Mesh(legGeo, pantsMat);
    legR.position.set(0.15, 0.28, 0);
    legR.castShadow = enableShadows;
    bodyPivot.add(legR);

    const shoeGeo = buildRoundedBoxGeo(0.19, 0.12, 0.28, 0.04, 2);
    const shoeL = new THREE.Mesh(shoeGeo, shoeMat);
    shoeL.position.set(0, -0.22, 0.05);
    legL.add(shoeL);
    const shoeR = new THREE.Mesh(shoeGeo, shoeMat);
    shoeR.position.set(0, -0.22, 0.05);
    legR.add(shoeR);

    // Soft bean torso
    const torsoGeo = buildBeanGeo({ rx: 0.34, ry: 0.44, rz: 0.28, belly: 0.14, taper: 0.18 });
    const torso = new THREE.Mesh(torsoGeo, shirtMat);
    torso.position.set(0, 0.88, 0);
    torso.castShadow = enableShadows;
    torso.receiveShadow = enableShadows;
    bodyPivot.add(torso);

    // Arms with shoulder pivots
    const armGeo = buildCapsuleGeo(0.088, 0.36, 5, 10);
    const handGeo = new THREE.SphereGeometry(0.095, 12, 10);

    const armLPivot = new THREE.Group();
    armLPivot.position.set(-0.36, 1.12, 0);
    const armL = new THREE.Mesh(armGeo, shirtMat);
    armL.position.set(0, -0.22, 0);
    armL.castShadow = enableShadows;
    const handLMesh = new THREE.Mesh(handGeo, skinMat);
    handLMesh.position.set(0, -0.45, 0);
    armLPivot.add(armL, handLMesh);
    bodyPivot.add(armLPivot);

    const armRPivot = new THREE.Group();
    armRPivot.position.set(0.36, 1.12, 0);
    const armR = new THREE.Mesh(armGeo, shirtMat);
    armR.position.set(0, -0.22, 0);
    armR.castShadow = enableShadows;
    const handRMesh = new THREE.Mesh(handGeo, skinMat);
    handRMesh.position.set(0, -0.45, 0);
    armRPivot.add(armR, handRMesh);
    bodyPivot.add(armRPivot);

    // Oversized expressive chibi head
    const headPivot = new THREE.Group();
    headPivot.position.set(0, 1.66, 0);
    const headGeo = new THREE.SphereGeometry(0.46, 22, 18);
    const headMesh = new THREE.Mesh(headGeo, skinMat);
    headMesh.scale.set(1.04, 0.98, 1.0);
    headMesh.castShadow = enableShadows;
    headPivot.add(headMesh);

    // Stylized hair cap + side tufts
    const hairMesh = new THREE.Mesh(new THREE.SphereGeometry(0.485, 20, 14, 0, Math.PI * 2, 0, Math.PI * 0.62), hairMat);
    hairMesh.position.set(0, 0.04, -0.04);
    hairMesh.rotation.x = -0.22;
    hairMesh.castShadow = enableShadows;
    headPivot.add(hairMesh);

    // Curved 512px expressive face patch slightly proud of head surface
    const faceRig = createExpressiveFacePatch({
      species: "human",
      radius: 0.468,
      irisColor: o.irisColor || "#2858A8"
    });
    headPivot.add(faceRig.mesh);
    bodyPivot.add(headPivot);

    // World-aware anchor nodes
    const anchors = {
      headTop: makeAnchorNode(headPivot, "headTop", 0, 0.56, 0),
      eyeL: makeAnchorNode(headPivot, "eyeL", -0.15, 0.04, 0.45),
      eyeR: makeAnchorNode(headPivot, "eyeR", 0.15, 0.04, 0.45),
      mouth: makeAnchorNode(headPivot, "mouth", 0, -0.14, 0.45),
      chest: makeAnchorNode(torso, "chest", 0, 0.08, 0.28),
      feet: makeAnchorNode(root, "feet", 0, 0, 0),
      handL: makeAnchorNode(armLPivot, "handL", 0, -0.48, 0),
      handR: makeAnchorNode(armRPivot, "handR", 0, -0.48, 0)
    };

    root.position.set(pos[0], pos[1], pos[2]);
    if (o.rotY !== undefined) root.rotation.y = o.rotY;
    root.scale.set(scale, scale, scale);
    sceneObj.add(root);

    let shadowMesh = null;
    if (o.blobShadow !== false) {
      shadowMesh = addBlobShadowHelper(sceneObj, pos, { radius: 0.58 * scale, opacity: 0.38 });
    }
    if (o.outline !== false) {
      addOutlineToObject(root, { widthPx: o.outlineWidth || 3.0, color: o.outlineColor || "#111318" }, W, H);
    }

    let activePose = String(o.pose || "idle").toLowerCase();
    let activeLookAt = o.lookAt || null;
    let activeTrack = null;
    let autoLipSyncEnabled = !!o.autoLipSync;

    function applyPosePure(poseName, tt) {
      const pName = String(poseName || "idle").toLowerCase();
      const breathe = Math.sin(tt * 2.5) * 0.025;
      bodyPivot.position.y = breathe;
      const sq = STUDIO3D_ANIM_API.squashStretch(Math.sin(tt * 2.5) * 0.015);
      bodyPivot.scale.set(sq.x, sq.y, sq.z);
      legL.rotation.x = 0; legR.rotation.x = 0;
      armLPivot.rotation.set(0, 0, 0.18);
      armRPivot.rotation.set(0, 0, -0.18);
      headPivot.rotation.z = Math.sin(tt * 1.4) * 0.04;

      if (pName === "wave") {
        armRPivot.rotation.set(0, 0, -2.55 + Math.sin(tt * 8.0) * 0.25);
        armLPivot.rotation.set(0.15, 0, 0.22);
      } else if (pName === "surprised" || pName === "shocked") {
        armLPivot.rotation.set(-0.4, 0, 2.25);
        armRPivot.rotation.set(-0.4, 0, -2.25);
        const hop = Math.abs(Math.sin(tt * 6.0)) * 0.12;
        bodyPivot.position.y = hop;
      } else if (pName === "point") {
        armRPivot.rotation.set(-1.35, 0.1, -0.15);
      } else if (pName === "walk") {
        const wCyc = Math.sin(tt * 6.8);
        legL.rotation.x = wCyc * 0.52;
        legR.rotation.x = -wCyc * 0.52;
        armLPivot.rotation.x = -wCyc * 0.42;
        armRPivot.rotation.x = wCyc * 0.42;
        bodyPivot.position.y = Math.abs(Math.cos(tt * 6.8)) * 0.06;
      }
      if (activeLookAt) clampHeadLookAt(headPivot, root, activeLookAt, 0.72, 0.42);
      if (autoLipSyncEnabled) {
        const lip = evalActorAutoLipSync(tt);
        headPivot.rotation.x += lip.syllablePulse * 0.06;
      }
      root.updateMatrixWorld(true);
    }

    if (o.mood) faceRig.apply(o.mood);
    if (autoLipSyncEnabled) {
      const lip = evalActorAutoLipSync(frameT || 0);
      faceRig.apply({ mouthOpen: lip.mouthOpen, viseme: lip.viseme });
    }
    applyPosePure(activePose, frameT || 0);

    const api = {
      root,
      anchors,
      faceRig,
      setExpression(nameOrOpts) { faceRig.apply(nameOrOpts); return api; },
      enableAutoLipSync(enabled = true) {
        autoLipSyncEnabled = enabled !== false;
        const lip = autoLipSyncEnabled ? evalActorAutoLipSync(frameT || 0) : { mouthOpen: 0, viseme: "rest" };
        faceRig.apply({ mouthOpen: lip.mouthOpen, viseme: lip.viseme });
        return api;
      },
      expressionTrack(keyframes, tSec) {
        activeTrack = keyframes;
        applyExpressionTrack(faceRig, keyframes, tSec !== undefined ? tSec : frameT, seed);
        return api;
      },
      lookAt(target) {
        activeLookAt = target;
        clampHeadLookAt(headPivot, root, target, 0.72, 0.42);
        root.updateMatrixWorld(true);
        return api;
      },
      pose(poseName) {
        activePose = typeof poseName === "string" ? poseName : (poseName && poseName.name ? poseName.name : "idle");
        applyPosePure(activePose, frameT || 0);
        return api;
      },
      update(tSec) {
        const tt = tSec !== undefined ? Number(tSec) : (frameT || 0);
        if (activeTrack) {
          applyExpressionTrack(faceRig, activeTrack, tt, seed);
        } else {
          faceRig.apply({ blink: evalDeterministicBlink(tt, seed), tearPhase: (tt * 1.45) % 1 });
        }
        if (autoLipSyncEnabled) {
          const lip = evalActorAutoLipSync(tt);
          faceRig.apply({ mouthOpen: lip.mouthOpen, viseme: lip.viseme });
        }
        applyPosePure(activePose, tt);
        return api;
      },
      dispose() {
        faceRig.dispose();
        disposeOutlinesInRoot(root);
        if (shadowMesh && shadowMesh.parent) shadowMesh.parent.remove(shadowMesh);
        if (root.parent) root.parent.remove(root);
      }
    };
    return api;
  }

  // 2. Stylized Expressive Cat / Quadruped Builder
  function addCat(opts) {
    const o = opts || {};
    const root = new THREE.Group();
    const pos = o.pos || [0, 0, 0];
    const scale = Number(o.scale !== undefined ? o.scale : 1.0);
    const seed = o.seed !== undefined ? o.seed : 402;
    const furKind = String(o.fur || o.pattern || "calico");
    const furTex = createFurPatternTex(furKind, { size: 256, seed });
    const furMat = createToonMaterial("#FFFFFF", { map: furTex, steps: 3, shadowTint: "#4A3A36" });
    const earInnerMat = createToonMaterial("#E89AA4", { steps: 2 });
    const collarMat = createToonMaterial(o.collarColor || "#D94652", { steps: 3 });

    const bodyPivot = new THREE.Group();
    root.add(bodyPivot);

    // Plump sitting/standing cat torso
    const torso = new THREE.Mesh(buildBeanGeo({ rx: 0.42, ry: 0.48, rz: 0.44, belly: 0.16, taper: 0.22 }), furMat);
    torso.position.set(0, 0.56, 0);
    torso.castShadow = enableShadows;
    torso.receiveShadow = enableShadows;
    bodyPivot.add(torso);

    // Cute collar ring
    const collar = new THREE.Mesh(new THREE.TorusGeometry(0.28, 0.045, 8, 18), collarMat);
    collar.rotation.x = Math.PI * 0.5;
    collar.position.set(0, 0.92, 0.05);
    bodyPivot.add(collar);

    // 4 stubby capsule paws
    const pawGeo = buildCapsuleGeo(0.095, 0.18, 4, 10);
    const pawFL = new THREE.Mesh(pawGeo, furMat);
    pawFL.position.set(-0.20, 0.18, 0.26);
    pawFL.castShadow = enableShadows;
    const pawFR = new THREE.Mesh(pawGeo, furMat);
    pawFR.position.set(0.20, 0.18, 0.26);
    pawFR.castShadow = enableShadows;
    const pawBL = new THREE.Mesh(pawGeo, furMat);
    pawBL.position.set(-0.24, 0.18, -0.22);
    const pawBR = new THREE.Mesh(pawGeo, furMat);
    pawBR.position.set(0.24, 0.18, -0.22);
    bodyPivot.add(pawFL, pawFR, pawBL, pawBR);

    // Curved wagging tail (2-segment pivot)
    const tailPivot = new THREE.Group();
    tailPivot.position.set(0, 0.34, -0.38);
    const tailSeg1 = new THREE.Mesh(buildCapsuleGeo(0.068, 0.34, 4, 10), furMat);
    tailSeg1.position.set(0, 0.18, -0.14);
    tailSeg1.rotation.x = -0.65;
    const tailSeg2Pivot = new THREE.Group();
    tailSeg2Pivot.position.set(0, 0.34, -0.28);
    const tailSeg2 = new THREE.Mesh(buildCapsuleGeo(0.058, 0.28, 4, 10), furMat);
    tailSeg2.position.set(0, 0.16, -0.06);
    tailSeg2.rotation.x = -0.25;
    tailSeg2Pivot.add(tailSeg2);
    tailPivot.add(tailSeg1, tailSeg2Pivot);
    bodyPivot.add(tailPivot);

    // Expressive round cat head + triangular ears
    const headPivot = new THREE.Group();
    headPivot.position.set(0, 1.24, 0.14);
    const headMesh = new THREE.Mesh(new THREE.SphereGeometry(0.44, 22, 18), furMat);
    headMesh.scale.set(1.08, 0.94, 0.98);
    headMesh.castShadow = enableShadows;
    headPivot.add(headMesh);

    const earGeo = new THREE.ConeGeometry(0.15, 0.32, 4);
    const innerEarGeo = new THREE.ConeGeometry(0.09, 0.22, 4);
    for (let side = -1; side <= 1; side += 2) {
      const ear = new THREE.Mesh(earGeo, furMat);
      ear.position.set(side * 0.26, 0.38, -0.02);
      ear.rotation.z = -side * 0.34;
      ear.rotation.y = side * 0.2;
      ear.castShadow = enableShadows;
      const inner = new THREE.Mesh(innerEarGeo, earInnerMat);
      inner.position.set(0, -0.02, 0.045);
      inner.userData.noOutline = true;
      ear.add(inner);
      headPivot.add(ear);
    }

    const faceRig = createExpressiveFacePatch({
      species: "cat",
      radius: 0.452,
      irisColor: o.irisColor || "#3D8E58"
    });
    headPivot.add(faceRig.mesh);
    bodyPivot.add(headPivot);

    const anchors = {
      headTop: makeAnchorNode(headPivot, "headTop", 0, 0.58, 0),
      eyeL: makeAnchorNode(headPivot, "eyeL", -0.16, 0.04, 0.44),
      eyeR: makeAnchorNode(headPivot, "eyeR", 0.16, 0.04, 0.44),
      mouth: makeAnchorNode(headPivot, "mouth", 0, -0.14, 0.44),
      chest: makeAnchorNode(torso, "chest", 0, 0.12, 0.36),
      feet: makeAnchorNode(root, "feet", 0, 0, 0),
      handL: makeAnchorNode(pawFL, "handL", 0, -0.12, 0.08),
      handR: makeAnchorNode(pawFR, "handR", 0, -0.12, 0.08),
      tailTip: makeAnchorNode(tailSeg2Pivot, "tailTip", 0, 0.34, -0.10)
    };

    root.position.set(pos[0], pos[1], pos[2]);
    if (o.rotY !== undefined) root.rotation.y = o.rotY;
    root.scale.set(scale, scale, scale);
    sceneObj.add(root);

    let shadowMesh = null;
    if (o.blobShadow !== false) {
      shadowMesh = addBlobShadowHelper(sceneObj, pos, { radius: 0.62 * scale, opacity: 0.40 });
    }
    if (o.outline !== false) {
      addOutlineToObject(root, { widthPx: o.outlineWidth || 3.0, color: o.outlineColor || "#111318" }, W, H);
    }

    let activePose = String(o.pose || "sit").toLowerCase();
    let activeLookAt = o.lookAt || null;
    let activeTrack = null;
    let autoLipSyncEnabled = !!o.autoLipSync;

    function applyPosePure(poseName, tt) {
      const pName = String(poseName || "sit").toLowerCase();
      const breathe = Math.sin(tt * 2.8) * 0.022;
      bodyPivot.position.y = breathe;
      tailPivot.rotation.z = Math.sin(tt * 3.4) * 0.36;
      tailSeg2Pivot.rotation.z = Math.sin(tt * 3.4 - 0.8) * 0.32;
      headPivot.rotation.z = Math.sin(tt * 1.6) * 0.05;
      pawFL.rotation.x = 0; pawFR.rotation.x = 0;

      if (pName === "happy_hop" || pName === "hop") {
        const hop = Math.abs(Math.sin(tt * 5.8));
        bodyPivot.position.y = hop * 0.24;
        const sq = STUDIO3D_ANIM_API.squashStretch((hop - 0.35) * 0.28);
        bodyPivot.scale.set(sq.x, sq.y, sq.z);
      } else if (pName === "crouch" || pName === "pounce") {
        bodyPivot.scale.set(1.08, 0.86, 1.08);
        headPivot.position.set(0, 1.12, 0.24);
      } else {
        const sq = STUDIO3D_ANIM_API.squashStretch(Math.sin(tt * 2.8) * 0.02);
        bodyPivot.scale.set(sq.x, sq.y, sq.z);
        headPivot.position.set(0, 1.24, 0.14);
      }
      if (activeLookAt) clampHeadLookAt(headPivot, root, activeLookAt, 0.75, 0.45);
      if (autoLipSyncEnabled) {
        const lip = evalActorAutoLipSync(tt);
        headPivot.rotation.x += lip.syllablePulse * 0.05;
      }
      root.updateMatrixWorld(true);
    }

    if (o.mood) faceRig.apply(o.mood);
    if (autoLipSyncEnabled) {
      const lip = evalActorAutoLipSync(frameT || 0);
      faceRig.apply({ mouthOpen: lip.mouthOpen, viseme: lip.viseme });
    }
    applyPosePure(activePose, frameT || 0);

    const api = {
      root,
      anchors,
      faceRig,
      setExpression(nameOrOpts) { faceRig.apply(nameOrOpts); return api; },
      enableAutoLipSync(enabled = true) {
        autoLipSyncEnabled = enabled !== false;
        const lip = autoLipSyncEnabled ? evalActorAutoLipSync(frameT || 0) : { mouthOpen: 0, viseme: "rest" };
        faceRig.apply({ mouthOpen: lip.mouthOpen, viseme: lip.viseme });
        return api;
      },
      expressionTrack(keyframes, tSec) {
        activeTrack = keyframes;
        applyExpressionTrack(faceRig, keyframes, tSec !== undefined ? tSec : frameT, seed);
        return api;
      },
      lookAt(target) {
        activeLookAt = target;
        clampHeadLookAt(headPivot, root, target, 0.75, 0.45);
        root.updateMatrixWorld(true);
        return api;
      },
      pose(poseName) {
        activePose = typeof poseName === "string" ? poseName : (poseName && poseName.name ? poseName.name : "sit");
        applyPosePure(activePose, frameT || 0);
        return api;
      },
      update(tSec) {
        const tt = tSec !== undefined ? Number(tSec) : (frameT || 0);
        if (activeTrack) {
          applyExpressionTrack(faceRig, activeTrack, tt, seed);
        } else {
          faceRig.apply({ blink: evalDeterministicBlink(tt, seed), tearPhase: (tt * 1.45) % 1 });
        }
        if (autoLipSyncEnabled) {
          const lip = evalActorAutoLipSync(tt);
          faceRig.apply({ mouthOpen: lip.mouthOpen, viseme: lip.viseme });
        }
        applyPosePure(activePose, tt);
        return api;
      },
      dispose() {
        faceRig.dispose();
        disposeOutlinesInRoot(root);
        if (shadowMesh && shadowMesh.parent) shadowMesh.parent.remove(shadowMesh);
        if (root.parent) root.parent.remove(root);
      }
    };
    return api;
  }

  // 3. Stylized Sea Creature Builder (fish | shrimp with snapClaw & stateless CCD IK-lite aimAntenna)
  function addSeaCreature(opts) {
    const o = opts || {};
    const type = String(o.type || "shrimp").toLowerCase() === "fish" ? "fish" : "shrimp";
    const root = new THREE.Group();
    const pos = o.pos || [0, 0.5, 0];
    const scale = Number(o.scale !== undefined ? o.scale : 1.0);
    const seed = o.seed !== undefined ? o.seed : 403;

    const bodyPivot = new THREE.Group();
    root.add(bodyPivot);

    let faceRig;
    let anchors;
    let antennaJoints = [];
    let clawUpperPivot = null;
    let shockRing = null;
    let headPivot = new THREE.Group();
    let tailPivot = new THREE.Group();
    let snapStrength = 0;

    if (type === "fish") {
      const fishTex = createFurPatternTex("fish_stripe", { size: 256, seed });
      const bodyMat = createToonMaterial("#FFFFFF", { map: fishTex, steps: 3 });
      const finMat = createToonMaterial(o.finColor || "#F29C38", { steps: 3 });

      const body = new THREE.Mesh(new THREE.SphereGeometry(0.50, 20, 16), bodyMat);
      body.scale.set(0.62, 0.84, 1.38);
      body.castShadow = enableShadows;
      bodyPivot.add(body);

      tailPivot.position.set(0, 0, -0.64);
      const tailFin = new THREE.Mesh(new THREE.ConeGeometry(0.38, 0.52, 4), finMat);
      tailFin.rotation.x = Math.PI * 0.5;
      tailFin.scale.set(0.18, 1.0, 1.0);
      tailFin.position.set(0, 0, -0.22);
      tailPivot.add(tailFin);
      bodyPivot.add(tailPivot);

      const dorsal = new THREE.Mesh(new THREE.ConeGeometry(0.26, 0.42, 4), finMat);
      dorsal.scale.set(0.16, 1, 1.3);
      dorsal.position.set(0, 0.46, -0.05);
      dorsal.rotation.x = -0.35;
      bodyPivot.add(dorsal);

      headPivot.position.set(0, 0.02, 0.34);
      faceRig = createExpressiveFacePatch({ species: "fish", radius: 0.36, irisColor: "#1D4ED8" });
      headPivot.add(faceRig.mesh);
      bodyPivot.add(headPivot);

      anchors = {
        headTop: makeAnchorNode(bodyPivot, "headTop", 0, 0.58, 0.20),
        eyeL: makeAnchorNode(headPivot, "eyeL", -0.18, 0.06, 0.32),
        eyeR: makeAnchorNode(headPivot, "eyeR", 0.18, 0.06, 0.32),
        mouth: makeAnchorNode(headPivot, "mouth", 0, -0.10, 0.36),
        chest: makeAnchorNode(bodyPivot, "chest", 0, 0, 0),
        feet: makeAnchorNode(root, "feet", 0, -0.42, 0),
        handL: makeAnchorNode(bodyPivot, "handL", -0.34, -0.05, 0.10),
        handR: makeAnchorNode(bodyPivot, "handR", 0.34, -0.05, 0.10),
        tailTip: makeAnchorNode(tailPivot, "tailTip", 0, 0, -0.50)
      };
    } else {
      // Stylized Pistol Shrimp (segmented shell + big snapping claw + 3-segment IK antenna!)
      const shellTex = createFurPatternTex("shrimp_shell", { size: 256, seed });
      const shellMat = createToonMaterial("#FFFFFF", { map: shellTex, steps: 3, shadowTint: "#4E2228" });
      const clawMat = createToonMaterial(o.clawColor || "#E45D3A", { steps: 3, shadowTint: "#4A1C1C" });
      const antennaMat = createToonMaterial(o.antennaColor || "#F2C97D", { steps: 2 });

      // Carapace + 3 abdomen segments arching gently back
      const thorax = new THREE.Mesh(buildBeanGeo({ rx: 0.34, ry: 0.30, rz: 0.48, belly: 0.06, taper: 0.08 }), shellMat);
      thorax.position.set(0, 0.38, 0.12);
      thorax.castShadow = enableShadows;
      bodyPivot.add(thorax);

      for (let s = 0; s < 3; s++) {
        const seg = new THREE.Mesh(new THREE.SphereGeometry(0.28 - s * 0.04, 14, 10), shellMat);
        seg.scale.set(1.0, 0.86, 1.12);
        seg.position.set(0, 0.34 - s * 0.04, -0.26 - s * 0.25);
        seg.castShadow = enableShadows;
        bodyPivot.add(seg);
      }

      // Tail fan
      tailPivot.position.set(0, 0.22, -0.92);
      const fan = new THREE.Mesh(new THREE.BoxGeometry(0.46, 0.05, 0.30), clawMat);
      fan.position.set(0, 0, -0.14);
      tailPivot.add(fan);
      bodyPivot.add(tailPivot);

      // 3 pairs of little shrimp legs
      const legGeo = buildCapsuleGeo(0.03, 0.26, 3, 6);
      for (let li = 0; li < 3; li++) {
        for (let side = -1; side <= 1; side += 2) {
          const leg = new THREE.Mesh(legGeo, antennaMat);
          leg.position.set(side * 0.26, 0.16, 0.22 - li * 0.22);
          leg.rotation.z = side * 0.45;
          bodyPivot.add(leg);
        }
      }

      // Head + Curved Expressive Face Patch
      headPivot.position.set(0, 0.44, 0.42);
      const headCore = new THREE.Mesh(new THREE.SphereGeometry(0.27, 16, 12), shellMat);
      headPivot.add(headCore);
      faceRig = createExpressiveFacePatch({ species: "shrimp", radius: 0.285, irisColor: "#0EA5E9" });
      headPivot.add(faceRig.mesh);
      bodyPivot.add(headPivot);

      // Oversized Pistol Claw (Right) + Smaller Pincer (Left)
      const clawRGrp = new THREE.Group();
      clawRGrp.position.set(0.36, 0.34, 0.56);
      const clawLower = new THREE.Mesh(buildBeanGeo({ rx: 0.18, ry: 0.16, rz: 0.34, taper: 0.1 }), clawMat);
      clawLower.position.set(0, -0.03, 0.16);
      clawLower.castShadow = enableShadows;
      clawUpperPivot = new THREE.Group();
      clawUpperPivot.position.set(0, 0.08, 0.04);
      const clawUpper = new THREE.Mesh(buildBeanGeo({ rx: 0.15, ry: 0.12, rz: 0.30, taper: 0.18 }), clawMat);
      clawUpper.position.set(0, 0.04, 0.16);
      clawUpperPivot.add(clawUpper);
      clawRGrp.add(clawLower, clawUpperPivot);
      bodyPivot.add(clawRGrp);

      // Shockwave bubble ring (visible during snapClaw peak)
      const ringGeo = new THREE.RingGeometry(0.12, 0.22, 24);
      const ringMat = new THREE.MeshBasicMaterial({
        color: "#A5F3FC",
        transparent: true,
        opacity: 0,
        side: THREE.DoubleSide,
        depthWrite: false,
        toneMapped: false
      });
      shockRing = new THREE.Mesh(ringGeo, ringMat);
      shockRing.position.set(0.36, 0.38, 1.02);
      shockRing.userData = { noOutline: true, __ephemeralGeo: true, __ephemeralMat: true };
      bodyPivot.add(shockRing);

      const clawLMesh = new THREE.Mesh(buildBeanGeo({ rx: 0.10, ry: 0.09, rz: 0.20 }), clawMat);
      clawLMesh.position.set(-0.32, 0.30, 0.58);
      bodyPivot.add(clawLMesh);

      // 3-segment articulated right radar antenna for stateless CCD IK-lite aimAntenna(target)
      const segLengths = [0.42, 0.38, 0.34];
      let parentJoint = headPivot;
      let yOffset = 0.20;
      let zOffset = 0.18;
      for (let j = 0; j < segLengths.length; j++) {
        const jPivot = new THREE.Group();
        if (j === 0) jPivot.position.set(0.10, yOffset, zOffset);
        else jPivot.position.set(0, 0, segLengths[j - 1]);
        const segLen = segLengths[j];
        const segMesh = new THREE.Mesh(buildCapsuleGeo(0.026 - j * 0.005, segLen * 0.85, 3, 6), antennaMat);
        segMesh.rotation.x = Math.PI * 0.5;
        segMesh.position.set(0, 0, segLen * 0.5);
        jPivot.add(segMesh);
        parentJoint.add(jPivot);
        antennaJoints.push({ pivot: jPivot, len: segLen });
        parentJoint = jPivot;
      }

      // Secondary decorative left antenna
      const antL = new THREE.Mesh(buildCapsuleGeo(0.022, 0.62, 3, 6), antennaMat);
      antL.position.set(-0.14, 0.32, 0.44);
      antL.rotation.set(0.75, -0.35, 0.22);
      headPivot.add(antL);

      const tipNode = makeAnchorNode(parentJoint, "antennaTip", 0, 0, segLengths[segLengths.length - 1]);

      anchors = {
        headTop: makeAnchorNode(headPivot, "headTop", 0, 0.40, 0),
        eyeL: makeAnchorNode(headPivot, "eyeL", -0.12, 0.06, 0.26),
        eyeR: makeAnchorNode(headPivot, "eyeR", 0.12, 0.06, 0.26),
        mouth: makeAnchorNode(headPivot, "mouth", 0, -0.10, 0.26),
        chest: makeAnchorNode(thorax, "chest", 0, 0, 0),
        feet: makeAnchorNode(root, "feet", 0, 0, 0),
        handL: makeAnchorNode(clawLMesh, "handL", 0, 0, 0.20),
        handR: makeAnchorNode(clawRGrp, "handR", 0, 0, 0.36),
        clawL: makeAnchorNode(clawLMesh, "clawL", 0, 0, 0.20),
        clawR: makeAnchorNode(clawRGrp, "clawR", 0, 0.04, 0.42),
        tailTip: makeAnchorNode(tailPivot, "tailTip", 0, 0, -0.28),
        antennaTip: tipNode
      };
    }

    root.position.set(pos[0], pos[1], pos[2]);
    if (o.rotY !== undefined) root.rotation.y = o.rotY;
    root.scale.set(scale, scale, scale);
    sceneObj.add(root);

    let shadowMesh = null;
    if (o.blobShadow !== false) {
      shadowMesh = addBlobShadowHelper(sceneObj, [pos[0], 0, pos[2]], { radius: 0.65 * scale, opacity: 0.34, y: (o.floorY || 0) + 0.015 });
    }
    if (o.outline !== false) {
      addOutlineToObject(root, { widthPx: o.outlineWidth || 2.8, color: o.outlineColor || "#111318" }, W, H);
    }

    // Stateless CCD IK-lite (resets to rest pose every call -> 100% deterministic, zero scrub drift)
    let activeAntennaTarget = null;
    function solveAimAntennaStateless(targetInput) {
      if (!targetInput || antennaJoints.length === 0 || !anchors.antennaTip) return;
      const targetW = Array.isArray(targetInput)
        ? new THREE.Vector3(targetInput[0], targetInput[1], targetInput[2])
        : (targetInput.isVector3 ? targetInput.clone() : new THREE.Vector3(targetInput.x || 0, targetInput.y || 0, targetInput.z || 0));

      // Reset joints to neutral forward/up rest pose first
      for (let j = 0; j < antennaJoints.length; j++) {
        antennaJoints[j].pivot.rotation.set(-0.35 + j * 0.08, 0.12, 0);
      }
      root.updateMatrixWorld(true);

      const jPos = new THREE.Vector3();
      const tipPos = new THREE.Vector3();
      const toTip = new THREE.Vector3();
      const toTarget = new THREE.Vector3();
      const parentQuat = new THREE.Quaternion();
      const deltaQ = new THREE.Quaternion();

      // 6 deterministic CCD iterations from distal joint back to root joint
      for (let iter = 0; iter < 6; iter++) {
        for (let j = antennaJoints.length - 1; j >= 0; j--) {
          const piv = antennaJoints[j].pivot;
          root.updateMatrixWorld(true);
          piv.getWorldPosition(jPos);
          anchors.antennaTip.getWorldPosition(tipPos);
          toTip.subVectors(tipPos, jPos);
          toTarget.subVectors(targetW, jPos);
          if (toTip.lengthSq() < 1e-6 || toTarget.lengthSq() < 1e-6) continue;
          toTip.normalize();
          toTarget.normalize();
          deltaQ.setFromUnitVectors(toTip, toTarget);
          // Convert world rotation delta into joint parent space
          if (piv.parent) {
            piv.parent.getWorldQuaternion(parentQuat);
            const invP = parentQuat.clone().invert();
            piv.quaternion.premultiply(parentQuat).premultiply(deltaQ).premultiply(invP);
          } else {
            piv.quaternion.premultiply(deltaQ);
          }
          // Soft clamp joint angles so antenna stays natural
          const eul = new THREE.Euler().setFromQuaternion(piv.quaternion, "YXZ");
          eul.x = clampNum(eul.x, -1.25, 0.85);
          eul.y = clampNum(eul.y, -1.25, 1.25);
          eul.z = clampNum(eul.z, -0.5, 0.5);
          piv.quaternion.setFromEuler(eul);
        }
      }
      root.updateMatrixWorld(true);
    }

    function applySnapClaw(strength01) {
      snapStrength = clampNum(Number(strength01) || 0, 0, 1);
      if (clawUpperPivot) {
        // Opens wide at 0.2..0.55 then snaps shut violently at 0.65..1.0
        const openAngle = snapStrength < 0.55
          ? -snapStrength * 1.45
          : -(1.0 - clampNum((snapStrength - 0.55) / 0.20, 0, 1)) * 0.80;
        clawUpperPivot.rotation.x = openAngle;
      }
      if (shockRing) {
        const ringP = clampNum((snapStrength - 0.62) / 0.38, 0, 1);
        const s = 0.4 + ringP * 3.8;
        shockRing.scale.set(s, s, 1);
        shockRing.position.z = 1.0 + ringP * 0.85;
        shockRing.material.opacity = ringP > 0.01 ? (1 - ringP) * 0.85 : 0;
      }
    }

    let activeTrack = null;
    let activeLookAt = o.lookAt || null;
    let autoLipSyncEnabled = !!o.autoLipSync;

    function updatePure(tt) {
      const tVal = Number(tt) || 0;
      if (type === "fish") {
        bodyPivot.position.y = Math.sin(tVal * 2.4) * 0.08;
        bodyPivot.rotation.y = Math.sin(tVal * 3.6) * 0.08;
        tailPivot.rotation.y = Math.sin(tVal * 7.2) * 0.42;
      } else {
        bodyPivot.position.y = Math.sin(tVal * 2.2) * 0.03;
        tailPivot.rotation.x = Math.sin(tVal * 2.6) * 0.14;
      }
      if (activeTrack) applyExpressionTrack(faceRig, activeTrack, tVal, seed);
      else faceRig.apply({ blink: evalDeterministicBlink(tVal, seed), tearPhase: (tVal * 1.45) % 1 });
      if (autoLipSyncEnabled) {
        const lip = evalActorAutoLipSync(tVal);
        faceRig.apply({ mouthOpen: lip.mouthOpen, viseme: lip.viseme });
      }
      if (activeLookAt) clampHeadLookAt(headPivot, root, activeLookAt, 0.65, 0.38);
      if (activeAntennaTarget) solveAimAntennaStateless(activeAntennaTarget);
      root.updateMatrixWorld(true);
    }

    if (o.mood) faceRig.apply(o.mood);
    updatePure(frameT || 0);

    const api = {
      root,
      anchors,
      faceRig,
      setExpression(nameOrOpts) { faceRig.apply(nameOrOpts); return api; },
      enableAutoLipSync(enabled = true) {
        autoLipSyncEnabled = enabled !== false;
        const lip = autoLipSyncEnabled ? evalActorAutoLipSync(frameT || 0) : { mouthOpen: 0, viseme: "rest" };
        faceRig.apply({ mouthOpen: lip.mouthOpen, viseme: lip.viseme });
        return api;
      },
      expressionTrack(keyframes, tSec) {
        activeTrack = keyframes;
        applyExpressionTrack(faceRig, keyframes, tSec !== undefined ? tSec : frameT, seed);
        return api;
      },
      lookAt(target) {
        activeLookAt = target;
        clampHeadLookAt(headPivot, root, target, 0.65, 0.38);
        root.updateMatrixWorld(true);
        return api;
      },
      pose(poseName) {
        if (poseName === "snap") applySnapClaw(0.75);
        return api;
      },
      snapClaw(strengthOrPhase) {
        applySnapClaw(strengthOrPhase !== undefined ? strengthOrPhase : 0.72);
        return api;
      },
      aimAntenna(targetWorldPos) {
        activeAntennaTarget = targetWorldPos;
        solveAimAntennaStateless(targetWorldPos);
        return api;
      },
      update(tSec) {
        updatePure(tSec !== undefined ? tSec : (frameT || 0));
        return api;
      },
      dispose() {
        faceRig.dispose();
        disposeOutlinesInRoot(root);
        if (shadowMesh && shadowMesh.parent) shadowMesh.parent.remove(shadowMesh);
        if (root.parent) root.parent.remove(root);
      }
    };
    return api;
  }

  return Object.freeze({
    addChibiHuman,
    addCat,
    addQuadruped: addCat,
    addSeaCreature,
    moods: Object.keys(ACTOR_MOOD_PRESETS)
  });
}
