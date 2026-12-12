import {mediumPropertiesAt} from './medium-properties.js';
import {createEllipsoidOccluder} from '../coordinates/ellipsoid-occlusion.js';
// Reference single-scattering solver, SI units, body-fixed Cartesian arrays.
// Homothetic shell height approximates geodetic altitude on an ellipsoid.
// Straight rays, no refraction, multiple scattering or display policy.
// Finite midpoint quadrature; intended for validation and precomputation.
const dot=(a,b)=>a.reduce((s,v,i)=>s+v*b[i],0);
const add=(a,b,t)=>a.map((v,i)=>v+b[i]*t);
function vec(v){if(!Array.isArray(v)||v.length!==3||!v.every(Number.isFinite))throw new TypeError('Invalid vector');return v;}
function unit(v){vec(v);const n=Math.hypot(...v);if(!n)throw new RangeError('Zero direction');return v.map(x=>x/n);}
const obj=([x,y,z])=>({x,y,z});
export function scatteringPhase(phase,cosine){
 if(!Number.isFinite(cosine)||Math.abs(cosine)>1+1e-12)throw new RangeError('Invalid cosine');
 const mu=Math.max(-1,Math.min(1,cosine));
 if(phase.kind==='isotropic')return 1/(4*Math.PI);
 if(phase.kind==='rayleigh')return 3*(1+mu*mu)/(16*Math.PI);
 if(phase.kind==='henyey-greenstein'){
  const g=phase.g;if(!Number.isFinite(g)||Math.abs(g)>=1)throw new RangeError('Invalid asymmetry');
  return (1-g*g)/(4*Math.PI*Math.pow(1+g*g-2*g*mu,1.5));
 }
 throw new TypeError('Unknown phase');
}
export function createRadiativeMedium({shape,medium}){
 const a=shape.semiMajorAxis,f=shape.flattening;
 const solid=createEllipsoidOccluder(shape);
 const b=a*(1-f),top=medium.topHeightM;
 if(!Number.isFinite(top)||top<=0)throw new RangeError('Invalid medium height');
 const scale=v=>[v[0]/a,v[1]/a,v[2]/b];
 const height=p=>Math.max(0,(Math.hypot(...scale(p))-1)*a);
 function interval(p,d,limit){
  const q=scale(p),v=scale(d),A=dot(v,v),B=dot(q,v),C=dot(q,q)-(1+top/a)**2;
  const disc=B*B-A*C;
  if(disc<=0)return null;
  const root=Math.sqrt(disc),lo=Math.max(0,(-B-root)/A),hi=Math.min(limit,(-B+root)/A);
  return hi>lo?[lo,hi]:null;
 }
 function count(n){if(!Number.isInteger(n)||n<1||n>4096)throw new RangeError('Invalid quadrature count');}
 function depth(p,d,w,lo,hi,n){
  const ds=(hi-lo)/n;let tau=0;
  for(let i=0;i<n;i++)tau+=mediumPropertiesAt(medium,height(add(p,d,lo+(i+.5)*ds)),w).extinctionPerM*ds;
  return tau;
 }
 function transmission({origin,direction,wavelengthM,maxDistanceM=Infinity,steps=64}){
  const p=vec(origin),d=unit(direction);count(steps);
  if(!(maxDistanceM>=0)||!Number.isFinite(wavelengthM)||wavelengthM<=0)throw new RangeError('Invalid ray');
  if(solid.intersectsRay(obj(p),obj(d),maxDistanceM))return {blocked:true,opticalDepth:Infinity,transmittance:0};
  const span=interval(p,d,maxDistanceM),tau=span?depth(p,d,wavelengthM,...span,steps):0;
  return {blocked:false,opticalDepth:tau,transmittance:Math.exp(-tau)};
 }
 function singleScattering({origin,viewDirection,sourceDirection,wavelengthM,incidentIrradiance,steps=32,lightSteps=64}){
  const p=vec(origin),v=unit(viewDirection),s=unit(sourceDirection);count(steps);count(lightSteps);
  if(!Number.isFinite(incidentIrradiance)||incidentIrradiance<0||!Number.isFinite(wavelengthM)||wavelengthM<=0)throw new RangeError('Invalid radiation');
  const span=interval(p,v,Infinity);
  if(!span||incidentIrradiance===0)return 0;
  // Stop at the first solid intersection rather than integrating the far side.
  let [lo,hi]=span;
  if(solid.intersectsRay(obj(p),obj(v),hi)){
   let left=0,right=hi;
   for(let i=0;i<48;i++){const mid=(left+right)/2;if(solid.intersectsRay(obj(p),obj(v),mid))right=mid;else left=mid;}
   hi=left;
  }
  if(hi<=lo)return 0;
  const ds=(hi-lo)/steps,mu=dot(v,s);let tau=0,L=0;
  for(let i=0;i<steps;i++){
   const q=add(p,v,lo+(i+.5)*ds),m=mediumPropertiesAt(medium,height(q),wavelengthM);
   const dt=m.extinctionPerM*ds;
   const light=transmission({origin:q,direction:s,wavelengthM,steps:lightSteps});
   if(!light.blocked){
    const scatter=m.components.reduce((sum,c)=>sum+c.scatteringPerM*scatteringPhase(c.phase,mu),0);
    L+=incidentIrradiance*light.transmittance*Math.exp(-tau)*scatter*(dt>1e-12?-Math.expm1(-dt)/m.extinctionPerM:ds);
   }
   tau+=dt;
  }
  return L;
 }
 return Object.freeze({transmission,singleScattering});
}
