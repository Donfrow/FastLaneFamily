import assert from 'node:assert/strict'
import test from 'node:test'
import {broadcastSnapshots,snapshot} from '../../apps/server/rooms.mjs'
import {apply,beginWeek,createMatch,quoteTravel} from '../../packages/game-core/index.ts'
import {releases} from '../../packages/game-core/releases.ts'
import {closeWeeklyUpdates,openBrowser} from './browser.mjs'
import {holdLegacyRedirect} from './legacy-redirect.mjs'

const entry = process.env.FASTLANE_WEB_URL ?? 'http://127.0.0.1:5173/'
const button = (scope,name)=>scope.getByRole('button',{name,exact:true})
const desktop = {width:1366,height:768}
const mobile = {width:390,height:844}
const start = 10_000

async function leftSquare(locator) {
  await locator.waitFor()
  const box = await locator.boundingBox()
  const {width,height} = locator.page().viewportSize()
  assert(box && box.x>=0 && box.x+box.width<width/3 && box.y>=0 && box.y+box.height<=height,
    'The portrait is visible on the left')
  assert(box.width>=112 && Math.abs(box.width-box.height)<=1,'The portrait uses a large square')
  return box
}

async function tripControlsClearOfMap(scope) {
  const [controls, map] = await Promise.all([scope.locator('.transit'),scope.locator('.map-shell')]
    .map(node=>node.boundingBox()))
  assert(controls && map && (controls.x + controls.width <= map.x || controls.x >= map.x + map.width),
    'The trip controls leave the whole map and clock visible')
}

function travelRoom() {
  const mode = 'simultaneous'
  const match = beginWeek(createMatch({names:['Cedar','Maple'],mode,seed:42}))
  const room = {match,mode,code:'CAM234',gameVersion:'2.4',capacity:2,revision:1,requests:[],
    seats:match.seats.map(({id,name,portrait})=>({id,name,portrait,presence:'connected'}))}
  for (const seat of [1,2]) {
    const mode = seat === 1 ? 'walk' : 'rideshare'
    const quote = quoteTravel(room.match,seat,'wally',mode)
    const next = apply(room.match,{seat,id:'travel-'+seat,type:'travel',week:1,
      mode,destination:'wally',quoteVersion:quote.version},start)
    assert(next.receipt.ok,next.receipt.message)
    room.match = next.state
  }
  const retail = room.match.seats[1].retail
  retail.clothes = {}
  retail.gear['costume-business-bandit'] = 1
  retail.costumeChoice = 'costume-business-bandit'
  return room
}

test('only host and TV receive limited travel looks during a shared broadcast',()=>{
  const room = travelRoom()
  const send = broadcastSnapshots(room)
  const expected = {1:{mode:'walk',outfit:'threads-casual'},2:{mode:'rideshare',outfit:'empty'}}
  for (const role of ['host','display']) {
    const view = send({role})
    assert.deepEqual(view.travelLooks,expected)
    assert.doesNotMatch(JSON.stringify(view),/"(?:cash|retail|fare|gear|clothes|player|ledger|costumeChoice)"\s*:|costume-business-bandit/)
  }
  for (const seat of [1,2]) {
    const view = send({role:'player',seat})
    assert(!('travelLooks' in view))
    assert.doesNotMatch(JSON.stringify(view.game),/travelLooks|threads-casual|costume-business-bandit|"outfit"/)
  }
  const traveler = room.match.seats[0]
  for (const outfit of ['threads-dress','threads-business']) {
    traveler.retail.clothes[outfit] = [4]
    assert.equal(snapshot(room,{role:'display'}).travelLooks[1].outfit,outfit)
  }
  delete traveler.retail
  assert.equal(snapshot(room,{role:'display'}).travelLooks[1].outfit,'unknown')
  room.endedByHost = true
  assert(!('travelLooks' in snapshot(room,{role:'display'})))
})

