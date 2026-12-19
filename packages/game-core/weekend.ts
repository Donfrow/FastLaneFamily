import weekendData from './weekend-data.json' with {type:'json'}
import possessionStories from './weekend-possession-data.json' with {type:'json'}
import {phoneServiceBlock,type DeliveryOwner} from './delivery.ts'
import {housingPowered} from './housing.ts'
import {inventoryFor} from './inventory.ts'
import {travelModeBlock,type TransportState} from './travel-modes.ts'

const {paidTiers,freeStories} = weekendData

const options = paidTiers.flatMap(tier=>tier.rates.map(rate=>({tier,rate})))
const possessionStoryChance = 0.25
type Possession = keyof typeof possessionStories

export function weekendPossessions(owner:DeliveryOwner & {transport?:TransportState},week:number):Possession[] {
  const working = inventoryFor(owner).appliances.filter(copy=>!copy.condition || copy.condition === 'working')
  const possessions:Possession[] = []
  if (working.some(copy=>copy.item.id === 'best-laptop')) possessions.push('laptop')
  if (owner.delivery?.phone.itemId === 'fewster-smart' && !phoneServiceBlock(owner,{smart:true,allowPark:true})) {
    possessions.push('smartphone')
  }
  if (housingPowered(owner.home) && working.some(copy=>copy.item.slot === 'tv')) possessions.push('tv')
  if ((owner.transport?.bike?.remaining ?? 0) > 0) possessions.push('bike')
  if (owner.transport?.scooter && !travelModeBlock(owner,'scooter',week)) possessions.push('scooter')
  return possessions
}

export function weekendOutcome(cash:number, random:()=>number, possessions:readonly Possession[] = [],repairReserve?:number) {
  const balanced = repairReserve !== undefined
  const spendable = Math.max(0,cash-(balanced ? 0 : 2000))
  const automatic = Math.min(Math.max(0,cash-Math.max(2000,repairReserve ?? 0)),Math.floor(cash/5))
  const basis = balanced ? 25000 : Math.min(cash,50000)
  const affordable = options.filter(({rate})=>Math.floor(basis*rate/100) <= spendable)
  const tier = affordable[Math.floor(random()*affordable.length)]?.tier ?? paidTiers[0]
  const low = Math.min(Math.floor(basis*tier.rates[0]/100),spendable)
  const high = Math.min(Math.floor(basis*tier.rates.at(-1)!/100),spendable)
  const charge = low + Math.floor(random()*(high-low+1))
  const stories = charge ? tier.stories : freeStories
  let story = stories[Math.floor(random()*stories.length)]
  if (charge && possessions.length) {
    const draw = random()
    if (draw < possessionStoryChance) {
      const eligible = possessions.flatMap(possession=>possessionStories[possession])
      story = eligible[Math.floor(draw/possessionStoryChance*eligible.length)]
    }
  }
  const [title,detail,scene] = story
  return {title,detail,scene,charge,remainingBudget:Math.max(0,automatic-charge)}
}

export function weekendRandom(seed:number,week:number,seat:number) {
  let sequence = 0
  return () => {
    const key = seed ^ Math.imul(week,0x9e3779b1) ^ Math.imul(seat,0x119de1f3) ^ Math.imul(++sequence,0x45d9f3b)
    const mixed = Math.imul(key ^ (key >>> 16),0x45d9f3b)
    return ((mixed ^ (mixed >>> 16)) >>> 0)/4294967296
  }
}
