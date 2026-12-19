import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import { test } from 'node:test';
import { openBrowser } from './browser.mjs';

const localEntry = process.env.FASTLANE_WEB_URL ?? 'http://127.0.0.1:5173/';
const lanOrigin = process.env.FASTLANE_LAN_URL;
const worker = 'QA Week Worker';
const other = 'QA Next Worker';
const residentName = 'Slum Lord Apartments';
const cafeName = 'Poutine Palace';
const btn = (scope, name) => scope.getByRole('button', { name, exact: typeof name === 'string' });
const dialog = (page, name) => page.getByRole('dialog', { name, exact: true });
const website = (scope, name) => btn(scope.getByRole('navigation', { name: 'Computer websites' }), name);
const money = cents => '$' + (cents / 100).toFixed(2);

async function see(scope, text) {
  await scope.getByText(text, { exact: typeof text === 'string' }).first().waitFor();
}

async function stats(page) {
  const hud = await page.locator('.hud').innerText();
  const balance = hud.match(/Cash\s*\$([\d,.]+)/);
  const time = hud.match(/Hours\s*([^\r\n]*?)\s*Meals/);
  assert(balance && time, hud);
  const hours = Number(time[1].match(/(\d+)h/)?.[1] ?? 0);
  const minutes = Number(time[1].match(/(\d+)m/)?.[1] ?? 0);
  return { cash: Math.round(Number(balance[1].replaceAll(',', '')) * 100), minutes: hours * 60 + minutes };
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
    if (await confirm.isVisible()) {
      await page.getByRole('radio', { name: 'Walk', exact: true }).check();
      await confirm.click();
    }
    await venue.waitFor();
  } catch (error) {
    throw Error(`Entry to ${name} did not open. Browser displayed ${(await page.locator('main#board').innerText()).slice(0, 1200)}`, { cause: error });
  }
  const greeting = btn(venue, 'Dismiss greeting');
  if (await greeting.isVisible()) await greeting.click();
  return venue;
}

async function buy(page, venue, category, product, cents) {
  if (category) await btn(venue, category).click();
  await btn(venue.locator('.catalog'), new RegExp('^' + product)).click();
  await btn(venue, `Buy ${product} for ${money(cents)}`).click();
  await see(venue.locator('.purchase'), new RegExp('Bought ' + product));
}

async function homeApps(page) {
  const initialHome = await visit(page, 'West End', residentName);
  assert.equal(await btn(initialHome, /^Use .*computer|^Use Refurbished Desk Brick/).count(), 0);
  const shop = await visit(page, 'Retail Park', 'Discount Dave’s Appliances');
  await buy(page, shop, 'Computers', 'Refurbished Desk Brick', 18_000);
  const home = await visit(page, 'West End', residentName);
  const desk = btn(home, 'Use Refurbished Desk Brick');
  await desk.click();
  await home.getByRole('heading', { name: 'Home computer', exact: true }).waitFor();
  assert(await home.getByRole('heading', { name: 'Home computer', exact: true }).evaluate(heading=>document.activeElement === heading));
  assert(await home.isVisible());
  await btn(home, 'Order Goods').click();
  const prime = dialog(page, 'Sherwood Prime');
  await see(prime, 'Home computer');
  await btn(prime, 'Back to apartment').click();
  await home.getByRole('heading', { name: 'Home computer', exact: true }).waitFor();
  assert(await btn(home, 'Order Goods').evaluate(control=>document.activeElement === control));

  await btn(home, 'Online Job Search').click();
  const jobs = dialog(page, 'Job Applications');
  await btn(jobs, 'Job listings').waitFor();
  await website(jobs, 'Order Goods').click();
  await prime.waitFor();
  assert.equal(await website(prime, 'Order Goods').getAttribute('aria-current'), 'page');
  await website(prime, 'Online Payments').click();
  const payments = dialog(page, 'Online Payments');
  await btn(payments, 'Pay rent in advance').waitFor();
  await website(payments, 'Savings, Loans & Stocks').click();
  const bank = dialog(page, 'Savings, Loans & Stocks');
  for (const tab of ['Savings', 'Stock Exchange', 'Loans']) await btn(bank, tab).waitFor();
  const beforeDeposit = await stats(page);
  await bank.getByLabel('Amount ($)', { exact: true }).fill('12.50');
  await btn(bank, 'Deposit').click();
  const review = dialog(page, 'Review deposit');
  await see(review, '$12.50');
  await btn(review, 'Confirm deposit').click();
  await see(bank, /Savings balance\s*\$12\.50/);
  assert.deepEqual(await stats(page), { ...beforeDeposit, cash: beforeDeposit.cash - 1250 });
  await btn(bank, 'Back to computer').click();
  await home.getByRole('heading', { name: 'Home computer', exact: true }).waitFor();
  await btn(home, 'Back to apartment').click();
  await btn(home, 'My Belongings').waitFor();
  assert(await desk.isVisible());
  assert(await home.isVisible());
}

