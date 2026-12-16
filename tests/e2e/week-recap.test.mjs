import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import { test } from 'node:test';
import { localTurnNotice, openBrowser, screenshot } from './browser.mjs';

const localEntry = process.env.FASTLANE_WEB_URL ?? 'http://127.0.0.1:5173/';
const lanOrigin = process.env.FASTLANE_LAN_URL;
const first = 'QA Recap Cedar';
const second = 'QA Recap Maple';
const home = 'Slum Lord Apartments';
const recapName = 'Previous Week Recap';
const btn = (scope, name) => scope.getByRole('button', { name, exact: typeof name === 'string' });
const dialog = (page, name) => page.getByRole('dialog', { name, exact: true });

async function see(scope, text) {
  await scope.getByText(text, { exact: typeof text === 'string' }).first().waitFor();
}

async function visit(page, district, name, mode = 'Rideshare') {
  const close = btn(page, 'Close venue');
  if (await close.isVisible()) {
    await close.click();
    await close.waitFor({ state: 'hidden' });
  }
  for (const label of ['Dismiss weekend', 'Dismiss hours notice', 'Dismiss bank notice']) {
    const notice = btn(page, label);
    if (await notice.isVisible()) await notice.click();
  }
  await page.getByRole('combobox', { name: 'Map view', exact: true }).selectOption({ label: district });
  await btn(page, name).click();
  const confirm = btn(page, 'Confirm trip');
  const venue = page.getByRole('region', { name: `${name} venue`, exact: true });
  try {
    await confirm.or(venue).first().waitFor();
    if (await confirm.isVisible()) {
      await dialog(page, 'Travel review').getByRole('radio', { name: mode, exact: true }).check();
      await confirm.click();
    }
    await venue.waitFor();
  } catch (error) {
    throw Error(`Entry to ${name} did not open. Browser displayed ${(await page.locator('main#board').innerText()).slice(0, 1100)}`, { cause: error });
  }
  const greeting = btn(venue, 'Dismiss greeting');
  if (await greeting.isVisible()) await greeting.click();
  return venue;
}

async function buy(page, venue, category, id, name, price) {
  await btn(venue, category).click();
  await venue.locator(`[data-item="${id}"]`).click();
  await btn(venue, `Buy ${name} for ${price}`).click();
  await see(venue.locator('.purchase'), /Bought |Had /);
}

async function keepFoodInStorage(page) {
  await btn(page, 'Phone').click();
  await btn(dialog(page, 'Phone'), 'Game Settings').click();
  const settings = dialog(page, 'Game Settings');
  await settings.getByRole('checkbox', { name: 'Auto Eat', exact: true }).uncheck();
  await btn(settings, 'Back to Phone').click();
  await btn(dialog(page, 'Phone'), 'Close Phone').click();
}

async function playWeekOne(page) {
  await keepFoodInStorage(page);
  const wally = await visit(page, 'Retail Park', 'Wallymart');
  await buy(page, wally, 'Food', 'wally-box-dinner', 'Dinner In a Box', '$16.00');
  const bud = await visit(page, 'Retail Park', 'Budtenders');
  await buy(page, bud, 'Edibles', 'kush-gummies', 'Chewy Mellow Bears', '$14.00');

  const bank = await visit(page, 'Main Street', 'Trusty Dollars Bank');
  await bank.getByLabel('Amount ($)', { exact: true }).fill('100.00');
  await btn(bank, 'Deposit').click();
  await btn(dialog(page, 'Review deposit'), 'Confirm deposit').click();
  await see(bank, /Savings balance\s*\$100\.00/);

  const diner = await visit(page, 'Main Street', 'Poutine Palace');
  await buy(page, diner, 'Poutine & salads', 'garden-poutine', 'Garden Salad Poutine', '$19.00');
  await btn(diner, 'Work shift').click();
  await see(diner, /Worked 8h and earned \$90\.00/);
  assert.match(await page.locator('.hud').innerText(), /Meals this week\s*1\/2/);
  await see(page.locator('.hud'), '$1899.00');
}

async function openRecap(page) {
  const phone = btn(page, 'Phone');
  if (await phone.isVisible()) await phone.click();
  await btn(page, recapName).click();
  const recap = dialog(page, recapName);
  await recap.waitFor();
  return recap;
}

async function readRows(recap) {
  const rows = await recap.locator('dl > dt').evaluateAll(labels => labels.map(label =>
    [label.textContent.trim(), label.nextElementSibling?.textContent?.trim()]));
  assert(rows.length > 0);
  assert.equal(new Set(rows.map(([label]) => label)).size, rows.length, 'Every metric appears once');
  return Object.fromEntries(rows);
}

async function closeRecap(page) {
  await btn(dialog(page, recapName), 'Close Previous Week Recap').click();
  await btn(dialog(page, 'Phone'), 'Close Phone').click();
}

