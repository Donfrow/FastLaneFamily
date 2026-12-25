import {duration,money,type Receipt} from '../../packages/game-core/index.ts'
import type {ServiceAction} from '../../packages/game-core/services.ts'
import {asset,escape} from './map-view.ts'
import {action} from './ui-controls.ts'
import type {Player} from './venue-view.ts'
import {casinoStageMarkup,casinoStageRevealing,type CasinoStageState} from './casino-stage-view.ts'

export type ServiceReview = {command:ServiceAction & {quoteVersion:number}; name:string; price:number; minutes:number}
export type BuffetReport = {message:string;happinessGain:number}
const medicalNames = {doctor:'Doctor visit',dietician:'Dietician'}
const treatments = ['doctor','dietician'] as const
const casinoNames = {dice:'Dice Table',slots:'Lucky Slots',buffet:'Buffet'}
const casinoTerms = {dice:'Win with a total of 7 or higher (21 in 36).',
  slots:'Win with three 7s or three cherries (1 in 5).'}

export const serviceVenue = (pane:string|null) => pane === 'cinema' || pane === 'hospital' || pane === 'casino'
const art = (filename:string) => asset('graphics/venues/'+filename+'.png')

export function serviceReceipt(receipt:Receipt,review:ServiceReview) {
  if (receipt.ok && review.command.type === 'medicalVisit') {
    return [receipt.message,'Paid '+money(receipt.amount ?? review.price)+'.',...(receipt.consultation?.details ?? [])].join('\n')
  }
  return receipt.message
}

export function buffetReport(receipt:Receipt):BuffetReport|undefined {
  if (receipt.ok && receipt.buffetHappinessGain !== undefined) return {message:receipt.message,happinessGain:receipt.buffetHappinessGain}
}

export function parseStake(raw:string) {
  const match = raw.trim().match(/^(\d+)(?:\.(\d{1,2}))?$/)
  if (!match) return 0
  const amount = Number(match[1])*100 + Number((match[2] ?? '').padEnd(2,'0'))
  return Number.isSafeInteger(amount) ? amount : 0
}

export function rememberedCasinoStake(raw:string) {
  const amount = parseStake(raw)
  return amount > 0 && amount <= Math.floor(Number.MAX_SAFE_INTEGER/47) ? (amount/100).toFixed(2) : undefined
}

function chosenService(player:Player, pane:string, selected:string|null, stake:string) {
  if (pane === 'hospital' && player.services.medical) {
    const treatment = treatments.find(value=>value === selected)
    if (!treatment) return
    return {...player.services.medical[treatment],name:medicalNames[treatment],
      caption:treatment === 'doctor' ? 'Treatment fully restores Health and clears lasting damage.' : 'Get suggestions for healthier meals.',
      command:{type:'medicalVisit',treatment,quoteVersion:player.version} as const}
  }
  const casino = player.services.casino
  if (pane !== 'casino' || !casino) return
  if (selected === 'buffet') return {...casino.buffet,name:casinoNames.buffet,caption:'Balanced meal.',
    command:{type:'casinoBuffet',quoteVersion:player.version} as const}
  const game = selected === 'slots' ? 'slots' : 'dice'
  const amount = parseStake(stake)
  const blocked = casino.wagerBlocked ?? (amount < casino.minimumWager ? `Enter a wager of at least ${money(casino.minimumWager)}.` :
    amount > Math.floor(Number.MAX_SAFE_INTEGER/47) ? 'That wager is too large.' : amount > player.cash ? 'You cannot afford that wager.' : undefined)
  return {name:casinoNames[game],caption:casinoTerms[game],blocked,minutes:casino.wagerMinutes,price:amount,
    command:{type:'casinoWager',game,amount,quoteVersion:player.version} as const}
}

export function serviceReview(player:Player, pane:string, selected:string|null, stake:string):ServiceReview|undefined {
  if (pane === 'cinema') {
    const film = player.services.films.find(row=>row.poster === selected)
    return film && !film.blocked ? {name:film.title,minutes:film.minutes,price:film.price,
      command:{type:'watchFilm',poster:film.poster,quoteVersion:player.version}} : undefined
  }
  const offer = chosenService(player,pane,selected,stake)
  if (offer && !offer.blocked) return offer
}

