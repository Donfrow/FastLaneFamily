import {money} from '../../packages/game-core/index.ts'
import {loanSizes,type BankAction,type bankProjection} from '../../packages/game-core/banking.ts'
import {escape} from './ui-assets.ts'
import {action,heading} from './ui-controls.ts'
import {weeklyNotice} from './weekly-notice.ts'
import './bank-ticker.css'

type Bank = ReturnType<typeof bankProjection>
type Stock = Bank['stocks'][number]
type BankPlayer = {version:number;cash:number;bank:Bank & {accessible:boolean}}
export type BankDraft = {amount:string;shares:string;loanSize:number}
export const defaultBankDraft = ():BankDraft => ({amount:'',shares:'1',loanSize:loanSizes[0]})
export type BankReview = {
  command:BankAction & {quoteVersion:number}
  title:string
  confirm:string
  rows:Array<{label:string;value:string}>
}
type BankSections = {categories:string;catalog:string;details:string}

function tickerMovement(change:number|undefined) {
  const direction = change === undefined || change === 0 ? 'flat' : change > 0 ? 'up' : 'down'
  const amount = change === undefined ? '—' : (change > 0 ? '+' : change < 0 ? '−' : '')+money(Math.abs(change))
  return `<span data-movement="${direction}" title="${change === undefined ? 'No previous week’s quote' : 'Change since last week'}">${amount}</span>`
}

function tickerTrack(id:string,label:string,entries:string) {
  return `<div class="bank-ticker-window" id="${id}" role="region" aria-label="${label}" tabindex="0">
    <div class="bank-ticker-track"><ul>${entries}</ul><ul aria-hidden="true">${entries}</ul></div></div>`
}

export function bankStockTicker(bank:Bank,paused:boolean,still:boolean,physical:boolean) {
  const change = (stock:Stock)=>stock.previousQuote === undefined ? undefined : stock.quote-stock.previousQuote
  const quotes = bank.stocks.map(stock=>`<li data-ticker-symbol="${escape(stock.ticker)}"><strong>${escape(stock.ticker)}</strong>
    <span>${money(stock.quote)}</span> ${tickerMovement(change(stock))}</li>`).join('')
  const positions = physical ? bank.stocks.filter(stock=>stock.shares > 0) : []
  const holdings = positions.map(stock=>{
    const difference = change(stock)
    return `<li data-ticker-holding="${escape(stock.ticker)}"><strong>${escape(stock.ticker)}</strong> ×${stock.shares} · ${money(stock.value)} value ·
      ${tickerMovement(difference === undefined ? undefined : difference*stock.shares)}${difference === undefined ? '' : ` total (${tickerMovement(difference)}/share)`}</li>`
  }).join('')
  return `<div id="bank-stock-ticker"${paused ? ' data-paused' : ''}${still ? ' data-still' : ''}>
    ${tickerTrack('bank-stock-ticker-quotes','Share prices and changes since last week',quotes)}
    ${action('bank-ticker-toggle',paused ? 'Resume' : 'Pause',`id="bank-ticker-toggle" aria-label="${paused ? 'Resume' : 'Pause'} stock ticker"
      aria-controls="bank-stock-ticker-quotes${holdings ? ' bank-holdings-quotes' : ''}"`)}
    ${holdings ? `<div id="bank-holdings-ticker"><span>Your holdings</span>${tickerTrack('bank-holdings-quotes','Your holdings ticker',holdings)}</div>` : ''}
  </div>`
}

export function setBankTickerPaused(board:HTMLElement,paused:boolean) {
  const ticker = board.querySelector('#bank-stock-ticker')
  const button = ticker?.querySelector('#bank-ticker-toggle')
  if (!ticker || !button) return
  ticker.toggleAttribute('data-paused',paused)
  button.textContent = paused ? 'Resume' : 'Pause'
  button.setAttribute('aria-label',paused ? 'Resume stock ticker' : 'Pause stock ticker')
}

