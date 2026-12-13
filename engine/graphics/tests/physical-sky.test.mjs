import test from 'node:test';
import assert from 'node:assert/strict';
import {bakeSkyRadiance,prepareSkyRadiance,sampleSkyRadiance} from '../renderer/PhysicalSky.js';
import {createSpectralIntegrator,xyzToLinearRgb} from '../renderer/SpectralColor.js';
import {createRenderer} from '../renderer/RendererFactory.js';
const integrator=createSpectralIntegrator(),spectrum=()=>2e8;
test('uniform physical sky has constant radiance, independent of direction',()=>{
 const table=bakeSkyRadiance({integrator,spectrumForDirection:()=>spectrum,width:8,height:4});
 const t=prepareSkyRadiance({table,exposure:.2}),expected=xyzToLinearRgb(integrator.integrate(spectrum)).map(v=>Math.max(0,v*.2));
 for(const d of [[1,0,0],[0,1,0],[-1,0,0],[0,-1,0],[0,0,1]])sampleSkyRadiance(t,d).forEach((v,k)=>assert.ok(Math.abs(v-expected[k])<1e-6));
});
test('directional sky is periodic and uses supplied world basis',()=>{
 const basis=[[0,0,1],[0,1,0],[1,0,0]];
 const table=bakeSkyRadiance({integrator,basis,width:16,height:8,spectrumForDirection:d=>()=>1e8*(1+d[2])});
 const t=prepareSkyRadiance({table,exposure:1});
 assert.ok(sampleSkyRadiance(t,[0,0,1])[1]>sampleSkyRadiance(t,[0,0,-1])[1]);
 const a=sampleSkyRadiance(t,[.000001,0,1]),b=sampleSkyRadiance(t,[-.000001,0,1]);assert.ok(Math.abs(a[1]-b[1])<1e-5);
});
test('vacuum is black and both backends accept optional physical sky',async()=>{
 const table=bakeSkyRadiance({integrator,width:4,height:4,spectrumForDirection:()=>()=>0});
 for(const type of ['A','B']){
  const r=await createRenderer(type,{profile:'mesh'});r.setSkyRadiance({table,exposure:1});
  assert.deepEqual(sampleSkyRadiance(r.physicalSky,[0,1,0]),[0,0,0]);
  assert.throws(()=>r.setSkyRadiance({table,exposure:-1}));assert.equal(r.physicalSky.exposure,1);
  r.setSkyRadiance(null);assert.equal(r.physicalSky,null);
 }
});

test('split sky never mixes radiance across a supplied geometric boundary',()=>{
 for(const h of [0,-.003,-.017]){
  const table=bakeSkyRadiance({integrator,width:8,height:32,horizonMu:h,spectrumForDirection:d=>()=>d[1]<h?0:2e8});
  const t=prepareSkyRadiance({table,exposure:1});
  const dir=y=>[Math.sqrt(1-y*y),y,0];
  for(const delta of [1e-7,.001,.02]){
   assert.deepEqual(sampleSkyRadiance(t,dir(h-delta)),[0,0,0]);
   assert.ok(sampleSkyRadiance(t,dir(h+delta))[1]>0);
  }
  assert.ok(sampleSkyRadiance(t,dir(h))[1]>0);
  assert.equal(table.byteLength,8*32*16);
 }
 assert.throws(()=>bakeSkyRadiance({integrator,width:8,height:3,horizonMu:0,spectrumForDirection:()=>spectrum}));
});
