'use strict';

const pawnShopRules={loanWeeks:4,interest:0.4,randomLimit:6};
const pawnShopTabs=[
  {id:'Buy',name:'Buy'},{id:'Pawn',name:'Pawn'},{id:'Sell',name:'Sell'},{id:'Redeem',name:'Redeem'}
];
const pawnShopListings=new Map();
let pawnShopSequence=0;
let pawnShopWeek=0;

function resetPawnShop() {
  pawnShopListings.clear();
  pawnShopSequence=0;
  pawnShopWeek=0;
}

function isPawnShopEquipment(item) {
  return Boolean(item?.price>0 && (item.kind==='appliance' || (item.kind==='phone' && !item.offline)));
}

function pawnShopMarketPrice(item,week,minimum=0) {
  return Math.max(minimum,roundCurrency(item.price*0.55),roundCurrency(marketPrice(item.price,week)*0.65));
}

function pawnShopOffers(item,week) {
  // Older inventory only carried the catalog price. Use the low end of its retail history.
  const paid=item.paidPrice??roundCurrency(item.price*0.7);
  const marketPercent=marketForWeek(week)?.percent??0;
  const loanRate=0.25+Math.max(-0.05,Math.min(0.05,marketPercent/600));
  const loan=roundCurrency(paid*loanRate);
  return {loan,sale:roundCurrency(paid*(loanRate+0.10)),payoff:roundCurrency(loan*(1+pawnShopRules.interest))};
}

function pawnShopList(item,availableWeek,expiresWeek=null,minimum=0) {
  const model=deliveryItems.get(item.id)?.item??item;
  const listing={id:`pawn-stock-${++pawnShopSequence}`,item:model,availableWeek,expiresWeek,
    price:availableWeek<=pawnShopWeek?pawnShopMarketPrice(model,availableWeek,minimum):null};
  pawnShopListings.set(listing.id,listing);
}

function preparePawnShopWeek(players,week,random=Math.random) {
  if (week<=pawnShopWeek) return;
  pawnShopWeek=week;
  for (const [id,listing] of pawnShopListings) {
    if (listing.expiresWeek!==null && listing.expiresWeek<=week) pawnShopListings.delete(id);
    else if (listing.price===null && listing.availableWeek<=week) listing.price=pawnShopMarketPrice(listing.item,week);
  }
  for (const player of players) {
    for (const [id,ticket] of player.pawnTickets??[]) {
      if (ticket.dueWeek>=week) continue;
      player.pawnTickets.delete(id);
      pawnShopList(ticket.item,week,null,roundCurrency(ticket.payoff+0.01));
      player.turnNotices.push(`Pawn Again put your ${ticket.item.name} up for sale after its pawn ticket expired.`);
    }
  }
  const retained=new Set([...pawnShopListings.values()].filter(listing=>listing.expiresWeek!==null).map(({item})=>item.id));
  const pool=[...deliveryItems.values()].map(({item})=>item).filter(item=>isPawnShopEquipment(item) && !retained.has(item.id));
  const limit=Math.min(4,pawnShopRules.randomLimit-retained.size,pool.length);
  const count=2+Math.floor(random()*(limit-1));
  for (let index=0;index<count;index++) {
    const [item]=pool.splice(Math.floor(random()*pool.length),1);
    pawnShopList(item,week,week+1+Math.floor(random()*2));
  }
}

function pawnShopOwnedGoods() {
  const goods=Object.values(state.appliances).filter(isPawnShopEquipment)
    .map(item=>({id:`pawn-installed-${item.slot}`,item,storage:'Installed'}));
  const phone=state.phone;
  if (isPawnShopEquipment(phone?.item) && !phone.cracked && !phone.batteryDead) {
    goods.push({id:'pawn-active-phone',item:phone.item,phone,storage:'Phone in use'});
  }
  for (const [id,count] of state.packageSpares??[]) {
    const model=spareEquipmentItem(id);
    if (!isPawnShopEquipment(model)) continue;
    for (let index=0;index<count;index++) {
      const item=packageSpareCopy(id,index);
      const batteryDue=item.pawnPhoneState?.batteryDueWeek;
      if (batteryDue!=null && batteryDue<=state.week) continue;
      goods.push({id:`pawn-spare-${id}-${index}`,item,index,storage:'Spare in My Belongings'});
    }
  }
  return goods;
}

