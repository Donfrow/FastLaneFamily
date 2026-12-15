'use strict';

const bankServiceFilters=[
  {id:'Savings',name:'Savings',section:'bank-savings-title'},
  {id:'Loans',name:'Loans',section:'bank-loan-title'},
  {id:'Stock exchange',name:'Stock Exchange',section:'bank-stocks-title'}
];
let bankResultOrigin='';
const bankStockViews=[];
const repositoryBankingServices={
  payments:{title:'Online Payments',path:'payments'},
  brokerage:{title:'Online Brokerage',path:'brokerage'},
  accounts:{title:'Savings, Loans & Stocks',path:'accounts'}
};

function canUseOnlinePayments() {
  return repositoryBankingService('payments')==='payments';
}

function repositoryBankingService(mode=locationPanelMode) {
  if (state.current==='library') return mode==='payments' || mode==='brokerage'?mode:'';
  return (mode==='payments' || mode==='accounts') &&
    typeof canUseHomeComputerBrowser==='function' && canUseHomeComputerBrowser()?mode:'';
}

function resetBanking() {
  bankResultOrigin='';
  $('bank-amount').value='';
  const sharedQuantityField=$('bank-shares');
  if (sharedQuantityField) sharedQuantityField.value='1';
  else for (const {quantityField} of bankStockViews) quantityField.value='1';
  $('bank-loan-amount').value=String(bankingRules.loanSizes[0]);
  $('bank-status').textContent='';
}

function renderBankingLaunchers(id,available) {
  const button=$(id);
  const brokerage=$(`${id}-brokerage`);
  const library=state.current==='library';
  button.hidden=!available;
  button.textContent=library?'Online Payments':state.current==='bank'?'Banking':'Online banking';
  button.setAttribute('aria-controls',library?'repository-banking-page':'bank-dialog');
  if (brokerage) {
    brokerage.hidden=!available || !library;
    brokerage.setAttribute('aria-controls','repository-banking-page');
  }
  if (id==='shop-banking') {
    if (library) button.removeAttribute('aria-haspopup');
    else button.setAttribute('aria-haspopup','dialog');
    brokerage?.removeAttribute('aria-haspopup');
  }
}

function openBanking(service=state.current==='library'?'payments':'bank') {
  const dialog=$('bank-dialog');
  const library=state.current==='library';
  if (dialog.open || !canUseBanking() || (service!=='bank' && !repositoryBankingService(service))) return;
  if (library || service!=='bank') {
    const shop=$('shop-dialog');
    if ((library && state.ledger.finalVenueAction) || !showLocationPanel(service==='bank'?'payments':service)) return;
    if (!shop.open) {
      showVenueDialog(shop);
      renderBanking();
    }
    $('repository-banking-title').focus({preventScroll:true});
    return;
  }
  if (dialog.hasAttribute('data-map-interactive') && state.current==='bank') {
    openShop();
    return;
  }
  closeShop();
  resetBanking();
  showVenueDialog(dialog);
  renderBankBranch();
  renderBanking();
}

function closeBanking() {
  if ($('bank-dialog').open) $('bank-dialog').close();
}

function physicalBankingOpen() {
  return $('shop-dialog').open && $('shop-dialog').dataset.storefront==='bank' &&
    state.current==='bank' && locationPanelMode==='venue';
}

function bankActionResultControl() {
  const control=$(bankResultOrigin) ?? $('bank-stocks').querySelector(`[data-trade="${bankResultOrigin}"]`);
  if (control && !control.disabled && !control.closest('[hidden]')) return control;
  const section=bankServiceFilters.find(filter=>filter.id===shopFilter);
  const input=control?.closest('.shop-item')?.querySelector('input') ??
    (section && $(section.section).parentElement.querySelector('input, select'));
  return input && !input.closest('[hidden]') && !input.disabled?input:$('shop-catalog');
}

function runBankingAction(action,button) {
  const physical=physicalBankingOpen();
  const onlineService=repositoryBankingService();
  const browser=onlineService==='brokerage' || onlineService==='accounts';
  const host=physical || browser?$('shop-dialog'):$('bank-dialog');
  if (!host.open || !host.contains(button) || button.disabled || button.closest('[hidden]') ||
      ((physical || browser) && locationActionBlocked())) return;
  const origin=button.dataset.trade || button.id;
  const message=action();
  render();
  if (physical && physicalBankingOpen()) {
    clearShopInspector();
    renderShop();
    bankResultOrigin=origin;
    $('shop-inspector').dataset.actionResult='banking';
    showShopInspector('Banking',locationResultContent(message,[],[]));
    bankActionResultControl().focus({preventScroll:true});
    return;
  }
  if (!host.open) return;
  renderBanking(message,button.dataset.trade);
}

