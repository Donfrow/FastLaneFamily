import {duration,locationById,money} from '../../packages/game-core/index.ts'
import {packageDeliveryRisk,type DeliveryAction,type DeliveryCategory,type DeliveryEvent,type deliveryProjection} from '../../packages/game-core/delivery.ts'
import {parkHome} from '../../packages/game-core/housing.ts'
import {asset,escape} from './ui-assets.ts'
import {action,heading} from './ui-controls.ts'
import {weeklyNotice} from './weekly-notice.ts'
import type {DeliveryDisplayPreferences} from './presentation-settings.ts'
import {coffeeStudyInfo,type Caffeine} from './caffeine-view.ts'
import {purchaseMessage} from './venue-quip.ts'
import './delivery-catalog.css'

type Delivery = ReturnType<typeof deliveryProjection> & {notices?:DeliveryEvent[]}
type DeliveryPlayer = {version:number;cash:number;home:string;delivery:Delivery;retail:{caffeine:Caffeine}}
type DeliveryService = Extract<DeliveryAction,{type:'phoneService'}>['service']
type FoodOffer = Delivery['food']['offers'][number]
type PrimeOffer = Delivery['prime']['offers'][number]
export type DeliveryPage = 'services'|'food'|'prime'|'computer-prime'
type FoodMenu = DeliveryCategory|'all'
const primeCategories = {all:'All',appliances:'Appliances',electronics:'TVs & computers',
  phones:'Phones',transport:'Bikes & scooters',gear:'Other gear'} as const
type PrimeCategory = keyof typeof primeCategories
export type DeliveryDraft = {category:FoodMenu;tipCategory:DeliveryCategory;primeCategory:PrimeCategory;search:string;single:boolean;selection:string|null}
export const newDeliveryDraft = ():DeliveryDraft => ({
  category:'meals',tipCategory:'meals',primeCategory:'all',search:'',single:false,selection:null,
})
const pages = ['services','food','prime','computer-prime']
export const isDeliveryPage = (value:string|undefined):value is DeliveryPage => Boolean(value && pages.includes(value))
const purchases = ['phone-service','activate-phone','cancel-food','order-package','order-food','schedule-food'] as const
export const isDeliveryPurchase = (value:string|undefined):value is typeof purchases[number] => purchases.some(action => action === value)
export type DeliveryReview = {
  command:DeliveryAction & {quoteVersion:number}
  title:string
  confirm:string
  rows:Array<{label:string;value:string}>
}

const foodCategories:Record<DeliveryCategory,{label:string;tip:string}> = {
  meals:{label:'Meals',tip:'Meal tip'},
  groceries:{label:'Groceries',tip:'Grocery tip'},
  snacks:{label:'Snacks & drinks',tip:'Snack tip'},
}
const serviceLabels:Record<DeliveryService,string> = {
  renew:'Renew phone plan',repair:'Repair phone screen',battery:'Replace phone battery',
}
const deliveryVendor = (venue:string) => locationById.get(venue)?.name ?? venue
const imageFor = (id:string) => asset('graphics/products/'+id+'.png')
const amount = (label:string,cents:number) => ({label,value:money(cents)})
const row = (label:string,value:string) => ({label,value})
const rowsMarkup = (rows:DeliveryReview['rows']) =>
  `<dl class="housing-rows">${rows.map(({label,value}) => `<dt>${escape(label)}</dt><dd>${escape(value)}</dd>`).join('')}</dl>`
const blockText = (blocked:string|undefined) => blocked ? `<p class="delivery-block">${escape(blocked)}</p>` : ''

export function isDeliveryCategory(value:string):value is DeliveryCategory {
  return Object.hasOwn(foodCategories,value)
}

export const isDeliveryMenu = (value:string):value is FoodMenu => value === 'all' || isDeliveryCategory(value)
export const isPrimeCategory = (value:string):value is PrimeCategory => Object.hasOwn(primeCategories,value)
export const deliveryTipCategory = (draft:DeliveryDraft):DeliveryCategory =>
  draft.category === 'all' ? draft.tipCategory : draft.category

