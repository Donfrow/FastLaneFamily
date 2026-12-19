import {catalog,money,type projectPlayer} from '../../packages/game-core/index.ts'
import {productById} from '../../packages/game-core/inventory.ts'
import {vitaminHealth} from '../../packages/game-core/retail.ts'
import {parkHome,parkMugging} from '../../packages/game-core/housing.ts'
import {asset,escape} from './ui-assets.ts'
import {action,ambientVenueGreeting,close,heading,venueScenery} from './ui-controls.ts'
import {housingNotices,housingPhone,housingStatus,prepayOffer,receiptMarkup,rentOffer,rentalTerms} from './housing-view.ts'
import {bankNotices,bankSections,type BankDraft} from './bank-view.ts'
import {pawnNotices} from './pawn-view.ts'
import {deliveryNotices} from './delivery-view.ts'
import {hiringLink} from './hiring-view.ts'
import {workActions} from './work-view.ts'
import {relaxActions} from './relax-view.ts'
import {weekendCard} from './weekend-view.ts'
import {cbcNewsCard,chauffeurCard,employmentCard,healthCard,hoursLostCard,lotteryCard,rentDueCard} from './turn-notice-view.ts'
import {weeklyNotice} from './weekly-notice.ts'
import {canStoreMeal,clothesLabel,costumeOptions,privateRetailNotice,retailGearDetails,retailGearLabel,retailImage} from './retail-view.ts'
import {portraitImage,portraitName,workerPortraitImage} from './portrait-view.ts'
import './belongings.css'

type Player = NonNullable<ReturnType<typeof projectPlayer>>
type Product = ReturnType<typeof catalog>[number]
export const belongingsCategories = ['All','Food','Appliances','Entertainment','Phone','Books','Clothing','Equipment','Transport','Deliveries'] as const
export type HomeSceneOptions = {
  inspector?:'rent'|'lease'
  campOccupied?:boolean
  resultAction?:'garbage'|'relax'|'relax-week'|'work'|'work-week'
  resultDetail?:string
}
const rooms:Record<string,{interior:string;exterior:string;inside:string;outside:string}> = {
  slum:{
    interior:'slum-apartments-interior',exterior:'slum-apartments-exterior',
    inside:'Worn apartment with peeling wallpaper, floorboards, a couch, a desk, a bookshelf, and a TV stand',
    outside:'Red-brick apartment building with a fire escape and a rough front walk',
  },
  gated:{
    interior:'gated-community-interior',exterior:'gated-community-exterior',
    inside:'Bright apartment with polished tile, a teal couch, a desk, a bookshelf, and a wood TV stand',
    outside:'Stone pillars and an iron gate with tidy houses and gardens beyond',
  },
}

const roomImage = (name:string) => asset('graphics/venues/'+name+'.png')
const foodImage = (name:string) => asset('graphics/products/'+name+'.png')
const meals = (count:number) => count === 1 ? '1 meal' : count+' meals'

export function advancedFoodControl(checked = false) {
  return `<label class="food-setting"><input type="checkbox" name="advanced-food" ${checked ? 'checked' : ''}> Advanced food mode</label>`
}

export function autoEatControl(player:Player) {
  return `<label><input type="checkbox" data-setting="auto-eat" ${player.food.autoEat ? 'checked' : ''}> Auto Eat</label>`
}

export function pantryFull(item:Product,player:Player) {
  return item.storage === 'pantry' && player.food.pantryUsed + (item.quantity ?? 1) > player.food.pantryCapacity
}

const mealTypes:Readonly<Record<number,string>> = {[-12]:'Risky',[-4]:'Indulgent',0:'Standard',4:'Balanced'}
const signed = (value:number) => value >= 0 ? '+'+value : '−'+Math.abs(value)

