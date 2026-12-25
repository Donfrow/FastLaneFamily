import {announcePublicTravel,escape,mapMarkup,placePawns,publicClosureMarkup,publicSeatStatusMarkup,publicTravelMarkup,publicVenueLabel,publicWeekLabel,seatColor,timeExpiredOnBoard,updatePublicTravel,type BoardView} from './map-view.ts'
import {gameAudio} from './game-audio.ts'
import {preloadTravelHeads,tvTravelCams,type TravelLook} from './travel-cam.ts'
import {publicNews} from './public-news.ts'
import {newspaperView,playTurnBulletin,type TurnBulletin} from './newspaper-view.ts'
import {action} from './ui-controls.ts'
import {rejoinControls,type PendingRejoin} from './rejoin-view.ts'
import {screenAwake} from './screen-awake.ts'
import {heldProjection,turnCastViewer,type CastFrame} from './turn-cast.ts'
import {mapAnimationClock} from './map-animation-clock.ts'
import {turnCastAudioOutput,turnCastAudioScreen} from './turn-cast-audio.ts'
import {tvPanelContent,tvPanelScroll} from './tv-panel-scroll.ts'
import './network.css'
import {isV21,setRelease,type GameVersion} from './release.ts'
import {tvMap,tvOptions,tvScales,tvViewControls,updateTvOption} from './tv-view-options.ts'

type DisplaySnapshot = {grid?:boolean;gameVersion?:GameVersion;code:string;revision:number;capacity:number;serverTime:number;game:BoardView|null;endedByHost?:boolean;mode?:string;bulletin?:TurnBulletin|null;
  travelLooks?:Record<number,TravelLook>;seats:{id:number;name:string;presence:string}[]}
type UnchangedDisplay = Pick<DisplaySnapshot,'code'|'revision'|'serverTime'> & {unchanged:true}
const board = document.querySelector<HTMLElement>('#board')!
const animationClock = mapAnimationClock()
const castViewer = turnCastViewer(board,animationClock.now)
const panelScroll = tvPanelScroll(board)
const audio = gameAudio(board)
const castOutput = turnCastAudioOutput(audio)
const displayAudio = turnCastAudioScreen('display',syncAudio)
const awake = screenAwake(board)
const news = publicNews(board,audio,()=>{ if (snapshot) render(snapshot) })
const motion = matchMedia('(prefers-reduced-motion: reduce)')
let snapshot:DisplaySnapshot|undefined
let hostControls = false
let hostInfoMinimized = false
let controlsOpen = false
let renderedBulletin:string|undefined
let blocked:{id:number;name:string}[] = []
let pendingRejoins:PendingRejoin[] = []
let managing = false
let approvalStatus = ''
let clockOffset = 0
let stopped = false
let polling = false
let refreshDisplay = true
let pollTimer:number|undefined
let animationFrame:number|undefined
let statusMessage:string|undefined
let endDialog:HTMLDialogElement|undefined
let castFrame:CastFrame|null = null
let settings = tvOptions()
let displayMap = 'city'
const arrivals = new Map<number,number>()
const exitLink = '<a class="tv-launch" data-exit-tv href="/network?from=tv">Exit TV display</a>'

function returnToStart() {
  if (stopped) return
  stopped = true
  clearTimeout(pollTimer)
  location.replace('/network')
}

function syncAudio() {
  if (snapshot?.mode === 'turn-cast' && snapshot.bulletin) {
    castOutput.sync(undefined,'')
    playTurnBulletin(audio,snapshot.bulletin)
    return
  }
  const frame = castFrame
  const enabled = displayAudio.enabled() && !news.alertKey()
  if (!castOutput.sync(frame?.audio,frame ? `${snapshot?.code}:${frame.seat}:${frame.week}` : '',clockOffset,enabled)) news.syncAudio()
}

function showStatus(message:string) {
  if (statusMessage === message) return
  statusMessage = message
  castViewer.clear()
  castFrame = null
  displayAudio.room(undefined)
  controlsOpen = false
  endDialog?.close()
  awake.update(false)
  news.update(undefined,undefined)
  renderedBulletin = undefined
  syncAudio()
  board.innerHTML = mapMarkup('city') + `<section class="room-banner"><p role="status">${escape(message)}</p>${exitLink}</section>`
}

