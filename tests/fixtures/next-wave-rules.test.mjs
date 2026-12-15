import assert from 'node:assert/strict';
import test from 'node:test';
import {apply,beginWeek,createMatch,projectPlayer} from '../../packages/game-core/index.ts';
import {listedStocks,loanOffer,newBankAccount,prepareBankAccount,prepareQuotes,settleBankLoan} from '../../packages/game-core/banking.ts';
import {deliveryProjection,initialDeliveryWallet,prepareRecurringFood,runDeliveryAction} from '../../packages/game-core/delivery.ts';
import {activateLease,housingProjection,initialHousing,prepayRent,scheduleLease,settleHousing} from '../../packages/game-core/housing.ts';
import {catalog,storeAppliance} from '../../packages/game-core/inventory.ts';
import {initialPawnMarket,pawnProjection,preparePawnWeek,runPawnAction} from '../../packages/game-core/pawn.ts';

function game(seed=3, options={}) {
  let state = beginWeek(createMatch({names:['Cedar','Maple'],mode:'simultaneous',seed,startingCash:500000,...options}));
  let serial = 0;
  function player(seat=1) { return projectPlayer(state,seat); }
  function send(action,{seat=1,ok=true}={}) {
    const command = {id:'next-wave-'+ ++serial,week:state.week,seat,...action};
    const result = apply(state,command,0);
    assert.equal(result.receipt.ok,ok,result.receipt.message);
    if (ok) assert.deepEqual(apply(result.state,command,0),result);
    else assert.equal(result.state,state);
    state = result.state;
    return result.receipt;
  }
  return {
    get owner() { return state.seats[0]; },
    player,send,
    at(location) { this.owner.location = location; },
    quote(action,expected) { return send({quoteVersion:player().version,...action},expected); },
    next() {
      send({type:'endWeek'});
      send({type:'endWeek'},{seat:2});
      state = beginWeek(JSON.parse(JSON.stringify(state)));
    },
  };
}

const saved = value => JSON.parse(JSON.stringify(value));
const resident = (home,cash) => ({home,location:home,cash,happiness:50,housing:initialHousing(home)});

test('E001 a missing saved recurring SKU cancels at its due week and refunds the locked checkout once',()=>{
  const wallet = initialDeliveryWallet();
  wallet.schedule = {itemId:'retired-weekly-meal',dueWeek:7,payment:{total:2699,subtotal:2499,tip:200,tipPercent:8}};
  const owner = saved({...resident('gated',301),minutes:240,delivery:wallet});
  const options = {random(){assert.fail('An unregistered product cannot reach the delivery draw');}};
  assert.deepEqual(prepareRecurringFood(owner,6,options),[]);
  assert.equal(owner.cash,301);
  assert.deepEqual(prepareRecurringFood(owner,7,options),[{
    kind:'food',refund:2699,message:'Weekly food delivery canceled. The item is no longer available.',
  }]);
  assert.equal(owner.delivery.schedule,undefined);
  assert.deepEqual([owner.cash,owner.minutes],[3000,240]);
  assert.deepEqual(prepareRecurringFood(saved(owner),7,options),[]);
  assert.deepEqual(prepareRecurringFood(owner,8,options),[]);
  assert.equal(owner.cash,3000);
});

test('E002 a well-tipped snack neither resets nor increments restaurant meal refusal history',()=>{
  const owner = {...resident('gated',200000),id:1,location:'best',minutes:3600};
  function send(action,options) {
    const result = runDeliveryAction(owner,action,1,options);
    assert(result.ok,result.reason);
    return result;
  }
  send({type:'buyPhone',itemId:'fewster-smart'});
  owner.location = owner.home;
  const meal = {type:'orderFood',itemId:'garden-poutine'};
  send(meal);
  send(meal);
  send({type:'deliveryTip',category:'snacks',percent:30});
  const offers = ()=>deliveryProjection(owner,1).food.offers;
  const snack = offers().find(offer=>offer.category === 'snacks');
  assert(snack);
  const beforeCash = owner.cash;
  const result = send({type:'orderFood',itemId:snack.item.id},{random(){assert.fail('Snack cannot be refused');}});
  assert.equal(result.snack.id,snack.item.id);
  assert.equal(result.amount,snack.once.total);
  assert.equal(owner.cash,beforeCash-snack.once.total);
  assert.equal(owner.delivery.zeroTipOrders,2);
  assert.equal(offers().find(offer=>offer.item.id === meal.itemId).once.risk,0.5);
  let draws = 0;
  assert.equal(send(meal,{random(){draws++;return 0.49;}}).refused,true);
  assert.deepEqual([draws,owner.delivery.zeroTipOrders,owner.minutes],[1,3,3360]);
});

