import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import { test } from 'node:test';
import { openBrowser, screenshot } from './browser.mjs';

const localEntry = process.env.FASTLANE_WEB_URL ?? 'http://127.0.0.1:5173/';
const lanOrigin = process.env.FASTLANE_LAN_URL;
const shopper = 'QA Gear Owner';
const neighbor = 'QA Gear Neighbor';
const bike = 'Three-Speed Town Bike';
const scooter = 'WallyCool E-scooter';
const game = 'Turnip Cul-de-Sac';
const computer = 'Refurbished Desk Brick';
const book = 'Make a Page That Loads (Eventually)';
const btn = (scope, name) => scope.getByRole('button', { name, exact: typeof name === 'string' });

async function see(scope, text) {
  await scope.getByText(text, { exact: typeof text === 'string' }).first().waitFor();
}

async function visit(page, district, name) {
  const close = btn(page, 'Close venue');
  if (await close.isVisible()) {
    await close.click();
    await close.waitFor({ state: 'hidden' });
  }
  await page.getByRole('combobox', { name: 'Map view' }).selectOption({ label: district });
  await btn(page, name).click();
  const confirm = btn(page, 'Confirm trip');
  const venue = page.getByRole('region', { name: `${name} venue`, exact: true });
  try {
    await confirm.or(venue).first().waitFor();
    if (await confirm.isVisible()) await confirm.click();
    await venue.waitFor();
  } catch (error) {
    throw Error(`Entry to ${name} did not open. Browser displayed ${(await page.locator('main#board').innerText()).slice(0, 1000)}`, { cause: error });
  }
  const greet = btn(venue, 'Dismiss greeting');
  if (await greet.isVisible()) await greet.click();
  return venue;
}

async function purchaseControl(venue, category, id, name, price) {
  await btn(venue, category).click();
  await venue.locator(`button[data-item="${id}"]`).click();
  return btn(venue, `Buy ${name} for ${price}`);
}

async function buy(venue, category, id, name, price) {
  const checkout = await purchaseControl(venue, category, id, name, price);
  await checkout.click();
  await see(venue.locator('.purchase'), /Bought |Studied /);
}

async function travelApp(page) {
  await btn(page, 'Phone').click();
  await btn(page, 'Travel').click();
  const app = page.getByRole('dialog', { name: 'Travel', exact: true });
  await app.waitFor();
  return app;
}

async function closePhone(page, app) {
  await btn(app, 'Back to Phone').click();
  await btn(page, 'Close Phone').click();
}

async function inventory(page) {
  const home = await visit(page, 'West End', 'Slum Lord Apartments');
  await btn(home, 'My Belongings').click();
  const items = page.getByRole('region', { name: 'My Belongings', exact: true });
  await items.waitFor();
  return items;
}

async function session(page) {
  const response = await page.request.get('/api/session');
  assert.equal(response.status(), 200);
  return (await response.json()).snapshot;
}

test('Retail fixture checks the frozen V1 book, bicycle, scooter and entertainment data', async () => {
  const { storeItems } = JSON.parse(await readFile(new URL('../fixtures/v1-registry.json', import.meta.url), 'utf8'));
  for (const [id, name, price] of [
    ['bike', bike, 180], ['e-scooter', scooter, 300], ['book-web', book, 20], ['farm-game', game, 20], ['dave-computer', computer, 180],
  ]) {
    const item = storeItems.find(entry => entry.id === id);
    assert.equal(item.name, name);
    assert.equal(item.price, price);
  }
  assert.equal(storeItems.find(entry => entry.id === 'bike').bikeBreakChance, 0.18);
  assert.equal(storeItems.find(entry => entry.id === 'book-web').subject, 'Web Development');
});

