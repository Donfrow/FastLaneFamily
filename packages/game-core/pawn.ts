import {catalog, foodProjection, inventoryFor, prepareInventory, storeAppliance, type ApplianceCopy, type InventoryOwner, type Product} from './inventory.ts'
import {money} from './currency.ts'
import {pawnPhones, phoneTradeGoods, receivePhone, removeTradePhone, type DeliveryOwner, type Phone} from './delivery.ts'
import {balancedItemPrice} from './economy.ts'

type PawnTicket = {id:number; copy:ApplianceCopy; phone?:Phone; loan:number; payoff:number; dueWeek:number}
type Listing = {
  id:number
  item:Product
  price:number|null
  availableWeek:number
  expiresWeek:number|null
  version:number
}
export type PawnMarket = {lastPreparedWeek:number; nextId:number; listings:Listing[]}
export type PawnWallet = {tickets:PawnTicket[]; notices:string[]}
type PawnOwner = DeliveryOwner & {pawn?:PawnWallet}
type PawnRates = {percent?:number; price?:(base:number)=>number; balanced?:boolean}

const loanWeeks = 4
const randomLimit = 6


export function initialPawnMarket():PawnMarket {
  return {lastPreparedWeek:0,nextId:1,listings:[]}
}

export function initialPawnWallet():PawnWallet {
  return {tickets:[],notices:[]}
}

function prepareWallet(owner:PawnOwner):PawnWallet {
  return owner.pawn ??= initialPawnWallet()
}

function eligibleProduct(item:Product):boolean {
  return (item.kind === 'appliance' || item.kind === 'phone') && item.price > 0
}

function eligibleCopy(copy:ApplianceCopy):boolean {
  return eligibleProduct(copy.item) && (copy.condition === undefined || copy.condition === 'working')
}

function ownedOffer(copy:ApplianceCopy, rates:PawnRates) {
  const paid = copy.paidPrice ?? Math.round(copy.item.price*70/100)
  const basis = rates.balanced ? Math.min(paid,copy.item.price,rates.price?.(copy.item.price) ?? copy.item.price) : paid
  const rate = 0.25 + Math.max(-0.05,Math.min(0.05,(rates.percent ?? 0)/600))
  const loan = Math.round(basis*rate)
  const sale = Math.round(basis*(rate+0.10))
  const payoff = Math.round(loan*140/100)
  return {loan,sale,payoff}
}

function resalePrice(item:Product,rates:PawnRates,minimum = 0) {
  return Math.max(minimum,Math.round(item.price*55/100),Math.round((rates.price?.(item.price) ?? item.price)*65/100))
}

function list(market:PawnMarket,item:Product,availableWeek:number,expiresWeek:number|null,rates:PawnRates,minimum = 0) {
  const available = availableWeek <= market.lastPreparedWeek
  market.listings.push({
    id:market.nextId++,item,availableWeek,expiresWeek,
    price:available ? resalePrice(item,rates,minimum) : null,version:available ? 1 : 0,
  })
}

function weeklyDraw(seed:number,week:number) {
  let index = 0
  return () => {
    let value = seed ^ 0x05f27f31 ^ Math.imul(week,0x9e3779b1) ^ Math.imul(++index,0x85ebca6b)
    value = Math.imul(value^(value>>>16),0x7feb352d)
    value = Math.imul(value^(value>>>15),0x846ca68b)
    return ((value^(value>>>16))>>>0)/4294967296
  }
}

function availableAppliances(retained:Set<string>, balanced = false) {
  const appliances = ['wally','best','dave','bulk'].flatMap(venue=>catalog(venue).filter(eligibleProduct))
  const goods = [...(balanced ? appliances.map(item=>({...item,price:balancedItemPrice(item.id,item.price)})) : appliances),
    ...pawnPhones(balanced)]
  return [...new Map(goods.map(item=>[item.id,item])).values()].filter(item=>!retained.has(item.id))
}