export function offerStorageDetails(item:Product & {healthAfterUse?:number},player:Player,showStatInfo = true) {
  const storage = canStoreMeal(item,player) ? 'cold' : item.storage
  if (item.kind === 'vitamin' && showStatInfo) {
    const after = vitaminHealth(player,item)
    return `<p class="retail-item-effect">Health ${player.health}% → ${after}%</p>`
  }
  if (item.kind === 'appliance') {
    const capability = item.capacity ? `<p>Capacity for ${meals(item.capacity)}.</p>`
      : item.slot === 'computer' ? '<p>Apply for jobs, place orders, and use online banking at home.</p>'
      : item.slot === 'tv' ? '<p>Displays on your home TV stand.</p>'
      : showStatInfo ? '<p>Auto Eat adds 1 Health per meal with a working stove or microwave.</p>' : '<p>Cooks stored food.</p>'
    const probability = showStatInfo ? `<p>${Math.round((item.breakChance ?? 0)*100)}% weekly break chance</p>` : ''
    const owned = player.food.appliances.filter(({item:appliance}) => appliance.id === item.id)
    const installed = owned.filter(({installed}) => installed).length
    return capability+probability+(owned.length ? `<p>${installed} installed · ${owned.length-installed} spare</p>` : '')
  }
  if (item.kind === 'gear') {
    const clothes = player.retail.clothes.find(outfit=>outfit.id === item.id)
    const owned = player.retail.gear.find(({item:gear}) => gear.id === item.id)
    const wear = item.wearWeeks ? `<p>${item.wearWeeks} weeks of wear per outfit. Only your best outfit wears down each week.</p>` : ''
    const outfits = clothes?.copies.length ?? 0
    const weeks = clothes?.copies.reduce((total,remaining)=>total+remaining,0) ?? 0
    const count = outfits ? `<p>${outfits} ${outfits === 1 ? 'outfit' : 'outfits'} with ${weeks} ${weeks === 1 ? 'week' : 'weeks'}
      of wear left. ${clothes?.active ? 'In use.' : 'In reserve.'}</p>`
      : owned?.count ? `<p>${escape(retailGearLabel(owned))}</p>` : ''
    const effect = showStatInfo && item.happiness ? `<p class="retail-item-effect">Happiness ${signed(item.happiness)}${item.use ? ' when used' : ''}</p>` : ''
    return wear+count+effect
  }
  if (item.kind === 'book' && item.subject) {
    return `<p>Saves study time on each remaining ${escape(item.subject)} course level at Bovine University.</p>
      ${showStatInfo ? `<p class="retail-item-effect">Happiness ${signed(item.happiness)}</p>` : ''}`
  }
  if (item.kind === 'treat') {
    const effects = showStatInfo ? [
      item.healthAfterUse !== undefined ? `Health ${player.health}% → ${Number(item.healthAfterUse.toFixed(2))}%` : '',
      item.happiness ? `Happiness ${signed(item.happiness)}` : '',
    ].filter(Boolean) : []
    return `<p>Does not count as a meal.</p>${item.extraMeal ? '<p>Cannabis: 2 meals needed this week.</p>' : ''}
      ${effects.map(effect=>`<p class="retail-item-effect">${effect}</p>`).join('')}`
  }
  const quantity = item.quantity ?? 1
  const meal = item.kind === 'meal' || item.kind === 'cold' || item.kind === 'pantry'
  const mealType = mealTypes[item.diet] ?? 'Standard'
  const diet = item.diet*([1,.5,.25][player.ledger.meals.length] ?? 0)
  const coverage = meal ? `<p>Covers ${quantity} ${quantity === 1 ? 'week' : 'weeks'}</p>
    <p class="retail-item-effect">Meal Type: ${mealType}${showStatInfo ? ` · ${signed(diet)} Health at End Week` : ''}</p>
    ${player.economyVersion === 2 && item.happiness ? `<p class="retail-item-effect">${signed(item.happiness)} Happiness if eaten first this week</p>` : ''}
    ${showStatInfo && mealType === 'Risky' ? '<p>Risky for a person.</p>' : ''}` : ''
  if (!storage) return coverage
  const cold = storage === 'cold'
  const used = cold ? player.food.coldUsed : player.food.pantryUsed
  const limit = cold ? player.food.coldCapacity : player.food.pantryCapacity
  const warning = cold && used + quantity > limit ? '<p>Food above capacity spoils at the start of your next turn.</p>' : ''
  return coverage+(item.kind === 'meal' ? '<p>Eat now or save for later.</p>' : '')
    +`<p>${cold ? `Food Capacity: ${used}/${limit}` : `${used}/${limit} Pantry space`}</p>`+warning
}

