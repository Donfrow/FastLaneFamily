import careerData from './career-data.json' with {type:'json'}
import type {WorkEntry} from './career.ts'
import {money} from './currency.ts'
import {balancedHourly} from './economy.ts'
import {hasRetailWorkAttire, selectedCostume, type RetailState} from './retail.ts'

type Role = {
  id:string;title:string;description:string;hourly:number;tier:number;referenceMinutes:number;tipLimit:number
  fatigueMinutes:number;happiness:number;health?:number;hireHealth?:number;workHealth?:number
}

const rows = [
  {id:'coat',title:'Coat Check Attendant',description:'Check coats, hand out tags, and reunite everyone with their scarves.',
    hourly:875,tier:1,referenceMinutes:480,tipLimit:10,fatigueMinutes:60,happiness:-1},
  {id:'bar-back',title:'Bar Back',description:'Stock the bar, keep the ice full, and collect empty glasses.',
    hourly:1000,tier:1,referenceMinutes:540,tipLimit:15,fatigueMinutes:60,happiness:-2},
  {id:'dancer',title:'Dancer',description:'Work the stage with rehearsed routines. Tips vary, and the physical demands are high.',
    hourly:1400,tier:2,referenceMinutes:600,tipLimit:70,fatigueMinutes:120,happiness:-4,health:2,hireHealth:80,workHealth:65},
  {id:'headliner',title:'Headliner',description:'Anchor the advertised show. The bigger crowd can tip more, and the longer set takes more out of you.',
    hourly:1800,tier:4,referenceMinutes:600,tipLimit:115,fatigueMinutes:180,happiness:-5,health:2,hireHealth:90,workHealth:80},
  {id:'manager',title:'Floor Manager',description:'Run the desk, coordinate shifts, and handle problems on the floor for steadier pay.',
    hourly:1750,tier:4,referenceMinutes:480,tipLimit:15,fatigueMinutes:60,happiness:-1},
] satisfies Role[]

const clubVenue = 'bare'
export const clubJobs = rows.map((role:Role) => ({
  id:'bare:' + role.id,venue:clubVenue,title:role.title,description:role.description,hourly:role.hourly,tier:role.tier,role,
}))
type ClubJob = typeof clubJobs[number]
const jobsById = new Map(clubJobs.map(job => [job.id,job]))
const transfers:Readonly<Record<string,readonly string[]>> = careerData.transfers
const retailJobs = new Set(careerData.jobs.filter(job => 'industry' in job && job.industry === 'retail').map(job => job.id))
const foodJobs = new Set(careerData.jobs.filter(job => 'industry' in job && job.industry === 'food').map(job => job.id))

const coverPrice = 500
const relaxPrice = 1000
const halfHour = 30
const shiftMinutes = 480
const recoverHappiness = 8
const coatExceptionChance = 0.25
const recentWeeks = 4

export type ClubState = {
  coverWeek?:number
  coatOpening?:{week:number;allowed:boolean}
  dismissed:Record<string,number>
  ledger?:{week:number;work:Record<string,number>;tips:number;dismissals:string[]}
}

export type ClubOwner = {
  location:string
  cash:number
  minutes:number
  health:number
  happiness:number
  job?:string
  workHistory?:WorkEntry[]
  lastingDamage?:number
  retail?:RetailState
  club?:ClubState
}

type ClubOptions = {venueBlock?:string;balanced?:boolean;hourly?:number;offerHourly?:(id:string)=>number}

export type ClubAction =
  | {type:'payClubCover'}
  | {type:'relaxAtClub'}
  | {type:'workClub';allWeek?:boolean}

type Shift = {job:string;minutes:number;wages:number;tips:number;health:number;happiness:number;dismissed:boolean}
type Result =
  | {ok:false;reason:string}
  | {ok:true;message:string;amount:number;minutes:number;tips?:number;dismissed?:string;worked?:Shift[];happiness?:number}

export function initialClub():ClubState {
  return {dismissed:{}}
}

function stateFor(owner:ClubOwner) {
  return owner.club ??= initialClub()
}

