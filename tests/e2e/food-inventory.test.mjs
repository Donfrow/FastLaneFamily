import assert from 'node:assert/strict';
import { createHash } from 'node:crypto';
import { readFile } from 'node:fs/promises';
import { test } from 'node:test';
import { foodInventory as fixture } from '../fixtures/food-inventory.mjs';
import { localTurnNotice, openBrowser, screenshot } from './browser.mjs';

const { poutine, beans, crackers, dinner, fusilli, fridge } = fixture;
const localEntry = process.env.FASTLANE_WEB_URL ?? 'http://127.0.0.1:5173/';
const lanOrigin = process.env.FASTLANE_LAN_URL;
const weekOneCash = 200_000;
const firstName = 'QA Pantry';
const secondName = 'QA Fridge';

const places = {
  home: ['West End', 'Slum Lord Apartments'],
  dollar: ['West End', 'Dollarish'],
  corner: ['Main Street', 'Corner Stop Convenience'],
  poutine: ['Main Street', 'Poutine Palace'],
  wally: ['Retail Park', 'Wallymart'],
};

const btn = (scope, name) => scope.getByRole('button', { name, exact: typeof name === 'string' });
const pattern = text => new RegExp(`^${text.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')}`, 'i');
const dollars = cents => `$${(cents / 100).toFixed(2)}`;

async function see(scope, text) {
  await scope.getByText(text, { exact: typeof text === 'string' }).first().waitFor({ state: 'visible' });
}

async function stats(page) {
  const text = await page.locator('.hud').innerText();
  const money = text.match(/Cash\s*\$([\d,]+\.\d{2})/i);
  const hours = text.match(/Hours\s*([^\r\n]*?)\s*Meals/i);
  const meals = text.match(/Meals this week\s*(\d+)\/\d+/i);
  assert(money && hours && meals, `Expected private balance, time, and meal HUD in ${text}`);
  return { cash: Math.round(Number(money[1].replaceAll(',', '')) * 100), hours: hours[1].trim(), meals: Number(meals[1]) };
}

async function capacities(scope, cold, pantry) {
  await see(scope, new RegExp(`Cold storage\\s*:?\\s*${cold}\\b`, 'i'));
  await see(scope, new RegExp(`Pantry(?: space)?\\s*:?\\s*${pantry}\\b|${pantry}\\s*Pantry`, 'i'));
}

async function visit(page, place) {
  const [district, name] = places[place];
  const close = btn(page, 'Close venue');
  if (await close.isVisible()) {
    await close.click();
    await close.waitFor({ state: 'hidden' });
  }
  await page.getByRole('combobox', { name: 'Map view' }).selectOption({ label: district });
  await btn(page, name).click();
  const review = btn(page, 'Confirm trip');
  const venue = page.getByRole('region', { name: `${name} venue` });
  try {
    await review.or(venue).first().waitFor();
    if (await review.isVisible()) await review.click();
    await venue.waitFor();
  } catch (error) {
    const board = await page.locator('main#board').innerText();
    throw Error(`Visit to ${name} did not open. Browser showed ${board.slice(0, 1600)}`, { cause: error });
  }
  return venue;
}

async function dismissGreeting(page) {
  const dismiss = btn(page, 'Dismiss greeting');
  if (await dismiss.isVisible()) await dismiss.click();
}

async function selectShopProduct(page, venue, item) {
  await dismissGreeting(page);
  if (item.category) {
    const category = btn(venue, item.category);
    if (await category.isVisible() && await category.getAttribute('aria-pressed') !== 'true') await category.click();
  }
  const product = btn(venue.locator('.catalog'), pattern(item.name));
  if (await product.getAttribute('aria-expanded') !== 'true') await product.click();
  return btn(venue, pattern(`Buy ${item.name}`));
}

