import type {gameAudio} from './game-audio.ts'
import type {BoardView} from './map-view.ts'
import {newspaperView} from './newspaper-view.ts'
import {action} from './ui-controls.ts'
import {escape} from './ui-assets.ts'

const alertDuration = 12_000
type Issue = {room:string;key:string;week:number;headline:string;info:string}

export function publicNews(board:HTMLElement, audio:ReturnType<typeof gameAudio>, render:()=>void, persistent = false) {
  const outputId = crypto.getRandomValues(new Uint32Array(2)).join('-')
  let roomCode:string|undefined
  let issue:Issue|undefined
  let queued:Issue[] = []
  let open = false
  let automatic = false
  let audible = false
  let replay = 0
  let timer:number|undefined

  function syncAudio() {
    if (issue && open && automatic && !audible && (audio.settings.music || audio.settings.sound)) {
      try {
        const key = `flf-news-audio:${issue.room}`
        const preferred = localStorage.getItem(`flf-news-output:${issue.room}`)
        const selected = preferred ? preferred === outputId : document.hasFocus()
        if (selected && localStorage.getItem(key) !== issue.key) {
          localStorage.setItem(key,issue.key)
          audible = true
        }
      } catch {
        audible = document.hasFocus()
      }
    }
    const owner = open && audible && issue ? `${issue.key}:${replay}` : undefined
    audio.use(owner ? {track:'cbcnews',owner,loop:false} : undefined)
    audio.turnNotices(owner ?? '',owner ? ['news'] : [])
  }

  function releaseOutput() {
    if (!roomCode) return
    try {
      const key = `flf-news-output:${roomCode}`
      if (localStorage.getItem(key) === outputId) localStorage.removeItem(key)
    } catch {
      // Audio can still follow focus when browser storage is unavailable.
    }
  }

  function chooseOutput(event:Event) {
    if (!roomCode || !event.isTrusted) return
    try {
      localStorage.setItem(`flf-news-output:${roomCode}`,outputId)
    } catch {
      // Audio can still follow focus when browser storage is unavailable.
    }
    if (open) syncAudio()
  }

  function update(room:string|undefined, game:BoardView|null|undefined) {
    if (room !== roomCode) {
      releaseOutput()
      roomCode = room
      if (persistent) restoreBulletins(room)
    }
    const story = game && game.phase !== 'over' ? game.town.news ?? game.eventNews : null
    const week = game?.newsWeek ?? game?.week
    const key = room && story && week ? JSON.stringify([room,week,story.title]) : undefined
    if (key === issue?.key) return
    const next = room && story && week && key ? {room,key,week,headline:story.title,info:story.info} : undefined
    if (persistent && issue?.room === room && room) {
      if (!next) return
      if (open) {
        if (!queued.some(item=>item.key === next.key) && markNew(next)) {
          queued.push(next)
          rememberBulletins()
        }
        return
      }
    }
    show(next,next ? markNew(next) : false)
    rememberBulletins()
  }

  function show(next:Issue|undefined, visible:boolean) {
    clearTimeout(timer)
    issue = next
    open = visible
    automatic = open
    audible = false
    replay = 0
    if (open && !persistent) timer = window.setTimeout(()=>close(),alertDuration)
  }

  function markNew(article:Issue) {
    try {
      const storageKey = `flf-news-alert:${article.room}`
      if (sessionStorage.getItem(storageKey) === article.key) return false
      sessionStorage.setItem(storageKey,article.key)
    } catch {
      // The issue key still prevents repeated alerts during this page's lifetime.
    }
    return true
  }

  function restoreBulletins(room:string|undefined) {
    queued = []
    show(undefined,false)
    if (!room) return
    try {
      const saved = JSON.parse(sessionStorage.getItem(`flf-news-pending:${room}`) ?? '[]') as Issue[]
      if (!Array.isArray(saved) || !saved.length) return
      const [first,...remaining] = saved
      show(first,true)
      queued = remaining
      automatic = false
    } catch {
      // The TV can show the current headline when browser storage is unavailable.
    }
  }

  function rememberBulletins() {
    if (!persistent || !roomCode) return
    try {
      sessionStorage.setItem(`flf-news-pending:${roomCode}`,JSON.stringify(open && issue ? [issue,...queued] : []))
    } catch {
      // Pending headlines remain available for this page's lifetime.
    }
  }

  function close() {
    if (!open) return false
    clearTimeout(timer)
    const next = queued.shift()
    if (next) show(next,true)
    else open = false
    rememberBulletins()
    render()
    return true
  }

  function handle(name:string|undefined) {
    if (name === 'close-public-news' && close()) {
      board.querySelector<HTMLElement>('[data-action="open-public-news"]')?.focus({preventScroll:true})
      return true
    }
    if (name === 'play-public-news' && issue && open) {
      clearTimeout(timer)
      audible = true
      replay++
      syncAudio()
      return true
    }
    if (name !== 'open-public-news' || !issue) return false
    clearTimeout(timer)
    open = true
    automatic = false
    audible = false
    rememberBulletins()
    render()
    board.querySelector<HTMLElement>('[data-action="close-public-news"]')?.focus({preventScroll:true})
    return true
  }

  board.addEventListener('click',chooseOutput,{capture:true})
  board.addEventListener('keydown',chooseOutput,{capture:true})
  window.addEventListener('pagehide',releaseOutput)
  window.addEventListener('focus',()=>{ if (open) syncAudio() })

  return {update,syncAudio,close,handle,
    alertKey:()=>open ? issue?.key : undefined,
    alert:()=>open && issue ? newspaperView(issue,true,persistent) : '',
    summary:()=>!open && issue ? `<aside class="room-news" aria-label="Public news"><h2>${escape(issue.headline)}</h2>
      <p>${escape(issue.info)}</p>${action('open-public-news','Read newspaper')}</aside>` : '',
  }
}
