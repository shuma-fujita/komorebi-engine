import test from "node:test";
import assert from "node:assert/strict";
import { createMeshGeometry, createMeshRenderSnapshot } from "../renderer/MeshRenderSnapshot.js";
import { createRenderer } from "../renderer/RendererFactory.js";
import { assertRenderer } from "../renderer/RendererContract.js";

function triangle(id="triangle") {
  return createMeshGeometry({
    id, positions:[0,0,0,1,0,0,0,1,0],
    normals:[0,0,1,0,0,1,0,0,1],
    colors:[1,0,0,0,1,0,0,0,1]
  });
}

test("mesh-profile renderer A/B independently implement shared public contract",async()=>{
  for(const backend of ["A","B"]){
    const renderer=await createRenderer(backend,{profile:"mesh"});
    assert.equal(assertRenderer(renderer),renderer);
    assert.equal(renderer.lastFrameId,-1);
  }
});

test("frozen geometry remains detached from source arrays",()=>{
  const colors=[1,0,0,0,1,0,0,0,1];
  const mesh=createMeshGeometry({
    id:"test",positions:[0,0,0,1,0,0,0,1,0],
    normals:[0,0,1,0,0,1,0,0,1],colors
  });
  colors[0]=.25;
  assert.equal(mesh.colors[0],1);
  assert.ok(Object.isFrozen(mesh.positions));
  assert.ok(Object.isFrozen(mesh));
  assert.throws(()=>{mesh.positions[0]=2},TypeError);
});

test("A/B receive one immutable snapshot containing same geometry identity",()=>{
  const geo=triangle();
  const snapshot=createMeshRenderSnapshot({
    frameId:23,camera:{eye:[0,5,12],target:[0,2,0]},
    objects:[
      {id:"hamster",geometry:geo,position:[0,0,0],opacity:1},
      {id:"wall",geometry:geo,position:[2,0,1],opacity:.35}
    ]
  });
  assert.equal(snapshot.frameId,23);
  assert.strictEqual(snapshot.objects[0].geometry,geo);
  assert.strictEqual(snapshot.objects[1].geometry,geo);
  assert.equal(snapshot.objects[1].opacity,.35);
  assert.ok(Object.isFrozen(snapshot.objects));
  assert.throws(()=>{snapshot.objects[0].position[0]=3},TypeError);
});

test("invalid mesh attribute lengths, alpha and duplicate IDs are rejected",()=>{
  assert.throws(()=>createMeshGeometry({id:"x",positions:[0,0,0],normals:[0,0,1],colors:[1,0,0]}),TypeError);
  const geo=triangle();
  const base={frameId:1,camera:{eye:[0,5,12],target:[0,0,0]}};
  const item={id:"part",geometry:geo,position:[0,0,0]};
  assert.throws(()=>createMeshRenderSnapshot({...base,objects:[item,item]}),/Duplicate/);
  assert.throws(()=>createMeshRenderSnapshot({...base,objects:[{...item,opacity:1.3}]}),/opacity/i);
});

test("mesh geometry can opt into front-only rendering without changing legacy default",()=>{
 const legacy=triangle(),front=createMeshGeometry({...legacy,id:'front',side:'front'});
 assert.equal(legacy.side,undefined);assert.equal(front.side,'front');
 assert.throws(()=>createMeshGeometry({...legacy,side:'invalid'}),/side/);
 const snapshot=createMeshRenderSnapshot({frameId:1,camera:{eye:[0,0,2],target:[0,0,0]},objects:[{id:'front',geometry:front,position:[0,0,0]}]});
 assert.equal(snapshot.objects[0].geometry.side,'front');
});

import {frameObjects,frameShadowObjects,createSurface,surfaceItem} from "../renderer/SurfaceGeometry.js";
test("back opacity uses the same geometry, only behind the face, without changing the front item",()=>{
 const geometry=createMeshGeometry({id:'ground',positions:[0,0,0,0,0,1,1,0,0],normals:[0,1,0,0,1,0,0,1,0],colors:[1,1,1,1,1,1,1,1,1],side:'front',backOpacity:.2});
 const item={id:'ground',geometry,position:[0,0,0]};
 const frame=y=>createMeshRenderSnapshot({frameId:0,camera:{eye:[0,y,0],target:[1,0,0]},objects:[item]});
 assert.equal(frameObjects(frame(1),[]).length,1);
 const back=frameObjects(frame(-1),[]);assert.equal(back.length,2);assert.equal(back[0].opacity,1);assert.equal(back[1].opacity,.2);assert.equal(back[1].drawSide,'back');assert.strictEqual(back[1].geometry,geometry);assert.equal(frameObjects(frame(-2),[])[1].id,back[1].id);
 assert.equal(frameObjects(createMeshRenderSnapshot({frameId:0,camera:{eye:[0,-1,0],target:[1,0,0]},objects:[{...item,geometry:createMeshGeometry({...geometry,id:'ordinary',side:'double',backOpacity:0})}]}),[]).length,1);
 assert.throws(()=>createMeshGeometry({...geometry,side:'double'}),/backOpacity/);
});


test("independent per-light mesh candidates preserve draw list, facade candidates and immutable poses",()=>{
 const geometry=triangle(),visible={id:'visible',geometry,position:[0,0,0]},hidden={id:'hidden',geometry,position:[3,2,1],yaw:.5};
 const base={frameId:1,camera:{eye:[0,5,12],target:[0,0,0]},objects:[visible]};
 const facade=surfaceItem(createSurface([0,0,0,0,2,0,1,2,0],null),0xffffff);
 const legacy=createMeshRenderSnapshot(base),draw=frameObjects(legacy,[facade]);
 assert.strictEqual(frameShadowObjects(legacy,[facade],draw)[0],draw);
 const snapshot=createMeshRenderSnapshot({...base,shadowObjects:[[hidden],[]]});
 hidden.position[0]=99;
 assert.deepEqual(snapshot.shadowObjects[0][0].position,[3,2,1]);
 assert.strictEqual(snapshot.shadowObjects[0][0].geometry,geometry);
 assert.ok(Object.isFrozen(snapshot.shadowObjects)&&Object.isFrozen(snapshot.shadowObjects[0]));
 const actual=frameObjects(snapshot,[facade]),casters=frameShadowObjects(snapshot,[facade],actual);
 assert.deepEqual(actual.map(x=>x.id),['visible',facade.id]);
 assert.deepEqual(casters[0].map(x=>x.id),['hidden',facade.id]);
 assert.deepEqual(casters[1],[facade]);
 assert.throws(()=>createMeshRenderSnapshot({...base,shadowObjects:[[]]}),/two mesh lists/);
 assert.throws(()=>createMeshRenderSnapshot({...base,shadowObjects:[[hidden,hidden],[]]}),/Duplicate/);
});
