import assert from 'node:assert/strict'
import test from 'node:test'
import {prepareBankIncident} from '../../packages/game-core/banking.ts'
import {apply, beginWeek, createMatch, projectPlayer, projectPublic, quoteTravel} from '../../packages/game-core/index.ts'

function weekOne(options = {}) {
  return beginWeek(createMatch({names:['Owner','Neighbor'],mode:'simultaneous',...options}))
}

function exercise(initial) {
  let state = initial
  let nextId = 1
  return {
    get state() { return state },
    at(location) { state.seats[0].location = location },
    player(id = 1) { return projectPlayer(state,id) },
    send(action, {seat = 1, now = 0} = {}) {
      const command = {id:`action-${nextId++}`,seat,week:state.week,quoteVersion:projectPlayer(state,seat)?.version,...action}
      const result = apply(state,command,now)
      assert(result.receipt.ok,result.receipt.message)
      state = result.state
      assert.deepEqual(apply(state,command,now),result)
      return result.receipt
    },
    startNextWeek() { state = beginWeek(state) },
  }
}

test('weekly recap splits real retail, food delivery and pawn flows while keeping aggregate purchases', () => {
  const game = exercise(weekOne({startingCash:500000}))
  game.state.town.events.market = {percent:7}
  game.at('poutine')
  const meal = game.send({type:'buy',item:'garden-poutine'}).amount
  game.at('dollar')
  const cans = game.send({type:'buy',item:'dollar-beans',quantity:3}).amount
  game.at('wally')
  const fridge = game.send({type:'buy',item:'wally-mini-fridge'}).amount
  game.at('best')
  const phone = game.send({type:'buyPhone',itemId:'fewster-smart'}).amount
  const delivery = game.send({type:'orderFood',itemId:'garden-poutine'}).amount
  const television = game.send({type:'buy',item:'best-tv'}).amount

  game.at('pawn')
  const owned = game.player().pawn.owned
  const advance = game.send({type:'pawnAppliance',copy:owned.find(row => row.item.id === 'wally-mini-fridge').id}).amount
  const sale = game.send({type:'sellAppliance',copy:owned.find(row => row.item.id === 'best-tv').id}).amount
  const redemption = game.send({type:'redeemPawn',ticket:game.player().pawn.tickets[0].id}).amount

  game.send({type:'endWeek'})
  const {recap} = game.player()
  assert.equal(recap.foodPurchases,meal+cans+delivery)
  assert.equal(recap.shoppingPurchases,fridge+phone+television)
  assert.equal(recap.pawnAdvances,advance)
  assert.equal(recap.pawnSales,sale)
  assert.equal(recap.pawnRedemptions,redemption)
  assert.equal(recap.purchases,recap.foodPurchases+recap.shoppingPurchases+redemption)
  assert.equal(recap.cash,500000-recap.purchases+advance+sale)
  assert.equal(game.player(2).recap,undefined)
  assert.doesNotMatch(JSON.stringify(projectPublic(game.state)),/foodPurchases|shoppingPurchases|pawnAdvances|pawnSales|pawnRedemptions/)
})

test('phone service and chauffeur fees use their own rows without adding any extra debit', () => {
  const game = exercise(weekOne({startingCash:600000}))
  const travel = quoteTravel(game.state,1,'poutine','rideshare')
  game.send({type:'travel',destination:'poutine',mode:'rideshare',quoteVersion:travel.version})
  const trip = game.player().trip
  assert.equal(game.send({type:'finishTravel',tripId:trip.id},{now:trip.endsAt}).amount,1300)
  game.at('best')
  const phone = game.send({type:'buyPhone',itemId:'fewster-smart'}).amount
  game.state.seats[0].delivery.phone.cracked = true
  game.state.seats[0].delivery.phone.dueWeek = 2
  const repair = game.send({type:'phoneService',service:'repair'}).amount
  assert.equal(repair,2500)
  const chauffeur = game.send({type:'setTravelMode',mode:'chauffeur',remember:true}).amount
  assert.equal(chauffeur,150000)
  game.send({type:'endWeek'})
  const {recap} = game.player()
  assert.equal(recap.shoppingPurchases,phone)
  assert.equal(recap.phoneSpending,repair)
  assert.equal(recap.purchases,phone+repair)
  assert.equal(recap.chauffeurFees,chauffeur)
  assert.equal(recap.rideshareFares,1300)
  assert.equal(recap.fares,chauffeur+1300)
  game.send({type:'endWeek'},{seat:2})
  game.startNextWeek()
  const weekTwo = game.player()
  assert.equal(weekTwo.ledger.phoneSpending,1200)
  assert.equal(weekTwo.ledger.purchases,1200)
  assert.equal(weekTwo.ledger.chauffeurFees,150000)
  assert.equal(weekTwo.ledger.fares,150000)
  assert.equal(weekTwo.ledger.rideshareFares,undefined)

  const president = exercise(weekOne())
  president.state.seats[0].job = 'bank:president'
  assert.equal(president.send({type:'hireChauffeur',remember:true}).amount,0)
  assert.equal(president.player().ledger.chauffeurFees,undefined)
  assert.equal(president.player().ledger.fares,0)
})

