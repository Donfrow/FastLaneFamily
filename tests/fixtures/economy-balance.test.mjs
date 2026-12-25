import assert from 'node:assert/strict'
import test from 'node:test'
import {apply,beginWeek,createMatch,garbageProfile,locations,projectPlayer,quoteTravel} from '../../packages/game-core/index.ts'
import {phoneRoundEvent,prepareDeliveryArrivals,prepareRecurringFood} from '../../packages/game-core/delivery.ts'
import {resolveGarbage} from '../../packages/game-core/garbage.ts'
import {activateLease,settleHousing} from '../../packages/game-core/housing.ts'
import {prepareTransportWeek} from '../../packages/game-core/travel-modes.ts'
import {weekendOutcome} from '../../packages/game-core/weekend.ts'

function game(economyVersion) {
  let state = beginWeek(createMatch({names:['Buyer','Neighbor'],mode:'simultaneous',economyVersion,startingCash:300000}))
  let serial = 0
  return {
    get state() {return state},
    at(location) {state.seats[0].location = location},
    player() {return projectPlayer(state,1)},
    reload() {state = JSON.parse(JSON.stringify(state))},
    send(action,ok = true,seat = 1,now = 0) {
      const command = {id:'balance-'+ ++serial,seat,week:state.week,quoteVersion:state.seats[seat-1].version,...action}
      const outcome = apply(state,command,now)
      assert.equal(outcome.receipt.ok,ok,outcome.receipt.message)
      if (ok) assert.deepEqual(apply(outcome.state,command,now),outcome)
      else assert.equal(outcome.state,state)
      state = outcome.state
      return outcome.receipt
    },
  }
}

test('versioned food prices survive reload, honor package quantities, and still cover an ordinary week', () => {
  for (const [version,price] of [[undefined,400],[2,2200]]) {
    const g = game(version)
    g.reload()
    assert.equal(g.state.economyVersion,version)
    g.at('dollar')
    const peaches = g.player().shop.find(item=>item.id === 'dollar-peaches')
    assert.equal(peaches.price,price)
    assert.equal(g.send({type:'buy',item:peaches.id}).amount,price)
    assert.equal(g.player().food.stock[0].remaining,1)
    g.send({type:'endWeek'})
    assert.equal(g.player().recap.meals,1)
    assert.equal(g.player().recap.mealsRequired,1)
    assert.equal(g.player().food.stock.length,0)
  }
  const buyer = game(2)
  buyer.at('south-market')
  const staples = buyer.player().shop.find(item=>item.id === 'market-staples')
  assert.deepEqual(staples.packs,[{size:1,price:2200},{size:2,price:4400},{size:4,price:8800}])
  assert.equal(buyer.send({type:'buy',item:staples.id,packSize:4}).amount,8800)
  assert.equal(buyer.player().food.coldUsed,4)
})

test('work pays the projected wage under the original and balanced economy', () => {
  for (const [version,wage] of [[undefined,1125],[2,1250]]) {
    const g = game(version)
    g.at('poutine')
    const before = g.player()
    assert.equal(before.career.hourly,wage)
    assert.equal(g.send({type:'work'}).amount,wage*8)
    assert.equal(g.player().cash-before.cash,wage*8)
    assert.equal(g.player().minutes,before.minutes-480)
  }
})

test('balanced opening and replacement rents keep the gated apartment above the slum through market swings', () => {
  const gated = beginWeek(createMatch({names:['Resident'],mode:'simultaneous',home:'gated',economyVersion:2}))
  assert.equal(projectPlayer(gated,1).housing.rent,168000)
  assert.equal(projectPlayer(gated,1).housing.dueWeek,4)
  const buyer = game(2)
  assert.equal(buyer.player().housing.rent,96000)
  buyer.at('gated')
  for (const percent of [-30,29]) {
    buyer.state.town.events.market = {percent}
    assert.equal(buyer.player().housing.leaseOffer.rent,168000)
  }
  gated.seats[0].location = 'slum'
  gated.town.events.market = {percent:29}
  assert.equal(projectPlayer(gated,1).housing.leaseOffer.rent,96000)
  const price = buyer.player().housing.leaseOffer.total
  assert.equal(buyer.send({type:'scheduleLease',home:'gated'}).amount,price)
  assert.equal(price,168000)
  buyer.reload()
  const seat = buyer.state.seats[0]
  activateLease(seat,4)
  assert.equal(seat.home,'gated')
  assert.equal(seat.housing.dueWeek,8)
  assert.equal(settleHousing(seat,8).rentDue,168000)
})

