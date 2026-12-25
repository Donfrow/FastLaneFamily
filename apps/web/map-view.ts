import {gridRoads} from '../../packages/game-core/grid.ts'
import {mapAtlas,type Frame} from './map-atlas.ts'
import {locationById, locations, roads, projectPublic, travelDestinationBlock, travelQuote} from '../../packages/game-core/index.ts'
import {tripProgress} from '../../packages/game-core/travel-redirect.ts'
import {portraitImage} from './portrait-view.ts'
import {asset,escape} from './ui-assets.ts'
import {districtLinks} from './district-links.ts'
import './public-badges.css'
import {followPortrait} from './portrait-map.ts'
import './portrait-map.css'
import {isV21,isV22,isV23} from './release.ts'

export {asset,escape} from './ui-assets.ts'
export type BoardView = ReturnType<typeof projectPublic>
export function timeExpiredOnBoard(previous:BoardView|null|undefined,next:BoardView|null|undefined) {
  return Boolean(previous && next?.seats.some(seat=>seat.timeExhaustedWeek === previous.week &&
    previous.seats.some(prior=>prior.id === seat.id && prior.timeExhaustedWeek !== previous.week)))
}
type PublicSeat = BoardView['seats'][number]
type Point = number[]
const seatColors = ['#e85647','#53b4e2','#fddb6d','#b783db','#87bf4a','#f395bf']
export const seatColor = (id:number) => seatColors[(id-1)%seatColors.length]

const roadSummary = (count:number) => count === 1 ? '1 road closed' : `${count} roads closed`

export function needsCityRoute(map:string,nodes:readonly string[]) {
  const frame = mapAtlas()[map]
  return map !== 'city' && nodes.some(node=>{
    const location = locationById.get(node)
    return !frame?.points[node] || Boolean(location && location.district !== map)
  })
}

export function publicWeekLabel(view:BoardView|null|undefined) {
  if (!view) return 'Lobby'
  return `Week ${view.week}${view.phase === 'briefing' ? ' briefing' : ''}`
}

function showWeekEnd(seat:PublicSeat|undefined, phase:BoardView['phase']|undefined) {
  return phase === 'active' && (seat?.phase === 'finished' || seat?.outOfTime)
}

export function publicVenueLabel(seat:PublicSeat|undefined, phase:BoardView['phase']|undefined) {
  if (showWeekEnd(seat,phase)) return 'End of Week'
  return seat && !seat.trip ? locationById.get(seat.location)?.label ?? '' : ''
}

export function publicSeatStatusMarkup(seat:PublicSeat|undefined,presence:string) {
  const phase = seat?.phase === 'finished' || seat?.phase === 'retired' ? 'Finished' : seat?.outOfTime ? 'Out of time' : seat?.phase === 'playing' ? 'Playing' : seat ? 'Waiting' : ''
  const connection = presence === 'dropped' ? 'Disconnected' : presence === 'recovering' ? 'Recovering' : presence === 'connected' ? 'Connected' : ''
  const parts = [phase,connection].filter(Boolean).map(label=>`<span>${label}</span>`)
  return parts.length ? `<span data-public-seat-status>${parts.join(' · ')}</span>` : ''
}
const tripStatus = (seat:PublicSeat) => seat.trip ? seat.trip.hold ? 'paused' : 'traveling' : 'stopped'

export function publicClosureMarkup(view:BoardView|null|undefined) {
  const count = view?.town.closed.length ?? 0
  return count ? `<p class="public-closures">${roadSummary(count)}</p>` : ''
}

export function publicTravelMarkup(seat:PublicSeat|undefined) {
  if (!seat?.trip) return ''
  const destination = locationById.get(seat.trip.nodes.at(-1) ?? '')
  return `<div class="public-travel" data-public-travel="${seat.id}">
    ${destination ? `<span class="public-route-name">→ ${escape(destination.name)}</span>` : ''}
    <span>${seat.trip.hold ? 'Travel paused' : 'Traveling'} <span data-travel-percent aria-hidden="true">0%</span></span>
    <progress max="100" value="0" aria-label="${escape(seat.name)} travel progress"></progress>
  </div>`
}

