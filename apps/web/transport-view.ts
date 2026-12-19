import {duration,money,travelQuote,type projectPlayer,type TravelMode} from '../../packages/game-core/index.ts'
import {defaultRideshareTip,isTravelMode,rideshareWaitMinutes,travelModes,untippedPickupChance,type RideshareTip,type TransportProfile} from '../../packages/game-core/travel-modes.ts'
import {asset,escape} from './ui-assets.ts'
import {action,heading} from './ui-controls.ts'

type Player = NonNullable<ReturnType<typeof projectPlayer>>
type TravelTown = Parameters<typeof travelQuote>[1]
export type TravelPrompt = {kind:'travel';destination:string;tip?:RideshareTip} | {kind:'rideshare-missed';destination:string;message:string}
export type TransportReview = {title:string;price:number;minutes:number;command:{type:'repairScooter'|'repairBike';quoteVersion:number}}

export function readTransport(form:FormData):TransportProfile {
  const value = form.get('transportProfile')
  return value === 'wheels' || value === 'career' ? value : 'starter'
}

export function transportSettings(selected:TransportProfile) {
  const options = [['starter','Starting player'],['wheels','Owns bike and e-scooter'],['career','Chauffeur access']]
  return `<label>Starting transport <select name="transportProfile">${options.map(([value,label]) =>
    `<option value="${value}"${selected === value ? ' selected' : ''}>${label}</option>`).join('')}</select></label>`
}

export function selectedTravelMode(player:Player,selection:TravelMode|undefined) {
  if (selection && !player.transport.modes.find(option => option.mode === selection)?.blocked) return selection
  return player.transport.fallback ? 'chauffeur' : player.transport.mode
}

export function reviewedTrip(player:Player,town:TravelTown,destination:string,selected:TravelMode,tip = defaultRideshareTip) {
  const available = player.transport.modes.filter(option => !option.blocked)
  const blocked = player.transport.modes.find(option => option.mode === selected)?.blocked
  if (selected === 'chauffeur' && blocked) {
    for (const {mode} of [...available].sort((a,b) => a.factor-b.factor)) {
      const quote = travelQuote(player,town,destination,mode,player.economyVersion === 2,tip)
      if (quote?.affordable) return {quote,fallback:travelModes[mode].label}
    }
  }
  return {quote:blocked ? null : travelQuote(player,town,destination,selected,player.economyVersion === 2,tip),fallback:undefined}
}

export function rideshareTipOptions(tip:RideshareTip|undefined) {
  if (tip === undefined) return ''
  return `<fieldset><legend>Rideshare tip</legend><label>Tip <select name="rideshare-tip" aria-label="Rideshare tip">
    <option value="10"${tip === 10 ? ' selected' : ''}>10% tip</option>
    <option value="0"${tip === 0 ? ' selected' : ''}>No tip</option></select></label>
    <p>${tip === 0 ? `${Math.round(untippedPickupChance*100)}% pickup chance. A missed ride costs ${rideshareWaitMinutes} minutes.` : 'Guaranteed pickup.'}</p></fieldset>`
}

export function missedRideshare(message:string,cancel:string,canTravel:boolean) {
  const disabled = canTravel ? '' : 'disabled'
  return `<section class="overlay confirm private missed-rideshare-notice" role="dialog" aria-modal="true" aria-label="Your ride never showed up">
    ${heading('Your ride never showed up',cancel,'Close pickup notice')}
    <div class="review-content"><div class="turn-notice-story">
      <img src="${asset('graphics/venues/missed-rideshare.png')}" alt="A dark silhouette waits beside an empty curb at dusk">
      <div><p>${escape(message)}</p><p>Try adding a tip for a reliable pickup.</p></div>
    </div>
    <footer>${action(cancel,'Cancel')}${action('rideshare-alternate','Choose another travel mode',disabled)}
    ${action('rideshare-retry','Retry with 10% tip',canTravel ? 'class="primary"' : disabled)}</footer></div></section>`
}

export function travelOptions(player:Player,selected:TravelMode,group:string) {
  return `<fieldset><legend>Travel mode</legend>${player.transport.modes.map(({mode,label,blocked}) => {
    const fallback = mode === 'chauffeur' && selected === mode && player.transport.fallback
    return `<label title="${escape(blocked ?? '')}"><input type="radio" name="${group}" value="${mode}"
      ${mode === selected ? 'checked' : ''} ${blocked && !fallback ? 'disabled' : ''}> ${label}</label>`
  }).join('')}</fieldset>`
}

