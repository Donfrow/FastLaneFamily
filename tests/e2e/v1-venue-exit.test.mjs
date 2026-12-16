import assert from 'node:assert/strict';
import { test } from 'node:test';
import { openRooms } from '../../apps/server/rooms.mjs';
import { apply, beginWeek } from '../../packages/game-core/index.ts';
import { openBrowser } from './browser.mjs';
import { openSeededLan } from './seeded-lan.mjs';

const web = process.env.FASTLANE_WEB_URL ?? 'http://127.0.0.1:5173/';
const lan = process.env.FASTLANE_LAN_URL;
const browserOptions = { viewport: { width: 1366, height: 768 }, ignoreHTTPSErrors: true, reducedMotion: 'reduce' };
const board = page => page.locator('main#board');
const button = (scope, name) => scope.getByRole('button', { name, exact: typeof name === 'string' });
const dialog = (page, name) => page.getByRole('dialog', { name, exact: true });
const venue = (page, name) => page.getByRole('region', { name: name + ' venue', exact: true });
const cafeName = 'Poutine Palace';
const ownerName = 'QA Maple';
const peerName = 'QA Alder';

async function startLocal(page) {
  page.setDefaultTimeout(9_000);
  await page.goto(web);
  await button(page, 'Play on one screen').click();
  await page.getByLabel('Player 1', { exact: true }).fill(ownerName);
  await page.getByLabel('Player 2', { exact: true }).fill(peerName);
  await page.getByLabel('Town seed', { exact: true }).fill('42');
  await button(page, 'Start game').click();
  await button(page, 'Ready').click();
}

async function startLan(browser) {
  const options = { ...browserOptions, baseURL: new URL(lan).origin };
  const [host, owner, peer] = await Promise.all([1, 2, 3].map(() => browser.newPage(options)));
  for (const page of [host, owner, peer]) page.setDefaultTimeout(9_000);
  await host.goto('/');
  await host.getByRole('link', { name: 'Play at the same time', exact: true }).click();
  await host.getByLabel('Player capacity').selectOption('2');
  const response = host.waitForResponse(reply => new URL(reply.url()).pathname === '/api/rooms');
  await button(host, 'Create room').click();
  const { snapshot: { code } } = await (await response).json();
  for (const [page, name] of [[owner, ownerName], [peer, peerName]]) {
    await page.goto('/network');
    await page.getByLabel('Room code', { exact: true }).fill(code);
    await button(page, 'Find room').click();
    await page.getByLabel('Player name', { exact: true }).fill(name);
    await button(page, 'Join room').click();
    await page.getByText('Waiting for host to start', { exact: true }).waitFor();
  }
  await button(host, 'Start game').click();
  await Promise.all([owner, peer].map(page => button(page, 'End Week').waitFor()));
  return { host, owner, peer, code };
}

async function rideAndUseFinalHours(page) {
  await button(page, 'Phone').click();
  await button(dialog(page, 'Phone'), 'Travel').click();
  const transport = dialog(page, 'Travel');
  await transport.getByRole('combobox', { name: 'Travel mode', exact: true }).selectOption('rideshare');
  await transport.getByText('Travel mode set to Rideshare.', { exact: true }).waitFor();
  await button(transport, 'Back to Phone').click();
  await button(dialog(page, 'Phone'), 'Close Phone').click();
  await button(page, 'Go to Work').click();
  const cafe = venue(page, cafeName);
  await cafe.waitFor();
  const greeting = button(cafe, 'Dismiss greeting');
  if (await greeting.isVisible()) await greeting.click();
  const hud = page.locator('.hud');
  await hud.getByText('57h 30m', { exact: true }).waitFor();
  await hud.getByText('$1987.00', { exact: true }).waitFor();
  await button(cafe, 'Work for week').click();
  await hud.getByText('0h', { exact: true }).waitFor();
  await cafe.getByText(/worked 57h 30m/i).first().waitFor();
  assert(await cafe.isVisible(), 'The final action leaves the shop open');
  await cafe.locator('[data-item="garden-poutine"]').click();
  await button(cafe, /^Buy Garden Salad Poutine/).click();
  await cafe.locator('.purchase').getByText(/Bought Garden Salad Poutine for \$19\.00/).waitFor();
  await hud.getByText('$2614.88', { exact: true }).waitFor();
  return cafe;
}