export function updatePublicTravel(container:HTMLElement,view:BoardView,now:number) {
  for (const seat of view.seats) {
    const trip = seat.trip
    if (!trip) continue
    const display = container.querySelector<HTMLElement>(`[data-public-travel="${seat.id}"]`)
    const progress = display?.querySelector('progress')
    const label = display?.querySelector('[data-travel-percent]')
    if (!progress || !label) continue
    const at = trip.hold?.pausedAt ?? now
    const fraction = Math.max(0,Math.min(1,(at-trip.startedAt)/Math.max(1,trip.endsAt-trip.startedAt)))
    const percent = Math.floor(fraction*20)*5
    if (progress.value !== percent) {
      progress.value = percent
      label.textContent = percent+'%'
    }
  }
}

type PublicAnnouncement = {node:HTMLElement;room:string;closed:string;seats:Map<number,ReturnType<typeof tripStatus>>}
const publicAnnouncements = new WeakMap<HTMLElement,PublicAnnouncement>()

export function announcePublicTravel(container:HTMLElement,room:string|undefined,view:BoardView|null|undefined) {
  let announcer = publicAnnouncements.get(container)
  if (!room || !view) {
    if (announcer) announcer.node.remove()
    publicAnnouncements.delete(container)
    return
  }
  if (!announcer || announcer.room !== room) {
    announcer?.node.remove()
    const node = document.createElement('div')
    node.className = 'public-travel-announcer'
    node.setAttribute('role','status')
    container.after(node)
    announcer = {node,room,closed:'',seats:new Map()}
    publicAnnouncements.set(container,announcer)
  }
  const changes:string[] = []
  const closed = view.town.closed.join(',')
  if (closed !== announcer.closed) changes.push(closed ? roadSummary(view.town.closed.length)+'.' : 'Roads reopened.')
  announcer.closed = closed
  for (const seat of view.seats) {
    const state = tripStatus(seat)
    const before = announcer.seats.get(seat.id)
    if (before !== state) {
      if (state === 'paused') changes.push(seat.name+' paused travel.')
      if (state === 'traveling') changes.push(seat.name+(before === 'paused' ? ' resumed travel.' : ' is traveling.'))
      if (state === 'stopped' && before) changes.push(seat.name+' finished traveling.')
    }
    announcer.seats.set(seat.id,state)
  }
  if (changes.length) announcer.node.textContent = changes.join(' ')
}

function interpolate(start:Point,finish:Point,fraction:number) {
  return start.map((coordinate,axis)=>coordinate+(finish[axis]-coordinate)*fraction)
}

type RoadSegment = {start:Point;end:Point}

function roadLength({start,end}:RoadSegment,[width,height]:number[]) {
  return Math.hypot((end[0]-start[0])*width,(end[1]-start[1])*height)
}

function roadSegments(frame:Frame,from:string,to:string,begin:number,finish:number):RoadSegment[] {
  const start = frame.points[from]
  const end = frame.points[to]
  if (!start || !end || begin >= finish) return []
  const bends = frame.paths?.[[from,to].sort().join(':')] ?? []
  const points = [start,...(from < to ? bends : bends.toReversed()),end]
  const legs = points.slice(1).map((end,index)=>({start:points[index],end}))
  const lengths = legs.map(leg=>roadLength(leg,frame.size))
  const total = lengths.reduce((sum,length)=>sum+length,0)
  let distance = 0
  return legs.flatMap(({start,end},index)=>{
    const length = lengths[index]
    const first = Math.max(0,begin*total-distance)
    const last = Math.min(length,finish*total-distance)
    distance += length
    return first < last ? [{start:interpolate(start,end,first/length),end:interpolate(start,end,last/length)}] : []
  })
}

function roadFacing(segments:readonly RoadSegment[]) {
  const segment = segments.findLast(({start,end})=>Math.abs(end[0]-start[0]) > 0.00001)
  if (segment) return segment.end[0] < segment.start[0] ? 'left' : 'right'
}

function tripFacing(frame:Frame,nodes:string[],from:string,to:string|undefined,fraction:number,traveled:RoadSegment[]) {
  if (to) {
    const facing = roadFacing(traveled.length ? traveled : roadSegments(frame,from,to,fraction,1).slice(0,1))
    if (facing) return facing
  }
  // Vertical pieces keep the last horizontal heading, including across a junction.
  const edge = to ? nodes.findIndex((node,index)=>node === from && nodes[index+1] === to) : nodes.length-1
  for (let index = edge-1; index >= 0; index--) {
    const facing = roadFacing(roadSegments(frame,nodes[index],nodes[index+1],0,1))
    if (facing) return facing
  }
  return 'right'
}

