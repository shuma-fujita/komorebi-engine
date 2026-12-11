import test from 'node:test';
import assert from 'node:assert/strict';
import {relativeFlux,inertialDirection,createObservedStarField} from '../celestial/observed-stars.js';
const close=(a,b)=>assert.ok(Math.abs(a-b)<1e-12);
test('magnitude flux ratio, including negative magnitudes',()=>{
 close(relativeFlux(0),1);close(relativeFlux(5),.01);close(relativeFlux(-5),100);
 assert.throws(()=>relativeFlux(NaN));
});
test('right ascension follows inertial axes and declination reaches pole',()=>{
 const a=inertialDirection(Math.PI/2,0);close(a[0],0);close(a[1],0);close(a[2],-1);
 const b=inertialDirection(2,Math.PI/2);close(b[1],1);close(Math.hypot(...b),1);
 assert.throws(()=>inertialDirection(0,2));
});
test('individual immutable star records preserve observed colour and identity',()=>{
 const row={id:'example',raRadians:1,decRadians:.4,magnitude:2,colorIndex:-.2};
 const stars=createObservedStarField([row,{...row,id:'other',colorIndex:null}]);
 assert.equal(stars[0].colorIndex,-.2);assert.equal(stars[1].colorIndex,null);
 assert.ok(Object.isFrozen(stars)&&Object.isFrozen(stars[0])&&Object.isFrozen(stars[0].direction));
 assert.throws(()=>createObservedStarField([row,row]));
});