export function travelPhone(player:Player,result:string,locked = false) {
  const {preferred,mode,bike,scooter,chauffeur,repair,bikeRepair,modes,fallback,rememberSelection} = player.transport
  const broken = scooter && 'broken' in scooter && scooter.broken
  const selected = fallback && !chauffeur.blocked ? mode : preferred
  const options = modes.map(option => {
    const isChauffeur = option.mode === 'chauffeur'
    const blocked = isChauffeur ? chauffeur.blocked : option.blocked
    const detail = isChauffeur && !chauffeur.active ? money(chauffeur.price) + ' per week'
      : isChauffeur && chauffeur.renewalWeek === player.startedWeek ? 'paid this week' : blocked
    return `<option value="${option.mode}"${option.mode === selected ? ' selected' : ''}${blocked ? ' disabled' : ''}>${escape(option.label + (detail ? ' (' + detail + ')' : ''))}</option>`
  }).join('')
  return `<p>Current mode <strong>${travelModes[mode].label}</strong>${preferred === mode ? '' : ' · Preferred '+travelModes[preferred].label}</p>
    <fieldset class="transport-modes"${locked ? ' disabled' : ''}>
      <label>Travel mode <select name="phone-travel-mode">${options}</select></label>
      <label><input type="checkbox" name="remember-transport"${rememberSelection ? ' checked' : ''}> Always use this method.</label>
    </fieldset>
    ${bike ? `<p>${escape(bike.name)} · ${bike.remaining} available</p>` : ''}
    ${bike?.remaining === 0 ? action('review-bike',`Repair bike · ${money(bikeRepair.price)} · ${duration(bikeRepair.minutes)}`,
      bikeRepair.blocked ? 'disabled' : '')+(bikeRepair.blocked ? `<small>${escape(bikeRepair.blocked)}</small>` : '') : ''}
    ${scooter ? `<p>${escape(scooter.name)}${broken ? ' · Broken' : ''}</p>` : ''}
    ${broken ? action('review-scooter',`Repair e-scooter · ${money(repair.price)} · ${duration(repair.minutes)}`,
      repair.blocked ? 'disabled' : '')+(repair.blocked ? `<small>${escape(repair.blocked)}</small>` : '') : ''}
    <p>${chauffeur.complimentary ? 'Complimentary chauffeur' : chauffeur.active ? 'Chauffeur hired this week' : 'Weekly chauffeur service'}</p>
    ${chauffeur.blocked ? `<small>${escape(chauffeur.blocked)}</small>` : ''}
    ${fallback ? '<p>Travel uses the fastest available method. The checkbox controls chauffeur renewal.</p>' : ''}
    ${result ? `<p role="status">${escape(result)}</p>` : ''}`
}

export function readPhoneTravelChange(input:EventTarget|null,quoteVersion:number) {
  if (input instanceof HTMLSelectElement && input.name === 'phone-travel-mode' && isTravelMode(input.value)) {
    return {type:'choosePhoneTravelMode' as const,mode:input.value,quoteVersion}
  }
  if (input instanceof HTMLInputElement && input.name === 'remember-transport') {
    return {type:'rememberPhoneTravelMode' as const,remember:input.checked,quoteVersion}
  }
}

export function preserveTravelControlFocus(board:HTMLElement) {
  const active = document.activeElement
  const selector = ['select[name="phone-travel-mode"]','input[name="remember-transport"]','select[name="rideshare-tip"]'].find(key=>active?.matches(key))
  return () => { if (selector) board.querySelector<HTMLElement>(selector)?.focus({preventScroll:true}) }
}

export function reviewTransport(player:Player,type:TransportReview['command']['type']):TransportReview | undefined {
  const bike = type === 'repairBike'
  const repair = bike ? player.transport.bikeRepair : player.transport.repair
  if (!repair.blocked) return {title:bike ? 'Repair bike' : 'Repair e-scooter',price:repair.price,minutes:repair.minutes,
    command:{type,quoteVersion:player.version}}
}

export function transportConfirmation(review:TransportReview,cancel:string) {
  return `<section class="overlay confirm private" role="dialog" aria-label="${review.title}">
    ${heading(review.title,cancel,'Close travel service review')}
    <div class="review-content"><p>Cost <strong>${money(review.price)}</strong>${review.minutes ? ' · '+duration(review.minutes) : ''}</p>
    <footer>${action(cancel,'Cancel')}${action('confirm-transport','Confirm','class="primary"')}</footer></div></section>`
}
