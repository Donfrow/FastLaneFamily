import assert from 'node:assert/strict'
import test from 'node:test'
import {apply, beginWeek, createMatch, projectPlayer, projectPublic} from '../../packages/game-core/index.ts'
import {selectBreakdown,settleApplianceRepair} from '../../packages/game-core/inventory.ts'

function finances({seed = 42,...options} = {}) {
  let state = beginWeek(createMatch({names:['Owner','Neighbor'],mode:'simultaneous',startingCash:500000,seed,...options}))
  let nextId = 1
  function command(action,seat = 1) {
    return {seat,id:`finance-${nextId++}`,week:state.week,quoteVersion:state.seats[seat-1].version,...action}
  }
  function submit(signed,{ok = true} = {}) {
    const result = apply(state,signed,0)
    assert.equal(result.receipt.ok,ok,result.receipt.message)
    if (!ok) assert.equal(result.state,state)
    state = result.state
    if (ok) assert.deepEqual(apply(state,signed,0),result)
    return result.receipt
  }
  return {
    command,submit,
    get state() { return state },
    get seat() { return state.seats[0] },
    at(location,seat = 1) { state.seats[seat-1].location = location },
    player(seat = 1) { return projectPlayer(state,seat) },
    send(action,options) { return submit(command(action),options) },
    nextWeek(beforeStart) {
      assert.equal(state.phase,'active')
      for (const {id} of state.seats.filter(seat => seat.phase === 'playing')) submit(command({type:'endWeek'},id))
      beforeStart?.(state)
      state = beginWeek(state)
      assert.equal(state.phase,'active')
    },
  }
}

test('loan underwriting weights four weeks of recorded amounts, then fixes its rate and pays rent before installment', () => {
  const game = finances({seed:1})
  game.at('poutine')
  for (let i = 0; i < 3; i++) assert.equal(game.send({type:'work'}).amount,9000)
  game.seat.minutes = 180
  assert.equal(game.send({type:'work'}).amount,3375)
  game.at('bare')
  game.seat.job = 'bare:dancer'
  game.seat.retail.clothes['threads-business'] = [7]
  game.seat.minutes = 480
  game.seat.health = 65
  assert.equal(game.send({type:'workClub'}).amount,12400)
  assert.equal(game.player().ledger.tips,1200)
  assert.equal(game.seat.job,'unemployed')

  const actualShifts = game.seat.workHistory.map((shift,index) => ({...shift,week:index < 3 ? 3 : index === 3 ? 4 : 5}))
  const knownLegacyShift = {job:'poutine:crew',minutes:960,week:6}
  game.seat.workHistory = [
    {job:'poutine:crew',minutes:480,paid:600000,week:2},...actualShifts,knownLegacyShift,
    {job:'poutine:crew',minutes:480,paid:600000,week:7},
  ]
  game.state.week = 6
  game.state.town.events.market = {kind:'inflation',severity:'Moderate',percent:16,headline:'Fixture inflation',
    startWeek:6,endWeek:6,layoffChance:0}
  game.at('bank')
  const recorded = game.player().bank.offer
  assert.deepEqual(recorded,{limit:25000,rate:7,hourlyCents:0,weeklyIncomeCents:15194})
  const noRecordedTip = structuredClone(game.state)
  delete noRecordedTip.seats[0].workHistory.find(shift => shift.job === 'bare:dancer').paid
  assert.deepEqual(projectPlayer(noRecordedTip,1).bank.offer,{limit:10000,rate:10,hourlyCents:0,weeklyIncomeCents:14894})
  assert.match(game.send({type:'requestLoan',amount:50000},{ok:false}).message,/current loan limit/)
  const beforeLoan = game.player().cash
  assert.equal(game.send({type:'requestLoan',amount:25000}).amount,25000)
  assert.equal(game.player().cash,beforeLoan+25000)
  assert.deepEqual(game.player().bank.loan,{principal:25000,balance:25000,rate:7,nextDueWeek:10,
    dueAmount:0,billWeek:0,lastSettledWeek:0})
  game.seat.workHistory.pop()

  while (game.state.week < 10) game.nextWeek()
  game.state.town.events.market = {kind:'deflation',severity:'Severe',percent:-12,headline:'Fixture deflation',
    startWeek:10,endWeek:10,layoffChance:0}
  assert.equal(game.player().bank.offer.rate,5)
  assert.deepEqual(game.player().bank.loan,{principal:25000,balance:26750,rate:7,nextDueWeek:14,
    dueAmount:8000,billWeek:10,lastSettledWeek:0})
  assert.equal(game.player().ledger.loanInterest,1750)
  game.seat.cash = 113000
  game.seat.housing.dueWeek = 10
  game.send({type:'endWeek'})
  assert.equal(game.player().recap.housing.rentPaid,112000)
  assert.equal(game.player().recap.bank.loanPaid,1000)
  assert.equal(game.player().bank.loan.balance,25750)
  assert.equal(game.player().bank.loan.dueAmount,7000)
  assert.equal(game.player().bank.loan.lastSettledWeek,10)
  assert.equal(game.player().cash,0)
})

