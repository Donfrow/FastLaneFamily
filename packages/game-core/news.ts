import {withWorkplaceProtest, type RoundEvents} from './events.ts'
import {isApartment, parkHome} from './housing.ts'
import {money} from './currency.ts'
import type {TimeLoss} from './action-time.ts'
import town from './town-data.json' with {type:'json'}
import {workplaceHeadlines} from './whistleblower-stories.ts'

type AvailableAction = 'cbcTip'|'cbcCorrection'|'cbcHardship'|'cbcRival'
export type Penalty = 'low'|'standard'|'high'
export const isNewsPenalty = (value:unknown):value is Penalty => value === 'low' || value === 'standard' || value === 'high'
type JobSnapshot = {id:string;version:number}
export type NewsJob = JobSnapshot & {venue:string;title:string;tier:number;hourly:number;hiredWeek?:number;permanentlyClosed?:boolean}
type EmployerTip = {week:number;source:number;job:JobSnapshot}
type RivalTip = {week:number;source:number;target:number}
type RivalFollowUp = {week:number;confirmed:boolean;job?:JobSnapshot}
type Notice = {week:number;title:string;detail:string;failedTip?:true;recoveryWeeks?:number;amount?:number;
  donation?:boolean;happinessLost?:number;minutesLost?:number;hardshipFollowUp?:true}
type NewsCase = {id:number;venue:string;title:string;through:number;jobId?:string;corrected?:boolean}
type Incident = {venue:string;title:string;jobId?:string}
export type NewsPublication = {
  title:string;info:string;kind:'employer'|'rival'|'followup';venue?:string;protest?:boolean;jobId?:string;relatedJobs?:string[];
  target?:number;briefing:boolean
}
export type NewsDesk = {
  employerTips:EmployerTip[]
  rivalTips:RivalTip[]
  cases:NewsCase[]
  activeCaseId?:number
  nextCaseId:number
  lastPreparedWeek:number
}
export type NewsWallet = {
  actionWeek:number
  used:AvailableAction[]
  notices:Notice[]
  lastHardshipWeek?:number
  hardshipFollowUpWeek?:number
  hardshipJobTier?:number
  lastFalseTip?:number
  lastCbcDismissalWeek?:number
  tierBlockedThrough:Record<number,number>
  rivalFollowUp?:RivalFollowUp
}
export type NewsOwner = {
  id:number;name:string;location:string;home:string;cash:number;minutes:number;health:number;newsDesk?:NewsWallet
}
type NewsPricing = {balanced?:boolean; price?:(base:number)=>number}
export type NewsEnvironment = NewsPricing & {
  job:(id:string)=>NewsJob|undefined
  heldJob:(owner:NewsOwner)=>NewsJob|undefined
  dismiss:(owner:NewsOwner,snapshot:JobSnapshot,week:number)=>boolean
  random:()=>number
  venueBlock?:string
  recentHardship?:(owner:NewsOwner,week:number)=>boolean
}
export type NewsAction = {type:Exclude<AvailableAction,'cbcRival'>} | {type:'cbcRival';target:number}
type NewsResult =
  | {ok:false;reason:string}
  | {ok:true;message:string;speech:string;minutes:number;amount?:number;emergency?:{jobId:string;through:number}}
type NewsOptions = {occupiedHeadline?:boolean;incident?:Incident;canProtest?:boolean;penalty?:Penalty}

