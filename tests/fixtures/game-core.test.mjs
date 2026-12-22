import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import test from 'node:test';
import {runInNewContext} from 'node:vm';
import { apply, beginWeek, createMatch, locations, portraitForSeat, portraits, projectLocalResults, projectPlayer, projectPublic, quoteTravel, removeSeat, travelQuote } from '../../packages/game-core/index.ts';
import { milestone } from './local-playable.mjs';
import { loseParkBelongings, selectBreakdown } from '../../packages/game-core/inventory.ts';
import { jobs, officeDecision, officeOffer, weightedHours } from '../../packages/game-core/career.ts';
import { tripProgress, tripRevision } from '../../packages/game-core/travel-redirect.ts';
import { weekendOutcome } from '../../packages/game-core/weekend.ts';
import { prepareEventWeek, withWorkplaceProtest } from '../../packages/game-core/events.ts';

test('Grid matches, projections and redirects use the same cross streets while legacy routes stay intact', () => {
  function play(grid) {
    const game = beginWeek(createMatch({names:['Cedar'],mode:'simultaneous',grid}));
    game.seats[0].location = 'threads';
    return game;
  }
  const original = play();
  assert.deepEqual(quoteTravel(original,1,'news','walk').nodes,['threads','cinema','bank','news']);
  const game = play(true);
  const town = projectPublic(game).town;
  const quote = quoteTravel(game,1,'news','walk');
  assert.deepEqual(quote.nodes,['threads','news']);
  assert.deepEqual(travelQuote(projectPlayer(game,1),town,'news','walk').nodes,quote.nodes);
  const detour = travelQuote(projectPlayer(game,1),{...town,closed:['news:threads']},'news','walk');
  assert(detour.ticks>quote.ticks);
  assert(detour.nodes.includes('main-mw'));
  const departure = apply(game,{id:'go',seat:1,week:1,type:'travel',destination:'news',mode:'walk',quoteVersion:quote.version},0);
  assert(departure.receipt.ok,departure.receipt.message);
  const saved = JSON.parse(JSON.stringify(departure.state));
  const redirect = apply(saved,{id:'turn',seat:1,week:1,type:'reviewRedirect',tripId:'go',routeRevision:0,destination:'cinema'},1);
  assert(redirect.receipt.ok,redirect.receipt.message);
  assert.deepEqual(redirect.state.seats[0].trip.hold.quote.nodes.slice(-3),['main-mw','main-sw','cinema']);
  const next = apply(game,{id:'end',seat:1,week:1,type:'endWeek'},0).state;
  assert.equal(next.week,2);
  assert.equal(projectPublic(next).town.grid,true);
  assert.deepEqual(quoteTravel(original,1,'news','walk').nodes,['threads','cinema','bank','news']);
});

test('Grid pickets block warehouse access and workplace protests affect the new street', () => {
  const picket = beginWeek(createMatch({names:['Cedar'],mode:'simultaneous',grid:true,initialScene:'picket'}));
  assert.equal(quoteTravel(picket,1,'warehouse','walk'),null);
  const game = beginWeek(createMatch({names:['Cedar'],mode:'simultaneous',grid:true}));
  const events = withWorkplaceProtest({...game.town.events,week:2},'news','CBC protest',undefined,true);
  game.town.events = events;
  game.town.closed = events.closed;
  assert.deepEqual(projectPublic(game).town.closed,['news:threads']);
  assert.equal(quoteTravel(game,1,'news','walk'),null);
});

test('Fresh simultaneous rooms roll normal road events and scripted opening protests become news', () => {
  function play(openingProfile, seed, initialScene) {
    return createMatch({names:['Cedar','Maple'],mode:'simultaneous',openingProfile,seed,initialScene});
  }
  function advance(state) {
    state = beginWeek(state);
    for (const seat of [1,2]) {
      const result = apply(state,{id:`end-${state.week}-${seat}`,type:'endWeek',week:state.week,seat},0);
      assert(result.receipt.settled);
      state = result.state;
    }
    return state;
  }
  const freshWeekTwo = projectPublic(advance(play('fresh',42)));
  assert.deepEqual(freshWeekTwo.town.closed,[]);
  assert.equal(freshWeekTwo.town.news,null);
  for (const view of [projectPublic(advance(play('guided',42))),projectPublic(advance(play('fresh',5))),
    projectPublic(play('fresh',42,'protest'))]) {
    assert.equal(view.town.news.title,'Main Street protest');
    assert.deepEqual(view.town.news,view.eventNews);
    assert.equal(view.newsWeek,view.week);
    assert(view.town.closed.length);
  }
  const marketMatch = advance(play('fresh',59));
  const firstIssue = projectPublic(marketMatch);
  const continuingIssue = projectPublic(advance(marketMatch));
  assert(firstIssue.town.news);
  assert.equal(continuingIssue.town.news,null);
  assert.deepEqual(continuingIssue.eventNews,firstIssue.town.news);
  assert.equal(continuingIssue.newsWeek,firstIssue.week);
});

test('Only a finished one-screen match can project every participant’s scores and targets', () => {
  const targets = [{ money:1,comfort:1,education:1,career:1 },{ money:91,comfort:92,education:93,career:94 }];
  let state = createMatch({ names:['Winner','Waiting participant'],mode:'local',targets });
  const commit = type => {
    const result = apply(state,{ type,id:type,week:1,seat:1 },0);
    assert(result.receipt.ok,result.receipt.message);
    state = result.state;
  };
  assert.equal(projectLocalResults(state),null);
  commit('ready');
  assert.equal(projectLocalResults(state),null);
  state.seats[0].education.levels['course-programming'] = 3;
  commit('endWeek');
  assert.equal(state.phase,'continuation');
  assert.equal(projectLocalResults(state),null);
  const choice = apply(state,{type:'chooseContinuation',enabled:false,victory:1,id:'stop',week:1,seat:2},0);
  assert(choice.receipt.ok,choice.receipt.message);
  state = choice.state;
  assert.equal(state.phase,'over');
  assert.deepEqual(state.winners,[1]);
  assert.equal(projectPlayer(state,2),null);
  const results = projectLocalResults(state);
  assert.deepEqual(results.map(({id,name,targets})=>({id,name,targets})),[
    {id:1,name:'Winner',targets:targets[0]},{id:2,name:'Waiting participant',targets:targets[1]},
  ]);
  assert.deepEqual(results[0].current,projectPlayer(state,1).scores.current);
  assert.deepEqual([results[1].current.education,results[1].current.career],[0,10]);
  assert(results.every(row=>Object.keys(row).sort().join() === 'current,id,name,targets'));
  for (const mode of ['turn-based','simultaneous']) {
    const lan = {...state,mode};
    assert.equal(projectLocalResults(lan),null);
    assert.doesNotMatch(JSON.stringify(projectPublic(lan)), /"(?:current|targets|cash|minutes|ledger|scores)"/);
  }
});

test('sequential players choose individually and can win later in the same week', () => {
  for (const mode of ['local','turn-based']) {
    const target = {money:1,comfort:1,education:1,career:1};
    let state = createMatch({names:['First','Stops','Last'],mode,targets:[target,target,target]});
    if (mode === 'turn-based') state = beginWeek(state);
    let serial = 0;
    function send(seat,payload,ok = true) {
      const result = apply(state,{...payload,seat,id:String(++serial),week:1},0);
      assert.equal(result.receipt.ok,ok,result.receipt.message);
      state = result.state;
    }
    if (mode === 'local') send(1,{type:'ready'});
    state.seats[0].education.levels['course-programming'] = 1;
    state.seats[2].education.levels['course-programming'] = 1;
    send(1,{type:'endWeek'});
    assert.deepEqual(state.continuation,[2,3]);
    send(1,{type:'chooseContinuation',enabled:true,victory:1},false);
    send(3,{type:'endWeek'},false);
    send(2,{type:'chooseContinuation',enabled:false,victory:1});
    send(3,{type:'chooseContinuation',enabled:true,victory:1});
    assert.equal(state.active,3);
    assert.deepEqual(state.seats.slice(0,2).map(seat=>seat.phase),['retired','retired']);
    if (mode === 'local') send(3,{type:'ready'});
    send(3,{type:'endWeek'});
    assert.equal(state.phase,'over');
    assert.deepEqual(state.winners,[1,3]);
  }
});

test('Box Factory, Cracker Factory and Hernia’s Lumber enforce their promotion ladders', () => {
  const none = {levels:{}};
  const management = {levels:{'course-leadership':3,'course-project-management':4}};
  const safety = {levels:{'course-safety':3}};
  const decide = (id, history = [], education = none, roll = 0.9) => {
    const job = jobs[id];
    const offer = officeOffer(job,education,history,'standard',0,true,false,480);
    return officeDecision(job,offer,history,()=>roll);
  };
  const shift = (job, hours) => ({job,minutes:hours*60,week:1});
  const promotions = [
    ['box-factory:tape-operator','box-factory:folder',16],
    ['box-factory:inspector','box-factory:tape-operator',24],
    ['box-factory:corrugation','box-factory:inspector',28],
    ['box-factory:plant-manager','box-factory:corrugation',32,management],
    ['cracker-factory:oven','cracker-factory:salter',24],
    ['cracker-factory:chief-snacking','cracker-factory:oven',32,management],
    ['hernias-lumber:forklift-driver','hernias-lumber:yard-hand',20,safety],
    ['hernias-lumber:safety-coordinator','hernias-lumber:yard-hand',24],
    ['hernias-lumber:stacker','hernias-lumber:safety-coordinator',24],
    ['hernias-lumber:stacker','hernias-lumber:forklift-driver',24],
  ];
  for (const [id, prior, hours, education] of promotions) {
    assert.match(decide(id,[shift(prior,hours-1)],education), /Not enough experience/, id);
    if (education) assert.match(decide(id,[shift(prior,hours)]), /Education requirements unmet/, id);
    assert.equal(decide(id,[shift(prior,hours)],education), undefined, id);
  }
  assert.equal(decide('box-factory:folder'), undefined);
  assert.equal(decide('hernias-lumber:yard-hand'), undefined);
  assert.match(decide('cracker-factory:salter'), /Food experience preferred/);
  assert.equal(decide('cracker-factory:salter',[],none,0.39), undefined);
  assert.equal(decide('cracker-factory:salter',[shift('poutine:crew',8)]), undefined);
});

