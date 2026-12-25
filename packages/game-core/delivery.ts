import {housingPowered, parkHome} from './housing.ts'
import {money} from './currency.ts'
import {repairNotice} from './repair-notice.ts'
import {catalog, foodProjection, prepareInventory, storageOf, storeFood, type InventoryOwner, type Product} from './inventory.ts'
import {balancedItemPrice, balancedProduct} from './economy.ts'
import {retailBenefitBlock, type RetailOwner} from './retail.ts'

type PhoneModel = {id:string; name:string; price:number; venues:string[]; batteryWeeks?:number; smart?:boolean}
const basicPhone:PhoneModel = {id:'basic-phone',name:'Basic phone',price:0,venues:[]}
export const deliveryPhones:PhoneModel[] = [
  {id:'budget-cell-phone',name:'Fewster Flip Lite',price:8000,venues:['wally','best'],batteryWeeks:3},
  {id:'cell-phone',name:'Fewster Flip',price:15000,venues:['wally','best']},
  {id:'fewster-smart',name:'Fewster Smart',price:32000,venues:['best'],smart:true},
]
const phoneById = new Map([basicPhone,...deliveryPhones].map(item => [item.id,item]))
const planWeeks = 4
const foodMinutes = 60
export const deliveryTipPercents = [0,5,10,15,20,25,30,40] as const
type Tip = typeof deliveryTipPercents[number]
export type DeliveryCategory = 'meals' | 'groceries' | 'snacks'
type FoodEntry = {item:Product; venue:string; category:DeliveryCategory}
type PackageEntry = {item:Product; venue:string}
type Channel = 'phone' | 'computer'
type Service = 'renew' | 'repair' | 'battery'
export type Phone = {itemId:string; active:boolean; dueWeek:number|null; cracked:boolean; batteryDueWeek:number|null; batteryDead:boolean;
  copy?:number; paidPrice?:number; betterJobAlerts?:boolean; unused?:true}
type Payment = {subtotal:number; tip:number; tipPercent:Tip; total:number}
type Schedule = {itemId:string; dueWeek:number; payment?:Payment}
type PackageOrder = {id:number; itemId:string; dueWeek:number; home:string; channel:Channel; total:number; paidPrice:number;
  checkoutPhone?:number|null}

export type DeliveryWallet = {
  phone:Phone
  tips:Record<DeliveryCategory,Tip>
  zeroTipOrders:number
  randomDraw?:number
  missedMeals?:{dueWeek:number; message:string}[]
  schedule?:Schedule
  packages:PackageOrder[]
  nextPackageId:number
  hadService?:boolean
  sparePhones?:Phone[]
}

export type DeliveryOwner = InventoryOwner & {
  id?:number; location:string; cash:number; minutes:number; actionCarryover?:number; delivery?:DeliveryWallet
  retail?:RetailOwner['retail']
}

type DeliveryOptions = {
  balanced?:boolean
  random?:()=>number
  price?:(base:number)=>number
  warehouseClosed?:boolean
  workingComputer?:boolean
  vendorBlock?:(venue:string)=>string|undefined
  receiveAppliance?:(item:Product, source:{paidPrice:number; condition:'working'|'damaged'})=>void
  receiveGear?:(item:Product)=>string|undefined
  packageBlock?:(item:Product)=>string|undefined
}

export type DeliveryAction =
  | {type:'buyPhone'; itemId:string}
  | {type:'phoneService'; service:Service}
  | {type:'deliveryTip'; category:DeliveryCategory; percent:number}
  | {type:'orderFood'; itemId:string; single?:boolean}
  | {type:'scheduleFood'; itemId:string}
  | {type:'cancelFood'}
  | {type:'orderPackage'; itemId:string; channel:Channel}
  | {type:'activatePhone'; copy:number}

export type DeliveryEvent = {
  kind:'phone'|'food'|'package'
  message:string
  outcome?:'missed'|'stolen'|'canceled'|'damaged'
  amount?:number
  refund?:number
  minutes?:number
  refused?:boolean
  meal?:Product
  snack?:Product
  appliance?:{item:Product; paidPrice:number; condition:'working'|'damaged'}
}

type DeliveryResult = ({ok:true} & DeliveryEvent) | {ok:false; reason:string}

