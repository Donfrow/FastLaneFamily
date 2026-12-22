import {locationById} from '../../packages/game-core/index.ts'
import {needsCityRoute,type BoardView} from './map-view.ts'

export const tvScales = {Standard:1,Large:1.2,'Extra Large':1.4}
const options = {
  follow:'Follow active player',
  district:'Auto district',
  emphasis:'Highlight movement and arrivals',
  minimize:'Minimize inactive players',
  reduced:'Reduce motion',
}
export function tvOptions() {
  return {scale:'Standard' as keyof typeof tvScales,follow:false,district:false,emphasis:true,minimize:false,reduced:false}
}
type Settings = ReturnType<typeof tvOptions>

export function tvViewControls(settings:Settings,turns:boolean) {
  const choices = Object.keys(tvScales).map(scale=>
    `<option${settings.scale === scale ? ' selected' : ''}>${scale}</option>`).join('')
  const toggles = (Object.keys(options) as (keyof typeof options)[])
    .filter(key=>turns || (key !== 'follow' && key !== 'district'))
    .map(key=>`<label><input type="checkbox" data-tv-option="${key}"${settings[key] ? ' checked' : ''}> ${options[key]}</label>`)
  return `<fieldset class="tv-view-options"><legend>TV display</legend>
    <label>Display scale <select data-tv-option="scale">${choices}</select></label>${toggles.join('')}</fieldset>`
}

export function updateTvOption(settings:Settings,input:HTMLInputElement|HTMLSelectElement) {
  const key = input.dataset.tvOption
  if (input instanceof HTMLSelectElement && key === 'scale' && Object.hasOwn(tvScales,input.value)) {
    settings.scale = input.value as Settings['scale']
  } else if (input instanceof HTMLInputElement && key && Object.hasOwn(options,key)) {
    settings[key as keyof typeof options] = input.checked
  } else return false
  return true
}

export function tvMap(settings:Settings,game:BoardView|null) {
  if (!settings.district || game?.phase !== 'active' || game.active == null) return 'city'
  const active = game.seats.find(seat=>seat.id === game.active && seat.phase === 'playing')
  if (!active) return 'city'
  const district = locationById.get(active.location)?.district
  return district && (!active.trip || !needsCityRoute(district,active.trip.nodes)) ? district : 'city'
}
