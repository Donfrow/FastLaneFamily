import assert from 'node:assert/strict'
import test from 'node:test'
import {apply, beginWeek, createMatch, projectPlayer, projectPublic} from '../../packages/game-core/index.ts'

function openShop(location, options = {}) {
  const state = beginWeek(createMatch({names:['Buyer','Neighbor'],mode:'simultaneous',...options}))
  state.seats[0].location = location
  return state
}

function shopItem(state, item) {
  return projectPlayer(state,1).shop.find(offer => offer.id === item)
}

function buy(state, item, id, options = {}) {
  return {type:'buy',seat:1,week:state.week,item,id,quoteVersion:projectPlayer(state,1).version,...options}
}

test('standard pantry and cold packages use quoted basket totals and keep package size separate from serving count', () => {
  const state = openShop('dollar')
  state.town.events.market = {percent:7}
  const cans = shopItem(state,'dollar-beans')
  assert.deepEqual(cans.quantities,[{quantity:1,price:428},{quantity:2,price:856},{quantity:3,price:1284},{quantity:4,price:1712}])
  const publicBefore = projectPublic(state)
  const neighbor = projectPlayer(state,2)
  const first = buy(state,cans.id,'cans',{quantity:3})
  const paid = apply(state,first,0)
  assert(paid.receipt.ok,paid.receipt.message)
  assert.equal(paid.receipt.amount,1284)
  assert.match(paid.receipt.message,/3 × Beans and Rocks.*Pantry space: 3\/4/)
  const buyer = projectPlayer(paid.state,1)
  assert.equal(buyer.cash,200000-1284)
  assert.equal(buyer.ledger.purchases,1284)
  assert.equal(buyer.food.stock.length,1)
  assert.equal(buyer.food.stock[0].remaining,3)
  assert.equal(buyer.minutes,projectPlayer(state,1).minutes)
  assert.equal(shopItem(paid.state,cans.id).quantities,undefined)
  assert.deepEqual(projectPublic(paid.state),publicBefore)
  assert.deepEqual(projectPlayer(paid.state,2),neighbor)
  assert.deepEqual(apply(paid.state,first,0),paid)
  const stale = apply(paid.state,{...first,id:'late-cans'},0)
  assert.match(stale.receipt.message,/purchase changed/i)
  assert.equal(stale.state,paid.state)
  const overflow = apply(paid.state,buy(paid.state,cans.id,'overflow',{quantity:2}),0)
  assert.match(overflow.receipt.message,/pantry is full/i)
  assert.equal(overflow.state,paid.state)

  const cold = openShop('wally')
  const dinner = shopItem(cold,'wally-box-dinner')
  assert.deepEqual(dinner.quantities[1],{quantity:2,price:3200})
  const stocked = apply(cold,buy(cold,dinner.id,'two-packs',{quantity:2}),0)
  assert(stocked.receipt.ok,stocked.receipt.message)
  assert.match(stocked.receipt.message,/Saved 4 meals.*above capacity spoils/)
  assert.equal(projectPlayer(stocked.state,1).food.coldUsed,4)
})

test('counted appliances arrive as distinct copies whose paid bases sum to the rounded basket charge', () => {
  const state = openShop('best')
  state.town.events.market = {percent:3.333}
  const tv = shopItem(state,'best-tv')
  assert.deepEqual(tv.quantities.slice(0,2),[{quantity:1,price:14983},{quantity:2,price:29967}])
  assert.equal(tv.quantities.at(-1).quantity,10)
  const ordered = buy(state,tv.id,'two-tvs',{quantity:2})
  const result = apply(state,ordered,0)
  assert(result.receipt.ok,result.receipt.message)
  assert.equal(result.receipt.amount,29967)
  assert.match(result.receipt.message,/Installed at home\. Extra copies stored in My Belongings\./)
  const player = projectPlayer(result.state,1)
  assert.deepEqual(player.food.appliances.map(({id,installed,paidPrice}) => ({id,installed,paidPrice})),[
    {id:1,installed:true,paidPrice:14984},{id:2,installed:false,paidPrice:14983},
  ])
  assert.equal(player.ledger.purchases,29967)
  assert.equal(player.cash,200000-29967)
  assert.deepEqual(apply(result.state,ordered,0),result)

  const limited = openShop('best',{startingCash:20000})
  const declined = apply(limited,buy(limited,tv.id,'no-cash',{quantity:2}),0)
  assert.match(declined.receipt.message,/need \$290\.00/)
  assert.equal(declined.state,limited)
  assert.equal(projectPlayer(limited,1).food.appliances.length,0)
})

test('special packs, bulk food, meals and singleton offers reject count overrides without mutating a seat', () => {
  const market = openShop('south-market')
  const staples = shopItem(market,'market-staples')
  assert.equal(staples.quantities,undefined)
  assert.deepEqual(staples.packs.map(pack => pack.size),[1,2,4])
  assert.equal(apply(market,buy(market,staples.id,'mixed-pack',{packSize:4,quantity:1}),0).state,market)
  const four = apply(market,buy(market,staples.id,'large-pack',{packSize:4}),0)
  assert(four.receipt.ok,four.receipt.message)
  assert.equal(four.receipt.amount,4800)
  assert.equal(projectPlayer(four.state,1).food.stock[0].remaining,4)

  const singletons = [
    [market,staples.id],
    [openShop('bulk'),'bulk-staples'],
    [openShop('bulk'),'bulk-fruit'],
    [openShop('poutine',{advancedFood:true}),'garden-poutine'],
    [openShop('corner'),'cbc-newspaper'],
  ]
  for (const [state,item] of singletons) {
    const offer = shopItem(state,item)
    assert(offer,item)
    assert.equal(offer.quantities,undefined,item)
    const refused = apply(state,buy(state,item,'quantity-not-allowed',{quantity:2}),0)
    assert.match(refused.receipt.message,/purchase quantity/i,item)
    assert.equal(refused.state,state)
  }

  const state = openShop('dollar')
  for (const quantity of [0,-1,1.5,11,Infinity,'2',null]) {
    const rejected = apply(state,buy(state,'dollar-beans','invalid',{quantity}),0)
    assert.match(rejected.receipt.message,/purchase quantity/i,String(quantity))
    assert.equal(rejected.state,state)
  }
  const legacy = apply(state,buy(state,'dollar-beans','legacy-single'),0)
  assert(legacy.receipt.ok,legacy.receipt.message)
  assert.equal(projectPlayer(legacy.state,1).food.stock[0].remaining,1)
})
