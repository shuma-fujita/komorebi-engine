import test from 'node:test';
import assert from 'node:assert/strict';
import {isotropicPropagation,spectralIrradianceAt} from '../radiation/isotropic-propagation.js';
const source={sourcePositionM:[0,0,0],radiusM:2,luminosityW:400*Math.PI};
const at=p=>isotropicPropagation({...source,receiverPositionM:p});
const close=(a,b)=>assert.ok(Math.abs(a-b)<=1e-12*Math.max(1,Math.abs(b)),a+' != '+b);
test('isotropic emission and direction in all axes',()=>{
 for(const p of [[10,0,0],[-10,0,0],[0,10,0],[0,-10,0],[0,0,10],[0,0,-10]]){
  const v=at(p);close(v.irradianceWm2,1);v.direction.forEach((x,i)=>close(x,-p[i]/10));
 }
});
test('inverse square dilution, angular radius, and conservation',()=>{
 const a=at([10,0,0]),b=at([20,0,0]);
 close(a.irradianceWm2/b.irradianceWm2,4);
 close(a.angularRadiusRad,Math.asin(.2));
 close(a.irradianceWm2*4*Math.PI*a.distanceM**2,source.luminosityW);
 close(spectralIrradianceAt(a,100)/spectralIrradianceAt(b,100),4);
});
test('translation invariance and solar-distance sanity check',()=>{
 const a=isotropicPropagation({...source,sourcePositionM:[1e9,2e9,3e9],receiverPositionM:[1e9+10,2e9,3e9]});
 close(a.irradianceWm2,1);
 const s=isotropicPropagation({sourcePositionM:[0,0,0],receiverPositionM:[149597870700,0,0],radiusM:695700000,luminosityW:3.828e26});
 assert.ok(s.irradianceWm2>1360&&s.irradianceWm2<1362);
 assert.ok(s.angularRadiusRad>.0046&&s.angularRadiusRad<.0047);
});
test('surface limit, dark source and invalid positions',()=>{
 close(at([2,0,0]).angularRadiusRad,Math.PI/2);
 assert.equal(isotropicPropagation({...source,luminosityW:0,receiverPositionM:[10,0,0]}).irradianceWm2,0);
 assert.throws(()=>at([1,0,0]));assert.throws(()=>at([NaN,0,0]));
 assert.throws(()=>spectralIrradianceAt(at([10,0,0]),-1));
});
