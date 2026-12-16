import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import { test } from 'node:test';
import { openBrowser } from './browser.mjs';

const origin = process.env.FASTLANE_LAN_URL;
const localEntry = process.env.FASTLANE_WEB_URL ?? 'http://127.0.0.1:5173/';
const first = 'QA Delivery Browse Cedar';
const second = 'QA Delivery Browse Maple';
const fridge = 'WallyCool Barely Cool Mini Fridge';
const fridgeId = 'wally-mini-fridge';
const teddyId = 'giant-teddy';
const home = 'Slum Lord Apartments';
const btn = (scope, name) => scope.getByRole('button', { name, exact: typeof name === 'string' });
const dlg = (page, name) => page.getByRole('dialog', { name, exact: true });
const item = (scope, id) => scope.locator('[data-delivery-picker="' + id + '"]');
const detail = scope => scope.locator('.delivery-details');
const combo = (scope, name) => scope.getByRole('combobox', { name, exact: true });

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
  await combo(page, 'Map view').selectOption({ label: district });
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

async function phoneApp(page, name) {
  await btn(page, 'Phone').click();
  await btn(dlg(page, 'Phone'), name).click();
  const app = dlg(page, name);
  await app.waitFor();
  return app;
}

async function closePhone(page, app) {
  if (app) await btn(app, 'Back to Phone').click();
  await btn(dlg(page, 'Phone'), 'Close Phone').click();
}

function sent(page, type) {
  return page.waitForResponse(response => new URL(response.url()).pathname === '/api/action'
    && response.request().postDataJSON()?.command?.type === type);
}

async function buySmart(page) {
  const shop = await visit(page, 'Retail Park', 'Best Buyish');
  await btn(shop, 'Phones').click();
  await btn(shop.locator('.catalog'), /^Fewster Smart/).click();
  await btn(shop, /^Buy Fewster Smart for /).click();
  await see(shop, /Bought Fewster Smart for \$320\.00/);
  await btn(shop, 'Close venue').click();
  await shop.waitFor({ state: 'hidden' });
}

async function browseFood(page) {
  const app = await phoneApp(page, 'Puber Eats');
  await combo(app, 'Menu').selectOption({ label: 'All' });
  for (const [category, label, tip] of [['meals', 'Meal tip', 30], ['groceries', 'Grocery tip', 20], ['snacks', 'Snack tip', 15]]) {
    await combo(app, 'Tip category').selectOption(category);
    const reply = sent(page, 'deliveryTip');
    await combo(app, label).selectOption(String(tip));
    const confirmed = await reply;
    assert.deepEqual([confirmed.request().postDataJSON().command.category, (await confirmed.json()).receipt.ok], [category, true]);
  }
  const start = (await session(page)).player;
  assert.deepEqual(start.delivery.food.tips, { meals: 30, groceries: 20, snacks: 15 });
  const query = app.getByRole('searchbox', { name: 'Search menu', exact: true });
  await query.fill('  pOuTiNe PaLaCe   ');
  assert(await item(app, 'garden-poutine').isVisible());
  assert.equal(await item(app, 'wally-box-dinner').count(), 0);
  await query.fill('?');
  await see(app, 'No menu items match your search.');
  await query.fill('Poutine Palace*Garden');
  await see(app, 'No menu items match your search.');
  await query.fill('gArDeN*pout*ne');
  assert.equal(await app.locator('[data-delivery-picker]').count(), 1);
  await item(app, 'garden-poutine').click();
  for (const value of ['Tip (30%)', '$9.69', '$41.99', '1h']) await see(detail(app), value);
  await query.fill('No stocked menu item');
  await see(app, 'No menu items match your search.');
  assert.equal(await detail(app).count(), 0);
  await query.fill('Dinner*Box');
  await item(app, 'wally-box-dinner').click();
  for (const value of ['Tip (20%)', '$5.44', '$32.64', '2 meals']) await see(detail(app), value);
  await combo(app, 'Grocery amount').selectOption('single');
  for (const value of ['Tip (20%)', '$2.72', '$16.32']) await see(detail(app), value);
  await query.fill('TWICE*JITTERS');
  await item(app, 'double-trouble').click();
  for (const value of ['Tip (15%)', '$1.02', '$7.82']) await see(detail(app), value);
  await combo(app, 'Menu').selectOption({ label: 'Meals' });
  assert.equal(await combo(app, 'Meal tip').inputValue(), '30');
  assert.equal(await item(app, 'double-trouble').count(), 0);
  await combo(app, 'Menu').selectOption({ label: 'Groceries' });
  assert.equal(await combo(app, 'Grocery tip').inputValue(), '20');
  await combo(app, 'Menu').selectOption({ label: 'Snacks & drinks' });
  assert.equal(await combo(app, 'Snack tip').inputValue(), '15');
  const finish = (await session(page)).player;
  assert.equal(finish.cash, start.cash);
  assert.equal(finish.minutes, start.minutes);
  assert.equal(finish.version, start.version);
  assert.deepEqual(finish.delivery.food.tips, start.delivery.food.tips);
  await closePhone(page, app);
}

