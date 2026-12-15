import assert from 'node:assert/strict'
import {readFileSync} from 'node:fs'
import test from 'node:test'
import {runInNewContext} from 'node:vm'

const read = path => readFileSync(new URL(path,import.meta.url),'utf8')
const venueQuips = JSON.parse(read('../../apps/web/venue-quip-data.json'))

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
