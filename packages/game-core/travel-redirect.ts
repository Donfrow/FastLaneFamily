import type {RideshareTip} from './travel-modes.ts'

const epsilon = 1e-8
const halfHour = 30
export const redirectHoldMs = 30_000

export type TravelRoute = {nodes:string[];weights:number[];ticks:number}
export type TravelAnchor = {from:string;to?:string;fraction:number;edgeTicks:number}
export type RedirectQuote<Mode extends string> = TravelRoute & {
  originFraction:number
  lastNode:string
  accrued:number
  covered:number
  destination:string
  mode:Mode
  fare:number
  minutes:number
  arrives:boolean
  affordable:boolean
  durationMs:number
}

type RedirectHold<Mode extends string> = {
  id:string
  pausedAt:number
  expiresAt:number
  quote:RedirectQuote<Mode>
}

export type RedirectableTrip<Mode extends string = string> = {
  id:string
  startedAt:number
  endsAt:number
  nodes:string[]
  weights:number[]
  destination:string
  mode:Mode
  factor?:number
  rideshareTip?:RideshareTip
  walking:number
  covered:number
  minutes:number
  fare:number
  arrives:boolean
  routeRevision?:number
  originFraction?:number
  accrued?:number
  lastNode?:string
  hold?:RedirectHold<Mode>
}

export type RedirectContext = {
  shortestRoute:(from:string,to:string)=>TravelRoute|null|undefined
  factor:number
  minutes:number
  cash:number
  fare?:(walkingTicks:number)=>number
  duration?:(minutes:number)=>number
}

type TripPosition = {
  anchor:TravelAnchor
  legDistance:number
  totalDistance:number
  lastNode:string
  finished:boolean
}

export function tripRevision(trip:Pick<RedirectableTrip,'routeRevision'>) {
  return trip.routeRevision ?? 0
}

export function tripDeadline(trip:Pick<RedirectableTrip,'endsAt'|'hold'>) {
  return trip.hold?.expiresAt ?? trip.endsAt
}

export function tripProgress(trip:Pick<RedirectableTrip,'nodes'|'weights'|'startedAt'|'endsAt'|'covered'|'originFraction'|'accrued'|'lastNode'> & {
  hold?:{pausedAt:number}
}, now:number):TripPosition {
  const at = trip.hold?.pausedAt ?? now
  const finished = at >= trip.endsAt
  const elapsed = finished ? 1 : Math.max(0,(at - trip.startedAt) / Math.max(1,trip.endsAt - trip.startedAt))
  const legDistance = elapsed * trip.covered
  const totalDistance = (trip.accrued ?? 0) + legDistance
  const initialNode = trip.nodes[0]
  let lastNode = trip.lastNode ?? initialNode
  let remaining = legDistance + (trip.originFraction ?? 0) * (trip.weights[0] ?? 0)
  for (const [index,edgeTicks] of trip.weights.entries()) {
    const from = trip.nodes[index]
    const to = trip.nodes[index+1]
    if (remaining < edgeTicks - epsilon) {
      return {anchor:{from,to,edgeTicks,fraction:Math.max(0,remaining / edgeTicks)},legDistance,totalDistance,lastNode,finished}
    }
    lastNode = to
    remaining -= edgeTicks
  }
  const from = trip.nodes.at(-1) ?? initialNode
  return {anchor:{from,edgeTicks:0,fraction:0},legDistance,totalDistance,lastNode,finished}
}

export function routeFromAnchor(anchor:TravelAnchor, destination:string, shortestRoute:RedirectContext['shortestRoute']) {
  const {from,to,fraction,edgeTicks} = anchor
  if (!to || fraction <= epsilon) {
    const route = shortestRoute(from,destination)
    return route && {...route,originFraction:0}
  }
  if (fraction >= 1 - epsilon) {
    const route = shortestRoute(to,destination)
    return route && {...route,originFraction:0}
  }
  const candidates = [{start:from,end:to,progress:fraction},{start:to,end:from,progress:1-fraction}]
  let selected:(TravelRoute & {originFraction:number})|undefined
  for (const {start,end,progress} of candidates) {
    const remaining = shortestRoute(end,destination)
    if (!remaining) continue
    const ticks = edgeTicks * (1-progress) + remaining.ticks
    if (!selected || ticks < selected.ticks) {
      // A route from a saved shortcut endpoint may resume at its replacement junction.
      const sameJunction = remaining.nodes[0] === end
      selected = {nodes:sameJunction ? [start,...remaining.nodes] : [start,end,...remaining.nodes],
        weights:sameJunction ? [edgeTicks,...remaining.weights] : [edgeTicks,0,...remaining.weights],ticks,originFraction:progress}
    }
  }
  return selected
}

export function travelMinutes(walkingTicks:number, factor:number) {
  return walkingTicks > epsilon ? Math.max(1,Math.ceil(walkingTicks * factor - epsilon)) * halfHour : 0
}

export function travelFare(walkingTicks:number, fare:RedirectContext['fare']) {
  return fare && walkingTicks > epsilon ? fare(walkingTicks) : 0
}

