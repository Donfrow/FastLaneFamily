import assert from 'node:assert/strict';
import test from 'node:test';
import {openBrowser,closeWeeklyUpdates} from './browser.mjs';

const entry = process.env.FASTLANE_LAN_URL;
const button = (scope,name) => scope.getByRole('button',{name,exact:typeof name === 'string'});
const mirror = page => page.frameLocator('iframe[data-turn-cast]');
const hud = scope => scope.locator('.hud.private');
const modes = {name:'Take Turns with Different Devices',exact:true};
const names = ['Cast Cedar','Cast Maple'];

async function pick(page,scope,name,option) {
  await button(scope,name).tap();
  const dialog = page.getByRole('dialog',{name,exact:true});
  await button(dialog,option).tap();
  await dialog.waitFor({state:'hidden'});
}

test('the active player closes the centered CBC bulletin and both venue stages render on the TV',{
  timeout:65_000,skip:!entry && 'Set FASTLANE_LAN_URL to a running FastLaneFamily server',
},async()=>{
  const browser = await openBrowser();
  try {
    const baseURL = new URL(entry).origin;
    const options = {baseURL,ignoreHTTPSErrors:true,reducedMotion:'reduce'};
    const hostContext = await browser.newContext(options);
    const host = await hostContext.newPage();
    const one = await browser.newPage({...options,viewport:{width:430,height:800},isMobile:true,hasTouch:true});
    const two = await browser.newPage(options);
    const post = (page,path,data)=>page.request.post(path,{headers:{Origin:baseURL},data});
    const {snapshot:{code}} = await (await post(host,'/api/rooms',{capacity:2,mode:'turn-cast',initialScene:'protest'})).json();
    for (const [page,name] of [[one,names[0]],[two,names[1]]]) {
      assert.equal((await post(page,'/api/join',{code,name})).status(),201);
    }
    assert((await post(host,'/api/host/display',{})).ok());
    const tv = await hostContext.newPage();
    await tv.setViewportSize({width:800,height:450});
    await Promise.all([host.goto('/network'),one.goto('/network'),two.goto('/network'),tv.goto('/display')]);
    await button(host,'Start game').click();
    const newspaper = one.getByRole('dialog',{name:'CBC Town Edition',exact:true});
    await newspaper.getByRole('heading',{name:'Main Street protest',exact:true}).waitFor();
    await tv.getByRole('heading',{name:'Main Street protest',exact:true}).waitFor();
    for (const page of [host,tv]) {
      const paper = page.getByRole('complementary',{name:'Public news',exact:true});
      await paper.waitFor();
      await assertCentered(paper,'.map-viewport');
      assert.equal(await button(paper,'Close newspaper').count(),0);
    }
    for (const viewport of [{width:430,height:800},{width:800,height:430}]) {
      await one.setViewportSize(viewport);
      await assertCentered(newspaper,'#board');
    }
    await one.setViewportSize({width:430,height:800});
    assert.equal(await button(newspaper,'Continue').count(),0);
    assert.equal(await button(newspaper,'Close newspaper').count(),1);
    assert.equal(await button(one,'Play bulletin').count(),0);
    assert.equal(await button(two,'Close newspaper').count(),0);
    assert.equal(await button(one,'End Week').count(),0);
    const {snapshot:{bulletin}} = await (await one.request.get('/api/session')).json();
    assert.equal((await post(two,'/api/bulletin/continue',{code,key:bulletin.key})).status(),403);
    const blocked = await post(one,'/api/action',{command:{type:'endWeek',id:'unread-bulletin',week:1,seat:1}});
    assert.equal((await blocked.json()).receipt.ok,false);
    await one.reload();
    const closePaper = button(newspaper,'Close newspaper');
    await closePaper.waitFor();
    await one.waitForFunction(() => document.activeElement?.matches('.newspaper-reader [data-action="continue-turn-bulletin"]'));
    await closePaper.tap();
    await tv.getByRole('heading',{name:'Main Street protest',exact:true}).waitFor({state:'hidden'});
    await watched(tv,names[0]);

    async function visit(name) {
      const close = button(one,'Close venue');
      if (await close.isVisible()) await close.click();
      await pick(one,one,'Map view','South End');
      await button(one,name).click();
      await button(one,'Confirm trip').click();
      const venue = one.getByRole('region',{name:name+' venue',exact:true});
      await venue.waitFor();
      const greeting = button(venue,'Dismiss greeting');
      if (await greeting.isVisible()) await greeting.click();
      return venue;
    }
    const casino = await visit('Lucky Strike Casino');
    await button(casino,'Lucky Slots').click();
    const tvStage = mirror(tv).locator('.casino-stage');
    await tvStage.locator('.casino-cabinet').waitFor();
    assert.equal(await tvStage.evaluate(stage=>getComputedStyle(stage).aspectRatio),'3 / 2');
    assert.match(await tvStage.locator('.casino-cabinet').evaluate(cabinet=>getComputedStyle(cabinet).backgroundImage),/casino-slot-cabinet/);
    assert.match(await tvStage.locator('.casino-reel i').first().evaluate(symbol=>getComputedStyle(symbol).backgroundImage),/casino-reel-symbols/);
    await checkTvComposition(tv,'.venue[data-venue="casino"]');
    for (const screen of [mirror(host),mirror(tv)]) {
      const geometry = await screen.locator('.casino-lever').evaluate(lever=>{
        const box = lever.getBoundingClientRect();
        const cabinet = lever.closest('.casino-cabinet').getBoundingClientRect();
        const shaft = lever.querySelector('span').getBoundingClientRect();
        const y = box.top + parseFloat(getComputedStyle(lever,'::after').top);
        return { x:(box.left+box.width/2-cabinet.left)/cabinet.width,
          y:(y-cabinet.top)/cabinet.height, above:(y-shaft.top)/cabinet.height,
          gap:Math.abs(shaft.bottom-y)/shaft.height };
      });
      assert(Math.abs(geometry.x-.915)<.01 && Math.abs(geometry.y-.54)<.02 &&
        geometry.above>.2 && geometry.gap<.15,JSON.stringify(geometry));
    }
    await tv.emulateMedia({reducedMotion:'no-preference'});
    await one.emulateMedia({reducedMotion:'no-preference'});
    for (let spin=0;spin<2;spin++) {
      const lever = button(casino,'Pull the slot machine lever');
      await lever.tap();
      const moving = mirror(tv).locator('.casino-stage[data-revealing] .casino-lever span');
      await moving.waitFor({timeout:4000});
      assert.equal(await moving.evaluate(shaft=>getComputedStyle(shaft).animationName),'casino-stage-hinged-pull');
      await moving.waitFor({state:'detached',timeout:4000});
      await tvStage.locator('.casino-lever:enabled').waitFor({timeout:4000});
    }
    await tv.emulateMedia({reducedMotion:'reduce'});
    await one.emulateMedia({reducedMotion:'reduce'});
    await visit('Bare Necessities Strip Club');
    const dancer = mirror(tv).locator('.club-stage-dancer');
    await dancer.waitFor();
    assert.equal(await dancer.evaluate(layer=>getComputedStyle(layer).position),'absolute');
    assert.match(await dancer.evaluate(layer=>getComputedStyle(layer).backgroundImage),/rest/);
    await mirror(tv).locator('.club-stage-backdrop').evaluate(image=>image.decode());
    await checkTvComposition(tv,'.venue[data-venue="bare"]');
  } finally {
    await browser.close();
  }
});

