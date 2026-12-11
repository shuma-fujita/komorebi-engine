import test from 'node:test';
import assert from 'node:assert/strict';
import {earthRotationAngle,EARTH_SIDEREAL_DAY_SECONDS,equatorialDirection,angularRadius,twoArcAngle} from '../celestial/kinematics.js';
const close=(a,b)=>assert.ok(Math.abs(a-b)<1e-10,`${a} != ${b}`);
test('rotation closes over a sidereal cycle and supports reverse time',()=>{
 close(earthRotationAngle(EARTH_SIDEREAL_DAY_SECONDS),0);
 close(earthRotationAngle(EARTH_SIDEREAL_DAY_SECONDS/4),Math.PI/2);
 close(earthRotationAngle(-EARTH_SIDEREAL_DAY_SECONDS/4),3*Math.PI/2);
 close(earthRotationAngle(0,1),1);
});
test('equatorial basis and angular radius',()=>{
 const v=equatorialDirection(0,Math.PI/2);close(v[0],0);close(v[1],0);close(v[2],1);
 close(Math.hypot(...equatorialDirection(.4,1.7)),1);
 close(angularRadius(1,2),Math.PI/6);
 assert.throws(()=>angularRadius(2,1));
});
test('two arcs join at event boundaries and repeat',()=>{
 const p={period:10,start:2,end:7,angle:1};
 close(twoArcAngle(2,p),1);
 close(twoArcAngle(7,p),2*Math.PI-1);
 close(twoArcAngle(0,p),twoArcAngle(10,p));
 close(twoArcAngle(-1,p),twoArcAngle(9,p));
});
