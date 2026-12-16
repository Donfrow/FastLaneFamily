import assert from 'node:assert/strict'
import {readFile} from 'node:fs/promises'
import {test} from 'node:test'
import {beginWeek,createMatch,locations,projectPlayer,projectPublic,quoteTravel,roads} from '../../packages/game-core/index.ts'
import {openBrowser} from './browser.mjs'

const entry = process.env.FASTLANE_WEB_URL ?? 'http://127.0.0.1:5173/'
const map = JSON.parse(await readFile(new URL('../../apps/web/map-data.json',import.meta.url),'utf8'))
const button = (scope,name)=>scope.getByRole('button',{name,exact:true})
const camera = (page)=>page.getByRole('combobox',{name:'Map view'})
const board = (page)=>page.locator('.map-frame')
const fixtures = {viewport:{width:390,height:844},hasTouch:true,isMobile:true,reducedMotion:'reduce',
  ignoreHTTPSErrors:new URL(entry).protocol === 'https:'}

test('City and district maps draw each V1 road between consecutive painted junctions', () => {
  assert.equal(roads.length,70)
  for (const [name,frame] of Object.entries(map)) {
    for (const {id,a,b} of roads) {
      const start = frame.points[a]
      const end = frame.points[b]
      if (name !== 'city' && (!start || !end)) continue
      for (const [node,point] of [[a,start],[b,end]]) {
        assert(point?.length === 2 && point.every(Number.isFinite),`${name} ${id} ${node}`)
        if (name === 'city') assert(point.every(value=>value >= 0 && value <= 100),node)
      }
      assert(!frame.paths?.[id]?.length,`${name} ${id} uses extra bends instead of its V1 junctions`)
      const [horizontal,vertical] = start.map((coordinate,axis)=>Math.abs(coordinate-end[axis]))
      assert(Math.min(horizontal,vertical) < 0.1,`${name} ${id} crosses a block from ${start} to ${end}`)
      assert(Math.max(horizontal,vertical) > 0,`${name} ${id} has no length`)
    }
  }
  for (const [name,a,b] of [['North Bridge','ring-east','retail-nw'],['South Bridge','south-se','industry-corner']]) {
    assert.equal(roads.find(road=>[a,b].every(node=>[road.a,road.b].includes(node)))?.kind,'bridge',name)
    assert(map.city.points[a][0] < 67.2 && map.city.points[b][0] >= 73,name)
  }
})

async function openIndustrialCamera(page) {
  await camera(page).selectOption({label:'Retail Park'})
  assert.equal(await board(page).getAttribute('data-map'),'retail')
  await button(page,'Show Industrial').tap()
  assert.equal(await board(page).getAttribute('data-map'),'industry')
}

async function assertBlockedReview(page,name) {
  await button(page,name).tap()
  const review = page.getByRole('dialog',{name:'Travel review'})
  await review.getByRole('heading',{name:'Travel to '+name,exact:true}).waitFor()
  await review.getByText('No route is available.',{exact:true}).waitFor()
  assert(await button(review,'Confirm trip').isDisabled())
  await button(review,'Cancel').tap()
  assert.equal(await board(page).getAttribute('data-map'),'industry')
}

async function startingPose(page) {
  await camera(page).selectOption({label:'City Map'})
  const pawn = page.locator('[data-pawn="1"]')
  return {
    hud:await page.locator('.hud').textContent(),
    coordinates:await pawn.evaluate(element=>[element.style.left,element.style.top]),
  }
}

test('local Picket closes the Warehouse route while the road sign still opens its district', {timeout:32_000}, async ()=>{
  const browser = await openBrowser()
  try {
    const page = await browser.newPage(fixtures)
    await page.goto(entry)
    await button(page,'Play on one screen').tap()
    await page.getByRole('combobox',{name:'Demo event'}).selectOption({label:'Picket'})
    await button(page,'Start game').tap()
    await button(page,'Ready').tap()
    const before = await startingPose(page)
    await page.getByRole('img',{name:'Road closed'}).first().waitFor()
    await openIndustrialCamera(page)
    const closure = board(page).getByRole('img',{name:'Road closed'})
    const offset = await closure.evaluate(mark=>[parseFloat(mark.style.left),parseFloat(mark.style.top),getComputedStyle(mark).pointerEvents])
    const from = map.industry.points['industry-lower-east']
    const to = map.industry.points.warehouse
    assert(Math.abs(offset[0]-(from[0]+(to[0]-from[0])*0.25))<0.001)
    assert(Math.abs(offset[1]-(from[1]+(to[1]-from[1])*0.25))<0.001)
    assert.equal(offset[2],'none')
    await assertBlockedReview(page,'Fulfillment Centre #4')
    await button(page,'Box Factory').tap()
    const alternate = page.getByRole('dialog',{name:'Travel review'})
    await alternate.getByRole('heading',{name:'Travel to Box Factory',exact:true}).waitFor()
    assert(await button(alternate,'Confirm trip').isEnabled())
    await button(alternate,'Cancel').tap()
    await button(page,'Recenter').tap()
    assert.equal(await board(page).getAttribute('data-map'),'west')
    assert.deepEqual(await startingPose(page),before)
  } finally {
    await browser.close()
  }
})

