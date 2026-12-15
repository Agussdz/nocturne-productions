// P4 Character Acting Engine for Nocturne Production.
// Drives organic, lifelike 2D illustrated acting inside Human-Studio.html & Ghost-Studio.html:
// - Natural stochastic-deterministic blinking (realistic intervals + quick blink curve)
// - Eye gaze shifts & micro-saccades (tracking threats, props, sounds)
// - Expressive eyebrows (browY, browRot, browBias)
// - Mouth & VO-synced speech/breath shapes (talkOpen, curve, round, clench, lipShake)
// - Head tilts, glances & startled recoil (headTilt, headX, glanceAmt)
// - Continuous chest/body breathing rhythm & secondary weight shift (chest, bobY, bobX, lean)
// - Physical horror reactions (shock, sweat, tears, pupilScale, intentional eerie stillness)

export const EMOTION_PRESETS = {
  neutral:     { browY: 0.0,  browRot: 0.0,   browBias: 0.0,  eyeOpen: 1.0,  pupilScale: 1.0,  curve: 0.0,   round: 0.0,  clench: 0.0,  lipShake: 0.0, shock: 0.0,  sweat: 0.0,  squeeze: 0.0, breathRate: 0.30, breathAmp: 0.35, headTilt: 0.0,   lean: 0.0 },
  curious:     { browY: 2.2,  browRot: 0.08,  browBias: 0.45, eyeOpen: 1.08, pupilScale: 1.06, curve: -0.05, round: 0.12, clench: 0.0,  lipShake: 0.0, shock: 0.0,  sweat: 0.0,  squeeze: 0.0, breathRate: 0.34, breathAmp: 0.42, headTilt: 0.07,  lean: 0.04 },
  uneasy:      { browY: 1.4,  browRot: -0.14, browBias: 0.25, eyeOpen: 1.04, pupilScale: 0.92, curve: -0.25, round: 0.0,  clench: 0.22, lipShake: 0.0, shock: 0.0,  sweat: 0.15, squeeze: 0.08, breathRate: 0.42, breathAmp: 0.52, headTilt: -0.04, lean: -0.02 },
  dread:       { browY: 2.6,  browRot: -0.24, browBias: 0.15, eyeOpen: 1.15, pupilScale: 0.78, curve: -0.45, round: 0.18, clench: 0.35, lipShake: 0.18, shock: 0.15, sweat: 0.45, squeeze: 0.0, breathRate: 0.55, breathAmp: 0.68, headTilt: -0.06, lean: -0.05 },
  panic:       { browY: 3.6,  browRot: -0.32, browBias: 0.0,  eyeOpen: 1.24, pupilScale: 0.68, curve: -0.60, round: 0.36, clench: 0.22, lipShake: 0.38, shock: 0.38, sweat: 0.75, squeeze: 0.0, breathRate: 0.92, breathAmp: 0.95, headTilt: -0.08, lean: 0.06 },
  shock:       { browY: 4.3,  browRot: -0.22, browBias: 0.0,  eyeOpen: 1.30, pupilScale: 0.62, curve: -0.58, round: 0.42, clench: 0.12, lipShake: 0.42, shock: 0.68, sweat: 0.65, squeeze: 0.0, breathRate: 0.75, breathAmp: 0.85, headTilt: -0.09, lean: -0.08 },
  relief:      { browY: -0.5, browRot: 0.08,  browBias: 0.0,  eyeOpen: 0.88, pupilScale: 1.04, curve: 0.32,  round: 0.0,  clench: 0.0,  lipShake: 0.0, shock: 0.0,  sweat: 0.15, squeeze: 0.12, breathRate: 0.24, breathAmp: 0.55, headTilt: 0.04,  lean: -0.01 },
  trance:      { browY: 0.6,  browRot: 0.0,   browBias: 0.0,  eyeOpen: 1.18, pupilScale: 1.18, curve: -0.08, round: 0.08, clench: 0.0,  lipShake: 0.0, shock: 0.0,  sweat: 0.0,  squeeze: 0.0, breathRate: 0.14, breathAmp: 0.15, headTilt: 0.03,  lean: 0.0 },
  stillHorror: { browY: 1.2,  browRot: -0.12, browBias: 0.0,  eyeOpen: 1.22, pupilScale: 0.72, curve: -0.20, round: 0.0,  clench: 0.28, lipShake: 0.0, shock: 0.08, sweat: 0.30, squeeze: 0.0, breathRate: 0.08, breathAmp: 0.08, headTilt: 0.02,  lean: 0.0, noBlink: true }
};

