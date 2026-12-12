import test from 'node:test';
import assert from 'node:assert/strict';
import {distantHdrBounds} from '../renderer/HdrPointBounds.js';
test('point bounds cover maximum sprite size and uncertain depth is isolated',()=>{
 const b=[[1,0,0],[0,1,0],[0,0,1]],s={forward:[0,0,1],right:[1,0,0],up:[0,1,0]};
 const r=distantHdrBounds([0,0,1],b,s,1280,720);
 assert.ok(r[0]<=634&&r[1]<=354&&r[2]>=646&&r[3]>=366);
 assert.equal(distantHdrBounds([0,0,-1],b,s,1280,720),false);
 assert.equal(distantHdrBounds([1,0,.001],b,s,1280,720),null);
});