async function assertCentered(paper,container) {
  const [area,window] = await paper.evaluate((element,selector)=>[
    document.querySelector(selector).getBoundingClientRect().toJSON(),element.getBoundingClientRect().toJSON(),
  ],container);
  assert(Math.abs(area.x + area.width/2 - window.x - window.width/2) < 2,'Newspaper is centered horizontally');
  assert(Math.abs(area.y + area.height/2 - window.y - window.height/2) < 2,'Newspaper is centered vertically');
  assert(window.height <= area.height && window.width <= area.width,'Newspaper fits inside the display area');
}

test('host and TV keep the stock ticker, CBC desk and venue categories in the desktop layout',{
  timeout:90_000,skip:!entry && 'Set FASTLANE_LAN_URL to a running FastLaneFamily server',
},async()=>{
  const browser = await openBrowser();
  try {
    const baseURL = new URL(entry).origin;
    const options = {baseURL,ignoreHTTPSErrors:true};
    const hostContext = await browser.newContext({...options,viewport:{width:1366,height:768}});
    const host = await hostContext.newPage();
    const player = await browser.newPage({...options,viewport:{width:430,height:800},isMobile:true,hasTouch:true});
    const guest = await browser.newPage(options);
    const tv = await hostContext.newPage();
    await tv.setViewportSize({width:800,height:450});
    for (const page of [host,player,tv]) page.setDefaultTimeout(12_000);
    const post = (page,path,data)=>page.request.post(path,{headers:{Origin:baseURL},data});
    const created = await post(host,'/api/rooms',{capacity:2,mode:'turn-cast',openingProfile:'guided',initialScene:'clear',seed:42});
    assert.equal(created.status(),201);
    const {snapshot:{code}} = await created.json();
    assert.equal((await post(player,'/api/join',{code,name:names[0]})).status(),201);
    assert.equal((await post(guest,'/api/join',{code,name:names[1]})).status(),201);
    assert((await post(host,'/api/host/display',{})).ok());
    await Promise.all([host.goto('/network'),tv.goto('/display'),player.goto('/network'),guest.goto('/network')]);
    await button(host,'Start game').click();
    await watched(tv,names[0]);

    async function visit(id,label,district) {
      const close = button(player,'Close venue');
      if (await close.isVisible()) await close.tap();
      await pick(player,player,'Map view',district);
      await button(player,label).tap();
      await button(player,'Confirm trip').tap();
      const venue = player.locator(`.venue[data-venue="${id}"]`);
      await venue.waitFor();
      const greeting = button(venue,'Dismiss greeting');
      if (await greeting.isVisible()) await greeting.tap();
      return venue;
    }

    await visit('bank','Trusty Dollars Bank','Main Street');
    for (const page of [host,tv]) {
      const ticker = mirror(page).locator('#bank-stock-ticker-quotes .bank-ticker-track');
      await ticker.waitFor();
      assert.deepEqual(await ticker.evaluate(track=>{
        const style = getComputedStyle(track);
        return [style.display,style.animationName,track.firstElementChild.children.length > 1,
          track.scrollWidth > track.parentElement.clientWidth && getComputedStyle(track.parentElement).overflowX === 'hidden'];
      }),['flex','bank-ticker-scroll',true,true]);
    }

    const cbc = await visit('news','Cry Blame Compensate News','Main Street');
    await cbc.locator('button[data-news-action="cbcHardship"]').tap();
    for (const page of [host,tv]) {
      const inspector = mirror(page).locator('.press-desk-inspector');
      await inspector.waitFor();
      const card = mirror(page).locator('.press-desk-card').first();
      assert.equal(await card.evaluate(element=>getComputedStyle(element).display),'grid');
      assert.equal(await inspector.locator('h3').innerText(),await cbc.locator('.press-desk-inspector h3').innerText());
    }

    for (const [id,label,district] of [
      ['poutine','Poutine Palace','Main Street'],
      ['best','Best Buyish','Retail Park'],
      ['library','Magic Bullet Book Repository','Campus & Civic'],
      ['uni','Bovine University','Campus & Civic'],
    ]) {
      const venue = await visit(id,label,district);
      const expected = await venue.locator('.rail nav[aria-label="Categories"] button').allTextContents();
      assert(expected.length > 1,`${label} has categories on the controller`);
      for (const page of [host,tv]) {
        const nav = mirror(page).locator(`.venue[data-venue="${id}"] .rail nav[aria-label="Categories"]`);
        await nav.waitFor();
        assert.deepEqual(await nav.getByRole('button').allTextContents(),expected);
        assert(await nav.evaluate(element=>element.getBoundingClientRect().right <=
          element.closest('.venue-content').querySelector('.catalog').getBoundingClientRect().left + 1));
      }
      if (id === 'best' || id === 'poutine') {
        await button(venue,'Category').tap();
        const picker = player.getByRole('dialog',{name:'Category',exact:true});
        await picker.waitFor();
        for (const page of [host,tv]) {
          const panel = mirror(page).locator('.cast-picker');
          await panel.waitFor();
          assert.deepEqual(await panel.locator('button').allTextContents(),expected);
          assert.equal(await panel.locator('[aria-current=true]').innerText(),
            await picker.locator('[aria-current=true]').innerText());
          assert(await panel.evaluate(node=>node.clientHeight <= window.innerHeight && node.offsetWidth>0));
        }
        if (id === 'best') await button(picker,expected[1]).tap();
        else await button(picker,'Close picker').tap();
        for (const page of [host,tv]) {
          await mirror(page).locator('.cast-picker').waitFor({state:'detached'});
          if (id === 'best') await mirror(page).locator('.retail-filters button[aria-pressed=true]').filter({hasText:expected[1]}).waitFor();
        }
      }
      if (id === 'best' || id === 'uni') {
        await tv.setViewportSize({width:1280,height:720});
        const viewer = tv.locator('iframe[data-turn-cast]');
        await tv.waitForFunction(()=>document.querySelector('iframe[data-turn-cast]')?.getBoundingClientRect().width > 900);
        const scale = await viewer.evaluate(frame=>new DOMMatrix(getComputedStyle(frame).transform).a);
        const controls = id === 'uni' ? ['.course-title','[data-study]'] : ['.retail-item-title','.retail-buy'];
        for (const selector of controls) {
          const font = await mirror(tv).locator(`.venue[data-venue="${id}"] ${selector}`).first()
            .evaluate(control=>parseFloat(getComputedStyle(control).fontSize));
          assert(font * scale >= 19, `${selector} remains readable after TV projection scaling`);
        }
        await tv.setViewportSize({width:800,height:450});
      }
    }
  } finally {
    await browser.close();
  }
});

