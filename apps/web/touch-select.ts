import {venueSymbol} from './venue-symbols.ts'
import {isV21} from './release.ts'
import './touch-select.css'

const sources = 'select:not([multiple]):not([size])'
const enhanced = '[data-touch-select]'

export function installTouchSelects(board:HTMLElement) {
  const touch = matchMedia('(pointer: coarse)')
  const dialog = document.createElement('dialog')
  dialog.className = 'touch-select-dialog'
  dialog.innerHTML = `<header><h2 id="touch-select-title"></h2><button type="button" aria-label="Close picker">×</button></header>
    <div class="touch-select-options"></div>`
  dialog.setAttribute('aria-labelledby','touch-select-title')
  const title = dialog.querySelector('h2')!
  const options = dialog.querySelector<HTMLElement>('.touch-select-options')!
  const buttons = new WeakMap<HTMLSelectElement,HTMLButtonElement>()
  let opened:{source:HTMLSelectElement; key:string; label:string}|undefined
  let focusedFinder:{trigger:HTMLButtonElement;key:string}|undefined

  function describe(select:HTMLSelectElement) {
    const labels = [...(select.labels ?? [])].map(label=>[...label.childNodes]
      .filter(node=>node !== select && !(node instanceof Element && node.hasAttribute('data-touch-select-trigger')))
      .map(node=>node.textContent?.trim()).filter(Boolean).join(' ')).filter(Boolean)
    const label = select.getAttribute('aria-label') || labels.join(' ') || select.name || 'Choose an option'
    const panel = select.closest('.venue, .phone, .overlay, .map-viewport, .hud, .tv-room-panel')
    const key = JSON.stringify([panel?.getAttribute('aria-label'),(panel as HTMLElement|null)?.dataset.venue,
      label,select.name,select.hasAttribute('data-venue-picker'),select.closest('[data-finder-seat]')?.getAttribute('data-finder-seat')])
    return {label,key}
  }

  // The native dialog lives outside the board watched by the turn viewer.
  function notifyPicker() {
    if (dialog.hasAttribute('data-cast-picker')) board.dispatchEvent(new Event('cast-picker-change'))
  }
  options.addEventListener('scroll',notifyPicker)

  function close() {
    if (!opened) return
    const trigger = buttons.get(opened.source)
    opened = undefined
    dialog.close()
    notifyPicker()
    if (trigger?.isConnected) trigger.focus({preventScroll:true})
  }

  function commit(value:string) {
    if (!opened) return
    const select = opened.source
    const option = [...select.options].find(option=>option.value === value)
    close()
    if (!select.isConnected || select.matches(':disabled') || !option || option.matches(':disabled') || option.selected) return
    select.value = value
    select.dispatchEvent(new Event('input',{bubbles:true}))
    select.dispatchEvent(new Event('change',{bubbles:true}))
    refresh()
  }

  function open(select:HTMLSelectElement) {
    if (opened || select.matches(':disabled')) return
    opened = {source:select,...describe(select)}
    title.textContent = opened.label
    options.replaceChildren()
    const finder = select.matches('.map-destination-finder [data-map-icon="destination-list"]')
    let group:HTMLOptGroupElement|undefined
    for (const option of select.options) {
      if (option.hidden || (option.matches(':disabled') && !option.value)) continue
      if (option.parentElement instanceof HTMLOptGroupElement && option.parentElement !== group) {
        group = option.parentElement
        const heading = document.createElement('h3')
        heading.textContent = group.label
        options.append(heading)
      }
      const button = document.createElement('button')
      button.type = 'button'
      button.textContent = option.label
      if (finder && option.value) {
        button.className = 'touch-destination-row'
        button.insertAdjacentHTML('afterbegin',venueSymbol(option.value))
      }
      button.disabled = option.matches(':disabled')
      if (option.selected) button.setAttribute('aria-current','true')
      button.addEventListener('click',()=>commit(option.value))
      options.append(button)
    }
    if (!dialog.isConnected) document.body.append(dialog)
    dialog.toggleAttribute('data-cast-picker',select.matches(
      '[data-venue-picker], [name="delivery-menu"], [name="delivery-tip-category"], [name="prime-category"]'))
    dialog.showModal()
    notifyPicker()
    const selected = options.querySelector<HTMLElement>('[aria-current="true"]:not(:disabled)')
    ;(selected ?? options.querySelector<HTMLElement>('button:not(:disabled)'))?.focus()
  }

  function refresh() {
    if (!touch.matches) {
      close()
      for (const select of board.querySelectorAll<HTMLSelectElement>(enhanced)) select.removeAttribute('data-touch-select')
      for (const trigger of board.querySelectorAll('[data-touch-select-trigger]')) trigger.remove()
      return
    }
    const selects = [...board.querySelectorAll<HTMLSelectElement>(sources)]
    for (const select of selects) {
      let trigger = buttons.get(select)
      if (!trigger?.isConnected) {
        trigger = document.createElement('button')
        trigger.type = 'button'
        trigger.className = `${select.className} touch-select-trigger`.trim()
        trigger.setAttribute('data-touch-select-trigger','')
        trigger.setAttribute('aria-haspopup','dialog')
        trigger.addEventListener('focus',()=>{
          if (isV21() && select.dataset.mapIcon === 'destination-list') {
            focusedFinder = {trigger:buttons.get(select)!,key:describe(select).key}
          }
        })
        trigger.addEventListener('click',event=>{
          // A picker nested inside a label owns the click, including its default label action.
          event.preventDefault()
          event.stopPropagation()
          open(select)
        })
        buttons.set(select,trigger)
        select.setAttribute('data-touch-select','')
        select.after(trigger)
      }
      const label = describe(select).label
      if (trigger.getAttribute('aria-label') !== label) trigger.setAttribute('aria-label',label)
      if (isV21()) {
        const help = select.getAttribute('aria-describedby')
        if (help) trigger.setAttribute('aria-describedby',help)
        else trigger.removeAttribute('aria-describedby')
      }
      const value = select.selectedOptions[0]?.label ?? 'Choose an option'
      if ((trigger.lastChild?.textContent ?? '') !== value) {
        trigger.textContent = value
        if (select.dataset.mapIcon === 'destination-list' && select.value) {
          trigger.insertAdjacentHTML('afterbegin',venueSymbol(select.value))
        }
        trigger.setAttribute('aria-description',value)
      }
      const disabled = select.matches(':disabled')
      if (trigger.disabled !== disabled) trigger.disabled = disabled
    }
    if (opened && !opened.source.isConnected) {
      const {key,source} = opened
      const replacement = selects.find(select=>describe(select).key === key)
      // A network refresh can redraw the same control while its dialog is open.
      const optionValues = (select:HTMLSelectElement)=>JSON.stringify([...select.options].map(option=>
        [option.value,option.label,option.matches(':disabled'),isV21() && option.hidden,isV21() && option.selected]))
      if (replacement && !replacement.matches(':disabled') && optionValues(source) === optionValues(replacement)) opened.source = replacement
      else close()
    }
    if (focusedFinder && !focusedFinder.trigger.isConnected) {
      const {key} = focusedFinder
      focusedFinder = undefined
      if (isV21() && !opened && document.activeElement === document.body && !document.querySelector('dialog:modal')) {
        const replacement = selects.find(select=>select.dataset.mapIcon === 'destination-list' && describe(select).key === key)
        if (replacement && !replacement.closest('[inert]')) buttons.get(replacement)?.focus({preventScroll:true})
      }
    }
  }

  document.addEventListener('focusin',event=>{
    if (focusedFinder && event.target !== focusedFinder.trigger) focusedFinder = undefined
  })
  dialog.querySelector('header button')!.addEventListener('click',close)
  dialog.addEventListener('keydown',event=>{ if (event.key === 'Escape') event.stopPropagation() })
  dialog.addEventListener('cancel',event=>{ event.preventDefault(); close() })
  dialog.addEventListener('click',event=>{ if (event.target === dialog) close() })
  board.addEventListener('click',event=>{
    const target = event.target
    if (!(target instanceof Element) || target.closest('[data-touch-select-trigger]')) return
    const select = target instanceof HTMLSelectElement ? target : target.closest('label')?.control
    if (!(select instanceof HTMLSelectElement) || !select.matches(enhanced)) return
    // A label's default click must never reach the hidden native control.
    event.preventDefault()
    event.stopPropagation()
    open(select)
  },true)
  new MutationObserver(refresh).observe(board,{subtree:true,childList:true,attributes:true,attributeFilter:['disabled','selected','label']})
  board.addEventListener('change',()=>queueMicrotask(refresh))
  touch.addEventListener('change',refresh)
  refresh()
}
