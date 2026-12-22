import assert from 'node:assert/strict';
import {readFile} from 'node:fs/promises';
import {setTimeout as delay} from 'node:timers/promises';
import test from 'node:test';
import {openBrowser} from './browser.mjs';

const entry = process.env.FASTLANE_LAN_URL;
const button = (scope,name)=>scope.getByRole('button',{name,exact:true});
const tvControls = page=>page.getByRole('button',{name:/^TV controls/});
const names = ['TV Cedar','TV Maple'];

async function publicDisplay(page) {
  const reply = await page.request.get('/api/display');
  assert.equal(reply.status(),200);
  return (await reply.json()).snapshot;
}

test('TV refreshes rejoin controls on compact polls and reloads the board on mismatch or resume',{
  timeout:25_000,skip:!entry && 'Set FASTLANE_LAN_URL to a running game',
},async()=>{
  const browser = await openBrowser();
  try {
    const baseURL = new URL(entry).origin;
    const tv = await browser.newPage({baseURL,ignoreHTTPSErrors:true});
    const headers = {Origin:baseURL};
    const created = await tv.request.post('/api/rooms',{headers,data:{capacity:2}});
    const {snapshot:{code}} = await created.json();
    assert((await tv.request.post('/api/host/display',{headers,data:{code}})).ok());
    const polls = [];
    let inject = 'pending';
    await tv.route('**/api/display',async route=>{
      const response = await route.fetch();
      const json = await response.json();
      const compact = Boolean(json.snapshot.unchanged);
      polls.push({compact,header:route.request().headers()['x-display-revision']});
      if (compact && inject === 'pending') json.pendingRejoins = [{id:'sample',seat:1,name:'Cedar'}];
      if (compact && inject === 'mismatch') {
        json.snapshot.revision++;
        inject = '';
      }
      await route.fulfill({response,json});
    });
    await tv.goto('/display');
    await button(tv,'TV controls (1 rejoin)').waitFor();
    inject = '';
    await button(tv,'TV controls').waitFor();
    assert.equal(polls[0].compact,false);
    assert.equal(polls[1].compact,true);
    const fullPoll = ()=>tv.waitForRequest(request=>new URL(request.url()).pathname === '/api/display' &&
      !request.headers()['x-display-revision'],{timeout:5000});
    const recovery = fullPoll();
    inject = 'mismatch';
    await recovery;
    await tv.waitForRequest(request=>Boolean(request.headers()['x-display-revision']),{timeout:5000});
    const resume = fullPoll();
    await tv.evaluate(()=>{
      window.dispatchEvent(new PageTransitionEvent('pagehide',{persisted:true}));
      window.dispatchEvent(new PageTransitionEvent('pageshow',{persisted:true}));
    });
    await resume;
    await tv.waitForRequest(request=>Boolean(request.headers()['x-display-revision']),{timeout:5000});
    await tv.unrouteAll({behavior:'wait'});
    assert(await tvControls(tv).isVisible());
  } finally { await browser.close(); }
});