const restaurantVenues = ['tom','poutine','pizza']
const foodEntries = new Map<string,FoodEntry>()
for (const venue of [...restaurantVenues,'corner','wally','dollar','bulk']) {
  for (const item of catalog(venue)) {
    if (item.noDelivery || !['meal','cold','pantry','treat'].includes(item.kind)) continue
    const category = item.kind === 'meal' ? 'meals' : item.kind === 'treat' ? 'snacks' : 'groceries'
    foodEntries.set(item.id,{item,venue,category})
  }
}

const packageEntries = new Map<string,PackageEntry>()
for (const venue of ['wally','best','dave','bulk']) {
  for (const item of catalog(venue)) {
    if ((item.kind === 'appliance' || item.kind === 'gear') && !packageEntries.has(item.id)) packageEntries.set(item.id,{item,venue})
  }
}
for (const model of deliveryPhones) packageEntries.set(model.id,{item:phoneProduct(model),venue:model.venues[0]})

const marketPrice = (base:number, options:DeliveryOptions) => options.price?.(base) ?? base
const phoneModel = (phone:Phone | undefined) => phoneById.get(phone?.itemId ?? '') ?? basicPhone

function pricedItem<T extends {id:string;price:number}>(item:T, balanced = false):T {
  return balanced ? {...item,price:balancedItemPrice(item.id,item.price)} : item
}

function phoneProduct(model:PhoneModel, balanced = false):Product {
  const {id,name,price} = pricedItem(model,balanced)
  return {id,name,price,kind:'phone',category:'Phones',diet:0,happiness:0,description:'Works with a phone plan.'}
}

export function pawnPhones(balanced = false) {
  return deliveryPhones.map(model=>phoneProduct(model,balanced))
}

export function phonePossessionValue(owner:DeliveryOwner, balanced = false) {
  const wallet = owner.delivery
  if (!wallet) return 0
  const valueOf = (phone:Phone) => {
    const {price} = pricedItem(phoneModel(phone),balanced)
    return balanced ? Math.min(price,phone.paidPrice ?? price) : price
  }
  const active = wallet.phone.cracked || wallet.phone.batteryDead ? 0 : valueOf(wallet.phone)
  return active + (wallet.sparePhones ?? []).reduce((value,phone)=>value+valueOf(phone),0)
}

export function hasPendingScooter(owner:DeliveryOwner) {
  return owner.delivery?.packages.some(order=>packageEntries.get(order.itemId)?.item.scooterBreakChance) ?? false
}

export function initialDeliveryWallet():DeliveryWallet {
  return {
    phone:{itemId:basicPhone.id,active:false,dueWeek:null,cracked:false,batteryDueWeek:null,batteryDead:false},
    tips:{meals:0,groceries:0,snacks:0},zeroTipOrders:0,packages:[],nextPackageId:1,
  }
}

export function phoneServiceBlock(owner:DeliveryOwner, {smart=false,allowPark=false} = {}):string|undefined {
  const phone = owner.delivery?.phone
  const model = phoneModel(phone)
  if (smart && !model.smart) return 'Requires a Fewster Smart from Best Buyish.'
  if (!phone || model === basicPhone) return 'Requires a service phone from Wallymart or Best Buyish.'
  if (!allowPark && owner.location === parkHome) return 'This phone service is unavailable at West End Park.'
  if (phone.batteryDead) return 'Replace your phone battery.'
  if (!phone.active && phone.cracked) return 'Renew your phone plan and repair the screen.'
  if (!phone.active) return 'Renew your phone plan.'
  if (phone.cracked) return 'Repair your phone screen.'
}

export function mealDeliveryRisk(tipPercent:number, zeroTipOrders:number) {
  if (tipPercent >= 30) return 0
  const count = zeroTipOrders + Number(tipPercent === 0)
  return Math.max(0,Math.min(1,(count - 2) * 0.5)) * (30 - tipPercent) / 30
}

export function groceryDeliveryMinimumTip(quantity:number) {
  if (quantity >= 8) return 40
  if (quantity >= 6) return 25
  return quantity >= 4 ? 15 : 0
}

