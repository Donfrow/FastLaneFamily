import {hiringRules} from '../../packages/game-core/hiring.ts'
﻿import assert from 'node:assert/strict'
import test from 'node:test'
import {apply,beginWeek,createMatch,projectPlayer,projectPublic,quoteTravel} from '../../packages/game-core/index.ts'
import courses from '../../packages/game-core/education-data.json' with {type:'json'}

const position = 'bank:president'
const channel = {1:'computer',2:'phone'}
const restore = state => JSON.parse(JSON.stringify(state))

test('vacancy projections explain the scheduled reopening without forecasting occupied or frozen roles',()=>{
  let state = beginWeek(createMatch({names:['Clerk','Neighbor'],mode:'simultaneous',seed:42}))
  state.seats[0].location = 'employment'
  const opening = () => projectPlayer(state,1).career.offers.find(job=>job.id === position)
  assert.equal(opening().available,false)
  assert.equal(opening().nextOpening,2)

  state.seats[1].job = position
  assert.equal(opening().occupied,true)
  assert.equal(opening().nextOpening,undefined)
  state.seats[1].job = 'unemployed'

  state.careerLocks = {[position]:2}
  assert.match(opening().hiringBlock,/frozen through Week 2/)
  assert.equal(opening().nextOpening,undefined)
  delete state.careerLocks[position]

  state.town.warehouseClosed = true
  const warehouse = projectPlayer(state,1).career.offers.filter(job=>job.venue === 'warehouse')
  assert(warehouse.length > 0)
  assert(warehouse.every(job=>!job.nextOpening && /permanently closed/.test(job.hiringBlock)))
  state.town.warehouseClosed = false

  for (const seat of [1,2]) {
    const outcome = apply(state,{type:'endWeek',id:`forecast-end-${seat}`,seat,week:1,quoteVersion:projectPlayer(state,seat).version},0)
    assert(outcome.receipt.ok,outcome.receipt.message)
    state = outcome.state
  }
  state = beginWeek(restore(state))
  assert.equal(state.week,2)
  state.seats[0].location = 'employment'
  assert.equal(opening().available,true)
  assert.equal(opening().nextOpening,undefined)
})

function fixture() {
  let state = beginWeek(createMatch({names:['Computer applicant','Phone applicant'],mode:'simultaneous',
    seed:16,startingCash:500000,careerTime:'standard'}))
  let serial = 0

  const player = (seat = 1) => projectPlayer(state,seat)
  const command = (action,seat = 1) => ({id:'senior-race-' + ++serial,seat,week:state.week,quoteVersion:player(seat).version,...action})
  function send(action,seat = 1,now = 0) {
    const signed = command(action,seat)
    const result = apply(state,signed,now)
    assert(result.receipt.ok,result.receipt.message)
    assert.deepEqual(apply(result.state,signed,now),result)
    state = result.state
    return result.receipt
  }
  function next() {
    send({type:'endWeek'})
    send({type:'endWeek'},2)
    state = beginWeek(restore(state))
  }
  function travel(destination,seat = 1) {
    const quote = quoteTravel(state,seat,destination,'walk')
    assert(quote?.arrives && quote.affordable)
    if (!quote.minutes) return
    send({type:'travel',destination,mode:'walk',quoteVersion:quote.version},seat)
    const {id,endsAt} = player(seat).trip
    assert.equal(send({type:'finishTravel',tripId:id},seat,endsAt).arrived,destination)
  }
  function fileOnline(seat) {
    const listed = player(seat).hiring.jobs.find(row=>row.id === position)
    assert(listed.available)
    const before = player(seat)
    const receipt = send({type:'fileJobApplication',job:position,channel:channel[seat],
      vacancyVersion:listed.version,vacancySerial:listed.vacancySerial},seat)
    const quotedFee = seat === 1 ? 470 : 0
    assert.equal(before.hiring.channels.find(item=>item.channel === channel[seat]).fee,quotedFee)
    assert.equal(receipt.amount,quotedFee)
    assert.deepEqual([before.cash-player(seat).cash,before.minutes-player(seat).minutes],[quotedFee,30])
    assert.match(receipt.message,/one to three weeks/)
    assert.equal(player(seat).hiring.pending.find(item=>item.job === position).dueWeek,3)
    return listed
  }
  function office(id,seat = 1) {
    const offer = player(seat).career.offers.find(row=>row.id === id)
    assert(offer.available,id)
    return send({type:'applyJob',job:id,vacancyVersion:offer.version},seat)
  }

  next()
  assert.equal(state.week,2)
  // Seed the required six Management completions and 60 recent CFO hours for each applicant.
  // The vacancy, filings, reviews, offers and acceptance still come from normal commands.
  const management = courses.courses.filter(course=>course.track === 'management').slice(0,6)
  for (const seat of state.seats) {
    seat.education.levels = Object.fromEntries(management.map(({id,levels})=>[id,levels]))
    seat.workHistory = [{job:'bank:cfo',week:1,minutes:3600,paid:210000}]
  }
  travel('best',2)
  send({type:'buyPhone',itemId:'fewster-smart'},2)

  return {get state() { return state },player,command,send,next,travel,office,fileOnline}
}

