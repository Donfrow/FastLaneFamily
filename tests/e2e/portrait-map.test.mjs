import assert from 'node:assert/strict';
import test from 'node:test';
import {browserDiagnostics,localTurnNotice,openBrowser,screenshot} from './browser.mjs';

const home = process.env.FASTLANE_WEB_URL ?? process.env.FASTLANE_LAN_URL ?? 'http://127.0.0.1:5173/';
const button = (root,name)=>root.getByRole('button',{name,exact:true});
const phone = {viewport:{width:390,height:844},isMobile:true,hasTouch:true,reducedMotion:'reduce'};
const frame = '.portrait-camera .map-frame';

async function start(browser,version) {
  const page = await browser.newPage(phone);
  page.setDefaultTimeout(6000);
  const {errors} = browserDiagnostics(page);
  await page.goto(home);
  await button(page,'Play on one screen').tap();
  const select = page.locator('select[name=gameVersion]');
  assert.equal(await select.inputValue(),'2.2');
  if (version) {
    await button(page,'Game version').tap();
    await button(page.getByRole('dialog',{name:'Game version'}),version==='2'?'V2 (original)':'V2.1').tap();
  }
  await page.getByLabel('Player 2',{exact:true}).fill('Maple');
  await button(page,'Start game').tap();
  await button(page,'Ready').tap();
  await page.locator('.map-frame[data-map=west]').waitFor();
  return {page,errors};
}

async function centered(lot) {
  return lot.evaluate(el=>{
    const r = el.getBoundingClientRect();
    return el.contains(document.elementFromPoint(r.x+r.width/2,r.y+r.height/2));
  });
}

test('Portrait camera exposes all districts, focus targets and city overview through rotation',async()=>{
  const browser = await openBrowser();
  try {
    const {page,errors} = await start(browser);
    await page.locator(frame).waitFor();
    for (const [width,height] of [[320,568],[360,800],[430,932],[390,844]]) {
      await page.setViewportSize({width,height});
      await page.waitForFunction(()=>document.querySelector('.portrait-camera')?.offsetWidth <= innerWidth);
      assert(await centered(button(page,'Dollarish')),String(width));
      for (const label of ['End Week','Destination']) {
        const r = await button(page,label).boundingBox();
        assert(r && r.y >= 0 && r.y+r.height <= height+1 && r.height>=44,label+' at '+width);
      }
      await screenshot(page,'portrait-west-'+width+'.png');
    }
    for (const [district,count] of [['West End',5],['Main Street',7],['Campus & Civic',7],['South End',4],['Retail Park',6],['Industrial',5]]) {
      if (district !== 'West End') {
        await button(page,'Map view').tap();
        await button(page.getByRole('dialog',{name:'Map view'}),district).tap();
      }
      const lots = page.locator(frame+' .destination');
      assert.equal(await lots.count(),count);
      for (const lot of await lots.all()) assert(await centered(lot),district+' initial '+await lot.getAttribute('aria-label'));
      await screenshot(page,'portrait-'+await page.locator(frame).getAttribute('data-map')+'.png');
      await page.keyboard.press('Tab');
      for (const lot of await lots.all()) {
        await lot.focus();
        assert(await centered(lot),district+' '+await lot.getAttribute('aria-label'));
      }
    }
    await button(page,'Show City Map').tap();
    await page.locator(frame+'[data-map=city]').waitFor();
    const lots = page.locator(frame+' .destination');
    assert.equal(await lots.count(),34);
    assert.equal(await page.locator('.city-district-links button:visible').count(),6);
    for (const lot of await lots.all()) assert(await centered(lot),await lot.getAttribute('aria-label'));
    await page.setViewportSize({width:844,height:390});
    await page.locator('.portrait-camera').waitFor({state:'hidden'});
    await button(page,'Hide actions').tap();
    await button(page,'Actions').tap();
    await page.setViewportSize(phone.viewport);
    await button(page,'Recenter').tap();
    await page.locator(frame+'[data-map=west]').waitFor();
    assert(await centered(button(page,'Dollarish')));
    await button(page,'Destination').tap();
    await button(page.getByRole('dialog'),'Dollarish').tap();
    await page.locator('.portrait-route').waitFor();
    assert(await page.locator('.portrait-route path').evaluate(path=>path.getTotalLength()>0 && getComputedStyle(path).stroke!=='none'));
    assert.equal(await page.locator('.destination[data-selected]').getAttribute('data-go'),'dollar');
    assert.deepEqual(errors,[]);
  } finally {await browser.close();}
});

