'use strict';

const phoneRules = {planCost:12,planWeeks:4,repairCost:25,batteryCost:20};
const basicPhoneItem={id:'basic-phone',name:'Basic phone',kind:'phone',price:0,offline:true};
const turnEventOdds={laundry:4,quiet:10,crack:3,scam:4,scamLoss:0.4};

function newBasicPhone() {
  return {item:basicPhoneItem,dueWeek:null,active:false,alerts:false,cracked:false,batteryDueWeek:null,batteryDead:false};
}

function phonePurchaseBlock(item) {
  const owned=state.phone?.item;
  const tier=phone=>!phone || phone.offline?0:phone.smart?3:phone.batteryWeeks?1:2;
  if (tier(owned)>=tier(item)) return 'Already own this tier or better';
  return '';
}

function activateNewPhone(item) {
  if (item.pawnPhoneState) {
    const saved=item.pawnPhoneState;
    state.phone={...saved,item,active:saved.active && saved.dueWeek>state.week,
      batteryDead:saved.batteryDead || (saved.batteryDueWeek!==null && saved.batteryDueWeek<=state.week)};
    return;
  }
  const existing=state.phone?.item.offline?null:state.phone;
  state.phone={
    item,dueWeek:existing?.dueWeek??state.week+phoneRules.planWeeks,
    active:existing?.active??true,alerts:existing?.alerts??false,cracked:false,
    batteryDueWeek:item.batteryWeeks?state.week+item.batteryWeeks:null,batteryDead:false
  };
}

function phoneServiceBlock({allowPark=false}={}) {
  const phone=state.phone;
  if (!phone) return 'Buy a cell phone at Wallymart or Best Buyish.';
  if (phone.item.offline) return 'This feature requires a service phone from Wallymart or Best Buyish.';
  if (!allowPark && state.current===housingRules.parkHome) return 'This phone service is unavailable at West End Park.';
  if (phone.batteryDead) return 'Replace your phone battery to use this feature.';
  if (!phone.active && phone.cracked) return 'Renew your phone plan and repair the screen.';
  if (!phone.active) return 'Renew your phone plan to use this feature.';
  if (phone.cracked) return 'Repair your phone screen to use this feature.';
  return '';
}

function smartPhoneServiceBlock(options) {
  if (!state.phone?.item.smart) return 'Requires a Fewster Smart from Best Buyish.';
  return phoneServiceBlock(options);
}

function payPhoneCost(cost) {
  if (state.cash<cost) return false;
  state.cash=roundCurrency(state.cash-cost);
  state.ledger.phoneSpending=roundCurrency(state.ledger.phoneSpending+cost);
  return true;
}

function startPhonePlan(phone) {
  phone.active=true;
  phone.dueWeek=state.week+phoneRules.planWeeks;
}

function canServicePhone() {
  return state.phone && !state.phone.item.offline && state.current!==housingRules.parkHome && !state.trip && !state.pendingFare && !$('handoff').open;
}

function renewPhonePlan() {
  const phone=state.phone;
  const cost=marketPrice(phoneRules.planCost);
  if (!canServicePhone() || phone.active || !payPhoneCost(cost)) return '';
  startPhonePlan(phone);
  return `Phone service renewed for ${money(cost)}. Next bill in Week ${phone.dueWeek}.`;
}

function repairPhoneScreen() {
  const phone=state.phone;
  const cost=marketPrice(phoneRules.repairCost);
  if (!canServicePhone() || !phone.cracked || !payPhoneCost(cost)) return '';
  phone.cracked=false;
  return `Phone screen repaired for ${money(cost)}.`;
}

function replacePhoneBattery() {
  const phone=state.phone;
  const cost=marketPrice(phoneRules.batteryCost);
  if (!canServicePhone() || !phone.item.batteryWeeks || !phone.batteryDead || !payPhoneCost(cost)) return '';
  phone.batteryDead=false;
  phone.batteryDueWeek=state.week+phone.item.batteryWeeks;
  playGameSound('buy');
  return `Replaced the battery for ${money(cost)}. Next replacement due in Week ${phone.batteryDueWeek}.`;
}

function runTurnStartEvents(allowEvent) {
  const notices=state.turnNotices;
  const phone=state.phone;
  if (phone?.active && state.week>=phone.dueWeek) {
    const cost=marketPrice(phoneRules.planCost);
    if (payPhoneCost(cost)) {
      startPhonePlan(phone);
      notices.push(`Phone plan renewed for ${money(cost)}. Next bill in Week ${phone.dueWeek}.`);
    } else {
      phone.active=false;
      notices.push(`Phone service suspended. Renew for ${money(cost)} when you have the cash.`);
    }
  }
  if (phone?.item.batteryWeeks && !phone.batteryDead && state.week>=phone.batteryDueWeek) {
    phone.batteryDead=true;
    notices.push(`Phone battery died. Replace it for ${money(marketPrice(phoneRules.batteryCost))} to use phone features again.`);
  }

  if (!allowEvent) return;
  // Fixed ranges let a phone event pass quietly when its requirements are unmet.
  const roll=Math.random()*100;
  const {laundry,quiet,crack,scam,scamLoss}=turnEventOdds;
  const workingPhone=!phoneServiceBlock();
  if (roll<laundry) {
    state.cash=roundCurrency(state.cash+8);
    state.ledger.eventBonus+=8;
    notices.push('Laundry day. You found cash in an old jacket.');
    return 'Cash Turns Up on Laundry Day';
  } else if (roll<laundry+quiet) {
    return;
  } else if (roll<laundry+quiet+crack) {
    if (!phone || phone.item.offline || phone.cracked) return;
    phone.cracked=true;
    notices.push('Your phone screen cracked. Repair it to use its features again.');
    return 'Phone Screen Cracks';
  } else if (roll<laundry+quiet+crack+scam && workingPhone) {
    const loss=Math.random()<scamLoss?Math.min(state.cash,18):0;
    state.cash=roundCurrency(state.cash-loss);
    state.ledger.scamLoss=roundCurrency(state.ledger.scamLoss+loss);
    notices.push(loss?'A scam caller took some of your cash.':'You hung up on a scam caller.');
    return 'Scam Call Reported';
  }
}
