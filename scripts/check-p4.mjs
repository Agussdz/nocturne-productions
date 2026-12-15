// Automated Unit & Negative Verification Suite for P4:
// Narrative Intelligence, VO Sync, Cinematic Director, Character Acting, Horror Direction, & QA Suite.

import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { spawnSync } from 'node:child_process';
import { analyzeNarrative, validateNarrative, formatStage1Brief } from './narrative.mjs';
import { buildVoTimeline, deriveSyncTracks, parseSubtitles } from './vo-sync.mjs';
import { SHOT_GRAMMAR, composeShotCamera, decomposeActionSequence, enforce2DViewSafety, directEpisodePlan, auditDirectorGrammar } from './director.mjs';
import { evaluateActorActing, auditActingDensity } from './acting.mjs';
import { evaluateHorrorEffects } from './horror.mjs';
import { auditTexts, auditPlanQuality } from './qa-suite.mjs';

// 1. Narrative Intelligence: characters, ghost->humanIdentity, causality, hiddenInfo, Tahap 1 brief
const story = analyzeNarrative({
  title: 'Pintu Kamar 304',
  cast: [
    { id: 'DINA', name: 'Dina', tier: 'protagonist', role: 'Tamu hotel', heightMeters: 1.66 },
    { id: 'SATPAM', name: 'Pak Budi', tier: 'supporting', role: 'Satpam malam', heightMeters: 1.74 },
    { id: 'RINA_ARWAH', name: 'Sosok Rina', tier: 'ghost', role: 'Arwah penunggu', humanIdentity: 'Rina — tamu kamar 304 tahun 1984' }
  ],
  supernaturalRules: ['Pintu kamar 304 terbuka sendiri setiap pukul 03:13', 'Lampu lorong mati sebelum sosok muncul'],
  hiddenInfo: ['Rina sudah meninggal sejak 1984'],
  beats: [
    { id: 'B01', text: 'Malam itu kabut tebal menyelimuti lorong hotel tua.', locationName: 'lorong hotel', emotion: 'uneasy', clue: 'Jam dinding berhenti di 03:13' },
    { id: 'B02', text: 'Dina melangkah pelan sambil memeriksa ponselnya yang kehilangan sinyal.', locationName: 'lorong hotel', props: ['smartphone'], emotion: 'curious' },
    { id: 'B03', text: 'Tiba-tiba lampu lorong berkedip dan pintu kamar 304 terbuka perlahan.', locationName: 'lorong hotel', props: ['door'], emotion: 'dread', supernaturalRule: 'Pintu kamar 304 terbuka sendiri setiap pukul 03:13' },
    { id: 'B04', text: 'Bayangan sosok itu melintas di ujung koridor sebelum muncul di hadapannya!', locationName: 'lorong hotel', emotion: 'shock', isClimax: true, isTwist: true, revealsToAudience: ['Rina sudah meninggal sejak 1984'] }
  ]
});
assert.equal(story.protagonists.length, 1);
assert.equal(story.ghosts.length, 1);
assert.ok(story.ghosts[0].humanIdentity.includes('1984'));
assert.equal(story.locations[0].studio, 'interior-anthology', 'Harus memilih studio interior berdetail tinggi, bukan nocturne-317');
assert.equal(validateNarrative(story).ok, true);
const brief = formatStage1Brief(story);
assert.ok(brief.includes('Tahap 1') && brief.includes('Pintu Kamar 304'));

// 2. VO Synchronization: strict anti-fake-timestamp policy + real WAV silence/phrase alignment!
const noAudio = buildVoTimeline({ transcript: 'Malam itu sunyi. Pintu terbuka pelan.' });
assert.equal(noAudio.audioAvailable, false);
assert.equal(noAudio.words.length, 0, 'Dilarang membuat word timestamp palsu saat audio belum tersedia');
assert.equal(noAudio.timingSource, 'estimated_no_audio');
assert.throws(() => buildVoTimeline({ transcript: 'Halo.', requireAudio: true }), /Audio VO belum tersedia/);

