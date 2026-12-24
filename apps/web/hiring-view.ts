import {duration,locationById,money,type projectPlayer} from '../../packages/game-core/index.ts'
import {type HiringAction,type HiringChannel,type hiringProjection} from '../../packages/game-core/hiring.ts'
import {escape} from './ui-assets.ts'
import {action,heading} from './ui-controls.ts'
import {careerPlanAction,jobDescriptionMarkup,jobRequirementMarkup,jobVacancyMarkup} from './career-view.ts'
import {employerSearchField,matchesEmployer} from './employer-search.ts'
import {workHazardMarkup} from './work-view.ts'
import type {ComprehensiveInfoPreference,JobDisplayPreferences} from './presentation-settings.ts'

export type OnlineChannel = Exclude<HiringChannel,'office'>
type Job = NonNullable<ReturnType<typeof projectPlayer>>['career']['offers'][number] & {vacancySerial:number}
type Hiring = ReturnType<typeof hiringProjection> & {jobs:Job[]}
type HiringPlayer = Pick<NonNullable<ReturnType<typeof projectPlayer>>,'career'|'hiring'|'location'|'version'>
type HiringDisplayPreferences = JobDisplayPreferences & ComprehensiveInfoPreference
export type HiringDraft = {selection:string|null;tab:'jobs'|'applications';venue:string;employer:string}
export const newHiringDraft = ():HiringDraft => ({selection:null,tab:'jobs',venue:'',employer:''})
export type HiringReview = {title:string;job:string;details:string;confirm:string;command:HiringAction & {quoteVersion:number}}

const venueName = (venue:string) => locationById.get(venue)?.name ?? venue
const jobName = (job:Job) => job.title+' at '+venueName(job.venue)

export function hiringLink(channel:OnlineChannel, label = 'Job Applications',extra = '') {
  return action('open-hiring',label,`data-hiring-channel="${channel}" ${extra}`)
}

function applicationDetails(hiring:Hiring,job:Job,channel:OnlineChannel,preferences:HiringDisplayPreferences,
  includeEmpty:boolean,planTarget?:string,currentJob?:string) {
  const terms = hiring.channels.find(item => item.channel === channel)!
  const offer = hiring.offers.find(item => item.job === job.id)
  const pending = hiring.pending.find(item => item.job === job.id)
  const senior = hiring.senior.some(item => item.job === job.id)
  const watched = hiring.watched.includes(job.id)
  const saved = hiring.results[job.id]
  const blocked = terms.blocked || (pending ? 'Online application pending.'
    : senior ? 'In-person application pending.'
      : hiring.onlineSlots >= hiring.maxOnline ? 'Five online applications or offers are active.'
        : job.hiringBlock)
  return `<h3>${escape(job.title)}</h3><p>${escape(venueName(job.venue))} · ${money(job.hourly)}/hour</p>
    ${preferences.showComprehensiveInfo ? jobVacancyMarkup(job) : ''}
    ${preferences.showJobDescriptions ? jobDescriptionMarkup(job.description) : ''}
    ${workHazardMarkup(job.hazard)}
    ${preferences.showJobRequirements ? jobRequirementMarkup(job,includeEmpty) : ''}
    ${careerPlanAction(job,planTarget)}
    ${saved?.message ? `<p>${escape(saved.message)}</p>` : ''}
    ${pending ? `<p>Decision due Week ${pending.dueWeek}.</p>` : ''}
    ${currentJob === job.id ? '<p>You hold this job. Visit the Employment Office to request a raise in person.</p>'
      : offer ? action('review-job-offer','Accept offer',`class="primary"${hiring.acceptedOnline || job.hiringBlock ? ' disabled' : ''}`)
      : `<p>Application fee ${money(terms.fee)} · Time ${duration(terms.minutes)}</p>
        ${blocked ? `<p>${escape(blocked)}</p>` : ''}
        ${action('file-online-job','Apply online',`class="primary"${blocked ? ' disabled' : ''}`)}`}
    ${hiring.access.watch ? action('watch-job',watched ? 'Stop watching' : 'Watch vacancy',
      `aria-pressed="${watched}"${!watched && hiring.watched.length >= hiring.maxWatches ? ' disabled' : ''}`) : ''}`
}

