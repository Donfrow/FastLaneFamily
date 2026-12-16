import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import { test } from 'node:test';
import { openBrowser, screenshot } from './browser.mjs';

const localEntry = process.env.FASTLANE_WEB_URL ?? 'http://127.0.0.1:5173/';
const lanOrigin = process.env.FASTLANE_LAN_URL;
const firstName = 'QA Student';
const secondName = 'QA Applicant';
const university = ['Campus & Civic', 'Bovine University'];
const employment = ['South End', 'Employment Office'];
const factory = ['Industrial', 'Box Factory'];
const programming = 'Programming Fundamentals';
const structures = 'Data Structures';
const architecture = 'Software Architecture';
const folder = 'Box Folder at Box Factory';
const tapeOperator = 'Tape Gun Operator at Box Factory';
const manager = 'Plant Manager at Box Factory';

const button = (scope, name) => scope.getByRole('button', { name, exact: typeof name === 'string' });

async function see(scope, text) {
  await scope.getByText(text, { exact: typeof text === 'string' }).first().waitFor({ state: 'visible' });
}

async function showJobRequirements(page) {
  await button(page,'Phone').click();
  const phone = page.getByRole('dialog',{name:'Phone',exact:true});
  await button(phone,'Game Settings').click();
  const presentation = page.getByRole('dialog',{name:'Game Settings',exact:true});
  await presentation.getByRole('checkbox',{name:'Show job requirements',exact:true}).check();
  await button(presentation,'Back to Phone').click();
  await button(phone,'Close Phone').click();
}

async function openVenue(page, [district, name], ride = false) {
  const close = button(page, 'Close venue');
  if (await close.isVisible()) {
    await close.click();
    await close.waitFor({ state: 'hidden' });
  }
  await page.getByRole('combobox', { name: 'Map view' }).selectOption({ label: district });
  await button(page, name).click();
  const confirm = button(page, 'Confirm trip');
  const venue = page.getByRole('region', { name: `${name} venue` });
  await confirm.or(venue).first().waitFor();
  if (await confirm.isVisible()) {
    if (ride) await page.getByRole('radio', { name: 'Rideshare' }).click();
    await confirm.click();
  }
  try {
    await venue.waitFor();
  } catch (error) {
    throw new Error(`Venue ${name} did not open. Browser displayed ${(await page.locator('main#board').innerText()).slice(0, 1300)}`, { cause:error });
  }
  const dismiss = button(venue, 'Dismiss greeting');
  if (await dismiss.isVisible()) await dismiss.click();
  return venue;
}

async function stats(page) {
  const text = await page.locator('.hud').innerText();
  const money = text.match(/Cash\s*\$([\d,]+\.\d{2})/i);
  const time = text.match(/Hours\s*(?:(\d+)h)?\s*(?:(\d+)m)?/i);
  assert(money && (time?.[1] !== undefined || time?.[2] !== undefined), `Current seat balance/time in ${text}`);
  return {
    cash: Math.round(Number(money[1].replaceAll(',', '')) * 100),
    minutes: Number(time[1] ?? 0) * 60 + Number(time[2] ?? 0),
  };
}

const course = (venue, title) => button(venue.locator('.course-list'), title);
const study = (venue, title) => button(venue, `Study ${title}`);

async function studyLevel(page, venue, title, tuition, hours, { cancel = false } = {}) {
  const before = await stats(page);
  await study(venue, title).click();
  const review = page.getByRole('dialog', { name: 'Review study' });
  await see(review, new RegExp(String.raw`\b${hours}h\b`));
  if (tuition) await see(review, /\$60\.00/);
  if (cancel) {
    await button(review, 'Cancel').click();
    assert.deepEqual(await stats(page), before);
    await study(venue, title).click();
    await review.waitFor();
  }
  await button(review, 'Confirm study').click();
  await review.waitFor({ state: 'hidden' });
  const expected = { cash: before.cash - tuition, minutes: before.minutes - hours * 60 };
  await page.waitForFunction(({ amount, hours, remainder }) => {
    const text = document.querySelector('.hud')?.innerText ?? '';
    const cash = text.match(/Cash\s*\$([\d,]+\.\d{2})/i);
    const time = text.match(/Hours\s*(?:(\d+)h)?\s*(?:(\d+)m)?/i);
    return cash && Math.round(Number(cash[1].replaceAll(',', '')) * 100) === amount &&
      Number(time?.[1] ?? 0) === hours && Number(time?.[2] ?? 0) === remainder;
  }, { amount: expected.cash, hours: Math.floor(expected.minutes / 60), remainder: expected.minutes % 60 });
  assert.deepEqual(await stats(page), expected);
}

