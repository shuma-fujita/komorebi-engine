import test from 'node:test';
import assert from 'node:assert/strict';
import {createMeshVisibility} from '../renderer/MeshVisibility.js';
import {createMeshGeometry,createMeshRenderSnapshot} from '../renderer/MeshRenderSnapshot.js';
const g=createMeshGeometry({id:'triangle',positions:[-1,0,0,1,0,0,0,3,0],normals:[0,0,1,0,0,1,0,0,1],colors:Array(9).fill(1)});
const camera={eye:[0,2,0],target:[0,2,1],near:.1,far:100,fovDegrees:60};
const item=(id,position)=>({id,geometry:g,position});
const make=objects=>createMeshRenderSnapshot({frameId:1,camera,objects}).objects;
test('independent light lists and exact state cache invalidation',()=>{
 const selector=createMeshVisibility(),objects=make([item('front',[0,0,10]),item('behind',[0,0,-10]),item('side',[20,20,10])]);
 const args={objects,camera,aspect:1,width:400,height:400,sources:[{intensity:1,direction:[Math.SQRT1_2,Math.SQRT1_2,0]},null]};
 const first=selector.select(args);
 assert.deepEqual(first.objects.map(o=>o.id),['front']);
 assert.ok(first.shadowObjects[0].some(o=>o.id==='side'));
 assert.deepEqual(first.shadowObjects[1],[]);
 assert.equal(selector.select(args).cacheHit,1);
 const moved=make([item('front',[0,0,10]),item('behind',[0,0,12]),item('side',[20,20,10])]);
 assert.equal(selector.select({...args,objects:moved}).cacheHit,0);
 assert.ok(selector.select({...args,objects:moved}).objects.some(o=>o.id==='behind'));
 assert.equal(selector.select({...args,objects:moved,sources:[{intensity:1,direction:[0,1,0]},null]}).cacheHit,0);
});
test('external receivers prevent reuse; selectors are independent',()=>{
 const objects=make([item('front',[0,0,10])]),args={objects,camera,aspect:1,width:400,height:400,sources:[{intensity:1,direction:[0,1,0]},null]};
 const a=createMeshVisibility(),b=createMeshVisibility();a.select(args);
 assert.equal(a.select(args).cacheHit,1);assert.equal(b.select(args).cacheHit,0);
 assert.equal(a.select({...args,extraReceivers:[{}]}).cacheHit,0);
});