test('committed fare, purchase and settlement receipts replay across handoffs and weeks', () => {
  let state = createMatch({ names: milestone.players, mode: 'local', seed: 42 });
  const completed = [];

  for (const week of [1, 2]) {
    for (const seat of [1, 2]) {
      assert.equal(state.week, week);
      assert.equal(projectPlayer(state, seat), null);
      assert.equal(projectPlayer(state, seat === 1 ? 2 : 1), null);
      assert.doesNotMatch(JSON.stringify(projectPublic(state)), /"cash"|"recap"|"minutes"|"ledger"/);

      function commit(action, now = 0) {
        const command = { ...action, week, seat, id: `${week}-${action.type}` };
        const result = apply(state, command, now);
        assert(result.receipt.ok, result.receipt.message);
        state = result.state;
        assert.deepEqual(apply(state, command, now), { state, receipt: result.receipt });
        completed.push({ command, receipt: result.receipt });
        return result.receipt;
      }

      commit({ type: 'ready' });
      const initial = projectPlayer(state, seat);
      const quote = quoteTravel(state, seat, 'poutine', 'rideshare');
      assert.equal(quote.fare, week === 1 ? milestone.route.fare : 2_200);
      commit({ type: 'travel', destination: quote.destination, mode: quote.mode, quoteVersion: quote.version });

      const trip = projectPlayer(state, seat).trip;
      assert.equal(projectPlayer(state, seat).cash, initial.cash);
      const early = apply(state, { type: 'finishTravel', week, seat, id: 'early', tripId: trip.id }, trip.endsAt - 1);
      assert.equal(early.state, state);
      assert.equal(early.receipt.ok, false);
      assert.equal(commit({ type: 'finishTravel', tripId: trip.id }, trip.endsAt).amount, quote.fare);

      const item = 'garden-poutine';
      const quoteVersion = projectPlayer(state, seat).version;
      assert.equal(commit({ type: 'buy', item, quoteVersion }).amount, milestone.purchase.price);
      const stale = apply(state, { type: 'buy', week, seat, id: `${week}-stale`, item, quoteVersion }, trip.endsAt);
      assert.equal(stale.state, state);
      assert.equal(stale.receipt.ok, false);
      assert.equal(commit({ type: 'work' }).amount, milestone.shift.wage);
      const after = projectPlayer(state, seat);
      assert.equal(after.cash, initial.cash - quote.fare - milestone.purchase.price + milestone.shift.wage);
      assert.equal(after.minutes, initial.minutes - quote.minutes - 60 * milestone.shift.hours);
      assert.equal(after.ledger.meals.length, 1);
      assert.equal(commit({ type: 'endWeek' }).settled, true);
      assert.equal(projectPlayer(state, seat), null);
    }
  }

  assert.equal(state.week, 3);
  for (const { command, receipt } of completed) {
    const retry = apply(state, command, 99_999);
    assert.equal(retry.state, state);
    assert.deepEqual(retry.receipt, receipt);
  }
});

test('portraits survive handoff and expose only the eligible coworker at a venue', () => {
  let state = createMatch({ names: ['Cedar', 'Maple'], mode: 'local', portraits: ['mason', 'cali'] });
  assert.equal(new Set(portraits.map(({ id }) => id)).size, portraits.length);
  assert.deepEqual(projectPublic(state).seats.map(({ portrait }) => portrait), ['mason', 'cali']);
  assert.equal(projectPlayer(state, 1), null);

  function send(command, now = 0) {
    const { state: next, receipt } = apply(state, { week: state.week, ...command }, now);
    assert(receipt.ok, receipt.message);
    state = next;
  }

  function arrive(seat) {
    send({ id: 'ready', type: 'ready', seat });
    const quote = quoteTravel(state, seat, 'poutine', 'walk');
    send({ id: 'trip', type: 'travel', seat, destination: 'poutine', mode: 'walk', quoteVersion: quote.version });
    send({ id: 'arrived', type: 'finishTravel', seat, tripId: 'trip' }, projectPlayer(state, seat).trip.endsAt);
  }

  arrive(1);
  assert.equal(projectPlayer(state, 1).workerPortrait, 'cali');
  send({ id: 'shift', type: 'work', seat: 1 });
  send({ id: 'end', type: 'endWeek', seat: 1 });
  assert.equal(projectPlayer(state, 2), null);
  arrive(2);
  assert.equal(projectPlayer(state, 2).portrait, 'cali');
  assert.equal(projectPlayer(state, 2).workerPortrait, 'mason');
  assert.doesNotMatch(JSON.stringify(projectPublic(state)), /workerPortrait|lastWorkedVenue|minutesWorked/);

  delete state.seats[0].portrait;
  assert.equal(projectPublic(state).seats[0].portrait, portraitForSeat(1));
  assert.equal(projectPlayer(state, 2).workerPortrait, portraitForSeat(1));
});

test('workplace portraits choose among employed coworkers and never show the visitor’s portrait', () => {
  const choices = new Set();
  for (const seed of [1, 2, 3, 4, 5, 6, 7, 8]) {
    const state = beginWeek(createMatch({ names: ['Visitor', 'Cedar', 'Maple', 'Duplicate', 'Former'],
      portraits: ['brent', 'mason', 'cali', 'brent', 'grandma'], mode: 'simultaneous', seed }));
    state.seats[0].location = 'poutine';
    state.seats[4].job = 'dollar:stock';
    const portrait = projectPlayer(state, 1).workerPortrait;
    assert(['mason', 'cali'].includes(portrait));
    assert.equal(projectPlayer(state, 1).workerPortrait, portrait);
    choices.add(portrait);

    const updated = removeSeat(state, 2);
    assert.equal(projectPlayer(updated, 1).workerPortrait, 'cali');
    updated.seats[2].job = 'dollar:stock';
    assert.equal(projectPlayer(updated, 1).workerPortrait, undefined);
  }
  assert.equal(choices.size, 2);
});

test('network turns advance one seat at a time for two weeks', () => {
  let state = createMatch({ names: ['Cedar', 'Maple'], mode: 'turn-based' });
  for (const week of [1, 2]) {
    assert.equal(state.phase, 'briefing');
    state = beginWeek(state);
    assert.equal(state.week, week);

    for (const [seat, idle] of [[1, 2], [2, 1]]) {
      assert.equal(projectPublic(state).active, seat);
      assert.equal(projectPlayer(state, idle), null);
      assert.equal(projectPlayer(state, seat).phase, 'playing');
      const invalid = apply(state, { id: 'idle-' + week, week, seat: idle, type: 'endWeek' }, 0);
      assert.equal(invalid.receipt.ok, false);
      assert.equal(invalid.state, state);

      const command = { id: 'settle-' + week, week, seat, type: 'endWeek' };
      const finished = apply(state, command, 0);
      assert.equal(finished.receipt.settled, true);
      state = finished.state;
      assert.deepEqual(apply(state, command, 1), { state, receipt: finished.receipt });
    }
  }
  assert.equal(state.week, 3);
  state = beginWeek(state);
  state = apply(state, { id: 'settle-3', week: 3, seat: 1, type: 'endWeek' }, 0).state;
  assert.equal(state.active, 2);
  state = removeSeat(state, 2);
  assert.equal(state.week, 4);
  state = beginWeek(state);
  assert.equal(projectPlayer(state, 1).phase, 'playing');
  assert.equal(projectPlayer(state, 2), null);
});

function foodGame({names = ['Cedar'], advancedFood = true, startingCash, home, studyPercent, seed} = {}) {
  let state = createMatch({ names, mode: 'local', advancedFood, startingCash, home, studyPercent, seed });
  let serial = 0;
  const player = () => projectPlayer(state, state.active);
  function send(action, {now = 0, ok = true} = {}) {
    const command = { ...action, seat: state.active, week: state.week, id: 'food-' + ++serial };
    const after = apply(state, command, now);
    assert.equal(after.receipt.ok, ok, after.receipt.message);
    if (!ok) assert.equal(after.state, state);
    state = after.state;
    assert.deepEqual(apply(state, command, now), { state, receipt: after.receipt });
    return after.receipt;
  }
  function travel(destination, mode = player().location === 'west-park' ? 'walk' : 'rideshare') {
    const quote = quoteTravel(state, state.active, destination, mode);
    send({ type: 'travel', destination, mode, quoteVersion: quote.version });
    const trip = player().trip;
    if (trip) send({ type: 'finishTravel', tripId: trip.id }, { now: trip.endsAt });
  }
  function buy(item, options) {
    const {store, ok = true} = options ?? {};
    return send({ type: 'buy', item, quoteVersion: player().version, ...(store ? {store} : {}) }, {ok});
  }
  return {get state() { return state; }, player, send, travel, buy};
}

test('cold overflow spoils newest-first while canned pantry food stays private and capped', () => {
  const game = foodGame({names:['Cedar','Maple']});
  game.send({type:'ready'});
  game.send({type:'setAutoEat',enabled:false});
  game.travel('corner');
  for (let count = 0; count < 4; count++) game.buy('corner-beans');
  const prior = game.player().cash;
  game.buy('corner-beans',{ok:false});
  assert.equal(game.player().cash,prior);
  game.buy('corner-crackers');
  assert.equal(game.player().food.pantryUsed,4);
  assert.equal(game.player().food.coldUsed,1);
  game.send({type:'eatStock',entry:1},{ok:false});
  game.travel('wally');
  assert.equal(game.buy('wally-box-dinner').amount,1600);
  assert.match(game.buy('wally-salad').message,/5\/2.*spoils/);
  game.send({type:'endWeek'});
  game.send({type:'ready'});
  assert.equal(game.player().food.autoEat,true);
  assert.equal(game.player().food.stock.length,0);
  game.send({type:'endWeek'});
  game.send({type:'ready'});
  const {food,minutes,health} = game.player();
  assert.equal(food.coldUsed,2);
  assert.equal(food.pantryUsed,4);
  assert.equal(health,92);
  assert.equal(minutes,54*60);
  assert.deepEqual(food.spoiled,[{name:'Fridge Door Fusilli',quantity:2},{name:'Dinner In a Box',quantity:1}]);
  const dinner = food.stock.find(entry => entry.item.id === 'wally-box-dinner');
  assert.equal(dinner.remaining,1);
  game.send({type:'discardStock',entry:dinner.id});
  assert.equal(game.player().food.coldUsed,1);
  game.send({type:'eatStock',entry:food.stock.find(entry => entry.item.id === 'corner-crackers').id});
  assert.equal(game.player().food.coldUsed,0);
  assert.equal(game.player().ledger.meals.length,1);
  assert.doesNotMatch(JSON.stringify(projectPublic(game.state)),/wally-salad|spoiled|autoEat|stock/);
});

function housingAction(game, type, fields = {}, result) {
  return game.send({type,quoteVersion:game.player().version,...fields},result);
}

function nextHousingWeek(game) {
  game.send({type:'endWeek'});
  game.send({type:'ready'});
}

