import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import { test } from 'node:test';
import { localTurnNotice, openBrowser, screenshot } from './browser.mjs';

const localEntry = process.env.FASTLANE_WEB_URL ?? 'http://127.0.0.1:5173/';
const lanOrigin = process.env.FASTLANE_LAN_URL;
const applicant = 'QA Job Applicant';
const neighbor = 'QA Job Neighbor';
const libraryName = 'Magic Bullet Book Repository';
const clubName = 'Bare Necessities Strip Club';
const btn = (scope, name) => scope.getByRole('button', { name, exact: typeof name === 'string' });
const dialog = (page, name) => page.getByRole('dialog', { name, exact: true });

test('Mobile club actions stay in view on both tabs before and after paying cover', {timeout:45000}, async () => {
  const browser = await openBrowser({confirmTravelDestination:false});
  try {
    const page = await browser.newPage({viewport:{width:320,height:568},hasTouch:true,isMobile:true,reducedMotion:'reduce'});
    await page.goto(localEntry);
    for (const name of ['Play on one screen','Start game','Ready','Map view']) await btn(page,name).tap();
    await btn(dialog(page,'Map view'),'South End').tap();
    await btn(page,clubName).tap();
    const club = page.locator('.venue[data-venue=bare]');
    await club.waitFor();
    async function checkControls() {
      const dismiss = btn(club,'Dismiss greeting');
      if (await dismiss.isVisible()) await dismiss.tap();
      const state = await club.locator('.rail').evaluate(rail=>{
        const bounds = rail.getBoundingClientRect();
        const controls = [...rail.querySelectorAll('button')];
        const clipped = controls.filter(button=>{
          const r = button.getBoundingClientRect();
          return r.top < bounds.top-1 || r.bottom > bounds.bottom+1 ||
            !button.contains(document.elementFromPoint(r.x+r.width/2,r.y+r.height/2));
        });
        return {scroll:rail.scrollTop, count:controls.length, clipped:clipped.map(b=>b.textContent)};
      });
      assert(state.count>=5 && state.scroll===0 && !state.clipped.length,JSON.stringify(state));
    }
    for (const [width,height] of [[320,568],[390,695],[430,932],[568,320],[844,390]]) {
      await page.setViewportSize({width,height});
      await checkControls();
      await btn(club,'Club roles').tap();
      await checkControls();
      await btn(club,'Services').tap();
    }
    await page.setViewportSize({width:320,height:568});
    await btn(club,/^Pay cover/).tap();
    await btn(club,'Cover paid').waitFor();
    await checkControls();
    await btn(club,/^Relax/).tap();
    await club.getByText(/Paid to watch the show/).waitFor();
    await checkControls();
  } finally { await browser.close(); }
});

async function see(scope, text) {
  await scope.getByText(text, { exact: typeof text === 'string' }).first().waitFor();
}

async function seeWeeklyNotice(page, text) {
  const deck = page.locator('.private-notices');
  const notice = deck.getByText(text).first();
  const dismiss = deck.locator('button[data-action^="dismiss-"]').first();
  await notice.or(dismiss).first().waitFor();
  while (!await notice.isVisible() && await dismiss.isVisible()) await dismiss.click();
  await notice.waitFor();
}

async function visit(page, district, name) {
  const close = btn(page, 'Close venue');
  if (await close.isVisible()) {
    await close.click();
    await close.waitFor({ state: 'hidden' });
  }
  for (const label of ['Dismiss personal updates', 'Dismiss housing notice', 'Dismiss employment update']) {
    const dismiss = btn(page, label);
    if (await dismiss.isVisible()) await dismiss.click();
  }
  await page.getByRole('combobox', { name: 'Map view' }).selectOption({ label: district });
  await btn(page, name).click();
  const confirm = btn(page, 'Confirm trip');
  const venue = page.getByRole('region', { name: `${name} venue`, exact: true });
  try {
    await confirm.or(venue).first().waitFor();
    if (await confirm.isVisible()) await confirm.click();
    await venue.waitFor();
  } catch (error) {
    throw Error(`Entry to ${name} did not open. Browser displayed ${(await page.locator('main#board').innerText()).slice(0, 1200)}`, { cause: error });
  }
  const greet = btn(venue, 'Dismiss greeting');
  if (await greet.isVisible()) await greet.click();
  return venue;
}

