import {planTimeline} from './timeline.mjs';
// P4 Cinematic Shot Director Engine for Nocturne Production.
// Provides:
// - Full 17-type cinematic shot grammar (establishing, wide, medium, closeUp, extremeCloseUp,
//   overTheShoulder, pov, lowAngle, highAngle, tracking, dolly, pan, tilt, reveal, insert, reaction, rackFocus)
// - 3-5 second dynamic rhythm & creative multi-shot decomposition for unfolding actions
//   (e.g. "Dia berlari menuju rumah" -> behind-back wide -> side tracking -> low-angle feet -> panicked close-up -> POV -> door handle insert)
// - 2D Character Anti-Flatness Guard: prevents 360-degree camera orbits that make 2D illustrated planes look paper-thin!
// - Automated shot-grammar monotony & continuity audit.

export const SHOT_GRAMMAR = {
  establishing:    { dist: 9.5, elev: 0.24, fov: 56, aimY: 1.55, yawSweep: 0.14, distDelta: -0.7,  purpose: 'Memperkenalkan geografi, skala lokasi, dan atmosfer' },
  wide:            { dist: 5.8, elev: 0.12, fov: 58, aimY: 1.20, yawSweep: 0.10, distDelta: -0.4,  purpose: 'Menunjukkan tokoh, arah gerak, dan ruang ancaman' },
  medium:          { dist: 3.1, elev: 0.08, fov: 54, aimY: 1.24, yawSweep: 0.08, distDelta: -0.25, purpose: 'Menyeimbangkan bahasa tubuh, interaksi properti, dan ekspresi' },
  closeUp:         { dist: 1.65, elev: 0.04, fov: 46, aimY: 1.48, yawSweep: 0.05, distDelta: -0.16, purpose: 'Menangkap perubahan tatapan, alis, napas, dan emosi wajah' },
  extremeCloseUp:  { dist: 1.05, elev: 0.02, fov: 42, aimY: 1.50, yawSweep: 0.03, distDelta: -0.08, purpose: 'Menekankan ketegangan ekstrem pada mata atau detail kecil' },
  overTheShoulder: { dist: 2.35, elev: 0.07, fov: 50, aimY: 1.38, yawSweep: 0.06, distDelta: -0.18, purpose: 'Menghubungkan tokoh dengan objek/tujuan di depannya' },
  pov:             { dist: 0.9, elev: 0.02, fov: 62, aimY: 1.54, yawSweep: 0.04, distDelta: -0.55, purpose: 'Membawa penonton melihat langsung dari mata tokoh' },
  lowAngle:        { dist: 2.6, elev: -0.14, fov: 54, aimY: 1.05, yawSweep: 0.06, distDelta: -0.25, purpose: 'Membuat langkah, bangunan, atau ancaman terasa besar dan mengintimidasi' },
  highAngle:       { dist: 4.8, elev: 0.42, fov: 58, aimY: 1.05, yawSweep: 0.08, distDelta: -0.30, purpose: 'Membuat tokoh tampak rapuh, terisolasi, atau diamati dari atas' },
  tracking:        { dist: 3.6, elev: 0.09, fov: 56, aimY: 1.18, yawSweep: 0.04, distDelta: 0.0,   purpose: 'Mengikuti laju pergerakan tokoh sejajar di samping' },
  dolly:           { dist: 3.4, elev: 0.07, fov: 52, aimY: 1.32, yawSweep: 0.02, distDelta: -0.95, purpose: 'Mendorong ketegangan perlahan mendekat ke pusat bahaya' },
  pan:             { dist: 4.2, elev: 0.08, fov: 56, aimY: 1.35, yawSweep: 0.28, distDelta: 0.0,   purpose: 'Menyapu ruang mengikuti suara, bayangan, atau arah tatapan' },
  tilt:            { dist: 3.8, elev: 0.04, fov: 56, aimY: 1.10, yawSweep: 0.03, distDelta: 0.0,   elevDelta: 0.26, purpose: 'Mengungkap tinggi bangunan, tangga, atau sosok dari bawah ke atas' },
  reveal:          { dist: 3.8, elev: 0.09, fov: 54, aimY: 1.28, yawSweep: 0.22, distDelta: -0.65, purpose: 'Mengungkap ancaman/petunjuk baru pada momen puncak' },
  insert:          { dist: 1.45, elev: 0.14, fov: 44, aimY: 1.08, yawSweep: 0.03, distDelta: -0.12, purpose: 'Menyorot kontak tangan, gagang pintu, layar, atau petunjuk kunci' },
  reaction:        { dist: 1.85, elev: 0.04, fov: 46, aimY: 1.46, yawSweep: 0.04, distDelta: -0.14, purpose: 'Menangkap reaksi wajah seketika setelah pemicu suara/visual' },
  rackFocus:       { dist: 2.55, elev: 0.06, fov: 48, aimY: 1.36, yawSweep: 0.04, distDelta: -0.18, rackFocus: true, purpose: 'Mengalihkan fokus penonton dari tokoh depan ke ancaman latar belakang (atau sebaliknya)' }
};

