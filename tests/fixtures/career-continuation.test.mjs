import assert from 'node:assert/strict';
import test from 'node:test';
import {apply,beginWeek,createMatch,projectPlayer} from '../../packages/game-core/index.ts';
import {weightedHours} from '../../packages/game-core/career.ts';

test('the 80-hour boundary changes overlapping Shift Supervisor credit without rewriting the filed application',()=>{
  let state = beginWeek(createMatch({names:['Worker','Neighbor'],mode:'simultaneous',seed:3,careerTime:'standard'}));
  const dispatcher = 'warehouse:dispatcher';
  const equipment = 'warehouse:equipment';
  const supervisor = 'warehouse:supervisor';
  const operations = 'warehouse:operations-manager';
  const owner = ()=>state.seats[0];
  const player = ()=>projectPlayer(state,1);
  const applyFor = (id,action) => {
    const result = apply(state,{...action,id,week:1,seat:1},0);
    assert(result.receipt.ok,result.receipt.message);
    state = result.state;
    return result.receipt;
  };
  owner().job = equipment;
  owner().location = 'threads';
  applyFor('recency-wardrobe',{type:'buy',item:'threads-dress',quoteVersion:player().version});
  owner().location = 'library';
  owner().workHistory = [
    {job:dispatcher,minutes:1439,week:1},
    {job:equipment,minutes:720,week:1},
    {job:'poutine:crew',minutes:2640,week:1},
  ];
  const filing = player().hiring.jobs.find(job=>job.id === 'bank:queue');
  applyFor('recency-file',{type:'fileJobApplication',job:filing.id,channel:'computer',quoteVersion:player().version,
    vacancyVersion:filing.version,vacancySerial:filing.vacancySerial});
  const filed = structuredClone(owner().hiring.pending);
  const history = structuredClone(owner().workHistory);
  const filedReceipt = structuredClone(state.receipts['1:recency-file']);
  const office = id=>player().career.offers.find(job=>job.id === id).experience[0];
  const qualifying = new Set([dispatcher,equipment]);
  assert.equal(history.reduce((total,shift)=>total+shift.minutes,0),4799);
  assert.equal(weightedHours(history,qualifying,new Set()),2159/60);
  owner().location = 'employment';
  const gate = office(supervisor);
  assert.match(gate.line,/35\.98\/36 h/);
  assert.equal(gate.met,false);
  const unrelated = office(operations);
  assert.match(unrelated.line,/0\/45 h/);

  owner().location = 'warehouse';
  owner().minutes = 2;
  const shift = applyFor('recency-final-shift',{type:'work'});
  assert.equal(shift.exhausted,true);
  assert.equal(player().ledger.minutesWorked,2);
  assert.equal(owner().workHistory.reduce((total,row)=>total+row.minutes,0),4801);
  assert.equal(weightedHours(owner().workHistory,qualifying,new Set()),2160.5/60);
  assert.deepEqual(owner().workHistory.slice(0,-1),history);
  assert.deepEqual(owner().workHistory.at(-1),{job:equipment,minutes:2,week:1,paid:shift.amount});
  assert.deepEqual(owner().hiring.pending,filed);
  assert.deepEqual(state.receipts['1:recency-file'],filedReceipt);
  owner().location = 'employment';
  assert.match(office(supervisor).line,/36\/36 h/);
  assert.equal(office(supervisor).met,true);
  assert.deepEqual(office(operations),unrelated);
});
