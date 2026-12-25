import {phoneServiceBlock, type DeliveryOwner} from './delivery.ts'
import {spendActionTime,type TimeLoss} from './action-time.ts'

export type HiringChannel = 'office'|'computer'|'phone'
type OnlineChannel = Exclude<HiringChannel,'office'>
type OnlineStatus = 'Pending'|'Offered'|'Denied'|'Accepted'|'Declined'

export type HiringJob = {id:string;venue:string;title:string;tier:number;role?:unknown}
export type HiringVacancy = {
  version:number
  hireSerial:number
  available:boolean
  occupied:boolean
  hiredWeek?:number
  closedThrough?:number
  permanentlyClosed?:boolean
  blocked?:string
}
type Application = {job:string;filedWeek:number;filedVersion:number;filedHireSerial:number}
type OnlineApplication = Application & {channel:OnlineChannel;dueWeek:number}
type OnlineOffer = {job:string;week:number;openHireSerial:number}
type SeniorReview = {week:number;refusal?:string;openHireSerial?:number}
type SeniorApplication = Application & {review?:SeniorReview}
type Attendance = {job:string;hireSerial:number;startWeek:number;historyStart:number;warned:boolean}
type HiringShift = {job:string;minutes:number;week:number}
type OnlineResult = {status:OnlineStatus;message?:string}

export type HiringState = {
  pending:OnlineApplication[]
  offers:OnlineOffer[]
  officeResults:Record<string,{message:string;hired:boolean}>
  senior:SeniorApplication[]
  results:Record<string,OnlineResult>
  watched:Record<string,number|null>
  acceptedOnlineWeek:number
  lastReviewWeek:number
  lastAttendanceReviewWeek:number
  lastDismissalWeek?:number
  attendance?:Attendance
}

export type HiringOwner = DeliveryOwner & {
  id:number
  job?:string
  workHistory?:readonly HiringShift[]
  hiring?:HiringState
  carryoverSources?:TimeLoss[]
}

export type HiringEnvironment = {
  job:(id:string)=>HiringJob|undefined
  vacancy:(id:string)=>HiringVacancy|undefined
  hire:(owner:HiringOwner,job:HiringJob,week:number)=>boolean
  qualify?:(owner:HiringOwner,job:HiringJob,week:number)=>string|undefined
  reputation?:(owner:HiringOwner,job:HiringJob,week:number)=>string|undefined
  workingComputer?:(owner:HiringOwner)=>boolean
  price?:(baseCents:number)=>number
  random:(owner:HiringOwner)=>number
}

export type SeniorHiringReservations = Record<string,{seat:number;week:number;openHireSerial?:number}>

export type HiringAction =
  | {type:'fileJobApplication';job:string;channel:HiringChannel;vacancyVersion:number;vacancySerial?:number}
  | {type:'acceptJobOffer';job:string;channel:OnlineChannel}
  | {type:'watchJob';job:string;enabled:boolean}

export type HiringOutcome = {
  job:string
  status:'pending'|'offered'|'hired'|'already-held'|'declined'|'expired'|'watched'|'unwatched'
  message:string
  amount?:number
  minutes?:number
  carryover?:number
}
type HiringReceipt = ({ok:true} & HiringOutcome) | {ok:false;reason:string}

const onlineLimit = 5
const watchLimit = 3
const attendanceWeeks = 4
const attendanceMinutes = 480

export function initialHiring():HiringState {
  return {pending:[],offers:[],senior:[],officeResults:{},results:{},watched:{},
    acceptedOnlineWeek:0,lastReviewWeek:0,lastAttendanceReviewWeek:0}
}

function stateFor(owner:HiringOwner) {
  return owner.hiring ??= initialHiring()
}

function computerAccess(owner:HiringOwner, env:HiringEnvironment) {
  return owner.location === 'library' || (owner.location === owner.home && Boolean(env.workingComputer?.(owner)))
}

