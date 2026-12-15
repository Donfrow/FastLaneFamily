'use strict';

const foodDeliveryRules={ticks:2,surchargePercent:50,guaranteedTip:30};
const foodDeliveryTipSettings={
  Meals:{field:'deliveryTipPercent',label:'Meal tip'},
  Groceries:{field:'bulkDeliveryTipPercent',label:'Grocery tip'},
  'Snacks & drinks':{field:'snackDeliveryTipPercent',label:'Snack & drink tip'}
};
const foodDeliveryMenu=Object.entries(shopCatalog).flatMap(([venue,items])=>items.flatMap(item=>{
  if (item.noDelivery || item.dineInTicks) return [];
  if (item.kind==='meal') return [{venue,item,category:'Meals'}];
  if (item.kind==='cold' || item.kind==='pantry') return [{venue,item,category:'Groceries'}];
  if (item.kind==='treat' && isRestaurantFood(venue,item)) return [{venue,item,category:'Snacks & drinks'}];
  return [];
})).sort((a,b)=>a.item.name.localeCompare(b.item.name));

function foodDeliveryTurnBlock() {
  if (matchWinner || state.trip || state.pendingFare || state.ledger.finalVenueAction ||
      $('handoff').open || $('match-setup').open || state.startedWeek!==state.week) return 'Ordering is unavailable right now.';
  return '';
}

function foodDeliveryBlock() {
  return foodDeliveryTurnBlock() || smartPhoneServiceBlock();
}

function foodDeliveryAppBlock() {
  return foodDeliveryTurnBlock() || (state.recurringFoodDelivery?'':smartPhoneServiceBlock());
}

function mealDeliveryRisk(tipPercent,zeroTipOrders) {
  const {guaranteedTip}=foodDeliveryRules;
  if (tipPercent>=guaranteedTip) return 0;
  const zeroTipCount=zeroTipOrders+Number(tipPercent===0);
  const baseRisk=Math.max(0,Math.min(1,(zeroTipCount-2)*0.5));
  return baseRisk*(guaranteedTip-tipPercent)/guaranteedTip;
}

function groceryPackMinimumTip(weeks) {
  if (weeks>=8) return 40;
  if (weeks>=6) return 25;
  if (weeks>=4) return 15;
  return 0;
}

function recurringFoodDeliveryHomeBlock() {
  if (state.home===housingRules.parkHome) return 'Puber Eats cannot deliver to a home at West End Park.';
  return smartPhoneServiceBlock({allowPark:true});
}

function foodDeliveryQuote(entry,{single=false,recurring=false,fulfilling=false,payment=null}={}) {
  const {venue,item,category}=entry;
  const {ticks,surchargePercent}=foodDeliveryRules;
  const groceries=category==='Groceries';
  const weeks=groceries && !item.bulkPantry && (recurring || single)?1:item.foodWeeks??1;
  const base=catalogPrice(item,1,weeks);
  const subtotal=payment?.subtotal??roundCurrency(roundCurrency(base*(1+surchargePercent/100))+phoneOrderMarkup(base));
  const minimumTip=groceries && !recurring?groceryPackMinimumTip(weeks):0;
  const tipPercent=payment?.tipPercent??state[foodDeliveryTipSettings[category].field]??0;
  const tip=payment?.tip??roundCurrency(subtotal*tipPercent/100);
  const minimumTipAmount=roundCurrency(subtotal*minimumTip/100);
  const risk=item.kind==='meal' && isRestaurantFood(venue,item)?mealDeliveryRisk(tipPercent,state.zeroTipOrders):0;
  const total=payment?.total??roundCurrency(subtotal+tip);
  const tipBlock=tipPercent<minimumTip?'Raise the grocery tip to order this pack.':'';
  const serviceBlock=recurring?recurringFoodDeliveryHomeBlock():foodDeliveryBlock();
  const blocked=workplaceProtestBlock(venue) || serviceBlock || tipBlock ||
    purchaseBlock(item,recurring?0:total,recurring && !fulfilling?0:ticks,weeks);
  return {subtotal,tip,tipPercent,minimumTip,minimumTipAmount,risk,total,weeks,blocked};
}

