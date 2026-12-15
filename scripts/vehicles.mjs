// Reusable Articulated Vehicle Engine for Nocturne Production (P3).
// Shared kinematics (Node + Browser) ensure exact continuity between exterior shots,
// cabin interior shots, passenger attachments, and Interaction QA.

export function evaluateVehicleKinematics(spec, route, t) {
  const kind = spec.type === 'motorcycle' || spec.kind === 'motorcycle' ? 'motorcycle' : 'car';
  const wheelRadius = spec.wheelRadius ?? (kind === 'motorcycle' ? 0.32 : 0.36);
  const wheelbase = spec.wheelbase ?? (kind === 'motorcycle' ? 1.38 : 2.72);
  const track = spec.track ?? (kind === 'motorcycle' ? 0.0 : 1.64);
  const lane = spec.lane ?? 0;

  // Determine travel along procedural route (z decreases forward) OR custom path
  const startZ = spec.startZ ?? spec.z ?? 18;
  const endZ = spec.endZ ?? startZ;
  const duration = Math.max(0.001, spec.duration ?? spec.seconds ?? 4);
  const startAt = spec.startAt ?? 0;
  const stopAt = spec.stopAt ?? (startAt + duration);
  const rawU = Math.max(0, Math.min(1, (t - startAt) / Math.max(0.001, stopAt - startAt)));

  // Smooth acceleration & deceleration profile: 'cruise', 'stop', 'start', 'ease', 'keys'
  function profileU(u, mode) {
    if (mode === 'cruise' || mode === 'linear') return u;
    if (mode === 'stop') return 1 - (1 - u) * (1 - u) * (1 - u); // decelerate smoothly to full stop
    if (mode === 'start') return u * u * u; // accelerate smoothly from rest
    // Default smoothstep ease-in-out
    return u * u * (3 - 2 * u);
  }

  function sampleMotion(timeSec) {
    if (Array.isArray(spec.keys) && spec.keys.length >= 2) {
      const ks = spec.keys;
      if (timeSec <= ks[0].at) return { z: ks[0].z, lane: ks[0].lane ?? lane, x: ks[0].x, yaw: ks[0].yaw };
      if (timeSec >= ks[ks.length - 1].at) {
        const last = ks[ks.length - 1];
        return { z: last.z, lane: last.lane ?? lane, x: last.x, yaw: last.yaw };
      }
      const idx = ks.findIndex(k => k.at >= timeSec);
      const a = ks[idx - 1], b = ks[idx];
      const u = (timeSec - a.at) / Math.max(1e-5, b.at - a.at);
      const s = a.ease === 'linear' ? u : u * u * (3 - 2 * u);
      return {
        z: a.z + (b.z - a.z) * s,
        lane: (a.lane ?? lane) + ((b.lane ?? lane) - (a.lane ?? lane)) * s,
        x: a.x != null && b.x != null ? a.x + (b.x - a.x) * s : undefined,
        yaw: a.yaw != null && b.yaw != null ? a.yaw + (b.yaw - a.yaw) * s : undefined
      };
    }
    const u0 = Math.max(0, Math.min(1, (timeSec - startAt) / Math.max(0.001, stopAt - startAt)));
    const s = profileU(u0, spec.profile || 'ease');
    const laneEnd = spec.endLane ?? lane;
    return { z: startZ + (endZ - startZ) * s, lane: lane + (laneEnd - lane) * s };
  }

  function worldPoint(sample) {
    if (sample.x != null && !route) return { x: sample.x, y: spec.y ?? 0, z: sample.z };
    const cx = route ? route.center(sample.z) : (spec.x ?? 0);
    const x = sample.x != null ? sample.x : cx + sample.lane;
    const y = route ? route.elevation(x, sample.z) : (spec.y ?? 0);
    return { x, y, z: sample.z };
  }

  const dt = 0.04;
  const pPrev = worldPoint(sampleMotion(Math.max(0, t - dt)));
  const sCur = sampleMotion(t);
  const pCur = worldPoint(sCur);
  const pNext = worldPoint(sampleMotion(t + dt));

  // Integrate exact arc-length distance traveled from t=0 -> t for true wheel spin!
  const steps = Math.max(8, Math.ceil(Math.abs(t) * 20));
  let distance = 0;
  let prevP = worldPoint(sampleMotion(0));
  for (let i = 1; i <= steps; i++) {
    const ti = (t * i) / steps;
    const pi = worldPoint(sampleMotion(ti));
    const seg = Math.hypot(pi.x - prevP.x, pi.y - prevP.y, pi.z - prevP.z);
    // Signed forward direction (moving toward -Z is forward)
    const dir = pi.z <= prevP.z ? 1 : -1;
    distance += seg * dir;
    prevP = pi;
  }

  const dx = pNext.x - pPrev.x;
  const dy = pNext.y - pPrev.y;
  const dz = pNext.z - pPrev.z;
  const stepDist = Math.hypot(dx, dy, dz);
  const speed = stepDist / (2 * dt); // m/s
  const kmh = speed * 3.6;

  // Previous speed for longitudinal acceleration (pitch & brake detection)
  const pPrev2 = worldPoint(sampleMotion(Math.max(0, t - 2 * dt)));
  const speedPrev = Math.hypot(pCur.x - pPrev2.x, pCur.y - pPrev2.y, pCur.z - pPrev2.z) / (2 * dt);
  const accel = (speed - speedPrev) / dt;

  // Heading yaw (0 = facing -Z forward along road)
  let yaw = sCur.yaw ?? spec.yaw ?? 0;
  let pitch = 0;
  let curvature = 0;
  if (route && sCur.yaw == null) {
    const dzSpan = 0.6;
    const fz = pCur.z - dzSpan, bz = pCur.z + dzSpan;
    const fx = route.center(fz) + sCur.lane, bx = route.center(bz) + sCur.lane;
    const fy = route.grade(fz), by = route.grade(bz);
    // Vehicle forward is -Z, so yaw = atan2(-(fx - bx), -(fz - bz))
    yaw = Math.atan2(-(fx - bx), -(fz - bz));
    pitch = Math.atan2(fy - by, Math.hypot(fx - bx, fz - bz));
    // Curvature from second derivative of road center
    const fz2 = pCur.z - 2 * dzSpan;
    const fx2 = route.center(fz2) + sCur.lane;
    const yawAhead = Math.atan2(-(fx2 - fx), -(fz2 - fz));
    let dYaw = yawAhead - yaw;
    while (dYaw > Math.PI) dYaw -= Math.PI * 2;
    while (dYaw < -Math.PI) dYaw += Math.PI * 2;
    curvature = dYaw / Math.max(0.2, Math.hypot(fx - bx, fz - bz));
  } else if (stepDist > 0.004 && sCur.yaw == null) {
    yaw = Math.atan2(-dx, -dz);
    pitch = Math.atan2(dy, Math.hypot(dx, dz));
  }

  // Front wheel steering angle & motorcycle banking lean
  const steerFromCurve = Math.max(-0.46, Math.min(0.46, Math.atan(wheelbase * curvature * 1.35)));
  const steerAngle = spec.steerOverride ?? steerFromCurve;
  const wheelAngle = distance / wheelRadius; // exact radians = distance / radius

  // Suspension response (road micro-bumps + accel squat/dive + corner roll)
  const bump = (speed > 0.08 ? Math.sin(distance * 2.9) * 0.016 + Math.sin(distance * 7.3) * 0.008 : 0) +
    (spec.engine !== false ? Math.sin(t * 28) * 0.0022 : 0);
  const divePitch = Math.max(-0.045, Math.min(0.045, -accel * 0.0085));
  const roll = kind === 'motorcycle'
    ? Math.max(-0.34, Math.min(0.34, -curvature * Math.min(speed * speed, 85) * 0.048))
    : Math.max(-0.07, Math.min(0.07, curvature * Math.min(speed * speed, 90) * 0.014));

  // Event-driven overrides (doors, brakes, signals, headlights, wipers)
  const state = {
    headlights: spec.headlights ?? 'low', // 'off' | 'low' | 'high' | 'flicker'
    brake: spec.brake ?? (accel < -0.55 || (speed < 0.2 && rawU > 0.8 && spec.profile === 'stop')),
    signal: spec.signal ?? 'off', // 'off' | 'left' | 'right' | 'hazard'
    wiper: spec.wiper ?? 0, // 0 | 1 | 2
    doors: { fl: 0, fr: 0, rl: 0, rr: 0, ...(spec.doors || {}) },
    gear: spec.gear ?? (speed > 0.1 ? 'D' : 'P')
  };
  for (const ev of (spec.events || [])) {
    if (t >= ev.at) {
      if (ev.headlights !== undefined) state.headlights = ev.headlights;
      if (ev.brake !== undefined) state.brake = ev.brake;
      if (ev.signal !== undefined) state.signal = ev.signal;
      if (ev.wiper !== undefined) state.wiper = ev.wiper;
      if (ev.gear !== undefined) state.gear = ev.gear;
      if (ev.doors) {
        const dur = ev.duration || 0.9;
        const u = Math.max(0, Math.min(1, (t - ev.at) / dur));
        const ease = u * u * (3 - 2 * u);
        for (const [dk, target] of Object.entries(ev.doors)) {
          const from = ev.fromDoors?.[dk] ?? state.doors[dk] ?? 0;
          state.doors[dk] = from + (target - from) * ease;
        }
      }
    }
  }

  // Foot drop factor for motorcycle when stopping (0 = on pegs, 1 = left foot planted on ground)
  const stopFootDrop = kind === 'motorcycle' ? Math.max(0, Math.min(1, 1 - speed / 1.35)) : 0;

  return {
    kind,
    x: pCur.x,
    y: pCur.y,
    z: pCur.z,
    yaw,
    pitch,
    divePitch,
    roll,
    heave: bump,
    speed,
    kmh,
    accel,
    distance,
    wheelRadius,
    wheelbase,
    track,
    wheelAngle,
    steerAngle,
    curvature,
    stopFootDrop,
    ...state
  };
}