// Retain the online hiring system for future rules. Current games use the Employment Office only.
export const hiringRules = {remoteEnabled:()=>false}
export function onlineAccess(owner:HiringOwner, channel:OnlineChannel, env:HiringEnvironment):string|undefined {
  if (!hiringRules.remoteEnabled()) return 'Apply at the Employment Office.'
  if (channel === 'phone') return phoneServiceBlock(owner,{smart:true,allowPark:true})
  if (channel === 'computer' && computerAccess(owner,env)) return
  return 'Use the Library computer or a working computer at home.'
}

function hasWatchPhone(owner:HiringOwner) {
  return hiringRules.remoteEnabled() && Boolean(owner.delivery?.phone && owner.delivery.phone.itemId !== 'basic-phone')
}

export function applicationTerms(owner:HiringOwner, channel:HiringChannel, env:HiringEnvironment) {
  const office = channel === 'office'
  const minutes = office ? 120 : 30
  const fee = channel === 'computer' && owner.location === 'library' ? env.price?.(500) ?? 500 : 0
  let blocked:string|undefined
  if (office && owner.location !== 'employment') blocked = 'Visit the Employment Office to apply in person.'
  else if (!office) blocked = onlineAccess(owner,channel,env)
  if (!blocked && fee > owner.cash) blocked = 'You cannot afford the application fee.'
  if (!blocked && owner.minutes <= 0) blocked = 'No time left this week.'
  return {channel,minutes,fee,blocked}
}

function activeOnlineOffers(state:HiringState|undefined,week:number) {
  return state?.offers.filter(offer => offer.week === week) ?? []
}

function freezeReason(vacancy:HiringVacancy, week:number) {
  if (vacancy.permanentlyClosed) return vacancy.blocked ?? 'This workplace permanently closed.'
  if ((vacancy.closedThrough ?? 0) >= week) return vacancy.blocked ?? 'Hiring is temporarily frozen.'
  return vacancy.blocked
}

export function hiringJobQuote(owner:HiringOwner, id:string, channel:HiringChannel, week:number, env:HiringEnvironment) {
  const job = env.job(id)
  const vacancy = env.vacancy(id)
  const state = owner.hiring
  const {minutes,fee,blocked:termsBlocked} = applicationTerms(owner,channel,env)
  const offers = activeOnlineOffers(state,week)
  const onlineSlots = (state?.pending.length ?? 0) + offers.length
  const owned = owner.job === id
  const blocked = !job || !vacancy ? 'This job is unavailable.'
    : termsBlocked || freezeReason(vacancy,week) ||
      (owned && channel !== 'office' ? 'You already hold this job.' : undefined) ||
      (state?.senior.some(application => application.job === id) ? 'In-person application pending.' : undefined) ||
      (state?.pending.some(application => application.job === id) ? 'Online application pending.' : undefined) ||
      (offers.some(application => application.job === id) ? 'Online offer available.' : undefined) ||
      (channel !== 'office' && onlineSlots >= onlineLimit ? 'Five online applications or offers are already active.' : undefined)
  return {
    job, channel, minutes, fee, available:vacancy?.available ?? false, vacancyVersion:vacancy?.version,
    vacancySerial:vacancy?.hireSerial, blocked, owned, officeResult:state?.officeResults[id],
    result:state?.results[id], watched:state && Object.hasOwn(state.watched,id),
  }
}

export function hiringProjection(owner:HiringOwner, week:number, env:HiringEnvironment) {
  const state = owner.hiring
  const rows = (['office','computer','phone'] as const).map(channel => applicationTerms(owner,channel,env))
  const offers = activeOnlineOffers(state,week)
  return {
    channels:rows, access:{computer:!onlineAccess(owner,'computer',env),phone:!onlineAccess(owner,'phone',env),
      watch:hasWatchPhone(owner)},
    maxOnline:onlineLimit, onlineSlots:(state?.pending.length ?? 0) + offers.length,
    maxWatches:watchLimit, watched:Object.keys(state?.watched ?? {}),
    pending:state?.pending.map(application => ({...application,title:env.job(application.job)?.title})) ?? [],
    senior:state?.senior.map(application => ({job:application.job,filedWeek:application.filedWeek,
      title:env.job(application.job)?.title})) ?? [],
    offers:offers.map(offer => ({...offer,title:env.job(offer.job)?.title})),
    results:state?.results ? structuredClone(state.results) : {},
    acceptedOnline:state?.acceptedOnlineWeek === week,
    attendance:state?.attendance && {...state.attendance},
  }
}

