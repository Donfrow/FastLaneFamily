import assert from 'node:assert/strict'
import test from 'node:test'
import {apply,beginWeek,createMatch,jobs,projectPlayer,projectPublic,quoteTravel} from '../../packages/game-core/index.ts'
import courses from '../../packages/game-core/education-data.json' with {type:'json'}
import frozen from './v1-registry.json' with {type:'json'}

const president = 'bank:president'

test('the full Bank promotion ladder retains the frozen wages, tiers, experience and course gates', () => {
  const bank = frozen.jobs.filter(job=>job.venue === 'bank')
  assert.deepEqual(bank.map(job=>job.id),['bank:queue','bank:accounts','bank:supervisor','bank:manager',
    'bank:finance-manager','bank:cfo',president])
  for (const job of bank) {
    const live = jobs[job.id]
    assert(live,job.id)
    assert.deepEqual([live.title,live.tier,live.hourly,live.requires,live.chauffeur],
      [job.title,job.tier,job.hourlyCents,job.requires,job.chauffeur],job.id)
  }
})

test('an approved President receives score and free chauffeur travel until attendance dismissal restores paid fallback', () => {
  let state = beginWeek(createMatch({names:['Candidate','Neighbor'],mode:'simultaneous',
    seed:1,startingCash:400000,careerTime:'standard'}))
  let serial = 0
  const player = (seat = 1) => projectPlayer(state,seat)
  function send(action,{seat = 1,now = 0} = {}) {
    const command = {id:'president-' + ++serial,seat,week:state.week,quoteVersion:player(seat).version,...action}
    const result = apply(state,command,now)
    assert(result.receipt.ok,result.receipt.message)
    assert.deepEqual(apply(result.state,command,now),result)
    state = result.state
    return result.receipt
  }
  function nextWeek() {
    send({type:'endWeek'})
    send({type:'endWeek'},{seat:2})
    state = beginWeek(JSON.parse(JSON.stringify(state)))
  }
  function travel(destination,mode,seat = 1) {
    const quote = quoteTravel(state,seat,destination,mode)
    assert(quote?.arrives && quote.affordable)
    const before = player(seat)
    send({type:'travel',destination,mode,quoteVersion:quote.version},{seat})
    const {id,endsAt} = player(seat).trip
    assert.equal(player(seat).cash,before.cash)
    const receipt = send({type:'finishTravel',tripId:id},{seat,now:endsAt})
    assert.deepEqual([receipt.arrived,receipt.amount],[destination,quote.fare])
    assert.deepEqual([before.cash-player(seat).cash,before.minutes-player(seat).minutes],[quote.fare,quote.minutes])
    return quote
  }

  nextWeek()
  assert.equal(state.week,2)
  // These prior completions and experience rows position both candidates at the qualification boundary.
  // The actual office filing, senior review, employment grant, chauffeur rides and dismissal all run through commands.
  const management = courses.courses.filter(course=>course.track === 'management')
  const approvedCourses = ['book-accounting','book-logistics','course-leadership','course-project-management',
    'course-operations','course-budgeting'].map(id=>management.find(course=>course.id === id))
  for (const [index,seat] of state.seats.entries()) {
    seat.education.levels = Object.fromEntries(approvedCourses.slice(0,6-index).map(({id,levels})=>[id,levels]))
    seat.workHistory = [{job:'bank:cfo',week:1,minutes:3600-index*30,paid:210000-index*1750}]
  }
  const offers = [1,2].map(seat => {
    travel('employment','walk',seat)
    const offer = player(seat).career.offers.find(job=>job.id === president)
    assert(offer.available)
    return offer
  })
  assert.deepEqual(offers.map(offer=>offer.education),[
    [{line:'Management 6/6',met:true}],[{line:'Management 5/6',met:false}],
  ])
  assert.deepEqual(offers.map(offer=>offer.experience),[
    [{line:'Senior Leadership 60/60 h',met:true}],[{line:'Senior Leadership 59.5/60 h',met:false}],
  ])
  function submitApplication(seat) {
    const receipt = send({type:'applyJob',job:president,vacancyVersion:offers[seat-1].version},{seat})
    assert.match(receipt.message,/review your application next week/)
    assert.equal(player(seat).job,'poutine:crew')
  }
  const beforeApplications = structuredClone(state)
  submitApplication(2)
  nextWeek()
  assert(player(2).employmentNotices.some(notice=>notice.job === president && notice.kind === 'declined' &&
    /Education requirements unmet.*Not enough experience/.test(notice.message)),JSON.stringify(player(2).employmentNotices))
  state = beforeApplications
  submitApplication(1)
  nextWeek()
  assert.equal(state.week,3)
  assert.equal(player().job,president)
  assert.deepEqual([player().career.score,player().scores.current.career],[100,100])
  assert(player().employmentNotices.some(notice=>notice.job === president && notice.kind === 'hired'))
  assert.equal(player(2).transport.chauffeur.complimentary,false)
  const {cash} = player()
  const benefit = player().transport.chauffeur
  assert.deepEqual([benefit.complimentary,benefit.active,benefit.price],[true,true,0])
  assert.equal(send({type:'hireChauffeur',remember:true}).amount,0)
  assert.equal(player().cash,cash)
  const ride = travel('bank','chauffeur')
  assert.deepEqual([ride.mode,ride.fare,player().ledger.fares],['chauffeur',0,0])
  assert.equal(player().ledger.chauffeurFees,undefined)

  while (state.week < 7) nextWeek()
  assert.equal(player().job,president)
  assert(player().employmentNotices.some(notice=>notice.kind === 'attendance-warning' && notice.job === president &&
    notice.worked === 0 && notice.required === 480 && notice.reviewWeek === 10))
  while (state.week < 11) nextWeek()
  assert.equal(player().job,'unemployed')
  assert.deepEqual([player().career.score,player().scores.current.career],[0,0])
  assert(player().employmentNotices.some(notice=>notice.kind === 'dismissed' && notice.job === president))
  assert.equal(player().transport.preferred,'chauffeur')
  assert.deepEqual([player().transport.chauffeur.complimentary,player().transport.chauffeur.active,
    player().transport.chauffeur.price,player().chauffeurUnavailable],[false,false,150000,true])
  assert.equal(player().ledger.fares,0)
  const fallback = quoteTravel(state,1,'bank','rideshare')
  assert.equal(fallback.affordable,true)
  const paid = travel('bank','chauffeur')
  assert.deepEqual([paid.mode,paid.fare,player().ledger.fares],['rideshare',fallback.fare,fallback.fare])
  assert(fallback.fare > 0)
  assert.equal(player().ledger.chauffeurFees,undefined)
  assert.doesNotMatch(JSON.stringify(projectPublic(state)),/President|chauffeurUnavailable|career|attendance/)
})
