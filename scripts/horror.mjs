// P4 Horror Direction Engine for Nocturne Production.
// Provides deterministic, story-driven suspense and horror atmosphere primitives:
// - lampFlicker: realistic failing tungsten/fluorescent voltage drops + deliberate blackout beat
// - creakDoor: slow autonomous hinged door opening on narrative/silence cue
// - fogSurge: creeping cold mist/fog tightening visibility
// - shadowReveal: approaching off-camera silhouette casting a long creeping shadow onto walls/floor
// - distantFigure: subtle silhouette moving in far negative space (corridor/forest)
// - rackFocus & horror vignette: subtle cinematic focus-pull framing without dulling 2D ink crispness

export function evaluateHorrorEffects(horrorSpec, t) {
  const spec = horrorSpec || {};
  const smooth = x => { const c = Math.max(0, Math.min(1, x)); return c * c * (3 - 2 * c); };
  const out = {
    lampMult: 1.0,
    lampTint: null,
    blackout: false,
    fogMult: 1.0,
    doorOpen: null,
    shadowRevealProgress: 0,
    distantFigureProgress: 0,
    rackFocus: null,
    vignette: spec.vignette ?? 0
  };

  // 1. Failing / flickering lamp with optional purposeful dark beat
  if (spec.lampFlicker) {
    const lf = spec.lampFlicker;
    const start = lf.start ?? 0;
    const end = lf.end ?? 999;
    if (t >= start && t <= end) {
      const local = t - start;
      // Deterministic organic electrical stutter wave (no harsh random strobe!)
      const wave =
        Math.sin(local * 19.3) * 0.35 +
        Math.sin(local * 31.7 + 1.4) * 0.25 +
        Math.cos(local * 7.9) * 0.40;
      const drop = wave < -0.45 ? 0.16 : wave < -0.15 ? 0.58 : 1.0;
      const depth = lf.depth ?? 0.85;
      out.lampMult = Math.max(0.06, 1 - (1 - drop) * depth);
      if (lf.blackoutAt != null && t >= lf.blackoutAt && t <= lf.blackoutAt + (lf.blackoutDuration ?? 0.35)) {
        out.lampMult = 0.04;
        out.blackout = true;
      }
      if (lf.coldTint && out.lampMult < 0.65) out.lampTint = lf.coldTint;
    }
  }

  // 2. Slow autonomous ominous door creep
  if (spec.creakDoor) {
    const cd = spec.creakDoor;
    const start = cd.start ?? 0.4;
    const dur = Math.max(0.3, cd.duration ?? 2.4);
    const u = smooth((t - start) / dur);
    // Creepy hesitate-then-creep curve
    const creep = u < 0.45 ? u * 0.72 : 0.324 + smooth((u - 0.45) / 0.55) * 0.676;
    const fromA = cd.from ?? 0.0;
    const toA = cd.to ?? 0.68;
    out.doorOpen = {
      propKey: cd.prop,
      value: +(fromA + (toA - fromA) * creep).toFixed(4)
    };
  }

  // 3. Creeping fog / mist surge
  if (spec.fogSurge) {
    const fs = spec.fogSurge;
    const u = smooth((t - (fs.start ?? 0)) / Math.max(0.2, fs.duration ?? 2.5));
    out.fogMult = +(1 + u * ((fs.targetMult ?? 2.15) - 1)).toFixed(3);
  }

  // 4. Creeping shadow silhouette reveal (casts long moving shadow before entity appears!)
  if (spec.shadowReveal) {
    const sr = spec.shadowReveal;
    out.shadowRevealProgress = +smooth((t - (sr.start ?? 0.3)) / Math.max(0.2, sr.duration ?? 2.4)).toFixed(4);
  }

  // 5. Distant apparition moving across background negative space
  if (spec.distantFigure) {
    const df = spec.distantFigure;
    out.distantFigureProgress = +smooth((t - (df.start ?? 0.2)) / Math.max(0.2, df.duration ?? 2.6)).toFixed(4);
  }

  // 6. Rack focus & dread vignette
  if (spec.rackFocus) {
    const rf = spec.rackFocus;
    const shiftAt = rf.shiftAt ?? 1.4;
    const trans = Math.max(0.15, rf.duration ?? 0.75);
    const pull = smooth((t - shiftAt) / trans);
    out.rackFocus = {
      pull: +pull.toFixed(3),
      direction: rf.direction || 'frontToBack',
      strength: rf.strength ?? 0.55,
      focusY: rf.focusY ?? 0.45
    };
    out.vignette = Math.max(out.vignette, rf.vignette ?? 0.36);
  }

  return out;
}

