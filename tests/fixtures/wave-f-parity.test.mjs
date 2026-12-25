import {hiringRules} from '../../packages/game-core/hiring.ts'
import assert from 'node:assert/strict';
import test from 'node:test';
import {apply,beginWeek,createMatch,projectPlayer,projectPublic} from '../../packages/game-core/index.ts';
import {spendActionTime,applyActionCarryover} from '../../packages/game-core/action-time.ts';

function scenario(location,minutes,cash=200000) {
  let state = beginWeek(createMatch({names:['Ruth','Sam'],mode:'simultaneous',seed:6}));
  Object.assign(state.seats[0],{location,minutes,cash});
  let sequence = 0;
  function send(action,{seat=1,ok=true}={}) {
    const command = {id:'f-'+ ++sequence,seat,week:state.week,quoteVersion:state.seats[seat-1].version,...action};
    const next = apply(state,command,0);
    assert.equal(next.receipt.ok,ok,next.receipt.message);
    if (ok) assert.deepEqual(apply(next.state,command,0),next);
    else assert.equal(next.state,state);
    state = next.state;
    return next.receipt;
  }
  return {
    get state() { return state; },
    get seat() { return state.seats[0]; },
    get player() { return projectPlayer(state,1); },
    send,
    next(prepare) {
      send({type:'endWeek'});
      send({type:'endWeek'},{seat:2});
      prepare?.(state.seats[0]);
      state = beginWeek(JSON.parse(JSON.stringify(state)));
    },
  };
}

test('a paid buffet accepts exact cash and zero hours and leaves the venue active',()=>{
  const game = scenario('casino',0,2000);
  assert.deepEqual(game.player.services.casino.buffet,{price:2000,minutes:0,blocked:undefined});
  assert.equal(game.send({type:'casinoBuffet'}).amount,2000);
  assert.deepEqual([game.player.cash,game.player.minutes,game.player.ledger.meals.length,game.player.location],[0,0,1,'casino']);
  assert.equal(game.seat.phase,'playing');
  assert.equal(game.player.services.casino.buffet.price,0);
  assert.match(game.send({type:'casinoBuffet'},{ok:false}).message,/one serving with no time left/);
  assert.equal(game.player.ledger.meals.length,1);
});

test('an unaffordable zero-time buffet is rejected before any purchase or meal is recorded',()=>{
  const game = scenario('casino',0,1999);
  assert.equal(game.player.services.casino.buffet.blocked,'Needs $20.00.');
  assert.match(game.send({type:'casinoBuffet'},{ok:false}).message,/\$20\.00/);
  assert.deepEqual([game.player.cash,game.player.minutes,game.player.ledger.meals.length],[1999,0,0]);
});

test('an accepted buffet receipt records the actual capped happiness gain privately and replays unchanged',()=>{
  const game = scenario('casino',0,2000);
  game.seat.happiness = 99.75;
  const peer = projectPlayer(game.state,2);
  const receipt = game.send({type:'casinoBuffet'});
  assert.equal(receipt.buffetHappinessGain,0.25);
  assert.equal(game.player.happiness,100);
  assert.deepEqual(projectPlayer(game.state,2),peer);
  assert.doesNotMatch(JSON.stringify(projectPublic(game.state)),/buffetHappinessGain/);
});

test('a final-hours wager can earn a free zero-time buffet even with no cash left',()=>{
  const game = scenario('casino',120,20000);
  const stake = game.send({type:'casinoWager',game:'slots',amount:20000});
  assert.equal(stake.payout,0);
  assert.deepEqual([game.player.cash,game.player.minutes],[0,0]);
  assert.equal(game.player.services.casino.buffet.price,0);
  assert.equal(game.send({type:'casinoBuffet'}).amount,0);
  assert.deepEqual([game.player.cash,game.player.minutes,game.player.ledger.meals.length],[0,0,1]);
});

test('a short buffet visit spends the minutes left and does not create time debt',()=>{
  const game = scenario('casino',23);
  assert.equal(game.player.services.casino.buffet.minutes,23);
  game.send({type:'casinoBuffet'});
  assert.equal(game.player.minutes,0);
  assert.equal(game.seat.actionCarryover,0);
  assert.equal(game.send({type:'closeVenue'}).settled,true);
  assert.equal(game.player.recap.meals,1);
  assert.equal(game.player.recap.foodPurchases,2000);
});

test('an unused buffet comp survives leaving the casino until its first redemption',()=>{
  const game = scenario('casino',240);
  game.send({type:'casinoWager',game:'dice',amount:20000});
  assert.equal(game.player.services.casino.buffet.price,0);
  game.send({type:'closeVenue'});
  const casino = game.player.services.casino;
  assert.deepEqual([casino.buffet.price,casino.compUsed,casino.staked],[0,false,20000]);
  const cash = game.player.cash;
  assert.equal(game.send({type:"casinoBuffet"}).amount,0);
  assert.equal(game.player.cash,cash);
  game.send({type:"closeVenue"});
  assert.equal(game.player.services.casino.buffet.price,2000);
});

test('a doctor overrun is attributed to the previous visit after save and next personal start',()=>{
  const game = scenario('hospital',11);
  const quote = game.player.services.medical.doctor;
  game.send({type:'medicalVisit',treatment:'doctor'});
  assert.equal(game.player.actionCarryover,quote.minutes-11);
  game.next();
  assert.deepEqual(game.player.turnStartHours.losses.at(-1),{reason:'because of last week’s doctor wait',minutes:quote.minutes-11});
  assert.doesNotMatch(JSON.stringify(projectPublic(game.state)),/doctor wait|carryoverSources/);
  assert.equal(projectPlayer(game.state,2).turnStartHours.losses.some(loss=>loss.reason.includes('doctor')),false);
});

