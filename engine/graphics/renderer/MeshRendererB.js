import {HDR_COMPOSITE_GLSL} from './HdrComposite.js';
import {distantHdrBounds} from './HdrPointBounds.js';
import {prepareHdrObserver,hdrSkyFragment,hdrDiscFragment,hdrPointFragment} from './MeshHdrCommon.js';
import {createMeshHdrB} from './MeshHdrB.js';
import {prepareDiscRadiance,discUniforms,syncDisc} from './DiscRadiance.js';
import {physicalSkyUniforms,syncPhysicalSky} from './PhysicalSky.js';
import {prepareIndirectLight,indirectUniforms,syncIndirect,patchLambertIndirect} from './IndirectLight.js';
import {prepareSkyRadiance,nativeSkyTexture} from './PhysicalSky.js';
import {prepareLightTransfer,createNativeTransfer,transferUniforms,syncTransferUniforms,LIGHT_TRANSFER_GLSL} from './LightTransfer.js';
import {lightOcclusionUniforms,updateLightOcclusionUniforms,patchLambertLightOcclusion} from './LightOcclusion.js';
import {skyOcclusionState} from './SkyOcclusion.js';
import {cameraBasis} from "./RenderPose.js";
/**
 * Renderer B / mesh profile. Three.js-backed, game-independent.
 * Consumes the SAME MeshRenderSnapshot object as MeshRendererA.
 * Loads Three.js only when this backend is initialized.
 */
import { createRenderSettings } from "./RenderSettings.js";
import { ShadowVolumePass } from "./ShadowVolume.js";
import { createLighting, DEFAULT_LIGHTING } from "./LightingSettings.js";
import { createSceneLights, syncSceneLights, litMaterial } from "./LightingBackend.js";
import { sunDiscBelowHorizon, projectSun, skyRgb, SUN_HALO, SUN_FRAGMENT } from "./SunDisplay.js";
import { createSurface, surfaceItem, frameObjects } from "./SurfaceGeometry.js";
import { EMISSION_GLSL, GLOW_GLSL } from "./SurfaceEmission.js";
import { createMoon, projectMoon, MOON_FRAGMENT } from "./MoonDisplay.js";
import {displayGain} from "./CelestialDisplaySettings.js";
import {packDistantPoints,POINT_VERTEX,POINT_FRAGMENT,pointUniformNames,pointState} from "./DistantPoints.js";
import {rasterizeDistantSources,distantUniforms} from "./DistantSources.js";
import {skyCamera,SKY_FRAGMENT,atmosphereUniforms,syncAtmosphere} from "./Atmosphere.js";
import {SKY_GUIDE_FRAGMENT,createSkyGuideProjector} from "./SkyPathGuide.js";

export class MeshRendererB {
  constructor({ maxPixelRatio = 2, settings = null } = {}) {
    this.maxPixelRatio = maxPixelRatio;
    this.renderSettings = settings === null ? null : createRenderSettings(settings);
    this.lighting = DEFAULT_LIGHTING;
    this.sunHaloGain=1;this.starGain=1;
    this.nightEmissionEnabled=false;
    this.sceneLights = null;
    this.shadowVolumes=null;
    this.sun = null;
    this.moon = null;
    this.moonState = null;
    this.atmosphereEnabled=false;
    this.sky=null;
    this.distantTexture=null;this.distantField=null;
    this.skyGuide=null;
    this.distantPoints=null;this.pointField=null;this.pointBasis=null;
    this.canvas = null;
    this.renderer = null;
    this.scene = null;
    this.camera = null;
    this.THREE = null;
    this.geometries = new Map();
    this.meshes = new Map();
    this.lastFrameId = -1;
    this.hdrObserver=null;this.hdrRuntime=null;this.hdrStatus=null;
  }
  setHdrObserver(input){
    const next=prepareHdrObserver(input),changed=Boolean(next)!==Boolean(this.hdrObserver);
    if(!next){this.hdrRuntime?.dispose();this.hdrRuntime=null;this.hdrStatus=null;}else this.hdrRuntime?.update(next);
    this.hdrObserver=next;
    if(changed&&this.renderer){
      for(const mesh of this.meshes.values()){this.scene.remove(mesh);mesh.material.dispose();}this.meshes.clear();
      for(const geo of this.geometries.values())geo.dispose();this.geometries.clear();
      this.applyHdrBackground();this.applyLighting();
    }
  }
  getHdrObserverStatus(){return this.hdrStatus;}
  validateHdrFrame(){
    if(!this.atmosphereEnabled||!this.physicalSky||!this.discRadiance||!this.indirectLight||!this.lightTransfer)throw Error('HDR B requires complete physical lighting');
    if(this.physicalSky.exposure!==this.hdrObserver.inputExposure||this.lighting.ambient.intensity!==0||!this.lighting.directional.linearRgb||this.lighting.reflected&&!this.lighting.reflected.linearRgb)throw Error('HDR B requires matching exposure and linear physical lights');
  }
  applyHdrBackground(){
    const hdr=Boolean(this.hdrObserver),T=this.THREE;
    for(const [mesh,source,transform] of [[this.sky,SKY_FRAGMENT,hdrSkyFragment],[this.sun,SUN_FRAGMENT,hdrDiscFragment],[this.moon,MOON_FRAGMENT,hdrDiscFragment],[this.distantPoints,POINT_FRAGMENT,hdrPointFragment]])if(mesh){mesh.material.fragmentShader=hdr?transform(source):source;mesh.material.needsUpdate=true;}
    if(this.distantPoints){const m=this.distantPoints.material;m.blending=hdr?T.NoBlending:T.NormalBlending;m.transparent=false;if(hdr){m.uniforms.uHdrPrevious={value:null};m.fragmentShader=m.fragmentShader.replace('void main(){','uniform sampler2D uHdrPrevious;\n'+HDR_COMPOSITE_GLSL+'\nvoid main(){').replace('gl_FragColor=vec4(vSourceColor*transmission*vStrength,profile);','gl_FragColor=vec4(hdrComposite(texture2D(uHdrPrevious,gl_FragCoord.xy/uSkyViewport).rgb,vSourceColor*transmission*vStrength,profile,true),1.0);');}}
  }