test('leases signed before the rent update retain their contracted rent', () => {
  const existing = game(2)
  existing.state.seats[0].home = 'gated'
  existing.state.seats[0].housing.rent = 130000
  existing.at('gated')
  existing.reload()
  assert.equal(existing.player().housing.rent,130000)
  assert.equal(existing.send({type:'prepayRent'}).amount,130000)
  const legacy = game()
  legacy.at('gated')
  assert.equal(legacy.player().housing.leaseOffer.rent,130000)
})

test('new loan limits compare the same recent income against each apartment’s rent and food costs', () => {
  const g = game(2)
  const seat = g.state.seats[0]
  seat.workHistory = [{job:'poutine:crew',week:1,paid:160000,minutes:7680}]
  const slum = g.player().bank.offer
  assert.deepEqual([slum.essentialWeeklyCents,slum.limit,slum.rate],[26200,25000,5])
  seat.home = 'gated'
  seat.housing.rent = 168000
  const gated = g.player().bank.offer
  assert.deepEqual([gated.essentialWeeklyCents,gated.limit,gated.rate],[44200,10000,8])
})

test('weekend spending can empty a wallet while automatic repairs still protect essentials', () => {
  const lowCash = weekendOutcome(975,()=>0.5,[],26200)
  assert.equal(lowCash.charge,975)
  assert.equal(lowCash.remainingBudget,0)
  const replacementReserve = weekendOutcome(185000,()=>0.99,[],184000)
  assert(replacementReserve.charge > 1000)
  assert.equal(replacementReserve.remainingBudget,0)
  assert.equal(weekendOutcome(0,()=>0.5,[],26200).charge,0)
  assert.equal(weekendOutcome(250000,()=>0.999,[],0).charge,4000)
})

test('balanced phones use matching manual and automatic plan charges and model-based screen repairs', () => {
  const g = game(2)
  g.at('best')
  g.send({type:'buyPhone',itemId:'fewster-smart'})
  g.state.seats[0].delivery.phone.active = false
  assert.equal(g.send({type:'phoneService',service:'renew'}).amount,1600)
  g.state.seats[0].delivery.phone.cracked = true
  assert.equal(g.send({type:'phoneService',service:'repair'}).amount,5250)
  const seat = g.state.seats[0]
  const before = seat.cash
  const [renewal] = prepareDeliveryArrivals(seat,seat.delivery.phone.dueWeek,{balanced:true})
  assert.equal(renewal.amount,1600)
  assert.equal(seat.cash,before-1600)
  assert.equal(phoneRoundEvent(seat,()=>0.15,{balanced:true}).message,
    'Your phone screen cracked. You spent $52.50 to repair it.')
})

test('a depleted bike is automatically repaired at the replacement-based price, capped at available cash', () => {
  const g = game(2)
  g.at('wally')
  g.send({type:'buy',item:'bike'})
  g.at('slum')
  const seat = g.state.seats[0]
  const minutes = seat.minutes
  for (const [week,cash] of [[2,3300],[3,50],[4,0]]) {
    seat.cash = cash
    seat.transport.riddenBike = 'bike'
    const [event] = prepareTransportWeek(seat,week,()=>0,{balanced:true})
    assert.equal(event.amount,cash)
    assert.equal(event.message,cash ? `Your bike set broke. You spent $${(cash/100).toFixed(2)} to repair it.`
      : 'Your bike set broke. It was repaired at no charge.')
    assert.equal(seat.cash,0)
    assert.equal(seat.transport.bike.remaining,1)
    assert.deepEqual(prepareTransportWeek(seat,week,()=>0,{balanced:true}),[])
  }
  g.send({type:'repairBike'},false)
  assert.equal(g.player().minutes,minutes)
})

