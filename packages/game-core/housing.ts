export const parkHome = 'west-park'
export const parkMugging = {chance:0.25, loss:2000} as const
const period = 4
const grace = 6

const apartments = {
  slum: {name:'Slum Lord Apartments', rent:112000, happiness:0, comfort:0},
  gated: {name:'Gated Community Apartments', rent:130000, happiness:3, comfort:10},
} as const
export type Apartment = keyof typeof apartments
export const balancedApartmentRent:Readonly<Record<Apartment,number>> = {slum:96000,gated:168000}

export function isApartment(home: unknown): home is Apartment {
  return home === 'slum' || home === 'gated'
}

export const homeComfort = (home: string) => isApartment(home) ? apartments[home].comfort : home === parkHome ? -20 : 0
export const housingPowered = (home: string) => home !== parkHome

type Move = {home:Apartment; rent:number; moveWeek:number; dueWeek:number}
type Notice = {title:string; detail:string}
export type Housing = {
  rent:number|null
  dueWeek:number|null
  arrears:number
  currentDebt:number
  deadline:number|null
  wasEvicted:boolean
  move?:Move
  notices:Notice[]
}
type Resident = {home:string; location:string; cash:number; happiness:number; housing?:Housing}
type Quote = {blocked?:string}

export function initialHousing(home: string, week = 1, balanced = false): Housing {
  return {
    rent:isApartment(home) ? (balanced ? balancedApartmentRent[home] : apartments[home].rent) : null,
    dueWeek:isApartment(home) ? Math.ceil(week / period) * period : null,
    arrears:0, currentDebt:0, deadline:null, wasEvicted:false, notices:[],
  }
}

export function housingFor(owner: Resident, week: number, balanced = false) {
  return owner.housing ?? initialHousing(owner.home,week,balanced)
}

function prepare(owner: Resident, week: number) {
  return owner.housing ??= initialHousing(owner.home,week)
}

function rentalQuote(owner: Resident, housing: Housing, week: number, home: Apartment, price:(base:number)=>number,balanced:boolean): Move & Quote & {total:number; surcharge:number} {
  const rent = balanced ? balancedApartmentRent[home] : price(apartments[home].rent)
  const surcharge = housing.wasEvicted ? Math.round(rent * 0.2) : 0
  const moveWeek = (Math.floor(week / period) + 1) * period
  const total = rent + surcharge
  const blocked = owner.home === home || owner.location !== home ? 'Visit the apartment to sign its lease.'
    : housing.move ? 'A move is already scheduled.'
    : owner.cash < total ? 'You do not have enough cash to move in.' : undefined
  return {home,rent,surcharge,total,moveWeek,dueWeek:moveWeek + period,blocked}
}

function prepayQuote(owner: Resident, housing: Housing, remote = false) {
  if (housing.rent === null || housing.dueWeek === null) return
  const {rent} = housing
  const overdue = remote ? 0 : housing.currentDebt
  const total = rent + overdue
  const blocked = !remote && owner.location !== owner.home ? 'Pay advance rent at your apartment.'
    : owner.cash < total ? 'You do not have enough cash to pay in advance.' : undefined
  return {rent,overdue,total,nextDueWeek:housing.dueWeek + period,blocked}
}

export function housingProjection(owner: Resident, week: number, remote = false, price:(base:number)=>number = base=>base,balanced = false) {
  const housing = housingFor(owner,week,balanced)
  return {
    ...housing, powered:housingPowered(owner.home),
    leaseOffer:isApartment(owner.location) && owner.location !== owner.home
      ? rentalQuote(owner,housing,week,owner.location,price,balanced) : undefined,
    prepay:prepayQuote(owner,housing),
    remotePrepay:remote ? prepayQuote(owner,housing,true) : undefined,
  }
}

type Payment<T = object> = ({ok:true; amount:number} & T) | {ok:false; reason:string}

