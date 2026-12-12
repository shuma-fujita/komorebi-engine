import {createRawHdrPair} from './HdrComposite.js';
import {createRawHdrCompositePass} from './HdrCompositePass.js';
import {createRawHdrPass,createHdrObserverSession} from './HdrPass.js';

export {prepareHdrObserver,hdrSkyFragment,hdrDiscFragment,hdrPointFragment} from './MeshHdrCommon.js';
// All resources belong to the A context. No fixed float blending.
export function createMeshHdrA(gl,settings){
 const pass=createRawHdrPass(gl);let composite;try{composite=createRawHdrCompositePass(gl);}catch(e){pass.dispose();throw e;}
 let pair=null,swaps=0,last=null,session=createHdrObserverSession(pass,{interval:settings.interval}),config=settings;
 return {
  update(next){if(next.interval!==config.interval||next.inputExposure!==config.inputExposure){session=createHdrObserverSession(pass,{interval:next.interval});last=null;}config=next;},
  begin(width,height){
   if(!pair||pair.width!==width||pair.height!==height||pair.scale!==config.inputExposure){
    const next=createRawHdrPair(gl,{width,height,scale:config.inputExposure});pair?.dispose();pair=next;session.reset();last=null;
   }
   swaps=0;gl.bindFramebuffer(gl.FRAMEBUFFER,pair.current().framebuffer);gl.viewport(0,0,width,height);
  },
  composite(draws){const result=composite.execute(pair,draws);swaps+=result.swaps;gl.bindFramebuffer(gl.FRAMEBUFFER,result.target.framebuffer);},
  finish(now){
   const target=pair.current();
   const dt=last===null?0:Math.max(0,(now-last)/1000);last=now;
   return {...session.frame(target,config.white,dt,{framebuffer:null,width:target.width,height:target.height}),swaps};
  },
  dispose(){pair?.dispose();composite.dispose();pass.dispose();}
 };
}
