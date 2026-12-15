import {money} from '../../packages/game-core/index.ts'
import {type pawnProjection,type PawnAction} from '../../packages/game-core/pawn.ts'
import {asset,escape} from './ui-assets.ts'
import {action,close,heading} from './ui-controls.ts'
import './pawn-view.css'

type Pawn = ReturnType<typeof pawnProjection> & {accessible:boolean}
type PawnPlayer = {version:number; cash:number; startedWeek:number; pawn:Pawn}
type RepairCopy = {id:number;item:{id:string;name:string};repairCost?:number}
type PawnTab = 'buy'|'pawn'|'sell'|'redeem'
type PawnCard = {
  key:string; itemId:string; name:string; price:number; terms:string; blocked?:boolean
  label:string; title:string; confirm:string; command:PawnAction
  condition?:string
}
export type PawnReview = {
  command:(PawnAction | {type:'repairAppliance';copy:number}) & {quoteVersion:number}
  itemId:string; name:string; title:string; confirm:string; terms:string
}
const tabs:Record<PawnTab,string> = {buy:'Buy',pawn:'Pawn',sell:'Sell',redeem:'Redeem'}

export function pawnItemImage(id:string) {
  return asset('graphics/retail/pawn-again-products/'+id+'.png') || asset('graphics/pawn/'+id+'.png') || asset('graphics/products/'+id+'.png')
}

function tabFor(tab:string|null):PawnTab {
  return tab === 'pawn' || tab === 'sell' || tab === 'redeem' ? tab : 'buy'
}

function cards(player:PawnPlayer, tab:PawnTab):PawnCard[] {
  const {pawn,cash,startedWeek:week} = player
  if (tab === 'buy') return pawn.listings.map(listing => ({
    key:'listing-'+listing.id,itemId:listing.item.id,name:listing.item.name,price:listing.price,
    terms:`Pre-owned. Buy for ${money(listing.price)}.`+(listing.expiresWeek ? ` Available through Week ${listing.expiresWeek-1}.` : ''),
    blocked:cash < listing.price,label:'Buy',title:'Review pawn purchase',confirm:'Confirm pawn purchase',
    command:{type:'buyPawn',listing:listing.id,listingVersion:listing.version},
  }))
  if (tab === 'redeem') return pawn.tickets.map(ticket => ({
    key:'ticket-'+ticket.id,itemId:ticket.item.id,name:ticket.item.name,price:ticket.payoff,
    terms:`Loan ${money(ticket.loan)} plus ${money(ticket.payoff-ticket.loan)} interest. Redeem for ${money(ticket.payoff)} through Week ${ticket.dueWeek}.`,
    blocked:cash < ticket.payoff,label:'Redeem',title:'Review redemption',confirm:'Confirm redemption',
    command:{type:'redeemPawn',ticket:ticket.id},
  }))
  const pawning = tab === 'pawn'
  return pawn.owned.map(copy => {
    const amount = pawning ? copy.loan : copy.sale
    const terms = pawning
      ? `Get ${money(amount)} now. Repay ${money(copy.payoff)} through Week ${copy.dueWeek} at 40% interest. Unpaid items go on sale in Week ${copy.dueWeek+1}.`
      : `Get ${money(amount)} now. This sale is final. Anyone can buy it from Week ${week+1}.`
    const impact = copy.capacityChanges
      ? ` Food Capacity after removal: ${copy.coldUsed}/${copy.coldCapacity}.`+(copy.coldUsed > copy.coldCapacity ? ' Excess food spoils next turn.' : '') : ''
    const phone = copy.item.kind === 'phone'
    const condition = phone ? copy.installed ? 'Phone in use' : 'Spare' : copy.installed ? 'Installed' : 'Spare in My Belongings'
    return {
      key:'copy-'+copy.id,itemId:copy.item.id,name:copy.item.name,price:amount,
      terms:condition+'. '+terms+impact,condition,
      label:pawning ? 'Pawn' : 'Sell',title:pawning ? 'Review pawn' : 'Review sale',confirm:pawning ? 'Confirm pawn' : 'Sell permanently',
      command:{type:pawning ? 'pawnAppliance' : 'sellAppliance',copy:copy.id},
    }
  })
}

