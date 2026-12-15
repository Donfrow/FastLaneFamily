import assert from 'node:assert/strict';
import {holdLegacyRedirect} from './legacy-redirect.mjs';
import {readFile} from 'node:fs/promises';
import { setTimeout as delay } from 'node:timers/promises';
import { test } from 'node:test';
import { duration, money, travelQuote } from '../../packages/game-core/index.ts';
import { travelMinutes } from '../../packages/game-core/travel-redirect.ts';
import { openBrowser, screenshot } from './browser.mjs';

const lanOrigin = process.env.FASTLANE_LAN_URL;
const controllerNames = ['QA Redirect Driver', 'QA Redirect Observer'];
const btn = (scope, name) => scope.getByRole('button', { name, exact: true });

async function getSnapshot(page, uri = '/api/session') {
  const response = await page.request.get(uri);
  assert.equal(response.status(), 200, uri);
  return (await response.json()).snapshot;
}

async function join(page, entry, code, name) {
  await page.goto(entry);
  await page.getByLabel('Room code', { exact: true }).fill(code);
  await btn(page, 'Find room').click();
  await page.getByLabel('Player name', { exact: true }).fill(name);
  await btn(page, 'Join room').click();
  await page.getByText('Waiting for host to start', { exact: true }).waitFor();
}

function travelResponse(page, type) {
  return page.waitForResponse(response => new URL(response.url()).pathname === '/api/action' &&
    response.request().postDataJSON()?.command?.type === type);
}

async function beginTrip(driver, destination) {
  await btn(driver, destination).tap();
  const travel = driver.getByRole('dialog', { name: 'Travel review', exact: true });
  await travel.getByRole('radio', { name: 'Rideshare' }).check();
  const result = travelResponse(driver, 'travel');
  await btn(travel, 'Confirm trip').tap();
  const reply = await (await result).json();
  assert.equal(reply.receipt.ok, true);
  await travel.waitFor({ state: 'hidden' });
  return reply.snapshot.player.trip;
}

