import assert from 'node:assert/strict';
import test from 'node:test';
import {broadcastSnapshots,openRooms,RoomError,snapshot} from '../../apps/server/rooms.mjs';
import {projectPlayer, quoteTravel} from '../../packages/game-core/index.ts';

function roomFixture(count = 3, targets) {
  const rooms = openRooms(':memory:',{grace:500,briefing:300,changed:()=>{}});
  const {room} = rooms.create({capacity:count,mode:'simultaneous',seed:42},100);
  const tokens = [];
  for (let i = 1; i <= count; i++) {
    tokens.push(rooms.join(room,`Seat ${i}`,undefined,101,targets).token);
    rooms.setPresence(room,i,true,102);
  }
  rooms.start(room,200);
  rooms.tick(500);
  return {rooms,room:rooms.get(room.code,500),tokens};
}

test('game versions belong to rooms, including legacy rooms without a version',()=>{
  const rooms = openRooms(':memory:',{grace:500,briefing:300,changed:()=>{}});
  for (const version of [undefined,'2','2.1','2.2','2.3','2.4','legacy','pre-grid']) {
    const gameVersion = version === 'legacy' ? undefined : version === 'pre-grid' ? '2.3' : version;
    const expected = version === 'legacy' ? '2' : gameVersion ?? '2.4';
    const grid = (expected === '2.3' || expected === '2.4') && version !== 'pre-grid';
    const {room,token} = rooms.create({gameVersion,capacity:2,mode:'simultaneous',seed:42},100);
    if (version === 'legacy') delete room.gameVersion;
    if (version === 'pre-grid') delete room.grid;
    const display = rooms.displayCredential(room);
    const player = rooms.join(room,'Cedar',undefined,110);
    rooms.setPresence(room,1,true,120);
    rooms.start(room,200);
    rooms.tick(501);
    const loaded = rooms.get(room.code,502);
    assert.equal(rooms.admission(loaded).gameVersion,expected);
    assert.equal(rooms.displaySnapshot(loaded,display).gameVersion,expected);
    assert.equal(rooms.displaySnapshot(loaded,display).game.town.grid ?? false,grid);
    for (const credential of [token,player.token]) {
      const view = snapshot(loaded,rooms.authorize(loaded,credential));
      assert.equal(view.gameVersion,expected);
      assert.equal(view.game.town.grid ?? false,grid);
    }
    assert.equal(loaded.match.economyVersion,2);
    assert.equal(loaded.match.marketWages ?? false,expected === '2.4');
  }
  for (const gameVersion of [null,'3',2,'']) {
    assert.throws(()=>rooms.create({gameVersion,capacity:2},100),e=>e.status===400);
  }
});

test('one broadcast shares the public board across six seats and the host while keeping private views separate',()=>{
  const {room,rooms,tokens} = roomFixture(6);
  const view = broadcastSnapshots(room);
  const host = view({role:'host'});
  assert(!('player' in host));
  for (const token of tokens) {
    const session = rooms.authorize(room,token);
    const player = view(session);
    assert.equal(player.game,host.game);
    assert.deepEqual(player,snapshot(room,session,host.serverTime));
    assert(!('pending' in player));
  }
  rooms.action(room,{type:'endWeek',id:'next-broadcast',seat:1,week:1},510);
  const next = broadcastSnapshots(room)({role:'host'});
  assert.notEqual(next.game,host.game);
  assert.deepEqual(next,snapshot(room,{role:'host'},next.serverTime));
});

test('lobby codes expire at the exact boundary and credentials stay scoped to their room', () => {
  const rooms = openRooms(':memory:',{grace:500,briefing:300,changed:()=>{}});
  const first = rooms.create({capacity:2,mode:'simultaneous'},100);
  const second = rooms.create({capacity:2,mode:'simultaneous'},200);
  assert.notEqual(first.room.code,second.room.code);
  assert.equal(rooms.get(first.room.code.toLowerCase(),7_200_099).code,first.room.code);
  assert.throws(()=>rooms.get(first.room.code,7_200_100),error=>error instanceof RoomError && error.status === 404);
  assert.equal(rooms.get(second.room.code,7_200_100).code,second.room.code);
  assert.equal(rooms.authorize(second.room,first.token),null);
  assert.equal(rooms.authorize(first.room,second.token),null);
});

