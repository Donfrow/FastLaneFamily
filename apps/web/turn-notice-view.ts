import {duration,jobs,locationById,money,type projectPlayer} from '../../packages/game-core/index.ts'
import {homeName} from './housing-view.ts'
import type {TurnNoticeSound} from './game-audio.ts'
import {asset,escape} from './ui-assets.ts'
import {faces} from './venue-faces.ts'
import {portraitImage} from './portrait-view.ts'
import {weeklyNotice} from './weekly-notice.ts'
import {isFailedTip} from '../../packages/game-core/news.ts'

type Player = NonNullable<ReturnType<typeof projectPlayer>>
type Theme = 'weekend'|'rent'|'hours'|'employment'|'chauffeur'|'lottery'|'health'|'cbc-news'

const hardshipArtwork = {
  quiet:{scene:'cbc-hardship-no-response.png',alt:'An empty mail tray by the newsroom television'},
  donations:{scene:'cbc-hardship-donations.png',alt:'A community fundraiser with a progress bar and recent donations on a laptop'},
  backlash:{scene:'cbc-hardship-backlash.png',alt:'A person closes their curtains while people linger outside'},
}

export function cbcNewsCard(player:Player,showComprehensiveInfo:boolean) {
  if (!player.cbcNotices.length) return ''
  const hardship = player.cbcNotices.find(notice=>notice.hardshipFollowUp)
  const art = hardship
    ? hardshipArtwork[hardship.donation ? 'donations' : hardship.happinessLost !== undefined ? 'backlash' : 'quiet']
    : {scene:'cbc-news-background.png',alt:'CBC newsroom'}
  const rows = player.cbcNotices.map(notice=>`<li><h4>${escape(notice.title)}</h4><p>${escape(notice.detail)}</p>
    ${notice.amount ? `<p class="turn-notice-amount">${notice.donation ? 'Viewer donations' : 'Compensation'} <strong>${money(notice.amount)}</strong></p>` : ''}
    ${notice.happinessLost ? `<p>Happiness <strong>−${Number(notice.happinessLost.toFixed(2))}</strong></p>` : ''}
    ${notice.minutesLost ? `<p>Time lost this week <strong>${lossDuration(notice.minutesLost)}</strong></p>` : ''}
    ${showComprehensiveInfo && notice.recoveryWeeks ? `<p>Weeks to Recovery: ${notice.recoveryWeeks}</p>` : ''}</li>`).join('')
  return turnNoticeCard('cbc-news','CBC News','Dismiss CBC News',art.scene,art.alt,
    `<ul class="turn-notice-lines"${player.cbcNotices.some(isFailedTip) ? ' data-failed-tip' : ''}>${rows}</ul>`,hardship ? 'cbc-hardship-card' : undefined)
}

export function healthCard(player:Player) {
  const lasting = player.lastingDamage ?? 0
  const treatment = player.recap?.doctorTreatment
  if (!lasting && !treatment) return ''
  return turnNoticeCard('health','Health &amp; Doctor','Dismiss health update','hospital-background.png','Please Wait General consulting room',
    `${lasting ? `<h4>Lasting injury</h4><p>Health recovery is limited to <strong>${100-lasting}%</strong>. Please Wait General can treat lasting damage.</p>` : ''}
    ${treatment ? `<h4>Last week’s doctor visit</h4><p>Paid ${money(treatment.paid)}.
      ${treatment.restored ? ` Restored ${Number(treatment.restored.toFixed(2))} Health.` : ''}
      ${treatment.clearedDamage ? ' Lasting damage cleared.' : ''}</p>` : ''}`)
}

export function turnNoticeCard(theme:Theme,heading:string,dismiss:string,scene:string,alt:string,body:string,extraClass?:string) {
  return turnNoticePanel(theme,heading,dismiss,`<img src="${asset('graphics/venues/'+scene)}" alt="${escape(alt)}">`,body,extraClass)
}

function turnNoticePanel(theme:Theme,heading:string,dismiss:string,art:string,body:string,extraClass?:string) {
  const classes = extraClass ? theme+'-card '+extraClass : theme+'-card'
  return weeklyNotice(heading,'dismiss-'+theme,dismiss,`<div class="turn-notice-story">${art}<div>${body}</div></div>`,classes)
}

export function rentDueCard(player:Player) {
  const {rent,dueWeek,currentDebt} = player.housing
  if (rent === null || dueWeek === null || dueWeek > player.startedWeek) return ''
  const name = homeName(player.home)
  const scene = player.home === 'slum' ? 'slum-apartments-exterior-vga.png' : 'gated-community-exterior.png'
  return turnNoticeCard('rent','Rent Is Due','Dismiss rent notice',scene,name+' exterior',
    `<h4>${escape(name)}</h4><p>Rent is collected at the end of this week.</p>
    <p class="turn-notice-amount">Rent due <strong>${money(rent)}</strong></p>
    ${currentDebt ? `<p class="turn-notice-amount">Overdue rent <strong>${money(currentDebt)}</strong></p>` : ''}`)
}

function lossDuration(minutes:number) {
  return duration(minutes).replace(/(\d+)([hm])/g,(_match,value:string,unit:string) =>
    value+' '+(unit === 'h' ? 'hour' : 'minute')+(value === '1' ? '' : 's'))
}