export function pawnSections(player:PawnPlayer,category:string|null,selection:string|null,preview:string|null,draft?:PawnReview) {
  const tab = tabFor(category)
  const categories = `<nav aria-label="Categories"><h3 class="retail-category-label">Pawn shop services</h3>${Object.entries(tabs).map(([id,label]) =>
    action('pawn-tab',label,`data-pawn-tab="${id}" aria-pressed="${id === tab}"`)).join('')}</nav>`
  if (!player.pawn.accessible) return {categories,catalog:'<p>Visit Pawn Again to trade.</p>',details:''}
  const offers = cards(player,tab)
  const picked = offers.find(offer => offer.key === selection)
  const direct = tab === 'buy' || tab === 'redeem'
  const empty = tab === 'redeem' ? 'No pawn tickets to redeem.' : tab === 'buy' ? 'No listings currently available.' : 'No working appliances or phones available to trade.'
  const catalog = offers.length ? offers.map(offer => `<div class="pawn-offer">
    ${action('pawn-inspect',escape(offer.name)+(offer.condition ? `<small>${escape(offer.condition)}</small>` : ''),
      `data-pawn-key="${offer.key}" aria-label="${escape(offer.name)}"${offer.condition ? ` aria-description="${escape(offer.condition)}"` : ''}
      aria-controls="pawn-inspector" aria-expanded="${offer.key === selection}" aria-pressed="${offer.key === selection}"`)}
    ${action(direct ? 'pawn-direct' : 'pawn-action',money(offer.price),`data-pawn-offer="${offer.key}" aria-label="${offer.label} ${escape(offer.name)}" class="primary"${offer.blocked ? ' disabled' : ''}`)}
  </div>`).join('') : `<p>${empty}</p>`
  const article = picked ? `<div id="pawn-inspector" class="item-details pawn-details"${draft ? ` role="region" aria-label="${draft.title}"` : ''}>
    <h3>${escape(picked.name)}</h3><p>${escape(draft?.terms ?? picked.terms)}</p>
    ${draft ? `<div class="pawn-confirm-actions">${action('confirm-pawn-inline',draft.confirm,'class="primary"')}${action('cancel-pawn-inline','Cancel')}</div>` : ''}</div>`
    : '<div id="pawn-inspector" hidden></div>'
  const idle = tab === 'buy' ? offers[0] : undefined
  const art = picked?.itemId ?? preview ?? idle?.itemId
  const details = (art ? `<img class="item-art" src="${pawnItemImage(art)}" alt="${escape(picked?.name ?? (preview ? 'Most recent appliance' : idle?.name ?? 'Pre-owned goods'))}">` : '')+article
  return {categories,catalog,details}
}

export function focusPawnTitle(board:HTMLElement,key:string|null) {
  if (key) board.querySelector<HTMLButtonElement>(`.venue [data-pawn-key="${CSS.escape(key)}"]`)?.focus({preventScroll:true})
}

export function pawnReview(player:PawnPlayer,tab:string|null,selection:string|null):PawnReview|undefined {
  if (!player.pawn.accessible) return
  const item = cards(player,tabFor(tab)).find(entry => entry.key === selection)
  if (!item || item.blocked) return
  return {command:{...item.command,quoteVersion:player.version},itemId:item.itemId,name:item.name,
    title:item.title,confirm:item.confirm,terms:item.terms}
}

export function repairReview(player:{version:number;cash:number},copy:RepairCopy):PawnReview|undefined {
  if (copy.repairCost === undefined || player.cash < copy.repairCost) return
  return {command:{type:'repairAppliance',copy:copy.id,quoteVersion:player.version},itemId:copy.item.id,name:copy.item.name,
    title:'Review repair',confirm:'Confirm repair',terms:`Repair for ${money(copy.repairCost)}.`}
}

export function pawnConfirmation(review:PawnReview,cancel:string) {
  return `<section class="overlay confirm private" role="dialog" aria-label="${review.title}">
    ${heading(review.title,cancel,'Close pawn or repair review')}
    <div class="review-content"><p>${escape(review.name)}</p><p>${escape(review.terms)}</p>
      <footer>${action(cancel,'Cancel')}${action('confirm-pawn',review.confirm,'class="primary"')}</footer></div></section>`
}

export function pawnNotices(notices:string[]) {
  if (!notices.length) return ''
  return `<aside class="housing-notices private" aria-label="Pawn Again notices"><div role="status">
    <h3>Pawn Again notices</h3>${notices.map(message => `<p>${escape(message)}</p>`).join('')}</div>
    ${close('dismiss-pawn-notice','Dismiss pawn notice')}</aside>`
}

export function repairNotice(message:string|undefined) {
  if (!message) return ''
  return `<aside class="housing-notices private" aria-label="Appliance repair notice"><div role="status">
    <h3>Appliance repair notice</h3><p>${escape(message)}</p></div>
    ${close('dismiss-repair-notice','Dismiss repair notice')}</aside>`
}
