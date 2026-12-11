import test from 'node:test';
import assert from 'node:assert/strict';
import {createSyntheticStarField} from '../celestial/star-field.js';
const options={seed:42,count:1000,bandCount:500,galacticNormal:[.4,.5,.6],bandWidth:.2};
const dot=(a,b)=>a.reduce((s,v,i)=>s+v*b[i],0);
test('fixed reproducible unit directions and finite nonnegative radiance',()=>{
 const a=createSyntheticStarField(options),b=createSyntheticStarField(options);
 assert.deepEqual(a,b);assert.notDeepEqual(a,createSyntheticStarField({...options,seed:43}));
 assert.equal(a.stars.length,1500);
 assert.ok(Object.isFrozen(a.stars)&&Object.isFrozen(a.stars[0].direction));
 for(const s of a.stars){assert.ok(Math.abs(Math.hypot(...s.direction)-1)<1e-12);assert.ok(Number.isFinite(s.radiance)&&s.radiance>0);}
 const mean=[0,1,2].map(i=>a.stars.slice(0,1000).reduce((sum,s)=>sum+s.direction[i],0)/1000);
 assert.ok(Math.hypot(...mean)<.12);
});
test('galactic sources stay within supplied band, arbitrary orientation',()=>{
 const a=createSyntheticStarField(options);
 for(const s of a.stars.slice(options.count))assert.ok(Math.abs(dot(s.direction,a.galacticBand.normal))<=Math.sin(options.bandWidth)+1e-12);
 assert.throws(()=>createSyntheticStarField({...options,galacticNormal:[0,0,0]}));
});