async function weekOneRows(recap) {
  await see(recap, 'Week 1');
  const rows = await readRows(recap);
  const expected = {
    Cash: '$1899.00', Purchases: '$49.00', Fares: '$42.00', Wages: '$90.00', 'Hours worked': '8h',
    'Food purchases': '$35.00', 'Other shopping': '$14.00',
    'Ended at': 'Poutine Palace', Meals: '1/2', Health: '87', 'Cold storage': '2/2', Pantry: '0/4', 'Rent arrears': '$0.00',
  };
  for (const [label, value] of Object.entries(expected)) assert.equal(rows[label], value, label);
  assert.match(rows['Health from food'], /^[−-]8(?:\.0+)?$/);
  assert.match(rows['Health at settlement'], /^95\s*→\s*87$/);
  return rows;
}

async function changeCurrentFood(page) {
  await see(page.locator('.hud'), 'Week 2');
  assert.match(await page.locator('.hud').innerText(), /Meals this week\s*0\/1/);
  const wally = await visit(page, 'Retail Park', 'Wallymart', 'Walk');
  await buy(page, wally, 'Appliances', 'wally-mini-fridge', 'WallyCool Barely Cool Mini Fridge', '$95.00');
  const apartment = await visit(page, 'West End', home, 'Walk');
  await btn(apartment, 'My Belongings').click();
  const belongings = page.getByRole('region', { name: 'My Belongings', exact: true });
  await btn(belongings, 'Food').click();
  await see(belongings, /Cold storage\s*2\/4/);
  await btn(belongings, /^Dinner In a Box/).click();
  await btn(belongings, 'Discard').click();
  await see(belongings, /Cold storage\s*1\/4/);
}

async function pass(page, name) {
  await btn(page, 'End Week').click();
  await localTurnNotice(page, name).waitFor();
  const board = await page.locator('main#board').textContent();
  assert.doesNotMatch(board, /Previous Week Recap|\$1899\.00|Cold storage|Hours worked|Health at settlement/);
  assert.equal(await dialog(page, recapName).count(), 0);
  await btn(page, 'Ready').click();
}