function routeMarkup(seats:readonly PublicSeat[],frame:Frame) {
  type Segment = {road:string;start:Point;end:Point;forward:boolean}
  const usersByRoad = new Map<string,Set<number>>()
  const routes = seats.flatMap(({id,trip})=>{
    if (!trip) return []
    let remaining = trip.covered
    const segments:Segment[] = []
    for (const [index,weight] of trip.weights.entries()) {
      if (remaining <= 0) break
      const fromNode = trip.nodes[index]
      const toNode = trip.nodes[index+1]
      const offset = index === 0 ? trip.originFraction ?? 0 : 0
      const used = Math.min(remaining,weight*(1-offset))
      remaining -= used
      if (used <= 0 || weight <= 0) continue
      const forward = fromNode < toNode
      const road = forward ? `${fromNode}:${toNode}` : `${toNode}:${fromNode}`
      const pieces = roadSegments(frame,fromNode,toNode,offset,offset+used/weight)
      if (!pieces.length) continue
      if (!usersByRoad.has(road)) usersByRoad.set(road,new Set())
      usersByRoad.get(road)!.add(id)
      segments.push(...pieces.map(piece=>({...piece,road,forward})))
    }
    return segments.length ? [{id,segments}] : []
  })
  const seatsByRoad = new Map([...usersByRoad].map(([road,ids])=>[road,[...ids].sort((a,b)=>a-b)]))
  const [width,height] = frame.size
  const aspect = width/height
  const paths = routes.map(({id,segments})=>({id,path:segments.map(({road,start,end,forward})=>{
    const sharing = seatsByRoad.get(road)!
    // Use the same perpendicular for traffic traveling in either direction.
    const lane = (sharing.indexOf(id)-(sharing.length-1)/2) * (forward ? 0.8 : -0.8)
    const dx = end[0]-start[0]
    const dy = (end[1]-start[1])/aspect
    const length = Math.hypot(dx,dy)
    const x = length ? -dy*lane/length : 0
    const y = length ? dx*lane*aspect/length : 0
    return `M${start[0]+x},${start[1]+y} L${end[0]+x},${end[1]+y}`
  }).join(' ')}))
  if (!paths.length) return ''
  const outlines = paths.map(({path})=>`<path class="public-route-edge" d="${path}" vector-effect="non-scaling-stroke"/>`)
  const colors = paths.map(({id,path})=>`<path data-public-route="${id}" d="${path}" style="--route-color:${seatColor(id)}" vector-effect="non-scaling-stroke"/>`)
  return `<svg class="public-routes" viewBox="0 0 100 100" preserveAspectRatio="none" aria-hidden="true">${outlines.join('')}${colors.join('')}</svg>`
}

function frontage([x,y,width,height]:number[]) {
  const below = y + height / 2 < 88
  const center = y + (below ? height : -height) / 2
  return {below,position:[x,center],start:[x-width*.4,center],end:[x+width*.4,center]}
}

function protestFrontage(frame:Frame,view?:BoardView) {
  const protest = view?.town.protest
  const venue = protest?.venue ?? (protest?.road === 'industry-lower-east:warehouse' ? 'warehouse' : undefined)
  const lot = venue && frame.lots[venue]
  return lot ? frontage(lot) : undefined
}

function protestMarkup(map:string, frame:Frame, view?:BoardView) {
  const protest = view?.town.protest
  if (!protest) return ''
  const door = protestFrontage(frame,view)
  const road = (view?.town.grid ? gridRoads : roads).find(road => road.id === protest.road)
  let position:Point | undefined
  let below = false
  if (door) {
    below = door.below
    position = door.position
  } else if (road) {
    below = map === 'city' && (road.a === 'warehouse' || road.b === 'warehouse')
    position = roadSegments(frame,road.a,road.b,0,0.5).at(-1)?.end
  }
  if (!position) return ''
  const [x,y] = position
  return `<span class="road-protesters" aria-hidden="true"${below ? ' data-below-marker' : ''} style="left:${x}%;top:${y}%"><img src="${asset('graphics/map/protester-frames.png')}" alt=""></span>`
}

