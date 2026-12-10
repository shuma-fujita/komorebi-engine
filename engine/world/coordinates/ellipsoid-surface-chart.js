// Local ellipsoid surface chart. X/Z lie in the reference frame;
// surfaceY intersects the ellipsoid along the frame's local Y axis.
// The caller supplies shape and an orthonormal frame; no map dependency.
import {localToWorld} from './local-frame.js';

export function createEllipsoidSurfaceChart({semiMajorAxis:a,flattening:f},frame){
 if(!Number.isFinite(a)||a<=0||!Number.isFinite(f)||f<0||f>=1)throw new RangeError('Invalid ellipsoid shape');
 const b=a*(1-f),a2=a*a,b2=b*b,up=frame.up;
 const metric=(v,w)=>(v.x*w.x+v.y*w.y)/a2+v.z*w.z/b2;
 const aa=metric(up,up);
 function surfaceY(x,z){
  const q=localToWorld({x,y:0,z},frame);
  const bb=2*metric(q,up),cc=metric(q,q)-1;
  const disc=bb*bb-4*aa*cc;
  if(!(disc>=0))throw new RangeError('surface outside local ellipsoid chart');
  // Upper intersection, stable near the surface. Alternate expression
  // avoids cancellation or division by zero for origins below the body.
  const root=Math.sqrt(disc),den=bb+root;
  return bb>0&&den!==0?-2*cc/den:(-bb+root)/(2*aa);
 }
 function projectLocal(point){
  return {x:point.x,y:surfaceY(point.x,point.z)+(point.y??0),z:point.z};
 }
 return Object.freeze({surfaceY,projectLocal});
}
