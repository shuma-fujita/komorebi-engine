// Rasterize distant radiance once. Equirectangular texture, row zero at south pole.
// No celestial catalog, clock or atmosphere policy in this renderer helper.
export function rasterizeDistantSources(stars,width=2048,height=1024){
 if(!Array.isArray(stars)||!Number.isInteger(width)||!Number.isInteger(height)||width<2||height<2)throw new TypeError('Invalid distant sources');
 const pixels=new Uint8Array(width*height*4);
 for(const {direction:d,radiance:r} of stars){
  const x=(Math.atan2(d[2],d[0])/(2*Math.PI)+.5)*width;
  const y=(Math.asin(Math.max(-1,Math.min(1,d[1])))/Math.PI+.5)*height;
  const strength=Math.sqrt(Math.max(0,r))*255;
  for(let j=-1;j<=1;j++)for(let i=-1;i<=1;i++){
   const px=Math.floor(x)+i,py=Math.floor(y)+j;
   if(py<0||py>=height)continue;
   const weight=Math.exp(-2*((px+.5-x)**2+(py+.5-y)**2));
   const k=(py*width+((px%width)+width)%width)*4;
   const v=Math.min(255,pixels[k]+Math.round(strength*weight));
   pixels[k]=pixels[k+1]=pixels[k+2]=v;pixels[k+3]=255;
  }
 }
 return {pixels,width,height};
}
// Encode linear diffuse radiance into a compact filterable texture.
// Input: RA ascending from zero; rows south to north.
export function packDiffuseSky(samples,width,height){
 if(!(samples instanceof Uint16Array)||samples.length!==width*height||!Number.isInteger(width)||!Number.isInteger(height)||width<2||height<2||(width&(width-1))||(height&(height-1)))throw new TypeError('Invalid diffuse sky');
 const pixels=new Uint8Array(width*height*4);
 for(let y=0;y<height;y++)for(let x=0;x<width;x++){
  const sourceX=(width+width/2-1-x)%width;
  const v=Math.round(255*Math.sqrt(samples[y*width+sourceX]/65535));
  const k=(y*width+x)*4;pixels[k]=pixels[k+1]=pixels[k+2]=v;pixels[k+3]=255;
 }
 return {pixels,width,height};
}
export const DISTANT_SOURCE_GLSL=`
 uniform sampler2D uDistantMap;
 uniform float uDistantEnabled;
 uniform float uDiffuseGain;
 uniform highp vec3 uDistantX,uDistantY,uDistantZ;
 vec3 distantRadiance(highp vec3 view,vec3 scattered){
  if(uDistantEnabled<0.5||view.y<=0.0)return vec3(0.0);
  highp vec3 d=normalize(vec3(dot(view,uDistantX),dot(view,uDistantY),dot(view,uDistantZ)));
  highp float horizontal=length(d.xz);
  highp float longitude=horizontal>0.000001?atan(d.z,d.x):0.0;
  highp vec2 uv=vec2(longitude/6.28318530718+0.5,atan(d.y,horizontal)/3.14159265359+0.5);
  highp float s=texture2D(uDistantMap,uv).r;
  float brightness=max(scattered.r,max(scattered.g,scattered.b));
  float contrast=1.0-smoothstep(0.001,0.045,brightness);
  float transmission=exp(-0.16/(0.12+max(view.y,0.0)));
  // Display contrast: suppress the faint diffuse pedestal without changing source coordinates.
  highp float flux=s*s;
  highp float visibleFlux=flux*smoothstep(0.001,0.008,flux);
  return vec3(visibleFlux*0.35*contrast*transmission*uDiffuseGain);
 }
`;
export const distantKeys=['uDistantMap','uDistantEnabled','uDiffuseGain','uDistantX','uDistantY','uDistantZ'];
export function distantLocations(gl,program){return Object.fromEntries(distantKeys.map(k=>[k,gl.getUniformLocation(program,k)]));}
export function distantUniforms(T){return {uDistantMap:{value:null},uDistantEnabled:{value:0},uDiffuseGain:{value:1},uDistantX:{value:new T.Vector3(1,0,0)},uDistantY:{value:new T.Vector3(0,1,0)},uDistantZ:{value:new T.Vector3(0,0,1)}};}
