import assert from 'node:assert/strict';
import test from 'node:test';
import {apply,beginWeek,createMatch,projectPlayer,projectPublic,quoteTravel} from '../../packages/game-core/index.ts';
import {weekendOutcome} from '../../packages/game-core/weekend.ts';

test('weekend spending respects the $20 reserve, cent rounding, and $500 capped basis', () => {
  function outcome(cash,draws) {
    let index = 0;
    return weekendOutcome(cash,()=>draws[index++]);
  }
  for (const cash of [0,1999,2000]) {
    const free = outcome(cash,[0,0.9999]);
    assert.equal(free.charge,0);
    assert.equal(free.remainingBudget,0);
  }
  assert.equal(outcome(2099,[0.9999,0.9999,0]).charge,99);
  assert.equal(outcome(10003,[0,0,0]).charge,400);
  assert.equal(outcome(10003,[0,0.9999,0]).charge,600);
  const capped = outcome(50000,[0.9999,0.9999,0]);
  const above = outcome(100000,[0.9999,0.9999,0]);
  assert.equal(capped.charge,8000);
  assert.equal(above.charge,capped.charge);
  assert.equal(above.remainingBudget,capped.remainingBudget+10000);
});

test('the exact road budget reaches its stop and the short budget settles en route', () => {
  for (const minutes of [270,269]) {
    let game = beginWeek(createMatch({mode:'simultaneous',names:['Driver','Waiting'],seed:42}));
    game.seats[0].minutes = minutes;
    const quote = quoteTravel(game,1,'poutine','walk');
    assert.equal(quote.arrives,minutes === 270);
    const ticket = apply(game,{type:'travel',id:'last-trip',seat:1,week:1,quoteVersion:quote.version,
      destination:quote.destination,mode:quote.mode},100);
    assert(ticket.receipt.ok);
    game = ticket.state;
    const trip = game.seats[0].trip;
    const command = {type:'finishTravel',id:'land-last-trip',seat:1,week:1,tripId:trip.id};
    const arrived = apply(game,command,trip.endsAt);
    assert(arrived.receipt.settled);
    assert(arrived.receipt.exhausted);
    const seat = arrived.state.seats[0];
    assert.equal(seat.minutes,0);
    assert.equal(seat.recap.endedEnRouteTo,minutes === 270 ? undefined : 'poutine');
    assert.equal(seat.recap.endedAt === 'poutine',minutes === 270);
    assert.equal(seat.recap.fares,quote.fare);
    assert.deepEqual(apply(arrived.state,command,trip.endsAt),arrived);
    assert.equal(arrived.state.seats[1].phase,'playing');
  }
});

test('a paid doctor visit is private evidence for the next week rather than a second treatment', () => {
  let game = beginWeek(createMatch({mode:'simultaneous',names:['Patient','Neighbour'],seed:42}));
  const patient = game.seats[0];
  patient.location = 'hospital';
  patient.health = 75;
  patient.lastingDamage = 25;
  const command = {type:'medicalVisit',id:'treatment',seat:1,week:1,treatment:'doctor',quoteVersion:patient.version};
  const treated = apply(game,command,100);
  assert.equal(treated.receipt.amount,4000);
  assert.deepEqual(apply(treated.state,command,100),treated);
  game = treated.state;
  for (const seat of [1,2]) {
    const result = apply(game,{type:'endWeek',id:'treatment-week-'+seat,seat,week:1},100);
    assert(result.receipt.settled);
    game = result.state;
  }
  game = beginWeek(JSON.parse(JSON.stringify(game)));
  assert.deepEqual(projectPlayer(game,1).recap.doctorTreatment,{paid:4000,restored:25,clearedDamage:25});
  assert.equal(projectPlayer(game,1).ledger.purchases,0);
  assert.equal(projectPlayer(game,2).recap.doctorTreatment,undefined);
  assert.doesNotMatch(JSON.stringify(projectPublic(game)),/doctorTreatment|clearedDamage/);
});
