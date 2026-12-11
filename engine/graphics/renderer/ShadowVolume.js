import {itemRotation,inverseRotate} from "./RenderPose.js";
import { castsDirectionalShadow } from "./ShadowCasters.js";
// Temporary diagnostic value: compare distant shadow flicker with the previous 0.15 m.
export const SHADOW_VOLUME_BIAS_METERS=0.25;
export class ShadowVolumePass {
  constructor(gl){
    this.gl=gl;this.volumeCache=new Map();this.shadows=null;
    if(gl.getParameter(gl.STENCIL_BITS)<8)throw new Error("Shadow volume requires 8 stencil bits");
    const buffer=gl.createBuffer();gl.bindBuffer(gl.ARRAY_BUFFER,buffer);
    gl.bufferData(gl.ARRAY_BUFFER,new Float32Array([-1,-1,1,-1,-1,1,1,1]),gl.STATIC_DRAW);
    this.quad=buffer;this.initializeShadows();
  }
  // Z-fail stencil volumes. No light-space framebuffer or texture.
  initializeShadows(){
    const gl=this.gl;
    const program=makeProgram(gl,`
      attribute vec4 aVolume;
      uniform mat4 uMatrix;
      uniform vec3 uOffset,uDirection;
      uniform mat3 uRotation;
      uniform float uVolumeBias;
      void main(){
        vec3 p=uRotation*aVolume.xyz+uOffset;
        p-=uDirection*(uVolumeBias+100000.0*aVolume.w);
        gl_Position=uMatrix*vec4(p,1.0);
      }`,`precision mediump float;void main(){gl_FragColor=vec4(0.0);}`);
    const mark=makeProgram(gl,`attribute vec2 aCorner;void main(){gl_Position=vec4(aCorner,0.0,1.0);}`,
      `precision mediump float;void main(){gl_FragColor=vec4(0.0);}`);
    this.shadows={program,mark,position:gl.getAttribLocation(program,"aVolume"),
      matrix:gl.getUniformLocation(program,"uMatrix"),offset:gl.getUniformLocation(program,"uOffset"),
      direction:gl.getUniformLocation(program,"uDirection"),bias:gl.getUniformLocation(program,"uVolumeBias"),rotation:gl.getUniformLocation(program,"uRotation"),
      corner:gl.getAttribLocation(mark,"aCorner")};
  }

  volumeFor(obj,dir,k){
    const gl=this.gl,g=obj.geometry;
    const local=inverseRotate(itemRotation(obj),dir);
    let pair=this.volumeCache.get(g);
    if(!pair){pair=[];this.volumeCache.set(g,pair);}
    let entry=pair[k];
    const key=local.join(",");
    if(entry?.key===key)return entry;
    if(!entry){entry={buffer:gl.createBuffer()};pair[k]=entry;}
    const verts=buildVolume(g.positions,local);
    gl.bindBuffer(gl.ARRAY_BUFFER,entry.buffer);
    gl.bufferData(gl.ARRAY_BUFFER,verts,gl.DYNAMIC_DRAW);
    entry.key=key;entry.count=verts.length/4;
    return entry;
  }

  markVolumes(objects,matrix,source,k){
    const gl=this.gl,sh=this.shadows,dir=source?.direction,bit=64<<k;
    if(!source?.intensity||!dir||dir[1]<=0)return;
    // Temporary opt-in diagnostic, absent in normal runtime.
    const diagnostic=globalThis.__komorebiShadowDiagnostic;
    const stats=diagnostic?{light:k,depthBits:gl.getParameter(gl.DEPTH_BITS),stencilBits:gl.getParameter(gl.STENCIL_BITS),casters:0,surfaces:0,triangles:0,volumeTriangles:0}:null;
    // Lower six bits hold a wrapping winding count; upper two bits retain
    // independent sun/moon masks. Overlap of 64 volumes can alias to zero.
    gl.enable(gl.STENCIL_TEST);gl.stencilMask(63);gl.clearStencil(0);gl.clear(gl.STENCIL_BUFFER_BIT);
    gl.colorMask(false,false,false,false);gl.depthMask(false);gl.disable(gl.BLEND);
    gl.disable(gl.CULL_FACE);gl.enable(gl.DEPTH_TEST);gl.depthFunc(gl.LESS);
    gl.stencilFunc(gl.ALWAYS,0,63);
    gl.stencilOpSeparate(gl.FRONT,gl.KEEP,gl.DECR_WRAP,gl.KEEP);
    gl.stencilOpSeparate(gl.BACK,gl.KEEP,gl.INCR_WRAP,gl.KEEP);
    gl.useProgram(sh.program);
    gl.uniformMatrix4fv(sh.matrix,false,matrix);gl.uniform3fv(sh.direction,dir);gl.uniform1f(sh.bias,diagnostic?.bias??SHADOW_VOLUME_BIAS_METERS);
    for(let i=0;i<gl.getParameter(gl.MAX_VERTEX_ATTRIBS);i++)gl.disableVertexAttribArray(i);
    gl.enableVertexAttribArray(sh.position);
    // Diagnostic only: shift depth comparison, not world-space volume vertices.
    const depthUnits=diagnostic?.depthUnits??0;
    if(depthUnits){gl.enable(gl.POLYGON_OFFSET_FILL);gl.polygonOffset(0,depthUnits);}
    try{
    for(const obj of objects){
      // Opaque material surfaces occlude light just like ordinary mesh faces.
      if(!castsDirectionalShadow(obj)||diagnostic?.excludeSurfaces&&obj.surface)continue;
      const e=this.volumeFor(obj,dir,k);if(!e.count)continue;
      if(stats){stats.casters++;stats.surfaces+=Number(Boolean(obj.surface));stats.triangles+=obj.geometry.positions.length/9;stats.volumeTriangles+=e.count/3;}
      gl.uniform3fv(sh.offset,obj.position);gl.uniformMatrix3fv(sh.rotation,false,itemRotation(obj));
      gl.bindBuffer(gl.ARRAY_BUFFER,e.buffer);gl.vertexAttribPointer(sh.position,4,gl.FLOAT,false,0,0);
      gl.drawArrays(gl.TRIANGLES,0,e.count);
    }
    }finally{if(depthUnits){gl.disable(gl.POLYGON_OFFSET_FILL);gl.polygonOffset(0,0);}}
    if(stats)diagnostic.report?.({...stats,depthUnits},gl);
    gl.disableVertexAttribArray(sh.position);
    gl.disable(gl.DEPTH_TEST);gl.stencilMask(bit);
    gl.stencilFunc(gl.NOTEQUAL,bit,63);gl.stencilOp(gl.KEEP,gl.KEEP,gl.REPLACE);
    gl.useProgram(sh.mark);gl.bindBuffer(gl.ARRAY_BUFFER,this.quad);
    gl.enableVertexAttribArray(sh.corner);gl.vertexAttribPointer(sh.corner,2,gl.FLOAT,false,0,0);
    gl.drawArrays(gl.TRIANGLE_STRIP,0,4);gl.disableVertexAttribArray(sh.corner);
    gl.stencilMask(63);gl.clear(gl.STENCIL_BUFFER_BIT);
    gl.stencilMask(0);gl.stencilOp(gl.KEEP,gl.KEEP,gl.KEEP);
    gl.colorMask(true,true,true,true);gl.enable(gl.DEPTH_TEST);gl.enable(gl.BLEND);
    gl.blendFunc(gl.SRC_ALPHA,gl.ONE_MINUS_SRC_ALPHA);
  }