test('E003 one pending e-scooter blocks a second Prime model with no duplicate spend and arrival becomes owned',()=>{
  const g = game(3,{home:'gated'});
  g.at('best');
  g.quote({type:'buyPhone',itemId:'fewster-smart'});
  const order = itemId=>({type:'orderPackage',itemId,channel:'phone'});
  const before = g.player();
  const paid = g.quote(order('e-scooter')).amount;
  assert.equal(g.player().cash,before.cash-paid);
  for (const item of ['e-scooter','bulk-e-scooter']) {
    const rejected = g.quote(order(item),{ok:false});
    assert.match(rejected.message,/already own or ordered/i);
  }
  assert.deepEqual(g.owner.delivery.packages.map(item=>item.itemId),['e-scooter']);
  assert.equal(g.player().cash,before.cash-paid);
  g.next();
  assert.deepEqual(g.owner.delivery.packages,[]);
  assert.equal(g.player().transport.scooter?.id,'e-scooter');
  assert.match(g.quote(order('bulk-e-scooter'),{ok:false}).message,/already own or ordered/i);
});

test('E004 the old lease can be prepaid twice after signing a move and the new contract gets its own calendar',()=>{
  const owner = resident('slum',400000);
  owner.location = 'gated';
  const move = scheduleLease(owner,3,'gated',base=>Math.round(base*1.05));
  assert.deepEqual(move,{ok:true,amount:136500,move:{home:'gated',rent:136500,moveWeek:4,dueWeek:8}});
  owner.location = owner.home;
  assert.deepEqual(prepayRent(owner,3),{ok:true,amount:112000,rent:112000,overdue:0,nextDueWeek:8});
  assert.deepEqual(prepayRent(owner,3),{ok:true,amount:112000,rent:112000,overdue:0,nextDueWeek:12});
  assert.deepEqual(settleHousing(owner,3),{rentDue:0,rentPaid:0,evicted:false});
  assert.equal(owner.cash,39500);
  const restored = saved(owner);
  activateLease(restored,4);
  const next = housingProjection(restored,4,false,base=>Math.round(base*0.9));
  assert.equal(restored.home,'gated');
  assert.deepEqual([next.rent,next.dueWeek,next.move,restored.cash],[136500,8,undefined,39500]);
  assert.equal(housingProjection(restored,4).prepay.rent,136500);
});

test('E005 an already-paid move the next week averts eviction on the deadline without forgiving the old debt',()=>{
  const owner = resident('slum',130000);
  Object.assign(owner.housing,{dueWeek:12,arrears:85321,currentDebt:85321,deadline:11});
  owner.location = 'gated';
  const move = scheduleLease(owner,10,'gated');
  assert.equal(move.amount,130000);
  const control = saved(owner);
  delete control.housing.move;
  assert.equal(settleHousing(control,11).evicted,true);
  assert.equal(control.home,'west-park');
  assert.deepEqual(settleHousing(owner,11),{rentDue:0,rentPaid:0,evicted:false});
  assert.equal(owner.home,'slum');
  assert.equal(owner.housing.currentDebt,85321);
  activateLease(owner,12);
  assert.deepEqual([owner.home,owner.housing.arrears,owner.housing.currentDebt,owner.housing.deadline,owner.cash],
    ['gated',85321,0,null,0]);
});

test('E006 a consigned appliance under severe deflation retains the Pawn 55% catalog resale floor',()=>{
  const owner = resident('gated',0);
  owner.location = 'pawn';
  const item = catalog('wally').find(product=>product.id === 'wally-mini-fridge');
  storeAppliance(owner,item,{id:31,paidPrice:item.price});
  const market = initialPawnMarket();
  const deflation = {percent:-25,price:base=>Math.round(base*0.75)};
  preparePawnWeek(market,[owner],1,3,deflation);
  assert.equal(runPawnAction(owner,market,{type:'sellAppliance',copy:31},1,deflation).amount,2929);
  const consigned = market.listings.find(listing=>listing.item.id === item.id && listing.expiresWeek === null);
  assert.equal(consigned.price,null);
  preparePawnWeek(market,[owner],2,3,deflation);
  assert.deepEqual([consigned.price,consigned.version],[5225,1]);
  assert.equal(pawnProjection(owner,market,2).listings.find(listing=>listing.id === consigned.id).price,5225);
});