function spoilageNotice(player:Player) {
  const {spoiled,spoilage} = player.food
  if (!spoiled.length) return ''
  const lost = spoiled.reduce((sum,entry)=>sum+entry.quantity,0)
  const detail = spoilage ? `<p>Cold storage after spoilage <strong>${spoilage.coldUsed}/${spoilage.coldCapacity}</strong>.</p>` : ''
  return weeklyNotice('Food spoiled','dismiss-spoilage','Dismiss spoilage notice',`<div class="turn-notice-story">
    <img src="${roomImage('food-spoilage')}" alt="Spoiled food">
    <div role="status"><p>Spoiled food totaled ${meals(lost)}.</p>${detail}
      <ul class="turn-notice-lines">${spoiled.map(({name,quantity}) => `<li>${escape(name)} · ${meals(quantity)}</li>`).join('')}</ul></div>
  </div>`)
}

function applianceRepairNotice(message:string|undefined) {
  if (!message) return ''
  return weeklyNotice('Appliance repair notice','dismiss-repair-notice','Dismiss repair notice',
    `<div class="turn-notice-story" role="status">
      <img src="${roomImage('dented-daves-background')}" alt="Discount Dave’s Appliances">
      <p>${escape(message)}</p>
    </div>`)
}

export function playerNotices(player:Player,reducedMotion:boolean,showComprehensiveInfo:boolean,weeklyWindow = false,cbcFirst = false) {
  if (player.weeklyNoticesClosed) return ''
  const dismissed = player.dismissedWeeklyNotices ?? {}
  const cbc = !dismissed.cbc && cbcNewsCard(player,showComprehensiveInfo)
  const notice = (cbcFirst && cbc)
    || (!dismissed.weekend && weekendCard(player.weekend))
    || cbc
    || (!dismissed.health && healthCard(player))
    || (!dismissed.rent && rentDueCard(player))
    || (!dismissed.chauffeur && chauffeurCard(player))
    || (!dismissed.hours && hoursLostCard(player))
    || (!dismissed.repair && applianceRepairNotice(player.food.repairNotice))
    || (!dismissed.food && spoilageNotice(player))
    || (!dismissed.housing && housingNotices(player))
    || (!dismissed.employment && employmentCard(player))
    || (!dismissed.bank && bankNotices(player.bank))
    || (!dismissed.pawn && pawnNotices(player.pawn.notices))
    || (!dismissed.delivery && deliveryNotices(player.delivery))
    || (!dismissed.retail && privateRetailNotice(player.retail.notices))
    || (!dismissed.lottery && lotteryCard(player,reducedMotion))
  return notice ? `<div class="private-notices${weeklyWindow ? ' weekly-notice-window' : ''}">${notice}</div>` : ''
}

function storageStatus(player:Player) {
  const food = player.food
  return `<div class="storage-status"><span>Cold storage <strong>${food.coldUsed}/${food.coldCapacity}</strong></span><span>Pantry <strong>${food.pantryUsed}/${food.pantryCapacity}</strong></span></div>`
}

function basicFridge(player:Player) {
  return Boolean(rooms[player.home] && !player.food.fridgeOutOfService &&
    !player.food.appliances.some(entry => entry.installed && entry.item.slot === 'fridge'))
}

function homeSupplies(player:Player,camp = false) {
  const title = camp ? 'Camp supplies' : 'Home supplies'
  const equipment = new Set([
    ...(basicFridge(player) ? ['Basic fridge'] : []),
    ...player.food.appliances.map(({item}) => item.name),
    ...player.retail.gear.map(({item}) => item.name),
    player.delivery.phone.model.name,
  ])
  const packages = player.delivery.prime.orders
  return `<section class="home-supplies${camp ? ' camp-supplies' : ''}" aria-label="${title}">
    <h3>${title}</h3>
    ${storageStatus(player)}
    <div class="home-supply-shortcuts">
      ${action('belongings','Food','data-belongings-category="Food"')}
      ${action('belongings','Equipment','data-belongings-category="Equipment"')}
    </div>
    ${player.food.stock.length ? `<ul class="home-food-stock">${player.food.stock.map(({id,item,remaining}) =>
      `<li><strong>${escape(item.name)}</strong><span>${meals(remaining)}</span>
        <div class="stock-actions">${action('eat-stock','Eat one meal',`data-entry="${id}"`)}
        ${action('discard-stock','Discard',`data-entry="${id}"`)}</div></li>`).join('')}</ul>` : '<p>No food in storage.</p>'}
    <p class="home-equipment-list"><strong>Equipment</strong> ${[...equipment].map(escape).join(' · ')}</p>
    ${packages.length ? `<ul class="home-packages" aria-label="Pending packages">${packages.map(({name,dueWeek}) =>
      `<li>${escape(name ?? 'Package')} · Due Week ${dueWeek}</li>`).join('')}</ul>` : ''}
  </section>`
}

