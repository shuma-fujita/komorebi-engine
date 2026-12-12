import {DISC_RADIANCE_GLSL} from './DiscRadiance.js';
import {cameraBasis} from "./RenderPose.js";
import {ATMOSPHERE_GLSL} from './Atmosphere.js';
// Analytic sphere at sky distance: two triangles, no texture or extra scene pass.
// Its visible hemisphere normals are reconstructed per pixel. The only
// illumination is incoming sunlight; there is no emissive term or clock logic.
import {projectCelestial} from './SunDisplay.js';
const dot=(a,b)=>a.reduce((sum,v,i)=>sum+v*b[i],0);
const cross=(a,b)=>[a[1]*b[2]-a[2]*b[1],a[2]*b[0]-a[0]*b[2],a[0]*b[1]-a[1]*b[0]];
function unit(a){
 const n=Math.hypot(...a);
 if(!Number.isFinite(n)||n===0)throw new TypeError('Invalid celestial direction');
 return a.map(v=>v/n);
}
export function createMoon(input){
 if(input===null)return null;
 if(!input||!Array.isArray(input.direction)||input.direction.length!==3||
    !Array.isArray(input.toSun)||input.toSun.length!==3||
    !Number.isFinite(input.angularRadius)||input.angularRadius<=0||input.angularRadius>=Math.PI/4)
  throw new TypeError('Invalid moon');
 return Object.freeze({direction:Object.freeze(unit(input.direction)),toSun:Object.freeze(unit(input.toSun)),angularRadius:input.angularRadius});
}
export function projectMoon(camera,aspect,moon,occlusion=false){
 if(!moon)return null;
 const p=projectCelestial(camera,aspect,moon.direction,Math.tan(moon.angularRadius),1,1,occlusion);
 if(!p)return null;
 const cameraRight=cameraBasis(camera).right;
 // The displayed sphere normal faces the observer at the disc center.
 const towardViewer=moon.direction.map(v=>-v);
 const rawTangent=cross(moon.direction,cross(cameraRight,moon.direction));
 const right=Math.hypot(...rawTangent)>1e-9?unit(rawTangent):cameraRight;
 const up=unit(cross(right,moon.direction));
 return {...p,sun:[dot(moon.toSun,right),dot(moon.toSun,up),dot(moon.toSun,towardViewer)]};
}
export const MOON_FRAGMENT=`
 precision mediump float;
 varying vec2 vCorner;
 uniform vec3 uHorizon,uSun,uSky;
 ${ATMOSPHERE_GLSL}
 ${DISC_RADIANCE_GLSL}
 void main(){
  if(uOcclusionEnabled>0.5?celestialOccluded():dot(uHorizon.xy,vCorner)+uHorizon.z<0.0)discard;
  float r2=dot(vCorner,vCorner);
  if(r2>1.0)discard;
  vec3 normal=vec3(vCorner,sqrt(max(0.0,1.0-r2)));
  float reflected=max(0.0,dot(normal,uSun));
  if(uPhysicalSkyEnabled>0.5&&uDiscPhysical>0.5){gl_FragColor=vec4(physicalDiscRgb(1.0,reflected),1.0);return;}
  // Approximate diffuse reflectance in display space; no self-emission.
  // Unlit portions blend into the existing sky until atmospheric rendering exists.
  float light=sqrt(reflected);
  gl_FragColor=vec4(mix(atmosphereSky(uSky),vec3(.91,.92,.90),light),1.0);
 }`;