async function primeQuote(app) {
  return Object.fromEntries(await detail(app).locator('dt').evaluateAll(labels =>
    labels.map(label => [label.textContent.trim(), label.nextElementSibling.textContent.trim()])));
}

async function compareFilters(prime, channel) {
  const filters = combo(prime, 'Package category');
  assert.equal(await filters.inputValue(), 'all');
  await item(prime, fridgeId).click();
  const all = await primeQuote(prime);
  assert.equal(all.Total, channel === 'phone' ? '$129.00' : '$110.00');
  assert.equal(all.Shipping, '$15.00');
  assert.equal(all['Delivery address'], home);
  assert.equal(all['Theft risk'], '20%');
  assert.equal(all['Damage risk'], '10%');
  for (const [label, tag] of [['Phones', 'phones'], ['Bikes & scooters', 'transport'], ['TVs & computers', 'electronics'], ['Other gear', 'gear'], ['Appliances', 'appliances']]) {
    await filters.selectOption({ label });
    const shown = await prime.locator('[data-prime-category]').evaluateAll(rows => rows.map(row => row.dataset.primeCategory));
    assert(shown.length && shown.every(kind => kind === tag));
  }
  await item(prime, fridgeId).click();
  assert.deepEqual(await primeQuote(prime), all);
  await filters.selectOption('all');
}

async function order(page, prime, id, expected, week, expectedChannel = 'phone') {
  await item(prime, id).click();
  await btn(prime, 'Place order').click();
  const review = dlg(page, 'Review package order');
  for (const text of [home, 'Week ' + week, expected]) await see(review, text);
  const reply = sent(page, 'orderPackage');
  await btn(review, 'Confirm package order').click();
  const response = await reply;
  const body = await response.json();
  assert(body.receipt.ok);
  assert.equal(response.request().postDataJSON().command.channel, expectedChannel);
  await see(prime.locator('.purchase'), /Ordered /);
  return body.receipt;
}