test('TV mode keeps the screen awake while visible and releases it on exit',{
  timeout:25_000,skip:!entry && 'Set FASTLANE_LAN_URL to a running game',
},async()=>{
  const browser = await openBrowser();
  try {
    const baseURL = new URL(entry).origin;
    const options = {baseURL,ignoreHTTPSErrors:true};
    const [host,tv,unsupported] = await Promise.all(Array.from({length:3},()=>browser.newPage(options)));
    const headers = {Origin:baseURL};
    const created = await host.request.post('/api/rooms',{headers,data:{capacity:1}});
    assert.equal(created.status(),201);
    const {snapshot:{code}} = await created.json();
    assert((await host.request.post('/api/host/display',{headers,data:{code}})).ok());
    const credential = (await host.context().cookies()).filter(cookie=>cookie.name==='flf_display');
    await Promise.all([tv,unsupported].map(page=>page.context().addCookies(credential)));
    await tv.addInitScript(()=>{
      window.wakeTest = {requests:0,releases:0,deny:false,visibility:'visible'};
      Object.defineProperty(document,'visibilityState',{get:()=>window.wakeTest.visibility});
      Object.defineProperty(navigator,'wakeLock',{value:{async request(type){
        if (type !== 'screen') throw Error('Expected a screen lock');
        window.wakeTest.requests++;
        if (window.wakeTest.deny) throw new DOMException('Request denied','NotAllowedError');
        const lock = new EventTarget();
        lock.released = false;
        lock.release = async ()=>{
          if (lock.released) return;
          lock.released = true;
          window.wakeTest.releases++;
          sessionStorage.setItem('wake-test-releases',String(window.wakeTest.releases));
          lock.dispatchEvent(new Event('release'));
        };
        return lock;
      }}});
    });
    await unsupported.addInitScript(()=>Object.defineProperty(navigator,'wakeLock',{value:undefined}));
    await Promise.all([tv.goto('/display'),unsupported.goto('/display')]);
    await Promise.all([tvControls(tv).click(),tvControls(unsupported).click()]);
    const control = tv.getByRole('checkbox',{name:'Keep screen awake',exact:true});
    const status = tv.locator('[data-screen-awake-status]');
    await status.getByText('Keep-awake is active.',{exact:true}).waitFor();
    assert(await control.isChecked());
    await unsupported.getByText('This browser does not support keep-awake.',{exact:true}).waitFor();
    await button(tv,'Hide players').press('Enter');
    assert.deepEqual(await tv.evaluate(()=>[window.wakeTest.requests,window.wakeTest.releases]),[1,0]);
    await button(tv,'Show players').press('Enter');
    await tv.evaluate(()=>{
      window.wakeTest.visibility = 'hidden';
      document.dispatchEvent(new Event('visibilitychange'));
    });
    await status.getByText('Keep-awake is paused.',{exact:true}).waitFor();
    await tv.evaluate(()=>{
      window.wakeTest.visibility = 'visible';
      window.wakeTest.deny = true;
      document.dispatchEvent(new Event('visibilitychange'));
    });
    await status.getByText(/Keep-awake was declined/).waitFor();
    await control.uncheck();
    await status.getByText('Keep-awake is off.',{exact:true}).waitFor();
    await tv.evaluate(()=>window.wakeTest.deny = false);
    await control.check();
    await status.getByText('Keep-awake is active.',{exact:true}).waitFor();
    assert.deepEqual(await tv.evaluate(()=>[window.wakeTest.requests,window.wakeTest.releases]),[3,1]);
    await tv.getByRole('link',{name:'Exit TV display',exact:true}).click();
    await tv.waitForURL('**/network?from=tv');
    assert.equal(await tv.evaluate(()=>sessionStorage.getItem('wake-test-releases')),'2');
  } finally {
    await browser.close();
  }
});

