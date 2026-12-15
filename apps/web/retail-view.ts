import {duration,money,type projectPlayer} from '../../packages/game-core/index.ts'
import {isGroceryPack,type GroceryPack} from '../../packages/game-core/inventory.ts'
import {offerStorageDetails,pantryFull} from './food-view.ts'
import {asset,escape} from './ui-assets.ts'
import {action,close,heading} from './ui-controls.ts'
import {coffeeStudyInfo} from './caffeine-view.ts'
import type {RetailResult} from './retail-visit.ts'

type Player = NonNullable<ReturnType<typeof projectPlayer>>
type Gear = Player['retail']['gear'][number]
type Clothes = Player['retail']['clothes'][number]
type Product = Player['shop'][number]
type Handset = Player['delivery']['phones'][number]
type RetailOffer = {kind:'product'; item:Product} | {kind:'phone'; item:Handset}

export type PurchaseReview = {kind:'buy'; item:Player['shop'][number]; version:number; canStore:boolean; store:boolean;
  packSize?:GroceryPack;quantity?:number;cash:number}
const takeout = ['tom','pizza','poutine']
export const canStoreMeal = (item:Pick<Player['shop'][number],'kind'>, player:Player) =>
  item.kind === 'meal' && player.food.advanced && takeout.includes(player.location)

function productBlock(item:Product,player:Player) {
  if (item.blocked) return item.blocked
  if (item.bulkPantry && player.food.stock.some(pack=>pack.item.bulkPantry)) return 'Finish your existing bulk pantry pack first.'
  if (pantryFull(item,player)) return 'Pantry is full. Eat or discard food to make room.'
  return ''
}

export function reviewPurchase(player:Player, selection:string|null):PurchaseReview | undefined {
  const item = player.shop.find(entry => entry.id === selection)
  if (!item || productBlock(item,player)) return
  const packSize = item.packs?.find(pack=>pack.price === item.price)?.size
  return {kind:'buy',item,version:player.version,canStore:canStoreMeal(item,player),store:false,packSize,cash:player.cash}
}

export function purchaseCommand(review:PurchaseReview) {
  return {type:'buy' as const,item:review.item.id,quoteVersion:review.version,store:review.store || undefined,
    packSize:review.packSize,quantity:review.quantity}
}

export function retailPurchase(player:Player,id:string,store:boolean) {
  const phone = player.delivery.phones.find(phone=>phone.id === id)
  if (phone) return !store && !phone.blocked ? {type:'buyPhone' as const,itemId:phone.id,quoteVersion:player.version} : undefined
  const quote = reviewPurchase(player,id)
  if (!quote || quote.item.price > player.cash || (store && !quote.canStore)) return
  quote.store = store
  return purchaseCommand(quote)
}

export type RetailPurchaseCommand = NonNullable<ReturnType<typeof retailPurchase>>

export function retailOffers(player:Player,category:string|null):RetailOffer[] {
  const products:RetailOffer[] = player.shop.filter(item=>category === 'All' || item.category === category)
    .map(item=>({kind:'product',item}))
  if (category === 'All' || category === 'Phones') {
    const handsetPosition = player.location === 'wally' ? 1 : 0
    products.splice(handsetPosition,0,...player.delivery.phones.map((item):RetailOffer=>({kind:'phone',item})))
  }
  return products
}

export function retailOfferImage(offer:RetailOffer,venue:string) {
  return offer.kind === 'phone' ? asset(`graphics/phones/${venue}/${offer.item.id}.png`) : retailImage(offer.item)
}

function purchaseBlock(offer:RetailOffer,player:Player) {
  const {item} = offer
  const restriction = offer.kind === 'product' ? productBlock(offer.item,player) : item.blocked
  return restriction || (player.cash < item.price ? `You need ${money(item.price)} for this purchase.` : '')
}

export function retailInspectorPanel(title:string,body:string,command = 'dismiss-retail-details',label = 'Close item details') {
  const result = command === 'dismiss-result'
  return `<section id="retail-inspector" class="item-details retail-inspector${result ? ' result retail-action-result' : ''}"
    aria-labelledby="retail-inspector-title">
    <header class="retail-inspector-header"><h3 id="retail-inspector-title">${escape(title)}</h3>${close(command,label)}</header>
    <div class="retail-inspector-body" tabindex="0"${result ? ' role="status"' : ''}>${body}</div>
  </section>`
}

