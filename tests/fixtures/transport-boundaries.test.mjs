import assert from 'node:assert/strict'
import test from 'node:test'
import {apply, beginWeek, createMatch, projectPlayer, projectPublic, quoteTravel} from '../../packages/game-core/index.ts'

function transportGame(initial, prefix = 'transport') {
  let state = initial
  let nextId = 1
  function send(action,{seat = 1,now = 0,ok = true} = {}) {
    const command = {seat,week:state.week,id:`${prefix}-${nextId++}`,quoteVersion:state.seats[seat-1].version,...action}
    const result = apply(state,command,now)
    assert.equal(result.receipt.ok,ok,result.receipt.message)
    if (!ok) assert.equal(result.state,state)
    state = result.state
    if (ok) assert.deepEqual(apply(state,command,now),result)
    return result.receipt
  }
  return {
    send,
    get state() { return state },
    get seat() { return state.seats[0] },
    at(location) { state.seats[0].location = location },
    player() { return projectPlayer(state,1) },
    quote(destination,mode) { return quoteTravel(state,1,destination,mode) },
    travel(destination,mode) {
      const quote = this.quote(destination,mode)
      assert(quote?.affordable && quote.arrives,quote?.blocked ?? 'Travel quote unavailable')
      const {cash,minutes} = this.player()
      send({type:'travel',destination,mode,quoteVersion:quote.version})
      const passenger = this.player()
      assert.equal(passenger.cash,cash)
      assert.equal(passenger.minutes,minutes)
      assert.equal(passenger.trip.mode,quote.mode)
      const arrival = send({type:'finishTravel',tripId:passenger.trip.id},{now:passenger.trip.endsAt})
      assert.equal(arrival.arrived,destination)
      assert.equal(arrival.amount,quote.fare)
      assert.equal(this.player().cash,cash-quote.fare)
      assert.equal(this.player().minutes,minutes-quote.minutes)
      return quote
    },
    prepareNextWeek() { send({type:'endWeek'},{seat:2}) },
    startWeek({deserialize = false} = {}) {
      state = beginWeek(deserialize ? JSON.parse(JSON.stringify(state)) : state)
    },
  }
}

const initial = (seed,options = {}) => beginWeek(createMatch({names:['Rider','Neighbor'],mode:'simultaneous',
  startingCash:5000000,seed,...options}))

test('Phone chauffeur selection charges once immediately and unchecked selection skips weekly renewal', () => {
  const game = transportGame(initial(3))
  const start = game.player()
  assert.equal(game.send({type:'choosePhoneTravelMode',mode:'chauffeur'}).amount,150000)
  assert.equal(game.player().transport.mode,'chauffeur')
  assert.equal(game.player().transport.chauffeur.remember,false)
  assert.equal(game.send({type:'choosePhoneTravelMode',mode:'chauffeur'}).amount,0)
  game.send({type:'rememberPhoneTravelMode',remember:false})
  assert.deepEqual([game.player().cash,game.player().minutes,game.player().transport.rememberSelection],
    [start.cash-150000,start.minutes,false])
  assert.doesNotMatch(JSON.stringify(projectPublic(game.state)),/rememberSelection|selectedMode|chauffeur/)

  game.send({type:'endWeek'})
  game.prepareNextWeek()
  game.startWeek({deserialize:true})
  const resumed = game.player()
  assert.equal(resumed.transport.mode,'walk')
  assert.equal(resumed.transport.rememberSelection,true)
  assert.equal(resumed.transport.chauffeur.active,false)
  assert.equal(resumed.recap.chauffeurFees,150000)
  assert.equal(resumed.ledger.chauffeurFees,undefined)
})