const deskMinutes = {cbcTip:60,cbcCorrection:60,cbcHardship:60,cbcRival:2400}
export const rivalInvestigationTimeBlock = 'You need forty hours left this week for CBC to investigate.'
// Legacy economies retain their original, fixed payments.
function newsPayment(env:NewsPricing,balancedCents:number,legacyCents = balancedCents) {
  if (!env.balanced) return legacyCents
  return env.price?.(balancedCents) ?? balancedCents
}
const tipPayout = (env:NewsPricing) => newsPayment(env,4500,1500)
const employerHeadlines = [
  (name:string) => 'Leaked '+name+' Memo Lists Bathroom Breaks as Paid Vacations',
  (name:string) => name+' Accused of Charging Staff Rent for Their Desks',
  (name:string) => 'Leak Links '+name+' Bonuses to Stolen Staff Lunches',
  (name:string) => name+' Caught Selling Employee of the Month Titles',
  (name:string) => name+' Accused of Running a Black Market for Sick Days',
  (name:string) => 'Audit Finds '+name+' Hired the Boss\u2019s Dog as a Consultant',
]
const rivalHeadlines = [
  (name:string) => name+' Linked to Underground Office Lunch Ring',
  (name:string) => 'Leaked Ledger Ties '+name+' to Charity Bake Sale Cash',
  (name:string) => name+' Accused of Laundering Casino Chips at Lemonade Stand',
  (name:string) => name+' Suspected of Rigging Raffle to Win Own Toaster',
  (name:string) => name+' Named in Counterfeit Loyalty Card Scandal',
  (name:string) => 'Whistleblower Says '+name+' Sold Town Hall\u2019s Lost and Found',
  (name:string) => name+' Accused of Collecting Tolls on Public Sidewalk',
  (name:string) => name+' Linked to Fake Building Inspections and Real Bribes',
  (name:string) => 'Audit Flags '+name+' for Expensing a Secret Second Birthday',
  (name:string) => name+' Accused of Fronting a Black Market for Buffet Vouchers',
]
const scandals = [
  {venue:'leaky',jobId:'leaky:director',relatedJobs:['leaky:engineer','leaky:maintenance','warehouse:director','bulk:operations-manager']},
  {venue:'leaky',jobId:'leaky:superintendent',relatedJobs:['leaky:instruments','warehouse:operations-manager','bulk:operations-manager']},
  {venue:'techno',jobId:'techno:vp',relatedJobs:['techno:platform','techno:budget','warehouse:director','leaky:director']},
  {venue:'techno',jobId:'techno:architect',relatedJobs:['techno:programmer','techno:platform','techno:automation','leaky:instruments']},
  {venue:'warehouse',jobId:'warehouse:director',relatedJobs:['warehouse:supervisor','bulk:operations-manager','bulk:general-manager','leaky:superintendent']},
  {venue:'warehouse',jobId:'warehouse:operations-manager',relatedJobs:['warehouse:dispatcher','bulk:depot-supervisor','bulk:operations-manager','leaky:maintenance']},
  {venue:'hospital',jobId:'hospital:administrator',relatedJobs:['hospital:finance','hospital:physician','bulk:operations-manager','gated:operations']},
  {venue:'hospital',jobId:'hospital:administrator',relatedJobs:['hospital:billing','hospital:finance','employment:adviser','gated:operations']},
]
const hiringRanges = [[1,1],[1,2],[2,3],[2,3],[3,4],[4,5],[5,6],[5,6],[5,6],[6,7]]
const penalties = {low:0.5,standard:1,high:1.5}
const venueName = (id:string) => town.locations.find(location => location.id === id)?.name ?? id
const pick = <T>(values:readonly T[], random:()=>number) => values[Math.floor(random()*values.length)]
const snap = ({id,version}:NewsJob):JobSnapshot => ({id,version})

export function initialNewsDesk():NewsDesk {
  return {employerTips:[],rivalTips:[],cases:[],nextCaseId:1,lastPreparedWeek:0}
}

export function initialNewsWallet():NewsWallet {
  return {actionWeek:0,used:[],notices:[],tierBlockedThrough:{}}
}

function wallet(owner:NewsOwner) {
  return owner.newsDesk ??= initialNewsWallet()
}

function pushNotice(owner:NewsOwner, week:number, title:string, detail:string,
  extra:Omit<Notice,'week'|'title'|'detail'> = {}) {
  wallet(owner).notices.push({week,title,detail,...extra})
}

const tipFailures = {
  crowded:'The desk passed on your tip in a crowded week.',
  preempted:'Other news took priority. CBC passed on your tip.',
  unpublished:'The desk closed your file without publishing the story.',
  falseTip:'Your tip proved false. A mark was added to your work record.',
  unavailable:'Other news took priority or the player left. CBC dropped your tip.',
  dropped:'Other news took priority. CBC dropped your tip.',
  unfounded:'CBC found no grounds for the story.',
}

function failedTip(owner:NewsOwner,week:number,title:string,reason:keyof typeof tipFailures) {
  pushNotice(owner,week,title,tipFailures[reason],{failedTip:true})
}

export function isFailedTip(notice:Notice) {
  // Rooms saved before the outcome flag have only the original receipt text.
  return notice.failedTip ?? Object.values(tipFailures).includes(notice.detail)
}

export function noteNewsHardship(owner:NewsOwner, week:number) {
  wallet(owner).lastHardshipWeek = week
}

