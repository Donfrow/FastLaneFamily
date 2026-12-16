import assert from 'node:assert/strict';
import test from 'node:test';
import {setTimeout as pause} from 'node:timers/promises';
import {openRooms} from '../../apps/server/rooms.mjs';
import {apply,beginWeek,projectPlayer} from '../../packages/game-core/index.ts';
import {tripProgress} from '../../packages/game-core/travel-redirect.ts';
import {openBrowser} from './browser.mjs';
import {openSeededLan} from './seeded-lan.mjs';

const button = (scope,name)=>scope.getByRole('button',{name,exact:true});
const dialog = (page,name)=>page.getByRole('dialog',{name,exact:true});

function savedGame(options) {
  const rooms = openRooms(':memory:',{grace:30000,briefing:300,changed:()=>{}});
  const now = Date.now();
  const {room,token:host} = rooms.create({capacity:2,mode:'simultaneous',seed:42,startingCash:800000,...options},now);
  const tokens = ['QA Archive Owner','QA Archive Peer'].map(name=>{
    const {token,seat} = rooms.join(room,name,undefined,now);
    rooms.setPresence(room,seat,true,now);
    return token;
  });
  rooms.start(room,now);
  room.match = beginWeek(room.match);
  room.briefingUntil = null;
  let sequence = 0;
  const send = (action,seat=1)=>{
    const command = {id:`seeded-boundary-${++sequence}`,seat,week:room.match.week,
      quoteVersion:room.match.seats[seat-1].version,...action};
    const result = apply(room.match,command,now);
    assert(result.receipt.ok,result.receipt.message);
    room.match = result.state;
    return {receipt:result.receipt,command};
  };
  const next = prepare=>{
    send({type:'endWeek'});
    send({type:'endWeek'},2);
    prepare?.(room.match);
    room.match = beginWeek(room.match);
  };
  return {room,tokens,host,send,next,at(place){room.match.seats[0].location=place;},
    player(){return projectPlayer(room.match,1);}};
}

async function throughBrowser(fixture,run) {
  const server = await openSeededLan(fixture.room);
  let browser;
  try {
    browser = await openBrowser();
    const [owner,peer,host] = await Promise.all([...fixture.tokens,fixture.host].map(async token=>{
      const page = await browser.newPage({baseURL:server.baseURL,viewport:{width:1366,height:768},reducedMotion:'reduce'});
      page.setDefaultTimeout(9000);
      await page.context().addCookies([{url:server.baseURL,name:'flf_session',value:`${fixture.room.code}.${token}`,httpOnly:true}]);
      await page.goto('/network');
      return page;
    }));
    await button(owner,'End Week').waitFor();
    await run({owner,peer,host,server});
  } finally {
    try { await browser?.close(); } finally { await server.close(); }
  }
}

async function session(page) {
  const response = await page.request.get('/api/session');
  assert(response.ok());
  return (await response.json()).snapshot;
}

async function dismissNotices(page) {
  for (const name of ['Dismiss weekend','Dismiss hours notice','Dismiss housing notice','Dismiss delivery notice','Dismiss employment update']) {
    const control = button(page,name);
    if (await control.isVisible()) await control.click();
  }
}

async function enterHere(page,district,venue) {
  await dismissNotices(page);
  await page.getByRole('combobox',{name:'Map view'}).selectOption({label:district});
  await button(page,venue).click();
  const panel=page.getByRole('region',{name:venue+' venue',exact:true});
  await panel.waitFor();
  if (await button(panel,'Dismiss greeting').isVisible()) await button(panel,'Dismiss greeting').click();
  return panel;
}

async function sendCommand(page,server,command) {
  const response=await page.request.post('/api/action',{headers:{Origin:server.baseURL},data:{command}});
  assert(response.ok(),await response.text());
  return response.json();
}

async function bankAtCurrentLocation(page) {
  const panel=await enterHere(page,'Main Street','Trusty Dollars Bank');
  await button(panel,'Stock Exchange').click();
  return panel;
}

