// Experimental photographic adaptation proxy, not a calibrated retinal model.
export const luminance=rgb=>rgb[0]*.2126+rgb[1]*.7152+rgb[2]*.0722;
export function meter(samples){
 const values=samples.map(luminance).filter(v=>Number.isFinite(v)&&v>=0).sort((a,b)=>a-b);
 if(!values.length)throw Error('No valid luminance samples');
 const trimmed=values.slice(0,Math.max(1,Math.ceil(values.length*.98)));
 return Math.exp(trimmed.reduce((sum,v)=>sum+Math.log(Math.max(1e-9,v)),0)/trimmed.length);
}
export const targetGain=L=>Math.max(.000001,Math.min(100000,.18/Math.max(1e-9,L)));
export function adapt(current,target,dt){
 if(!(current>0&&target>0&&dt>=0))throw Error('Invalid adaptation state');
 const tau=target<current?.5:5;
 return Math.exp(Math.log(target)+(Math.log(current)-Math.log(target))*Math.exp(-dt/tau));
}
export function display(rgb,gain,shoulder){
 const x=rgb.map(v=>Math.max(0,v*gain)),y=luminance(x);
 const k=shoulder?1/(1+y):1;
 return x.map(v=>{v=Math.min(1,v*k);return Math.round(255*(v<=.0031308?12.92*v:1.055*v**(1/2.4)-.055));});
}
// Approximate photopic luminance from truncated, clipped linear RGB.
// 683 lm/W is the photopic conversion factor; no rod spectral reconstruction.
export const approxCdM2=Y=>683*Math.max(0,Y);
export function humanState(Y){
 const cd=approxCdM2(Y);
 const t=Math.max(0,Math.min(1,(Math.log10(Math.max(cd,1e-9))-Math.log10(.005))/(Math.log10(5)-Math.log10(.005))));
 const cone=t*t*(3-2*t);
 // Research-only brightness anchor: retain a visible day/night distinction.
 const anchor=.18*(.025+.975*cone);
 const gain=Math.min(100000,anchor/Math.max(Y,1e-9));
 return {cd,cone,anchor,gain};
}
export function humanDisplay(rgb,state,shoulder){
 const Y=luminance(rgb);
 return display(rgb.map(v=>Y+(v-Y)*state.cone),state.gain,shoulder);
}
// Research RGB diagonal chromatic adaptation, not a spectral cone model.
export function adaptationWhite(white,cone){
 const Y=luminance(white);
 if(!(Y>0)||!white.every(v=>Number.isFinite(v)&&v>0))return [1,1,1];
 return white.map(v=>Math.exp(cone*.8*Math.log(Math.max(.25,Math.min(4,Y/v)))));
}
export function toneV3(rgb,state,white,{color=true,tone=true}={}){
 const k=color?adaptationWhite(white,state.cone):[1,1,1];
 const Y=luminance(rgb),x=rgb.map((v,i)=>Math.max(0,(Y+(v-Y)*state.cone)*k[i]*state.gain));
 const y=luminance(x);
 // Experimental luminance curve, with a midtone lift and a continuous shoulder.
 const mapped=tone?Math.pow(y,.8)/(1+Math.pow(y,.8)):y/(1+y);
 const scale=y>0?mapped/y:0;
 // Blend toward equal-luminance neutral only when needed to fit display gamut.
 const peak=Math.max(...x)*scale;
 const sat=peak>1?Math.max(0,Math.min(1,(1-mapped)/(peak-mapped))):1;
 return x.map(v=>{const z=Math.max(0,Math.min(1,mapped+(v*scale-mapped)*sat));return Math.round(255*(z<=.0031308?12.92*z:1.055*z**(1/2.4)-.055));});
}

// Shared display transform: accepts unexposed linear RGB radiance, not sRGB.
// Uniform factors are calculated on CPU. No renderer, world, or DOM dependency.
export const OBSERVER_DISPLAY_GLSL = `
float observerY(vec3 v){return dot(v,vec3(.2126,.7152,.0722));}
float observerSrgb(float x){return x<=.0031308?12.92*x:1.055*pow(x,1./2.4)-.055;}
vec3 observerDisplay(vec3 rgb,vec3 factors,float gain,float cone){
 float l=observerY(rgb);
 vec3 x=max(vec3(0.),(vec3(l)+(rgb-vec3(l))*cone)*factors*gain);
 float y=observerY(x),p=pow(y,.8),mapped=p/(1.+p),scale=y>0.?mapped/y:0.;
 vec3 z=x*scale;float peak=max(z.r,max(z.g,z.b));
 float sat=peak>1.?clamp((1.-mapped)/(peak-mapped),0.,1.):1.;
 z=clamp(vec3(mapped)+(z-vec3(mapped))*sat,0.,1.);
 return vec3(observerSrgb(z.r),observerSrgb(z.g),observerSrgb(z.b));
}
`;
export function observerUniforms(state,white){
 if(!state||!Number.isFinite(state.gain)||state.gain<=0||!Number.isFinite(state.cone)||state.cone<0||state.cone>1)throw new RangeError('Invalid observer state');
 if(!white||white.length!==3||!Array.from(white).every(v=>Number.isFinite(v)&&v>=0))throw new RangeError('Invalid observer white');
 return {gain:state.gain,cone:state.cone,factors:adaptationWhite(Array.from(white),state.cone)};
}
export function advanceObserver(current,target,dt){
 if(!Number.isFinite(dt)||dt<0)throw new RangeError('Invalid elapsed time');
 if(!current)return {...target};
 const tau=target.gain<current.gain?.5:5,k=1-Math.exp(-dt/tau);
 return {...target,gain:adapt(current.gain,target.gain,dt),cone:current.cone+(target.cone-current.cone)*k};
}
