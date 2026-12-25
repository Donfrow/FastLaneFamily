import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import { test } from 'node:test';
import { openRooms } from '../../apps/server/rooms.mjs';
import { beginWeek, jobs } from '../../packages/game-core/index.ts';
import { localTurnNotice, openBrowser, screenshot } from './browser.mjs';
import { openSeededLan } from './seeded-lan.mjs';

const localEntry = process.env.FASTLANE_WEB_URL ?? 'http://127.0.0.1:5173/';
const lanOrigin = process.env.FASTLANE_LAN_URL;
const ownerName = 'QA Rent Notice';
const otherName = 'QA Paid Ahead';
const home = 'Slum Lord Apartments';
const btn = (scope, name) => scope.getByRole('button', { name, exact: true });
const dialog = (page, name) => page.getByRole('dialog', { name, exact: true });
const notice = (page, name) => page.getByRole('complementary', { name, exact: true });
const weekend = page => notice(page, 'What You Did This Weekend');
const hours = page => notice(page, 'Hours Lost');
const rent = page => notice(page, 'Rent Is Due');

async function see(scope, text) {
  await scope.getByText(text, { exact: typeof text === 'string' }).first().waitFor();
}

async function HUD(page, name) {
  await see(page.locator('.hud'), name);
}

async function audioProbe(page) {
  await page.addInitScript(() => {
    const NativeAudio = window.Audio;
    window.qaStartCues = [];
    window.Audio = class extends NativeAudio {
      constructor(...args) {
        super(...args);
        this.addEventListener('playing', () => {
          const source = this.currentSrc || this.src;
          if (/\/(?:sfx_(?:rentdue|hourslost|nojob)|weekend)[.-]/i.test(source)) {
            window.qaStartCues.push({ source, duration: this.duration, loop: this.loop });
          }
        });
      }
    };
  });
}

async function cueBytes(page, cue) {
  const played = await page.waitForFunction(cue => window.qaStartCues.find(audio =>
    new RegExp('/sfx_' + cue + '[.-]').test(audio.source) && Number.isFinite(audio.duration) && audio.duration > 0 && !audio.loop), cue);
  const { source } = await played.jsonValue();
  const reply = await page.request.get(source);
  assert(reply.ok(), source);
  const frozen = new URL(`../../reference/v1/audio/actual/mp3/sfx_${cue}.mp3`, import.meta.url);
  assert.deepEqual(await reply.body(), await readFile(frozen));
}

async function artBytes(page, card, file) {
  const image = card.locator('img');
  await image.waitFor();
  await image.evaluate(element => element.decode());
  const reply = await page.request.get(new URL(await image.getAttribute('src'), page.url()).href);
  assert(reply.ok());
  assert.deepEqual(await reply.body(), await readFile(new URL(`../../reference/v1/location-art/${file}`, import.meta.url)));
}

async function fitsBoard(page, card) {
  const [board, viewport] = await visibleBoxes(page,'main#board','.week-start-panel');
  assert(viewport.x >= board.x - 1 && viewport.x + viewport.width <= board.x + board.width + 1);
  assert(viewport.y >= board.y - 1 && viewport.y + viewport.height <= board.y + board.height + 1);
  const dismiss = card.locator('header button');
  // Rotation can replace the card while the controller switches layouts.
  await dismiss.click({trial:true});
  assert(await dismiss.evaluate(button => {
    const rect = button.getBoundingClientRect();
    return button.contains(document.elementFromPoint(rect.x + rect.width / 2, rect.y + rect.height / 2));
  }), 'The dismiss control becomes directly tappable inside the scrollable notices');
}

async function visibleBoxes(page, first, second) {
  const boxes = await page.waitForFunction(([first,second])=>{
    const a = document.querySelector(first)?.getBoundingClientRect();
    const b = document.querySelector(second)?.getBoundingClientRect();
    return a?.width && a.height && b?.width && b.height ? [a.toJSON(),b.toJSON()] : null;
  },[first,second]);
  return boxes.jsonValue();
}

async function travel(page, district, destination, { keepGreeting = false } = {}) {
  if (await btn(page,'Map view').isVisible()) {
    await btn(page,'Map view').tap();
    await btn(dialog(page,'Map view'),district).tap();
  } else await page.getByRole('combobox', { name: 'Map view', exact: true }).selectOption({ label: district });
  await btn(page, destination).click();
  const venue = page.getByRole('region', { name: `${destination} venue`, exact: true });
  if (!await venue.isVisible()) {
    const plan = dialog(page, 'Travel review');
    await plan.getByRole('radio', { name: 'Walk', exact: true }).check();
    await btn(plan, 'Confirm trip').click();
  }
  await venue.waitFor();
  const greeting = btn(venue, 'Dismiss greeting');
  if (!keepGreeting && await greeting.isVisible()) await greeting.click();
  return venue;
}

