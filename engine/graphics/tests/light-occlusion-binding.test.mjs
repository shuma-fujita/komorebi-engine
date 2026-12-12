import test from 'node:test';
import assert from 'node:assert/strict';
import {lightOcclusionValues,patchLambertLightOcclusion} from '../renderer/LightOcclusion.js';
test('uniform scale and disabled default',()=>{
 const v=lightOcclusionValues({origin:[10,0,0],axes:[[0,1,0],[1,0,0],[0,0,-1]],radii:[10,10,8]});
 assert.equal(v.uLightOcclusionScale,.1);assert.deepEqual(v.uLightOcclusionZ,[0,0,-1.25]);assert.equal(lightOcclusionValues(null).uLightOcclusionEnabled,0);
});
test('Lambert hook preserves direct-light expression and injects visibility',()=>{
 const shader={uniforms:{},vertexShader:'#include <project_vertex>',fragmentShader:'#include <lights_lambert_pars_fragment>'};
 patchLambertLightOcclusion(shader,'float dotNL = saturate( dot( geometryNormal, directLight.direction ) );',{});
 assert.match(shader.fragmentShader,/dotNL \*= bodyLightVisibility/);
 assert.match(shader.vertexShader,/modelMatrix/);
 assert.throws(()=>patchLambertLightOcclusion({uniforms:{},vertexShader:'',fragmentShader:''},'',{}));
});
