import assert from 'node:assert/strict';
import {spawn} from 'node:child_process';
import {once} from 'node:events';
import {mkdtemp,realpath,rm} from 'node:fs/promises';
import {createServer} from 'node:net';
import {tmpdir} from 'node:os';
import {dirname,join} from 'node:path';
import test from 'node:test';
import {setTimeout as pause} from 'node:timers/promises';
import {WebSocket} from 'ws';
import {snapshot} from '../../apps/server/rooms.mjs';
import {createMatch} from '../../packages/game-core/index.ts';

async function waitFor(read,description) {
  const deadline = Date.now()+6_000;
  while (Date.now() < deadline) {
    const result = await read();
    if (result) return result;
    await pause(30);
  }
  assert.fail('Timed out waiting for '+description);
}

function client(origin) {
  const cookies = new Map();
  const headers = () => ({Origin:origin,Cookie:[...cookies.values()].join('; ')});
  return {
    async request(path,status,data) {
      const response = await fetch(origin+path,data === undefined ? {headers:headers()} : {
        method:'POST',headers:{...headers(),'Content-Type':'application/json'},body:JSON.stringify(data),
      });
      const reply = await response.json();
      assert.equal(response.status,status,path+' '+JSON.stringify(reply));
      for (const cookie of response.headers.getSetCookie()) {
        const pair = cookie.split(';',1)[0];
        cookies.set(pair.split('=',1)[0],pair);
      }
      return reply;
    },
    async live() {
      const socket = new WebSocket(origin.replace('http:','ws:')+'/live',{headers:headers()});
      const messages = [];
      socket.on('message',value => messages.push(JSON.parse(String(value))));
      await once(socket,'open');
      return {socket,messages,send:value => socket.send(JSON.stringify(value))};
    },
  };
}

async function withService(verify) {
  const temp = await realpath(tmpdir());
  const directory = await realpath(await mkdtemp(join(temp,'fastlane-turn-cast-')));
  assert.equal(dirname(directory),temp);
  const probe = createServer().listen(0,'127.0.0.1');
  await once(probe,'listening');
  const {port} = probe.address();
  await new Promise(resolve => probe.close(resolve));
  const origin = 'http://127.0.0.1:'+port;
  const service = spawn(process.execPath,['apps/server/index.mjs'],{
    env:{...process.env,FASTLANE_PORT:String(port),FASTLANE_DATA:directory,FASTLANE_BRIEFING_MS:'350'},
    stdio:['ignore','ignore','inherit'],
  });
  const exited = once(service,'exit');
  const live = [];
  const connect = async peer => {
    const feed = await peer.live();
    live.push(feed);
    return feed;
  };
  try {
    await waitFor(() => fetch(origin+'/healthz').then(response => response.ok).catch(() => false),'service startup');
    await verify(origin,connect);
  } finally {
    for (const {socket} of live) socket.terminate();
    service.kill();
    await exited;
    await rm(directory,{recursive:true,force:true});
  }
}

const casts = feed => feed.messages.filter(packet => packet.type === 'cast');
const expectsFrame = (feed,html) => waitFor(() => casts(feed).at(-1)?.frame?.html === html,html);
const publish = (feed,snapshot,html,audio) => feed.send({type:'cast-frame',week:snapshot.game.week,revision:snapshot.revision,html,audio});

test('new room defaults match simultaneous play through Week 2',{timeout:25_000},async () => {
  await withService(async origin => {
    for (const mode of ['simultaneous','turn-based','turn-cast','device-turns']) {
      const creator = client(origin);
      const peer = client(origin);
      const {snapshot:room} = await creator.request('/api/rooms',201,{mode,capacity:2,name:'Cedar'});
      const first = room.role === 'player' ? creator : client(origin);
      if (first !== creator) await first.request('/api/join',201,{code:room.code,name:'Cedar'});
      await peer.request('/api/join',201,{code:room.code,name:'Maple'});
      await creator.request('/api/host/start',200,{});
      const initial = await waitFor(async () => {
        const {snapshot} = await first.request('/api/session',200);
        return snapshot.player;
      },mode+' opening');
      assert.equal(initial.job,'unemployed',mode);
      assert.equal(initial.cash,200000,mode);
      assert.equal(initial.home,'slum',mode);
      for (const [seat,player] of [[1,first],[2,peer]]) {
        const {receipt} = await player.request('/api/action',200,{command:{id:'default-end-'+seat,type:'endWeek',week:1,seat}});
        assert.equal(receipt.ok,true,mode);
      }
      const {snapshot:next} = await first.request('/api/session',200);
      assert.equal(next.game.week,2,mode);
      assert.deepEqual(next.game.town.closed,[],mode);
      assert.equal(next.game.town.news,null,mode);
    }
  });
});