async function officeComputer(page) {
  const library = await visit(page, 'Campus & Civic', libraryName);
  await btn(library, 'Job Applications').click();
  const applications = dialog(page, 'Job Applications');
  await applications.waitFor();
  return applications;
}

async function chooseJob(applications, title, venue) {
  await applications.locator('select[name="hiring-venue"]').selectOption({ label: venue });
  await btn(applications, `${title} at ${venue}`).click();
}

async function file(page, applications, fee = '$5.00') {
  await btn(applications, 'Apply online').click();
  const review = dialog(page, 'Review online application');
  await see(review, `Application fee ${fee} · Time 30m`);
  return review;
}

async function handoff(page, name) {
  await btn(page, 'End Week').click();
  await localTurnNotice(page, name).waitFor();
  assert.doesNotMatch(await page.locator('main#board').textContent(), /Dancer|Application fee|Club cover|\$\d/);
  await btn(page, 'Ready').click();
}

async function stats(page) {
  const rendered = await page.locator('.hud').innerText();
  const cash = rendered.match(/Cash\s*\$([\d,]+\.\d{2})/);
  const time = rendered.match(/Hours\s*((?:\d+h)?(?:\s*\d+m)?)/);
  assert(cash && time && time[1], rendered);
  const hours = time[1].match(/(\d+)h/)?.[1] ?? 0;
  const remaining = time[1].match(/(\d+)m/)?.[1] ?? 0;
  return { cash: Math.round(Number(cash[1].replaceAll(',', '')) * 100), minutes: Number(hours) * 60 + Number(remaining) };
}

test('Club and hiring reference records preserve the frozen V1 stage and core timings', async () => {
  const [club, hiring] = await Promise.all([
    readFile(new URL('../../reference/v1/fewsters-club.js', import.meta.url), 'utf8'),
    readFile(new URL('../../reference/v1/fewsters-hiring.js', import.meta.url), 'utf8'),
  ]);
  assert.match(club, /coverPrice:\s*5\b|cover:\s*5\b/);
  assert.match(club, /title:\s*'Dancer'/);
  assert.match(hiring, /officeTicks:4,onlineTicks:1,repositoryFee:5,delayMin:1,delayMax:3/);
});

