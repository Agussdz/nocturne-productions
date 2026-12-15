import assert from 'node:assert/strict';
import path from 'node:path';
import {root,json} from './bank.mjs';
import {landscape,resolveWorlds} from './landscape.mjs';
import {evaluateVehicleKinematics} from './vehicles.mjs';
import {evaluatePhaseEnvelope} from './interaction.mjs';
import {computeSyncedWorldCameras} from './cabin-sync.mjs';
import {checkP3Plan,analyzeP3Telemetry} from './interaction-qa.mjs';
import {patchStudioLookDev} from './lookdev.mjs';
import fs from 'node:fs';
import {bank} from './bank.mjs';

// 1. Validate vehicle kinematics (car + motorcycle) along curved sloped route
const worldSpec={length:104,width:5.8,curve:3.7,climb:7,seed:213,trees:1.2,
  hotel:{name:'WISMA KEMUNING',bays:7,floors:2,tower:true},settings:{hour:18.4,fog:54}};
const route=landscape(worldSpec);

const carSpec={id:'mpv',type:'car',style:'mpv',startZ:34,endZ:-10,lane:1.1,duration:6,profile:'cruise',headlights:'high'};
const k0=evaluateVehicleKinematics(carSpec,route,0.2);
const k1=evaluateVehicleKinematics(carSpec,route,3.0);
const k2=evaluateVehicleKinematics(carSpec,route,5.5);
assert.ok(k1.distance>k0.distance+10,'Mobil harus maju sepanjang rute');
assert.ok(Math.abs(k1.wheelAngle-k1.distance/k1.wheelRadius)<0.001,'Putaran roda mobil harus = jarak/jari-jari');
assert.ok(Math.abs(k1.steerAngle)>0.005,'Roda kemudi mobil harus mengikuti kelokan rute');
assert.ok(k2.y>k0.y,'Elevasi mobil harus mengikuti tanjakan');

// 2. Validate motorcycle lean + stop foot drop
const motoSpec={id:'motor1',type:'motorcycle',style:'bebek',startZ:26,endZ:-4,lane:-1.0,duration:4,profile:'stop',headlights:'low'};
const mMid=evaluateVehicleKinematics(motoSpec,route,1.0);
const mEnd=evaluateVehicleKinematics(motoSpec,route,3.95);
assert.ok(mMid.speed>2,'Motor harus melaju di awal');
assert.ok(Math.abs(mMid.roll)>0.005,'Motor harus miring mengikuti tikungan saat melaju');
assert.ok(mEnd.speed<0.3,'Motor harus berhenti halus di akhir');
assert.ok(mEnd.stopFootDrop>0.75,'Kaki pengendara motor harus turun saat berhenti');
assert.ok(mEnd.brake===true,'Lampu rem harus menyala saat berhenti');

// 3. Validate cabin-exterior camera continuity math
const sync=computeSyncedWorldCameras(carSpec,worldSpec,{pos:[0,1.3,1.25],rot:[-0.08,0,0],fov:72},2.5);
assert.equal(sync.frontPose.length,6);
assert.equal(sync.rearPose.length,6);
assert.ok(sync.frontPose.every(Number.isFinite));
assert.ok(sync.rearPose.every(Number.isFinite));
assert.ok(Math.abs(sync.rearPose[3]-(sync.frontPose[3]+Math.PI))<0.001,'Spion harus menghadap tepat ke belakang');

// 4. Validate 6-phase interaction envelope order
const interSpec={start:0.5,duration:2.5};
const phases=[0.6,1.0,1.45,2.0,2.5,2.9].map(t=>evaluatePhaseEnvelope(interSpec,t).phase);
assert.deepEqual(phases,['attention','preparation','motion','contact','response','reaction'],
  'Urutan 6 fase interaksi harus tepat: '+phases.join(' -> '));

// 5. Validate P3 test plans pass all static checks
for(const file of ['uji-kendaraan','uji-interaksi','uji-interaksi-lengkap']){
  const plan=json(path.join(root,'assets',file+'.json'));
  resolveWorlds(plan);
  const qa=checkP3Plan(plan);
  assert.equal(qa.ok,true,`Plan ${file} gagal P3 QA: ${JSON.stringify(qa.issues)}`);
  console.log('P3 plan OK:',file,'warnings:',qa.warnings.length);
}

// 5b. Validate global LookDev hatch elimination covers ALL 22 studios on ALL surfaces (zero filteredHatch remaining!)
const envDir=path.join(bank,'2. Environtment Studio');
let patchedStudios=0;
for(const file of fs.readdirSync(envDir).filter(f=>f.endsWith('.html'))){
  const raw=fs.readFileSync(path.join(envDir,file),'utf8');
  if(!raw.includes('filteredHatch'))continue;
  const out=patchStudioLookDev(raw);
  assert.ok(out.includes('outgoingLight*=1.-shade*.05;'),`Patch lookdev gagal pada ${file}`);
  assert.ok(!/outgoingLight\*=1\.-etchInk[^;]*filteredHatch;/.test(out),`Masih ada garis ////// filteredHatch tersisa pada ${file}`);
  patchedStudios++;
}
assert.equal(patchedStudios,22,'Harus mencakup seluruh 22 studio berarsiran');
console.log('Global LookDev ALL-surface hatch removal & shadow patch verified across',patchedStudios,'studios');

// 6. Negative QA checks: detect off-road vehicle, static wheel, bad seat, bad timing
const badPlan={fps:30,worlds:{w:{length:80,width:5,curve:1,climb:0,seed:5}},
  shots:[{id:'off',world:'w',seconds:2,from:[0,2,0,0,0,10],
    vehicles:[{id:'badcar',type:'car',startZ:10,endZ:-10,lane:5.5,duration:2}]}]};
resolveWorlds(badPlan);
const badQa=checkP3Plan(badPlan);
assert.equal(badQa.ok,false,'QA harus menolak kendaraan keluar jalur');
assert.ok(badQa.issues.some(i=>i.code==='VEHICLE_OFF_ROAD'));

const badRuntime=analyzeP3Telemetry('test',{
  vehicles:{v1:[
    {t:0,x:0,y:0,z:10,wheelAngle:0,wheelRadius:0.36,laneOffset:0.2},
    {t:1,x:0,y:0,z:5,wheelAngle:0,wheelRadius:0.36,laneOffset:0.2}
  ]},
  interactions:[{t:1,id:'door1',action:'openDoor',contactActive:true,contactError:0.6,seatError:0.5,timingDelta:0.4}],
  feet:{A1:[{t:0,x:1,y:0,z:1,planted:true,moving:false},{t:1,x:1.3,y:0,z:1,planted:true,moving:false}]}
});
assert.equal(badRuntime.ok,false);
assert.ok(badRuntime.issues.some(i=>i.code==='WHEEL_STATIC'));
assert.ok(badRuntime.issues.some(i=>i.code==='SEAT_POSTURE'));
assert.ok(badRuntime.issues.some(i=>i.code==='RESPONSE_TIMING'));
assert.ok(badRuntime.warnings.some(w=>w.code==='FLOATING_HAND'));
assert.ok(badRuntime.warnings.some(w=>w.code==='FOOT_SLIDE'));

console.log('ALL P3 UNIT & QA CHECKS PASSED');
