import {duration,money} from '../../packages/game-core/index.ts'
import type {ClubAction,clubProjection} from '../../packages/game-core/club.ts'
import {escape} from './ui-assets.ts'
import {action,weeklyActions} from './ui-controls.ts'

type Club = ReturnType<typeof clubProjection>
type ClubPlayer = {club:Club|null;minutes:number;version:number}
export type ClubRequest = 'cover'|'relax'|'shift'|'week'

const showBlock = (blocked:string|undefined) => blocked ? `<p>${escape(blocked)}</p>` : ''

export function clubSections(player:ClubPlayer,showStats = true,showTimes = true) {
  if (!player.club) return
  const {cover,relax,work,stats} = player.club
  const categories = ''
  const time = (minutes:number) => showTimes ? ` aria-description="${duration(minutes)}"` : ''
  const controls = `<div class="club-services" aria-label="Club activities">
    ${cover.paid ? action('club-action','Cover paid','disabled') : action('club-action','Pay cover · '+money(cover.price),
      `data-club-action="cover"${cover.blocked ? ' disabled' : ''}`)+showBlock(cover.blocked)}
    ${work.job ? `<p>${escape(work.job.title)} · ${money(work.job.hourly)}/hour + tips</p>
      ${weeklyActions(action('club-action','Work',`aria-label="Work shift" data-club-action="shift"${time(work.minutes)}${work.blocked ? ' disabled' : ''}`),
        'club-action','Work for Week',`data-club-action="week"${time(player.minutes)}${work.blocked ? ' disabled' : ''}`)}
      ${showBlock(work.blocked)}` : ''}
    ${action('club-action','Relax · '+money(relax.price),`data-club-action="relax"${time(relax.minutes)}${relax.blocked ? ' disabled' : ''}`)}
    ${showBlock(relax.blocked)}
  </div>`
  const catalog = `<section class="club-context" aria-label="Club details">
    ${cover.paid ? '<p>Cover paid for this visit</p>' : `<p>Cover is ${money(cover.price)} per visit. The first Relax costs ${money(cover.price+relax.price)} including cover.</p>`}
    ${showStats ? `<p>${showTimes ? duration(relax.minutes)+' · ' : ''}Happiness +${Math.round(relax.happiness*10)/10}</p>` : ''}
    ${work.job ? `<p>Tips average ${money(work.averageHourlyTips)}/hour and vary with the crowd each shift. Late shifts cost recovery time next week.${work.job.role.workHealth ? " Health and stage costumes affect tips." : ""}</p>` : ''}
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

