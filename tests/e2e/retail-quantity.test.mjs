import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import { test } from 'node:test';
import { openBrowser } from './browser.mjs';

const origin = process.env.FASTLANE_LAN_URL;
const first = 'QA Quantity Cedar';
const second = 'QA Quantity Maple';
const btn = (scope, name) => scope.getByRole('button', { name, exact: typeof name === 'string' });
const dlg = (page, name) => page.getByRole('dialog', { name, exact: true });
const quantity = page => dlg(page, 'Review purchase').getByRole('combobox', { name: 'Quantity', exact: true });

async function see(scope, text) {
  await scope.getByText(text, { exact: typeof text === 'string' }).first().waitFor();
}

async function session(page) {
  const response = await page.request.get('/api/session');
  assert(response.ok());
  return (await response.json()).snapshot;
}

async function visit(page, district, name) {
  const close = btn(page, 'Close venue');
  if (await close.isVisible()) {
    await close.click();
    await close.waitFor({ state: 'hidden' });
  }
  await page.getByRole('combobox', { name: 'Map view', exact: true }).selectOption({ label: district });
  await btn(page, name).click();
  const travel = dlg(page, 'Travel review');
  const venue = page.getByRole('region', { name: name + ' venue', exact: true });
  await travel.or(venue).first().waitFor();
  if (await travel.isVisible()) await btn(travel, 'Confirm trip').click();
  await venue.waitFor();
  const greeting = btn(venue, 'Dismiss greeting');
  if (await greeting.isVisible()) await greeting.click();
  return venue;
}

async function opening(page, shop, category, id, item) {
  await btn(shop, category).click();
  await shop.locator('[data-item="' + id + '"]').click();
  await btn(shop, 'Choose quantity for ' + item).click();
  const review = dlg(page, 'Review purchase');
  await review.waitFor();
  return review;
}

async function submit(page, count, total) {
  const response = page.waitForResponse(result => new URL(result.url()).pathname === '/api/action'
    && result.request().postDataJSON()?.command?.type === 'buy');
  await btn(dlg(page, 'Review purchase'), 'Confirm purchase').click();
  const reply = await response;
  const command = reply.request().postDataJSON().command;
  const { receipt } = await reply.json();
  assert(receipt.ok, receipt.message);
  assert.equal(receipt.amount, total);
  assert.equal(command.quantity, count);
  const replay = await send(page, command);
  assert.deepEqual(replay, receipt);
  return command;
}

async function send(page, command) {
  const response = await page.request.post('/api/action', {
    headers: { Origin: new URL(page.url()).origin }, data: { command },
  });
  return (await response.json()).receipt;
}

