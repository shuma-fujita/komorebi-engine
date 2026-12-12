// Clear, horizontally uniform reference atmosphere, not weather.
// SI units, relative number-density profiles and optical coefficients at
// reference density. Visible-band approximation based on Bruneton (2017)
// https://ebruneton.github.io/precomputed_atmospheric_scattering/
// Rayleigh approximated by lambda^-4, aerosols by gray extinction.
// No illumination, time, horizon or display-color parameters.
const freeze=Object.freeze;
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
   absorption:freeze({kind:'table',samples:freeze([[440e-9,.085e-6],[550e-9,1.881e-6],[680e-9,.650e-6]].map(freeze))}),phase:freeze({kind:'isotropic'})})
 ])
});