test('phone orders quote and lock the same durable base prices shown at the shop', () => {
  const g = game(2)
  g.at('best')
  assert.equal(g.send({type:'buyPhone',itemId:'fewster-smart'}).amount,35000)
  g.at('wally')
  const player = g.player()
  const id = 'wally-mini-fridge'
  const shop = player.shop.find(item=>item.id === id)
  const remote = player.delivery.prime.offers.find(entry=>entry.item.id === id)
  assert.equal(shop.price,21000)
  assert.equal(remote.item.price,shop.price)
  assert.equal(remote.phone.base,shop.price)
  assert.equal(g.send({type:'orderPackage',itemId:id,channel:'phone'}).amount,remote.phone.total)
  g.reload()
  const [order] = g.player().delivery.prime.orders
  assert.equal(order.total,remote.phone.total)
  assert.equal(order.paidPrice,remote.phone.paidPrice)
})

test('weekly Bulkco peaches require the same tip as a one-time pack and honor prepayments', () => {
  const g = game(2)
  g.at('best')
  g.send({type:'buyPhone',itemId:'fewster-smart'})
  const itemId = 'bulk-peaches'
  const offer = () => g.player().delivery.food.offers.find(entry=>entry.item.id === itemId)
  for (const quote of [offer().once,offer().weekly]) {
    assert.equal(quote.minimumTip,15)
    assert.match(quote.blocked,/Raise the grocery tip/)
  }
  g.send({type:'scheduleFood',itemId},false)
  g.send({type:'deliveryTip',category:'groceries',percent:15})
  assert.equal(offer().once.total,17204)
  assert.equal(offer().weekly.total,17204)
  assert.equal(g.send({type:'scheduleFood',itemId}).amount,17204)
  const seat = g.state.seats[0]
  seat.delivery.schedule.payment = {total:14960,subtotal:14960,tip:0,tipPercent:0}
  seat.delivery.tips.groceries = 0
  const [prepaid] = prepareRecurringFood(seat,2,{balanced:true})
  assert.equal(prepaid.amount,0)
  assert.equal(seat.inventory.stock[0].remaining,4)
  seat.inventory.stock = []
  const before = seat.cash
  const [renewal] = prepareRecurringFood(seat,3,{balanced:true})
  assert.match(renewal.message,/Raise the grocery tip/)
  assert.equal(seat.cash,before)
  assert.equal(seat.inventory.stock.length,0)
})

test('balanced chauffeur costs $350 and is faster, while Presidents keep complimentary access', () => {
  for (const [version,fee,minutes] of [[2,35000,180],[undefined,150000,210]]) {
    const g = game(version)
    assert.equal(g.player().transport.chauffeur.price,fee)
    assert.equal(g.send({type:'hireChauffeur'}).amount,fee)
    assert.equal(g.send({type:'hireChauffeur'}).amount,0)
    const quote = quoteTravel(g.state,1,'best','chauffeur')
    assert.equal(quote.minutes,minutes)
    assert.equal(quote.fare,0)
    g.send({type:'travel',destination:'best',mode:'chauffeur',quoteVersion:quote.version})
    const trip = g.player().trip
    assert.equal(trip.factor,version === 2 ? 0.35 : undefined)
    g.send({type:'finishTravel',tripId:trip.id},true,1,trip.endsAt)
    assert.equal(g.player().minutes,3600-minutes)
  }
  const executive = game(2)
  executive.state.seats[0].job = 'techno:president'
  assert.equal(executive.player().transport.chauffeur.complimentary,true)
  assert.equal(executive.send({type:'hireChauffeur'}).amount,0)
  const quote = quoteTravel(executive.state,1,'best','chauffeur')
  executive.send({type:'travel',destination:'best',mode:'chauffeur',quoteVersion:quote.version})
  const trip = executive.player().trip
  executive.send({type:'redirectTravel',tripId:trip.id,destination:'bank'},true,1,trip.startedAt+1)
  assert.equal(executive.player().trip.factor,0.35)
})

