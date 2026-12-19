import source from './career-data.json' with { type: 'json' }
import {careerStudyPlan, completedCourses, completedSubject, completedTrack, educationTracks, type CareerStudyRequirements, type Education} from './education.ts'
import {clubJobs} from './club.ts'

export type CareerTime = 'fast' | 'standard' | 'slow'
export const isCareerTime = (time:unknown): time is CareerTime => time === 'fast' || time === 'standard' || time === 'slow'
export type WorkEntry = {job:string; minutes:number; week:number; paid?:number}
type Requirement = {
  hours?:Record<string,number>
  course?:string
  degree?:boolean
  education?:{subjects?:string[]; tracks?:Record<string,number>}
  priorAny?:{ids:string[]; hours:number; title?:string}
  foodExperienceWaiverChance?:number
  cleanWeeks?:number
}
type Injury = {chance:number; damage:number; lasting:number; message:string; hazard:string}
type Job = {id:string; venue:string; title:string; hourly:number; tier:number; description:string; industry?:string; chauffeur?:boolean;
  requires?:Requirement; role?:unknown; injury?:Injury; injuries?:Injury[]}
type PointRequirement = {title:string;required:number;sourceIds?:string[]}

const definitions = (source.jobs as Array<Omit<Job,'hourly'> & {hourlyCents:number}>).map(({hourlyCents,...job}) => ({
  ...job,hourly:hourlyCents,
}))
export const unemployed = 'unemployed'
export const jobs: Readonly<Record<string,Job>> = {
  ...Object.fromEntries(definitions.map(job => [job.id,job])),
  ...Object.fromEntries(clubJobs.map(job => [job.id,job])),
  [unemployed]:{id:unemployed,venue:'',title:'Unemployed',hourly:0,tier:0,description:'Apply at the Employment Office.'},
}
export const jobList: readonly Job[] = [...definitions,...clubJobs]
export const isJob = (id:unknown): id is string => typeof id === 'string' && id !== unemployed && Object.hasOwn(jobs,id)
const transfers:Readonly<Record<string,string[]>> = source.transfers
const pointRequirements:Readonly<Record<string,PointRequirement[]>> = source.points
export const hasPointGate = (job:string) => Boolean(pointRequirements[job])
const pointRates = source.rates as Readonly<Record<string,Record<string,number>>>
export const officeMinutes = 120
const halfWeightStarts = 80 * 60
const quarterWeightStarts = 160 * 60

export function weightedHours(history: readonly WorkEntry[], direct: ReadonlySet<string>, related: ReadonlySet<string>) {
  let newer = 0
  let minutes = 0
  for (let index = history.length - 1; index >= 0; index--) {
    const row = history[index]
    const end = newer + row.minutes
    const full = Math.max(0,Math.min(end,halfWeightStarts)-newer)
    const half = Math.max(0,Math.min(end,quarterWeightStarts)-Math.max(newer,halfWeightStarts))
    const credit = direct.has(row.job) ? 1 : related.has(row.job) ? 0.5 : 0
    minutes += (full + half/2 + (row.minutes-full-half)/4) * credit
    newer = end
  }
  return minutes / 60
}

function numericLine(name:string, done:number, needed:number, unit = '') {
  const amount = Math.round(Math.min(done,needed) * 100) / 100
  return {line:name + ' ' + amount + '/' + needed + (unit ? ' '+unit : ''), met:done + 1e-8 >= needed}
}

function educationRequirements(requirements:Requirement = {}):CareerStudyRequirements {
  const {course,degree,education} = requirements
  return {
    subjects:[...new Set([...(course ? [course] : []),...(education?.subjects ?? [])])],
    tracks:Object.entries(education?.tracks ?? {}),degree:Boolean(degree),
  }
}

export function hasEducationRequirements(job:Job) {
  const {subjects,tracks,degree} = educationRequirements(job.requires)
  return subjects.length > 0 || tracks.length > 0 || degree
}

function educationChecks(requirements:CareerStudyRequirements, education:Education) {
  const checks: {line:string;met:boolean}[] = []
  for (const subject of requirements.subjects) {
    const met = completedSubject(education,subject)
    checks.push({line:subject + (met ? ' completed' : ' required'),met})
  }
  for (const [track,needed] of requirements.tracks) {
    const name = educationTracks[track as keyof typeof educationTracks] ?? track
    checks.push(numericLine(name,completedTrack(education,track),needed))
  }
  if (requirements.degree) checks.push(numericLine('University Degree',completedCourses(education),8))
  return checks
}

const protectedClinical = new Set(['hospital:aide','hospital:nurse','hospital:charge-nurse','hospital:resident','hospital:physician','hospital:chief-physician'])
type Emergency = {relatedJobs:string[]}