test('a week opened at zero after prepaid delivery keeps home openable until explicit End Week',{timeout:50_000},async()=>{
  const fixture = savedGame({home:'gated'});
  fixture.at('best');
  fixture.send({type:'buyPhone',itemId:'fewster-smart'});
  fixture.at('gated');
  fixture.send({type:'deliveryTip',category:'meals',percent:30});
  fixture.send({type:'scheduleFood',itemId:'garden-poutine'});
  // The hunger penalty leaves 60 minutes after carryover, all of which the prepaid delivery uses.
  fixture.next(match=>{match.seats[0].actionCarryover=3180;});
  assert.equal(fixture.player().minutes,0);
  assert.equal(fixture.player().ledger.meals.length,1);

  await throughBrowser(fixture,async({owner,peer})=>{
    const panel = await enterHere(owner,'Campus & Civic','Gated Community Apartments');
    const before = (await session(owner)).player;
    await button(panel,'Pay Rent').click();
    await button(panel.getByRole('complementary',{name:'Pay Rent',exact:true}),'Pay rent in advance').click();
    await button(dialog(owner,'Review advance rent'),'Confirm advance rent').click();
    await panel.getByText(/paid.*\$1300\.00/i).first().waitFor();
    await button(panel,'Close venue').click();
    await panel.waitFor({state:'hidden'});
    const closed = await session(owner);
    assert.equal(closed.game.week,2);
    assert.deepEqual([closed.player.phase,closed.player.minutes,closed.player.cash],
      ['playing',0,before.cash-130000]);
    assert.equal(closed.player.housing.dueWeek,8);
    await button(owner,'Gated Community Apartments').click();
    await panel.waitFor();
    await button(owner,'End Week').click();
    await owner.waitForFunction(async()=>{
      const {snapshot} = await (await fetch('/api/session')).json();
      return snapshot.player?.phase === 'finished';
    });
    assert.equal((await session(peer)).player.phase,'playing');
    assert.equal((await session(owner)).player.recap.meals,1);
  });
});

test('C035 an old arrears review cannot affect the new bill; the current map review pays exact amounts',{timeout:50_000},async()=>{
  const fixture=savedGame({home:'gated'});
  fixture.at('best');
  fixture.send({type:'buy',item:'best-laptop'});
  while (fixture.room.match.week<4) fixture.next();
  const lease=fixture.room.match.seats[0].housing;
  Object.assign(lease,{arrears:10000,currentDebt:0});
  const earlier=fixture.player();
  assert.equal(earlier.housing.arrears,10000);
  fixture.room.match.seats[0].cash=0;
  fixture.next();
  fixture.at('gated');
  fixture.room.match.seats[0].cash=120000;
  await throughBrowser(fixture,async({owner,server})=>{
    const before=(await session(owner)).player;
    assert(before.housing.arrears>earlier.housing.arrears);
    const stale=await sendCommand(owner,server,{type:'payRentArrears',id:'old-arrears-review',seat:1,
      week:fixture.room.match.week,quoteVersion:earlier.version,amount:earlier.housing.arrears});
    assert.equal(stale.receipt.ok,false);
    assert.match(stale.receipt.message,/housing quote changed/i);
    assert.deepEqual([stale.snapshot.player.cash,stale.snapshot.player.housing.arrears],[before.cash,before.housing.arrears]);
    const panel=await enterHere(owner,'Campus & Civic','Gated Community Apartments');
    await panel.getByRole('button',{name:/^Use .*Laptop/}).click();
    await button(panel,'Online Payments').click();
    const payments=dialog(owner,'Online Payments');
    await payments.getByLabel('Payment amount ($)').fill('35.25');
    await button(payments,'Pay arrears').click();
    const review=dialog(owner,'Review arrears payment');
    const remaining=before.housing.arrears-3525;
    await review.getByText('$35.25',{exact:true}).waitFor();
    await review.getByText('$'+(remaining/100).toFixed(2),{exact:true}).waitFor();
    await button(review,'Confirm arrears payment').click();
    await payments.getByText('Rent arrears $'+(remaining/100).toFixed(2),{exact:true}).waitFor();
    const after=(await session(owner)).player;
    assert.deepEqual([after.cash,after.housing.arrears,after.ledger.arrearsPaid],[before.cash-3525,remaining,3525]);
  });
});

