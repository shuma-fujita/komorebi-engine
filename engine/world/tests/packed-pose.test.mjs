import test from 'node:test';
import assert from 'node:assert/strict';
import {rotatePoseVector,transformPosePoint,inversePoseVector,inversePosePoint} from '../coordinates/local-frame.js';
test('Packed pose maps anchored points and directions, retaining dimensions',()=>{
 const p={x:9,y:7,z:8,east:[0,1,0],up:[-1,0,0],south:[0,0,1]};
 const v=[9,12,8],n=[0,1,0];
 assert.deepEqual(transformPosePoint(p,v),[-3,7,8]);
 assert.deepEqual(inversePosePoint(p,[-3,7,8]),v);
 assert.deepEqual(rotatePoseVector(p,n),[-1,0,0]);
 assert.deepEqual(inversePoseVector(p,[-1,0,0]),n);
 assert.strictEqual(transformPosePoint(null,v),v);
});