  setLighting(input) {
    this.lighting=createLighting(input);
    this.nightEmissionEnabled=sunDiscBelowHorizon(this.lighting.directional.direction);
    this.applyLighting();
  }
  getLighting() { return this.lighting; }
  setMoon(input) { this.moonState=createMoon(input); }
  setDistantSources(stars,basis){
    const T=this.THREE,u=this.sky.material.uniforms;
    if(stars!==this.distantField){
      this.distantTexture?.dispose();this.distantTexture=null;this.distantField=stars;
      if(stars){
        const {pixels,width,height}=rasterizeDistantSources(stars);
        const t=new T.DataTexture(pixels,width,height,T.RGBAFormat);
        t.colorSpace=T.NoColorSpace;t.minFilter=t.magFilter=T.LinearFilter;t.wrapS=T.RepeatWrapping;t.wrapT=T.ClampToEdgeWrapping;t.needsUpdate=true;
        this.distantTexture=t;
      }
    }
    u.uDistantMap.value=this.distantTexture;u.uDistantEnabled.value=this.distantTexture&&basis?1:0;
    if(basis){u.uDistantX.value.set(...basis[0]);u.uDistantY.value.set(...basis[1]);u.uDistantZ.value.set(...basis[2]);}
  }
  setSunHaloGain(value){this.sunHaloGain=displayGain(value);}
  setStarGain(value){this.starGain=displayGain(value);}
  setDistantPoints(stars,basis){
    const T=this.THREE;
    if(stars!==this.pointField){
      this.releaseDistantPoints();
      if(stars&&stars.length){
        const packed=packDistantPoints(stars),geometry=new T.BufferGeometry();
        geometry.setAttribute('position',new T.BufferAttribute(packed.positions,3));
        geometry.setAttribute('aSourceColor',new T.BufferAttribute(packed.colors,3));
        geometry.setAttribute('aFlux',new T.BufferAttribute(packed.flux,1));
        const uniforms=Object.fromEntries(pointUniformNames.map(k=>[k,{value:(k==='uPhysicalStarMode'||k==='uPointScale'||k==='uStarGain'||k==='uOcclusionEnabled'||k==='uOcclusionResidual')?1:k==='uSkyViewport'?new T.Vector2(1,1):new T.Vector3()}]));
        Object.assign(uniforms,physicalSkyUniforms(T),transferUniforms(T,null,null));
         const material=new T.ShaderMaterial({uniforms,vertexShader:POINT_VERTEX,fragmentShader:POINT_FRAGMENT,depthTest:false,depthWrite:false,toneMapped:false});
        const mesh=new T.Points(geometry,material);mesh.frustumCulled=false;mesh.renderOrder=-100000.75;mesh.visible=false;
        this.scene.add(mesh);this.distantPoints=mesh;
      }
      this.pointField=stars;
    }
    this.pointBasis=basis;
    if(this.distantPoints&&this.hdrObserver)this.applyHdrBackground();
  }
  releaseDistantPoints(){
    const p=this.distantPoints;if(p){this.scene?.remove(p);p.geometry.dispose();p.material.dispose();}
    this.distantPoints=null;this.pointField=null;
  }
  syncDistantPoints(state){
    const p=this.distantPoints;if(!p)return;
    p.visible=Boolean(state&&this.pointBasis);if(!p.visible)return;
    const u=p.material.uniforms,scale=state.viewport[1]/Math.max(1,this.canvas.clientHeight||state.viewport[1]);
    syncPhysicalSky(u,state);
     syncTransferUniforms(u,state.lightTransfer,state.transferTexture);
     for(const [k,v] of Object.entries(pointState(state,this.pointBasis,scale,this.starGain))){if(typeof v==='number')u[k].value=v;else u[k].value.set(...v);}
  }
  setDiscRadiance(input){this.discRadiance=prepareDiscRadiance(input);}
  setIndirectLight(input){this.indirectLight=prepareIndirectLight(input);if(this.indirectUniforms)syncIndirect(this.indirectUniforms,this.indirectLight);}
  setSkyRadiance(input){
    const next=prepareSkyRadiance(input);
    if(next&&this.renderer&&!this.renderer.capabilities.isWebGL2&&!this.renderer.extensions.has('OES_texture_float'))throw Error('Float textures unavailable');
    const texture=next&&this.THREE?nativeSkyTexture(this.THREE,next):null;
    this.physicalSkyTexture?.dispose();this.physicalSky=next;this.physicalSkyTexture=texture;
  }
  setLightTransfer(input){
    const next=prepareLightTransfer(input);
    if(next&&this.renderer&&!this.renderer.capabilities.isWebGL2&&!this.renderer.extensions.has('OES_texture_float'))throw Error('Float textures unavailable');
    const texture=next&&this.THREE?createNativeTransfer(this.THREE,next):null;
    this.transferTexture?.dispose();this.transferTexture=texture;this.lightTransfer=next;
    if(this.transferUniforms)syncTransferUniforms(this.transferUniforms,next,texture);
  }
  setLightOccluder(shape){this.lightOccluder=shape;if(this.bodyLightUniforms)updateLightOcclusionUniforms(this.bodyLightUniforms,shape);}
  setSkyOccluder(shape){this.skyOccluder=shape;}
  setAtmosphereEnabled(enabled){this.atmosphereEnabled=Boolean(enabled);}
  createSurface(positions,uvs){return createSurface(positions,uvs);}
  surfaceItem(geometry,color,texture,emission=null){return surfaceItem(geometry,color,texture,emission);}
  createSurfaceTexture({data=false}={}){const T=this.THREE,t=new T.Texture();t.colorSpace=data?T.NoColorSpace:T.SRGBColorSpace;t.magFilter=T.LinearFilter;t.minFilter=T.LinearFilter;t.wrapS=t.wrapT=T.ClampToEdgeWrapping;return t;}
  uploadSurfaceTexture(t,source){t.image=source;t.needsUpdate=true;}
  releaseSurfaceTexture(t){t.dispose();}
  createSceneLights(scene) { return createSceneLights(this.THREE,scene); }
  syncSceneLights(lights) { syncSceneLights(lights,this.lighting); }
  litMaterial(options) { return litMaterial(this.THREE,options); }
  applyLighting() { this.syncSceneLights(this.sceneLights);if(this.hdrObserver&&this.sceneLights){this.sceneLights.directional.intensity=this.lighting.directional.intensity;this.sceneLights.reflected.intensity=this.lighting.reflected?.intensity??0;}else if(this.sceneLights){this.sceneLights.directional.intensity=this.lighting.directional.intensity*Math.PI;this.sceneLights.reflected.intensity=(this.lighting.reflected?.intensity??0)*Math.PI;} }