export function homeComputer(player:Player,venue:string|null) {
  if (venue !== player.home || player.location !== venue || !rooms[venue]) return
  return player.food.appliances.find(entry => entry.installed && entry.item.slot === 'computer')?.item
}

export function homeComputerNavigation(current:string,player:Player) {
  const available = Boolean(homeComputer(player,player.location))
  const sites = [
    {id:'online',label:'Online Job Search',blocked:!player.hiring.access.computer},
    {id:'delivery',label:'Order Goods',blocked:Boolean(player.delivery.prime.computerBlocked)},
    {id:'payments',label:'Online Payments',blocked:!player.bank.accessible},
    {id:'accounts',label:'Savings, Loans &amp; Stocks',blocked:!player.bank.accessible},
  ]
  return `<nav class="home-computer-nav" aria-label="Computer websites">${sites.map(({id,label,blocked}) =>
    action('home-computer-site',label,`data-home-site="${id}"${current === id ? ' aria-current="page"' : ''}${!available || blocked ? ' disabled' : ''}`)
  ).join('')}</nav>`
}

function computerPrograms(player:Player) {
  const orderingBlocked = player.delivery.prime.computerBlocked
  return `${player.hiring.access.computer ? hiringLink('computer','Online Job Search') : ''}
    ${action('open-delivery','Order Goods',`data-delivery-page="computer-prime"${orderingBlocked ? ' disabled' : ''}`)}
    ${orderingBlocked ? `<p>${escape(orderingBlocked)}</p>` : ''}
    ${player.bank.accessible ? action('open-bank','Online Payments','data-bank-tab="payments"')+
      action('open-bank','Savings, Loans &amp; Stocks','data-bank-tab="savings"') : ''}
    ${action('close-computer','Back to apartment')}`
}

function homeInspector(title:string, content:string, command:string, closeLabel:string, extra = '', focus = '') {
  return `<aside class="right-rail home-inspector${extra}" id="home-inspector" aria-labelledby="home-inspector-title">
    <header class="home-inspector-header"><h3 id="home-inspector-title"${focus}>${title}</h3>${close(command,closeLabel)}</header>
    <div class="home-inspector-content">${content}</div>
  </aside>`
}

const resultTitles = {garbage:'Eat From Garbage',relax:'Relax','relax-week':'Full Relax',
  work:'Work','work-week':'Work For Week'} as const

function homeActionResult(result:string,art:string,options:HomeSceneOptions,extra:string) {
  if (!result && !options.resultDetail) return ''
  const {resultAction,resultDetail} = options
  const title = resultAction ? resultTitles[resultAction] : art === 'garbage-can' ? resultTitles.garbage : 'Action result'
  const content = `${art ? `<img class="item-art" src="${roomImage(art)}" alt="Garbage can">` : ''}
    <div class="result" role="status">${result ? `<p>${escape(result)}</p>` : ''}
      ${resultDetail && resultDetail !== result ? `<p>${escape(resultDetail)}</p>` : ''}</div>`
  return homeInspector(title,content,'dismiss-result','Dismiss result',extra)
}

export function preserveDeskFocus(board:HTMLElement) {
  const desk = board.querySelector<HTMLButtonElement>('.home-computer:not(:disabled)')
  const previous = desk?.getAttribute('aria-expanded')
  return () => {
    if (!previous) return
    const current = board.querySelector<HTMLButtonElement>('.home-computer:not(:disabled)')
    const expanded = current?.getAttribute('aria-expanded')
    if (!current || expanded === previous) return
    const target = expanded === 'true' ? board.querySelector<HTMLElement>('[data-home-computer-heading]') : current
    target?.focus({preventScroll:true})
  }
}

