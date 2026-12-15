import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {expandJourneys} from './journeys.mjs';
import {analyzeP3Telemetry} from './interaction-qa.mjs';
const plan = JSON.parse(readFileSync(new URL('../assets/uji-p5.json',import.meta.url)));
const invalid = structuredClone(plan);
invalid.shots[1].actors.pop();
assert.throws(()=>expandJourneys(invalid),/penumpang/);
plan.shots.push({journey:'keluarga',seconds:2});
expandJourneys(plan);
assert.deepEqual(plan.shots.at(-1).actors.map(a=>a.castId),['IBU']);
assert.equal(plan.shots[3].vehicles[0].color,plan.shots[4].vehicles[0].color);
for (const [contactError,screenError,ok] of [[.011,1,false],[.009,9,false],[.009,1,true]]) {
  const interactions=[{action:'toggleSwitch',contactActive:true,contactError,screenError}];
  assert.equal(analyzeP3Telemetry('sakelar',{interactions}).ok,ok);
}
console.log('P5 journey, cabin, cast, switch and projection tests passed');