export function preserveBankTicker(board:HTMLElement) {
  const windows = [...board.querySelectorAll<HTMLElement>('.bank-ticker-window')].map(region=>({id:region.id,
    text:region.querySelector('ul')?.textContent,scroll:region.scrollLeft,
    time:region.querySelector('.bank-ticker-track')?.getAnimations()[0]?.currentTime}))
  const active = document.activeElement
  const focusId = active instanceof HTMLElement && active.closest('#bank-stock-ticker') ? active.id : ''
  return () => {
    for (const {id,text,time,scroll} of windows) {
      const region = board.querySelector<HTMLElement>(`#${CSS.escape(id)}`)
      if (region?.querySelector('ul')?.textContent !== text || !region) continue
      const animation = region.querySelector('.bank-ticker-track')?.getAnimations()[0]
      if (animation && time !== undefined) animation.currentTime = time
      region.scrollLeft = scroll
    }
    if (focusId) board.querySelector<HTMLElement>(`#${CSS.escape(focusId)}`)?.focus({preventScroll:true})
  }
}

const tabs = [
  {id:'savings',label:'Savings'},
  {id:'loans',label:'Loans'},
  {id:'exchange',label:'Stock Exchange'},
]
const bankActionTypes = ['depositSavings','withdrawSavings','requestLoan','buyShares','sellShares','payLoan']
export const isBankActionType = (type:string|undefined):type is BankAction['type'] =>
  Boolean(type && bankActionTypes.includes(type))

export function updateBankDraft(input:HTMLInputElement|HTMLSelectElement,draft:BankDraft) {
  if (input.name === 'bank-amount') draft.amount = input.value
  else if (input.name === 'bank-shares') draft.shares = input.value
  else if (input.name === 'bank-loan-size') draft.loanSize = Number(input.value)
  else return false
  return true
}
const amountRow = (label:string,cents:number) => ({label,value:money(cents)})
const reviewTable = (rows:BankReview['rows']) => `<dl class="housing-rows">${rows.map(({label,value}) => `<dt>${escape(label)}</dt><dd>${escape(value)}</dd>`).join('')}</dl>`

function bankButton(label:string, key:BankAction['type'], extra = '') {
  return action('bank-action',label,`data-bank-action="${key}" ${extra}`)
}

const bankTab = (id:string,label:string,pressed?:boolean) =>
  action('bank-tab',label,`data-bank-tab="${id}"${pressed === undefined ? '' : ` aria-pressed="${pressed}"`}`)

export function bankSections(player:BankPlayer, tab:string|null, selection:string|null, draft:BankDraft, library = false):BankSections {
  const {bank} = player
  const selected = tab ?? 'savings'
  const visibleTabs = library ? tabs.filter(tab=>tab.id === 'exchange') : tabs
  const categories = `<nav aria-label="Categories">${library ? '' : '<h3 class="retail-category-label">Banking services</h3>'}${visibleTabs.map(({id,label}) =>
    bankTab(id,label,id === selected || (id === 'exchange' && selected === 'holdings'))).join('')}</nav>
    ${library ? action('close-bank','Back to Library') : ''}`
  if (!bank.accessible) return {categories,catalog:'<p>Go to the bank to use these services.</p>',details:''}
  if (selected === 'exchange') return exchange(bank,categories,selection,draft)
  if (selected === 'holdings') return {categories,catalog:holdings(bank),details:''}
  if (selected === 'loans') return loanView(player,categories,draft)
  return {
    categories,
    catalog:`<div class="bank-service"><div class="bank-savings-summary">
      <p>Savings balance ${money(bank.savings)}</p><p>Stocks ${money(bank.stockValue)}</p></div>
      <p>This week’s savings rate is ${bank.savingsRate.toFixed(2)}%. Interest is credited at round start.</p>
      <div class="bank-buttons bank-savings-controls">
        <label>Amount ($)<input type="text" inputmode="decimal" name="bank-amount" maxlength="18" autocomplete="off" value="${escape(draft.amount)}"></label>
        ${bankButton('Deposit','depositSavings')}${bankButton('Withdraw','withdrawSavings')}</div></div>`,
    details:'',
  }
}