test('new public issues play only the news sound on the host or TV',{
  timeout:55_000,skip:!entry && 'Set FASTLANE_LAN_URL to a running game',
},async()=>{
  const browser = await openBrowser();
  try {
    const baseURL = new URL(entry).origin;
    const options = {baseURL,ignoreHTTPSErrors:true,reducedMotion:'reduce'};
    const context = await browser.newContext(options);
    const host = await context.newPage();
    const tv = await context.newPage();
    const player = await browser.newPage(options);
    for (const page of [host,tv,player]) page.setDefaultTimeout(8_000);
    const post = (page,path,data) => page.request.post(path,{data,headers:{Origin:baseURL}});
    for (const page of [host,tv]) await page.addInitScript(()=>{
      window.newsAudio = [];
      const NativeAudio = Audio;
      window.Audio = class extends NativeAudio {
        constructor(...args) {
          super(...args);
          window.newsAudio.push(this);
        }
      };
    });
    const created = await post(host,'/api/rooms',{capacity:1,seed:5});
    assert.equal(created.status(),201);
    const {snapshot:{code}} = await created.json();
    assert.equal((await post(player,'/api/join',{code,name:'News Controller'})).status(),201);
    assert((await post(host,'/api/host/display',{code})).ok());
    await Promise.all([host.goto('/network'),tv.goto('/display'),player.goto('/network')]);
    await host.bringToFront();
    await button(host,'Start game').click();
    const openWeek = async week => {
      const start = button(player.getByRole('dialog',{name:'Start Week',exact:true}),'Start Week');
      const hud = player.locator('.hud').getByText(`Week ${week}`,{exact:true});
      await start.or(hud).waitFor();
      if (await start.isVisible()) await start.click();
      await hud.waitFor();
    };
    const endWeek = async week => {
      await openWeek(week);
      const response = await post(player,'/api/action',{command:{type:'endWeek',id:`news-week-${week}`,week,seat:1}});
      assert((await response.json()).receipt.settled);
    };
    const paper = page=>page.getByRole('complementary',{name:'Public news',exact:true});
    const plays = async (page,track)=>{
      try {
        await page.waitForFunction(track=>window.newsAudio.some(media=>
          media.currentSrc.includes(track) && media.currentTime > 0.04 && media.duration > 0),track);
      } catch (error) {
        const media = await page.evaluate(()=>({focus:document.hasFocus(),audio:window.newsAudio.map(sound=>({
          source:sound.src,time:sound.currentTime,paused:sound.paused,
        }))}));
        throw new Error(`Expected ${track} playback on ${new URL(page.url()).pathname}: ${JSON.stringify(media)}`,{cause:error});
      }
    };
    const newsSoundCount = page=>page.evaluate(()=>window.newsAudio.filter(media=>media.src.includes('sfx_news')).length);
    const cbcMusicCount = page=>page.evaluate(()=>window.newsAudio.filter(media=>media.src.includes('cbcnews')).length);
    await endWeek(1);
    await openWeek(2);
    await Promise.all([host,tv].map(page=>paper(page).getByRole('heading',{name:'Main Street protest',exact:true}).waitFor()));
    const hostPaper = paper(host).getByRole('article',{name:'Newspaper front page'});
    assert.match(await hostPaper.innerText(),/Main Street protest/);
    await plays(host,'sfx_news');
    assert(await paper(host).getByRole('heading',{name:'Main Street protest',exact:true}).isVisible());
    assert.equal(await cbcMusicCount(host),0);
    assert.equal(await newsSoundCount(host),1);
    assert.equal(await newsSoundCount(tv),0);
    await button(paper(host),'Close newspaper').click();
    await button(paper(host),'Read newspaper').waitFor();

    await tv.bringToFront();
    await tv.keyboard.press('ArrowDown');
    await endWeek(2);
    await openWeek(3);
    await tv.getByText(/^Week 3\s/).first().waitFor();
    await delay(12_100);
    assert(await paper(tv).getByRole('heading',{name:'Main Street protest',exact:true}).isVisible());
    const closeButton = button(paper(tv),'Close newspaper');
    assert(await closeButton.evaluate(element=>element === document.activeElement));
    await tv.keyboard.press('Enter');
    await paper(tv).getByRole('heading',{name:'New Freight Route Cuts Delivery Costs',exact:true}).waitFor();
    assert(await closeButton.evaluate(element=>element === document.activeElement));
    await plays(tv,'sfx_news');
    assert.equal(await cbcMusicCount(tv),0);
    assert.equal(await newsSoundCount(tv),1);
    assert.equal(await newsSoundCount(host),1);
    for (const viewport of [{width:1920,height:1080},{width:640,height:360},{width:390,height:700}]) {
      await tv.setViewportSize(viewport);
      const [map, bulletin] = await paper(tv).evaluate(element=>[
        document.querySelector('.map-viewport').getBoundingClientRect().toJSON(),element.getBoundingClientRect().toJSON(),
      ]);
      assert(Math.abs(map.x + map.width/2 - bulletin.x - bulletin.width/2) < 2,`Bulletin is centered horizontally at ${viewport.width}px`);
      assert(Math.abs(map.y + map.height/2 - bulletin.y - bulletin.height/2) < 2,`Bulletin is centered vertically at ${viewport.height}px`);
      assert(bulletin.y + bulletin.height <= map.y + map.height, 'Bulletin stays above the footer');
    }
    await tv.setViewportSize({width:1280,height:720});
    await tv.reload();
    await paper(tv).getByRole('heading',{name:'New Freight Route Cuts Delivery Costs',exact:true}).waitFor();
    assert(await closeButton.evaluate(element=>element === document.activeElement));
    assert.equal(await newsSoundCount(tv),0);
    await tv.keyboard.press('Escape');
    await button(paper(tv),'Read newspaper').waitFor();
    assert.equal(await tv.locator('.public-newspaper').count(),0);
  } finally {
    await browser.close();
  }
});

