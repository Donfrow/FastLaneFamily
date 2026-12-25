import source from './town-data.json' with { type: 'json' }
import {gridRoads} from './grid.ts'
import {canCook, catalog, foodProjection, hasHomeComputer, inventoryFor, isGroceryPack, isShopQuantity, loseParkBelongings, pantryCapacity, prepareInventory, productById,quickGroceryPackSizes,
  repairAppliance, selectBreakdown, settleApplianceRepair, shopQuantityLimit, storageOf, storageUsed, storeAppliance, storeFood, storePurchasedAppliances,
  trimColdStock, useStock, type GroceryPack, type Inventory, type Product} from './inventory.ts'
import {activateLease, homeComfort, housingFor, housingProjection, initialHousing, isApartment, noteParkTheft, parkHome, parkMugging,
  payRentArrears, prepayRent, scheduleLease, settleHousing, type Apartment, type Housing} from './housing.ts'
import {hasEducationRequirements, hasPointGate, isJob, jobHazardNote, jobList, jobs, officeCareerPlan, officeDecision, officeMinutes, officeOffer, unemployed, workInjury, type CareerTime, type WorkEntry} from './career.ts'
import {courseOffer, educationScore, educationView, initialEducation, isStudyPercent, studyLevel, type Education} from './education.ts'
import {bankProjection, bankValue, loanOffer, newBankAccount, prepareBankAccount, prepareBankIncident, prepareQuotes,
  runBankAction, settleBankLoan, type BankAccount, type BankAction, type BankIncident, type ExchangeQuotes} from './banking.ts'
import {money} from './currency.ts'
import {balancedHourly, balancedProduct, type EconomyVersion} from './economy.ts'
import {applyActionCarryover,spendActionTime,workShiftMinutes,type TimeLoss} from './action-time.ts'
import {garbageProfile, resolveGarbage} from './garbage.ts'
import {initialPawnMarket, pawnProjection, preparePawnWeek, runPawnAction, type PawnAction, type PawnMarket, type PawnWallet} from './pawn.ts'
import {deliveryProjection, hasPendingScooter, loseParkPhones, phonePossessionValue, phoneRoundEvent, phoneServiceBlock, prepareDeliveryArrivals, prepareRecurringFood, runDeliveryAction,
  type DeliveryAction, type DeliveryEvent, type DeliveryWallet} from './delivery.ts'
import {buffetMeal, leaveCasino, serviceResult, servicesProjection, type CasinoLedger, type Consultation, type FilmAttendance, type ServiceAction} from './services.ts'
import {holdRedirect, resolveRedirect, routeFromAnchor, tripProgress, tripRevision, tripSettlement, travelFare, travelMinutes, type RedirectableTrip} from './travel-redirect.ts'
import {currentRoadClosures, exchangeEventAdjustment, marketPrice, newspaperHeadline, playerEventEffects, prepareEventWeek, scandalOpening, venueEventBlock,
  type RoundEvents} from './events.ts'
import {availableRetailCatalog, beginRetailWeek, chooseCostume, coffeeStudyProjection, commitRetailStudy, consumeRetailItem, costumeByKey, hasRetailWorkAttire,
  nextItemHealth,
  initialRetail, isRetailKind, loseParkRetail, noteRetailMeal, receiveRetailGear, resolveRetailLottery, retailClothesProjection, retailDietResult,
  retailGearUseQuote, retailQuote, retailStudyQuote, runRetailPurchase, selectedCostume, settleRetailWeek, useRetailGear,
  trackClothesFreeTurn, weeklyMealsRequired, type RetailState} from './retail.ts'
import {defaultRideshareTip, equipTransportPurchase, finishPhoneTravelSelection, initialTransport, isRideshareTip, isTravelMode, loseParkTransport, prepareTransportWeek, recordTransportTrip,
  renewTransportWeek, resolveTravelMode, runTransportAction, settleTransportHealth, transportProjection, transportPurchaseBlock,
  rideshareWaitMinutes, travelModeRules, untippedPickupChance, type RideshareTip, type TransportAction, type TransportProfile, type TransportState, type TravelMode} from './travel-modes.ts'
import {weekendOutcome, weekendPossessions, weekendRandom} from './weekend.ts'
import {beginJobAttendance, cancelHiringAtVenue, expireHiringOffers, hiringRules, hiringProjection, onlineAccess, prepareSeniorHiring, reviewHiringWeek,
  reviewJobAttendance, runHiringAction, scarceSeniorJob, type HiringAction, type HiringChannel, type HiringEnvironment, type HiringOutcome, type HiringState,
  type SeniorHiringReservations} from './hiring.ts'
import {clubFatigueMinutes, clubHiringBlock, clubHiringQuote, clubJob, clubProjection, leaveClub, runClubAction,
  type ClubAction, type ClubState} from './club.ts'
import {applyNewsPublication, collectNewsNotices, eventNewsIncident, initialNewsDesk, newsHiringRetry, newsProjection,
  noteNewsHardship, resolveHardshipFollowUp, resolveNewsWeek, runNewsAction, type NewsAction, type NewsDesk, type NewsEnvironment, type NewsWallet, type Penalty} from './news.ts'
import {nextRoutineJobOpening, prepareHiringMarket, routineJobOpen, type HiringMarket} from './hiring-market.ts'
export {type TravelMode} from './travel-modes.ts'

export const districts = source.districts
export const locations = source.locations
export const roads = source.roads
export const locationById = new Map(locations.map(location => [location.id, location]))
export const HALF_HOUR = 30
export const START_MINUTES = 60 * 60
export const TRAVEL_MS_PER_MINUTE = 7
export {money} from './currency.ts'
export function duration(minutes: number) {
  const hours = Math.floor(minutes / 60)
  const rest = Math.round(minutes % 60)
  return [hours ? hours + 'h' : '', rest ? rest + 'm' : ''].filter(Boolean).join(' ') || '0h'
}

export {catalog} from './inventory.ts'
export {jobs, officeMinutes} from './career.ts'
export {studyPercents} from './education.ts'
export const hasGarbage = (venue:string) => locationById.has(venue)
export {garbageProfile}
type Mode = 'local' | 'simultaneous' | 'turn-based'
const weeklyNoticeKinds = ['food','housing','bank','pawn','repair','delivery','retail',
  'weekend','cbc','health','rent','hours','employment','chauffeur','lottery'] as const
export type WeeklyNoticeKind = typeof weeklyNoticeKinds[number]
export const isWeeklyNoticeKind = (value:unknown):value is WeeklyNoticeKind =>
  weeklyNoticeKinds.some(kind => kind === value)
export type OpeningProfile = 'guided' | 'classic' | 'fresh'
export type InitialScene = keyof typeof source.scenes
export const newMatchOpening = {
  startingCash:200000, home:'slum', seed:42, openingProfile:'fresh', initialScene:'clear', cbcPenalty:'standard',
} as const
export const isOpeningProfile = (value:unknown):value is OpeningProfile => value === 'guided' || value === 'classic' || value === 'fresh'
export const isInitialScene = (value:unknown):value is InitialScene => typeof value === 'string' && Object.hasOwn(source.scenes,value)
export type Targets = { money: number; comfort: number; education: number; career: number }
export const defaultTargets:Readonly<Targets> = {money:60, comfort:60, education:12, career:40}
export const isTargets = (value:unknown):value is Targets => Boolean(value && typeof value === 'object' &&
  Object.keys(value).length === Object.keys(defaultTargets).length &&
  Object.keys(defaultTargets).every(key=>{
    const option = (value as Targets)[key as keyof Targets]
    return Number.isInteger(option) && option >= 1 && option <= 100
  }))
export const portraits: readonly {id:string; name:string; sprite:string}[] = [
  {id:'brent', name:'Brent', sprite:'brent-illustrated.png'},
  {id:'brad', name:'Brad', sprite:'brad-illustrated.png'},
  {id:'cali', name:'Cali', sprite:'cali-illustrated.png'},
  {id:'blue-hoodie', name:'Colton', sprite:'blue-hoodie-illustrated.png'},
  {id:'lei', name:'Lei', sprite:'lei-illustrated.png'},
  {id:'grandma', name:'Grandma', sprite:'grandma-illustrated.png'},
  {id:'mason', name:'Mason', sprite:'mason-illustrated.png'},
  {id:'beanie', name:'White Guy', sprite:'white-guy-illustrated.png'},
  {id:'cap', name:'Black Guy', sprite:'black-guy-illustrated.png'},
  {id:'curls', name:'White Lady', sprite:'white-lady-illustrated.png'},
  {id:'braids', name:'Black Lady', sprite:'black-lady-illustrated.png'},
  {id:'crop', name:'Asian Guy', sprite:'asian-guy-illustrated.png'},
  {id:'bob', name:'Asian Lady', sprite:'asian-lady-illustrated.png'},
  {id:'yullia', name:'Yullia', sprite:'yullia-illustrated.png'},
  {id:'konstantine', name:'Konstantine', sprite:'konstantine-illustrated.png'},
]
const portraitIds = new Set(portraits.map(({id}) => id))
export const isPortrait = (id: unknown): id is string => typeof id === 'string' && portraitIds.has(id)
export const portraitForSeat = (id: number) => portraits[(id - 1) % portraits.length]?.id ?? portraits[0].id
type SeatPhase = 'waiting' | 'playing' | 'finished' | 'retired' | 'removed'
type Trip = RedirectableTrip<TravelMode>
type FoodQuantity = {name:string; quantity:number}
type CourseProgress = {subject:string; progress:number; levels:number}
type Ledger = {purchases:number; fares:number; wages:number; minutesWorked:number; meals:number[];
  foodPurchases?:number; shoppingPurchases?:number; phoneSpending?:number; chauffeurFees?:number; rideshareFares?:number;
  pawnAdvances?:number; pawnSales?:number; pawnRedemptions?:number; familyGift?:number; recoveryAid?:number; laundryCash?:number; bankIncident?:BankIncident;
  cbcDonations?:number;
  arrearsPaid?:number; prepaid?:number; leasePaid?:number; tuition?:number; savingsInterest?:number; loanInterest?:number;
  deliveryRefunds?:number; foodDeliveryRefunds?:number; packageDeliveryRefunds?:number; failedMealDeliveries?:number;
  booksStudied?:string[]; coursesStudied?:Record<string,CourseProgress>; bookMinutesSaved?:number;
  filmsWatched?:FilmAttendance[]; foodDiscarded?:Record<string,FoodQuantity>; foodSpoiled?:FoodQuantity[];
  doctorTreatment?:{paid:number;restored:number;clearedDamage:number};
  workInjuries?:{job:string; message:string; healthLost:number}[];
  casino?:CasinoLedger; weekendSpending?:number; tips?:number; muggingLosses?:number; prizes?:number}
type Recap = Omit<Ledger, 'meals'> & {week:number; meals:number; cash:number; health:number;
  mealsRequired?:number; endedAt?:string; endedByTravel?:true; endedEnRouteTo?:string; healthBeforeSettlement?:number; mealHealthChange?:number;
  foodStorage?:{coldUsed:number; coldCapacity:number; pantryUsed:number; pantryCapacity:number};
  housing?:{rentDue:number; rentPaid:number; arrears?:number; arrearsPaid:number; prepaid:number; leasePaid:number; evicted:boolean};
  bank?:{loanPaid:number; remainingDue:number; message:string}; caffeineMinutesSaved?:number;
  clubWork?:{roles:Record<string,number>; tips:number; fatigueMinutes:number; dismissals:string[]}}
type EmploymentNotice = {job?:string; kind:HiringOutcome['status']|'opening'|'attendance-warning'|'dismissed'|'closure'|'message';
  message:string; worked?:number; required?:number; reviewWeek?:number}
type Seat = {
  id: number
  name: string
  portrait?: string
  home: string
  location: string
  phase: SeatPhase
  cash: number
  minutes: number
  health: number
  happiness: number
  startedWeek: number
  startedWeekWithTime?: boolean
  timeExhaustedWeek?: number
  startPending?: boolean
  weeklyNoticesClosed?: boolean
  dismissedWeeklyNotices?: Partial<Record<WeeklyNoticeKind,true>>
  nextPenalty: number
  nextTimeLosses?: TimeLoss[]
  turnStartHours?: {losses:TimeLoss[]; carryover:number}
  target: Targets
  job: string
  contractedHourly?: number
  tier?: number
  version: number
  randomDraw: number
  pantry?: Product[]
  inventory?: Inventory
  housing?: Housing
  education?: Education
  careerPlanJob?: string
  workHistory?: WorkEntry[]
  actionCarryover?: number
  carryoverSources?: TimeLoss[]
  bank?: BankAccount
  pawn?: PawnWallet
  delivery?: DeliveryWallet
  deliveryNotices?: DeliveryEvent[]
  eventNotices?: string[]
  freshReturn?: boolean
  pendingLaundryCash?: number
  pendingPhoneRepairCost?: number
  pendingBikeRepairCost?: number
  dismissedWeek?: number
  retail?: RetailState
  retailNotices?: string[]
  recoveryHardshipTurns?: number
  recoveryAidCount?: number
  cbcNotices?: ReturnType<typeof collectNewsNotices>
  lastingDamage?: number
  transport?: TransportState
  chauffeurUnavailable?: boolean
  weekend?: ReturnType<typeof weekendOutcome>
  lotteryResult?: ReturnType<typeof resolveRetailLottery>
  hiring?: HiringState
  hiredWeek?: number
  hiringNotices?: (EmploymentNotice|string)[]
  employmentNotices?: EmploymentNotice[]
  club?: ClubState
  newsDesk?: NewsWallet
  ledger: Ledger
  recap?: Recap
  trip?: Trip
  lastWorkedVenue?: string // Legacy saves may still carry the last shift location.
}
type TownView = {grid?:boolean; closed: string[]; news: {title:string; info:string} | null; vacancy: {version:number; available:boolean};
  exchange?:ExchangeQuotes; warehouseClosed?:boolean; marketPercent?:number; protest?:{venue?:string;road?:string}; parkOccupied?:boolean}
