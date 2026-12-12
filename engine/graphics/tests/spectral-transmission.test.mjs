import test from 'node:test';
import assert from 'node:assert/strict';
import {bakeSpectralTransmission,SPECTRAL_TRANSMISSION_GLSL} from '../renderer/SpectralTransmission.js';
import {createSpectralIntegrator,xyzToLinearRgb,clipNegativeRgb} from '../renderer/SpectralColor.js';
const integrator=createSpectralIntegrator();
const table={heightCount:2,angleCount:2,componentCount:1,radiusM:6378137,topHeightM:100000,copyData:()=>new Float32Array([100000,10000,200000,0])};
const incidentSpectrum=()=>1e9,extinctionCoefficients=w=>[1e-5*(550e-9/w)**4];
const bake=()=>bakeSpectralTransmission({table,integrator,incidentSpectrum,extinctionCoefficients});
test('texels match direct spectral quadrature',()=>{
 const t=bake(),data=t.copyData();
 for(const [i,col] of [100000,10000,200000,0].entries()){
  const expected=xyzToLinearRgb(integrator.integrate(w=>incidentSpectrum(w)*Math.exp(-col*extinctionCoefficients(w)[0])));
  expected.forEach((v,k)=>assert.ok(Math.abs(v-data[i*4+k])<1e-5*Math.max(1,Math.abs(v))));
 }
 assert.equal(t.byteLength,64);
});
test('texture interpolation and geometric blocking remain separate',()=>{
 const t=bake(),d=t.copyData();
 assert.deepEqual(t.sample(0,-.005),[0,0,0]);
 assert.deepEqual(t.sample(100000,1),clipNegativeRgb(Array.from(d.slice(12,15))));
 const mid=t.sample(0,.5);
 mid.forEach((v,k)=>assert.ok(Math.abs(v-Math.max(0,(d[k]+d[4+k])/2))<1e-6));
 d.fill(0);assert.ok(t.sample(0,1).some(v=>v>0));
 assert.equal((SPECTRAL_TRANSMISSION_GLSL.match(/texture2D\(/g)||[]).length,4);
});
