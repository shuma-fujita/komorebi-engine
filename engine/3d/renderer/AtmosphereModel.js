// One parameter set for CPU sampling and generated GLSL.
// Radiance is relative linear RGB, not calibrated physical units.
// The residual night radiance is the existing artistic floor; it is separate
// from solar scattering so future illumination can choose how to handle it.
export const ATMOSPHERE_PARAMETERS=Object.freeze({
 viewOffset:0.12,sunOffset:0.045,shadowLow:-0.20,shadowHigh:0.045,
 rayleighPhase:0.75,beta:Object.freeze([0.10,0.24,0.53]),
 transmissionScale:0.24,rayleighScale:1.5,
 aerosolColor:Object.freeze([1.0,0.94,0.82]),aerosolTransmission:0.10,
 aerosolBase:0.045,aerosolForward:0.60,aerosolDensity:0.32,forwardPower:8.0,
 nightFloor:Object.freeze([0.002,0.0035,0.009])
});
// Display-only soft shoulder and midtone desaturation, shared by CPU and GLSL.
export const SKY_DISPLAY_PARAMETERS=Object.freeze({knee:0.343,shoulder:0.657,pale:0.12,paleLow:0.009,paleRise:0.336,paleFadeStart:0.577,paleFadeEnd:1.611});
const p=ATMOSPHERE_PARAMETERS,q=SKY_DISPLAY_PARAMETERS;
const clamp=(x,a,b)=>Math.max(a,Math.min(b,x));
const dot=(a,b)=>a[0]*b[0]+a[1]*b[1]+a[2]*b[2];
const smoothstep=(a,b,x)=>{const t=clamp((x-a)/(b-a),0,1);return t*t*(3-2*t);};
// Inputs are unit vectors in the renderer world coordinate system.
export function solarScatteredRadiance(view,sun){
 const y=Math.max(view[1],0),h=sun[1];
 const viewMass=1/(p.viewOffset+y),sunMass=1/(p.sunOffset+Math.max(h,0));
 const sunlit=smoothstep(p.shadowLow,p.shadowHigh,h);
 const mu=clamp(dot(view,sun),-1,1);
 const rayleighPhase=p.rayleighPhase*(1+mu*mu);
 const forwardLobe=Math.pow(Math.max(0,.5+.5*mu),p.forwardPower);
 return p.beta.map((b,i)=>{
  const scatter=1-Math.exp(-b*viewMass);
  const transmission=Math.exp(-b*sunMass*p.transmissionScale);
  const rayleigh=p.rayleighScale*scatter*transmission*rayleighPhase;
  const aerosol=p.aerosolColor[i]*Math.exp(-b*sunMass*p.aerosolTransmission)
    *(p.aerosolBase+p.aerosolForward*forwardLobe)*(1-Math.exp(-p.aerosolDensity*viewMass));
  return (rayleigh+aerosol)*sunlit;
 });
}
export function skyRadiance(view,sun){
 return solarScatteredRadiance(view,sun).map((v,i)=>v+p.nightFloor[i]);
}
export function skyDisplayRgb(radiance){
 const peak=Math.max(0,...radiance),excess=Math.max(0,peak-q.knee);
 const mapped=Math.min(peak,q.knee)+q.shoulder*excess/(q.shoulder+excess);
 const scale=peak>0?mapped/peak:1;
 const pale=q.pale*clamp((peak-q.paleLow)/(q.paleRise-q.paleLow),0,1)*(1-smoothstep(q.paleFadeStart,q.paleFadeEnd,peak));
 return radiance.map(v=>{const base=Math.sqrt(clamp(v*scale,0,1));return base+(1-base)*pale;});
}
const f=n=>Number.isInteger(n)?n.toFixed(1):String(n);
const vec=a=>'vec3('+a.map(f).join(',')+')';
// Same analytic equations as CPU above, with constants generated from p.
export const ATMOSPHERE_MODEL_GLSL=`
 vec3 solarScatteredRadiance(vec3 view,vec3 sun){
  float y=max(view.y,0.0);
  float h=sun.y;
  float viewMass=1.0/(${f(p.viewOffset)}+y);
  float sunMass=1.0/(${f(p.sunOffset)}+max(h,0.0));
  float sunlit=smoothstep(${f(p.shadowLow)},${f(p.shadowHigh)},h);
  float mu=clamp(dot(view,sun),-1.0,1.0);
  float rayleighPhase=${f(p.rayleighPhase)}*(1.0+mu*mu);
  vec3 beta=${vec(p.beta)};
  vec3 scatter=vec3(1.0)-exp(-beta*viewMass);
  vec3 transmission=exp(-beta*sunMass*${f(p.transmissionScale)});
  vec3 rayleigh=${f(p.rayleighScale)}*scatter*transmission*rayleighPhase;
  float forwardLobe=pow(max(0.0,0.5+0.5*mu),${f(p.forwardPower)});
  vec3 aerosol=${vec(p.aerosolColor)}*exp(-beta*sunMass*${f(p.aerosolTransmission)})
    *(${f(p.aerosolBase)}+${f(p.aerosolForward)}*forwardLobe)*(1.0-exp(-${f(p.aerosolDensity)}*viewMass));
  return (rayleigh+aerosol)*sunlit;
 }
 vec3 skyRadiance(vec3 view,vec3 sun){
  return solarScatteredRadiance(view,sun)+${vec(p.nightFloor)};
 }
 vec3 skyDisplayRgb(vec3 radiance){
  float peak=max(0.0,max(radiance.r,max(radiance.g,radiance.b)));
  float excess=max(0.0,peak-${f(q.knee)});
  float mapped=min(peak,${f(q.knee)})+${f(q.shoulder)}*excess/(${f(q.shoulder)}+excess);
  float scale=peak>0.0?mapped/peak:1.0;
  float pale=${f(q.pale)}*clamp((peak-${f(q.paleLow)})/(${f(q.paleRise)}-${f(q.paleLow)}),0.0,1.0)*(1.0-smoothstep(${f(q.paleFadeStart)},${f(q.paleFadeEnd)},peak));
  return mix(sqrt(clamp(radiance*scale,0.0,1.0)),vec3(1.0),pale);
 }
`;
