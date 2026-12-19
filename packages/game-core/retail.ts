import costumeData from './retail-data.json' with {type:'json'}
import {housingPowered} from './housing.ts'
import {spendActionTime,type TimeLoss} from './action-time.ts'

export type RetailItem = {
  id:string; name:string; kind:string; price:number; category?:string; description?:string; artPath?:string
  health?:number; happiness?:number; healthExposure?:number; alcohol?:boolean; extraMeal?:boolean
  caffeine?:boolean; nextWeekTicks?:number; timePenaltyReason?:string; relief?:number
  subject?:string; fixedPrice?:boolean; dineInTicks?:number; bulkPantry?:boolean
  stackable?:boolean; wearWeeks?:number; maxJobTier?:number; costumeBonus?:number
  use?:'computer-game'|'treadmill'|string; bikeUnits?:number; scooterBreakChance?:number
}

const standardClothes = [
  {id:'threads-casual',name:'Casual Clothes',wearWeeks:6,maxJobTier:3},
  {id:'threads-dress',name:'Dress Clothes',wearWeeks:7,maxJobTier:6},
  {id:'threads-business',name:'Business Suit',wearWeeks:9,maxJobTier:10},
]
const costumes = costumeData as (RetailItem & {kind:'gear';category:string;description:string;diet:number;happiness:number;costumeBonus:number})[]
const costumeById = new Map(costumes.map(item => [item.id,item]))
export const costumeByKey = (key:string) => costumeById.get(key)

type WeeklyRetail = {
  doses:Record<string,number>
  alcoholDoses:number
  extraMeal:boolean
  penalties:Record<string,number>
  coffeeCups:number
  coffeeActions:number
  studyMinutesSaved:number
  newspaperRead:boolean
  usedGear:string[]
  benefits?:Partial<Record<BenefitKind,number>>
  treatHappiness?:number
}

type LotteryBatch = {dueWeek:number;count:number;cost:number}

export type RetailState = {
  gear:Record<string,number>
  clothes:Record<string,number[]>
  books:string[]
  weekly:WeeklyRetail
  coffeeTolerance:number
  coffeeStreak:number
  costumeChoice?:string
  lastPreparedWeek:number
  lastSettledWeek:number
  clothesFreeWeek?:number
  lottery?:LotteryBatch
}

export type RetailOwner = {
  retail?:RetailState
  minutes:number
  cash:number
  health:number
  happiness:number
  home:string
  location:string
  actionCarryover?:number
  carryoverSources?:TimeLoss[]
  lastingDamage?:number
}

type RetailOptions = {
  price?:(base:number)=>number
  workingComputer?:boolean
  ownsScooter?:boolean
  pendingScooter?:boolean
  demoBike?:boolean
  vendorBlock?:string
  balanced?:boolean
}

type RetailResult =
  | {ok:false;reason:string}
  | {ok:true;amount:number;minutes:number;message:string;newspaper?:boolean;gear?:RetailItem;studied?:string}

const baseBookMinutes = 120
const bookDiscountMinutes = 60
const lotteryRolls = 100000
const lotteryPackPrice = 10000
const lotteryTiers = [
  {prize:1000,rolls:20000},{prize:2500,rolls:12000},{prize:5000,rolls:7000},{prize:10000,rolls:8000},
  {prize:25000,rolls:2500},{prize:50000,rolls:800},{prize:100000,rolls:190},{prize:250000,rolls:9},
  {prize:1000000,rolls:1},
]

function weeklyRetail():WeeklyRetail {
  return {doses:{},alcoholDoses:0,extraMeal:false,penalties:{},coffeeCups:0,coffeeActions:0,studyMinutesSaved:0,
    newspaperRead:false,usedGear:[]}
}

export function initialRetail(startingClothes=true):RetailState {
  return {gear:{},clothes:startingClothes ? {'threads-casual':[6]} : {},books:[],weekly:weeklyRetail(),
    coffeeTolerance:0,coffeeStreak:0,lastPreparedWeek:0,lastSettledWeek:0}
}

