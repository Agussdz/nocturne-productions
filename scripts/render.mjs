import {expandJourneys} from './journeys.mjs';
import {prepareDirection} from './direction-plan.mjs';
import fs from 'node:fs';
import path from 'node:path';
import { createHash } from 'node:crypto';
import { spawnSync } from 'node:child_process';
import { launch, json, root } from './bank.mjs';
import { openShot, closeShot, capture, collectP3Telemetry } from './studio.mjs';
import { validateCast } from './cast.mjs';
import { resolveWorlds } from './landscape.mjs';
import { reviewRoute } from './world-review.mjs';
import { checkP3Plan, analyzeP3Telemetry } from './interaction-qa.mjs';
import { auditDirectorGrammar } from './director.mjs';
import { auditActingDensity } from './acting.mjs';
import { muxAudioToVideo } from './vo-sync.mjs';

const rawArgs = process.argv.slice(2);
const flags = new Set(rawArgs.filter(a => a.startsWith('--')));
const positional = rawArgs.filter(a => !a.startsWith('--'));
const resume = flags.has('--resume');
const [mode, planFile, out, workersArg = '1', size = '1920', pick] = positional;

if (!['grid', 'clips', 'probe'].includes(mode) || !out) {
  throw Error('render.mjs grid|clips|probe plan.json output [workers] [width] [shot-id] [--resume]');
}

const plan = prepareDirection(json(planFile),path.dirname(path.resolve(planFile)));
expandJourneys(plan);
resolveWorlds(plan);
validateCast(plan.shots);

// Index shared worlds & vehicles for cabin-exterior continuity
const sharedVehicles = new Map();
for (const v of (plan.vehicles || [])) if (v.id) sharedVehicles.set(v.id, v);
for (const shot of plan.shots) for (const v of (shot.vehicles || [])) if (v.id && !sharedVehicles.has(v.id)) sharedVehicles.set(v.id, v);

const p3PlanCheck = checkP3Plan(plan);
for (const w of p3PlanCheck.warnings) console.warn('[P3 QA]', w.shot || '', w.code, w.msg);
if (!p3PlanCheck.ok) {
  for (const err of p3PlanCheck.issues) console.error('[P3 QA ERROR]', err.shot || '', err.code, err.msg);
  throw Error('Pemeriksaan P3 gagal: ' + p3PlanCheck.issues[0].msg);
}

// P4 Director Grammar & Acting Density checks (blocking only on severe flat 2D orbit errors!)
const p4DirectorCheck = auditDirectorGrammar(plan);
const p4ActingCheck = auditActingDensity(plan);
if (!p4DirectorCheck.ok) {
  for (const err of p4DirectorCheck.issues) console.error('[P4 DIRECTOR ERROR]', err.shot || '', err.code, err.msg);
  throw Error('Pemeriksaan P4 Director gagal: ' + p4DirectorCheck.issues[0].msg);
}

const width = Number(size), height = width * 9 / 16, workers = Number(workersArg), fps = plan.fps;
if (!Number.isInteger(workers) || workers < 1 || workers > 12 || width % 32 || !Number.isInteger(height) || height < 90 || !Number.isInteger(fps) || fps < 1) {
  throw Error('Cek workers, fps dan lebar kelipatan 32');
}

const ids = new Set();
for (const shot of plan.shots) {
  if (ids.has(shot.id) || !/^[a-z0-9_-]+$/i.test(shot.id) || !Number.isFinite(shot.seconds) || shot.seconds * fps < 1) {
    throw Error('Shot tidak valid ' + shot.id);
  }
  ids.add(shot.id);
}

const shots = plan.shots.filter(s => !pick || s.id === pick);
if (!shots.length) throw Error('Tidak ada shot yang cocok');

