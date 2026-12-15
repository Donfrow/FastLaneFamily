import {districts,duration,jobs,locationById,locations,money,nearestFastFood,START_MINUTES} from '../../packages/game-core/index.ts'
import {travelModes} from '../../packages/game-core/travel-modes.ts'
import {travelMinutes,tripProgress} from '../../packages/game-core/travel-redirect.ts'
import type {BoardView} from './map-view.ts'
import type {Player} from './venue-view.ts'
import {action} from './ui-controls.ts'
import {escape} from './ui-assets.ts'
import {portraitImage} from './portrait-view.ts'
import {formatHealth} from './score-view.ts'
import './quick-navigation.css'
import './destination-finder.css'

const finderSelector = '.map-destination-finder'
const finderChoices = 'select[data-map-icon="destination-list"]'
const finderGo = 'button[data-map-icon="destination-go"]'

export function workplace(player:Player|null|undefined) {
  return player ? jobs[player.job]?.venue || undefined : undefined
}

export function quickTarget(button:HTMLButtonElement,player:Player|null|undefined,town:BoardView['town']|undefined,now:number) {
  if (button.dataset.quick === 'food') return player && town && nearestFastFood(player,town,now,player.fastFoodClosures)
  return button.dataset.go
}

function mapShortcut(command:string,key:string,label:string,attributes = '') {
  return action(command,`<span class="map-${key}-icon" aria-hidden="true"></span>`,
    `class="map-shortcut" data-map-icon="${key}" aria-label="${label}" ${attributes}`)
}

function destinationFinder(player:Player,town:BoardView['town'],disabled:boolean) {
  const current = locationById.get(player.location)
  const work = workplace(player)
  const closed = town.protest?.venue
  const groups = districts.map(district=>{
    const choices = locations.filter(location=>location.district === district.id).map(location=>{
      const status = [location.id === player.location && !player.trip && 'Here', location.id === player.home && 'Home',
        location.id === work && 'Work', location.id === closed && 'Closed'].filter(Boolean)
      const label = [location.name,...status].join(' · ')
      return `<option value="${escape(location.id)}">${escape(label)}</option>`
    }).join('')
    return `<optgroup label="${escape(district.name)}">${choices}</optgroup>`
  }).join('')
  return `<div class="map-destination-finder" role="group" aria-label="Destination finder" data-finder-seat="${player.id}">
    ${action('current-location','Current Location',`data-map-icon="current-location"${current ? ` data-go="${escape(current.id)}" title="Open ${escape(current.name)}"` : ''}${disabled || player.trip || !current ? ' disabled' : ''}`)}
    <select data-map-icon="destination-list" aria-label="Destination"${disabled ? ' disabled' : ''}>
      <option value="" selected>Choose a destination</option>${groups}
    </select>
    ${action('find-destination','Go','data-map-icon="destination-go" aria-label="Go to destination" disabled')}
  </div>`
}

function elapsedMapTime(remaining:number) {
  return Math.min(START_MINUTES,Math.max(0,START_MINUTES-remaining))
}

function mapTimeLabel(remaining:number) {
  return `${duration(elapsedMapTime(remaining))} used this week, ${duration(remaining)} remaining`
}

export function mapTimeUpdater(board:HTMLElement,player:Player|null|undefined) {
  const trip = player?.trip
  if (!player || !trip) return
  const timeBar = board.querySelector<HTMLProgressElement>('.map-clock-time progress')
  if (!timeBar) return
  return (now:number) => {
    const progress = tripProgress(trip,now)
    const travel = progress.finished ? trip.minutes : travelMinutes(progress.totalDistance,travelModes[trip.mode].factor)
    const remaining = Math.max(0,player.minutes-travel)
    const elapsed = elapsedMapTime(remaining)
    if (timeBar.value === elapsed) return
    timeBar.value = elapsed
    timeBar.setAttribute('aria-valuetext',mapTimeLabel(remaining))
  }
}

