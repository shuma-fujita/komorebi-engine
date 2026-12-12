import {createRawHdrTarget,createObserverMeter,HDR_METER_GLSL,HDR_PRESENT_GLSL} from './HdrFrame.js';

export function hdrGridSize(width,height,columns=32,rows=18){
 if(![width,height,columns,rows].every(v=>Number.isSafeInteger(v)&&v>0))throw new RangeError('Invalid meter dimensions');
 return [Math.min(width,columns),Math.min(height,rows)];
}
export function decodeHdrSamples(data){
 if(!data.length||data.length%4)throw new RangeError('Invalid RGBA meter data');
 const samples=[];
 for(let i=0;i<data.length;i+=4){
  const rgb=[data[i],data[i+1],data[i+2]];
  if(data[i+3]!==1||!rgb.every(v=>Number.isFinite(v)&&v>=0))throw new Error('Invalid HDR meter pixel');
  samples.push(rgb);
 }
 return samples;
}
const VS='attribute vec2 aPosition; varying vec2 uv; void main(){gl_Position=vec4(aPosition,0.,1.);uv=aPosition*.5+.5;}';
const METER_FS=`precision highp float; varying vec2 uv; uniform sampler2D source; uniform vec2 sourceSize; uniform float storageScale;
${HDR_METER_GLSL}
void main(){gl_FragColor=vec4(hdrMeterSample(source,uv,sourceSize,storageScale),1.);}`;
const PRESENT_FS=`precision highp float; varying vec2 uv; uniform sampler2D source; uniform float storageScale,gain,cone; uniform vec3 factors;
${HDR_PRESENT_GLSL}
void main(){gl_FragColor=vec4(hdrPresent(texture2D(source,uv).rgb,storageScale,factors,gain,cone),1.);}`;

