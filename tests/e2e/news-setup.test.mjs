import assert from 'node:assert/strict';
import { test } from 'node:test';
import { closeWeeklyUpdates, localTurnNotice, openBrowser, screenshot } from './browser.mjs';
import {beginWeek,createMatch,projectPlayer,projectPublic} from '../../packages/game-core/index.ts';

const localEntry = process.env.FASTLANE_WEB_URL ?? 'http://127.0.0.1:5173/';
const lanOrigin = process.env.FASTLANE_LAN_URL;
const reporter = 'QA CBC Reporter';
const rival = 'QA CBC Rival';
const studio = 'Cry Blame Compensate News';
const btn = (scope, name) => scope.getByRole('button', { name, exact: typeof name === 'string' });

test('a rejected CBC tip uses the V1 private notice in every network mode', {timeout:40_000},async()=>{
  const browser = await openBrowser();
  try {
    const title = `Your Tip About ${rival}`;
    const detail = 'CBC found no grounds for the story.';
    for (const mode of ['simultaneous','turn-based','device-turns','turn-cast']) {
      const page = await browser.newPage({viewport:{width:390,height:844},isMobile:true,hasTouch:true});
      page.setDefaultTimeout(5_000);
      await page.addInitScript(() => {
        window.tipSounds = [];
        const NativeAudio = window.Audio;
        window.Audio = class extends NativeAudio {
          constructor(...args) {
            super(...args);
            this.addEventListener('playing', () => {
              if (!this.muted && /sfx_(nojob|news)/.test(this.currentSrc)) window.tipSounds.push(this.currentSrc);
            });
          }
        };
      });
      const state = beginWeek(createMatch({names:[reporter,rival],mode:mode === 'simultaneous' ? mode : 'turn-based',seed:42}));
      const player = {...projectPlayer(state,1),startedWeek:2,cbcNotices:[{title,detail}]};
      const game = {...projectPublic(state),week:2};
      const snapshot = {type:'snapshot',role:'player',mode,code:'CBC123',capacity:2,revision:1,
        serverTime:Date.now(),game,player,seat:1,seats:game.seats.map(seat=>({...seat,presence:'connected'}))};
      await page.route('**/api/session',route=>route.fulfill({json:{snapshot}}));
      await page.route('**/api/action',route=>{
        const {command} = route.request().postDataJSON();
        assert.equal(command.type,'dismissWeeklyNotice');
        assert.equal(command.notice,'cbc');
        return route.fulfill({json:{receipt:{ok:true},snapshot:{...snapshot,revision:2,
          player:{...player,dismissedWeeklyNotices:{cbc:true}}}}});
      });
      await page.routeWebSocket('**/live',()=>{});
      await page.goto(new URL('/network',localEntry).href);
      const notice = page.getByRole('complementary',{name:'CBC News',exact:true});
      for (const viewport of [{width:390,height:844},{width:1280,height:720}]) {
        await page.setViewportSize(viewport);
        await notice.locator('.weekly-notice-page').getByRole('heading',{name:title,exact:true}).waitFor();
        await notice.getByText(detail,{exact:true}).waitFor();
        await notice.getByRole('heading',{name:title,exact:true}).click();
        if (mode !== 'turn-cast') await page.waitForFunction(()=>window.tipSounds.length);
        assert.equal(await page.locator('.newspaper-reader').count(),0);
        const bounds = await notice.boundingBox();
        assert(bounds && bounds.x >= 0 && bounds.y >= 0 && bounds.x+bounds.width <= viewport.width &&
          bounds.y+bounds.height <= viewport.height,`Private result fits the ${mode} controller`);
      }
      const sounds = await page.evaluate(()=>window.tipSounds);
      assert.equal(sounds.length,mode === 'turn-cast' ? 0 : 1);
      if (sounds.length) assert.match(sounds[0],/sfx_nojob/);
      await closeWeeklyUpdates(page);
      await notice.waitFor({state:'hidden'});
      await page.close();
    }
  } finally {
    await browser.close();
  }
});

async function see(scope, text) {
  try {
    await scope.getByText(text, { exact: typeof text === 'string' }).first().waitFor();
  } catch (error) {
    const display = await scope.locator('main#board').count() ? scope.locator('main#board') : scope;
    throw Error(`Missing ${text}. Browser displayed ${(await display.innerText()).slice(0, 1600)}`, { cause: error });
  }
}

