import assert from 'node:assert/strict';
import test from 'node:test';
import {openRooms,RoomError,snapshot} from '../../apps/server/rooms.mjs';
import {apply,quoteTravel} from '../../packages/game-core/index.ts';
import {holdRedirect,quoteRedirect,resolveRedirect,routeFromAnchor,tripProgress,tripSettlement} from '../../packages/game-core/travel-redirect.ts';

const route=(nodes,weights)=>({nodes,weights,ticks:weights.reduce((sum,edge)=>sum+edge,0)});
const original={...route(['a','b','c'],[2,4]),id:'origin',startedAt:100,endsAt:700,destination:'c',mode:'ride',walking:6,
  covered:6,minutes:180,fare:600,arrives:true};
const direct=(from,to)=>to==='d' ? route([from,to],from==='a' ? [1] : [5]) : null;
const context={shortestRoute:direct,minutes:180,cash:1000,factor:1,fare:distance=>Math.round(distance*100)};

test('E031 a redirect partway along an edge can reverse while preserving the exact starting position',()=>{
  const progress=tripProgress(original,250);
  assert.deepEqual(progress.anchor,{from:'a',to:'b',edgeTicks:2,fraction:.75});
  const best=routeFromAnchor(progress.anchor,'d',direct);
  assert.deepEqual(best,{nodes:['b','a','d'],weights:[2,1],ticks:2.5,originFraction:.25});
  const quote=quoteRedirect(original,'d',250,context);
  assert.deepEqual([quote.accrued,quote.covered,quote.minutes,quote.fare],[1.5,2.5,120,400]);
  const held=holdRedirect(original,'d',250,'reverse',context);
  assert(held.ok);
  const confirmed=resolveRedirect(held.trip,'reverse','confirm',260,context);
  assert(confirmed.ok);
  const rendered=tripProgress(confirmed.trip,260);
  assert.equal(rendered.anchor.from,'b');
  assert.equal(rendered.anchor.fraction,1-progress.anchor.fraction);
});

test('E032 time validation fences an early or backwards timeout from the live redirect',()=>{
  const result=holdRedirect(original,'d',250,'timer',context,100);
  assert(result.ok);
  const saved=structuredClone(result.trip);
  assert.match(resolveRedirect(result.trip,'timer','expire',349).reason,/has not expired/);
  assert.match(resolveRedirect(result.trip,'timer','cancel',249).reason,/Invalid redirect time/);
  assert.deepEqual(result.trip,saved);
  const sameDeadline=resolveRedirect(result.trip,'timer','confirm',350);
  assert.deepEqual([sameDeadline.resolution,sameDeadline.trip.endsAt],["expired",800]);
  assert.equal(sameDeadline.trip.destination,'c');
});

test('E033 a budget-exhausted redirect settles accrued travel without claiming the new venue',()=>{
  const exhausted={...context,minutes:60};
  const result=holdRedirect(original,'d',300,'zero-leg',exhausted);
  assert(result.ok);
  assert.deepEqual([result.quote.accrued,result.quote.covered,result.quote.arrives,result.quote.durationMs],[2,0,false,0]);
  const confirmed=resolveRedirect(result.trip,'zero-leg','confirm',310);
  assert(confirmed.ok);
  const settled=tripSettlement(confirmed.trip,310,exhausted);
  assert.deepEqual([settled.location,settled.arrived,settled.minutes,settled.fare],['b',undefined,60,200]);
});

test('E034 the confirmed redirect rechecks cash without discarding its current review',()=>{
  const result=holdRedirect(original,'d',250,'fare',context);
  assert(result.ok);
  const fare=result.quote.fare;
  const initial=structuredClone(result.trip);
  const rejected=resolveRedirect(result.trip,'fare','confirm',251,{cash:fare-1});
  assert.match(rejected.reason,/fare exceeds/);
  assert.deepEqual(result.trip,initial);
  const paid=resolveRedirect(result.trip,'fare','confirm',252,{cash:fare});
  assert(paid.ok);
  assert.equal(tripSettlement(paid.trip,paid.trip.endsAt,context).fare,fare);
  assert.equal(resolveRedirect(paid.trip,'fare','confirm',253,{cash:fare}).ok,false);
});

