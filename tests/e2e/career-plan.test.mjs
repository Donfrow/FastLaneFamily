import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import { test } from 'node:test';
import { localTurnNotice, openBrowser } from './browser.mjs';

const localEntry = process.env.FASTLANE_WEB_URL ?? 'http://127.0.0.1:5173/';
const lanOrigin = process.env.FASTLANE_LAN_URL;
const first = 'QA Plan Cedar';
const second = 'QA Plan Maple';
const target = 'Junior Programmer';
const offer = target + ' at Techno Bros Inc.';
const school = 'Bovine University';
const options = { viewport: { width: 1366, height: 768 }, reducedMotion: 'reduce', ignoreHTTPSErrors: true };
const btn = (scope, name) => scope.getByRole('button', { name, exact: typeof name === 'string' });
const dlg = (page, name) => page.getByRole('dialog', { name, exact: true });
const venue = (page, name) => page.getByRole('region', { name: name + ' venue', exact: true });
const board = page => page.locator('main#board');
const hud = page => page.locator('.hud');

async function see(scope, text) {
  await scope.getByText(text, { exact: typeof text === 'string' }).first().waitFor();
}

async function closeVenue(panel) {
  await btn(panel, 'Close venue').click();
  await panel.waitFor({ state: 'hidden' });
}

async function greet(panel) {
  const bubble = btn(panel, 'Dismiss greeting');
  if (await bubble.isVisible()) await bubble.click();
}

async function visit(page, name, district) {
  for (const label of ['Dismiss weekend', 'Dismiss hours notice']) {
    const notice = btn(page, label);
    if (await notice.isVisible()) await notice.click();
  }
  await page.getByRole('combobox', { name: 'Map view' }).selectOption({ label: district });
  await btn(page, name).click();
  const review = dlg(page, 'Travel review');
  const panel = venue(page, name);
  await panel.or(review).first().waitFor();
  if (await review.isVisible()) await btn(review, 'Confirm trip').click();
  await panel.waitFor();
  await greet(panel);
  return panel;
}

async function stats(page) {
  const actual = await hud(page).innerText();
  assert.match(actual, /Cash\s*\$[\d,.]+/);
  assert.match(actual, /Hours\s*\d/);
  return {
    cash: actual.match(/Cash\s*(\$[\d,.]+)/)[1],
    time: actual.match(/Hours\s*((?:\d+h)?\s*(?:\d+m)?)/)[1].trim(),
  };
}

function actionReply(page, command) {
  return page.waitForResponse(response => new URL(response.url()).pathname === '/api/action'
    && response.request().postDataJSON()?.command?.type === command);
}

async function session(page) {
  const response = await page.request.get('/api/session');
  assert(response.ok());
  return (await response.json()).snapshot;
}

