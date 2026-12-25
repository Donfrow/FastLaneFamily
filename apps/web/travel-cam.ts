import {portraits,type projectPlayer} from '../../packages/game-core/index.ts'
import {travelModes,type TravelMode} from '../../packages/game-core/travel-modes.ts'
import {seatColor,type BoardView} from './map-view.ts'
import {travelHead} from './travel-art.ts'
import {asset,escape} from './ui-assets.ts'
import './travel-cam.css'

export type TravelLook = {mode:TravelMode,outfit:'threads-casual'|'threads-dress'|'threads-business'|'empty'|'unknown'}
type Player = NonNullable<ReturnType<typeof projectPlayer>>
// Everyday sheets have four outfits across and five poses down. The first
// three poses are the walk cycle, followed by cycling and riding a scooter.
type Wardrobe = 'classic'|'casual'|'blouses'|'denim'
type Fit = [sheet:Wardrobe,casualColumn:number,headHeight:number,shoulders:number,skin:string]
const fittings:Record<string,Fit> = {
  brent:['classic',0,29,1,'#c88260'], brad:['classic',3,30,1,'#cb9674'],
  'blue-hoodie':['classic',3,31,.93,'#d89a73'], grandma:['blouses',3,31,.96,'#e7ab8b'],
  lei:['blouses',0,31,.95,'#d29572'], cali:['casual',3,34,.94,'#df9f78'],
  mason:['casual',0,37,.9,'#d99565'], beanie:['classic',0,30,1,'#da9867'],
  braids:['denim',3,31,.92,'#955439'], cap:['denim',0,30,1,'#844527'],
  crop:['classic',3,30,.96,'#b77652'], bob:['blouses',3,31,.94,'#d79b76'],
  curls:['blouses',0,31,.95,'#e3ad80'],
  yullia:['blouses',0,31,.96,'#e0a080'],
  konstantine:['classic',0,32,1,'#df9e77'],
}

const sheetUrl = (name:string)=>asset('graphics/travel/'+name+'.png')
const loaded = new Set<string>()
function preload(url:string) {
  if (!url || loaded.has(url)) return
  loaded.add(url)
  const image = new Image()
  image.onerror = ()=>loaded.delete(url)
  image.src = url
}

export function preloadTravelHeads(ids:string[]) {
  if (!ids.length) return
  for (const {id,sprite} of portraits) {
    if (!ids.includes(id)) continue
    preload(asset('graphics/portraits/'+sprite))
    preload(sheetUrl(fittings[id]?.[0] ?? 'classic'))
  }
  preload(sheetUrl('spares'))
  preload(sheetUrl('barrel'))
  preload(sheetUrl('windows'))
}

