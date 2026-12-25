import {workShiftMinutes} from '../../packages/game-core/action-time.ts'
import {duration,jobs,money,type projectPlayer} from '../../packages/game-core/index.ts'
import {action,weeklyActions} from './ui-controls.ts'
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
  const catalog = `<p class="workplace-context">Select your job for shift details.</p>
    <article class="workplace-role-card"><h3>${action('inspect-workplace-role',`<span>${title}</span><strong>${wage}</strong>`,
      `class="workplace-role-title" data-item="${escape(job.id)}" data-workplace-role="${escape(job.id)}" aria-label="${title}"
      aria-expanded="${expanded}" aria-controls="workplace-role-inspector"`)}</h3></article>`
  const details = expanded ? `<div class="workplace-role-inspector item-details" id="workplace-role-inspector"><h3>${title}</h3><p>${wage}</p>
    ${showDescription && job.description ? `<p class="job-description">${escape(job.description)}</p>` : ''}
    ${workHazardMarkup(player.workHazard)}</div>` : '<div id="workplace-role-inspector" hidden></div>'
  return {catalog,details}
}

export function workActions(player:Player,venue:string,showTimes = true,closed = false) {
  if (jobs[player.job].venue !== venue) return ''
  const blocked = player.workBlocked ?? (closed ? warehouseClosure : undefined)
  const disabled = blocked ? 'disabled' : ''
  const showDuration = showTimes && !blocked && player.minutes > 0
  const shift = duration(workShiftMinutes(player.minutes))
  const week = duration(player.minutes)
  const single = action('work',showDuration ? `Work · ${shift}` : 'Work',
    `aria-label="Work shift" ${showDuration ? `aria-description="${shift}"` : disabled}`)
  return weeklyActions(single,'work-for-week','Work for week',
    showDuration ? `aria-description="${week}"` : disabled,showDuration ? `Work for week · ${week}` : 'Work for week')
    +workHazardMarkup(player.workHazard)
    +(blocked ? `<p>${escape(blocked)}</p>` : '')
}

export const dressWarning = 'You are not appropriately dressed for work.'

export function workGreeting(player:Player|null|undefined,venue:string) {
  if (!player || jobs[player.job]?.venue !== venue || player.workBlocked) return
  if (venue === 'bare' && player.clubOutfit) return
  const clothes = player.retail.clothes.find(item=>item.active)
  if ((clothes?.maxJobTier ?? 0) < jobs[player.job].tier) return dressWarning
}
