import {asset} from './ui-assets.ts'

import {venueTracks,type Music,type TurnNoticeSound} from '../../packages/game-core/cast-audio.ts'
import type {AudioObserver} from './turn-cast-audio.ts'
import type {Receipt} from '../../packages/game-core/index.ts'

export type {Music,TurnNoticeSound} from '../../packages/game-core/cast-audio.ts'
type Setting = 'music'|'sound'|'jones'
type AudioProfile = 'default'|'tv-controller'
const isSetting = (value:string | undefined): value is Setting => value === 'music' || value === 'sound' || value === 'jones'

export function venueMusic(venue:string, owner:string, home:string):Music | undefined {
  const track = venue === 'gated' && home !== 'gated' ? undefined : venueTracks[venue]
  if (track) return {track,owner:owner+':'+venue}
}

export function travelMusic(jones:boolean, owner:string):Music {
  return {track:jones ? 'jones-travel' : 'travel_b_dark',owner:owner+':travel'}
}

export function playLocationMusic(venue:string|null, remoteStore:boolean, hiring:'phone'|'computer'|null) {
  return !remoteStore && (!hiring || (hiring === 'computer' && venue === 'library'))
}

function settingKey(name:Setting,profile:AudioProfile) {
  return profile === 'tv-controller' && name !== 'jones' ? 'flf-tv-controller-'+name : 'flf-'+name
}

function setting(name:Setting,profile:AudioProfile = 'default') {
  const defaultEnabled = profile === 'default' || name === 'jones'
  try {
    const stored = localStorage.getItem(settingKey(name,profile))
    return stored === null ? defaultEnabled : stored !== 'off'
  } catch {
    return defaultEnabled
  }
}

