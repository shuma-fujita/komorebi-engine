// Body-fixed Cartesian axes: +X prime meridian, +Y east, +Z north.
// Parent equatorial axes: +X reference equinox, +Y north, +Z negative RA.
// All positions use the same caller-selected length unit. No Universe dependency.
import {createLocalFrame,frameToWorld} from './local-frame.js';

export function createRotatingBodyFrame({origin,rotationAngle}){
 if(!Number.isFinite(rotationAngle))throw new TypeError('Invalid rotation angle');
 const c=Math.cos(rotationAngle),s=Math.sin(rotationAngle);
 return createLocalFrame({origin,east:{x:c,y:0,z:-s},up:{x:-s,y:0,z:-c},south:{x:0,y:1,z:0}});
}

// Compose an existing body-fixed observer frame with the body's parent pose.
// Works for any observer orientation, not only surface-aligned frames.
export function createInertialObserverFrame(bodyFrame,observerFrame){
 return frameToWorld(observerFrame,bodyFrame);
}
