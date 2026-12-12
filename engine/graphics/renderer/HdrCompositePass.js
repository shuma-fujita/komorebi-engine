import {groupHdrDraws} from './HdrComposite.js';

// Execute ordered, non-overlapping groups. The backend owns color copy and
// GL state. A failed group never publishes its write target. Earlier groups
// remain committed; the caller must discard the frame if any group fails.
export function executeHdrGroups(pair,backend,draws){
 if(!Array.isArray(draws)||draws.some(d=>typeof d?.draw!=='function'))throw TypeError('Invalid HDR draw');
 const groups=groupHdrDraws(draws);let swaps=0;
 for(const group of groups){
  const tx=pair.beginComposite();
  try{
   backend.copy(tx.read,tx.write);
   backend.renderGroup(tx,group);
   pair.commitComposite();swaps++;
  }catch(e){pair.abortComposite();throw e;}
 }
 return {target:pair.current(),swaps,draws:draws.length};
}

// Explicit raw GL ownership. The copy pass restores every state it modifies.
// Mesh callbacks own their own program, texture/vertex bindings, depth test,
// stencil function and cull state; they may not modify depth/stencil contents,
// change render target, use fixed-function blending or sample the write texture.
// A draw with self-overlapping fragments must be split before submission.
export function createRawHdrCompositePass(gl,{webgl2=false}={}){
 if(!gl.getShaderPrecisionFormat(gl.FRAGMENT_SHADER,gl.HIGH_FLOAT)?.precision)throw Error('HDR copy requires fragment highp');
 const ext=webgl2?null:gl.getExtension('OES_vertex_array_object');
 if(!webgl2&&!ext)throw Error('HDR copy requires vertex array objects');
 const vaoBinding=webgl2?gl.VERTEX_ARRAY_BINDING:ext.VERTEX_ARRAY_BINDING_OES;
 const bindVao=v=>webgl2?gl.bindVertexArray(v):ext.bindVertexArrayOES(v);
 const newVao=()=>webgl2?gl.createVertexArray():ext.createVertexArrayOES();
 const deleteVao=v=>webgl2?gl.deleteVertexArray(v):ext.deleteVertexArrayOES(v);
 const resources=[];let disposed=false,vao=null,program=null,buffer=null,sampler=null,sourceSize=null;
 const own=(kind,v)=>{if(!v)throw Error('HDR copy allocation failed: '+kind);resources.push([kind,v]);return v;};
 const dispose=()=>{if(disposed)return;disposed=true;if(vao)deleteVao(vao);for(const [k,v] of resources.splice(0).reverse())gl['delete'+k](v);};
 const live=()=>{if(disposed)throw Error('HDR composite pass disposed');};
 const compile=(type,s)=>{const shader=own('Shader',gl.createShader(type));gl.shaderSource(shader,s);gl.compileShader(shader);if(!gl.getShaderParameter(shader,gl.COMPILE_STATUS))throw Error(gl.getShaderInfoLog(shader));return shader;};
 const oldVao=gl.getParameter(vaoBinding),oldBuffer=gl.getParameter(gl.ARRAY_BUFFER_BINDING);
 try{
  const vs=webgl2?'#version 300 es\nin vec2 position;void main(){gl_Position=vec4(position,0.,1.);}':'attribute vec2 position;void main(){gl_Position=vec4(position,0.,1.);}';
  const fs=webgl2?'#version 300 es\nprecision highp float;uniform sampler2D source;uniform vec2 size;out vec4 pixel;void main(){pixel=texture(source,gl_FragCoord.xy/size);}':'precision highp float;uniform sampler2D source;uniform vec2 size;void main(){gl_FragColor=texture2D(source,gl_FragCoord.xy/size);}';
  program=own('Program',gl.createProgram());gl.attachShader(program,compile(gl.VERTEX_SHADER,vs));gl.attachShader(program,compile(gl.FRAGMENT_SHADER,fs));gl.linkProgram(program);
  if(!gl.getProgramParameter(program,gl.LINK_STATUS))throw Error(gl.getProgramInfoLog(program));
  sampler=gl.getUniformLocation(program,'source');sourceSize=gl.getUniformLocation(program,'size');
  const pos=gl.getAttribLocation(program,'position');if(pos<0||sampler===null||sourceSize===null)throw Error('HDR copy shader interface missing');
  vao=newVao();if(!vao)throw Error('HDR copy VAO allocation failed');bindVao(vao);
  buffer=own('Buffer',gl.createBuffer());gl.bindBuffer(gl.ARRAY_BUFFER,buffer);gl.bufferData(gl.ARRAY_BUFFER,new Float32Array([-1,-1,3,-1,-1,3]),gl.STATIC_DRAW);gl.enableVertexAttribArray(pos);gl.vertexAttribPointer(pos,2,gl.FLOAT,false,0,0);
 }catch(e){dispose();throw e;}finally{bindVao(oldVao);gl.bindBuffer(gl.ARRAY_BUFFER,oldBuffer);}
 const caps=[gl.BLEND,gl.DEPTH_TEST,gl.STENCIL_TEST,gl.CULL_FACE,gl.SCISSOR_TEST,gl.DITHER,gl.SAMPLE_ALPHA_TO_COVERAGE,gl.SAMPLE_COVERAGE,...(webgl2?[gl.RASTERIZER_DISCARD]:[])];
 const fbBinding=webgl2?gl.DRAW_FRAMEBUFFER_BINDING:gl.FRAMEBUFFER_BINDING;
 const bindTarget=f=>gl.bindFramebuffer(webgl2?gl.DRAW_FRAMEBUFFER:gl.FRAMEBUFFER,f);
 function validate(read,write){
  if(!read?.texture||!write?.texture||!read.framebuffer||!write.framebuffer||read.texture===write.texture||read.framebuffer===write.framebuffer||read.width!==write.width||read.height!==write.height||read.scale!==write.scale||!read.depthStencil||read.depthStencil!==write.depthStencil)throw Error('Invalid HDR copy pair');
 }
 function copy(read,write){
  live();validate(read,write);
  const prev={f:gl.getParameter(fbBinding),vp:gl.getParameter(gl.VIEWPORT),p:gl.getParameter(gl.CURRENT_PROGRAM),vao:gl.getParameter(vaoBinding),active:gl.getParameter(gl.ACTIVE_TEXTURE),mask:gl.getParameter(gl.COLOR_WRITEMASK),depth:gl.getParameter(gl.DEPTH_WRITEMASK),enabled:caps.map(c=>gl.isEnabled(c))};
  gl.activeTexture(gl.TEXTURE0);const oldTex=gl.getParameter(gl.TEXTURE_BINDING_2D),oldSampler=webgl2?gl.getParameter(gl.SAMPLER_BINDING):null;
  try{
   if(webgl2)gl.bindSampler(0,null);
   gl.bindTexture(gl.TEXTURE_2D,read.texture);bindTarget(write.framebuffer);gl.viewport(0,0,write.width,write.height);
   caps.forEach(c=>gl.disable(c));gl.colorMask(true,true,true,true);gl.depthMask(false);
   gl.useProgram(program);bindVao(vao);gl.uniform1i(sampler,0);gl.uniform2f(sourceSize,read.width,read.height);gl.drawArrays(gl.TRIANGLES,0,3);
   if(gl.isContextLost())throw Error('HDR copy context lost');
  }finally{
   bindVao(prev.vao);gl.useProgram(prev.p);bindTarget(prev.f);gl.viewport(...prev.vp);
   gl.activeTexture(gl.TEXTURE0);gl.bindTexture(gl.TEXTURE_2D,oldTex);if(webgl2)gl.bindSampler(0,oldSampler);gl.activeTexture(prev.active);
   gl.colorMask(...prev.mask);gl.depthMask(prev.depth);caps.forEach((c,i)=>prev.enabled[i]?gl.enable(c):gl.disable(c));
  }
 }
 function renderGroup(tx,group){
  live();validate(tx.read,tx.write);
  const prev={f:gl.getParameter(fbBinding),vp:gl.getParameter(gl.VIEWPORT),blend:gl.isEnabled(gl.BLEND),depth:gl.getParameter(gl.DEPTH_WRITEMASK),front:gl.getParameter(gl.STENCIL_WRITEMASK),back:gl.getParameter(gl.STENCIL_BACK_WRITEMASK),mask:gl.getParameter(gl.COLOR_WRITEMASK)};
  try{
   bindTarget(tx.write.framebuffer);gl.viewport(0,0,tx.write.width,tx.write.height);
   for(const op of group){
    gl.disable(gl.BLEND);gl.depthMask(false);gl.stencilMask(0);gl.colorMask(true,true,true,true);
    op.draw(tx.read,tx.write);
    if(gl.getParameter(fbBinding)!==tx.write.framebuffer||gl.isEnabled(gl.BLEND)||gl.getParameter(gl.DEPTH_WRITEMASK)||gl.getParameter(gl.STENCIL_WRITEMASK)!==0||gl.getParameter(gl.STENCIL_BACK_WRITEMASK)!==0)throw Error('HDR draw violated pass ownership');
    if(gl.isContextLost())throw Error('HDR composite context lost');
   }
  }finally{
   bindTarget(prev.f);gl.viewport(...prev.vp);prev.blend?gl.enable(gl.BLEND):gl.disable(gl.BLEND);gl.depthMask(prev.depth);gl.stencilMaskSeparate(gl.FRONT,prev.front);gl.stencilMaskSeparate(gl.BACK,prev.back);gl.colorMask(...prev.mask);
  }
 }
 const backend={copy,renderGroup};
 return Object.freeze({copy,execute(pair,draws){live();return executeHdrGroups(pair,backend,draws);},dispose});
}
