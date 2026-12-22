import {locationById,studyPercents} from '../../packages/game-core/index.ts'
import type {reviewedTrip} from './transport-view.ts'
import {settingsGroup,settingsSearchMarkup} from './settings-search.ts'

const storageKey = 'flf-presentation'
const defaults = {
  reducedMotion:false, greetingSeconds:7, showActionTimes:false, showStatInfo:false, showStateValues:true, confirmTravelDestination:false, debug:false,
  showJobRequirements:false, showJobDescriptions:false, showComprehensiveInfo:false,
}
type Preferences = typeof defaults & {startOnCity?:boolean}
export type JobDisplayPreferences = Pick<Preferences,'showJobRequirements'|'showJobDescriptions'>
export type ComprehensiveInfoPreference = Pick<Preferences,'showComprehensiveInfo'>
export type DeliveryDisplayPreferences = Pick<Preferences,'showStatInfo'|'showComprehensiveInfo'>
type Toggle = Exclude<keyof Preferences,'greetingSeconds'>
const controls:Record<Toggle,string> = {
  reducedMotion:'Reduced motion',
  startOnCity:'Start weeks on the city map',
  showActionTimes:'Show action times',
  showStatInfo:'Show stat info',
  showComprehensiveInfo:'Show Comprehensive Info',
  showStateValues:'Show state values',
  showJobRequirements:'Show job requirements',
  showJobDescriptions:'Show job descriptions',
  confirmTravelDestination:'Confirm Travel Destination',
  debug:'Enable debug mode',
}

function greetingSeconds(value:number) {
  return Number.isFinite(value) ? Math.max(0,Math.min(60,Math.floor(value))) : defaults.greetingSeconds
}

function readPreferences():Preferences {
  try {
    const saved = JSON.parse(localStorage.getItem(storageKey) ?? '{}') as Partial<Preferences>|null
    const settings:Preferences = {...defaults}
    for (const name of Object.keys(controls) as Toggle[]) {
      if (typeof saved?.[name] === 'boolean') settings[name] = saved[name]
    }
    if (typeof saved?.greetingSeconds === 'number') settings.greetingSeconds = greetingSeconds(saved.greetingSeconds)
    return settings
  } catch {
    return {...defaults}
  }
}

export function devicePresentation() {
  let preferences = readPreferences()
  const systemMotion = matchMedia('(prefers-reduced-motion: reduce)')
  const portraitPhone = matchMedia('(max-width: 720px) and (orientation: portrait)')
  const opensOnCity = () => preferences.startOnCity ?? !portraitPhone.matches

  function change(input:HTMLInputElement) {
    const name = input.dataset.setting === 'action-times' ? 'showActionTimes' : input.dataset.setting
    if (name === 'greeting') preferences.greetingSeconds = greetingSeconds(input.valueAsNumber)
    else if (name && Object.hasOwn(controls,name)) preferences[name as Toggle] = input.checked
    else return false
    try { localStorage.setItem(storageKey,JSON.stringify(preferences)) } catch { /* Device storage is optional. */ }
    return true
  }

  function settingsMarkup(audio:string, food:string, diagnostics:string, matchStudyPercent?:number) {
    const toggle = (name:Toggle) =>
      `<label><input type="checkbox" data-setting="${name}"${(name === 'startOnCity' ? opensOnCity() : preferences[name]) ? ' checked' : ''}> ${controls[name]}</label>`
    const greeting = `<label>Greeting duration (seconds) <input type="number" min="0" max="60" step="1" value="${preferences.greetingSeconds}" data-setting="greeting"></label>`
    const study = matchStudyPercent === undefined ? '' : `<label>Education study time
      <select name="match-study-percent" aria-describedby="match-study-help">${studyPercents.map(percent=>
        `<option value="${percent}"${percent === matchStudyPercent ? ' selected' : ''}>${percent}%</option>`).join('')}
      </select></label>`
    return `${settingsSearchMarkup}<div id="phone-settings-groups">
      ${settingsGroup('Display &amp; information',toggle('reducedMotion')+toggle('showStateValues')+toggle('showActionTimes')+toggle('showStatInfo')+toggle('showComprehensiveInfo'))}
      ${settingsGroup('Travel &amp; interface',toggle('startOnCity')+toggle('confirmTravelDestination')+greeting)}
      ${settingsGroup('Audio',audio)}
      ${settingsGroup('Food &amp; groceries',food)}
      ${settingsGroup('Jobs &amp; education',toggle('showJobRequirements')+toggle('showJobDescriptions')+study,
        study ? '<p id="match-study-help">Applies to all players in this match before discounts.</p>' : '')}
      ${settingsGroup('Developer',toggle('debug'),diagnostics)}
    </div><p class="settings-empty" role="status" hidden>No settings match your search.</p>`
  }

  function watch(onChange:()=>void) {
    systemMotion.addEventListener('change',onChange)
    window.addEventListener('storage',event => {
      if (event.key !== storageKey && event.key !== null) return
      preferences = readPreferences()
      onChange()
    })
  }

  return {
    get preferences() { return preferences },
    get reducedMotion() { return preferences.reducedMotion || systemMotion.matches },
    startMap(location:string|undefined) {
      return !opensOnCity() && location ? locationById.get(location)?.district ?? 'city' : 'city'
    },
    settingsMarkup, change, watch,
  }
}

export type ReviewedTripQuote = NonNullable<ReturnType<typeof reviewedTrip>['quote']>

export function shouldReviewTravel(confirmDestination:boolean, quick:boolean, {quote,fallback}:ReturnType<typeof reviewedTrip>) {
  return quote?.rideshareTip !== undefined || Boolean(fallback && quote && quote.fare > 0) || (confirmDestination && !quick && quote?.arrives !== false)
}