test('TV display grants only a public map and touch redirects pause, cancel and settle a LAN trip once', {
  timeout: 90_000,
  skip: !lanOrigin && 'Set FASTLANE_LAN_URL to the deployed LAN origin',
}, async () => {
  const browser = await openBrowser();
  try {
    const baseURL = new URL(lanOrigin).origin;
    const entry = new URL('/lan', baseURL).href;
    const options = { baseURL, ignoreHTTPSErrors: true, viewport: { width: 1366, height: 768 } };
    const host = await browser.newPage(options);
    const display = await browser.newPage(options);
    const driverContext = await browser.newContext({ ...options, viewport: { width: 844, height: 390 }, hasTouch: true, isMobile: true });
    const driver = await driverContext.newPage();
    const other = await browser.newPage(options);
    const errors = [];
    for (const page of [host, display, driver, other]) page.on('pageerror', error => errors.push(error.message));
    await host.goto(baseURL);
    await host.getByRole('link', { name: 'Play at the same time', exact: true }).click();
    await host.getByLabel('Player capacity').selectOption('2');
    const created = host.waitForResponse(response => new URL(response.url()).pathname === '/api/rooms');
    await btn(host, 'Create room').click();
    const { snapshot: { code } } = await (await created).json();

    await display.goto('/display');
    await display.getByText('Open the TV display from the host controls.', { exact: true }).waitFor();
    assert.equal((await display.request.get('/api/display')).status(), 401);
    await btn(host, 'Enable TV display').click();
    const launch = host.getByRole('link', { name: 'Open TV display', exact: true });
    const popupPromise = host.context().waitForEvent('page');
    await launch.click();
    const popup = await popupPromise;
    await popup.getByRole('heading', { name: `Room ${code}`, exact: true }).waitFor();
    const cookies = (await host.context().cookies()).filter(cookie => cookie.name === 'flf_display');
    assert.equal(cookies.length, 1);
    assert.equal(cookies[0].path, '/api/display');
    await display.context().addCookies(cookies);
    await display.getByRole('heading', { name: `Room ${code}`, exact: true }).waitFor();
    assert.equal((await display.request.get('/api/session')).status(), 401);
    assert.equal((await display.request.post('/api/host/start', { headers: { Origin: baseURL }, data: {} })).status(), 401);
    assert.equal(await display.getByRole('button').count(), 0);
    let displayPolls = 0;
    display.on('request', request => {
      if (new URL(request.url()).pathname === '/api/display') displayPolls++;
    });
    await display.evaluate(() => window.dispatchEvent(new PageTransitionEvent('pagehide', { persisted: true })));
    const pollsBeforeSuspension = displayPolls;

    await join(driver, entry, code, controllerNames[0]);
    await join(other, entry, code, controllerNames[1]);
    await btn(host, 'Start game').click();
    await Promise.all([driver, other].map(page => btn(page, 'End Week').waitFor()));
    assert.equal(displayPolls, pollsBeforeSuspension);
    await display.getByText(/^Lobby/).waitFor();
    await display.evaluate(() => window.dispatchEvent(new PageTransitionEvent('pageshow', { persisted: true })));
    await display.getByText(/^Week 1/).waitFor();
    await display.getByText(controllerNames[0], { exact: true }).waitFor();
    const initial = (await getSnapshot(driver)).player;
    await driver.getByRole('combobox', { name: 'Map view' }).selectOption({ label: 'City Map' });

    const original = await beginTrip(driver, 'Wallymart');
    const review = driver.getByRole('dialog', { name: 'Review redirect', exact: true });
    const frozenDisplay = display.waitForResponse(async response => {
      if (!response.ok() || new URL(response.url()).pathname !== '/api/display') return false;
      const { snapshot } = await response.json();
      return Boolean(snapshot.game?.seats.find(seat => seat.id === 1)?.trip?.hold);
    });
    await holdLegacyRedirect(driver,'poutine');
    await review.getByRole('heading', { name: 'Redirect to Poutine Palace', exact: true }).waitFor();
    const hold = (await getSnapshot(driver)).player;
    assert.equal(hold.trip.id, original.id);
    assert.equal(hold.cash, initial.cash);
    assert.equal(hold.minutes, initial.minutes);
    assert.equal(hold.trip.hold.quote.destination, 'poutine');
    await frozenDisplay;
    const text = await review.innerText();
    await btn(review, 'Cancel redirect').focus();
    await driver.setViewportSize({ width: 390, height: 844 });
    assert.equal(await review.innerText(), text);
    assert.equal(await btn(review, 'Cancel redirect').evaluate(button => button === document.activeElement), true);
    const reconnectSnapshot = driver.waitForResponse(response => new URL(response.url()).pathname === '/api/session' && response.ok());
    await driver.evaluate(() => window.dispatchEvent(new Event('online')));
    const { snapshot: refreshed } = await (await reconnectSnapshot).json();
    assert.equal(refreshed.player.trip.id, hold.trip.id);
    assert.equal(await review.innerText(), text);
    const rect = await review.boundingBox();
    assert(rect.x >= 0 && rect.x + rect.width <= 391 && rect.y >= 0 && rect.y + rect.height <= 845);
    await screenshot(driver, 'travel-redirect-portrait.png');

    const publicBoard = await getSnapshot(display, '/api/display');
    const movingSeat = publicBoard.game.seats.find(seat => seat.id === 1);
    assert.deepEqual(movingSeat.trip.hold, { pausedAt: hold.trip.hold.pausedAt });
    assert.equal(publicBoard.role, 'display');
    assert.doesNotMatch(JSON.stringify(publicBoard), /"(?:token|player|cash|minutes|fare|quote|ledger|manager|portraitProof)"\s*:/);
    await display.locator('.map-viewport [data-pawn="1"]').waitFor();
    const cancelResult = travelResponse(driver, 'cancelRedirect');
    await btn(review, 'Cancel redirect').tap();
    const canceled = await (await cancelResult).json();
    assert.equal(canceled.receipt.ok, true);
    assert.equal(canceled.snapshot.player.trip.destination, original.destination);
    assert.equal(canceled.snapshot.player.trip.hold, undefined);
    assert.equal(canceled.snapshot.player.cash, initial.cash);
    assert.equal(canceled.snapshot.player.minutes, initial.minutes);
    await review.waitFor({ state: 'hidden' });

    await holdLegacyRedirect(driver,'corner');
    await review.getByRole('heading', { name: 'Redirect to Corner Stop Convenience', exact: true }).waitFor();
    const changed = (await getSnapshot(driver)).player.trip.hold.quote;
    assert(changed.fare > 0);
    assert(changed.minutes > 0);
    await screenshot(driver, 'travel-redirect-confirm.png');
    const result = travelResponse(driver, 'confirmRedirect');
    await btn(review, 'Confirm redirect').tap();
    const confirmed = await result;
    const body = await confirmed.json();
    assert.equal(body.receipt.ok, true);
    assert.equal(body.snapshot.player.trip.destination, changed.destination);
    assert.equal(body.snapshot.player.cash, initial.cash);
    await driver.getByRole('region', { name: 'Corner Stop Convenience venue' }).waitFor();
    const arrived = (await getSnapshot(driver)).player;
    assert.equal(arrived.location, changed.destination);
    assert.equal(arrived.cash, initial.cash - changed.fare);
    assert.equal(arrived.minutes, initial.minutes - changed.minutes);
    const replay = await driver.request.post('/api/action', { headers: { Origin: baseURL }, data: confirmed.request().postDataJSON() });
    assert.deepEqual((await replay.json()).receipt, body.receipt);
    assert.equal((await getSnapshot(driver)).player.cash, arrived.cash);
    assert.doesNotMatch(await display.locator('main#board').textContent(), /Review redirect|Cash|Phone|End Week/);
    await screenshot(display, 'lan-dedicated-tv-display.png');
    await btn(popup,'End game').waitFor();
    assert.equal(await popup.getByRole('button').count(),1);
    await popup.close();
    const reopened = await driverContext.newPage();
    await reopened.goto(entry);
    await btn(reopened,'End Week').waitFor();
    const controller = await getSnapshot(reopened);
    assert.equal(controller.role,'player');
    assert.equal(controller.seat,1);
    assert.equal(controller.player.location,arrived.location);
    assert.equal((await getSnapshot(host)).role,'host');
    assert.equal((await display.request.get('/api/session')).status(),401);
    assert.equal(await display.getByRole('button').count(),0);
    await reopened.close();
    assert.deepEqual(errors, []);
    for (const name of controllerNames) {
      const kick = btn(host, `Kick player ${name}`);
      await kick.click();
      await btn(host, 'Confirm kick').click();
      await kick.waitFor({ state: 'hidden' });
    }
  } finally {
    await browser.close();
  }
});

