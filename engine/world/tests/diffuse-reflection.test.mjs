import test from 'node:test';
import assert from 'node:assert/strict';
import {diffuseRadiance,reflectedSphereIrradiance,hemisphereIrradiance} from '../radiation/diffuse-reflection.js';
const close=(a,b,t=1e-12)=>assert.ok(Math.abs(a-b)<=t*Math.max(1,Math.abs(b)),a+' != '+b);
const p={incidentIrradiance:100,reflectance:.3,normal:[0,1,0],sourceDirection:[0,1,0]};
test('surface reflection conserves energy and follows incidence',()=>{
 const L=diffuseRadiance(p);close(L*Math.PI,30);
 close(diffuseRadiance({...p,sourceDirection:[1,1,0]}),L/Math.sqrt(2));
 assert.equal(diffuseRadiance({...p,sourceDirection:[0,-1,0]}),0);
 assert.equal(diffuseRadiance({...p,incidentIrradiance:0}),0);
 assert.equal(diffuseRadiance({...p,reflectance:0}),0);
 assert.throws(()=>diffuseRadiance({...p,reflectance:1.1}));
});
test('sphere reflection emerges from geometry and inverse square distance',()=>{
 const s={incidentIrradiance:100,reflectance:.18,radiusM:1,receiverDistanceM:100,sourceDirection:[1,0,0],receiverDirection:[1,0,0]};
 const full=reflectedSphereIrradiance(s);close(full,.0012);
 close(reflectedSphereIrradiance({...s,receiverDirection:[0,1,0]}),full/Math.PI);
 assert.equal(reflectedSphereIrradiance({...s,receiverDirection:[-1,0,0]}),0);
 close(reflectedSphereIrradiance({...s,receiverDistanceM:200}),full/4);
 assert.equal(reflectedSphereIrradiance({...s,incidentIrradiance:0}),0);
});
test('uniform sky irradiance integrates to pi times radiance',()=>{
 const samples=[],n=256;
 for(let i=0;i<n;i++){const mu=(i+.5)/n;samples.push({direction:[Math.sqrt(1-mu*mu),mu,0],radiance:2,solidAngleSr:2*Math.PI/n});}
 close(hemisphereIrradiance({normal:[0,1,0],samples}),2*Math.PI);
 assert.equal(hemisphereIrradiance({normal:[0,-1,0],samples}),0);
 assert.equal(hemisphereIrradiance({normal:[0,1,0],samples:[]}),0);
});