async function buyCookie(page) {
  const shop = await travel(page, 'Retail Park', 'Budtenders');
  if (await btn(shop,'Category').isVisible()) {
    await btn(shop,'Category').tap();
    await btn(dialog(page,'Category'),'Edibles').tap();
  } else await btn(shop, 'Edibles').click();
  await shop.locator('[data-item="brent-magic-cookie"]').click();
  await btn(shop, "Buy Brent's Magic Cookie for $42.00").click();
  await see(shop, "Used Brent's Magic Cookie for $42.00.");
  await btn(shop, 'Close venue').click();
}

async function prepay(page) {
  const apartment = await travel(page, 'West End', home);
  await btn(apartment, 'Pay Rent').click();
  await btn(apartment.getByRole('complementary',{name:'Pay Rent',exact:true}), 'Pay rent in advance').click();
  const payment = dialog(page, 'Review advance rent');
  await see(payment, /\$960\.00/);
  await btn(payment, 'Confirm advance rent').click();
  await see(apartment, /Next rent:\s*Week 8/);
  await btn(apartment, 'Close venue').click();
}

async function pass(page, name) {
  await btn(page, 'End Week').click();
  await localTurnNotice(page, name).waitFor();
  for (const card of [weekend(page), hours(page), rent(page)]) assert.equal(await card.count(), 0);
  const board = await page.locator('main#board').textContent();
  assert.doesNotMatch(board, /Hours Lost|Rent Is Due|Overdue rent|Weekend spending|marijuana|\$960\.00/);
  assert.doesNotMatch(await page.evaluate(() => document.activeElement?.textContent ?? ''), /Dismiss (hours|rent|weekend)/);
  await btn(page, 'Ready').click();
}

async function afterWeekend(page, next) {
  await weekend(dialog(page,'Weekly updates')).waitFor();
  assert.equal(await page.getByRole('button',{name:/^(Start|Begin) Week$/}).count(),0);
  assert.equal(await next.count(),0);
  await btn(weekend(page), 'Dismiss weekend').click();
  await next.waitFor();
}

async function usualHunger(page) {
  await afterWeekend(page, hours(page));
  await see(hours(page), /lost (?:6h|6 hours).*eat enough/i);
}

async function finishHunger(page) {
  await btn(hours(page), 'Dismiss hours notice').click();
  const resume = btn(dialog(page,'CBC Town Edition'),'Close newspaper');
  await resume.or(page.locator('.hud')).waitFor();
  if (await resume.isVisible()) await resume.click();
  await HUD(page, '54h');
}

test('The last notice opens the town newspaper directly after a weekend and hours loss', async () => {
  const browser = await openBrowser();
  try {
    const page = await browser.newPage({viewport:{width:390,height:844},isMobile:true,hasTouch:true,reducedMotion:'reduce'});
    page.setDefaultTimeout(10_000);
    await page.goto(localEntry);
    await btn(page,'Play on one screen').tap();
    await page.getByLabel('Town seed',{exact:true}).fill('5');
    await btn(page,'Start game').tap();
    for (let seat=1; seat<=2; seat++) {
      await btn(page,'Ready').tap();
      await btn(page,'End Week').tap();
    }
    await btn(page,'Ready').tap();
    async function checkArtwork(card) {
      const image = card.locator('.turn-notice-story > img');
      await image.waitFor();
      await image.evaluate(img=>img.decode());
      for (const [width,height] of [[320,568],[568,320],[844,390],[390,844]]) {
        await page.setViewportSize({width,height});
        assert(await image.evaluate(img=>{
          const rect = img.getBoundingClientRect();
          const area = img.closest('.weekly-notice-page').getBoundingClientRect();
          return getComputedStyle(img).objectFit === 'contain' && rect.width > 0 && rect.height > 0 &&
            rect.top >= area.top-1 && rect.bottom <= area.bottom+1 &&
            rect.left >= area.left-1 && rect.right <= area.right+1;
        }),`Full artwork visible at ${width}x${height}`);
      }
    }
    await checkArtwork(weekend(page));
    await usualHunger(page);
    await checkArtwork(hours(page));
    const paper = dialog(page,'CBC Town Edition');
    assert.equal(await paper.count(),0);
    await btn(hours(page),'Dismiss hours notice').tap();
    await see(paper,'Main Street protest');
    await btn(paper,'Close newspaper').tap();
    await HUD(page,'54h');
  } finally {
    await browser.close();
  }
});