async function assertWaitingPrivacy(page) {
  assert.equal(await board(page).locator('.hud .stats, .map-shortcuts, .destination, .venue, .transit').count(), 0);
  assert.doesNotMatch(await board(page).textContent(), /Garden Salad Poutine|\$2614\.88/);
}

async function session(page) {
  const response = await page.request.get('/api/session');
  assert(response.ok(), await response.text());
  return (await response.json()).snapshot;
}

async function recapValue(page, name) {
  const recap = dialog(page, 'Previous Week Recap');
  const label = recap.locator('dt').getByText(name, { exact: true });
  return label.evaluate(node => node.nextElementSibling.textContent);
}

async function dismissNotices(page) {
  for (const name of ['Dismiss weekend', 'Dismiss hours notice', 'Dismiss employment update', 'Dismiss housing notice']) {
    const notice = button(page, name);
    if (await notice.isVisible()) await notice.click();
  }
}

async function blankMapPoint(page) {
  const point = await page.locator('.map-frame').evaluate(frame => {
    const box = frame.getBoundingClientRect();
    for (let y = Math.max(5,box.top + 12);y < Math.min(innerHeight-5,box.bottom-12);y += 20) {
      for (let x = Math.max(5,box.left + 12);x < Math.min(innerWidth-70,box.right-55);x += 20) {
        if ([x,x+12,x+42].every(at => {
          const hit = document.elementFromPoint(at,y);
          return frame.contains(hit) && !hit.closest('button,a,input,select,label,[role=button]');
        })) return {x,y};
      }
    }
    return null;
  });
  assert(point,'The current VGA board has an exposed non-interactive patch');
  return point;
}

async function clickBlank(page) {
  const {x,y} = await blankMapPoint(page);
  await page.mouse.click(x,y);
}

async function exposeBuilding(page, excluded) {
  const hit = await page.locator('.map-frame .destination').evaluateAll((stops,excluded) => {
    for (const node of stops) {
      if (node.dataset.go === excluded) continue;
      const box = node.getBoundingClientRect();
      for (const dx of [.2,.5,.8]) for (const dy of [.2,.5,.8]) {
        const x = box.left + dx*box.width;
        const y = box.top + dy*box.height;
        if (box.width && box.height && node.contains(document.elementFromPoint(x,y))) return {x,y,name:node.getAttribute('aria-label')};
      }
    }
    return null;
  },excluded);
  assert(hit,'A different building can be reached from the exposed map');
  return hit;
}

test('A real blank board click dismisses a local venue, while inside, drag, right click and Phone preserve it', {timeout:60_000},async () => {
  const browser = await openBrowser({confirmTravelDestination:false});
  try {
    const page = await browser.newPage(browserOptions);
    await startLocal(page);
    await button(page,'Go to Work').click();
    const cafe = venue(page,cafeName);
    await cafe.waitFor();
    const dismiss = button(cafe,'Dismiss greeting');
    if (await dismiss.isVisible()) await dismiss.click();
    const before = await page.locator('.hud .stats').innerText();
    await cafe.getByRole('heading',{name:cafeName,exact:true}).click();
    assert(await cafe.isVisible());
    const {x,y} = await blankMapPoint(page);
    await page.mouse.click(x,y,{button:'right'});
    assert(await cafe.isVisible());
    await page.mouse.move(x,y);
    await page.mouse.down();
    await page.mouse.move(x+42,y,{steps:5});
    await page.mouse.up();
    assert(await cafe.isVisible());
    await page.locator('.map-frame').dispatchEvent('click',{button:0,detail:1});
    assert(await cafe.isVisible());

    await button(page,'Phone').click();
    await dialog(page,'Phone').waitFor();
    await page.mouse.click(x,y);
    assert(await dialog(page,'Phone').isVisible());
    await button(dialog(page,'Phone'),'Close Phone').click();
    assert(await cafe.isVisible());
    await clickBlank(page);
    await cafe.waitFor({state:'hidden'});
    assert.equal(await page.locator('.hud .stats').innerText(),before);
    await button(page,'Go to Work').click();
    await cafe.waitFor();
    const whileReopened = button(cafe,'Dismiss greeting');
    if (await whileReopened.isVisible()) await whileReopened.click();
    const meal = button(cafe,'Garden Salad Poutine');
    await meal.click();
    assert.equal(await meal.getAttribute('aria-expanded'),'true');
    await page.keyboard.down('Escape');
    await page.keyboard.down('Escape');
    await page.keyboard.up('Escape');
    assert.equal(await meal.getAttribute('aria-expanded'),'false');
    assert(await meal.evaluate(node=>node===document.activeElement));
    assert(await cafe.isVisible());
    const stop = await exposeBuilding(page,'poutine');
    await page.mouse.click(stop.x,stop.y);
    await venue(page,stop.name).waitFor();
    assert.equal(await dialog(page,'Travel review').count(),0);
  } finally {
    await browser.close();
  }
});

