import {relativeDensityAt,opticalCoefficientAt} from './medium-properties.js';
// Spherical reference shell. No illumination or display values in the LUT.
// Coordinates: sqrt(normalized height), normalized cosine from tangent-to-solid
// to zenith. This separates geometrical blocking from interpolation.
export function createColumnDensityTable({radiusM,medium,heightCount=64,angleCount=128,steps=128}){
 const R=radiusM,H=medium.topHeightM,T=R+H,C=medium.components.length;
 if(![R,H].every(v=>Number.isFinite(v)&&v>0)||![heightCount,angleCount,steps].every(v=>Number.isInteger(v)&&v>=2&&v<=512)||heightCount*angleCount*Math.max(1,C)>1e6)throw new RangeError('Invalid table configuration');
 const data=new Float32Array(heightCount*angleCount*C);
 const horizon=r=>-Math.sqrt(Math.max(0,1-(R/r)**2));
 const index=(i,j,k)=>(i*angleCount+j)*C+k;
 for(let i=0;i<heightCount;i++){
  const h=H*(i/(heightCount-1))**2,r=R+h,m=horizon(r);
  for(let j=0;j<angleCount;j++){
   const mu=m+(1-m)*j/(angleCount-1);
   const end=-r*mu+Math.sqrt(Math.max(0,T*T-r*r*(1-mu*mu)));
   const ds=end/steps;
   for(let n=0;n<steps;n++){
    const t=(n+.5)*ds;
    const altitude=Math.max(0,Math.sqrt(r*r+2*r*mu*t+t*t)-R);
    for(let k=0;k<C;k++)data[index(i,j,k)]+=relativeDensityAt(medium.components[k].density,altitude)*ds;
   }
  }
 }
 function sample(heightM,cosine){
  if(!Number.isFinite(heightM)||heightM<0||heightM>H||!Number.isFinite(cosine)||Math.abs(cosine)>1)throw new RangeError('Outside table domain');
  const m=horizon(R+heightM);
  if(cosine<m-1e-12)return {blocked:true,columnsM:null};
  const x=Math.sqrt(heightM/H)*(heightCount-1),y=Math.max(0,Math.min(1,(cosine-m)/(1-m)))*(angleCount-1);
  const i=Math.min(heightCount-2,Math.floor(x)),j=Math.min(angleCount-2,Math.floor(y)),u=x-i,v=y-j;
  const columnsM=Array.from({length:C},(_,k)=>(1-u)*((1-v)*data[index(i,j,k)]+v*data[index(i,j+1,k)])+u*((1-v)*data[index(i+1,j,k)]+v*data[index(i+1,j+1,k)]));
  return {blocked:false,columnsM};
 }
 function transmission(heightM,cosine,wavelengthM){
  if(!Number.isFinite(wavelengthM)||wavelengthM<=0)throw new RangeError('Invalid wavelength');
  const q=sample(heightM,cosine);
  if(q.blocked)return {blocked:true,opticalDepth:Infinity,transmittance:0};
  const opticalDepth=q.columnsM.reduce((sum,v,k)=>{
   const c=medium.components[k];return sum+v*(opticalCoefficientAt(c.scattering,wavelengthM)+opticalCoefficientAt(c.absorption,wavelengthM));
  },0);
  return {blocked:false,opticalDepth,transmittance:Math.exp(-opticalDepth)};
 }
 return Object.freeze({radiusM,topHeightM:H,heightCount,angleCount,componentCount:C,byteLength:data.byteLength,copyData:()=>data.slice(),sample,transmission});
}