export function phoneAppLinks(player:DeliveryPlayer) {
  const {phone,food,prime} = player.delivery
  return action('open-delivery','Services','data-delivery-page="services"')
    +(phone.model.smart ? action('open-delivery','Puber Eats',`data-delivery-page="food"${food.blocked ? ' disabled' : ''}`)+blockText(food.blocked) : '')
    +(phone.itemId !== 'basic-phone' ? action('open-delivery','Sherwood Prime',`data-delivery-page="prime"${prime.phoneBlocked ? ' disabled' : ''}`)+blockText(prime.phoneBlocked) : '')
}

function services(player:DeliveryPlayer) {
  const {phone,service} = player.delivery
  if (phone.itemId === 'basic-phone') return `<p>${escape(phone.model.name)} · Offline</p><p>Visit Wallymart or Best Buyish for a service phone.</p>`
  const enabled = service.filter(offer => offer.service === 'renew' ? !phone.active : offer.service === 'repair' ? phone.cracked : phone.batteryDead)
  return `<p>${escape(phone.model.name)}</p>
    <p>${phone.active ? 'Plan renews Week '+phone.dueWeek : 'Phone plan suspended'}</p>
    ${phone.cracked ? '<p>Screen cracked</p>' : ''}
    ${phone.batteryDead ? '<p>Battery dead</p>' : phone.batteryDueWeek ? `<p>Battery due Week ${phone.batteryDueWeek}</p>` : ''}
    ${enabled.map(offer => `<div class="delivery-service-row"><span>${money(offer.price)}</span>
      ${action('phone-service',serviceLabels[offer.service],`data-phone-service="${offer.service}"${offer.blocked ? ' disabled' : ''}`)}
      ${blockText(offer.blocked)}</div>`).join('')}`
}

const singleServing = (offer:FoodOffer,draft:DeliveryDraft) => draft.single && offer.category === 'groceries'
const foodQuote = (offer:FoodOffer,draft:DeliveryDraft) => singleServing(offer,draft) ? offer.single : offer.once

export function foodOfferVisible(offer:FoodOffer,draft:DeliveryDraft) {
  if (draft.category !== 'all' && offer.category !== draft.category) return false
  const text = (offer.item.name+' '+deliveryVendor(offer.venue)).toLocaleLowerCase('en-CA')
  const terms = draft.search.trim().toLocaleLowerCase('en-CA').split('*').filter(Boolean)
  let from = 0
  for (const term of terms) {
    const index = text.indexOf(term,from)
    if (index < 0) return false
    from = index+term.length
  }
  return true
}

function foodRows(quote:FoodOffer['once']) {
  return [amount('Subtotal',quote.subtotal),amount(`Tip (${quote.tipPercent}%)`,quote.tip),amount('Total',quote.total),row('Delivery time',duration(quote.minutes))]
}

const foodDeliverySummaries:Record<FoodMenu,string> = {
  all:'Groceries go into your food stock. Meals, snacks and drinks are consumed on arrival.',
  meals:'Meals are eaten when delivered.',
  groceries:'Delivered groceries go into your food stock. Weekly grocery orders usually add one week of food.',
  snacks:'Snacks and drinks are consumed on arrival. Only meals count toward your weekly total.',
}

function foodDeliveryInfo(category:FoodMenu) {
  return `<section class="delivery-info" aria-label="Puber Eats details"><p>${foodDeliverySummaries[category]}</p>
    ${category === 'all' || category === 'meals' ? '<p>A 30% tip guarantees restaurant delivery and clears no-tip history. A failed order still costs money and time.</p>' : ''}
    <p>Prepay the first weekly delivery when you schedule it. Later orders use the current price and tip at the start of your turn. If you lack the cash, the order skips and retries next week.</p>
    <p>Canceling refunds the pending payment. Switching refunds it and prepays the replacement.</p></section>`
}

