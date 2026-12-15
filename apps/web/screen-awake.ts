export function screenAwake(board:HTMLElement) {
  const wakeLock = window.isSecureContext ? navigator.wakeLock : undefined
  let enabled = true
  let roomOpen = false
  let pageOpen = true
  let pending = false
  let denied = false
  let lock:WakeLockSentinel|undefined

  function status() {
    if (!window.isSecureContext) return 'Keep-awake requires trusted HTTPS.'
    if (!wakeLock) return 'This browser does not support keep-awake.'
    if (!enabled) return 'Keep-awake is off.'
    if (lock && !lock.released) return 'Keep-awake is active.'
    if (denied) return 'Keep-awake was declined by the browser. Toggle it to retry.'
    return pending ? 'Requesting a screen wake lock…' : 'Keep-awake is paused.'
  }

  function showStatus() {
    const output = board.querySelector('[data-screen-awake-status]')
    const message = status()
    if (output && output.textContent !== message) output.textContent = message
  }

  function wanted() {
    return enabled && roomOpen && pageOpen && document.visibilityState === 'visible'
  }

  async function request(api:WakeLock) {
    pending = true
    showStatus()
    try {
      const next = await api.request('screen')
      if (!wanted()) {
        await next.release()
      } else if (next.released) {
        denied = true
      } else {
        lock = next
        next.addEventListener('release',()=>{
          if (lock !== next) return
          lock = undefined
          denied = wanted()
          showStatus()
        },{once:true})
      }
    } catch {
      denied = wanted()
    } finally {
      pending = false
      showStatus()
    }
  }

  function sync(retry = false) {
    if (retry) denied = false
    if (!wanted()) {
      const previous = lock
      lock = undefined
      if (previous) void previous.release().catch(()=>undefined)
    } else if (wakeLock && !lock && !pending && !denied) {
      void request(wakeLock)
    }
    showStatus()
  }

  board.addEventListener('change',event=>{
    const input = event.target
    if (!(input instanceof HTMLInputElement) || !input.hasAttribute('data-screen-awake')) return
    enabled = input.checked
    sync(true)
  })
  document.addEventListener('visibilitychange',()=>sync(true))
  window.addEventListener('pagehide',()=>{ pageOpen = false; sync() })
  window.addEventListener('pageshow',()=>{ pageOpen = true; sync(true) })

  return {
    update(active:boolean) {
      if (roomOpen === active) return
      roomOpen = active
      sync(true)
    },
    markup() {
      if (!roomOpen) return ''
      return `<div class="screen-awake">${wakeLock ? `<label><input type="checkbox" data-screen-awake
        aria-describedby="screen-awake-status"${enabled ? ' checked' : ''}> Keep screen awake</label>` : ''}
        <small id="screen-awake-status" data-screen-awake-status role="status">${status()}</small></div>`
    },
  }
}
