import {phoneServiceBlock, type DeliveryOwner} from './delivery.ts'
import {parkHome} from './housing.ts'
import {money} from './currency.ts'
import {repairNotice} from './repair-notice.ts'
import {balancedItemPrice} from './economy.ts'
import {productById} from './inventory.ts'

export const travelModes = {
  walk:{label:'Walk',factor:1},
  bike:{label:'Bike',factor:0.75},
  scooter:{label:'E-scooter',factor:0.60},
  rideshare:{label:'Rideshare',factor:0.45},
  chauffeur:{label:'Chauffeur',factor:0.40},
} as const
export type TravelMode = keyof typeof travelModes
export type RideshareTip = 0|10
export const defaultRideshareTip:RideshareTip = 10
export const untippedPickupChance = 0.75
export const rideshareWaitMinutes = 30
export const isRideshareTip = (value:unknown):value is RideshareTip => value === 0 || value === 10
export type TransportProfile = 'starter'|'wheels'|'career'
export const isTransportProfile = (value:unknown):value is TransportProfile => value === 'starter' || value === 'wheels' || value === 'career'
type PersonalMode = Exclude<TravelMode,'chauffeur'>

const fallbackModes = ['rideshare','scooter','bike','walk'] as const
const presidentJobs = new Set(['bank:president','techno:president','hospital:president','leaky:president'])
const demoScooter = {id:'demo-scooter',name:'E-scooter',breakChance:0,injury:0}
const chauffeurFee = (balanced = false) => balanced ? 35000 : 150000
const chauffeurCostMessage = (price:number) => `You need ${money(price,{grouped:true})} to hire the chauffeur this week.`
const scooterRepairPrice = 2500
const scooterRepairMinutes = 120

type Bicycle = {id:string;name:string;remaining:number;units:number;breakChance:number}
type Scooter = {id:string;name:string;breakChance:number;injury:number;broken?:boolean}

export type TransportState = {
  bike?:Bicycle
  scooter?:Scooter
  demoBike:boolean
  demoScooter:boolean
  demoChauffeur:boolean
  savedMode:PersonalMode
  selectedMode?:TravelMode
  rememberSelection?:boolean
  chauffeurPreference?:'always'|'job'
  paidChauffeurWeek?:number
  activeDistance:number
  riddenBike?:string
  riddenScooter?:string
  wearPreparedWeek:number
  renewalPreparedWeek:number
}

export type TransportOwner = DeliveryOwner & {
  transport?:TransportState
  job?:string
  health:number
  lastingDamage?:number
}

type ModeOwner = Pick<TransportOwner,'transport'|'job'|'location'|'home'|'delivery'|'cash'|'minutes'>
type TransportItem = {id:string;name:string;bikeUnits?:number;bikeBreakChance?:number;scooterBreakChance?:number;scooterInjury?:number}

type TransportOptions = {
  balanced?:boolean
  allowStarterRideshare?:boolean
  jobChauffeur?:boolean
  pendingScooter?:boolean
  allowBikeIncident?:boolean
  price?:(baseCents:number)=>number
}

export type TransportAction =
  | {type:'setTravelMode';mode:TravelMode;remember?:boolean}
  | {type:'choosePhoneTravelMode';mode:TravelMode}
  | {type:'rememberPhoneTravelMode';remember:boolean}
  | {type:'hireChauffeur';remember?:boolean}
  | {type:'repairScooter'}
  | {type:'repairBike'}

type Outcome = {message:string;amount?:number;minutes?:number;injury?:number;headline?:string}
type Result = ({ok:true} & Outcome) | {ok:false;reason:string}

export function isTravelMode(value:unknown):value is TravelMode {
  return typeof value === 'string' && Object.hasOwn(travelModes,value)
}

export function initialTransport(profile:TransportProfile='starter'):TransportState {
  return {demoBike:profile === 'wheels',demoScooter:profile === 'wheels',demoChauffeur:profile === 'career',
    savedMode:'walk',activeDistance:0,wearPreparedWeek:0,renewalPreparedWeek:0}
}

function vehicleState(owner:TransportOwner) {
  return owner.transport ??= initialTransport()
}