async function venue(page, name, district = 'Main Street') {
  for (const label of ['Dismiss personal updates', 'Close venue']) {
    const close = btn(page, label);
    if (await close.isVisible()) await close.click();
  }
  await page.getByRole('combobox', { name: 'Map view' }).selectOption({ label: district });
  await btn(page, name).click();
  const confirm = btn(page, 'Confirm trip');
  const shop = page.getByRole('region', { name: `${name} venue`, exact: true });
  await confirm.or(shop).first().waitFor();
  if (await confirm.isVisible()) await confirm.click();
  await shop.waitFor();
  const greeting = btn(shop, 'Dismiss greeting');
  if (await greeting.isVisible()) await greeting.click();
  return shop;
}

async function inspectSubmission(desk, id) {
  await desk.locator(`[data-news-action="${id}"]`).click();
  return desk.locator(`[data-news-submit="${id}"]`);
}

test('Consecutive market events give each week its own newspaper after handoff',async()=>{
  const browser = await openBrowser();
  try {
    const page = await browser.newPage({viewport:{width:390,height:844},isMobile:true,hasTouch:true,reducedMotion:'reduce'});
    page.setDefaultTimeout(6000);
    await page.goto(localEntry);
    await btn(page,'Play on one screen').tap();
    await page.locator('input[name="seed"]').fill('358');
    await btn(page,'Start game').tap();
    const paper = page.getByRole('dialog',{name:'CBC Town Edition'});
    for (let turn=0;turn<=4;turn++) {
      await btn(page,'Ready').tap();
      await closeWeeklyUpdates(page);
      if (turn === 2 || turn === 4) {
        await paper.waitFor();
        assert.match(await paper.innerText(),turn === 2 ? /market crash.*-7% through Week 2/is : /inflation.*\+6% through Week 3/is);
        await btn(paper,'Close newspaper').tap();
      } else assert.equal(await paper.count(),0);
      if (turn < 4) await btn(page,'End Week').tap();
    }
  } finally { await browser.close(); }
});