// Use the same road geometry and closures as the fare review. This is a
// visual preview only. The actual trip still requires confirmation.
export function previewPortraitRoute(board:HTMLElement,player:Parameters<typeof travelQuote>[0],town:BoardView['town'],review?:string) {
  if (!isV22() || player.trip) return
  const choices = board.querySelector<HTMLSelectElement>('select[data-map-icon="destination-list"]')
  const frame = board.querySelector<HTMLElement>('.map-frame')
  if (!choices || !frame) return
  const draw = () => {
    frame.querySelector('.portrait-route')?.remove()
    if (!review && (!choices.value || !frame.querySelector('.destination[data-selected]'))) return
    const map = frame.dataset.map!
    const quote = travelQuote(player,town,review ?? choices.value,'walk')
    if (!quote || needsCityRoute(map,quote.nodes)) return
    const atlas = mapAtlas()
    const segments = quote.nodes.slice(1).flatMap((to,i)=>roadSegments(atlas[map],quote.nodes[i],to,0,1))
    const path = segments.map(({start,end})=>'M'+start.join(',')+' L'+end.join(',')).join(' ')
    if (path) frame.insertAdjacentHTML('beforeend','<svg class="portrait-route" viewBox="0 0 100 100" preserveAspectRatio="none" aria-hidden="true"><path vector-effect="non-scaling-stroke" d="'+path+'"/></svg>')
  }
  choices.addEventListener('change',draw)
  draw()
}

const streetNames:Record<string,string> = {
  slum:'Slum Lord',pawn:'Pawn',liquor:'Hops', 'west-park':'Park',corner:'Corner Stop',
  poutine:'Poutine',tavern:'BJ\u2019s',bank:'Bank',news:'CBC', 'south-market':'Knechtel\u2019s',
  employment:'Jobs',casino:'Casino',bare:'Bare',gated:'Gated',uni:'University',techno:'Techno',
  hospital:'Hospital',library:'Library',pizza:'Coffee','river-park':'Park',best:'Best Buyish',
  dave:'Dave\u2019s',tom:'Tom\u2019s',leaky:'Leaky Valve','box-factory':'Box Plant','cracker-factory':'Crackers',
  'hernias-lumber':'Lumber',warehouse:'Warehouse'
}
const compactNames:Record<string,string> = {
  ...streetNames,slum:'Slum Apts',corner:'Corner',uni:'Bovine U',best:'Buyish',
  leaky:'Leaky',warehouse:'Depot', 'south-market':'Market','box-factory':'Boxes',
}
const cameraTools = `<div class="portrait-tools" role="group" aria-label="Map controls">
  <button type="button" data-zoom="fit" aria-label="Fit map">Fit</button>
  <button type="button" data-zoom="names" aria-pressed="true">Names</button>
</div>`

