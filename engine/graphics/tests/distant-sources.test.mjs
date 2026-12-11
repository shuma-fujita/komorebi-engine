import test from 'node:test';
import assert from 'node:assert/strict';
import {rasterizeDistantSources} from '../renderer/DistantSources.js';
test('distant source raster is deterministic, wraps longitude, and preserves empty sky',()=>{
 const empty=rasterizeDistantSources([],64,32);
 assert.equal(empty.pixels.length,64*32*4);
 assert.ok(empty.pixels.every(v=>v===0));
 const stars=[{direction:[-1,0,0],radiance:1}];
 const a=rasterizeDistantSources(stars,64,32),b=rasterizeDistantSources(stars,64,32);
 assert.deepEqual(a,b);
 assert.ok(a.pixels[(16*64)*4]>0);
 assert.ok(a.pixels[(16*64+63)*4]>0);
 assert.equal(a.pixels[(16*64+32)*4],0);
});