test('advance rent moves one bill four weeks and a prepaid lease starts at the next boundary', () => {
  const game = foodGame({startingCash:300000});
  game.send({type:'ready'});
  assert.equal(game.player().housing.dueWeek,4);
  assert.equal(housingAction(game,'prepayRent').amount,112000);
  assert.equal(game.player().housing.dueWeek,8);
  assert.equal(game.player().cash,188000);
  game.travel('gated');
  assert.equal(game.player().housing.leaseOffer.total,130000);
  assert.equal(game.player().housing.leaseOffer.moveWeek,4);
  housingAction(game,'prepayRent',{}, {ok:false});
  assert.equal(housingAction(game,'scheduleLease',{home:'gated'}).amount,130000);
  housingAction(game,'scheduleLease',{home:'gated'}, {ok:false});
  assert.equal(game.player().home,'slum');
  nextHousingWeek(game);
  assert.equal(game.player().recap.housing.leasePaid,130000);
  nextHousingWeek(game);
  nextHousingWeek(game);
  assert.equal(game.player().location,'gated');
  assert.equal(game.player().home,'gated');
  assert.equal(game.player().housing.rent,130000);
  assert.equal(game.player().housing.dueWeek,8);
  assert.match(game.player().housing.notices[0].title,/Moved to Gated/);
  const {cash,happiness} = game.player();
  nextHousingWeek(game);
  assert.equal(game.player().cash,cash-game.player().ledger.weekendSpending);
  assert.equal(game.player().happiness,happiness+3);
  assert.equal(game.player().recap.housing.rentPaid,0);
});

test('new leases lock the advertised market rent while existing leases and loans keep their rates', () => {
  const game = foodGame({seed:16,startingCash:500000});
  game.send({type:'ready'});
  game.travel('bank','walk');
  const bank = action => game.send({...action,quoteVersion:game.player().version});
  bank({type:'depositSavings',amount:10000});
  bank({type:'requestLoan',amount:10000});
  assert.equal(game.player().bank.loan.rate,5);
  nextHousingWeek(game);
  assert.equal(game.state.town.marketPercent,-6);
  assert.equal(game.player().bank.savingsRate,0.21);
  assert.equal(game.player().ledger.savingsInterest,21);
  assert.equal(game.player().bank.offer.rate,4);
  assert.equal(game.player().bank.loan.rate,5);
  assert.equal(game.player().housing.rent,112000);
  game.travel('gated','walk');
  assert.equal(game.player().housing.leaseOffer.rent,122200);
  assert.equal(housingAction(game,'scheduleLease',{home:'gated'}).amount,122200);
  while (game.state.week < 4) nextHousingWeek(game);
  assert.equal(game.player().home,'gated');
  assert.equal(game.player().housing.rent,122200);
  assert.equal(game.player().housing.dueWeek,8);
});

test('scavenging uses the venue odds and a doctor clears lasting harm with a private consultation', () => {
  const game = foodGame({seed:51});
  game.send({type:'ready'});
  game.travel('wally','walk');
  const wallet = game.player().cash;
  game.send({type:'garbage'});
  assert.equal(game.player().ledger.meals.length,0);
  assert.equal(game.player().cash,wallet);
  game.travel('dollar','walk');
  assert.match(game.send({type:'garbage'}).message,/recovery is limited to 75%/i);
  assert.equal(game.player().health,75);
  assert.equal(game.player().ledger.meals.length,1);
  game.travel('hospital','walk');
  const before = game.player();
  const result = game.send({type:'medicalVisit',treatment:'doctor',quoteVersion:before.version});
  assert.equal(result.amount,4000);
  assert(result.consultation.details.includes('Lasting damage cleared.'));
  assert.notEqual(result.consultation.dialogue,result.message);
  assert.equal(game.player().health,100);
  assert.equal(game.player().cash,before.cash-4000);
  assert.doesNotMatch(JSON.stringify(projectPublic(game.state)),/consultation|Lasting damage/);
});

test('Classic starts unemployed with original transport and requires a private Week 2 acknowledgment', () => {
  let state = createMatch({names:['Cedar'],mode:'local',seed:42,openingProfile:'classic',initialScene:'bridge',cbcPenalty:'high'});
  const play = (action,week,id)=>apply(state,{...action,seat:1,week,id},0);
  assert.equal(state.cbcPenalty,'high');
  assert(state.town.closed.length > 0);
  state = play({type:'ready'},1,'classic-ready1').state;
  assert.equal(projectPlayer(state,1).job,'unemployed');
  assert.equal(projectPlayer(state,1).transport.mode,'walk');
  assert(quoteTravel(state,1,'dollar','rideshare').blocked);
  state = play({type:'endWeek'},1,'classic-end1').state;
  assert.equal(projectPlayer(state,1),null);
  state = play({type:'ready'},2,'classic-ready2').state;
  assert.equal(projectPlayer(state,1).startPending,true);
  assert.equal(play({type:'endWeek'},2,'classic-early-end').state,state);
  assert.doesNotMatch(JSON.stringify(projectPublic(state)),/startPending/);
  const acknowledgment = {type:'acknowledgeWeek',seat:1,week:2,id:'classic-start2'};
  const accepted = apply(state,acknowledgment,0);
  assert.equal(accepted.receipt.ok,true);
  assert.equal(projectPlayer(accepted.state,1).startPending,undefined);
  assert.deepEqual(apply(accepted.state,acknowledgment,0),accepted);
});

test('the CBC newspaper quote commits one private front page and one purchase', () => {
  const game = foodGame({seed:42});
  game.send({type:'ready'});
  game.travel('corner','walk');
  const {cash} = game.player();
  const receipt = game.buy('cbc-newspaper');
  assert.equal(receipt.amount,200);
  assert.equal(receipt.newspaper.week,1);
  assert(receipt.newspaper.headline);
  assert.equal(game.player().cash,cash-200);
  game.buy('cbc-newspaper',{ok:false});
  assert.doesNotMatch(JSON.stringify(projectPublic(game.state)),/newspaper/);
});

test('weekly recap snapshots the actual meal target, work, venue, health and storage', () => {
  const game = foodGame({names:['Cedar','Maple'],seed:42});
  game.send({type:'ready'});
  game.send({type:'setAutoEat',enabled:false});
  game.travel('poutine','walk');
  game.buy('garden-poutine');
  assert.equal(game.send({type:'work'}).amount,9000);
  game.travel('corner','walk');
  game.buy('corner-beans');
  game.travel('bud','walk');
  game.buy('brent-magic-cookie');
  const before = game.player();
  assert.equal(before.retail.mealsRequired,2);
  game.send({type:'endWeek'});
  assert.equal(projectPlayer(game.state,1),null);
  game.send({type:'ready'});
  assert.equal(game.player().recap,undefined);
  game.send({type:'endWeek'});
  game.send({type:'ready'});
  const {recap,food} = game.player();
  assert.equal(recap.endedAt,'bud');
  assert.equal(recap.endedByTravel,undefined);
  assert.equal(recap.endedEnRouteTo,undefined);
  assert.equal(recap.meals,1);
  assert.equal(recap.mealsRequired,2);
  assert.equal(recap.minutesWorked,480);
  assert.equal(recap.wages,9000);
  assert.equal(recap.healthBeforeSettlement,before.health);
  assert.equal(recap.mealHealthChange,-8);
  assert.ok(recap.health > before.health+recap.mealHealthChange,'Walking recovery is separate from the meal effect');
  assert.equal(game.player().retail.mealsRequired,1);
  assert.equal(recap.foodStorage.pantryUsed,food.pantryUsed);
  assert.ok(recap.foodStorage.pantryUsed > 0);
  game.send({type:'discardStock',entry:food.stock[0].id});
  assert.equal(game.player().food.pantryUsed,0);
  assert.deepEqual(game.player().recap,recap);
  assert.doesNotMatch(JSON.stringify(projectPublic(game.state)),/foodStorage|healthBeforeSettlement|mealHealthChange|endedAt/);
});

test('weekly recap distinguishes running out of hours on the road from arriving', () => {
  const game = foodGame({seed:42});
  game.send({type:'ready'});
  game.state.seats[0].minutes = 15;
  game.travel('hospital','walk');
  assert.equal(game.state.phase,'handoff');
  game.send({type:'ready'});
  assert.equal(game.player().recap.endedEnRouteTo,'hospital');
  assert.equal(game.player().recap.endedByTravel,true);
  assert.notEqual(game.player().recap.endedAt,'hospital');
});

test('running out of time at exact arrival allows purchases until the player leaves', () => {
  const game = foodGame({seed:42});
  game.send({type:'ready'});
  game.state.seats[0].minutes = quoteTravel(game.state,1,'poutine','walk').minutes;
  const quote = quoteTravel(game.state,1,'poutine','walk');
  assert(quote.arrives);
  game.send({type:'travel',destination:'poutine',mode:'walk',quoteVersion:quote.version});
  const trip = game.player().trip;
  const arrival = game.send({type:'finishTravel',tripId:trip.id},{now:trip.endsAt});
  assert.equal(arrival.exhausted,true);
  assert.equal(arrival.arrived,'poutine');
  assert.equal(game.player().settleOnVenueExit,true);
  game.buy('garden-poutine');
  assert.equal(game.player().ledger.meals.length,1);
  assert.equal(game.send({type:'closeVenue'}).settled,true);
  game.send({type:'ready'});
  assert.equal(game.player().recap.endedAt,'poutine');
  assert.equal(game.player().recap.endedByTravel,undefined);
  assert.equal(game.player().recap.endedEnRouteTo,undefined);
  assert.equal(game.player().recap.meals,1);
  assert.doesNotMatch(JSON.stringify(projectPublic(game.state)),/endedByTravel/);
});

test('rent shortfall keeps its original deadline, partial arrears pay first, and prepayment cures the lease', () => {
  const game = foodGame({startingCash:50000});
  game.send({type:'ready'});
  while (game.state.week < 5) nextHousingWeek(game);
  const player = game.player();
  assert.equal(player.recap.housing.rentDue,112000);
  assert.equal(player.recap.housing.rentPaid,35756);
  assert.equal(player.recap.housing.arrears,76244);
  assert.equal(player.cash,0);
  assert.equal(player.housing.arrears,76244);
  assert.equal(player.housing.deadline,10);
  assert.equal(player.housing.dueWeek,8);
  game.state.seats[0].cash = 200000;
  game.travel('poutine');
  const paid = housingAction(game,'payRentArrears',{amount:5050});
  assert.equal(paid.amount,5050);
  assert.equal(game.player().housing.deadline,10);
  assert.equal(game.player().housing.arrears,71194);
  assert.equal(game.player().recap.housing.arrears,76244);
  game.travel('slum');
  const quote = game.player().housing.prepay;
  assert.equal(quote.overdue,71194);
  assert.equal(housingAction(game,'prepayRent').amount,quote.total);
  assert.equal(game.player().housing.arrears,0);
  assert.equal(game.player().housing.deadline,null);
  assert.equal(game.player().housing.dueWeek,12);
  assert.doesNotMatch(JSON.stringify(projectPublic(game.state)),/currentDebt|deadline|rentPaid|arrears/);
});

