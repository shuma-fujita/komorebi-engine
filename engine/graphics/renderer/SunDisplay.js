import {DISC_RADIANCE_GLSL} from './DiscRadiance.js';
import {cameraBasis} from "./RenderPose.js";
import {ATMOSPHERE_GLSL} from './Atmosphere.js';
// A directional sun is projected at infinity, independent of camera translation.
// The disc is deliberately enlarged for readability.
export const DEFAULT_SUN_RADIUS_DEG=.85;
export const REAL_SUN_RADIUS_DEG=.266;
export function sunRadiusDegrees(value){if(!Number.isFinite(value)||value<=0||value>5)throw new RangeError('Invalid solar disc radius');return value;}
const radius=Math.tan(DEFAULT_SUN_RADIUS_DEG*Math.PI/180);
// The visible disc extends to the outer edge of the core, not its halo.
// Geometric upper-limb visibility is independent of camera and occlusion.
const CORE_EDGE=1.02;
export const SUN_DISC_ANGULAR_RADIUS=Math.atan(radius*CORE_EDGE);
export function sunDiscBelowHorizon(direction){
 return Math.asin(Math.max(-1,Math.min(1,direction[1])))+SUN_DISC_ANGULAR_RADIUS<=0;
}
// Shared visual style for both rendering backends.
export const SUN_HALO=4.2;
export function sunHaloRadius(value){if(!Number.isFinite(value)||value<1||value>8)throw new RangeError('Invalid solar halo radius');return value;}
export function sunHaloProfile(r,halo,gain,scale){const smooth=(a,b,x)=>{const t=Math.max(0,Math.min(1,(x-a)/(b-a)));return t*t*(3-2*t);};return {core:1-smooth(.86/halo,CORE_EDGE/halo,r),glow:Math.min(.95,Math.min(.72,.48*(1-smooth(.65/halo,2/halo,r))+.38*(1-smooth(0,1,r)))*gain*scale)};}

const dot=(a,b)=>a[0]*b[0]+a[1]*b[1]+a[2]*b[2];
const cross=(a,b)=>[a[1]*b[2]-a[2]*b[1],a[2]*b[0]-a[0]*b[2],a[0]*b[1]-a[1]*b[0]];
const unit=a=>{const m=Math.hypot(...a);return m>1e-9?a.map(v=>v/m):null;};
export function projectSun(camera,aspect,light,halo=1,occlusion=false,radiusDeg=DEFAULT_SUN_RADIUS_DEG){
 const discRadius=Math.tan(sunRadiusDegrees(radiusDeg)*Math.PI/180);
 if(!occlusion&&Math.asin(Math.max(-1,Math.min(1,light.direction[1])))+Math.atan(discRadius*CORE_EDGE)<=0)return null;
 return projectCelestial(camera,aspect,light.direction,discRadius,halo,CORE_EDGE,occlusion);
}
export function projectCelestial(camera,aspect,direction,radius,halo=1,coreEdge=1,occlusion=false){
 if(!(aspect>0))return null;
 const forward=unit(camera.target.map((v,i)=>v-camera.eye[i]));
 if(!forward)return null;
 const {right,up}=cameraBasis(camera);
 const depth=dot(direction,forward);
 if(depth<=1e-6)return null;
 const f=1/Math.tan(camera.fovDegrees*Math.PI/360);
 const center=[dot(direction,right)*f/(depth*aspect),dot(direction,up)*f/depth];
 const size=[radius*f*halo/(depth*aspect),radius*f*halo/depth];
 if(Math.abs(center[0])>1+size[0]||Math.abs(center[1])>1+size[1])return null;
 // World-space ray elevation across the projected quad (not screen Y).
 const horizon=[radius*halo*right[1],radius*halo*up[1],direction[1]];
 const span=Math.hypot(horizon[0],horizon[1])/halo;
 if(!occlusion&&horizon[2]+span*coreEdge<=0)return null;
 const visible=occlusion?1:span>0?Math.max(0,Math.min(1,(horizon[2]+span*coreEdge)/(2*span*coreEdge))):1;
 return {center,size,horizon,visible};
}
const HORIZON_GLSL=`
 uniform vec3 uHorizon;
 uniform float uVisible;
 bool belowHorizon(){return dot(uHorizon.xy,vCorner)+uHorizon.z<0.0;}
`;
export function skyRgb(hex="#c0d6c5"){
 const n=parseInt(hex.slice(1),16);
 return [(n>>16&255)/255,(n>>8&255)/255,(n&255)/255];
}

// Common artistic sun profile (originally used by Three.js).
export const SUN_FRAGMENT=`
 precision mediump float;
 varying vec2 vCorner;
 uniform float uHalo;
 uniform float uHaloGain;
 uniform vec3 uSky;
 uniform vec3 uSolarColor,uSolarHaloColor;
 uniform float uSolarHaloScale;
 ${ATMOSPHERE_GLSL}
 ${HORIZON_GLSL}
 ${DISC_RADIANCE_GLSL}
 void main(){
  if(uOcclusionEnabled>0.5?celestialOccluded():belowHorizon())discard;
  float r=length(vCorner);
  if(r>1.0)discard;
  float core=1.0-smoothstep(.86/uHalo,${CORE_EDGE}/uHalo,r);
  if(uPhysicalSkyEnabled>0.5&&uDiscPhysical>0.5){
   if(core<=0.0)discard;
   gl_FragColor=vec4(physicalDiscRgb(core,1.0),1.0);return;
  }
  float inner=1.0-smoothstep(0.65/uHalo,2.0/uHalo,r);
  float outer=1.0-smoothstep(0.0,1.0,r);
  float glow=min(0.95,min(0.72,0.48*inner+0.38*outer)*uHaloGain*uSolarHaloScale);
  if(core<=0.0&&glow<=0.0)discard;
  vec3 warm=mix(atmosphereSky(uSky),uSolarHaloColor,glow*uVisible);
  gl_FragColor=vec4(mix(warm,uSolarColor,core),1.0);
 }`;
