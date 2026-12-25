import {hiringRules} from '../../packages/game-core/hiring.ts'
import assert from 'node:assert/strict'
import test from 'node:test'
import courses from '../../packages/game-core/education-data.json' with {type:'json'}
import {jobs, officeDecision, officeOffer, weightedHours} from '../../packages/game-core/career.ts'
import {initialDeliveryWallet} from '../../packages/game-core/delivery.ts'
import {playerEventEffects,scandalOpening} from '../../packages/game-core/events.ts'
import {beginJobAttendance, hiringProjection, initialHiring, reviewHiringWeek, reviewJobAttendance,
  runHiringAction} from '../../packages/game-core/hiring.ts'
import {beginWeek, createMatch, projectPlayer, projectPublic} from '../../packages/game-core/index.ts'

const options = ['box-factory:folder','cracker-factory:salter','hernias-lumber:yard-hand',
  'hospital:porter','liquor:shelf','dollar:stock']

function hiringSetup(random = () => 0) {
  const owner = {id:1,location:'library',home:'slum',cash:100000,minutes:3600,workHistory:[],hiring:initialHiring(),
    delivery:initialDeliveryWallet()}
  const vacancies = Object.fromEntries([...options,'liquor:lead'].map(id => [id,{available:true,occupied:false,hireSerial:0,version:0}]))
  const env = {
    job:id => jobs[id],vacancy:id => vacancies[id],random,
    hire(player, job, week) {
      const record = vacancies[job.id]
      if (record.occupied) return false
      Object.assign(record,{available:false,occupied:true,hiredWeek:week,hireSerial:record.hireSerial+1,version:record.version+1})
      player.job = job.id
      return true
    },
  }
  const file = (id,week) => runHiringAction(owner,{type:'fileJobApplication',job:id,channel:'computer',
    vacancyVersion:vacancies[id].version,vacancySerial:vacancies[id].hireSerial},week,env)
  const watch = (id,enabled = true) => runHiringAction(owner,{type:'watchJob',job:id,enabled},1,env)
  const accept = (id,week) => runHiringAction(owner,{type:'acceptJobOffer',job:id,channel:'computer'},week,env)
  return {owner,vacancies,env,file,watch,accept}
}

test('retained remote hiring rules ? five pending applications and offers share a limit, with no charge for a blocked filing or stale acceptance', t => {
  t.mock.method(hiringRules,'remoteEnabled',()=>true)
  const draws = [0,.4,.4,.8,.8,0]
  const {owner,vacancies,env,file,accept} = hiringSetup(() => draws.shift())
  const [first,second,,,,sixth] = options
  for (const id of options.slice(0,5)) {
    const receipt = file(id,1)
    assert(receipt.ok,receipt.reason)
    assert.equal(receipt.status,'pending')
    assert.deepEqual([receipt.amount,receipt.minutes],[500,30])
  }
  assert.equal(hiringProjection(owner,1,env).onlineSlots,5)
  assert.match(file(sixth,1).reason,/five/i)
  assert.deepEqual([owner.cash,owner.minutes],[97500,3450])
  assert.deepEqual(owner.hiring.pending.map(application => application.dueWeek),[2,3,3,4,4])

  const results = reviewHiringWeek(owner,2,env)
  assert.deepEqual(results.map(({job,status}) => [job,status]),[[first,'offered']])
  assert.equal(owner.hiring.pending.length,4)
  assert.equal(hiringProjection(owner,2,env).onlineSlots,5)
  assert.match(file(sixth,2).reason,/five/i)
  assert.deepEqual([owner.cash,owner.minutes],[97500,3450])

  Object.assign(vacancies[first],{version:2,hireSerial:1,available:false,occupied:true})
  const declined = accept(first,2)
  assert.equal(declined.status,'declined')
  assert.match(declined.message,/filled while you waited/i)
  assert.deepEqual([owner.cash,owner.minutes],[97500,3450])
  assert.equal(hiringProjection(owner,2,env).onlineSlots,4)
  assert(file(sixth,2).ok)
  assert.deepEqual([owner.cash,owner.minutes],[97000,3420])

  reviewHiringWeek(owner,3,env)
  const hired = accept(second,3)
  assert.equal(hired.status,'hired')
  assert.equal(hiringProjection(owner,3,env).onlineSlots,2)
  assert.equal(owner.job,second)
  assert.match(accept(sixth,3).reason,/already accepted/i)
  assert.deepEqual([owner.cash,owner.minutes],[97000,3420])
})

