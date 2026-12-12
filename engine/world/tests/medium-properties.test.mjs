import test from 'node:test';
import assert from 'node:assert/strict';
import {mediumPropertiesAt} from '../radiation/medium-properties.js';
const molecule={id:'m',density:{kind:'exponential',scaleHeightM:8000},scattering:{kind:'power',referenceWavelengthM:550e-9,coefficientPerM:1e-5,exponent:4},absorption:{kind:'constant',coefficientPerM:2e-6},phase:{kind:'rayleigh'}};
const m={topHeightM:100000,components:[molecule]};
const at=(h,w)=>mediumPropertiesAt(m,h,w);
test('density falls exponentially and spectral scattering follows inverse fourth power',()=>{
 const a=at(0,550e-9),b=at(8000,550e-9),c=at(0,275e-9);
 assert.ok(Math.abs(b.scatteringPerM/a.scatteringPerM-Math.exp(-1))<1e-12);
 assert.equal(c.scatteringPerM/a.scatteringPerM,16);
 assert.equal(a.extinctionPerM,a.scatteringPerM+a.absorptionPerM);
 assert.equal(at(100000,550e-9).extinctionPerM,0);
});
test('independent components add, triangular density and tabulated absorption',()=>{
 const a={id:'a',density:{kind:'triangular',centerHeightM:25000,halfWidthM:15000},scattering:{kind:'constant',coefficientPerM:0},absorption:{kind:'table',samples:[[400e-9,1e-6],[600e-9,3e-6]]},phase:{kind:'isotropic'}};
 const v=mediumPropertiesAt({topHeightM:100000,components:[molecule,a]},25000,500e-9);
 assert.equal(v.components[1].relativeDensity,1);
 assert.ok(Math.abs(v.components[1].absorptionPerM-2e-6)<1e-15);
 assert.equal(v.extinctionPerM,v.scatteringPerM+v.absorptionPerM);
 assert.throws(()=>mediumPropertiesAt({topHeightM:100000,components:[a]},25000,700e-9));
 assert.throws(()=>at(-1,550e-9));assert.throws(()=>at(0,0));
});
test('empty medium is vacuum',()=>assert.equal(mediumPropertiesAt({topHeightM:1,components:[]},0,550e-9).extinctionPerM,0));