test('the host can exit TV mode and approve a rejoin directly on the TV',{
  timeout:55_000,skip:!entry && 'Set FASTLANE_LAN_URL to a running game',
},async()=>{
  const browser = await openBrowser();
  try {
    const baseURL = new URL(entry).origin;
    const headers = {Origin:baseURL};
    const options = {baseURL,ignoreHTTPSErrors:true,reducedMotion:'reduce'};
    const hostContext = await browser.newContext(options);
    const [tv,player,returning,viewer] = await Promise.all([
      hostContext.newPage(),browser.newPage(options),browser.newPage(options),browser.newPage(options),
    ]);
    const created = await tv.request.post('/api/rooms',{headers,data:{capacity:2,mode:'simultaneous'}});
    assert.equal(created.status(),201);
    const {code} = (await created.json()).snapshot;
    assert.equal((await player.request.post('/api/join',{headers,data:{code,name:'TV Returning Player'}})).status(),201);
    assert.ok((await tv.request.post('/api/host/display',{headers,data:{}})).ok());
    await viewer.context().addCookies((await hostContext.cookies()).filter(cookie=>cookie.name==='flf_display'));
    await Promise.all([tv.goto('/display'),viewer.goto('/display'),player.goto('/network')]);
    assert.ok((await tv.request.post('/api/host/start',{headers,data:{}})).ok());
    await button(player,'End Week').waitFor();
    await viewer.getByText('Connected',{exact:true}).waitFor();
    await player.close();
    await tv.getByText('Disconnected',{exact:true}).waitFor({timeout:35_000});
    await returning.goto('/network?menu=1');
    await returning.getByLabel('Room code',{exact:true}).fill(code);
    await button(returning,'Find room').click();
    await button(returning,'Seat 1 · TV Returning Player').click();
    await button(returning,'Rejoin Seat 1').click();
    await returning.getByRole('heading',{name:'Waiting for host approval',exact:true}).waitFor();
    await tv.getByRole('button',{name:'TV controls (1 rejoin)',exact:true}).click();
    const approve = button(tv,'Approve Seat 1');
    await approve.waitFor();
    assert.equal(await button(viewer,'Approve Seat 1').count(),0);
    const viewerPayload = await (await viewer.request.get('/api/display')).json();
    assert.equal(viewerPayload.hostControls,false);
    assert.equal(viewerPayload.pendingRejoins,undefined);
    assert.equal(viewerPayload.snapshot.pending,undefined);
    const hostPayload = await (await tv.request.get('/api/display')).json();
    const [{id:requestId}] = hostPayload.pendingRejoins;
    assert.equal((await viewer.request.post('/api/host/approve',{headers,data:{requestId,code}})).status(),401);

    await tv.getByRole('link',{name:'Exit TV display',exact:true}).click();
    await tv.getByRole('region',{name:'Host room controls',exact:true}).waitFor();
    await approve.waitFor();
    await tv.getByRole('link',{name:'Open TV display',exact:true}).click();
    await tv.getByRole('region',{name:'TV room status',exact:true}).waitFor();
    await tvControls(tv).click();
    await approve.click();
    await tv.getByText('Approved rejoin for TV Returning Player.',{exact:true}).waitFor();
    await button(returning,'End Week').waitFor();
    await approve.waitFor({state:'hidden'});
    const restored = (await (await returning.request.get('/api/session')).json()).snapshot;
    assert.equal(restored.seat,1);
    assert.equal(restored.game.week,1);
  } finally {
    await browser.close();
  }
});