async function purchase(page, venue, item, { store = false, duplicate = false } = {}) {
  const before = await stats(page);
  const ordinaryBuy = await selectShopProduct(page, venue, item);
  const buy = store ? btn(venue, pattern(`Save ${item.name} for later`)) : ordinaryBuy;
  const oldButton = duplicate ? await buy.elementHandle() : null;
  await buy.click();
  if (oldButton) {
    await oldButton.evaluate(element => element.click());
    await oldButton.dispose();
  }
  await see(page.locator('.hud'), dollars(before.cash - item.cents));
  assert.equal(await page.getByRole('dialog', { name: 'Review purchase', exact: true }).count(), 0);
  const receipt = venue.locator('.purchase');
  await receipt.waitFor();
  const text = await receipt.innerText();
  assert(text.includes(item.name) && text.includes(dollars(item.cents)), `Expected item name and price in receipt ${text}`);
  assert.equal((await stats(page)).cash, before.cash - item.cents, 'One charge at the shown price');
  return text;
}

async function fullDesktopReceipt(venue) {
  const fits = await venue.locator('.purchase').evaluate(receipt => receipt.scrollHeight <= receipt.clientHeight + 1);
  assert(fits, 'Roomy desktop receipt shows the entire storage warning without its own scroll');
}

async function preferences(page) {
  await btn(page, 'Phone').click();
  await btn(page, 'Game Settings').click();
  const settings = page.getByRole('dialog', { name: 'Game Settings' });
  await settings.waitFor();
  return settings;
}

async function withPreferences(page, useSettings) {
  const settings = await preferences(page);
  await useSettings(settings);
  await btn(settings, 'Back to Phone').click();
  await btn(page, 'Close Phone').click();
}

async function belongings(page) {
  const home = await visit(page, 'home');
  await btn(home, 'My Belongings').click();
  const panel = page.getByRole('region', { name: /My Belongings/i });
  await panel.waitFor();
  for (const category of ['Food', 'Appliances', 'Entertainment']) await btn(panel, category).waitFor();
  await btn(panel, 'Food').click();
  return panel;
}

function stored(panel, item) {
  return btn(panel.locator('.catalog'), pattern(item.name)).first();
}

async function leaveBelongings(page) {
  await btn(page.getByRole('region', { name: /My Belongings/i }), 'Close venue').click();
}

async function pass(page, name) {
  await btn(page, 'End Week').click();
  await localTurnNotice(page, name).waitFor();
  const board = await page.locator('main#board').textContent();
  assert.doesNotMatch(board, /\$\d|Cold storage|Pantry \d|Food spoiled|Dinner In a Box|Fridge Door Fusilli|Meals this week/i);
  await btn(page, 'Ready').click();
}

test('Food inventory fixture follows the checksummed V1 product flags, prices, and capacities', async () => {
  const v1 = JSON.parse(await readFile(new URL('../fixtures/v1-registry.json', import.meta.url), 'utf8'));
  const digest = bytes => createHash('sha256').update(bytes).digest('hex');
  for (const expectation of [poutine, beans, crackers, dinner, fusilli, fridge]) {
    const item = v1.storeItems.find(({ id, venue }) => id === expectation.id && venue === expectation.venue);
    assert(item, `${expectation.venue} ${expectation.id} was captured from V1`);
    assert.equal(item.name, expectation.name);
    assert.equal(item.price * 100, expectation.cents);
    if (expectation.units) assert.equal(item.foodWeeks ?? 1, expectation.units);
    if (expectation.pantry !== undefined) assert.equal(Boolean(item.canned || item.bulkPantry), expectation.pantry);
    if (expectation.capacity) assert.equal(item.capacity, expectation.capacity);
    const snapshotArt = new URL(item.artPath, new URL('../../reference/v1/', import.meta.url));
    const importedArt = new URL(`../../assets/graphics/products/${expectation.id}.png`, import.meta.url);
    assert.equal(digest(await readFile(importedArt)), digest(await readFile(snapshotArt)), `${item.name} uses its frozen V1 art`);
  }
  const pallet = v1.storeItems.find(({ id }) => id === 'bulk-staples');
  assert(pallet.bulkPantry && pallet.foodWeeks === fixture.pantry);
  const town = await readFile(new URL('../../reference/v1/fewsters-town.js', import.meta.url), 'utf8');
  assert.match(town, new RegExp(`fridgeCapacity:\\s*${fixture.basicCold}\\b`));
  assert.match(town, new RegExp(`pantryCapacity:\\s*${fixture.pantry}\\b`));
});