  async initialize({ canvas } = {}) {
    if (!canvas?.getContext) throw new TypeError("Renderer B needs a canvas");
    const THREE = await import("https://cdn.jsdelivr.net/npm/three@0.160.1/build/three.module.js");
    const renderer = new THREE.WebGLRenderer({ canvas, antialias: true, alpha: false, stencil: true });
    this.canvas = canvas; this.THREE = THREE; this.renderer = renderer;
    if(this.physicalSky){if(!renderer.capabilities.isWebGL2&&!renderer.extensions.has('OES_texture_float'))throw Error('Float textures unavailable');this.physicalSkyTexture=nativeSkyTexture(THREE,this.physicalSky);}
    if(this.lightTransfer){if(!renderer.capabilities.isWebGL2&&!renderer.extensions.has('OES_texture_float'))throw Error('Float textures unavailable');this.transferTexture=createNativeTransfer(THREE,this.lightTransfer);}
    this.transferUniforms=transferUniforms(THREE,this.lightTransfer,this.transferTexture);
    this.indirectUniforms=indirectUniforms(THREE,this.indirectLight);
    renderer.setPixelRatio(Math.max(1,Math.min(this.maxPixelRatio,window.devicePixelRatio||1)));
    renderer.setClearColor(this.renderSettings?.background?.color??0xc0d6c5);
    renderer.autoClear=false;
    this.shadowVolumes=new ShadowVolumePass(renderer.getContext());
    renderer.resetState();
    this.scene = new THREE.Scene();
    const fog=this.renderSettings?.fog;
    this.scene.fog = !fog ? new THREE.FogExp2(0xc0d6c5, .008)
      : fog.enabled===false ? null
      : fog.mode==='exp2' ? new THREE.FogExp2(fog.color??'#c0d6c5',fog.density??.008)
      : new THREE.Fog(fog.color??'#c0d6c5',fog.start??1000,fog.end??2200);
    this.sceneLights=this.createSceneLights(this.scene);
    for(const light of [this.sceneLights.directional,this.sceneLights.reflected]){
      this.scene.add(light.target);

    }
    this.applyLighting();
    this.initializeSun();
    this.initializeMoon();
    this.initializeSky();this.applyHdrBackground();
    this.camera = new THREE.PerspectiveCamera(45,1,.1,150);
    this.resize();
    return this;
  }

  initializeSun(){
    const T=this.THREE;
    const geometry=new T.PlaneGeometry(2,2);
    const material=new T.ShaderMaterial({
      uniforms:{...atmosphereUniforms(T),...discUniforms(T),uCenter:{value:new T.Vector2()},uSize:{value:new T.Vector2()},
       uHorizon:{value:new T.Vector3()},uVisible:{value:1},
        uHaloGain:{value:1},uHalo:{value:SUN_HALO},uSky:{value:new T.Vector3(...skyRgb(this.renderSettings?.background?.color))}},
      vertexShader:`
       uniform vec2 uCenter,uSize;
       varying vec2 vCorner;
       void main(){vCorner=position.xy;gl_Position=vec4(uCenter+position.xy*uSize,0.0,1.0);}
      `,fragmentShader:SUN_FRAGMENT,depthTest:false,depthWrite:false,toneMapped:false
    });
    this.sun=new T.Mesh(geometry,material);
    this.sun.frustumCulled=false;this.sun.renderOrder=-100000;this.sun.visible=false;
    this.scene.add(this.sun);
  }
  updateSun(camera){
    if(!this.sun)return;
    const p=this.lighting===DEFAULT_LIGHTING?null:projectSun(camera,this.camera.aspect,this.lighting.directional,SUN_HALO,Boolean(this.skyOccluder&&this.atmosphereEnabled));
    this.sun.visible=Boolean(p);
    if(p){
      this.sun.material.uniforms.uCenter.value.set(...p.center);
      this.sun.material.uniforms.uSize.value.set(...p.size);
       this.sun.material.uniforms.uHorizon.value.set(...p.horizon);
       this.sun.material.uniforms.uVisible.value=p.visible;
       this.sun.material.uniforms.uHaloGain.value=this.sunHaloGain;
    }
  }

