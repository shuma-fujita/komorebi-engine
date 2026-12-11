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

