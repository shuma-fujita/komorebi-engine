// Existing input contract is tested in Controller Engine; this checks legacy identity.
import test from 'node:test';
import assert from 'node:assert/strict';
import {InputManager as legacyInputManager} from '../input/InputManager.js';
import {InputManager} from '../../controller/input/InputManager.js';
import {TouchStick as legacyTouchStick} from '../input/TouchStick.js';
import {TouchStick} from '../../controller/input/TouchStick.js';
import {DualStickAdapter as legacyDualStickAdapter} from '../input/DualStickAdapter.js';
import {DualStickAdapter} from '../../controller/input/DualStickAdapter.js';
test('legacy input exports preserve canonical class identity',()=>{
 assert.equal(legacyInputManager,InputManager);
 assert.equal(legacyTouchStick,TouchStick);
 assert.equal(legacyDualStickAdapter,DualStickAdapter);
});
