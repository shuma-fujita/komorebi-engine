// Camera-relative ellipsoid ray test. Caller supplies body-fixed camera
// position and local-to-body direction axes in the same units as the radii.
// CPU uses doubles for the small surface residual; GPU works in scaled space.
export function skyOcclusionState(camera,shape){
 if(!shape)return {uOcclusionEnabled:0,uOcclusionOrigin:[0,0,0],uOcclusionX:[1,0,0],uOcclusionY:[0,1,0],uOcclusionZ:[0,0,1],uOcclusionResidual:0};
 const {origin,axes,radii}=shape;
 const p=origin.map((v,i)=>v+axes.reduce((s,a,j)=>s+a[i]*camera.eye[j],0));
 const scaled=p.map((v,i)=>v/radii[i]);
 return {uOcclusionEnabled:1,uOcclusionOrigin:scaled,uOcclusionX:axes[0].map((v,i)=>v*radii[0]/radii[i]),uOcclusionY:axes[1].map((v,i)=>v*radii[0]/radii[i]),uOcclusionZ:axes[2].map((v,i)=>v*radii[0]/radii[i]),uOcclusionResidual:scaled.reduce((s,v)=>s+v*v,0)-1};
}
export const occlusionKeys=Object.keys(skyOcclusionState(null,null));
export const SKY_OCCLUSION_GLSL=`
 uniform highp float uOcclusionEnabled,uOcclusionResidual;
 uniform highp vec3 uOcclusionOrigin,uOcclusionX,uOcclusionY,uOcclusionZ;
 bool ellipsoidOccluded(highp vec3 origin,highp float residual,highp vec3 d){
  highp float b=dot(origin,d);
  // A virtual camera inside the body can see the sky through its back faces.
  if(residual < 0.0)return false;
  return b<0.0 && b*b>dot(d,d)*max(0.0,residual);
 }
 highp vec3 occlusionDirection(highp vec3 v){return uOcclusionX*v.x+uOcclusionY*v.y+uOcclusionZ*v.z;}
 bool skyOccluded(highp vec3 view){
  if(uOcclusionEnabled<0.5)return view.y<0.0;
  return ellipsoidOccluded(uOcclusionOrigin,uOcclusionResidual,occlusionDirection(view));
 }
`;
export function occlusionUniforms(T){
 return Object.fromEntries(Object.entries(skyOcclusionState(null,null)).map(([k,v])=>[k,{value:typeof v==='number'?v:new T.Vector3(...v)}]));
}
export function syncOcclusion(u,state){
 for(const [k,v] of Object.entries(state??skyOcclusionState(null,null))){
  if(typeof v==='number')u[k].value=v;else u[k].value.set(...v);
 }
}
export function bindOcclusion(gl,u,state){
 for(const [k,v] of Object.entries(state??skyOcclusionState(null,null))){
  if(typeof v==='number')gl.uniform1f(u[k],v);else gl.uniform3fv(u[k],v);
 }
}
