import test from "node:test";
import assert from "node:assert/strict";
import { MeshRendererA } from "../renderer/MeshRendererA.js";
import { MeshRendererB } from "../renderer/MeshRendererB.js";

test("A releases only the requested descriptor once and can prepare it again",()=>{
  const r=new MeshRendererA(), deleted=[], created=[];
  const d={positions:[0,0,0],normals:[0,1,0],colors:[1,1,1],vertexCount:1}, other={...d};
  assert.equal(r.releaseGeometry(d),false);
  r.gl={createBuffer(){const b={};created.push(b);return b;},bindBuffer(){},bufferData(){},deleteBuffer(b){deleted.push(b);}};
  const first=r.prepare(d), second=r.prepare(other);
  assert.equal(r.releaseGeometry(d),true);
  assert.deepEqual(deleted,Object.values(first.buffers));
  assert.equal(r.releaseGeometry(d),false);
  assert.equal(r.buffers.get(other),second);
  assert.notEqual(r.prepare(d),first);
  assert.equal(created.length,9);
});

test("B protects all scene users, releases only the retired descriptor once and recreates it",()=>{
  const r=new MeshRendererB(), d={positions:[0,0,0],normals:[0,1,0],colors:[1,1,1]}, other={...d};
  let disposed=0;
  r.THREE={BufferGeometry:class{setAttribute(){} computeBoundingSphere(){} dispose(){disposed++;}},Float32BufferAttribute:class{constructor(array,itemSize){this.array=new Float32Array(array);this.itemSize=itemSize;}}};
  const first=r.geometryFor(d), second=r.geometryFor(other);
  r.meshes.set("one",{geometry:first,userData:{geometryDescriptor:d}});
  r.meshes.set("two",{geometry:first,userData:{geometryDescriptor:d}});
  assert.equal(r.releaseGeometry(d),false);
  r.meshes.delete("one");
  assert.equal(r.releaseGeometry(d),false);
  r.meshes.delete("two");
  assert.equal(r.releaseGeometry(d),true);
  assert.equal(r.releaseGeometry(d),false);
  assert.equal(disposed,1);
  assert.equal(r.geometries.get(other),second);
  assert.notEqual(r.geometryFor(d),first);
});
