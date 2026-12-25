import {hiringRules} from '../../packages/game-core/hiring.ts'
import assert from 'node:assert/strict'
import test from 'node:test'
import {apply, beginWeek, createMatch, projectPlayer, projectPublic} from '../../packages/game-core/index.ts'
import courseData from '../../packages/game-core/education-data.json' with {type:'json'}

test('career plans are private, versioned and saved or cleared only at their respective venues', () => {
  let state = beginWeek(createMatch({names:['Avery','Sam'],mode:'simultaneous'}))
  const [seat] = state.seats
  seat.location = 'employment'
  const initial = projectPlayer(state,1)
  const initialPublic = projectPublic(state)
  const command = (job,id,quoteVersion = projectPlayer(state,1).version) => ({type:'careerPlan',seat:1,week:state.week,job,id,quoteVersion})
  const selected = command('techno:junior','first-plan')
  const result = apply(state,selected,0)
  assert(result.receipt.ok,result.receipt.message)
  state = result.state
  assert.deepEqual(apply(state,selected,0),result)
  assert.equal(apply(state,command('hospital:aide','stale-plan',initial.version),0).receipt.ok,false)
  assert.equal(apply(state,command('unemployed','invalid-plan'),0).receipt.ok,false)
  for (const job of ['box-factory:folder','box-factory:tape-operator']) {
    const refused = apply(state,command(job,'no-plan-'+job),0)
    assert.equal(refused.receipt.ok,false)
    assert.match(refused.receipt.message,/no education requirements/)
    assert.equal(projectPlayer(refused.state,1).career.planTarget.id,'techno:junior')
  }
  assert.equal(apply(state,command(null,'wrong-clear-venue'),0).receipt.ok,false)
  assert.deepEqual(projectPublic(state),initialPublic)
  assert.equal(projectPlayer(state,2).career.planTarget,undefined)
  const office = projectPlayer(state,1)
  assert.deepEqual(office.career.planTarget,{id:'techno:junior',title:'Junior Programmer',venue:'techno'})
  assert.equal(office.career.plan,undefined)
  assert.deepEqual([office.cash,office.minutes,office.ledger],[initial.cash,initial.minutes,initial.ledger])

  const replaced = apply(state,command('hospital:aide','replace-plan'),0)
  assert(replaced.receipt.ok,replaced.receipt.message)
  assert.equal(projectPlayer(replaced.state,1).career.planTarget.id,'hospital:aide')

  state = JSON.parse(JSON.stringify(state))
  state.seats[0].location = 'uni'
  const {plan} = projectPlayer(state,1).career
  assert.deepEqual(plan.required,[{id:'book-web',prerequisite:false},{id:'course-programming',prerequisite:false}])
  assert.deepEqual(plan.electives[0].recommended,['course-networks','course-data-structures'])
  assert.equal(plan.tuition,24000)
  assert.equal(plan.minutes,6720)
  assert.equal(apply(state,command('hospital:aide','wrong-plan-venue'),0).receipt.ok,false)
  const cleared = apply(state,command(null,'clear-plan'),0)
  assert(cleared.receipt.ok,cleared.receipt.message)
  assert.equal(projectPlayer(cleared.state,1).career.planTarget,undefined)
  assert.equal(projectPlayer(cleared.state,1).career.plan,undefined)
})

test('legacy plans without education gates are hidden while completed education plans remain available', () => {
  let state = beginWeek(createMatch({names:['Avery','Sam'],mode:'simultaneous'}))
  const [seat] = state.seats
  seat.careerPlanJob = 'box-factory:tape-operator'
  for (const location of ['uni','employment']) {
    seat.location = location
    const {planTarget,plan} = projectPlayer(state,1).career
    assert.equal(planTarget,undefined)
    assert.equal(plan,undefined)
  }

  seat.education.levels = Object.fromEntries(courseData.courses.map(course=>[course.id,course.levels]))
  const before = projectPlayer(state,1)
  const result = apply(state,{type:'careerPlan',id:'completed-plan',job:'techno:junior',seat:1,
    week:state.week,quoteVersion:before.version},0)
  assert(result.receipt.ok,result.receipt.message)
  state = result.state
  state.seats[0].location = 'uni'
  const {planTarget,plan} = projectPlayer(state,1).career
  assert.equal(planTarget.id,'techno:junior')
  assert.equal(plan.educationMet,true)
  assert.equal(plan.tuition,0)
  assert.equal(projectPlayer(state,2).career.planTarget,undefined)
})

