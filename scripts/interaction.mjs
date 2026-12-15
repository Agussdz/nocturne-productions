// Character Interaction, 2D IK, Interactive Props & Close-Up Insert Engine (P3).
// Works seamlessly with both Human-Studio.html and Ghost-Studio.html.

// 1. Inject non-destructive 2D IK & joint-reporting hook into Human/Ghost Studio HTML.
export function injectActorIK(html) {
  const anchor = 'const contact=directHands(R,kit,packet,isSide,isBack,armGap,u,mixing&&!sheetMode?ramp(mixing.age/mixing.duration):1);';
  if (!html.includes(anchor)) {
    throw Error('Hook directHands tidak ditemukan pada Character Studio');
  }
  const hook = anchor + String.raw`
    if (window.actorPoseOverride) {
      const ov = window.actorPoseOverride;
      const zScale = 1 + 0.047 * R.P.growth + chest * 0.022;
      if (ov.bobY != null) bobY = ov.bobY;
      if (ov.bobX != null) bobX = ov.bobX;
      if (ov.lean != null) lean = ov.lean;
      if (ov.headTilt != null) headTilt = ov.headTilt;
      if (ov.headX != null) headX = ov.headX;
      if (ov.glanceAmt != null) glanceAmt = ov.glanceAmt;
      if (ov.gazeX != null) gazeX = ov.gazeX;
      if (ov.gazeY != null) gazeY = ov.gazeY;
      if (ov.browY != null) browY = ov.browY;
      if (ov.browRot != null) browRot = ov.browRot;
      if (ov.browBias != null) browBias = ov.browBias;
      if (ov.pupilScale != null) pupilScale = ov.pupilScale;
      if (ov.eyeOpen != null) eyeOpen = ov.eyeOpen;
      if (ov.talkOpen != null) talkOpen = ov.talkOpen;
      if (ov.shock != null) shock = ov.shock;
      if (ov.chest != null) chest = ov.chest;
      if (ov.tears != null) tears = ov.tears;
      if (ov.sweat != null) sweat = ov.sweat;
      if (ov.squeeze != null) squeeze = ov.squeeze;
      if (ov.curve != null) curve = ov.curve;
      if (ov.round != null) round = ov.round;
      if (ov.clench != null) clench = ov.clench;
      if (ov.lipShake != null) lipShake = ov.lipShake;
      const shY0 = 56 + R.P.rise + bobY + 35.8 * zScale * Math.cos(lean);
      const shX0 = bobX - 35.8 * zScale * Math.sin(lean);
      // 2-bone Arm IK in rig space (0 = left arm, 1 = right arm)
      for (let i = 0; i < 2; i++) {
        const tgt = ov.hands?.[i];
        if (!tgt) continue;
        const wgt = tgt.weight ?? 1;
        if (wgt <= 0.001) continue;
        const s = i ? 1 : -1;
        const sx = shX0 + s * armGap;
        const sy = shY0;
        const tx = tgt.x - sx, ty = tgt.y - sy;
        const L1 = 21.5, L2 = 20.5, maxReach = L1 + L2 - 0.5;
        const dist = Math.max(0.1, Math.hypot(tx, ty));
        const clamped = Math.min(maxReach, dist);
        const ux = tx / dist, uy = ty / dist;
        const wx = ux * clamped, wy = uy * clamped;
        const pole = tgt.pole ?? (isSide ? -1 : s);
        const elbowAbs = solve2BoneIK([0, 0], [wx, wy], L1, L2, pole);
        const sol = { ...armTargets[i], e: [elbowAbs[0], elbowAbs[1]], w: [wx, wy], front: tgt.front ?? armTargets[i].front, sc: tgt.sc ?? 1 };
        armTargets[i] = wgt >= 0.999 ? sol : bendArm(armTargets[i], sol, wgt);
      }
      // 2-bone Foot / Leg IK in rig space (sitting, motorcycle pegs, ground stop foot)
      if (ov.feet) {
        for (let i = 0; i < 2; i++) {
          const ft = ov.feet[i];
          if (!ft) continue;
          const wgt = ft.weight ?? 1;
          if (wgt <= 0.001) continue;
          const cur = footTargets[i];
          footTargets[i] = {
            ...cur,
            x: cur.x + ((ft.x ?? cur.x) - cur.x) * wgt,
            y: cur.y + ((ft.y ?? cur.y) - cur.y) * wgt,
            rot: cur.rot + ((ft.rot ?? cur.rot) - cur.rot) * wgt,
            z: ft.z ?? cur.z,
            sc: ft.sc ?? cur.sc
          };
        }
      }
      window._lastRigMeta = {
        hipY: 56 + R.P.rise + bobY,
        shX0, shY0, armGap, isSide, isBack, facing,
        footTargets: footTargets.map(f => ({ x: f.x, y: f.y })),
        armTargets: armTargets.map(a => ({ e: [...a.e], w: [...a.w] }))
      };
    }
  `;

  const jointsApi = String.raw`
    window.setActorPoseOverride = ov => { window.actorPoseOverride = ov || null; };
    // Isolate actual Human Studio parts without duplicating the silhouette.
    window.renderContactLayers = layers => {
      const saved=[];
      const mask=camera.layers.mask;
      try{
        for(const {index,foot,canvas,channel} of layers){
          const group=foot?activeRig.legLimbs[index].bootGrp:activeRig.armLimbs[index].handGrp;
          group.traverse(node=>{
            saved.push([node,node.layers.mask]);
            node.layers.set(channel);
          });
          camera.layers.set(channel);
          renderer.render(scene,camera);
          const ctx=canvas.getContext('2d');
          ctx.clearRect(0,0,canvas.width,canvas.height);
          ctx.drawImage(renderer.domElement,0,0);
        }
        camera.layers.mask=mask;
        renderer.render(scene,camera);
      }finally{
        camera.layers.mask=mask;
        for(const [node,value] of saved)node.layers.mask=value;
      }
    };
    window.getActorJoints = () => {
      const rig = activeRig;
      if (!rig) return null;
      function uvOf(node, x = 0, y = 0) {
        const pt = node.localToWorld(new THREE.Vector3(x, y, 0)).project(camera);
        return [(pt.x + 1) / 2, (pt.y + 1) / 2];
      }
      function rigLocalOf(node, x = 0, y = 0) {
        const w = node.localToWorld(new THREE.Vector3(x, y, 0));
        const l = rig.root.worldToLocal(w.clone());
        return [l.x, l.y];
      }
      const hands = [0, 1].map(i => ({
        uv: uvOf(rig.armLimbs[i].handGrp, 0, -4),
        rig: rigLocalOf(rig.armLimbs[i].handGrp, 0, -4)
      }));
      const feet = [0, 1].map(i => ({
        uv: uvOf(rig.legLimbs[i].bootGrp, 0, -5),
        rig: rigLocalOf(rig.legLimbs[i].bootGrp, 0, -5)
      }));
      const head = { uv: uvOf(rig.head, 0, 23), rig: rigLocalOf(rig.head, 0, 23) };
      const hip = { uv: uvOf(rig.upperBody, 0, 0), rig: rigLocalOf(rig.upperBody, 0, 0) };
      // Also expose UV -> rig-space projection helper!
      const o = uvOf(rig.root, 0, 0);
      const ux = uvOf(rig.root, 50, 0);
      const uy = uvOf(rig.root, 0, 50);
      return {
        hands, feet, head, hip,
        viewMode, facing,
        uvBasis: { o, dx: (ux[0] - o[0]) / 50, dy: (uy[1] - o[1]) / 50 }
      };
    };
    function saveGuide(){`;

  return html.replace(anchor, hook).replace('function saveGuide(){', jointsApi);
}