const application = (office, title) => button(office, 'Apply for ' + title);

async function shift(page, work) {
  const before = await stats(page);
  await button(work, 'Work shift').click();
  await see(work, /earned \$82\.00/);
  assert.deepEqual(await stats(page), { cash: before.cash + 8_200, minutes: before.minutes - 8 * 60 });
}

test('Education and employment fixtures match the frozen V1 registry and rules', async () => {
  const data = JSON.parse(await readFile(new URL('../fixtures/v1-registry.json', import.meta.url), 'utf8'));
  assert.equal(data.courses.length, 44);
  for (const [title, prerequisites, levels] of [
    [programming, [], 3], [structures, [programming], 4], [architecture, [structures, 'Databases'], 5],
  ]) {
    const course = data.courses.find(item => item.subject === title);
    assert.deepEqual(course.prerequisites, prerequisites);
    assert.equal(course.levels, levels);
  }
  assert.equal(data.jobs.find(item => item.id === 'box-factory:folder').hourlyCents, 1_025);
  assert.equal(data.jobs.filter(item => ['box-factory', 'cracker-factory', 'hernias-lumber'].includes(item.venue)).length, 12);
  const source = await readFile(new URL('../../reference/v1/fewsters-education.js', import.meta.url), 'utf8');
  assert.match(source, /price:60, levelTicks:16, prerequisiteLevelTicks:4/);
  assert.match(source, /degreeCredits:8/);
  const hiring = await readFile(new URL('../../reference/v1/fewsters-hiring.js', import.meta.url), 'utf8');
  assert.match(hiring, /officeTicks:4\b/);
  assert.match(hiring, /return \{ticks:hiringRules\.officeTicks,fee:0\}/);
});

