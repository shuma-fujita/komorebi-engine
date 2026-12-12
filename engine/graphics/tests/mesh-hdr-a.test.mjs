import test from 'node:test';
import assert from 'node:assert/strict';
import {prepareHdrObserver,hdrSkyFragment,hdrDiscFragment,hdrPointFragment} from '../renderer/MeshHdrA.js';
import {SKY_FRAGMENT} from '../renderer/Atmosphere.js';
import {SUN_FRAGMENT} from '../renderer/SunDisplay.js';
import {MOON_FRAGMENT} from '../renderer/MoonDisplay.js';
import {POINT_FRAGMENT} from '../renderer/DistantPoints.js';
import {MeshRendererA} from '../renderer/MeshRendererA.js';
test('HDR A opt-in settings preserve existing path and validate input',()=>{
 const a=new MeshRendererA();assert.equal(a.hdrObserver,null);
 const input={inputExposure:.003,white:[1,2,3]};a.setHdrObserver(input);input.white[0]=9;assert.equal(a.hdrObserver.white[0],1);
 assert.throws(()=>a.setHdrObserver({inputExposure:0,white:[1,1,1]}));assert.throws(()=>a.validateHdrFrame());a.setHdrObserver(null);assert.equal(a.hdrObserver,null);
 assert.throws(()=>prepareHdrObserver({inputExposure:1,white:[NaN,0,0]}));
});
test('HDR background variants avoid prior display mapping',()=>{
 assert.ok(hdrSkyFragment(SKY_FRAGMENT).includes('gl_FragColor=vec4(radiance,1.0);'));
 for(const s of [SUN_FRAGMENT,MOON_FRAGMENT])assert.ok(hdrDiscFragment(s).includes('return sky+L*coverage;'));
 assert.ok(hdrPointFragment(POINT_FRAGMENT).includes('gl_FragColor=vec4(vSourceColor*transmission*vStrength,profile);'));
});