export function hiringPanel(player:HiringPlayer,channel:OnlineChannel,draft:HiringDraft,result:string,preferences:HiringDisplayPreferences,navigation = '') {
  const {hiring} = player
  if (!hiring.access[channel]) return ''
  const picked = hiring.jobs.find(job => job.id === draft.selection)
  const current = new Set([...Object.keys(hiring.results),...hiring.watched,...hiring.senior.map(item => item.job)])
  const venues = [...new Set(hiring.jobs.map(job => job.venue))].sort((a,b) => venueName(a).localeCompare(venueName(b)))
  const visible = hiring.jobs.filter(job => draft.tab === 'applications' ? current.has(job.id) :
    (!draft.venue || draft.venue === job.venue) && matchesEmployer(venueName(job.venue),draft.employer))
  const catalog = visible.length ? visible.map(job =>
    `<button type="button" class="catalog-item job-row" data-hiring-job="${escape(job.id)}"
      aria-label="${escape(jobName(job))}" aria-pressed="${picked?.id === job.id}">
      <span><b>${escape(job.title)}</b><small>${escape(venueName(job.venue))}</small></span>
      <strong>${escape(hiring.results[job.id]?.status ?? (hiring.watched.includes(job.id) ? 'Watched' : ''))}</strong>
    </button>`).join('') : '<p>No jobs to show.</p>'
  return `<section class="overlay venue career-venue hiring private" data-hiring-channel="${channel}" role="dialog" aria-label="Job Applications">
    ${heading('Job Applications','close-hiring','Close Job Applications')}${navigation}
    <div class="venue-content unstaffed">
      <aside class="rail"><nav aria-label="Application views">
        ${action('hiring-jobs','Job listings',`aria-pressed="${draft.tab === 'jobs'}"`)}
        ${action('hiring-applications','Applications and offers',`aria-pressed="${draft.tab === 'applications'}"`)}
      </nav><p>Active applications and offers ${hiring.onlineSlots}/${hiring.maxOnline}</p>
      ${hiring.access.watch ? `<p>Watched vacancies ${hiring.watched.length}/${hiring.maxWatches}</p>` : ''}
      ${draft.tab === 'jobs' ? `<label>Workplace <select name="hiring-venue"><option value="">All workplaces</option>${venues.map(venue =>
        `<option value="${escape(venue)}"${draft.venue === venue ? ' selected' : ''}>${escape(venueName(venue))}</option>`).join('')}</select></label>
        ${employerSearchField('remote-employer',draft.employer)}` : ''}</aside>
      <section class="catalog career-catalog hiring-catalog" aria-label="Online job listings">${catalog}</section>
      <aside class="right-rail hiring-details" aria-label="Application details">${result ? `<p role="status" class="purchase">${escape(result)}</p>` : ''}
        ${picked ? applicationDetails(hiring,picked,channel,preferences,channel !== 'computer' || player.location !== 'library',
          player.career.planTarget?.id,player.career.marketWages ? player.career.job : undefined) : ''}</aside>
    </div>
  </section>`
}

export function reviewOnlineHiring(player:HiringPlayer,jobId:string|null,channel:OnlineChannel,accept:boolean):HiringReview|undefined {
  if (player.career.marketWages && jobId === player.career.job) return
  const {hiring,version:quoteVersion} = player
  const job = hiring.jobs.find(item => item.id === jobId)
  if (!job || job.hiringBlock || !hiring.access[channel]) return
  const label = jobName(job)
  if (accept) {
    if (hiring.acceptedOnline || !hiring.offers.some(offer => offer.job === job.id)) return
    return {title:'Review job offer',job:label,details:'Accepting this offer declines your other online offers this week.',
      confirm:'Confirm job offer',command:{type:'acceptJobOffer',job:job.id,channel,quoteVersion}}
  }
  const terms = hiring.channels.find(item => item.channel === channel)!
  if (terms.blocked || hiring.onlineSlots >= hiring.maxOnline || hiring.pending.some(item => item.job === job.id) ||
      hiring.senior.some(item => item.job === job.id) || hiring.offers.some(item => item.job === job.id)) return
  return {title:'Review online application',job:label,details:'Application fee '+money(terms.fee)+' · Time '+duration(terms.minutes),
    confirm:'Confirm online application',command:{type:'fileJobApplication',job:job.id,channel,quoteVersion,
      vacancyVersion:job.version,vacancySerial:job.vacancySerial}}
}

export function hiringConfirmation(review:HiringReview,cancel:string) {
  return `<section class="overlay confirm private" role="dialog" aria-label="${review.title}">
    ${heading(review.title,cancel,'Close application review')}
    <div class="review-content"><p>${escape(review.job)}</p><p>${escape(review.details)}</p>
    <footer>${action(cancel,'Cancel')}${action('confirm-hiring',review.confirm,'class="primary"')}</footer></div></section>`
}