test('savings and brokerage incident losses transfer to the affected owner’s private recap', () => {
  for (const kind of ['savings','brokerage']) {
    const state = createMatch({names:['Owner','Neighbor'],mode:'simultaneous'})
    state.week = 2
    const [owner,neighbor] = state.seats
    if (kind === 'savings') owner.bank.savings = 40000
    else owner.bank.holdings.LEAK = {shares:2,basis:11000}
    const incident = prepareBankIncident([{id:1,bank:owner.bank},{id:2,bank:neighbor.bank}],state.seed,state.week,() => 0)
    assert(incident.headline)
    const loss = owner.bank.pendingIncident
    if (kind === 'savings') {
      assert.equal(owner.bank.savings,32000)
      assert.equal(loss.savingsLost,8000)
    } else {
      assert.equal(owner.bank.holdings.LEAK.shares,1)
      assert.equal(loss.shareLost,'LEAK')
    }

    const game = exercise(beginWeek(JSON.parse(JSON.stringify(state))))
    assert.deepEqual(game.player().ledger.bankIncident,loss)
    assert.equal(game.state.seats[0].bank.pendingIncident,undefined)
    assert.equal(game.player(2).ledger.bankIncident,undefined)
    game.send({type:'endWeek'})
    assert.deepEqual(game.player().recap.bankIncident,loss)
    assert.equal(game.player().recap.purchases,0)
    assert.doesNotMatch(JSON.stringify(projectPublic(game.state)),/bankIncident|savingsLost|shareLost/)
    assert.deepEqual(projectPlayer(JSON.parse(JSON.stringify(game.state)),1).recap.bankIncident,loss)
  }
})

test('laundry cash and recovery aid enter the credited week without changing wages or duplicating cash', () => {
  const laundry = exercise(weekOne({names:['Owner'],seed:32}))
  laundry.send({type:'endWeek'})
  assert.equal(laundry.state.town.news.title,'Cash Turns Up on Laundry Day')
  const dueCash = laundry.state.seats[0].cash
  assert.equal(dueCash,200800)
  assert.equal(laundry.state.seats[0].recap.laundryCash,undefined)
  laundry.startNextWeek()
  assert.equal(laundry.player().ledger.laundryCash,800)
  assert.equal(laundry.player().cash,dueCash-laundry.player().ledger.weekendSpending)
  laundry.send({type:'endWeek'})
  assert.equal(laundry.state.seats[0].recap.laundryCash,800)
  assert.equal(laundry.state.seats[0].recap.wages,0)

  const recovery = createMatch({names:['Owner'],mode:'simultaneous',startingCash:1000,openingProfile:'classic'})
  recovery.seats[0].retail.clothes = {}
  const family = exercise(beginWeek(recovery))
  family.send({type:'endWeek'})
  assert.equal(family.state.seats[0].recap.recoveryAid,undefined)
  family.startNextWeek()
  const award = family.player().ledger.recoveryAid
  assert(award > 0)
  assert.equal(family.player().cash,1000-family.player().ledger.weekendSpending+award)
  assert.equal(family.player().ledger.wages,0)
  assert.doesNotMatch(JSON.stringify(projectPublic(family.state)),/recoveryAid/)
  family.send({type:'acknowledgeWeek'})
  family.send({type:'endWeek'})
  assert.equal(family.state.seats[0].recap.recoveryAid,award)
  assert.equal(family.state.seats[0].recap.wages,0)
  family.startNextWeek()
  assert.equal(family.player().ledger.recoveryAid,undefined)
  assert.equal(family.player().recap.recoveryAid,award)
})
