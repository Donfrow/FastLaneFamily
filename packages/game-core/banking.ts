import {money} from './currency.ts'
import type {MarketEpisode} from './events.ts'

export const listedStocks = [
  {ticker:'LEAK', name:'Leaky Valve Chemical', venue:'leaky', basePrice:5500},
  {ticker:'TECH', name:'Tech Bros', venue:'techno', basePrice:9500},
  {ticker:'FUL4', name:'Fulfillment #4', venue:'warehouse', basePrice:4400},
  {ticker:'WAIT', name:'Please Wait General', venue:'hospital', basePrice:6800},
  {ticker:'WALY', name:'Wallymart', venue:'wally', basePrice:3500},
  {ticker:'BUYI', name:'Best Buyish', venue:'best', basePrice:5100},
  {ticker:'BULK', name:'Bulkco', venue:'bulk', basePrice:2700},
] as const
export type Ticker = typeof listedStocks[number]['ticker']
export type ExchangeQuotes = {week:number; prices:Record<Ticker,number>; previousPrices?:Record<Ticker,number>}
export type Holding = {shares:number; basis:number}
export type BankIncident = {week:number; message:string; savingsLost?:number; shareLost?:Ticker}
export type Loan = {
  principal:number
  balance:number
  rate:number
  nextDueWeek:number
  dueAmount:number
  billWeek:number
  lastSettledWeek:number
}
export type BankAccount = {
  savings:number
  holdings:Partial<Record<Ticker,Holding>>
  loan:Loan|null
  lastPreparedWeek:number
  notices:string[]
  pendingIncident?:BankIncident
}
type BankOwner = {cash:number; bank:BankAccount}
type BankMarket = Pick<MarketEpisode,'kind'|'severity'> | null

const loanWeeks = 4
export const loanSizes = [10000,25000,50000] as const
export const weeklySavingsRate = 0.25
const severitySteps = {Mild:1,Moderate:2,Severe:3}
const savingsAdjustmentBasisPoints = {inflation:5,deflation:-4,'market crash':-5}

function savingsBasisPoints(market?:BankMarket) {
  const adjustment = market ? savingsAdjustmentBasisPoints[market.kind]*severitySteps[market.severity] : 0
  return weeklySavingsRate*100+adjustment
}

export function isStockTicker(value:unknown): value is Ticker {
  return listedStocks.some(stock => stock.ticker === value)
}

export function newBankAccount():BankAccount {
  return {savings:0,holdings:{},loan:null,lastPreparedWeek:0,notices:[]}
}

function exchangeRoll(seed:number,week:number,index:number) {
  let value = seed ^ Math.imul(week,0x9e3779b1) ^ Math.imul(index+1,0x85ebca6b)
  value = Math.imul(value ^ (value >>> 16),0x7feb352d)
  value = Math.imul(value ^ (value >>> 15),0x846ca68b)
  return ((value ^ (value >>> 16)) >>> 0) / 4294967296
}

export function prepareQuotes(seed:number,week:number,previous?:ExchangeQuotes,adjust?:(venue:string)=>number):ExchangeQuotes {
  if (previous?.week === week) return previous
  let current = previous && previous.week < week ? previous : {
    week:1,
    prices:Object.fromEntries(listedStocks.map(stock => [stock.ticker,stock.basePrice])) as Record<Ticker,number>,
  }
  for (let next = current.week+1; next <= week; next++) {
    const entries = listedStocks.map((stock,index) => {
      const change = exchangeRoll(seed,next,index)*6-3 + (next === week ? adjust?.(stock.venue) ?? 0 : 0)
      const price = current.prices[stock.ticker]*(1+change/100)
      return [stock.ticker,Math.round(Math.max(100,Math.min(stock.basePrice*4,price)))]
    })
    current = {week:next,prices:Object.fromEntries(entries) as Record<Ticker,number>,previousPrices:current.prices}
  }
  return current
}