test('a seeded isolated district remains camera-accessible in the real LAN controller entry', {timeout:45_000}, async ()=>{
  const id = 'industry'
  const state = beginWeek(createMatch({names:['Isolated District Tester','Other player'],mode:'simultaneous',seed:42}))
  const industrialNodes = new Set(Object.keys(map[id].points).filter(node=>node !== 'retail-freight' && node !== 'south-se'))
  state.town.closed = roads.filter(road=>industrialNodes.has(road.a) !== industrialNodes.has(road.b)).map(road=>road.id)
  state.town.closed.push('retail-nw:ring-east')
  const venues = locations.filter(location=>location.district === id)
  assert(venues.length > 1 && state.town.closed.length > 1)
  for (const location of venues) assert.equal(quoteTravel(state,1,location.id,'walk'),null)
  assert(quoteTravel(state,1,'corner','walk'))
  const game = projectPublic(state)
  const player = projectPlayer(state,1)
  const snapshot = {type:'snapshot',role:'player',mode:'simultaneous',code:'ISO123',capacity:2,revision:1,
    serverTime:Date.now(),game,seat:1,player,
    seats:game.seats.map(({id,name,portrait})=>({id,name,portrait,presence:'connected'}))}

  const browser = await openBrowser()
  try {
    const page = await browser.newPage(fixtures)
    let commands = 0
    const errors = []
    page.on('pageerror',error=>errors.push(error.message))
    await page.route('**/api/session',route=>route.fulfill({json:{snapshot}}))
    await page.routeWebSocket('**/live',()=>{})
    await page.route('**/api/action',route=>{
      commands++
      return route.fulfill({status:409,json:{error:'The camera test must never commit a command.'}})
    })
    await page.goto(new URL('/network',entry).href)
    await button(page,'End Week').waitFor()
    const before = await startingPose(page)
    const cityMarkers = roads.filter(road=>state.town.closed.includes(road.id) && map.city.points[road.a] && map.city.points[road.b])
    assert(cityMarkers.length > 0)
    assert.equal(await page.getByRole('img',{name:'Road closed'}).count(),cityMarkers.length)
    for (const [id,westEnd] of [['industry-corner:south-se','south-se'],['retail-nw:ring-east','ring-east']]) {
      const closure = page.locator(`[data-closed-road="${id}"]`)
      const [left,top,width] = await closure.evaluate(mark=>
        [parseFloat(mark.style.left),parseFloat(mark.style.top),parseFloat(mark.style.width)])
      assert(left >= 67 && left+width <= 74,id)
      assert(Math.abs(top-map.city.points[westEnd][1]) < 0.05,id)
    }
    await openIndustrialCamera(page)
    for (const venue of venues) await assertBlockedReview(page,venue.name)
    await button(page,'Recenter').tap()
    assert.equal(await board(page).getAttribute('data-map'),'west')
    assert.deepEqual(await startingPose(page),before)
    assert.equal(commands,0)
    assert.deepEqual(errors,[])
  } finally {
    await browser.close()
  }
})

test('starting a cross-district journey from a district view shows the City route', {timeout:32_000}, async ()=>{
  const browser = await openBrowser()
  try {
    const page = await browser.newPage({viewport:{width:1366,height:768},ignoreHTTPSErrors:fixtures.ignoreHTTPSErrors})
    await page.goto(entry)
    await button(page,'Play on one screen').click()
    await button(page,'Start game').click()
    await button(page,'Ready').click()
    await camera(page).selectOption({label:'Campus & Civic'})
    assert.equal(await board(page).getAttribute('data-map'),'campus')
    await button(page,'Please Wait General').click()
    const review = page.getByRole('dialog',{name:'Travel review'})
    await button(review,'Confirm trip').click()
    await page.locator('.map-frame[data-map="city"]').waitFor()
    const route = page.locator('.map-frame svg[aria-hidden="true"]:has([data-public-route="1"])')
    await route.waitFor({state:'attached'})
    assert.equal(await route.locator('[data-public-route]').count(),1)
    assert.equal(await route.evaluate(element=>getComputedStyle(element).pointerEvents),'none')
    await page.getByRole('region',{name:'Please Wait General venue'}).waitFor()
  } finally {
    await browser.close()
  }
})