test('eviction retains debt and cuts appliance power, and a new lease adds the source surcharge', () => {
  const game = foodGame({startingCash:50000});
  game.send({type:'ready'});
  while (game.state.week < 10) nextHousingWeek(game);
  const arrearsBeforeEviction = game.player().housing.arrears;
  assert(arrearsBeforeEviction > 0);
  assert.equal(game.player().housing.deadline,10);
  const owner = game.state.seats[0];
  owner.inventory.appliances.push({id:1,item:{id:'fridge',name:'Fixture fridge',capacity:4,slot:'fridge',price:9500}});
  nextHousingWeek(game);
  const parked = game.player();
  assert.equal(parked.home,'west-park');
  assert.equal(parked.location,'west-park');
  assert.equal(parked.housing.powered,false);
  assert.equal(parked.housing.arrears,arrearsBeforeEviction);
  assert.equal(parked.housing.currentDebt,0);
  assert.equal(parked.housing.rent,null);
  assert.equal(parked.food.coldCapacity,2);
  assert(parked.food.appliances.every(copy => !copy.installed));
  assert.equal(parked.recap.housing.evicted,true);
  assert(parked.housing.notices.some(notice => /Evicted/.test(notice.title)));

  game.state.seats[0].cash = 200000;
  game.travel('slum');
  const afterEviction = game.player().housing.leaseOffer;
  assert.equal(afterEviction.surcharge,22400);
  assert.equal(afterEviction.total,134400);
  assert.equal(housingAction(game,'scheduleLease',{home:'slum'}).amount,134400);
  nextHousingWeek(game);
  assert.equal(game.player().location,'slum');
  assert.equal(game.player().housing.arrears,arrearsBeforeEviction);
  assert.equal(game.player().housing.rent,112000);
  assert.equal(game.player().housing.dueWeek,16);
  assert.equal(game.player().housing.powered,true);
});

test('a scheduled move at the grace boundary keeps old debt, and park theft rolls per copy and pack', () => {
  const game = foodGame({startingCash:300000});
  game.send({type:'ready'});
  while (game.state.week < 7) nextHousingWeek(game);
  Object.assign(game.state.seats[0].housing,{dueWeek:8,arrears:30000,currentDebt:30000,deadline:7});
  game.travel('gated');
  housingAction(game,'scheduleLease',{home:'gated'});
  nextHousingWeek(game);
  assert.equal(game.player().home,'gated');
  assert.equal(game.player().recap.housing.evicted,false);
  assert.equal(game.player().housing.arrears,30000);
  assert.equal(game.player().housing.currentDebt,0);

  const resident = {home:'west-park',inventory:{autoEat:true,nextId:4,spoiled:[],
    appliances:[{id:1,item:{name:'First fridge'}},{id:2,item:{name:'Second fridge'}}],
    stock:[{id:3,item:{name:'Dinner In a Box'},remaining:2}]}};
  const draws = [0.79,0.8,0.05];
  assert.deepEqual(loseParkBelongings(resident,() => draws.shift()),['First fridge','Dinner In a Box']);
  assert.equal(resident.inventory.appliances[0].id,2);
  assert.equal(resident.inventory.stock.length,0);

  const legacy = createMatch({names:['Existing room'],mode:'local'});
  delete legacy.seats[0].housing;
  legacy.week = 9;
  const ready = apply(legacy,{seat:1,week:9,type:'ready',id:'legacy-ready'},0).state;
  assert.equal(projectPlayer(ready,1).housing.dueWeek,12);
  const finished = apply(ready,{seat:1,week:9,type:'endWeek',id:'legacy-settle'},0).state;
  assert.equal(finished.seats[0].cash,200000-finished.seats[0].recap.weekendSpending);
  assert.equal(finished.seats[0].housing.arrears,0);
});

test('takeout waits in cold storage, installed appliances add capacity, and Auto Eat cooks once', () => {
  const game = foodGame();
  game.send({type:'ready'});
  game.state.seats[0].health = 70;
  game.travel('poutine');
  assert.match(game.buy('garden-poutine',{store:true}).message,/Saved 1 meal/);
  assert.equal(game.player().ledger.meals.length,0);
  game.travel('wally');
  assert.match(game.buy('wally-mini-fridge').message,/Installed.*1\/4/);
  assert.match(game.buy('wally-mini-fridge').message,/Stored in My Belongings/);
  game.buy('wally-small-freezer');
  assert.equal(game.player().food.coldCapacity,8);
  assert.equal(game.player().food.appliances.filter(item => item.installed).length,2);
  game.buy('wally-box-dinner');
  game.buy('wally-salad');
  game.travel('dave');
  game.buy('dave-stove');
  game.buy('dave-microwave');
  game.send({type:'endWeek'});
  game.send({type:'ready'});
  assert.equal(game.player().health,75);
  assert.equal(game.player().food.coldUsed,4);
  assert.equal(game.player().recap.meals,1);
  assert.deepEqual(game.player().food.spoiled,[]);
  assert(game.player().food.stock.every(entry => entry.item.id !== 'garden-poutine'));
});

test('legacy pantry rows are classified on read and migrated once on the next turn', () => {
  const match = createMatch({names:['Legacy'],mode:'local'});
  delete match.seats[0].inventory;
  match.seats[0].pantry = [
    {id:'corner-crackers',kind:'pantry'}, {id:'dollar-beans',kind:'pantry'},
  ];
  const started = apply(match,{id:'first',seat:1,week:1,type:'ready'},0).state;
  const {food} = projectPlayer(started,1);
  assert.equal(food.advanced,false);
  assert.equal(food.pantryUsed,1);
  assert.equal(food.coldUsed,1);
  assert.equal(started.seats[0].pantry,undefined);
  assert.equal(started.seats[0].inventory.nextId,3);

  const standard = foodGame({advancedFood:false});
  standard.send({type:'ready'});
  standard.travel('poutine');
  const balance = standard.player().cash;
  assert.match(standard.buy('garden-poutine',{store:true,ok:false}).message,/cannot be saved/);
  assert.equal(standard.player().cash,balance);
  assert.equal(standard.player().food.stock.length,0);
});

test('university charges tuition once, unlocks a prerequisite, and carries remaining study time', () => {
  const game = foodGame();
  game.send({type:'ready'});
  game.travel('uni');
  const courses = () => game.player().education.courses;
  assert.equal(courses().length,44);
  const course = id => courses().find(offer => offer.id === id);
  const study = (id, ok=true) => game.send({type:'studyCourse',course:id,quoteVersion:game.player().version},{ok});
  assert.match(course('course-data-structures').blocked,/Programming Fundamentals/);
  study('course-data-structures',false);
  const cash = game.player().cash;
  for (let level = 1; level <= 3; level++) {
    assert.equal(study('course-programming').amount,level === 1 ? 6000 : 0);
    assert.equal(course('course-programming').progress,level);
  }
  assert.equal(game.player().cash,cash-6000);
  assert.equal(course('course-data-structures').minutes,600);
  assert.equal(course('course-data-structures').blocked,undefined);
  game.state.seats[0].minutes = 30;
  const result = study('course-data-structures');
  assert.equal(result.exhausted,true);
  assert.equal(game.state.phase,'active');
  assert.match(result.message,/9h 30m carries/);
  nextHousingWeek(game);
  assert.equal(game.player().education.score,4);
  assert.equal(game.player().minutes,2670);
  assert.doesNotMatch(JSON.stringify(projectPublic(game.state)),/tuition|course-data-structures|workHistory/);
});

test('experience weights recency and transfer credit at the source boundaries', () => {
  const history = [{job:'older',minutes:20*60,week:1},{job:'other',minutes:160*60,week:4}];
  assert.equal(weightedHours(history,new Set(['older']),new Set()),5);
  assert.equal(weightedHours(history,new Set(),new Set(['older'])),2.5);
});

test('both applicants spend time on a contested opening and replay cannot charge them again', () => {
  for (const job of ['box-factory:folder','dollar:stock']) {
    let state = beginWeek(createMatch({names:['Cedar','Maple'],mode:'simultaneous'}));
    state.seats.forEach(seat => seat.location = 'employment');
    const commands = state.seats.map(({id,version}) => ({id:'job-'+id,seat:id,week:state.week,
      type:'applyJob',job,quoteVersion:version,
      vacancyVersion:projectPlayer(state,id).career.offers.find(offer => offer.id === job).version,
    }));
    const before = state.seats.map(({minutes,cash}) => ({minutes,cash}));
    for (const [index,command] of commands.entries()) {
      const applied = apply(state,command,0);
      assert.equal(applied.receipt.ok,true,applied.receipt.message);
      assert.equal(applied.receipt.hired,index === 0);
      state = applied.state;
      assert.deepEqual(apply(state,command,0),applied);
    }
    state.seats.forEach((seat,index) => {
      assert.equal(seat.minutes,before[index].minutes-120);
      assert.equal(seat.cash,before[index].cash);
    });
  }
});

test('a fresh legacy Stockroom Clerk claim leaves an active opening and player state unchanged', () => {
  const state = beginWeek(createMatch({names:['Cedar','Maple'],mode:'simultaneous'}));
  const seat = state.seats[0];
  seat.location = 'dollar';
  assert(state.town.vacancy.available);
  const command = {id:'obsolete-counter-apply',type:'claimJob',seat:seat.id,week:state.week,vacancyVersion:state.town.vacancy.version};
  const before = structuredClone(state);
  const rejected = apply(state,command,0);
  assert.equal(rejected.state,state);
  assert.equal(rejected.receipt.ok,false);
  assert.match(rejected.receipt.message,/Employment Office/);
  assert.deepEqual(state,before);
  assert.equal(state.receipts[`${seat.id}:${command.id}`],undefined);
});

test('bank actions preserve cash basis and privacy, and rent settles before a loan installment', () => {
  const game = foodGame({startingCash:250000});
  game.send({type:'ready'});
  const bank = (action,ok=true) => game.send({...action,quoteVersion:game.player().version},{ok});
  bank({type:'depositSavings',amount:10000},false);
  game.travel('bank');
  const firstCash = game.player().cash;
  bank({type:'depositSavings',amount:20000});
  bank({type:'withdrawSavings',amount:10000});
  assert.equal(game.player().bank.savings,10000);
  const wally = () => game.player().bank.stocks.find(stock => stock.ticker === 'WALY');
  assert.equal(wally().quote,3500);
  bank({type:'buyShares',ticker:'WALY',quantity:2});
  assert.equal(wally().basis,7000);
  bank({type:'sellShares',ticker:'WALY',quantity:1});
  assert.equal(wally().basis,3500);
  assert.equal(game.player().cash,firstCash-13500);
  assert.doesNotMatch(JSON.stringify(projectPublic(game.state)),/savings|basis|holdings|loan/);
  nextHousingWeek(game);
  assert.equal(game.player().bank.savings,10025);
  while (game.state.week < 4) nextHousingWeek(game);
  game.travel('bank');
  assert.equal(game.player().bank.offer.rate,5);
  bank({type:'requestLoan',amount:25000});
  assert.equal(game.player().bank.loan.nextDueWeek,8);
  while (game.state.week < 8) nextHousingWeek(game);
  assert.equal(game.player().bank.loan.dueAmount,7500);
  game.state.seats[0].cash = 113000;
  nextHousingWeek(game);
  assert.equal(game.player().recap.housing.rentPaid,112000);
  assert.equal(game.player().recap.bank.loanPaid,1000);
  assert.equal(game.player().bank.loan.dueAmount,6500);
});