export function ownedTransportScooter(state:TransportState|undefined) {
  return state?.scooter ?? (state?.demoScooter ? demoScooter : undefined)
}

export function hasComplimentaryChauffeur(owner:ModeOwner, options:TransportOptions = {}) {
  return Boolean(owner.transport?.demoChauffeur || options.jobChauffeur || (owner.job && presidentJobs.has(owner.job)))
}

export function chauffeurActive(owner:ModeOwner, week:number, options:TransportOptions = {}) {
  return owner.transport?.paidChauffeurWeek === week || hasComplimentaryChauffeur(owner,options)
}

function savedTravelChoice(state:TransportState|undefined):TravelMode {
  if (state?.chauffeurPreference) return 'chauffeur'
  return state?.savedMode ?? 'walk'
}

export function preferredTravelMode(state:TransportState|undefined):TravelMode {
  return state?.selectedMode ?? savedTravelChoice(state)
}

export function travelModeBlock(owner:ModeOwner, mode:TravelMode, week:number, options:TransportOptions = {}):string|undefined {
  if (!isTravelMode(mode)) return 'Travel mode unavailable.'
  const state = owner.transport
  if (mode === 'bike' && !state?.demoBike && !state?.bike?.remaining) {
    return state?.bike && options.balanced ? 'Repair your bike from the travel menu.' : 'Buy a bike at Wallymart or Bulkco.'
  }
  if (mode === 'scooter') {
    const scooter = ownedTransportScooter(state)
    if (!scooter) return 'Buy an e-scooter at Wallymart, Discount Dave\u2019s, or Bulkco.'
    if ('broken' in scooter && scooter.broken) return 'Repair your e-scooter from the travel menu.'
    if (owner.location === parkHome) return 'E-scooters are unavailable in West End Park.'
  }
  if (mode === 'rideshare') {
    if (owner.location === parkHome) return 'Rideshare is unavailable at West End Park.'
    if (options.allowStarterRideshare && !owner.delivery?.hadService && (!owner.delivery?.phone || owner.delivery.phone.itemId === 'basic-phone')) return
    return phoneServiceBlock(owner,{smart:true})
  }
  if (mode === 'chauffeur' && !chauffeurActive(owner,week,options)) {
    const price = chauffeurFee(options.balanced)
    if (owner.cash < price) return chauffeurCostMessage(price)
    return 'Hire a chauffeur in the Travel app.'
  }
}

export function travelModeRules(mode:TravelMode, price?:(baseCents:number)=>number,balanced = false,tip?:RideshareTip) {
  return {
    factor:balanced && mode === 'chauffeur' ? 0.35 : travelModes[mode].factor,
    fare:mode === 'rideshare' ? (distance:number) => {
      const cents = Math.round((4 + distance) * 100)
      const fare = price?.(cents) ?? cents
      return fare + Math.round(fare * (tip ?? 0) / 100)
    } : undefined,
  }
}

export function resolveTravelMode(owner:ModeOwner, requested:TravelMode, week:number, options:TransportOptions = {},
  fareForMode:((mode:TravelMode)=>number) = () => 0) {
  const blocked = travelModeBlock(owner,requested,week,options)
  if (requested === 'chauffeur' && blocked) {
    const mode = fallbackModes.find(mode => !travelModeBlock(owner,mode,week,options) && fareForMode(mode) <= owner.cash)
    if (mode) return {mode,fallback:true}
  }
  return {mode:requested,blocked,fallback:false}
}

export function currentTravelMode(owner:ModeOwner, week:number, options:TransportOptions = {}) {
  const requested = preferredTravelMode(owner.transport)
  if (requested === 'chauffeur') return resolveTravelMode(owner,requested,week,options).mode
  const choices = [requested,owner.transport?.savedMode,'scooter','bike','walk'] as const
  return choices.find(mode => mode && !travelModeBlock(owner,mode,week,options)) ?? 'walk'
}