export function packageDeliveryRisk(home:string, kind:string) {
  if (home === parkHome) return {theft:0.8,damage:0}
  if (home === 'slum') return kind === 'appliance' ? {theft:0.2,damage:0.1} : {theft:0.35,damage:0}
  return {theft:0,damage:0}
}

function phoneTier(model:PhoneModel) {
  if (model === basicPhone) return 0
  if (model.smart) return 3
  return model.batteryWeeks ? 1 : 2
}

const legacyPhoneCopy = Number.MAX_SAFE_INTEGER

export function phoneTradeGoods(owner:DeliveryOwner, week:number, balanced = false) {
  const wallet = owner.delivery
  if (!wallet) return []
  return [wallet.phone,...(wallet.sparePhones ?? [])].flatMap((phone,index) => {
    const model = phoneModel(phone)
    if (model === basicPhone || phone.cracked || phone.batteryDead || (index && (phone.batteryDueWeek ?? Infinity) <= week)) return []
    return [{id:phone.copy ?? legacyPhoneCopy,item:phoneProduct(model,balanced),paidPrice:phone.paidPrice,phone,index}]
  })
}

export function removeTradePhone(owner:DeliveryOwner, copy:number, week:number) {
  const wallet = owner.delivery
  const match = phoneTradeGoods(owner,week).find(good=>good.id === copy)
  if (!match || !wallet) return
  if (match.index) wallet.sparePhones?.splice(match.index-1,1)
  else wallet.phone = initialDeliveryWallet().phone
  wallet.hadService = true
  return match.phone
}

export function loseParkPhones(owner:DeliveryOwner, stolen:()=>boolean) {
  const wallet = owner.delivery
  const lost:string[] = []
  if (!wallet) return lost
  const model = phoneModel(wallet.phone)
  if (model !== basicPhone && stolen()) {
    lost.push(model.name)
    wallet.phone = initialDeliveryWallet().phone
    wallet.hadService = true
  }
  wallet.sparePhones = wallet.sparePhones?.filter(phone=>{
    if (!stolen()) return true
    lost.push(phoneModel(phone).name)
    return false
  })
  return lost
}

export function phoneRoundEvent(owner:DeliveryOwner, random:()=>number, options:DeliveryOptions = {}) {
  const roll = random()
  if (roll < 0.04) {
    owner.cash += 800
    return {title:'Cash Turns Up on Laundry Day',message:'Laundry day. You found $8.00 in an old jacket.'}
  }
  const phone = owner.delivery?.phone
  if (roll >= 0.14 && roll < 0.17 && phone && phoneModel(phone) !== basicPhone && !phone.cracked) {
    const repair = Math.min(owner.cash,servicePrice(phone,'repair',options))
    owner.cash -= repair
    return {title:'Phone Screen Cracks',repair,message:repairNotice('Your phone screen cracked.',repair)}
  }
  if (roll >= 0.17 && roll < 0.21 && !phoneServiceBlock(owner)) {
    const loss = random() < 0.4 ? Math.min(owner.cash,1800) : 0
    owner.cash -= loss
    const message = loss ? 'A scam caller took '+money(loss)+' from you.' : 'You hung up on a scam caller.'
    return {title:'Scam Call Reported',message}
  }
}

function installPhone(wallet:DeliveryWallet, phone:Phone, week:number) {
  const {unused,...device} = phone
  if (!unused) {
    wallet.phone = {...device,active:device.active && (device.dueWeek ?? 0) > week,
      batteryDead:device.batteryDead || (device.batteryDueWeek ?? Infinity) <= week}
    return
  }
  const current = wallet.phone
  const plan = phoneModel(current) !== basicPhone ? current : undefined
  const batteryWeeks = phoneModel(device).batteryWeeks
  wallet.phone = {...device,active:plan?.active ?? true,dueWeek:plan?.dueWeek ?? week+planWeeks,
    betterJobAlerts:plan?.betterJobAlerts, batteryDueWeek:batteryWeeks ? week+batteryWeeks : null}
}

