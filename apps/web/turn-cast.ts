import {placePawns,type BoardView} from './map-view.ts'
import {drawCourseLinks} from './career-view.ts'
import {compactControllerQuery} from './quick-navigation.ts'
import type {CastAudioFrame} from './turn-cast-audio.ts'
import {weeklyNoticePage} from './weekly-notice.ts'
// The standalone display does not load the player modules that normally import these styles.
import './bank-ticker.css'
import './belongings.css'
import './casino-stage.css'
import './club-stage-view.css'
import './current-stats.css'
import './delivery-catalog.css'
import './pawn-view.css'
import './press-desk.css'
import './week-start-view.css'

type ScrollPosition = [number,number,number]
export type CastFrame = {sequence:number;seat:number;week:number;html:string;scroll?:ScrollPosition[];audio?:CastAudioFrame}
export type CastPacket = {type:'cast';frame:CastFrame|null}

const scrollAreas = `.venue-content,.catalog,.career-catalog,.hiring-catalog,.delivery-catalog,${weeklyNoticePage},.phone-content,.newspaper-page,.purchase,.review-content`
const roomControls = '.turn-management,.room-kick,[data-action="management"]'
const pawnSelector = '.pawn[data-pawn]'

function castScrollAreas(board:HTMLElement) {
  // Append new areas so scroll indices still work when a controller has an older build open.
  return new Set([...board.querySelectorAll(scrollAreas),
    ...board.querySelectorAll('.rail,.right-rail-details,.bank-ticker-window')])
}

export function captureTurn(board:HTMLElement) {
  const copy = board.cloneNode(true) as HTMLElement
  // Viewers position these sprites from the trip, independently of the controller's clock.
  for (const pawn of copy.querySelectorAll<HTMLElement>(pawnSelector)) {
    pawn.style.removeProperty('left')
    pawn.style.removeProperty('top')
    pawn.removeAttribute('data-facing')
    pawn.removeAttribute('hidden')
  }
  const inputs = board.querySelectorAll('input')
  for (const [index,input] of [...copy.querySelectorAll('input')].entries()) {
    const original = inputs[index]
    input.toggleAttribute('checked',original.checked)
    if (original.type === 'password' || original.type === 'file') input.removeAttribute('value')
    else input.setAttribute('value',original.value)
  }
  const selects = board.querySelectorAll('select')
  for (const [index,select] of [...copy.querySelectorAll('select')].entries()) {
    select.removeAttribute('data-touch-select')
    for (const [optionIndex,option] of [...select.options].entries()) {
      option.toggleAttribute('selected',selects[index].options[optionIndex].selected)
    }
  }
  copy.querySelectorAll('[data-touch-select-trigger]').forEach(control=>control.remove())
  const fields = board.querySelectorAll('textarea')
  for (const [index,field] of [...copy.querySelectorAll('textarea')].entries()) field.textContent = fields[index].value
  copy.querySelectorAll(roomControls).forEach(control=>control.remove())
  const scroll:ScrollPosition[] = []
  const areas = [...castScrollAreas(board)].filter(area=>!area.closest(roomControls))
  areas.forEach((area,index)=>{
    if (scroll.length < 50 && (area.scrollTop || area.scrollLeft)) scroll.push([index,area.scrollTop,area.scrollLeft])
  })
  return {html:copy.innerHTML,scroll}
}

const htmlTags = new Set('a article aside b br button canvas caption dd details div dl dt em fieldset figcaption figure footer form h1 h2 h3 h4 h5 header hr i img input label legend li main meter nav ol optgroup option p progress s section select small span strong summary table tbody td textarea tfoot th thead tr ul'.split(' '))
const svgTags = new Set(['svg','path','g','line','rect','circle','polyline','polygon','text','title'])
const attributes = new Set('alt checked class colspan d disabled fill for height hidden id label max maxlength min minlength multiple name open placeholder points preserveAspectRatio readonly role rowspan selected size step stroke stroke-width title type value vector-effect viewBox width x x1 x2 y y1 y2 cx cy r'.split(' '))
const safeImage = (url:string) => /^(?:\/assets\/[\w./%-]+\.(?:png|webp|jpe?g|gif|svg)|data:image\/(?:png|webp|jpeg|gif);base64,[a-z\d+/=]+)$/i.test(url) &&
  !url.includes('..') && !url.includes('%')

