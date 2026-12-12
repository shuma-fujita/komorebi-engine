import {SUN_RADIUS_KM} from './kinematics.js';
import {createThermalEmitter} from './thermal-emission.js';
// IAU nominal solar radius, luminosity and effective temperature (2015 B3).
// A spherical isotropic emitter; solar variability and spectral lines omitted.
export const SOLAR_EMITTER=createThermalEmitter({radiusM:SUN_RADIUS_KM*1000,luminosityW:3.828e26,temperatureK:5772});
