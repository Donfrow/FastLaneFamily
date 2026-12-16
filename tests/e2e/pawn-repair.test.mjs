import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import { test } from 'node:test';
import { localTurnNotice, openBrowser, screenshot } from './browser.mjs';

const localEntry = process.env.FASTLANE_WEB_URL ?? 'http://127.0.0.1:5173/';
const lanOrigin = process.env.FASTLANE_LAN_URL;
const firstName = 'QA Pawner';
const secondName = 'QA Buyer';
const fridge = 'WallyCool Barely Cool Mini Fridge';
const fridgeId = 'wally-mini-fridge';
const wally = ['Retail Park', 'Wallymart'];
const pawn = ['West End', 'Pawn Again'];
const bank = ['Main Street', 'Trusty Dollars Bank'];
const home = ['West End', 'Slum Lord Apartments'];
const btn = (scope, name) => scope.getByRole('button', { name, exact: typeof name === 'string' });

async function see(scope, text) {
  await scope.getByText(text, { exact: typeof text === 'string' }).first().waitFor();
}

async function visit(page, [district, name]) {
  const close = btn(page, 'Close venue');
  if (await close.isVisible()) {
    await close.click();
    await close.waitFor({ state: 'hidden' });
  }
  await page.getByRole('combobox', { name: 'Map view' }).selectOption({ label: district });
  await btn(page, name).click();
  const review = btn(page, 'Confirm trip');
  const place = page.getByRole('region', { name: `${name} venue` });
  try {
    await review.or(place).first().waitFor({ timeout: 8_000 });
    if (await review.isVisible()) await review.click();
    await place.waitFor({ timeout: 8_000 });
  } catch (error) {
    throw Error(`Entry to ${name} did not open. Browser displayed ${(await page.locator('main#board').innerText()).slice(0, 1600)}`, { cause: error });
  }
  await silenceGreeting(place);
  return place;
}

async function silenceGreeting(venue) {
  const close = btn(venue, 'Dismiss greeting');
  if (await close.isVisible()) await close.click();
}

async function cash(page) {
  const rendered = (await page.locator('.hud').innerText()).match(/Cash\s*\$([\d,]+\.\d{2})/i);
  assert(rendered);
  return Math.round(Number(rendered[1].replaceAll(',', '')) * 100);
}

async function retail(page, store, category, name, amount) {
  await silenceGreeting(store);
  await btn(store, category).click();
  await btn(store.locator('.catalog'), new RegExp('^' + name, 'i')).click();
  await btn(store, new RegExp('^Buy ' + name, 'i')).click();
  await see(store.locator('.purchase'), new RegExp('Bought ' + name, 'i'));
  assert((await store.locator('.purchase').innerText()).includes(amount));
}

async function pawning(page, store) {
  await silenceGreeting(store);
  await btn(store, 'Pawn').click();
  await btn(store.locator('.catalog'), `Pawn ${fridge}`).click();
  assert.equal(await page.getByRole('dialog', { name: 'Review pawn', exact: true }).count(),0);
  const review = store.getByRole('region', { name: 'Review pawn', exact: true });
  await see(review, /\$23\.75/);
  await see(review, /\$33\.25.*Week 5|Week 5.*\$33\.25/i);
  return review;
}

async function ready(page, name) {
  await btn(page, 'End Week').click();
  await localTurnNotice(page, name).waitFor();
  assert.doesNotMatch(await page.locator('main#board').textContent(), /\$\d|Pawn Again notices|Appliance repair notice|broke down|Food spoiled/);
  await btn(page, 'Ready').click();
}

test('Pawn and repair fixture follows the frozen V1 collateral terms and fridge record', async () => {
  const v1 = await readFile(new URL('../../reference/v1/fewsters-pawn-shop.js', import.meta.url), 'utf8');
  assert.match(v1, /loanWeeks:4,interest:0\.4/);
  assert.match(v1, /loanRate=0\.25/);
  assert.match(v1, /loanRate\+0\.10/);
  assert.match(v1, /dueWeek>=week/);
  const registry = JSON.parse(await readFile(new URL('../fixtures/v1-registry.json', import.meta.url), 'utf8'));
  const appliance = registry.storeItems.find(item => item.id === fridgeId);
  assert.equal(appliance.name, fridge);
  assert.equal(appliance.price, 95);
  assert.equal(appliance.breakChance, 0.14);
  assert.equal(appliance.capacity, 4);
});