test('TV turn casts follow authenticated seats and explicit watch subscriptions',{timeout:35_000},async () => {
  await withService(async (origin,connect) => {
    const host = client(origin);
    const first = client(origin);
    const second = client(origin);
    const nobody = client(origin);
    const {snapshot:{code}} = await host.request('/api/rooms',201,{mode:'turn-cast',capacity:3});
    await host.request('/api/host/start',409,{});
    await first.request('/api/join',201,{code,name:'Cedar'});
    await host.request('/api/host/start',409,{});
    await second.request('/api/join',201,{code,name:'Maple'});
    await host.request('/api/host/display',200,{});
    await nobody.request('/api/display',401);
    const hostFeed = await connect(host);
    const firstFeed = await connect(first);
    const secondFeed = await connect(second);
    await host.request('/api/host/start',400,{code:code+'-stale'});
    await host.request('/api/host/start',200,{});
    const one = await waitFor(async () => {
      const {snapshot} = await first.request('/api/session',200);
      return snapshot.game.phase === 'active' ? snapshot : undefined;
    },'first turn');
    const htmlOne = '<h2>Cedar playing</h2>';
    const audio = {stream:'0001020304050607',music:{track:'poutinepalace',owner:'poutine'},
      notices:['lottery'],effects:[{id:1,cue:'buy',time:0}]};
    publish(firstFeed,one,htmlOne,audio);
    await expectsFrame(hostFeed,htmlOne);
    assert.equal(casts(hostFeed).at(-1).frame.audio.music.track,'poutinepalace');
    assert.deepEqual(casts(secondFeed),[]);
    assert.deepEqual(casts(firstFeed),[]);
    const {cast:displayFrame} = await host.request('/api/display',200);
    assert.equal(displayFrame.html,htmlOne);
    assert.deepEqual(displayFrame.audio.notices,['lottery']);
    assert.deepEqual(displayFrame.audio.effects.map(({id,cue})=>[id,cue]),[[1,'buy']]);
    const conditionalDisplay = '/api/display?castSequence='+displayFrame.sequence;
    assert.equal(Object.hasOwn(await host.request(conditionalDisplay,200),'cast'),false);
    const outOfTurn = await second.request('/api/action',200,{command:{id:'early',type:'endWeek',seat:2,week:1}});
    assert.equal(outOfTurn.receipt.ok,false);
    await host.request('/api/action',403,{command:{id:'host',type:'endWeek',seat:1,week:1}});

    secondFeed.send({type:'cast-watch',enabled:true});
    await expectsFrame(secondFeed,htmlOne);
    assert.equal(Object.hasOwn(casts(secondFeed).at(-1).frame,'audio'),false);
    secondFeed.send({type:'cast-watch',enabled:false});
    await waitFor(() => casts(secondFeed).at(-1)?.frame === null,'viewer unsubscribe');
    const optOutCount = casts(secondFeed).length;
    publish(firstFeed,one,'<p>New move</p>',{...audio,music:{track:'unsupported',owner:'poutine'}});
    await expectsFrame(hostFeed,'<p>New move</p>');
    const changedFrame = (await host.request(conditionalDisplay,200)).cast;
    assert.equal(changedFrame.html,'<p>New move</p>');
    assert.equal(Object.hasOwn(changedFrame,'audio'),false);
    assert.equal(casts(secondFeed).length,optOutCount);

    const endFirst = await first.request('/api/action',200,{command:{id:'end-first',type:'endWeek',seat:1,week:1}});
    assert.equal(endFirst.receipt.ok,true);
    await waitFor(() => casts(hostFeed).at(-1)?.frame === null,'host clearing the first turn');
    assert.equal((await host.request(conditionalDisplay,200)).cast,null);
    const {snapshot:two} = await second.request('/api/session',200);
    assert.equal(two.game.active,2);
    publish(firstFeed,endFirst.snapshot,'<p>Old player frame</p>');
    publish(secondFeed,two,'<h2>Maple playing</h2>');
    await expectsFrame(hostFeed,'<h2>Maple playing</h2>');
    assert(!casts(hostFeed).some(({frame}) => frame?.html.includes('Old player frame')));

    const replaced = await connect(second);
    await waitFor(() => casts(hostFeed).at(-1)?.frame === null,'host clearing the replaced controller');
    const {snapshot:reconnected} = await second.request('/api/session',200);
    publish(replaced,reconnected,'<p>Resumed controller</p>');
    await expectsFrame(hostFeed,'<p>Resumed controller</p>');
    await second.request('/api/action',200,{command:{id:'end-second',type:'endWeek',seat:2,week:1}});
    await waitFor(() => casts(hostFeed).at(-1)?.frame === null,'host clearing the second turn');
    const weekTwo = await waitFor(async () => {
      const {snapshot} = await first.request('/api/session',200);
      return snapshot.game.phase === 'active' && snapshot.game.week === 2 ? snapshot : undefined;
    },'second week');
    assert.equal(weekTwo.game.active,1);
    publish(firstFeed,one,'<p>Old week frame</p>');
    publish(firstFeed,weekTwo,'<h2>Cedar next week</h2>');
    await expectsFrame(hostFeed,'<h2>Cedar next week</h2>');
    assert(!casts(hostFeed).some(({frame}) => frame?.html.includes('Old week frame')));
  });
});