test('Bulkcycle wear uses two real spares, repairs the exhausted fleet once, and values remaining stock and active distance', () => {
  const game = transportGame(initial(3))
  game.seat.health = 70
  game.at('poutine')
  game.send({type:'buy',item:'garden-poutine'})
  game.at('bulk')
  assert.equal(game.send({type:'buy',item:'bulkcycle'}).amount,46000)
  const bike = () => game.player().transport.bike
  assert.equal(bike().remaining,3)

  function assertBikeValue(remaining) {
    const noFleet = structuredClone(game.state)
    delete noFleet.seats[0].transport.bike
    const retainedValue = game.player().scores.details.belongings-projectPlayer(noFleet,1).scores.details.belongings
    assert.equal(retainedValue,Math.round(46000*remaining/3/2))
  }

  assertBikeValue(3)
  const wearWeeks = []
  for (let week = 1; week < 17; week++) {
    const bikeQuote = game.travel('dollar','bike')
    assert.equal(bikeQuote.fare,0)
    assert.equal(game.seat.transport.riddenBike,'bulkcycle')
    assert.equal(game.seat.transport.activeDistance,bikeQuote.covered)
    game.send({type:'endWeek'})
    if (week === 1) {
      assert.equal(game.player().recap.mealHealthChange,4)
      assert.equal(game.player().recap.health,74+Math.min(2,bikeQuote.covered/20))
    }
    assert.equal(game.seat.transport.activeDistance,0)
    const cashAtSettlement = game.player().cash
    game.prepareNextWeek()
    const notes = game.seat.eventNotices
    const wear = notes.find(note => /bike broke|bike set broke/.test(note))
    if (wear) wearWeeks.push(game.state.week)
    if (game.state.week === 17) {
      assert.match(wear,/bike set broke\. You spent \$25\.00 to repair it\.$/i)
      assert.equal(game.seat.cash,cashAtSettlement-2500)
      assert.equal(game.seat.pendingBikeRepairCost,2500)
      assert.equal(game.seat.recap.shoppingPurchases,undefined)
    }
    game.startWeek({deserialize:game.state.week === 17})
    const remaining = game.state.week < 3 || game.state.week === 17 ? 3 : game.state.week < 15 ? 2 : 1
    assert.equal(bike().remaining,remaining)
    assertBikeValue(remaining)
    if (wear && game.state.week !== 17) assert.match(wear,/switched to a spare/i)
  }
  assert.deepEqual(wearWeeks,[3,15,17])
  assert.equal(game.seat.pendingBikeRepairCost,undefined)
  assert.equal(game.player().ledger.purchases,2500)
  assert.equal(game.player().ledger.shoppingPurchases,2500)
  game.travel('dollar','bike')
  game.send({type:'endWeek'})
  assert.equal(game.player().recap.shoppingPurchases,2500)
  assert.doesNotMatch(JSON.stringify(projectPublic(game.state)),/activeDistance|bikeUnits|needed repairs|pendingBikeRepairCost/)
})

test('a scooter already broken in an older save can be repaired away from home once', () => {
  const game = transportGame(initial(10))
  game.at('dave')
  game.send({type:'buy',item:'dave-e-scooter'})
  game.seat.transport.scooter.broken = true
  const {transport,cash} = game.player()
  assert.doesNotMatch(JSON.stringify(transport),/at home|apartment/i)
  assert.equal(transport.repair.blocked,undefined)
  game.send({type:'repairScooter'})
  game.send({type:'repairScooter'},{ok:false})
  assert.equal(game.player().cash,cash-transport.repair.price)
})

