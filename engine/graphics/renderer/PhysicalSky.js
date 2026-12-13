import {humanLightScale} from './HumanLightScale.js';
import {xyzToLinearRgb} from './SpectralColor.js';
// A full-sphere radiance texture in a caller-defined orthonormal frame.
// No time or celestial identity. The supplied spectrum is physical radiance
// per metre of wavelength, evaluated along each world-space direction.
// Signed linear RGB is stored; exposure is applied only at sampling/display.
const dot=(a,b)=>a.reduce((s,v,i)=>s+v*b[i],0);
function validateBasis(b){
 if(!Array.isArray(b)||b.length!==3||!b.every(v=>Array.isArray(v)&&v.length===3&&v.every(Number.isFinite)))throw new TypeError('Invalid sky basis');
 for(let i=0;i<3;i++)for(let j=0;j<3;j++)if(Math.abs(dot(b[i],b[j])-(i===j?1:0))>1e-6)throw new RangeError('Sky basis must be orthonormal');
 return b.map(v=>Object.freeze([...v]));
}
// Optional caller-supplied geometric boundary in local direction cosine.
function validateHorizon(h,height){
 if(h!==null&&(!Number.isFinite(h)||h<=-1||h>=1||height<4||height%2!==0))throw new RangeError('Invalid split sky boundary');
 return h;
}
export function bakeSkyRadiance({integrator,spectrumForDirection,basis=[[1,0,0],[0,1,0],[0,0,1]],width=64,height=32,horizonMu=null}){
 const axes=validateBasis(basis);
 if(![width,height].every(v=>Number.isInteger(v)&&v>=2&&v<=512))throw new RangeError('Invalid sky dimensions');
 validateHorizon(horizonMu,height);
 const half=height/2,edge=half-1;
 const data=new Float32Array(width*height*4);
 for(let j=0;j<height;j++){
  // Separate one-sided limits: never interpolate through the solid limb.
  const mu=horizonMu===null?-1+2*j/(height-1):j<half?
   horizonMu-(1+horizonMu)*((edge-j)/edge)**2-(j===edge?Math.min(1e-9,(1+horizonMu)*.5):0):
   horizonMu+(1-horizonMu)*((j-half)/edge)**2+(j===half?Math.min(1e-9,(1-horizonMu)*.5):0);
  const r=Math.sqrt(Math.max(0,1-mu*mu));
  for(let i=0;i<width;i++){
   const phi=2*Math.PI*i/width,local=[r*Math.cos(phi),mu,r*Math.sin(phi)];
   const d=axes[0].map((_,k)=>axes.reduce((s,a,l)=>s+a[k]*local[l],0));
   const xyz=integrator.integrate(spectrumForDirection(d));
   data.set([...xyzToLinearRgb(xyz),1],(j*width+i)*4);
  }
 }
 if(!data.every(Number.isFinite))throw new RangeError('Invalid sky radiance');
 return Object.freeze({width,height,basis:Object.freeze(axes),horizonMu,byteLength:data.byteLength,copyData:()=>data.slice()});
}
export function prepareSkyRadiance(input){
 if(input==null)return null;
 const {table,exposure}=input,{width,height}=table,basis=validateBasis(table.basis);
 if(![width,height].every(v=>Number.isInteger(v)&&v>=2&&v<=512)||!Number.isFinite(exposure)||exposure<0)throw new RangeError('Invalid sky radiance settings');
 const horizonMu=validateHorizon(table.horizonMu??null,height);
 const data=table.copyData();
 if(!(data instanceof Float32Array)||data.length!==width*height*4||!data.every(Number.isFinite))throw new RangeError('Invalid sky texture');
 const human=input.humanWhite==null?null:humanLightScale(input.humanWhite);
 if(human&&(!(exposure>0)||!Number.isFinite(Math.fround(human.gain/exposure))||Math.fround(human.gain/exposure)===0))throw new RangeError('Invalid human sky storage scale');
 return {width,height,basis,data,exposure,human,horizonMu};
}
export function sampleSkyRadiance(t,d){
 const x=dot(d,t.basis[0]),y=Math.max(-1,Math.min(1,dot(d,t.basis[1]))),z=dot(d,t.basis[2]);
 const u=((Math.atan2(z,x)/(2*Math.PI)+1)%1)*t.width;
 const h=t.horizonMu??null,half=t.height/2,edge=half-1,below=h!==null&&y<h;
 const v=h===null?(y+1)*.5*(t.height-1):below?edge*(1-Math.sqrt(Math.max(0,(h-y)/(1+h)))):half+edge*Math.sqrt(Math.max(0,(y-h)/(1-h)));
 const i=Math.floor(u),j=Math.min(below?half-2:t.height-2,Math.floor(v)),a=u-i,b=v-j;
 const at=(x,y,k)=>t.data[(y*t.width+(x%t.width))*4+k];
 return [0,1,2].map(k=>Math.max(0,((1-b)*((1-a)*at(i,j,k)+a*at(i+1,j,k))+b*((1-a)*at(i,j+1,k)+a*at(i+1,j+1,k)))*t.exposure));
}
export const HUMAN_LIGHT_DISPLAY_GLSL=`
 uniform highp float uHumanSkyEnabled,uHumanSkyScale,uHumanSkyCone;
 uniform highp vec3 uHumanSkyFactors;
 highp float humanSkySrgb(highp float x){return x<=.0031308?12.92*x:1.055*pow(x,1./2.4)-.055;}
 highp vec3 humanSkyDisplay(highp vec3 rgb){
  highp vec3 weights=vec3(.2126,.7152,.0722);
  highp float l=dot(rgb,weights);
  highp vec3 x=max(vec3(0.),mix(vec3(l),rgb,uHumanSkyCone)*uHumanSkyFactors*uHumanSkyScale);
  highp float y=dot(x,weights),p=pow(y,.8),mapped=p/(1.+p);
  highp vec3 z=x*(y>0.?mapped/y:0.);
  highp float peak=max(z.r,max(z.g,z.b));
  highp float sat=peak>1.?clamp((1.-mapped)/(peak-mapped),0.,1.):1.;
  z=clamp(mix(vec3(mapped),z,sat),0.,1.);
  return vec3(humanSkySrgb(z.r),humanSkySrgb(z.g),humanSkySrgb(z.b));
 }
`;
export const PHYSICAL_SKY_GLSL=`
 uniform highp float uPhysicalSkyEnabled,uPhysicalSkyExposure;
 uniform highp vec2 uPhysicalSkySize,uPhysicalSkyBoundary;
 uniform highp vec3 uPhysicalSkyX,uPhysicalSkyY,uPhysicalSkyZ;
 uniform sampler2D uPhysicalSkyMap;
 ${HUMAN_LIGHT_DISPLAY_GLSL}
 highp vec3 physicalSkyRadiance(highp vec3 d){
  highp vec3 local=vec3(dot(d,uPhysicalSkyX),dot(d,uPhysicalSkyY),dot(d,uPhysicalSkyZ));
  highp float phi=length(local.xz)>0.000001?atan(local.z,local.x):0.0;
  highp float y=clamp(local.y,-1.0,1.0),h=uPhysicalSkyBoundary.y;
  highp float halfRows=uPhysicalSkySize.y*.5,edge=halfRows-1.0;
  highp float row=(y+1.0)*.5*(uPhysicalSkySize.y-1.0),last=uPhysicalSkySize.y-2.0;
  if(uPhysicalSkyBoundary.x>0.5){
   if(y<h){row=edge*(1.0-sqrt(max(0.0,(h-y)/(1.0+h))));last=halfRows-2.0;}
   else row=halfRows+edge*sqrt(max(0.0,(y-h)/(1.0-h)));
  }
  highp vec2 p=vec2(fract(phi/6.28318530718+1.0)*uPhysicalSkySize.x,row);
  highp vec2 i=vec2(floor(p.x),min(floor(p.y),last)),f=p-i;
  highp vec2 uv=(i+0.5)/uPhysicalSkySize;
  highp float nextX=(mod(i.x+1.0,uPhysicalSkySize.x)+0.5)/uPhysicalSkySize.x;
  highp vec3 a=texture2D(uPhysicalSkyMap,uv).rgb,b=texture2D(uPhysicalSkyMap,vec2(nextX,uv.y)).rgb;
  highp vec3 c=texture2D(uPhysicalSkyMap,uv+vec2(0.0,1.0/uPhysicalSkySize.y)).rgb,d1=texture2D(uPhysicalSkyMap,vec2(nextX,uv.y+1.0/uPhysicalSkySize.y)).rgb;
  return max(vec3(0.0),mix(mix(a,b,f.x),mix(c,d1,f.x),f.y)*uPhysicalSkyExposure);
 }
`;
export function skyRadianceValues(t){
 return {uHumanSkyEnabled:t?.human?1:0,uHumanSkyScale:t?.human?t.human.gain/t.exposure:1,uHumanSkyCone:t?.human?.cone??1,uHumanSkyFactors:t?.human?.factors??[1,1,1],uPhysicalSkyEnabled:t?1:0,uPhysicalSkyExposure:t?.exposure??1,uPhysicalSkySize:[t?.width??2,t?.height??2],uPhysicalSkyBoundary:[t?.horizonMu!=null?1:0,t?.horizonMu??0],uPhysicalSkyX:t?.basis[0]??[1,0,0],uPhysicalSkyY:t?.basis[1]??[0,1,0],uPhysicalSkyZ:t?.basis[2]??[0,0,1]};
}
export const physicalSkyKeys=[...Object.keys(skyRadianceValues(null)),'uPhysicalSkyMap'];
export function rawSkyTexture(gl,t){
 if(!gl.getExtension('OES_texture_float'))throw Error('Float textures unavailable');
 const texture=gl.createTexture();if(!texture)throw Error('Texture allocation failed');
 gl.activeTexture(gl.TEXTURE3);gl.bindTexture(gl.TEXTURE_2D,texture);
 gl.texImage2D(gl.TEXTURE_2D,0,gl.RGBA,t.width,t.height,0,gl.RGBA,gl.FLOAT,t.data);
 for(const [k,v] of [[gl.TEXTURE_MIN_FILTER,gl.NEAREST],[gl.TEXTURE_MAG_FILTER,gl.NEAREST],[gl.TEXTURE_WRAP_S,gl.CLAMP_TO_EDGE],[gl.TEXTURE_WRAP_T,gl.CLAMP_TO_EDGE]])gl.texParameteri(gl.TEXTURE_2D,k,v);
 gl.activeTexture(gl.TEXTURE0);return texture;
}
export function nativeSkyTexture(T,t){
 const tex=new T.DataTexture(t.data,t.width,t.height,T.RGBAFormat,T.FloatType);
 tex.colorSpace=T.NoColorSpace;tex.minFilter=tex.magFilter=T.NearestFilter;tex.generateMipmaps=false;tex.needsUpdate=true;return tex;
}
export function physicalSkyUniforms(T){
 return {...Object.fromEntries(Object.entries(skyRadianceValues(null)).map(([k,v])=>[k,{value:typeof v==='number'?v:v.length===2?new T.Vector2(...v):new T.Vector3(...v)}])),uPhysicalSkyMap:{value:null}};
}
export function bindPhysicalSky(gl,u,state){
 const t=state?.physicalSky;
 for(const [k,v] of Object.entries(skyRadianceValues(t))){if(typeof v==='number')gl.uniform1f(u[k],v);else if(v.length===2)gl.uniform2fv(u[k],v);else gl.uniform3fv(u[k],v);}
 gl.activeTexture(gl.TEXTURE3);gl.bindTexture(gl.TEXTURE_2D,state?.physicalSkyTexture??state?.fallbackTexture??null);gl.uniform1i(u.uPhysicalSkyMap,3);gl.activeTexture(gl.TEXTURE0);
}
export function syncPhysicalSky(u,state){
 for(const [k,v] of Object.entries(skyRadianceValues(state?.physicalSky))){if(typeof v==='number')u[k].value=v;else u[k].value.set(...v);}
 u.uPhysicalSkyMap.value=state?.physicalSkyTexture??null;
}
