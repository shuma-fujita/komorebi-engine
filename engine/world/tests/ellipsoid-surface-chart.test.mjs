import test from 'node:test';
import {createEllipsoidCoordinates} from '../coordinates/ellipsoid.js';
import {createLocalFrame,localToWorld} from '../coordinates/local-frame.js';
import {createEllipsoidSurfaceChart} from '../coordinates/ellipsoid-surface-chart.js';
function near(a,b,t=1e-7){if(!Number.isFinite(a)||Math.abs(a-b)>t)throw Error(a+' != '+b);}
test('Surface chart intersects the supplied ellipsoid and preserves local offsets',()=>{
 const shape={semiMajorAxis:6378137,flattening:1/298.257223563};
 const model=createEllipsoidCoordinates(shape);
 for(const latitude of [-90,-45,0,35.78,90]){
  const frame=createLocalFrame(model.createGeodeticBasis({latitude,longitude:139.9}));
  const chart=createEllipsoidSurfaceChart(shape,frame);
  near(chart.surfaceY(0,0),0);
  for(const x of [-1000,0,1000])for(const z of [-1000,0,1000]){
   const y=chart.surfaceY(x,z);
   const p=localToWorld({x,y,z},frame);
   near(model.ecefToGeodetic(p).height,0,1e-6);
   near(chart.projectLocal({x,y:4,z}).y-y,4);
  }
 }
});
test('Spherical chart has analytic sagitta, supports elevated origin and rejects misses',()=>{
 const shape={semiMajorAxis:1000,flattening:0};
 const model=createEllipsoidCoordinates(shape);
 const frame=createLocalFrame(model.createGeodeticBasis({latitude:0,longitude:0,height:20}));
 const chart=createEllipsoidSurfaceChart(shape,frame);
 near(chart.surfaceY(0,0),-20);
 near(chart.surfaceY(600,0),-220);
 let rejected=false;try{chart.surfaceY(1001,0)}catch(e){rejected=e instanceof RangeError}
 if(!rejected)throw Error('expected miss');
});