test('live turn viewers show the active player’s V1 weekly notice and follow its close',{
  timeout:40_000,skip:!entry && 'Set FASTLANE_LAN_URL to a running FastLaneFamily server',
},async()=>{
  const browser = await openBrowser();
  try {
    const baseURL = new URL(entry).origin;
    const options = {baseURL,ignoreHTTPSErrors:true,reducedMotion:'reduce'};
    const hostContext = await browser.newContext(options);
    const [host,tv,one,two] = await Promise.all([
      hostContext.newPage(),hostContext.newPage(),
      browser.newPage({...options,viewport:{width:390,height:844},isMobile:true,hasTouch:true}),browser.newPage(options),
    ]);
    for (const page of [host,tv,one,two]) page.setDefaultTimeout(8_000);
    const post = (page,path,data)=>page.request.post(path,{headers:{Origin:baseURL},data});
    const {snapshot:{code}} = await (await post(host,'/api/rooms',{capacity:2,mode:'turn-cast',seed:42})).json();
    for (const [page,name] of [[one,names[0]],[two,names[1]]]) {
      assert.equal((await post(page,'/api/join',{code,name})).status(),201);
    }
    assert((await post(host,'/api/host/display',{code})).ok());
    await Promise.all([host.goto('/network'),tv.goto('/display'),one.goto('/network'),two.goto('/network')]);
    await button(host,'Start game').click();
    for (const page of [one,two]) await button(page,'End Week').click();

    const weekend = scope => scope.getByRole('complementary',{name:'What You Did This Weekend',exact:true});
    const closePaper = button(one,'Close newspaper');
    await closePaper.or(weekend(one)).first().waitFor();
    if (await closePaper.isVisible()) {
      await one.keyboard.press('Escape');
      await closePaper.waitFor({state:'hidden'});
    }
    await button(two,'Watch turn').click();
    const viewers = [mirror(host),mirror(tv),mirror(two)];
    await Promise.all([one,...viewers].map(async scope=>{
      const notice = weekend(scope);
      await notice.waitFor();
      assert(await notice.locator('.weekly-notice-page').isVisible());
      assert.equal(await notice.locator('.newspaper-page').count(),0);
      const titleSize = await notice.locator('header h2').evaluate(title=>parseFloat(getComputedStyle(title).fontSize));
      if (scope === one || scope === viewers[2]) assert.equal(titleSize,16);
      else assert(titleSize >= 26,'Projected headings scale up on both TV surfaces');
    }));
    const playerNotice = weekend(one);
    const illustration = playerNotice.locator('img');
    const story = playerNotice.locator('h4');
    const [artBox,storyBox] = await Promise.all([illustration.boundingBox(),story.boundingBox()]);
    assert(artBox.y + artBox.height <= storyBox.y,'Portrait layout places the illustration above the story');
    await one.setViewportSize({width:844,height:390});
    await illustration.waitFor({state:'hidden'});
    await playerNotice.getByText('Weekend spending',{exact:false}).waitFor();
    await button(playerNotice,'Dismiss weekend').tap();
    await Promise.all(viewers.map(scope=>weekend(scope).waitFor({state:'hidden'})));
  } finally {
    await browser.close();
  }
});

