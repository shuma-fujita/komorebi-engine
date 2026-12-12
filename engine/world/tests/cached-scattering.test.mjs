import test from 'node:test';
import assert from 'node:assert/strict';
import {createCachedScattering} from '../radiation/cached-scattering.js';
import {createColumnDensityTable} from '../radiation/column-density-table.js';
import {createRadiativeMedium} from '../radiation/radiative-transfer.js';
const R=6378137,w=[440e-9,550e-9,680e-9],medium={topHeightM:100000,components:[{density:{kind:'exponential',scaleHeightM:8000},scattering:{kind:'power',referenceWavelengthM:550e-9,coefficientPerM:13.558e-6,exponent:4},absorption:{kind:'constant',coefficientPerM:0},phase:{kind:'rayleigh'}}]};
const table=createColumnDensityTable({radiusM:R,medium}),evaluate=createCachedScattering({medium,table,wavelengthsM:w,steps:64});
const ref=createRadiativeMedium({shape:{semiMajorAxis:R,flattening:0},medium});
test('cached scattering agrees with reference for daylight directions',()=>{
 for(const v of [[1,0,0],[.6,.8,0],[0,1,0]]){
  const p={origin:[R+500,0,0],viewDirection:v},s={direction:[1,0,0],irradiance:[1,1,1]};
  const a=evaluate({...p,sources:[s]});
  w.forEach((wavelengthM,i)=>{const b=ref.singleScattering({...p,sourceDirection:s.direction,wavelengthM,incidentIrradiance:1,steps:64,lightSteps:512});assert.ok(Math.abs(a[i]-b)<.02*b+1e-5,JSON.stringify({a:a[i],b,v}));});
 }
});
test('independent sources add and shadow is geometric',()=>{
 const p={origin:[R,0,0],viewDirection:[1,0,0]},s={direction:[1,0,0],irradiance:[1,1,1]};
 const a=evaluate({...p,sources:[s]});
 const b=evaluate({...p,sources:[s,s]});b.forEach((x,i)=>assert.ok(Math.abs(x-2*a[i])<1e-12));
 assert.deepEqual(evaluate({...p,sources:[]}),[0,0,0]);
 assert.deepEqual(evaluate({...p,sources:[{...s,direction:[-1,0,0]}]}),[0,0,0]);
 assert.deepEqual(evaluate({...p,viewDirection:[-1,0,0],sources:[s]}),[0,0,0]);
});