  initializeMoon(){
    const T=this.THREE;
    const material=new T.ShaderMaterial({
      uniforms:{...atmosphereUniforms(T),...discUniforms(T),uCenter:{value:new T.Vector2()},uSize:{value:new T.Vector2()},
        uHorizon:{value:new T.Vector3()},uSun:{value:new T.Vector3()},
        uSky:{value:new T.Vector3(...skyRgb(this.renderSettings?.background?.color))}},
      vertexShader:`
        uniform vec2 uCenter,uSize;
        varying vec2 vCorner;
        void main(){vCorner=position.xy;gl_Position=vec4(uCenter+position.xy*uSize,0.0,1.0);}
      `,fragmentShader:MOON_FRAGMENT,depthTest:false,depthWrite:false,toneMapped:false
    });
    this.moon=new T.Mesh(new T.PlaneGeometry(2,2),material);
    this.moon.frustumCulled=false;this.moon.renderOrder=-99999;this.moon.visible=false;
    this.scene.add(this.moon);
  }
  updateMoon(camera){
    if(!this.moon)return;
    const p=projectMoon(camera,this.camera.aspect,this.moonState,Boolean(this.skyOccluder&&this.atmosphereEnabled));
    this.moon.visible=Boolean(p);
    if(p){
      const u=this.moon.material.uniforms;
      u.uCenter.value.set(...p.center);u.uSize.value.set(...p.size);
      u.uHorizon.value.set(...p.horizon);u.uSun.value.set(...p.sun);
    }
  }

  initializeSky(){
    const T=this.THREE;
    const material=new T.ShaderMaterial({
      uniforms:{...atmosphereUniforms(T),...distantUniforms(T)},
      vertexShader:`void main(){gl_Position=vec4(position.xy,1.0,1.0);}`,
      fragmentShader:SKY_FRAGMENT,depthTest:false,depthWrite:false,toneMapped:false
    });
    this.sky=new T.Mesh(new T.PlaneGeometry(2,2),material);
    this.sky.frustumCulled=false;this.sky.renderOrder=-100001;this.sky.visible=false;
    this.scene.add(this.sky);
  }
  updateSky(camera){
    if(!this.sky)return;
    const basis=this.atmosphereEnabled?skyCamera(camera,this.camera.aspect):null;
    const gl=this.renderer.getContext();
    const state=basis?{...basis,occlusion:skyOcclusionState(camera,this.skyOccluder),sun:this.lighting.directional.direction,physicalSky:this.physicalSky,physicalSkyTexture:this.physicalSkyTexture,lightTransfer:this.lightTransfer,transferTexture:this.transferTexture,viewport:[gl.drawingBufferWidth,gl.drawingBufferHeight]}:null;
    this.hdrSkyState=state;this.sky.visible=Boolean(state);this.syncDistantPoints(state);
    if(this.sun)syncDisc(this.sun.material.uniforms,state,this.discRadiance?.sun);
    if(this.moon)syncDisc(this.moon.material.uniforms,state,this.discRadiance?.moon);
    for(const mesh of [this.sky,this.sun,this.moon,...(this.skyGuide?.meshes??[])])if(mesh)syncAtmosphere(mesh.material.uniforms,state);
  }

  setSkyGuideTracks(tracks){
    if(!this.renderer)throw new Error("Renderer B: initialize before sky guides");
    this.releaseSkyGuide();
    const T=this.THREE;
    const meshes=tracks.map(track=>{
      const geometry=new T.BufferGeometry();
      geometry.setAttribute('position',new T.BufferAttribute(new Float32Array(3),3).setUsage(T.DynamicDrawUsage));
      geometry.setDrawRange(0,0);
      const material=new T.ShaderMaterial({
        uniforms:{...atmosphereUniforms(T),uGuideColor:{value:new T.Vector3(...track.color)}},
        vertexShader:`void main(){gl_Position=vec4(position.xy,1.0,1.0);}`,
        fragmentShader:SKY_GUIDE_FRAGMENT,
        depthTest:false,depthWrite:false,transparent:false,toneMapped:false
      });
      const mesh=new T.Mesh(geometry,material);
      // Opaque render queue: after sky but BEFORE sun/moon and all world meshes.
      // A transparent material would sort after buildings even with renderOrder set.
      mesh.frustumCulled=false;mesh.renderOrder=-100000.5;
      this.scene.add(mesh);
      return mesh;
    });
    this.skyGuide={project:createSkyGuideProjector(tracks),meshes};
  }
  releaseSkyGuide(){
    if(!this.skyGuide)return;
    for(const mesh of this.skyGuide.meshes){
      this.scene?.remove(mesh);
      mesh.geometry.dispose();mesh.material.dispose();
    }
    this.skyGuide=null;
  }
  updateSkyGuide(camera){
    const guide=this.skyGuide;if(!guide)return;
    const projected=guide.project(camera,this.canvas.clientWidth,this.canvas.clientHeight);
    if(!projected)return;
    for(let i=0;i<projected.length;i++){
      const mesh=guide.meshes[i],geo=mesh.geometry,vertices=projected[i].vertices;
      let attr=geo.getAttribute('position');
      if(attr.array.length<vertices.length){
        // Free the previous GPU attribute before growing its reused buffer.
        geo.dispose();
        attr=new this.THREE.BufferAttribute(new Float32Array(Math.max(vertices.length,attr.array.length*2)),3);
        attr.setUsage(this.THREE.DynamicDrawUsage);
        geo.setAttribute('position',attr);
      }
      attr.array.set(vertices);attr.needsUpdate=true;
      geo.setDrawRange(0,vertices.length/3);
    }
  }

  resize(width, height) {
    if(!this.renderer) return;
    const w=Math.max(1,Math.floor(width??this.canvas.clientWidth));
    const h=Math.max(1,Math.floor(height??this.canvas.clientHeight));
    this.renderer.setSize(w,h,false);
    this.camera.aspect=w/h;
    this.camera.updateProjectionMatrix();
    return w/h;
  }

