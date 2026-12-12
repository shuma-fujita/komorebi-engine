import {HDR_COMPOSITE_GLSL} from "./HdrComposite.js";
import {distantHdrBounds} from "./HdrPointBounds.js";
import {prepareHdrObserver,hdrSkyFragment,hdrDiscFragment,hdrPointFragment,createMeshHdrA} from "./MeshHdrA.js";
import {prepareDiscRadiance,discLocations,bindDisc} from './DiscRadiance.js';
import {bindSkyTransfer} from './LightTransfer.js';
import {bindPhysicalSky} from './PhysicalSky.js';
import {prepareIndirectLight,INDIRECT_LIGHT_GLSL,indirectLocations,bindIndirect} from './IndirectLight.js';
import {prepareSkyRadiance,rawSkyTexture} from './PhysicalSky.js';
import {LIGHT_TRANSFER_GLSL,prepareLightTransfer,createRawTransfer,transferValues} from './LightTransfer.js';
import {LIGHT_OCCLUSION_GLSL,lightOcclusionValues} from './LightOcclusion.js';
import {skyOcclusionState} from './SkyOcclusion.js';
import {MeshDrawState} from "./MeshDrawState.js";
import {itemRotation,cameraBasis} from "./RenderPose.js";
/**
 * Renderer A / mesh profile. Independent raw WebGL1 backend.
 * Input, Camera, Core and game-specific entities are NOT imported here.
 * Uses the shared MeshRenderSnapshot contract also consumed by Renderer B.
 */
import { createRenderSettings } from "./RenderSettings.js";
import { ShadowVolumePass } from "./ShadowVolume.js";
import { createLighting, DEFAULT_LIGHTING } from "./LightingSettings.js";
import { LIGHTING_GLSL, lightingLocations, bindLighting } from "./LightingBackend.js";
import { sunDiscBelowHorizon, projectSun, SUN_FRAGMENT, skyRgb, SUN_HALO } from "./SunDisplay.js";
import { createSurface, surfaceItem, frameObjects } from "./SurfaceGeometry.js";
import { EMISSION_GLSL, GLOW_GLSL } from "./SurfaceEmission.js";
import { createMoon, projectMoon, MOON_FRAGMENT } from "./MoonDisplay.js";
import {displayGain} from "./CelestialDisplaySettings.js";
import {packDistantPoints,POINT_VERTEX,POINT_FRAGMENT,pointUniformNames,pointState} from "./DistantPoints.js";
import {rasterizeDistantSources,distantLocations} from "./DistantSources.js";
import {skyCamera,SKY_FRAGMENT,atmosphereLocations,bindAtmosphere} from "./Atmosphere.js";
import {SKY_GUIDE_FRAGMENT,createSkyGuideProjector} from "./SkyPathGuide.js";

export class MeshRendererA {
  constructor({ maxPixelRatio = 2, settings = null } = {}) {
    this.maxPixelRatio = maxPixelRatio;
    this.renderSettings = settings === null ? null : createRenderSettings(settings);
    this.lighting = DEFAULT_LIGHTING;
    this.sunHaloGain=1;this.starGain=1;
    this.nightEmissionEnabled=false;
    this.canvas = null;
    this.gl = null;
    this.program = null;
    this.sun = null;
    this.moon = null;
    this.moonState = null;
    this.atmosphereEnabled=false;
    this.atmosphereState=null;
    this.sky=null;
    this.distantTexture=null;this.distantField=null;this.distantBasis=null;
    this.skyGuide=null;
    this.distantPoints=null;this.pointField=null;this.pointBasis=null;
    this.whiteTexture = null;
    this.shadowVolumes=null;
    this.buffers = new Map();
    this.lastFrameId = -1;
    this.frontCull=null; // Shadow pass owns GL culling state.
    this.relightOptimizationStatus="legacy";
    this.drawState=null;
    this.hdrObserver=null;this.hdrRuntime=null;this.hdrStatus=null;
  }

  setHdrObserver(input){
    const next=prepareHdrObserver(input);
    if(!next){this.hdrRuntime?.dispose();this.hdrRuntime=null;this.hdrStatus=null;}
    else this.hdrRuntime?.update(next);
    this.hdrObserver=next;
  }
  getHdrObserverStatus(){return this.hdrStatus;}
  validateHdrFrame(){
    if(!this.atmosphereEnabled||!this.physicalSky||!this.discRadiance||!this.indirectLight||!this.lightTransfer)throw Error("HDR A requires complete physical lighting");
    if(this.physicalSky.exposure!==this.hdrObserver.inputExposure)throw Error("HDR A input exposure mismatch");
    if(this.lighting.ambient.intensity!==0)throw Error("HDR A requires zero legacy ambient");
    if(!this.lighting.directional.linearRgb||this.lighting.reflected&&!this.lighting.reflected.linearRgb)throw Error("HDR A requires linear physical lights");
  }

