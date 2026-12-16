import {announcePublicTravel,escape,mapMarkup,placePawns,publicClosureMarkup,publicSeatStatusMarkup,publicTravelMarkup,publicVenueLabel,publicWeekLabel,updatePublicTravel,type BoardView} from './map-view.ts'
import {gameAudio} from './game-audio.ts'
import {publicNews} from './public-news.ts'
import {action} from './ui-controls.ts'
import {rejoinControls,type PendingRejoin} from './rejoin-view.ts'
import {screenAwake} from './screen-awake.ts'
import {turnCastViewer,type CastFrame} from './turn-cast.ts'
import './lan.css'

type DisplaySnapshot = {code:string;revision:number;capacity:number;serverTime:number;game:BoardView|null;endedByHost?:boolean;mode?:string;
  seats:{id:number;name:string;presence:string}[]}
const board = document.querySelector<HTMLElement>('#board')!
const castViewer = turnCastViewer(board)
const audio = gameAudio(board)
const awake = screenAwake(board)
const news = publicNews(board,audio,()=>{ if (snapshot) render(snapshot) },true)
const motion = matchMedia('(prefers-reduced-motion: reduce)')
let snapshot:DisplaySnapshot|undefined
let hostControls = false
let hostInfoMinimized = false
let controlsOpen = false
let renderedBulletin:string|undefined
let pendingRejoins:PendingRejoin[] = []
let approving:string|undefined
let approvalStatus = ''
let clockOffset = 0
let stopped = false
let polling = false
let pollTimer:number|undefined
let animationFrame:number|undefined
let statusMessage:string|undefined
let endDialog:HTMLDialogElement|undefined
let castFrame:CastFrame|null = null
const exitLink = '<a class="tv-launch" data-exit-tv href="/network?from=tv">Exit TV display</a>'

function showStatus(message:string) {
  if (statusMessage === message) return
  statusMessage = message
  castViewer.clear()
  castFrame = null
  endDialog?.close()
  awake.update(false)
  news.update(undefined,undefined)
  renderedBulletin = undefined
  news.syncAudio()
  board.innerHTML = mapMarkup('city') + `<section class="room-banner"><p role="status">${escape(message)}</p>${exitLink}</section>`
}

function render(room:DisplaySnapshot) {
  statusMessage = undefined
  const {code,game:town,seats} = room
  awake.update(town?.phase !== 'over')
  news.update(code,town)
  const bulletin = news.alertKey()
  const newBulletin = bulletin !== renderedBulletin
  renderedBulletin = bulletin
  const winners = seats.filter(seat=>town?.winners.includes(seat.id)).map(seat=>escape(seat.name)).join(' and ')
  const phase = room.endedByHost ? 'Game ended by host' :
    town?.phase === 'over' ? (winners ? winners+' won' : 'Room closed') : publicWeekLabel(town)
  const canEnd = hostControls && town && town.phase !== 'over'
  const active = room.mode === 'turn-cast' && town?.phase === 'active' ? seats.find(seat=>seat.id === town.active) : undefined
  const focused = document.activeElement
  const focusedAction = focused instanceof HTMLButtonElement && board.contains(focused) ? focused.dataset.action : undefined
  const exitFocused = focused?.matches('[data-exit-tv]')
  const focusedSetting = focused instanceof HTMLInputElement && focused.closest('#host-info-controls') ? focused.dataset.setting : undefined
  const awakeFocused = focused?.matches('[data-screen-awake]')
  const rosterFocused = focused?.matches('.room-roster > ul')
  if (!canEnd || snapshot?.code !== code) endDialog?.close()
  const players = seats.map(seat=>{
    const current = town?.seats.find(player=>player.id === seat.id)
    const venue = publicVenueLabel(current,town?.phase)
    return `<li data-seat="${seat.id}"><div class="tv-seat"><div class="tv-seat-name"><span class="public-seat-number">Seat ${seat.id}</span><strong>${escape(seat.name)}</strong></div>${publicSeatStatusMarkup(current,seat.presence)}
      ${venue ? `<span data-public-location>${escape(venue)}</span>` : ''}
      ${publicTravelMarkup(current)}</div></li>`
  }).join('')
  const requests = hostControls ? rejoinControls(pendingRejoins,Boolean(approving)) : ''
  const status = hostControls && approvalStatus ? `<p class="tv-rejoin-status" role="status">${escape(approvalStatus)}</p>` : ''
  const hidden = hostInfoMinimized ? ' hidden' : ''
  const scroll = board.querySelector('.room-roster > ul')?.scrollLeft ?? 0
  const controlsScroll = board.querySelector('#host-info-controls')?.scrollTop ?? 0
  const controlsLabel = pendingRejoins.length ? `TV controls (${pendingRejoins.length} rejoin)` : 'TV controls'
  for (const node of board.querySelectorAll(':scope > :not([data-turn-cast])')) node.remove()
  board.insertAdjacentHTML('afterbegin',mapMarkup('city',town ?? undefined,false,undefined,true) +
    `<div class="host-info"><section class="room-banner" aria-label="TV room status"><h1>Room ${escape(code)}</h1><p>${phase} · ${seats.length}/${room.capacity} players</p>
      ${active ? `<p>${escape(active.name)} is playing their turn.</p>` : ''}</section>
      <div id="host-info-details"${hidden}>${players ? `<section class="room-roster" aria-label="Players"><ul tabindex="0">${players}</ul></section>` : ''}${news.summary()}</div>
      <div class="tv-footer-actions">
        ${action('toggle-host-info',hostInfoMinimized ? 'Show players' : 'Hide players',`aria-expanded="${!hostInfoMinimized}" aria-controls="host-info-details"`)}
        ${action('tv-controls',controlsLabel,`aria-expanded="${controlsOpen}" aria-controls="host-info-controls"`)}
        ${hostControls && town?.phase === 'over' ? '<a class="tv-launch" href="/network">New game</a>' : ''}
      </div>
      <section class="tv-room-panel" id="host-info-controls" aria-label="TV settings"${controlsOpen ? '' : ' hidden'}>
        ${requests}${status}${publicClosureMarkup(town)}<div class="tv-room-controls">
        ${audio.musicControl()}${audio.soundControl()}${awake.markup()}${exitLink}${canEnd ? action('end-tv-game','End game') : ''}
        </div></section></div>` + news.alert())
  const roster = board.querySelector<HTMLElement>('.room-roster > ul')
  if (roster) roster.scrollLeft = scroll
  board.querySelector('#host-info-controls')!.scrollTop = controlsScroll
  news.syncAudio()
  announcePublicTravel(board,room.endedByHost ? undefined : code,town)
  if (bulletin && newBulletin && !endDialog?.open) {
    board.querySelector<HTMLElement>('[data-action="close-public-news"]')?.focus({preventScroll:true})
  } else if (focusedAction || exitFocused) {
    const target = focusedAction && board.querySelector<HTMLElement>(`[data-action="${CSS.escape(focusedAction)}"]:not(:disabled)`)
    const nextFocus = target || board.querySelector<HTMLElement>(controlsOpen ? '[data-exit-tv]' : '[data-action="tv-controls"]')
    nextFocus?.focus({preventScroll:true})
  } else if (awakeFocused) board.querySelector<HTMLElement>('[data-screen-awake]')?.focus({preventScroll:true})
  else if (focusedSetting) board.querySelector<HTMLElement>(`[data-setting="${CSS.escape(focusedSetting)}"]`)?.focus({preventScroll:true})
  else if (rosterFocused) roster?.focus({preventScroll:true})
}

