import test from 'node:test';
import assert from 'node:assert/strict';
import {createRadiativeMedium,scatteringPhase} from '../radiation/radiative-transfer.js';
const shape={semiMajorAxis:1000,flattening:0};
const component={id:'test',density:{kind:'constant',value:1},scattering:{kind:'constant',coefficientPerM:.01},absorption:{kind:'constant',coefficientPerM:.01},phase:{kind:'isotropic'}};
const model=(components=[component])=>createRadiativeMedium({shape,medium:{topHeightM:100,components}});
const ray={origin:[1000,0,0],direction:[1,0,0],wavelengthM:550e-9};
const close=(a,b,t=1e-10)=>assert.ok(Math.abs(a-b)<t,a+' != '+b);
test('Beer Lambert transmission and finite path',()=>{
 const m=model();close(m.transmission(ray).opticalDepth,2);
 close(m.transmission(ray).transmittance,Math.exp(-2));
 close(m.transmission({...ray,maxDistanceM:10}).transmittance,Math.exp(-.2));
 assert.equal(m.transmission({...ray,direction:[-1,0,0]}).transmittance,0);
 assert.equal(m.transmission({...ray,origin:[1200,0,0]}).transmittance,1);
 assert.equal(model([]).transmission(ray).transmittance,1);
});
test('same geometry produces wavelength dependent attenuation',()=>{
 const c={...component,scattering:{kind:'power',referenceWavelengthM:550e-9,coefficientPerM:.01,exponent:4},absorption:{kind:'constant',coefficientPerM:0}};
 const m=model([c]);
 assert.ok(m.transmission({...ray,wavelengthM:440e-9}).transmittance<m.transmission({...ray,wavelengthM:680e-9}).transmittance);
});
test('phase functions integrate to unity over solid angle',()=>{
 for(const p of [{kind:'isotropic'},{kind:'rayleigh'},{kind:'henyey-greenstein',g:.8}]){
  let sum=0;for(let i=0;i<100000;i++)sum+=scatteringPhase(p,-1+(i+.5)*2/100000)*4*Math.PI/100000;
  close(sum,1,1e-5);
 }
});
test('single scattering depends on incoming energy and medium, not time',()=>{
 const r={origin:ray.origin,viewDirection:ray.direction,sourceDirection:ray.direction,wavelengthM:ray.wavelengthM,incidentIrradiance:1,steps:64};
 const m=model(),L=m.singleScattering(r);
 assert.ok(L>0);close(m.singleScattering({...r,incidentIrradiance:2}),2*L);
 assert.equal(model([]).singleScattering(r),0);
 assert.equal(m.singleScattering({...r,sourceDirection:[-1,0,0]}),0);
 assert.equal(m.singleScattering({...r,incidentIrradiance:0}),0);
 // With constant medium and parallel outward rays, the combined optical depth is constant.
 close(L,.01*100*Math.exp(-2)/(4*Math.PI),1e-6);
});
