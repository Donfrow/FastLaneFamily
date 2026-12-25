import assert from 'node:assert/strict'
import {test} from 'node:test'
import {apply,beginWeek,createMatch,projectPublic,quoteTravel} from '../../packages/game-core/index.ts'
import atlas from '../../apps/web/map-data.json' with {type:'json'}
import {closeWeeklyUpdates,openBrowser} from './browser.mjs'

const entry = process.env.FASTLANE_WEB_URL ?? 'http://127.0.0.1:5173/'
const lanEntry = process.env.FASTLANE_LAN_URL
const name = 'Public Travel Driver'
const progress = (page)=>page.getByRole('progressbar',{name:name+' travel progress'})
const roster = (page)=>page.locator('[data-public-travel="1"]')
const route = (page)=>page.locator('path[data-public-route="1"]')
const announcer = (page)=>page.locator('.public-travel-announcer')
const firstPawn = (page)=>page.locator('[data-pawn="1"]')
const coordinates = (page)=>firstPawn(page).evaluate(pawn=>[pawn.offsetLeft,pawn.offsetTop])
const status = (page)=>progress(page).evaluate(element=>element.value)

function travelStages() {
  let state = beginWeek(createMatch({names:[name,'Other player'],mode:'simultaneous',seed:42}))
  const send = (action,at,seat=1)=>{
    const result = apply(state,{...action,seat,week:state.week,id:action.type+'-'+seat},at)
    assert(result.receipt.ok,result.receipt.message)
    state = result.state
  }
  const initial = projectPublic(state)
  const start = 10_000
  const quote = quoteTravel(state,1,'wally','walk')
  send({type:'travel',destination:'wally',mode:'walk',quoteVersion:quote.version},start)
  const moving = projectPublic(state)
  const trip = state.seats[0].trip
  const pause = start+Math.floor((trip.endsAt-start)*0.45)
  send({type:'reviewRedirect',destination:'poutine',tripId:trip.id,routeRevision:trip.routeRevision ?? 0},pause)
  const held = projectPublic(state)
  const current = state.seats[0].trip
  send({type:'cancelRedirect',holdId:current.hold.id,tripId:current.id,routeRevision:current.routeRevision},pause+1_000)
  const resumed = projectPublic(state)
  const resumedTrip = state.seats[0].trip
  send({type:'finishTravel',tripId:resumedTrip.id,routeRevision:resumedTrip.routeRevision},resumedTrip.endsAt)
  const arrival = projectPublic(state)
  send({type:'endWeek'},resumedTrip.endsAt+1)
  send({type:'endWeek'},resumedTrip.endsAt+2,2)
  state = beginWeek(state)
  send({type:'acknowledgeWeek'},resumedTrip.endsAt+3)
  const protest = projectPublic(state)
  return {initial,moving,held,resumed,arrival,protest,start,pause,resumedTrip}
}