function payFoodDelivery(total) {
  state.cash=roundCurrency(state.cash-total);
  state.ledger.food=roundCurrency(state.ledger.food+total);
}

function receiveDeliveredMeal({venue,item},quote,source,random) {
  if (isRestaurantFood(venue,item)) {
    if (quote.tipPercent===0) state.zeroTipOrders+=1;
    if (quote.tipPercent>=foodDeliveryRules.guaranteedTip) state.zeroTipOrders=0;
    if (quote.risk>0 && random()<quote.risk) {
      state.ledger.failedMealDeliveries+=1;
      return false;
    }
  }
  eatFood(item,`${item.name} (${source})`);
  return true;
}

function receiveDeliveredSnack(item) {
  consumeItem(item);
}

function foodDeliveryCost(total) {
  return money(total)+actionTimeText(foodDeliveryRules.ticks,' and ');
}

function foodCourierRefusal(quote) {
  return `No courier accepted the order at a ${quote.tipPercent}% tip.`;
}

function queueFoodDeliveryNotice(title,detail,lines,missedItem) {
  if (typeof showPrivateTurnStart==='function') {
    (state.pendingDeliveryNotices??=[]).push({title,detail,lines,missedItem});
  }
}

function queueFoodCourierRefusal(item,quote,retry=false) {
  const lines=[`A ${foodDeliveryRules.guaranteedTip}% meal tip guarantees delivery and clears your no-tip history.`];
  if (retry) lines.push('Weekly orders that missed delivery will retry next week.');
  queueFoodDeliveryNotice(`${item.name} · Puber Eats`,foodCourierRefusal(quote),lines,item);
}

function reportFoodDeliveryFailures() {
  state.turnNotices.push(...(state.pendingFoodDeliveryNotices?.splice(0)??[]));
}

function orderFoodDelivery(entry,{single=false,random=Math.random}={}) {
  if (!foodDeliveryMenu.includes(entry)) return '';
  const {item,category}=entry;
  const quote=foodDeliveryQuote(entry,{single});
  if (quote.blocked) return '';
  payFoodDelivery(quote.total);
  playGameSound('buy');
  spendActionTime(foodDeliveryRules.ticks,'Last week’s Puber Eats order');
  const cost=foodDeliveryCost(quote.total);
  if (item.kind==='meal') {
    if (!receiveDeliveredMeal(entry,quote,'delivered',random)) {
      queueFoodCourierRefusal(item,quote);
      if (typeof showPrivateTurnStart!=='function') {
        (state.pendingFoodDeliveryNotices??=[]).push(
          `Puber Eats didn’t deliver your ${item.name} last week. ${foodCourierRefusal(quote)}`);
      }
      const reminder=state.ticks>0?' Find another meal before ending the week.':'';
      return `Bad tipper. Nobody delivered your ${item.name}. You spent ${cost}.${reminder}`;
    }
    return `Ate ${item.name}. ${mealTypeText(item)}. Delivery cost ${cost}.`;
  }
  if (category==='Groceries') {
    addStock(item,quote.weeks);
    const storage=usesPantry(item)?` ${pantryStorageStatus()}.`:'';
    return [`Stored ${foodWeeksLabel(quote.weeks)} from ${item.name}. Delivery cost ${cost}.${storage}`,usesPantry(item)?'':foodStorageWarning()].filter(Boolean).join(' ');
  }
  receiveDeliveredSnack(item);
  return `Had ${item.name}. Delivery cost ${cost}.`;
}

function recurringFoodDeliveryEntry(schedule=state.recurringFoodDelivery) {
  return schedule && foodDeliveryMenu.find(({venue,item})=>venue===schedule.venue && item.id===schedule.id);
}

function recurringFoodDeliveryCashBlock(quote,available=state.cash) {
  if (available>=quote.total) return '';
  return `The order costs ${money(quote.total)}. You have ${money(available)} available and are ${money(quote.total-available)} short.`;
}

function prepayRecurringFoodDelivery(quote,dueWeek) {
  const {subtotal,tip,tipPercent,total}=quote;
  payFoodDelivery(total);
  return {subtotal,tip,tipPercent,total,dueWeek};
}