for (const source of ['TV display','host browser']) test(`only the host can end the game from the ${source} and returns to the start screen`,{
  timeout:35_000,skip:!entry && 'Set FASTLANE_LAN_URL to a running game',
},async()=>{
  const browser = await openBrowser();
  try {
    const baseURL = new URL(entry).origin;
    const headers = {Origin:baseURL};
    const options = {baseURL,ignoreHTTPSErrors:true,reducedMotion:'reduce'};
    const hostContext = await browser.newContext(options);
    const [host,player,viewer] = await Promise.all([hostContext.newPage(),browser.newPage(options),browser.newPage(options)]);
    const created = await host.request.post('/api/rooms',{headers,data:{capacity:2,mode:'simultaneous'}});
    assert.equal(created.status(),201);
    const {code} = (await created.json()).snapshot;
    assert.equal((await player.request.post('/api/join',{headers,data:{code,name:'TV Controller'}})).status(),201);
    assert.ok((await host.request.post('/api/host/display',{headers,data:{}})).ok());
    const cookies = (await host.context().cookies()).filter(cookie=>cookie.name==='flf_display');
    await viewer.context().addCookies(cookies);
    const tv = await hostContext.newPage();
    await Promise.all([host.goto('/network'),player.goto('/network'),tv.goto('/display'),viewer.goto('/display')]);
    await button(host,'Start game').click();
    await button(player,'End Week').waitFor();
    await button(host,'Minimize host info').click();
    assert(await button(host,'End game').isVisible());
    await button(host,'Show host info').click();
    await tvControls(tv).click();
    await button(tv,'End game').waitFor();
    assert.equal((await viewer.request.post('/api/host/end',{headers,data:{code}})).status(),401);
    assert.equal((await player.request.post('/api/host/end',{headers,data:{code}})).status(),403);
    assert.equal((await host.request.post('/api/host/end',{headers,data:{code:'WRONGX'}})).status(),400);
    assert.equal(await button(viewer,'End game').count(),0);
    const endingPage = source === 'TV display' ? tv : host;
    await button(endingPage,'End game').click();
    const confirm = endingPage.getByRole('dialog',{name:'End game',exact:true});
    await button(confirm,'Cancel').click();
    assert.equal((await publicDisplay(tv)).game.phase,'active');
    await button(endingPage,'End game').click();
    await button(confirm,'End game for everyone').click();
    await Promise.all([host,tv].map(page=>button(page,'Play at the same time').waitFor()));
    assert.equal(new URL(tv.url()).pathname,'/network');
    await Promise.all([player,viewer].map(page=>page.getByText(/^Game ended by host/).waitFor()));
    const ended = await publicDisplay(viewer);
    assert.equal(ended.game.phase,'over');
    assert.equal(ended.endedByHost,true);
    assert.deepEqual(ended.game.winners,[]);
    assert.equal(await button(player,'End Week').count(),0);
    await viewer.reload();
    await viewer.getByText(/^Game ended by host/).waitFor();
    const repeated = await host.request.post('/api/host/end',{headers,data:{code}});
    assert.equal((await repeated.json()).snapshot.revision,ended.revision);
    assert.equal(await viewer.getByRole('link',{name:'New game',exact:true}).count(),0);

    await button(host,'Play at the same time').click();
    const newRoom = host.waitForResponse(reply=>new URL(reply.url()).pathname === '/api/rooms');
    await button(host,'Create room').click();
    assert.notEqual((await (await newRoom).json()).snapshot.code,code);
    const previousAdmission = await viewer.request.post('/api/admission',{headers,data:{code}});
    assert.equal((await previousAdmission.json()).ended,true);
  } finally {
    await browser.close();
  }
});

