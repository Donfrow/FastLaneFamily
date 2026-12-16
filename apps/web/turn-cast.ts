import {placePawns,type BoardView} from './map-view.ts'
import {drawCourseLinks} from './career-view.ts'
import {compactControllerQuery} from './quick-navigation.ts'

type ScrollPosition = [number,number,number]
export type CastFrame = {sequence:number;seat:number;week:number;html:string;scroll?:ScrollPosition[]}
export type CastPacket = {type:'cast';frame:CastFrame|null}

const scrollAreas = '.venue-content,.catalog,.career-catalog,.hiring-catalog,.delivery-catalog,.week-start-notices,.phone-content,.newspaper-content,.purchase,.review-content'
const roomControls = '.turn-management,.room-kick,[data-action="management"]'

export function captureTurn(board:HTMLElement) {
  const copy = board.cloneNode(true) as HTMLElement
  const inputs = board.querySelectorAll('input')
  for (const [index,input] of [...copy.querySelectorAll('input')].entries()) {
    const original = inputs[index]
    input.toggleAttribute('checked',original.checked)
    if (original.type === 'password' || original.type === 'file') input.removeAttribute('value')
    else input.setAttribute('value',original.value)
  }
  const selects = board.querySelectorAll('select')
  for (const [index,select] of [...copy.querySelectorAll('select')].entries()) {
    for (const [optionIndex,option] of [...select.options].entries()) {
      option.toggleAttribute('selected',selects[index].options[optionIndex].selected)
    }
  }
  const fields = board.querySelectorAll('textarea')
  for (const [index,field] of [...copy.querySelectorAll('textarea')].entries()) field.textContent = fields[index].value
  copy.querySelectorAll(roomControls).forEach(control=>control.remove())
  const scroll:ScrollPosition[] = []
  const areas = [...board.querySelectorAll(scrollAreas)].filter(area=>!area.closest(roomControls))
  areas.forEach((area,index)=>{
    if (scroll.length < 50 && (area.scrollTop || area.scrollLeft)) scroll.push([index,area.scrollTop,area.scrollLeft])
  })
  return {html:copy.innerHTML,scroll}
}

const htmlTags = new Set('a article aside b br button canvas caption dd details div dl dt em fieldset figcaption figure footer form h1 h2 h3 h4 h5 header hr i img input label legend li main meter ol optgroup option p progress s section select small span strong summary table tbody td textarea th thead tr ul'.split(' '))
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

export function turnCastViewer(board:HTMLElement) {
  let screen:HTMLIFrameElement|undefined
  let frame:CastFrame|null = null
  let game:BoardView|null = null
  let offset = 0
  let rendered:string|undefined
  let animation = 0
  const resize = new ResizeObserver(()=>draw())

  function draw() {
    const mirror = screen?.contentDocument?.querySelector<HTMLElement>('#board')
    if (!mirror || !frame) return
    if (rendered !== frame.html) {
      mirror.replaceChildren(readOnlyMarkup(mirror.ownerDocument,frame.html))
      rendered = frame.html
    }
    const clocks = mirror.querySelector('.map-clocks')
    const small = screen?.contentWindow?.matchMedia(compactControllerQuery).matches
    if (clocks && small && clocks.parentElement !== mirror) mirror.querySelector('.hud')?.after(clocks)
    else if (clocks && !small && clocks.parentElement === mirror) mirror.querySelector('.map-shell')?.append(clocks)
    const areas = mirror.querySelectorAll(scrollAreas)
    const positions = new Map((frame.scroll ?? []).map(([index,top,left])=>[index,{top,left}]))
    areas.forEach((area,index)=>{
      const {top,left} = positions.get(index) ?? {top:0,left:0}
      if (area.scrollTop !== top || area.scrollLeft !== left) area.scrollTo(left,top)
    })
    drawCourseLinks(mirror,false)
    cancelAnimationFrame(animation)
    const view = game
    const map = mirror.querySelector<HTMLElement>('[data-map]')?.dataset.map
    if (!view || !map) return
    const reduced = matchMedia('(prefers-reduced-motion: reduce)').matches
    const animate = () => {
      placePawns(mirror,map,view,Date.now()+offset,!reduced)
      if (!reduced && view.seats.some(seat=>seat.trip)) animation = requestAnimationFrame(animate)
    }
    animate()
  }

  function clear() {
    cancelAnimationFrame(animation)
    resize.disconnect()
    screen?.remove()
    screen = undefined
    frame = null
    rendered = undefined
  }

  return {
    clear,
    update(next:CastFrame|null,view:BoardView|null,clockOffset:number) {
      if (!next || view?.phase !== 'active' || view.active !== next.seat || view.week !== next.week) {
        clear()
        return
      }
      frame = next
      game = view
      offset = clockOffset
      if (screen?.parentNode === board) {
        draw()
        return
      }
      screen = document.createElement('iframe')
      screen.dataset.turnCast = ''
      screen.title = 'Live turn · read only'
      screen.tabIndex = -1
      // Scripts and navigation are disabled. Same-origin access lets the parent safely update the isolated view.
      screen.setAttribute('sandbox','allow-same-origin')
      const styles = [...document.querySelectorAll<HTMLLinkElement>('link[rel="stylesheet"]')]
        .filter(link=>new URL(link.href).origin === location.origin)
        .map(link=>link.outerHTML).join('')
      screen.srcdoc = `<!doctype html><html><head><meta charset="utf-8"><meta name="viewport" content="width=device-width, initial-scale=1"><meta http-equiv="Content-Security-Policy" content="default-src 'none'; img-src 'self' data:; style-src 'self' 'unsafe-inline'; base-uri 'none'; form-action 'none'">${styles}</head><body><main id="board" inert></main></body></html>`
      rendered = undefined
      screen.addEventListener('load',draw,{once:true})
      board.prepend(screen)
      resize.observe(screen)
    },
  }
}
