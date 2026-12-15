import {prepareDirection} from './direction-plan.mjs';
// P4 Automated Visual & Production Quality Assurance Engine for Nocturne Production.
// Combines static plan checks + real rendered video/frame checks:
// 1. Contact sheet (4x4 motion timeline), 6-panel grid (3x2), and Start/Middle/End triptych per shot
// 2. Monotonous shot & static camera detection (auditDirectorGrammar)
// 3. Frozen frame detection (ffmpeg freezedetect correlated against intentionalStillness)
// 4. Temporal flicker detection (inspectFlicker outside cut boundaries)
// 5. Z-fighting / depth range & 2D edge-on flatness / clipping checks
// 6. Character scale, identity, duplication & continuity checks
// 7. On-screen text error checks (signs, screens, captions: empty/placeholder/mojibake)
// 8. Flat/plain asset & missing environment animation detection (frame-to-frame motion delta)
// 9. Audio-visual synchronization & audio loudness check (ffprobe + ffmpeg volumedetect)
//
// CLI: node scripts/qa-suite.mjs <video.mp4> <plan.json> <outDir>

import fs from 'node:fs';
import path from 'node:path';
import { spawnSync } from 'node:child_process';
import { pathToFileURL } from 'node:url';
import { json } from './bank.mjs';
import { validateCast } from './cast.mjs';
import { resolveWorlds } from './landscape.mjs';
import { checkP3Plan } from './interaction-qa.mjs';
import { auditDirectorGrammar } from './director.mjs';
import { auditActingDensity } from './acting.mjs';
import { inspectFlicker } from './flicker.mjs';

const PLACEHOLDER_RX = /\b(TODO|TBD|FIXME|LOREM|IPSUM|PLACEHOLDER|UNDEFINED|NULL|NAN)\b/i;
const MOJIBAKE_RX = /[\uFFFD]|Ã[\u0080-\u00BF]/;

function run(cmd, args) {
  const res = spawnSync(cmd, args, { encoding: 'utf8', windowsHide: true, maxBuffer: 64 * 1024 * 1024 });
  if (res.status !== 0) {
    throw Error(`${cmd} gagal: ${(res.stderr || res.error?.message || '').slice(0, 500)}`);
  }
  return res;
}

// Check all visible text strings across signs, device screens, and 2D inserts
export function auditTexts(plan) {
  const issues = [];
  const warnings = [];

  const checkStr = (shotId, field, value) => {
    if (value == null) return;
    const str = String(value).trim();
    if (!str) {
      warnings.push({ shot: shotId, code: 'EMPTY_TEXT', field, msg: `Teks kosong pada ${field}` });
      return;
    }
    if (PLACEHOLDER_RX.test(str)) {
      issues.push({ shot: shotId, code: 'PLACEHOLDER_TEXT', field, msg: `Teks placeholder terdeteksi pada ${field}: "${str}"` });
    }
    if (MOJIBAKE_RX.test(str)) {
      issues.push({ shot: shotId, code: 'MOJIBAKE_TEXT', field, msg: `Karakter rusak (mojibake) pada ${field}: "${str}"` });
    }
    if (str.split(/\s+/).some(tok => tok.length > 34)) {
      warnings.push({ shot: shotId, code: 'LONG_UNBROKEN_TOKEN', field, msg: `Kata terlalu panjang berisiko terpotong di layar pada ${field}` });
    }
  };

  for (const [wid, w] of Object.entries(plan.worlds || {})) {
    if (w.hotel?.name) checkStr(`world:${wid}`, 'hotel.name', w.hotel.name);
    for (const p of (w.props || [])) {
      if (p.type === 'sign') checkStr(`world:${wid}`, 'prop.sign', p.text);
    }
  }
  for (const s of (plan.shots || [])) {
    if (s.settings?.sign != null) checkStr(s.id, 'settings.sign', s.settings.sign);
    for (const sc of (s.screens || [])) {
      if (sc.title != null) checkStr(s.id, `screen:${sc.key}.title`, sc.title);
      if (sc.headline != null) checkStr(s.id, `screen:${sc.key}.headline`, sc.headline);
      if (sc.body != null) checkStr(s.id, `screen:${sc.key}.body`, sc.body);
      if (sc.caller != null) checkStr(s.id, `screen:${sc.key}.caller`, sc.caller);
      if (sc.cctvLabel != null) checkStr(s.id, `screen:${sc.key}.cctvLabel`, sc.cctvLabel);
      if (sc.mapDestination != null) checkStr(s.id, `screen:${sc.key}.mapDestination`, sc.mapDestination);
      for (const m of (sc.messages || [])) checkStr(s.id, `screen:${sc.key}.message`, m.text);
      for (const ev of (sc.events || [])) {
        if (ev.notification) {
          checkStr(s.id, `screen:${sc.key}.notifTitle`, ev.notification.title);
          checkStr(s.id, `screen:${sc.key}.notifText`, ev.notification.text);
        }
      }
    }
    for (const inter of (s.interactions || [])) {
      if (inter.insert?.caption != null) checkStr(s.id, `insert:${inter.id}.caption`, inter.insert.caption);
    }
  }

  return { ok: issues.length === 0, issues, warnings };
}

