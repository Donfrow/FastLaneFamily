import assert from 'node:assert/strict';
import { test } from 'node:test';
import {setTimeout as delay} from 'node:timers/promises';
import { openBrowser, screenshot } from './browser.mjs';
import { milestone } from '../fixtures/local-playable.mjs';

const origin = process.env.FASTLANE_LAN_URL;
const creatorName = 'QA First';
const joinerName = 'QA Second';

const button = (scope, name) => scope.getByRole('button', { name, exact: typeof name === 'string' });

test('only one of two browsers can claim the final lobby seat',{timeout:40_000,skip:!origin},async()=>{
  const browser = await openBrowser();
  try {
    const baseURL = new URL(origin).origin;
    const options = {baseURL,ignoreHTTPSErrors:true};
    const [host,joined,cedar,maple] = await Promise.all(Array.from({length:4},()=>browser.newPage(options)));
    await host.goto('/');
    const created = await post(host,'/api/rooms',{capacity:2,mode:'simultaneous',seed:42});
    assert.equal(created.status(),201);
    const {snapshot:{code}} = await created.json();
    assert.equal((await post(joined,'/api/join',{code,name:'QA Existing'})).status(),201);
    const candidates = [
      {page:cedar,name:'QA Final Cedar',portrait:'brad'},
      {page:maple,name:'QA Final Maple',portrait:'grandma'},
    ];
    const attempts = await Promise.all(candidates.map(({page,name,portrait})=>post(page,'/api/join',{code,name,portrait})));
    assert.deepEqual(attempts.map(response=>response.status()).sort(),[201,409]);
    const winning = attempts.findIndex(response=>response.status()===201);
    const {page,name,portrait} = candidates[winning];
    await page.goto('/network');
    await showText(page,'Waiting for host to start');
    const seat = (await getSession(host)).seats.find(seat=>seat.id===2);
    assert.equal(seat.name,name);
    assert.equal(seat.portrait,portrait);
    const losing = candidates[1-winning].page;
    assert.equal((await losing.request.get('/api/session')).status(),401);
    const admission = await post(losing,'/api/admission',{code});
    assert.equal((await admission.json()).openSeats,0);
    await lookup(losing,'/network',code);
    await showText(losing,'This lobby is full.');
    assert.equal(await button(losing,'Join room').count(),0);
    assert((await post(host,'/api/host/start',{})).ok());
    for (const seat of [1,2]) assert((await post(host,'/api/host/kick',{seat,week:1})).ok());
  } finally { await browser.close(); }
});

