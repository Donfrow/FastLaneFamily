import assert from 'node:assert/strict';
import test from 'node:test';
import {apply,beginWeek,createMatch,projectPlayer,projectPublic,quoteTravel} from '../../packages/game-core/index.ts';
import {initialDeliveryWallet} from '../../packages/game-core/delivery.ts';
import {productById,storeAppliance} from '../../packages/game-core/inventory.ts';
import {equipTransportPurchase} from '../../packages/game-core/travel-modes.ts';
import {weekendOutcome,weekendPossessions,weekendRandom} from '../../packages/game-core/weekend.ts';
import weekendData from '../../packages/game-core/weekend-data.json' with {type:'json'};
import possessionStories from '../../packages/game-core/weekend-possession-data.json' with {type:'json'};

test('weekend spending respects the $20 reserve, cent rounding, and $500 capped basis', () => {
  function outcome(cash,draws) {
    let index = 0;
    return weekendOutcome(cash,()=>draws[index++]);
  }
  for (const cash of [0,1999,2000]) {
    const free = outcome(cash,[0,0.9999,0]);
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

test('the third draw can reach all 33 weekend stories without changing spending', () => {
  const {paidTiers,freeStories} = weekendData;
  assert.deepEqual(paidTiers.map(tier=>tier.stories.length),[9,9,9]);
  assert.equal(freeStories.length,6);
  const seen = new Set();
  function verifyPool(stories,cash,tierDraw,expectedCharge,expectedRemaining) {
    for (const [index,[title,detail,scene]] of stories.entries()) {
      const draws = [tierDraw,0.5,(index+0.5)/stories.length];
      let draw = 0;
      const result = weekendOutcome(cash,()=>draws[draw++]);
      assert.deepEqual(result,{title,detail,scene,charge:expectedCharge,remainingBudget:expectedRemaining});
      assert.equal(draw,3);
      seen.add(result.title);
    }
  }
  verifyPool(paidTiers[0].stories,50000,0.1,2500,7500);
  verifyPool(paidTiers[1].stories,50000,0.4,5000,5000);
  verifyPool(paidTiers[2].stories,50000,0.9,7500,2500);
  verifyPool(freeStories,2000,0.9,0,0);
  assert.equal(seen.size,33);
});

test('a paid weekend gets one 25 percent check across eligible possession stories', () => {
  const categories = Object.keys(possessionStories);
  const ordinary = weekendOutcome(50000,()=>0.5);
  const select = (cash,categories,storyDraw) => {
    const draws = [0.5,0.5,0.5,storyDraw];
    let index = 0;
    const result = weekendOutcome(cash,()=>draws[index++],categories);
    return {result,drawsUsed:index};
  };
  assert.deepEqual(select(50000,[],0),{result:ordinary,drawsUsed:3});
  assert.equal(select(2000,categories,0).drawsUsed,3);
  assert.deepEqual(select(2000,categories,0).result,weekendOutcome(2000,()=>0.5));
  assert.deepEqual(select(50000,categories,0.25),{result:ordinary,drawsUsed:4});
  assert.deepEqual(select(50000,['laptop'],0.25),{result:ordinary,drawsUsed:4});
  assert.equal(select(50000,['laptop'],0.24999).result.title,possessionStories.laptop[1][0]);
  const eligible = Object.values(possessionStories).flat();
  assert.equal(new Set(eligible.map(([title])=>title)).size,10);
  for (const [index,[title,detail,scene]] of eligible.entries()) {
    assert.deepEqual(select(50000,categories,(index+0.5)/eligible.length/4),{
      result:{...ordinary,title,detail,scene},drawsUsed:4,
    });
  }
});

test('weekend eligibility uses real working possessions and counts duplicate copies once', () => {
  const [seat] = createMatch({mode:'local',names:['Owner'],transportProfile:'wheels'}).seats;
  const laptop = productById('best-laptop');
  const tv = productById('best-tv');
  storeAppliance(seat,productById('best-desktop'));
  storeAppliance(seat,laptop,{condition:'damaged'});
  storeAppliance(seat,tv,{condition:'broken'});
  seat.delivery = initialDeliveryWallet();
  seat.delivery.sparePhones = [{...seat.delivery.phone,itemId:'fewster-smart',active:true}];
  assert.deepEqual(weekendPossessions(seat,2),[]);

  storeAppliance(seat,laptop);
  storeAppliance(seat,laptop);
  storeAppliance(seat,tv);
  seat.delivery.phone = {...seat.delivery.phone,itemId:'fewster-smart',active:true};
  equipTransportPurchase(seat,productById('bike'));
  equipTransportPurchase(seat,productById('e-scooter'));
  assert.deepEqual(new Set(weekendPossessions(seat,2)),new Set(Object.keys(possessionStories)));
  assert.equal(weekendPossessions(seat,2).length,5);

  seat.home = seat.location = 'west-park';
  assert.deepEqual(new Set(weekendPossessions(seat,2)),new Set(['laptop','smartphone','bike']));
  seat.home = seat.location = 'slum';
  seat.delivery.phone.cracked = true;
  seat.transport.bike.remaining = 0;
  seat.transport.scooter.broken = true;
  assert.deepEqual(new Set(weekendPossessions(seat,2)),new Set(['laptop','tv']));
});

test('weekend mishaps stay private and an arriving laptop cannot change the prior weekend', () => {
  const waiting = createMatch({mode:'simultaneous',names:['Owner','Delivery customer'],seed:51,home:'gated'});
  waiting.week = 2;
  const [owner,customer] = waiting.seats;
  storeAppliance(owner,productById('best-laptop'));
  customer.delivery = initialDeliveryWallet();
  customer.delivery.packages.push({
    id:1,itemId:'best-laptop',dueWeek:2,home:'gated',channel:'computer',total:65000,paidPrice:65000,
  });
  const active = beginWeek(waiting);
  const ownerView = projectPlayer(active,1);
  const customerView = projectPlayer(active,2);
  const [title,detail] = possessionStories.laptop[0];
  const expectedOrdinary = weekendOutcome(customer.cash,weekendRandom(51,2,2));
  assert.equal(ownerView.weekend.title,title);
  assert.equal(ownerView.weekend.detail,detail);
  assert.equal(ownerView.ledger.weekendSpending,owner.cash-ownerView.cash);
  assert.equal(ownerView.weekend.charge,weekendOutcome(owner.cash,weekendRandom(51,2,1)).charge);
  assert.deepEqual(customerView.weekend,expectedOrdinary);
  assert(customerView.food.appliances.some(({item})=>item.id === 'best-laptop'));
  assert(!JSON.stringify(projectPublic(active)).includes(title));
  const restored = JSON.parse(JSON.stringify(active));
  assert.equal(beginWeek(restored),restored);
  assert.equal(projectPlayer(restored,1).weekend.title,title);
  assert.equal(projectPlayer(restored,1).cash,ownerView.cash);
});

test('the exact road budget keeps the destination open and the short budget settles en route', () => {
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
    assert(arrived.receipt.exhausted);
    assert.deepEqual(apply(arrived.state,command,trip.endsAt),arrived);
    const exact = minutes === 270;
    assert.equal(Boolean(arrived.receipt.settled),!exact);
    assert.equal(arrived.state.seats[0].minutes,0);
    assert.equal(arrived.state.seats[0].phase,exact ? 'playing' : 'finished');
    if (exact) assert.equal(arrived.receipt.arrived,'poutine');
    const settled = exact ? apply(arrived.state,{type:'closeVenue',id:'exit-last-venue',seat:1,week:1},trip.endsAt) : arrived;
    assert.equal(settled.receipt.settled,true);
    const {recap} = settled.state.seats[0];
    assert.equal(recap.endedEnRouteTo,exact ? undefined : 'poutine');
    assert.equal(recap.endedAt === 'poutine',exact);
    assert.equal(recap.fares,quote.fare);
    assert.equal(settled.state.seats[1].phase,'playing');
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