function foodView(player:DeliveryPlayer,draft:DeliveryDraft,showInfo:boolean) {
  const {food} = player.delivery
  const tipCategory = deliveryTipCategory(draft)
  const all = draft.category === 'all'
  const offers = food.offers.filter(offer=>foodOfferVisible(offer,draft))
  const picked = offers.find(offer => offer.item.id === draft.selection)
  const scheduled = food.schedule
  const controls = `<div class="delivery-inputs">
    <label>Menu <select name="delivery-menu"><option value="all" ${all ? 'selected' : ''}>All</option>${Object.entries(foodCategories).map(([id,{label}]) =>
      `<option value="${id}" ${id === draft.category ? 'selected' : ''}>${escape(label)}</option>`).join('')}</select></label>
    <label>Search menu <input type="search" name="delivery-search" value="${escape(draft.search)}" maxlength="80" autocomplete="off"></label>
    ${all ? `<label>Tip category <select name="delivery-tip-category">${Object.entries(foodCategories).map(([id,{label}]) =>
      `<option value="${id}" ${id === tipCategory ? 'selected' : ''}>${escape(label)}</option>`).join('')}</select></label>` : ''}
    <label>${foodCategories[tipCategory].tip} <select name="delivery-tip" ${food.blocked ? 'disabled' : ''}>${food.tipPercents.map(percent =>
      `<option value="${percent}" ${food.tips[tipCategory] === percent ? 'selected' : ''}>${percent}%</option>`).join('')}</select></label>
    ${all || draft.category === 'groceries' ? `<label>Grocery amount <select name="delivery-serving"><option value="pack">Full pack</option>
      <option value="single" ${draft.single ? 'selected' : ''}>1 week of food</option></select></label>` : ''}
  </div>`
  const schedule = scheduled ? `<div class="delivery-order"><p>Weekly order: ${escape(scheduled.name ?? scheduled.itemId)} · Week ${scheduled.dueWeek}
    ${scheduled.payment ? `· Prepaid ${money(scheduled.payment.total)}` : ''}</p>${action('cancel-food','Cancel recurring order')}</div>` : ''
  const catalog = `<div class="delivery-catalog" aria-label="Food menu">${offers.length ? offers.map(offer =>
    `<button type="button" class="catalog-item" data-delivery-picker="${escape(offer.item.id)}" aria-pressed="${picked?.item.id === offer.item.id}">
      <span>${escape(offer.item.name)}<small>${escape(deliveryVendor(offer.venue))}${all ? ' · '+foodCategories[offer.category].label : ''}</small></span><strong>${money(foodQuote(offer,draft).total)}</strong></button>`).join('') : (draft.search.trim() ? '<p>No menu items match your search.</p>' : '<p>No items are available in this category.</p>')}</div>`
  const details = picked ? (() => {
    const quote = foodQuote(picked,draft)
    return `<aside class="delivery-details"><h3>${escape(picked.item.name)}</h3><img class="item-art" src="${imageFor(picked.item.id)}" alt="">
      ${rowsMarkup(foodRows(quote))}
      ${quote.quantity > 1 ? `<p>${quote.quantity} meals</p>` : ''}
      ${quote.minimumTip ? `<p>Minimum tip for this pack: ${quote.minimumTip}%</p>` : ''}
      ${showInfo && picked.item.description ? `<p>${escape(picked.item.description)}</p>` : ''}
      ${picked.item.caffeine ? coffeeStudyInfo(player.retail.caffeine,showInfo) : ''}
      ${showInfo && quote.risk ? `<p>Courier refusal risk ${Math.round(quote.risk*1000)/10}%</p>` : ''}
      ${blockText(quote.blocked)}
      ${action('order-food','Order Now',`data-delivery-item="${escape(picked.item.id)}" class="primary"${quote.blocked ? ' disabled' : ''}`)}
      <p>Prepay ${money(picked.weekly.total)} for a delivery next week.</p>${blockText(picked.weekly.blocked)}
      ${action('schedule-food','Order Weekly',`data-delivery-item="${escape(picked.item.id)}"${picked.weekly.blocked || scheduled?.itemId === picked.item.id ? ' disabled' : ''}`)}
    </aside>`
  })() : ''
  return controls+(showInfo ? foodDeliveryInfo(draft.category) : '')+blockText(food.blocked)+schedule+`<div class="delivery-products">${catalog}${details}</div>`
}

const primeQuote = (offer:PrimeOffer,page:DeliveryPage) => page === 'computer-prime' ? offer.computer : offer.phone
function primeCategory({item}:PrimeOffer):Exclude<PrimeCategory,'all'> {
  if (item.kind === 'phone') return 'phones'
  if (item.bikeUnits || item.scooterBreakChance) return 'transport'
  if (item.kind === 'appliance') return item.slot === 'tv' || item.slot === 'computer' ? 'electronics' : 'appliances'
  return 'gear'
}