const jobs = [];
if (mode === 'probe') {
  for (let i = 0; i < workers; i++) jobs.push({ ...shots[i % shots.length], id: 'probe-' + i, seconds: 8 / fps });
} else if (mode === 'clips') {
  jobs.push(...shots);
} else {
  let tiles = shots.flatMap(shot => (shot.samples || [.5]).map(u => ({ shot, u })));
  if(plan.directionReport && tiles.length!==6){
    const total=shots.reduce((sum,s)=>sum+s.frames,0);
    tiles=Array.from({length:6},(_,index)=>{
      let frame=Math.floor(total*(index+.5)/6);
      for(const shot of shots){
        if(frame<shot.frames)return {shot,u:frame/Math.max(1,shot.frames-1)};
        frame-=shot.frames;
      }
    });
  }
  if (tiles.length !== 6 || tiles.some(x => !(x.u >= 0 && x.u <= 1))) {
    throw Error('Perlu enam sampel bernilai 0–1');
  }
  for (const shot of shots) {
    const samples = tiles.map((item, i) => ({ ...item, i })).filter(item => item.shot === shot);
    if (samples.length) jobs.push({ ...shot, samples });
  }
}

fs.mkdirSync(out, { recursive: true });
if(plan.directionReport){
  fs.writeFileSync(path.join(out,'direction.json'),JSON.stringify(plan.directionReport,null,2));
  for(const warning of plan.directionReport.warnings)console.warn(warning);
}
const started = performance.now();
const report = [];
const cells = [];

const ffmpeg = args => {
  const r = spawnSync('ffmpeg', ['-v', 'error', '-y', ...args], { stdio: 'inherit', windowsHide: true });
  if (r.status !== 0) throw r.error || Error('FFmpeg gagal');
};

function shotHash(shot) {
  return createHash('sha256')
    .update(JSON.stringify({ revision:"P6",shot, width, height, fps,vehicles:plan.vehicles }))
    .digest('hex')
    .slice(0, 16);
}

function isShotResumable(shot) {
  if (!resume || mode !== 'clips') return false;
  const clipPath = path.join(out, shot.id + '.mp4');
  const manifestPath = path.join(out, shot.id + '.manifest.json');
  if (!fs.existsSync(clipPath) || !fs.existsSync(manifestPath)) return false;
  try {
    const m = JSON.parse(fs.readFileSync(manifestPath, 'utf8'));
    if (m.hash !== shotHash(shot) || m.width !== width || m.height !== height || m.fps !== fps) return false;
    const probe = spawnSync('ffprobe', ['-v', 'error', '-of', 'json', '-show_streams', clipPath], { encoding: 'utf8', windowsHide: true });
    if (probe.status !== 0) return false;
    const v = JSON.parse(probe.stdout).streams?.find(s => s.codec_type === 'video');
    return v && v.width === width && v.height === height;
  } catch {
    return false;
  }
}

function encodeShotClip(shot,p3qa) {
  const file = path.join(out, shot.id + '.mp4');
  const count = Math.round(shot.seconds * fps);
  ffmpeg([
    '-framerate', String(fps),
    '-i', path.join(out, shot.id, '%06d.jpg'),
    '-frames:v', String(count),
    '-vf', 'scale=in_range=full:out_range=tv,format=yuv420p',
    '-c:v', 'libx264', '-crf', '16', '-movflags', '+faststart',
    file
  ]);
  fs.writeFileSync(
    path.join(out, shot.id + '.manifest.json'),
    JSON.stringify({ id: shot.id, p3qa, hash: shotHash(shot), width, height, fps, frames: count, completedAt: new Date().toISOString() }, null, 2)
  );
  return file;
}

const pendingJobs = [];
for (const job of jobs) {
  if (isShotResumable(job)) {
    console.log('[RESUME] skipped valid shot:', job.id);
    report.push({ id: job.id, p3qa:json(path.join(out,job.id+".manifest.json")).p3qa, resumed: true, frames: Math.round(fps * job.seconds), seconds: 0 });
  } else {
    pendingJobs.push(job);
  }
}

