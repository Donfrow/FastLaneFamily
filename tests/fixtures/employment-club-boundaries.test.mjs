import assert from 'node:assert/strict'
import test from 'node:test'
import {runClubAction} from '../../packages/game-core/club.ts'
import {apply,beginWeek,createMatch,officeMinutes,projectPlayer,projectPublic,quoteTravel} from '../../packages/game-core/index.ts'

function fixture(seed,options = {}) {
  let state = beginWeek(createMatch({names:['Worker','Neighbor'],mode:'simultaneous',seed,startingCash:500000,...options}))
  let serial = 0
  function send(action,{seat = 1,now = 0,ok = true} = {}) {
    const command = {id:'employment-club-' + ++serial,seat,week:state.week,
      quoteVersion:state.seats[seat-1].version,...action}
    const result = apply(state,command,now)
    assert.equal(result.receipt.ok,ok,result.receipt.message)
    if (ok) assert.deepEqual(apply(result.state,command,now),result)
    else assert.equal(result.state,state)
    state = result.state
    return result.receipt
  }
  return {
    send,
    get state() { return state },
    get owner() { return state.seats[0] },
    player() { return projectPlayer(state,1) },
    at(venue) { this.owner.location = venue },
    assign(role,venue) { this.owner.job = role; this.at(venue) },
    nextWeek() {
      send({type:'endWeek'})
      send({type:'endWeek'},{seat:2})
      state = beginWeek(JSON.parse(JSON.stringify(state)))
    },
    travel(destination) {
      const quote = quoteTravel(state,1,destination,'walk')
      assert(quote?.arrives && !quote.blocked)
      send({type:'travel',destination,mode:'walk',quoteVersion:quote.version})
      const {id,endsAt} = this.player().trip
      assert.equal(send({type:'finishTravel',tripId:id},{now:endsAt}).arrived,destination)
    },
    coatOffer() {
      return this.player().career.offers.find(offer=>offer.id === 'bare:coat')
    },
    audition() {
      const offer = this.coatOffer()
      assert(offer.available)
      return send({type:'applyJob',job:offer.id,vacancyVersion:offer.version})
    },
  }
}

test('V2.4 raises follow the market once, survive lower offers and reset on hire',()=>{
  const game = fixture(42,{marketWages:true,economyVersion:2})
  const ask = (job=game.owner.job,options) => game.send({type:'applyJob',job,
    vacancyVersion:game.player().career.offers.find(item=>item.id===job)?.version ?? 0},options)
  const original = game.player().career.hourly
  const minutes = game.owner.minutes
  game.state.town.events.market = {percent:20}
  assert.match(ask(undefined,{ok:false}).message,/Employment Office/)
  game.at('employment')
  assert.equal(game.player().career.hourly,original)
  assert.equal(ask().raised,true)
  assert.equal(game.owner.minutes,minutes-officeMinutes)
  const raised = Math.round(original*1.2)
  assert.equal(game.player().career.hourly,raised)
  assert.equal(ask().raised,false)
  game.state.town.events.market = {percent:-10}
  assert.match(ask().message,/lucky/)
  assert.equal(game.owner.minutes,minutes-3*officeMinutes)
  assert.equal(projectPlayer(JSON.parse(JSON.stringify(game.state)),1).career.hourly,raised)
  game.at('poutine')
  assert.equal(game.send({type:'work'}).amount,8*raised)
  game.at('employment')
  const folder = game.player().career.offers.find(item=>item.id==='box-factory:folder')
  assert(ask(folder.id).hired)
  game.state.town.events.market = null
  assert.equal(game.player().career.hourly,folder.hourly)
  assert(ask().raised)
  assert.equal(projectPlayer(game.state,2).career.hourly,original)
})

test('V2.4 raises require an office visit and carry over the same time as applying',()=>{
  const game = fixture(42,{marketWages:true,economyVersion:2})
  game.at('best')
  game.send({type:'buyPhone',itemId:'fewster-smart'})
  game.at('library')
  const {job,minutes,career,hiring} = game.player()
  assert.deepEqual(hiring.jobs,[])
  const vacancyVersion = 1
  game.state.town.events.market = {percent:20}
  for (const channel of ['phone','computer']) {
    assert.equal(hiring.access[channel],false)
    const receipt = game.send({type:'fileJobApplication',job,channel,vacancyVersion},{ok:false})
    assert.match(receipt.message,/Employment Office/)
  }
  assert.equal(game.player().career.hourly,career.hourly)
  assert.equal(game.owner.minutes,minutes)
  game.at('employment')
  game.owner.minutes = 30
  const request = {type:'applyJob',job,vacancyVersion}
  const receipt = game.send(request)
  assert(receipt.raised && receipt.exhausted)
  assert.equal(game.owner.actionCarryover,officeMinutes-30)
  assert.match(game.send(request,{ok:false}).message,/No time left/)
})

