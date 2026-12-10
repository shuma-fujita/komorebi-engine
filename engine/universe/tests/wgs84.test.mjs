import test from 'node:test';
import assert from 'node:assert/strict';
import {WGS84} from '../coordinates/earth-wgs84.js';
test('WGS84 Earth shape constants',()=>{assert.equal(WGS84.semiMajorAxis,6378137);assert.equal(WGS84.flattening,1/298.257223563);assert.ok(Math.abs(WGS84.semiMinorAxis-6356752.314245179)<1e-6);assert.equal(WGS84.eccentricitySquared,WGS84.flattening*(2-WGS84.flattening));});
