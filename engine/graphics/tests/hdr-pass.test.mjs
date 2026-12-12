import test from 'node:test';
import assert from 'node:assert/strict';
import {hdrGridSize,decodeHdrSamples,createHdrObserverSession} from '../renderer/HdrPass.js';
test('measurement dimensions and float RGB decoding',()=>{
 assert.deepEqual(hdrGridSize(1920,1080),[32,18]);assert.deepEqual(hdrGridSize(3,2),[3,2]);
 assert.throws(()=>hdrGridSize(0,1));assert.deepEqual(decodeHdrSamples(new Float32Array([1e6,2e6,3e6,1,0,0,0,1])),[[1e6,2e6,3e6],[0,0,0]]);
 for(const d of [[0,0,0,0],[NaN,0,0,1],[-1,0,0,1],[1,2,3]])assert.throws(()=>decodeHdrSamples(d));
});
test('session meters periodically but advances and presents each frame',()=>{
 let n=0,p=0,L=1;const pass={measure(){n++;return [[L,L,L]];},present(target,u){p++;assert.ok(u.gain>0);}};
 const s=createHdrObserverSession(pass,{interval:.25});const a=s.frame({},[1,1,1],0);assert.equal(a.measured,true);
 L=1e-6;assert.equal(s.frame({},[1,1,1],.1).measured,false);const b=s.frame({},[1,1,1],.15);assert.equal(b.measured,true);assert.ok(b.state.gain>a.state.gain&&b.state.gain<b.target.gain);
 assert.equal(n,2);assert.equal(p,3);s.reset();assert.equal(s.frame({},[1,1,1],0).measured,true);assert.throws(()=>s.frame({},[1,1,1],-1));
});