test('weekend advances directly to newspaper or personal CBC on the phone, host and TV',{
  timeout:65_000,skip:!entry && 'Set FASTLANE_LAN_URL to a running FastLaneFamily server',
},async()=>{
  const browser = await openBrowser();
  try {
    const baseURL = new URL(entry).origin;
    const options = {baseURL,ignoreHTTPSErrors:true,reducedMotion:'reduce'};
    const host = await (await browser.newContext({...options,viewport:{width:1280,height:720}})).newPage();
    const tv = await host.context().newPage();
    await tv.setViewportSize({width:1920,height:1080});
    const one = await browser.newPage({...options,viewport:{width:390,height:844},isMobile:true,hasTouch:true});
    const two = await browser.newPage(options);
    for (const page of [one,two,host,tv]) page.setDefaultTimeout(10_000);
    const post = (page,path,data)=>page.request.post(path,{headers:{Origin:baseURL},data});
    const {snapshot:{code}} = await (await post(host,'/api/rooms',{capacity:2,mode:'turn-cast',openingProfile:'classic',seed:5})).json();
    for (const [page,name] of [[one,names[0]],[two,names[1]]]) {
      assert.equal((await post(page,'/api/join',{code,name})).status(),201);
    }
    assert((await post(host,'/api/host/display',{})).ok());
    await Promise.all([host.goto('/network'),tv.goto('/display'),one.goto('/network'),two.goto('/network')]);
    await button(host,'Start game').click();
    const screens = [one,mirror(host),mirror(tv)];
    const checkCard = selector=>Promise.all(screens.map(async scope=>{
      const card = scope.locator('.week-start-panel '+selector);
      await card.waitFor();
      assert.equal(await scope.locator('.weekly-notice-card').count(),1);
      const art = card.locator('img');
      await art.evaluate(image=>image.decode());
      await art.waitFor({state:'visible'});
      if (scope !== one) assert(await card.evaluate(node=>node.clientWidth > 600 &&
        parseFloat(getComputedStyle(node.querySelector('p')).fontSize) >= 22));
    }));
    for (const page of [one,two]) await button(page,'End Week').click();
    await checkCard('.weekend-card');
    await button(one,'Dismiss weekend').tap();
    await one.locator('.weekend-card').waitFor({state:'hidden'});
    await closeWeeklyUpdates(one);
    await tv.getByRole('heading',{name:'Main Street protest',exact:true}).waitFor();
    await mirror(tv).locator('.week-start-panel').waitFor({state:'hidden'});
    await button(one,'Close newspaper').tap();
    await pick(one,one,'Map view','Main Street');
    await button(one,'Cry Blame Compensate News').tap();
    await button(one,'Confirm trip').tap();
    const desk = one.locator('.press-desk');
    await desk.waitFor();
    const greeting = button(one,'Dismiss greeting');
    if (await greeting.isVisible()) await greeting.tap();
    await pick(one,one,'Player',names[1]);
    await desk.locator('[data-news-submit="cbcRival"]').tap();
    await one.getByText(/CBC accepted your tip/).first().waitFor();
    await button(one,'Close venue').tap();
    await button(one,'End Week').tap();
    await two.locator('.week-start-panel').waitFor();
    await closeWeeklyUpdates(two);
    await button(two,'End Week').click();
    await checkCard('.weekend-card');
    assert.equal(await button(one,'Start Week').count(),0);
    await button(one,'Dismiss weekend').tap();
    await checkCard('.cbc-news-card');
    assert.deepEqual((await (await tv.request.get('/api/display')).json()).cast.audio.notices,['failedtip']);
    await one.reload();
    await checkCard('.cbc-news-card');
    await button(one,'Dismiss CBC News').tap();
    await one.locator('.cbc-news-card').waitFor({state:'hidden'});
    await closeWeeklyUpdates(one);
    await one.locator('.week-start-panel').waitFor({state:'hidden'});
    await mirror(tv).locator('.week-start-panel').waitFor({state:'hidden'});
  } finally {
    await browser.close();
  }
});