export function mapControls(player:Player,town:BoardView['town'],now:number,options:{
  map:string; week:number; cash:number; showHealth:boolean; audio:{music:boolean;sound:boolean};
  travelDisabled:boolean; phoneDisabled:boolean; cityDisabled:boolean; endDisabled:boolean; settleOnVenueExit:boolean
}) {
  const food = nearestFastFood(player,town,now,player.fastFoodClosures)
  const buttons = [
    {key:'work',name:'Go to Work',destination:workplace(player)},
    {key:'food',name:'Fast Food',destination:food},
    {key:'home',name:'Go Home',destination:player.home},
    {key:'university',name:'Go to University',destination:'uni'},
  ].map(({key,name,destination})=>{
    const location = destination && locationById.get(destination)
    const why = location ? location.name : key === 'work' ? 'You are unemployed.' : 'No restaurant is reachable.'
    const unavailable = options.travelDisabled || !destination ||
      (!player.minutes && player.location !== destination && !options.settleOnVenueExit)
    return mapShortcut('quick-destination',key,name,`data-quick="${key}" ${key === 'food' || !destination ? '' : `data-go="${destination}"`}
      title="${escape(why)}"${unavailable ? ' disabled' : ''}`)
  }).join('')
  const audio = (['music','sound'] as const).map(setting => {
    const label = setting === 'music' ? 'Music' : 'Sound effects'
    return `<button type="button" class="map-shortcut audio-toggle" data-audio="${setting}"
      aria-label="${label}" aria-pressed="${options.audio[setting]}" title="${label}"><span aria-hidden="true">${setting === 'music' ? '♫' : '🔊'}</span></button>`
  }).join('')
  const shortcuts = `<div class="map-shortcuts" role="group" aria-label="Map shortcuts">${buttons}
    ${mapShortcut('phone','phone','Phone',`title="Open phone" aria-haspopup="dialog"${options.phoneDisabled ? ' disabled' : ''}`)}
    ${mapShortcut('city-map','city','Show City Map',`title="Show City Map" data-camera="city" aria-pressed="${options.map === 'city'}"${options.cityDisabled ? ' disabled' : ''}`)}
    ${audio}</div>`
  const endWeek = action('end','End Week',options.endDisabled ? 'disabled' : 'class="primary"')
  const status = `<div class="map-status private"><span class="map-week">Week: ${options.week}</span>
    <span class="map-cash">Cash ${money(options.cash,{grouped:true})}</span></div>`
  const name = escape(player.name)
  const clocks = `<div class="map-clocks private">
    <div class="map-player">${portraitImage(player.portrait,'hud','',player.clubOutfit)}<span class="map-player-name" title="${name}">${name}</span></div>
    <div class="map-clock map-clock-time"><span>Time</span>
      <progress aria-label="Time used this week" aria-valuetext="${mapTimeLabel(player.minutes)}" max="${START_MINUTES}" value="${elapsedMapTime(player.minutes)}"></progress></div>
    ${options.showHealth ? `<div class="map-clock map-clock-health"><span>Health</span>
      <progress aria-label="Health" aria-valuetext="${escape(formatHealth(player.health))}" max="100" value="${player.health}"></progress></div>` : ''}
    </div>`
  return {shortcuts,endWeek,status,clocks,finder:destinationFinder(player,town,options.travelDisabled)}
}

export function preserveMapShortcutFocus(board:HTMLElement) {
  const active = document.activeElement
  const key = active instanceof HTMLElement && board.contains(active) ? active.dataset.mapIcon : undefined
  const previous = board.querySelector<HTMLElement>(finderSelector)
  const seat = previous?.dataset.finderSeat
  const value = previous?.querySelector<HTMLSelectElement>(finderChoices)?.value ?? ''
  return () => {
    const finder = board.querySelector<HTMLElement>(finderSelector)
    const choices = finder?.querySelector<HTMLSelectElement>(finderChoices)
    const go = finder?.querySelector<HTMLButtonElement>(finderGo)
    if (choices && go) {
      if (seat === finder?.dataset.finderSeat && locationById.has(value)) choices.value = value
      const update = () => {
        const destination = choices.value
        if (destination) go.dataset.go = destination
        else delete go.dataset.go
        go.disabled = choices.disabled || !destination
      }
      choices.onchange = update
      update()
    }
    if (key) board.querySelector<HTMLElement>(`[data-map-icon="${CSS.escape(key)}"]:not(:disabled)`)?.focus({preventScroll:true})
  }
}
