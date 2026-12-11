// Observer-relative photometry of self-luminous celestial sources.
// Apparent magnitude is measured flux, not intrinsic luminosity or physical radius.
export function relativeFlux(magnitude,referenceMagnitude=0){
 if(!Number.isFinite(magnitude)||!Number.isFinite(referenceMagnitude))throw new TypeError('Invalid magnitude');
 const flux=10**(-0.4*(magnitude-referenceMagnitude));
 if(!Number.isFinite(flux))throw new RangeError('Magnitude outside numeric range');
 return flux;
}
// ICRS/J2000-style equatorial axes: +X at RA zero, +Y north,
// +Z at negative RA (positive hour angle in kinematics.js).
export function inertialDirection(raRadians,decRadians){
 if(!Number.isFinite(raRadians)||!Number.isFinite(decRadians)||Math.abs(decRadians)>Math.PI/2)throw new RangeError('Invalid equatorial coordinates');
 const c=Math.cos(decRadians);
 return Object.freeze([c*Math.cos(raRadians),Math.sin(decRadians),-c*Math.sin(raRadians)]);
}
// B-V is observed colour index; retain unknown values explicitly.
// No assumption about display RGB, point size, or atmospheric extinction.
export function createObservedStar({id,raRadians,decRadians,magnitude,colorIndex=null}){
 if(typeof id!=='string'||!id.trim()||(colorIndex!==null&&!Number.isFinite(colorIndex)))throw new TypeError('Invalid star');
 return Object.freeze({id,direction:inertialDirection(raRadians,decRadians),magnitude,relativeFlux:relativeFlux(magnitude),colorIndex});
}
export function createObservedStarField(rows){
 if(!Array.isArray(rows))throw new TypeError('Expected star rows');
 const ids=new Set();
 return Object.freeze(rows.map(row=>{
  const star=createObservedStar(row);
  if(ids.has(star.id))throw new RangeError('Duplicate star ID: '+star.id);
  ids.add(star.id);return star;
 }));
}