// 2. Six-Phase Cinematic Interaction Envelope (Attention -> Preparation -> Motion -> Contact -> Response -> Reaction)
export function evaluatePhaseEnvelope(spec, t) {
  const start = spec.start ?? 0;
  const dur = Math.max(0.2, spec.duration ?? 2.4);
  const u = Math.max(0, Math.min(1, (t - start) / dur));
  const smooth = x => { const c = Math.max(0, Math.min(1, x)); return c * c * (3 - 2 * c); };

  // Default phase boundaries as fractions of duration (customizable per interaction)
  const p = {
    attention: 0.14,
    prep: 0.28,
    motion: 0.50,
    contact: 0.72,
    response: 0.88,
    ...(spec.phases || {})
  };

  let phase = 'idle';
  if (t >= start && t <= start + dur) {
    if (u < p.attention) phase = 'attention';
    else if (u < p.prep) phase = 'preparation';
    else if (u < p.motion) phase = 'motion';
    else if (u < p.contact) phase = 'contact';
    else if (u < p.response) phase = 'response';
    else phase = 'reaction';
  } else if (t > start + dur) {
    phase = spec.holdAfter ? 'hold' : 'done';
  }

  const gazeWeight = t < start ? 0 : u < p.attention ? smooth(u / p.attention) : (t > start + dur && !spec.holdAfter ? Math.max(0, 1 - (t - start - dur) / 0.35) : 1);
  const prepWeight = t < start ? 0 : smooth((u - p.attention) / Math.max(0.01, p.prep - p.attention)) * (1 - smooth((u - p.motion) / 0.15));
  let reachWeight = 0;
  if (t >= start) {
    if (u < p.prep) reachWeight = 0;
    else if (u < p.motion) reachWeight = smooth((u - p.prep) / Math.max(0.01, p.motion - p.prep));
    else if (u <= p.response || spec.holdAfter) reachWeight = 1;
    else reachWeight = 1 - smooth((u - p.response) / Math.max(0.01, 1 - p.response));
  }
  const contactActive = t >= start && (u >= p.motion && (u <= p.response || !!spec.holdAfter));
  const responseProgress = t < start + dur * p.motion ? 0 :
    spec.holdAfter && t > start + dur ? 1 :
    smooth((u - p.motion) / Math.max(0.01, p.response - p.motion));
  const reactionWeight = t < start + dur * p.contact ? 0 :
    smooth((u - p.contact) / Math.max(0.01, 1 - p.contact));

  return {
    phase, u,
    contactAt: start + dur * p.motion,
    gazeWeight, prepWeight, reachWeight,
    contactActive, responseProgress, reactionWeight
  };
}

