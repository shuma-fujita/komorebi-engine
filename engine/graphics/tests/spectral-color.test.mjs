import test from 'node:test';
import assert from 'node:assert/strict';
import {cieMatching,createSpectralIntegrator,xyzToLinearRgb,clipNegativeRgb} from '../renderer/SpectralColor.js';
test('observer weights are precomputed and spectral integration is linear',()=>{
 const q=createSpectralIntegrator(),a=q.integrate(()=>1e9),b=q.integrate(()=>2e9);
 assert.deepEqual(b,a.map(v=>2*v));assert.deepEqual(q.integrate(()=>0),[0,0,0]);
 assert.ok(Object.isFrozen(q.samples[0].weights));
 assert.ok(cieMatching(550)[1]>cieMatching(440)[1]);
 assert.throws(()=>q.integrate(()=>-1));
});
test('XYZ conversion preserves linearity and explicitly clips out of gamut',()=>{
 const rgb=xyzToLinearRgb([.95047,1,1.08883]);
 assert.ok(rgb.every(v=>Math.abs(v-1)<.001));
 assert.deepEqual(clipNegativeRgb([-1,2,3]),[0,2,3]);
});