test('only the strongest work outfit wears each week and losing it closes a senior shift', () => {
  const game = fixture(1)
  const clothes = () => game.player().retail.clothes.map(({id,copies,active,maxJobTier})=>[id,copies,active,maxJobTier])
  function seniorShift(allowed) {
    game.assign('bank:finance-manager','bank')
    const {cash,minutes} = game.player()
    const receipt = game.send({type:'work'},{ok:allowed})
    if (allowed) assert.equal(receipt.amount,23200)
    else assert.match(receipt.message,/suitable work clothes/)
    assert.deepEqual([game.owner.cash-cash,minutes-game.owner.minutes],allowed ? [23200,480] : [0,0])
  }
  function entryShift() {
    game.assign('poutine:crew','poutine')
    assert.equal(game.send({type:'work'}).amount,9000)
  }

  seniorShift(false)
  entryShift()
  game.at('threads')
  assert.equal(game.send({type:'buy',item:'threads-dress'}).amount,6000)
  seniorShift(false)
  game.at('threads')
  assert.equal(game.send({type:'buy',item:'threads-business'}).amount,14000)
  assert.deepEqual(clothes(),[
    ['threads-casual',[6],false,3], ['threads-dress',[7],false,6], ['threads-business',[9],true,10],
  ])
  seniorShift(true)
  for (let week = 2; week <= 9; week++) {
    game.nextWeek()
    assert.equal(game.state.week,week)
    assert.deepEqual(clothes().map(row=>row[1]),[[6],[7],[10-week]])
  }
  seniorShift(true)
  entryShift()
  assert.deepEqual(clothes()[2].slice(1),[[1],true,10])
  game.nextWeek()
  assert.deepEqual(clothes(),[
    ['threads-casual',[6],false,3], ['threads-dress',[7],true,6], ['threads-business',[],false,10],
  ])
  assert(game.player().retail.notices.some(notice=>/Business Suit.*wore out/i.test(notice)))
  seniorShift(false)
  entryShift()
  game.nextWeek()
  assert.deepEqual(clothes().map(row=>row[1]),[[6],[6],[]])
})

test('Coat Check auditions distinguish exact experience, a denied waiver and an allowed waiver', () => {
  const qualified = fixture(1)
  qualified.assign('dollar:stock','dollar')
  assert.equal(qualified.send({type:'work'}).amount,7200)
  qualified.at('employment')
  const experienced = qualified.coatOffer().club
  assert.deepEqual([experienced.experience.hours,experienced.experience.required,experienced.experience.met,experienced.possibleWaiver],[8,8,true,false])
  const drawBefore = qualified.owner.randomDraw
  assert.equal(qualified.audition().hired,true)
  assert.equal(qualified.owner.randomDraw,drawBefore)
  assert.equal(qualified.owner.club?.coatOpening,undefined)
  qualified.at('bare')
  const {cash,minutes,happiness} = qualified.player()
  const shift = qualified.send({type:'workClub'})
  assert.match(shift.message,/Coat Check Attendant/)
  assert.equal(qualified.owner.cash-cash,shift.amount)
  assert.deepEqual([minutes-qualified.owner.minutes,happiness-qualified.owner.happiness],[480,1])
  const {tips} = qualified.player().club.stats
  assert(tips >= 375)
  assert.equal(shift.amount,7000+tips)
  assert.equal(projectPlayer(qualified.state,2).club,null)
  assert.doesNotMatch(JSON.stringify(projectPublic(qualified.state)),/Coat Check Attendant|coatOpening|averageHourlyTips/)
  qualified.send({type:'endWeek'})
  assert.deepEqual(qualified.player().recap.clubWork,
    {roles:{'bare:coat':480},tips,fatigueMinutes:60,dismissals:[]})

  const denied = fixture(1)
  denied.at('employment')
  const conditional = denied.coatOffer().club
  assert.deepEqual([conditional.experience.hours,conditional.possibleWaiver,conditional.waiverChance],[0,true,.25])
  const before = denied.owner.minutes
  assert.match(denied.audition().message,/No hiring exception this week/)
  assert.deepEqual([denied.owner.randomDraw,before-denied.owner.minutes],[1,120])
  assert.deepEqual(denied.owner.club.coatOpening,{week:1,allowed:false})
  assert.equal(denied.coatOffer().club.possibleWaiver,false)
  assert.match(denied.audition().message,/Not enough Retail experience/)
  assert.deepEqual([denied.owner.randomDraw,before-denied.owner.minutes],[1,240])
  denied.nextWeek()
  denied.at('employment')
  assert.equal(denied.coatOffer().club.possibleWaiver,true)

  const waived = fixture(2)
  waived.at('employment')
  assert.equal(waived.audition().hired,true)
  assert.deepEqual(waived.owner.club.coatOpening,{week:1,allowed:true})
})

