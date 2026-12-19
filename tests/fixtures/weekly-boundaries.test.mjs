import assert from 'node:assert/strict'
import test from 'node:test'
import {apply, createMatch, projectPlayer, projectPublic} from '../../packages/game-core/index.ts'
import {weekendOutcome,weekendRandom} from '../../packages/game-core/weekend.ts'

function weekGame(options = {}) {
  let state = createMatch({names:['Owner','Neighbor'],mode:'local',seed:42,startingCash:500000,...options})
  let nextId = 1
  function send(action,seat = 1) {
    const command = {id:`weekly-${nextId++}`,seat,week:state.week,quoteVersion:state.seats[seat-1].version,...action}
    const result = apply(state,command,0)
    assert(result.receipt.ok,result.receipt.message)
    state = result.state
    assert.deepEqual(apply(state,command,0),result)
    return result.receipt
  }
  return {
    send,
    get state() { return state },
    get owner() { return state.seats[0] },
    player:(seat = 1) => projectPlayer(state,seat),
    at(location) { state.seats[0].location = location },
    buy(location,item,options) {
      this.at(location)
      return send({type:'buy',item,...options})
    },
    ready(deserialize = false) {
      if (deserialize) state = JSON.parse(JSON.stringify(state))
      return send({type:'ready'})
    },
    prepareNext(inspectPeer) {
      send({type:'endWeek'})
      assert.equal(this.player(1),null)
      assert.equal(this.player(2),null)
      send({type:'ready'},2)
      inspectPeer?.(this.player(2))
      send({type:'endWeek'},2)
      assert.equal(state.phase,'handoff')
      assert.equal(this.player(1),null)
      assert.equal(this.player(2),null)
    },
    nextWeek() {
      this.prepareNext()
      this.ready()
    },
  }
}

test('a short rent payment, lender installment, eviction and replacement lease each retain their private week and amounts', () => {
  const game = weekGame()
  game.ready()
  while (game.state.week < 4) game.nextWeek()
  assert.equal(game.player().housing.dueWeek,4)
  assert.deepEqual(game.player().housing.notices,[])

  game.at('bank')
  const loan = game.send({type:'requestLoan',amount:25000})
  assert.match(loan.message,/fixed 5%.*Week 8/)
  game.owner.cash = 100000
  const overdue = {title:'Rent overdue',detail:'Paid $1000.00 of $1120.00. Clear $120.00 on this lease by the end of Week 10.'}
  game.prepareNext(peer => assert.deepEqual(peer.housing.notices,[]))
  assert.deepEqual(game.owner.housing.notices,[overdue])
  assert.equal(game.owner.recap.housing.rentPaid,100000)
  assert.equal(game.owner.recap.housing.rentDue,112000)
  assert.equal(game.owner.recap.bank.loanPaid,0)
  game.ready(true)
  assert.deepEqual(game.player().housing.notices,[overdue])
  assert.deepEqual([game.player().housing.arrears,game.player().housing.deadline],[12000,10])
  assert.deepEqual(game.player().bank.notices,[])
  assert.doesNotMatch(JSON.stringify(projectPublic(game.state)),/Rent overdue|\$120\.00|loanPaid/)

  while (game.state.week < 8) game.nextWeek()
  assert.deepEqual(game.player().housing.notices,[])
  assert.equal(game.player().housing.dueWeek,8)
  assert.deepEqual(game.player().bank.notices,['Loan payment of $75.00 due at the end of Week 8.'])
  game.owner.cash = 113000
  game.prepareNext(peer => assert(!peer.bank.notices.some(line=>line.includes('loan'))))
  assert.equal(game.owner.recap.housing.rentPaid,112000)
  assert.equal(game.owner.recap.housing.arrears,12000)
  assert.deepEqual(game.owner.recap.bank,{loanPaid:1000,remainingDue:6500,
    message:'Automatic loan payment of $10.00. $65.00 is overdue on your loan.'})
  game.ready()
  assert.deepEqual(game.player().bank.notices,['Loan payment of $65.00 is overdue.'])
  assert.deepEqual(game.player().housing.notices,[])

  game.nextWeek()
  assert.equal(game.state.week,10)
  assert.equal(game.player().home,'slum')
  game.prepareNext(peer => assert(!peer.housing.notices.some(notice=>notice.title.includes('Evicted'))))
  assert.equal(game.owner.recap.housing.evicted,true)
  game.ready(true)
  const parked = game.player()
  assert.equal(parked.home,'west-park')
  assert.deepEqual([parked.housing.arrears,parked.housing.currentDebt,parked.housing.deadline],[12000,0,null])
  assert.deepEqual(parked.housing.notices,[{title:'Evicted to West End Park',
    detail:'Your apartment rent remained overdue for six weeks. Your outstanding rent is still owed.'}])
  assert.equal(parked.bank.loan.dueAmount,6500)

  game.owner.cash = 200000
  game.at('gated')
  const lease = game.send({type:'scheduleLease',home:'gated'})
  assert.equal(lease.amount,156000)
  assert.match(lease.message,/Move to Gated Community Apartments in Week 12/)
  game.prepareNext(peer => assert(!peer.housing.notices.some(notice=>notice.title.includes('Moved to'))))
  assert.equal(game.owner.recap.housing.leasePaid,156000)
  assert.deepEqual([game.owner.home,game.owner.housing.arrears,game.owner.housing.dueWeek],['gated',12000,16])
  game.ready(true)
  assert.deepEqual(game.player().housing.notices,[{title:'Moved to Gated Community Apartments',
    detail:'Your belongings moved with you. Next rent is due in Week 16.'}])
  assert.equal(game.player().bank.loan.dueAmount,14013)
  assert.equal(game.player().housing.arrears,12000)
  assert.doesNotMatch(JSON.stringify(projectPublic(game.state)),/Rent overdue|Evicted|Moved to|arrears|loanPaid/)
})

