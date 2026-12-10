// Column-major proper rotation: local X, Y, Z axes in render coordinates.
// No dependency on world coordinates or object types.
const dot=(a,b)=>a.reduce((s,v,i)=>s+v*b[i],0);
const cross=(a,b)=>[a[1]*b[2]-a[2]*b[1],a[2]*b[0]-a[0]*b[2],a[0]*b[1]-a[1]*b[0]];
const unit=a=>{const n=Math.hypot(...a);return n>1e-9?a.map(v=>v/n):null;};
export function validateRotation(value){
 if(!Array.isArray(value)||value.length!==9||!value.every(Number.isFinite))throw new TypeError("Invalid rotation");
 const x=value.slice(0,3),y=value.slice(3,6),z=value.slice(6,9);
 if([x,y,z].some(a=>Math.abs(dot(a,a)-1)>1e-6)||Math.abs(dot(x,y))>1e-6||Math.abs(dot(y,z))>1e-6||Math.abs(dot(z,x))>1e-6||Math.abs(dot(cross(x,y),z)-1)>1e-6)throw new RangeError("Rotation must be right-handed orthonormal axes");
 return Object.freeze([...value]);
}
const IDENTITY=Object.freeze([1,0,0,0,1,0,0,0,1]);
export function itemRotation(item){
 if(item.rotation)return item.rotation;
 const yaw=item.yaw||0;if(!yaw)return IDENTITY;
 const c=Math.cos(yaw),s=Math.sin(yaw);
 return [c,0,-s,0,1,0,s,0,c];
}
export function inverseRotate(m,v){
 return [dot(m.slice(0,3),v),dot(m.slice(3,6),v),dot(m.slice(6,9),v)];
}
export function cameraBasis(camera){
 const forward=unit(camera.target.map((v,i)=>v-camera.eye[i]));
 if(!forward)return null;
 const reference=camera.up??[0,1,0];
 const fallback=Math.abs(forward[0])<.9?[1,0,0]:[0,0,1];
 const right=unit(cross(forward,reference))??unit(cross(forward,fallback));
 return {forward,right,up:cross(right,forward)};
}
export function validateCameraUp(value){
 if(!Array.isArray(value)||value.length!==3||!value.every(Number.isFinite)||!unit(value))throw new TypeError("Invalid camera up");
 return Object.freeze(unit(value));
}
