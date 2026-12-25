import assert from 'node:assert/strict';
import test from 'node:test';
import {openBrowser,closeWeeklyUpdates} from './browser.mjs';

const baseURL = process.env.FASTLANE_LAN_URL;
const options = {baseURL,ignoreHTTPSErrors:true,reducedMotion:'reduce'};
const button = (page,name) => page.getByRole('button',{name,exact:true});
const click = (page,name) => button(page,name).click();

test('Basic phone filters venues and leaves a clean second turn',{skip:!baseURL},async()=>{
  const browser = await openBrowser();
  try {
    const page = await browser.newPage({...options,viewport:{width:430,height:800}});
    page.setDefaultTimeout(12000);
    await page.goto('/');
    await click(page,'Play on one screen');
    await page.locator('[name=openingProfile]').selectOption('guided',{force:true});
    for (const [index,name] of ['Cedar','Maple'].entries()) {
      await page.getByRole('textbox',{name:'Player '+(index+1),exact:true}).fill(name);
    }
    await click(page,'Start game');
    await click(page,'Ready');
    await click(page,'Phone');
    await click(page,'Current Stats');
    await page.locator('.phone-workplace').click();
    // A straight horizontal route has a zero-height path bounding box.
    await page.locator('.portrait-route').waitFor();
    assert(await page.locator('.portrait-route path').evaluate(p=>p.getTotalLength()>0 && getComputedStyle(p).stroke!=='none'));
    await click(page,'Confirm trip');
    await page.locator('.public-routes').waitFor();
    assert(await page.locator('.public-routes [data-public-route]').evaluate(p=>p.getTotalLength()>0));
    await page.locator('.venue').waitFor();
    await click(page,'Close venue');
    for (const [category,id] of [['Food','dollar'],['Electronics','best']]) {
      await click(page,'Phone');
      assert.doesNotMatch(await page.locator('.phone').innerText(),/Job Applications|Game Menu|New Game/i);
      await click(page,'Go to');
      await page.locator('select[name="destination-category"]').selectOption(category);
      assert.equal(await page.locator('.phone-destinations [data-go="bank"]').count(),0);
      await page.locator('.phone-destinations [data-go="'+id+'"]').click();
      await click(page,'Confirm trip');
      await page.locator('.venue').waitFor();
      await click(page,'Close venue');
    }
    await click(page,'End Week');
    await page.getByText('Pass to Maple',{exact:true}).waitFor();
    await click(page,'Ready');
    await page.locator('.hud').getByText('Maple',{exact:true}).waitFor();
    assert.equal(await page.locator('.venue,.phone').count(),0);
  } finally { await browser.close(); }
});