export function scarceSeniorJob(job:HiringJob) {
  return !job.role && job.tier >= 8
}

function refuseVacancy(owner:HiringOwner, job:HiringJob, vacancy:HiringVacancy, week:number, env:HiringEnvironment,
  options:{ignoreRoutine?:boolean;offeredSerial?:number;filedSerial?:number} = {}) {
  const freeze = freezeReason(vacancy,week)
  if (freeze) return freeze
  if (options.offeredSerial !== undefined && vacancy.hireSerial !== options.offeredSerial) return 'The vacancy was filled while you waited.'
  if (vacancy.occupied || (!options.ignoreRoutine && !vacancy.available)) {
    return options.filedSerial !== undefined && vacancy.hireSerial > options.filedSerial
      ? 'The vacancy was filled while you waited.' : 'No openings.'
  }
  return env.reputation?.(owner,job,week)
}

function hireFor(owner:HiringOwner, job:HiringJob, week:number, env:HiringEnvironment) {
  if (!env.hire(owner,job,week)) return false
  const vacancy = env.vacancy(job.id)
  beginJobAttendance(owner,job.id,vacancy?.hireSerial ?? 0,week)
  return true
}

function officeOutcome(owner:HiringOwner, job:HiringJob, week:number, env:HiringEnvironment, refusal?:string):HiringOutcome {
  if (!refusal && !hireFor(owner,job,week,env)) refusal = 'This opening is no longer available.'
  const message = refusal ? 'Application declined. ' + refusal : 'Hired as ' + job.title + '.'
  stateFor(owner).officeResults[job.id] = {hired:!refusal,message}
  return {job:job.id,status:refusal ? 'declined' : 'hired',message}
}

function fileApplication(owner:HiringOwner, action:Extract<HiringAction,{type:'fileJobApplication'}>, week:number,
  env:HiringEnvironment):HiringReceipt {
  if (action.channel !== 'office' && action.channel !== 'computer' && action.channel !== 'phone') {
    return {ok:false,reason:'Unknown application channel.'}
  }
  const {job,blocked,fee,minutes} = hiringJobQuote(owner,action.job,action.channel,week,env)
  const vacancy = job && env.vacancy(job.id)
  if (!job || !vacancy || blocked) return {ok:false,reason:blocked ?? 'This job is unavailable.'}
  if (!Number.isSafeInteger(action.vacancyVersion) || action.vacancyVersion < 0 || action.vacancyVersion > vacancy.version ||
      (action.vacancySerial !== undefined && (!Number.isSafeInteger(action.vacancySerial) ||
        action.vacancySerial < 0 || action.vacancySerial > vacancy.hireSerial))) {
    return {ok:false,reason:'Review a valid opening before applying.'}
  }
  const state = stateFor(owner)
  owner.cash -= fee
  const carryover = spendActionTime(owner,minutes,'due to last week’s job application')
  const payment = {ok:true as const,amount:fee,minutes,carryover}
  const application:Application = {
    job:job.id,filedWeek:week,filedVersion:action.vacancyVersion,filedHireSerial:action.vacancySerial ?? vacancy.hireSerial,
  }
  if (action.channel !== 'office') {
    const delay = 1 + Math.floor(env.random(owner) * 3)
    state.pending.push({...application,channel:action.channel,dueWeek:week + delay})
    state.results[job.id] = {status:'Pending'}
    return {...payment,job:job.id,status:'pending',message:'Applied for ' + job.title + '. A decision takes one to three weeks.'}
  }
  if (owner.job === job.id) {
    const message = 'You already hold the ' + job.title + ' job.'
    state.officeResults[job.id] = {hired:true,message}
    return {...payment,job:job.id,status:'already-held',message}
  }
  const stale = action.vacancyVersion < vacancy.version ||
    (action.vacancySerial !== undefined && action.vacancySerial < vacancy.hireSerial)
  if (!stale && vacancy.available && !vacancy.occupied && scarceSeniorJob(job)) {
    state.senior.push(application)
    delete state.officeResults[job.id]
    return {...payment,job:job.id,status:'pending',message:'The office will review your application next week.'}
  }
  const refusal = stale ? 'This opening is no longer available.' :
    refuseVacancy(owner,job,vacancy,week,env) ?? env.qualify?.(owner,job,week)
  return {...payment,...officeOutcome(owner,job,week,env,refusal)}
}