export function receivePhone(owner:DeliveryOwner, item:Product, week:number, paidPrice:number|undefined, previous?:Phone, checkoutPhone?:number|null) {
  const model = phoneById.get(item.id)
  if (!model || model === basicPhone) return 'This phone cannot be activated.'
  const wallet = owner.delivery ??= initialDeliveryWallet()
  const current = wallet.phone
  const phone:Phone = previous ? {...previous} : {itemId:item.id,active:false,dueWeek:null,
    cracked:false,batteryDead:false,batteryDueWeek:null,unused:true}
  phone.copy ??= prepareInventory(owner).nextId++
  phone.paidPrice = paidPrice
  wallet.hadService = true
  const changedSinceCheckout = checkoutPhone !== undefined && phoneModel(current) !== basicPhone &&
    (current.copy ?? legacyPhoneCopy) !== checkoutPhone
  if (changedSinceCheckout || phoneTier(phoneModel(current)) >= phoneTier(model)) {
    (wallet.sparePhones ??= []).push(phone)
    return 'Stored as a spare in My Belongings.'
  }
  installPhone(wallet,phone,week)
  return 'Activated as your current phone.'
}

function activatePhoneBlock(owner:DeliveryOwner, phone:Phone) {
  if (owner.location !== owner.home) return 'Activate spare phones at home.'
  const current = owner.delivery?.phone
  if (current?.itemId === phone.itemId && !current.cracked && !current.batteryDead) return 'This model is already in use.'
}

function phoneOffer(owner:DeliveryOwner, model:PhoneModel, options:DeliveryOptions) {
  const price = marketPrice(pricedItem(model,options.balanced).price,options)
  let blocked = options.vendorBlock?.(owner.location)
  if (!model.venues.includes(owner.location)) blocked = 'Visit a store that sells this phone.'
  else if (phoneTier(phoneModel(owner.delivery?.phone)) >= phoneTier(model)) blocked = 'Already own this tier or better.'
  else if (!blocked && owner.cash < price) blocked = 'Needs ' + money(price) + '.'
  return {...model,price,blocked}
}

function serviceOffer(owner:DeliveryOwner, service:Service, options:DeliveryOptions) {
  const phone = owner.delivery?.phone
  const price = servicePrice(phone,service,options)
  let blocked:string|undefined
  if (!phone || phoneModel(phone) === basicPhone) blocked = 'Requires a service phone.'
  else if (owner.location === parkHome) blocked = 'Phone servicing is unavailable at West End Park.'
  else if (service === 'renew' && phone.active) blocked = 'Your phone plan is active.'
  else if (service === 'repair' && !phone.cracked) blocked = 'Your phone screen is intact.'
  else if (service === 'battery' && !phone.batteryDead) blocked = 'Your battery does not need replacing.'
  else if (owner.cash < price) blocked = 'Needs ' + money(price) + '.'
  return {service,price,blocked}
}

function servicePrice(phone:Phone|undefined,service:Service,options:DeliveryOptions) {
  const model = pricedItem(phoneModel(phone),options.balanced)
  const base = options.balanced
    ? service === 'renew' ? 1600 : Math.round(model.price * (service === 'repair' ? 0.15 : 0.20))
    : service === 'renew' ? 1200 : service === 'repair' ? 2500 : 2000
  return marketPrice(base,options)
}

function primeBlock(owner:DeliveryOwner, channel:Channel, options:DeliveryOptions) {
  if (options.warehouseClosed) return 'Package delivery ended when Fulfillment #4 closed.'
  if (channel === 'phone') return phoneServiceBlock(owner,{allowPark:true})
  if (!housingPowered(owner.home)) return 'Computer orders require a home address.'
  if (owner.location !== owner.home || !options.workingComputer) return 'Use a working computer at home to order.'
}

function quotePackage(owner:DeliveryOwner, entry:PackageEntry, channel:Channel, options:DeliveryOptions) {
  const base = marketPrice(pricedItem(entry.item,options.balanced).price,options)
  const paidPrice = base + (channel === 'phone' ? Math.round(base * 0.2) : 0)
  const fee = Math.max(1500,Math.round(base * 0.1))
  const total = paidPrice + fee
  const blocked = primeBlock(owner,channel,options) || options.vendorBlock?.(entry.venue) ||
    options.packageBlock?.(entry.item) ||
    (owner.cash < total ? 'Needs ' + money(total) + '.' : undefined)
  return {total,base,paidPrice,fee,blocked}
}