export function apartmentBankView(player:Player,venue:string,category:string|null,selection:string|null,draft:BankDraft,result:string) {
  const bank = bankSections(player,category,selection,draft)
  return `<section class="overlay venue career-venue private" data-venue="${venue}" role="dialog" aria-label="Savings, Loans &amp; Stocks">
    ${heading('Savings, Loans &amp; Stocks','close-bank','Close online banking')}${homeComputerNavigation('accounts',player)}
    <div class="venue-content unstaffed">
      <aside class="rail">${bank.categories}${action('close-bank','Back to computer')}${receiptMarkup(result)}</aside>
      <section class="catalog career-catalog" aria-label="Online bank services">${bank.catalog}</section>
      <aside class="right-rail">${bank.details}</aside>
    </div>
  </section>`
}

export function onlinePaymentsView(player:Player,venue:string,payment:string,result:string) {
  const back = venue === 'library' ? 'Back to Library' : 'Back to computer'
  return `<section class="overlay venue private" data-venue="${venue}" role="dialog" aria-label="Online Payments">
    ${heading('Online Payments','close-bank','Close online payments')}${venue === 'library' ? '' : homeComputerNavigation('payments',player)}
    <div class="phone-content">${housingPhone(player,payment,result)}${action('close-bank',back)}</div>
  </section>`
}

export function apartmentView(player:Player, venue:string, name:string, purchase:string, result:string, resultArt:string,
  computerOpen = false, showActionTimes = true, options:HomeSceneOptions = {}, greeting?:string|null) {
  const room = rooms[venue]
  if (!room) return ''
  const resident = player.home === venue
  const computer = homeComputer(player,venue)
  const computerArt = resident ? player.food.appliances.filter(entry=>entry.item.slot === 'computer')
    .sort((a,b)=>b.item.price-a.item.price)[0]?.item : undefined
  const tv = resident ? player.food.appliances.filter(entry=>entry.item.slot === 'tv')
    .sort((a,b)=>b.item.price-a.item.price)[0]?.item : undefined
  const books = resident && (player.retail.books.length || player.retail.gear.some(({item})=>item.category === 'Books' || item.id === 'dollar-colouring'))
  const {housing} = player
  const rentOpen = resident && options.inspector === 'rent'
  const termsOpen = !resident && options.inspector === 'lease' && Boolean(housing.leaseOffer)
  const actionResult = homeActionResult(result,resultArt,options,' apartment-result camp-result')
  const deskOpen = Boolean(computer && computerOpen && !rentOpen && !actionResult)
  const inspector = rentOpen
    ? homeInspector('Pay Rent',housingStatus(housing)+prepayOffer(housing),'close-home-inspector','Close rent details')
    : termsOpen ? homeInspector('Rental terms',rentalTerms(housing),'close-home-inspector','Close rental terms')
      : actionResult || (deskOpen ? homeInspector('Home computer',computerPrograms(player),'close-computer','Close computer',
        ' home-computer-inspector',' data-home-computer-heading tabindex="-1"') : '')
  const commonActions = action('garbage','Eat From Garbage',player.minutes ? '' : 'disabled') + workActions(player,venue,showActionTimes)
  const home = `<div class="apartment-rent">
    ${housing.dueWeek === null ? '' : `<p>Next rent: Week ${housing.dueWeek}</p>`}
    ${action('show-rent-info','Pay Rent',`aria-controls="home-inspector" aria-expanded="${rentOpen}"`)}
    ${housingStatus({...housing,rent:null,dueWeek:null})}
  </div>
    ${receiptMarkup(purchase)}
    <div class="apartment-actions">
      ${commonActions}
      <div class="apartment-relax-row">${relaxActions(player,venue)}</div>
      ${action('belongings','My Belongings','class="primary"')}
    </div>
    ${homeSupplies(player)}`
  const offer = `<div class="apartment-rent">${rentOffer(housing,termsOpen)}</div>
    ${receiptMarkup(purchase)}
    <div class="apartment-actions">${commonActions}</div>`
  const dismissLabel = rentOpen ? 'Dismiss rent details' : termsOpen ? 'Dismiss rental terms'
    : deskOpen ? 'Dismiss computer' : actionResult ? 'Dismiss apartment result' : undefined
  const dismissAction = rentOpen || termsOpen ? 'close-home-inspector' : deskOpen ? 'close-computer' : 'dismiss-result'
  const picture = venueScenery(roomImage(resident ? room.interior : room.exterior),resident ? room.inside : room.outside,
    'apartment-image',dismissLabel,dismissAction)
  const scene = `<div class="computer-room scenery-art">${picture}
    ${books ? `<img class="home-prop home-books" src="${roomImage('apartment-books')}" alt="Books on the bookshelf">` : ''}
    ${tv ? `<img class="home-prop home-tv" src="${retailImage(tv)}" alt="${escape(tv.name)} on the TV stand">` : ''}
    ${computerArt ? action(deskOpen ? 'close-computer' : 'open-computer',`<img src="${retailImage(computerArt)}" alt="">`,
      `class="home-computer" aria-label="${computer ? 'Use '+escape(computer.name) : 'Out of service '+escape(computerArt.name)}" aria-controls="home-inspector" aria-expanded="${deskOpen}"${computer ? '' : ' disabled'}`) : ''}</div>`
  return `<section class="overlay venue apartment private" data-venue="${venue}" aria-label="${escape(name)} venue">
    ${heading(escape(name),'close-venue','Close venue')}
    <div class="venue-content apartment-scene computer-scene">${scene}
      ${workerPortraitImage(player.workerPortrait)}
      <section id="apartment-activities" class="apartment-info ${resident ? 'is-resident' : 'is-visitor'}" aria-label="Apartment activities">
        ${resident ? home : offer}
      </section>
      ${inspector}
      ${ambientVenueGreeting(inspector ? null : greeting)}
    </div>
  </section>`
}

