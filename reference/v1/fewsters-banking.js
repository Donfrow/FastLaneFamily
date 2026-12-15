'use strict';

const bankingRules={loanWeeks:4,loanSizes:[100,250,500]};

function newBankAccount() {
  return {savings:0,holdings:new Map(),stockBookValues:new Map(),loan:null,lastPreparedWeek:0};
}

function canUseBanking() {
  if (state.trip || state.pendingFare || $('handoff').open) return false;
  return state.current==='bank' || state.current==='library'
    || (state.current===state.home && Boolean(usableAppliance('computer')));
}

function validBankAmount(amount) {
  return Number.isFinite(amount) && amount>0 && Number.isSafeInteger(Math.round(amount*100))
    && roundCurrency(amount)===amount;
}

function depositSavings(amount) {
  if (!canUseBanking()) return 'Go to the bank or use a working computer.';
  if (!validBankAmount(amount)) return 'Enter a positive dollar amount with up to two decimal places.';
  if (amount>state.cash) return 'You do not have enough cash to deposit that amount.';
  state.cash=roundCurrency(state.cash-amount);
  state.bank.savings=roundCurrency(state.bank.savings+amount);
  return `Deposited ${money(amount)} into savings.`;
}

function withdrawSavings(amount) {
  if (!canUseBanking()) return 'Go to the bank or use a working computer.';
  if (!validBankAmount(amount)) return 'Enter a positive dollar amount with up to two decimal places.';
  if (amount>state.bank.savings) return 'Your savings balance is too low for that withdrawal.';
  state.bank.savings=roundCurrency(state.bank.savings-amount);
  state.cash=roundCurrency(state.cash+amount);
  return `Withdrew ${money(amount)} from savings.`;
}

function removeStockShares(bank,ticker,quantity) {
  const owned=bank.holdings.get(ticker);
  const remaining=owned-quantity;
  if (!remaining) {
    bank.holdings.delete(ticker);
    bank.stockBookValues?.delete(ticker);
    return;
  }
  bank.holdings.set(ticker,remaining);
  const bookValue=bank.stockBookValues?.get(ticker);
  if (bookValue!==undefined) {
    const removedCost=roundCurrency(bookValue*(quantity/owned));
    bank.stockBookValues.set(ticker,roundCurrency(bookValue-removedCost));
  }
}

function tradeShares(ticker,quantity,selling=false) {
  if (!canUseBanking()) return 'Go to the bank or use a working computer.';
  const issuer=listedStocks.find(stock=>stock.ticker===ticker);
  if (!issuer) return 'Choose a listed company.';
  if (!Number.isSafeInteger(quantity) || quantity<1) return 'Enter a positive whole number of shares.';
  const quote=stockQuote(ticker);
  if (!Number.isFinite(quote) || quote<=0) return 'A quote is unavailable for this company.';
  const total=roundCurrency(quote*quantity);
  if (!validBankAmount(total)) return 'That trade is too large.';

  const bank=state.bank;
  const {holdings}=bank;
  const owned=holdings.get(ticker)??0;
  if (selling && quantity>owned) return `You own ${owned} ${ticker} shares.`;
  if (!selling && (total>state.cash || !Number.isSafeInteger(owned+quantity))) {
    return `You need ${money(total)} to buy those shares.`;
  }
  if (selling) removeStockShares(bank,ticker,quantity);
  else {
    holdings.set(ticker,owned+quantity);
    const bookValue=owned?bank.stockBookValues?.get(ticker):0;
    if (bookValue!==undefined) {
      const bookValues=bank.stockBookValues??=new Map();
      bookValues.set(ticker,roundCurrency(bookValue+total));
    }
  }
  state.cash=roundCurrency(state.cash+(selling?total:-total));
  return `${selling?'Sold':'Bought'} ${quantity} ${ticker} ${quantity===1?'share':'shares'} for ${money(total)}.`;
}

function bankingSeverity(market) {
  return {Mild:1,Moderate:2,Severe:3}[market?.severity]??0;
}

function savingsRate(week=state.week) {
  const market=marketForWeek(week);
  const adjustment={inflation:0.05,deflation:-0.04,'market crash':-0.05}[market?.kind]??0;
  return roundCurrency(0.25+adjustment*bankingSeverity(market));
}

function loanOffer() {
  const heldJobs=allJobs.filter(job=>hiringMarket.get(job.id)?.owner===state.seat);
  const jobWage=heldJobs.reduce((best,job)=>Math.max(best,job.hourlyCents),0)/100;
  const wages=state.jobs.history.reduce((total,shift)=>{
    if (shift.week<state.week-3 || shift.week>state.week) return total;
    const hourlyCents=jobById.get(shift.id)?.hourlyCents??0;
    return total+(shift.gross??roundCurrency(hourlyCents*shift.ticks/200));
  },0);
  const recentIncome=roundCurrency(wages/4);
  const upperTier=jobWage>=18 || recentIncome>=350;
  const middleTier=jobWage>=11 || recentIncome>=150;
  const limit=upperTier?500:middleTier?250:100;
  const baseRate=upperTier?3:middleTier?5:8;
  const market=marketForWeek();
  const severity=bankingSeverity(market);
  const adjustment={inflation:severity,deflation:-severity,'market crash':severity+1}[market?.kind]??0;
  return {limit,rate:Math.max(2,baseRate+adjustment),jobWage,recentIncome};
}