test('career course groups account for prerequisites, degree credits, tuition, progress and books', () => {
  const state = beginWeek(createMatch({names:['Avery'],mode:'simultaneous',studyPercent:50,careerTime:'standard'}))
  const [seat] = state.seats
  seat.location = 'uni'
  seat.careerPlanJob = 'techno:junior'
  state.town.events.market = {percent:10}
  seat.education.levels['book-web'] = 1
  seat.retail.books.push('Web Development')
  seat.retail.weekly.coffeeCups = 1
  const {plan:progress} = projectPlayer(state,1).career
  assert.equal(progress.tuition,19800)
  assert.equal(progress.minutes,3000)

  seat.careerPlanJob = 'hospital:physician'
  const {plan:physician} = projectPlayer(state,1).career
  assert(physician.required.some(step => step.prerequisite))
  const requiredIds = physician.required.map(step => step.id)
  const groups = [...requiredIds,...physician.electives.flatMap(group => group.recommended)]
  assert.equal(groups.length,new Set(groups).size)
  assert(physician.experience.some(check => check.line.endsWith('0/50 h') && !check.met))
  const courses = projectPlayer(state,1).education.courses
  for (const step of physician.required) {
    const course = courses.find(candidate => candidate.id === step.id)
    assert(course.prerequisites.every(prerequisite => requiredIds.indexOf(prerequisite.id) < requiredIds.indexOf(step.id)))
  }

  seat.careerPlanJob = 'bank:finance-manager'
  const {plan:finance} = projectPlayer(state,1).career
  assert.equal(finance.degreeRequired,true)
  assert.equal(finance.degreeNeeded,4)
  assert.equal(new Set([...finance.required.map(step => step.id),...finance.degreeRecommended,
    ...finance.electives.flatMap(group => group.recommended)]).size,8)
  assert.equal(finance.degreeRecommended[0],'book-web')
  assert.equal(finance.tuition,7*6600)
})

test('retained remote hiring rules ? remote career planning reuses the listing access rules with zero fee or time', t => {
  t.mock.method(hiringRules,'remoteEnabled',()=>true)
  let state = beginWeek(createMatch({names:['Avery','Sam'],mode:'simultaneous'}))
  const plan = (id,channel,job = 'techno:junior') => apply(state,{
    type:'careerPlan',id,channel,job,seat:1,week:state.week,quoteVersion:projectPlayer(state,1).version,
  },0)
  assert.equal(plan('no-computer','computer').receipt.ok,false)
  assert.equal(plan('no-smartphone','phone').receipt.ok,false)
  state.seats[0].location = 'library'
  const noLibraryPlan = plan('no-library-plan','computer','box-factory:folder')
  assert.equal(noLibraryPlan.receipt.ok,false)
  assert.match(noLibraryPlan.receipt.message,/no education requirements/)
  const before = projectPlayer(state,1)
  const library = plan('library-plan','computer')
  assert(library.receipt.ok,library.receipt.message)
  state = library.state
  const saved = projectPlayer(state,1)
  assert.equal(saved.career.planTarget.id,'techno:junior')
  assert.equal(saved.cash,before.cash)
  assert.equal(saved.minutes,before.minutes)
  assert.equal(projectPlayer(state,2).career.planTarget,undefined)
  assert.doesNotMatch(JSON.stringify(projectPublic(state)),/planTarget|careerPlanJob|techno:junior/)
  state.seats[0].location = 'best'
  const purchase = apply(state,{type:'buyPhone',id:'phone-upgrade',itemId:'fewster-smart',seat:1,
    week:state.week,quoteVersion:projectPlayer(state,1).version},0)
  assert(purchase.receipt.ok,purchase.receipt.message)
  state = purchase.state
  const noPhonePlan = plan('no-phone-plan','phone','box-factory:tape-operator')
  assert.equal(noPhonePlan.receipt.ok,false)
  assert.match(noPhonePlan.receipt.message,/no education requirements/)
  const phone = plan('phone-plan','phone','hospital:aide')
  assert(phone.receipt.ok,phone.receipt.message)
  state = phone.state
  assert.equal(projectPlayer(state,1).career.planTarget.id,'hospital:aide')
  state.seats[0].delivery.phone.batteryDead = true
  assert.match(plan('dead-phone','phone').receipt.message,/battery/)
})

