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
  assert.equal(await select.inputValue(),'2.4');
  if (version) {
    await button(page,'Game version').tap();
    await button(page.getByRole('dialog',{name:'Game version'}),version==='2'?'V2 (original)':'V'+version).tap();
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

test('Travel clock updates leave meals, other stats and the map in place',async()=>{
  const browser = await openBrowser();
  try {
    const {page} = await start(browser);
    for (const [width,height] of [[320,568],[360,800],[390,844],[430,932],[844,390],[1280,720]]) {
      await page.setViewportSize({width,height});
      await page.evaluate(()=>document.fonts.ready);
      if (width <= 720 || height <= 520) {
        const meters = page.locator('.hud + .map-clocks progress');
        assert.equal(await meters.count(),2);
        assert(await meters.evaluateAll(bars => bars.every(bar => {
          const box = bar.getBoundingClientRect();
          return box.width >= 80 && box.height >= 10 && box.left >= 0 && box.right <= innerWidth &&
            box.top >= document.querySelector('.hud').getBoundingClientRect().bottom &&
            box.bottom <= document.querySelector('.map-viewport').getBoundingClientRect().top + 1;
        })), 'Mobile meters fit between the HUD and map at '+width);
      }
      const layouts = await page.locator('.hud [data-hud-time]').evaluate(clock=>{
        const original = clock.textContent;
        const elements = [...document.querySelectorAll('.hud .stats > span,.map-viewport'),clock];
        const results = ['60h','59h','10h','9h','1h','<1h','0h'].map(time=>{
          clock.textContent = time;
          if (clock.scrollWidth > clock.clientWidth) throw Error('Clipped time '+time);
          return elements.map(el=>{
            const {x,y,width,height} = el.getBoundingClientRect();
            return [x,y,width,height];
          });
        });
        clock.textContent = original;
        return results;
      });
      for (const layout of layouts) assert.deepEqual(layout,layouts[0],'clock shifted the HUD at '+width);
    }
    await page.setViewportSize(phone.viewport);
    await button(page,'Show Main Street').tap();
    await button(page,'Poutine Palace').tap();
    // Watch the live clock across rerenders as well as in-place updates.
    await page.evaluate(()=>{
      window.tripHours = new Set();
      const sample = ()=>{
        const label = document.querySelector('[data-hud-time]')?.textContent;
        if (label) window.tripHours.add(label);
      };
      sample();
      new MutationObserver(sample).observe(document.querySelector('#board'),{childList:true,subtree:true});
    });
    await button(page,'Confirm trip').tap();
    await page.waitForFunction(()=>window.tripHours.size>=3);
    for (const label of await page.evaluate(()=>[...window.tripHours])) assert.match(label,/^(?:\d+|<1)h$/);
  } finally {await browser.close();}
});

test('Portrait camera exposes all districts, focus targets and city overview through rotation',async()=>{
  const browser = await openBrowser();
  try {
    const {page,errors} = await start(browser);
    await page.locator(frame).waitFor();
    for (const [width,height] of [[320,568],[360,800],[430,932],[390,844]]) {
      await page.setViewportSize({width,height});
      // Wait for the camera's ResizeObserver to apply the new phone dimensions.
      await page.waitForFunction(width=>{
        const camera = document.querySelector('.portrait-camera');
        return innerWidth === width && camera &&
          camera.clientWidth === camera.querySelector('.map-frame').offsetWidth;
      },width);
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
      const camera = await page.locator('.portrait-camera').boundingBox();
      const terrain = await page.locator(frame).boundingBox();
      for (const key of ['x','y','width','height']) {
        assert(Math.abs(camera[key]-terrain[key])<1,district+' fitted terrain '+key);
      }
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

test('Zoomed district exits stay tappable while panning and switch maps in both directions',async()=>{
  const browser = await openBrowser();
  try {
    const {page,errors} = await start(browser);
    const session = await page.context().newCDPSession(page);
    const signs = page.locator(frame+' .district-sign');
    const touch = (type,touchPoints)=>session.send('Input.dispatchTouchEvent',{type,touchPoints});
    for (const [map,next,count] of [
      ['west','main',1], ['main','campus',5], ['campus','main',1], ['main','retail',5],
      ['retail','industry',2], ['industry','night',2], ['night','main',3], ['main','west',5],
    ]) {
      await page.locator(frame+'[data-map='+map+']').waitFor();
      await button(page,'Fit map').tap();
      const fit = await page.locator(frame).boundingBox();
      const y = Math.round(fit.y+fit.height/2);
      for (const dx of [38,65,95,125]) {
        await touch(dx===38?'touchStart':'touchMove',[{x:195-dx,y,id:1},{x:195+dx,y,id:2}]);
      }
      await touch('touchEnd',[]);
      assert((await page.locator(frame).boundingBox()).width>fit.width*2);
      assert.equal(await signs.count(),count);
      for (const direction of [-1,1]) {
        await page.mouse.move(195,y);
        await page.mouse.down();
        await page.mouse.move(195+direction*175,y+direction*110,{steps:4});
        await page.mouse.up();
        for (const sign of await signs.all()) {
          assert(await centered(sign),map+' '+await sign.getAttribute('aria-label'));
        }
      }
      if (map==='main') await screenshot(page,'zoomed-exits.png');
      await page.locator(frame+' .district-sign[data-camera='+next+']').first().tap();
    }
    await page.locator(frame+'[data-map=west]').waitFor();
    await button(page,'Fit map').tap();
    assert(await centered(button(page,'Show Main Street')));
    await button(page,'Show City Map').tap();
    const city = page.locator(frame+'[data-map=city]');
    const initial = await city.boundingBox();
    const y = Math.round(initial.y+initial.height/2);
    for (const dx of [38,65,95,125]) {
      await touch(dx===38?'touchStart':'touchMove',[{x:195-dx,y,id:1},{x:195+dx,y,id:2}]);
    }
    await touch('touchEnd',[]);
    await session.detach();
    assert((await city.boundingBox()).width>initial.width*2);
    for (const link of await city.locator('.city-district-links button').all()) assert(await centered(link));
    await page.waitForTimeout(400);
    await button(page,'Show Campus & Civic').tap();
    await page.locator(frame+'[data-map=campus]').waitFor();
    assert.deepEqual(errors,[]);
  } finally {await browser.close();}
});

test('Phone entry fields and venue frames fit without browser zoom',async()=>{
  const browser = await openBrowser({confirmTravelDestination:false});
  try {
    const {page,errors} = await start(browser);
    for (const id of ['south-market','news']) {
      await button(page,'Show City Map').tap();
      await page.locator('.destination[data-go="'+id+'"]').tap();
      const venue = page.locator('.venue[data-venue="'+id+'"]');
      await venue.waitFor({timeout:15000});
      if (await button(venue,'Dismiss greeting').isVisible()) await button(venue,'Dismiss greeting').tap();
      for (const [width,height] of [[320,568],[390,844],[430,932]]) {
        await page.setViewportSize({width,height});
        assert(await venue.evaluate(el=>{
          const rect = el.getBoundingClientRect();
          return rect.left >= 4 && rect.right <= visualViewport.width-4 &&
            rect.bottom <= visualViewport.height-4 && el.scrollWidth <= el.clientWidth;
        }),id+' at '+width);
        assert(await centered(button(venue,'Close venue')));
      }
      await button(venue,'Close venue').tap();
    }
    await page.goto(new URL('/network?menu=1&play=together',home).href);
    const field = page.locator('input[name=startingCash]');
    await field.tap();
    assert(await field.evaluate(el=>parseFloat(getComputedStyle(el).fontSize) >= 16));
    assert.deepEqual(errors,[]);
  } finally {await browser.close();}
});

test('A fitted or pinched map stays in place through venue entry and exit',async()=>{
  const browser = await openBrowser();
  try {
    const {page,errors} = await start(browser);
    const bounds = ()=>page.locator(frame).boundingBox();
    const fit = await bounds();
    await button(page,'Dollarish').tap();
    await button(page,'Confirm trip').tap();
    const shop = page.locator('.retail-venue');
    await shop.waitFor();
    assert.deepEqual(await bounds(),fit);
    if (await button(page,'Dismiss greeting').isVisible()) await button(page,'Dismiss greeting').tap();
    await button(shop,'Close venue').tap();
    assert.deepEqual(await bounds(),fit);
    const session = await page.context().newCDPSession(page);
    const y = Math.round(fit.y+fit.height/2);
    for (const dx of [40,55,70]) {
      await session.send('Input.dispatchTouchEvent',{type:dx===40?'touchStart':'touchMove',
        touchPoints:[{x:195-dx,y,id:1},{x:195+dx,y,id:2}]});
    }
    await session.send('Input.dispatchTouchEvent',{type:'touchEnd',touchPoints:[]});
    await session.detach();
    const zoomed = await bounds();
    assert(zoomed.width>fit.width);
    // Chromium suppresses immediate taps at the end of a synthetic pinch.
    await page.waitForTimeout(400);
    await button(page,'Current Location').tap();
    await shop.waitFor();
    assert.deepEqual(await bounds(),zoomed);
    if (await button(page,'Dismiss greeting').isVisible()) await button(page,'Dismiss greeting').tap();
    await button(shop,'Close venue').tap();
    assert.deepEqual(await bounds(),zoomed);
    await button(page,'Fit map').tap();
    assert.deepEqual(await bounds(),fit);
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
    assert.equal(await page.locator('[data-zoom=in],[data-zoom=out]').count(),0);
    assert.equal(initial.width,(await page.locator('.portrait-camera').boundingBox()).width);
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
    await tool('names').tap();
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

test('V2, V2.1 and V2.2 keep their original district layouts',async()=>{
  const browser = await openBrowser();
  try {
    for (const version of ['2','2.1','2.2']) {
      const {page,errors} = await start(browser,version);
      assert.equal(await page.locator('html').getAttribute('data-release'),version);
      assert.equal(await page.locator('.portrait-camera').count(),version==='2.2'?1:0);
      const park = page.locator('.destination[data-go="west-park"]');
      assert((await park.evaluate(el=>parseFloat(el.style.left)))>75);
      if (version==='2.2') await screenshot(page,'v22-west.png');
      await button(page,'Dollarish').tap();
      await page.getByRole('dialog',{name:'Travel review'}).waitFor();
      assert.deepEqual(errors,[]);
      await page.close();
    }
  } finally {await browser.close();}
});
