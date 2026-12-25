import {beginWeek,createMatch,projectPlayer,projectPublic} from '../../packages/game-core/index.ts';
import {initialDeliveryWallet} from '../../packages/game-core/delivery.ts';
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import { test } from 'node:test';
import { openBrowser } from './browser.mjs';

const localEntry = process.env.FASTLANE_WEB_URL ?? 'http://127.0.0.1:5173/';
const applicant = 'QA Job Applicant';
const neighbor = 'QA Job Neighbor';
const libraryName = 'Magic Bullet Book Repository';
const clubName = 'Bare Necessities Strip Club';
const btn = (scope, name) => scope.getByRole('button', { name, exact: typeof name === 'string' });
const dialog = (page, name) => page.getByRole('dialog', { name, exact: true });

test('Mobile club actions stay in view without role listings before and after paying cover', {timeout:45000}, async () => {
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
      assert(state.count>=2 && state.scroll===0 && !state.clipped.length,JSON.stringify(state));
    }
    for (const [width,height] of [[320,568],[390,695],[430,932],[568,320],[844,390]]) {
      await page.setViewportSize({width,height});
      await checkControls();
      assert.equal(await btn(club,'Club roles').count(),0);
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

test('Club and hiring reference records preserve the frozen V1 stage and core timings', async () => {
  const [club, hiring] = await Promise.all([
    readFile(new URL('../../reference/v1/fewsters-club.js', import.meta.url), 'utf8'),
    readFile(new URL('../../reference/v1/fewsters-hiring.js', import.meta.url), 'utf8'),
  ]);
  assert.match(club, /coverPrice:\s*5\b|cover:\s*5\b/);
  assert.match(club, /title:\s*'Dancer'/);
  assert.match(hiring, /officeTicks:4,onlineTicks:1,repositoryFee:5,delayMin:1,delayMax:3/);
});

test('Only the Employment Office lists openings, including Cracker Factory Big Wheel', { timeout: 90_000 }, async () => {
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

    const library = await visit(page,'Campus & Civic',libraryName);
    assert.equal(await btn(library,'Job Applications').count(),0);
    const office = await visit(page,'South End','Employment Office');
    const manager = 'Big Wheel at Cracker Factory';
    await btn(office,manager).click();
    await office.locator('.job-details').getByRole('heading',{name:'Big Wheel',exact:true}).waitFor();
    await btn(office,'Apply for '+manager).waitFor();
    assert.deepEqual(errors,[]);
  } finally { await browser.close(); }
});

test('A phone with a service plan hides applications and sees its dress warning at work',async()=>{
  const state = beginWeek(createMatch({names:[applicant,neighbor],mode:'turn-based',grid:true,seed:42}));
  const worker = state.seats[0];
  worker.location = 'poutine';
  worker.job = 'poutine:crew';
  worker.retail.clothes = {};
  worker.delivery = {...initialDeliveryWallet(),phone:{itemId:'fewster-smart',active:true,dueWeek:5,cracked:false,batteryDead:false,batteryDueWeek:null},packages:[]};
  const game = projectPublic(state);
  const player = projectPlayer(state,1);
  assert.equal(player.retail.clothes.some(c=>c.active),false);
  const snapshot = {type:'snapshot',role:'player',mode:'turn-cast',gameVersion:'2.3',code:'JOB123',capacity:2,revision:1,
    serverTime:Date.now(),game,seat:1,player,seats:game.seats.map(({id,name,portrait})=>({id,name,portrait,presence:'connected'}))};
  const browser = await openBrowser();
  try {
    const page = await browser.newPage({viewport:{width:390,height:844},hasTouch:true,isMobile:true});
    page.setDefaultTimeout(6000);
    await page.route('**/api/session',route=>route.fulfill({json:{snapshot}}));
    let cast;
    await page.routeWebSocket('**/live',socket=>socket.onMessage(data=>{
      const packet = JSON.parse(data);
      if (packet.type === 'cast-frame') cast = {...packet,seat:1,sequence:(cast?.sequence ?? 0)+1};
    }));
    await page.goto(new URL('/network',localEntry).href);
    await btn(page,'Phone').click();
    assert.equal(await btn(dialog(page,'Phone'),'Job Applications').count(),0);
    await btn(dialog(page,'Phone'),'Close Phone').click();
    await btn(page,'Poutine Palace').click();
    await page.getByText('You are not appropriately dressed for work.',{exact:true}).waitFor();
    await btn(page,'Work shift').waitFor();
    const tv = await browser.newPage({viewport:{width:1280,height:720}});
    tv.setDefaultTimeout(5000);
    const display = {...snapshot,role:'display',player:undefined,seat:undefined};
    await tv.route('**/api/display*',route=>route.fulfill({json:{snapshot:display,hostControls:false,cast}}));
    await tv.goto(new URL('/display',localEntry).href);
    await tv.frameLocator('iframe[data-turn-cast]').locator('.portrait .greeting')
      .getByText('You are not appropriately dressed for work.',{exact:true}).waitFor();
  } finally { await browser.close(); }
});
