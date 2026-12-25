import {hiringRules} from '../../packages/game-core/hiring.ts'
﻿import assert from 'node:assert/strict'
import test from 'node:test'
import {apply,beginWeek,createMatch,projectPlayer,projectPublic,quoteTravel} from '../../packages/game-core/index.ts'
import {deliveryProjection,prepareDeliveryArrivals,removeTradePhone,runDeliveryAction} from '../../packages/game-core/delivery.ts'
import {selectBreakdown,settleApplianceRepair} from '../../packages/game-core/inventory.ts'

function market(percent,week) {
  return {kind:percent > 0 ? 'inflation' : 'deflation',severity:'Moderate',percent,
    headline:'Fixture market',startWeek:week,endWeek:week,layoffChance:0}
}

function game(seed,home = 'slum') {
  let state = beginWeek(createMatch({names:['Resident','Neighbor'],mode:'simultaneous',seed,home,startingCash:1000000}))
  let serial = 0
  function send(action,{seat = 1,ok = true,now = 0} = {}) {
    const command = {id:'equipment-delivery-' + ++serial,seat,week:state.week,quoteVersion:state.seats[seat-1].version,...action}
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
    at(location,seat = 1) { this.owner(seat).location = location },
    startNextWeek({priceChange} = {}) {
      send({type:'endWeek'})
      send({type:'endWeek'},{seat:2})
      if (priceChange !== undefined) state.town.events.market = market(priceChange,state.week)
      state = beginWeek(JSON.parse(JSON.stringify(state)))
      return this.player()
    },
    reload() { state = JSON.parse(JSON.stringify(state)) },
    travel(destination) {
      const quote = quoteTravel(state,1,destination,'walk')
      assert(quote?.arrives && !quote.blocked)
      send({type:'travel',destination,mode:'walk',quoteVersion:quote.version})
      const {id,endsAt} = this.player().trip
      assert.equal(send({type:'finishTravel',tripId:id},{now:endsAt}).arrived,destination)
    },
    smart(seat = 1) {
      this.at('best',seat)
      send({type:'buyPhone',itemId:'fewster-smart'},{seat})
      this.at(this.owner(seat).home,seat)
    },
    buy(item,quantity = 1) { return send({type:'buy',item,quantity}) },
    order(itemId,seat = 1) { return send({type:'orderPackage',itemId,channel:'phone'},{seat}) },
  }
}

const copies = player => player.food.appliances.map(({id,item,installed,paidPrice,condition})=>
  [id,item.id,installed,paidPrice,condition])
const packages = player => player.delivery.notices.filter(event=>event.kind === 'package')

test('several copies retain their paid basis and condition through eviction and a new powered lease', () => {
  const g = game(917)
  g.at('best')
  assert.equal(g.buy('best-fridge',3).amount,78000)
  g.at('wally')
  assert.equal(g.buy('wally-small-freezer').amount,15000)
  // Seed the historical damaged copy. Its delivery and repair are exercised separately below.
  g.owner().inventory.appliances[2].condition = 'damaged'
  const original = [
    [1,'best-fridge',true,26000,'working'],[2,'best-fridge',false,26000,'working'],
    [3,'best-fridge',false,26000,'damaged'],[4,'wally-small-freezer',true,15000,'working'],
  ]
  assert.deepEqual(copies(g.player()),original)
  assert.equal(g.player().food.coldCapacity,12)
  g.startNextWeek()
  // Seed an old overdue bill at its eviction deadline, then let settlement and the next turn run normally.
  Object.assign(g.owner().housing,{arrears:20000,currentDebt:20000,deadline:2})
  const parked = g.startNextWeek()
  assert.deepEqual([parked.home,parked.location,parked.housing.powered,parked.food.coldCapacity],['west-park','west-park',false,2])
  assert.equal(parked.recap.housing.evicted,true)
  assert.deepEqual(copies(parked),original.map(([id,item,,paid,condition])=>[id,item,false,paid,condition]))
  assert.match(g.send({type:'repairAppliance',copy:3},{ok:false}).message,/powered home/)

  g.travel('gated')
  const quote = g.player().housing.leaseOffer
  assert.equal(quote.moveWeek,4)
  assert.equal(g.send({type:'scheduleLease',home:'gated'}).amount,quote.total)
  const moved = g.startNextWeek()
  assert.deepEqual([moved.home,moved.location,moved.housing.powered,moved.food.coldCapacity],['gated','gated',true,12])
  assert.deepEqual(copies(moved),original)
  assert.equal(moved.housing.arrears,20000)
})

