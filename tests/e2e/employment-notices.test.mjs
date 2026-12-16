import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import { test } from 'node:test';
import { localTurnNotice, openBrowser } from './browser.mjs';

const localEntry = process.env.FASTLANE_WEB_URL ?? 'http://127.0.0.1:5173/';
const lanOrigin = process.env.FASTLANE_LAN_URL;
const applicant = 'QA Notice Cedar';
const colleague = 'QA Notice Maple';
const libraryName = 'Magic Bullet Book Repository';
const clubName = 'Bare Necessities Strip Club';
const boxJob = 'Box Folder at Box Factory';
const btn = (scope, name) => scope.getByRole('button', { name, exact: typeof name === 'string' });
const dialog = (page, name) => page.getByRole('dialog', { name, exact: true });
const notice = (page, name) => page.getByRole('complementary', { name, exact: true });
const employment = page => notice(page, 'Employment');
const chauffeur = page => notice(page, 'Chauffeur Unavailable');
const personal = page => notice(page, 'Personal updates');

async function see(scope, text) {
  await scope.getByText(text, { exact: typeof text === 'string' }).first().waitFor();
}

async function visit(page, district, name) {
  const close = btn(page, 'Close venue');
  if (await close.isVisible()) {
    await close.click();
    await close.waitFor({ state: 'hidden' });
  }
  await page.getByRole('combobox', { name: 'Map view', exact: true }).selectOption({ label: district });
  await btn(page, name).click();
  const confirmation = btn(page, 'Confirm trip');
  const venue = page.getByRole('region', { name: `${name} venue`, exact: true });
  try {
    await confirmation.or(venue).first().waitFor();
    if (await confirmation.isVisible()) {
      await page.getByRole('radio', { name: 'Walk', exact: true }).check();
      await confirmation.click();
    }
    await venue.waitFor();
  } catch (error) {
    throw Error(`Entry to ${name} did not open. Browser displayed ${(await page.locator('main#board').innerText()).slice(0, 1000)}`, { cause: error });
  }
  const greeting = btn(venue, 'Dismiss greeting');
  if (await greeting.isVisible()) await greeting.click();
  return venue;
}

async function matchesFrozenArt(page, card, file) {
  const image = card.locator('img');
  await image.waitFor();
  await image.evaluate(element => element.decode());
  const source = await image.getAttribute('src');
  assert(source);
  const reply = await page.request.get(new URL(source, page.url()).href);
  assert(reply.ok(), source);
  assert.deepEqual(await reply.body(), await readFile(new URL(`../../reference/v1/location-art/${file}`, import.meta.url)));
}

async function applyAtOffice(page) {
  const office = await visit(page, 'South End', 'Employment Office');
  await btn(office, boxJob).click();
  const application = btn(office, 'Apply for ' + boxJob);
  assert.match(await application.getAttribute('aria-description'), /Application time 2h/);
  await application.click();
  await see(office, /Hired as Box Folder/);
  await btn(office, 'Close venue').click();
}

async function libraryApplication(page) {
  const library = await visit(page, 'Campus & Civic', libraryName);
  await btn(library, 'Job Applications').click();
  const jobs = dialog(page, 'Job Applications');
  await jobs.locator('select[name="hiring-venue"]').selectOption({ label: clubName });
  await btn(jobs, `Dancer at ${clubName}`).click();
  await btn(jobs, 'Apply online').click();
  const application = dialog(page, 'Review online application');
  await see(application, 'Application fee $5.00 · Time 30m');
  await btn(application, 'Confirm online application').click();
  await see(jobs, /Decision due Week 4/);
  await btn(jobs, 'Close Job Applications').click();
  await btn(library, 'Close venue').click();
}

async function keepStarterJob(page) {
  const cafe = await visit(page, 'Main Street', 'Poutine Palace');
  await btn(cafe, /^Garden Salad Poutine/).click();
  await btn(cafe, /^Buy Garden Salad Poutine/).click();
  await see(cafe, /Bought Garden Salad Poutine/);
  await btn(cafe, 'Work shift').click();
  await see(cafe, /Worked 8h and earned \$90\.00/);
  await btn(cafe, 'Close venue').click();
}

async function pass(page, name) {
  await btn(page, 'End Week').click();
  await localTurnNotice(page, name).waitFor();
  assert.equal(await employment(page).count(), 0);
  assert.equal(await chauffeur(page).count(), 0);
  assert.doesNotMatch(await page.locator('main#board').textContent(), /Online job offer|Offer expired|Attendance warning|Chauffeur Unavailable/);
  await btn(page, 'Ready').click();
}

