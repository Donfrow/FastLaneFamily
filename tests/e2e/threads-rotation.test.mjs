import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import { test } from 'node:test';
import { threadsCostumes } from '../../packages/game-core/retail.ts';
import { localTurnNotice, openBrowser } from './browser.mjs';

const entry = process.env.FASTLANE_WEB_URL ?? 'http://127.0.0.1:5173/';
const first = 'QA Wardrobe Cedar';
const second = 'QA Wardrobe Maple';
const clubName = 'Bare Necessities Strip Club';
const home = 'Slum Lord Apartments';
const seed = 42;
const costumes = JSON.parse(await readFile(new URL('../fixtures/v1-registry.json', import.meta.url), 'utf8')).costumes;
const source = new Map(costumes.map(item => [item.id, item]));
const btn = (scope, name) => scope.getByRole('button', { name, exact: typeof name === 'string' });
const dlg = (page, name) => page.getByRole('dialog', { name, exact: true });
const price = value => '$' + value.toFixed(2);
const rounds = [
  ['costume-tearaway-tuxedo', 'costume-sexy-sasquatch', 'costume-medieval-minstrel'],
  ['costume-rhinestone-cowboy', 'costume-fancy-chef', 'costume-sequin-safari'],
];

async function see(scope, text) {
  await scope.getByText(text, { exact: typeof text === 'string' }).first().waitFor();
}

async function visit(page, district, name) {
  const close = btn(page, 'Close venue');
  if (await close.isVisible()) {
    await close.click();
    await close.waitFor({ state: 'hidden' });
  }
  for (const label of ['Dismiss weekend', 'Dismiss hours notice']) {
    const notice = btn(page, label);
    if (await notice.isVisible()) await notice.click();
  }
  await page.getByRole('combobox', { name: 'Map view', exact: true }).selectOption({ label: district });
  await btn(page, name).click();
  const panel = page.getByRole('region', { name: name + ' venue', exact: true });
  const quote = dlg(page, 'Travel review');
  await panel.or(quote).first().waitFor();
  if (await quote.isVisible()) await btn(quote, 'Confirm trip').click();
  await panel.waitFor();
  const greeting = btn(panel, 'Dismiss greeting');
  if (await greeting.isVisible()) await greeting.click();
  return panel;
}

async function buy(page, shop, costume) {
  await shop.locator('[data-item="' + costume.id + '"]').click();
  await btn(shop, 'Buy ' + costume.name + ' for ' + price(costume.price)).click();
  const receipt = shop.locator('.purchase');
  await see(receipt, new RegExp(price(costume.price).replace('$', '\\$').replace('.', '\\.')));
  assert((await receipt.innerText()).includes(costume.name));
}

async function checkStock(page, shop, week) {
  await btn(shop, 'Stage costumes').click();
  const items = shop.locator('[data-item^="costume-"]');
  const ids = await items.evaluateAll(offers => offers.map(item => item.dataset.item));
  assert.deepEqual(ids, rounds[week - 1]);
  for (const id of ids) {
    const costume = source.get(id);
    const row = shop.locator('[data-item="' + id + '"]');
    assert.equal((await shop.locator('[data-buy-item="' + id + '"]').innerText()).trim(),price(costume.price));
    await row.click();
    const preview = shop.getByRole('img', { name: costume.name, exact: true });
    await preview.evaluate(image => image.decode());
    const actual = await page.request.get(new URL(await preview.getAttribute('src'), page.url()).href);
    assert(actual.ok());
    assert.deepEqual(await actual.body(), await readFile(new URL('../../reference/v1/' + costume.artPath, import.meta.url)));
  }
}

async function wardrobe(page) {
  const apartment = await visit(page, 'West End', home);
  await btn(apartment, 'My Belongings').click();
  const belongings = page.getByRole('region', { name: 'My Belongings', exact: true });
  await btn(belongings, 'Clothing').click();
  return belongings;
}

async function pass(page, name) {
  await btn(page, 'End Week').click();
  await localTurnNotice(page, name).waitFor();
  assert.doesNotMatch(await page.locator('main#board').textContent(), /Stage costume|My Belongings|Best owned costume/);
  await btn(page, 'Ready').click();
}

