import test from 'node:test';
import assert from 'node:assert/strict';
import {validateRotation,itemRotation,inverseRotate,cameraBasis} from '../renderer/RenderPose.js';
import {createMeshGeometry,createMeshRenderSnapshot} from '../renderer/MeshRenderSnapshot.js';
test('Rigid rotation preserves light direction in local axes and legacy yaw',()=>{
 const m=validateRotation([0,1,0,-1,0,0,0,0,1]);
 assert.deepEqual(inverseRotate(m,[0,1,0]),[1,0,0]);
 assert.deepEqual(inverseRotate(m,[-1,0,0]),[0,1,0]);
 const y=itemRotation({yaw:Math.PI/2});
 assert.ok(Math.abs(inverseRotate(y,[1,0,0])[2]-1)<1e-12);
 assert.throws(()=>validateRotation([1,0,0,0,2,0,0,0,1]),RangeError);
 assert.throws(()=>validateRotation([1,0,0,0,1,0,0,0,-1]),RangeError);
});
test('Snapshot retains detached arbitrary pose and camera up',()=>{
 const rotation=[0,1,0,-1,0,0,0,0,1],up=[1,0,0];
 const geometry=createMeshGeometry({id:'g',positions:[0,0,0,1,0,0,0,1,0],normals:[0,0,1,0,0,1,0,0,1],colors:Array(9).fill(1)});
 const snapshot=createMeshRenderSnapshot({frameId:1,camera:{eye:[0,0,5],target:[0,0,0],up},objects:[{id:'a',geometry,position:[0,0,0],rotation}]});
 rotation[0]=5;up[0]=5;
 assert.equal(snapshot.objects[0].rotation[0],0);
 assert.deepEqual(snapshot.camera.up,[1,0,0]);
 const b=cameraBasis(snapshot.camera);
 assert.ok(Math.abs(b.right[1]+1)<1e-12);
 assert.ok(Math.abs(b.up[0]-1)<1e-12);
});
