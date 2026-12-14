import {cameraBasis,itemRotation} from './RenderPose.js';
import {castsDirectionalShadow} from './ShadowCasters.js';
import {SHADOW_EXTRUSION} from './ShadowVolume.js';

// Per-view visibility; immutable geometry identity and exact pose determine bounds.
// Bounds are occludees only. Only real opaque triangles can cover depth cells.
const dot=(a,b)=>a[0]*b[0]+a[1]*b[1]+a[2]*b[2];
const neg=n=>n.map(v=>-v);
const support=(b,n)=>n[0]*(n[0]>=0?b.hi[0]:b.lo[0])+n[1]*(n[1]>=0?b.hi[1]:b.lo[1])+n[2]*(n[2]>=0?b.hi[2]:b.lo[2]);
function union(items){const lo=[Infinity,Infinity,Infinity],hi=[-Infinity,-Infinity,-Infinity];for(const b of items)for(let i=0;i<3;i++){lo[i]=Math.min(lo[i],b.lo[i]);hi[i]=Math.max(hi[i],b.hi[i]);}return {lo,hi};}
function treeFor(items){
 if(!items.length)return null;
 const b=union(items);
 if(items.length<=8)return {...b,items};
 const axis=[0,1,2].reduce((a,i)=>b.hi[i]-b.lo[i]>b.hi[a]-b.lo[a]?i:a,0);
 const ordered=items.slice().sort((a,b)=>a.lo[axis]+a.hi[axis]-b.lo[axis]-b.hi[axis]),mid=ordered.length>>1;
 return {...b,children:[treeFor(ordered.slice(0,mid)),treeFor(ordered.slice(mid))]};
}
function walk(node,accept,out,stats){if(!node)return;stats.checks++;if(!accept(node))return;if(node.children){for(const child of node.children)walk(child,accept,out,stats);}else for(const e of node.items){stats.checks++;if(accept(e))out.push(e);}}
function project(p,c){const d=p.map((v,i)=>v-c.eye[i]),z=dot(d,c.forward);return [dot(d,c.right)*c.sx/z,dot(d,c.up)*c.sy/z,z];}
function projected(b,c){const q=[];for(const x of [b.lo[0],b.hi[0]])for(const y of [b.lo[1],b.hi[1]])for(const z of [b.lo[2],b.hi[2]])q.push(project([x,y,z],c));if(q.some(p=>p[2]<=c.near+.01))return null;return {x0:Math.min(...q.map(p=>p[0])),x1:Math.max(...q.map(p=>p[0])),y0:Math.min(...q.map(p=>p[1])),y1:Math.max(...q.map(p=>p[1])),z:Math.min(...q.map(p=>p[2]))};}
function cameraFor(camera,aspect){
 const basis=cameraBasis(camera);if(!basis||!Number.isFinite(aspect)||aspect<=0)return null;
 const sy=1/Math.tan(camera.fovDegrees*Math.PI/360),sx=sy/aspect;
 if(!Number.isFinite(sx)||!Number.isFinite(sy))return null;
 const {forward:f,right,up}=basis,r=right.map(v=>v*sx),u=up.map(v=>v*sy);
 const planes=[f,r.map((v,i)=>f[i]+v),r.map((v,i)=>f[i]-v),u.map((v,i)=>f[i]+v),u.map((v,i)=>f[i]-v)].map((n,i)=>({n,offset:-dot(n,camera.eye)-(i===0?camera.near:0)+1}));
 return {...basis,eye:camera.eye,near:camera.near,sx,sy,planes};
}
const frustum=(b,c)=>c.planes.every(p=>support(b,p.n)+p.offset>=0);
function edge(a,b,q){return (b[0]-a[0])*(q[1]-a[1])-(b[1]-a[1])*(q[0]-a[0]);}
function gridFor(entries,c){
 const candidates=[];
 for(const e of entries){
  if(!e.item.visible||e.item.opacity<.999||e.item.surface||e.item.geometry.side==='front')continue;
  const b=projected(e,c);if(!b||b.z>100)continue;
  const area=Math.max(0,Math.min(1,b.x1)-Math.max(-1,b.x0))*Math.max(0,Math.min(1,b.y1)-Math.max(-1,b.y0));
  if(area>.1)candidates.push({e,area});
 }
 candidates.sort((a,b)=>b.area-a.area);
 const n=32,step=2/n,data=new Float64Array(n*n);data.fill(Infinity);let covered=0,triangles=0;
 for(const {e} of candidates.slice(0,8)){
  const p=e.item.geometry.positions,m=itemRotation(e.item),o=e.item.position;
  const vertex=i=>project([m[0]*p[i]+m[3]*p[i+1]+m[6]*p[i+2]+o[0],m[1]*p[i]+m[4]*p[i+1]+m[7]*p[i+2]+o[1],m[2]*p[i]+m[5]*p[i+1]+m[8]*p[i+2]+o[2]],c);
  if(p.length>9*2048)continue;
  for(let i=0;i<p.length;i+=9){
   if(++triangles>4096)break;
   const a=vertex(i),b=vertex(i+3),d=vertex(i+6);if([a,b,d].some(v=>v[2]<=c.near+.01))continue;
   const sign=Math.sign(edge(a,b,d));if(!sign)continue;
   const x0=Math.max(0,Math.floor((Math.min(a[0],b[0],d[0])+1)/step)),x1=Math.min(n-1,Math.floor((Math.max(a[0],b[0],d[0])+1)/step));
   const y0=Math.max(0,Math.floor((Math.min(a[1],b[1],d[1])+1)/step)),y1=Math.min(n-1,Math.floor((Math.max(a[1],b[1],d[1])+1)/step));
   const depth=Math.max(a[2],b[2],d[2])+.1;
   for(let y=y0;y<=y1;y++)for(let x=x0;x<=x1;x++){
    const l=-1+x*step,t=-1+y*step;
    if([[l,t],[l+step,t],[l,t+step],[l+step,t+step]].every(q=>sign*edge(a,b,q)>1e-8&&sign*edge(b,d,q)>1e-8&&sign*edge(d,a,q)>1e-8)){
     const k=y*n+x;if(data[k]===Infinity)covered++;data[k]=Math.min(data[k],depth);
    }
   }
  }
  if(triangles>4096)break;
 }
 return {data,n,covered};
}
function hidden(b,c,grid,m){
 if(!grid.covered)return false;
 const p=projected(b,c);if(!p)return false;
 const n=grid.n,step=2/n;
 const x0=Math.max(0,Math.floor((p.x0-m+1)/step)),x1=Math.min(n-1,Math.floor((p.x1+m+1)/step)),y0=Math.max(0,Math.floor((p.y0-m+1)/step)),y1=Math.min(n-1,Math.floor((p.y1+m+1)/step));
 if(x0>x1||y0>y1)return false;
 for(let y=y0;y<=y1;y++)for(let x=x0;x<=x1;x++)if(!(grid.data[y*n+x]<p.z-.1))return false;
 return true;
}
function receiverPlanes(entries,d){
 if(!entries.length)return [];
 const a=Math.atan2(d[0],d[2]),r=[Math.cos(a),0,-Math.sin(a)],u=[-d[1]*Math.sin(a),Math.hypot(d[0],d[2]),-d[1]*Math.cos(a)];
 return [r,neg(r),u,neg(u)].map(n=>{const opposite=neg(n);let max=-Infinity;for(const b of entries)max=Math.max(max,support(b,opposite));return {n,offset:max+3};});
}
function shadowAccept(c,d,receivers){
 const shift=d.map(v=>-v*SHADOW_EXTRUSION),planes=c.planes.map(p=>({...p,slope:dot(p.n,shift)}));
 return b=>{let low=0,high=1;
  for(const p of planes){const v=p.offset+support(b,p.n);if(v+Math.max(0,p.slope)<0)return false;if(p.slope>0)low=Math.max(low,-v/p.slope);else if(p.slope<0)high=Math.min(high,-v/p.slope);}
  return low<=high+1e-9&&receivers.every(p=>support(b,p.n)+p.offset>=0);
 };
}
export function createMeshVisibility(){
 const local=new WeakMap();let staticTree=null,dynamicTree=null,staticPrevious=null,dynamicPrevious=null,staticUnknown=[],dynamicUnknown=[],memo=null;
 function bounds(item){
  const g=item.geometry;if(!Object.isFrozen(g)||!Object.isFrozen(g.positions))return null;
  let b=local.get(g);if(!b){const lo=[Infinity,Infinity,Infinity],hi=[-Infinity,-Infinity,-Infinity],p=g.positions;for(let i=0;i<p.length;i++){const k=i%3;lo[k]=Math.min(lo[k],p[i]);hi[k]=Math.max(hi[k],p[i]);}b={lo,hi};local.set(g,b);}
  const m=itemRotation(item),o=item.position,lo=[],hi=[];
  for(let i=0;i<3;i++){const n=[m[i],m[i+3],m[i+6]];lo[i]=o[i]-support(b,neg(n));hi[i]=o[i]+support(b,n);}
  return {lo,hi};
 }
 function same(a,b){return a.id===b.id&&a.geometry===b.geometry&&a.visible===b.visible&&a.opacity===b.opacity&&a.yaw===b.yaw&&a.castsShadow===b.castsShadow&&a.surface===b.surface&&a.position.every((v,i)=>v===b.position[i])&&(!a.rotation&&!b.rotation||a.rotation&&b.rotation&&a.rotation.every((v,i)=>v===b.rotation[i]));}
 // Contract: objects are normalized immutable snapshot items. External
 // receiver surfaces are retained by caller; unknown bounds disable receiver restriction.
 function select({objects,camera,aspect,width,height,sources=[],extraReceivers=[],staticCount=objects.length}){
  const c=cameraFor(camera,aspect);
  if(!c)return {objects,shadowObjects:[objects,objects],checks:0,cacheHit:0,gridCovered:0};
  const split=Math.max(0,Math.min(objects.length,staticCount));
  const fixed=objects.slice(0,split),moving=objects.slice(split);
  const equal=(a,b)=>b&&a.length===b.length&&a.every((o,i)=>o===b[i]||same(o,b[i]));
  const staticSame=equal(fixed,staticPrevious),dynamicSame=staticSame&&equal(moving,dynamicPrevious);
  function build(list,offset){const entries=[],unknown=[];list.forEach((item,i)=>{const order=i+offset,b=bounds(item);if(b)entries.push({...b,item,order});else unknown.push({item,order});});return {tree:treeFor(entries),unknown};}
  if(!staticSame){const b=build(fixed,0);staticTree=b.tree;staticUnknown=b.unknown;staticPrevious=fixed;}
  if(!dynamicSame){const b=build(moving,split);dynamicTree=b.tree;dynamicUnknown=b.unknown;dynamicPrevious=moving;}
  const unchanged=staticSame&&dynamicSame,unknown=[...staticUnknown,...dynamicUnknown];
  if(!unchanged)memo=null;
  const walkBoth=(accept,out,stats)=>{walk(staticTree,accept,out,stats);walk(dynamicTree,accept,out,stats);};
  // External surfaces are not occluders. Their world bounds are only used
  // as a conservative receiver envelope; invalid geometry disables restriction.
  let external=null,externalUnknown=false;
  if(extraReceivers.length){
   const boxes=[];
   for(const item of extraReceivers){
    const g=item?.geometry,p=g?.positions;
    if(!p?.length||!item.position?.every(Number.isFinite)||item.position.length!==3){externalUnknown=true;break;}
    const m=itemRotation(item),o=item.position,lo=[Infinity,Infinity,Infinity],hi=[-Infinity,-Infinity,-Infinity];
    for(let i=0;i<p.length;i+=3)for(let j=0;j<3;j++){
     const v=m[j]*p[i]+m[j+3]*p[i+1]+m[j+6]*p[i+2]+o[j];
     lo[j]=Math.min(lo[j],v);hi[j]=Math.max(hi[j],v);
    }
    if(!lo.every(Number.isFinite)||!hi.every(Number.isFinite)){externalUnknown=true;break;}
    const b={lo,hi};if(frustum(b,c))boxes.push(b);
   }
   if(boxes.length)external=union(boxes);
  }
  const key=JSON.stringify([camera.eye,camera.target,camera.up,camera.near,camera.fovDegrees,aspect,width,height,sources.map(s=>[s?.intensity,s?.direction]),externalUnknown,external]);
  if(unchanged&&!unknown.length&&memo?.key===key)return {...memo.result,cacheHit:1,staticRebuilt:0,dynamicRebuilt:0};
  const stats={checks:0},framed=[];walkBoth(b=>frustum(b,c),framed,stats);
  const grid=gridFor(framed,c),visible=framed.filter(b=>!hidden(b,c,grid,4/Math.max(1,Math.min(width??1,height??1))));
  const order=list=>list.slice().sort((a,b)=>a.order-b.order).map(e=>objects[e.order]);
  const draw=order([...visible,...unknown]);
  const shadowObjects=[0,1].map(k=>{
   const source=sources[k],d=source?.direction;
   if(!source?.intensity||!d||d[1]<=0)return [];
   if(d.length!==3||!d.every(Number.isFinite)||Math.abs(Math.hypot(...d)-1)>1e-5)return objects;
   const receiver=unknown.length||externalUnknown?[]:receiverPlanes(external?[...framed,external]:framed,d);
   const list=[];walkBoth(shadowAccept(c,d,receiver),list,stats);
   return order([...list,...unknown]).filter(castsDirectionalShadow);
  });
  const result={objects:draw,shadowObjects,checks:stats.checks,cacheHit:0,gridCovered:grid.covered,staticRebuilt:staticSame?0:1,dynamicRebuilt:dynamicSame?0:1};
  if(!unknown.length)memo={key,result};
  return result;
 }
 return {select,reset(){staticTree=null;dynamicTree=null;staticPrevious=null;dynamicPrevious=null;staticUnknown=[];dynamicUnknown=[];memo=null;}};
}
