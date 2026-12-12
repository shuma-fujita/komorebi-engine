import test from 'node:test';
import assert from 'node:assert/strict';
import {createEllipsoidOccluder} from '../coordinates/ellipsoid-occlusion.js';
const v=(x,y,z)=>({x,y,z});
test('surface rays distinguish outward, inward and tangent directions',()=>{
 const e=createEllipsoidOccluder({semiMajorAxis:10,flattening:0});
 assert.equal(e.intersectsRay(v(10,0,0),v(1,0,0)),false);
 assert.equal(e.intersectsRay(v(10,0,0),v(-1,0,0)),true);
 assert.equal(e.intersectsRay(v(10,0,0),v(0,1,0)),false);
});
test('altitude depresses horizon; finite rays stop before the blocker',()=>{
 const e=createEllipsoidOccluder({semiMajorAxis:10,flattening:0});
 const d=v(-.1,1,0);
 assert.equal(e.intersectsRay(v(10,0,0),d),true);
 assert.equal(e.intersectsRay(v(11,0,0),d),false);
 assert.equal(e.intersectsRay(v(20,0,0),v(-2,0,0),9),false);
 assert.equal(e.intersectsRay(v(20,0,0),v(-2,0,0),11),true);
});
test('polar radius and equatorial radius are independent',()=>{
 const e=createEllipsoidOccluder({semiMajorAxis:10,flattening:.2});
 assert.equal(e.intersectsRay(v(20,0,9),v(-1,0,0)),false);
 assert.equal(e.intersectsRay(v(20,0,7),v(-1,0,0)),true);
 assert.throws(()=>e.intersectsRay(v(20,0,0),v(0,0,0)));
});
