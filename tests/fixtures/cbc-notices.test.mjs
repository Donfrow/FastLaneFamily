import assert from 'node:assert/strict'
import test from 'node:test'
import {apply, beginWeek, createMatch, jobs, projectPlayer, projectPublic, START_MINUTES} from '../../packages/game-core/index.ts'
import {initialNewsDesk, resolveNewsWeek, collectNewsNotices, isFailedTip} from '../../packages/game-core/news.ts'
import {workplaceStories, workplaceHeadlines} from '../../packages/game-core/whistleblower-stories.ts'

function resolveTip(job, ...rolls) {
  const desk = initialNewsDesk()
  const seller = {id:1,name:'Seller',cash:0}
  const rival = {id:2,name:'Brent',cash:0}
  desk.rivalTips.push({week:2,source:1,target:2})
  const paper = resolveNewsWeek(desk,[seller,rival],2,{
    heldJob:owner=>owner === rival ? job : undefined,
    random:()=>{ assert(rolls.length); return rolls.shift() },
  })
  assert.equal(rolls.length,0)
  return {paper, notices:collectNewsNotices(seller,2)}
}

test('20 workplace stories cover every job site and use one headline draw after publication',()=>{
  assert.equal(workplaceStories.length,20)
  const sites = new Map(Object.values(jobs).filter(job=>job.venue).map(job=>[job.venue,job]))
  assert.equal(sites.size,34)
  for (const [venue,job] of sites) {
    const pool = workplaceHeadlines(venue).map(write=>write('Brent'))
    assert(pool.length >= 2,venue)
    assert.equal(resolveTip(job,0.2,0).paper.title,pool[0])
    assert.equal(resolveTip(job,0.5,0.999).paper.title,pool.at(-1))
  }
  const generic = resolveTip(undefined,0.1,0).paper.title
  assert.match(generic,/Brent/)
  assert.equal(resolveTip({venue:'unknown'},0.1,0).paper.title,generic)
})

test('failed rival tips use no headline draw and saved receipts retain the failure cue',()=>{
  const {paper,notices:[receipt]} = resolveTip(undefined,0.9)
  assert.equal(paper,undefined)
  assert.equal(receipt.failedTip,true)
  assert(isFailedTip({detail:receipt.detail}))
  assert(!isFailedTip(compensation))
})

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

for (const {seed,job,donation = 0,happinessLost = 0,minutesLost = 0,openingMinutes} of [
  {seed:30,donation:4200},
  {seed:35,donation:2000},
  {seed:30,job:'bank:cfo',donation:1600},
  {seed:1},
  {seed:1,job:'bank:cfo',happinessLost:3,minutesLost:180},
  {seed:50,happinessLost:3,minutesLost:60,openingMinutes:60},
]) {
  test(`a hardship follow-up resolves privately and uses the job at sale (seed ${seed}, ${job ?? 'unemployed'})`, () => {
    let state = beginWeek(createMatch({names:['Seller','Neighbor'],mode:'simultaneous',seed}))
    state.seats[0].location = 'news'
    if (job) state.seats[0].job = job
    const sale = {type:'cbcHardship',seat:1,week:1,id:'hardship-sale',quoteVersion:state.seats[0].version}
    const sold = apply(state,sale,0)
    assert(sold.receipt.ok,sold.receipt.message)
    state = sold.state
    assert.equal(projectPlayer(state,1).cash,200600)
    assert.deepEqual(projectPlayer(state,1).cbcNotices,[])
    assert.equal(apply(state,sale,0).state,state)
    for (const seat of [1,2]) {
      const finished = apply(state,{type:'endWeek',seat,week:1,id:`finish-${seat}`},0)
      assert(finished.receipt.ok,finished.receipt.message)
      state = finished.state
    }
    const saved = JSON.parse(JSON.stringify(state))
    saved.seats[0].job = 'unemployed'
    if (openingMinutes) saved.seats[0].nextPenalty = START_MINUTES-openingMinutes
    const control = structuredClone(saved)
    delete control.seats[0].newsDesk.hardshipFollowUpWeek
    const withoutStory = projectPlayer(beginWeek(control),1)
    const started = beginWeek(saved)
    const seller = projectPlayer(started,1)
    assert.equal(seller.cash,withoutStory.cash+donation)
    assert.equal(seller.happiness,withoutStory.happiness-happinessLost)
    assert.equal(seller.minutes,withoutStory.minutes-minutesLost)
    assert.equal(seller.ledger.cbcDonations ?? 0,donation)
    assert.equal(seller.cbcNotices.length,1)
    const [notice] = seller.cbcNotices
    assert.equal(notice.amount ?? 0,donation)
    assert.equal(notice.happinessLost ?? 0,happinessLost)
    assert.equal(notice.minutesLost ?? 0,minutesLost)
    if (happinessLost) {
      assert.match(notice.detail,/harassed you on the street.*lost time hiding in your apartment/i)
      assert.equal(seller.turnStartHours.losses.at(-1).minutes,minutesLost)
    } else {
      assert.match(notice.detail,donation ? /sent donations/ : /^Nobody was moved by your story\.$/)
    }
    assert.equal(started.seats[0].newsDesk.hardshipFollowUpWeek,undefined)
    assert.equal(started.seats[0].newsDesk.hardshipJobTier,undefined)
    assert.deepEqual(projectPlayer(started,2).cbcNotices,[])
    assert.doesNotMatch(JSON.stringify(projectPublic(started)),/CBC Profiles Seller|cbcDonations|hardshipFollowUpWeek/)
    assert.equal(projectPlayer(beginWeek(JSON.parse(JSON.stringify(started))),1).cash,seller.cash)
    const attempt = {type:'acknowledgeWeek',seat:1,week:2,id:'start-week'}
    assert.equal(apply(started,attempt,0).receipt.ok,false)
    const reviewed = apply(started,{type:'dismissWeeklyNotice',notice:'cbc',seat:1,week:2,id:'review-story'},0)
    assert(reviewed.receipt.ok,reviewed.receipt.message)
    assert(apply(reviewed.state,attempt,0).receipt.ok)
  })
}
