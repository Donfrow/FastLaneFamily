import {isV24} from './release.ts'
import {duration,money} from '../../packages/game-core/index.ts'
import type {ClubAction,clubProjection} from '../../packages/game-core/club.ts'
import {escape} from './ui-assets.ts'
import {action} from './ui-controls.ts'
import {jobDescriptionMarkup} from './career-view.ts'
import type {JobDisplayPreferences} from './presentation-settings.ts'

type Club = ReturnType<typeof clubProjection>
type ClubPlayer = {club:Club|null;minutes:number;version:number}
type Role = Club['roles'][number]
export type ClubRequest = 'cover'|'relax'|'shift'|'week'

function roleDetails({job,experience,hireHealth,workHealth,possibleWaiver,blocked}:Role,preferences:Partial<JobDisplayPreferences>) {
  const requirements = `${experience ? `<p>${escape(experience.title)} experience ${Math.floor(experience.hours*10)/10}/${experience.required}h
    ${experience.recentWeeks ? ' in the last '+experience.recentWeeks+' weeks' : ''}</p>` : ''}
    ${hireHealth ? `<p>Hiring health ${hireHealth}% · Working health ${workHealth}%</p>` : ''}
    ${possibleWaiver ? '<p>A weekly hiring exception may waive the Retail experience requirement.</p>' : ''}`
  return `<div class="item-details"><h3>${escape(job.title)}</h3>
    <p>${money(job.hourly)}/hour + tips</p>${preferences.showJobDescriptions ? jobDescriptionMarkup(job.description) : ''}
    ${preferences.showJobRequirements && (experience || hireHealth || possibleWaiver) ? `<div class="job-requirements">${requirements}</div>` : ''}
    ${blocked ? `<p>${escape(blocked)}</p>` : ''}
    <p>Apply at the Employment Office.</p></div>`
}

const showBlock = (blocked:string|undefined) => blocked ? `<p>${escape(blocked)}</p>` : ''

export function clubSections(player:ClubPlayer,category:string|null,selected:string|null,
  preferences:Partial<JobDisplayPreferences>,showStats = true,showTimes = true) {
  if (!player.club) return
  const {cover,relax,work,roles,stats} = player.club
  const browsing = category === 'roles'
  const categories = `<nav aria-label="Categories">
    ${action('club-tab','Services',`data-club-tab="services" aria-pressed="${!browsing}"`)}
    ${action('club-tab','Club roles',`data-club-tab="roles" aria-pressed="${browsing}"`)}
  </nav>`
  const time = (minutes:number) => showTimes ? ` aria-description="${duration(minutes)}"` : ''
  const controls = `<div class="club-services" aria-label="Club activities">
    ${cover.paid ? action('club-action','Cover paid','disabled') : action('club-action','Pay cover · '+money(cover.price),
      `data-club-action="cover"${cover.blocked ? ' disabled' : ''}`)+showBlock(cover.blocked)}
    ${work.job ? `<p>${escape(work.job.title)} · ${money(work.job.hourly)}/hour + tips</p>
      ${action('club-action','Work shift',`data-club-action="shift"${time(work.minutes)}${work.blocked ? ' disabled' : ''}`)}
      ${action('club-action',isV24() ? 'Work for Week' : 'Work rest of week',`data-club-action="week"${time(player.minutes)}${work.blocked ? ' disabled' : ''}`)}
      ${showBlock(work.blocked)}` : ''}
    ${action('club-action','Relax · '+money(relax.price),`data-club-action="relax"${time(relax.minutes)}${relax.blocked ? ' disabled' : ''}`)}
    ${showBlock(relax.blocked)}
  </div>`
  if (browsing) {
    const picked = roles.find(role => role.job.id === selected)
    const catalog = roles.map(({job}) =>
      `<button class="catalog-item" data-club-role="${escape(job.id)}" aria-pressed="${selected === job.id}">
        <span>${escape(job.title)}</span><strong>${money(job.hourly)}/hour</strong></button>`).join('')
    return {categories,controls,catalog,details:picked ? roleDetails(picked,preferences) : ''}
  }
  const catalog = `<section class="club-context" aria-label="Club details">
    ${cover.paid ? '<p>Cover paid for this visit</p>' : `<p>Cover is ${money(cover.price)} per visit. The first Relax costs ${money(cover.price+relax.price)} including cover.</p>`}
    ${showStats ? `<p>${showTimes ? duration(relax.minutes)+' · ' : ''}Happiness +${Math.round(relax.happiness*10)/10}</p>` : ''}
    ${work.job ? `<p>Tip cap ${money(work.tipCap)}. Stage costumes are sold at Threads.</p>` : ''}
    ${stats ? `<p>Tips this week ${money(stats.tips)}</p>` : ''}
  </section>`
  return {categories,controls,catalog,details:''}
}

export function isClubRequest(value:string|undefined):value is ClubRequest {
  return value === 'cover' || value === 'relax' || value === 'shift' || value === 'week'
}

export function clubCommand(player:ClubPlayer,request:ClubRequest):(ClubAction & {quoteVersion:number})|undefined {
  if (!player.club) return
  const {cover,relax,work} = player.club
  const quoteVersion = player.version
  if (request === 'cover') {
    if (!cover.blocked) return {type:'payClubCover',quoteVersion}
    return
  }
  if (request === 'relax') {
    if (!relax.blocked) return {type:'relaxAtClub',quoteVersion}
    return
  }
  if (work.blocked || !work.job) return
  return {type:'workClub',allWeek:request === 'week',quoteVersion}
}

