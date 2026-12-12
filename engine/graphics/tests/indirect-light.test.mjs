import test from 'node:test';
import assert from 'node:assert/strict';
import {prepareIndirectLight,bindIndirect,indirectUniforms,syncIndirect,patchLambertIndirect} from '../renderer/IndirectLight.js';
import {projectDiffuseIrradiance,evaluateDiffuseIrradiance} from '../renderer/DiffuseIrradiance.js';
import {createRenderer} from '../renderer/RendererFactory.js';
const coefficients=projectDiffuseIrradiance({radianceForDirection:()=>[1,2,3]});
const input={coefficients,exposure:.5};
test('Lambert factor applies exposure and inverse pi exactly once',()=>{
 const c=prepareIndirectLight(input);
 const rgb=evaluateDiffuseIrradiance(c,[0,1,0]);rgb.forEach((v,i)=>assert.ok(Math.abs(v-.5*(i+1))<.002));
 assert.ok(Object.isFrozen(c[0]));assert.throws(()=>prepareIndirectLight({...input,exposure:-1}));
});
test('both backends accept independent immutable indirect input',async()=>{
 for(const type of ['A','B']){
  const r=await createRenderer(type,{profile:'mesh'});r.setIndirectLight(input);
  const saved=r.indirectLight;assert.throws(()=>r.setIndirectLight({coefficients:[],exposure:1}));assert.equal(r.indirectLight,saved);
  r.setIndirectLight(null);assert.equal(r.indirectLight,null);
 }
});
test('raw uniforms and native hook retain signed coefficients and disable cleanly',()=>{
 const c=prepareIndirectLight(input),calls=[];
 bindIndirect({uniform1f:(...v)=>calls.push(v),uniform3fv:(...v)=>calls.push(v)},{enabled:1,coefficients:2},c);
 assert.equal(calls[1][1].length,27);
 class Vector3{constructor(...v){this.v=v;}set(...v){this.v=v;}}
 const u=indirectUniforms({Vector3},c),shader={uniforms:{},fragmentShader:'#include <lights_fragment_end>'};
 patchLambertIndirect(shader,u);assert.match(shader.fragmentShader,/irradiance \+= 3.141592653589793 \* indirectDiffuse/);
 syncIndirect(u,null);assert.equal(u.uIndirectEnabled.value,0);assert.deepEqual(u.uIndirectCoefficients.value[0].v,[0,0,0]);
});