function acceptJobOffer(owner:HiringOwner, action:Extract<HiringAction,{type:'acceptJobOffer'}>, week:number,
  env:HiringEnvironment):HiringReceipt {
  if (action.channel !== 'computer' && action.channel !== 'phone') return {ok:false,reason:'Unknown offer channel.'}
  const access = onlineAccess(owner,action.channel,env)
  if (access) return {ok:false,reason:access}
  const state = owner.hiring
  if (!state) return {ok:false,reason:'This offer is no longer available.'}
  if (state.acceptedOnlineWeek === week) return {ok:false,reason:'You already accepted an online offer this week.'}
  const offers = activeOnlineOffers(state,week)
  const offer = offers.find(item => item.job === action.job)
  if (!offer) return {ok:false,reason:'This offer is no longer available.'}
  const job = env.job(offer.job)
  const vacancy = job && env.vacancy(offer.job)
  const refusal = job && vacancy ? refuseVacancy(owner,job,vacancy,week,env,{ignoreRoutine:true,offeredSerial:offer.openHireSerial})
    : 'This job is no longer available.'
  if (refusal || !job || !hireFor(owner,job,week,env)) {
    const message = 'Offer no longer available. ' + (refusal ?? 'This opening was filled.')
    state.offers = state.offers.filter(item => item !== offer)
    state.results[offer.job] = {status:'Denied',message}
    return {ok:true,job:offer.job,status:'declined',message}
  }
  state.acceptedOnlineWeek = week
  state.offers = []
  for (const other of offers) {
    if (other !== offer) state.results[other.job] = {status:'Declined',message:'Declined when you accepted another offer.'}
  }
  const message = 'Accepted ' + job.title + '.'
  state.results[offer.job] = {status:'Accepted',message}
  return {ok:true,job:offer.job,status:'hired',message}
}

export function runHiringAction(owner:HiringOwner, action:HiringAction, week:number, env:HiringEnvironment):HiringReceipt {
  if (action.type === 'fileJobApplication') return fileApplication(owner,action,week,env)
  if (action.type === 'acceptJobOffer') return acceptJobOffer(owner,action,week,env)
  if (action.type !== 'watchJob') return {ok:false,reason:'This hiring action is unavailable.'}
  const job = env.job(action.job)
  const vacancy = job && env.vacancy(job.id)
  if (!job || !vacancy || !hasWatchPhone(owner)) return {ok:false,reason:'Watching openings requires a service phone.'}
  const state = stateFor(owner)
  if (action.enabled) {
    if (vacancy.permanentlyClosed) return {ok:false,reason:'This workplace permanently closed.'}
    if (!Object.hasOwn(state.watched,job.id)) {
      if (Object.keys(state.watched).length >= watchLimit) return {ok:false,reason:'You can watch at most three jobs.'}
      state.watched[job.id] = null
    }
  } else delete state.watched[job.id]
  return {ok:true,job:job.id,status:action.enabled ? 'watched' : 'unwatched',
    message:action.enabled ? 'Watching openings for ' + job.title + '.' : 'Stopped watching ' + job.title + '.'}
}

