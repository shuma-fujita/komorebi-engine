import test from 'node:test';
import assert from 'node:assert/strict';
import {directRadiation,reflectedRadiation,scatteredRadiation} from '../radiation/source-radiation.js';
const emitter={positionM:[10000,0,0],radiusM:1,luminosityW:4*Math.PI*1e8,spectralLuminosity:()=>4*Math.PI*1e8};
const w=550e-9,receiverPositionM=[0,0,0];
test('direct source uses receiver position and spectral transmission',()=>{
 const a=directRadiation({emitter,receiverPositionM,transmission:r=>{assert.equal(r.maxDistanceM,9999);return .5;}});
 assert.ok(Math.abs(a.spectralIrradiance(w)-.5)<1e-12);
 assert.ok(directRadiation({emitter,receiverPositionM:[5000,0,0]}).spectralIrradiance(w)>a.unattenuated(w));
});
test('reflected light depends on both paths and illumination geometry',()=>{
 const reflector={positionM:[-100,0,0],radiusM:1,diffuseReflectance:.18};
 const p={emitter,reflector,receiverPositionM};
 const a=reflectedRadiation(p).spectralIrradiance(w);
 assert.ok(a>0);
 assert.equal(reflectedRadiation({...p,incidentTransmission:()=>0}).spectralIrradiance(w),0);
 assert.equal(reflectedRadiation({...p,transmission:()=>0}).spectralIrradiance(w),0);
 assert.ok(Math.abs(reflectedRadiation({...p,incidentTransmission:()=>.5,transmission:()=>.5}).spectralIrradiance(w)/a-.25)<1e-12);
 assert.equal(reflectedRadiation({...p,receiverPositionM:[-200,0,0]}).spectralIrradiance(w),0);
});
test('scattering receives unattenuated spectrum, not ground-level direct light',()=>{
 const source=directRadiation({emitter,receiverPositionM,transmission:()=>0});
 const sky=scatteredRadiation({medium:{singleScattering:r=>r.incidentIrradiance*.1},origin:receiverPositionM,viewDirection:[0,1,0],sources:[source]});
 assert.equal(source.spectralIrradiance(w),0);
 assert.ok(Math.abs(sky(w)-.1)<1e-12);
});
