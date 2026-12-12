// CIE 1931 observer approximation: Wyman, Sloan, Shirley (2013), Eq. 4.
// https://jcgt.org/published/0002/02/01/ . Wavelength input in nm.
const g=(w,m,l,r)=>Math.exp(-.5*((w-m)*(w<m?l:r))**2);
export function cieMatching(w){
 if(!Number.isFinite(w)||w<360||w>830)throw new RangeError('Outside observer band');
 return [
 .362*g(w,442,.0624,.0374)+1.056*g(w,599.8,.0264,.0323)-.065*g(w,501.1,.049,.0382),
 .821*g(w,568.8,.0213,.0247)+.286*g(w,530.9,.0613,.0322),
 1.217*g(w,437,.0845,.0278)+.681*g(w,459,.0385,.0725)
 ].map(v=>Math.max(0,v));
}
// Midpoint quadrature, spectral density per metre of wavelength. XYZ is
// unnormalized radiometric-weighted tristimulus, not lux. No white balance.
export function createSpectralIntegrator({minNm=440,maxNm=680,bands=24}={}){
 if(!Number.isInteger(bands)||bands<1||bands>1024||!(minNm>=360&&maxNm<=830&&maxNm>minNm))throw new RangeError('Invalid spectral band');
 const width=(maxNm-minNm)/bands;
 const samples=Object.freeze(Array.from({length:bands},(_,i)=>{
  const nm=minNm+(i+.5)*width;
  return Object.freeze({wavelengthM:nm*1e-9,weights:Object.freeze(cieMatching(nm).map(v=>v*width*1e-9))});
 }));
 function integrate(spectrum){
  const xyz=[0,0,0];
  for(const s of samples){
   const value=spectrum(s.wavelengthM);
   if(!Number.isFinite(value)||value<0)throw new RangeError('Invalid spectral density');
   for(let k=0;k<3;k++)xyz[k]+=value*s.weights[k];
  }
  return xyz;
 }
 return Object.freeze({samples,integrate});
}
// XYZ to linear sRGB (D65 primaries). Signed values retained for callers
// needing exact linear algebra. Clipping is an explicit display operation.
export function xyzToLinearRgb([x,y,z]){
 return [3.2406*x-1.5372*y-.4986*z,-.9689*x+1.8758*y+.0415*z,.0557*x-.2040*y+1.0570*z];
}
export function clipNegativeRgb(rgb){return rgb.map(v=>Math.max(0,v));}