export function loanOffer(hourlyCents:number,weeklyIncomeCents:number,market?:BankMarket,essentialWeeklyCents?:number) {
  const available = weeklyIncomeCents - (essentialWeeklyCents ?? 0)
  const upper = essentialWeeklyCents === undefined ? hourlyCents >= 1800 || weeklyIncomeCents >= 35000 : available >= 17500
  const middle = essentialWeeklyCents === undefined ? hourlyCents >= 1100 || weeklyIncomeCents >= 15000 : available >= 5000
  const limit = upper ? 50000 : middle ? 25000 : 10000
  const baseRate = upper ? 3 : middle ? 5 : 8
  const severity = market ? severitySteps[market.severity] : 0
  const adjustment = market ? {inflation:severity,deflation:-severity,'market crash':severity+1}[market.kind] : 0
  const rate = Math.max(2,baseRate+adjustment)
  return {limit,rate,hourlyCents,weeklyIncomeCents,...(essentialWeeklyCents === undefined ? {} : {essentialWeeklyCents})}
}

export type LoanOffer = ReturnType<typeof loanOffer>

function stockValue(account:BankAccount,quotes:ExchangeQuotes):number {
  return listedStocks.reduce((total,{ticker}) => total + (account.holdings[ticker]?.shares ?? 0)*quotes.prices[ticker],0)
}

export function bankValue(account:BankAccount,quotes:ExchangeQuotes):number {
  return account.savings + stockValue(account,quotes) - (account.loan?.balance ?? 0)
}

export function bankProjection(account:BankAccount,quotes:ExchangeQuotes,week:number,offer:LoanOffer,market?:BankMarket) {
  return {
    savings:account.savings, savingsRate:savingsBasisPoints(market)/100, stockValue:stockValue(account,quotes), week,
    stocks:listedStocks.map(({ticker,name,venue}) => {
      const holding = account.holdings[ticker]
      const quote = quotes.prices[ticker]
      const shares = holding?.shares ?? 0
      const previousQuote = quotes.previousPrices?.[ticker]
      return {ticker,name,venue,quote,previousQuote,shares,basis:holding?.basis ?? 0,value:shares*quote}
    }),
    loan:account.loan ? {...account.loan} : null,
    offer, notices:[...account.notices],
  }
}

// Monetary portions round to the nearest cent with ties up, as in V1.
function portion(amount:number,numerator:number,denominator:number):number {
  const product = BigInt(amount)*BigInt(numerator)
  const divisor = BigInt(denominator)
  return Number((product*2n+divisor)/(divisor*2n))
}

export function prepareBankAccount(account:BankAccount,week:number,market?:BankMarket) {
  if (account.lastPreparedWeek >= week) return {savingsInterest:0,loanInterest:0,notices:[],incident:undefined}
  account.lastPreparedWeek = week
  const incident = account.pendingIncident
  const notices = incident?.week === week ? [incident.message] : []
  if (incident && incident.week <= week) delete account.pendingIncident
  const savingsInterest = Math.min(Number.MAX_SAFE_INTEGER-account.savings,
    portion(account.savings,savingsBasisPoints(market),10000))
  account.savings += savingsInterest
  if (savingsInterest) notices.push('Savings earned '+money(savingsInterest)+' in interest.')

  let loanInterest = 0
  const loan = account.loan
  if (loan) {
    const firstBill = loan.nextDueWeek
    while (loan.nextDueWeek <= week) {
      const interest = Math.max(0,Math.min(loan.principal*2-loan.balance,portion(loan.balance,loan.rate,100)))
      loan.balance += interest
      loan.dueAmount = Math.min(loan.balance,loan.dueAmount+portion(loan.principal,1,4)+interest)
      loan.billWeek = loan.nextDueWeek
      loan.nextDueWeek += loanWeeks
      loanInterest += interest
    }
    if (firstBill <= week) {
      notices.push('Loan payment of '+money(loan.dueAmount)+' due at the end of Week '+loan.billWeek+'.')
    } else if (loan.dueAmount) {
      notices.push('Loan payment of '+money(loan.dueAmount)+' is overdue.')
    }
  }
  account.notices = notices
  return {savingsInterest,loanInterest,notices,incident:incident?.week === week ? incident : undefined}
}

function recordLoanPayment(owner:BankOwner,loan:Loan,amount:number) {
  owner.cash -= amount
  loan.balance -= amount
  loan.dueAmount = Math.max(0,loan.dueAmount-amount)
  if (!loan.balance) owner.bank.loan = null
}