type FoodMode = 'once'|'schedule'|'fulfill'
function quoteFood(owner:DeliveryOwner, wallet:DeliveryWallet, entry:FoodEntry, mode:FoodMode, options:DeliveryOptions, single=false) {
  const {item,venue,category} = entry
  const pack = item.quantity ?? 1
  const bulkPantry = item.bulkPantry
  const quantity = category === 'groceries' && !bulkPantry && (mode !== 'once' || single) ? 1 : pack
  const base = marketPrice(Math.round(pricedItem(item,options.balanced).price * quantity / pack),options)
  const locked = mode === 'fulfill' ? wallet.schedule?.payment : undefined
  const subtotal = locked?.subtotal ?? (Math.round(base * 1.5) + Math.round(base * 0.2))
  const tipPercent = locked?.tipPercent ?? wallet.tips[category]
  const tip = locked?.tip ?? Math.round(subtotal * tipPercent / 100)
  const total = locked?.total ?? subtotal + tip
  const minimumTip = category === 'groceries' && (mode === 'once' || options.balanced && !locked)
    ? groceryDeliveryMinimumTip(quantity) : 0
  const risk = item.kind === 'meal' && restaurantVenues.includes(venue) ? mealDeliveryRisk(tipPercent,wallet.zeroTipOrders) : 0
  const food = foodProjection(owner,false)
  const blocked = options.vendorBlock?.(venue) ||
    (mode !== 'once' && owner.home === parkHome ? 'Puber Eats cannot deliver to a home at West End Park.' : undefined) ||
    phoneServiceBlock(owner,{smart:true,allowPark:mode === 'fulfill'}) ||
    (category === 'snacks' && mode !== 'schedule' ? retailBenefitBlock(owner,item,options.balanced) : undefined) ||
    (tipPercent < minimumTip ? 'Raise the grocery tip to order this pack.' : undefined) ||
    (bulkPantry && food.stock.some(pack=>pack.item.bulkPantry) ? 'Finish your existing bulk pantry pack first.' : undefined) ||
    (category === 'groceries' && storageOf(item) === 'pantry' && food.pantryUsed + quantity > food.pantryCapacity
      ? 'Pantry is full. Eat or discard food to make room.' : undefined) ||
    (mode !== 'schedule' && owner.minutes <= 0 ? 'No time left this week.' : undefined) ||
    (owner.cash + (mode === 'schedule' ? wallet.schedule?.payment?.total ?? 0 : 0) < total && !locked
      ? 'Needs ' + money(total) + '.' : undefined)
  return {total,subtotal,tip,tipPercent,minimumTip,risk,quantity,minutes:foodMinutes,blocked}
}

export function deliveryProjection(owner:DeliveryOwner, week:number, options:DeliveryOptions = {}) {
  const wallet = owner.delivery ?? initialDeliveryWallet()
  const modes:Service[] = ['renew','repair','battery']
  return {
    phone:{...wallet.phone,model:pricedItem(phoneModel(wallet.phone),options.balanced),blocked:phoneServiceBlock(owner),
      smartBlocked:phoneServiceBlock(owner,{smart:true})},
    sparePhones:(wallet.sparePhones ?? []).map(phone=>({...phone,model:pricedItem(phoneModel(phone),options.balanced),blocked:activatePhoneBlock(owner,phone)})),
    phones:deliveryPhones.filter(item => item.venues.includes(owner.location)).map(item => phoneOffer(owner,item,options)),
    service:modes.map(mode => serviceOffer(owner,mode,options)),
    food:{blocked:phoneServiceBlock(owner,{smart:true}),tips:{...wallet.tips},tipPercents:deliveryTipPercents,
      schedule:wallet.schedule && {...wallet.schedule,name:foodEntries.get(wallet.schedule.itemId)?.item.name,
        payment:wallet.schedule.payment && {...wallet.schedule.payment}}, offers:[...foodEntries.values()].map(entry => ({
        ...entry,item:pricedItem(entry.item,options.balanced),once:quoteFood(owner,wallet,entry,'once',options),
        single:quoteFood(owner,wallet,entry,'once',options,true),
        weekly:quoteFood(owner,wallet,entry,'schedule',options),
      }))},
    prime:{phoneBlocked:primeBlock(owner,'phone',options),computerBlocked:primeBlock(owner,'computer',options),
      orders:wallet.packages.map(order => ({...order,name:packageEntries.get(order.itemId)?.item.name})),
      offers:[...packageEntries.values()].map(entry => ({...entry,item:options.balanced ? balancedProduct(entry.item) : entry.item,phone:quotePackage(owner,entry,'phone',options),
        computer:quotePackage(owner,entry,'computer',options)}))},
    week,
  }
}