// 3. Browser-side Interactive Props, World->Rig IK Solver, and Close-Up Hand Insert Overlay
export function installInteractions({ shot, phaseFnSource }) {
  const { T, scene, ground } = window.production;
  const evalPhase = new Function('return ' + phaseFnSource)();
  window.interactiveProps = new Map();
  window.interactionTracks = [];
  window.interactionTelemetry = [];
  window.actorBindings = new Map();
  window.handInsertState = null;

  const inkMat = new T.LineBasicMaterial({ color: 0x1a151f, transparent: true, opacity: 0.78 });
  const hasStd = typeof T.MeshStandardMaterial === 'function';
  function inkBox(parent, w, h, d, color, pos = [0, 0, 0], opts = {}) {
    const geo = new T.BoxGeometry(w, h, d);
    const mat = hasStd
      ? new T.MeshStandardMaterial({
          color,
          metalness: opts.metalness ?? 0.12,
          roughness: opts.roughness ?? 0.45,
          envMapIntensity: opts.envMapIntensity ?? 1.1,
          emissive: opts.emissive ?? 0,
          emissiveIntensity: opts.emissiveIntensity ?? 1
        })
      : new T.MeshPhongMaterial({ color, shininess: opts.shininess ?? 22, emissive: opts.emissive ?? 0, emissiveIntensity: opts.emissiveIntensity ?? 1 });
    const m = new T.Mesh(geo, mat);
    m.position.set(...pos);
    m.castShadow = true; m.receiveShadow = true;
    m.add(new T.LineSegments(new T.EdgesGeometry(geo, 28), inkMat));
    parent.add(m);
    return m;
  }

  // Build articulated interactive props (door, switch, flashlight, pickup item, bag, pen+notebook)
  for (const cfg of (shot.interactiveProps || [])) {
    const root = new T.Group();
    const x = cfg.x ?? 0, z = cfg.z ?? 0;
    const baseY = cfg.y ?? (ground ? ground(x, z) : 0);
    root.position.set(x, baseY, z);
    root.rotation.y = cfg.yaw || 0;
    scene.add(root);

    let propApi;
    if (cfg.type === 'door') {
      const W = cfg.width || 0.96, H = cfg.height || 2.12;
      // Optional architectural wall surround so an interactive door NEVER floats freestanding in mid-air!
      if (cfg.wallFrame) {
        const wallH = cfg.wallHeight || 3.4;
        const sideW = cfg.wallSideWidth || 1.35;
        const wallCol = cfg.wallColor || 0x8b7b63;
        const wainscotCol = cfg.wainscotColor || 0x4e3525;
        // Left & right plaster walls + wooden wainscoting + header above lintel
        for (const s of [-1, 1]) {
          inkBox(root, sideW, wallH, 0.14, wallCol, [s * (W / 2 + 0.1 + sideW / 2), wallH / 2, 0], { roughness: 0.78 });
          inkBox(root, sideW, 1.05, 0.16, wainscotCol, [s * (W / 2 + 0.1 + sideW / 2), 0.525, 0], { roughness: 0.65 });
          inkBox(root, sideW, 0.12, 0.18, 0x2f1e16, [s * (W / 2 + 0.1 + sideW / 2), 0.06, 0], { roughness: 0.55 });
        }
        const topH = Math.max(0.25, wallH - (H + 0.1));
        inkBox(root, W + 0.2 + sideW * 2, topH, 0.14, wallCol, [0, H + 0.1 + topH / 2, 0], { roughness: 0.78 });
        // Dark hallway recess behind the opened door so opening it reveals believable depth!
        inkBox(root, W + 0.3, H + 0.15, 0.06, 0x0b0c12, [0, H / 2, -0.52], { roughness: 0.95 });
        inkBox(root, 0.08, H + 0.15, 0.52, 0x16141a, [-W / 2 - 0.1, H / 2, -0.26], { roughness: 0.9 });
        inkBox(root, 0.08, H + 0.15, 0.52, 0x16141a, [W / 2 + 0.1, H / 2, -0.26], { roughness: 0.9 });
      }
      // Door frame
      inkBox(root, 0.1, H + 0.1, 0.16, 0x3b261d, [-W / 2 - 0.05, H / 2, 0]);
      inkBox(root, 0.1, H + 0.1, 0.16, 0x3b261d, [W / 2 + 0.05, H / 2, 0]);
      inkBox(root, W + 0.2, 0.12, 0.18, 0x3b261d, [0, H + 0.05, 0]);
      // Hinged leaf pivoted at left jamb!
      const pivot = new T.Group();
      pivot.position.set(-W / 2, 0, 0);
      inkBox(pivot, W, H, 0.06, cfg.color || 0x6b3e26, [W / 2, H / 2, 0]);
      // Recessed wood panels
      inkBox(pivot, W * 0.68, H * 0.34, 0.075, 0x56311d, [W / 2, H * 0.72, 0]);
      inkBox(pivot, W * 0.68, H * 0.32, 0.075, 0x56311d, [W / 2, H * 0.28, 0]);
      // Polished brass doorknob anchor on latch side!
      const knob = inkBox(pivot, 0.075, 0.075, 0.14, 0xe0b156, [W - 0.11, cfg.handleHeight??1.0, 0.06], { metalness: 0.92, roughness: 0.16, envMapIntensity: 1.8 });
      // Optional vintage brass hotel room-number plaque (e.g. "304") on door leaf!
      if (cfg.roomNumber) {
        const pc = document.createElement('canvas'); pc.width = 192; pc.height = 84;
        const pctx = pc.getContext('2d');
        pctx.fillStyle = '#241712'; pctx.fillRect(0, 0, 192, 84);
        pctx.strokeStyle = '#dfb562'; pctx.lineWidth = 6; pctx.strokeRect(5, 5, 182, 74);
        pctx.fillStyle = '#f5d996'; pctx.font = 'bold 46px Georgia, serif';
        pctx.textAlign = 'center'; pctx.textBaseline = 'middle';
        pctx.fillText(String(cfg.roomNumber), 96, 44);
        const pTex = new T.CanvasTexture(pc); pTex.colorSpace = T.SRGBColorSpace;
        const plaque = new T.Mesh(new T.PlaneGeometry(0.24, 0.105), new T.MeshStandardMaterial({ map: pTex, roughness: 0.35, metalness: 0.55 }));
        plaque.position.set(W / 2, H * 0.72, 0.044);
        pivot.add(plaque);
      }
      root.add(pivot);
      let openState = cfg.open ?? 0;
      propApi = {
        type: 'door', root, pivot,
        setResponse(v) { openState = v; pivot.rotation.y = (cfg.swingSign ?? -1) * v * (cfg.maxAngle ?? 1.25); },
        getResponse() { return openState; },
        worldAnchor() {
          root.updateMatrixWorld(true);
          return knob.getWorldPosition(new T.Vector3());
        }
      };
      propApi.setResponse(openState);
    } else if (cfg.type === 'switch') {
      if(cfg.panel){
        inkBox(root,.42,2.8,.08,0x513628,[0,.08,-.061]);
        for(const side of [-1,1])inkBox(root,.034,2.8,.06,0x2d1914,[side*.19,.08,-.018]);
      }
      // Wall light switch + controlled real Shadow-Casting PointLight!
      inkBox(root, 0.12, 0.17, 0.026, 0xeae0c8, [0, 0, 0], { roughness: 0.35 });
      const rocker = inkBox(root, 0.048, 0.068, 0.026, 0xf8f1e0, [0, 0, 0.018], { roughness: 0.25 });
      const lampPos = cfg.lampPosition || [x, baseY + 1.3, z + 0.6];
      const lamp = new T.PointLight(cfg.lampColor || '#ffdf9e', 0, cfg.lampRange ?? 10, 1.5);
      lamp.position.set(...lampPos);
      lamp.castShadow = true;
      lamp.shadow.mapSize.set(1024, 1024);
      lamp.shadow.bias = -0.0006;
      lamp.shadow.normalBias = 0.02;
      scene.add(lamp);
      let onVal = cfg.on ? 1 : 0;
      propApi = {
        type: 'switch', root, lamp,
        setResponse(v) {
          onVal = v >= 0.45 ? 1 : 0;
          rocker.rotation.x = onVal ? -0.28 : 0.28;
          lamp.intensity = onVal * (cfg.lampIntensity ?? 4.2);
        },
        getResponse() { return onVal; },
        worldAnchor() {
          root.updateMatrixWorld(true);
          return rocker.getWorldPosition(new T.Vector3());
        }
      };
      propApi.setResponse(onVal);
    } else if (cfg.type === 'flashlight') {
      const body = inkBox(root, 0.055, 0.055, 0.24, 0x2c3038, [0, 0, 0], { metalness: 0.65, roughness: 0.28 });
      const lens = inkBox(root, 0.072, 0.072, 0.03, 0xfff0be, [0, 0, -0.13], { emissive: 0xffe49c, emissiveIntensity: 0 });
      const spot = new T.SpotLight(0xffe9b5, 0, cfg.range ?? 16, Math.PI * 0.21, 0.68, 1.55);
      spot.position.set(0, 0, -0.15);
      spot.target.position.set(0, -0.25, -8);
      spot.castShadow = true;
      spot.shadow.mapSize.set(1024, 1024);
      spot.shadow.bias = -0.0004;
      spot.shadow.normalBias = 0.018;
      root.add(spot); root.add(spot.target);
      const coneGeo = new T.ConeGeometry(0.85, 5.5, 14, 1, true);
      coneGeo.translate(0, -2.75, 0); coneGeo.rotateX(Math.PI / 2);
      const cone = new T.Mesh(coneGeo, new T.MeshBasicMaterial({
        color: 0xffebb8, transparent: true, opacity: 0.06, depthWrite: false, side: T.DoubleSide, blending: T.AdditiveBlending
      }));
      cone.position.set(0, 0, -0.15);
      root.add(cone);
      let onVal = cfg.on ? 1 : 0;
      propApi = {
        type: 'flashlight', root, spot,
        setResponse(v) {
          onVal = v >= 0.35 ? 1 : 0;
          lens.material.emissiveIntensity = onVal * 1.8;
          spot.intensity = onVal * (cfg.intensity ?? 3.6);
          cone.visible = !!onVal;
        },
        getResponse() { return onVal; },
        attachWorld(pos, aimYaw, aimPitch = -0.06) {
          root.position.copy(pos);
          root.rotation.set(aimPitch, aimYaw, 0, 'YXZ');
        },
        worldAnchor() {
          root.updateMatrixWorld(true);
          return body.getWorldPosition(new T.Vector3());
        }
      };
      propApi.setResponse(onVal);
    } else if (cfg.type === 'bag') {
      inkBox(root, 0.34, 0.28, 0.15, cfg.color || 0x5c3a28, [0, -0.18, 0]);
      const handle = inkBox(root, 0.16, 0.035, 0.04, 0x2e1d15, [0, 0, 0]);
      propApi = {
        type: 'bag', root,
        setResponse() {},
        getResponse() { return 1; },
        attachWorld(pos, yaw, sway = 0) {
          root.position.copy(pos);
          root.rotation.set(0, yaw, sway);
        },
        worldAnchor() {
          root.updateMatrixWorld(true);
          return handle.getWorldPosition(new T.Vector3());
        }
      };
    } else {
      // Generic pickup / notebook / pen / key item
      const w = cfg.width || 0.16, h = cfg.height || 0.18, d = cfg.depth || 0.14;
      const box = inkBox(root, w, h, d, cfg.color || 0x9c6d3e, [0, h / 2, 0]);
      let carried = 0;
      propApi = {
        type: cfg.type || 'pickup', root, home: new T.Vector3(x, baseY, z),
        setResponse(v) { carried = v; },
        getResponse() { return carried; },
        attachWorld(pos) { root.position.copy(pos); },
        worldAnchor() {
          root.updateMatrixWorld(true);
          return box.getWorldPosition(new T.Vector3());
        }
      };
    }
    window.interactiveProps.set(cfg.key, propApi);
  }

  // Helper: project a 3D world point onto an actor card's local UV [0..1] -> rig coordinates
  window.worldToActorRig = (actorEntry, worldPos) => {
    const { card, win, height, width } = actorEntry;
    card.updateMatrixWorld(true);
    const local = card.worldToLocal(worldPos.clone());
    // Intersect the camera ray with the actor plane for screen-space IK.
    const camera=window.production.cam;
    const depth=Math.abs(local.z);
    if(camera?.isPerspectiveCamera){
      const eye=card.worldToLocal(camera.getWorldPosition(new T.Vector3()));
      const denom=eye.z-local.z;
      if(Math.abs(denom)>.001 && eye.z/denom>0)local.lerp(eye,-local.z/denom);
    }
    const u = local.x / width + 0.5;
    const v = local.y / height + 0.5;
    const joints = win.getActorJoints?.();
    if (!joints?.uvBasis) return null;
    const { o, dx, dy } = joints.uvBasis;
    if (Math.abs(dx) < 1e-6 || Math.abs(dy) < 1e-6) return null;
    return {
      rigX: (u - o[0]) / dx,
      rigY: (v - o[1]) / dy,
      uv: [u, v],
      planeDist: depth
    };
  };

  window.actorRigToWorld = (actorEntry, uv) => {
    const { card, height, width } = actorEntry;
    card.updateMatrixWorld(true);
    const local = new T.Vector3((uv[0] - 0.5) * width, (uv[1] - 0.5) * height, 0);
    return local.applyMatrix4(card.matrixWorld);
  };

  // Resolve target world anchor by descriptor: { vehicle, anchor } | { prop } | { screen } | { world: [x,y,z] }
  window.resolveAnchor = target => {
    if (!target) return null;
    if (Array.isArray(target)) return new T.Vector3(...target);
    if (target.world) return new T.Vector3(...target.world);
    if (target.vehicle) {
      const v = window.vehicles?.get(target.vehicle);
      if (v) return v.worldAnchor(target.anchor || 'seatHip');
    }
    if (target.prop) {
      const p = window.interactiveProps?.get(target.prop);
      if (p) return p.worldAnchor();
      const up = window.sceneProps?.get(target.prop);
      if (up) {
        const box = new T.Box3().setFromObject(up);
        return box.getCenter(new T.Vector3());
      }
    }
    if (target.screen) {
      const s = window.deviceScreens?.get(target.screen);
      if (s) return s.worldAnchor(target.offset);
    }
    return null;
  };

  // Evaluate all shot.interactions and compute per-actor pose overrides + prop responses + telemetry
  window.updateInteractions = t => {
    window.actorPosePlan = new Map();
    window.handInsertState = null;

    for (const inter of (shot.interactions || [])) {
      const actorKey = inter.actor;
      const env = evalPhase(inter, t);
      const override = window.actorPosePlan.get(actorKey) || { hands: [null, null], feet: [null, null] };

      const act = inter.action;
      const handIdx = inter.hand === 'left' ? 0 : 1;

      if (act === 'rideMotorcycle') {
        const veh = window.vehicles?.get(inter.vehicle);
        if (veh && veh.state) {
          const k = veh.state;
          const hipPos = veh.worldAnchor('seatHip');
          override.mount = {
            position: hipPos,
            yaw: k.yaw + (inter.yawOffset ?? 0),
            roll: k.roll * (inter.leanFollow ?? 0.92),
            sideOffset: inter.sideOffset ?? 0.21,
            anchorMode: 'hip',
            vehicleId: inter.vehicle,
            seatY: hipPos.y
          };
          override.bobY = -10;
          override.lean = -0.14;
          override.handTargetsWorld = {
            0: { pos: veh.worldAnchor('gripL'), weight: 1, front: true },
            1: { pos: veh.worldAnchor('gripR'), weight: 1, front: true }
          };
          // Left foot extends cleanly down onto the road asphalt when motorcycle stops!
          const drop = k.stopFootDrop;
          const right=inter.supportFoot==='right';
          const leftFootWorld=veh.worldAnchor('pegL').lerp(veh.worldAnchor('groundStopL'),right?0:drop);
          const rightFootWorld=veh.worldAnchor('pegR').lerp(veh.worldAnchor('groundStopR'),right?drop:0);
          override.footTargetsWorld = {
            0: { pos: leftFootWorld, weight: 1, rot: drop * 0.06, directGround: drop > 0.5 },
            1: { pos: rightFootWorld, weight: 1, rot: right?.28*(1-drop):.28 }
          };
          override.qaTarget = { action: act, anchorL: veh.worldAnchor('gripL'), anchorR: veh.worldAnchor('gripR'), hipTarget: hipPos, footL: leftFootWorld, footR: rightFootWorld, contactActive: true };
        }
      } else if (act === 'driveCar' || act === 'sitInVehicle') {
        const veh = window.vehicles?.get(inter.vehicle);
        if (veh && veh.state) {
          const seatKey = inter.seat || (act === 'driveCar' ? 'driverSeat' : 'passengerSeat');
          const seatPos = veh.worldAnchor(seatKey);
          override.mount = {
            position: seatPos,
            yaw: veh.state.yaw + (inter.yawOffset ?? 0),
            roll: veh.state.roll * 0.7,
            anchorMode: 'hip',
            vehicleId: inter.vehicle,
            seatY: seatPos.y
          };
          override.bobY = -14;
          override.lean = -0.05;
          override.feet = [
            { x: -7, y: 12, rot: 0.15, weight: 1 },
            { x: 7, y: 12, rot: 0.15, weight: 1 }
          ];
          if (act === 'driveCar') {
            override.handTargetsWorld = {
              0: { pos: veh.worldAnchor('steeringWheelL'), weight: 1, front: true },
              1: { pos: veh.worldAnchor('steeringWheelR'), weight: 1, front: true }
            };
            override.qaTarget = { action: act, anchorL: veh.worldAnchor('steeringWheelL'), anchorR: veh.worldAnchor('steeringWheelR'), hipTarget: seatPos, contactActive: true };
          }
        }
      } else if (act === 'sit' || act === 'stand') {
        const sitting = act === 'sit' ? env.responseProgress : 1 - env.responseProgress;
        override.bobY = -18 * sitting;
        if(inter.seatAt){
          const [x,y,z]=inter.seatAt;
          override.seated={x,y,z,weight:sitting};
          override.qaTarget={action:act,contactActive:sitting>.99};
        }
        override.lean = -0.06 * sitting;
        override.feet = [
          { x: inter.seatAt?23:-7, y: 14 * sitting, rot: 0.08 * sitting, weight: sitting },
          { x: inter.seatAt?31:7, y: 14 * sitting, rot: 0.08 * sitting, weight: sitting }
        ];
      } else {
        // Targeted 6-phase hand interactions: openDoor, closeDoor, toggleSwitch, pressButton,
        // pickup, putdown, holdPhone, tapPhone, write, openLaptop, carryBag, useFlashlight
        const targetPos = window.resolveAnchor(inter.target);
        if (targetPos) {
          // Attention: gaze & head tilt toward target
          override.gazeX = (inter.gazeDir ?? 1) * 1.15 * env.gazeWeight;
          override.headTilt = -(inter.gazeDir ?? 1) * 0.08 * env.gazeWeight;
          override.lean = -(inter.gazeDir ?? 1) * 0.05 * env.prepWeight;
          if (env.reactionWeight > 0.05 && inter.reaction) {
            if (inter.reaction === 'shock' || inter.reaction === 'alert') {
              override.browY = 31.2 + 3.4 * env.reactionWeight;
              override.eyeOpen = 1.18;
            } else if (inter.reaction === 'relief') {
              override.browY = 31.2 - 1.2 * env.reactionWeight;
            }
          }
          if (env.reachWeight > 0.001) {
            override.handTargetsWorld = override.handTargetsWorld || {};
            override.handTargetsWorld[handIdx] = { pos: targetPos, weight: env.reachWeight, front: true };
          }

          // Trigger physical response on target prop / vehicle door / device screen right at contact!
          let responseAt = null;
          if (inter.target?.prop) {
            const p = window.interactiveProps?.get(inter.target.prop);
            if (p) {
              if (act === 'openDoor') {
                p.setResponse(env.responseProgress);
                const knobNow = p.worldAnchor();
                if (env.reachWeight > 0.001) {
                  override.handTargetsWorld = override.handTargetsWorld || {};
                  override.handTargetsWorld[handIdx] = { pos: knobNow, weight: env.reachWeight, front: true };
                }
                if (env.contactActive) {
                  override.stepFollow = { x: knobNow.x - (handIdx ? 0.32 : -0.32), z: knobNow.z + 0.22, weight: env.responseProgress * 0.45 };
                }
                targetPos.copy(knobNow);
                responseAt = env.contactAt;
              } else if (act === 'closeDoor') {
                p.setResponse(1 - env.responseProgress);
                const knobNow = p.worldAnchor();
                if (env.reachWeight > 0.001) {
                  override.handTargetsWorld = override.handTargetsWorld || {};
                  override.handTargetsWorld[handIdx] = { pos: knobNow, weight: env.reachWeight, front: true };
                }
                targetPos.copy(knobNow);
                responseAt = env.contactAt;
              } else if (act === 'toggleSwitch') {
                p.setResponse(env.responseProgress);
                responseAt = env.contactAt;
              } else if (act === 'useFlashlight') {
                p.setResponse(env.responseProgress > 0.05 ? 1 : 0);
                override.attachPropToHand = { prop: p, handIdx, aimYaw: inter.aimYaw ?? 0, aimPitch: inter.aimPitch ?? -0.05 };
                responseAt = env.contactAt;
              } else if (act === 'carryBag') {
                override.attachPropToHand = { prop: p, handIdx, sway: Math.sin(t * 4.2) * 0.14 };
                responseAt = env.contactAt;
              } else if (act === 'pickup') {
                p.setResponse(env.responseProgress);
                if (inter.putdownAt != null && t >= inter.putdownAt && inter.putdownPos) {
                  p.attachWorld?.(new T.Vector3(...inter.putdownPos));
                } else if (env.contactActive) {
                  override.attachPropToHand = { prop: p, handIdx };
                }
                responseAt = env.contactAt;
              } else if (act === 'write') {
                // Rhythmic writing stroke on notebook/desk anchor
                const stroke = new T.Vector3(Math.sin(t * 9) * 0.05, Math.cos(t * 13) * 0.02, 0);
                if (env.reachWeight > 0.001) {
                  override.handTargetsWorld = override.handTargetsWorld || {};
                  override.handTargetsWorld[handIdx] = { pos: targetPos.clone().add(stroke), weight: env.reachWeight, front: true };
                }
                responseAt = env.contactAt;
              }
            }
          }
          if (inter.target?.vehicle && (act === 'openDoor' || act === 'closeDoor')) {
            const v = window.vehicles?.get(inter.target.vehicle);
            const dk = inter.door || 'fr';
            if (v?.doors?.[dk]) {
              const val = act === 'openDoor' ? env.responseProgress : 1 - env.responseProgress;
              v.doors[dk].pivot.rotation.y = v.doors[dk].side * val * 1.15;
              responseAt = env.contactAt;
            }
          }
          if (inter.target?.screen) {
            const scr = window.deviceScreens?.get(inter.target.screen);
            if (scr && act === 'openLaptop' && scr.lidPivot) {
              scr.lidPivot.rotation.x = Math.PI / 2 - (0.05 + env.responseProgress * 1.78);
              responseAt = env.contactAt;
            }
            if (scr && (act === 'holdPhone' || act === 'tapPhone')) {
              if (inter.attachToHand) override.attachScreenToHand = { screen: scr, handIdx };
              responseAt = env.contactAt;
            }
          }

          override.qaTarget = {
            id: inter.id || act,
            action: act,
            handIdx,
            anchor: override.handTargetsWorld?.[handIdx]?.pos.clone() ?? targetPos.clone(),
            phase: env.phase,
            contactActive: env.contactActive,
            contactAt: env.contactAt,
            responseAt,
            responseProgress: env.responseProgress
          };
        }
      }

      if (inter.insert?.overlay === true && t >= (inter.insert.start ?? inter.start ?? 0) && t <= (inter.insert.end ?? ((inter.start ?? 0) + (inter.duration ?? 2.4)))) {
        window.handInsertState = { ...inter.insert, t, env };
      }

      window.actorPosePlan.set(actorKey, override);
    }
  };

  // Render Nocturne ink-styled 2D Close-Up Hand Insert Overlay onto a 2D compositing canvas
  window.drawHandInsert = (ctx, W, H, ins) => {
    if (!ins) return;
    const boxW = Math.round(W * (ins.widthFrac ?? 0.34));
    const boxH = Math.round(H * (ins.heightFrac ?? 0.42));
    const x0 = Math.round(W * (ins.xFrac ?? 0.62));
    const y0 = Math.round(H * (ins.yFrac ?? 0.52));
    const skin = ins.skin || '#d9b595';
    const sleeve = ins.sleeve || '#2c3d47';
    const cuff = ins.cuff || '#e5d3a7';
    const press = ins.env?.responseProgress ?? 0;

    ctx.save();
    // Framed inset card with Nocturne ink border
    ctx.fillStyle = '#14191e';
    ctx.beginPath(); ctx.roundRect(x0 - 8, y0 - 8, boxW + 16, boxH + 16, 12); ctx.fill();
    ctx.strokeStyle = '#e8c481'; ctx.lineWidth = 3; ctx.stroke();
    ctx.beginPath(); ctx.roundRect(x0, y0, boxW, boxH, 8); ctx.clip();

    // If linked to a live Device Screen, draw the live screen texture right inside the insert!
    const linkedScreen = ins.screen ? window.deviceScreens?.get(ins.screen) : null;
    if (linkedScreen) {
      ctx.fillStyle = '#1b2026';
      ctx.fillRect(x0, y0, boxW, boxH);
      const pad = 16;
      ctx.drawImage(linkedScreen.canvas, x0 + pad, y0 + pad, boxW - pad * 2, boxH - pad * 2);
      ctx.strokeStyle = '#121016'; ctx.lineWidth = 4;
      ctx.strokeRect(x0 + pad, y0 + pad, boxW - pad * 2, boxH - pad * 2);
    } else if (ins.kind === 'switch') {
      ctx.fillStyle = '#68594c'; ctx.fillRect(x0, y0, boxW, boxH);
      ctx.fillStyle = '#e7ddc2'; ctx.fillRect(x0 + boxW * 0.28, y0 + boxH * 0.14, boxW * 0.44, boxH * 0.72);
      ctx.strokeStyle = '#1d1820'; ctx.lineWidth = 4;
      ctx.strokeRect(x0 + boxW * 0.28, y0 + boxH * 0.14, boxW * 0.44, boxH * 0.72);
      ctx.fillStyle = press > 0.45 ? '#ffe7a6' : '#cfc4ab';
      ctx.fillRect(x0 + boxW * 0.41, y0 + boxH * (press > 0.45 ? 0.34 : 0.44), boxW * 0.18, boxH * 0.26);
      ctx.strokeRect(x0 + boxW * 0.41, y0 + boxH * (press > 0.45 ? 0.34 : 0.44), boxW * 0.18, boxH * 0.26);
    } else {
      // Brass doorknob / elevator button backdrop
      ctx.fillStyle = '#472c21'; ctx.fillRect(x0, y0, boxW, boxH);
      ctx.fillStyle = '#d3a24c';
      ctx.beginPath(); ctx.arc(x0 + boxW * 0.46, y0 + boxH * 0.48, boxH * 0.22, 0, Math.PI * 2); ctx.fill();
      ctx.strokeStyle = '#1a141c'; ctx.lineWidth = 4; ctx.stroke();
    }

    // Hand + index finger + cuff reaching from bottom-right to target point
    const tx = x0 + boxW * (ins.targetX ?? 0.5);
    const ty = y0 + boxH * (ins.targetY ?? 0.52);
    const reach = ins.env?.reachWeight ?? 1;
    const fx = tx + (1 - reach) * boxW * 0.26;
    const fy = ty + (1 - reach) * boxH * 0.22;

    // Sleeve & cuff
    ctx.fillStyle = sleeve;
    ctx.beginPath();
    ctx.moveTo(fx + boxW * 0.24, fy + boxH * 0.22);
    ctx.lineTo(x0 + boxW + 20, y0 + boxH * 0.7);
    ctx.lineTo(x0 + boxW + 20, y0 + boxH + 20);
    ctx.lineTo(fx + boxW * 0.12, fy + boxH * 0.44);
    ctx.closePath();
    ctx.fill();
    ctx.strokeStyle = '#19141d'; ctx.lineWidth = 4; ctx.stroke();

    ctx.fillStyle = cuff;
    ctx.beginPath();
    ctx.roundRect(fx + boxW * 0.14, fy + boxH * 0.18, boxW * 0.14, boxH * 0.24, 6);
    ctx.fill(); ctx.stroke();

    // Palm + pointing finger in Nocturne ink style
    ctx.fillStyle = skin;
    ctx.beginPath();
    ctx.ellipse(fx + boxW * 0.11, fy + boxH * 0.16, boxW * 0.1, boxH * 0.11, -0.35, 0, Math.PI * 2);
    ctx.fill(); ctx.stroke();

    ctx.beginPath();
    ctx.moveTo(fx + boxW * 0.06, fy + boxH * 0.09);
    ctx.lineTo(fx - 4, fy - 4);
    ctx.quadraticCurveTo(fx - 12, fy + 8, fx + 4, fy + 16);
    ctx.lineTo(fx + boxW * 0.12, fy + boxH * 0.19);
    ctx.closePath();
    ctx.fill(); ctx.stroke();

    // Contact glow ring when finger presses!
    if (ins.env?.contactActive) {
      ctx.strokeStyle = 'rgba(255,224,148,0.85)';
      ctx.lineWidth = 3;
      ctx.beginPath(); ctx.arc(fx, fy, 16 + press * 12, 0, Math.PI * 2); ctx.stroke();
    }

    if (ins.caption) {
      ctx.fillStyle = 'rgba(16,20,24,0.82)';
      ctx.fillRect(x0, y0 + boxH - 28, boxW, 28);
      ctx.fillStyle = '#f3dfaf';
      ctx.font = 'bold 14px sans-serif';
      ctx.fillText(ins.caption, x0 + 10, y0 + boxH - 9);
    }
    ctx.restore();
  };
}
