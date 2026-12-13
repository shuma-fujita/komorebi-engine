import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {POINT_FRAGMENT} from '../renderer/DistantPoints.js';
import {DISTANT_SOURCE_GLSL} from '../renderer/DistantSources.js';
import {humanLightScale} from '../renderer/HumanLightScale.js';
const mesh=readFileSync(new URL('../renderer/MeshRendererA.js',import.meta.url),'utf8');
test('human star contrast uses adapted background and retains relative source scale',()=>{
 const gain=humanLightScale([29.618516908101547,26.09051548400554,13.848205575546867]).gain;
 const contrast=x=>{const t=Math.max(0,Math.min(1,(x-.001)/.044));return 1-t*t*(3-2*t);};
 assert.equal(contrast(1.46154177*gain),0);
 assert.ok(contrast(1.46154177*.003)>.98);
 assert.ok(POINT_FRAGMENT.includes('uHumanSkyEnabled>0.5&&contrast<=0.0)discard'));
 assert.ok(POINT_FRAGMENT.includes('star/(uHumanSkyEnabled>0.5?uHumanSkyScale:1.0)'));
 assert.ok(DISTANT_SOURCE_GLSL.includes('max(scattered.r,max(scattered.g,scattered.b))*scale'));
 assert.ok(DISTANT_SOURCE_GLSL.includes('return vec3(s*s*0.35*contrast*transmission)/scale;'));
});
test('human reflection precedes the unchanged emission and glow paths',()=>{
 assert.ok(mesh.indexOf('lit=humanSkyDisplay(reflectance*incident)')<mesh.indexOf('if(uEmissionStrength>0.0)'));
 assert.ok(mesh.includes('emissionLinearToSrgb(addSurfaceEmission(emissionSrgbToLinear(clamp(lit,0.0,1.0)),emissionSrgbToLinear(base)'));
 assert.ok(mesh.includes('if(uGlow){'));
});
