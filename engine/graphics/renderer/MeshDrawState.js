import {itemRotation} from './RenderPose.js';
// Pass-local GL state cache: no reordering, object merging, framebuffer or shader changes.
// First use of each state always writes it: the preceding shadow pass owns GL state.
export class MeshDrawState {
 constructor(gl,locations,whiteTexture,sample=null){
  this.gl=gl;this.l=locations;this.white=whiteTexture;this.sample=sample;
  this.uniforms=new Map();this.attributes=new Map();this.textures=new Map();
 }
 record(skipped){if(this.sample){const k=skipped?'relightStateSkipped':'relightStateWrites';this.sample[k]=(this.sample[k]??0)+1;}}
 uniform(method,key,value){
  const a=Array.isArray(value)||ArrayBuffer.isView(value)?Array.from(value):value;
  const old=this.uniforms.get(key),same=this.uniforms.has(key)&&(Array.isArray(a)?Array.isArray(old)&&a.length===old.length&&a.every((v,i)=>Object.is(v,old[i])):Object.is(a,old));
  this.record(same);if(same)return;
  this.uniforms.set(key,a);
  if(method==='uniformMatrix3fv')this.gl[method](this.l[key],false,value);
  else this.gl[method](this.l[key],value);
 }
 texture(unit,texture){
  const same=this.textures.has(unit)&&this.textures.get(unit)===texture;this.record(same);if(same)return;
  const gl=this.gl;gl.activeTexture(gl.TEXTURE0+unit);gl.bindTexture(gl.TEXTURE_2D,texture);gl.activeTexture(gl.TEXTURE0);this.textures.set(unit,texture);
 }
 attribute(key,buffer,color){
  const gl=this.gl,attrib=this.l[key],old=this.attributes.get(key);
  if(buffer){const same=old?.buffer===buffer;this.record(same);if(same)return;
   gl.bindBuffer(gl.ARRAY_BUFFER,buffer);gl.enableVertexAttribArray(attrib);gl.vertexAttribPointer(attrib,key==='uv'?2:3,gl.FLOAT,false,0,0);this.attributes.set(key,{buffer});return;}
  const value=key==='color'?color:0;
  const same=old?.buffer===null&&old.value===value;this.record(same);if(same)return;
  gl.disableVertexAttribArray(attrib);
  if(key==='color')gl.vertexAttrib3f(attrib,(value>>16&255)/255,(value>>8&255)/255,(value&255)/255);
  else gl.vertexAttrib2f(attrib,0,0);
  this.attributes.set(key,{buffer:null,value});
 }
 draw(object,entry,nightEmission){
  const gl=this.gl,surface=object.surface,glow=surface?.glow;
  this.uniform('uniform3fv','offset',object.position);
  this.uniform('uniformMatrix3fv','rotation',itemRotation(object));
  this.uniform('uniform1f','opacity',object.opacity);
  this.uniform('uniform1i','glow',glow?1:0);
  if(glow){this.uniform('uniform3fv','glowTint',glow.tint);this.uniform('uniform1f','glowStrength',glow.strength);}
  this.uniform('uniform1i','useImage',surface?.texture?1:0);
  this.texture(0,surface?.texture||this.white);
  const emission=nightEmission?surface?.emission:null;
  this.uniform('uniform1f','emissionStrength',emission?.strength??0);
  if(emission?.strength>0){this.uniform('uniform1f','emissionFull',emission.full?1:0);this.uniform('uniform3fv','emissionTint',emission.tint);this.texture(1,emission.mask||this.white);}
  for(const key of ['position','normal','color','uv'])this.attribute(key,entry.buffers[key],surface?.color??0xffffff);
  gl.drawArrays(gl.TRIANGLES,0,entry.count);
 }
}