  setLighting(input) { this.lighting=createLighting(input); this.nightEmissionEnabled=sunDiscBelowHorizon(this.lighting.directional.direction); }
  getLighting() { return this.lighting; }
  setMoon(input) { this.moonState=createMoon(input); }
  setDistantSources(stars,basis){
    const gl=this.gl;
    if(stars!==this.distantField){
      if(this.distantTexture)gl.deleteTexture(this.distantTexture);
      this.distantTexture=null;this.distantField=stars;
      if(stars){
        const {pixels,width,height}=rasterizeDistantSources(stars);
        const t=gl.createTexture();gl.activeTexture(gl.TEXTURE0);gl.bindTexture(gl.TEXTURE_2D,t);
        gl.texImage2D(gl.TEXTURE_2D,0,gl.RGBA,width,height,0,gl.RGBA,gl.UNSIGNED_BYTE,pixels);
        gl.texParameteri(gl.TEXTURE_2D,gl.TEXTURE_MIN_FILTER,gl.LINEAR);
        gl.texParameteri(gl.TEXTURE_2D,gl.TEXTURE_MAG_FILTER,gl.LINEAR);
        gl.texParameteri(gl.TEXTURE_2D,gl.TEXTURE_WRAP_S,gl.REPEAT);
        gl.texParameteri(gl.TEXTURE_2D,gl.TEXTURE_WRAP_T,gl.CLAMP_TO_EDGE);
        this.distantTexture=t;
      }
    }
    this.distantBasis=basis;
  }
  setSunHaloGain(value){this.sunHaloGain=displayGain(value);}
  setStarGain(value){this.starGain=displayGain(value);}
  setDistantPoints(stars,basis){
    const gl=this.gl;
    if(stars!==this.pointField){
      this.releaseDistantPoints();
      if(stars&&stars.length){
        const packed=packDistantPoints(stars);
        const vertex='attribute vec3 position;\n'+POINT_VERTEX;
        const program=makeProgram(gl,vertex,POINT_FRAGMENT);
        const attrs=[['position',packed.positions,3],['aSourceColor',packed.colors,3],['aFlux',packed.flux,1]].map(([name,data,size])=>{
          const buffer=gl.createBuffer();gl.bindBuffer(gl.ARRAY_BUFFER,buffer);gl.bufferData(gl.ARRAY_BUFFER,data,gl.STATIC_DRAW);
          return {buffer,size,location:gl.getAttribLocation(program,name)};
        });
        this.distantPoints={program,attrs,count:packed.count,positions:packed.positions,uniforms:Object.fromEntries(pointUniformNames.map(k=>[k,gl.getUniformLocation(program,k)])),vertex,hdr:null};
      }
      this.pointField=stars;
    }
    this.pointBasis=basis;
  }
  releaseDistantPoints(){
    const p=this.distantPoints;if(p){for(const a of p.attrs)this.gl.deleteBuffer(a.buffer);this.gl.deleteProgram(p.program);if(p.hdr)this.gl.deleteProgram(p.hdr.program);}
    this.distantPoints=null;this.pointField=null;
  }
  drawDistantPoints(){
    const points=this.distantPoints,state=this.atmosphereState;if(!points||!state||!this.pointBasis)return;
    let p=points;
    if(this.hdrObserver){if(!points.hdr){const program=makeProgram(this.gl,points.vertex,hdrPointFragment(POINT_FRAGMENT).replace('void main(){','uniform sampler2D uHdrPrevious;\n'+HDR_COMPOSITE_GLSL+'\nvoid main(){').replace('gl_FragColor=vec4(vSourceColor*transmission*vStrength,profile);','gl_FragColor=vec4(hdrComposite(texture2D(uHdrPrevious,gl_FragCoord.xy/uSkyViewport).rgb,vSourceColor*transmission*vStrength,profile,true),1.0);'));points.hdr={program,attrs:points.attrs.map((a,i)=>({...a,location:this.gl.getAttribLocation(program,["position","aSourceColor","aFlux"][i])})),count:points.count,uniforms:Object.fromEntries(pointUniformNames.map(k=>[k,this.gl.getUniformLocation(program,k)]))};}p=points.hdr;}
    const gl=this.gl,scale=gl.drawingBufferHeight/Math.max(1,this.canvas.clientHeight||gl.drawingBufferHeight);
    gl.disable(gl.DEPTH_TEST);gl.depthMask(false);gl.useProgram(p.program);
    bindPhysicalSky(gl,p.uniforms,state);
     bindSkyTransfer(gl,p.uniforms,state);
     for(const [k,v] of Object.entries(pointState(state,this.pointBasis,scale,this.starGain))){if(typeof v==='number')gl.uniform1f(p.uniforms[k],v);else if(v.length===2)gl.uniform2fv(p.uniforms[k],v);else gl.uniform3fv(p.uniforms[k],v);}
    for(const a of p.attrs){if(a.location<0)continue;gl.bindBuffer(gl.ARRAY_BUFFER,a.buffer);gl.enableVertexAttribArray(a.location);gl.vertexAttribPointer(a.location,a.size,gl.FLOAT,false,0,0);}
    if(this.hdrObserver){
      const loc=gl.getUniformLocation(p.program,"uHdrPrevious"),draws=[];
      for(let i=0;i<p.count;i++){
        const bounds=distantHdrBounds(points.positions.subarray(i*3,i*3+3),this.pointBasis,state,gl.drawingBufferWidth,gl.drawingBufferHeight);
        if(bounds===false)continue;
        draws.push({bounds,draw:read=>{gl.disable(gl.DEPTH_TEST);gl.useProgram(p.program);gl.activeTexture(gl.TEXTURE4);gl.bindTexture(gl.TEXTURE_2D,read.texture);gl.uniform1i(loc,4);gl.activeTexture(gl.TEXTURE0);gl.drawArrays(gl.POINTS,i,1);}});
      }
      this.hdrRuntime.composite(draws);
    }else gl.drawArrays(gl.POINTS,0,p.count);
    if(this.performanceSample){this.performanceSample.backgroundDraws++;this.performanceSample.drawVertices+=p.count;}
    for(const a of p.attrs)if(a.location>=0)gl.disableVertexAttribArray(a.location);
    gl.depthMask(true);gl.enable(gl.DEPTH_TEST);
  }
  setDiscRadiance(input){this.discRadiance=prepareDiscRadiance(input);}
  setIndirectLight(input){this.indirectLight=prepareIndirectLight(input);}
  setSkyRadiance(input){
    const next=prepareSkyRadiance(input),texture=next&&this.gl?rawSkyTexture(this.gl,next):null;
    if(this.physicalSkyTexture)this.gl.deleteTexture(this.physicalSkyTexture);
    this.physicalSky=next;this.physicalSkyTexture=texture;
  }
  setLightTransfer(input){
    const next=prepareLightTransfer(input),texture=next&&this.gl?createRawTransfer(this.gl,next):null;
    if(this.transferTexture)this.gl.deleteTexture(this.transferTexture);
    this.lightTransfer=next;this.transferTexture=texture;
  }
  setLightOccluder(shape){this.lightOcclusion=lightOcclusionValues(shape);}
  setSkyOccluder(shape){this.skyOccluder=shape;}
  setAtmosphereEnabled(enabled){this.atmosphereEnabled=Boolean(enabled);}
  get lightingGLSL() { return LIGHTING_GLSL; }
  createSurface(positions,uvs){return createSurface(positions,uvs);}
  surfaceItem(geometry,color,texture,emission=null){return surfaceItem(geometry,color,texture,emission);}
  createSurfaceTexture(){const gl=this.gl,t=gl.createTexture();gl.bindTexture(gl.TEXTURE_2D,t);gl.texImage2D(gl.TEXTURE_2D,0,gl.RGBA,1,1,0,gl.RGBA,gl.UNSIGNED_BYTE,new Uint8Array([255,255,255,255]));this.surfaceTextureParameters();return t;}
  surfaceTextureParameters(){const gl=this.gl;gl.texParameteri(gl.TEXTURE_2D,gl.TEXTURE_MIN_FILTER,gl.LINEAR);gl.texParameteri(gl.TEXTURE_2D,gl.TEXTURE_MAG_FILTER,gl.LINEAR);gl.texParameteri(gl.TEXTURE_2D,gl.TEXTURE_WRAP_S,gl.CLAMP_TO_EDGE);gl.texParameteri(gl.TEXTURE_2D,gl.TEXTURE_WRAP_T,gl.CLAMP_TO_EDGE);}
  uploadSurfaceTexture(t,source){const gl=this.gl;gl.activeTexture(gl.TEXTURE0);gl.bindTexture(gl.TEXTURE_2D,t);gl.pixelStorei(gl.UNPACK_FLIP_Y_WEBGL,true);try{gl.texImage2D(gl.TEXTURE_2D,0,gl.RGBA,gl.RGBA,gl.UNSIGNED_BYTE,source);}finally{gl.pixelStorei(gl.UNPACK_FLIP_Y_WEBGL,false);}this.surfaceTextureParameters();}
  releaseSurfaceTexture(t){this.gl?.deleteTexture(t);}
  lightingLocations(program) { return lightingLocations(this.gl,program); }
  bindLighting(locations) { bindLighting(this.gl,locations,this.lighting); }
  bindBodyLight(){const gl=this.gl;for(const [k,v] of Object.entries(this.lightOcclusion??lightOcclusionValues(null))){const loc=gl.getUniformLocation(this.program,k);if(typeof v==='number')gl.uniform1f(loc,v);else gl.uniform3fv(loc,v);}}

