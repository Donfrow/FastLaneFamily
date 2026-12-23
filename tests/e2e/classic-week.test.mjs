import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import { test } from 'node:test';
import { localTurnNotice, openBrowser } from './browser.mjs';

const localEntry = process.env.FASTLANE_WEB_URL ?? 'http://127.0.0.1:5173/';
const lanOrigin = process.env.FASTLANE_LAN_URL;
const first = 'QA Classic Cedar';
const second = 'QA Classic Maple';
const corner = 'Corner Stop Convenience';
const issue = 'The CBC Town Edition';
const opts = { ignoreHTTPSErrors: true, viewport: { width: 1366, height: 768 }, reducedMotion: 'reduce' };
const btn = (scope, name) => scope.getByRole('button', { name, exact: typeof name === 'string' });
const dlg = (page, name) => page.getByRole('dialog', { name, exact: true });
const board = page => page.locator('main#board');
const map = page => page.getByRole('combobox', { name: 'Map view', exact: true });
const gate = page => dlg(page, 'Weekly updates');
const paper = page => dlg(page, 'CBC Town Edition');

async function see(scope, text) {
  await scope.getByText(text, { exact: typeof text === 'string' }).first().waitFor();
}

async function classic(page, scene, initialProfile = 'fresh') {
  const profile = page.getByRole('combobox', { name: 'Opening profile', exact: true });
  assert.equal(await profile.inputValue(), initialProfile);
  await profile.selectOption({ label: 'Classic V1' });
  await page.getByRole('combobox', { name: 'Demo event', exact: true }).selectOption({ label: scene });
}

async function readPaper(page, { lan = false, issueWeek = 1, headline } = {}) {
  await map(page).selectOption({ label: 'Main Street' });
  await btn(page, corner).click();
  const travel = dlg(page, 'Travel review');
  await travel.waitFor();
  assert(await travel.getByRole('radio', { name: 'Walk', exact: true }).isChecked());
  assert(await travel.getByRole('radio', { name: 'Rideshare', exact: true }).isDisabled());
  await btn(travel, 'Confirm trip').click();
  const shop = page.getByRole('region', { name: corner + ' venue', exact: true });
  await shop.waitFor();
  const greet = btn(shop, 'Dismiss greeting');
  if (await greet.isVisible()) await greet.click();
  await btn(shop, 'Newspapers').click();
  await shop.locator('[data-item="cbc-newspaper"]').click();
  const buy = btn(shop, 'Buy ' + issue + ' for $2.00');
  assert.equal(await buy.innerText(),'$2.00');
  assert.equal(await paper(page).count(), 0);
  const reply = lan && sent(page, 'buy');
  await buy.click();
  await paper(page).waitFor();
  if (headline) await see(paper(page), headline);
  await see(paper(page), new RegExp('Week ' + issueWeek + '\\b'));
  assert(await shop.isVisible());
  return reply ? await reply : null;
}

async function closePaper(page) {
  await btn(paper(page), 'Close newspaper').click();
  await paper(page).waitFor({ state: 'hidden' });
  const shop = page.getByRole('region', { name: corner + ' venue', exact: true });
  assert(await shop.isVisible());
  assert.equal(await shop.locator('[data-item="cbc-newspaper"]').getAttribute('aria-pressed'), 'true');
  assert(await btn(shop, 'Buy ' + issue + ' for $2.00').isDisabled());
  await see(shop, /Already read this week/);
  await btn(shop, 'Close venue').click();
  await shop.waitFor({ state: 'hidden' });
}

async function assertGate(page) {
  await gate(page).waitFor();
  await btn(gate(page), 'Dismiss weekend').waitFor();
  assert.equal(await btn(page, /^(?:Start|Begin) Week$/).count(), 0);
  await see(gate(page), /^Week 2(?: - .+)?$/);
  assert.equal(await btn(page, 'Phone').count(), 0);
  assert.equal(await btn(page, 'End Week').count(), 0);
  assert.equal(await page.locator('[data-go]').count(), 0);
  assert(await page.locator('.map-viewport').isVisible());
}

async function dismissUpdates(page) {
  await btn(gate(page), 'Dismiss weekend').click();
  await btn(gate(page), 'Dismiss hours notice').click();
  await gate(page).waitFor({ state: 'hidden' });
  const resume = btn(paper(page), 'Close newspaper');
  await resume.or(btn(page, 'End Week')).waitFor();
  if (await resume.isVisible()) await resume.click();
  await btn(page, 'End Week').waitFor();
}

