import assert from 'node:assert/strict'
import test from 'node:test'
import {apply, beginWeek, createMatch, locations, projectPublic, travelQuote} from '../../packages/game-core/index.ts'
import {prepareEventWeek} from '../../packages/game-core/events.ts'

// Use destinations on either side of each barrier, including roads ending at junctions.
const routes = new Map([
  ['corner:ring-west', ['corner','dollar']],
  ['corner:main-campus', ['corner','uni']],
  ['main-campus:poutine', ['poutine','uni']],
  ['retail-nw:ring-east', ['poutine','wally']],
  ['industry-corner:south-se', ['casino','leaky']],
])

test('Grid street protests reroute both ways without closing businesses or changing event odds',()=>{
  const seen = new Set()
  const headlines = new Set()
  for (let seed=0; seed<4096 && seen.size<routes.size; seed++) {
    const events = prepareEventWeek(seed,2,undefined,{grid:true})
    const legacy = prepareEventWeek(seed,2)
    assert.equal(events.roadScene,legacy.roadScene)
    if (events.roadScene !== 'protest') continue
    assert.deepEqual(legacy.closed,['corner:ring-west'])
    const [road] = events.closed
    if (seen.has(road)) continue
    seen.add(road)
    const initial = beginWeek(createMatch({names:['Cedar'],mode:'simultaneous',openingProfile:'fresh',seed,grid:true}))
    const result = apply(initial,{id:'end',type:'endWeek',week:1,seat:1},0)
    assert(result.receipt.settled)
    const view = projectPublic(JSON.parse(JSON.stringify(result.state)))
    assert.deepEqual(view.town.closed,[road])
    assert.deepEqual(view.town.protest,{road})
    assert.deepEqual(view.eventNews,events.news)
    assert.deepEqual(view.town.news,events.news)
    headlines.add(view.eventNews.title)
    const walk = (location,to,town=view.town,minutes=3600)=>
      travelQuote({location,phase:'playing',minutes,cash:200,version:1},town,to,'walk')
    for (const {id} of locations) assert(walk('slum',id)?.arrives,road+' to '+id)
    let affected = 0, largest = 0
    for (const [i,{id:from}] of locations.entries()) for (const {id:to} of locations.slice(i+1)) {
      const extra = walk(from,to).ticks-walk(from,to,{grid:true,closed:[]}).ticks
      if (extra > 0) affected++
      largest = Math.max(largest,extra)
    }
    assert(affected >= 90 && largest >= 10,road+' '+affected+' pairs, max '+largest)
    const [a,b] = routes.get(road)
    for (const [from,to] of [[a,b],[b,a]]) {
      const direct = walk(from,to,{grid:true,closed:[]})
      const detour = walk(from,to)
      assert(detour.ticks>direct.ticks,road)
      assert.equal(walk(from,to,view.town,direct.minutes).arrives,false)
    }
    const next = prepareEventWeek(seed,3,events,{grid:true})
    assert(!next.closed.includes(road))
    assert.deepEqual(next,prepareEventWeek(seed,3,undefined,{grid:true}))
  }
  assert.deepEqual(seen,new Set(routes.keys()))
  assert.equal(headlines.size,routes.size)
})

test('Demo protests stay at Corner Stop and a permanent warehouse barrier never takes the crowd',()=>{
  const game = createMatch({names:['Cedar'],mode:'local',grid:true,seed:473,initialScene:'protest'})
  assert.equal(projectPublic(game).town.protest.road,'corner:ring-west')
  assert.deepEqual(prepareEventWeek(473,2,undefined,{grid:true,forceRoad:'protest'}).closed,['corner:ring-west'])
  const previous = {...prepareEventWeek(473,1),warehouseClosed:true}
  const events = prepareEventWeek(473,2,previous,{grid:true})
  const warehouse = 'industry-lower-east:warehouse'
  assert.deepEqual(new Set(events.closed),new Set(['corner:main-campus',warehouse]))
  game.week = 2
  Object.assign(game.town,{events,closed:[warehouse,'corner:main-campus'],warehouseClosed:true,news:events.briefing})
  assert.deepEqual(projectPublic(game).town.protest,{road:'corner:main-campus'})
})