  geometryFor(descriptor) {
    if(this.geometries.has(descriptor))return this.geometries.get(descriptor);
    const THREE=this.THREE;
    if(this.performanceSample)this.performanceSample.geometryBuilds++;
    const geometry=new THREE.BufferGeometry();
    geometry.setAttribute("position",new THREE.Float32BufferAttribute(descriptor.positions,3));
    geometry.setAttribute("normal",new THREE.Float32BufferAttribute(descriptor.normals,3));
    // Descriptor colors are display RGB. Keep 15% of the previous sRGB
    // brightening, then decode for Three.js's linear working space.
    // Only the existing GPU color attribute changes; the shared descriptor is untouched.
    if(descriptor.uvs)geometry.setAttribute("uv",new THREE.Float32BufferAttribute(descriptor.uvs,2));
    if(descriptor.colors){
    const color=new THREE.Float32BufferAttribute(descriptor.colors,3);
    const values=color.array;
    for(let i=0;i<values.length;i++){
      const v=values[i];
      const encoded=v<=.0031308?12.92*v:1.055*Math.pow(v,1/2.4)-.055;
      const mixed=this.hdrObserver?v:v+.15*(encoded-v);
      values[i]=mixed<=.04045?mixed/12.92:Math.pow((mixed+.055)/1.055,2.4);
    }
    geometry.setAttribute("color",color);
    }
    geometry.computeBoundingSphere();
    this.geometries.set(descriptor,geometry);
    return geometry;
  }

  makeGlowMesh(item){
    const T=this.THREE,g=item.surface.glow;
    const material=new T.ShaderMaterial({
      uniforms:{uHdrPrevious:{value:null},uHdrSize:{value:new T.Vector2()},uImage:{value:item.surface.texture},uGlowTint:{value:new T.Vector3(...g.tint)},uGlowStrength:{value:g.strength},...T.UniformsUtils.clone(T.UniformsLib.fog)},
      vertexShader:`varying vec2 vGlowUv;
        #include <fog_pars_vertex>
        void main(){vGlowUv=uv;vec4 mvPosition=modelViewMatrix*vec4(position,1.0);gl_Position=projectionMatrix*mvPosition;
        #include <fog_vertex>
        }`,
      fragmentShader:`uniform sampler2D uImage;uniform vec3 uGlowTint;uniform float uGlowStrength;varying vec2 vGlowUv;
        #include <fog_pars_fragment>
        ${GLOW_GLSL}
        ${this.hdrObserver?EMISSION_GLSL+'\n'+HDR_COMPOSITE_GLSL+'\nuniform sampler2D uHdrPrevious;uniform vec2 uHdrSize;':''}
        void main(){vec4 glow=surfaceGlow(texture2D(uImage,vGlowUv),uGlowTint,uGlowStrength);
        #ifdef USE_FOG
          #ifdef FOG_EXP2
            glow.a*=exp(-fogDensity*fogDensity*vFogDepth*vFogDepth);
          #else
            glow.a*=1.0-clamp((vFogDepth-fogNear)/max(.0001,fogFar-fogNear),0.0,1.0);
          #endif
        #endif
        gl_FragColor=${this.hdrObserver?'vec4(hdrComposite(texture2D(uHdrPrevious,gl_FragCoord.xy/uHdrSize).rgb,emissionSrgbToLinear(glow.rgb),glow.a,true),1.0)':'glow'};}`,
      side:T.FrontSide,transparent:true,depthWrite:false,depthTest:true,blending:this.hdrObserver?T.NoBlending:T.AdditiveBlending,toneMapped:false,fog:true
    });
    const mesh=new T.Mesh(this.geometryFor(item.geometry),material);mesh.frustumCulled=false;mesh.renderOrder=10000;
    mesh.userData.localGlow=true;this.scene.add(mesh);return mesh;
  }

