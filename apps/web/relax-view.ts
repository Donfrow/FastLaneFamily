import {money,type projectPlayer} from '../../packages/game-core/index.ts'
import {action,weeklyActions} from './ui-controls.ts'

type Player = NonNullable<ReturnType<typeof projectPlayer>>

export function relaxActions(player:Player,venue:string) {
  const park = venue === 'west-park' || venue === 'river-park'
  if (player.location !== venue || (!park && (player.home !== venue || !player.housing.powered))) return ''
  const disabled = player.minutes > 0 ? '' : 'disabled'
  return weeklyActions(action('relax','Relax',disabled),'relax-for-week','Relax for the rest of the week',disabled)
}

export function muggingRecap(loss:number|undefined) {
  return loss ? `<dt>Mugging losses</dt><dd>−${money(loss)}</dd>` : ''
}