test('retained remote hiring rules ? three watches can be maintained, and one reopening serial produces one alert', t => {
  t.mock.method(hiringRules,'remoteEnabled',()=>true)
  const {owner,vacancies,env,watch} = hiringSetup()
  const [first,second,third,fourth] = options
  assert.match(watch(first).reason,/service phone/i)
  owner.delivery.phone.itemId = 'budget-cell-phone'
  for (const id of options.slice(0,3)) assert(watch(id).ok)
  assert.equal(hiringProjection(owner,1,env).watched.length,3)
  assert.match(watch(fourth).reason,/at most three/i)
  assert(watch(second,false).ok)
  assert(watch(fourth).ok)

  assert.deepEqual(reviewHiringWeek(owner,1,env).map(({job,status})=>[job,status]),
    [[first,'watched'],[third,'watched'],[fourth,'watched']])
  assert.deepEqual(reviewHiringWeek(owner,1,env),[])
  vacancies[first].available = false
  assert.deepEqual(reviewHiringWeek(owner,2,env),[])
  Object.assign(vacancies[first],{available:true,version:2,hireSerial:1})
  assert.deepEqual(reviewHiringWeek(owner,3,env).map(({job,status})=>[job,status]),[[first,'watched']])
  assert.equal(owner.hiring.watched[first],1)
  assert.deepEqual(reviewHiringWeek(owner,4,env),[])
  vacancies[third].permanentlyClosed = true
  reviewHiringWeek(owner,5,env)
  assert.deepEqual(hiringProjection(owner,5,env).watched,[first,fourth])
})

test('experience crosses both recency boundaries and honors the emergency and protected clinical rules', () => {
  const shift = (job,hours) => ({job,week:1,minutes:hours*60})
  const fullEducation = {levels:Object.fromEntries(courses.courses.map(({id,levels})=>[id,levels]))}
  const noEducation = {levels:{}}
  const offer = (id,history,emergency,education = fullEducation) => officeOffer(jobs[id],education,history,'standard',1,true,false,480,undefined,emergency)

  const history = [shift('related',40),shift('direct',80),shift('unrelated',65)]
  assert.equal(weightedHours(history,new Set(['direct']),new Set(['related'])),54.375)
  assert.equal(weightedHours([shift('direct',1),shift('unrelated',80)],new Set(['direct']),new Set()),.5)
  assert.equal(weightedHours([shift('direct',1),shift('unrelated',160)],new Set(['direct']),new Set()),.25)

  const job = 'leaky:director'
  const emergency = {relatedJobs:['leaky:engineer','leaky:maintenance','warehouse:director','bulk:operations-manager']}
  const related = [shift('leaky:engineer',30)]
  assert.match(offer(job,related).experience[0].line,/\/50 h$/)
  assert.equal(offer(job,related).experience[0].met,false)
  assert.deepEqual(offer(job,related,emergency).experience,[{line:'Production Superintendent 30/30 h',met:true}])
  assert.equal(offer(job,[shift('leaky:engineer',29.5)],emergency).experience[0].met,false)
  assert.match(officeDecision(jobs[job],offer(job,related,emergency,noEducation),related,()=>.9),/Education requirements unmet/)
  assert.equal(officeDecision(jobs[job],offer(job,related,emergency),related,()=>.9),undefined)

  const aide = 'hospital:aide'
  const clinicalEmergency = {relatedJobs:['leaky:engineer','hospital:nurse']}
  assert.deepEqual(offer(aide,[shift('hospital:nurse',50)],clinicalEmergency).experience,[{line:'Hospital Porter 0/16 h',met:false}])
  assert.equal(offer(aide,[shift('hospital:porter',15.5)],clinicalEmergency).experience[0].met,false)
  assert.equal(offer(aide,[shift('hospital:porter',16)],clinicalEmergency).experience[0].met,true)
})