test('Frozen V1 supports quantities and excludes single-purchase items', async () => {
  const source = await readFile(new URL('../../reference/v1/fewsters-commerce.js', import.meta.url), 'utf8');
  assert.match(source, /function buyCatalogItem\(venue,item,quantity=1/);
  assert.match(source, /quantity!==1 && \(item\.bulkPantry \|\| item\.kind==='meal' \|\| item\.kind==='phone'/);
  assert.match(source, /const price=catalogPrice\(item,quantity,weeksPerPack\)/);
});

test('Published LAN quantities buy three pantry meals and two appliances with private one-time receipts', {
  timeout: 85_000,
  skip: !origin && 'Set FASTLANE_LAN_URL to the deployed LAN origin',
}, async () => {
  const browser = await openBrowser();
  let host;
  try {
    const baseURL = new URL(origin).origin;
    const options = { baseURL, viewport: { width: 1366, height: 768 }, ignoreHTTPSErrors: true, reducedMotion: 'reduce' };
    host = await browser.newPage(options);
    const owner = await browser.newPage({ ...options, viewport: { width: 390, height: 844 }, hasTouch: true, isMobile: true });
    const peer = await browser.newPage(options);
    const frames = [];
    for (const page of [host, owner, peer]) page.setDefaultTimeout(10_000);
    host.on('websocket', socket => {
      if (new URL(socket.url()).pathname === '/live') socket.on('framereceived', ({ payload }) => frames.push(payload.toString()));
    });
    await host.goto(baseURL);
    await host.getByRole('link', { name: 'Play at the same time', exact: true }).click();
    await host.getByLabel('Player capacity').selectOption('2');
    const created = host.waitForResponse(response => new URL(response.url()).pathname === '/api/rooms');
    await btn(host, 'Create room').click();
    const { snapshot: { code } } = await (await created).json();
    for (const [page, name] of [[owner, first], [peer, second]]) {
      await page.goto('/network');
      await page.getByLabel('Room code', { exact: true }).fill(code);
      await btn(page, 'Find room').click();
      await page.getByLabel('Player name', { exact: true }).fill(name);
      await btn(page, 'Join room').click();
      await see(page, 'Waiting for host to start');
    }
    await btn(host, 'Start game').click();
    await Promise.all([owner, peer].map(page => btn(page, 'End Week').waitFor()));
    const dollar = await visit(owner, 'West End', 'Dollarish');
    const canned = await opening(owner, dollar, 'Single cans', 'dollar-beans', 'Beans and Rocks');
    assert.deepEqual(await quantity(owner).locator('option').evaluateAll(options => options.map(option => option.value)), ['1', '2', '3', '4']);
    await quantity(owner).selectOption('3');
    await see(canned.locator('strong'), '$12.00');
    const prePurchase = (await session(owner)).player;
    await owner.setViewportSize({ width: 844, height: 390 });
    assert.equal(await quantity(owner).inputValue(), '3');
    assert.equal((await session(owner)).player.cash, prePurchase.cash);
    const oldCommand = await submit(owner, 3, 1200);
    await see(dollar, /Bought 3 × Beans and Rocks.*\$12\.00.*3\/4/);
    const stored = (await session(owner)).player;
    assert.equal(stored.cash, prePurchase.cash - 1200);
    assert.equal(stored.minutes, prePurchase.minutes);
    assert.equal(stored.food.pantryUsed, 3);
    assert.deepEqual(stored.food.stock.map(entry => [entry.item.id, entry.remaining]), [['dollar-beans', 3]]);
    const stale = await send(owner, { ...oldCommand, id: 'qa-stale-retail-quantity', quantity: 1 });
    assert.equal(stale.ok, false);
    assert.match(stale.message, /purchase changed/i);
    const excessive = await send(owner, { ...oldCommand, id: 'qa-pantry-exceeds-space', quoteVersion: stored.version, quantity: 2 });
    assert.equal(excessive.ok, false);
    assert.match(excessive.message, /pantry is full/i);
    assert.equal((await session(owner)).player.cash, stored.cash);
    assert.equal((await session(owner)).player.food.pantryUsed, 3);
    const beans = dollar.locator('[data-item="dollar-beans"]');
    if (await beans.getAttribute('aria-expanded') !== 'true') await beans.click();
    assert.equal(await btn(dollar, 'Choose quantity for Beans and Rocks').count(), 0, 'Only one pantry slot remains');
    await btn(dollar, 'Buy Beans and Rocks for $4.00').click();
    await see(dollar.locator('.purchase'), /4\/4 Pantry space/);
    assert(await btn(dollar, 'Buy Beans and Rocks for $4.00').isDisabled());

    const wally = await visit(owner, 'Retail Park', 'Wallymart');
    const fridge = 'WallyCool Barely Cool Mini Fridge';
    const appliance = await opening(owner, wally, 'Appliances', 'wally-mini-fridge', fridge);
    assert.equal(await quantity(owner).locator('option').count(), 10);
    await quantity(owner).selectOption('2');
    await see(appliance.locator('strong'), '$190.00');
    const beforeFridges = (await session(owner)).player;
    await submit(owner, 2, 19_000);
    await see(wally, /Installed at home.*Extra copies stored in My Belongings/);
    const finished = (await session(owner)).player;
    assert.equal(finished.cash, beforeFridges.cash - 19_000);
    assert.equal(finished.minutes, beforeFridges.minutes);
    const copies = finished.food.appliances.filter(entry => entry.item.id === 'wally-mini-fridge');
    assert.equal(copies.length, 2);
    assert.deepEqual(copies.map(copy => [copy.paidPrice, copy.installed]), [[9500, true], [9500, false]]);
    assert.equal(finished.food.coldCapacity, 4);
    await owner.reload();
    await btn(owner, 'End Week').waitFor();
    assert.deepEqual((await session(owner)).player.food.appliances, finished.food.appliances);
    const other = (await session(peer)).player;
    assert.equal(other.cash, 200_000);
    assert.equal(other.food.pantryUsed, 0);
    assert.equal(other.food.appliances.length, 0);

    const diner = await visit(owner, 'Main Street', 'Poutine Palace');
    await diner.locator('[data-item="garden-poutine"]').click();
    assert.equal(await btn(diner, 'Choose quantity for Garden Salad Poutine').count(), 0,
      'Restaurant meal checkout remains single-purchase');
    assert(await btn(diner, 'Buy Garden Salad Poutine for $19.00').isEnabled());
    const hidden = /"(?:food|appliances|paidPrice|cash|ledger|pantryUsed)"\s*:/;
    assert.doesNotMatch(JSON.stringify(await session(host)), hidden);
    assert(frames.length > 8);
    for (const frame of frames) assert.doesNotMatch(frame, hidden);
  } finally {
    try {
      if (host) {
        for (const name of [first, second]) {
          const kick = btn(host, 'Kick player ' + name);
          if (await kick.isVisible()) {
            await kick.click();
            await btn(host, 'Confirm kick').click();
            await kick.waitFor({ state: 'hidden' });
          }
        }
      }
    } finally {
      await browser.close();
    }
  }
});
