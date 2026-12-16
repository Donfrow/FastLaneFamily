import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import { test } from 'node:test';
import { localTurnNotice, openBrowser } from './browser.mjs';

const localEntry = process.env.FASTLANE_WEB_URL ?? 'http://127.0.0.1:5173/';
const lanOrigin = process.env.FASTLANE_LAN_URL;
const ownerName = 'QA Alert Owner';
const neighborName = 'QA Alert Neighbor';
const library = 'Magic Bullet Book Repository';
const home = 'Slum Lord Apartments';
const btn = (scope, name) => scope.getByRole('button', { name, exact: typeof name === 'string' });
const dialog = (page, name) => page.getByRole('dialog', { name, exact: true });
const roundHappiness = value => Number(Math.min(100, value).toFixed(4));

async function see(scope, text) {
  await scope.getByText(text, { exact: typeof text === 'string' }).first().waitFor();
}

async function stats(page) {
  const hud = await page.locator('.hud').innerText();
  const balance = hud.match(/Cash\s*\$([\d,.]+)/);
  const time = hud.match(/Hours\s*([^\r\n]*?)\s*Meals/);
  assert(balance && time, hud);
  return { cash: Math.round(Number(balance[1].replaceAll(',', '')) * 100),
    minutes: Number(time[1].match(/(\d+)h/)?.[1] ?? 0) * 60 + Number(time[1].match(/(\d+)m/)?.[1] ?? 0) };
}

async function visit(page, district, name) {
  for (const label of ['Dismiss personal updates', 'Close venue']) {
    const close = btn(page, label);
    if (await close.isVisible()) {
      await close.click();
      await close.waitFor({ state: 'hidden' });
    }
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
    throw Error(`Entry to ${name} did not open. Browser displayed ${(await page.locator('main#board').innerText()).slice(0, 1000)}`, { cause: error });
  }
  const greeting = btn(venue, 'Dismiss greeting');
  if (await greeting.isVisible()) await greeting.click();
  return venue;
}

async function phone(page) {
  await btn(page, 'Phone').click();
  const panel = dialog(page, 'Phone');
  await panel.waitFor();
  return panel;
}

function alerts(panel) {
  return panel.getByRole('checkbox', { name: 'Better job alerts', exact: true });
}

function suggestions(panel) {
  return panel.getByRole('list', { name: 'Better job suggestions', exact: true });
}

async function suggestedRows(panel) {
  await suggestions(panel).waitFor();
  const rows = await suggestions(panel).getByRole('listitem').allTextContents();
  assert(rows.length > 0 && rows.length <= 3);
  const wages = rows.map(row => {
    const amount = row.match(/\$([\d.]+)/)?.[1];
    assert(amount && Number(amount) > 11.25, row);
    return Number(amount);
  });
  assert.deepEqual(wages, [...wages].sort((left, right) => right - left));
  return rows;
}

async function buyPhone(page, shop, name, price) {
  const store = await visit(page, 'Retail Park', shop);
  await btn(store, 'Phones').click();
  await btn(store.locator('.catalog'), new RegExp('^' + name + '\\b(?! Lite)')).click();
  const buy = btn(store, `Buy ${name} for ${price}`);
  assert.equal(await buy.innerText(),price);
  await buy.click();
  await see(store, new RegExp('Bought ' + name));
  await btn(store, 'Close venue').click();
}

async function applyPicker(page, fee) {
  const jobs = dialog(page, 'Job Applications');
  await jobs.waitFor();
  await jobs.locator('[data-hiring-job="warehouse:picker"]').click();
  await btn(jobs, 'Apply online').click();
  const review = dialog(page, 'Review online application');
  await see(review, `Application fee ${fee} · Time 30m`);
  await btn(review, 'Confirm online application').click();
  await see(jobs, /Decision due Week/);
  await btn(jobs, 'Close Job Applications').click();
}

async function happiness(page) {
  return page.getByRole('meter',{name:'Happiness',exact:true}).evaluate(meter=>meter.value);
}