test('Local browser studies a prerequisite chain, applies at Employment Office, and works a paid shift', { timeout: 110_000 }, async () => {
  const browser = await openBrowser();
  try {
    const page = await browser.newPage({ viewport: { width: 1366, height: 768 }, reducedMotion: 'reduce' });
    const errors = [];
    page.on('pageerror', error => errors.push(error.message));
    await page.goto(localEntry);
    await button(page, 'Play on one screen').click();
    await page.getByRole('textbox', { name: 'Player 1', exact: true }).fill(firstName);
    await page.getByRole('textbox', { name: 'Player 2', exact: true }).fill(secondName);
    await button(page, 'Start game').click();
    await button(page, 'Ready').click();

    const campus = await openVenue(page, university, true);
    assert.equal(await button(campus, 'Technology').getAttribute('aria-pressed'), 'true');
    assert.equal(await campus.locator('.course-list button[data-course]').count(), 12);
    await button(campus, 'In Progress').click();
    await see(campus, 'No courses in progress.');
    assert.equal(await campus.locator('.course-row').count(), 0);
    await button(campus, 'Technology').click();
    assert.deepEqual(await campus.locator('.course-row').evaluateAll(rows => {
      const wanted = ['course-programming', 'course-data-structures', 'course-architecture'];
      return rows.filter(row => wanted.includes(row.dataset.courseRow)).map(row => Number(row.style.getPropertyValue('--depth')));
    }), [0, 1, 2]);
    await course(campus, structures).click();
    const details = campus.locator('.study-details');
    await see(details, /0\/4/);
    await see(details, /\b10h\b/);
    await see(details, new RegExp(programming));
    assert(await study(campus, structures).isDisabled());
    await course(campus, architecture).click();
    await see(details, /0\/5/);
    await see(details, /\b12h\b/);
    await see(details, /Data Structures/);
    await see(details, /Databases/);
    await button(campus, 'Show education tree').click();
    assert.deepEqual(await campus.locator('.course-list [data-prerequisite]').evaluateAll(rows =>
      rows.map(row => row.dataset.course).sort()),
    ['course-data-structures', 'course-databases', 'course-programming']);
    await page.waitForFunction(() => {
      const canvas = document.querySelector('canvas.course-links');
      return canvas?.width > 0 && canvas.height > 0 &&
        canvas.getContext('2d').getImageData(0, 0, canvas.width, canvas.height).data.some((value, index, pixels) =>
          index % 4 === 0 && value === 255 && pixels[index + 1] === 218 && pixels[index + 2] === 113);
    });
    await screenshot(page, 'education-prerequisite-details.png');
    await button(details, 'Inspect Data Structures').click();
    await see(details, 'Data Structures');
    await button(details, 'Study prerequisite Programming Fundamentals').waitFor();

    await studyLevel(page, campus, programming, 6_000, 8, { cancel: true });
    await course(campus, programming).click();
    await see(details, /1\/3/);
    await button(campus, 'In Progress').click();
    assert.equal(await campus.locator('.course-row').count(), 1);
    await see(campus.locator('[data-course-row="course-programming"]'), '1/3');
    await studyLevel(page, campus, programming, 0, 8);
    await see(details, /2\/3/);
    await studyLevel(page, campus, programming, 0, 8);
    assert.equal(await study(campus, programming).count(), 0, 'Completed course has no Study control');
    await see(campus, 'No courses in progress.');
    await button(campus, 'Completed').click();
    await course(campus, programming).waitFor();
    assert.equal(await course(campus, structures).count(), 0);
    await button(campus, 'Technology').click();
    await course(campus, structures).click();
    assert(await study(campus, structures).isEnabled());
    await studyLevel(page, campus, structures, 6_000, 10);
    await see(details, /1\/4/);
    await screenshot(page, 'education-first-dependent-level.png');
    await button(campus, 'In Progress').click();
    await course(campus, structures).click();
    await button(details, 'Inspect Programming Fundamentals').press('Enter');
    assert.equal(await button(campus, 'Technology').getAttribute('aria-pressed'), 'true');
    assert(await course(campus, programming).evaluate(control => document.activeElement === control));
    await see(details, /Completed/);

    await showJobRequirements(page);
    const office = await openVenue(page, employment, true);
    await button(office, manager).click();
    await see(office.locator('.job-details'), /Education/);
    await see(office.locator('.job-details'), /Experience/);
    const start = await stats(page);
    await button(office, folder).click();
    assert.equal(await button(office, folder).getAttribute('aria-expanded'), 'true');
    assert.deepEqual(await stats(page), start);
    await application(office, folder).click();
    await see(office, /Hired as Box Folder/i);
    assert.deepEqual(await stats(page), { cash: start.cash, minutes: start.minutes - 120 });
    await screenshot(page, 'employment-office-hire.png');
    const work = await openVenue(page, factory, true);
    await shift(page, work);
    await button(page, 'End Week').click();
    await see(page, `Pass to ${secondName}`);
    assert.doesNotMatch(await page.locator('main#board').textContent(), /1\/4|\$82\.00|Programming Fundamentals|Hired as Box Folder/);

    await button(page, 'Ready').click();
    const fresh = await openVenue(page, university);
    await button(fresh, 'Technology').click();
    await course(fresh, programming).click();
    await see(fresh.locator('.study-details'), /0\/3/);
    await course(fresh, structures).click();
    assert(await study(fresh, structures).isDisabled());
    await button(fresh, 'Completed').click();
    assert.equal(await course(fresh, programming).count(), 0);
    const secondOffice = await openVenue(page, employment, true);
    const beforeRejection = await stats(page);
    await application(secondOffice, manager).click();
    await see(secondOffice, /Application declined/i);
    await see(secondOffice, /Education requirements unmet/i);
    await see(secondOffice, /Not enough experience/i);
    assert.deepEqual(await stats(page), { cash: beforeRejection.cash, minutes: beforeRejection.minutes - 120 });
    assert.deepEqual(errors, []);
  } finally {
    await browser.close();
  }
});

