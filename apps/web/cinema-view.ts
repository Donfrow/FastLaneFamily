import {duration,money} from '../../packages/game-core/index.ts'
import {retailOffers} from './retail-view.ts'
import {asset,escape} from './ui-assets.ts'
import {action} from './ui-controls.ts'
import type {Player} from './venue-view.ts'

export const cinemaGenres = (player:Player) => [...new Set(player.services.films.map(film=>film.genre))]

export function cinemaProgram(player:Player,category:string|null,selection:string|null,preview:number) {
  const films = player.services.films.filter(film=>category === 'All' || film.genre === category)
  const concessions = retailOffers(player,category)
  const count = films.length+concessions.length
  const index = preview % Math.max(count,1)
  return {films,concessions,count,inspected:Boolean(selection),
    film:selection ? films.find(film=>film.poster === selection) : films[index],
    concession:selection ? concessions.find(offer=>offer.item.id === selection) : concessions[index-films.length]}
}

export function cinemaSections(program:ReturnType<typeof cinemaProgram>,showTimes = true,showStats = true) {
  const {film,films} = program
  const catalog = films.map(({poster,title,price,genre,blocked,minutes})=>`<article class="retail-item cinema-film-row">
    ${action('service-select',`<span>${escape(title)}</span>`,
      `class="retail-item-title" data-service-option="${escape(poster)}" data-film-genre="${escape(genre)}" aria-pressed="${film?.poster === poster}" aria-label="${escape(title)}"`)}
    ${action('play-film',money(price),`class="retail-buy" data-film="${escape(poster)}" aria-label="Watch ${escape(title)} for ${money(price)}"
      aria-description="${escape(blocked ?? (showTimes ? duration(minutes) : ''))}"${blocked ? ' disabled' : ''}`)}
    </article>`).join('')
  if (!film) return {catalog,preview:'',details:''}
  const preview = `<img class="item-art" src="${asset('graphics/venues/film-'+film.poster+'.png')}" alt="${escape(film.title)}">`
  const details = program.inspected ? `<div class="item-details"><p>${escape(film.description)} Rated ${film.rating}/10.${showStats ? ` Happiness +${film.happiness}.` : ''}</p>
    <p>${escape(film.genre)} · ${money(film.price)}${showTimes ? ' · '+duration(film.minutes) : ''}</p>
    ${film.blocked ? `<p>${escape(film.blocked)}</p>` : ''}</div>` : ''
  return {catalog,preview,details}
}
