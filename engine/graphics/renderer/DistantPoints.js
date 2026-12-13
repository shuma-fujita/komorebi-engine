import {SKY_FUSION_GLSL} from './SkyFusion.js';
import {SKY_TRANSFER_GLSL,transferKeys} from './LightTransfer.js';
import {PHYSICAL_SKY_GLSL,physicalSkyKeys} from './PhysicalSky.js';
import {SKY_OCCLUSION_GLSL,occlusionKeys,skyOcclusionState} from './SkyOcclusion.js';
import {ATMOSPHERE_MODEL_GLSL} from './AtmosphereModel.js';
// Appearance mapping, not stellar physics. One immutable vertex per source.
export function sourceDisplayColor(index){
 if(index===null||index===undefined)return [1,1,1];
 const t=Math.max(-.4,Math.min(2,index));
 const mix=(a,b,k)=>a.map((v,i)=>v+(b[i]-v)*k);
 return t<.65?mix([.64,.78,1],[1,1,1],(t+.4)/1.05):mix([1,1,1],[1,.42,.18],(t-.65)/1.35);
}
export function packDistantPoints(stars){
 if(!Array.isArray(stars))throw new TypeError('Invalid distant points');
 const positions=new Float32Array(stars.length*3),colors=new Float32Array(stars.length*3),flux=new Float32Array(stars.length);
 stars.forEach((s,i)=>{
  const d=s.direction,f=s.relativeFlux??s.radiance;
  if(!Array.isArray(d)||d.length!==3||!d.every(Number.isFinite)||Math.abs(Math.hypot(...d)-1)>1e-6||!Number.isFinite(f)||f<0)throw new TypeError('Invalid distant source');
  positions.set(d,i*3);colors.set(sourceDisplayColor(s.colorIndex),i*3);flux[i]=f;
 });
 return {positions,colors,flux,count:stars.length};
}
export const POINT_VERTEX=`
 attribute vec3 aSourceColor;
 attribute float aFlux;
 uniform vec3 uDistantX,uDistantY,uDistantZ;
 uniform vec3 uSkyForward,uSkyRight,uSkyUp,uAtmosphereSun;
 uniform float uPointScale;
 uniform float uStarGain,uPhysicalStarMode;
 uniform mediump float uRawStarDisplay;
 varying mediump vec3 vDirection,vSourceColor;
 varying mediump float vStrength;
 ${ATMOSPHERE_MODEL_GLSL}
 ${SKY_OCCLUSION_GLSL}
 void main(){
  vec3 d=uDistantX*position.x+uDistantY*position.y+uDistantZ*position.z;
  float depth=dot(d,uSkyForward);
  vDirection=d;vSourceColor=aSourceColor;vStrength=0.0;
  gl_PointSize=1.0;
  if(depth<=0.001||skyOccluded(d)||aFlux<=0.0||uStarGain<=0.0){gl_Position=vec4(2.0,2.0,0.0,1.0);return;}
  vec3 scatter=solarScatteredRadiance(d,uAtmosphereSun);
  float brightness=max(scatter.r,max(scatter.g,scatter.b));
  float contrast=1.0-smoothstep(0.001,0.045,brightness);
  if(contrast<=0.0 && uPhysicalStarMode<0.5){gl_Position=vec4(2.0,2.0,0.0,1.0);return;}
  float transmission=exp(-0.16/(0.12+max(d.y,0.0)));
  vStrength=min(1.0,0.55*(uRawStarDisplay>0.5?aFlux:sqrt(aFlux)))*(uPhysicalStarMode>0.5?1.0:contrast*transmission)*uStarGain;
  gl_PointSize=clamp((uRawStarDisplay>0.5?1.0:1.25+2.0*pow(aFlux,0.25))*uPointScale,1.0,12.0);
  gl_Position=vec4(dot(d,uSkyRight)/dot(uSkyRight,uSkyRight),dot(d,uSkyUp)/dot(uSkyUp,uSkyUp),depth,depth);
 }
`;
export const POINT_FRAGMENT=`
 precision mediump float;
 varying mediump vec3 vDirection,vSourceColor;
 varying mediump float vStrength;
 uniform highp vec3 uAtmosphereSun;
 uniform highp vec3 uSkyForward,uSkyRight,uSkyUp;
 uniform vec2 uSkyViewport;
 ${ATMOSPHERE_MODEL_GLSL}
 ${SKY_OCCLUSION_GLSL}
 ${PHYSICAL_SKY_GLSL}
 ${SKY_FUSION_GLSL}
 ${SKY_TRANSFER_GLSL}
 void main(){
  float r=length(gl_PointCoord*2.0-1.0);
  if(r>=1.0||vStrength<=0.0)discard;
  float profile=1.0-smoothstep(0.1,1.0,r);
  vec2 screen=gl_FragCoord.xy/uSkyViewport*2.0-1.0;
  vec3 view=normalize(uSkyForward+screen.x*uSkyRight+screen.y*uSkyUp);
  if(skyOccluded(view))discard;
  highp vec3 base=atmosphereFusionRadiance(view,uAtmosphereSun);
  highp float brightness=max(base.r,max(base.g,base.b))*(uHumanSkyEnabled>0.5?uHumanSkyScale:1.0);
  float contrast=uPhysicalSkyEnabled>0.5?1.0-smoothstep(0.001,0.045,brightness):1.0;
  if(uHumanSkyEnabled>0.5&&contrast<=0.0)discard;
  vec3 transmission=uPhysicalSkyEnabled>0.5&&uSkyFusionEnabled<0.5?skyLightTransfer(normalize(vDirection)):uSkyFusionEnabled>0.5?vec3(exp(-0.16/(0.12+max(vDirection.y,0.0)))):vec3(1.0);
  highp vec3 star=vSourceColor*transmission*vStrength*profile*contrast;
  highp vec3 combined=base+star/(uHumanSkyEnabled>0.5?uHumanSkyScale:1.0);
  gl_FragColor=vec4(uHumanSkyEnabled>0.5?humanSkyDisplay(combined):skyDisplayRgb(combined),1.0);
 }
`;
export const pointUniformNames=['uDistantX','uDistantY','uDistantZ','uSkyForward','uSkyRight','uSkyUp','uAtmosphereSun','uPointScale','uSkyViewport','uStarGain','uRawStarDisplay','uPhysicalStarMode','uEnableLegacySkyPale',...occlusionKeys,...physicalSkyKeys,...transferKeys];
export function pointState(state,basis,scale,gain=1){
 return {...(state.occlusion??skyOcclusionState(null,null)),uDistantX:basis[0],uDistantY:basis[1],uDistantZ:basis[2],uSkyForward:state.forward,uSkyRight:state.right,uSkyUp:state.up,uAtmosphereSun:state.sun,uPointScale:scale,uStarGain:gain,uRawStarDisplay:state.rawStarDisplay?1:0,uPhysicalStarMode:state.physicalSky?1:0,uEnableLegacySkyPale:state.disableSkyPale===false?1:0,uSkyViewport:state.viewport};
}
