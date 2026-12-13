// Precomputed solar-only reference, no runtime spectral integration.
// Sea-level prototype; height is not yet represented.
import {skyRadiance,skyDisplayRgb} from './AtmosphereModel.js';
export const SKY_FUSION_ANGLES=Object.freeze([-90,-40,-30,-24,-20,-18,-16,-15.5,-15,-14.5,-14,-13.5,-13,-12.5,-12,-11.75,-11.5,-11.25,-11,-10.75,-10.5,-10.25,-10,-9.75,-9.5,-9.25,-9,-8.75,-8.5,-8.25,-8,-7.75,-7.5,-7.25,-7,-6.875,-6.75,-6.625,-6.5,-6.375,-6.25,-6.125,-6,-5.875,-5.75,-5.625,-5.5,-5.375,-5.25,-5.125,-5,-4.875,-4.75,-4.625,-4.5,-4.375,-4.25,-4.125,-4,-3.875,-3.75,-3.625,-3.5,-3.375,-3.25,-3.125,-3,-2.875,-2.75,-2.625,-2.5,-2.375,-2.25,-2.125,-2,-1.875,-1.75,-1.625,-1.5,-1.375,-1.25,-1.125,-1,-0.875,-0.75,-0.625,-0.5,-0.375,-0.25,-0.125,0,0.125,0.25,0.375,0.5,0.625,0.75,0.875,1,1.25,1.5,1.75,2,2.25,2.5,2.75,3,3.25,3.5,3.75,4,5,6,8,10,12,15]);
export const SKY_FUSION_BYTES=787644;
const rad=Math.PI/180,clamp=(x,a,b)=>Math.max(a,Math.min(b,x)),mix=(a,b,t)=>a+(b-a)*t;
const smooth=(a,b,x)=>{const t=clamp((x-a)/(b-a),0,1);return t*t*(3-2*t);};
const Y=v=>.2126*v[0]+.7152*v[1]+.0722*v[2];
export function decodeSkyFusionData(buffer){
 if(!(buffer instanceof ArrayBuffer)||buffer.byteLength!==SKY_FUSION_BYTES)throw Error('Invalid sky fusion data length');
 const dv=new DataView(buffer),data=new Float32Array(buffer.byteLength/4);
 for(let i=0;i<data.length;i++){data[i]=dv.getFloat32(i*4,true);if(!Number.isFinite(data[i]))throw Error('Nonfinite sky fusion data');}
 return data;
}
export async function loadSkyFusionData(fetcher=fetch){
 const r=await fetcher(new URL('./sky-fusion-data/sea-level.bin',import.meta.url));
 if(!r.ok)throw Error('Sky fusion HTTP '+r.status);
 return decodeSkyFusionData(await r.arrayBuffer());
}
export function sampleSkyFusionReference(data,solar,view,azimuth){
 const g=SKY_FUSION_ANGLES,s=clamp(solar,-90,15),hi=Math.max(1,g.findIndex(x=>x>=s)),lo=hi-1,t=(s-g[lo])/(g[hi]-g[lo]);
 const u=clamp(Math.abs(azimuth),0,180)/180*32,v=(Math.sin(clamp(view,0,90)*rad)+1)*15.5-15;
 const i=Math.min(31,Math.floor(u)),j=Math.min(15,Math.floor(v)),a=u-i,b=v-j;
 const at=(k,x,y,c)=>data[((k*17+y)*33+x)*3+c];
 return [0,1,2].map(c=>{const q=(x,y)=>mix(at(lo,x,y,c),at(hi,x,y,c),t);return Math.max(0,mix(mix(q(i,j),q(i+1,j),a),mix(q(i,j+1),q(i+1,j+1),a),b)*.003);});
}
export function fusedSkyRadiance(data,solar,view,azimuth){
 const e=clamp(view,0,90)*rad,a=clamp(Math.abs(azimuth),0,180)*rad,h=clamp(solar,-90,90)*rad;
 const c=skyRadiance([Math.cos(e)*Math.sin(a),Math.sin(e),-Math.cos(e)*Math.cos(a)],[0,Math.sin(h),-Math.cos(h)]);
 if(!data||solar>=15)return c;
 const s=sampleSkyFusionReference(data,solar,view,azimuth),cy=Y(c),sy=Y(s),w=(1-smooth(3,15,solar)),confidence=smooth(1e-8,1e-5,sy),y=mix(cy,sy*8,w*.7);
 const cn=cy>1e-12?c.map(v=>v/cy):sy>1e-12?s.map(v=>v/sy):[0,0,0];
 return cn.map((v,i)=>Math.max(0,mix(v,sy>1e-12?s[i]/sy:v,w*confidence)*y));
}
export function fusedSkyDisplay(data,solar,view,azimuth){return skyDisplayRgb(fusedSkyRadiance(data,solar,view,azimuth));}

