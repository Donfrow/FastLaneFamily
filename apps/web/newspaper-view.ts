import {asset,escape} from './ui-assets.ts'
import {action,close} from './ui-controls.ts'
import './newspaper-view.css'

type Newspaper = {week:number; headline:string; info?:string}

const quietHeadline = 'Town council approves a second traffic cone'

export function newspaperView(article?:Newspaper|null, publicAlert = false, tvAlert = false) {
  if (!article) return ''
  const headline = article.headline || quietHeadline
  const wrapper = publicAlert ? 'aside' : 'section'
  return `<${wrapper} class="overlay newspaper-reader ${publicAlert ? 'public-newspaper' : 'private'}"
    ${publicAlert ? 'aria-label="Public news"' : 'role="dialog" aria-label="CBC Town Edition"'}>
    <header class="newspaper-masthead-row">
      <h2>The CBC Town Edition</h2>
      ${tvAlert ? '' : close(publicAlert ? 'close-public-news' : 'close-newspaper','Close newspaper')}
    </header>
    <article class="newspaper-page" tabindex="0" aria-label="Newspaper front page">
      <p class="newspaper-folio"><span>Local News</span><span>Week ${escape(article.week)}</span></p>
      <h3 class="newspaper-headline">${escape(headline)}</h3>
      ${article.info ? `<p class="newspaper-deck">${escape(article.info)}</p>` : ''}
      ${publicAlert ? action('play-public-news','Play bulletin') : ''}
      ${headline === quietHeadline ? `<p class="newspaper-deck">Public works calls it a two-point safety plan.</p>
        <img class="newspaper-illustration" src="${asset('graphics/venues/cbc-quiet-paper.png')}" alt="Two traffic cones standing in a road" width="636" height="252">
        <p class="newspaper-byline">By the Town Desk</p>
        <div class="newspaper-columns">
          <p>Council voted to buy a second traffic cone after staff confirmed the first could only stand in one place at a time.</p>
          <p>The cones will take turns guarding the pothole outside town hall. A third remains under study.</p>
        </div>` : ''}
    </article>
    ${tvAlert ? `<footer class="newspaper-actions">${action('close-public-news','Continue','class="primary"')}</footer>` : ''}
  </${wrapper}>`
}