function traveler(id:string,{mode,outfit}:TravelLook) {
  const [sheet,casual,head,shoulders,skin] = fittings[id] ?? fittings.brent
  const car = mode === 'rideshare' || mode === 'chauffeur'
  const spare = outfit === 'empty'
  const barrel = spare && mode === 'walk'
  const fabric = barrel ? 'barrel' : spare ? 'spares' : sheet
  const everyday = outfit === 'threads-business' ? 2 : outfit === 'threads-dress' ? 1 : casual
  // The spare sheets use two skin tones down and the travel poses across.
  const col = spare ? (barrel ? 0 : car ? 3 : mode === 'bike' ? 1 : 2) : everyday
  const row = spare ? Number(sheet === 'denim') : car ? 1 : mode === 'bike' ? 3 : mode === 'scooter' ? 4 : 0
  const columns = barrel ? 3 : 4
  const rows = spare ? 2 : 5
  const height = car ? 96 : mode === 'walk' ? 75 : mode === 'bike' ? 70 : 67
  // A rigid barrel keeps the same diameter regardless of the wearer's shirt size.
  const width = barrel ? height : height * shoulders
  const chin = car ? 49 : head+7
  const collar = spare ? 3 : mode==='scooter' ? 4 : 6
  // The children's walking and seated poses have deeper neck openings,
  // especially the two hoodies. The riding poses already sit higher.
  const lift = fabric !== 'casual' ? 0 : car ? 2 : mode !== 'walk' ? 0
    : everyday === 0 ? 3.5 : everyday === 3 ? 3 : 1.5
  const top = chin-collar*(car ? 1.5 : 1)-lift
  const body = `background-image:url("${sheetUrl(fabric)}");background-size:${columns*100}% ${rows*100}%;background-position:${col*100/(columns-1)}% ${row*100/(rows-1)}%;
    top:${100*top/96}%;left:${50-50*width/128}%;width:${100*width/128}%;height:${100*height/96}%`
  // The collar openings are slightly off-center within their painted tiles.
  // Follow each opening while keeping the shadow directly under the jaw.
  const neck = width*(spare ? .226 : .26)
  const offset = spare ? 0 : fabric === 'casual' ? [.014,-.018,-.006,-.014][col] : [.013,0,.006,-.007][col]
  const neckTop = spare ? chin-5 : top
  const neckHeight = spare ? 22 : height*.32
  const join = `top:${100*neckTop/96}%;left:${50+100*(offset*width-neck/2)/128}%;width:${100*neck/128}%;height:${100*neckHeight/96}%;
    --skin:${skin};--jaw:${100*(chin-neckTop)/neckHeight}%`
  const window = car ? `<span class="cam-window" style="background-image:url('${sheetUrl('windows')}')"></span>` : ''
  return `<span class="cam-person" data-sheet="${fabric}">
    <span class="cam-neck" style="${join}"></span>
    <span class="cam-outfit" style='${body}'></span>
    ${travelHead(id,chin,car ? 37 : head+2)}
    ${car ? '<span class="cam-belt"></span>' : ''}
  </span>${window}`
}
function camera(id:string,look:TravelLook,still:boolean,duration:number) {
  const {mode,outfit} = look
  // Even the shortest walk has time for one arm change. Tiny vehicle hops
  // stay still, as do all paused trips and reduced-motion views.
  const animate = !still && (mode === 'walk' || duration>500)
  return `<span data-travel-cameo data-mode="${escape(mode)}" data-outfit="${escape(outfit)}" aria-hidden="true">
    <span class="cam-stage${animate ? ' travel-moving' : ''}">${traveler(id,look)}</span></span>`
}
export function playerTravelCam(player:Player,reduced:boolean) {
  const trip = player.trip
  if (!trip) return ''
  const clothes = player.retail?.clothes
  const active = clothes?.find(item=>item.active)?.id
  const outfit = active === 'threads-business' || active === 'threads-dress' || active === 'threads-casual'
    ? active : clothes?.length && !active ? 'empty' : 'unknown'
  return camera(player.portrait,{mode:trip.mode,outfit},reduced || Boolean(trip.hold),trip.endsAt-trip.startedAt)
}

export function tvTravelCams(game:BoardView|null|undefined,looks:Record<number,TravelLook>|undefined,reduced:boolean) {
  if (game?.phase !== 'active' || !looks) return ''
  const cards = game.seats.flatMap(({trip,id,name,portrait})=>{
    const look = looks[id]
    if (!trip || !look || !Object.hasOwn(travelModes,look.mode)) return []
    const label = trip.hold ? 'Paused' : travelModes[look.mode].label
    return [`<div class="cam-card" data-seat="${id}" style="--seat:${seatColor(id)}">
      ${camera(portrait,look,reduced || Boolean(trip.hold),trip.endsAt-trip.startedAt)}
      <div class="cam-caption"><b>${id}</b><strong>${escape(name)}</strong><span>${label}</span></div></div>`]
  })
  return cards.length ? `<section class="travel-strip" aria-label="Travel cam" style="--count:${cards.length}">${cards.join('')}</section>` : ''
}
