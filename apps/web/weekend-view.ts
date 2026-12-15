import {money,type projectPlayer} from '../../packages/game-core/index.ts'
import type {Music} from './game-audio.ts'
import {escape} from './ui-assets.ts'
import {turnNoticeCard} from './turn-notice-view.ts'

type Player = NonNullable<ReturnType<typeof projectPlayer>>
const defaultScene = 'riverside-park.png'
const scenes:Record<string,string> = {
  [defaultScene]:'Riverside Park',
  'high-ground-coffee-background.png':'The interior of High Ground Coffee',
  'cinemeh-background.png':'The Cinemeh lobby',
  'bjs-tavern-background.png':'The interior of BJ’s Tavern',
}

export function weekendCard(weekend:Player['weekend']) {
  if (!weekend) return ''
  const scene = weekend.scene && Object.hasOwn(scenes,weekend.scene) ? weekend.scene : defaultScene
  return turnNoticeCard('weekend','What You Did This Weekend','Dismiss weekend',scene,scenes[scene],
    `<h4>${escape(weekend.title)}</h4><p>${escape(weekend.detail)}</p>
    <p class="turn-notice-amount weekend-spending">Weekend spending <strong>${money(weekend.charge)}</strong></p>`)
}

export function weekendRecap(spending:number|undefined) {
  return spending === undefined ? '' : `<dt>Weekend spending</dt><dd>${spending ? '−' : ''}${money(spending)}</dd>`
}

export function weekendPlayback() {
  let visibleOwner = ''
  let heardOwner = ''
  return (owner:string,visible:boolean):Music|undefined => {
    if (!visible) {
      visibleOwner = ''
      return
    }
    if (visibleOwner !== owner && heardOwner === owner) return
    visibleOwner = heardOwner = owner
    return {track:'weekend',owner:owner+':weekend',volume:0.8,loop:false}
  }
}
