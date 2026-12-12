import {LUNAR_REFLECTOR} from './lunar-reflection.js';
import {SOLAR_EMITTER} from './solar-emission.js';
import {greenwichMeanSiderealAngle} from './sidereal-time.js';
import {wrapAngle} from './kinematics.js';

// Low precision orbital elements, days since 2000 Jan 0.0 UTC.
// Fixed mean equator, +X vernal equinox, +Y north, +Z negative RA.
// Distances in km. Sun-centred positions, except moon orbit relative to Earth.
const rad=Math.PI/180, AU=149597870, ER=6378.137;
const obliquity=23.4393*rad;
const freeze=v=>Object.freeze(v);
function orbit(a,e,M,w,N,i){
 M=wrapAngle(M*rad); w*=rad; N*=rad; i*=rad;
 let E=M;
 for(let k=0;k<5;k++) E-=(E-e*Math.sin(E)-M)/(1-e*Math.cos(E));
 const x=a*(Math.cos(E)-e),y=a*Math.sqrt(1-e*e)*Math.sin(E);
 const u=x*Math.cos(w)-y*Math.sin(w),v=x*Math.sin(w)+y*Math.cos(w);
 return [u*Math.cos(N)-v*Math.cos(i)*Math.sin(N),u*Math.sin(N)+v*Math.cos(i)*Math.cos(N),v*Math.sin(i)];
}
function equatorial([x,y,z]){
 return [x,y*Math.sin(obliquity)+z*Math.cos(obliquity),-y*Math.cos(obliquity)+z*Math.sin(obliquity)];
}
export function solarSystemAt(epochMs){
 if(!Number.isFinite(epochMs))throw new TypeError('Invalid epoch milliseconds');
 const d=(epochMs-Date.UTC(1999,11,31))/86400000;
 const sunW=282.9404+4.70935e-5*d,sunM=356.0470+.9856002585*d;
 const sunEcl=orbit(AU,.016709-1.151e-9*d,sunM,sunW,0,0);
 const earth=equatorial(sunEcl).map(v=>-v);
 const N=125.1228-.0529538083*d,w=318.0634+.1643573223*d,M=115.3654+13.0649929509*d;
 const raw=orbit(60.2666,.0549,M,w,N,5.1454);
 // Leading lunar perturbations: evection, variation and annual equation.
 const D=(N+w+M-sunW-sunM)*rad,F=(w+M)*rad,m=M*rad,s=sunM*rad;
 const sin=Math.sin,cos=Math.cos;
 const lon=Math.atan2(raw[1],raw[0])+rad*(-1.274*sin(m-2*D)+.658*sin(2*D)-.186*sin(s)-.059*sin(2*m-2*D)-.057*sin(m-2*D+s)+.053*sin(m+2*D)+.046*sin(2*D-s)+.041*sin(m-s)-.035*sin(D)-.031*sin(m+s)-.015*sin(2*F-2*D)+.011*sin(m-4*D));
 const lat=Math.atan2(raw[2],Math.hypot(raw[0],raw[1]))+rad*(-.173*sin(F-2*D)-.055*sin(m-F-2*D)-.046*sin(m+F-2*D)+.033*sin(F+2*D)+.017*sin(2*m+F));
 const r=(Math.hypot(...raw)-.58*cos(m-2*D)-.46*cos(2*D))*ER;
 const relative=equatorial([r*cos(lat)*cos(lon),r*cos(lat)*sin(lon),r*sin(lat)]);
 // Mean equatorial frame approximates J2000; no precession, nutation or
 // light-time correction. Lunar facing direction is a synchronous approximation.
 return freeze({epochMs,sun:freeze({positionKm:freeze([0,0,0]),emitter:SOLAR_EMITTER}),
 earth:freeze({positionKm:freeze(earth),rotationAngle:greenwichMeanSiderealAngle(epochMs),north:freeze([0,1,0])}),
 moon:freeze({reflector:LUNAR_REFLECTOR,positionKm:freeze(earth.map((v,i)=>v+relative[i])),earthRelativePositionKm:freeze(relative),facingEarth:freeze(relative.map(v=>-v/Math.hypot(...relative)))})});
}