function repairQuote(owner:ModeOwner, mode:'bike'|'scooter',options:TransportOptions) {
  const scooter = owner.transport?.scooter
  const bike = owner.transport?.bike
  const vehicle = mode === 'bike' ? bike : scooter
  const needsRepair = mode === 'bike' ? options.balanced && bike?.remaining === 0 : scooter?.broken
  const name = mode === 'bike' ? 'bike' : 'e-scooter'
  const item = vehicle && productById(vehicle.id)
  const replacement = item && balancedItemPrice(item.id,item.price)
  const price = options.balanced && replacement !== undefined
    ? Math.round((options.price?.(replacement) ?? replacement)*0.15)
    : scooterRepairPrice
  const blocked = !needsRepair ? `Your ${name} does not need repair.`
    : owner.cash < price ? `You need ${money(price)} for the repair.`
    : owner.minutes < scooterRepairMinutes ? 'You need two hours left this week.' : undefined
  return {itemId:vehicle?.id,price,minutes:scooterRepairMinutes,blocked}
}

export function scooterRepairQuote(owner:ModeOwner,options:TransportOptions = {}) {
  return repairQuote(owner,'scooter',options)
}

export function chauffeurQuote(owner:ModeOwner, week:number, options:TransportOptions = {}) {
  const complimentary = hasComplimentaryChauffeur(owner,options)
  const active = chauffeurActive(owner,week,options)
  const price = active ? 0 : chauffeurFee(options.balanced)
  const blocked = owner.cash < price ? chauffeurCostMessage(price) : undefined
  return {complimentary,active,price,blocked}
}

function hireChauffeur(owner:TransportOwner, week:number, options:TransportOptions) {
  const quote = chauffeurQuote(owner,week,options)
  if (quote.blocked) return {blocked:quote.blocked,amount:0}
  if (quote.price) {
    owner.cash -= quote.price
    vehicleState(owner).paidChauffeurWeek = week
  }
  return {amount:quote.price}
}

function selectMode(state:TransportState, mode:TravelMode, remember:boolean) {
  delete state.rememberSelection
  state.selectedMode = mode
  if (remember) {
    state.chauffeurPreference = mode === 'chauffeur' ? 'always' : undefined
    if (mode !== 'chauffeur') state.savedMode = mode
    return
  }
  if (mode === 'chauffeur' && state.chauffeurPreference === 'always') {
    delete state.chauffeurPreference
  } else if (mode !== 'chauffeur' && mode === state.savedMode) {
    state.savedMode = 'walk'
    delete state.chauffeurPreference
  }
}

export function finishPhoneTravelSelection(state:TransportState|undefined) {
  if (!state || state.rememberSelection === undefined || !state.selectedMode) return
  const mode = state.selectedMode
  if (state.rememberSelection) {
    state.chauffeurPreference = mode === 'chauffeur' ? 'always' : undefined
    if (mode !== 'chauffeur') state.savedMode = mode
  } else if (mode === savedTravelChoice(state)) {
    delete state.chauffeurPreference
    if (mode !== 'chauffeur') state.savedMode = 'walk'
  }
  delete state.selectedMode
  delete state.rememberSelection
}

function choosePhoneTravelMode(owner:TransportOwner,mode:TravelMode,week:number,options:TransportOptions):Result {
  const payment = mode === 'chauffeur' ? hireChauffeur(owner,week,options)
    : {blocked:travelModeBlock(owner,mode,week,options),amount:0}
  if (payment.blocked) return {ok:false,reason:payment.blocked}
  const state = vehicleState(owner)
  if (mode !== preferredTravelMode(state)) {
    finishPhoneTravelSelection(state)
    state.selectedMode = mode
    state.rememberSelection = true
  }
  return {ok:true,amount:payment.amount,
    message:payment.amount ? 'Hired the chauffeur for this week.' : 'Travel mode set to ' + travelModes[mode].label + '.'}
}