async function session(page) {
  const response = await page.request.get('/api/session');
  assert(response.ok());
  return (await response.json()).snapshot;
}

async function join(page, entry, code, name) {
  await page.goto(entry);
  await page.getByLabel('Room code', { exact: true }).fill(code);
  await button(page, 'Find room').click();
  await page.getByLabel('Player name', { exact: true }).fill(name);
  await button(page, 'Join room').click();
  await see(page, 'Waiting for host to start');
}

test('Deployed LAN keeps grades private and serializes a contested in-person job application', {
  timeout: 105_000,
  skip: !lanOrigin && 'Set FASTLANE_LAN_URL to the deployed LAN origin',
}, async () => {
  const browser = await openBrowser();
  let host;
  let verified = false;
  try {
    const baseURL = new URL(lanOrigin).origin;
    const entry = new URL('/network', baseURL).href;
    const options = { baseURL, ignoreHTTPSErrors: true, viewport: { width: 1366, height: 768 }, reducedMotion: 'reduce' };
    host = await browser.newPage(options);
    const players = await Promise.all([0, 1].map(() => browser.newPage(options)));
    const errors = [];
    const frames = [];
    for (const page of [host, ...players]) page.on('pageerror', error => errors.push(error.message));
    host.on('websocket', socket => {
      if (new URL(socket.url()).pathname === '/live') socket.on('framereceived', ({ payload }) => frames.push(payload.toString()));
    });

    await host.goto(baseURL);
    await host.getByRole('link', { name: 'Play at the same time', exact: true }).click();
    await host.getByLabel('Player capacity').selectOption('2');
    const created = host.waitForResponse(response => new URL(response.url()).pathname === '/api/rooms');
    await button(host, 'Create room').click();
    const { snapshot: { code } } = await (await created).json();
    await join(players[0], entry, code, firstName);
    await join(players[1], entry, code, secondName);
    await button(host, 'Start game').click();
    await Promise.all(players.map(page => button(page, 'End Week').waitFor()));

    const campus = await openVenue(players[0], university, true);
    assert.equal((await session(players[0])).player.education.courses.length, 44);
    await button(campus, 'Technology').click();
    await studyLevel(players[0], campus, programming, 6_000, 8);
    const educated = (await session(players[0])).player;
    assert.equal(educated.education.score, 1);
    assert.equal(educated.education.courses.find(item => item.id === 'course-programming').progress, 1);
    assert.equal((await session(players[1])).player.education.score, 0);
    await players[0].reload();
    await see(players[0].locator('.hud'), /Education\s*1\b/);
    assert.equal((await session(players[0])).player.education.score, 1);

    const offices = await Promise.all(players.map(page => openVenue(page, employment, true)));
    const applications = offices.map(office => application(office, folder));
    const before = await Promise.all(players.map(async page => (await session(page)).player));
    const requested = [];
    const paired = Promise.withResolvers();
    for (const page of players) {
      await page.route('**/api/action', async route => {
        const { command } = route.request().postDataJSON();
        if (command.type !== 'applyJob' || command.job !== 'box-factory:folder') return route.continue();
        requested.push(command);
        if (requested.length === 2) paired.resolve();
        await paired.promise;
        await route.continue();
      });
    }
    const approvals = players.map(page => page.waitForResponse(response =>
      new URL(response.url()).pathname === '/api/action' && response.request().postDataJSON()?.command?.type === 'applyJob'));
    await Promise.all(applications.map(control => control.click()));
    const responses = await Promise.all(approvals);
    const outcome = await Promise.all(responses.map(response => response.json()));
    const winner = outcome.findIndex(({ receipt }) => receipt.ok && receipt.hired);
    assert.notEqual(winner, -1);
    assert.equal(outcome.filter(({ receipt }) => receipt.ok && receipt.hired).length, 1);
    const loser = 1 - winner;
    assert.equal(outcome[loser].receipt.ok, true);
    assert.equal(outcome[loser].receipt.hired, false);
    const filled = /declined.*(?:opening.*(?:changed|no longer available)|position.*filled|vacancy)/i;
    assert.match(outcome[loser].receipt.message, filled);
    assert.equal(requested.length, 2);
    assert.equal(requested[0].vacancyVersion, requested[1].vacancyVersion);
    const after = await Promise.all(players.map(async page => (await session(page)).player));
    assert.equal(after[winner].career.job, 'box-factory:folder');
    assert.equal(after[winner].minutes, before[winner].minutes - 120);
    assert.equal(after[loser].minutes, before[loser].minutes - 120);
    assert.equal(after[loser].career.job, before[loser].career.job);
    assert.deepEqual(after.map(player => player.cash), before.map(player => player.cash));
    await see(offices[winner], /Hired as Box Folder/i);
    await see(players[loser], filled);
    assert.doesNotMatch(await players[loser].locator('main#board').textContent(), /Hired as Box Folder/);
    const newOffer = after[loser].career.offers.find(item => item.id === 'box-factory:folder');
    assert.equal(newOffer.version, requested[0].vacancyVersion + 1);
    assert.equal(newOffer.available, false);
    await screenshot(players[winner], 'employment-lan-hired.png');
    await screenshot(players[loser], 'employment-lan-contention.png');

    for (const [index, page] of players.entries()) {
      const replay = await page.request.post('/api/action', {
        headers: { Origin: baseURL }, data: responses[index].request().postDataJSON(),
      });
      assert.deepEqual((await replay.json()).receipt, outcome[index].receipt);
      assert.equal((await session(page)).player.minutes, after[index].minutes);
    }
    const obsolete = await players[loser].request.post('/api/action', {
      headers: { Origin: baseURL }, data: {
        command: { ...responses[loser].request().postDataJSON().command, id: 'qa-invalid-seat-quote' },
      },
    });
    assert.equal((await obsolete.json()).receipt.ok, false, 'An obsolete seat quote is not another valid application');
    assert.equal((await session(players[loser])).player.minutes, after[loser].minutes);
    const work = await openVenue(players[winner], factory, true);
    await shift(players[winner], work);
    assert.deepEqual((await session(players[winner])).player.career.history, [
      { job: 'box-factory:folder', minutes: 480, paid: 8_200, week: 1 },
    ]);
    assert.equal((await session(players[loser])).player.career.history.length, 0);
    await showJobRequirements(players[winner]);
    const advancementOffice = await openVenue(players[winner], employment, true);
    await button(advancementOffice, tapeOperator).click();
    await see(advancementOffice.locator('.job-details'), /Met.*Box Folder.*6\.4\/6\.4 h/i);
    await application(advancementOffice, tapeOperator).click();
    await see(advancementOffice, /Hired as Tape Gun Operator/i);
    const promoted = (await session(players[winner])).player;
    assert.equal(promoted.career.job, 'box-factory:tape-operator');
    assert.equal(promoted.career.score, 20);

    assert(await host.locator('main#board .map-viewport').isVisible());
    const privateKeys = /"(?:education|career|workHistory|cash|minutes|ledger|hired)"\s*:/;
    assert.doesNotMatch(JSON.stringify(await session(host)), privateKeys);
    assert(frames.length > 12);
    for (const frame of frames) assert.doesNotMatch(frame, privateKeys);
    assert.deepEqual(errors, []);
    verified = true;
  } finally {
    try {
      if (host) {
        for (const name of [firstName, secondName]) {
          const kick = button(host, `Kick player ${name}`);
          if (await kick.isVisible()) {
            await kick.click();
            await button(host, 'Confirm kick').click();
            await kick.waitFor({ state: 'hidden' });
          }
        }
        if (verified) await see(host, /Room closed/i);
      }
    } finally {
      await browser.close();
    }
  }
});