const retailResultTitles = {garbage:'Eat From Garbage',work:'Work','work-for-week':'Work For Week'}

export function retailResultPanel(result:RetailResult) {
  return retailInspectorPanel(retailResultTitles[result.kind],
    `<p>${escape(result.text)}</p>${result.detail ? `<p>${escape(result.detail)}</p>` : ''}`,
    'dismiss-result','Dismiss result')
}

export function retailCatalog(offers:RetailOffer[],player:Player,selection:string|null,showActionTimes = true) {
  return offers.map(offer=>{
    const {item} = offer
    const id = escape(item.id)
    const name = escape(item.name)
    const price = money(item.price)
    const expanded = selection === item.id
    const block = purchaseBlock(offer,player)
    const product = offer.kind === 'product' ? offer.item : undefined
    const disabled = block ? ` disabled title="${escape(block)}"` : ''
    const time = product?.minutes && showActionTimes ? duration(product.minutes) : ''
    return `<article class="retail-item">
      <button type="button" class="retail-item-title" data-item="${id}" aria-expanded="${expanded}" aria-controls="retail-inspector" aria-pressed="${expanded}">${name}</button>
      <button type="button" class="retail-buy" data-buy-item="${id}" aria-label="Buy ${name} for ${price}"${time ? ` aria-description="Time ${time}"` : ''}${disabled}>${price}</button>
      ${time ? `<p class="retail-summary">${time}</p>` : ''}
    </article>`
  }).join('')
}

function handsetDetails(item:Handset,player:Player) {
  const renewal = player.delivery.service.find(offer=>offer.service === 'renew')
  const battery = player.delivery.service.find(offer=>offer.service === 'battery')
  const benefits = item.smart ? 'Connects to Puber Eats and Sherwood Prime. Book rides and apply for jobs with JobSlurp.'
    : 'Connects to Sherwood Prime. Get optional alerts for better-paying jobs you qualify for.'
  const plan = player.delivery.phone.itemId === 'basic-phone'
    ? `First four weeks included. Renews every four weeks${renewal ? ` at the current plan price of ${money(renewal.price)}` : ''}.`
    : 'Upgrading keeps your current plan.'
  const replacement = item.batteryWeeks ? `Replace the battery every ${item.batteryWeeks} weeks.${battery ? ` Current replacement price ${money(battery.price)}.` : ''}` : 'Reliable battery.'
  return `<p>${benefits}</p><p>${plan}</p><p>${replacement}</p>`
}

export function retailInspector(offer:RetailOffer|undefined,player:Player,showActionTimes = true,showStatInfo = true,showComprehensiveInfo = false) {
  if (!offer) return '<div id="retail-inspector" hidden></div>'
  const {item} = offer
  const block = purchaseBlock(offer,player)
  const id = escape(item.id)
  const name = escape(item.name)
  const body = offer.kind === 'phone'
    ? handsetDetails(offer.item,player)
    : `<p>${escape(offer.item.description)}</p>${offerStorageDetails(offer.item,player,showStatInfo)}
       ${offer.item.fixedPrice ? '<p>Fixed price.</p>' : ''}
       ${offer.item.caffeine ? coffeeStudyInfo(player.retail.caffeine,showComprehensiveInfo) : ''}
       ${offer.item.minutes && showActionTimes ? `<p>Time ${duration(offer.item.minutes)}</p>` : ''}`
  const product = offer.kind === 'product' ? offer.item : undefined
  const save = product && canStoreMeal(product,player)
    ? `<button type="button" class="retail-option" data-store-item="${id}" aria-label="Save ${name} for later"${block ? ' disabled' : ''}>Save for later</button>` : ''
  const hasPacks = Boolean(product?.packs?.length)
  const choice = product && (hasPacks || product.quantities?.length) ? `<button type="button" class="retail-option" data-choose-item="${id}"
    aria-label="Choose ${hasPacks ? 'grocery pack' : 'quantity'} for ${name}"${productBlock(product,player) ||
      player.cash < Math.min(product.price,...(product.packs ?? []).map(pack=>pack.price)) ? ' disabled' : ''}>${hasPacks ? 'Grocery pack' : 'Quantity'}</button>` : ''
  return retailInspectorPanel(item.name,body+(block ? `<p>${escape(block)}</p>` : '')+save+choice)
}