function bankStockPriceChange(ticker,price) {
  if (state.week===1) return null;
  const previous=stockQuote(ticker,state.week-1);
  return roundCurrency(price-previous);
}

function bankStockChangeText(change) {
  if (change===null) return '—';
  const sign=change>0?'+':change<0?'−':'';
  return sign+money(Math.abs(change));
}

function bankStockMovement(change,label,suffix='') {
  const movement=document.createElement('span');
  movement.textContent=bankStockChangeText(change)+(change===null?'':suffix);
  movement.dataset.movement=change>0?'up':change<0?'down':'flat';
  movement.title=change===null?'No previous week’s quote':label;
  return movement;
}

function fillBankTicker(viewport,quotes) {
  const [original,repeat]=viewport.querySelectorAll('ul');
  original.replaceChildren(...quotes);
  repeat.replaceChildren(...quotes.map(quote=>quote.cloneNode(true)));
}

function renderBankHoldingsTicker(positions) {
  const ticker=$('bank-holdings-ticker');
  const key=JSON.stringify(positions);
  if (ticker.dataset.holdings===key) return;
  ticker.dataset.holdings=key;
  ticker.hidden=!positions.length;
  fillBankTicker($('bank-holdings-quotes'),positions.map(({ticker,shares,value,change,positionChange})=>{
    const entry=document.createElement('li');
    const symbol=document.createElement('strong');
    symbol.textContent=ticker;
    entry.append(symbol,` ×${shares} · ${money(value)} value · `,
      bankStockMovement(positionChange,'Weekly change across your shares',' total'));
    if (change!==null) entry.append(' (',bankStockMovement(change,'Weekly change per share','/share'),')');
    return entry;
  }));
}

function bankStockCard(stock,sharedQuantityField) {
  const compact=$('bank-dialog').hasAttribute('data-map-interactive');
  const {ticker,name}=stock;
  const card=document.createElement('article');
  card.className='shop-item';
  const heading=document.createElement('h3');
  heading.textContent=`${ticker} · ${name}`;
  const quote=document.createElement('p');
  quote.className='bank-stock-quote';
  const actions=document.createElement('div');
  actions.className='bank-controls';
  const quantityField=sharedQuantityField ?? document.createElement('input');
  if (!sharedQuantityField) {
    const quantityControl=document.createElement('div');
    quantityControl.className='bank-stock-quantity';
    const label=document.createElement('label');
    label.className='subtext';
    label.textContent='Shares';
    quantityField.id=`bank-shares-${ticker}`;
    quantityField.type='number';
    quantityField.min='1';
    quantityField.step='1';
    quantityField.inputMode='numeric';
    quantityField.value='1';
    quantityField.autocomplete='off';
    quantityField.setAttribute('aria-label',`Shares of ${ticker}`);
    label.htmlFor=quantityField.id;
    quantityControl.append(label,quantityField);
    actions.append(quantityControl);
    quantityField.addEventListener('input',()=>update(quantityField.disabled));
  }
  const buttons=['Buy','Sell'].map(label=>{
    const button=document.createElement('button');
    button.type='button';
    const selling=label==='Sell';
    button.className=selling?'action cancel':'action';
    button.dataset.trade=`${label}-${ticker}`;
    button.addEventListener('click',()=>runBankingAction(()=>tradeShares(ticker,quantityField.valueAsNumber,selling),button));
    actions.append(button);
    return button;
  });
  card.append(heading,quote,actions);

  function update(locked) {
    quantityField.disabled=locked;
    const owned=state.bank.holdings.get(ticker)??0;
    const price=stockQuote(ticker);
    const change=bankStockPriceChange(ticker,price);
    const quantity=quantityField.valueAsNumber;
    const total=roundCurrency(quantity*price);
    const valid=Number.isSafeInteger(quantity) && quantity>0 && validBankAmount(total);
    const holding=owned?`${owned} owned · ${money(roundCurrency(owned*price))} value`:'0 owned';
    const movement=owned && change!==null?`${bankStockChangeText(roundCurrency(owned*change))} on your shares this week`:'';
    quote.textContent=[`${money(price)} per share`,change!==null?`${bankStockChangeText(change)} per share this week`:'',holding,movement,
      compact && valid?`Trade total ${money(total)}`:''].filter(Boolean).join('\n');
    const [buy,sell]=buttons;
    buy.disabled=locked || !valid || total>state.cash || !Number.isSafeInteger(owned+quantity);
    sell.disabled=locked || !valid || quantity>owned;
    for (const [button,label] of [[buy,'Buy'],[sell,'Sell']]) {
      button.textContent=!compact && valid?`${label} · ${money(total)}`:label;
      button.setAttribute('aria-label',!compact && valid?`${label} ${quantity} ${ticker} for ${money(total)}`:`${label} ${ticker}`);
    }
  }

  return {card,quantityField,update};
}

