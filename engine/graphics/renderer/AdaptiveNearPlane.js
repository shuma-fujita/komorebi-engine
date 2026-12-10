// Renderer-neutral adaptive near plane. All lengths use scene units.
// The caller supplies scene policy and optional bounds to preserve; no game,
// terrain, camera controller or rendering backend dependency.
export function adaptiveNearPlane(pose,{
 referenceHeight, minNear=.1, maxNear=6, baseNear=4,
 lowHeight=15, highHeight=80, boostStart=250, boostFull=450,
 protectedSphere=null, far=pose?.far??2200
}={}){
 const eye=pose?.eye,target=pose?.target;
 const vec=v=>Array.isArray(v)&&v.length===3&&v.every(Number.isFinite);
 if(![minNear,maxNear,baseNear,lowHeight,highHeight,boostStart,boostFull,far].every(Number.isFinite)||
    !(minNear>0&&minNear<=baseNear&&baseNear<=maxNear&&maxNear<far&&highHeight>lowHeight&&boostFull>boostStart))
  throw new RangeError('Invalid adaptive near plane policy');
 if(!vec(eye)||!vec(target)||!Number.isFinite(referenceHeight))return minNear;
 const height=Math.min(eye[1],referenceHeight);
 if(height<=lowHeight)return minNear;
 const t=Math.min(1,(height-lowHeight)/(highHeight-lowHeight));
 const boost=Math.max(0,Math.min(1,(height-boostStart)/(boostFull-boostStart)));
 const desired=minNear+(baseNear-minNear)*t+(maxNear-baseNear)*boost;
 const direction=target.map((v,i)=>v-eye[i]),distance=Math.hypot(...direction);
 if(!(distance>0))return minNear;
 if(!protectedSphere)return desired;
 const {center,radius,clearance=0}=protectedSphere;
 if(!vec(center)||!Number.isFinite(radius)||radius<0||!Number.isFinite(clearance)||clearance<0)return minNear;
 const depth=center.reduce((sum,v,i)=>sum+(v-eye[i])*direction[i]/distance,0);
 return Math.max(minNear,Math.min(desired,depth-radius-clearance));
}
