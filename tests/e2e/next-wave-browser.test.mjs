import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import { test } from 'node:test';
import { openBrowser } from './browser.mjs';

const entry = process.env.FASTLANE_WEB_URL ?? 'http://127.0.0.1:5173/';
const lan = process.env.FASTLANE_LAN_URL;
const desktop = { viewport: { width: 1380, height: 820 }, ignoreHTTPSErrors: true, reducedMotion: 'reduce' };
const portrait = { ...desktop, viewport: { width: 390, height: 844 }, isMobile: true, hasTouch: true };
const button = (where, name) => where.getByRole('button', { name, exact: typeof name === 'string' });
const dialog = (page, name) => page.getByRole('dialog', { name, exact: true });
const venue = (page, name) => page.getByRole('region', { name: name + ' venue', exact: true });
const see = (where, match) => where.getByText(match, { exact: typeof match === 'string' }).first().waitFor();
const registry = JSON.parse(await readFile(new URL('../fixtures/v1-registry.json', import.meta.url), 'utf8'));
const item = (shop, id) => shop.locator('[data-item="' + id + '"]');

async function asset(page, image, v1Path) {
  await image.evaluate(node => node.decode());
  const url = await image.getAttribute('src');
  const reply = await page.request.get(new URL(url, page.url()).href);
  assert(reply.ok(), url);
  assert.deepEqual(await reply.body(), await readFile(new URL('../../reference/v1/' + v1Path, import.meta.url)));
  return url;
}

async function finances(page) {
  const value = await page.locator('.hud .stats').innerText();
  const money = value.match(/Cash\s*\$([\d,.]+)/);
  const time = value.match(/Hours\s*(?:(\d+)h)?\s*(?:(\d+)m)?/);
  assert(money && time, value);
  return {
    cash: Math.round(Number(money[1].replaceAll(',', '')) * 100),
    minutes: 60 * Number(time[1] ?? 0) + Number(time[2] ?? 0),
  };
}

async function setup(browser, options, baseURL) {
  const page = await browser.newPage({ ...options, baseURL });
  page.setDefaultTimeout(9000);
  await page.addInitScript(() => {
    const Native = window.Audio;
    window.heardEffects = [];
    window.Audio = class extends Native {
      constructor(...args) {
        super(...args);
        this.addEventListener('playing', () => {
          if (this.duration > 0 && Number.isFinite(this.duration)) window.heardEffects.push(this.currentSrc);
        });
      }
    };
  });
  return page;
}

const countBuy = page => page.evaluate(() => window.heardEffects.filter(src => src.includes('sfx_buy')).length);
const waitBuy = (page, count) => page.waitForFunction(count => window.heardEffects.filter(src => src.includes('sfx_buy')).length === count, count);

async function frozenBuyCue(page) {
  const url = await page.evaluate(() => window.heardEffects.find(src => src.includes('sfx_buy')));
  const reply = await page.request.get(url);
  assert(reply.ok(), url);
  assert.deepEqual(await reply.body(), await readFile(new URL('../../reference/v1/audio/actual/mp3/sfx_buy.mp3', import.meta.url)));
}

async function local(run, options = desktop) {
  const browser = await openBrowser();
  try {
    const page = await setup(browser, options, new URL(entry).origin);
    await page.goto(entry);
    const input = options.hasTouch ? 'tap' : 'click';
    for (const label of ['Play on one screen', 'Start game', 'Ready']) await button(page, label)[input]();
    await run(page, input);
  } finally {
    await browser.close();
  }
}

async function travel(page, district, name, input = 'click') {
  const exit = button(page, 'Close venue');
  if (await exit.isVisible()) await exit[input]();
  await page.getByRole('combobox', { name: 'Map view', exact: true }).selectOption({ label: district });
  await button(page, name)[input]();
  const review = dialog(page, 'Travel review');
  const panel = venue(page, name);
  await review.or(panel).first().waitFor();
  if (await review.isVisible()) await button(review, 'Confirm trip')[input]();
  await panel.waitFor();
  const greeting = button(panel, 'Dismiss greeting');
  if (await greeting.isVisible()) await greeting[input]();
  return panel;
}

async function session(page) {
  const reply = await page.request.get('/api/session');
  assert(reply.ok());
  return (await reply.json()).snapshot;
}

