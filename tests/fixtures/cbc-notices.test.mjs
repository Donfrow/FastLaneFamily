import assert from 'node:assert/strict'
import test from 'node:test'
import {apply, beginWeek, createMatch, projectPlayer, projectPublic} from '../../packages/game-core/index.ts'

const compensation = {week:1,title:'CBC Retracts Its Story',detail:'CBC has retracted its story about you.',amount:2500}
const later = {week:2,title:'Future CBC update',detail:'Queued for the next week.'}

test('CBC compensation is credited at first start and its typed notice remains private after serialization', () => {
  const state = createMatch({names:['Owner','Neighbor'],mode:'simultaneous'})
  state.seats[0].newsDesk = {actionWeek:0,used:[],notices:[compensation,later],tierBlockedThrough:{}}
  const started = beginWeek(state)
  const owner = projectPlayer(started,1)
  assert.equal(owner.cash,202500)
  assert.deepEqual(owner.cbcNotices,[compensation])
  assert(!owner.retail.notices.some(notice => notice.includes(compensation.title)))
  assert.deepEqual(started.seats[0].newsDesk.notices,[later])
  assert.deepEqual(projectPlayer(started,2).cbcNotices,[])
  assert.doesNotMatch(JSON.stringify(projectPublic(started)),/cbcNotices|2500|Retracts Its Story/)

  const reloaded = JSON.parse(JSON.stringify(started))
  const returned = projectPlayer(beginWeek(reloaded),1)
  assert.equal(returned.cash,owner.cash)
  assert.deepEqual(returned.cbcNotices,[compensation])
  const legacy = structuredClone(reloaded)
  delete legacy.seats[0].cbcNotices
  legacy.seats[0].retailNotices.push('CBC Retracts Its Story. Compensation $25.00.')
  assert.deepEqual(projectPlayer(legacy,1).cbcNotices,[])
  assert(projectPlayer(legacy,1).retail.notices.includes('CBC Retracts Its Story. Compensation $25.00.'))
  assert.equal(projectPlayer(legacy,1).cash,owner.cash)
})

test('a shared-device Ready boundary conceals the previous seat’s typed CBC notices', () => {
  const state = createMatch({names:['Owner','Neighbor'],mode:'local'})
  state.seats[0].newsDesk = {actionWeek:0,used:[],notices:[compensation],tierBlockedThrough:{}}
  const first = apply(state,{type:'ready',seat:1,week:1,id:'owner-plays'},0)
  assert(first.receipt.ok,first.receipt.message)
  assert.deepEqual(projectPlayer(first.state,1).cbcNotices,[compensation])
  const settled = apply(first.state,{type:'endWeek',seat:1,week:1,id:'owner-settled'},0)
  assert(settled.receipt.ok,settled.receipt.message)
  assert.equal(projectPlayer(settled.state,1),null)
  assert.equal(projectPlayer(settled.state,2),null)
  const next = apply(settled.state,{type:'ready',seat:2,week:1,id:'neighbor-plays'},0)
  assert(next.receipt.ok,next.receipt.message)
  assert.deepEqual(projectPlayer(next.state,2).cbcNotices,[])
  assert.equal(projectPlayer(next.state,2).cash,200000)
})