// Browser-side horror direction installer (runs inside renderer page, deterministic across workers)
export function installHorrorDirection({ shot, evalFnSource }) {
  const prod = window.production;
  if (!prod || !prod.T || !prod.scene) return;
  const { T, scene } = prod;
  const spec = shot.horror;
  if (!spec) return;

  const evalHorror = new Function('return ' + evalFnSource)();
  const baseFogDensity = scene.fog?.density ?? null;

  // Collect controllable scene lamps for synchronized flickering (shadows + bounce + face all flicker together!)
  const flickerLights = [];
  scene.traverse(obj => {
    if (obj.isSpotLight || obj.isPointLight) {
      flickerLights.push({ light: obj, baseIntensity: obj.intensity, baseColor: obj.color.clone() });
    }
  });
  if (window.lookdevKeyLight && !flickerLights.some(x => x.light === window.lookdevKeyLight)) {
    flickerLights.push({
      light: window.lookdevKeyLight,
      baseIntensity: window.lookdevKeyLight.intensity,
      baseColor: window.lookdevKeyLight.color.clone()
    });
  }

  // Optional creeping shadow-caster silhouette (invisible to camera or off-screen, casts unmistakable human/ghost shadow!)
  let shadowCaster = null;
  if (spec.shadowReveal) {
    const sr = spec.shadowReveal;
    shadowCaster = new T.Group();
    const darkMat = new T.MeshBasicMaterial({ color: 0x050508, colorWrite: !sr.shadowOnly, depthWrite: !sr.shadowOnly });
    const body = new T.Mesh(new T.CylinderGeometry(0.17, 0.24, 1.35, 10), darkMat);
    body.position.y = 0.68; body.castShadow = true;
    const head = new T.Mesh(new T.SphereGeometry(0.14, 10, 10), darkMat);
    head.position.y = 1.50; head.castShadow = true;
    shadowCaster.add(body,head);
    for(const side of [-1,1]){
      const arm=new T.Mesh(new T.CylinderGeometry(.079,.045,.67,12),darkMat);
      arm.position.set(.205*side,.965,0);
      arm.rotation.z=.13*side;
      arm.castShadow=true;
      shadowCaster.add(arm);
    }
    shadowCaster.scale.setScalar(sr.scale ?? 1.08);
    scene.add(shadowCaster);
  }

  // Optional distant shadowy figure gliding across background negative space
  let distantMesh = null;
  if (spec.distantFigure) {
    const df = spec.distantFigure;
    const figC = document.createElement('canvas');
    figC.width = 160; figC.height = 360;
    const ctx = figC.getContext('2d');
    const g = ctx.createRadialGradient(80, 160, 14, 80, 175, 140);
    g.addColorStop(0, 'rgba(9,10,16,0.96)');
    g.addColorStop(0.65, 'rgba(12,14,22,0.88)');
    g.addColorStop(1, 'rgba(12,14,22,0)');
    ctx.fillStyle = g;
    // Tall slender Indonesian horror silhouette (draped kain + head + faint pale eyes!)
    ctx.beginPath();
    ctx.ellipse(80, 62, 22, 28, 0, 0, Math.PI * 2);
    ctx.fill();
    ctx.beginPath();
    ctx.moveTo(46, 92);
    ctx.quadraticCurveTo(80, 80, 114, 92);
    ctx.lineTo(126, 340);
    ctx.lineTo(34, 340);
    ctx.closePath();
    ctx.fill();
    // Subtle eerie pale eye pinpoint glint if enabled
    if (df.eyeGlint !== false) {
      ctx.fillStyle = 'rgba(225,242,255,0.72)';
      ctx.beginPath(); ctx.arc(72, 58, 2.3, 0, Math.PI * 2); ctx.arc(88, 58, 2.3, 0, Math.PI * 2); ctx.fill();
    }
    const figTex = new T.CanvasTexture(figC);
    const figMat = new T.MeshBasicMaterial({ map: figTex, transparent: true, opacity: df.opacity ?? 0.86, depthWrite: false, side: T.DoubleSide });
    distantMesh = new T.Mesh(new T.PlaneGeometry(0.85, 1.92), figMat);
    distantMesh.castShadow = df.castShadow ?? !spec.shadowReveal;
    distantMesh.customDepthMaterial = new T.MeshDepthMaterial({
      depthPacking:T.RGBADepthPacking, map:figTex, alphaTest:.38, side:T.DoubleSide
    });
    distantMesh.renderOrder = 1;
    scene.add(distantMesh);
  }

  window.horrorPostState = null;

  window.updateHorrorDirection = t => {
    const state = evalHorror(spec, t+(shot.effectOffset||0));

    // Apply synchronized lamp flicker
    if (spec.lampFlicker) {
      for (const item of flickerLights) {
        item.light.intensity = item.baseIntensity * state.lampMult;
        if (state.lampTint) item.light.color.set(state.lampTint);
        else item.light.color.copy(item.baseColor);
      }
    }

    // Apply autonomous door creep
    if (state.doorOpen && window.interactiveProps?.has(state.doorOpen.propKey)) {
      window.interactiveProps.get(state.doorOpen.propKey).setResponse(state.doorOpen.value);
    }

    // Apply fog surge
    if (spec.fogSurge && scene.fog && baseFogDensity != null) {
      scene.fog.density = baseFogDensity * state.fogMult;
    }

    // Move shadow-reveal silhouette smoothly from start -> end
    if (shadowCaster && spec.shadowReveal) {
      const sr = spec.shadowReveal;
      const a = sr.from || [-1.8, 0, -0.5];
      const b = sr.to || [-0.6, 0, -0.5];
      const u = state.shadowRevealProgress;
      shadowCaster.position.set(a[0] + (b[0] - a[0]) * u, a[1] + (b[1] - a[1]) * u, a[2] + (b[2] - a[2]) * u);
      shadowCaster.visible = u > 0.005;
    }

    // Glide distant figure across far negative space
    if (distantMesh && spec.distantFigure) {
      const df = spec.distantFigure;
      const a = df.from || [-1.4, 0.96, -5.8];
      const b = df.to || [1.2, 0.96, -5.8];
      const u = state.distantFigureProgress;
      distantMesh.position.set(
        a[0] + (b[0] - a[0]) * u,
        a[1] + (b[1] - a[1]) * u + Math.sin(t * 2.4) * 0.03,
        a[2] + (b[2] - a[2]) * u
      );
      distantMesh.rotation.y = df.yaw ?? 0;
      const fadeIn = Math.min(1, u * 5);
      const fadeOut = df.stayVisible ? 1 : Math.min(1, (1 - u) * 5);
      distantMesh.material.opacity = (df.opacity ?? 0.86) * fadeIn * fadeOut;
      distantMesh.visible = distantMesh.material.opacity > 0.02;
    }

    window.horrorPostState = (state.rackFocus || state.vignette > 0.01) ? state : null;
  };

  // Cinematic vignette / soft rack-focus frame overlay (preserves crisp center subject!)
  window.drawHorrorPost = (ctx, w, h, st) => {
    if (!st) return;
    if (st.vignette > 0.01) {
      const g = ctx.createRadialGradient(w * 0.5, h * 0.48, h * 0.30, w * 0.5, h * 0.48, h * 0.85);
      g.addColorStop(0, 'rgba(5,6,10,0)');
      g.addColorStop(1, `rgba(4,5,9,${Math.min(0.72, st.vignette).toFixed(3)})`);
      ctx.save();
      ctx.fillStyle = g;
      ctx.fillRect(0, 0, w, h);
      ctx.restore();
    }
  };
}