function renderBankLoan(loan,locked) {
  $('bank-borrow-controls').hidden=Boolean(loan);
  $('bank-payment-controls').hidden=!loan;
  const terms=$('bank-loan-terms');
  if (loan) {
    const due=loan.dueAmount?`${money(loan.dueAmount)} ${loan.billWeek===state.week?'due at End Week, after rent':'overdue'}.`:'';
    terms.textContent=[`${money(loan.balance)} to pay off.`,`Fixed at ${loan.rate}% every four weeks.`,due,
      `Next scheduled bill in Week ${loan.nextDueWeek}.`].filter(Boolean).join('\n');
    const installment=$('bank-pay');
    const payoff=$('bank-payoff');
    installment.disabled=locked || !loan.dueAmount || state.cash<=0;
    payoff.disabled=locked || state.cash<loan.balance;
    if (!$('bank-dialog').hasAttribute('data-map-interactive')) {
      installment.textContent=loan.dueAmount?`Pay installment · ${money(Math.min(state.cash,loan.dueAmount))}`:'Pay installment';
      payoff.textContent=`Pay off loan · ${money(loan.balance)}`;
    }
    return;
  }
  const {limit,rate,jobWage,recentIncome}=loanOffer();
  const amounts=$('bank-loan-amount');
  amounts.disabled=locked;
  $('bank-borrow').disabled=locked;
  for (const option of amounts.options) option.disabled=Number(option.value)>limit;
  if (Number(amounts.value)>limit) amounts.value=String(bankingRules.loanSizes[0]);
  terms.textContent=[`Borrow up to ${money(limit)} at ${rate}% every four weeks, fixed at approval.`,
    `First payment at the end of Week ${state.week+bankingRules.loanWeeks}.`,`Best held wage ${money(jobWage)}/h`,
    `Recent gross ${money(recentIncome)}/week`].join('\n');
}

function renderBanking(message=$('bank-status').textContent,trade='') {
  const {savings,holdings,stockBookValues,loan}=state.bank;
  const physical=$('bank-service')?.parentElement?.id==='shop-catalog';
  const locked=physical && locationActionBlocked();
  const service=physical?'bank':repositoryBankingService() || 'bank';
  const cash=`Cash ${money(state.cash)}`;
  const headerCash=service!=='bank' && $('shop-cash');
  if (headerCash) headerCash.textContent=cash;
  $('bank-status').textContent=message;
  if (service==='payments') {
    $('bank-summary').textContent=headerCash?'':cash;
    renderOnlineRent();
    return;
  }
  const positions=[];
  for (const {ticker} of listedStocks) {
    const shares=holdings.get(ticker)??0;
    if (!shares) continue;
    const price=stockQuote(ticker);
    const change=bankStockPriceChange(ticker,price);
    positions.push({ticker,shares,price,value:roundCurrency(shares*price),bookValue:stockBookValues?.get(ticker),change,
      positionChange:change===null?null:roundCurrency(shares*change)});
  }
  const portfolio=roundCurrency(positions.reduce((total,{value})=>total+value,0));
  const portfolioChange=roundCurrency(positions.reduce((total,{positionChange})=>total+(positionChange??0),0));
  const movement=positions.length && state.week>1?` · ${bankStockChangeText(portfolioChange)} weekly price change`:'';
  const showingHoldings=service==='brokerage' && !$('repository-holdings').hidden;
  $('bank-summary').textContent=[physical || headerCash?'':cash,service==='brokerage'?'':`Savings ${money(savings)}`,
    showingHoldings?'':`Stocks ${money(portfolio)}${movement}`].filter(Boolean).join('\n');
  if (physical && $('bank-holdings-ticker')) renderBankHoldingsTicker(positions);
  if (service==='brokerage') renderRepositoryHoldings(positions,portfolio);
  if (service!=='brokerage') {
    $('bank-yield').textContent=`This week’s savings rate is ${savingsRate()}%. Interest is credited at round start.`;
    const amountField=$('bank-amount');
    amountField.disabled=locked;
    const amount=Number(amountField.value);
    $('bank-deposit').disabled=locked || !validBankAmount(amount) || amount>state.cash;
    $('bank-withdraw').disabled=locked || !validBankAmount(amount) || amount>savings;
    renderBankLoan(loan,locked);
  }
  $('bank-stocks-title').textContent=`Stock Exchange · Week ${state.week}`;
  for (const {update} of bankStockViews) update(locked);
  if (trade) {
    const action=$('bank-stocks').querySelector(`[data-trade="${trade}"]`);
    (action.disabled?action.closest('.shop-item').querySelector('input')??$('bank-shares'):action).focus({preventScroll:true});
  }
}