test('host and TV show timestamp-based public travel and closure status with reduced motion', {timeout:50_000}, async ()=>{
  const stage = travelStages()
  const browser = await openBrowser()
  try {
    const browserOptions = {ignoreHTTPSErrors:new URL(entry).protocol === 'https:',viewport:{width:1366,height:768}}
    const host = await browser.newPage({...browserOptions,reducedMotion:'no-preference'})
    const normalTV = await browser.newPage({...browserOptions,reducedMotion:'no-preference'})
    const steadyTV = await browser.newPage({...browserOptions,reducedMotion:'reduce'})
    const pages = [host,normalTV,steadyTV]
    const errors = []
    for (const page of pages) {
      page.setDefaultTimeout(10_000)
      page.on('pageerror',error=>errors.push(error.message))
    }

    let frame = {game:stage.initial,at:stage.start,wall:Date.now(),revision:1}
    let socket
    const snapshot = (role)=>{
      const {game,at,wall,revision} = frame
      const value = {type:'snapshot',role,mode:'simultaneous',code:'MOV123',capacity:2,revision,
        serverTime:at+Date.now()-wall,game,
        seats:game.seats.map(({id,name,portrait})=>({id,name,portrait,presence:'connected'}))}
      assert.doesNotMatch(JSON.stringify(value),/"(?:fare|cash|minutes|quote|ledger|player|destination|expiresAt)"\s*:/)
      return value
    }
    await host.route('**/api/session',route=>route.fulfill({json:{snapshot:snapshot('host')}}))
    await host.routeWebSocket('**/live',live=>{ socket = live })
    for (const page of [normalTV,steadyTV]) {
      await page.route('**/api/display',route=>route.fulfill({json:{snapshot:snapshot('display')}}))
    }
    await Promise.all([host.goto(new URL('/network',entry).href),
      ...[normalTV,steadyTV].map(page=>page.goto(new URL('/display',entry).href))])
    await Promise.all(pages.map(page=>page.getByRole('heading',{name:'Room MOV123'}).waitFor()))
    await Promise.all(pages.map(page=>page.waitForFunction(()=>{
      const first = document.querySelector('[data-pawn="1"]')
      const second = document.querySelector('[data-pawn="2"]')
      return first && second && first.offsetLeft !== second.offsetLeft
    })))
    const openedAt = Date.now()
    while (!socket && Date.now()-openedAt < 1_000) await new Promise(resolve=>setTimeout(resolve,10))
    assert(socket)
    const idle = await Promise.all(pages.map(coordinates))
    const publish = (game,at)=>{
      frame = {game,at,wall:Date.now(),revision:frame.revision+1}
      socket.send(JSON.stringify(snapshot('host')))
    }

    publish(stage.moving,stage.start+350)
    await Promise.all(pages.map(page=>progress(page).waitFor()))
    // Fast TV polling can render the first snapshot before the 15% tick.
    await Promise.all(pages.map(page=>page.waitForFunction(()=>
      document.querySelector('[data-public-travel="1"] progress')?.value >= 15)))
    const committedRoute = await route(host).getAttribute('d')
    assert(committedRoute?.includes(' L'))
    for (const page of pages) {
      assert.match(await roster(page).innerText(),/Traveling\s+\d+%/)
      assert((await status(page)) >= 15)
      assert.match(await announcer(page).textContent(),/is traveling/)
      assert.equal(await route(page).getAttribute('d'),committedRoute)
    }
    assert.notDeepEqual(await coordinates(host),idle[0])
    assert.notDeepEqual(await coordinates(normalTV),idle[1])
    assert.deepEqual(await coordinates(steadyTV),idle[2])

    publish(stage.held,stage.pause+500)
    const publicTrip = stage.held.seats[0].trip
    const stepped = Math.floor((publicTrip.hold.pausedAt-publicTrip.startedAt)/(publicTrip.endsAt-publicTrip.startedAt)*20)*5
    for (const page of pages) {
      await roster(page).getByText('Travel paused',{exact:false}).waitFor()
      assert.equal(await status(page),stepped)
      assert.match(await announcer(page).textContent(),/paused travel/)
      assert.equal(await route(page).getAttribute('d'),committedRoute)
    }
    await host.emulateMedia({reducedMotion:'reduce'})
    await host.waitForFunction(([left,top])=>{
      const pawn = document.querySelector('[data-pawn="1"]')
      return pawn.offsetLeft === left && pawn.offsetTop === top
    },idle[0])
    assert.equal(await status(host),stepped)
    assert.deepEqual(await coordinates(steadyTV),idle[2])

    publish(stage.resumed,stage.resumedTrip.endsAt-600)
    await Promise.all(pages.map(page=>roster(page).getByText('Traveling',{exact:false}).waitFor()))
    for (const page of pages) {
      assert((await status(page)) > stepped)
      assert.match(await announcer(page).textContent(),/resumed travel/)
    }
    publish(stage.arrival,stage.resumedTrip.endsAt)
    await Promise.all(pages.map(page=>progress(page).waitFor({state:'hidden'})))
    for (const [index,page] of pages.entries()) {
      assert.notDeepEqual(await coordinates(page),idle[index])
      assert.match(await announcer(page).textContent(),/finished traveling/)
      assert.equal(await route(page).count(),0)
    }

    publish(stage.protest,stage.resumedTrip.endsAt+4)
    for (const page of pages) {
      await page.getByRole('heading',{name:'Main Street protest'}).waitFor()
      await page.getByRole('img',{name:'Road closed'}).first().waitFor()
      assert.match(await page.locator('.public-closures').innerText(),/1 road closed/)
      assert.match(await announcer(page).textContent(),/1 road closed/)
      assert.doesNotMatch(await page.locator('main#board').innerText(),/Review redirect|Fare|Cash|End Week/)
    }
    assert.deepEqual(errors,[])
  } finally {
    await browser.close()
  }
})

