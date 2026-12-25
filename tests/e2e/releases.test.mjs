import assert from 'node:assert/strict';
import test from 'node:test';
import {openBrowser,screenshot} from './browser.mjs';

const origin = process.env.FASTLANE_LAN_URL;
const home = process.env.FASTLANE_WEB_URL ?? origin ?? 'http://127.0.0.1:5173/';
const button = (page,name)=>page.getByRole('button',{name,exact:true});
const version = page=>page.locator('select[name="gameVersion"]');
const release = (page,value)=>page.locator('html[data-release="'+value+'"]').waitFor();

test('V2 is opt-in and cancelling Leave Game keeps the active game on V2',async()=>{
  const browser = await openBrowser();
  try {
    const page = await browser.newPage();
    page.setDefaultTimeout(6000);
    await page.goto(home);
    await button(page,'Play on one screen').click();
    assert.equal(await version(page).inputValue(),'2.4');
    await version(page).selectOption('2');
    await page.getByLabel('Players',{exact:true}).selectOption({label:'3'});
    assert.equal(await version(page).inputValue(),'2');
    await button(page,'Start game').click();
    await release(page,'2');
    await button(page,'Ready').click();
    await button(page,'Phone').click();
    assert.equal(await button(page,'New Game').count(),0);
    page.once('dialog',dialog=>dialog.dismiss());
    await button(page,'Leave Game').click();
    await release(page,'2');
    page.once('dialog',dialog=>dialog.accept());
    await button(page,'Leave Game').click();
    await button(page,'Play on one screen').click();
    assert.equal(await version(page).inputValue(),'2.4');
  } finally { await browser.close(); }
});

test('V2.1 city lot centers, landscape actions and nested keyboard navigation',async()=>{
  const browser = await openBrowser();
  try {
    const page = await browser.newPage({viewport:{width:360,height:800},isMobile:true,hasTouch:true});
    page.setDefaultTimeout(6000);
    await page.goto(home);
    await button(page,'Play on one screen').tap();
    await button(page,'Game version').tap();
    await button(page,'V2.1').tap();
    for (const label of ['Start game','Ready','Show City Map']) await button(page,label).tap();
    const city = page.locator('.map-frame[data-map=city]');
    await city.waitFor();
    for (const [width,height] of [[320,568],[360,800],[390,844],[430,932],[844,390]]) {
      await page.setViewportSize({width,height});
      await city.waitFor();
      const lots = city.locator('.destination');
      assert.equal(await lots.count(),34);
      assert.deepEqual(await lots.evaluateAll(items=>items.filter(el=>{
        const r=el.getBoundingClientRect();
        return !el.contains(document.elementFromPoint(r.x+r.width/2,r.y+r.height/2));
      }).map(el=>el.ariaLabel)),[],String(width));
      assert(await page.locator('.map-shortcut:visible').evaluateAll(items=>items.length===6 && items.every(el=>el.offsetWidth>=44 && el.offsetHeight>=44)),String(width));
      if (width < height) {
        const map = await city.boundingBox();
        const shortcuts = await page.locator('.map-shortcuts').boundingBox();
        assert(shortcuts.y >= map.y + map.height-1);
        for (const label of ['Destination','End Week']) {
          const box = await button(page,label).boundingBox();
          assert(box.y+box.height <= height && box.height>=44,label);
        }
      }
    }
    await button(page,'Hide actions').tap();
    assert(await button(page,'End Week').isVisible());
    await button(page,'Actions').tap();
    for (const id of ['bulk','hernias-lumber']) {
      await city.locator('[data-go="'+id+'"]').tap();
      const review = page.getByRole('dialog',{name:'Travel review'});
      await button(review,'Map view').tap();
      const focus = ()=>page.evaluate(()=>document.activeElement.textContent);
      const first = await focus();
      await page.keyboard.press('Tab');
      assert.notEqual(await focus(),first);
      await page.keyboard.press('Shift+Tab');
      assert.equal(await focus(),first);
      await page.keyboard.press('Escape');
      assert(await button(review,'Map view').evaluate(el=>document.activeElement===el));
      await page.keyboard.press('Escape');
      await review.waitFor({state:'hidden'});
    }
  } finally { await browser.close(); }
});

test('Portrait shopping and private handoff on a small phone',async()=>{
  const browser = await openBrowser();
  try {
    const page = await browser.newPage({viewport:{width:320,height:568},isMobile:true,hasTouch:true,reducedMotion:'reduce'});
    page.setDefaultTimeout(7000);
    await page.goto(home);
    await button(page,'Play on one screen').tap();
    await page.getByLabel('Player 2',{exact:true}).fill('River');
    for (const label of ['Start game','Ready','Dollarish','Confirm trip']) await button(page,label).tap();
    const shop = page.locator('.retail-venue');
    await shop.waitFor();
    if (await button(page,'Dismiss greeting').isVisible()) await button(page,'Dismiss greeting').tap();
    await shop.locator('[data-buy-item="dollar-beans"]').tap();
    const receipt = shop.locator('.purchase');
    await receipt.waitFor();
    assert.match(await receipt.innerText(),/Beans and Rocks/);
    const speech = shop.locator('.portrait > .greeting');
    const metrics = await speech.evaluate(node=>{
      const box = node.getBoundingClientRect();
      const venue = node.closest('.venue').getBoundingClientRect();
      const face = node.parentElement.getBoundingClientRect();
      const tail = getComputedStyle(node,'::before');
      // The pointer tip is at 70% of its polygon. Dollarish speaks at row 59.5 of 128.
      const pointer = box.top + node.clientTop + parseFloat(tail.top) + parseFloat(tail.height)*.7;
      const mouth = face.top + node.parentElement.clientHeight * 59.5 / 128;
      const close = node.querySelector('.close');
      const r = close.getBoundingClientRect();
      return {
        font:parseFloat(getComputedStyle(node.querySelector('span')).fontSize),
        aligned:tail.content !== 'none' && Math.abs(pointer-mouth)<=2,
        fits:box.left>=venue.left && box.right<=face.left && box.top>=venue.top && box.bottom<=venue.bottom,
        dismiss:r.width>=44 && r.height>=44 && close.contains(document.elementFromPoint(r.x+r.width/2,r.y+r.height/2)),
      };
    });
    assert(metrics.font>=15 && metrics.aligned && metrics.fits && metrics.dismiss,JSON.stringify(metrics));
    await button(shop,'Dismiss greeting').tap();
    await speech.waitFor({state:'hidden'});
    await button(shop,'Close venue').tap();
    await button(page,'End Week').tap();
    await button(page,'Ready').waitFor();
    const handoff = await page.locator('body').innerText();
    assert.match(handoff,/River/);
    assert.doesNotMatch(handoff,/Beans and Rocks/);
    await button(page,'Ready').tap();
    await button(page,'End Week').waitFor();
  } finally { await browser.close(); }
});

