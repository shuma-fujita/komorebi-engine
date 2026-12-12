import test from 'node:test';
import assert from 'node:assert/strict';
import {LUNAR_REFLECTOR} from '../celestial/lunar-reflection.js';
import {solarSystemAt} from '../celestial/solar-system.js';
test('lunar material is independent of epoch and has no intrinsic emission',()=>{
 const a=solarSystemAt(0).moon,b=solarSystemAt(1e12).moon;
 assert.equal(a.reflector,LUNAR_REFLECTOR);assert.equal(b.reflector,a.reflector);
 assert.equal(a.reflector.radiusM,1737400);assert.equal(a.reflector.diffuseReflectance,.18);
 assert.ok(Object.isFrozen(a.reflector));assert.equal(a.emitter,undefined);
});