function pawnShopStorageImpact(good) {
  const {item,index}=good;
  if (index!==undefined || !item.capacity || usableAppliance(item.slot)!==item) return '';
  const fallback=item.slot==='fridge' && !state.fridgeOutOfService && housingRules[state.home]?.rent
    ? apartmentFridge.capacity : 0;
  const capacity=foodCapacity()-item.capacity+fallback;
  return [`Food Capacity after removal: ${foodStorageUsed()}/${capacity}.`,
    foodStorageUsed()>capacity?'Excess food spoils next turn.':''].filter(Boolean).join(' ');
}

function pawnShopTurnActive(player,week) {
  return state===player && state.week===week && state.startedWeek===week && state.current==='pawn' &&
    locationPanelMode==='venue' && $('shop-dialog').open && !$('handoff').open && !$('match-setup').open &&
    !state.trip && !state.pendingFare && !matchWinner;
}

function pawnShopAdjustCash(amount,account) {
  state.cash=roundCurrency(state.cash+amount);
  state.ledger[account]=roundCurrency((state.ledger[account]??0)+Math.abs(amount));
}

function pawnShopRemoveGood(good) {
  const {item,index,phone}=good;
  if (index!==undefined) return takePackageSpare(item.id,index);
  if (phone) {
    const {dueWeek,active,alerts,cracked,batteryDueWeek,batteryDead}=phone;
    state.phone=newBasicPhone();
    return {...item,pawnPhoneState:{dueWeek,active,alerts,cracked,batteryDueWeek,batteryDead}};
  }
  delete state.appliances[item.slot];
  return item;
}

function pawnShopReceive(item) {
  if (item.kind==='appliance') return receiveAppliance(item);
  if (phonePurchaseBlock(item)) {
    storeEquipmentSpare(item);
    return ' Stored as a spare in My Belongings.';
  }
  if (item.pawnPhoneState) {
    activateNewPhone(item);
    return ' Returned as your current phone.';
  }
  return receiveDurableItem(item);
}

function showPawnShopConfirmation(card,summary,action,commit) {
  if (!$('shop-inspector')) {
    if (window.confirm(summary)) commit();
    return;
  }
  const contents=document.createElement('div');
  const text=document.createElement('p');
  const confirm=document.createElement('button');
  confirm.type='button';
  confirm.className='action';
  confirm.textContent=action;
  confirm.addEventListener('click',()=>{ if (confirm.isConnected) commit(); });
  const cancel=document.createElement('button');
  cancel.type='button';
  cancel.className='action cancel';
  cancel.textContent='Cancel';
  cancel.addEventListener('click',()=>{
    clearShopInspector();
    shopItemDetailsControl(card.id)?.focus({preventScroll:true});
  });
  text.textContent=summary;
  const actions=document.createElement('div');
  actions.className='pawn-confirm-actions';
  actions.append(confirm,cancel);
  contents.append(text,actions);
  delete $('shop-dialog').dataset.purchasedItem;
  clearShopInspector();
  showShopInspector(card.name,contents,card.id);
  shopItemDetailsControl(card.id)?.setAttribute('aria-expanded','true');
  confirm.focus({preventScroll:true});
}