export function newsHardshipPayout(owner:NewsOwner, week:number, env:NewsPricing & Pick<NewsEnvironment,'recentHardship'> = {}) {
  const healthBonus = Math.min(4,Math.max(0,Math.ceil((90-owner.health)/10)))
  const recent = (owner.newsDesk?.lastHardshipWeek ?? 0) >= Math.max(1,week-1) || env.recentHardship?.(owner,week)
  return newsPayment(env,1800 + healthBonus*200 + (recent ? 1000 : 0),600 + healthBonus*100 + (recent ? 400 : 0))
}

function correctionCase(owner:NewsOwner, desk:NewsDesk, week:number, env:NewsEnvironment) {
  const incident = desk.cases.find(entry => entry.id === desk.activeCaseId)
  if (!incident || incident.through < week || incident.corrected) return
  if ((owner.home === incident.venue && isApartment(owner.home)) || env.heldJob(owner)?.venue === incident.venue) return incident
}

function actionBlock(owner:NewsOwner, desk:NewsDesk, players:readonly NewsOwner[], action:AvailableAction, week:number, env:NewsEnvironment) {
  if (!Object.hasOwn(deskMinutes,action) || owner.location !== 'news' || env.heldJob(owner)?.venue === 'news' || env.venueBlock) {
    return 'Visit CBC during your active week to use the Press Desk.'
  }
  if (action === 'cbcRival' && !players.some(player => player.id !== owner.id)) return 'Available in multiplayer games.'
  if (action === 'cbcCorrection' && !correctionCase(owner,desk,week,env)) return 'You need an eligible headline to demand a correction.'
  if (owner.newsDesk?.actionWeek === week && owner.newsDesk.used.includes(action)) return 'You already did this at CBC this week.'
  if (owner.minutes < deskMinutes[action]) return action === 'cbcRival'
    ? rivalInvestigationTimeBlock : 'You need one hour left this week.'
}

export function newsProjection(owner:NewsOwner, desk:NewsDesk, players:readonly NewsOwner[], week:number, env:NewsEnvironment) {
  const incident = correctionCase(owner,desk,week,env)
  const job = env.heldJob(owner)
  return {
    available:owner.location === 'news' && job?.venue !== 'news' && !env.venueBlock,
    actions:(Object.keys(deskMinutes) as AvailableAction[]).map(type => ({
      type,minutes:deskMinutes[type],blocked:actionBlock(owner,desk,players,type,week,env),
    })),
    lead:job && {title:job.title,venue:job.venue},
    targets:players.filter(player => player.id !== owner.id).map(({id,name}) => ({id,name})),
    correction:incident && {venue:incident.venue,title:incident.title,through:incident.through},
    tipPayout:tipPayout(env),
    hardshipPayout:newsHardshipPayout(owner,week,env),
  }
}

export function runNewsAction(owner:NewsOwner, desk:NewsDesk, players:readonly NewsOwner[], action:NewsAction,
  week:number, env:NewsEnvironment):NewsResult {
  const blocked = actionBlock(owner,desk,players,action.type,week,env)
  if (blocked) return {ok:false,reason:blocked}
  const target = action.type === 'cbcRival' ? players.find(player => player.id === action.target && player.id !== owner.id) : undefined
  if (action.type === 'cbcRival' && !target) return {ok:false,reason:'Choose another player for the investigation.'}
  const minutes = deskMinutes[action.type]
  owner.minutes -= minutes
  const employer = action.type === 'cbcTip' ? env.heldJob(owner) : undefined
  if (action.type === 'cbcTip' && !employer) return {ok:true,minutes,message:'You have no job to report on.',speech:'You have no job! What a waste of time!'}
  const state = wallet(owner)
  if (state.actionWeek !== week) {
    state.actionWeek = week
    state.used = []
  }
  state.used.push(action.type)
  if (employer) {
    desk.employerTips.push({week:week+1,source:owner.id,job:snap(employer)})
    const amount = tipPayout(env)
    owner.cash += amount
    return {ok:true,minutes,amount,message:'CBC paid '+money(amount)+' for your tip about '+venueName(employer.venue)+'.',
      speech:'We’ll check the tip before it goes to air.'}
  }
  if (action.type === 'cbcHardship') {
    const amount = newsHardshipPayout(owner,week,env)
    owner.cash += amount
    state.hardshipFollowUpWeek = week+1
    state.hardshipJobTier = env.heldJob(owner)?.tier ?? 1
    return {ok:true,minutes,amount,message:'CBC paid for your hardship interview.',
      speech:'We can pay for your time. Can we get a shot of you looking out the window?'}
  }
  if (action.type === 'cbcCorrection') {
    const incident = correctionCase(owner,desk,week,env)!
    const shortened = env.random() < 0.5
    incident.corrected = true
    incident.through += shortened ? -1 : 1
    return {ok:true,minutes,message:'Coverage of '+venueName(incident.venue)+' was '+(shortened ? 'shortened' : 'extended')+' by one week.',
      speech:shortened ? 'Your correction made the evening edition.' : 'Your correction put the story back on the front page.',
      emergency:incident.jobId ? {jobId:incident.jobId,through:incident.through} : undefined}
  }
  desk.rivalTips.push({week:week+1,source:owner.id,target:target!.id})
  return {ok:true,minutes,message:'CBC accepted your tip for investigation.',speech:'We’ll look into it and let you know what we find.'}
}