function retailState(owner:RetailOwner) {
  return owner.retail ??= initialRetail()
}

function draw(seed:number,week:number,seatId:number,index:number) {
  let bits = seed ^ Math.imul(week,0x9e3779b1) ^ Math.imul(seatId,0x85ebca6b) ^ Math.imul(index+1,0xc2b2ae35)
  bits = Math.imul(bits ^ (bits >>> 16),0x7feb352d)
  bits = Math.imul(bits ^ (bits >>> 15),0x846ca68b)
  return ((bits ^ (bits >>> 16)) >>> 0) / 0x100000000
}

export function selectThreadsCostumes(previous:readonly RetailItem[], random:()=>number) {
  const count = random() < 0.5 ? 2 : 3
  const available = [...costumes]
  const stock = Array.from({length:count},() => available.splice(Math.floor(random() * available.length),1)[0])
  if (previous.length === count && stock.every(item => previous.some(old => old.id === item.id))) {
    stock[count-1] = costumes.find(item => !previous.some(old => old.id === item.id))!
  }
  return stock
}

export function threadsCostumes(seed:number,seatId:number,week:number) {
  let stock:typeof costumes = []
  for (let current = 1; current <= week; current++) {
    let index = 0
    stock = selectThreadsCostumes(stock,() => draw(seed,current,seatId,index++))
  }
  return stock
}

export function availableRetailCatalog<T extends RetailItem>(base:readonly T[], venue:string, seed:number, seatId:number, week:number) {
  return venue === 'threads' ? [...base,...threadsCostumes(seed,seatId,week)] : [...base]
}

export function selectedCostume(state:RetailState|undefined) {
  if (!state || state.costumeChoice === 'none') return undefined
  const owned = costumes.filter(item => (state.gear[item.id] ?? 0) > 0)
  return owned.find(item => item.id === state.costumeChoice) ||
    owned.reduce<typeof costumes[number]|undefined>((best,item) => !best || item.costumeBonus > best.costumeBonus ? item : best,undefined)
}

export function chooseCostume(state:RetailState, itemId:string) {
  if (itemId !== 'auto' && itemId !== 'none' && (!costumeById.has(itemId) || !state.gear[itemId])) return false
  state.costumeChoice = itemId
  return true
}

export function activeWorkClothes(state:RetailState|undefined) {
  return standardClothes.findLast(item => state?.clothes[item.id]?.length)
}

export function hasRetailWorkAttire(state:RetailState|undefined, job:{tier:number;venue:string}) {
  return (job.venue === 'bare' && !!selectedCostume(state)) || (activeWorkClothes(state)?.maxJobTier ?? 0) >= job.tier
}

export function retailClothesProjection(state:RetailState|undefined) {
  return standardClothes.map(item => ({...item,copies:[...(state?.clothes[item.id] ?? [])],
    active:activeWorkClothes(state)?.id === item.id}))
}

export function loseParkRetail(owner:RetailOwner, product:(id:string)=>RetailItem|undefined, stolen:()=>boolean) {
  const state = owner.retail
  const losses:string[] = []
  if (!state) return losses
  for (const outfit of standardClothes) {
    const copies = state.clothes[outfit.id] ?? []
    state.clothes[outfit.id] = copies.filter(()=>{
      if (!stolen()) return true
      losses.push(outfit.name)
      return false
    })
  }
  for (const [key,count] of Object.entries(state.gear)) {
    const item = product(key) ?? costumeByKey(key)
    if (!item || item.bikeUnits || item.scooterBreakChance) continue
    let left = count
    for (let index=0;index<count;index++) {
      if (!stolen()) continue
      left--
      losses.push(item.name)
    }
    if (left) state.gear[key] = left
    else {
      delete state.gear[key]
      if (state.costumeChoice === key) state.costumeChoice = 'auto'
    }
  }
  return losses
}

