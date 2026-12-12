// Forward-ray intersection with an axis-aligned body-fixed ellipsoid.
// Positions and radii share a length unit; direction need not be normalized.
export function createEllipsoidOccluder({semiMajorAxis:a,flattening:f}){
 if(!Number.isFinite(a)||a<=0||!Number.isFinite(f)||f<0||f>=1)throw new RangeError('Invalid ellipsoid');
 const b=a*(1-f);
 const scale=({x,y,z})=>[x/a,y/a,z/b];
 const dot=(u,v)=>u.reduce((s,x,i)=>s+x*v[i],0);
 return Object.freeze({
  intersectsRay(origin,direction,maxDistance=Infinity){
   const p=scale(origin),d=scale(direction),length=Math.hypot(direction.x,direction.y,direction.z);
   if(![...p,...d,length].every(Number.isFinite)||length===0||!(maxDistance>=0))throw new RangeError('Invalid ray');
   const A=dot(d,d),B=dot(p,d),C=dot(p,p)-1;
   // Near-surface roundoff must not make outward rays hit the origin.
   const tolerance=8*Number.EPSILON;
   if(C < -tolerance)return maxDistance>0;
   if(B>=0||maxDistance===0)return false;
   const c=Math.max(0,C),disc=B*B-A*c;
   if(disc<=0)return false; // tangency alone does not enter the solid
   const entry=c/(-B+Math.sqrt(disc));
   return entry*length<maxDistance;
  }
 });
}
