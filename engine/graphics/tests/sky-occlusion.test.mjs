import test from 'node:test';
import assert from 'node:assert/strict';
import {skyOcclusionState} from '../renderer/SkyOcclusion.js';
test('camera translation affects scaled origin and surface residual',()=>{
 const shape={origin:[10,0,0],axes:[[0,1,0],[1,0,0],[0,0,-1]],radii:[10,10,8]};
 const a=skyOcclusionState({eye:[0,0,0]},shape),b=skyOcclusionState({eye:[0,1,0]},shape);
 assert.equal(a.uOcclusionResidual,0);assert.ok(b.uOcclusionResidual>0);
 assert.deepEqual(a.uOcclusionY,[1,0,0]);assert.deepEqual(a.uOcclusionZ,[0,0,-1.25]);
 assert.equal(skyOcclusionState(null,null).uOcclusionEnabled,0);
});