test('Frozen V1 delivery catalogs search, filter, and summarize each pending product', async () => {
  const files = await Promise.all(['fewsters-food-delivery.js', 'fewsters-prime-delivery.js'].map(name =>
    readFile(new URL('../../reference/v1/' + name, import.meta.url), 'utf8')));
  assert.match(files[0], /food-delivery-search/);
  assert.match(files[0], /split\('\*'\)\.filter\(Boolean\)/);
  assert.match(files[0], /No menu items match your search/);
  assert.match(files[1], /pendingCounts\.set\(item\.id/);
  assert.match(files[1], /pending \$\{count===1\?'delivery':'deliveries'\}/);
});

test('Local Prime quotes the actual evicted camp address and its different delivery risk', { timeout: 70_000 }, async () => {
  const browser = await openBrowser({showStatInfo:true});
  try {
    const page = await browser.newPage({ viewport: { width: 1366, height: 768 }, ignoreHTTPSErrors: true, reducedMotion: 'reduce' });
    page.setDefaultTimeout(10_000);
    await page.goto(localEntry);
    await btn(page, 'Play on one screen').click();
    await combo(page, 'Players').selectOption('1');
    await page.getByLabel('Starting cash ($)', { exact: true }).fill('500');
    await btn(page, 'Start game').click();
    await btn(page, 'Ready').click();
    await buySmart(page);
    const bank = await visit(page, 'Main Street', 'Trusty Dollars Bank');
    const transfer = async (label, confirm, balance) => {
      await bank.getByLabel('Amount ($)', { exact: true }).fill('150.00');
      await btn(bank, label).click();
      const approval = page.getByRole('dialog', { name: /Review (?:deposit|withdrawal)/ });
      await btn(approval, confirm).click();
      await see(bank, balance);
    };
    await transfer('Deposit', 'Confirm deposit', /Savings balance\s*\$150\.00/);
    await btn(bank, 'Close venue').click();
    await bank.waitFor({ state: 'hidden' });
    for (let week = 2; week <= 11; week++) {
      await btn(page, 'End Week').click();
      await btn(page, 'Ready').click();
      await see(page.locator('.hud'), 'Week ' + week);
    }
    for (const label of ['Dismiss weekend', 'Dismiss hours notice', 'Dismiss housing notice', 'Dismiss employment update', 'Dismiss delivery notice']) {
      const notice = btn(page, label);
      if (await notice.isVisible()) await notice.click();
    }
    const camp = await visit(page, 'West End', 'West End Park');
    await see(camp, 'No power at West End Park.');
    await visit(page, 'Main Street', 'Trusty Dollars Bank');
    await transfer('Withdraw', 'Confirm withdrawal', /Savings balance\s*\$(?:[0-9])\.\d{2}/);
    await btn(page, 'Phone').click();
    await btn(dlg(page, 'Phone'), 'Services').click();
    const services = dlg(page, 'Phone Services');
    await see(services, 'Phone plan suspended');
    await btn(services, 'Renew phone plan').click();
    await btn(dlg(page, 'Review phone service'), 'Confirm phone service').click();
    await see(services, 'Plan renews Week 15');
    await btn(services, 'Back to Phone').click();
    await btn(dlg(page, 'Phone'), 'Sherwood Prime').click();
    const prime = dlg(page, 'Sherwood Prime');
    const location = prime.getByRole('region', { name: 'Package delivery address', exact: true });
    await see(location, /Week 12.*West End Park/);
    await see(location, 'All packages have an 80% theft risk.');
    await combo(prime, 'Package category').selectOption({ label: 'Other gear' });
    await item(prime, teddyId).click();
    const quoted = await primeQuote(prime);
    assert.equal(quoted.Total, '$111.00');
    assert.equal(quoted['Delivery address'], 'West End Park');
    assert.equal(quoted['Theft risk'], '80%');
    assert.equal(quoted['Damage risk'], '0%');
    await btn(prime, 'Place order').click();
    const review = dlg(page, 'Review package order');
    for (const text of ['West End Park', 'Week 12', '80%', '$111.00']) await see(review, text);
    await btn(review, 'Confirm package order').click();
    await see(prime.locator('.delivery-order'), /Gigantic Teddy Bear.*Week 12.*West End Park.*\$111\.00/);
  } finally {
    await browser.close();
  }
});

test('LAN Smart delivery search and category settings preserve real Prime terms and per-product arrivals', {
  timeout: 115_000, skip: !origin && 'Set FASTLANE_LAN_URL to the deployed LAN origin',
}, async () => {
  const browser = await openBrowser({showStatInfo:true});
  let host;
  try {
    const baseURL = new URL(origin).origin;
    const options = { baseURL, viewport: { width: 1366, height: 768 }, ignoreHTTPSErrors: true, reducedMotion: 'reduce' };
    host = await browser.newPage(options);
    const [owner, peer] = await Promise.all([browser.newPage(options), browser.newPage(options)]);
    for (const page of [host, owner, peer]) page.setDefaultTimeout(10_000);
    await host.goto(baseURL);
    await host.getByRole('link', { name: 'Play at the same time', exact: true }).click();
    await host.getByLabel('Player capacity').selectOption('2');
    await host.getByLabel('Town seed', { exact: true }).fill('42');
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
    await buySmart(owner);
    await browseFood(owner);
    const prime = await phoneApp(owner, 'Sherwood Prime');
    await see(prime.getByRole('region', { name: 'Package delivery address', exact: true }), /20% theft risk.*10% damage risk/);
    await compareFilters(prime, 'phone');
    assert.equal((await order(owner, prime, fridgeId, '$129.00', 2)).amount, 12_900);
    await see(item(prime, fridgeId), '1 pending delivery');
    await closePhone(owner, prime);

    const dave = await visit(owner, 'Retail Park', 'Discount Dave’s Appliances');
    await btn(dave, 'Computers').click();
    await dave.locator('[data-item="dave-computer"]').click();
    await btn(dave, 'Buy Refurbished Desk Brick for $180.00').click();
    await see(dave, /Bought Refurbished Desk Brick/);
    const residence = await visit(owner, 'West End', home);
    await btn(residence, 'Use Refurbished Desk Brick').click();
    await btn(residence, 'Order Goods').click();
    await see(prime.getByRole('region', { name: 'Package delivery address', exact: true }), /Home computer/);
    await compareFilters(prime, 'computer');
    await btn(prime, 'Back to apartment').click();
    await btn(residence, 'Close venue').click();
    await residence.waitFor({ state: 'hidden' });
    await btn(owner, 'Phone').click();
    await btn(dlg(owner, 'Phone'), 'Game Settings').click();
    const settings = dlg(owner, 'Game Settings');
    await settings.getByRole('checkbox', { name: 'Show stat info', exact: true }).uncheck();
    await btn(settings, 'Back to Phone').click();
    await btn(dlg(owner, 'Phone'), 'Sherwood Prime').click();
    await item(prime, fridgeId).click();
    const optional = await primeQuote(prime);
    assert.equal(optional['Theft risk'], undefined);
    assert.equal(optional['Damage risk'], undefined);
    assert.equal(optional['Delivery address'], home);
    assert.equal(optional.Delivery, 'Week 2');
    await closePhone(owner, prime);

    async function nextWeek(week) {
      for (const page of [owner, peer]) {
        const end = sent(page, 'endWeek');
        await btn(page, 'End Week').click();
        assert((await (await end).json()).receipt.ok);
      }
      await Promise.all([owner, peer].map(page => see(page.locator('.hud'), 'Week ' + week)));
    }
    await nextWeek(2);
    const notices = owner.getByRole('complementary', { name: 'Delivery and phone notices', exact: true });
    await see(notices, 'Delivered ' + fridge + '.');
    await btn(owner, 'Dismiss delivery notice').click();
    await phoneApp(owner, 'Sherwood Prime');
    assert.equal(await item(prime, fridgeId).locator('[data-prime-pending]').count(), 0);
    const before = (await session(owner)).player;
    for (const n of [1, 2]) {
      await order(owner, prime, fridgeId, '$129.00', 3);
      assert.equal(await item(prime, fridgeId).locator('[data-prime-pending]').getAttribute('data-prime-pending'), String(n));
    }
    await order(owner, prime, teddyId, '$111.00', 3);
    await see(item(prime, fridgeId), '2 pending deliveries');
    await see(item(prime, teddyId), '1 pending delivery');
    const pending = (await session(owner)).player;
    assert.equal(pending.cash, before.cash - 36_900);
    assert.equal(pending.minutes, before.minutes);
    assert.deepEqual(pending.delivery.prime.orders.map(order => [order.itemId, order.home, order.dueWeek]), [
      [fridgeId, 'slum', 3], [fridgeId, 'slum', 3], [teddyId, 'slum', 3],
    ]);
    assert.deepEqual((await session(peer)).player.delivery.prime.orders, []);
    await closePhone(owner, prime);
    await nextWeek(3);
    await see(notices, fridge + ' arrived damaged.');
    assert.equal(await notices.getByText(fridge + ' arrived damaged.', { exact: true }).count(), 2);
    await see(notices, 'Gigantic Teddy Bear was stolen before delivery.');
    const arrived = (await session(owner)).player;
    assert.deepEqual(arrived.delivery.prime.orders, []);
    assert.deepEqual(arrived.food.appliances.filter(copy => copy.item.id === fridgeId).map(copy => copy.condition), ['working', 'damaged', 'damaged']);
    assert(!(arrived.retail.gear.some(entry => entry.item.id === teddyId)));
    await phoneApp(owner, 'Sherwood Prime');
    assert.equal(await item(prime, fridgeId).locator('[data-prime-pending]').count(), 0);
    assert.equal(await item(prime, teddyId).locator('[data-prime-pending]').count(), 0);
    assert.doesNotMatch(JSON.stringify(await session(host)), /"(?:cash|minutes|delivery|orders|food)"\s*:/);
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