test('Frozen V1 routes workplace and chauffeur outcomes into private notices', async () => {
  const [entry, hiring, fallback, importedFallback] = await Promise.all([
    readFile(new URL('../../reference/v1/fewsters-turn-start.js', import.meta.url), 'utf8'),
    readFile(new URL('../../reference/v1/fewsters-hiring.js', import.meta.url), 'utf8'),
    readFile(new URL('../../reference/v1/location-art/employment-office-background.png', import.meta.url)),
    readFile(new URL('../../assets/graphics/venues/employment-office-background.png', import.meta.url)),
  ]);
  assert.match(entry, /\['employment','Employment',\[\.\.\.takeTurnStartNotices\('pendingEmploymentNotices'\)/);
  assert.match(entry, /workplaceNoticeImage\(workplace\).*scene/);
  assert.match(entry, /chauffeur:'chauffeur-unavailable\.png'/);
  assert.match(entry, /Travel will use the fastest available method for each trip/);
  assert.match(hiring, /attendanceRules=\{weeks:4,minimumTicks:16\}/);
  assert.match(hiring, /Attendance warning from \$\{employer\}/);
  assert.match(hiring, /scene:'employment-office-background\.png'/);
  assert.deepEqual(importedFallback, fallback);
});

test('Local Employment displays a private library offer, expiration, and office hire attendance warning', { timeout: 90_000 }, async () => {
  const browser = await openBrowser({ showActionTimes: true });
  try {
    const page = await browser.newPage({ viewport: { width: 1366, height: 768 }, reducedMotion: 'reduce',
      ignoreHTTPSErrors: new URL(localEntry).protocol === 'https:' });
    page.setDefaultTimeout(10_000);
    const errors = [];
    page.on('pageerror', error => errors.push(error.message));
    await page.goto(localEntry);
    await btn(page, 'Play on one screen').click();
    await page.getByRole('textbox', { name: 'Player 1', exact: true }).fill(applicant);
    await page.getByRole('textbox', { name: 'Player 2', exact: true }).fill(colleague);
    await btn(page, 'Start game').click();
    await btn(page, 'Ready').click();
    await libraryApplication(page);
    await keepStarterJob(page);
    await pass(page, colleague);
    await applyAtOffice(page);
    await pass(page, applicant);

    for (const week of [2, 3]) {
      await see(page.locator('.hud'), `Week ${week}`);
      assert.equal(await employment(page).count(), 0);
      await pass(page, colleague);
      assert.equal(await employment(page).count(), 0);
      await pass(page, applicant);
    }
    await see(page.locator('.hud'), 'Week 4');
    const offer = employment(page);
    await see(offer, /Online job offer available for Dancer/);
    await matchesFrozenArt(page, offer, 'bare-necessities-background.png');
    assert.equal(await personal(page).getByText(/Online job offer available for Dancer/).count(), 0);
    await btn(offer, 'Dismiss employment update').click();
    await offer.waitFor({ state: 'hidden' });
    await notice(page, 'What You Did This Weekend').waitFor();
    await notice(page, 'Rent Is Due').waitFor();
    await pass(page, colleague);
    assert.equal(await employment(page).getByText(/Online job offer available for Dancer/).count(), 0);
    await pass(page, applicant);

    await see(page.locator('.hud'), 'Week 5');
    await see(employment(page), /Offer expired for Dancer/);
    await matchesFrozenArt(page, employment(page), 'bare-necessities-background.png');
    assert.equal(await personal(page).getByText(/Offer expired for Dancer/).count(), 0);
    await pass(page, colleague);
    const warning = employment(page);
    await see(warning, /Attendance warning/);
    await see(warning, /Work at least eight hours as Box Folder over the next four weeks/);
    await see(warning, 'Attendance 0h/8h');
    await see(warning, 'Review Week 8');
    await matchesFrozenArt(page, warning, 'box-factory-background.png');
    assert.equal(await personal(page).getByText(/Attendance warning/).count(), 0);
    assert.equal(await warning.getByText(/Dancer/).count(), 0);
    await btn(page, 'Phone').click();
    await warning.waitFor({ state: 'hidden' });
    await btn(dialog(page, 'Phone'), 'Close Phone').click();
    await warning.waitFor();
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

async function hireForOneWeek(page) {
  await btn(page, 'Phone').click();
  await btn(dialog(page, 'Phone'), 'Travel').click();
  const travel = dialog(page, 'Travel');
  const modes = travel.getByRole('combobox',{name:'Travel mode',exact:true});
  assert.match(await modes.locator('option[value="chauffeur"]').textContent(),/\$1500\.00 per week/);
  await modes.selectOption('chauffeur');
  await see(travel, 'Chauffeur hired this week');
  await btn(travel, 'Back to Phone').click();
  await btn(dialog(page, 'Phone'), 'Close Phone').click();
}

async function activeWeek(page, week) {
  await see(page.locator('.hud'), `Week ${week}`);
  await btn(page, 'End Week').waitFor();
}

test('LAN chauffeur and attendance notices survive reload and stay out of public and other-seat views', {
  timeout: 110_000,
  skip: !lanOrigin && 'Set FASTLANE_LAN_URL to the deployed LAN origin',
}, async () => {
  const browser = await openBrowser({ showActionTimes: true });
  let host;
  try {
    const baseURL = new URL(lanOrigin).origin;
    const options = { baseURL, ignoreHTTPSErrors: true, viewport: { width: 1366, height: 768 }, reducedMotion: 'reduce' };
    host = await browser.newPage(options);
    const [owner, guest] = await Promise.all([0, 1].map(() => browser.newPage(options)));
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
    for (const [page, name] of [[owner, applicant], [guest, colleague]]) {
      await page.goto('/network');
      await page.getByLabel('Room code', { exact: true }).fill(code);
      await btn(page, 'Find room').click();
      await page.getByLabel('Player name', { exact: true }).fill(name);
      await btn(page, 'Join room').click();
      await see(page, 'Waiting for host to start');
    }
    await btn(host, 'Start game').click();
    await Promise.all([owner, guest].map(page => activeWeek(page, 1)));
    await applyAtOffice(owner);
    assert.equal((await session(owner)).player.career.job, 'box-factory:folder');
    await hireForOneWeek(guest);
    const hired = (await session(guest)).player;
    assert.equal(hired.cash, 50_000);
    assert.equal(hired.ledger.fares, 150_000);
    assert.equal(await chauffeur(guest).count(), 0);
    await Promise.all([owner, guest].map(page => btn(page, 'End Week').click()));
    await Promise.all([owner, guest].map(page => activeWeek(page, 2)));

    const failed = chauffeur(guest);
    await see(failed, /not have enough money|renewal failed/i);
    await see(failed, /fastest affordable/i);
    await matchesFrozenArt(guest, failed, 'chauffeur-unavailable.png');
    assert.equal(await chauffeur(owner).count(), 0);
    assert.equal(await personal(guest).getByText(/chauffeur renewal failed/i).count(), 0);
    const beforeReload = (await session(guest)).player;
    assert(beforeReload.chauffeurUnavailable);
    assert.equal(beforeReload.cash, 45_202);
    assert.equal(beforeReload.ledger.fares, 0);
    assert.equal(beforeReload.transport.chauffeur.active, false);
    await btn(failed, 'Dismiss chauffeur notice').click();
    await failed.waitFor({ state: 'hidden' });
    await notice(guest, 'Hours Lost').waitFor();
    await notice(guest, 'What You Did This Weekend').waitFor();
    await guest.reload();
    await failed.waitFor();
    const resumed = (await session(guest)).player;
    assert.equal(resumed.cash, beforeReload.cash);
    assert.equal(resumed.ledger.fares, beforeReload.ledger.fares);
    assert.deepEqual(resumed.chauffeurUnavailable, beforeReload.chauffeurUnavailable);
    await btn(failed, 'Dismiss chauffeur notice').click();
    await guest.getByRole('combobox', { name: 'Map view', exact: true }).selectOption({ label: 'Main Street' });
    await btn(guest, 'Poutine Palace').click();
    const travel = dialog(guest, 'Travel review');
    await see(travel, /Chauffeur unavailable\. This trip uses Rideshare/);
    await see(travel, '$22.00');
    await btn(travel, 'Cancel').click();
    assert.equal((await session(guest)).player.cash, resumed.cash);

    for (const week of [2, 3, 4]) {
      await Promise.all([owner, guest].map(page => activeWeek(page, week)));
      assert.equal(await employment(owner).getByText(/Attendance warning/).count(), 0);
      await Promise.all([owner, guest].map(page => btn(page, 'End Week').click()));
    }

    const warning = employment(owner);
    await Promise.all([owner, guest].map(page => activeWeek(page, 5)));
    await see(warning, /Work at least eight hours as Box Folder over the next four weeks/);
    await matchesFrozenArt(owner, warning, 'box-factory-background.png');
    assert.equal(await employment(guest).getByText(/Box Folder/).count(), 0);
    assert.equal(await personal(owner).getByText(/Attendance warning/).count(), 0);
    const held = (await session(owner)).player;
    const attendance = held.employmentNotices.filter(update => update.kind === 'attendance-warning');
    assert.equal(attendance.length, 1);
    assert.equal(attendance[0].job, 'box-factory:folder');
    assert.equal(attendance[0].venue, 'box-factory');
    assert.equal(attendance[0].worked, 0);
    assert.equal(attendance[0].required, 480);
    assert.equal(attendance[0].reviewWeek, 8);
    await owner.reload();
    await see(warning, /Work at least eight hours as Box Folder over the next four weeks/);
    const loaded = (await session(owner)).player;
    assert.equal(loaded.cash, held.cash);
    assert.deepEqual(loaded.employmentNotices, held.employmentNotices);
    assert.equal(await employment(host).count(), 0);
    assert.equal(await chauffeur(host).count(), 0);
    const privateFields = /"(?:employmentNotices|chauffeurUnavailable|hiring|attendance|worked|required|reviewWeek)"\s*:/;
    assert.doesNotMatch(JSON.stringify(await session(host)), privateFields);
    assert(frames.length > 15);
    for (const frame of frames) assert.doesNotMatch(frame, privateFields);
    assert.deepEqual(errors, []);

  } finally {
    try {
      if (host) {
        for (const name of [applicant, colleague]) {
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