test('Frozen V1 recap draws meals, food storage, hours and food health from settlement', async () => {
  const source = await readFile(new URL('../../reference/v1/fewsters-in-the-fast-lane-vga.html', import.meta.url), 'utf8');
  assert.match(source, /\['Hours worked',format\(ledger\.workTicks\)\]/);
  assert.match(source, /\['Meals',weeklyMealRecap\(ledger,penalty\)\]/);
  assert.match(source, /\['Food storage',foodStorageAtWeekEnd\]/);
  assert.match(source, /if \(dietHealthChange\) rows\.push\(\['Health from food'/);
  assert.match(source, /if \(healthBefore!==healthAfter\) rows\.push\(\['Health at week end'/);
});

test('Local recap keeps the actual meal target and historical food after a new week changes the pantry', { timeout: 100_000 }, async () => {
  const browser = await openBrowser();
  try {
    const page = await browser.newPage({ viewport: { width: 1366, height: 768 }, reducedMotion: 'reduce',
      ignoreHTTPSErrors: new URL(localEntry).protocol === 'https:' });
    const errors = [];
    page.setDefaultTimeout(10_000);
    page.on('pageerror', error => errors.push(error.message));
    await page.goto(localEntry);
    await btn(page, 'Play on one screen').click();
    await page.getByRole('textbox', { name: 'Player 1', exact: true }).fill(first);
    await page.getByRole('textbox', { name: 'Player 2', exact: true }).fill(second);
    await btn(page, 'Start game').click();
    await btn(page, 'Ready').click();
    await playWeekOne(page);
    await pass(page, second);
    const empty = await openRecap(page);
    await see(empty, 'No completed week yet.');
    await closeRecap(page);
    await pass(page, first);
    const saved = await weekOneRows(await openRecap(page));
    await page.setViewportSize({ width: 390, height: 844 });
    assert.deepEqual(await weekOneRows(dialog(page, recapName)), saved);
    await screenshot(page, 'local-week-recap-portrait.png');
    await page.setViewportSize({ width: 1366, height: 768 });
    await closeRecap(page);
    await changeCurrentFood(page);
    assert.deepEqual(await weekOneRows(await openRecap(page)), saved);
    await closeRecap(page);
    await pass(page, second);
    await pass(page, first);

    const nextSummary = await openRecap(page);
    await see(nextSummary, 'Week 2');
    const later = await readRows(nextSummary);
    assert.equal(later.Meals, '0/1');
    assert.equal(later['Cold storage'], '1/4');
    assert.equal(later['Savings interest'], '$0.25');
    assert.deepEqual(errors, []);
  } finally {
    await browser.close();
  }
});

async function session(page) {
  const response = await page.request.get('/api/session');
  assert.equal(response.status(), 200);
  return (await response.json()).snapshot;
}

test('LAN recap matches the waiting view, remains unchanged on reload, and stays private', {
  timeout: 105_000,
  skip: !lanOrigin && 'Set FASTLANE_LAN_URL to the deployed LAN origin',
}, async () => {
  const browser = await openBrowser();
  let host;
  try {
    const baseURL = new URL(lanOrigin).origin;
    const options = { baseURL, ignoreHTTPSErrors: true, viewport: { width: 1366, height: 768 }, reducedMotion: 'reduce' };
    host = await browser.newPage(options);
    const [owner, guest] = await Promise.all([0, 1].map(() => browser.newPage(options)));
    const frames = [];
    const errors = [];
    for (const page of [host, owner, guest]) {
      page.setDefaultTimeout(10_000);
      page.on('pageerror', error => errors.push(error.message));
    }
    host.on('websocket', socket => {
      if (new URL(socket.url()).pathname === '/live') socket.on('framereceived', ({ payload }) => frames.push(payload.toString()));
    });
    await host.goto(baseURL);
    await host.getByRole('link', { name: 'Play at the same time', exact: true }).click();
    await host.getByLabel('Player capacity').selectOption('2');
    const created = host.waitForResponse(response => new URL(response.url()).pathname === '/api/rooms');
    await btn(host, 'Create room').click();
    const { snapshot: { code } } = await (await created).json();
    for (const [page, name] of [[owner, first], [guest, second]]) {
      await page.goto('/network');
      await page.getByLabel('Room code', { exact: true }).fill(code);
      await btn(page, 'Find room').click();
      await page.getByLabel('Player name', { exact: true }).fill(name);
      await btn(page, 'Join room').click();
      await see(page, 'Waiting for host to start');
    }
    await btn(host, 'Start game').click();
    await Promise.all([owner, guest].map(page => btn(page, 'End Week').waitFor()));
    await playWeekOne(owner);
    await btn(owner, 'End Week').click();
    await see(owner, /Waiting for other players/i);
    const waitingRecap = await openRecap(owner);
    const waitingRows = await weekOneRows(waitingRecap);
    await btn(waitingRecap, 'Close Previous Week Recap').click();
    await waitingRecap.waitFor({ state: 'hidden' });

    const recorded = (await session(owner)).player.recap;
    assert.equal(recorded.endedAt, 'poutine');
    assert.equal(recorded.mealsRequired, 2);
    assert.equal(recorded.meals, 1);
    assert.deepEqual(recorded.foodStorage, { coldUsed: 2, coldCapacity: 2, pantryUsed: 0, pantryCapacity: 4 });
    assert.equal(recorded.healthBeforeSettlement, 95);
    assert.equal(recorded.mealHealthChange, -8);
    assert.equal(recorded.housing.arrears, 0);
    assert.equal((await session(guest)).player.recap, undefined);
    await see(await openRecap(guest), 'No completed week yet.');
    await closeRecap(guest);
    await btn(guest, 'End Week').click();
    await Promise.all([owner, guest].map(page => see(page.locator('.hud'), 'Week 2')));
    await owner.reload();
    await see(owner.locator('.hud'), 'Week 2');
    assert.deepEqual((await session(owner)).player.recap, recorded);
    assert.deepEqual(await weekOneRows(await openRecap(owner)), waitingRows);
    await closeRecap(owner);

    await changeCurrentFood(owner);
    const live = (await session(owner)).player;
    assert.equal(live.food.coldUsed, 1);
    assert.equal(live.food.coldCapacity, 4);
    assert.deepEqual(live.recap, recorded);
    assert.deepEqual(await weekOneRows(await openRecap(owner)), waitingRows);
    await closeRecap(owner);
    const ownSummary = await readRows(await openRecap(guest));
    assert.equal(ownSummary.Meals, '0/1');
    assert.equal(ownSummary['Ended at'], home);
    assert.equal(ownSummary['Cold storage'], '0/2');
    assert.equal(ownSummary.Wages, '$0.00');
    assert.doesNotMatch(await guest.locator('main#board').textContent(), /\$1899\.00/);
    assert.equal(await host.getByRole('button', { name: recapName, exact: true }).count(), 0);
    const privateFields = /"(?:recap|foodStorage|mealsRequired|endedAt|healthBeforeSettlement|mealHealthChange|cash|minutesWorked)"\s*:/;
    assert.doesNotMatch(JSON.stringify(await session(host)), privateFields);
    assert(frames.length > 10);
    for (const frame of frames) assert.doesNotMatch(frame, privateFields);
    assert.deepEqual(errors, []);
  } finally {
    try {
      if (host) {
        for (const name of [first, second]) {
          const kick = btn(host, `Kick player ${name}`);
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