export function beginRetailWeek(state:RetailState, week:number) {
  if (state.lastPreparedWeek >= week) return []
  state.lastPreparedWeek = week
  state.weekly = weeklyRetail()
  if (week <= 1) return []
  const active = activeWorkClothes(state)
  if (!active) return []
  const copies = state.clothes[active.id]
  const notes:string[] = []
  copies[0]--
  if (copies[0] <= 0) {
    copies.shift()
    if (!copies.length) delete state.clothes[active.id]
    notes.push(active.name + ' wore out.')
  }
  const current = activeWorkClothes(state)
  if (current && state.clothes[current.id][0] === 1) notes.push('This is the last usable week for ' + current.name + '.')
  return notes
}

export function trackClothesFreeTurn(state:RetailState, week:number) {
  if (activeWorkClothes(state)) {
    delete state.clothesFreeWeek
    return false
  }
  const consecutive = state.clothesFreeWeek === week - 1
  state.clothesFreeWeek = week
  return consecutive
}

function healthCap(owner:Pick<RetailOwner,'lastingDamage'>) {
  return Math.max(0,100 - (owner.lastingDamage ?? 0))
}

function clampHealth(owner:Pick<RetailOwner,'lastingDamage'>, value:number) {
  return Math.max(0,Math.min(healthCap(owner),value))
}

export function vitaminHealth(owner:Pick<RetailOwner,'health'|'lastingDamage'>,item:Pick<RetailItem,'relief'>) {
  return clampHealth(owner,owner.health+(item.relief ?? 0))
}

function addHappiness(owner:RetailOwner, amount:number) {
  owner.happiness = Math.max(0,Math.min(100,owner.happiness + amount))
}

function addStats(owner:RetailOwner, item:RetailItem, quantity=1) {
  owner.health = clampHealth(owner,owner.health + (item.health ?? 0) * quantity)
  addHappiness(owner,(item.happiness ?? 0) * quantity)
}

export function nextItemHealth(owner:RetailOwner, item:RetailItem) {
  const weekly = owner.retail?.weekly
  const dose = item.alcohol ? (weekly?.alcoholDoses ?? 0) + 1 : (weekly?.doses[item.id] ?? 0) + 1
  const exposure = item.alcohol ? (dose <= 2 ? 0 : Math.min(9,dose-1)) :
    Math.round((item.healthExposure ?? 0) * 100) + Math.min(6,Math.max(0,dose-2))
  const damage = item.alcohol ? exposure : owner.health * Math.min(100,exposure) / 100
  return clampHealth(owner,owner.health - damage + (item.health ?? 0))
}

function projectedCoffeeTolerance(state:RetailState) {
  return Math.min(5,state.coffeeTolerance+Number(state.coffeeStreak >= 2))
}

export function activateRetailCoffee(state:RetailState) {
  if (!state.weekly.coffeeCups && state.coffeeStreak >= 2) state.coffeeTolerance = projectedCoffeeTolerance(state)
  state.weekly.coffeeCups++
  state.weekly.coffeeActions = 0
}

const benefitLimits = {treat:3,vitamin:2,entertainment:2} as const
type BenefitKind = keyof typeof benefitLimits

function benefitKind(item:RetailItem):BenefitKind|undefined {
  if (item.kind === 'treat' || item.kind === 'vitamin') return item.kind
  if (item.kind === 'gear' && !item.use && !item.wearWeeks && ((item.happiness ?? 0) > 0 || (item.health ?? 0) > 0)) {
    return 'entertainment'
  }
}

export function retailBenefitBlock(owner:Pick<RetailOwner,'retail'>, item:RetailItem, balanced = false) {
  if (!balanced) return
  const benefit = benefitKind(item)
  if (!benefit) return
  const weekly = owner.retail?.weekly
  if ((weekly?.benefits?.[benefit] ?? 0) >= benefitLimits[benefit]) {
    return 'Weekly '+benefit+' limit reached.'
  }
}

function recordBenefit(weekly:WeeklyRetail, benefit:BenefitKind, quantity = 1) {
  const benefits = weekly.benefits ??= {}
  benefits[benefit] = (benefits[benefit] ?? 0) + quantity
}

