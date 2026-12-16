import assert from 'node:assert/strict';
import {spawn} from 'node:child_process';
import {once} from 'node:events';
import {mkdtemp, realpath, rm} from 'node:fs/promises';
import {createServer} from 'node:net';
import {tmpdir} from 'node:os';
import {dirname, join} from 'node:path';
import {DatabaseSync} from 'node:sqlite';
import test from 'node:test';
import {setTimeout as pause} from 'node:timers/promises';
import {openRooms} from '../../apps/server/rooms.mjs';
import {apply, beginWeek, projectPlayer} from '../../packages/game-core/index.ts';
import {openBrowser} from './browser.mjs';

const button = (scope, name) => scope.getByRole('button', {name, exact:true});
const dialog = (page, name) => page.getByRole('dialog', {name, exact:true});

function seedRoom(path) {
  const rooms = openRooms(':memory:', {grace:30000,briefing:300,changed:()=>{}});
  const now = Date.now();
  const {room,token:host} = rooms.create({capacity:2,mode:'simultaneous',seed:42,startingCash:500000},now);
  const tokens = ['Catch-up owner','Other tenant'].map((name,index)=>{
    const {token,seat} = rooms.join(room,name,index ? 'beanie' : 'cali',now);
    rooms.setPresence(room,seat,true,now);
    return token;
  });
  rooms.start(room,now);
  let match = beginWeek(room.match);
  let serial = 0;
  function command(action,seat=1) {
    const next = apply(match,{...action,id:`prepare-lease-${++serial}`,seat,week:match.week,quoteVersion:match.seats[seat-1].version},now);
    assert(next.receipt.ok,next.receipt.message);
    match = next.state;
    return next.receipt;
  }
  function nextWeek() {
    command({type:'endWeek'});
    command({type:'endWeek'},2);
    match = beginWeek(match);
  }
  // Use the same settlement boundaries as the shared two-lease finance fixture.
  match.seats[0].location = 'best';
  command({type:'buy',item:'best-laptop'});
  command({type:'buyPhone',itemId:'fewster-smart'});
  while (match.week < 4) nextWeek();
  match.seats[0].location = 'gated';
  assert.equal(command({type:'scheduleLease',home:'gated'}).amount,130000);
  match.seats[0].cash = 100000;
  nextWeek();
  while (match.week < 12) nextWeek();
  match.seats[0].cash = 90000;
  nextWeek();
  match.seats[0].cash = 200000;
  const owner = projectPlayer(match,1);
  assert.deepEqual([owner.home,owner.housing.arrears,owner.housing.currentDebt,owner.housing.dueWeek],['gated',52000,40000,16]);

  const savedRoom = {...room,match,briefingUntil:null};
  const db = new DatabaseSync(path);
  try {
    db.exec('CREATE TABLE rooms (code TEXT PRIMARY KEY, body TEXT NOT NULL) STRICT');
    db.prepare('INSERT INTO rooms (code, body) VALUES (?, ?)').run(room.code,JSON.stringify(savedRoom));
  } finally {
    db.close();
  }
  return {code:room.code,tokens:[host,...tokens]};
}

async function loopbackPort() {
  const probe = createServer();
  await new Promise((resolve,reject)=>probe.once('error',reject).listen(0,'127.0.0.1',resolve));
  const {port} = probe.address();
  await new Promise((resolve,reject)=>probe.close(error=>error ? reject(error) : resolve()));
  return port;
}

async function session(page) {
  const response = await page.request.get('/api/session');
  assert(response.ok());
  return (await response.json()).snapshot;
}

function amounts(player) {
  const {cash, housing:{arrears,currentDebt,dueWeek}} = player;
  return [cash,arrears,currentDebt,dueWeek];
}

async function commit(page, name, type, expected) {
  const posted = page.waitForResponse(response=>new URL(response.url()).pathname==='/api/action' &&
    response.request().postDataJSON()?.command?.type===type);
  await button(page,name).click();
  const response = await posted;
  const result = await response.json();
  assert.equal(result.receipt.ok,true,result.receipt.message);
  assert.equal(result.receipt.amount,expected);
  return {command:response.request().postDataJSON().command,receipt:result.receipt};
}