test('a local mid-match study-time change requotes both seats without altering tuition already paid or credits', () => {
  let state = createMatch({names:['Avery','Sam'],mode:'local',studyPercent:100,seed:1})
  let serial = 0
  const submit = (action,seat = state.active) => apply(state,{...action,id:'study-speed-'+ ++serial,week:state.week,seat},0)
  const send = (action,seat) => {
    const outcome = submit(action,seat)
    assert(outcome.receipt.ok,outcome.receipt.message)
    state = outcome.state
    return outcome.receipt
  }
  const course = (projection,id) => projection.education.courses.find(item=>item.id === id)
  const programming = 'course-programming'
  const networks = 'course-networks'
  const stateVersion = seat=>state.seats[seat-1].version
  const records = () => state.seats.map(seat=>({cash:seat.cash,minutes:seat.minutes,ledger:seat.ledger,education:seat.education}))
  for (const seat of [1,2]) {
    send({type:'ready'})
    state.seats[seat-1].location = 'uni'
    const fresh = course(projectPlayer(state,seat),programming)
    assert.deepEqual([fresh.progress,fresh.price,fresh.minutes],[0,6000,480])
    const first = send({type:'studyCourse',course:programming,quoteVersion:stateVersion(seat)})
    assert.equal(first.amount,6000)
    if (seat === 1) send({type:'endWeek'})
  }
  const oldRecords = structuredClone(records())
  const versions = state.seats.map(seat=>seat.version)
  const change = {type:'setStudyPercent',percent:50,quoteVersion:versions[1]}
  assert.equal(submit(change,1).receipt.ok,false)
  assert.equal(submit({...change,percent:65}).receipt.ok,false)
  assert.equal(submit({...change,quoteVersion:versions[1]-1}).receipt.ok,false)
  const before = projectPlayer(state,2)
  assert.deepEqual([course(before,programming).minutes,course(before,networks).minutes],[480,480])
  send(change)
  assert.equal(state.studyPercent,50)
  assert.deepEqual(state.seats.map(seat=>seat.version),versions.map(version=>version+1))
  assert.deepEqual(records(),oldRecords)
  assert.equal(submit({type:'studyCourse',course:programming,quoteVersion:before.version}).receipt.ok,false)
  const after = projectPlayer(state,2)
  assert.deepEqual([course(after,programming).progress,course(after,programming).price,course(after,programming).minutes],[1,0,240])
  assert.deepEqual([course(after,networks).progress,course(after,networks).price,course(after,networks).minutes],[0,6000,240])

  send({type:'endWeek'})
  send({type:'ready'})
  state.seats[0].location = 'uni'
  const next = projectPlayer(state,1)
  assert.deepEqual([course(next,programming).progress,course(next,programming).price,course(next,programming).minutes],[1,0,240])
  assert.equal(course(next,networks).minutes,240)
  assert.equal(next.recap.tuition,6000)

  const lan = beginWeek(createMatch({names:['Avery','Sam'],mode:'simultaneous',studyPercent:100}))
  assert.match(apply(lan,{...change,id:'lan-change',week:1,seat:1,quoteVersion:projectPlayer(lan,1).version},0).receipt.message,/when the network room is created/)
})

const promotions = [
  {job:'leaky:maintenance',from:'leaky:trainee',threshold:36,education:true,venue:'leaky',wages:15040},
  {job:'warehouse:supervisor',from:'warehouse:dispatcher',threshold:36,education:true,venue:'warehouse',wages:16352},
  {job:'box-factory:tape-operator',from:'box-factory:folder',threshold:16,education:false,venue:'box-factory',wages:9800},
]

for (const promotion of promotions) test(`promotion reaches its actual gate and pays a shift for ${promotion.job}`, () => {
  const {job,from,threshold,education,venue,wages} = promotion
  const state = beginWeek(createMatch({names:['Worker','Neighbor'],mode:'simultaneous',careerTime:'standard',seed:1}))
  state.seats[0].location = 'employment'
  const [seat] = state.seats
  seat.job = from
  const completed = Object.fromEntries(courseData.courses.map(course=>[course.id,course.levels]))
  const office = source => projectPlayer(source,1).career.offers.find(offer=>offer.id === job)
  const file = (source,id) => apply(source,{type:'applyJob',job,id,week:1,seat:1,
    vacancyVersion:office(source).version,quoteVersion:projectPlayer(source,1).version},0)
  seat.education.levels = completed
  seat.workHistory = [{job:from,minutes:threshold*60-1,week:1}]
  assert(office(state).available)
  assert(office(state).education.every(check=>check.met))
  assert.equal(office(state).experience[0].met,false)
  const short = file(state,'one-minute-short')
  assert(short.receipt.ok)
  assert.equal(short.receipt.hired,false)
  assert.match(short.receipt.message,/Not enough experience/)
  assert.equal(projectPlayer(short.state,1).minutes,seat.minutes-120)

  seat.workHistory[0].minutes++
  assert(office(state).experience[0].met)
  if (education) {
    const uneducated = structuredClone(state)
    uneducated.seats[0].education.levels = {}
    const refusal = file(uneducated,'experience-only')
    assert(refusal.receipt.ok)
    assert.equal(refusal.receipt.hired,false)
    assert.match(refusal.receipt.message,/Education requirements unmet/)
  }
  const hire = file(state,'qualified-promotion')
  assert(hire.receipt.ok && hire.receipt.hired,hire.receipt.message)
  assert.equal(projectPlayer(hire.state,1).job,job)
  assert.equal(projectPlayer(hire.state,1).minutes,seat.minutes-120)
  let working = hire.state
  if (education) {
    working.seats[0].location = 'threads'
    const wardrobe = apply(working,{type:'buy',item:'threads-dress',id:'work-clothes',week:1,seat:1,
      quoteVersion:projectPlayer(working,1).version},0)
    assert(wardrobe.receipt.ok,wardrobe.receipt.message)
    working = wardrobe.state
  }
  working.seats[0].location = venue
  const active = projectPlayer(working,1)
  const shift = apply(working,{type:'work',id:'real-shift',week:1,seat:1},0)
  assert(shift.receipt.ok,shift.receipt.message)
  assert.equal(shift.receipt.amount,wages)
  assert.equal(projectPlayer(shift.state,1).cash,active.cash+wages)
  assert.equal(projectPlayer(shift.state,1).minutes,active.minutes-480)
  assert.equal(projectPlayer(shift.state,1).ledger.minutesWorked,480)
})
