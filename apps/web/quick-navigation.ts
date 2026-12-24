import {districts,duration,jobs,locationById,locations,money,nearestFastFood,START_MINUTES} from '../../packages/game-core/index.ts'
import {travelModes} from '../../packages/game-core/travel-modes.ts'
import {travelMinutes,tripProgress} from '../../packages/game-core/travel-redirect.ts'
import type {BoardView} from './map-view.ts'
import type {Player} from './venue-view.ts'
import {action} from './ui-controls.ts'
import {escape} from './ui-assets.ts'
import {portraitImage} from './portrait-view.ts'
import {formatHealth} from './score-view.ts'
import {weeklyTime} from './week-time.ts'
import {isV21,isV22,isV23,isV24} from './release.ts'
import {venueSymbol} from './venue-symbols.ts'
import './quick-navigation.css'
import './destination-finder.css'
import './compact-map.css'

const finderSelector = '.map-destination-finder'
const finderChoices = 'select[data-map-icon="destination-list"]'
const finderGo = 'button[data-map-icon="destination-go"]'
export const compactControllerQuery = '(max-width: 720px), (max-height: 520px), (pointer: coarse) and (max-width: 1366px)'
export const mapShortcutPlacement = matchMedia('(max-width: 720px), (max-height: 520px)')

export function dockMapClocks(controls:{clocks:string}|undefined,compact:boolean) {
  if (!controls || !compact) return ''
  const {clocks} = controls
  controls.clocks = ''
  return clocks
}

export function workplace(player:Player|null|undefined) {
  return player ? jobs[player.job]?.venue || undefined : undefined
}

export function quickTarget(button:HTMLButtonElement,player:Player|null|undefined,town:BoardView['town']|undefined,now:number) {
  if (button.dataset.quick === 'food') return player && town && nearestFastFood(player,town,now,player.fastFoodClosures)
  return button.dataset.go
}

