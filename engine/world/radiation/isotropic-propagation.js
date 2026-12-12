// Vacuum propagation from a spherical, isotropic emitter, outside its surface.
// All positions are in metres in the same Cartesian frame. No body identity,
// clock, atmosphere, observer, display color or other Engine dependency.
// Irradiance is on a plane normal to the source direction (W/m²).
function vector(v){
 if(!Array.isArray(v)||v.length!==3||!v.every(Number.isFinite))throw new TypeError('Expected finite Cartesian position');
 return v;
}
export function isotropicPropagation({sourcePositionM,receiverPositionM,radiusM,luminosityW}){
 const s=vector(sourcePositionM),p=vector(receiverPositionM);
 if(!Number.isFinite(radiusM)||radiusM<=0||!Number.isFinite(luminosityW)||luminosityW<0)throw new RangeError('Invalid source');
 const delta=s.map((v,i)=>v-p[i]),distanceM=Math.hypot(...delta);
 if(!Number.isFinite(distanceM)||distanceM<radiusM)throw new RangeError('Receiver must be outside the emitting sphere');
 const inverseArea=(1/distanceM)/distanceM/(4*Math.PI);
 return Object.freeze({distanceM,direction:Object.freeze(delta.map(v=>v/distanceM)),angularRadiusRad:Math.asin(radiusM/distanceM),inverseArea,irradianceWm2:luminosityW*inverseArea});
}
// Apply the same geometric spreading to any spectral luminosity density.
// Input W/m of wavelength; output W/m² per metre of wavelength.
export function spectralIrradianceAt(propagation,spectralLuminosityWPerM){
 if(!Number.isFinite(spectralLuminosityWPerM)||spectralLuminosityWPerM<0)throw new RangeError('Invalid spectral luminosity');
 return spectralLuminosityWPerM*propagation.inverseArea;
}
