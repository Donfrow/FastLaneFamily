import assert from 'node:assert/strict'
import test from 'node:test'
import {apply,beginWeek,createMatch,projectPlayer,projectPublic,quoteTravel} from '../../packages/game-core/index.ts'

function fixture(seed) {
  let state = beginWeek(createMatch({names:['Phone owner','Neighbor'],mode:'simultaneous',seed,home:'gated',startingCash:500000}))
  let serial = 0
  const player = (seat = 1) => projectPlayer(state,seat)
  function send(action,{seat = 1,ok = true,now = 0} = {}) {
    const command = {id:'phone-life-' + ++serial,seat,week:state.week,quoteVersion:player(seat).version,...action}
    const result = apply(state,command,now)
    assert.equal(result.receipt.ok,ok,result.receipt.message)
    if (ok) assert.deepEqual(apply(result.state,command,now),result)
    else assert.equal(result.state,state)
    state = result.state
    return result.receipt
  }
  function next(beforeReady) {
    send({type:'endWeek'})
    send({type:'endWeek'},{seat:2})
    beforeReady?.(state)
    state = beginWeek(JSON.parse(JSON.stringify(state)))
  }
  function travel(destination) {
    const quote = quoteTravel(state,1,destination,'walk')
    assert(quote?.arrives && quote.affordable)
    send({type:'travel',destination,mode:'walk',quoteVersion:quote.version})
    const {id,endsAt} = player().trip
    assert.equal(send({type:'finishTravel',tripId:id},{now:endsAt}).arrived,destination)
  }
  function buyPhone(itemId) {
    travel('best')
    return send({type:'buyPhone',itemId})
  }
  return {get state() { return state },player,send,next,buyPhone}
}

const visibleServices = player => player.delivery.service.filter(item=>!item.blocked).map(({service,price})=>[service,price])
const condition = ({delivery:{phone}}) => [phone.active,phone.dueWeek,phone.cracked,phone.batteryDead,phone.batteryDueWeek]
const orderPack = {type:'orderPackage',channel:'phone',itemId:'wally-mini-fridge'}
const orderMeal = {type:'orderFood',itemId:'garden-poutine'}

test('Flip Lite battery expires after three weeks and replacement keeps its independent plan and hardware tier', () => {
  const g = fixture(1)
  const basic = g.player()
  assert.equal(basic.delivery.phone.itemId,'basic-phone')
  assert.equal(basic.delivery.phone.cracked,false)
  assert.equal(basic.delivery.phone.batteryDead,false)
  assert(Number.isFinite(basic.scores.current.career))
  assert.match(g.send(orderPack,{ok:false}).message,/Requires a service phone/)
  assert.deepEqual(visibleServices(basic),[])

  assert.equal(g.buyPhone('budget-cell-phone').amount,8000)
  assert.deepEqual(condition(g.player()),[true,5,false,false,4])
  assert.equal(g.player().delivery.prime.phoneBlocked,undefined)
  assert.match(g.player().delivery.food.blocked,/Fewster Smart/)
  g.next()
  g.next()
  assert.equal(g.state.week,3)
  assert.deepEqual(condition(g.player()),[true,5,false,false,4])
  const packageReceipt = g.send(orderPack)
  assert(packageReceipt.amount > 0)
  g.next()
  const expired = g.player()
  assert.equal(g.state.week,4)
  assert.deepEqual(condition(expired),[true,5,false,true,4])
  assert.deepEqual(visibleServices(expired),[['battery',2000]])
  assert.match(expired.delivery.prime.phoneBlocked,/Replace your phone battery/)
  assert.match(g.send(orderPack,{ok:false}).message,/Replace your phone battery/)
  assert.equal(expired.delivery.notices.filter(event=>/Phone battery died/.test(event.message)).length,1)
  assert.equal(expired.delivery.prime.orders.length,0)
  assert(expired.delivery.notices.some(event=>event.kind === 'package' && event.appliance?.item.id === 'wally-mini-fridge'))
  assert.equal(expired.ledger.packageDeliveryRefunds,undefined)

  assert.equal(g.send({type:'phoneService',service:'battery'}).amount,2000)
  assert.deepEqual(condition(g.player()),[true,5,false,false,7])
  assert.equal(g.player().cash,expired.cash-2000)
  assert.equal(g.player().ledger.phoneSpending,2000)
  assert.equal(g.player().delivery.prime.phoneBlocked,undefined)
  assert.match(g.player().delivery.food.blocked,/Fewster Smart/)
  assert.equal(g.player().hiring.access.phone,false)
  assert.deepEqual(visibleServices(g.player()),[])
  g.next()
  assert.deepEqual(condition(g.player()),[true,9,false,false,7])
  assert.equal(g.player().ledger.phoneSpending,1200)
  assert.equal(g.player().recap.phoneSpending,2000)
  assert(Number.isFinite(g.player().scores.current.money))
})