test('Local library files a paid application and privately opens a Club shift after the waiting period', { timeout: 90_000 }, async () => {
  const browser = await openBrowser({showActionTimes:true});
  try {
    const page = await browser.newPage({ viewport: { width: 1366, height: 768 }, reducedMotion: 'reduce',
      ignoreHTTPSErrors: new URL(localEntry).protocol === 'https:' });
    page.setDefaultTimeout(8_000);
    const errors = [];
    page.on('pageerror', error => errors.push(error.message));
    await page.goto(localEntry);
    await btn(page, 'Play on one screen').click();
    await page.getByRole('textbox', { name: 'Player 1', exact: true }).fill(applicant);
    await page.getByRole('textbox', { name: 'Player 2', exact: true }).fill(neighbor);
    await btn(page, 'Start game').click();
    await btn(page, 'Ready').click();

    await btn(page, 'Phone').click();
    await btn(dialog(page, 'Phone'), 'Game Settings').click();
    const settings = dialog(page, 'Game Settings');
    await settings.getByRole('checkbox', {name:'Show job requirements',exact:true}).check();
    await btn(settings, 'Back to Phone').click();
    await btn(dialog(page, 'Phone'), 'Close Phone').click();

    const jobs = await officeComputer(page);
    await page.setViewportSize({ width: 390, height: 844 });
    await chooseJob(jobs, 'Dancer', clubName);
    const before = await stats(page);
    const application = await file(page, jobs);
    await btn(application, 'Cancel').click();
    assert.deepEqual(await stats(page), before);
    await file(page, jobs);
    await btn(application, 'Confirm online application').click();
    await see(jobs, /Decision due Week 4/);
    assert.deepEqual(await stats(page), { cash: before.cash - 500, minutes: before.minutes - 30 });
    await btn(jobs, 'Close Job Applications').click();
    await page.setViewportSize({ width: 1366, height: 768 });

    const club = await visit(page, 'South End', clubName);
    await btn(club, 'Club roles').click();
    await btn(club, /^Dancer/).click();
    await see(club, /Hiring health 80%.*Working health 65%/);
    await btn(club, 'Services').click();
    const cover = btn(club, /^Pay cover/);
    const relax = btn(club, /^Relax/);
    assert(await relax.isDisabled());
    const uncharged = await stats(page);
    await see(club.getByRole('region',{name:'Club details'}), /^Cover is \$5\.00 per visit\./);
    await cover.click();
    await see(club, 'Cover paid for this visit');
    const stage = club.getByRole('img', { name: 'Bare Necessities stage', exact: true });
    const backdrop = stage.locator('img.club-stage-backdrop');
    const stagePath = await backdrop.getAttribute('src');
    assert(stagePath, 'The paid club visit should set a stage image source');
    const stageArt = await page.request.get(new URL(stagePath, page.url()).href);
    assert(stageArt.ok(), `Stage image returned HTTP ${stageArt.status()}`);
    assert.deepEqual(await stageArt.body(), await readFile(new URL('../../reference/v1/location-art/bare-necessities-stage.png', import.meta.url)));
    assert(await backdrop.evaluate(async image=>{await image.decode();return image.naturalWidth > 0;}));
    assert.equal(await stage.getAttribute('data-stage-motion'),'rest');
    assert.match(await relax.textContent(),/\$10\.00/);
    assert.equal(await relax.getAttribute('aria-description'),'8h');
    await relax.click();
    await see(club, /Paid to watch the show/);
    assert.deepEqual(await stats(page), { cash: uncharged.cash - 1500, minutes: uncharged.minutes - 480 });
    await screenshot(page, 'hiring-club-visit.png');

    const diner = await visit(page, 'Main Street', 'Poutine Palace');
    await btn(diner, /^Garden Salad Poutine/).click();
    await btn(diner, /^Buy Garden Salad Poutine/).click();
    await see(diner, /Bought Garden Salad Poutine/);

    await handoff(page, neighbor);
    const guestJobs = await officeComputer(page);
    await btn(guestJobs, 'Applications and offers').click();
    await see(guestJobs, 'No jobs to show.');
    await btn(guestJobs, 'Close Job Applications').click();
    await handoff(page, applicant);
    for (const week of [2, 3]) {
      await see(page.locator('.hud'), `Week ${week}`);
      await handoff(page, neighbor);
      await handoff(page, applicant);
    }

    const offerJobs = await officeComputer(page);
    await btn(offerJobs, 'Applications and offers').click();
    await btn(offerJobs, `Dancer at ${clubName}`).click();
    await btn(offerJobs, 'Accept offer').click();
    const offer = dialog(page, 'Review job offer');
    const beforeAccept = await stats(page);
    await btn(offer, 'Confirm job offer').click();
    await see(offerJobs, /Accepted Dancer/);
    assert.deepEqual(await stats(page), beforeAccept);
    await btn(offerJobs, 'Close Job Applications').click();

    const threads = await visit(page, 'Main Street', 'Threads');
    await btn(threads, 'Stage costumes').click();
    const costumeRow = threads.locator('[data-item^="costume-"]').first();
    const costume = await costumeRow.getAttribute('data-item');
    assert(costume);
    await costumeRow.click();
    await threads.locator(`[data-buy-item="${costume}"]`).click();
    await threads.locator('.purchase').waitFor();
    const apartment = await visit(page, 'West End', 'Slum Lord Apartments');
    await btn(apartment, 'My Belongings').click();
    const belongings = page.getByRole('region', { name: 'My Belongings', exact: true });
    await btn(belongings, 'Clothing').click();
    const equip = belongings.locator(`[data-costume="${costume}"]`);
    await equip.click();
    assert.equal(await equip.getAttribute('aria-pressed'), 'true');
    await btn(belongings, 'Back to apartment').click();
    assert.equal(await page.locator('.hud [data-portrait-outfit]').count(), 0);

    const shiftVenue = await visit(page, 'South End', clubName);
    const outfit = `[data-portrait-outfit="${costume}"]`;
    const hudOutfit = page.locator(`.hud ${outfit}`);
    const pawnOutfit = page.locator(`[data-pawn="1"] ${outfit}`);
    await hudOutfit.waitFor();
    await pawnOutfit.waitFor();
    assert(await hudOutfit.evaluate(async image=>{await image.decode();return image.naturalWidth > 0;}));
    assert.equal(await pawnOutfit.getAttribute('src'), await hudOutfit.getAttribute('src'));
    assert.equal(await shiftVenue.getByRole('img', { name: 'Bare Necessities stage', exact: true })
      .locator('.club-stage-dancer').count(), 1);
    assert.equal(await shiftVenue.locator(outfit).count(), 0);
    const beforeWork = await stats(page);
    assert.equal(await btn(shiftVenue, 'Work shift').getAttribute('aria-description'),'8h');
    await btn(shiftVenue, 'Work shift').click();
    await see(shiftVenue, /Worked as Dancer/);
    const paid = await stats(page);
    assert.equal(paid.minutes, beforeWork.minutes - 480);
    assert(paid.cash >= beforeWork.cash + 11_200);
    await see(shiftVenue, /Tips this week/);
    await screenshot(page, 'hiring-club-shift.png');
    assert.deepEqual(errors, []);
  } finally {
    await browser.close();
  }
});

