import {isotropicPropagation,spectralIrradianceAt} from './isotropic-propagation.js';
import {reflectedSphereIrradiance} from './diffuse-reflection.js';
// Source spectra are supplied by the application; no Universe dependency.
// Positions in one Cartesian frame, metres. Spectral density in SI.
const sub=(a,b)=>a.map((v,i)=>v-b[i]);
function spectrum(fn,w){const v=fn(w);if(!Number.isFinite(v)||v<0)throw new RangeError('Invalid spectrum');return v;}
function attenuate(path,origin,direction,distance,w){
 const t=path({origin,direction,maxDistanceM:distance,wavelengthM:w});
 if(!Number.isFinite(t)||t<0||t>1)throw new RangeError('Invalid transmission');
 return t;
}
const vacuum=()=>1;
export function directRadiation({emitter,receiverPositionM,transmission=vacuum}){
 const p=isotropicPropagation({sourcePositionM:emitter.positionM,receiverPositionM,radiusM:emitter.radiusM,luminosityW:emitter.luminosityW});
 const distance=p.distanceM-emitter.radiusM;
 const unattenuated=w=>spectralIrradianceAt(p,spectrum(emitter.spectralLuminosity,w));
 return Object.freeze({direction:p.direction,distanceM:p.distanceM,angularRadiusRad:p.angularRadiusRad,
  unattenuated,spectralIrradiance:w=>unattenuated(w)*attenuate(transmission,receiverPositionM,p.direction,distance,w)});
}
export function reflectedRadiation({emitter,reflector,receiverPositionM,incidentTransmission=vacuum,transmission=vacuum}){
 const incoming=directRadiation({emitter,receiverPositionM:reflector.positionM,transmission:incidentTransmission});
 const p=isotropicPropagation({sourcePositionM:reflector.positionM,receiverPositionM,radiusM:reflector.radiusM,luminosityW:0});
 const receiverDirection=sub(receiverPositionM,reflector.positionM);
 const factor=reflectedSphereIrradiance({incidentIrradiance:1,reflectance:reflector.diffuseReflectance,radiusM:reflector.radiusM,receiverDistanceM:p.distanceM,sourceDirection:incoming.direction,receiverDirection});
 const unattenuated=w=>incoming.spectralIrradiance(w)*factor;
 return Object.freeze({direction:p.direction,distanceM:p.distanceM,angularRadiusRad:p.angularRadiusRad,
  unattenuated,spectralIrradiance:w=>unattenuated(w)*attenuate(transmission,receiverPositionM,p.direction,p.distanceM-reflector.radiusM,w)});
}
// Sky radiance uses the same unattenuated source spectrum; the medium solver
// applies source-to-scatterer and scatterer-to-observer extinction itself.
export function scatteredRadiation({medium,origin,viewDirection,sources,steps=32,lightSteps=64}){
 return w=>sources.reduce((sum,source)=>sum+medium.singleScattering({origin,viewDirection,sourceDirection:source.direction,wavelengthM:w,incidentIrradiance:source.unattenuated(w),steps,lightSteps}),0);
}