test('Changing the camera closes an open local venue and cancels an uncommitted fare without spending it', {timeout:60_000},async () => {
  const browser = await openBrowser();
  try {
    const page = await browser.newPage(browserOptions);
    await startLocal(page);
    await button(page,'Go to Work').click();
    const cafe = venue(page,cafeName);
    await cafe.waitFor();
    const map = page.getByRole('combobox',{name:'Map view',exact:true});
    const before = await page.locator('.hud .stats').innerText();
    await map.selectOption({label:'Main Street'});
    await cafe.waitFor({state:'hidden'});
    assert.equal(await page.locator('.hud .stats').innerText(),before);
    await button(page,'Go to Work').click();
    await cafe.waitFor();
    await button(page,'Show City Map').click();
    await cafe.waitFor({state:'hidden'});
    await page.locator('.map-frame[data-map="city"]').waitFor();

    await button(page,'Go to Work').click();
    await cafe.waitFor();
    const stop = await exposeBuilding(page,'poutine');
    await page.mouse.click(stop.x,stop.y);
    const review = dialog(page,'Travel review');
    await review.waitFor();
    await review.getByRole('radio',{name:'Rideshare',exact:true}).check();
    await page.getByRole('combobox',{name:'Map view',exact:true}).selectOption({label:'South End'});
    await review.waitFor({state:'hidden'});
    await cafe.waitFor({state:'hidden'});
    assert.equal(await page.locator('.hud .stats').innerText(),before);
    assert.equal(await page.locator('.transit').count(),0);
    await button(page,'Go to Work').click();
    await cafe.waitFor();
  } finally {
    await browser.close();
  }
});

test('An exposed map stop leaves a zero-hour venue, settles the outgoing local seat, and books no new trip', {
  timeout: 60_000,
}, async () => {
  const browser = await openBrowser();
  try {
    const page = await browser.newPage(browserOptions);
    await startLocal(page);
    const cafe = await rideAndUseFinalHours(page);
    const exposed = await page.locator('.map-frame .destination').evaluateAll(stops => stops.find(node => {
      if (node.dataset.go === 'poutine') return false;
      const { x, y, width, height } = node.getBoundingClientRect();
      return width > 0 && height > 0 && node.contains(document.elementFromPoint(x + width / 2, y + height / 2));
    })?.getAttribute('aria-label'));
    assert(exposed, 'The current map leaves an exposed stop');
    const stop = button(page, exposed);
    const stale = await stop.elementHandle();
    await stop.click();
    const handoff = page.getByRole('heading', { name: 'Pass to ' + peerName, exact: true });
    await handoff.waitFor();
    await stale.evaluate(node => node.click());
    await assertWaitingPrivacy(page);
    assert.equal(await dialog(page, 'Travel review').count(), 0);

    await button(page, 'Ready').click();
    await page.locator('.hud').getByText('$2000.00', { exact: true }).waitFor();
    await page.locator('.hud').getByText('60h', { exact: true }).waitFor();
    assert.equal(await venue(page, exposed).count(), 0);
    await button(page, 'End Week').click();
    await page.getByRole('region',{name:'Start of week'}).getByRole('heading',{name:new RegExp(`^Week \\d+ - ${RegExp.escape(ownerName)}$`)}).waitFor();
    await button(page, 'Ready').click();
    await dismissNotices(page);
    await button(page, 'Phone').click();
    await button(dialog(page, 'Phone'), 'Previous Week Recap').click();
    assert.equal(await recapValue(page, 'Cash'), '$2614.88');
    assert.equal(await recapValue(page, 'Fares'), '$13.00');
    assert.equal(await recapValue(page, 'Purchases'), '$19.00');
    assert.equal(await recapValue(page, 'Ended at'), cafeName);
  } finally {
    await browser.close();
  }
});

