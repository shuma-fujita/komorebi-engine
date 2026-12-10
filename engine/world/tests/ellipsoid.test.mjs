import test from 'node:test';
import { createEllipsoidCoordinates } from '../coordinates/ellipsoid.js';
const WGS84={semiMajorAxis:6378137,flattening:1/298.257223563,semiMinorAxis:6356752.314245179};
const {geodeticToEcef,ecefToGeodetic,surfaceNormal,createGeodeticBasis}=createEllipsoidCoordinates(WGS84);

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
  const basis=createGeodeticBasis({latitude:0,longitude:0});
  vec(basis.origin,{x:6378137,y:0,z:0},1e-7,"basis origin");
  vec(basis.up,surfaceNormal({latitude:0,longitude:0}),1e-12,"basis up");
  vec(basis.east,{x:0,y:1,z:0},1e-12,"basis east");
  vec(basis.south,{x:0,y:0,z:-1},1e-12,"basis south");
  rejects(()=>geodeticToEcef({latitude:91,longitude:0}),"latitude");
  rejects(()=>geodeticToEcef({latitude:0,longitude:181}),"longitude");
  rejects(()=>geodeticToEcef({latitude:0,longitude:0,height:Infinity}),"height");
  rejects(()=>ecefToGeodetic({x:0,y:0,z:0}),"centre");
  return checks;
}
test('WGS84 reference points, inverse, basis and validation',()=>{runCases();});

test('Spherical body uses supplied radius',()=>{const c=createEllipsoidCoordinates({semiMajorAxis:1000,flattening:0});const p=c.geodeticToEcef({latitude:45,longitude:90,height:20});if(Math.abs(Math.hypot(p.x,p.y,p.z)-1020)>1e-9)throw Error('sphere radius');if(Math.abs(c.ecefToGeodetic(p).height-20)>1e-9)throw Error('sphere height');});
