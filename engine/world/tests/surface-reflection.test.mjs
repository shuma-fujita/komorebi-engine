import test from 'node:test';
import assert from 'node:assert/strict';
import {surfaceReflectedRadiance,sphericalSurfaceHit,reflectedSurfaceRay} from '../radiation/surface-reflection.js';
const R=6378137;
test('Lambert surface conserves incident energy over hemisphere',()=>{
 for(const rho of [0,.2,1])assert.ok(Math.abs(Math.PI*surfaceReflectedRadiance({incidentIrradiance:100,reflectance:rho})-100*rho)<1e-12);
 assert.throws(()=>surfaceReflectedRadiance({incidentIrradiance:1,reflectance:1.1}));
});
test('ground ray intersects at receiver-dependent horizon',()=>{
 const origin=[0,R+500,0];
 assert.equal(sphericalSurfaceHit({radiusM:R,origin,direction:[0,-1,0]}).distanceM,500);
 assert.equal(sphericalSurfaceHit({radiusM:R,origin,direction:[1,-.005,0]}),null);
 assert.ok(sphericalSurfaceHit({radiusM:R,origin,direction:[1,-.03,0]}));
 assert.equal(sphericalSurfaceHit({radiusM:R,origin:[0,R,0],direction:[0,-1,0]}).distanceM,0);
 assert.equal(sphericalSurfaceHit({radiusM:R,origin,direction:[0,1,0]}),null);
});
test('reflection uses hit position, wavelength and return-path transmission',()=>{
 const p={radiusM:R,origin:[0,R+500,0],direction:[0,-1,0],wavelengthM:550e-9,incidentIrradianceAt:(hit,w)=>{assert.equal(w,550e-9);assert.equal(hit.normal[1],1);return 100;},reflectanceAt:()=>.2,transmittance:ray=>{assert.equal(ray.maxDistanceM,500);return .5;}};
 assert.equal(reflectedSurfaceRay(p),10/Math.PI);
 assert.equal(reflectedSurfaceRay({...p,incidentIrradianceAt:()=>0}),0);
 assert.equal(reflectedSurfaceRay({...p,reflectanceAt:()=>0}),0);
 assert.equal(reflectedSurfaceRay({...p,direction:[0,1,0]}),0);
});
