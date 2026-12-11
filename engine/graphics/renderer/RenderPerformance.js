// Optional, asynchronous GPU elapsed timing. Never waits for the GPU.
const pending=new WeakSet();
export function beginGpuTiming(renderer,sample){
 const gl=renderer.gl??renderer.renderer?.getContext();
 if(!gl||pending.has(gl))return null;
 try{
  const ext2=gl.getExtension('EXT_disjoint_timer_query_webgl2');
  const ext1=ext2?null:gl.getExtension('EXT_disjoint_timer_query');
  const ext=ext2||ext1;
  if(!ext){sample.gpuStatus='unsupported';return null;}
  const q=ext2?gl.createQuery():ext.createQueryEXT();
  if(!q)return null;
  if(ext2)gl.beginQuery(ext.TIME_ELAPSED_EXT,q);else ext.beginQueryEXT(ext.TIME_ELAPSED_EXT,q);
  pending.add(gl);
  sample.gpuStatus='pending';
  return {gl,ext,ext2,q,sample};
 }catch{sample.gpuStatus='unavailable';return null;}
}
export function endGpuTiming(token){
 if(!token)return;
 const {gl,ext,ext2,q,sample}=token;
 const cleanup=()=>{try{if(ext2)gl.deleteQuery(q);else ext.deleteQueryEXT(q);}catch{}pending.delete(gl);};
 try{if(ext2)gl.endQuery(ext.TIME_ELAPSED_EXT);else ext.endQueryEXT(ext.TIME_ELAPSED_EXT);}
 catch{sample.gpuStatus='unavailable';cleanup();return;}
 const started=performance.now();
 function poll(){
  try{
   if(gl.isContextLost()||gl.getParameter(ext.GPU_DISJOINT_EXT)){sample.gpuStatus='disjoint';cleanup();return;}
   const ready=ext2?gl.getQueryParameter(q,gl.QUERY_RESULT_AVAILABLE):ext.getQueryObjectEXT(q,ext.QUERY_RESULT_AVAILABLE_EXT);
   if(ready){
    sample.gpuMs=(ext2?gl.getQueryParameter(q,gl.QUERY_RESULT):ext.getQueryObjectEXT(q,ext.QUERY_RESULT_EXT))/1e6;
    sample.gpuStatus='ok';cleanup();return;
   }
   if(performance.now()-started>1500){sample.gpuStatus='timeout';cleanup();return;}
   setTimeout(poll,50);
  }catch{sample.gpuStatus='unavailable';cleanup();}
 }
 setTimeout(poll,50);
}
