import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import { test } from 'node:test';
import { openBrowser } from './browser.mjs';

const entry = process.env.FASTLANE_WEB_URL ?? 'http://127.0.0.1:5173/';
const lan = process.env.FASTLANE_LAN_URL;
const opts = { viewport: { width: 1366, height: 768 }, ignoreHTTPSErrors: true, reducedMotion: 'reduce' };
const touch = { ...opts, viewport: { width: 390, height: 844 }, isMobile: true, hasTouch: true };
const b = (where, name) => where.getByRole('button', { name, exact: typeof name === 'string' });
const modal = (page, name) => page.getByRole('dialog', { name, exact: true });
const venue = (page, name) => page.getByRole('region', { name: `${name} venue`, exact: true });
const preview = shop => shop.locator('.right-rail .item-art');
const see = (scope, text) => scope.getByText(text, { exact: typeof text === 'string' }).first().waitFor();

async function local(run, options = opts) {
  const browser = await openBrowser();
  try {
    const page = await browser.newPage(options);
    page.setDefaultTimeout(9000);
    await page.goto(entry);
    const pointer = options.hasTouch ? 'tap' : 'click';
    for (const name of ['Play on one screen', 'Start game', 'Ready']) await b(page, name)[pointer]();
    await run(page, pointer);
  } finally {
    await browser.close();
  }
}

async function visit(page, district, name, pointer = 'click') {
  const previous = b(page, 'Close venue');
  if (await previous.isVisible()) await previous[pointer]();
  await page.getByRole('combobox', { name: 'Map view', exact: true }).selectOption({ label: district });
  await b(page, name)[pointer]();
  const next = venue(page, name);
  const fare = modal(page, 'Travel review');
  await next.or(fare).first().waitFor();
  if (await fare.isVisible()) await b(fare, 'Confirm trip')[pointer]();
  await next.waitFor();
  return next;
}

async function stats(page) {
  const text = await page.locator('.hud .stats').innerText();
  const cash = text.match(/Cash\s*\$([\d,]+\.\d{2})/);
  const time = text.match(/Hours\s*(?:(\d+)h)?\s*(?:(\d+)m)?/);
  assert(cash && time, text);
  return { cash: Math.round(Number(cash[1].replaceAll(',', '')) * 100), minutes: Number(time[1] ?? 0) * 60 + Number(time[2] ?? 0) };
}

async function frozenArt(page, image, frozen) {
  await image.evaluate(img => img.decode());
  const src = await image.getAttribute('src');
  const delivered = await page.request.get(new URL(src, page.url()).href);
  assert(delivered.ok());
  assert.deepEqual(await delivered.body(), await readFile(new URL(`../../reference/v1/${frozen.replace(/^\.\//, '')}`, import.meta.url)));
  return src;
}

async function buy(page, shop, id, label, pointer = 'click') {
  await shop.locator(`[data-item="${id}"]`)[pointer]();
  await b(shop, label)[pointer]();
  await shop.locator('.purchase').waitFor();
}