test('B060 the public headline follows the first Classic start gate and private notices stay with their players', { timeout: 80_000 }, async () => {
  const browser = await openBrowser({showActionTimes:true});
  try {
    const page = await browser.newPage({ viewport: { width: 1366, height: 768 }, ignoreHTTPSErrors: true, reducedMotion: 'reduce' });
    page.setDefaultTimeout(10000);
    const speaker = 'QA CBC Speaker';
    const neighbor = 'QA CBC Neighbor';
    const cbc = notice(page, 'CBC News');
    const gate = dialog(page, 'Weekly updates');
    const newspaper = dialog(page, 'CBC Town Edition');
    const board = page.locator('main#board');
    await page.goto(localEntry);
    await btn(page, 'Play on one screen').click();
    await page.getByRole('combobox', { name: 'Opening profile', exact: true }).selectOption('classic');
    await page.getByRole('textbox', { name: 'Player 1', exact: true }).fill(speaker);
    await page.getByRole('textbox', { name: 'Player 2', exact: true }).fill(neighbor);
    await page.getByLabel('Starting cash ($)', { exact: true }).fill('1800');
    await page.getByLabel('Town seed', { exact: true }).fill('5');
    await btn(page, 'Start game').click();
    await btn(page, 'Ready').click();
    const desk = await travel(page, 'Main Street', 'Cry Blame Compensate News', { keepGreeting: true });
    const speech = desk.locator('.greeting span');
    const entryGreeting = await speech.textContent();
    const remaining = async () => {
      const time = (await page.locator('.hud .stats').innerText()).match(/(?:Hours|Time left)\s*(?:(\d+)h)?\s*(?:(\d+)m)?/);
      assert(time);
      return 60 * Number(time[1] ?? 0) + Number(time[2] ?? 0);
    };
    const beforeInterview = await remaining();
    await desk.locator('[data-news-action="cbcHardship"]').click();
    const submit = desk.locator('[data-news-submit="cbcHardship"]');
    assert.equal(await submit.innerText(),'Sell Story $18.00 · 1h');
    await desk.locator('.press-desk-inspector').getByText(/Low Health or recent hardship can raise the payout/).waitFor();
    await HUD(page, '$1800.00');
    assert.equal(await remaining(), beforeInterview);
    await submit.click();
    await see(desk, /CBC paid for your hardship interview/);
    const frozenLine = 'We can pay for your time. Can we get a shot of you looking out the window?';
    const frozenNews = await readFile(new URL('../../reference/v1/fewsters-round.js', import.meta.url), 'utf8');
    assert(frozenNews.includes(frozenLine));
    await see(speech, frozenLine);
    assert.notEqual(entryGreeting, frozenLine);
    await HUD(page, '$1818.00');
    assert.equal(await remaining(), beforeInterview - 60);
    assert(await submit.isDisabled());
    await btn(desk, 'Close venue').click();

    const diner = await travel(page, 'Main Street', 'Poutine Palace');
    await diner.locator('[data-item="garden-poutine"]').click();
    await diner.getByRole('button',{name:/^Buy Garden Salad Poutine/}).click();
    await HUD(page, '1/1');
    await btn(page, 'End Week').click();
    await see(page, `Pass to ${neighbor}`);
    assert.doesNotMatch(await board.innerText(), /hardship interview|CBC Profiles|\$1818\.00/);
    await btn(page, 'Ready').click();
    await HUD(page, '$1800.00');

    async function briefing(name) {
      await btn(page, 'End Week').click();
      await localTurnNotice(page, name).waitFor();
      assert.doesNotMatch(await board.innerText(), /Main Street protest/);
      assert.doesNotMatch(await board.innerText(), /CBC Profiles|hardship interview|Hours Lost|Weekend spending/);
      await btn(page, 'Ready').click();
      await see(gate, `Week 2 - ${name}`);
      assert.equal(await btn(page, 'Phone').count(), 0);
      assert.equal(await newspaper.count(), 0);
    }

    await briefing(speaker);
    await afterWeekend(page, cbc);
    await see(cbc, `CBC Profiles ${speaker}`);
    assert.equal(await btn(gate, 'Start Week').count(),0);
    await see(cbc, /Nobody was moved|sent donations|harassed you on the street/i);
    const artwork = cbc.getByRole('img');
    assert.match(await artwork.getAttribute('src'),/cbc-hardship-/);
    await artwork.evaluate(image => image.decode());
    assert.equal(await hours(page).count(), 0);
    await btn(cbc, 'Dismiss CBC News').click();
    await gate.waitFor({state:'hidden'});
    await see(newspaper, 'Main Street protest');
    assert.equal(await btn(page, 'End Week').count(), 0);
    await btn(newspaper, 'Close newspaper').click();
    await HUD(page, '60h');

    await briefing(neighbor);
    assert.equal(await cbc.count(), 0);
    assert.doesNotMatch(await gate.innerText(), /CBC Profiles|hardship interview/);
    await afterWeekend(page, hours(page));
    await see(hours(page), /lost (?:6h|6 hours).*eat enough/i);
    await btn(hours(page), 'Dismiss hours notice').click();
    await HUD(page, '54h');
    assert.equal(await newspaper.count(), 0);
  } finally {
    await browser.close();
  }
});

