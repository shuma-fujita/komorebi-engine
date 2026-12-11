// Approximate mean sidereal angle from UTC (UT1 approximated by UTC).
// Returned angles are radians, east longitude positive.
// J2000 catalog directions are used without precession/nutation correction.
const rad=Math.PI/180,TAU=2*Math.PI;
function wrap(angle){return ((angle%TAU)+TAU)%TAU;}
export function greenwichMeanSiderealAngle(epochMs){
 if(!Number.isFinite(epochMs))throw new TypeError('Invalid epoch milliseconds');
 const days=(epochMs-Date.UTC(2000,0,1,12))/86400000,T=days/36525;
 const degrees=280.46061837+360.98564736629*days+.000387933*T*T-T*T*T/38710000;
 return wrap(degrees*rad);
}
export function localMeanSiderealAngle(epochMs,eastLongitudeRadians){
 if(!Number.isFinite(eastLongitudeRadians))throw new TypeError('Invalid longitude');
 return wrap(greenwichMeanSiderealAngle(epochMs)+eastLongitudeRadians);
}
