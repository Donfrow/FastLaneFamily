import {isV24} from './release.ts'
import {duration,jobs,money,type projectPlayer} from '../../packages/game-core/index.ts'
import {action} from './ui-controls.ts'
import {escape} from './ui-assets.ts'
import './workplace.css'

type Player = NonNullable<ReturnType<typeof projectPlayer>>
const workplaces = new Set(['leaky','box-factory','cracker-factory','hernias-lumber','warehouse','techno'])
const primaryWorkShifts = new Set(['corner:cashier','poutine:crew','warehouse:picker'])
export const isSecondaryWorkRole = (job:string) => !primaryWorkShifts.has(job)
const warehouseClosure = 'Fulfillment Centre #4 has permanently closed.'

export const workHazardMarkup = (note?:string) => note ? `<p class="work-hazard">${escape(note)}</p>` : ''

export function retailWorkRole(player:Player,selection:string|null,showDescription = false) {
  const job = jobs[player.job]
  const title = escape(job.title)
  const terms = `${money(player.career.hourly)}/h · Tier ${job.tier}${job.chauffeur ? ' · Chauffeur access' : ''}`
  return {
    title:job.title,
    catalog:`<article class="workplace-role-card retail-work-card"><h3>${action('inspect-workplace-role',
      `<span>${title}</span><strong>${terms}</strong>`,
      `class="workplace-role-title" data-item="${escape(job.id)}" data-workplace-role="${escape(job.id)}"
      aria-label="${title}" aria-expanded="${selection === job.id}" aria-controls="retail-inspector"`)}</h3></article>`,
    body:`<p>${terms}</p>${job.industry ? `<p>Experience · ${escape(job.industry)}</p>` : ''}
      ${showDescription && job.description ? `<p class="job-description">${escape(job.description)}</p>` : ''}
      ${workHazardMarkup(player.workHazard)}`,
  }
}

export function workplaceSections(player:Player,venue:string,selection:string|null,closed:boolean,showDescription = false) {
  if (!workplaces.has(venue)) return null
  const job = jobs[player.job]
  if (closed) return {catalog:`<p class="workplace-context">${warehouseClosure}</p>`,details:''}
  if (job.venue !== venue) return {catalog:`<p class="workplace-context">${venue === 'techno'
    ? 'Visit the Employment Office to apply for jobs at Techno Bros.' : 'Visit the Employment Office to apply for jobs here.'}</p>`,details:''}
  const title = escape(job.title)
  const wage = money(player.career.hourly)+'/h'
  if (!isSecondaryWorkRole(job.id)) return {catalog:`<p class="workplace-context">Use Work to start your ${title} shift.</p>
    <p class="shift">${title} · ${wage}</p>`,details:''}
  const expanded = selection === job.id
  const catalog = `<p class="workplace-context">Select a job to see its pay and work a shift.</p>
    <article class="workplace-role-card"><h3>${action('inspect-workplace-role',`<span>${title}</span><strong>${wage}</strong>`,
      `class="workplace-role-title" data-item="${escape(job.id)}" data-workplace-role="${escape(job.id)}" aria-label="${title}"
      aria-expanded="${expanded}" aria-controls="workplace-role-inspector"`)}</h3></article>`
  const details = expanded ? `<div class="workplace-role-inspector item-details" id="workplace-role-inspector"><h3>${title}</h3><p>${wage}</p>
    ${showDescription && job.description ? `<p class="job-description">${escape(job.description)}</p>` : ''}
    ${workHazardMarkup(player.workHazard)}</div>` : '<div id="workplace-role-inspector" hidden></div>'
  return {catalog,details}
}

export function workActions(player:Player,venue:string,showTimes = true,closed = false,retail = false) {
  if (jobs[player.job].venue !== venue) return ''
  const blocked = player.workBlocked ?? (closed ? warehouseClosure : undefined)
  const disabled = blocked ? 'disabled' : ''
  const showDuration = showTimes && !blocked && player.minutes > 0
  const shift = duration(Math.min(8 * 60,player.minutes))
  const week = duration(player.minutes)
  const shiftLabel = retail ? 'Work' : 'Work shift'
  return action('work',showDuration ? `${shiftLabel} · ${shift}` : shiftLabel,
    `aria-label="Work shift" ${showDuration ? `aria-description="${shift}"` : disabled}`)
    +action('work-for-week',isV24() ? 'Work for Week' : retail ? 'Work For Week' : 'Work for week',
      `aria-label="Work for week" ${showDuration ? `aria-description="${week}" title="Work for week · ${week}"` : disabled}`)
    +workHazardMarkup(player.workHazard)
    +(blocked ? `<p>${escape(blocked)}</p>` : '')
}