function requestBankLoan(amount) {
  if (!canUseBanking()) return 'Go to the bank or use a working computer.';
  if (state.bank.loan) return 'Pay off your existing loan before taking out another.';
  if (!bankingRules.loanSizes.includes(amount)) return 'Choose a $100.00, $250.00, or $500.00 loan.';
  const {limit,rate}=loanOffer();
  if (amount>limit) return `Your current loan limit is ${money(limit)}.`;

  const nextDueWeek=state.week+bankingRules.loanWeeks;
  state.bank.loan={principal:amount,balance:amount,rate,nextDueWeek,dueAmount:0,billWeek:0,lastSettledWeek:0};
  state.cash=roundCurrency(state.cash+amount);
  state.ledger.loanProceeds=roundCurrency(state.ledger.loanProceeds+amount);
  return `Borrowed ${money(amount)} at a fixed ${rate}% every four weeks. First payment is due at the end of Week ${nextDueWeek}.`;
}

function prepareBankAccount(player,week) {
  const bank=player.bank;
  if (bank.lastPreparedWeek>=week) return [];
  bank.lastPreparedWeek=week;

  const notices=[];
  const savingsInterest=roundCurrency(bank.savings*savingsRate(week)/100);
  if (savingsInterest) {
    bank.savings=roundCurrency(bank.savings+savingsInterest);
    player.ledger.savingsInterest=roundCurrency(player.ledger.savingsInterest+savingsInterest);
    notices.push(`Savings earned ${money(savingsInterest)} in interest.`);
  }

  const loan=bank.loan;
  if (!loan) return notices;
  const firstBill=loan.nextDueWeek;
  while (loan.nextDueWeek<=week) {
    const room=roundCurrency(loan.principal*2-loan.balance);
    const interest=Math.min(room,roundCurrency(loan.balance*loan.rate/100));
    loan.balance=roundCurrency(loan.balance+interest);
    loan.dueAmount=Math.min(loan.balance,roundCurrency(loan.dueAmount+loan.principal/4+interest));
    loan.billWeek=loan.nextDueWeek;
    loan.nextDueWeek+=bankingRules.loanWeeks;
    player.ledger.loanInterest=roundCurrency(player.ledger.loanInterest+interest);
  }
  if (firstBill<=week) notices.push(`Loan payment of ${money(loan.dueAmount)} due at the end of Week ${loan.billWeek}.`);
  else if (loan.dueAmount) notices.push(`Loan payment of ${money(loan.dueAmount)} is overdue.`);
  return notices;
}

function recordLoanPayment(amount) {
  const loan=state.bank.loan;
  state.cash=roundCurrency(state.cash-amount);
  state.ledger.loanPayments=roundCurrency(state.ledger.loanPayments+amount);
  loan.balance=roundCurrency(loan.balance-amount);
  loan.dueAmount=roundCurrency(Math.max(0,loan.dueAmount-amount));
  if (!loan.balance) state.bank.loan=null;
}

function payBankLoan(full=false) {
  if (!canUseBanking()) return 'Go to the bank or use a working computer.';
  const loan=state.bank.loan;
  if (!loan) return 'You have no loan to repay.';
  if (full && loan.balance>state.cash) return `You need ${money(loan.balance)} in cash to pay off the loan.`;
  if (!full && !loan.dueAmount) return `Your next payment is due in Week ${loan.nextDueWeek}.`;
  const amount=Math.min(state.cash,full?loan.balance:loan.dueAmount);
  if (!amount) return 'You have no cash available for this payment.';
  recordLoanPayment(amount);
  if (!state.bank.loan) return `Loan paid off with a final payment of ${money(amount)}.`;
  return `Paid ${money(amount)} toward your loan. ${money(loan.dueAmount)} remains due.`;
}

function settleBankLoan() {
  const loan=state.bank.loan;
  if (!loan?.dueAmount || loan.billWeek!==state.week || loan.lastSettledWeek===state.week) return '';
  loan.lastSettledWeek=state.week;
  const amount=Math.min(state.cash,loan.dueAmount);
  if (amount) recordLoanPayment(amount);
  if (!state.bank.loan) return `Loan paid off with an automatic payment of ${money(amount)}.`;
  const payment=amount?`Automatic loan payment of ${money(amount)}.`:'';
  const overdue=loan.dueAmount?`${money(loan.dueAmount)} is overdue on your loan.`:'';
  return [payment,overdue].filter(Boolean).join(' ');
}