test('a claimed lobby portrait is unavailable and automatic assignment skips it', () => {
  const rooms = openRooms(':memory:',{grace:500,briefing:300,changed:()=>{}});
  const {room} = rooms.create({capacity:3,mode:'simultaneous'},100);
  const code = room.code;
  assert.deepEqual(rooms.admission(room).portraits.taken,[]);
  rooms.join(room,'First','brad',110);
  const latest = rooms.get(code,120);
  assert.deepEqual(rooms.admission(latest).portraits,{taken:['brad'],automatic:'brent'});
  assert.throws(()=>rooms.join(latest,'Second','brad',120),error=>error.status === 409 && /portrait has become unavailable/.test(error.message));
  assert.equal(rooms.get(code,120).seats.length,1);
  rooms.join(latest,'Second',undefined,130);
  assert.deepEqual(rooms.get(code,130).seats.map(seat=>seat.portrait),['brad','brent']);
});

test('approved recovery remains claimable past the disconnect grace period', () => {
  const {rooms,room} = roomFixture(2);
  assert(rooms.action(room,{type:'endWeek',id:'before-disconnect',seat:1,week:1},510).settled);
  rooms.setPresence(room,1,false,520);
  const dropped = rooms.get(room.code,1020);
  const {recoveryToken} = rooms.rejoin(dropped,1,null,1021);
  rooms.approve(dropped,dropped.requests[0].id,1022);
  const waiting = rooms.get(room.code,2000);
  assert.deepEqual(rooms.recovery(waiting,recoveryToken,2000),{seat:1});
  assert.equal(waiting.match.seats[0].phase,'finished');
  assert.equal(waiting.seats[0].presence,'recovering');
  rooms.setPresence(waiting,1,true,2001);
  rooms.setPresence(waiting,1,false,2010);
  assert.equal(rooms.get(room.code,2510).seats[0].presence,'dropped');
});

test('kicking a buyer preserves the committed Pawn Again listing and reopens their vacancy next week', () => {
  const {rooms,room} = roomFixture();
  const seat = () => projectPlayer(room.match,1);
  room.match.seats[0].location = 'employment';
  const vacancyVersion = room.match.town.vacancy.version;
  const hire = rooms.action(room,{type:'applyJob',job:'dollar:stock',id:'job',seat:1,week:1,vacancyVersion,quoteVersion:seat().version},510);
  assert.equal(hire.hired,true);
  room.match.seats[0].location = 'pawn';
  const listing = seat().pawn.listings[0];
  const purchase = {type:'buyPawn',id:'unique-copy',seat:1,week:1,listing:listing.id,listingVersion:listing.version,quoteVersion:seat().version};
  assert.equal(rooms.action(room,purchase,520).amount,listing.price);
  rooms.kick(room,1,1,530);
  assert.equal(room.match.town.vacancy.available,false);
  assert.equal(room.match.pawnMarket.listings.some(item=>item.id === listing.id),false);
  assert.equal(rooms.admission(room).dropped.some(player=>player.id === 1),false);
  assert.throws(()=>rooms.kick(room,1,1,540),error=>error.status === 409);
  for (const seat of [2,3]) {
    assert(rooms.action(room,{type:'endWeek',id:'end-'+seat,seat,week:1},550).settled);
  }
  assert.equal(room.match.week,2);
  assert.equal(room.match.town.vacancy.available,true);
  const reopened = room.match.town.vacancy.version;
  assert(reopened > vacancyVersion);
  rooms.tick(850);
  const restored = rooms.get(room.code,850);
  rooms.tick(900);
  assert.equal(rooms.get(room.code,900).match.town.vacancy.version,reopened);
  assert.equal(restored.match.pawnMarket.listings.some(item=>item.id === listing.id),false);
  assert.throws(()=>rooms.kick(restored,2,1,900),error=>error.status === 409);
});