function dismissSnapshot(owner:NewsOwner, snapshot:JobSnapshot|undefined, week:number, env:NewsEnvironment) {
  const held = env.heldJob(owner)
  if (!snapshot || !held || held.id !== snapshot.id || held.version !== snapshot.version || !env.dismiss(owner,snapshot,week)) return
  wallet(owner).lastCbcDismissalWeek = week
  return held
}

function resolveEmployer(due:EmployerTip[], players:Map<number,NewsOwner>, week:number, canPublish:boolean,
  canProtest:boolean, env:NewsEnvironment):NewsPublication|undefined {
  const eligible = due.filter(tip => players.has(tip.source))
  if (!eligible.length) return
  const selected = canPublish ? pick(eligible,env.random) : undefined
  for (const tip of eligible) {
    if (tip === selected) continue
    failedTip(players.get(tip.source)!,week,'CBC employer tip',canPublish ? 'crowded' : 'preempted')
  }
  if (!selected) return
  const seller = players.get(selected.source)!
  const job = env.job(selected.job.id)
  if (!job) {
    failedTip(seller,week,'CBC employer tip','unpublished')
    return
  }
  const chance = 0.16 + 0.02*(job.tier-1)
  const roll = env.random()
  if (roll >= chance && roll < chance+0.25) {
    wallet(seller).lastFalseTip = week
    failedTip(seller,week,'CBC employer tip','falseTip')
    return
  }
  if (roll >= chance || job.permanentlyClosed) {
    failedTip(seller,week,'CBC employer tip','unpublished')
    return
  }
  const {venue} = job
  const name = venueName(venue)
  const protest = env.random() < 0.25 && canProtest && !isApartment(venue) && venue !== parkHome
  const choices = scandals.filter(entry => entry.jobId !== job.id && entry.venue === venue && env.job(entry.jobId))
  const scandal = pick(choices,env.random)
  const dismissed = env.random() < 0.20 ? dismissSnapshot(seller,selected.job,week,env) : undefined
  const headline = pick(employerHeadlines,env.random)(name)
  const outcome = dismissed ? name+' traced the tip to you and dismissed you as '+dismissed.title+'.'
    : 'CBC published your tip about '+name+'.'
  pushNotice(seller,week,'CBC employer tip',outcome+(protest ? ' Protests closed the workplace and its street this week.' : ''))
  return {
    title:protest ? headline+'. Protests Erupt' : headline,info:protest ? 'A protest closed the workplace and its approach.'
      : 'CBC published a verified employer tip.',kind:'employer',venue,protest,briefing:true,
    jobId:protest ? undefined : scandal?.jobId,relatedJobs:protest ? undefined : scandal?.relatedJobs && [...scandal.relatedJobs],
  }
}

export function newsHiringPenaltyWeeks(tier:number, random:()=>number, penalty:Penalty='standard') {
  const [min,max] = hiringRanges[Math.max(0,Math.min(hiringRanges.length-1,tier-1))]
  return Math.max(1,Math.round((min+Math.floor(random()*(max-min+1))) * penalties[penalty]))
}

export function newsHiringRetry(owner:NewsOwner, week:number, tier:number, cleanWeeks=0) {
  const state = owner.newsDesk
  if (!state) return
  const block = (state.tierBlockedThrough[tier] ?? 0) + 1
  const record = Math.max(state.lastCbcDismissalWeek ?? -Infinity,state.lastFalseTip ?? -Infinity) + cleanWeeks
  const retry = Math.max(block,record)
  return retry > week ? retry : undefined
}