async function soloTravel(browser, name, seed) {
  const baseURL = new URL(lanOrigin).origin;
  const options = { baseURL, viewport: { width: 1366, height: 768 }, reducedMotion: 'reduce',
    ignoreHTTPSErrors: new URL(baseURL).protocol === 'https:' };
  const host = await browser.newPage(options);
  const driver = await browser.newPage({ ...options, hasTouch: true });
  await host.goto('/');
  await host.getByRole('link', { name: 'Play at the same time', exact: true }).click();
  await host.getByLabel('Player capacity').selectOption('1');
  if (seed !== undefined) await host.getByLabel('Town seed',{exact:true}).fill(String(seed));
  const created = host.waitForResponse(response => new URL(response.url()).pathname === '/api/rooms');
  await btn(host, 'Create room').click();
  const { snapshot: { code } } = await (await created).json();
  await join(driver, '/lan', code, name);
  await btn(host, 'Start game').click();
  await btn(driver, 'End Week').waitFor();
  const close = async () => {
    const snapshot = await getSnapshot(host);
    const kicked = await host.request.post('/api/host/kick', { headers: { Origin: baseURL },
      data: { seat: 1, week: snapshot.game.week } });
    assert(kicked.ok());
  };
  return { baseURL, driver, close };
}

test('a confirmed redirect approaches Corner Stop around the frozen VGA closure',{
  timeout:45_000,skip:!lanOrigin && 'Set FASTLANE_LAN_URL to a staged LAN origin',
},async()=>{
  const browser = await openBrowser();
  let room;
  try {
    const source = await readFile(new URL('../../reference/v1/fewsters-town.js',import.meta.url),'utf8');
    assert.match(source,/protest:.*closed:\[edgeId\('ring-west','corner'\)\]/);
    const vga = await readFile(new URL('../../reference/v1/fewsters-in-the-fast-lane-vga.html',import.meta.url),'utf8');
    const chains = JSON.parse(vga.match(/const streetChains = (\[[\s\S]*?\]);/)[1].replaceAll("'", '"'));
    const bridgeRoads = [...vga.matchAll(/streetRoad\('([^']+)','([^']+)','bridge'\)/g)].map(match=>match.slice(1));
    const roadId = (from,to)=>[from,to].sort().join(':');
    const vgaRoads = new Set([
      ...chains.flatMap(chain=>chain.slice(1).map((to,index)=>roadId(chain[index],to))),
      ...bridgeRoads.map(([from,to])=>roadId(from,to)),
    ]);
    room = await soloTravel(browser,'QA Closed Road Redirect',42);
    const {driver} = room;
    await btn(driver,'End Week').click();
    await driver.locator('.hud').getByText('Week 2',{exact:true}).waitFor();
    const hours = btn(driver,'Dismiss hours notice');
    if (await hours.isVisible()) await hours.click();
    await driver.getByRole('combobox',{name:'Map view'}).selectOption({label:'City Map'});
    const before = await getSnapshot(driver);
    assert.deepEqual(before.game.town.closed,['corner:ring-west']);
    await beginTrip(driver,'Wallymart');
    await holdLegacyRedirect(driver,'corner');
    const review = driver.getByRole('dialog',{name:'Review redirect',exact:true});
    await review.waitFor();
    const held = (await getSnapshot(driver)).player.trip.hold.quote;
    const frozenDetour = ['ring-east','main-ne','tavern','poutine','main-campus','corner'];
    assert.deepEqual(held.nodes.slice(-frozenDetour.length),frozenDetour);
    assert.equal(held.mode,'rideshare');
    for (const [from,to] of held.nodes.slice(0,-1).map((node,index)=>[node,held.nodes[index+1]])) {
      assert.notDeepEqual([from,to].sort(),['corner','ring-west'],'The detour never traverses the closed road');
      assert(vgaRoads.has(roadId(from,to)),`${from}–${to} is in frozen V1 roads`);
    }
    await btn(review,'Confirm redirect').tap();
    await driver.getByRole('region',{name:'Corner Stop Convenience venue',exact:true}).waitFor();
    const arrived = (await getSnapshot(driver)).player;
    assert.equal(arrived.location,'corner');
    assert.equal(arrived.cash,before.player.cash-held.fare);
    assert.equal(arrived.minutes,before.player.minutes-held.minutes);
  } finally {
    try { await room?.close(); } finally { await browser.close(); }
  }
});