export function runTransportAction(owner:TransportOwner, action:TransportAction, week:number,
  options:TransportOptions = {}):Result {
  if (action.type === 'choosePhoneTravelMode') return choosePhoneTravelMode(owner,action.mode,week,options)
  if (action.type === 'rememberPhoneTravelMode') {
    const state = vehicleState(owner)
    state.selectedMode = preferredTravelMode(state)
    state.rememberSelection = action.remember
    return {ok:true,message:'Travel preference updated.'}
  }
  if (action.type === 'repairScooter' || action.type === 'repairBike') {
    const bike = action.type === 'repairBike'
    const quote = repairQuote(owner,bike ? 'bike' : 'scooter',options)
    if (quote.blocked) return {ok:false,reason:quote.blocked}
    const vehicle = bike ? owner.transport?.bike : owner.transport?.scooter
    if (!vehicle) return {ok:false,reason:'Your vehicle is unavailable.'}
    owner.cash -= quote.price
    owner.minutes -= quote.minutes
    if ('remaining' in vehicle) vehicle.remaining = vehicle.units
    else vehicle.broken = false
    return {ok:true,amount:quote.price,minutes:quote.minutes,message:'Repaired ' + vehicle.name + '.'}
  }
  if (action.type !== 'setTravelMode' && action.type !== 'hireChauffeur') return {ok:false,reason:'Travel action unavailable.'}
  const mode = action.type === 'hireChauffeur' ? 'chauffeur' : action.mode
  if (mode === 'chauffeur') {
    const result = hireChauffeur(owner,week,options)
    if (result.blocked) return {ok:false,reason:result.blocked}
    selectMode(vehicleState(owner),mode,action.remember ?? true)
    return {ok:true,amount:result.amount,message:result.amount ? 'Hired the chauffeur for this week.' : 'Chauffeur is ready.'}
  }
  const blocked = travelModeBlock(owner,mode,week,options)
  if (blocked) return {ok:false,reason:blocked}
  selectMode(vehicleState(owner),mode,action.remember ?? true)
  return {ok:true,message:'Travel mode set to ' + travelModes[mode].label + '.'}
}

export function transportPurchaseBlock(owner:ModeOwner, item:TransportItem, options:TransportOptions = {}) {
  const state = owner.transport
  if (item.scooterBreakChance && (ownedTransportScooter(state) || options.pendingScooter)) return 'You already own or ordered an e-scooter.'
  if (item.id === 'bike' && state?.demoBike) return 'You already own a bike.'
  if (item.bikeUnits && state?.bike?.id === item.id) return 'You already own this bike set.'
}

export function equipTransportPurchase(owner:TransportOwner, item:TransportItem) {
  if (!item.bikeUnits && !item.scooterBreakChance) return
  const state = vehicleState(owner)
  let mode:PersonalMode
  if (item.scooterBreakChance) {
    state.scooter = {id:item.id,name:item.name,breakChance:item.scooterBreakChance,injury:item.scooterInjury ?? 0}
    mode = 'scooter'
  } else {
    const units = item.bikeUnits ?? 1
    state.bike = {id:item.id,name:item.name,remaining:units,units,breakChance:item.bikeBreakChance ?? 0}
    if ((preferredTravelMode(state) === 'scooter' || state.savedMode === 'scooter') && ownedTransportScooter(state)) return
    mode = 'bike'
  }
  state.savedMode = mode
  delete state.chauffeurPreference
  delete state.selectedMode
  delete state.rememberSelection
  return mode
}

export function recordTransportTrip(owner:TransportOwner, mode:TravelMode, distance:number) {
  if (!(distance > 1e-8) || (mode !== 'walk' && mode !== 'bike' && mode !== 'scooter')) return
  const state = vehicleState(owner)
  if (mode === 'walk' || mode === 'bike') state.activeDistance += distance
  if (mode === 'bike') state.riddenBike = state.bike?.id
  if (mode === 'scooter') state.riddenScooter = state.scooter?.id
}

export function settleTransportHealth(owner:TransportOwner) {
  const state = owner.transport
  const bonus = Math.min(2,(state?.activeDistance ?? 0) / 20)
  if (state) state.activeDistance = 0
  if (!bonus) return 0
  const before = owner.health
  owner.health = Math.max(0,Math.min(100 - (owner.lastingDamage ?? 0),owner.health + bonus))
  return Math.max(0,owner.health - before)
}

