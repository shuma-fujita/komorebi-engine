import {createRawHdrTarget} from './HdrFrame.js';
import {createRawHdrPass,createHdrObserverSession} from './HdrPass.js';

export {prepareHdrObserver,hdrSkyFragment,hdrDiscFragment,hdrPointFragment} from './MeshHdrCommon.js';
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
