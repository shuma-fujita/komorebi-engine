import {createRawHdrTarget} from './HdrFrame.js';
import {createRawHdrPass,createHdrObserverSession} from './HdrPass.js';

export function prepareHdrObserver(input){
 if(input==null)return null;
 const {inputExposure,white,interval=.25}=input;
 if(!Number.isFinite(inputExposure)||inputExposure<=0||!Number.isFinite(Math.fround(inputExposure))||Math.fround(inputExposure)===0||!Number.isFinite(Math.fround(1/inputExposure))||!Array.isArray(white)||white.length!==3||!white.every(v=>Number.isFinite(v)&&v>=0)||!Number.isFinite(interval)||interval<=0)throw new RangeError('Invalid HDR observer settings');
 return Object.freeze({inputExposure,white:Object.freeze([...white]),interval});
}
// The A backend stores physical radiance times the existing World input
// exposure. The final pass removes that scale exactly once.
export function hdrSkyFragment(source){
 return source.replace('precision mediump float;','precision highp float;').replace(/gl_FragColor=vec4\(skyDisplayRgb\(radiance\+distantRadiance\([^;]+;/,'gl_FragColor=vec4(radiance,1.0);');
}
export function hdrDiscFragment(source){
 return source.replace('precision mediump float;','precision highp float;').replace('return skyDisplayRgb(sky+L*coverage);','return sky+L*coverage;');
}
export function hdrPointFragment(source){
 return source.replace('precision mediump float;','precision highp float;').replace('gl_FragColor=vec4(skyDisplayRgb(base+vSourceColor*transmission*vStrength*profile*contrast),1.0);','gl_FragColor=vec4(vSourceColor*transmission*vStrength,profile);');
}
// No silent RGBA8 fallback. Float blending must be supported for the existing
// alpha/glow passes. All resources belong to the A context.
export function createMeshHdrA(gl,settings){
 if(!gl.getExtension('EXT_float_blend'))throw Error('HDR A requires float blending');
 const pass=createRawHdrPass(gl);let target=null,last=null,session=createHdrObserverSession(pass,{interval:settings.interval}),config=settings;
 return {
  update(next){if(next.interval!==config.interval||next.inputExposure!==config.inputExposure){session=createHdrObserverSession(pass,{interval:next.interval});last=null;}config=next;},
  begin(width,height){
   if(!target||target.width!==width||target.height!==height||target.scale!==config.inputExposure){
    const next=createRawHdrTarget(gl,{width,height,scale:config.inputExposure});target?.dispose();target=next;session.reset();last=null;
   }
   gl.bindFramebuffer(gl.FRAMEBUFFER,target.framebuffer);gl.viewport(0,0,width,height);
  },
  finish(now){
   const dt=last===null?0:Math.max(0,(now-last)/1000);last=now;
   return session.frame(target,config.white,dt,{framebuffer:null,width:target.width,height:target.height});
  },
  dispose(){target?.dispose();pass.dispose();}
 };
}
