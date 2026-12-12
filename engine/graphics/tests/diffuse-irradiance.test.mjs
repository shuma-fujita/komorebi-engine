import test from 'node:test';
import assert from 'node:assert/strict';
import {projectDiffuseIrradiance,evaluateDiffuseIrradiance,diffuseIrradianceFromSky} from '../renderer/DiffuseIrradiance.js';
import {bakeSkyRadiance} from '../renderer/PhysicalSky.js';
import {createSpectralIntegrator,xyzToLinearRgb} from '../renderer/SpectralColor.js';
const near=(a,b,t)=>assert.ok(Math.abs(a-b)<=t,JSON.stringify({a,b,t}));
test('uniform radiance gives pi times radiance for every surface orientation',()=>{
 const c=projectDiffuseIrradiance({radianceForDirection:()=>[1,2,3]});
 for(const n of [[1,0,0],[0,1,0],[0,-1,0],[1,2,3]])evaluateDiffuseIrradiance(c,n).forEach((v,k)=>near(v,Math.PI*(k+1),.005));
 assert.ok(Object.isFrozen(c)&&Object.isFrozen(c[0]));
});
test('upper hemisphere illuminates upward and side faces differently',()=>{
 const c=projectDiffuseIrradiance({radianceForDirection:d=>d[1]>0?[1,1,1]:[0,0,0]});
 near(evaluateDiffuseIrradiance(c,[0,1,0])[0],Math.PI,.01);
 near(evaluateDiffuseIrradiance(c,[1,0,0])[0],Math.PI/2,.01);
 near(evaluateDiffuseIrradiance(c,[0,-1,0])[0],0,.01);
});
test('zero and linear superposition of smooth illumination',()=>{
 const p=d=>[1+d[0]*.5,1+d[1]*.3,1+d[2]*.2];
 const a=projectDiffuseIrradiance({radianceForDirection:p}),b=projectDiffuseIrradiance({radianceForDirection:d=>p(d).map(v=>2*v)});
 const n=[1,2,3];evaluateDiffuseIrradiance(b,n).forEach((v,k)=>near(v,2*evaluateDiffuseIrradiance(a,n)[k],1e-10));
 assert.deepEqual(evaluateDiffuseIrradiance(projectDiffuseIrradiance({radianceForDirection:()=>[0,0,0]}),n),[0,0,0]);
});
test('physical sky can be projected without re-evaluating its spectrum',()=>{
 const integrator=createSpectralIntegrator(),spectrum=()=>1e8;
 const table=bakeSkyRadiance({integrator,spectrumForDirection:()=>spectrum,width:8,height:4});
 const c=diffuseIrradianceFromSky(table),rgb=xyzToLinearRgb(integrator.integrate(spectrum));
 evaluateDiffuseIrradiance(c,[0,1,0]).forEach((v,k)=>near(v,Math.PI*Math.max(0,rgb[k]),.03));
});