  makeMesh(item) {
    if(item.surface?.glow)return this.makeGlowMesh(item);
    const material=this.litMaterial({
      vertexColors:!item.surface,side:item.geometry.side==='front'?this.THREE.FrontSide:this.THREE.DoubleSide,transparent:false,
      depthWrite:true
    });
    if(this.hdrObserver){material.blending=this.THREE.NoBlending;material.userData.hdrComposite={uHdrPrevious:{value:null},uHdrSize:{value:new this.THREE.Vector2()},uHdrComposite:{value:false}};material.forceSinglePass=true;}
    const background=item.surface?new this.THREE.Color(item.surface.color):null;
    if(background)material.userData.inlayBackground=background;
    const emission=item.surface?.emission;
    if(emission)material.userData.surfaceEmission={uEmissionStrength:{value:this.nightEmissionEnabled?emission.strength:0},uEmissionFull:{value:emission.full?1:0},uEmissionTint:{value:new this.THREE.Vector3(...emission.tint)},uEmissionMask:{value:emission.mask??null}};
    // One display grade for every world material, after lighting and before fog.
    // No additional light, geometry, texture or render pass.
    material.onBeforeCompile=shader=>{
      this.bodyLightUniforms??=lightOcclusionUniforms(this.THREE,this.lightOccluder);
      patchLambertLightOcclusion(shader,this.THREE.ShaderChunk.lights_lambert_pars_fragment,this.bodyLightUniforms,{glsl:LIGHT_TRANSFER_GLSL,uniforms:this.transferUniforms});
      patchLambertIndirect(shader,this.indirectUniforms);
      if(background){
        shader.uniforms.uInlayBackground={value:background};
        shader.fragmentShader="uniform vec3 uInlayBackground;\n"+shader.fragmentShader.replace("#include <map_fragment>","#include <map_fragment>\n#ifdef USE_MAP\n diffuseColor.rgb=mix(uInlayBackground,diffuseColor.rgb,diffuseColor.a);\n diffuseColor.a=1.0;\n#endif");
      }
      if(emission){
        Object.assign(shader.uniforms,material.userData.surfaceEmission);
        shader.fragmentShader=`uniform float uEmissionStrength,uEmissionFull; uniform vec3 uEmissionTint; uniform sampler2D uEmissionMask;\n${EMISSION_GLSL}\n`+shader.fragmentShader;
        shader.fragmentShader=shader.fragmentShader.replace('#include <opaque_fragment>',`#ifdef USE_MAP
          if(uEmissionStrength>0.0){
            float coverage=uEmissionFull>0.5?1.0:texture2D(uEmissionMask,vMapUv).r;
            outgoingLight=addSurfaceEmission(outgoingLight,diffuseColor.rgb,uEmissionTint,uEmissionStrength,coverage);
          }
          #endif
          #include <opaque_fragment>`);
      }
      if(this.hdrObserver){Object.assign(shader.uniforms,material.userData.hdrComposite);shader.fragmentShader='uniform sampler2D uHdrPrevious;uniform vec2 uHdrSize;uniform bool uHdrComposite;\n'+HDR_COMPOSITE_GLSL+'\n'+shader.fragmentShader;shader.fragmentShader=shader.fragmentShader.replace('#include <tonemapping_fragment>','if(uHdrComposite)gl_FragColor=vec4(hdrComposite(texture2D(uHdrPrevious,gl_FragCoord.xy/uHdrSize).rgb,gl_FragColor.rgb,gl_FragColor.a,false),1.0);else gl_FragColor.a=1.0;').replace('#include <colorspace_fragment>','').replace('#include <fog_fragment>','');return;}
      shader.fragmentShader=shader.fragmentShader.replace("#include <tonemapping_fragment>",`
        // Work in linear RGB; preserve black, keep bright highlights,
        // and gently deepen midtones without clipping saturated signs.
        float gradeY=dot(gl_FragColor.rgb,vec3(0.2126,0.7152,0.0722));
        float gradeGain=0.72+0.28*smoothstep(0.05,0.8,gradeY);
        vec3 graded=gl_FragColor.rgb*gradeGain;
        float gradedY=dot(graded,vec3(0.2126,0.7152,0.0722));
        graded=mix(vec3(gradedY),graded,1.06);
        float cool=1.0-smoothstep(0.08,0.55,gradeY);
        gl_FragColor.rgb=max(graded*mix(vec3(1.0),vec3(0.96,0.99,1.035),cool),vec3(0.0));
        #include <tonemapping_fragment>
      `);
    };
    material.customProgramCacheKey=()=> (this.hdrObserver?"hdr-":"legacy-")+(background?(emission?"world-grade-v2-emission":"world-grade-v2-inlay"):"world-grade-v2-vertex");
    const mesh=new this.THREE.Mesh(this.geometryFor(item.geometry),material);
    mesh.frustumCulled=false; // Mesh bounds can be offset after a dynamic pose update.
    this.scene.add(mesh);
    return mesh;
  }

  compositeHdrStars(){
    const p=this.distantPoints,state=this.hdrSkyState,r=this.renderer;if(!p||!state||!this.pointBasis)return;
    const g=p.geometry,pos=g.attributes.position.array,draws=[],range={...g.drawRange};
    for(let i=0;i<pos.length/3;i++){
      const bounds=distantHdrBounds(pos.subarray(i*3,i*3+3),this.pointBasis,state,...state.viewport);
      if(bounds!==false)draws.push({bounds,index:i});
    }
    const u=p.material.uniforms;p.visible=true;
    try{this.hdrRuntime.composite(draws,(group,texture)=>{
      u.uHdrPrevious.value=texture;
      // Groups are ordered and contiguous except provably behind-camera points.
      g.setDrawRange(group[0].index,group.at(-1).index-group[0].index+1);
      r.render(this.scene,this.camera);
    });}finally{g.setDrawRange(range.start,range.count);p.visible=false;u.uHdrPrevious.value=null;}
  }
  compositeHdrMeshes(meshes){
    const r=this.renderer,T=this.THREE,gl=r.getContext();
    const ordered=meshes.slice().sort((a,b)=>a.renderOrder-b.renderOrder||b.position.distanceToSquared(this.camera.position)-a.position.distanceToSquared(this.camera.position)||a.id-b.id);
    // Preserve the old Three.js two-sided transparent order: back then front.
    // Each triangle is isolated until safe projected mesh bounds are available.
    for(const mesh of ordered){
      const g=mesh.geometry,m=mesh.material,range={...g.drawRange},side=m.side;
      const u=mesh.userData.localGlow?m.uniforms:m.userData.hdrComposite;
      const sides=side===T.DoubleSide?[T.BackSide,T.FrontSide]:[side];
      try{mesh.visible=true;u.uHdrSize.value.set(gl.drawingBufferWidth,gl.drawingBufferHeight);if(u.uHdrComposite)u.uHdrComposite.value=true;
        for(const nextSide of sides){
          m.side=nextSide;m.needsUpdate=true;const draws=[];
          for(let first=0;first<g.attributes.position.count;first+=3)draws.push({bounds:null,first});
          this.hdrRuntime.composite(draws,(group,texture)=>{u.uHdrPrevious.value=texture;g.setDrawRange(group[0].first,3);r.render(this.scene,this.camera);});
        }
      }finally{mesh.visible=false;g.setDrawRange(range.start,range.count);m.side=side;m.needsUpdate=true;u.uHdrPrevious.value=null;if(u.uHdrComposite)u.uHdrComposite.value=false;}
    }
  }

