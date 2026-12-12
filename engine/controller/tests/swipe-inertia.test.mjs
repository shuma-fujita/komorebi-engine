import test from 'node:test';
import assert from 'node:assert/strict';
import {SwipeInertia} from '../input/SwipeInertia.js';
function swipe(speed,release=80){const s=new SwipeInertia();s.begin(0,0,0);s.move(speed*.04,0,40);s.move(speed*.08,0,80);s.release(release);return s;}
test('threshold, direction, and stronger swipe',()=>{assert.equal(swipe(200).take(100).x,0);assert(swipe(1000).take(100).x>swipe(500).take(100).x);assert(swipe(-1000).take(100).x<0);});
test('idle release and reset do not coast',()=>{assert.equal(swipe(1000,150).take(200).x,0);const s=swipe(1000);s.begin(0,0,90);assert.equal(s.take(100).x,0);s.clear();assert.equal(s.take(200).x,0);});
test('integrated displacement is independent of frame partition',()=>{function run(step){const s=swipe(1000);let x=0;for(let t=80+step;t<2080;t+=step)x+=s.take(t).x;x+=s.take(2080).x;assert.equal(s.take(3000).x,0);return x;}assert(Math.abs(run(10)-run(33))<1e-8);});
