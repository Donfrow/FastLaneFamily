import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import { test } from 'node:test';
import { weekendOutcome, weekendRandom } from '../../packages/game-core/weekend.ts';
import { closeWeeklyUpdates, localTurnNotice, openBrowser, screenshot } from './browser.mjs';

const localEntry = process.env.FASTLANE_WEB_URL ?? 'http://127.0.0.1:5173/';
const lanOrigin = process.env.FASTLANE_LAN_URL;
const first = 'QA Weekend Cedar';
const second = 'QA Weekend Maple';
const paidStory = weekendOutcome(201_800, weekendRandom(42, 2, 1), [], 0);
const otherPaidStory = weekendOutcome(200_000, weekendRandom(42, 2, 2), [], 0);
const freeStory = weekendOutcome(2000, weekendRandom(42, 2, 2));
const privateStories = [paidStory, otherPaidStory, freeStory].map(({title}) => title);
const weekendTitle = 'What You Did This Weekend';
const btn = (scope, name) => scope.getByRole('button', { name, exact: true });
const weekend = page => page.getByRole('complementary', { name: weekendTitle, exact: true });
const cbc = page => page.getByRole('complementary', { name: 'CBC News', exact: true });
const dialog = (page, name) => page.getByRole('dialog', { name, exact: true });
const fallbackArt = 'riverside-park.png';

async function see(scope, text) {
  await scope.getByText(text, { exact: typeof text === 'string' }).first().waitFor();
}

async function cash(page, amount) {
  const close = btn(page,'Close newspaper');
  if (await close.isVisible()) await close.tap();
  await see(page.locator('.hud'), `$${(amount / 100).toFixed(2)}`);
}

async function audioProbe(page) {
  await page.addInitScript(() => {
    const NativeAudio = window.Audio;
    window.qaWeekend = { elements: [], starts: [] };
    window.Audio = class extends NativeAudio {
      constructor(...args) {
        super(...args);
        window.qaWeekend.elements.push(this);
        this.addEventListener('playing', () => {
          const url = this.currentSrc || this.src;
          if (/\/weekend[.-]/i.test(url)) window.qaWeekend.starts.push(url);
        });
      }
    };
  });
}

async function seekWeekend(player) {
  await player.waitForFunction(() => window.qaWeekend.elements.some(audio =>
    /\/weekend[.-]/i.test(audio.currentSrc || audio.src) && Number.isFinite(audio.duration) && audio.duration > 0 &&
    !audio.paused && audio.currentTime > 0.05 && audio.loop && audio.volume === 0.8));
}

async function weekendQuiet(player) {
  await player.waitForFunction(() => window.qaWeekend.elements.every(audio =>
    !/\/weekend[.-]/i.test(audio.currentSrc || audio.src) || audio.paused));
}

async function audioStarts(page) {
  return page.evaluate(() => window.qaWeekend.starts);
}

async function checkAudioBytes(page) {
  const [source] = await audioStarts(page);
  assert(source);
  const reply = await page.request.get(source);
  assert(reply.ok(), source);
  assert.deepEqual(await reply.body(), await readFile(new URL('../../reference/v1/audio/actual/mp3/weekend.mp3', import.meta.url)));
}

async function card(page, story, charge) {
  const notice = weekend(page);
  await notice.getByRole('heading', { name: story.title, exact: true }).waitFor();
  await see(notice, story.detail);
  assert.match(await notice.locator('.weekend-spending').innerText(), /^Weekend spending\b/);
  await see(notice, charge);
  const image = notice.locator('img');
  await image.waitFor({state:'attached'});
  await image.evaluate(element => element.decode());
  const url = new URL(await image.getAttribute('src'), page.url()).href;
  const response = await page.request.get(url);
  assert(response.ok(), url);
  assert.deepEqual(await response.body(), await readFile(new URL(`../../reference/v1/location-art/${story.scene ?? fallbackArt}`, import.meta.url)));
  return notice;
}