function refundRecurringFoodDelivery(payment) {
  if (!payment) return '';
  state.cash=roundCurrency(state.cash+payment.total);
  const ledger=state.ledger;
  ledger.foodDeliveryRefunds=roundCurrency((ledger.foodDeliveryRefunds??0)+payment.total);
  return ` Refunded ${money(payment.total)}.`;
}

function scheduleFoodDelivery(entry) {
  if (!foodDeliveryMenu.includes(entry) || foodDeliveryBlock()) return '';
  const existing=state.recurringFoodDelivery;
  if (entry===recurringFoodDeliveryEntry(existing)) return '';
  const quote=foodDeliveryQuote(entry,{recurring:true});
  const available=roundCurrency(state.cash+(existing?.payment?.total??0));
  const blocked=quote.blocked || recurringFoodDeliveryCashBlock(quote,available);
  if (blocked) return blocked;
  const refund=refundRecurringFoodDelivery(existing?.payment);
  const dueWeek=state.week+1;
  const payment=prepayRecurringFoodDelivery(quote,dueWeek);
  state.recurringFoodDelivery={venue:entry.venue,id:entry.item.id,dueWeek,payment};
  playGameSound('buy');
  return `Scheduled ${entry.item.name} and prepaid ${money(payment.total)} for Week ${dueWeek}.${refund}`;
}

function cancelRecurringFoodDelivery() {
  const schedule=state.recurringFoodDelivery;
  if (!schedule) return '';
  delete state.recurringFoodDelivery;
  return `Weekly order canceled.${refundRecurringFoodDelivery(schedule.payment)}`;
}

function resolveRecurringFoodDelivery(random=Math.random) {
  const schedule=state.recurringFoodDelivery;
  if (!schedule || schedule.dueWeek>state.week || schedule.payment?.dueWeek>state.week || foodDeliveryTurnBlock()) return;
  const entry=recurringFoodDeliveryEntry(schedule);
  if (!entry) {
    delete state.recurringFoodDelivery;
    const refund=refundRecurringFoodDelivery(schedule.payment);
    queueFoodDeliveryNotice('Weekly Puber Eats order','Canceled because the item is no longer available.',[refund.trim() || 'No charge.']);
    if (typeof showPrivateTurnStart!=='function') {
      state.turnNotices.push(`Weekly food order canceled. The item is no longer available.${refund}`);
    }
    return;
  }
  const {payment}=schedule;
  delete schedule.payment;
  schedule.dueWeek=state.week+1;
  const {item,category}=entry;
  const quote=foodDeliveryQuote(entry,{recurring:true,fulfilling:true,payment});
  const blocked=quote.blocked || (!payment && recurringFoodDeliveryCashBlock(quote));
  if (blocked) {
    const reason=`${blocked.replace(/\.$/,'')}.`;
    const refund=refundRecurringFoodDelivery(payment);
    queueFoodDeliveryNotice(`${item.name} · Weekly Puber Eats order`,reason,
      [refund.trim() || 'No charge.', 'The weekly order will retry next week.']);
    if (typeof showPrivateTurnStart!=='function') {
      state.turnNotices.push(`Puber Eats skipped your weekly order for ${item.name}. ${reason}${refund} It will retry next week.`);
    }
    return;
  }
  if (!payment) payFoodDelivery(quote.total);
  spendActionTime(foodDeliveryRules.ticks,'Last week’s scheduled Puber Eats order');
  const paid=`${payment?'Prepaid':'Charged'} ${money(quote.total)}.${actionTimeText(foodDeliveryRules.ticks,' The order took ','.')}`;
  if (category==='Groceries') {
    addStock(item,quote.weeks);
    const storage=usesPantry(item)?` ${pantryStorageStatus()}.`:'';
    state.turnNotices.push(`Weekly order arrived. Stored ${foodWeeksLabel(quote.weeks)} from ${item.name}.${storage} ${paid}`);
    return;
  }
  if (item.kind==='treat') {
    receiveDeliveredSnack(item);
    state.turnNotices.push(`Weekly order arrived. Had ${item.name}. ${paid}`);
    return;
  }
  if (!receiveDeliveredMeal(entry,quote,'weekly delivery',random)) {
    queueFoodCourierRefusal(item,quote,true);
    if (typeof showPrivateTurnStart!=='function') {
      const reminder=state.ticks>0?' Find another meal before ending the week.':'';
      state.turnNotices.push(`Puber Eats didn’t deliver your weekly order for ${item.name}. ${foodCourierRefusal(quote)} ${paid}${reminder} It will retry next week.`);
    }
    return;
  }
  state.turnNotices.push(`Weekly order arrived. Ate ${item.name}. ${paid}`);
}