test('two rideshare trips to separate destinations each charge fare and tip', () => {
  const g = game(2)
  const start = g.player().cash
  for (const destination of ['best','uni']) {
    const quote = quoteTravel(g.state,1,destination,'rideshare')
    assert.equal(quote.fare,2200)
    g.send({type:'travel',destination,mode:'rideshare',quoteVersion:quote.version})
    const trip = g.player().trip
    assert.equal(g.send({type:'finishTravel',tripId:trip.id},true,1,trip.endsAt).amount,2200)
  }
  assert.equal(g.player().cash,start-4400)
  assert.equal(g.player().ledger.rideshareFares,4400)
})

for (const mode of ['local','simultaneous','turn-based']) test(`missed pickup and tipped retry in ${mode} play`, () => {
  const initial = createMatch({names:['Rider','Neighbor'],mode,seed:5,economyVersion:2})
  let state = mode === 'local' ? apply(initial,{type:'ready',id:'ready',seat:1,week:1},0).state : beginWeek(initial)
  const before = projectPlayer(state,1)
  const order = (quote,id) => ({type:'travel',id,seat:1,week:1,destination:'dollar',mode:'rideshare',
    rideshareTip:quote.rideshareTip,quoteVersion:quote.version})
  const untipped = quoteTravel(state,1,'dollar','rideshare',0)
  assert.equal(untipped.fare,600)
  assert.equal(apply(state,{...order(untipped,'mismatched-tip'),rideshareTip:10},0).receipt.ok,false)
  const request = order(untipped,'untipped')
  const missed = apply(state,request,0)
  assert.equal(missed.receipt.rideshareMissed,true)
  assert.equal(missed.receipt.amount,0)
  assert.deepEqual(apply(missed.state,request,15),missed)
  state = missed.state
  const waited = projectPlayer(state,1)
  assert.equal(waited.cash,before.cash)
  assert.equal(waited.minutes,before.minutes-30)
  assert.equal(waited.location,before.location)
  assert.equal(waited.trip,undefined)
  const tipped = quoteTravel(state,1,'dollar','rideshare')
  assert.equal(tipped.fare,660)
  const ride = apply(state,order(tipped,'tipped'),20)
  assert.equal(ride.receipt.ok,true)
  assert.equal(ride.state.seats[0].randomDraw,state.seats[0].randomDraw)
  const trip = projectPlayer(ride.state,1).trip
  assert.equal(trip.rideshareTip,10)
  const redirected = apply(ride.state,{type:'redirectTravel',id:'redirect',seat:1,week:1,tripId:trip.id,
    destination:'bank',routeRevision:0},21)
  assert.equal(redirected.receipt.ok,true)
  const updated = projectPlayer(redirected.state,1).trip
  assert.equal(updated.rideshareTip,10)
  const arrived = apply(redirected.state,{type:'finishTravel',id:'arrive',seat:1,week:1,tripId:updated.id,
    routeRevision:updated.routeRevision},updated.endsAt)
  assert.equal(arrived.receipt.amount,updated.fare)
  assert.equal(projectPlayer(arrived.state,1).cash,before.cash-updated.fare)
})

test('every balanced garbage venue can come up empty on any visit', () => {
  const g = game(2)
  const owner = g.state.seats[0]
  for (const {id} of locations) {
    g.at(id)
    const {chance} = garbageProfile(id,true)
    assert(chance > 0 && chance < 1,id)
    assert.equal(resolveGarbage(owner,()=>0.999,true).found,false,id)
  }
  assert.equal(garbageProfile('dollar').chance,1)
  g.at('dollar')
  for (let visit = 0; visit < 4; visit++) {
    const before = g.player().minutes
    g.send({type:'garbage'})
    assert.equal(g.player().minutes,before-30)
  }
})