test('retained remote hiring rules ? two legal online offers at one senior vacancy produce one hire in either receipt order', t => {
  t.mock.method(hiringRules,'remoteEnabled',()=>true)
  const g = fixture()
  g.travel('library')
  const listed = [g.fileOnline(1),g.fileOnline(2)]
  assert.deepEqual(listed.map(item=>item.version),[0,0])
  assert.deepEqual(listed.map(item=>item.vacancySerial),[0,0])
  g.next()
  assert.equal(g.state.week,3)
  g.travel('library')
  const signed = [1,2].map(seat=>g.command({type:'acceptJobOffer',job:position,channel:channel[seat]},seat))
  const before = [g.player(),g.player(2)]
  for (const view of before) {
    assert.deepEqual(view.hiring.offers.map(({job,week,openHireSerial})=>[job,week,openHireSerial]),[[position,3,0]])
    assert(view.employmentNotices.some(notice=>notice.job === position && notice.kind === 'offered'))
  }

  for (const order of [[1,2],[2,1]]) {
    let state = restore(g.state)
    const receipts = []
    for (const seat of order) {
      const command = signed[seat-1]
      const result = apply(state,command,0)
      assert(result.receipt.ok,result.receipt.message)
      receipts.push(result.receipt)
      // A persisted room used after reconnect still deduplicates the submitted command ID.
      state = restore(result.state)
      const replay = apply(state,command,0)
      assert.deepEqual(replay.receipt,restore(result.receipt))
      assert.equal(replay.state,state)
    }
    const [winner,loser] = order
    assert.deepEqual(receipts.map(item=>item.hired),[true,false])
    assert.match(receipts[0].message,/Accepted President/)
    assert.match(receipts[1].message,/vacancy was filled while you waited/)
    assert.equal(state.careerVersions[position],1)
    assert.equal(state.hireSerials[position],1)
    assert.deepEqual(state.seats.filter(seat=>seat.job === position).map(seat=>seat.id),[winner])
    assert.equal(projectPlayer(state,winner).hiring.results[position].status,'Accepted')
    assert.equal(projectPlayer(state,loser).hiring.results[position].status,'Denied')
    for (const [index,original] of before.entries()) {
      const seat = index+1
      const after = projectPlayer(state,seat)
      assert.deepEqual([after.cash,after.minutes],[original.cash,original.minutes])
      assert.equal(after.hiring.offers.length,0)
      const acceptance = after.employmentNotices.filter(notice=>notice.job === position && notice.kind === 'hired')
      assert.deepEqual(acceptance.map(notice=>notice.message),seat === winner ? ['Accepted President.'] : [])
      assert(!after.employmentNotices.some(notice=>/filled while you waited/.test(notice.message)))
    }
    assert.doesNotMatch(JSON.stringify(projectPublic(state)),/President|vacancy was filled|Applicants|hiring/)
  }
})

test('retained remote hiring rules ? a deferred office reservation beats an eligible phone application and the watched job reopens after the hire leaves', t => {
  t.mock.method(hiringRules,'remoteEnabled',()=>true)
  const g = fixture()
  g.travel('employment')
  const before = g.player()
  const receipt = g.office(position)
  assert.match(receipt.message,/review your application next week/)
  assert.deepEqual([before.cash-g.player().cash,before.minutes-g.player().minutes],[0,120])
  assert.deepEqual(g.player().hiring.senior.map(({job,filedWeek})=>[job,filedWeek]),[[position,2]])

  g.send({type:'watchJob',job:position,enabled:true},2)
  g.fileOnline(2)
  assert.deepEqual(g.player(2).hiring.senior,[])
  assert.deepEqual(g.player().hiring.pending,[])
  g.next()
  const office = g.player()
  const remote = g.player(2)
  assert.equal(office.job,position)
  assert.deepEqual(office.hiring.senior,[])
  assert(office.employmentNotices.some(notice=>notice.job === position && notice.kind === 'hired'))
  assert.equal(remote.job,'poutine:crew')
  assert.deepEqual(remote.hiring.offers,[])
  assert.deepEqual(remote.hiring.pending,[])
  assert.equal(remote.hiring.results[position].status,'Denied')
  assert(remote.employmentNotices.some(notice=>notice.job === position && notice.kind === 'declined'))
  assert.equal(g.state.careerVersions[position],1)
  assert.equal(g.state.hireSerials[position],1)
  assert.doesNotMatch(JSON.stringify(projectPublic(g.state)),/President|application|denied/i)

  g.travel('employment')
  assert.equal(g.office('bank:queue').hired,true)
  assert.equal(g.state.careerVersions[position],2)
  assert.equal(g.state.hireSerials[position],1)
  do g.next()
  while (g.state.week < 12 && !g.player(2).hiring.jobs.find(row=>row.id === position)?.available)
  const reopened = g.player(2)
  assert.deepEqual(reopened.employmentNotices.filter(notice=>notice.job === position).map(notice=>notice.kind),['opening'])
  assert.deepEqual(reopened.hiring.watched,[position])
  assert.equal(reopened.hiring.jobs.find(row=>row.id === position).available,true)
  assert.deepEqual(beginWeek(restore(g.state)),restore(g.state))
})

test('competing in-person senior applications reserve for the round-priority seat even when it filed second', () => {
  const g = fixture()
  for (const seat of [2,1]) {
    g.travel('employment',seat)
    const before = g.player(seat)
    assert.match(g.office(position,seat).message,/review your application next week/)
    assert.deepEqual([before.cash-g.player(seat).cash,before.minutes-g.player(seat).minutes],[0,120])
    assert.deepEqual(g.player(seat).hiring.senior.map(item=>item.job),[position])
  }
  g.next()
  assert.equal(g.state.week,3)
  assert.deepEqual(g.state.seats.map(seat=>seat.job),[position,'poutine:crew'])
  assert.equal(g.state.careerVersions[position],1)
  assert.equal(g.state.hireSerials[position],1)
  assert(g.player().employmentNotices.some(notice=>notice.job === position && notice.kind === 'hired'))
  assert(g.player(2).employmentNotices.some(notice=>notice.job === position && notice.kind === 'declined' &&
    /Another applicant was selected/.test(notice.message)))
  for (const seat of [1,2]) assert.deepEqual(g.player(seat).hiring.offers,[])
})