  initialize({ canvas } = {}) {
    if (!canvas?.getContext) throw new TypeError("Renderer A needs a canvas");
    const gl=canvas.getContext("webgl",{antialias:true,alpha:false,depth:true,stencil:true});
    if (!gl) throw new Error("Renderer A: WebGL unavailable");
    this.canvas=canvas; this.gl=gl;
    if(this.physicalSky)this.physicalSkyTexture=rawSkyTexture(gl,this.physicalSky);
    if(this.lightTransfer)this.transferTexture=createRawTransfer(gl,this.lightTransfer);
    if(gl.getParameter(gl.STENCIL_BITS)<8)throw new Error("Shadow volume requires 8 stencil bits");
    const vs=`
      attribute vec3 aPosition, aNormal, aColor;
      attribute vec2 aUV;
      varying vec2 vUV;
      varying vec3 vNormal;
      varying highp vec3 vLightWorldPosition;
      uniform mat4 uViewProjection;
      uniform mat4 uView;
      uniform vec3 uOffset;
      uniform mat3 uRotation;
      varying vec3 vColor;
      varying float vHaze;
      varying float vFogDepth;
      void main() {
        vec3 world=uRotation*aPosition+uOffset;
        vLightWorldPosition=world;
        gl_Position=uViewProjection*vec4(world,1.);
        vec3 normal=uRotation*aNormal;
        vColor=aColor;
        vNormal=normal;
        vUV=aUV;
        vHaze=clamp((length(world.xz)-8.)/38.,0.,.24);
        vFogDepth=-(uView*vec4(world,1.)).z;
      }`;
    const fs=`
      precision highp float;
      ${this.lightingGLSL}
      ${LIGHT_OCCLUSION_GLSL}
      ${LIGHT_TRANSFER_GLSL}
      ${INDIRECT_LIGHT_GLSL}
      uniform vec2 uShadowEnabled;
      varying vec2 vUV;
      varying vec3 vNormal;
      varying highp vec3 vLightWorldPosition;
      uniform sampler2D uImage;
      uniform bool uUseImage;
      uniform sampler2D uEmissionMask;
      uniform float uEmissionStrength,uEmissionFull;
      uniform vec3 uEmissionTint;
      uniform bool uGlow;
      uniform vec3 uGlowTint;
      uniform float uGlowStrength;
      ${GLOW_GLSL}
      ${EMISSION_GLSL}
      varying vec3 vColor;
      varying float vHaze;
      varying float vFogDepth;
      uniform float uOpacity;
      uniform bool uHdrObserver,uHdrComposite;
      uniform sampler2D uHdrPrevious;
      uniform vec2 uHdrSize;
      ${HDR_COMPOSITE_GLSL}
      vec4 hdrOutput(vec3 rgb,float alpha,bool additive){return vec4(uHdrComposite?hdrComposite(texture2D(uHdrPrevious,gl_FragCoord.xy/uHdrSize).rgb,rgb,alpha,additive):rgb,1.0);}
      uniform float uSharedFogMode;
      uniform float uFogStart;
      uniform float uFogEnd;
      uniform float uFogDensity;
      uniform vec3 uFogColor;
      void main() {
        if(uGlow){
          vec4 glow=surfaceGlow(texture2D(uImage,vUV),uGlowTint,uGlowStrength);
          float fade=1.0;
          if(uSharedFogMode<0.5)fade=1.0-vHaze;
          else if(uSharedFogMode<1.5)fade=1.0-clamp((vFogDepth-uFogStart)/max(.0001,uFogEnd-uFogStart),0.0,1.0);
          else if(uSharedFogMode<2.5)fade=exp(-pow(uFogDensity*vFogDepth,2.0));
          gl_FragColor=uHdrObserver?hdrOutput(emissionSrgbToLinear(glow.rgb),glow.a,true):vec4(glow.rgb,glow.a*fade);return;
        }
        vec3 base=vColor;
        if(uUseImage){vec4 texel=texture2D(uImage,vUV);base=mix(base,texel.rgb,texel.a);}
        float sun=(1.0-uShadowEnabled.x)*bodyLightVisibility(vLightWorldPosition,uLightDirection);
        float moon=(1.0-uShadowEnabled.y)*bodyLightVisibility(vLightWorldPosition,uReflectedDirection);
        vec3 n=normalize(vNormal*(gl_FrontFacing?1.0:-1.0));
        vec3 direct=uDirectionalLight*max(dot(n,uLightDirection),0.0)*sun*bodyLightTransfer(vLightWorldPosition,uLightDirection)+uReflectedLight*max(dot(n,uReflectedDirection),0.0)*moon*bodyLightTransfer(vLightWorldPosition,uReflectedDirection);
        if(uHdrObserver)base=emissionSrgbToLinear(base);
        vec3 lit=base*(uAmbientLight+indirectDiffuse(n)+direct*(uHdrObserver?0.3183098861837907:1.0));
        if(uEmissionStrength>0.0){
          float coverage=uEmissionFull>0.5?1.0:texture2D(uEmissionMask,vUV).r;
          if(coverage>0.0)lit=uHdrObserver?addSurfaceEmission(lit,base,uEmissionTint,uEmissionStrength,coverage):emissionLinearToSrgb(addSurfaceEmission(emissionSrgbToLinear(clamp(lit,0.0,1.0)),emissionSrgbToLinear(base),uEmissionTint,uEmissionStrength,coverage));
        }
        if(uHdrObserver){gl_FragColor=hdrOutput(max(lit,vec3(0.0)),uOpacity,false);return;}
        vec3 color;
        if(uSharedFogMode<0.5) color=mix(lit,vec3(.76,.84,.73),vHaze);
        else {
          float factor=0.;
          if(uSharedFogMode<1.5) factor=clamp((vFogDepth-uFogStart)/max(.0001,uFogEnd-uFogStart),0.,1.);
          else if(uSharedFogMode<2.5) factor=1.-exp(-pow(uFogDensity*vFogDepth,2.));
          color=mix(lit,uFogColor,clamp(factor,0.,1.));
        }
        gl_FragColor=vec4(color,uOpacity);
      }`;
    this.program=makeProgram(gl,vs,fs);
    this.indirectLocations=indirectLocations(gl,this.program);
    this.initializeSun();
    this.initializeMoon();
    this.initializeSky();
    this.whiteTexture=this.createSurfaceTexture();
    this.shadowVolumes=new ShadowVolumePass(gl);
    const p=this.program;
    this.location={
      position:gl.getAttribLocation(p,"aPosition"),
      normal:gl.getAttribLocation(p,"aNormal"),
      ...this.lightingLocations(p),
      color:gl.getAttribLocation(p,"aColor"),
      uv:gl.getAttribLocation(p,"aUV"),image:gl.getUniformLocation(p,"uImage"),useImage:gl.getUniformLocation(p,"uUseImage"),
      emissionMask:gl.getUniformLocation(p,"uEmissionMask"),emissionStrength:gl.getUniformLocation(p,"uEmissionStrength"),emissionFull:gl.getUniformLocation(p,"uEmissionFull"),emissionTint:gl.getUniformLocation(p,"uEmissionTint"),
      glow:gl.getUniformLocation(p,"uGlow"),glowTint:gl.getUniformLocation(p,"uGlowTint"),glowStrength:gl.getUniformLocation(p,"uGlowStrength"),
      matrix:gl.getUniformLocation(p,"uViewProjection"),
      view:gl.getUniformLocation(p,"uView"),
      shadowEnabled:gl.getUniformLocation(p,"uShadowEnabled"),
      sharedFogMode:gl.getUniformLocation(p,"uSharedFogMode"),
      fogStart:gl.getUniformLocation(p,"uFogStart"),
      fogEnd:gl.getUniformLocation(p,"uFogEnd"),
      fogDensity:gl.getUniformLocation(p,"uFogDensity"),
      fogColor:gl.getUniformLocation(p,"uFogColor"),
      offset:gl.getUniformLocation(p,"uOffset"),
      rotation:gl.getUniformLocation(p,"uRotation"),
      hdrObserver:gl.getUniformLocation(p,"uHdrObserver"),
      hdrComposite:gl.getUniformLocation(p,"uHdrComposite"),hdrPrevious:gl.getUniformLocation(p,"uHdrPrevious"),hdrSize:gl.getUniformLocation(p,"uHdrSize"),
      opacity:gl.getUniformLocation(p,"uOpacity")
    };
    gl.enable(gl.BLEND);
    gl.blendFunc(gl.SRC_ALPHA,gl.ONE_MINUS_SRC_ALPHA);
    gl.enable(gl.DEPTH_TEST);
    gl.clearColor(.75,.84,.77,1);
    if(this.renderSettings?.background?.color){
      const rgb=hexRgb(this.renderSettings.background.color);
      gl.clearColor(...rgb,1);
    }
    this.resize();
    return this;
  }

