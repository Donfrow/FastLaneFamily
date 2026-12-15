import assert from 'node:assert/strict';
import {spawn} from 'node:child_process';
import {once} from 'node:events';
import {existsSync} from 'node:fs';
import {mkdir,mkdtemp,realpath,rm,writeFile} from 'node:fs/promises';
import {createServer} from 'node:net';
import {tmpdir} from 'node:os';
import {dirname,join} from 'node:path';
import test from 'node:test';
import {setTimeout as delay} from 'node:timers/promises';
import {WebSocket} from 'ws';

const firefox = process.env.FASTLANE_FIREFOX ?? 'C:/Program Files/Mozilla Firefox/firefox.exe';
const entry = process.env.FASTLANE_WEB_URL ?? 'http://127.0.0.1:5173/';
const buttonByText = name => `[...document.querySelectorAll('button')].find(button=>button.textContent.trim()===${JSON.stringify(name)})`;

async function eventually(check,label,timeout=7_000) {
  const expires = Date.now()+timeout;
  while (Date.now()<expires) {
    const found = await check();
    if (found) return found;
    await delay(50);
  }
  throw new Error('Firefox did not reach '+label);
}

async function availablePort() {
  const listener = createServer().listen(0,'127.0.0.1');
  await once(listener,'listening');
  const {port} = listener.address();
  await new Promise((resolve,reject)=>listener.close(error=>error ? reject(error) : resolve()));
  return port;
}

async function openSessionSocket(port) {
  const candidate = new WebSocket(`ws://127.0.0.1:${port}/session`,{handshakeTimeout:750});
  try {
    await once(candidate,'open');
    return candidate;
  } catch {
    candidate.terminate();
    return null;
  }
}

function bidiCommand(socket) {
  let sequence = 0;
  return (method,params={})=>new Promise((resolve,reject)=>{
    const id = ++sequence;
    function receive(data) {
      const message = JSON.parse(String(data));
      if (message.id !== id) return;
      clearTimeout(timeout);
      socket.off('message',receive);
      if (message.type === 'success') resolve(message.result);
      else reject(new Error(method+' '+message.error+' '+message.message));
    }
    const timeout = setTimeout(()=>{
      socket.off('message',receive);
      reject(new Error('Firefox BiDi timed out at '+method));
    },6_000);
    socket.on('message',receive);
    socket.send(JSON.stringify({id,method,params}));
  });
}