const odds = (rate:number) => Math.round(rate*100)+'%'
function addressRisk(home:string,showStatInfo:boolean) {
  const appliance = packageDeliveryRisk(home,'appliance')
  const other = packageDeliveryRisk(home,'gear')
  if (home === parkHome) return showStatInfo ? `All packages have an ${odds(other.theft)} theft risk.` : 'Packages are frequently stolen at this address.'
  if (appliance.damage) return showStatInfo
    ? `Appliances have a ${odds(appliance.theft)} theft risk and a ${odds(appliance.damage)} damage risk. Other packages have a ${odds(other.theft)} theft risk.`
    : 'Packages can be stolen at this address. Appliances can also arrive damaged.'
  return 'Packages have no theft or damage risk at this address.'
}

function packageRows(quote:PrimeOffer['phone'],week:number,home:string,kind:string,showStatInfo:boolean) {
  const {theft,damage} = packageDeliveryRisk(home,kind)
  return [amount('Retail',quote.base),...(quote.paidPrice > quote.base ? [amount('Phone markup',quote.paidPrice-quote.base)] : []),
    amount('Shipping',quote.fee),amount('Total',quote.total),row('Delivery','Week '+(week+1)),
    row('Delivery address',deliveryVendor(home)),
    ...(showStatInfo ? [row('Theft risk',odds(theft)),row('Damage risk',odds(damage))] : [])]
}

function primeView(player:DeliveryPlayer,page:DeliveryPage,draft:DeliveryDraft,{showStatInfo,showComprehensiveInfo}:DeliveryDisplayPreferences) {
  const {prime,week} = player.delivery
  const {home} = player
  const offers = prime.offers.filter(offer=>draft.primeCategory === 'all' || primeCategory(offer) === draft.primeCategory)
  const picked = offers.find(offer=>offer.item.id === draft.selection)
  const showInfo = page === 'prime' && showComprehensiveInfo
  const blocked = page === 'computer-prime' ? prime.computerBlocked : prime.phoneBlocked
  const pending = new Map<string,number>()
  for (const order of prime.orders) pending.set(order.itemId,(pending.get(order.itemId) ?? 0)+1)
  const filters = `<div class="delivery-inputs"><label>Package category <select name="prime-category">${Object.entries(primeCategories).map(([id,label]) =>
    `<option value="${id}" ${id === draft.primeCategory ? 'selected' : ''}>${escape(label)}</option>`).join('')}</select></label></div>`
  const orders = prime.orders.length ? `<div class="delivery-order"><h3>Packages on order</h3><ul>${prime.orders.map(order =>
    `<li>${escape(order.name ?? order.itemId)} · Week ${order.dueWeek} · ${escape(deliveryVendor(order.home))} · ${money(order.total)}</li>`).join('')}</ul></div>` : ''
  const catalog = `<div class="delivery-catalog" aria-label="Package catalog">${offers.length ? offers.map(offer => {
    const count = pending.get(offer.item.id)
    const id = escape(offer.item.id)
    return `<button type="button" class="catalog-item" data-delivery-picker="${id}" data-prime-category="${primeCategory(offer)}"
      aria-pressed="${picked?.item.id === offer.item.id}"${count ? ` aria-describedby="prime-pending-${id}"` : ''}>
      <span>${escape(offer.item.name)}<small>${escape(deliveryVendor(offer.venue))}</small>${count ?
        `<small id="prime-pending-${id}" data-prime-pending="${count}">${count} pending ${count === 1 ? 'delivery' : 'deliveries'}</small>` : ''}</span>
      <strong>${money(primeQuote(offer,page).total)}</strong></button>`
  }).join('') : '<p>No packages in this category.</p>'}</div>`
  const details = picked ? (() => {
    const quote = primeQuote(picked,page)
    return `<aside class="delivery-details"><h3>${escape(picked.item.name)}</h3><img class="item-art" src="${imageFor(picked.item.id)}" alt="">
      ${rowsMarkup(packageRows(quote,week,home,picked.item.kind,showStatInfo))}
      ${showInfo && picked.item.description ? `<p>${escape(picked.item.description)}</p>` : ''}${blockText(quote.blocked)}
      ${action('order-package','Place order',`data-delivery-item="${escape(picked.item.id)}" class="primary"${pending.has(picked.item.id) ? ` aria-describedby="prime-pending-${escape(picked.item.id)}"` : ''}${quote.blocked ? ' disabled' : ''}`)}
      </aside>`
  })() : ''
  const origin = page === 'computer-prime' ? 'Home computer' : 'Phone order'
  const context = `<section class="prime-address" aria-label="Package delivery address">
    <p><span>${origin}</span> · Week ${week+1} · ${escape(deliveryVendor(home))}</p>
    ${showInfo ? '<p>Your prepayment is refunded if your address changes or Fulfillment #4 closes.</p><p>Each package ships separately. Extra copies are stored in My Belongings.</p>' : ''}
    <p>${addressRisk(home,showStatInfo)}</p>${home === parkHome ? '<p>Appliances need a powered home.</p>' : ''}
    </section>`
  return `${context}${blockText(blocked)}${filters}${orders}<div class="delivery-products">${catalog}${details}</div>`
}