function actionResponse(page, type) {
  return page.waitForResponse(response => new URL(response.url()).pathname === '/api/action' &&
    response.request().postDataJSON()?.command?.type === type);
}

async function session(page) {
  const reply = await page.request.get('/api/session');
  assert.equal(reply.status(), 200);
  return (await reply.json()).snapshot;
}

async function join(page, code, name) {
  await page.goto('/network');
  await page.getByLabel('Room code', { exact: true }).fill(code);
  await btn(page, 'Find room').click();
  await page.getByLabel('Player name', { exact: true }).fill(name);
  await btn(page, 'Join room').click();
  await see(page, 'Waiting for host to start');
}

test('A cracked Smart receives an existing decision privately and an expired offer cannot become a hire', {
  timeout: 95_000,
  skip: !lanOrigin && 'Set FASTLANE_LAN_URL to a test LAN authority',
}, async () => {
  const browser = await openBrowser();
  const names = ['QA Interrupted Applicant', 'QA Offer Neighbor'];
  const baseURL = new URL(lanOrigin).origin;
  const options = { baseURL, ignoreHTTPSErrors: true, reducedMotion: 'reduce', viewport: { width: 1366, height: 768 } };
  const [host, owner, peer] = await Promise.all(names.concat('host').map(() => browser.newPage(options)));
  for (const page of [host, owner, peer]) page.setDefaultTimeout(10_000);
  const submit = async command => {
    const response = await owner.request.post('/api/action', { headers: { Origin: baseURL }, data: { command } });
    return (await response.json()).receipt;
  };
  const job = 'bare:dancer';
  try {
    await host.goto(baseURL);
    await host.getByRole('link', { name: 'Play at the same time', exact: true }).click();
    await host.getByLabel('Player capacity').selectOption('2');
    await host.getByLabel('Town seed', { exact: true }).fill('31');
    const created = host.waitForResponse(response => new URL(response.url()).pathname === '/api/rooms');
    await btn(host, 'Create room').click();
    const { snapshot: { code } } = await (await created).json();
    await join(owner, code, names[0]);
    await join(peer, code, names[1]);
    await btn(host, 'Start game').click();
    await Promise.all([owner, peer].map(page => btn(page, 'End Week').waitFor()));

    const store = await visit(owner, 'Retail Park', 'Best Buyish');
    await btn(store, 'Phones').click();
    await btn(store, /^Fewster Smart/).click();
    await btn(store, /^Buy Fewster Smart for /).click();
    await see(store, /Bought Fewster Smart/);
    await btn(owner, 'Close venue').click();
    await btn(owner, 'Phone').click();
    await btn(dialog(owner, 'Phone'), 'Job Applications').click();
    const jobs = dialog(owner, 'Job Applications');
    await chooseJob(jobs, 'Dancer', clubName);
    const review = await file(owner, jobs, '$0.00');
    const filedResponse = actionResponse(owner, 'fileJobApplication');
    await btn(review, 'Confirm online application').click();
    const filed = await (await filedResponse).json();
    assert(filed.receipt.ok);
    assert.equal(filed.snapshot.player.hiring.pending[0].dueWeek, 3);
    await btn(jobs, 'Close Job Applications').click();
    if (await btn(owner, 'Close Phone').isVisible()) await btn(owner, 'Close Phone').click();
    for (const week of [1, 2]) {
      await Promise.all([owner, peer].map(page => see(page.locator('.hud'), `Week ${week}`)));
      await Promise.all([owner, peer].map(page => btn(page, 'End Week').click()));
    }
    await see(owner.locator('.hud'), 'Week 3');
    await seeWeeklyNotice(owner, /Online job offer available for Dancer/);
    const interrupted = await session(owner);
    assert.equal(interrupted.player.delivery.phone.cracked, true);
    assert.deepEqual(interrupted.player.hiring.offers.map(item => item.job), [job]);
    assert.equal(interrupted.player.hiring.channels.find(item => item.channel === 'phone').blocked, 'Repair your phone screen.');
    assert.deepEqual((await session(peer)).player.hiring.offers, []);
    assert.doesNotMatch(JSON.stringify(await session(host)), /Online job offer available|Your phone screen cracked|bare:dancer/);
    assert.doesNotMatch(await peer.locator('main#board').innerText(), /Online job offer available|Your phone screen cracked/);
    await btn(owner, 'Phone').click();
    assert.equal(await btn(dialog(owner, 'Phone'), 'Job Applications').count(), 0);
    await btn(owner, 'Close Phone').click();
    const blocked = await submit({type:'acceptJobOffer',id:'b025-cracked-phone',job,channel:'phone',
      week:3,seat:interrupted.seat,quoteVersion:interrupted.player.version});
    assert.equal(blocked.ok, false);
    assert.match(blocked.message, /repair your phone screen/i);
    assert.deepEqual((await session(owner)).player.hiring.offers, interrupted.player.hiring.offers);

    const computer = await officeComputer(owner);
    await btn(computer, 'Applications and offers').click();
    await btn(computer, `Dancer at ${clubName}`).click();
    await btn(computer, 'Accept offer').click();
    const offerReview = dialog(owner, 'Review job offer');
    await offerReview.waitFor();
    const open = await session(owner);
    const stale = {type:'acceptJobOffer',id:'b026-stale-offer',job,channel:'computer',
      week:3,seat:open.seat,quoteVersion:open.player.version};
    // A second request from this controller ends the week while its visible review is still open.
    assert((await submit({type:'endWeek',id:'b026-rollover',week:3,seat:open.seat})).ok);
    await btn(peer, 'End Week').click();
    await see(owner.locator('.hud'), 'Week 4');
    await offerReview.waitFor({state:'hidden'});
    await seeWeeklyNotice(owner, /offer.*Dancer.*expired|Dancer.*offer.*expired/i);
    const expired = await session(owner);
    assert.deepEqual(expired.player.hiring.offers, []);
    assert.equal((await submit(stale)).ok, false);
    assert.deepEqual(await stats(owner), {cash:expired.player.cash,minutes:expired.player.minutes});

    const refreshed = await officeComputer(owner);
    await chooseJob(refreshed, 'Dancer', clubName);
    assert.equal(await btn(refreshed, 'Accept offer').count(), 0);
    const before = await session(owner);
    const unavailable = await submit({...stale,id:'b026-expired-offer',week:4,quoteVersion:before.player.version});
    assert.equal(unavailable.ok, false);
    assert.match(unavailable.message, /offer is no longer available/i);
    assert.deepEqual(await stats(owner), {cash:before.player.cash,minutes:before.player.minutes});
    const fee = before.player.hiring.channels.find(item => item.channel === 'computer').fee;
    const another = await file(owner, refreshed, '$'+(fee/100).toFixed(2));
    const freshResponse = actionResponse(owner, 'fileJobApplication');
    await btn(another, 'Confirm online application').click();
    const fresh = await (await freshResponse).json();
    assert(fresh.receipt.ok);
    assert.match(fresh.receipt.message, /Applied for Dancer/);
    assert.notEqual(fresh.receipt.message, unavailable.message);
    assert.equal(fresh.snapshot.player.cash, before.player.cash - fee);
    assert.equal(fresh.snapshot.player.minutes, before.player.minutes - 30);
    assert.equal(fresh.snapshot.player.hiring.pending[0].filedWeek, 4);
    assert.notEqual(fresh.snapshot.player.career.job, job);
  } finally {
    try {
      for (const name of names) {
        const kick = btn(host, `Kick player ${name}`);
        if (!await kick.isVisible()) continue;
        await kick.click();
        await btn(host, 'Confirm kick').click();
        await kick.waitFor({state:'hidden'});
      }
    } finally {
      await browser.close();
    }
  }
});