function foodDeliveryDescription(category) {
  const {ticks,surchargePercent}=foodDeliveryRules;
  const basics={
    Meals:'Meals are eaten when delivered.',
    Groceries:'Delivered groceries go into your food stock. Weekly grocery orders usually add 1 week of food.',
    'Snacks & drinks':'Snacks and drinks are eaten or drunk on arrival and do not count as a meal.',
    All:'Groceries go into your food stock. Meals, snacks and drinks are consumed on arrival.'
  };
  const summary=[basics[category],
    `Orders add a ${phoneOrderMarkupPercent}% phone markup and a ${surchargePercent}% delivery surcharge to the in-store price. Tips apply to that subtotal.`,
    actionTimeText(ticks,'Each order takes ','.')];
  if (category==='Meals' || category==='All') {
    summary.push(`For restaurant meals, a 30% tip guarantees delivery and clears your no-tip history. Failed orders still cost money and time. No-tip orders since your last qualifying tip: ${state.zeroTipOrders}.`);
  }
  if (category==='Groceries' || category==='All') {
    summary.push('One-time full packs require a grocery tip of at least 15% for 4–5 weeks of food, 25% for 6–7, and 40% for 8 or more.');
    summary.push('Grocery deliveries can go over capacity. Excess food spoils at the start of your next turn.');
    summary.push('Bulkco pantry pallets and skids are sold as full packs and fill all four pantry spaces.');
  }
  summary.push('Prepay the first weekly delivery when you schedule it. Later orders charge at the start of your turn using that week’s price and your current tip. If you’re short on cash, the order skips and retries next week.');
  summary.push('Canceling refunds the pending payment. Switching refunds it and prepays the replacement.');
  summary.push(actionTimeWarning(ticks));
  return summary.filter(Boolean).join('\n');
}

function foodDeliveryChoice(price,button) {
  const choice=document.createElement('div');
  choice.className='food-delivery-choice';
  const quote=document.createElement('p');
  quote.className='food-delivery-quote';
  quote.textContent=price;
  choice.append(quote,button);
  return choice;
}

function foodDeliveryMatches({item,venue},terms) {
  const description=`${item.name} ${fullName(venue)}`.toLocaleLowerCase();
  let offset=0;
  for (const term of terms) {
    const index=description.indexOf(term,offset);
    if (index<0) return false;
    offset=index+term.length;
  }
  return true;
}

function foodDeliveryTipCategory(category=$('food-delivery-category').value) {
  return category==='All'?$('food-delivery-tip-category').value:category;
}

function foodDeliveryInfoSetting() {
  return $('show-comprehensive-info')??$('show-stat-info');
}

