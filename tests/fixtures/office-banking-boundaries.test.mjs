import {hiringRules} from '../../packages/game-core/hiring.ts'
﻿import assert from 'node:assert/strict'
import test from 'node:test'
import {apply,beginWeek,createMatch,projectPlayer,projectPublic,quoteTravel} from '../../packages/game-core/index.ts'

function game(seed) {
  let state = beginWeek(createMatch({names:['Owner','Neighbor'],mode:'simultaneous',seed,startingCash:1000000}))
  let serial = 0
  function send(action,{seat = 1,now = 0,ok = true} = {}) {
    const command = {id:'office-banking-' + ++serial,seat,week:state.week,quoteVersion:state.seats[seat-1].version,...action}
    const result = apply(state,command,now)
    assert.equal(result.receipt.ok,ok,result.receipt.message)
    if (ok) assert.deepEqual(apply(result.state,command,now),result)
    else assert.equal(result.state,state)
    state = result.state
    return result.receipt
  }
  return {
    send,
    get state() { return state },
    owner(seat = 1) { return state.seats[seat-1] },
    player(seat = 1) { return projectPlayer(state,seat) },
    travel(destination,seat = 1) {
      const quote = quoteTravel(state,seat,destination,'walk')
      assert(quote?.arrives && !quote.blocked,quote?.blocked ?? destination)
      if (!quote.minutes) return
      send({type:'travel',destination,mode:'walk',quoteVersion:quote.version},{seat})
      const {id,endsAt} = this.player(seat).trip
      assert.equal(send({type:'finishTravel',tripId:id},{seat,now:endsAt}).arrived,destination)
    },
    nextWeek() {
      send({type:'endWeek'})
      send({type:'endWeek'},{seat:2})
      state = beginWeek(JSON.parse(JSON.stringify(state)))
    },
    offer(id,seat = 1) {
      const offer = this.player(seat).career.offers.find(job=>job.id === id)
      assert(offer,id)
      return offer
    },
    applyAtOffice(id,seat = 1) {
      const offer = this.offer(id,seat)
      return send({type:'applyJob',job:id,vacancyVersion:offer.version},{seat})
    },
  }
}

test('remote rent and savings use a powered working home computer or the library and post to one account', () => {
  const g = game(42)
  const deposit = {type:'depositSavings',amount:12500}
  const rent = {type:'prepayRent',remote:true}
  function deniedAtHome() {
    const {bank,housing} = g.player()
    assert.equal(bank.accessible,false)
    assert.equal(housing.remotePrepay,undefined)
    assert.match(g.send(deposit,{ok:false}).message,/use banking/i)
    assert.match(g.send(rent,{ok:false}).message,/online computer access/i)
  }

  deniedAtHome()
  g.travel('library')
  const library = g.player()
  assert.equal(library.bank.accessible,true)
  assert.equal(library.housing.remotePrepay.total,112000)
  assert(g.send(deposit).ok)
  assert.deepEqual([g.player().bank.savings,library.cash-g.player().cash],[12500,12500])

  g.travel('best')
  g.send({type:'buy',item:'best-desktop'})
  assert.equal(g.player().bank.accessible,false)
  g.travel(g.owner().home)
  assert.equal(g.player().bank.accessible,true)
  assert.equal(g.player().bank.savings,12500)
  const before = g.player()
  assert.equal(g.send(rent).amount,112000)
  assert.deepEqual([g.player().housing.dueWeek,before.cash-g.player().cash,g.player().bank.savings],[8,112000,12500])

  // Model a previously damaged computer while retaining the actual paid copy.
  g.owner().inventory.appliances[0].condition = 'damaged'
  deniedAtHome()
  g.travel('library')
  assert.equal(g.player().bank.accessible,true)
  assert.equal(g.player().housing.remotePrepay.nextDueWeek,12)
  assert.equal(g.player().bank.savings,12500)
  assert.equal(g.player(2).bank.savings,0)
  assert.doesNotMatch(JSON.stringify(projectPublic(g.state)),/remotePrepay|savings|112000/)
})

test('retained remote hiring rules ? office hiring and online filing immediately before the permanent warehouse closure preserve earlier wages', t => {
  t.mock.method(hiringRules,'remoteEnabled',()=>true)
  const g = game(465)
  while (g.state.week < 7) g.nextWeek()
  const role = 'warehouse:picker'
  g.travel('employment')
  assert(g.offer(role).available)
  assert.equal(g.applyAtOffice(role).hired,true)
  assert.equal(g.player().job,role)
  g.travel('threads')
  g.send({type:'buy',item:'threads-casual'})
  g.travel('warehouse')
  assert.equal(g.send({type:'work'}).amount,12000)

  g.travel('library',2)
  const secondRole = 'warehouse:sorter'
  const listed = g.player(2).hiring.jobs.find(job=>job.id === secondRole)
  assert(listed.available)
  assert.match(g.send({type:'fileJobApplication',job:secondRole,channel:'computer',
    vacancyVersion:listed.version,vacancySerial:listed.vacancySerial},{seat:2}).message,/one to three weeks/)
  assert(g.player(2).hiring.pending.some(application=>application.job === secondRole))
  g.nextWeek()
  assert.equal(g.state.week,8)
  assert.equal(projectPublic(g.state).town.warehouseClosed,true)
  assert.match(projectPublic(g.state).town.news.title,/Fulfillment #4 Closes/)
  assert.equal(quoteTravel(g.state,1,'warehouse','walk'),null)
  assert.equal(g.player().recap.wages,12000)
  assert.equal(g.player().job,'unemployed')
  assert(g.player().employmentNotices.some(notice=>notice.job === role && /closure/i.test(notice.message)))
  assert(!g.player(2).hiring.pending.some(application=>application.job === secondRole))
  assert(g.player(2).employmentNotices.some(notice=>notice.job === secondRole && notice.kind === 'closure'))
  assert(!g.player().employmentNotices.some(notice=>notice.job === secondRole))
  g.travel('employment')
  assert.equal(g.offer(role).available,false)
  assert.equal(g.offer(secondRole).available,false)
})

test('a seeded workplace protest closes travel, shifts, and office vacancies', () => {
  const g = game(4)
  g.travel('poutine')
  assert.equal(g.send({type:'work'}).amount,9000)
  g.travel('employment',2)
  assert.equal(g.offer('poutine:lead',2).available,true)
  g.travel('news')
  assert.equal(g.send({type:'cbcTip'}).amount,1500)
  g.nextWeek()
  assert.match(projectPublic(g.state).town.news.title,/Protests Erupt/)
  assert(projectPublic(g.state).town.closed.includes('main-campus:poutine'))
  assert.equal(g.player().recap.wages,9000)
  assert.equal(g.player().job,'poutine:crew')
  assert.equal(quoteTravel(g.state,1,'poutine','walk'),null)
  assert.match(g.send({type:'travel',destination:'poutine',mode:'walk'},{ok:false}).message,/closed this week due to a protest/)
  // A saved occupant still cannot work after access closes for the week.
  g.owner().location = 'poutine'
  assert.match(g.send({type:'work'},{ok:false}).message,/closed this week due to a protest/)
  g.travel('employment',2)
  assert.equal(g.offer('poutine:lead',2).available,false)
  assert.match(g.applyAtOffice('poutine:lead',2).message,/Poutine Palace is closed this week due to a protest/)
})