test('Local browser pawns and redeems a fridge, then manually repairs and sells it', { timeout: 125_000 }, async () => {
  const browser = await openBrowser();
  try {
    const page = await browser.newPage({ viewport: { width: 1366, height: 768 }, reducedMotion: 'reduce' });
    const errors = [];
    page.on('pageerror', error => errors.push(error.message));
    await page.goto(localEntry);
    await btn(page, 'Play on one screen').click();
    await page.getByRole('textbox', { name: 'Player 1', exact: true }).fill(firstName);
    await page.getByRole('textbox', { name: 'Player 2', exact: true }).fill(secondName);
    await btn(page, 'Start game').click();
    await btn(page, 'Ready').click();
    await btn(page, 'Phone').click();
    await btn(page, 'Game Settings').click();
    const preferences = page.getByRole('dialog', { name: 'Game Settings' });
    await preferences.getByRole('checkbox', { name: 'Auto Eat' }).uncheck();
    await btn(preferences, 'Back to Phone').click();
    await btn(page, 'Close Phone').click();

    const store = await visit(page, wally);
    await retail(page, store, 'Appliances', fridge, '$95.00');
    await retail(page, store, 'Food', 'Dinner In a Box', '$16.00');
    await retail(page, store, 'Food', 'Fridge Door Fusilli', '$14.00');
    assert.equal(await cash(page), 187_500);

    const exchange = await visit(page, pawn);
    const draft = await pawning(page, exchange);
    await see(draft, /Food Capacity after removal:\s*4\/2/i);
    await see(draft, /Excess food spoils/i);
    await btn(draft, 'Cancel').click();
    assert.equal(await cash(page), 187_500);
    assert(await btn(exchange.locator('.catalog'),fridge).evaluate(button=>button===document.activeElement));
    await btn(exchange, `Pawn ${fridge}`).click();
    await btn(draft, 'Confirm pawn').click();
    await see(exchange, /Pawned.*\$23\.75.*\$33\.25/i);
    assert.equal(await cash(page), 189_875);
    await screenshot(page, 'pawn-collateral-receipt.png');
    const lowered = await visit(page, home);
    await see(lowered, /Cold storage\s*4\/2/);

    const redemption = await visit(page, pawn);
    await btn(redemption, 'Redeem').click();
    await btn(redemption.locator('.catalog'), new RegExp('^' + fridge)).click();
    await see(redemption.locator('.pawn-details'), /\$33\.25.*Week 5/i);
    await btn(redemption, `Redeem ${fridge}`).click();
    assert.equal(await page.getByRole('dialog', { name: 'Review redemption' }).count(),0);
    await see(redemption, /Redeemed.*\$33\.25/i);
    assert.equal(await cash(page), 186_550);
    await see(redemption, /No pawn tickets to redeem/i);

    const savings = await visit(page, bank);
    await savings.getByLabel('Amount ($)', { exact: true }).fill('1845.50');
    await btn(savings, 'Deposit').click();
    const deposit = page.getByRole('dialog', { name: 'Review deposit' });
    await btn(deposit, 'Confirm deposit').click();
    assert.equal(await cash(page), 2_000);

    await ready(page, secondName);
    await ready(page, firstName);
    await see(page, 'Week 2');
    if (await btn(page, 'Dismiss bank notice').isVisible()) await btn(page, 'Dismiss bank notice').click();
    const restored = await visit(page, home);
    await see(restored, /Cold storage\s*4\/4/);
    await ready(page, secondName);
    await ready(page, firstName);
    await see(page, 'Week 3');
    await see(page, 'Appliance repair notice');
    await see(page, /Repair it for \$14\.25/i);
    await see(page, 'Food spoiled');
    await btn(page, 'Dismiss repair notice').click();
    await btn(page, 'Dismiss spoilage notice').click();
    if (await btn(page, 'Dismiss bank notice').isVisible()) await btn(page, 'Dismiss bank notice').click();
    const failed = await visit(page, home);
    await see(failed, /Cold storage\s*0\/0/);
    await btn(failed, 'My Belongings').click();
    const belongings = page.getByRole('region', { name: 'My Belongings' });
    await btn(belongings, 'Appliances').click();
    await btn(belongings.locator('.catalog'), new RegExp('^' + fridge, 'i')).click();
    await see(belongings, /Repair quote\s*\$14\.25/);
    await btn(belongings, 'Repair').click();
    const repair = page.getByRole('dialog', { name: 'Review repair' });
    await see(repair, /\$14\.25/);
    await btn(repair, 'Cancel').click();
    assert.equal(await cash(page), 2_000);
    await btn(belongings, 'Repair').click();
    await btn(repair, 'Confirm repair').click();
    await see(belongings, /Repaired.*\$14\.25/i);
    assert.equal(await cash(page), 575);
    await btn(belongings, 'Food').click();
    await see(belongings, /Cold storage\s*0\/4/);
    await screenshot(page, 'pawn-manual-repair.png');

    const sale = await visit(page, pawn);
    await btn(sale, 'Sell').click();
    await btn(sale.locator('.catalog'), `Sell ${fridge}`).click();
    const saleReview = sale.getByRole('region', { name: 'Review sale', exact: true });
    assert.equal(await page.getByRole('dialog', { name: 'Review sale', exact: true }).count(),0);
    await see(saleReview, /\$33\.25/);
    await see(saleReview, /final.*Week 4/i);
    await btn(saleReview, 'Sell permanently').click();
    await see(sale, /Sold.*\$33\.25.*Week 4/i);
    assert.equal(await cash(page), 3_900);
    await btn(sale, 'Redeem').click();
    await see(sale, /No pawn tickets to redeem/i);
    await ready(page, secondName);
    assert.equal(await btn(page, 'Dismiss repair notice').count(), 0);
    assert.equal(await cash(page), 188_111);
    assert.deepEqual(errors, []);
  } finally {
    await browser.close();
  }
});