async function simultaneous(run, ownerOptions = desktop) {
  const browser = await openBrowser();
  let host;
  const names = ['QA E Owner', 'QA E Peer'];
  try {
    const base = new URL(lan).origin;
    host = await setup(browser, desktop, base);
    const [owner, peer] = await Promise.all([setup(browser, ownerOptions, base), setup(browser, desktop, base)]);
    await host.goto('/');
    await host.getByRole('link', { name: 'Play at the same time', exact: true }).click();
    await host.getByLabel('Player capacity').selectOption('2');
    const created = host.waitForResponse(response => new URL(response.url()).pathname === '/api/rooms');
    await button(host, 'Create room').click();
    const { snapshot: { code } } = await (await created).json();
    for (const [index, page] of [owner, peer].entries()) {
      await page.goto('/network');
      await page.getByLabel('Room code', { exact: true }).fill(code);
      await button(page, 'Find room').click();
      await page.getByLabel('Player name', { exact: true }).fill(names[index]);
      await button(page, 'Join room').click();
      await see(page, 'Waiting for host to start');
    }
    await button(host, 'Start game').click();
    await Promise.all([owner, peer].map(page => button(page, 'End Week').waitFor()));
    await run(owner, peer, host, code);
  } finally {
    try {
      if (host) {
        for (const name of names) {
          const kick = button(host, 'Kick player ' + name);
          if (await kick.isVisible()) {
            await kick.click();
            await button(host, 'Confirm kick').click();
            await kick.waitFor({ state: 'hidden' });
          }
        }
      }
    } finally {
      await browser.close();
    }
  }
}

test('E016–E018 paid film, concession inspection, and paid Gummy Bag change the Pin and native audio', { timeout: 45_000 }, () => local(async page => {
  const cinema = await travel(page, 'Main Street', 'Cinemeh');
  const filmButton = cinema.locator('[data-service-option]').first();
  const id = await filmButton.getAttribute("data-service-option");
  const film = registry.films.find(entry => entry.poster === id);
  assert(film, id);
  await filmButton.click();
  const poster = cinema.locator('.right-rail .item-art');
  const filmUrl = await asset(page, poster, film.artPath);
  await cinema.locator('[data-film]').first().click();
  assert.equal(await dialog(page, 'Review service').count(), 0);
  await see(cinema.locator('.right-rail .result'), /^Watched /);
  await waitBuy(page, 1);
  await frozenBuyCue(page);
  const afterFilm = await finances(page);

  await button(cinema, 'Concessions').click();
  const candy = item(cinema, 'cinemeh-candy-bar');
  await candy.click();
  const candyUrl = await asset(page, poster, 'location-art/cinemeh-products/cinemeh-candy-bar.png');
  assert.notEqual(candyUrl, filmUrl);
  assert(await button(cinema, 'Buy Candy Bar for $12.00').isEnabled());
  assert.deepEqual(await finances(page), afterFilm);
  assert.equal(await poster.getAttribute('src'), candyUrl);
  assert.equal(await candy.getAttribute('aria-pressed'), 'true');
  assert.equal(await countBuy(page), 1);

  await item(cinema, 'cinemeh-gummy-bag').click();
  await asset(page, poster, 'location-art/cinemeh-products/cinemeh-gummy-bag.png');
  await button(cinema, 'Buy Gummy Bag for $14.00').click();
  await see(cinema.locator('.purchase'), /Bought Gummy Bag for \$14\.00/);
  assert.deepEqual(await finances(page), { ...afterFilm, cash: afterFilm.cash - 1400 });
  await waitBuy(page, 2);
}));

test('E019–E021 Bovine partial study through the prerequisite action retains the selected dependent course after rotation', { timeout: 55_000 }, () => local(async (page, input) => {
  const university = await travel(page, 'Campus & Civic', 'Bovine University', input);
  await button(university, 'Technology')[input]();
  await button(university, 'Data Structures')[input]();
  const details = university.locator('.study-details');
  const prerequisite = button(details, 'Study prerequisite Programming Fundamentals');
  const review = dialog(page, 'Review study');
  const initial = await finances(page);
  await prerequisite[input]();
  await see(review, /\$60\.00/);
  await see(review, /\b8h\b/);
  await button(review, 'Confirm study')[input]();
  await see(details, /Programming Fundamentals · 1\/3 levels/);
  assert.equal(await button(university, 'Data Structures').getAttribute('aria-pressed'), 'true');
  assert.deepEqual(await finances(page), { cash: initial.cash - 6000, minutes: initial.minutes - 480 });
  await button(university, 'Show education tree')[input]();
  const treeRendered = () => page.waitForFunction(() => {
    const canvas = document.querySelector('canvas.course-links');
    return canvas?.width > 0 && canvas.height > 0 && canvas.getContext('2d')
      .getImageData(0, 0, canvas.width, canvas.height).data.some((value, index) => index % 4 === 3 && value > 0);
  });
  await treeRendered();
  const oneLevel = await finances(page);
  await prerequisite[input]();
  await see(review, /\$0\.00/);
  await page.setViewportSize({ width: 844, height: 390 });
  await see(review, /\b8h\b/);
  await page.keyboard.press('Escape');
  assert(await prerequisite.evaluate(element => document.activeElement === element));
  await treeRendered();
  await see(details, /Programming Fundamentals · 1\/3 levels/);
  assert.deepEqual(await finances(page), oneLevel);
  await prerequisite.press('Enter');
  await button(review, 'Confirm study').press('Enter');
  await see(details, /Programming Fundamentals · 2\/3 levels/);
  assert.equal(await button(university, 'Data Structures').getAttribute('aria-pressed'), 'true');
  assert.deepEqual(await finances(page), { cash: oneLevel.cash, minutes: oneLevel.minutes - 480 });
}, portrait));