function renderBankTicker(visible,anchor) {
  const ticker=$('bank-stock-ticker');
  if (!ticker) return;
  if (visible && anchor.nextElementSibling!==ticker) anchor.after(ticker);
  if (visible && (ticker.hidden || ticker.dataset.week!==String(state.week))) {
    const quotes=listedStocks.map(({ticker:symbol})=>{
      const quote=document.createElement('li');
      const code=document.createElement('strong');
      code.textContent=symbol;
      const price=stockQuote(symbol);
      quote.append(code,` ${money(price)} `,bankStockMovement(bankStockPriceChange(symbol,price),'Change since last week'));
      return quote;
    });
    fillBankTicker($('bank-stock-ticker-quotes'),quotes);
    ticker.dataset.week=String(state.week);
    requestAnimationFrame(()=>{
      if (!ticker.hidden) {
        $('bank-stock-ticker-quotes').scrollLeft=0;
        $('bank-holdings-quotes').scrollLeft=0;
      }
    });
  }
  if (!visible && !ticker.hidden) renderBankHoldingsTicker([]);
  ticker.hidden=!visible;
}

function renderBankBranch(filter='',onlineService='') {
  const bank=$('bank-dialog');
  const service=$('bank-service');
  const page=$('repository-banking-page');
  const physical=Boolean(filter);
  const brokerage=onlineService==='brokerage';
  const payments=onlineService==='payments';
  const holdings=brokerage && !$('repository-holdings').hidden;
  const tickerAnchor=physical?$('shop-dialog').querySelector('.location-window-header'):$('repository-banking-heading');
  renderBankTicker(physical || (brokerage && !holdings),tickerAnchor);
  if (brokerage && $('bank-holdings-ticker')) renderBankHoldingsTicker([]);
  page.hidden=!onlineService;
  if (onlineService) {
    $('repository-banking-title').textContent=repositoryBankingServices[onlineService].title;
    $('repository-holdings-link').hidden=!brokerage || holdings;
    $('repository-quotes-link').hidden=!holdings;
  }
  const host=physical?$('shop-catalog'):onlineService?page:bank.querySelector('.location-window-body')??bank;
  if (service.parentElement!==host) host.insertBefore(service,physical?$('shop-items'):null);
  const rent=$('online-rent');
  rent.hidden=!payments;
  $('bank-status').hidden=physical;
  for (const {id,section} of bankServiceFilters) {
    $(section).parentElement.hidden=payments || (brokerage && (id!=='Stock exchange' || holdings)) || (physical && id!==filter);
  }
  if (physical || onlineService) renderBanking();
}

function renderHoldingValues(bookCell,marketCell,bookValue,marketValue) {
  bookCell.textContent=bookValue===undefined?'Unavailable':money(bookValue);
  const amount=document.createElement('strong');
  amount.textContent=money(marketValue);
  const comparison=bookValue===undefined?0:Math.sign(marketValue-bookValue);
  if (comparison) {
    amount.dataset.value=comparison>0?'above':'below';
    const indicator=document.createElement('span');
    indicator.setAttribute('role','img');
    indicator.setAttribute('aria-label',comparison>0?'Above book value':'Below book value');
    indicator.textContent=comparison>0?' ↑':' ↓';
    amount.append(indicator);
  }
  marketCell.replaceChildren(amount);
}