test('V2.4 turn TV can follow a portrait player and return to the full city',{
  skip:!origin,timeout:40000,
},async()=>{
  const browser = await openBrowser();
  try {
    const options = {baseURL:origin,ignoreHTTPSErrors:true};
    const tv = await browser.newPage({...options,viewport:{width:1920,height:1080}});
    tv.setDefaultTimeout(9000);
    async function post(page,path,data) {
      const res = await page.request.post('/api/'+path,{headers:{Origin:new URL(origin).origin},data});
      assert(res.ok(),path);
      return res.json();
    }
    const {snapshot:{code}} = await post(tv,'rooms',{mode:'turn-cast',capacity:2,gameVersion:'2.4'});
    const players = [];
    for (const name of ['Cedar','Maple']) {
      const p = await browser.newPage({...options,viewport:{width:390,height:844},hasTouch:true,isMobile:true});
      p.setDefaultTimeout(10000);
      await post(p,'join',{name,code});
      await p.goto('/network');
      await p.getByText('Waiting for host to start',{exact:true}).waitFor();
      players.push(p);
    }
    await post(tv,'host/display',{code});
    await tv.goto('/display');
    await post(tv,'host/start',{code});
    await button(players[0],'End Week').waitFor();
    await button(tv,'TV controls').click();
    await tv.locator('[data-tv-option=follow]').check();
    await tv.locator('[data-tv-option=district]').check();
    await tv.locator('.map-frame[data-map=west]').waitFor();
    await tv.locator('[data-tv-option=district]').uncheck();
    await tv.locator('.map-frame[data-map=city]').waitFor();
    await tv.keyboard.press('Escape');
    await button(players[0],'Dollarish').tap();
    await tv.frameLocator('iframe[data-turn-cast]').getByRole('dialog',{name:'Travel review'}).waitFor();
    await button(players[0],'Cancel').tap();
    await button(players[0],'End Week').tap();
    await button(players[1],'End Week').waitFor();
    await tv.locator('.tv-active-turn strong').filter({hasText:'Maple'}).waitFor();
  } finally { await browser.close(); }
});

test('Network creation defaults, explicit V2, reloading a player and opening the TV',{
  skip:!origin,timeout:60000,
},async()=>{
  const browser = await openBrowser();
  try {
    const options = {baseURL:origin,ignoreHTTPSErrors:true,viewport:{width:1920,height:1080}};
    const headers = {Origin:new URL(origin).origin};
    const host = await (await browser.newContext(options)).newPage();
    host.setDefaultTimeout(6500);
    for (const mode of ['turns','tv-turns','device-turns','together']) {
      await host.goto('/network?menu=1&play='+mode);
      assert.equal(await version(host).inputValue(),'2.4');
    }
    for (const selected of ['2','2.1','2.2','2.3','2.4']) {
      await host.goto('/network?menu=1&play=together');
      if (selected!=='2.4') await version(host).selectOption(selected);
      const response = host.waitForResponse(r=>r.url().endsWith('/api/rooms'));
      await button(host,'Create room').click();
      const {snapshot} = await (await response).json();
      assert.equal(snapshot.gameVersion,selected);
      await release(host,selected);
      const {code} = snapshot;
      const player = await browser.newPage(options);
      const joined = await player.request.post('/api/join',{headers,data:{code,name:'Cedar',gameVersion:selected==='2'?'2.1':'2'}});
      assert.equal((await joined.json()).snapshot.gameVersion,selected);
      await player.goto('/network');
      await player.getByText(/Waiting for host to start/).waitFor();
      await release(player,selected);
      await player.reload();
      await player.getByText(/Waiting for host to start/).waitFor();
      await release(player,selected);
      assert((await host.request.post('/api/host/display',{headers,data:{code}})).ok());
      const tv = await host.context().newPage();
      await tv.goto('/display');
      await button(tv,'TV controls').click();
      await release(tv,selected);
      const scale = tv.locator('[data-tv-option="scale"]');
      assert.equal(await scale.count(),selected==='2'?0:1);
      if (selected==='2.1') {
        await scale.selectOption({label:'Extra Large'});
        await tv.locator('[data-tv-option="reduced"]').check();
        assert.equal(await scale.inputValue(),'Extra Large');
        assert.equal(await tv.locator('[data-tv-option="district"]').count(),0);
        await screenshot(tv,'tv-settings.png');
      }
      await tv.close();
      await player.close();
    }
  } finally { await browser.close(); }
});