test('C037 rejects a stock order one cent short, then buys exactly one share after withdrawing the cent',{timeout:50_000},async()=>{
  const fixture=savedGame({startingCash:5500});
  fixture.at('bank');
  fixture.send({type:'depositSavings',amount:1});
  await throughBrowser(fixture,async({owner,server})=>{
    const before=(await session(owner)).player;
    const current=stock=>stock.bank.stocks.find(entry=>entry.ticker==='LEAK');
    assert.deepEqual([before.cash,current(before).quote],[5499,5500]);
    const rejected=await sendCommand(owner,server,{type:'buyShares',id:'one-cent-short',seat:1,
      week:fixture.room.match.week,quoteVersion:before.version,ticker:'LEAK',quantity:1});
    assert.equal(rejected.receipt.ok,false);
    assert.deepEqual([rejected.snapshot.player.cash,current(rejected.snapshot.player).shares,current(rejected.snapshot.player).basis],[5499,0,0]);
    const saved=await sendCommand(owner,server,{type:'withdrawSavings',id:'one-cent-withdrawal',seat:1,
      week:fixture.room.match.week,quoteVersion:before.version,amount:1});
    assert.equal(saved.receipt.amount,1);
    await owner.reload();
    const panel=await bankAtCurrentLocation(owner);
    await panel.locator('[data-stock="LEAK"]').click();
    await panel.getByLabel('Share quantity').fill('1');
    await button(panel,'Buy shares').click();
    const review=dialog(owner,'Review share purchase');
    await review.getByText('$55.00',{exact:true}).first().waitFor();
    await button(review,'Confirm buy shares').click();
    await panel.getByText('Shares owned 1',{exact:true}).waitFor();
    await button(panel,'Your holdings').click();
    await panel.locator('[data-holding="LEAK"]').getByText('$55.00',{exact:true}).first().waitFor();
    const after=(await session(owner)).player;
    assert.deepEqual([after.cash,current(after).shares,current(after).basis],[0,1,5500]);
  });
});

test('C038 partial stock sale keeps the fractional average basis after a browser reload',{timeout:50_000},async()=>{
  const fixture=savedGame({seed:7});
  fixture.at('bank');
  assert.equal(fixture.send({type:'buyShares',ticker:'LEAK',quantity:1}).receipt.amount,5500);
  fixture.next();
  fixture.at('bank');
  assert.equal(fixture.send({type:'buyShares',ticker:'LEAK',quantity:1}).receipt.amount,5373);
  await throughBrowser(fixture,async({owner})=>{
    const before=(await session(owner)).player;
    const panel=await bankAtCurrentLocation(owner);
    await panel.locator('[data-stock="LEAK"]').click();
    await panel.getByText('Cost basis $108.73',{exact:true}).waitFor();
    await panel.getByLabel('Share quantity').fill('1');
    await button(panel,'Sell shares').click();
    const review=dialog(owner,'Review share sale');
    await review.getByText('$53.73',{exact:true}).first().waitFor();
    await button(review,'Confirm sell shares').click();
    await panel.getByText('Cost basis $54.36',{exact:true}).waitFor();
    await owner.reload();
    const fresh=await bankAtCurrentLocation(owner);
    await button(fresh,'Your holdings').click();
    const holding=fresh.locator('[data-holding="LEAK"]');
    await holding.getByText('1 share',{exact:true}).waitFor();
    await holding.getByText('$54.36',{exact:true}).waitFor();
    const after=(await session(owner)).player;
    assert.equal(after.cash,before.cash+5373);
    assert.equal(after.bank.stocks.find(entry=>entry.ticker==='LEAK').basis,5436);
  });
});

