// Temporary compatibility facade for existing callers. The canonical
// Universe and World implementations do not import one another.
// Remove after downstream callers compose their own coordinate adapter.
import {geodeticToEcef,ecefToGeodetic,createGeodeticBasis} from './earth-wgs84.js';
import {createLocalFrame as createFrame,worldVectorToLocal,localVectorToWorld,worldToLocal,localToWorld} from '../../world/coordinates/local-frame.js';
export {WGS84,geodeticToEcef,ecefToGeodetic,surfaceNormal} from './earth-wgs84.js';
export function createLocalFrame(point){return createFrame(createGeodeticBasis(point));}
export {worldVectorToLocal as ecefVectorToLocal,localVectorToWorld as localVectorToEcef,worldToLocal as ecefToLocal,localToWorld as localToEcef};
export function geodeticToLocal(point,frame){return worldToLocal(geodeticToEcef(point),frame);}
export function localToGeodetic(point,frame){return ecefToGeodetic(localToWorld(point,frame));}
