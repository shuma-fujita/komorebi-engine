// Physical reference values, independent of observer and application.
export const SUN_RADIUS_KM=695700;
export const MOON_RADIUS_KM=1737.4;
export const EARTH_SIDEREAL_DAY_SECONDS=86164.0905;
const TAU=2*Math.PI;
function finite(n){if(!Number.isFinite(n))throw new TypeError('Expected finite number');return n;}
export function wrapAngle(angle){return ((finite(angle)%TAU)+TAU)%TAU;}
// Angle relative to a caller-supplied reference epoch and orientation.
export function earthRotationAngle(elapsedSeconds,referenceAngle=0){
 return wrapAngle(finite(referenceAngle)+TAU*(finite(elapsedSeconds)%EARTH_SIDEREAL_DAY_SECONDS)/EARTH_SIDEREAL_DAY_SECONDS);
}
export function angularRadius(radius,distance){
 if(!(finite(radius)>0&&finite(distance)>=radius))throw new RangeError('Invalid celestial dimensions');
 return Math.asin(radius/distance);
}
// Equatorial direction: +X at zero hour angle, +Y toward north pole,
// +Z at positive hour angle. The caller supplies a frame for observation.
export function equatorialDirection(declination,hourAngle){
 const d=finite(declination),h=finite(hourAngle);
 return [Math.cos(d)*Math.cos(h),Math.sin(d),Math.cos(d)*Math.sin(h)];
}
// A periodic approximate trajectory with independent rates on two arcs.
// The caller supplies the cycle and event times, not a place or calendar date.
export function twoArcAngle(time,{period,start,end,angle}){
 [time,period,start,end,angle].forEach(finite);
 if(!(period>0&&start>=0&&start<end&&end<period&&angle>=0&&angle<=Math.PI))throw new RangeError('Invalid trajectory');
 const t=((time%period)+period)%period;
 return t>=start&&t<end?angle+(t-start)*(TAU-2*angle)/(end-start):
 TAU-angle+((t<start?t+period:t)-end)*(2*angle)/(period+start-end);
}