export function prepareSeniorHiring(owners:readonly HiringOwner[], week:number, env:HiringEnvironment):SeniorHiringReservations {
  const reservations:SeniorHiringReservations = {}
  for (const owner of owners) {
    for (const application of owner.hiring?.senior ?? []) {
      if (application.review?.week === week && !application.review.refusal) {
        reservations[application.job] = {seat:owner.id,week,openHireSerial:application.review.openHireSerial}
      }
    }
  }
  const ordered = [...owners].sort((left,right) => left.id-right.id)
  const first = ordered.length ? (week-1)%ordered.length : 0
  for (const owner of [...ordered.slice(first),...ordered.slice(0,first)]) {
    const senior = owner.hiring?.senior ?? []
    let selected = senior.some(application => application.review?.week === week && !application.review.refusal)
    for (const application of senior) {
      if (application.filedWeek >= week || application.review) continue
      const job = env.job(application.job)
      const vacancy = job && env.vacancy(application.job)
      const refusal = !job || !vacancy ? 'This job is unavailable.' : selected ? 'You were selected for another role.' :
        reservations[job.id] ? 'Another applicant was selected.' :
        refuseVacancy(owner,job,vacancy,week,env,{ignoreRoutine:true,filedSerial:application.filedHireSerial}) ??
          env.qualify?.(owner,job,week)
      application.review = {week,refusal,openHireSerial:vacancy?.hireSerial}
      if (refusal) continue
      reservations[application.job] = {seat:owner.id,week,openHireSerial:vacancy?.hireSerial}
      selected = true
    }
  }
  return reservations
}

function reviewSenior(owner:HiringOwner, state:HiringState, week:number, env:HiringEnvironment, reservations:SeniorHiringReservations) {
  const results:HiringOutcome[] = []
  const due = state.senior.filter(application => application.review && application.review.week <= week)
  state.senior = state.senior.filter(application => !due.includes(application))
  for (const application of due) {
    const job = env.job(application.job)
    const vacancy = job && env.vacancy(application.job)
    const reservation = reservations[application.job]
    if (!job || !vacancy) {
      results.push({job:application.job,status:'declined',message:'This job is unavailable.'})
      continue
    }
    const granted = reservation?.seat === owner.id && reservation.week === application.review?.week
    const refusal = application.review?.refusal ?? (!granted ? 'No openings.' :
      refuseVacancy(owner,job,vacancy,week,env,{ignoreRoutine:true,offeredSerial:reservation.openHireSerial}))
    if (granted) delete reservations[application.job]
    results.push(officeOutcome(owner,job,week,env,refusal))
  }
  return results
}

export function reviewHiringWeek(owner:HiringOwner, week:number, env:HiringEnvironment,
  reservations:SeniorHiringReservations = {}) {
  const state = owner.hiring
  if (!state || state.lastReviewWeek >= week) return []
  state.lastReviewWeek = week
  const results = reviewSenior(owner,state,week,env,reservations)
  const due = state.pending.filter(application => application.dueWeek <= week)
  state.pending = state.pending.filter(application => application.dueWeek > week)
  for (const application of due) {
    const job = env.job(application.job)
    const vacancy = job && env.vacancy(application.job)
    const refusal = job && vacancy ? (reservations[job.id]?.week === week ? 'No openings.' :
      refuseVacancy(owner,job,vacancy,week,env,{filedSerial:application.filedHireSerial}) ?? env.qualify?.(owner,job,week))
      : 'This job is unavailable.'
    if (refusal || !job || !vacancy) {
      const message = 'Online application declined. ' + (refusal ?? 'This job is unavailable.')
      state.results[application.job] = {status:'Denied',message}
      results.push({job:application.job,status:'declined',message})
    } else {
      const message = 'Online job offer available for ' + job.title + '.'
      state.offers.push({job:job.id,week,openHireSerial:vacancy.hireSerial})
      state.results[job.id] = {status:'Offered',message}
      results.push({job:job.id,status:'offered',message})
    }
  }
  if (hasWatchPhone(owner)) {
    for (const [id,seen] of Object.entries(state.watched)) {
      const job = env.job(id)
      const vacancy = job && env.vacancy(id)
      if (!job || !vacancy || vacancy.permanentlyClosed) delete state.watched[id]
      else if (!vacancy.available) state.watched[id] = null
      else if (seen !== vacancy.hireSerial) {
        state.watched[id] = vacancy.hireSerial
        results.push({job:id,status:'watched',message:job.title + ' has an opening.'})
      }
    }
  }
  return results
}