test('C039 two reviewed copies of one Pawn listing result in one owner and one debit',{timeout:50_000},async()=>{
  const fixture=savedGame();
  fixture.at('best');
  fixture.send({type:'buy',item:'best-fridge'});
  fixture.at('pawn');
  const sold=fixture.player().food.appliances.find(copy=>copy.item.id==='best-fridge');
  fixture.send({type:'sellAppliance',copy:sold.id});
  fixture.next();
  fixture.at('pawn');
  fixture.room.match.seats[1].location='pawn';
  const listing=fixture.player().pawn.listings.find(entry=>entry.item.id==='best-fridge');
  assert(listing);
  await throughBrowser(fixture,async({owner,peer,server})=>{
    const before=await Promise.all([owner,peer].map(async page=>(await session(page)).player));
    const offers=await Promise.all([owner,peer].map(async page=>{
      const panel=await enterHere(page,'West End','Pawn Again');
      await button(panel,'Buy').click();
      await panel.locator(`[data-pawn-key="listing-${listing.id}"]`).click();
      await panel.locator('.pawn-details').getByText(/Pre-owned. Buy for/).waitFor();
      return panel.locator(`[data-pawn-offer="listing-${listing.id}"]`);
    }));
    await offers[0].click();
    await offers[0].waitFor({state:'hidden'});
    const result=await sendCommand(peer,server,{type:'buyPawn',id:'stale-used-listing',seat:2,
      week:fixture.room.match.week,quoteVersion:before[1].version,listing:listing.id,listingVersion:listing.version});
    assert.equal(result.receipt.ok,false);
    assert.match(result.receipt.message,/listing is no longer available/i);
    assert.deepEqual([result.snapshot.player.cash,result.snapshot.player.minutes],[before[1].cash,before[1].minutes]);
    const after=(await session(owner)).player;
    const won=after.food.appliances.filter(copy=>copy.item.id===listing.item.id);
    assert.equal(won.length,1);
    assert.equal(won[0].paidPrice,listing.price);
    assert.deepEqual([after.cash,after.minutes],[before[0].cash-listing.price,before[0].minutes]);
  });
});

test('the last $12 renews service while the next scheduled meal visibly skips without a debit',{timeout:50_000},async()=>{
  const fixture = savedGame({seed:1,home:'gated'});
  fixture.at('best');
  fixture.send({type:'buyPhone',itemId:'fewster-smart'});
  fixture.send({type:'deliveryTip',category:'meals',percent:30});
  fixture.send({type:'scheduleFood',itemId:'garden-poutine'});
  while (fixture.room.match.week<4) fixture.next();
  // Seed the last spendable cents in the quiet interval after settlement, before any automatic deductions.
  fixture.next(state=>{state.seats[0].cash=1200;});
  await throughBrowser(fixture,async ({owner,peer})=>{
    const notices = owner.getByRole('complementary',{name:'Delivery and phone notices',exact:true});
    await notices.getByText(/Phone plan renewed through Week 8.*Paid \$12\.00/).waitFor();
    await notices.getByText(/Weekly food delivery skipped.*retry next week/).waitFor();
    assert.equal(await peer.getByText(/Weekly food delivery skipped/).count(),0);
    const verify = async()=>{
      const {player} = await session(owner);
      assert.equal(player.cash,0);
      assert.equal(player.delivery.phone.dueWeek,9);
      assert.equal(player.delivery.food.schedule.dueWeek,6);
      assert.equal(player.ledger.phoneSpending,1200);
      assert.deepEqual(player.delivery.notices.map(({kind,amount,refund})=>[kind,amount??0,refund??0]),
        [['phone',1200,0],['food',0,0]]);
      return player.ledger;
    };
    const before = await verify();
    await owner.reload();
    await notices.getByText(/Weekly food delivery skipped.*retry next week/).waitFor();
    assert.deepEqual(await verify(),before);
    await dismissNotices(owner);
    await button(owner,'Phone').click();
    await button(dialog(owner,'Phone'),'Puber Eats').click();
    await dialog(owner,'Puber Eats').getByText(/Weekly order: Garden Salad Poutine.*Week 6/).waitFor();
  });
});

