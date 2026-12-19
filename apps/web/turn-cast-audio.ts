import {castEffectCues,castEffectLifetime,castEffectLimit,type CastAudioFrame,type CastEffect,type Music,type TurnNoticeSound} from '../../packages/game-core/cast-audio.ts'
import type {gameAudio} from './game-audio.ts'

export type {CastAudioFrame} from '../../packages/game-core/cast-audio.ts'

export type AudioObserver = {
  reset:()=>void
  music:(next?:Music)=>void
  notices:(sounds:TurnNoticeSound[])=>void
  effect:(cue:string)=>void
}

export function turnCastAudioPublisher(schedule:()=>void,enabled:()=>boolean) {
  let music:Music|undefined
  let notices:TurnNoticeSound[] = []
  let effects:CastEffect[] = []
  let sequence = 0
  const stream = Array.from(crypto.getRandomValues(new Uint32Array(2)),value=>value.toString(16).padStart(8,'0')).join('')

  function trim(now:number) {
    effects = effects.filter(effect=>now-effect.time <= castEffectLifetime).slice(-castEffectLimit)
  }

  const observer:AudioObserver = {
    reset() {
      music = undefined
      notices = []
      effects = []
    },
    music(next) {
      if (!enabled()) return
      music = next
      schedule()
    },
    notices(sounds) {
      if (!enabled()) return
      notices = sounds
      schedule()
    },
    effect(cue) {
      if (!enabled() || cue === 'endturn' || !castEffectCues.has(cue)) return
      const time = performance.now()
      effects.push({id:++sequence,cue,time})
      trim(time)
      schedule()
    },
  }

  return {observer,capture():CastAudioFrame {
    const now = performance.now()
    trim(now)
    // The server converts elapsed time to its clock for receivers on other devices.
    return {stream,music,notices,effects:effects.map(effect=>({...effect,time:now-effect.time}))}
  }}
}

export function turnCastAudioOutput(audio:ReturnType<typeof gameAudio>) {
  let source = ''
  let lastEffect = 0
  let playingCast = false
  return {sync(frame:CastAudioFrame|undefined,owner:string,clockOffset = 0,enabled = true) {
    const playing = Boolean(frame && owner && enabled)
    if (!playing && playingCast) audio.stop()
    playingCast = playing
    if (!frame || !owner) return false
    const stream = owner+':'+frame.stream
    if (stream !== source) {
      source = stream
      lastEffect = 0
    }
    if (enabled) {
      audio.use(frame.music && {...frame.music,owner:owner+':'+frame.music.owner})
      audio.turnNotices(owner,frame.notices)
    }
    const now = Date.now()+clockOffset
    for (const {id,cue,time} of frame.effects) {
      if (id <= lastEffect) continue
      lastEffect = id
      if (enabled && now-time <= castEffectLifetime) audio.fx(cue)
    }
    return playing
  }}
}

const displayOutputPrefix = 'flf-turn-audio-display:'
const displayHeartbeat = 2500
const displayLease = 10_000

export function turnCastAudioScreen(kind:'host'|'display',changed:()=>void) {
  let code:string|undefined
  let timer:number|undefined
  let claimed:string|undefined

  function heartbeat() {
    if (!code) return
    claimed = JSON.stringify([performance.timeOrigin,Date.now()+displayLease])
    try {
      localStorage.setItem(displayOutputPrefix+code,claimed)
    } catch {
      // The display can still play on browsers without storage.
    }
  }

  function release() {
    clearInterval(timer)
    if (!code || !claimed) return
    try {
      const key = displayOutputPrefix+code
      if (localStorage.getItem(key) === claimed) localStorage.removeItem(key)
    } catch {
      // The lease expires when the display closes.
    }
    claimed = undefined
  }

  function resume() {
    if (kind !== 'display' || !code) return
    heartbeat()
    clearInterval(timer)
    timer = window.setInterval(heartbeat,displayHeartbeat)
  }

  function leaseRemaining() {
    if (!code) return 0
    try {
      const value = localStorage.getItem(displayOutputPrefix+code)
      const lease = value ? JSON.parse(value) : undefined
      return Array.isArray(lease) && typeof lease[1] === 'number' ? Math.max(0,lease[1]-Date.now()) : 0
    } catch {
      return 0
    }
  }

  function watchLease() {
    clearTimeout(timer)
    const remaining = leaseRemaining()
    if (remaining > 0) timer = window.setTimeout(()=>{
      watchLease()
      changed()
    },remaining)
  }

  if (kind === 'display') {
    window.addEventListener('pagehide',release)
    window.addEventListener('pageshow',resume)
  } else {
    window.addEventListener('storage',event=>{
      if (!code || (event.key !== null && event.key !== displayOutputPrefix+code)) return
      watchLease()
      changed()
    })
  }

  return {
    room(next:string|undefined) {
      if (next === code) return
      release()
      code = next
      if (kind === 'display') resume()
      else watchLease()
    },
    enabled() {
      return kind === 'display' || leaseRemaining() === 0
    },
  }
}