type Town = TownView & {events?:RoundEvents}
export type Match = {
  schemaVersion: 1
  economyVersion?: EconomyVersion
  marketWages?: boolean
  seed: number
  mode: Mode
  advancedFood?: boolean
  studyPercent?: number
  careerTime?: CareerTime
  starterRideshare?: boolean
  openingProfile?: OpeningProfile
  cbcPenalty?: Penalty
  careerVersions?: Record<string,number>
  careerLocks?: Record<string,number>
  hireSerials?: Record<string,number>
  seniorReservations?: SeniorHiringReservations
  newsDesk?: NewsDesk
  emergencyOpenings?: Record<string,{relatedJobs:string[];through:number}>
  hiringMarket?: HiringMarket
  pawnMarket?: PawnMarket
  week: number
  phase: 'handoff' | 'briefing' | 'active' | 'continuation' | 'over'
  active: number
  seats: Seat[]
  town: Town
  winners: number[]
  continuation?: number[]
  receipts: Record<string, {key:string; receipt:Receipt}>
}
export type Command = {
  id: string
  week: number
  seat: number
} & (
  | {type:'ready' | 'acknowledgeWeek' | 'work' | 'workForWeek' | 'garbage' | 'relax' | 'relaxForWeek' | 'closeVenue' | 'endWeek'}
  | {type:'chooseContinuation'; enabled:boolean; victory:number}
  | {type:'dismissWeeklyNotice'; notice:WeeklyNoticeKind}
  | {type:'travel'; destination:string; mode:TravelMode; quoteVersion:number; rideshareTip?:RideshareTip}
  | {type:'finishTravel' | 'interruptTravel'; tripId:string; routeRevision?:number}
  | {type:'reviewRedirect' | 'redirectTravel'; destination:string; tripId:string; routeRevision:number}
  | {type:'confirmRedirect' | 'cancelRedirect' | 'expireRedirect'; holdId:string; tripId:string; routeRevision:number}
  | {type:'buy'; item:string; quoteVersion:number; store?:boolean; packSize?:GroceryPack; quantity?:number}
  | {type:'eatStock' | 'discardStock'; entry:number}
  | {type:'setAutoEat' | 'setBetterJobAlerts'; enabled:boolean}
  | {type:'scheduleLease'; home:Apartment; quoteVersion:number}
  | {type:'prepayRent'; quoteVersion:number; remote?:boolean}
  | {type:'payRentArrears'; amount?:number; quoteVersion:number}
  | {type:'claimJob'; vacancyVersion:number}
  | {type:'studyCourse'; course:string; quoteVersion:number}
  | {type:'setStudyPercent'; percent:number; quoteVersion:number}
  | {type:'careerPlan'; job:string|null; quoteVersion:number; channel?:Exclude<HiringChannel,'office'>}
  | {type:'applyJob'; job:string; vacancyVersion:number; quoteVersion:number}
  | (BankAction & {quoteVersion:number})
  | (PawnAction & {quoteVersion:number})
  | {type:'repairAppliance'; copy:number; quoteVersion:number}
  | (DeliveryAction & {quoteVersion:number})
  | (ServiceAction & {quoteVersion:number})
  | {type:'useGear' | 'chooseCostume'; item:string; quoteVersion:number}
  | (TransportAction & {quoteVersion:number})
  | (HiringAction & {quoteVersion:number})
  | (ClubAction & {quoteVersion:number})
  | (NewsAction & {quoteVersion:number})
)
export type Receipt = {ok:boolean; message:string; amount?:number; arrived?:string; settled?:boolean; exhausted?:boolean; hired?:boolean; raised?:boolean;
  art?:string; payout?:number; casinoValues?:number[]|string[]; refund?:number; consultation?:Consultation;
  newsSpeech?:string; buffetHappinessGain?:number; rideshareMissed?:boolean;
  newspaper?:{week:number; headline:string}}

function ledger(): Ledger {
  return {purchases:0, fares:0, wages:0, minutesWorked:0, meals:[]}
}

function roundTown(week:number, seed:number, previous?:Town, vacancyAvailable = true, guided = true, initialScene?:InitialScene, grid = previous?.grid):Town {
  const events = prepareEventWeek(seed,week,previous?.events,{grid,initialScene,forceRoad:guided && seed === 42 && week === 2 ? 'protest' : undefined})
  return {
    ...(grid ? {grid:true} : {}),
    closed:events.closed, news:events.briefing, warehouseClosed:events.warehouseClosed, marketPercent:events.market?.percent, events,
    vacancy:{version:(previous?.vacancy.version ?? 0) + 1, available:vacancyAvailable},
    exchange:prepareQuotes(seed,week,previous?.exchange,venue=>exchangeEventAdjustment(events,venue)),
  }
}

export function createMatch(options: {names:string[]; mode:Mode; seed?:number; startingCash?:number; home?:string; targets?:Targets[]; portraits?:string[];
  advancedFood?:boolean; studyPercent?:number; careerTime?:CareerTime; transportProfile?:TransportProfile; starterRideshare?:boolean;
  openingProfile?:OpeningProfile; initialScene?:InitialScene; cbcPenalty?:Penalty; economyVersion?:EconomyVersion; grid?:boolean; marketWages?:boolean}) {
  const {names, mode, seed=42, startingCash=200000, home='slum', targets=[], portraits:choices=[],
    advancedFood=false, studyPercent=100, careerTime='fast', transportProfile='starter', starterRideshare=true,
    openingProfile='guided',initialScene='clear',cbcPenalty='standard'} = options
  if (names.length < 1 || names.length > 6) throw new RangeError('Choose one to six seats.')
  const pawnMarket = initialPawnMarket()
  const guided = openingProfile === 'guided'
  const classic = openingProfile === 'classic'
  const state: Match = {
    schemaVersion:1,
    ...(options.marketWages ? {marketWages:true} : {}),
    ...(options.economyVersion ? {economyVersion:options.economyVersion} : {}),
    seed,
    mode,
    advancedFood,
    studyPercent,
    careerTime,
    starterRideshare:!classic && starterRideshare,
    openingProfile,
    cbcPenalty,
    pawnMarket,
    week:1,
    phase:mode === 'local' ? 'handoff' : 'briefing',
    active:1,
    seats:names.map((name, index) => ({
      id:index + 1, name:name.trim().slice(0,24) || `Player ${index + 1}`, home, location:home,
      portrait:isPortrait(choices[index]) ? choices[index] : portraitForSeat(index + 1),
      phase:'waiting', cash:startingCash, minutes:START_MINUTES, health:100, happiness:25,
      startedWeek:0, nextPenalty:0, target:{...(targets[index] ?? defaultTargets)}, job:guided ? 'poutine:crew' : unemployed,
      hiredWeek:guided ? 1 : undefined,
      version:0, randomDraw:0, inventory:inventoryFor({home}), housing:initialHousing(home,1,options.economyVersion === 2),
      education:initialEducation(), workHistory:[], bank:newBankAccount(), retail:initialRetail(), transport:initialTransport(transportProfile), ledger:ledger(),
    })),
    town:roundTown(1,seed,undefined,true,guided,initialScene,options.grid),
    winners:[],
    receipts:{},
  }
  if (state.marketWages && guided) {
    for (const seat of state.seats) seat.contractedHourly = jobForMatch(state,jobs[seat.job]).hourly
  }
  preparePawnWeek(pawnMarket,state.seats,1,seed,pawnRates(state))
  updateHiringMarket(state)
  return state
}

function balancedMatch(match:Match) {
  return match.economyVersion === 2
}

function jobForMatch(match:Match, job:typeof jobs[string]) {
  const hourly = balancedMatch(match) ? balancedHourly(job.tier,job.hourly) : job.hourly
  return {...job,hourly:match.marketWages ? marketPrice(hourly,match.town.events?.market) : hourly}
}

// Market changes affect new offers. Existing contracts change only at hire or on request.
function heldJob(match:Match,seat:Seat) {
  const job = jobForMatch(match,jobs[seat.job])
  return match.marketWages && seat.contractedHourly !== undefined ? {...job,hourly:seat.contractedHourly} : job
}

function itemForMatch(match:Match, item:Product):Product {
  return balancedMatch(match) ? balancedProduct(item) : item
}

function matchCatalog(match:Match,seat:Seat) {
  return availableRetailCatalog(catalog(seat.location),seat.location,match.seed,seat.id,match.week)
    .map(item => itemForMatch(match,item))
}

function startTime(seat:Seat) {
  const queued = seat.nextTimeLosses ?? []
  const unrecorded = seat.nextPenalty - queued.reduce((total,loss)=>total+loss.minutes,0)
  const deductions = [...queued]
  // Saves from before time-loss notices stored just the total penalty.
  if (unrecorded > 0) deductions.unshift({reason:'due to earlier time penalties',minutes:unrecorded})
  let remaining = START_MINUTES
  const losses:TimeLoss[] = []
  for (const {reason,minutes} of deductions) {
    const applied = Math.min(minutes,remaining)
    if (applied > 0) losses.push({reason,minutes:applied})
    remaining -= applied
  }
  seat.minutes = remaining
  losses.push(...applyActionCarryover(seat))
  const carryover = seat.actionCarryover ?? 0
  seat.turnStartHours = losses.length || carryover ? {losses,carryover} : undefined
  seat.nextPenalty = 0
  seat.nextTimeLosses = undefined
}

function hiringNotice({job,status,message}:HiringOutcome):EmploymentNotice {
  return {job,kind:status === 'watched' ? 'opening' : status,message}
}

function startSeat(match: Match, seat: Seat) {
  if (seat.startedWeek === match.week || !inPlay(seat) || seat.phase === 'finished') return
  if (balancedMatch(match)) seat.housing ??= initialHousing(seat.home,match.week,true)
  const freshReturn = seat.freshReturn
  if (freshReturn) {
    delete seat.freshReturn
    seat.housing = initialHousing(seat.home,match.week,balancedMatch(match))
  }
  finishPhoneTravelSelection(seat.transport)
  seat.startedWeek = match.week
  seat.phase = 'playing'
  seat.startPending = match.openingProfile === 'classic' && match.week > 1 ? true : undefined
  seat.weeklyNoticesClosed = false
  seat.dismissedWeeklyNotices = undefined
  seat.location = seat.home
  startTime(seat)
  seat.ledger = ledger()
  if (seat.pendingLaundryCash) {
    seat.ledger.laundryCash = seat.pendingLaundryCash
    delete seat.pendingLaundryCash
  }
  if (seat.pendingPhoneRepairCost) {
    recordPurchaseSpend(seat,seat.pendingPhoneRepairCost,'phoneSpending')
    delete seat.pendingPhoneRepairCost
  }
  if (seat.pendingBikeRepairCost) {
    recordPurchaseSpend(seat,seat.pendingBikeRepairCost,'shoppingPurchases')
    delete seat.pendingBikeRepairCost
  }
  const retail = seat.retail ??= initialRetail()
  seat.retailNotices = [...(seat.eventNotices ?? []),...beginRetailWeek(retail,match.week)]
  seat.employmentNotices = (seat.hiringNotices ?? []).map(notice=>typeof notice === 'string' ? {kind:'message',message:notice} : notice)
  seat.hiringNotices = []
  const possessions = match.week > 1 ? weekendPossessions(seat,match.week) : undefined
  const deliverySettings = deliveryOptions(match,seat)
  seat.deliveryNotices = prepareDeliveryArrivals(seat,match.week,{...deliverySettings,
    receiveAppliance:(item,source) => storeAppliance(seat,item,source,deliverySettings.price),
    receiveGear:item=>{
      const transportBlock = transportPurchaseBlock(seat,item,{...transportOptions(match,seat),pendingScooter:false})
      if (transportBlock) return transportBlock
      receiveRetailGear(seat,item,1,balancedMatch(match))
      equipTransportPurchase(seat,item)
      return 'Added to My Belongings.'
    }})
  for (const event of seat.deliveryNotices) recordDelivery(match,seat,event,event.kind === 'phone')
  const decisions = reviewHiringWeek(seat,match.week,hiringEnvironment(match),match.seniorReservations)
  seat.employmentNotices.push(...decisions.map(hiringNotice))
  const lottery = resolveRetailLottery(seat,match.week,() => chance(match,seat))
  seat.lotteryResult = lottery?.prize ? lottery : undefined
  if (lottery?.prize) seat.ledger.prizes = lottery.prize
  else if (lottery) {
    const packs = lottery.count === 1 ? 'pack' : 'packs'
    seat.retailNotices.push(`Lottery payout ${money(lottery.prize)}. You spent ${money(lottery.cost)} on ${lottery.count} ${packs}.`)
  }
  const banking = prepareBankAccount(seat.bank ??= newBankAccount(),match.week,match.town.events?.market)
  seat.ledger.savingsInterest = banking.savingsInterest
  seat.ledger.loanInterest = banking.loanInterest
  if (banking.incident) seat.ledger.bankIncident = banking.incident
  if (match.week > 1 && !freshReturn) {
    const repairReserve = balancedMatch(match) ? automaticRepairReserve(match,seat) : undefined
    const outcome = weekendOutcome(seat.cash,weekendRandom(match.seed,match.week,seat.id),possessions,repairReserve)
    seat.weekend = outcome
    seat.cash -= outcome.charge
    seat.ledger.weekendSpending = outcome.charge
    recordPurchaseSpend(seat,settleApplianceRepair(seat,match.week),'shoppingPurchases')
  }
  trimColdStock(seat)
  const {spoiled} = inventoryFor(seat)
  if (spoiled.length) seat.ledger.foodSpoiled = spoiled.map(loss => ({...loss}))
  const foodDeliveries = prepareRecurringFood(seat,match.week,deliverySettings)
  seat.deliveryNotices.push(...foodDeliveries)
  for (const event of foodDeliveries) recordDelivery(match,seat,event)
  const backlash = resolveHardshipFollowUp(seat,match.week,jobs[seat.job]?.tier ?? 1,
    weekendRandom(match.seed ^ 0x48415244,match.week,seat.id),newsPricing(match))
  if (backlash) (seat.turnStartHours ??= {losses:[],carryover:0}).losses.push(backlash)
  seat.startedWeekWithTime = seat.minutes > 0
  seat.cbcNotices = collectNewsNotices(seat,match.week)
  if (seat.cbcNotices.some(notice => notice.hardshipFollowUp)) seat.startPending = true
  const donations = seat.cbcNotices.find(notice => notice.donation)?.amount
  if (donations) seat.ledger.cbcDonations = donations
  const hire = renewTransportWeek(seat,match.week,transportOptions(match,seat))
  seat.chauffeurUnavailable = hire && 'unavailable' in hire ? true : undefined
  if (hire && 'amount' in hire) {
    seat.retailNotices.push(hire.message)
    recordChauffeurFee(seat,hire.amount)
  }
  creditRecoveryAid(match,seat,retail)
  seat.lastWorkedVenue = undefined
  seat.version++
}

export function beginWeek(state: Match) {
  if (state.mode === 'local' || state.phase !== 'briefing') return state
  const next = structuredClone(state)
  next.phase = 'active'
  if (next.mode === 'turn-based') startSeat(next, next.seats[next.active - 1])
  else for (const seat of next.seats) startSeat(next, seat)
  return next
}

function openingHeadlineUpdates(state:Match, opener:Seat|undefined) {
  const {news,events} = state.town
  const headline = news ?? events?.news ?? (events?.roadScene && events.roadScene !== 'clear')
  return Boolean(state.week > 1 && headline && opener?.phase === 'playing' &&
    opener.startedWeek === state.week && !opener.weeklyNoticesClosed)
}