for (const [method,depart] of [
  ['board click',clickBlank],
  ['camera change',page=>page.getByRole('combobox',{name:'Map view',exact:true}).selectOption({label:'South End'})],
]) test(`A local final-hour ${method} settles once and leaves the next seat behind Ready`, {timeout:55_000},async () => {
  const browser = await openBrowser();
  try {
    const page = await browser.newPage(browserOptions);
    await startLocal(page);
    await rideAndUseFinalHours(page);
    await depart(page);
    await page.getByRole('heading',{name:'Pass to '+peerName,exact:true}).waitFor();
    await assertWaitingPrivacy(page);
    assert.equal(await dialog(page,'Travel review').count(),0);
    assert(await button(page,'Ready').isVisible());
    await button(page,'Ready').click();
    await page.locator('.hud').getByText('60h',{exact:true}).waitFor();
    await page.locator('.hud').getByText('$2000.00',{exact:true}).waitFor();
    assert.equal(await page.locator('.venue, .transit').count(),0);
    await button(page,'End Week').click();
    await page.getByRole('region',{name:'Start of week'}).getByRole('heading',{name:new RegExp(`^Week \\d+ - ${RegExp.escape(ownerName)}$`)}).waitFor();
    await button(page,'Ready').click();
    await dismissNotices(page);
    await button(page,'Phone').click();
    await button(dialog(page,'Phone'),'Previous Week Recap').click();
    assert.equal(await recapValue(page,'Fares'),'$13.00');
    assert.equal(await recapValue(page,'Purchases'),'$19.00');
    assert.equal(await recapValue(page,'Ended at'),cafeName);
  } finally {
    await browser.close();
  }
});

for (const [method,depart] of [
  ['quick destination',page=>button(page,'Go to University').click()],
  ['blank board click',clickBlank],
]) test(`A LAN ${method} at the final hour settles once and stays private without requesting travel`, {
  timeout: 60_000, skip: !lan,
}, async () => {
  const browser = await openBrowser();
  try {
    const { host, owner, peer, code } = await startLan(browser);
    await button(host, 'Enable TV display').click();
    const opened = host.context().waitForEvent('page');
    await host.getByRole('link', { name: 'Open TV display', exact: true }).click();
    const tv = await opened;
    await tv.getByRole('heading', { name: 'Room ' + code, exact: true }).waitFor();
    await rideAndUseFinalHours(owner);
    const before = (await session(owner)).player;
    assert(before.settleOnVenueExit);
    const initialPeer = (await session(peer)).player;
    const departures = [];
    owner.on('request', request => {
      if (request.method() === 'POST' && new URL(request.url()).pathname === '/api/action') {
        departures.push(request.postDataJSON()?.command?.type);
      }
    });
    await depart(owner);
    await owner.getByText(/Waiting for other players/i).waitFor();
    assert.deepEqual(departures, ['closeVenue']);
    const settled = (await session(owner)).player;
    assert.deepEqual([settled.phase, settled.location, settled.minutes, settled.cash, settled.trip],
      ['finished', 'poutine', 0, before.cash, undefined]);
    assert.deepEqual([settled.recap.endedAt, settled.recap.endedEnRouteTo, settled.recap.fares, settled.recap.purchases],
      ['poutine', undefined, 1300, 1900]);
    const finalPeer = (await session(peer)).player;
    assert.deepEqual([finalPeer.location, finalPeer.cash, finalPeer.minutes],
      [initialPeer.location, initialPeer.cash, initialPeer.minutes]);
    for (const publicPage of [owner, host, tv]) await assertWaitingPrivacy(publicPage);
    assert.doesNotMatch(JSON.stringify(await session(host)), /"(?:cash|minutes|settleOnVenueExit|fares|purchases)"\s*:/);
    assert.equal((await session(host)).game.seats.find(seat => seat.id === 1).location, 'poutine');
  } finally {
    await browser.close();
  }
});