  renderVolumes(objects){
    const T=this.THREE,r=this.renderer,gl=r.getContext(),camera=this.camera;
    const background=[this.sky,this.distantPoints,...(this.skyGuide?.meshes??[]),this.sun,this.moon].filter(Boolean);
    const skyVisibility=background.map(m=>m.visible);
    const opaque=[],transparent=[];
    for(const mesh of this.meshes.values())if(mesh.visible){
      (mesh.material.transparent?transparent:opaque).push(mesh);
    }
    const lights=[this.sceneLights.directional,this.sceneLights.reflected];
    const intensities=lights.map(l=>l.intensity);
    const sources=[this.lighting.directional,this.lighting.reflected];
    let bits=0;
    const sample=this.performanceSample;
    let mark=sample?performance.now():0;
    const count=phase=>{if(sample){sample[phase]+=r.info.render.calls;sample.drawVertices+=r.info.render.triangles*3;}};
    try{
      for(const mesh of transparent)mesh.visible=false;
      r.clear(true,true,true);
      if(this.hdrObserver){
        for(const mesh of opaque)mesh.visible=false;
        for(const mesh of background)mesh.visible=mesh===this.sky&&skyVisibility[background.indexOf(mesh)];
        r.render(this.scene,camera);count('normalDraws');
        if(this.sky)this.sky.visible=false;
        if(this.distantPoints&&skyVisibility[background.indexOf(this.distantPoints)])this.compositeHdrStars();
        for(const mesh of [this.sun,this.moon])if(mesh)mesh.visible=skyVisibility[background.indexOf(mesh)];
        for(const mesh of opaque)mesh.visible=true;
      }
      r.render(this.scene,camera);count('normalDraws');
      if(sample){sample.normalMs=performance.now()-mark;mark=performance.now();}
      const matrix=new T.Matrix4().multiplyMatrices(camera.projectionMatrix,camera.matrixWorldInverse).elements;
      r.resetState();this.hdrRuntime?.rebind();
      for(let k=0;k<2;k++)if(!this.performanceDisableShadows&&sources[k]?.intensity&&(this.lightOccluder||sources[k].direction?.[1]>0)){
        this.shadowVolumes.markVolumes(objects,matrix,sources[k],k,sample);bits|=64<<k;
      }
      r.resetState();this.hdrRuntime?.rebind();
      if(sample){sample.shadowMs=performance.now()-mark;mark=performance.now();}
      for(const mesh of background)mesh.visible=false;
      if(bits&&!this.performanceSkipRelight){
        for(const mesh of opaque){
          const m=mesh.material;m.depthFunc=T.EqualDepth;m.depthWrite=false;
          m.stencilWrite=true;m.stencilWriteMask=0;m.stencilFunc=T.EqualStencilFunc;
          m.stencilFuncMask=192;m.stencilFail=m.stencilZFail=m.stencilZPass=T.KeepStencilOp;
        }
        for(const mask of [64,128,192]){
          if((mask&bits)!==mask)continue;
          for(let k=0;k<2;k++)lights[k].intensity=mask&(64<<k)?0:intensities[k];
          for(const mesh of opaque)mesh.material.stencilRef=mask;
          r.render(this.scene,camera);count('relightDraws');
        }
      }
      if(sample){sample.relightMs=performance.now()-mark;mark=performance.now();}
      for(const mesh of opaque)mesh.visible=false;
      for(const mesh of transparent)mesh.visible=true;
      for(let k=0;k<2;k++)lights[k].intensity=intensities[k];
      if(this.hdrObserver){for(const mesh of transparent)mesh.visible=false;this.compositeHdrMeshes(transparent);}else r.render(this.scene,camera);count('alphaDraws');
      if(sample)sample.alphaMs=performance.now()-mark;
    }finally{
      for(const mesh of opaque){mesh.visible=true;const m=mesh.material;m.depthFunc=T.LessEqualDepth;m.depthWrite=true;m.stencilWrite=false;m.stencilWriteMask=255;}
      for(const mesh of transparent)mesh.visible=true;
      background.forEach((m,i)=>m.visible=skyVisibility[i]);
      for(let k=0;k<2;k++)lights[k].intensity=intensities[k];
      r.resetState();
    }
  }