test('D011 Wally food checkout keeps the paid preview through Phone settings and drops it on a new category', { timeout: 45_000 }, () => local(async page => {
  const market = await visit(page, 'Retail Park', 'Wallymart');
  const quip = market.locator('.greeting span');
  const entering = await quip.innerText();
  const before = await stats(page);
  await b(market, 'Food').click();
  await buy(page, market, 'wally-box-dinner', 'Buy Dinner In a Box for $48.00');
  const paid = market.locator('.purchase');
  await see(paid, /Bought Dinner In a Box for \$48\.00.*Food Capacity: 2\/2/);
  const dialogue = JSON.parse(await readFile(new URL('../../apps/web/venue-purchase-quips.json', import.meta.url), 'utf8'));
  assert.equal(await quip.innerText(), dialogue.wally['wally-box-dinner']);
  assert.notEqual(await quip.innerText(), entering);
  const pinned = await frozenArt(page, preview(market), 'location-art/wallymart-products/wally-box-dinner.png');
  assert(await paid.evaluate(el => el.parentElement?.matches('.retail-rail-footer') &&
    el.nextElementSibling?.matches('.venue-actions') && getComputedStyle(el).backgroundColor.startsWith('rgb(')));

  await b(page, 'Phone').click();
  await b(modal(page, 'Phone'), 'Game Settings').click();
  const settings = modal(page, 'Game Settings');
  await settings.getByRole('checkbox', { name: 'Show action times', exact: true }).uncheck();
  await b(settings, 'Back to Phone').click();
  await b(modal(page, 'Phone'), 'Close Phone').click();
  assert.equal(await preview(market).getAttribute('src'), pinned);
  assert.equal(await b(market, 'Food').getAttribute('aria-pressed'), 'true');
  await b(market, 'Appliances').click();
  assert.equal(await b(market, 'Appliances').getAttribute('aria-pressed'), 'true');
  assert.notEqual(await preview(market).getAttribute('src'), pinned);
  assert.deepEqual(await stats(page), { ...before, cash: before.cash - 4800 });
}));

test('D012 slots and dice in one casino visit reuse the typed stake but settle separate wagers', { timeout: 45_000 }, () => local(async page => {
  const casino = await visit(page, 'South End', 'Lucky Strike Casino');
  const stake = casino.getByRole('textbox', { name: 'Wager ($)', exact: true });
  const result = casino.locator('.right-rail .result');
  async function wager(control, stage, label) {
    const before = await stats(page);
    await b(casino, control).click();
    assert.equal(await modal(page, 'Review service').count(), 0);
    await see(casino.getByRole('group', { name: stage }), label);
    const paid = (await result.innerText()).match(/Wagered \$12\.34\. Payout \$([\d,]+\.\d{2})/);
    assert(paid);
    const payout = Math.round(Number(paid[1].replaceAll(',', '')) * 100);
    assert.deepEqual(await stats(page), { cash: before.cash - 1234 + payout, minutes: before.minutes - 120 });
  }
  await b(casino, 'Lucky Slots').click();
  await stake.fill('12.34');
  await wager('Pull the slot machine lever', 'Slot machine', /^Slot machine result:/);
  await b(casino, 'Dice Table').click();
  assert.equal(await stake.inputValue(), '12.34');
  assert.equal(await casino.getByRole('group', { name: 'Slot machine' }).count(), 0);
  assert.equal(await result.count(), 0);
  await wager('Roll dice using the left die', 'Dice table', /^Dice table result:/);
}));

async function audioProbe(page) {
  await page.addInitScript(() => {
    window.qaAudio = { elements: [], heard: [] };
    const NativeAudio = window.Audio;
    window.Audio = class extends NativeAudio {
      constructor(...args) {
        super(...args);
        window.qaAudio.elements.push(this);
        this.addEventListener('playing', () => {
          if (Number.isFinite(this.duration) && this.duration > 0) window.qaAudio.heard.push(this.currentSrc || this.src);
        });
      }
    };
  });
}

async function join(page, code, name) {
  await page.goto('/network');
  await page.getByLabel('Room code', { exact: true }).fill(code);
  await b(page, 'Find room').click();
  await page.getByLabel('Player name', { exact: true }).fill(name);
  await b(page, 'Join room').click();
  await see(page, 'Waiting for host to start');
}

async function session(page) {
  const reply = await page.request.get('/api/session');
  assert(reply.ok());
  return (await reply.json()).snapshot;
}