// Check static depth/z-fighting/continuity/scale/duplication rules across the full plan
export function auditPlanQuality(plan) {
  const issues = [];
  const warnings = [];

  // 1. Cast identity, height & duplication check
  try {
    validateCast(plan.shots || []);
  } catch (err) {
    issues.push({ code: 'CAST_CONTINUITY', msg: err.message });
  }

  // 2. P3 vehicle/cabin/interaction/spatial checks
  const p3 = checkP3Plan(plan);
  issues.push(...p3.issues);
  warnings.push(...p3.warnings);

  // 3. P4 director grammar & 2D orbit flatness
  const dir = auditDirectorGrammar(plan);
  issues.push(...dir.issues);
  warnings.push(...dir.warnings);

  // 4. P4 acting density
  const act = auditActingDensity(plan);
  warnings.push(...act.warnings);

  // 5. Text audit
  const txt = auditTexts(plan);
  issues.push(...txt.issues);
  warnings.push(...txt.warnings);

  // 6. Camera depth range (z-fighting prevention) & same-location weather/hour continuity
  let prevShot = null;
  for (const s of (plan.shots || [])) {
    if (s.near != null && s.near < 0.03) {
      warnings.push({ shot: s.id, code: 'ZFIGHT_NEAR_PLANE', msg: `near=${s.near} terlalu kecil berisiko z-fighting` });
    }
    if (s.near != null && s.far != null && s.far / s.near > 4000) {
      warnings.push({ shot: s.id, code: 'ZFIGHT_DEPTH_RATIO', msg: `Rasio far/near=${Math.round(s.far / s.near)} tinggi berisiko z-fighting` });
    }
    if (prevShot && prevShot.studio === s.studio && prevShot.preset === s.preset && prevShot.world === s.world) {
      const h0 = prevShot.settings?.hour;
      const h1 = s.settings?.hour;
      if (h0 != null && h1 != null && Math.abs(h1 - h0) > 2.5 && !s.timeJump) {
        warnings.push({ shot: s.id, code: 'TIME_JUMP_CONTINUITY', msg: `Jam berubah drastis (${h0} -> ${h1}) pada lokasi sama tanpa tanda timeJump` });
      }
    }
    prevShot = s;
  }

  return { ok: issues.length === 0, issues, warnings };
}

// Extract tiny grayscale raw frame at timestamp `sec` and measure frame stats & diff
function sampleRawFrame(videoPath, sec, w = 160, h = 90) {
  const res = spawnSync('ffmpeg', [
    '-hide_banner', '-nostdin', '-v', 'error',
    '-ss', String(Math.max(0, sec).toFixed(3)),
    '-i', videoPath, '-frames:v', '1',
    '-vf', `scale=${w}:${h}`, '-pix_fmt', 'gray', '-f', 'rawvideo', 'pipe:1'
  ], { windowsHide: true, maxBuffer: 8 * 1024 * 1024 });
  if (res.status !== 0 || !res.stdout?.length) return null;
  return res.stdout;
}

function analyzeFramePair(a, b) {
  if (!a || !b || a.length !== b.length) return { mad: 0, flatRatio: 0 };
  let sumDiff = 0;
  let mean = 0;
  for (let i = 0; i < a.length; i++) {
    sumDiff += Math.abs(a[i] - b[i]);
    mean += a[i];
  }
  mean /= a.length;
  // Measure percentage of 10x10 blocks that have near-zero internal variance (plain/untextured flat risk)
  const w = 160, h = 90;
  let flatBlocks = 0, totalBlocks = 0;
  for (let by = 20; by < h - 10; by += 10) {
    for (let bx = 0; bx < w; bx += 10) {
      let s = 0, sq = 0;
      for (let y = 0; y < 10; y++) {
        for (let x = 0; x < 10; x++) {
          const v = a[(by + y) * w + (bx + x)];
          s += v; sq += v * v;
        }
      }
      const variance = sq / 100 - (s / 100) ** 2;
      if (variance < 6) flatBlocks++;
      totalBlocks++;
    }
  }
  return {
    mad: +(sumDiff / a.length).toFixed(3),
    meanLuma: +mean.toFixed(1),
    flatRatio: +(flatBlocks / Math.max(1, totalBlocks)).toFixed(3)
  };
}