export function quoteRedirect<Mode extends string>(trip:RedirectableTrip<Mode>, destination:string, now:number,
  context:RedirectContext):RedirectQuote<Mode>|null {
  if (trip.hold || destination === trip.destination || !Number.isFinite(context.factor) || context.factor <= 0 ||
      !Number.isFinite(now) || now < trip.startedAt) return null
  const position = tripProgress(trip,now)
  if (position.finished) return null
  const route = routeFromAnchor(position.anchor,destination,context.shortestRoute)
  if (!route) return null
  const accrued = position.totalDistance
  const remainingBudget = Math.max(0,context.minutes / (halfHour * context.factor) - accrued)
  const covered = Math.min(route.ticks,remainingBudget)
  const fare = travelFare(accrued + covered,context.fare)
  const minutes = Math.min(context.minutes,travelMinutes(accrued+route.ticks,context.factor))
  const visualMinutes = travelMinutes(covered,context.factor)
  return {...route,lastNode:position.lastNode,accrued,covered,destination,mode:trip.mode,fare,minutes,
    arrives:route.ticks - covered <= epsilon,affordable:context.cash >= fare,
    durationMs:covered > epsilon ? (context.duration?.(visualMinutes) ?? Math.max(420,visualMinutes*5)) : 0,
  }
}

type RedirectFailure = {ok:false; reason:string}
type HoldResult<Mode extends string> = RedirectFailure | {ok:true; trip:RedirectableTrip<Mode>; quote:RedirectQuote<Mode>}

export function holdRedirect<Mode extends string>(trip:RedirectableTrip<Mode>, destination:string, now:number, holdId:string,
  context:RedirectContext, holdMs=redirectHoldMs):HoldResult<Mode> {
  if (!holdId || !Number.isFinite(holdMs) || holdMs <= 0) return {ok:false,reason:'Invalid redirect review.'}
  if (trip.hold) return {ok:false,reason:'Resolve your current redirect first.'}
  if (now >= trip.endsAt) return {ok:false,reason:'The original trip already reached its deadline.'}
  const quote = quoteRedirect(trip,destination,now,context)
  if (!quote) return {ok:false,reason:'No open redirect route to this destination.'}
  if (!quote.affordable) return {ok:false,reason:'The redirected fare exceeds available cash.'}
  return {ok:true,quote,trip:{...trip,routeRevision:tripRevision(trip)+1,
    hold:{id:holdId,pausedAt:now,expiresAt:now+holdMs,quote}}}
}

type Resolution = 'confirm'|'cancel'|'expire'
type RedirectResult<Mode extends string> = RedirectFailure | {
  ok:true; trip:RedirectableTrip<Mode>; resolution:'confirmed'|'canceled'|'expired'
}

export function resolveRedirect<Mode extends string>(trip:RedirectableTrip<Mode>, holdId:string, decision:Resolution, now:number,
  context?:Pick<RedirectContext,'cash'>):RedirectResult<Mode> {
  const hold = trip.hold
  if (!hold || hold.id !== holdId) return {ok:false,reason:'This redirect review is no longer active.'}
  if (!Number.isFinite(now) || now < hold.pausedAt) return {ok:false,reason:'Invalid redirect time.'}
  const expired = now >= hold.expiresAt
  if (decision === 'expire' && !expired) return {ok:false,reason:'This redirect review has not expired.'}
  const routeRevision = tripRevision(trip) + 1
  if (decision === 'cancel' || expired) {
    const pause = Math.min(now,hold.expiresAt) - hold.pausedAt
    return {ok:true,resolution:expired ? 'expired' : 'canceled',trip:{...trip,
      routeRevision,startedAt:trip.startedAt + pause,endsAt:trip.endsAt + pause,hold:undefined}}
  }
  if (decision !== 'confirm') return {ok:false,reason:'Unknown redirect decision.'}
  const {quote} = hold
  if (context && context.cash < quote.fare) return {ok:false,reason:'The redirected fare exceeds available cash.'}
  return {
    ok:true,resolution:'confirmed',trip:{
      id:trip.id,routeRevision,startedAt:now,endsAt:now + quote.durationMs,
      nodes:[...quote.nodes],weights:[...quote.weights],destination:quote.destination,mode:trip.mode,walking:quote.ticks,
      ...(trip.factor !== undefined ? {factor:trip.factor} : {}),
      ...(trip.rideshareTip !== undefined ? {rideshareTip:trip.rideshareTip} : {}),
      covered:quote.covered,minutes:quote.minutes,fare:quote.fare,arrives:quote.arrives,
      accrued:quote.accrued,originFraction:quote.originFraction,lastNode:quote.lastNode,
    },
  }
}

export function tripSettlement(trip:RedirectableTrip, now:number, context:Pick<RedirectContext,'minutes'|'fare'|'factor'>) {
  if (trip.hold) return null
  const position = tripProgress(trip,now)
  const arrived = position.finished && trip.arrives ? trip.destination : undefined
  return {
    arrived,location:arrived ?? position.lastNode,anchor:position.anchor,finished:position.finished,distance:position.totalDistance,
    fare:position.finished ? trip.fare : travelFare(position.totalDistance,context.fare),
    minutes:Math.min(context.minutes,position.finished ? trip.minutes : travelMinutes(position.totalDistance,context.factor)),
  }
}

