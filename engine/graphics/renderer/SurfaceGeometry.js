import {itemRotation,inverseRotate} from './RenderPose.js';
// Generic surface data. No asset-specific lighting or rendering callbacks.
export function surfaceNormals(positions){
 const out=new Float32Array(positions.length);
 for(let i=0;i<positions.length;i+=9){
  const ax=positions[i+3]-positions[i],ay=positions[i+4]-positions[i+1],az=positions[i+5]-positions[i+2];
  const bx=positions[i+6]-positions[i],by=positions[i+7]-positions[i+1],bz=positions[i+8]-positions[i+2];
  const x=ay*bz-az*by,y=az*bx-ax*bz,z=ax*by-ay*bx,n=Math.hypot(x,y,z);
  for(let j=0;j<9;j+=3){out[i+j]=n?x/n:0;out[i+j+1]=n?y/n:1;out[i+j+2]=n?z/n:0;}
 }
 return out;
}

export function createSurface(positions,uvs){
 if(!positions.length)return null;
 if(positions.length%9||uvs&&uvs.length!==positions.length/3*2)throw new TypeError("Invalid surface geometry");
 return {id:Symbol("surface"),vertexCount:positions.length/3,positions,normals:surfaceNormals(positions),uvs:uvs||null};
}
export function surfaceItem(geometry,color,texture=null,emission=null){
 return {id:geometry.id,shape:"mesh",geometry,position:[0,0,0],yaw:0,opacity:1,visible:true,surface:{color,texture,...(emission?{emission}:{})}};
}
// Cached conservative plane bounds: skip the back pass when every triangle
// must face the camera. Winding, not world height or asset type, defines a side.
const backBounds=new WeakMap(),backIds=new WeakMap();
function canSeeBack(item,eye){
 const g=item.geometry;
 let bound=backBounds.get(g);
 if(!bound){
  const lo=[Infinity,Infinity,Infinity],hi=[-Infinity,-Infinity,-Infinity];let offset=-Infinity;
  const p=g.positions;
  for(let i=0;i<p.length;i+=9){
   const ux=p[i+3]-p[i],uy=p[i+4]-p[i+1],uz=p[i+5]-p[i+2];
   const vx=p[i+6]-p[i],vy=p[i+7]-p[i+1],vz=p[i+8]-p[i+2];
   const n=[uy*vz-uz*vy,uz*vx-ux*vz,ux*vy-uy*vx],len=Math.hypot(...n);
   if(!len)continue;
   for(let j=0;j<3;j++){n[j]/=len;lo[j]=Math.min(lo[j],n[j]);hi[j]=Math.max(hi[j],n[j]);}
   offset=Math.max(offset,n[0]*p[i]+n[1]*p[i+1]+n[2]*p[i+2]);
  }
  bound={lo,hi,offset};backBounds.set(g,bound);
 }
 if(bound.offset===-Infinity)return false;
 const delta=eye.map((v,i)=>v-item.position[i]);
 const local=item.rotation||item.yaw?inverseRotate(itemRotation(item),delta):delta;
 let lower=-bound.offset;
 for(let i=0;i<3;i++)lower+=local[i]*(local[i]>=0?bound.lo[i]:bound.hi[i]);
 return lower<=1e-6;
}
function backId(item){
 let ids=backIds.get(item.geometry);
 if(!ids){ids=new Map();backIds.set(item.geometry,ids);}
 if(!ids.has(item.id))ids.set(item.id,Symbol('back face'));
 return ids.get(item.id);
}
export function frameObjects(snapshot,surfaces){
 const items=surfaces.length?[...snapshot.objects,...surfaces]:snapshot.objects;
 const backs=[];
 for(const item of items){
  const opacity=item.opacity*(item.geometry.backOpacity??0);
  if(item.visible&&opacity>.005&&canSeeBack(item,snapshot.camera.eye))
   backs.push({...item,id:backId(item),opacity,drawSide:'back'});
 }
 return backs.length?[...items,...backs]:items;
}

// Independent mesh caster candidates never become normal/relight/alpha draws.
// Preserve caller-supplied facade surfaces and the legacy route when omitted.
export function frameShadowObjects(snapshot,surfaces,objects){
 if(snapshot.shadowObjects===undefined)return [objects,objects];
 return snapshot.shadowObjects.map(list=>surfaces.length?[...list,...surfaces]:list);
}
