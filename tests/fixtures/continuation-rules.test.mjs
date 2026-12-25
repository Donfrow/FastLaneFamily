import {hiringRules} from '../../packages/game-core/hiring.ts'
import assert from 'node:assert/strict';
import test from 'node:test';
import {apply,beginWeek,createMatch,projectPlayer,projectPublic} from '../../packages/game-core/index.ts';
import {deliveryProjection,prepareRecurringFood,runDeliveryAction} from '../../packages/game-core/delivery.ts';
import {retailStudyQuote} from '../../packages/game-core/retail.ts';

function game(seed) {
  let state = beginWeek(createMatch({names:['Cedar','Maple'],mode:'simultaneous',seed,startingCash:500000}));
  let serial = 0;
  function player(seat=1) { return projectPlayer(state,seat); }
  function send(action,{seat=1,ok=true}={}) {
    const command = {id:'continuation-'+ ++serial,week:state.week,seat,...action};
    const next = apply(state,command,0);
    assert.equal(next.receipt.ok,ok,next.receipt.message);
    if (ok) assert.deepEqual(apply(next.state,command,0),next);
    else assert.equal(next.state,state);
    state = next.state;
    return next.receipt;
  }
  return {
    get state() { return state; },
    get owner() { return state.seats[0]; },
    player,send,
    at(location) { this.owner.location = location; },
    reload() { state = JSON.parse(JSON.stringify(state)); },
    quote(action,expected) { return send({quoteVersion:player().version,...action},expected); },
    next(prepare) {
      send({type:'endWeek'});
      send({type:'endWeek'},{seat:2});
      prepare?.(state);
      state = beginWeek(JSON.parse(JSON.stringify(state)));
    },
  };
}

test('D006 consecutive caffeine tolerance rises, a dry week lowers it, and only real study advances the sequence',()=>{
  const g = game(3);
  const coffee = () => {
    g.at('tom');
    g.quote({type:'buy',item:'double-trouble'});
  };
  const boosts = () => retailStudyQuote(g.owner.retail,480).coffeeMinutes;
  for (const week of [1,2]) {
    coffee();
    assert.equal(g.state.week,week);
    assert.equal(boosts(),90);
    g.next();
  }
  coffee();
  assert.deepEqual([g.owner.retail.coffeeStreak,g.owner.retail.coffeeTolerance,boosts()],[2,1,85]);
  assert.equal(retailStudyQuote(g.owner.retail,60).coffeeMinutes,30);
  g.at('uni');
  const before = g.player();
  const quote = before.education.courses.find(course=>course.id === 'course-programming');
  assert.equal(quote.minutes,395);
  g.send({type:'studyCourse',course:'course-programming',quoteVersion:before.version-1},{ok:false});
  assert.equal(boosts(),85);
  assert.equal(g.quote({type:'studyCourse',course:'course-programming'}).amount,6000);
  assert.equal(g.player().minutes,before.minutes-395);
  assert.equal(boosts(),55);
  for (const expected of [56,28,0]) {
    coffee();
    assert.equal(boosts(),expected);
  }
  g.next();
  assert.equal(g.player().recap.caffeineMinutesSaved,85);
  coffee();
  assert.deepEqual([g.owner.retail.coffeeStreak,g.owner.retail.coffeeTolerance,boosts()],[3,2,80]);
  g.next();
  assert.equal(boosts(),0);
  g.next();
  g.reload();
  coffee();
  assert.deepEqual([g.owner.retail.coffeeStreak,g.owner.retail.coffeeTolerance,boosts()],[0,1,85]);
  g.at('uni');
  const continued = g.player();
  assert.equal(continued.education.courses.find(course=>course.id === 'course-programming').progress,1);
  assert.equal(g.quote({type:'studyCourse',course:'course-programming'}).amount,0);
  assert.equal(g.player().minutes,continued.minutes-395);
});

test('D007 a recurring meal near-cash skip commits nothing and the retry uses the new market and category tip',()=>{
  let owner = {id:1,cash:200000,minutes:3600,location:'best',home:'gated'};
  const send = (action,week) => {
    const result = runDeliveryAction(owner,action,week);
    assert(result.ok,result.reason);
    return result;
  };
  send({type:'buyPhone',itemId:'fewster-smart'},1);
  owner.location = owner.home;
  send({type:'deliveryTip',category:'meals',percent:30},1);
  const itemId = 'garden-poutine';
  assert.equal(send({type:'scheduleFood',itemId},1).amount,4199);
  const prepaid = owner.cash;
  const [first] = prepareRecurringFood(owner,2,{price:base=>Math.round(base*1.2)});
  assert.equal(first.amount,0);
  assert.equal(first.meal.diet,4);
  assert.equal(owner.cash,prepaid);
  assert.equal(owner.minutes,3540);
  assert.equal(owner.delivery.schedule.dueWeek,3);
  assert.equal(owner.delivery.schedule.payment,undefined);

  send({type:'deliveryTip',category:'meals',percent:20},2);
  const deflation = {price:base=>Math.round(base*.95)};
  const dueQuote = deliveryProjection(owner,3,deflation).food.offers.find(offer=>offer.item.id === itemId).weekly;
  assert.equal(dueQuote.total,3683);
  owner.cash = 3682;
  owner.minutes = 3600;
  const [skip] = prepareRecurringFood(owner,3,{...deflation,random(){assert.fail('No delivery can be drawn');}});
  assert.match(skip.message,/skipped.*retry next week/i);
  assert.equal(skip.meal,undefined);
  assert.deepEqual([owner.cash,owner.minutes,owner.delivery.schedule.dueWeek],[3682,3600,4]);
  assert.deepEqual(prepareRecurringFood(owner,3,deflation),[]);

  owner = JSON.parse(JSON.stringify(owner));
  send({type:'deliveryTip',category:'meals',percent:30},3);
  const inflation = {price:base=>Math.round(base*1.1)};
  owner.cash = 4619;
  const [next] = prepareRecurringFood(owner,4,inflation);
  assert.deepEqual([next.amount,next.meal.diet,owner.cash,owner.minutes,owner.delivery.schedule.dueWeek],[4619,4,0,3540,5]);
  assert.deepEqual(prepareRecurringFood(owner,4,inflation),[]);
});

