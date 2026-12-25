import {placePawns,seatColor,type BoardView} from './map-view.ts'
import {portraitImage} from './portrait-view.ts'
import {isV21,isV22,isV23,isV24} from './release.ts'
import {drawCourseLinks} from './career-view.ts'
import {compactControllerQuery} from './quick-navigation.ts'
import type {CastAudioFrame} from './turn-cast-audio.ts'
import {weeklyNoticePage} from './weekly-notice.ts'
import projectedVenueStyles from './tv-venue.css?inline'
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
import './touch-select.css'

type ScrollPosition = [number,number,number]
export type CastFrame = {sequence:number;seat:number;week:number;html:string;scroll?:ScrollPosition[];audio?:CastAudioFrame}
export type CastPacket = {type:'cast';frame:CastFrame|null}

// Only a TV already showing this turn may retain its last frame during a socket gap.
export function heldProjection(frame:CastFrame|null,game:BoardView|null,
  room:{mode?:string;bulletin?:unknown;seats:{id:number;presence:string}[]}) {
  if (!isV24() || !frame || room.mode !== 'turn-cast' || room.bulletin ||
      game?.phase !== 'active' || game.active !== frame.seat || game.week !== frame.week ||
      !game.seats.some(s=>s.id === frame.seat && s.phase === 'playing') ||
      !room.seats.some(s=>s.id === frame.seat && s.presence !== 'removed' && s.presence !== 'dropped')) return null
  return frame.audio ? {...frame,audio:undefined} : frame
}

const scrollAreas = `.venue-content,.catalog,.career-catalog,.hiring-catalog,.delivery-catalog,${weeklyNoticePage},.phone-content,.newspaper-page,.purchase,.review-content`
const roomControls = '.turn-management,.room-kick,[data-action="management"]'
const pawnSelector = '.pawn[data-pawn]'
const projectedCatalogs = '.venue .catalog, .delivery-panel .delivery-catalog'
const catalogRows = '.retail-item, .course-row, .treatment-card, .press-desk-card, .office-job-card, .job-row, .pawn-offer, .workplace-role-card, .bank-quotes > button, .delivery-catalog > button'

function castScrollAreas(board:HTMLElement) {
  // Append new areas so scroll indices still work when a controller has an older build open.
  return new Set([...board.querySelectorAll(scrollAreas),
    ...board.querySelectorAll('.rail,.right-rail-details,.bank-ticker-window'),
    ...board.querySelectorAll('.apartment-info,.park-controls,.park-result,.home-inspector,.confirm')])
}