test('host and TV render concurrent travelers and clear them on arrival',async()=>{
  const browser = await openBrowser()
  try {
    const room = travelRoom()
    const host = await browser.newPage({viewport:desktop,ignoreHTTPSErrors:true})
    const tv = await browser.newPage({viewport:desktop,ignoreHTTPSErrors:true,reducedMotion:'reduce'})
    let socket
    let now = start
    await host.routeWebSocket('**/live',live=>{socket = live})
    await host.route('**/api/session',route=>route.fulfill({json:{snapshot:snapshot(room,{role:'host'},now)}}))
    await tv.route('**/api/display',route=>route.fulfill({json:{snapshot:snapshot(room,{role:'display'},now)}}))
    await Promise.all([host.goto(new URL('/network',entry).href),tv.goto(new URL('/display',entry).href)])
    for (const page of [host,tv]) {
      page.setDefaultTimeout(7000)
      const strip = page.locator('.travel-strip')
      await strip.locator('[data-travel-cameo][data-mode="walk"][data-outfit="threads-casual"]').waitFor()
      await strip.locator('[data-travel-cameo][data-mode="rideshare"][data-outfit="empty"]').waitFor()
      assert.equal(await strip.locator('[data-travel-cameo]').count(),2)
      assert.equal(await strip.getAttribute('data-docked'),null)
      assert.equal(await strip.locator('.travel-moving').count(),page === tv ? 0 : 2)
      assert.equal(await strip.locator('[data-mode="walk"] .cam-outfit').evaluate(el=>el.getAnimations().length),page === tv ? 0 : 1)
      assert.equal(await strip.locator('[data-mode="walk"] .cam-person').evaluate(el=>el.getAnimations().length),page === tv ? 0 : 1)
      assert.equal(await strip.locator('[data-portrait-outfit]').count(),0)
      assert.deepEqual(await strip.locator('img[data-portrait-id]').evaluateAll(images=>
        images.map(image=>image.dataset.portraitId)),room.match.seats.map(seat=>seat.portrait))
    }
    await checkStride(host,host.locator('.cam-card').first(),2)
    now += 100
    room.seats[0].pausedAt = now
    room.revision++
    socket.send(JSON.stringify(snapshot(room,{role:'host'},now)))
    const paused = host.locator('.cam-card').first()
    await paused.getByText('Paused',{exact:true}).waitFor()
    assert.equal(await paused.locator('.cam-person').evaluate(el=>el.getAnimations({subtree:true}).length),0)
    delete room.seats[0].pausedAt
    now = Math.max(...room.match.seats.map(seat=>seat.trip.endsAt))
    for (const {id:seat,trip} of room.match.seats) {
      const next = apply(room.match,{seat,id:'finish-'+seat,type:'finishTravel',week:1,
        tripId:trip.id,routeRevision:trip.routeRevision ?? 0},now)
      assert(next.receipt.ok,next.receipt.message)
      room.match = next.state
    }
    room.revision++
    socket.send(JSON.stringify(snapshot(room,{role:'host'},now)))
    for (const page of [host,tv]) await page.locator('.travel-strip').waitFor({state:'detached'})
  } finally {await browser.close()}
})

for (const version of releases) test('V'+version+' local player can interrupt travel and pass a clean screen to the next seat',async()=>{
  const browser = await openBrowser()
  try {
    const page = await browser.newPage({viewport:desktop,ignoreHTTPSErrors:true})
    page.setDefaultTimeout(7000)
    await page.goto(entry)
    await button(page,'Play on one screen').click()
    await page.locator('#setup select[name="gameVersion"]').selectOption(version)
    await page.locator('#setup select[name="count"]').selectOption('2')
    await page.getByLabel('Player 2',{exact:true}).fill('Maple')
    await page.getByLabel('Player 1 portrait',{exact:true}).selectOption('yullia')
    await page.getByLabel('Player 2 portrait',{exact:true}).selectOption('konstantine')
    await button(page,'Start game').click()
    const frame = page.locator('.hud.player-panel .player-frame')
    for (const [viewport,portrait,sheet] of [[desktop,'yullia','blouses'],[mobile,'konstantine','classic']]) {
      await page.setViewportSize(viewport)
      await button(page,'Ready').click()
      const idle = frame.locator(`.portrait-hud[data-portrait-id="${portrait}"]`)
      if (viewport===desktop) await leftSquare(idle)
      else assert.equal(await frame.count(),0)
      // Exercise a full-length walk on desktop and a short hop on mobile.
      await button(page,viewport===desktop ? 'Wallymart' : 'Dollarish').click()
      const review = page.getByRole('dialog',{name:'Travel review'})
      await review.getByRole('radio',{name:'Walk',exact:true}).check()
      await button(review,'Confirm trip').click()
      const walk = `[data-travel-cameo][data-mode="walk"][data-outfit="threads-casual"] .travel-moving [data-sheet="${sheet}"] img[data-portrait-id="${portrait}"]`
      const transit = page.locator('.transit')
      await (viewport===desktop ? frame : transit).locator(walk).waitFor()
      assert.equal(await page.locator('[data-travel-cameo]').count(),1)
      if (viewport===desktop) {
        await leftSquare(frame)
        assert.equal(await frame.locator('.portrait-hud').count(),0)
        await frame.getByText('Walk',{exact:true}).waitFor()
        await tripControlsClearOfMap(page)
        if (version===releases[0]) {
          await page.setViewportSize(mobile)
          await transit.locator(walk).waitFor()
          assert.equal(await page.locator('[data-travel-cameo]').count(),1)
          assert.equal(await frame.count(),0)
          await page.setViewportSize(desktop)
          await frame.locator(walk).waitFor()
          assert.equal(await page.locator('[data-travel-cameo]').count(),1)
        }
      }
      await button(page,'Interrupt trip').click()
      await page.locator('[data-travel-cameo]').waitFor({state:'detached'})
      if (viewport === desktop) {
        await leftSquare(idle)
        await button(page,'End Week').click()
        await button(page,'Ready').waitFor()
        assert.equal(await page.locator('.private,[data-travel-cameo]').count(),0)
      }
    }
  } finally {await browser.close()}
})