test('slum Prime resolves same-model orders separately and locks the arrival-week repair price', () => {
  const g = game(42)
  g.smart(2)
  const prices = Array.from({length:16},()=>g.order('wally-mini-fridge',2).amount)
  assert(prices.every(price=>price === 12900))
  const pending = g.player(2).delivery.prime.orders
  assert.equal(new Set(pending.map(order=>order.id)).size,16)
  assert(pending.every(({dueWeek,paidPrice})=>dueWeek === 2 && paidPrice === 11400))
  g.startNextWeek({priceChange:10})
  const player = g.player(2)
  const outcomes = packages(player).map(event=>event.outcome ?? event.appliance?.condition)
  assert.deepEqual(outcomes,[...Array(8).fill('stolen'),...Array(6).fill('damaged'),'working','working'])
  assert.equal(player.delivery.prime.orders.length,0)
  assert.equal(player.ledger.packageDeliveryRefunds,undefined)
  assert.equal(player.food.coldCapacity,4)
  assert.deepEqual(copies(player).map(row=>[row[2],row[3],row[4]]),[
    ...Array(6).fill([false,11400,'damaged']), [true,11400,'working'],[false,11400,'working'],
  ])
  const damaged = player.food.appliances.at(-3)
  const originalInstallation = player.food.appliances.find(copy=>copy.installed).id
  assert.equal(damaged.condition,'damaged')
  assert.equal(damaged.repairCost,1568)
  g.state.town.events.market = market(-20,g.state.week)
  g.reload()
  assert.equal(g.player(2).food.appliances.find(copy=>copy.id === damaged.id).repairCost,1568)
  assert.equal(g.send({type:'repairAppliance',copy:damaged.id},{seat:2}).amount,1568)
  assert.equal(g.player(2).cash,player.cash-1568)
  assert.equal(g.player(2).food.coldCapacity,4)
  assert.deepEqual(copies(g.player(2)).find(([id])=>id === damaged.id),[damaged.id,'wally-mini-fridge',false,11400,'working'])
  assert.deepEqual(g.player(2).food.appliances.filter(copy=>copy.installed).map(copy=>copy.id),[originalInstallation])
  assert.equal(g.player(2).food.appliances.find(copy=>copy.id === damaged.id).repairCost,undefined)
  assert.equal(g.send({type:'repairAppliance',copy:damaged.id},{seat:2,ok:false}).ok,false)
  assert.doesNotMatch(JSON.stringify(projectPublic(g.state)),/wally-mini-fridge|paidPrice|damaged/)
})

test('repairing a higher capacity fridge replaces a lower installed model without losing either copy', () => {
  const g = game(42)
  g.at('wally')
  g.buy('wally-mini-fridge')
  g.at('best')
  g.buy('best-fridge')
  g.owner().inventory.appliances[1].condition = 'damaged'
  g.at(g.owner().home)
  const before = g.player()
  assert.equal(before.food.coldCapacity,4)
  assert.deepEqual(copies(before).map(row=>row[2]),[true,false])
  assert.equal(g.send({type:'repairAppliance',copy:2}).amount,3900)
  assert.equal(g.player().food.coldCapacity,8)
  assert.deepEqual(copies(g.player()),[
    [1,'wally-mini-fridge',false,9500,'working'],[2,'best-fridge',true,26000,'working'],
  ])
})

