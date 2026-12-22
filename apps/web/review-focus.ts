import {isV21} from './release.ts'

const modalSelector = '.overlay.confirm[role="dialog"]'
const privatePanelSelector = '.overlay:is(.phone,.hiring)[role="dialog"]'
type NestedPanel = 'delivery' | 'hiring'
function nestedPanel(panel:HTMLElement|null):NestedPanel|undefined {
  return panel?.matches('.delivery-panel') ? 'delivery' : panel?.matches('.hiring') ? 'hiring' : undefined
}
const scopes = ['.map-shortcuts','.map-viewport','.delivery-panel','.hiring','.phone','.venue','.turn-management','.room-roster']
const identity = ['data-action','data-go','data-quick','data-study','data-apply','data-bank-action','data-bank-full','data-setting','data-delivery-page','data-hiring-channel',
  'data-pawn-key','data-repair','data-delivery-item','data-phone-service','data-club-action','name']
const attributeSelector = (key:string,value:string) => `[${key}="${CSS.escape(value)}"]`

function controlSelector(control:HTMLElement, distinguishLabel = false) {
  const attributes = identity.flatMap(key=>{
    const value = control.getAttribute(key)
    return value === null ? [] : [attributeSelector(key,value)]
  })
  if (control instanceof HTMLInputElement && control.type === 'radio') {
    attributes.push(attributeSelector('value',control.value))
  }
  if (distinguishLabel || control.hasAttribute('data-study') || !attributes.length) {
    const label = control.getAttribute('aria-label')
    if (label !== null) attributes.push(attributeSelector('aria-label',label))
    else if (distinguishLabel && attributes.length) attributes.push(':not([aria-label])')
  }
  return attributes.length ? control.tagName.toLowerCase()+attributes.join('') : undefined
}

function originSelector(control:HTMLButtonElement) {
  const selector = controlSelector(control)
  if (!selector) return
  const layer = control.closest<HTMLElement>(scopes.join(','))
  const scope = scopes.find(entry=>layer?.matches(entry))
  const venue = layer?.dataset.venue
  return scope ? scope+(venue ? attributeSelector('data-venue',venue) : '')+' '+selector : selector
}

function available(control:HTMLElement) {
  return !control.matches(':disabled') && !control.closest('[inert]') &&
    control.getClientRects().length > 0 && getComputedStyle(control).visibility === 'visible'
}

function modalControls(modal:HTMLElement) {
  const controls = [...modal.querySelectorAll<HTMLElement>('button, input, select, textarea, a[href], summary, [tabindex]')]
    .filter(control=>control.tabIndex >= 0 && available(control))
  return controls.filter(control=>{
    if (!(control instanceof HTMLInputElement) || control.type !== 'radio') return true
    const group = controls.filter(peer=>peer instanceof HTMLInputElement && peer.type === 'radio' && peer.name === control.name) as HTMLInputElement[]
    return (group.find(peer=>peer.checked) ?? group[0]) === control
  })
}