test('attendance clears a warning at exactly eight hours, then dismisses after two failures and retains the reapply boundary', () => {
  const {owner,vacancies,env} = hiringSetup()
  const job = 'liquor:lead'
  owner.job = job
  owner.workHistory = [{job,minutes:480,week:1}]
  Object.assign(vacancies[job],{occupied:true,hiredWeek:1,hireSerial:1})
  beginJobAttendance(owner,job,1,1)
  owner.workHistory.push({job,minutes:479,week:4})
  assert.equal(reviewJobAttendance(owner,3,env),undefined)
  const warning = reviewJobAttendance(owner,4,env)
  assert.deepEqual([warning.status,warning.worked,warning.required,warning.reviewWeek],['warning',479,480,8])
  assert.equal(reviewJobAttendance(owner,4,env),undefined)

  owner.workHistory.push({job:'liquor:shelf',minutes:480,week:6},{job,minutes:480,week:8})
  assert.deepEqual(reviewJobAttendance(owner,8,env),{job,worked:480,required:480,status:'passed'})
  assert.equal(owner.hiring.attendance.warned,false)
  assert.equal(reviewJobAttendance(owner,12,env).status,'warning')
  const dismissed = reviewJobAttendance(owner,16,env)
  assert.deepEqual([dismissed.status,dismissed.worked,dismissed.required],['dismissed',0,480])
  assert.equal(owner.hiring.lastDismissalWeek,16)
  assert.equal(owner.hiring.attendance,undefined)

  const state = beginWeek(createMatch({names:['Applicant','Neighbor'],mode:'simultaneous',careerTime:'standard'}))
  const seat = state.seats[0]
  seat.location = 'employment'
  seat.dismissedWeek = owner.hiring.lastDismissalWeek
  seat.workHistory = [{job:'liquor:shelf',minutes:24*60,week:16}]
  state.week = 17
  const oldOffer = projectPlayer(state,1).career.offers.find(row => row.id === job)
  assert.equal(oldOffer.reapplyWeek,18)
  assert.match(officeDecision(jobs[job],oldOffer,seat.workHistory,()=>.9),/Reapply in Week 18/)
  assert.doesNotMatch(JSON.stringify(projectPublic(state)),/dismissedWeek|reapplyWeek/)
  state.week = 18
  const reopened = projectPlayer(state,1).career.offers.find(row => row.id === job)
  assert.equal(reopened.reapplyWeek,undefined)
  assert.equal(officeDecision(jobs[job],reopened,seat.workHistory,()=>.9),undefined)
})

test('a downswing uses its layoff boundary once and a targeted scandal opens only the affected role', () => {
  const employee = {id:1,home:'slum',job:'leaky:director'}
  const other = {id:2,home:'gated',job:'leaky:engineer'}
  const episode = {week:6,market:{startWeek:6,endWeek:8,layoffChance:.2},civic:null,warehouseClosed:false}
  assert.deepEqual(playerEventEffects(42,episode,employee,()=>.199).jobLoss,
    {job:employee.job,reason:'market',closedThrough:8,message:'You were laid off. The opening is paused through Week 8.'})
  assert.equal(playerEventEffects(42,episode,other,()=>.2).jobLoss,undefined)
  assert.equal(playerEventEffects(42,{...episode,week:7},employee,()=>assert.fail('No new layoff draw in Week 7')).jobLoss,undefined)

  const civic = {venue:'leaky',jobId:employee.job,relatedJobs:['leaky:engineer','warehouse:director']}
  const scandal = {...episode,market:null,civic}
  assert.deepEqual(playerEventEffects(42,scandal,employee,()=>assert.fail('A direct scandal needs no layoff draw')).jobLoss,
    {job:employee.job,reason:'scandal',message:'You lost your job after the scandal.'})
  assert.equal(playerEventEffects(42,scandal,other,()=>assert.fail('The other job needs no layoff draw')).jobLoss,undefined)
  assert.deepEqual(scandalOpening(scandal),{job:employee.job,relatedJobs:civic.relatedJobs,through:8})
})
