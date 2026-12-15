import assert from 'node:assert/strict';
import {fileURLToPath} from 'node:url';
import {readFileSync} from 'node:fs';
import {directEpisodePlan,decomposeActionSequence} from './director.mjs';
import {auditContinuity,prepareDirection} from './direction-plan.mjs';
const assets=fileURLToPath(new URL('../assets/',import.meta.url));
const beats=['Ia berhenti.','Menoleh.','Sunyi.','Lalu terdengar ketukan.'].map((text,i)=>({text,id:'B'+i}));
const audio={audioAvailable:true,duration:4,phrases:beats.map((b,i)=>({start:i,end:i+1}))};
const short=directEpisodePlan({beats},audio);
assert.equal(short.totalFrames,120);
assert.equal(short.shots.length,2);
assert.deepEqual(short.shots.flatMap(s=>s.beatIds),beats.map(b=>b.id));
for(const text of ['Lift naik.','Ia berlari menuju rumah.','Langit memerah.']){
  const long=directEpisodePlan({beats:[{id:'A',text}]},{audioAvailable:true,duration:20,phrases:[{start:0,end:20}]});
  assert.equal(long.totalFrames,600);
  assert.ok(new Set(long.shots.map(s=>s.shotType)).size>=3);
  assert.doesNotMatch(JSON.stringify(long),/pintu|ketukan|lorong|hantu/);
}
assert.ok(Math.abs(decomposeActionSequence('lift',1).reduce((n,s)=>n+s.seconds,0)-1)<1e-8);
for(const fps of [24,25,30,60]){
  const n=357,items=Array.from({length:n},(_,i)=>({id:String(i),text:'Ia menunggu.'}));
  const result=directEpisodePlan({beats:items},{audioAvailable:true,duration:n*1.317,phrases:items.map((_,i)=>({start:i*1.317}))},{fps});
  assert.equal(result.shots.reduce((n,s)=>n+s.frames,0),Math.round(n*1.317*fps));
}
const axis=[[0,0],[1,0]];
assert.throws(()=>auditContinuity([0,Math.PI].map(yaw=>({continuity:{axis},from:[0,0,0,yaw,0,2]}))));
assert.throws(()=>auditContinuity([{continuity:{requires:{door:'open'}}}]));
const plan=JSON.parse(readFileSync(assets+'uji-p6.json'));
plan.direction.scenes.B3.horror.lampFlicker.word='lampu';
plan.direction.story.beats[2].speaker='DINA';
const prepared=prepareDirection(plan,assets);
assert.equal(prepared.shots.length,6);
assert.ok(prepared.shots[2].actors[0].acting.mouthTrack.length);
assert.ok(prepared.shots[2].horror.lampFlicker.start>0);
assert.equal(prepared.shots[1].actors[0].acting.mouthTrack,undefined);
console.log(short.totalFrames,prepared.directionReport.totalFrames,prepared.directionReport.warnings);