test('Local retail checks transport ownership, equipment, and a protected home study record', { timeout: 90_000 }, async () => {
  const browser = await openBrowser({showActionTimes:true});
  try {
    const page = await browser.newPage({ viewport: { width: 1366, height: 768 }, reducedMotion: 'reduce' });
    page.setDefaultTimeout(8_000);
    const errors = [];
    page.on('pageerror', error => errors.push(error.message));
    await page.goto(localEntry);
    await btn(page, 'Play on one screen').click();
    await page.getByRole('textbox', { name: 'Player 1', exact: true }).fill(shopper);
    await page.getByRole('textbox', { name: 'Player 2', exact: true }).fill(neighbor);
    await btn(page, 'Start game').click();
    await btn(page, 'Ready').click();

    let app = await travelApp(page);
    assert(await app.locator('option[value="bike"]').isDisabled());
    assert(await app.locator('option[value="scooter"]').isDisabled());
    await closePhone(page, app);

    const wally = await visit(page, 'Retail Park', 'Wallymart');
    const bikeCheckout = await purchaseControl(wally, 'Transport', 'bike', bike, '$180.00');
    assert(await bikeCheckout.isEnabled());
    await see(page.locator('.hud'), '$2000.00');
    await bikeCheckout.click();
    await see(page.locator('.hud'), '$1820.00');
    assert(await btn(wally, `Buy ${bike} for $180.00`).isDisabled());
    await buy(wally, 'Video games', 'farm-game', game, '$20.00');
    await btn(page, 'Close venue').click();

    app = await travelApp(page);
    await see(app, /Current mode\s*Bike/);
    await see(app, /Three-Speed Town Bike.*1 available/);
    assert(await app.locator('option[value="bike"]').isEnabled());
    await screenshot(page, 'retail-travel-bike.png');
    await closePhone(page, app);

    const daveName = 'Discount Dave’s Appliances';
    await page.getByRole('combobox', { name: 'Map view' }).selectOption({ label: 'West End' });
    await btn(page, 'Slum Lord Apartments').click();
    const travel = page.getByRole('dialog', { name: 'Travel review', exact: true });
    const bikeRadio = travel.getByRole('radio', { name: 'Bike', exact: true });
    assert(await bikeRadio.isChecked());
    const bikeQuote = await travel.innerText();
    assert.match(bikeQuote, /\$0\.00/);
    await travel.getByRole('radio', { name: 'Walk', exact: true }).check();
    assert.notEqual(await travel.innerText(), bikeQuote, 'Bike and walking should quote different times for this route');
    await btn(travel, 'Cancel').click();
    const dave = await visit(page, 'Retail Park', daveName);
    await buy(dave, 'Computers', 'dave-computer', computer, '$180.00');

    const library = await visit(page, 'Campus & Civic', 'Magic Bullet Book Repository');
    const reading = await purchaseControl(library, 'Technology', 'book-web', book, '$20.00');
    await see(library.locator('.item-details'), 'Time 2h');
    await reading.click();
    await see(library.locator('.purchase'), /Studied Web Development/);
    assert(await btn(library, `Buy ${book} for $20.00`).isDisabled());
    await see(page.locator('.hud'), '$1600.00');

    const belongings = await inventory(page);
    await btn(belongings, 'Books').click();
    await btn(belongings, /^Web Development/).click();
    await see(belongings.locator('.item-details'), 'Study discount');
    await btn(belongings, 'Entertainment').click();
    await btn(belongings, /^Turnip Cul-de-Sac/).click();
    await btn(belongings, 'Play game').click();
    await see(belongings, /Used Turnip Cul-de-Sac/);
    await see(belongings, 'Already used this week.');
    assert(await btn(belongings, 'Play game').isDisabled());
    await screenshot(page, 'retail-home-game.png');

    await btn(page, 'End Week').click();
    await see(page, `Pass to ${neighbor}`);
    assert.doesNotMatch(await page.locator('main#board').textContent(), /Three-Speed Town Bike|Turnip Cul-de-Sac|Web Development|\$1600/);
    await btn(page, 'Ready').click();
    await see(page.locator('.hud'), '$2000.00');
    app = await travelApp(page);
    await see(app, /Current mode\s*Walk/);
    assert(await app.locator('option[value="bike"]').isDisabled());
    assert.deepEqual(errors, []);
  } finally {
    await browser.close();
  }
});