let browser = null;
async function render(shot) {
  const environment = reviewRoute(shot);
  const { page, gpu } = await openShot(browser, shot, width, height, { worlds: plan.worlds, vehicles: sharedVehicles });
  try {
    const first = performance.now();
    const count = Math.round(fps * shot.seconds);
    const frames = mode === 'grid' ? shot.samples : Array.from({ length: count }, (_, i) => ({ i, u: i / Math.max(1, count - 1) }));
    const folder = path.join(out, shot.id);
    fs.mkdirSync(folder, { recursive: true });
    for (const { i, u } of frames) {
      const t = mode === 'grid' ? Math.round(u * (count - 1)) / fps : i / fps;
      const check = !!environment && (mode === 'grid' || i % Math.ceil(fps / 2) === 0 || i === count - 1);
      const jpeg = await capture(page, t, Math.round(u * (count - 1)) / Math.max(1, count - 1), width, height, shot.offset || 0, check);
      fs.writeFileSync(path.join(folder, String(i).padStart(6, '0') + '.jpg'), jpeg);
      if (mode === 'grid') cells[i] = { jpeg: jpeg.toString('base64'), label: (shot.label || shot.id) + '   /   ' + t.toFixed(2) + ' s' };
    }
    if (environment) {
      const metrics = await page.evaluate(() => ({
        ...document.getElementById('world').contentWindow.districtStats,
        checks: window.sceneChecks
      }));
      Object.assign(environment, metrics);
      if(metrics.coverage?.empty.length)environment.warnings.push('Periksa sektor vegetasi kosong '+metrics.coverage.empty.slice(0,8).join(', '));
      if (metrics.checks.some(c => c.flat > 22)) environment.warnings.push('Banyak area datar, periksa lantai, kabut dan batas dunia');
      if (metrics.checks.some(c => c.repeated >= 4)) environment.warnings.push('Pola serupa, tinjau pengulangan');
      for (const warning of environment.warnings) console.warn(shot.id, warning);
    }
    const rawP3 = await collectP3Telemetry(page);
    const hasP3 = Object.keys(rawP3.vehicles).length || rawP3.interactions.length || rawP3.cabinSyncFrames;
    const p3qa = hasP3 ? analyzeP3Telemetry(shot.id, rawP3) : undefined;
    if (p3qa) {
      for (const w of p3qa.warnings) console.warn('[P3 QA]', shot.id, w.code, w.msg);
      for (const err of p3qa.issues) console.error('[P3 QA ISSUE]', shot.id, err.code, err.msg);
    }
    if (mode === 'clips') {
      fs.writeFileSync(path.join(out,shot.id+'.qa.json'), JSON.stringify({p3qa,environment},null,2));
      encodeShotClip(shot,p3qa);
    }
    report.push({ id: shot.id, gpu, frames: frames.length, seconds: (performance.now() - first) / 1000, environment, p3qa });
    console.log(shot.id, gpu, frames.length);
  } finally {
    await closeShot(page);
  }
}

async function drawGrid() {
  const page = await browser.newPage();
  const grid = await page.evaluate(async tiles => {
    const canvas = document.createElement('canvas');
    canvas.width = 1968; canvas.height = 848;
    const ctx = canvas.getContext('2d');
    ctx.fillStyle = '#121b1a'; ctx.fillRect(0, 0, canvas.width, canvas.height);
    ctx.fillStyle = '#ffda9d'; ctx.font = 'bold 21px Arial';
    for (const [i, tile] of tiles.entries()) {
      const img = new Image();
      img.src = 'data:image/jpeg;base64,' + tile.jpeg;
      await img.decode();
      const x = 12 + 652 * (i % 3), y = 12 + 418 * Math.floor(i / 3);
      ctx.drawImage(img, x, y, 640, 360);
      ctx.fillText(tile.label, x + 6, y + 393, 628);
    }
    return canvas.toDataURL('image/jpeg', .94);
  }, cells);
  fs.writeFileSync(path.join(out, 'grid.jpg'), Buffer.from(grid.split(',')[1], 'base64'));
  await page.close();
}