async function choosePlan(page, lan = false) {
  await btn(page,'Phone').click();
  await btn(dlg(page,'Phone'),'Game Settings').click();
  const settings = dlg(page,'Game Settings');
  await settings.getByRole('checkbox',{name:'Show job requirements',exact:true}).check();
  await btn(settings,'Back to Phone').click();
  await btn(dlg(page,'Phone'),'Close Phone').click();
  const office = await visit(page, 'Employment Office', 'South End');
  const details = office.locator('.job-details');
  const initial = await stats(page);
  await btn(office, 'Box Folder at Box Factory').click();
  assert.equal(await btn(details, 'Plan at Bovine University').count(), 0);
  assert.equal(await btn(details, 'Go to Bovine University').count(), 0);
  await office.locator('[data-job="hospital:aide"]').click();
  await btn(details, 'Plan at Bovine University').click();
  await see(office, /Career plan saved for Patient Care Aide/);
  await btn(office, offer).click();
  const hints = office.getByRole('checkbox',{name:'Show job hints'});
  await details.getByRole('heading',{name:'Education',exact:true}).waitFor();
  assert.equal(await hints.isChecked(), false);
  await hints.check();
  await hints.uncheck();
  await details.getByRole('heading',{name:'Education',exact:true}).waitFor();
  assert.deepEqual(await stats(page),initial);
  await hints.check();
  await details.getByRole('heading',{name:'Experience',exact:true}).waitFor();
  const filed = lan && actionReply(page, 'careerPlan');
  await btn(details, 'Replace career plan').click();
  await see(office, /Career plan saved for Junior Programmer/);
  assert.deepEqual(await stats(page), initial);
  if (filed) {
    const response = await filed;
    const { receipt } = await response.json();
    assert(receipt.ok);
    const replay = await page.request.post('/api/action', {
      headers: { Origin: new URL(page.url()).origin }, data: response.request().postDataJSON(),
    });
    assert.deepEqual((await replay.json()).receipt, receipt);
    const privateSeat = (await session(page)).player;
    assert.equal(privateSeat.career.planTarget.id, 'techno:junior');
    assert.equal(privateSeat.career.plan, undefined, 'Course projection becomes available at the university');
  }

  const go = btn(details, 'Go to Bovine University');
  await go.click();
  const travel = dlg(page, 'Travel review');
  await travel.waitFor();
  await btn(travel, 'Cancel').click();
  assert(await office.isVisible());
  assert.deepEqual(await stats(page), initial);
  await go.click();
  await btn(travel, 'Confirm trip').click();
  const university = venue(page, school);
  await university.waitFor();
  await greet(university);
  return university;
}

async function assertPlan(university, cash, time, level) {
  await btn(university, 'Career Plan').waitFor();
  assert.equal(await btn(university, 'Career Plan').getAttribute('aria-pressed'), 'true');
  const plan = university.getByRole('region', { name: 'Career plan for ' + target, exact: true });
  await see(plan, offer);
  await see(plan, 'Remaining tuition ' + cash);
  await see(plan, 'Estimated study time ' + time);
  await see(plan, 'Required courses and prerequisites');
  assert.equal(await plan.locator('[data-course="book-web"]').count(), 1);
  const programming = plan.locator('[data-course-row="course-programming"]');
  await see(programming, level + '/3');
  await see(programming,'Required for this job');
  await see(plan,'Suggested course');
  const ids = await plan.locator('[data-course-row]').evaluateAll(rows => rows.map(row => row.dataset.courseRow));
  assert.equal(ids.length, new Set(ids).size);
  return plan;
}

async function study(university) {
  const plan = await assertPlan(university, '$240.00', '112h', 0);
  await btn(plan, 'Study Programming Fundamentals').click();
  await assertPlan(university, '$180.00', '104h', 1);
}

async function clear(university) {
  await btn(university, 'Clear career plan').click();
  await btn(university, 'Career Plan').waitFor({ state: 'hidden' });
  assert.equal(await btn(university, 'Technology').getAttribute('aria-pressed'), 'true');
  await see(university.locator('[data-course-row="course-programming"]'), '1/3');
}

async function pass(page, player) {
  await btn(page, 'End Week').click();
  await localTurnNotice(page, player).waitFor();
  assert.doesNotMatch(await board(page).textContent(), /Career plan for|Remaining tuition|Estimated study time|Junior Programmer/);
  await btn(page, 'Ready').click();
}

test('Frozen V1 lists save, replace, university travel and clear actions', async () => {
  const [hiring, commerce] = await Promise.all(['fewsters-hiring.js', 'fewsters-commerce.js'].map(name =>
    readFile(new URL('../../reference/v1/' + name, import.meta.url), 'utf8')));
  for (const label of ['Plan at Bovine University', 'Replace career plan', 'Go to Bovine University']) assert(hiring.includes(label));
  assert.match(hiring, /state\.universityJobId=job\.id/);
  assert.match(hiring, /goTo\('uni'\)/);
  assert.match(commerce, /Clear career plan/);
});