export function captureTurn(board:HTMLElement) {
  const copy = board.cloneNode(true) as HTMLElement
  // TVs render their own trip strip. Never mirror private travel artwork to other players.
  copy.querySelectorAll('[data-travel-cameo]').forEach(node=>node.remove())
  // The TV lays out its own map, independent of the phone's zoom and pan.
  if (isV22()) {
    const camera = copy.querySelector('.portrait-camera')
    const frame = camera?.querySelector<HTMLElement>('.map-frame')
    if (camera && frame) {
      for (const key of ['x','y','width','height']) frame.style.removeProperty('--camera-'+key)
      camera.replaceWith(frame)
    }
    copy.querySelectorAll('.portrait-tools,.portrait-name,.portrait-route').forEach(node=>node.remove())
  }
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
  if (isV22()) {
    copy.querySelectorAll('.destination[data-selected]').forEach(lot=>lot.removeAttribute('data-selected'))
    copy.querySelectorAll('[data-selected-destination],[data-finder-district]').forEach(node=>node.remove())
    const finder = copy.querySelector<HTMLSelectElement>('select[data-map-icon="destination-list"]')
    if (finder) for (const option of finder.options) option.toggleAttribute('selected',option.value==='')
    const go = copy.querySelector<HTMLButtonElement>('[data-map-icon="destination-go"]')
    if (go) {
      go.removeAttribute('data-go')
      go.disabled = true
    }
  }
  const fields = board.querySelectorAll('textarea')
  for (const [index,field] of [...copy.querySelectorAll('textarea')].entries()) field.textContent = fields[index].value
  copy.querySelectorAll(roomControls).forEach(control=>control.remove())
  const copiedCatalogs = copy.querySelectorAll(projectedCatalogs)
  for (const [index,catalog] of [...board.querySelectorAll<HTMLElement>(projectedCatalogs)].entries()) {
    if (!catalog.scrollTop) continue
    const top = catalog.getBoundingClientRect().top + catalog.clientTop
    const items = [...catalog.querySelectorAll(catalogRows)]
    const firstVisible = items.findIndex(item=>item.getBoundingClientRect().bottom > top)
    if (firstVisible !== -1) {
      copiedCatalogs[index]?.querySelectorAll(catalogRows)[firstVisible]?.setAttribute('data-tv-catalog-anchor','')
    }
  }
  const scroll:ScrollPosition[] = []
  const areas = [...castScrollAreas(board)].filter(area=>!area.closest(roomControls))
  const copiedAreas = isV24() ? [...castScrollAreas(copy)] : []
  areas.forEach((area,index)=>{
    if (copiedAreas[index] && area.clientHeight && area.scrollHeight <= area.clientHeight + 1)
      copiedAreas[index].setAttribute('data-tv-fits','')
    if (scroll.length < 50 && (area.scrollTop || area.scrollLeft)) scroll.push([index,area.scrollTop,area.scrollLeft])
  })
  const picker = board.ownerDocument.querySelector('.touch-select-dialog[open][data-cast-picker]')
  const options = picker?.querySelector<HTMLElement>('.touch-select-options')
  if (picker && options) {
    const panel = document.createElement('section')
    panel.className = 'cast-picker'
    const title = picker.querySelector('h2')!.cloneNode(true)
    const list = options.cloneNode(true) as HTMLElement
    const range = options.scrollHeight - options.clientHeight
    list.dataset.scrollFraction = String(range > 0 ? options.scrollTop / range : 0)
    panel.append(title,list)
    copy.append(panel)
  }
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
  let observedStage:HTMLElement|undefined
  let pageTimer:number|undefined
  type Page = {area:Element;key:string;top:number}
  let pages = new Map<number,Page>()
  function stopPaging() {
    clearInterval(pageTimer)
    pageTimer = undefined
    pages.clear()
  }
  function advancePages() {
    for (const page of pages.values()) {
      const {area,top} = page
      const limit = area.scrollHeight - area.clientHeight
      page.top = top >= limit - 1 ? 0 : Math.min(limit,top + Math.ceil(area.clientHeight * .82))
      area.scrollTop = page.top
    }
  }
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
    const reduced = motion.matches || board.hasAttribute('data-tv-reduced')
    placePawns(mirror,map,game,now,!reduced)
    if (reduced || !game.seats.some(({trip})=>trip && !trip.hold && now < trip.endsAt)) {
      stopAnimation()
    } else if (animation === undefined) {
      animation = requestAnimationFrame(()=>{
        animation = undefined
        paintPawns()
      })
    }
  }

  function observeStage() {
    if (!screen?.hasAttribute('data-tv-projection')) return
    const stage = board.querySelector<HTMLElement>(':scope > :is(.host-world,.map-viewport)') ?? board
    if (stage === observedStage) return
    if (observedStage) resize.unobserve(observedStage)
    observedStage = stage
    resize.observe(stage)
  }

  // The active player is mirrored inside a scaled iframe. Keep the actual travel
  // animation in the unscaled parent and line it up with the same portrait box.
  function placeTvPortrait(mirror:HTMLElement,scale:number) {
    const strip = board.querySelector<HTMLElement>('.travel-strip')
    strip?.removeAttribute('data-docked')
    const seat = game?.seats.find(s=>s.id === frame?.seat && s.phase === 'playing')
    const hud = mirror.querySelector<HTMLElement>(':scope > .hud')
    const portrait = hud?.querySelector<HTMLElement>('.who .portrait-hud')
    if (!seat || !hud || !portrait || portrait.dataset.portraitId !== seat.portrait ||
        !mirror.hasAttribute('data-tv-side-hud') || screen?.style.visibility === 'hidden') {
      mirror.removeAttribute('data-tv-portrait')
      return
    }
    mirror.setAttribute('data-tv-portrait','')
    mirror.style.setProperty('--tv-portrait-seat',seatColor(seat.id))
    const box = portrait.getBoundingClientRect()
    const side = Math.round(box.width*scale)
    if (side < 112 || hud.scrollHeight > hud.clientHeight || hud.scrollWidth > hud.clientWidth) {
      mirror.removeAttribute('data-tv-portrait')
      return
    }
    if (!strip || !seat.trip || strip.querySelector('.cam-card:only-child')?.getAttribute('data-seat') !== String(seat.id)) return
    strip.style.setProperty('--dock-x',Math.round(box.left*scale)+'px')
    strip.style.setProperty('--dock-y',Math.round(box.top*scale)+'px')
    strip.style.setProperty('--dock-size',side+'px')
    strip.setAttribute('data-docked','')
  }

  function draw() {
    if (!screen || !frame) return
    const project = screen.hasAttribute('data-tv-projection')
    let scale = 1
    if (project) {
      observeStage()
      const width = observedStage?.clientWidth ?? board.clientWidth
      const height = observedStage?.clientHeight ?? board.clientHeight
      if (width > 0 && height > 0) {
        // Exceed the compact touch breakpoints, then fit the entire desktop view.
        scale = Math.min(1,width/1440,height/850)
        screen.style.width = Math.ceil(width/scale)+'px'
        screen.style.height = Math.ceil(height/scale)+'px'
        screen.style.transform = `scale(${scale})`
        const textScale = isV24() ? Number(board.style.getPropertyValue('--tv-scale')) || 1 : 1
        screen.contentDocument?.querySelector<HTMLElement>('#board')?.style.setProperty(
          '--tv-venue-text',Math.min(36,Math.max(22,20/scale)*textScale)+'px')
      }
    }
    const mirror = screen.contentDocument?.querySelector<HTMLElement>('#board')
    if (!mirror) return
    if (rendered !== frame.html) {
      const content = readOnlyMarkup(mirror.ownerDocument,frame.html)
      // A costume in the controller HUD must not replace the public portrait.
      const outfit = project && content.querySelector('.hud .who .portrait-outfit')
      const active = outfit && game?.seats.find(s=>s.id === frame?.seat)
      if (outfit && active) outfit.outerHTML = portraitImage(active.portrait,'hud')
      // TV viewers cannot dismiss casino chatter. Keep the game and payouts visible.
      if (isV24() && screen.hasAttribute('data-tv-projection')) {
        const casino = content.querySelector('.venue[data-venue=casino]')
        const greeting = casino?.querySelector('.portrait > .greeting')
        if (greeting) casino?.querySelector('.casino-floor')?.after(greeting)
      }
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
      const shell = mirror.querySelector<HTMLElement>('.map-shell')
      const [mapWidth,mapHeight] = (shell?.style.getPropertyValue('--map-ratio') ?? '').split('/').map(Number)
      const gutter = mapWidth > 0 && mapHeight > 0
        ? mirror.clientWidth - (mirror.clientHeight - 50) * mapWidth / mapHeight - 12 : 0
      // On a wide TV, keep the portrait in place when a route switches
      // between a square district and the wider city overview.
      const wideStage = mirror.clientWidth * scale >= 980 && mirror.clientHeight * scale >= 600 &&
        mirror.clientWidth >= 1.4 * mirror.clientHeight
      const rail = wideStage && mapWidth && mapHeight ? 235 : gutter >= 160 ? Math.min(235,Math.floor(gutter)) : 0
      mirror.toggleAttribute('data-tv-side-hud',rail > 0)
      mirror.style.setProperty('--tv-side-width',rail+'px')
      const map = shell?.querySelector('.map-frame')?.getBoundingClientRect()
      if (map?.width && map.height) {
        const bounds = mirror.getBoundingClientRect()
        mirror.style.setProperty('--tv-map-width',map.width+'px')
        mirror.style.setProperty('--tv-map-height',map.height+'px')
        mirror.style.setProperty('--tv-map-center',map.top - bounds.top + map.height/2+'px')
        mirror.style.setProperty('--tv-map-center-x',map.left - bounds.left + map.width/2+'px')
      }
    }
    const options = mirror.querySelector<HTMLElement>('.cast-picker .touch-select-options')
    if (options) options.scrollTop = Number(options.dataset.scrollFraction) * (options.scrollHeight - options.clientHeight)
    const areas = [...castScrollAreas(mirror)]
    const overlay = isV24() && screen.hasAttribute('data-tv-projection')
      ? [...mirror.querySelectorAll(':scope > :is(.overlay,.cast-picker,.week-start-panel,.newspaper-reader)')].at(-1) : null
    const nextPages = new Map<number,Page>()
    const positions = new Map((frame.scroll ?? []).map(([index,top,left])=>[index,{top,left}]))
    areas.forEach((area,index)=>{
      let {top,left} = positions.get(index) ?? {top:0,left:0}
      if (screen?.hasAttribute('data-tv-projection') && area.matches(projectedCatalogs)) {
        const anchor = area.querySelector('[data-tv-catalog-anchor]')
        if (anchor) {
          top = area.scrollTop + anchor.getBoundingClientRect().top - area.getBoundingClientRect().top - area.clientTop
          top = Math.max(0,Math.min(top,area.scrollHeight-area.clientHeight))
        }
      }
      if (overlay?.contains(area) && area.clientHeight && area.scrollHeight > area.clientHeight + 1 &&
          area.hasAttribute('data-tv-fits') && !positions.has(index)) {
        // Follow a selection first, then show the remaining pages even if the phone never scrolls.
        const picked = area.querySelector('[aria-expanded=true],[aria-pressed=true],[aria-selected=true],[aria-current=page]')
        const key = [area.className,area.textContent,picked?.outerHTML,area.clientHeight,area.scrollHeight].join('|')
        const previous = pages.get(index)
        if (previous?.key === key) top = previous.top
        else if (picked) {
          const rect = picked.getBoundingClientRect()
          const center = area.scrollTop + rect.top - area.getBoundingClientRect().top + rect.height/2
          top = Math.max(0,Math.min(center - area.clientHeight/2,area.scrollHeight-area.clientHeight))
        }
        nextPages.set(index,{area,key,top})
      }
      if (area.scrollTop !== top || area.scrollLeft !== left) area.scrollTo(left,top)
    })
    if (!nextPages.size || [...nextPages].some(([index,page])=>pages.get(index)?.key !== page.key)) stopPaging()
    pages = nextPages
    if (pages.size && pageTimer === undefined) pageTimer = window.setInterval(advancePages,6000)
    paintPawns()
    // Follow the public map only between decisions. Keep shops and prompts mirrored.
    const mapOnly = isV21() && board.hasAttribute('data-tv-follow') &&
      mirror.querySelector('.map-frame') && !mirror.querySelector('.venue,.phone,.overlay,[role="dialog"],.newspaper-reader,.private-notices:not(:empty)')
    screen.style.visibility = mapOnly ? 'hidden' : ''
    if (project) placeTvPortrait(mirror,scale)
    drawCourseLinks(mirror,false)
  }

  function clear() {
    board.querySelector('.travel-strip[data-docked]')?.removeAttribute('data-docked')
    stopPaging()
    stopAnimation()
    resize.disconnect()
    observedStage = undefined
    screen?.remove()
    screen = undefined
    frame = null
    rendered = undefined
    renderedMap = undefined
  }

  return {
    clear,
    observeStage,
    update(next:CastFrame|null,view:BoardView|null,project = false) {
      if (!next || view?.phase !== 'active' || view.active !== next.seat || view.week !== next.week) {
        stopPaging()
        if (project && screen?.parentNode === board && view && view.phase !== 'over') {
          // Keep the styled iframe ready while the public map shows between turns.
          screen.style.visibility = 'hidden'
          const mirror = screen.contentDocument?.querySelector('#board')
          mirror?.removeAttribute('data-tv-portrait')
          mirror?.replaceChildren()
          board.querySelector('.travel-strip[data-docked]')?.removeAttribute('data-docked')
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
        .hud-audio, .hud .your-turn { display: none }
        #board > .hud {
          font: 600 19px/1.25 system-ui,sans-serif;
          background: #222441;
          color: #ffedce;
        }
        #board > .hud .who {
          font-size: 25px;
          font-weight: 750;
          overflow-wrap: anywhere;
        }
        #board .map-clock > span,
        #board .map-player { font: 650 18px/1.2 system-ui,sans-serif; }
        #board:has(> .map-viewport > .map-action-panel) {
          --tv-footer-height: 66px;
          --map-clock-height: 36px;
          grid-template: minmax(0,1fr) var(--tv-footer-height) / minmax(0,1fr);
        }
        #board:has(> .map-viewport > .map-action-panel) > .map-viewport { display: contents; }
        #board .map-viewport:has(> .map-action-panel) > .map-shell {
          --map-art-width: min(calc(100vw - var(--tv-side-width, 0px) - 12px),
            calc((100dvh - var(--tv-footer-height) - var(--map-clock-height) - 12px) * (var(--map-ratio))));
          grid-area: 1 / 1;
          place-self: center;
          width: var(--map-art-width);
        }
        #board .map-shell:has(> .map-header)::before,
        #board .map-header, #board .map-action-content, #board > .hud .shortcuts { display: none; }
        #board:has(> .map-viewport > .map-action-panel) > .hud {
          grid-area: 2 / 1;
          margin: 0 138px 6px 6px;
          padding: 4px 8px;
          gap: 3px 12px;
          overflow: hidden;
        }
        #board .map-action-panel {
          grid-area: 2 / 1;
          place-self: stretch end;
          width: 126px;
          margin: 0 6px 6px 0;
          justify-content: center;
        }
        #board .map-end-actions { justify-content: center; margin: 0; }
        #board[data-tv-side-hud]:has(> .map-viewport > .map-action-panel) {
          --tv-footer-height: 0px;
          grid-template: minmax(0,1fr) / var(--tv-side-width) minmax(0,1fr);
        }
        #board[data-tv-side-hud] .map-viewport:has(> .map-action-panel) > .map-shell { grid-area: 1 / 2; }
        #board[data-tv-side-hud]:has(> .map-viewport > .map-action-panel) > .hud {
          grid-area: 1 / 1;
          align-self: stretch;
          align-content: start;
          margin: 6px 0 68px 6px;
        }
        #board[data-tv-side-hud] > .hud :is(.who, .stats) { display: grid; gap: 8px; }
        #board[data-tv-side-hud] > .hud .who strong { min-width: 0; }
        #board[data-tv-portrait] > .hud :is(.who,.stats) {
          width: 100%;
          min-width: 0;
          grid-template-columns: minmax(0,1fr);
          gap: 6px;
        }
        #board[data-tv-portrait] > .hud .who .portrait-hud {
          order: -2;
          width: 100%;
          height: auto;
          aspect-ratio: 1;
          object-fit: cover;
          border: 3px solid var(--tv-portrait-seat);
          margin: 6px 0 4px;
        }
        #board[data-tv-portrait] > .hud .who strong { order: -1; font-size: 30px; }
        #board[data-tv-portrait] > .hud .who > span { font-size: 20px; color: #f2d8b0; margin-bottom: 4px; }
        #board[data-tv-portrait] > .hud .stats {
          padding-top: 12px;
          border-top: 1px solid #78738e;
          gap: 14px;
        }
        #board[data-tv-portrait] > .hud .stats span { white-space: normal; }
        #board[data-tv-portrait] > .transit {
          grid-area: 1 / 1 / 2 / 2;
          inset: auto 10px 80px 16px;
          width: auto;
          transform: none;
          flex-direction: column;
          align-items: stretch;
          overflow-wrap: anywhere;
          font: 600 18px/1.25 system-ui,sans-serif;
        }
        #board[data-tv-side-hud] .map-action-panel {
          grid-area: 1 / 1;
          place-self: end stretch;
          width: auto;
          margin: 0 0 6px 6px;
        }
        #board > :is(.venue[data-venue], .venue.hiring, .phone.delivery-panel, .newspaper-reader),
        #board:has(> .map-viewport > .map-action-panel) > :is(.venue[data-venue], .venue.hiring, .phone.delivery-panel, .newspaper-reader) {
          grid-row: auto;
          top: var(--tv-map-center,50%);
          left: var(--tv-map-center-x,50%);
          max-width: calc(var(--tv-map-width,100vw) - 24px);
          max-height: min(var(--window-height),calc(var(--tv-map-height,100vh) - 24px));
        }
        ${projectedVenueStyles}
      </style>` : ''
      screen.srcdoc = `<!doctype html><html data-release="${isV24() ? '2.4' : isV23() ? '2.3' : isV22() ? '2.2' : isV21() ? '2.1' : '2'}"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width, initial-scale=1"><meta http-equiv="Content-Security-Policy" content="default-src 'none'; img-src 'self' data:; style-src 'self' 'unsafe-inline'; base-uri 'none'; form-action 'none'">${styles}${projectionStyles}</head><body><main id="board" inert></main></body></html>`
      rendered = undefined
      screen.addEventListener('load',draw,{once:true})
      board.prepend(screen)
      if (project) observeStage()
      else resize.observe(screen)
      if (project) draw()
    },
  }
}