test('exact delivery probability edges and archive replay distinguish slum damage and park theft', () => {
  for (const {home,rolls,outcomes} of [
    {home:'slum',rolls:[.19999,.2,.29999,.3],outcomes:['stolen','damaged','damaged','working']},
    {home:'west-park',rolls:[.79999,.8],outcomes:['stolen','working']},
  ]) {
    const owner = {id:1,home,location:home,minutes:3600,cash:200000}
    owner.location = 'best'
    assert(runDeliveryAction(owner,{type:'buyPhone',itemId:'fewster-smart'},1).ok)
    owner.location = home
    assert.equal(runDeliveryAction(owner,{type:'orderPackage',itemId:'wally-mini-fridge',channel:'computer'},1).ok,false)
    for (const _ of rolls) assert(runDeliveryAction(owner,{type:'orderPackage',itemId:'wally-mini-fridge',channel:'phone'},1).ok)
    const balance = owner.cash
    let draws = 0
    const archived = JSON.parse(JSON.stringify(owner))
    const options = {random:()=>rolls[draws++]}
    assert.deepEqual(prepareDeliveryArrivals(archived,2,options).map(event=>event.outcome ?? event.appliance?.condition),outcomes)
    assert.equal(archived.cash,balance)
    assert.equal(draws,rolls.length)
    assert.deepEqual(prepareDeliveryArrivals(archived,2,options),[])
    assert.equal(draws,rolls.length)
  }
})

test('retained remote hiring rules ? two shipped handsets keep distinct physical identities and start fresh service hardware at activation', t => {
  t.mock.method(hiringRules,'remoteEnabled',()=>true)
  const g = game(5,'gated')
  g.smart()
  const former = g.player().delivery.phone
  g.order('budget-cell-phone')
  g.order('fewster-smart')
  g.startNextWeek()
  const [flip,smart] = g.player().delivery.sparePhones
  assert.equal(new Set([former.copy,flip.copy,smart.copy]).size,3)
  assert.deepEqual([flip.paidPrice,smart.paidPrice],[9600,38400])
  assert.deepEqual([flip.dueWeek,flip.batteryDueWeek,smart.dueWeek],[null,null,null])
  assert.match(smart.blocked,/model is already in use/)
  g.at('best')
  assert.match(g.send({type:'activatePhone',copy:flip.copy},{ok:false}).message,/at home/)
  g.at('gated')
  g.send({type:'setBetterJobAlerts',enabled:true})
  const cash = g.player().cash
  g.send({type:'activatePhone',copy:flip.copy})
  const {phone,sparePhones} = g.player().delivery
  assert.deepEqual([phone.copy,phone.paidPrice,phone.active,phone.dueWeek,phone.batteryDueWeek,phone.betterJobAlerts],
    [flip.copy,9600,true,5,5,true])
  assert.deepEqual(sparePhones.map(device=>device.copy),[smart.copy])
  assert.equal(g.player().cash,cash)
  g.reload()
  assert.deepEqual(g.player().delivery.phone,phone)
  assert.deepEqual(g.player().delivery.sparePhones,sparePhones)
})

test('Prime shelves a phone when its checkout handset changed and an intact spare can replace a cracked same model', () => {
  const owner = {id:1,home:'gated',location:'best',minutes:3600,cash:500000}
  const buy = itemId=>runDeliveryAction(owner,{type:'buyPhone',itemId},1)
  const order = (itemId,week=1)=>runDeliveryAction(owner,{type:'orderPackage',itemId,channel:'phone'},week)
  assert(buy('budget-cell-phone').ok)
  assert(order('fewster-smart').ok)
  const checkout = owner.delivery.phone.copy
  assert.equal(removeTradePhone(owner,checkout,1).copy,checkout)
  assert(buy('budget-cell-phone').ok)
  const working = owner.delivery.phone.copy
  assert.notEqual(working,checkout)
  assert.match(prepareDeliveryArrivals(owner,2)[0].message,/Stored as a spare/)
  assert.equal(owner.delivery.phone.copy,working)
  owner.location = owner.home
  const [smart] = owner.delivery.sparePhones
  const activate = (copy,week=2)=>runDeliveryAction(owner,{type:'activatePhone',copy},week)
  assert(activate(smart.copy).ok)
  assert(order('fewster-smart',2).ok)
  prepareDeliveryArrivals(owner,3)
  const [replacement] = owner.delivery.sparePhones
  assert.equal(activate(replacement.copy,3).ok,false)
  owner.delivery.phone.cracked = true
  owner.location = owner.home = 'west-park'
  assert(activate(replacement.copy,3).ok)
  assert.equal(owner.delivery.phone.copy,replacement.copy)
  assert.equal(owner.delivery.phone.cracked,false)
  assert.deepEqual(owner.delivery.sparePhones,[])
})