async function normalRelax(page, venue) {
  const before = await stats(page);
  assert(before.minutes > 480);
  await btn(venue, 'Relax').click();
  await see(venue.locator('.result,.purchase'), /relaxed/i);
  const after = await stats(page);
  assert.equal(after.minutes, before.minutes - 480);
  return { before, after };
}

async function closeHandoff(page, venue, name) {
  const close = btn(venue, 'Close venue');
  const previousButton = await close.elementHandle();
  await close.click();
  await previousButton.evaluate(button => button.click());
  await previousButton.dispose();
  await localTurnNotice(page, name).waitFor();
  assert.doesNotMatch(await page.locator('main#board').textContent(), /\$\d|Better job suggestions|Dancer|Relaxed/);
  await btn(page, 'Ready').click();
}

test('Frozen V1 alerts filter and cap results and relaxation scales normal and full time', async () => {
  const [hiring, commerce, town, timing] = await Promise.all([
    readFile(new URL('../../reference/v1/fewsters-hiring.js', import.meta.url), 'utf8'),
    readFile(new URL('../../reference/v1/fewsters-commerce.js', import.meta.url), 'utf8'),
    readFile(new URL('../../reference/v1/fewsters-town.js', import.meta.url), 'utf8'),
    readFile(new URL('../../reference/v1/fewsters-action-time.js', import.meta.url), 'utf8'),
  ]);
  const alerts = hiring.split('function betterOpenJobs()')[1].split('function canWork(')[0];
  assert.match(alerts, /hourlyCents>wage[\s\S]*jobOpeningAvailable[\s\S]*!activeApplications\.has[\s\S]*!jobQualificationBlock[\s\S]*\.slice\(0,3\)/);
  assert.match(commerce, /full\?state\.ticks:locationActionDuration\(\)/);
  assert.match(commerce, /parkRelaxation\.happiness\*ticks\/locationActionTicks/);
  assert.match(timing, /locationActionTicks=16/);
  assert.match(town, /parkRelaxation\s*=\s*\{\s*happiness:\s*2,[\s\S]*'west-park':\s*\{muggingChance:\s*0\.25,\s*cashLoss:\s*20\}/);
  assert.match(town, /'river-park':\s*\{muggingChance:\s*0,\s*cashLoss:\s*0\}/);
});

test('Local Flip alerts exclude a pending job and powered home relaxation settles only on close', { timeout: 85_000 }, async () => {
  const browser = await openBrowser();
  try {
    const page = await browser.newPage({ viewport: { width: 1366, height: 768 }, reducedMotion: 'reduce',
      ignoreHTTPSErrors: new URL(localEntry).protocol === 'https:' });
    page.setDefaultTimeout(10_000);
    const errors = [];
    page.on('pageerror', error => errors.push(error.message));
    await page.goto(localEntry);
    await btn(page, 'Play on one screen').click();
    await page.getByRole('textbox', { name: 'Player 1', exact: true }).fill(ownerName);
    await page.getByRole('textbox', { name: 'Player 2', exact: true }).fill(neighborName);
    await btn(page, 'Start game').click();
    await btn(page, 'Ready').click();

    let panel = await phone(page);
    assert.equal(await alerts(panel).count(), 0);
    await btn(panel, 'Close Phone').click();
    await buyPhone(page, 'Wallymart', 'Fewster Flip', '$150.00');
    panel = await phone(page);
    assert.equal(await alerts(panel).isChecked(), false);
    assert.equal(await suggestions(panel).count(), 0);
    await alerts(panel).check();
    const first = await suggestedRows(panel);
    assert.equal(first.length, 3);
    assert.match(first[0], /Picker.*\$15\.00/);
    assert.match(first[1], /Dancer.*\$14\.00/);
    assert.match(first[2], /Butcher.*\$13\.50/);
    await alerts(panel).uncheck();
    assert.equal(await suggestions(panel).count(), 0);
    await alerts(panel).check();
    assert.deepEqual(await suggestedRows(panel), first);
    await btn(panel, 'Close Phone').click();

    const publicLibrary = await visit(page, 'Campus & Civic', library);
    await btn(publicLibrary, 'Job Applications').click();
    await applyPicker(page, '$5.00');
    panel = await phone(page);
    assert(await alerts(panel).isChecked());
    const afterApplication = await suggestedRows(panel);
    assert.equal(afterApplication.length, 3);
    assert(afterApplication.every(row => !row.includes('Picker')));
    assert.match(afterApplication[2], /Cracker Salter.*\$12\.25/);
    await btn(panel, 'Close Phone').click();

    const riverside = await visit(page, 'Campus & Civic', 'Riverside Park');
    const beforePark = await happiness(page);
    const parked = await normalRelax(page, riverside);
    assert.equal(parked.before.cash, parked.after.cash);
    assert.equal(await happiness(page), roundHappiness(beforePark + 2));

    const apartment = await visit(page, 'West End', home);
    const beforeHome = await happiness(page);
    const atHome = await normalRelax(page, apartment);
    assert.equal(atHome.before.cash, atHome.after.cash);
    const middle = await happiness(page);
    assert.equal(middle, roundHappiness(beforeHome + 2));
    await btn(apartment, 'Relax for the rest of the week').click();
    await see(apartment.locator('.result'), /relaxed/i);
    assert.deepEqual(await stats(page), { cash: atHome.after.cash, minutes: 0 });
    assert.equal(await happiness(page), roundHappiness(middle + atHome.after.minutes * 2 / 480));
    assert(await btn(apartment, 'Relax').isDisabled());
    assert(await btn(apartment, 'Relax for the rest of the week').isDisabled());
    await btn(apartment, 'My Belongings').click();
    const belongings = page.getByRole('region', { name: 'My Belongings', exact: true });
    await btn(belongings, 'Back to apartment').click();
    await closeHandoff(page, apartment, neighborName);
    panel = await phone(page);
    assert.equal(await alerts(panel).count(), 0);
    await btn(panel, 'Close Phone').click();
    await btn(page, 'End Week').click();
    await localTurnNotice(page, ownerName).waitFor();
    await btn(page, 'Ready').click();
    panel = await phone(page);
    assert(await alerts(panel).isChecked());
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

function actionResponse(page, type) {
  return page.waitForResponse(response => new URL(response.url()).pathname === '/api/action' &&
    response.request().postDataJSON()?.command?.type === type);
}

async function replay(page, response) {
  const duplicate = await page.request.post('/api/action', {
    headers: { Origin: new URL(lanOrigin).origin }, data: response.request().postDataJSON(),
  });
  assert.equal(duplicate.status(), 200);
  assert.deepEqual((await duplicate.json()).receipt, (await response.json()).receipt);
}

test('LAN Smart alerts survive reload and park relaxation settles once after seeded mugging', {
  timeout: 90_000,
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
    for (const [page, name] of [[owner, ownerName], [guest, neighborName]]) {
      await page.goto('/network');
      await page.getByLabel('Room code', { exact: true }).fill(code);
      await btn(page, 'Find room').click();
      await page.getByLabel('Player name', { exact: true }).fill(name);
      await btn(page, 'Join room').click();
      await see(page, 'Waiting for host to start');
    }
    await btn(host, 'Start game').click();
    await btn(owner, 'End Week').waitFor();
    const guestPhone = await phone(guest);
    assert.equal(await alerts(guestPhone).count(), 0);
    await btn(guestPhone, 'Close Phone').click();
    await buyPhone(owner, 'Best Buyish', 'Fewster Smart', '$320.00');
    let panel = await phone(owner);
    const save = actionResponse(owner, 'setBetterJobAlerts');
    await alerts(panel).check();
    assert.equal((await (await save).json()).receipt.ok, true);
    assert.equal((await suggestedRows(panel)).length, 3);
    let account = (await session(owner)).player;
    assert.equal(account.hiring.betterJobAlerts.enabled, true);
    assert.deepEqual(account.hiring.betterJobAlerts.jobs.map(job => job.id), ['warehouse:picker', 'bare:dancer', 'south-market:butcher']);

    await btn(panel, 'Job Applications').click();
    await applyPicker(owner, '$0.00');
    if (!await panel.isVisible()) panel = await phone(owner);
    assert((await suggestedRows(panel)).every(row => !row.includes('Picker')));
    await owner.reload();
    await btn(owner, 'End Week').waitFor();
    panel = await phone(owner);
    assert(await alerts(panel).isChecked());
    assert((await suggestedRows(panel)).every(row => !row.includes('Picker')));
    account = (await session(owner)).player;
    assert.deepEqual(account.hiring.pending.map(job => job.job), ['warehouse:picker']);
    assert.deepEqual(account.hiring.betterJobAlerts.jobs.map(job => job.id), ['bare:dancer', 'south-market:butcher', 'cracker-factory:salter']);
    const neighbor = (await session(guest)).player;
    assert.equal(neighbor.hiring.betterJobAlerts, undefined);
    assert.deepEqual(neighbor.hiring.pending, []);
    await btn(panel, 'Close Phone').click();

    const park = await visit(owner, 'West End', 'West End Park');
    panel = await phone(owner);
    assert(await alerts(panel).isDisabled());
    assert.equal(await suggestions(panel).count(), 0);
    await btn(panel, 'Close Phone').click();
    const before = (await session(owner)).player;
    const firstRelax = actionResponse(owner, 'relax');
    await btn(park, 'Relax').click();
    const normal = await (await firstRelax).json();
    assert.equal(normal.snapshot.player.minutes, before.minutes - 480);
    assert.equal(normal.snapshot.player.happiness, roundHappiness(before.happiness + 2));
    assert.equal(normal.snapshot.player.cash, before.cash - 2000);
    const fullRelax = actionResponse(owner, 'relaxForWeek');
    await btn(park, 'Relax for the rest of the week').click();
    const fullReply = await fullRelax;
    const full = await fullReply.json();
    assert(full.receipt.ok && full.receipt.exhausted);
    assert.equal(full.snapshot.player.minutes, 0);
    assert.equal(full.snapshot.player.happiness, roundHappiness(normal.snapshot.player.happiness + normal.snapshot.player.minutes * 2 / 480));
    assert.equal(full.snapshot.player.cash, before.cash - 4000);
    assert.equal(full.snapshot.player.ledger.muggingLosses, 4000);
    await replay(owner, fullReply);
    assert.equal((await session(owner)).player.cash, full.snapshot.player.cash);
    assert(await park.isVisible());
    assert(await btn(park, 'Relax').isDisabled());
    assert.equal((await session(owner)).game.seats.find(seat => seat.id === 1).phase, 'playing');
    const settling = actionResponse(owner, 'closeVenue');
    await btn(park, 'Close venue').click();
    const settled = await settling;
    assert((await settled.json()).receipt.settled);
    await see(owner, /Waiting for other players/i);
    await replay(owner, settled);
    assert.equal((await session(guest)).game.week, 1);
    assert.deepEqual(await stats(guest), { cash: 200_000, minutes: 3600 });
    const publicKeys = /"(?:betterJobAlerts|hiring|happiness|muggingLosses|cash|minutes)"\s*:/;
    assert.doesNotMatch(JSON.stringify(await session(host)), publicKeys);
    assert(frames.length > 10);
    for (const frame of frames) assert.doesNotMatch(frame, publicKeys);
    assert.deepEqual(errors, []);

    for (const name of [ownerName, neighborName]) {
      const kick = btn(host, `Kick player ${name}`);
      await kick.click();
      await btn(host, 'Confirm kick').click();
      await kick.waitFor({ state: 'hidden' });
    }
  } finally {
    await browser.close();
  }
});