export function updatePurchasePack(review:PurchaseReview, value:string) {
  const size = Number(value)
  if (isGroceryPack(size) && review.item.packs?.some(pack=>pack.size === size)) review.packSize = size
}

export function updatePurchaseQuantity(review:PurchaseReview,value:string) {
  const quantity = Number(value)
  if (review.item.quantities?.some(option=>option.quantity === quantity)) review.quantity = quantity
}

export function purchaseConfirmation(review:PurchaseReview, cancel:string) {
  const {item,canStore,store,packSize,quantity = 1,cash} = review
  const price = item.quantities?.find(option=>option.quantity === quantity)?.price ??
    item.packs?.find(pack=>pack.size === packSize)?.price ?? item.price
  return `<section class="overlay confirm private" role="dialog" aria-modal="true" aria-label="Review purchase">
    ${heading('Review purchase',cancel,'Close purchase review')}
    <div class="review-content"><p>${escape(item.name)} · <strong>${money(price)}</strong></p>
    ${item.packs?.length ? `<label>Grocery pack <select name="purchase-pack">${item.packs.map(pack=>
      `<option value="${pack.size}" ${pack.size === packSize ? 'selected' : ''}>${pack.size} ${pack.size === 1 ? 'meal' : 'meals'} · ${money(pack.price)}</option>`).join('')}</select></label>` : ''}
    ${item.quantities?.length ? `<label>Quantity <select name="purchase-quantity">${item.quantities.map(option=>
      `<option value="${option.quantity}" ${option.quantity === quantity ? 'selected' : ''}>${option.quantity} · ${money(option.price)}</option>`).join('')}</select></label>` : ''}
    ${item.minutes ? `<p>Time ${duration(item.minutes)}</p>` : ''}
    ${canStore ? `<fieldset><legend>Takeout</legend>
      <label><input type="radio" name="meal-destination" value="eat" ${store ? '' : 'checked'}> Eat now</label>
      <label><input type="radio" name="meal-destination" value="store" ${store ? 'checked' : ''}> Store for later</label>
    </fieldset>` : ''}
    <footer>${action(cancel,'Cancel')}${action('confirm-buy','Confirm purchase',price <= cash ? 'class="primary"' : 'disabled')}</footer></div></section>`
}

export function retailImage(item:{id:string;artPath?:string}) {
  const source = item.artPath?.replace(/^\.\/location-art\//,'')
  return (source && asset('graphics/retail/'+source)) || asset('graphics/products/'+item.id+'.png')
}

export function retailGearLabel(entry:Gear) {
  return entry.count === 1 ? '1 owned' : entry.count+' owned'
}

export function clothesLabel(item:Clothes) {
  if (!item.copies.length) return 'None owned'
  return (item.active ? 'Equipped · ' : '')+item.copies.length+' owned'
}

export function retailGearDetails(entry:Gear) {
  const {item,minutes,blocked} = entry
  if (!item.use) return ''
  return `${minutes ? `<p>Time ${duration(minutes)}</p>` : ''}
    ${blocked ? `<p>${escape(blocked)}</p>` : ''}
    ${action('use-gear',item.use === 'computer-game' ? 'Play game' : 'Use equipment',
      `class="primary" data-gear="${escape(item.id)}"${blocked ? ' disabled' : ''}`)}`
}

export function costumeOptions(retail:Player['retail']) {
  const owned = retail.gear.filter(({item}) => item.costumeBonus)
  if (!owned.length) return ''
  const options = [{id:'auto',name:'Best owned costume'},{id:'none',name:'No costume'},...owned.map(({item}) => item)]
  return `<p>Stage costume</p><div class="venue-actions">${options.map(({id,name}) =>
    action('choose-costume',escape(name),`aria-pressed="${id === retail.costumeChoice}" data-costume="${escape(id)}"`)).join('')}</div>`
}

export function privateRetailNotice(messages:readonly string[]) {
  if (!messages.length) return ''
  return `<aside class="food-notice private" aria-label="Personal updates">
    <div role="status"><h3>Personal updates</h3><ul>${messages.map(message => `<li>${escape(message)}</li>`).join('')}</ul></div>
    ${close('dismiss-retail','Dismiss personal updates')}
  </aside>`
}
