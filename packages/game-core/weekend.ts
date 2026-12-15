import tiers from './weekend-data.json' with {type:'json'}

const options = tiers.flatMap(tier=>tier.rates.map(rate=>({tier,rate})))

export function weekendOutcome(cash:number, random:()=>number) {
  const spendable = Math.max(0,cash-2000)
  const automatic = Math.min(spendable,Math.floor(cash/5))
  const basis = Math.min(cash,50000)
  const affordable = options.filter(({rate})=>Math.floor(basis*rate/100) <= spendable)
  const tier = affordable[Math.floor(random()*affordable.length)]?.tier ?? tiers[0]
  const low = Math.min(Math.floor(basis*tier.rates[0]/100),spendable)
  const high = Math.min(Math.floor(basis*tier.rates.at(-1)!/100),spendable)
  const charge = low + Math.floor(random()*(high-low+1))
  const [title,detail,scene] = charge ? tier.stories[Math.floor(random()*tier.stories.length)] : [
    'The Library Screened a Movie','The projector froze during the chase. Everyone agreed the car was probably fine.',
  ]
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