async function checkStride(page,card,lift) {
  const frame = card.locator('[data-travel-cameo]')
  const box = await frame.boundingBox()
  assert.equal(box.width>=220 ? 2 : 1,lift)
  await frame.locator('img').evaluate(img=>img.decode())
  const arms = []
  let baseline,face
  for (const phase of [0,28,50,78]) {
    const pose = await frame.evaluate((el,t)=>{
      const rect = selector=>el.querySelector(selector).getBoundingClientRect().toJSON()
      const person = el.querySelector('.cam-person')
      const outfit = el.querySelector('.cam-outfit')
      const cycles = [...person.getAnimations(),...outfit.getAnimations()]
      const durations = cycles.map(cycle=>cycle.effect.getTiming().duration)
      for (const cycle of cycles) {
        cycle.pause()
        // Sample immediately inside each step to avoid boundary rounding.
        cycle.currentTime = durations[0]*t/100 + .1
      }
      return {durations,body:rect('.cam-person'),head:rect('.travel-head'),neck:rect('.cam-neck')}
    },phase)
    assert.equal(pose.durations.length,2)
    assert.equal(pose.durations[0],pose.durations[1])
    baseline ??= pose
    const dy = phase===28 || phase===78 ? lift : 0
    for (const part of ['body','head','neck']) {
      assert.equal(baseline[part].y-pose[part].y,dy,part+' lift at '+phase+'%')
      assert.equal(pose[part].x,baseline[part].x)
      assert.equal(pose[part].height,baseline[part].height)
    }
    // Only compare the opaque eyes and nose. The gradient behind the hair stays fixed.
    const {head} = baseline
    const pixels = await page.screenshot({clip:{
      x:Math.round(box.x+box.width/2-head.width*.09),y:Math.round(head.y+head.height*.32)-dy,
      width:Math.floor(head.width*.18),height:Math.floor(head.height*.16),
    }})
    face ??= pixels
    assert(face.equals(pixels),'Face resampled at '+phase+'%')
    arms.push((await page.screenshot({clip:{
      x:Math.ceil(box.x+box.width*.08),width:Math.floor(box.width*.84),
      y:Math.ceil(box.y+box.height*.72)-dy,height:Math.floor(box.height*.23),
    }})).toString('base64'))
  }
  assert.equal(new Set(arms).size,3)
  assert(arms[1]===arms[3],'Neutral arm pose must repeat at both lifts')
}

