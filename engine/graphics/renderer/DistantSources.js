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
export const DISTANT_SOURCE_GLSL=`
 uniform sampler2D uDistantMap;
 uniform float uDistantEnabled;
 uniform vec3 uDistantX,uDistantY,uDistantZ;
 highp vec3 distantRadiance(vec3 view,highp vec3 scattered){
  if(uDistantEnabled<0.5||skyOccluded(view))return vec3(0.0);
  vec3 d=normalize(vec3(dot(view,uDistantX),dot(view,uDistantY),dot(view,uDistantZ)));
  vec2 uv=vec2(atan(d.z,d.x)/6.28318530718+0.5,asin(clamp(d.y,-1.0,1.0))/3.14159265359+0.5);
  float s=texture2D(uDistantMap,uv).r;
  highp float scale=uHumanSkyEnabled>0.5?uHumanSkyScale:1.0;
  highp float brightness=max(scattered.r,max(scattered.g,scattered.b))*scale;
  float contrast=1.0-smoothstep(0.001,0.045,brightness);
  float transmission=exp(-0.16/(0.12+max(view.y,0.0)));
  return vec3(s*s*0.35*contrast*transmission)/scale;
 }
`;
export const distantKeys=['uDistantMap','uDistantEnabled','uDistantX','uDistantY','uDistantZ'];
export function distantLocations(gl,program){return Object.fromEntries(distantKeys.map(k=>[k,gl.getUniformLocation(program,k)]));}
export function distantUniforms(T){return {uDistantMap:{value:null},uDistantEnabled:{value:0},uDistantX:{value:new T.Vector3(1,0,0)},uDistantY:{value:new T.Vector3(0,1,0)},uDistantZ:{value:new T.Vector3(0,0,1)}};}