function renderFoodDelivery(message='',focusEntry=null) {
  const dialog=$('food-delivery-dialog');
  const category=$('food-delivery-category').value;
  const showAll=category==='All';
  const tip=foodDeliveryTipSettings[foodDeliveryTipCategory(category)];
  const searchTerms=$('food-delivery-search').value.trim().toLocaleLowerCase().split('*').filter(Boolean);
  const single=$('delivery-serving').value==='single';
  const showInfo=foodDeliveryInfoSetting()?.checked;
  const orderBlock=foodDeliveryBlock();
  const schedule=state.recurringFoodDelivery;
  const scheduled=recurringFoodDeliveryEntry(schedule);
  const availableToPrepay=roundCurrency(state.cash+(schedule?.payment?.total??0));
  const foodStorage=showAll || category==='Groceries'?foodStorageStatus():'';
  $('food-delivery-cash').textContent=[`Cash ${money(state.cash)}`,foodStorage,pantryStorageStatus()].filter(Boolean).join(' · ');
  const info=$('food-delivery-info');
  info.hidden=!showInfo;
  info.textContent=showInfo?foodDeliveryDescription(category):'';
  $('food-delivery-status').textContent=[message,orderBlock].filter(Boolean).join(' ');
  $('food-delivery-tip-category-control').hidden=!showAll;
  $('delivery-tip-label').textContent=tip.label;
  $('delivery-tip').value=String(state[tip.field]??0);
  $('delivery-tip').disabled=Boolean(orderBlock);
  $('delivery-serving-control').hidden=!showAll && category!=='Groceries';
  $('food-delivery-cancel').hidden=!schedule;
  const planPrice=scheduled?foodDeliveryQuote(scheduled,{recurring:true,payment:schedule.payment}):null;
  const planTerms=planPrice?` · ${schedule.payment?'Prepaid':'Est. turn-start charge'} ${money(planPrice.total)} · ${planPrice.tipPercent}% tip`:'';
  const planFood=scheduled?.category==='Groceries'?` · ${foodWeeksLabel(planPrice.weeks)}`:'';
  $('food-delivery-recurring').textContent=scheduled
    ?`Weekly order: ${scheduled.item.name}${planFood}\nNext attempt Week ${schedule.dueWeek}${planTerms}`
    :'No weekly order';

  const player=state;
  const week=player.week;
  const active=()=>dialog.open && state===player && state.week===week && !foodDeliveryAppBlock();
  let focusOrder;
  const visibleEntries=foodDeliveryMenu.filter(entry=>(showAll || entry.category===category) && foodDeliveryMatches(entry,searchTerms));
  const items=visibleEntries.map(entry=>{
    const {item,venue,category}=entry;
    const quote=foodDeliveryQuote(entry,{single});
    const weekly=foodDeliveryQuote(entry,{recurring:true});
    const scheduledHere=entry===scheduled;
    const paid=scheduledHere?schedule.payment:null;
    const weeklyBlock=weekly.blocked || recurringFoodDeliveryCashBlock(weekly,availableToPrepay);
    const card=document.createElement('article');
    card.className='food-delivery-item';
    card.dataset.category=category;
    card.dataset.venue=venue;
    const headingGroup=document.createElement('div');
    headingGroup.className='food-delivery-item-heading';
    const title=document.createElement('div');
    title.className='food-delivery-item-title';
    const heading=document.createElement('h3');
    heading.textContent=item.name;
    const detail=document.createElement('p');
    detail.className='food-delivery-item-meta';
    const foodWeeks=category==='Groceries'?foodWeeksLabel(quote.weeks):'';
    const mealEffect=category==='Meals' || category==='Groceries'?mealHealthPreview(item):'';
    const storage=usesPantry(item)?pantryStorageStatus(item.bulkPantry?quote.weeks:undefined):'';
    detail.textContent=[fullName(venue),foodWeeks,storage,mealEffect,actionTimeText(foodDeliveryRules.ticks),category==='Groceries' && !usesPantry(item)?foodStorageWarning(quote.weeks):''].filter(Boolean).join(' · ');
    title.append(heading,detail);
    headingGroup.append(phoneDeliveryArtwork(entry),title);
    const terms=document.createElement('p');
    terms.className='food-delivery-terms';
    const tipLabel=foodDeliveryTipSettings[category].label;
    const tipAmounts=quote.tip===weekly.tip?money(quote.tip):`${money(quote.tip)} once, ${money(weekly.tip)} weekly`;
    const minimum=quote.minimumTip?` · Minimum pack tip ${money(quote.minimumTipAmount)} (${quote.minimumTip}%)`:'';
    const lockedTip=paid && (paid.tipPercent!==weekly.tipPercent || paid.tip!==weekly.tip)
      ?` · Prepaid tip ${paid.tipPercent}% (${money(paid.tip)})`:'';
    terms.textContent=`${tipLabel} ${quote.tipPercent}% (${tipAmounts})${minimum}${lockedTip}`;
    card.append(headingGroup,terms);

    if (showInfo || item.caffeine) {
      const explanation=document.createElement('p');
      explanation.className='subtext';
      const risk=category==='Meals' && isRestaurantFood(venue,item)?`${Math.round(quote.risk*1000)/10}% chance of no delivery.`:'';
      const effects=category==='Snacks & drinks'?foodEffects(item):'';
      explanation.textContent=[...(showInfo?[item.description,risk,effects]:[]),
        item.caffeine?coffeeStudyDescription():''].filter(Boolean).join('\n');
      if (explanation.textContent) card.append(explanation);
    }
    if (quote.blocked && quote.blocked!==orderBlock) {
      const warning=document.createElement('p');
      warning.className='food-delivery-warning';
      warning.textContent=quote.blocked;
      card.append(warning);
    }

    const actions=document.createElement('div');
    actions.className='food-delivery-item-actions';
    const order=document.createElement('button');
    order.type='button';
    order.className='action';
    order.textContent='Order Once';
    order.setAttribute('aria-label',`Order ${item.name} once`);
    order.disabled=Boolean(quote.blocked);
    if (entry===focusEntry) focusOrder=order;
    order.addEventListener('click',()=>{
      if (!order.isConnected || !active()) return;
      const result=orderFoodDelivery(entry,{single});
      if (!result) return;
      completeAction(state.ticks===0?result:'');
      if (active()) renderFoodDelivery(result,entry);
    });
    const repeat=document.createElement('button');
    repeat.type='button';
    repeat.className='action cancel';
    repeat.textContent=scheduledHere?'Scheduled':scheduled?'Switch Weekly Order':'Order Weekly';
    repeat.setAttribute('aria-label',`Set weekly order to ${item.name}`);
    repeat.disabled=scheduledHere || Boolean(orderBlock || weeklyBlock);
    repeat.addEventListener('click',()=>{
      if (!repeat.isConnected || !active()) return;
      const result=scheduleFoodDelivery(entry);
      if (result) {
        render();
        renderFoodDelivery(result);
        $('food-delivery-cancel').focus({preventScroll:true});
      }
    });
    const weeklyPrice=paid?`Prepaid ${money(paid.total)}`
      :scheduledHere?`Est. turn-start charge ${money(weekly.total)}`:`Prepay ${money(weekly.total)}`;
    const weeklyChoice=foodDeliveryChoice(weeklyPrice,repeat);
    if (weeklyBlock && !scheduledHere && !orderBlock && weeklyBlock!==quote.blocked) {
      const warning=document.createElement('p');
      warning.className='food-delivery-warning';
      warning.textContent=weeklyBlock;
      weeklyChoice.append(warning);
    }
    actions.append(foodDeliveryChoice(money(quote.total),order),weeklyChoice);
    card.append(actions);
    return card;
  });
  if (!items.length) {
    const empty=document.createElement('p');
    empty.className='subtext';
    empty.textContent='No menu items match your search.';
    items.push(empty);
  }
  $('food-delivery-items').replaceChildren(...items);
  if (focusOrder) (focusOrder.disabled?$('food-delivery-category'):focusOrder).focus({preventScroll:true});
}