export function clubJob(id:string|undefined, balanced = false) {
  const job = id ? jobsById.get(id) : undefined
  if (!job || !balanced) return job
  const hourly = balancedHourly(job.tier,job.hourly)
  return {...job,hourly,role:{...job.role,hourly}}
}

function requirements(job:ClubJob) {
  if (job.role.id === 'coat') return {title:'Retail',hours:8,direct:retailJobs}
  if (job.role.id === 'bar-back') return {title:'Food Service',hours:16,direct:foodJobs}
  if (job.role.id === 'headliner') return {title:'Dancer',hours:40,direct:new Set(['bare:dancer']),recentWeeks}
  if (job.role.id === 'manager') return {title:'Club Work',hours:48,direct:new Set(clubJobs.map(prior => prior.id))}
}

function experienceHours(history:readonly WorkEntry[], direct:ReadonlySet<string>, related:ReadonlySet<string>, firstWeek:number) {
  let newer = 0
  let credited = 0
  for (let index=history.length-1; index>=0; index--) {
    const shift = history[index]
    const end = newer + shift.minutes
    if (shift.week >= firstWeek && (direct.has(shift.job) || related.has(shift.job))) {
      const full = Math.max(0,Math.min(end,80*60)-newer)
      const half = Math.max(0,Math.min(end,160*60)-Math.max(newer,80*60))
      const weight = direct.has(shift.job) ? 1 : 0.5
      credited += (full+half/2+(shift.minutes-full-half)/4)*weight
    }
    newer = end
  }
  return credited/60
}

export function clubHiringQuote(owner:ClubOwner, jobId:string, week:number, balanced = false) {
  const job = clubJob(jobId,balanced)
  if (!job) return
  const {role} = job
  const requirement = requirements(job)
  let experience
  if (requirement) {
    const firstWeek = requirement.recentWeeks ? week - requirement.recentWeeks + 1 : 1
    const related = new Set((transfers[job.id] ?? []).filter(id => !requirement.direct.has(id)))
    const hours = experienceHours(owner.workHistory ?? [],requirement.direct,related,firstWeek)
    experience = {title:requirement.title,hours,required:requirement.hours,met:hours >= requirement.hours,
      recentWeeks:requirement.recentWeeks,related:[...related]}
  }
  const dismissed = owner.club?.dismissed[job.id] === week
  const needsHealth = role.hireHealth !== undefined && owner.health < role.hireHealth
  const knownWaiver = role.id === 'coat' && owner.club?.coatOpening?.week === week ? owner.club.coatOpening.allowed : undefined
  const possibleWaiver = role.id === 'coat' && !experience?.met && knownWaiver === undefined
  const blocked = dismissed ? 'Recently dismissed. You can reapply next week.'
    : experience && !experience.met && !knownWaiver && !possibleWaiver ? 'Not enough ' + experience.title + ' experience.'
    : needsHealth ? 'Hiring requires Health of at least ' + role.hireHealth + '%.' : undefined
  return {
    job,experience,hireHealth:role.hireHealth,workHealth:role.workHealth,
    possibleWaiver,waiverChance:possibleWaiver ? coatExceptionChance : undefined,blocked,
  }
}

export function clubHiringBlock(owner:ClubOwner, jobId:string, week:number, {random}: {random?:()=>number} = {}) {
  const quote = clubHiringQuote(owner,jobId,week)
  if (!quote || quote.blocked) return quote?.blocked
  if (!quote.possibleWaiver) return
  if (!random) return 'Retail experience has a weekly hiring exception.'
  const allowed = random() < coatExceptionChance
  stateFor(owner).coatOpening = {week,allowed}
  if (!allowed) return 'Not enough Retail experience. No hiring exception this week.'
}

export function clubTipCap(owner:Pick<ClubOwner,'health'|'retail'>, jobId:string) {
  const role = clubJob(jobId)?.role
  if (!role) return 0
  if (!role.workHealth) return role.tipLimit * 100
  const bonus = selectedCostume(owner.retail)?.costumeBonus ?? 0
  const weighted = role.tipLimit * (owner.health/100) * (1+bonus)
  return Math.floor(weighted/5) * 500
}