function deliveryDraw(owner:DeliveryOwner, week:number, sequence:number, options:DeliveryOptions) {
  if (options.random) return options.random()
  let bits = Math.imul(week,0x45d9f3b) ^ Math.imul(owner.id ?? 0,0x119de1f3) ^ sequence
  bits = Math.imul(bits ^ (bits >>> 16),0x45d9f3b)
  return ((bits ^ (bits >>> 16)) >>> 0) / 0x100000000
}

function receiveFood(owner:DeliveryOwner, wallet:DeliveryWallet, entry:FoodEntry, quote:ReturnType<typeof quoteFood>,
  week:number, options:DeliveryOptions):DeliveryEvent {
  const {venue,category} = entry
  const item = pricedItem(entry.item,options.balanced)
  if (owner.minutes < foodMinutes) owner.actionCarryover = (owner.actionCarryover ?? 0) + foodMinutes - owner.minutes
  owner.minutes = Math.max(0,owner.minutes - foodMinutes)
  const receipt = {kind:'food' as const,minutes:foodMinutes}
  if (category === 'groceries') {
    storeFood(prepareInventory(owner),{...item,quantity:quote.quantity})
    const {coldUsed,coldCapacity} = foodProjection(owner,false)
    const warning = storageOf(item) === 'cold' && coldUsed > coldCapacity ? ' Food above capacity spoils next week.' : ''
    return {...receipt,message:'Delivered ' + item.name + ' to your food storage.' + warning}
  }
  if (category === 'snacks') return {...receipt,snack:item,message:'Delivered ' + item.name + '.'}
  if (restaurantVenues.includes(venue)) {
    if (quote.tipPercent === 0) wallet.zeroTipOrders++
    if (quote.tipPercent >= 30) wallet.zeroTipOrders = 0
    if (quote.risk > 0) {
      wallet.randomDraw = (wallet.randomDraw ?? 0) + 1
      if (deliveryDraw(owner,week,-wallet.randomDraw,options) < quote.risk) {
        return {...receipt,refused:true,outcome:'missed',message:'No courier accepted your ' + item.name + ' order at a ' + quote.tipPercent + '% tip.'}
      }
    }
  }
  return {...receipt,meal:item,message:'Delivered ' + item.name + '.'}
}

function reject(reason:string):DeliveryResult {
  return {ok:false,reason}
}

