import {createHdrStorageSpec,HDR_METER_GLSL,HDR_PRESENT_GLSL} from './HdrFrame.js';
import {hdrGridSize,decodeHdrSamples,createHdrObserverSession} from './HdrPass.js';

export function createMeshHdrB(T,r,settings){
 const gl=r.getContext(),is2=r.capabilities.isWebGL2;
 if(!gl.getExtension('EXT_float_blend')||!(is2?gl.getExtension('EXT_color_buffer_float'):gl.getExtension('OES_texture_float')&&gl.getExtension('WEBGL_color_buffer_float')))throw Error('HDR B requires float color and blending');
 if(!gl.getShaderPrecisionFormat(gl.FRAGMENT_SHADER,gl.HIGH_FLOAT)?.precision)throw Error('HDR B requires fragment highp');
 const geometry=new T.PlaneGeometry(2,2),scene=new T.Scene(),camera=new T.Camera();
 const vertexShader='varying vec2 gridUv;void main(){gridUv=uv;gl_Position=vec4(position.xy,0.,1.);}';
 const material=(fragmentShader,uniforms)=>new T.ShaderMaterial({vertexShader,fragmentShader,uniforms,depthTest:false,depthWrite:false,blending:T.NoBlending,toneMapped:false});
 const meter=material(`precision highp float;varying vec2 gridUv;uniform sampler2D source;uniform vec2 sourceSize;uniform float storageScale;
 ${HDR_METER_GLSL}
 void main(){gl_FragColor=vec4(hdrMeterSample(source,gridUv,sourceSize,storageScale),1.);}`,{source:{value:null},sourceSize:{value:new T.Vector2()},storageScale:{value:1}});
 const present=material(`precision highp float;varying vec2 gridUv;uniform sampler2D source;uniform float storageScale,gain,cone;uniform vec3 factors;
 ${HDR_PRESENT_GLSL}
 void main(){gl_FragColor=vec4(hdrPresent(texture2D(source,gridUv).rgb,storageScale,factors,gain,cone),1.);}`,{source:{value:null},storageScale:{value:1},gain:{value:1},cone:{value:1},factors:{value:new T.Vector3(1,1,1)}});
 const mesh=new T.Mesh(geometry,meter);mesh.frustumCulled=false;scene.add(mesh);
 let target=null,grid=null,last=null,config=settings;
 function allocate(w,h,depth){
  const spec=createHdrStorageSpec(w,h);
  if(spec.nominalBytes>64*1024*1024||w>r.capabilities.maxTextureSize||h>r.capabilities.maxTextureSize)throw Error('HDR B target exceeds budget or GPU limit');
  const t=new T.WebGLRenderTarget(w,h,{type:T.FloatType,format:T.RGBAFormat,minFilter:T.NearestFilter,magFilter:T.NearestFilter,depthBuffer:depth,stencilBuffer:depth,samples:0});
  t.texture.colorSpace=T.NoColorSpace;t.texture.generateMipmaps=false;
  const previous=r.getRenderTarget();
  try{r.setRenderTarget(t);if(gl.checkFramebufferStatus(gl.FRAMEBUFFER)!==gl.FRAMEBUFFER_COMPLETE)throw Error('Incomplete HDR B framebuffer');return t;}catch(e){t.dispose();throw e;}finally{r.setRenderTarget(previous);}
 }
 const pass={
  measure(src){
   const [w,h]=hdrGridSize(src.width,src.height);
   if(!grid||grid.width!==w||grid.height!==h){const next=allocate(w,h,false);grid?.dispose();grid=next;}
   const u=meter.uniforms;u.source.value=src.texture;u.sourceSize.value.set(src.width,src.height);u.storageScale.value=config.inputExposure;
   mesh.material=meter;r.setRenderTarget(grid);r.render(scene,camera);
   const data=new Float32Array(w*h*4);data.fill(NaN);r.readRenderTargetPixels(grid,0,0,w,h,data);return decodeHdrSamples(data);
  },
  present(src,u){const v=present.uniforms;v.source.value=src.texture;v.storageScale.value=config.inputExposure;v.gain.value=u.gain;v.cone.value=u.cone;v.factors.value.set(...u.factors);mesh.material=present;r.setRenderTarget(null);r.render(scene,camera);}
 };
 let session=createHdrObserverSession(pass,{interval:settings.interval});
 return {
  update(next){if(next.interval!==config.interval||next.inputExposure!==config.inputExposure){session=createHdrObserverSession(pass,{interval:next.interval});last=null;}config=next;},
  begin(w,h){if(!target||target.width!==w||target.height!==h){const next=allocate(w,h,true);target?.dispose();target=next;session.reset();last=null;}r.setRenderTarget(target);},
  rebind(){r.setRenderTarget(target);},
  finish(now){const dt=last===null?0:Math.max(0,(now-last)/1000);last=now;return session.frame(target,config.white,dt);},
  dispose(){if(r.getRenderTarget()===target||r.getRenderTarget()===grid)r.setRenderTarget(null);target?.dispose();grid?.dispose();geometry.dispose();meter.dispose();present.dispose();}
 };
}
