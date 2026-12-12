import {xyzToLinearRgb,clipNegativeRgb} from './SpectralColor.js';
// Bake a source spectrum through component columns supplied by the caller.
// No World/Universe imports. Texture layout: x=direction, y=height.
// RGBA float, signed linear RGB before gamut clipping, alpha=1.
// Exposure and source distance are deliberately excluded.
export function bakeSpectralTransmission({table,integrator,incidentSpectrum,extinctionCoefficients}){
 const {heightCount:h,angleCount:w,componentCount:c,radiusM,topHeightM}=table;
 const columns=table.copyData();
 if(columns.length!==h*w*c)throw new RangeError('Invalid column data');
 const bands=integrator.samples.map(s=>{
  const energy=incidentSpectrum(s.wavelengthM),beta=extinctionCoefficients(s.wavelengthM);
  if(!Number.isFinite(energy)||energy<0||beta.length!==c||!Array.from(beta).every(v=>Number.isFinite(v)&&v>=0))throw new RangeError('Invalid optical spectrum');
  return {beta:Array.from(beta),weights:s.weights.map(v=>v*energy)};
 });
 const data=new Float32Array(w*h*4);
 for(let i=0;i<w*h;i++){
  const xyz=[0,0,0];
  for(const b of bands){
   let tau=0;for(let k=0;k<c;k++)tau+=columns[i*c+k]*b.beta[k];
   const t=Math.exp(-tau);
   for(let k=0;k<3;k++)xyz[k]+=b.weights[k]*t;
  }
  data.set([...xyzToLinearRgb(xyz),1],i*4);
 }
 function coordinates(heightM,cosine){
  if(!Number.isFinite(heightM)||heightM<0||heightM>topHeightM||!Number.isFinite(cosine)||Math.abs(cosine)>1)throw new RangeError('Outside texture domain');
  const m=-Math.sqrt(Math.max(0,1-(radiusM/(radiusM+heightM))**2));
  if(cosine<m-1e-12)return null;
  return [Math.max(0,Math.min(1,(cosine-m)/(1-m)))*(w-1),Math.sqrt(heightM/topHeightM)*(h-1)];
 }
 function sample(heightM,cosine){
  const p=coordinates(heightM,cosine);if(!p)return [0,0,0];
  const [x,y]=p,i=Math.min(w-2,Math.floor(x)),j=Math.min(h-2,Math.floor(y)),u=x-i,v=y-j;
  const at=(a,b,k)=>data[(b*w+a)*4+k];
  return clipNegativeRgb([0,1,2].map(k=>(1-v)*((1-u)*at(i,j,k)+u*at(i+1,j,k))+v*((1-u)*at(i,j+1,k)+u*at(i+1,j+1,k))));
 }
 return Object.freeze({width:w,height:h,radiusM,topHeightM,byteLength:data.byteLength,copyData:()=>data.slice(),sample});
}
// WebGL1-compatible shader helper; use NEAREST float texture and manual
// interpolation, so float-linear filtering is not required. Caller supplies
// high precision, float-texture capability, sampler binding and body geometry.
// h is receiver height in metres; mu is radial cosine toward source.
export const SPECTRAL_TRANSMISSION_GLSL=`
highp vec3 spectralTransmission(sampler2D lut, highp vec2 size,
 highp float radiusM, highp float topM, highp float h, highp float mu){
 // Stable tangent cosine without subtracting nearly equal squared radii.
 highp float ratio=h/radiusM;
 highp float m=-sqrt(max(0.0,ratio*(2.0+ratio)))/(1.0+ratio);
 if(mu<m)return vec3(0.0);
 highp vec2 p=vec2(clamp((mu-m)/(1.0-m),0.0,1.0),sqrt(clamp(h/topM,0.0,1.0)))*(size-1.0);
 highp vec2 i=min(floor(p),size-2.0),f=p-i;
 highp vec2 uv=(i+0.5)/size;
 highp vec3 a=texture2D(lut,uv).rgb;
 highp vec3 b=texture2D(lut,uv+vec2(1.0/size.x,0.0)).rgb;
 highp vec3 c=texture2D(lut,uv+vec2(0.0,1.0/size.y)).rgb;
 highp vec3 d=texture2D(lut,uv+1.0/size).rgb;
 return max(vec3(0.0),mix(mix(a,b,f.x),mix(c,d,f.x),f.y));
}`;