test('Local setup applies custom opening and goals, then ends via actual victory after CBC and study', { timeout: 80_000 }, async () => {
  const browser = await openBrowser({showActionTimes:true});
  try {
    const page = await browser.newPage({ viewport: { width: 1366, height: 768 }, reducedMotion: 'reduce',
      ignoreHTTPSErrors: new URL(localEntry).protocol === 'https:' });
    page.setDefaultTimeout(8_000);
    const errors = [];
    page.on('pageerror', error => errors.push(error.message));
    await page.goto(localEntry);
    await btn(page, 'Play on one screen').click();
    await page.getByRole('combobox', { name: 'Players', exact: true }).selectOption('2');
    await page.getByRole('textbox', { name: 'Player 1', exact: true }).fill(reporter);
    await page.getByRole('textbox', { name: 'Player 2', exact: true }).fill(rival);
    await page.locator('select[name="home"]').selectOption('gated');
    await page.getByLabel('Opening profile').selectOption('guided');
    await page.locator('input[name="startingCash"]').fill('1800');
    await page.locator('input[name="seed"]').fill('42');
    await page.getByText('Player 1 targets', { exact: true }).click();
    for (const key of ['money', 'comfort', 'education', 'career']) {
      await page.locator(`input[name="target-0-${key}"]`).fill('1');
    }
    await page.getByText('Player 2 targets', { exact: true }).click();
    for (const [index,key] of ['money', 'comfort', 'education', 'career'].entries()) {
      await page.locator(`input[name="target-1-${key}"]`).fill(String(91+index));
    }
    await btn(page, 'Start game').click();
    await btn(page, 'Ready').click();
    await see(page.locator('.hud'), '$1800.00');
    const apartment = await venue(page, 'Gated Community Apartments', 'Campus & Civic');
    await btn(apartment, 'My Belongings').waitFor();

    const desk = await venue(page, studio);
    assert.equal(await desk.locator('[data-news-action="cbcCorrection"]').count(),0);
    const hardship = await inspectSubmission(desk, 'cbcHardship');
    assert.equal(await hardship.innerText(),'Sell Story $18.00 · 1h');
    await see(page.locator('.hud'), '$1800.00');
    await hardship.click();
    assert.equal(await page.getByRole('dialog',{name:'Review CBC submission',exact:true}).count(),0);
    await see(desk, /CBC paid for your hardship interview/);
    await see(page.locator('.hud'), '$1818.00');
    assert(await hardship.isDisabled());
    await screenshot(page, 'news-hardship-local.png');

    const school = await venue(page, 'Bovine University', 'Campus & Civic');
    await btn(school.locator('.course-list'), 'Programming Fundamentals').click();
    for (const _ of [1, 2, 3]) {
      await btn(school, 'Study Programming Fundamentals').click();
    }
    await see(school.locator('.study-details'), 'Completed');
    await btn(page, 'End Week').click();
    await page.getByRole('heading', { name: `${reporter} wins!`, exact: true }).waitFor();
    const continuation = page.getByRole('region',{name:'Continue after a win',exact:true});
    await see(continuation,`Pass to ${rival}. Do you want to keep playing?`);
    assert(await btn(continuation,'Keep playing').isVisible());
    await btn(continuation,'Stop playing').click();
    const results = page.getByRole('region', { name: 'Match results', exact: true });
    await see(results, 'Final week 1');
    const scores = results.getByRole('table', { name: 'Final scores and targets', exact: true });
    assert.deepEqual(await scores.getByRole('columnheader').allTextContents(), ['Player','Money','Comfort','Education','Career']);
    const winner = scores.getByRole('row').filter({ has: page.getByRole('rowheader', { name: reporter, exact: true }) });
    const other = scores.getByRole('row').filter({ has: page.getByRole('rowheader', { name: rival, exact: true }) });
    const winnerScores = await winner.getByRole('cell').allTextContents();
    const otherScores = await other.getByRole('cell').allTextContents();
    assert(winnerScores.every(score => /^\d+(\.\d+)?\/1$/.test(score)));
    assert.deepEqual(winnerScores.slice(2), ['3/1','10/1']);
    assert.match(otherScores[0], /^\d+\/91$/);
    assert.match(otherScores[1], /^\d+(\.\d+)?\/92$/);
    assert.deepEqual(otherScores.slice(2), ['0/93','10/94']);
    assert.doesNotMatch(await scores.innerText(), /Cash|Hours|Ledger|Recap/i);
    assert.equal(await btn(page, 'End Week').count(), 0);
    assert.equal(await btn(page, 'Ready').count(), 0);
    const board = page.locator('main#board .map-viewport');
    assert(await board.isVisible());
    await screenshot(page, 'news-setup-victory.png');
    const restart = btn(results, 'New Game');
    const draft = page.getByRole('dialog',{ name:'New Game',exact:true });
    await restart.click();
    await draft.waitFor();
    assert.equal(await page.locator('[aria-label="Match results"]').evaluate(element=>element.inert || Boolean(element.closest('[inert]'))),true);
    await draft.getByRole('textbox',{ name:'Player 1',exact:true }).fill('Discarded CBC draft');
    await page.keyboard.press('Escape');
    await draft.waitFor({state:'hidden'});
    assert.equal(await restart.evaluate(element=>element === document.activeElement),true);
    assert.deepEqual(await winner.getByRole('cell').allTextContents(),winnerScores);
    await btn(results, 'Previous Week Recap').click();
    const recap = page.getByRole('dialog',{ name:'Previous Week Recap',exact:true });
    await recap.waitFor();
    await btn(recap,'Close Previous Week Recap').click();
    const phone = page.getByRole('dialog',{ name:'Phone',exact:true });
    if (await phone.isVisible()) await btn(phone,'Close Phone').click();
    await restart.click();
    assert.equal(await draft.getByRole('textbox',{ name:'Player 1',exact:true }).inputValue(),reporter);
    const nextPlayer = 'Fresh CBC Player';
    await draft.getByRole('textbox',{ name:'Player 1',exact:true }).fill(nextPlayer);
    await btn(draft,'Start game').click();
    await localTurnNotice(page, nextPlayer).waitFor();
    assert.equal(await results.count(),0);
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

function actionResponse(page, type) {
  return page.waitForResponse(response => new URL(response.url()).pathname === '/api/action' &&
    response.request().postDataJSON()?.command?.type === type);
}

test('Deployed CBC and setup keep submissions private while publishing one seeded headline', {
  timeout: 100_000,
  skip: !lanOrigin && 'Set FASTLANE_LAN_URL to the deployed LAN origin',
}, async () => {
  const browser = await openBrowser({showActionTimes:true});
  try {
    const baseURL = new URL(lanOrigin).origin;
    const options = { baseURL, ignoreHTTPSErrors: true, viewport: { width: 1366, height: 768 }, reducedMotion: 'reduce' };
    const [host, owner, other] = await Promise.all([0, 1, 2].map(() => browser.newPage(options)));
    const errors = [];
    const frames = [];
    for (const page of [host, owner, other]) {
      page.setDefaultTimeout(10_000);
      page.on('pageerror', error => errors.push(error.message));
    }
    host.on('websocket', socket => {
      if (new URL(socket.url()).pathname === '/live') socket.on('framereceived', ({ payload }) => frames.push(payload.toString()));
    });
    await host.goto(baseURL);
    await host.getByRole('link', { name: 'Play at the same time', exact: true }).click();
    await host.getByLabel('Player capacity').selectOption('2');
    await host.getByLabel('Opening profile').selectOption('guided');
    await host.locator('input[name="startingCash"]').fill('1800');
    const creation = host.waitForResponse(response => new URL(response.url()).pathname === '/api/rooms');
    await btn(host, 'Create room').click();
    const room = await creation;
    assert.equal(room.request().postDataJSON().startingCash, 180_000);
    const { snapshot: { code } } = await room.json();
    for (const [page, name] of [[owner, reporter], [other, rival]]) {
      await page.goto('/network');
      await page.getByLabel('Room code', { exact: true }).fill(code);
      await btn(page, 'Find room').click();
      await page.getByLabel('Player name', { exact: true }).fill(name);
      await page.getByText('Victory targets', { exact: true }).click();
      await page.locator('input[name="target-career"]').fill(name === reporter ? '45' : '70');
      const joining = page.waitForResponse(response => new URL(response.url()).pathname === '/api/join');
      await btn(page, 'Join room').click();
      const joined = await joining;
      assert.equal(joined.request().postDataJSON().targets.career, name === reporter ? 45 : 70);
      await see(page, 'Waiting for host to start');
    }
    await btn(host, 'Start game').click();
    await Promise.all([owner, other].map(page => see(page.locator('.hud'), '$1800.00')));

    const desk = await venue(owner, studio);
    const baseline = (await session(owner)).player;
    const hardship = await inspectSubmission(desk, 'cbcHardship');
    const hardshipResponse = actionResponse(owner, 'cbcHardship');
    await hardship.click();
    const receipt = await hardshipResponse;
    const finished = await receipt.json();
    assert.equal(finished.receipt.amount, 1800);
    assert.equal(finished.snapshot.player.cash, baseline.cash + 1800);
    assert.equal(finished.snapshot.player.minutes, baseline.minutes - 60);
    const retry = await owner.request.post('/api/action', { headers: { Origin: baseURL }, data: receipt.request().postDataJSON() });
    assert.deepEqual((await retry.json()).receipt, finished.receipt);
    assert.equal((await session(owner)).player.cash, finished.snapshot.player.cash);
    const tip = await inspectSubmission(desk, 'cbcTip');
    assert.match(await tip.innerText(),/\$45\.00.*1h/);
    await tip.click();
    await see(desk, /CBC paid \$45\.00 for your tip about Poutine Palace/);
    assert.equal((await session(other)).player.cash, 180_000);
    assert.doesNotMatch(await other.locator('main#board').textContent(), /hardship interview|paid \$45\.00/);

    await Promise.all([owner, other].map(page => btn(page, 'End Week').click()));
    const opening = owner.getByRole('dialog',{name:'Weekly updates',exact:true});
    await see(opening, /^Week 2/);
    assert.equal(await host.getByRole('heading',{name:'Main Street protest',exact:true}).count(),0);
    const privateNews = owner.getByRole('complementary',{name:'CBC News',exact:true});
    const dismissWeekend = btn(owner,'Dismiss weekend');
    await dismissWeekend.click();
    await see(privateNews, /Other news took priority. CBC passed on your tip/);
    await see(privateNews, /CBC Profiles QA CBC Reporter/);
    const hardshipArt = privateNews.getByRole('img');
    assert.match(await hardshipArt.getAttribute('src'),/cbc-hardship-/);
    await hardshipArt.evaluate(image=>image.decode());
    assert.equal(await host.getByRole('complementary',{name:'CBC News',exact:true}).count(),0);
    assert.equal(await other.getByRole('complementary',{name:'CBC News',exact:true}).count(),0);
    const beforeNewsReload = (await session(owner)).player;
    await owner.reload();
    await privateNews.or(dismissWeekend).waitFor();
    if (await dismissWeekend.isVisible()) await dismissWeekend.click();
    await see(privateNews,/CBC Profiles QA CBC Reporter/);
    const afterNewsReload = (await session(owner)).player;
    assert.deepEqual(afterNewsReload.cbcNotices,beforeNewsReload.cbcNotices);
    assert.equal(afterNewsReload.cash,beforeNewsReload.cash);
    await btn(privateNews,'Dismiss CBC News').click();
    await Promise.all([owner,other].map(page=>closeWeeklyUpdates(page)));
    await see(host, 'Main Street protest');
    const weekTwoDesk = await venue(owner, studio);
    const investigate = await inspectSubmission(weekTwoDesk, 'cbcRival');
    const choose = weekTwoDesk.locator('select[name="news-target"]');
    assert.equal(await choose.locator('option').count(), 2);
    assert(await investigate.isEnabled());
    const before = (await session(owner)).player;
    const premature = [];
    const detectPremature = request => {
      if (new URL(request.url()).pathname==='/api/action' && request.postDataJSON()?.command?.type==='cbcRival') premature.push(request);
    };
    owner.on('request',detectPremature);
    await investigate.click();
    const investigation = weekTwoDesk.locator('.press-desk-inspector.result');
    await investigation.getByText("Who's the story about?",{exact:true}).waitFor();
    assert.deepEqual(premature,[]);
    const same = (await session(owner)).player;
    assert.deepEqual([same.cash,same.minutes,same.version],[before.cash,before.minutes,before.version]);
    owner.off('request',detectPremature);
    await btn(investigation,'Close action result').click();
    await choose.selectOption({ label: rival });
    assert.equal(await investigate.innerText(),'Sell Story');
    assert.equal((await session(owner)).player.minutes,before.minutes);
    const rivalResponse = actionResponse(owner, 'cbcRival');
    await investigate.click();
    const accepted = await rivalResponse;
    const tipBody = await accepted.json();
    assert(tipBody.receipt.ok);
    assert.equal(tipBody.snapshot.player.minutes, before.minutes - 2400);
    assert.equal(tipBody.snapshot.player.cash, before.cash);
    const rivalReplay = await owner.request.post('/api/action',{headers:{Origin:baseURL},data:accepted.request().postDataJSON()});
    assert.deepEqual((await rivalReplay.json()).receipt,tipBody.receipt);
    assert.equal((await session(owner)).player.minutes,before.minutes-2400);

    await btn(host,'Close newspaper').click();
    await Promise.all([owner, other].map(page => btn(page, 'End Week').click()));
    await dismissWeekend.waitFor();
    await closeWeeklyUpdates(owner);
    const publicTitle = (await session(host)).game.town.news.title;
    assert.match(publicTitle,/QA CBC Rival/);
    assert.match(publicTitle,/Poutine Palace/);
    await see(host, publicTitle);
    const publicState = await session(host);
    assert.equal(publicState.game.town.news.title, publicTitle);
    assert(await host.locator('main#board .map-viewport').isVisible());
    const privateKeys = /"(?:cash|minutes|newsDesk|source|quoteVersion|hardshipPayout|target)"\s*:/;
    assert.doesNotMatch(JSON.stringify(publicState), privateKeys);
    assert(frames.some(frame => JSON.parse(frame).game?.town.news?.title === publicTitle));
    for (const frame of frames) assert.doesNotMatch(frame, privateKeys);
    await screenshot(host, 'news-lan-public-headline.png');
    assert.deepEqual(errors, []);
    for (const name of [reporter, rival]) {
      const kick = btn(host, `Kick player ${name}`);
      await kick.click();
      await btn(host, 'Confirm kick').click();
      await kick.waitFor({ state: 'hidden' });
    }
  } finally {
    await browser.close();
  }
});
