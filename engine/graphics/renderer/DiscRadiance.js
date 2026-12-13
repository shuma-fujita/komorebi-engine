import {SKY_TRANSFER_GLSL,transferKeys,bindSkyTransfer,transferUniforms,syncTransferUniforms} from './LightTransfer.js';
// Input is exposed vacuum radiance, independent of apparent disc size.
export const DISC_RADIANCE_GLSL=`
 ${SKY_TRANSFER_GLSL}
 uniform highp vec3 uDiscRadiance;
 uniform float uDiscPhysical;
 vec3 physicalDiscRgb(float coverage,float reflection){
  highp vec2 screen=gl_FragCoord.xy/uSkyViewport*2.0-1.0;
  highp vec3 d=normalize(uSkyForward+screen.x*uSkyRight+screen.y*uSkyUp);
  highp vec3 sky=physicalSkyRadiance(d);
  highp vec3 L=uDiscRadiance*skyLightTransfer(d)*reflection;
  return uHumanSkyEnabled>0.5?humanSkyDisplay(sky+L*coverage):skyDisplayRgb(sky+L*coverage);
 }
`;
export function prepareDiscRadiance(input){
 if(input==null)return null;
 const result={};
 for(const key of ['sun','moon']){
  const v=input[key];
  if(!Array.isArray(v)||v.length!==3||!v.every(x=>Number.isFinite(x)&&x>=0&&Number.isFinite(Math.fround(x))))throw new RangeError('Invalid disc radiance');
  result[key]=Object.freeze([...v]);
 }
 return Object.freeze(result);
}
export function discLocations(gl,p){return Object.fromEntries(['uDiscRadiance','uDiscPhysical',...transferKeys].map(k=>[k,gl.getUniformLocation(p,k)]));}
export function bindDisc(gl,u,state,rgb){
 bindSkyTransfer(gl,u,state);
 gl.uniform1f(u.uDiscPhysical,rgb?1:0);
 gl.uniform3fv(u.uDiscRadiance,rgb??[0,0,0]);
}
export function discUniforms(T){return {...transferUniforms(T,null,null),uDiscPhysical:{value:0},uDiscRadiance:{value:new T.Vector3()}};}
export function syncDisc(u,state,rgb){
 syncTransferUniforms(u,state?.lightTransfer,state?.transferTexture);
 u.uDiscPhysical.value=rgb?1:0;u.uDiscRadiance.value.set(...(rgb??[0,0,0]));
}
