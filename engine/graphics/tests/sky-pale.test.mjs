import test from 'node:test';import assert from 'node:assert/strict';import {skyDisplayRgb,ATMOSPHERE_MODEL_GLSL} from '../renderer/AtmosphereModel.js';
test('optional sky desaturation preserves black and default',()=>{assert.deepEqual(skyDisplayRgb([0,0,0],{disablePale:true}),[0,0,0]);const rgb=[.08,.2,.4];assert.deepEqual(skyDisplayRgb(rgb),skyDisplayRgb(rgb,{disablePale:true}));assert.ok(skyDisplayRgb(rgb)[0]<skyDisplayRgb(rgb,{disablePale:false})[0]);});

test('GLSL white blend uses declared opt-in uniform, not obsolete disable uniform',()=>{assert.match(ATMOSPHERE_MODEL_GLSL,/uniform mediump float uEnableLegacySkyPale;/);assert.match(ATMOSPHERE_MODEL_GLSL,/float pale=uEnableLegacySkyPale\*/);assert.doesNotMatch(ATMOSPHERE_MODEL_GLSL,/uDisableSkyPale/);});

import {POINT_VERTEX,POINT_FRAGMENT} from '../renderer/DistantPoints.js';
test('shared star shader uniform has identical explicit precision in both stages',()=>{for(const source of [POINT_VERTEX,POINT_FRAGMENT])assert.match(source,/uniform mediump float uEnableLegacySkyPale;/);});
