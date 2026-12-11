// Count successful render submissions using monotonic animation timestamps.
export function createFrameRateMeter(onSample){
 let start=null,count=0;
 return {
  frame(now){
   if(!Number.isFinite(now))return;
   if(start===null||now<start){start=now;count=0;return;}
   count++;
   const elapsed=now-start;
   if(elapsed>=1000){onSample(count*1000/elapsed);start=now;count=0;}
  },
  reset(){start=null;count=0;onSample(null);}
 };
}
