import test from 'node:test';
import assert from 'node:assert/strict';
import {prepareDiscRadiance,DISC_RADIANCE_GLSL} from '../renderer/DiscRadiance.js';
import {SUN_FRAGMENT} from '../renderer/SunDisplay.js';
import {MOON_FRAGMENT} from '../renderer/MoonDisplay.js';
import {createRenderer} from '../renderer/RendererFactory.js';
test('disc radiance input is immutable and optional in A/B',async()=>{
 const input={sun:[10,9,8],moon:[.2,.3,.4]};
 for(const type of ['A','B']){
  const r=await createRenderer(type,{profile:'mesh'});r.setDiscRadiance(input);
  assert.deepEqual(r.discRadiance,input);assert.ok(Object.isFrozen(r.discRadiance.sun));
  assert.throws(()=>r.setDiscRadiance({sun:[-1,1,1],moon:[1,1,1]}));
  r.setDiscRadiance(null);assert.equal(r.discRadiance,null);
 }
 assert.equal(prepareDiscRadiance(null),null);
});
test('both disc shaders share radiance transfer and moon uses surface incidence',()=>{
 assert.match(DISC_RADIANCE_GLSL,/uDiscRadiance\*skyLightTransfer\(d\)\*reflection/);
 assert.match(SUN_FRAGMENT,/physicalDiscRgb\(core,1.0\)/);
 assert.match(MOON_FRAGMENT,/physicalDiscRgb\(1.0,reflected\)/);
});
