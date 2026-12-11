// Synthetic distant celestial sources, fixed in an inertial equatorial frame.
// Directions are unit vectors, radiance is relative (not calibrated SI).
// No observer, time, texture, renderer, or application dependency.
const TAU=2*Math.PI;
function randomSource(seed){
 let state=seed>>>0;
 return ()=>{state=(Math.imul(state,1664525)+1013904223)>>>0;return state/4294967296;};
}
const freeze=Object.freeze;
function unit(v){const n=Math.hypot(...v);return freeze(v.map(x=>x/n));}
function cross(a,b){return [a[1]*b[2]-a[2]*b[1],a[2]*b[0]-a[0]*b[2],a[0]*b[1]-a[1]*b[0]];}
export function createSyntheticStarField({seed,count,bandCount,galacticNormal,bandWidth}){
 if(!Number.isInteger(seed)||!Number.isSafeInteger(count)||count<0||!Number.isSafeInteger(bandCount)||bandCount<0||!Array.isArray(galacticNormal)||galacticNormal.length!==3||!galacticNormal.every(Number.isFinite)||Math.hypot(...galacticNormal)<1e-9||!Number.isFinite(bandWidth)||bandWidth<=0||bandWidth>Math.PI/2)throw new RangeError('Invalid synthetic star field');
 const rand=randomSource(seed),normal=unit(galacticNormal);
 const tangent=unit(cross(normal,Math.abs(normal[1])<.9?[0,1,0]:[1,0,0])),bitangent=cross(normal,tangent);
 const stars=[];
 function add(direction){
  // Many faint sources, few bright sources; stable relative radiance.
  const radiance=.04+.96*Math.pow(rand(),5);
  stars.push(freeze({direction:freeze(direction),radiance}));
 }
 for(let i=0;i<count;i++){
  const y=2*rand()-1,phi=TAU*rand(),r=Math.sqrt(Math.max(0,1-y*y));
  add([r*Math.cos(phi),y,r*Math.sin(phi)]);
 }
 for(let i=0;i<bandCount;i++){
  const phi=TAU*rand(),latitude=(rand()+rand()-1)*bandWidth,c=Math.cos(latitude),s=Math.sin(latitude);
  add(normal.map((n,j)=>c*(tangent[j]*Math.cos(phi)+bitangent[j]*Math.sin(phi))+s*n));
 }
 return freeze({stars:freeze(stars),galacticBand:freeze({normal,widthRadians:bandWidth})});
}
