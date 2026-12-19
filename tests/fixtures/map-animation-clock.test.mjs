import assert from 'node:assert/strict';
import test from 'node:test';
import {mapAnimationClock} from '../../apps/web/map-animation-clock.ts';

test('the map clock keeps moving through delayed and early server samples',()=>{
  let local = 0;
  const clock = mapAnimationClock(()=>local);
  clock.sync(1000);
  assert.equal(clock.now(),1000);

  local = 100;
  assert.equal(clock.now(),1100);
  clock.sync(900);
  assert.equal(clock.now(),1100,'A late sample cannot rewind the current frame');
  local = 200;
  assert.equal(clock.now(),1188,'A late sample slows correction without jumping backwards');

  clock.sync(1400);
  assert.equal(clock.now(),1188,'An early sample cannot skip ahead on the current frame');
  local = 300;
  assert.equal(clock.now(),1300);
  local = 2300;
  assert.equal(clock.now(),3500,'The visual clock converges on the server time');
});