export function settleBankLoan(owner:BankOwner,week:number) {
  const loan = owner.bank.loan
  if (!loan?.dueAmount || loan.billWeek !== week || loan.lastSettledWeek === week) {
    return {amount:0,remainingDue:loan?.dueAmount ?? 0,message:''}
  }
  loan.lastSettledWeek = week
  const amount = Math.min(owner.cash,loan.dueAmount)
  if (amount) recordLoanPayment(owner,loan,amount)
  const remainingDue = loan.dueAmount
  const payment = owner.bank.loan === null ? 'Loan paid off with an automatic payment of '
    : amount ? 'Automatic loan payment of ' : ''
  const message = [
    payment ? payment+money(amount)+'.' : '',
    remainingDue ? money(remainingDue)+' is overdue on your loan.' : '',
  ].filter(Boolean).join(' ')
  return {amount,remainingDue,message}
}

export type BankAction =
  | {type:'depositSavings'|'withdrawSavings'|'requestLoan'; amount:number}
  | {type:'buyShares'|'sellShares'; ticker:Ticker; quantity:number}
  | {type:'payLoan'; full:boolean}
export type BankReceipt = {ok:true; message:string; amount:number} | {ok:false; message:string}
const validAmount = (amount:number) => Number.isSafeInteger(amount) && amount > 0

function accepted(message:string,amount:number):BankReceipt {
  return {ok:true,message,amount}
}

function rejected(message:string):BankReceipt {
  return {ok:false,message}
}

function deposit(owner:BankOwner,amount:number):BankReceipt {
  if (amount > owner.cash) return rejected('You do not have enough cash to deposit that amount.')
  if (!Number.isSafeInteger(owner.bank.savings+amount)) return rejected('That deposit is too large.')
  owner.cash -= amount
  owner.bank.savings += amount
  return accepted('Deposited '+money(amount)+' into savings.',amount)
}

function withdraw(owner:BankOwner,amount:number):BankReceipt {
  if (amount > owner.bank.savings) return rejected('Your savings balance is too low for that withdrawal.')
  if (!Number.isSafeInteger(owner.cash+amount)) return rejected('That withdrawal is too large.')
  owner.bank.savings -= amount
  owner.cash += amount
  return accepted('Withdrew '+money(amount)+' from savings.',amount)
}

function removeShares(account:BankAccount,ticker:Ticker,quantity:number) {
  const holding = account.holdings[ticker]!
  const remaining = holding.shares-quantity
  if (!remaining) {
    delete account.holdings[ticker]
    return
  }
  holding.basis -= portion(holding.basis,quantity,holding.shares)
  holding.shares = remaining
}

type Incident =
  | {headline:string; kind:'savings'; rate:number; cap:number}
  | {headline:string; kind:'brokerage'}

const incidents:Incident[] = [
  {headline:'Trusty Dollars Bank Reports a Savings Account Breach',kind:'savings',rate:20,cap:20000},
  {headline:'Trusty Dollars Bank Reports a Branch Robbery',kind:'savings',rate:15,cap:15000},
  {headline:'Trusty Dollars Bank Reports a Brokerage Account Breach',kind:'brokerage'},
]

function ownedTickers(account:BankAccount):Ticker[] {
  return Object.keys(account.holdings).filter(isStockTicker).filter(ticker => (account.holdings[ticker]?.shares ?? 0) > 0)
}

export function prepareBankIncident(players:readonly {id:number; bank:BankAccount}[],seed:number,week:number,random?:()=>number) {
  const notices:Record<number,string> = {}
  if (week <= 1) return {headline:'',notices}
  const ordered = [...players].sort((first,second) => first.id-second.id)
  const eligible = incidents.map(incident => ({
    incident,
    players:ordered.filter(({bank}) => incident.kind === 'brokerage'
      ? ownedTickers(bank).length > 0
      : portion(bank.savings,incident.rate,100) > 0),
  })).filter(entry => entry.players.length > 0)
  let draw = 0
  const roll = random ?? (() => exchangeRoll(seed ^ 0x6a09e667,week,draw++))
  if (!eligible.length || roll() >= 0.04) return {headline:'',notices}

  const selected = eligible[Math.floor(roll()*eligible.length)]
  const {incident} = selected
  for (const {id,bank} of selected.players) {
    if (roll() >= 0.35) continue
    if (incident.kind === 'brokerage') {
      const tickers = ownedTickers(bank)
      const ticker = tickers[Math.floor(roll()*tickers.length)]
      removeShares(bank,ticker,1)
      bank.pendingIncident = {week,message:'The brokerage breach affected your '+ticker+' holdings.',shareLost:ticker}
    } else {
      const savingsLost = Math.min(incident.cap,portion(bank.savings,incident.rate,100))
      bank.savings -= savingsLost
      bank.pendingIncident = {week,message:'The banking incident affected your savings.',savingsLost}
    }
    notices[id] = bank.pendingIncident.message
  }
  return {headline:incident.headline,notices}
}