export function mapMarkup(map: string, view?: BoardView, interactive = false, workplace?:string, showPublicRoutes = false,
    controls?:{shortcuts:string;shortcutsOnMap:boolean;endWeek:string;status:string;clocks:string;finder:string;camera?:string;notices?:string},
    privatePawn?:{seatId:number;clubOutfit?:string;home?:string}) {
  const detail = interactive && privatePawn && isV22()
  const active = detail ? view?.seats.find(s=>s.id===privatePawn.seatId) : undefined
  const atlas = mapAtlas()
  const frame = atlas[map] ?? atlas.city
  const [width,height] = frame.size
  const pieces = frame.pieces.map(({sprite,box:[x,y,w,h]}) => (
    `<img class="building-art" src="${asset('graphics/map/'+sprite)}" alt="" style="left:${x}%;top:${y}%;width:${w}%;height:${h}%">`
  ))
  const names = isV23() && map !== 'city' ? compactNames : streetNames
  const targets = interactive ? locations.filter(location => map === 'city' || location.district === map).flatMap(location => {
    const lot = frame.lots[location.id]
    if (!lot) return []
    const [x,y,w,h] = lot
    const workingHere = location.id === workplace
    const blocked = view && travelDestinationBlock(view.town,location.id)
    const anchor = detail && map !== 'city' ? `;--lot-base:${y+h/2}%;--lot-height:${h}%` : ''
    const markers = detail ? [
      active && !active.trip && active.location === location.id ? 'data-here' : '',
      active?.trip?.nodes.at(-1) === location.id ? 'data-arriving' : '',
      privatePawn.home === location.id ? 'data-home' : '', blocked ? 'data-closed' : ''
    ].join(' ') : ''
    const sign = detail ? '<span class="portrait-name" aria-hidden="true">'+escape(names[location.id] ?? location.label)+'</span>' : ''
    const description = [blocked,workingHere ? 'Your workplace' : ''].filter(Boolean).join(' ')
    return `<button type="button" class="destination" style="left:${x}%;top:${y}%;width:${w}%;height:${h}%${anchor}"
      data-go="${location.id}" ${markers} aria-label="${escape(location.name)}" title="${escape(location.name)}"${workingHere ? ' data-workplace' : ''}${description ? ` aria-description="${escape(description)}"` : ''}>
      <span>${escape(location.label)}</span>${sign}${workingHere ? '<span class="workplace-marker" aria-hidden="true">Work</span>' : ''}</button>`
  }) : []
  const closures = (view?.town.grid ? gridRoads : roads).filter(road => view?.town.closed.includes(road.id)).flatMap(road => {
    // Clear the open streets at each junction, as on the VGA map.
    const corner = road.id === 'corner:ring-west'
    const approach = corner || road.id === 'industry-lower-east:warehouse'
    const segments = roadSegments(frame,road.a,road.b,corner ? 0.4 : 0.25,approach ? 1 : 0.75)
    let marker = segments.sort((a,b)=>roadLength(b,frame.size)-roadLength(a,frame.size))[0]
    const protest = view?.town.protest
    const door = protest?.road === road.id && protestFrontage(frame,view)
    if (door) marker = door
    else if (map === 'city' && road.kind === 'bridge') {
      const river = roadSegments(frame,road.a,road.b,0,1).find(({start,end})=>
        Math.min(start[0],end[0]) <= 67.2 && Math.max(start[0],end[0]) > 67.2)
      if (river) {
        const {start,end} = river
        const left = interpolate(start,end,(67.2-start[0])/(end[0]-start[0]))
        const right = interpolate(start,end,(Math.min(73.4,Math.max(start[0],end[0]))-start[0])/(end[0]-start[0]))
        marker = {start:left,end:right}
      }
    }
    if (!marker) return []
    const {start,end} = marker
    const x = end[0] - start[0], y = (end[1] - start[1]) * height/width
    const angle = Math.atan2(y,x) * 180/Math.PI
    return `<span class="closure" data-closed-road="${road.id}" role="img" aria-label="Road closed" style="left:${start[0]}%;top:${start[1]}%;--road-dx:${x};--road-dy:${y};width:${Math.hypot(x,y)}%;transform:rotate(${angle}deg)"></span>`
  })
  const visibleSeats = view?.active != null
    ? view.seats.filter(seat=>view.phase === 'active' && seat.id === view.active && seat.phase === 'playing')
    : view?.seats ?? []
  const paws = visibleSeats.flatMap(seat => {
    const point = frame.points[seat.location]
    if (!point && !seat.trip) return []
    const [x,y] = point ?? [0,0]
    const number = showPublicRoutes ? `<b class="public-pawn-number">${seat.id}</b>` : ''
    const end = showPublicRoutes && showWeekEnd(seat,view?.phase) ? '<b class="public-pawn-end">END</b>' : ''
    const outfit = privatePawn?.seatId === seat.id ? privatePawn.clubOutfit : undefined
    return `<span class="pawn" data-pawn="${seat.id}" title="${escape(seat.name)}" style="left:${x}%;top:${y}%;--pawn:${seatColor(seat.id)}">${portraitImage(seat.portrait,'pawn','',outfit)}${number}${end}</span>`
  })
  const routeSeats = visibleSeats.filter(seat=>showPublicRoutes || privatePawn?.seatId === seat.id)
  return `<section class="map-viewport" aria-label="Town board"><div class="map-shell" style="--map-ratio:${width}/${height};--map-art-image:url('${asset('graphics/map/'+frame.background)}')">
    ${controls ? `<header class="map-header">${controls.status}${controls.shortcutsOnMap ? `<div class="map-week-controls">${controls.shortcuts}</div>` : ''}</header>` : ''}
    <div class="map-frame" data-map="${map}" style="background-image:var(--map-art-image)">
    <div class="map-art" aria-hidden="true">${pieces.join('')}</div>${closures.join('')}${protestMarkup(map,frame,view)}${targets.join('')}${interactive ? districtLinks(map,frame.points) : ''}<div class="pawns" aria-hidden="true"${showPublicRoutes ? ' data-public-pawns' : ''}>
      ${routeMarkup(routeSeats,frame)}${paws.join('')}</div>
    ${detail ? '' : controls?.notices ?? ''}</div>${detail ? controls?.notices ?? '' : ''}${controls?.clocks ?? ''}
  </div>${controls ? `<aside class="map-action-panel private" aria-label="Map actions">
    <div class="map-action-content">${controls.camera ?? ''}${controls.finder}${controls.shortcutsOnMap ? '' : controls.shortcuts}</div>
    <div class="map-end-actions">${detail ? cameraTools : ''}${controls.endWeek}</div>
  </aside>` : ''}</section>`
}

