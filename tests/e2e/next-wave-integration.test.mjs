import assert from 'node:assert/strict';
import {spawn} from 'node:child_process';
import {once} from 'node:events';
import {existsSync} from 'node:fs';
import {mkdtemp,realpath,rm} from 'node:fs/promises';
import {createServer} from 'node:net';
import {tmpdir} from 'node:os';
import {dirname,join} from 'node:path';
import {setTimeout as delay} from 'node:timers/promises';
import test from 'node:test';
import {WebSocket} from 'ws';
import {openBrowser} from './browser.mjs';

const entry = process.env.FASTLANE_LAN_URL;
const stage = entry ? new URL(entry) : undefined;
const options = {timeout:55_000,skip:!stage && 'Set FASTLANE_LAN_URL to the compiled authority'};
const button = (scope,name) => scope.getByRole('button',{name,exact:true});
const firefox = process.env.FASTLANE_FIREFOX ?? 'C:/Program Files/Mozilla Firefox/firefox.exe';

async function inBrowser(run) {
  const browser = await openBrowser();
  try {
    const makePage = () => browser.newPage({baseURL:stage.origin,ignoreHTTPSErrors:true,
      viewport:{width:1280,height:720},reducedMotion:'reduce'});
    await run(makePage);
  } finally {
    await browser.close();
  }
}

async function snapshot(page) {
  const response = await page.request.get('/api/session');
  assert.equal(response.status(),200);
  return (await response.json()).snapshot;
}

async function withRoom(names,run) {
  await inBrowser(async makePage=>{
    const host = await makePage();
    const headers = {Origin:stage.origin};
    const create = await host.request.post('/api/rooms',{headers,data:{mode:'simultaneous',capacity:names.length,seed:42}});
    assert.equal(create.status(),201);
    const {code} = (await create.json()).snapshot;
    const players = [];
    for (const name of names) {
      const page = await makePage();
      const joined = await page.request.post('/api/join',{headers,data:{code,name}});
      assert.equal(joined.status(),201);
      players.push(page);
    }
    await host.goto('/network');
    await Promise.all(players.map(page=>page.goto('/network')));
    await button(host,'Start game').click();
    try {
      await Promise.all(players.map(page=>button(page,'End Week').waitFor({timeout:15_000})));
      await run({host,players,headers,code});
    } finally {
      const current = await snapshot(host);
      if (current.game?.phase !== 'over') {
        for (const seat of current.seats) {
          const fresh = await snapshot(host);
          const response = await host.request.post('/api/host/kick',{headers,data:{seat:seat.id,week:fresh.game.week}});
          assert.equal(response.status(),200);
        }
      }
    }
  });
}

test('E046 compiled entries only load their own application module and TV requests only its public feed',options,async()=>{
  await inBrowser(async makePage=>{
    for (const [entryPath,entryModule] of [['/','local'],['/network','network-play'],['/display/','display']]) {
      const page = await makePage();
      const fetched = [];
      page.on('request',request=>fetched.push({path:new URL(request.url()).pathname,type:request.resourceType()}));
      try {
        if (entryModule === 'display') {
          const poll = page.waitForResponse(response=>new URL(response.url()).pathname === '/api/display');
          await page.goto(entryPath);
          assert.equal((await poll).status(),401);
          await page.getByText('Open the TV display from the host controls.',{exact:true}).waitFor();
        } else {
          await page.goto(entryPath);
          await page.waitForFunction(module=>performance.getEntriesByType('resource')
            .some(entry=>new URL(entry.name).pathname.startsWith('/assets/'+module+'-') && entry.name.endsWith('.js')),entryModule);
        }
        const scripts = fetched.filter(({type})=>type==='script').map(({path})=>path);
        const modules = scripts.flatMap(path=>path.match(/^\/assets\/(local|network-play|display)-[^/]+\.js$/)?.[1] ?? []);
        assert.deepEqual(modules,[entryModule],JSON.stringify(scripts));
        if (entryModule === 'display') {
          assert(fetched.some(({path})=>path==='/api/display'));
          assert.deepEqual(fetched.filter(({path})=>path.startsWith('/api/') && path!=='/api/display'),[]);
          assert.equal(await page.locator('.hud').count(),0);
        }
      } finally {
        await page.close();
      }
    }
  });
});

test('E047 the host cannot apply a previous-week Kick review after the weekly barrier',options,async()=>{
  await withRoom(['Week Kick Cedar','Week Kick Maple'],async({host,players})=>{
    const kick = button(host,'Kick player Week Kick Cedar');
    const review = host.getByRole('dialog',{name:'Kick player',exact:true});
    await kick.focus();
    await host.keyboard.press('Enter');
    await review.getByText(/Week 1\?/).waitFor();
    await Promise.all(players.map(page=>button(page,'End Week').click()));
    await host.getByText(/^Week 2 ·/).waitFor();
    assert.match(await review.innerText(),/Week 1\?/);
    const rejected = host.waitForResponse(response=>new URL(response.url()).pathname === '/api/host/kick');
    await button(review,'Confirm kick').press('Enter');
    const response = await rejected;
    assert.equal(response.status(),409);
    assert.deepEqual(response.request().postDataJSON(),{seat:1,week:1});
    const active = await snapshot(host);
    assert.equal(active.game.week,2);
    assert.deepEqual(active.seats.map(({name})=>name),['Week Kick Cedar','Week Kick Maple']);
    assert.deepEqual(active.game.seats.map(({id})=>id),[1,2]);
    await kick.focus();
    await host.keyboard.press('Enter');
    await review.getByText(/Week 2\?/).waitFor();
    assert(await review.evaluate(node=>node.contains(document.activeElement)));
    await button(review,'Cancel').press('Enter');
    await review.waitFor({state:'detached'});
    assert(await kick.evaluate(node=>node===document.activeElement));
    assert.equal((await snapshot(host)).revision,active.revision);
  });
});