test('B057 the same published employer story gives two tipsters different private decisions', { timeout: 80_000 }, async () => {
  const browser = await openBrowser();
  try {
    const page = await browser.newPage({ viewport: { width: 1366, height: 768 }, ignoreHTTPSErrors: true, reducedMotion: 'reduce' });
    page.setDefaultTimeout(10000);
    await audioProbe(page);
    const first = 'QA First Tipster';
    const second = 'QA Second Tipster';
    const cbc = notice(page, 'CBC News');
    const gate = dialog(page, 'Weekly updates');
    const newspaper = dialog(page, 'CBC Town Edition');
    const board = page.locator('main#board');
    const published = /CBC published your tip about Poutine Palace/i;
    const passed = /desk passed on your tip in a crowded week/i;
    await page.goto(localEntry);
    await btn(page, 'Play on one screen').click();
    await page.getByRole('textbox', { name: 'Player 1', exact: true }).fill(first);
    await page.getByRole('textbox', { name: 'Player 2', exact: true }).fill(second);
    await page.getByRole('combobox', { name: 'Opening profile', exact: true }).selectOption('guided');
    await page.getByLabel('Town seed', { exact: true }).fill('4');
    await btn(page, 'Start game').click();
    await btn(page, 'Ready').click();

    async function fileTip() {
      const desk = await travel(page, 'Main Street', 'Cry Blame Compensate News');
      await desk.locator('[data-news-submit="cbcTip"]').click();
      await see(desk, /CBC paid \$45\.00 for your tip about Poutine Palace/);
    }

    await fileTip();
    await pass(page, second);
    await fileTip();

    async function receive(name, opensWeek = false) {
      await btn(page, 'End Week').click();
      await localTurnNotice(page, name).waitFor();
      assert.doesNotMatch(await board.innerText(), /Poutine Palace.*Protests Erupt/);
      assert.doesNotMatch(await board.innerText(), published);
      assert.doesNotMatch(await board.innerText(), passed);
      await btn(page, 'Ready').click();
      await gate.waitFor();
      await afterWeekend(page, cbc);
      const privateText = await cbc.innerText();
      assert.notEqual(published.test(privateText), passed.test(privateText));
      assert.equal(await cbc.locator('li').count(), 1);
      assert.equal(await newspaper.count(), 0);
      if (passed.test(privateText)) await cueBytes(page,'nojob');
      await btn(cbc, 'Dismiss CBC News').click();
      await hours(page).waitFor();
      assert.equal(await newspaper.count(), 0);
      await btn(hours(page),'Dismiss hours notice').click();
      if (opensWeek) {
        await see(newspaper, /Poutine Palace.*Protests Erupt/);
        await btn(newspaper, 'Close newspaper').click();
      }
      await HUD(page, 'Week 2');
      return privateText;
    }

    const owner = await receive(first, true);
    const other = await receive(second);
    assert.notEqual(published.test(owner), published.test(other));
    assert.notEqual(passed.test(owner), passed.test(other));
  } finally {
    await browser.close();
  }
});

