import {SPECTRAL_TRANSMISSION_GLSL} from './SpectralTransmission.js';
// One optional transfer texture for sources sharing the same spectral shape.
// Vacuum RGB must be positive. Input lights represent unattenuated linear RGB;
// the texture stores transmitted/vacuum channel ratios, not display colors.
export function prepareLightTransfer(input){
 if(input==null)return null;
 const {table,vacuumRgb}=input,{width,height,radiusM,topHeightM}=table;
 if(![width,height].every(v=>Number.isInteger(v)&&v>=2&&v<=512)||![radiusM,topHeightM].every(v=>Number.isFinite(v)&&v>0)||!Array.isArray(vacuumRgb)||vacuumRgb.length!==3||!vacuumRgb.every(v=>Number.isFinite(v)&&v>0))throw new RangeError('Invalid light transfer');
 const data=table.copyData();
 if(!(data instanceof Float32Array)||data.length!==width*height*4||!data.every(Number.isFinite))throw new RangeError('Invalid transfer texture');
 for(let i=0;i<data.length;i+=4)for(let k=0;k<3;k++)data[i+k]/=vacuumRgb[k];
 if(!data.every(Number.isFinite))throw new RangeError('Invalid transfer ratio');
 return {width,height,radiusM,topHeightM,data};
}
export const RAY_TRANSFER_GLSL=`
 ${SPECTRAL_TRANSMISSION_GLSL}
 uniform highp float uLightTransferEnabled,uLightTransferRadius,uLightTransferTop;
 uniform highp vec2 uLightTransferSize;
 uniform sampler2D uLightTransfer;
 highp vec3 rayLightTransfer(highp vec3 p,highp float residual,highp vec3 d){
  if(uLightTransferEnabled<0.5)return vec3(1.0);
  highp float r=sqrt(max(0.0,1.0+residual));
  highp float h=max(0.0,residual/(r+1.0)*uLightTransferRadius);
  highp float mu=clamp(dot(p,d)/max(r,0.00001),-1.0,1.0);
  if(h>uLightTransferTop){
   highp float top=1.0+uLightTransferTop/uLightTransferRadius;
   highp float b=dot(p,d);
   highp float disc=b*b-(1.0+residual-top*top);
   if(b>=0.0||disc<=0.0)return vec3(1.0);
   h=uLightTransferTop;mu=-sqrt(disc)/top;
  }
  return spectralTransmission(uLightTransfer,uLightTransferSize,uLightTransferRadius,uLightTransferTop,h,mu);
 }
`;
export const LIGHT_TRANSFER_GLSL=`
 ${RAY_TRANSFER_GLSL}
 highp vec3 bodyLightTransfer(highp vec3 position,highp vec3 direction){
  if(uLightTransferEnabled<0.5||uLightOcclusionEnabled<0.5)return vec3(1.0);
  highp vec3 q=lightOcclusionTransform(position)*uLightOcclusionScale;
  highp vec3 p=uLightOcclusionOrigin+q;
  highp vec3 d=normalize(lightOcclusionTransform(direction));
  highp float residual=uLightOcclusionResidual+2.0*dot(uLightOcclusionOrigin,q)+dot(q,q);
  return rayLightTransfer(p,residual,d);
 }
`;
export function transferValues(t){return {uLightTransferEnabled:t?1:0,uLightTransferRadius:t?.radiusM??1,uLightTransferTop:t?.topHeightM??1,uLightTransferSize:[t?.width??2,t?.height??2]};}
export function createRawTransfer(gl,t){
 if(!gl.getExtension('OES_texture_float'))throw Error('Float textures unavailable');
 const texture=gl.createTexture();if(!texture)throw Error('Texture allocation failed');
 gl.activeTexture(gl.TEXTURE2);gl.bindTexture(gl.TEXTURE_2D,texture);
 gl.texImage2D(gl.TEXTURE_2D,0,gl.RGBA,t.width,t.height,0,gl.RGBA,gl.FLOAT,t.data);
 for(const [k,v] of [[gl.TEXTURE_MIN_FILTER,gl.NEAREST],[gl.TEXTURE_MAG_FILTER,gl.NEAREST],[gl.TEXTURE_WRAP_S,gl.CLAMP_TO_EDGE],[gl.TEXTURE_WRAP_T,gl.CLAMP_TO_EDGE]])gl.texParameteri(gl.TEXTURE_2D,k,v);
 gl.activeTexture(gl.TEXTURE0);return texture;
}
export function createNativeTransfer(T,t){
 const texture=new T.DataTexture(t.data,t.width,t.height,T.RGBAFormat,T.FloatType);
 texture.colorSpace=T.NoColorSpace;texture.minFilter=texture.magFilter=T.NearestFilter;texture.generateMipmaps=false;texture.needsUpdate=true;return texture;
}
export function transferUniforms(T,t,texture){
 return {...Object.fromEntries(Object.entries(transferValues(t)).map(([k,v])=>[k,{value:typeof v==='number'?v:new T.Vector2(...v)}])),uLightTransfer:{value:texture??null}};
}
export function syncTransferUniforms(u,t,texture){
 for(const [k,v] of Object.entries(transferValues(t))){if(typeof v==='number')u[k].value=v;else u[k].value.set(...v);}
 u.uLightTransfer.value=texture??null;
}

export const SKY_TRANSFER_GLSL=`
 ${RAY_TRANSFER_GLSL}
 highp vec3 skyLightTransfer(highp vec3 direction){
  if(uOcclusionEnabled<0.5)return vec3(1.0);
  return rayLightTransfer(uOcclusionOrigin,uOcclusionResidual,normalize(occlusionDirection(direction)));
 }
`;
export const transferKeys=[...Object.keys(transferValues(null)),'uLightTransfer'];
export function bindSkyTransfer(gl,u,state){
 for(const [k,v] of Object.entries(transferValues(state?.lightTransfer))){if(typeof v==='number')gl.uniform1f(u[k],v);else gl.uniform2fv(u[k],v);}
 gl.activeTexture(gl.TEXTURE2);gl.bindTexture(gl.TEXTURE_2D,state?.transferTexture??state?.fallbackTexture??null);gl.uniform1i(u.uLightTransfer,2);gl.activeTexture(gl.TEXTURE0);
}