export function runDeliveryAction(owner:DeliveryOwner, action:DeliveryAction, week:number, options:DeliveryOptions = {}):DeliveryResult {
  const wallet = owner.delivery ?? initialDeliveryWallet()
  if (action.type === 'buyPhone') {
    const model = phoneById.get(action.itemId)
    if (!model || model === basicPhone) return reject('Phone not available.')
    const quote = phoneOffer(owner,model,options)
    if (quote.blocked) return reject(quote.blocked)
    receivePhone(owner,phoneProduct(model,options.balanced),week,quote.price)
    owner.cash -= quote.price
    return {ok:true,kind:'phone',amount:quote.price,message:'Bought ' + model.name + ' for ' + money(quote.price) + '.'}
  }

  if (action.type === 'activatePhone') {
    const index = wallet.sparePhones?.findIndex(phone=>phone.copy === action.copy) ?? -1
    if (index < 0 || !wallet.sparePhones) return reject('Choose one of your spare phones.')
    const phone = wallet.sparePhones[index]
    const blocked = activatePhoneBlock(owner,phone)
    if (blocked) return reject(blocked)
    wallet.sparePhones.splice(index,1)
    installPhone(wallet,phone,week)
    return {ok:true,kind:'phone',message:'Activated as your current phone.'}
  }

  if (action.type === 'phoneService') {
    const {service} = action
    if (service !== 'renew' && service !== 'repair' && service !== 'battery') return reject('Unknown phone service.')
    const quote = serviceOffer(owner,service,options)
    if (quote.blocked) return reject(quote.blocked)
    const phone = wallet.phone
    if (service === 'renew') {
      phone.active = true
      phone.dueWeek = week + planWeeks
    } else if (service === 'repair') phone.cracked = false
    else {
      phone.batteryDead = false
      const serviceLife = phoneModel(phone).batteryWeeks
      phone.batteryDueWeek = serviceLife ? week + serviceLife : null
    }
    owner.cash -= quote.price
    return {ok:true,kind:'phone',amount:quote.price,message:'Phone service completed for ' + money(quote.price) + '.'}
  }

  if (action.type === 'cancelFood') {
    if (!wallet.schedule) return reject('No weekly food order to cancel.')
    const refund = wallet.schedule.payment?.total ?? 0
    owner.cash += refund
    delete wallet.schedule
    return {ok:true,kind:'food',refund,message:'Canceled the weekly food order.'}
  }

  if (action.type === 'deliveryTip') {
    const blocked = phoneServiceBlock(owner,{smart:true})
    if (blocked) return reject(blocked)
    const tip = deliveryTipPercents.find(percent => percent === action.percent)
    if (!Object.hasOwn(wallet.tips,action.category) || tip === undefined) return reject('Tip option unavailable.')
    wallet.tips[action.category] = tip
    return {ok:true,kind:'food',message:'Updated your delivery tip.'}
  }

  if (action.type === 'orderPackage') {
    const entry = packageEntries.get(action.itemId)
    if (!entry || (action.channel !== 'phone' && action.channel !== 'computer')) return reject('Package item unavailable.')
    const quote = quotePackage(owner,entry,action.channel,options)
    if (quote.blocked) return reject(quote.blocked)
    const dueWeek = week + 1
    const checkoutPhone = entry.item.kind === 'phone' ?
      phoneModel(wallet.phone) === basicPhone ? null : wallet.phone.copy ?? legacyPhoneCopy : undefined
    wallet.packages.push({id:wallet.nextPackageId++,itemId:entry.item.id,dueWeek,home:owner.home,
      channel:action.channel,total:quote.total,paidPrice:quote.paidPrice,checkoutPhone})
    owner.cash -= quote.total
    owner.delivery = wallet
    return {ok:true,kind:'package',amount:quote.total,message:'Ordered ' + entry.item.name + ' for Week ' + dueWeek + '.'}
  }

  const entry = foodEntries.get(action.itemId)
  if (!entry) return reject('Food item unavailable.')
  if (action.type === 'scheduleFood') {
    if (wallet.schedule?.itemId === entry.item.id) return reject('This food is already scheduled.')
    const quote = quoteFood(owner,wallet,entry,'schedule',options)
    if (quote.blocked) return reject(quote.blocked)
    const refund = wallet.schedule?.payment?.total ?? 0
    const {total,subtotal,tip,tipPercent} = quote
    const dueWeek = week + 1
    wallet.schedule = {itemId:entry.item.id,dueWeek,payment:{total,subtotal,tip,tipPercent}}
    owner.cash += refund - total
    return {ok:true,kind:'food',amount:total,refund,message:'Scheduled ' + entry.item.name + ' for Week ' + dueWeek + '.'}
  }

  if (action.type !== 'orderFood') return reject('Unknown delivery action.')
  const quote = quoteFood(owner,wallet,entry,'once',options,action.single)
  if (quote.blocked) return reject(quote.blocked)
  owner.cash -= quote.total
  const event = receiveFood(owner,wallet,entry,quote,week,options)
  if (event.refused) (wallet.missedMeals ??= []).push({dueWeek:week + 1,message:event.message})
  return {ok:true,amount:quote.total,...event}
}