export const MAX_SAFE_2D_YAW_SWEEP = 0.42; // ~24 deg max orbit around a 2D character plane so it never turns edge-on!

// Guard 2D character views against paper-thin 360-degree camera orbits
export function enforce2DViewSafety(shot, opts = {}) {
  const maxSweep = opts.maxYawSweep ?? MAX_SAFE_2D_YAW_SWEEP;
  const warnings = [];
  if (!shot.from || !shot.to || shot.from.length !== 6 || shot.to.length !== 6) {
    return { shot, warnings };
  }
  const hasActors = (shot.actors || []).length > 0;
  if (!hasActors) return { shot, warnings };

  const yawDelta = Math.abs(shot.to[3] - shot.from[3]);
  if (yawDelta > maxSweep) {
    warnings.push({
      shot: shot.id,
      code: '2D_ORBIT_CLAMPED',
      msg: `Orbit kamera ${(yawDelta * 180 / Math.PI).toFixed(1)}° di sekitar karakter 2D dibatasi menjadi ${(maxSweep * 180 / Math.PI).toFixed(1)}° agar ilustrasi tidak gepeng`
    });
    const sign = Math.sign(shot.to[3] - shot.from[3]);
    const clampedTo = shot.to.slice();
    clampedTo[3] = +(shot.from[3] + sign * maxSweep).toFixed(4);
    return { shot: { ...shot, to: clampedTo }, warnings };
  }
  return { shot, warnings };
}

// Compute real 3D orbital camera [tx, ty, tz, yaw, elev, dist] poses for any of the 17 shot types
export function composeShotCamera(shotType, subjectPos = [0, 0, 0], opts = {}) {
  const g = SHOT_GRAMMAR[shotType] || SHOT_GRAMMAR.medium;
  const [sx, sy, sz] = subjectPos;
  const [ex, ey, ez] = opts.endSubjectPos || subjectPos;
  const baseYaw = opts.yaw ?? 0.14;
  const yawSweep = Math.max(-MAX_SAFE_2D_YAW_SWEEP, Math.min(MAX_SAFE_2D_YAW_SWEEP, opts.yawSweep ?? g.yawSweep));
  const dist0 = opts.distance ?? g.dist;
  const dist1 = Math.max(0.65, dist0 + (opts.distDelta ?? g.distDelta));
  const elev0 = opts.elev ?? g.elev;
  const elev1 = elev0 + (opts.elevDelta ?? g.elevDelta ?? 0);
  const aimY = sy + (opts.aimHeight ?? g.aimY);
  const endAimY = ey + (opts.endAimHeight ?? opts.aimHeight ?? g.aimY);

  // Choose natural 2D character facing view for this shot type
  const sceneStart = opts.sceneStart || (
    shotType === 'overTheShoulder' ? 'back' :
    shotType === 'tracking' ? 'side' :
    'front'
  );

  const result = {
    shotType,
    purpose: g.purpose,
    fov: opts.fov ?? g.fov,
    sceneStart,
    from: [+sx.toFixed(3), +aimY.toFixed(3), +sz.toFixed(3), +baseYaw.toFixed(3), +elev0.toFixed(3), +dist0.toFixed(3)],
    to: [+ex.toFixed(3), +endAimY.toFixed(3), +ez.toFixed(3), +(baseYaw + yawSweep).toFixed(3), +elev1.toFixed(3), +dist1.toFixed(3)]
  };
  if (g.rackFocus || opts.rackFocus) {
    result.rackFocus = {
      enabled: true,
      shiftAt: opts.shiftAt ?? 0.52,
      direction: opts.rackDirection || 'frontToBack',
      vignette: opts.vignette ?? 0.42
    };
  }
  return result;
}

