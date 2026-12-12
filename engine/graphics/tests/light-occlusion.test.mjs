import test from 'node:test';
import assert from 'node:assert/strict';
import {lightOcclusionState,lightRayVisible} from '../renderer/LightOcclusion.js';
const shape={origin:[6378137,0,0],axes:[[0,1,0],[1,0,0],[0,0,-1]],radii:[6378137,6378137,6356752.314245]};
test('same light direction reaches aircraft but not ground',()=>{
 const s=lightOcclusionState(shape),d=[1,-.006,0];
 assert.equal(lightRayVisible(s,[0,0,0],d),false);
 assert.equal(lightRayVisible(s,[0,500,0],d),true);
 assert.equal(lightRayVisible(s,[0,500,0],[1,-.03,0]),false);
});
test('outward and tangent rays; no occluder preserves lighting',()=>{
 const s=lightOcclusionState(shape);
 assert.equal(lightRayVisible(s,[0,0,0],[0,1,0]),true);
 assert.equal(lightRayVisible(s,[0,0,0],[1,0,0]),true);
 assert.equal(lightRayVisible(null,[0,0,0],[0,-1,0]),true);
});
