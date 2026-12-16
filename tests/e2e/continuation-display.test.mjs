import assert from 'node:assert/strict';
import test from 'node:test';
import {openBrowser} from './browser.mjs';

const entry=process.env.FASTLANE_LAN_URL;
const options={timeout:70_000,skip:!entry && 'Set FASTLANE_LAN_URL to the compiled LAN stage'};
const button=(page,name)=>page.getByRole('button',{name,exact:true});
const actor=(page,id)=>page.locator(`.room-roster [data-seat="${id}"]`);
const label=(page,id)=>actor(page,id).locator('[data-public-seat-status]');
const secretFields=/"(?:cash|minutes|ledger|recap|quoteVersion|pending|token)"\s*:/;

async function runRoom(callback,names=['Display Cedar','Display Maple']) {
  const browser=await openBrowser();
  const contexts=[];
  const baseURL=new URL(entry).origin;
  const headers={Origin:baseURL};
  async function newPage(viewport={width:1280,height:720}) {
    const context=await browser.newContext({baseURL,viewport,ignoreHTTPSErrors:true,reducedMotion:'reduce'});
    contexts.push(context);
    const page=await context.newPage();
    page.setDefaultTimeout(14_000);
    return page;
  }
  let host;
  try {
    host=await newPage();
    const create=await host.request.post('/api/rooms',{headers,data:{capacity:names.length,mode:'simultaneous',seed:42}});
    assert.equal(create.status(),201);
    const {snapshot:{code}}=await create.json();
    const players=await Promise.all(names.map(async(name)=>{
      const page=await newPage();
      const join=await page.request.post('/api/join',{headers,data:{code,name}});
      assert.equal(join.status(),201);
      await page.goto('/network');
      return page;
    }));
    await host.goto('/network');
    await button(host,'Enable TV display').click();
    await host.getByRole('link',{name:'Open TV display',exact:true}).waitFor();
    const tv=await newPage();
    const grant=(await host.context().cookies()).filter(cookie=>cookie.name==='flf_display');
    assert.equal(grant.length,1);
    await tv.context().addCookies(grant);
    await tv.goto('/display');
    await tv.getByRole('heading',{name:`Room ${code}`,exact:true}).waitFor();
    await button(host,'Start game').click();
    await Promise.all(players.map(page=>button(page,'End Week').waitFor()));
    await callback({host,tv,players,headers,code,newPage});
  } finally {
    try {
      if (host) for (const name of names) {
        const kick=button(host,'Kick player '+name);
        if (await kick.isVisible()) {
          await kick.click();
          await button(host,'Confirm kick').click();
          await kick.waitFor({state:'hidden'});
        }
      }
    } finally {
      await Promise.allSettled(contexts.map(context=>context.close()));
      await browser.close();
    }
  }
}

async function status(page,id,text,timeout=20_000) {
  const row=label(page,id);
  await row.filter({hasText:text}).waitFor({timeout});
  assert.equal(await row.textContent(),text);
}

async function snapshot(page,url='/api/display') {
  const response=await page.request.get(url);
  assert.equal(response.status(),200);
  return (await response.json()).snapshot;
}

test('D001 a finished player can rejoin after leaving the room lookup open during disconnect',options,async()=>{
  await runRoom(async({host,tv,players:[owner,peer],code})=>{
    await button(owner,'End Week').click();
    await status(tv,1,'Finished · Connected');
    const returning = await owner.context().newPage();
    await returning.goto('/network?menu=1');
    await returning.getByRole('textbox',{name:'Room code'}).fill(code);
    await button(returning,'Find room').click();
    await returning.getByText('No dropped seats are available.',{exact:true}).waitFor();
    await owner.close();
    await Promise.all([status(host,1,'Finished · Disconnected'),status(tv,1,'Finished · Disconnected')]);
    await Promise.all([status(host,2,'Playing · Connected'),status(tv,2,'Playing · Connected')]);
    const [display,moderator]=await Promise.all([snapshot(tv),snapshot(host,'/api/session')]);
    assert.equal(display.revision,moderator.revision);
    assert.equal(display.game.week,1);
    assert.equal(display.game.seats[0].phase,'finished');
    assert.equal(display.seats[0].presence,'dropped');
    assert(await button(peer,'End Week').isEnabled());
    await button(returning,'Seat 1 · Display Cedar').click();
    await button(returning,'Rejoin Seat 1').click();
    await returning.getByText('You’re connected. Your week is complete.',{exact:true}).waitFor();
    await status(tv,1,'Finished · Connected');
    assert.equal(await button(returning,'End Week').count(),0);
    await button(peer,'End Week').click();
    await returning.locator('.hud').getByText('Week 2',{exact:true}).waitFor();
  });
});

test('D002 the clean display distinguishes live, recovering, and recovered unfinished seats',options,async()=>{
  await runRoom(async({host,tv,players:[owner]})=>{
    await status(tv,1,'Playing · Connected');
    const context=owner.context();
    await owner.close();
    await Promise.all([status(host,1,'Playing · Recovering'),status(tv,1,'Playing · Recovering')]);
    const lost=await snapshot(tv);
    assert.equal(lost.seats[0].presence,'recovering');
    const returned=await context.newPage();
    await returned.goto('/network');
    await button(returned,'End Week').waitFor();
    await Promise.all([status(host,1,'Playing · Connected'),status(tv,1,'Playing · Connected')]);
    const recovered=await snapshot(tv);
    assert(recovered.revision>lost.revision);
    assert.equal(recovered.game.week,lost.game.week);
    assert.doesNotMatch(JSON.stringify(recovered),secretFields);
  });
});

