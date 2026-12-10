// Cartesian frame transform, independent of any planet or other Engine.
// The supplied orthonormal basis uses the established local +X/+Y/+Z
// axis keys east/up/south; they are labels for axes, not geographic calculations.
function finite(value,name){
 if(typeof value!=="number"||!Number.isFinite(value))throw new TypeError(`${name} must be a finite number`);
 return value;
}
function vector(v){return {x:finite(v.x,"x"),y:finite(v.y,"y"),z:finite(v.z,"z")};}
function dot(a,b){return a.x*b.x+a.y*b.y+a.z*b.z;}
export function createLocalFrame({origin,east,up,south}){
 return Object.freeze({origin:Object.freeze(vector(origin)),east:Object.freeze(vector(east)),up:Object.freeze(vector(up)),south:Object.freeze(vector(south))});
}
export function worldVectorToLocal(direction,frame){
  const v=vector(direction);
  return {x:dot(v,frame.east),y:dot(v,frame.up),z:dot(v,frame.south)};
}

export function localVectorToWorld(direction,frame){
  const {x,y,z}=vector(direction),{east,up,south}=frame;
  return {x:x*east.x+y*up.x+z*south.x,y:x*east.y+y*up.y+z*south.y,z:x*east.z+y*up.z+z*south.z};
}

export function worldToLocal(point,frame){
  const {x,y,z}=vector(point),o=frame.origin;
  return worldVectorToLocal({x:x-o.x,y:y-o.y,z:z-o.z},frame);
}

export function localToWorld(point,frame){
  const v=localVectorToWorld(point,frame),o=frame.origin;
  return {x:v.x+o.x,y:v.y+o.y,z:v.z+o.z};
}

// Express a rigid frame in another frame without changing its world pose.
// The axis names are local X/Y/Z labels, not a requirement to face east.
export function frameToLocal(frame,reference){
  return createLocalFrame({
    origin:worldToLocal(frame.origin,reference),
    east:worldVectorToLocal(frame.east,reference),
    up:worldVectorToLocal(frame.up,reference),
    south:worldVectorToLocal(frame.south,reference)
  });
}

// Compose a child pose expressed in its parent's coordinates.
export function frameToWorld(frame,reference){
  return createLocalFrame({
    origin:localToWorld(frame.origin,reference),
    east:localVectorToWorld(frame.east,reference),
    up:localVectorToWorld(frame.up,reference),
    south:localVectorToWorld(frame.south,reference)
  });
}

// Packed numeric arrays for bulk geometry placement. The anchor is the
// source chart origin (x,0,z); the destination pose keeps the legacy chart
// coordinates x/y/z and three local unit axes. No map or object dependency.
export function rotatePoseVector(p,v){
 if(!p)return v;
 return p.east.map((e,i)=>e*v[0]+p.up[i]*v[1]+p.south[i]*v[2]);
}
export function transformPosePoint(p,v){
 if(!p)return v;
 const q=rotatePoseVector(p,[v[0]-p.x,v[1],v[2]-p.z]);
 return [q[0]+p.x,q[1]+p.y,q[2]+p.z];
}
export function inversePoseVector(p,v){
 if(!p)return v;
 return [p.east,p.up,p.south].map(a=>a[0]*v[0]+a[1]*v[1]+a[2]*v[2]);
}
export function inversePosePoint(p,v){
 if(!p)return v;
 const q=inversePoseVector(p,[v[0]-p.x,v[1]-p.y,v[2]-p.z]);
 return [q[0]+p.x,q[1],q[2]+p.z];
}