test('E022–E024 simultaneous paid hospital speakers, decoded cues, and rotated result dismissal stay seat-private', { timeout: 55_000, skip: !lan }, () => simultaneous(async (owner, peer, host) => {
  const name = 'Please Wait General';
  const [clinic, other] = await Promise.all([
    travel(owner, 'Campus & Civic', name, 'tap'), travel(peer, 'Campus & Civic', name),
  ]);
  const doctor = clinic.locator('[data-consultation-portrait="doctor"]');
  const dietician = other.locator('[data-consultation-portrait="dietician"]');
  const ownerBefore = await finances(owner);
  const peerBefore = await finances(peer);
  const ownerResult = clinic.locator('.right-rail .result');
  assert.match(await button(clinic, 'See doctor').innerText(),/\$40\.00/);
  await button(clinic, 'See doctor').tap();
  await see(ownerResult, /Paid \$40\.00\./);
  await asset(owner, doctor, 'location-art/hospital-doctor-v3.png');
  await waitBuy(owner, 1);
  assert.equal(await other.locator('[data-consultation-portrait], .right-rail .result').count(), 0);
  assert.equal(await countBuy(peer), 0);
  assert.equal(await countBuy(host), 0);
  assert.deepEqual(await finances(peer), peerBefore);
  assert.equal((await finances(owner)).cash, ownerBefore.cash - 4000);

  assert.match(await button(other, 'See Dietician').innerText(),/\$20\.00/);
  await button(other, 'See Dietician').click();
  const peerResult = other.locator('.right-rail .result');
  await see(peerResult, /Paid \$20\.00\./);
  await asset(peer, dietician, 'location-art/hospital-dietician.png');
  await waitBuy(peer, 1);
  await see(clinic.locator('.greeting'), /Your health looks good\. Keep taking care of yourself\./);
  await see(other.locator('.greeting'), /room for the occasional treat/);
  assert.equal((await finances(peer)).cash, peerBefore.cash - 2000);
  assert.equal(await countBuy(owner), 1);
  assert.doesNotMatch(JSON.stringify(await session(host)), /Keep taking care of yourself|room for the occasional treat|Soggy Oats Cup|"player"|"cash"/);
  const pinned = await ownerResult.innerText();
  const background = await clinic.locator('.portrait-background').elementHandle();
  await owner.setViewportSize({ width: 844, height: 390 });
  await button(clinic.locator('.greeting'), 'Dismiss greeting').tap();
  assert.equal(await doctor.count(), 0);
  assert.equal(await ownerResult.innerText(), pinned);
  assert(await background.evaluate(node => node.isConnected && node.complete && node.naturalWidth > 0));
  assert(await dietician.isVisible());
  assert.match(await peerResult.innerText(), /Soggy Oats Cup/);
}, portrait));