async function session(page) {
  const response = await page.request.get('/api/session');
  assert.equal(response.status(), 200);
  return (await response.json()).snapshot;
}

async function watchEndCue(page) {
  await page.addInitScript(() => {
    const AudioElement = window.Audio;
    window.playedEndCues = 0;
    window.Audio = function (source) {
      const element = new AudioElement(source);
      if (/sfx_endturn(?:[.-])/i.test(source ?? '')) {
        element.addEventListener('playing', () => window.playedEndCues++);
      }
      return element;
    };
  });
}

async function workWeek(page, lan) {
  const cafe = await visit(page, 'Main Street', cafeName);
  const before = await stats(page);
  assert(before.minutes > 480 && before.minutes % 480 > 0, `Exercise full shifts and a final partial shift from ${before.minutes} minutes`);
  const wages = Math.round(1125 * before.minutes / 60);
  const work = btn(cafe, /^Work for Week\b/i);
  const original = await work.elementHandle();
  const replyPromise = lan ? page.waitForResponse(response => new URL(response.url()).pathname === '/api/action' &&
    /^work/.test(response.request().postDataJSON()?.command?.type ?? '')) : null;
  await work.click();
  await original.evaluate(button => button.click());
  await original.dispose();
  await cafe.locator('.result').waitFor();
  assert((await cafe.locator('.result').innerText()).includes(money(wages)));
  assert.deepEqual(await stats(page), { cash: before.cash + wages, minutes: 0 });
  assert(await cafe.isVisible());
  assert(await work.isDisabled());
  assert.equal(await cafe.locator('.result').count(), 1);
  await page.waitForFunction(() => window.playedEndCues === 1);
  if (replyPromise) {
    const reply = await replyPromise;
    const { receipt } = await reply.json();
    assert(receipt.ok);
    assert.equal(receipt.amount, wages);
    const replay = await page.request.post('/api/action', {
      headers: { Origin: new URL(lanOrigin).origin }, data: reply.request().postDataJSON(),
    });
    assert.deepEqual((await replay.json()).receipt, receipt);
    const state = (await session(page)).player;
    assert.equal(state.ledger.wages, wages);
    assert.equal(state.ledger.minutesWorked, before.minutes);
    const batches = Array.from({ length: Math.ceil(before.minutes / 480) }, (_, index) => Math.min(480, before.minutes - 480 * index));
    assert.deepEqual(state.career.history.map(shift => shift.minutes), batches);
    assert.equal(state.minutes, 0);
    assert.equal(state.bank.savings, 1250);
  }

  await buy(page, cafe, null, 'Garden Salad Poutine', 1900);
  assert.deepEqual(await stats(page), { cash: before.cash + wages - 1900, minutes: 0 });
  await btn(cafe, 'Close venue').click();
  await cafe.waitFor({ state: 'hidden' });
}