export function projectPublic(state: Match) {
  const {events,...town} = state.town
  const opener = state.seats.find(inPlay)
  const closed = currentRoadClosures(town.closed,events?.workplaceProtest,town.grid)
  const scene = events?.roadScene ?? 'clear'
  const workplace = events?.workplaceProtest
  const protest = workplace ? {...workplace,road:workplace.road ? currentRoadClosures([workplace.road],workplace,town.grid)[0] : undefined}
    : (scene === 'clear' ? undefined : {
    road: town.grid && scene === 'protest' ? closed.find(road => !source.scenes.picket.closed.includes(road))
      : source.scenes[scene].closed.find(road => closed.includes(road)),
  })
  const publicTown:TownView = {
    ...town,closed,protest,parkOccupied:state.seats.some(seat=>inPlay(seat) && seat.home === parkHome),
    vacancy:{...town.vacancy,available:availableJob(state,'dollar:stock')},
  }
  return {
    week:state.week,
    phase:state.phase,
    advancedFood:state.advancedFood ?? false,
    active:state.mode === 'simultaneous' ? null : state.active,
    town:structuredClone(publicTown),
    openingUpdatesPending:state.phase === 'handoff' || state.phase === 'briefing' ||
      Boolean(opener?.startPending) || openingHeadlineUpdates(state,opener),
    eventNews:structuredClone(events?.news ?? (scene !== 'clear'
      ? {title:source.scenes[scene].title,info:source.scenes[scene].info} : null)),
    newsWeek:!town.news && events?.market && events.news?.title === events.market.headline ? events.market.startWeek : state.week,
    seats:state.seats.filter(seat=>state.phase === 'over' || state.phase === 'continuation' ? seat.phase !== 'removed' : inPlay(seat)).map(seat => {
      const {id,name,portrait,phase,location,trip} = seat
      return {
        id,name,portrait:portrait ?? portraitForSeat(id),phase,location,timeExhaustedWeek:seat.timeExhaustedWeek,
        ...(phase === 'playing' && endsOnVenueExit(seat) ? {outOfTime:true as const} : {}),
        trip:trip ? {nodes:[...trip.nodes],weights:[...trip.weights],startedAt:trip.startedAt,endsAt:trip.endsAt,covered:trip.covered,
          originFraction:trip.originFraction,hold:trip.hold ? {pausedAt:trip.hold.pausedAt} : undefined} : undefined,
      }
    }),
    winners:[...state.winners],
  }
}

export function projectPlayer(state: Match, id: number) {
  const seat = state.seats[id-1]
  if (!seat || seat.phase === 'waiting' || seat.phase === 'removed') return null
  if (state.mode !== 'simultaneous' && (state.active !== id || state.phase === 'handoff')) return null
  const {target:_, randomDraw:__, lastWorkedVenue:___, inventory:____, pantry:_____, housing:______,
    education, careerPlanJob, workHistory, contractedHourly, bank, pawn:_______, delivery:________, deliveryNotices, retail, retailNotices,
    eventNotices:_________, transport:__________, hiring:___________, club:____________, hiringNotices:_____________, newsDesk:______________,
    freshReturn, nextTimeLosses:_______________, carryoverSources, startedWeekWithTime,
    employmentNotices, cbcNotices, pendingLaundryCash, pendingPhoneRepairCost, pendingBikeRepairCost, ...view} = seat
  const portrait = seat.portrait ?? portraitForSeat(id)
  const workerPortrait = !seat.trip && seat.phase === 'playing' ? workplacePortrait(state, seat, portrait) : undefined
  const profile = hiringProjection(seat,state.week,hiringEnvironment(state))
  const jobRows = profile.access.computer || profile.access.phone || profile.access.watch
    ? jobList.map(job=>({...currentJobOffer(state,seat,job.id),vacancySerial:hireSerial(state,job.id)})) : []
  // Older rooms stored the weekend story as both an outcome and a text notice.
  const weekend = seat.weekend
  const legacyWeekendNotice = weekend ? `${weekend.title}. ${weekend.detail} Weekend spending ${money(weekend.charge)}.` : undefined
  const price = (base:number)=>marketPrice(base,state.town.events?.market)
  const planJob = isJob(careerPlanJob) && hasEducationRequirements(jobs[careerPlanJob]) ? jobs[careerPlanJob] : undefined
  const planTarget = planJob && {id:planJob.id,title:planJob.title,venue:planJob.venue}
  const plan = seat.location === 'uni' && planJob ? playerCareerPlan(state,seat,planJob,price) : undefined
  const position = moneyPosition(state,seat)
  const comfort = comfortModifiers(seat)
  const openingMinutes = START_MINUTES - (seat.turnStartHours?.losses ?? []).reduce((total,loss)=>total+loss.minutes,0)
  const weeklyNoticesClosed = seat.weeklyNoticesClosed ??
    (!seat.startPending && (Boolean(seat.trip) || seat.location !== seat.home || seat.minutes < openingMinutes))
  return structuredClone({...view, settleOnVenueExit:seat.phase === 'playing' && endsOnVenueExit(seat),
    weeklyNoticesClosed, economyVersion:state.economyVersion,
    food:foodProjection(seat,state.advancedFood ?? false), housing:housingProjection(seat,state.week,remoteRent(seat),price,balancedMatch(state)), portrait,
    education:educationView(education ?? initialEducation(),seat.cash,seat.minutes,state.studyPercent ?? 100,seat.location === 'uni',
      (base,subject)=>retailStudyQuote(retail,base,subject).minutes,price,seat.location === 'employment'),
    career:{score:jobs[seat.job].tier*10,job:seat.job,hourly:heldJob(state,seat).hourly,history:workHistory ?? [],planTarget,plan,
      ...(state.marketWages ? {marketWages:true} : {}),
      offers:seat.location === 'employment' ? jobList.map(job => currentJobOffer(state,seat,job.id)) : []},
    hiring:{...profile,jobs:jobRows,betterJobAlerts:betterJobAlerts(state,seat,jobRows,profile)},
    cbcNotices:cbcNotices ?? [],
    employmentNotices:(employmentNotices ?? []).map(notice=>{
      const job = notice.job ? jobs[notice.job] : undefined
      return {...notice,title:job?.title,venue:job?.venue}
    }),
    club:seat.location === 'bare' ? clubProjection(seat,state.week,clubOptions(state,seat)) : null,
    newsDesk:seat.location === 'news' ? newsProjection(seat,state.newsDesk ?? initialNewsDesk(),activeSeats(state),state.week,newsEnvironment(state)) : null,
    bank:{...bankProjection(bank ?? newBankAccount(),quotesFor(state),state.week,loanFor(state,seat),state.town.events?.market),
      accessible:canBank(seat)},
    pawn:{...pawnProjection(seat,pawnMarketFor(state),state.week,seat.location === 'pawn',pawnRates(state)),accessible:seat.location === 'pawn'},
    delivery:{...deliveryProjection(seat,state.week,deliveryOptions(state,seat)),notices:deliveryNotices ?? []},
    services:servicesProjection(seat,state.seed,state.week,price,balancedMatch(state)),
    fastFoodClosures:fastFoodVenues.filter(venue=>Boolean(venueEventBlock(state.town.events,venue))),
    scores:{current:score(state,seat,position.netWorth),targets:seat.target,details:{...position,...comfort}},
    transport:transportProjection(seat,state.week,transportOptions(state,seat)),
    shop:shopQuotes(state,seat),
    retail:{books:retail?.books ?? [],clothes:retailClothesProjection(retail),gear:ownedGear(state,seat),
      notices:(retailNotices ?? []).filter(notice=>notice !== legacyWeekendNotice),
      mealsRequired:weeklyMealsRequired(retail),costumeChoice:retail?.costumeChoice ?? 'auto',caffeine:coffeeStudyProjection(retail)},
    workBlocked:jobs[seat.job].venue === seat.location ? ordinaryWorkBlock(state,seat) : undefined,
    workHazard:jobs[seat.job].venue === seat.location ? jobHazardNote(jobs[seat.job]) : undefined,
    clubOutfit:!seat.trip && seat.phase === 'playing' && seat.location === 'bare' && clubJob(seat.job)
      ? selectedCostume(retail)?.id : undefined,
    workerPortrait})
}

function workplacePortrait(state: Match, visitor: Seat, visitorPortrait: string) {
  const candidates = state.seats
    .filter(worker => worker.id !== visitor.id && inPlay(worker) &&
      worker.job !== unemployed && jobs[worker.job].venue === visitor.location)
    .map(worker => worker.portrait ?? portraitForSeat(worker.id))
    .filter(portrait => portrait !== visitorPortrait)
  // Keep the draw stable across refreshes and independent of gameplay rolls.
  const roll = weekendRandom(state.seed ^ 0x53544146,state.week,visitor.id)()
  return candidates[Math.floor(roll*candidates.length)]
}

// A saved trip may have stopped at a waypoint from the older shortcut network.
const legacyStops:Record<string,string> = {
  'west-end-junction':'west-se',
  'ring-nw':'campus-link',
  'ring-north':'library',
  'ring-ne':'campus-se',
  'ring-sw':'main-sw',
  'ring-south':'bank',
  'ring-se':'south-se',
  'night-junction':'bare',
  'plant-approach':'industry-upper-west',
}

// Only the topology is static. Apply current closures on every quote and redirect.
function buildLinks(streets:readonly (typeof roads)[number][]) {
  const roadLinks = new Map<string, {neighbor:string; id:string; ticks:number}[]>()
  for (const {a,b,id,ticks} of streets) {
    for (const [node,neighbor] of [[a,b],[b,a]]) {
      const links = roadLinks.get(node) ?? []
      links.push({neighbor,id,ticks})
      roadLinks.set(node,links)
    }
  }
  return roadLinks
}
const originalLinks = buildLinks(roads)
const gridLinks = buildLinks(gridRoads)

function townRoutes(town:Town) {
  const closed = currentRoadClosures(town.closed,town.events?.workplaceProtest ?? town.protest,town.grid)
  const links = town.grid ? gridLinks : originalLinks
  return (from:string,to:string)=>shortestRoute(from,to,closed,links)
}

function shortestRoute(origin: string, to: string, closed: string[], roadLinks:typeof originalLinks) {
  const from = Object.hasOwn(legacyStops,origin) ? legacyStops[origin] : origin
  const pending = new Map([[from, 0]])
  const via = new Map<string, {node:string; ticks:number}>()
  const known = new Set<string>()
  while (pending.size) {
    let node = from
    let total = Infinity
    for (const [candidate,distance] of pending) {
      if (distance < total || (distance === total && candidate < node)) {
        node = candidate
        total = distance
      }
    }
    if (node === to) {
      const nodes = [to]
      const weights: number[] = []
      while (nodes[0] !== from) {
        const edge = via.get(nodes[0])!
        nodes.unshift(edge.node)
        weights.unshift(edge.ticks)
      }
      return {nodes, weights, ticks:total}
    }
    pending.delete(node)
    known.add(node)
    for (const {neighbor,id,ticks} of roadLinks.get(node) ?? []) {
      if (known.has(neighbor) || closed.includes(id)) continue
      const distance = total + ticks
      if (distance < (pending.get(neighbor) ?? Infinity)) {
        pending.set(neighbor, distance)
        via.set(neighbor, {node,ticks})
      }
    }
  }
  return null
}

const fastFoodVenues = ['poutine','tom']
// Distinguish V1 network quotes from unrefreshed clients using the former road weights.
const travelQuoteVersionBase = 1_000_000_000
const rideshareQuoteOffsets:Record<RideshareTip,number> = {0:100_000_000,10:200_000_000}

export function nearestFastFood(seat:Pick<Seat,'location'|'trip'>,town:TownView,now:number,blocked:readonly string[] = []) {
  const anchor = seat.trip && tripProgress(seat.trip,now).anchor
  const route = townRoutes(town)
  let best:{id:string;ticks:number}|undefined
  for (const id of fastFoodVenues) {
    if (blocked.includes(id) || travelDestinationBlock(town,id)) continue
    const option = anchor ? routeFromAnchor(anchor,id,route) : route(seat.location,id)
    if (option && (!best || option.ticks < best.ticks)) best = {id,ticks:option.ticks}
  }
  return best?.id
}

export function quoteTravel(state: Match, id: number, destination: string, mode: TravelMode,tip?:RideshareTip) {
  const seat = state.seats[id-1]
  if (!seat || state.phase !== 'active' || (state.mode !== 'simultaneous' && state.active !== id)) return null
  return seatTravelQuote(state,seat,destination,mode,tip)
}

export function travelDestinationBlock(town:Town,destination:string) {
  const event = venueEventBlock(town.events,destination)
  if (event) return event
  if (destination === 'warehouse' && town.warehouseClosed) return 'Fulfillment Centre #4 has permanently closed.'
  if (town.protest?.venue === destination) {
    return (locationById.get(destination)?.name ?? destination) + ' is closed this week due to a protest.'
  }
}

function seatTravelQuote(state:Match,seat:Seat,destination:string,mode:TravelMode,tip?:RideshareTip) {
  const balanced = balancedMatch(state)
  const choice = resolveTravelMode(seat,mode,state.week,transportOptions(state,seat),candidate=>
    travelQuote(seat,state.town,destination,candidate,balanced,tip)?.fare ?? Infinity)
  const quote = travelQuote(seat,state.town,destination,choice.mode,balanced,tip)
  return quote ? {...quote,blocked:choice.blocked,affordable:quote.affordable && !choice.blocked} : null
}

export function travelQuote(seat: Pick<Seat,'phase' | 'trip' | 'minutes' | 'location' | 'cash' | 'version'> & Pick<Match,'economyVersion'>,
  town:Town,destination:string,mode:TravelMode,balanced = seat.economyVersion === 2,tip = defaultRideshareTip) {
  if (seat.phase !== 'playing' || seat.trip || !seat.minutes || !locationById.has(destination)) return null
  if (travelDestinationBlock(town,destination)) return null
  if (!isTravelMode(mode)) return null
  const route = townRoutes(town)(seat.location,destination)
  if (!route) return null
  const rideshareTip = balanced && mode === 'rideshare' ? tip : undefined
  const {factor,fare:baseFare} = travelRules(mode,town,balanced,rideshareTip)
  const minutes = travelMinutes(route.ticks,factor)
  const covered = Math.min(route.ticks, seat.minutes / (HALF_HOUR * factor))
  const fare = travelFare(covered,baseFare)
  return {
    version:travelQuoteVersionBase+seat.version+(rideshareTip === undefined ? 0 : rideshareQuoteOffsets[rideshareTip]),
    ...route, covered, destination, mode, fare, rideshareTip,
    minutes:Math.min(minutes, seat.minutes), arrives:covered === route.ticks,
    affordable:seat.cash >= fare,
  }
}

function travelRules(mode:TravelMode,town:TownView,balanced = false,tip?:RideshareTip) {
  return travelModeRules(mode,base => Math.round(base * (100+(town.marketPercent ?? 0)) / 100),balanced,tip)
}