test('finished-seat recovery still requires an explicit choice after another seat is removed',{
  timeout:65_000,skip:!origin,
},async()=>{
  const browser = await openBrowser();
  try {
    const baseURL = new URL(origin).origin;
    const options = {baseURL,ignoreHTTPSErrors:true};
    const [host,removed,playing,visitor] = await Promise.all(Array.from({length:4},()=>browser.newPage(options)));
    const ownerContext = await browser.newContext(options);
    const owner = await ownerContext.newPage();
    await host.goto('/');
    const created = await post(host,'/api/rooms',{capacity:3,mode:'simultaneous',seed:42});
    assert.equal(created.status(),201);
    const {snapshot:{code}} = await created.json();
    for (const [page,name] of [[owner,'QA Finished'],[removed,'QA Removed'],[playing,'QA Playing']]) {
      assert.equal((await post(page,'/api/join',{code,name})).status(),201);
      await page.goto('/network');
      await showText(page,'Waiting for host to start');
    }
    assert((await post(host,'/api/host/start',{})).ok());
    await Promise.all([owner,playing].map(page=>button(page,'End Week').waitFor()));
    await button(owner,'End Week').click();
    await button(owner,'End Week').waitFor({state:'hidden'});
    const settled = await getSession(owner);
    assert.equal(settled.game.seats.find(seat=>seat.id===1).phase,'finished');
    await owner.close();
    assert((await post(host,'/api/host/kick',{seat:2,week:1})).ok());
    const deadline = Date.now()+28_000;
    let offered;
    do {
      offered = await (await post(visitor,'/api/admission',{code})).json();
      if (offered.dropped.length) break;
      await delay(650);
    } while (Date.now()<deadline);
    assert.deepEqual(offered.dropped,[{id:1,name:'QA Finished'}]);

    const returning = await ownerContext.newPage();
    await lookup(returning,'/network?menu=1',code);
    const dropped = returning.getByRole('region',{name:'Select a dropped seat',exact:true});
    const choice = button(dropped,'Seat 1 · QA Finished');
    await choice.waitFor();
    assert.equal(await choice.getAttribute('aria-pressed'),'false');
    assert.equal(await dropped.getByRole('button',{name:/Rejoin Seat/}).count(),0);
    assert.equal(await button(dropped,'Seat 2 · QA Removed').count(),0);
    await choice.click();
    await button(dropped,'Rejoin Seat 1').click();
    await returning.getByText('Waiting for other players',{exact:true}).waitFor();
    const restored = await getSession(returning);
    assert.equal(restored.seat,1);
    assert.equal(restored.game.week,1);
    assert.equal(restored.game.seats.find(seat=>seat.id===1).phase,'finished');
    assert.equal(restored.game.seats.find(seat=>seat.id===3).phase,'playing');
    for (const seat of [1,3]) assert((await post(host,'/api/host/kick',{seat,week:1})).ok());
  } finally { await browser.close(); }
});

async function getSession(page) {
  const response = await page.request.get('/api/session');
  assert(response.ok(), 'Role remains authorized for its session');
  return (await response.json()).snapshot;
}

function post(page, path, data) {
  return page.request.post(path, { data, headers: { Origin: new URL(origin).origin } });
}

async function showText(page, text) {
  await page.getByText(text, { exact: typeof text === 'string' }).first().waitFor();
}

async function lookup(page, entry, code) {
  await page.goto(entry);
  await page.getByLabel('Room code', { exact: true }).fill(code);
  await button(page, 'Find room').click();
}

async function active(page, seat, week, portraitId, cash) {
  await button(page, 'End Week').waitFor();
  await showText(page, 'Your turn');
  await showText(page, `Week ${week}`);
  await page.locator(`.hud img[data-portrait-id="${portraitId}"]`).waitFor();
  const snapshot = await getSession(page);
  assert.equal(snapshot.mode, 'turn-based');
  assert.equal(snapshot.game.active, seat);
  assert.equal(snapshot.game.week, week);
  assert.equal(snapshot.player.portrait, portraitId);
  assert.equal(snapshot.player.cash, cash);
  assert.equal(await button(page, 'Ready').count(), 0, 'Control activates automatically over LAN');
}

async function waiting(page, activeName) {
  await showText(page, `Waiting for ${activeName}`);
  assert(await page.locator('main#board .map-viewport').isVisible(), 'The waiting seat still has the city map');
  for (const name of ['End Week', 'Work shift', 'Phone', 'Confirm purchase', 'Confirm trip', 'Ready']) {
    assert.equal(await button(page, name).count(), 0, `Waiting seat must lack ${name}`);
  }
  const dom = await page.locator('main#board').textContent();
  assert.doesNotMatch(dom, /\$\d|Meals this week|Garden Salad Poutine|Cash|Hours|Previous Week Recap/i);
  assert.equal(await page.locator('.private').count(), 0, 'No private play surfaces are mounted while waiting');
  const snapshot = await getSession(page);
  assert.equal(snapshot.player, null);
  assert.doesNotMatch(JSON.stringify(snapshot.game), /"(?:cash|minutes|ledger|recap|receipts)"\s*:/i);
  assert(await page.evaluate(() => window.qaTurnAudio.every(track => track.paused)), 'The waiting seat has no active private audio');
}