test('a phone reconnects to its seat after the connection expires in the background',{
  timeout:55_000,skip:!entry && 'Set FASTLANE_LAN_URL to a running FastLaneFamily server',
},async()=>{
  const browser = await openBrowser();
  try {
    const baseURL = new URL(entry).origin;
    const host = await browser.newPage({baseURL,ignoreHTTPSErrors:true});
    const context = await browser.newContext({baseURL,ignoreHTTPSErrors:true,isMobile:true,hasTouch:true,viewport:{width:390,height:844}});
    const phone = await context.newPage();
    const post = (page,path,data)=>page.request.post(path,{headers:{Origin:baseURL},data});
    const {snapshot:{code}} = await (await post(host,'/api/rooms',{capacity:1,mode:'simultaneous'})).json();
    assert.equal((await post(phone,'/api/join',{code,name:'Returning Phone'})).status(),201);
    let transport;
    await phone.routeWebSocket('**/live',socket=>{ transport = socket.connectToServer(); });
    await Promise.all([host.goto('/network'),phone.goto('/network')]);
    await button(host,'Start game').click();
    await button(phone,'End Week').waitFor();
    const before = (await (await phone.request.get('/api/session')).json()).snapshot;

    await context.setOffline(true);
    transport.close();
    await host.getByText('Disconnected',{exact:true}).waitFor({timeout:35_000});
    const resumed = phone.waitForResponse(response=>new URL(response.url()).pathname === '/api/session/resume' && response.ok());
    await context.setOffline(false);
    const {snapshot:after} = await (await resumed).json();
    assert.equal(after.seat,before.seat);
    assert.equal(after.game.week,before.game.week);
    assert.equal(after.player.cash,before.player.cash);
    await host.getByText('Connected',{exact:true}).waitFor();
    await button(phone,'End Week').click();
    await phone.locator('.week-start-panel').waitFor();
    await closeWeeklyUpdates(phone);
    await hud(phone).getByText('Week 2',{exact:true}).waitFor();
    assert.equal((await post(host,'/api/host/kick',{code,seat:before.seat,week:2})).status(),200);
    assert.equal((await post(phone,'/api/session/resume',{code})).status(),401,'A removed player cannot reclaim the seat');
  } finally {
    await browser.close();
  }
});

async function trackAudio(context) {
  await context.addInitScript(() => {
    window.qaPlayedAudio = [];
    window.qaAudio = [];
    const NativeAudio = window.Audio;
    window.Audio = class extends NativeAudio {
      constructor(...args) {
        super(...args);
        window.qaAudio.push(this);
        this.addEventListener('playing',() => {
          if (!this.muted) window.qaPlayedAudio.push(this.currentSrc);
        });
      }
    };
  });
}

async function waitForAudio(page,fragment) {
  await page.waitForFunction(name => window.qaPlayedAudio.some(source => source.includes(name)),fragment);
}

async function checkTvComposition(tv,venueLabel) {
  const board = mirror(tv);
  const projection = await tv.locator('iframe[data-turn-cast]').boundingBox();
  const boxes = await Promise.all([
    board.locator('.hud.private').boundingBox(),
    board.locator('.map-frame').boundingBox(),
    board.locator(venueLabel).boundingBox(),
    board.locator('.map-clocks').boundingBox(),
    board.locator('[data-action="end"]').boundingBox(),
  ]);
  assert(projection && boxes.every(Boolean),'HUD, map, venue, clocks and End Week are all projected');
  const size = tv.viewportSize();
  const fits = (inner,outer) => inner.x >= outer.x - 1 && inner.y >= outer.y - 1 &&
    inner.x + inner.width <= outer.x + outer.width + 1 && inner.y + inner.height <= outer.y + outer.height + 1;
  assert(fits(projection,{x:0,y:0,...size}),'The entire scaled projection fits on the TV');
  for (const box of boxes) assert(fits(box,projection),'The mirrored interface fits inside the projection');
  const [hud,map,venue,clocks,end] = boxes;
  const left = hud.y < venue.y + venue.height - 1 ? hud.x + hud.width : projection.x;
  assert(venue.x >= left - 1 && venue.width >= (projection.x + projection.width - left) * .94,
    'The shop fills the TV stage beside or above the status panel');
  assert(venue.y + venue.height <= clocks.y + 1,'The venue leaves the clocks visible');
  assert(clocks.y >= map.y + map.height - 1,'The TV docks the clocks under the map like a desktop browser');
  assert(end.y >= venue.y + venue.height - 1 || end.x + end.width <= venue.x + 1,
    'End Week remains visible below or beside the shop');
}

async function checkTvSettingsScroll(page) {
  const viewport = page.viewportSize();
  await page.setViewportSize({width:680,height:245});
  const list = page.getByRole('region',{name:'TV settings list',exact:true});
  const up = button(page,'Scroll up');
  const down = button(page,'Scroll down');
  await down.waitFor();
  assert.equal(await up.getAttribute('aria-disabled'),'true');
  await down.press('Enter');
  assert(await list.evaluate(element=>element.scrollTop > 0),'Enter scrolls the settings content');
  for (let step = 0; step < 12 && await down.getAttribute('aria-disabled') !== 'true'; step++) await down.click();
  assert(await list.evaluate(element=>element.scrollTop + element.clientHeight >= element.scrollHeight - 1),'The last settings are reachable');
  for (let step = 0; step < 12 && await up.getAttribute('aria-disabled') !== 'true'; step++) await up.click();
  assert.equal(await list.evaluate(element=>element.scrollTop),0);
  assert(await down.isVisible(),'Scroll controls stay in view while the settings move');
  await page.setViewportSize(viewport);
}

function castPackets(page) {
  const received = [];
  page.on('websocket',socket => {
    if (new URL(socket.url()).pathname !== '/live') return;
    socket.on('framereceived',({payload}) => {
      const packet = JSON.parse(String(payload));
      if (packet.type === 'cast' && packet.frame) received.push(packet.frame);
    });
  });
  return received;
}