export function gameAudio(root:HTMLElement,observer?:AudioObserver) {
  const settings = {music:setting('music'),sound:setting('sound'),jones:setting('jones')}
  let currentProfile:AudioProfile = 'default'
  let intent:Music | undefined
  let music:HTMLAudioElement | undefined
  let primedNotice:HTMLAudioElement | undefined
  const primedEffects:HTMLAudioElement[] = []
  const effects = new Map<HTMLAudioElement,symbol>()
  let playingKey = ''
  let inFlight = false
  let mediaRevision = 0
  let noticeOwner = ''
  let noticeSounds:TurnNoticeSound[] = []
  let notice: {sound:TurnNoticeSound;audio:HTMLAudioElement}|undefined
  const playedNotices = new Set<TurnNoticeSound>()
  let noticeNeedsGesture = false

  function syncControls() {
    for (const button of root.querySelectorAll<HTMLButtonElement>('[data-action=intro-music]')) {
      button.disabled = !settings.music
      button.textContent = music?.paused === false && intent?.track === 'introtheme' ? 'Stop intro music' : 'Play intro music'
    }
  }

  function retry() {
    if (!music || !settings.music || !intent || !music.paused || music.ended || inFlight) return
    inFlight = true
    const revision = mediaRevision
    void music.play().catch(() => undefined).finally(() => {
      if (revision !== mediaRevision) return
      inFlight = false
      syncControls()
    })
  }

  function onGesture(event:Event) {
    if (!event.isTrusted) return
    retry()
    noticeNeedsGesture = false
    playTurnNotice()
  }
  root.addEventListener('click',onGesture)
  root.addEventListener('keydown',onGesture)
  window.addEventListener('pagehide',() => stop())

  function stop() {
    observer?.reset()
    music?.pause()
    stopEffects()
    noticeSounds = []
    stopTurnNotice()
    mediaRevision++
    inFlight = false
    playingKey = ''
    intent = undefined
    syncControls()
  }

  function use(next?:Music) {
    observer?.music(next)
    intent = next
    const key = settings.music && next ? next.owner+':'+next.track : ''
    if (key !== playingKey) {
      music?.pause()
      playingKey = key
      mediaRevision++
      inFlight = false
      if (next && key) {
        const src = asset('audio/music/'+next.track+'.mp3')
        if (!music) {
          music = newMusic(src)
        } else {
          // Keep the unlocked media element when the cue changes on touch browsers.
          music.src = src
        }
        music.muted = false
        music.loop = next.loop ?? true
        music.volume = next.volume ?? 0.3
        retry()
      }
    }
    syncControls()
  }

  function fx(cue:string) {
    observer?.effect(cue)
    if (!settings.sound) return
    const src = asset('audio/sfx_'+cue+'.mp3')
    const primed = primedEffects.find(media=>!effects.has(media))
    const effect = primed ?? new Audio(src)
    if (primed) {
      effect.src = src
      effect.muted = false
    }
    effect.volume = 0.8
    const playback = Symbol()
    effects.set(effect,playback)
    const forget = () => {
      if (effects.get(effect) === playback) effects.delete(effect)
    }
    effect.onended = forget
    effect.onerror = forget
    void effect.play().catch(forget)
  }

  function stopEffects() {
    for (const effect of effects.keys()) effect.pause()
    effects.clear()
  }

  function actionCue(receipt:Receipt, cue?:string) {
    if (receipt.ok && cue) fx(cue)
  }

  function stopTurnNotice() {
    const current = notice
    notice = undefined
    current?.audio.pause()
  }

  function playTurnNotice() {
    const weekendIsPlaying = settings.music && intent?.track === 'weekend' && music && !music.paused
    if (!settings.sound || notice || noticeNeedsGesture || weekendIsPlaying) return
    const sound = noticeSounds.find(cue => !playedNotices.has(cue))
    if (!sound) return
    // A failed tip and a denied job may both need to play in the same week.
    const src = asset('audio/sfx_'+(sound === 'failedtip' ? 'nojob' : sound)+'.mp3')
    const media = primedNotice ?? new Audio(src)
    if (primedNotice) {
      media.src = src
      media.muted = false
    }
    media.volume = 0.8
    const current = {sound,audio:media}
    notice = current
    playedNotices.add(sound)
    const finish = () => {
      if (notice !== current) return
      notice = undefined
      playTurnNotice()
    }
    media.onended = finish
    media.onerror = finish
    void media.play().catch(error => {
      if (notice !== current) return
      if (error instanceof DOMException && error.name === 'NotAllowedError') {
        playedNotices.delete(sound)
        noticeNeedsGesture = true
      }
      finish()
    })
  }

  function turnNotices(owner:string,sounds:TurnNoticeSound[]) {
    observer?.notices(sounds)
    if (owner && owner !== noticeOwner) {
      stopTurnNotice()
      playedNotices.clear()
      noticeNeedsGesture = false
      noticeOwner = owner
    }
    noticeSounds = sounds
    if (notice && !sounds.includes(notice.sound)) stopTurnNotice()
    playTurnNotice()
  }

  function set(name:Setting,enabled:boolean) {
    settings[name] = enabled
    try {
      localStorage.setItem(settingKey(name,currentProfile),enabled ? 'on' : 'off')
    } catch {
      // Presentation settings remain usable when browser storage is unavailable.
    }
    if (name === 'sound' && !settings.sound) {
      stopEffects()
      stopTurnNotice()
    }
  }

  function change(input:HTMLInputElement) {
    const name = input.dataset.setting
    if (!isSetting(name)) return false
    set(name,input.checked)
    return true
  }

  function toggle(name:string|undefined) {
    if (name !== 'music' && name !== 'sound') return false
    set(name,!settings[name])
    return true
  }

  function musicControl() {
    return `<label><input type="checkbox" data-setting="music" ${settings.music ? 'checked' : ''}> Play music</label>`
  }

  function soundControl() {
    return `<label><input type="checkbox" data-setting="sound" ${settings.sound ? 'checked' : ''}> Enable sound effects</label>`
  }

  function toggleControls() {
    const buttons = (['music','sound'] as const).map(setting => {
      const label = setting === 'music' ? 'Music' : 'Sound effects'
      return `<button type="button" class="audio-toggle" data-audio="${setting}" aria-label="${label}"
        aria-pressed="${settings[setting]}" title="${label}"><span aria-hidden="true">${setting === 'music' ? '♫' : '🔊'}</span></button>`
    }).join('')
    return `<div class="hud-audio" role="group" aria-label="Audio">${buttons}</div>`
  }

  function controls() {
    return `${musicControl()}
      <label><input type="checkbox" data-setting="jones" ${settings.jones ? 'checked' : ''}> Use Jones travel music</label>
      ${soundControl()}`
  }

  function profile(next:AudioProfile) {
    if (next === currentProfile) return
    stop()
    currentProfile = next
    settings.music = setting('music',next)
    settings.sound = setting('sound',next)
  }

  function newMusic(src:string) {
    const media = new Audio(src)
    media.addEventListener('playing',syncControls)
    media.addEventListener('pause',syncControls)
    media.addEventListener('ended',playTurnNotice)
    return media
  }

  function prime(media:HTMLAudioElement) {
    const initial = media.src
    media.muted = true
    void media.play().catch(()=>undefined).finally(()=>{
      if (media.src !== initial || !media.muted) return
      media.pause()
      media.muted = false
    })
    return media
  }

  function unlock() {
    if (settings.music && !intent) {
      music ??= newMusic(asset('audio/music/travel_b_dark.mp3'))
      prime(music)
    }
    if (settings.sound && !primedNotice) {
      const src = asset('audio/sfx_buy.mp3')
      primedNotice = prime(new Audio(src))
      primedEffects.push(prime(new Audio(src)),prime(new Audio(src)))
    }
    retry()
    noticeNeedsGesture = false
    playTurnNotice()
  }

  return {settings,profile,unlock,use,fx,actionCue,turnNotices,stop,change,toggle,controls,musicControl,soundControl,toggleControls}
}