function tripDuration(minutes:number) {
  return Math.max(420,minutes*TRAVEL_MS_PER_MINUTE)
}

function moneyPosition(match:Match,seat:Seat) {
  const balanced = balancedMatch(match)
  const appliances = inventoryFor(seat).appliances.reduce((sum,copy)=>sum + (!copy.condition || copy.condition === 'working'
    ? Math.min(copy.item.price,balanced ? copy.paidPrice ?? copy.item.price : copy.item.price) : 0),0)
  const value = (item:Product|undefined) => item ? itemForMatch(match,item).price : 0
  const wardrobe = Object.entries(seat.retail?.clothes ?? {}).reduce((sum,[id,copies])=>sum+value(productById(id))*copies.length,0)
  const gear = Object.entries(seat.retail?.gear ?? {}).reduce((sum,[id,count])=>{
    const item = productById(id) ?? costumeByKey(id)
    return sum + (item && !item.bikeUnits ? value(item)*count : 0)
  },0)
  const bike = seat.transport?.bike
  const bikes = bike ? value(productById(bike.id))*bike.remaining/bike.units : 0
  const belongings = Math.round((appliances+wardrobe+gear+bikes+phonePossessionValue(seat,balanced))/2)
  const finances = seat.bank ? bankValue(seat.bank,quotesFor(match)) : 0
  const rentDebt = housingFor(seat,match.week).arrears
  return {netWorth:seat.cash+belongings+finances-rentDebt,belongings,rentDebt}
}

function netWorth(match:Match,seat:Seat) {
  return moneyPosition(match,seat).netWorth
}

function comfortModifiers(seat:Seat) {
  return {housingAdjustment:homeComfort(seat.home),healthPenalty:Math.floor((100-seat.health)/2)}
}

function score(match: Match, seat: Seat, worth = netWorth(match,seat)) {
  const {housingAdjustment,healthPenalty} = comfortModifiers(seat)
  return {
    money:Math.max(0,Math.floor(worth/2500)),
    comfort:Math.max(0, Math.min(100, seat.happiness + housingAdjustment - healthPenalty)),
    education:educationScore(seat.education ?? initialEducation()),
    career:jobs[seat.job].tier*10,
  }
}

const inPlay = (seat:Seat) => seat.phase !== 'removed' && seat.phase !== 'retired'
const activeSeats = (match:Match) => match.seats.filter(inPlay)

export function projectLocalResults(match:Match) {
  if (match.mode !== 'local' || match.phase !== 'over') return null
  return match.seats.filter(seat=>seat.phase !== 'removed')
    .map(seat=>({id:seat.id,name:seat.name,current:score(match,seat),targets:{...seat.target}}))
}

function retireSeat(match:Match, seat:Seat) {
  seat.phase = 'retired'
  seat.trip = undefined
  if (seat.job === 'dollar:stock') match.town.vacancy.available = true
  advanceVacancy(match,seat.job)
}

function recordVictory(match:Match, winners:Seat[]) {
  for (const seat of winners) {
    match.winners.push(seat.id)
    retireSeat(match,seat)
  }
  const remaining = activeSeats(match)
  match.phase = remaining.length ? 'continuation' : 'over'
  match.continuation = remaining.length ? remaining.map(seat=>seat.id) : undefined
}

function resolveContinuation(match:Match) {
  if (match.continuation?.length) return
  delete match.continuation
  if (match.mode !== 'simultaneous' && match.seats.some(seat=>seat.phase === 'waiting')) {
    match.phase = 'active'
    startNextSeat(match)
  } else {
    finishWeek(match,false)
  }
}

function qualifies(match: Match, seat: Seat) {
  const scores = score(match,seat)
  return (Object.keys(scores) as Array<keyof Targets>).every(key => scores[key] >= seat.target[key])
}

function finishWeek(match: Match, checkVictory = true) {
  const remaining = activeSeats(match)
  if (!remaining.length) {
    match.phase = 'over'
    return
  }
  if (remaining.some(seat => seat.phase !== 'finished')) return
  const winners = checkVictory ? remaining.filter(seat => qualifies(match,seat)) : []
  if (winners.length) {
    recordVictory(match,winners)
    return
  }
  match.week++
  const clerkHired = remaining.some(seat => seat.job === 'dollar:stock')
  const previous = match.town
  match.town = roundTown(match.week,match.seed,match.town,!clerkHired,match.openingProfile === 'guided' || match.openingProfile === undefined)
  let bankHeadline:string|undefined
  if (!match.town.events?.news) {
    const incident = prepareBankIncident(remaining.map(seat => ({id:seat.id,bank:seat.bank ??= newBankAccount()})),match.seed,match.week)
    if (incident.headline) {
      bankHeadline = incident.headline
      match.town.news = {title:incident.headline,info:'The bank is contacting affected customers privately.'}
    }
  }
  for (const seat of remaining) {
    if (seat.freshReturn) { seat.phase = 'waiting'; continue }
    activateLease(seat,match.week)
    const effects = playerEventEffects(match.seed,match.town.events!,seat)
    seat.eventNotices = effects.notices
    if (match.town.warehouseClosed) {
      (seat.hiringNotices ??= []).push(...cancelHiringAtVenue(seat,'warehouse',hiringEnvironment(match))
        .map(({job,message})=>({job,message,kind:'closure' as const})))
    }
    seat.nextPenalty += effects.delayMinutes
    if (effects.delayMinutes) {
      (seat.nextTimeLosses ??= []).push({reason:'because of police activity at Slum Lord Apartments',minutes:effects.delayMinutes})
    }
    const loss = effects.jobLoss
    if (loss && seat.job !== unemployed) {
      (seat.hiringNotices ??= []).push({job:loss.job,kind:'dismissed',message:loss.message})
      seat.dismissedWeek = match.week
      if (loss.closedThrough) (match.careerLocks ??= {})[loss.job] = loss.closedThrough
      hire(match,seat,unemployed)
    }
    if (seat.home === parkHome) {
      const stolen = () => chance(match,seat) < 0.8
      const losses = [...loseParkBelongings(seat,() => chance(match,seat)),...loseParkPhones(seat,stolen),...loseParkRetail(seat,productById,stolen)]
      for (const {id,name} of loseParkTransport(seat,stolen)) {
        losses.push(name)
        if (seat.retail && seat.transport?.bike?.id !== id) delete seat.retail.gear[id]
      }
      noteParkTheft(seat,match.week,losses)
      if (losses.length) match.town.news ??= {
        title:'Theft Reported at West End Park', info:'Belongings were reported missing from the park.',
      }
      if (losses.length) noteNewsHardship(seat,match.week)
    }
    const wear = prepareTransportWeek(seat,match.week,()=>chance(match,seat),{...transportOptions(match,seat),
      allowBikeIncident:!match.town.news && !match.town.events?.news})
    for (const event of wear) {
      if (event.amount) seat.pendingBikeRepairCost = (seat.pendingBikeRepairCost ?? 0) + event.amount
      if (event.injury !== undefined) noteNewsHardship(seat,match.week)
      seat.eventNotices.push(event.message)
      if (event.headline) match.town.news ??= {title:event.headline,info:'Bike trouble was reported in town.'}
    }
    seat.phase = 'waiting'
  }
  const first = (match.week-1) % remaining.length
  const priority = [...remaining.slice(first),...remaining.slice(0,first)].filter(seat=>!seat.freshReturn)
  if (!match.town.news && !match.town.events?.news) {
    for (const seat of priority) {
      const cashBefore = seat.cash
      const event = phoneRoundEvent(seat,weekendRandom(match.seed ^ 0x4c554e44,match.week,seat.id),deliveryOptions(match,seat))
      if (event?.repair) seat.pendingPhoneRepairCost = event.repair
      if (!event) continue
      if (seat.cash > cashBefore) seat.pendingLaundryCash = seat.cash-cashBefore
      seat.eventNotices?.push(event.message)
      match.town.news = {title:event.title,info:'A personal incident was reported in town.'}
      break
    }
  }
  prepareNews(match,previous,remaining,bankHeadline)
  const repairPrice = (base:number) => marketPrice(base,match.town.events?.market)
  priority.some(seat => selectBreakdown(seat,match.week,() => chance(match,seat),repairPrice))
  preparePawnWeek(match.pawnMarket ??= initialPawnMarket(),remaining,match.week,match.seed,pawnRates(match))
  updateHiringMarket(match)
  match.seniorReservations = prepareSeniorHiring(remaining,match.week,hiringEnvironment(match))
  match.active = remaining[0].id
  match.phase = match.mode === 'local' ? 'handoff' : 'briefing'
}

function eat(seat: Seat, item: Pick<Product,'diet' | 'happiness' | 'caffeine'>, automatic = false) {
  const weighting = [1, 0.5, 0.25]
  const count = seat.ledger.meals.length
  const weight = weighting[count] ?? 0
  const cooking = weight && automatic && canCook(seat) ? 1 : 0
  seat.ledger.meals.push(item.diet * weight + cooking)
  noteRetailMeal(seat,item)
  if (count === 0) seat.happiness = Math.max(0,Math.min(100,seat.happiness + item.happiness))
}

function startNextSeat(match: Match) {
  const next = match.seats.find(seat => seat.phase === 'waiting')
  if (!next) return false
  match.active = next.id
  if (match.mode === 'local') match.phase = 'handoff'
  else startSeat(match, next)
  return true
}

function settle(match: Match, seat: Seat, travelEnd?:{destination:string;arrived?:string}) {
  const endedAt = seat.location
  const endedEnRouteTo = travelEnd && !travelEnd.arrived ? travelEnd.destination : undefined
  const healthBeforeSettlement = seat.health
  const mealsRequired = weeklyMealsRequired(seat.retail)
  const inventory = prepareInventory(seat)
  while (inventory.autoEat && seat.ledger.meals.length < mealsRequired && inventory.stock.length) {
    const first = inventory.stock[0]
    eat(seat,first.item,true)
    useStock(inventory,first)
  }
  const {meals, ...rest} = seat.ledger
  const caffeineMinutesSaved = seat.retail?.weekly.studyMinutesSaved
  const fatigueMinutes = clubFatigueMinutes(seat,match.week)
  const clubLedger = seat.club?.ledger
  const clubWork = clubLedger?.week === match.week && Object.keys(clubLedger.work).length
    ? {roles:{...clubLedger.work},tips:clubLedger.tips,fatigueMinutes,dismissals:[...clubLedger.dismissals]} : undefined
  const diet = retailDietResult(seat,meals)
  seat.health = diet.health
  settleTransportHealth(seat)
  seat.nextTimeLosses = [
    {reason:'because you did not eat enough last week',minutes:diet.penaltyMinutes},
    ...Object.entries(seat.retail?.weekly.penalties ?? {}).map(([reason,minutes])=>({reason,minutes})),
    {reason:'while recovering from late shifts last week',minutes:fatigueMinutes},
  ].filter(loss=>loss.minutes > 0)
  seat.nextPenalty = seat.nextTimeLosses.reduce((total,loss)=>total+loss.minutes,0)
  settleRetailWeek(seat.retail,match.week)
  const employment = hiringEnvironment(match)
  const attendance = reviewJobAttendance(seat,match.week,employment)
  const expired = expireHiringOffers(seat,match.week,employment)
  seat.hiringNotices = expired.map(hiringNotice)
  if (attendance && attendance.status !== 'passed') {
    const {job,message,worked,required} = attendance
    seat.hiringNotices.push({job,message,worked,required,kind:attendance.status === 'warning' ? 'attendance-warning' : 'dismissed',
      reviewWeek:attendance.status === 'warning' ? attendance.reviewWeek : undefined})
  }
  if (attendance?.status === 'dismissed') {
    seat.dismissedWeek = match.week
    ;(match.careerLocks ??= {})[seat.job] = match.week
    hire(match,seat,unemployed)
  }
  const housing = settleHousing(seat,match.week)
  if (housing.evicted) noteNewsHardship(seat,match.week)
  const wallet = {cash:seat.cash,bank:seat.bank ??= newBankAccount()}
  const {amount:loanPaid,remainingDue,message} = settleBankLoan(wallet,match.week)
  seat.cash = wallet.cash
  const rentArrears = housingFor(seat,match.week)
  const missedMeals = meals.length + stockedMealCount(seat) < mealsRequired
  const unpaidRent = rentArrears.currentDebt > 0 || housing.evicted
  if ((missedMeals || unpaidRent) && seat.cash + wallet.bank.savings < basicMealPrice(match)) {
    seat.recoveryHardshipTurns = (seat.recoveryHardshipTurns ?? 0) + 1
  } else {
    delete seat.recoveryHardshipTurns
  }
  if (!housing.evicted && housing.rentPaid < housing.rentDue) {
    rentArrears.notices.push({
      title:'Rent overdue',
      detail:`Paid ${money(housing.rentPaid)} of ${money(housing.rentDue)}. Clear ${money(rentArrears.currentDebt)} on this lease by the end of Week ${rentArrears.deadline}.`,
    })
  }
  const {coldUsed,coldCapacity,pantryUsed,pantryCapacity} = foodProjection(seat,match.advancedFood ?? false)
  seat.recap = {...rest, week:match.week, meals:meals.length, mealsRequired, endedAt, endedEnRouteTo, cash:seat.cash, health:seat.health,
    ...(travelEnd ? {endedByTravel:true as const} : {}),
    ...(caffeineMinutesSaved ? {caffeineMinutesSaved} : {}),...(clubWork ? {clubWork} : {}),
    healthBeforeSettlement,mealHealthChange:diet.health-healthBeforeSettlement,
    foodStorage:{coldUsed,coldCapacity,pantryUsed,pantryCapacity},
    housing:{...housing,arrears:housingFor(seat,match.week).arrears,
      arrearsPaid:rest.arrearsPaid ?? 0,prepaid:rest.prepaid ?? 0,leasePaid:rest.leasePaid ?? 0},
    bank:{loanPaid,remainingDue,message}}
  seat.phase = 'finished'
  if (match.mode !== 'simultaneous') {
    if (qualifies(match,seat)) {
      recordVictory(match,[seat])
      return
    }
    if (startNextSeat(match)) return
  }
  finishWeek(match)
}

// Host removals release the original job and hand off the turn before the
// replacement is created. A normal dropped connection never uses this path.
export function resetRemovedSeat(match:Match,id:number,opening:Pick<Parameters<typeof createMatch>[0],'startingCash'|'home'|'transportProfile'>) {
  const old = match.seats[id-1]
  if (old?.phase !== 'removed') return
  const {startingCash,home,transportProfile} = opening
  const fresh = createMatch({startingCash,home,transportProfile,names:[old.name],mode:match.mode,seed:match.seed,
    openingProfile:'fresh',economyVersion:match.economyVersion}).seats[0]
  match.seats[id-1] = {...fresh,id,version:old.version+1,portrait:old.portrait,target:old.target,phase:'removed',freshReturn:true}
  for (const key of Object.keys(match.receipts)) if (key.startsWith(id+':')) delete match.receipts[key]
  for (const [job,entry] of Object.entries(match.seniorReservations ?? {})) {
    if (entry.seat === id) delete match.seniorReservations![job]
  }
  if (match.newsDesk) {
    match.newsDesk.employerTips = match.newsDesk.employerTips.filter(tip=>tip.source !== id)
    match.newsDesk.rivalTips = match.newsDesk.rivalTips.filter(tip=>tip.source !== id && tip.target !== id)
  }
}

