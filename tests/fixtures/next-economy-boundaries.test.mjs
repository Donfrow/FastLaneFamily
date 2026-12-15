import assert from 'node:assert/strict';
import test from 'node:test';
import {apply,beginWeek,createMatch,projectPlayer,projectPublic} from '../../packages/game-core/index.ts';
import {pawnPhones,receivePhone} from '../../packages/game-core/delivery.ts';

function game(options={}) {
  let state=beginWeek(createMatch({names:['Owner','Peer'],mode:'simultaneous',seed:42,startingCash:800000,...options}));
  let serial=0;
  const player=(seat=1)=>projectPlayer(state,seat);
  const owner=(seat=1)=>state.seats[seat-1];
  function send(action,seat=1,ok=true) {
    const command={id:`next-economy-${++serial}`,seat,week:state.week,quoteVersion:player(seat).version,...action};
    const result=apply(state,command,0);
    assert.equal(result.receipt.ok,ok,result.receipt.message);
    if (ok) assert.deepEqual(apply(result.state,command,0),result);
    else assert.equal(result.state,state);
    state=result.state;
    return result.receipt;
  }
  return {get state(){return state;},player,owner,send,at(location,seat=1){owner(seat).location=location;},
    buy(item,extras={}){return send({type:'buy',item,...extras});},
    reload(){state=JSON.parse(JSON.stringify(state));},
    next(){send({type:'endWeek'});send({type:'endWeek'},2);state=beginWeek(state);}};
}

test('C032 counted goods save distinct paid bases and Pawn appraises the chosen spare',()=>{
  const g=game();
  g.at('best');
  g.state.town.events.market={percent:3.333};
  const item='best-tv';
  const charge=g.buy(item,{quantity:2}).amount;
  const expected=[Math.ceil(charge/2),Math.floor(charge/2)];
  assert.notEqual(...expected);
  g.reload();
  const copies=g.player().food.appliances;
  assert.deepEqual(copies.map(copy=>[copy.paidPrice,copy.installed]),[[expected[0],true],[expected[1],false]]);
  g.at('pawn');
  const spare=g.player().pawn.owned.find(copy=>copy.id===copies[1].id);
  assert.equal(spare.installed,false);
  assert.equal(spare.loan,Math.round(expected[1]*(.25+3.333/600)));
  assert.equal(g.send({type:'pawnAppliance',copy:spare.id}).amount,spare.loan);
  assert.deepEqual(g.player().food.appliances.map(copy=>[copy.id,copy.installed]),[[copies[0].id,true]]);
});

test('C033 a working spare does not change the installed cold capacity or the amount stored',()=>{
  const g=game();
  g.at('best');
  g.buy('best-fridge',{quantity:2});
  g.at('wally');
  g.buy('wally-box-dinner',{quantity:3});
  const offer=g.player().shop.find(item=>item.id==='wally-box-dinner');
  const maximum=offer.quantities.at(-1);
  assert.equal(g.player().food.coldUsed,6);
  g.buy(offer.id,{quantity:maximum.quantity});
  const before=g.player().food;
  assert.deepEqual([before.coldUsed,before.coldCapacity],[6+2*maximum.quantity,8]);
  g.at('best');
  assert(g.player().shop.some(item=>item.id==='best-fridge'));
  assert.deepEqual(g.player().food.appliances.map(copy=>[copy.condition,copy.installed]),[['working',true],['working',false]]);
  assert.deepEqual([g.player().food.coldUsed,g.player().food.coldCapacity],[before.coldUsed,8]);
});

test('C034 equipped kitchen consumes the final pantry serving once and cannot reuse its entry',()=>{
  const g=game();
  g.at('best');
  g.buy('best-microwave');
  g.at('dollar');
  g.buy('dollar-beans');
  g.at('wally');
  g.buy('wally-box-dinner',{quantity:1});
  g.at(g.owner().home);
  const before=g.player().food;
  assert.deepEqual([before.pantryUsed,before.coldUsed,before.coldCapacity],[1,2,2]);
  const [beans]=before.stock;
  g.owner().health=80;
  const comparator=structuredClone(g.state);
  comparator.seats[0].inventory.appliances=[];
  const uncooked=apply(comparator,{type:'endWeek',id:'uncooked-control',seat:1,week:g.state.week},0);
  g.next();
  const saved=g.player();
  assert.equal(saved.recap.meals,1);
  assert.equal(saved.recap.mealHealthChange,uncooked.state.seats[0].recap.mealHealthChange+1);
  assert.deepEqual([saved.food.pantryUsed,saved.food.coldUsed],[0,2]);
  const cash=saved.cash;
  assert.match(g.send({type:'eatStock',entry:beans.id},1,false).message,/no longer/);
  assert.deepEqual([g.player().cash,g.player().food.coldUsed],[cash,2]);
});