function experienceChecks(job:Job, history:readonly WorkEntry[], speed:CareerTime, emergency?:Emergency) {
  const factor = source.careerTimeFactors[speed]
  const points = pointRequirements[job.id]
  if (points) {
    return points.map(({title,required,sourceIds}) => {
      const done = history.reduce((sum,row) => {
        if (sourceIds && !sourceIds.includes(row.job)) return sum
        return sum + (pointRates[row.job]?.[title] ?? 0) * row.minutes / 480
      },0)
      return numericLine(title,done,required*factor,'points')
    })
  }
  const fastHire = emergency && !protectedClinical.has(job.id)
  const extra = fastHire ? emergency.relatedJobs : []
  const threshold = (hours:number) => (fastHire ? Math.ceil(hours*3/5) : hours)*factor
  const related = new Set(protectedClinical.has(job.id) ? [] : transfers[job.id] ?? [])
  const direct = Object.entries(job.requires?.hours ?? {}).map(([id,required]) =>
    numericLine(jobs[id]?.title ?? id,weightedHours(history,new Set([id,...extra]),related),threshold(required),'h'))
  const prior = job.requires?.priorAny
  if (prior) {
    const title = prior.title ?? prior.ids.map(id => jobs[id]?.title ?? id).join(' or ')
    direct.push(numericLine(title,weightedHours(history,new Set([...prior.ids,...extra]),related),threshold(prior.hours),'h'))
  }
  return direct
}

export function officeOffer(job:Job, education:Education, history:readonly WorkEntry[], speed:CareerTime,
  version:number, available:boolean, alreadyHeld:boolean, minutes:number, reapplyWeek?:number, emergency?:Emergency) {
  const blocked = alreadyHeld ? 'You already hold this job.' : !available ? 'No opening this week.'
    : minutes <= 0 ? 'No time left this week.' : undefined
  return {
    id:job.id,venue:job.venue,title:job.title,hourly:job.hourly,tier:job.tier,description:job.description,
    version,available,blocked,hazard:jobHazardNote(job),education:educationChecks(educationRequirements(job.requires),education),
    experience:experienceChecks(job,history,speed,emergency),reapplyWeek,
  }
}

const planTracks:Readonly<Record<string,string[]>> = {leaky:['engineering','science'],techno:['technology'],hospital:['healthcare'],bank:['management']}
const planSubjects:Readonly<Record<string,string[]>> = {'techno:junior':['Computer Networks','Data Structures'],'hospital:aide':['Anatomy']}

export function officeCareerPlan(job:Job, education:Education, offer:ReturnType<typeof officeOffer>, studyPercent:number,
  bookTime:(base:number,subject:string)=>number, priceFor:(base:number)=>number) {
  return {
    ...careerStudyPlan(education,educationRequirements(job.requires),{tracks:planTracks[job.venue] ?? [],subjects:planSubjects[job.id] ?? []},
      studyPercent,bookTime,priceFor),
    educationRequired:Boolean(offer.education.length),educationMet:offer.education.every(check => check.met),
    experience:offer.experience,pooledExperience:hasPointGate(job.id),
  }
}

export function officeDecision(job:Job, offer:ReturnType<typeof officeOffer>, history:readonly WorkEntry[], random:()=>number) {
  const reasons:string[] = []
  if (offer.education.some(check => !check.met)) reasons.push('Education requirements unmet.')
  if (offer.experience.some(check => !check.met)) reasons.push('Not enough experience.')
  if (reasons.length) return reasons.join(' ')
  if (offer.reapplyWeek) return `Recent dismissal on your work record. Reapply in Week ${offer.reapplyWeek}.`
  const waiver = job.requires?.foodExperienceWaiverChance
  if (waiver !== undefined && !history.some(row => jobs[row.job]?.industry === 'food') && random() >= waiver) {
    return 'Food experience preferred.'
  }
}

const injuriesFor = (job:Job) => job.injuries ?? (job.injury ? [job.injury] : [])

export function jobHazardNote(job:Job) {
  const hazards = injuriesFor(job).map(({hazard})=>hazard)
  if (hazards.length) return `Work ${hazards.length===1 ? 'hazard' : 'hazards'} · ${hazards.join(', ')}`
}

export function workInjury(job:Job,minutes:number,random:()=>number) {
  const injuries = injuriesFor(job)
  const total = injuries.reduce((chance,injury)=>chance+injury.chance,0)
  if (!total) return
  const shiftRisk = 1-(1-total)**(minutes/480)
  let roll = random()
  for (const injury of injuries) {
    roll -= shiftRisk*injury.chance/total
    if (roll < 0) return injury
  }
}

