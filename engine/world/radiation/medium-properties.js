// Local optical properties of a participating medium. Height is supplied
// by the caller's body geometry, in metres; wavelength is in metres.
// No integration, time, source, atmosphere identity or rendering dependency.
function nonnegative(v){if(!Number.isFinite(v)||v<0)throw new RangeError('Invalid nonnegative value');return v;}
function positive(v){if(nonnegative(v)===0)throw new RangeError('Expected positive value');return v;}
export function relativeDensityAt(profile,h){
 switch(profile.kind){
 case 'exponential':return Math.exp(-h/positive(profile.scaleHeightM));
 case 'triangular':return Math.max(0,1-Math.abs(h-nonnegative(profile.centerHeightM))/positive(profile.halfWidthM));
 case 'constant':return nonnegative(profile.value);
 default:throw new TypeError('Unknown density profile');
 }
}
export function opticalCoefficientAt(model,w){
 switch(model.kind){
 case 'constant':return nonnegative(model.coefficientPerM);
 case 'power':{
  if(!Number.isFinite(model.exponent))throw new RangeError('Invalid exponent');
  return nonnegative(model.coefficientPerM)*Math.pow(positive(model.referenceWavelengthM)/w,model.exponent);
 }
 case 'table':{
  const s=model.samples;
  if(!Array.isArray(s)||s.length<2)throw new TypeError('Invalid spectral table');
  for(let i=0;i<s.length;i++){positive(s[i][0]);nonnegative(s[i][1]);if(i&&s[i][0]<=s[i-1][0])throw new RangeError('Unordered spectral table');}
  // The supplied spectrum is defined only over its tabulated band.
  if(w<s[0][0]||w>s.at(-1)[0])throw new RangeError('Wavelength outside spectral table');
  for(let i=1;i<s.length;i++)if(w<=s[i][0]){
   const [a,x]=s[i-1],[b,y]=s[i];return x+(y-x)*(w-a)/(b-a);
  }
  break;
 }
 default:throw new TypeError('Unknown spectral model');
 }
}
export function mediumPropertiesAt(medium,heightM,wavelengthM){
 if(!Number.isFinite(heightM)||heightM<0)throw new RangeError('Height must be outside the solid');
 positive(wavelengthM);positive(medium.topHeightM);
 const components=medium.components.map(c=>{
  const relativeDensity=heightM>=medium.topHeightM?0:relativeDensityAt(c.density,heightM);
  const scatteringPerM=relativeDensity===0?0:relativeDensity*opticalCoefficientAt(c.scattering,wavelengthM);
  const absorptionPerM=relativeDensity===0?0:relativeDensity*opticalCoefficientAt(c.absorption,wavelengthM);
  return {id:c.id,relativeDensity,scatteringPerM,absorptionPerM,phase:c.phase};
 });
 const scatteringPerM=components.reduce((s,c)=>s+c.scatteringPerM,0);
 const absorptionPerM=components.reduce((s,c)=>s+c.absorptionPerM,0);
 return {components,scatteringPerM,absorptionPerM,extinctionPerM:scatteringPerM+absorptionPerM};
}
