import test from 'node:test';
import assert from 'node:assert/strict';
import {createSurface,surfaceItem} from '../renderer/SurfaceGeometry.js';
import {castsDirectionalShadow} from '../renderer/ShadowCasters.js';
import {ShadowVolumePass,buildVolume} from '../renderer/ShadowVolume.js';

test('Opaque surface material does not remove a physical shadow caster',()=>{
 const geometry=createSurface([0,0,0,0,3,0,2,3,0,0,0,0,2,3,0,2,0,0],null);
 const wall=surfaceItem(geometry,0xffffff);
 const image=surfaceItem(geometry,0xffffff,{});
 const glow={...image,surface:{...image.surface,glow:{strength:1}}};
 assert.equal(castsDirectionalShadow(wall),true);
 assert.equal(castsDirectionalShadow(image),true);
 assert.equal(castsDirectionalShadow(glow),false);
 assert.equal(castsDirectionalShadow({...wall,opacity:.5}),false);
 assert.equal(castsDirectionalShadow({...wall,castsShadow:false}),false);
 assert.equal(castsDirectionalShadow({...wall,visible:false}),false);
 const ground=surfaceItem(createSurface([0,0,0,1,0,0,1,0,1],null),0xffffff);
 assert.equal(castsDirectionalShadow(ground),false);
 // Exercise the actual stencil submission loop without a GPU.
 const gl=new Proxy({getParameter:()=>0},{get:(target,key)=>target[key]??(()=>{})});
 const pass=Object.create(ShadowVolumePass.prototype);
 pass.gl=gl;pass.shadows={};const submitted=[];
 pass.volumeFor=(obj,dir)=>{submitted.push(obj);return {count:buildVolume(obj.geometry.positions,dir).length/4};};
 pass.markVolumes([wall,image,glow,ground],[],{direction:[0,1,-1],intensity:1},0);
 assert.deepEqual(submitted,[wall,image]);
 assert.ok(buildVolume(geometry.positions,[0,1,-1]).length>0);
});

test('Diagnostic depth offset is restricted to volume rasterization and restored',()=>{
 const calls=[];
 const gl=new Proxy({getParameter:()=>0,POLYGON_OFFSET_FILL:'polygon-offset',enable:x=>calls.push(['enable',x]),disable:x=>calls.push(['disable',x]),polygonOffset:(a,b)=>calls.push(['offset',a,b]),drawArrays:()=>calls.push(['draw'])},{get:(target,key)=>target[key]??(()=>{})});
 const pass=Object.create(ShadowVolumePass.prototype);pass.gl=gl;pass.shadows={};pass.volumeFor=()=>({count:3});
 const item=surfaceItem(createSurface([0,0,0,0,3,0,2,3,0],null),0xffffff);
 const previous=globalThis.__komorebiShadowDiagnostic;
 try{
  globalThis.__komorebiShadowDiagnostic={bias:0,depthUnits:2};
  pass.markVolumes([item],[],{direction:[0,1,-1],intensity:1},0);
  const relevant=calls.filter(c=>c[0]==='draw'||c[0]==='offset'||c[1]==='polygon-offset');
  assert.deepEqual(relevant,[['enable','polygon-offset'],['offset',0,2],['draw'],['disable','polygon-offset'],['offset',0,0],['draw']]);
 }finally{if(previous===undefined)delete globalThis.__komorebiShadowDiagnostic;else globalThis.__komorebiShadowDiagnostic=previous;}
});