async function finishLocalWeek(page, next) {
  await btn(page, 'End Week').click();
  await localTurnNotice(page, next).waitFor();
  assert.doesNotMatch(await board(page).textContent(), /CBC Town Edition|Weekend spending|Hours Lost|\$1998/);
  await btn(page, 'Ready').click();
}

test('Frozen V1 setup, private week start and paid newspaper are present in the reference', async () => {
  const [source, turn, shops, receipts] = await Promise.all([
    'fewsters-in-the-fast-lane-vga.html', 'fewsters-turn-start.js', 'fewsters-shops.js', 'fewsters-purchase-results.js',
  ].map(name => readFile(new URL('../../reference/v1/' + name, import.meta.url), 'utf8')));
  assert.match(source, /starter:\{wheels:false\}/);
  assert.match(source, /rideshare.*smartPhoneServiceBlock\(\)/);
  assert.match(turn, /showTurnStartDialog\('private',title,last\?'Start Week':'Continue'\)/);
  assert.match(shops, /id:'cbc-newspaper'.*price:2, kind:'newspaper', fixedPrice:true/);
  assert.match(receipts, /function showPurchasedNewspaper\(week\)/);
});

test('Local Classic V1 starts unemployed and keeps a private Week 2 gate and newspaper per seat', { timeout: 85_000 }, async () => {
  const browser = await openBrowser();
  try {
    const page = await browser.newPage(opts);
    page.setDefaultTimeout(10_000);
    await page.goto(localEntry);
    await btn(page, 'Play on one screen').click();
    await classic(page, 'Bridge closure');
    await page.getByLabel('Player 1', { exact: true }).fill(first);
    await page.getByLabel('Player 2', { exact: true }).fill(second);
    await btn(page, 'Start game').click();
    await btn(page, 'Ready').click();
    await see(paper(page), 'North Bridge closed');
    assert(await btn(paper(page), 'Close newspaper').evaluate(node => node === document.activeElement));
    await page.keyboard.press('Escape');
    await page.getByRole('img', { name: 'Road closed', exact: true }).first().waitFor();
    await see(page.locator('.hud'), '$2000.00');
    await readPaper(page, { headline: 'North Bridge closed' });
    await see(page.locator('.hud'), '$1998.00');
    await closePaper(page);
    await finishLocalWeek(page, second);
    await see(page.locator('.hud'), '$2000.00');
    assert.equal(await paper(page).count(), 0);
    await map(page).selectOption({ label: 'Main Street' });
    await btn(page, 'Poutine Palace').click();
    const review = dlg(page, 'Travel review');
    await btn(review, 'Confirm trip').click();
    const poutine = page.getByRole('region', { name: 'Poutine Palace venue', exact: true });
    await poutine.waitFor();
    assert.equal(await btn(poutine, 'Work shift').count(), 0);
    await btn(poutine, 'Close venue').click();
    await finishLocalWeek(page, first);
    await assertGate(page);
    await dismissUpdates(page);
    await readPaper(page, { issueWeek: 2 });
    await closePaper(page);
    await finishLocalWeek(page, second);
    await assertGate(page);
    await dismissUpdates(page);
  } finally {
    await browser.close();
  }
});

async function session(page) {
  const response = await page.request.get('/api/session');
  assert(response.ok());
  return (await response.json()).snapshot;
}

function sent(page, type) {
  return page.waitForResponse(response => new URL(response.url()).pathname === '/api/action'
    && response.request().postDataJSON()?.command?.type === type);
}

async function replay(page, response, receipt) {
  const repeated = await page.request.post('/api/action', {
    headers: { Origin: new URL(page.url()).origin }, data: response.request().postDataJSON(),
  });
  assert.deepEqual((await repeated.json()).receipt, receipt);
}

