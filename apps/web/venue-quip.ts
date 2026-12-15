import data from './venue-quip-data.json'
import type {Product} from '../../packages/game-core/inventory.ts'

const greetings:Readonly<Record<string,readonly string[]>> = data.greetings
const appliances:Readonly<Record<string,string>> = data.clerkApplianceQuips
const foodKinds = ['meal','pantry','cold','treat','vitamin']

function pick(lines:readonly string[]) {
  return lines[Math.floor(Math.random()*lines.length)]
}

export function venueEntryQuip(venue:string,fallback:string,casino?:{compUsed:boolean;buffet:{price:number}}) {
  if (venue === 'dollar' || venue === 'news') return greetings[venue][0]
  if (venue === 'casino' && casino?.compUsed) return 'Your buffet comp ended when you left. The sliders remember you.'
  if (venue === 'casino' && casino?.buffet.price === 0) return 'The house always wins, but today you do too. Enjoy a complimentary buffet, valued customer. And please, keep gambling.'
  return greetings[venue]?.length ? pick(greetings[venue]) : fallback
}

export function purchaseQuip(item?:Product) {
  if (!item) return pick(data.clerkPurchaseQuips.general)
  if (item.slot && appliances[item.slot]) return appliances[item.slot]
  const edible = foodKinds.includes(item.kind)
  const category = item.kind === 'appliance' ? 'appliance' : edible && /pet food/i.test(item.category) ? 'petFood'
    : edible && (item.alcohol || item.caffeine || item.dineInTicks) ? 'drink' : edible ? 'food' : 'general'
  return pick(data.clerkPurchaseQuips[category])
}
