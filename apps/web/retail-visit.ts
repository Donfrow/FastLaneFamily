import {duration,money,type Receipt} from '../../packages/game-core/index.ts'
import type {Product} from '../../packages/game-core/inventory.ts'
import {retailOffers,type RetailPurchaseCommand} from './retail-view.ts'
import type {Player} from './venue-view.ts'

type ResultKind = 'garbage' | 'work' | 'work-for-week'
export type RetailResult = {kind:ResultKind;text:string;detail?:string}

export function newRetailVisit() {
  return {revision:0,purchasedPreview:null as string|null,receipt:'',outcome:undefined as RetailResult|undefined,error:''}
}

export function clearRetailInspection(visit:ReturnType<typeof newRetailVisit>,keepOutcome = false) {
  visit.revision++
  visit.purchasedPreview = null
  visit.error = ''
  if (!keepOutcome) visit.outcome = undefined
}

export function retailCategoryChange(player:Player,previous:string|null,next:string|null,selection:string|null,preview:number) {
  const previousOffers = retailOffers(player,previous)
  const idle = previousOffers[preview % Math.max(previousOffers.length,1)]?.item.id
  const offers = retailOffers(player,next)
  return {
    selection:offers.some(({item})=>item.id === selection) ? selection : null,
    preview:Math.max(0,offers.findIndex(({item})=>item.id === idle)),
  }
}

export function retailResult(kind:ResultKind,receipt:Receipt,spent:number):RetailResult {
  if (kind !== 'garbage') return {kind,text:receipt.message}
  const text = receipt.message.replace(/ (?=Meals this week |\d+[hm](?: \d+m)? carries into next week\.)/g,'\n')
  return {kind,text,detail:spent > 0 ? 'Time spent: '+duration(spent) : undefined}
}

export function focusRetailRow(board:HTMLElement,id:string|null) {
  if (!id) return
  board.querySelector<HTMLButtonElement>(`.venue :is(.retail-item-title,.workplace-role-title)[data-item="${CSS.escape(id)}"]`)
    ?.focus({preventScroll:true})
}

export function focusRetailAction(board:HTMLElement,kind:ResultKind|undefined) {
  if (!kind) return
  const control = board.querySelector<HTMLButtonElement>(`.venue [data-action="${kind}"]:enabled`) ??
    board.querySelector<HTMLButtonElement>('.venue [data-action="close-venue"]')
  control?.focus({preventScroll:true})
}

export function retailReceiptText(receipt:Receipt,command:RetailPurchaseCommand,item:Product|undefined) {
  const {amount,message} = receipt
  if (amount === undefined || !item || command.type !== 'buy' || command.store ||
      command.packSize !== undefined || (command.quantity ?? 1) !== 1) return message
  const price = money(amount)
  if (item.kind === 'cold' || item.kind === 'pantry') {
    const storage = message.match(/(?:Pantry space: (\d+\/\d+)|Food Capacity: (\d+\/\d+))\.(.*)$/)
    if (storage && (item.quantity ?? 1) === 1) {
      const capacity = storage[1] ? `${storage[1]} Pantry space` : `Food Capacity: ${storage[2]}`
      return `Bought 1 week of food of ${item.name} for ${price}. ${capacity}.${storage[3]}`
    }
  }
  const verb = item.kind === 'vitamin' ? 'Took' : item.kind === 'gear' ? 'Bought'
    : item.kind === 'treat' ? item.dineInTicks ? 'Drank' : 'Used' : undefined
  if (verb && [`Bought ${item.name}.`,`Took ${item.name}.`,`Had ${item.name}.`].some(prefix=>message === `${prefix} Paid ${price}.`)) {
    return `${verb} ${item.name} for ${price}.`
  }
  return message
}