async function eventually(check,label,timeout=8_000) {
  const deadline = Date.now()+timeout;
  while (Date.now()<deadline) {
    const result = await check();
    if (result) return result;
    await delay(65);
  }
  throw new Error('Did not observe '+label);
}

async function unusedPort() {
  const listener=createServer().listen(0,'127.0.0.1');
  await once(listener,'listening');
  const {port}=listener.address();
  await new Promise((resolve,reject)=>listener.close(error=>error ? reject(error) : resolve()));
  return port;
}

async function firefoxSocket(port) {
  const socket=new WebSocket(`ws://127.0.0.1:${port}/session`,{handshakeTimeout:700});
  try {
    await once(socket,'open');
    return socket;
  } catch {
    socket.terminate();
    return null;
  }
}

function commands(socket) {
  let sequence=0;
  return (method,params={})=>new Promise((resolve,reject)=>{
    const id=++sequence;
    function receive(payload) {
      const message=JSON.parse(String(payload));
      if (message.id!==id) return;
      clearTimeout(timeout);
      socket.off('message',receive);
      if (message.type==='success') resolve(message.result);
      else reject(new Error(`${method}: ${message.error} ${message.message}`));
    }
    const timeout=setTimeout(()=>{
      socket.off('message',receive);
      reject(new Error('Firefox BiDi timed out at '+method));
    },6_000);
    socket.on('message',receive);
    socket.send(JSON.stringify({id,method,params}));
  });
}

test('E048 installed Firefox clean TV tracks authorized Week 2 while another controller remains active',{
  ...options,skip:options.skip || (!existsSync(firefox) && 'Set FASTLANE_FIREFOX to installed Firefox'),
},async()=>{
  await withRoom(['Firefox Display Cedar','Firefox Display Maple'],async({host,players,headers,code})=>{
    const temp = await realpath(tmpdir());
    const profile = await realpath(await mkdtemp(join(temp,'fastlane-firefox-display-')));
    assert.equal(dirname(profile),temp);
    const port = await unusedPort();
    const browser = spawn(firefox,['-wait-for-browser','-headless','-no-remote','-profile',profile,'--remote-debugging-port',String(port),'about:blank'],
      {stdio:'ignore',windowsHide:true});
    let socket;
    try {
      const grant = await host.request.post('/api/host/display',{headers,data:{}});
      assert.equal(grant.status(),200);
      const keyed = (await host.context().cookies()).find(cookie=>cookie.name==='flf_display');
      assert(keyed);
      socket = await eventually(()=>firefoxSocket(port),'installed Firefox BiDi',12_000);
      const send = commands(socket);
      const {capabilities} = await send('session.new',{capabilities:{alwaysMatch:{acceptInsecureCerts:stage.protocol==='https:'}}});
      assert.equal(capabilities.browserName,'firefox');
      console.log('Firefox '+capabilities.browserVersion);
      const {context} = (await send('browsingContext.getTree')).contexts[0];
      await send('browsingContext.navigate',{context,url:new URL('/display',stage).href,wait:'complete'});
      await send('storage.setCookie',{partition:{type:'context',context},cookie:{
        name:keyed.name,value:{type:'string',value:keyed.value},domain:keyed.domain,path:keyed.path,
        httpOnly:keyed.httpOnly,secure:keyed.secure,sameSite:keyed.sameSite.toLowerCase(),
      }});
      const read = async expression=>{
        const result = await send('script.evaluate',{expression,target:{context},awaitPromise:true});
        assert.equal(result.type,'success',expression);
        return result.result.value;
      };
      const status = "document.querySelector('.room-banner p')?.textContent.trim()";
      const shown = (week)=>read(`(${status})?.startsWith(${JSON.stringify(week+' ·')})`);
      await eventually(()=>shown('Week 1'),'first TV week');
      assert.equal(await read("document.querySelector('.room-banner h1').textContent"),'Room '+code);
      await Promise.all(players.map(page=>button(page,'End Week').click()));
      await eventually(()=>shown('Week 2'),'next authorized TV week');
      await Promise.all(players.map(page=>button(page,'End Week').waitFor({timeout:15_000})));
      const publicView = JSON.parse(await read("fetch('/api/display').then(r=>r.json()).then(body=>JSON.stringify(body.snapshot))"));
      assert.equal(publicView.game.week,2);
      assert.equal(publicView.game.phase,'active');
      assert.equal(publicView.role,'display');
      assert.equal(publicView.seats.length,2);
      assert.doesNotMatch(JSON.stringify(publicView),/"(?:cash|minutes|player|ledger|receipts)"\s*:/);
      assert.equal(await read("fetch('/api/session').then(r=>r.status)"),401);
      assert.equal(await read("document.querySelectorAll('.hud,button').length"),0);
      assert.equal((await snapshot(players[1])).player.id,2);
    } finally {
      socket?.terminate();
      if (browser.exitCode===null && browser.signalCode===null) {
        browser.kill();
        await Promise.race([once(browser,'exit'),delay(4_000)]);
      }
      await rm(profile,{recursive:true,force:true,maxRetries:8,retryDelay:150});
    }
  });
});
