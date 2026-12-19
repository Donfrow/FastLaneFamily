import assert from 'node:assert/strict';
import { spawn } from 'node:child_process';
import { once } from 'node:events';
import { mkdir, mkdtemp, realpath, rm } from 'node:fs/promises';
import { createServer } from 'node:net';
import { tmpdir } from 'node:os';
import { dirname, join } from 'node:path';
import { DatabaseSync } from 'node:sqlite';
import test from 'node:test';
import { setTimeout as pause } from 'node:timers/promises';
import { WebSocket } from 'ws';
import { travelQuote } from '../../packages/game-core/index.ts';

async function availablePort() {
  const probe = createServer().listen(0, '127.0.0.1');
  await once(probe, 'listening');
  const { port } = probe.address();
  await new Promise((done, fail) => probe.close(error => error ? fail(error) : done()));
  return port;
}

async function waitFor(check) {
  const start = Date.now();
  while (Date.now() - start < 8000) {
    const result = await check();
    if (result) return result;
    await pause(40);
  }
  throw new Error('Timed out waiting for the room state.');
}

function client(url, cookies = new Map()) {
  const headers = () => ({ Origin: url, Cookie: [...cookies].map(([key, value]) => key + '=' + value).join('; ') });
  const post = (path,value)=>fetch(url+path,{
    method:'POST',headers:{...headers(),'Content-Type':'application/json'},body:JSON.stringify(value),
  });
  return {
    async request(path, value, status = 200) {
      const response = value === undefined ? await fetch(url+path,{headers:headers()}) : await post(path,value);
      const data = await response.json();
      if (Array.isArray(status)) assert(status.includes(response.status), path + ' ' + response.status);
      else assert.equal(response.status, status, path + ' ' + JSON.stringify(data));
      for (const line of response.headers.getSetCookie()) {
        const first = line.split(';')[0];
        const index = first.indexOf('=');
        const key = first.slice(0, index);
        const token = first.slice(index + 1);
        if (token) cookies.set(key, token);
        else cookies.delete(key);
      }
      return data;
    },
    async discardReply(path,value) {
      const response = await post(path,value);
      assert.equal(response.status,200);
      await response.body.cancel();
    },
    async session() { return (await this.request('/api/session')).snapshot; },
    displayOnly() { return client(url,new Map([['flf_display',cookies.get('flf_display')]])); },
    async live() {
      const socket = new WebSocket(url.replace('http:', 'ws:') + '/live', { headers: headers() });
      const messages = [];
      socket.on('message', value => messages.push(JSON.parse(String(value))));
      await once(socket, 'open');
      return { socket, messages };
    },
  };
}

