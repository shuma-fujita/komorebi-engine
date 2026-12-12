// Shared light-ray visibility in the render frame. No clock or light type.
// A reference origin and its residual are evaluated in double precision;
// offset is in metres relative to that reference, not a large ECEF position.
export function lightOcclusionState(shape){
 if(!shape)return null;
 const {origin,axes,radii}=shape;
 const p=origin.map((v,i)=>v/radii[i]);
 return {origin:p,axes:axes.map(a=>a.map((v,i)=>v/radii[i])),residual:p.reduce((s,v)=>s+v*v,0)-1};
}
export function lightRayVisible(state,position,direction){
 if(!state)return true;
 const transform=v=>state.origin.map((_,i)=>state.axes.reduce((s,a,j)=>s+a[i]*v[j],0));
 const q=transform(position),d=transform(direction),p=state.origin;
 const dot=(a,b)=>a.reduce((s,v,i)=>s+v*b[i],0);
 const residual=state.residual+2*dot(p,q)+dot(q,q);
 const b=dot(p.map((v,i)=>v+q[i]),d);
 return !(residual < -8*Number.EPSILON || (b<0&&b*b>dot(d,d)*Math.max(0,residual)));
}
// Shader variant uses a stable reference residual instead of subtracting
// two nearly equal planet-scale squared distances in float precision.
// Uniform axes are dimensionless; uLightOcclusionScale is inverse radius.
export const LIGHT_OCCLUSION_GLSL=`
 uniform highp float uLightOcclusionEnabled,uLightOcclusionScale,uLightOcclusionResidual;
 uniform highp vec3 uLightOcclusionOrigin,uLightOcclusionX,uLightOcclusionY,uLightOcclusionZ;
 highp vec3 lightOcclusionTransform(highp vec3 v){
  return uLightOcclusionX*v.x+uLightOcclusionY*v.y+uLightOcclusionZ*v.z;
 }
 float bodyLightVisibility(highp vec3 position,highp vec3 direction){
  if(uLightOcclusionEnabled<0.5)return 1.0;
  highp vec3 q=lightOcclusionTransform(position)*uLightOcclusionScale;
  highp vec3 d=lightOcclusionTransform(direction);
  highp float residual=uLightOcclusionResidual+2.0*dot(uLightOcclusionOrigin,q)+dot(q,q);
  highp float b=dot(uLightOcclusionOrigin+q,d);
  return (residual < -1e-7 || (b<0.0 && b*b>dot(d,d)*max(0.0,residual)))?0.0:1.0;
 }
`;