test('Seed 42 full 32-week Threads rotation reaches every frozen costume with exact art and price', async () => {
  const seen = new Set();
  let previous = [];
  for (let week = 1; week <= 32; week++) {
    const stock = threadsCostumes(seed, 1, week);
    const ids = stock.map(item => item.id).sort();
    assert([2, 3].includes(stock.length));
    assert.equal(new Set(ids).size, stock.length);
    assert.notDeepEqual(ids, previous);
    previous = ids;
    for (const item of stock) {
      if (seen.has(item.id)) continue;
      seen.add(item.id);
      const frozen = source.get(item.id);
      assert(frozen, item.id);
      assert.equal(item.price, frozen.price * 100);
      assert.equal(item.costumeBonus, frozen.costumeBonus);
      const asset = frozen.artPath.replace(/^\.\/location-art\//, '');
      const [actual, original] = await Promise.all([
        readFile(new URL('../../assets/graphics/retail/' + asset, import.meta.url)),
        readFile(new URL('../../reference/v1/location-art/' + asset, import.meta.url)),
      ]);
      assert.deepEqual(actual, original);
    }
  }
  assert.deepEqual([...seen].sort(), [...source.keys()].sort());
});

test('Threads stock persists after a club visit and rotates out a costume the player still owns', { timeout: 75_000 }, async () => {
  const browser = await openBrowser();
  try {
    const page = await browser.newPage({ viewport: { width: 1366, height: 768 }, ignoreHTTPSErrors: true, reducedMotion: 'reduce' });
    page.setDefaultTimeout(10_000);
    await page.goto(entry);
    await btn(page, 'Play on one screen').click();
    await page.getByLabel('Player 1', { exact: true }).fill(first);
    await page.getByLabel('Player 2', { exact: true }).fill(second);
    await page.getByLabel('Town seed', { exact: true }).fill(String(seed));
    await btn(page, 'Start game').click();
    await btn(page, 'Ready').click();
    const initial = await visit(page, 'Main Street', 'Threads');
    await checkStock(page, initial, 1);
    const bought = rounds[0].slice(0, 2).map(id => source.get(id));
    for (const costume of bought) await buy(page, initial, costume);
    const selected = bought[1];
    const inventory = await wardrobe(page);
    for (const costume of bought) await inventory.locator('[data-owned="' + costume.id + '"]').waitFor();
    const choose = inventory.locator('[data-costume="' + selected.id + '"]');
    await choose.click();
    assert.equal(await choose.getAttribute('aria-pressed'), 'true');
    await btn(inventory, 'Back to apartment').click();

    const club = await visit(page, 'South End', clubName);
    await btn(club, /^Pay cover/).click();
    await see(club, 'Cover paid for this visit');
    const returned = await visit(page, 'Main Street', 'Threads');
    await checkStock(page, returned, 1);
    const stillSelected = await wardrobe(page);
    assert.equal(await stillSelected.locator('[data-costume="' + selected.id + '"]').getAttribute('aria-pressed'), 'true');
    await btn(stillSelected, 'Back to apartment').click();
    await pass(page, second);
    const neighbor = await wardrobe(page);
    assert.equal(await neighbor.locator('[data-owned^="costume-"],[data-costume="' + selected.id + '"]').count(), 0);
    await btn(neighbor, 'Back to apartment').click();
    await pass(page, first);
    await see(page.locator('.hud'), 'Week 2');
    const weekTwo = await visit(page, 'Main Street', 'Threads');
    await checkStock(page, weekTwo, 2);
    for (const costume of bought) {
      assert.equal(await weekTwo.locator('[data-item="' + costume.id + '"]').count(), 0);
      assert.equal(await btn(weekTwo, 'Buy ' + costume.name + ' for ' + price(costume.price)).count(), 0);
    }
    const owned = await wardrobe(page);
    assert.equal(await owned.locator('[data-owned="' + selected.id + '"]').count(), 1);
    assert.equal(await owned.locator('[data-costume="' + selected.id + '"]').getAttribute('aria-pressed'), 'true');
  } finally {
    await browser.close();
  }
});

test('B039 the selected costume survives a club visit and leaves an ordinary shift unchanged', { timeout: 75_000 }, async () => {
  const browser = await openBrowser();
  try {
    const page = await browser.newPage({ viewport: { width: 1366, height: 768 }, ignoreHTTPSErrors: true, reducedMotion: 'reduce' });
    page.setDefaultTimeout(10_000);
    await page.goto(entry);
    await btn(page, 'Play on one screen').click();
    await page.getByLabel('Town seed', { exact: true }).fill(String(seed));
    await btn(page, 'Start game').click();
    await btn(page, 'Ready').click();

    async function figures() {
      const stats = await page.locator('.hud .stats').innerText();
      const cash = stats.match(/Cash\s*\$([\d,]+\.\d{2})/);
      const time = stats.match(/Hours\s*(?:(\d+)h)?\s*(?:(\d+)m)?/);
      assert(cash && time, stats);
      return { cents: Math.round(Number(cash[1].replaceAll(',', '')) * 100), minutes: 60 * Number(time[1] ?? 0) + Number(time[2] ?? 0) };
    }

    async function ordinaryShift() {
      const venue = await visit(page, 'Main Street', 'Poutine Palace');
      const before = await figures();
      await btn(venue, 'Work shift').click();
      await see(venue, /earned \$90\.00/);
      const after = await figures();
      return { cents: after.cents - before.cents, minutes: before.minutes - after.minutes };
    }

    const baseline = await ordinaryShift();
    assert.deepEqual(baseline, { cents: 9000, minutes: 480 });
    const threads = await visit(page, 'Main Street', 'Threads');
    await btn(threads, 'Stage costumes').click();
    const bought = rounds[0].slice(0, 2).map(id => source.get(id));
    for (const costume of bought) await buy(page, threads, costume);
    const choice = bought[1].id;
    const belongings = await wardrobe(page);
    const ownedCast = belongings.locator('[data-owned^="costume-"]');
    const wear = belongings.locator(`[data-costume="${choice}"]`);
    await wear.click();
    assert.equal(await wear.getAttribute('aria-pressed'), 'true');
    const ownedBefore = await ownedCast.evaluateAll(rows => rows.map(row => row.dataset.owned).sort());
    assert.deepEqual(ownedBefore, bought.map(costume => costume.id).sort());
    await btn(belongings, 'Back to apartment').click();

    const club = await visit(page, 'South End', clubName);
    await btn(club, /^Pay cover/).click();
    await see(club, 'Cover paid for this visit');
    const back = await wardrobe(page);
    assert(await back.isVisible());
    assert.deepEqual(await ownedCast.evaluateAll(rows => rows.map(row => row.dataset.owned).sort()), ownedBefore);
    assert.equal(await wear.getAttribute('aria-pressed'), 'true');
    await btn(back, 'Back to apartment').click();
    assert.deepEqual(await ordinaryShift(), baseline);
  } finally {
    await browser.close();
  }
});
