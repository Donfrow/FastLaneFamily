import assert from 'node:assert/strict'
import {test} from 'node:test'
import {
  deliveryProjection, phoneTradeGoods, prepareDeliveryArrivals, prepareRecurringFood,
  removeTradePhone, runDeliveryAction,
} from '../../packages/game-core/delivery.ts'

function smartOwner(cash = 100_000, week = 1) {
  const owner = {id:1,home:'gated',location:'best',cash:cash+32_000,minutes:3_600}
  assert.equal(success(owner,{type:'buyPhone',itemId:'fewster-smart'},week).amount,32_000)
  owner.location = owner.home
  return owner
}

function success(owner,action,week=1,options) {
  const receipt = runDeliveryAction(owner,action,week,options)
  assert.equal(receipt.ok,true,receipt.reason)
  return receipt
}

function gardenOffer(owner) {
  return deliveryProjection(owner,1).food.offers.find(offer=>offer.item.id==='garden-poutine').once
}

test('Puber Eats has 50% refusal on the third untipped meal and 100% on the fourth', () => {
  const owner = smartOwner()
  const order = (roll)=>success(owner,{type:'orderFood',itemId:'garden-poutine'},1,{random:()=>roll})
  for (let orderNumber=1; orderNumber<=2; orderNumber++) {
    assert.equal(gardenOffer(owner).risk,0)
    assert.equal(order(0).meal.id,'garden-poutine')
  }
  assert.equal(gardenOffer(owner).risk,0.5)
  const third = order(0.499)
  assert.equal(third.refused,true)
  assert.equal(third.meal,undefined)
  assert.equal(gardenOffer(owner).risk,1)
  assert.equal(order(0.999).refused,true)
  assert.equal(owner.cash,87_080)
  assert.equal(owner.minutes,3_360)
  assert.equal(prepareDeliveryArrivals(owner,2).filter(event=>/No courier accepted/.test(event.message)).length,2)
  assert.equal(prepareDeliveryArrivals(owner,2).length,0)
})

test('a delivered restaurant meal tipped 30% clears refusal history', () => {
  const owner = smartOwner()
  const order = ()=>success(owner,{type:'orderFood',itemId:'garden-poutine'},1,{random:()=>0})
  order()
  order()
  assert.equal(order().refused,true)
  success(owner,{type:'deliveryTip',category:'meals',percent:20})
  assert.equal(gardenOffer(owner).risk,1/6)
  assert.equal(order().refused,true)
  success(owner,{type:'deliveryTip',category:'meals',percent:30})
  assert.equal(gardenOffer(owner).risk,0)
  assert.equal(owner.delivery.zeroTipOrders,3)
  const tipped = order()
  assert.equal(tipped.meal.id,'garden-poutine')
  assert.equal(tipped.amount,4_199)
  assert.equal(owner.delivery.zeroTipOrders,0)
  success(owner,{type:'deliveryTip',category:'meals',percent:0})
  assert.equal(gardenOffer(owner).risk,0)
  assert.equal(order().meal.id,'garden-poutine')
})

test('a replacement weekly order counts the refund toward cash and locks its new price and tip', () => {
  const owner = smartOwner(4_419)
  const schedule = itemId=>({type:'scheduleFood',itemId})
  assert.equal(success(owner,schedule('garden-poutine')).amount,3_230)
  success(owner,{type:'deliveryTip',category:'meals',percent:30})
  const blocked = runDeliveryAction(owner,schedule('kale-poutine'),1)
  assert.equal(blocked.ok,false)
  assert.equal(owner.cash,1_189)
  assert.equal(owner.delivery.schedule.itemId,'garden-poutine')
  assert.equal(owner.delivery.schedule.payment.total,3_230)
  owner.cash++
  const switched = success(owner,schedule('kale-poutine'))
  assert.equal(switched.amount,4_420)
  assert.equal(switched.refund,3_230)
  assert.equal(owner.cash,0)
  assert.deepEqual(owner.delivery.schedule.payment,{subtotal:3_400,tip:1_020,tipPercent:30,total:4_420})
  success(owner,{type:'deliveryTip',category:'meals',percent:0})
  owner.delivery.zeroTipOrders = 3
  const [first] = prepareRecurringFood(owner,2,{price:base=>base*2,random:()=>0})
  assert.equal(first.meal.id,'kale-poutine')
  assert.equal(first.amount,0)
  assert.equal(first.minutes,60)
  assert.equal(owner.delivery.zeroTipOrders,0)
  assert.equal(owner.cash,0)
  assert.equal(prepareRecurringFood(owner,2).length,0)
  const [later] = prepareRecurringFood(owner,3)
  assert.match(later.message,/skipped.*retry next week/)
  assert.equal(later.refund,0)
  assert.equal(owner.delivery.schedule.dueWeek,4)
})

test('phone plan suspension takes no cash and manual renewal needs the exact fee', () => {
  const owner = smartOwner(1_199)
  assert.equal(prepareDeliveryArrivals(owner,4).length,0)
  const [suspended] = prepareDeliveryArrivals(owner,5)
  assert.match(suspended.message,/suspended/)
  assert.equal(owner.cash,1_199)
  assert.equal(owner.delivery.phone.active,false)
  assert.equal(owner.delivery.phone.dueWeek,5)
  assert.match(gardenOffer(owner).blocked,/Renew your phone plan/)
  const renew = {type:'phoneService',service:'renew'}
  assert.equal(runDeliveryAction(owner,renew,5).ok,false)
  assert.equal(owner.cash,1_199)
  assert.equal(prepareDeliveryArrivals(owner,5).length,0)
  owner.cash++
  assert.equal(success(owner,renew,5).amount,1_200)
  assert.equal(owner.cash,0)
  assert.equal(owner.delivery.phone.active,true)
  assert.equal(owner.delivery.phone.dueWeek,9)
  assert.equal(runDeliveryAction(owner,renew,5).ok,false)
})

test('Prime delivers separate copies of the same phone with stable ids and paid basis', () => {
  const owner = smartOwner()
  const order = {type:'orderPackage',itemId:'fewster-smart',channel:'phone'}
  assert.equal(success(owner,order).amount,41_600)
  assert.equal(success(owner,order).amount,41_600)
  const orders = deliveryProjection(owner,1).prime.orders
  assert.equal(new Set(orders.map(({id})=>id)).size,2)
  assert(orders.every(({paidPrice,dueWeek})=>paidPrice===38_400 && dueWeek===2))
  assert.equal(prepareDeliveryArrivals(owner,2).length,2)
  assert.equal(prepareDeliveryArrivals(owner,2).length,0)

  const [current,firstSpare,secondSpare] = phoneTradeGoods(owner,2)
  assert.equal(new Set([current.id,firstSpare.id,secondSpare.id]).size,3)
  assert.equal(current.paidPrice,32_000)
  assert.equal(firstSpare.paidPrice,38_400)
  assert.equal(secondSpare.paidPrice,38_400)
  assert.equal(removeTradePhone(owner,firstSpare.id,2).copy,firstSpare.id)
  assert.deepEqual(phoneTradeGoods(owner,2).map(({id})=>id),[current.id,secondSpare.id])
  assert.equal(removeTradePhone(owner,current.id,2).copy,current.id)
  success(owner,{type:'activatePhone',copy:secondSpare.id},2)
  assert.equal(owner.delivery.phone.copy,secondSpare.id)
  assert.equal(owner.delivery.phone.paidPrice,38_400)
  assert.equal(owner.delivery.phone.dueWeek,6)
  assert.deepEqual(owner.delivery.sparePhones,[])
})
