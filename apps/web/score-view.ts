import {jobs,locationById,money} from '../../packages/game-core/index.ts'
import {action} from './ui-controls.ts'
import {escape} from './ui-assets.ts'
import type {Player} from './venue-view.ts'
import './current-stats.css'

const goals = ['money','comfort','education','career'] as const

export function formatHealth(health:number) {
  if (health > 0 && health < 0.05) return '<0.1%'
  if (health < 100 && health > 99.95) return '>99.9%'
  return `${Number(health.toFixed(1))}%`
}

export function hudVitals(player:Player) {
  const health = escape(formatHealth(player.health))
  return `<span class="hud-vital">Health <meter aria-label="Health" aria-valuetext="${health}" min="0" max="100" value="${player.health}"></meter> <strong>${health}</strong></span>
    <span class="hud-vital">Happiness <meter aria-label="Happiness" min="0" max="100" value="${player.happiness}"></meter> <strong>${player.happiness}</strong></span>`
}

export function phoneScores(player:Player,showDetails:boolean) {
  const phone = player.delivery.phone
  if (phone.cracked || phone.batteryDead) return '<p>Repair your phone to view your scores.</p>'
  const {current,targets,details} = player.scores
  const rows = goals.map(key=>{
    const name = key[0].toUpperCase()+key.slice(1)
    const value = Number(current[key].toFixed(2))
    const met = current[key] >= targets[key]
    return `<div class="stats-score"${met ? ' data-target-met' : ''}><dt>${name}</dt><dd>${value}/${targets[key]}${met ? ' <span aria-label="Target met">✓</span>' : ''}</dd></div>`
  }).join('')
  const held = jobs[player.job]
  const work = held?.venue && locationById.get(held.venue)
  const job = work ? `${escape(held.title)} at ${action('phone-workplace',escape(work.name),`data-go="${work.id}" class="phone-workplace"`)}` : 'Unemployed'
  const row = (label:string,value:string|number) => `<div><dt>${label}</dt><dd>${value}</dd></div>`
  const adjustment = details.housingAdjustment > 0 ? '+'+details.housingAdjustment : details.housingAdjustment
  return `<dl class="stats-scores" aria-label="Victory targets">${rows}</dl>
    <dl class="stats-facts" aria-label="Current stats">${row('Job',job)}${row('Net Worth',money(details.netWorth))}
      ${row('Happiness',player.happiness)}${row('Health',escape(formatHealth(player.health)))}</dl>
    ${showDetails ? `<details class="score-breakdown" data-keep-open="score-breakdown"><summary>Score breakdown</summary>
      <dl aria-label="Score breakdown">
        ${row('Cash',money(player.cash))}${row('Savings',money(player.bank.savings))}
        ${row('Shares',money(player.bank.stockValue))}${row('Belongings value',money(details.belongings))}
        ${row('Bank debt',money(player.bank.loan?.balance ?? 0))}${row('Rent arrears',money(details.rentDebt))}
        ${row('Housing adjustment',adjustment)}${row('Health penalty',details.healthPenalty)}
        ${row('Degree progress',`${player.education.completed}/${player.education.degreeCredits}`)}
        ${row('Job tier',held?.tier ?? 0)}
      </dl>
    </details>` : ''}`
}
