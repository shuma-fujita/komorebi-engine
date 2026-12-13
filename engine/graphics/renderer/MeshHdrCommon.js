export function prepareHdrObserver(input){
 if(input==null)return null;
 const {inputExposure,white,interval=.25}=input;
 if(!Number.isFinite(inputExposure)||inputExposure<=0||!Number.isFinite(Math.fround(inputExposure))||Math.fround(inputExposure)===0||!Number.isFinite(Math.fround(1/inputExposure))||!Array.isArray(white)||white.length!==3||!white.every(v=>Number.isFinite(v)&&v>=0)||!Number.isFinite(interval)||interval<=0)throw new RangeError('Invalid HDR observer settings');
 return Object.freeze({inputExposure,white:Object.freeze([...white]),interval});
}
// Both mesh backends stores physical radiance times the existing World input
// exposure. The final pass removes that scale exactly once.
export function hdrSkyFragment(source){
 return source.replace('precision mediump float;','precision highp float;').replace('gl_FragColor=vec4(uHumanSkyEnabled>0.5?humanSkyDisplay(combined):skyDisplayRgb(combined),1.0);','gl_FragColor=vec4(radiance,1.0);');
}
export function hdrDiscFragment(source){
 return source.replace('precision mediump float;','precision highp float;').replace('return uHumanSkyEnabled>0.5?humanSkyDisplay(sky+L*coverage):skyDisplayRgb(sky+L*coverage);','return sky+L*coverage;');
}
export function hdrPointFragment(source){
 return source.replace('precision mediump float;','precision highp float;').replace('gl_FragColor=vec4(uHumanSkyEnabled>0.5?humanSkyDisplay(combined):skyDisplayRgb(combined),1.0);','gl_FragColor=vec4(vSourceColor*transmission*vStrength,profile);');
}