export function clubDismissalChance(health:number, jobId:string, minutes:number) {
  const role = clubJob(jobId)?.role
  if (!role?.hireHealth || minutes <= 0) return 0
  const deficit = Math.max(0,role.hireHealth-health)
  const risk = deficit > 0 ? Math.min(0.75,0.15 + 0.025*deficit) : 0
  return 1 - Math.pow(1-risk,(minutes/halfHour)/(role.referenceMinutes/halfHour))
}

function canUseClub(owner:ClubOwner, options:ClubOptions) {
  return owner.location !== clubVenue ? 'Visit Bare Necessities to use this action.' : options.venueBlock
}

function coverQuote(owner:ClubOwner, week:number, options:ClubOptions) {
  const price = options.balanced ? 1000 : coverPrice
  const paid = owner.club?.coverWeek === week
  const blocked = canUseClub(owner,options) || (paid ? 'Cover is paid for this visit.'
    : owner.minutes <= 0 ? 'No time left to use the cover this week.'
    : owner.cash < price ? 'You need '+money(price)+' in cash for cover.' : undefined)
  return {paid,price,blocked}
}

function relaxQuote(owner:ClubOwner, week:number, options:ClubOptions) {
  const price = options.balanced ? 1800 : relaxPrice
  const minutes = Math.min(shiftMinutes,owner.minutes)
  const blocked = canUseClub(owner,options) || (minutes <= 0 ? 'No time left to relax this week.'
    : owner.club?.coverWeek !== week ? 'Pay the '+money(options.balanced ? 1000 : coverPrice)+' cover before relaxing.'
    : owner.cash < price ? 'You need '+money(price)+' in cash to relax.' : undefined)
  return {price,minutes,happiness:recoverHappiness * minutes/shiftMinutes,blocked}
}

function workQuote(owner:ClubOwner, options:ClubOptions) {
  const role = clubJob(owner.job,options.balanced)
  const job = role && options.hourly !== undefined ? {...role,hourly:options.hourly} : role
  const minutes = Math.min(shiftMinutes,owner.minutes)
  const blocked = canUseClub(owner,options) || (!job ? 'You need a job here to work a shift.'
    : minutes <= 0 ? 'No time left this week.'
    : job.role.workHealth && owner.health < job.role.workHealth ? 'This shift requires Health of at least ' + job.role.workHealth + '%.'
    : !hasRetailWorkAttire(owner.retail,job) ? 'You need suitable work clothes or a stage costume.' : undefined)
  const tipCap = job ? clubTipCap(owner,job.id) : 0
  return {job,minutes,tipCap,blocked}
}

export function clubProjection(owner:ClubOwner, week:number, options:ClubOptions = {}) {
  return {
    cover:coverQuote(owner,week,options),relax:relaxQuote(owner,week,options),work:workQuote(owner,options),
    roles:owner.location === clubVenue ? clubJobs.map(job => {
      const quote = clubHiringQuote(owner,job.id,week,options.balanced)!
      return options.offerHourly ? {...quote,job:{...quote.job,hourly:options.offerHourly(job.id)}} : quote
    }) : [],
    stats:owner.club?.ledger?.week === week ? {...owner.club.ledger,work:{...owner.club.ledger.work},
      dismissals:[...owner.club.ledger.dismissals]} : undefined,
  }
}

function ledgerFor(owner:ClubOwner, week:number) {
  const state = stateFor(owner)
  if (state.ledger?.week === week) return state.ledger
  return state.ledger = {week,work:{},tips:0,dismissals:[]}
}

