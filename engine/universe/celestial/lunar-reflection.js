import {MOON_RADIUS_KM} from './kinematics.js';
// Homogeneous gray Lambert sphere approximation. Adopt geometric albedo 0.12
// as a reference and convert to Lambert hemispheric reflectance (3/2 factor).
// Real lunar regolith is non-Lambertian; no empirical phase curve or boost.
export const LUNAR_REFLECTOR=Object.freeze({radiusM:MOON_RADIUS_KM*1000,diffuseReflectance:.18,reflectionModel:'lambertian-gray'});
