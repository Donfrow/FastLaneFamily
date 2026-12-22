import {escape} from './ui-assets.ts'
import {action} from './ui-controls.ts'
import './week-start-view.css'

export function weekStartView(week:number, noticesMarkup:string, playerName?:string, canStart = true) {
  return `<section class="overlay private week-start-panel" role="dialog" aria-label="Start Week">
    <header class="panel-header"><h2>Week ${escape(week)}${playerName ? ` - ${escape(playerName)}` : ''}</h2></header>
    ${noticesMarkup ? `<div class="week-start-notices" tabindex="0" role="region" aria-label="Private weekly updates">${noticesMarkup}</div>` : ''}
    <footer class="week-start-footer">
      ${canStart ? '' : '<p>Dismiss the CBC update to start the week.</p>'}
      ${action('acknowledge-week','Start Week',`class="primary"${canStart ? '' : ' disabled'}`)}
    </footer>
  </section>`
}
