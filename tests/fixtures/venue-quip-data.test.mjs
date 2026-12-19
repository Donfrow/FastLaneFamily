import assert from 'node:assert/strict'
import {readFileSync} from 'node:fs'
import test from 'node:test'
import {runInNewContext} from 'node:vm'
import {deliveryPhones,pawnPhones} from '../../packages/game-core/delivery.ts'

const read = path => readFileSync(new URL(path,import.meta.url),'utf8')
const venueQuips = JSON.parse(read('../../apps/web/venue-quip-data.json'))
const newGreetings = JSON.parse(read('../../apps/web/venue-greeting-expansion.json'))
const purchases = JSON.parse(read('../../apps/web/venue-purchase-quips.json'))
const registry = file => JSON.parse(read(`../../packages/game-core/${file}-data.json`))

function frozenDeclarations(file,stopAt,expression,globals = {}) {
  const source = read(`../../reference/v1/${file}`)
  const end = source.indexOf(stopAt)
  assert(end > 0,`Find the closing marker in ${file}`)
  const result = runInNewContext(`${source.slice(0,end)}\nJSON.stringify(${expression})`,globals,{timeout:1000})
  return JSON.parse(result)
}

test('each staffed venue has twenty short distinct greetings with frozen lines first', () => {
  const frozen = frozenDeclarations('fewsters-vga-edition.js','const locationScenery',
    `Object.fromEntries(Object.entries(locationGreetings).map(([key,lines]) =>
      [key,lines.map(line => typeof line === 'function' ? line() : line)]))`,
    {state:{ledger:{},week:1},casinoBuffetCompAvailable:() => false})
  assert.deepEqual(Object.keys(venueQuips.greetings),Object.keys(frozen))
  const allLines = new Set()
  for (const [venue,lines] of Object.entries(venueQuips.greetings)) {
    assert.equal(lines.length,20,venue)
    assert.deepEqual(lines.slice(0,frozen[venue].length),frozen[venue],venue)
    for (const line of lines) {
      assert.equal(line,line.trim(),venue)
      assert(line.length > 0 && line.length <= 125,venue)
      assert(!allLines.has(line),`Duplicate greeting in ${venue}: ${line}`)
      allLines.add(line)
    }
  }
})

test('every frozen purchase quip remains in its original category and order', () => {
  const frozen = frozenDeclarations('fewsters-purchase-results.js','function clerkPurchaseQuip',
    '({clerkApplianceQuips,clerkPurchaseQuips})')
  assert.deepEqual(venueQuips.clerkApplianceQuips,frozen.clerkApplianceQuips)
  assert.deepEqual(venueQuips.clerkPurchaseQuips,frozen.clerkPurchaseQuips)
})

test('the new greetings cover every location and include separate closed warehouse signs', () => {
  const {locations} = registry('town')
  assert.deepEqual(Object.keys(newGreetings).sort(),[...locations.map(({id}) => id),'warehouse-closed'].sort())
  const lines = new Set(Object.values(venueQuips.greetings).flat())
  for (const [venue,greetings] of Object.entries(newGreetings)) {
    assert.equal(greetings.length,venue === 'warehouse-closed' || venueQuips.greetings[venue] ? 5 : 10,venue)
    for (const line of greetings) {
      assert.equal(line,line.trim(),venue)
      assert(line.length > 0 && line.length <= 105,venue)
      assert(!lines.has(line),`Repeated welcome at ${venue}`)
      lines.add(line)
    }
  }
})

test('checkout jokes cover the full catalog, including rotating and secondhand stock', () => {
  const food = registry('food')
  const expectQuip = (venue,id) => assert(purchases[venue]?.[id],`Missing checkout joke for ${venue}/${id}`)
  for (const [venue,items] of Object.entries(food)) {
    for (const {id} of items) expectQuip(venue,id)
  }
  for (const {id} of registry('retail')) expectQuip('threads',id)
  for (const {poster} of registry('film')) expectQuip('cinema',poster)
  for (const {id} of registry('education').courses) expectQuip('uni',id)
  for (const {id,venues} of deliveryPhones) {
    for (const venue of venues) expectQuip(venue,id)
  }
  for (const {id} of pawnPhones()) expectQuip('pawn',id)
  for (const venue of ['wally','best','dave','bulk']) {
    for (const {id,kind,price} of food[venue]) {
      if (price > 0 && (kind === 'appliance' || kind === 'phone')) expectQuip('pawn',id)
    }
  }
  const laidOut = Object.values(purchases).flatMap(Object.values)
  assert.equal(new Set(laidOut).size,laidOut.length,'jokes for shared items should vary by storefront')
  for (const line of laidOut) assert(line.length > 0 && line.length <= 105 && line.trim() === line,line)
})
