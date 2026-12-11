import test from 'node:test';
import assert from 'node:assert/strict';
import {packDistantPoints,sourceDisplayColor,pointState} from '../renderer/DistantPoints.js';
test('one immutable source becomes one GPU vertex with independent flux and color',()=>{
 const a=Object.freeze([{direction:[1,0,0],relativeFlux:1,colorIndex:-.2},{direction:[0,1,0],relativeFlux:.01,colorIndex:1.5}]);
 const p=packDistantPoints(a);assert.equal(p.count,2);assert.deepEqual([...p.positions],[1,0,0,0,1,0]);
 assert.ok(p.flux[0]>p.flux[1]);assert.ok(p.colors[2]>p.colors[0]);assert.ok(p.colors[3]>p.colors[5]);
 assert.deepEqual(sourceDisplayColor(null),[1,1,1]);assert.throws(()=>packDistantPoints([{direction:[2,0,0],radiance:1}]));
});
test('rotation and camera state are uniforms, not vertex changes',()=>{
 const basis=[[1,0,0],[0,1,0],[0,0,1]],state={forward:[0,0,1],right:[1,0,0],up:[0,1,0],sun:[0,-1,0],viewport:[800,600]};
 const s=pointState(state,basis,2);assert.equal(s.uDistantX,basis[0]);assert.equal(s.uPointScale,2);assert.deepEqual(s.uSkyViewport,[800,600]);
});
