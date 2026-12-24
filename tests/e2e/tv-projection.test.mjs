import assert from 'node:assert/strict';
import test from 'node:test';
import {openBrowser,screenshot} from './browser.mjs';

const entry = process.env.FASTLANE_LAN_URL;
const button = (page,name)=>page.getByRole('button',{name,exact:true});
const panel = page=>page.frameLocator('iframe[data-turn-cast]').locator('.phone-content');

test('V2.4 TV pages through a phone-sized list and retains it during controller suspension',{
  timeout:45_000,skip:!entry && 'Set FASTLANE_LAN_URL to a running FastLaneFamily server',
},async()=>{
  const browser = await openBrowser();
  try {
    const baseURL = new URL(entry).origin;
    const options = {baseURL,ignoreHTTPSErrors:true};
    const host = await (await browser.newContext(options)).newPage();
    const tv = await host.context().newPage();
    const phone = await browser.newPage({...options,isMobile:true,hasTouch:true,viewport:{width:430,height:1100}});
    const guest = await browser.newPage(options);
    for (const page of [host,tv,phone]) page.setDefaultTimeout(7000);
    const post = (page,path,data)=>page.request.post(path,{headers:{Origin:baseURL},data});
    const {snapshot:{code}} = await (await post(host,'/api/rooms',{
      gameVersion:'2.4',capacity:2,mode:'turn-cast',openingProfile:'guided',initialScene:'clear',seed:42,
    })).json();
    assert.equal((await post(phone,'/api/join',{code,name:'Cedar'})).status(),201);
    assert.equal((await post(guest,'/api/join',{code,name:'Maple'})).status(),201);
    assert((await post(host,'/api/host/display',{})).ok());
    let transport;
    await phone.routeWebSocket('**/live',socket=>{ transport = socket.connectToServer(); });
    await Promise.all([host.goto('/network'),tv.goto('/display'),phone.goto('/network'),guest.goto('/network')]);
    await button(host,'Start game').click();
    await button(phone,'Go Home').tap();
    const scene = tv.frameLocator('iframe[data-turn-cast]').locator('.apartment-scene');
    await scene.waitFor();
    const art = await scene.locator('.scenery-art').boundingBox();
    const controls = await scene.locator('.apartment-info').boundingBox();
    assert(art.width > controls.width && controls.x + controls.width <= art.x + 1);
    await screenshot(tv,'tv-apartment.png');
    await button(phone,'Close venue').tap();
    await phone.locator('.apartment-scene').waitFor({state:'detached'});
    await screenshot(phone,'v24-shortcuts.png');
    await button(phone,'Phone').tap();
    await button(phone,'Current Stats').tap();
    const stats = tv.frameLocator('iframe[data-turn-cast]').locator('.current-stats');
    await stats.waitFor();
    assert(await stats.locator('dt').first().evaluate(el=>parseFloat(getComputedStyle(el).fontSize)>=22));
    await screenshot(tv,'tv-stats.png');
    for (const [width,height] of [[844,390],[320,568],[430,1100]]) {
      await phone.setViewportSize({width,height});
      const box = await button(phone,'Close Current Stats').boundingBox();
      assert(box.x >= 0 && box.y >= 0 && box.x+box.width <= width && box.y+box.height <= height);
      await button(phone,'Close Current Stats').tap({trial:true});
    }
    await button(phone,'Close Current Stats').tap();
    await button(phone,'Close Phone').waitFor();
    // Exercise the production capture and projection with a deterministic, non-scrolling list.
    await phone.locator('.phone-content').evaluate(content=>{
      content.replaceChildren(...Array.from({length:28},(_,index)=>{
        const row = document.createElement('div');
        row.textContent = 'Line '+index;
        row.style.height = '1.25em';
        return row;
      }));
      if (content.scrollHeight > content.clientHeight) throw Error('Fixture must fit on phone');
    });
    for (const page of [host,tv]) await panel(page).getByText('Line 27').waitFor();
    assert(await panel(tv).evaluate(area=>area.scrollHeight > area.clientHeight));
    await tv.waitForFunction(()=>{
      const area = document.querySelector('iframe[data-turn-cast]').contentDocument.querySelector('.phone-content');
      return area && area.scrollTop > 0 && area.scrollTop + area.clientHeight >= area.scrollHeight - 1;
    },null,{timeout:15_000});
    await phone.context().setOffline(true);
    transport.close();
    await tv.waitForFunction(async()=> (await (await fetch('/api/display')).json()).cast === null);
    // Let the dedicated TV receive multiple no-frame polls, and the host its null packet.
    await tv.waitForTimeout(800);
    for (const page of [host,tv]) assert(await panel(page).getByText('Line 27').isVisible());
    await phone.context().setOffline(false);
    await button(phone,'Close Phone').tap();
    for (const page of [host,tv]) await panel(page).waitFor({state:'detached'});
  } finally {
    await browser.close();
  }
});
