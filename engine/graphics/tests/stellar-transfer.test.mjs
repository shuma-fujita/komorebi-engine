import test from 'node:test';
import assert from 'node:assert/strict';
import {RAY_TRANSFER_GLSL,LIGHT_TRANSFER_GLSL,SKY_TRANSFER_GLSL,bindSkyTransfer,transferKeys} from '../renderer/LightTransfer.js';
import {POINT_FRAGMENT,pointUniformNames} from '../renderer/DistantPoints.js';
test('surface and distant light share the same atmospheric ray transfer',()=>{
 assert.ok(LIGHT_TRANSFER_GLSL.includes(RAY_TRANSFER_GLSL));
 assert.ok(SKY_TRANSFER_GLSL.includes(RAY_TRANSFER_GLSL));
 assert.match(SKY_TRANSFER_GLSL,/rayLightTransfer\(uOcclusionOrigin,uOcclusionResidual/);
 assert.match(POINT_FRAGMENT,/skyLightTransfer\(normalize\(vDirection\)\)/);
 for(const k of transferKeys)assert.ok(pointUniformNames.includes(k));
});
test('sky transfer binds shared texture and disabled state',()=>{
 const calls=[],gl={TEXTURE2:2,TEXTURE0:0,TEXTURE_2D:3553,uniform1f:(...x)=>calls.push(x),uniform2fv:(...x)=>calls.push(x),uniform1i:(...x)=>calls.push(x),activeTexture:()=>{},bindTexture:(...x)=>calls.push(x)};
 const u=Object.fromEntries(transferKeys.map(k=>[k,k]));
 bindSkyTransfer(gl,u,{lightTransfer:{width:128,height:64,radiusM:6378137,topHeightM:100000},transferTexture:123});
 assert.ok(calls.some(x=>x[0]==='uLightTransferEnabled'&&x[1]===1));
 assert.ok(calls.some(x=>x[0]===3553&&x[1]===123));
 calls.length=0;bindSkyTransfer(gl,u,null);assert.ok(calls.some(x=>x[0]==='uLightTransferEnabled'&&x[1]===0));
});
