import test from 'node:test';
import assert from 'node:assert/strict';
import {prepareSkyRadiance,skyRadianceValues,PHYSICAL_SKY_GLSL} from '../renderer/PhysicalSky.js';
import {SKY_FRAGMENT} from '../renderer/Atmosphere.js';
import {SUN_FRAGMENT} from '../renderer/SunDisplay.js';
import {MOON_FRAGMENT} from '../renderer/MoonDisplay.js';
import {POINT_FRAGMENT} from '../renderer/DistantPoints.js';
import {hdrSkyFragment,hdrDiscFragment,hdrPointFragment} from '../renderer/MeshHdrCommon.js';
const input={table:{width:2,height:2,basis:[[1,0,0],[0,1,0],[0,0,1]],copyData:()=>new Float32Array(16)},exposure:.003};
test('human sky is opt-in and uses a separate scale from stored radiance',()=>{
 const old=skyRadianceValues(prepareSkyRadiance(input));
 assert.equal(old.uHumanSkyEnabled,0);assert.equal(old.uHumanSkyScale,1);
 const t=prepareSkyRadiance({...input,humanWhite:[29.618516908101547,26.09051548400554,13.848205575546867]});
 const u=skyRadianceValues(t);
 assert.equal(u.uHumanSkyEnabled,1);assert.equal(u.uPhysicalSkyExposure,.003);
 assert.ok(Math.abs(u.uHumanSkyScale*.003-.03852573743719306)<1e-12);
 assert.equal(u.uHumanSkyCone,1);
 assert.throws(()=>prepareSkyRadiance({...input,exposure:0,humanWhite:[1,1,1]}));
});
test('existing sky and disc paths use human display only when enabled',()=>{
 assert.ok(PHYSICAL_SKY_GLSL.includes('highp vec3 humanSkyDisplay'));
 for(const s of [SKY_FRAGMENT,SUN_FRAGMENT,MOON_FRAGMENT,POINT_FRAGMENT])assert.ok(s.includes('uHumanSkyEnabled>0.5?humanSkyDisplay('));
 assert.ok(hdrSkyFragment(SKY_FRAGMENT).includes('gl_FragColor=vec4(radiance,1.0);'));
 for(const s of [SUN_FRAGMENT,MOON_FRAGMENT])assert.ok(hdrDiscFragment(s).includes('return sky+L*coverage;'));
 assert.ok(hdrPointFragment(POINT_FRAGMENT).includes('gl_FragColor=vec4(vSourceColor*transmission*vStrength,profile);'));
});
