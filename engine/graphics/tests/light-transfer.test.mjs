import test from 'node:test';
import assert from 'node:assert/strict';
import {prepareLightTransfer,transferValues,LIGHT_TRANSFER_GLSL} from '../renderer/LightTransfer.js';
import {patchLambertLightOcclusion} from '../renderer/LightOcclusion.js';
import {createRenderer} from '../renderer/RendererFactory.js';
const input={table:{width:2,height:2,radiusM:6378137,topHeightM:100000,copyData:()=>new Float32Array(Array.from({length:4},()=>[2,1,.25,1]).flat())},vacuumRgb:[4,4,1]};
test('transfer texture preserves channel ratios and supports disabled state',()=>{
 const t=prepareLightTransfer(input);assert.deepEqual(Array.from(t.data.slice(0,4)),[.5,.25,.25,1]);
 assert.equal(transferValues(t).uLightTransferEnabled,1);
 assert.equal(transferValues(null).uLightTransferEnabled,0);
 assert.throws(()=>prepareLightTransfer({...input,vacuumRgb:[0,1,1]}));
});
test('both backends accept optional transfer before initialization',async()=>{
 for(const type of ['A','B']){
  const r=await createRenderer(type,{profile:'mesh'});r.setLightTransfer(input);assert.equal(r.lightTransfer.width,2);
  assert.throws(()=>r.setLightTransfer({...input,vacuumRgb:[0,1,1]}));assert.equal(r.lightTransfer.width,2);
  r.setLightTransfer(null);assert.equal(r.lightTransfer,null);
 }
});
test('native Lambert hook preserves body shadow and multiplies spectral transfer',()=>{
 const shader={uniforms:{},vertexShader:'#include <project_vertex>',fragmentShader:'#include <lights_lambert_pars_fragment>'};
 patchLambertLightOcclusion(shader,'float dotNL = saturate( dot( geometryNormal, directLight.direction ) ); vec3 irradiance = dotNL * directLight.color;',{}, {glsl:LIGHT_TRANSFER_GLSL,uniforms:{uLightTransferEnabled:{value:1}}});
 assert.match(shader.fragmentShader,/dotNL \*= bodyLightVisibility/);
 assert.match(shader.fragmentShader,/directLight.color \* bodyLightTransfer/);
 assert.equal(shader.uniforms.uLightTransferEnabled.value,1);
});