  hdrBackground(kind,fragment){
    const old=this[kind];if(!this.hdrObserver)return old;
    if(!old.hdr){
      const gl=this.gl,vs=kind==="sky"?`attribute vec2 aCorner;void main(){gl_Position=vec4(aCorner,1.0,1.0);}`:`attribute vec2 aCorner;uniform vec2 uCenter,uSize;varying vec2 vCorner;void main(){vCorner=aCorner;gl_Position=vec4(uCenter+aCorner*uSize,0.0,1.0);}`;
      const program=makeProgram(gl,vs,kind==="sky"?hdrSkyFragment(fragment):hdrDiscFragment(fragment));
      const names={center:"uCenter",size:"uSize",horizon:"uHorizon",visible:"uVisible",haloGain:"uHaloGain",halo:"uHalo",sky:"uSky",sun:"uSun"};
      old.hdr={program,buffer:old.buffer,corner:gl.getAttribLocation(program,"aCorner"),atmosphere:atmosphereLocations(gl,program),disc:discLocations(gl,program),distant:distantLocations(gl,program),...Object.fromEntries(Object.entries(names).map(([k,v])=>[k,gl.getUniformLocation(program,v)]))};
    }return old.hdr;
  }
  initializeSun(){
    const gl=this.gl;
    const program=makeProgram(gl,`
      attribute vec2 aCorner;
      uniform vec2 uCenter,uSize;
      varying vec2 vCorner;
      void main(){vCorner=aCorner;gl_Position=vec4(uCenter+aCorner*uSize,0.0,1.0);}
    `,SUN_FRAGMENT);
    const buffer=gl.createBuffer();
    gl.bindBuffer(gl.ARRAY_BUFFER,buffer);
    gl.bufferData(gl.ARRAY_BUFFER,new Float32Array([-1,-1,1,-1,-1,1,1,1]),gl.STATIC_DRAW);
    this.sun={program,buffer,disc:discLocations(gl,program),atmosphere:atmosphereLocations(gl,program),corner:gl.getAttribLocation(program,"aCorner"),
      center:gl.getUniformLocation(program,"uCenter"),size:gl.getUniformLocation(program,"uSize"),
      horizon:gl.getUniformLocation(program,"uHorizon"),visible:gl.getUniformLocation(program,"uVisible"),
       haloGain:gl.getUniformLocation(program,"uHaloGain"),halo:gl.getUniformLocation(program,"uHalo"),sky:gl.getUniformLocation(program,"uSky")};
  }
  drawSun(camera,aspect){
    const p=this.lighting===DEFAULT_LIGHTING?null:projectSun(camera,aspect,this.lighting.directional,SUN_HALO,Boolean(this.skyOccluder&&this.atmosphereEnabled));
    if(!p||!this.sun)return;
    const gl=this.gl,s=this.hdrBackground("sun",SUN_FRAGMENT);
    gl.disable(gl.DEPTH_TEST);gl.depthMask(false);
    gl.useProgram(s.program);
    bindAtmosphere(gl,s.atmosphere,this.atmosphereState);
    bindDisc(gl,s.disc,this.atmosphereState,this.discRadiance?.sun);
    gl.uniform2fv(s.center,p.center);gl.uniform2fv(s.size,p.size);
     gl.uniform3fv(s.horizon,p.horizon);gl.uniform1f(s.visible,p.visible);
    gl.uniform1f(s.haloGain,this.sunHaloGain);gl.uniform1f(s.halo,SUN_HALO);gl.uniform3fv(s.sky,skyRgb(this.renderSettings?.background?.color));
    gl.bindBuffer(gl.ARRAY_BUFFER,s.buffer);gl.enableVertexAttribArray(s.corner);
    gl.vertexAttribPointer(s.corner,2,gl.FLOAT,false,0,0);
    gl.drawArrays(gl.TRIANGLE_STRIP,0,4);if(this.performanceSample){this.performanceSample.backgroundDraws++;this.performanceSample.drawVertices+=4;}
    gl.disableVertexAttribArray(s.corner);
    gl.depthMask(true);gl.enable(gl.DEPTH_TEST);
  }