function safeStyle(raw:string) {
  // The map and venue animations use inline lengths, colors and local image variables.
  return raw.split(';').filter(declaration=>{
    const colon = declaration.indexOf(':')
    if (colon <= 0) return false
    const name = declaration.slice(0,colon).trim()
    const value = declaration.slice(colon+1).trim()
    if (!/^(?:--[a-z\d-]+|left|top|right|bottom|width|height|transform|background-image|background-position|grid-area|animation-delay|opacity|color)$/i.test(name)) return false
    const image = /^url\(['"]?(\/assets\/[\w./-]+)['"]?\)$/i.exec(value)
    if (image) return safeImage(image[1])
    return /^[#\w\s.,%()+*/-]+$/.test(value) && !/(?:url|image|src)\s*\(/i.test(value)
  }).join(';')
}

function readOnlyMarkup(doc:Document,html:string) {
  const parsed = doc.createElement('template')
  parsed.innerHTML = html
  for (const node of parsed.content.querySelectorAll('*')) {
    const svg = node.namespaceURI === 'http://www.w3.org/2000/svg'
    if (!(svg ? svgTags : htmlTags).has(node.localName)) {
      node.remove()
      continue
    }
    for (const attribute of [...node.attributes]) {
      const {name,value} = attribute
      if (name === 'src' && node.localName === 'img' && safeImage(value)) continue
      if (name === 'style') {
        node.setAttribute('style',safeStyle(value))
        continue
      }
      if ((name === 'fill' || name === 'stroke') && !/^[#\w]+$/.test(value)) {
        node.removeAttribute(name)
        continue
      }
      if (!attributes.has(name) && !name.startsWith('aria-') && !name.startsWith('data-')) node.removeAttribute(name)
    }
  }
  return parsed.content
}

export function turnCastViewer(board:HTMLElement,animationTime:()=>number) {
  let screen:HTMLIFrameElement|undefined
  let frame:CastFrame|null = null
  let game:BoardView|null = null
  let rendered:string|undefined
  let renderedMap:string|undefined
  let animation:number|undefined
  const resize = new ResizeObserver(()=>draw())
  const motion = matchMedia('(prefers-reduced-motion: reduce)')
  motion.addEventListener('change',()=>paintPawns())

  function stopAnimation() {
    if (animation !== undefined) cancelAnimationFrame(animation)
    animation = undefined
  }

  function paintPawns() {
    if (!frame || !game) return
    const mirror = screen?.contentDocument?.querySelector<HTMLElement>('#board')
    const map = mirror?.querySelector<HTMLElement>('.map-frame')?.dataset.map
    if (!mirror || !map) return
    const now = animationTime()
    placePawns(mirror,map,game,now,!motion.matches)
    if (motion.matches || !game.seats.some(({trip})=>trip && !trip.hold && now < trip.endsAt)) {
      stopAnimation()
    } else if (animation === undefined) {
      animation = requestAnimationFrame(()=>{
        animation = undefined
        paintPawns()
      })
    }
  }

  function draw() {
    if (!screen || !frame) return
    if (screen.hasAttribute('data-tv-projection')) {
      const width = board.clientWidth
      const height = (board.querySelector<HTMLElement>('.host-info')?.offsetTop ?? board.clientHeight)
      if (width > 0 && height > 0) {
        // Exceed the compact touch breakpoints, then fit the entire desktop view.
        const scale = Math.min(1,width/1440,height/850)
        screen.style.width = Math.ceil(width/scale)+'px'
        screen.style.height = Math.ceil(height/scale)+'px'
        screen.style.transform = `scale(${scale})`
      }
    }
    const mirror = screen.contentDocument?.querySelector<HTMLElement>('#board')
    if (!mirror) return
    if (rendered !== frame.html) {
      const content = readOnlyMarkup(mirror.ownerDocument,frame.html)
      const existingMap = mirror.querySelector<HTMLElement>('.map-frame')
      const nextMap = content.querySelector<HTMLElement>('.map-frame')
      const mapMarkup = nextMap?.outerHTML
      if (existingMap && nextMap && renderedMap === mapMarkup) {
        // Keep the live map mounted when only the controller's controls or venue change.
        let current:Node = existingMap
        let replacement:Node = nextMap
        while (current !== mirror) {
          const parent = current.parentNode!
          const children = [...replacement.parentNode!.childNodes]
          const index = children.indexOf(replacement as ChildNode)
          for (const child of [...parent.childNodes]) if (child !== current) child.remove()
          const anchor = current as ChildNode
          anchor.before(...children.slice(0,index))
          anchor.after(...children.slice(index+1))
          current = parent
          replacement = replacement.parentNode!
        }
      } else {
        if (existingMap?.dataset.map === nextMap?.dataset.map) {
          const existing = new Map([...mirror.querySelectorAll<HTMLElement>(pawnSelector)].map(pawn=>[pawn.dataset.pawn,pawn]))
          for (const pawn of content.querySelectorAll<HTMLElement>(pawnSelector)) {
            const previous = existing.get(pawn.dataset.pawn)
            if (previous && previous.title === pawn.title && previous.innerHTML === pawn.innerHTML) pawn.replaceWith(previous)
          }
        }
        mirror.replaceChildren(content)
      }
      renderedMap = mapMarkup
      rendered = frame.html
    }
    const clocks = mirror.querySelector('.map-clocks')
    const small = screen.contentWindow?.matchMedia(compactControllerQuery).matches
    if (clocks && small && clocks.parentElement !== mirror) mirror.querySelector('.hud')?.after(clocks)
    else if (clocks && !small && clocks.parentElement === mirror) mirror.querySelector('.map-shell')?.append(clocks)
    if (screen.hasAttribute('data-tv-projection')) {
      const map = mirror.querySelector('.map-frame')?.getBoundingClientRect()
      if (map?.width && map.height) {
        mirror.style.setProperty('--tv-map-width',map.width+'px')
        mirror.style.setProperty('--tv-map-height',map.height+'px')
        mirror.style.setProperty('--tv-map-center',map.top - mirror.getBoundingClientRect().top + map.height/2+'px')
      }
    }
    const areas = [...castScrollAreas(mirror)]
    const positions = new Map((frame.scroll ?? []).map(([index,top,left])=>[index,{top,left}]))
    areas.forEach((area,index)=>{
      const {top,left} = positions.get(index) ?? {top:0,left:0}
      if (area.scrollTop !== top || area.scrollLeft !== left) area.scrollTo(left,top)
    })
    paintPawns()
    screen.style.visibility = ''
    drawCourseLinks(mirror,false)
  }

  function clear() {
    stopAnimation()
    resize.disconnect()
    screen?.remove()
    screen = undefined
    frame = null
    rendered = undefined
    renderedMap = undefined
  }

  return {
    clear,
    update(next:CastFrame|null,view:BoardView|null,project = false) {
      if (!next || view?.phase !== 'active' || view.active !== next.seat || view.week !== next.week) {
        if (project && screen?.parentNode === board && view && view.phase !== 'over') {
          // Keep the styled iframe ready while the public map shows between turns.
          screen.style.visibility = 'hidden'
          screen.contentDocument?.querySelector('#board')?.replaceChildren()
          stopAnimation()
          frame = null
          rendered = undefined
          renderedMap = undefined
          return
        }
        clear()
        return
      }
      frame = next
      game = view
      if (screen?.parentNode === board) {
        draw()
        return
      }
      screen = document.createElement('iframe')
      screen.dataset.turnCast = ''
      screen.toggleAttribute('data-tv-projection',project)
      if (project) screen.style.visibility = 'hidden'
      screen.title = 'Live turn · read only'
      screen.tabIndex = -1
      // Scripts and navigation are disabled. Same-origin access lets the parent safely update the isolated view.
      screen.setAttribute('sandbox','allow-same-origin')
      const styles = [...document.querySelectorAll<HTMLLinkElement>('link[rel="stylesheet"]')]
        .filter(link=>new URL(link.href).origin === location.origin)
        .map(link=>link.outerHTML).join('')
      const projectionStyles = project ? `<style>
        .hud-audio { display: none }
        #board > :is(.venue[data-venue]:not(.hiring), .newspaper-reader) {
          grid-row: auto;
          top: var(--tv-map-center,50%);
          max-width: calc(var(--tv-map-width,100vw) - 24px);
          max-height: min(var(--window-height),calc(var(--tv-map-height,100vh) - 24px));
        }
      </style>` : ''
      screen.srcdoc = `<!doctype html><html><head><meta charset="utf-8"><meta name="viewport" content="width=device-width, initial-scale=1"><meta http-equiv="Content-Security-Policy" content="default-src 'none'; img-src 'self' data:; style-src 'self' 'unsafe-inline'; base-uri 'none'; form-action 'none'">${styles}${projectionStyles}</head><body><main id="board" inert></main></body></html>`
      rendered = undefined
      screen.addEventListener('load',draw,{once:true})
      board.prepend(screen)
      resize.observe(project ? board : screen)
      if (project) draw()
    },
  }
}
