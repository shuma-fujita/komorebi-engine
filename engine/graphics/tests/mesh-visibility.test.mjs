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
test('unknown external receiver state changes cache key; selectors are independent',()=>{
 const objects=make([item('front',[0,0,10])]),args={objects,camera,aspect:1,width:400,height:400,sources:[{intensity:1,direction:[0,1,0]},null]};
 const a=createMeshVisibility(),b=createMeshVisibility();a.select(args);
 assert.equal(a.select(args).cacheHit,1);assert.equal(b.select(args).cacheHit,0);
 assert.equal(a.select({...args,extraReceivers:[{}]}).cacheHit,0);
 assert.equal(a.select({...args,extraReceivers:[{changed:true}]}).cacheHit,1);
 assert.equal(a.select(args).cacheHit,0);
});

test('moving objects do not rebuild static tree',()=>{
 const selector=createMeshVisibility(),objects=make([item('fixed',[0,0,10]),item('actor',[0,0,12])]);
 const args={objects,camera,aspect:1,width:400,height:400,staticCount:1,sources:[{intensity:1,direction:[0,1,0]}]};
 assert.equal(selector.select(args).staticRebuilt,1);
 const moved=make([item('fixed',[0,0,10]),item('actor',[0,0,14])]);
 const result=selector.select({...args,objects:moved});assert.equal(result.staticRebuilt,0);assert.equal(result.dynamicRebuilt,1);assert.equal(result.cacheHit,0);
 assert.deepEqual(result.objects.map(o=>o.position),[[0,0,10],[0,0,14]]);
 assert.equal(selector.select({...args,objects:moved}).cacheHit,1);
});

test('external receiver bounds invalidate memo when changed',()=>{
 const selector=createMeshVisibility(),objects=make([item('front',[0,0,10])]),args={objects,camera,aspect:1,width:400,height:400,sources:[{intensity:1,direction:[0,1,0]}]};
 const surface={geometry:{positions:[-1,0,10,1,0,10,0,3,10]},position:[0,0,0],yaw:0};
 const first={...args,extraReceivers:[surface]};selector.select(first);assert.equal(selector.select(first).cacheHit,1);
 surface.geometry.positions[0]=-2;assert.equal(selector.select(first).cacheHit,0);
});