function exchange(bank:Bank,categories:string,selection:string|null,draft:BankDraft):BankSections {
  const picked = bank.stocks.find(stock => stock.ticker === selection)
  const catalog = `<h3>Stock Exchange</h3><p>Holdings value ${money(bank.stockValue)}</p>
    ${bankTab('holdings','Your holdings')}
    <div class="bank-quotes" aria-label="Stock prices">${bank.stocks.map(stock =>
      `<button type="button" class="catalog-item" data-stock="${stock.ticker}" aria-pressed="${picked?.ticker === stock.ticker}"
       aria-label="${escape(stock.ticker+' '+stock.name)}" aria-describedby="stock-movement-${stock.ticker}"><span><b>${stock.ticker}</b> ${escape(stock.name)}</span>
       <span><strong>${money(stock.quote)}</strong>${weeklyStockMovement(stock)}</span></button>`).join('')}</div>`
  const details = picked ? stockDetails(picked,draft) : ''
  return {categories,catalog,details}
}

function weeklyStockMovement(stock:Stock,position=false) {
  const change = stock.previousQuote === undefined ? undefined : (stock.quote-stock.previousQuote)*(position ? stock.shares : 1)
  if (position && change === undefined) return ''
  const amount = change === undefined ? '—' : (change > 0 ? '+' : change < 0 ? '−' : '')+money(Math.abs(change))
  const label = change === undefined ? 'No previous week’s quote' : 'Change since last week '+amount
  const id = position ? '' : ` id="stock-movement-${escape(stock.ticker)}"`
  return `<small${id} role="img" data-stock-movement="${change === undefined ? 'unavailable' : change > 0 ? 'up' : change < 0 ? 'down' : 'flat'}"
    style="display:block;white-space:nowrap" title="${label}" aria-label="${label}">${amount}</small>`
}

function holdingValue(value:number,basis:number) {
  const difference = value-basis
  const direction = difference > 0 ? 'Above' : 'Below'
  return `<strong>${money(value)}${difference === 0 ? '' :
    ` <span role="img" aria-label="${direction} book value">${difference > 0 ? '↑' : '↓'}</span>`}</strong>`
}

function holdings(bank:Bank) {
  const positions = bank.stocks.filter(stock=>stock.shares > 0)
  const totalBook = positions.reduce((total,stock)=>total+stock.basis,0)
  const rows = positions.map(stock=>`<tr data-holding="${escape(stock.ticker)}">
    <th scope="row">${escape(stock.ticker)}
      <small style="display:block;white-space:nowrap">${stock.shares} ${stock.shares === 1 ? 'share' : 'shares'}</small>
      <small style="display:block;white-space:nowrap">${money(stock.quote)}/sh</small>
    </th>
    <td>${money(stock.basis)}</td><td>${holdingValue(stock.value,stock.basis)}${weeklyStockMovement(stock,true)}</td>
  </tr>`).join('')
  return `<section class="bank-service" aria-label="Your holdings"><h3>Your holdings</h3>
    ${bankTab('exchange','Back to stock exchange')}
    ${positions.length ? `<div style="overflow-x:auto" role="region" aria-label="Holdings table" tabindex="0">
    <table aria-label="Your holdings" style="width:100%;text-align:left">
      <thead><tr><th scope="col">Holding</th><th scope="col">Book value</th><th scope="col">Market value</th></tr></thead>
      <tbody>${rows}</tbody>
      <tfoot><tr><th scope="row">Portfolio total</th><td>${money(totalBook)}</td><td>${holdingValue(bank.stockValue,totalBook)}</td></tr></tfoot>
    </table></div>` : '<p>You do not own any shares.</p>'}
  </section>`
}