function trade(owner:BankOwner,ticker:Ticker,quantity:number,selling:boolean,quotes:ExchangeQuotes):BankReceipt {
  if (!isStockTicker(ticker)) return rejected('Choose a listed company.')
  if (!Number.isSafeInteger(quantity) || quantity < 1) return rejected('Enter a positive whole number of shares.')
  const quote = quotes.prices[ticker]
  if (!validAmount(quote)) return rejected('A quote is unavailable for this company.')
  const amount = quote*quantity
  if (!validAmount(amount)) return rejected('That trade is too large.')
  const holding = owner.bank.holdings[ticker]
  const owned = holding?.shares ?? 0
  const shares = quantity === 1 ? 'share' : 'shares'
  if (selling) {
    if (quantity > owned) return rejected('You own '+owned+' '+ticker+' shares.')
    if (!Number.isSafeInteger(owner.cash+amount)) return rejected('That trade is too large.')
    removeShares(owner.bank,ticker,quantity)
    owner.cash += amount
    return accepted('Sold '+quantity+' '+ticker+' '+shares+' for '+money(amount)+'.',amount)
  }
  if (amount > owner.cash) return rejected('You need '+money(amount)+' to buy those shares.')
  const basis = (holding?.basis ?? 0)+amount
  if (!Number.isSafeInteger(owned+quantity) || !Number.isSafeInteger(basis)) return rejected('That trade is too large.')
  owner.bank.holdings[ticker] = {shares:owned+quantity,basis}
  owner.cash -= amount
  return accepted('Bought '+quantity+' '+ticker+' '+shares+' for '+money(amount)+'.',amount)
}

function openLoan(owner:BankOwner,amount:number,week:number,offer:LoanOffer):BankReceipt {
  if (owner.bank.loan) return rejected('Pay off your existing loan before taking out another.')
  if (!loanSizes.some(size => size === amount)) return rejected('Choose a $100.00, $250.00, or $500.00 loan.')
  if (amount > offer.limit) return rejected('Your current loan limit is '+money(offer.limit)+'.')
  if (!Number.isSafeInteger(owner.cash+amount)) return rejected('That loan is too large.')
  const nextDueWeek = week+loanWeeks
  const rate = offer.rate
  owner.bank.loan = {principal:amount,balance:amount,rate,nextDueWeek,dueAmount:0,billWeek:0,lastSettledWeek:0}
  owner.cash += amount
  return accepted('Borrowed '+money(amount)+' at a fixed '+rate+'% every four weeks. First payment is due at the end of Week '+nextDueWeek+'.',amount)
}

function payLoan(owner:BankOwner,full:boolean):BankReceipt {
  const loan = owner.bank.loan
  if (!loan) return rejected('You have no loan to repay.')
  if (full && loan.balance > owner.cash) return rejected('You need '+money(loan.balance)+' in cash to pay off the loan.')
  if (!full && !loan.dueAmount) return rejected('Your next payment is due in Week '+loan.nextDueWeek+'.')
  const amount = Math.min(owner.cash,full ? loan.balance : loan.dueAmount)
  if (!amount) return rejected('You have no cash available for this payment.')
  recordLoanPayment(owner,loan,amount)
  return owner.bank.loan === null
    ? accepted('Loan paid off with a final payment of '+money(amount)+'.',amount)
    : accepted('Paid '+money(amount)+' toward your loan. '+money(loan.dueAmount)+' remains due.',amount)
}

export function runBankAction(owner:BankOwner,action:BankAction,quotes:ExchangeQuotes,week:number,offer:LoanOffer):BankReceipt {
  switch (action.type) {
    case 'depositSavings':
    case 'withdrawSavings':
      if (!validAmount(action.amount)) return rejected('Enter a positive dollar amount with up to two decimal places.')
      return action.type === 'depositSavings' ? deposit(owner,action.amount) : withdraw(owner,action.amount)
    case 'buyShares':
    case 'sellShares':
      return trade(owner,action.ticker,action.quantity,action.type === 'sellShares',quotes)
    case 'requestLoan':
      return openLoan(owner,action.amount,week,offer)
    case 'payLoan':
      return payLoan(owner,action.full)
  }
}