async function active(page,name) {
  await closeWeeklyUpdates(page);
  const end = button(page,'End Week');
  if (await button(page,'Close newspaper').isVisible()) await button(page,'Close newspaper').click();
  await end.waitFor();
  await hud(page).getByText(name,{exact:true}).waitFor();
}

async function waiting(page,name) {
  await page.getByText(`${name} is playing their turn.`,{exact:true}).waitFor();
  assert.equal(await hud(page).count(),0);
  assert.equal(await page.locator('.map-frame').count(),0,'The waiting screen does not show the active board');
  assert.equal(await page.locator('iframe[data-turn-cast]').count(),0);
}

async function watched(page,name) {
  await hud(mirror(page)).getByText(name,{exact:true}).waitFor();
  assert.equal(await hud(mirror(page)).getByText(names.find(player => player !== name),{exact:true}).count(),0);
}

test('the TV mirrors the active controller and waiting players choose whether to watch', {
  timeout:110_000,skip:!entry && 'Set FASTLANE_LAN_URL to a running FastLaneFamily server',
},async () => {
  const browser = await openBrowser();
  try {
    const baseURL = new URL(entry).origin;
    const options = {baseURL,ignoreHTTPSErrors:true};
    const host = await browser.newPage({...options,viewport:{width:1366,height:768},hasTouch:true});
    const one = await browser.newPage({...options,viewport:{width:430,height:800},isMobile:true,hasTouch:true});
    const two = await browser.newPage({...options,viewport:{width:600,height:800},isMobile:true,hasTouch:true});
    await Promise.all([host,one,two].map(page => trackAudio(page.context())));
    const packets = castPackets(two);
    const post = (page,path,data) => page.request.post(path,{data,headers:{Origin:baseURL}});

    await host.goto('/');
    await host.getByRole('link',modes).click();
    await button(host,'Without a TV').waitFor();
    await button(host,'With a TV').click();
    await waitForAudio(host,'introtheme');
    const setupMusicTime = await host.evaluate(()=>window.qaAudio.find(audio=>audio.currentSrc.includes('introtheme')).currentTime);
    const creation = host.waitForResponse(response => new URL(response.url()).pathname === '/api/rooms');
    await button(host,'Create room').click();
    const {snapshot:room} = await (await creation).json();
    assert.equal(room.mode,'turn-cast');
    assert.equal(room.capacity,2);
    assert.equal(room.role,'host');
    assert.equal((await post(host,'/api/host/start',{})).status(),409);

    for (const [page,name] of [[one,names[0]],[two,names[1]]]) {
      await page.goto('/network');
      await page.getByLabel('Room code',{exact:true}).fill(room.code);
      await button(page,'Find room').click();
      await page.getByLabel('Player name',{exact:true}).fill(name);
      assert.equal(await button(page,'Play intro music').count(),0);
      assert.equal(await page.evaluate(()=>window.qaAudio.length),0,'Looking up a room does not start audio');
      await button(page,'Join room').click();
      await page.getByText('Waiting for host to start',{exact:true}).waitFor();
    }

    const openDisplay = host.context().waitForEvent('page');
    await button(host,'Enable TV display').click();
    const tv = await openDisplay;
    await tv.setViewportSize({width:800,height:450});
    await tv.getByRole('heading',{name:`Room ${room.code}`,exact:true}).waitFor();
    await host.waitForFunction(time=>window.qaAudio.some(audio=>
      audio.currentSrc.includes('introtheme') && !audio.paused && audio.currentTime > time),setupMusicTime);
    assert.equal(await host.evaluate(()=>window.qaPlayedAudio.filter(src=>src.includes('introtheme')).length),1,
      'Creating the lobby, joining, and opening the TV do not restart the intro');
    assert.equal(await tv.evaluate(()=>window.qaPlayedAudio.filter(src=>src.includes('introtheme')).length),0,
      'The separate TV tab does not duplicate the lobby music on the host device');
    for (const page of [one,two]) {
      assert.deepEqual(await page.evaluate(()=>window.qaPlayedAudio),[],'Joining players are silent while waiting for the host');
    }
    await button(host,'Start game').click();
    await host.waitForFunction(()=>window.qaAudio.every(audio=>!audio.currentSrc.includes('introtheme') || audio.paused));
    await active(one,names[0]);
    assert.equal(await button(one,'Music').getAttribute('aria-pressed'),'false');
    assert.equal(await button(one,'Sound effects').getAttribute('aria-pressed'),'false');
    await waiting(two,names[0]);
    await watched(host,names[0]);
    await watched(tv,names[0]);
    assert.deepEqual(packets,[],'Opt-out seat receives no active presentation packets');

    const narrowControls = '(max-width: 720px), (max-height: 520px), (pointer: coarse) and (max-width: 1366px)';
    assert(await one.evaluate(query => matchMedia(query).matches,narrowControls));
    assert(await tv.evaluate(() => matchMedia('(pointer: coarse)').matches),'The test uses the TV touch-layout branch');
    assert(!await hud(mirror(tv)).evaluate((element,query) =>
      element.ownerDocument.defaultView.matchMedia(query).matches,narrowControls));
    const tvMap = mirror(tv).locator('.map-frame');
    assert.match(await tvMap.evaluate(element => getComputedStyle(element).backgroundImage),/\/assets\/[^"]+\.png/);
    assert.equal(await mirror(tv).locator('#board').getAttribute('inert'),'');
    const playerBarSize = await hud(one).evaluate(element => parseFloat(getComputedStyle(element).fontSize));
    const tvBarSize = await hud(mirror(tv)).evaluate(element => parseFloat(getComputedStyle(element).fontSize));
    assert(tvBarSize > playerBarSize,'The TV uses desktop typography for a phone controller');
    assert.equal(await one.locator('.map-clocks').count(),1);
    assert.equal(await one.locator('.hud + .map-clocks').count(),1);
    assert.equal(await mirror(tv).locator('.map-clocks').count(),1);
    assert.equal(await mirror(tv).locator('.map-shell > .map-clocks').count(),1);

    const denyHost = await post(host,'/api/action',{command:{id:'host-attempt',type:'endWeek',seat:1,week:1}});
    assert.equal(denyHost.status(),403);
    const denyInactive = await post(two,'/api/action',{command:{id:'waiting-attempt',type:'endWeek',seat:2,week:1}});
    assert(!denyInactive.ok() || (await denyInactive.json()).receipt.ok === false);

    await button(two,'Watch turn').click();
    await watched(two,names[0]);
    assert(packets.some(frame => frame.seat === 1));
    assert(packets.every(frame => frame.audio === undefined),'Player spectators receive visual frames without TV audio');
    assert(await hud(mirror(two)).evaluate((element,query) =>
      element.ownerDocument.defaultView.matchMedia(query).matches,narrowControls));
    const beforeWatchClick = await two.request.get('/api/session').then(response => response.json());
    const mirroredEndWeek = mirror(two).locator('[data-action="end"]');
    const box = await mirroredEndWeek.boundingBox();
    assert(box,'The cast still displays the active player’s End Week control');
    await two.mouse.click(box.x+box.width/2,box.y+box.height/2);
    const afterWatchClick = await two.request.get('/api/session').then(response => response.json());
    assert.equal(afterWatchClick.snapshot.game.active,beforeWatchClick.snapshot.game.active);

    await pick(one,one,'Map view','Main Street');
    await button(one,'Poutine Palace').click();
    const review = page => mirror(page).locator('[aria-label="Travel review"]');
    await Promise.all([host,tv,two].map(page => review(page).waitFor()));
    const trip = one.getByRole('dialog',{name:'Travel review',exact:true});
    await trip.getByRole('radio',{name:'Walk',exact:true}).check();
    await button(trip,'Confirm trip').click();
    await Promise.all([host,tv,two].map(page =>
      mirror(page).getByText('Traveling to Poutine Palace',{exact: false}).first().waitFor()));
    const travelPositions = await tv.evaluate(()=>new Promise(resolve=>{
      const positions = new Set();
      const screen = document.querySelector('iframe[data-turn-cast]');
      const timer = setInterval(()=>{
        const pawn = screen?.contentDocument?.querySelector('.pawn[data-pawn="1"]');
        if (pawn) positions.add(pawn.style.left+','+pawn.style.top);
      },16);
      setTimeout(()=>{
        clearInterval(timer);
        resolve(positions.size);
      },220);
    }));
    assert(travelPositions > 3,'TV travel moves across intermediate positions');
    const venueLabel = '[aria-label="Poutine Palace venue"]';
    const venue = one.locator(venueLabel);
    await venue.waitFor();
    await Promise.all([host,tv,two].map(page => mirror(page).locator(venueLabel).waitFor()));
    const tvControls = button(tv,'TV controls');
    assert.equal(await tvControls.getAttribute('aria-expanded'),'false');
    await tvControls.click();
    assert.equal(await tvControls.getAttribute('aria-expanded'),'true');
    const hostControls = button(host,'TV controls');
    assert.equal(await hostControls.getAttribute('aria-expanded'),'false');
    await hostControls.click();
    assert.equal(await hostControls.getAttribute('aria-expanded'),'true');
    await checkTvSettingsScroll(tv);
    await checkTvSettingsScroll(host);
    await button(host,'Enable TV audio').click();
    const enableAudio = button(tv,'Enable TV audio');
    if (await enableAudio.isVisible()) await enableAudio.click();
    await waitForAudio(tv,'poutinepalace');
    const background = mirror(tv).locator(`${venueLabel} .portrait-background`);
    await background.evaluate(image => image.decode());
    assert(await background.evaluate(image => image.naturalWidth > 0));
    const dismiss = button(venue,'Dismiss greeting');
    if (await dismiss.isVisible()) await dismiss.click();
    const tvPawn = mirror(tv).locator('.pawn[data-pawn="1"]');
    const pawnBeforeUpdate = await tvPawn.elementHandle();
    await button(venue,/^Garden Salad Poutine/).click();
    for (const page of [host,tv,two]) {
      await mirror(page).locator(`${venueLabel} .item-art[alt="Garden Salad Poutine"]`).waitFor();
    }
    await button(venue,/^Buy Garden Salad Poutine/).click();
    for (const page of [host,tv,two]) {
      await mirror(page).getByText(/Bought Garden Salad Poutine for \$\d+\.\d{2}/).first().waitFor();
    }
    assert(await tvPawn.evaluate((pawn,previous)=>pawn === previous,pawnBeforeUpdate),'Live updates reuse the pawn on the same map');
    await waitForAudio(tv,'sfx_buy');
    assert.equal(await tvControls.getAttribute('aria-expanded'),'true','A purchase leaves the TV controls open');
    for (const page of [one,two]) {
      assert.deepEqual(await page.evaluate(() => window.qaPlayedAudio),[],'Controllers default to silent in a TV room');
    }
    assert.equal(await host.evaluate(() => window.qaPlayedAudio.some(source => /poutinepalace|sfx_buy/.test(source))),false,
      'The dedicated TV owns audio when its host tab is also open');
    await checkTvComposition(tv,venueLabel);

    await button(two,'Stop watching').click();
    await waiting(two,names[0]);
    const afterOptOut = packets.length;
    await button(venue,'Close venue').click();
    await mirror(host).locator(venueLabel).waitFor({state:'hidden'});
    assert.equal(packets.length,afterOptOut,'Opting out stops subsequent cast updates');

    await pick(one,one,'Map view','Campus & Civic');
    await button(one,'Bovine University').click();
    await button(trip,'Confirm trip').click();
    const campus = one.getByRole('region',{name:'Bovine University venue',exact:true});
    await pick(one,campus,'Category','Technology');
    assert.equal(await mirror(tv).locator('[data-touch-select-trigger]').count(),0);
    await button(campus,'Show education tree').click();
    const tree = mirror(tv).locator('canvas.course-links:not([hidden])');
    await tree.waitFor();
    assert(await tree.evaluate(canvas => canvas.width > 0 && canvas.height > 0 &&
      canvas.getContext('2d').getImageData(0,0,canvas.width,canvas.height).data.some((alpha,index) => index % 4 === 3 && alpha > 0)),
    'The TV redraws prerequisite lines for its own venue layout');
    await button(campus,'Close venue').click();

    await pick(one,one,'Map view','West End');
    await button(one,'West End Park').click();
    await button(trip,'Confirm trip').click();
    const park = one.getByRole('region',{name:'West End Park venue',exact:true});
    await park.locator('[data-action="relax-for-week"]').click();
    await waitForAudio(tv,'sfx_endturn');

    const projection = tv.locator('iframe[data-turn-cast]');
    const previousFrame = await projection.elementHandle();
    let pauseCast = true;
    await tv.route(url=>url.pathname === '/api/display',async route=>{
      const response = await route.fetch();
      if (!pauseCast || !response.ok()) return route.fulfill({response});
      const data = await response.json();
      if (data.snapshot.game?.active === 2) data.cast = null;
      return route.fulfill({response,json:data});
    });
    await button(park,'Close venue').click();
    await waiting(one,names[1]);
    await active(two,names[1]);
    await projection.waitFor({state:'hidden'});
    assert.equal(await projection.count(),1,'The TV keeps its projection loaded during the gap');
    assert(await tv.locator('#board > .map-viewport .map-frame').isVisible(),'The public map shows while the next turn loads');
    assert.equal(await hud(mirror(tv)).count(),0,'The outgoing turn is cleared immediately');
    assert.equal(await tv.locator('#board > .map-viewport .pawn[data-pawn="1"]').count(),0);
    pauseCast = false;
    await watched(host,names[1]);
    await watched(tv,names[1]);
    assert.equal(await mirror(tv).locator('.pawn[data-pawn="1"]').count(),0);
    assert.equal(await tv.evaluate(()=>window.qaPlayedAudio.filter(source=>source.includes('sfx_endturn')).length),1);
    assert(await projection.evaluate((element,previous)=>element === previous,previousFrame),'The incoming turn reuses the same iframe');
    await tv.unrouteAll({behavior:'wait'});
    assert.equal(await tvControls.getAttribute('aria-expanded'),'true','The TV controls stay open during the turn handoff');
    assert.equal(await hostControls.getAttribute('aria-expanded'),'true','The host controls stay open during the turn handoff');
    assert.equal(await mirror(tv).locator(venueLabel).count(),0,'A handoff clears the previous venue');

    await two.reload();
    await active(two,names[1]);
    await watched(tv,names[1]);
    await button(two,'End Week').click();
    await active(one,names[0]);
    await watched(tv,names[0]);
    await waiting(two,names[0]);
    assert.equal((await (await one.request.get('/api/session')).json()).snapshot.game.week,2);
    assert.equal(await tv.evaluate(() => window.qaPlayedAudio.filter(source => source.includes('sfx_buy')).length),1,
      'TV polling and handoffs do not replay a purchase sound');

    await button(tv,`Kick player ${names[1]}`).click();
    const kick = tv.getByRole('dialog',{name:'Kick player',exact:true});
    await kick.getByText(new RegExp(names[1])).waitFor();
    await pick(one,one,'Map view','Main Street');
    await mirror(tv).locator('.map-frame[data-map="main"]').waitFor();
    await button(kick,'Confirm kick').click();
    await two.getByText('You were removed by the host.',{exact:true}).waitFor();

    const {cast} = await (await tv.request.get('/api/display')).json();
    const fallbackTrack = cast?.audio?.music?.track;
    assert(fallbackTrack,'An active music cue is available to the host before the TV closes');
    const hostMusicPlays = await host.evaluate(track =>
      window.qaPlayedAudio.filter(source => source.includes(track)).length,fallbackTrack);
    await tv.close();
    await host.waitForFunction(({track,previous}) =>
      window.qaPlayedAudio.filter(source => source.includes(track)).length > previous,
    {track:fallbackTrack,previous:hostMusicPlays},{timeout:15_000});
  } finally {
    await browser.close();
  }
});