function renderRepositoryHoldings(positions,portfolio) {
  if ($('repository-holdings').hidden) return;
  $('repository-holdings-empty').hidden=Boolean(positions.length);
  const table=$('repository-holdings-table');
  table.hidden=!positions.length;
  const body=table.tBodies[0];
  body.replaceChildren();
  for (const {ticker,shares,price,value,bookValue,positionChange} of positions) {
    const row=body.insertRow();
    const symbol=document.createElement('th');
    symbol.scope='row';
    symbol.textContent=ticker;
    row.append(symbol);
    const quantity=document.createElement('small');
    quantity.textContent=`${shares} ${shares===1?'share':'shares'}`;
    const quote=document.createElement('small');
    quote.textContent=`${money(price)}/sh`;
    symbol.append(quantity,quote);
    const book=row.insertCell();
    const market=row.insertCell();
    renderHoldingValues(book,market,bookValue,value);
    if (positionChange!==null) {
      const movement=bankStockMovement(positionChange,'Weekly change across your shares',' this week');
      movement.classList.add('holding-weekly-change');
      market.append(movement);
    }
  }
  const totalBook=positions.every(({bookValue})=>bookValue!==undefined)
    ?roundCurrency(positions.reduce((total,{bookValue})=>total+bookValue,0)):undefined;
  renderHoldingValues($('repository-holdings-total-book'),$('repository-holdings-total-market'),totalBook,portfolio);
}

function showRepositoryHoldings(show) {
  const holdings=$('repository-holdings');
  if (!$('shop-dialog').open || repositoryBankingService()!=='brokerage' || holdings.hidden===!show) return false;
  holdings.hidden=!show;
  renderBankBranch('', 'brokerage');
  const catalog=$('shop-catalog')??$('shop-dialog');
  catalog.scrollTop=0;
  (show?$('repository-holdings-title'):$('bank-stocks-title')).focus({preventScroll:true});
  return true;
}

function initRepositoryBankingPage() {
  const bank=$('bank-dialog');
  if (!$('bank-service')) {
    const service=document.createElement('div');
    service.id='bank-service';
    service.append(...[...bank.children].slice(1));
    bank.append(service);
  }
  const jobPage=$('repository-job-page');
  const anchor=jobPage??$('shop-context');
  const address=jobPage?.querySelector('.repository-browser-address')??document.createElement('div');
  address.id='repository-browser-address';
  address.className='repository-browser-address';
  if (!jobPage) address.innerHTML='<span class="repository-browser-icon" aria-hidden="true"></span><span class="repository-address-value"></span>';
  address.hidden=true;
  anchor.before(address);
  $('shop-context').insertAdjacentHTML('beforebegin',`
    <div id="repository-banking-page" hidden>
      <header id="repository-banking-heading" class="repository-job-page-heading">
        <h3 id="repository-banking-title" tabindex="-1"></h3>
        <a href="#repository-holdings" id="repository-holdings-link" hidden>Your holdings</a>
        <a href="#bank-stocks-title" id="repository-quotes-link" hidden>Back to stock exchange</a>
      </header>
      <section id="repository-holdings" aria-labelledby="repository-holdings-title" hidden>
        <h4 id="repository-holdings-title" tabindex="-1">Your holdings</h4>
        <p id="repository-holdings-empty" hidden>You do not own any shares.</p>
        <div class="repository-holdings-scroll">
          <table id="repository-holdings-table" aria-labelledby="repository-holdings-title" hidden>
            <thead><tr><th scope="col">Holding</th><th scope="col">Book value</th><th scope="col">Market value</th></tr></thead>
            <tbody></tbody>
            <tfoot><tr><th scope="row">Portfolio total</th><td id="repository-holdings-total-book"></td><td id="repository-holdings-total-market"></td></tr></tfoot>
          </table>
        </div>
      </section>
    </div>`);
  $('bank-stocks-title').tabIndex=-1;
  for (const [id,show] of [['repository-holdings-link',true],['repository-quotes-link',false]]) {
    $(id).addEventListener('click',event=>{
      event.preventDefault();
      showRepositoryHoldings(show);
    });
  }
}

function onlineRentAvailable() {
  return $('shop-dialog').open && repositoryBankingService()==='payments' && canUseBanking() &&
    !matchWinner && !$('match-setup').open && state.startedWeek===state.week;
}