  initializeMoon(){
    const gl=this.gl;
    const program=makeProgram(gl,`
      attribute vec2 aCorner;
      uniform vec2 uCenter,uSize;
      varying vec2 vCorner;
      void main(){vCorner=aCorner;gl_Position=vec4(uCenter+aCorner*uSize,0.0,1.0);}
    `,MOON_FRAGMENT);
    this.moon={program,disc:discLocations(gl,program),atmosphere:atmosphereLocations(gl,program),corner:gl.getAttribLocation(program,"aCorner"),
      center:gl.getUniformLocation(program,"uCenter"),size:gl.getUniformLocation(program,"uSize"),
      horizon:gl.getUniformLocation(program,"uHorizon"),sun:gl.getUniformLocation(program,"uSun"),
      sky:gl.getUniformLocation(program,"uSky")};
  }
  drawMoon(camera,aspect){
    const p=projectMoon(camera,aspect,this.moonState,Boolean(this.skyOccluder&&this.atmosphereEnabled));
    if(!p||!this.moon||!this.sun)return;
    const gl=this.gl,m=this.hdrBackground("moon",MOON_FRAGMENT);
    gl.disable(gl.DEPTH_TEST);gl.depthMask(false);
    gl.useProgram(m.program);
    bindAtmosphere(gl,m.atmosphere,this.atmosphereState);
    bindDisc(gl,m.disc,this.atmosphereState,this.discRadiance?.moon);
    gl.uniform2fv(m.center,p.center);gl.uniform2fv(m.size,p.size);
    gl.uniform3fv(m.horizon,p.horizon);gl.uniform3fv(m.sun,p.sun);
    gl.uniform3fv(m.sky,skyRgb(this.renderSettings?.background?.color));
    gl.bindBuffer(gl.ARRAY_BUFFER,this.sun.buffer);gl.enableVertexAttribArray(m.corner);
    gl.vertexAttribPointer(m.corner,2,gl.FLOAT,false,0,0);
    gl.drawArrays(gl.TRIANGLE_STRIP,0,4);if(this.performanceSample){this.performanceSample.backgroundDraws++;this.performanceSample.drawVertices+=4;}
    gl.disableVertexAttribArray(m.corner);
    gl.depthMask(true);gl.enable(gl.DEPTH_TEST);
  }

  initializeSky(){
    const gl=this.gl,program=makeProgram(gl,`
      attribute vec2 aCorner;
      void main(){gl_Position=vec4(aCorner,1.0,1.0);}
    `,SKY_FRAGMENT);
    this.sky={program,corner:gl.getAttribLocation(program,"aCorner"),atmosphere:atmosphereLocations(gl,program),distant:distantLocations(gl,program)};
  }
  drawSky(camera,aspect){
    const gl=this.gl,s=this.hdrBackground("sky",SKY_FRAGMENT),basis=this.atmosphereEnabled?skyCamera(camera,aspect):null;
    this.atmosphereState=basis?{...basis,occlusion:skyOcclusionState(camera,this.skyOccluder),sun:this.lighting.directional.direction,physicalSky:this.physicalSky,physicalSkyTexture:this.physicalSkyTexture,lightTransfer:this.lightTransfer,transferTexture:this.transferTexture,fallbackTexture:this.whiteTexture,viewport:[gl.drawingBufferWidth,gl.drawingBufferHeight]}:null;
    if(!this.atmosphereState||!s||!this.sun)return;
    gl.disable(gl.DEPTH_TEST);gl.depthMask(false);
    gl.useProgram(s.program);bindAtmosphere(gl,s.atmosphere,this.atmosphereState);
     const d=s.distant,enabled=Boolean(this.distantTexture&&this.distantBasis);
     gl.uniform1f(d.uDistantEnabled,enabled?1:0);gl.uniform1i(d.uDistantMap,0);
     gl.activeTexture(gl.TEXTURE0);gl.bindTexture(gl.TEXTURE_2D,enabled?this.distantTexture:this.whiteTexture);
     if(enabled){gl.uniform3fv(d.uDistantX,this.distantBasis[0]);gl.uniform3fv(d.uDistantY,this.distantBasis[1]);gl.uniform3fv(d.uDistantZ,this.distantBasis[2]);}
    gl.bindBuffer(gl.ARRAY_BUFFER,this.sun.buffer);gl.enableVertexAttribArray(s.corner);
    gl.vertexAttribPointer(s.corner,2,gl.FLOAT,false,0,0);
    gl.drawArrays(gl.TRIANGLE_STRIP,0,4);if(this.performanceSample){this.performanceSample.backgroundDraws++;this.performanceSample.drawVertices+=4;}gl.disableVertexAttribArray(s.corner);
    gl.depthMask(true);gl.enable(gl.DEPTH_TEST);
  }

  setSkyGuideTracks(tracks){
    if(!this.gl)throw new Error("Renderer A: initialize before sky guides");
    const gl=this.gl;
    this.releaseSkyGuide();
    const program=makeProgram(gl,`
      attribute vec3 aPosition;
      void main(){gl_Position=vec4(aPosition.xy,1.0,1.0);}
    `,SKY_GUIDE_FRAGMENT);
    this.skyGuide={
      project:createSkyGuideProjector(tracks),
      program,
      position:gl.getAttribLocation(program,"aPosition"),
      color:gl.getUniformLocation(program,"uGuideColor"),
      atmosphere:atmosphereLocations(gl,program),
      colors:tracks.map(t=>t.color),
      buffers:tracks.map(()=>gl.createBuffer()),
      counts:tracks.map(()=>0)
    };
  }
  releaseSkyGuide(){
    if(!this.skyGuide||!this.gl)return;
    for(const buffer of this.skyGuide.buffers)this.gl.deleteBuffer(buffer);
    this.gl.deleteProgram(this.skyGuide.program);
    this.skyGuide=null;
  }
  drawSkyGuide(camera){
    const s=this.skyGuide;if(!s)return;
    const gl=this.gl;
    const projected=s.project(camera,this.canvas.clientWidth,this.canvas.clientHeight);
    if(projected)for(let i=0;i<projected.length;i++){
      gl.bindBuffer(gl.ARRAY_BUFFER,s.buffers[i]);
      gl.bufferData(gl.ARRAY_BUFFER,projected[i].vertices,gl.DYNAMIC_DRAW);
      s.counts[i]=projected[i].vertices.length/3;
    }
    if(!s.counts.some(Boolean))return;
    gl.disable(gl.DEPTH_TEST);gl.depthMask(false);
    gl.useProgram(s.program);
    bindAtmosphere(gl,s.atmosphere,this.atmosphereState);
    gl.enableVertexAttribArray(s.position);
    for(let i=0;i<s.buffers.length;i++){
      if(!s.counts[i])continue;
      gl.uniform3fv(s.color,s.colors[i]);
      gl.bindBuffer(gl.ARRAY_BUFFER,s.buffers[i]);
      gl.vertexAttribPointer(s.position,3,gl.FLOAT,false,0,0);
      gl.drawArrays(gl.TRIANGLES,0,s.counts[i]);if(this.performanceSample){this.performanceSample.backgroundDraws++;this.performanceSample.drawVertices+=s.counts[i];}
    }
    gl.disableVertexAttribArray(s.position);
    gl.depthMask(true);gl.enable(gl.DEPTH_TEST);
  }