test('E007 a pawn expiry prices the public item one cent above the retained payoff when it exceeds resale',()=>{
  const owner = resident('gated',0);
  owner.location = 'pawn';
  const item = catalog('wally').find(product=>product.id === 'wally-mini-fridge');
  storeAppliance(owner,item,{id:31,paidPrice:15000});
  const market = initialPawnMarket();
  preparePawnWeek(market,[owner],1,3);
  assert.equal(runPawnAction(owner,market,{type:'pawnAppliance',copy:31},1,{percent:30}).amount,4500);
  const [ticket] = pawnProjection(owner,market,1).tickets;
  assert.deepEqual([ticket.payoff,ticket.dueWeek],[6300,5]);
  preparePawnWeek(market,[owner],5,3);
  assert.equal(pawnProjection(owner,market,5).tickets.length,1);
  preparePawnWeek(market,[owner],6,3);
  const view = pawnProjection(owner,market,6);
  assert.deepEqual(view.tickets,[]);
  assert.match(view.notices[0],/pawn ticket expired/i);
  const listing = market.listings.find(listing=>listing.item.id === item.id && listing.expiresWeek === null);
  assert.equal(listing.price,6301);
  preparePawnWeek(market,[owner],6,3);
  assert.equal(market.listings.filter(candidate=>candidate.item.id === item.id && candidate.expiresWeek === null).length,1);
});

test('E008 opposite exchange shocks preserve the prior close and cap individual quotes at the allowed range',()=>{
  const prior = prepareQuotes(3,1);
  const quotes = prepareQuotes(3,2,prior,venue=>venue === 'leaky' ? -200 : venue === 'techno' ? 500 : 0);
  const baseline = prepareQuotes(3,2,prior);
  assert.deepEqual([quotes.prices.LEAK,quotes.prices.TECH],[100,38000]);
  assert.deepEqual(quotes.previousPrices,prior.prices);
  assert.deepEqual([prior.prices.LEAK,prior.prices.TECH],[5500,9500]);
  for (const {ticker} of listedStocks.slice(2)) assert.equal(quotes.prices[ticker],baseline.prices[ticker]);
  assert.equal(prepareQuotes(3,2,quotes,()=>assert.fail('Same week already prepared')),quotes);
});

test('E009 a 0.25% savings yield rounds a half-cent up and does not post twice after reload',()=>{
  const low = {...newBankAccount(),savings:199};
  let exact = {...newBankAccount(),savings:200};
  assert.equal(prepareBankAccount(low,2).savingsInterest,0);
  const result = prepareBankAccount(exact,2);
  assert.equal(result.savingsInterest,1);
  assert.deepEqual(result.notices,['Savings earned $0.01 in interest.']);
  assert.deepEqual([low.savings,exact.savings],[199,201]);
  exact = saved(exact);
  assert.equal(prepareBankAccount(exact,2).savingsInterest,0);
  assert.equal(exact.savings,201);
  assert.equal(prepareBankAccount(exact,3).savingsInterest,1);
  assert.equal(exact.savings,202);
});

test('E010 underwriting crosses either exact wage or income boundary and floors the deflated upper rate',()=>{
  const results = [[1099,14999],[1100,14999],[1099,15000],[1799,34999],[1800,34999],[1799,35000]];
  assert.deepEqual(results.map(([wage,income])=>{
    const {limit,rate} = loanOffer(wage,income);
    return [limit,rate];
  }),[[10000,8],[25000,5],[25000,5],[25000,5],[50000,3],[50000,3]]);
  const market = {kind:'deflation',severity:'Severe'};
  assert.deepEqual([loanOffer(1099,14999,market).rate,loanOffer(1100,14999,market).rate,loanOffer(1800,0,market).rate],[5,2,2]);
});

test('E011 winning one-cent dice and slots round gross independently and settle the signed net once',()=>{
  const g = game(6);
  g.at('casino');
  const before = g.player();
  const dice = g.quote({type:'casinoWager',game:'dice',amount:1});
  assert.equal(dice.payout,2);
  const slots = g.quote({type:'casinoWager',game:'slots',amount:1});
  assert.equal(slots.payout,5);
  const after = g.player();
  assert.deepEqual([dice.amount,slots.amount,after.cash,after.minutes],[1,1,before.cash+5,before.minutes-240]);
  assert.deepEqual(after.ledger.casino,{staked:2,net:5,plays:2});
  g.next();
  assert.deepEqual(g.player().recap.casino,{staked:2,net:5,plays:2});
});