test('D013 alternating browser turn stops the previous diner music and effects before the next owner visits', { timeout: 65_000, skip: !lan }, async () => {
  const browser = await openBrowser();
  const baseURL = new URL(lan).origin;
  const first = 'QA Audio Cedar';
  const second = 'QA Audio Maple';
  let owner;
  let peer;
  let joined = false;
  try {
    [owner, peer] = await Promise.all([browser.newPage({ ...opts, baseURL }), browser.newPage({ ...opts, baseURL })]);
    for (const page of [owner, peer]) {
      page.setDefaultTimeout(9000);
      await audioProbe(page);
    }
    await owner.goto('/network?menu=1&play=turns');
    await owner.getByLabel('Player name', { exact: true }).fill(first);
    const creating = owner.waitForResponse(reply => new URL(reply.url()).pathname === '/api/rooms');
    await b(owner, 'Create room').click();
    const { snapshot: { code } } = await (await creating).json();
    await join(peer, code, second);
    joined = true;
    await b(owner, 'Start game').click();
    await b(owner, 'End Week').waitFor();
    const diner = await visit(owner, 'Main Street', 'Poutine Palace');
    const dinerMusic = (page, source) => page.waitForFunction(source => window.qaAudio.elements.some(audio =>
      new RegExp(source).test(audio.currentSrc) && !audio.paused && audio.currentTime > 0.05 && audio.duration > 0), source);
    await dinerMusic(owner, 'poutinepalace');
    await buy(owner, diner, 'garden-poutine', 'Buy Garden Salad Poutine for $19.00');
    await owner.waitForFunction(() => window.qaAudio.heard.some(source => /sfx_buy/.test(source)));
    assert.deepEqual(await peer.evaluate(() => window.qaAudio.heard.filter(source => /poutinepalace|sfx_buy/.test(source))), []);

    await b(owner, 'End Week').click();
    await owner.getByRole('heading', { name: `Waiting for ${second}`, exact: true }).waitFor();
    await b(peer, 'End Week').waitFor();
    assert.equal((await session(owner)).player, null);
    assert(!await owner.evaluate(() => window.qaAudio.elements.some(audio => !audio.paused && /poutinepalace|sfx_buy/.test(audio.currentSrc))));
    assert.equal(await diner.locator('.purchase').count(), 0);
    assert.deepEqual(await peer.evaluate(() => window.qaAudio.heard.filter(source => /poutinepalace|sfx_buy/.test(source))), []);
    const ownDiner = await visit(peer, 'Main Street', 'Poutine Palace');
    await dinerMusic(peer, 'poutinepalace');
    assert.equal(await ownDiner.locator('.purchase').count(), 0);
    assert.equal(await peer.evaluate(() => window.qaAudio.heard.filter(source => /sfx_buy/.test(source)).length), 0);
  } finally {
    try {
      if (joined) {
        const closed = await owner.request.post('/api/host/kick', { headers: { Origin: baseURL }, data: { seat: 2, week: 1 } });
        assert(closed.ok());
        await see(peer, /You were removed by the host/);
      }
    } finally {
      await browser.close();
    }
  }
});

test('D014 rotating the Cinemeh window keeps the pinned poster and purchases only from the priced row', { timeout: 50_000 }, () => local(async (page, pointer) => {
  const registry = JSON.parse(await readFile(new URL('../fixtures/v1-registry.json', import.meta.url), 'utf8'));
  const cinema = await visit(page, 'Main Street', 'Cinemeh', pointer);
  const greeting = b(cinema, 'Dismiss greeting');
  if (await greeting.isVisible()) await greeting[pointer]();
  const row = cinema.locator('[data-service-option]').last();
  const id = await row.getAttribute('data-service-option');
  const selected = registry.films.find(item => item.poster === id);
  assert(selected);
  await row[pointer]();
  const image = cinema.getByRole('img', { name: selected.title, exact: true });
  const original = await frozenArt(page, image, selected.artPath);
  const before = await stats(page);
  const watch = cinema.locator(`[data-film="${id}"]`);
  assert.equal(await watch.innerText(), `$${selected.price.toFixed(2)}`);
  await page.setViewportSize({ width: 844, height: 390 });
  const bounds = await cinema.boundingBox();
  assert(bounds && bounds.x >= 0 && bounds.y >= 0 && bounds.x + bounds.width <= 844 && bounds.y + bounds.height <= 390);
  await page.waitForTimeout(2500);
  assert.equal(await preview(cinema).getAttribute('src'), original);
  assert.equal(await row.getAttribute('aria-pressed'), 'true');
  assert.deepEqual(await stats(page), before);
  assert.equal(await cinema.locator('.right-rail .result').count(), 0);
  await watch[pointer]();
  assert.equal(await modal(page, 'Review service').count(), 0);
  await see(cinema.locator('.right-rail .result'), new RegExp('^Watched '));
  assert.equal((await stats(page)).cash, before.cash - Math.round(selected.price * 100));
}, { ...touch, reducedMotion: 'no-preference' }));

