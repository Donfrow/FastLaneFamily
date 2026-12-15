import assert from 'node:assert/strict'
import {test} from 'node:test'
import {
  foodProjection, prepareInventory, selectBreakdown, settleApplianceRepair,
  storeAppliance, storeFood, trimColdStock,
} from '../../packages/game-core/inventory.ts'
import {catalog} from '../../packages/game-core/index.ts'

const wally = catalog('wally')
const dinner = wally.find(item=>item.id === 'wally-box-dinner')
const fridge = wally.find(item=>item.id === 'wally-mini-fridge')

test('cold spoilage groups exact copies, preserves older food, and snapshots retained storage', ()=>{
  const owner = {home:'slum'}
  const inventory = prepareInventory(owner)
  const oldest = {...dinner,id:'oldest',name:'Oldest dinner',quantity:1}
  const pantry = {...dinner,id:'test-can',name:'Pantry can',storage:'pantry',quantity:1}
  storeFood(inventory,oldest)
  storeFood(inventory,dinner)
  storeFood(inventory,pantry)
  storeFood(inventory,dinner)
  trimColdStock(owner)
  const saved = JSON.parse(JSON.stringify(owner))
  const view = foodProjection(saved,true)
  assert.deepEqual(view.spoiled,[{name:dinner.name,quantity:3}])
  assert.deepEqual(view.spoilage,{coldUsed:2,coldCapacity:2})
  assert.deepEqual(view.stock.map(entry=>[entry.item.id,entry.remaining]),[
    [oldest.id,1],[dinner.id,1],[pantry.id,1],
  ])

  storeAppliance(saved,fridge)
  storeFood(saved.inventory,dinner)
  assert.equal(foodProjection(saved,true).coldCapacity,4)
  assert.deepEqual(foodProjection(saved,true).spoilage,{coldUsed:2,coldCapacity:2})
  trimColdStock(saved)
  assert.deepEqual(foodProjection(saved,true).spoiled,[])
  assert.equal(foodProjection(saved,true).spoilage,undefined)
})

test('an automatic repair debits once and retains the cold stock before notice projection', ()=>{
  const owner = {home:'slum',cash:20_000}
  const inventory = prepareInventory(owner)
  storeAppliance(owner,fridge)
  storeFood(inventory,dinner)
  storeFood(inventory,dinner)
  assert.equal(selectBreakdown(owner,2,()=>0),true)
  assert.equal(settleApplianceRepair(owner,2,1_425),1_425)
  trimColdStock(owner)
  const reloaded = JSON.parse(JSON.stringify(owner))
  for (let read=0; read<2; read++) {
    const view = foodProjection(reloaded,true)
    assert.match(view.repairNotice,/Paid \$14\.25 automatically to repair it/)
    assert.equal(reloaded.cash,18_575)
    assert.equal(view.appliances[0].condition,'working')
    assert.equal(view.coldUsed,4)
    assert.deepEqual(view.spoiled,[])
  }
})

test('historical spoilage data remains readable without inferring old storage capacity', ()=>{
  const owner = {home:'slum'}
  const inventory = prepareInventory(owner)
  inventory.spoiled = [{name:dinner.name,quantity:2}]
  const view = foodProjection(owner,true)
  assert.deepEqual(view.spoiled,[{name:dinner.name,quantity:2}])
  assert.equal(view.spoilage,undefined)
})
