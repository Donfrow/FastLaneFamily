import assert from 'node:assert/strict';
import test from 'node:test';
import {apply,beginWeek,createMatch,nearestFastFood,projectPlayer,projectPublic,quoteTravel,roads} from '../../packages/game-core/index.ts';
import {newBankAccount} from '../../packages/game-core/banking.ts';

test('nearest fast food follows the current road position and unavailable destinations', () => {
  const match = beginWeek(createMatch({names:['Driver'],mode:'simultaneous',seed:42}));
  const [seat] = match.seats;
  assert.equal(nearestFastFood(seat,match.town,0),'poutine');
  const quote = quoteTravel(match,1,'wally','rideshare');
  const started = apply(match,{type:'travel',id:'moving-driver',seat:1,week:1,quoteVersion:quote.version,
    destination:quote.destination,mode:quote.mode},100);
  assert(started.receipt.ok);
  const driver = started.state.seats[0];
  const trip = driver.trip;
  assert.equal(nearestFastFood(driver,match.town,trip.startedAt),'poutine');
  assert.equal(nearestFastFood(driver,match.town,trip.endsAt),'tom');
  assert.equal(nearestFastFood({location:'wally'},match.town,0,['tom']),'poutine');
  const closed = roads.filter(road=>road.a === 'slum' || road.b === 'slum').map(road=>road.id);
  assert.equal(nearestFastFood(seat,{...match.town,closed},0),undefined);
});

test('victory score details reconcile private cash, possessions, shares and debts without public labels', () => {
  const state = beginWeek(createMatch({names:['Cedar','Maple'],mode:'simultaneous',seed:42}));
  const [cedar] = state.seats;
  cedar.cash = 100000;
  cedar.health = 77;
  cedar.home = 'gated';
  cedar.housing.arrears = 4000;
  cedar.bank = {...newBankAccount(),savings:10000,holdings:{LEAK:{shares:2,basis:11000}},
    loan:{principal:10000,balance:10000,rate:8,nextDueWeek:5,dueAmount:0,billWeek:0,lastSettledWeek:0}};
  const owner = projectPlayer(state,1);
  const {details,current} = owner.scores;
  assert.equal(details.netWorth,owner.cash+owner.bank.savings+owner.bank.stockValue+details.belongings-owner.bank.loan.balance-details.rentDebt);
  assert.equal(details.rentDebt,4000);
  assert.equal(details.housingAdjustment,10);
  assert.equal(details.healthPenalty,11);
  assert.equal(current.money,Math.floor(details.netWorth/2500));
  assert.equal(current.comfort,24);
  assert.equal(projectPlayer(state,2).scores.details.netWorth,200750);
  assert.doesNotMatch(JSON.stringify(projectPublic(state)),/netWorth|housingAdjustment|rentDebt|healthPenalty|fastFoodClosures/);
});