  render(snapshot,surfaces=[]) {
    if(!this.renderer)throw new Error("Renderer B not initialized");
    if(!Number.isSafeInteger(snapshot?.frameId) ||
       !Array.isArray(snapshot?.camera?.eye) ||
       !Array.isArray(snapshot?.camera?.target) ||
       !Array.isArray(snapshot?.objects))throw new TypeError("Renderer B expects MeshRenderSnapshot");
    const sample=this.performanceSample,started=sample?performance.now():0;
    if(sample){sample.backend='B';sample.bufferUploads=null;sample.backgroundDraws=null;}
    const {eye,target,near,far,fovDegrees}=snapshot.camera;
    this.resize();
    this.camera.position.set(...eye);
    if(snapshot.camera.up){const basis=cameraBasis(snapshot.camera);this.camera.up.set(...(basis?.up??snapshot.camera.up));}else this.camera.up.set(0,1,0);
    this.camera.lookAt(...target);
    this.camera.near=near;this.camera.far=far;this.camera.fov=fovDegrees;
    this.camera.updateProjectionMatrix();
    // Match A's infinite projection so z-fail volume end caps remain valid.
    this.camera.projectionMatrix.elements[10]=-1;
    this.camera.projectionMatrix.elements[14]=-2*near;
    this.camera.projectionMatrixInverse.copy(this.camera.projectionMatrix).invert();
    this.updateSky(snapshot.camera);
    if(this.hdrObserver){for(const m of this.skyGuide?.meshes??[])m.visible=false;}else{for(const m of this.skyGuide?.meshes??[])m.visible=true;this.updateSkyGuide(snapshot.camera);}
    this.updateSun(snapshot.camera);
    this.updateMoon(snapshot.camera);
    const objects=frameObjects(snapshot,surfaces);
    if(sample){sample.objects=objects.length;sample.surfaceMeshes=surfaces.length;}
    const active=new Set();
    for(const item of objects){
      if(item.shape!=="mesh")throw new TypeError("Renderer B supports mesh profile only");
      active.add(item.id);
      let mesh=this.meshes.get(item.id);
      if(mesh && (mesh.userData.geometryDescriptor!==item.geometry||Boolean(mesh.material.userData.surfaceEmission)!==Boolean(item.surface?.emission))) {
        this.scene.remove(mesh);mesh.material.dispose();this.meshes.delete(item.id);mesh=null;
      }
      if(!mesh){
        mesh=this.makeMesh(item);
        mesh.userData.geometryDescriptor=item.geometry;
        this.meshes.set(item.id,mesh);
      }
      mesh.position.set(...item.position);
      if(item.rotation){const m=item.rotation;const matrix=this.poseMatrix??(this.poseMatrix=new this.THREE.Matrix4());matrix.set(m[0],m[3],m[6],0,m[1],m[4],m[7],0,m[2],m[5],m[8],0,0,0,0,1);mesh.quaternion.setFromRotationMatrix(matrix);}else mesh.rotation.set(0,item.yaw||0,0);
      if(item.surface?.glow){
        const g=item.surface.glow,u=mesh.material.uniforms;u.uImage.value=item.surface.texture;u.uGlowTint.value.set(...g.tint);u.uGlowStrength.value=g.strength;
        mesh.visible=this.nightEmissionEnabled&&item.visible;continue;
      }
      if(item.surface){const m=mesh.material,texture=item.surface.texture||null;
        if(m.map!==texture){m.map=texture;m.needsUpdate=true;}
        m.color.setHex(texture?0xffffff:item.surface.color);
        m.userData.inlayBackground.setHex(item.surface.color);
        const e=item.surface.emission,u=m.userData.surfaceEmission;
        if(e&&u){u.uEmissionStrength.value=this.nightEmissionEnabled?e.strength:0;u.uEmissionFull.value=e.full?1:0;u.uEmissionTint.value.set(...e.tint);u.uEmissionMask.value=e.mask??null;}
      }
      const alpha=item.opacity;
      mesh.visible=item.visible && alpha>.005;
      mesh.material.transparent=alpha<.999;
      mesh.material.opacity=alpha;
      mesh.material.depthWrite=alpha>=.999;
      if(mesh.userData.lastTransparent!==mesh.material.transparent)mesh.material.needsUpdate=true;
      mesh.userData.lastTransparent=mesh.material.transparent;
    }
    for(const [id,mesh] of this.meshes)if(!active.has(id)){
      this.scene.remove(mesh);mesh.material.dispose();this.meshes.delete(id);
    }
    if(sample)sample.meshUpdateMs=performance.now()-started;
    if(!this.hdrObserver)this.renderVolumes(objects);
    else{
      this.validateHdrFrame();const r=this.renderer,gl=r.getContext(),previous=r.getRenderTarget(),fog=this.scene.fog,clear=r.getClearColor(new this.THREE.Color()).clone(),alpha=r.getClearAlpha();
      if(!this.hdrRuntime)this.hdrRuntime=createMeshHdrB(this.THREE,r,this.hdrObserver);
      try{this.scene.fog=null;r.setClearColor(0,1);this.hdrRuntime.begin(gl.drawingBufferWidth,gl.drawingBufferHeight);this.renderVolumes(objects);this.hdrStatus=this.hdrRuntime.finish(performance.now());}
      finally{r.setRenderTarget(previous);r.setClearColor(clear,alpha);this.scene.fog=fog;}
    }
    this.lastFrameId=snapshot.frameId;
  }

  // A descriptor still attached to any scene mesh cannot be released.
  // The caller can retry after a render has reconciled its replacement.
  releaseGeometry(descriptor) {
    const geometry=this.geometries.get(descriptor);
    if(!geometry)return false;
    for(const mesh of this.meshes.values()){
      if(mesh.geometry===geometry||mesh.userData.geometryDescriptor===descriptor)return false;
    }
    geometry.dispose();
    this.shadowVolumes?.releaseGeometry(descriptor);
    this.geometries.delete(descriptor);
    return true;
  }

  dispose() {
    for(const mesh of this.meshes.values()){
      this.scene?.remove(mesh);mesh.material.dispose();
    }
    this.meshes.clear();
    for(const geometry of this.geometries.values())geometry.dispose();
    this.geometries.clear();
    this.shadowVolumes?.dispose();this.shadowVolumes=null;
    this.distantTexture?.dispose();this.distantTexture=null;this.distantField=null;
    this.releaseDistantPoints();
    this.physicalSkyTexture?.dispose();this.physicalSkyTexture=null;
    this.transferTexture?.dispose();this.transferTexture=null;this.transferUniforms=null;this.indirectUniforms=null;
    this.hdrRuntime?.dispose();this.hdrRuntime=null;this.hdrStatus=null;
    this.renderer?.dispose();
    if(this.sun){this.scene?.remove(this.sun);this.sun.geometry.dispose();this.sun.material.dispose();this.sun=null;}
    if(this.moon){this.scene?.remove(this.moon);this.moon.geometry.dispose();this.moon.material.dispose();this.moon=null;}
    if(this.sky){this.scene?.remove(this.sky);this.sky.geometry.dispose();this.sky.material.dispose();this.sky=null;}
    this.releaseSkyGuide();
    this.sceneLights=null;
    this.scene=null;this.renderer=null;this.camera=null;
    this.canvas=null;this.THREE=null;this.lastFrameId=-1;
  }
}