test('a removed historical job contributes zero when unpaid data is missing and retains recorded gross otherwise', () => {
  const game = finances()
  game.seat.job = 'unemployed'
  game.seat.workHistory = [{job:'removed-v1-role',minutes:480,week:1}]
  assert.deepEqual(game.player().bank.offer,{limit:10000,rate:8,hourlyCents:0,weeklyIncomeCents:0})
  game.seat.workHistory.push({job:'another-removed-role',minutes:480,week:1,paid:60000})
  assert.deepEqual(game.player().bank.offer,{limit:25000,rate:5,hourlyCents:0,weeklyIncomeCents:15000})
})

test('an interest-bearing branch loan can be paid off while a separate online installment carries its unpaid part', () => {
  const game = finances({seed:42})
  for (const seat of [1,2]) {
    game.at('bank',seat)
    assert.equal(game.submit(game.command({type:'requestLoan',amount:25000},seat)).amount,25000)
    assert.equal(game.player(seat).bank.loan.rate,5)
  }
  game.submit(game.command({type:'depositSavings',amount:10000},2))
  game.at('best',2)
  game.submit(game.command({type:'buy',item:'best-desktop'},2))
  while (game.state.week < 5) game.nextWeek()
  const bill = {principal:25000,balance:26250,rate:5,nextDueWeek:9,dueAmount:7500,billWeek:5,lastSettledWeek:0}
  for (const seat of [1,2]) {
    assert.deepEqual(game.player(seat).bank.loan,bill)
    assert.equal(game.player(seat).ledger.loanInterest,1250)
    assert(game.player(seat).bank.notices.includes('Loan payment of $75.00 due at the end of Week 5.'))
  }

  game.at('bank')
  const beforePayoff = game.player().cash
  assert.equal(game.send({type:'payLoan',full:true}).amount,26250)
  assert.equal(game.player().cash,beforePayoff-26250)
  assert.equal(game.player().bank.loan,null)
  game.at('library')
  assert(game.player().bank.accessible)
  assert.equal(game.player().bank.loan,null)
  assert.match(game.send({type:'payLoan',full:true},{ok:false}).message,/no loan/)

  // Start the comparison borrower at zero cash, then withdraw part of the previously committed savings.
  game.state.seats[1].cash = 0
  assert.equal(game.player(2).bank.accessible,true)
  assert.equal(game.submit(game.command({type:'withdrawSavings',amount:2500},2)).amount,2500)
  const payment = game.command({type:'payLoan',full:false},2)
  assert.equal(game.submit(payment).amount,2500)
  assert.equal(game.player(2).cash,0)
  const afterPartial = {...bill,balance:23750,dueAmount:5000}
  assert.deepEqual(game.player(2).bank.loan,afterPartial)
  const saved = JSON.parse(JSON.stringify(game.state))
  assert.deepEqual(apply(saved,payment,0).receipt,apply(game.state,payment,0).receipt)
  game.at('bank',2)
  assert.deepEqual(game.player(2).bank.loan,afterPartial)
  game.nextWeek()
  assert.equal(game.player().recap.bank.loanPaid,0)
  assert.equal(game.player(2).recap.bank.loanPaid,0)
  assert(game.player(2).bank.notices.includes('Loan payment of $50.00 is overdue.'))
  while (game.state.week < 9) game.nextWeek()
  const nextBill = game.player(2).bank.loan
  assert.deepEqual(nextBill,{...afterPartial,balance:24938,dueAmount:12438,billWeek:9,nextDueWeek:13,lastSettledWeek:5})
  assert.equal(game.player(2).ledger.loanInterest,1188)
  assert.equal(game.player().ledger.loanInterest,0)
  game.state.seats[1].cash = 13000
  game.nextWeek()
  assert.equal(game.player(2).recap.bank.loanPaid,12438)
  assert.equal(game.player(2).bank.loan.balance,12500)
  assert.equal(game.player(2).bank.loan.dueAmount,0)
  assert.equal(game.player().bank.loan,null)
  game.nextWeek()
  assert.equal(game.player(2).recap.bank.loanPaid,0)
  assert.equal(game.player(2).bank.loan.balance,12500)
})