export function hoursLostCard(player:Player) {
  const hours = player.turnStartHours
  if (!hours || (!hours.losses.length && !hours.carryover)) return ''
  const losses = hours.losses.map(({reason,minutes}) => `<li>You lost ${lossDuration(minutes)} this week ${escape(reason)}.</li>`)
  if (hours.carryover) losses.push(`<li>${lossDuration(hours.carryover)} still carries forward from earlier actions.</li>`)
  return turnNoticeCard('hours','Hours Lost','Dismiss hours notice','hours-lost.png','Hours Lost illustration',
    `<ul class="turn-notice-lines">${losses.join('')}</ul>`)
}

const employmentLabels:Readonly<Record<string,string>> = {
  hired:'Hired',offered:'Job offer',declined:'Application declined',expired:'Offer expired',
  opening:'Job opening','attendance-warning':'Attendance warning',dismissed:'Dismissed',
  closure:'Workplace closure',message:'Employment update',
}
const unstaffedWorkplaceScenes:Readonly<Record<string,string>> = {
  slum:'slum-apartments-exterior',gated:'gated-community-exterior',
  'west-park':'west-end-park-worn','river-park':'riverside-park',
}

function workplaceScene(venue:string) {
  const background = faces[venue]?.background ?? unstaffedWorkplaceScenes[venue]
  return background && asset('graphics/venues/'+background+'.png') ? background+'.png' : undefined
}

function employmentVenue(notice:Player['employmentNotices'][number]) {
  return notice.venue ?? (notice.job ? jobs[notice.job]?.venue : undefined)
}

export function employmentCard(player:Player) {
  const notices = player.employmentNotices
  const first = notices[0]
  if (!first) return ''
  const workplace = employmentVenue(first)
  const workplaceArt = workplace ? workplaceScene(workplace) : undefined
  const scene = workplaceArt ?? 'employment-office-background.png'
  const sceneVenue = workplaceArt && workplace ? locationById.get(workplace)?.name : 'Employment Office'
  const deniedOnline = notices.some(({job,kind,message}) => {
    const outcome = job ? player.hiring.results[job] : undefined
    return kind === 'declined' && outcome?.status === 'Denied' && outcome.message === message
  })
  const rows = notices.map(notice => {
    const {job,title,kind,message,worked,required,reviewWeek} = notice
    const venue = employmentVenue(notice)
    const context = [title ?? (job ? jobs[job]?.title : undefined),venue ? locationById.get(venue)?.name ?? venue : undefined].filter(Boolean).join(' · ')
    return `<li><h4>${employmentLabels[kind] ?? 'Employment update'}</h4>
      ${context ? `<p>${escape(context)}</p>` : ''}<p>${escape(message)}</p>
      ${worked !== undefined && required !== undefined ? `<p>Attendance ${duration(worked)}/${duration(required)}</p>` : ''}
      ${reviewWeek !== undefined ? `<p>Review Week ${reviewWeek}</p>` : ''}</li>`
  })
  return turnNoticeCard('employment','Employment','Dismiss employment update',scene,sceneVenue ?? 'Workplace',
    `<ul class="turn-notice-lines"${deniedOnline ? ' data-denied-online' : ''}>${rows.join('')}</ul>`)
}

export function chauffeurCard(player:Player) {
  if (!player.chauffeurUnavailable) return ''
  return turnNoticeCard('chauffeur','Chauffeur Unavailable','Dismiss chauffeur notice','chauffeur-unavailable.png','Chauffeur unavailable illustration',
    '<p>Chauffeur renewal failed. You do not have enough money to pay the chauffeur this week.</p>'+
    '<p>Travel will use the fastest affordable mode for each trip.</p>')
}

const banknotes = Array.from({length:12},(_,index) => {
  const tilt = index % 2 ? 19 : -24
  return `<span style="--bill-x:${7+index*7.7}%;--bill-delay:${index%4*135}ms;--bill-tilt:${tilt}deg"></span>`
}).join('')

export function lotteryCard(player:Player,reducedMotion:boolean) {
  const result = player.lotteryResult
  if (!result || result.prize <= 0) return ''
  const art = `<div class="lottery-portrait">
    ${portraitImage(player.portrait,'lottery',player.name + '’s portrait')}
    ${reducedMotion ? '' : `<div class="lottery-rain" aria-hidden="true">${banknotes}</div>`}
  </div>`
  return turnNoticePanel('lottery','You Won the Lottery!','Dismiss lottery result',art,
    `<dl class="lottery-result">
      <dt>Lottery prize</dt><dd class="turn-notice-amount"><strong>${money(result.prize)}</strong></dd>
      <dt>Packs purchased</dt><dd>${result.count}</dd>
      <dt>Total pack cost</dt><dd>${money(result.cost)}</dd>
    </dl>`)
}

export function lotteryRecap(prizes:number|undefined) {
  return prizes && prizes > 0 ? `<dt>Lottery prizes</dt><dd>${money(prizes)}</dd>` : ''
}

export function visibleTurnNoticeSounds(board:HTMLElement):TurnNoticeSound[] {
  const sounds:TurnNoticeSound[] = []
  const cbc = board.querySelector('.cbc-news-card')
  if (cbc) sounds.push(cbc.querySelector('[data-failed-tip]') ? 'failedtip' : 'news')
  if (board.querySelector('.rent-card')) sounds.push('rentdue')
  if (board.querySelector('.hours-card')) sounds.push('hourslost')
  if (board.querySelector('.lottery-card')) sounds.push('lottery')
  if (board.querySelector('[data-denied-online]')) sounds.push('nojob')
  return sounds
}