test('D015 controller resumes explicitly at a paid venue with current ledger and no stale selection', { timeout: 55_000, skip: !lan }, async () => {
  const browser = await openBrowser();
  const baseURL = new URL(lan).origin;
  const name = 'QA Menu Visitor';
  let host;
  try {
    host = await browser.newPage({ ...opts, baseURL });
    const owner = await browser.newPage({ ...opts, baseURL });
    for (const page of [host, owner]) page.setDefaultTimeout(9000);
    await host.goto('/');
    await host.getByRole('link', { name: 'Play at the same time', exact: true }).click();
    await host.getByLabel('Player capacity').selectOption('1');
    const creating = host.waitForResponse(reply => new URL(reply.url()).pathname === '/api/rooms');
    await b(host, 'Create room').click();
    const { snapshot: { code } } = await (await creating).json();
    await join(owner, code, name);
    await b(host, 'Start game').click();
    await b(owner, 'End Week').waitFor();
    const diner = await visit(owner, 'Main Street', 'Poutine Palace');
    await buy(owner, diner, 'garden-poutine', 'Buy Garden Salad Poutine for $35.00');
    const dialogue = JSON.parse(await readFile(new URL('../../apps/web/venue-purchase-quips.json', import.meta.url), 'utf8'));
    const quip = dialogue.poutine['garden-poutine'];
    assert.equal(await diner.locator('.greeting span').innerText(), quip);
    assert.equal(await host.getByText(quip, { exact: true }).count(), 0);
    const committed = (await session(owner)).player;
    await b(owner, 'Phone').click();
    await b(modal(owner, 'Phone'), 'Room menu').click();
    await b(owner, 'Resume room').waitFor();
    assert.equal(await owner.locator('.hud').count(), 0);
    assert.equal(await diner.count(), 0);
    await b(owner, 'Resume room').click();
    await b(owner, 'End Week').waitFor();
    const resumed = (await session(owner)).player;
    assert.deepEqual([resumed.location, resumed.portrait, resumed.cash, resumed.minutes, resumed.ledger],
      [committed.location, committed.portrait, committed.cash, committed.minutes, committed.ledger]);
    assert.equal(await diner.count(), 0);
    await owner.getByRole('combobox', { name: 'Map view', exact: true }).selectOption({ label: 'Main Street' });
    const commands = [];
    owner.on('request', request => {
      if (new URL(request.url()).pathname === '/api/action') commands.push(request.postDataJSON()?.command?.type);
    });
    await b(owner, 'Poutine Palace').click();
    await diner.waitFor();
    assert.equal(await modal(owner, 'Travel review').count(), 0);
    assert.equal(await diner.locator('.retail-item-title[aria-expanded="true"], .purchase').count(), 0);
    assert.notEqual(await diner.locator('.greeting span').innerText(), quip);
    assert(await b(diner, 'Buy Garden Salad Poutine for $35.00').isEnabled());
    assert.deepEqual(commands, []);
  } finally {
    try {
      const kick = host && b(host, `Kick player ${name}`);
      if (kick && await kick.isVisible()) {
        await kick.click();
        await b(host, 'Confirm kick').click();
        await kick.waitFor({ state: 'hidden' });
      }
    } finally {
      await browser.close();
    }
  }
});