  resize(width,height) {
    if(!this.gl)return;
    const dpr=Math.max(1,Math.min(this.maxPixelRatio,window.devicePixelRatio||1));
    const w=Math.max(1,Math.round((width??this.canvas.clientWidth)*dpr));
    const h=Math.max(1,Math.round((height??this.canvas.clientHeight)*dpr));
    if(this.canvas.width!==w||this.canvas.height!==h){
      this.canvas.width=w;this.canvas.height=h;
    }
    this.gl.viewport(0,0,w,h);
    return w/h;
  }

  prepare(geometry) {
    if(this.buffers.has(geometry))return this.buffers.get(geometry);
    const gl=this.gl,buffers={};
    if(this.performanceSample)this.performanceSample.geometryBuilds++;
    for(const [key,values] of [
      ["position",geometry.positions],["normal",geometry.normals],["color",geometry.colors],["uv",geometry.uvs]
    ]){
      if(!values)continue;
      const buffer=gl.createBuffer();
      if(!buffer)throw new Error("Renderer A: buffer allocation failed");
      gl.bindBuffer(gl.ARRAY_BUFFER,buffer);
      gl.bufferData(gl.ARRAY_BUFFER,new Float32Array(values),gl.STATIC_DRAW);
      buffers[key]=buffer;if(this.performanceSample)this.performanceSample.bufferUploads++;
    }
    const entry={buffers,count:geometry.vertexCount};
    this.buffers.set(geometry,entry);
    return entry;
  }


  draw(object,first=0,count=null) {
    const gl=this.gl,l=this.location,entry=this.prepare(object.geometry);
    const front=object.geometry.side==='front'||Boolean(object.surface?.glow);
    if(this.frontCull!==front){if(front){gl.enable(gl.CULL_FACE);gl.cullFace(gl.BACK);}else gl.disable(gl.CULL_FACE);this.frontCull=front;}
    const state=this.drawState;
    if(state){state.draw(object,entry,this.nightEmissionEnabled);if(this.performanceSample){this.performanceSample[this.performanceSample.drawPhase]++;this.performanceSample.drawVertices+=entry.count;}return;}
    gl.uniform3fv(l.offset,object.position);
    gl.uniformMatrix3fv(l.rotation,false,itemRotation(object));
    gl.uniform1f(l.opacity,object.opacity);
    const surface=object.surface,glow=surface?.glow;
    gl.uniform1i(l.glow,glow?1:0);
    if(glow){gl.uniform3fv(l.glowTint,glow.tint);gl.uniform1f(l.glowStrength,glow.strength);}
    gl.uniform1i(l.useImage,surface?.texture?1:0);
    gl.bindTexture(gl.TEXTURE_2D,surface?.texture||this.whiteTexture);
    const emission=this.nightEmissionEnabled?surface?.emission:null;
    gl.uniform1f(l.emissionStrength,emission?.strength??0);
    if(emission?.strength>0){
      gl.uniform1f(l.emissionFull,emission.full?1:0);gl.uniform3fv(l.emissionTint,emission.tint);
      gl.activeTexture(gl.TEXTURE1);gl.bindTexture(gl.TEXTURE_2D,emission.mask||this.whiteTexture);gl.activeTexture(gl.TEXTURE0);
    }
    for(const key of ["position","normal","color","uv"]){
      const attrib=l[key];
      if(!entry.buffers[key]){gl.disableVertexAttribArray(attrib);if(key==="color"){const c=surface?.color??0xffffff;gl.vertexAttrib3f(attrib,(c>>16&255)/255,(c>>8&255)/255,(c&255)/255);}else gl.vertexAttrib2f(attrib,0,0);continue;}
      gl.bindBuffer(gl.ARRAY_BUFFER,entry.buffers[key]);
      gl.enableVertexAttribArray(attrib);
      gl.vertexAttribPointer(attrib,key==="uv"?2:3,gl.FLOAT,false,0,0);
    }
    gl.drawArrays(gl.TRIANGLES,first,count??entry.count);
    if(this.performanceSample){this.performanceSample[this.performanceSample.drawPhase]++;this.performanceSample.drawVertices+=count??entry.count;}
  }

  compositeMeshes(objects){
    const gl=this.gl,l=this.location,draws=[];
    for(const obj of objects)for(let first=0;first<obj.geometry.vertexCount;first+=3)draws.push({bounds:null,draw:read=>{
      gl.useProgram(this.program);gl.enable(gl.DEPTH_TEST);gl.activeTexture(gl.TEXTURE4);gl.bindTexture(gl.TEXTURE_2D,read.texture);gl.uniform1i(l.hdrPrevious,4);gl.activeTexture(gl.TEXTURE0);this.draw(obj,first,3);
    }});
    gl.uniform1i(l.hdrComposite,1);try{this.hdrRuntime.composite(draws);}finally{gl.uniform1i(l.hdrComposite,0);gl.activeTexture(gl.TEXTURE4);gl.bindTexture(gl.TEXTURE_2D,this.whiteTexture);gl.activeTexture(gl.TEXTURE0);}
  }

