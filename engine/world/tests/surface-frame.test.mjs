import test from 'node:test';
import {createEllipsoidCoordinates} from '../coordinates/ellipsoid.js';
import {createLocalFrame,localToWorld,worldToLocal,localVectorToWorld,frameToLocal,frameToWorld} from '../coordinates/local-frame.js';
import {createSurfaceFrame,placeAtSurface} from '../coordinates/surface-frame.js';

const model=createEllipsoidCoordinates({semiMajorAxis:6378137,flattening:1/298.257223563});
function near(a,b,t=1e-8){if(!Number.isFinite(a)||Math.abs(a-b)>t)throw Error(a+' != '+b);}
function vec(a,b,t){for(const k of ['x','y','z'])near(a[k],b[k],t);}
function distance(a,b){return Math.hypot(a.x-b.x,a.y-b.y,a.z-b.z);}
const child=createLocalFrame({origin:{x:2,y:3,z:4},east:{x:0,y:1,z:0},up:{x:-1,y:0,z:0},south:{x:0,y:0,z:1}});

test('Surface placement preserves local size and aligns height with geodetic up',()=>{
 for(const latitude of [-90,-45,0,35.78,90])for(const longitude of [-180,0,139.9,180]){
  const point={latitude,longitude,height:100};
  const pose=placeAtSurface(model,point);
  const top=localToWorld({x:0,y:12,z:0},pose);
  near(model.ecefToGeodetic(top).height,112,1e-6);
  near(distance(top,pose.origin),12);
  vec(pose.up,model.surfaceNormal(point),1e-12);
  vec(worldToLocal(top,pose),{x:0,y:12,z:0});
 }
});
test('Arbitrary child orientation and reference changes preserve rigid geometry',()=>{
 const p={latitude:35.78,longitude:139.9,height:20};
 const anchor=createSurfaceFrame(model,p);
 const object=placeAtSurface(model,p,child);
 const other=createSurfaceFrame(model,{latitude:35.79,longitude:139.91});
 const local=frameToLocal(object,other);
 const restored=frameToWorld(local,other);
 for(const k of ['origin','east','up','south'])vec(restored[k],object[k]);
 const v={x:5,y:7,z:-3};
 vec(localToWorld(v,object),localToWorld(localToWorld(v,child),anchor));
 vec(localVectorToWorld(v,object),localVectorToWorld(localVectorToWorld(v,child),anchor),1e-12);
 near(distance(localToWorld(v,object),object.origin),Math.hypot(5,7,-3));
 vec(frameToLocal(object,anchor).up,child.up,1e-12);
});