test('a film overrun names the specific screening in the following week',()=>{
  const game = scenario('cinema',15);
  const film = game.player.services.films[0];
  game.send({type:'watchFilm',poster:film.poster});
  game.next();
  assert.deepEqual(game.player.turnStartHours.losses.at(-1),
    {reason:'due to last week’s screening of '+film.title,minutes:film.minutes-15});
});

test('a course overrun identifies study and preserves paid tuition without a second debit',()=>{
  const game = scenario('uni',30);
  const course = game.player.education.courses.find(row=>row.id==='course-programming');
  game.send({type:'studyCourse',course:course.id});
  game.next();
  assert.equal(game.player.recap.tuition,6000);
  assert.deepEqual(game.player.turnStartHours.losses.at(-1),
    {reason:'due to last week’s study session',minutes:course.minutes-30});
  game.seat.location = 'uni';
  assert.equal(game.player.education.courses.find(row=>row.id===course.id).price,0);
});

test('retained remote hiring rules ? a short online application records the quoted excess separately from the library fee',t => {
  t.mock.method(hiringRules,'remoteEnabled',()=>true)
  const game = scenario('library',4);
  const job = game.player.hiring.jobs.find(row=>row.id==='dollar:stock');
  assert.equal(game.send({type:'fileJobApplication',job:job.id,channel:'computer',vacancyVersion:job.version}).amount,500);
  game.next();
  assert.deepEqual(game.player.turnStartHours.losses.at(-1),{reason:'due to last week’s job application',minutes:26});
  assert.equal(game.player.recap.shoppingPurchases,500);
});

test('ordinary penalties beyond the weekly allowance cannot create additional carryover debt',()=>{
  const game = scenario('gated',3600);
  game.next(seat=>Object.assign(seat,{nextPenalty:3660,nextTimeLosses:undefined,actionCarryover:20}));
  assert.equal(game.player.minutes,0);
  assert.deepEqual(game.player.turnStartHours,{
    losses:[{reason:'due to earlier time penalties',minutes:3600}],carryover:20,
  });
  game.next();
  assert.deepEqual(game.player.turnStartHours.losses.at(-1),{reason:'carried over from earlier actions',minutes:20});
  assert.equal(game.player.actionCarryover,0);
});

test('legacy unattributed time is applied before a new named action, with a partial remainder',()=>{
  const clock = {minutes:5,actionCarryover:20};
  spendActionTime(clock,35,'due to last week’s study session');
  clock.minutes = 25;
  assert.deepEqual(applyActionCarryover(clock),[
    {reason:'carried over from earlier actions',minutes:20},
    {reason:'due to last week’s study session',minutes:5},
  ]);
  assert.equal(clock.actionCarryover,25);
  const restored = JSON.parse(JSON.stringify(clock));
  restored.minutes = 40;
  assert.deepEqual(applyActionCarryover(restored),[{reason:'due to last week’s study session',minutes:25}]);
  assert.deepEqual([restored.minutes,restored.actionCarryover],[15,0]);
});

test('consecutive overflows with a common origin produce one loss line without combining other origins',()=>{
  const clock = {minutes:10};
  spendActionTime(clock,15,'due to last week’s study session');
  spendActionTime(clock,15,'due to last week’s study session');
  spendActionTime(clock,30,'due to last week’s search for food in the garbage');
  clock.minutes = 60;
  assert.deepEqual(applyActionCarryover(clock),[
    {reason:'due to last week’s study session',minutes:20},
    {reason:'due to last week’s search for food in the garbage',minutes:30},
  ]);
  assert.equal(clock.minutes,10);
});

test('a dietician overrun stays distinct from medical treatment and leaves no treatment recap',()=>{
  const game = scenario('hospital',45);
  game.send({type:'medicalVisit',treatment:'dietician'});
  game.next();
  assert.deepEqual(game.player.turnStartHours.losses.at(-1),{reason:'due to last week’s dietician visit',minutes:75});
  assert.equal(game.player.recap.doctorTreatment,undefined);
});

test('a garbage search with only seven minutes identifies the remaining 23 minutes at the next start',()=>{
  const game = scenario('poutine',7);
  game.send({type:'garbage'});
  game.next();
  assert.deepEqual(game.player.turnStartHours.losses.at(-1),
    {reason:'due to last week’s search for food in the garbage',minutes:23});
});

test('a dine-in meal attributes its remaining time to the original tavern and settles one purchase',()=>{
  const game = scenario('tavern',9);
  game.send({type:'buy',item:'tavern-back-booth-chicken'});
  game.next();
  const loss = game.player.turnStartHours.losses.at(-1);
  assert.match(loss.reason,/^due to last week’s order at BJ.s Tavern$/);
  assert.equal(loss.minutes,51);
  assert.equal(game.player.recap.foodPurchases,2200);
  assert.equal(game.player.recap.meals,1);
});

test('a partial final treadmill workout carries time after reset and does not charge twice',()=>{
  const game = scenario('bulk',22);
  assert.equal(game.send({type:'buy',item:'impulse-kayak'}).amount,24000);
  game.seat.location = game.seat.home;
  game.seat.health = 80;
  const workout = game.send({type:'useGear',item:'impulse-kayak'});
  assert.equal(workout.exhausted,true);
  assert.equal(game.player.health,84);
  assert.equal(game.player.ledger.shoppingPurchases,24000);
  game.next();
  assert.deepEqual(game.player.turnStartHours.losses.at(-1),
    {reason:'due to last week’s treadmill workout',minutes:98});
  assert.equal(game.player.recap.shoppingPurchases,24000);
});