test('installed Firefox plays through portrait, short landscape and native 200% zoom',{
  timeout:45_000,skip:!existsSync(firefox) && 'Set FASTLANE_FIREFOX to an installed Firefox executable',
},async()=>{
  const temp = await realpath(tmpdir());
  const profile = await realpath(await mkdtemp(join(temp,'fastlane-firefox-')));
  assert.equal(dirname(profile),temp);
  const port = await availablePort();
  const browser = spawn(firefox,['-wait-for-browser','-headless','-no-remote','-profile',profile,'--remote-debugging-port',String(port),'about:blank'],
    {stdio:['ignore','pipe','pipe'],windowsHide:true});
  let output = '';
  let socket;
  for (const stream of [browser.stdout,browser.stderr]) stream.on('data',data=>{output = (output+data).slice(-4000);});
  try {
    socket = await eventually(()=>openSessionSocket(port),'BiDi loopback listener',12_000).catch(error=>{
      throw new Error(`${error.message}; process status ${browser.exitCode ?? 'running'}; ${output.trim()}`);
    });
    const command = bidiCommand(socket);
    const session = await command('session.new',{capabilities:{alwaysMatch:{acceptInsecureCerts:new URL(entry).protocol==='https:'}}});
    assert.equal(session.capabilities.browserName,'firefox');
    assert.match(session.capabilities.browserVersion,/^\d+/);
    console.log(`Firefox ${session.capabilities.browserVersion}`);
    const {contexts} = await command('browsingContext.getTree');
    const context = contexts[0].context;
    const view = (width,height)=>command('browsingContext.setViewport',{context,viewport:{width,height},devicePixelRatio:1});
    const read = async expression=>{
      const result = await command('script.evaluate',{expression,target:{context},awaitPromise:true});
      assert.equal(result.type,'success',expression);
      return result.result.value;
    };
    await view(390,844);
    await command('browsingContext.navigate',{context,url:entry,wait:'complete'});
    await read("localStorage.setItem('flf-presentation', JSON.stringify({confirmTravelDestination:true}))");
    await command('browsingContext.reload',{context,wait:'complete'});
    for (const label of ['Play on one screen','Start game','Ready']) {
      const button = buttonByText(label);
      await eventually(()=>read(`Boolean(${button})`),label);
      await read(`${button}.click()`);
    }
    const target = '.map-viewport button[data-go="poutine"]';
    await eventually(()=>read(`Boolean(document.querySelector('${target}'))`),'Poutine Palace map destination');
    const point = JSON.parse(await read(`(()=>{const node=document.querySelector('${target}');const rect=node.getBoundingClientRect();
      const x=Math.round(rect.x+rect.width/2),y=Math.round(rect.y+rect.height/2);
      return JSON.stringify({x,y,hits:node.contains(document.elementFromPoint(x,y))});})()`));
    assert(point.hits);
    await command('input.performActions',{context,actions:[{id:'map-pointer',type:'pointer',parameters:{pointerType:'mouse'},
      actions:[{type:'pointerMove',x:point.x,y:point.y,origin:'viewport',duration:0},{type:'pointerDown',button:0},{type:'pointerUp',button:0}]}]});
    const review = '[aria-label="Travel review"]';
    await eventually(()=>read(`Boolean(document.querySelector('${review}'))`),'travel review');
    await read(`document.querySelector('${review} input[value="rideshare"]').click()`);
    await view(844,390);
    const bounds = await read(`(()=>{const dialog=document.querySelector('${review}');const rect=dialog.getBoundingClientRect();
      return rect.left>=0 && rect.top>=0 && rect.right<=innerWidth && rect.bottom<=innerHeight &&
        dialog.querySelector('input[value="rideshare"]').checked && dialog.textContent.includes('$13.00');})()`);
    assert(bounds);
    await read(`${buttonByText('Confirm trip')}.click()`);
    await eventually(()=>read(`Boolean(document.querySelector('.venue[data-venue="poutine"]'))`),'normal restaurant arrival');
    const stats = await read("document.querySelector('.hud .stats').textContent");
    assert.match(stats,/Cash\s*\$1989\.00/);
    assert.match(stats,/Hours\s*58h/);

    await read("document.querySelector('[aria-label=\"Close venue\"]').click()");
    await command('browsingContext.setViewport',{context,viewport:null,devicePixelRatio:null});
    const normalInnerWidth = await read('innerWidth');
    const normalRatio = await read('devicePixelRatio');
    const zoomExtension = join(profile,'qa-zoom');
    await mkdir(zoomExtension);
    await writeFile(join(zoomExtension,'manifest.json'),JSON.stringify({
      manifest_version:2,name:'FastLaneFamily disposable zoom fixture',version:'1.0',background:{scripts:['zoom.js']},
    }));
    await writeFile(join(zoomExtension,'zoom.js'),`browser.tabs.query({active:true,currentWindow:true})
      .then(([tab])=>browser.tabs.setZoom(tab.id,2));`);
    const temporary = await command('webExtension.install',{extensionData:{type:'path',path:zoomExtension}});
    try {
      await eventually(()=>read(`Math.abs(devicePixelRatio - ${normalRatio} * 2) < 0.02`),'native 200% page zoom');
      assert(Math.abs(await read('innerWidth') - normalInnerWidth/2)<=2);
      assert(await read(`(() => {
        const map = document.querySelector('#board').getBoundingClientRect();
        return [...document.querySelectorAll('.map-shortcut'),${buttonByText('End Week')}].every(node => {
          const rect = node.getBoundingClientRect();
          return rect.width>0 && rect.left>=map.left && rect.right<=map.right && rect.bottom<=map.bottom;
        });
      })()`));
      await read(`document.querySelector('[data-quick="home"]').click()`);
      await eventually(()=>read("Boolean(document.querySelector('.venue[data-venue=\"slum\"]'))"),'zoomed direct Home arrival');
      assert.equal(await read(`Boolean(document.querySelector('${review}'))`),false);
      await read("document.querySelector('[aria-label=\"Close venue\"]').click()");
      await read(`document.querySelector('[data-map-icon="city"]').click()`);
      await read(`document.querySelector('${target}').click()`);
      await eventually(()=>read(`Boolean(document.querySelector('${review}'))`),'zoomed ordinary map route review');
      assert(await read(`(() => {
        const rect = document.querySelector('${review}').getBoundingClientRect();
        return rect.width>0 && rect.left>=0 && rect.right<=innerWidth && rect.top>=0 && rect.bottom<=innerHeight;
      })()`));
      await read(`${buttonByText('Confirm trip')}.click()`);
      assert.equal(await read(`Boolean(document.querySelector('${review}'))`),false);
      await eventually(()=>read("Boolean(document.querySelector('.venue[data-venue=\"poutine\"]'))"),'zoomed restaurant arrival');
      assert(await read(`(() => {
        const close = document.querySelector('[aria-label="Close venue"]').getBoundingClientRect();
        return close.width>0 && close.left>=0 && close.right<=innerWidth && close.bottom<=innerHeight;
      })()`));
      await read("document.querySelector('[aria-label=\"Close venue\"]').click()");
      await read(`${buttonByText('End Week')}.click()`);
      await eventually(()=>read(`Boolean(${buttonByText('Ready')})`),'zoomed private handoff');
      console.log('Native page zoom 200%');
    } finally {
      await command('webExtension.uninstall',{extension:temporary.extension});
    }
    await command('session.end');
  } finally {
    socket?.terminate();
    if (browser.exitCode === null && browser.signalCode === null) {
      browser.kill();
      await Promise.race([once(browser,'exit'),delay(4_000)]);
    }
    await rm(profile,{recursive:true,force:true,maxRetries:5,retryDelay:100});
  }
});
