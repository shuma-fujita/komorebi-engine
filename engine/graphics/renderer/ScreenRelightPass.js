// Opt-in WebGL1 MRT trial. Default renderer/context and MSAA remain untouched.
// Alpha in variant 0 is opaque coverage, not a second physical property.
export class ScreenRelightPass {
 constructor(gl,{vs,fs},makeProgram,locations){
  this.gl=gl;this.db=gl.getExtension('WEBGL_draw_buffers');
  if(!this.db||gl.getParameter(this.db.MAX_DRAW_BUFFERS_WEBGL)<4||gl.getParameter(this.db.MAX_COLOR_ATTACHMENTS_WEBGL)<4)throw Error('four MRT attachments unavailable');
  const d=this.db;this.attachments=Array.from({length:4},(_,i)=>d.COLOR_ATTACHMENT0_WEBGL+i);
  // Derive variants directly from the production shader; preserve all material,
  // texture, emission and fog math. Glow is not in the opaque pass.
  const main=fs.indexOf('void main() {'),start=fs.indexOf('vec3 base=vColor;',main);
  const end=fs.indexOf('gl_FragColor=vec4(color,uOpacity);',start);
  if(main<0||start<0||end<0)throw Error('mesh shader contract changed');
  const body=fs.slice(start,end).replace('1.0-uShadowEnabled.x','1.0-shadow.x').replace('1.0-uShadowEnabled.y','1.0-shadow.y');
  const fragment='#extension GL_EXT_draw_buffers : require\n'+fs.slice(0,main)+'vec4 shade(vec2 shadow){'+body+'return vec4(color,1.0);}\nvoid main(){gl_FragData[0]=shade(vec2(0.,0.));gl_FragData[1]=shade(vec2(1.,0.));gl_FragData[2]=shade(vec2(0.,1.));gl_FragData[3]=shade(vec2(1.,1.));}';
  this.program=makeProgram(gl,vs,fragment);this.locations=locations(this.program);
  const vertex='attribute vec2 aCorner;void main(){gl_Position=vec4(aCorner,0.,1.);}';
  this.quad=makeProgram(gl,vertex,`precision highp float;
 uniform sampler2D uImage;uniform sampler2D uCoverage;uniform vec2 uSize;
 uniform bool uComposite,uAntialias;
 vec3 sampleAt(vec2 p){return texture2D(uImage,clamp(p/uSize,.5/uSize,1.-.5/uSize)).rgb;}
 float luma(vec3 v){return dot(v,vec3(.299,.587,.114));}
 void main(){vec2 p=gl_FragCoord.xy;
 if(uComposite){if(texture2D(uCoverage,p/uSize).a<.5)discard;gl_FragColor=vec4(sampleAt(p),1.);return;}
 vec3 center=sampleAt(p);if(!uAntialias){gl_FragColor=vec4(center,1.);return;}float m=luma(center),nw=luma(sampleAt(p+vec2(-1,1))),ne=luma(sampleAt(p+vec2(1,1))),sw=luma(sampleAt(p+vec2(-1,-1))),se=luma(sampleAt(p+vec2(1,-1)));
 float lo=min(m,min(min(nw,ne),min(sw,se))),hi=max(m,max(max(nw,ne),max(sw,se)));
 if(hi-lo<max(.0312,hi*.125)){gl_FragColor=vec4(center,1.);return;}
 vec2 dir=vec2(-((nw+ne)-(sw+se)),(nw+sw)-(ne+se));
 float reduce=max((nw+ne+sw+se)*.03125,.0078125);
 dir=clamp(dir/(min(abs(dir.x),abs(dir.y))+reduce),vec2(-8),vec2(8));
 vec3 a=.5*(sampleAt(p-dir/6.)+sampleAt(p+dir/6.));vec3 b=a*.5+.25*(sampleAt(p-dir*.5)+sampleAt(p+dir*.5));
 float lb=luma(b);gl_FragColor=vec4(lb<lo||lb>hi?a:b,1.);
 }`);
  this.q={corner:gl.getAttribLocation(this.quad,'aCorner'),image:gl.getUniformLocation(this.quad,'uImage'),coverage:gl.getUniformLocation(this.quad,'uCoverage'),size:gl.getUniformLocation(this.quad,'uSize'),composite:gl.getUniformLocation(this.quad,'uComposite'),antialias:gl.getUniformLocation(this.quad,'uAntialias')};
  this.buffer=gl.createBuffer();gl.bindBuffer(gl.ARRAY_BUFFER,this.buffer);gl.bufferData(gl.ARRAY_BUFFER,new Float32Array([-1,-1,1,-1,-1,1,1,1]),gl.STATIC_DRAW);
 }
 prepare(w,h){
  if(this.target?.w===w&&this.target?.h===h)return;
  this.releaseTarget();
  if(w*h*24>48*1048576)throw Error('48 MiB trial buffer limit');
  const gl=this.gl,d=this.db,t={w,h,tex:[],f:gl.createFramebuffer(),out:gl.createFramebuffer(),depth:gl.createRenderbuffer(),color:null};this.target=t;
  const texture=()=>{const x=gl.createTexture();gl.bindTexture(gl.TEXTURE_2D,x);gl.texParameteri(gl.TEXTURE_2D,gl.TEXTURE_MIN_FILTER,gl.LINEAR);gl.texParameteri(gl.TEXTURE_2D,gl.TEXTURE_MAG_FILTER,gl.LINEAR);gl.texParameteri(gl.TEXTURE_2D,gl.TEXTURE_WRAP_S,gl.CLAMP_TO_EDGE);gl.texParameteri(gl.TEXTURE_2D,gl.TEXTURE_WRAP_T,gl.CLAMP_TO_EDGE);gl.texImage2D(gl.TEXTURE_2D,0,gl.RGBA,w,h,0,gl.RGBA,gl.UNSIGNED_BYTE,null);return x;};
  const check=()=>{if(gl.checkFramebufferStatus(gl.FRAMEBUFFER)!==gl.FRAMEBUFFER_COMPLETE)throw Error('trial framebuffer incomplete');};
  gl.bindRenderbuffer(gl.RENDERBUFFER,t.depth);gl.renderbufferStorage(gl.RENDERBUFFER,gl.DEPTH_STENCIL,w,h);
  gl.bindFramebuffer(gl.FRAMEBUFFER,t.f);gl.framebufferRenderbuffer(gl.FRAMEBUFFER,gl.DEPTH_STENCIL_ATTACHMENT,gl.RENDERBUFFER,t.depth);
  for(const a of this.attachments){const x=texture();t.tex.push(x);gl.framebufferTexture2D(gl.FRAMEBUFFER,a,gl.TEXTURE_2D,x,0);}
  d.drawBuffersWEBGL(this.attachments);check();
  gl.bindFramebuffer(gl.FRAMEBUFFER,t.out);t.color=texture();gl.framebufferTexture2D(gl.FRAMEBUFFER,gl.COLOR_ATTACHMENT0,gl.TEXTURE_2D,t.color,0);gl.framebufferRenderbuffer(gl.FRAMEBUFFER,gl.DEPTH_STENCIL_ATTACHMENT,gl.RENDERBUFFER,t.depth);d.drawBuffersWEBGL([gl.COLOR_ATTACHMENT0]);check();
 }
 beginBackground(){const gl=this.gl;gl.bindFramebuffer(gl.FRAMEBUFFER,this.target.out);this.db.drawBuffersWEBGL([gl.COLOR_ATTACHMENT0]);}
 beginOpaque(){const gl=this.gl;gl.bindFramebuffer(gl.FRAMEBUFFER,this.target.f);this.db.drawBuffersWEBGL(this.attachments);const c=gl.getParameter(gl.COLOR_CLEAR_VALUE);gl.clearColor(0,0,0,0);gl.clear(gl.COLOR_BUFFER_BIT);gl.clearColor(...c);}
 quadDraw(texture,composite,antialias=true){
  const gl=this.gl,q=this.q,t=this.target;gl.useProgram(this.quad);gl.uniform2f(q.size,t.w,t.h);gl.uniform1i(q.composite,composite?1:0);gl.uniform1i(q.antialias,antialias?1:0);
  gl.activeTexture(gl.TEXTURE0);gl.bindTexture(gl.TEXTURE_2D,texture);gl.uniform1i(q.image,0);gl.activeTexture(gl.TEXTURE1);gl.bindTexture(gl.TEXTURE_2D,composite?t.tex[0]:texture);gl.uniform1i(q.coverage,1);gl.activeTexture(gl.TEXTURE0);
  for(let i=0;i<gl.getParameter(gl.MAX_VERTEX_ATTRIBS);i++)gl.disableVertexAttribArray(i);
  gl.bindBuffer(gl.ARRAY_BUFFER,this.buffer);gl.enableVertexAttribArray(q.corner);gl.vertexAttribPointer(q.corner,2,gl.FLOAT,false,0,0);gl.drawArrays(gl.TRIANGLE_STRIP,0,4);gl.disableVertexAttribArray(q.corner);
 }
 compose(bits){
  const gl=this.gl,t=this.target;this.beginBackground();gl.disable(gl.DEPTH_TEST);gl.disable(gl.BLEND);gl.depthMask(false);gl.stencilMask(0);gl.enable(gl.STENCIL_TEST);
  let n=0;if(!bits){gl.disable(gl.STENCIL_TEST);this.quadDraw(t.tex[0],true);n++;}
  else for(const mask of [0,64,128,192]){if((mask&bits)!==mask)continue;gl.stencilFunc(gl.EQUAL,mask,192);this.quadDraw(t.tex[mask>>6],true);n++;}
  gl.disable(gl.STENCIL_TEST);gl.stencilMask(255);gl.depthMask(true);gl.depthFunc(gl.LESS);gl.enable(gl.DEPTH_TEST);gl.enable(gl.BLEND);gl.blendFunc(gl.SRC_ALPHA,gl.ONE_MINUS_SRC_ALPHA);return n;
 }
 present(antialias=true){const gl=this.gl;gl.bindFramebuffer(gl.FRAMEBUFFER,null);this.db.drawBuffersWEBGL([gl.BACK]);gl.disable(gl.DEPTH_TEST);gl.disable(gl.BLEND);this.quadDraw(this.target.color,false,antialias);gl.enable(gl.DEPTH_TEST);gl.enable(gl.BLEND);}
 releaseTarget(){const t=this.target;if(!t)return;const gl=this.gl;gl.bindFramebuffer(gl.FRAMEBUFFER,null);for(const x of t.tex)gl.deleteTexture(x);gl.deleteTexture(t.color);gl.deleteFramebuffer(t.f);gl.deleteFramebuffer(t.out);gl.deleteRenderbuffer(t.depth);this.target=null;}
 dispose(){this.releaseTarget();const gl=this.gl;gl.deleteProgram(this.program);gl.deleteProgram(this.quad);gl.deleteBuffer(this.buffer);}
}
