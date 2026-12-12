// Lambertian reflection: energy-conserving diffuse surface, no named bodies.
// Directions point from the surface towards source/receiver. SI units.
function unit(v){
 if(!Array.isArray(v)||v.length!==3||!v.every(Number.isFinite))throw new TypeError('Invalid direction');
 const n=Math.hypot(...v);if(!n||!Number.isFinite(n))throw new RangeError('Invalid direction length');
 return v.map(x=>x/n);
}
const dot=(a,b)=>a.reduce((s,x,i)=>s+x*b[i],0);
function energy(v){if(!Number.isFinite(v)||v<0)throw new RangeError('Invalid irradiance');return v;}
function albedo(v){if(!Number.isFinite(v)||v<0||v>1)throw new RangeError('Invalid diffuse reflectance');return v;}
export function diffuseRadiance({incidentIrradiance,reflectance,normal,sourceDirection}){
 return energy(incidentIrradiance)*albedo(reflectance)*Math.max(0,dot(unit(normal),unit(sourceDirection)))/Math.PI;
}
// Irradiance from an unresolved homogeneous Lambertian sphere in the far field.
// Incident irradiance is evaluated at its centre, already attenuated if needed.
// No eclipse visibility included: caller supplies attenuation, or uses a
// resolved surface integration for partial shadows. Reflectance is hemispheric,
// not geometric albedo. Geometric albedo of this model is 2/3 reflectance.
export function reflectedSphereIrradiance({incidentIrradiance,reflectance,radiusM,receiverDistanceM,sourceDirection,receiverDirection}){
 const E=energy(incidentIrradiance),rho=albedo(reflectance);
 if(!Number.isFinite(radiusM)||radiusM<=0||!Number.isFinite(receiverDistanceM)||receiverDistanceM<=radiusM)throw new RangeError('Invalid sphere geometry');
 const mu=Math.max(-1,Math.min(1,dot(unit(sourceDirection),unit(receiverDirection))));
 const alpha=Math.acos(mu);
 const phase=mu===-1?0:mu===1?1:Math.max(0,(Math.sin(alpha)+(Math.PI-alpha)*mu)/Math.PI);
 return E*(2/3)*rho*(radiusM/receiverDistanceM)**2*phase;
}
// Integrate incoming radiance over the visible hemisphere using caller-supplied
// solid-angle quadrature. Each sample is already visibility/medium corrected.
// The result is incident irradiance on the oriented surface.
export function hemisphereIrradiance({normal,samples}){
 const n=unit(normal);
 return samples.reduce((sum,s)=>{
  const L=energy(s.radiance),omega=energy(s.solidAngleSr);
  if(omega>4*Math.PI)throw new RangeError('Invalid solid angle');
  return sum+L*omega*Math.max(0,dot(n,unit(s.direction)));
 },0);
}