export function prepareTransportWeek(owner:TransportOwner, week:number, random:()=>number,
  options:TransportOptions = {}):Outcome[] {
  const state = vehicleState(owner)
  if (state.wearPreparedWeek >= week) return []
  state.wearPreparedWeek = week
  if (state.rememberSelection === undefined) delete state.selectedMode
  const results:Outcome[] = []
  const bike = state.bike
  if (options.allowBikeIncident !== false && bike && state.riddenBike === bike.id && bike.breakChance &&
      random() < bike.breakChance) {
    bike.remaining--
    if (bike.remaining > 0) {
      results.push({message:'A bike broke. You switched to a spare.',headline:'Bike Trouble Reported'})
    } else {
      const price = options.balanced ? repairQuote(owner,'bike',options).price : options.price?.(2500) ?? 2500
      const amount = Math.min(owner.cash,price)
      owner.cash -= amount
      bike.remaining = bike.units
      results.push({amount,message:repairNotice('Your bike set broke.',amount),headline:'Bike Trouble Reported'})
    }
  }
  const scooter = state.scooter
  if (scooter && state.riddenScooter === scooter.id && !scooter.broken && random() < scooter.breakChance) {
    const amount = Math.min(owner.cash,repairQuote(owner,'scooter',options).price)
    owner.cash -= amount
    const before = owner.health
    owner.health = Math.max(0,Math.min(100 - (owner.lastingDamage ?? 0),owner.health - scooter.injury))
    const injury = scooter.injury ? before - owner.health : undefined
    results.push({amount,injury,message:repairNotice(scooter.name + ' broke.',amount)})
  }
  delete state.riddenBike
  delete state.riddenScooter
  return results
}

export function renewTransportWeek(owner:TransportOwner, week:number, options:TransportOptions = {}):
  {unavailable:true}|{amount:number;message:string}|undefined {
  const state = vehicleState(owner)
  if (state.renewalPreparedWeek >= week) return
  state.renewalPreparedWeek = week
  if (!state.chauffeurPreference) return
  const result = hireChauffeur(owner,week,options)
  if (result.blocked) return {unavailable:true}
  if (result.amount) return {amount:result.amount,message:'Renewed chauffeur service for this week.'}
}

export function loseParkTransport(owner:TransportOwner, stolen:()=>boolean) {
  const state = owner.transport
  const losses:{id:string;name:string}[] = []
  if (owner.home !== parkHome || !state) return losses
  if (state.scooter && stolen()) {
    losses.push({id:state.scooter.id,name:state.scooter.name})
    delete state.scooter
  }
  if (state.demoBike && stolen()) {
    state.demoBike = false
    losses.push({id:'demo-bike',name:'Bike'})
  }
  if (state.demoScooter && stolen()) {
    state.demoScooter = false
    losses.push({id:'demo-scooter',name:demoScooter.name})
  }
  const bike = state.bike
  if (bike) {
    const available = bike.remaining
    for (let index=0; index < available; index++) {
      if (stolen()) {
        losses.push({id:bike.id,name:bike.name})
        bike.remaining--
      }
    }
    if (available > 0 && !bike.remaining) delete state.bike
  }
  return losses
}

export function transportProjection(owner:ModeOwner, week:number, options:TransportOptions = {}) {
  const transport = owner.transport
  const scooter = ownedTransportScooter(transport)
  const chauffeur = chauffeurQuote(owner,week,options)
  const preferred = preferredTravelMode(transport)
  const mode = currentTravelMode(owner,week,options)
  return {
    preferred,mode,rememberSelection:transport?.rememberSelection ?? true,fallback:preferred === 'chauffeur' && !chauffeur.active,
    modes:(Object.keys(travelModes) as TravelMode[]).map(mode => ({
      mode,label:travelModes[mode].label,factor:travelModeRules(mode,undefined,options.balanced).factor,
      blocked:travelModeBlock(owner,mode,week,options),
    })),
    bike:transport?.bike ? {...transport.bike} : transport?.demoBike ? {id:'demo-bike',name:'Bike',remaining:1,units:1} : undefined,
    scooter:scooter && {...scooter},repair:scooterRepairQuote(owner,options),bikeRepair:repairQuote(owner,'bike',options),
    chauffeur:{...chauffeur,remember:transport?.chauffeurPreference === 'always',renewalWeek:transport?.paidChauffeurWeek},
  }
}

