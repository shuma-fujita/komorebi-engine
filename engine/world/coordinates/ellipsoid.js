// Geodetic coordinates in degrees and ellipsoidal height in metres.
// Body-fixed Cartesian axes; double precision. Shape supplied by caller.
const DEG=Math.PI/180;
function finite(value,name){
  if(typeof value!=="number" || !Number.isFinite(value)) throw new TypeError(`${name} must be a finite number`);
  return value;
}

function angles(latitude,longitude){
  finite(latitude,"latitude");finite(longitude,"longitude");
  if(Math.abs(latitude)>90 || Math.abs(longitude)>180) throw new RangeError("latitude/longitude must be in degrees within [-90,90]/[-180,180]");
  return [latitude*DEG,longitude*DEG];
}

function vector(v){
  return {x:finite(v.x,"x"),y:finite(v.y,"y"),z:finite(v.z,"z")};
}

export function createEllipsoidCoordinates({semiMajorAxis:A,flattening:F}){
  finite(A,"semiMajorAxis");finite(F,"flattening");
  if(A<=0||F<0||F>=1)throw new RangeError("Invalid ellipsoid shape");
  const B=A*(1-F),E2=F*(2-F);
  function geodeticToEcef({latitude,longitude,height=0}){
    const [phi,lambda]=angles(latitude,longitude);
    finite(height,"height");
    const sin=Math.sin(phi),cos=Math.cos(phi);
    const n=A/Math.sqrt(1-E2*sin*sin);
    return {x:(n+height)*cos*Math.cos(lambda),y:(n+height)*cos*Math.sin(lambda),z:(n*(1-E2)+height)*sin};
  }
  
  function ecefToGeodetic(point){
    const {x,y,z}=vector(point);
    const p=Math.hypot(x,y);
    // Only exterior and near-surface coordinates are supported; the deep
    // interior can have ambiguous geodetic coordinates.
    if(Math.hypot(p,z)<B/2) throw new RangeError("ECEF point too deep inside the ellipsoid");
    if(p<1e-9) return {latitude:z>=0?90:-90,longitude:0,height:Math.abs(z)-B};
    const longitude=Math.atan2(y,x)/DEG;
    let phi=Math.atan2(z,p*(1-E2));
    for(let i=0;i<16;i++){
      const sin=Math.sin(phi),n=A/Math.sqrt(1-E2*sin*sin);
      const next=Math.atan2(z+E2*n*sin,p);
      if(Math.abs(next-phi)<=1e-14){
        phi=next;
        const s=Math.sin(phi),c=Math.cos(phi);
        return {latitude:phi/DEG,longitude,height:p*c+z*s-A*Math.sqrt(1-E2*s*s)};
      }
      phi=next;
    }
    throw new RangeError("ECEF inverse did not converge");
  }
  
  function surfaceNormal({latitude,longitude}){
    const [phi,lambda]=angles(latitude,longitude);
    return {x:Math.cos(phi)*Math.cos(lambda),y:Math.cos(phi)*Math.sin(lambda),z:Math.sin(phi)};
  }
  
  function createGeodeticBasis({latitude,longitude,height=0}){
    const [phi,lambda]=angles(latitude,longitude);
    const east=Object.freeze({x:-Math.sin(lambda),y:Math.cos(lambda),z:0});
    const up=Object.freeze(surfaceNormal({latitude,longitude}));
    const south=Object.freeze({x:Math.sin(phi)*Math.cos(lambda),y:Math.sin(phi)*Math.sin(lambda),z:-Math.cos(phi)});
    return Object.freeze({origin:Object.freeze(geodeticToEcef({latitude,longitude,height})),east,up,south});
  }
  return Object.freeze({geodeticToEcef,ecefToGeodetic,surfaceNormal,createGeodeticBasis});
}