test('pawn removes capacity, redemption restores the original copy and expired tickets enter shared inventory', () => {
  const game = foodGame();
  game.send({type:'ready'});
  game.travel('wally');
  game.buy('wally-mini-fridge');
  const copy = game.player().food.appliances[0].id;
  game.travel('pawn');
  const pawn = action => game.send({...action,quoteVersion:game.player().version});
  assert.equal(pawn({type:'pawnAppliance',copy}).amount,2375);
  assert.equal(game.player().food.coldCapacity,2);
  const ticket = game.player().pawn.tickets[0];
  assert.equal(ticket.payoff,3325);
  assert.doesNotMatch(JSON.stringify(projectPublic(game.state)),/tickets|payoff/);
  while (game.state.week < ticket.dueWeek) nextHousingWeek(game);
  game.travel('pawn');
  assert.equal(pawn({type:'redeemPawn',ticket:ticket.id}).amount,3325);
  assert.equal(game.player().food.appliances[0].id,copy);
  assert.equal(game.player().food.coldCapacity,4);
  assert.equal(pawn({type:'pawnAppliance',copy}).amount,2375);
  const dueWeek = game.player().pawn.tickets[0].dueWeek;
  while (game.state.week <= dueWeek) nextHousingWeek(game);
  assert.equal(game.player().pawn.tickets.length,0);
  assert.match(game.player().pawn.notices[0],/ticket expired/);
  game.state.seats[0].cash = 20000;
  game.travel('pawn');
  const listing = game.player().pawn.listings.find(entry => entry.expiresWeek === null);
  assert.equal(pawn({type:'buyPawn',listing:listing.id,listingVersion:listing.version}).amount,listing.price);
  assert.equal(game.player().food.appliances[0].paidPrice,listing.price);
});

test('automatic repair preserves stock and a breakdown outside budget spoils food before manual repair', () => {
  for (const canAutoPay of [true,false]) {
    const game = foodGame({startingCash:100000});
    game.send({type:'ready'});
    game.send({type:'setAutoEat',enabled:false});
    game.travel('wally');
    game.buy('wally-mini-fridge');
    game.buy('wally-box-dinner');
    game.buy('wally-box-dinner');
    const cash = canAutoPay ? 20000 : 2900;
    const seat = game.state.seats[0];
    seat.cash = cash;
    assert.equal(selectBreakdown(seat,2,()=>0),true);
    nextHousingWeek(game);
    const {food} = game.player();
    assert.match(food.repairNotice,/broke down/);
    if (canAutoPay) {
      assert.equal(game.player().cash,cash-game.player().ledger.weekendSpending-1425);
      assert.equal(food.coldUsed,4);
      assert.equal(food.appliances[0].condition,'working');
    } else {
      assert.equal(food.coldCapacity,0);
      assert.equal(food.spoiled.reduce((sum,row)=>sum+row.quantity,0),4);
      const copy = food.appliances[0];
      assert.equal(copy.condition,'broken');
      assert.equal(game.send({type:'repairAppliance',copy:copy.id,quoteVersion:game.player().version}).amount,1425);
      assert.equal(game.player().cash,cash-game.player().ledger.weekendSpending-1425);
      assert.equal(game.player().food.coldCapacity,4);
    }
  }
});

test('Prime arrives before cold spoilage and weekly food keeps the prepaid amount across turn boundaries', () => {
  const game = foodGame({home:'gated'});
  game.send({type:'ready'});
  game.send({type:'setAutoEat',enabled:false});
  const checkout = action => game.send({...action,quoteVersion:game.player().version});
  game.travel('best');
  checkout({type:'buyPhone',itemId:'fewster-smart'});
  const phone = game.player().delivery.phone;
  assert.equal(phone.dueWeek,5);
  game.travel('wally');
  game.buy('wally-box-dinner');
  game.buy('wally-box-dinner');
  checkout({type:'orderPackage',itemId:'wally-mini-fridge',channel:'phone'});
  checkout({type:'deliveryTip',category:'meals',percent:30});
  checkout({type:'scheduleFood',itemId:'garden-poutine'});
  const cash = game.player().cash;
  nextHousingWeek(game);
  const {delivery,food,ledger} = game.player();
  assert.equal(game.player().cash,cash-ledger.weekendSpending);
  assert.equal(food.spoiled.length,0);
  assert.equal(food.coldUsed,4);
  assert.equal(food.coldCapacity,4);
  assert.equal(ledger.meals.length,1);
  assert.equal(delivery.food.schedule.dueWeek,3);
  assert.equal(delivery.prime.orders.length,0);
  assert(delivery.notices.some(event => event.kind === 'package' && event.appliance?.condition === 'working'));
  assert.doesNotMatch(JSON.stringify(projectPublic(game.state)),/fewster-smart|garden-poutine|paidPrice/);
});

test('settled delivery refunds identify the service and count a refusal only in its order week', () => {
  const game = foodGame({seed:12});
  game.send({type:'ready'});
  game.travel('best','walk');
  const checkout = action => game.send({...action,quoteVersion:game.player().version});
  checkout({type:'buyPhone',itemId:'fewster-smart'});
  checkout({type:'deliveryTip',category:'meals',percent:0});
  assert.equal(checkout({type:'scheduleFood',itemId:'garden-poutine'}).amount,3230);
  assert.equal(checkout({type:'cancelFood'}).refund,3230);
  for (let order=0;order<2;order++) assert.match(checkout({type:'orderFood',itemId:'garden-poutine'}).message,/Delivered/);
  assert.match(checkout({type:'orderFood',itemId:'garden-poutine'}).message,/No courier accepted/);
  assert.equal(game.player().ledger.failedMealDeliveries,1);
  nextHousingWeek(game);
  const {recap,ledger,delivery} = game.player();
  assert.equal(recap.deliveryRefunds,3230);
  assert.equal(recap.foodDeliveryRefunds,3230);
  assert.equal(recap.packageDeliveryRefunds,undefined);
  assert.equal(recap.failedMealDeliveries,1);
  assert.equal(ledger.failedMealDeliveries,undefined);
  assert(delivery.notices.some(({message})=>message.startsWith('Last week: No courier accepted')));
  assert.doesNotMatch(JSON.stringify(projectPublic(game.state)),/foodDeliveryRefunds|failedMealDeliveries/);
});

test('a moved lease refunds Prime separately from a canceled meal plan in the same recap', () => {
  const game = foodGame({seed:42,startingCash:500000});
  game.send({type:'ready'});
  const checkout = action => game.send({...action,quoteVersion:game.player().version});
  game.travel('best');
  checkout({type:'buyPhone',itemId:'fewster-smart'});
  game.travel('gated');
  checkout({type:'scheduleLease',home:'gated'});
  while (game.state.week < 3) nextHousingWeek(game);
  const pack = checkout({type:'orderPackage',itemId:'wally-mini-fridge',channel:'phone'});
  nextHousingWeek(game);
  assert.equal(game.player().home,'gated');
  assert(game.player().delivery.notices.some(({message})=>message.includes('Your address changed')));
  const meal = checkout({type:'scheduleFood',itemId:'garden-poutine'});
  checkout({type:'cancelFood'});
  nextHousingWeek(game);
  const {recap} = game.player();
  assert.equal(recap.packageDeliveryRefunds,pack.amount);
  assert.equal(recap.foodDeliveryRefunds,meal.amount);
  assert.equal(recap.deliveryRefunds,pack.amount+meal.amount);
  assert.equal(recap.failedMealDeliveries,undefined);
});

test('redirect review preserves its anchor across cancel and expiry and charges one fare at arrival', () => {
  const game = foodGame();
  game.send({type:'ready'});
  const original = quoteTravel(game.state,1,'uni','rideshare');
  game.send({type:'travel',destination:'uni',mode:'rideshare',quoteVersion:original.version});
  const trip = () => game.player().trip;
  const command = (type,details,now,ok=true) => game.send({type,tripId:trip().id,routeRevision:tripRevision(trip()),...details},{now,ok});
  const {cash,minutes} = game.player();
  const first = trip().endsAt/3;
  const originalAnchor = tripProgress(trip(),first).anchor;
  command('reviewRedirect',{destination:'poutine'},first);
  const paused = trip();
  assert.deepEqual(tripProgress(paused,first+9000).anchor,originalAnchor);
  assert.equal(game.player().cash,cash);
  assert.equal(game.player().minutes,minutes);
  assert.doesNotMatch(JSON.stringify(projectPublic(game.state)),/expiresAt|fare|quote/);
  command('cancelRedirect',{holdId:paused.hold.id},first+200);
  assert.deepEqual(tripProgress(trip(),first+200).anchor,originalAnchor);
  command('reviewRedirect',{destination:'poutine'},first+201);
  const expiresAt = trip().hold.expiresAt;
  command('expireRedirect',{holdId:trip().hold.id},expiresAt);
  command('reviewRedirect',{destination:'bank'},expiresAt+12);
  const next = trip().hold.quote;
  assert(next.accrued > 0);
  command('confirmRedirect',{holdId:trip().hold.id},expiresAt+15);
  const final = trip();
  command('finishTravel',{routeRevision:1},final.endsAt,false);
  assert.equal(command('finishTravel',{},final.endsAt).amount,Math.round((4+next.accrued+next.covered)*100));
  assert.equal(game.player().location,'bank');
  assert.equal(game.player().cash,cash-next.fare);
  assert.equal(game.player().minutes,minutes-next.minutes);
});