test('two loans signed in the same neutral week retain different rates after a seeded market crash', () => {
  const game = finances({seed:49})
  const other = 2
  game.at('employment',other)
  const role = game.player(other).career.offers.find(job=>job.id === 'bank:queue')
  assert(role.available)
  assert.equal(game.submit(game.command({type:'applyJob',job:role.id,vacancyVersion:role.version},other)).hired,true)
  const rates = [5,8]
  for (const seat of [1,2]) {
    game.at('bank',seat)
    assert.equal(game.player(seat).bank.offer.rate,rates[seat-1])
    assert.equal(game.submit(game.command({type:'requestLoan',amount:10000},seat)).amount,10000)
    const signed = game.player(seat).bank.loan
    assert.deepEqual([signed.principal,signed.rate,signed.nextDueWeek],[10000,rates[seat-1],5])
  }
  const original = [1,2].map(seat=>game.player(seat).bank.loan)
  while (game.state.week < 3) game.nextWeek()
  const market = game.state.town.events.market
  assert.equal(market.kind,'market crash')
  assert.equal(market.severity,'Severe')
  assert.equal(market.startWeek,3)
  const neutral = structuredClone(game.state)
  neutral.town.events.market = null
  for (const seat of [1,2]) {
    const active = game.player(seat)
    const equivalentNeutral = projectPlayer(neutral,seat)
    assert.equal(active.bank.offer.rate-equivalentNeutral.bank.offer.rate,4)
    assert.deepEqual(active.bank.loan,original[seat-1])
  }
  assert.doesNotMatch(JSON.stringify(projectPublic(game.state)),/nextDueWeek|weeklyIncomeCents|loan/)
  assert.deepEqual([1,2].map(seat=>projectPlayer(JSON.parse(JSON.stringify(game.state)),seat).bank.loan),original)
  while (game.state.week < 5) game.nextWeek()
  assert.deepEqual([1,2].map(seat=>game.player(seat).ledger.loanInterest),[500,800])
  assert.deepEqual([1,2].map(seat=>game.player(seat).bank.loan.dueAmount),[3000,3300])
})

