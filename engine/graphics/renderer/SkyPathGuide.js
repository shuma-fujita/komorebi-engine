import {cameraBasis} from "./RenderPose.js";
import {ATMOSPHERE_GLSL} from "./Atmosphere.js";

// Sky-path quads are composited onto the atmosphere BEFORE solid scene meshes.
// Opaque pre-blending avoids Three.js sorting transparent guides after buildings.
export const SKY_GUIDE_FRAGMENT=`
precision mediump float;
${ATMOSPHERE_GLSL}
uniform vec3 uGuideColor;
void main(){
 vec3 sky=atmosphereSky(vec3(0.75,0.84,0.77));
 gl_FragColor=vec4(mix(sky,uGuideColor,0.48),1.0);
}
`;
const dot=(a,b)=>a[0]*b[0]+a[1]*b[1]+a[2]*b[2];
const cross=(a,b)=>[a[1]*b[2]-a[2]*b[1],a[2]*b[0]-a[0]*b[2],a[0]*b[1]-a[1]*b[0]];
const unit=a=>{const n=Math.hypot(...a);return n>1e-9?a.map(v=>v/n):null;};
const DASH=4,PERIOD=9,WIDTH=1.3; // CSS pixels, as in the former SVG.
// Liang-Barsky: do not generate far-offscreen dashes near the view horizon.
function clip(x,y,xx,yy,w,h){
 const dx=xx-x,dy=yy-y;let lo=0,hi=1;
 for(const [p,q] of [[-dx,x],[dx,w-x],[-dy,y],[dy,h-y]]){
  if(Math.abs(p)<1e-9){if(q<0)return null;continue;}
  const t=q/p;
  if(p<0)lo=Math.max(lo,t);else hi=Math.min(hi,t);
  if(lo>hi)return null;
 }
 return [lo,hi];
}
function addQuad(out,x,y,xx,yy,w,h){
 const d=Math.hypot(xx-x,yy-y);if(d<1e-6)return;
 const nx=-(yy-y)*WIDTH/(2*d),ny=(xx-x)*WIDTH/(2*d);
 const pos=(x,y)=>[x/w*2-1,1-y/h*2,0];
 const a=pos(x+nx,y+ny),b=pos(x-nx,y-ny);
 const c=pos(xx+nx,yy+ny),e=pos(xx-nx,yy-ny);
 out.push(...a,...b,...c,...b,...e,...c);
}
function vertices(track,forward,right,up,f,w,h){
 const out=[];
 for(const arc of track.arcs){
  let previous=null,phase=0;
  for(const direction of arc){
   const z=dot(direction,forward);
   if(z<=.08){previous=null;phase=0;continue;}
   const current=[w/2+f*dot(direction,right)/z,h/2-f*dot(direction,up)/z];
   if(previous){
    const dx=current[0]-previous[0],dy=current[1]-previous[1],len=Math.hypot(dx,dy);
    if(len>1e-6){
     const bounds=clip(previous[0],previous[1],current[0],current[1],w,h);
     if(bounds){
      const low=len*bounds[0],high=len*bounds[1];
      const first=Math.floor((phase+low)/PERIOD),last=Math.floor((phase+high)/PERIOD);
      for(let k=first;k<=last;k++){
       const a=Math.max(low,k*PERIOD-phase);
       const b=Math.min(high,k*PERIOD+DASH-phase);
       if(b>a)addQuad(out,
        previous[0]+dx*a/len,previous[1]+dy*a/len,
        previous[0]+dx*b/len,previous[1]+dy*b/len,w,h);
      }
     }
     phase=(phase+len)%PERIOD;
    }
   }
   previous=current;
  }
 }
 return new Float32Array(out);
}
// Returns null if only the camera's position moved: sky is infinitely distant.
export function createSkyGuideProjector(tracks){
 if(!Array.isArray(tracks)||tracks.some(t=>!Array.isArray(t?.arcs)||!Array.isArray(t.color)||t.color.length!==3))
  throw new TypeError("Invalid celestial sky paths");
 let cachedKey="";
 return (camera,w,h)=>{
  if(!(w>0&&h>0))return null;
  const forward=unit(camera.target.map((v,i)=>v-camera.eye[i]));
  if(!forward)return tracks.map(t=>({color:t.color,vertices:new Float32Array(0)}));
  const key=[w,h,camera.fovDegrees,...forward,...(camera.up??[0,1,0])].map(v=>Math.round(v*1e5)/1e5).join(",");
  if(key===cachedKey)return null;
  cachedKey=key;
  const {right,up}=cameraBasis(camera);
  const f=h/(2*Math.tan(camera.fovDegrees*Math.PI/360));
  return tracks.map(t=>({color:t.color,vertices:vertices(t,forward,right,up,f,w,h)}));
 };
}
