import {locationById,money,type projectPlayer} from '../../packages/game-core/index.ts'
import {tripRevision} from '../../packages/game-core/travel-redirect.ts'
import {weeklyTime} from './week-time.ts'
import {escape} from './ui-assets.ts'
import {action,heading} from './ui-controls.ts'

type Trip = NonNullable<NonNullable<ReturnType<typeof projectPlayer>>['trip']>

export function redirectReview(trip:Trip) {
  const hold = trip.hold
  if (!hold) return ''
  const {destination,fare,minutes,arrives} = hold.quote
  return `<section class="overlay confirm private" role="dialog" aria-modal="true" aria-label="Review redirect">
    ${heading('Redirect to '+escape(locationById.get(destination)?.name ?? destination),'cancel-redirect','Close redirect review')}
    <div class="review-content"><p>Your trip is paused.</p>
      <p>Travel time <strong>${weeklyTime(minutes)}</strong> · Fare <strong>${money(fare)}</strong></p>
      ${arrives ? '' : '<p>The week ends before you arrive.</p>'}
      <p>The original route resumes if this review expires.</p>
      <footer>${action('cancel-redirect','Cancel redirect')}${action('confirm-redirect','Confirm redirect','class="primary"')}</footer>
    </div></section>`
}

export function redirectCommand(trip:Trip,type:'confirmRedirect'|'cancelRedirect'|'expireRedirect') {
  if (!trip.hold) return
  return {type,tripId:trip.id,holdId:trip.hold.id,routeRevision:tripRevision(trip)}
}