  render(snapshot,surfaces=[]) {
    if(!this.gl)throw new Error("Renderer A not initialized");
    if(!Number.isSafeInteger(snapshot?.frameId)||!Array.isArray(snapshot?.objects)||
       !Array.isArray(snapshot?.camera?.eye)||!Array.isArray(snapshot?.camera?.target)){
      throw new TypeError("Renderer A expects a MeshRenderSnapshot");
    }
    const gl=this.gl,aspect=this.resize(),cam=snapshot.camera;
    if(!this.hdrObserver)return this.renderScene(snapshot,surfaces,aspect,cam);
    this.validateHdrFrame();
    if(!this.hdrRuntime)this.hdrRuntime=createMeshHdrA(gl,this.hdrObserver);
    const clear=gl.getParameter(gl.COLOR_CLEAR_VALUE),previous=gl.getParameter(gl.FRAMEBUFFER_BINDING),blend=gl.isEnabled(gl.BLEND);
    try{this.hdrRuntime.begin(gl.drawingBufferWidth,gl.drawingBufferHeight);gl.clearColor(0,0,0,1);this.renderScene(snapshot,surfaces,aspect,cam);this.hdrStatus=this.hdrRuntime.finish(performance.now());}
    finally{gl.bindFramebuffer(gl.FRAMEBUFFER,previous);gl.clearColor(...clear);blend?gl.enable(gl.BLEND):gl.disable(gl.BLEND);gl.depthMask(true);gl.stencilMask(255);gl.disable(gl.STENCIL_TEST);}
  }
  renderScene(snapshot,surfaces,aspect,cam){
    const gl=this.gl;
    const view=look(cam.eye,cam.target,cam.up);
    const matrix=multiply(
      infinitePerspective(cam.fovDegrees*Math.PI/180,aspect,cam.near),view
    );
    const objects=frameObjects(snapshot,surfaces),sample=this.performanceSample;
    let mark=sample?performance.now():0;
    if(sample){sample.backend='A';sample.drawPhase='normalDraws';sample.objects=objects.length;sample.surfaceMeshes=surfaces.length;}
    if(this.hdrObserver)gl.disable(gl.BLEND);
    gl.stencilMask(255);gl.clearStencil(0);gl.disable(gl.STENCIL_TEST);
    gl.clear(gl.COLOR_BUFFER_BIT|gl.DEPTH_BUFFER_BIT|gl.STENCIL_BUFFER_BIT);
    this.drawSky(cam,aspect);
    this.drawDistantPoints();
    if(!this.hdrObserver)this.drawSkyGuide(cam);
    this.drawSun(cam,aspect);
    this.drawMoon(cam,aspect);
    gl.useProgram(this.program);
    gl.uniformMatrix4fv(this.location.matrix,false,matrix);
    gl.uniformMatrix4fv(this.location.view,false,view);
    this.bindLighting(this.location);
    gl.uniform1i(this.location.hdrObserver,this.hdrObserver?1:0);
    gl.uniform1i(this.location.hdrComposite,0);gl.uniform1i(this.location.hdrPrevious,4);gl.uniform2f(this.location.hdrSize,gl.drawingBufferWidth,gl.drawingBufferHeight);
    gl.activeTexture(gl.TEXTURE4);gl.bindTexture(gl.TEXTURE_2D,this.whiteTexture);gl.activeTexture(gl.TEXTURE0);
    this.bindBodyLight();
    bindIndirect(gl,this.indirectLocations,this.indirectLight);
    for(const [k,v] of Object.entries(transferValues(this.lightTransfer))){const loc=gl.getUniformLocation(this.program,k);if(typeof v==='number')gl.uniform1f(loc,v);else gl.uniform2fv(loc,v);}
    gl.activeTexture(gl.TEXTURE2);gl.bindTexture(gl.TEXTURE_2D,this.transferTexture??this.whiteTexture);gl.uniform1i(gl.getUniformLocation(this.program,'uLightTransfer'),2);
    gl.uniform2f(this.location.shadowEnabled,0,0);
    gl.activeTexture(gl.TEXTURE0);gl.uniform1i(this.location.image,0);gl.uniform1i(this.location.emissionMask,1);
    const fog=this.renderSettings?.fog;
    const mode=!fog?0:fog.enabled===false?3:fog.mode==='exp2'?2:1;
    gl.uniform1f(this.location.sharedFogMode,mode);
    gl.uniform1f(this.location.fogStart,fog?.start??1000);
    gl.uniform1f(this.location.fogEnd,fog?.end??2200);
    gl.uniform1f(this.location.fogDensity,fog?.density??.008);
    gl.uniform3fv(this.location.fogColor,hexRgb(fog?.color??'#c0d6c5'));
    // Transparent surfaces are blended after opaque objects and do not write depth.
    this.frontCull=null;
    gl.depthMask(true);
    for(const obj of objects) {
      if(obj.shape!=="mesh")throw new TypeError("Renderer A supports mesh profile only");
      if(obj.visible && obj.opacity>=.999&&!obj.surface?.glow)this.draw(obj);
    }
    if(sample){sample.normalMs=performance.now()-mark;mark=performance.now();}
    // First opaque pass establishes camera depth. Re-shade only masked pixels
    // using the original material/fog/emission equation, not a dark overlay.
    const sources=[this.lighting.directional,this.lighting.reflected];
    let activeBits=0;
    for(let k=0;k<2;k++){
      const source=sources[k];
      if(!this.performanceDisableShadows&&source?.intensity&&(this.lightOcclusion?.uLightOcclusionEnabled||source.direction?.[1]>0)){
        this.shadowVolumes.markVolumes(objects,matrix,source,k,sample);activeBits|=64<<k;
      }
    }
    if(this.hdrObserver)gl.disable(gl.BLEND);
    if(sample){sample.shadowMs=performance.now()-mark;mark=performance.now();sample.drawPhase='relightDraws';}
    this.relightOptimizationStatus=this.performanceOptimizeRelight?'state-cache':'legacy';
    if(activeBits&&!this.performanceSkipRelight){
      gl.useProgram(this.program);gl.depthFunc(gl.EQUAL);gl.depthMask(false);
      gl.enable(gl.STENCIL_TEST);gl.stencilMask(0);
      // Cache only redundant draw state during relighting. Preserve geometry, order,
      // stencil, depth, material math and native multisample coverage.
      if(this.performanceOptimizeRelight)this.drawState=new MeshDrawState(gl,this.location,this.whiteTexture,sample);
      try{for(const mask of [64,128,192]){
        if((mask&activeBits)!==mask)continue;
        gl.stencilFunc(gl.EQUAL,mask,192);
        gl.uniform2f(this.location.shadowEnabled,mask&64?1:0,mask&128?1:0);
        for(const obj of objects)if(obj.visible&&obj.opacity>=.999&&!obj.surface?.glow)this.draw(obj);
      }}finally{this.drawState=null;}
      gl.disable(gl.STENCIL_TEST);gl.stencilMask(255);gl.depthFunc(gl.LESS);gl.depthMask(true);
      gl.uniform2f(this.location.shadowEnabled,0,0);
    }
    // Diagnostic volume-only pass must not leave stencil enabled for alpha or the next frame.
    if(activeBits&&this.performanceSkipRelight){gl.disable(gl.STENCIL_TEST);gl.stencilMask(255);gl.depthFunc(gl.LESS);gl.depthMask(true);}
    if(sample){sample.relightMs=performance.now()-mark;mark=performance.now();sample.drawPhase='alphaDraws';}
    const alpha=objects.filter(o=>o.visible&&o.opacity>.005&&o.opacity<.999&&!o.surface?.glow);
    alpha.sort((a,b)=>distanceSquared(cam.eye,b.position)-distanceSquared(cam.eye,a.position));
    gl.depthMask(false);
    if(this.hdrObserver)this.compositeMeshes(alpha);else for(const obj of alpha)this.draw(obj);
    if(this.nightEmissionEnabled){
      const glows=surfaces.filter(o=>o.visible&&o.surface?.glow);
      if(this.hdrObserver)this.compositeMeshes(glows);
      else if(glows.length){gl.enable(gl.CULL_FACE);gl.cullFace(gl.BACK);gl.blendFunc(gl.SRC_ALPHA,gl.ONE);
       try{for(const obj of glows)this.draw(obj);}finally{gl.blendFunc(gl.SRC_ALPHA,gl.ONE_MINUS_SRC_ALPHA);gl.disable(gl.CULL_FACE);}
      }
    }
    gl.disable(gl.CULL_FACE);this.frontCull=null;
    gl.depthMask(true);
    if(sample)sample.alphaMs=performance.now()-mark;
    this.lastFrameId=snapshot.frameId;
  }