// Decompose an unfolding multi-second action (e.g. "Dia berlari menuju rumah" over 18-20s)
// into a creative 3-5 second multi-shot sequence with clear narrative purpose per cut!
export function decomposeActionSequence(actionKind = 'runToHouse', totalSeconds = 18, context = {}) {
  const templates = {
    runToHouse: [
      { weight: 0.17, shotType: 'overTheShoulder', view: 'back',  emotion: 'panic', purpose: 'Memperlihatkan tokoh berlari dari belakang dengan tujuan rumah di ujung jalur' },
      { weight: 0.18, shotType: 'tracking',        view: 'side',  emotion: 'panic', purpose: 'Tracking dari samping memperlihatkan kecepatan lari terhadap pepohonan/pagar' },
      { weight: 0.14, shotType: 'lowAngle',        view: 'side',  emotion: 'panic', purpose: 'Low angle menyorot kaki berlari menapak tanah basah & bayangan cepat' },
      { weight: 0.17, shotType: 'closeUp',         view: 'front', emotion: 'shock', purpose: 'Close-up wajah panik, napas terengah, keringat & tatapan mencari selamat' },
      { weight: 0.17, shotType: 'pov',             view: 'front', emotion: 'dread', purpose: 'POV melihat rumah tujuan mendekat di tengah kabut & lampu teras berkedip' },
      { weight: 0.17, shotType: 'insert',          view: 'front', emotion: 'shock', purpose: 'Insert close-up tangan gemetar meraih gagang pintu rumah' }
    ],
    corridorInvestigation: [
      { weight: 0.18, shotType: 'establishing',    view: 'back',  emotion: 'uneasy', purpose: 'Establishing lorong gelap berkabut dengan ruang negatif di ujung koridor' },
      { weight: 0.16, shotType: 'dolly',           view: 'front', emotion: 'curious', purpose: 'Dolly mendekat mengikuti langkah pelan saat mendengar suara ketukan' },
      { weight: 0.16, shotType: 'reaction',        view: 'front', emotion: 'dread', purpose: 'Reaction shot mata melirik, alis mengernyit, napas tertahan saat lampu berkedip' },
      { weight: 0.17, shotType: 'rackFocus',       view: 'front', emotion: 'dread', purpose: 'Rack focus mengalihkan perhatian dari tokoh ke bayangan bergerak di latar belakang' },
      { weight: 0.16, shotType: 'lowAngle',        view: 'front', emotion: 'shock', purpose: 'Low angle pintu perlahan terbuka sendiri dari dalam gelap' },
      { weight: 0.17, shotType: 'reveal',          view: 'front', emotion: 'shock', purpose: 'Reveal sosok/petunjuk pada momen klimaks ketegangan' }
    ],
    arrivalMystery: [
      { weight: 0.22, shotType: 'establishing',    view: 'front', emotion: 'curious', purpose: 'Establishing bangunan tujuan dari kejauhan di atas bukit berkabut' },
      { weight: 0.20, shotType: 'wide',            view: 'side',  emotion: 'uneasy', purpose: 'Wide perjalanan mendekat memperlihatkan isolasi lingkungan' },
      { weight: 0.19, shotType: 'medium',          view: 'front', emotion: 'uneasy', purpose: 'Medium kedatangan di depan gerbang/pintu dengan lampu berkedip' },
      { weight: 0.19, shotType: 'closeUp',         view: 'front', emotion: 'dread', purpose: 'Close-up ekspresi ragu menyadari sesuatu yang janggal' },
      { weight: 0.20, shotType: 'insert',          view: 'front', emotion: 'shock', purpose: 'Insert petunjuk penting (jam berhenti 03:13 / layar pesan / kunci)' }
    ]
  };

  const chosen = Object.hasOwn(templates,actionKind) ? templates[actionKind] : ['wide','medium','closeUp'].map(shotType=>({shotType,weight:1/3,view:'front',purpose:context.text||actionKind}));
  let elapsed = 0;
  return chosen.map((step, i) => {
    const isLast = i === chosen.length - 1;
    const rawDur = isLast ? totalSeconds - elapsed : totalSeconds * step.weight;
    const start = elapsed;
    elapsed += rawDur;
    return {
      id: `${context.prefix || 'SH'}_${String(i + 1).padStart(2, '0')}`,
      shotType: step.shotType,
      sceneStart: step.view,
      emotion: step.emotion,
      purpose: step.purpose,
      start,
      seconds: rawDur
    };
  });
}