function openFoodDelivery() {
  const dialog=$('food-delivery-dialog');
  if (dialog.open || !$('game-phone').open || foodDeliveryAppBlock()) return;
  $('food-delivery-category').value='Meals';
  $('food-delivery-search').value='';
  $('food-delivery-tip-category').value='Meals';
  $('delivery-serving').value='pack';
  renderFoodDelivery();
  dialog.showModal();
}

function initFoodDelivery() {
  const dialog=$('food-delivery-dialog');
  const filters=['food-delivery-category','food-delivery-tip-category','delivery-serving'].map(id=>$(id));
  for (const control of [...filters,foodDeliveryInfoSetting()]) {
    control?.addEventListener('change',()=>{
      if (dialog.open) renderFoodDelivery();
    });
  }
  $('food-delivery-search').addEventListener('input',()=>{
    if (dialog.open) renderFoodDelivery();
  });
  $('delivery-tip').addEventListener('change',event=>{
    if (!dialog.open || foodDeliveryBlock()) return;
    const {field}=foodDeliveryTipSettings[foodDeliveryTipCategory()];
    state[field]=Number(event.target.value);
    renderFoodDelivery();
  });
  $('food-delivery-cancel').addEventListener('click',()=>{
    if (!dialog.open || foodDeliveryAppBlock() || !state.recurringFoodDelivery) return;
    const result=cancelRecurringFoodDelivery();
    render();
    renderFoodDelivery(result);
    $('food-delivery-category').focus({preventScroll:true});
  });
}
