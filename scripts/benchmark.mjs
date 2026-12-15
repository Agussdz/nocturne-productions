import {prepareDirection} from './direction-plan.mjs';
// P4 RTX 4060 Parallel Worker Benchmark & Cross-Worker Determinism Verifier.
// Benchmarks 1, 2, 4, 6 workers on a heavy 1080p multi-shot scene, monitors real GPU VRAM
// via nvidia-smi, and verifies cross-worker frame consistency (worker 0 vs worker N).
//
// CLI: node scripts/benchmark.mjs <plan.json> <outDir> [workers=1,2,4,6] [width=1920]

import fs from 'node:fs';
import path from 'node:path';
import { spawn, spawnSync, execSync } from 'node:child_process';
import { launch, json } from './bank.mjs';
import { openShot, closeShot, capture } from './studio.mjs';
import { resolveWorlds } from './landscape.mjs';

const [planFile, outDir, workersCsv = '1,2,4,6', widthArg = '1920'] = process.argv.slice(2);
if (!planFile || !outDir) {
  throw Error('Pemakaian: node scripts/benchmark.mjs <plan.json> <outDir> [workers=1,2,4,6] [width=1920]');
}

const width = Number(widthArg);
const height = Math.round(width * 9 / 16);
const workerCounts = workersCsv.split(',').map(Number).filter(n => Number.isInteger(n) && n >= 1 && n <= 12);
fs.mkdirSync(outDir, { recursive: true });

function queryGpu() {
  try {
    const out = execSync(
      'nvidia-smi --query-gpu=name,memory.used,memory.total,utilization.gpu --format=csv,noheader,nounits',
      { encoding: 'utf8', windowsHide: true }
    ).trim().split('\n')[0];
    const [name, used, total, util] = out.split(',').map(s => s.trim());
    return { name, vramUsedMiB: Number(used), vramTotalMiB: Number(total), gpuUtilPct: Number(util) };
  } catch {
    return null;
  }
}

function runAsync(cmd, args) {
  return new Promise(resolve => {
    let stdout = '', stderr = '';
    const child = spawn(cmd, args, { windowsHide: true });
    child.stdout.on('data', d => { stdout += d.toString(); });
    child.stderr.on('data', d => { stderr += d.toString(); });
    child.on('close', status => resolve({ status, stdout, stderr }));
  });
}

// 1. Run parallel worker sweeps via real render.mjs probe (async so live VRAM & GPU util polling works!)
const gpuBaseline = queryGpu();
const sweeps = [];

for (const w of workerCounts) {
  const runDir = path.join(outDir, `w${w}`);
  let peakVram = gpuBaseline?.vramUsedMiB || 0;
  let peakUtil = 0;
  const poller = setInterval(() => {
    const g = queryGpu();
    if (g) {
      if (g.vramUsedMiB > peakVram) peakVram = g.vramUsedMiB;
      if (g.gpuUtilPct > peakUtil) peakUtil = g.gpuUtilPct;
    }
  }, 500);

  const t0 = performance.now();
  const res = await runAsync('node', ['scripts/render.mjs', 'probe', planFile, runDir, String(w), String(width)]);
  clearInterval(poller);
  const wallSec = +((performance.now() - t0) / 1000).toFixed(2);
  const gEnd = queryGpu();
  if (gEnd) {
    if (gEnd.vramUsedMiB > peakVram) peakVram = gEnd.vramUsedMiB;
    if (gEnd.gpuUtilPct > peakUtil) peakUtil = gEnd.gpuUtilPct;
  }

  if (res.status !== 0) {
    sweeps.push({ workers: w, ok: false, wallSec, error: (res.stderr || res.stdout || '').slice(0, 300) });
    continue;
  }
  const probeJson = json(path.join(runDir, 'probe.json'));
  const totalFrames = probeJson.report.reduce((s, r) => s + r.frames, 0);
  const effectiveFps = +(totalFrames / Math.max(0.01, wallSec)).toFixed(2);
  sweeps.push({
    workers: w,
    ok: true,
    totalFrames,
    wallSec,
    effectiveFps,
    peakVramMiB: peakVram,
    peakGpuUtilPct: peakUtil,
    gpu: probeJson.report[0]?.gpu || gpuBaseline?.name || 'unknown'
  });
  console.log(`[BENCH] workers=${w} | frames=${totalFrames} | wall=${wallSec}s | fps=${effectiveFps} | peakVRAM=${peakVram} MiB | peakGPU=${peakUtil}%`);
}

