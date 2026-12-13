import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {HUMAN_LIGHT_DISPLAY_GLSL,PHYSICAL_SKY_GLSL} from '../renderer/PhysicalSky.js';
const mesh=readFileSync(new URL('../renderer/MeshRendererA.js',import.meta.url),'utf8');
test('sky and mesh use the same display function without an extra pass',()=>{
 assert.ok(PHYSICAL_SKY_GLSL.includes(HUMAN_LIGHT_DISPLAY_GLSL));
 assert.ok(mesh.includes('${HUMAN_LIGHT_DISPLAY_GLSL}'));
 assert.ok(mesh.includes('humanSkyDisplay(reflectance*incident)'));
 assert.ok(mesh.includes('direct*((uHdrObserver||human)?0.3183098861837907:1.0)'));
 assert.ok(mesh.includes('bool human=!uHdrObserver&&uHumanSkyEnabled>0.5'));
});
test('human mesh keeps the existing emission and shadow paths',()=>{
 assert.ok(mesh.includes('emissionLinearToSrgb(addSurfaceEmission(emissionSrgbToLinear(clamp(lit,0.0,1.0)),emissionSrgbToLinear(base)'));
 assert.ok(mesh.includes('gl.uniform2f(this.location.shadowEnabled,mask&64?1:0,mask&128?1:0)'));
 assert.ok(mesh.includes('skyRadianceValues(this.hdrObserver?null:this.physicalSky)'));
});