async function noOutOfTurnSettlement(page, seat, week) {
  const response = await post(page, '/api/action', {
    command: { id: `qa-waiting-${seat}-${week}`, seat, week, type: 'endWeek' },
  });
  const reply = await response.json();
  assert(!response.ok() || reply.receipt?.ok === false, 'A fresh out-of-turn End Week command must be rejected on the server');
  assert.match(reply.error ?? reply.receipt?.message ?? '', /turn|seat|act/i);
}

async function playTripMealShift(page, fare, startingCash) {
  await page.getByRole('combobox', { name: 'Map view' }).selectOption({ label: 'Main Street' });
  await button(page, 'Poutine Palace').click();
  await page.getByRole('radio', { name: 'Rideshare' }).click();
  await showText(page, new RegExp(`Fare\\s*\\$${fare}\\.00`));
  await button(page, 'Confirm trip').click();
  const venue = page.getByRole('region', { name: 'Poutine Palace venue' });
  await venue.waitFor();
  await page.waitForFunction(() => window.qaTurnAudio.some(track => /poutinepalace/i.test(track.currentSrc) && !track.paused));
  const dismiss = button(venue, 'Dismiss greeting');
  if (await dismiss.isVisible()) await dismiss.click();
  await button(venue, /^Garden Salad Poutine/).click();
  await button(venue, /^Buy Garden Salad Poutine/).click();
  await showText(page, /Bought Garden Salad Poutine for \$19\.00/);
  await button(venue, 'Work shift').click();
  await showText(page, /earned \$90\.00/);
  const snapshot = await getSession(page);
  const { player } = snapshot;
  assert.equal(player.cash, startingCash + (90 - fare - 19) * 100);
  assert.equal(player.ledger.fares, fare * 100);
  assert.equal(player.ledger.purchases, 1900);
  assert.equal(player.ledger.wages, 9000);
  assert.equal(player.ledger.meals.length, 1);
  assert.equal(player.minutes, 60 * 60 - 8 * 60 - (fare === 11 ? 120 : 180));
}

async function settle(page) {
  const reply = page.waitForResponse(response => {
    const request = response.request();
    return new URL(response.url()).pathname === '/api/action' && request.postDataJSON()?.command?.type === 'endWeek';
  });
  await button(page, 'End Week').click();
  const response = await reply;
  const { command } = response.request().postDataJSON();
  const { receipt } = await response.json();
  assert(receipt.ok && receipt.settled, 'End Week commits a settlement');
  return { command, receipt };
}

