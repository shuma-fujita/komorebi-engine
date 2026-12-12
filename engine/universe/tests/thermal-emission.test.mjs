import test from 'node:test';
import assert from 'node:assert/strict';
import {createThermalEmitter,spectralLuminosityAt} from '../celestial/thermal-emission.js';
import {SOLAR_EMITTER} from '../celestial/solar-emission.js';
import {solarSystemAt} from '../celestial/solar-system.js';
test('intrinsic solar emission is invariant under orbital time',()=>{
 const a=solarSystemAt(Date.UTC(2026,11,24)),b=solarSystemAt(Date.UTC(2026,5,24));
 assert.equal(a.sun.emitter,SOLAR_EMITTER);assert.equal(b.sun.emitter,a.sun.emitter);
 assert.ok(Object.isFrozen(a.sun.emitter));assert.equal(SOLAR_EMITTER.radiusM,695700000);
 assert.equal(SOLAR_EMITTER.luminosityW,3.828e26);
});
test('thermal spectrum follows temperature, not named celestial objects',()=>{
 const cold=createThermalEmitter({radiusM:1,luminosityW:100,temperatureK:3000});
 const hot=createThermalEmitter({radiusM:1,luminosityW:100,temperatureK:6000});
 assert.ok(spectralLuminosityAt(hot,450e-9)>spectralLuminosityAt(cold,450e-9));
 assert.ok(spectralLuminosityAt(cold,1000e-9)>spectralLuminosityAt(cold,450e-9));
 assert.throws(()=>createThermalEmitter({radiusM:0,luminosityW:1,temperatureK:1}));
 assert.throws(()=>spectralLuminosityAt(hot,0));
});
test('integrated spectrum conserves specified luminosity',()=>{
 const e=SOLAR_EMITTER;let total=0;
 // Logarithmic midpoint quadrature covers the ultraviolet to far infrared.
 const lo=Math.log(1e-9),hi=Math.log(1e-2),step=(hi-lo)/4096;
 for(let i=0;i<4096;i++){const w=Math.exp(lo+(i+.5)*step);total+=spectralLuminosityAt(e,w)*w*step;}
 assert.ok(Math.abs(total/e.luminosityW-1)<1e-5);
});