test('C036 online and branch payoffs retire the same remaining balance before automatic settlement',()=>{
  const g=game({home:'gated'});
  const settled=[];
  for (const seat of [1,2]) {
    g.at('bank',seat);
    assert.equal(g.send({type:'requestLoan',amount:10000},seat).amount,10000);
  }
  while (g.state.week<5) g.next();
  for (const seat of [1,2]) {
    g.at(seat===1?'bank':'library',seat);
    assert.equal(g.player(seat).bank.accessible,true);
    const bill=g.player(seat).bank.loan;
    assert.equal(g.send({type:'payLoan',full:false},seat).amount,bill.dueAmount);
    const before=g.player(seat);
    assert(before.bank.loan.balance<=10000);
    settled.push(before.bank.loan.balance);
    assert.equal(g.send({type:'payLoan',full:true},seat).amount,before.bank.loan.balance);
    assert.equal(g.player(seat).cash,before.cash-before.bank.loan.balance);
    assert.equal(g.player(seat).bank.loan,null);
  }
  assert.equal(settled[0],settled[1]);
  g.next();
  for (const seat of [1,2]) assert.equal(g.player(seat).recap.bank.loanPaid,0);
});

test('C040 repairing and renewing the active Smart preserves an inactive spare’s price and life state',()=>{
  const g=game();
  for (const seat of [1,2]) {
    g.at('best',seat);
    g.send({type:'buyPhone',itemId:'fewster-smart'},seat);
  }
  const flip=pawnPhones().find(item=>item.id==='budget-cell-phone');
  assert.match(receivePhone(g.owner(2),flip,g.state.week,8000),/spare/i);
  assert(g.player(2).delivery.sparePhones.length);
  const oldSpare=g.player(2).delivery.sparePhones[0];
  g.owner().delivery.phone.cracked=true;
  // The peer retains the stored handset and has no eligible active plan.
  g.at('pawn',2);
  g.send({type:'sellAppliance',copy:g.player(2).delivery.phone.copy},2);
  assert.equal(g.send({type:'phoneService',service:'repair'}).amount,2500);
  const repaired=g.player().delivery.phone;
  assert.equal(repaired.cracked,false);
  assert.equal(repaired.active,true);
  assert.match(g.send({type:'phoneService',service:'renew'},2,false).message,/phone|plan/i);
  assert.match(g.send({type:'phoneService',service:'renew'},1,false).message,/active/i);
  // Cross the unpaid boundary for the existing plan without replacing the repaired handset.
  g.owner().delivery.phone.active=false;
  assert.equal(g.send({type:'phoneService',service:'renew'}).amount,1200);
  g.reload();
  assert.equal(g.player().delivery.phone.copy,repaired.copy);
  assert.equal(g.player().delivery.phone.dueWeek,g.state.week+4);
  assert.deepEqual(g.player(2).delivery.sparePhones[0],oldSpare);
});

test('C045 near-cap treatment retains the injury and a subsequent partial paid shift',()=>{
  const g=game();
  g.at('hospital');
  const injury={job:'poutine:crew',message:'Previously recorded injury',healthLost:2};
  Object.assign(g.owner(),{health:98,lastingDamage:2});
  g.owner().ledger.workInjuries=[injury];
  const doctor=g.player().services.medical.doctor;
  g.owner().minutes=doctor.minutes+120;
  assert.equal(g.send({type:'medicalVisit',treatment:'doctor'}).amount,doctor.price);
  assert.deepEqual([g.player().health,g.player().minutes],[100,120]);
  g.at('poutine');
  assert.equal(g.send({type:'work'}).amount,2250);
  g.send({type:'closeVenue'});
  const {recap}=g.player();
  assert.deepEqual([recap.wages,recap.minutesWorked,recap.doctorTreatment,recap.workInjuries],
    [2250,120,{paid:doctor.price,restored:2,clearedDamage:2},[injury]]);
});

test('C046 Cinema and nightclub payments retain the actual capped gains',()=>{
  const g=game();
  g.owner().happiness=99.25;
  g.at('cinema');
  const film=g.player().services.films[0];
  assert(film.rating-1>.75);
  assert.equal(film.happiness,.75);
  assert.equal(g.send({type:'watchFilm',poster:film.poster}).amount,film.price);
  g.at('bare');
  const cover=g.send({type:'payClubCover'});
  const before=g.player();
  const club=g.send({type:'relaxAtClub'});
  assert(club.amount>0);
  assert.equal(g.player().happiness,100);
  assert.equal(g.player().cash,before.cash-club.amount);
  g.send({type:'endWeek'});
  assert.deepEqual(g.player().recap.filmsWatched,[{title:film.title,happiness:.75}]);
  assert.equal(g.player().recap.purchases,film.price+cover.amount+club.amount);
});

test('C047 the shared clock and private recap reconcile work, study and leisure after serialization',()=>{
  const g=game();
  const start=g.player().minutes;
  g.at('poutine');
  const paid=g.send({type:'work'}).amount;
  const worked=g.player().ledger.minutesWorked;
  g.at('uni');
  const preStudy=g.player().minutes;
  const tuition=g.send({type:'studyCourse',course:'course-programming'}).amount;
  const studied=preStudy-g.player().minutes;
  g.at('cinema');
  const movie=g.player().services.films[0];
  g.send({type:'watchFilm',poster:movie.poster});
  assert.equal(g.player().minutes,start-worked-studied-movie.minutes);
  g.next();
  g.reload();
  assert.deepEqual([g.player().recap.wages,g.player().recap.minutesWorked,g.player().recap.tuition,g.player().recap.purchases],
    [paid,worked,tuition,movie.price]);
  assert.equal(g.player().recap.filmsWatched[0].title,movie.title);
  assert.equal(g.player(2).recap.filmsWatched,undefined);
  assert.doesNotMatch(JSON.stringify(projectPublic(g.state)),/minutesWorked|filmsWatched|coursesStudied|tuition/);
});
