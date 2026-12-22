import assert from 'node:assert/strict';
import test from 'node:test';
import {openBrowser,screenshot,localTurnNotice} from './browser.mjs';

const origin = process.env.FASTLANE_LAN_URL;
const button = (page,name)=>page.getByRole('button',{name,exact:true});

async function checkStorefronts(page,count) {
  const art = page.locator('.map-frame > .map-art');
  const buildings = art.locator('img.building-art');
  assert.equal(await buildings.count(),count);
  await buildings.evaluateAll(images=>Promise.all(images.map(image=>image.decode())));
  assert.equal(await art.locator(':scope > :not(img.building-art)').count(),0);
  assert.equal(await page.locator('.map-frame :is([data-venue-sign],.venue-roof-sign,.venue-symbol)').count(),0);
}

test('Phone finder highlights the original buildings across maps and resets at handoff',{timeout:45000},async()=>{
  const browser = await openBrowser();
  try {
    const page = await browser.newPage({viewport:{width:360,height:800},isMobile:true,hasTouch:true,reducedMotion:'reduce'});
    page.setDefaultTimeout(6000);
    await page.goto(process.env.FASTLANE_WEB_URL ?? origin ?? 'http://127.0.0.1:5173/');
    await button(page,'Play on one screen').tap();
    await page.getByLabel('Player 1',{exact:true}).fill('Cedar');
    await page.getByLabel('Player 2',{exact:true}).fill('Maple');
    await button(page,'Start game').tap();
    await button(page,'Ready').tap();
    const picker = page.getByRole('dialog',{name:'Destination',exact:true});
    const chosen = page.locator('.destination[data-go="dollar"][data-selected]');
    await button(page,'Destination').tap();
    await picker.waitFor();
    const symbols = picker.locator('button .venue-symbol');
    assert.equal(await symbols.count(),34);
    assert.equal(new Set(await symbols.evaluateAll(items=>items.map(item=>item.outerHTML))).size,34);
    assert(await symbols.evaluateAll(items=>items.every(item=>{
      const row = item.closest('button');
      return row.offsetHeight >= 44 && row.scrollWidth <= row.clientWidth+1;
    })));
    await screenshot(page,'finder-portrait.png');
    await button(picker,'Dollarish').tap();
    await chosen.waitFor();
    await checkStorefronts(page,5);
    assert(await chosen.evaluate(node=>{
      const style = getComputedStyle(node);
      return parseFloat(style.outlineWidth)>0 && parseFloat(style.outlineOffset)>=0 && !style.boxShadow.includes('inset');
    }));
    await screenshot(page,'district-portrait.png');
    await button(page,'Show City Map').tap();
    await page.locator('[data-map="city"]').waitFor();
    await checkStorefronts(page,34);
    assert.equal(await page.locator('.destination[data-selected]').count(),1);
    await chosen.waitFor();
    await page.setViewportSize({width:844,height:390});
    await chosen.waitFor();
    await screenshot(page,'city-landscape.png');
    await button(page,'View West End').tap();
    await page.locator('[data-map="west"]').waitFor();
    await chosen.waitFor();
    await button(page,'Go to destination').tap();
    await page.getByRole('dialog',{name:'Travel review'}).waitFor();
    await button(page,'Cancel').tap();
    for (const [district,count] of [['Main Street',7],['Campus & Civic',7],['South End',4],['Retail Park',6],['Industrial',5]]) {
      await button(page,'Map view').tap();
      await button(page.getByRole('dialog',{name:'Map view'}),district).tap();
      await checkStorefronts(page,count);
      assert.equal(await chosen.count(),0);
    }
    await button(page,'View West End').tap();
    await chosen.waitFor();
    await button(page,'End Week').tap();
    await localTurnNotice(page,'Maple').waitFor();
    assert.equal(await chosen.count(),0);
    await button(page,'Ready').tap();
    await button(page,'Destination').waitFor();
    assert.equal(await page.locator('select[data-map-icon="destination-list"]').inputValue(),'');
  } finally { await browser.close(); }
});

test('TV preserves the original city artwork and separates six public badges',{
  skip:!origin,timeout:40000,
},async()=>{
  const browser = await openBrowser();
  try {
    const options = {baseURL:origin,ignoreHTTPSErrors:true,viewport:{width:1920,height:1080}};
    const tv = await browser.newPage(options);
    tv.setDefaultTimeout(10000);
    async function post(page,path,data) {
      const response = await page.request.post('/api/'+path,{headers:{Origin:new URL(origin).origin},data});
      assert(response.ok(),path);
      return response.json();
    }
    const {snapshot:{code}} = await post(tv,'rooms',{capacity:6,mode:'simultaneous',seed:42});
    const controllers = [];
    for (const name of ['Cedar with a long name','Maple','Birch','Willow','Spruce','Alder']) {
      const player = await browser.newPage(options);
      await post(player,'join',{code,name});
      await player.goto('/network');
      await player.getByText(/Waiting for host to start/i).waitFor();
      controllers.push(player);
    }
    await post(tv,'host/display',{code});
    await tv.goto('/display');
    await post(tv,'host/start',{code});
    await button(controllers[0],'End Week').waitFor();
    await button(controllers[0],'End Week').click();
    await tv.locator('.public-pawn-end').first().waitFor();
    await checkStorefronts(tv,34);
    await tv.locator('.public-group-anchor').waitFor();
    await button(tv,'TV controls').click();
    await tv.locator('[data-tv-option="scale"]').selectOption({label:'Extra Large'});
    await tv.keyboard.press('Escape');
    await tv.waitForFunction(()=>document.querySelector('.public-pawn-number')?.getBoundingClientRect().width > 28);
    await screenshot(tv,'tv-six.png');
    assert.equal(await tv.locator('[data-selected]').count(),0);
    const badges = tv.locator('.public-pawn-number,.public-pawn-end');
    assert.equal(await tv.locator('.public-pawn-number').count(),6);
    assert(await badges.evaluateAll(items=>{
      const map = document.querySelector('.map-frame').getBoundingClientRect();
      const boxes = items.map(item=>item.getBoundingClientRect());
      return boxes.every((a,i)=>a.left >= map.left && a.right <= map.right && a.top >= map.top &&
        a.bottom <= map.bottom && boxes.slice(i+1).every(b=>a.right <= b.left || b.right <= a.left ||
        a.bottom <= b.top || b.bottom <= a.top));
    }));
  } finally { await browser.close(); }
});