test('D008 redeeming the same Flip on its final ticket day preserves its expired battery and plan dates',()=>{
  const g = game(3);
  g.at('best');
  g.quote({type:'buyPhone',itemId:'budget-cell-phone'});
  const copy = g.player().delivery.phone;
  assert.deepEqual([copy.paidPrice,copy.dueWeek,copy.batteryDueWeek],[8000,5,4]);
  g.at('pawn');
  assert.equal(g.quote({type:'pawnAppliance',copy:copy.copy}).amount,2000);
  const ticket = g.player().pawn.tickets[0];
  assert.deepEqual([ticket.dueWeek,ticket.payoff],[5,2800]);
  while (g.state.week < ticket.dueWeek) g.next();
  g.reload();
  g.at('pawn');
  const before = g.player();
  assert.equal(before.delivery.phone.itemId,'basic-phone');
  assert.equal(g.quote({type:'redeemPawn',ticket:ticket.id}).amount,2800);
  const restored = g.player();
  assert.equal(restored.cash,before.cash-2800);
  assert.deepEqual(restored.pawn.tickets,[]);
  const phone = restored.delivery.phone;
  assert.deepEqual([phone.copy,phone.paidPrice,phone.dueWeek,phone.batteryDueWeek,phone.active,phone.batteryDead],
    [copy.copy,8000,5,4,false,true]);
  assert.match(phone.blocked,/battery/i);
  g.reload();
  assert.deepEqual(g.player().delivery.phone,phone);
  assert.match(g.quote({type:'redeemPawn',ticket:ticket.id},{ok:false}).message,/no longer redeemable/i);
  assert.equal(g.player().cash,restored.cash);
});

test('D009 a legacy appliance appraises at 70% of its catalog basis across two market states',()=>{
  const g = game(3);
  g.at('wally');
  g.quote({type:'buy',item:'wally-mini-fridge'});
  delete g.owner.inventory.appliances[0].paidPrice;
  g.reload();
  g.at('pawn');
  const original = g.player();
  const old = original.pawn.owned[0];
  assert.deepEqual([old.loan,old.sale,old.payoff],[1663,2328,2328]);
  g.next(state=>{state.town.events.market = {kind:'inflation',severity:'Moderate',percent:18,startWeek:2,endWeek:2,layoffChance:0};});
  g.at('pawn');
  assert.equal(g.owner.inventory.appliances[0].paidPrice,undefined);
  const before = g.player();
  const offered = before.pawn.owned[0];
  assert.deepEqual([offered.id,offered.loan,offered.sale,offered.payoff],[old.id,1862,2527,2607]);
  assert.match(g.send({type:'pawnAppliance',copy:old.id,quoteVersion:original.version},{ok:false}).message,/pawn offer changed/i);
  assert.equal(g.quote({type:'pawnAppliance',copy:old.id}).amount,1862);
  assert.equal(g.player().cash,before.cash+1862);
  assert.deepEqual(g.player().pawn.tickets.map(({loan,payoff,dueWeek})=>[loan,payoff,dueWeek]),[[1862,2607,6]]);
  assert.equal(g.player().ledger.pawnAdvances,1862);
  assert.equal(g.player().food.coldCapacity,2);
});

test('retained remote hiring rules ? D010 accepting a callback retires the private offered notices of exactly the auto-declined co-offers',t => {
  t.mock.method(hiringRules,'remoteEnabled',()=>true)
  const g = game(38);
  g.at('library');
  for (const id of ['slum:grounds','dollar:stock','liquor:shelf','corner:cashier','threads:sales']) {
    const row = g.player().hiring.jobs.find(job=>job.id === id);
    assert.equal(g.quote({type:'fileJobApplication',channel:'computer',job:id,vacancyVersion:row.version,vacancySerial:row.vacancySerial}).amount,500);
  }
  g.next();
  g.next();
  g.at('library');
  const before = g.player();
  assert.deepEqual(before.hiring.offers.map(({job})=>job),['dollar:stock','threads:sales']);
  assert.deepEqual(before.employmentNotices.filter(notice=>notice.kind==='offered').map(({job})=>job),['dollar:stock','threads:sales']);
  assert(before.hiring.pending.length > 0);
  const receipt = g.quote({type:'acceptJobOffer',channel:'computer',job:'dollar:stock'});
  assert(receipt.hired);
  g.reload();
  const after = g.player();
  assert.equal(after.job,'dollar:stock');
  assert.deepEqual(after.hiring.pending,before.hiring.pending);
  assert.deepEqual([after.cash,after.minutes],[before.cash,before.minutes]);
  assert.deepEqual(after.employmentNotices.filter(notice=>['dollar:stock','threads:sales'].includes(notice.job))
    .map(({job,kind,message})=>[job,kind,message]),[
      ['dollar:stock','hired','Accepted Stockroom Clerk.'],
      ['threads:sales','declined','Declined when you accepted another offer.'],
    ]);
  assert.equal(after.hiring.results['threads:sales'].status,'Declined');
  assert.equal(g.player(2).employmentNotices.some(notice=>notice.job==='threads:sales'),false);
  assert.doesNotMatch(JSON.stringify(projectPublic(g.state)),/Declined when|Accepted Stockroom Clerk|employmentNotices/);
});