test('a paid visit lasts until departure and Auto or a manual costume changes a real shift tip', () => {
  const game = fixture(2)
  game.owner.health = 100
  game.owner.happiness = 70
  game.at('employment')
  const dancer = game.player().career.offers.find(offer=>offer.id === 'bare:dancer')
  assert.equal(game.send({type:'applyJob',job:dancer.id,vacancyVersion:dancer.version}).hired,true)
  game.at('threads')
  const modest = 'costume-sparkly-lumberjack'
  const strongest = 'costume-royal-flush'
  game.send({type:'buy',item:modest})
  game.send({type:'buy',item:strongest})

  game.at('bare')
  assert.match(game.send({type:'relaxAtClub'},{ok:false}).message,/Pay the \$5/)
  const {cash,minutes} = game.player()
  assert.equal(game.send({type:'payClubCover'}).amount,500)
  assert.equal(game.owner.minutes,minutes)
  assert.match(game.send({type:'payClubCover'},{ok:false}).message,/already paid|paid for this visit/i)
  assert.equal(game.send({type:'relaxAtClub'}).amount,1000)
  assert.deepEqual([cash-game.owner.cash,minutes-game.owner.minutes,game.owner.happiness],[1500,480,78])
  assert.equal(game.player().club.work.averageHourlyTips,508)
  game.send({type:'closeVenue'})
  assert.equal(game.player().club.cover.paid,true)

  const departure = quoteTravel(game.state,1,'poutine','walk')
  assert(departure?.arrives && !departure.blocked)
  const beforeInterrupt = [game.owner.cash,game.owner.minutes]
  game.send({type:'travel',destination:'poutine',mode:'walk',quoteVersion:departure.version})
  const {id,startedAt} = game.player().trip
  assert.equal(game.send({type:'interruptTravel',tripId:id},{now:startedAt}).amount,0)
  assert.deepEqual([game.owner.cash,game.owner.minutes],beforeInterrupt)
  assert.equal(game.owner.location,'bare')
  assert.equal(game.player().club.cover.paid,true)

  game.travel(game.owner.home)
  game.send({type:'chooseCostume',item:modest})
  assert.equal(game.player().retail.costumeChoice,modest)
  game.travel('bare')
  assert.equal(game.player().club.cover.paid,false)
  assert.equal(game.player().club.cover.price,500)
  assert.match(game.send({type:'relaxAtClub'},{ok:false}).message,/Pay the \$5/)
  assert.equal(game.send({type:'payClubCover'}).amount,500)
  assert.equal(game.player().club.work.averageHourlyTips,392)
  const beforeShift = structuredClone(game.state)
  const cashBeforeShift = game.owner.cash
  const actual = game.send({type:'workClub'})
  const manualTips = game.player().club.stats.tips
  assert.equal(manualTips,2526)
  assert.equal(actual.amount,11200+manualTips)
  assert.equal(game.owner.cash-cashBeforeShift,actual.amount)

  // Replay the same seeded point with automatic selection, isolating the costume's effect on the tip draw.
  beforeShift.seats[0].retail.costumeChoice = 'auto'
  assert.equal(projectPlayer(beforeShift,1).club.work.averageHourlyTips,508)
  const automatic = apply(beforeShift,{id:'auto-shift',seat:1,week:beforeShift.week,type:'workClub',
    quoteVersion:beforeShift.seats[0].version},0)
  assert(automatic.receipt.ok,automatic.receipt.message)
  assert.equal(projectPlayer(automatic.state,1).club.stats.tips,3270)
  assert.equal(automatic.receipt.amount,14470)
  assert.equal(automatic.state.seats[0].randomDraw,game.owner.randomDraw)
})