test('Two turn-based LAN players alternate over two weeks with creator-only management', {
  timeout: 115_000,
  skip: !origin && 'Set FASTLANE_LAN_URL to the deployed LAN origin',
}, async () => {
  const browser = await openBrowser();
  try {
    const options = { baseURL: new URL(origin).origin, ignoreHTTPSErrors: true, viewport: { width: 1366, height: 768 } };
    const entry = new URL('/network', origin).href;
    const creator = await browser.newPage(options);
    const joiner = await browser.newPage(options);
    const errors = [];
    for (const page of [creator, joiner]) {
      page.on('pageerror', error => errors.push(error.message));
      await page.addInitScript(() => {
        const NativeAudio = window.Audio;
        window.qaTurnAudio = [];
        window.Audio = function (...args) {
          const track = new NativeAudio(...args);
          window.qaTurnAudio.push(track);
          return track;
        };
      });
    }

    await creator.goto(new URL('/', origin).href);
    const modes = creator.getByRole('group', { name: 'Ways to play' });
    await button(modes, 'Play on one screen').waitFor();
    await modes.getByRole('link', { name: 'Play at the same time' }).waitFor();
    await modes.getByRole('link', { name: 'Take Turns with Different Devices' }).waitFor();
    await creator.goto(new URL('/network?menu=1&play=turns',origin).href);
    await creator.getByRole('heading', { name: 'Take turns on two browsers', exact: true }).waitFor();
    await showText(creator, /End Week passes control to the other browser/);
    await creator.getByLabel('Player name', { exact: true }).fill(creatorName);
    await creator.getByRole('combobox', { name: 'Player portrait' }).selectOption({ label: 'Brad' });
    const createResponse = creator.waitForResponse(response => new URL(response.url()).pathname === '/api/rooms');
    await button(creator, 'Create room').click();
    const { snapshot: created } = await (await createResponse).json();
    assert.equal(created.mode, 'turn-based');
    assert.equal(created.role, 'player');
    assert.equal(created.manager, true);
    assert.equal(created.seat, 1);
    assert.equal(created.capacity, 2);
    await showText(creator, 'Waiting for another player');
    const start = button(creator, 'Start game');
    assert(!await start.isVisible() || await start.isDisabled());
    const prematureStart = await post(creator, '/api/host/start', {});
    assert.equal(prematureStart.status(), 409);
    assert.match((await prematureStart.json()).error, /second player/i);

    await joiner.goto(new URL('/', origin).href);
    await joiner.getByRole('link', { name: 'Join with a room code' }).click();
    await joiner.getByLabel('Room code', { exact: true }).fill(created.code);
    await button(joiner, 'Find room').click();
    await showText(joiner, 'Two players take turns in separate browsers.');
    await joiner.getByLabel('Player name', { exact: true }).fill(joinerName);
    await joiner.getByRole('combobox', { name: 'Player portrait' }).selectOption({ label: 'Grandma' });
    await button(joiner, 'Join room').click();
    await showText(joiner, 'Waiting for host to start');
    const joined = await getSession(joiner);
    assert.equal(joined.seat, 2);
    assert(!joined.manager);
    assert.equal(await button(joiner, 'Start game').count(), 0);
    assert.equal(await button(joiner, 'Room controls').count(), 0);
    assert.equal((await post(joiner, '/api/host/start', {})).status(), 403);

    const excess = await browser.newPage(options);
    await lookup(excess, entry, created.code);
    await showText(excess, 'This lobby is full.');
    assert.equal(await button(excess, 'Join room').count(), 0);
    await excess.context().close();

    await start.click();
    await active(creator, 1, 1, 'brad', 200_000);
    await waiting(joiner, creatorName);
    const started = await getSession(creator);
    const repeatedStart = await post(creator, '/api/host/start', {});
    assert.equal(repeatedStart.status(), 409);
    const late = await browser.newPage(options);
    try {
      await lookup(late, entry, created.code);
      await showText(late, 'No dropped seats are available.');
      assert.equal(await button(late, 'Join room').count(), 0);
      const denied = await post(late, '/api/join', { code: created.code, name: 'QA Late entrant', portrait: 'grandma' });
      assert.equal(denied.status(), 409);
      assert.match((await denied.json()).error, /game has started/i);
    } finally {
      await late.context().close();
    }
    const afterLock = await getSession(creator);
    assert.deepEqual(afterLock.game.seats.map(({id,portrait})=>[id,portrait]),[[1,'brad'],[2,'grandma']]);
    assert.deepEqual([afterLock.game.week,afterLock.game.active,afterLock.player.version,afterLock.player.cash],
      [started.game.week,started.game.active,started.player.version,started.player.cash]);
    await noOutOfTurnSettlement(joiner, 2, 1);
    assert.equal((await post(joiner, '/api/host/kick', { seat: 1, week: 1 })).status(), 403);
    await screenshot(creator, 'lan-turn-based-creator.png');
    await screenshot(joiner, 'lan-turn-based-waiting.png');

    for (const week of [1, 2]) {
      const creatorCash = week === 1 ? 200_000 : 206_000 - milestone.weekTwoWeekendSpending[0];
      const joinerCash = week === 1 ? 200_000 : 206_000 - milestone.weekTwoWeekendSpending[1];
      const fare = week === 1 ? 11 : 17;
      await playTripMealShift(creator, fare, creatorCash);
      await waiting(joiner, creatorName);
      const done = await settle(creator);
      await active(joiner, 2, week, 'grandma', joinerCash);
      await waiting(creator, joinerName);
      const replay = await post(creator, '/api/action', { command: done.command });
      const replayed = await replay.json();
      assert.deepEqual(replayed.receipt, done.receipt, 'The exact prior settlement replays its original receipt');
      assert.equal(replayed.snapshot.game.active, 2);
      assert.equal(replayed.snapshot.game.week, week);
      await noOutOfTurnSettlement(creator, 1, week);
      if (week === 1) {
        await button(creator, 'Room controls').click();
        const manager = creator.getByRole('dialog', { name: 'Room controls' });
        await button(manager, `Kick player ${joinerName}`).waitFor();
        await button(manager, 'Close room controls').click();
        await waiting(creator, joinerName);
      }
      await playTripMealShift(joiner, fare, joinerCash);
      if (week === 2) {
        await joiner.reload();
        await active(joiner, 2, 2, 'grandma', 206_602);
        await waiting(creator, joinerName);
      }
      await settle(joiner);
      await active(creator, 1, week + 1, 'brad', week === 1 ? 200_259 : 202_753);
      await waiting(joiner, creatorName);
    }

    await creator.reload();
    await active(creator, 1, 3, 'brad', 202_753);
    assert.equal((await getSession(creator)).manager, true);
    await creator.goto(new URL('/network?menu=1', origin).href);
    await button(creator, 'Take Turns with Different Devices').waitFor();
    assert.equal(await creator.locator('.hud').count(), 0, 'Explicit LAN menu does not auto-resume gameplay');
    await button(creator, 'Resume room').click();
    await active(creator, 1, 3, 'brad', 202_753);
    assert.equal((await getSession(creator)).code, created.code);
    await button(creator, 'Room controls').click();
    const controls = creator.getByLabel('Room controls', { exact: true }).filter({ has: button(creator, `Kick player ${joinerName}`) });
    await controls.waitFor();
    assert.equal(await button(controls, `Kick player ${creatorName}`).count(), 0);
    assert(await creator.locator('main#board .map-viewport').isVisible());
    await button(controls, `Kick player ${joinerName}`).click();
    await button(creator, 'Confirm kick').click();
    await showText(joiner, /You were removed by the host/i);
    assert.doesNotMatch(await joiner.locator('main#board').textContent(), /\$\d|Meals this week/);
    assert.deepEqual(errors, []);
  } finally {
    await browser.close();
  }
});

