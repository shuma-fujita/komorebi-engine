import test from 'node:test';
import assert from 'node:assert/strict';
import {createEllipsoidCoordinates} from '../coordinates/ellipsoid.js';
import {createSurfaceMotion} from '../coordinates/surface-motion.js';
import {createSurfaceFrame} from '../coordinates/surface-frame.js';
const R=6371000;
const near=(a,b,t=1e-6)=>assert.ok(Math.abs(a-b)<=t,`${a} != ${b}`);
test('Horizontal movement follows the surface rather than a tangent line',()=>{
 const model=createEllipsoidCoordinates({semiMajorAxis:R,flattening:0}),motion=createSurfaceMotion(model);
 let p=motion.positionAt({latitude:0,longitude:0,height:200});
 for(let i=0;i<1000;i++)p=motion.advance(p,{east:100});
 const q=motion.pointAt(p);
 near(q.height,200,1e-5);
 near(q.longitude,100000/(R+200)*180/Math.PI,1e-7);
 near(q.latitude,0);
 const reference=createSurfaceFrame(model,{latitude:0,longitude:0});
 assert.ok(motion.positionIn(p,reference).y<0);
 const pose=motion.poseIn(p,reference);
 near(Math.hypot(pose.up.x,pose.up.y,pose.up.z),1);
 assert.ok(pose.up.x>0);
});
test('Vertical and horizontal motion share the same position on a flattened body',()=>{
 const model=createEllipsoidCoordinates({semiMajorAxis:6378137,flattening:1/298.257223563}),motion=createSurfaceMotion(model);
 for(const latitude of [-89.99,-45,0,35.78,89.99]){
  const p=motion.positionAt({latitude,longitude:179.999,height:20});
  const q=motion.advance(p,{east:50,south:-30,up:12});
  near(motion.pointAt(q).height,32,1e-6);
  const r=motion.advance(q,{up:-12});
  near(motion.pointAt(r).height,20,1e-6);
  near(motion.pointAt(r).latitude,motion.pointAt(q).latitude,1e-10);
  near(motion.pointAt(r).longitude,motion.pointAt(q).longitude,1e-10);
  assert.deepEqual(motion.advance(p),p);
 }
 assert.throws(()=>motion.advance(motion.positionAt({latitude:0,longitude:0}),{east:NaN}),TypeError);
});