test('a seeded Smart crack blocks network services, preserves Prime in flight and refunds prepaid food once', () => {
  const g = fixture(40)
  assert.equal(g.buyPhone('fewster-smart').amount,32000)
  assert.equal(g.player().hiring.access.phone,true)
  assert(g.send(orderPack).amount > 0)
  const prepaid = g.send({type:'scheduleFood',itemId:orderMeal.itemId}).amount
  assert(prepaid > 0)
  g.next()

  const broken = g.player()
  assert.equal(g.state.town.news.title,'Phone Screen Cracks')
  assert.deepEqual(condition(broken),[true,5,true,false,null])
  assert.deepEqual(visibleServices(broken),[['repair',2500]])
  assert.match(broken.delivery.prime.phoneBlocked,/Repair your phone screen/)
  assert.match(broken.delivery.food.blocked,/Repair your phone screen/)
  assert.match(quoteTravel(g.state,1,'poutine','rideshare').blocked,/Repair your phone screen/)
  assert.equal(broken.hiring.access.phone,false)
  assert.match(g.send(orderMeal,{ok:false}).message,/Repair your phone screen/)
  assert.equal(broken.delivery.prime.orders.length,0)
  assert(broken.delivery.notices.some(event=>event.kind === 'package' && event.appliance?.condition === 'working'))
  assert.deepEqual(broken.delivery.notices.filter(event=>event.kind === 'food').map(({refund,meal})=>[refund,meal]),
    [[prepaid,undefined]])
  assert.equal(broken.ledger.foodDeliveryRefunds,prepaid)
  assert.equal(broken.delivery.food.schedule.dueWeek,3)
  assert.equal(g.player(2).delivery.phone.itemId,'basic-phone')
  assert.doesNotMatch(JSON.stringify(projectPublic(g.state)),/batteryDead|fewster-smart|foodDeliveryRefunds/)

  assert.equal(g.send({type:'phoneService',service:'repair'}).amount,2500)
  assert.equal(g.player().cash,broken.cash-2500)
  assert.deepEqual(condition(g.player()),[true,5,false,false,null])
  assert.equal(g.player().delivery.food.blocked,undefined)
  assert.equal(g.player().delivery.prime.phoneBlocked,undefined)
  assert.equal(quoteTravel(g.state,1,'poutine','rideshare').affordable,true)
  assert.equal(g.player().hiring.access.phone,true)
  assert.equal(g.player().ledger.phoneSpending,2500)
  g.next()
  assert.equal(g.player().recap.foodDeliveryRefunds,prepaid)
  assert.equal(g.player().ledger.foodDeliveryRefunds,undefined)
  assert(g.player().delivery.notices.some(event=>event.kind === 'food' && event.meal?.id === orderMeal.itemId && event.amount > 0))
})

test('an intact Smart suspends at one cent below its due bill and resumes for the exact fee', () => {
  const g = fixture(1)
  g.buyPhone('fewster-smart')
  while (g.state.week < 4) g.next()
  assert.deepEqual(condition(g.player()),[true,5,false,false,null])
  // Put the seat one cent below the bill after Week 4 settlement, before the ordinary Week 5 renewal runs.
  g.next(state=>{ state.seats[0].cash = 1199 })
  const suspended = g.player()
  assert.deepEqual(condition(suspended),[false,5,false,false,null])
  assert.equal(suspended.cash,1199)
  assert.equal(suspended.ledger.phoneSpending,undefined)
  assert.equal(suspended.delivery.notices.filter(event=>/Phone plan suspended/.test(event.message)).length,1)
  assert.match(suspended.delivery.prime.phoneBlocked,/Renew your phone plan/)
  assert.match(suspended.delivery.food.blocked,/Renew your phone plan/)
  assert.match(quoteTravel(g.state,1,'poutine','rideshare').blocked,/Renew your phone plan/)
  assert.equal(suspended.hiring.access.phone,false)
  assert(Number.isFinite(suspended.scores.current.career))
  assert.doesNotMatch(g.send({type:'phoneService',service:'renew'},{ok:false}).message,/cracked|battery/)
  assert.match(g.send({type:'phoneService',service:'repair'},{ok:false}).message,/screen is intact/)

  g.state.seats[0].cash++
  assert.deepEqual(visibleServices(g.player()),[['renew',1200]])
  assert.equal(g.send({type:'phoneService',service:'renew'}).amount,1200)
  assert.equal(g.player().cash,0)
  assert.equal(g.player().ledger.phoneSpending,1200)
  assert.deepEqual(condition(g.player()),[true,9,false,false,null])
  assert.equal(g.player().delivery.food.blocked,undefined)
  assert.equal(g.player().delivery.prime.phoneBlocked,undefined)
  assert.equal(g.player().hiring.access.phone,true)
  assert.match(g.send({type:'phoneService',service:'renew'},{ok:false}).message,/already|plan is active/)
})
