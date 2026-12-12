import {createHdrStorageSpec} from './HdrFrame.js';

// Two RGBA32F color attachments, one shared packed depth/stencil allocation.
// Scale remains numerical storage only; it is not observer exposure.
export function createHdrPairSpec(width,height,scale=1){
 const spec=createHdrStorageSpec(width,height,scale),nominalBytes=width*height*36;
 if(!Number.isSafeInteger(nominalBytes))throw new RangeError('HDR pair size overflow');
 return Object.freeze({...spec,nominalBytes});
}

// Pixel bounds are conservative, integer, half-open framebuffer coordinates.
// Null means unknown coverage, which must be isolated. Caller must also
// isolate self-overlapping draws and flush before depth/stencil state changes.
export function groupHdrDraws(draws){
 const groups=[];let group=[];
 const valid=r=>Array.isArray(r)&&r.length===4&&r.every(Number.isSafeInteger)&&r[0]<r[2]&&r[1]<r[3];
 const overlap=(a,b)=>a[0]<b[2]&&b[0]<a[2]&&a[1]<b[3]&&b[1]<a[3];
 const flush=()=>{if(group.length)groups.push(group);group=[];};
 for(const draw of draws){
  if(!valid(draw?.bounds)||draw.isolate===true){flush();groups.push([draw]);continue;}
  if(group.some(x=>overlap(x.bounds,draw.bounds)))flush();
  group.push(draw);
 }
 flush();return groups;
}

// Caller must supply a separate snapshot from the current framebuffer.
// Alpha is straight coverage; RGB is linear stored radiance. No clamping.
export const HDR_COMPOSITE_GLSL=`
vec3 hdrComposite(vec3 previous,vec3 source,float alpha,bool additive){
 return additive?previous+source*alpha:previous*(1.-alpha)+source*alpha;
}
`;

// Raw target ownership for WebGL1/2. Does not require EXT_float_blend.
// No automatic precision reduction. WebGL2 callers must explicitly select
// webgl2:true. This layer owns only allocation and read/write identity, not
// the copy shader, GL draw state or Three.js state cache.
export function createRawHdrPair(gl,{width,height,scale=1,maxBytes=64*1024*1024,webgl2=false}){
 const spec=createHdrPairSpec(width,height,scale);
 if(!Number.isFinite(maxBytes)||maxBytes<=0||spec.nominalBytes>maxBytes)throw Error('HDR pair exceeds budget');
 if([gl.MAX_TEXTURE_SIZE,gl.MAX_RENDERBUFFER_SIZE].some(k=>Math.max(width,height)>gl.getParameter(k)))throw Error('HDR pair exceeds GPU limit');
 if(!(webgl2?gl.getExtension('EXT_color_buffer_float'):gl.getExtension('OES_texture_float')&&gl.getExtension('WEBGL_color_buffer_float')))throw Error('HDR float color unavailable');
 const previous={texture:gl.getParameter(gl.TEXTURE_BINDING_2D),renderbuffer:gl.getParameter(gl.RENDERBUFFER_BINDING),draw:gl.getParameter(webgl2?gl.DRAW_FRAMEBUFFER_BINDING:gl.FRAMEBUFFER_BINDING),read:webgl2?gl.getParameter(gl.READ_FRAMEBUFFER_BINDING):null};
 const resources=[];let disposed=false,active=0,pending=false;
 const own=(kind,value)=>{if(!value)throw Error('HDR pair allocation failed: '+kind);resources.push([kind,value]);return value;};
 const dispose=()=>{if(disposed)return;disposed=true;pending=false;for(const [kind,value] of resources.splice(0).reverse())gl['delete'+kind](value);};
 const live=()=>{if(disposed)throw Error('HDR pair disposed');};
 try{
  const depthStencil=own('Renderbuffer',gl.createRenderbuffer());
  gl.bindRenderbuffer(gl.RENDERBUFFER,depthStencil);gl.renderbufferStorage(gl.RENDERBUFFER,webgl2?gl.DEPTH24_STENCIL8:gl.DEPTH_STENCIL,width,height);
  const targets=Array.from({length:2},()=>{
   const texture=own('Texture',gl.createTexture()),framebuffer=own('Framebuffer',gl.createFramebuffer());
   gl.bindTexture(gl.TEXTURE_2D,texture);
   for(const key of [gl.TEXTURE_MIN_FILTER,gl.TEXTURE_MAG_FILTER])gl.texParameteri(gl.TEXTURE_2D,key,gl.NEAREST);
   for(const key of [gl.TEXTURE_WRAP_S,gl.TEXTURE_WRAP_T])gl.texParameteri(gl.TEXTURE_2D,key,gl.CLAMP_TO_EDGE);
   gl.texImage2D(gl.TEXTURE_2D,0,webgl2?gl.RGBA32F:gl.RGBA,width,height,0,gl.RGBA,gl.FLOAT,null);
   gl.bindFramebuffer(gl.FRAMEBUFFER,framebuffer);gl.framebufferTexture2D(gl.FRAMEBUFFER,gl.COLOR_ATTACHMENT0,gl.TEXTURE_2D,texture,0);gl.framebufferRenderbuffer(gl.FRAMEBUFFER,gl.DEPTH_STENCIL_ATTACHMENT,gl.RENDERBUFFER,depthStencil);
   const status=gl.checkFramebufferStatus(gl.FRAMEBUFFER);if(status!==gl.FRAMEBUFFER_COMPLETE)throw Error('Incomplete HDR pair framebuffer: '+status);
   return Object.freeze({width,height,scale,texture,framebuffer,depthStencil});
  });
  return Object.freeze({...spec,depthStencil,
   current(){live();return targets[active];},
   // Caller copies color only, draws into write, and commits only on success.
   // Depth/stencil must remain read-only throughout this transaction.
   beginComposite(){live();if(pending)throw Error('HDR composite already pending');pending=true;return Object.freeze({read:targets[active],write:targets[1-active]});},
   commitComposite(){live();if(!pending)throw Error('No pending HDR composite');active=1-active;pending=false;return targets[active];},
   abortComposite(){live();pending=false;},
   dispose
  });
 }catch(e){dispose();throw e;}finally{
  if(webgl2){gl.bindFramebuffer(gl.DRAW_FRAMEBUFFER,previous.draw);gl.bindFramebuffer(gl.READ_FRAMEBUFFER,previous.read);}else gl.bindFramebuffer(gl.FRAMEBUFFER,previous.draw);
  gl.bindTexture(gl.TEXTURE_2D,previous.texture);gl.bindRenderbuffer(gl.RENDERBUFFER,previous.renderbuffer);
 }
}
