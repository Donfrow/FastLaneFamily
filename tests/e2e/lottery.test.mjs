import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import { test } from 'node:test';
import { localTurnNotice, openBrowser } from './browser.mjs';

const localEntry = process.env.FASTLANE_WEB_URL ?? 'http://127.0.0.1:5173/';
const lanOrigin = process.env.FASTLANE_LAN_URL;
const first = 'QA Ticket Cedar';
const second = 'QA Ticket Maple';
const ticket = 'Scratch & Sigh Lotto Pack';
const btn = (scope, name) => scope.getByRole('button', { name, exact: typeof name === 'string' });
const dialog = (page, name) => page.getByRole('dialog', { name, exact: true });
const notice = (page, name) => page.getByRole('complementary', { name, exact: true });
const trophy = page => notice(page, 'You Won the Lottery!');
const personal = page => notice(page, 'Personal updates');

async function see(scope, text) {
  await scope.getByText(text, { exact: typeof text === 'string' }).first().waitFor();
}

async function cash(page, amount) {
  await see(page.locator('.hud'), `$${(amount / 100).toFixed(2)}`);
}

async function probe(page) {
  await page.addInitScript(() => {
    window.lotteryPlayback = [];
    const NativeAudio = window.Audio;
    window.Audio = class extends NativeAudio {
      constructor(...args) {
        super(...args);
        this.addEventListener('playing', () => {
          const source = this.currentSrc || this.src;
          if (/\/sfx_lottery[.-]/i.test(source)) window.lotteryPlayback.push({ source, duration: this.duration, loop: this.loop });
        });
      }
    };
  });
}

async function buyTicket(page, { lan = false } = {}) {
  await page.getByRole('combobox', { name: 'Map view', exact: true }).selectOption({ label: 'Main Street' });
  await btn(page, 'Corner Stop Convenience').click();
  await dialog(page, 'Travel review').getByRole('radio', { name: 'Walk', exact: true }).check();
  await btn(dialog(page, 'Travel review'), 'Confirm trip').click();
  const store = page.getByRole('region', { name: 'Corner Stop Convenience venue', exact: true });
  await store.waitFor();
  const greeting = btn(store, 'Dismiss greeting');
  if (await greeting.isVisible()) await greeting.click();
  await btn(store, 'Entertainment').click();
  await store.locator('[data-item="scratch-ticket"]').click();
  const confirm = btn(store, `Buy ${ticket} for $100.00`);
  assert.equal(await confirm.innerText(),'$100.00');
  const detached = await confirm.elementHandle();
  const reply = lan ? page.waitForResponse(response => new URL(response.url()).pathname === '/api/action' &&
    response.request().postDataJSON()?.command?.type === 'buy') : null;
  await confirm.click();
  await detached.evaluate(button => button.click());
  await detached.dispose();
  await see(store.locator('.purchase'), /Results arrive in Week 2/);
  await cash(page, 190_000);
  assert.equal(await trophy(page).count(), 0);
  assert.doesNotMatch(await store.locator('.purchase').innerText(), /payout|prize|won/i);
  await btn(store, 'Close venue').click();
  return reply;
}

async function winner(page, portrait) {
  const card = trophy(page);
  await card.waitFor();
  const result = card.locator('.lottery-result');
  assert.match(await result.innerText(), /Lottery prize\s+\$50\.00\s+Packs purchased\s+1\s+Total pack cost\s+\$100\.00/);
  const face = card.locator(`img[data-portrait-id="${portrait}"]`);
  await face.waitFor();
  await face.evaluate(image => image.decode());
  assert(await face.evaluate(image => image.naturalWidth > 0));
  return card;
}

async function lotteryCue(page) {
  for (const label of ['Dismiss weekend', 'Dismiss hours notice']) {
    const close = btn(page, label);
    if (await close.isVisible()) await close.click();
  }
  const played = await page.waitForFunction(() => window.lotteryPlayback.find(entry =>
    Number.isFinite(entry.duration) && entry.duration > 0 && !entry.loop));
  const { source } = await played.jsonValue();
  const response = await page.request.get(source);
  assert(response.ok());
  assert.deepEqual(await response.body(), await readFile(new URL('../../reference/v1/audio/actual/mp3/sfx_lottery.mp3', import.meta.url)));
}