function casinoSections(player:Player, selected:string|null, stake:string, showTimes:boolean, stage?:CasinoStageState) {
  const game = selected === 'slots' || selected === 'buffet' ? selected : 'dice'
  const casino = player.services.casino
  const offer = chosenService(player,'casino',game,stake)
  if (!casino || !offer) return {categories:'',catalog:'',details:'',preview:''}
  const locked = stage?.pending || (stage?.result?.game === game && casinoStageRevealing(stage.result,stage.reducedMotion))
  const buffet = game === 'buffet'
  const categories = `<nav class="casino-floor" aria-label="Casino floor"><h3>Casino floor</h3>${Object.entries(casinoNames).map(([id,label])=>
    action('service-select',label,`data-service-option="${id}" aria-pressed="${id === game}" ${locked ? 'disabled' : ''}`)).join('')}</nav>`
  const title = buffet ? 'Eat at buffet' : game === 'slots' ? 'Pull lever' : 'Roll dice'
  const cost = buffet && offer.price === 0 ? 'Free' : money(offer.price)
  const payout = !buffet && offer.price <= Math.floor(Number.MAX_SAFE_INTEGER/47)
    ? Math.round(offer.price*(game === 'dice' ? 16 : 47)/10) : 0
  const terms = offer.caption+(payout > 0 ? ` Win ${money(payout-offer.price)} net or lose ${money(offer.price)}.` : '')
  const progress = casino.buffetPaid ? 'Buffet pass covers the rest of this visit.' : casino.buffet.price === 0
    ? 'Your free buffet is ready.' : casino.compUsed ? 'Free buffet already used this week.'
    : `Wagered ${money(casino.staked)} of ${money(casino.compTarget)} toward a free buffet.`
  const field = buffet ? '' : `<div class="casino-wager-field"><label for="casino-stake">Wager ($)</label><div class="casino-wager-amount">
    <input id="casino-stake" name="service-stake" data-service-stake type="text" inputmode="decimal" maxlength="16" value="${escape(stake)}" ${locked ? 'disabled' : ''}>
    ${action('casino-max','Max',`aria-label="Max wager using cash on hand"${locked || player.cash < casino.minimumWager ? ' disabled' : ''}`)}</div></div>`
  const scene = buffet ? `<div class="casino-stage" role="group" aria-label="Buffet"><img src="${art('casino-buffet')}" alt="Lucky Strike buffet"></div>`
    : casinoStageMarkup(game,stage,Boolean(offer.blocked))
  const button = action('play-casino',`${title} · ${cost}${showTimes ? ' · '+duration(offer.minutes) : ''}`,
    `class="casino-play" aria-label="${title}" ${offer.blocked ? 'aria-describedby="casino-block"' : ''} ${offer.blocked || locked ? 'disabled' : ''}`)
  return {categories,catalog:`<section class="casino-service">${scene}<div class="casino-controls"><h3>${offer.name}</h3>${field}
    <p class="casino-terms">${escape(terms)}</p>${button}${offer.blocked ? `<p id="casino-block" class="casino-block">${escape(offer.blocked)}</p>` : ''}
    <p class="casino-buffet-progress" role="status">${progress}</p></div></section>`,details:'',preview:''}
}

export function serviceSections(pane:string, player:Player, selected:string|null, stake:string, showTimes = true,
  consultationOpen = false, stage?:CasinoStageState):{categories?:string;catalog:string;details:string;preview:string} {
  if (pane === 'casino') return casinoSections(player,selected,stake,showTimes,stage)
  const catalog = pane === 'hospital' ? treatments.map(treatment=>{
    const offer = chosenService(player,pane,treatment,stake)
    if (!offer) return ''
    const label = treatment === 'doctor' ? 'See doctor' : 'See Dietician'
    const terms = money(offer.price)+(showTimes ? ` · ${duration(offer.minutes)}${treatment === 'doctor' ? ' wait' : ''}` : '')
    const inspect = action('service-select',escape(offer.name),`class="retail-item-title" data-service-option="${treatment}"
      aria-pressed="${treatment === selected}"${consultationOpen ? ' disabled' : ''}`)
    const book = action('book-treatment',escape(terms),`class="primary" data-treatment="${treatment}" aria-label="${label}"
      aria-description="${escape(offer.blocked ?? terms)}"${consultationOpen || offer.blocked ? ' disabled' : ''}`)
    return `<article class="treatment-card">${inspect}${book}</article>`
  }).join('') : ''
  const offer = !consultationOpen && pane === 'hospital' ? chosenService(player,pane,selected,stake) : undefined
  const details = offer ? `<div class="item-details"><h3>${escape(offer.name)}</h3><p>${escape(offer.caption)}</p>
    <p>${money(offer.price)}${showTimes ? ` · ${duration(offer.minutes)}` : ''}</p>
    ${offer.blocked ? `<p>${escape(offer.blocked)}</p>` : ''}</div>` : ''
  return {catalog:catalog+(consultationOpen ? '<p>Dismiss the current consultation to book another visit.</p>' : ''),details,preview:''}
}