test('six TV seats fit beside the roster, including a paused trip and the shortest trip',async()=>{
  const browser = await openBrowser()
  try {
    const tv = await browser.newPage({viewport:desktop})
    const room = travelRoom()
    const view = snapshot(room,{role:'display'},start)
    const ids = ['blue-hoodie','lei','mason','konstantine','yullia','cali']
    const modes = ['bike','scooter','walk','chauffeur','rideshare','walk']
    view.capacity = 6
    view.game.seats = ids.map((portrait,index)=>{
      const id = index+1
      const name = 'Traveler Number '+id
      view.travelLooks[id] = {mode:modes[index],outfit:id===6 ? 'empty' : 'threads-business'}
      const seat = structuredClone(view.game.seats[0])
      if (id===2) seat.trip.endsAt = start+420
      if (id===4) seat.trip.hold = {pausedAt:start+10}
      return {...seat,name,id,portrait}
    })
    view.seats = view.game.seats.map(({id,name,portrait})=>({id,name,portrait,presence:'connected'}))
    await tv.route('**/api/display',route=>route.fulfill({json:{snapshot:view}}))
    await tv.goto(new URL('/display',entry).href)
    const cameras = tv.locator('.cam-card')
    await cameras.nth(5).waitFor({timeout:5000})
    assert.equal(await cameras.locator('.cam-window').count(),2)
    const carWindow = mode=>cameras.locator(`[data-mode="${mode}"] .cam-window`).evaluate(el=>getComputedStyle(el).backgroundPositionY)
    assert.notEqual(await carWindow('rideshare'),await carWindow('chauffeur'),'Each car uses its own window artwork')
    await cameras.nth(4).getByText('Rideshare',{exact:true}).waitFor()
    assert.deepEqual(await cameras.locator('.cam-person').evaluateAll(people=>people.map(person=>[
      person.querySelector('img').dataset.portraitId,person.dataset.sheet,
    ])),ids.map((id,i)=>[id,['classic','blouses','casual','classic','blouses','barrel'][i]]))
    assert.equal(await cameras.nth(5).locator('[data-sheet="barrel"]').count(),1)
    assert.equal(await cameras.nth(5).locator('.cam-outfit').count(),1)
    const sheets = await cameras.locator('.cam-outfit,.cam-window').evaluateAll(async sprites=>{
      const sources = new Set(sprites.map(sprite=>getComputedStyle(sprite).backgroundImage.slice(5,-2)))
      return Promise.all([...sources].map(async source=>{
        const image = new Image()
        image.src = source
        await image.decode()
        return image.naturalWidth
      }))
    })
    assert.equal(sheets.length,5)
    assert(sheets.every(width=>width>=1024))
    await checkStride(tv,cameras.nth(2),1)
    await checkStride(tv,cameras.nth(5),1)
    const vehicles = cameras.locator('[data-mode]:not([data-mode="walk"]) .cam-person')
    assert.deepEqual(await vehicles.evaluateAll(nodes=>nodes.map(el=>el.getAnimations().length)),[0,0,0,0])
    assert.equal(await cameras.locator('.travel-moving').count(),4)
    assert.match(await cameras.nth(3).textContent(),/Paused/)
    assert.equal(await cameras.nth(1).locator('.travel-moving').count(),0)
    for (const viewport of [desktop,{width:1920,height:1080},{width:844,height:390},mobile]) {
      await tv.setViewportSize(viewport)
      const roster = await tv.locator('.host-info').boundingBox()
      const barrel = await cameras.nth(5).locator('.cam-outfit').boundingBox()
      assert(Math.abs(barrel.width-barrel.height)<1,'Barrel stretched to fit the portrait')
      const rects = await cameras.evaluateAll(cards=>cards.map(card=>card.getBoundingClientRect().toJSON()))
      for (const rect of rects) {
        assert(rect.width>50 && rect.x>=0 && rect.right<=viewport.width && rect.top>=0 && rect.bottom<=viewport.height)
        assert(rect.right<=roster.x || rect.bottom<=roster.y,JSON.stringify({viewport,rect,roster}))
      }
    }
  } finally {await browser.close()}
})