export function restoreSeat(match:Match,id:number,removedWeek:number) {
  const seat = match.seats[id-1]
  if (seat?.phase !== 'removed' || match.phase === 'over') return
  // During a briefing the roster has already been chosen. A replacement can
  // take a future week, but cannot replay a turn in the week of removal.
  seat.phase = match.phase === 'briefing' && removedWeek < match.week ? 'waiting' : 'finished'
  seat.version++
}

export function removeSeat(state: Match, id: number) {
  if (state.mode === 'local' || state.phase === 'over' || !state.seats[id-1] || state.seats[id-1].phase === 'removed') return state
  const next = structuredClone(state)
  const seat = next.seats[id-1]
  const wasPlaying = inPlay(seat)
  seat.phase = 'removed'
  seat.trip = undefined
  if (wasPlaying) {
    ;(next.careerLocks ??= {})[seat.job] = next.week
    advanceVacancy(next,seat.job)
  }
  if (next.phase === 'continuation') {
    next.continuation = next.continuation?.filter(pending=>pending !== id)
    resolveContinuation(next)
    return next
  }
  if (!wasPlaying) return next
  if (next.mode === 'turn-based' && next.active === id) {
    if (next.phase === 'active' && startNextSeat(next)) return next
    if (next.phase === 'briefing') {
      const first = next.seats.find(other => other.phase === 'waiting')
      if (first) next.active = first.id
    }
  }
  finishWeek(next)
  return next
}

function chance(state: Match, seat: Seat) {
  let bits = (state.seed ^ (state.week*0x9e3779b9) ^ (seat.id*0x85ebca6b) ^ ++seat.randomDraw) >>> 0
  bits = Math.imul(bits ^ (bits >>> 16),0x21f0aaad)
  bits = Math.imul(bits ^ (bits >>> 15),0x735a2d97)
  return ((bits ^ (bits >>> 15)) >>> 0) / 2**32
}

function rejected(message: string): Receipt {
  return {ok:false,message}
}

function accepted(message: string, extra: Partial<Receipt> = {}): Receipt {
  return {ok:true,message,...extra}
}

function vacancyVersion(match:Match, job:string) {
  return job === 'dollar:stock' ? match.town.vacancy.version : match.careerVersions?.[job] ?? 0
}

const hireSerial = (match:Match,job:string) => match.hireSerials?.[job] ?? 0

function advanceVacancy(match:Match, job:string) {
  if (job === 'dollar:stock') {
    match.town.vacancy.version++
    return
  }
  const versions = match.careerVersions ??= {}
  versions[job] = vacancyVersion(match,job) + 1
}

function jobHiringBlock(match:Match, job:string) {
  const venue = jobs[job].venue
  if (venue === 'warehouse' && match.town.warehouseClosed) return 'Fulfillment Centre #4 has permanently closed.'
  const closure = venueEventBlock(match.town.events,venue)
  if (closure) return closure
  const through = match.careerLocks?.[job] ?? 0
  if (through >= match.week) return `Hiring is temporarily frozen through Week ${through}.`
}

function availableJob(match:Match, job:string) {
  if (jobHiringBlock(match,job)) return false
  if (match.seniorReservations?.[job]?.week === match.week) return false
  if (job === 'dollar:stock') return match.town.vacancy.available
  if (match.hiringMarket && !routineJobOpen(jobs[job],match.hiringMarket,Boolean(match.emergencyOpenings?.[job]))) return false
  return !match.seats.some(seat => inPlay(seat) && seat.job === job)
}

const scheduledJobs = jobList.map(job=>({...job,pointGates:hasPointGate(job.id)}))

function updateHiringMarket(match:Match) {
  const players = activeSeats(match)
  const held = new Set(players.map(seat=>seat.job))
  match.hiringMarket = prepareHiringMarket(scheduledJobs,match.week,players.length,id=>({
    occupied:held.has(id),blocked:Boolean(jobHiringBlock(match,id)),
    emergency:Boolean(match.emergencyOpenings?.[id]),
  }),match.hiringMarket)
}

function currentJobOffer(match:Match, seat:Seat, job:string) {
  const position = jobForMatch(match,jobs[job])
  const hiringBlock = jobHiringBlock(match,job)
  const clean = position.requires?.cleanWeeks ?? 0
  const reapply = Math.max((seat.dismissedWeek ?? -Infinity)+clean,newsHiringRetry(seat,match.week,position.tier,clean) ?? 0)
  const offer = officeOffer(position,seat.education ?? initialEducation(),seat.workHistory ?? [],match.careerTime ?? 'fast',
    vacancyVersion(match,job),availableJob(match,job),seat.job === job,seat.minutes,reapply > match.week ? reapply : undefined,
    match.emergencyOpenings?.[job])
  const occupied = match.seats.some(seat => inPlay(seat) && seat.job === job)
  const followsSchedule = job !== 'dollar:stock' && match.hiringMarket && !match.emergencyOpenings?.[job] &&
    match.seniorReservations?.[job]?.week !== match.week
  const nextOpening = !hiringBlock && !offer.available && !occupied && followsSchedule
    ? nextRoutineJobOpening(position,match.week) : undefined
  return {...offer,blocked:hiringBlock ?? offer.blocked,hiringBlock,occupied,nextOpening,
    club:clubJob(job) ? clubHiringQuote(seat,job,match.week,balancedMatch(match)) : undefined}
}

function playerCareerPlan(match:Match, seat:Seat, job:typeof jobs[string], price:(base:number)=>number) {
  const offer = currentJobOffer(match,seat,job.id)
  const bookTime = (base:number,subject:string) => Math.max(0,base-retailStudyQuote(seat.retail,base,subject).bookMinutes)
  const plan = officeCareerPlan(job,seat.education ?? initialEducation(),offer,match.studyPercent ?? 100,bookTime,price)
  const club = offer.club?.experience
  if (club) plan.experience = [{line:`${club.title} ${Math.floor(club.hours*10)/10}/${club.required} h`,met:club.met}]
  return plan
}

function betterJobAlerts(match:Match,seat:Seat,offers:ReturnType<typeof currentJobOffer>[],profile:ReturnType<typeof hiringProjection>) {
  const phone = seat.delivery?.phone
  if (!phone || !profile.access.watch) return
  const enabled = phone.betterJobAlerts ?? false
  const disabled = seat.location === parkHome || Boolean(seat.trip) || seat.phase !== 'playing'
  const blocked = phoneServiceBlock(seat)
  const hourly = seat.job === unemployed ? jobForMatch(match,jobs['poutine:crew']).hourly : heldJob(match,seat).hourly
  const submitted = new Set([...profile.pending,...profile.senior,...profile.offers].map(entry=>entry.job))
  const suggestions = enabled && !disabled && !blocked ? offers.filter(offer=>offer.available && offer.hourly > hourly &&
    !submitted.has(offer.id) && !offer.reapplyWeek && !offer.club?.blocked &&
    offer.education.every(check=>check.met) && offer.experience.every(check=>check.met))
    .sort((a,b)=>b.hourly-a.hourly || a.title.localeCompare(b.title,'en-CA') ||
      (locationById.get(a.venue)?.name ?? a.venue).localeCompare(locationById.get(b.venue)?.name ?? b.venue,'en-CA'))
    .slice(0,3).map(({id,title,venue,hourly})=>({id,title,venue,hourly})) : []
  return {enabled,disabled,blocked,jobs:suggestions}
}

function hire(match:Match, seat:Seat, job:string) {
  const previous = seat.job
  seat.job = job
  if (match.marketWages) seat.contractedHourly = jobForMatch(match,jobs[job]).hourly
  seat.hiredWeek = match.week
  if (previous === 'dollar:stock') match.town.vacancy.available = true
  if (job === 'dollar:stock') match.town.vacancy.available = false
  advanceVacancy(match,previous)
  advanceVacancy(match,job)
  if (job !== unemployed) {
    const serials = match.hireSerials ??= {}
    serials[job] = hireSerial(match,job)+1
    beginJobAttendance(seat,job,serials[job],match.week)
  }
}

function hiringEnvironment(match:Match):HiringEnvironment {
  return {
    job:id=>isJob(id) ? jobs[id] : undefined,
    vacancy:id=>{
      if (!isJob(id)) return
      const venue = jobs[id].venue
      const holder = match.seats.find(seat=>inPlay(seat) && seat.job === id)
      return {version:vacancyVersion(match,id),hireSerial:hireSerial(match,id),available:availableJob(match,id),
        occupied:Boolean(holder),hiredWeek:holder?.hiredWeek,closedThrough:match.careerLocks?.[id],
        permanentlyClosed:venue === 'warehouse' && match.town.warehouseClosed,blocked:jobHiringBlock(match,id)}
    },
    hire:(owner,job)=>{
      const seat = match.seats[owner.id-1]
      const reservation = match.seniorReservations?.[job.id]
      if (!seat || (reservation?.week === match.week && reservation.seat !== seat.id) ||
          match.seats.some(other=>inPlay(other) && other.job === job.id)) return false
      hire(match,seat,job.id)
      return true
    },
    qualify:(owner,job)=>{
      const seat = match.seats[owner.id-1]
      const random = ()=>chance(match,seat)
      if (clubJob(job.id)) return clubHiringBlock(seat,job.id,match.week,{random})
      return officeDecision(jobs[job.id],currentJobOffer(match,seat,job.id),seat.workHistory ?? [],random)
    },
    workingComputer:hasHomeComputer,
    price:base=>marketPrice(base,match.town.events?.market),
    random:owner=>chance(match,match.seats[owner.id-1]),
  }
}

function newsPricing(match:Match) {
  return {balanced:balancedMatch(match),price:(base:number)=>marketPrice(base,match.town.events?.market)}
}

function newsEnvironment(match:Match, random = weekendRandom(match.seed ^ 0x434243,match.week,0)):NewsEnvironment {
  const position = (id:string, seat?:Seat) => {
    if (!isJob(id)) return
    const {venue,title,tier,hourly} = seat ? heldJob(match,seat) : jobForMatch(match,jobs[id])
    return {id,venue,title,tier,hourly,version:hireSerial(match,id),hiredWeek:seat?.hiredWeek,
      permanentlyClosed:venue === 'warehouse' && match.town.warehouseClosed}
  }
  return {
    ...newsPricing(match),
    job:id=>position(id),heldJob:owner=>{
      const seat = match.seats[owner.id-1]
      return position(seat.job,seat)
    },
    dismiss:(owner,snapshot,week)=>{
      const seat = match.seats[owner.id-1]
      if (seat.job !== snapshot.id || hireSerial(match,seat.job) !== snapshot.version) return false
      seat.dismissedWeek = week
      hire(match,seat,unemployed)
      return true
    },
    random,venueBlock:venueEventBlock(match.town.events,'news'),
  }
}

function prepareNews(match:Match,previous:Town,seats:Seat[],bankHeadline?:string) {
  const events = match.town.events
  if (!events) return
  const publication = resolveNewsWeek(match.newsDesk ??= initialNewsDesk(),seats,match.week,newsEnvironment(match),{
    penalty:match.cbcPenalty,
    incident:eventNewsIncident(events,bankHeadline),occupiedHeadline:Boolean(match.town.news || events.news),
    canProtest:previous.events?.roadScene === 'clear',
  })
  const revised = applyNewsPublication(events,publication,previous.events,match.town.grid)
  match.town.events = revised
  match.town.closed = revised.closed
  if (revised.briefing) match.town.news = revised.briefing
  const opening = publication?.jobId ? {job:publication.jobId,relatedJobs:publication.relatedJobs ?? [],through:match.week+2} : scandalOpening(events)
  const live = Object.fromEntries(Object.entries(match.emergencyOpenings ?? {}).filter(([,opening])=>opening.through >= match.week))
  if (opening && isJob(opening.job)) live[opening.job] = {relatedJobs:opening.relatedJobs,through:opening.through}
  match.emergencyOpenings = live
  if (publication?.kind === 'employer') {
    match.town.exchange = prepareQuotes(match.seed,match.week,previous.exchange,venue=>
      exchangeEventAdjustment(events,venue) + (venue === publication.venue ? -18 : 0))
  }
}

function quotesFor(match:Match) {
  return match.town.exchange ?? prepareQuotes(match.seed,match.week)
}

function loanFor(match:Match, seat:Seat) {
  const recent = (seat.workHistory ?? []).reduce((total,shift) => {
    if (shift.week < match.week - 3 || shift.week > match.week) return total
    const job = jobs[shift.job]
    const hourly = job ? jobForMatch(match,job).hourly : 0
    return total + (shift.paid ?? Math.round(shift.minutes * hourly / 60))
  },0)
  const essentials = balancedMatch(match) ? Math.ceil((housingFor(seat,match.week).rent ?? 0)/4)+budgetMealPrice(match) : undefined
  return loanOffer(heldJob(match,seat).hourly,Math.round(recent/4),match.town.events?.market,essentials)
}

function canBank(seat:Seat) {
  return seat.location === 'bank' || seat.location === 'library' || hasHomeComputer(seat)
}

function remoteRent(seat:Seat) {
  return seat.location === 'library' || hasHomeComputer(seat) || seat.delivery?.phone.itemId === 'fewster-smart'
}

function deliveryOptions(match:Match,seat:Seat) {
  const events = match.town.events
  return {balanced:balancedMatch(match),workingComputer:hasHomeComputer(seat),warehouseClosed:match.town.warehouseClosed ?? false,
    price:(base:number)=>marketPrice(base,events?.market),vendorBlock:(venue:string)=>venueEventBlock(events,venue),
    packageBlock:(item:Product)=>transportPurchaseBlock(seat,item,transportOptions(match,seat))}
}

function recordPurchaseSpend(seat:Seat, amount:number, bucket:'foodPurchases'|'shoppingPurchases'|'phoneSpending') {
  seat.ledger.purchases += amount
  if (amount) seat.ledger[bucket] = (seat.ledger[bucket] ?? 0) + amount
}

function recordChauffeurFee(seat:Seat, amount:number) {
  seat.ledger.fares += amount
  seat.ledger.chauffeurFees = (seat.ledger.chauffeurFees ?? 0) + amount
}

function retailSpendingBucket(item:Product, venue:string) {
  const restaurant = ['tom','poutine','pizza'].includes(venue) && item.kind === 'treat'
  return restaurant || item.dineInTicks || item.kind === 'meal' || item.kind === 'cold' || item.kind === 'pantry'
    ? 'foodPurchases' : 'shoppingPurchases'
}