export function resolveNewsFollowUps(players:readonly NewsOwner[], week:number, env:NewsEnvironment, penalty:Penalty='standard') {
  for (const owner of players) {
    const state = owner.newsDesk
    const followUp = state?.rivalFollowUp
    if (!state || !followUp || followUp.week > week) continue
    delete state.rivalFollowUp
    if (!followUp.confirmed) {
      const job = followUp.job && env.job(followUp.job.id)
      let amount = 0
      if (env.random() < 0.8) amount = job ? job.hourly * 21 * newsHiringPenaltyWeeks(job.tier,env.random,penalty) : 2500
      pushNotice(owner,week,'CBC Retracts Its Story','CBC has retracted its story about you.',{amount})
      continue
    }
    const held = env.heldJob(owner)
    const preferred = held && held.hiredWeek === week-1 ? snap(held) : followUp.job
    const lost = dismissSnapshot(owner,preferred,week,env) ?? dismissSnapshot(owner,held && snap(held),week,env)
    const title = 'Fallout From the CBC Report'
    if (!lost) {
      pushNotice(owner,week,title,'You have no job to lose, but your reputation may take time to recover.')
      continue
    }
    const duration = newsHiringPenaltyWeeks(lost.tier,env.random,penalty)
    const through = Math.max(state.tierBlockedThrough[lost.tier] ?? 0,week+duration-1)
    state.tierBlockedThrough[lost.tier] = through
    pushNotice(owner,week,title,'You lost your '+lost.title+' job at '+venueName(lost.venue)+'.',{recoveryWeeks:through-week+1})
  }
}

function resolveRival(due:RivalTip[], players:Map<number,NewsOwner>, week:number, canPublish:boolean, env:NewsEnvironment) {
  const groups = new Map<number,RivalTip[]>()
  for (const tip of due) {
    const seller = players.get(tip.source)
    const target = players.get(tip.target)
    if (!seller) continue
    if (!canPublish || !target) {
      failedTip(seller,week,'CBC rival tip','unavailable')
      continue
    }
    const group = groups.get(tip.target)
    if (group) group.push(tip)
    else groups.set(tip.target,[tip])
  }
  let publication:NewsPublication|undefined
  for (const [id,stories] of groups) {
    const rival = players.get(id)!
    const title = 'Your Tip About '+rival.name
    if (publication) {
      for (const {source} of stories) failedTip(players.get(source)!,week,title,'dropped')
      continue
    }
    const sources = new Set(stories.map(({source}) => source)).size
    const confirmedChance = Math.min(0.65,1/3 + 0.08*(sources-1))
    const airingChance = (1+confirmedChance)/2
    const roll = env.random()
    if (roll >= airingChance) {
      for (const {source} of stories) failedTip(players.get(source)!,week,title,'unfounded')
      continue
    }
    const job = env.heldJob(rival)
    const matching = job && workplaceHeadlines(job.venue)
    const headline = pick(matching?.length ? matching : rivalHeadlines,env.random)(rival.name)
    wallet(rival).rivalFollowUp = {week:week+1,confirmed:roll<confirmedChance,job:job && snap(job)}
    publication = {title:headline,info:'CBC is investigating the story.',kind:'rival',target:id,briefing:true}
  }
  return publication
}

function openCase(desk:NewsDesk, incident:Incident, week:number) {
  const id = desk.nextCaseId++
  desk.cases.push({...incident,id,through:week+2})
  desk.activeCaseId = id
}

export function eventNewsIncident(events:RoundEvents|undefined, bankHeadline?:string):Incident|undefined {
  if (!events) return bankHeadline ? {venue:'bank',title:bankHeadline} : undefined
  if (events.civic) {
    const civic = events.civic
    return {venue:civic.venue,title:civic.headline,jobId:'jobId' in civic ? civic.jobId : undefined}
  }
  if (events.warehouseClosedThisWeek || events.roadScene === 'picket') {
    return {venue:'warehouse',title:events.news?.title ?? 'Warehouse access closed'}
  }
  if (bankHeadline) return {venue:'bank',title:bankHeadline}
}

