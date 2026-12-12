import test from 'node:test';
import assert from 'node:assert/strict';
import {EARTH_CLEAR_ATMOSPHERE as a} from '../celestial/earth-atmosphere.js';
test('reference atmosphere is immutable and contains physical coefficients',()=>{
 assert.equal(a.topHeightM,100000);
 assert.equal(a.components.length,3);
 assert.ok(Object.isFrozen(a.components[2].absorption.samples[0]));
 assert.equal(a.components[0].density.scaleHeightM,8000);
 assert.equal(a.components[1].density.scaleHeightM,1200);
 assert.ok(a.components.every(c=>Object.isFrozen(c)&&Object.isFrozen(c.density)));
});