test('public maps separate overlapping routes and keep a waiting player’s employer private', {
  timeout:95_000,skip:!lanEntry && 'Set FASTLANE_LAN_URL to a staged LAN entry',
},async()=>{
  const browser = await openBrowser()
  let host
  let started = false
  const baseURL = new URL(lanEntry).origin
  const headers = {Origin:baseURL}
  const options = {baseURL,viewport:{width:1366,height:768},reducedMotion:'reduce',ignoreHTTPSErrors:true}
  const names = ['Route Cedar','Route Maple','Route Spruce','Route Birch','Route Willow']
  const button = (scope,name)=>scope.getByRole('button',{name,exact:true})
  async function snapshot(page,endpoint) {
    const reply = await page.request.get(endpoint)
    assert(reply.ok(),endpoint)
    return (await reply.json()).snapshot
  }
  async function trip(page,destination) {
    await button(page,destination).click()
    const review = page.getByRole('dialog',{name:'Travel review',exact:true})
    await review.getByRole('radio',{name:'Walk',exact:true}).check()
    const action = page.waitForResponse(reply=>new URL(reply.url()).pathname === '/api/action' &&
      reply.request().postDataJSON()?.command?.type === 'travel')
    await button(review,'Confirm trip').click()
    const {receipt,snapshot:body} = await (await action).json()
    assert(receipt.ok,receipt.message)
    return body.player.trip
  }
  function segments(trip) {
    return trip.nodes.slice(0,-1).map((from,index)=>[from,trip.nodes[index+1]].sort().join(':'))
  }
  async function paintedRoads(page,travels,commonRoad) {
    const routes = travels.map(({id,trip})=>{
      const roads = segments(trip)
      const roadIndex = roads.indexOf(commonRoad)
      const index = roadIndex < 0 ? -1 : roads.slice(0,roadIndex)
        .reduce((legs,road)=>legs+1+(atlas.city.paths[road]?.length ?? 0),0)
      return {id,index}
    })
    assert(routes.every(route=>route.index >= 0),commonRoad)
    const painted = await page.waitForFunction(expected=>{
      const paths = [...document.querySelectorAll('path[data-public-route]')]
      if (paths.length !== expected.length) return false
      const paint = expected.map(({id,index})=>{
        const path = paths.find(element=>element.dataset.publicRoute === String(id))
        return path && {id,sharedSegment:path.getAttribute('d')?.match(/M[^M]+/g)?.[index],color:getComputedStyle(path).stroke}
      })
      return paint.every(line=>line?.sharedSegment) && paint
    },routes)
    const paint = await painted.jsonValue()
    await painted.dispose()
    assert.equal(new Set(paint.map(line=>line.sharedSegment.trim())).size,travels.length,JSON.stringify(paint))
    assert.equal(new Set(paint.map(line=>line.color)).size,travels.length,JSON.stringify(paint))
    return paint
  }
  const fit = page=>page.locator('.map-frame').boundingBox()
  try {
    host = await browser.newPage(options)
    const tv = await browser.newPage({...options,reducedMotion:'no-preference'})
    const controllers = await Promise.all(names.map(()=>browser.newPage(options)))
    for (const page of [host,tv,...controllers]) page.setDefaultTimeout(10_000)
    const created = await host.request.post('/api/rooms',{headers,data:{capacity:5,mode:'simultaneous',seed:42,openingProfile:'guided'}})
    assert.equal(created.status(),201)
    const {code} = (await created.json()).snapshot
    for (const [index,controller] of controllers.entries()) {
      const joined = await controller.request.post('/api/join',{headers,data:{code,name:names[index]}})
      assert.equal(joined.status(),201)
      await controller.goto('/network')
    }
    await host.goto('/network')
    const popupTask = host.context().waitForEvent('page')
    await button(host,'Enable TV display').click()
    const popup = await popupTask
    await popup.getByRole('heading',{name:`Room ${code}`,exact:true}).waitFor()
    const cookies = (await host.context().cookies()).filter(cookie=>cookie.name === 'flf_display')
    await tv.context().addCookies(cookies)
    await tv.goto('/display')
    await popup.close()
    await button(host,'Start game').click()
    started = true
    await Promise.all(controllers.map(page=>button(page,'End Week').waitFor()))
    await Promise.all(controllers.map(page=>button(page,'End Week').click()))
    await Promise.all(controllers.map(async page=>{
      await page.getByRole('dialog',{name:'Weekly updates'}).waitFor()
      await closeWeeklyUpdates(page)
    }))
    await Promise.all(controllers.map(page=>page.locator('.hud').getByText('Week 2',{exact:true}).waitFor()))
    await Promise.all(controllers.map(async page=>{
      for (const name of ['Dismiss weekend','Dismiss hours notice']) {
        const dismiss = button(page,name)
        if (await dismiss.isVisible()) await dismiss.click()
      }
    }))
    for (const page of [host,tv]) {
      await page.getByRole('heading',{name:'Main Street protest',exact:true}).waitFor()
      await page.locator('.road-protesters').waitFor()
    }

    const [cedar,maple,spruce,birch,willow] = controllers
    await Promise.all(controllers.map(page=>page.getByRole('combobox',{name:'Map view'}).selectOption('city')))
    // Corner Stop is next to the crowd. Dollarish and Corner Stop start in different city districts.
    await Promise.all([[cedar,'Corner Stop Convenience'],[maple,'Dollarish'],[birch,'Poutine Palace']]
      .map(async ([page,venue])=>{
        await trip(page,venue)
        const open = page.getByRole('region',{name:`${venue} venue`,exact:true})
        await open.waitFor()
        await button(open,'Close venue').click()
      }))
    await Promise.all(controllers.map(page=>page.getByRole('combobox',{name:'Map view'}).selectOption('city')))
    const quiet = await Promise.all([host,tv].map(fit))
    await tv.waitForFunction(()=>!document.querySelector('path[data-public-route]'))
    const initialPawn = await coordinates(tv)
    const destination = 'Fulfillment Centre #4'
    const first = await Promise.all([cedar,maple].map(page=>trip(page,destination)))
    assert.notEqual(first[0].nodes[0],first[1].nodes[0])
    const early = await snapshot(host,'/api/session')
    assert.deepEqual(early.game.seats.filter(seat=>seat.trip).map(seat=>seat.id),[1,2])
    assert.equal(early.game.seats[2].location,'slum')
    const road = segments(first[0]).find(edge=>segments(first[1]).includes(edge))
    assert(road)
    const crossing = early.game.seats.filter(seat=>seat.trip)
    const initialPaint = await paintedRoads(host,crossing,road)
    assert.deepEqual(initialPaint.map(item=>item.id),[1,2])
    await cedar.getByRole('combobox',{name:'Map view'}).selectOption('main')
    for (const paint of await Promise.all([host,tv].map(page=>paintedRoads(page,crossing,road)))) {
      assert.deepEqual(paint,initialPaint)
    }
    assert.notDeepEqual(await coordinates(tv),initialPawn)
    assert.equal((await snapshot(willow,'/api/session')).player.trip,undefined)

    await Promise.all([spruce,birch].map(page=>trip(page,destination)))
    const active = await snapshot(host,'/api/session')
    const travels = active.game.seats.filter(seat=>seat.trip)
    assert.deepEqual(travels.map(seat=>seat.id),[1,2,3,4])
    assert.equal(active.game.seats[4].location,'slum')
    const longSharedRoad = segments(travels[0].trip).find(edge=>travels.every(seat=>segments(seat.trip).includes(edge)))
    assert(longSharedRoad)
    const [hostPaint,tvPaint] = await Promise.all([host,tv].map(page=>paintedRoads(page,travels,longSharedRoad)))
    assert.deepEqual(hostPaint,tvPaint)
    for (const [index,page] of [host,tv].entries()) {
      await page.locator('.road-protesters').waitFor()
      assert.equal(await page.locator('[data-pawn]').count(),5)
      for (const name of names) assert(await page.getByRole('listitem').filter({hasText:name}).isVisible())
      assert.deepEqual(await fit(page),quiet[index])
    }
    await Promise.all([host,tv].map(page=>page.locator('[data-public-route]').first().waitFor({state:'detached'})))
    for (const [index,page] of [host,tv].entries()) {
      assert.deepEqual(await fit(page),quiet[index])
      assert.equal(await page.locator('[data-pawn]').count(),5)
      assert(await page.getByRole('listitem').filter({hasText:names[4]}).isVisible())
      const positions = await page.locator('[data-pawn]').evaluateAll(pawns=>pawns.map(pawn=>[pawn.offsetLeft,pawn.offsetTop]))
      assert.equal(new Set(positions.map(position=>position.join(','))).size,5)
    }
    const displayed = await snapshot(tv,'/api/display')
    assert.deepEqual(displayed.game.seats.map(seat=>seat.location),['warehouse','warehouse','warehouse','warehouse','slum'])
    assert.doesNotMatch(JSON.stringify(displayed),/"(?:fare|cash|minutes|quote|ledger|player)"\s*:/)

    // Occupancy stays legible when two cross-district routes converge on a third seat.
    await Promise.all([[cedar,'Corner Stop Convenience'],[maple,'Dollarish']].map(async ([page,place])=>{
      const warehouse = page.getByRole('region',{name:`${destination} venue`,exact:true})
      await warehouse.waitFor()
      await button(warehouse,'Close venue').click()
      await page.getByRole('combobox',{name:'Map view'}).selectOption('city')
      await trip(page,place)
      const open = page.getByRole('region',{name:`${place} venue`,exact:true})
      await open.waitFor()
      await button(open,'Close venue').click()
      await page.getByRole('combobox',{name:'Map view'}).selectOption('city')
    }))
    const arrivals = await Promise.all([cedar,maple].map(page=>trip(page,destination)))
    assert.notEqual(arrivals[0].nodes[0],arrivals[1].nodes[0])
    const occupant = host.getByRole('listitem').filter({hasText:names[2]})
    const moderator = occupant.getByRole('button',{name:`Kick player ${names[2]}`,exact:true})
    const description = occupant.locator('[data-public-location]')
    assert.equal(await moderator.getAttribute('aria-describedby'),await description.getAttribute('id'))
    await host.bringToFront()
    for (let key=0;key<16 && !await moderator.evaluate(node=>node===document.activeElement);key++) {
      await host.keyboard.press('Tab')
    }
    assert(await moderator.evaluate(node=>node===document.activeElement))
    assert(await description.isVisible())
    const occupied = await description.innerText()
    assert.match(occupied,/Fulfillment/)
    await Promise.all([host,tv].map(async page=>{
      const stationary = page.getByRole('listitem').filter({hasText:names[2]})
      await Promise.all([1,2].map(id=>page.locator(`path[data-public-route="${id}"]`).waitFor()))
      assert.equal(await stationary.locator('[data-public-location]').innerText(),occupied)
      assert.equal(await page.locator('[data-public-route]').count(),2)
    }))
    await Promise.all([host,tv].map(page=>page.locator('[data-public-route]').first().waitFor({state:'detached'})))
    for (const page of [host,tv]) {
      for (const person of names.slice(0,3)) {
        const row = page.getByRole('listitem').filter({hasText:person})
        assert.equal(await row.locator('[data-public-location]').innerText(),occupied)
      }
    }

    await trip(willow,'Employment Office')
    const office = willow.getByRole('region',{name:'Employment Office venue',exact:true})
    await office.waitFor()
    await office.locator('[data-job="box-factory:folder"]').click()
    await button(office,'Apply for Box Folder at Box Factory').click()
    await office.getByText(/Hired as Box Folder/).first().waitFor()
    const employed = await snapshot(willow,'/api/session')
    assert.equal(employed.player.job,'box-factory:folder')
    assert.equal(await willow.locator('[data-workplace]').getAttribute('data-go'),'box-factory')
    assert.equal(await willow.locator('[data-quick="work"]').getAttribute('data-go'),'box-factory')
    await button(willow,'End Week').click()
    await willow.getByRole('heading',{name:'Waiting for other players',exact:true}).waitFor()
    await willow.getByRole('img',{name:'Road closed',exact:true}).waitFor()
    const tvSeat = tv.getByRole('listitem').filter({hasText:names[4]})
    await tvSeat.getByText('Finished',{exact:true}).waitFor()
    const waiting = await snapshot(willow,'/api/session')
    const publicWaiting = await snapshot(tv,'/api/display')
    assert.equal(waiting.game.phase,'active')
    assert.equal(waiting.game.week,2)
    assert.equal(waiting.game.seats.find(seat=>seat.id===5).phase,'finished')
    assert.equal(publicWaiting.game.seats.find(seat=>seat.id===5).phase,'finished')
    assert.equal(waiting.game.seats.find(seat=>seat.id===1).phase,'playing')
    assert.deepEqual(waiting.game.town.closed,displayed.game.town.closed)
    assert.deepEqual(publicWaiting.game.town.closed,waiting.game.town.closed)
    assert.doesNotMatch(JSON.stringify(publicWaiting),/box-factory:folder|Box Folder|"(?:job|career|hiring)"\s*:/)
    for (const viewer of [willow,tv]) {
      assert.equal(await viewer.locator('[data-workplace], [data-quick]').count(),0)
      assert.equal(await viewer.locator('.hud').count(),0)
      assert.equal(await viewer.getByRole('img',{name:'Road closed',exact:true}).count(),1)
      assert.equal(await viewer.locator('[data-pawn="5"]').getAttribute('title'),names[4])
      assert.doesNotMatch(await viewer.locator('main#board').innerText(),/Box Folder|Go to Work|Go to University/)
    }
    assert.equal(await willow.locator('.map-frame .closure').getAttribute('style'),
      await tv.locator('.map-frame .closure').getAttribute('style'))
  } finally {
    try {
      if (host && started) {
        const session = await snapshot(host,'/api/session')
        for (const seat of session.seats) {
          const current = await snapshot(host,'/api/session')
          const reply = await host.request.post('/api/host/kick',{headers,data:{seat:seat.id,week:current.game.week}})
          assert(reply.ok())
        }
      }
    } finally { await browser.close() }
  }
})