test('E035 settlement one millisecond before the deadline charges traversed distance without claiming arrival',()=>{
  const before=tripSettlement(original,699,context);
  const after=tripSettlement(original,700,context);
  assert.deepEqual([before.finished,before.arrived,before.location,before.fare],[false,undefined,'b',599]);
  assert.deepEqual([after.finished,after.arrived,after.location,after.fare],[true,'c','c',600]);
});

const status=(code)=>error=>error instanceof RoomError && error.status===code;

function roomFixture({mode='simultaneous'}={}) {
  const rooms=openRooms(':memory:',{grace:500,briefing:300,changed:()=>{}});
  const created=rooms.create({capacity:2,mode,seed:42,name:'Seat One'},100);
  const {room}=created;
  const first=mode==='turn-based' ? created.token : rooms.join(room,'Seat One','brent',101).token;
  const second=rooms.join(room,'Seat Two','cali',102).token;
  rooms.setPresence(room,1,true,103);
  rooms.setPresence(room,2,true,104);
  rooms.start(room,200);
  rooms.tick(500);
  return {rooms,room:rooms.get(room.code,500),first,second,created};
}

test('a direct reroute has one committed revision with replayable fare and no public hold',()=>{
  const {room} = roomFixture();
  const initial = room.match;
  const quote = quoteTravel(initial,1,'wally','rideshare');
  assert(quote?.affordable);
  const departure = apply(initial,{id:'departure',seat:1,week:1,type:'travel',destination:'wally',mode:'rideshare',quoteVersion:quote.version},1000);
  assert(departure.receipt.ok);
  const trip = departure.state.seats[0].trip;
  const command = {id:'direct-reroute',seat:1,week:1,type:'redirectTravel',tripId:trip.id,routeRevision:0,destination:'corner'};
  const rejected = apply(departure.state,{...command,routeRevision:1},1100);
  assert.equal(rejected.state,departure.state);
  const redirected = apply(departure.state,command,1100);
  assert(redirected.receipt.ok,redirected.receipt.message);
  const {trip:changed,cash,minutes} = redirected.state.seats[0];
  assert.equal(changed.destination,'corner');
  assert.equal(changed.hold,undefined);
  assert(changed.accrued > 0);
  assert.deepEqual([cash,minutes],[initial.seats[0].cash,initial.seats[0].minutes]);
  assert.deepEqual(apply(redirected.state,command,1200),redirected);
  const arrived = apply(redirected.state,{id:'arrival',seat:1,week:1,type:'finishTravel',tripId:trip.id,
    routeRevision:changed.routeRevision},changed.endsAt);
  assert.equal(arrived.receipt.arrived,'corner');
  assert.deepEqual([arrived.state.seats[0].cash,arrived.state.seats[0].minutes],[cash-changed.fare,minutes-changed.minutes]);
});

function drop(fixture,ids=[1]) {
  for (const id of ids) fixture.rooms.setPresence(fixture.room,id,false,510);
  fixture.rooms.tick(1010);
  return fixture.rooms.get(fixture.room.code,1010);
}

