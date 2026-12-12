// Display adapter only. Inputs are linear RGB radiometric channels, with a
// caller-selected common exposure scale. No clock, sun position or horizon.
// Preserve channel ratios; never normalize each channel independently.
export function radiometricLight(rgb,exposure,direction){
 if(!Array.isArray(rgb)||rgb.length!==3||!rgb.every(v=>Number.isFinite(v)&&v>=0)||!Number.isFinite(exposure)||exposure<0)throw new RangeError('Invalid radiometric light');
 const scaled=rgb.map(v=>v*exposure),peak=Math.max(...scaled);
 if(!Number.isFinite(peak)||peak>16)throw new RangeError('Light exceeds renderer range; choose a common exposure');
 const light={linearRgb:peak===0?[0,0,0]:scaled.map(v=>v/peak),intensity:peak};
 return direction===undefined?light:{...light,direction};
}