test('live reduced-motion TV shares route timing and settles at the same public location', {
  timeout:50_000,skip:!lanEntry && 'Set FASTLANE_LAN_URL to a staged LAN entry',
},async()=>{
  const browser = await openBrowser()
  const baseURL = new URL(lanEntry).origin
  const headers = {Origin:baseURL}
  const options = {baseURL,viewport:{width:1366,height:768},ignoreHTTPSErrors:true}
  const button = (page,name)=>page.getByRole('button',{name,exact:true})
  const read = async (page,endpoint='/api/session')=>{
    const response = await page.request.get(endpoint)
    assert.equal(response.status(),200,endpoint)
    return (await response.json()).snapshot
  }
  let host
  let started = false
  try {
    const hostContext = await browser.newContext({...options,reducedMotion:'no-preference'})
    host = await hostContext.newPage()
    const tv = await browser.newPage({...options,reducedMotion:'reduce'})
    const driver = await browser.newPage(options)
    const passenger = await browser.newPage(options)
    const created = await host.request.post('/api/rooms',{headers,data:{capacity:2,mode:'simultaneous',seed:42}})
    assert.equal(created.status(),201)
    const {code} = (await created.json()).snapshot
    const names = ['Motion Driver','Quiet Passenger']
    await Promise.all([driver,passenger].map(async (page,index)=>{
      const reply = await page.request.post('/api/join',{headers,data:{code,name:names[index]}})
      assert.equal(reply.status(),201)
      await page.goto('/network')
    }))
    await host.goto('/network')
    const tvOpening = host.context().waitForEvent('page')
    await button(host,'Enable TV display').click()
    const launcher = await tvOpening
    await launcher.getByRole('heading',{name:`Room ${code}`,exact:true}).waitFor()
    await tv.context().addCookies((await host.context().cookies()).filter(cookie=>cookie.name==='flf_display'))
    await tv.goto('/display')
    await launcher.close()
    await button(host,'Start game').click()
    started = true
    await Promise.all([driver,passenger].map(page=>button(page,'End Week').waitFor()))
    const driverState = await read(driver)
    const seat = driverState.player.id
    const driverPawn = page=>page.locator(`[data-pawn="${seat}"]`)
    const driverPosition = page=>driverPawn(page).evaluate(pawn=>[pawn.offsetLeft,pawn.offsetTop])
    const driverRoute = page=>page.locator(`path[data-public-route="${seat}"]`)
    const bar = page=>page.getByRole('progressbar',{name:`${names[0]} travel progress`,exact:true})
    await driverPawn(host).waitFor()
    await driverPawn(tv).waitFor()
    const [hostOrigin,tvOrigin] = await Promise.all([host,tv].map(driverPosition))
    assert.equal(await host.evaluate(()=>matchMedia('(prefers-reduced-motion: reduce)').matches),false)
    assert.equal(await tv.evaluate(()=>matchMedia('(prefers-reduced-motion: reduce)').matches),true)

    await button(driver,'Poutine Palace').click()
    const review = driver.getByRole('dialog',{name:'Travel review',exact:true})
    await review.getByRole('radio',{name:'Walk',exact:true}).check()
    await button(review,'Confirm trip').click()
    await Promise.all([host,tv].map(page=>bar(page).waitFor()))
    const [hostTrip,tvTrip] = await Promise.all([[host,'/api/session'],[tv,'/api/display']].map(async ([page,endpoint])=>
      (await read(page,endpoint)).game.seats.find(item=>item.id===seat).trip))
    assert.deepEqual(tvTrip,hostTrip)
    assert(hostTrip.endsAt>hostTrip.startedAt)
    const road = await driverRoute(host).getAttribute('d')
    assert(road?.startsWith('M') && road.includes(' L'))
    assert.equal(await driverRoute(tv).getAttribute('d'),road)
    assert.equal(await driverPawn(tv).getAttribute('title'),names[0])
    await host.waitForFunction(({seat,origin})=>{
      const pawn = document.querySelector(`[data-pawn="${seat}"]`)
      return pawn && (pawn.offsetLeft!==origin[0] || pawn.offsetTop!==origin[1])
    },{seat,origin:hostOrigin})
    assert.deepEqual(await driverPosition(tv),tvOrigin)
    await Promise.all([host,tv].map(page=>bar(page).waitFor({state:'detached'})))
    assert.notDeepEqual(await driverPosition(tv),tvOrigin)
    for (const [page,endpoint] of [[host,'/api/session'],[tv,'/api/display']]) {
      const arrived = (await read(page,endpoint)).game.seats.find(item=>item.id===seat)
      assert.equal(arrived.location,'poutine')
      assert.equal(arrived.trip,undefined)
      assert.equal(await driverRoute(page).count(),0)
    }
    const shop = driver.getByRole('region',{name:'Poutine Palace venue',exact:true})
    await shop.waitFor()
    await button(shop,'Close venue').click()
  } finally {
    try {
      if (host && started) {
        const room = await read(host)
        for (const item of room.seats) {
          const reply = await host.request.post('/api/host/kick',{headers,data:{seat:item.id,week:room.game.week}})
          assert(reply.ok())
        }
      }
    } finally { await browser.close() }
  }
})
