import {duration,jobs,locationById,money,type projectPlayer} from '../../packages/game-core/index.ts'
import {escape} from './ui-assets.ts'

type Player = NonNullable<ReturnType<typeof projectPlayer>>

export function diagnosticsView(player:Player) {
  const rows = [
    ['Home',locationById.get(player.home)?.name ?? player.home],
    ['Location',locationById.get(player.location)?.name ?? player.location],
    ['Time available',duration(player.minutes)],
    ['Carried time',duration(player.actionCarryover ?? 0)],
    ['Cash',money(player.cash)],
    ['Meals',`${player.ledger.meals.length}/${player.retail.mealsRequired}`],
    ['Cold storage',`${player.food.coldUsed}/${player.food.coldCapacity}`],
    ['Pantry',`${player.food.pantryUsed}/${player.food.pantryCapacity}`],
    ['Current job',jobs[player.job].title],
    ['Job tier',jobs[player.job].tier],
    ['Advanced food',player.food.advanced ? 'On' : 'Off'],
  ]
  return `<section aria-label="Debug details"><h3>Debug details</h3><dl>${rows.map(([label,value])=>
    `<dt>${escape(label)}</dt><dd>${escape(value)}</dd>`).join('')}</dl></section>`
}
