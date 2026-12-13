// Human-vision lighting scale for the existing draw path, not a post-process.
// Input: unexposed linear RGB radiance of a neutral unit-reflectance Lambert surface.
// Ward (1994) contrast-based scale; assumed SDR display peak and adaptation.
// This is a display approximation, not an absolute retinal response model.
import {luminance,adaptationWhite} from './ObserverDisplay.js';
export const HUMAN_LIGHT_PARAMETERS=Object.freeze({
 displayPeakCd:100, displayAdaptationCd:50, referenceReflectance:0.18,
 darkCd:0.005, brightCd:5
});
export function humanLightScale(white){
 if(!Array.isArray(white)||white.length!==3||!white.every(v=>Number.isFinite(v)&&v>=0))throw new RangeError('Invalid neutral radiance');
 const p=HUMAN_LIGHT_PARAMETERS;
 const Y=luminance(white)*p.referenceReflectance,cd=683*Y;
 if(!Number.isFinite(cd))throw new RangeError('Environment luminance exceeds range');
 const t=Math.max(0,Math.min(1,(Math.log10(Math.max(cd,1e-9))-Math.log10(p.darkCd))/(Math.log10(p.brightCd)-Math.log10(p.darkCd))));
 const cone=t*t*(3-2*t);
 // Ward's contrast scale in photometric units, then normalize to SDR peak.
 const gain=683/p.displayPeakCd*Math.pow((1.219+Math.pow(p.displayAdaptationCd,.4))/(1.219+Math.pow(cd,.4)),2.5);
 return Object.freeze({cd,cone,gain,factors:Object.freeze(adaptationWhite(white,cone))});
}