export function deliveryPanel(player:DeliveryPlayer,page:DeliveryPage,draft:DeliveryDraft,result:string,preferences:DeliveryDisplayPreferences,navigation = '') {
  const title = page === 'services' ? 'Phone Services' : page === 'food' ? 'Puber Eats' : 'Sherwood Prime'
  const content = page === 'services' ? services(player) : page === 'food' ? foodView(player,draft,preferences.showComprehensiveInfo) : primeView(player,page,draft,preferences)
  return `<section class="overlay phone delivery-panel private${page === 'services' ? '' : ' delivery-store'}" role="dialog" aria-label="${title}">
    ${heading(title,'close-delivery','Close '+title)}${navigation}
    <div class="phone-content delivery-content"><p>Cash ${money(player.cash)}</p>
      ${result ? `<p class="purchase" role="status">${escape(result)}</p>` : ''}${content}
      ${action('close-delivery',page === 'computer-prime' ? 'Back to apartment' : 'Back to Phone')}</div></section>`
}

export function deliveryReview(player:DeliveryPlayer,name:string,itemId:string|undefined,draft:DeliveryDraft,page:DeliveryPage|null,showStatInfo=true):DeliveryReview|undefined {
  const {delivery,version:quoteVersion} = player
  if (name === 'activate-phone') {
    const phone = delivery.sparePhones.find(phone => phone.copy && String(phone.copy) === itemId)
    if (!phone?.copy || phone.blocked) return
    return {command:{type:'activatePhone',copy:phone.copy,quoteVersion},title:'Review phone activation',confirm:'Activate phone',
      rows:[row('Phone',phone.model.name),amount('Pay now',0)]}
  }
  if (name === 'phone-service') {
    const quote = delivery.service.find(service => service.service === itemId)
    if (!quote || quote.blocked) return
    return {command:{type:'phoneService',service:quote.service,quoteVersion},title:'Review phone service',confirm:'Confirm phone service',
      rows:[row('Service',serviceLabels[quote.service]),amount('Pay now',quote.price)]}
  }
  if (name === 'cancel-food') {
    const schedule = delivery.food.schedule
    if (!schedule) return
    return {command:{type:'cancelFood',quoteVersion},title:'Review cancellation',confirm:'Confirm cancellation',
      rows:[row('Weekly order',schedule.name ?? schedule.itemId),amount('Refund',schedule.payment?.total ?? 0)]}
  }
  if (name === 'order-package' && (page === 'prime' || page === 'computer-prime')) {
    const offer = delivery.prime.offers.find(candidate => candidate.item.id === itemId)
    if (!offer) return
    const quote = primeQuote(offer,page)
    if (quote.blocked) return
    return {command:{type:'orderPackage',itemId:offer.item.id,channel:page === 'prime' ? 'phone' : 'computer',quoteVersion},
      title:'Review package order',confirm:'Confirm package order',rows:[row('Item',offer.item.name),...packageRows(quote,delivery.week,player.home,offer.item.kind,showStatInfo)]}
  }
  if (name === 'order-food' || name === 'schedule-food') {
    const item = delivery.food.offers.find(candidate => candidate.item.id === itemId)
    if (!item) return
    const schedule = name === 'schedule-food'
    const quote = schedule ? item.weekly : foodQuote(item,draft)
    if (quote.blocked) return
    const refund = schedule ? delivery.food.schedule?.payment?.total ?? 0 : 0
    const order = {itemId:item.item.id,quoteVersion}
    return {
      command:schedule ? {type:'scheduleFood',...order} : {type:'orderFood',...order,single:singleServing(item,draft)},
      title:schedule ? 'Review weekly order' : 'Review food order',confirm:schedule ? 'Confirm weekly order' : 'Confirm order',
      rows:[row('Item',item.item.name),
        ...(item.category === 'groceries' ? [row('Grocery amount',`${quote.quantity} ${quote.quantity === 1 ? 'meal' : 'meals'}`)] : []),
        ...foodRows(quote),...(schedule ? [row('First delivery','Week '+(delivery.week+1))] : []),
        ...(refund ? [amount('Refund on replaced order',refund)] : [])],
    }
  }
}

