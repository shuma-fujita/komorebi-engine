import test from 'node:test';
import { WGS84 } from '../engine/universe/coordinates/earth-wgs84.js';
import { createEllipsoidCoordinates } from '../engine/world/coordinates/ellipsoid.js';
const {geodeticToEcef,ecefToGeodetic,surfaceNormal,createGeodeticBasis}=createEllipsoidCoordinates(WGS84);
import { createLocalFrame as createFrame, worldVectorToLocal as ecefVectorToLocal, localVectorToWorld as localVectorToEcef, worldToLocal as ecefToLocal, localToWorld as localToEcef } from '../engine/world/coordinates/local-frame.js';
const createLocalFrame = point => createFrame(createGeodeticBasis(point));
const geodeticToLocal = (point, frame) => ecefToLocal(geodeticToEcef(point), frame);
const localToGeodetic = (point, frame) => ecefToGeodetic(localToEcef(point, frame));

function runCases(){
  let checks=0;
  function near(actual,expected,tolerance,label){
    if(!Number.isFinite(actual)||Math.abs(actual-expected)>tolerance)throw Error(`${label}: ${actual} != ${expected} (tol ${tolerance})`);
    checks++;
  }
  function vec(actual,expected,tolerance,label){
    for(const k of ["x","y","z"])near(actual[k],expected[k],tolerance,label+" "+k);
  }
  function rejects(fn,label){
    let rejected=false;
    try{fn();}catch(e){rejected=e instanceof RangeError||e instanceof TypeError;}
    if(!rejected)throw Error("expected rejection: "+label);
    checks++;
  }
  near(WGS84.semiMajorAxis,6378137,0,"equatorial radius");
  near(WGS84.semiMinorAxis,6356752.314245179,1e-6,"polar radius");
  vec(geodeticToEcef({latitude:0,longitude:0}),{x:6378137,y:0,z:0},1e-7,"Greenwich equator");
  vec(geodeticToEcef({latitude:0,longitude:90,height:100}),{x:0,y:6378237,z:0},1e-7,"90E equator");
  vec(geodeticToEcef({latitude:90,longitude:0}),{x:0,y:0,z:6356752.314245179},1e-7,"north pole");
  vec(geodeticToEcef({latitude:-90,longitude:0}),{x:0,y:0,z:-6356752.314245179},1e-7,"south pole");
  vec(geodeticToEcef({latitude:45,longitude:0}),{x:4517590.878848932,y:0,z:4487348.408865919},1e-6,"45 degree reference");
  near(ecefToGeodetic({x:0,y:0,z:6356752.314245179+100}).height,100,1e-7,"pole inverse");
  for(const latitude of [-89.9999,-60,-35.78444,0,35.78444,60,89.9999]){
    for(const longitude of [-180,-139.90061,-90,0,90,139.90061,180]){
      for(const height of [-500,0,100,2200,400000,35786000]){
        const geo={latitude,longitude,height};
        const ecef=geodeticToEcef(geo),back=ecefToGeodetic(ecef);
        near(back.latitude,latitude,1e-9,"latitude round trip");
        near(Math.abs(((back.longitude-longitude+540)%360)-180),0,1e-9,"longitude round trip");
        near(back.height,height,1e-6,"height round trip");
        vec(geodeticToEcef(back),ecef,1e-6,"ECEF round trip");
      }
    }
  }
  const origin={latitude:35.78444,longitude:139.90061,height:0};
  const frame=createLocalFrame(origin);
  vec(geodeticToLocal(origin,frame),{x:0,y:0,z:0},1e-9,"local origin");
  vec(geodeticToLocal({...origin,height:123},frame),{x:0,y:123,z:0},1e-8,"local height");
  vec(ecefVectorToLocal(surfaceNormal(origin),frame),{x:0,y:1,z:0},1e-12,"normal up");
  const eq=createLocalFrame({latitude:0,longitude:0});
  vec(localVectorToEcef({x:1,y:2,z:3},eq),{x:2,y:1,z:-3},1e-12,"east up south axes");
  // On the equator the WGS84 section is a circle of radius 6378137 m.
  // At 1 km arc distance its sagitta is about 7.839 cm.
  const curve=geodeticToLocal({latitude:0,longitude:1000/6378137*180/Math.PI},eq);
  near(curve.y,-0.0783928,1e-6,"equatorial curvature");
  near(curve.x,999.9999959,1e-5,"equatorial arc projection");
  for(const latitude of [-90,-45,0,35.78444,90]){
    const f=createLocalFrame({latitude,longitude:139.90061});
    const v={x:1000,y:200,z:-1000};
    vec(ecefVectorToLocal(localVectorToEcef(v,f),f),v,1e-9,"vector round trip");
    vec(ecefToLocal(localToEcef(v,f),f),v,1e-8,"position round trip");
    vec(ecefVectorToLocal(surfaceNormal({latitude,longitude:139.90061}),f),{x:0,y:1,z:0},1e-12,"normal at latitude");
  }
  const border={latitude:35.79,longitude:139.911,height:12};
  const other=createLocalFrame({latitude:35.78444,longitude:139.922});
  vec(localToEcef(geodeticToLocal(border,frame),frame),localToEcef(geodeticToLocal(border,other),other),1e-8,"same point across local frames");
  const back=localToGeodetic(geodeticToLocal(border,frame),frame);
  near(back.latitude,border.latitude,1e-9,"local inverse latitude");
  near(back.longitude,border.longitude,1e-9,"local inverse longitude");
  near(back.height,border.height,1e-6,"local inverse height");
  rejects(()=>geodeticToEcef({latitude:91,longitude:0}),"latitude");
  rejects(()=>geodeticToEcef({latitude:0,longitude:181}),"longitude");
  rejects(()=>geodeticToEcef({latitude:0,longitude:0,height:Infinity}),"height");
  rejects(()=>ecefToGeodetic({x:0,y:0,z:0}),"centre");
  rejects(()=>ecefToLocal({x:NaN,y:0,z:0},frame),"nonfinite vector");
  return checks;
}

test('WGS84 reference points, inverse, local frames, curvature and validation',()=>{runCases();});