function earnShift(owner:ClubOwner, job:ClubJob, week:number, minutes:number, random:()=>number,hourly = job.hourly):Shift {
  const {role} = job
  const ledger = ledgerFor(owner,week)
  const previous = ledger.work[job.id] ?? 0
  const ticks = minutes/halfHour
  const portion = ticks/(role.referenceMinutes/halfHour)
  const cap = clubTipCap(owner,job.id)
  const tipDollars = cap ? Math.floor(random() * (cap/500+1)) * 5 : 0
  const tips = Math.round(tipDollars * portion * 100)
  const dismissalChance = clubDismissalChance(owner.health,job.id,minutes)
  const previousTicks = previous/halfHour
  const base = Math.round(hourly * (previousTicks+ticks)/2) - Math.round(hourly * previousTicks/2)
  const wages = base + tips
  owner.cash += wages
  owner.minutes -= minutes
  const history = owner.workHistory ??= []
  history.push({job:job.id,minutes,week,paid:wages})
  ledger.work[job.id] = previous + minutes
  ledger.tips += tips
  const beforeHealth = owner.health
  const beforeHappiness = owner.happiness
  const capHealth = Math.max(0,100-(owner.lastingDamage ?? 0))
  owner.health = Number(Math.max(0,Math.min(capHealth,owner.health+(role.health ?? 0)*portion)).toFixed(4))
  owner.happiness = Number(Math.max(0,Math.min(100,owner.happiness+role.happiness*portion)).toFixed(4))
  const dismissed = dismissalChance > 0 && random() < dismissalChance
  if (dismissed) {
    stateFor(owner).dismissed[job.id] = week
    ledger.dismissals.push(job.id)
  }
  return {job:job.id,minutes,wages,tips,health:owner.health-beforeHealth,happiness:owner.happiness-beforeHappiness,dismissed}
}

export function runClubAction(owner:ClubOwner, action:ClubAction, week:number, random:()=>number,
  options:ClubOptions = {}):Result {
  if (action.type === 'payClubCover') {
    const quote = coverQuote(owner,week,options)
    if (quote.blocked) return {ok:false,reason:quote.blocked}
    stateFor(owner).coverWeek = week
    owner.cash -= quote.price
    return {ok:true,amount:quote.price,minutes:0,message:'Paid the cover for this visit.'}
  }
  if (action.type === 'relaxAtClub') {
    const quote = relaxQuote(owner,week,options)
    if (quote.blocked) return {ok:false,reason:quote.blocked}
    owner.cash -= quote.price
    owner.minutes -= quote.minutes
    const before = owner.happiness
    owner.happiness = Number(Math.min(100,owner.happiness+quote.happiness).toFixed(4))
    return {ok:true,amount:quote.price,minutes:quote.minutes,happiness:owner.happiness-before,
      message:'Paid to watch the show.'}
  }
  if (action.type !== 'workClub') return {ok:false,reason:'This club action is unavailable.'}
  let quote = workQuote(owner,options)
  if (quote.blocked || !quote.job) return {ok:false,reason:quote.blocked ?? 'This shift is unavailable.'}
  const title = quote.job.title
  const worked:Shift[] = []
  do {
    const shift = earnShift(owner,quote.job,week,quote.minutes,random,options.hourly)
    worked.push(shift)
    if (!action.allWeek || shift.dismissed) break
    quote = workQuote(owner,options)
  } while (quote.job && !quote.blocked)
  const minutes = worked.reduce((total,shift) => total+shift.minutes,0)
  const amount = worked.reduce((total,shift) => total+shift.wages,0)
  const tips = worked.reduce((total,shift) => total+shift.tips,0)
  const last = worked[worked.length-1]
  const dismissed = last.dismissed ? last.job : undefined
  return {ok:true,amount,minutes,tips,worked,dismissed,message:'Worked as ' + title + '.' +
    (dismissed ? ' The club dismissed you because your Health was too low.' : '')}
}

export function leaveClub(owner:ClubOwner, destination:string) {
  if (destination !== clubVenue && owner.club) delete owner.club.coverWeek
}

export function clubFatigueMinutes(owner:Pick<ClubOwner,'club'>, week:number) {
  const ledger = owner.club?.ledger
  if (!ledger || ledger.week !== week) return 0
  return clubJobs.reduce((total,{id,role}) => total+(ledger.work[id] ?? 0) * role.fatigueMinutes/role.referenceMinutes,0)
}