test('finished and unfinished disconnected seats respect the weekly barrier and joint victory', () => {
  const {rooms,room} = roomFixture(3,{money:1,comfort:1,education:1,career:1});
  room.match.seats[0].education.levels['course-programming'] = 1;
  room.match.seats[1].education.levels['course-programming'] = 1;
  const finish = seat => rooms.action(room,{type:'endWeek',id:'week-one-'+seat,seat,week:1},540);
  assert(finish(1).settled);
  rooms.setPresence(room,1,false,550);
  rooms.setPresence(room,3,false,550);
  assert(finish(2).settled);
  rooms.tick(1050);
  const dropped = rooms.get(room.code,1050);
  assert.equal(dropped.match.week,1);
  assert.equal(dropped.match.phase,'active');
  assert.deepEqual(dropped.match.seats.map(seat=>seat.phase),['finished','finished','playing']);
  assert.deepEqual(rooms.admission(dropped).dropped.map(seat=>seat.id),[1,3]);
  rooms.kick(dropped,3,1,1060);
  assert.equal(dropped.match.phase,'over');
  assert.deepEqual(dropped.match.winners,[1,2]);
  assert.throws(()=>rooms.kick(dropped,2,1,1070),error=>error.status === 409);
});

test('removing a settled seat preserves its committed market claim and keeps the other seats advancing',()=>{
  const {rooms,room,tokens} = roomFixture();
  room.match.seats[0].location = 'pawn';
  const player = projectPlayer(room.match,1);
  const listing = player.pawn.listings[0];
  const purchase = {type:'buyPawn',id:'b073-used-copy',seat:1,week:1,listing:listing.id,listingVersion:listing.version,quoteVersion:player.version};
  assert.equal(rooms.action(room,purchase,510).amount,listing.price);
  const end = {type:'endWeek',id:'b073-finished',seat:1,week:1};
  const settled = rooms.action(room,end,520);
  assert(settled.settled);
  const recap = structuredClone(room.match.seats[0].recap);
  assert.equal(recap.purchases,listing.price);

  rooms.kick(room,1,1,530);
  assert.equal(rooms.authorize(room,tokens[0]),null);
  assert.equal(projectPlayer(room.match,1),null);
  assert.equal(room.match.seats[0].recap,undefined);
  assert.equal(room.match.pawnMarket.listings.some(row=>row.id===listing.id),false);
  assert.equal(rooms.action(room,end,540).ok,false);
  for (const seat of [2,3]) assert(rooms.action(room,{type:'endWeek',id:`b073-${seat}`,seat,week:1},550).settled);
  assert.equal(room.match.week,2);
  const display = snapshot(room,{role:'display'});
  assert.deepEqual(display.game.seats.map(seat=>seat.id),[2,3]);
  assert.doesNotMatch(JSON.stringify(display),/"(?:cash|ledger|recap|receipts)"\s*:/);
  assert.equal(rooms.get(room.code,551).match.seats[0].recap,undefined);
});

test('last-seat kick and qualifying End Week make a single terminal result in either order',()=>{
  for (const kickFirst of [true,false]) {
    const {rooms,room} = roomFixture(1,{money:1,comfort:1,education:1,career:1});
    room.match.seats[0].education.levels['course-programming'] = 1;
    const end = {type:'endWeek',id:'b074-final',seat:1,week:1};
    if (kickFirst) {
      rooms.kick(room,1,1,510);
      assert.equal(rooms.action(room,end,510).ok,false);
      assert.equal(room.match.seats[0].phase,'removed');
    } else {
      assert(rooms.action(room,end,510).settled);
      assert.throws(()=>rooms.kick(room,1,1,510),error=>error.status===409);
    }
    const durable = rooms.get(room.code,511);
    assert.equal(durable.match.phase,'over');
    assert.equal(durable.match.week,1);
    assert.deepEqual(durable.match.winners,kickFirst ? [] : [1]);
    assert.equal(Object.values(durable.match.receipts).filter(({receipt})=>receipt.settled).length,kickFirst ? 0 : 1);
  }
});