test('a workplace protest blocks detours, fresh redirects, and held confirmation', () => {
  const game = foodGame({seed:42});
  game.send({type:'ready'});
  nextHousingWeek(game);
  const quiet = prepareEventWeek(42,2,undefined,{random:()=>0.99});
  const protest = withWorkplaceProtest(quiet,'poutine','Poutine workplace protest');
  assert.equal(protest.workplaceProtest.venue,'poutine');
  game.state.town.events = quiet;
  game.state.town.closed = protest.closed;
  const detour = quoteTravel(game.state,1,'poutine','walk');
  assert(detour?.nodes.includes('threads'),'The edge closure alone leaves an alternative route');
  const original = quoteTravel(game.state,1,'uni','walk');
  game.send({type:'travel',destination:'uni',mode:'walk',quoteVersion:original.version});
  const trip = () => game.player().trip;
  const redirect = (type,data,now,ok=true) => game.send({
    type,tripId:trip().id,routeRevision:tripRevision(trip()),...data,
  },{now,ok});
  const pause = trip().endsAt / 3;
  redirect('reviewRedirect',{destination:'poutine'},pause);
  const holdId = trip().hold.id;
  game.state.seats[0].trip = JSON.parse(JSON.stringify(game.state.seats[0].trip));
  const {cash,minutes} = game.player();
  game.state.town.events = protest;
  const data = {holdId};
  assert.match(redirect('confirmRedirect',data,pause+1,false).message,/closed this week due to a protest/);
  assert.equal(trip().hold.id,holdId);
  redirect('cancelRedirect',data,pause+2);
  for (const type of ['redirectTravel','reviewRedirect']) {
    assert.match(redirect(type,{destination:'poutine'},pause+3,false).message,/closed this week due to a protest/);
  }
  assert.equal(game.player().cash,cash);
  assert.equal(game.player().minutes,minutes);
  redirect('finishTravel',{},trip().endsAt);
  assert.equal(game.player().location,'uni');
  assert.equal(quoteTravel(game.state,1,'poutine','walk'),null);
  assert.equal(travelQuote(game.player(),projectPublic(game.state).town,'poutine','walk'),null);
  assert.match(game.send({type:'travel',destination:'poutine',mode:'walk',quoteVersion:detour.version},{ok:false}).message,
    /closed this week due to a protest/);
});

test('South Bridge trips turn directly between the freight junction and Tom’s', () => {
  const game = foodGame({seed:42});
  game.send({type:'ready'});
  const seat = game.state.seats[0];
  const route = (from,to) => {
    seat.location = from;
    return quoteTravel(game.state,1,to,'walk');
  };
  const bridgeApproach = ['bare','south-se','industry-corner','industry-middle-west','industry-upper-west','retail-freight','tom'];
  assert.deepEqual(route('bare','tom').nodes,bridgeApproach);
  assert.deepEqual(route('tom','bare').nodes,bridgeApproach.toReversed());
  game.state.town.closed = ['industry-corner:south-se'];
  const north = ['bare','south-se','main-se','ring-east','retail-nw','retail-sw','tom'];
  assert.deepEqual(route('bare','tom').nodes,north);
  // Old saves used the South Bridge ID for the entire road into Retail Park.
  game.state.town.closed = ['retail-freight:ring-se'];
  assert.deepEqual(route('bare','tom').nodes,north);
  assert.deepEqual(projectPublic(game.state).town.closed,['industry-corner:south-se']);
});

test('all venue pairs match the playable V1 junctions and weights in each road scene', () => {
  const read = path=>readFileSync(new URL('../../reference/v1/'+path,import.meta.url),'utf8');
  const html = read('fewsters-in-the-fast-lane-vga.html');
  const routing = html.slice(html.indexOf('const cityStops = {'),html.indexOf('const $ = id=>'));
  const v1 = runInNewContext(read('fewsters-town.js')+'\n'+routing+'\n({shortest,scenes,links})',{
    activeRoadClosures:scene=>scene.closed,
    workplaceProtestBlock:()=>false,
  });
  const game = foodGame({seed:42});
  game.send({type:'ready'});
  const seat = game.state.seats[0];
  seat.minutes = 10_000;
  for (const scene of ['clear','protest','bridge','picket']) {
    game.state.town.closed = v1.scenes[scene].closed;
    for (const from of locations) {
      seat.location = from.id;
      for (const to of locations) {
        if (from.id === to.id) continue;
        const expected = v1.shortest(from.id,to.id,v1.scenes[scene]);
        const actual = quoteTravel(game.state,1,to.id,'walk');
        const label = scene+': '+from.id+' to '+to.id;
        assert.equal(actual?.ticks,expected?.ticks,label);
        assert.deepEqual(actual?.nodes,expected ? Array.from(expected.path) : undefined,label);
        if (expected) {
          const weights = Array.from(expected.path.slice(1),(next,i) =>
            v1.links.get(expected.path[i]).find(link => link.to === next && !game.state.town.closed.includes(link.road.id)).road.ticks);
          assert.deepEqual(actual.weights,weights,label);
        }
      }
    }
  }
});

test('a saved shortcut trip keeps its old leg and redirects onto the restored junctions', () => {
  const game = foodGame({seed:42});
  game.send({type:'ready'});
  game.state.seats[0].location = 'ring-ne';
  game.state.seats[0].trip = {
    id:'saved-shortcut',startedAt:100,endsAt:1000,nodes:['ring-ne','pizza','uni'],
    weights:[2,1],walking:3,covered:3,destination:'uni',mode:'walk',minutes:90,fare:0,arrives:true,
  };
  const pausedAt = 160;
  const previous = tripProgress(game.player().trip,pausedAt).anchor;
  game.send({type:'reviewRedirect',tripId:'saved-shortcut',destination:'river-park'},{now:pausedAt});
  const held = game.player().trip;
  assert.deepEqual(held.hold.quote.nodes,['pizza','ring-ne','campus-se','campus-park-junction','river-park']);
  assert.equal(held.hold.quote.weights[0],2);
  game.send({type:'confirmRedirect',tripId:'saved-shortcut',holdId:held.hold.id,routeRevision:held.routeRevision},{now:pausedAt});
  const resumed = game.player().trip;
  const reversed = tripProgress(resumed,pausedAt).anchor;
  assert.deepEqual([reversed.from,reversed.to],[previous.to,previous.from]);
  assert.equal(reversed.fraction,1-previous.fraction);
  game.send({type:'finishTravel',tripId:'saved-shortcut',routeRevision:resumed.routeRevision},{now:resumed.endsAt});
  assert.equal(game.player().location,'river-park');
});

test('a quote from an unrefreshed shortcut-network client cannot start a newly priced trip', () => {
  const game = foodGame({seed:42});
  game.send({type:'ready'});
  const {version,cash,minutes} = game.player();
  const receipt = game.send({type:'travel',destination:'poutine',mode:'rideshare',quoteVersion:version},{ok:false});
  assert.match(receipt.message,/reload the game/i);
  assert.equal(game.player().trip,undefined);
  assert.equal(game.player().cash,cash);
  assert.equal(game.player().minutes,minutes);
});

test('the active Club employee gets their selected private outfit only while at the Club', () => {
  const game = foodGame({seed:42});
  game.send({type:'ready'});
  const seat = game.state.seats[0];
  seat.retail.gear['costume-business-bandit'] = 1;
  seat.job = 'bare:bar-back';
  assert.equal(game.player().clubOutfit,undefined);
  game.travel('bare');
  assert.equal(game.player().clubOutfit,'costume-business-bandit');
  assert.doesNotMatch(JSON.stringify(projectPublic(game.state)),/clubOutfit|costume-business-bandit/);
  game.travel(game.player().home);
  game.send({type:'chooseCostume',item:'none',quoteVersion:game.player().version});
  game.travel('bare');
  assert.equal(game.player().clubOutfit,undefined);
});

test('weekend charges once, books and coffee compose, and a bike trip takes the quoted time', () => {
  const game = foodGame({home:'gated'});
  game.send({type:'ready'});
  game.travel('library');
  assert.equal(game.buy('book-accounting').amount,1800);
  assert.deepEqual(game.player().retail.books,['Accounting']);
  game.buy('book-accounting',{ok:false});
  game.travel('tom');
  assert.equal(game.buy('double-trouble').amount,400);
  game.travel('uni');
  const accounting = game.player().education.courses.find(course=>course.subject === 'Accounting');
  assert.equal(accounting.minutes,330);
  const time = game.player().minutes;
  game.send({type:'studyCourse',course:accounting.id,quoteVersion:game.player().version});
  assert.equal(game.player().minutes,time-330);
  game.travel('wally');
  assert.equal(game.buy('bike').amount,18000);
  assert.equal(game.player().transport.modes.find(item=>item.mode === 'bike').blocked,undefined);
  const ride = quoteTravel(game.state,1,'slum','bike');
  const cash = game.player().cash;
  game.travel('slum','bike');
  assert.equal(ride.fare,0);
  assert.equal(game.player().cash,cash);
  nextHousingWeek(game);
  assert.equal(game.player().cash,cash-game.player().ledger.weekendSpending);
  assert(game.player().ledger.weekendSpending > 0);
  assert.doesNotMatch(JSON.stringify(projectPublic(game.state)),/weekendSpending|Accounting|double-trouble/);
});

test('weekend spending keeps the V1 reserve and old saves show the outcome only once', () => {
  assert.equal(weekendOutcome(2000,()=>0.99).charge,0);
  assert.equal(weekendOutcome(2000,()=>0).title,'The Library Screened a Movie');
  assert.equal(weekendOutcome(2001,()=>0.99).charge,1);
  assert.equal(weekendOutcome(1_000_000,()=>0.9999).charge,8000);

  const game = foodGame({seed:42});
  game.send({type:'ready'});
  assert.equal(game.player().weekend,undefined);
  nextHousingWeek(game);
  const {weekend,cash} = game.player();
  assert.equal(weekend.charge,5741);
  const legacy = `${weekend.title}. ${weekend.detail} Weekend spending $57.41.`;
  game.state.seats[0].retailNotices.push(legacy,'An independent notice.');
  const restored = projectPlayer(JSON.parse(JSON.stringify(game.state)),1);
  assert.deepEqual(restored.weekend,weekend);
  assert.equal(restored.cash,cash);
  assert(!restored.retail.notices.includes(legacy));
  assert(restored.retail.notices.includes('An independent notice.'));
  assert.doesNotMatch(JSON.stringify(projectPublic(game.state)),/weekend|57\.41/i);
  nextHousingWeek(game);
  assert.equal(game.player().recap.weekendSpending,5741);
});

test('lottery prizes stay private and enter the recap for the payout week', () => {
  const game = foodGame({seed:42,names:['Cedar','Maple']});
  for (let seat=1; seat<=2; seat++) {
    game.send({type:'ready'});
    game.travel('corner','walk');
    assert.equal(game.buy('scratch-ticket').amount,10000);
    assert.equal(game.player().cash,190000);
    assert.equal(game.player().lotteryResult,undefined);
    assert.equal(game.player().ledger.prizes,undefined);
    game.send({type:'endWeek'});
  }
  game.send({type:'ready'});
  const winner = game.player();
  assert.deepEqual(winner.lotteryResult,{dueWeek:2,count:1,cost:10000,prize:5000});
  assert.equal(winner.cash,189259);
  assert.equal(winner.ledger.prizes,5000);
  assert.equal(winner.recap.prizes,undefined);
  const loaded = projectPlayer(JSON.parse(JSON.stringify(game.state)),1);
  assert.deepEqual(loaded.lotteryResult,winner.lotteryResult);
  assert.equal(loaded.cash,winner.cash);
  assert.doesNotMatch(JSON.stringify(projectPublic(game.state)),/lottery|prizes/);
  game.send({type:'endWeek'});
  game.send({type:'ready'});
  const other = game.player();
  assert.equal(other.lotteryResult,undefined);
  assert.equal(other.ledger.prizes,undefined);
  assert.equal(other.cash,185202);
  assert(other.retail.notices.includes('Lottery payout $0.00. You spent $100.00 on 1 pack.'));
  game.send({type:'endWeek'});
  game.send({type:'ready'});
  assert.equal(game.player().lotteryResult,undefined);
  assert.equal(game.player().recap.prizes,5000);
});

