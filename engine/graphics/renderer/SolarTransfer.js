import {SOLAR_TRANSFER_DATA as data,SOLAR_TRANSFER_META as meta} from './SolarTransferData.js';
import {skyDisplayRgb} from './AtmosphereModel.js';
const clamp=x=>Math.max(0,Math.min(1,x));
const Y=v=>.2126*v[0]+.7152*v[1]+.0722*v[2];
export function sampleSolarTransfer(height,mu){
 const {radiusM:R,topHeightM:top,width:w,height:h,normalization:n}=meta;
 height=Math.max(0,height);mu=Math.max(-1,Math.min(1,mu));
 if(height>top){
  const r=R+height,b=r*mu,disc=b*b-r*r+(R+top)**2;
  if(b>=0||disc<=0)return [...meta.vacuumRgb];
  height=top;mu=-Math.sqrt(disc)/(R+top);
 }
 const m=-Math.sqrt(Math.max(0,1-(R/(R+height))**2));
 // Clamp to tangent for the visible upper limb; geometric masking stays per ray.
 const x=clamp((mu-m)/(1-m))*(w-1),y=Math.sqrt(height/top)*(h-1);
 const i=Math.min(w-2,Math.floor(x)),j=Math.min(h-2,Math.floor(y)),u=x-i,v=y-j;
 const at=(a,b,k)=>data[(b*w+a)*3+k];
 return [0,1,2].map(k=>Math.max(0,((1-v)*((1-u)*at(i,j,k)+u*at(i+1,j,k))+v*((1-u)*at(i,j+1,k)+u*at(i+1,j+1,k)))*n));
}
export function solarDisplay(camera,shape,direction){
 if(!shape)return {rgb:[1,.99,.92],halo:[1,.82,.48],gain:1};
 const {origin,axes,radii}=shape;
 const p=origin.map((v,i)=>v+axes.reduce((s,a,j)=>s+a[i]*camera.eye[j],0));
 const scaled=p.map((v,i)=>v/radii[i]),r=Math.hypot(...scaled);
 const ray=origin.map((_,i)=>axes.reduce((s,a,j)=>s+a[i]*direction[j],0)/radii[i]);
 const mu=scaled.reduce((s,v,i)=>s+v*ray[i],0)/(r*Math.hypot(...ray));
 return solarDisplayAt(Math.max(0,(r-1)*meta.radiusM),mu);
}
export function solarDisplayAt(heightM,mu){
 const rgb=sampleSolarTransfer(heightM,mu),relativeY=clamp(Y(rgb)/Y(meta.vacuumRgb));
 const color=skyDisplayRgb(rgb.map(v=>v*.003),{disablePale:false});
 const horizon=-Math.acos(meta.radiusM/(meta.radiusM+heightM));
 return {rgb:color,halo:color,gain:Math.sqrt(relativeY),relativeY,heightM,angleDeg:Math.asin(Math.max(-1,Math.min(1,mu)))*180/Math.PI,horizonDeg:horizon*180/Math.PI};
}
