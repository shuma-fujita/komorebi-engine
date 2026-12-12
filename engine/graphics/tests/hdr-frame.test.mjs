import test from 'node:test';
import assert from 'node:assert/strict';
import {createHdrStorageSpec,sampleHdrGrid,createObserverMeter,createRawHdrTarget,HDR_PRESENT_GLSL} from '../renderer/HdrFrame.js';
test('storage budget and dimensions',()=>{
 assert.equal(createHdrStorageSpec(1920,1080).nominalBytes,41472000);
 assert.throws(()=>createHdrStorageSpec(0,1));assert.throws(()=>createHdrStorageSpec(1,1,0));
});
test('linear HDR samples recover physical scale and preserve high values',()=>{
 const pixels=new Float32Array([0,0,0,1,1e6,2e6,3e6,1,2,4,6,1,4,8,12,1]);
 assert.deepEqual(sampleHdrGrid(pixels,2,2,{scale:2}),[[0,0,0],[5e5,1e6,1.5e6],[1,2,3],[2,4,6]]);
 assert.deepEqual(sampleHdrGrid(pixels,2,2,{columns:1,rows:1,scale:2}),[[2,4,6]]);
 assert.throws(()=>sampleHdrGrid(new Float32Array([-1,0,0]),1,1,{channels:3}));
});
test('measurement and temporal state are independent per observer',()=>{
 const a=createObserverMeter(),b=createObserverMeter();assert.throws(()=>a.advance(0,[1,1,1]));
 a.measure([[1,1,1]]);b.measure([[1e-6,1e-6,1e-6]]);
 const day=a.advance(0,[1,1,1]),night=b.advance(0,[1,1,1]);assert.equal(day.state.cone,1);assert.equal(night.state.cone,0);
 a.measure([[1e-6,1e-6,1e-6]]);const next=a.advance(1,[1,1,1]);assert.ok(next.state.gain>day.state.gain&&next.state.gain<night.state.gain);
 a.reset();assert.throws(()=>a.advance(0,[1,1,1]));assert.ok(HDR_PRESENT_GLSL.includes('stored/storageScale'));
});
test('reject unsupported or oversized targets before allocation',()=>{
 assert.throws(()=>createRawHdrTarget({}, {width:4096,height:4096}),/budget/);
 const gl={getParameter:()=>4096,getExtension:()=>null};
 assert.throws(()=>createRawHdrTarget(gl,{width:8,height:8}),/unavailable/);
});
