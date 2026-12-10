import test from "node:test";
import assert from "node:assert/strict";
import {createRenderer} from "../renderer/RendererFactory.js";
test("runtime lighting is independent, immutable and atomically replaced",async()=>{
 const a=await createRenderer("A",{profile:"mesh"}),b=await createRenderer("B",{profile:"mesh"});
 const input={ambient:{color:"#ffffff",intensity:.5},directional:{color:"#ffeecc",intensity:.7,direction:[0,3,4]}};
 const original=b.getLighting();
 a.setLighting(input);
 input.directional.direction[1]=100;
 assert.deepEqual(a.getLighting().directional.direction,[0,.6,.8]);
 assert.ok(Object.isFrozen(a.getLighting().directional.direction));
 assert.equal(b.getLighting(),original);
 const valid=a.getLighting();
 assert.throws(()=>a.setLighting({...input,directional:{...input.directional,direction:[0,0,0]}}),TypeError);
 assert.equal(a.getLighting(),valid);
 b.setLighting(valid);
 assert.deepEqual(b.getLighting(),valid);
});
