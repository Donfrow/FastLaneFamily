export type TimeLoss = {reason:string; minutes:number}
type ActionClock = {minutes:number; actionCarryover?:number; carryoverSources?:TimeLoss[]}

// Work ends at the weekly boundary. Only these minutes earn wages and experience.
export function workShiftMinutes(remaining:number) {
  return Math.max(0,Math.min(8*60,remaining))
}

function outstanding(clock:ActionClock):TimeLoss[] {
  const sources = clock.carryoverSources ?? []
  const unnamed = (clock.actionCarryover ?? 0) - sources.reduce((total,source)=>total+source.minutes,0)
  return unnamed > 0 ? [{reason:'carried over from earlier actions',minutes:unnamed},...sources] : [...sources]
}

export function spendActionTime(clock:ActionClock, minutes:number, reason:string) {
  const overflow = Math.max(0,minutes-clock.minutes)
  clock.minutes = Math.max(0,clock.minutes-minutes)
  if (overflow) {
    const sources = outstanding(clock)
    const last = sources.at(-1)
    if (last?.reason === reason) sources[sources.length-1] = {reason,minutes:last.minutes+overflow}
    else sources.push({reason,minutes:overflow})
    clock.carryoverSources = sources
    clock.actionCarryover = (clock.actionCarryover ?? 0)+overflow
  }
  return overflow
}

export function applyActionCarryover(clock:ActionClock) {
  const losses:TimeLoss[] = []
  const remaining:TimeLoss[] = []
  for (const {reason,minutes} of outstanding(clock)) {
    const applied = Math.min(clock.minutes,minutes)
    clock.minutes -= applied
    if (applied) losses.push({reason,minutes:applied})
    if (applied < minutes) remaining.push({reason,minutes:minutes-applied})
  }
  clock.carryoverSources = remaining.length ? remaining : undefined
  clock.actionCarryover = remaining.reduce((total,source)=>total+source.minutes,0)
  return losses
}