test('desktop and phone rent payments share one lease across a restarted LAN authority', {timeout:75000}, async ()=>{
  const temp = await realpath(tmpdir());
  const data = await realpath(await mkdtemp(join(temp,'fastlanefamily-rent-')));
  assert.equal(dirname(data),temp);
  let server;
  let browser;
  async function stop() {
    if (!server || server.exitCode!==null || server.signalCode!==null) return;
    const closed = once(server,'exit');
    server.kill();
    await closed;
  }
  try {
    const {code,tokens} = seedRoom(join(data,'rooms.sqlite'));
    const port = await loopbackPort();
    const url = `http://127.0.0.1:${port}`;
    async function start() {
      const env = {...process.env,FASTLANE_BIND:'127.0.0.1',FASTLANE_PORT:String(port),FASTLANE_DATA:data,FASTLANE_GRACE_MS:'30000'};
      delete env.FASTLANE_TLS_CERT;
      delete env.FASTLANE_TLS_KEY;
      server = spawn(process.execPath,['apps/server/index.mjs'],{env,stdio:['ignore','ignore','inherit']});
      for (let retry=0; retry<100; retry++) {
        if (await fetch(`${url}/healthz`).then(reply=>reply.ok).catch(()=>false)) return;
        if (server.exitCode!==null) break;
        await pause(50);
      }
      assert.fail('The isolated LAN authority did not start');
    }
    await start();
    browser = await openBrowser();
    async function pageFor(token) {
      const page = await browser.newPage({baseURL:url,viewport:{width:1366,height:768},reducedMotion:'reduce'});
      page.setDefaultTimeout(8000);
      await page.context().addCookies([{url,name:'flf_session',value:`${code}.${token}`,httpOnly:true}]);
      await page.goto('/network');
      return page;
    }
    const [host,owner,peer] = await Promise.all(tokens.map(pageFor));
    await button(owner,'End Week').waitFor();
    const neighbor = amounts((await session(peer)).player);
    assert.deepEqual(amounts((await session(owner)).player),[200000,52000,40000,16]);
    await owner.getByRole('combobox',{name:'Map view'}).selectOption({label:'Campus & Civic'});
    await button(owner,'Gated Community Apartments').click();
    const home = owner.getByRole('region',{name:'Gated Community Apartments venue',exact:true});
    await home.getByRole('button',{name:/^Use .*Laptop/}).click();
    await button(home,'Online Payments').click();
    const desk = dialog(owner,'Online Payments');
    await desk.getByText(/Rent arrears \$520\.00/).waitFor();
    await desk.getByLabel('Payment amount ($)').fill('450.00');
    await button(desk,'Pay arrears').click();
    const partial = await commit(owner,'Confirm arrears payment','payRentArrears',45000);
    await desk.getByText(/Rent arrears \$70\.00/).waitFor();
    assert.deepEqual(amounts((await session(owner)).player),[155000,7000,0,16]);
    await button(desk,'Back to computer').click();
    await button(home,'Close venue').click();
    await home.waitFor({state:'hidden'});
    await button(owner,'Bovine University').click();
    const trip = dialog(owner,'Travel review');
    await trip.getByRole('radio',{name:'Walk',exact:true}).check();
    await button(trip,'Confirm trip').click();
    const university = owner.getByRole('region',{name:'Bovine University venue',exact:true});
    await button(university,'Close venue').click();
    await university.waitFor({state:'hidden'});
    assert.equal((await session(owner)).player.bank.accessible,false,'Renewal uses only the phone away from the desk');
    await owner.setViewportSize({width:390,height:844});

    async function phoneHousing() {
      await button(owner,'Phone').click();
      await button(dialog(owner,'Phone'),'Housing').click();
      return dialog(owner,'Housing');
    }
    const phone = await phoneHousing();
    await phone.getByText(/Next rent: Week 16/).waitFor();
    await button(phone,'Pay rent in advance').click();
    const advance = await commit(owner,'Confirm advance rent','prepayRent',130000);
    await phone.getByText(/Next rent: Week 20/).waitFor();
    const expected = [25000,7000,0,20];
    assert.deepEqual(amounts((await session(owner)).player),expected);

    await stop();
    await start();
    await Promise.all([host,owner,peer].map(page=>page.reload()));
    await button(owner,'End Week').waitFor();
    const restored = await phoneHousing();
    await restored.getByText(/Rent arrears \$70\.00/).waitFor();
    await restored.getByText(/Next rent: Week 20/).waitFor();
    for (const committed of [partial,advance]) {
      const replay = await owner.request.post('/api/action',{headers:{Origin:url},data:{command:committed.command}});
      assert(replay.ok());
      assert.deepEqual((await replay.json()).receipt,committed.receipt);
    }
    assert.deepEqual(amounts((await session(owner)).player),expected);
    assert.deepEqual(amounts((await session(peer)).player),neighbor);
    const publicState = await session(host);
    assert.doesNotMatch(JSON.stringify(publicState),/"(?:arrears|currentDebt|dueWeek|prepaid|cash)"\s*:/);
  } finally {
    await Promise.all([browser?.close(),stop()]);
    await rm(data,{recursive:true,force:true,maxRetries:4,retryDelay:100});
  }
});
