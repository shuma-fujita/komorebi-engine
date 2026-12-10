// Earth reference ellipsoid (WGS84). Celestial shape data only.
const A=6378137;
const F=1/298.257223563;
const B=A*(1-F);
const E2=F*(2-F);
export const WGS84=Object.freeze({semiMajorAxis:A,semiMinorAxis:B,flattening:F,eccentricitySquared:E2});