function render(room:DisplaySnapshot) {
  statusMessage = undefined
  const {code,game:town,seats} = room
  if (town?.seats) preloadTravelHeads(town.seats.map(seat=>seat.portrait))
  awake.update(town?.phase !== 'over')
  news.update(room.mode === 'turn-cast' ? undefined : code,town)
  const bulletin = room.mode === 'turn-cast' ? room.bulletin?.key : news.alertKey()
  const newBulletin = bulletin !== renderedBulletin
  renderedBulletin = bulletin
  const winners = seats.filter(seat=>town?.winners.includes(seat.id)).map(seat=>escape(seat.name)).join(' and ')
  const phase = room.endedByHost ? 'Game ended by host' :
    town?.phase === 'continuation' ? `${winners} won. Waiting for the remaining players to choose.` :
    town?.phase === 'over' ? (winners ? winners+' won' : 'Room closed') : publicWeekLabel(town)
  const canEnd = hostControls && town && town.phase !== 'over'
  const turnCast = room.mode === 'turn-cast'
  const enhanced = isV21()
  displayMap = enhanced && turnCast ? tvMap(settings,town) : 'city'
  if (enhanced) board.style.setProperty('--tv-scale',String(tvScales[settings.scale]))
  else board.style.removeProperty('--tv-scale')
  board.toggleAttribute('data-tv-follow',enhanced && turnCast && (settings.follow || settings.district))
  board.toggleAttribute('data-tv-reduced',enhanced && settings.reduced)
  board.toggleAttribute('data-tv-turns',turnCast)
  const active = room.mode === 'turn-cast' && town?.phase === 'active' ? seats.find(seat=>seat.id === town.active) : undefined
  const activeSeat = active && town?.seats.find(seat=>seat.id === active.id)
  const activeLocation = publicVenueLabel(activeSeat,town?.phase)
  const focused = document.activeElement
  const optionFocus = focused instanceof HTMLElement ? focused.dataset.tvOption : undefined
  const focusedAction = focused instanceof HTMLButtonElement && board.contains(focused) ? focused.dataset.action : undefined
  const exitFocused = focused?.matches('[data-exit-tv]')
  const focusedSetting = focused instanceof HTMLInputElement && focused.closest('#host-info-controls') ? focused.dataset.setting : undefined
  const awakeFocused = focused?.matches('[data-screen-awake]')
  const rosterFocused = focused?.matches('.room-roster > ul')
  const panelFocused = focused?.matches('.tv-panel-content')
  if (!canEnd || snapshot?.code !== code) endDialog?.close()
  const players = seats.map(seat=>{
    const current = town?.seats.find(player=>player.id === seat.id)
    const venue = publicVenueLabel(current,town?.phase)
    return `<li data-seat="${seat.id}" style="--pawn:${seatColor(seat.id)}"><div class="tv-seat"><div class="tv-seat-name"><span class="public-seat-number">Seat ${seat.id}</span><strong>${escape(seat.name)}</strong></div>${publicSeatStatusMarkup(current,seat.presence)}
      ${venue ? `<span data-public-location>${escape(venue)}</span>` : ''}
      ${publicTravelMarkup(current)}</div></li>`
  }).join('')
  const requests = hostControls ? rejoinControls(pendingRejoins,managing) : ''
  const status = hostControls && approvalStatus ? `<p class="tv-rejoin-status" role="status">${escape(approvalStatus)}</p>` : ''
  const kickControls = canEnd ? `<section aria-label="Manage players"><h2>Players</h2><ul>${seats
    .filter(seat=>seat.presence !== 'removed')
    .map(seat=>`<li>${escape(seat.name)} ${action('tv-kick:'+seat.id,'Kick',`aria-label="Kick player ${escape(seat.name)}"${managing ? ' disabled' : ''}`)}</li>`).join('')}</ul>${blocked.map(seat=>action('unblock:'+seat.id,'Allow '+escape(seat.name)+' to rejoin')).join('')}</section>` : ''
  const hidden = hostInfoMinimized ? ' hidden' : ''
  const oldRoster = board.querySelector('.room-roster > ul')
  const rosterLeft = oldRoster?.scrollLeft ?? 0
  const rosterTop = oldRoster?.scrollTop ?? 0
  const controlsScroll = panelScroll.top()
  const controlsLabel = pendingRejoins.length ? `TV controls (${pendingRejoins.length} rejoin)` : 'TV controls'
  for (const node of board.querySelectorAll(':scope > :not([data-turn-cast])')) node.remove()
  board.insertAdjacentHTML('afterbegin',mapMarkup(displayMap,town ?? undefined,false,undefined,true) +
    `<div class="host-info"><section class="room-banner" aria-label="TV room status"><h1>Room ${escape(code)}</h1>
      <p class="tv-week">${phase} <span>· ${seats.length}/${room.capacity} players</span></p>
      ${active ? `<p class="tv-active-turn"><span>${active.presence === 'dropped' ? 'Waiting for rejoin' : 'Now playing'}</span><strong>${escape(active.name)}</strong></p>` : ''}
      ${activeLocation ? `<p class="tv-active-location">Location · ${escape(activeLocation)}</p>` :
        activeSeat?.trip ? `<p class="tv-active-location">${activeSeat.trip.hold ? 'Travel paused' : 'Traveling'}</p>` : ''}</section>
      <div id="host-info-details"${hidden}>${players ? `<section class="room-roster" aria-label="Players"><ul tabindex="0">${players}</ul></section>` : ''}${news.summary()}</div>
      <div class="tv-footer-actions">
        ${action('toggle-host-info',hostInfoMinimized ? 'Show players' : 'Hide players',`aria-expanded="${!hostInfoMinimized}" aria-controls="host-info-details"`)}
        ${action('tv-controls',turnCast ? '<span aria-hidden="true">⚙</span>' : controlsLabel,`aria-expanded="${controlsOpen}" aria-controls="host-info-controls"${turnCast ? ` class="tv-controls-icon" aria-label="TV controls" title="${controlsLabel}"` : ''}`)}
        ${hostControls && town?.phase === 'over' ? '<a class="tv-launch" href="/network">New game</a>' : ''}
      </div>
      <section class="tv-room-panel" id="host-info-controls" aria-label="${turnCast ? 'TV controls' : 'TV settings'}"${controlsOpen ? '' : ' hidden'}>
        ${tvPanelContent(`${requests}${enhanced ? tvViewControls(settings,turnCast) : ''}${kickControls}${status}${publicClosureMarkup(town)}<div class="tv-room-controls">
        ${turnCast ? action('enable-tv-audio','Enable TV audio') : ''}
        ${turnCast && hostControls && !town ? action('start-tv-game','Start game',seats.length < 2 || managing ? 'disabled' : '') : ''}
        ${audio.musicControl()}${audio.soundControl()}${awake.markup()}${exitLink}${canEnd ? action('end-tv-game','End game') : ''}
        </div>`)}</section></div>` + (turnCast ? newspaperView(room.bulletin,'projection') : news.alert()))
  if (!controlsOpen && !bulletin && !endDialog?.open && !room.endedByHost) {
    board.insertAdjacentHTML('beforeend',tvTravelCams(town,room.travelLooks,motion.matches || settings.reduced))
  }
  const roster = board.querySelector<HTMLElement>('.room-roster > ul')
  roster?.scrollTo(rosterLeft,rosterTop)
  if (enhanced) {
    for (const seat of town?.seats ?? []) {
      const row = roster?.querySelector<HTMLElement>(`[data-seat="${seat.id}"]`)
      const pawn = board.querySelector<HTMLElement>(`[data-pawn="${seat.id}"]`)
      const current = active?.id === seat.id
      row?.toggleAttribute('data-current-turn',current)
      row?.toggleAttribute('data-minimized',settings.minimize && (active ? !current : seat.phase !== 'playing'))
      if (settings.emphasis) {
        for (const element of [row,pawn]) {
          element?.toggleAttribute('data-moving',Boolean(seat.trip && !seat.trip.hold))
          element?.toggleAttribute('data-arrived',arrivals.has(seat.id))
        }
      }
      if (current && settings.follow && row && roster) {
        const bounds = row.getBoundingClientRect(), panel = roster.getBoundingClientRect()
        if (bounds.top < panel.top || bounds.bottom > panel.bottom) roster.scrollTop += bounds.top-panel.top
        if (bounds.left < panel.left || bounds.right > panel.right) roster.scrollLeft += bounds.left-panel.left
      }
    }
  }
  castViewer.observeStage()
  panelScroll.sync(controlsScroll)
  syncAudio()
  announcePublicTravel(board,room.endedByHost ? undefined : code,town)
  if (bulletin && newBulletin && !endDialog?.open && !controlsOpen) {
    board.querySelector<HTMLElement>('[data-action="close-public-news"]')?.focus({preventScroll:true})
  } else if (optionFocus) board.querySelector<HTMLElement>(`[data-tv-option="${CSS.escape(optionFocus)}"]`)?.focus({preventScroll:true})
  else if (focusedAction || exitFocused) {
    const target = focusedAction && board.querySelector<HTMLElement>(`[data-action="${CSS.escape(focusedAction)}"]:not(:disabled)`)
    const nextFocus = target || board.querySelector<HTMLElement>(controlsOpen ? '[data-exit-tv]' : '[data-action="tv-controls"]')
    nextFocus?.focus({preventScroll:true})
  } else if (awakeFocused) board.querySelector<HTMLElement>('[data-screen-awake]')?.focus({preventScroll:true})
  else if (focusedSetting) board.querySelector<HTMLElement>(`[data-setting="${CSS.escape(focusedSetting)}"]`)?.focus({preventScroll:true})
  else if (rosterFocused) roster?.focus({preventScroll:true})
  else if (panelFocused) board.querySelector<HTMLElement>('.tv-panel-content')?.focus({preventScroll:true})
}