board.addEventListener('click',event=>{
  const button = event.target instanceof Element ? event.target.closest<HTMLButtonElement>('button[data-action]') : null
  if (!button || button.disabled) return
  const room = snapshot
  if (!room) return
  if (news.handle(button.dataset.action)) return
  if (button.dataset.action === 'toggle-host-info') {
    hostInfoMinimized = !hostInfoMinimized
    render(room)
    return
  }
  if (button.dataset.action === 'tv-controls') {
    controlsOpen = !controlsOpen
    render(room)
    return
  }
  if (!hostControls) return
  if (button.dataset.action?.startsWith('approve:')) {
    const request = pendingRejoins.find(({id})=>button.dataset.action === 'approve:'+id)
    if (request && !approving) void approveRejoin(room,request)
    return
  }
  if (button.dataset.action !== 'end-tv-game' || !room.game || room.game.phase === 'over' || endDialog?.open) return
  const dialog = document.createElement('dialog')
  endDialog = dialog
  dialog.className = 'tv-end-dialog'
  dialog.setAttribute('aria-labelledby','tv-end-title')
  dialog.innerHTML = `<form method="dialog"><h2 id="tv-end-title">End game</h2>
    <p>End the game in room ${escape(room.code)} for everyone? No winner will be declared.</p>
    <p role="status" data-end-status></p>
    <footer><button value="cancel" autofocus>Cancel</button><button type="submit" class="primary" value="end">End game for everyone</button></footer>
  </form>`
  dialog.addEventListener('close',()=>{
    dialog.remove()
    if (endDialog === dialog) endDialog = undefined
    board.querySelector<HTMLButtonElement>('[data-action="end-tv-game"]')?.focus()
  },{once:true})
  dialog.addEventListener('submit',async event=>{
    const confirm = event.submitter as HTMLButtonElement
    if (confirm.value !== 'end') return
    event.preventDefault()
    confirm.disabled = true
    const status = dialog.querySelector<HTMLElement>('[data-end-status]')!
    status.textContent = ''
    try {
      const reply = await fetch('/api/host/end',{method:'POST',headers:{'Content-Type':'application/json'},
        body:JSON.stringify({code:room.code})})
      if (!reply.ok) throw new Error((await reply.json()).error)
      dialog.close()
      clearTimeout(pollTimer)
      await sync()
    } catch (error) {
      status.textContent = error instanceof Error ? error.message : 'Could not end the game.'
      confirm.disabled = false
      confirm.focus()
    }
  })
  document.body.append(dialog)
  dialog.showModal()
})