export function scheduleLease(owner: Resident, week: number, home: Apartment, price:(base:number)=>number = base=>base,balanced = false): Payment<{move:Move}> {
  const housing = owner.housing ??= initialHousing(owner.home,week,balanced)
  const {blocked,total,rent,moveWeek,dueWeek} = rentalQuote(owner,housing,week,home,price,balanced)
  if (blocked) return {ok:false,reason:blocked}
  const move = {home,rent,moveWeek,dueWeek}
  owner.cash -= total
  housing.move = move
  return {ok:true,amount:total,move}
}

function reduceArrears(housing: Housing, amount: number) {
  housing.arrears -= amount
  housing.currentDebt = Math.max(0,housing.currentDebt - amount)
  if (!housing.currentDebt) housing.deadline = null
}

export function prepayRent(owner: Resident, week: number, remote = false): Payment<{rent:number; overdue:number; nextDueWeek:number}> {
  const housing = prepare(owner,week)
  const quote = prepayQuote(owner,housing,remote)
  if (!quote) return {ok:false,reason:'You do not have an active lease.'}
  const {blocked,total,rent,overdue,nextDueWeek} = quote
  if (blocked) return {ok:false,reason:blocked}
  owner.cash -= total
  reduceArrears(housing,overdue)
  housing.dueWeek = nextDueWeek
  return {ok:true,amount:total,rent,overdue,nextDueWeek}
}

export function payRentArrears(owner: Resident, week: number, requested?:number): Payment {
  if (requested !== undefined && (!Number.isSafeInteger(requested) || requested <= 0)) {
    return {ok:false,reason:'Choose a positive arrears payment.'}
  }
  const housing = prepare(owner,week)
  const amount = Math.min(requested ?? owner.cash, owner.cash, housing.arrears)
  if (!Number.isSafeInteger(amount) || amount <= 0) return {ok:false,reason:'No arrears payment is available.'}
  owner.cash -= amount
  reduceArrears(housing,amount)
  return {ok:true,amount}
}

export function settleHousing(owner: Resident, week: number) {
  const housing = prepare(owner,week)
  housing.notices = []
  let rentDue = 0
  let rentPaid = 0
  let evicted = false
  if (isApartment(owner.home) && housing.rent !== null && housing.dueWeek !== null) {
    owner.happiness = Math.min(100,owner.happiness + apartments[owner.home].happiness)
    if (week >= housing.dueWeek) {
      rentDue = housing.rent
      rentPaid = Math.min(owner.cash,rentDue)
      owner.cash -= rentPaid
      housing.dueWeek += period
      const shortage = rentDue - rentPaid
      if (shortage > 0) {
        housing.arrears += shortage
        housing.currentDebt += shortage
        housing.deadline ??= week + grace
      }
    }
    evicted = housing.currentDebt > 0 && housing.deadline !== null && week >= housing.deadline && housing.move?.moveWeek !== week + 1
    if (evicted) {
      owner.home = parkHome
      housing.wasEvicted = true
      housing.rent = null
      housing.dueWeek = null
      housing.deadline = null
      housing.currentDebt = 0
      housing.notices.push({
        title:'Evicted to West End Park',
        detail:'Your apartment rent remained overdue for six weeks. Your outstanding rent is still owed.',
      })
    }
  }
  return {rentDue,rentPaid,evicted}
}

export function activateLease(owner: Resident, week: number) {
  const housing = prepare(owner,week)
  const move = housing.move
  if (!move || move.moveWeek > week) return
  owner.home = move.home
  housing.rent = move.rent
  housing.dueWeek = move.dueWeek
  housing.currentDebt = 0
  housing.deadline = null
  delete housing.move
  housing.notices.push({
    title:'Moved to ' + apartments[move.home].name,
    detail:'Your belongings moved with you. Next rent is due in Week ' + move.dueWeek + '.',
  })
}

export function noteParkTheft(owner: Resident, week: number, items: string[]) {
  if (!items.length) return
  prepare(owner,week).notices.push({
    title:'Theft at West End Park',
    detail:'Missing belongings include ' + [...new Set(items)].join(', ') + '.',
  })
}