test('a final 90-minute stage shift scales tips and attendance, and only its committed work carries fatigue', () => {
  const stage = fixture(2)
  stage.at('employment')
  const job = stage.player().career.offers.find(offer=>offer.id === 'bare:dancer')
  assert(stage.send({type:'applyJob',job:job.id,vacancyVersion:job.version}).hired)
  stage.at('bare')
  stage.owner.health = 100
  stage.owner.happiness = 70
  stage.owner.ledger.meals = [0]
  stage.owner.minutes = 90
  const before = stage.player()
  assert.equal(before.club.work.minutes,90)
  assert.equal(before.club.work.averageHourlyTips,350)
  assert.equal(before.club.roles,undefined)
  assert.equal(before.club.stats,undefined)

  const full = structuredClone(stage.state)
  full.seats[0].minutes = 480
  const fullShift = apply(full,{type:'workClub',id:'full-control',week:1,seat:1,quoteVersion:before.version},0)
  assert(fullShift.receipt.ok)
  const fullTips = projectPlayer(fullShift.state,1).club.stats.tips
  assert(fullTips > 0)

  const shortShift = stage.send({type:'workClub',allWeek:true})
  const short = stage.player()
  const shortTips = short.club.stats.tips
  assert(Math.abs(shortTips - fullTips*90/480) < 1)
  assert.equal(shortShift.exhausted,true)
  assert.equal(shortShift.amount,2100+shortTips)
  assert.deepEqual([short.cash-before.cash,short.minutes,short.ledger.minutesWorked],[shortShift.amount,0,90])
  assert.deepEqual(short.club.stats.work,{'bare:dancer':90})
  assert.equal(short.happiness,69.4)
  assert.match(stage.send({type:'workClub',allWeek:true},{ok:false}).message,/No time left/)

  const ordinary = fixture(2)
  ordinary.assign('poutine:crew','poutine')
  ordinary.owner.ledger.meals = [0]
  ordinary.owner.minutes = 90
  const ordinaryShift = ordinary.send({type:'work'})
  assert.deepEqual([ordinaryShift.amount,ordinary.player().ledger.minutesWorked,ordinary.player().ledger.tips],[1688,90,undefined])

  stage.nextWeek()
  ordinary.nextWeek()
  const recap = stage.player().recap
  assert.deepEqual(recap.clubWork,{roles:{'bare:dancer':90},tips:shortTips,fatigueMinutes:18,dismissals:[]})
  assert.deepEqual(stage.player().turnStartHours.losses,[{reason:'while recovering from late shifts last week',minutes:18}])
  assert.equal(stage.player().minutes,3582)
  assert.equal(ordinary.player().recap.clubWork,undefined)
  assert.equal(ordinary.player().minutes,3600)
})

test('short shifts and work for week pay only actual minutes and never borrow from next week',()=>{
  for (const type of ['work','workForWeek']) for (const minutes of [1,23,30,479,480,481,503]) {
    const game = fixture(2)
    game.assign('poutine:crew','poutine')
    game.owner.ledger.meals = [0]
    game.owner.minutes = minutes
    const paid = type === 'work' ? Math.min(480,minutes) : minutes
    const expected = Math.round(game.player().career.hourly*paid/60)
    assert.equal(game.send({type}).amount,expected)
    assert.equal(game.player().ledger.minutesWorked,paid)
    assert.equal(game.player().minutes,minutes-paid)
    assert.equal(game.owner.actionCarryover ?? 0,0)
    game.nextWeek()
    assert.equal(game.player().minutes,3600)
  }
})

test('Big Wheel is available through the Employment Office at the plant manager pay scale',()=>{
  const game = fixture(42)
  game.at('employment')
  const offers = game.player().career.offers
  const manager = offers.find(row=>row.id === 'box-factory:plant-manager')
  const wheel = offers.find(row=>row.id === 'cracker-factory:big-wheel')
  assert.equal(wheel.title,'Big Wheel')
  assert.equal(wheel.hourly,manager.hourly)
  assert.equal(wheel.tier,manager.tier)
})

test('club tips accumulate on every shift, including partial shifts and unusually generous crowds', () => {
  const game = fixture(2)
  game.assign('bare:dancer','bare')
  game.owner.retail.clothes['threads-business'] = [7]
  game.owner.health = 100
  game.owner.minutes = 1200
  const result = runClubAction(game.owner,{type:'workClub',allWeek:true},1,()=>0.999)
  assert(result.ok,result.reason)
  assert.deepEqual(result.worked.map(shift=>shift.minutes),[480,480,240])
  const [first,second,last] = result.worked
  assert(first.tips > 5600)
  assert.equal(first.tips,second.tips)
  assert(Math.abs(first.tips - last.tips*2) <= 1)
  assert.equal(game.owner.club.ledger.tips,first.tips+second.tips+last.tips)
  game.owner.minutes = 60
  const endpoint = runClubAction(game.owner,{type:'workClub'},1,()=>1)
  assert(endpoint.ok && Number.isSafeInteger(endpoint.tips))
})

test('a full-health dancer averages $3.50 in tips per hour over evenly sampled crowds', () => {
  const game = fixture(2)
  game.assign('bare:dancer','bare')
  game.owner.retail.clothes['threads-business'] = [7]
  game.owner.health = 100
  const count = 1000
  for (let i=0; i<count; i++) {
    game.owner.minutes = 60
    const result = runClubAction(game.owner,{type:'workClub'},1,()=>(i+0.5)/count)
    assert(result.ok,result.reason)
  }
  assert.equal(Math.round(game.owner.club.ledger.tips/count),350)
})
