// Human-vision lighting scale for the existing draw path, not a post-process.
// Input: unexposed linear RGB radiance of a neutral unit-reflectance Lambert surface.
// The reference, exponent and vision thresholds are provisional research settings.
import {luminance,adaptationWhite} from './ObserverDisplay.js';
export const HUMAN_LIGHT_PARAMETERS=Object.freeze({
 referenceY:4.672201286047974, referenceAnchor:0.18, referenceReflectance:0.18,
 exponent:0.7, maxGain:100000, minRatio:1e-12, darkCd:0.005, brightCd:5
});
export function humanLightScale(white){
 if(!Array.isArray(white)||white.length!==3||!white.every(v=>Number.isFinite(v)&&v>=0))throw new RangeError('Invalid neutral radiance');
 const p=HUMAN_LIGHT_PARAMETERS;
 const Y=luminance(white)*p.referenceReflectance,cd=683*Y;
 if(!Number.isFinite(cd))throw new RangeError('Environment luminance exceeds range');
 const t=Math.max(0,Math.min(1,(Math.log10(Math.max(cd,1e-9))-Math.log10(p.darkCd))/(Math.log10(p.brightCd)-Math.log10(p.darkCd))));
 const cone=t*t*(3-2*t);
 const gain=Math.min(p.maxGain,p.referenceAnchor/p.referenceY*Math.pow(Math.max(Y/p.referenceY,p.minRatio),-p.exponent));
 return Object.freeze({cd,cone,gain,factors:Object.freeze(adaptationWhite(white,cone))});
}