// Experimental isotropic diffuse light: cosine-weighted upper hemisphere
// mean of the same relative linear radiance used by the sky. Not calibrated
// irradiance, no ground bounce, lunar scattering or per-normal anisotropy.
// Evaluate only when solar state changes, not per pixel or frame.
export function skyFusionAmbient(data,sun){
 const solar=Math.asin(clamp(sun[1],-1,1))/rad,rgb=[0,0,0];
 const rings=6,sectors=12;
 // Uniform samples in sin(elevation)^2 give normalized cosine weights.
 for(let j=0;j<rings;j++){
  const view=Math.asin(Math.sqrt((j+.5)/rings))/rad;
  for(let i=0;i<sectors;i++){
   const azimuth=(i+.5)*180/sectors,v=fusedSkyRadiance(data,solar,view,azimuth);
   for(let c=0;c<3;c++)rgb[c]+=v[c]/(rings*sectors);
  }
 }
 const peak=Math.max(...rgb);
 return {linearRgb:peak>0?rgb.map(v=>v/peak):[0,0,0],intensity:Math.min(16,peak)};
}

export function skyFusionFrame(data,sun){
 const solar=Math.asin(clamp(sun[1],-1,1))/rad;
 if(!data||solar>=15)return null;
 const g=SKY_FUSION_ANGLES,s=clamp(solar,-90,15),hi=Math.max(1,g.findIndex(x=>x>=s)),lo=hi-1,t=(s-g[lo])/(g[hi]-g[lo]);
 const pixels=new Float32Array(64*32*4);
 for(let j=15;j<32;j++)for(let i=0;i<64;i++){
  const delta=(i+16)%64,x=Math.min(delta,64-delta);
  for(let c=0;c<3;c++){const a=((lo*17+j-15)*33+x)*3+c,b=((hi*17+j-15)*33+x)*3+c;pixels[(j*64+i)*4+c]=mix(data[a],data[b],t);}
  pixels[(j*64+i)*4+3]=1;
 }
 const n=Math.hypot(sun[0],sun[2]),z=n>1e-8?[-sun[0]/n,0,-sun[2]/n]:[0,0,1],x=[z[2],0,-z[0]];
 return {fusion:true,exposure:.003,table:{width:64,height:32,basis:[x,[0,1,0],z],copyData:()=>pixels.slice()}};
}
export const SKY_FUSION_GLSL=`
 highp vec3 atmosphereFusionRadiance(highp vec3 view,highp vec3 sun){
  highp vec3 c=skyRadiance(view,sun);
  if(uPhysicalSkyEnabled<0.5)return c;
  if(uSkyFusionEnabled<0.5)return physicalSkyRadiance(view);
  highp float solar=asin(clamp(sun.y,-1.0,1.0))*57.2957795131;
  if(solar>=15.0)return c;
  highp vec3 s=physicalSkyRadiance(vec3(view.x,max(view.y,0.0),view.z));
  highp vec3 weights=vec3(.2126,.7152,.0722);
  highp float cy=dot(c,weights),sy=dot(s,weights),w=1.0-smoothstep(3.0,15.0,solar);
  highp float confidence=smoothstep(0.00000001,0.00001,sy);
  highp float y=mix(cy,sy*8.0,w*.7);
  highp vec3 cn=cy>0.000000000001?c/cy:sy>0.000000000001?s/sy:vec3(0.0),sn=sy>0.000000000001?s/sy:cn;
  return max(vec3(0.0),mix(cn,sn,w*confidence)*y);
 }
`;
