import test from 'node:test';
import assert from 'node:assert/strict';
import {createColumnDensityTable} from '../radiation/column-density-table.js';
import {createRadiativeMedium} from '../radiation/radiative-transfer.js';
const radiusM=6378137,medium={topHeightM:100000,components:[{id:'m',density:{kind:'exponential',scaleHeightM:8000},scattering:{kind:'power',referenceWavelengthM:550e-9,coefficientPerM:13.558e-6,exponent:4},absorption:{kind:'constant',coefficientPerM:0}}]};
const table=createColumnDensityTable({radiusM,medium});
const ref=createRadiativeMedium({shape:{semiMajorAxis:radiusM,flattening:0},medium});
test('lookup approximates reference integration at representative heights and angles',()=>{
 for(const h of [0,500,10000,50000,100000])for(const mu of [0,.03,.2,1]){
  const exact=ref.transmission({origin:[radiusM+h,0,0],direction:[mu,Math.sqrt(1-mu*mu),0],wavelengthM:550e-9,steps:1024});
  const approx=table.transmission(h,mu,550e-9);
  assert.ok(Math.abs(exact.transmittance-approx.transmittance)<.025,JSON.stringify({h,mu,exact,approx}));
 }
});
test('solid visibility is not interpolated; elevated tangent rays remain valid',()=>{
 assert.equal(table.transmission(0,-.005,550e-9).blocked,true);
 assert.equal(table.transmission(500,-.005,550e-9).blocked,false);
 assert.equal(table.transmission(500,-.02,550e-9).blocked,true);
 assert.equal(table.transmission(100000,1,550e-9).transmittance,1);
 assert.ok(table.transmission(0,0,440e-9).transmittance<table.transmission(0,0,680e-9).transmittance);
 assert.equal(table.byteLength,64*128*4);
 const copy=table.copyData();copy.fill(0);assert.ok(table.sample(0,1).columnsM[0]>0);
});