board.addEventListener('change',event=>{
  if (event.target instanceof HTMLInputElement && audio.change(event.target)) news.syncAudio()
})

document.addEventListener('keydown',event=>{
  if (event.repeat || endDialog?.open) return
  if (event.key !== 'Escape' && event.key !== 'BrowserBack') return
  if (news.handle('close-public-news')) event.preventDefault()
  else if (event.key === 'Escape' && controlsOpen && snapshot) {
    controlsOpen = false
    render(snapshot)
    board.querySelector<HTMLElement>('[data-action="tv-controls"]')?.focus({preventScroll:true})
    event.preventDefault()
  }
})

async function approveRejoin(room:DisplaySnapshot,request:PendingRejoin) {
  approving = request.id
  approvalStatus = ''
  render(room)
  try {
    const reply = await fetch('/api/host/approve',{method:'POST',headers:{'Content-Type':'application/json'},
      body:JSON.stringify({code:room.code,requestId:request.id})})
    if (!reply.ok) throw new Error((await reply.json()).error)
    if (snapshot?.code === room.code && hostControls) {
      pendingRejoins = pendingRejoins.filter(({id})=>id !== request.id)
      approvalStatus = `Approved rejoin for ${request.name}.`
    }
  } catch (error) {
    if (snapshot?.code === room.code && hostControls) {
      approvalStatus = error instanceof Error ? error.message : 'Could not approve the rejoin request.'
    }
  } finally {
    if (approving === request.id) approving = undefined
    if (snapshot?.code === room.code && hostControls) render(snapshot)
    clearTimeout(pollTimer)
    void sync()
  }
}

async function sync() {
  if (stopped || polling) return
  polling = true
  try {
    const path = castFrame ? `/api/display?castSequence=${castFrame.sequence}` : '/api/display'
    const reply = await fetch(path,{cache:'no-store'})
    if (stopped) return
    if (!reply.ok) {
      castViewer.clear()
      castFrame = null
      if (reply.status === 401 || reply.status === 403 || reply.status === 404 || reply.status === 410) {
        snapshot = undefined
        hostControls = false
        pendingRejoins = []
        approvalStatus = ''
        announcePublicTravel(board,undefined,undefined)
        showStatus('Open the TV display from the host controls.')
      } else if (!snapshot) {
        showStatus('Connecting to the host room…')
      }
      return
    }
    const {snapshot:next,hostControls:nextHostControls,pendingRejoins:requests,cast} = await reply.json() as
      {snapshot:DisplaySnapshot;hostControls:boolean;pendingRejoins?:PendingRejoin[];cast?:CastFrame|null}
    if (stopped) return
    if (!snapshot && nextHostControls && next.game?.phase === 'over') {
      stopped = true
      location.replace('/network')
      return
    }
    clockOffset = next.serverTime-Date.now()
    const controlsChanged = hostControls !== nextHostControls
    hostControls = nextHostControls
    pendingRejoins = hostControls ? requests ?? [] : []
    if (!hostControls || snapshot?.code !== next.code) approvalStatus = ''
    const changed = snapshot?.revision !== next.revision || snapshot?.code !== next.code
    if (controlsChanged || changed) render(next)
    if (next.mode === 'turn-cast' && (cast !== undefined || changed)) {
      if (cast !== undefined) castFrame = cast
      castViewer.update(castFrame,next.game,clockOffset)
    } else if (next.mode !== 'turn-cast' && castFrame) {
      castFrame = null
      castViewer.clear()
    }
    snapshot = next
  } catch {
    castViewer.clear()
    castFrame = null
    if (!stopped && !snapshot) showStatus('Connecting to the host room…')
  } finally {
    polling = false
    if (!stopped) pollTimer = window.setTimeout(sync,snapshot?.mode === 'turn-cast' && snapshot.game?.phase === 'active' ? 250 : 600)
  }
}

function move() {
  if (stopped) return
  if (snapshot?.game) {
    const now = Date.now()+clockOffset
    placePawns(board,'city',snapshot.game,now,!motion.matches)
    updatePublicTravel(board,snapshot.game,now)
  }
  animationFrame = window.requestAnimationFrame(move)
}

window.addEventListener('pagehide',()=>{
  stopped = true
  castViewer.clear()
  castFrame = null
  clearTimeout(pollTimer)
  if (animationFrame !== undefined) cancelAnimationFrame(animationFrame)
})
window.addEventListener('pageshow',()=>{
  if (!stopped) return
  stopped = false
  void sync()
  move()
})
document.addEventListener('visibilitychange',()=>{
  if (document.visibilityState !== 'visible' || stopped) return
  clearTimeout(pollTimer)
  void sync()
})
board.dataset.mode = 'lan'
board.dataset.tvDisplay = ''
board.innerHTML = mapMarkup('city')
void sync()
move()
