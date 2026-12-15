import {locationById,money,type projectPlayer} from '../../packages/game-core/index.ts'
import {escape} from './ui-assets.ts'
import {action,close,heading} from './ui-controls.ts'

type Player = NonNullable<ReturnType<typeof projectPlayer>>
type Housing = Player['housing']
type LeaseQuote = NonNullable<Housing['leaseOffer']>
type AdvanceQuote = NonNullable<Housing['prepay']>
export type HousingReview =
  | {type:'scheduleLease'; quoteVersion:number; quote:LeaseQuote}
  | {type:'prepayRent'; quoteVersion:number; quote:AdvanceQuote; remote?:boolean}
  | {type:'payRentArrears'; quoteVersion:number; amount?:number; total:number; remaining:number}

export const homeName = (id:string) => locationById.get(id)?.name ?? id

const row = (label:string, value:string) => `<dt>${label}</dt><dd>${value}</dd>`
const amountRow = (label:string, value:number) => row(label,money(value))
const weekRow = (label:string, week:number) => row(label,'Week '+week)

function parseAmount(value:string) {
  const trimmed = value.trim()
  if (!trimmed) return undefined
  if (!/^(?:\d+(?:\.\d{0,2})?|\.\d{1,2})$/.test(trimmed)) return null
  const [whole,decimals = ''] = trimmed.split('.')
  const cents = Number(whole)*100 + Number(decimals.padEnd(2,'0'))
  return Number.isSafeInteger(cents) && cents > 0 ? cents : null
}

export function housingReview(player:Player, type:HousingReview['type'], payment = '', remote = false):HousingReview | string {
  const {housing,version:quoteVersion} = player
  if (type === 'scheduleLease') {
    const quote = housing.leaseOffer
    if (!quote) return 'No rental is available here.'
    return quote.blocked || {type,quoteVersion,quote}
  }
  if (type === 'prepayRent') {
    const quote = remote ? housing.remotePrepay : housing.prepay
    if (!quote) return 'Visit your apartment to pay rent in advance.'
    return quote.blocked || {type,quoteVersion,quote,remote}
  }
  const amount = parseAmount(payment)
  if (amount === null) return 'Enter a positive dollar amount such as $25.00.'
  const total = Math.min(housing.arrears,player.cash,amount ?? Number.MAX_SAFE_INTEGER)
  if (!total) return 'No arrears can be paid with the current balance.'
  return {type,quoteVersion,amount,total,remaining:housing.arrears-total}
}

export function housingCommand(review:HousingReview) {
  const {type,quoteVersion} = review
  if (type === 'scheduleLease') return {type,quoteVersion,home:review.quote.home}
  if (type === 'payRentArrears') return {type,quoteVersion,amount:review.amount}
  return {type,quoteVersion,remote:review.remote || undefined}
}

export function housingConfirmation(review:Exclude<HousingReview,{type:'scheduleLease'}>,cancel:string) {
  const {type} = review
  let title:string, confirm:string, rows:string
  if (type === 'prepayRent') {
    const {quote} = review
    title = 'Review advance rent'
    confirm = 'Confirm advance rent'
    rows = amountRow('Four weeks of rent',quote.rent)+(quote.overdue ? amountRow('Current lease overdue',quote.overdue) : '')
      +amountRow('Total due now',quote.total)+weekRow('Next rent due',quote.nextDueWeek)
  } else {
    title = 'Review arrears payment'
    confirm = 'Confirm arrears payment'
    rows = amountRow('Pay now',review.total)+amountRow('Arrears after payment',review.remaining)
  }
  return `<section class="overlay confirm private" role="dialog" aria-label="${title}">
    ${heading(title,cancel,'Close payment review')}
    <div class="review-content"><dl class="housing-rows">${rows}</dl>
      <footer>${action(cancel,'Cancel')}${action('confirm-housing',confirm,'class="primary"')}</footer>
    </div>
  </section>`
}

export function housingStatus(housing:Housing) {
  const {rent,dueWeek,arrears,currentDebt,deadline,move} = housing
  return `${rent !== null && dueWeek !== null ? `<p>Rent ${money(rent)} every four weeks.</p><p>Next rent: Week ${dueWeek}</p>` : ''}
    ${arrears ? `<p>Rent arrears ${money(arrears)}</p>` : ''}
    ${currentDebt && deadline !== null ? `<p>Pay ${money(currentDebt)} overdue on this lease by the end of Week ${deadline} to stay in the apartment.</p>` : ''}
    ${move ? `<p>Move to ${escape(homeName(move.home))} scheduled for Week ${move.moveWeek}.</p>` : ''}`
}