test('reversing simultaneous End Week order preserves joint winners and public privacy',()=>{
  for (const order of [[1,2],[2,1]]) {
    const {rooms,room} = roomFixture(2,{money:1,comfort:1,education:1,career:1});
    for (const seat of room.match.seats) seat.education.levels['course-programming'] = 1;
    const finish = seat=>rooms.action(room,{type:'endWeek',id:`b079-${seat}`,seat,week:1},510);
    assert(finish(order[0]).settled);
    assert.deepEqual(room.match.winners,[]);
    assert(finish(order[1]).settled);
    const durable = rooms.get(room.code,511);
    assert.deepEqual(durable.match.winners,[1,2]);
    const publicView = snapshot(durable,{role:'display'});
    assert.equal(publicView.game.phase,'over');
    assert.deepEqual(publicView.game.winners,[1,2]);
    assert.doesNotMatch(JSON.stringify(publicView),/"(?:cash|minutes|ledger|recap|hiring)"\s*:/);
    assert.deepEqual(finish(order[1]),durable.match.receipts[`${order[1]}:b079-${order[1]}`].receipt);
  }
});

test('only non-winners can choose and simultaneous play resumes next week with those who opted in', () => {
  const {rooms,room} = roomFixture(4,{money:1,comfort:1,education:1,career:1});
  room.match.seats[0].education.levels['course-programming'] = 1;
  room.match.seats[1].education.levels['course-programming'] = 1;
  for (const seat of room.match.seats) {
    assert(rooms.action(room,{type:'endWeek',id:'finish',seat:seat.id,week:1},510).settled);
  }
  const saved = rooms.get(room.code,511);
  assert.equal(saved.match.phase,'continuation');
  assert.deepEqual(saved.match.winners,[1,2]);
  assert.equal(snapshot(saved,{role:'player',seat:1}).canContinue,undefined);
  assert.equal(snapshot(saved,{role:'player',seat:4}).canContinue,true);
  assert.equal(snapshot(saved,{role:'display'}).canContinue,undefined);
  const keep = {type:'chooseContinuation',enabled:true,victory:2,id:'keep',seat:4,week:1};
  assert(rooms.action(saved,keep,520).ok);
  assert.equal(saved.match.phase,'continuation');
  assert.equal(snapshot(saved,{role:'player',seat:4}).canContinue,undefined);
  assert(rooms.action(saved,{...keep,id:'stop',enabled:false,seat:3},521).ok);
  assert(rooms.action(saved,keep,522).ok);
  assert.equal(saved.match.phase,'briefing');
  assert.equal(saved.match.week,2);
  rooms.tick(821);
  const resumed = rooms.get(saved.code,821);
  assert.equal(resumed.match.phase,'active');
  assert.deepEqual(resumed.match.seats.map(seat=>seat.phase),['retired','retired','retired','playing']);
  assert.deepEqual(resumed.match.winners,[1,2]);
});

test('a removal beats a pending trip and recovery without settling twice', () => {
  const {rooms,room} = roomFixture();
  const route = quoteTravel(room.match,1,'poutine','rideshare');
  assert(rooms.action(room,{type:'travel',id:'recovery-trip',seat:1,week:1,
    destination:route.destination,mode:route.mode,quoteVersion:route.version},510).ok);
  const deadline = room.match.seats[0].trip.endsAt;
  rooms.setPresence(room,1,false,520);
  rooms.tick(1020);
  const waiting = rooms.get(room.code,1020);
  const {recoveryToken} = rooms.rejoin(waiting,1,null,1025);
  const requestId = waiting.requests[0].id;
  assert.equal(rooms.recovery(waiting,recoveryToken,1025).pending,true);
  for (const seat of [2,3]) assert(rooms.action(waiting,{type:'endWeek',id:'finish-'+seat,seat,week:1},1030).settled);
  assert.equal(waiting.match.week,1);
  rooms.kick(waiting,1,1,1035);
  assert.equal(waiting.match.week,2);
  assert.throws(()=>rooms.approve(waiting,requestId,1040),error=>error.status === 409);
  assert.throws(()=>rooms.recovery(waiting,recoveryToken,1040),error=>error.status === 409);
  rooms.tick(deadline+1);
  const next = rooms.get(room.code,deadline+1);
  assert.equal(next.match.week,2);
  assert.equal(next.match.seats[0].trip,undefined);
  assert.equal(next.match.seats[0].ledger.fares,0);
});

