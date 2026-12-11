import test from 'node:test';
import assert from 'node:assert/strict';
import {createFrameRateMeter} from '../renderer/FrameRateMeter.js';
test('frame rate uses real elapsed time and resets between sessions',()=>{
 const values=[],meter=createFrameRateMeter(v=>values.push(v));
 for(let i=0;i<=10;i++)meter.frame(i*100);
 assert.deepEqual(values,[10]);
 meter.reset();
 meter.frame(9000);meter.frame(9500);meter.frame(10000);
 assert.deepEqual(values,[10,null,2]);
});