test('E036 competing seat proofs settle only the approved claim while another dropped seat stays recoverable',()=>{
  const fixture=roomFixture();
  const {rooms,first}=fixture;
  const room=drop(fixture,[1,2]);
  const one=rooms.rejoin(room,1,undefined,1011).recoveryToken;
  const two=rooms.rejoin(room,1,undefined,1012).recoveryToken;
  const neighbor=rooms.rejoin(room,2,undefined,1013).recoveryToken;
  const ids=snapshot(room,{role:'host'},1014).pending;
  rooms.approve(room,ids[1].id,1015);
  assert.throws(()=>rooms.recovery(room,one,1015),status(409));
  assert.throws(()=>rooms.approve(room,ids[0].id,1015),status(409));
  assert.deepEqual(rooms.recovery(room,two,1015),{seat:1});
  assert.deepEqual(rooms.recovery(room,neighbor,1015),{pending:true});
  assert.equal(rooms.authorize(room,first),null);
  assert.deepEqual(rooms.admission(room).dropped,[{id:2,name:'Seat Two'}]);
});

test('E037 canceling a pending request leaves a separately requested claim valid and keeps the original seat dropped',()=>{
  const fixture=roomFixture();
  const {rooms}=fixture;
  const room=drop(fixture);
  const cancelled=rooms.rejoin(room,1,undefined,1011).recoveryToken;
  const retained=rooms.rejoin(room,1,undefined,1012).recoveryToken;
  const [old,current]=snapshot(room,{role:'host'},1012).pending;
  rooms.cancelRecovery(room,cancelled);
  assert.throws(()=>rooms.recovery(room,cancelled,1013),status(409));
  assert.throws(()=>rooms.approve(room,old.id,1013),status(409));
  assert.deepEqual(snapshot(room,{role:'host'},1013).pending,[current]);
  assert.equal(room.seats[0].presence,'dropped');
  rooms.approve(room,current.id,1014);
  assert.deepEqual(rooms.recovery(room,retained,1014),{seat:1});
});

test('E038 polling at an approval deadline omits the expired row before housekeeping',()=>{
  const fixture=roomFixture();
  const {rooms}=fixture;
  const room=drop(fixture);
  const ended=rooms.rejoin(room,1,undefined,1011).recoveryToken;
  const active=rooms.rejoin(room,1,undefined,1012).recoveryToken;
  const original=snapshot(room,{role:'host'},301010).pending;
  assert.equal(original.length,2);
  assert.deepEqual(snapshot(room,{role:'host'},301011).pending,[original[1]]);
  assert.throws(()=>rooms.approve(room,original[0].id,301011),status(409));
  assert.throws(()=>rooms.recovery(room,ended,301011),status(409));
  assert.deepEqual(rooms.recovery(room,active,301011),{pending:true});
});

test('E039 a finished match blocks old pending approvals and cannot expose private state through a display key',()=>{
  const fixture=roomFixture();
  const {rooms}=fixture;
  const room=drop(fixture);
  const recovery=rooms.rejoin(room,1,undefined,1011).recoveryToken;
  const [{id}]=snapshot(room,{role:'host'},1011).pending;
  const display=rooms.displayCredential(room);
  rooms.kick(room,1,1,1012);
  rooms.kick(room,2,1,1013);
  assert.equal(room.match.phase,'over');
  assert.throws(()=>rooms.approve(room,id,1014),status(409));
  assert.throws(()=>rooms.recovery(room,recovery,1014),status(409));
  const publicRoom=rooms.displaySnapshot(room,display);
  assert.deepEqual(publicRoom.seats,[]);
  assert.equal(publicRoom.pending,undefined);
  assert.equal(publicRoom.player,undefined);
});

test('E040 alternating creator rejects self-removal, while the other seat can be removed by its current week',()=>{
  const {rooms,room,first,second}=roomFixture({mode:'turn-based'});
  assert.equal(rooms.authorize(room,first).seat,1);
  assert.throws(()=>rooms.kick(room,1,1,501),status(409));
  assert(rooms.authorize(room,second));
  rooms.kick(room,2,1,502);
  assert.equal(rooms.authorize(room,second),null);
  const owner=snapshot(room,rooms.authorize(room,first),503);
  assert.equal(owner.manager,true);
  assert.equal(owner.player.name,'Seat One');
  assert.deepEqual(owner.game.seats.map(seat=>seat.id),[1]);
});