test('E012 mixed drinks share alcohol dose escalation and the first drink next week returns to base effect',()=>{
  const g = game();
  g.at('liquor');
  g.owner.health = 90;
  const ids = ['hops-pilsner','hops-red','hops-whisky','hops-ipa'];
  const health = ids.map(item=>{
    g.quote({type:'buy',item});
    return g.player().health;
  });
  assert.deepEqual(health,[89,87,82,78]);
  assert.equal(g.owner.retail.weekly.alcoholDoses,4);
  g.next();
  g.at('liquor');
  const before = g.player().health;
  g.quote({type:'buy',item:'hops-pilsner'});
  assert.equal(g.player().health,before-1);
  assert.equal(g.owner.retail.weekly.alcoholDoses,1);
});

test('E013 a purchased Accounting book discounts future levels exactly once, preserving prior study and tuition',()=>{
  const g = game();
  const course = 'book-accounting';
  const study = {type:'studyCourse',course};
  const row = ()=>g.player().education.courses.find(offer=>offer.id === course);
  g.at('uni');
  const first = g.player();
  assert.deepEqual([row().minutes,row().progress,row().price],[480,0,6000]);
  assert.equal(g.quote(study).amount,6000);
  assert.deepEqual([row().minutes,row().progress,row().price,g.player().minutes],[480,1,0,first.minutes-480]);
  g.at('library');
  const beforeBook = g.player();
  assert.equal(g.quote({type:'buy',item:'book-accounting'}).amount,1800);
  const withBook = g.player();
  assert.equal(withBook.minutes,beforeBook.minutes-120);
  assert.match(g.quote({type:'buy',item:'book-accounting'},{ok:false}).message,/already studied/i);
  assert.deepEqual([g.player().cash,g.player().minutes],[withBook.cash,withBook.minutes]);
  g.at('uni');
  assert.deepEqual([row().minutes,row().progress,row().price],[420,1,0]);
  assert.equal(g.quote(study).amount,0);
  assert.equal(g.player().minutes,withBook.minutes-420);
  g.next();
  assert.equal(g.player().recap.bookMinutesSaved,60);
  assert.equal(g.player().recap.tuition,6000);
});

test('E014 dietician at Health 79 and 80 charges for its distinct advice while only a doctor treats damage',()=>{
  const g = game();
  g.at('hospital');
  g.owner.health = 79;
  g.owner.lastingDamage = 10;
  const before = g.player();
  const advice = g.quote({type:'medicalVisit',treatment:'dietician'});
  assert.equal(advice.amount,2000);
  assert.match(advice.consultation.details[0],/choose healthier meals/i);
  assert.deepEqual([g.player().health,g.owner.lastingDamage,g.player().cash,g.player().minutes],
    [79,10,before.cash-2000,before.minutes-120]);
  g.owner.health = 80;
  assert.match(g.quote({type:'medicalVisit',treatment:'dietician'}).consultation.details[0],/diet is going well/i);
  assert.equal(g.player().ledger.doctorTreatment,undefined);
  const medical = g.player().services.medical;
  assert.equal(g.quote({type:'medicalVisit',treatment:'doctor'}).amount,4000);
  const after = g.player();
  assert.deepEqual([after.health,g.owner.lastingDamage,after.cash,after.minutes],
    [100,0,before.cash-8000,before.minutes-240-medical.doctor.minutes]);
  assert.deepEqual(after.ledger.doctorTreatment,{paid:4000,restored:20,clearedDamage:10});
});

test('E015 skipped bills catch up once with loan interest and amount due capped at twice principal',()=>{
  const bank = {...newBankAccount(),lastPreparedWeek:4,loan:{principal:10000,balance:19999,rate:8,nextDueWeek:5,
    dueAmount:17000,billWeek:1,lastSettledWeek:1}};
  const owner = {cash:99,bank:saved(bank)};
  assert.equal(prepareBankAccount(owner.bank,13,{kind:'deflation',severity:'Severe'}).loanInterest,1);
  const loan = owner.bank.loan;
  assert.deepEqual([loan.balance,loan.dueAmount,loan.rate,loan.billWeek,loan.nextDueWeek],[20000,20000,8,13,17]);
  assert.equal(prepareBankAccount(owner.bank,13).loanInterest,0);
  assert.equal(settleBankLoan(owner,13).amount,99);
  assert.deepEqual([owner.cash,loan.balance,loan.dueAmount],[0,19901,19901]);
  assert.equal(prepareBankAccount(owner.bank,17).loanInterest,99);
  assert.deepEqual([loan.balance,loan.dueAmount,loan.nextDueWeek],[20000,20000,21]);
});
