import test from 'node:test';
import assert from 'node:assert/strict';
import {createLocalFrame,worldToLocal,localToWorld,worldVectorToLocal,localVectorToWorld} from '../coordinates/local-frame.js';
test('arbitrary Cartesian frame preserves positions and directions independently',()=>{
 const origin={x:10000000,y:20000000,z:-30000000};
 const frame=createLocalFrame({origin,east:{x:0,y:1,z:0},up:{x:0,y:0,z:1},south:{x:1,y:0,z:0}});
 const p={x:12,y:-3,z:7};
 assert.deepEqual(localToWorld(p,frame),{x:10000007,y:20000012,z:-30000003});
 assert.deepEqual(worldToLocal(localToWorld(p,frame),frame),p);
 assert.deepEqual(localVectorToWorld(p,frame),{x:7,y:12,z:-3});
 assert.deepEqual(worldVectorToLocal(localVectorToWorld(p,frame),frame),p);
 assert.deepEqual(worldToLocal(origin,frame),{x:0,y:0,z:0});
 origin.x=0;assert.equal(frame.origin.x,10000000);
 assert.ok(Object.isFrozen(frame.origin));
 assert.throws(()=>worldToLocal({x:NaN,y:0,z:0},frame),TypeError);
});