// Pure deterministic acting evaluator (identical in Node QA and browser workers!)
export function evaluateActorActing(actingSpec, t, worldTime = t) {
  const presets = {
    neutral:     { browY: 0.0,  browRot: 0.0,   browBias: 0.0,  eyeOpen: 1.0,  pupilScale: 1.0,  curve: 0.0,   round: 0.0,  clench: 0.0,  lipShake: 0.0, shock: 0.0,  sweat: 0.0,  squeeze: 0.0, breathRate: 0.30, breathAmp: 0.35, headTilt: 0.0,   lean: 0.0 },
    curious:     { browY: 2.2,  browRot: 0.08,  browBias: 0.45, eyeOpen: 1.08, pupilScale: 1.06, curve: -0.05, round: 0.12, clench: 0.0,  lipShake: 0.0, shock: 0.0,  sweat: 0.0,  squeeze: 0.0, breathRate: 0.34, breathAmp: 0.42, headTilt: 0.07,  lean: 0.04 },
    uneasy:      { browY: 1.4,  browRot: -0.14, browBias: 0.25, eyeOpen: 1.04, pupilScale: 0.92, curve: -0.25, round: 0.0,  clench: 0.22, lipShake: 0.0, shock: 0.0,  sweat: 0.15, squeeze: 0.08, breathRate: 0.42, breathAmp: 0.52, headTilt: -0.04, lean: -0.02 },
    dread:       { browY: 2.6,  browRot: -0.24, browBias: 0.15, eyeOpen: 1.15, pupilScale: 0.78, curve: -0.45, round: 0.18, clench: 0.35, lipShake: 0.18, shock: 0.15, sweat: 0.45, squeeze: 0.0, breathRate: 0.55, breathAmp: 0.68, headTilt: -0.06, lean: -0.05 },
    panic:       { browY: 3.6,  browRot: -0.32, browBias: 0.0,  eyeOpen: 1.24, pupilScale: 0.68, curve: -0.60, round: 0.36, clench: 0.22, lipShake: 0.38, shock: 0.38, sweat: 0.75, squeeze: 0.0, breathRate: 0.92, breathAmp: 0.95, headTilt: -0.08, lean: 0.06 },
    shock:       { browY: 4.3,  browRot: -0.22, browBias: 0.0,  eyeOpen: 1.30, pupilScale: 0.62, curve: -0.58, round: 0.42, clench: 0.12, lipShake: 0.42, shock: 0.68, sweat: 0.65, squeeze: 0.0, breathRate: 0.75, breathAmp: 0.85, headTilt: -0.09, lean: -0.08 },
    relief:      { browY: -0.5, browRot: 0.08,  browBias: 0.0,  eyeOpen: 0.88, pupilScale: 1.04, curve: 0.32,  round: 0.0,  clench: 0.0,  lipShake: 0.0, shock: 0.0,  sweat: 0.15, squeeze: 0.12, breathRate: 0.24, breathAmp: 0.55, headTilt: 0.04,  lean: -0.01 },
    trance:      { browY: 0.6,  browRot: 0.0,   browBias: 0.0,  eyeOpen: 1.18, pupilScale: 1.18, curve: -0.08, round: 0.08, clench: 0.0,  lipShake: 0.0, shock: 0.0,  sweat: 0.0,  squeeze: 0.0, breathRate: 0.14, breathAmp: 0.15, headTilt: 0.03,  lean: 0.0 },
    stillHorror: { browY: 1.2,  browRot: -0.12, browBias: 0.0,  eyeOpen: 1.22, pupilScale: 0.72, curve: -0.20, round: 0.0,  clench: 0.28, lipShake: 0.0, shock: 0.08, sweat: 0.30, squeeze: 0.0, breathRate: 0.08, breathAmp: 0.08, headTilt: 0.02,  lean: 0.0, noBlink: true }
  };

  const smooth = x => { const c = Math.max(0, Math.min(1, x)); return c * c * (3 - 2 * c); };
  const lerp = (a, b, u) => a + (b - a) * u;

  const spec = actingSpec || {};
  const seed = spec.seed ?? 17;
  const baseKey = spec.emotion || 'uneasy';
  const rawCues = Array.isArray(spec.cues) && spec.cues.length
    ? spec.cues.slice().sort((a, b) => (a.at || 0) - (b.at || 0))
    : [{ at: 0, emotion: baseKey, gazeX: spec.gazeX ?? 0, gazeY: spec.gazeY ?? 0 }];

  // Build interpolated state across acting cues (smooth transitions between beats!)
  let curCue = rawCues[0];
  let nextCue = rawCues[0];
  let blend = 0;

  for (let i = 0; i < rawCues.length; i++) {
    const c = rawCues[i];
    if (t >= (c.at || 0)) {
      curCue = c;
      nextCue = rawCues[Math.min(rawCues.length - 1, i + 1)];
    }
  }
  const transDur = Math.max(0.10, curCue.transition ?? ((curCue.recoil || curCue.emotion === 'shock') ? 0.14 : 0.38));
  const prevIdx = Math.max(0, rawCues.indexOf(curCue) - 1);
  const prevCue = rawCues[prevIdx];
  const sinceCur = t - (curCue.at || 0);
  const enterU = curCue === prevCue ? 1 : smooth(sinceCur / transDur);

  const pPrev = presets[prevCue.emotion || baseKey] || presets.uneasy;
  const pCur = presets[curCue.emotion || baseKey] || presets.uneasy;

  const out = {};
  for (const ch of ['browY', 'browRot', 'browBias', 'eyeOpen', 'pupilScale', 'curve', 'round', 'clench', 'lipShake', 'shock', 'sweat', 'squeeze', 'headTilt', 'lean']) {
    const a = prevCue[ch] ?? pPrev[ch] ?? 0;
    const b = curCue[ch] ?? pCur[ch] ?? 0;
    out[ch] = lerp(a, b, enterU);
  }
  const breathRate = lerp(pPrev.breathRate, pCur.breathRate, enterU);
  const breathAmp = lerp(pPrev.breathAmp, pCur.breathAmp, enterU);

  // Gaze interpolation + organic nervous micro-saccades (so eyes stay alive!)
  const gxPrev = prevCue.gazeX ?? spec.gazeX ?? 0;
  const gxCur = curCue.gazeX ?? spec.gazeX ?? 0;
  const gyPrev = prevCue.gazeY ?? spec.gazeY ?? 0;
  const gyCur = curCue.gazeY ?? spec.gazeY ?? 0;
  // Eyes lead the head on reaction cues.
  const gazeU=curCue===prevCue?1:smooth(sinceCur/Math.min(.105,transDur));
  const microDart = (pCur.noBlink || spec.intentionalStillness) ? 0 :
    Math.sin(worldTime * 1.45 + seed * 1.7) * 0.14 + Math.sin(worldTime * 3.1 + seed) * 0.06;
  out.gazeX = lerp(gxPrev, gxCur, gazeU) + microDart;
  out.gazeY = lerp(gyPrev, gyCur, gazeU) + (pCur.noBlink || spec.intentionalStillness ? 0 : Math.cos(worldTime * 1.1 + seed) * 0.05);

  // Glance turn (subtle 3/4 head turn on cue)
  const glPrev = prevCue.glanceAmt ?? 0;
  const glCur = curCue.glanceAmt ?? 0;
  out.glanceAmt = lerp(glPrev, glCur, enterU);

  // Natural deterministic blink cycle (2.7 - 4.3s rhythm, 0.14s blink pulse, plus explicit cue blinks!)
  let blinkFactor = 0;
  const allowBlink = !pCur.noBlink && !spec.intentionalStillness && spec.blink !== false;
  if (allowBlink) {
    const period = 3.1 + ((seed * 37) % 13) * 0.1;
    const phase = (worldTime + (seed % 7) * 0.41) % period;
    if (phase < 0.15) {
      blinkFactor = Math.sin((phase / 0.15) * Math.PI);
    }
    // Optional double blink on uneasy/dread cue onset
    if (curCue.blink && sinceCur >= 0 && sinceCur < 0.16) {
      blinkFactor = Math.max(blinkFactor, Math.sin((sinceCur / 0.16) * Math.PI));
    }
  }
  out.eyeOpen = Math.max(0.05, out.eyeOpen * (1 - blinkFactor * 0.94));

  // Continuous chest & secondary body breathing motion
  const breathCycle = Math.sin(worldTime * Math.PI * 2 * breathRate + seed * 0.5);
  out.chest = breathCycle * breathAmp;
  out.bobY = (curCue.bobY ?? 0) + breathCycle * breathAmp * 1.35;
  out.bobX = (curCue.bobX ?? 0) + (spec.intentionalStillness ? 0 : Math.sin(worldTime * 0.65 + seed) * 0.8);

  // Startle / physical recoil impulse (sudden jolt back on scare cue!)
  if (curCue.recoil && sinceCur >= 0 && sinceCur < 0.65) {
    const u = sinceCur / 0.65;
    const impulse = Math.sin(Math.min(1, u * 2.5) * Math.PI * 0.5) * Math.exp(-u * 3.8);
    const mag = typeof curCue.recoil === 'number' ? curCue.recoil : 1.0;
    out.lean -= 0.14 * mag * impulse;
    out.bobY -= 3.2 * mag * impulse;
    out.headTilt -= 0.12 * mag * impulse;
    out.shock = Math.min(1, out.shock + 0.65 * mag * impulse);
  }

  // Mouth / Lip-Sync driven by VO mouthTrack (only when speaking!) OR gasps on shock
  let talkOpen = 0;
  const mTrack = spec.mouthTrack || [];
  if (mTrack.length && spec.speaking !== false) {
    const activeWord = mTrack.find(w => worldTime >= w.start && worldTime <= w.end);
    if (activeWord) {
      const span = Math.max(0.06, activeWord.end - activeWord.start);
      const localU = (worldTime - activeWord.start) / span;
      const syllables = Math.max(1, Math.min(4, Math.ceil((activeWord.word || 'aa').length / 2.8)));
      const syllWave = 0.35 + 0.65 * Math.abs(Math.sin(localU * syllables * Math.PI));
      const env = Math.sin(Math.min(1, localU * 5) * Math.PI * 0.5) * Math.sin(Math.min(1, (1 - localU) * 5) * Math.PI * 0.5);
      talkOpen = Math.min(1, syllWave * env * (activeWord.intensity ?? 0.78));
    }
  } else if (curCue.speak && sinceCur >= 0 && sinceCur < (curCue.speakDuration || 1.2)) {
    talkOpen = 0.25 + 0.55 * Math.abs(Math.sin(worldTime * 11.5));
  } else if (curCue.emotion === 'shock' || curCue.emotion === 'panic') {
    // Breathless gasp without fake speech flap!
    talkOpen = 0.22 + 0.10 * Math.max(0, breathCycle);
  }
  out.talkOpen = +talkOpen.toFixed(3);

  return out;
}