async function stayInBoard(page, notice) {
  const [board, rect] = await Promise.all([page.locator('main#board').boundingBox(), notice.boundingBox()]);
  assert(board && rect);
  assert(rect.x >= board.x - 1 && rect.x + rect.width <= board.x + board.width + 1);
  assert(rect.y >= board.y - 1 && rect.y + rect.height <= board.y + board.height + 1);
}

async function venue(page, district, name) {
  const picker = btn(page, 'Map view');
  if (await picker.isVisible()) {
    await picker.click();
    await btn(dialog(page, 'Map view'), district).click();
  } else {
    await page.getByRole('combobox', { name: 'Map view', exact: true }).selectOption({ label: district });
  }
  await btn(page, name).click();
  const review = dialog(page, 'Travel review');
  await review.getByRole('radio', { name: 'Walk', exact: true }).check();
  await btn(review, 'Confirm trip').click();
  const target = page.getByRole('region', { name: `${name} venue`, exact: true });
  await target.waitFor();
  const greeting = btn(target, 'Dismiss greeting');
  if (await greeting.isVisible()) await greeting.click();
  return target;
}

async function createPersonalUpdate(page) {
  const news = await venue(page, 'Main Street', 'Cry Blame Compensate News');
  await news.locator('[data-news-submit="cbcHardship"]').click();
  await see(news, /CBC paid for your hardship interview/);
  await btn(news, 'Close venue').click();
}

async function reserveCash(page) {
  const bank = await venue(page, 'Main Street', 'Trusty Dollars Bank');
  await bank.getByLabel('Amount ($)', { exact: true }).fill('2000.00');
  await btn(bank, 'Deposit').click();
  await btn(dialog(page, 'Review deposit'), 'Confirm deposit').click();
  await see(bank, /Savings balance\s*\$2000\.00/);
  await btn(bank, 'Close venue').click();
}

async function pass(page, name) {
  await btn(page, 'End Week').click();
  await localTurnNotice(page, name).waitFor();
  assert.equal(await weekend(page).count(), 0);
  assert.equal(await cbc(page).count(), 0);
  const text = await page.locator('main#board').textContent();
  assert.doesNotMatch(text, /What You Did This Weekend|Weekend spending/);
  for (const title of privateStories) assert(!text.includes(title));
  assert.doesNotMatch(await page.evaluate(() => document.activeElement?.textContent ?? ''), /Dismiss weekend/);
  await weekendQuiet(page);
  await btn(page, 'Ready').click();
}