export function preparePawnWeek(market:PawnMarket,owners:readonly PawnOwner[],week:number,seed:number,rates:PawnRates={}) {
  if (week <= market.lastPreparedWeek) return
  market.lastPreparedWeek = week
  market.listings = market.listings.filter(listing => listing.expiresWeek === null || listing.expiresWeek > week)
  for (const listing of market.listings) {
    if (listing.price !== null || listing.availableWeek > week) continue
    listing.price = resalePrice(listing.item,rates)
    listing.version++
  }
  for (const owner of owners) {
    const wallet = prepareWallet(owner)
    wallet.notices = []
    wallet.tickets = wallet.tickets.filter(ticket => {
      if (ticket.dueWeek >= week) return true
      list(market,ticket.copy.item,week,null,rates,ticket.payoff+1)
      wallet.notices.push('Pawn Again put your '+ticket.copy.item.name+' up for sale after its pawn ticket expired.')
      return false
    })
  }

  const retained = new Set(market.listings.filter(listing => listing.expiresWeek !== null).map(listing => listing.item.id))
  const pool = availableAppliances(retained,rates.balanced)
  const limit = Math.min(4,randomLimit-retained.size,pool.length)
  const random = weeklyDraw(seed,week)
  const count = limit < 2 ? limit : 2+Math.floor(random()*(limit-1))
  for (let index = 0; index < count; index++) {
    const [item] = pool.splice(Math.floor(random()*pool.length),1)
    list(market,item,week,week+1+Math.floor(random()*2),rates)
  }
}

type AvailableListing = Listing & {price:number}

function isAvailable(listing:Listing,week:number):listing is AvailableListing {
  return listing.price !== null && listing.availableWeek <= week &&
    (listing.expiresWeek === null || week < listing.expiresWeek)
}

export function pawnProjection(owner:PawnOwner,market:PawnMarket,week:number,includeShop = true,rates:PawnRates={}) {
  const wallet = owner.pawn ?? initialPawnWallet()
  const tickets = wallet.tickets.filter(ticket => ticket.dueWeek >= week).map(({id,copy,loan,payoff,dueWeek}) => ({
    id,item:copy.item,loan,payoff,dueWeek,
  }))
  const listings = includeShop ? market.listings.filter(listing => isAvailable(listing,week)).map(listing => ({...listing})) : []
  if (!includeShop) return {owned:[],tickets,listings,notices:[...wallet.notices]}

  const inventory = inventoryFor(owner)
  const food = foodProjection(owner,false)
  const appliances = inventory.appliances.filter(eligibleCopy).map(copy => {
    const installed = food.appliances.some(appliance => appliance.id === copy.id && appliance.installed)
    const remaining = {...inventory,appliances:inventory.appliances.filter(appliance => appliance.id !== copy.id)}
    const coldCapacity = installed && copy.item.capacity
      ? foodProjection({home:owner.home,inventory:remaining},false).coldCapacity
      : food.coldCapacity
    return {
      id:copy.id,item:copy.item,installed,...ownedOffer(copy,rates),dueWeek:week+loanWeeks,
      coldCapacity,coldUsed:food.coldUsed,capacityChanges:coldCapacity !== food.coldCapacity,
    }
  })
  const phones = phoneTradeGoods(owner,week,rates.balanced).map(copy=>({id:copy.id,item:copy.item,installed:copy.index === 0,
    ...ownedOffer(copy,rates),dueWeek:week+loanWeeks,coldCapacity:food.coldCapacity,coldUsed:food.coldUsed,capacityChanges:false}))
  const owned = [...appliances,...phones]
  return {owned,tickets,listings,notices:[...wallet.notices]}
}

export type PawnAction =
  | {type:'pawnAppliance'|'sellAppliance'; copy:number}
  | {type:'redeemPawn'; ticket:number}
  | {type:'buyPawn'; listing:number; listingVersion:number}

export type PawnReceipt =
  | {ok:true; message:string; amount:number; itemId:string}
  | {ok:false; message:string}

function accepted(message:string,amount:number,item:Product):PawnReceipt {
  return {ok:true,message,amount,itemId:item.id}
}

function rejected(message:string):PawnReceipt {
  return {ok:false,message}
}

function inventoryHint(owner:PawnOwner,previousCapacity:number) {
  const {coldCapacity,coldUsed} = foodProjection(owner,false)
  if (coldCapacity === previousCapacity) return ''
  return ' Food Capacity after removal: '+coldUsed+'/'+coldCapacity+'.'
    +(coldUsed > coldCapacity ? ' Excess food spoils next turn.' : '')
}