  releaseGeometry(geometry){const pair=this.volumeCache.get(geometry);if(pair){for(const e of pair)if(e)this.gl.deleteBuffer(e.buffer);this.volumeCache.delete(geometry);}}
  dispose(){for(const g of this.volumeCache.keys())this.releaseGeometry(g);this.gl.deleteBuffer(this.quad);this.gl.deleteProgram(this.shadows.program);this.gl.deleteProgram(this.shadows.mark);}
}
function compile(gl,type,text){
  const shader=gl.createShader(type);
  gl.shaderSource(shader,text);gl.compileShader(shader);
  if(!gl.getShaderParameter(shader,gl.COMPILE_STATUS)){
    const error=gl.getShaderInfoLog(shader);
    gl.deleteShader(shader);
    throw new Error("Renderer A shader: "+error);
  }
  return shader;
}
function makeProgram(gl,vs,fs){
  const p=gl.createProgram(),v=compile(gl,gl.VERTEX_SHADER,vs),f=compile(gl,gl.FRAGMENT_SHADER,fs);
  gl.attachShader(p,v);gl.attachShader(p,f);gl.linkProgram(p);
  gl.deleteShader(v);gl.deleteShader(f);
  if(!gl.getProgramParameter(p,gl.LINK_STATUS)){
    const err=gl.getProgramInfoLog(p);gl.deleteProgram(p);
    throw new Error("Renderer A link: "+err);
  }
  return p;
}

// Union of extruded light-facing triangles. Cancel shared directed edges so
// internal sides disappear. Closed consistently wound meshes work best;
// open/reversed faces and transparent casters are current limitations.
export function buildVolume(p,d){
  const out=[],edges=new Map();
  const v=(i)=>[p[i],p[i+1],p[i+2]];
  const push=(a,w)=>out.push(a[0],a[1],a[2],w);
  const tri=(a,b,c,wa,wb,wc)=>{push(a,wa);push(b,wb);push(c,wc);};
  const edge=(a,b)=>{
    const ka=a.join(","),kb=b.join(","),key=ka+"|"+kb,reverse=kb+"|"+ka;
    const opposite=edges.get(reverse);
    if(opposite?.count){if(--opposite.count===0)edges.delete(reverse);return;}
    const old=edges.get(key);if(old)old.count++;else edges.set(key,{a,b,count:1});
  };
  for(let i=0;i+8<p.length;i+=9){
    const a=v(i),b=v(i+3),c=v(i+6);
    const u=b.map((x,j)=>x-a[j]),w=c.map((x,j)=>x-a[j]);
    const n=[u[1]*w[2]-u[2]*w[1],u[2]*w[0]-u[0]*w[2],u[0]*w[1]-u[1]*w[0]];
    if(n[0]*d[0]+n[1]*d[1]+n[2]*d[2]<=0)continue;
    tri(a,b,c,0,0,0);tri(c,b,a,1,1,1);
    edge(a,b);edge(b,c);edge(c,a);
  }
  for(const {a,b,count} of edges.values())for(let i=0;i<count;i++){
    tri(b,a,a,0,0,1);tri(b,a,b,0,1,1);
  }
  return new Float32Array(out);
}