// Audit visible-face acting density across shots (flags deadpan prolonged stillness unless intentional!)
export function auditActingDensity(plan) {
  const warnings = [];
  for (const shot of (plan.shots || [])) {
    const dur = shot.seconds || 0;
    for (const actor of (shot.actors || [])) {
      const faceVisible = actor.sceneStart !== 'back';
      if (!faceVisible || dur < 2.5) continue;
      const acting = actor.acting || shot.acting?.[actor.castId || actor.id];
      const intentional = !!actor.intentionalStillness || !!shot.intentionalStillness || acting?.intentionalStillness;
      if (!acting && !intentional) {
        warnings.push({
          shot: shot.id,
          actor: actor.castId || actor.id,
          code: 'BLANK_EXPRESSION',
          msg: `Wajah ${actor.castId || 'aktor'} terlihat selama ${dur.toFixed(1)} dtk tanpa kontrol acting/ekspresi (tambahkan actor.acting atau tandai intentionalStillness)`
        });
      } else if (acting && dur >= 3.5 && (!acting.cues || acting.cues.length < 2) && !intentional) {
        warnings.push({
          shot: shot.id,
          actor: actor.castId || actor.id,
          code: 'SPARSE_ACTING_CUES',
          msg: `Shot ${shot.id} (${dur.toFixed(1)} dtk) hanya punya ${acting.cues?.length || 0} cue ekspresi; evaluasi perubahan emosi/tatapan setiap 1–3 dtk`
        });
      }
    }
  }
  return { ok: true, warnings };
}