function renderOnlineRent() {
  const offer=advanceRentOffer({online:true});
  const balance=roundHousingMoney(Math.min(state.cash,state.arrears));
  const canPay=onlineRentAvailable();
  const due=$('online-rent-due');
  const nextPayment=$('online-rent-pay');
  const short=offer && state.cash<offer.total;
  due.textContent=offer?`Next rent: Week ${state.rentDueWeek}.${short?' Not enough cash for this payment.':''}`
    :state.arrears?'You have no current lease.':'You have no rent or arrears to pay.';
  nextPayment.hidden=!offer;
  if (offer) {
    nextPayment.textContent=`Pay next rent · ${money(offer.total)}`;
    nextPayment.disabled=!canPay || short;
  }
  $('online-rent-arrears').hidden=!state.arrears;
  const grace=rentGraceStatus();
  const deadline=grace?` Eviction deadline: End of Week ${grace.deadline}.`:'';
  $('online-rent-balance').textContent=`Rent arrears: ${money(state.arrears)}.${deadline}`;
  const amount=$('online-rent-amount');
  amount.max=balance.toFixed(2);
  amount.disabled=$('online-rent-pay-arrears').disabled=!canPay || balance<=0;
}

function initOnlineRent() {
  $('bank-status').insertAdjacentHTML('afterend',`
    <section id="online-rent" aria-labelledby="online-rent-title" hidden>
      <h3 id="online-rent-title">Rent</h3>
      <p class="subtext" id="online-rent-due"></p>
      <button type="button" class="action" id="online-rent-pay">Pay next rent</button>
      <div id="online-rent-arrears" hidden>
        <p class="subtext" id="online-rent-balance"></p>
        <form class="bank-controls" id="online-rent-form">
          <label for="online-rent-amount" class="subtext">Amount</label>
          <input id="online-rent-amount" type="number" min="0.01" step="0.01" inputmode="decimal" required>
          <button type="submit" class="action" id="online-rent-pay-arrears">Pay arrears</button>
        </form>
      </div>
    </section>`);
  $('online-rent-pay').addEventListener('click',event=>{
    if (event.detail>1 || !onlineRentAvailable()) return;
    const message=payRentInAdvance({online:true});
    if (!message) return;
    render();
    renderBanking(message);
  });
  $('online-rent-form').addEventListener('submit',event=>{
    event.preventDefault();
    if (!onlineRentAvailable()) return;
    const amount=$('online-rent-amount');
    const message=payHousingArrears(amount.valueAsNumber);
    if (!message) return;
    amount.value='';
    render();
    renderBanking(message);
  });
}

function initBankingControls() {
  $('bank-dialog').addEventListener('close',event=>{
    if (!event.currentTarget.open && !$('shop-dialog').open) finishVenueWeekOnExit();
  });
  initRepositoryBankingPage();
  initOnlineRent();
  for (const id of ['banking','shop-banking']) {
    $(id).addEventListener('click',()=>openBanking());
    $(`${id}-brokerage`)?.addEventListener('click',()=>openBanking('brokerage'));
  }
  const tickerLists=$('bank-stock-ticker')?.querySelectorAll('.bank-ticker-track > ul:first-child');
  if (tickerLists?.length) {
    const measureTicker=new ResizeObserver(entries=>{
      for (const {target} of entries) {
        const width=target.offsetWidth;
        if (width>0) target.parentElement.style.setProperty('--bank-ticker-pixels',String(width));
      }
    });
    for (const list of tickerLists) measureTicker.observe(list);
  }
  $('bank-ticker-toggle')?.addEventListener('click',event=>{
    const paused=$('bank-stock-ticker').toggleAttribute('data-paused');
    event.currentTarget.textContent=paused?'Resume':'Pause';
    event.currentTarget.setAttribute('aria-label',paused?'Resume stock ticker':'Pause stock ticker');
  });
  const sharedQuantityField=$('bank-shares');
  for (const stock of listedStocks) bankStockViews.push(bankStockCard(stock,sharedQuantityField));
  $('bank-stocks').append(...bankStockViews.map(({card})=>card));
  $('bank-amount').addEventListener('input',()=>renderBanking());
  sharedQuantityField?.addEventListener('input',()=>renderBanking());
  const actions={
    'bank-deposit':()=>depositSavings(Number($('bank-amount').value)),
    'bank-withdraw':()=>withdrawSavings(Number($('bank-amount').value)),
    'bank-borrow':()=>requestBankLoan(Number($('bank-loan-amount').value)),
    'bank-pay':()=>payBankLoan(),
    'bank-payoff':()=>payBankLoan(true)
  };
  for (const [id,action] of Object.entries(actions)) $(id).addEventListener('click',event=>runBankingAction(action,event.currentTarget));
}