  // Release a retired descriptor only. Caller owns scene lifetime and must not
  // request eviction of a temporarily hidden object. No per-frame cache sweep.
  releaseGeometry(geometry) {
    if(!this.gl)return false;
    const entry=this.buffers.get(geometry);
    this.shadowVolumes?.releaseGeometry(geometry);
    if(!entry)return false;
    for(const buffer of Object.values(entry.buffers))this.gl.deleteBuffer(buffer);
    this.buffers.delete(geometry);
    return true;
  }

  dispose() {
    if(!this.gl)return;
    if(this.physicalSkyTexture)this.gl.deleteTexture(this.physicalSkyTexture);this.physicalSkyTexture=null;
    if(this.transferTexture)this.gl.deleteTexture(this.transferTexture);this.transferTexture=null;
    for(const item of this.buffers.values()){
      for(const buffer of Object.values(item.buffers))this.gl.deleteBuffer(buffer);
    }
    this.buffers.clear();
    this.shadowVolumes?.dispose();this.shadowVolumes=null;
    this.hdrRuntime?.dispose();this.hdrRuntime=null;this.hdrStatus=null;
    for(const b of [this.sun,this.moon,this.sky])if(b?.hdr)this.gl.deleteProgram(b.hdr.program);
    if(this.sun){this.gl.deleteBuffer(this.sun.buffer);this.gl.deleteProgram(this.sun.program);this.sun=null;}
    if(this.moon){this.gl.deleteProgram(this.moon.program);this.moon=null;}
    if(this.sky){this.gl.deleteProgram(this.sky.program);this.sky=null;}
    this.releaseSkyGuide();this.releaseDistantPoints();
    if(this.distantTexture)this.gl.deleteTexture(this.distantTexture);this.distantTexture=null;this.distantField=null;
    if(this.whiteTexture)this.gl.deleteTexture(this.whiteTexture);
    this.whiteTexture=null;
    if(this.program)this.gl.deleteProgram(this.program);
    this.canvas=null;this.gl=null;this.program=null;
    this.lastFrameId=-1;
  }
}
function distanceSquared(a,b){return (a[0]-b[0])**2+(a[1]-b[1])**2+(a[2]-b[2])**2}
function compile(gl,type,text){
  const shader=gl.createShader(type);
  gl.shaderSource(shader,text);gl.compileShader(shader);
  if(!gl.getShaderParameter(shader,gl.COMPILE_STATUS)){
    const error=gl.getShaderInfoLog(shader);
    gl.deleteShader(shader);
    throw new Error("Renderer A shader: "+error);
  }
  return shader;
}
function makeProgram(gl,vs,fs){
  const p=gl.createProgram(),v=compile(gl,gl.VERTEX_SHADER,vs),f=compile(gl,gl.FRAGMENT_SHADER,fs);
  gl.attachShader(p,v);gl.attachShader(p,f);gl.linkProgram(p);
  gl.deleteShader(v);gl.deleteShader(f);
  if(!gl.getProgramParameter(p,gl.LINK_STATUS)){
    const err=gl.getProgramInfoLog(p);gl.deleteProgram(p);
    throw new Error("Renderer A link: "+err);
  }
  return p;
}
function look(eye,target,up){
  if(up){const basis=cameraBasis({eye,target,up});if(basis){const x=basis.right,y=basis.up,z=basis.forward.map(v=>-v);return new Float32Array([x[0],y[0],z[0],0,x[1],y[1],z[1],0,x[2],y[2],z[2],0,-x.reduce((s,v,i)=>s+v*eye[i],0),-y.reduce((s,v,i)=>s+v*eye[i],0),-z.reduce((s,v,i)=>s+v*eye[i],0),1]);}}

  const normalize=a=>{const m=Math.hypot(...a)||1;return a.map(x=>x/m)};
  const cross=(a,b)=>[a[1]*b[2]-a[2]*b[1],a[2]*b[0]-a[0]*b[2],a[0]*b[1]-a[1]*b[0]];
  const z=normalize(eye.map((v,i)=>v-target[i]));
  const x=normalize(cross(Math.abs(z[1])>.99?[0,0,1]:[0,1,0],z)),y=cross(z,x);
  return new Float32Array([x[0],y[0],z[0],0,x[1],y[1],z[1],0,x[2],y[2],z[2],0,
    -x.reduce((s,v,i)=>s+v*eye[i],0),-y.reduce((s,v,i)=>s+v*eye[i],0),-z.reduce((s,v,i)=>s+v*eye[i],0),1]);
}
function multiply(a,b){
  const o=new Float32Array(16);
  for(let j=0;j<4;j++)for(let i=0;i<4;i++)for(let k=0;k<4;k++)o[j*4+i]+=a[k*4+i]*b[j*4+k];
  return o;
}

function hexRgb(hex){
  const n=parseInt(hex.slice(1),16);
  return [(n>>16&255)/255,(n>>8&255)/255,(n&255)/255];
}

function infinitePerspective(fov,aspect,near){
  const f=1/Math.tan(fov/2);
  return new Float32Array([f/aspect,0,0,0,0,f,0,0,0,0,-1,-1,0,0,-2*near,0]);
}
