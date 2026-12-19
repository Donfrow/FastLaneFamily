import type {WeeklyNoticeKind} from '../../packages/game-core/index.ts'

const dismissActions = {
  'dismiss-spoilage':'food',
  'dismiss-housing-notice':'housing',
  'dismiss-bank-notice':'bank',
  'dismiss-pawn-notice':'pawn',
  'dismiss-repair-notice':'repair',
  'dismiss-delivery-notice':'delivery',
  'dismiss-retail':'retail',
  'dismiss-weekend':'weekend',
  'dismiss-cbc-news':'cbc',
  'dismiss-health':'health',
  'dismiss-rent':'rent',
  'dismiss-hours':'hours',
  'dismiss-employment':'employment',
  'dismiss-chauffeur':'chauffeur',
  'dismiss-lottery':'lottery',
} satisfies Record<string,WeeklyNoticeKind>

export function dismissedNoticeKind(action:string|undefined) {
  if (!action || !Object.hasOwn(dismissActions,action)) return
  return dismissActions[action as keyof typeof dismissActions]
}