export function placePawns(container: HTMLElement, map: string, view: BoardView, now: number, motion: boolean) {
  container.querySelector('.road-protesters')?.toggleAttribute('data-still',!motion)
  const atlas = mapAtlas()
  const frame = atlas[map] ?? atlas.city
  const publicMap = Boolean(container.querySelector('[data-public-pawns]'))
  const stacks = new Map<string,{point:Point;pawns:HTMLElement[]}>()
  for (const seat of view.seats) {
    const pawn = container.querySelector<HTMLElement>(`[data-pawn="${seat.id}"]`)
    if (!pawn) continue
    if (view.active != null && (view.phase !== 'active' || view.active !== seat.id || seat.phase !== 'playing')) {
      pawn.hidden = true
      continue
    }
    const trip = seat.trip
    let point = frame.points[seat.location]
    let facing = 'right'
    if (trip && motion) {
      const {from,to,fraction} = tripProgress(trip,now).anchor
      const start = frame.points[from]
      const finish = to && frame.points[to]
      const traveled = to ? roadSegments(frame,from,to,0,fraction) : []
      const progressed = traveled.at(-1)?.end
      point = progressed || start || finish || point
      if (!publicMap && point) followPortrait(container,seat.id,point)
      facing = tripFacing(frame,trip.nodes,from,to,fraction,traveled)
    }
    if (pawn.dataset.facing !== facing) pawn.dataset.facing = facing
    pawn.hidden = !point
    if (!point) continue
    const position = point.join(',')
    const stack = stacks.get(position)
    if (stack) stack.pawns.push(pawn)
    else stacks.set(position,{point,pawns:[pawn]})
  }
  const enhanced = publicMap && isV21()
  const scale = enhanced ? Number(container.style.getPropertyValue('--tv-scale')) || 1 : 1
  const layer = enhanced ? container.querySelector<HTMLElement>('[data-public-pawns]') : null
  const anchors = layer ? [...layer.querySelectorAll<HTMLElement>('.public-group-anchor')] : []
  for (const {point,pawns} of stacks.values()) {
    if (layer && pawns.length > 1) {
      const marker = anchors.pop() ?? document.createElement('span')
      if (!marker.parentElement) {
        marker.className = 'public-group-anchor'
        layer.append(marker)
      }
      marker.style.left = point[0]+'%'
      marker.style.top = point[1]+'%'
    }
    for (const [offset,pawn] of pawns.entries()) {
      if (publicMap) placePublicClusterPawn(pawn,point,offset,pawns.length,scale,enhanced)
      else {
        pawn.style.left = `calc(${point[0]}% + ${offset*18}px)`
        pawn.style.top = point[1] + '%'
      }
    }
  }
  for (const unused of anchors) unused.remove()
}

function placePublicClusterPawn(pawn:HTMLElement,point:Point,index:number,count:number,scale:number,enhanced:boolean) {
  const columns = Math.min(3,count)
  const row = Math.floor(index/columns)
  const rowCount = Math.min(columns,count-row*columns)
  // Reserve a 66px cell for the portrait, seat number and END tag.
  const horizontal = (index%columns-(rowCount-1)/2)*66*scale
  const edge = columns*33*scale
  const rowHeight = 43*scale
  const top = 34*scale+(Math.ceil(count/columns)-1)*rowHeight
  const lift = enhanced && count > 1 ? 15*scale : 0
  pawn.style.left = `calc(clamp(${edge}px, ${point[0]}%, calc(100% - ${edge}px)) + ${horizontal}px)`
  pawn.style.top = `calc(clamp(${top}px, ${point[1]}% - ${lift}px, calc(100% - ${5*scale}px)) - ${row*rowHeight}px)`
}