// Browser-side Three.js builder + animation updater (runs inside renderer page)
export function installVehicles({ shot, kinematicsFnSource }) {
  const { T, scene } = window.production;
  const route = document.getElementById('world')?.contentWindow?.route || null;
  const evalKin = new Function('return ' + kinematicsFnSource)();

  window.vehicles = new Map();
  window.vehicleTracks = [];
  window.vehicleTelemetry = new Map();

  // Hand-drawn Nocturne painterly canvas texture + subtle brush bump map (PBR clearcoat over painterly texture!)
  function makePainterlyTex(baseHex, grain = 0.08) {
    const c = document.createElement('canvas');
    c.width = 256; c.height = 256;
    const ctx = c.getContext('2d');
    const col = new T.Color(baseHex);
    ctx.fillStyle = '#' + col.getHexString();
    ctx.fillRect(0, 0, 256, 256);
    for (let i = 0; i < 420; i++) {
      const x = (i * 73) % 256, y = (i * 137) % 256;
      const shade = i % 2 ? `rgba(255,244,220,${grain * 0.65})` : `rgba(24,18,28,${grain * 0.85})`;
      ctx.fillStyle = shade;
      ctx.fillRect(x, y, 16 + (i % 28), 2 + (i % 4));
    }
    const tex = new T.CanvasTexture(c);
    tex.colorSpace = T.SRGBColorSpace;
    tex.wrapS = tex.wrapT = T.RepeatWrapping;
    return tex;
  }

  const inkMat = new T.LineBasicMaterial({ color: 0x18131d, transparent: true, opacity: 0.72 });
  const hasPhys = typeof T.MeshPhysicalMaterial === 'function';
  const hasStd = typeof T.MeshStandardMaterial === 'function';

  function makePlateTex(text, bg = '#181c22', fg = '#f5e8c6') {
    const c = document.createElement('canvas');
    c.width = 256; c.height = 80;
    const ctx = c.getContext('2d');
    ctx.fillStyle = bg; ctx.fillRect(0, 0, 256, 80);
    ctx.strokeStyle = fg; ctx.lineWidth = 4; ctx.strokeRect(5, 5, 246, 70);
    ctx.fillStyle = fg; ctx.font = 'bold 38px monospace'; ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
    ctx.fillText(text, 128, 42);
    const t = new T.CanvasTexture(c); t.colorSpace = T.SRGBColorSpace;
    return t;
  }

  // PBR Material Builder: glossy automotive clearcoat paint, mirror chrome, Fresnel glass, matte rubber/leather!
  function part(parent, geo, color, opts = {}) {
    // Rounded painted panels, trim and cushions. Retain original extents and UVs.
    if(geo.type==='BoxGeometry' && !opts.transparent){
      const {width:w,height:h,depth:d}=geo.parameters;
      const radius=Math.min(.075,w*.32,h*.32,d*.32);
      if(radius>.009){
        geo.dispose();
        geo=new T.BoxGeometry(w,h,d,6,6,6);
        const {position,normal}=geo.attributes;
        const bounds=new T.Vector3(w/2-radius,h/2-radius,d/2-radius);
        const min=bounds.clone().negate();
        for(let i=0;i<position.count;i++){
          const p=new T.Vector3().fromBufferAttribute(position,i);
          const core=p.clone().clamp(min,bounds);
          const n=p.sub(core).normalize();
          core.addScaledVector(n,radius);
          position.setXYZ(i,core.x,core.y,core.z);
          normal.setXYZ(i,n.x,n.y,n.z);
        }
      }
    }
    let mat = opts.material;
    if (!mat) {
      const finish = opts.finish || (opts.painted ? 'carPaint' : opts.chrome ? 'chrome' : opts.rubber ? 'rubber' : opts.leather ? 'leather' : 'standard');
      const map = opts.map || (opts.textured ? makePainterlyTex(color, opts.grain ?? 0.08) : null);
      if (hasPhys && finish === 'carPaint') {
        mat = new T.MeshPhysicalMaterial({
          color, map,
          metalness: opts.metalness ?? 0.34,
          roughness: opts.roughness ?? 0.14,
          clearcoat: 1.0,
          clearcoatRoughness: 0.04,
          reflectivity: 1.0,
          envMapIntensity: 1.55,
          emissive: opts.emissive ?? 0x000000,
          emissiveIntensity: opts.emissiveIntensity ?? 0,
          side: opts.side ?? T.DoubleSide
        });
      } else if (hasStd && finish === 'chrome') {
        mat = new T.MeshStandardMaterial({
          color, metalness: 0.94, roughness: 0.10, envMapIntensity: 1.75, side: opts.side ?? T.DoubleSide
        });
      } else if (hasStd && finish === 'rubber') {
        mat = new T.MeshStandardMaterial({
          color, metalness: 0.04, roughness: 0.90, envMapIntensity: 0.25, side: opts.side ?? T.DoubleSide
        });
      } else if (hasStd && finish === 'leather') {
        mat = new T.MeshStandardMaterial({
          color, map, metalness: 0.05, roughness: 0.56, envMapIntensity: 0.45, side: opts.side ?? T.DoubleSide
        });
      } else if (hasStd) {
        mat = new T.MeshStandardMaterial({
          color, map,
          metalness: opts.metalness ?? 0.14,
          roughness: opts.roughness ?? 0.50,
          envMapIntensity: opts.envMapIntensity ?? 0.65,
          transparent: !!opts.transparent,
          opacity: opts.opacity ?? 1,
          emissive: opts.emissive ?? 0x000000,
          emissiveIntensity: opts.emissiveIntensity ?? 1,
          side: opts.side ?? T.DoubleSide,
          depthWrite: opts.depthWrite ?? !opts.transparent
        });
      } else {
        mat = new T.MeshPhongMaterial({ color, map, shininess: 35, side: opts.side ?? T.DoubleSide });
      }
    }
    const m = new T.Mesh(geo, mat);
    m.castShadow = opts.castShadow ?? !opts.transparent;
    m.receiveShadow = opts.receiveShadow ?? true;
    if (opts.ink !== false && !opts.transparent) {
      m.add(new T.LineSegments(new T.EdgesGeometry(geo, opts.inkAngle ?? 32), inkMat));
    }
    if (opts.pos) m.position.set(...opts.pos);
    if (opts.rot) m.rotation.set(...opts.rot);
    if (opts.scale) m.scale.set(...opts.scale);
    parent.add(m);
    return m;
  }

  // Visible spinning tire + metallic alloy rim + brake rotor + spokes/lugs (PBR rubber + chrome!)
  function buildWheel(radius, width, spoked = false) {
    const spin = new T.Group();
    const tyreGeo = new T.CylinderGeometry(radius, radius, width, 28);
    tyreGeo.rotateZ(Math.PI / 2);
    part(spin, tyreGeo, 0x222026, { rubber: true, inkAngle: 40 });
    // Sculpted rounded tire shoulder bevel
    const torusGeo = new T.TorusGeometry(radius * 0.85, width * 0.42, 8, 24);
    torusGeo.rotateY(Math.PI / 2);
    part(spin, torusGeo, 0x1c1a20, { rubber: true, ink: false });

    for (let i = 0; i < 12; i++) {
      const a = (i / 12) * Math.PI * 2;
      const rib = new T.Mesh(new T.BoxGeometry(width * 0.94, 0.018, 0.032),
        new T.MeshStandardMaterial({ color: 0x141218, roughness: 0.92, metalness: 0.05 }));
      rib.position.set(0, Math.cos(a) * radius, Math.sin(a) * radius);
      rib.rotation.x = -a;
      spin.add(rib);
    }

    const rimGeo = new T.CylinderGeometry(radius * 0.64, radius * 0.64, width + 0.016, 20);
    rimGeo.rotateZ(Math.PI / 2);
    part(spin, rimGeo, 0xd8d4cc, { chrome: true });

    const hubGeo = new T.CylinderGeometry(radius * 0.2, radius * 0.2, width + 0.038, 12);
    hubGeo.rotateZ(Math.PI / 2);
    part(spin, hubGeo, 0x4b4850, { chrome: true });

    const count = spoked ? 10 : 5;
    for (let i = 0; i < count; i++) {
      const a = (i / count) * Math.PI * 2;
      const sp = new T.Mesh(
        new T.BoxGeometry(width + 0.026, spoked ? 0.014 : 0.038, radius * 1.15),
        new T.MeshStandardMaterial({ color: i === 0 ? 0xf2e4c2 : 0x8e8a86, metalness: 0.88, roughness: 0.18 })
      );
      sp.rotation.x = a;
      spin.add(sp);
    }
    return spin;
  }

  function buildCar(spec) {
    const root = new T.Group();
    root.name = 'vehicle_' + spec.id;
    const chassis = new T.Group(); // suspension-isolated body
    root.add(chassis);

    const style = spec.style || 'mpv'; // 'mpv' | 'sedan' | 'suv' | 'taxi' | 'angkot'
    const bodyCol = spec.color || (style === 'taxi' ? 0xc28624 : style === 'angkot' ? 0x1e5c52 : 0x16444d);
    const lowerCol = spec.trimColor || 0x1d242a;
    const trimCol = 0x1c1921;
    const ivory = 0xd6c39a;
    const chrome = 0xd1cac0;
    const glassMat = hasPhys ? new T.MeshPhysicalMaterial({
      color: 0x0a161d,
      transparent: true,
      opacity: 0.24,
      roughness: 0.03,
      metalness: 0.12,
      clearcoat: 1.0,
      clearcoatRoughness: 0.03,
      reflectivity: 1.0,
      envMapIntensity: 1.55,
      side: T.DoubleSide,
      depthWrite: false
    }) : new T.MeshPhongMaterial({
      color: 0x14262e, transparent: true, opacity: 0.26, shininess: 95, side: T.DoubleSide, depthWrite: false
    });

    const W = style === 'suv' ? 1.88 : 1.78;
    const L = style === 'sedan' || style === 'taxi' ? 4.46 : 4.38;
    const H = style === 'sedan' || style === 'taxi' ? 1.54 : 1.80;
    const R = spec.wheelRadius ?? 0.36;
    const frontZ = -1.36, rearZ = 1.36;
    const beltY = 0.94, floorY = 0.38;

    // Grounded underbody + tire-contact occlusion shadow hugging the road directly beneath chassis
    const carAoC = document.createElement('canvas'); carAoC.width = 128; carAoC.height = 256;
    const carAoCtx = carAoC.getContext('2d');
    const carAoG = carAoCtx.createRadialGradient(64, 128, 18, 64, 128, 64);
    carAoG.addColorStop(0, 'rgba(6,5,10,0.86)');
    carAoG.addColorStop(0.72, 'rgba(6,5,10,0.58)');
    carAoG.addColorStop(1, 'rgba(6,5,10,0)');
    carAoCtx.save(); carAoCtx.scale(1, 2); carAoCtx.fillStyle = carAoG; carAoCtx.fillRect(0, 0, 128, 128); carAoCtx.restore();
    const carShadowPad = new T.Mesh(
      new T.PlaneGeometry(W * 1.24, L * 1.12),
      new T.MeshBasicMaterial({ map: new T.CanvasTexture(carAoC), transparent: true, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -2 })
    );
    carShadowPad.rotation.x = -Math.PI / 2;
    carShadowPad.position.set(0, 0.025, 0);
    root.add(carShadowPad);

    // Underbody floor pan + warm cabin dome light so passengers & seats read clearly from outside!
    part(chassis, new T.BoxGeometry(W * 0.92, 0.14, L * 0.88), trimCol, { rubber: true, pos: [0, floorY, 0] });
    const cabinDome = new T.PointLight(0xffdca0, 2.2, 3.6, 1.3);
    cabinDome.position.set(0, H - 0.16, -0.05);
    chassis.add(cabinDome);

    // Sculpted beveled front hood & curved fenders (-Z is forward!)
    const hoodShape = new T.Shape();
    hoodShape.moveTo(-L / 2 + 0.04, 0.44);
    hoodShape.lineTo(-L / 2 + 0.02, 0.78);
    hoodShape.quadraticCurveTo(-L / 2 + 0.12, 0.90, -L / 2 + 0.34, 0.92);
    hoodShape.lineTo(-0.84, 0.98);
    hoodShape.lineTo(-0.84, 0.44);
    hoodShape.closePath();
    const hoodGeo = new T.ExtrudeGeometry(hoodShape, { depth: W * 0.90, bevelEnabled: true, bevelThickness: 0.06, bevelSize: 0.05, bevelSegments: 3 });
    hoodGeo.translate(0, 0, -W * 0.45);
    hoodGeo.rotateY(-Math.PI / 2);
    part(chassis, hoodGeo, bodyCol, { textured: true, painted: true, inkAngle: 36 });

    // Sculpted contoured rear quarter & beveled tailgate
    const rearLen = style === 'sedan' || style === 'taxi' ? 1.24 : 1.12;
    const rearShape = new T.Shape();
    rearShape.moveTo(L / 2 - rearLen, 0.44);
    rearShape.lineTo(L / 2 - rearLen, 0.96);
    rearShape.lineTo(L / 2 - 0.14, 0.94);
    rearShape.quadraticCurveTo(L / 2, 0.88, L / 2 - 0.02, 0.46);
    rearShape.closePath();
    const rearGeo = new T.ExtrudeGeometry(rearShape, { depth: W * 0.90, bevelEnabled: true, bevelThickness: 0.06, bevelSize: 0.05, bevelSegments: 3 });
    rearGeo.translate(0, 0, -W * 0.45);
    rearGeo.rotateY(-Math.PI / 2);
    part(chassis, rearGeo, bodyCol, { textured: true, painted: true, inkAngle: 36 });

    // Two-tone ivory & mirror chrome Bank Style side trim belt
    for (const s of [-1, 1]) {
      part(chassis, new T.BoxGeometry(0.032, 0.085, 1.26), ivory, { painted: true, pos: [s * (W / 2 + 0.008), 0.77, -L / 2 + 0.66] });
      part(chassis, new T.BoxGeometry(0.032, 0.085, 1.06), ivory, { painted: true, pos: [s * (W / 2 + 0.008), 0.77, L / 2 - 0.56] });
      part(chassis, new T.BoxGeometry(0.026, 0.026, L * 0.92), chrome, { chrome: true, pos: [s * (W / 2 + 0.018), 0.825, 0] });
    }
    // Lower side sills + chrome rocker + rounded wheel-arch flares
    for (const s of [-1, 1]) {
      part(chassis, new T.BoxGeometry(0.16, 0.16, 2.08), lowerCol, { rubber: true, pos: [s * (W / 2 - 0.06), 0.43, 0] });
      part(chassis, new T.BoxGeometry(0.04, 0.045, 1.98), chrome, { chrome: true, pos: [s * (W / 2 + 0.018), 0.45, 0] });
      for (const wz of [frontZ, rearZ]) {
        const arch = new T.TorusGeometry(R + 0.08, 0.058, 9, 18, Math.PI);
        arch.rotateY(Math.PI / 2);
        part(chassis, arch, lowerCol, { painted: true, inkAngle: 40, pos: [s * (W / 2 - 0.005), R + 0.02, wz] });
      }
    }

    // Sculpted beveled Roof & Pillars
    const cabinZ0 = -0.86, cabinZ1 = style === 'sedan' || style === 'taxi' ? 1.26 : 1.88;
    const cabinLen = cabinZ1 - cabinZ0, cabinMid = (cabinZ0 + cabinZ1) / 2;
    const roofShape = new T.Shape();
    roofShape.moveTo(cabinZ0, H - 0.04);
    roofShape.quadraticCurveTo(cabinZ0 + 0.14, H + 0.06, cabinZ0 + 0.35, H + 0.07);
    roofShape.lineTo(cabinZ1 - 0.25, H + 0.07);
    roofShape.quadraticCurveTo(cabinZ1 - 0.04, H + 0.05, cabinZ1, H - 0.04);
    roofShape.closePath();
    const roofGeo = new T.ExtrudeGeometry(roofShape, { depth: W * 0.78, bevelEnabled: true, bevelThickness: 0.05, bevelSize: 0.04, bevelSegments: 3 });
    roofGeo.translate(0, 0, -W * 0.39);
    roofGeo.rotateY(-Math.PI / 2);
    part(chassis, roofGeo, style === 'angkot' ? ivory : bodyCol, { textured: true, painted: true, inkAngle: 38 });
    part(chassis, new T.BoxGeometry(W * 0.72, 0.032, cabinLen * 0.88), ivory, { painted: true, pos: [0, H + 0.095, cabinMid] });
    if (style === 'suv' || style === 'mpv') {
      for (const s of [-1, 1]) {
        part(chassis, new T.CylinderGeometry(0.022, 0.022, cabinLen * 0.76, 8), chrome, { chrome: true, pos: [s * (W * 0.33), H + 0.13, cabinMid], rot: [Math.PI / 2, 0, 0] });
      }
    }
    if (style === 'taxi') {
      part(chassis, new T.BoxGeometry(0.56, 0.18, 0.22), 0xffdd78, { pos: [0, H + 0.18, -0.1], emissive: 0xffb830, emissiveIntensity: 0.85 });
    }

    // A, B, C pillars
    for (const s of [-1, 1]) {
      // A-pillar slanted
      part(chassis, new T.BoxGeometry(0.08, H - beltY + 0.12, 0.09), bodyCol, {
        pos: [s * (W * 0.43), (H + beltY) / 2, cabinZ0 - 0.16],
        rot: [0.38, 0, s * 0.13]
      });
      // B-pillar
      part(chassis, new T.BoxGeometry(0.08, H - beltY, 0.1), trimCol, {
        pos: [s * (W * 0.44), (H + beltY) / 2, 0.18],
        rot: [0, 0, s * 0.11]
      });
      // C-pillar
      part(chassis, new T.BoxGeometry(0.09, H - beltY + 0.06, 0.14), bodyCol, {
        pos: [s * (W * 0.43), (H + beltY) / 2, cabinZ1],
        rot: [-0.22, 0, s * 0.12]
      });
      // Rear side window glass (for MPV/SUV)
      if (cabinZ1 > 1.4) {
        part(chassis, new T.PlaneGeometry(cabinZ1 - 1.1, H - beltY - 0.12), 0x5a7f8a, {
          material: glassMat,
          pos: [s * (W * 0.445), (H + beltY) / 2, (1.1 + cabinZ1) / 2],
          rot: [0, Math.PI / 2, 0]
        });
      }
    }

    // Windshield & Rear Window (semi-transparent with diagonal glint)
    const windH = Math.hypot(H - beltY, 0.42);
    const windMesh = part(chassis, new T.PlaneGeometry(W * 0.84, windH), 0x5a7f8a, {
      material: glassMat,
      pos: [0, (H + beltY) / 2, cabinZ0 - 0.18],
      rot: [Math.atan2(0.42, H - beltY), Math.PI, 0]
    });
    // Rear window
    part(chassis, new T.PlaneGeometry(W * 0.82, H - beltY - 0.08), 0x5a7f8a, {
      material: glassMat,
      pos: [0, (H + beltY) / 2, cabinZ1 + 0.04],
      rot: [-0.22, 0, 0]
    });

    // Animated Windshield Wipers
    const wipers = [];
    for (const s of [-1, 1]) {
      const wp = new T.Group();
      wp.position.set(s * 0.28 + 0.12, beltY + 0.03, cabinZ0 - 0.36);
      wp.rotation.x = Math.atan2(0.42, H - beltY);
      part(wp, new T.BoxGeometry(0.025, 0.44, 0.02), 0x19171e, { pos: [0, 0.22, -0.02] });
      chassis.add(wp);
      wipers.push(wp);
    }

    // Interior Dashboard, RHD Steering Wheel (Indonesian Right-Hand Drive: x > 0 when facing -Z!), Seats
    part(chassis, new T.BoxGeometry(W * 0.84, 0.34, 0.48), 0x3b2c2a, { pos: [0, beltY - 0.14, cabinZ0 + 0.14] });
    const steerWheel = new T.Group();
    steerWheel.position.set(0.39, beltY - 0.02, cabinZ0 + 0.46);
    steerWheel.rotation.x = -0.35;
    part(steerWheel, new T.TorusGeometry(0.17, 0.022, 8, 20), 0x1e1b22);
    part(steerWheel, new T.BoxGeometry(0.32, 0.03, 0.02), 0x3a363f);
    chassis.add(steerWheel);

    // Front & Rear Seats visible through glass
    const seatCoords = [
      { key: 'driverSeat', x: 0.39, z: -0.14 },
      { key: 'passengerSeat', x: -0.39, z: -0.14 },
      { key: 'rearRightSeat', x: 0.39, z: 0.78 },
      { key: 'rearLeftSeat', x: -0.39, z: 0.78 }
    ];
    for (const sc of seatCoords) {
      part(chassis, new T.BoxGeometry(0.48, 0.14, 0.48), 0x6b4536, { pos: [sc.x, floorY + 0.28, sc.z] });
      part(chassis, new T.BoxGeometry(0.46, 0.58, 0.12), 0x6b4536, { pos: [sc.x, floorY + 0.62, sc.z + 0.22], rot: [-0.15, 0, 0] });
      part(chassis, new T.BoxGeometry(0.22, 0.18, 0.09), 0x56382c, { pos: [sc.x, floorY + 0.98, sc.z + 0.25] });
    }

    // Articulated Hinged Doors (pivoted at real front hinge edge!)
    const doors = {};
    function makeDoor(key, side, hingeZ, len) {
      const pivot = new T.Group();
      pivot.position.set(side * (W / 2 - 0.03), beltY - 0.24, hingeZ);
      // Lower painted panel + Bank Style ivory accent stripe
      part(pivot, new T.BoxGeometry(0.09, 0.52, len), bodyCol, { textured: true, painted: true, pos: [0, 0, len / 2] });
      part(pivot, new T.BoxGeometry(0.025, 0.09, len - 0.04), ivory, { painted: true, pos: [side * 0.046, 0.08, len / 2] });
      // Interior trim card
      part(pivot, new T.BoxGeometry(0.03, 0.44, len - 0.08), 0x6b4b3d, { painted: true, pos: [-side * 0.055, 0, len / 2] });
      // Window frame + transparent pane
      part(pivot, new T.PlaneGeometry(len - 0.12, H - beltY - 0.1), 0x6c96a2, {
        material: glassMat,
        pos: [-side * 0.02, (H - beltY) / 2 + 0.24, len / 2],
        rot: [0, Math.PI / 2, 0]
      });
      // Exterior chrome handle
      part(pivot, new T.BoxGeometry(0.05, 0.045, 0.17), chrome, { pos: [side * 0.065, 0.14, len * 0.78] });
      // Side mirror on front doors
      if (key === 'fl' || key === 'fr') {
        part(pivot, new T.BoxGeometry(0.2, 0.12, 0.1), bodyCol, { painted: true, pos: [side * 0.14, 0.3, 0.18] });
      }
      chassis.add(pivot);
      doors[key] = { pivot, side, len };
    }
    makeDoor('fr', 1, -0.82, 0.98);  // Driver door (right side in Indonesia)
    makeDoor('fl', -1, -0.82, 0.98); // Front passenger door (left side)
    makeDoor('rr', 1, 0.2, 0.92);
    makeDoor('rl', -1, 0.2, 0.92);

    // Front grille, chrome bumper, readable Indonesian license plates, headlights, turn signals
    const noseZ = -L / 2;
    part(chassis, new T.BoxGeometry(W * 0.52, 0.26, 0.08), 0x1b1920, { pos: [0, 0.66, noseZ - 0.02] });
    for (let i = 0; i < 4; i++) {
      part(chassis, new T.BoxGeometry(W * 0.48, 0.022, 0.04), chrome, { pos: [0, 0.58 + i * 0.055, noseZ - 0.05] });
    }
    part(chassis, new T.BoxGeometry(W + 0.08, 0.15, 0.18), chrome, { chrome: true, pos: [0, 0.44, noseZ - 0.04] });
    part(chassis, new T.BoxGeometry(W + 0.08, 0.15, 0.18), chrome, { chrome: true, pos: [0, 0.46, L / 2 + 0.04] });
    const plateTex = makePlateTex(spec.plate || 'B 1974 NC');
    part(chassis, new T.PlaneGeometry(0.46, 0.14), 0xffffff, { map: plateTex, ink: false, pos: [0, 0.44, noseZ - 0.125], rot: [0, Math.PI, 0] });
    part(chassis, new T.PlaneGeometry(0.46, 0.14), 0xffffff, { map: plateTex, ink: false, pos: [0, 0.62, L / 2 + 0.04] });

    const headMats = [], tailMats = [], brakeMats = [], sigLeftMats = [], sigRightMats = [];
    const headSpots = [];
    const headCones = [];

    for (const s of [-1, 1]) {
      // Sculpted chrome headlight housing + recessed dual reflector lenses (no flat white boxes!)
      part(chassis, new T.BoxGeometry(0.36, 0.19, 0.06), chrome, { chrome: true, pos: [s * (W * 0.34), 0.72, noseZ - 0.01] });
      part(chassis, new T.BoxGeometry(0.32, 0.15, 0.05), 0x1a1e24, { chrome: true, pos: [s * (W * 0.34), 0.72, noseZ - 0.024] });
      const hm = new T.MeshPhongMaterial({ color: 0xfff3d4, emissive: 0xffe4a0, emissiveIntensity: 1.25 });
      headMats.push(hm);
      const lensGeo = new T.CylinderGeometry(0.056, 0.056, 0.03, 14); lensGeo.rotateX(Math.PI / 2);
      part(chassis, lensGeo, 0xfff3d4, { material: hm, ink: false, pos: [s * (W * 0.31), 0.72, noseZ - 0.044] });
      const lensGeo2 = new T.CylinderGeometry(0.044, 0.044, 0.03, 14); lensGeo2.rotateX(Math.PI / 2);
      part(chassis, lensGeo2, 0xfff3d4, { material: hm, ink: false, pos: [s * (W * 0.385), 0.72, noseZ - 0.044] });

      // Real Shadow-Casting SpotLight illuminating road surface & casting dynamic shadows!
      const spot = new T.SpotLight(0xffe6b3, 0, 34, Math.PI * 0.26, 0.62, 1.3);
      spot.position.set(s * (W * 0.34), 0.72, noseZ - 0.08);
      spot.target.position.set(s * (W * 0.42), -0.35, noseZ - 15);
      if (s === 1) {
        spot.castShadow = true;
        spot.shadow.mapSize.set(1024, 1024);
        spot.shadow.bias = -0.0005;
        spot.shadow.normalBias = 0.025;
      }
      chassis.add(spot);
      chassis.add(spot.target);
      headSpots.push(spot);

      // Soft translucent headlight beam cone for misty night horror
      const coneGeo = new T.ConeGeometry(1.5, 9.5, 16, 1, true);
      coneGeo.translate(0, -4.75, 0);
      coneGeo.rotateX(Math.PI / 2);
      const coneMat = new T.MeshBasicMaterial({
        color: 0xffebb8, transparent: true, opacity: 0.06,
        depthWrite: false, side: T.DoubleSide, blending: T.AdditiveBlending
      });
      const cone = new T.Mesh(coneGeo, coneMat);
      cone.position.set(s * (W * 0.34), 0.72, noseZ - 0.06);
      cone.rotation.x = -0.06;
      chassis.add(cone);
      headCones.push(cone);

      // Taillight & Brake light
      const tm = new T.MeshPhongMaterial({ color: 0x8a1c1c, emissive: 0xc92420, emissiveIntensity: 0.7 });
      tailMats.push(tm);
      part(chassis, new T.BoxGeometry(0.28, 0.16, 0.07), 0x8a1c1c, { material: tm, pos: [s * (W * 0.34), 0.76, L / 2 + 0.02] });

      const bm = new T.MeshPhongMaterial({ color: 0x9c1818, emissive: 0xff2218, emissiveIntensity: 0.15 });
      brakeMats.push(bm);
      part(chassis, new T.BoxGeometry(0.22, 0.11, 0.08), 0x9c1818, { material: bm, pos: [s * (W * 0.24), 0.76, L / 2 + 0.03] });

      // Front & rear amber turn signal (left = s:-1, right = s:+1)
      const sm = new T.MeshPhongMaterial({ color: 0x8a5812, emissive: 0xffa61a, emissiveIntensity: 0 });
      (s < 0 ? sigLeftMats : sigRightMats).push(sm);
      part(chassis, new T.BoxGeometry(0.11, 0.12, 0.08), 0x8a5812, { material: sm, pos: [s * (W * 0.44), 0.71, noseZ - 0.01] });
      part(chassis, new T.BoxGeometry(0.11, 0.12, 0.08), 0x8a5812, { material: sm, pos: [s * (W * 0.44), 0.76, L / 2 + 0.02] });
    }
    // Red brake light spill behind car
    const brakeGlow = new T.PointLight(0xff2a1c, 0, 5.5, 2);
    brakeGlow.position.set(0, 0.72, L / 2 + 0.35);
    chassis.add(brakeGlow);

    // 4 Articulated Wheels (front wheels inside steering knuckles!)
    const wheels = [];
    const steerKnuckles = [];
    for (const [wz, front] of [[frontZ, true], [rearZ, false]]) {
      for (const s of [-1, 1]) {
        const knuckle = new T.Group();
        knuckle.position.set(s * (W / 2 - 0.05), R, wz);
        const wMesh = buildWheel(R, 0.24, false);
        knuckle.add(wMesh);
        root.add(knuckle);
        wheels.push(wMesh);
        if (front) steerKnuckles.push(knuckle);
      }
    }

    // Deep grounded underbody shadow + 4 tight tire-contact AO pads so the car feels genuinely heavy on asphalt!
    const shCanvas = document.createElement('canvas');
    shCanvas.width = shCanvas.height = 128;
    const sctx = shCanvas.getContext('2d');
    const sg = sctx.createRadialGradient(64, 64, 18, 64, 64, 62);
    sg.addColorStop(0, 'rgba(5,4,8,0.92)');
    sg.addColorStop(0.65, 'rgba(5,4,8,0.68)');
    sg.addColorStop(1, 'rgba(5,4,8,0)');
    sctx.fillStyle = sg; sctx.fillRect(0, 0, 128, 128);
    const shTex = new T.CanvasTexture(shCanvas);
    const shMat = new T.MeshBasicMaterial({ map: shTex, transparent: true, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -1 });
    const shadow = new T.Mesh(new T.PlaneGeometry(W * 1.38, L * 1.14), shMat);
    shadow.rotation.x = -Math.PI / 2;
    shadow.position.y = 0.018;
    root.add(shadow);
    for (const wz of [frontZ, rearZ]) {
      for (const s of [-1, 1]) {
        const pad = new T.Mesh(new T.PlaneGeometry(0.46, 0.88), shMat);
        pad.rotation.x = -Math.PI / 2;
        pad.position.set(s * (W / 2 - 0.05), 0.022, wz);
        root.add(pad);
      }
    }

    scene.add(root);

    // Local anchors in chassis space
    const anchors = {
      driverSeat: new T.Vector3(0.39, floorY + 0.36, -0.14),
      passengerSeat: new T.Vector3(-0.39, floorY + 0.36, -0.14),
      rearRightSeat: new T.Vector3(0.39, floorY + 0.36, 0.78),
      rearLeftSeat: new T.Vector3(-0.39, floorY + 0.36, 0.78),
      steeringWheelL: new T.Vector3(0.24, beltY + 0.02, cabinZ0 + 0.46),
      steeringWheelR: new T.Vector3(0.54, beltY + 0.02, cabinZ0 + 0.46),
      doorHandleFR: new T.Vector3(W / 2 + 0.08, beltY - 0.1, -0.05),
      doorHandleFL: new T.Vector3(-W / 2 - 0.08, beltY - 0.1, -0.05),
      cabinEye: new T.Vector3(0, 1.32, 0.25)
    };

    return {
      root, chassis, wheels, steerKnuckles, doors, wipers, steerWheel, anchors,
      dimensions: { width: W, length: L, height: H, wheelRadius: R },
      apply(k, t) {
        root.position.set(k.x, k.y, k.z);
        root.rotation.set(k.pitch, k.yaw, 0, 'YXZ');
        chassis.position.y = k.heave;
        chassis.rotation.set(k.divePitch, 0, k.roll);
        for (const kn of steerKnuckles) kn.rotation.y = k.steerAngle;
        // Forward is -Z, rolling forward rotates around -X
        for (const w of wheels) w.rotation.x = -k.wheelAngle;
        steerWheel.rotation.z = -k.steerAngle * 3.8;

        // Articulated hinged doors
        for (const [dk, obj] of Object.entries(doors)) {
          const open = Math.max(0, Math.min(1, k.doors[dk] || 0));
          obj.pivot.rotation.y = obj.side * open * 1.15;
        }
        // Wipers
        const wFreq = k.wiper === 2 ? 6.2 : k.wiper === 1 ? 3.2 : 0;
        const wSweep = wFreq ? 0.5 + 0.5 * Math.sin(t * wFreq) : 0;
        for (const wp of wipers) wp.rotation.z = 1.28 - 1.72 * wSweep;

        // Lights
        const flick = k.headlights === 'flicker' ? (Math.sin(t * 23) + Math.sin(t * 9) > -0.2 ? 1 : 0.08) : 1;
        const headInt = (k.headlights === 'high' ? 3.2 : k.headlights === 'low' || k.headlights === 'flicker' ? 2.1 : 0) * flick;
        for (const hm of headMats) hm.emissiveIntensity = headInt > 0 ? 1.8 : 0.05;
        for (const sp of headSpots) {
          // Reduce near-field spill while parking, keep the lenses illuminated.
          const parkFactor=.24+.76*Math.min(1,Math.abs(k.speed)/6);
          sp.intensity=headInt*(k.headlights==='low'?.86*parkFactor:1.55);
          sp.target.position.x = sp.position.x + Math.sin(k.steerAngle) * 7;
        }
        for (const cn of headCones) {
          cn.visible = headInt > 0.1;
          cn.material.opacity = k.headlights === 'high' ? 0.085 : 0.055;
        }
        for (const tm of tailMats) tm.emissiveIntensity = headInt > 0 ? 0.9 : 0.25;
        for (const bm of brakeMats) bm.emissiveIntensity = k.brake ? 2.4 : 0.15;
        brakeGlow.intensity = k.brake ? 2.2 : 0.2;

        const blink = Math.floor(t * 3.0) % 2 === 0;
        const sigL = blink && (k.signal === 'left' || k.signal === 'hazard');
        const sigR = blink && (k.signal === 'right' || k.signal === 'hazard');
        for (const m of sigLeftMats) m.emissiveIntensity = sigL ? 2.6 : 0;
        for (const m of sigRightMats) m.emissiveIntensity = sigR ? 2.6 : 0;
      }
    };
  }

  function buildMotorcycle(spec) {
    const root = new T.Group();
    root.name = 'vehicle_' + spec.id;
    const bankGroup = new T.Group(); // leans into turns + suspension heave
    root.add(bankGroup);

    const style = spec.style || 'bebek'; // 'bebek' | 'matic' | 'klasik' | 'trail'
    const bodyCol = spec.color || (style === 'klasik' ? 0xa63a2e : style === 'trail' ? 0x457d56 : 0x2f687a);
    const dark = 0x232028, chrome = 0xd0c9bf, saddleCol = 0x4f362c, ivory = 0xefe0ba;
    const R = spec.wheelRadius ?? 0.32;
    const frontZ = -0.71, rearZ = 0.67;
    const seatY = style === 'trail' ? 0.86 : style === 'matic' ? 0.78 : 0.80;
    const barY = style === 'trail' ? 1.12 : 1.05;

    // Grounded tire-contact shadow strip beneath motorcycle wheels
    const motoAoC = document.createElement('canvas'); motoAoC.width = 64; motoAoC.height = 192;
    const motoAoCtx = motoAoC.getContext('2d');
    const motoAoG = motoAoCtx.createRadialGradient(32, 96, 6, 32, 96, 32);
    motoAoG.addColorStop(0, 'rgba(6,5,10,0.82)');
    motoAoG.addColorStop(1, 'rgba(6,5,10,0)');
    motoAoCtx.save(); motoAoCtx.scale(1, 3); motoAoCtx.fillStyle = motoAoG; motoAoCtx.fillRect(0, 0, 64, 64); motoAoCtx.restore();
    const motoShadowPad = new T.Mesh(
      new T.PlaneGeometry(0.72, 2.15),
      new T.MeshBasicMaterial({ map: new T.CanvasTexture(motoAoC), transparent: true, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -2 })
    );
    motoShadowPad.rotation.x = -Math.PI / 2;
    motoShadowPad.position.set(0, 0.022, 0);
    root.add(motoShadowPad);

    // Tubular frame + metallic engine block + mirror-chrome fins & exhaust
    part(bankGroup, new T.BoxGeometry(0.24, 0.24, 0.42), 0x5c5f68, { chrome: true, pos: [0, 0.42, 0.04] });
    for (let i = 0; i < 4; i++) {
      part(bankGroup, new T.BoxGeometry(0.29, 0.018, 0.28), chrome, { chrome: true, pos: [0, 0.34 + i * 0.048, 0.04] });
    }
    part(bankGroup, new T.CylinderGeometry(0.022, 0.022, 0.92, 8), dark, { rubber: true, pos: [0, 0.62, -0.04], rot: [1.18, 0, 0] });
    part(bankGroup, new T.CylinderGeometry(0.042, 0.056, 0.92, 12), chrome, {
      chrome: true, pos: [0.18, 0.36, 0.56], rot: [Math.PI / 2 - 0.14, 0, 0]
    });
    // Sculpted curved rear fairing & contoured leather saddle
    part(bankGroup, new T.SphereGeometry(0.22, 16, 12), bodyCol, {
      textured: true, painted: true, inkAngle: 42, pos: [0, seatY - 0.16, 0.32], scale: [0.78, 0.62, 1.9]
    });
    part(bankGroup, new T.SphereGeometry(0.2, 14, 10), saddleCol, {
      leather: true, inkAngle: 42, pos: [0, seatY - 0.02, 0.24], scale: [0.78, 0.42, 1.85]
    });
    // Rear mudguard arc
    const rearArc = new T.TorusGeometry(R + 0.04, 0.045, 8, 16, Math.PI * 0.82);
    rearArc.rotateY(Math.PI / 2);
    part(bankGroup, rearArc, bodyCol, { painted: true, inkAngle: 42, pos: [0, R + 0.02, rearZ] });
    // Sculpted clearcoat teardrop tank (klasik/trail) or sleek leg-shield fairing (bebek/matic)
    if (style === 'matic' || style === 'bebek') {
      part(bankGroup, new T.BoxGeometry(0.38, 0.48, 0.14), bodyCol, { textured: true, painted: true, pos: [0, 0.62, -0.35], rot: [0.22, 0, 0] });
      part(bankGroup, new T.BoxGeometry(0.32, 0.18, 0.16), ivory, { painted: true, pos: [0, 0.72, -0.37], rot: [0.22, 0, 0] });
      part(bankGroup, new T.BoxGeometry(0.32, 0.055, 0.42), dark, { rubber: true, pos: [0, 0.3, -0.12] });
    } else {
      part(bankGroup, new T.SphereGeometry(0.24, 18, 12), bodyCol, {
        textured: true, painted: true, inkAngle: 42, pos: [0, seatY + 0.02, -0.22], scale: [0.78, 0.62, 1.25], rot: [-0.14, 0, 0]
      });
      part(bankGroup, new T.CylinderGeometry(0.038, 0.038, 0.032, 12), chrome, { chrome: true, pos: [0, seatY + 0.16, -0.22] });
    }
    // Footpegs
    for (const s of [-1, 1]) {
      part(bankGroup, new T.CylinderGeometry(0.018, 0.018, 0.18, 8), dark, { pos: [s * 0.24, 0.31, 0.06], rot: [0, 0, Math.PI / 2] });
      // Rear shock spring
      part(bankGroup, new T.CylinderGeometry(0.026, 0.026, 0.42, 8), chrome, { pos: [s * 0.14, 0.52, 0.58], rot: [-0.28, 0, 0] });
    }
    // Rear wheel
    const rearWheel = buildWheel(R, 0.13, true);
    rearWheel.position.set(0, R, rearZ);
    bankGroup.add(rearWheel);

    // Taillight & brake light
    const tailMat = new T.MeshPhongMaterial({ color: 0x8c1919, emissive: 0xd9241c, emissiveIntensity: 0.75 });
    part(bankGroup, new T.BoxGeometry(0.18, 0.11, 0.06), 0x8c1919, { material: tailMat, pos: [0, seatY - 0.12, 0.74] });
    const brakeGlow = new T.PointLight(0xff2a1c, 0, 4, 2);
    brakeGlow.position.set(0, seatY - 0.12, 0.92);
    bankGroup.add(brakeGlow);

    // Articulated Front Steering Fork + Handlebar + Headlight + Front Wheel
    const steerHead = new T.Group();
    steerHead.position.set(0, 0.84, -0.44);
    const steerPivot = new T.Group();
    steerHead.add(steerPivot);
    bankGroup.add(steerHead);

    // Telescopic forks from steering head to front axle
    const axleLocalY = R - 0.84;
    const axleLocalZ = frontZ - (-0.44);
    const forkLen = Math.hypot(axleLocalY, axleLocalZ);
    const forkPitch = Math.atan2(axleLocalZ, -axleLocalY);
    for (const s of [-1, 1]) {
      part(steerPivot, new T.CylinderGeometry(0.022, 0.022, forkLen, 10), chrome, {
        pos: [s * 0.11, axleLocalY / 2, axleLocalZ / 2],
        rot: [-forkPitch, 0, 0]
      });
    }
    // Front fender
    part(steerPivot, new T.BoxGeometry(0.16, 0.05, 0.44), bodyCol, { pos: [0, axleLocalY + R + 0.05, axleLocalZ] });
    // Front spinning wheel (child of steerPivot so it steers AND spins!)
    const frontWheel = buildWheel(R, 0.12, true);
    frontWheel.position.set(0, axleLocalY, axleLocalZ);
    steerPivot.add(frontWheel);

    // Handlebars + rubber grips + mirrors + speedometer cowl
    const hLocalY = barY - 0.84;
    part(steerPivot, new T.CylinderGeometry(0.017, 0.017, 0.74, 10), chrome, { pos: [0, hLocalY, 0.04], rot: [0, 0, Math.PI / 2] });
    for (const s of [-1, 1]) {
      part(steerPivot, new T.CylinderGeometry(0.025, 0.025, 0.15, 10), dark, { pos: [s * 0.34, hLocalY, 0.06], rot: [0, s * 0.16, Math.PI / 2] });
      // Mirror stalk + mirror head
      part(steerPivot, new T.CylinderGeometry(0.008, 0.008, 0.18, 6), dark, { pos: [s * 0.25, hLocalY + 0.09, 0.02], rot: [0, 0, -s * 0.35] });
      part(steerPivot, new T.BoxGeometry(0.11, 0.07, 0.03), chrome, { pos: [s * 0.3, hLocalY + 0.18, 0.02] });
    }
    // Headlight cowl + glowing lens + real SpotLight turning with handlebars!
    const headMat = new T.MeshPhongMaterial({ color: 0xfff2c9, emissive: 0xffe4a3, emissiveIntensity: 1.6 });
    part(steerPivot, new T.CylinderGeometry(0.11, 0.12, 0.14, 14), bodyCol, { pos: [0, hLocalY - 0.08, -0.09], rot: [Math.PI / 2, 0, 0] });
    part(steerPivot, new T.CylinderGeometry(0.095, 0.095, 0.03, 14), 0xfff2c9, { material: headMat, pos: [0, hLocalY - 0.08, -0.16], rot: [Math.PI / 2, 0, 0] });

    const headSpot = new T.SpotLight(0xffe6b3, 0, 28, Math.PI * 0.24, 0.58, 1.35);
    headSpot.position.set(0, hLocalY - 0.08, -0.2);
    headSpot.target.position.set(0, -1.1, -13);
    headSpot.castShadow = true;
    headSpot.shadow.mapSize.set(1024, 1024);
    headSpot.shadow.bias = -0.0005;
    headSpot.shadow.normalBias = 0.025;
    steerPivot.add(headSpot);
    steerPivot.add(headSpot.target);

    const coneGeo = new T.ConeGeometry(1.1, 7.5, 14, 1, true);
    coneGeo.translate(0, -3.75, 0);
    coneGeo.rotateX(Math.PI / 2);
    const headCone = new T.Mesh(coneGeo, new T.MeshBasicMaterial({
      color: 0xffebb8, transparent: true, opacity: 0.06,
      depthWrite: false, side: T.DoubleSide, blending: T.AdditiveBlending
    }));
    headCone.position.set(0, hLocalY - 0.08, -0.2);
    headCone.rotation.x = -0.07;
    steerPivot.add(headCone);

    // Contact shadow
    const shCanvas = document.createElement('canvas');
    shCanvas.width = shCanvas.height = 128;
    const sctx = shCanvas.getContext('2d');
    const sg = sctx.createRadialGradient(64, 64, 10, 64, 64, 60);
    sg.addColorStop(0, 'rgba(10,8,14,0.82)'); sg.addColorStop(1, 'rgba(10,8,14,0)');
    sctx.fillStyle = sg; sctx.fillRect(0, 0, 128, 128);
    const shadow = new T.Mesh(
      new T.PlaneGeometry(0.95, 2.1),
      new T.MeshBasicMaterial({ map: new T.CanvasTexture(shCanvas), transparent: true, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -1 })
    );
    shadow.rotation.x = -Math.PI / 2;
    shadow.position.y = 0.02;
    root.add(shadow);
    scene.add(root);

    // Dynamic anchors (grips are in steerPivot space so they move WITH handlebars!)
    const gripLocalL = new T.Vector3(-0.34, hLocalY, 0.06);
    const gripLocalR = new T.Vector3(0.34, hLocalY, 0.06);
    const anchors = {
      seatHip: new T.Vector3(0, seatY + 0.05, 0.025),
      pegL: new T.Vector3(-0.24, 0.31, 0.06),
      pegR: new T.Vector3(0.24, 0.31, 0.06),
      groundStopL: new T.Vector3(-0.34, 0.02, 0.08),
      groundStopR: new T.Vector3(0.34, 0.02, 0.08)
    };

    return {
      root, chassis: bankGroup, steerPivot, wheels: [frontWheel, rearWheel], anchors,
      dimensions: { width: 0.78, length: 2.05, height: barY + 0.2, wheelRadius: R, seatY },
      worldAnchor(name) {
        root.updateMatrixWorld(true);
        if (name === 'gripL') return gripLocalL.clone().applyMatrix4(steerPivot.matrixWorld);
        if (name === 'gripR') return gripLocalR.clone().applyMatrix4(steerPivot.matrixWorld);
        const v = anchors[name];
        return v ? v.clone().applyMatrix4(bankGroup.matrixWorld) : root.position.clone();
      },
      apply(k, t) {
        root.position.set(k.x, k.y, k.z);
        root.rotation.set(k.pitch, k.yaw, 0, 'YXZ');
        bankGroup.position.y = k.heave;
        bankGroup.rotation.set(k.divePitch, 0, k.roll);
        steerPivot.rotation.y = k.steerAngle;
        frontWheel.rotation.x = -k.wheelAngle;
        rearWheel.rotation.x = -k.wheelAngle;

        const flick = k.headlights === 'flicker' ? (Math.sin(t * 21) > -0.2 ? 1 : 0.08) : 1;
        const headInt = (k.headlights === 'high' ? 2.8 : k.headlights === 'low' || k.headlights === 'flicker' ? 1.9 : 0) * flick;
        headMat.emissiveIntensity = headInt > 0 ? 1.8 : 0.05;
        headSpot.intensity = headInt * 2.1;
        headCone.visible = headInt > 0.1;
        tailMat.emissiveIntensity = k.brake ? 2.5 : headInt > 0 ? 0.9 : 0.2;
        brakeGlow.intensity = k.brake ? 1.8 : 0.15;
      }
    };
  }

  for (const spec of (shot.vehicles || [])) {
    const isMoto = spec.type === 'motorcycle' || spec.kind === 'motorcycle';
    const rig = isMoto ? buildMotorcycle(spec) : buildCar(spec);
    if (!rig.worldAnchor) {
      rig.worldAnchor = name => {
        rig.root.updateMatrixWorld(true);
        const v = rig.anchors[name];
        return v ? v.clone().applyMatrix4(rig.chassis.matrixWorld) : rig.root.position.clone();
      };
    }
    rig.spec = spec;
    rig.state = null;
    const telemetry = [];
    window.vehicleTelemetry.set(spec.id, telemetry);
    window.vehicles.set(spec.id, rig);
    window.vehicleTracks.push(t => {
      const k = evalKin(spec, route, t);
      rig.state = k;
      rig.apply(k, t);
      const laneOffset = route ? Math.abs(k.x - route.center(k.z)) : 0;
      telemetry.push({
        t: +t.toFixed(4),
        x: +k.x.toFixed(4),
        y: +k.y.toFixed(4),
        z: +k.z.toFixed(4),
        yaw: +k.yaw.toFixed(4),
        speed: +k.speed.toFixed(4),
        distance: +k.distance.toFixed(4),
        wheelAngle: +k.wheelAngle.toFixed(4),
        wheelRadius: k.wheelRadius,
        steerAngle: +k.steerAngle.toFixed(4),
        roll: +k.roll.toFixed(4),
        stopFootDrop: +k.stopFootDrop.toFixed(3),
        laneOffset: +laneOffset.toFixed(4)
      });
    });
    // Initial pose at t=0
    const k0 = evalKin(spec, route, 0);
    rig.state = k0;
    rig.apply(k0, 0);
  }
}
