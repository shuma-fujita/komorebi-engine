import {relativeDensityAt,opticalCoefficientAt} from './medium-properties.js';
import {scatteringPhase} from './radiative-transfer.js';
// Spherical single-scattering approximation using cached column densities.
// All bands share geometry, density samples and light-path lookup.
const dot=(a,b)=>a.reduce((s,x,i)=>s+x*b[i],0);
function unit(v){const n=Math.hypot(...v);if(v.length!==3||!Number.isFinite(n)||n===0)throw new RangeError('Invalid direction');return v.map(x=>x/n);}
export function createCachedScattering({medium,table,wavelengthsM,steps=32}){
 const R=table.radiusM,H=table.topHeightM,T=R+H,components=medium.components;
 if(H!==medium.topHeightM||components.length!==table.componentCount||!Number.isInteger(steps)||steps<1||steps>512)throw new RangeError('Invalid scattering configuration');
 const bands=wavelengthsM.map(w=>{
  if(!Number.isFinite(w)||w<=0)throw new RangeError('Invalid wavelength');
  return components.map(c=>{const s=opticalCoefficientAt(c.scattering,w);return {s,e:s+opticalCoefficientAt(c.absorption,w)};});
 });
 return function evaluate({origin,viewDirection,sources}){
  const v=unit(viewDirection),r=Math.hypot(...origin);
  if(!Number.isFinite(r)||r<R-1e-6)throw new RangeError('Observer inside body');
  const p=origin,b=dot(p,v),disc=b*b+T*T-r*r;
  const result=bands.map(()=>0);
  if(disc<=0)return result;
  const lo=Math.max(0,-b-Math.sqrt(disc));let hi=-b+Math.sqrt(disc);
  const solid=b*b+R*R-r*r;
  if(b<0&&solid>0)hi=Math.min(hi,Math.max(0,-b-Math.sqrt(solid)));
  if(hi<=lo)return result;
  const lights=sources.map(s=>{
   const d=unit(s.direction);
   if(s.irradiance.length!==bands.length||!s.irradiance.every(x=>Number.isFinite(x)&&x>=0))throw new RangeError('Invalid irradiance');
   return {d,energy:s.irradiance,phase:components.map(c=>scatteringPhase(c.phase,dot(v,d)))};
  });
  const tau=bands.map(()=>0),ds=(hi-lo)/steps;
  for(let i=0;i<steps;i++){
   const q=p.map((x,k)=>x+v[k]*(lo+(i+.5)*ds)),qr=Math.hypot(...q),h=Math.max(0,Math.min(H,qr-R));
   const density=components.map(c=>relativeDensityAt(c.density,h));
   const paths=lights.map(s=>table.sample(h,Math.max(-1,Math.min(1,dot(q,s.d)/qr))));
   for(let j=0;j<bands.length;j++){
    const coefficients=bands[j],ext=coefficients.reduce((sum,c,k)=>sum+c.e*density[k],0),dt=ext*ds;
    const weight=Math.exp(-tau[j])*(dt>1e-12?-Math.expm1(-dt)/ext:ds);
    for(let l=0;l<lights.length;l++){
     const path=paths[l];if(path.blocked)continue;
     const s=lights[l];let lightTau=0,scatter=0;
     for(let k=0;k<components.length;k++){lightTau+=path.columnsM[k]*coefficients[k].e;scatter+=density[k]*coefficients[k].s*s.phase[k];}
     result[j]+=s.energy[j]*Math.exp(-lightTau)*scatter*weight;
    }
    tau[j]+=dt;
   }
  }
  return result;
 };
}