test('an expired redirect resumes the original trip and rejects old confirmations after refresh', () => {
  const {rooms,room} = roomFixture();
  const quote = quoteTravel(room.match,1,'wally','rideshare');
  assert(rooms.action(room,{type:'travel',id:'expiry-trip',seat:1,week:1,destination:quote.destination,
    mode:quote.mode,quoteVersion:quote.version},510).ok);
  const began = room.match.seats[0].trip;
  assert(rooms.action(room,{type:'reviewRedirect',id:'an-expiring-hold',seat:1,week:1,destination:'corner',
    tripId:began.id,routeRevision:began.routeRevision ?? 0},550).ok);
  const heldTrip = room.match.seats[0].trip;
  const held = heldTrip.hold;
  rooms.tick(held.expiresAt);
  const after = rooms.get(room.code,held.expiresAt);
  const stillGoing = after.match.seats[0].trip;
  assert.equal(stillGoing.destination,'wally');
  assert.equal(stillGoing.hold,undefined);
  const stale = {type:'confirmRedirect',id:'expired-fare-review',seat:1,week:1,tripId:began.id,
    routeRevision:heldTrip.routeRevision,holdId:held.id};
  assert.equal(rooms.action(after,stale,held.expiresAt+1).ok,false);
  assert.equal(rooms.action(after,{...stale,type:'cancelRedirect',id:'expired-cancel-review'},held.expiresAt+1).ok,false);
  assert.equal(projectPlayer(after.match,1).cash,200000);
  rooms.tick(stillGoing.endsAt);
  rooms.tick(stillGoing.endsAt+1);
  const arrived = projectPlayer(rooms.get(room.code,stillGoing.endsAt+1).match,1);
  assert.equal(arrived.location,'wally');
  assert.equal(arrived.cash,200000-quote.fare);
  assert.equal(arrived.minutes,3600-quote.minutes);
  assert.equal(arrived.ledger.fares,quote.fare);
});

test('a held route survives grace reconnect and requires explicit seat recovery at the exact lease boundary', () => {
  const {rooms,room,tokens} = roomFixture();
  const [old] = tokens;
  const quote = quoteTravel(room.match,1,'wally','rideshare');
  assert(rooms.action(room,{type:'travel',id:'lease-trip',seat:1,week:1,destination:quote.destination,
    mode:quote.mode,quoteVersion:quote.version},510).ok);
  const trip = room.match.seats[0].trip;
  assert(rooms.action(room,{type:'reviewRedirect',id:'held-through-grace',seat:1,week:1,destination:'corner',
    tripId:trip.id,routeRevision:0},550).ok);
  const hold = room.match.seats[0].trip.hold;
  rooms.setPresence(room,1,false,600);
  const within = rooms.get(room.code,1099);
  assert.equal(rooms.authorize(within,old).seat,1);
  assert.deepEqual(rooms.admission(within).dropped,[]);
  assert.throws(()=>rooms.rejoin(within,1,old,1099),error=>error.status===409);
  rooms.setPresence(within,1,true,1099);
  assert.equal(rooms.get(room.code,1100).seats[0].presence,'connected');
  assert.deepEqual(rooms.get(room.code,1100).match.seats[0].trip.hold,hold);
  rooms.setPresence(within,1,false,1110);
  const expired = rooms.get(room.code,1610);
  assert.equal(rooms.authorize(expired,old),null);
  assert.deepEqual(rooms.admission(expired).dropped,[{id:1,name:'Seat 1'}]);
  assert.throws(()=>rooms.rejoin(expired,2,old,1610),error=>error.status===409);
  const restored = rooms.rejoin(expired,1,old,1610);
  assert.equal(rooms.authorize(expired,old,{allowDropped:true}),null);
  assert.equal(rooms.authorize(expired,restored.token).seat,1);
  rooms.setPresence(expired,1,true,1611);
  const current = rooms.get(room.code,1611);
  assert.deepEqual(current.match.seats[0].trip.hold,hold);
  const command = {type:'confirmRedirect',id:'confirm-after-grace',seat:1,week:1,tripId:trip.id,
    holdId:hold.id,routeRevision:current.match.seats[0].trip.routeRevision};
  const accepted = rooms.action(current,command,1620);
  assert(accepted.ok);
  assert.deepEqual(rooms.action(current,command,1620),accepted);
  const arrival = current.match.seats[0].trip.endsAt;
  rooms.tick(arrival);
  const player = projectPlayer(rooms.get(room.code,arrival).match,1);
  assert.equal(player.location,'corner');
  assert.equal(player.ledger.fares,hold.quote.fare);
});