test('a ridden Discount Dave scooter breaks with a five-point injury and automatically repairs for $25', () => {
  const game = transportGame(initial(10))
  game.at('dave')
  game.send({type:'buy',item:'dave-e-scooter'})
  game.travel('dollar','scooter')
  assert.equal(game.seat.transport.riddenScooter,'dave-e-scooter')
  assert.equal(game.seat.transport.activeDistance,0)
  game.send({type:'endWeek'})
  const endHealth = game.player().recap.health
  game.prepareNextWeek()
  assert.equal(game.seat.health,endHealth-5)
  assert.equal(game.seat.newsDesk.lastHardshipWeek,2)
  game.startWeek({deserialize:true})
  assert.equal(game.seat.newsDesk.lastHardshipWeek,2)
  assert(!game.player().transport.scooter.broken)
  assert(game.player().retail.notices.some(note => /scooter broke\. You spent \$25\.00 to repair it\.$/.test(note)))
  assert.equal(game.player().ledger.shoppingPurchases,2500)
  const {cash,minutes} = game.player()
  game.send({type:'repairScooter'},{ok:false})
  assert.deepEqual([game.player().cash,game.player().minutes],[cash,minutes])
  const walking = game.quote('poutine','walk')
  const scooter = game.travel('poutine','scooter')
  assert.equal(scooter.fare,0)
  assert(scooter.minutes < walking.minutes)
})

test('a non-injury scooter breakdown preserves Health and leaves no CBC hardship', () => {
  const game = transportGame(initial(10))
  game.at('wally')
  game.send({type:'buy',item:'e-scooter'})
  game.travel('dollar','scooter')
  game.send({type:'endWeek'})
  const endHealth = game.player().recap.health
  game.prepareNextWeek()
  game.startWeek()
  assert(!game.player().transport.scooter.broken)
  assert.equal(game.player().health,endHealth)
  assert.equal(game.seat.newsDesk?.lastHardshipWeek,undefined)
})

test('expired chauffeur chooses the fastest affordable available transport for confirmed trips only', () => {
  const original = transportGame(initial(42,{starterRideshare:false}))
  original.at('wally')
  original.send({type:'buy',item:'bike'})
  original.send({type:'buy',item:'e-scooter'})
  original.at('best')
  original.send({type:'buyPhone',itemId:'fewster-smart'})
  assert.equal(original.send({type:'hireChauffeur',remember:true}).amount,150000)
  assert.equal(original.player().transport.preferred,'chauffeur')
  assert.equal(original.player().transport.chauffeur.active,true)
  original.seat.cash = 1000
  original.send({type:'endWeek'})
  original.prepareNextWeek()
  original.startWeek()
  assert.equal(original.player().chauffeurUnavailable,true)
  assert.equal(original.player().transport.chauffeur.active,false)
  assert.equal(original.player().ledger.fares,0)
  const fare = original.quote('poutine','rideshare').fare
  assert.equal(fare,2200)

  const cases = [
    {name:'right-on-fare', mode:'rideshare',cash:fare},
    {name:'one-cent-short', mode:'scooter',cash:fare-1},
    {name:'broken-scooter', mode:'bike',cash:fare-1,broken:true},
    {name:'no-bike', mode:'walk',cash:fare-1,broken:true,withoutBike:true},
    {name:'damaged-smart', mode:'scooter',cash:fare,cracked:true},
  ]
  for (const {name,mode,cash,broken,withoutBike,cracked} of cases) {
    const game = transportGame(structuredClone(original.state),name)
    game.seat.cash = cash
    if (broken) game.seat.transport.scooter.broken = true
    if (withoutBike) delete game.seat.transport.bike
    if (cracked) game.seat.delivery.phone.cracked = true
    const before = structuredClone(game.state)
    const expected = game.quote('poutine',mode)
    const offered = game.quote('poutine','chauffeur')
    assert.equal(offered.mode,mode,name)
    assert.equal(offered.minutes,expected.minutes,name)
    assert.equal(offered.fare,mode === 'rideshare' ? fare : 0,name)
    assert.deepEqual(game.state,before,name)
    assert.equal(game.player().transport.preferred,'chauffeur')
    game.travel('poutine','chauffeur')
    assert.equal(game.player().ledger.fares,offered.fare,name)
    assert.equal(game.player().transport.preferred,'chauffeur')
    assert.equal(projectPlayer(game.state,2).ledger.fares,0)
  }
})
