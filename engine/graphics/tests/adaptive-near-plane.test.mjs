import test from 'node:test';
import assert from 'node:assert/strict';
import {adaptiveNearPlane} from '../renderer/AdaptiveNearPlane.js';
const pose=h=>({eye:[0,h,12],target:[0,h,0]});
test('adaptive near preserves verified height curve',()=>{
 for(const [h,n] of [[0,.1],[15,.1],[80,4],[250,4],[350,5],[450,6],[500,6]])assert.equal(adaptiveNearPlane(pose(h),{referenceHeight:h}),n);
 assert.equal(adaptiveNearPlane({eye:[0,10,12],target:[0,500,0]},{referenceHeight:500}),.1);
});
test('protected sphere clamps near using forward depth',()=>{
 assert.equal(adaptiveNearPlane(pose(500),{referenceHeight:500,protectedSphere:{center:[0,500,7],radius:2.5,clearance:.5}}),2);
 assert.equal(adaptiveNearPlane(pose(500),{referenceHeight:500,protectedSphere:{center:[0,500,11],radius:2.5,clearance:.5}}),.1);
 assert.equal(adaptiveNearPlane(pose(500),{referenceHeight:500,protectedSphere:{center:[0,500,0],radius:2.5,clearance:.5}}),6);
});
test('invalid pose and invalid policy are safe',()=>{
 assert.equal(adaptiveNearPlane(null,{referenceHeight:500}),.1);
 assert.equal(adaptiveNearPlane(pose(500),{referenceHeight:NaN}),.1);
 assert.throws(()=>adaptiveNearPlane(pose(500),{referenceHeight:500,far:5}),RangeError);
});
