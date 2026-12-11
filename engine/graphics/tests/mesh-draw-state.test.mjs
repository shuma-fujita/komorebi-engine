import test from 'node:test';
import assert from 'node:assert/strict';
import {MeshDrawState} from '../renderer/MeshDrawState.js';
function fake(){const calls=[];const gl=new Proxy({TEXTURE0:10,TEXTURE_2D:20,ARRAY_BUFFER:30,FLOAT:40,TRIANGLES:50},{get(t,k){return k in t?t[k]:(...args)=>calls.push([k,...args]);}});return {gl,calls};}
const l=Object.fromEntries(['offset','rotation','opacity','glow','useImage','emissionStrength','emissionFull','emissionTint','position','normal','color','uv'].map(k=>[k,k]));
test('cache suppresses repeated state, never draw calls, and resets per pass',()=>{
 const {gl,calls}=fake(),sample={},white={},entry={buffers:{position:{},normal:{}},count:3},obj={position:[1,2,3],opacity:1,surface:{color:0x123456}};
 const state=new MeshDrawState(gl,l,white,sample);state.draw(obj,entry,false);const first=calls.length;
 state.draw(obj,entry,false);assert.equal(calls.length,first+1);assert.equal(calls.at(-1)[0],'drawArrays');assert.ok(sample.relightStateSkipped>0);
 obj.position[0]=4;obj.surface.color=0xffffff;state.draw(obj,entry,false);
 assert.ok(calls.slice(first+1).some(c=>c[0]==='uniform3fv'&&c[1]==='offset'));assert.ok(calls.slice(first+1).some(c=>c[0]==='vertexAttrib3f'));
 const before=calls.length;new MeshDrawState(gl,l,white).draw(obj,entry,false);assert.ok(calls.length>before+1);
});
test('attribute and texture changes are not suppressed',()=>{
 const {gl,calls}=fake(),state=new MeshDrawState(gl,l,{}),obj={position:[0,0,0],opacity:1,surface:{color:0xffffff,texture:{},emission:{strength:1,full:false,tint:[1,1,1],mask:{}}}},entry={buffers:{position:{},normal:{},color:{},uv:{}},count:6};
 state.draw(obj,entry,true);const before=calls.length;state.draw({...obj,surface:{color:0xff0000}}, {buffers:{position:entry.buffers.position,normal:entry.buffers.normal},count:6},true);
 const c=calls.slice(before);assert.ok(c.some(x=>x[0]==='disableVertexAttribArray'&&x[1]==='color'));assert.ok(c.some(x=>x[0]==='disableVertexAttribArray'&&x[1]==='uv'));assert.ok(c.some(x=>x[0]==='uniform1f'&&x[1]==='emissionStrength'&&x[2]===0));assert.ok(c.some(x=>x[0]==='bindTexture'));assert.equal(c.at(-1)[0],'drawArrays');
});