test('a moved household reloads one private spoilage entry and one package refund',{timeout:50_000},async()=>{
  const fixture = savedGame({});
  fixture.send({type:'setAutoEat',enabled:false});
  fixture.at('best');
  fixture.send({type:'buyPhone',itemId:'fewster-smart'});
  fixture.at('gated');
  fixture.send({type:'scheduleLease',home:'gated'});
  while (fixture.room.match.week<3) fixture.next();
  fixture.at('wally');
  fixture.send({type:'buy',item:'wally-box-dinner',quantity:2});
  const booked = fixture.send({type:'orderPackage',itemId:'wally-mini-fridge',channel:'phone'});
  assert.equal(booked.receipt.amount,12900);
  fixture.next();
  const moved = fixture.player();
  assert.equal(moved.scores.current.money,Math.floor(moved.scores.details.netWorth/2500));
  assert.equal(moved.ledger.packageDeliveryRefunds,12900);
  fixture.next();

  await throughBrowser(fixture,async ({owner,peer,host,server})=>{
    const recap = dialog(owner,'Previous Week Recap');
    async function openRecap(page) {
      await dismissNotices(page);
      await button(page,'Phone').click();
      await button(dialog(page,'Phone'),'Previous Week Recap').click();
    }
    const before = (await session(owner)).player;
    await openRecap(owner);
    await recap.getByText('Package refunds',{exact:true}).waitFor();
    assert.equal(await recap.getByText('Package refunds',{exact:true}).count(),1);
    await recap.getByText('Food spoiled',{exact:true}).waitFor();
    assert.equal(await recap.getByText('Food spoiled',{exact:true}).count(),1);
    assert.match(await recap.innerText(),/129\.00/);
    assert.match(await recap.innerText(),/Dinner In a Box/);
    assert.equal(await recap.getByText('Puber Eats refunds',{exact:true}).count(),0);
    await openRecap(peer);
    assert.equal(await dialog(peer,'Previous Week Recap').getByText('Package refunds',{exact:true}).count(),0);
    assert.doesNotMatch(JSON.stringify(await session(host)),/"(?:foodSpoiled|packageDeliveryRefunds|netWorth)"/);

    await owner.reload();
    await button(owner,'End Week').waitFor();
    await openRecap(owner);
    await recap.getByText('Food spoiled',{exact:true}).waitFor();
    const replay = await owner.request.post('/api/action',{headers:{Origin:server.baseURL},data:{command:booked.command}});
    assert.deepEqual((await replay.json()).receipt,JSON.parse(JSON.stringify(booked.receipt)));
    const after = (await session(owner)).player;
    assert.equal(after.cash,before.cash);
    assert.deepEqual(after.scores,before.scores);
    assert.deepEqual(after.recap,before.recap);
    assert.deepEqual(after.ledger,before.ledger);
  });
});