export function deliveryConfirmation(review:DeliveryReview,cancel:string) {
  return `<section class="overlay confirm private" role="dialog" aria-label="${review.title}">
    ${heading(review.title,cancel,'Close delivery review')}
    <div class="review-content">${rowsMarkup(review.rows)}
    <footer>${action(cancel,'Cancel')}${action('confirm-delivery',review.confirm,'class="primary"')}</footer></div>
    </section>`
}

export function deliveryNotices(delivery:Delivery) {
  if (!delivery.notices?.length) return ''
  const failures = delivery.notices.filter(event=>event.outcome === 'missed' || event.outcome === 'stolen' ||
    event.refused || /was stolen before delivery\.|^Last week: No courier/.test(event.message))
  const other = delivery.notices.filter(event=>!failures.includes(event))
  const rows = (events:NonNullable<Delivery['notices']>) => events.map(event=>`<p>${escape(deliveryReceipt(event))}</p>`).join('')
  const missed = failures.length ? `<section class="missed-delivery-notice" aria-label="Missed Deliveries">
    <h4>Missed Deliveries</h4>
    <div class="turn-notice-story">
      <img src="${asset('graphics/venues/warehouse-background.png')}" alt="Fulfillment Centre warehouse">
      <div>${failures.some(event=>event.kind === 'food') ? `<h5>Puber Eats</h5>${rows(failures.filter(event=>event.kind === 'food'))}` : ''}
        ${failures.some(event=>event.kind === 'package') ? `<h5>Sherwood Prime</h5>${rows(failures.filter(event=>event.kind === 'package'))}` : ''}
        <p>No Refunds</p></div>
    </div></section>` : ''
  return weeklyNotice('Delivery and phone notices','dismiss-delivery-notice','Dismiss delivery notice',
    `<div role="status">${missed}${rows(other)}</div>`)
}

export function deliveryReceipt(receipt:{message:string;amount?:number;refund?:number},command?:DeliveryAction & {quoteVersion:number}) {
  const {message,amount:paid,refund} = receipt
  const moneyPaid = command?.type === 'cancelFood' ? undefined : paid
  const moneyBack = refund ?? (command?.type === 'cancelFood' ? paid : undefined)
  return message+(moneyPaid && !message.includes(money(moneyPaid)) ? ' Paid '+money(moneyPaid)+'.' : '')
    +(moneyBack && !message.includes(money(moneyBack)) ? ' Refunded '+money(moneyBack)+'.' : '')
}

export function deliveryPurchaseMessage(message:string,command:DeliveryAction,player:DeliveryPlayer|undefined|null) {
  if (command.type === 'phoneService') return purchaseMessage(message,'delivery',command.service)
  if (command.type === 'activatePhone') return purchaseMessage(message,'delivery',command.type)
  if (command.type !== 'orderPackage' && command.type !== 'orderFood' && command.type !== 'scheduleFood') return message
  if (command.type === 'orderFood' && message.startsWith('No courier accepted your ')) return message
  const offers = command.type === 'orderPackage' ? player?.delivery.prime.offers : player?.delivery.food.offers
  const venue = offers?.find(offer=>offer.item.id === command.itemId)?.venue
  return purchaseMessage(message,venue ?? 'delivery',command.itemId)
}