// Generate a real synthetic speech-cadence WAV fixture (3 spoken bursts separated by real silence pauses) in temp dir
const tmpWav = path.join(os.tmpdir(), 'nocturne-p4-vo-test.wav');
const gen = spawnSync('ffmpeg', [
  '-v', 'error', '-y',
  '-f', 'lavfi', '-i', 'sine=frequency=210:duration=1.6',
  '-f', 'lavfi', '-i', 'anullsrc=r=48000:cl=mono:d=0.6',
  '-f', 'lavfi', '-i', 'sine=frequency=185:duration=1.8',
  '-f', 'lavfi', '-i', 'anullsrc=r=48000:cl=mono:d=1.1',
  '-f', 'lavfi', '-i', 'sine=frequency=240:duration=1.5',
  '-filter_complex', '[0:a][1:a][2:a][3:a][4:a]concat=n=5:v=0:a=1[out]',
  '-map', '[out]', '-ar', '48000', '-ac', '1', tmpWav
], { windowsHide: true });
assert.equal(gen.status, 0, 'FFmpeg gagal membuat WAV uji');

const realVo = buildVoTimeline({
  audioPath: tmpWav,
  transcript: [
    'Malam itu kabut menyelimuti lorong gelap.',
    'Tiba-tiba lampu mati dan pintu berderit.',
    'Bayangan arwah menatap dari ujung koridor!'
  ]
});
assert.equal(realVo.audioAvailable, true);
assert.equal(realVo.timingSource, 'audio_silence_aligned');
assert.ok(Math.abs(realVo.duration - 6.6) < 0.15);
assert.equal(realVo.speechSegments.length, 3, 'Harus mendeteksi tepat 3 segmen ucapan nyata');
assert.equal(realVo.pauses.length, 2, 'Harus mendeteksi tepat 2 jeda nyata');
assert.equal(realVo.pauses[1].kind, 'suspense', 'Jeda 1.1 detik harus terklasifikasi sebagai suspens');
assert.ok(realVo.words.length >= 16);

const syncTracks = deriveSyncTracks(realVo, { fps: 30 });
assert.equal(syncTracks.synced, true);
assert.ok(syncTracks.mouthTrack.length >= 16);
assert.ok(syncTracks.visualCues.some(c => c.kind === 'lampFlicker'));
assert.ok(syncTracks.visualCues.some(c => c.kind === 'creakDoor'));

// Verify SRT parser
const srtCues = parseSubtitles('1\n00:00:00,000 --> 00:00:02,100\nLangkah terdengar di luar.\n\n2\n00:00:02,500 --> 00:00:04,800\nPintu bergerak sendiri.');
assert.equal(srtCues.length, 2);
assert.equal(srtCues[1].start, 2.5);
fs.rmSync(tmpWav, { force: true });

// 3. Cinematic Shot Director: 17 shot types, action decomposition, 2D anti-flatness guard
assert.equal(Object.keys(SHOT_GRAMMAR).length, 17, 'Harus menyediakan seluruh 17 jenis shot sinematik');
const runSeq = decomposeActionSequence('runToHouse', 18);
assert.equal(runSeq.length, 6, 'Aksi berlari 18 dtk harus dipecah menjadi 6 shot bervariasi (bukan 1 wide shot monoton)');
assert.ok(runSeq.every(s => s.seconds >= 2.0 && s.seconds <= 5.5), 'Ritme shot harus dalam rentang 2-5.5 detik');
assert.ok(runSeq.some(s => s.shotType === 'overTheShoulder') && runSeq.some(s => s.shotType === 'tracking') && runSeq.some(s => s.shotType === 'lowAngle') && runSeq.some(s => s.shotType === 'closeUp') && runSeq.some(s => s.shotType === 'pov') && runSeq.some(s => s.shotType === 'insert'));

const camRack = composeShotCamera('rackFocus', [0, 0, 0], { yaw: 0.2 });
assert.equal(camRack.rackFocus.enabled, true);

const dangerousOrbit = { id: 'bad_orbit', seconds: 3, from: [0, 1.4, 0, 0, 0.1, 3], to: [0, 1.4, 0, 2.8, 0.1, 3], actors: [{ castId: 'DINA' }] };
const guarded = enforce2DViewSafety(dangerousOrbit);
assert.ok(Math.abs(guarded.shot.to[3] - guarded.shot.from[3]) <= 0.43, 'Orbit 2D harus dibatasi agar karakter tidak gepeng');
assert.equal(auditDirectorGrammar({ shots: [dangerousOrbit] }).ok, false, 'Audit director harus menolak orbit 360/160 deg di sekitar 2D actor');

