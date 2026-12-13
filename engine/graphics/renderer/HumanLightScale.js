// Fixed radiance-to-display scale, independent of scene luminance and time.
// Provisional SDR calibration: 18% neutral reference near 0.18 display-linear
// at the measured 3200 cd/m² reference scene. No dark adaptation or color correction.
import {luminance} from './ObserverDisplay.js';
export const HUMAN_LIGHT_PARAMETERS=Object.freeze({gain:.047,referenceReflectance:.18});
export function humanLightScale(white){
 if(!Array.isArray(white)||white.length!==3||!white.every(v=>Number.isFinite(v)&&v>=0))throw new RangeError('Invalid neutral radiance');
 const cd=683*luminance(white)*HUMAN_LIGHT_PARAMETERS.referenceReflectance;
 if(!Number.isFinite(cd))throw new RangeError('Environment luminance exceeds range');
 return Object.freeze({cd,cone:1,gain:HUMAN_LIGHT_PARAMETERS.gain,factors:Object.freeze([1,1,1])});
}
