import {asset,escape} from './ui-assets.ts'
import {close} from './ui-controls.ts'
import './newspaper-view.css'

type Newspaper = {week:number; headline:string}

const quietHeadline = 'Town council approves a second traffic cone'

export function newspaperView(article?:Newspaper|null) {
  if (!article) return ''
  const headline = article.headline || quietHeadline
  return `<section class="overlay private newspaper-reader" role="dialog" aria-label="CBC Town Edition">
    <header class="newspaper-masthead-row">
      <h2>The CBC Town Edition</h2>
      ${close('close-newspaper','Close newspaper')}
    </header>
    <article class="newspaper-page" tabindex="0" aria-label="Newspaper front page">
      <p class="newspaper-folio"><span>Local News</span><span>Week ${escape(article.week)}</span></p>
      <h3 class="newspaper-headline">${escape(headline)}</h3>
      ${headline === quietHeadline ? `<p class="newspaper-deck">Public works calls it a two-point safety plan.</p>
        <img class="newspaper-illustration" src="${asset('graphics/venues/cbc-quiet-paper.png')}" alt="Two traffic cones standing in a road" width="636" height="252">
        <p class="newspaper-byline">By the Town Desk</p>
        <div class="newspaper-columns">
          <p>Council voted to buy a second traffic cone after staff confirmed the first could only stand in one place at a time.</p>
          <p>The cones will take turns guarding the pothole outside town hall. A third remains under study.</p>
        </div>` : ''}
    </article>
  </section>`
}
