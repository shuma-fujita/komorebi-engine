import test from 'node:test';
import assert from 'node:assert/strict';
import {POINT_VERTEX,POINT_FRAGMENT,pointState,pointUniformNames} from '../renderer/DistantPoints.js';
test('physical stars use physical sky background and preserve display gain',()=>{
 const state={forward:[0,0,1],right:[1,0,0],up:[0,1,0],sun:[0,1,0],viewport:[100,100],physicalSky:{}};
 const basis=[[1,0,0],[0,1,0],[0,0,1]];
 assert.equal(pointState(state,basis,1,5).uPhysicalStarMode,1);
 assert.equal(pointState(state,basis,1,5).uStarGain,5);
 assert.equal(pointState({...state,physicalSky:null},basis,1,0).uPhysicalStarMode,0);
 assert.match(POINT_FRAGMENT,/physicalSkyRadiance\(view\)/);
 assert.match(POINT_VERTEX,/uPhysicalStarMode>0.5\?1.0/);
 assert.ok(pointUniformNames.includes('uPhysicalSkyMap'));
});
