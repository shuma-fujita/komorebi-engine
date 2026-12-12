// Uniform Lambertian spherical surface, illuminated by caller-supplied
// incident irradiance at the ray hit. No source identity or display gain.
const dot=(a,b)=>a.reduce((s,v,i)=>s+v*b[i],0);
function vec(v){if(!Array.isArray(v)||v.length!==3||!v.every(Number.isFinite))throw new RangeError('Invalid vector');return v;}
function unit(v){const n=Math.hypot(...vec(v));if(!n)throw new RangeError('Zero direction');return v.map(x=>x/n);}
export function surfaceReflectedRadiance({incidentIrradiance,reflectance}){
 if(!Number.isFinite(incidentIrradiance)||incidentIrradiance<0||!Number.isFinite(reflectance)||reflectance<0||reflectance>1)throw new RangeError('Invalid surface energy');
 return incidentIrradiance*reflectance/Math.PI;
}
// Ray starts at an external receiver. Tangency alone is not a surface hit.
// Stable near-root computation avoids cancellation near the surface.
export function sphericalSurfaceHit({radiusM,origin,direction}){
 if(!Number.isFinite(radiusM)||radiusM<=0)throw new RangeError('Invalid radius');
 const p=vec(origin),d=unit(direction),r=Math.hypot(...p);
 if(r<radiusM-1e-6)throw new RangeError('Receiver inside surface');
 const c=Math.max(0,(r-radiusM)*(r+radiusM)),b=dot(p,d),disc=b*b-c;
 if(b>=0||disc<=0)return null;
 const distanceM=c/(-b+Math.sqrt(disc));
 const position=p.map((v,i)=>v+d[i]*distanceM);
 return {position,normal:unit(position),distanceM};
}
export function reflectedSurfaceRay({radiusM,origin,direction,wavelengthM,incidentIrradianceAt,reflectanceAt,transmittance=()=>1}){
 if(!Number.isFinite(wavelengthM)||wavelengthM<=0)throw new RangeError('Invalid wavelength');
 const hit=sphericalSurfaceHit({radiusM,origin,direction});
 if(!hit)return 0;
 const L=surfaceReflectedRadiance({incidentIrradiance:incidentIrradianceAt(hit,wavelengthM),reflectance:reflectanceAt(hit,wavelengthM)});
 const t=transmittance({origin,direction:unit(direction),maxDistanceM:hit.distanceM,wavelengthM});
 if(!Number.isFinite(t)||t<0||t>1)throw new RangeError('Invalid transmission');
 return L*t;
}