export function reviewFocus(board:HTMLElement) {
  let origin:string|undefined
  let awaiting = false
  let restoring = false
  let committedReceipt:{selector:string;message:string}|undefined
  let previous: {label:string|null;control?:string;scroll:number}|undefined
  let previousPanel: {label:string|null;control?:string;nested?:NestedPanel}|undefined
  const panelOpeners = new Map<NestedPanel,string>()
  let isolated = new Set<HTMLElement>()

  function isolate(modal:HTMLElement|null) {
    const next = new Set<HTMLElement>()
    for (let current:HTMLElement|null = modal; current && current !== board; current = current.parentElement) {
      for (const sibling of current.parentElement?.children ?? []) {
        if (sibling instanceof HTMLElement && sibling !== current && (!sibling.inert || isolated.has(sibling))) {
          sibling.inert = true
          next.add(sibling)
        }
      }
    }
    for (const sibling of isolated) {
      if (!next.has(sibling)) sibling.inert = false
    }
    isolated = next
  }

  function recover() {
    const opener = origin ? board.querySelector<HTMLElement>(origin) : null
    const disclosure = opener?.closest('details')
    if (disclosure) disclosure.open = true
    if (opener && available(opener)) {
      opener.focus({preventScroll:true})
      return
    }
    const choices = ['.transit [data-action="interrupt"]','.venue .purchase','.venue .result',
      '.delivery-panel .purchase','.hiring .purchase','.venue .panel-header .close','.phone .panel-header .close',
      '[data-action="management"]','.room-banner [data-action="room-menu"]','[data-action="end"]']
    const fallback = choices.map(selector=>board.querySelector<HTMLElement>(selector))
      .find(control=>control !== null && available(control))
    if (fallback) {
      if (fallback.tabIndex < 0) fallback.tabIndex = -1
      fallback.focus({preventScroll:true})
    }
  }

  document.addEventListener('keydown',event=>{
    if (event.key !== 'Tab' || board.querySelector('.setup-draft')) return
    // A nested touch picker lives in the browser's top layer, outside the board.
    if (isV21() && document.querySelector('dialog:modal')) return
    const modal = board.querySelector<HTMLElement>(modalSelector) ?? board.querySelector<HTMLElement>(privatePanelSelector)
    if (!modal) return
    const controls = modalControls(modal)
    const first = controls[0]
    const last = controls.at(-1)
    const active = document.activeElement
    if (!first || !modal.contains(active) || active === modal ||
      (event.shiftKey ? active === first : active === last)) {
      event.preventDefault()
      const next = (event.shiftKey ? last : first) ?? modal
      next.focus()
    }
  })

  return {
    open(button:HTMLButtonElement) {
      origin = originSelector(button)
      awaiting = true
    },
    openNestedPanel(kind:NestedPanel,button:HTMLButtonElement) {
      const selector = originSelector(button)
      if (selector) panelOpeners.set(kind,selector)
    },
    cancel() { restoring = true },
    commitReceipt(selector:string,message:string) {
      committedReceipt = {selector,message}
    },
    reset() {
      origin = undefined
      awaiting = false
      restoring = false
      committedReceipt = undefined
      previous = undefined
      previousPanel = undefined
      panelOpeners.clear()
    },
    capture() {
      const modal = board.querySelector<HTMLElement>(modalSelector)
      const panel = board.querySelector<HTMLElement>(privatePanelSelector)
      const focused = document.activeElement
      previousPanel = panel ? {
        label:panel.getAttribute('aria-label'),
        control:focused instanceof HTMLElement && panel.contains(focused) ? controlSelector(focused,true) : undefined,
        nested:nestedPanel(panel),
      } : undefined
      previous = modal ? {
        label:modal.getAttribute('aria-label'),
        control:focused instanceof HTMLElement && modal.contains(focused) ? controlSelector(focused,true) : undefined,
        scroll:modal.querySelector('.review-content')?.scrollTop ?? 0,
      } : undefined
    },
    rendered() {
      if (board.querySelector('.setup-draft')) return
      const modal = board.querySelector<HTMLElement>(modalSelector)
      const panel = board.querySelector<HTMLElement>(privatePanelSelector)
      isolate(modal ?? panel)
      if (modal) {
        modal.setAttribute('aria-modal','true')
        modal.tabIndex = -1
        const same = previous?.label === modal.getAttribute('aria-label') ? previous : undefined
        const content = modal.querySelector('.review-content')
        if (content && same) content.scrollTop = same.scroll
        const prior = same?.control && modal.querySelector<HTMLElement>(same.control)
        if (prior && available(prior)) {
          if (document.activeElement !== prior) prior.focus({preventScroll:true})
        } else if (!modal.contains(document.activeElement)) {
          const cancel = modal.querySelector<HTMLButtonElement>('footer button:not(:disabled)')
          const target = cancel ?? modalControls(modal)[0] ?? modal
          target.focus({preventScroll:true})
        }
        awaiting = false
      } else if (committedReceipt || restoring || (previous && origin)) {
        const commit = committedReceipt
        const target = commit && [...board.querySelectorAll<HTMLElement>(commit.selector)]
          .find(receipt=>receipt.innerText.trim().startsWith(commit.message) && available(receipt))
        if (target) {
          target.tabIndex = -1
          target.focus({preventScroll:true})
          if (isV21()) target.scrollIntoView({block:'nearest',inline:'nearest'})
        } else recover()
        committedReceipt = undefined
        origin = undefined
        restoring = false
        awaiting = false
      } else if (!awaiting) origin = undefined
      const closedPanel = previousPanel?.nested
      if (!modal && closedPanel && closedPanel !== nestedPanel(panel)) {
        const selector = panelOpeners.get(closedPanel)
        panelOpeners.delete(closedPanel)
        const opener = selector ? board.querySelector<HTMLElement>(selector) : null
        if (opener && available(opener)) opener.focus({preventScroll:true})
      }
      if (!modal && panel) {
        panel.setAttribute('aria-modal','true')
        panel.tabIndex = -1
        if (!panel.contains(document.activeElement)) {
          const selector = previousPanel?.label === panel.getAttribute('aria-label') ? previousPanel.control : undefined
          const prior = selector ? panel.querySelector<HTMLElement>(selector) : null
          const target = prior && available(prior) ? prior : modalControls(panel)[0] ?? panel
          target.focus({preventScroll:true})
        }
      }
      previous = undefined
      previousPanel = undefined
    },
  }
}