export function rentOffer(housing:Housing, termsOpen = false) {
  const {leaseOffer:quote,move} = housing
  if (!quote) return move
    ? `<p>Move to ${escape(homeName(move.home))} scheduled for Week ${move.moveWeek}.</p>`
    : '<p>No rental is available here.</p>'
  return `<div class="apartment-lease-card">
    <div class="apartment-lease-top">
      ${action('show-lease-info','Rental terms',`aria-controls="home-inspector" aria-expanded="${termsOpen}"`)}
      ${action('schedule-lease','Rent Unit',quote.blocked ? 'disabled' : 'class="primary"')}
    </div>
    ${quote.surcharge ? `<p>Prior eviction surcharge ${money(quote.surcharge)}</p>` : ''}
    <p>Due now ${money(quote.total)} · Move in Week ${quote.moveWeek}</p>
    ${quote.blocked ? `<p>${escape(quote.blocked)}</p>` : ''}
  </div>`
}

export function rentalTerms(housing:Housing) {
  const {leaseOffer:quote} = housing
  if (!quote) return ''
  return `<dl class="housing-rows">
    ${amountRow('Rent every four weeks',quote.rent)}
    ${quote.surcharge ? amountRow('Prior eviction surcharge',quote.surcharge) : ''}
    ${amountRow('Due now',quote.total)}
    ${weekRow('Move in',quote.moveWeek)}
    ${weekRow('Next rent',quote.dueWeek)}
    </dl><p>Your belongings move with you. Includes a basic fridge.</p>
    ${quote.blocked ? `<p>${escape(quote.blocked)}</p>` : ''}`
}

export function prepayOffer(housing:Housing, remote = false) {
  const quote = remote ? housing.remotePrepay : housing.prepay
  if (!quote) return ''
  return `${quote.blocked ? `<p>${escape(quote.blocked)}</p>` : ''}
    ${action(remote ? 'remote-prepay-rent' : 'prepay-rent','Pay rent in advance',quote.blocked ? 'disabled' : '')}`
}

export function housingPhone(player:Player,payment:string,result:string) {
  const {housing,cash} = player
  return `${housingStatus(housing)}
    ${!housing.powered ? '<p>No power at West End Park.</p>' : ''}
    ${!housing.arrears ? '<p>No rent arrears.</p>'
      : `<label>Payment amount ($)<input type="text" inputmode="decimal" maxlength="18" autocomplete="off" name="arrears-amount"
           placeholder="Maximum" value="${escape(payment)}"></label><p>Leave blank to pay up to ${money(Math.min(cash,housing.arrears))}.</p>
         ${action('pay-arrears','Pay arrears',cash ? 'class="primary"' : 'disabled')}`}
    ${prepayOffer(housing,true)}${receiptMarkup(result)}`
}

export function receiptMarkup(result:string) {
  return result ? `<p class="purchase" role="status">${escape(result)}</p>` : ''
}

export function housingNotices(player:Player) {
  const {notices} = player.housing
  if (!notices.length) return ''
  return `<aside class="housing-notices private" aria-label="Housing notices">
    <div role="status">${notices.map(({title,detail}) => `<h3>${escape(title)}</h3><p>${escape(detail)}</p>`).join('')}</div>
    ${close('dismiss-housing-notice','Dismiss housing notice')}
  </aside>`
}

export function housingRecap(recap:NonNullable<Player['recap']>) {
  const value = recap.housing
  if (!value) return ''
  return (value.rentDue ? amountRow('Rent due',value.rentDue)+amountRow('Rent paid',value.rentPaid) : '')
    +(value.arrearsPaid ? amountRow('Arrears paid',value.arrearsPaid) : '')
    +(value.prepaid ? amountRow('Rent prepaid',value.prepaid) : '')
    +(value.leasePaid ? amountRow('Lease paid',value.leasePaid) : '')
    +(value.arrears === undefined ? '' : amountRow('Rent arrears',value.arrears))
    +(value.evicted ? row('Housing','Evicted to West End Park') : '')
}