// Raw WebGL1 pass, intended for explicit ownership at the end of scene rendering.
// Restores framebuffer, viewport, program, texture unit, masks, enables, and
// vertex attribute state. Three.js callers must additionally manage its state cache.
export function createRawHdrPass(gl,{columns=32,rows=18}={}){
 hdrGridSize(1,1,columns,rows);
 if(!gl.getShaderPrecisionFormat(gl.FRAGMENT_SHADER,gl.HIGH_FLOAT)?.precision)throw Error('HDR fragment highp unavailable');
 const resources=[];let grid=null,disposed=false;
 const own=(kind,obj)=>{if(!obj)throw Error('HDR pass allocation failed: '+kind);resources.push([kind,obj]);return obj;};
 const compile=(type,source)=>{const s=own('Shader',gl.createShader(type));gl.shaderSource(s,source);gl.compileShader(s);if(!gl.getShaderParameter(s,gl.COMPILE_STATUS))throw Error(gl.getShaderInfoLog(s));return s;};
 const program=(fs,names)=>{const p=own('Program',gl.createProgram());gl.attachShader(p,compile(gl.VERTEX_SHADER,VS));gl.attachShader(p,compile(gl.FRAGMENT_SHADER,fs));gl.linkProgram(p);if(!gl.getProgramParameter(p,gl.LINK_STATUS))throw Error(gl.getProgramInfoLog(p));return {p,a:gl.getAttribLocation(p,'aPosition'),u:Object.fromEntries(names.map(k=>[k,gl.getUniformLocation(p,k)]))};};
 const dispose=()=>{if(disposed)return;disposed=true;grid?.dispose();grid=null;for(const [kind,obj] of resources.splice(0).reverse())gl['delete'+kind](obj);};
 let mp,pp,quad;
 try{mp=program(METER_FS,['source','sourceSize','storageScale']);pp=program(PRESENT_FS,['source','storageScale','gain','cone','factors']);quad=own('Buffer',gl.createBuffer());const prev=gl.getParameter(gl.ARRAY_BUFFER_BINDING);try{gl.bindBuffer(gl.ARRAY_BUFFER,quad);gl.bufferData(gl.ARRAY_BUFFER,new Float32Array([-1,-1,3,-1,-1,3]),gl.STATIC_DRAW);}finally{gl.bindBuffer(gl.ARRAY_BUFFER,prev);}}catch(e){dispose();throw e;}
 function draw(target,pass,dest,width,height,uniforms,read){
  if(disposed)throw Error('HDR pass disposed');
  if(!target?.texture||!Number.isFinite(target.scale)||target.scale<=0||dest&&dest===target.framebuffer)throw Error('Invalid HDR source or feedback loop');
  const caps=[gl.BLEND,gl.DEPTH_TEST,gl.STENCIL_TEST,gl.CULL_FACE,gl.SCISSOR_TEST,gl.DITHER,gl.SAMPLE_ALPHA_TO_COVERAGE,gl.SAMPLE_COVERAGE];
  const enabled=caps.map(c=>gl.isEnabled(c));
  const prev={f:gl.getParameter(gl.FRAMEBUFFER_BINDING),vp:gl.getParameter(gl.VIEWPORT),p:gl.getParameter(gl.CURRENT_PROGRAM),ab:gl.getParameter(gl.ARRAY_BUFFER_BINDING),active:gl.getParameter(gl.ACTIVE_TEXTURE),mask:gl.getParameter(gl.COLOR_WRITEMASK),depth:gl.getParameter(gl.DEPTH_WRITEMASK)};
  // Dedicated VAO where available avoids altering the renderer's attribute pointers.
  const vaoExt=gl.getExtension('OES_vertex_array_object');
  const oldVao=vaoExt?gl.getParameter(vaoExt.VERTEX_ARRAY_BINDING_OES):null;
  let vao=null,attrib=null,oldTex=null,textureSaved=false;
  try{
   if(vaoExt){vao=vaoExt.createVertexArrayOES();if(!vao)throw Error('HDR VAO allocation failed');vaoExt.bindVertexArrayOES(vao);}
   else{
    const a=pass.a;
    attrib={enabled:gl.getVertexAttrib(a,gl.VERTEX_ATTRIB_ARRAY_ENABLED),buffer:gl.getVertexAttrib(a,gl.VERTEX_ATTRIB_ARRAY_BUFFER_BINDING),size:gl.getVertexAttrib(a,gl.VERTEX_ATTRIB_ARRAY_SIZE),type:gl.getVertexAttrib(a,gl.VERTEX_ATTRIB_ARRAY_TYPE),normalized:gl.getVertexAttrib(a,gl.VERTEX_ATTRIB_ARRAY_NORMALIZED),stride:gl.getVertexAttrib(a,gl.VERTEX_ATTRIB_ARRAY_STRIDE),offset:gl.getVertexAttribOffset(a,gl.VERTEX_ATTRIB_ARRAY_POINTER)};
    // WebGL cannot restore a null attribute-buffer pointer. Refuse instead of
    // silently mutating state; a dedicated VAO is required in that case.
    if(!attrib.buffer)throw Error('HDR pass requires VAO or initialized attribute');
    if(gl.getExtension('ANGLE_instanced_arrays'))throw Error('HDR pass requires VAO when instancing is available');
   }
   gl.activeTexture(gl.TEXTURE0);oldTex=gl.getParameter(gl.TEXTURE_BINDING_2D);textureSaved=true;
   gl.bindTexture(gl.TEXTURE_2D,target.texture);gl.bindFramebuffer(gl.FRAMEBUFFER,dest);gl.viewport(0,0,width,height);
   caps.forEach(c=>gl.disable(c));gl.colorMask(true,true,true,true);gl.depthMask(false);
   gl.useProgram(pass.p);gl.bindBuffer(gl.ARRAY_BUFFER,quad);gl.enableVertexAttribArray(pass.a);gl.vertexAttribPointer(pass.a,2,gl.FLOAT,false,0,0);
   gl.uniform1i(pass.u.source,0);gl.uniform1f(pass.u.storageScale,target.scale);uniforms(pass.u);gl.drawArrays(gl.TRIANGLES,0,3);
   if(read)return read();
  }finally{
   if(vao){vaoExt.bindVertexArrayOES(oldVao);vaoExt.deleteVertexArrayOES(vao);}
   else if(attrib?.buffer){gl.bindBuffer(gl.ARRAY_BUFFER,attrib.buffer);gl.vertexAttribPointer(pass.a,attrib.size,attrib.type,attrib.normalized,attrib.stride,attrib.offset);if(attrib.enabled)gl.enableVertexAttribArray(pass.a);else gl.disableVertexAttribArray(pass.a);}
   if(textureSaved){gl.activeTexture(gl.TEXTURE0);gl.bindTexture(gl.TEXTURE_2D,oldTex);}gl.activeTexture(prev.active);
   gl.bindBuffer(gl.ARRAY_BUFFER,prev.ab);gl.useProgram(prev.p);gl.bindFramebuffer(gl.FRAMEBUFFER,prev.f);gl.viewport(...prev.vp);gl.colorMask(...prev.mask);gl.depthMask(prev.depth);caps.forEach((c,i)=>enabled[i]?gl.enable(c):gl.disable(c));
  }
 }
 function measure(target){
  if(disposed)throw Error('HDR pass disposed');
  const [w,h]=hdrGridSize(target.width,target.height,columns,rows);
  if(!grid||grid.width!==w||grid.height!==h){const next=createRawHdrTarget(gl,{width:w,height:h});grid?.dispose();grid=next;}
  const data=new Float32Array(w*h*4);data.fill(NaN);
  draw(target,mp,grid.framebuffer,w,h,u=>gl.uniform2f(u.sourceSize,target.width,target.height),()=>gl.readPixels(0,0,w,h,gl.RGBA,gl.FLOAT,data));
  return decodeHdrSamples(data);
 }
 function present(target,uniforms,{framebuffer=null,width=gl.drawingBufferWidth,height=gl.drawingBufferHeight}={}){
  hdrGridSize(width,height);
  if(!uniforms||!Number.isFinite(uniforms.gain)||uniforms.gain<=0||!Number.isFinite(uniforms.cone)||uniforms.cone<0||uniforms.cone>1||uniforms.factors?.length!==3||!Array.from(uniforms.factors).every(v=>Number.isFinite(v)&&v>0))throw new RangeError('Invalid HDR presentation uniforms');
  draw(target,pp,framebuffer,width,height,u=>{gl.uniform1f(u.gain,uniforms.gain);gl.uniform1f(u.cone,uniforms.cone);gl.uniform3fv(u.factors,uniforms.factors);});
 }
 return {measure,present,dispose};
}

// Seconds supplied by caller, independent of game time. Meter immediately on
// first frame then periodically; adaptation advances on every presented frame.
export function createHdrObserverSession(pass,{interval=.25}={}){
 if(!Number.isFinite(interval)||interval<=0)throw new RangeError('Invalid measurement interval');
 const observer=createObserverMeter();let elapsed=0,measured=false;
 return {
  frame(target,white,dt,destination){
   if(!Number.isFinite(dt)||dt<0)throw new RangeError('Invalid elapsed time');
   elapsed+=dt;const refresh=!measured||elapsed>=interval;
   if(refresh){observer.measure(pass.measure(target));elapsed=0;measured=true;}
   const result=observer.advance(dt,white);pass.present(target,result.uniforms,destination);
   return {...result,measured:refresh};
  },
  reset(){observer.reset();elapsed=0;measured=false;}
 };
}