export function consumeRetailItem(owner:RetailOwner, item:RetailItem, balanced = false) {
  if (retailBenefitBlock(owner,item,balanced)) return
  const state = retailState(owner)
  const {weekly} = state
  owner.health = nextItemHealth(owner,item)
  if (item.alcohol) weekly.alcoholDoses++
  else weekly.doses[item.id] = (weekly.doses[item.id] ?? 0) + 1
  if (item.extraMeal) weekly.extraMeal = true
  if (item.nextWeekTicks) {
    const reason = item.caffeine ? 'due to a caffeine crash from the coffee you drank' :
      item.timePenaltyReason ?? 'due to the ' + item.name + ' you consumed last week'
    weekly.penalties[reason] = Math.max(weekly.penalties[reason] ?? 0,item.nextWeekTicks * 30)
  }
  const happiness = item.happiness ?? 0
  if (balanced && item.kind === 'treat') {
    recordBenefit(weekly,'treat')
    const available = Math.max(0,12-(weekly.treatHappiness ?? 0))
    const gain = Math.min(happiness,available)
    weekly.treatHappiness = (weekly.treatHappiness ?? 0) + Math.max(0,gain)
    addHappiness(owner,gain)
  } else addHappiness(owner,happiness)
  if (item.caffeine) activateRetailCoffee(state)
}

export function noteRetailMeal(owner:RetailOwner, item:Pick<RetailItem,'caffeine'>) {
  if (item.caffeine) activateRetailCoffee(retailState(owner))
}

export function weeklyMealsRequired(state:RetailState|undefined) {
  return state?.weekly.extraMeal ? 2 : 1
}

export function retailDietResult(owner:Pick<RetailOwner,'retail'|'lastingDamage'|'health'>, meals:readonly number[]) {
  const missed = Math.max(0,weeklyMealsRequired(owner.retail) - meals.length)
  const points = meals.reduce((total,meal) => total + meal,0)
  const applied = missed ? Math.min(points,-8) : points
  return {missed,health:clampHealth(owner,owner.health + applied),dietPoints:applied,penaltyMinutes:missed ? 360 : 0}
}

export function coffeeBoostMinutes(cups:number, actions:number, tolerance:number) {
  const strengths = [3,2,1]
  const steps = [90,60,30,15]
  const base = steps[Math.min(actions,steps.length - 1)]
  const strength = strengths[cups - 1] ?? 0
  return Math.floor(Math.max(5,base - tolerance*5) * strength / strengths[0])
}

export function coffeeStudyProjection(state:RetailState|undefined) {
  const cups = state?.weekly.coffeeCups ?? 0
  const tolerance = !state ? 0 : cups ? state.coffeeTolerance : projectedCoffeeTolerance(state)
  return {cups,nextCupMinutes:coffeeBoostMinutes(cups+1,0,tolerance),refreshedMinutes:coffeeBoostMinutes(cups,0,tolerance)}
}

export function retailStudyQuote(state:RetailState|undefined, baseMinutes:number, subject?:string) {
  const bookMinutes = subject && state?.books.includes(subject) ? bookDiscountMinutes : 0
  const discounted = Math.max(0,baseMinutes - bookMinutes)
  const coffee = state?.weekly
  const coffeeMinutes = coffee ? Math.min(discounted / 2,
    coffeeBoostMinutes(coffee.coffeeCups,coffee.coffeeActions,state.coffeeTolerance)) : 0
  return {minutes:discounted - coffeeMinutes,bookMinutes,coffeeMinutes}
}

export function commitRetailStudy(state:RetailState|undefined, quote:{coffeeMinutes:number}) {
  if (!state?.weekly.coffeeCups) return
  state.weekly.coffeeActions++
  state.weekly.studyMinutesSaved += quote.coffeeMinutes
}

export function settleRetailWeek(state:RetailState|undefined, week:number) {
  if (!state || state.lastSettledWeek >= week) return
  state.lastSettledWeek = week
  if (state.weekly.coffeeCups) state.coffeeStreak++
  else {
    state.coffeeStreak = 0
    state.coffeeTolerance = Math.max(0,state.coffeeTolerance-1)
  }
}