board.addEventListener('click',event=>{
  const button = event.target instanceof Element ? event.target.closest<HTMLButtonElement>('button[data-action]') : null
  if (!button || button.disabled) return
  if (panelScroll.handle(button.dataset.action)) return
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
  if (button.dataset.action === 'enable-tv-audio') {
    audio.unlock()
    return
  }
  if (!hostControls) return
  if (button.dataset.action === 'start-tv-game' && !room.game && !managing) {
    void manageRoom(room,'start',{},'Game started.')
    return
  }
  if (button.dataset.action?.startsWith('approve:')) {
    const request = pendingRejoins.find(({id})=>button.dataset.action === 'approve:'+id)
    if (request && !managing) void manageRoom(room,'approve',{requestId:request.id},`Approved rejoin for ${request.name}.`)
    return
  }
  if (!room.game || room.game.phase === 'over' || endDialog?.open) return
  const restore = blocked.find(seat=>button.dataset.action === 'unblock:'+seat.id)
  if (restore && !managing) {
    void manageRoom(room,'unblock',{seat:restore.id},restore.name+' can request to rejoin.')
    return
  }
  const seat = room.seats.find(seat=>button.dataset.action === 'tv-kick:'+seat.id && seat.presence !== 'removed')
  if (!seat && button.dataset.action !== 'end-tv-game') return
  const week = room.game.week
  const dialog = document.createElement('dialog')
  endDialog = dialog
  dialog.className = 'tv-end-dialog'
  dialog.setAttribute('aria-labelledby','tv-end-title')
  dialog.innerHTML = `<form method="dialog"><h2 id="tv-end-title">${seat ? 'Kick player' : 'End game'}</h2>
    <p>${seat ? `Remove ${escape(seat.name)} (Seat ${seat.id}) from Week ${week}? This permanently resets their job, money, belongings and progress. If allowed back, they start fresh on a future turn.` : `End the game in room ${escape(room.code)} for everyone? No winner will be declared.`}</p>
    ${seat ? '<fieldset><legend>Prevent player from rejoining?</legend><label><input type="radio" name="block" value="yes"> Yes</label><label><input type="radio" name="block" value="no" checked> No</label></fieldset>' : ''}
    <p role="status" data-end-status></p>
    <footer><button value="cancel" autofocus>Cancel</button><button type="submit" class="primary" value="confirm">${seat ? 'Confirm kick' : 'End game for everyone'}</button></footer>
  </form>`
  dialog.addEventListener('close',()=>{
    dialog.remove()
    if (endDialog === dialog) endDialog = undefined
    const target = board.querySelector<HTMLButtonElement>(`[data-action="${button.dataset.action}"]:not(:disabled)`) ??
      board.querySelector<HTMLButtonElement>('[data-action="tv-controls"]')
    target?.focus({preventScroll:true})
  },{once:true})
  dialog.addEventListener('submit',async event=>{
    const confirm = event.submitter as HTMLButtonElement
    if (confirm.value !== 'confirm') return
    event.preventDefault()
    confirm.disabled = true
    const status = dialog.querySelector<HTMLElement>('[data-end-status]')!
    status.textContent = ''
    try {
      const reply = await fetch(seat ? '/api/host/kick' : '/api/host/end',{method:'POST',headers:{'Content-Type':'application/json'},
        body:JSON.stringify({code:room.code,...(seat ? {seat:seat.id,week,preventRejoin:Boolean(dialog.querySelector('[name="block"][value="yes"]:checked'))} : {})})})
      if (!reply.ok) throw new Error((await reply.json()).error)
      dialog.close()
      if (!seat) {
        returnToStart()
        return
      }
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
  if (isV21() && snapshot && (event.target instanceof HTMLInputElement || event.target instanceof HTMLSelectElement) &&
      updateTvOption(settings,event.target)) {
    render(snapshot)
    castViewer.update(castFrame,snapshot.game,true)
    return
  }
  if (event.target instanceof HTMLInputElement && audio.change(event.target)) syncAudio()
})

document.addEventListener('keydown',event=>{
  if (event.repeat || endDialog?.open) return
  if (event.key !== 'Escape' && event.key !== 'BrowserBack') return
  if (event.key === 'Escape' && controlsOpen && snapshot) {
    controlsOpen = false
    render(snapshot)
    board.querySelector<HTMLElement>('[data-action="tv-controls"]')?.focus({preventScroll:true})
    event.preventDefault()
  } else if (news.handle('close-public-news')) event.preventDefault()
})

async function manageRoom(room:DisplaySnapshot,command:'approve'|'start'|'unblock',details:object,success:string) {
  managing = true
  approvalStatus = ''
  render(room)
  try {
    const reply = await fetch('/api/host/'+command,{method:'POST',headers:{'Content-Type':'application/json'},
      body:JSON.stringify({code:room.code,...details})})
    if (!reply.ok) throw new Error((await reply.json()).error)
    if (snapshot?.code === room.code && hostControls) {
      if ('requestId' in details) pendingRejoins = pendingRejoins.filter(({id})=>id !== details.requestId)
      approvalStatus = success
    }
  } catch (error) {
    if (snapshot?.code === room.code && hostControls) {
      approvalStatus = error instanceof Error ? error.message : 'Could not update the room.'
    }
  } finally {
    managing = false
    if (snapshot?.code === room.code && hostControls) render(snapshot)
    clearTimeout(pollTimer)
    void sync()
  }
}

async function sync() {
  if (stopped || polling) return
  polling = true
  try {
    const cached = refreshDisplay ? undefined : snapshot
    refreshDisplay = false
    const path = cached && castFrame ? `/api/display?castSequence=${castFrame.sequence}` : '/api/display'
    const headers = cached ? {'X-Display-Revision':`${cached.code}:${cached.revision}`} : undefined
    const reply = await fetch(path,{cache:'no-store',headers})
    if (stopped || refreshDisplay) return
    if (!reply.ok) {
      refreshDisplay = true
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
      } else syncAudio()
      return
    }
    const {snapshot:update,hostControls:nextHostControls,pendingRejoins:requests,blocked:nextBlocked,cast} = await reply.json() as
      {snapshot:DisplaySnapshot|UnchangedDisplay;hostControls:boolean;pendingRejoins?:PendingRejoin[];blocked?:typeof blocked;cast?:CastFrame|null}
    if (stopped || refreshDisplay) return
    let next:DisplaySnapshot
    if ('unchanged' in update) {
      if (!cached || cached.code !== update.code || cached.revision !== update.revision) {
        refreshDisplay = true
        return
      }
      next = {...cached,serverTime:update.serverTime}
    } else next = update
    setRelease(next.gameVersion ?? '2', next.game?.town.grid ?? next.grid)
    if (nextHostControls && next.game?.phase === 'over' && (next.endedByHost || !snapshot)) {
      returnToStart()
      return
    }
    clockOffset = next.serverTime-Date.now()
    animationClock.sync(next.serverTime)
    const nextRequests = nextHostControls ? requests ?? [] : []
    const controlsChanged = hostControls !== nextHostControls || pendingRejoins.length !== nextRequests.length ||
      pendingRejoins.some((request,index)=>request.id !== nextRequests[index]?.id)
    hostControls = nextHostControls
    blocked = nextBlocked ?? []
    pendingRejoins = nextRequests
    if (!hostControls || snapshot?.code !== next.code) approvalStatus = ''
    const changed = snapshot?.revision !== next.revision || snapshot?.code !== next.code
    if (snapshot?.code !== next.code) {
      settings = tvOptions()
      arrivals.clear()
      if (isV21()) hostInfoMinimized = false
      controlsOpen = false
      endDialog?.close()
      castViewer.clear()
      castFrame = null
    }
    if (isV21() && changed && snapshot?.code === next.code) {
      if (snapshot.game?.week !== next.game?.week) arrivals.clear()
      else for (const seat of next.game?.seats ?? []) {
        const prior = snapshot.game?.seats.find(player=>player.id === seat.id)
        if (seat.trip) arrivals.delete(seat.id)
        else if (prior?.trip && prior.location !== seat.location) arrivals.set(seat.id,performance.now()+3000)
      }
    }
    const exhausted = snapshot?.code === next.code && next.mode === 'turn-cast' && timeExpiredOnBoard(snapshot.game,next.game)
    snapshot = next
    if (next.mode === 'turn-cast' && (cast !== undefined || changed)) {
      if (cast !== undefined) castFrame = cast ?? heldProjection(castFrame,next.game,next)
      if (!next.game || next.game.phase !== 'active' || next.game.active !== castFrame?.seat || next.game.week !== castFrame.week) castFrame = null
    } else if (next.mode !== 'turn-cast' && castFrame) {
      castFrame = null
    }
    displayAudio.room(next.mode === 'turn-cast' && next.game?.phase !== 'over' ? next.code : undefined)
    if (controlsChanged || changed) render(next)
    if (cast !== undefined || changed) castViewer.update(castFrame,next.game,true)
    syncAudio()
    if (exhausted && displayAudio.enabled()) audio.fx('endturn')
  } catch {
    refreshDisplay = true
    castViewer.clear()
    castFrame = null
    syncAudio()
    if (!stopped && !snapshot) showStatus('Connecting to the host room…')
  } finally {
    polling = false
    const liveTurn = snapshot?.game?.phase === 'active' || (snapshot?.mode === 'turn-cast' && snapshot.game?.phase === 'briefing')
    if (!stopped) pollTimer = window.setTimeout(sync,liveTurn ? 200 : 600)
  }
}

function move() {
  if (stopped) return
  if (snapshot?.game) {
    for (const [id,until] of arrivals) if (performance.now() >= until) {
      arrivals.delete(id)
      board.querySelectorAll(`[data-seat="${id}"],[data-pawn="${id}"]`).forEach(node=>node.removeAttribute('data-arrived'))
    }
    placePawns(board,displayMap,snapshot.game,animationClock.now(),!motion.matches && !settings.reduced)
    updatePublicTravel(board,snapshot.game,Date.now()+clockOffset)
  }
  animationFrame = window.requestAnimationFrame(move)
}

window.addEventListener('pagehide',()=>{
  stopped = true
  refreshDisplay = true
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
  refreshDisplay = true
  clearTimeout(pollTimer)
  void sync()
})
board.dataset.mode = 'network'
board.dataset.tvDisplay = ''
// render() replaces element children while preserving the live turn iframe.
board.innerHTML = '<span role="status">Loading room...</span>'
void sync()
move()
