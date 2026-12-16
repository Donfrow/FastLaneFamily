import assert from 'node:assert/strict';
import test from 'node:test';
import {openBrowser} from './browser.mjs';
import {travelQuote} from '../../packages/game-core/index.ts';

const entry = process.env.FASTLANE_LAN_URL;
const button = (scope,name)=>scope.getByRole('button',{name,exact:true});
const names = ['Privacy Cedar','Privacy Maple'];
const privateKeys = /"(?:player|cash|minutes|bank|holdings|quoteVersion|careerPlanJob|planTarget|scheduledMove|ledger|receipt|education|hiring)"\s*:/;
const privateWords = /Junior Programmer|Hired as Box Folder|Garden Salad Poutine|Rental terms|\$1[,.]?300\.00|\$105\.00/;

async function snapshot(page,path='/api/session') {
  const response = await page.request.get(path);
  assert(response.ok(), path);
  return (await response.json()).snapshot;
}

test('host and read-only TV keep private career, holdings, lease, purchase and employment out of all surfaces',{
  timeout:95_000,skip:!entry && 'Set FASTLANE_LAN_URL to a running FastLaneFamily server',
},async()=>{
  const browser = await openBrowser();
  let host;
  try {
    const baseURL = new URL(entry).origin;
    const options = {baseURL,ignoreHTTPSErrors:true,viewport:{width:1366,height:768}};
    const [controller,peer,tv] = await Promise.all([browser.newPage(options),browser.newPage(options),browser.newPage(options)]);
    host = await browser.newPage(options);
    const frames = [];
    host.on('websocket',socket=>socket.on('framereceived',({payload})=>frames.push(String(payload))));
    for (const page of [host,tv]) {
      await page.addInitScript(()=>{
        const NativeAudio = window.Audio;
        window.qaPublicAudio = [];
        window.Audio = class extends NativeAudio {
          constructor(...args) {
            super(...args);
            this.addEventListener('playing',()=>window.qaPublicAudio.push(this.currentSrc || this.src));
          }
        };
      });
    }
    await host.goto('/');
    await host.getByRole('link',{name:'Play at the same time',exact:true}).click();
    await host.getByLabel('Player capacity').selectOption('2');
    const created = host.waitForResponse(response=>new URL(response.url()).pathname==='/api/rooms');
    await button(host,'Create room').click();
    const {code} = (await (await created).json()).snapshot;
    await button(host,'Enable TV display').click();
    const display = host.context().waitForEvent('page');
    await host.getByRole('link',{name:'Open TV display',exact:true}).click();
    const popup = await display;
    await popup.getByRole('heading',{name:`Room ${code}`,exact:true}).waitFor();
    await tv.context().addCookies((await host.context().cookies()).filter(cookie=>cookie.name==='flf_display'));
    await tv.goto('/display');
    await tv.getByRole('heading',{name:`Room ${code}`,exact:true}).waitFor();
    await popup.close();
    await Promise.all([[controller,names[0]],[peer,names[1]]].map(async([page,name])=>{
      await page.goto('/network');
      await page.getByLabel('Room code',{exact:true}).fill(code);
      await button(page,'Find room').click();
      await page.getByLabel('Player name',{exact:true}).fill(name);
      await button(page,'Join room').click();
      await page.getByText('Waiting for host to start',{exact:true}).waitFor();
    }));
    await button(host,'Start game').click();
    await button(controller,'End Week').waitFor();

    let serial = 0;
    async function command(type,fields={}) {
      const current = await snapshot(controller);
      const response = await controller.request.post('/api/action',{headers:{Origin:baseURL},data:{command:{
        id:`privacy-${++serial}`,type,seat:current.seat,week:current.game.week,quoteVersion:current.player.version,...fields,
      }}});
      const result = await response.json();
      assert(response.ok(),`${type}: ${response.status()} ${result.error ?? ''}`);
      assert(result.receipt.ok, result.receipt.message);
      return result;
    }
    async function go(destination) {
      const current = await snapshot(controller);
      const quote = travelQuote(current.player,current.game.town,destination,'rideshare');
      const started = await command('travel',{destination,mode:quote.mode,quoteVersion:quote.version});
      assert(started.snapshot.player.trip);
      await controller.locator(`.venue[data-venue="${destination}"]`).waitFor();
      assert.equal((await snapshot(controller)).player.location,destination);
    }

    await go('poutine');
    await command('buy',{item:'garden-poutine'});
    await go('employment');
    await command('careerPlan',{job:'techno:junior'});
    const opening = (await snapshot(controller)).player.career.offers.find(offer=>offer.id==='box-factory:folder');
    const hired = await command('applyJob',{job:'box-factory:folder',vacancyVersion:opening.version});
    assert(hired.receipt.hired);
    await go('bank');
    const bought = await command('buyShares',{ticker:'WALY',quantity:3});
    assert.equal(bought.receipt.amount,10500);
    await go('gated');
    const lease = await command('scheduleLease',{home:'gated'});
    assert.equal(lease.receipt.amount,130000);
    await tv.locator('[data-pawn][title="Privacy Cedar"]').waitFor();

    async function verifyPublic() {
      assert.equal((await tv.request.get('/api/session')).status(),401);
      for (const [page,path] of [[host,'/api/session'],[tv,'/api/display']]) {
        assert.doesNotMatch(JSON.stringify(await snapshot(page,path)),privateKeys);
        assert.doesNotMatch(await page.locator('#board').textContent(),privateWords);
        assert.doesNotMatch((await page.evaluate(()=>window.qaPublicAudio)).join(' '),/poutinepalace|employmentoffice|sfx_buy|sfx_gotjob|bank-|gatedcommunity/);
      }
    }
    await verifyPublic();
    const framesBefore = frames.length;
    await Promise.all([host.reload(),tv.reload(),controller.reload()]);
    await host.getByRole('button',{name:'Kick player Privacy Cedar',exact:true}).waitFor();
    await tv.getByRole('heading',{name:`Room ${code}`,exact:true}).waitFor();
    const restored = (await snapshot(controller)).player;
    assert.equal(restored.cash,lease.snapshot.player.cash);
    assert.equal(restored.career.planTarget.id,'techno:junior');
    assert.equal(restored.bank.stocks.find(({ticker})=>ticker==='WALY').basis,10500);
    assert.equal(restored.job,'box-factory:folder');
    assert.deepEqual(restored.housing,lease.snapshot.player.housing);
    await verifyPublic();
    await host.waitForFunction(()=>document.querySelector('.host-world'));
    assert(frames.length>framesBefore);
    for (const frame of frames) {
      assert.doesNotMatch(frame,privateKeys);
      assert.doesNotMatch(frame,privateWords);
    }
  } finally {
    try {
      if (host) for (const name of names) {
        const kick = button(host,`Kick player ${name}`);
        if (await kick.isVisible()) {
          await kick.click();
          await button(host,'Confirm kick').click();
        }
      }
    } finally {
      await browser.close();
    }
  }
});