test('a park handset orders the same Prime goods at the phone price although other services require a powered address', () => {
  const g = game(5,'gated')
  g.smart()
  g.at('dave')
  g.buy('dave-computer')
  g.at('gated')
  const terms = player=>player.delivery.prime.offers.find(offer=>offer.item.id === 'wally-mini-fridge')
  assert.equal(g.player().housing.powered,true)
  const home = terms(g.player())
  assert.deepEqual([home.phone.total,home.computer.total],[12900,11000])
  assert.equal(home.computer.blocked,undefined)
  g.owner().home = 'west-park'
  g.at('west-park')
  const park = g.player()
  assert.equal(park.housing.powered,false)
  assert.equal(park.delivery.prime.phoneBlocked,undefined)
  assert.equal(terms(park).phone.total,home.phone.total)
  assert.match(terms(park).computer.blocked,/home address/)
  assert.match(park.delivery.food.blocked,/West End Park/)
  assert.match(park.delivery.service.find(service=>service.service === 'repair').blocked,/West End Park/)
  assert.match(g.send({type:'orderPackage',itemId:'wally-mini-fridge',channel:'computer'},{ok:false}).message,/home address/)
  assert.equal(g.order('wally-mini-fridge').amount,12900)
  assert.deepEqual(g.player().delivery.prime.orders.map(({home,channel,dueWeek,total})=>[home,channel,dueWeek,total]),
    [['west-park','phone',2,12900]])
  const undecided = structuredClone(g.owner())
  assert.equal(prepareDeliveryArrivals(undecided,2,{random:()=>.79999})[0].outcome,'stolen')
  assert.equal(prepareDeliveryArrivals(g.owner(),2,{random:()=>.8})[0].appliance.condition,'working')
})

test('computer condition changes ability to order and preserves a paid parcel at the same powered address', () => {
  const g = game(5,'gated')
  g.at('dave')
  g.buy('dave-computer')
  g.at('gated')
  const request = {type:'orderPackage',itemId:'wally-mini-fridge',channel:'computer'}
  assert.equal(g.send(request).amount,11000)
  assert.equal(g.player().delivery.prime.orders.length,1)
  const computer = g.owner().inventory.appliances[0]
  computer.condition = 'damaged'
  assert.match(g.send(request,{ok:false}).message,/working computer/)
  const moved = structuredClone(g.owner())
  moved.home = moved.location = 'west-park'
  assert.match(deliveryProjection(moved,1,{workingComputer:true}).prime.computerBlocked,/home address/)
  const before = moved.cash
  const [refund] = prepareDeliveryArrivals(moved,2)
  assert.equal(refund.outcome,'canceled')
  assert.match(refund.message,/address changed/)
  assert.equal(moved.cash,before+11000)
  assert.deepEqual(prepareDeliveryArrivals(moved,2),[])
  g.reload()
  const result = g.startNextWeek()
  assert.deepEqual(packages(result).map(event=>[event.outcome,event.appliance?.item.id]),[[undefined,'wally-mini-fridge']])
  assert.equal(result.delivery.prime.orders.length,0)
  assert.match(result.delivery.prime.computerBlocked,/working computer/)
  assert.equal(result.food.appliances.find(copy=>copy.item.id === 'dave-computer').condition,'damaged')
  assert.equal(result.food.coldCapacity,4)
})

test('address changes refund a paid package without creating a delivered copy or refunding twice', () => {
  const g = game(42)
  g.smart()
  g.travel('gated')
  g.send({type:'scheduleLease',home:'gated'})
  while (g.state.week < 3) g.startNextWeek()
  const order = g.order('wally-mini-fridge')
  const stored = g.player().delivery.prime.orders[0]
  assert.equal(stored.home,'slum')
  assert.equal(stored.dueWeek,4)
  const moved = g.startNextWeek()
  assert.equal(moved.home,'gated')
  assert.equal(moved.delivery.prime.orders.length,0)
  assert.deepEqual(moved.food.appliances,[])
  assert.equal(packages(moved).length,1)
  const [canceled] = packages(moved)
  assert.equal(canceled.outcome,'canceled')
  assert.equal(canceled.refund,order.amount)
  assert.match(canceled.message,/address changed/i)
  assert.equal(moved.ledger.packageDeliveryRefunds,order.amount)
  g.reload()
  assert.deepEqual(beginWeek(g.state),g.state)
  const following = g.startNextWeek()
  assert.equal(following.recap.packageDeliveryRefunds,order.amount)
  assert.equal(following.ledger.packageDeliveryRefunds,undefined)
  assert.deepEqual(packages(following),[])
})

