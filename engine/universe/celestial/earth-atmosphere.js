// Clear, horizontally uniform reference atmosphere, not weather.
// SI units, relative number-density profiles and optical coefficients at
// reference density. Visible-band approximation based on Bruneton (2017)
// https://ebruneton.github.io/precomputed_atmospheric_scattering/
// Rayleigh approximated by lambda^-4, aerosols by gray extinction.
// No illumination, time, horizon or display-color parameters.
const freeze=Object.freeze;
// Ozone cross sections (m²), Bremen 233 K data, 10 nm bin averages,
// tabulated in Bruneton (2017), atmosphere/demo/demo.cc.
// https://ebruneton.github.io/precomputed_atmospheric_scattering/atmosphere/demo/demo.cc.html
// 300 DU / 15 km integrated relative-density profile.
const ozonePeakNumberDensity=300*2.687e20/15000;
const ozoneCrossSections=[1.18e-27,2.182e-28,2.818e-28,6.636e-28,1.527e-27,2.763e-27,5.52e-27,8.451e-27,1.582e-26,2.316e-26,3.669e-26,4.924e-26,7.752e-26,9.016e-26,1.48e-25,1.602e-25,2.139e-25,2.755e-25,3.091e-25,3.5e-25,4.266e-25,4.672e-25,4.398e-25,4.701e-25,5.019e-25,4.305e-25,3.74e-25,3.215e-25,2.662e-25,2.238e-25,1.852e-25,1.473e-25,1.209e-25,9.423e-26,7.455e-26,6.566e-26,5.105e-26,4.15e-26,4.228e-26,3.237e-26,2.451e-26,2.801e-26,2.534e-26,1.624e-26,1.465e-26,2.078e-26,1.383e-26,7.105e-27];
const ozoneSamples=freeze(ozoneCrossSections.map((v,i)=>freeze([(360+10*i)*1e-9,v*ozonePeakNumberDensity])));
export const EARTH_CLEAR_ATMOSPHERE=freeze({
 topHeightM:100000,
 components:freeze([
  freeze({id:'molecules',density:freeze({kind:'exponential',scaleHeightM:8000}),
   scattering:freeze({kind:'power',referenceWavelengthM:550e-9,coefficientPerM:13.558e-6,exponent:4}),
   absorption:freeze({kind:'constant',coefficientPerM:0}),phase:freeze({kind:'rayleigh'})}),
  freeze({id:'aerosols',density:freeze({kind:'exponential',scaleHeightM:1200}),
   scattering:freeze({kind:'constant',coefficientPerM:3.996e-6}),
   absorption:freeze({kind:'constant',coefficientPerM:0.444e-6}),phase:freeze({kind:'henyey-greenstein',g:.8})}),
  freeze({id:'ozone',density:freeze({kind:'triangular',centerHeightM:25000,halfWidthM:15000}),
   scattering:freeze({kind:'constant',coefficientPerM:0}),
   absorption:freeze({kind:'table',samples:ozoneSamples}),phase:freeze({kind:'isotropic'})})
 ])
});