async function pass(page, name) {
  await btn(page, 'End Week').click();
  await localTurnNotice(page, name).waitFor();
  assert.equal(await trophy(page).count(), 0);
  assert.doesNotMatch(await page.locator('main#board').textContent(), /Lottery prize|Lottery payout|You Won the Lottery/);
  await btn(page, 'Ready').click();
}

test('Frozen V1 charges $100 for a sealed pack and reveals positive gross prizes privately the next week', async () => {
  const [shops, commerce, notice] = await Promise.all([
    readFile(new URL('../../reference/v1/fewsters-shops.js', import.meta.url), 'utf8'),
    readFile(new URL('../../reference/v1/fewsters-commerce.js', import.meta.url), 'utf8'),
    readFile(new URL('../../reference/v1/fewsters-turn-start.js', import.meta.url), 'utf8'),
  ]);
  assert.match(shops, /lottoPack = \{kind:'lotto', price:100, fixedPrice:true\}/);
  assert.match(shops, /lottoRolls = 100000/);
  assert.match(commerce, /pendingLottery\?\?=\{dueWeek:state\.week\+1,count:0,cost:0\}/);
  assert.match(commerce, /if \(total>0\) \{\s*state\.pendingLotteryResult=/);
  assert.match(notice, /You Won the Lottery!/);
  assert.match(notice, /theme==='lottery'\) playGameSound\('lottery'\)/);
});