test('LAN camera preserves an active route and blank click and Escape close the visit without affecting another seat', {
  timeout:65_000,skip:!lan,
},async () => {
  const browser = await openBrowser({confirmTravelDestination:false});
  try {
    const {host,owner,peer} = await startLan(browser);
    const peerBefore = (await session(peer)).player;
    const reply = owner.waitForResponse(response=>new URL(response.url()).pathname==='/api/action' &&
      response.request().postDataJSON()?.command?.type==='travel');
    await button(owner,'Go to Work').click();
    const ride = (await (await reply).json()).snapshot.player.trip;
    assert.equal(ride.destination,'poutine');
    await owner.locator('.transit').waitFor();
    await owner.getByRole('combobox',{name:'Map view',exact:true}).selectOption({label:'Main Street'});
    const during = (await session(owner)).player.trip;
    assert.deepEqual(during,ride);
    const cafe = venue(owner,cafeName);
    await cafe.waitFor();
    const arrived = (await session(owner)).player;
    assert.equal(arrived.location,'poutine');
    const actions = [];
    owner.on('request',request=>{
      if (request.method()==='POST' && new URL(request.url()).pathname==='/api/action') actions.push(request.postDataJSON().command.type);
    });
    await clickBlank(owner);
    await cafe.waitFor({state:'hidden'});
    assert.deepEqual(actions,['closeVenue']);
    await button(owner,'Go to Work').click();
    await cafe.waitFor();
    const greeting=button(cafe,'Dismiss greeting');
    if (await greeting.isVisible()) await greeting.click();
    const meal = button(cafe,'Garden Salad Poutine');
    await meal.click();
    assert.equal(await meal.getAttribute('aria-expanded'),'true');
    await owner.keyboard.press('Escape');
    assert.equal(await meal.getAttribute('aria-expanded'),'false');
    assert(await meal.evaluate(node=>node===document.activeElement));
    assert(await cafe.isVisible());
    assert.deepEqual(actions,['closeVenue']);
    await owner.keyboard.press('Escape');
    await cafe.waitFor({state:'hidden'});
    assert.deepEqual(actions,['closeVenue','closeVenue']);
    const closed = (await session(owner)).player;
    assert.deepEqual([closed.phase,closed.location,closed.cash,closed.minutes,closed.trip],
      ['playing',arrived.location,arrived.cash,arrived.minutes,undefined]);
    assert.deepEqual((await session(peer)).player,peerBefore);
    await assertWaitingPrivacy(host);
  } finally {
    await browser.close();
  }
});

function preparedRoom() {
  const rooms = openRooms(':memory:', { grace: 30_000, briefing: 300, changed: () => {} });
  const now = Date.now();
  const { room } = rooms.create({ capacity: 2, mode: 'simultaneous', seed: 42, startingCash: 200000 }, now);
  const tokens = [ownerName, peerName].map(name => {
    const { token, seat } = rooms.join(room, name, undefined, now);
    rooms.setPresence(room, seat, true, now);
    return token;
  });
  rooms.start(room, now);
  room.match = beginWeek(room.match);
  room.briefingUntil = null;
  return { room, tokens, now };
}

function openingWithoutTime() {
  const { room, tokens, now } = preparedRoom();
  for (const seat of [1, 2]) {
    const result = apply(room.match, { type: 'endWeek', id: 'seeded-end-' + seat, week: 1, seat }, now);
    assert(result.receipt.ok);
    room.match = result.state;
  }
  // This uses the real Week 2 preparation and spends its full allowance on carryover.
  room.match.seats[0].actionCarryover = 3600;
  room.match = beginWeek(room.match);
  room.briefingUntil = null;
  return { room, tokens };
}

async function connectSaved(browser, stage, room, tokens) {
  return Promise.all(tokens.map(async token => {
    const page = await browser.newPage({ ...browserOptions, baseURL: stage.baseURL });
    page.setDefaultTimeout(9_000);
    await page.context().addCookies([{ url: stage.baseURL, name: 'flf_session', value: room.code + '.' + token, httpOnly: true }]);
    await page.goto('/network');
    await button(page, 'End Week').waitFor();
    return page;
  }));
}

