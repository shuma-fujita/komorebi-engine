// A surface-aligned placement is a reference frame, not an object type.
// The caller supplies an ellipsoid coordinate model; no planetary dependency.
import {createLocalFrame,frameToWorld} from './local-frame.js';

export function createSurfaceFrame(coordinates,point){
  return createLocalFrame(coordinates.createGeodeticBasis(point));
}

// A local pose may have any orientation relative to the surface, including
// tilted or inverted poses. Height in point is measured along geodetic up.
export function placeAtSurface(coordinates,point,localPose){
  const surface=createSurfaceFrame(coordinates,point);
  return localPose===undefined?surface:frameToWorld(localPose,surface);
}