async function join(page, code, name) {
  await page.goto('/network');
  await page.getByLabel('Room code', { exact: true }).fill(code);
  await btn(page, 'Find room').click();
  await page.getByLabel('Player name', { exact: true }).fill(name);
  await btn(page, 'Join room').click();
  await see(page, 'Waiting for host to start');
}

function actionResponse(page, type) {
  return page.waitForResponse(response => new URL(response.url()).pathname === '/api/action' &&
    response.request().postDataJSON()?.command?.type === type);
}

test('Deployed retail protects ownership and renews or falls back from the chauffeur correctly', {
  timeout: 100_000,
  skip: !lanOrigin && 'Set FASTLANE_LAN_URL to the deployed LAN origin',
}, async () => {
  const browser = await openBrowser();
  try {
    const baseURL = new URL(lanOrigin).origin;
    const options = { baseURL, ignoreHTTPSErrors: true, viewport: { width: 1366, height: 768 }, reducedMotion: 'reduce' };
    const [host, owner, guest] = await Promise.all([0, 1, 2].map(() => browser.newPage(options)));
    const errors = [];
    for (const page of [host, owner, guest]) {
      page.setDefaultTimeout(10_000);
      page.on('pageerror', error => errors.push(error.message));
    }
    await host.goto(baseURL);
    await host.getByRole('link', { name: 'Play at the same time', exact: true }).click();
    await host.getByLabel('Player capacity').selectOption('2');
    const created = host.waitForResponse(response => new URL(response.url()).pathname === '/api/rooms');
    await btn(host, 'Create room').click();
    const { snapshot: { code } } = await (await created).json();
    await join(owner, code, shopper);
    await join(guest, code, neighbor);
    await btn(host, 'Start game').click();
    await Promise.all([owner, guest].map(page => btn(page, 'End Week').waitFor()));
    const wally = await visit(owner, 'Retail Park', 'Wallymart');
    const scooterCheckout = await purchaseControl(wally, 'Transport', 'e-scooter', scooter, '$300.00');
    const before = (await session(owner)).player;
    const replies = [];
    const attempts = [];
    await owner.route('**/api/action', async route => {
      const { command } = route.request().postDataJSON();
      if (command.type !== 'buy' || command.item !== 'e-scooter') return route.continue();
      attempts.push(command);
      const response = await route.fetch();
      replies.push((await response.json()).receipt);
      if (attempts.length === 1) await route.abort('failed');
      else await route.fulfill({ response });
    });
    await scooterCheckout.click();
    await see(wally, /Bought WallyCool E-scooter/);
    await owner.unroute('**/api/action');
    assert.equal(attempts.length, 2);
    assert.deepEqual(attempts[0], attempts[1]);
    assert.deepEqual(replies[0], replies[1]);
    const bought = (await session(owner)).player;
    assert.equal(bought.cash, before.cash - 30_000);
    assert.equal(bought.minutes, before.minutes);
    assert.equal(bought.transport.mode, 'scooter');
    assert.equal(bought.transport.scooter.id, 'e-scooter');
    assert.equal((await session(guest)).player.transport.scooter, undefined);
    assert(await btn(wally, `Buy ${scooter} for $300.00`).isDisabled());
    await btn(owner, 'Close venue').click();

    const app = await travelApp(owner);
    await see(app, /Current mode\s*E-scooter/);
    const modes = app.getByRole('combobox',{name:'Travel mode',exact:true});
    assert.match(await modes.locator('option[value="chauffeur"]').textContent(),/\$1500\.00 per week/);
    assert.equal((await session(owner)).player.cash, bought.cash);
    const hireResponse = actionResponse(owner, 'choosePhoneTravelMode');
    await modes.selectOption('chauffeur');
    const hireReply = await hireResponse;
    const hired = await hireReply.json();
    assert(hired.receipt.ok);
    assert.equal(hired.receipt.amount, 150_000);
    assert.equal(hired.snapshot.player.cash, bought.cash - 150_000);
    assert.equal(hired.snapshot.player.transport.rememberSelection, true);
    const repeated = await owner.request.post('/api/action', { headers: { Origin: baseURL }, data: hireReply.request().postDataJSON() });
    assert.deepEqual((await repeated.json()).receipt, hired.receipt);
    await see(app, 'Chauffeur hired this week');
    await closePhone(owner, app);

    await owner.getByRole('combobox', { name: 'Map view' }).selectOption({ label: 'Main Street' });
    await btn(owner, 'Poutine Palace').click();
    const route = owner.getByRole('dialog', { name: 'Travel review', exact: true });
    assert(await route.getByRole('radio', { name: 'Chauffeur', exact: true }).isChecked());
    await see(route, '$0.00');
    const drove = actionResponse(owner, 'travel');
    await btn(route, 'Confirm trip').click();
    const firstTrip = await (await drove).json();
    assert.equal(firstTrip.snapshot.player.trip.mode, 'chauffeur');
    await owner.getByRole('region', { name: 'Poutine Palace venue' }).waitFor();
    assert.equal((await session(owner)).player.cash, hired.snapshot.player.cash);

    await Promise.all([owner, guest].map(page => btn(page, 'End Week').click()));
    await Promise.all([owner, guest].map(page => see(page.locator('.hud'), 'Week 2')));
    const chauffeurNotice = owner.getByRole('complementary', { name: 'Chauffeur Unavailable', exact: true });
    await see(chauffeurNotice, /Chauffeur renewal failed/);
    const illustration = chauffeurNotice.getByRole('img');
    assert(await illustration.evaluate(async image => { await image.decode(); return image.naturalWidth > 0; }));
    const illustrated = await owner.request.get(await illustration.evaluate(image => image.currentSrc));
    assert.deepEqual(await illustrated.body(),await readFile(new URL('../../reference/v1/location-art/chauffeur-unavailable.png',import.meta.url)));
    assert.equal(await guest.getByRole('complementary', { name: 'Chauffeur Unavailable', exact: true }).count(), 0);
    assert.equal((await session(owner)).player.chauffeurUnavailable,true);
    assert.equal((await session(guest)).player.chauffeurUnavailable,undefined);
    await btn(chauffeurNotice, 'Dismiss chauffeur notice').click();
    const fallbackOwner = (await session(owner)).player;
    assert.equal(fallbackOwner.transport.preferred, 'chauffeur');
    assert.equal(fallbackOwner.transport.fallback, true);
    assert.equal(fallbackOwner.transport.mode, 'rideshare');
    assert.equal(fallbackOwner.ledger.fares, 0);
    await owner.getByRole('combobox', { name: 'Map view' }).selectOption({ label: 'Main Street' });
    await btn(owner, 'Poutine Palace').click();
    await see(route, /Chauffeur unavailable\. This trip uses Rideshare/);
    await see(route, '$22.00');
    await screenshot(owner, 'retail-transport-lan-fallback.png');
    const fallbackResponse = actionResponse(owner, 'travel');
    await btn(route, 'Confirm trip').click();
    const fallbackTrip = await (await fallbackResponse).json();
    assert.equal(fallbackTrip.snapshot.player.trip.mode, 'rideshare');
    await owner.getByRole('region', { name: 'Poutine Palace venue' }).waitFor();
    const arrived = (await session(owner)).player;
    assert.equal(arrived.cash, fallbackOwner.cash - 2200);
    assert.equal(arrived.minutes, fallbackOwner.minutes - 270);
    assert.equal(arrived.ledger.fares, 2200);
    assert.doesNotMatch(JSON.stringify(await session(host)), /"(?:cash|transport|retail|ownedGear|fares)"\s*:/);
    assert.doesNotMatch(await guest.locator('main#board').textContent(), /WallyCool E-scooter|Chauffeur renewal failed/);
    assert.deepEqual(errors, []);

    for (const name of [shopper, neighbor]) {
      const kick = btn(host, `Kick player ${name}`);
      await kick.click();
      await btn(host, 'Confirm kick').click();
      await kick.waitFor({ state: 'hidden' });
    }
  } finally {
    await browser.close();
  }
});
