// Kinematic motion relative to an ellipsoid, independent of object type.
// Position is body-fixed Cartesian; altitude is ellipsoidal height.
// A local displacement is east/up/south in metres, not a force or velocity.
// Reproject the tangent step to constant requested height. Small simulation
// steps approximate surface arc motion; this is not a long-distance geodesic solver.
import {createSurfaceFrame} from './surface-frame.js';
import {localToWorld,worldToLocal,frameToLocal} from './local-frame.js';

export function createSurfaceMotion(coordinates){
 function positionAt(point){return coordinates.geodeticToEcef(point);}
 function pointAt(position){return coordinates.ecefToGeodetic(position);}
 function frameAt(position){return createSurfaceFrame(coordinates,pointAt(position));}
 function advance(position,{east=0,up=0,south=0}={}){
  if(![east,up,south].every(Number.isFinite))throw new TypeError('Displacement must be finite');
  const point=pointAt(position);
  if(east===0&&south===0&&up===0)return {...position};
  const frame=createSurfaceFrame(coordinates,point);
  const projected=pointAt(localToWorld({x:east,y:0,z:south},frame));
  return positionAt({...projected,height:point.height+up});
 }
 function poseIn(position,reference){return frameToLocal(frameAt(position),reference);}
 function positionIn(position,reference){return worldToLocal(position,reference);}
 return Object.freeze({positionAt,pointAt,frameAt,advance,poseIn,positionIn});
}
