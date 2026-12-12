import {meter,humanState,advanceObserver,observerUniforms,OBSERVER_DISPLAY_GLSL} from './ObserverDisplay.js';

// Storage uses scaled linear radiance. The scale is numerical storage only,
// not observer exposure. Float32 is required: solar radiance exceeds half-float range.
export function createHdrStorageSpec(width,height,scale=1){
 if(!Number.isSafeInteger(width)||!Number.isSafeInteger(height)||width<1||height<1||!Number.isFinite(scale)||scale<=0)throw new RangeError('Invalid HDR storage dimensions or scale');
 const bytes=width*height*20;
 if(!Number.isSafeInteger(bytes))throw new RangeError('HDR storage size overflow');
 return Object.freeze({width,height,scale,nominalBytes:bytes});
}
// CPU reference for a regular stratified grid of pixel centers. Not an average
// of already tone-mapped pixels. Input is interleaved linear RGB(A).
export function sampleHdrGrid(data,width,height,{channels=4,columns=32,rows=18,scale=1}={}){
 createHdrStorageSpec(width,height,scale);
 if(![3,4].includes(channels)||data.length!==width*height*channels||!Number.isSafeInteger(columns)||!Number.isSafeInteger(rows)||columns<1||rows<1)throw new RangeError('Invalid HDR samples');
 const nx=Math.min(columns,width),ny=Math.min(rows,height),samples=[];
 for(let y=0;y<ny;y++)for(let x=0;x<nx;x++){
  const i=(Math.floor((y+.5)*height/ny)*width+Math.floor((x+.5)*width/nx))*channels;
  const rgb=[data[i]/scale,data[i+1]/scale,data[i+2]/scale];
  if(!rgb.every(v=>Number.isFinite(v)&&v>=0))throw new RangeError('Invalid linear radiance');
  samples.push(rgb);
 }
 return samples;
}
export function createObserverMeter(){
 let current=null,target=null;
 return {
  measure(samples){target=humanState(meter(samples));return {...target};},
  advance(dt,white){if(!target)throw Error('Observer has no measurement');const next=advanceObserver(current,target,dt);const uniforms=observerUniforms(next,white);current=next;return {state:{...current},target:{...target},uniforms};},
  reset(){current=target=null;}
 };
}
// Isolated WebGL1 target. Caller owns render pass and GL state. Allocation is
// transactional; never silently falls back to RGBA8 or drops stencil.
export function createRawHdrTarget(gl,{width,height,scale=1,maxBytes=64*1024*1024}){
 const spec=createHdrStorageSpec(width,height,scale);
 if(!Number.isFinite(maxBytes)||maxBytes<=0||spec.nominalBytes>maxBytes)throw Error('HDR allocation exceeds budget');
 if(width>gl.getParameter(gl.MAX_TEXTURE_SIZE)||height>gl.getParameter(gl.MAX_TEXTURE_SIZE)||width>gl.getParameter(gl.MAX_RENDERBUFFER_SIZE)||height>gl.getParameter(gl.MAX_RENDERBUFFER_SIZE))throw Error('HDR dimensions exceed GPU limit');
 if(!gl.getExtension('OES_texture_float')||!gl.getExtension('WEBGL_color_buffer_float')||!gl.getExtension('OES_packed_depth_stencil'))throw Error('HDR float color or packed depth/stencil unavailable');
 const previous={framebuffer:gl.getParameter(gl.FRAMEBUFFER_BINDING),texture:gl.getParameter(gl.TEXTURE_BINDING_2D),renderbuffer:gl.getParameter(gl.RENDERBUFFER_BINDING)};
 let framebuffer=null,texture=null,depthStencil=null,disposed=false;
 const dispose=()=>{if(disposed)return;disposed=true;if(framebuffer)gl.deleteFramebuffer(framebuffer);if(texture)gl.deleteTexture(texture);if(depthStencil)gl.deleteRenderbuffer(depthStencil);};
 try{
  framebuffer=gl.createFramebuffer();texture=gl.createTexture();depthStencil=gl.createRenderbuffer();
  if(!framebuffer||!texture||!depthStencil)throw Error('HDR allocation failed');
  gl.bindTexture(gl.TEXTURE_2D,texture);
  gl.texParameteri(gl.TEXTURE_2D,gl.TEXTURE_MIN_FILTER,gl.NEAREST);gl.texParameteri(gl.TEXTURE_2D,gl.TEXTURE_MAG_FILTER,gl.NEAREST);
  gl.texParameteri(gl.TEXTURE_2D,gl.TEXTURE_WRAP_S,gl.CLAMP_TO_EDGE);gl.texParameteri(gl.TEXTURE_2D,gl.TEXTURE_WRAP_T,gl.CLAMP_TO_EDGE);
  gl.texImage2D(gl.TEXTURE_2D,0,gl.RGBA,width,height,0,gl.RGBA,gl.FLOAT,null);
  gl.bindRenderbuffer(gl.RENDERBUFFER,depthStencil);gl.renderbufferStorage(gl.RENDERBUFFER,gl.DEPTH_STENCIL,width,height);
  gl.bindFramebuffer(gl.FRAMEBUFFER,framebuffer);gl.framebufferTexture2D(gl.FRAMEBUFFER,gl.COLOR_ATTACHMENT0,gl.TEXTURE_2D,texture,0);gl.framebufferRenderbuffer(gl.FRAMEBUFFER,gl.DEPTH_STENCIL_ATTACHMENT,gl.RENDERBUFFER,depthStencil);
  const status=gl.checkFramebufferStatus(gl.FRAMEBUFFER);if(status!==gl.FRAMEBUFFER_COMPLETE)throw Error('Incomplete HDR framebuffer: '+status);
  return Object.freeze({...spec,framebuffer,texture,depthStencil,dispose});
 }catch(e){dispose();throw e;}finally{gl.bindFramebuffer(gl.FRAMEBUFFER,previous.framebuffer);gl.bindTexture(gl.TEXTURE_2D,previous.texture);gl.bindRenderbuffer(gl.RENDERBUFFER,previous.renderbuffer);}
}
// For a low-resolution float measurement pass. Nearest source-pixel centers,
// matching sampleHdrGrid for nx<=width, ny<=height. Readback scheduling is caller-owned.
export const HDR_METER_GLSL=`
vec3 hdrMeterSample(sampler2D source,vec2 gridUv,vec2 sourceSize,float storageScale){
 vec2 uv=(floor(gridUv*sourceSize)+vec2(.5))/sourceSize;
 return texture2D(source,uv).rgb/storageScale;
}
`;
export const HDR_PRESENT_GLSL=OBSERVER_DISPLAY_GLSL+`
vec3 hdrPresent(vec3 stored, float storageScale, vec3 factors,float gain,float cone){
 return observerDisplay(stored/storageScale,factors,gain,cone);
}
`;