test('share lot basis rounds the disposed portion at a half cent and excludes obsolete and replayed quote actions', () => {
  const game = finances({seed:7})
  const stock = () => game.player().bank.stocks.find(row => row.ticker === 'LEAK')
  game.at('bank')
  assert.equal(stock().quote,5500)
  assert.equal(game.send({type:'buyShares',ticker:'LEAK',quantity:1}).amount,5500)
  assert.equal(stock().basis,5500)
  const priorWeekReview = game.command({type:'sellShares',ticker:'LEAK',quantity:1})
  game.nextWeek()
  game.at('library')
  assert.deepEqual([stock().quote,stock().shares,stock().basis],[5373,1,5500])
  assert.match(game.submit(priorWeekReview,{ok:false}).message,/week has already ended/i)
  const supersededReview = game.command({type:'sellShares',ticker:'LEAK',quantity:1})
  assert.equal(game.send({type:'buyShares',ticker:'LEAK',quantity:1}).amount,5373)
  assert.equal(stock().basis,10873)
  assert.match(game.submit(supersededReview,{ok:false}).message,/banking quote changed/i)
  const {cash,scores} = game.player()
  assert.equal(game.send({type:'sellShares',ticker:'LEAK',quantity:1}).amount,5373)
  assert.deepEqual([stock().shares,stock().basis,stock().value],[1,5436,5373])
  assert.equal(game.player().cash,cash+5373)
  assert.equal(game.player().scores.details.netWorth,scores.details.netWorth)
  assert.equal(game.player().scores.details.netWorth,game.player().cash+game.player().scores.details.belongings+5373)
  assert.equal(game.player(2).bank.stocks.find(row => row.ticker === 'LEAK').shares,0)
  assert.doesNotMatch(JSON.stringify(projectPublic(game.state)),/"basis"|"holdings"|netWorth/)
  assert.deepEqual(projectPlayer(JSON.parse(JSON.stringify(game.state)),1).bank.stocks.find(row=>row.ticker==='LEAK'),stock())
})

test('arrears spanning two leases are partially paid before a one-period prepayment from either remote channel', () => {
  const game = finances()
  game.at('best')
  game.send({type:'buy',item:'best-laptop'})
  game.send({type:'buyPhone',itemId:'fewster-smart'})
  while (game.state.week < 4) game.nextWeek()
  game.at('gated')
  assert.equal(game.send({type:'scheduleLease',home:'gated'}).amount,130000)
  game.seat.cash = 100000
  game.nextWeek()
  const old = game.player().housing
  assert.deepEqual([old.arrears,old.currentDebt,old.deadline,old.dueWeek],[12000,12000,10,8])

  while (game.state.week < 8) game.nextWeek()
  const moved = game.player().housing
  assert.equal(game.player().home,'gated')
  assert.deepEqual([moved.arrears,moved.currentDebt,moved.deadline,moved.dueWeek],[12000,0,null,12])
  while (game.state.week < 12) game.nextWeek()
  game.seat.cash = 90000
  game.nextWeek()
  assert.equal(game.player().recap.housing.rentPaid,90000)
  const current = game.player().housing
  assert.deepEqual([current.arrears,current.currentDebt,current.deadline,current.dueWeek],[52000,40000,18,16])

  game.seat.cash = 200000
  const partial = game.command({type:'payRentArrears',amount:45000})
  assert.equal(game.submit(partial).amount,45000)
  const afterPartial = game.player().housing
  assert.deepEqual([afterPartial.arrears,afterPartial.currentDebt,afterPartial.deadline,afterPartial.dueWeek],[7000,0,null,16])

  const saved = JSON.stringify(game.state)
  for (const channel of ['desk','phone']) {
    const loaded = JSON.parse(saved)
    const [owner] = loaded.seats
    owner.location = channel === 'desk' ? owner.home : 'dollar'
    if (channel === 'desk') owner.delivery.phone.itemId = 'basic-phone'
    const player = projectPlayer(loaded,1)
    assert.equal(player.bank.accessible,channel === 'desk')
    assert.equal(player.housing.remotePrepay.total,130000)
    const renew = {id:`renew-${channel}`,type:'prepayRent',seat:1,week:loaded.week,quoteVersion:player.version,remote:true}
    const result = apply(loaded,renew,0)
    assert(result.receipt.ok,result.receipt.message)
    assert.equal(result.receipt.amount,130000)
    const restored = JSON.parse(JSON.stringify(result.state))
    const next = projectPlayer(restored,1)
    assert.deepEqual(apply(restored,renew,1),{state:restored,receipt:result.receipt})
    assert.deepEqual([next.housing.arrears,next.housing.currentDebt,next.housing.dueWeek,next.cash],[7000,0,20,25000])
    assert.deepEqual([next.ledger.arrearsPaid,next.ledger.prepaid],[45000,130000])
    assert.doesNotMatch(JSON.stringify(projectPublic(restored)),/arrears|currentDebt|dueWeek/)
  }
})