test('SQLite retains room scopes, pending travel and receipts across restart and isolated restore', { timeout: 50_000 }, async () => {
  const temp = await realpath(tmpdir());
  const data = await realpath(await mkdtemp(join(temp, 'fastlanefamily-protocol-')));
  assert.equal(dirname(data),temp);
  const port = await availablePort();
  const url = 'http://127.0.0.1:' + port;
  let server;
  const sockets = [];
  async function start(directory = data) {
    server = spawn(process.execPath, ['apps/server/index.mjs'], {
      env: { ...process.env, FASTLANE_DATA: directory, FASTLANE_PORT: String(port), FASTLANE_GRACE_MS: '1500', FASTLANE_BRIEFING_MS: '300' },
      stdio: ['ignore', 'pipe', 'inherit'],
    });
    await waitFor(() => fetch(url + '/healthz').then(response => response.ok).catch(() => false));
  }
  async function stop() {
    if (!server || server.exitCode !== null || server.signalCode !== null) return;
    const done = once(server, 'exit');
    server.kill();
    await done;
  }
  try {
    await start();
    const host = client(url);
    const one = client(url);
    const two = client(url);
    const three = client(url);
    const stranger = client(url);
    const created = await host.request('/api/rooms', { capacity: 3 }, 201);
    const { code } = created.snapshot;
    assert.equal(created.snapshot.role, 'host');
    assert.equal('seat' in created.snapshot, false);
    assert.equal('player' in created.snapshot, false);
    await stranger.request('/api/admission', { code: 'ZZZZZZ' }, 404);
    await stranger.request('/api/join', { code, name: 'Invalid', portrait: 'unknown' }, 400);
    for (const [controller, name, portrait] of [[one, 'Ada', 'cali'], [two, 'Sam', 'beanie'], [three, 'Sam', 'brad']]) {
      await controller.request('/api/join', { code, name, portrait }, 201);
      sockets.push(await controller.live());
    }
    await stranger.request('/api/join', { code, name: 'Extra' }, 409);
    let publicFeed = await host.live();
    sockets.push(publicFeed);
    await host.request('/api/host/start', {});
    await one.request('/api/host/kick', { seat: 2, week: 1 }, 403);
    await one.request('/api/host/display', {}, 403);
    await host.request('/api/display', undefined, 401);
    await host.request('/api/host/display', {});
    const display = host.displayOnly();
    const tv = (await display.request('/api/display')).snapshot;
    assert.equal(tv.role, 'display');
    assert.equal(tv.code, code);
    assert.doesNotMatch(JSON.stringify(tv), /"pending"|"cash"|"minutes"|"receipt"|"player"/);
    await display.request('/api/session', undefined, 401);
    await display.request('/api/host/kick', {seat:2,week:1}, 401);
    await host.request('/api/action', { command: {} }, 403);
    const active = await waitFor(async () => {
      const view = await one.session();
      return view.game.phase === 'active' ? view : null;
    });
    const quote = travelQuote(active.player, active.game.town, 'poutine', 'rideshare');
    assert.equal(quote.fare, 1430);
    const travel = { id: 'trip-restart', type: 'travel', seat: 1, week: 1, destination: 'poutine', mode: 'rideshare', quoteVersion: quote.version };
    const started = await one.request('/api/action', { command: travel });
    assert(started.receipt.ok);
    assert(started.snapshot.player.trip);
    const firstTrip = started.snapshot.player.trip;
    const hold = await one.request('/api/action',{command:{type:'reviewRedirect',id:'held-restart',seat:1,week:1,
      destination:'corner',tripId:firstTrip.id,routeRevision:firstTrip.routeRevision ?? 0}});
    assert(hold.receipt.ok);
    const pendingHold = hold.snapshot.player.trip.hold;
    assert.equal(pendingHold.quote.destination,'corner');
    const beforeRestart = await two.session();
    const secondQuote = travelQuote(beforeRestart.player,beforeRestart.game.town,'wally','rideshare');
    const secondTrip = (await two.request('/api/action',{command:{type:'travel',id:'second-trip',seat:2,week:1,
      destination:secondQuote.destination,mode:secondQuote.mode,quoteVersion:secondQuote.version}})).snapshot.player.trip;
    const secondHeldTrip = (await two.request('/api/action',{command:{type:'reviewRedirect',id:'hold-to-confirm',seat:2,week:1,
      tripId:secondTrip.id,routeRevision:secondTrip.routeRevision ?? 0,destination:'corner'}})).snapshot.player.trip;
    assert.equal(secondHeldTrip.hold.quote.destination,'corner');
    await waitFor(() => publicFeed.messages.find(message => message.game?.seats.some(seat => seat.trip)));
    assert.doesNotMatch(JSON.stringify(publicFeed.messages), /"cash"|"minutes"|"receipt"|"recoverySecret"|"player"/);

    const beforeRestartSockets = [...sockets];
    await stop();
    await waitFor(()=>beforeRestartSockets.every(connection=>connection.socket.readyState===WebSocket.CLOSED));
    await start();
    assert.equal((await display.request('/api/display')).snapshot.code, code);
    for (const controller of [host, one, two, three]) sockets.push(await controller.live());
    publicFeed = sockets.at(-4);
    const restoredTrip = (await one.session()).player.trip;
    assert.deepEqual(restoredTrip.hold,pendingHold);
    const resumedSecond = (await two.session()).player.trip;
    assert.deepEqual(resumedSecond.hold,secondHeldTrip.hold);
    const confirm = {type:'confirmRedirect',id:'accept-restored-hold',seat:2,week:1,
      tripId:resumedSecond.id,holdId:resumedSecond.hold.id,routeRevision:resumedSecond.routeRevision};
    const confirmed = await two.request('/api/action',{command:confirm});
    assert(confirmed.receipt.ok);
    assert.equal(confirmed.snapshot.player.trip.destination,'corner');
    assert.deepEqual((await two.request('/api/action',{command:confirm})).receipt,confirmed.receipt);
    const cancelHold = {type:'cancelRedirect',id:'cancel-restored-hold',seat:1,week:1,
      tripId:firstTrip.id,holdId:pendingHold.id,routeRevision:restoredTrip.routeRevision};
    const canceledHold = await one.request('/api/action',{command:cancelHold});
    assert(canceledHold.receipt.ok);
    assert.equal(canceledHold.snapshot.player.trip.destination,'poutine');
    const stale = await one.request('/api/action',{command:{...cancelHold,type:'confirmRedirect',id:'stale-restored-hold'}});
    assert.equal(stale.receipt.ok,false);
    const arrived = await waitFor(async () => {
      const view = await one.session();
      return view.player?.location === 'poutine' && !view.player.trip ? view : null;
    });
    assert.equal(arrived.player.cash, active.player.cash - quote.fare);
    assert.equal(arrived.player.portrait, 'cali');
    assert.deepEqual((await host.session()).seats.map(({ portrait }) => portrait), ['cali', 'beanie', 'brad']);
    assert.equal(arrived.player.ledger.fares, quote.fare);
    assert.equal(arrived.player.minutes, 3450);
    const travelReplay = await one.request('/api/action', { command: travel });
    assert.deepEqual(travelReplay.receipt, started.receipt);
    assert.equal(travelReplay.snapshot.player.ledger.fares, quote.fare);
    const secondArrived = await waitFor(async()=>{
      const view = await two.session();
      return view.player?.location === 'corner' && !view.player.trip ? view : null;
    });
    assert.equal(secondArrived.player.cash,beforeRestart.player.cash-resumedSecond.hold.quote.fare);
    assert.equal(secondArrived.player.minutes,beforeRestart.player.minutes-resumedSecond.hold.quote.minutes);
    assert.equal(secondArrived.player.ledger.fares,resumedSecond.hold.quote.fare);
    const resumedDisplay = (await display.request('/api/display')).snapshot;
    assert(resumedDisplay.game.seats.some(seat=>seat.id===2 && seat.location==='corner'));
    assert.doesNotMatch(JSON.stringify(resumedDisplay), /"cash"|"minutes"|"receipt"|"recoverySecret"|"player"/);

    const buy = { id: 'meal-once', type: 'buy', seat: 1, week: 1, item: 'garden-poutine', quoteVersion: arrived.player.version };
    const buyers = await Promise.all([one.request('/api/action', { command: buy }), one.request('/api/action', { command: buy })]);
    assert.deepEqual(buyers[0].receipt, buyers[1].receipt);
    assert.equal(buyers[1].receipt.amount, 3500);
    assert.equal(buyers[1].snapshot.player.cash, arrived.player.cash - 3500);
    assert.equal(buyers[1].snapshot.player.ledger.meals.length, 1);
    assert.equal((await two.session()).player.cash, secondArrived.player.cash);
    assert.doesNotMatch(JSON.stringify(await host.session()), /"cash"|"minutes"|"receipt"|"recoverySecret"|"player"/);

    const bankRoute = travelQuote(buyers[1].snapshot.player,buyers[1].snapshot.game.town,'bank','walk');
    const toBank = await one.request('/api/action',{command:{type:'travel',id:'to-stock-bank',seat:1,week:1,
      destination:bankRoute.destination,mode:bankRoute.mode,quoteVersion:bankRoute.version}});
    assert(toBank.receipt.ok);
    const beforeShares = await waitFor(async()=>{
      const view = await one.session();
      return view.player?.location==='bank' && !view.player.trip ? view.player : null;
    });
    const stock = player => player.bank.stocks.find(({ticker})=>ticker==='WALY');
    const trade = {type:'buyShares',id:'lost-purchase-reply',seat:1,week:1,ticker:'WALY',quantity:3,quoteVersion:beforeShares.version};
    await one.discardReply('/api/action',{command:trade});
    const response = await one.request('/api/action',{command:trade});
    assert(response.receipt.ok);
    assert.equal(response.receipt.amount,stock(beforeShares).quote*3);
    const bookedShares = (await one.session()).player;
    assert.equal(bookedShares.version,beforeShares.version+1);
    assert.equal(bookedShares.cash,beforeShares.cash-response.receipt.amount);
    assert.equal(stock(bookedShares).basis,response.receipt.amount);
    assert.equal(stock(bookedShares).shares,3);
    assert.equal(stock((await two.session()).player).shares,0);

    const end = { id: 'end-once', type: 'endWeek', seat: 1, week: 1 };
    const first = await one.request('/api/action', { command: end });
    const second = await one.request('/api/action', { command: end });
    assert.equal(first.receipt.settled, true);
    assert.deepEqual(first.receipt, second.receipt);
    assert.equal(second.snapshot.game.week, 1);
    assert.equal((await two.session()).player.phase, 'playing');
    for (const [controller, seat] of [[two, 2], [three, 3]]) {
      await controller.request('/api/action', { command: { ...end, seat } });
    }
    assert.equal((await host.session()).game.week, 2);
    await host.request('/api/host/kick', { seat: 2, week: 1 }, 409);
    const settledRetry = await one.request('/api/action', { command: end });
    assert.deepEqual(settledRetry.receipt, first.receipt);

    for (const connection of sockets.slice(-2)) connection.socket.close();
    const dropped = await waitFor(async () => {
      const list = await stranger.request('/api/admission', { code });
      return list.dropped.length === 2 ? list.dropped : null;
    });
    assert.deepEqual(dropped.map(({ id, name }) => [id, name]), [[2, 'Sam'], [3, 'Sam']]);
    await two.request('/api/rejoin', { code, seat: 3 }, 403);
    const returned = await two.request('/api/rejoin', { code, seat: 2 });
    assert.equal(returned.snapshot.seat, 2);
    assert.equal(returned.snapshot.player.portrait, 'beanie');
    sockets.push(await two.live());
    await host.request('/api/host/kick', { seat: 3, week: 2 });
    assert.deepEqual((await stranger.request('/api/admission', { code })).dropped, []);
    const readyToRemove = await waitFor(async()=>{
      const view = await two.session();
      return view.game.phase==='active' ? view : null;
    });
    const removalQuote = travelQuote(readyToRemove.player,readyToRemove.game.town,'wally','rideshare');
    const removalTrip = (await two.request('/api/action',{command:{type:'travel',id:'trip-to-remove',seat:2,week:2,
      destination:removalQuote.destination,mode:removalQuote.mode,quoteVersion:removalQuote.version}})).snapshot.player.trip;
    const removalHold = (await two.request('/api/action',{command:{type:'reviewRedirect',id:'removed-hold',seat:2,week:2,
      tripId:removalTrip.id,routeRevision:removalTrip.routeRevision ?? 0,destination:'poutine'}})).snapshot.player.trip;
    assert.equal(removalHold.hold.quote.destination,'poutine');
    const pendingDisplay = (await display.request('/api/display')).snapshot;
    assert(pendingDisplay.game.seats.some(seat=>seat.id===2 && seat.trip?.hold));
    const kicked = await host.request('/api/host/kick', { seat: 2, week: 2 });
    assert.equal(kicked.snapshot.game.seats.some(seat=>seat.id===2),false);
    await host.request('/api/host/kick',{seat:2,week:2},409);
    await waitFor(() => sockets.at(-1).messages.find(message => message.type === 'removed'));
    await two.request('/api/session', undefined, 401);
    await two.request('/api/action',{command:{type:'confirmRedirect',id:'removed-confirm',seat:2,week:2,tripId:removalTrip.id,
      routeRevision:removalHold.routeRevision,holdId:removalHold.hold.id}},401);
    const updatedDisplay = (await display.request('/api/display')).snapshot;
    assert.deepEqual(updatedDisplay.game.seats.map(seat=>seat.id),[1]);

    const restored = await stranger.request('/api/host/recover', { code, secret: created.recoverySecret });
    assert.equal(restored.snapshot.role, 'host');
    await host.request('/api/session', undefined, 401);
    await host.request('/api/host/recover', { code, secret: created.recoverySecret }, 403);
    assert(publicFeed.messages.some(message => message.type === 'replaced'));

    const creator = client(url);
    const guest = client(url);
    const turnRoom = await creator.request('/api/rooms', { mode: 'turn-based', name: 'Creator', portrait: 'lei', advancedFood: true }, 201);
    const turnCode = turnRoom.snapshot.code;
    assert.equal(turnRoom.snapshot.seat, 1);
    assert.equal(turnRoom.snapshot.manager, true);
    await creator.request('/api/host/start', {}, 409);
    await guest.request('/api/join', { code: turnCode, name: 'Guest' }, 201);
    sockets.push(await creator.live(), await guest.live());
    await guest.request('/api/host/start', {}, 403);
    await creator.request('/api/host/start', {});
    const firstTurn = await waitFor(async () => {
      const view = await creator.session();
      return view.player?.phase === 'playing' ? view : null;
    });
    assert.equal(firstTurn.player.food.advanced, true);
    assert.equal((await guest.session()).player, null);
    const foodQuote = travelQuote(firstTurn.player, firstTurn.game.town, 'poutine', 'rideshare');
    const foodAction = (id, type, fields = {}, week = 1) => ({
      command: { id, type, seat: 1, week, ...fields },
    });
    const outing = await creator.request('/api/action', foodAction('food-trip', 'travel', {
      destination: 'poutine', mode: 'rideshare', quoteVersion: foodQuote.version,
    }));
    assert(outing.receipt.ok);
    const shop = await waitFor(async () => {
      const view = await creator.session();
      return view.player?.location === 'poutine' && !view.player.trip ? view : null;
    });
    const boughtFood = await creator.request('/api/action', foodAction('store-food', 'buy', {
      item: 'garden-poutine', quoteVersion: shop.player.version, store: true,
    }));
    assert(boughtFood.receipt.ok);
    const savedPack = boughtFood.snapshot.player.food.stock[0].id;
    const away = await creator.request('/api/action', foodAction('away-eat', 'eatStock', {entry: savedPack}));
    assert.equal(away.receipt.ok, false);
    await creator.request('/api/action', foodAction('disable-auto-eat', 'setAutoEat', {enabled: false}));
    const turnCommand = { id: 'creator-first-end', week: 1, seat: 1, type: 'endWeek' };
    const handoff = await creator.request('/api/action', { command: turnCommand });
    assert.equal(handoff.snapshot.game.active, 2);
    assert.equal(handoff.snapshot.player, null);
    await stop();
    await start();
    sockets.push(await creator.live(), await guest.live());
    const resumed = await guest.session();
    assert.equal(resumed.mode, 'turn-based');
    assert.equal(resumed.game.active, 2);
    assert.equal(resumed.player.phase, 'playing');
    assert.equal(resumed.player.food.stock.length, 0);
    assert.equal(resumed.player.food.autoEat, true);
    const owner = await creator.session();
    assert.equal(owner.manager, true);
    assert.equal(owner.player, null);
    assert.deepEqual((await creator.request('/api/action', { command: turnCommand })).receipt, handoff.receipt);
    const ownerRecovery = client(url);
    const recovery = await ownerRecovery.request('/api/host/recover', { code: turnCode, secret: turnRoom.recoverySecret });
    assert.equal(recovery.snapshot.role, 'player');
    assert.equal(recovery.snapshot.manager, true);
    assert.equal(recovery.snapshot.seat, 1);
    await creator.request('/api/session', undefined, 401);
    await ownerRecovery.request('/api/host/kick', { seat: 1, week: 1 }, 409);
    const unblocked = await ownerRecovery.request('/api/host/kick', { seat: 2, week: 1 });
    assert.equal(unblocked.snapshot.game.week, 2);
    assert.equal(unblocked.snapshot.game.active, 1);
    const atHome = await waitFor(async () => {
      const view = await ownerRecovery.session();
      return view.game.week === 2 && view.player?.phase === 'playing' ? view : null;
    });
    assert.equal(atHome.player.ledger.weekendSpending,2871);
    const expectedAtHome = boughtFood.snapshot.player.cash - 2871;
    assert.equal(atHome.player.cash, expectedAtHome);
    assert.equal(atHome.player.food.autoEat, false);
    assert.equal(atHome.player.food.stock[0].id, savedPack);
    assert.equal(atHome.player.food.coldUsed, 1);
    const meal = foodAction('home-eat', 'eatStock', {entry: savedPack}, 2);
    const ate = await ownerRecovery.request('/api/action', meal);
    assert(ate.receipt.ok);
    assert.equal(ate.snapshot.player.food.stock.length, 0);
    const replayed = await ownerRecovery.request('/api/action', meal);
    assert.deepEqual(replayed.receipt, ate.receipt);
    assert.equal(replayed.snapshot.player.ledger.meals.length, 1);

    const oldQuote = replayed.snapshot.player.version;
    const rent = foodAction('rent-next', 'prepayRent', {quoteVersion: oldQuote}, 2);
    const paidRent = await ownerRecovery.request('/api/action', rent);
    assert.equal(paidRent.receipt.amount, 96000);
    assert.equal(paidRent.snapshot.player.cash, expectedAtHome - 96000);
    assert.equal(paidRent.snapshot.player.housing.dueWeek, 8);
    const staleRent = await ownerRecovery.request('/api/action', foodAction('stale-rent', 'prepayRent', {quoteVersion: oldQuote}, 2));
    assert.equal(staleRent.receipt.ok, false);
    assert.equal(staleRent.snapshot.player.cash, expectedAtHome - 96000);
    await stop();
    await start();
    sockets.push(await ownerRecovery.live());
    const rentAgain = await ownerRecovery.request('/api/action', rent);
    assert.deepEqual(rentAgain.receipt, paidRent.receipt);
    assert.equal(rentAgain.snapshot.player.housing.dueWeek, 8);
    assert.equal(rentAgain.snapshot.player.cash, expectedAtHome - 96000);

    const organizer = client(url);
    const custom = client(url);
    const {snapshot:setup,recoverySecret:customSecret} = await organizer.request('/api/rooms',{capacity:1,startingCash:345600,home:'gated',seed:465,transportProfile:'wheels'},201);
    const targets = {money:76,comfort:52,education:45,career:80};
    await custom.request('/api/join',{code:setup.code,name:'Custom game',targets:{...targets,money:101}},400);
    await custom.request('/api/join',{code:setup.code,name:'Custom game',targets},201);
    sockets.push(await custom.live());
    await organizer.request('/api/host/start',{});
    const customView = await waitFor(async()=> (await custom.session()).player);
    assert.equal(customView.cash,345600);
    assert.equal(customView.location,'gated');
    assert.deepEqual(customView.scores.targets,targets);
    assert.equal(customView.transport.bike.name,'Bike');
    assert.doesNotMatch(JSON.stringify(await organizer.session()),/"targets"|"startingCash"|"hireSerial"/);

    const unrelated = client(url);
    const starter = client(url);
    const racing = client(url);
    const {snapshot:parallelLobby} = await unrelated.request('/api/rooms',{capacity:2},201);
    await starter.request('/api/join',{code:parallelLobby.code,name:'Second Room'},201);
    const [, entrant] = await Promise.all([
      unrelated.request('/api/host/start',{}),
      racing.request('/api/join',{code:parallelLobby.code,name:'Racing Entry'},[201,409]),
    ]);
    const raced = await unrelated.session();
    assert.deepEqual(raced.seats.map(seat=>seat.name),entrant.snapshot ? ['Second Room','Racing Entry'] : ['Second Room']);
    assert.deepEqual((await organizer.session()).seats.map(seat=>seat.name),['Custom game']);
    assert.equal((await starter.session()).code,parallelLobby.code);
    await organizer.request('/api/host/recover',{code:parallelLobby.code,secret:customSecret},403);
    const restoredDirectory = join(data,'before-settlement');
    await mkdir(restoredDirectory);
    const checkpoint = new DatabaseSync(join(data,'rooms.sqlite'));
    try {
      checkpoint.prepare('VACUUM INTO ?').run(join(restoredDirectory,'rooms.sqlite'));
    } finally {
      checkpoint.close();
    }
    const closing = {id:'custom-last-settlement',type:'endWeek',seat:1,week:1};
    const settledCustom = await custom.request('/api/action',{command:closing});
    assert.equal(settledCustom.receipt.settled,true);
    assert.equal(settledCustom.snapshot.game.week,2);
    assert.equal(settledCustom.snapshot.game.phase,'briefing');
    await stop();
    await start();
    assert.equal((await organizer.session()).game.week,2);
    assert.deepEqual((await custom.request('/api/action',{command:closing})).receipt,settledCustom.receipt);
    await waitFor(async()=> (await organizer.session()).game.phase === 'active');
    await stop();
    await start(restoredDirectory);
    sockets.push(await custom.live());
    const restoredWeek = await custom.session();
    assert.equal(restoredWeek.game.week,1);
    assert.equal(restoredWeek.player.cash,345600);
    assert.deepEqual(restoredWeek.player.scores.targets,targets);
    const afterRestore = await custom.request('/api/action',{command:closing});
    assert.deepEqual(afterRestore.receipt,settledCustom.receipt);
    assert.equal(afterRestore.snapshot.game.week,2);
  } finally {
    for (const { socket } of sockets) socket.terminate();
    await stop();
    await rm(data, { recursive: true, force: true });
  }
});

