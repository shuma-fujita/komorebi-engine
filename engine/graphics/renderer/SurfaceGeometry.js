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
export function frameObjects(snapshot,surfaces){
 if(!surfaces.length)return snapshot.objects;
 return [...snapshot.objects,...surfaces];
}
