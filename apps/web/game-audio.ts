import {asset} from './ui-assets.ts'

import type {Receipt} from '../../packages/game-core/index.ts'

const tracks:Record<string,string> = {
  bank:'bank', bare:'stripclub_velvetrope', best:'bestbuyish', 'box-factory':'boxfactory',
  bud:'budtenders', casino:'casino_slotalley', cinema:'cinemeh', corner:'cornerstop',
  'cracker-factory':'crackerfactory', dave:'discountdaves', dollar:'dollarish',
  employment:'employmentoffice_calm', gated:'gatedcommunity', 'hernias-lumber':'herniaslumber',
  hospital:'hospital', leaky:'leakyvalve', library:'bookdepot', liquor:'hopandscotch', news:'cbcnews',
  pawn:'pawnshop', pizza:'HighGroundCoffee', poutine:'poutinepalace', 'river-park':'riversidepark',
  slum:'slumlord', 'south-market':'knechtalsmarket', tavern:'bjstavern', techno:'technobros',
  threads:'threads_v2_withbeat', tom:'tomhurtins', uni:'bovineuniversity', wally:'wallymart_v1',
  warehouse:'fulfilment4', 'west-park':'westendpark',
}

export type Music = {track:string; owner:string; loop?:boolean; volume?:number}
export type TurnNoticeSound = 'rentdue'|'hourslost'|'lottery'|'nojob'|'news'
type Setting = 'music'|'sound'|'jones'
const isSetting = (value:string | undefined): value is Setting => value === 'music' || value === 'sound' || value === 'jones'

export function venueMusic(venue:string, owner:string, home:string):Music | undefined {
  const track = venue === 'gated' && home !== 'gated' ? undefined : tracks[venue]
  if (track) return {track,owner:owner+':'+venue}
}

export function travelMusic(jones:boolean, owner:string):Music {
  return {track:jones ? 'jones-travel' : 'travel_b_dark',owner:owner+':travel'}
}

export function playLocationMusic(venue:string|null, remoteStore:boolean, hiring:'phone'|'computer'|null) {
  return !remoteStore && (!hiring || (hiring === 'computer' && venue === 'library'))
}

function setting(name:Setting) {
  try {
    return localStorage.getItem('flf-'+name) !== 'off'
  } catch {
    return true
  }
}

export function gameAudio(root:HTMLElement) {
  const settings = {music:setting('music'),sound:setting('sound'),jones:setting('jones')}
  let intent:Music | undefined
  let music:HTMLAudioElement | undefined
  const effects = new Set<HTMLAudioElement>()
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
          music = new Audio(src)
          music.addEventListener('playing',syncControls)
          music.addEventListener('pause',syncControls)
          music.addEventListener('ended',playTurnNotice)
        } else {
          // Keep the unlocked media element when the cue changes on touch browsers.
          music.src = src
        }
        music.loop = next.loop ?? true
        music.volume = next.volume ?? 0.3
        retry()
      }
    }
    syncControls()
  }

  function fx(cue:string) {
    if (!settings.sound) return
    const effect = new Audio(asset('audio/sfx_'+cue+'.mp3'))
    effect.volume = 0.8
    effects.add(effect)
    const forget = () => effects.delete(effect)
    effect.addEventListener('ended',forget,{once:true})
    effect.addEventListener('error',forget,{once:true})
    void effect.play().catch(forget)
  }

  function stopEffects() {
    for (const effect of effects) effect.pause()
    effects.clear()
  }

  function actionCue(receipt:Receipt, previousMinutes:number|undefined, cue?:string) {
    if (!receipt.ok) return
    if (cue) fx(cue)
    if (previousMinutes && receipt.exhausted) fx('endturn')
  }

  function stopTurnNotice() {
    const current = notice
    notice = undefined
    current?.audio.pause()
  }

  function playTurnNotice() {
    const weekendIsPlaying = settings.music && intent?.track === 'weekend' && music && !music.ended
    if (!settings.sound || notice || noticeNeedsGesture || weekendIsPlaying) return
    const sound = noticeSounds.find(cue => !playedNotices.has(cue))
    if (!sound) return
    const media = new Audio(asset('audio/sfx_'+sound+'.mp3'))
    media.volume = 0.8
    const current = {sound,audio:media}
    notice = current
    playedNotices.add(sound)
    const finish = () => {
      if (notice !== current) return
      notice = undefined
      playTurnNotice()
    }
    media.addEventListener('ended',finish,{once:true})
    media.addEventListener('error',finish,{once:true})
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
      localStorage.setItem('flf-'+name,enabled ? 'on' : 'off')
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

  return {settings,use,fx,actionCue,turnNotices,stop,change,toggle,controls,musicControl,soundControl,toggleControls}
}