test('Opening at zero hours still permits closing and reopening a home without settling until End Week', {
  timeout: 50_000,
}, async () => {
  const { room, tokens } = openingWithoutTime();
  const stage = await openSeededLan(room);
  let browser;
  try {
    browser = await openBrowser({ confirmTravelDestination: false });
    const [owner, peer] = await connectSaved(browser, stage, room, tokens);
    await dismissNotices(owner);
    const start = (await session(owner)).player;
    assert.deepEqual([start.phase, start.minutes, start.location, start.settleOnVenueExit], ['playing', 0, 'slum', false]);
    const home = venue(owner, 'Slum Lord Apartments');
    await button(owner, 'Go Home').click();
    await home.waitFor();
    const exposed = await owner.locator('.map-frame .destination').evaluateAll(stops => stops.find(node => {
      if (node.dataset.go === 'slum') return false;
      const { x, y, width, height } = node.getBoundingClientRect();
      return width > 0 && height > 0 && node.contains(document.elementFromPoint(x + width / 2, y + height / 2));
    })?.getAttribute('aria-label'));
    assert(exposed);
    await button(owner, exposed).click();
    assert.equal((await session(owner)).player.phase, 'playing');
    assert.equal(await dialog(owner, 'Travel review').count(), 0);
    if (await home.isVisible()) await button(home, 'Close venue').click();
    await home.waitFor({ state: 'hidden' });
    await button(owner, 'Go Home').click();
    await home.waitFor();
    await clickBlank(owner);
    await home.waitFor({state:'hidden'});
    assert.equal((await session(owner)).player.phase,'playing');
    await button(owner,'Go Home').click();
    await home.waitFor();
    const reopened = (await session(owner)).player;
    assert.deepEqual([reopened.phase, reopened.minutes, reopened.cash, reopened.ledger.fares],
      ['playing', 0, start.cash, 0]);
    await button(owner, 'End Week').click();
    await owner.getByText(/Waiting for other players/i).waitFor();
    const finished = (await session(owner)).player;
    assert.deepEqual([finished.phase, finished.recap.endedAt, finished.recap.fares], ['finished', 'slum', 0]);
    assert.equal((await session(peer)).player.phase, 'playing');
  } finally {
    try { await browser?.close(); } finally { await stage.close(); }
  }
});

test('The current venue and a protested destination leave a final-hour result open until a valid departure', {
  timeout: 45_000,
}, async () => {
  const { room, tokens } = preparedRoom();
  room.match.seats[0].location = 'poutine';
  room.match.seats[0].minutes = 30;
  room.match.town.events.workplaceProtest = { venue: 'uni' };
  const stage = await openSeededLan(room);
  let browser;
  try {
    browser = await openBrowser({ confirmTravelDestination: false });
    const [owner, peer] = await connectSaved(browser, stage, room, tokens);
    await button(owner, 'Go to Work').click();
    const cafe = venue(owner, cafeName);
    await cafe.waitFor();
    await button(cafe, 'Work for week').click();
    await owner.locator('.hud').getByText('0h', { exact: true }).waitFor();
    const final = (await session(owner)).player;
    assert(final.settleOnVenueExit);
    await button(owner, 'Go to Work').click();
    assert(await cafe.isVisible());
    await button(owner, 'Go to University').click();
    await owner.getByText('Bovine University is closed this week due to a protest.', { exact: true }).waitFor();
    assert(await cafe.isVisible());
    const stayed = (await session(owner)).player;
    assert.deepEqual([stayed.phase, stayed.location, stayed.cash, stayed.ledger.fares],
      ['playing', 'poutine', final.cash, 0]);
    await button(owner, 'Go Home').click();
    await owner.getByText(/Waiting for other players/i).waitFor();
    const settled = (await session(owner)).player;
    assert.deepEqual([settled.phase, settled.recap.endedAt, settled.recap.fares, settled.cash],
      ['finished', 'poutine', 0, final.cash]);
    assert.equal((await session(peer)).player.phase, 'playing');
  } finally {
    try { await browser?.close(); } finally { await stage.close(); }
  }
});