async function session(page) {
  const response = await page.request.get('/api/session');
  assert(response.ok());
  return (await response.json()).snapshot;
}

async function join(page, entry, code, name) {
  await page.goto(entry);
  await page.getByLabel('Room code', { exact: true }).fill(code);
  await btn(page, 'Find room').click();
  await page.getByLabel('Player name', { exact: true }).fill(name);
  await btn(page, 'Join room').click();
  await see(page, 'Waiting for host to start');
}

test('Deployed pawn ticket stays private through its last day and expires into one contested listing', {
  timeout: 125_000,
  skip: !lanOrigin && 'Set FASTLANE_LAN_URL to the deployed LAN origin',
}, async () => {
  const browser = await openBrowser();
  try {
    const baseURL = new URL(lanOrigin).origin;
    const entry = new URL('/network', baseURL).href;
    const options = { baseURL, ignoreHTTPSErrors: true, viewport: { width: 1366, height: 768 }, reducedMotion: 'reduce' };
    const host = await browser.newPage(options);
    const players = await Promise.all([0, 1].map(() => browser.newPage(options)));
    const errors = [];
    const frames = [];
    for (const page of [host, ...players]) page.on('pageerror', err => errors.push(err.message));
    host.on('websocket', socket => {
      if (new URL(socket.url()).pathname === '/live') socket.on('framereceived', ({ payload }) => frames.push(payload.toString()));
    });

    await host.goto(baseURL);
    await host.getByRole('link', { name: 'Play at the same time', exact: true }).click();
    await host.getByLabel('Player capacity').selectOption('2');
    const created = host.waitForResponse(response => new URL(response.url()).pathname === '/api/rooms');
    await btn(host, 'Create room').click();
    const { snapshot: { code } } = await (await created).json();
    await join(players[0], entry, code, firstName);
    await join(players[1], entry, code, secondName);
    await btn(host, 'Start game').click();
    await Promise.all(players.map(page => btn(page, 'End Week').waitFor()));

    const retailStore = await visit(players[0], wally);
    await retail(players[0], retailStore, 'Appliances', fridge, '$95.00');
    const pawnShop = await visit(players[0], pawn);
    const draft = await pawning(players[0], pawnShop);
    await btn(draft, 'Confirm pawn').click();
    await see(pawnShop, /Pawned.*\$23\.75/i);
    const pawned = (await session(players[0])).player;
    assert.equal(pawned.cash, 192_875);
    assert.equal(pawned.food.coldCapacity, 2);
    assert.equal(pawned.pawn.tickets.length, 1);
    assert.equal(pawned.pawn.tickets[0].dueWeek, 5);
    assert.deepEqual((await session(players[1])).player.pawn.tickets, []);

    for (const week of [1, 2, 3, 4]) {
      await Promise.all(players.map(page => see(page.locator('.hud'), `Week ${week}`)));
      await Promise.all(players.map(page => btn(page, 'End Week').click()));
    }
    await Promise.all(players.map(page => see(page.locator('.hud'), 'Week 5')));
    const redeemShop = await visit(players[0], pawn);
    await btn(redeemShop, 'Redeem').click();
    await btn(redeemShop.locator('.catalog'), new RegExp('^' + fridge, 'i')).click();
    await see(redeemShop.locator('.pawn-details'), /\$33\.25.*Week 5/i);
    assert(await btn(redeemShop, `Redeem ${fridge}`).isEnabled());
    assert.equal((await session(players[0])).player.pawn.tickets.length, 1);
    await Promise.all(players.map(page => btn(page, 'End Week').click()));

    await Promise.all(players.map(page => see(page.locator('.hud'), 'Week 6')));
    await see(players[0], /pawn ticket expired/i);
    assert.equal(await players[1].getByText(/pawn ticket expired/i).count(), 0);
    await btn(players[0], 'Dismiss pawn notice').click();
    const shops = await Promise.all(players.map(page => visit(page, pawn)));
    const before = await Promise.all(players.map(async page => (await session(page)).player));
    for (const player of before) assert.deepEqual(player.pawn.tickets, []);
    const fromTicket = before[0].pawn.listings.find(listing => listing.item.id === fridgeId && listing.expiresWeek === null);
    assert(fromTicket);
    assert.equal(fromTicket.availableWeek, 6);
    assert.equal(fromTicket.price, 6_175);
    assert.deepEqual(before[1].pawn.listings.find(listing => listing.id === fromTicket.id), fromTicket);
    const offers = await Promise.all(shops.map(async store => {
      await store.locator(`[data-pawn-key="listing-${fromTicket.id}"]`).click();
      await see(store.locator('.pawn-details'), /\$61\.75/);
      return store.locator(`[data-pawn-offer="listing-${fromTicket.id}"]`);
    }));
    const arrived = [];
    const synchronized = Promise.withResolvers();
    for (const page of players) {
      await page.route('**/api/action', async route => {
        const { command } = route.request().postDataJSON();
        if (command.type !== 'buyPawn') return route.continue();
        arrived.push(command);
        if (arrived.length === 2) synchronized.resolve();
        await synchronized.promise;
        await route.continue();
      });
    }
    const decisions = players.map(page => page.waitForResponse(response =>
      new URL(response.url()).pathname === '/api/action' && response.request().postDataJSON()?.command?.type === 'buyPawn'));
    await Promise.all(offers.map(offer => offer.click()));
    const replies = await Promise.all(decisions);
    const receipts = await Promise.all(replies.map(async reply => (await reply.json()).receipt));
    assert.equal(receipts.filter(receipt => receipt.ok).length, 1);
    const winner = receipts.findIndex(receipt => receipt.ok);
    assert.equal(arrived[0].listingVersion, arrived[1].listingVersion);
    assert.match(receipts[1 - winner].message, /listing|available|sold/i);
    const after = await Promise.all(players.map(async page => (await session(page)).player));
    assert.equal(after[winner].cash, before[winner].cash - 6_175);
    assert.equal(after[1 - winner].cash, before[1 - winner].cash);
    assert.deepEqual(after.map(player => player.minutes), before.map(player => player.minutes));
    assert.equal(after[winner].food.coldCapacity, 4);
    assert.equal(after[1 - winner].food.coldCapacity, 2);
    assert(after.every(player => player.pawn.listings.every(item => item.id !== fromTicket.id)));

    const retry = await players[winner].request.post('/api/action', {
      headers: { Origin: baseURL }, data: replies[winner].request().postDataJSON(),
    });
    assert.deepEqual((await retry.json()).receipt, receipts[winner]);
    assert.equal((await session(players[winner])).player.cash, after[winner].cash);
    await see(shops[winner], /Bought.*\$61\.75/i);
    await btn(shops[winner],'Dismiss greeting').waitFor();
    assert.equal(await btn(shops[1-winner],'Dismiss greeting').count(),0);
    await screenshot(players[winner], 'pawn-lan-shared-purchase.png');

    const privateData = /"(?:pawn|tickets|food|cash|dueWeek|payoff)"\s*:/;
    assert.doesNotMatch(JSON.stringify(await session(host)), privateData);
    assert(frames.length > 12);
    for (const frame of frames) assert.doesNotMatch(frame, privateData);
    assert.deepEqual(errors, []);
    for (const name of [firstName, secondName]) {
      const kick = btn(host, `Kick player ${name}`);
      await kick.click();
      await btn(host, 'Confirm kick').click();
      await kick.waitFor({ state: 'hidden' });
    }
    await see(host, /Room closed/i);
  } finally {
    await browser.close();
  }
});