// Convert a Story Bible + VO Timeline into a varied 3-5s cinematic shot plan
export function directEpisodePlan(storyBible, voTimeline = null, opts = {}) {
  return planTimeline(storyBible,voTimeline,opts,SHOT_GRAMMAR);
}

// Audit a production shot plan for monotonous pacing, static dead cameras, or unsafe 2D orbits
export function auditDirectorGrammar(plan) {
  const issues = [];
  const warnings = [];
  const shots = plan.shots || [];
  let prevType = null;

  for (const s of shots) {
    const dur = s.seconds || 0;
    const isStill = !!s.intentionalStillness;
    const hasActors = (s.actors || []).length > 0;
    const hasCameraMotion =
      !!s.cameraFollow ||
      !!s.travel ||
      (Array.isArray(s.from) && Array.isArray(s.to) && s.from.some((v, i) => Math.abs(v - s.to[i]) > 0.015));

    if (dur > 6.5 && !isStill && !s.cameraFollow && !s.travel) {
      warnings.push({
        shot: s.id,
        code: 'MONOTONOUS_LONG_SHOT',
        msg: `Shot ${s.id} berdurasi ${dur.toFixed(1)} dtk tanpa potongan atau tanda intentionalStillness (target ritme 3–5 dtk)`
      });
    }
    if (dur >= 2.5 && !hasCameraMotion && !isStill && s.studio !== 'vehicle-interior') {
      warnings.push({
        shot: s.id,
        code: 'STATIC_CAMERA',
        msg: `Kamera ${s.id} benar-benar diam selama ${dur.toFixed(1)} dtk; tambahkan gerak kamera halus (from → to) agar tidak terdeteksi freeze`
      });
    }
    if (s.shotType && prevType && s.shotType === prevType && shots.length > 2) {
      warnings.push({
        shot: s.id,
        code: 'REPEATED_SHOT_TYPE',
        msg: `Shot ${s.id} mengulang jenis shot "${s.shotType}" berturut-turut`
      });
    }
    if(hasActors&&s.cameraPath?.length){
      const angles=s.cameraPath.map(k=>k.pose[3]);
      if(Math.max(...angles)-Math.min(...angles)>MAX_SAFE_2D_YAW_SWEEP)
        issues.push({shot:s.id,code:'FLAT_2D_ORBIT',msg:'Lintasan melampaui batas sudut karakter 2D'});
    }
    if (hasActors && Array.isArray(s.from) && Array.isArray(s.to) && s.from.length === 6 && s.to.length === 6) {
      const yawSweep = Math.abs(s.to[3] - s.from[3]);
      if (yawSweep > 0.65) {
        issues.push({
          shot: s.id,
          code: 'FLAT_2D_ORBIT',
          msg: `Orbit kamera ${(yawSweep * 180 / Math.PI).toFixed(1)}° pada ${s.id} akan membuat karakter ilustrasi 2D tampak gepeng`
        });
      }
    }
    prevType = s.shotType || null;
  }

  return { ok: issues.length === 0, issues, warnings };
}
