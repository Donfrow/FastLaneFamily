import assert from 'node:assert/strict';
import {holdLegacyRedirect} from './legacy-redirect.mjs';
import {readFile} from 'node:fs/promises';
import test from 'node:test';
import {openBrowser} from './browser.mjs';

const lanOrigin = process.env.FASTLANE_LAN_URL;
const button = (scope,name) => scope.getByRole('button',{name,exact:true});

test('the downloaded host secret restores control exactly once and stays out of the TV feed', {
  timeout: 60_000,
  skip: !lanOrigin && 'Set FASTLANE_LAN_URL to the published LAN entry',
}, async () => {
  const browser = await openBrowser();
  let manager;
  let started = false;
  const baseURL = new URL(lanOrigin).origin;
  const options = {baseURL,ignoreHTTPSErrors:true,viewport:{width:1366,height:768}};
  try {
    const host = await browser.newPage(options);
    const owner = await browser.newPage(options);
    const replacement = await browser.newPage(options);
    const retry = await browser.newPage(options);
    manager = host;
    await host.goto('/');
    await host.getByRole('link',{name:'Play at the same time',exact:true}).click();
    await host.getByLabel('Player capacity').selectOption('1');
    await host.getByLabel('Opening profile').selectOption('guided');
    const created = host.waitForResponse(response=>new URL(response.url()).pathname === '/api/rooms');
    await button(host,'Create room').click();
    const {snapshot:{code}} = await (await created).json();
    const downloading = host.waitForEvent('download');
    await button(host,'Download host recovery secret').click();
    const download = await downloading;
    assert.equal(download.suggestedFilename(),`FastLaneFamily-host-${code}.txt`);
    const [downloadCode,secret] = (await readFile(await download.path(),'utf8')).trim().split(/\r?\n/);
    assert.equal(downloadCode,code);
    assert(/^[A-Za-z0-9_-]{43}$/.test(secret),'The file contains a valid recovery token.');
    await button(host,'Download host recovery secret').waitFor({state:'hidden'});

    await owner.goto('/network');
    await owner.getByLabel('Room code',{exact:true}).fill(code);
    await button(owner,'Find room').click();
    await owner.getByLabel('Player name',{exact:true}).fill('QA Recovery Controller');
    await button(owner,'Join room').click();
    await owner.getByText('Waiting for host to start',{exact:true}).waitFor();
    await button(host,'Start game').click();
    started = true;
    await button(owner,'End Week').waitFor();
    await button(host,'Enable TV display').click();
    const popup = host.context().waitForEvent('page');
    await host.getByRole('link',{name:'Open TV display',exact:true}).click();
    const tv = await popup;
    await tv.getByRole('heading',{name:`Room ${code}`,exact:true}).waitFor();
    await button(owner,'End Week').click();
    await owner.locator('.hud').getByText('Week 2',{exact:true}).waitFor();
    for (const name of ['Dismiss weekend','Dismiss hours notice']) {
      const dismiss = button(owner,name);
      if (await dismiss.isVisible()) await dismiss.click();
    }
    const controllerView = async()=> (await (await owner.request.get('/api/session')).json()).snapshot;
    const startWeek = await controllerView();
    assert.match(startWeek.game.town.news.title,/Main Street protest/i);
    await owner.getByRole('combobox',{name:'Map view',exact:true}).selectOption({label:'City Map'});
    await button(owner,'Wallymart').click();
    const travel = owner.getByRole('dialog',{name:'Travel review',exact:true});
    await travel.getByRole('radio',{name:'Rideshare',exact:true}).check();
    await button(travel,'Confirm trip').click();
    await button(owner,'Interrupt trip').waitFor();
    await holdLegacyRedirect(owner,'poutine');
    const redirect = owner.getByRole('dialog',{name:'Review redirect',exact:true});
    await redirect.waitFor();
    const heldRoute = (await controllerView()).player.trip;
    assert.equal(heldRoute.hold.quote.destination,'poutine');

    const recover = async page => {
      await page.goto('/network');
      await button(page,'Recover a host').click();
      await page.getByLabel('Room code',{exact:true}).fill(code);
      await page.getByLabel('Recovery secret',{exact:true}).evaluate((input,value)=>{ input.value = value; },secret);
      const reply = page.waitForResponse(response=>new URL(response.url()).pathname === '/api/host/recover');
      await button(page,'Recover host').click();
      return reply;
    };
    assert.equal((await recover(replacement)).status(),200);
    manager = replacement;
    const kick = button(replacement,'Kick player QA Recovery Controller');
    await kick.waitFor();
    await host.getByText('Host controls moved to another browser.',{exact:true}).waitFor();
    assert.equal((await host.request.get('/api/session')).status(),401);
    assert.equal((await recover(retry)).status(),403);
    await retry.getByText(/invalid or has already been used/).waitFor();
    assert(!replacement.url().includes(secret));
    assert(!retry.url().includes(secret));
    const display = await tv.request.get('/api/display');
    assert.equal(display.status(),200);
    const publicState = await display.text();
    assert(JSON.parse(publicState).snapshot.game.seats.some(seat=>seat.trip?.hold));
    assert.match(publicState,/Main Street protest/i);
    assert(!publicState.includes(secret));
    assert.doesNotMatch(publicState,/"(?:recoverySecret|cash|minutes|receipt)"\s*:/);
    assert.equal(await tv.getByRole('button').count(),0);
    await tv.getByText('QA Recovery Controller',{exact:true}).waitFor();
    assert.deepEqual((await controllerView()).player.trip.hold,heldRoute.hold);
    await kick.click();
    const moderation = replacement.getByRole('dialog',{name:'Kick player',exact:true});
    await moderation.getByText(/QA Recovery Controller/).first().waitFor();
    await button(moderation,'Cancel').click();
    await button(redirect,'Cancel redirect').click();
    await owner.getByRole('region',{name:'Wallymart venue',exact:true}).waitFor();
    const arrival = (await controllerView()).player;
    assert.equal(arrival.cash,startWeek.player.cash-heldRoute.fare);
    assert.equal(arrival.minutes,startWeek.player.minutes-heldRoute.minutes);
  } finally {
    try {
      if (started && manager) {
        const response = await manager.request.get('/api/session');
        if (response.ok()) {
          const {snapshot} = await response.json();
          for (const seat of snapshot.seats) {
            const kick = await manager.request.post('/api/host/kick',{
              headers:{Origin:baseURL},data:{seat:seat.id,week:snapshot.game.week},
            });
            assert(kick.ok());
          }
        }
      }
    } finally {
      await browser.close();
    }
  }
});
