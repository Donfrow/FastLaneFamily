import assert from 'node:assert/strict';
import { test } from 'node:test';
import { openBrowser } from './browser.mjs';

const web = process.env.FASTLANE_WEB_URL ?? 'http://127.0.0.1:5173/';
const lan = process.env.FASTLANE_LAN_URL;
const board = page => page.locator('main#board');
const button = (scope, name) => scope.getByRole('button', { name, exact: typeof name === 'string' });
const dialog = (page, name) => page.getByRole('dialog', { name, exact: true });
const venue = (page, name) => page.getByRole('region', { name: name + ' venue', exact: true });
const city = page => button(board(page), /^(?:Show )?City Map$/i);
const travelReview = page => dialog(page, 'Travel review');
const privateControls = [/^Go to Work$/i, /^Fast Food$/i, /^Go Home$/i, /^Go to University$/i, /^Phone$/i, /^End Week$/i];

async function stageLocal(page) {
  await page.goto(web);
  await button(page, 'Play on one screen').click();
  await page.getByLabel('Player 1', { exact: true }).fill('QA Maple');
  await page.getByLabel('Player 2', { exact: true }).fill('QA Alder');
  await page.getByLabel('Town seed', { exact: true }).fill('42');
  await button(page, 'Start game').click();
  await assertPublic(page);
  await button(page, 'Ready').click();
}

async function balances(page) {
  const stats = await page.locator('.hud .stats').innerText();
  const cash = stats.match(/Cash\s*\$([\d,.]+)/);
  const hours = stats.match(/Hours\s*(?:(\d+)h)?\s*(?:(\d+)m)?/);
  assert(cash && hours, stats);
  return {
    cash: Math.round(Number(cash[1].replaceAll(',', '')) * 100),
    minutes: Number(hours[1] ?? 0) * 60 + Number(hours[2] ?? 0),
  };
}

async function assertActiveControls(page) {
  for (const label of privateControls) assert(await button(board(page), label).isVisible(), label.toString());
  assert(await city(page).isVisible());
  assert.equal(await board(page).getByText('Destinations', { exact: true }).count(), 0);
  const shortcuts = board(page).getByRole('group', { name: 'Map shortcuts', exact: true }).getByRole('button');
  assert.deepEqual(await shortcuts.evaluateAll(nodes => nodes.map(node => node.dataset.mapIcon)),
    ['work', 'food', 'home', 'university', 'phone', 'city']);
}

async function assertPublic(page) {
  for (const label of privateControls) assert.equal(await button(board(page), label).count(), 0, label.toString());
  assert.equal(await board(page).locator('.hud .stats, [data-workplace], .purchase').count(), 0);
}

async function preference(page, next) {
  await button(page, 'Phone').click();
  await button(dialog(page, 'Phone'), 'Game Settings').click();
  const settings = dialog(page, 'Game Settings');
  const field = settings.getByRole('checkbox', { name: 'Confirm Travel Destination', exact: true });
  const before = await field.isChecked();
  if (next !== undefined) {
    await field.setChecked(next);
    assert.equal(await field.isChecked(), next);
  }
  await button(settings, 'Back to Phone').click();
  await button(dialog(page, 'Phone'), 'Close Phone').click();
  return before;
}

async function travelMode(page, choice) {
  await button(page, 'Phone').click();
  await button(dialog(page, 'Phone'), 'Travel').click();
  const transport = dialog(page, 'Travel');
  await transport.getByRole('combobox',{name:'Travel mode',exact:true}).selectOption({label:choice});
  await transport.getByText(new RegExp('^Current mode ' + choice)).waitFor();
  await closeTravelPhone(page);
}

async function closeTravelPhone(page) {
  await button(dialog(page, 'Travel'), 'Back to Phone').click();
  await button(dialog(page, 'Phone'), 'Close Phone').click();
}

async function goCity(page) {
  await city(page).click();
  await board(page).locator('.map-frame[data-map="city"]').waitFor();
}

async function directTrip(page, control, destination, pointer = 'click') {
  await control[pointer]();
  const target = venue(page, destination);
  await target.or(travelReview(page)).first().waitFor();
  assert.equal(await travelReview(page).count(), 0, destination + ' should not open an optional review');
  await target.waitFor();
  return target;
}

