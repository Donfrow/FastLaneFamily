const searchSelector = 'input[name="settings-search"]'

export const settingsSearchMarkup = `<label class="settings-search">Search settings
  <input type="search" name="settings-search" autocomplete="off" aria-controls="phone-settings-groups">
</label>`

export function settingsGroup(title:string, rows:string, detail = '') {
  return `<section class="settings-group"><h3>${title}</h3>${rows}${detail}</section>`
}

export function updateSettingsSearch(input:HTMLInputElement, resetScroll = true) {
  const panel = input.closest('.phone')
  if (!panel) return
  const terms = input.value.toLowerCase().split('*').map(term => term.trim().replace(/\s+/g,' ')).filter(Boolean)
  function matches(text:string) {
    const value = text.toLowerCase().replace(/\s+/g,' ')
    let start = 0
    for (const term of terms) {
      const index = value.indexOf(term,start)
      if (index === -1) return false
      start = index + term.length
    }
    return true
  }

  const groups = [...panel.querySelectorAll<HTMLElement>('.settings-group')]
  for (const group of groups) {
    const headingMatches = matches(group.querySelector('h3')?.textContent ?? '')
    const rows = [...group.querySelectorAll<HTMLLabelElement>(':scope > label')]
    for (const row of rows) row.hidden = !headingMatches && !matches(row.textContent ?? '')
    group.hidden = rows.every(row => row.hidden)
  }
  const empty = panel.querySelector<HTMLElement>('.settings-empty')
  if (empty) empty.hidden = groups.some(group => !group.hidden)
  if (resetScroll) panel.scrollTop = 0
}

export function preserveSettingsSearch(board:HTMLElement) {
  const previous = board.querySelector<HTMLInputElement>(searchSelector)
  const panelBefore = previous?.closest('.phone')
  const active = document.activeElement
  const focused = active === previous
  const setting = active instanceof HTMLInputElement && panelBefore?.contains(active) ? active.dataset.setting : undefined
  const scroll = panelBefore?.scrollTop ?? 0
  return () => {
    const input = board.querySelector<HTMLInputElement>(searchSelector)
    if (!previous || !input) return
    input.value = previous.value
    updateSettingsSearch(input,false)
    const panel = input.closest('.phone')
    if (panel) panel.scrollTop = scroll
    if (focused) {
      input.focus({preventScroll:true})
      input.setSelectionRange(previous.selectionStart,previous.selectionEnd)
    } else if (setting) panel?.querySelector<HTMLInputElement>(`input[data-setting="${CSS.escape(setting)}"]`)?.focus({preventScroll:true})
  }
}