const lan = process.env.FASTLANE_LAN_URL
for (const {viewport,map,destination} of [
  {viewport:desktop,map:'west',destination:'West End Park'},
  {viewport:{width:1280,height:800},map:'city',destination:'Wallymart'},
]) test('live turn TV keeps the left portrait through travel to '+destination+' and clears it at handoff', {skip:!lan,timeout:35000},async()=>{
  const browser = await openBrowser()
  try {
    const baseURL = new URL(lan).origin
    const options = {baseURL,ignoreHTTPSErrors:true}
    const tv = await browser.newPage({...options,viewport})
    const phone = await browser.newPage({...options,viewport:mobile,hasTouch:true,isMobile:true})
    const guest = await browser.newPage(options)
    for (const page of [tv,phone,guest]) page.setDefaultTimeout(7000)
    async function post(page,path,data) {
      const res = await page.request.post('/api/'+path,{headers:{Origin:baseURL},data})
      assert(res.ok(),path)
      return res.json()
    }
    const {snapshot:{code}} = await post(tv,'rooms',{mode:'turn-cast',capacity:2,gameVersion:'2.4',seed:42})
    for (const [page,name,portrait] of [[phone,'Cedar','yullia'],[guest,'Maple','konstantine']]) {
      if (page===guest) {
        const duplicate = await guest.request.post('/api/join',{headers:{Origin:baseURL},data:{name,code,portrait:'yullia'}})
        assert.equal(duplicate.status(),409)
        assert.match(await duplicate.text(),/portrait has become unavailable/)
      }
      await post(page,'join',{name,code,portrait})
      await page.goto('/network')
      await page.getByText('Waiting for host to start',{exact:true}).waitFor()
      const {snapshot:restored} = await (await page.request.get('/api/session')).json()
      assert.equal(restored.seats.find(seat=>seat.id===restored.seat).portrait,portrait)
    }
    await post(tv,'host/display',{code})
    await tv.goto('/display')
    await post(tv,'host/start',{code})
    await button(phone,'End Week').waitFor()
    const mirror = tv.frameLocator('iframe[data-turn-cast][data-tv-projection]')
    const portrait = id=>mirror.locator(`#board[data-tv-portrait] > .hud .who .portrait-hud[data-portrait-id="${id}"]`)
    await tv.locator('.room-roster').waitFor()
    await mirror.locator('.map-frame[data-map="west"]').waitFor()
    const idle = await leftSquare(portrait('yullia'))
    assert(!await tv.getByText('Loading room...',{exact:true}).count())
    if (map==='city') {
      // The roster leaves a narrower stage on 16:10 TVs. Switching maps must keep the column.
      await button(phone,'Show City Map').tap()
      await mirror.locator('.map-frame[data-map="city"]').waitFor()
      assert.deepEqual(await leftSquare(portrait('yullia')),idle)
    }
    await button(phone,destination).tap()
    await mirror.getByRole('dialog',{name:'Travel review'}).waitFor()
    await button(phone,'Confirm trip').tap()
    const traveler = '[data-travel-cameo] [data-sheet="blouses"] img[data-portrait-id="yullia"]'
    const dock = tv.locator('.travel-strip[data-docked] .cam-card')
    await Promise.all([phone.locator('.transit '+traveler).waitFor({timeout:2000}),
      dock.locator(traveler).waitFor({timeout:2000})])
    await mirror.locator('.transit').waitFor()
    assert(await mirror.locator(`.map-frame[data-map="${map}"]`).isVisible())
    assert(await mirror.locator('.map-shell .map-clocks').isVisible())
    await tripControlsClearOfMap(mirror)
    await holdLegacyRedirect(phone,'poutine')
    await dock.getByText('Paused',{exact:true}).waitFor()
    assert.equal(await dock.locator('.travel-moving').count(),0)
    assert.equal(await tv.locator('[data-travel-cameo]').count(),1)
    assert.equal(await mirror.locator('[data-travel-cameo]').count(),0)
    const camera = await leftSquare(dock)
    for (const key of ['x','y','width','height']) assert(Math.abs(camera[key]-idle[key])<=1,'TV portrait and camera align on '+key)
    await tv.setViewportSize({width:844,height:390})
    await tv.locator('.travel-strip:not([data-docked]) '+traveler).waitFor()
    assert.equal(await tv.locator('[data-travel-cameo]').count(),1)
    await tv.setViewportSize(viewport)
    await dock.getByText('Paused',{exact:true}).waitFor()
    await button(phone,'Cancel redirect').tap()
    await dock.getByText('Walk',{exact:true}).waitFor()
    await tv.locator('.travel-strip').waitFor({state:'detached',timeout:10000})
    await mirror.locator('.venue').waitFor()
    assert.deepEqual(await leftSquare(portrait('yullia')),idle)
    await button(phone,'Close venue').tap()
    await button(phone,'End Week').tap()
    await closeWeeklyUpdates(guest)
    await button(guest,'End Week').waitFor()
    await leftSquare(portrait('konstantine'))
    assert.equal(await portrait('yullia').count(),0)
  } finally {await browser.close()}
})