test('Shared-device inventory keeps pantry, cold stock, and Auto Eat separate across two seats', { timeout: 125_000 }, async () => {
  const browser = await openBrowser();
  try {
    const page = await browser.newPage({ viewport: { width: 1366, height: 768 }, reducedMotion: 'reduce' });
    page.setDefaultTimeout(9_000);
    const errors = [];
    page.on('pageerror', error => errors.push(error.message));
    await page.goto(localEntry);
    await btn(page, 'Play on one screen').click();
    await page.getByRole('textbox', { name: 'Player 1', exact: true }).fill(firstName);
    await page.getByRole('textbox', { name: 'Player 2', exact: true }).fill(secondName);
    const advanced = page.getByRole('checkbox', { name: 'Advanced food mode' });
    assert(!await advanced.isChecked());
    await advanced.check();
    await btn(page, 'Start game').click();
    await btn(page, 'Ready').click();

    const empty = await belongings(page);
    await capacities(empty, '0/2', '0/4');
    assert.equal(await stored(empty, dinner).count(), 0);
    await leaveBelongings(page);
    await withPreferences(page, async settings => {
      const autoEat = settings.getByRole('checkbox', { name: 'Auto Eat' });
      assert(await autoEat.isChecked());
      await autoEat.uncheck();
    });

    const restaurant = await visit(page, 'poutine');
    const storedReceipt = await purchase(page, restaurant, poutine, { store: true, duplicate: true });
    assert.match(storedReceipt, /stor|sav/i);
    assert.equal((await stats(page)).meals, 0, 'Stored takeout does not count as eaten');
    for (const name of ['Eat', 'Discard']) assert.equal(await btn(restaurant, name).count(), 0);
    const homeFood = await belongings(page);
    await capacities(homeFood, '1/2', '0/4');
    await stored(homeFood, poutine).click();
    const beforeEat = await stats(page);
    await btn(homeFood, 'Eat').click();
    await capacities(homeFood, '0/2', '0/4');
    assert.deepEqual(await stats(page), { ...beforeEat, meals: 1 });
    await leaveBelongings(page);

    const dollarish = await visit(page, 'dollar');
    for (let count = 0; count < fixture.pantry; count++) await purchase(page, dollarish, beans);
    const beforeBlocked = await stats(page);
    const overflowCan = await selectShopProduct(page, dollarish, beans);
    await see(dollarish, /Pantry is full/i);
    assert(await overflowCan.isDisabled(), 'The fifth can is blocked before checkout');
    assert.deepEqual(await stats(page), beforeBlocked);

    const wallymart = await visit(page, 'wally');
    await purchase(page, wallymart, dinner);
    const overflowReceipt = await purchase(page, wallymart, fusilli);
    assert.match(overflowReceipt, /4\/2/);
    assert.match(overflowReceipt, /spoil/i);
    assert.equal((await stats(page)).cash, 193_500);
    await fullDesktopReceipt(wallymart);
    await dismissGreeting(page);
    await wallymart.locator('.venue-content').evaluate(content => { content.scrollTop = 0; });
    await screenshot(page, 'food-wally-overflow.png');

    await pass(page, secondName);
    await withPreferences(page, async settings => assert(await settings.getByRole('checkbox', { name: 'Auto Eat' }).isChecked()));
    const fresh = await belongings(page);
    await capacities(fresh, '0/2', '0/4');
    await leaveBelongings(page);
    const secondRestaurant = await visit(page, 'poutine');
    await purchase(page, secondRestaurant, poutine, { store: true });
    assert.equal((await stats(page)).meals, 0);
    const secondWally = await visit(page, 'wally');
    const applianceReceipt = await purchase(page, secondWally, fridge);
    assert.match(applianceReceipt, /install|capacity/i);
    await purchase(page, secondWally, dinner);
    await purchase(page, secondWally, fusilli);
    assert.equal((await stats(page)).cash, 185_600);

    await pass(page, firstName);
    await see(page, /Food spoiled/i);
    await see(page, /Fridge Door Fusilli/i);
    await screenshot(page, 'food-private-spoilage.png');
    await btn(page, 'Dismiss spoilage notice').click();
    await withPreferences(page, async settings => assert(!await settings.getByRole('checkbox', { name: 'Auto Eat' }).isChecked()));
    const retained = await belongings(page);
    await capacities(retained, '2/2', '4/4');
    assert.equal(await stored(retained, fusilli).count(), 0);
    await stored(retained, dinner).click();
    const beforeDiscard = await stats(page);
    assert.equal(beforeDiscard.cash, 187_759, 'Seeded weekend spending changes cash, while spoilage adds no charge or refund');
    await btn(retained, 'Discard').click();
    await capacities(retained, '1/2', '4/4');
    assert.deepEqual(await stats(page), beforeDiscard);
    await stored(retained, beans).click();
    await btn(retained, 'Eat').click();
    await capacities(retained, '1/2', '3/4');
    assert.deepEqual(await stats(page), { ...beforeDiscard, meals: 1 });
    await screenshot(page, 'food-home-inventory.png');
    await leaveBelongings(page);

    const cornerStop = await visit(page, 'corner');
    const crackersReceipt = await purchase(page, cornerStop, crackers);
    assert.match(crackersReceipt, /2\/2/, 'Non-canned item uses cold capacity despite its V1 catalog category');
    const crackersHome = await belongings(page);
    await capacities(crackersHome, '2/2', '3/4');
    await leaveBelongings(page);

    await pass(page, secondName);
    assert.equal(await btn(page, 'Dismiss spoilage notice').count(), 0, 'End Week Auto Eat removes excess before the next-start trim');
    const upgraded = await belongings(page);
    await capacities(upgraded, '4/4', '0/4');
    assert.equal(await stored(upgraded, poutine).count(), 0, 'Auto Eat consumed the oldest purchase');
    await stored(upgraded, dinner).waitFor();
    await stored(upgraded, fusilli).waitFor();
    await btn(upgraded, 'Appliances').click();
    await stored(upgraded, fridge).waitFor();
    assert.equal((await stats(page)).cash, 180_802);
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

async function rejectsWithoutChanges(page, player, command, reason) {
  const result = await page.request.post('/api/action', {
    headers: { Origin: new URL(lanOrigin).origin },
    data: { command: { ...command, seat: 1, week: 1 } },
  });
  const data = await result.json();
  assert.equal(data.receipt?.ok, false);
  assert.match(data.receipt.message, reason);
  const unchanged = (await session(page)).player;
  assert.equal(unchanged.cash, player.cash);
  assert.equal(unchanged.minutes, player.minutes);
  assert.deepEqual(unchanged.ledger, player.ledger);
  assert.deepEqual(unchanged.food, player.food);
}

test('Deployed LAN uses the same food rules, replays purchases once, and rejects offsite stock actions', {
  timeout: 100_000,
  skip: !lanOrigin && 'Set FASTLANE_LAN_URL to the deployed LAN origin',
}, async () => {
  const browser = await openBrowser();
  try {
    const baseURL = new URL(lanOrigin).origin;
    const entry = new URL('/lan', baseURL).href;
    const options = { baseURL, ignoreHTTPSErrors: true, viewport: { width: 1366, height: 768 }, reducedMotion: 'reduce' };
    const first = await browser.newPage(options);
    const second = await browser.newPage(options);
    const errors = [];
    for (const page of [first, second]) page.on('pageerror', error => errors.push(error.message));
    await first.goto(baseURL);
    await first.getByRole('link', { name: 'Take turns on two browsers', exact: true }).click();
    await first.getByLabel('Player name', { exact: true }).fill(firstName);
    await first.getByRole('checkbox', { name: 'Advanced food mode' }).check();
    const created = first.waitForResponse(response => new URL(response.url()).pathname === '/api/rooms');
    await btn(first, 'Create room').click();
    const { snapshot: { code } } = await (await created).json();
    await second.goto(entry);
    await second.getByLabel('Room code', { exact: true }).fill(code);
    await btn(second, 'Find room').click();
    await second.getByLabel('Player name', { exact: true }).fill(secondName);
    await btn(second, 'Join room').click();
    await see(second, 'Waiting for host to start');
    await btn(first, 'Start game').click();
    await see(first, 'Your turn');
    const savedSetting = first.waitForResponse(response => (
      new URL(response.url()).pathname === '/api/action' && response.request().postDataJSON()?.command?.type === 'setAutoEat'
    ));
    await withPreferences(first, settings => settings.getByRole('checkbox', { name: 'Auto Eat' }).uncheck());
    assert((await (await savedSetting).json()).receipt.ok);
    assert(!(await session(first)).player.food.autoEat);

    const restaurant = await visit(first, 'poutine');
    await purchase(first, restaurant, poutine, { store: true });
    const wallymart = await visit(first, 'wally');
    const attempts = [];
    let committed;
    await first.route('**/api/action', async route => {
      const { command } = route.request().postDataJSON();
      if (command.type !== 'buy' || command.item !== dinner.id) return route.continue();
      attempts.push(command);
      if (attempts.length > 1) return route.continue();
      committed = await (await route.fetch()).json();
      await route.abort('failed');
    });
    await purchase(first, wallymart, dinner);
    await fullDesktopReceipt(wallymart);
    assert.equal(attempts.length, 2);
    assert.deepEqual(attempts[1], attempts[0]);
    assert.equal(committed.receipt.amount, dinner.cents);
    const bought = (await session(first)).player;
    assert.equal(bought.cash, weekOneCash - poutine.cents - dinner.cents);
    assert.deepEqual(bought.food.stock.map(({ item, remaining }) => [item.id, remaining]), [[poutine.id, 1], [dinner.id, 2]]);
    assert.equal(bought.food.coldUsed, 3);
    assert.equal(bought.food.coldCapacity, 2);
    assert.equal(bought.ledger.meals.length, 0);
    assert.equal((await session(second)).player, null);
    for (const type of ['eatStock', 'discardStock']) {
      await rejectsWithoutChanges(first, bought, { type, entry: bought.food.stock[0].id, id: `food-away-${type}` }, /home/i);
    }

    const dollarish = await visit(first, 'dollar');
    for (let count = 0; count < fixture.pantry; count++) await purchase(first, dollarish, beans);
    const pantryFull = (await session(first)).player;
    assert.equal(pantryFull.food.pantryUsed, 4);
    assert.equal(pantryFull.cash, bought.cash - fixture.pantry * beans.cents);
    await rejectsWithoutChanges(first, pantryFull,
      { type: 'buy', item: beans.id, quoteVersion: pantryFull.version, id: 'food-fifth-can' }, /Pantry is full/i);

    await btn(first, 'End Week').click();
    await see(second, 'Your turn');
    const joined = (await session(second)).player;
    assert(joined.food.advanced && joined.food.autoEat);
    assert.deepEqual(joined.food.stock, []);
    assert.equal(joined.cash, weekOneCash);
    await btn(second, 'End Week').click();
    await see(first, /Food spoiled/i);
    const next = (await session(first)).player;
    assert.equal(next.cash, pantryFull.cash - 5741);
    assert.equal(next.ledger.weekendSpending, 5741);
    assert.equal(next.minutes, 54 * 60, 'Missing a meal with Auto Eat off applies the next-week hours penalty');
    assert.deepEqual(next.food.spoiled, [{ name: dinner.name, quantity: 1 }]);
    assert.deepEqual(next.food.stock.filter(({ item }) => item.id !== beans.id).map(({ item, remaining }) => [item.id, remaining]),
      [[poutine.id, 1], [dinner.id, 1]]);
    assert.equal(next.food.pantryUsed, 4);
    assert.doesNotMatch(await second.locator('main#board').textContent(), /Food spoiled|Dinner In a Box|Garden Salad Poutine|\$\d/);
    await btn(first, 'Dismiss spoilage notice').click();
    const home = await belongings(first);
    await capacities(home, '2/2', '4/4');
    await stored(home, poutine).click();
    await btn(home, 'Eat').click();
    await capacities(home, '1/2', '4/4');
    assert.equal((await session(first)).player.cash, next.cash);
    assert.equal((await stats(first)).meals, 1);
    await screenshot(first, 'food-lan-home.png');
    assert.deepEqual(errors, []);
  } finally {
    await browser.close();
  }
});
