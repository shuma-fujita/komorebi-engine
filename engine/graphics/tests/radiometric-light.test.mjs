import test from 'node:test';
import assert from 'node:assert/strict';
import {createRenderer} from '../renderer/RendererFactory.js';
import {radiometricLight} from '../renderer/RadiometricLight.js';
import {linearLightRgb,syncSceneLights} from '../renderer/LightingBackend.js';
test('physical channels preserve ratios and common exposure',()=>{
 const a=radiometricLight([200,100,50],.005,[0,1,0]);
 assert.deepEqual(linearLightRgb(a),[1,.5,.25]);
 assert.deepEqual(linearLightRgb(radiometricLight([200,100,50],.01)),[2,1,.5]);
 assert.deepEqual(linearLightRgb(radiometricLight([0,0,0],1)),[0,0,0]);
 assert.throws(()=>radiometricLight([100,0,0],1));
});
test('both renderers accept immutable physical light settings',async()=>{
 const input={ambient:radiometricLight([.1,.2,.3],1),directional:radiometricLight([1,.5,.25],1,[0,3,4])};
 for(const backend of ['A','B']){
  const r=await createRenderer(backend,{profile:'mesh'});r.setLighting(input);
  assert.deepEqual(r.getLighting().directional.direction,[0,.6,.8]);
  assert.deepEqual(linearLightRgb(r.getLighting().directional),[1,.5,.25]);
  assert.ok(Object.isFrozen(r.getLighting().ambient.linearRgb));
  const old=r.getLighting();
  assert.throws(()=>r.setLighting({...input,ambient:{linearRgb:[2,0,0],intensity:1}}));
  assert.equal(r.getLighting(),old);
 }
});
test('native backend receives linear channels without hex conversion',()=>{
 const make=()=>({color:{setRGB(...rgb){this.rgb=rgb;},set(){throw Error('Unexpected hex');}},position:{set(){}}});
 const lights={ambient:make(),directional:make(),reflected:make()};
 const input={ambient:radiometricLight([.1,.2,.4],1),directional:radiometricLight([1,.5,.25],1,[0,1,0]),reflected:radiometricLight([0,0,0],1,[0,1,0])};
 syncSceneLights(lights,input);
 assert.deepEqual(lights.directional.color.rgb,[1,.5,.25]);
 assert.equal(lights.directional.intensity,Math.PI);
});