// 2. Cross-Worker Determinism Check: render the exact same heavy frame on two independent worker pages
const plan = prepareDirection(json(planFile),path.dirname(path.resolve(planFile)));
resolveWorlds(plan);
const sharedVehicles = new Map();
for (const v of (plan.vehicles || [])) if (v.id) sharedVehicles.set(v.id, v);
for (const s of plan.shots) for (const v of (s.vehicles || [])) if (v.id && !sharedVehicles.has(v.id)) sharedVehicles.set(v.id, v);
const testShot = plan.shots[0];

const browser = await launch();
let crossWorkerDelta = null;
let crossWorkerDeterministic = false;
try {
  const [a, b] = await Promise.all([
    openShot(browser, testShot, 640, 360, { worlds: plan.worlds, vehicles: sharedVehicles }),
    openShot(browser, testShot, 640, 360, { worlds: plan.worlds, vehicles: sharedVehicles })
  ]);
  const [bufA, bufB] = await Promise.all([
    capture(a.page, 1.0, 0.5, 640, 360, testShot.offset || 0, false),
    capture(b.page, 1.0, 0.5, 640, 360, testShot.offset || 0, false)
  ]);
  await Promise.all([closeShot(a.page), closeShot(b.page)]);

  const fA = path.join(outDir, 'det-w0.jpg');
  const fB = path.join(outDir, 'det-w1.jpg');
  fs.writeFileSync(fA, bufA);
  fs.writeFileSync(fB, bufB);

  // Decode both to raw RGB and compute exact pixel Mean Absolute Difference (MAD)
  const rawA = spawnSync('ffmpeg', ['-v', 'error', '-i', fA, '-pix_fmt', 'rgb24', '-f', 'rawvideo', 'pipe:1'], { maxBuffer: 16 * 1024 * 1024, windowsHide: true }).stdout;
  const rawB = spawnSync('ffmpeg', ['-v', 'error', '-i', fB, '-pix_fmt', 'rgb24', '-f', 'rawvideo', 'pipe:1'], { maxBuffer: 16 * 1024 * 1024, windowsHide: true }).stdout;
  let diff = 0;
  for (let i = 0; i < rawA.length; i++) diff += Math.abs(rawA[i] - rawB[i]);
  crossWorkerDelta = +(diff / Math.max(1, rawA.length)).toFixed(4);
  crossWorkerDeterministic = crossWorkerDelta <= 0.25;
  console.log(`[DETERMINISM] worker0 vs worker1 MAD = ${crossWorkerDelta} (pass=${crossWorkerDeterministic})`);
} finally {
  await browser.close();
}

const okSweeps = sweeps.filter(s => s.ok);
const best = okSweeps.slice().sort((a, b) => b.effectiveFps - a.effectiveFps)[0] || null;
const summary = {
  plan: path.resolve(planFile),
  resolution: `${width}x${height}`,
  gpuBaseline,
  sweeps,
  recommendedWorkers: best?.workers ?? 4,
  bestEffectiveFps: best?.effectiveFps ?? 0,
  crossWorkerDelta,
  crossWorkerDeterministic
};
fs.writeFileSync(path.join(outDir, 'benchmark.json'), JSON.stringify(summary, null, 2));
console.log('BENCHMARK SUMMARY:', JSON.stringify({
  recommendedWorkers: summary.recommendedWorkers,
  bestEffectiveFps: summary.bestEffectiveFps,
  crossWorkerDelta: summary.crossWorkerDelta,
  crossWorkerDeterministic: summary.crossWorkerDeterministic
}));