test('TV lobby, rejoin permissions and active phone leave',{skip:!baseURL},async()=>{
  const browser = await openBrowser();
  try {
    const host = await (await browser.newContext(options)).newPage();
    const one = await browser.newPage({...options,viewport:{width:430,height:800},isMobile:true,hasTouch:true});
    const two = await browser.newPage(options);
    const post = (page,path,data)=>page.request.post(path,{headers:{Origin:new URL(baseURL).origin},data});
    const state = async page=>(await (await page.request.get('/api/session')).json()).snapshot;
    const {snapshot:{code}} = await (await post(host,'/api/rooms',{capacity:2,mode:'turn-cast',gameVersion:'2.3',openingProfile:'guided',initialScene:'protest'})).json();
    for (const [page,name] of [[one,'Cedar'],[two,'Maple']]) assert((await post(page,'/api/join',{code,name})).ok());
    assert((await post(host,'/api/host/display',{})).ok());
    const tv = await host.context().newPage();
    for (const page of [host,tv,one,two]) page.setDefaultTimeout(12000);
    await Promise.all([host.goto('/network'),one.goto('/network'),two.goto('/network'),tv.goto('/display')]);
    await tv.locator('html[data-grid][data-release="2.3"] .map-frame').waitFor();
    await click(host,'Start game');
    await click(one,'Close newspaper');
    await closeWeeklyUpdates(one);
    await click(tv,'TV controls');
    await click(host,'TV controls');
    assert.equal(await button(one,'Kick player Maple').count(),0);
    await click(tv,'Kick player Maple');
    await tv.getByLabel('Yes',{exact:true}).check();
    await click(tv,'Confirm kick');
    await button(tv,'Allow Maple to rejoin').waitFor();
    const seats = async()=> (await (await post(two,'/api/admission',{code})).json()).dropped.map(s=>s.id);
    assert.deepEqual(await seats(),[]);
    await click(tv,'Allow Maple to rejoin');
    async function claim(page,id,name) {
      await page.getByLabel('Room code',{exact:true}).fill(code);
      await click(page,'Find room');
      await click(page,'Seat '+id+' · '+name);
      await click(page,'Rejoin Seat '+id);
    }
    async function recover(page,id,name) {
      await page.goto('/network?menu=1');
      await claim(page,id,name);
      await button(tv,'Approve Seat '+id).waitFor();
      assert.equal(await button(page,'End Week').count(),0);
      await click(tv,'Approve Seat '+id);
      await button(tv,'Kick player '+name).waitFor();
    }
    for (const blocked of [true,false]) {
      if (!blocked) {
        await click(host,'Kick player Maple');
        assert(await host.getByLabel('No',{exact:true}).isChecked());
        await click(host,'Confirm kick');
        await button(tv,'Kick player Maple').waitFor({state:'hidden'});
        assert.deepEqual(await seats(),[2]);
      }
      await recover(two,2,'Maple');
    }
    await click(one,'Phone');
    await click(one,'Go to');
    await one.locator('.phone-destinations [data-go="dollar"]').click();
    await click(one,'Confirm trip');
    await click(one,'Close venue');
    const before = (await state(one)).player;
    assert.equal(before.location,'dollar');
    assert.equal(before.job,'poutine:crew');
    await click(one,'Phone');
    one.once('dialog',dialog=>dialog.dismiss());
    await click(one,'Leave Game');
    assert.deepEqual(await seats(),[]);
    one.once('dialog',dialog=>dialog.accept());
    await click(one,'Leave Game');
    await one.waitForURL('**/network?menu=1');
    assert.deepEqual(await seats(),[1]);
    const paused = await state(host);
    assert.equal(paused.game.active,1);
    assert.equal(paused.game.week,1);
    assert.equal(await button(two,'End Week').count(),0);
    await claim(one,1,'Cedar');
    await button(one,'End Week').waitFor();
    assert.equal((await state(one)).player.minutes,before.minutes);
    assert.deepEqual((await state(host)).pending,[]);
    await click(one,'Phone');
    one.once('dialog',dialog=>dialog.accept());
    await click(one,'Leave Game');
    await one.waitForURL('**/network?menu=1');
    const replacement = await browser.newPage(options);
    replacement.setDefaultTimeout(12000);
    await recover(replacement,1,'Cedar');
    await button(replacement,'End Week').waitFor();
    const after = (await state(replacement)).player;
    for (const key of ['location','job','cash','minutes','health','happiness']) assert.equal(after[key],before[key],key);
    assert.equal((await post(one,'/api/session/resume',{code})).status(),401);
    await click(replacement,'End Week');
    await replacement.locator('.week-start-panel,.newspaper-reader').first().waitFor();
    await closeWeeklyUpdates(replacement);
    if (await button(replacement,'Close newspaper').isVisible()) await click(replacement,'Close newspaper');
    await button(replacement,'End Week').waitFor();
    assert.equal((await state(replacement)).game.week,2);
    await click(replacement,'End Week');
    await closeWeeklyUpdates(two);
    const reset = await state(two);
    assert.equal(reset.game.week,2);
    assert.equal(reset.game.active,2);
    assert.equal(reset.player.job,'unemployed');
    assert.equal(reset.player.cash,200000);
    assert.equal(reset.player.minutes,3600);
    assert.equal(reset.player.location,reset.player.home);
  } finally { await browser.close(); }
});