test('Pinch and drag do not travel, taps still work and handoff clears the camera',async()=>{
  const browser = await openBrowser();
  try {
    const {page,errors} = await start(browser);
    const tool = action=>page.locator('.portrait-tools [data-zoom="'+action+'"]');
    const bounds = ()=>page.locator(frame).boundingBox();
    await page.locator(frame).waitFor();
    const initial = await bounds();
    await tool('names').tap();
    assert.equal(await tool('names').getAttribute('aria-pressed'),'false');
    await tool('names').tap();
    assert.equal(await tool('names').getAttribute('aria-pressed'),'true');
    await tool('in').tap();
    assert((await bounds()).width>initial.width);
    await tool('out').tap();
    await tool('fit').tap();
    const fit = await bounds();
    assert(fit.width<=phone.viewport.width);
    const session = await page.context().newCDPSession(page);
    const touch = (type,...touchPoints)=>session.send('Input.dispatchTouchEvent',{type,touchPoints});
    const y = Math.round(fit.y+fit.height/2);
    await touch('touchStart',{x:155,y,id:1},{x:235,y,id:2});
    for (const dx of [55,75,95]) await touch('touchMove',{x:195-dx,y,id:1},{x:195+dx,y,id:2});
    await touch('touchEnd');
    const zoomed = await bounds();
    assert(zoomed.width>fit.width+10);
    await touch('touchStart',{x:190,y});
    for (const x of [200,220,245]) await touch('touchMove',{x,y});
    await touch('touchEnd');
    assert((await bounds()).x>zoomed.x);
    const review = page.getByRole('dialog',{name:'Travel review'});
    assert.equal(await review.count(),0);
    // Chromium suppresses taps immediately after a synthetic fling.
    await page.waitForTimeout(400);
    await tool('fit').tap();
    assert.equal((await bounds()).width,fit.width);
    const store = await button(page,'Dollarish').boundingBox();
    const cx = Math.round(store.x+store.width/2), cy = Math.round(store.y+store.height/2);
    await session.detach();
    await page.mouse.move(cx-12,cy);
    await page.mouse.down();
    await page.mouse.move(cx+12,cy,{steps:4});
    await page.mouse.up();
    await screenshot(page,'post-drag.png');
    assert(await centered(button(page,'Dollarish')));
    assert.equal(await review.count(),0);
    await button(page,'Dollarish').tap();
    await review.waitFor();
    await button(review,'Cancel').tap();
    await tool('in').tap();
    await button(page,'End Week').tap();
    await localTurnNotice(page,'Maple').waitFor();
    assert.equal(await page.locator('.portrait-camera').count(),0);
    await button(page,'Ready').tap();
    await page.locator(frame).waitFor();
    const next = await bounds();
    assert(Math.abs(next.width-initial.width)<2 && Math.abs(next.x-initial.x)<2);
    assert.deepEqual(errors,[]);
  } finally {await browser.close();}
});

test('V2 and V2.1 keep the original phone map',async()=>{
  const browser = await openBrowser();
  try {
    for (const version of ['2','2.1']) {
      const {page,errors} = await start(browser,version);
      assert.equal(await page.locator('html').getAttribute('data-release'),version);
      assert.equal(await page.locator('.portrait-camera,.portrait-tools').count(),0);
      await button(page,'Dollarish').tap();
      await page.getByRole('dialog',{name:'Travel review'}).waitFor();
      assert.deepEqual(errors,[]);
      await page.close();
    }
  } finally {await browser.close();}
});
