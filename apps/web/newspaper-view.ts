import {asset,escape} from './ui-assets.ts'
import {action,close} from './ui-controls.ts'
import type {gameAudio} from './game-audio.ts'
import './newspaper-view.css'

type Newspaper = {week:number; headline:string; info?:string}
export type TurnBulletin = Newspaper & {key:string}

const quietHeadline = 'Town council approves a second traffic cone'

export function newspaperView(article?:Newspaper|null, view:'private'|'host'|'player'|'projection' = 'private') {
  if (!article) return ''
  const publicAlert = view !== 'private' && view !== 'player'
  const closeAction = view === 'player' ? 'continue-turn-bulletin' : publicAlert ? 'close-public-news' : 'close-newspaper'
  const headline = article.headline || quietHeadline
  const wrapper = publicAlert ? 'aside' : 'section'
  return `<${wrapper} class="overlay newspaper-reader ${publicAlert ? 'public-newspaper' : 'private'}"
    ${publicAlert ? 'aria-label="Public news"' : 'role="dialog" aria-label="CBC Town Edition"'}${view === 'player' ? ' aria-modal="true"' : ''}>
    <header class="newspaper-masthead-row">
      <h2>The CBC Town Edition</h2>
      ${view === 'projection' ? '' : view === 'player'
        ? `<div class="newspaper-controls">${action(closeAction,'Continue','class="primary"')}${close(closeAction,'Close newspaper')}</div>`
        : close(closeAction,'Close newspaper')}
    </header>
    <article class="newspaper-page" tabindex="0" aria-label="Newspaper front page">
      <p class="newspaper-folio"><span>Local News</span><span>Week ${escape(article.week)}</span></p>
      <h3 class="newspaper-headline">${escape(headline)}</h3>
      ${article.info ? `<p class="newspaper-deck">${escape(article.info)}</p>` : ''}
      ${headline === quietHeadline ? `<p class="newspaper-deck">Public works calls it a two-point safety plan.</p>
        <img class="newspaper-illustration" src="${asset('graphics/venues/cbc-quiet-paper.png')}" alt="Two traffic cones standing in a road" width="636" height="252">
        <p class="newspaper-byline">By the Town Desk</p>
        <div class="newspaper-columns">
          <p>Council voted to buy a second traffic cone after staff confirmed the first could only stand in one place at a time.</p>
          <p>The cones will take turns guarding the pothole outside town hall. A third remains under study.</p>
        </div>` : ''}
    </article>
  </${wrapper}>`
}

export function playTurnBulletin(audio:ReturnType<typeof gameAudio>, bulletin:TurnBulletin, enabled = true) {
  const owner = enabled ? 'bulletin:'+bulletin.key : ''
  audio.use()
  audio.turnNotices(owner,owner ? ['news'] : [])
}
