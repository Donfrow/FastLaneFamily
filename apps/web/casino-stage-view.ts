import type {Receipt} from '../../packages/game-core/index.ts'
import {action} from './ui-controls.ts'
import {asset} from './ui-assets.ts'
import reelSymbols from '../../assets/graphics/venues/casino-reel-symbols.png?no-inline'
import './casino-stage.css'

type Game = 'dice'|'slots'
export type CasinoStageResult = {game:Game; values:readonly (string|number)[]; won:boolean; revealUntil:number; previousCash:number}
export type CasinoStageState = {result?:CasinoStageResult; reducedMotion?:boolean; pending?:boolean}

const revealMs = 900
const dicePips = [[5],[1,9],[1,5,9],[1,3,7,9],[1,3,5,7,9],[1,3,4,6,7,9]]
const diceFrames = [[2,4],[5,3],[1,6],[4,2],[6,5]]
const symbols = ['seven','cherry','bell','bar']
const venueArt = (file:string) => asset('graphics/venues/'+file+'.png')

export function casinoStageResult(receipt:Receipt, game:Game, previousCash:number):CasinoStageResult|undefined {
  const values = receipt.casinoValues
  if (!receipt.ok || !values) return
  const valid = game === 'dice'
    ? values.length === 2 && values.every(value=>typeof value === 'number' && Number.isInteger(value) && value >= 1 && value <= 6)
    : values.length === 3 && values.every(value=>typeof value === 'string' && symbols.includes(value))
  if (valid) return {game,values,won:(receipt.payout ?? 0)>0,revealUntil:Date.now()+revealMs,previousCash}
}

export function casinoStageRevealing(result?:CasinoStageResult,reducedMotion=false,now=Date.now()) {
  return Boolean(result && !reducedMotion && !document.hidden &&
    !window.matchMedia('(prefers-reduced-motion: reduce)').matches && now < result.revealUntil)
}

export function finishCasinoReveal(stage:CasinoStageResult,reducedMotion:boolean,refresh:()=>void) {
  let timer:number
  function check() {
    window.clearTimeout(timer)
    const now = Date.now()
    // The timer and wall clock can disagree. Never leave a disabled stage
    // on screen without another check scheduled.
    if (casinoStageRevealing(stage,reducedMotion,now)) {
      timer = window.setTimeout(check,stage.revealUntil-now)
      return
    }
    document.removeEventListener('visibilitychange',check)
    stage.revealUntil = 0
    refresh()
  }
  if (!casinoStageRevealing(stage,reducedMotion)) {
    stage.revealUntil = 0
    return
  }
  document.addEventListener('visibilitychange',check)
  check()
}

function diceStage(values:readonly (string|number)[],disabled:string,revealing:boolean) {
  return values.map((value,index)=>{
    const faces = revealing ? diceFrames.map(frame=>frame[index]) : [Number(value)]
    const pips = faces.map((face,frame)=>`<span class="casino-die-face" aria-hidden="true" style="--frame:${frame*180}ms">${dicePips[face-1].map(position=>
      `<i style="grid-area:${Math.ceil(position/3)}/${(position-1)%3+1}"></i>`).join('')}</span>`).join('')
    const label = `Roll dice using the ${index === 0 ? 'left' : 'right'} die`
    return action('play-casino',pips,`class="casino-die" aria-label="${label}" ${revealing ? '' : `data-face="${value}"`} ${disabled}`)
  }).join('')
}

function slotsStage(values:readonly (string|number)[],disabled:string,revealing:boolean) {
  const reels = values.map((value,index)=>
    `<span class="casino-reel" style="--stop:${540+index*180}ms">
       <i data-symbol="${value}"></i>${revealing ? '<b></b>' : ''}
     </span>`).join('')
  return `<div class="casino-cabinet" style="--cabinet:url('${venueArt('casino-slot-cabinet-v2')}')">
    <div class="casino-reels" aria-hidden="true" style="--symbols:url('${reelSymbols}')">${reels}</div>
    ${action('play-casino','<span></span>','class="casino-lever" aria-label="Pull the slot machine lever" '+disabled)}
  </div>`
}

export function casinoStageMarkup(game:Game,stage:CasinoStageState|undefined,blocked:boolean) {
  const result = stage?.result?.game === game ? stage.result : undefined
  const now = Date.now()
  const revealing = casinoStageRevealing(result,stage?.reducedMotion,now)
  const values = result?.values ?? (game === 'dice' ? [2,4] : ['seven','bell','bar'])
  const disabled = blocked || revealing || stage?.pending ? 'disabled' : ''
  const scene = game === 'dice' ? 'casino-dice-table' : 'casino-slot-backdrop'
  const label = game === 'dice' ? 'Dice table' : 'Slot machine'
  const status = revealing ? (game === 'dice' ? 'Rolling dice…' : 'Spinning reels…')
    : result ? `${label} result: ${values.join(', ')}` : ''
  return `<div class="casino-stage" role="group" aria-label="${label}"
    ${revealing ? `data-revealing style="--elapsed:${Math.max(0,now-(result!.revealUntil-revealMs))}ms"` : ''}
    ${result?.won && !revealing ? 'data-casino-win' : ''}>
    <img src="${venueArt(scene)}" alt="">
    ${game === 'dice' ? diceStage(values,disabled,revealing) : slotsStage(values,disabled,revealing)}
    <span class="casino-stage-status" role="status">${status}</span>
  </div>`
}