test('Frozen V1 describes end-of-week rent and separate applied hours losses', async () => {
  const [source, housing, stores] = await Promise.all([
    readFile(new URL('../../reference/v1/fewsters-turn-start.js', import.meta.url), 'utf8'),
    readFile(new URL('../../reference/v1/fewsters-housing.js', import.meta.url), 'utf8'),
    readFile(new URL('../../reference/v1/fewsters-shops.js', import.meta.url), 'utf8'),
  ]);
  assert.match(housing, /player\.week>=player\.rentDueWeek/);
  assert.match(source, /if \(state\.currentRentDebt\) lines\.push\(`Overdue rent/);
  assert.match(source, /Rent is collected at the end of this week/);
  assert.match(source, /lost \$\{duration\} this week \$\{reason\}/);
  assert.match(source, /still carries forward from earlier actions/);
  assert.match(source, /theme==='rent'\) playGameSound\('rentdue'\)/);
  assert.match(source, /theme==='hours'\) playGameSound\('hourslost'\)/);
  assert.match(stores, /id:'brent-magic-cookie'[^\r\n]+nextWeekTicks:60/);
});

test('Local start cards show applied hunger and store-item penalties, and only unpaid rent is announced', { timeout: 100_000 }, async () => {
  const browser = await openBrowser();
  try {
    const portrait = { width: 390, height: 844 };
    const landscape = { width: 844, height: 390 };
    const page = await browser.newPage({ viewport: portrait, hasTouch: true, isMobile: true,
      reducedMotion: 'reduce', ignoreHTTPSErrors: new URL(localEntry).protocol === 'https:' });
    const errors = [];
    page.setDefaultTimeout(10_000);
    page.on('pageerror', error => errors.push(error.message));
    await audioProbe(page);
    await page.goto(localEntry);
    await btn(page, 'Play on one screen').tap();
    await page.getByRole('textbox', { name: 'Player 1', exact: true }).fill(ownerName);
    await page.getByRole('textbox', { name: 'Player 2', exact: true }).fill(otherName);
    await btn(page, 'Start game').tap();
    await btn(page, 'Ready').tap();
    assert.equal(await hours(page).count(), 0);
    assert.equal(await rent(page).count(), 0);
    await buyCookie(page);
    await pass(page, otherName);
    await prepay(page);
    await pass(page, ownerName);
    await weekend(page).waitFor();
    assert.equal(await hours(page).count(), 0);
    await btn(weekend(page), 'Dismiss weekend').tap();
    await hours(page).waitFor();
    await see(hours(page), /lost (?:6h|6 hours).*eat enough/i);
    await see(hours(page), /lost (?:30h|30 hours).*marijuana/i);
    await artBytes(page, hours(page), 'hours-lost.png');
    await fitsBoard(page, hours(page));
    await page.setViewportSize(landscape);
    assert.deepEqual(await page.evaluate(() => ({ width: innerWidth, height: innerHeight })), landscape);
    await fitsBoard(page, hours(page));
    await see(hours(page), /lost (?:30h|30 hours).*marijuana/i);
    await screenshot(page, 'turn-start-hours-landscape.png');
    await cueBytes(page, 'hourslost');
    await btn(hours(page), 'Dismiss hours notice').tap();
    assert.equal(await hours(page).count(), 0);
    const resume = btn(dialog(page,'CBC Town Edition'),'Close newspaper');
    await resume.or(page.locator('.hud')).waitFor();
    if (await resume.isVisible()) await resume.tap();
    await HUD(page, '24h');
    await pass(page, otherName);
    await usualHunger(page);
    assert.equal(await hours(page).getByText(/marijuana/i).count(), 0);
    await finishHunger(page);

    await pass(page, ownerName);
    await usualHunger(page);
    await finishHunger(page);
    await HUD(page, 'Week 3');
    assert.equal(await rent(page).count(), 0);
    await pass(page, otherName);
    await usualHunger(page);
    await finishHunger(page);
    await HUD(page, 'Week 3');
    assert.equal(await rent(page).count(), 0);
    await pass(page, ownerName);
    await btn(weekend(page), 'Dismiss weekend').tap();
    await rent(page).waitFor();
    await see(rent(page), home);
    await see(rent(page), /Rent due\s*\$960\.00/);
    await see(rent(page), 'Rent is collected at the end of this week.');
    assert.equal(await rent(page).getByText(/Overdue rent/).count(), 0);
    await artBytes(page, rent(page), 'slum-apartments-exterior-vga.png');
    await page.setViewportSize(portrait);
    assert.deepEqual(await page.evaluate(() => ({ width: innerWidth, height: innerHeight })), portrait);
    await fitsBoard(page, rent(page));
    await screenshot(page, 'turn-start-rent-portrait.png');
    await cueBytes(page, 'rentdue');
    await btn(rent(page), 'Dismiss rent notice').tap();
    assert.equal(await rent(page).count(), 0);
    await see(hours(page), /lost (?:6h|6 hours).*eat enough/i);
    await finishHunger(page);
    await HUD(page, 'Week 4');
    await HUD(page, '$1879.19');
    await pass(page, otherName);
    await usualHunger(page);
    await finishHunger(page);
    await HUD(page, 'Week 4');
    await HUD(page, '$966.04');
    assert.equal(await rent(page).count(), 0);
    assert.deepEqual(errors, []);
  } finally {
    await browser.close();
  }
});

async function session(page) {
  const reply = await page.request.get('/api/session');
  assert.equal(reply.status(), 200);
  return (await reply.json()).snapshot;
}

test('weekly notices fit the map and stay closed across venues, a return home, and reload',{
  timeout:55_000,skip:!lanOrigin && 'Set FASTLANE_LAN_URL to a running game',
},async()=>{
  const browser = await openBrowser();
  try {
    const baseURL = new URL(lanOrigin).origin;
    const options = {baseURL,ignoreHTTPSErrors:true,reducedMotion:'reduce'};
    const host = await browser.newPage(options);
    const headers = {Origin:baseURL};
    const portrait = {width:390,height:844};
    for (const openingProfile of ['fresh','classic']) {
      const player = await browser.newPage({...options,viewport:portrait,isMobile:true,hasTouch:true});
      const created = await host.request.post('/api/rooms',{headers,data:{capacity:1,openingProfile}});
      assert.equal(created.status(),201);
      const {snapshot:{code}} = await created.json();
      assert((await player.request.post('/api/join',{headers,data:{code,name:'Weekly map notices'}})).ok());
      await player.goto('/network');
      assert((await host.request.post('/api/host/start',{headers,data:{code}})).ok());
      await btn(player,'End Week').click();
      const overlay = dialog(player,'Weekly updates');
      await overlay.waitFor();
      await see(weekend(overlay), 'What You Did This Weekend');
      assert.equal(await hours(overlay).count(),0);
      const dismiss = btn(weekend(player),'Dismiss weekend');
      for (const viewport of [portrait,{width:844,height:390},{width:1366,height:768}]) {
        await player.setViewportSize(viewport);
        const [art,notices] = await visibleBoxes(player,'.map-frame','.week-start-panel');
        assert(Math.abs(art.x + art.width/2 - notices.x - notices.width/2) < 2,`Notices are centered horizontally at ${viewport.width}px`);
        assert(Math.abs(art.y + art.height/2 - notices.y - notices.height/2) < 2,`Notices are centered vertically at ${viewport.height}px`);
        await fitsBoard(player,weekend(player));
        assert(await dismiss.isVisible());
      }
      await dismiss.click();
      await weekend(player).waitFor({state:'detached'});
      await see(hours(overlay), /lost (?:6h|6 hours).*eat enough/i);
      assert(await hours(overlay).locator('.weekly-notice-page').isVisible());
      const openingLosses = (await session(player)).player.turnStartHours;
      await player.reload();
      await hours(player).waitFor();
      assert.equal(await weekend(player).count(),0,'The skipped weekend window stays dismissed after reload');
      await finishHunger(player);
      for (const [district,destination] of [['West End','Pawn Again'],['Main Street','Poutine Palace'],['West End',home]]) {
        const venue = await travel(player,district,destination);
        await btn(venue,'Close venue').click();
        await venue.waitFor({state:'detached'});
        assert.equal(await player.locator('.private-notices').count(),0,`Opening notices stay closed after leaving ${destination}`);
      }
      assert.deepEqual((await session(player)).player.turnStartHours,openingLosses);
      await player.reload();
      await HUD(player,'Week 2');
      assert.equal(await player.locator('.private-notices').count(),0,'Reloading mid-turn keeps all opening notices closed');
      await player.close();
    }
  } finally {
    await browser.close();
  }
});

function ending(page) {
  return page.waitForResponse(reply => new URL(reply.url()).pathname === '/api/action' &&
    reply.request().postDataJSON()?.command?.type === 'endWeek');
}

test('CBC dismissal settles in the saved room and exposes two recovery weeks only on the affected controller', { timeout: 50_000 }, async () => {
  const now = Date.now();
  const rooms = openRooms(':memory:', {changed:()=>{},grace:30_000,briefing:300});
  const {room,token:hostToken} = rooms.create({capacity:2,mode:'simultaneous',seed:42,cbcPenalty:'high'},now);
  const tokens = ['QA CBC Recovery','QA CBC Neighbor'].map(name=>{
    const {seat,token} = rooms.join(room,name,undefined,now);
    rooms.setPresence(room,seat,true,now);
    return token;
  });
  rooms.start(room,now);
  room.match = beginWeek(room.match);
  room.briefingUntil = null;
  const affected = room.match.seats[0];
  const {id,venue,title,tier,hourly} = jobs[affected.job];
  assert.deepEqual([id,tier],['poutine:crew',1]);
  // Only seed the pending investigation. The room settles dismissal, penalty and notices after real End Week commands.
  affected.newsDesk = {actionWeek:0,used:[],notices:[],tierBlockedThrough:{},rivalFollowUp:{
    week:2,confirmed:true,job:{id,venue,title,tier,hourly,version:room.match.hireSerials?.[id] ?? 0},
  }};
  const authority = await openSeededLan(room);
  let browser;
  try {
    browser = await openBrowser();
    const frames = [[],[],[]];
    const [owner,peer,host] = await Promise.all([...tokens,hostToken].map(async (token,index)=>{
      const page = await browser.newPage({baseURL:authority.baseURL,viewport:{width:1366,height:768},reducedMotion:'reduce'});
      page.setDefaultTimeout(8_000);
      if (index !== 0) page.on('websocket',socket=>{
        if (new URL(socket.url()).pathname === '/live') socket.on('framereceived',({payload})=>frames[index].push(payload.toString()));
      });
      await page.context().addCookies([{url:authority.baseURL,name:'flf_session',value:`${room.code}.${token}`,httpOnly:true}]);
      await page.goto('/network');
      return page;
    }));
    await Promise.all([owner,peer].map(page=>btn(page,'End Week').waitFor()));
    const before = (await session(owner)).player;
    assert.equal(before.job,id);
    assert.deepEqual(before.cbcNotices,[]);
    await Promise.all([owner,peer].map(async page=>{
      const posted = ending(page);
      await btn(page,'End Week').click();
      assert((await (await posted).json()).receipt.ok);
    }));
    await Promise.all([owner,peer].map(page=>weekend(page).waitFor()));

    const cbc = notice(owner,'CBC News');
    const report = 'Fallout From the CBC Report';
    const recovery = 'Weeks to Recovery: 2';
    await afterWeekend(owner, cbc);
    await see(cbc,report);
    await see(cbc,'You lost your Crew Member job at Poutine Palace.');
    const settled = (await session(owner)).player;
    assert.equal(settled.job,'unemployed');
    assert.equal(settled.dismissedWeek,2);
    assert.equal(settled.cbcNotices.find(entry=>entry.title === report)?.recoveryWeeks,2);
    assert.equal(await cbc.getByText(/Weeks to Recovery/).count(),0);

    const expectPrivate = async () => {
      const privateFields = /Fallout From the CBC Report|Weeks to Recovery|recoveryWeeks|lost your Crew Member job/;
      for (const page of [peer,host]) {
        assert.doesNotMatch(await page.locator('main#board').textContent(),privateFields);
        assert.doesNotMatch(JSON.stringify(await session(page)),privateFields);
      }
      for (const audience of [frames[1],frames[2]]) {
        assert(audience.length > 0,'Expected live authority updates');
        assert(audience.every(frame=>!privateFields.test(frame)));
      }
    };
    await expectPrivate();

    // The phone is unavailable during updates. Reopen the same pending card with the device preference enabled.
    await owner.evaluate(()=>{
      const key = 'flf-presentation';
      localStorage.setItem(key,JSON.stringify({...JSON.parse(localStorage.getItem(key) ?? '{}'),showComprehensiveInfo:true}));
    });
    await owner.reload();
    await see(cbc,recovery);
    assert.deepEqual((await session(owner)).player,settled);
    await expectPrivate();
  } finally {
    try { await browser?.close(); } finally { await authority.close(); }
  }
});

async function assertHungerProjection(page) {
  const { player } = await session(page);
  assert.equal(player.minutes, 3240);
  assert.equal(player.turnStartHours.carryover, 0);
  assert.deepEqual(player.turnStartHours.losses.map(loss => loss.minutes), [360]);
  assert.match(player.turnStartHours.losses[0].reason, /eat enough/i);
  return player;
}

test('Published LAN keeps rent and hours private, reloads the same loss, and bills at settlement once', {
  timeout: 100_000,
  skip: !lanOrigin && 'Set FASTLANE_LAN_URL to the deployed LAN origin',
}, async () => {
  const browser = await openBrowser({showStatInfo:true});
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
    const created = host.waitForResponse(response => new URL(response.url()).pathname === '/api/rooms');
    await btn(host, 'Create room').click();
    const { snapshot: { code } } = await (await created).json();
    for (const [page, name] of [[owner, ownerName], [guest, otherName]]) {
      await page.goto('/network');
      await page.getByLabel('Room code', { exact: true }).fill(code);
      await btn(page, 'Find room').click();
      await page.getByLabel('Player name', { exact: true }).fill(name);
      await btn(page, 'Join room').click();
      await see(page, 'Waiting for host to start');
    }
    await btn(host, 'Start game').click();
    await Promise.all([owner, guest].map(page => btn(page, 'End Week').waitFor()));
    assert.equal(await hours(owner).count(), 0);
    assert.equal(await rent(owner).count(), 0);
    await prepay(guest);
    assert.equal((await session(guest)).player.housing.dueWeek, 8);

    await Promise.all([owner, guest].map(page => btn(page, 'End Week').click()));
    await usualHunger(owner);
    await usualHunger(guest);
    const original = await assertHungerProjection(owner);
    await btn(hours(owner), 'Dismiss hours notice').click();
    await hours(owner).waitFor({ state: 'hidden' });
    await hours(guest).waitFor();
    await finishHunger(guest);
    const phone = owner.getByRole('dialog',{name:'Phone',exact:true});
    const settings = owner.getByRole('dialog',{name:'Game Settings',exact:true});
    await btn(owner,'Phone').click();
    await btn(phone,'Game Settings').click();
    await settings.getByRole('checkbox',{name:'Show stat info',exact:true}).uncheck();
    await btn(settings,'Back to Phone').click();
    await btn(phone,'Close Phone').click();
    assert.equal(await hours(owner).count(),0,'Device settings rerender keeps a dismissed notice closed');
    assert.equal(await owner.locator('.hud-progress').count(),0);
    const afterSettings = (await session(owner)).player;
    assert.equal(afterSettings.cash,original.cash);
    assert.equal(afterSettings.minutes,original.minutes);
    assert.equal(afterSettings.version,original.version);
    assert.deepEqual(afterSettings.ledger,original.ledger);
    await owner.reload();
    await HUD(owner,'Week 2');
    assert.equal(await weekend(owner).count(),0);
    assert.equal(await hours(owner).count(),0);
    assert.equal(await owner.locator('.hud-progress').count(),0);
    const resumed = await assertHungerProjection(owner);
    assert.equal(resumed.cash, original.cash);
    assert.deepEqual(resumed.turnStartHours, original.turnStartHours);

    for (const week of [2, 3]) {
      if (week === 3) await Promise.all([owner, guest].map(async page => {
        await usualHunger(page);
        await finishHunger(page);
      }));
      await Promise.all([owner, guest].map(page => HUD(page, `Week ${week}`)));
      assert.equal(await rent(owner).count(), 0);
      await Promise.all([owner, guest].map(page => btn(page, 'End Week').click()));
    }

    await usualHunger(guest);
    await finishHunger(guest);
    const bill = rent(owner);
    await btn(weekend(owner), 'Dismiss weekend').click();
    await see(bill, /Rent due\s*\$960\.00/);
    assert.equal(await rent(guest).count(), 0);
    assert.equal(await rent(host).count(), 0);
    assert.equal(await hours(host).count(), 0);
    const before = (await session(owner)).player;
    assert.equal(before.cash, 192_119);
    assert.equal(before.housing.dueWeek, 4);
    assert.equal(before.housing.currentDebt, 0);
    assert.equal(before.recap.housing.rentPaid, 0);
    assert.equal((await session(guest)).player.cash, 96_604);
    await owner.reload();
    await see(bill, /Rent due\s*\$960\.00/);
    assert.equal(await weekend(owner).count(),0);
    await assertHungerProjection(owner);
    assert.equal((await session(owner)).player.cash, before.cash);
    await btn(bill, 'Dismiss rent notice').click();
    await bill.waitFor({ state: 'hidden' });
    await hours(owner).waitFor();
    await owner.reload();
    await hours(owner).waitFor();
    assert.equal(await bill.count(),0);
    assert.equal((await session(owner)).player.cash, before.cash);

    await finishHunger(owner);
    const activeSettlement = ending(owner);
    await btn(owner, 'End Week').click();
    const settledReply = await activeSettlement;
    const settled = await settledReply.json();
    assert(settled.receipt.ok && settled.receipt.settled);
    assert.equal((await session(guest)).game.week, 4);
    const billed = (await session(owner)).player;
    assert.equal(billed.cash, before.cash - 96_000);
    assert.equal(billed.recap.housing.rentPaid, 96_000);
    assert.equal(billed.housing.dueWeek, 8);
    const duplicate = await owner.request.post('/api/action', {
      headers: { Origin: baseURL }, data: settledReply.request().postDataJSON(),
    });
    assert.deepEqual((await duplicate.json()).receipt, settled.receipt);
    assert.equal((await session(owner)).player.cash, billed.cash);
    await btn(guest, 'End Week').click();
    await weekend(guest).waitFor();
    const prepaidSeat = (await session(guest)).player;
    assert.equal(prepaidSeat.recap.housing.rentPaid, 0);
    assert.equal(prepaidSeat.housing.dueWeek, 8);
    const privateFields = /"(?:housing|turnStartHours|dismissedWeeklyNotices|weeklyNoticesClosed|rentDue|rentPaid|carryover|minutes|cash)"\s*:/;
    assert.doesNotMatch(JSON.stringify(await session(host)), privateFields);
    assert(frames.length > 15);
    for (const frame of frames) assert.doesNotMatch(frame, privateFields);
    assert.deepEqual(await host.evaluate(() => window.qaStartCues), []);
    assert.deepEqual(errors, []);

    for (const name of [ownerName, otherName]) {
      const kick = btn(host, `Kick player ${name}`);
      await kick.click();
      await btn(host, 'Confirm kick').click();
      await kick.waitFor({ state: 'hidden' });
    }
  } finally {
    await browser.close();
  }
});