test('Local career plan survives a full handoff and clears without erasing education', { timeout: 75_000 }, async () => {
  const browser = await openBrowser({ showActionTimes: true });
  try {
    const page = await browser.newPage(options);
    page.setDefaultTimeout(10_000);
    await page.goto(localEntry);
    await btn(page, 'Play on one screen').click();
    await page.getByLabel('Player 1', { exact: true }).fill(first);
    await page.getByLabel('Player 2', { exact: true }).fill(second);
    await btn(page, 'Start game').click();
    await btn(page, 'Ready').click();
    const university = await choosePlan(page);
    await study(university);
    await pass(page, second);
    const peer = await visit(page, school, 'Campus & Civic');
    assert.equal(await btn(peer, 'Career Plan').count(), 0);
    await see(peer.locator('[data-course-row="course-programming"]'), '0/3');
    await closeVenue(peer);
    await pass(page, first);
    await see(hud(page), 'Week 2');
    await btn(page,'Phone').click();
    await btn(page,'Previous Week Recap').click();
    const recap = dlg(page,'Previous Week Recap');
    await see(recap,'Programming Fundamentals 1/3');
    await see(recap,'$60.00');
    await btn(recap,'Back to Phone').click();
    await btn(dlg(page,'Phone'),'Close Phone').click();
    const reopened = await visit(page, school, 'Campus & Civic');
    await assertPlan(reopened, '$180.00', '104h', 1);
    await clear(reopened);
  } finally {
    await browser.close();
  }
});

test('Deployed career plan survives controller reload and stays private across peers and the public host', {
  timeout: 85_000,
  skip: !lanOrigin && 'Set FASTLANE_LAN_URL to the deployed LAN origin',
}, async () => {
  const browser = await openBrowser({ showActionTimes: true });
  let host;
  try {
    const baseURL = new URL(lanOrigin).origin;
    const browserOptions = { ...options, baseURL };
    host = await browser.newPage(browserOptions);
    const [owner, peer] = await Promise.all([browser.newPage(browserOptions), browser.newPage(browserOptions)]);
    const frames = [];
    for (const page of [host, owner, peer]) page.setDefaultTimeout(10_000);
    host.on('websocket', socket => {
      if (new URL(socket.url()).pathname === '/live') socket.on('framereceived', ({ payload }) => frames.push(payload.toString()));
    });
    await host.goto(baseURL);
    await host.getByRole('link', { name: 'Play at the same time', exact: true }).click();
    await host.getByLabel('Player capacity').selectOption('2');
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
    const university = await choosePlan(owner, true);
    await study(university);
    const before = (await session(owner)).player;
    assert.equal(before.career.plan.tuition, 18_000);
    assert.equal(before.career.plan.minutes, 6_240);
    const neighbor = await visit(peer, school, 'Campus & Civic');
    assert.equal(await btn(neighbor, 'Career Plan').count(), 0);
    assert.equal((await session(peer)).player.career.planTarget, undefined);
    assert.doesNotMatch(await board(peer).textContent(), /Career plan for|Junior Programmer|Remaining tuition/);
    await owner.reload();
    await btn(owner, 'End Week').waitFor();
    const restored = (await session(owner)).player;
    assert.deepEqual(restored.career.plan, before.career.plan);
    const reopened = await visit(owner, school, 'Campus & Civic');
    await assertPlan(reopened, '$180.00', '104h', 1);
    await clear(reopened);
    const cleared = (await session(owner)).player;
    assert.equal(cleared.career.planTarget, undefined);
    assert.equal(cleared.education.score, 1);
    assert.equal(cleared.cash, before.cash);
    assert.equal(cleared.minutes, before.minutes);
    const fields = /"(?:planTarget|careerPlanJob|plan|cash|minutes|education)"\s*:/;
    assert.doesNotMatch(JSON.stringify(await session(host)), fields);
    assert(frames.length > 8);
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
