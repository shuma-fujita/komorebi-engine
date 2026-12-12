// Intrinsic, isotropic thermal emitter. SI radiometric units; no observer,
// clock, atmosphere, horizon, rendering exposure or display RGB.
// The spectrum is an ideal blackbody approximation, normalized to luminosity.
const H=6.62607015e-34,C=299792458,K=1.380649e-23,SIGMA=5.670374419e-8;
export function createThermalEmitter({radiusM,luminosityW,temperatureK}){
 if(![radiusM,luminosityW,temperatureK].every(v=>Number.isFinite(v)&&v>0))throw new RangeError('Invalid thermal emitter');
 return Object.freeze({radiusM,luminosityW,temperatureK,emissionModel:'isotropic-blackbody'});
}
// Spectral luminosity density, W per metre of wavelength. Integration over
// wavelength recovers bolometric luminosity, to the accuracy of constants.
export function spectralLuminosityAt(emitter,wavelengthM){
 if(!Number.isFinite(wavelengthM)||wavelengthM<=0)throw new RangeError('Invalid wavelength');
 const t=emitter.temperatureK,x=H*C/(wavelengthM*K*t);
 // Evaluate in log space to avoid overflow at the short-wave tail.
 const logDen=x>50?x:Math.log(Math.expm1(x));
 const logFraction=Math.log(2*Math.PI*H*C*C/SIGMA)-5*Math.log(wavelengthM)-4*Math.log(t)-logDen;
 return Math.exp(Math.log(emitter.luminosityW)+logFraction);
}