// Run complete automated QA over a rendered MP4 + plan JSON and emit visual review sheets!
export async function runFullQA(videoPath, planFile, outDir) {
  fs.mkdirSync(outDir, { recursive: true });
  const plan = prepareDirection(json(planFile),path.dirname(path.resolve(planFile)));
  resolveWorlds(plan);

  const planAudit = auditPlanQuality(plan);

  // 1. Probe rendered MP4 streams & duration
  const info = JSON.parse(run('ffprobe', ['-v', 'error', '-of', 'json', '-show_streams', '-show_format', videoPath]).stdout);
  const vStream = info.streams.find(s => s.codec_type === 'video' && !s.disposition?.attached_pic);
  const aStream = info.streams.find(s => s.codec_type === 'audio');
  if (!vStream) throw Error('Tidak ada stream video pada ' + videoPath);

  const duration = +Number(info.format.duration).toFixed(3);
  const fps = plan.fps || 30;
  let frameCursor = 0;
  const cuts = plan.shots.map(s => {
    const startFrame = frameCursor;
    const count = Math.round(s.seconds * fps);
    frameCursor += count;
    return {
      id: s.id,
      label: s.label || s.id,
      shotType: s.shotType || null,
      intentionalStillness: !!s.intentionalStillness,
      startFrame,
      endFrame: frameCursor,
      startSec: +(startFrame / fps).toFixed(3),
      midSec: +((startFrame + count * 0.5) / fps).toFixed(3),
      endSec: +(Math.max(startFrame, frameCursor - 2) / fps).toFixed(3),
      seconds: s.seconds
    };
  });
  const expectedDuration = +(frameCursor / fps).toFixed(3);
  const durationDelta = +Math.abs(duration - expectedDuration).toFixed(3);

  // 2. Flicker check (excluding 1-frame shot cut boundaries!)
  const flickerRaw = await inspectFlicker(videoPath, vStream);
  const cutFrameSet = new Set(cuts.map(c => c.startFrame));
  const flickerNonCut = flickerRaw.candidates.filter(f =>
    !cutFrameSet.has(f.frame) && !cutFrameSet.has(f.frame + 1) && !cutFrameSet.has(f.frame - 1)
  );

  // 3. Freeze & black frame detection + 4x4 motion contact sheet
  const contactPath = path.join(outDir, 'contact-sheet.jpg');
  const detectRes = run('ffmpeg', [
    '-hide_banner', '-nostdin', '-y', '-i', videoPath, '-an',
    '-vf', `blackdetect=d=0.08:pix_th=0.06,freezedetect=n=-55dB:d=0.5,fps=${Math.max(0.5, +(16 / Math.max(1, duration)).toFixed(3))},scale=480:270,tile=4x4:padding=4:color=#121b1a`,
    '-frames:v', '1', '-q:v', '2', contactPath
  ]);
  const freezeLogs = detectRes.stderr.split(/\r?\n/).filter(l => /freeze_(start|end)|black_start/.test(l));
  const freezes = [];
  let curFreezeStart = null;
  for (const line of freezeLogs) {
    const ms = line.match(/freeze_start:\s*([0-9.]+)/);
    if (ms) curFreezeStart = Number(ms[1]);
    const me = line.match(/freeze_end:\s*([0-9.]+)/);
    if (me && curFreezeStart != null) {
      const end = Number(me[1]);
      const shot = cuts.find(c => curFreezeStart >= c.startSec - 0.1 && curFreezeStart < c.endSec + 0.1);
      freezes.push({
        start: +curFreezeStart.toFixed(3),
        end: +end.toFixed(3),
        duration: +(end - curFreezeStart).toFixed(3),
        shot: shot?.id || null,
        intentional: !!shot?.intentionalStillness
      });
      curFreezeStart = null;
    }
  }

  // 4. Generate 6-panel grid (grid-6.jpg) and Start/Middle/End triptych per shot (sme-sheet.jpg)!
  const tmpDir = path.join(outDir, '_sme_tmp');
  fs.mkdirSync(tmpDir, { recursive: true });
  const smeInputs = [];
  const motionPerShot = [];

  for (let i = 0; i < cuts.length; i++) {
    const c = cuts[i];
    const fStart = sampleRawFrame(videoPath, c.startSec + 0.05);
    const fMid = sampleRawFrame(videoPath, c.midSec);
    const fEnd = sampleRawFrame(videoPath, Math.max(c.startSec + 0.1, c.endSec - 0.05));
    const m1 = analyzeFramePair(fStart, fMid);
    const m2 = analyzeFramePair(fMid, fEnd);
    const maxMad = Math.max(m1.mad, m2.mad);
    const maxFlat = Math.max(m1.flatRatio, m2.flatRatio);
    motionPerShot.push({
      shot: c.id,
      motionDelta: maxMad,
      flatRatio: maxFlat,
      meanLuma: m1.meanLuma,
      deadEnvironmentWarning: maxMad < 0.35 && !c.intentionalStillness,
      plainAssetWarning: maxFlat > 0.72
    });

    // Save Start / Mid / End thumbnails for visual inspection triptych
    for (const [tag, sec] of [['start', c.startSec + 0.05], ['mid', c.midSec], ['end', Math.max(c.startSec + 0.1, c.endSec - 0.05)]]) {
      const outImg = path.join(tmpDir, `${String(i).padStart(2, '0')}_${tag}.jpg`);
      run('ffmpeg', [
        '-hide_banner', '-nostdin', '-y', '-ss', String(sec.toFixed(3)),
        '-i', videoPath, '-frames:v', '1', '-vf', 'scale=480:270', '-q:v', '2', outImg
      ]);
      smeInputs.push(outImg);
    }
  }

  // Tile Start / Middle / End frames into 3 columns x N shots rows!
  const smePath = path.join(outDir, 'sme-sheet.jpg');
  if (smeInputs.length) {
    const filterInputs = smeInputs.flatMap(p => ['-i', p]);
    const rows = cuts.length;
    const xstack = smeInputs.map((_, idx) => `[${idx}:v]`).join('') + `xstack=inputs=${smeInputs.length}:layout=` +
      smeInputs.map((_, idx) => `${(idx % 3) * 484}_${Math.floor(idx / 3) * 274}`).join('|') + ':fill=#121b1a';
    run('ffmpeg', ['-hide_banner', '-nostdin', '-y', ...filterInputs, '-filter_complex', xstack, '-frames:v', '1', '-q:v', '2', smePath]);
  }

  // Build 6-panel 3x2 grid across video
  const grid6Path = path.join(outDir, 'grid-6.jpg');
  const gridImgs = [];
  for (let i = 0; i < 6; i++) {
    const c = cuts[Math.min(cuts.length - 1, Math.floor((i * cuts.length) / 6))];
    const sec = cuts.length >= 6 ? c.midSec : +(((i + 0.5) / 6) * duration).toFixed(3);
    const imgP = path.join(tmpDir, `g6_${i}.jpg`);
    run('ffmpeg', ['-hide_banner', '-nostdin', '-y', '-ss', String(sec), '-i', videoPath, '-frames:v', '1', '-vf', 'scale=640:360', '-q:v', '2', imgP]);
    gridImgs.push(imgP);
  }
  run('ffmpeg', [
    '-hide_banner', '-nostdin', '-y',
    ...gridImgs.flatMap(p => ['-i', p]),
    '-filter_complex', '[0:v][1:v][2:v][3:v][4:v][5:v]xstack=inputs=6:layout=0_0|646_0|1292_0|0_366|646_366|1292_366:fill=#121b1a',
    '-frames:v', '1', '-q:v', '2', grid6Path
  ]);
  fs.rmSync(tmpDir, { recursive: true, force: true });

  // 5. Audio-Visual Sync & Loudness audit
  const audioAudit = {
    expectedVo: !!(plan.audio?.vo || plan.vo?.path),
    hasAudioStream: !!aStream,
    codec: aStream?.codec_name || null,
    sampleRate: aStream ? Number(aStream.sample_rate) : null,
    videoDuration: duration,
    audioDuration: aStream ? +Number(aStream.duration ?? duration).toFixed(3) : null,
    avDeltaSeconds: aStream ? +Math.abs(duration - Number(aStream.duration ?? duration)).toFixed(3) : null,
    meanVolumeDb: null,
    maxVolumeDb: null,
    issues: [],
    warnings: []
  };
  if (audioAudit.expectedVo && !aStream) {
    audioAudit.issues.push({ code: 'MISSING_AUDIO_STREAM', msg: 'Rencana memiliki audio VO tetapi video ekspor tidak memiliki stream audio' });
  }
  if (aStream) {
    const volRes = run('ffmpeg', ['-hide_banner', '-nostdin', '-i', videoPath, '-vn', '-af', 'volumedetect', '-f', 'null', '-']);
    const meanM = volRes.stderr.match(/mean_volume:\s*([0-9.+-]+)\s*dB/);
    const maxM = volRes.stderr.match(/max_volume:\s*([0-9.+-]+)\s*dB/);
    if (meanM) audioAudit.meanVolumeDb = Number(meanM[1]);
    if (maxM) audioAudit.maxVolumeDb = Number(maxM[1]);
    if (audioAudit.maxVolumeDb != null && audioAudit.maxVolumeDb < -50) {
      audioAudit.issues.push({ code: 'SILENT_AUDIO_TRACK', msg: `Audio hampir hening total (max ${audioAudit.maxVolumeDb} dB)` });
    }
    if (audioAudit.avDeltaSeconds > 0.25) {
      audioAudit.warnings.push({ code: 'AV_DURATION_DRIFT', msg: `Selisih durasi audio & video ${audioAudit.avDeltaSeconds} dtk` });
    }
  }

  // Compile unified P4 QA report
  const runtimeIssues = [...audioAudit.issues];
  const runtimeWarnings = [...audioAudit.warnings];
  if (vStream.width !== 1920 || vStream.height !== 1080) {
    runtimeWarnings.push({ code: 'NON_1080P', msg: `Resolusi ${vStream.width}x${vStream.height} bukan 1920x1080` });
  }
  if (durationDelta > 0.15) {
    runtimeWarnings.push({ code: 'DURATION_MISMATCH', msg: `Durasi video ${duration}s berbeda dari rencana ${expectedDuration}s` });
  }
  for (const fr of freezes) {
    if (!fr.intentional) {
      runtimeWarnings.push({ shot: fr.shot, code: 'UNINTENDED_FREEZE', msg: `Frame beku ${fr.duration}s (${fr.start}-${fr.end}s) pada ${fr.shot}` });
    }
  }
  for (const m of motionPerShot) {
    if (m.deadEnvironmentWarning) {
      runtimeWarnings.push({ shot: m.shot, code: 'ENVIRONMENT_STATIC', msg: `Shot ${m.shot} hampir tanpa gerak visual (MAD=${m.motionDelta})` });
    }
    if (m.plainAssetWarning) {
      runtimeWarnings.push({ shot: m.shot, code: 'HIGH_FLAT_AREA', msg: `Shot ${m.shot} memiliki rasio area datar tinggi (${(m.flatRatio * 100).toFixed(0)}%) — periksa detail aset/tekstur` });
    }
  }

  const report = {
    video: path.resolve(videoPath),
    plan: path.resolve(planFile),
    specs: { width: vStream.width, height: vStream.height, fps: vStream.avg_frame_rate, duration, expectedDuration, durationDelta },
    ok: planAudit.ok && runtimeIssues.length === 0,
    planIssues: planAudit.issues,
    planWarnings: planAudit.warnings,
    runtimeIssues,
    runtimeWarnings,
    flicker: { totalFrames: flickerRaw.frames, flagged: flickerRaw.flagged, nonCutFlagged: flickerNonCut.length, framesToReview: flickerNonCut.map(f=>f.frame), strongest: flickerNonCut.slice(0, 10) },
    freezes,
    motionPerShot,
    audioAudit,
    artifacts: {
      contactSheet: contactPath,
      grid6: grid6Path,
      startMidEndSheet: smePath
    }
  };

  fs.writeFileSync(path.join(outDir, 'qa-report.json'), JSON.stringify(report, null, 2));
  return report;
}

if (process.argv[1] && import.meta.url === pathToFileURL(path.resolve(process.argv[1])).href) {
  const [videoPath, planFile, outDir] = process.argv.slice(2);
  if (!videoPath || !planFile || !outDir) {
    console.error('Pemakaian: node scripts/qa-suite.mjs <video.mp4> <plan.json> <outDir>');
    process.exit(1);
  }
  const rep = await runFullQA(videoPath, planFile, outDir);
  console.log(JSON.stringify({
    ok: rep.ok,
    specs: rep.specs,
    planIssues: rep.planIssues.length,
    planWarnings: rep.planWarnings.length,
    runtimeIssues: rep.runtimeIssues.length,
    runtimeWarnings: rep.runtimeWarnings.length,
    flickerNonCut: rep.flicker.nonCutFlagged,
    audio: rep.audioAudit,
    artifacts: rep.artifacts
  }, null, 2));
}
