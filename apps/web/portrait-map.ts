import {mapAtlas} from './map-atlas.ts'
import {isV22,isV23} from './release.ts'

type Point = {x:number;y:number}
type View = Point & {zoom:number;names:boolean}
const portrait = matchMedia('(orientation: portrait) and (max-width: 720px)')
const clamp = (v:number,min:number,max:number)=>Math.min(max,Math.max(min,v))
const preferences = new Map<string,Pick<View,'zoom'|'names'>>()
let current:{frame:HTMLElement;owner:string;map:string;view:View;seat:number;moving:boolean;
  dispose:()=>void;paint:()=>void;follow:(point:number[])=>void}|undefined
let resizeListener:AbortController|undefined
let resetOwner:string|undefined

function startingView(map:string,owner:string):View {
  const saved=preferences.get(owner+'|'+map)
  return {x:.5,y:.5,zoom:map==='city'?1:saved?.zoom ?? 1,names:saved?.names ?? true}
}

export function clearPortraitPreferences() {
  preferences.clear()
  resetOwner=undefined
}

export function resetPortrait() {
  if (!current) return
  const {view,map,owner,paint} = current
  resetOwner=owner
  Object.assign(view,startingView(map,owner),{zoom:map==='city'?1:view.zoom})
  const here=current.frame.querySelector<HTMLElement>('.destination[data-here]')
  if (here && map!=='city') {
    view.x=parseFloat(here.style.left)/100
    view.y=parseFloat(here.style.top)/100
  }
  paint()
}

export function followPortrait(board:HTMLElement,seat:number,point:number[]) {
  if (current?.moving && current.seat===seat && board.contains(current.frame)) current.follow(point)
}