function pawnOrSell(owner:PawnOwner,market:PawnMarket,copyId:number,week:number,pawning:boolean,rates:PawnRates):PawnReceipt {
  const inventory = inventoryFor(owner)
  const index = inventory.appliances.findIndex(candidate => candidate.id === copyId)
  const phone = phoneTradeGoods(owner,week,rates.balanced).find(good=>good.id === copyId)
  const copy:ApplianceCopy|undefined = inventory.appliances[index] ?? (phone && {id:phone.id,item:phone.item,paidPrice:phone.paidPrice})
  if (!copy || !eligibleCopy(copy)) return rejected('That item is no longer available to trade.')
  const {loan,sale,payoff} = ownedOffer(copy,rates)
  const amount = pawning ? loan : sale
  if (!Number.isSafeInteger(owner.cash+amount)) return rejected('That payment is too large.')
  const previousCapacity = foodProjection(owner,false).coldCapacity
  const heldPhone = phone ? removeTradePhone(owner,copyId,week) : undefined
  if (!phone) prepareInventory(owner).appliances.splice(index,1)
  owner.cash += amount
  let message:string
  if (pawning) {
    const dueWeek = week+loanWeeks
    prepareWallet(owner).tickets.push({id:market.nextId++,copy,phone:heldPhone,loan,payoff,dueWeek})
    message = 'Pawned '+copy.item.name+' for '+money(loan)+'. Redeem for '+money(payoff)+' through Week '+dueWeek+'.'
  } else {
    list(market,copy.item,week+1,null,rates)
    message = 'Sold '+copy.item.name+' for '+money(sale)+'. For sale starting Week '+(week+1)+'.'
  }
  return accepted(message+inventoryHint(owner,previousCapacity),amount,copy.item)
}

function buy(owner:PawnOwner,market:PawnMarket,id:number,version:number,week:number):PawnReceipt {
  const index = market.listings.findIndex(candidate => candidate.id === id)
  const listing = market.listings[index]
  if (!listing || !isAvailable(listing,week) || listing.version !== version) return rejected('That listing is no longer available.')
  const {price,item} = listing
  if (owner.cash < price) return rejected('You need '+money(price)+' to buy that appliance.')
  market.listings.splice(index,1)
  owner.cash -= price
  const storage = item.kind === 'phone' ? receivePhone(owner,item,week,price) :
    storeAppliance(owner,item,{paidPrice:price,condition:'working'}) ? 'Installed.' : 'Stored as a spare in My Belongings.'
  return accepted('Bought '+item.name+' for '+money(price)+'. '+storage,price,item)
}

function redeem(owner:PawnOwner,id:number,week:number):PawnReceipt {
  const wallet = owner.pawn
  if (!wallet) return rejected('That pawn ticket is no longer redeemable.')
  const index = wallet.tickets.findIndex(candidate => candidate.id === id)
  const ticket = wallet.tickets[index]
  if (!ticket || ticket.dueWeek < week) return rejected('That pawn ticket is no longer redeemable.')
  const {copy,payoff} = ticket
  if (owner.cash < payoff) return rejected('You need '+money(payoff)+' to redeem that appliance.')
  wallet.tickets.splice(index,1)
  owner.cash -= payoff
  const storage = copy.item.kind === 'phone' ? receivePhone(owner,copy.item,week,copy.paidPrice,ticket.phone) :
    storeAppliance(owner,copy.item,{id:copy.id,paidPrice:copy.paidPrice,condition:copy.condition}) ? 'Installed.' : 'Stored as a spare in My Belongings.'
  return accepted('Redeemed '+copy.item.name+' for '+money(payoff)+'. '+storage,payoff,copy.item)
}

export function runPawnAction(owner:PawnOwner,market:PawnMarket,action:PawnAction,week:number,rates:PawnRates={}):PawnReceipt {
  switch (action.type) {
    case 'pawnAppliance':
    case 'sellAppliance':
      return pawnOrSell(owner,market,action.copy,week,action.type === 'pawnAppliance',rates)
    case 'buyPawn':
      return buy(owner,market,action.listing,action.listingVersion,week)
    case 'redeemPawn':
      return redeem(owner,action.ticket,week)
  }
}