export function isRetailKind(kind:string) {
  return kind === 'gear' || kind === 'treat' || kind === 'vitamin' || kind === 'book' || kind === 'lotto' || kind === 'newspaper'
}

export function retailQuote(owner:RetailOwner, item:RetailItem, quantity=1, options:RetailOptions = {}) {
  const wallet = owner.retail
  const book = item.kind === 'book' ? retailStudyQuote(wallet,baseBookMinutes) : undefined
  const minutes = book?.minutes ?? (item.dineInTicks ?? 0) * 30
  const single = item.bulkPantry || ['meal','phone','newspaper'].includes(item.kind) || item.dineInTicks ||
    (item.kind === 'gear' && !item.stackable)
  const validQuantity = Number.isSafeInteger(quantity) && quantity > 0 && (quantity === 1 || !single)
  const base = item.kind === 'lotto' ? lotteryPackPrice : item.price
  const raw = validQuantity ? base * quantity : 0
  const amount = item.fixedPrice || item.kind === 'lotto' ? raw : options.price?.(raw) ?? raw
  const owned = (wallet?.gear[item.id] ?? 0) > 0
  const clothes = (wallet?.clothes[item.id]?.length ?? 0) > 0
  let blocked = options.vendorBlock || retailBenefitBlock(owner,item,options.balanced)
  if (!validQuantity || !Number.isSafeInteger(amount) || amount < 0) blocked ||= 'Choose a valid item quantity.'
  else if (item.scooterBreakChance && (options.ownsScooter || options.pendingScooter)) blocked ||= 'You already own or ordered an e-scooter.'
  else if (item.kind === 'gear' && !item.stackable &&
      ((owned || (item.id === 'bike' && options.demoBike)) || (clothes && owner.location !== 'threads'))) blocked ||= 'Already owned.'
  else if (item.kind === 'book' && (!item.subject || wallet?.books.includes(item.subject))) blocked ||= 'Already studied.'
  else if (item.kind === 'newspaper' && wallet?.weekly.newspaperRead) blocked ||= 'Already read this week\u2019s issue.'
  else if (amount > owner.cash) blocked ||= 'Not enough cash for this purchase.'
  else if (minutes > 0 && owner.minutes <= 0) blocked ||= 'No time left this week.'
  return {amount,minutes,quantity,book,blocked}
}

export function runRetailPurchase(owner:RetailOwner, item:RetailItem, week:number, quantity=1, options:RetailOptions = {}):RetailResult {
  if (!isRetailKind(item.kind)) return {ok:false,reason:'Use the applicable purchase action for this item.'}
  const quote = retailQuote(owner,item,quantity,options)
  if (quote.blocked) return {ok:false,reason:quote.blocked}
  if (item.kind === 'lotto' && owner.retail?.lottery && owner.retail.lottery.dueWeek <= week) {
    return {ok:false,reason:'Resolve last week\u2019s lottery first.'}
  }
  const state = retailState(owner)
  owner.cash -= quote.amount
  const timeReason = item.kind === 'book' ? 'due to last week’s study session' : 'due to last week’s order of ' + item.name
  spendActionTime(owner,quote.minutes,timeReason)
  const receipt = {ok:true as const,amount:quote.amount,minutes:quote.minutes,message:'Bought ' + item.name + '.'}
  if (item.kind === 'treat') {
    consumeRetailItem(owner,item,options.balanced)
    return {...receipt,message:'Had ' + item.name + '.'}
  }
  if (item.kind === 'vitamin') {
    if (options.balanced) recordBenefit(state.weekly,'vitamin')
    owner.health = vitaminHealth(owner,item)
    return {...receipt,message:'Took ' + item.name + '.'}
  }
  if (item.kind === 'book' && item.subject && quote.book) {
    state.books.push(item.subject)
    addStats(owner,item)
    commitRetailStudy(state,quote.book)
    return {...receipt,studied:item.subject,message:'Studied ' + item.subject + '.'}
  }
  if (item.kind === 'newspaper') {
    state.weekly.newspaperRead = true
    return {...receipt,newspaper:true}
  }
  if (item.kind === 'lotto') {
    const pending = state.lottery ??= {dueWeek:week+1,count:0,cost:0}
    pending.count += quantity
    pending.cost += quote.amount
    return {...receipt,message:receipt.message + ' Results arrive in Week ' + pending.dueWeek + '.'}
  }
  receiveRetailGear(owner,item,quantity,options.balanced)
  return {...receipt,gear:item}
}