function recordDelivery(match:Match,seat:Seat,event:DeliveryEvent,phoneService = false) {
  const bucket = phoneService ? 'phoneSpending' : event.kind === 'food' ? 'foodPurchases' : 'shoppingPurchases'
  recordPurchaseSpend(seat,event.amount ?? 0,bucket)
  if (event.refund) {
    seat.ledger.deliveryRefunds = (seat.ledger.deliveryRefunds ?? 0) + event.refund
    if (event.kind === 'food') seat.ledger.foodDeliveryRefunds = (seat.ledger.foodDeliveryRefunds ?? 0) + event.refund
    if (event.kind === 'package') seat.ledger.packageDeliveryRefunds = (seat.ledger.packageDeliveryRefunds ?? 0) + event.refund
  }
  if (event.kind === 'food' && event.refused) seat.ledger.failedMealDeliveries = (seat.ledger.failedMealDeliveries ?? 0)+1
  if (event.meal) eat(seat,event.meal)
  if (event.snack) consumeRetailItem(seat,event.snack,balancedMatch(match))
}

function retailOptions(match:Match,seat:Seat) {
  return {...transportOptions(match,seat),workingComputer:hasHomeComputer(seat),
    vendorBlock:venueEventBlock(match.town.events,seat.location)}
}

function transportOptions(match:Match,seat:Seat) {
  return {balanced:balancedMatch(match),allowStarterRideshare:match.starterRideshare ?? true,jobChauffeur:jobs[seat.job].chauffeur,
    pendingScooter:hasPendingScooter(seat),price:(base:number)=>marketPrice(base,match.town.events?.market)}
}

function ownedGear(match:Match,seat:Seat) {
  const options = {workingComputer:hasHomeComputer(seat),balanced:balancedMatch(match)}
  return Object.entries(seat.retail?.gear ?? {}).flatMap(([id,count])=>{
    const item = productById(id) ?? costumeByKey(id)
    if (!item || count <= 0) return []
    const gear = itemForMatch(match,item)
    return [{item:gear,count,...(gear.use ? retailGearUseQuote(seat,gear,options) : {})}]
  })
}

function shopQuotes(match:Match,seat:Seat): (Product & {minutes:number;blocked?:string;healthAfterUse?:number;packs?:{size:GroceryPack;price:number}[];
  quantities?:{quantity:number;price:number}[]})[] {
  const options = retailOptions(match,seat)
  const inventory = inventoryFor(seat)
  return matchCatalog(match,seat).map(item => {
    if (isRetailKind(item.kind)) {
      const {amount,minutes,blocked} = retailQuote(seat,item,1,options)
      const effects = item.kind === 'treat' ? {healthAfterUse:nextItemHealth(seat,item)} : {}
      return {...item,...effects,price:amount,minutes,blocked:blocked ?? transportPurchaseBlock(seat,item,options)}
    }
    const price = marketPrice(item.price,match.town.events?.market,item.fixedPrice)
    const minutes = (item.dineInTicks ?? 0)*30
    const blocked = options.vendorBlock ?? (minutes && !seat.minutes ? 'No time left this week.' : undefined)
    const packs = item.id === 'market-staples' ? quickGroceryPackSizes.map(size=>({size,price:packPrice(match,item,size)})) : undefined
    const limit = shopQuantityLimit(item,inventory)
    const quantities = limit > 1 ? Array.from({length:limit},(_,index) => ({quantity:index+1,price:packPrice(match,item,undefined,index+1)})) : undefined
    return {...item,price,minutes,blocked,packs,...(quantities ? {quantities} : {})}
  })
}

function packPrice(match:Match,item:Pick<Product,'price'|'fixedPrice'|'quantity'>,size?:number,count = 1) {
  const base = item.price * count * (size ?? item.quantity ?? 1)/(item.quantity ?? 1)
  return marketPrice(base,match.town.events?.market,item.fixedPrice)
}

const basicMealOffers = locations.flatMap(({id:venue}) => catalog(venue)
  .filter(item => ['meal','pantry','cold'].includes(item.kind) && !item.category.toLowerCase().includes('pet food'))
  .map(item => ({venue,item})))

function basicMealPrice(match:Match) {
  return Math.min(...basicMealOffers
    .filter(({venue}) => !venueEventBlock(match.town.events,venue))
    .map(({item}) => packPrice(match,itemForMatch(match,item),item.id === 'market-staples' ? quickGroceryPackSizes[0] : undefined)))
}

function budgetMealPrice(match:Match) {
  const price = basicMealPrice(match)
  const staple = productById('dollar-peaches')!
  return Number.isFinite(price) ? price : packPrice(match,itemForMatch(match,staple))
}

function automaticRepairReserve(match:Match,seat:Seat) {
  const housing = housingFor(seat,match.week)
  const currentRent = housing.rent ?? 0
  const rent = housing.dueWeek !== null && housing.dueWeek <= match.week ? currentRent : Math.ceil(currentRent/4)
  const groceries = Math.max(0,weeklyMealsRequired(seat.retail)-stockedMealCount(seat))*budgetMealPrice(match)
  return rent+housing.currentDebt+groceries+(seat.bank?.loan?.dueAmount ?? 0)
}

function stockedMealCount(seat:Seat) {
  return inventoryFor(seat).stock.reduce((count,{remaining}) => count + remaining,0)
}

const recoveryAidStories = [
  (amount:string) => `Your family sent ${amount} to help you get back on your feet.`,
  (amount:string) => `You found a winning lottery ticket on the sidewalk and cashed it for ${amount}.`,
  (amount:string) => `A distant relative left you ${amount} in their will.`,
]

function creditRecoveryAid(match:Match,seat:Seat,retail:RetailState) {
  const consecutiveClothesFree = trackClothesFreeTurn(retail,match.week)
  const liquidFunds = seat.cash + (seat.bank?.savings ?? 0)
  const casualClothes = itemForMatch(match,catalog('threads').find(item => item.id === 'threads-casual')!)
  const clothesPrice = retailQuote(seat,casualClothes,1,retailOptions(match,seat)).amount
  const clothesHardship = consecutiveClothesFree && liquidFunds < clothesPrice
  const needsFood = seat.ledger.meals.length + stockedMealCount(seat) < weeklyMealsRequired(retail)
  const unpaidRent = housingFor(seat,match.week).currentDebt > 0 || seat.recap?.housing?.evicted
  const foodPrice = (seat.recoveryHardshipTurns ?? 0) >= 2 && (needsFood || unpaidRent) ? basicMealPrice(match) : 0
  const essentialsHardship = Number.isFinite(foodPrice) && liquidFunds < foodPrice
  if (!clothesHardship && !essentialsHardship) return

  const amount = Math.max(clothesPrice,essentialsHardship ? foodPrice : 0) - seat.cash
  const count = seat.recoveryAidCount ?? 0
  seat.cash += amount
  seat.ledger.recoveryAid = amount
  seat.retailNotices?.push(recoveryAidStories[count % recoveryAidStories.length](money(amount)))
  seat.recoveryAidCount = count + 1
  delete seat.recoveryHardshipTurns
  delete retail.clothesFreeWeek
}

function fileApplication(match:Match, seat:Seat, jobId:string, quotedVacancy:number) {
  const offer = currentJobOffer(match,seat,jobId)
  if (quotedVacancy > offer.version) return rejected('Review a valid opening before applying.')
  if (seat.job === jobId) return rejected('You already hold this job.')
  if (!seat.minutes) return rejected('No time left this week.')
  const carry = spendActionTime(seat,officeMinutes,'due to last week’s job application')
  const job = jobs[jobId]
  const refusal = offer.hiringBlock ?? (!offer.available || quotedVacancy < offer.version ? 'This opening is no longer available.'
    : hiringEnvironment(match).qualify?.(seat,job,match.week))
  if (!refusal) hire(match,seat,job.id)
  const result = refusal ? 'Application declined. ' + refusal : 'Hired as ' + job.title + '.'
  return accepted(result + (carry ? ` ${duration(carry)} carries into next week.` : ''),
    {hired:!refusal,exhausted:!seat.minutes})
}

function fileHiringAction(match:Match, seat:Seat, action:HiringAction) {
  const priorOffers = action.type === 'acceptJobOffer' ? seat.hiring?.offers ?? [] : []
  const result = runHiringAction(seat,action,match.week,hiringEnvironment(match))
  if (!result.ok) return rejected(result.reason)
  if (action.type === 'acceptJobOffer' && result.status === 'hired') {
    const notices = seat.employmentNotices ??= []
    const outcomes = [hiringNotice(result)]
    for (const offer of priorOffers) {
      const decision = seat.hiring?.results[offer.job]
      if (offer.week === match.week && decision?.status === 'Declined' && decision.message) {
        outcomes.push(hiringNotice({job:offer.job,status:'declined',message:decision.message}))
      }
    }
    for (const outcome of outcomes) {
      const existing = notices.findIndex(notice=>notice.job === outcome.job && notice.kind === 'offered')
      if (existing === -1) notices.push(outcome)
      else notices[existing] = outcome
    }
  }
  recordPurchaseSpend(seat,result.amount ?? 0,'shoppingPurchases')
  const carryover = result.carryover ? ` ${duration(result.carryover)} carries into next week.` : ''
  return accepted(result.message + carryover,{amount:result.amount,hired:result.status === 'hired',exhausted:!seat.minutes})
}

function clubOptions(match:Match,seat:Seat) {
  return {venueBlock:venueEventBlock(match.town.events,'bare'),balanced:balancedMatch(match),hourly:heldJob(match,seat).hourly}
}

function clubAction(match:Match, seat:Seat, action:ClubAction) {
  const result = runClubAction(seat,action,match.week,()=>chance(match,seat),clubOptions(match,seat))
  if (!result.ok) return rejected(result.reason)
  if (result.worked) {
    seat.ledger.wages += result.amount
    seat.ledger.minutesWorked += result.minutes
    seat.ledger.tips = (seat.ledger.tips ?? 0)+(result.tips ?? 0)
  } else recordPurchaseSpend(seat,result.amount,'shoppingPurchases')
  if (result.dismissed) {
    seat.dismissedWeek = match.week
    hire(match,seat,unemployed)
  }
  return accepted(result.message,{amount:result.amount,exhausted:!seat.minutes})
}

function pawnMarketFor(match:Match) {
  if (match.pawnMarket) return match.pawnMarket
  const market = initialPawnMarket()
  preparePawnWeek(market,[],match.week,match.seed,pawnRates(match))
  return market
}

function pawnRates(match:Match) {
  const market = match.town.events?.market
  return {balanced:balancedMatch(match),percent:market?.percent,price:(base:number)=>marketPrice(base,market)}
}

function ordinaryWorkBlock(match:Match,seat:Seat) {
  const job = jobs[seat.job]
  if (job.venue === 'warehouse' && match.town.warehouseClosed) return 'Fulfillment Centre #4 has permanently closed.'
  const venueBlocked = venueEventBlock(match.town.events,job.venue)
  if (venueBlocked) return venueBlocked
  if (job.venue !== seat.location || !seat.minutes) return 'No paid shift is currently available here.'
}

function endsOnVenueExit(seat:Seat) {
  return seat.minutes === 0 && seat.startedWeekWithTime !== false
}