test('an equivalent cash expense and appliance purchase produce different scores until the appliance breaks', () => {
  const game = finances({seed:7})
  const price = 9500
  const before = game.player()
  assert.deepEqual(game.player(2).scores,before.scores)
  game.at('wally')
  assert.equal(game.send({type:'buy',item:'wally-mini-fridge'}).amount,price)
  game.at('casino',2)
  const wager = game.submit(game.command({type:'casinoWager',game:'dice',amount:price},2))
  assert.deepEqual([wager.amount,wager.payout],[price,0])
  const working = game.player()
  const spent = game.player(2)
  assert.equal(working.cash,spent.cash)
  assert.equal(working.scores.details.belongings-before.scores.details.belongings,4750)
  assert.equal(before.scores.details.netWorth-working.scores.details.netWorth,4750)
  assert.equal(before.scores.details.netWorth-spent.scores.details.netWorth,9500)
  for (const view of [working,spent]) assert.equal(view.scores.current.money,Math.floor(view.scores.details.netWorth/2500))
  assert(working.scores.current.money > spent.scores.current.money)

  // A deterministic breakdown with no discretionary repair budget makes the owned copy ineligible for valuation.
  assert.equal(selectBreakdown(game.seat,game.state.week,()=>0),true)
  assert.equal(settleApplianceRepair(game.seat,game.state.week,0),0)
  assert.equal(game.player().food.appliances[0].condition,'broken')
  assert.equal(game.player().cash,working.cash)
  assert.equal(game.player().scores.details.netWorth,spent.scores.details.netWorth)
  assert.equal(game.player().scores.current.money,spent.scores.current.money)
  assert.deepEqual(projectPlayer(JSON.parse(JSON.stringify(game.state)),1).scores,game.player().scores)

  game.at(game.seat.home)
  const copy = game.player().food.appliances[0].id
  assert.equal(game.send({type:'repairAppliance',copy}).amount,1425)
  assert.equal(game.player().scores.details.netWorth,spent.scores.details.netWorth+4750-1425)
  assert.doesNotMatch(JSON.stringify(projectPublic(game.state)),/scores|netWorth|belongings|wally-mini-fridge/)
})

test('the last available cents renew a phone plan while the next funded-only weekly meal safely skips', () => {
  const game = finances({seed:1,home:'gated'})
  game.at('best')
  game.send({type:'buyPhone',itemId:'fewster-smart'})
  game.send({type:'deliveryTip',category:'meals',percent:30})
  assert(game.send({type:'scheduleFood',itemId:'garden-poutine'}).amount > 0)
  while (game.state.week < 4) game.nextWeek()
  assert.equal(game.player().delivery.phone.dueWeek,5)
  assert.equal(game.player().delivery.food.schedule.dueWeek,5)
  assert.equal(game.player().delivery.food.schedule.payment,undefined)
  // Position exact spendable cash after Week 4 rent and settlement, before the actual automatic deductions.
  game.nextWeek(state=>{ state.seats[0].cash = 1200 })
  const after = game.player()
  assert.equal(after.cash,0)
  assert.deepEqual([after.delivery.phone.active,after.delivery.phone.dueWeek],[true,9])
  assert.equal(after.ledger.phoneSpending,1200)
  assert.equal(after.weekend.charge,0)
  assert.deepEqual(after.ledger.meals,[])
  assert.equal(after.ledger.foodDeliveryRefunds,undefined)
  const [renewal,skipped] = after.delivery.notices
  assert.deepEqual([renewal.kind,renewal.amount,skipped.kind,skipped.refund],['phone',1200,'food',0])
  assert.match(skipped.message,/Weekly food delivery skipped.*retry next week/)
  assert.equal(after.delivery.food.schedule.dueWeek,6)
  assert(after.bank.savings >= 0)
  assert(game.state.seats.every(seat=>seat.cash >= 0))
  const reloaded = projectPlayer(beginWeek(JSON.parse(JSON.stringify(game.state))),1)
  assert.deepEqual([reloaded.cash,reloaded.ledger,reloaded.delivery.notices,reloaded.delivery.food.schedule],
    [after.cash,after.ledger,after.delivery.notices,after.delivery.food.schedule])
})

