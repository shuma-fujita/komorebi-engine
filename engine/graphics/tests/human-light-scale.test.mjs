import test from 'node:test';
import assert from 'node:assert/strict';
import {humanLightScale,HUMAN_LIGHT_PARAMETERS as p} from '../renderer/HumanLightScale.js';
const white=[29.618516908101547,26.09051548400554,13.848205575546867];
test('reference matches research and retains environmental contrast',()=>{
 const day=humanLightScale(white);
 assert.ok(Math.abs(day.gain-.03852573743719306)<1e-12);
 assert.equal(day.cone,1);
 let previous=day;
 for(let i=1;i<=7;i++){
  const next=humanLightScale(white.map(v=>v*10**(-i)));
  assert.ok(next.gain>previous.gain);
  assert.ok(next.gain<previous.gain*10);
  assert.ok(next.cone<=previous.cone);
  previous=next;
 }
});
test('finite bounded state including zero illumination',()=>{
 for(const k of [0,1e-20,1e-9,1e-6,1,1e6,1e20]){
  const s=humanLightScale(white.map(v=>v*k));
  assert.ok([s.cd,s.cone,s.gain,...s.factors].every(Number.isFinite));
  assert.ok(s.gain>0&&s.gain<=p.maxGain&&s.cone>=0&&s.cone<=1);
 }
 const dark=humanLightScale([0,0,0]);
 assert.equal(dark.cd,0);assert.equal(dark.cone,0);assert.deepEqual(dark.factors,[1,1,1]);
});
test('neutral illumination preserves color and invalid data is rejected',()=>{
 assert.deepEqual(humanLightScale([2,2,2]).factors,[1,1,1]);
 for(const bad of [null,[],[1,2],[1,-1,2],[1,NaN,2],[1,Infinity,2],[1e308,1e308,1e308]])assert.throws(()=>humanLightScale(bad),RangeError);
});