function run(match: Match, seat: Seat, action: Command, now: number): Receipt {
  if (action.type === 'chooseContinuation') {
    if (match.phase !== 'continuation' || action.victory !== match.winners.length ||
        !match.continuation?.includes(seat.id) || (match.mode === 'local' && match.continuation[0] !== seat.id)) {
      return rejected('This continuation choice is no longer available.')
    }
    match.continuation = match.continuation.filter(id=>id !== seat.id)
    if (!action.enabled) retireSeat(match,seat)
    resolveContinuation(match)
    return accepted(action.enabled ? 'You chose to keep playing.' : 'You chose to stop playing.')
  }
  if (action.type === 'ready') {
    if (match.mode !== 'local' || match.phase !== 'handoff' || match.active !== seat.id) return rejected('This seat is waiting for its turn.')
    startSeat(match,seat)
    match.phase = 'active'
    return accepted(`Week ${match.week} started.`)
  }
  if (match.phase !== 'active' || seat.phase !== 'playing' || (match.mode !== 'simultaneous' && match.active !== seat.id)) return rejected('This seat cannot act.')
  if (action.type === 'dismissWeeklyNotice') {
    if (seat.weeklyNoticesClosed || !isWeeklyNoticeKind(action.notice)) return rejected('This notice is no longer available.')
    ;(seat.dismissedWeeklyNotices ??= {})[action.notice] = true
    return accepted('Weekly notice dismissed.')
  }
  if (action.type === 'acknowledgeWeek') {
    if (hardshipUpdatePending(seat)) return rejected('Review your CBC hardship update before starting the week.')
    if (!seat.startPending && (seat !== match.seats.find(inPlay) || !openingHeadlineUpdates(match,seat))) {
      return rejected('The week is already open for this seat.')
    }
    seat.startPending = undefined
    return accepted('Ready to play.')
  }
  if (seat.startPending) return rejected('Close your weekly updates before playing.')
  if (seat.trip && !('tripId' in action)) return rejected('Finish or interrupt your trip first.')
  if (action.type === 'setStudyPercent') {
    if (match.mode !== 'local') return rejected('Study time is set when the network room is created.')
    if (action.quoteVersion !== seat.version || !isStudyPercent(action.percent)) return rejected('Choose a current study time setting.')
    if (action.percent !== (match.studyPercent ?? 100)) {
      match.studyPercent = action.percent
      for (const other of match.seats) {
        if (other !== seat && other.phase !== 'removed') other.version++
      }
    }
    return accepted(`Education study time set to ${action.percent}% for all players.`)
  }
  if (action.type === 'travel') {
    const destinationBlock = travelDestinationBlock(match.town,action.destination)
    if (destinationBlock) return rejected(destinationBlock)
    if (action.quoteVersion < travelQuoteVersionBase) return rejected('The road map changed. Reload the game and request a fresh quote.')
    if (action.rideshareTip !== undefined && !isRideshareTip(action.rideshareTip)) return rejected('Choose a rideshare tip.')
    const quote = seatTravelQuote(match,seat,action.destination,action.mode,action.rideshareTip)
    if (!quote || quote.version !== action.quoteVersion) return rejected('The trip changed. Request a fresh quote.')
    if (quote.blocked) return rejected(quote.blocked)
    if (!quote.affordable) return rejected(`You need ${money(quote.fare)} for the fare.`)
    if (!quote.minutes) {
      seat.location = quote.destination
      return accepted('You are already here.',{arrived:seat.location})
    }
    if (quote.rideshareTip === 0 && chance(match,seat) >= untippedPickupChance) {
      const carry = spendActionTime(seat,rideshareWaitMinutes,'after last week’s missed rideshare pickup')
      const message = 'No driver accepted the untipped ride. You weren’t charged.' +
        (carry ? ` You waited ${duration(rideshareWaitMinutes-carry)} this week and ${duration(carry)} carries over.` : ' You lost 30 minutes waiting.')
      return accepted(message,{rideshareMissed:true,amount:0,exhausted:!seat.minutes})
    }
    leaveCasino(seat)
    seat.trip = {
      id:action.id, startedAt:now, endsAt:now + tripDuration(quote.minutes),
      nodes:quote.nodes, weights:quote.weights, destination:quote.destination, mode:quote.mode,
      ...(quote.mode === 'chauffeur' && balancedMatch(match) ? {factor:travelRules(quote.mode,match.town,true).factor} : {}),
      ...(quote.rideshareTip !== undefined ? {rideshareTip:quote.rideshareTip} : {}),
      walking:quote.ticks, covered:quote.covered, minutes:quote.minutes, fare:quote.fare, arrives:quote.arrives,
    }
    return accepted('Trip started.')
  }
  if ('tripId' in action) {
    const trip = seat.trip
    if (!trip || trip.id !== action.tripId || (action.routeRevision ?? 0) !== tripRevision(trip)) return rejected('This route is no longer active.')
    const rules = travelRules(trip.mode,match.town,false,trip.rideshareTip)
    rules.factor = trip.factor ?? rules.factor
    if (action.type === 'reviewRedirect' || action.type === 'redirectTravel') {
      if (!locationById.has(action.destination)) return rejected('Choose a destination.')
      const destinationBlock = travelDestinationBlock(match.town,action.destination)
      if (destinationBlock) return rejected(destinationBlock)
      const redirect = holdRedirect(trip,action.destination,now,action.id,{...rules,cash:seat.cash,minutes:seat.minutes,
        duration:tripDuration,shortestRoute:townRoutes(match.town)})
      if (!redirect.ok) return rejected(redirect.reason)
      if (action.type === 'redirectTravel') {
        const updated = resolveRedirect(redirect.trip,action.id,'confirm',now,{cash:seat.cash})
        if (!updated.ok) return rejected(updated.reason)
        seat.trip = updated.trip
        return accepted('Route updated.')
      }
      seat.trip = redirect.trip
      return accepted('Review your new route.')
    }
    if ('holdId' in action) {
      const decision = action.type === 'confirmRedirect' ? 'confirm' : action.type === 'expireRedirect' ? 'expire' : 'cancel'
      const hold = trip.hold
      if (decision === 'confirm' && hold?.id === action.holdId && now < hold.expiresAt) {
        const destinationBlock = travelDestinationBlock(match.town,hold.quote.destination)
        if (destinationBlock) return rejected(destinationBlock)
      }
      const redirect = resolveRedirect(trip,action.holdId,decision,now,{cash:seat.cash})
      if (!redirect.ok) return rejected(redirect.reason)
      seat.trip = redirect.trip
      return accepted(redirect.resolution === 'confirmed' ? 'Route updated.' : 'Resumed the original route.')
    }
    const result = tripSettlement(trip,now,{...rules,minutes:seat.minutes})
    if (!result) return rejected('Resolve your current route review first.')
    const {finished,fare,minutes,location,arrived} = result
    if (action.type === 'finishTravel' && !finished) return rejected('This trip is still in progress.')
    seat.trip = undefined
    recordTransportTrip(seat,trip.mode,result.distance)
    seat.minutes -= minutes
    seat.cash -= fare
    seat.ledger.fares += fare
    if (fare) seat.ledger.rideshareFares = (seat.ledger.rideshareFares ?? 0) + fare
    seat.location = location
    leaveClub(seat,location)
    if (!seat.minutes && !arrived) {
      settle(match,seat,{destination:trip.destination})
      return accepted('Travel ended the week.',{amount:fare,settled:true,exhausted:true})
    }
    return accepted(finished ? `Arrived at ${locationById.get(seat.location)?.name ?? seat.location}.` : 'Trip interrupted.',{
      amount:fare, arrived, ...(!seat.minutes ? {exhausted:true} : {}),
    })
  }
  if (action.type === 'buy') {
    const item = matchCatalog(match,seat).find(entry => entry.id === action.item)
    if (!item || action.quoteVersion !== seat.version) return rejected('The purchase changed. Select the item again.')
    if (action.packSize !== undefined && (item.id !== 'market-staples' || !isGroceryPack(action.packSize))) return rejected('Choose an available grocery pack.')
    const count = action.quantity === undefined ? 1 : action.quantity
    if (!isShopQuantity(count) || count > shopQuantityLimit(item) || (action.packSize !== undefined && action.quantity !== undefined)) {
      return rejected('Choose an available purchase quantity.')
    }
    if (action.store && (!match.advancedFood || item.kind !== 'meal' || !['poutine','pizza','tom'].includes(seat.location))) {
      return rejected('This meal cannot be saved for later.')
    }
    if (isRetailKind(item.kind)) {
      const transportBlock = transportPurchaseBlock(seat,item,transportOptions(match,seat))
      if (transportBlock) return rejected(transportBlock)
      const receipt = runRetailPurchase(seat,item,match.week,1,retailOptions(match,seat))
      if (!receipt.ok) return rejected(receipt.reason)
      recordPurchaseSpend(seat,receipt.amount,retailSpendingBucket(item,seat.location))
      if (receipt.studied) (seat.ledger.booksStudied ??= []).push(receipt.studied)
      equipTransportPurchase(seat,item)
      const article = receipt.newspaper ? newspaperHeadline(match.week,match.town.news ?? match.town.events?.news) : undefined
      return accepted(`${receipt.message} Paid ${money(receipt.amount)}.`,
        {amount:receipt.amount,exhausted:!seat.minutes,...(article ? {newspaper:{week:match.week,headline:article}} : {})})
    }
    const vendor = venueEventBlock(match.town.events,seat.location)
    if (vendor) return rejected(vendor)
    const inventory = prepareInventory(seat)
    const stored = item.kind === 'cold' || item.kind === 'pantry' || action.store
    const pantry = stored && storageOf(item) === 'pantry'
    const quantity = (action.packSize ?? ('quantity' in item ? item.quantity ?? 1 : 1))*count
    if (item.bulkPantry && inventory.stock.some(pack=>pack.item.bulkPantry)) return rejected('Finish your existing bulk pantry pack first.')
    if (pantry && storageUsed(inventory,'pantry') + quantity > pantryCapacity) {
      return rejected('Pantry is full. Eat or discard food to make room.')
    }
    const price = packPrice(match,item,action.packSize,count)
    const minutes = (item.dineInTicks ?? 0)*30
    if (minutes && !seat.minutes) return rejected('No time left this week.')
    if (seat.cash < price) return rejected(`You need ${money(price)} for this purchase.`)
    seat.cash -= price
    recordPurchaseSpend(seat,price,retailSpendingBucket(item,seat.location))
    if (minutes) spendActionTime(seat,minutes,'due to last week’s order at ' + (locationById.get(seat.location)?.name ?? seat.location))
    let result = 'Eaten now.'
    if (item.kind === 'appliance') {
      const installed = storePurchasedAppliances(seat,item,count,price)
      result = installed ? 'Installed at home.' : 'Stored in My Belongings.'
      if (installed && count > 1) result += ' Extra copies stored in My Belongings.'
      seat.happiness = Math.min(100,seat.happiness+item.happiness)
      if (item.capacity) {
        const {coldUsed,coldCapacity} = foodProjection(seat,false)
        result += ` Food Capacity: ${coldUsed}/${coldCapacity}.`
      }
    } else if (stored) {
      storeFood(inventory,{...item,quantity})
      const {coldUsed,coldCapacity,pantryUsed} = foodProjection(seat,false)
      result = pantry ? `Stored in your pantry. Added ${quantity} ${quantity === 1 ? 'meal' : 'meals'}. Pantry space: ${pantryUsed}/${pantryCapacity}.`
        : `Saved ${quantity} ${quantity === 1 ? 'meal' : 'meals'} in cold storage. Food Capacity: ${coldUsed}/${coldCapacity}.`
      if (!pantry && coldUsed > coldCapacity) result += ' Food above capacity spoils at the start of your next turn.'
    } else eat(seat,item)
    const purchased = count === 1 ? item.name : `${count} × ${item.name}`
    return accepted(`Bought ${purchased} for ${money(price)}. ${result}`,{amount:price,exhausted:!seat.minutes})
  }
  if (action.type === 'useGear' || action.type === 'chooseCostume') {
    if (action.quoteVersion !== seat.version) return rejected('Your belongings changed. Select the item again.')
    if (seat.location !== seat.home) return rejected('Manage belongings at home.')
    if (action.type === 'chooseCostume') {
      return chooseCostume(seat.retail ??= initialRetail(),action.item) ? accepted('Costume selection saved.') : rejected('That costume is unavailable.')
    }
    const item = productById(action.item)
    if (!item) return rejected('That item is unavailable.')
    const result = useRetailGear(seat,itemForMatch(match,item),retailOptions(match,seat))
    return result.ok ? accepted(result.message,{exhausted:!seat.minutes}) : rejected(result.reason)
  }
  if (action.type === 'setTravelMode' || action.type === 'choosePhoneTravelMode' || action.type === 'rememberPhoneTravelMode' ||
      action.type === 'hireChauffeur' || action.type === 'repairScooter' || action.type === 'repairBike') {
    if (action.quoteVersion !== seat.version) return rejected('The transport offer changed. Review it again.')
    const result = runTransportAction(seat,action,match.week,transportOptions(match,seat))
    if (!result.ok) return rejected(result.reason)
    if (result.amount) {
      if (action.type === 'hireChauffeur' ||
          ((action.type === 'setTravelMode' || action.type === 'choosePhoneTravelMode') && action.mode === 'chauffeur')) {
        recordChauffeurFee(seat,result.amount)
      } else if (balancedMatch(match)) recordPurchaseSpend(seat,result.amount,'shoppingPurchases')
      else seat.ledger.fares += result.amount
    }
    return accepted(result.message,{amount:result.amount,exhausted:!seat.minutes})
  }
  if (action.type === 'fileJobApplication' || action.type === 'acceptJobOffer' || action.type === 'watchJob') {
    if (action.quoteVersion !== seat.version) return rejected('The hiring quote changed. Review it again.')
    return fileHiringAction(match,seat,action)
  }
  if (action.type === 'payClubCover' || action.type === 'relaxAtClub' || action.type === 'workClub') {
    if (action.quoteVersion !== seat.version) return rejected('The club offer changed. Review it again.')
    return clubAction(match,seat,action)
  }
  if (action.type === 'cbcTip' || action.type === 'cbcCorrection' || action.type === 'cbcHardship' || action.type === 'cbcRival') {
    if (action.quoteVersion !== seat.version) return rejected('The Press Desk offer changed. Review it again.')
    const result = runNewsAction(seat,match.newsDesk ??= initialNewsDesk(),activeSeats(match),action,match.week,newsEnvironment(match,()=>chance(match,seat)))
    if (!result.ok) return rejected(result.reason)
    const opening = result.emergency && match.emergencyOpenings?.[result.emergency.jobId]
    if (opening && result.emergency) opening.through = result.emergency.through
    return accepted(result.message,{amount:result.amount,exhausted:!seat.minutes,newsSpeech:result.speech})
  }
  if (action.type === 'setAutoEat') {
    prepareInventory(seat).autoEat = action.enabled
    return accepted(action.enabled ? 'Auto Eat is on.' : 'Auto Eat is off.')
  }
  if (action.type === 'setBetterJobAlerts') {
    if (!hiringRules.remoteEnabled()) return rejected('Visit the Employment Office for job openings.')
    const phone = seat.delivery?.phone
    if (!phone || phone.itemId === 'basic-phone' || seat.location === parkHome) {
      return rejected('Better Job Alerts requires a service phone outside West End Park.')
    }
    phone.betterJobAlerts = action.enabled
    return accepted(action.enabled ? 'Better Job Alerts is on.' : 'Better Job Alerts is off.')
  }
  if (action.type === 'depositSavings' || action.type === 'withdrawSavings' || action.type === 'buyShares' ||
      action.type === 'sellShares' || action.type === 'requestLoan' || action.type === 'payLoan') {
    if (!canBank(seat)) return rejected('Go to Trusty Dollars Bank or the library computer to use banking.')
    if (action.quoteVersion !== seat.version) return rejected('The banking quote changed. Review it again.')
    const wallet = {cash:seat.cash,bank:seat.bank ??= newBankAccount()}
    const receipt = runBankAction(wallet,action,quotesFor(match),match.week,loanFor(match,seat))
    if (receipt.ok) seat.cash = wallet.cash
    return receipt
  }
  if (action.type === 'repairAppliance') {
    if (action.quoteVersion !== seat.version) return rejected('The repair offer changed. Review it again.')
    if (seat.location !== seat.home || seat.home === parkHome) return rejected('Repair appliances at a powered home.')
    const result = repairAppliance(seat,action.copy)
    if (result.ok && result.amount !== undefined) recordPurchaseSpend(seat,result.amount,'shoppingPurchases')
    return result
  }
  if (action.type === 'pawnAppliance' || action.type === 'sellAppliance' || action.type === 'redeemPawn' || action.type === 'buyPawn') {
    if (seat.location !== 'pawn') return rejected('Visit Pawn Again to trade or redeem an appliance.')
    if (action.quoteVersion !== seat.version) return rejected('The pawn offer changed. Review it again.')
    const result = runPawnAction(seat,match.pawnMarket ??= pawnMarketFor(match),action,match.week,pawnRates(match))
    if (result.ok) {
      if (action.type === 'buyPawn') recordPurchaseSpend(seat,result.amount,'shoppingPurchases')
      else if (action.type === 'pawnAppliance') seat.ledger.pawnAdvances = (seat.ledger.pawnAdvances ?? 0) + result.amount
      else if (action.type === 'sellAppliance') seat.ledger.pawnSales = (seat.ledger.pawnSales ?? 0) + result.amount
      else {
        seat.ledger.purchases += result.amount
        seat.ledger.pawnRedemptions = (seat.ledger.pawnRedemptions ?? 0) + result.amount
      }
    }
    return result
  }
  if (action.type === 'buyPhone' || action.type === 'phoneService' || action.type === 'activatePhone' || action.type === 'deliveryTip' ||
      action.type === 'orderFood' || action.type === 'scheduleFood' || action.type === 'cancelFood' || action.type === 'orderPackage') {
    if (action.quoteVersion !== seat.version) return rejected('The delivery or phone quote changed. Review it again.')
    const result = runDeliveryAction(seat,action,match.week,{...deliveryOptions(match,seat),random:() => chance(match,seat)})
    if (!result.ok) return rejected(result.reason)
    recordDelivery(match,seat,result,action.type === 'phoneService')
    return accepted(result.message,{amount:result.amount,refund:result.refund,exhausted:!seat.minutes})
  }
  if (action.type === 'watchFilm' || action.type === 'medicalVisit' || action.type === 'casinoWager' || action.type === 'casinoBuffet') {
    if (action.quoteVersion !== seat.version) return rejected('The service quote changed. Review it again.')
    const priorHealth = seat.health
    const priorDamage = seat.lastingDamage ?? 0
    const result = serviceResult(seat,action,match.seed,match.week,() => chance(match,seat),base=>marketPrice(base,match.town.events?.market),balancedMatch(match))
    if (!result.ok) return rejected(result.message)
    const {amount,minutes,payout,art,casinoValues,consultation,film} = result
    seat.cash += (payout ?? 0)-amount
    if (action.type !== 'casinoWager') recordPurchaseSpend(seat,amount,action.type === 'casinoBuffet' ? 'foodPurchases' : 'shoppingPurchases')
    if (film) (seat.ledger.filmsWatched ??= []).push(film)
    if (action.type === 'medicalVisit' && action.treatment === 'doctor' && (priorDamage || seat.health > priorHealth)) {
      seat.ledger.doctorTreatment = {paid:amount,restored:seat.health-priorHealth,clearedDamage:priorDamage}
    }
    const happinessBeforeBuffet = seat.happiness
    if (action.type === 'casinoBuffet') eat(seat,buffetMeal)
    const timeReason = film ? 'due to last week’s screening of ' + film.title
      : action.type !== 'medicalVisit' ? 'due to last week’s casino visit'
      : action.treatment === 'doctor' ? 'because of last week’s doctor wait' : 'due to last week’s dietician visit'
    const carry = spendActionTime(seat,minutes,timeReason)
    return accepted(result.message + (carry ? ` ${duration(carry)} carries into next week.` : ''),
      {amount,payout,art,casinoValues,exhausted:!seat.minutes,...(consultation ? {consultation} : {}),
        ...(action.type === 'casinoBuffet' ? {buffetHappinessGain:Number((seat.happiness-happinessBeforeBuffet).toFixed(4))} : {})})
  }
  if (action.type === 'eatStock' || action.type === 'discardStock') {
    if (seat.location !== seat.home) return rejected('Manage stored food at your own home.')
    const inventory = prepareInventory(seat)
    const entry = inventory.stock.find(item => item.id === action.entry)
    if (!entry) return rejected('This food is no longer in your belongings.')
    useStock(inventory,entry)
    if (action.type === 'discardStock') {
      const discards = seat.ledger.foodDiscarded ??= {}
      const discarded = discards[entry.item.id] ??= {name:entry.item.name,quantity:0}
      discarded.quantity++
      return accepted(`Discarded one meal of ${entry.item.name}.`)
    }
    eat(seat,entry.item)
    return accepted(`Ate ${entry.item.name}.`)
  }
  if (action.type === 'scheduleLease' || action.type === 'prepayRent' || action.type === 'payRentArrears') {
    if (action.quoteVersion !== seat.version) return rejected('The housing quote changed. Review it again.')
    if (action.type === 'scheduleLease') {
      if (!isApartment(action.home)) return rejected('Select an apartment.')
      const payment = scheduleLease(seat,match.week,action.home,base=>marketPrice(base,match.town.events?.market),balancedMatch(match))
      if (!payment.ok) return rejected(payment.reason)
      seat.ledger.leasePaid = (seat.ledger.leasePaid ?? 0) + payment.amount
      const {home,moveWeek,dueWeek} = payment.move
      return accepted(`Paid ${money(payment.amount)}. Move to ${locationById.get(home)!.name} in Week ${moveWeek}. Next rent is due in Week ${dueWeek}.`,{amount:payment.amount})
    }
    if (action.type === 'prepayRent') {
      if (action.remote && !remoteRent(seat)) return rejected('Remote rent payments require a Fewster Smart or online computer access.')
      const payment = prepayRent(seat,match.week,action.remote)
      if (!payment.ok) return rejected(payment.reason)
      seat.ledger.prepaid = (seat.ledger.prepaid ?? 0) + payment.rent
      seat.ledger.arrearsPaid = (seat.ledger.arrearsPaid ?? 0) + payment.overdue
      return accepted(`Paid ${money(payment.amount)}. Next rent is due in Week ${payment.nextDueWeek}.`,{amount:payment.amount})
    }
    const payment = payRentArrears(seat,match.week,action.amount)
    if (!payment.ok) return rejected(payment.reason)
    seat.ledger.arrearsPaid = (seat.ledger.arrearsPaid ?? 0) + payment.amount
    return accepted(`Paid ${money(payment.amount)} toward rent arrears. ${money(housingFor(seat,match.week).arrears)} remains.`,{amount:payment.amount})
  }
  if (action.type === 'work' || action.type === 'workForWeek') {
    const job = heldJob(match,seat)
    const allWeek = action.type === 'workForWeek'
    if (job.venue === 'bare') return clubAction(match,seat,{type:'workClub',allWeek})
    const blocked = ordinaryWorkBlock(match,seat)
    if (blocked) return rejected(blocked)
    if (!hasRetailWorkAttire(seat.retail ?? initialRetail(),job)) return rejected('You need suitable work clothes from Threads.')
    const before = seat.minutes
    const notes:string[] = []
    const history = seat.workHistory ??= []
    const previousMinutes = history.reduce((total,shift) =>
      shift.week === match.week && shift.job === job.id ? total+shift.minutes : total,0)
    let paidMinutes = previousMinutes
    let wages = 0
    do {
      const minutes = workShiftMinutes(seat.minutes)
      seat.minutes -= minutes
      const paid = Math.round(job.hourly*(paidMinutes+minutes)/60)-Math.round(job.hourly*paidMinutes/60)
      paidMinutes += minutes
      wages += paid
      history.push({job:seat.job,minutes,week:match.week,paid})
      const injury = workInjury(job,minutes,() => chance(match,seat))
      if (injury) {
        noteNewsHardship(seat,match.week)
        const beforeHealth = seat.health
        seat.lastingDamage = Math.min(100,(seat.lastingDamage ?? 0) + injury.lasting)
        seat.health = Math.max(0,Math.min(100-seat.lastingDamage,seat.health-injury.damage))
        ;(seat.ledger.workInjuries ??= []).push({job:job.id,message:injury.message,healthLost:Math.max(0,beforeHealth-seat.health)})
        notes.push(injury.message)
      }
    } while (allWeek && seat.minutes > 0)
    const minutes = before-seat.minutes
    seat.cash += wages
    seat.ledger.wages += wages
    seat.ledger.minutesWorked += minutes
    return accepted([`Worked ${duration(minutes)} and earned ${money(wages)}.`,...notes].join(' '),
      {amount:wages,exhausted:!seat.minutes})
  }
  if (action.type === 'studyCourse') {
    if (seat.location !== 'uni') return rejected('Study at Bovine University.')
    if (action.quoteVersion !== seat.version) return rejected('The study offer changed. Review the course again.')
    const education = seat.education ??= initialEducation()
    const raw = courseOffer(education,action.course,seat.cash,seat.minutes,match.studyPercent ?? 100,undefined,
      base=>marketPrice(base,match.town.events?.market))
    const study = raw && retailStudyQuote(seat.retail,raw.minutes,raw.subject)
    const offer = raw && study && {...raw,minutes:study.minutes}
    if (!offer || !studyLevel(education,offer)) return rejected(offer?.blocked ?? 'Choose an available course.')
    seat.cash -= offer.price
    seat.ledger.tuition = (seat.ledger.tuition ?? 0) + offer.price
    const carry = spendActionTime(seat,offer.minutes,'due to last week’s study session')
    if (study) commitRetailStudy(seat.retail,study)
    const progress = offer.progress + 1
    ;(seat.ledger.coursesStudied ??= {})[offer.id] = {subject:offer.subject,progress,levels:offer.levels}
    if (study?.bookMinutes) seat.ledger.bookMinutesSaved = (seat.ledger.bookMinutesSaved ?? 0) + study.bookMinutes
    const outcome = progress === offer.levels ? 'Completed ' : 'Studied '
    return accepted(`${outcome}${offer.subject}. Level ${progress}/${offer.levels}.` +
      (offer.price ? ` Paid ${money(offer.price)} tuition.` : '') +
      (carry ? ` ${duration(carry)} carries into next week.` : ''),
      {amount:offer.price,exhausted:!seat.minutes})
  }
  if (action.type === 'careerPlan') {
    if (action.quoteVersion !== seat.version) return rejected('The career plan changed. Review it again.')
    if (action.job === null) {
      if (seat.location !== 'uni' || action.channel) return rejected('Clear your career plan at Bovine University.')
      delete seat.careerPlanJob
      return accepted('Career plan cleared.')
    }
    if (action.channel) {
      const blocked = onlineAccess(seat,action.channel,hiringEnvironment(match))
      if (blocked) return rejected(blocked)
    } else if (seat.location !== 'employment') return rejected('Choose a career plan from a job listing.')
    if (!isJob(action.job)) return rejected('Choose a listed job for your career plan.')
    if (!hasEducationRequirements(jobs[action.job])) return rejected('This job has no education requirements.')
    seat.careerPlanJob = action.job
    return accepted(`Career plan saved for ${jobs[action.job].title}.`)
  }
  if (action.type === 'applyJob') {
    if (seat.location !== 'employment') return rejected('Apply at the Employment Office.')
    if (!isJob(action.job)) return rejected('Choose an available job.')
    if (action.quoteVersion !== seat.version) return rejected('The offer changed. Review the job again.')
    if (match.marketWages && action.job === seat.job) {
      if (!seat.minutes) return rejected('No time left this week.')
      const carry = spendActionTime(seat,officeMinutes,'due to last week’s raise request')
      const rate = jobForMatch(match,jobs[seat.job]).hourly
      const held = heldJob(match,seat).hourly
      const raised = rate > held
      if (raised) seat.contractedHourly = rate
      const result = raised ? `Raise approved! Your pay goes from ${money(held)}/h to ${money(rate)}/h starting with your next shift.`
        : rate < held ? `No raise. You're lucky to be making ${money(held)}/h. We're offering ${money(rate)}/h today.`
        : `No raise today. You're already earning the going rate of ${money(held)}/h.`
      return accepted(result + (carry ? ` ${duration(carry)} carries into next week.` : ''),{raised,exhausted:!seat.minutes})
    }
    if (scarceSeniorJob(jobs[action.job])) {
      return fileHiringAction(match,seat,{type:'fileJobApplication',job:action.job,channel:'office',vacancyVersion:action.vacancyVersion})
    }
    return fileApplication(match,seat,action.job,action.vacancyVersion)
  }
  if (action.type === 'garbage') {
    if (!hasGarbage(seat.location) || seat.minutes <= 0) return rejected('No time to search the garbage here.')
    const carry = spendActionTime(seat,HALF_HOUR,'due to last week’s search for food in the garbage')
    const result = resolveGarbage(seat,()=>chance(match,seat),balancedMatch(match))
    if (result.found) eat(seat,{diet:0,happiness:0})
    const mealStatus = result.found ? ` Meals this week ${seat.ledger.meals.length}/${weeklyMealsRequired(seat.retail)}.` : ''
    return accepted(result.message+mealStatus+(carry ? ` ${duration(carry)} carries into next week.` : ''),{exhausted:!seat.minutes})
  }
  if (action.type === 'relax' || action.type === 'relaxForWeek') {
    const atHome = seat.location === seat.home && isApartment(seat.home)
    if (!(atHome || seat.location === parkHome || seat.location === 'river-park') || seat.minutes <= 0) {
      return rejected('Relaxing is unavailable here.')
    }
    const minutes = action.type === 'relaxForWeek' ? seat.minutes : Math.min(480,seat.minutes)
    seat.minutes -= minutes
    seat.happiness = Number(Math.min(100,seat.happiness + 2*minutes/480).toFixed(4))
    let muggings = 0
    if (seat.location === parkHome) {
      for (let remaining = minutes; remaining > 0; remaining -= 480) {
        if (chance(match,seat) < parkMugging.chance) muggings++
      }
    }
    if (muggings) {
      const loss = Math.min(seat.cash,parkMugging.loss*muggings)
      seat.cash -= loss
      seat.ledger.muggingLosses = (seat.ledger.muggingLosses ?? 0)+loss
      noteNewsHardship(seat,match.week)
      return accepted(`You relaxed and were mugged ${muggings === 1 ? 'once' : `${muggings} times`}. Lost ${money(loss)}.`,{exhausted:!seat.minutes})
    }
    return accepted('You relaxed.',{exhausted:!seat.minutes})
  }
  // apply() returns stored receipts before running a fresh command.
  if (action.type === 'claimJob') return rejected('Apply for Stockroom Clerk at the Employment Office.')
  if (action.type === 'endWeek' || action.type === 'closeVenue') {
    leaveCasino(seat)
    if (action.type === 'endWeek' || endsOnVenueExit(seat)) {
      settle(match,seat)
      return accepted('Week settled.',{settled:true})
    }
    return accepted('Venue closed.')
  }
  return rejected('Unknown action.')
}