test('one serialized turn start orders the packaged fridge, prize, weekend cost, repair, spoilage and prepaid groceries', () => {
  const game = weekGame({home:'gated',advancedFood:true,seed:29,startingCash:70000})
  game.ready()
  game.send({type:'setAutoEat',enabled:false})
  game.at('best')
  assert.equal(game.send({type:'buyPhone',itemId:'fewster-smart'}).amount,32000)
  assert.equal(game.buy('dave','dave-microwave').amount,4500)
  assert.equal(game.buy('wally','wally-box-dinner',{quantity:2}).amount,3200)
  assert.equal(game.buy('wally','wally-salad').amount,1400)
  assert.equal(game.send({type:'orderPackage',itemId:'wally-mini-fridge',channel:'phone'}).amount,12900)
  const order = game.send({type:'scheduleFood',itemId:'wally-noodles'})
  assert.equal(order.amount,680)
  assert.equal(game.buy('dollar','dollar-beans').amount,400)
  assert.equal(game.buy('corner','scratch-ticket').amount,10000)
  const rows = food => food.stock.map(({item,remaining})=>[item.id,remaining])
  const checkout = game.player()
  assert.equal(checkout.cash,4920)
  assert.deepEqual(rows(checkout.food),[['wally-box-dinner',4],['wally-salad',2],['dollar-beans',1]])
  assert.equal(checkout.food.coldCapacity,2)
  assert.equal(checkout.delivery.prime.orders[0].paidPrice,11400)
  assert.equal(checkout.delivery.food.schedule.payment.total,680)

  game.prepareNext(peer => {
    assert.equal(peer.food.repairNotice,undefined)
    assert.deepEqual(peer.delivery.notices,[])
    assert.equal(peer.lotteryResult,undefined)
  })
  const microwaveId = checkout.food.appliances.find(copy=>copy.item.id==='dave-microwave').id
  assert.deepEqual(game.owner.inventory.breakdown,{copy:microwaveId,week:2,repairCost:1125})
  const preparedCash = game.owner.cash
  const noPrizeBudget = weekendOutcome(preparedCash,weekendRandom(29,2,1))
  assert.deepEqual([noPrizeBudget.charge,noPrizeBudget.remainingBudget],[259,725])
  game.ready(true)
  const {weekend,ledger,food,delivery,cash,minutes} = game.player()
  assert.equal(ledger.prizes,10000)
  assert.equal(weekend.charge,787)
  assert.equal(weekend.remainingBudget,2197)
  assert.equal(ledger.shoppingPurchases,1125)
  assert.equal(ledger.purchases,1125)
  assert.equal(cash,preparedCash+10000-787-1125)
  assert.equal(cash,13008)
  assert.equal(minutes,3180)
  assert.equal(food.repairNotice,'Mostly Quiet Microwave broke down. Paid $11.25 automatically to repair it.')
  assert.equal(food.appliances.find(copy=>copy.item.id==='dave-microwave').condition,'working')
  assert.equal(food.appliances.find(copy=>copy.item.id==='wally-mini-fridge').paidPrice,11400)
  assert.deepEqual(food.spoilage,{coldUsed:4,coldCapacity:4})
  assert.deepEqual(food.spoiled,[{name:'Fridge Door Fusilli',quantity:2}])
  assert.deepEqual(rows(food),[['wally-box-dinner',4],['dollar-beans',1],['wally-noodles',1]])
  assert.deepEqual([food.coldUsed,food.coldCapacity,food.pantryUsed],[5,4,1])
  assert.deepEqual(delivery.notices.map(event=>event.kind),['package','food'])
  assert.equal(delivery.notices[1].amount,0)
  assert.match(delivery.notices[1].message,/Food above capacity spoils next week/)
  assert.deepEqual(delivery.prime.orders,[])
  assert.equal(delivery.food.schedule.dueWeek,3)
  assert.equal(delivery.food.schedule.payment,undefined)
  assert.doesNotMatch(JSON.stringify(projectPublic(game.state)),/lotteryResult|repairNotice|Fridge Door Fusilli|foodSpoiled/)
})

