'use strict';

const apartmentFridge={
  id:'starter-fridge',name:'Basic fridge',kind:'appliance',slot:'fridge',
  capacity:foodRules.fridgeCapacity,description:'Included with the apartment.'
};

function hasHousingPower() {
  return state.home!==housingRules.parkHome;
}

function usableAppliance(slot) {
  if (!hasHousingPower()) return;
  return state.appliances[slot]??(slot==='fridge' && !state.fridgeOutOfService && housingRules[state.home]?.rent?apartmentFridge:undefined);
}

function roundHousingMoney(amount) {
  return Math.round(amount*100)/100;
}

function rentGraceStatus() {
  if (!state.currentRentDebt || state.rentDeadline===null) return null;
  return {deadline:state.rentDeadline,balance:state.currentRentDebt};
}

function rentGraceProgress(grace) {
  return `Clear the full ${money(grace.balance)} overdue on this lease to stay in your apartment.`;
}

function reduceHousingArrears(amount) {
  const paid=roundHousingMoney(Math.min(state.arrears,amount));
  state.arrears=roundHousingMoney(state.arrears-paid);
  state.currentRentDebt=roundHousingMoney(Math.max(0,state.currentRentDebt-paid));
  if (!state.currentRentDebt) state.rentDeadline=null;
  return paid;
}

function removeBrokenAppliance(slot) {
  delete state.appliances[slot];
  if (slot==='fridge') state.fridgeOutOfService=true;
}

function rentIsDue(player=state) {
  return Boolean(housingRules[player.home]?.rent && player.week>=player.rentDueWeek);
}

function canPayRentByPhone() {
  return Boolean(state.phone?.item.smart);
}

function advanceRentOffer({phone=false,online=false}={}) {
  const remote=phone || online;
  const accessible=online
    ? (typeof canUseOnlinePayments==='function'?canUseOnlinePayments():state.current==='library')
    : phone?canPayRentByPhone():state.current===state.home;
  if (!housingRules[state.home]?.rent || !accessible ||
      state.trip || state.pendingFare || $('handoff').open) return null;
  const weeks=housingRules.rentWeeks;
  const rent=roundHousingMoney(state.contractRent);
  const overdue=remote?0:state.currentRentDebt;
  return {weeks,rent,overdue,total:roundHousingMoney(rent+overdue),nextWeek:state.rentDueWeek+weeks};
}

function payRentInAdvance(options) {
  const offer=advanceRentOffer(options);
  if (!offer || state.cash<offer.total) return '';
  state.cash=roundHousingMoney(state.cash-offer.total);
  state.ledger.rentPrepaid=roundHousingMoney((state.ledger.rentPrepaid??0)+offer.rent);
  if (offer.overdue) {
    const paid=reduceHousingArrears(offer.overdue);
    state.ledger.arrearsPayments=roundHousingMoney(state.ledger.arrearsPayments+paid);
  }
  state.rentDueWeek=offer.nextWeek;
  return `Paid ${money(offer.total)}. Next rent: Week ${offer.nextWeek}.`;
}

function settleHousing() {
  const result={rent:0,rentPaid:0,evicted:false};
  const lease=housingRules[state.home];
  if (!lease?.rent) return result;

  state.happiness=Math.min(100,state.happiness+lease.happiness);
  // The old lease remains in effect through the end of the week before the move.
  if (rentIsDue()) {
    result.rent=state.contractRent;
    result.rentPaid=Math.min(state.cash,result.rent);
    state.cash=roundHousingMoney(state.cash-result.rentPaid);
    const shortfall=roundHousingMoney(result.rent-result.rentPaid);
    state.arrears=roundHousingMoney(state.arrears+shortfall);
    state.rentDueWeek+=housingRules.rentWeeks;
    if (shortfall) {
      state.currentRentDebt=roundHousingMoney(state.currentRentDebt+shortfall);
      state.rentDeadline??=state.week+housingRules.graceWeeks;
    }
  }

  const grace=rentGraceStatus();
  const movesNextWeek=state.pendingLease?.moveWeek===state.week+1;
  result.evicted=Boolean(grace && state.week>=grace.deadline && !movesNextWeek);

  if (result.evicted) {
    state.lastCbcHardshipWeek=state.week;
    state.home=housingRules.parkHome;
    state.wasEvicted=true;
    state.contractRent=null;
    state.rentDueWeek=state.rentDeadline=null;
    state.currentRentDebt=0;
    queueHousingNotice('Evicted to West End Park',
      'Your apartment rent remained overdue for six weeks. West End Park is your new home.',
      'west-end-park.png');
  }
  return result;
}

function payHousingArrears(amount=state.cash) {
  if (state.trip || state.pendingFare || $('handoff').open || !state.arrears || !state.cash) return '';
  if (!Number.isFinite(amount) || amount<=0) return '';
  const requested=roundHousingMoney(Math.min(amount,state.cash,state.arrears));
  if (!requested) return '';
  const paid=reduceHousingArrears(requested);
  state.cash=roundHousingMoney(state.cash-paid);
  state.ledger.arrearsPayments=roundHousingMoney(state.ledger.arrearsPayments+paid);
  return `Paid ${money(paid)} toward rent arrears. ${money(state.arrears)} remains.`;
}