test('private start explains existing meal, item, and carryover deductions in order', () => {
  const game = foodGame({seed:42});
  game.send({type:'ready'});
  assert.equal(game.player().turnStartHours,undefined);
  game.travel('bud');
  assert.equal(game.buy('brent-magic-cookie').amount,3200);
  game.state.seats[0].actionCarryover = 15;
  game.send({type:'endWeek'});
  assert.equal(projectPlayer(game.state,1),null);
  game.send({type:'ready'});
  const {turnStartHours,minutes} = game.player();
  assert.deepEqual(turnStartHours,{
    losses:[
      {reason:'because you did not eat enough last week',minutes:360},
      {reason:'from napping due to the marijuana you consumed',minutes:1800},
      {reason:'carried over from earlier actions',minutes:15},
    ],
    carryover:0,
  });
  assert.equal(minutes,23*60+45);
  assert.equal(game.player().nextTimeLosses,undefined);
  assert.doesNotMatch(JSON.stringify(projectPublic(game.state)),/turnStartHours|nextTimeLosses|marijuana/);
});

test('legacy aggregate losses retain zero-hour starts and remaining carryover across replay', () => {
  const game = foodGame({seed:42});
  game.send({type:'ready'});
  game.send({type:'endWeek'});
  Object.assign(game.state.seats[0],{nextPenalty:3560,nextTimeLosses:undefined,actionCarryover:80});
  const saved = JSON.parse(JSON.stringify(game.state));
  const ready = {type:'ready',id:'legacy-start',seat:1,week:2};
  const {state,receipt} = apply(saved,ready,0);
  assert.equal(receipt.ok,true);
  const player = projectPlayer(state,1);
  assert.equal(player.minutes,0);
  assert.equal(player.actionCarryover,40);
  assert.deepEqual(player.turnStartHours,{
    losses:[{reason:'due to earlier time penalties',minutes:3560},{reason:'carried over from earlier actions',minutes:40}],
    carryover:40,
  });
  const restored = JSON.parse(JSON.stringify(state));
  assert.deepEqual(apply(restored,ready,0),{state:restored,receipt});
  assert.deepEqual(projectPlayer(restored,1).turnStartHours,player.turnStartHours);
});

test('a neighborhood delay only appears in the affected leaseholder’s time breakdown', () => {
  for (const [home,minutes,delay] of [['slum',3120,120],['gated',3240,0]]) {
    const game = foodGame({seed:78,home});
    game.send({type:'ready'});
    nextHousingWeek(game);
    const player = game.player();
    assert.equal(player.minutes,minutes);
    const civic = player.turnStartHours.losses.find(loss=>loss.reason.includes('police activity'));
    assert.equal(civic?.minutes ?? 0,delay);
    assert.doesNotMatch(JSON.stringify(projectPublic(game.state)),/turnStartHours|nextTimeLosses/);
  }
});

test('pawning a phone removes service and redeeming restores the original paid basis', () => {
  const game = foodGame({startingCash:400000});
  game.send({type:'ready'});
  game.travel('best');
  const quote = action => game.send({...action,quoteVersion:game.player().version});
  quote({type:'buyPhone',itemId:'fewster-smart'});
  game.send({type:'setBetterJobAlerts',enabled:true});
  game.travel('pawn');
  const phone = game.player().pawn.owned.find(row=>row.item.id==='fewster-smart');
  assert.equal(phone.loan,8000);
  quote({type:'pawnAppliance',copy:phone.id});
  assert.equal(game.player().delivery.phone.itemId,'basic-phone');
  assert.equal(game.player().hiring.betterJobAlerts,undefined);
  assert(game.player().delivery.food.blocked);
  assert(game.player().transport.modes.find(row=>row.mode==='rideshare').blocked);
  const ticket = game.player().pawn.tickets[0];
  assert.equal(quote({type:'redeemPawn',ticket:ticket.id}).amount,11200);
  assert.equal(game.player().delivery.phone.itemId,'fewster-smart');
  assert.equal(game.player().delivery.phone.paidPrice,32000);
  assert.equal(game.player().hiring.betterJobAlerts.enabled,true);
});

test('online applications charge once, review during private start, and accept a single active offer', () => {
  const game = foodGame();
  game.send({type:'ready'});
  game.travel('library');
  const {cash,minutes} = game.player();
  const job = game.player().hiring.jobs.find(row=>row.id === 'box-factory:folder');
  const command = {type:'fileJobApplication',job:job.id,channel:'computer',
    vacancyVersion:job.version,vacancySerial:job.vacancySerial,quoteVersion:game.player().version};
  assert.equal(game.send(command).amount,500);
  assert.equal(game.player().cash,cash-500);
  assert.equal(game.player().minutes,minutes-30);
  const due = game.player().hiring.pending[0].dueWeek;
  assert(due >= 2 && due <= 4);
  while (game.state.week < due) nextHousingWeek(game);
  assert.equal(game.player().hiring.offers[0].job,job.id);
  const notice = game.player().employmentNotices.find(entry=>entry.job===job.id);
  assert.equal(notice.kind,'offered');
  assert.equal(notice.title,'Box Folder');
  assert.equal(notice.venue,'box-factory');
  assert(!game.player().retail.notices.includes(notice.message));
  assert.doesNotMatch(JSON.stringify(projectPublic(game.state)),/filedVersion|offers|box-factory:folder/);
  game.travel('library');
  assert.equal(game.send({type:'acceptJobOffer',job:job.id,channel:'computer',quoteVersion:game.player().version}).hired,true);
  assert.equal(game.player().job,job.id);
  assert(game.player().hiring.acceptedOnline);
});

test('employment notices preserve old queued messages and show attendance deadlines privately', () => {
  const game = foodGame({seed:42});
  game.send({type:'ready'});
  assert.deepEqual(game.player().employmentNotices,[]);
  game.send({type:'endWeek'});
  game.state.seats[0].hiringNotices = ['An older candidate notice.'];
  game.send({type:'ready'});
  assert.equal(game.player().employmentNotices[0].kind,'message');
  assert.equal(game.player().employmentNotices[0].message,'An older candidate notice.');
  while (game.state.week < 5) nextHousingWeek(game);
  const [warning] = game.player().employmentNotices;
  assert.equal(warning.kind,'attendance-warning');
  assert.equal(warning.job,'poutine:crew');
  assert.equal(warning.worked,0);
  assert.equal(warning.required,480);
  assert.equal(warning.reviewWeek,8);
  assert(!game.player().retail.notices.includes(warning.message));
  assert.deepEqual(projectPlayer(JSON.parse(JSON.stringify(game.state)),1).employmentNotices,game.player().employmentNotices);
  assert.doesNotMatch(JSON.stringify(projectPublic(game.state)),/employmentNotices|Attendance warning|reviewWeek/);
  while (game.state.week < 9) nextHousingWeek(game);
  assert.equal(game.player().job,'unemployed');
  const [dismissal] = game.player().employmentNotices;
  assert.equal(dismissal.kind,'dismissed');
  assert.equal(dismissal.venue,'poutine');
  assert.equal(dismissal.reviewWeek,undefined);
});

test('the club charges cover per visit and a qualified bar back can work a paid shift', () => {
  const game = foodGame();
  game.send({type:'ready'});
  game.travel('poutine');
  game.send({type:'work'});
  game.send({type:'work'});
  game.travel('employment');
  const job = game.player().career.offers.find(row=>row.id === 'bare:bar-back');
  assert(job.club.experience.met);
  game.send({type:'applyJob',job:job.id,vacancyVersion:job.version,quoteVersion:game.player().version});
  game.travel('bare');
  assert.equal(game.player().job,job.id);
  const worked = game.send({type:'workClub',quoteVersion:game.player().version});
  assert(worked.amount >= 8000);
  const week = game.state.week;
  assert.equal(game.player().career.history.at(-1).week,week);
  assert.equal(game.player().career.history.at(-1).job,job.id);
  assert.equal(game.send({type:'payClubCover',quoteVersion:game.player().version}).amount,500);
  const relaxation = game.send({type:'relaxAtClub',quoteVersion:game.player().version});
  assert.equal(relaxation.amount,1000);
  nextHousingWeek(game);
  assert.deepEqual(game.player().turnStartHours.losses.find(loss=>loss.reason.includes('late shifts')),{
    reason:'while recovering from late shifts last week',minutes:480*60/540,
  });
});