test('a cash-poor player can start the new week with an empty wallet after weekend spending', () => {
  const game = weekGame({startingCash:975,economyVersion:2})
  game.ready()
  game.nextWeek()
  assert.equal(game.player().ledger.weekendSpending,975)
  assert.equal(game.player().cash,0)
})

test('aid buys live priced work clothes after weekend spending and can recur after two fresh turns', () => {
  const game = weekGame({startingCash:2100,economyVersion:2})
  game.owner.retail.clothes = {}
  game.ready()
  assert.equal(game.player().ledger.recoveryAid,undefined)
  game.prepareNext(peer => assert.equal(peer.ledger.recoveryAid,undefined))
  game.state.town.events.market = {kind:'inflation',severity:'Severe',percent:24,headline:'Prices climb',
    startWeek:2,endWeek:2,layoffChance:0}
  game.ready(true)

  const assisted = game.player()
  const familyNotice = assisted.retail.notices.find(notice=>/family|relative/i.test(notice))
  assert(familyNotice)
  assert(assisted.weekend.charge > 0 && assisted.weekend.charge <= 2100)
  game.at('threads')
  const starter = game.player().shop.find(item=>item.id === 'threads-casual')
  assert.equal(starter.price,3100)
  assert.equal(assisted.cash,starter.price)
  assert.equal(assisted.ledger.recoveryAid,starter.price-(2100-assisted.weekend.charge))
  assert(!JSON.stringify(projectPublic(game.state)).includes(familyNotice))
  assert.equal(game.buy('threads',starter.id).amount,starter.price)
  game.at('poutine')
  assert(game.send({type:'work'}).amount > 0)

  game.owner.retail.clothes = {}
  game.owner.cash = 0
  game.prepareNext(peer => {
    assert(!peer.retail.notices.includes(familyNotice))
    assert.equal(peer.ledger.recoveryAid,undefined)
  })
  game.ready(true)
  assert.equal(game.player().ledger.recoveryAid,undefined)
  game.nextWeek()
  assert(game.player().ledger.recoveryAid > 0)
  assert(game.player().retail.notices.some(notice=>/ticket/i.test(notice)))
  assert(!game.player().retail.notices.includes(familyNotice))
})

test('accessible savings prevent a cash-poor player without work clothes from receiving recovery aid', () => {
  const game = weekGame({startingCash:5000,economyVersion:2})
  game.owner.retail.clothes = {}
  game.ready()
  game.at('bank')
  game.send({type:'depositSavings',amount:5000})
  game.nextWeek()
  assert.equal(game.player().cash,0)
  assert(game.player().bank.savings > 5000)
  assert.equal(game.player().ledger.recoveryAid,undefined)
  game.nextWeek()
  assert.equal(game.player().ledger.recoveryAid,undefined)
})

for (const hardship of ['missed meals','overdue rent']) {
  test(`two weeks of ${hardship} trigger aid for a dressed player`, () => {
    const rent = hardship === 'overdue rent'
    const game = weekGame({startingCash:rent ? 5000 : 0,economyVersion:2})
    if (rent) game.owner.housing.dueWeek = 1
    game.ready()
    assert.equal(game.player().ledger.recoveryAid,undefined)
    if (rent) game.buy('dollar','dollar-beans',{quantity:2})
    for (let week = 1; week <= 2; week++) {
      game.prepareNext()
      assert.equal(game.owner.recap.meals,rent ? 1 : 0)
      assert.equal(game.owner.recap.housing.arrears > 0,rent)
      game.ready(true)
      if (week === 1) assert.equal(game.player().ledger.recoveryAid,undefined)
    }
    assert(game.player().retail.clothes.some(outfit=>outfit.active))
    assert(game.player().ledger.recoveryAid > 0)
    assert.equal(game.player().cash,game.player().ledger.recoveryAid)
    assert(game.buy('dollar','dollar-beans').amount > 0)
  })
}