const epPlan = directEpisodePlan(story, realVo);
assert.ok(epPlan.shots.length >= 4);

// 4. Character Acting Engine: blink, gaze, breath, shock recoil, VO lip-sync vs silence!
const actingSpec = {
  seed: 5,
  emotion: 'uneasy',
  mouthTrack: [{ start: 1.0, end: 1.8, word: 'berhenti', intensity: 0.9 }],
  cues: [
    { at: 0, emotion: 'uneasy', gazeX: -0.2 },
    { at: 2.2, emotion: 'shock', gazeX: 0.6, recoil: 1.0 }
  ]
};
const aSilent = evaluateActorActing(actingSpec, 0.4, 0.4);
const aSpeaking = evaluateActorActing(actingSpec, 1.35, 1.35);
const aShock = evaluateActorActing(actingSpec, 2.35, 2.35);
assert.equal(aSilent.talkOpen, 0, 'Mulut harus tertutup saat jeda hening');
assert.ok(aSpeaking.talkOpen > 0.2, 'Mulut harus bergerak saat kata VO aktif');
assert.ok(aShock.shock > 0.4 && aShock.browY > 2.5, 'Shock cue harus memicu reaksi wajah & alis');

// Verify stillHorror inhibits blinking intentionally
const stillPose = evaluateActorActing({ emotion: 'stillHorror', intentionalStillness: true }, 0.05, 0.05);
assert.ok(stillPose.eyeOpen > 1.15);

const blankAudit = auditActingDensity({ shots: [{ id: 'blank', seconds: 4, actors: [{ castId: 'A', sceneStart: 'front' }] }] });
assert.ok(blankAudit.warnings.some(w => w.code === 'BLANK_EXPRESSION'));

// 5. Horror Direction Engine: lamp flicker blackout, autonomous door creep, fog surge, shadow reveal
const hSpec = {
  lampFlicker: { start: 0, end: 3, blackoutAt: 1.5, blackoutDuration: 0.3 },
  creakDoor: { prop: 'pintu', start: 0.5, duration: 2.0, from: 0, to: 0.7 },
  fogSurge: { start: 0, duration: 2.5, targetMult: 2.4 },
  shadowReveal: { start: 0.2, duration: 2.0 },
  rackFocus: { shiftAt: 1.2, duration: 0.6 }
};
const hBlack = evaluateHorrorEffects(hSpec, 1.6);
assert.equal(hBlack.blackout, true);
assert.ok(hBlack.lampMult <= 0.05);
assert.ok(hBlack.doorOpen.value > 0.2);
assert.ok(hBlack.fogMult > 1.4);
assert.ok(hBlack.shadowRevealProgress > 0.6);
assert.ok(hBlack.rackFocus.pull > 0.5);

// 6. QA Suite Text & Plan checks (negative test for placeholder text + mojibake)
const badTxt = auditTexts({
  shots: [{ id: 't1', screens: [{ key: 's1', headline: 'TODO isi berita nanti Ã©' }] }]
});
assert.equal(badTxt.ok, false);
assert.ok(badTxt.issues.some(i => i.code === 'PLACEHOLDER_TEXT'));
assert.ok(badTxt.issues.some(i => i.code === 'MOJIBAKE_TEXT'));

const badDepth = auditPlanQuality({
  fps: 30,
  shots: [{ id: 'z1', seconds: 4, near: 0.01, far: 200, from: [0, 1, 0, 0, 0, 3], to: [0, 1, 0, 0, 0, 3], actors: [{ castId: 'A', at: [0, 0, 0] }] }]
});
assert.ok(badDepth.warnings.some(w => w.code === 'ZFIGHT_NEAR_PLANE'));
assert.ok(badDepth.warnings.some(w => w.code === 'STATIC_CAMERA'));

console.log('ALL P4 UNIT, SYNC, DIRECTOR, ACTING, HORROR & QA CHECKS PASSED');