function stockDetails(stock:Stock,draft:BankDraft) {
  return `<div class="item-details bank-service"><h3>${escape(stock.ticker+' '+stock.name)}</h3>
    <p>Share price ${money(stock.quote)}</p><p>Shares owned ${stock.shares}</p>
    <p>Cost basis ${money(stock.basis)}</p><p>Current value ${money(stock.value)}</p>
    <label>Share quantity <input type="text" inputmode="numeric" maxlength="12" name="bank-shares" autocomplete="off" value="${escape(draft.shares)}"></label>
    <div class="bank-buttons">${bankButton('Buy shares','buyShares')}${bankButton('Sell shares','sellShares',stock.shares ? '' : 'disabled')}</div>
    </div>`
}

function loanView(player:BankPlayer,categories:string,draft:BankDraft):BankSections {
  const {loan,offer} = player.bank
  const catalog = loan ? `<div class="bank-service"><h3>Loan</h3><p>Loan balance ${money(loan.balance)}</p>
      <p>Fixed rate ${loan.rate}% every four weeks</p><p>Amount due ${money(loan.dueAmount)}</p>
      <p>Next loan installment: Week ${loan.nextDueWeek}</p>
      <div class="bank-buttons">
        ${bankButton('Pay installment','payLoan',`data-bank-full="false" ${loan.dueAmount && player.cash ? '' : 'disabled'}`)}
        ${bankButton('Pay off loan','payLoan',`data-bank-full="true" ${player.cash >= loan.balance ? '' : 'disabled'}`)}
      </div></div>`
    : `<div class="bank-service"><h3>Loans</h3><p>Borrow up to ${money(offer.limit)} at ${offer.rate}% every four weeks.</p>
      ${offer.essentialWeeklyCents === undefined ? '' : `<p>Based on recent pay of ${money(offer.weeklyIncomeCents)} per week and a ${money(offer.essentialWeeklyCents)} weekly allowance for rent and food.</p>`}
      <label>Loan amount <select name="bank-loan-size">${loanSizes.map(size =>
        `<option value="${size}"${draft.loanSize === size ? ' selected' : ''}${offer.limit < size ? ' disabled' : ''}>${money(size)}</option>`).join('')}</select></label>
      ${bankButton('Apply for loan','requestLoan','class="primary"')}</div>`
  return {categories,catalog,details:''}
}

function cents(value:string):number|null {
  const trimmed = value.trim()
  if (!/^(?:\d+(?:\.\d{0,2})?|\.\d{1,2})$/.test(trimmed)) return null
  const [whole,fraction = ''] = trimmed.split('.')
  const amount = Number(whole)*100+Number(fraction.padEnd(2,'0'))
  return Number.isSafeInteger(amount) && amount > 0 ? amount : null
}

function savingsReview(player:BankPlayer,type:'depositSavings'|'withdrawSavings',draft:BankDraft):BankReview|string {
  const deposit = type === 'depositSavings'
  const amount = cents(draft.amount)
  if (amount === null) return 'Enter a positive dollar amount such as $25.00.'
  const {savings} = player.bank
  if (deposit && amount > player.cash) return 'You do not have enough cash to deposit that amount.'
  if (!deposit && amount > savings) return 'Your savings balance is too low for that withdrawal.'
  if (deposit && !Number.isSafeInteger(savings+amount)) return 'That deposit is too large.'
  if (!deposit && !Number.isSafeInteger(player.cash+amount)) return 'That withdrawal is too large.'
  return {command:{type,amount,quoteVersion:player.version},title:deposit ? 'Review deposit' : 'Review withdrawal',
    confirm:deposit ? 'Confirm deposit' : 'Confirm withdrawal',
    rows:[amountRow(deposit ? 'Deposit' : 'Withdraw',amount),amountRow('Savings after transaction',savings+(deposit ? amount : -amount))]}
}