test('a standalone TV shows a quiet week, protest, later headline and victory across host reload',{
  timeout:80_000,skip:!entry && 'Set FASTLANE_LAN_URL to a running game',
},async()=>{
  const browser = await openBrowser();
  let host;
  try {
    const baseURL = new URL(entry).origin;
    const headers = {Origin:baseURL};
    const options = {baseURL,ignoreHTTPSErrors:true,viewport:{width:1366,height:768},reducedMotion:'reduce'};
    const [one,two,tv,briefingViewer,activeViewer] = await Promise.all(Array.from({length:5},()=>browser.newPage(options)));
    host = await browser.newPage(options);
    for (const page of [one,two,tv,host,briefingViewer,activeViewer]) page.setDefaultTimeout(9_000);
    const created = await host.request.post('/api/rooms',{headers,data:{capacity:2,mode:'simultaneous',seed:5,openingProfile:'guided'}});
    assert.equal(created.status(),201);
    const {code} = (await created.json()).snapshot;
    for (const [index,page] of [one,two].entries()) {
      const targets = index===0 ? {money:1,comfort:1,education:1,career:1} : {money:100,comfort:100,education:100,career:100};
      const joined = await page.request.post('/api/join',{headers,data:{code,name:names[index],targets}});
      assert.equal(joined.status(),201);
      await page.goto('/network');
      await page.getByText('Waiting for host to start',{exact:true}).waitFor();
    }
    await host.goto('/network');
    const opened = host.context().waitForEvent('page');
    await button(host,'Enable TV display').click();
    const popup = await opened;
    await popup.getByRole('heading',{name:`Room ${code}`,exact:true}).waitFor();
    const displayCookies = (await host.context().cookies()).filter(cookie=>cookie.name==='flf_display');
    await Promise.all([tv,briefingViewer,activeViewer].map(page=>page.context().addCookies(displayCookies)));
    await tv.goto('/display');
    await popup.close();
    await button(host,'Start game').click();
    await Promise.all([one,two].map(page=>button(page,'End Week').waitFor()));
    await tv.getByText(/Week 1/).first().waitFor();
    assert.equal((await publicDisplay(tv)).game.town.news,null);
    assert.deepEqual(await tv.getByRole('button').allTextContents(),['Hide players','TV controls']);
    const map = tv.locator('.map-frame');
    const crowd = map.locator('.road-protesters');
    const hostCrowd = host.locator('.map-frame .road-protesters');
    assert.equal(await crowd.count(),0);
    assert.equal(await hostCrowd.count(),0);

    async function endBoth() {
      await Promise.all([one,two].map(page=>button(page,'End Week').click()));
    }

    await endBoth();
    await tv.getByText('Main Street protest',{exact:true}).waitFor();
    await Promise.all([
      host.getByText(/^Week 2 briefing\s/).waitFor(),
      tv.getByText(/^Week 2 briefing\s/).waitFor(),
      briefingViewer.goto('/display'),
    ]);
    await briefingViewer.getByText(/^Week 2 briefing\s/).waitFor();
    await briefingViewer.getByRole('heading',{name:'Main Street protest',exact:true}).waitFor();
    const protest = await publicDisplay(tv);
    assert.equal(protest.game.week,2);
    assert.equal(protest.game.phase,'briefing');
    assert(protest.game.town.closed.length>0);
    assert(protest.game.town.closed.includes(protest.game.town.protest.road));
    await crowd.waitFor({state:'visible'});
    await hostCrowd.waitFor({state:'visible'});
    assert.equal(await crowd.getAttribute('aria-hidden'),'true');
    const sprite = crowd.locator('img');
    await sprite.evaluate(image=>image.decode());
    assert.equal(await sprite.evaluate(image=>image.naturalWidth),108);
    assert.equal(await sprite.evaluate(image=>getComputedStyle(image).animationName),'none');
    const painter = await readFile(new URL('../../reference/v1/fewsters-protester-art.js',import.meta.url),'utf8');
    const mismatches = await sprite.evaluate((image,source)=>{
      const original = document.createElement('canvas');
      new Function('canvas',source+'\npaintProtesterFrames(canvas);')(original);
      const port = document.createElement('canvas');
      port.width = original.width;
      port.height = original.height;
      port.getContext('2d').drawImage(image,0,0);
      const pixels = canvas=>canvas.getContext('2d').getImageData(0,0,canvas.width,canvas.height).data;
      const restored = pixels(port);
      return pixels(original).reduce((count,value,index)=>count+Number(Math.abs(value-restored[index])>1),0);
    },painter);
    assert.equal(mismatches,0);
    await host.reload();
    await button(host,'Kick player TV Cedar').waitFor();
    assert(await map.isVisible());
    assert.equal((await publicDisplay(tv)).game.town.news.title,protest.game.town.news.title);
    await tv.reload();
    await tv.getByText('Main Street protest',{exact:true}).waitFor();
    const afterReload = await publicDisplay(tv);
    assert.deepEqual(afterReload.game.town.closed,protest.game.town.closed);
    await crowd.waitFor({state:'visible'});
    await Promise.all([one,two].map(page=>page.locator('.hud').getByText('Week 2',{exact:true}).waitFor()));
    await activeViewer.goto('/display');
    const viewers = [host,tv,briefingViewer,activeViewer];
    for (const viewer of viewers) {
      await viewer.getByText(/^Week 2\s+·/).waitFor();
      await viewer.getByRole('heading',{name:'Main Street protest',exact:true}).waitFor();
      assert.equal(await viewer.getByText(/^Week 2 briefing\s/).count(),0);
    }
    for (const viewer of [briefingViewer,activeViewer]) {
      const joined = await publicDisplay(viewer);
      assert.equal(joined.game.phase,'active');
      assert.deepEqual(joined.game.town.news,protest.game.town.news);
      assert.deepEqual(joined.game.town.closed,protest.game.town.closed);
    }
    await endBoth();
    for (const viewer of [tv,briefingViewer,activeViewer]) await button(viewer,'Close newspaper').click();
    await tv.getByText('New Freight Route Cuts Delivery Costs',{exact:true}).waitFor();
    const freight = await publicDisplay(tv);
    assert.equal(freight.game.week,3);
    assert.equal(freight.game.town.news.title,'New Freight Route Cuts Delivery Costs');
    assert.equal(await crowd.count(),0);
    await hostCrowd.waitFor({state:'detached'});
    for (const viewer of [briefingViewer,activeViewer]) {
      await viewer.getByRole('heading',{name:'New Freight Route Cuts Delivery Costs',exact:true}).waitFor();
      assert.equal(await viewer.getByRole('heading',{name:'Main Street protest',exact:true}).count(),0);
      assert.equal(await viewer.locator('.road-protesters').count(),0);
    }
    await Promise.all([one,two].map(page=>page.locator('.hud').getByText('Week 3',{exact:true}).waitFor()));
    const weekNotice = one.locator('.weekly-notice-window [data-action^="dismiss-"]');
    while (await weekNotice.isVisible()) {
      const command = await weekNotice.getAttribute('data-action');
      const closeNotice = one.locator(`.weekly-notice-window [data-action="${command}"]`);
      await closeNotice.click();
      await closeNotice.waitFor({state:'detached'});
    }

    await one.getByRole('combobox',{name:'Map view',exact:true}).selectOption({label:'Campus & Civic'});
    await button(one,'Bovine University').click();
    const trip = one.getByRole('dialog',{name:'Travel review',exact:true});
    await trip.getByRole('radio',{name:'Walk',exact:true}).check();
    await button(trip,'Confirm trip').click();
    const campus = one.getByRole('region',{name:'Bovine University venue',exact:true});
    await button(campus.locator('.course-list'),'Programming Fundamentals').click();
    await button(campus,'Study Programming Fundamentals').click();
    await campus.locator('[data-course-row="course-programming"]').getByText('1/3',{exact:true}).waitFor();
    await button(campus,'Close venue').click();
    await campus.waitFor({state:'hidden'});
    const finalCommands = [];
    for (const page of [one,two]) {
      const settled = page.waitForResponse(response=>new URL(response.url()).pathname === '/api/action' &&
        response.request().postDataJSON()?.command?.type === 'endWeek');
      await button(page,'End Week').click();
      const response = await settled;
      const {receipt} = await response.json();
      assert(receipt.ok,receipt.message);
      finalCommands.push({data:response.request().postDataJSON(),receipt});
    }
    await tv.getByText(/^TV Cedar won\. Waiting/).waitFor();
    assert.equal(await button(one,'Keep playing').count(),0);
    await button(two,'Keep playing').waitFor();
    await button(two,'Stop playing').click();
    await tv.getByText(/^TV Cedar won ·/).waitFor();
    const final = await publicDisplay(tv);
    assert.equal(final.game.phase,'over');
    assert.deepEqual(final.game.winners,[1]);
    assert.equal(final.game.seats.length,2);
    assert(await map.isVisible());
    assert.doesNotMatch(JSON.stringify(final),/"(?:minutes|cash|ledger|hiring)"\s*:/);

    const beforeReload = (await (await one.request.get('/api/session')).json()).snapshot;
    assert.equal(beforeReload.game.phase,'over');
    await Promise.all([tv.reload(),one.reload()]);
    for (const page of [tv,one]) await page.getByText(/^TV Cedar won/).waitFor();
    assert.deepEqual((await publicDisplay(tv)).game,final.game);
    assert.equal(await one.locator('.hud').count(),0);
    for (const control of ['Ready','End Week','Phone','Work shift']) assert.equal(await button(one,control).count(),0);
    const replay = await one.request.post('/api/action',{headers,data:finalCommands[0].data});
    assert(replay.ok());
    assert.deepEqual((await replay.json()).receipt,finalCommands[0].receipt);
    const stale = await one.request.post('/api/action',{headers,data:{command:{...finalCommands[0].data.command,
      id:'terminal-fresh-attempt',quoteVersion:beforeReload.player.version}}});
    assert(stale.ok());
    const denied = await stale.json();
    assert.equal(denied.receipt.ok,false);
    assert.match(denied.receipt.message,/cannot act/i);
    assert.deepEqual(denied.snapshot.game,final.game);
    assert.deepEqual([denied.snapshot.player.cash,denied.snapshot.player.minutes,denied.snapshot.player.recap],
      [beforeReload.player.cash,beforeReload.player.minutes,beforeReload.player.recap]);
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
