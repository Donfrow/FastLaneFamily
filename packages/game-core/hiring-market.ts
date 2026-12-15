type ScheduledJob = {id:string;venue:string;tier:number;requires?:unknown;role?:unknown;pointGates?:boolean}
export type HiringMarket = {week:number;midLevel:Record<string,number>;starterOpen:string[]}
type Vacancy = {occupied:boolean;blocked:boolean;emergency:boolean}

const primary = new Set(['corner:cashier','poutine:crew','warehouse:picker'])
const midLevel = (job:ScheduledJob) => !job.role && job.tier >= 5 && job.tier < 8
const routineCycle = 4

function phase(job:string,week:number) {
  let hash = 0
  for (const character of job) hash = Math.imul(hash,31)+character.charCodeAt(0)
  return (week+(hash>>>0))%routineCycle
}

const scheduledOpen = (job:ScheduledJob,week:number) => phase(job.id,week) < (job.tier >= 8 ? 2 : 3)

export function routineJobOpen(job:ScheduledJob,market:HiringMarket,emergency:boolean) {
  if (job.role || emergency || market.starterOpen.includes(job.id)) return true
  if (midLevel(job)) return market.midLevel[job.id] === market.week
  return scheduledOpen(job,market.week)
}

export function nextRoutineJobOpening(job:ScheduledJob,week:number) {
  // Middle-tier jobs are allocated against the vacancies that exist that week.
  if (job.role || midLevel(job)) return
  for (let offset = 1; offset <= routineCycle; offset++) {
    if (scheduledOpen(job,week+offset)) return week+offset
  }
}

export function prepareHiringMarket(jobs:readonly ScheduledJob[],week:number,seats:number,vacancy:(id:string)=>Vacancy,
  previous?:HiringMarket):HiringMarket {
  if (previous?.week === week) return previous
  const market:HiringMarket = {week,midLevel:{...previous?.midLevel},starterOpen:[]}
  const vacancies = jobs.map(job=>({job,...vacancy(job.id)})).filter(row=>!row.occupied && !row.blocked)
  const candidates = vacancies.filter(row=>midLevel(row.job))
  const byVenue = new Map<string,number>()
  const open = ({job}: {job:ScheduledJob})=>{
    market.midLevel[job.id] = week
    byVenue.set(job.venue,(byVenue.get(job.venue) ?? 0)+1)
  }
  for (const row of candidates.filter(row=>row.emergency)) open(row)
  const waiting = candidates.filter(row=>!row.emergency)
  const goal = Math.max(1,Math.floor(candidates.length*0.45))
  let opened = candidates.length-waiting.length
  while (opened < goal && waiting.length) {
    waiting.sort(({job:a},{job:b})=>
      (market.midLevel[a.id] ?? 0)-(market.midLevel[b.id] ?? 0) || (byVenue.get(a.venue) ?? 0)-(byVenue.get(b.venue) ?? 0) ||
      phase(a.id,week)-phase(b.id,week))
    open(waiting.shift()!)
    opened++
  }
  const starters = vacancies.filter(({job})=>!job.role && !job.requires && !job.pointGates && job.tier<=3)
  if (week === 1) market.starterOpen = starters.filter(({job})=>primary.has(job.id)).map(({job})=>job.id)
  let required = seats+1-starters.filter(({job,emergency})=>routineJobOpen(job,market,emergency)).length
  for (const {job,emergency} of starters) {
    if (required <= 0) break
    if (routineJobOpen(job,market,emergency)) continue
    market.starterOpen.push(job.id)
    required--
  }
  return market
}
