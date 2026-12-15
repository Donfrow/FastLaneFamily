import assert from 'node:assert/strict';
import { test } from 'node:test';
import { apply,beginWeek,createMatch,projectPlayer,projectPublic } from '../../packages/game-core/index.ts';
import { coffeeStudyProjection,initialRetail,settleRetailWeek } from '../../packages/game-core/retail.ts';

test('Buying a coffee refreshes only the buyer’s private caffeine quote',() => {
  const initial = beginWeek(createMatch({names:['Cedar','Maple'],mode:'simultaneous'}));
  initial.seats[0].location = 'pizza';
  const peer = projectPlayer(initial,2);
  const before = projectPlayer(initial,1);
  assert.deepEqual(before.retail.caffeine,{cups:0,nextCupMinutes:90,refreshedMinutes:0});
  const {state,receipt} = apply(initial,{type:'buy',id:'hello-there-coffee',seat:1,week:initial.week,
    item:'high-ground-hello-there',quoteVersion:before.version},0);
  assert(receipt.ok,receipt.message);
  assert.deepEqual(projectPlayer(state,1).retail.caffeine,{cups:1,nextCupMinutes:60,refreshedMinutes:90});
  assert.deepEqual(projectPlayer(state,2),peer);
  assert.doesNotMatch(JSON.stringify(projectPublic(state)),/caffeine|nextCupMinutes|refreshedMinutes/);
});

test('A next-cup quote includes first-cup tolerance and recovers after a week without coffee',() => {
  const state = initialRetail();
  state.coffeeStreak = 2;
  state.coffeeTolerance = 1;
  const before = structuredClone(state);
  assert.deepEqual(coffeeStudyProjection(state),{cups:0,nextCupMinutes:80,refreshedMinutes:0});
  assert.deepEqual(state,before);
  settleRetailWeek(state,1);
  assert.deepEqual(coffeeStudyProjection(state),{cups:0,nextCupMinutes:90,refreshedMinutes:0});
});