export function resolveNewsWeek(desk:NewsDesk, players:readonly NewsOwner[], week:number, env:NewsEnvironment,
  options:NewsOptions = {}):NewsPublication|undefined {
  if (desk.lastPreparedWeek >= week) return
  desk.lastPreparedWeek = week
  desk.cases = desk.cases.filter(incident => incident.through >= week)
  delete desk.activeCaseId
  const roster = new Map(players.map(player => [player.id,player]))
  const dueEmployer = desk.employerTips.filter(tip => tip.week <= week)
  desk.employerTips = desk.employerTips.filter(tip => tip.week > week)
  const dueRival = desk.rivalTips.filter(tip => tip.week <= week)
  desk.rivalTips = desk.rivalTips.filter(tip => tip.week > week)
  const occupied = options.occupiedHeadline || Boolean(options.incident)
  const employer = resolveEmployer(dueEmployer,roster,week,!occupied,options.canProtest !== false,env)
  resolveNewsFollowUps(players,week,env,options.penalty)
  const rival = resolveRival(dueRival,roster,week,!occupied && !employer,env)
  if (options.incident) openCase(desk,options.incident,week)
  else if (employer?.venue) openCase(desk,{venue:employer.venue,title:employer.title,jobId:employer.jobId},week)
  const publication = employer ?? rival
  if (publication || occupied) return publication
  const active = desk.cases.at(-1)
  if (!active) return
  desk.activeCaseId = active.id
  return {title:'Questions Linger at '+venueName(active.venue),info:'CBC is following earlier coverage.',
    kind:'followup',venue:active.venue,briefing:false}
}

export function applyNewsPublication(events:RoundEvents, publication:NewsPublication|undefined, previous?:RoundEvents, grid = false):RoundEvents {
  if (!publication || events.news) return events
  if (publication.protest && publication.venue) return withWorkplaceProtest(events,publication.venue,publication.title,previous,grid)
  const news = {title:publication.title,info:publication.info}
  const civic = publication.jobId && publication.venue
    ? {venue:publication.venue,headline:publication.title,jobId:publication.jobId,relatedJobs:publication.relatedJobs ?? []}
    : null
  return {...events,news,briefing:publication.briefing ? news : null,publicEvent:'civic',civic}
}

export function resolveHardshipFollowUp(owner:NewsOwner & {happiness:number}, week:number,
  currentJobTier:number, random:()=>number, env:NewsPricing = {}):TimeLoss|undefined {
  const state = owner.newsDesk
  if (!state || state.hardshipFollowUpWeek === undefined || state.hardshipFollowUpWeek > week) return
  const tier = state.hardshipJobTier ?? currentJobTier
  delete state.hardshipFollowUpWeek
  delete state.hardshipJobTier
  const seniority = Math.max(0,Math.min(1,(tier-1)/9))
  const donationChance = 0.35-0.15*seniority
  const backlashChance = 0.10+0.30*seniority
  const title = 'CBC Profiles '+owner.name
  const roll = random()
  if (roll < donationChance) {
    const minimum = Math.round(env.balanced ? 30-20*seniority : 20-15*seniority)
    const maximum = Math.round(env.balanced ? 75-45*seniority : 50-30*seniority)
    const dollars = minimum+Math.floor(random()*(maximum-minimum+1))
    const amount = newsPayment(env,dollars*100)
    pushNotice(owner,week,title,'Viewers were moved by your story. They sent donations to help you get back on your feet.',
      {amount,donation:true,hardshipFollowUp:true})
  } else if (roll < donationChance+backlashChance) {
    const happinessLost = Math.min(3,owner.happiness)
    const minutesLost = Math.min(180,owner.minutes)
    owner.happiness -= happinessLost
    owner.minutes -= minutesLost
    const hiding = isApartment(owner.home) ? 'hiding in your apartment' : 'keeping out of sight near home'
    pushNotice(owner,week,title,'People harassed you on the street after seeing your story. The backlash left you stressed.'+
      (minutesLost ? ' You lost time '+hiding+'.' : ''),{happinessLost,minutesLost,hardshipFollowUp:true})
    if (minutesLost) return {reason:hiding+' after the CBC backlash',minutes:minutesLost}
  } else {
    pushNotice(owner,week,title,'Nobody was moved by your story.',{hardshipFollowUp:true})
  }
}

export function collectNewsNotices(owner:NewsOwner, week:number) {
  const state = owner.newsDesk
  if (!state) return []
  const due = state.notices.filter(notice => notice.week <= week)
  state.notices = state.notices.filter(notice => notice.week > week)
  for (const notice of due) owner.cash += notice.amount ?? 0
  return due
}

