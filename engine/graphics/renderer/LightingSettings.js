// Runtime lighting contract, independent of world, time, weather and geometry.
// Full replacement, validated before publication; no mutable caller references.
export function createLighting(input){
 const plain=v=>v!==null&&typeof v==="object"&&(Object.getPrototypeOf(v)===Object.prototype||Object.getPrototypeOf(v)===null);
 const exact=(v,keys)=>plain(v)&&Object.keys(v).length===keys.length&&keys.every(k=>Object.hasOwn(v,k));
 const fail=path=>{throw new TypeError("Invalid lighting: "+path);};
 if(!exact(input,["ambient","directional"])&&!exact(input,["ambient","directional","reflected"]))fail("settings");
 function light(v,keys,path){
  const linear=exact(v,keys.filter(k=>k!=="color").concat("linearRgb"));
  if(!linear&&!exact(v,keys))fail(path);
  if(linear){
   if(!Array.isArray(v.linearRgb)||v.linearRgb.length!==3||!v.linearRgb.every(x=>Number.isFinite(x)&&x>=0&&x<=1))fail(path+".linearRgb");
  }else if(typeof v.color!=="string"||!/^#[0-9a-fA-F]{6}$/.test(v.color))fail(path+".color");
  if(!Number.isFinite(v.intensity)||v.intensity<0||v.intensity>16)fail(path+".intensity");
  return linear?{linearRgb:Object.freeze([...v.linearRgb]),intensity:v.intensity}:{color:v.color.toLowerCase(),intensity:v.intensity};
 }
 const ambient=light(input.ambient,["color","intensity"],"ambient");
 const directional=light(input.directional,["color","intensity","direction"],"directional");
 const d=input.directional.direction;
 if(!Array.isArray(d)||d.length!==3||!d.every(Number.isFinite)||!Number.isFinite(Math.hypot(...d))||Math.hypot(...d)===0)fail("directional.direction");
 const length=Math.hypot(...d);
 directional.direction=Object.freeze(d.map(x=>x/length));
 const result={ambient:Object.freeze(ambient),directional:Object.freeze(directional)};
 if(input.reflected!==undefined){
  const reflected=light(input.reflected,["color","intensity","direction"],"reflected");
  const d=input.reflected.direction;
  if(!Array.isArray(d)||d.length!==3||!d.every(Number.isFinite)||!Number.isFinite(Math.hypot(...d))||Math.hypot(...d)===0)fail("reflected.direction");
  reflected.direction=Object.freeze(d.map(x=>x/Math.hypot(...d)));
  result.reflected=Object.freeze(reflected);
 }
 return Object.freeze(result);
}
export const DEFAULT_LIGHTING=createLighting({ambient:{color:"#ffffff",intensity:1},directional:{color:"#ffffff",intensity:0,direction:[0,1,0]}});