test('Published Classic LAN privately gates each controller on Week 2 across resume', {
  timeout: 95_000, skip: !lanOrigin && 'Set FASTLANE_LAN_URL to the deployed LAN origin',
}, async () => {
  const browser = await openBrowser();
  let host;
  try {
    const baseURL = new URL(lanOrigin).origin;
    const options = { ...opts, baseURL };
    host = await browser.newPage(options);
    const [owner, peer] = await Promise.all([browser.newPage(options), browser.newPage(options)]);
    const frames = [];
    for (const page of [host, owner, peer]) page.setDefaultTimeout(10_000);
    host.on('websocket', socket => {
      if (new URL(socket.url()).pathname === '/live') socket.on('framereceived', ({ payload }) => frames.push(payload.toString()));
    });
    await host.goto(baseURL);
    await host.getByRole('link', { name: 'Play at the same time', exact: true }).click();
    await host.getByLabel('Player capacity').selectOption('2');
    await classic(host, 'Picket', 'fresh');
    await host.getByRole('combobox', { name: 'CBC hiring penalty', exact: true }).selectOption({ label: 'High' });
    const created = host.waitForResponse(response => new URL(response.url()).pathname === '/api/rooms');
    await btn(host, 'Create room').click();
    const creation = await created;
    assert(creation.ok());
    assert.equal(creation.request().postDataJSON().cbcPenalty, 'high');
    const { snapshot: { code } } = await creation.json();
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
    const publicState = await session(host);
    assert(publicState.game.town.closed.length > 0);
    await host.getByRole('img', { name: 'Road closed', exact: true }).first().waitFor();
    const starter = (await session(owner)).player;
    assert.equal(starter.job, 'unemployed');
    assert.equal(starter.minutes, 3_600);
    assert.equal(starter.cash, 200_000);
    const headline = 'Picket Blocks Access to Fulfillment Centre #4';
    const reply = await readPaper(owner, { lan: true, headline });
    const { receipt } = await reply.json();
    assert(receipt.ok);
    assert.deepEqual(receipt.newspaper, { week: 1, headline });
    await replay(owner, reply, receipt);
    assert.equal((await session(owner)).player.cash, 199_800);
    assert.equal((await session(peer)).player.cash, 200_000);
    assert.equal(await paper(peer).count(), 0);
    assert.equal(await paper(host).count(), 0);
    await closePaper(owner);

    for (const page of [owner, peer]) {
      const posted = sent(page, 'endWeek');
      await btn(page, 'End Week').click();
      const { receipt: ended } = await (await posted).json();
      assert(ended.ok, ended.message);
    }
    try {
      await Promise.all([assertGate(owner), assertGate(peer)]);
    } catch (error) {
      const diagnostic = await Promise.all([owner, peer].map(async page => {
        const { game, player } = await session(page);
        return { week: game?.week, phase: game?.phase, playerPhase: player?.phase, startPending: player?.startPending,
          visible: (await board(page).innerText()).slice(-450) };
      }));
      throw Error('Expected both private Week 2 start gates: ' + JSON.stringify(diagnostic), { cause: error });
    }
    const pending = (await session(owner)).player;
    assert.equal(pending.startPending, true);
    assert.equal(pending.minutes, 54 * 60);
    const blocked = await owner.request.post('/api/action', {
      headers: { Origin: baseURL },
      data: { command: { type: 'endWeek', id: 'qa-attempt-end-before-start', seat: pending.id, week: 2 } },
    });
    const rejection = (await blocked.json()).receipt;
    assert.equal(rejection.ok, false);
    assert.match(rejection.message, /week-start notices|weekly updates/i);
    await owner.reload();
    await assertGate(owner);
    const resumed = (await session(owner)).player;
    assert.equal(resumed.startPending, true);
    assert.equal(resumed.cash, pending.cash);
    assert.equal(resumed.minutes, pending.minutes);
    const start = sent(owner, 'acknowledgeWeek');
    await dismissUpdates(owner);
    const started = await start;
    const acknowledged = (await started.json()).receipt;
    assert(acknowledged.ok);
    await replay(owner, started, acknowledged);
    await btn(owner, 'End Week').waitFor();
    const active = (await session(owner)).player;
    assert.equal(active.startPending, undefined);
    assert.equal(active.cash, pending.cash);
    assert.equal(active.minutes, pending.minutes);
    assert.equal((await session(peer)).player.startPending, true);
    await assertGate(peer);
    await dismissUpdates(peer);
    assert.equal(await gate(host).count(), 0);
    const fields = /"(?:startPending|newspaper|cash|minutes|ledger|turnStartHours|weekend)"\s*:/;
    assert.doesNotMatch(JSON.stringify(await session(host)), fields);
    assert(frames.length > 10);
    for (const frame of frames) assert.doesNotMatch(frame, fields);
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