test('warehouse closure cancels pending hiring and packages while local food couriers keep working', () => {
  const game = foodGame({home:'gated',startingCash:500000,seed:465});
  game.send({type:'ready'});
  const send = (action,ok=true)=>game.send({...action,quoteVersion:game.player().version},{ok});
  game.travel('best');
  send({type:'buyPhone',itemId:'fewster-smart'});
  send({type:'deliveryTip',category:'meals',percent:30});
  while (game.state.week < 7) nextHousingWeek(game);
  const packageOrder = send({type:'orderPackage',itemId:'wally-mini-fridge',channel:'phone'});
  const job = game.player().hiring.jobs.find(row=>row.id === 'warehouse:picker');
  send({type:'fileJobApplication',job:job.id,channel:'phone',vacancyVersion:job.version,vacancySerial:job.vacancySerial});
  game.state.seats[0].job = 'warehouse:picker';
  nextHousingWeek(game);
  assert.equal(game.state.week,8);
  assert(game.state.town.warehouseClosed);
  assert.match(projectPublic(game.state).town.news.title,/Fulfillment #4 Closes/);
  assert.equal(game.player().job,'unemployed');
  assert.equal(game.player().hiring.pending.length,0);
  assert(game.player().employmentNotices.some(note=>note.kind==='closure' && /application or offer was canceled/.test(note.message)));
  assert.equal(game.player().delivery.notices.find(event=>event.kind === 'package').refund,packageOrder.amount);
  assert.equal(quoteTravel(game.state,1,'warehouse','walk'),null);
  send({type:'orderPackage',itemId:'wally-mini-fridge',channel:'phone'},false);
  assert.match(send({type:'orderFood',itemId:'garden-poutine'}).message,/Delivered/);
});

test('a legacy occupant cannot work at the permanently closed warehouse without a weekly events record', () => {
  const game = foodGame();
  game.send({type:'ready'});
  game.state.seats[0].location = 'warehouse';
  game.state.seats[0].job = 'warehouse:picker';
  game.state.town.warehouseClosed = true;
  delete game.state.town.events;
  const reason = 'Fulfillment Centre #4 has permanently closed.';
  assert.equal(quoteTravel(game.state,1,'warehouse','walk'),null);
  assert.equal(game.player().workBlocked,reason);
  const {cash,minutes} = game.player();
  for (const type of ['work','workForWeek']) {
    assert.equal(game.send({type},{ok:false}).message,reason);
    assert.deepEqual([game.player().cash,game.player().minutes],[cash,minutes]);
  }
});

test('CBC tips use filed time and pay privately while a preexisting headline takes precedence', () => {
  const game = foodGame();
  game.send({type:'ready'});
  game.travel('news');
  const {cash,minutes,version} = game.player();
  assert.equal(game.send({type:'cbcTip',quoteVersion:version}).amount,1500);
  assert.equal(game.player().cash,cash+1500);
  assert.equal(game.player().minutes,minutes-60);
  game.send({type:'cbcTip',quoteVersion:game.player().version},{ok:false});
  assert.doesNotMatch(JSON.stringify(projectPublic(game.state)),/employerTips|newsDesk|source/);
  nextHousingWeek(game);
  assert.match(game.state.town.news.title,/protest/i);
  assert(game.player().cbcNotices.some(notice=>/Other news took priority/.test(notice.detail)));
});

test('Knechtel’s grocery sizes scale quantity and price and share one checkout receipt', () => {
  const game = foodGame();
  game.send({type:'ready'});
  game.travel('south-market');
  const item = game.player().shop.find(row=>row.id === 'market-staples');
  assert.deepEqual(item.packs,[{size:1,price:1200},{size:2,price:2400},{size:4,price:4800}]);
  const cash = game.player().cash;
  game.send({type:'buy',item:item.id,quoteVersion:game.player().version,packSize:3},{ok:false});
  assert.equal(game.send({type:'buy',item:item.id,quoteVersion:game.player().version,packSize:4}).amount,4800);
  assert.equal(game.player().cash,cash-4800);
  assert.equal(game.player().food.stock[0].remaining,4);
});

test('Work for week records every shift once and leaves the venue open for a meal', () => {
  const game = foodGame({names:['Cedar','Maple']});
  game.send({type:'ready'});
  game.send({type:'workForWeek'},{ok:false});
  game.travel('poutine');
  const {cash,minutes} = game.player();
  assert.equal(minutes,3450);
  const result = game.send({type:'workForWeek'});
  assert.equal(result.amount,64688);
  assert.equal(result.exhausted,true);
  assert.equal(game.player().cash,cash+64688);
  assert.equal(game.player().minutes,0);
  assert.equal(game.player().ledger.minutesWorked,3450);
  assert.deepEqual(game.player().career.history.map(shift=>shift.minutes),[480,480,480,480,480,480,480,90]);
  game.send({type:'workForWeek'},{ok:false});
  assert.equal(game.buy('garden-poutine').amount,1900);
  assert.equal(game.state.phase,'active');
  game.send({type:'closeVenue'});
  assert.equal(game.state.active,2);
  assert.equal(game.state.phase,'handoff');
  assert.equal(projectPlayer(game.state,1),null);
});

test('batch work matches individual shifts for pay, experience, and a seeded injury', () => {
  const game = foodGame({seed:12});
  game.send({type:'ready'});
  const fixture = game.state;
  Object.assign(fixture.seats[0],{job:'box-factory:folder',location:'box-factory',minutes:1000});
  const submit = (match,type,id)=>apply(match,{type,id,seat:1,week:1},0);
  const batch = submit(fixture,'workForWeek','batch');
  let individual = fixture;
  for (const id of ['first','second','third']) individual = submit(individual,'work',id).state;
  const {cash,minutes,health,workHistory,ledger,randomDraw} = individual.seats[0];
  const actual = batch.state.seats[0];
  assert.equal(health,98);
  assert.match(batch.receipt.message,/paper cut/);
  assert.deepEqual(ledger.workInjuries,[{job:'box-factory:folder',message:'A cardboard edge gave you a paper cut.',healthLost:2}]);
  assert.deepEqual({cash:actual.cash,minutes:actual.minutes,health:actual.health,workHistory:actual.workHistory,
    ledger:actual.ledger,randomDraw:actual.randomDraw},{cash,minutes,health,workHistory,ledger,randomDraw});
  const settled = submit(batch.state,'endWeek','finish-injured-shift').state;
  assert.deepEqual(settled.seats[0].recap.workInjuries,ledger.workInjuries);
});

test('relaxation prorates happiness and caps mugging losses across a final partial block', () => {
  const game = foodGame({seed:8,names:['Cedar','Maple']});
  game.send({type:'ready'});
  Object.assign(game.state.seats[0],{minutes:15,happiness:25,randomDraw:0});
  assert.equal(game.send({type:'relax'}).exhausted,true);
  assert.equal(game.player().happiness,25.0625);
  assert.equal(game.state.seats[0].randomDraw,0);
  assert.equal(game.state.phase,'active');

  Object.assign(game.state.seats[0],{location:'river-park',minutes:600,happiness:98});
  game.send({type:'relax'});
  assert.equal(game.player().minutes,120);
  assert.equal(game.player().happiness,100);
  assert.equal(game.state.seats[0].randomDraw,0);

  Object.assign(game.state.seats[0],{location:'west-park',minutes:600,cash:1500,happiness:25});
  const relaxation = game.send({type:'relaxForWeek'});
  assert.equal(relaxation.exhausted,true);
  assert.match(relaxation.message,/mugged 2 times/);
  assert.equal(game.state.seats[0].randomDraw,2);
  assert.equal(game.player().cash,0);
  assert.equal(game.player().happiness,27.5);
  assert.equal(game.player().ledger.muggingLosses,1500);
  assert.equal(game.state.phase,'active');
  assert.equal(game.send({type:'closeVenue'}).settled,true);
  assert.equal(game.state.phase,'handoff');
});

test('Better Job Alerts is private, follows phone service, and survives upgrades', () => {
  const game = foodGame({seed:42,names:['Cedar','Maple'],startingCash:100000});
  game.send({type:'ready'});
  assert.equal(game.player().hiring.betterJobAlerts,undefined);
  game.send({type:'setBetterJobAlerts',enabled:true},{ok:false});
  game.travel('wally');
  game.send({type:'buyPhone',itemId:'cell-phone',quoteVersion:game.player().version});
  assert.equal(game.player().hiring.betterJobAlerts.enabled,false);
  const draws = game.state.seats[0].randomDraw;
  game.send({type:'setBetterJobAlerts',enabled:true});
  const suggestions = game.player().hiring.betterJobAlerts.jobs;
  assert.equal(suggestions.length,3);
  assert.ok(suggestions.every((row,i)=>row.hourly > 1125 && (!i || row.hourly <= suggestions[i-1].hourly)));
  assert.equal(game.state.seats[0].randomDraw,draws);
  assert.equal(JSON.stringify(projectPublic(game.state)).includes('betterJobAlerts'),false);

  game.state.seats[0].delivery.phone.active = false;
  assert.match(game.player().hiring.betterJobAlerts.blocked,/Renew/);
  assert.deepEqual(game.player().hiring.betterJobAlerts.jobs,[]);
  game.send({type:'setBetterJobAlerts',enabled:false});
  game.send({type:'setBetterJobAlerts',enabled:true});
  game.state.seats[0].delivery.phone.active = true;
  game.travel('best','walk');
  game.send({type:'buyPhone',itemId:'fewster-smart',quoteVersion:game.player().version});
  assert.equal(game.player().hiring.betterJobAlerts.enabled,true);
  game.travel('west-park','walk');
  assert.equal(game.player().hiring.betterJobAlerts.disabled,true);
  game.send({type:'setBetterJobAlerts',enabled:false},{ok:false});
  game.send({type:'endWeek'});
  game.send({type:'ready'});
  assert.equal(game.player().hiring.betterJobAlerts,undefined);
});

test('a working home computer retains banking and hiring when only package delivery closes', () => {
  const game = foodGame();
  game.send({type:'ready'});
  game.travel('dave');
  game.buy('dave-computer');
  assert.equal(game.player().bank.accessible,false);
  game.travel('slum');
  game.state.town.warehouseClosed = true;
  assert.equal(game.player().hiring.access.computer,true);
  assert.equal(game.player().bank.accessible,true);
  assert.match(game.player().delivery.prime.computerBlocked,/Fulfillment #4 closed/);
  const deposit = ok => game.send({type:'depositSavings',amount:1250,quoteVersion:game.player().version},{ok});
  assert.equal(deposit(true).amount,1250);
  game.state.seats[0].inventory.appliances[0].condition = 'broken';
  assert.equal(game.player().hiring.access.computer,false);
  assert.equal(game.player().bank.accessible,false);
  deposit(false);
  assert.equal(game.player().bank.savings,1250);
});

test('ordinary shifts, applications and study can win with all four default targets', () => {
  const game = foodGame({home:'gated'});
  const studyIds = ['course-programming','book-web','course-networks','book-accounting'];
  game.send({type:'ready'});
  while (game.state.phase !== 'over' && game.state.week <= 16) {
    const attire = game.player().retail.clothes.find(item=>item.active);
    if (!attire || attire.maxJobTier <= 3 && game.player().career.score >= 40) {
      game.travel('threads');
      game.buy('threads-dress');
    }
    game.travel('poutine');
    game.buy('garden-poutine');
    for (let shift=0; shift<4; shift++) game.send({type:'work'});

    if (game.player().career.score < 40) {
      const position = game.player().job === 'poutine:crew' ? 'poutine:lead' : 'poutine:assistant-manager';
      game.travel('employment');
      const offer = game.player().career.offers.find(job => job.id === position);
      const result = game.send({type:'applyJob',job:offer.id,vacancyVersion:offer.version,quoteVersion:game.player().version});
      assert.equal(result.hired,true);
    } else if (game.player().education.score < 12) {
      game.travel('uni');
      while (game.player().minutes > 0 && game.player().education.score < 12) {
        const course = game.player().education.courses.find(offer => studyIds.includes(offer.id) && offer.progress < offer.levels);
        game.send({type:'studyCourse',course:course.id,quoteVersion:game.player().version});
      }
    }
    game.send({type:'endWeek'});
    if (game.state.phase !== 'over') game.send({type:'ready'});
  }
  assert.deepEqual(game.state.winners,[1]);
  assert.equal(game.player().education.score,12);
  assert.equal(game.player().career.score,40);
  assert(game.player().cash >= 150000);
});