test('a settled offline seat receives its own next-week state once without blocking live peers', () => {
  const {rooms,room,tokens} = roomFixture();
  const opening = projectPlayer(room.match,1);
  room.match.seats[0].location = 'corner';
  const purchase = rooms.action(room,{type:'buy',id:'offline-lottery',seat:1,week:1,
    item:'scratch-ticket',quoteVersion:opening.version},510);
  assert.equal(purchase.amount,10000,purchase.message);
  const settle = {type:'endWeek',id:'offline-settlement',seat:1,week:1};
  const firstWeek = rooms.action(room,settle,520);
  assert(firstWeek.settled);
  rooms.setPresence(room,1,false,550);
  rooms.tick(1050);
  let current = rooms.get(room.code,1050);
  assert.equal(current.seats[0].presence,'dropped');
  for (const seat of [2,3]) {
    assert(rooms.action(current,{type:'endWeek',id:'finish-offline-'+seat,seat,week:1},1060).settled);
  }
  rooms.tick(1360);
  current = rooms.get(room.code,1360);
  assert.equal(current.match.week,2);
  assert.equal(current.match.phase,'active');
  const started = projectPlayer(current.match,1);
  assert.equal(started.phase,'playing');
  assert.equal(started.startedWeek,2);
  assert.equal(started.recap.week,1);
  assert.equal(started.recap.purchases,10000);
  assert.equal(started.ledger.prizes,5000);
  assert.equal(started.ledger.weekendSpending,2871);
  assert.equal(started.cash,opening.cash-purchase.amount+5000-2871);
  assert.equal(projectPlayer(current.match,2).recap.purchases,0);
  assert.equal(projectPlayer(current.match,3).recap.purchases,0);
  const explicit = rooms.rejoin(current,1,tokens[0],1370);
  assert.equal(rooms.authorize(current,explicit.token).seat,1);
  rooms.setPresence(current,1,true,1380);
  assert.deepEqual(rooms.action(current,settle,1390),firstWeek);
  assert.deepEqual(projectPlayer(rooms.get(room.code,1390).match,1),started);
});

test('room code recovery after a kick preserves handoff and requires host approval',()=>{
  const {room,rooms,tokens} = roomFixture();
  const host = {role:'host'};
  room.match.seats[0].job = 'cracker-factory:big-wheel';
  room.match.seats[0].cash = 999999;
  room.match.seats[0].version = 530;
  room.match.seats[0].workHistory = [{job:'cracker-factory:big-wheel',minutes:480,week:1,paid:10000}];
  room.match.receipts['1:old'] = {key:'old',receipt:{ok:true}};
  room.match.receipts['3:other'] = {key:'other',receipt:{ok:true}};
  room.match.seats[1].job = room.match.seats[2].job = 'poutine:crew';
  rooms.kick(room,1,1,530,true);
  assert.equal(rooms.authorize(room,tokens[0],{allowDropped:true}),null);
  assert.deepEqual(snapshot(room,host).blocked,[{id:1,name:'Seat 1'}]);
  assert.equal(snapshot(room,{role:'display'}).blocked,undefined);
  assert.throws(()=>rooms.rejoin(room,1,tokens[0],531),RoomError);
  rooms.unblock(room,1);
  rooms.kick(room,2,1,532,false);
  assert.deepEqual(rooms.admission(room).dropped.map(s=>s.id),[1,2]);
  for (const id of [1,2]) {
    const {recoveryToken} = rooms.rejoin(room,id,tokens[id-1],533);
    assert.ok(rooms.recovery(room,recoveryToken,534).pending);
    rooms.approve(room,snapshot(room,host,534).pending[0].id,535);
    assert.deepEqual(rooms.recovery(room,recoveryToken,536),{seat:id});
    assert.equal(room.match.seats[id-1].phase,'finished');
    const fresh = room.match.seats[id-1];
    assert.equal(fresh.job,'unemployed');
    if (id===1) assert.ok(fresh.version > 530);
    assert.equal(fresh.cash,200000);
    assert.deepEqual(fresh.workHistory,[]);
    assert.equal(room.match.receipts['1:old'],undefined);
    assert.ok(room.match.receipts['3:other']);
  }
  assert.equal(room.match.seats[2].phase,'playing');
  rooms.action(room,{type:'endWeek',id:'handoff',seat:3,week:1},560);
  rooms.tick(861);
  const next = rooms.get(room.code,862);
  assert.equal(next.match.week,2);
  assert.equal(next.match.seats[0].phase,'playing');
  assert.equal(next.match.seats[0].cash,200000);
});

