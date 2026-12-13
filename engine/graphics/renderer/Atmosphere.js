import {SKY_FUSION_GLSL} from './SkyFusion.js';
import {PHYSICAL_SKY_GLSL,physicalSkyKeys,physicalSkyUniforms,bindPhysicalSky,syncPhysicalSky} from './PhysicalSky.js';
import {SKY_OCCLUSION_GLSL,occlusionKeys,occlusionUniforms,syncOcclusion,bindOcclusion} from './SkyOcclusion.js';
import {cameraBasis} from "./RenderPose.js";
import {DISTANT_SOURCE_GLSL} from './DistantSources.js';
import {ATMOSPHERE_MODEL_GLSL} from './AtmosphereModel.js';
// Lightweight analytic single-scattering approximation in display RGB.
// No clock, world geometry, textures, ray marching or per-pixel loops.
// Sun direction remains meaningful even when ground-level direct light is zero.
const cross=(a,b)=>[a[1]*b[2]-a[2]*b[1],a[2]*b[0]-a[0]*b[2],a[0]*b[1]-a[1]*b[0]];
const unit=a=>{const n=Math.hypot(...a);return n>1e-9?a.map(v=>v/n):null;};
export function skyCamera(camera,aspect){
 const forward=unit(camera.target.map((v,i)=>v-camera.eye[i]));
 if(!forward||!(aspect>0))return null;
 const {right,up}=cameraBasis(camera);
 const t=Math.tan(camera.fovDegrees*Math.PI/360);
 return {forward,right:right.map(v=>v*t*aspect),up:up.map(v=>v*t)};
}
export const ATMOSPHERE_GLSL=`
 ${ATMOSPHERE_MODEL_GLSL}
 ${SKY_OCCLUSION_GLSL}
 ${PHYSICAL_SKY_GLSL}
 ${SKY_FUSION_GLSL}
 highp vec3 atmosphereRadiance(vec3 view,vec3 sun){return atmosphereFusionRadiance(view,sun);}
 uniform vec3 uAtmosphereSun;
 uniform vec3 uSkyForward,uSkyRight,uSkyUp;
 uniform vec2 uSkyViewport;
 uniform float uAtmosphereEnabled;
 bool celestialOccluded(){
  vec2 screen=gl_FragCoord.xy/uSkyViewport*2.0-1.0;
  return skyOccluded(normalize(uSkyForward+screen.x*uSkyRight+screen.y*uSkyUp));
 }
 vec3 atmosphereSky(vec3 fallback){
  if(uAtmosphereEnabled<0.5)return fallback;
  vec2 screen=gl_FragCoord.xy/uSkyViewport*2.0-1.0;
  vec3 view=normalize(uSkyForward+screen.x*uSkyRight+screen.y*uSkyUp);
  highp vec3 L=atmosphereRadiance(view,uAtmosphereSun);
  return uHumanSkyEnabled>0.5?humanSkyDisplay(L):skyDisplayRgb(L);
 }
`;
export const SKY_FRAGMENT=`
 precision mediump float;
 ${ATMOSPHERE_GLSL}
 ${DISTANT_SOURCE_GLSL}
 void main(){
  vec2 screen=gl_FragCoord.xy/uSkyViewport*2.0-1.0;
  vec3 view=normalize(uSkyForward+screen.x*uSkyRight+screen.y*uSkyUp);
  highp vec3 radiance=atmosphereRadiance(view,uAtmosphereSun);
  highp vec3 combined=radiance+distantRadiance(view,radiance);
  gl_FragColor=vec4(uHumanSkyEnabled>0.5?humanSkyDisplay(combined):skyDisplayRgb(combined),1.0);
 }
`;
export function atmosphereLocations(gl,program){
 return Object.fromEntries(['uAtmosphereSun','uSkyForward','uSkyRight','uSkyUp','uSkyViewport','uAtmosphereEnabled','uEnableLegacySkyPale',...occlusionKeys,...physicalSkyKeys].map(k=>[k,gl.getUniformLocation(program,k)]));
}
export function bindAtmosphere(gl,u,state){
 bindOcclusion(gl,u,state?.occlusion);
 bindPhysicalSky(gl,u,state);
 gl.uniform1f(u.uAtmosphereEnabled,state?1:0);
 gl.uniform1f(u.uEnableLegacySkyPale,state?.disableSkyPale===false?1:0);
 if(!state)return;
 gl.uniform3fv(u.uAtmosphereSun,state.sun);
 gl.uniform3fv(u.uSkyForward,state.forward);
 gl.uniform3fv(u.uSkyRight,state.right);
 gl.uniform3fv(u.uSkyUp,state.up);
 gl.uniform2fv(u.uSkyViewport,state.viewport);
}
export function atmosphereUniforms(T){
 return {...occlusionUniforms(T),...physicalSkyUniforms(T),uAtmosphereSun:{value:new T.Vector3()},uSkyForward:{value:new T.Vector3()},
 uSkyRight:{value:new T.Vector3()},uSkyUp:{value:new T.Vector3()},
 uSkyViewport:{value:new T.Vector2(1,1)},uAtmosphereEnabled:{value:0},uEnableLegacySkyPale:{value:0}};
}
export function syncAtmosphere(u,state){
 syncOcclusion(u,state?.occlusion);
 syncPhysicalSky(u,state);
 u.uAtmosphereEnabled.value=state?1:0;
 u.uEnableLegacySkyPale.value=state?.disableSkyPale===false?1:0;
 if(!state)return;
 u.uAtmosphereSun.value.set(...state.sun);
 u.uSkyForward.value.set(...state.forward);
 u.uSkyRight.value.set(...state.right);
 u.uSkyUp.value.set(...state.up);
 u.uSkyViewport.value.set(...state.viewport);
}