test('E025–E027 two Threads visitors have independent frozen stock previews and checkout', { timeout: 55_000, skip: !lan }, () => simultaneous(async (owner, peer, host) => {
  const [shop, other] = await Promise.all([travel(owner, 'Main Street', 'Threads'), travel(peer, 'Main Street', 'Threads')]);
  const stock = async panel => {
    await button(panel, 'Stage costumes').click();
    return panel.locator('[data-item^="costume-"]').evaluateAll(rows => rows.map(row => row.dataset.item));
  };
  const ownerStock = await stock(shop);
  const peerStock = await stock(other);
  assert.deepEqual(ownerStock, ['costume-tearaway-tuxedo', 'costume-sexy-sasquatch', 'costume-medieval-minstrel']);
  assert([2, 3].includes(peerStock.length));
  assert.equal(new Set(peerStock).size, peerStock.length);
  assert.notDeepEqual(ownerStock, peerStock);
  const selected = registry.costumes.find(costume => costume.id === ownerStock[0]);
  const peerSelected = registry.costumes.find(costume => costume.id === peerStock.find(id => id !== selected.id));
  const ownerRow = item(shop, selected.id);
  const peerRow = item(other, peerSelected.id);
  await ownerRow.click();
  await peerRow.click();
  const ownerImage = shop.getByRole('img', { name: selected.name, exact: true });
  const peerImage = other.getByRole('img', { name: peerSelected.name, exact: true });
  const ownerArt = await asset(owner, ownerImage, selected.artPath);
  const otherArt = await asset(peer, peerImage, peerSelected.artPath);
  assert.notEqual(ownerArt, otherArt);
  assert.equal(await ownerRow.getAttribute('aria-pressed'), 'true');
  assert.equal(await peerRow.getAttribute('aria-pressed'), 'true');
  const amount = selected.price.toFixed(2);
  const ownerBefore = await finances(owner);
  const peerBefore = await finances(peer);
  await button(shop, 'Buy ' + selected.name + ' for $' + amount).click();
  const secondCategory = other.getByRole('navigation', { name: 'Categories', exact: true }).getByRole('button').first();
  assert.notEqual(await secondCategory.innerText(), 'Stage costumes');
  await secondCategory.click();
  assert.equal(await peerImage.count(), 0);
  const receipt = shop.locator('.purchase');
  const settled = await receipt.innerText();
  assert(settled.includes(selected.name));
  await button(other, 'Stage costumes').click();
  assert.equal(await receipt.innerText(), settled);
  assert.equal(await ownerImage.getAttribute('src'), ownerArt);
  assert.equal((await finances(owner)).cash, ownerBefore.cash - Math.round(selected.price * 100));
  assert.deepEqual(await finances(peer), peerBefore);
  assert.equal(await other.locator('.purchase').count(), 0);
  assert.doesNotMatch(JSON.stringify(await session(host)), /"cash"|"gear"|"purchases"/);
}));

test('E028–E030 rotated cancel then room resume leaves no Prime quote, and fresh order charges once', { timeout: 65_000, skip: !lan }, () => simultaneous(async (owner, peer, host, code) => {
  const buyish = await travel(owner, 'Retail Park', 'Best Buyish', 'tap');
  await button(buyish, 'Phones').tap();
  await button(buyish.locator('.catalog'), /^Fewster Smart/).tap();
  await button(buyish, /^Buy Fewster Smart for /).tap();
  await see(buyish, /Bought Fewster Smart for \$320\.00/);
  await button(buyish, 'Close venue').tap();
  const start = (await session(owner)).player;
  const peerStart = (await session(peer)).player;
  assert.equal(start.delivery.prime.orders.length, 0);
  const packageReview = dialog(owner, 'Review package order');
  const prime = dialog(owner, 'Sherwood Prime');
  const sku = prime.locator('[data-delivery-picker="wally-mini-fridge"]');
  const place = button(prime, 'Place order');
  const openPrime = async () => {
    await button(owner, 'Phone').tap();
    await button(dialog(owner, 'Phone'), 'Sherwood Prime').tap();
    await sku.tap();
    await place.tap();
    await see(packageReview, '$129.00');
  };
  await openPrime();
  await owner.setViewportSize({ width: 844, height: 390 });
  const bounds = await packageReview.boundingBox();
  assert(bounds && bounds.x >= 0 && bounds.y >= 0 && bounds.x + bounds.width <= 844 && bounds.y + bounds.height <= 390);
  assert.equal(await packageReview.getAttribute('aria-modal'), 'true');
  await owner.keyboard.press('Escape');
  assert(await place.evaluate(control => document.activeElement === control));
  const canceled = (await session(owner)).player;
  assert.deepEqual([canceled.cash, canceled.minutes, canceled.delivery.prime.orders], [start.cash, start.minutes, []]);
  await button(prime, 'Back to Phone').tap();
  await button(dialog(owner, 'Phone'), 'Room menu').tap();
  await button(owner, 'Resume room').waitFor();
  assert.equal(await prime.count(), 0);
  await button(owner, 'Resume room').tap();
  await button(owner, 'End Week').waitFor();
  assert.equal(await packageReview.count(), 0);
  assert.equal(await prime.count(), 0);
  const revived = await session(owner);
  assert.equal(revived.code, code);
  assert.deepEqual([revived.player.cash, revived.player.minutes, revived.player.delivery.prime.orders], [start.cash, start.minutes, []]);

  await openPrime();
  const sent = owner.waitForResponse(response => new URL(response.url()).pathname === '/api/action'
    && response.request().postDataJSON()?.command.type === 'orderPackage');
  await button(packageReview, 'Confirm package order').tap();
  const { receipt, snapshot } = await (await sent).json();
  assert(receipt.ok);
  assert.equal(snapshot.player.cash, start.cash - 12900);
  assert.deepEqual(snapshot.player.delivery.prime.orders.map(order => order.itemId), ['wally-mini-fridge']);
  assert.deepEqual((await session(peer)).player.delivery.prime.orders, peerStart.delivery.prime.orders);
  assert.doesNotMatch(JSON.stringify(await session(host)), /wally-mini-fridge|"orders"|"cash"/);
}, portrait));

