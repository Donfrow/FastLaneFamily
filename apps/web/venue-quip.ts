import data from './venue-quip-data.json'
import expandedGreetings from './venue-greeting-expansion.json'
import purchaseLines from './venue-purchase-quips.json'
import type {Product} from '../../packages/game-core/inventory.ts'

const greetings:Readonly<Record<string,readonly string[]>> = data.greetings
const expansions:Readonly<Record<string,readonly string[]>> = expandedGreetings
const purchases:Readonly<Record<string,Readonly<Record<string,string>>>> = purchaseLines
const appliances:Readonly<Record<string,string>> = data.clerkApplianceQuips
const foodKinds = ['meal','pantry','cold','treat','vitamin']

function pick(lines:readonly string[]) {
  return lines[Math.floor(Math.random()*lines.length)]
}

export function venueEntryQuip(venue:string,fallback = '',casino?:{compUsed:boolean;buffetPaid?:boolean;buffet:{price:number}}) {
  if (['slum','gated','west-park','river-park'].includes(venue)) return ''
  if (venue === 'casino' && !casino?.buffetPaid) {
    if (casino?.compUsed) return 'Your buffet comp ended when you left. The sliders remember you.'
    if (casino?.buffet.price === 0) return 'The house always wins, but today you do too. Enjoy a complimentary buffet, valued customer. And please, keep gambling.'
  }
  const lines = [...(greetings[venue] ?? []),...(expansions[venue] ?? [])]
  return lines.length ? pick(lines) : fallback
}

export function venuePurchaseLine(venue:string,key:string) {
  const lines = purchases[venue]
  return lines?.[key] ?? lines?.default
}

export function purchaseQuip(venue:string,key:string,item?:Product) {
  const line = venuePurchaseLine(venue,key)
  if (line) return line
  if (!item) return pick(data.clerkPurchaseQuips.general)
  if (item.slot && appliances[item.slot]) return appliances[item.slot]
  const edible = foodKinds.includes(item.kind)
  const category = item.kind === 'appliance' ? 'appliance' : edible && /pet food/i.test(item.category) ? 'petFood'
    : edible && (item.alcohol || item.caffeine || item.dineInTicks) ? 'drink' : edible ? 'food' : 'general'
  return pick(data.clerkPurchaseQuips[category])
}

export function purchaseMessage(message:string,venue:string,key:string) {
  const line = venuePurchaseLine(venue,key)
  return line ? `${message} ${line}` : message
}