export function receiveRetailGear(owner:RetailOwner,item:RetailItem,quantity=1,balanced = false) {
  const state = retailState(owner)
  if (item.wearWeeks) {
    (state.clothes[item.id] ??= []).push(item.wearWeeks)
    delete state.clothesFreeWeek
  } else {
    state.gear[item.id] = (state.gear[item.id] ?? 0) + quantity
    if (!item.use) {
      const benefit = balanced ? benefitKind(item) : undefined
      const allowed = benefit ? Math.min(quantity,Math.max(0,benefitLimits[benefit]-(state.weekly.benefits?.[benefit] ?? 0))) : quantity
      if (benefit) recordBenefit(state.weekly,benefit,allowed)
      addStats(owner,item,allowed)
    }
  }
}

function gearBenefitKey(item:RetailItem, balanced = false) {
  return balanced && item.use === 'computer-game' ? 'computer-game' : item.id
}

export function retailGearUseQuote(owner:RetailOwner, item:RetailItem, options:RetailOptions = {}) {
  const minutes = item.use === 'treadmill' ? 120 : 0
  let blocked:string|undefined
  if (!item.use || !owner.retail?.gear[item.id]) blocked = 'This item is unavailable.'
  else if (owner.location !== owner.home) blocked = 'Use this item at home.'
  else if (owner.retail.weekly.usedGear.includes(gearBenefitKey(item,options.balanced))) blocked = 'Already used this week.'
  else if (!housingPowered(owner.home)) blocked = 'There is no power at West End Park.'
  else if (item.use === 'computer-game' && !options.workingComputer) blocked = 'Needs a working computer.'
  else if (minutes && owner.minutes <= 0) blocked = 'No time left this week.'
  return {minutes,blocked}
}

export function useRetailGear(owner:RetailOwner, item:RetailItem, options:RetailOptions = {}):RetailResult {
  const {minutes,blocked} = retailGearUseQuote(owner,item,options)
  if (blocked) return {ok:false,reason:blocked}
  retailState(owner).weekly.usedGear.push(gearBenefitKey(item,options.balanced))
  spendActionTime(owner,minutes,'due to last week’s treadmill workout')
  if (item.use === 'treadmill') owner.health = clampHealth(owner,owner.health + 4)
  else addStats(owner,item)
  return {ok:true,amount:0,minutes,message:'Used ' + item.name + '.'}
}

export function rollRetailLottery(random:()=>number) {
  let roll = Math.floor(random() * lotteryRolls)
  for (const {prize,rolls} of lotteryTiers) {
    if (roll < rolls) return prize
    roll -= rolls
  }
  return 0
}

export function resolveRetailLottery(owner:RetailOwner, week:number, random:()=>number) {
  const state = owner.retail
  const batch = state?.lottery
  if (!state || !batch || batch.dueWeek > week) return undefined
  delete state.lottery
  let prize = 0
  for (let pack = 0; pack < batch.count; pack++) prize += rollRetailLottery(random)
  owner.cash += prize
  return {...batch,prize}
}

export const retailLotteryOdds = {
  price:lotteryPackPrice,
  draws:lotteryRolls,
  wins:lotteryTiers.reduce((sum,tier) => sum + tier.rolls,0),
  profit:lotteryTiers.filter(tier => tier.prize > lotteryPackPrice).reduce((sum,tier) => sum + tier.rolls,0),
  expectedGross:lotteryTiers.reduce((sum,tier) => sum + tier.prize * tier.rolls,0) / lotteryRolls,
}