function pawnShopCards(category) {
  const player=state;
  const week=state.week;
  const canTrade=()=>pawnShopTurnActive(player,week) && shopFilter===category;
  if (category==='Buy') {
    return [...pawnShopListings.values()].filter(listing=>listing.availableWeek<=week && listing.price!==null).map(listing=>{
      const {id,item,price,expiresWeek}=listing;
      return {id,productId:item.id,name:item.name,category,description:item.description,
        text:expiresWeek===null?'Pre-owned. Available until sold.':'Pre-owned.',
        action:'Buy',purchasePrice:price,offer:`Buy for ${money(price)}`,blocked:state.cash<price?`Needs ${money(price)}`:'',
        commit:()=>{
          if (!canTrade() || pawnShopListings.get(id)!==listing || state.cash<price) return;
          pawnShopListings.delete(id);
          pawnShopAdjustCash(-price,'shopping');
          const receipt=`Bought ${item.name} for ${money(price)}.${pawnShopReceive({...item,paidPrice:price})}`;
          playGameSound('buy');
          shopPurchaseFeedback(receipt,item);
        }};
    });
  }
  if (category==='Redeem') {
    return [...(state.pawnTickets?.values()??[])].map(ticket=>{
      const {id,item,dueWeek,loan,payoff}=ticket;
      return {id,productId:item.id,name:item.name,category,action:'Redeem',
        rowDetail:`${money(payoff)} · Through Week ${dueWeek}`,
        text:`Loan ${money(loan)} plus ${money(payoff-loan)} interest. Redeem through Week ${dueWeek}.`,
        blocked:state.cash<payoff?`Needs ${money(payoff)}`:'',
        commit:()=>{
          if (!canTrade() || state.pawnTickets?.get(id)!==ticket || dueWeek<week || state.cash<payoff) return;
          state.pawnTickets.delete(id);
          pawnShopAdjustCash(-payoff,'pawnRedemptions');
          const receipt=`Redeemed ${item.name} for ${money(payoff)}.${pawnShopReceive(item)}`;
          playGameSound('buy');
          shopPurchaseFeedback(receipt,item,{clerk:false});
        }};
    });
  }
  if (category!=='Pawn' && category!=='Sell') return [];
  const isLoan=category==='Pawn';
  const dueWeek=week+pawnShopRules.loanWeeks;
  return pawnShopOwnedGoods().map(good=>{
    const {id,item,storage}=good;
    const {loan,sale,payoff}=pawnShopOffers(item,week);
    const value=isLoan?loan:sale;
    const terms=isLoan
      ? `Get ${money(loan)} now. Repay ${money(payoff)} by the end of Week ${dueWeek} (${pawnShopRules.interest*100}% interest). Unpaid items go on sale in Week ${dueWeek+1}.`
      : `Get ${money(sale)} now. This sale is final. Anyone can buy it from Week ${week+1}.`;
    const summary=[terms,pawnShopStorageImpact(good)].filter(Boolean).join(' ');
    const card={id,productId:item.id,name:item.name,category,action:category,rowDetail:`${money(value)} · ${storage}`,text:summary};
    const stillOwned=()=>canTrade() && pawnShopOwnedGoods().some(owned=>owned.id===id && owned.item===item && owned.phone===good.phone);
    card.commit=()=>{
      if (!stillOwned()) return;
      showPawnShopConfirmation(card,summary,isLoan?'Confirm pawn':'Sell permanently',()=>{
        if (!stillOwned()) return;
        const impact=pawnShopStorageImpact(good);
        const transferred=pawnShopRemoveGood(good);
        let receipt;
        if (isLoan) {
          const id=`pawn-ticket-${++pawnShopSequence}`;
          (state.pawnTickets??=new Map()).set(id,{id,item:transferred,loan,payoff,dueWeek});
          pawnShopAdjustCash(loan,'pawnAdvances');
          receipt=`Pawned ${item.name} for ${money(loan)}. Redeem for ${money(payoff)} through Week ${dueWeek}.`;
        } else {
          pawnShopList(transferred,week+1);
          pawnShopAdjustCash(sale,'pawnSales');
          receipt=`Sold ${item.name} for ${money(sale)}. For sale starting Week ${week+1}.`;
        }
        clearShopInspector();
        shopPurchaseFeedback(impact?`${receipt} ${impact}`:receipt,item,{clerk:false});
      });
    };
    return card;
  });
}