test('a paid interruption settles only its covered distance before a separate walk quote', {
  timeout: 40_000,
  skip: !lanOrigin && 'Set FASTLANE_LAN_URL to a staged LAN origin',
}, async () => {
  const browser = await openBrowser();
  let room;
  try {
    room = await soloTravel(browser, 'QA Mode Change');
    const { baseURL, driver } = room;
    const initial = (await getSnapshot(driver)).player;
    const camera = driver.getByRole('combobox', { name: 'Map view' });
    await camera.selectOption({ label: 'City Map' });
    const original = await beginTrip(driver, 'Fulfillment Centre #4');
    assert.equal(original.mode, 'rideshare');
    assert.equal(original.fare, 3100);
    await btn(driver, 'Interrupt trip').waitFor();
    await delay(Math.max(0, original.startedAt + (original.endsAt - original.startedAt) * .24 - Date.now()));
    const interruptedReply = travelResponse(driver, 'interruptTravel');
    await btn(driver, 'Interrupt trip').press('Enter');
    const response = await interruptedReply;
    const { receipt, snapshot: interrupted } = await response.json();
    assert(receipt.ok, receipt.message);
    assert.match(receipt.message, /Trip interrupted/);
    assert.equal(interrupted.player.trip, undefined);
    assert.equal(interrupted.player.cash, initial.cash - receipt.amount);
    assert.equal(interrupted.player.ledger.fares, receipt.amount);
    assert.equal(interrupted.player.ledger.rideshareFares, receipt.amount);
    // Neutral-market V1 fare is $4 base plus $1 per covered walking tick. The quote rounds to cents.
    assert(receipt.amount > 400 && receipt.amount < original.fare);
    const distance = (receipt.amount - 400) / 100;
    const traveledMinutes = initial.minutes - interrupted.player.minutes;
    assert([travelMinutes(distance - .005, .45), travelMinutes(distance + .005, .45)].includes(traveledMinutes));
    let endOfEdge = 0;
    const nodesWithinRounding = original.nodes.filter((node, index) => {
      endOfEdge += original.weights[index - 1] ?? 0;
      const next = endOfEdge + (original.weights[index] ?? Infinity);
      return distance + .005 >= endOfEdge && distance - .005 < next;
    });
    assert(nodesWithinRounding.includes(interrupted.player.location));
    assert.notEqual(interrupted.player.location, original.destination);
    const replay = await driver.request.post('/api/action', { headers: { Origin: baseURL }, data: response.request().postDataJSON() });
    assert.deepEqual((await replay.json()).receipt, receipt);
    assert.equal((await getSnapshot(driver)).player.cash, interrupted.player.cash);

    const walking = travelQuote(interrupted.player, interrupted.game.town, 'wally', 'walk');
    assert(walking?.minutes > 0 && walking.fare === 0);
    const travel = driver.getByRole('dialog', { name: 'Travel review', exact: true });
    await btn(driver, 'Wallymart').click();
    await travel.getByRole('radio', { name: 'Walk', exact: true }).check();
    await travel.getByText(duration(walking.minutes), { exact: true }).waitFor();
    await travel.getByText(money(walking.fare), { exact: true }).waitFor();
    await btn(travel, 'Cancel').click();
    await travel.waitFor({ state: 'hidden' });
    const canceled = (await getSnapshot(driver)).player;
    assert.deepEqual([canceled.version, canceled.cash, canceled.minutes, canceled.ledger.fares, canceled.location],
      [interrupted.player.version, interrupted.player.cash, interrupted.player.minutes, receipt.amount, walking.nodes[0]]);

    await btn(driver, 'Wallymart').click();
    await travel.getByRole('radio', { name: 'Walk', exact: true }).check();
    const walked = travelResponse(driver, 'travel');
    await btn(travel, 'Confirm trip').click();
    const { snapshot: departure } = await (await walked).json();
    assert.equal(departure.player.trip.mode, 'walk');
    await driver.getByRole('region', { name: 'Wallymart venue', exact: true }).waitFor();
    const arrived = (await getSnapshot(driver)).player;
    assert.deepEqual([arrived.location, arrived.cash, arrived.minutes, arrived.ledger.fares],
      ['wally', canceled.cash, canceled.minutes - walking.minutes, receipt.amount]);
  } finally {
    try { if (room) await room.close(); }
    finally { await browser.close(); }
  }
});

