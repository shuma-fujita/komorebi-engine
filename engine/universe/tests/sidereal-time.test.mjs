import test from 'node:test';
import assert from 'node:assert/strict';
import {greenwichMeanSiderealAngle,localMeanSiderealAngle} from '../celestial/sidereal-time.js';
const rad=Math.PI/180,TAU=2*Math.PI,j2000=Date.UTC(2000,0,1,12);
const close=(a,b,tol=1e-10)=>assert.ok(Math.abs(a-b)<tol,`${a} != ${b}`);
test('J2000 Greenwich angle and east longitude',()=>{
 close(greenwichMeanSiderealAngle(j2000),280.46061837*rad);
 close(localMeanSiderealAngle(j2000,90*rad),10.46061837*rad);
 close(localMeanSiderealAngle(j2000,-90*rad),190.46061837*rad);
});
test('one solar day advances sidereal direction by about one degree',()=>{
 const a=greenwichMeanSiderealAngle(j2000),b=greenwichMeanSiderealAngle(j2000+86400000);
 close((b-a+TAU)%TAU,.98564736629*rad,1e-8);
 assert.throws(()=>greenwichMeanSiderealAngle(NaN));
});
