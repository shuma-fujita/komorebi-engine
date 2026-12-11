import test from 'node:test';
import assert from 'node:assert/strict';
import {rasterizeDistantSources,packDiffuseSky,DISTANT_SOURCE_GLSL} from '../renderer/DistantSources.js';
test('distant source raster is deterministic, wraps longitude, and preserves empty sky',()=>{
 const empty=rasterizeDistantSources([],64,32);
 assert.equal(empty.pixels.length,64*32*4);
 assert.ok(empty.pixels.every(v=>v===0));
 const stars=[{direction:[-1,0,0],radiance:1}];
 const a=rasterizeDistantSources(stars,64,32),b=rasterizeDistantSources(stars,64,32);
 assert.deepEqual(a,b);
 assert.ok(a.pixels[(16*64)*4]>0);
 assert.ok(a.pixels[(16*64+63)*4]>0);
 assert.equal(a.pixels[(16*64+32)*4],0);
});

test('observed map retains ICRS directions including galactic center and north galactic pole',()=>{
 const w=512,h=256,rad=Math.PI/180;
 for(const [ra,dec] of [[266.4051,-28.936175],[192.85948,27.12825],[12.85948,-27.12825],[0.35,0],[359.65,0],[90,89.6],[270,-89.6]]){
  const x=Math.floor(ra/360*w),y=Math.floor((dec+90)/180*h);
  const input=new Uint16Array(w*h);input[y*w+x]=65535;
  const {pixels}=packDiffuseSky(input,w,h);
  const a=ra*rad,b=dec*rad,d=[Math.cos(a)*Math.cos(b),Math.sin(b),-Math.sin(a)*Math.cos(b)];
  // Independent reference evaluation of the renderer's inverse spherical mapping.
  const u=Math.atan2(d[2],d[0])/(2*Math.PI)+.5,v=Math.atan2(d[1],Math.hypot(d[0],d[2]))/Math.PI+.5;
  const tx=((Math.floor(u*w)%w)+w)%w,ty=Math.min(h-1,Math.floor(v*h));
  // Exact cell boundaries can land on either neighboring texel; check the footprint.
  let peak=0;
  for(let j=-1;j<=1;j++)for(let i=-1;i<=1;i++){
   const py=ty+j;if(py<0||py>=h)continue;
   peak=Math.max(peak,pixels[(py*w+(tx+i+w)%w)*4]);
  }
  assert.equal(peak,255,'RA '+ra+' Dec '+dec);
 }
 assert.match(DISTANT_SOURCE_GLSL,/distantRadiance\(highp vec3 view/);
});