test('Frozen V1 runs each shift at the location cap and gives one combined result', async () => {
  const [source, timing] = await Promise.all([
    readFile(new URL('../../reference/v1/fewsters-hiring.js', import.meta.url), 'utf8'),
    readFile(new URL('../../reference/v1/fewsters-action-time.js', import.meta.url), 'utf8'),
  ]);
  const batchFunction = source.split('function workShifts(')[1].split('function workMarketJob(')[0];
  assert.match(batchFunction, /do\s*\{[\s\S]*locationActionDuration\(\)[\s\S]*earnings\s*\+=result\.paid[\s\S]*while\s*\(!blocked\)/);
  assert.equal(batchFunction.match(/locationActionFeedback\(message/g)?.length, 1);
  assert.match(timing, /const locationActionTicks=16/);
});

test('Local browser opens the apartment computer and works to zero hours before the next Ready', { timeout: 90_000 }, async () => {
  const browser = await openBrowser();
  try {
    const page = await browser.newPage({ viewport: { width: 1366, height: 768 }, reducedMotion: 'reduce',
      ignoreHTTPSErrors: new URL(localEntry).protocol === 'https:' });
    page.setDefaultTimeout(10_000);
    const errors = [];
    page.on('pageerror', error => errors.push(error.message));
    await watchEndCue(page);
    await page.goto(localEntry);
    await btn(page, 'Play on one screen').click();
    await page.getByRole('textbox', { name: 'Player 1', exact: true }).fill(worker);
    await page.getByRole('textbox', { name: 'Player 2', exact: true }).fill(other);
    await btn(page, 'Start game').click();
    await btn(page, 'Ready').click();
    await homeApps(page);
    await workWeek(page, false);
    await see(page, `Pass to ${other}`);
    assert.doesNotMatch(await page.locator('main#board').textContent(), /\$\d|Refurbished Desk Brick|Savings, Loans & Stocks/);
    await btn(page, 'Ready').click();
    assert.deepEqual(await stats(page), { cash: 200_000, minutes: 3600 });
    assert.deepEqual(errors, []);
  } finally {
    await browser.close();
  }
});

test('Phone-sized browser can tap the desk computer in portrait and short landscape', { timeout: 60_000 }, async () => {
  const browser = await openBrowser();
  try {
    const page = await browser.newPage({ viewport: { width: 390, height: 844 }, hasTouch: true, isMobile: true,
      reducedMotion: 'reduce', ignoreHTTPSErrors: new URL(localEntry).protocol === 'https:' });
    page.setDefaultTimeout(10_000);
    await page.goto(localEntry);
    assert.deepEqual(await page.evaluate(() => [innerWidth, innerHeight]), [390, 844]);
    await btn(page, 'Play on one screen').tap();
    await btn(page, 'Start game').tap();
    await btn(page, 'Ready').tap();
    const shop = await visit(page, 'Retail Park', 'Discount Dave’s Appliances');
    await buy(page, shop, 'Computers', 'Refurbished Desk Brick', 18_000);
    const home = await visit(page, 'West End', residentName);
    const desk = btn(home, 'Use Refurbished Desk Brick');
    const menu = home.getByRole('heading', { name: 'Home computer', exact: true });

    async function tapDesk() {
      const target = await desk.evaluate(button => {
        const { x, y, width, height } = button.getBoundingClientRect();
        return document.elementFromPoint(x + width / 2, y + height / 2)?.closest('button') === button;
      });
      assert(target, 'The apartment information or map UI must leave the desk computer tappable');
      await desk.tap();
      await menu.waitFor();
      assert.equal(await desk.getAttribute('aria-expanded'), 'true');
    }

    await tapDesk();
    await btn(home, 'Online Job Search').tap();
    const jobs = dialog(page, 'Job Applications');
    await jobs.waitFor();
    await page.setViewportSize({ width: 844, height: 390 });
    assert.deepEqual(await page.evaluate(() => [innerWidth, innerHeight]), [844, 390]);
    await website(jobs, 'Order Goods').tap();
    const prime = dialog(page, 'Sherwood Prime');
    await website(prime, 'Online Job Search').tap();
    await btn(jobs, 'Close Job Applications').tap();
    await menu.waitFor();
    await btn(home, 'Back to apartment').tap();
    await menu.waitFor({ state: 'hidden' });
    assert.equal(await desk.getAttribute('aria-expanded'), 'false');
    assert(await desk.evaluate(control=>document.activeElement === control));
    await tapDesk();
    await btn(home, 'Back to apartment').tap();
    await btn(home, 'My Belongings').waitFor();
    assert(await home.isVisible());
  } finally {
    await browser.close();
  }
});

test('LAN browser shares work batching and keeps home banking and settlement controller-scoped', {
  timeout: 90_000,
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
    await watchEndCue(owner);
    await host.goto(baseURL);
    await host.getByRole('link', { name: 'Play at the same time', exact: true }).click();
    await host.getByLabel('Player capacity').selectOption('2');
    const created = host.waitForResponse(response => new URL(response.url()).pathname === '/api/rooms');
    await btn(host, 'Create room').click();
    const { snapshot: { code } } = await (await created).json();
    for (const [page, name] of [[owner, worker], [guest, other]]) {
      await page.goto('/network');
      await page.getByLabel('Room code', { exact: true }).fill(code);
      await btn(page, 'Find room').click();
      await page.getByLabel('Player name', { exact: true }).fill(name);
      await btn(page, 'Join room').click();
      await see(page, 'Waiting for host to start');
    }
    await btn(host, 'Start game').click();
    await btn(owner, 'End Week').waitFor();
    await homeApps(owner);
    await workWeek(owner, true);
    await see(owner, /Waiting for other players/i);
    assert.equal((await session(guest)).player.bank.savings, 0);
    assert.deepEqual(await stats(guest), { cash: 200_000, minutes: 3600 });
    assert.doesNotMatch(JSON.stringify(await session(host)), /"(?:bank|hiring|cash|ledger|minutesWorked)"\s*:/);
    assert.deepEqual(errors, []);
    for (const name of [worker, other]) {
      const kick = btn(host, `Kick player ${name}`);
      await kick.click();
      await btn(host, 'Confirm kick').click();
      await kick.waitFor({ state: 'hidden' });
    }
  } finally {
    await browser.close();
  }
});

function actionReply(page, type) {
  return page.waitForResponse(response => new URL(response.url()).pathname === '/api/action'
    && response.request().postDataJSON()?.command?.type === type);
}

async function replayReceipt(page, response) {
  const first = await response.json();
  assert(first.receipt.ok, first.receipt.message);
  const replay = await page.request.post('/api/action', {
    headers: { Origin: new URL(page.url()).origin }, data: response.request().postDataJSON(),
  });
  assert.deepEqual((await replay.json()).receipt, first.receipt);
  return first.receipt;
}

async function openDesk(page) {
  const apartment = await visit(page, 'West End', residentName);
  await btn(apartment, 'Use Refurbished Desk Brick').click();
  await apartment.getByRole('heading', { name: 'Home computer', exact: true }).waitFor();
  return apartment;
}

test('LAN apartment desk files a free job application and ships a Prime order with one commit each', {
  timeout: 105_000,
  skip: !lanOrigin && 'Set FASTLANE_LAN_URL to the deployed LAN origin',
}, async () => {
  const browser = await openBrowser();
  let host;
  const buyerName = 'QA Desk Resident';
  const guestName = 'QA Desk Neighbor';
  const fridge = 'WallyCool Barely Cool Mini Fridge';
  const role = 'Box Folder at Box Factory';
  const job = 'box-factory:folder';
  try {
    const baseURL = new URL(lanOrigin).origin;
    const options = { baseURL, ignoreHTTPSErrors: true, viewport: { width: 1366, height: 768 }, reducedMotion: 'reduce' };
    host = await browser.newPage(options);
    const [owner, guest] = await Promise.all([browser.newPage(options), browser.newPage(options)]);
    await owner.addInitScript(() => {
      const key = 'flf-presentation';
      const preferences = JSON.parse(localStorage.getItem(key) ?? '{}');
      localStorage.setItem(key,JSON.stringify({...preferences,showComprehensiveInfo:true}));
    });
    const errors = [];
    const frames = [];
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
    await host.getByLabel('Town seed', { exact: true }).fill('42');
    const created = host.waitForResponse(response => new URL(response.url()).pathname === '/api/rooms');
    await btn(host, 'Create room').click();
    const { snapshot: { code } } = await (await created).json();
    for (const [page, name] of [[owner, buyerName], [guest, guestName]]) {
      await page.goto('/network');
      await page.getByLabel('Room code', { exact: true }).fill(code);
      await btn(page, 'Find room').click();
      await page.getByLabel('Player name', { exact: true }).fill(name);
      await btn(page, 'Join room').click();
      await see(page, 'Waiting for host to start');
    }
    await btn(host, 'Start game').click();
    await Promise.all([owner, guest].map(page => btn(page, 'End Week').waitFor()));
    const store = await visit(owner, 'Retail Park', 'Discount Dave’s Appliances');
    await buy(owner, store, 'Computers', 'Refurbished Desk Brick', 18_000);
    const apartment = await openDesk(owner);
    const before = (await session(owner)).player;
    assert.equal(before.location, 'slum');
    assert.equal(before.delivery.phone.itemId, 'basic-phone');
    assert(before.hiring.access.computer);
    assert(!before.hiring.access.phone);

    await btn(apartment, 'Online Job Search').click();
    const jobs = dialog(owner, 'Job Applications');
    await jobs.locator('[data-hiring-job="bank:president"]').click();
    await see(jobs, 'Next opening: Week 2');
    await see(jobs, /Application fee \$0\.00.*Time 30m/);
    await jobs.locator('select[name="hiring-venue"]').selectOption({ label: 'Box Factory' });
    await btn(jobs, role).click();
    await see(jobs, 'Hiring: Open');
    assert.equal(await btn(jobs,'Plan at Bovine University').count(),0);
    const planJob = 'box-factory:plant-manager';
    await jobs.locator(`[data-hiring-job="${planJob}"]`).click();
    const deskPlan = actionReply(owner,'careerPlan');
    await btn(jobs,'Plan at Bovine University').click();
    const planned = await deskPlan;
    assert.equal(planned.request().postDataJSON().command.channel,'computer');
    assert.equal((await planned.json()).snapshot.player.career.planTarget.id,planJob);
    await btn(jobs,'Go to Bovine University').click();
    const universityTravel = dialog(owner,'Travel review');
    await universityTravel.getByRole('heading',{name:'Travel to Bovine University',exact:true}).waitFor();
    await btn(universityTravel,'Cancel').click();
    await jobs.waitFor();
    assert.equal(await jobs.locator('select[name="hiring-venue"]').inputValue(),'box-factory');
    assert(await btn(jobs,'Go to Bovine University').isVisible());
    assert.deepEqual(await stats(owner),{cash:before.cash,minutes:before.minutes});
    await btn(jobs, role).click();
    await btn(jobs, 'Apply online').click();
    const reviewApplication = dialog(owner, 'Review online application');
    await see(reviewApplication, 'Application fee $0.00 · Time 30m');
    await btn(reviewApplication, 'Cancel').click();
    assert.deepEqual(await stats(owner), { cash: before.cash, minutes: before.minutes });
    assert.deepEqual((await session(owner)).player.hiring.pending, []);
    await btn(jobs, 'Apply online').click();
    const filed = actionReply(owner, 'fileJobApplication');
    await btn(reviewApplication, 'Confirm online application').click();
    await see(jobs, /Decision due Week [234]/);
    const filing = await filed;
    assert.equal(filing.request().postDataJSON().command.channel, 'computer');
    assert.equal((await replayReceipt(owner, filing)).amount, 0);
    const pendingPlayer = (await session(owner)).player;
    assert.equal(pendingPlayer.cash, before.cash);
    assert.equal(pendingPlayer.minutes, before.minutes - 30);
    assert.equal(pendingPlayer.hiring.pending.length, 1);
    const [pending] = pendingPlayer.hiring.pending;
    assert.equal(pending.job, job);
    assert.equal(pending.channel, 'computer');
    assert.equal(pending.dueWeek, 4);
    assert(await btn(jobs, 'Apply online').isDisabled());
    await btn(jobs, 'Close Job Applications').click();

    await btn(apartment, 'Order Goods').click();
    const prime = dialog(owner, 'Sherwood Prime');
    await see(prime, 'Home computer');
    await prime.locator('[data-delivery-picker="wally-mini-fridge"]').click();
    await btn(prime, 'Place order').click();
    const reviewOrder = dialog(owner, 'Review package order');
    for (const quoted of ['$95.00', '$15.00', '$110.00', 'Week 2']) await see(reviewOrder, quoted);
    assert.equal(await reviewOrder.getByText('Phone markup').count(), 0);
    await btn(reviewOrder, 'Cancel').click();
    assert.deepEqual((await session(owner)).player.delivery.prime.orders, []);
    assert.deepEqual(await stats(owner), { cash: pendingPlayer.cash, minutes: pendingPlayer.minutes });
    await btn(prime, 'Place order').click();
    const ordered = actionReply(owner, 'orderPackage');
    await btn(reviewOrder, 'Confirm package order').click();
    await see(prime, /Ordered WallyCool Barely Cool Mini Fridge for Week 2/);
    const order = await ordered;
    assert.equal(order.request().postDataJSON().command.channel, 'computer');
    assert.equal((await replayReceipt(owner, order)).amount, 11_000);
    const placed = (await session(owner)).player;
    assert.equal(placed.cash, pendingPlayer.cash - 11_000);
    assert.equal(placed.minutes, pendingPlayer.minutes);
    assert.equal(placed.delivery.prime.orders.length, 1);
    assert.equal(placed.delivery.prime.orders[0].channel, 'computer');
    assert.equal(placed.delivery.prime.orders[0].dueWeek, 2);
    assert.equal(placed.delivery.prime.orders[0].total, 11_000);
    assert.equal(placed.delivery.prime.orders[0].paidPrice, 9_500);
    await btn(prime, 'Back to apartment').click();
    await apartment.getByRole('heading', { name: 'Home computer', exact: true }).waitFor();
    await owner.reload();
    await btn(owner, 'End Week').waitFor();
    const resumed = (await session(owner)).player;
    assert.deepEqual(resumed.hiring.pending, placed.hiring.pending);
    assert.deepEqual(resumed.delivery.prime.orders, placed.delivery.prime.orders);
    assert.equal(resumed.cash, placed.cash);
    assert.equal(resumed.minutes, placed.minutes);
    const separate = (await session(guest)).player;
    assert.deepEqual(separate.hiring.pending, []);
    assert.deepEqual(separate.delivery.prime.orders, []);
    assert.deepEqual(await stats(guest), { cash: 200_000, minutes: 3_600 });

    for (let week = 2; week <= pending.dueWeek; week++) {
      for (const page of [owner, guest]) {
        const ended = actionReply(page, 'endWeek');
        await btn(page, 'End Week').click();
        assert((await (await ended).json()).receipt.ok);
      }
      await Promise.all([owner, guest].map(page => see(page.locator('.hud'), 'Week ' + week)));
      if (week === 2) {
        const notices = owner.getByRole('complementary', { name: 'Delivery and phone notices', exact: true });
        await see(notices, 'Delivered ' + fridge + '.');
        const arrived = (await session(owner)).player;
        assert.deepEqual(arrived.delivery.prime.orders, []);
        const installed = arrived.food.appliances.filter(entry=>entry.item.id === 'wally-mini-fridge' && entry.installed);
        assert.equal(installed.length,1);
        assert.equal(installed[0].paidPrice,9_500);
        assert.equal(arrived.food.coldCapacity, 4);
        assert.equal(arrived.ledger.purchases, 0);
        assert.equal(await guest.getByText('Delivered ' + fridge + '.', { exact: true }).count(), 0);
        for (const label of ['Dismiss weekend','Dismiss hours notice','Dismiss delivery notice']) {
          const dismiss = btn(owner,label);
          if (await dismiss.isVisible()) await dismiss.click();
        }
        const home = await visit(owner,'West End',residentName);
        await btn(home,'My Belongings').click();
        const belongings = owner.getByRole('region',{name:'My Belongings',exact:true});
        await btn(belongings,'Appliances').click();
        await btn(belongings,new RegExp('^'+fridge)).click();
        await belongings.getByRole('img',{name:fridge,exact:true}).waitFor();
        await btn(belongings,'Close venue').click();
      }
    }
    const decided = (await session(owner)).player;
    assert.deepEqual(decided.hiring.pending, []);
    assert.equal(decided.hiring.offers.filter(offer => offer.job === job).length, 1);
    assert.equal((await session(guest)).player.hiring.offers.length, 0);
    for (const label of ['Dismiss weekend', 'Dismiss hours notice', 'Dismiss delivery notice', 'Dismiss employment update']) {
      const notice = btn(owner, label);
      if (await notice.isVisible()) await notice.click();
    }
    const reopened = await openDesk(owner);
    await btn(reopened, 'Online Job Search').click();
    await btn(jobs, 'Applications and offers').click();
    await btn(jobs, role).click();
    await btn(jobs, 'Accept offer').click();
    await btn(dialog(owner, 'Review job offer'), 'Confirm job offer').click();
    await see(jobs, /Hired as Box Folder|Accepted.*Box Folder/i);
    assert.equal((await session(owner)).player.career.job, job);
    const hidden = /"(?:cash|hiring|delivery|orders|offers|food|ledger)"\s*:/;
    assert.doesNotMatch(JSON.stringify(await session(host)), hidden);
    assert(frames.length > 10);
    for (const frame of frames) assert.doesNotMatch(frame, hidden);
    assert.deepEqual(errors, []);
  } finally {
    try {
      if (host) {
        for (const name of [buyerName, guestName]) {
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