test('Frozen V1 gates the weekend to later weeks, applies its cash floor, and uses one-shot media', async () => {
  const [source, entry] = await Promise.all([
    readFile(new URL('../../reference/v1/fewsters-turn-start.js', import.meta.url), 'utf8'),
    readFile(new URL('../../reference/v1/fewsters-in-the-fast-lane-vga.html', import.meta.url), 'utf8'),
  ]);
  assert.match(source, /state\.week===1[\s\S]*return;\s*\}\s*const budget=turnStartBudget/);
  assert.match(source, /Math\.max\(0,cents-2000\)/);
  assert.match(source, /player\.cash=roundCurrency\(player\.cash-charge\/100\)/);
  assert.match(source, /weekend\.mp3`,0\.8\)/);
  assert.match(source, /weekend:'riverside-park\.png'/);
  assert.match(source, /\['weekend','What You Did This Weekend',\[weekend\]\]/);
  assert.match(entry, /rows\.push\(\['Weekend spending',money\(ledger\.weekendSpending\)\]\)/);
});

test('Local weekend shows each owner’s paid or free card, with independent notices, audio and recap', { timeout: 85_000 }, async () => {
  const browser = await openBrowser();
  try {
    const page = await browser.newPage({ viewport: { width: 1366, height: 768 }, hasTouch: true, isMobile: true,
      reducedMotion: 'reduce', ignoreHTTPSErrors: new URL(localEntry).protocol === 'https:' });
    page.setDefaultTimeout(10_000);
    const errors = [];
    page.on('pageerror', error => errors.push(error.message));
    await audioProbe(page);
    await page.goto(localEntry);
    await btn(page, 'Play on one screen').tap();
    await page.getByRole('textbox', { name: 'Player 1', exact: true }).fill(first);
    await page.getByRole('textbox', { name: 'Player 2', exact: true }).fill(second);
    await btn(page, 'Start game').tap();
    assert.equal(await weekend(page).count(), 0);
    await btn(page, 'Ready').tap();
    assert.equal(await weekend(page).count(), 0);
    assert.deepEqual(await audioStarts(page), []);
    await createPersonalUpdate(page);
    await cash(page, 201_800);
    await pass(page, second);
    await reserveCash(page);
    await cash(page, 0);

    await page.setViewportSize({ width: 390, height: 844 });
    await pass(page, first);
    const outcome = weekendOutcome(201_800, weekendRandom(42, 2, 1), [], 0);
    const charge = '$'+(outcome.charge/100).toFixed(2);
    const paid = await card(page, outcome, charge);
    assert(await paid.locator('.weekly-notice-page').isVisible());
    await seekWeekend(page);
    assert.equal((await audioStarts(page)).length, 1);
    await checkAudioBytes(page);
    await stayInBoard(page, paid);
    await screenshot(page, 'weekend-paid-portrait.png');
    await page.setViewportSize({ width: 844, height: 390 });
    await stayInBoard(page, paid);
    await paid.locator('img').waitFor({state:'visible'});
    await see(paid, charge);
    await screenshot(page, 'weekend-paid-landscape.png');
    assert.equal((await audioStarts(page)).length, 1);

    await btn(paid, 'Dismiss weekend').tap();
    await paid.waitFor({ state: 'hidden' });
    await weekendQuiet(page);
    let profile = false;
    await closeWeeklyUpdates(page, async notice => {
      if (/CBC Profiles QA Weekend Cedar/.test(await notice.innerText())) profile = true;
    });
    assert(profile);
    await cash(page, 201_800-outcome.charge+6900); // Seed 42 viewer donations.

    await pass(page, second);
    const free = await card(page, freeStory, '$0.00');
    await seekWeekend(page);
    assert.equal((await audioStarts(page)).length, 2);
    assert.equal(await cbc(page).getByText(/CBC Profiles QA Weekend Cedar/).count(), 0);
    await btn(free, 'Dismiss weekend').tap();
    await free.waitFor({ state: 'hidden' });
    await weekendQuiet(page);
    await closeWeeklyUpdates(page);
    await cash(page, 0);

    await pass(page, first);
    await closeWeeklyUpdates(page);
    if (await btn(page,'Close newspaper').isVisible()) await btn(page,'Close newspaper').tap();
    await btn(page, 'Phone').tap();
    await btn(dialog(page, 'Phone'), 'Previous Week Recap').tap();
    const recap = dialog(page, 'Previous Week Recap');
    const debit = recap.getByText('Weekend spending', { exact: true });
    assert.equal(await debit.count(), 1);
    await see(recap, '−'+charge);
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

function endedWeek(page) {
  return page.waitForResponse(response => new URL(response.url()).pathname === '/api/action' &&
    response.request().postDataJSON()?.command?.type === 'endWeek');
}

test('LAN weekend snapshots distinguish controllers, preserve the card after reload, and never re-debit', {
  timeout: 85_000,
  skip: !lanOrigin && 'Set FASTLANE_LAN_URL to the deployed LAN origin',
}, async () => {
  const browser = await openBrowser();
  try {
    const baseURL = new URL(lanOrigin).origin;
    const options = { baseURL, ignoreHTTPSErrors: true, viewport: { width: 1366, height: 768 }, reducedMotion: 'reduce' };
    const [host, owner, guest] = await Promise.all([0, 1, 2].map(() => browser.newPage(options)));
    const frames = [];
    const errors = [];
    for (const page of [host, owner, guest]) {
      page.setDefaultTimeout(10_000);
      page.on('pageerror', error => errors.push(error.message));
      await audioProbe(page);
    }
    host.on('websocket', socket => {
      if (new URL(socket.url()).pathname === '/live') socket.on('framereceived', ({ payload }) => frames.push(payload.toString()));
    });
    await host.goto(baseURL);
    await host.getByRole('link', { name: 'Play at the same time', exact: true }).click();
    await host.getByLabel('Player capacity').selectOption('2');
    await host.getByLabel('Opening profile').selectOption('guided');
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
    assert.equal(await weekend(owner).count(), 0);
    assert.equal(await weekend(guest).count(), 0);
    await createPersonalUpdate(owner);
    const basis = [(await session(owner)).player.cash, (await session(guest)).player.cash];
    assert.deepEqual(basis, [201_800, 200_000]);
    const prior = endedWeek(owner);
    await Promise.all([owner, guest].map(page => btn(page, 'End Week').click()));
    const priorReply = await prior;

    const paid = await card(owner, paidStory, '$28.71');
    const otherPaid = await card(guest, otherPaidStory, '$23.99');
    await seekWeekend(owner);
    await seekWeekend(guest);
    assert.equal(await otherPaid.getByText('$28.71', { exact: true }).count(), 0);
    assert.equal(await guest.getByText(/CBC Profiles QA Weekend Cedar/).count(), 0);
    assert.equal((await audioStarts(owner)).length, 1);

    const privatePlayers = await Promise.all([owner, guest].map(async page => (await session(page)).player));
    assert.deepEqual(privatePlayers.map(player => player.ledger.weekendSpending), [2871, 2399]);
    assert.deepEqual(privatePlayers.map((player, index) => basis[index] + (player.ledger.cbcDonations ?? 0) - player.cash), [2871, 2399]);

    const replay = await owner.request.post('/api/action', {
      headers: { Origin: baseURL }, data: priorReply.request().postDataJSON(),
    });
    assert.deepEqual((await replay.json()).receipt, (await priorReply.json()).receipt);
    await owner.reload();
    await card(owner, paidStory, '$28.71');
    const resumed = (await session(owner)).player;
    assert.equal(resumed.cash, privatePlayers[0].cash);
    assert.equal(resumed.ledger.weekendSpending, 2871);
    assert.equal(resumed.weekend.charge, 2871);
    assert.equal((await session(guest)).player.cash, privatePlayers[1].cash);

    await btn(paid, 'Dismiss weekend').click();
    await paid.waitFor({ state: 'hidden' });
    await see(cbc(owner), /CBC Profiles QA Weekend Cedar/);
    await btn(cbc(owner), 'Dismiss CBC News').click();
    await weekendQuiet(owner);
    await otherPaid.waitFor();
    await Promise.all([owner,guest].map(page=>closeWeeklyUpdates(page)));
    await see(host, 'Main Street protest');
    assert.equal(await weekend(host).count(), 0);
    assert.deepEqual(await audioStarts(host), []);
    const publicKeys = /"(?:weekend|weekendSpending|cash|remainingBudget)"\s*:/;
    assert.doesNotMatch(JSON.stringify(await session(host)), publicKeys);
    assert(frames.length > 10);
    for (const frame of frames) {
      assert.doesNotMatch(frame, publicKeys);
      for (const title of privateStories) assert(!frame.includes(title));
    }
    assert.deepEqual(errors, []);

    for (const name of [first, second]) {
      const kick = btn(host, `Kick player ${name}`);
      await kick.click();
      await btn(host, 'Confirm kick').click();
      await kick.waitFor({ state: 'hidden' });
    }
  } finally {
    await browser.close();
  }
});