function sharesReview(player:BankPlayer,type:'buyShares'|'sellShares',selection:string|null,draft:BankDraft):BankReview|string {
  const stock = player.bank.stocks.find(item => item.ticker === selection)
  if (!stock) return 'Choose a listed company.'
  const quantity = Number(draft.shares)
  if (!/^\d+$/.test(draft.shares.trim()) || !Number.isSafeInteger(quantity) || quantity < 1) return 'Enter a positive whole number of shares.'
  const buy = type === 'buyShares'
  const total = quantity * stock.quote
  if (!Number.isSafeInteger(total)) return 'That trade is too large.'
  if (buy && total > player.cash) return `You need ${money(total)} to buy those shares.`
  if (!buy && quantity > stock.shares) return `You own ${stock.shares} ${stock.ticker} shares.`
  return {command:{type,ticker:stock.ticker,quantity,quoteVersion:player.version},
    title:buy ? 'Review share purchase' : 'Review share sale',confirm:buy ? 'Confirm buy shares' : 'Confirm sell shares',
    rows:[{label:'Company',value:stock.ticker+' '+stock.name},{label:'Shares',value:String(quantity)},
      amountRow('Share price',stock.quote),amountRow(buy ? 'Pay now' : 'Receive now',total)]}
}

function loanReview(player:BankPlayer,type:'requestLoan'|'payLoan',draft:BankDraft,full:boolean):BankReview|string {
  const {loan,offer,week} = player.bank
  if (type === 'requestLoan') {
    if (loan) return 'Pay off your existing loan before taking out another.'
    const amount = draft.loanSize
    if (!loanSizes.some(size => size === amount) || amount > offer.limit) return `Your current loan limit is ${money(offer.limit)}.`
    return {command:{type,amount,quoteVersion:player.version},title:'Review loan',confirm:'Confirm loan',
      rows:[amountRow('Borrow',amount),{label:'Fixed rate',value:offer.rate+'% every four weeks'},
        {label:'First installment due',value:'Week '+(week+4)}]}
  }
  if (!loan) return 'You have no loan to repay.'
  if (full && player.cash < loan.balance) return `You need ${money(loan.balance)} in cash to pay off the loan.`
  const amount = full ? loan.balance : Math.min(player.cash,loan.dueAmount)
  if (!amount) return 'No loan payment is available.'
  return {command:{type,full,quoteVersion:player.version},title:'Review loan payment',confirm:'Confirm loan payment',
    rows:[amountRow('Pay now',amount),amountRow('Loan balance after payment',loan.balance-amount)]}
}

export function bankReview(player:BankPlayer,type:BankAction['type'],selection:string|null,draft:BankDraft,full = false):BankReview|string {
  if (!player.bank.accessible) return 'Go to the bank to use these services.'
  if (type === 'depositSavings' || type === 'withdrawSavings') return savingsReview(player,type,draft)
  if (type === 'buyShares' || type === 'sellShares') return sharesReview(player,type,selection,draft)
  return loanReview(player,type,draft,full)
}

export function bankConfirmation(review:BankReview,cancel:string) {
  return `<section class="overlay confirm private" role="dialog" aria-label="${review.title}">
    ${heading(review.title,cancel,'Close bank review')}
    <div class="review-content">${reviewTable(review.rows)}
      <footer>${action(cancel,'Cancel')}${action('confirm-bank',review.confirm,'class="primary"')}</footer>
    </div>
  </section>`
}

export function bankNotices(bank:Bank) {
  if (!bank.notices.length) return ''
  return weeklyNotice('Bank notices','dismiss-bank-notice','Dismiss bank notice',
    `<div role="status">${bank.notices.map(message => `<p>${escape(message)}</p>`).join('')}</div>`)
}

export function bankRecap(bank:{loanPaid:number;remainingDue:number}|undefined) {
  if (!bank) return ''
  return (bank.loanPaid ? `<dt>Automatic loan payment</dt><dd>${money(bank.loanPaid)}</dd>` : '')
    +(bank.remainingDue ? `<dt>Overdue on loan</dt><dd>${money(bank.remainingDue)}</dd>` : '')
}