test('spoilage and a refunded prepaid package stay in their own private recap categories after reload', () => {
  const game = finances({seed:42})
  game.send({type:'setAutoEat',enabled:false})
  game.at('best')
  game.send({type:'buyPhone',itemId:'fewster-smart'})
  game.at('gated')
  game.send({type:'scheduleLease',home:'gated'})
  while (game.state.week < 3) game.nextWeek()
  game.at('wally')
  game.send({type:'buy',item:'wally-box-dinner',quantity:2})
  assert.equal(game.player().food.coldUsed,4)
  const checkout = game.command({type:'orderPackage',itemId:'wally-mini-fridge',channel:'phone'})
  const booked = game.submit(checkout)
  assert.equal(booked.amount,12900)
  let comparison
  game.nextWeek(prepared=>{
    const noPendingPackage = structuredClone(prepared)
    noPendingPackage.seats[0].delivery.packages = []
    comparison = projectPlayer(beginWeek(noPendingPackage),1)
  })
  const moved = game.player()
  assert.equal(moved.home,'gated')
  assert.equal(moved.food.coldUsed,2)
  assert.deepEqual(moved.food.spoiled,[{name:'Dinner In a Box',quantity:2}])
  assert.deepEqual(moved.ledger.foodSpoiled,moved.food.spoiled)
  assert.equal(moved.ledger.packageDeliveryRefunds,12900)
  assert.equal(moved.ledger.foodDeliveryRefunds,undefined)
  assert.deepEqual(moved.food.appliances,[])
  assert.equal(moved.weekend.charge,comparison.weekend.charge)
  assert.equal(moved.scores.details.belongings,comparison.scores.details.belongings)
  assert.equal(moved.scores.details.netWorth-comparison.scores.details.netWorth,12900)
  assert.equal(moved.scores.current.money,Math.floor(moved.scores.details.netWorth/2500))
  assert(moved.scores.current.money > comparison.scores.current.money)

  game.nextWeek()
  const archived = JSON.parse(JSON.stringify(game.state))
  const restored = projectPlayer(archived,1)
  assert.equal(restored.recap.week,4)
  assert.deepEqual(restored.recap.foodSpoiled,[{name:'Dinner In a Box',quantity:2}])
  assert.equal(restored.recap.packageDeliveryRefunds,12900)
  assert.equal(restored.recap.foodDeliveryRefunds,undefined)
  assert.equal(restored.ledger.packageDeliveryRefunds,undefined)
  assert.equal(restored.ledger.foodSpoiled,undefined)
  assert.equal(projectPlayer(archived,2).recap.packageDeliveryRefunds,undefined)
  assert.doesNotMatch(JSON.stringify(projectPublic(archived)),/foodSpoiled|packageDeliveryRefunds|netWorth|12900/)
  const replay = apply(archived,checkout,0)
  assert.equal(replay.state,archived)
  assert.deepEqual(replay.receipt,JSON.parse(JSON.stringify(booked)))
})
