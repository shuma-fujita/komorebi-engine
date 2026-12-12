import test from 'node:test';
import assert from 'node:assert/strict';
import {executeHdrGroups} from '../renderer/HdrCompositePass.js';
function harness(){
 let current=0,pending=false;const calls=[];
 const pair={current:()=>current,beginComposite(){assert.equal(pending,false);pending=true;return {read:current,write:1-current};},commitComposite(){assert.ok(pending);current=1-current;pending=false;calls.push('commit');},abortComposite(){pending=false;calls.push('abort');}};
 const backend={copy(r,w){assert.notEqual(r,w);calls.push('copy');},renderGroup(tx,g){for(const op of g)op.draw(tx.read,tx.write);}};
 return {pair,backend,calls};
}
test('one copy per non-overlapping ordered group, commits only after draws',()=>{
 const {pair,backend,calls}=harness();
 const op=(n,bounds)=>({bounds,draw(r,w){assert.notEqual(r,w);calls.push(n);}});
 const result=executeHdrGroups(pair,backend,[op('a',[0,0,2,2]),op('b',[2,0,4,2]),op('c',[1,0,3,2])]);
 assert.deepEqual(calls,['copy','a','b','commit','copy','c','commit']);assert.deepEqual(result,{target:0,swaps:2,draws:3});
});
test('copy or draw failure aborts unpublished target; retry remains possible',()=>{
 for(const stage of ['copy','draw']){
  const {pair,backend,calls}=harness();const good=()=>{};
  const bad={...backend};if(stage==='copy')bad.copy=()=>{throw Error('failure');};
  assert.throws(()=>executeHdrGroups(pair,bad,[{draw:stage==='draw'?()=>{throw Error('failure');}:good}]),/failure/);
  assert.equal(pair.current(),0);assert.equal(calls.at(-1),'abort');
  assert.equal(executeHdrGroups(pair,backend,[{draw:good}]).target,1);
 }
});
test('empty and invalid inputs cannot alter target',()=>{
 const {pair,backend,calls}=harness();
 assert.deepEqual(executeHdrGroups(pair,backend,[]),{target:0,swaps:0,draws:0});
 assert.throws(()=>executeHdrGroups(pair,backend,[{draw(){}},{}]),/Invalid/);assert.deepEqual(calls,[]);
});