test('an evicted player sees current travel options at camp and a fresh road quote after walking out',{timeout:55_000},async()=>{
  const fixture = savedGame({seed:42,transportProfile:'wheels'});
  while (fixture.player().home!=='west-park' && fixture.room.match.week<14) {
    fixture.room.match.seats[0].cash = 0;
    fixture.next();
  }
  assert.equal(fixture.player().home,'west-park');
  assert.equal(fixture.player().location,'west-park');
  // Position the controller with an affordable service quote and a working handset at the already settled eviction boundary.
  fixture.room.match.seats[0].cash = 500000;
  if (!fixture.player().transport.scooter) {
    fixture.at('wally');
    fixture.send({type:'buy',item:'e-scooter'});
  }
  fixture.at('best');
  fixture.send({type:'buyPhone',itemId:'fewster-smart'});
  fixture.at('west-park');
  await throughBrowser(fixture,async ({owner})=>{
    await dismissNotices(owner);
    const before = (await session(owner)).player;
    assert.equal(before.location,'west-park');
    async function travelPhone() {
      await button(owner,'Phone').click();
      await button(dialog(owner,'Phone'),'Travel').click();
      return dialog(owner,'Travel');
    }
    const travel = await travelPhone();
    assert(await travel.locator('option[value="walk"]').isEnabled());
    assert(await travel.locator('option[value="bike"]').isEnabled());
    assert(await travel.locator('option[value="rideshare"]').isDisabled());
    assert(await travel.locator('option[value="scooter"]').isDisabled());
    assert.match(await travel.locator('option[value="chauffeur"]').textContent(),/\$1500\.00 per week/);
    const afterBrowse = (await session(owner)).player;
    assert.deepEqual([afterBrowse.location,afterBrowse.cash,afterBrowse.minutes,afterBrowse.version],
      [before.location,before.cash,before.minutes,before.version]);
    await button(travel,'Back to Phone').click();
    await button(dialog(owner,'Phone'),'Close Phone').click();

    await owner.getByRole('combobox',{name:'Map view'}).selectOption({label:'West End'});
    await button(owner,'Dollarish').click();
    const route = dialog(owner,'Travel review');
    await route.getByRole('radio',{name:'Walk',exact:true}).check();
    await button(route,'Confirm trip').click();
    const dollar = owner.getByRole('region',{name:'Dollarish venue',exact:true});
    await dollar.waitFor();
    const left = (await session(owner)).player;
    assert.equal(left.location,'dollar');
    assert.equal(left.cash,before.cash);
    assert(left.minutes<before.minutes);
    if (await button(dollar,'Dismiss greeting').isVisible()) await button(dollar,'Dismiss greeting').click();
    const onRoad = await travelPhone();
    assert(await onRoad.locator('option[value="rideshare"]').isEnabled());
    assert(await onRoad.locator('option[value="scooter"]').isEnabled());
    await onRoad.getByRole('combobox',{name:'Travel mode',exact:true}).selectOption('rideshare');
    await onRoad.getByText(/^Current mode Rideshare/).waitFor();
    await button(onRoad,'Back to Phone').click();
    await button(dialog(owner,'Phone'),'Close Phone').click();
    await button(dollar,'Close venue').click();
    await dollar.waitFor({state:'hidden'});
    await button(owner,'Slum Lord Apartments').click();
    await route.getByRole('radio',{name:'Rideshare',exact:true}).waitFor();
    assert(await route.getByRole('radio',{name:'Rideshare',exact:true}).isChecked());
    assert(await button(route,'Confirm trip').isEnabled());
    await button(route,'Cancel').click();
    assert.equal((await session(owner)).player.cash,before.cash);
  });
});

test('host and TV show End of Week when a player spends their last minutes at a venue',{timeout:35_000},async()=>{
  const fixture = savedGame({});
  fixture.at('hospital');
  fixture.room.match.seats[0].minutes = 30;
  await throughBrowser(fixture,async ({owner,peer,host})=>{
    await button(host,'Enable TV display').click();
    const opened = host.context().waitForEvent('page');
    await host.getByRole('link',{name:'Open TV display',exact:true}).click();
    const screen = await opened;
    const row = page=>page.locator('.room-roster [data-seat="1"]');
    const location = page=>row(page).locator('[data-public-location]');
    await location(screen).getByText('Please Wait General',{exact:true}).waitFor();
    const venue = await enterHere(owner,'Campus & Civic','Please Wait General');
    await button(venue,'See doctor').click();
    for (const page of [host,screen]) {
      await location(page).getByText('End of Week',{exact:true}).waitFor();
      await row(page).getByText('Out of time',{exact:true}).waitFor();
      await page.locator('[data-pawn="1"] .public-pawn-end').getByText('END',{exact:true}).waitFor();
      assert.equal(await page.locator('[data-pawn="2"] .public-pawn-end').count(),0);
    }
    assert(await venue.isVisible());
    await button(screen,'Hide players').click();
    assert(await screen.locator('[data-pawn="1"] .public-pawn-end').isVisible());
    await button(venue,'Close venue').click();
    await row(host).getByText('Finished',{exact:true}).waitFor();
    await button(peer,'End Week').click();
    await screen.locator('[data-pawn="1"] .public-pawn-end').waitFor({state:'detached'});
  });
});