export function parkView(player:Player,venue:string,name:string,result:string,resultArt:string,showStats = true,showActionTimes = true,
  options:HomeSceneOptions = {}, greeting?:string|null) {
  const west = venue === parkHome
  const resident = west && player.home === venue
  const camp = west && (options.campOccupied ?? resident)
  const scene = camp ? 'west-end-park-camp' : west ? 'west-end-park-worn' : 'riverside-park'
  const description = camp ? 'West End Park with patchy grass, scattered litter, and a canvas tent on the lawn'
    : west ? 'West End Park with patchy grass and litter along an oval gravel path'
      : 'Riverside Park with a willow beside a stone-edged lily pond and a curving path'
  const context = !player.minutes ? 'No time left to relax this week.' : !west ? 'Relax by the river with no mugging risk.'
    : showStats ? `Relaxing here has a ${parkMugging.chance*100}% chance of a mugging. Lose up to ${money(parkMugging.loss)}.`
      : 'There’s a risk of mugging here.'
  const inspector = homeActionResult(result,resultArt,options,resident ? ' park-result camp-result' : ' park-result')
  return `<section class="overlay venue apartment park private" data-venue="${venue}" aria-label="${escape(name)} venue">
    ${heading(escape(name),'close-venue','Close venue')}
    <div class="venue-content apartment-scene park-scene"><div class="computer-room scenery-art">
      ${venueScenery(roomImage(scene),description,'apartment-image',inspector ? 'Dismiss park result' : undefined)}</div>
      ${workerPortraitImage(player.workerPortrait)}
      <section class="park-controls" aria-label="Park activities"><p>${context}</p>
        ${resident ? `<p>Your home</p><p>No power at West End Park.</p>${housingStatus(player.housing)}` : ''}
        ${action('garbage','Eat From Garbage',player.minutes ? '' : 'disabled')}
        ${workActions(player,venue,showActionTimes)}
        <div class="apartment-relax-row">${relaxActions(player,venue)}</div>
        ${resident ? action('belongings','My Belongings','class="primary"')+homeSupplies(player,true) : ''}
      </section>
      ${inspector}
      ${ambientVenueGreeting(inspector ? null : greeting)}
    </div>
  </section>`
}

type Owned = {key:string;name:string;image:string;description?:string;summary:string;entry?:number;repair?:{id:number;cost:number};details?:string}
type BelongingsCategory = typeof belongingsCategories[number]

function belongingsGearCategory(item:Player['retail']['gear'][number]['item']):BelongingsCategory {
  if (item.costumeBonus) return 'Clothing'
  if (item.category === 'Transport') return 'Transport'
  if (item.id === 'dollar-colouring') return 'Books'
  if (item.category === 'Impulse buys') return 'Equipment'
  return 'Entertainment'
}