test('Local seeded win and zero draw stay private, with reduced motion and one tracked prize', { timeout: 75_000 }, async () => {
  const browser = await openBrowser();
  try {
    const page = await browser.newPage({ viewport: { width: 1366, height: 768 }, reducedMotion: 'reduce',
      ignoreHTTPSErrors: new URL(localEntry).protocol === 'https:' });
    page.setDefaultTimeout(10_000);
    const errors = [];
    page.on('pageerror', error => errors.push(error.message));
    await probe(page);
    await page.goto(localEntry);
    await btn(page, 'Play on one screen').click();
    await page.getByRole('textbox', { name: 'Player 1', exact: true }).fill(first);
    await page.getByRole('textbox', { name: 'Player 2', exact: true }).fill(second);
    await page.getByRole('combobox', { name: 'Player 1 portrait' }).selectOption({ label: 'Teal Beanie' });
    await page.getByRole('combobox', { name: 'Player 2 portrait' }).selectOption({ label: 'Grandma' });
    await btn(page, 'Start game').click();
    await btn(page, 'Ready').click();
    await buyTicket(page);
    await pass(page, second);
    await buyTicket(page);
    assert.deepEqual(await page.evaluate(() => window.lotteryPlayback), []);
    await pass(page, first);

    const won = await winner(page, 'beanie');
    assert.equal(await won.locator('[data-portrait-id="grandma"]').count(), 0);
    assert.equal(await personal(page).getByText(/Lottery payout \$50\.00/).count(), 0);
    const notes = won.locator('.lottery-rain');
    if (await notes.count()) assert(await notes.evaluate(rain => getComputedStyle(rain).display === 'none'));
    await cash(page, 189_259);
    await lotteryCue(page);
    assert.equal((await page.evaluate(() => window.lotteryPlayback)).length, 1);
    await btn(won, 'Dismiss lottery result').click();
    await won.waitFor({ state: 'hidden' });
    await cash(page, 189_259);
    await pass(page, second);

    await cash(page, 185_202);
    await see(personal(page), /Lottery payout \$0\.00.*\$100\.00 on 1 pack/);
    assert.equal(await trophy(page).count(), 0);
    assert.equal((await page.evaluate(() => window.lotteryPlayback)).length, 1);
    await pass(page, first);
    await btn(page, 'Phone').click();
    await btn(dialog(page, 'Phone'), 'Previous Week Recap').click();
    const recap = dialog(page, 'Previous Week Recap');
    assert.equal(await recap.getByText('Lottery prizes', { exact: true }).count(), 1);
    await see(recap, '$50.00');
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

async function join(page, code, name, portrait) {
  await page.goto('/network');
  await page.getByLabel('Room code', { exact: true }).fill(code);
  await btn(page, 'Find room').click();
  await page.getByLabel('Player name', { exact: true }).fill(name);
  await page.getByLabel('Player portrait', { exact: true }).selectOption({ label: portrait });
  await btn(page, 'Join room').click();
  await see(page, 'Waiting for host to start');
}

test('LAN checkout replay stays sealed and the next-week prize survives reload without another credit', {
  timeout: 85_000,
  skip: !lanOrigin && 'Set FASTLANE_LAN_URL to the deployed LAN origin',
}, async () => {
  const browser = await openBrowser();
  let host;
  try {
    const baseURL = new URL(lanOrigin).origin;
    const options = { baseURL, ignoreHTTPSErrors: true, viewport: { width: 1366, height: 768 }, reducedMotion: 'no-preference' };
    host = await browser.newPage(options);
    const [owner, guest] = await Promise.all([0, 1].map(() => browser.newPage(options)));
    const errors = [];
    const frames = [];
    for (const page of [host, owner, guest]) {
      page.setDefaultTimeout(10_000);
      page.on('pageerror', error => errors.push(error.message));
      await probe(page);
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
    await join(owner, code, first, 'Brad');
    await join(guest, code, second, 'Grandma');
    await btn(host, 'Start game').click();
    await Promise.all([owner, guest].map(page => btn(page, 'End Week').waitFor()));

    const checkout = await buyTicket(owner, { lan: true });
    const receipt = (await checkout.json()).receipt;
    assert(receipt.ok);
    assert.equal(receipt.amount, 10_000);
    const duplicate = await owner.request.post('/api/action', {
      headers: { Origin: baseURL }, data: checkout.request().postDataJSON(),
    });
    assert.deepEqual((await duplicate.json()).receipt, receipt);
    await buyTicket(guest, { lan: true });
    for (const page of [owner, guest]) {
      const { player } = await session(page);
      assert.equal(player.cash, 190_000);
      assert.equal(player.ledger.purchases, 10_000);
      assert.equal(player.lotteryResult, undefined);
      assert.equal(player.ledger.prizes ?? 0, 0);
    }

    await Promise.all([owner, guest].map(page => btn(page, 'End Week').click()));
    await Promise.all([owner, guest].map(page => see(page.locator('.hud'), 'Week 2')));
    const won = await winner(owner, 'brad');
    const art = won.locator('img[data-portrait-id="brad"]');
    const portrait = await owner.request.get(new URL(await art.getAttribute('src'), owner.url()).href);
    assert(portrait.ok());
    assert.deepEqual(await portrait.body(), await readFile(new URL('../../reference/v1/location-art/player-portraits/brad-illustrated.png', import.meta.url)));
    const rain = won.locator('.lottery-rain');
    await rain.waitFor();
    assert.equal(await rain.getAttribute('aria-hidden'), 'true');
    assert.notEqual(await rain.locator('span').first().evaluate(note => getComputedStyle(note).animationName), 'none');
    await owner.emulateMedia({ reducedMotion: 'reduce' });
    await rain.waitFor({ state: 'hidden' });
    await winner(owner, 'brad');
    await lotteryCue(owner);
    await cash(owner, 189_259);
    await cash(guest, 185_202);
    assert.equal(await trophy(guest).count(), 0);
    await see(personal(guest), /Lottery payout \$0\.00.*\$100\.00 on 1 pack/);
    assert.deepEqual(await guest.evaluate(() => window.lotteryPlayback), []);
    const before = (await session(owner)).player;
    assert.equal(before.ledger.prizes, 5000);
    assert.deepEqual(before.lotteryResult, { dueWeek: 2, count: 1, cost: 10_000, prize: 5000 });
    assert.equal((await session(guest)).player.lotteryResult, undefined);
    await btn(won, 'Dismiss lottery result').click();
    await owner.reload();
    await winner(owner, 'brad');
    const reloaded = (await session(owner)).player;
    assert.equal(reloaded.cash, before.cash);
    assert.equal(reloaded.ledger.prizes, 5000);
    assert.deepEqual(reloaded.lotteryResult, before.lotteryResult);
    assert.equal(await trophy(host).count(), 0);
    assert.deepEqual(await host.evaluate(() => window.lotteryPlayback), []);
    const privateFields = /"(?:lottery|lotteryResult|prize|prizes|purchases|cash)"\s*:/;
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
