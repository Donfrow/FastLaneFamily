function blankMapTarget(target:EventTarget|null) {
  return target instanceof Element && target.closest('.map-viewport') &&
    !target.closest('button, a, input, select, textarea, label, [role="button"], [inert]')
}

export function closeVenueOnOutsidePointer(board:HTMLElement,activeVenue:()=>HTMLElement|null,close:()=>void) {
  let press:{venue:HTMLElement;pointer:number;x:number;y:number}|undefined
  const moved = (event:MouseEvent) => press && Math.hypot(event.clientX-press.x,event.clientY-press.y) > 6

  board.addEventListener('pointerdown',event=>{
    press = undefined
    if (!event.isTrusted || !event.isPrimary || event.button !== 0 || !blankMapTarget(event.target)) return
    const venue = activeVenue()
    if (venue && !event.composedPath().includes(venue)) {
      press = {venue,pointer:event.pointerId,x:event.clientX,y:event.clientY}
    }
  },true)
  document.addEventListener('pointermove',event=>{
    if (press?.pointer === event.pointerId && moved(event)) press = undefined
  },true)
  document.addEventListener('pointercancel',event=>{
    if (press?.pointer === event.pointerId) press = undefined
  },true)
  board.addEventListener('click',event=>{
    const venue = press?.venue
    const dragged = moved(event)
    press = undefined
    if (!venue || dragged || !event.isTrusted || event.button !== 0 || !event.detail || activeVenue() !== venue) return
    const hit = document.elementFromPoint(event.clientX,event.clientY)
    if (!blankMapTarget(event.target) || !blankMapTarget(hit) || venue.contains(hit)) return
    event.preventDefault()
    event.stopImmediatePropagation()
    close()
  },true)
}
