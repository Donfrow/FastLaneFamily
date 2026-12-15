import {playerNotices} from './food-view.ts'

type Dismissed = Parameters<typeof playerNotices>[1]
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
} satisfies Record<string,keyof Dismissed>

const clearFlags:Dismissed = {
  food:false,housing:false,bank:false,pawn:false,repair:false,delivery:false,retail:false,
  weekend:false,cbc:false,health:false,rent:false,hours:false,employment:false,chauffeur:false,lottery:false,
}

export function noticeState() {
  let flags = {...clearFlags}
  return {
    clear() { flags = {...clearFlags} },
    dismiss(action:string|undefined) {
      if (!action || !Object.hasOwn(dismissActions,action)) return false
      flags[dismissActions[action as keyof typeof dismissActions]] = true
      return true
    },
    markup(player:Parameters<typeof playerNotices>[0],reducedMotion:boolean,showComprehensiveInfo:boolean,weeklyWindow = false) {
      return playerNotices(player,flags,reducedMotion,showComprehensiveInfo,weeklyWindow)
    },
  }
}