test('creator leaving transfers management and preserves active turn',()=>{
  const rooms = openRooms(':memory:',{grace:500,briefing:300,changed:()=>{}});
  const {room,token,recoverySecret} = rooms.create({capacity:2,mode:'device-turns',seed:42,name:'Cedar'},100);
  assert.equal(snapshot(room,{role:'display'}).grid,true);
  rooms.join(room,'Oak',undefined,101);
  rooms.start(room,200);
  rooms.tick(501);
  const current = rooms.get(room.code,502);
  const original = structuredClone(current.match);
  const proof = rooms.leave(current,1,1,505);
  assert.deepEqual(current.match,original);
  assert.ok(snapshot(current,{role:'player',seat:2}).manager);
  assert.equal(rooms.authorize(current,token),null);
  assert.throws(()=>rooms.recoverHost(current,recoverySecret,510),RoomError);
  const lastProof = rooms.leave(current,2,1,511);
  const manager = rooms.rejoin(current,2,null,512,lastProof);
  assert.ok(snapshot(current,rooms.authorize(current,manager.token)).manager);
  const player = rooms.rejoin(current,1,null,513,proof);
  assert.equal(rooms.authorize(current,player.token).seat,1);
  assert.deepEqual(current.match,original);
  rooms.leave(current,1,1,514);
  assert.ok(rooms.rejoin(current,1,null,515,proof).recoveryToken);
});

test('voluntary leave preserves a paid trip through host-approved recovery and shifts the deadline once',()=>{
  const {rooms,room,tokens} = roomFixture();
  const quote = quoteTravel(room.match,1,'wally','rideshare');
  assert.ok(rooms.action(room,{type:'travel',id:'paid-trip',seat:1,week:1,destination:quote.destination,
    mode:quote.mode,quoteVersion:quote.version},510).ok);
  const before = structuredClone(room.match.seats[0]);
  rooms.leave(room,1,1,530);
  assert.equal(rooms.authorize(room,tokens[0],{allowDropped:true}),null);
  const now = before.trip.endsAt+10000;
  rooms.tick(now);
  const dropped = rooms.get(room.code,now);
  assert.deepEqual(dropped.match.seats[0],before);
  assert.equal(snapshot(dropped,{role:'display'}).game.seats[0].trip.hold.pausedAt,530);
  const {recoveryToken} = rooms.rejoin(dropped,1,tokens[0],now);
  rooms.approve(dropped,dropped.requests[0].id,now+1);
  assert.equal(rooms.recovery(dropped,recoveryToken,now+2).seat,1);
  assert.equal(rooms.recovery(dropped,recoveryToken,now+3).seat,1);
  const deadline = before.trip.endsAt+now+1-530;
  assert.equal(dropped.match.seats[0].trip.endsAt,deadline);
  rooms.tick(deadline);
  const arrived = rooms.get(room.code,deadline).match.seats[0];
  assert.equal(arrived.location,'wally');
  assert.equal(arrived.trip,undefined);
  assert.equal(arrived.cash,before.cash-before.trip.fare);
  assert.equal(arrived.minutes,before.minutes-before.trip.minutes);
});