test('Deployed Smart phone files one private application, carries its offer and pre-pays rent remotely', {
  timeout: 100_000,
  skip: !lanOrigin && 'Set FASTLANE_LAN_URL to the deployed LAN origin',
}, async () => {
  const browser = await openBrowser();
  try {
    const baseURL = new URL(lanOrigin).origin;
    const options = { baseURL, ignoreHTTPSErrors: true, viewport: { width: 1366, height: 768 }, reducedMotion: 'reduce' };
    const [host, owner, guest] = await Promise.all([0, 1, 2].map(() => browser.newPage(options)));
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
    const created = host.waitForResponse(response => new URL(response.url()).pathname === '/api/rooms');
    await btn(host, 'Create room').click();
    const { snapshot: { code } } = await (await created).json();
    await join(owner, code, applicant);
    await join(guest, code, neighbor);
    await btn(host, 'Start game').click();
    await Promise.all([owner, guest].map(page => btn(page, 'End Week').waitFor()));

    await btn(guest, 'Phone').click();
    assert.equal(await btn(dialog(guest, 'Phone'), 'Job Applications').count(), 0);
    await btn(guest, 'Close Phone').click();

    const store = await visit(owner, 'Retail Park', 'Best Buyish');
    await btn(store, 'Phones').click();
    await btn(store, /^Fewster Smart/).click();
    await btn(store, /^Buy Fewster Smart for /).click();
    await see(store, /Bought Fewster Smart/);
    await btn(owner, 'Close venue').click();
    await btn(owner, 'Phone').click();
    await btn(dialog(owner, 'Phone'), 'Job Applications').click();
    const jobs = dialog(owner, 'Job Applications');
    await chooseJob(jobs, 'Dancer', clubName);
    const before = (await session(owner)).player;
    const application = await file(owner, jobs, '$0.00');
    const filedResponse = actionResponse(owner, 'fileJobApplication');
    await btn(application, 'Confirm online application').click();
    const reply = await filedResponse;
    const filed = await reply.json();
    assert(filed.receipt.ok);
    assert.equal(filed.snapshot.player.cash, before.cash);
    assert.equal(filed.snapshot.player.minutes, before.minutes - 30);
    assert.equal(filed.snapshot.player.hiring.pending.length, 1);
    const due = filed.snapshot.player.hiring.pending[0].dueWeek;
    assert.equal(due, 4);
    await see(jobs, 'Decision due Week 4.');
    const retry = await owner.request.post('/api/action', { headers: { Origin: baseURL }, data: reply.request().postDataJSON() });
    assert.deepEqual((await retry.json()).receipt, filed.receipt);
    assert.equal((await session(owner)).player.minutes, filed.snapshot.player.minutes);
    assert.deepEqual((await session(guest)).player.hiring.pending, []);
    await btn(jobs, 'Close Job Applications').click();

    if (!await dialog(owner, 'Phone').isVisible()) await btn(owner, 'Phone').click();
    await btn(dialog(owner, 'Phone'), 'Housing').click();
    const housing = dialog(owner, 'Housing');
    await btn(housing, 'Pay rent in advance').click();
    const advance = dialog(owner, 'Review advance rent');
    await see(advance, /\$1,?120\.00/);
    const payResponse = actionResponse(owner, 'prepayRent');
    await btn(advance, 'Confirm advance rent').click();
    const payReply = await payResponse;
    const prepaid = await payReply.json();
    assert.equal(payReply.request().postDataJSON().command.remote, true);
    assert.equal(prepaid.snapshot.player.location, 'best');
    assert.equal(prepaid.snapshot.player.cash, before.cash - 112_000);
    assert.equal(prepaid.snapshot.player.housing.dueWeek, 8);
    assert.equal((await session(guest)).player.housing.dueWeek, 4);
    await btn(housing, 'Back to Phone').click();
    await btn(owner, 'Close Phone').click();

    const diner = await visit(owner, 'Main Street', 'Poutine Palace');
    await btn(diner, /^Garden Salad Poutine/).click();
    await btn(diner, /^Buy Garden Salad Poutine/).click();
    await see(diner, /Bought Garden Salad Poutine/);
    for (let week = 1; week < due; week++) {
      await Promise.all([owner, guest].map(page => see(page.locator('.hud'), `Week ${week}`)));
      await Promise.all([owner, guest].map(page => btn(page, 'End Week').click()));
    }
    await see(owner.locator('.hud'), 'Week 4');
    await seeWeeklyNotice(owner, /Online job offer available for Dancer/i);
    assert.equal(await guest.getByText(/Online job offer available for Dancer/i).count(), 0);
    await owner.reload();
    await btn(owner, 'Phone').click();
    await btn(dialog(owner, 'Phone'), 'Job Applications').click();
    await btn(jobs, 'Applications and offers').click();
    await btn(jobs, `Dancer at ${clubName}`).click();
    await btn(jobs, 'Accept offer').click();
    const offerResponse = actionResponse(owner, 'acceptJobOffer');
    await btn(dialog(owner, 'Review job offer'), 'Confirm job offer').click();
    const offerReply = await offerResponse;
    const offered = await offerReply.json();
    assert(offered.receipt.ok && offered.receipt.hired);
    assert.equal(offered.snapshot.player.career.job, 'bare:dancer');
    assert.deepEqual(offered.snapshot.player.hiring.offers, []);
    await see(jobs, 'Accepted Dancer.');
    await screenshot(owner, 'hiring-lan-accepted.png');
    await btn(jobs, 'Close Job Applications').click();
    if (await btn(owner, 'Close Phone').isVisible()) await btn(owner, 'Close Phone').click();

    const club = await visit(owner, 'South End', clubName);
    const prior = (await session(owner)).player;
    const shiftResponse = actionResponse(owner, 'workClub');
    await btn(club, 'Work shift').click();
    const shift = await (await shiftResponse).json();
    assert(shift.receipt.ok);
    assert.equal(shift.snapshot.player.minutes, prior.minutes - 480);
    assert.equal(shift.snapshot.player.cash, prior.cash + shift.receipt.amount);
    assert.equal(shift.receipt.amount, 11_200 + (shift.snapshot.player.ledger.tips ?? 0));
    assert.equal(shift.snapshot.player.club.stats.work['bare:dancer'], 480);
    const privateFields = /"(?:cash|hiring|offers|fee|tips|club|quoteVersion|ledger)"\s*:/;
    assert.doesNotMatch(JSON.stringify(await session(host)), privateFields);
    assert(frames.length > 10);
    for (const frame of frames) assert.doesNotMatch(frame, privateFields);
    assert.deepEqual(errors, []);

    for (const name of [applicant, neighbor]) {
      const kick = btn(host, `Kick player ${name}`);
      await kick.click();
      await btn(host, 'Confirm kick').click();
      await kick.waitFor({ state: 'hidden' });
    }
  } finally {
    await browser.close();
  }
});
