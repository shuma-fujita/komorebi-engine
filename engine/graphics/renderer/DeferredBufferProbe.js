// Opt-in isolated capability probe. Never touches the live renderer context.
// Tests bounded screen-sized storage and a tiny rendered stencil/MRT sample.
export function probeDeferredBuffers(width,height,version){
 const canvas=document.createElement('canvas');
 canvas.width=8;canvas.height=8;
 const gl=canvas.getContext(version===2?'webgl2':'webgl',{alpha:false,depth:true,stencil:true,antialias:true});
 if(!gl)return {version,available:false};
 const resources=[];
 const keep=(kind,value)=>{if(!value)throw Error('allocation failed: '+kind);resources.push([kind,value]);return value;};
 const result={version,available:true,requestedSize:[width,height],tests:[]};
 const cleanup=()=>{gl.bindFramebuffer(gl.FRAMEBUFFER,null);for(const [kind,o] of resources.splice(0).reverse())gl['delete'+kind](o);};
 const check=(label,fn)=>{try{result.tests.push({label,...fn()});}catch(e){result.tests.push({label,pass:false,error:String(e)});}finally{cleanup();}};
 try{
  const db=version===2?null:gl.getExtension('WEBGL_draw_buffers');
  const half=version===2?gl.getExtension('EXT_color_buffer_float'):gl.getExtension('OES_texture_half_float');
  if(version===1)gl.getExtension('EXT_color_buffer_half_float');
  const drawBuffers=a=>version===2?gl.drawBuffers(a):db.drawBuffersWEBGL(a);
  result.defaultSamples=gl.getParameter(gl.SAMPLES);
  result.maxSamples=version===2?gl.getParameter(gl.MAX_SAMPLES):null;
  const compile=(type,source)=>{const s=keep('Shader',gl.createShader(type));gl.shaderSource(s,source);gl.compileShader(s);if(!gl.getShaderParameter(s,gl.COMPILE_STATUS))throw Error(gl.getShaderInfoLog(s));return s;};
  const program=(vs,fs)=>{const p=keep('Program',gl.createProgram());gl.attachShader(p,compile(gl.VERTEX_SHADER,vs));gl.attachShader(p,compile(gl.FRAGMENT_SHADER,fs));gl.linkProgram(p);if(!gl.getProgramParameter(p,gl.LINK_STATUS))throw Error(gl.getProgramInfoLog(p));return p;};
  const allocate=(w,h,useHalf=false,samples=0)=>{
   if(version===1&&!db)throw Error('WEBGL_draw_buffers unavailable');
   if(useHalf&&!half)throw Error('half float unavailable');
   const f=keep('Framebuffer',gl.createFramebuffer());gl.bindFramebuffer(gl.FRAMEBUFFER,f);
   const attachments=[];
   const internal=version===2?(useHalf?gl.RGBA16F:gl.RGBA8):gl.RGBA;
   for(let i=0;i<2;i++){
    const at=gl.COLOR_ATTACHMENT0+i;attachments.push(at);
    if(samples){const r=keep('Renderbuffer',gl.createRenderbuffer());gl.bindRenderbuffer(gl.RENDERBUFFER,r);gl.renderbufferStorageMultisample(gl.RENDERBUFFER,samples,internal,w,h);gl.framebufferRenderbuffer(gl.FRAMEBUFFER,at,gl.RENDERBUFFER,r);}
    else{const t=keep('Texture',gl.createTexture());gl.bindTexture(gl.TEXTURE_2D,t);gl.texParameteri(gl.TEXTURE_2D,gl.TEXTURE_MIN_FILTER,gl.NEAREST);gl.texParameteri(gl.TEXTURE_2D,gl.TEXTURE_MAG_FILTER,gl.NEAREST);gl.texParameteri(gl.TEXTURE_2D,gl.TEXTURE_WRAP_S,gl.CLAMP_TO_EDGE);gl.texParameteri(gl.TEXTURE_2D,gl.TEXTURE_WRAP_T,gl.CLAMP_TO_EDGE);gl.texImage2D(gl.TEXTURE_2D,0,internal,w,h,0,gl.RGBA,useHalf?(version===2?gl.HALF_FLOAT:half.HALF_FLOAT_OES):gl.UNSIGNED_BYTE,null);gl.framebufferTexture2D(gl.FRAMEBUFFER,at,gl.TEXTURE_2D,t,0);}
   }
   const d=keep('Renderbuffer',gl.createRenderbuffer());gl.bindRenderbuffer(gl.RENDERBUFFER,d);
   if(samples)gl.renderbufferStorageMultisample(gl.RENDERBUFFER,samples,gl.DEPTH24_STENCIL8,w,h);else gl.renderbufferStorage(gl.RENDERBUFFER,version===2?gl.DEPTH24_STENCIL8:gl.DEPTH_STENCIL,w,h);
   gl.framebufferRenderbuffer(gl.FRAMEBUFFER,gl.DEPTH_STENCIL_ATTACHMENT,gl.RENDERBUFFER,d);
   drawBuffers(attachments);
   const status=gl.checkFramebufferStatus(gl.FRAMEBUFFER),error=gl.getError();
   if(status!==gl.FRAMEBUFFER_COMPLETE||error!==gl.NO_ERROR)throw Error('framebuffer status '+status+' GL error '+error);
   return f;
  };
  const renderedTest=(samples=0)=>{
   const f=allocate(8,8,false,samples);
   const p=program(version===2?'#version 300 es\nin vec2 a;void main(){gl_Position=vec4(a,0.,1.);}':'attribute vec2 a;void main(){gl_Position=vec4(a,0.,1.);}',version===2?'#version 300 es\nprecision mediump float;layout(location=0)out vec4 a;layout(location=1)out vec4 b;void main(){a=vec4(1.,0.,0.,1.);b=vec4(0.,1.,0.,1.);}':'#extension GL_EXT_draw_buffers : require\nprecision mediump float;void main(){gl_FragData[0]=vec4(1.,0.,0.,1.);gl_FragData[1]=vec4(0.,1.,0.,1.);}');
   const buf=keep('Buffer',gl.createBuffer());gl.bindBuffer(gl.ARRAY_BUFFER,buf);gl.bufferData(gl.ARRAY_BUFFER,new Float32Array([-1,-1,3,-1,-1,3]),gl.STATIC_DRAW);
   gl.useProgram(p);const a=gl.getAttribLocation(p,'a');gl.enableVertexAttribArray(a);gl.vertexAttribPointer(a,2,gl.FLOAT,false,0,0);
   gl.viewport(0,0,8,8);gl.disable(gl.BLEND);gl.enable(gl.STENCIL_TEST);gl.stencilMask(255);gl.clearColor(0,0,0,1);gl.clearStencil(0);gl.clear(gl.COLOR_BUFFER_BIT|gl.DEPTH_BUFFER_BIT|gl.STENCIL_BUFFER_BIT);
   gl.enable(gl.SCISSOR_TEST);gl.scissor(0,0,4,8);gl.clearStencil(1);gl.clear(gl.STENCIL_BUFFER_BIT);gl.disable(gl.SCISSOR_TEST);
   gl.stencilFunc(gl.EQUAL,1,255);gl.stencilOp(gl.KEEP,gl.KEEP,gl.KEEP);gl.drawArrays(gl.TRIANGLES,0,3);gl.disable(gl.STENCIL_TEST);gl.disableVertexAttribArray(a);
   let read=f;
   if(samples){read=allocate(8,8,false,0);gl.bindFramebuffer(gl.READ_FRAMEBUFFER,f);gl.bindFramebuffer(gl.DRAW_FRAMEBUFFER,read);for(let i=0;i<2;i++){gl.readBuffer(gl.COLOR_ATTACHMENT0+i);gl.drawBuffers(i===0?[gl.COLOR_ATTACHMENT0,gl.NONE]:[gl.NONE,gl.COLOR_ATTACHMENT1]);gl.blitFramebuffer(0,0,8,8,0,0,8,8,gl.COLOR_BUFFER_BIT,gl.NEAREST);}gl.bindFramebuffer(gl.FRAMEBUFFER,read);}
   const pixels=[];
   for(let i=0;i<2;i++){
    if(version===2)gl.readBuffer(gl.COLOR_ATTACHMENT0+i);
    else if(i===1){const t=gl.getFramebufferAttachmentParameter(gl.FRAMEBUFFER,gl.COLOR_ATTACHMENT0+1,gl.FRAMEBUFFER_ATTACHMENT_OBJECT_NAME);gl.framebufferTexture2D(gl.FRAMEBUFFER,gl.COLOR_ATTACHMENT0+1,gl.TEXTURE_2D,null,0);gl.framebufferTexture2D(gl.FRAMEBUFFER,gl.COLOR_ATTACHMENT0,gl.TEXTURE_2D,t,0);drawBuffers([gl.COLOR_ATTACHMENT0]);}
    const inside=new Uint8Array(4),outside=new Uint8Array(4);gl.readPixels(1,1,1,1,gl.RGBA,gl.UNSIGNED_BYTE,inside);gl.readPixels(6,1,1,1,gl.RGBA,gl.UNSIGNED_BYTE,outside);pixels.push({inside:Array.from(inside),outside:Array.from(outside)});
   }
   const error=gl.getError();return {pass:error===0&&pixels.every((p,i)=>p.inside[i]===255&&p.inside[1-i]===0&&p.outside.slice(0,3).every(v=>v===0)),pixels,error};
  };
  check('MRT + stencil rendered',()=>renderedTest());
  check('RGBA16F + depth/stencil allocation (8x8)',()=>{allocate(8,8,true);return {pass:true};});
  if(version===2&&result.maxSamples>=4)check('4x MSAA MRT + stencil resolve',()=>renderedTest(4));
  else result.tests.push({label:'4x MSAA offscreen MRT',pass:null,reason:'WebGL2 multisample renderbuffer required'});
  // Maximum 48 MiB nominal allocation per test; larger screens are reported, not silently downscaled.
  const w=Math.floor(width),h=Math.floor(height);
  for(const useHalf of [false,true]){
   const bytes=w*h*(useHalf?20:12),label=useHalf?'screen RGBA16F x2 + depth/stencil':'screen RGBA8 x2 + depth/stencil';
   if(!(w>0&&h>0)||bytes>48*1024*1024||w>gl.getParameter(gl.MAX_RENDERBUFFER_SIZE)||h>gl.getParameter(gl.MAX_RENDERBUFFER_SIZE)){result.tests.push({label,pass:null,reason:'allocation safety limit',nominalBytes:bytes});continue;}
   check(label,()=>{allocate(w,h,useHalf);return {pass:true,nominalBytes:bytes};});
  }
 }finally{cleanup();gl.getExtension('WEBGL_lose_context')?.loseContext();}
 return result;
}