export function prepareDeliveryArrivals(owner:DeliveryOwner, week:number, options:DeliveryOptions = {}):DeliveryEvent[] {
  const wallet = owner.delivery
  if (!wallet) return []
  const events:DeliveryEvent[] = []
  const phone = wallet.phone
  if (phone.active && phone.dueWeek !== null && week >= phone.dueWeek) {
    const amount = servicePrice(phone,'renew',options)
    if (owner.cash < amount) {
      phone.active = false
      events.push({kind:'phone',message:'Phone plan suspended. Renew for ' + money(amount) + '.'})
    } else {
      owner.cash -= amount
      phone.dueWeek = week + planWeeks
      events.push({kind:'phone',amount,message:'Phone plan renewed through Week ' + (phone.dueWeek - 1) + '.'})
    }
  }
  if (!phone.batteryDead && phone.batteryDueWeek !== null && week >= phone.batteryDueWeek) {
    const amount = Math.min(owner.cash,servicePrice(phone,'battery',options))
    owner.cash -= amount
    const life = phoneModel(phone).batteryWeeks
    phone.batteryDueWeek = life ? week + life : null
    events.push({kind:'phone',amount,message:amount
      ? `Phone battery died. You spent ${money(amount)} to replace it.`
      : 'Phone battery died. It was replaced at no charge.'})
  }

  const due = wallet.packages.filter(order => order.dueWeek <= week || options.warehouseClosed)
  wallet.packages = wallet.packages.filter(order => order.dueWeek > week && !options.warehouseClosed)
  for (const order of due) {
    const entry = packageEntries.get(order.itemId)
    const name = entry?.item.name ?? 'Your package'
    const canceled = options.warehouseClosed ? 'Fulfillment #4 closed.' : order.home !== owner.home ? 'Your address changed.' :
      order.channel === 'computer' && !housingPowered(owner.home) ? 'There is no delivery address.' :
      !entry ? 'The item is no longer available.' : undefined
    if (canceled || !entry) {
      owner.cash += order.total
      events.push({kind:'package',outcome:'canceled',refund:order.total,message:name + ' delivery canceled. ' + canceled})
      continue
    }
    const item = options.balanced ? balancedProduct(entry.item) : entry.item
    const {theft,damage} = packageDeliveryRisk(order.home,item.kind)
    const roll = theft || damage ? deliveryDraw(owner,week,order.id,options) : 1
    if (roll < theft) {
      events.push({kind:'package',outcome:'stolen',message:name + ' was stolen before delivery.'})
      continue
    }
    if (item.kind !== 'appliance') {
      const result = item.kind === 'phone' ? receivePhone(owner,item,week,order.paidPrice,undefined,order.checkoutPhone) : options.receiveGear?.(item)
      events.push({kind:'package',message:`Delivered ${name}.${result ? ' '+result : ''}`})
      continue
    }
    const damageLimit = Math.round((theft + damage) * 100) / 100
    const condition = roll < damageLimit ? 'damaged' : 'working'
    const source = {paidPrice:order.paidPrice,condition} as const
    options.receiveAppliance?.(item,source)
    events.push({kind:'package',appliance:{item,...source},...(condition === 'damaged' ? {outcome:'damaged' as const} : {}),
      message:condition === 'damaged' ? name + ' arrived damaged.' : 'Delivered ' + name + '.'})
  }

  if (wallet.missedMeals?.length) {
    for (const notice of wallet.missedMeals) {
      if (notice.dueWeek <= week) events.push({kind:'food',outcome:'missed',message:'Last week: ' + notice.message})
    }
    wallet.missedMeals = wallet.missedMeals.filter(notice => notice.dueWeek > week)
  }
  return events
}

export function prepareRecurringFood(owner:DeliveryOwner, week:number, options:DeliveryOptions = {}):DeliveryEvent[] {
  const wallet = owner.delivery
  if (!wallet) return []
  const events:DeliveryEvent[] = []
  const schedule = wallet.schedule
  if (schedule && week >= schedule.dueWeek) {
    const entry = foodEntries.get(schedule.itemId)
    const refund = schedule.payment?.total ?? 0
    if (!entry) {
      delete wallet.schedule
      owner.cash += refund
      events.push({kind:'food',refund,message:'Weekly food delivery canceled. The item is no longer available.'})
      return events
    }
    const quote = quoteFood(owner,wallet,entry,'fulfill',options)
    const prepaid = Boolean(schedule.payment)
    delete schedule.payment
    schedule.dueWeek = week + 1
    if (quote.blocked) {
      owner.cash += refund
      events.push({kind:'food',refund,message:'Weekly food delivery skipped. ' + quote.blocked + ' The order will retry next week.'})
    } else {
      const amount = prepaid ? 0 : quote.total
      owner.cash -= amount
      events.push({...receiveFood(owner,wallet,entry,quote,week,options),amount})
    }
  }
  return events
}