if (pendingJobs.length || mode === 'grid') {
  browser = await launch();
  try {
    for (let i = 0; i < pendingJobs.length; i += workers) {
      const results = await Promise.all(pendingJobs.slice(i, i + workers).map(shot => render(shot).catch(e => e)));
      const failure = results.find(result => result instanceof Error);
      if (failure) throw failure;
    }
    if (mode === 'grid') await drawGrid();
  } finally {
    await browser.close();
  }
}

const elapsed = (performance.now() - started) / 1000;
let avSync = null;

if (mode === 'clips') {
  const failed=report.filter(r=>r.p3qa?.ok===false);
  if(failed.length && !flags.has('--diagnostic')){
    fs.writeFileSync(path.join(out,'rejected.json'),JSON.stringify(failed,null,2));
    throw Error('QA gagal. Tinjau klip individu: '+failed.map(f=>f.id).join(', '));
  }
  // Concatenate full episode sequence if all plan clips exist, otherwise concat rendered subset
  const allClipsExist = plan.shots.every(s => {
    const manifest=path.join(out,s.id+'.manifest.json');
    if(!fs.existsSync(manifest)||!fs.existsSync(path.join(out,s.id+'.mp4')))return false;
    const m=json(manifest);
    return m.hash===shotHash(s)&&m.p3qa?.ok!==false;
  });
  const concatShots = allClipsExist ? plan.shots : shots;
  const list = path.join(out, 'clips.txt');
  fs.writeFileSync(list, concatShots.map(s => 'file ' + s.id + '.mp4').join('\n') + '\n');
  const silentSeq = path.join(out, 'sequence-video.mp4');
  const finalSeq = path.join(out, 'sequence.mp4');
  ffmpeg(['-f', 'concat', '-safe', '1', '-i', list, '-c', 'copy', '-movflags', '+faststart', silentSeq]);

  // Optional automatic VO + Ambient + SFX muxing when real audio is configured on plan.audio
  const voCfg = plan.audio?.vo || plan.vo?.path;
  if (voCfg && plan.audio?.mux !== false && concatShots.length===plan.shots.length) {
    const resolveAsset = p => {
      if (!p) return null;
      if (path.isAbsolute(p)) return p;
      const relPlan = path.resolve(path.dirname(planFile), p);
      if (fs.existsSync(relPlan)) return relPlan;
      return path.resolve(root, p);
    };
    const voPath = resolveAsset(voCfg);
    if (voPath && fs.existsSync(voPath)) {
      const ambientPath = resolveAsset(plan.audio?.ambient);
      const sfxFiles = (plan.audio?.sfx || []).map(s => ({ ...s, path: resolveAsset(s.path) })).filter(s => s.path && fs.existsSync(s.path));
      avSync = muxAudioToVideo({
        videoPath: silentSeq,
        preserveFrames: !!plan.directionReport,
        voPath,
        ambientPath,
        sfxFiles,
        outPath: finalSeq,
        voVolume: plan.audio?.voVolume ?? 1.0,
        ambientVolume: plan.audio?.ambientVolume ?? 0.22
      });
      if(plan.directionReport){
        const count=spawnSync('ffprobe',['-v','error','-select_streams','v:0','-show_entries','stream=nb_frames','-of','json',finalSeq],{encoding:'utf8',windowsHide:true});
        if(count.status!==0||Number(JSON.parse(count.stdout).streams[0].nb_frames)!==plan.directionReport.totalFrames||avSync.avDelta>1/fps)
          throw Error('Periksa jumlah frame atau sinkronisasi ekspor');
      }
      console.log('[VO MUX]', finalSeq, 'avDelta:', avSync.avDelta + 's', 'audio:', avSync.audioCodec);
    } else {
      fs.copyFileSync(silentSeq, finalSeq);
    }
  } else {
    fs.copyFileSync(silentSeq, finalSeq);
  }
}

fs.writeFileSync(
  path.join(out, mode + '.json'),
  JSON.stringify({ width, height, fps, workers, resume, elapsed, p3PlanCheck, p4DirectorCheck, p4ActingCheck, avSync, report }, null, 2)
);