test('host and TV show the same named stop and preserve the other seat’s active route after interruption',{
  timeout:55_000,
},async()=>{
  const fixture = savedGame({});
  await throughBrowser(fixture,async ({owner,peer,host})=>{
    await button(host,'Enable TV display').click();
    const opened = host.context().waitForEvent('page');
    await host.getByRole('link',{name:'Open TV display',exact:true}).click();
    const screen = await opened;
    await screen.locator('.room-roster [data-seat="1"] [data-public-location]').waitFor();
    const location = (page,seat)=>page.locator(`.room-roster [data-seat="${seat}"] [data-public-location]`);
    for (const page of [host,screen]) {
      assert.equal(await location(page,1).textContent(),await location(page,2).textContent());
    }
    for (const viewport of [{width:1280,height:720},{width:1920,height:1080}]) {
      await screen.setViewportSize(viewport);
      for (const seat of [1,2]) {
        assert(await screen.locator(`.room-roster [data-seat="${seat}"] strong`).isVisible());
        const box = await location(screen,seat).boundingBox();
        assert(box && box.x>=0 && box.x+box.width<=viewport.width && box.y+box.height<=viewport.height);
      }
    }
    for (const [page,district,destination] of [[owner,'Retail Park','Wallymart'],[peer,'Industrial','Fulfillment Centre #4']]) {
      await page.getByRole('combobox',{name:'Map view'}).selectOption({label:district});
      await button(page,destination).click();
      await dialog(page,'Travel review').getByRole('radio',{name:'Walk',exact:true}).check();
    }
    const started = owner.waitForResponse(response=>new URL(response.url()).pathname==='/api/action' &&
      response.request().postDataJSON()?.command?.type==='travel');
    await Promise.all([owner,peer].map(page=>button(dialog(page,'Travel review'),'Confirm trip').click()));
    const trip = (await (await started).json()).snapshot.player.trip;
    const point = trip.nodes.indexOf('dollar');
    assert.equal(point,1);
    const duration = trip.endsAt-trip.startedAt;
    const boundary = trip.startedAt + duration*(trip.weights[0]+trip.weights[1]*0.15)/trip.covered;
    await pause(Math.max(0,boundary-Date.now()));
    assert.equal(tripProgress(trip,Date.now()).lastNode,'dollar');
    await button(owner,'Interrupt trip').click();
    const stopped = await session(owner);
    assert.equal(stopped.player.location,'dollar');
    assert.equal(stopped.player.trip,undefined);
    assert.equal((await session(peer)).player.trip.destination,'warehouse');
    for (const page of [host,screen]) {
      await location(page,1).filter({hasText:/^Dollarish$/}).waitFor();
      assert.equal(await page.locator('path[data-public-route="1"]').count(),0);
      await page.locator('path[data-public-route="2"]').waitFor();
      assert.equal(await location(page,2).count(),0);
      assert.equal(await page.locator('[data-pawn="1"]').getAttribute('title'),'QA Archive Owner');
    }
    const publicState = (await (await screen.request.get('/api/display')).json()).snapshot;
    const hostState = await session(host);
    assert.equal(publicState.revision,hostState.revision);
    assert.deepEqual(publicState.game.seats,hostState.game.seats);
  });
});
