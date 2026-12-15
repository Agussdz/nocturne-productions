import assert from 'node:assert/strict';
import path from 'node:path';
import {root,json} from './bank.mjs';
import {resolveWorlds,landscape} from './landscape.mjs';
import {reviewRoute} from './world-review.mjs';

for(const file of ['uji-dunia','uji-telaga']){
  const plan=json(path.join(root,'assets',file+'.json'));
  resolveWorlds(plan);
  const signatures=new Map();
  for(const shot of plan.shots){
    const review=reviewRoute(shot);
    assert.deepEqual(review.warnings,[]);
    if(signatures.has(shot.world))assert.equal(signatures.get(shot.world),review.signature);
    signatures.set(shot.world,review.signature);
    const route=landscape(shot.landscape);
    for(let z=-route.half;z<=route.half;z+=.5){
      const x=route.center(z);
      assert.equal(route.elevation(x,z),route.grade(z));
      assert.ok(route.view(z).every(Number.isFinite));
      assert.ok(Math.abs(route.grade(z+.5)-route.grade(z))<.2);
    }
    for(const {x,z} of route.plots){
      assert.ok(Math.abs(x-route.center(z))>=shot.landscape.width/2+4);
      assert.ok(route.reserved(x,z));
    }
    if(shot.landscape.pond)assert.ok(route.elevation(-13,0)<0);
    if(shot.landscape.hotel)assert.equal(route.center(route.goal+4),route.hx);
    console.log(shot.id,review.signature,review.plots);
  }
}
const invalid={fps:30,worlds:{x:{width:0}},shots:[{id:'test',world:'x',seconds:2,travel:{start:0,end:-3}}]};
assert.throws(()=>resolveWorlds(invalid),/dimensi/);
invalid.worlds.x={length:80};
invalid.shots[0].travel.start=41;
assert.throws(()=>resolveWorlds(invalid),/keluar rute/);