test('A fresh local controller uses literal map controls and optional reviews only for map arrivals', { timeout: 55_000 }, async () => {
  const browser = await openBrowser({ confirmTravelDestination: false });
  try {
    const page = await browser.newPage({ viewport: { width: 390, height: 844 }, hasTouch: true, isMobile: true, reducedMotion: 'reduce', ignoreHTTPSErrors: true });
    page.setDefaultTimeout(9_000);
    await stageLocal(page);
    await assertActiveControls(page);
    assert.equal(await preference(page), false);
    await travelMode(page, 'Rideshare');
    const starting = await balances(page);
    await directTrip(page, button(page, 'Dollarish'), 'Dollarish', 'tap');
    assert.deepEqual(await balances(page), { cash: starting.cash - 600, minutes: starting.minutes - 30 });
    await board(page).locator('.map-frame[data-map="west"]').waitFor();

    const shop = venue(page, 'Dollarish');
    await button(shop, 'Close venue').tap();
    const arrival = await balances(page);
    assert.equal(await city(page).getAttribute('aria-pressed'), 'false');
    await goCity(page);
    assert.equal(await city(page).getAttribute('aria-pressed'), 'true');
    assert.deepEqual(await balances(page), arrival);
    await travelMode(page, 'Walk');
    assert.equal(await preference(page, true), false);

    await button(page, 'Poutine Palace').tap();
    const review = travelReview(page);
    await review.waitFor();
    assert(await review.getByRole('radio', { name: 'Walk', exact: true }).isChecked());
    const quote = await review.innerText();
    assert.match(quote, /3h 30m/);
    assert.match(quote, /\$0\.00/);
    await button(review, 'Cancel').tap();
    assert.deepEqual(await balances(page), arrival);

    const university = await directTrip(page, button(page, /^Go to University$/i), 'Bovine University', 'tap');
    assert.deepEqual(await balances(page), { cash: arrival.cash, minutes: arrival.minutes - 360 });
    await button(university, 'Close venue').tap();
    const home = await directTrip(page, button(page, /^Go Home$/i), 'Slum Lord Apartments', 'tap');
    assert.deepEqual(await balances(page), { cash: arrival.cash, minutes: arrival.minutes - 360 - 420 });
    await button(home, 'Close venue').tap();
    await directTrip(page, button(page, /^Fast Food$/i), 'Poutine Palace', 'tap');
    assert.deepEqual(await balances(page), { cash: arrival.cash, minutes: arrival.minutes - 360 - 420 - 270 });
    await button(page, 'End Week').tap();
    await page.getByRole('heading', { name: 'Pass to QA Alder', exact: true }).waitFor();
    await assertPublic(page);
    assert.doesNotMatch(await board(page).textContent(), /\$\d|Meals this week|Catalog and services/);
  } finally {
    await browser.close();
  }
});

test('A local partial route spends its available time without an optional arrival confirmation', { timeout: 45_000 }, async () => {
  const browser = await openBrowser({ confirmTravelDestination: false });
  try {
    const page = await browser.newPage({ viewport: { width: 1366, height: 768 }, reducedMotion: 'reduce', ignoreHTTPSErrors: true });
    page.setDefaultTimeout(9_000);
    await stageLocal(page);
    await travelMode(page, 'Rideshare');
    const cafe = await directTrip(page, button(page, 'Poutine Palace'), 'Poutine Palace');
    const greeting = button(cafe, 'Dismiss greeting');
    if (await greeting.isVisible()) await greeting.click();
    for (let count = 1; count <= 7; count++) {
      await button(cafe, 'Work shift').click();
      assert.equal((await balances(page)).minutes, 3450 - count * 480);
    }
    await button(cafe, 'Close venue').click();
    await travelMode(page, 'Walk');
    await preference(page, true);
    await goCity(page);
    assert.equal((await balances(page)).minutes, 90);
    await button(page, 'Lucky Strike Casino').click();
    const handoff = page.getByRole('heading', { name: 'Pass to QA Alder', exact: true });
    await handoff.or(travelReview(page)).first().waitFor();
    assert.equal(await travelReview(page).count(), 0);
    assert.equal(await venue(page, 'Lucky Strike Casino').count(), 0);
    await handoff.waitFor();
    await assertPublic(page);
  } finally {
    await browser.close();
  }
});

async function session(page) {
  const reply = await page.request.get('/api/session');
  assert(reply.ok());
  return (await reply.json()).snapshot;
}

async function stageLan(browser) {
  const options = { baseURL: new URL(lan).origin, viewport: { width: 1366, height: 768 }, ignoreHTTPSErrors: true, reducedMotion: 'reduce' };
  const [host, owner, peer] = await Promise.all([1, 2, 3].map(() => browser.newPage(options)));
  for (const page of [host, owner, peer]) page.setDefaultTimeout(9_000);
  await host.goto('/');
  await host.getByRole('link', { name: 'Play at the same time', exact: true }).click();
  await host.getByLabel('Player capacity').selectOption('2');
  const create = host.waitForResponse(reply => new URL(reply.url()).pathname === '/api/rooms');
  await button(host, 'Create room').click();
  const { snapshot: { code } } = await (await create).json();
  for (const [page, name] of [[owner, 'QA Oak'], [peer, 'QA Willow']]) {
    await page.goto('/network');
    await page.getByLabel('Room code', { exact: true }).fill(code);
    await button(page, 'Find room').click();
    await page.getByLabel('Player name', { exact: true }).fill(name);
    await button(page, 'Join room').click();
    await page.getByText('Waiting for host to start', { exact: true }).waitFor();
  }
  await button(host, 'Start game').click();
  await Promise.all([owner, peer].map(page => button(page, 'End Week').waitFor()));
  await button(host, 'Enable TV display').click();
  const opened = host.context().waitForEvent('page');
  await host.getByRole('link', { name: 'Open TV display', exact: true }).click();
  const tv = await opened;
  await tv.getByRole('heading', { name: 'Room ' + code, exact: true }).waitFor();
  return { host, owner, peer, tv };
}

