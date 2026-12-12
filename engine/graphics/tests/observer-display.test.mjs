import test from 'node:test';
import assert from 'node:assert/strict';
import {meter,humanState,toneV3,adaptationWhite,observerUniforms,advanceObserver,OBSERVER_DISPLAY_GLSL} from '../renderer/ObserverDisplay.js';
test('meter is scale equivariant and excludes sparse highlights',()=>{
 assert.ok(Math.abs(meter([[2,2,2],[2,2,2]])-2)<1e-10);
 assert.ok(Math.abs(meter([...Array.from({length:99},()=>[1,1,1]),[1e8,1e8,1e8]])-1)<1e-9);
 assert.ok(Math.abs(meter([[1,2,3],[2,3,4]])*10-meter([[10,20,30],[20,30,40]]))<1e-9);
});
test('observer day and night are driven by incident luminance',()=>{
 const day=humanState(1),night=humanState(1e-6);
 assert.equal(day.cone,1);assert.equal(night.cone,0);assert.ok(night.anchor<day.anchor);
 assert.equal(new Set(toneV3([1e-6,2e-6,3e-6],night,[2,1,.5])).size,1);
 assert.deepEqual(toneV3([0,0,0],day,[1,1,1]),[0,0,0]);
});
test('display remains finite in the researched HDR range',()=>{
 for(const L of [1e-6,1e-4,.01,1,100])for(const v of [0,1e-9,1e-6,.0001,.01,.18,1,100,1e4,1e7,1e12])for(const c of [[1,1,1],[1,0,0],[0,1,0],[0,0,1],[.1,.5,1],[1,.3,.05]])assert.ok(toneV3(c.map(x=>Math.fround(x*v)),humanState(L),[2,1,.5]).every(x=>Number.isInteger(x)&&x>=0&&x<=255));
});
test('white factors and explicit uniform validation',()=>{
 assert.deepEqual(adaptationWhite([2,2,2],1),[1,1,1]);assert.deepEqual(observerUniforms(humanState(1e-6),[2,1,.5]).factors,[1,1,1]);
 assert.throws(()=>observerUniforms({gain:NaN,cone:1},[1,1,1]));assert.throws(()=>observerUniforms(humanState(1),[-1,1,1]));assert.ok(OBSERVER_DISPLAY_GLSL.includes('observerDisplay('));
});
test('temporal adaptation is independent of subdivision for fixed target',()=>{
 const a=humanState(1),b=humanState(1e-6),one=advanceObserver(a,b,2),two=advanceObserver(advanceObserver(a,b,1),b,1);
 assert.ok(Math.abs(one.gain-two.gain)<1e-9);assert.ok(Math.abs(one.cone-two.cone)<1e-9);assert.ok(one.gain>a.gain&&one.gain<b.gain);assert.throws(()=>advanceObserver(a,b,-1));
});
