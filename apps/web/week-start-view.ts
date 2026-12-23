import {escape} from './ui-assets.ts'
import {action} from './ui-controls.ts'
import './week-start-view.css'

export function weekStartView(week:number, noticesMarkup:string, playerName?:string) {
  return `<section class="overlay private week-start-panel" role="dialog" aria-label="Weekly updates">
    <header class="panel-header"><h2>Week ${escape(week)}${playerName ? ` - ${escape(playerName)}` : ''}</h2></header>
    <div class="week-start-notices" tabindex="0" role="region" aria-label="Private weekly updates">${noticesMarkup}</div>
  </section>`
}

export function openingStatus(error = '') {
  return error ? `<p role="alert">${escape(error)}</p>${action('retry-opening','Retry')}`
    : '<p role="status">Opening the week…</p>'
}

export function dismissOpeningCard(board:HTMLElement,event:KeyboardEvent) {
  const panel = board.querySelector('.week-start-panel')
  if (!panel) return false
  event.preventDefault()
  panel.querySelector<HTMLButtonElement>('.weekly-notice-card header button')?.click()
  return true
}
