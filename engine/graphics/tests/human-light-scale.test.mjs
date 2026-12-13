import test from 'node:test';
import assert from 'node:assert/strict';
import {humanLightScale} from '../renderer/HumanLightScale.js';
test('display calibration is independent of environmental illumination and chromaticity',()=>{
 const reference=humanLightScale([30,26,14]);
 for(const k of [0,1e-20,1e-9,1e-6,1,1e6,1e20]){
  const s=humanLightScale([30*k,26*k,14*k]);
  assert.equal(s.gain,reference.gain);
  assert.ok(Number.isFinite(s.cd)&&s.gain>0);
  assert.equal(s.cone,1);
  assert.deepEqual(s.factors,[1,1,1]);
 }
 assert.equal(humanLightScale([0,0,0]).cd,0);
 assert.equal(humanLightScale([0,1,0]).gain,reference.gain);
 for(const bad of [null,[],[1,2],[1,-1,2],[1,NaN,2],[1,Infinity,2],[1e308,1e308,1e308]])assert.throws(()=>humanLightScale(bad),RangeError);
});