function canOfferLease(home) {
  return home!==state.home && Boolean(housingRules[home]?.rent);
}

function leaseOffer(home) {
  const available=canOfferLease(home);
  const rent=available?marketPrice(housingRules[home].rent):0;
  const surcharge=state.wasEvicted?roundHousingMoney(rent*housingRules.rentSurcharge):0;
  const weeks=housingRules.rentWeeks;
  const moveWeek=(Math.floor(state.week/weeks)+1)*weeks;
  const rentDueWeek=moveWeek+weeks;
  const pending=state.pendingLease;
  const price=roundHousingMoney(rent+surcharge);
  const blocked=!available || state.current!==home
    || state.trip || state.pendingFare || $('handoff').open?'No rental available here.'
    :pending?`Move to ${fullName(pending.home)} scheduled for Week ${pending.moveWeek}.`
    :state.cash<price?`Needs ${money(price)} upfront.`:'';
  return {rent,surcharge,price,moveWeek,rentDueWeek,blocked};
}

function rentHome(home) {
  const {rent,price,moveWeek,rentDueWeek,blocked}=leaseOffer(home);
  if (blocked) return '';
  state.cash=roundHousingMoney(state.cash-price);
  state.ledger.leasePayments=roundHousingMoney(state.ledger.leasePayments+price);
  state.pendingLease={home,rent,moveWeek,rentDueWeek};
  return `Paid ${money(price)}. You will move to ${fullName(home)} at the start of Week ${moveWeek}. Next rent is due in Week ${rentDueWeek}.`;
}

function activateScheduledLease() {
  const lease=state.pendingLease;
  if (!lease || state.week<lease.moveWeek) return;
  const {home,rent,rentDueWeek}=lease;
  delete state.pendingLease;
  state.home=home;
  state.contractRent=rent;
  state.rentDueWeek=rentDueWeek;
  state.rentDeadline=null;
  state.currentRentDebt=0;
  queueHousingNotice(`Moved to ${fullName(home)}`,
    `Your belongings moved with you. Next rent is due in Week ${rentDueWeek}.`,
    home==='slum'?'slum-apartments-exterior-vga.png':'gated-community-exterior.png');
}

function queueHousingNotice(title,detail,scene) {
  (state.pendingHousingNotices??=[]).push({title,detail,scene});
}

function rollParkTheft() {
  if (hasHousingPower()) return '';
  const losses=state.ledger.theftLosses;
  const stolen=()=>Math.random()<housingRules.theftChance;

  for (const [slot,item] of Object.entries(state.appliances)) {
    if (!stolen()) continue;
    delete state.appliances[slot];
    state.gear.delete(item.id);
    losses.push(item.name);
  }
  if (state.phone && !state.phone.item.offline && stolen()) {
    losses.push(state.phone.item.name);
    state.phone=newBasicPhone();
  }

  const fleet=state.bikeFleet;
  const gear=[...Object.values(shopCatalog).flat().filter(item=>item.kind==='gear'),...clubCostumes];
  for (const item of gear) {
    if (item.wearWeeks) {
      const copies=workClothesCopies(state,item);
      const survivors=copies.filter(()=>{
        if (!stolen()) return true;
        losses.push(item.name);
        return false;
      });
      if (survivors.length!==copies.length) setWorkClothesCopies(state,item,survivors);
      continue;
    }
    if (item.id===fleet?.item.id || !state.gear.has(item.id)) continue;
    if (item.stackable) {
      const count=gearCopyCount(state,item);
      let remaining=count;
      for (let copy=0;copy<count;copy++) {
        if (!stolen()) continue;
        remaining-=1;
        losses.push(item.name);
      }
      if (remaining!==count) setGearCopyCount(state,item,remaining);
      continue;
    }
    if (!stolen()) continue;
    state.gear.delete(item.id);
    if (state.brokenScooterId===item.id) state.brokenScooterId=null;
    if (state.club.costumeChoice===item.id) state.club.costumeChoice='auto';
    losses.push(item.name);
  }
  state.stock=state.stock.filter(entry=>{
    if (!stolen()) return true;
    losses.push(entry.item.name);
    return false;
  });
  if (state.demoBike && stolen()) {
    state.demoBike=false;
    losses.push('Bike');
  }
  if (state.demoScooter && stolen()) {
    state.demoScooter=false;
    losses.push('E-scooter');
  }
  if (fleet) {
    const before=fleet.remaining;
    for (let bike=0;bike<before;bike++) {
      if (!stolen()) continue;
      fleet.remaining-=1;
      losses.push(fleet.item.name);
    }
    if (!fleet.remaining) {
      state.bikeFleet=null;
      state.gear.delete(fleet.item.id);
    }
  }

  for (const [id,count] of state.packageSpares??[]) {
    const item=spareEquipmentItem(id);
    if (!item) continue;
    let index=0;
    for (let copy=0;copy<count;copy++) {
      if (stolen()) {
        takePackageSpare(id,index);
        losses.push(item.name);
      } else index+=1;
    }
  }

  if (!losses.length) return '';
  state.lastCbcHardshipWeek=state.week;
  return `Missing belongings include ${[...new Set(losses)].join(', ')}.`;
}