test('different vitamin purchases share the same weekly use limit', () => {
  const g = game(2)
  g.state.seats[0].health = 60
  g.at('dollar')
  assert.equal(g.send({type:'buy',item:'dollar-vitamins'}).amount,1000)
  g.at('corner')
  assert.equal(g.send({type:'buy',item:'corner-vitamins'}).amount,1200)
  g.reload()
  g.at('wally')
  const item = g.player().shop.find(item=>item.id === 'wally-vitamins')
  assert(item.blocked)
  g.send({type:'buy',item:item.id},false)
})

test('computer games share one home-use benefit across titles', () => {
  const g = game(2)
  g.at('dave')
  g.send({type:'buy',item:'dave-computer'})
  g.at('wally')
  g.send({type:'buy',item:'kart-game'})
  g.send({type:'buy',item:'farm-game'})
  g.send({type:'buy',item:'kart-game'},false)
  g.at('slum')
  const before = g.player().happiness
  g.send({type:'useGear',item:'kart-game'})
  assert.equal(g.player().happiness,before+4)
  g.send({type:'useGear',item:'farm-game'},false)
})

test('the balanced buffet quotes the higher comp threshold and stays free until the player leaves', () => {
  const g = game(2)
  g.at('casino')
  assert.equal(g.player().services.casino.buffet.price,3800)
  assert.equal(g.player().services.casino.compTarget,65000)
  assert.equal(g.player().services.casino.minimumWager,100)
  g.send({type:'casinoWager',game:'slots',amount:1},false)
  g.state.seats[0].ledger.casino = {plays:1,staked:65000,net:-65000}
  assert.equal(g.send({type:'casinoBuffet'}).amount,0)
  assert.equal(g.player().services.casino.buffet.price,0)
  assert.equal(g.send({type:'casinoBuffet'}).amount,0)
  g.send({type:'closeVenue'})
  assert.equal(g.player().services.casino.buffet.price,3800)
  assert.equal(g.send({type:'casinoBuffet'}).amount,3800)
})

test('paying once covers repeat buffet servings until departure, including after a save reload', () => {
  for (const [economyVersion,price] of [[undefined,2000],[2,3800]]) {
    const g = game(economyVersion)
    g.at('casino')
    const {cash,minutes} = g.player()
    assert.equal(g.send({type:'casinoBuffet'}).amount,price)
    g.reload()
    assert.equal(g.send({type:'casinoBuffet'}).amount,0)
    assert.equal(g.player().cash,cash-price)
    assert.equal(g.player().minutes,minutes-120)
    assert.equal(g.player().ledger.meals.length,2)
    g.send({type:'closeVenue'})
    assert.equal(g.player().services.casino.buffet.price,price)
    assert.equal(g.send({type:'casinoBuffet'}).amount,price)
    for (const destination of ['employment','casino']) {
      const {version} = quoteTravel(g.state,1,destination,'walk')
      g.send({type:'travel',destination,mode:'walk',quoteVersion:version})
      const trip = g.player().trip
      g.send({type:'finishTravel',tripId:trip.id},true,1,trip.endsAt)
    }
    assert.equal(g.player().services.casino.buffet.price,price)
  }
})

test('a market swing cannot pay more than the actual purchase basis when an appliance is sold', () => {
  const g = game(2)
  g.state.town.events.market = {percent:-90}
  g.at('dave')
  const purchase = g.send({type:'buy',item:'dave-mini-fridge'}).amount
  g.state.town.events.market = {percent:29}
  g.at('pawn')
  const owned = g.player().pawn.owned.find(copy=>copy.item.id === 'dave-mini-fridge')
  assert(owned.sale <= purchase)
  assert.equal(g.send({type:'sellAppliance',copy:owned.id}).amount,owned.sale)
})
