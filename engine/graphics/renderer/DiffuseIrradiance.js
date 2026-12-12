import {prepareSkyRadiance,sampleSkyRadiance} from './PhysicalSky.js';
// Project incoming directional radiance onto a cosine-weighted hemisphere.
// Second-order real spherical harmonics: nine RGB vectors. The cosine
// kernel coefficients are pi, 2pi/3, pi/4 for orders 0,1,2.
// The output represents irradiance, not radiance or display RGB.
// Signed linear RGB is preserved during projection; no exposure is baked.
const PI=Math.PI;
function direction(v){
 if(!Array.isArray(v)||v.length!==3||!v.every(Number.isFinite))throw new TypeError('Invalid direction');
 const length=Math.hypot(...v);if(!length)throw new RangeError('Zero direction');
 return v.map(x=>x/length);
}
export function diffuseBasis([x,y,z]){
 return [.28209479177387814,.4886025119029199*x,.4886025119029199*y,.4886025119029199*z,
  1.0925484305920792*x*y,1.0925484305920792*y*z,.31539156525252005*(3*z*z-1),
  1.0925484305920792*x*z,.5462742152960396*(x*x-y*y)];
}
const kernel=[PI,2*PI/3,2*PI/3,2*PI/3,PI/4,PI/4,PI/4,PI/4,PI/4];
export function projectDiffuseIrradiance({radianceForDirection,azimuthCount=64,verticalCount=64}){
 if(typeof radianceForDirection!=='function'||![azimuthCount,verticalCount].every(n=>Number.isInteger(n)&&n>=4&&n<=512))throw new RangeError('Invalid irradiance quadrature');
 const coefficients=Array.from({length:9},()=>[0,0,0]),omega=4*PI/(azimuthCount*verticalCount);
 for(let j=0;j<verticalCount;j++){
  const y=-1+2*(j+.5)/verticalCount,r=Math.sqrt(1-y*y);
  for(let i=0;i<azimuthCount;i++){
   const phi=2*PI*(i+.5)/azimuthCount,d=[r*Math.cos(phi),y,r*Math.sin(phi)],L=radianceForDirection(d);
   if(!Array.isArray(L)||L.length!==3||!L.every(Number.isFinite))throw new RangeError('Invalid radiance');
   const b=diffuseBasis(d);
   for(let n=0;n<9;n++)for(let k=0;k<3;k++)coefficients[n][k]+=L[k]*b[n]*omega;
  }
 }
 return Object.freeze(coefficients.map((c,i)=>Object.freeze(c.map(v=>v*kernel[i]))));
}
export function diffuseIrradianceFromSky(table,options={}){
 const sky=prepareSkyRadiance({table,exposure:1});
 return projectDiffuseIrradiance({...options,radianceForDirection:d=>sampleSkyRadiance(sky,d)});
}
export function evaluateDiffuseIrradiance(coefficients,normal){
 if(!Array.isArray(coefficients)||coefficients.length!==9||!coefficients.every(c=>Array.isArray(c)&&c.length===3&&c.every(Number.isFinite)))throw new RangeError('Invalid irradiance coefficients');
 const b=diffuseBasis(direction(normal)),rgb=[0,0,0];
 for(let i=0;i<9;i++)for(let k=0;k<3;k++)rgb[k]+=coefficients[i][k]*b[i];
 // Low-order reconstruction may ring below zero. Clip only the final result.
 return rgb.map(v=>Math.max(0,v));
}