test('reopening the current shop from the map creates no zero-distance command or duplicate purchase', {
  timeout: 40_000,
  skip: !lanOrigin && 'Set FASTLANE_LAN_URL to a staged LAN origin',
}, async t => {
  const browser = await openBrowser();
  let room;
  try {
    room = await soloTravel(browser, 'QA Current Shop');
    const { driver } = room;
    const camera = driver.getByRole('combobox', { name: 'Map view' });
    await camera.selectOption({ label: 'City Map' });
    await beginTrip(driver, 'Wallymart');
    const shop = driver.getByRole('region', { name: 'Wallymart venue', exact: true });
    await shop.waitFor();
    const grocery = shop.locator('[data-item="wally-box-dinner"]');
    if (!(await grocery.isVisible())) await btn(shop, 'Food').click();
    await grocery.click();
    const bought = travelResponse(driver, 'buy');
    await shop.getByRole('button', { name: /^Buy Dinner In a Box for/ }).click();
    const { receipt, snapshot: committed } = await (await bought).json();
    assert(receipt.ok, receipt.message);
    await shop.getByText(/Bought Dinner In a Box/).waitFor();
    const storeReceipt = shop.locator('.rail .purchase');
    const shownProduct = shop.getByRole('img', { name: 'Dinner In a Box', exact: true });
    const originalReceiptText = await storeReceipt.innerText();
    const originalPreview = await shownProduct.getAttribute('src');
    assert(originalPreview);
    const originalCamera = await camera.inputValue();

    const actions = [];
    driver.on('request', request => {
      if (new URL(request.url()).pathname === '/api/action') actions.push(request.postDataJSON()?.command?.type);
    });
    for (const viewport of [{ width: 1366, height: 768 }, { width: 844, height: 390 }]) {
      await driver.setViewportSize(viewport);
      const current = btn(driver, 'Wallymart');
      const exposed = await current.evaluate(button => {
        const box = button.getBoundingClientRect();
        for (const x of [.2, .5, .8]) for (const y of [.2, .5, .8]) {
          const point = { x: box.left + box.width * x, y: box.top + box.height * y };
          if (button.contains(document.elementFromPoint(point.x, point.y))) return point;
        }
        return null;
      });
      if (exposed) await driver.touchscreen.tap(exposed.x, exposed.y);
      else {
        // An overlapping nonmodal venue still allows the actual map target to be activated by keyboard.
        await current.focus();
        await current.press('Enter');
      }
      t.diagnostic(`${viewport.width} × ${viewport.height}: ${exposed ? 'exposed tap' : 'keyboard map target'}`);
      assert(await shop.isVisible());
      assert.equal(await storeReceipt.innerText(), originalReceiptText);
      assert.equal(await shownProduct.getAttribute('src'), originalPreview);
      assert.equal(await grocery.getAttribute('aria-pressed'), 'true');
      assert.equal(await driver.getByRole('dialog', { name: 'Travel review', exact: true }).count(), 0);
      const after = (await getSnapshot(driver)).player;
      assert.deepEqual([after.location, after.version, after.cash, after.minutes, after.ledger.fares, after.ledger.purchases, after.food.stock],
        [committed.player.location, committed.player.version, committed.player.cash, committed.player.minutes,
          committed.player.ledger.fares, committed.player.ledger.purchases, committed.player.food.stock]);
      assert.deepEqual(actions, []);
      assert.equal(await camera.inputValue(), originalCamera);
    }

    const closed = travelResponse(driver, 'closeVenue');
    await btn(shop, 'Close venue').click();
    await closed;
    await shop.waitFor({ state: 'hidden' });
    const afterClose = (await getSnapshot(driver)).player;
    await btn(driver, 'Wallymart').click();
    await shop.waitFor();
    assert.equal(await camera.inputValue(), originalCamera);
    assert.equal(await storeReceipt.count(), 0);
    assert.deepEqual((await getSnapshot(driver)).player, afterClose);
    assert.deepEqual(actions, ['closeVenue']);
  } finally {
    try { if (room) await room.close(); }
    finally { await browser.close(); }
  }
});