function mapShortcut(command:string,key:string,label:string,attributes = '') {
  const visibleLabel = key === 'employment' ? 'Jobs' : key === 'city' ? 'City Map' : label
  return action(command,`<span class="map-${key}-icon" aria-hidden="true"></span><span class="map-shortcut-label">${visibleLabel}</span>`,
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
  const here = isV21() && current && !player.trip
    ? `<span>Current Location</span><strong class="current-venue" aria-hidden="true">${venueSymbol(current.id)}${escape(current.name)}</strong>`
    : 'Current Location'
  return `<div class="map-destination-finder" role="group" aria-label="Destination finder" data-finder-seat="${player.id}">
    ${action('current-location',here,`data-map-icon="current-location"${current ? ` data-go="${escape(current.id)}" title="Open ${escape(current.name)}"` : ''}${disabled || player.trip || !current ? ' disabled' : ''}`)}
    <select data-map-icon="destination-list" aria-label="Destination"${disabled ? ' disabled' : ''}>
      <option value="" selected>Choose a destination</option>${groups}
    </select>
    ${action('find-destination','Go','data-map-icon="destination-go" aria-label="Go to destination" disabled')}
    <span data-selected-destination hidden></span>
    <button type="button" data-finder-district hidden></button>
  </div>`
}

function elapsedMapTime(remaining:number) {
  return Math.min(START_MINUTES,Math.max(0,START_MINUTES-remaining))
}

function mapTimeLabel(remaining:number) {
  return `${weeklyTime(elapsedMapTime(remaining))} used this week, ${duration(remaining)} remaining`
}

export function hudDuration(minutes:number) {
  if (!isV22()) return duration(minutes)
  return minutes > 0 && minutes < 60 ? '<1h' : Math.floor(minutes/60)+'h'
}

export function mapTimeUpdater(board:HTMLElement,player:Player|null|undefined) {
  const trip = player?.trip
  if (!player || !trip) return
  const timeBar = board.querySelector<HTMLProgressElement>('.map-clock-time progress')
  const timeText = board.querySelector<HTMLElement>('[data-map-time]')
  const hudTime = isV21() ? board.querySelector<HTMLElement>('.hud [data-hud-time]') : null
  if (!timeBar) return
  return (now:number) => {
    const progress = tripProgress(trip,now)
    const travel = progress.finished ? trip.minutes : travelMinutes(progress.totalDistance,trip.factor ?? travelModes[trip.mode].factor)
    const remaining = Math.max(0,player.minutes-travel)
    const elapsed = elapsedMapTime(remaining)
    if (timeBar.value === elapsed) return
    timeBar.value = elapsed
    timeBar.setAttribute('aria-valuetext',mapTimeLabel(remaining))
    if (timeText) timeText.textContent = weeklyTime(elapsed)
    if (hudTime) {
      const label = hudDuration(remaining)
      if (hudTime.textContent !== label) hudTime.textContent = label
    }
  }
}

export function mapControls(player:Player,town:BoardView['town'],now:number,options:{
  map:string; week:number; cash:number; showHealth:boolean;
  travelDisabled:boolean; phoneDisabled:boolean; cityDisabled:boolean; endDisabled:boolean; settleOnVenueExit:boolean; notices?:string; camera?:string
}) {
  const food = nearestFastFood(player,town,now,player.fastFoodClosures)
  const buttons = [
    {key:'work',name:'Go to Work',destination:workplace(player)},
    {key:'food',name:'Fast Food',destination:food},
    {key:'home',name:'Go Home',destination:player.home},
    {key:'university',name:'Go to University',destination:'uni'},
    ...(isV24() ? [{key:'employment',name:'Go to Employment Office',destination:'employment'}] : []),
  ].map(({key,name,destination})=>{
    const location = destination && locationById.get(destination)
    const why = location ? location.name : key === 'work' ? 'You are unemployed.' : 'No restaurant is reachable.'
    const unavailable = options.travelDisabled || !destination ||
      (!player.minutes && player.location !== destination && !options.settleOnVenueExit)
    return mapShortcut('quick-destination',key,name,`data-quick="${key}" ${key === 'food' || !destination ? '' : `data-go="${destination}"`}
      title="${escape(why)}"${unavailable ? ' disabled' : ''}`)
  }).join('')
  const phone = mapShortcut('phone','phone','Phone',`title="Open phone" aria-haspopup="dialog"${options.phoneDisabled ? ' disabled' : ''}`)
  const shortcuts = `<div class="map-shortcuts" role="group" aria-label="Map shortcuts">${buttons}
    ${phone}
    ${mapShortcut('city-map','city','Show City Map',`title="Show City Map" data-camera="city" aria-pressed="${options.map === 'city'}"${options.cityDisabled ? ' disabled' : ''}`)}
    </div>`
  const panelToggle = isV21() ? '<button type="button" class="map-panel-toggle" aria-expanded="true">Hide actions</button>' : ''
  const endWeek = panelToggle + action('end','End Week',options.endDisabled ? 'disabled' : 'class="primary"')
  const status = `<div class="map-status private"><span class="map-week">Week: ${options.week}</span>
    <span class="map-cash">Cash ${money(options.cash,{grouped:true})}</span></div>`
  const name = escape(player.name)
  const clocks = `<div class="map-clocks private">
    <div class="map-player">${portraitImage(player.portrait,'hud','',player.clubOutfit)}<span class="map-player-name" title="${name}">${name}</span></div>
    <div class="map-clock map-clock-time"><span><span class="map-time-label">Time </span><b data-map-time>${weeklyTime(elapsedMapTime(player.minutes))}</b></span>
      <progress aria-label="Time used this week" aria-valuetext="${mapTimeLabel(player.minutes)}" max="${START_MINUTES}" value="${elapsedMapTime(player.minutes)}"></progress></div>
    ${options.showHealth ? `<div class="map-clock map-clock-health"><span>Health</span>
      <progress aria-label="Health" aria-valuetext="${escape(formatHealth(player.health))}" max="100" value="${player.health}"></progress></div>` : ''}
    </div>`
  return {shortcuts,phone,endWeek,status,clocks,shortcutsOnMap:isV23() || mapShortcutPlacement.matches,
    notices:options.notices,camera:options.camera,finder:destinationFinder(player,town,options.travelDisabled)}
}

export function focusMapShortcut(board:HTMLElement,key:string) {
  const candidates = board.querySelectorAll<HTMLElement>(`[data-map-icon="${CSS.escape(key)}"]:not(:disabled)`)
  const visible = [...candidates].find(control=>control.getClientRects().length && getComputedStyle(control).visibility === 'visible')
  visible?.focus({preventScroll:true})
}

export function preserveMapShortcutFocus(board:HTMLElement) {
  const active = document.activeElement
  const key = active instanceof HTMLElement && board.contains(active) ? active.dataset.mapIcon : undefined
  const previous = board.querySelector<HTMLElement>(finderSelector)
  const seat = previous?.dataset.finderSeat
  const value = previous?.querySelector<HTMLSelectElement>(finderChoices)?.value ?? ''
  const panelScroll = previous?.closest('.map-action-content')?.scrollTop ?? 0
  const collapsed = Boolean(previous?.closest('.map-action-panel[data-collapsed]'))
  const toggleFocused = active?.matches('.map-panel-toggle')
  return () => {
    const finder = board.querySelector<HTMLElement>(finderSelector)
    const rail = finder?.closest<HTMLElement>('.map-action-panel')
    const toggle = rail?.querySelector<HTMLButtonElement>('.map-panel-toggle')
    if (rail && toggle) {
      const setFolded = (folded:boolean) => {
        rail.toggleAttribute('data-collapsed',folded)
        toggle.setAttribute('aria-expanded',String(!folded))
        toggle.textContent = folded ? 'Actions' : 'Hide actions'
      }
      setFolded(collapsed && seat === finder?.dataset.finderSeat)
      toggle.onclick = event => {
        event.stopPropagation()
        setFolded(!rail.hasAttribute('data-collapsed'))
      }
      if (toggleFocused) toggle.focus({preventScroll:true})
    }
    const panel = finder?.closest('.map-action-content')
    if (panel && seat === finder?.dataset.finderSeat) panel.scrollTop = panelScroll
    const choices = finder?.querySelector<HTMLSelectElement>(finderChoices)
    const go = finder?.querySelector<HTMLButtonElement>(finderGo)
    const selected = finder?.querySelector<HTMLElement>('[data-selected-destination]')
    const showDistrict = finder?.querySelector<HTMLButtonElement>('[data-finder-district]')
    if (choices && go && selected && showDistrict) {
      if (seat === finder?.dataset.finderSeat && locationById.has(value)) choices.value = value
      const update = () => {
        const destination = choices.value
        if (destination) go.dataset.go = destination
        else delete go.dataset.go
        go.disabled = choices.disabled || !destination
        selected.textContent = destination ? choices.selectedOptions[0].label : ''
        selected.hidden = !destination
        const district = locationById.get(destination)?.district
        const districtName = districts.find(item=>item.id === district)?.name
        showDistrict.hidden = !district || choices.disabled || board.querySelector<HTMLElement>('.map-frame')?.dataset.map === district
        if (district && districtName) {
          showDistrict.dataset.camera = district
          showDistrict.textContent = 'View ' + districtName
        } else {
          delete showDistrict.dataset.camera
          showDistrict.textContent = ''
        }
        for (const target of board.querySelectorAll<HTMLElement>('.destination[data-go]')) {
          target.toggleAttribute('data-selected',Boolean(destination) && target.dataset.go === destination)
        }
      }
      choices.onchange = update
      update()
    }
    if (key) focusMapShortcut(board,key)
  }
}