test('a market-priced breakdown retains the selection quote through reload and caps automatic repairs at cash in hand', () => {
  const g = game(42)
  g.at('wally')
  g.buy('wally-mini-fridge')
  g.at(g.owner().home)
  assert.equal(selectBreakdown(g.owner(),g.state.week,()=>0,price=>Math.round(price*1.10)),true)
  g.state.town.events.market = market(-20,g.state.week)
  g.reload()
  const before = g.owner().cash
  const automatic = structuredClone(g.owner())
  assert.equal(settleApplianceRepair(automatic,g.state.week),1568)
  assert.equal(automatic.cash,before-1568)
  assert.equal(settleApplianceRepair(automatic,g.state.week),0)
  g.owner().cash = 1567
  assert.equal(settleApplianceRepair(g.owner(),g.state.week),1567)
  assert.equal(g.owner().cash,0)
  assert.equal(g.player().food.appliances[0].condition,'working')
  assert.equal(settleApplianceRepair(g.owner(),g.state.week),0)
})

test('retained remote hiring rules ? weekly warehouse closure cancels multiple priced Prime orders once and leaves ordinary shopping and recurring meals open', t => {
  t.mock.method(hiringRules,'remoteEnabled',()=>true)
  const g = game(465,'gated')
  g.smart()
  g.send({type:'deliveryTip',category:'meals',percent:30})
  while (g.state.week < 7) g.startNextWeek()
  const phoneOrder = g.order('wally-mini-fridge')
  g.at('best')
  g.buy('best-desktop')
  g.at('gated')
  const computerOrder = g.send({type:'orderPackage',itemId:'wally-mini-fridge',channel:'computer'})
  assert.notEqual(phoneOrder.amount,computerOrder.amount)
  const expectedRefund = phoneOrder.amount+computerOrder.amount
  const promised = g.send({type:'scheduleFood',itemId:'garden-poutine'})
  const vacancy = g.player().hiring.jobs.find(job=>job.id === 'warehouse:picker')
  g.send({type:'fileJobApplication',job:vacancy.id,channel:'phone',vacancyVersion:vacancy.version,vacancySerial:vacancy.vacancySerial})
  assert(g.player().hiring.pending.some(application=>application.job === vacancy.id))
  const week8 = g.startNextWeek()
  assert.equal(g.state.week,8)
  assert.equal(g.state.town.warehouseClosed,true)
  assert.equal(quoteTravel(g.state,1,'warehouse','walk'),null)
  assert.equal(week8.delivery.prime.orders.length,0)
  assert(week8.delivery.prime.phoneBlocked.includes('Fulfillment #4 closed'))
  assert(week8.delivery.prime.computerBlocked.includes('Fulfillment #4 closed'))
  assert.deepEqual(packages(week8).map(event=>[event.outcome,event.refund]),[
    ['canceled',phoneOrder.amount],['canceled',computerOrder.amount],
  ])
  assert(week8.employmentNotices.some(notice=>notice.kind === 'closure' && notice.job === vacancy.id))
  assert(!week8.hiring.pending.some(application=>application.job === vacancy.id))
  assert(week8.delivery.notices.some(event=>event.kind === 'food' && event.meal?.id === 'garden-poutine' && event.amount === 0))
  assert(promised.amount > 0)
  assert.equal(week8.ledger.packageDeliveryRefunds,expectedRefund)
  assert.equal(week8.ledger.foodDeliveryRefunds,undefined)

  g.at('wally')
  const quote = g.player().shop.find(item=>item.id === 'wally-mini-fridge')
  assert.equal(g.buy(quote.id).amount,quote.price)
  assert.equal(g.player().food.appliances.find(copy=>copy.item.id === quote.id).installed,true)
  const week9 = g.startNextWeek()
  assert.equal(week9.recap.packageDeliveryRefunds,expectedRefund)
  assert.equal(week9.ledger.packageDeliveryRefunds,undefined)
  assert.deepEqual(packages(week9),[])
})
