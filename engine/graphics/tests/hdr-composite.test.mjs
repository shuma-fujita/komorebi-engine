import test from 'node:test';
import assert from 'node:assert/strict';
import {createHdrPairSpec,groupHdrDraws,createRawHdrPair} from '../renderer/HdrComposite.js';
test('pair budget includes exactly two color buffers and one depth stencil',()=>{
 assert.equal(createHdrPairSpec(1280,720,.003).nominalBytes,33177600);
 assert.throws(()=>createHdrPairSpec(0,1));assert.throws(()=>createRawHdrPair({}, {width:4096,height:4096}),/budget/);
});
test('ordered groups cannot share overlapping pixels; unknown bounds isolated',()=>{
 const draws=[{bounds:[0,0,5,5]},{bounds:[5,0,8,5]},{bounds:[4,0,6,5]},{bounds:null},{bounds:[0,0,1,1]},{bounds:[2,2,3,3],isolate:true},{bounds:[3,3,4,4]}];
 const groups=groupHdrDraws(draws);
 assert.deepEqual(groups.map(g=>g.length),[2,1,1,1,1,1]);assert.deepEqual(groups.flat(),draws);
});
function mock(failAt=0){
 let serial=0,checks=0;const deleted=[],attached=[],bindings=new Map();
 const gl={};for(const k of ['MAX_TEXTURE_SIZE','MAX_RENDERBUFFER_SIZE','TEXTURE_BINDING_2D','RENDERBUFFER_BINDING','FRAMEBUFFER_BINDING','DRAW_FRAMEBUFFER_BINDING','READ_FRAMEBUFFER_BINDING','TEXTURE_2D','RENDERBUFFER','FRAMEBUFFER','DRAW_FRAMEBUFFER','READ_FRAMEBUFFER','DEPTH_STENCIL','DEPTH24_STENCIL8','RGBA','RGBA32F','FLOAT','COLOR_ATTACHMENT0','DEPTH_STENCIL_ATTACHMENT','FRAMEBUFFER_COMPLETE','TEXTURE_MIN_FILTER','TEXTURE_MAG_FILTER','TEXTURE_WRAP_S','TEXTURE_WRAP_T','NEAREST','CLAMP_TO_EDGE'])gl[k]=++serial;
 gl.getParameter=k=>k===gl.MAX_TEXTURE_SIZE||k===gl.MAX_RENDERBUFFER_SIZE?4096:bindings.get(k)||null;
 gl.getExtension=()=>({});for(const k of ['Texture','Framebuffer','Renderbuffer']){gl['create'+k]=()=>({kind:k,id:++serial});gl['delete'+k]=v=>deleted.push(v);}
 gl.bindTexture=(k,v)=>bindings.set(gl.TEXTURE_BINDING_2D,v);gl.bindRenderbuffer=(k,v)=>bindings.set(gl.RENDERBUFFER_BINDING,v);
 gl.bindFramebuffer=(k,v)=>{if(k===gl.FRAMEBUFFER){bindings.set(gl.FRAMEBUFFER_BINDING,v);bindings.set(gl.DRAW_FRAMEBUFFER_BINDING,v);bindings.set(gl.READ_FRAMEBUFFER_BINDING,v);}else bindings.set(k===gl.DRAW_FRAMEBUFFER?gl.DRAW_FRAMEBUFFER_BINDING:gl.READ_FRAMEBUFFER_BINDING,v);};
 for(const k of ['renderbufferStorage','texParameteri','texImage2D','framebufferTexture2D'])gl[k]=()=>{};
 gl.framebufferRenderbuffer=(...a)=>attached.push(a[3]);gl.checkFramebufferStatus=()=>++checks===failAt?0:gl.FRAMEBUFFER_COMPLETE;
 return {gl,deleted,attached,bindings};
}
test('read/write identities are distinct, depth shared, commit and abort transactional',()=>{
 for(const webgl2 of [false,true]){
 const {gl,deleted,attached}=mock();const draw={},read={};gl.bindFramebuffer(gl.FRAMEBUFFER,draw);if(webgl2)gl.bindFramebuffer(gl.READ_FRAMEBUFFER,read);
 const p=createRawHdrPair(gl,{width:8,height:8,webgl2});
 assert.equal(gl.getParameter(webgl2?gl.DRAW_FRAMEBUFFER_BINDING:gl.FRAMEBUFFER_BINDING),draw);if(webgl2)assert.equal(gl.getParameter(gl.READ_FRAMEBUFFER_BINDING),read);
 const a=p.current(),tx=p.beginComposite();assert.equal(tx.read,a);assert.notEqual(tx.read.texture,tx.write.texture);assert.equal(attached[0],attached[1]);assert.equal(tx.read.depthStencil,tx.write.depthStencil);
 assert.throws(()=>p.beginComposite());p.abortComposite();assert.equal(p.current(),a);assert.throws(()=>p.commitComposite());
 const next=p.beginComposite().write;assert.equal(p.commitComposite(),next);assert.equal(p.current(),next);
 p.dispose();p.dispose();assert.equal(deleted.length,5);assert.throws(()=>p.current());
 }
});
test('second incomplete attachment releases all allocated resources',()=>{
 const {gl,deleted}=mock(2);assert.throws(()=>createRawHdrPair(gl,{width:8,height:8}),/Incomplete/);assert.equal(deleted.length,5);
});