test('LAN grants literal actions privately and still confirms the paid fallback on a quick shortcut', {
  timeout: 70_000, skip: !lan,
}, async () => {
  const browser = await openBrowser({ confirmTravelDestination: false });
  try {
    const { host, owner, peer, tv } = await stageLan(browser);
    await Promise.all([host, tv].map(assertPublic));
    await assertActiveControls(owner);
    await assertActiveControls(peer);
    assert.equal(await preference(owner), false);
    await travelMode(owner, 'Rideshare');
    const before = (await session(owner)).player;
    const home = (await session(peer)).player;
    const shop = await directTrip(owner, button(owner, 'Dollarish'), 'Dollarish');
    const boughtFare = (await session(owner)).player;
    assert.deepEqual([boughtFare.location, boughtFare.cash, boughtFare.minutes, boughtFare.ledger.fares],
      ['dollar', before.cash - 600, before.minutes - 30, 600]);
    assert.equal((await session(peer)).player.location, home.location);
    assert.deepEqual(await balances(peer), { cash: home.cash, minutes: home.minutes });
    await button(shop, 'Close venue').click();
    await goCity(owner);

    // The new trip crosses Corner Stop on its way toward work. Redirecting along
    // that same road makes the total, including covered distance, deterministic.
    await preference(owner, true);
    await button(owner, /^Go to Work$/i).click();
    await owner.locator('.transit').filter({ hasText: 'Traveling to Poutine Palace' }).waitFor();
    const redirected = owner.waitForResponse(reply => new URL(reply.url()).pathname === '/api/action' &&
      reply.request().postDataJSON()?.command?.type === 'redirectTravel');
    await button(owner, 'Corner Stop Convenience').click();
    const reroute = await (await redirected).json();
    assert.equal(reroute.receipt.ok, true);
    assert.equal(reroute.snapshot.player.trip.destination, 'corner');
    assert.equal(reroute.snapshot.player.trip.hold, undefined);
    assert.equal(await dialog(owner, 'Review redirect').count(), 0);
    await venue(owner, 'Corner Stop Convenience').waitFor();
    const atCorner = (await session(owner)).player;
    assert.deepEqual([atCorner.cash, atCorner.minutes, atCorner.ledger.fares],
      [boughtFare.cash - 800, boughtFare.minutes - 60, 1400]);
    await button(venue(owner, 'Corner Stop Convenience'), 'Close venue').click();
    assert.equal(await preference(owner, false), true);

    await button(owner, 'Phone').click();
    await button(dialog(owner, 'Phone'), 'Travel').click();
    const transport = dialog(owner, 'Travel');
    const modes = transport.getByRole('combobox',{name:'Travel mode',exact:true});
    assert.match(await modes.locator('option[value="chauffeur"]').textContent(),/\$1500\.00 per week/);
    await modes.selectOption('chauffeur');
    await transport.getByText('Chauffeur hired this week', { exact: true }).waitFor();
    await closeTravelPhone(owner);
    await button(owner, 'End Week').click();
    await owner.getByText(/Waiting for other players/i).waitFor();
    await assertPublic(owner);
    await button(peer, 'End Week').click();
    await owner.locator('.hud').getByText('Week 2', { exact: true }).waitFor();
    for (const label of ['Dismiss chauffeur notice', 'Dismiss weekend', 'Dismiss hours notice']) {
      const dismiss = button(owner, label);
      if (await dismiss.isVisible()) await dismiss.click();
    }
    const fallback = (await session(owner)).player;
    assert.equal(fallback.transport.fallback, true);
    assert.equal(await preference(owner), false);
    await button(owner, /^Go to Work$/i).click();
    const review = travelReview(owner);
    await review.getByText(/Chauffeur unavailable.*Rideshare/i).waitFor();
    await review.getByText('$22.00', { exact: true }).waitFor();
    assert.deepEqual(await balances(owner), { cash: fallback.cash, minutes: fallback.minutes });
    assert(!(await session(owner)).player.trip);
    await button(review, 'Confirm trip').click();
    await venue(owner, 'Poutine Palace').waitFor();
    const arrived = (await session(owner)).player;
    assert.deepEqual([arrived.cash, arrived.minutes, arrived.ledger.fares], [fallback.cash - 2200, fallback.minutes - 270, 2200]);
    assert.doesNotMatch(JSON.stringify(await session(host)), /"(?:cash|minutes|fares|transport|job)"\s*:/);
    await Promise.all([host, tv].map(assertPublic));
  } finally {
    await browser.close();
  }
});
