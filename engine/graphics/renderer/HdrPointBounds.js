// Conservative sprite bounds, with uncertainty isolated. Shader max size 12px.
export function distantHdrBounds(position,basis,state,width,height){
 const d=[0,1,2].map(i=>basis[0][i]*position[0]+basis[1][i]*position[1]+basis[2][i]*position[2]);
 const dot=(a,b)=>a.reduce((s,v,i)=>s+v*b[i],0),z=dot(d,state.forward);
 // The vertex shader rejects depth <= .001; leave a generous rounding margin.
 if(z<-.01)return false;
 if(!Number.isFinite(z)||z<=.01)return null;
 const x=dot(d,state.right)/dot(state.right,state.right)/z,y=dot(d,state.up)/dot(state.up,state.up)/z;
 const px=(x+1)*width/2,py=(y+1)*height/2,pad=10+Math.ceil(Math.max(width,height)*.0001/z);
 const b=[Math.floor(px-pad),Math.floor(py-pad),Math.ceil(px+pad),Math.ceil(py+pad)];
 return b.every(Number.isSafeInteger)?b:null;
}
