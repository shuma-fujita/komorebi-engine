import test from 'node:test';
import assert from 'node:assert/strict';
import {createRotatingBodyFrame,createInertialObserverFrame} from '../coordinates/rotating-body-frame.js';
import {createEllipsoidCoordinates} from '../coordinates/ellipsoid.js';
import {worldToLocal,localToWorld,worldVectorToLocal} from '../coordinates/local-frame.js';
const origin={x:100000,y:200000,z:-300000};
const close=(a,b)=>{for(const k of ['x','y','z'])assert.ok(Math.abs(a[k]-b[k])<1e-9,k+': '+a[k]+' != '+b[k]);};
const coords=createEllipsoidCoordinates({semiMajorAxis:6378,flattening:1/298.257});
test('prime meridian rotates east around the north axis',()=>{
 const a=createRotatingBodyFrame({origin,rotationAngle:0});
 const b=createRotatingBodyFrame({origin,rotationAngle:Math.PI/2});
 close(localToWorld({x:1,y:0,z:0},a),{...origin,x:origin.x+1});
 close(localToWorld({x:1,y:0,z:0},b),{...origin,z:origin.z-1});
 close(localToWorld({x:0,y:0,z:1},b),{...origin,y:origin.y+1});
});
test('same observer transform handles finite positions and distant directions',()=>{
 const surface=coords.createGeodeticBasis({latitude:0,longitude:0});
 const a=createInertialObserverFrame(createRotatingBodyFrame({origin,rotationAngle:0}),surface);
 const b=createInertialObserverFrame(createRotatingBodyFrame({origin,rotationAngle:Math.PI/2}),surface);
 const star={x:1,y:0,z:0};
 close(worldVectorToLocal(star,a),{x:0,y:1,z:0});
 close(worldVectorToLocal(star,b),{x:-1,y:0,z:0});
 close(worldToLocal(origin,a),{x:0,y:-6378,z:0});
 const point={x:12,y:34,z:56};
 close(worldToLocal(localToWorld(point,b),b),point);
});
test('longitude and body rotation combine, while translation affects only positions',()=>{
 const a=createInertialObserverFrame(createRotatingBodyFrame({origin,rotationAngle:.4}),coords.createGeodeticBasis({latitude:35,longitude:90}));
 const b=createInertialObserverFrame(createRotatingBodyFrame({origin:{x:0,y:0,z:0},rotationAngle:.4+Math.PI/2}),coords.createGeodeticBasis({latitude:35,longitude:0}));
 const v={x:2,y:3,z:4};
 close(worldVectorToLocal(v,a),worldVectorToLocal(v,b));
 close({x:a.origin.x-origin.x,y:a.origin.y-origin.y,z:a.origin.z-origin.z},b.origin);
 assert.throws(()=>createRotatingBodyFrame({origin,rotationAngle:NaN}),TypeError);
});
