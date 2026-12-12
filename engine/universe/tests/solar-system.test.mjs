import test from 'node:test';
import assert from 'node:assert/strict';
import {solarSystemAt} from '../celestial/solar-system.js';
const t=Date.UTC(2026,11,24),day=86400000;
const norm=Math.hypot;
test('heliocentric hierarchy and realistic distances',()=>{
 for(let i=0;i<366;i+=3){
  const {sun,earth,moon}=solarSystemAt(t+i*day);
  assert.deepEqual(sun.positionKm,[0,0,0]);
  assert.ok(norm(...earth.positionKm)>147e6-1e5&&norm(...earth.positionKm)<153e6);
  assert.ok(norm(...moon.earthRelativePositionKm)>350000&&norm(...moon.earthRelativePositionKm)<410000);
  moon.positionKm.forEach((v,j)=>assert.ok(Math.abs(v-earth.positionKm[j]-moon.earthRelativePositionKm[j])<1e-7));
  assert.ok(Math.abs(norm(...moon.facingEarth)-1)<1e-12);
 }
});
test('time is continuous across midnight and independent of civil date',()=>{
 const a=solarSystemAt(t-60000),b=solarSystemAt(t),c=solarSystemAt(t+day);
 assert.ok(norm(...a.earth.positionKm.map((v,i)=>v-b.earth.positionKm[i]))<3000);
 assert.ok(norm(...a.moon.earthRelativePositionKm.map((v,i)=>v-b.moon.earthRelativePositionKm[i]))<100);
 assert.ok(norm(...c.earth.positionKm.map((v,i)=>v-b.earth.positionKm[i]))>2e6);
 assert.ok(Math.abs(Math.atan2(Math.sin(c.earth.rotationAngle-b.earth.rotationAngle),Math.cos(c.earth.rotationAngle-b.earth.rotationAngle))-.0172)<.0001);
 assert.throws(()=>solarSystemAt(NaN));
});
test('December solstice Sun is south; December 24 Moon is near full',()=>{
 const {earth,moon}=solarSystemAt(t);
 assert.ok(-earth.positionKm[1]/norm(...earth.positionKm)<-.38);
 const dot=earth.positionKm.reduce((sum,v,i)=>sum+v*moon.earthRelativePositionKm[i],0)/(norm(...earth.positionKm)*norm(...moon.earthRelativePositionKm));
 assert.ok(dot>.98);
});