test('LAN menu opens and resumes a previously saved simultaneous host session', {
  timeout: 30_000,
  skip: !origin && 'Set FASTLANE_LAN_URL to the deployed LAN origin',
}, async () => {
  const browser = await openBrowser();
  try {
    const page = await browser.newPage({ baseURL: new URL(origin).origin, ignoreHTTPSErrors: true });
    await page.goto(new URL('/network', origin).href);
    await button(page, 'Play at the same time').click();
    const created = page.waitForResponse(response => new URL(response.url()).pathname === '/api/rooms');
    await button(page, 'Create room').click();
    const { snapshot } = await (await created).json();
    assert.equal(snapshot.role, 'host');
    await showText(page, `Room ${snapshot.code}`);

    await page.goto(new URL('/network?menu=1', origin).href);
    await button(page, 'Take Turns with Different Devices').waitFor();
    await page.goto(new URL('/network?menu=1&play=turns',origin).href);
    await page.getByLabel('Player name', { exact: true }).waitFor();
    await button(page, 'Back to room menu').click();
    await button(page, 'Resume room').click();
    await showText(page, `Room ${snapshot.code}`);
    const resumed = await getSession(page);
    assert.equal(resumed.mode, 'simultaneous');
    assert.equal(resumed.role, 'host');
    assert.equal(resumed.code, snapshot.code);
  } finally {
    await browser.close();
  }
});