export function hardshipUpdatePending(seat:Pick<Seat,'cbcNotices'|'dismissedWeeklyNotices'|'weeklyNoticesClosed'>) {
  return !seat.weeklyNoticesClosed && !seat.dismissedWeeklyNotices?.cbc &&
    Boolean(seat.cbcNotices?.some(notice => notice.hardshipFollowUp))
}

function commandKey(command: Command) {
  const {id:_, ...fields} = command
  return JSON.stringify(Object.entries(fields).sort(([a],[b]) => a.localeCompare(b)))
}

export function apply(state: Match, command: Command, now: number): {state:Match; receipt:Receipt} {
  const {seat:id, week, id:commandId} = command
  if (!Number.isInteger(id) || !state.seats[id-1] || !commandId || commandId.length > 96) {
    return {state, receipt:rejected('Invalid command.')}
  }
  const key = commandKey(command)
  const recordId = `${id}:${commandId}`
  const existing = state.receipts[recordId]
  if (existing) return {state, receipt:existing.key === key ? {...existing.receipt} : rejected('Command ID already used.')}
  if (week !== state.week) return {state,receipt:rejected('This week has already ended.')}
  const next = structuredClone(state)
  const seat = next.seats[id-1]
  const receipt = run(next,seat,command,now)
  if (!receipt.ok) return {state,receipt}
  const prior = state.seats[id-1]
  if (prior.phase === 'playing' && prior.minutes > 0 && seat.minutes === 0) seat.timeExhaustedWeek = week
  if (command.type === 'acknowledgeWeek' || command.type === 'travel' || command.type === 'closeVenue') {
    seat.weeklyNoticesClosed = true
  }
  if (command.type !== 'dismissWeeklyNotice') seat.version++
  next.receipts[recordId] = {key,receipt}
  return {state:next,receipt:{...receipt}}
}