test('D003 a transient HTTP outage keeps the TV map and catches up to settled travel',options,async()=>{
  await runRoom(async({tv,players:[owner],code})=>{
    await status(tv,1,'Playing · Connected');
    let attempts=0;
    const fail=route=>{
      attempts++;
      return route.fulfill({status:503,json:{error:'Transient staged gateway outage'}});
    };
    await tv.route('**/api/display',fail);
    await tv.waitForResponse(reply=>reply.url().endsWith('/api/display') && reply.status()===503);
    assert(await tv.getByRole('heading',{name:`Room ${code}`,exact:true}).isVisible());
    assert(await tv.locator('.map-frame [data-pawn="1"]').isVisible());
    await owner.getByRole('combobox',{name:'Map view'}).selectOption({label:'Main Street'});
    await button(owner,'Poutine Palace').click();
    await button(owner,'Confirm trip').click();
    await owner.getByRole('region',{name:'Poutine Palace venue',exact:true}).waitFor();
    assert(attempts>1);
    assert(await tv.getByRole('heading',{name:`Room ${code}`,exact:true}).isVisible());
    await tv.unroute('**/api/display',fail);
    await actor(tv,1).locator('[data-public-location]').getByText('Poutine Palace',{exact:true}).waitFor();
    assert.equal((await snapshot(tv)).game.seats[0].location,'poutine');
  });
});

test('D004 superseding TV access clears the old roster and allows the newly authorized view only',options,async()=>{
  await runRoom(async({host,tv,players:[owner],headers,code})=>{
    const old=await snapshot(tv);
    assert.equal(old.code,code);
    await owner.getByRole('combobox',{name:'Map view'}).selectOption({label:'City Map'});
    await button(owner,'Fulfillment Centre #4').click();
    const review=owner.getByRole('dialog',{name:'Travel review',exact:true});
    await review.getByRole('radio',{name:'Walk',exact:true}).check();
    await button(review,'Confirm trip').click();
    await actor(tv,1).locator('[data-public-travel]').waitFor();
    assert.equal((await host.request.post('/api/host/display',{headers,data:{}})).status(),200);
    await tv.getByText('Open the TV display from the host controls.',{exact:true}).waitFor();
    assert.equal(await tv.locator('.room-roster').count(),0);
    assert.equal(await tv.locator('[data-pawn]').count(),0);
    assert.equal(await tv.locator('[data-public-travel]').count(),0);
    assert.equal((await tv.request.get('/api/display')).status(),403);
    await runRoom(async({host:nextHost,code:nextCode})=>{
      assert.notEqual(nextCode,code);
      const current=(await nextHost.context().cookies()).filter(cookie=>cookie.name==='flf_display');
      await tv.context().addCookies(current);
      await tv.getByRole('heading',{name:`Room ${nextCode}`,exact:true}).waitFor();
      await actor(tv,1).getByText('Display Birch',{exact:true}).waitFor();
      assert.doesNotMatch(await tv.locator('.room-roster').innerText(),/Display Cedar|Display Maple/);
      assert.equal((await snapshot(tv)).role,'display');
      assert.equal((await tv.request.get('/api/session')).status(),401);
      assert.equal(await tv.getByRole('button').count(),0);
    },['Display Birch']);
  });
});

test('D005 six long identities and dual status fit the 720p roster while the city remains visible',options,async()=>{
  const names=Array.from({length:6},(_,i)=>`Display Seat ${i+1} Long Name`);
  await runRoom(async({tv})=>{
    await status(tv,6,'Playing · Connected');
    const pawns=tv.locator('.map-frame [data-pawn]');
    await pawns.last().waitFor();
    assert.deepEqual((await pawns.evaluateAll(markers=>markers.map(marker=>Number(marker.dataset.pawn)))).sort(),[1,2,3,4,5,6]);
    for (const pawn of await pawns.all()) assert(await pawn.isVisible());
    const roster=tv.getByRole('region',{name:'Players',exact:true});
    const geometry=await roster.evaluate(list=>({height:list.clientHeight,scroll:list.scrollHeight,
      names:[...list.querySelectorAll('strong')].map(n=>n.textContent),
      positions:[...list.querySelectorAll('[data-public-location]')].map(n=>n.textContent)}));
    assert.deepEqual(geometry.names,names);
    assert.equal(geometry.positions.length,6);
    assert(geometry.positions.every(place=>/Slum Lord/.test(place)));
    assert(geometry.scroll<=geometry.height+1,`Roster scroll ${geometry.scroll} exceeds ${geometry.height}`);
    const map=await tv.locator('.map-frame').boundingBox();
    const panel=await roster.boundingBox();
    assert(map && panel && panel.width<map.width/2);
    assert(panel.y>=0 && panel.y+panel.height<=720);
  },names);
});