export function rotateBelongingsPreview(board:HTMLElement) {
  const image = board.querySelector<HTMLImageElement>('[data-belongings-previews]')
  if (!image) return
  const previews = JSON.parse(image.dataset.belongingsPreviews!) as Pick<Owned,'name'|'image'>[]
  const index = (Number(image.dataset.previewIndex ?? 0) + 1) % previews.length
  image.dataset.previewIndex = String(index)
  image.src = previews[index].image
  image.alt = previews[index].name
}

export function belongingsView(player:Player, category:string|null, selection:string|null, result:string) {
  const active = category ?? 'All'
  const includes = (name:string) => active === 'All' || name === active
  const owned:Owned[] = []
  if (includes('Food')) {
    for (const {id,item,remaining} of player.food.stock) owned.push({
      key:'stock-'+id,name:item.name,image:retailImage(item),entry:id,description:item.description,
      summary:meals(remaining)+' · '+(item.storage === 'pantry' ? 'Pantry' : 'Cold storage'),
    })
  }
  if (includes('Appliances')) {
    if (basicFridge(player)) owned.push({
      key:'starter-fridge',name:'Basic fridge',image:foodImage('starter-fridge'),description:'Included with the apartment.',summary:'Installed · Capacity for 2 meals',
    })
    for (const {id,item,installed,condition,repairCost} of player.food.appliances) {
      const status = condition === 'working' ? (player.housing.powered ? installed ? 'Installed' : 'Spare' : 'Unpowered')
        : condition === 'damaged' ? 'Damaged' : 'Broken'
      owned.push({
        key:'appliance-'+id,name:item.name,image:retailImage(item),description:item.description,
        summary:status+(item.capacity ? ' · Capacity for '+meals(item.capacity) : ''),
        repair:repairCost === undefined ? undefined : {id,cost:repairCost},
      })
    }
  }
  if (includes('Books')) {
    for (const [index,subject] of player.retail.books.entries()) {
      const book = catalog('library').find(item => 'subject' in item && item.subject === subject)
      owned.push({key:'book-'+index,name:book?.name ?? subject,image:book ? retailImage(book) : '',
        description:book?.description,summary:'Study discount'})
    }
  }
  if (includes('Phone')) {
    const {phone:current,sparePhones} = player.delivery
    const phones = [{phone:current,inUse:true,blocked:undefined},...sparePhones.map(phone => ({phone,inUse:false,blocked:phone.blocked}))]
    for (const {phone,inUse,blocked} of phones) {
      const condition = phone.batteryDead ? ' · Battery dead' : phone.cracked ? ' · Screen cracked' : ''
      owned.push({
        key:inUse ? 'phone-active' : 'phone-'+phone.copy,name:phone.model.name,
        image:phone.itemId === 'basic-phone' ? retailImage({id:phone.itemId,artPath:'./location-art/starter-products/basic-phone.png'})
          : asset('graphics/phones/best/'+phone.itemId+'.png'),
        summary:(inUse ? 'Phone in use' : 'Spare')+condition,
        details:!inUse && phone.copy ? action('activate-phone','Activate spare phone',
          `data-delivery-item="${phone.copy}" class="primary"${blocked ? ' disabled' : ''}`)
          +(blocked ? `<p>${escape(blocked)}</p>` : '') : '',
      })
    }
  }
  if (includes('Clothing')) {
    for (const item of player.retail.clothes.filter(item => item.copies.length)) owned.push({
      key:item.id,name:item.name,image:asset('graphics/retail/threads-products/'+item.id+'.png'),summary:clothesLabel(item),
      description:'Usable life in weeks for each copy · '+item.copies.join(', '),
    })
  }
  for (const entry of player.retail.gear) {
    const {item} = entry
    const tab = belongingsGearCategory(item)
    if (includes(tab)) owned.push({
      key:item.id,name:item.name,image:retailImage(item),description:item.description,summary:retailGearLabel(entry),details:retailGearDetails(entry),
    })
  }
  if (includes('Transport')) {
    const {bike,scooter} = player.transport
    for (const vehicle of [bike,scooter]) {
      if (!vehicle || owned.some(entry=>entry.key === vehicle.id)) continue
      const product = productById(vehicle.id)
      owned.push({key:vehicle.id,name:vehicle.name,image:product ? retailImage(product) : '',
        summary:'remaining' in vehicle ? `${vehicle.remaining}/${vehicle.units} bikes working` : 'Owned scooter'})
    }
  }
  if (includes('Deliveries')) {
    for (const order of player.delivery.prime.orders) {
      const product = productById(order.itemId)
      owned.push({key:'package-'+order.id,name:order.name ?? 'Package',image:product ? retailImage(product) : '',
        summary:`Prepaid · Due at the start of Week ${order.dueWeek}`})
    }
  }
  const selected = owned.find(entry => entry.key === selection)
  const previews = owned.filter(entry=>entry.image).map(({name,image})=>({name,image}))
  const preview = selected ?? previews[0]
  const empty = active === 'All' ? 'No belongings yet.' : `Nothing in ${active.toLowerCase()} yet.`
  const tabs = new Set<BelongingsCategory>(['All','Food','Appliances','Entertainment','Phone'])
  for (const {item} of player.retail.gear) tabs.add(belongingsGearCategory(item))
  if (player.retail.books.length) tabs.add('Books')
  if (player.retail.clothes.some(item=>item.copies.length)) tabs.add('Clothing')
  if (player.transport.bike || player.transport.scooter) tabs.add('Transport')
  if (player.delivery.prime.orders.length) tabs.add('Deliveries')
  const selectedTab = belongingsCategories.find(name=>name === active)
  if (selectedTab) tabs.add(selectedTab)
  return `<section class="overlay venue belongings private" data-venue="belongings" aria-label="My Belongings">
    ${heading('My Belongings','close-venue','Close venue')}
    <div class="venue-content">
      <aside class="rail"><nav aria-label="Categories"><span>Categories</span><div>${belongingsCategories.filter(name=>tabs.has(name)).map(name =>
        action('belongings-category-'+belongingsCategories.indexOf(name),name,`aria-pressed="${name === active}"`)).join('')}</div></nav>
        <div class="venue-actions">${action('back-apartment',player.home === 'west-park' ? 'Back to camp' : 'Back to apartment')}</div></aside>
      <section class="catalog" aria-label="Owned items">
        ${active === 'Food' ? storageStatus(player) : active === 'Clothing' ? costumeOptions(player.retail) : ''}
        ${owned.length ? owned.map(entry => `<button type="button" class="catalog-item" data-owned="${escape(entry.key)}" aria-pressed="${selection === entry.key}"${selection === entry.key ? ' aria-controls="belongings-detail" aria-expanded="true"' : ''}>
          <span>${escape(entry.name)}</span><strong class="belongings-row-summary">${escape(entry.summary)}</strong></button>`).join('') : `<p>${empty}</p>`}
      </section>
      <aside class="right-rail" aria-label="Belongings preview">
        <div class="belongings-idle-portrait">${portraitImage(player.portrait,'setup',`Portrait for ${player.name}: ${portraitName(player.portrait)}`)}</div>
        ${preview?.image ? `<img class="belongings-preview${selected ? ' item-art' : ''}" src="${preview.image}" alt="${escape(preview.name)}"${!selected && previews.length > 1 ? ` data-belongings-previews="${escape(JSON.stringify(previews))}"` : ''}>` : ''}
        ${selected ? `<section class="belongings-detail" id="belongings-detail" aria-labelledby="belongings-item-title">
          <header class="panel-header"><h3 id="belongings-item-title">${escape(selected.name)}</h3>${close('dismiss-retail-details','Close item details')}</header>
          <div class="item-details">${selected.description ? `<p>${escape(selected.description)}</p>` : ''}<p>${escape(selected.summary)}</p>
          ${selected.details ?? ''}
          ${selected.entry !== undefined ? `<div class="stock-actions">${action('eat-stock','Eat',`class="primary" data-entry="${selected.entry}"`)}
            ${action('discard-stock','Discard',`data-entry="${selected.entry}"`)}</div>` : ''}
          ${selected.repair ? `<p>Repair quote ${money(selected.repair.cost)}</p>
            ${action('repair-appliance','Repair',`data-repair="${selected.repair.id}" class="primary"${player.cash < selected.repair.cost ? ' disabled' : ''}`)}` : ''}</div></section>` : ''}
        ${result ? `<p class="result" role="status">${escape(result)}${close('dismiss-result','Dismiss result')}</p>` : ''}
      </aside>
    </div>
  </section>`
}