export function mountPortrait(board:HTMLElement,owner:string,moving:boolean) {
  const recenter=resetOwner===owner
  resetOwner=undefined
  resizeListener?.abort()
  const frame = owner && isV22() ? board.querySelector<HTMLElement>('.map-shell .map-frame') : null
  const maps = mapAtlas()
  const map = frame?.dataset.map
  const previous = current
  current = undefined
  previous?.dispose()
  if (!frame || !map || !maps[map]) return
  resizeListener = new AbortController()
  portrait.addEventListener('change',()=>mountPortrait(board,owner,moving),{signal:resizeListener.signal})
  if (!portrait.matches) return
  const view = previous?.owner===owner && previous.map===map ? previous.view : startingView(map,owner)
  const seat = Number(board.querySelector<HTMLElement>('[data-finder-seat]')?.dataset.finderSeat)
  const camera = document.createElement('div')
  camera.className = 'portrait-camera'
  frame.before(camera)
  camera.append(frame)
  const events = new AbortController()
  const options = {signal:events.signal}
  const [w,h] = maps[map].size
  const max = map==='city'?6:3
  const readable = map==='city'?1400:isV23()?280:360
  const tools = board.querySelectorAll<HTMLButtonElement>('.portrait-tools [data-zoom]')
  const exits = [...frame.querySelectorAll<HTMLElement>('.district-sign')].map(button=>({
    button,
    lateral:button.dataset.edge==='east' || button.dataset.edge==='west',
    fraction:parseFloat(button.style.getPropertyValue('--exit-position'))/100,
  }))
  let width=0,height=0,fit=0,fitHeight=0,left=0,top=0
  let lastWidth=0,lastNames=false
  function paint() {
    if (!fit) return
    const fw=fit*view.zoom, fh=fitHeight*view.zoom
    const offset = (viewport:number,size:number,centre:number)=>size<=viewport ?
      (viewport-size)/2 : clamp(viewport/2-centre*size,viewport-size,0)
    left=offset(width,fw,view.x)
    const jumps=map==='city' && height-fitHeight>=104
    const inset=jumps ? 52 : 0
    top=inset+offset(height-2*inset,fh,view.y)
    view.x=(width/2-left)/fw
    view.y=fh<=height-2*inset ? .5 : (height/2-top)/fh
    frame!.style.setProperty('--camera-x',left+'px')
    frame!.style.setProperty('--camera-y',top+'px')
    camera.classList.toggle('city-jumps',jumps)
    // Keep exits on the visible edge, following their road as the map pans.
    const clipped = map!=='city' && (fw>width+.01 || fh>height+.01)
    camera.classList.toggle('district-overflow',clipped)
    if (clipped) {
      for (const {button,lateral,fraction} of exits) {
        const position = lateral ? fraction*fh+Math.min(0,top) : fraction*fw+Math.min(0,left)
        button.style.setProperty('--visible-exit',position+'px')
      }
    }
    if (lastWidth===fw && lastNames===view.names) return
    lastWidth=fw
    lastNames=view.names
    frame!.style.setProperty('--camera-width',fw+'px')
    frame!.style.setProperty('--camera-height',fh+'px')
    camera.classList.toggle('camera-detail',fw>=readable)
    camera.toggleAttribute('data-names',view.names)
    for (const button of tools) {
      const action=button.dataset.zoom
      if (action==='names') button.setAttribute('aria-pressed',String(view.names && fw>=readable))
    }
  }
  function resize() {
    width=camera.clientWidth
    height=camera.clientHeight
    camera.style.setProperty('--viewport-width',width+'px')
    camera.style.setProperty('--viewport-height',height+'px')
    if (!width || !height) return
    // District terrain and road coordinates fill the viewport together.
    // Keep the city overview at its original ratio with room for jump rows.
    fit=map==='city' ? Math.min(width,height*w/h) : width
    fitHeight=map==='city' ? fit*h/w : height
    camera.style.setProperty('--sprite-scale',String(Math.min(1,fit*h/w/fitHeight)))
    camera.style.setProperty('--sprite-width',String(Math.min(1,fitHeight*w/h/fit)))
    camera.style.setProperty('--terrain-ratio',String(fitHeight/fit))
    lastWidth=0
    paint()
  }
  function remember() {
    preferences.set(owner+'|'+map,{zoom:view.zoom,names:view.names})
  }
  for (const button of tools) button.addEventListener('click',event=>{
    event.stopPropagation()
    switch (button.dataset.zoom) {
      case 'names':
        if (fit*view.zoom<readable && fit) {
          view.names=true
          view.zoom=Math.min(max,(readable+1)/fit)
          reveal(selected() ?? camera.querySelector('.destination[data-here]'))
        } else view.names=!view.names
        break
      case 'fit': view.x=view.y=.5;view.zoom=1;break
    }
    remember()
    paint()
  },options)

  // Anchor the point under the fingers while scaling. Pointer capture begins
  // only after a drag so a stationary tap still reaches the building button.
  const pointers = new Map<number,Point>()
  let start:Point={x:0,y:0}, span=0, zoom=1, origin:Point=start
  let dragged=false
  function gesture() {
    const [a,b=a]=pointers.values()
    return {x:(a.x+b.x)/2,y:(a.y+b.y)/2,distance:Math.hypot(a.x-b.x,a.y-b.y)}
  }
  function begin() {
    const g=gesture()
    const rect=camera.getBoundingClientRect()
    start=g
    span=g.distance
    zoom=view.zoom
    origin={x:rect.x+left,y:rect.y+top}
  }
  camera.addEventListener('pointerdown',event=>{
    if (event.button!==0 || pointers.size>=2 || !fit) return
    dragged=pointers.size>0
    pointers.set(event.pointerId,{x:event.clientX,y:event.clientY})
    begin()
  },options)
  camera.addEventListener('pointermove',event=>{
    if (!pointers.has(event.pointerId)) return
    pointers.set(event.pointerId,{x:event.clientX,y:event.clientY})
    const g=gesture()
    if (!dragged && Math.hypot(g.x-start.x,g.y-start.y)<7) return
    dragged=true
    if (!camera.hasPointerCapture(event.pointerId)) camera.setPointerCapture(event.pointerId)
    const rect=camera.getBoundingClientRect()
    view.zoom=span ? clamp(zoom*g.distance/span,1,max) : zoom
    const scale=view.zoom/zoom
    view.x=(width/2+rect.x-g.x+(start.x-origin.x)*scale)/(fit*view.zoom)
    view.y=(height/2+rect.y-g.y+(start.y-origin.y)*scale)/(fitHeight*view.zoom)
    paint()
  },options)
  function end(event:PointerEvent) {
    if (!pointers.delete(event.pointerId)) return
    if (pointers.size) begin()
    else if (dragged) remember()
  }
  for (const type of ['pointerup','pointercancel'] as const) window.addEventListener(type,end,options)
  camera.addEventListener('click',event=>{
    if (dragged && event.detail) {
      event.stopImmediatePropagation()
      event.preventDefault()
    }
  },{...options,capture:true})
  camera.addEventListener('dragstart',event=>event.preventDefault(),options)

  function reveal(target:HTMLElement|null) {
    if (!target) return
    view.x=parseFloat(target.style.left)/100
    view.y=parseFloat(target.style.top)/100
    paint()
  }
  camera.addEventListener('focusin',event=>{
    if (event.target instanceof HTMLElement && event.target.matches('.destination:focus-visible')) reveal(event.target)
  },options)
  const selected=()=>camera.querySelector<HTMLElement>('.destination[data-selected]')
  board.querySelector('select[data-map-icon="destination-list"]')?.addEventListener('change',()=>reveal(selected()),options)
  const observer=new ResizeObserver(resize)
  observer.observe(camera)
  resize()
  if (recenter && map!=='city') reveal(camera.querySelector('.destination[data-here]'))
  else if (previous?.map!==map || previous.owner!==owner) {
    reveal(selected() ?? (view.zoom>1.5 ? camera.querySelector('.destination[data-here]') : null))
  }
  current={frame,owner,map,seat,moving,view,paint,follow:([x,y])=>{
    if (pointers.size) return
    view.x=x/100
    view.y=y/100
    paint()
  },dispose:()=>{
    observer.disconnect()
    events.abort()
    if (camera.isConnected) camera.replaceWith(frame)
  }}
}