export function expireHiringOffers(owner:HiringOwner, week:number, env:HiringEnvironment):HiringOutcome[] {
  const state = owner.hiring
  if (!state) return []
  const results:HiringOutcome[] = activeOnlineOffers(state,week).map(offer => ({
    job:offer.job,status:'expired',message:'Offer expired for ' + (env.job(offer.job)?.title ?? offer.job) + '.',
  }))
  state.offers = []
  for (const [id,result] of Object.entries(state.results)) {
    if (result.status !== 'Accepted' && result.status !== 'Pending') delete state.results[id]
  }
  return results
}

export function cancelHiringAtVenue(owner:HiringOwner, venue:string, env:HiringEnvironment):HiringOutcome[] {
  const state = owner.hiring
  if (!state) return []
  const belongs = (id:string) => env.job(id)?.venue === venue
  const affected = [...state.pending,...state.senior,...state.offers].filter(application => belongs(application.job))
  state.pending = state.pending.filter(application => !belongs(application.job))
  state.senior = state.senior.filter(application => !belongs(application.job))
  state.offers = state.offers.filter(application => !belongs(application.job))
  for (const id of Object.keys(state.officeResults)) if (belongs(id)) delete state.officeResults[id]
  for (const id of Object.keys(state.watched)) if (belongs(id)) delete state.watched[id]
  return affected.map(({job}) => {
    const message = 'Your application or offer was canceled after the workplace closed.'
    state.results[job] = {status:'Denied',message}
    return {job,status:'declined',message}
  })
}

export function beginJobAttendance(owner:HiringOwner, job:string, hireSerial:number, week:number) {
  stateFor(owner).attendance = {job,hireSerial,startWeek:week,historyStart:owner.workHistory?.length ?? 0,warned:false}
}

export function reviewJobAttendance(owner:HiringOwner, week:number, env:Pick<HiringEnvironment,'job'|'vacancy'>) {
  const state = stateFor(owner)
  if (state.lastAttendanceReviewWeek >= week) return
  state.lastAttendanceReviewWeek = week
  const job = owner.job && env.job(owner.job)
  const vacancy = job && env.vacancy(job.id)
  if (!job || !vacancy) {
    delete state.attendance
    return
  }
  if (state.attendance?.job !== job.id || state.attendance.hireSerial !== vacancy.hireSerial) {
    state.attendance = {job:job.id,hireSerial:vacancy.hireSerial,startWeek:vacancy.hiredWeek ?? week,historyStart:0,warned:false}
  }
  const period = state.attendance
  if (week < period.startWeek + attendanceWeeks - 1) return
  const history = owner.workHistory ?? []
  const worked = history.slice(period.historyStart).reduce((total,entry) =>
    entry.job === job.id && entry.week >= period.startWeek && entry.week <= week ? total+entry.minutes : total,0)
  const result = {job:job.id,worked,required:attendanceMinutes}
  period.startWeek = week+1
  period.historyStart = history.length
  if (worked >= attendanceMinutes - 1e-8) {
    period.warned = false
    return {...result,status:'passed' as const}
  }
  if (period.warned) {
    delete state.attendance
    state.lastDismissalWeek = week
    delete state.officeResults[job.id]
    return {...result,status:'dismissed' as const,message:'Dismissed from ' + job.title + ' after a second missed attendance period.'}
  }
  period.warned = true
  return {...result,status:'warning' as const,reviewWeek:week+attendanceWeeks,
    message:'Attendance warning. Work at least eight hours as ' + job.title + ' over the next four weeks.'}
}

