import {action} from './ui-controls.ts'

export function tvPanelContent(content:string) {
  return `<div class="tv-panel-content" role="region" aria-label="TV settings list" tabindex="0">${content}</div>
    <div class="tv-panel-scroll" role="group" aria-label="Scroll TV settings" hidden>
      ${action('tv-scroll-up','Scroll up')}${action('tv-scroll-down','Scroll down')}
    </div>`
}

export function tvPanelScroll(board:HTMLElement) {
  const content = () => board.querySelector<HTMLElement>('.tv-panel-content')

  function updateLimits(area:HTMLElement) {
    const controls = area.nextElementSibling
    controls?.querySelector('[data-action="tv-scroll-up"]')?.setAttribute('aria-disabled',String(area.scrollTop <= 1))
    controls?.querySelector('[data-action="tv-scroll-down"]')?.setAttribute('aria-disabled',
      String(area.scrollTop + area.clientHeight >= area.scrollHeight - 1))
  }

  function sync(top?:number) {
    const area = content()
    const controls = area?.parentElement?.querySelector<HTMLElement>('.tv-panel-scroll')
    if (!area || !controls || !area.clientHeight) return
    const previous = top ?? area.scrollTop
    controls.hidden = true
    controls.hidden = area.scrollHeight <= area.clientHeight + 1
    area.scrollTop = previous
    updateLimits(area)
  }

  new ResizeObserver(()=>sync()).observe(board)
  board.addEventListener('scroll',event=>{
    if (event.target instanceof HTMLElement && event.target.matches('.tv-panel-content')) updateLimits(event.target)
  },true)

  return {
    sync,
    top:()=>content()?.scrollTop ?? 0,
    handle(name:string|undefined) {
      if (name !== 'tv-scroll-up' && name !== 'tv-scroll-down') return false
      const area = content()
      if (area) {
        const direction = name === 'tv-scroll-up' ? -1 : 1
        area.scrollTop += direction * Math.max(1,Math.floor(area.clientHeight * .8))
        updateLimits(area)
      }
      return true
    },
  }
}