test('hidden device turns suppress the board projection and reject turn watching on the server',{timeout:25_000},async () => {
  await withService(async (origin,connect) => {
    const first = client(origin);
    const second = client(origin);
    const third = client(origin);
    await first.request('/api/rooms',400,{mode:'device-turns',name:'Cedar',capacity:1});
    const {snapshot:created} = await first.request('/api/rooms',201,{
      mode:'device-turns',name:'Cedar',capacity:3,hidePlayerTurns:true,
    });
    assert.equal(created.manager,true);
    assert.equal(created.seat,1);
    await first.request('/api/host/start',409,{});
    const {code} = created;
    const admission = await second.request('/api/admission',200,{code});
    assert.equal(admission.hidePlayerTurns,true);
    await second.request('/api/join',201,{code,name:'Maple'});
    await third.request('/api/join',201,{code,name:'Juniper'});
    await first.request('/api/host/display',400,{});
    const secondFeed = await connect(second);
    const thirdFeed = await connect(third);
    const firstFeed = await connect(first);

    const {snapshot:briefing} = await first.request('/api/host/start',200,{});
    const limited = snapshot => {
      assert.equal(snapshot.player,null);
      assert.deepEqual(Object.keys(snapshot.game).sort(),['active','phase','week','winners']);
    };
    assert.equal(briefing.game.phase,'briefing');
    limited(briefing);
    const one = await waitFor(async () => {
      const {snapshot} = await first.request('/api/session',200);
      return snapshot.game.phase === 'active' ? snapshot : undefined;
    },'first hidden turn');
    assert(one.game.town && one.player);
    assert.deepEqual(one.game.seats.map(seat => seat.id),[1]);
    for (const peer of [second,third]) limited((await peer.request('/api/session',200)).snapshot);

    const watchClosed = once(secondFeed.socket,'close');
    secondFeed.send({type:'cast-watch',enabled:true});
    const publishClosed = once(firstFeed.socket,'close');
    publish(firstFeed,one,'<p>Hidden play</p>');
    assert.equal((await watchClosed)[0],1008);
    assert.equal((await publishClosed)[0],1008);
    assert.deepEqual(casts(thirdFeed),[]);
    assert.deepEqual(casts(secondFeed),[]);

    await connect(first);
    await connect(second);
    const {snapshot:handoff} = await first.request('/api/action',200,{command:{id:'hidden-end-one',type:'endWeek',week:1,seat:1}});
    assert.equal(handoff.game.active,2);
    limited(handoff);
    assert.equal(handoff.manager,true);
    assert((await second.request('/api/session',200)).snapshot.player);
    await second.request('/api/action',200,{command:{id:'hidden-end-two',type:'endWeek',week:1,seat:2}});
    const {snapshot:nextBriefing} = await third.request('/api/action',200,{command:{id:'hidden-end-three',type:'endWeek',week:1,seat:3}});
    assert.equal(nextBriefing.game.week,2);
    assert.equal(nextBriefing.game.phase,'briefing');
    limited(nextBriefing);
    const secondSnapshots = secondFeed.messages.filter(message => message.type === 'snapshot' && message.game);
    for (const packet of secondSnapshots) limited(packet);
  });
});

test('hidden device turns show terminal winners without restoring private state or map data',() => {
  const match = createMatch({mode:'turn-based',names:['Cedar','Maple']});
  match.phase = 'over';
  match.winners = [2];
  const room = {mode:'device-turns',hidePlayerTurns:true,match,code:'ABCDEF',capacity:2,revision:3,
    seats:match.seats.map(({id,name,portrait}) => ({id,name,portrait,presence:'connected'})),requests:[]};
  for (const seat of [1,2]) {
    const view = snapshot(room,{role:'player',seat},10);
    assert.deepEqual(view.game,{week:match.week,phase:'over',active:match.active,winners:[2]});
    assert.equal(view.player,null);
  }
});
