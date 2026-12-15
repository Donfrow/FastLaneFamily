'use strict';

const showStatInfo=()=>$('show-stat-info')?.checked ?? false;

function quickTakeout() {
  return shopCatalog[foodRules.takeoutVenue].find(item=>item.id==='palace-combo');
}

function quickGroceries() {
  return shopCatalog[foodRules.market].find(item=>item.id==='market-staples');
}

function foodWeeksLabel(weeks) {
  return `${weeks} ${weeks===1?'week':'weeks'} of food`;
}

function foodCapacity() {
  if (!hasHousingPower()) return foodRules.fridgeCapacity;
  return (usableAppliance('fridge')?.capacity??0)+(usableAppliance('freezer')?.capacity??0);
}

function usesPantry(item) {
  return item.canned || item.bulkPantry;
}

function pantrySpaceUsed() {
  return state.stock.reduce((total,{item,weeks})=>total+(usesPantry(item)?weeks:0),0);
}

function pantryStorageStatus(used=pantrySpaceUsed()) {
  return `${used}/${foodRules.pantryCapacity} Pantry space`;
}

function pantryStorageBlock(item,weeks=item.foodWeeks??1) {
  if (item.bulkPantry && state.stock.some(entry=>entry.item.bulkPantry)) {
    return 'Finish your current pallet or skid before buying another.';
  }
  if (pantrySpaceUsed()+weeks<=foodRules.pantryCapacity) return '';
  return weeks===1?'Pantry is full. Eat or discard a can to make room.':`This pack needs ${weeks} free pantry spaces.`;
}

function foodStorageUsed() {
  return state.stock.reduce((total,{item,weeks})=>total+(usesPantry(item)?0:weeks),0);
}

function foodStorageStatus() {
  return `Food Capacity: ${foodStorageUsed()}/${foodCapacity()}`;
}

function foodStorageWarning(addedWeeks=0) {
  return foodStorageUsed()+addedWeeks>foodCapacity()?'Food above capacity spoils at the start of your next turn.':'';
}

function addStock(item,weeks) {
  state.stock.push({item,weeks});
}

function removeStock(entry,count) {
  entry.weeks-=count;
  if (!entry.weeks) state.stock.splice(state.stock.indexOf(entry),1);
}

function trimFoodStock({reason='The food exceeded your working storage capacity.'}={}) {
  const spoiled=Math.max(0,foodStorageUsed()-foodCapacity());
  let excess=spoiled;
  const lines=[];
  for (let index=state.stock.length-1;excess>0 && index>=0;index--) {
    const entry=state.stock[index];
    if (usesPantry(entry.item)) continue;
    const lost=Math.min(entry.weeks,excess);
    removeStock(entry,lost);
    lines.push(`${entry.item.name} · ${foodWeeksLabel(lost)} spoiled`);
    excess-=lost;
  }
  state.ledger.spoiled+=spoiled;
  if (spoiled && typeof showPrivateTurnStart==='function') {
    (state.pendingSpoilage??=[]).push({
      title:'Food spoilage',
      detail:`${reason} ${foodWeeksLabel(spoiled)} spoiled. Room for ${foodWeeksLabel(foodCapacity())}.`,
      lines
    });
  }
  return spoiled;
}

function isRestaurantFood(venue,item) {
  return ['tom','poutine','pizza'].includes(venue) && ['meal','treat'].includes(item.kind);
}

function advancedFoodModeEnabled() {
  return Boolean($('advanced-food-mode')?.checked);
}

function isGrocery(item) {
  return item.kind==='cold' || item.kind==='pantry';
}

function foodCoverage(item,weeks=item.foodWeeks??1) {
  if (item.kind==='treat') return 'Does not count as a meal.';
  return `Covers ${weeks} ${weeks===1?'week':'weeks'}`;
}

function checkBikeWear() {
  const fleet=state.bikeFleet;
  const ledger=state.ledger;
  if (!fleet || state.bikeRiddenLastWeek!==fleet.item || Math.random()>=fleet.item.bikeBreakChance) return;
  fleet.remaining-=1;
  if (fleet.remaining) {
    ledger.bikeNote='A bike broke. You switched to a spare.';
    return;
  }
  const paid=Math.min(marketPrice(25),state.cash);
  state.cash=roundCurrency(state.cash-paid);
  ledger.shopping=roundCurrency(ledger.shopping+paid);
  fleet.remaining=fleet.item.bikeUnits;
  ledger.bikeNote='Your bike set broke and needed repairs.';
}

const scooterModels=Object.values(shopCatalog).flat().filter(item=>item.scooterBreakChance);
const demoScooterModel={id:'demo-scooter',name:'E-scooter'};
const scooterRepair={cost:25,ticks:4};

function ownedScooter(player=state) {
  return scooterModels.find(item=>player.gear.has(item.id)) || (player.demoScooter?demoScooterModel:null);
}

function checkScooterWear(random=Math.random) {
  const item=ownedScooter();
  const ridden=state.scooterRiddenLastWeek;
  state.scooterRiddenLastWeek=null;
  if (!item?.scooterBreakChance || ridden!==item.id || state.brokenScooterId===item.id ||
      random()>=item.scooterBreakChance) return;
  state.brokenScooterId=item.id;
  const before=state.health;
  if (item.scooterInjury) {
    state.health=clampHealth(before-item.scooterInjury);
    state.lastCbcHardshipWeek=state.week;
  }
  const impact=healthChange(before,state.health);
  state.turnNotices.push(()=>{
    const injury=item.scooterInjury?(showStatInfo()?` ${impact}.`:' You were injured.') : '';
    return `Your ${item.name} broke after last week’s riding.${injury} Repair it from your home inventory.`;
  });
}

function scooterRepairBlock(item) {
  if (ownedScooter()?.id!==item.id || state.brokenScooterId!==item.id) return 'This e-scooter does not need repair.';
  if (state.current!==state.home) return 'Repair your e-scooter at home.';
  if (state.cash<scooterRepair.cost) return `Needs ${money(scooterRepair.cost)}.`;
  if (actionTimeOverflow(scooterRepair.ticks)) {
    return actionTimeText(scooterRepair.ticks,'Needs ',' left this week.') || 'Not enough time left this week.';
  }
  return '';
}

function repairScooter(item) {
  if (locationActionBlocked() || !$('shop-dialog').open ||
      !['venue','belongings'].includes(locationPanelMode) || scooterRepairBlock(item)) return;
  spendActionTime(scooterRepair.ticks);
  state.cash=roundCurrency(state.cash-scooterRepair.cost);
  state.ledger.shopping=roundCurrency(state.ledger.shopping+scooterRepair.cost);
  state.brokenScooterId=null;
  shopFeedback(()=>`Repaired ${item.name} for ${money(scooterRepair.cost)}${actionTimeText(scooterRepair.ticks,' in ')}.`,item.id,'detailsItem');
}

function ownedScooterCard(item,category) {
  const broken=state.brokenScooterId===item.id;
  const card={id:item.id,name:item.name,category,text:broken?'Broken. Repair it to ride again.':'Ready to ride.'};
  if (!broken) return card;
  const player=state;
  const week=state.week;
  return {...card,offer:money(scooterRepair.cost)+actionTimeText(scooterRepair.ticks,' · '),action:'Repair',
    blocked:scooterRepairBlock(item),commit:()=>{
      if (state===player && state.week===week) repairScooter(item);
    }};
}

function quoteApplianceRepair(item) {
  const dave=shopCatalog.dave.some(model=>model.kind==='appliance' && model.id===item.id);
  const rate=dave?25:15;
  const price=catalogPrice(item);
  const cents=Math.round(price*100);
  return {appliancePrice:price,repairCost:Math.round(cents*rate/100)/100,rate};
}

function selectApplianceBreakdown(random=Math.random) {
  if (!hasHousingPower()) return false;
  for (const [slot,item] of Object.entries(state.appliances)) {
    if (!item.breakChance || random()>=item.breakChance) continue;
    state.applianceBreakdown={slot,item,week:state.week,...quoteApplianceRepair(item)};
    return true;
  }
  return false;
}

function payApplianceRepair(amount) {
  state.cash=roundCurrency(state.cash-amount);
  state.ledger.shopping=roundCurrency(state.ledger.shopping+amount);
}

function applianceRepairQuoteLine({appliancePrice,repairCost,rate}) {
  return `Repair quote ${money(repairCost)} · ${rate}% of ${money(appliancePrice)}`;
}

function settleTurnApplianceRepair(remainingBudget) {
  const incident=state.applianceBreakdown;
  delete state.applianceBreakdown;
  if (!incident || incident.week!==state.week || !hasHousingPower() ||
      state.appliances[incident.slot]!==incident.item) return null;
  const {slot,item,repairCost}=incident;
  const lines=[applianceRepairQuoteLine(incident)];
  state.ledger.breakdowns.push(item.name);
  if (Math.round(repairCost*100)<=Math.round(Math.min(state.cash,remainingBudget)*100)) {
    payApplianceRepair(repairCost);
    lines.push(`Paid ${money(repairCost)} automatically`);
    return {title:item.name,detail:'It broke down. It has been repaired and is ready to use.',lines};
  }
  state.applianceRepairSequence=(state.applianceRepairSequence??0)+1;
  (state.installedApplianceRepairs??={})[`repair-${state.applianceRepairSequence}`]=incident;
  removeBrokenAppliance(slot);
  const reason=state.cash<repairCost?'Cash was short.':'The automatic spending limit was reached.';
  lines.push(`Paid ${money(0)} · ${reason}`, 'Repair it in My Belongings → Appliances.');
  return {title:item.name,detail:'It broke down. It is out of service until repaired.',lines};
}

function weeklyMealsRequired(ledger) {
  return ledger.extraMealRequired?2:1;
}

function weeklyMealsRemaining(ledger) {
  return Math.max(0,weeklyMealsRequired(ledger)-ledger.meals.length);
}

function hasEaten(ledger) {
  return weeklyMealsRemaining(ledger)===0;
}

function weeklyMealStatus(ledger) {
  if (!ledger.extraMealRequired) return hasEaten(ledger)?'This week covered':'Needs food this week';
  const required=weeklyMealsRequired(ledger);
  return `Meals this week: ${Math.min(ledger.meals.length,required)}/${required}`;
}

function weeklyMealRecap(ledger,penalty) {
  const counts=new Map();
  for (const {name} of ledger.meals) counts.set(name,(counts.get(name)??0)+1);
  const meals=[...counts].map(([name,count])=>count>1?`${count} × ${name}`:name).join(' + ');
  const missing=weeklyMealsRemaining(ledger);
  if (!missing) return meals;
  const missed=ledger.extraMealRequired?`${missing} ${missing===1?'meal':'meals'} missed`:'Missed';
  return [meals,`${missed} · next week −${format(penalty)}`].filter(Boolean).join(' · ');
}

function healthRecoveryCap(player=state) {
  return 100-(player.lastingDamage??0);
}

function healthRecoveryLimitText() {
  const cap=healthRecoveryCap();
  if (cap===100) return '';
  return showStatInfo()?`Recovery limited to ${formatHealth(cap)} until a doctor visit`
    :'See a doctor to recover fully';
}

function clampHealth(health) {
  return Math.max(0,Math.min(healthRecoveryCap(),health));
}

function applyLastingHealthDamage(damage,lasting) {
  const before=state.health;
  state.lastingDamage=Math.min(100,(state.lastingDamage??0)+lasting);
  state.health=clampHealth(before-damage);
  return before-state.health;
}

function formatHealth(health) {
  if (health>0 && health<0.05) return '<0.1%';
  if (health<100 && health>99.95) return '>99.9%';
  return `${Number(health.toFixed(1))}%`;
}

function healthDelta(before,after) {
  const change=Number((after-before).toFixed(1));
  return `${change<0?'−':change>0?'+':''}${Math.abs(change)} pts`;
}

function healthChange(before,after) {
  return `Health ${formatHealth(before)} → ${formatHealth(after)}`;
}

function applyItemStats(item) {
  state.health=clampHealth(state.health+(item.health??0));
  state.happiness=Math.min(100,Math.max(0,state.happiness+(item.happiness??0)));
}

function nextHealthExposure(item) {
  if (item.alcohol) {
    const dose=(state.ledger.alcoholDoses??0)+1;
    return dose<=2?0:Math.min(9,dose-1);
  }
  const dose=(state.ledger.doses?.get(item.id)??0)+1;
  const overload=Math.min(6,Math.max(0,dose-2));
  return Math.round((item.healthExposure??0)*100)+overload;
}

function itemHealthAfterUse(item) {
  const exposure=nextHealthExposure(item);
  const damage=item.alcohol?exposure:state.health*Math.min(100,exposure)/100;
  return clampHealth(state.health-damage+(item.health??0));
}

function consumeItem(item) {
  state.health=itemHealthAfterUse(item);
  const ledger=state.ledger;
  if (item.alcohol) ledger.alcoholDoses=(ledger.alcoholDoses??0)+1;
  else {
    const doses=ledger.doses??=new Map();
    doses.set(item.id,(doses.get(item.id)??0)+1);
  }
  if (item.extraMeal) ledger.extraMealRequired=true;
  if (item.nextWeekTicks) recordItemTimePenalty(item);
  state.happiness=Math.min(100,Math.max(0,state.happiness+(item.happiness??0)));
  if (item.caffeine) activateCoffeeBoost();
}

const mealHealthPoints={Balanced:4,Standard:0,Indulgent:-4,Risky:-12};
const mealHealthDivisors=[1,2,4];

function mealQuality(item) {
  return item.mealQuality??'Standard';
}

function mealHealthEffect(item,index,automatic=false) {
  const divisor=mealHealthDivisors[index];
  if (!divisor) return 0;
  const bonus=automatic && (usableAppliance('microwave') || usableAppliance('stove'))?1:0;
  return mealHealthPoints[mealQuality(item)]/divisor+bonus;
}

function mealTypeText(item) {
  return `Meal Type: ${mealQuality(item)}`;
}

function mealHealthPreview(item,index=state.ledger.meals.length,automatic=false) {
  const type=mealTypeText(item);
  return showStatInfo()?`${type} · ${signed(mealHealthEffect(item,index,automatic))} Health at End Week`:type;
}

function weeklyDietPoints(ledger=state.ledger) {
  return ledger.meals.reduce((total,meal)=>total+(meal.healthEffect??0),0);
}

function weeklyDietPreview() {
  return showStatInfo()?`Meal Health pending: ${signed(weeklyDietPoints())}`:'';
}

function settleHealth(healthBefore=state.health) {
  const {ledger}=state;
  const missed=!hasEaten(ledger);
  const mealPoints=weeklyDietPoints(ledger);
  const points=missed?Math.min(mealPoints,-foodRules.missedMealHealthLoss):mealPoints;
  const beforeDiet=state.health;
  state.health=clampHealth(beforeDiet+points);
  const dietHealthChange=state.health-beforeDiet;
  const hungerHealthLoss=missed?Math.max(0,-dietHealthChange):0;
  const penalty=missed?foodRules.missedMealTicks:0;
  if (typeof applyTravelHealth==='function') applyTravelHealth(ledger);
  return {penalty,healthBefore,healthAfter:state.health,hungerHealthLoss,dietHealthChange};
}

function eatFood(item,name,automatic=false) {
  const {ledger}=state;
  const healthEffect=mealHealthEffect(item,ledger.meals.length,automatic);
  if (!ledger.meals.length) {
    state.happiness=Math.min(100,Math.max(0,state.happiness+(item.happiness??0)));
  }
  ledger.meals.push({name,healthEffect});
  if (item.caffeine) activateCoffeeBoost();
}

const garbageFoodTicks=1;
const persistentGarbageExposure={chance:0.05,points:25};
const garbageScavenge='You scavenge through the garbage';
const emptyGarbageResults=[
  'but find nothing to eat.',
  'but find only empty wrappers.',
  'but a seagull got there first.',
  'but find nothing edible. You smell worse than when you started.'
];
const garbageFoodReactions={
  mild:['It has seen better days.','It tastes mostly like the wrapper.','Your stomach complains.'],
  sick:['You feel queasy.','You regret it immediately.','Your stomach turns.']
};
const defaultGarbageFoodProfile={chance:0.20,healthExposure:0.25};
const parkGarbageFood={chance:0.65,foods:[{name:'a picnic sandwich',health:1},{name:'a bruised apple',health:2}]};
const homeGarbageFood={chance:0.55,foods:[{name:'a leftover sandwich',health:1},{name:'cold pizza',health:-1}]};
const garbageFoodProfiles={
  poutine:{chance:1},
  pizza:{chance:1},
  tom:{chance:1},
  tavern:{chance:1,foods:[{name:'a tavern burger',health:-1},{name:'bar fries',health:-2}]},
  corner:{chance:1},
  dollar:{chance:1},
  bulk:{chance:1,foodIds:['bulk-fruit']},
  casino:{chance:1,foods:[{name:'a buffet slider',health:-1},{name:'a buffet fruit cup',health:2}]},
  bare:{chance:1,foods:[{name:'bar pretzels',health:-1},{name:'a tray of nachos',health:-2}]},
  hospital:{chance:1,healthExposure:0.45,healthyChance:0.80,foods:[
    {name:'a fruit and yogurt cup',health:2},{name:'a sealed pack of crackers',health:0}
  ]},
  bud:{chance:1,foodIds:['kush-gummies','bud-brownie','brent-magic-cookie']},
  wally:{chance:0.50,healthExposure:0.30,foodIds:['wally-box-dinner','wally-salad']},
  'south-market':{chance:0.55,healthExposure:0.30,foodIds:['market-staples','market-greens','market-trout','market-fruit']},
  'west-park':parkGarbageFood,
  'river-park':parkGarbageFood,
  cinema:{chance:0.65,foods:[{name:'a tub of popcorn',health:-1},{name:'a pack of movie candy',health:-2}]},
  uni:{chance:0.70,foods:[{name:'a cafeteria wrap',health:2},{name:'a slice of cafeteria pizza',health:-1}]},
  slum:homeGarbageFood,
  gated:homeGarbageFood,
  leaky:{chance:0.25,healthExposure:0.60,foods:[{name:'a break-room sandwich',health:0},{name:'a vending-machine snack',health:-1}]}
};

function garbageFoodProfile(venue) {
  return {...defaultGarbageFoodProfile,...garbageFoodProfiles[venue]};
}

function garbageFoodOptions(venue,profile) {
  if (profile.foods) return profile.foods;
  const options=(shopCatalog[venue]??[]).filter(item=>profile.foodIds
    ? profile.foodIds.includes(item.id)
    : (item.kind==='meal' || item.kind==='pantry') && item.category!=='Pet food');
  return options.length ? options : [{name:'a packet of crackers',health:0}];
}

function garbageFoodResult(food,healthLoss) {
  const message=`${garbageScavenge} and eat ${food}`;
  if (healthLoss<=0) return Math.random()<0.5?`${message} someone left behind.`
    :`${garbageScavenge} and find ${food}. You eat it on the spot.`;
  const reactions=healthLoss<=10?garbageFoodReactions.mild:garbageFoodReactions.sick;
  return `${message}. ${reactions[Math.floor(Math.random()*reactions.length)]}`;
}

function locationActionBlocked() {
  return Boolean(matchWinner || state.trip || state.pendingFare || $('handoff').open);
}

function describeWorkButton(button,job,showRate=false,forWeek=false) {
  const ticks=forWeek?state.ticks:locationActionDuration();
  const duration=actionTimeText(ticks,' · ');
  const label=(forWeek?'Work For Week':'Work')+duration;
  const pay=`${money(baseWorkPay(job,ticks))}${job.role?' base':''}`;
  const terms=showRate?`${pay} (${hourlyWage(job)})${jobTierLabel(job)}`:pay;
  if (!forWeek) {
    button.textContent='Work';
    if (duration) {
      const time=document.createElement('span');
      time.className='location-work-duration';
      time.textContent=duration;
      button.append(time);
    }
  }
  button.setAttribute('aria-label',`${label} · ${job.title} · ${terms}`);
  button.title=workplaceProtestBlock(job.venue) || (ticks?`${label} · ${job.title} · ${terms}`:'No time left this week.');
}

function renderWeekWorkButton(workButton,job,runWeek) {
  const button=$('shop-work-week');
  if (!button) return;
  button.hidden=workButton.hidden;
  button.disabled=workButton.disabled || !runWeek;
  button.setAttribute('aria-label','Work For Week');
  button.title='Work For Week';
  if (job) describeWorkButton(button,job,false,true);
  if (button.disabled && !button.hidden) button.title=`Work For Week · ${workButton.title}`;
  button.onclick=runWeek?()=>{
    if (!button.hidden && !button.disabled && $('shop-dialog').open && !locationActionBlocked()) runWeek();
  }:null;
}

function renderWorkButton(button,show=true) {
  const job=jobById.get(primaryJobs[state.current]);
  button.hidden=!show || !job || !ownsJob(job.id) || locationActionBlocked();
  if (button.hidden) return;
  button.disabled=!canWork(job);
  describeWorkButton(button,job,true);
}

function renderParkButton(button,available=true,{apartment=false}={}) {
  const atApartment=apartment && state.current===state.home && hasHousingPower();
  button.hidden=!available || !(parkRelaxation.parks[state.current] || atApartment) || locationActionBlocked();
  if (button.hidden) return;
  button.disabled=!locationActionDuration();
  button.textContent='Relax';
  button.title=button.disabled?'No time left this week.':'';
}

function relaxAtLocation(full=false) {
  const park=parkRelaxation.parks[state.current];
  const atApartment=state.current===state.home && hasHousingPower();
  const ticks=full?state.ticks:locationActionDuration();
  if ((!park && !atApartment) || ticks<=actionTimeEpsilon || locationActionBlocked()) return;
  playGameSound('relax');
  spendActionTime(ticks);
  const gain=parkRelaxation.happiness*ticks/locationActionTicks;
  state.happiness=Number(Math.min(100,state.happiness+gain).toFixed(4));
  let message=`Relaxed at ${fullName(state.current)}.`;
  let muggings=0;
  for (let left=ticks; park?.muggingChance && left>actionTimeEpsilon; left-=locationActionTicks) {
    if (Math.random()<park.muggingChance) muggings+=1;
  }
  if (muggings) {
    const lost=Math.min(park.cashLoss*muggings,state.cash);
    state.cash=roundCurrency(state.cash-lost);
    state.ledger.mugging=roundCurrency(state.ledger.mugging+lost);
    state.lastCbcHardshipWeek=state.week;
    const incident=muggings===1?'You were mugged':`You were mugged ${muggings} times`;
    message+=lost?` ${incident} and lost ${money(lost)}.`:` ${incident}. You had no cash to lose.`;
  }
  if (state.ticks===0) state.ledger.relaxationClosedWeek=true;
  locationActionFeedback(message,full?'full-relax':'relax',full?'Full Relax':'Relax',{timeSpent:ticks});
}

function relaxAtPark() {
  relaxAtLocation();
}

function renderFullRelaxButton(available) {
  const button=$('shop-full-relax');
  if (!button) return;
  const atHome=state.current===state.home && hasHousingPower();
  button.hidden=!available || !(atHome || parkRelaxation.parks[state.current]) || locationActionBlocked();
  button.disabled=state.ticks<=actionTimeEpsilon;
  button.title=button.disabled?'No time left this week.':'Relax for the rest of the week.';
  button.dataset.relaxVenue=button.hidden?'':state.current;
}

function fullRelaxAtShop(event) {
  const button=event.currentTarget;
  if (!$('shop-dialog').open || locationPanelMode!=='venue' ||
      button.hidden || button.disabled || button.dataset.relaxVenue!==state.current) return;
  relaxAtLocation(true);
}

function clubCoverPaid() {
  return state.clubCoverWeek===state.week;
}

function clubCoverBlock(ticks) {
  if (clubCoverPaid()) return 'Cover is paid for this visit.';
  if (!ticks) return 'No time left to use the cover this week.';
  return state.cash<clubRelaxation.cover?`You need ${money(clubRelaxation.cover)} in cash for cover.`:'';
}

function clubRelaxationBlock(ticks) {
  if (!ticks) return 'No time left to relax this week.';
  if (!clubCoverPaid()) return `Pay the ${money(clubRelaxation.cover)} cover before relaxing.`;
  return state.cash<clubRelaxation.price?`You need ${money(clubRelaxation.price)} in cash to relax.`:'';
}

function renderClubCoverButton(available) {
  const button=$('shop-pay-club-cover');
  button.hidden=!available || state.current!=='bare' || locationActionBlocked();
  if (button.hidden) return;
  const ticks=locationActionDuration();
  const blocked=clubCoverBlock(ticks);
  const {cover,price}=clubRelaxation;
  const label=`Pay cover\n${money(cover)}`;
  button.disabled=Boolean(blocked);
  button.textContent=clubCoverPaid()?'Cover paid':blocked?`${label}\n${ticks?'Need cash':'No time'}`:label;
  button.title=blocked || `The first Relax costs ${money(cover+price)} including cover.`;
}

function payClubCover(event) {
  const button=event.currentTarget;
  if (!$('shop-dialog').open || locationPanelMode!=='venue' || state.current!=='bare' ||
      button.hidden || button.disabled || locationActionBlocked() || clubCoverBlock(locationActionDuration())) return;
  const {cover,price}=clubRelaxation;
  state.cash=roundCurrency(state.cash-cover);
  state.ledger.shopping=roundCurrency(state.ledger.shopping+cover);
  state.clubCoverWeek=state.week;
  locationActionFeedback(`Paid the ${money(cover)} cover for this visit.`,'club-cover','Cover paid',{
    details:[`Relax costs ${money(price)} each time.`]
  });
}

function renderShopRelaxButton(button,available) {
  button.dataset.relaxVenue=available?state.current:'';
  if (state.current!=='bare') {
    renderParkButton(button,available,{apartment:true});
    return;
  }
  button.hidden=!available || locationActionBlocked();
  if (button.hidden) return;
  const ticks=locationActionDuration();
  const blocked=clubRelaxationBlock(ticks);
  const label=`Relax ${money(clubRelaxation.price)}`;
  const reason=!ticks?'No time':!clubCoverPaid()?'Locked':'Need cash';
  button.disabled=Boolean(blocked);
  button.textContent=blocked?`${label}\n${reason}`:label;
  button.title=blocked || actionTimeText(ticks,'Spend ',' watching the show.');
}

function relaxAtShop(event) {
  const button=event.currentTarget;
  if (!$('shop-dialog').open || locationPanelMode!=='venue' ||
      button.hidden || button.disabled || button.dataset.relaxVenue!==state.current) return;
  if (state.current!=='bare') {
    relaxAtLocation();
    return;
  }
  const ticks=locationActionDuration();
  if (locationActionBlocked() || clubRelaxationBlock(ticks)) return;
  const {price,happiness}=clubRelaxation;
  const before=state.happiness;
  state.cash=roundCurrency(state.cash-price);
  state.ledger.shopping=roundCurrency(state.ledger.shopping+price);
  playGameSound('relax');
  spendActionTime(ticks);
  state.happiness=Number(Math.min(100,before+happiness*ticks/locationActionTicks).toFixed(4));
  if (state.ticks===0) state.ledger.relaxationClosedWeek=true;
  locationActionFeedback(`Paid ${money(price)} to watch the show.`,'relax','Relax',{
    timeSpent:ticks,stats:[`Happiness +${Number((state.happiness-before).toFixed(4))}`]
  });
  const vga=typeof vgaTester==='undefined'?null:vgaTester;
  vga?.showClubDance?.();
}

function renderGarbageFoodButton(button,show=true) {
  if (!button) return;
  button.hidden=!show || locationActionBlocked();
  if (button.hidden) return;
  button.disabled=Boolean(actionTimeBlock(garbageFoodTicks));
  const warning=actionTimeWarning(garbageFoodTicks);
  const label=$('shop-rail')?(button.id==='shop-eat-garbage'?'Eat From Garbage':'Eat from Garbage')
    :`Eat from Garbage${actionTimeText(garbageFoodTicks,' · ')}`;
  button.textContent=[label,warning].filter(Boolean).join(' · ');
  const {chance,healthExposure}=garbageFoodProfile(state.current);
  button.title=showStatInfo()
    ? `${Math.round(chance*100)}% chance of finding food. Good finds have no Health effect. Risky finds have a base penalty of ${Math.round(healthExposure*100)}% of your remaining Health.`
    : 'Garbage food can count as a meal. Risky finds can lower your Health.';
}

function eatFromGarbage(event) {
  if (event?.currentTarget.hidden || locationActionBlocked() || actionTimeBlock(garbageFoodTicks) ||
      (casinoReveal && activeCasinoVenue())) return;
  const venue=state.current;
  const profile=garbageFoodProfile(venue);
  playGameSound('eatgarbage');
  spendActionTime(garbageFoodTicks,'Last week’s search for food in the garbage');
  if (Math.random()>=profile.chance) {
    const result=emptyGarbageResults[Math.floor(Math.random()*emptyGarbageResults.length)];
    garbageFoodFeedback(`${garbageScavenge} ${result}`);
    return;
  }
  const outcome=Math.random();
  const {chance,points}=persistentGarbageExposure;
  if (outcome<chance) {
    const before=state.health;
    applyLastingHealthDamage(points,points);
    state.ledger.meals.push({name:'Used prophylactic (garbage)',healthEffect:0});
    const effects=[`Health ${healthDelta(before,state.health)}`,`Recovery limit ${formatHealth(healthRecoveryCap())}`];
    garbageFoodFeedback(`${garbageScavenge} and eat a used prophylactic. You feel queasy. See a doctor to recover from the lasting harm.`,effects);
    return;
  }
  const options=garbageFoodOptions(venue,profile);
  const roll=(outcome-chance)/(1-chance);
  const index=profile.healthyChance===undefined ? Math.floor(roll*options.length) : Number(roll>=profile.healthyChance);
  const {id,name,garbageHealth,health=garbageHealth}=options[index];
  const beforeHealth=state.health;
  if (health<=0) consumeItem({id:`garbage-${venue}-${id??index}`,health,healthExposure:profile.healthExposure});
  state.ledger.meals.push({name:`${name} (garbage)`,healthEffect:0});
  const effects=state.health===beforeHealth?[]:[healthChange(beforeHealth,state.health)];
  const food=id?`discarded ${name}`:name;
  const mealStatus=hasEaten(state.ledger)?'You’re fed for the week.':`${weeklyMealStatus(state.ledger)}.`;
  garbageFoodFeedback(`${garbageFoodResult(food,beforeHealth-state.health)} ${mealStatus}`,effects);
}

function garbageFoodFeedback(message,effects=[]) {
  locationActionFeedback(message,'garbage','Eat From Garbage',{timeSpent:garbageFoodTicks,stats:effects});
}

function locationResultContent(message,details,stats,timeSpent,comprehensive=[]) {
  const result=document.createElement('div');
  result.setAttribute('role','status');
  for (const [index,text] of [message,...details,...stats,...comprehensive].entries()) {
    const line=document.createElement('p');
    line.textContent=text;
    if (index>details.length+stats.length) line.className='comprehensive-info';
    else if (index>details.length) line.className='stat-info';
    result.append(line);
  }
  if (timeSpent) {
    const line=document.createElement('p');
    line.className='action-time-info stat-info';
    line.textContent=`Time spent: ${format(timeSpent)}`;
    result.append(line);
  }
  return result;
}

function locationResultSummary(message,details,stats,timeSpent,comprehensive=[]) {
  const time=timeSpent && showStatInfo()?actionTimeText(timeSpent,'Time spent · '):'';
  return [message,...details,...(showStatInfo()?stats:[]),...($('show-comprehensive-info')?.checked?comprehensive:[]),time].filter(Boolean).join(' ');
}

function locationActionFeedback(message,type,title,{details=[],stats=[],comprehensive=[],timeSpent,itemId,focusAction='item'}={}) {
  const dialog=$('shop-dialog');
  const summary=()=>locationResultSummary(message,details,stats,timeSpent,comprehensive);
  if (state.ticks===0 && !dialog.open && (type==='work' || type==='relax')) openShop();
  if (!dialog.open || !dialog.classList.contains('location-window')) {
    shopFeedback(summary,itemId);
    return;
  }
  completeAction(state.ticks===0?summary:'');
  if (!dialog.open) return;
  clearShopInspector();
  renderShop('',itemId,locationPanelVenue(),focusAction);
  $('shop-inspector').dataset.actionResult=type;
  showShopInspector(title,locationResultContent(message,details,stats,timeSpent,comprehensive));
}

const casinoDicePips=[
  [5],[1,9],[1,5,9],[1,3,7,9],[1,3,5,7,9],[1,3,4,6,7,9]
];
const casinoPreviewFrames={
  dice:[[2,4],[5,3],[1,6],[4,2],[6,5]],
  slots:[
    ['seven','bell','bar'],['cherry','bar','bell'],['bar','seven','cherry'],
    ['bell','cherry','seven'],['seven','bar','bell']
  ]
};
let casinoViewOutcome=null;
let casinoReveal=null;

function activeCasinoVenue() {
  return locationPanelMode==='venue' && state.current==='casino';
}

function validCasinoStake(stake) {
  return stake>0 && Number.isSafeInteger(Math.round(stake*100)) && roundCurrency(stake)===stake;
}

function casinoOffer(game) {
  if (game.id==='buffet') {
    const comped=casinoBuffetCompAvailable(state.ledger,state.week);
    return {price:comped?0:casinoBuffet.price,ticks:Math.min(casinoBuffet.ticks,state.ticks),comped};
  }
  return {price:$('casino-stake').valueAsNumber,ticks:casinoWager.ticks};
}

function casinoActionBlock(game,{price,ticks}) {
  if (game.id!=='buffet' && !validCasinoStake(price)) return `Enter a wager of at least ${money(0.01)} with up to two decimal places.`;
  if (actionTimeOverflow(ticks)) return actionTimeText(ticks,'You need ',' left this week.') || 'Not enough time left this week.';
  if (price>0 && state.cash<price) return `You need ${money(price)} in cash.`;
  return '';
}

function resetCasinoView() {
  casinoReveal?.stop(false);
  casinoViewOutcome=null;
}

function lockCasinoInputs() {
  const controls=['casino-action','casino-stake','casino-max','shop-work','shop-work-week','shop-eat-garbage','work','eat-garbage'].map($);
  for (const button of [...controls,...$('casino-outcome').querySelectorAll('button')]) {
    if (button && !button.disabled) {
      casinoReveal.enabledButtons.add(button);
      button.disabled=true;
    }
  }
  $('shop-items').inert=true;
}

function mountCasinoService() {
  const service=document.createElement('section');
  service.id='casino-service';
  service.innerHTML=`
    <div id="casino-scene">
      <img id="casino-backdrop" alt="">
      <div id="casino-outcome"></div>
    </div>
    <div class="casino-controls">
      <h3></h3>
      <div id="casino-wager-field">
        <label for="casino-stake">Wager ($)</label>
        <div class="casino-wager-amount">
          <input id="casino-stake" type="number" min="0.01" step="0.01" inputmode="decimal">
          <button type="button" class="action" id="casino-max" aria-label="Max wager using cash on hand">Max</button>
        </div>
      </div>
      <p class="casino-terms"></p>
      <button type="button" class="action" id="casino-action" aria-controls="shop-inspector"></button>
      <p class="casino-block" id="casino-block" hidden></p>
      <p id="casino-buffet-progress" role="status"></p>
    </div>`;
  $('shop-catalog').prepend(service);
  $('shop-dialog').addEventListener('close',()=>{
    if ($('shop-dialog').open) return;
    const cancelledReveal=Boolean(casinoReveal);
    resetCasinoView();
    if (cancelledReveal) render();
  });
  $('casino-action').addEventListener('click',playCasinoActivity);
  $('casino-outcome').addEventListener('click',event=>{
    if (event.target.closest('button')) $('casino-action').click();
  });
  const stakeInput=$('casino-stake');
  const updateStake=()=>{
    if (casinoReveal || !activeCasinoVenue() || locationActionBlocked()) return;
    const game=casinoActivities.find(({id})=>id===shopFilter);
    if (!game || game.id==='buffet') return;
    const stake=stakeInput.valueAsNumber;
    if (validCasinoStake(stake)) state.casinoStake=stake;
    renderCasinoControls(service,game);
  };
  stakeInput.addEventListener('input',updateStake);
  stakeInput.addEventListener('change',()=>{
    const stake=stakeInput.valueAsNumber;
    if (validCasinoStake(stake)) stakeInput.value=stake.toFixed(2);
  });
  $('casino-max').addEventListener('click',()=>{
    stakeInput.value=state.cash.toFixed(2);
    updateStake();
  });
  return service;
}

function paintCasinoOutcome(game,values,stopped=0) {
  const outcome=$('casino-outcome');
  if (outcome.dataset.game!==game.id) {
    outcome.dataset.game=game.id;
    if (game.id==='dice') {
      outcome.innerHTML=`
        <button type="button" class="casino-die" aria-label="Roll dice using the left die" aria-controls="shop-inspector"></button>
        <button type="button" class="casino-die" aria-label="Roll dice using the right die" aria-controls="shop-inspector"></button>`;
    } else if (game.id==='slots') {
      outcome.innerHTML=`
        <div class="casino-cabinet">
          <div class="casino-reels" aria-hidden="true">
            <span class="casino-reel"></span><span class="casino-reel"></span><span class="casino-reel"></span>
          </div>
          <button type="button" class="casino-lever" aria-label="Pull the slot machine lever" aria-controls="shop-inspector"></button>
        </div>`;
    } else {
      outcome.replaceChildren();
    }
  }
  if (game.id==='dice') {
    [...outcome.children].forEach((die,index)=>{
      const face=values[index];
      die.dataset.face=face;
      die.replaceChildren(...casinoDicePips[face-1].map(position=>{
        const pip=document.createElement('i');
        pip.className='casino-die-pip';
        pip.dataset.pip=position;
        return pip;
      }));
    });
  } else if (game.id==='slots') {
    outcome.querySelectorAll('.casino-reel').forEach((reel,index)=>{
      const symbol=values[index];
      reel.dataset.symbol=symbol;
      reel.toggleAttribute('data-stopped',index<stopped);
      reel.textContent=casinoSlotSymbols[symbol];
    });
  }
}

function renderCasinoService(active) {
  let service=$('casino-service');
  if (!active) {
    if (service && !service.hidden) resetCasinoView();
    if (service) service.hidden=true;
    return;
  }
  service??=mountCasinoService();
  service.hidden=false;
  const game=casinoActivities.find(({id})=>id===shopFilter);
  const scene=$('casino-scene');
  if (scene.dataset.casinoView!==game.id) {
    scene.dataset.casinoView=game.id;
    $('casino-backdrop').src=`./location-art/${game.art}`;
  }
  if (!casinoReveal) {
    paintCasinoOutcome(game,casinoViewOutcome?.values??casinoPreviewFrames[game.id]?.[0]);
    scene.toggleAttribute('data-casino-win',Boolean(casinoViewOutcome?.payout));
  }
  $('casino-wager-field').hidden=game.id==='buffet';
  $('casino-stake').value=(state.casinoStake??casinoWager.price).toFixed(2);
  service.querySelector('h3').textContent=game.name;
  renderCasinoControls(service,game);

  const staked=state.ledger.casinoWager?.staked??0;
  let progress=`Buffet comp this week · ${money(staked)} wagered`;
  if (state.ledger.casinoBuffetCompUsed) progress='Buffet comp ended when you left the casino.';
  else if (casinoBuffetCompAvailable(state.ledger,state.week)) {
    progress='Free buffet for the rest of this visit.';
  }
  const progressLine=$('casino-buffet-progress');
  if (progressLine.textContent!==progress) progressLine.textContent=progress;
}

function renderCasinoControls(service,game) {
  const offer=casinoOffer(game);
  const {price,ticks,comped}=offer;
  const buffet=game.id==='buffet';
  const valid=buffet || validCasinoStake(price);
  const blocked=casinoReveal?'':casinoActionBlock(game,offer);
  const action=$('casino-action');
  const cost=comped?' · Free':valid?` · ${money(price)}`:'';
  action.textContent=game.action+cost+actionTimeText(ticks,' · ');
  const unavailable=Boolean(casinoReveal) || locationActionBlocked();
  action.disabled=Boolean(blocked) || unavailable;
  for (const control of $('casino-outcome').querySelectorAll('button')) {
    control.disabled=action.disabled;
    if (blocked) control.setAttribute('aria-describedby','casino-block');
    else control.removeAttribute('aria-describedby');
  }
  $('casino-stake').disabled=unavailable;
  $('casino-max').disabled=unavailable || !validCasinoStake(state.cash);
  const reason=$('casino-block');
  reason.hidden=!blocked;
  reason.textContent=blocked;
  if (blocked) action.setAttribute('aria-describedby',reason.id);
  else action.removeAttribute('aria-describedby');
  const payout=valid && !buffet
    ? ` Win ${money(roundCurrency(casinoPayout(game,price)-price))} net or lose ${money(price)}.`:'';
  const terms=service.querySelector('.casino-terms');
  terms.textContent=(game.terms??'')+(buffet?` ${mealHealthPreview(casinoBuffet)}.`:payout);
  terms.hidden=!terms.textContent;
}

function animateCasinoOutcome(game,outcome,previousCash,announce) {
  const motion=matchMedia('(prefers-reduced-motion: reduce)');
  if (motion.matches || document.hidden) {
    announce();
    return;
  }
  const dialog=$('shop-dialog');
  const scene=$('casino-scene');
  const player=state;
  const week=player.week;
  const frames=casinoPreviewFrames[game.id];
  const status=game.id==='dice'?'Rolling dice…':'Spinning reels…';
  const enabledButtons=new Set();
  let frame=0;
  const canReveal=()=>dialog.open && state===player && state.week===week &&
    activeCasinoVenue() && scene.dataset.casinoView===game.id;
  scene.removeAttribute('data-casino-win');
  scene.setAttribute('data-revealing','');
  paintCasinoOutcome(game,frames[frame]);
  const timer=setInterval(()=>{
    frame++;
    if (!canReveal() || frame===frames.length) {
      stop(frame===frames.length);
      return;
    }
    const stopped=game.id==='slots'?Math.max(0,frame-2):0;
    const values=frames[frame].map((value,index)=>index<stopped?outcome.values[index]:value);
    paintCasinoOutcome(game,values,stopped);
  },180);
  const onMotionChange=()=>{if (motion.matches) stop(true);};
  const onVisibilityChange=()=>{if (document.hidden) stop(true);};
  const stop=reveal=>{
    clearInterval(timer);
    motion.removeEventListener('change',onMotionChange);
    document.removeEventListener('visibilitychange',onVisibilityChange);
    if (casinoReveal?.stop!==stop) return;
    casinoReveal=null;
    scene.removeAttribute('data-revealing');
    for (const button of enabledButtons) button.disabled=false;
    $('shop-items').inert=false;
    if (reveal && canReveal()) announce();
  };
  casinoReveal={stop,previousCash,status,enabledButtons};
  $('shop-status').textContent=status;
  lockCasinoInputs();
  motion.addEventListener('change',onMotionChange);
  document.addEventListener('visibilitychange',onVisibilityChange);
}

function playCasinoActivity(event) {
  if (casinoReveal || event.currentTarget.disabled || !$('shop-dialog').open ||
      !activeCasinoVenue() || locationActionBlocked()) return;
  const game=casinoActivities.find(({id})=>id===shopFilter);
  if (!game) return;
  const offer=casinoOffer(game);
  if (casinoActionBlock(game,offer)) return;
  const {price,ticks,comped}=offer;
  vgaTester?.dismissLocationGreeting?.();
  if (game.id==='buffet') {
    const before=state.happiness;
    state.cash=roundCurrency(state.cash-price);
    state.ledger.food=roundCurrency(state.ledger.food+price);
    spendActionTime(ticks,'Last week’s casino buffet');
    eatFood(casinoBuffet,'Lucky Strike buffet');
    const gain=Number((state.happiness-before).toFixed(4));
    locationActionFeedback('The buffet counts as your weekly meal.','casino-buffet','Buffet',{
      details:[comped?'The casino covered your meal.':`Paid ${money(price)}`,mealTypeText(casinoBuffet)],
      comprehensive:[`Happiness +${gain}`],timeSpent:ticks
    });
    return;
  }
  const outcome=resolveCasinoWager(game,Math.random,price);
  const net=roundCurrency(outcome.payout-price);
  const previousCash=state.cash;
  const player=state;
  const week=player.week;
  const alreadyQualified=casinoBuffetCompAvailable(player.ledger,week);
  state.cash=roundCurrency(state.cash+net);
  const previousWager=state.ledger.casinoWager;
  state.ledger.casinoWager={
    game:game.name,
    count:(previousWager?.count??Number(Boolean(previousWager)))+1,
    net:roundCurrency((previousWager?.net??0)+net),
    staked:roundCurrency((previousWager?.staked??0)+price)
  };
  const earnedComp=!alreadyQualified && casinoBuffetCompAvailable(player.ledger,week);
  spendActionTime(ticks,`Last week’s game of ${game.name}`);
  casinoViewOutcome=outcome;
  const message=`${outcome.description}. ${outcome.payout?'You won!':'You lost.'}`;
  const details=[`Wager ${money(price)}`,`Payout ${money(outcome.payout)}`,`Net ${casinoNetText(net)}`];
  if (earnedComp) details.push('Buffet comp earned. Eat free for the rest of this visit.');
  deferVenueWeek(()=>locationResultSummary(message,details,[],ticks));
  clearShopInspector();
  const catalog=$('shop-catalog');
  const catalogBounds=catalog.getBoundingClientRect();
  const sceneBounds=$('casino-scene').getBoundingClientRect();
  if (sceneBounds.top<catalogBounds.top || sceneBounds.bottom>catalogBounds.bottom) catalog.scrollTop=0;
  animateCasinoOutcome(game,outcome,previousCash,()=>{
    locationActionFeedback(message,'casino-wager',game.name,{details,timeSpent:ticks});
    if (!earnedComp) return;
    requestAnimationFrame(()=>{
      if (state!==player || state.week!==week || !activeCasinoVenue() ||
          !casinoBuffetCompAvailable(player.ledger,week) || $('shop-inspector').dataset.actionResult!=='casino-wager') return;
      vgaTester?.showPurchaseQuip('casino',casinoBuffetCompQuip);
    });
  });
}

const doctorVisitRules={fee:40,minWaitTicks:2,maxWaitTicks:8};

function hospitalVisitOffer() {
  const {fee,minWaitTicks,maxWaitTicks}=doctorVisitRules;
  if (state.doctorWait?.week!==state.week) {
    const ticks=minWaitTicks+Math.floor(Math.random()*(maxWaitTicks-minWaitTicks+1));
    state.doctorWait={week:state.week,ticks};
  }
  const wait=state.doctorWait.ticks;
  const blocked=state.cash<fee?`Needs ${money(fee)} for treatment.`
    :actionTimeBlock(wait);
  return {fee,wait,blocked};
}

function hospitalConsultationAvailable(player,week) {
  return state===player && state.week===week && state.current==='hospital' &&
    locationPanelMode==='venue' && $('shop-dialog').open && !locationActionBlocked() &&
    !(typeof vgaTester!=='undefined' && vgaTester?.hospitalConsultationOpen?.());
}

function showPaidHospitalConsultation(type,dialogue,title,message,{details,stats=[],timeSpent},player,week) {
  playGameSound('buy');
  const summary=()=>locationResultSummary(message,details,stats,timeSpent);
  deferVenueWeek(summary);
  const shown=typeof vgaTester!=='undefined' && vgaTester?.showHospitalConsultation?.(type,dialogue,()=>{
    if (state===player && state.week===week && $('shop-dialog').open) renderShop();
  });
  if (!shown) {
    locationActionFeedback(message,type,title,{details,stats,timeSpent});
    return;
  }
  clearShopInspector();
  $('shop-inspector').dataset.actionResult=type;
  showShopInspector(title,locationResultContent(message,details,stats,timeSpent));
}

function seeDoctor(player,week) {
  if (!hospitalConsultationAvailable(player,week)) return;
  const {fee,wait,blocked}=hospitalVisitOffer();
  if (blocked) return;
  state.cash=roundCurrency(state.cash-fee);
  state.ledger.shopping=roundCurrency(state.ledger.shopping+fee);
  spendActionTime(wait,doctorWaitCarryoverTitle);
  const before=state.health;
  const hadLastingDamage=state.lastingDamage>0;
  state.lastingDamage=0;
  state.health=100;
  const message=before===100
    ? 'Saw the doctor. Your Health was already full.'
    : 'Saw the doctor. Your Health is back to full.';
  const dialogue=before===100
    ? 'Your health looks good. Keep taking care of yourself.'
    : 'You’re in better shape now. Give yourself a little time to rest.';
  const details=[`Cost: ${money(fee)}`];
  if (hadLastingDamage) details.push('Lasting damage cleared.');
  showPaidHospitalConsultation('doctor',dialogue,'Treatment',message,{
    details,stats:before===100?[]:[healthChange(before,state.health)],timeSpent:wait
  },player,week);
}

function doctorVisitCard({fee,wait,blocked}) {
  const player=state;
  const week=state.week;
  return {
    id:'doctor-visit',name:'Doctor visit',category:'Treatment',
    text:'Treatment fully restores Health and clears lasting damage.',
    offer:money(fee)+actionTimeText(wait,' · ',' wait'),purchasePrice:fee,
    blocked,action:money(fee),actionLabel:'See doctor',commit:()=>seeDoctor(player,week)
  };
}

const dieticianVisitRules={fee:20,ticks:4,goodHealth:80};
const dieticianSuggestions=[
  'Lettuce Pretend Poutine Salad (Poutine Palace)',
  'Soggy Oats Cup (Corner Stop)'
];

function dieticianVisitBlock() {
  const {fee,ticks}=dieticianVisitRules;
  return state.cash<fee?`Needs ${money(fee)} for the consultation.`:actionTimeBlock(ticks);
}

function seeDietician(player,week) {
  if (!hospitalConsultationAvailable(player,week) || dieticianVisitBlock()) return;
  const {fee,ticks,goodHealth}=dieticianVisitRules;
  state.cash=roundCurrency(state.cash-fee);
  state.ledger.shopping=roundCurrency(state.ledger.shopping+fee);
  spendActionTime(ticks,'Last week’s dietician visit');

  const healthy=state.health>=goodHealth;
  const guidance=healthy
    ? 'Your diet is going well. An occasional less healthy meal is fine.'
    : 'Choose healthier meals this week to help your Health recover.';
  const dialogue=healthy
    ? 'You’re doing well. There’s room for the occasional treat.'
    : 'Let’s get a few healthier meals into your week. I have a couple of places in mind.';
  showPaidHospitalConsultation('dietician',dialogue,'Meal advice','Saw the dietician.',{
    details:[`Cost: ${money(fee)}`,guidance,'Meals to try',...dieticianSuggestions],timeSpent:ticks
  },player,week);
}

function dieticianCard() {
  const player=state;
  const week=state.week;
  const {fee,ticks}=dieticianVisitRules;
  const terms=money(fee)+actionTimeText(ticks,' · ');
  const blocked=dieticianVisitBlock();
  return {
    id:'dietician',name:'Dietician',category:'Treatment',
    text:'Get suggestions for healthier meals.',timeWarning:blocked?'':actionTimeWarning(ticks),
    action:terms,actionLabel:`See Dietician · ${terms}`,blocked,commit:()=>seeDietician(player,week)
  };
}

function eatStock(entry,automatic=false) {
  const {item}=entry;
  const source=automatic?'Auto Eat':'prepared at home';
  eatFood(item,`${item.name} (${source})`,automatic);
  removeStock(entry,1);
}

function bestStoredMeal() {
  return state.stock[0];
}

function plannedAutoMeals() {
  let needed=weeklyMealsRemaining(state.ledger);
  if (!state.autoEat || !needed) return [];
  const meals=[];
  for (const entry of state.stock) {
    const count=Math.min(needed,entry.weeks);
    for (let index=0;index<count;index++) meals.push(entry);
    needed-=count;
    if (!needed) break;
  }
  return meals;
}

function eatAutomaticMeals() {
  for (const entry of plannedAutoMeals()) eatStock(entry,true);
}

function autoEatMealPreview(meals) {
  if (!meals.length) return 'No meal ready to eat';
  const position=state.ledger.meals.length;
  return meals.map(({item},index)=>`${item.name} · ${mealHealthPreview(item,position+index,true)}`).join('\n');
}

function prepareStock(entry) {
  if (!entry || locationActionBlocked() || state.current!==state.home ||
      !state.stock.includes(entry)) return;
  eatStock(entry);
  shopFeedback(`Ate ${entry.item.name}. ${mealTypeText(entry.item)}. ${weeklyMealStatus(state.ledger)}.`,entry.item.id);
}

function discardStock(entry) {
  if (locationActionBlocked() || state.current!==state.home || !state.stock.includes(entry)) return;
  removeStock(entry,1);
  state.ledger.discarded+=1;
  shopFeedback(`Discarded 1 week of food from ${entry.item.name}.`,entry.item.id);
}

function gearUseBlock(item) {
  if (state.ledger.usedGear.has(item.id)) return 'Already used this week';
  if (!hasHousingPower() && item.use) return 'No power at West End Park';
  if (item.use==='computer-game' && !usableAppliance('computer')) return 'Needs a working computer';
  return item.use==='treadmill'?actionTimeBlock(4):'';
}

function useHomeGear(item) {
  if (state.trip || state.pendingFare || state.current!==state.home || !state.gear.has(item.id) || gearUseBlock(item)) return;
  state.ledger.usedGear.add(item.id);
  if (item.use==='treadmill') {
    spendActionTime(4,'Last week’s treadmill workout');
    state.health=clampHealth(state.health+4);
  } else {
    applyItemStats(item);
  }
  shopFeedback(`Used ${item.name}.`,item.id);
}

function purchaseBlock(item,price,ticks,weeks) {
  const pantryBlock=usesPantry(item)?pantryStorageBlock(item,weeks):'';
  if (pantryBlock) return pantryBlock;
  if (item.kind==='phone') {
    const phoneBlock=phonePurchaseBlock(item);
    if (phoneBlock) return phoneBlock;
  }
  if (item.scooterBreakChance) {
    if (ownedScooter()) return 'You already own an e-scooter';
    if (state.packageOrders.some(({item:ordered})=>ordered.scooterBreakChance)) return 'An e-scooter delivery is already pending';
  }
  if (item.kind==='gear' && !item.stackable && (state.gear.has(item.id) || (item.id==='bike' && state.demoBike)) &&
      !(item.wearWeeks && state.current==='threads')) return 'Already owned';
  if (item.kind==='book' && state.studied.has(item.subject)) return 'Already studied';
  if (item.kind==='newspaper' && state.ledger.newspaperRead) return 'Already read this week’s issue';
  if (price>state.cash) return `Needs ${money(price)}`;
  return actionTimeBlock(ticks);
}

function availableCatalog(venue) {
  if (venue==='threads') return [...shopCatalog.threads,...threadsCostumeStock()];
  return shopCatalog[venue]??[];
}

const deliveryVendors=['wally','best','dave','bulk'];
const deliveryKinds=['appliance','phone','gear'];
const packageDeliveryRules={feeDivisor:10,minimumFee:15};
const phoneOrderMarkupPercent=20;
const deliveryItems=new Map();
for (const venue of deliveryVendors) {
  for (const item of shopCatalog[venue]) {
    if (deliveryKinds.includes(item.kind) && !deliveryItems.has(item.id)) deliveryItems.set(item.id,{venue,item});
  }
}

function spareEquipmentItem(id) {
  return id===apartmentFridge.id?apartmentFridge:deliveryItems.get(id)?.item;
}

function storeEquipmentSpare(item,count=1) {
  const spares=state.packageSpares??=new Map();
  const previous=spares.get(item.id)??0;
  spares.set(item.id,previous+count);
  if (item.paidPrice===undefined && !item.pawnPhoneState) return;
  const copies=state.packageSpareCopies??=new Map();
  const items=copies.get(item.id)??[];
  items.length=previous;
  for (let index=0;index<count;index++) items.push(item);
  copies.set(item.id,items);
}

function packageSpareCopy(id,index=0) {
  return state.packageSpareCopies?.get(id)?.[index]??spareEquipmentItem(id);
}

function takePackageSpare(id,index=0) {
  const count=state.packageSpares?.get(id)??0;
  if (index<0 || index>=count) return;
  const item=packageSpareCopy(id,index);
  if (count>1) {
    state.packageSpares.set(id,count-1);
    state.packageSpareCopies?.get(id)?.splice(index,1);
  } else {
    state.packageSpares.delete(id);
    state.packageSpareCopies?.delete(id);
  }
  return item;
}

function recordEquipmentPrice(item,paidPrice) {
  return isPawnShopEquipment(item) && Number.isFinite(paidPrice) ? {...item,paidPrice} : item;
}

function applianceOutranks(item,other) {
  if (!other) return true;
  const capacityDifference=(item.capacity??0)-(other.capacity??0);
  return capacityDifference?capacityDifference>0:(item.price??0)>(other.price??0);
}

function highestOwnedAppliance(slot) {
  let best=state.appliances[slot];
  for (const [id,count] of state.packageSpares??[]) {
    const item=spareEquipmentItem(id);
    if (count>0 && item?.slot===slot && applianceOutranks(item,best)) best=item;
  }
  return best;
}

function receiveAppliance(item,quantity=1) {
  const active=state.appliances[item.slot];
  if (!applianceOutranks(item,active)) {
    storeEquipmentSpare(item,quantity);
    return ' Stored in My Belongings.';
  }
  if (quantity>1) storeEquipmentSpare(item,quantity-1);
  return ' Installed.'+receiveDurableItem(item)+(quantity>1?' Extra copies stored in My Belongings.':'');
}

function canUseDeliveryComputer() {
  return state.current===state.home && Boolean(usableAppliance('computer'));
}

function canUseHomeComputerBrowser() {
  return Boolean($('shop-home-computer') && housingRules[state.home]?.rent && canUseDeliveryComputer());
}

function homeComputerPage(mode=locationPanelMode) {
  return ['online','delivery','payments','accounts'].includes(mode) && canUseHomeComputerBrowser()?mode:'';
}

function phoneOrderMarkup(base) {
  return roundCurrency(base*phoneOrderMarkupPercent/100);
}

function isPhonePackageOrder(channel) {
  return channel==='prime-delivery' || channel==='phone-delivery';
}

function deliveryQuote(item,channel) {
  const base=catalogPrice(item);
  const itemPrice=isPhonePackageOrder(channel)?roundCurrency(base+phoneOrderMarkup(base)):base;
  const fee=roundCurrency(Math.max(packageDeliveryRules.minimumFee,base/packageDeliveryRules.feeDivisor));
  return {base,itemPrice,price:roundCurrency(itemPrice+fee),fee};
}

function packageDeliveryFeeText(channel) {
  const {feeDivisor,minimumFee}=packageDeliveryRules;
  if (isPhonePackageOrder(channel)) {
    return `Phone orders add ${phoneOrderMarkupPercent}% to the in-store price. Shipping is ${100/feeDivisor}% of the in-store price, with a ${money(minimumFee)} minimum.`;
  }
  return `Delivery costs ${100/feeDivisor}% with a ${money(minimumFee)} minimum.`;
}

function canReceivePackages(channel) {
  return hasHousingPower() || channel==='prime-delivery';
}

function deliveryBlock(channel) {
  if (warehouseShutdownActive) return 'Package delivery ended when Fulfillment #4 closed.';
  if (!canReceivePackages(channel)) return 'Package delivery requires a home address.';
  if (channel==='prime-delivery') return phoneServiceBlock({allowPark:true});
  if (channel==='phone-delivery') return phoneServiceBlock();
  if (channel==='delivery' && canUseDeliveryComputer()) return '';
  return 'Use a working computer at home to order.';
}

function packagePurchaseBlock(channel,price) {
  return deliveryBlock(channel) || (price>state.cash?`Needs ${money(price)}`:'');
}

function packageOrderTurnBlock() {
  if (state.trip || state.pendingFare || $('handoff').open ||
      $('match-setup').open || matchWinner || state.startedWeek!==state.week) return 'Ordering is unavailable right now.';
  return '';
}

function placePackageOrder(channel,venue,item) {
  if (packageOrderTurnBlock() || workplaceProtestBlock(venue)) return '';
  const listing=deliveryItems.get(item.id);
  if (!listing || listing.venue!==venue || listing.item!==item) return '';
  const {base,itemPrice,price}=deliveryQuote(item,channel);
  if (packagePurchaseBlock(channel,price)) return '';
  state.cash=roundCurrency(state.cash-price);
  state.ledger.shopping=roundCurrency(state.ledger.shopping+price);
  const due=state.week+1;
  state.packageOrders.push({channel,item,due,base,itemPrice,price,home:state.home,
    installed:item.kind==='phone'?state.phone?.item:state.appliances[item.slot]});
  playGameSound('buy');
  return `Ordered ${item.name} for ${money(price)}. Delivery is due at the start of Week ${due}.`;
}

function orderPackage(channel,venue,item) {
  if (locationPanelMode!==channel || !$('shop-dialog').open) return;
  const receipt=placePackageOrder(channel,venue,item);
  if (receipt) shopPurchaseFeedback(receipt,item,{clerk:false});
}

function workClothesStatus(item) {
  const copies=workClothesCopies(state,item);
  if (!copies.length) return '';
  const weeks=copies.reduce((sum,remaining)=>sum+remaining,0);
  const location=activeWorkClothes(state)===item?'In use':'In reserve';
  return `${copies.length} ${copies.length===1?'outfit':'outfits'} with ${weeks} ${weeks===1?'week':'weeks'} of wear left. ${location}.`;
}

function receiveDurableItem(item,quantity=1) {
  if (item.kind==='phone') {
    const upgrade=state.phone && !state.phone.item.offline;
    activateNewPhone(item);
    return upgrade?' Your current plan and alert setting carried over.':` Service paid through Week ${state.phone.dueWeek-1}.`;
  }
  if (item.kind==='appliance') {
    const replaced=state.appliances[item.slot];
    if (replaced) storeEquipmentSpare(replaced);
    state.appliances[item.slot]=item;
    if (item.slot==='fridge') state.fridgeOutOfService=false;
    if (item.happiness && !state.gear.has(item.id)) {
      state.gear.add(item.id);
      applyItemStats(item);
    }
    return replaced?' The previous appliance was stored in My Belongings.':'';
  }
  if (item.wearWeeks) {
    addWorkClothesCopy(state,item);
    return ` ${workClothesStatus(item)}`;
  }
  if (item.stackable) {
    setGearCopyCount(state,item,gearCopyCount(state,item)+quantity);
    if (!item.use) applyItemStats({happiness:(item.happiness??0)*quantity,health:(item.health??0)*quantity});
    return '';
  }
  state.gear.add(item.id);
  if (item.scooterBreakChance) state.brokenScooterId=null;
  if (!item.use) applyItemStats(item);
  if (item.bikeUnits) state.bikeFleet={item,remaining:item.bikeUnits};
  return globalThis.equipTravelPurchase?.(item)??'';
}

function activePackageEquipment(item) {
  if (item.kind==='appliance') return state.appliances[item.slot];
  if (item.kind==='phone') return state.phone?.item;
  if (item.scooterBreakChance) return ownedScooter();
  if (item.bikeUnits) return state.bikeFleet?.item;
  return null;
}

function receivePackageItem(item,installed) {
  if (item.kind==='appliance') return receiveAppliance(item);
  const active=activePackageEquipment(item);
  const occupiedPhone=item.kind==='phone' && active && !active.offline && (active!==installed || phonePurchaseBlock(item));
  const occupiedTransport=(item.bikeUnits && (active || state.demoBike)) || (item.scooterBreakChance && active);
  const ownedGear=item.kind==='gear' && !item.wearWeeks && !item.stackable && state.gear.has(item.id);
  if (!occupiedPhone && !occupiedTransport && !ownedGear) return receiveDurableItem(item);
  storeEquipmentSpare(item);
  return ' Stored as a spare in My Belongings.';
}

function packageDeliveryRisk(home,kind) {
  if (home===housingRules.parkHome) return {theft:80,damage:0};
  if (home==='slum') return kind==='appliance'?{theft:20,damage:10}:{theft:35,damage:0};
  return {theft:0,damage:0};
}

function packageDeliveryRiskText(home,showOdds) {
  const address=fullName(home);
  const appliance=packageDeliveryRisk(home,'appliance');
  const other=packageDeliveryRisk(home,'gear');
  if (home===housingRules.parkHome) return showOdds
    ?`Every package at ${address} has an ${other.theft}% chance of theft.`
    :`Packages are frequently stolen at ${address}.`;
  if (home==='slum') return showOdds
    ?`At ${address}, other goods have a ${other.theft}% theft risk. Appliances have a ${appliance.theft}% theft risk and a ${appliance.damage}% damage risk.`
    :`Packages can be stolen at ${address}. Appliances can also arrive damaged.`;
  return `Package deliveries are safe at ${address}.`;
}

function recordPackageIssue(title,detail,lines,missedItem) {
  if (typeof showPrivateTurnStart==='function') {
    (state.pendingDeliveryNotices??=[]).push({title,detail,lines,missedItem});
  } else {
    state.turnNotices.push([title,detail,...lines].join(' '));
  }
}

function resolvePackageOrders(random=Math.random) {
  const due=state.packageOrders.filter(order=>warehouseShutdownActive || order.due<=state.week);
  state.packageOrders=state.packageOrders.filter(order=>!warehouseShutdownActive && order.due>state.week);
  for (const order of due) {
    const {item,installed,price}=order;
    const appliance=item.kind==='appliance';
    const receivedItem=recordEquipmentPrice(item,order.itemPrice??order.base);
    const cancelled=warehouseShutdownActive?'Fulfillment #4 closed.':order.home!==state.home?'Your delivery address changed.'
      :!canReceivePackages(order.channel)?'No deliverable home address.':'';
    if (cancelled) {
      state.cash=roundCurrency(state.cash+price);
      state.ledger.deliveryRefunds=roundCurrency(state.ledger.deliveryRefunds+price);
      const lines=[`Refunded ${money(price)}`];
      if (order.home!==state.home && !warehouseShutdownActive) lines.push('Check your delivery address before reordering.');
      recordPackageIssue(item.name,`Delivery canceled. ${cancelled}`,lines);
      continue;
    }
    const {theft,damage}=packageDeliveryRisk(order.home,item.kind);
    const roll=theft || damage?random()*100:100;
    if (roll<theft) {
      recordPackageIssue(item.name,`The package was stolen at ${fullName(order.home)}.`,
        ['A safer address can reduce the risk next time.'],item);
    } else if (roll<theft+damage) {
      const quote=quoteApplianceRepair(item);
      state.packageRepairSequence=(state.packageRepairSequence??0)+1;
      state.deliveryRepairs.push({item:receivedItem,installed,number:state.packageRepairSequence,...quote});
      recordPackageIssue(item.name,'The package arrived damaged.',
        [applianceRepairQuoteLine(quote), 'Repair it in My Belongings → Deliveries.']);
    } else {
      const checkoutEquipment=item.kind==='phone'?(installed??state.phone?.item):installed;
      state.turnNotices.push(`Delivered ${item.name}.${receivePackageItem(receivedItem,checkoutEquipment)}`);
    }
  }
}

function deliveryRepairBlock(repair) {
  if (state.current!==state.home || !hasHousingPower()) return 'Repairs require a powered home.';
  return state.cash<repair.repairCost?`Needs ${money(repair.repairCost)}`:'';
}

function payDeliveryRepair(repair) {
  if (state.trip || state.pendingFare || $('handoff').open || matchWinner ||
      !state.deliveryRepairs.includes(repair) || deliveryRepairBlock(repair)) return;
  payApplianceRepair(repair.repairCost);
  state.deliveryRepairs.splice(state.deliveryRepairs.indexOf(repair),1);
  const suffix=receivePackageItem(repair.item,repair.installed);
  shopFeedback(`Repaired ${repair.item.name} for ${money(repair.repairCost)}.${suffix}`,repair.item.id);
}

function installedApplianceRepairCard(key,incident,category) {
  const {item,repairCost}=incident;
  const cardId=`broken-appliance-${key}`;
  const blocked=deliveryRepairBlock(incident);
  const player=state;
  const week=state.week;
  return {
    id:cardId,productId:item.id,name:item.name,category,offer:money(repairCost),purchasePrice:repairCost,
    text:'Out of service. Repair it to use it again.',action:'Repair',blocked,
    commit:()=>{
      if (state!==player || state.week!==week || locationActionBlocked() || !$('shop-dialog').open ||
          state.installedApplianceRepairs?.[key]!==incident || deliveryRepairBlock(incident)) return;
      payApplianceRepair(repairCost);
      delete state.installedApplianceRepairs[key];
      const suffix=receiveAppliance(item);
      shopFeedback(`Repaired ${item.name} for ${money(repairCost)}.${suffix}`,cardId,'detailsItem');
    }
  };
}

function discardDeliveryRepair(repair) {
  if (state.trip || state.pendingFare || $('handoff').open || matchWinner ||
      state.current!==state.home || !state.deliveryRepairs.includes(repair)) return;
  state.deliveryRepairs.splice(state.deliveryRepairs.indexOf(repair),1);
  shopFeedback(`Discarded the damaged ${repair.item.name}.`);
}

function packageStatusCards() {
  const byItem=new Map();
  for (const {item,due} of state.packageOrders) {
    const group=byItem.get(item.id)??{item,due,count:0};
    group.count+=1;
    group.due=Math.min(group.due,due);
    byItem.set(item.id,group);
  }
  const pending=Array.from(byItem.values(),({item,due,count})=>({
    id:`package-${item.id}`,productId:item.id,name:item.name,category:'Deliveries',
    text:count===1?`Prepaid\nDue at the start of Week ${due}`:`${count} prepaid deliveries\nNext due at the start of Week ${due}`
  }));
  const repairs=state.deliveryRepairs.map(repair=>{
    const {item,repairCost}=repair;
    return {
      id:`repair-${item.id}${repair.number?`-${repair.number}`:''}`,productId:item.id,
      name:item.name,category:'Deliveries',offer:money(repairCost),purchasePrice:repairCost,
      text:'Arrived damaged. Pay the repair bill to use it or keep it as a spare.',
      action:'Repair',blocked:deliveryRepairBlock(repair),commit:()=>payDeliveryRepair(repair),
      discard:()=>discardDeliveryRepair(repair),discardLabel:'Discard damaged item'
    };
  });
  return [...pending,...repairs];
}

function packageSpareActivationBlock(item,current) {
  if (item.kind==='appliance' && !hasHousingPower()) return 'Installation requires a powered home.';
  if (item.kind==='gear' && !item.scooterBreakChance && !item.bikeUnits && state.gear.has(item.id)) {
    return 'Already in use.';
  }
  if (current?.id!==item.id) return '';
  if (item.kind==='phone' && (state.phone.cracked || state.phone.batteryDead)) return '';
  if (item.scooterBreakChance && state.brokenScooterId===item.id) return '';
  if (item.bikeUnits && state.bikeFleet.remaining<item.bikeUnits) return '';
  return 'This model is already in use.';
}

function packageSpareCards(grouped) {
  const player=state;
  const week=state.week;
  const cards=[];
  for (const [id,count] of state.packageSpares??[]) {
    const item=spareEquipmentItem(id);
    if (!item || count<=0) continue;
    const cardId=`spare-${id}`;
    const appliance=item.kind==='appliance';
    const phone=item.kind==='phone';
    const scooter=item.scooterBreakChance;
    const bike=item.bikeUnits;
    const current=activePackageEquipment(item);
    const canActivate=appliance || phone || scooter || bike || !state.gear.has(id);
    const action=appliance?'Install':'Use spare';
    const blocked=packageSpareActivationBlock(item,current);
    const text=[`${count} ${count===1?'spare':'spares'} stored here.`];
    if (current && !current.offline && !blocked) text.push(appliance
      ? `Installing this stores the ${current.name} in My Belongings.`
      : `${action} replaces the ${current.name} currently in use.`);
    cards.push({
      id:cardId,productId:id,name:item.name,category:grouped?(appliance?'Appliances':phone?'Phone':belongingsGearCategory(item)):'Equipment',
      text:text.join(' '),action:canActivate?action:null,blocked,
      commit:canActivate?()=>{
        const remaining=state.packageSpares?.get(id);
        if (state!==player || state.week!==week || state.current!==state.home || locationActionBlocked() ||
            !$('shop-dialog').open || !['venue','belongings'].includes(locationPanelMode) || !remaining) return;
        const active=activePackageEquipment(item);
        if (active!==current || packageSpareActivationBlock(item,active)) return;
        if ((scooter || bike) && active) state.gear.delete(active.id);
        const suffix=receiveDurableItem(takePackageSpare(id));
        shopFeedback(`${item.name} is ready to use.${suffix}`,cardId,'detailsItem');
      }:null
    });
  }
  return cards;
}

function rollLottoPrize() {
  let roll=Math.floor(Math.random()*lottoRolls);
  for (const {prize,rolls} of lottoPrizes) {
    if (roll<rolls) return prize;
    roll-=rolls;
  }
  return 0;
}

function resolveWeeklyLottery() {
  const batch=state.pendingLottery;
  if (!batch || batch.dueWeek>state.week || matchWinner || $('handoff').open) return;
  const {count,cost}=batch;
  let total=0;
  for (let pack=0;pack<count;pack++) total+=rollLottoPrize();
  delete state.pendingLottery;
  state.cash=roundCurrency(state.cash+total);
  state.ledger.prizes=roundCurrency(state.ledger.prizes+total);
  state.turnNotices.push(`Lottery payout ${money(total)}. You spent ${money(cost)} on ${count} ${count===1?'pack':'packs'}.`);
  if (total>0) {
    state.pendingLotteryResult={total,detail:`You won on ${count===1?'a pack':`${count} packs`} of lottery tickets.`};
  }
}

function buyCatalogItem(venue,item,quantity=1,mealName=item.name,{storeLeftovers=false,weeksPerPack=item.foodWeeks??1}={}) {
  if (state.trip || state.pendingFare || $('handoff').open || matchWinner ||
      state.current!==venue || workplaceProtestBlock(venue) || !availableCatalog(venue).includes(item)) return;
  if (!Number.isSafeInteger(quantity) || quantity<1) return;
  if (quantity!==1 && (item.bulkPantry || item.kind==='meal' || item.kind==='phone' || item.kind==='newspaper' || item.dineInTicks ||
      (item.kind==='gear' && !item.stackable))) return;
  const catalogWeeks=item.foodWeeks??1;
  if (weeksPerPack!==catalogWeeks && (item!==quickGroceries() || !foodRules.packSizes.includes(weeksPerPack))) return;
  const price=catalogPrice(item,quantity,weeksPerPack);
  const study=item.kind==='book'?studyTime(courseRules.bookTicks):null;
  const ticks=study?.ticks??item.dineInTicks??0;
  const restaurant=isRestaurantFood(venue,item);
  if (storeLeftovers && (!advancedFoodModeEnabled() || !restaurant || item.kind!=='meal' || quantity!==1)) return;
  const weeks=weeksPerPack*quantity;
  const grocery=isGrocery(item);
  const blocked=purchaseBlock(item,price,ticks,weeks);
  if (blocked) return;
  state.cash=roundCurrency(state.cash-price);
  playGameSound('buy');
  if (study) spendStudyTime(study);
  if (item.dineInTicks) spendActionTime(item.dineInTicks,`Last week’s order at ${fullName(venue)}`);
  let message=`Bought ${item.name} for ${money(price)}.`;
  const food=item.kind==='meal' || restaurant || item.dineInTicks || grocery;
  const expense=food?'food':'shopping';
  state.ledger[expense]=roundCurrency(state.ledger[expense]+price);
  if (storeLeftovers) {
    addStock(item,1);
    shopPurchaseFeedback([`Bought ${item.name} for ${money(price)}. Saved 1 week of food. ${foodStorageStatus()}.`,foodStorageWarning()].filter(Boolean).join(' '),item,{focusAction:'storeLeftovers'});
    return;
  }
  switch (item.kind) {
    case 'meal':
      eatFood(item,mealName);
      message=`Ate ${mealName} for ${money(price)}. ${mealTypeText(item)}.`;
      break;
    case 'cold':
    case 'pantry':
      addStock(item,weeks);
      message=[`Bought ${foodWeeksLabel(weeks)} of ${item.name} for ${money(price)}.`,
        usesPantry(item)?`${pantryStorageStatus()}.`:`${foodStorageStatus()}.`,
        usesPantry(item)?'':foodStorageWarning()].filter(Boolean).join(' ');
      break;
    case 'treat':
      consumeItem(item);
      message=`${item.dineInTicks?'Drank':'Used'} ${item.name} for ${money(price)}.`;
      if (item.extraMeal) message+=` ${weeklyMealStatus(state.ledger)}.`;
      break;
    case 'vitamin':
      state.health=clampHealth(state.health+item.relief);
      message=`Took ${item.name} for ${money(price)}.`;
      break;
    case 'phone':
      message+=receiveDurableItem(recordEquipmentPrice(item,price));
      break;
    case 'gear':
      message+=receiveDurableItem(item,quantity);
      break;
    case 'appliance':
      message+=receiveAppliance(recordEquipmentPrice(item,roundCurrency(price/quantity)),quantity);
      break;
    case 'lotto': {
      const batch=state.pendingLottery??={dueWeek:state.week+1,count:0,cost:0};
      batch.count+=quantity;
      batch.cost=roundCurrency(batch.cost+price);
      message+=` Results arrive at the start of Week ${batch.dueWeek}.`;
      break;
    }
    case 'newspaper':
      state.ledger.newspaperRead=true;
      break;
    case 'book':
      state.studied.add(item.subject);
      state.ledger.books.push(item.subject);
      applyItemStats(item);
      message=()=>[`Studied ${item.subject}${actionTimeText(ticks,' in ')}.`,studyBoostNote(study.minutes)].filter(Boolean).join(' ');
      break;
  }
  if (item.caffeine) message+=` ${coffeeStudyFeedback()}`;
  const buyer=state;
  const issueWeek=state.week;
  shopPurchaseFeedback(message,item);
  if (item.kind==='newspaper' && state===buyer && state.week===issueWeek && !state.trip && !state.pendingFare &&
      !$('handoff').open && !matchWinner) showPurchasedNewspaper(issueWeek);
}

function missingCoursePrerequisites(course) {
  return course.prerequisites.filter(subject=>!state.completedCourses.has(subject));
}

function universityLevelTicks(course,studied) {
  const base=courseLevelTicks(course);
  const studyTimePercent=Number($('education-study-time')?.value || 100);
  return base*studyTimePercent/100-(studied?courseRules.bookDiscountTicks:0);
}

function courseOffer(course) {
  const {id,subject,levels}=course;
  const complete=state.completedCourses.has(subject);
  const progress=complete?levels:state.courseProgress.get(id)??0;
  const studied=state.studied.has(subject);
  const {ticks,minutes}=studyTime(universityLevelTicks(course,studied));
  const price=progress || complete?0:marketPrice(courseRules.price);
  const missing=missingCoursePrerequisites(course);
  let blocked='';
  if (complete) blocked='Course completed';
  else if (missing.length) blocked=`Complete ${missing.join(' and ')} first`;
  else if (price>state.cash) blocked=`Needs ${money(price)}`;
  else blocked=actionTimeBlock(ticks);
  return {ticks,minutes,studied,price,blocked,progress};
}

function activeUniversitySession(player,week) {
  return state===player && state.week===week && state.startedWeek===week && !matchWinner &&
    !state.trip && !state.pendingFare && !$('handoff').open && !$('match-setup').open &&
    state.current==='uni' && locationPanelMode==='venue' && $('shop-dialog').open;
}

function studyCourseLevel(course,player,week,{prerequisite=false}={}) {
  if (!activeUniversitySession(player,week) || !universityCourses.includes(course)) return;
  const {subject,id,levels}=course;
  const {ticks,minutes,price,blocked,progress}=courseOffer(course);
  if (blocked) return;
  state.cash=roundCurrency(state.cash-price);
  state.ledger.shopping=roundCurrency(state.ledger.shopping+price);
  spendStudyTime({ticks,minutes});
  const next=progress+1;
  if (next<levels) {
    state.courseProgress.set(id,next);
    state.ledger.courseLevels.set(id,`${subject} ${next}/${levels}`);
  } else {
    state.courseProgress.delete(id);
    state.ledger.courseLevels.delete(id);
    state.completedCourses.add(subject);
    state.ledger.courses.push(subject);
  }
  shopFeedback('',id,prerequisite?'prerequisiteStudy':next<levels?'item':'detailsItem');
}

function locationPanelVenue() {
  return state.current===state.home?'supplies':state.current;
}

const gameAudioDirectory='./audio/actual/mp3/';
const buildingTracks={
  bank:'bank',
  bare:'stripclub_velvetrope',
  best:'bestbuyish',
  'box-factory':'boxfactory',
  bud:'budtenders',
  casino:'casino_slotalley',
  cinema:'cinemeh',
  corner:'cornerstop',
  'cracker-factory':'crackerfactory',
  dave:'discountdaves',
  dollar:'dollarish',
  employment:'employmentoffice_calm',
  gated:'gatedcommunity',
  'hernias-lumber':'herniaslumber',
  hospital:'hospital',
  leaky:'leakyvalve',
  library:'bookdepot',
  liquor:'hopandscotch',
  news:'cbcnews',
  pawn:'pawnshop',
  poutine:'poutinepalace',
  'river-park':'riversidepark',
  slum:'slumlord',
  'south-market':'knechtalsmarket',
  tavern:'bjstavern',
  techno:'technobros',
  threads:'threads_v2_withbeat',
  tom:'tomhurtins',
  uni:'bovineuniversity',
  wally:'wallymart_v1',
  warehouse:'fulfilment4',
  'west-park':'westendpark'
};
let gameMusic=null;
let mapMusicVisit=null;
const venueMusicVisits=new WeakMap();
const activeSoundEffects=new Set();

function gameMusicEnabled() {
  return $('play-building-music')?.checked!==false;
}

function startGameAudio(source,volume,{loop=false,soundEffect=false}={}) {
  if (soundEffect?$('enable-sound-effects')?.checked===false:!gameMusicEnabled()) return null;
  let audio;
  try {
    audio=new Audio(source);
    audio.volume=volume;
    audio.loop=loop;
    if (soundEffect) {
      activeSoundEffects.add(audio);
      const forget=()=>activeSoundEffects.delete(audio);
      audio.addEventListener('ended',forget,{once:true});
      audio.addEventListener('error',forget,{once:true});
    }
    audio.play()?.catch(()=>{
      activeSoundEffects.delete(audio);
      if (gameMusic?.audio===audio) stopGameMusic();
    });
    return audio;
  } catch {
    activeSoundEffects.delete(audio);
    return null;
  }
}

function playGameSound(cue) {
  startGameAudio(`${gameAudioDirectory}sfx_${cue}.mp3`,0.8,{soundEffect:true});
}

function stopGameSoundEffects() {
  for (const audio of activeSoundEffects) audio.pause();
  activeSoundEffects.clear();
}

function stopGameMusic() {
  gameMusic?.audio.pause();
  gameMusic=null;
}

function initGameAudioSettings() {
  $('play-building-music').addEventListener('change',()=>{
    if (!gameMusicEnabled()) {
      stopGameMusic();
      stopMatchIntroMusic();
      stopTurnStartAudio();
    } else if ($('match-setup').open) playMatchIntroMusic();
    else if ($('handoff').open) syncTurnStartMusic();
    else syncGameMusic();
  });
  $('enable-sound-effects').addEventListener('change',event=>{
    if (!event.currentTarget.checked) stopGameSoundEffects();
  });
}

function playMusicAfterVenueExit(event) {
  const dialog=event.currentTarget;
  const visit=venueMusicVisits.get(dialog);
  if (!state || visit?.player!==state || visit.week!==state.week ||
      $('shop-dialog').open || $('bank-dialog').open) return;
  startMapMusic();
}

function startMapMusic() {
  mapMusicVisit={player:state,week:state.week};
  syncGameMusic();
}

function syncGameMusic(dialog=$('bank-dialog')?.open?$('bank-dialog'):$('shop-dialog')) {
  let source;
  let owner=null;
  if (state && !matchWinner && !$('handoff').open && !$('match-setup').open && gameMusicEnabled()) {
    const playMapMusic=mapMusicVisit?.player===state && mapMusicVisit.week===state.week;
    const travelTrack=$('use-jones-travel-music')?.checked?'jones-travel':'travel_b_dark';
    const travelMusicSource=`${gameAudioDirectory}${travelTrack}.mp3`;
    if (state.trip) {
      if (playMapMusic || (!reducedMotion.matches && state.trip.route.ticks>0)) source=travelMusicSource;
    } else if (dialog?.open) {
      const atLibraryTerminal=state.current==='library' && (locationPanelMode==='online' || repositoryBankingService());
      const atLocation=dialog.id==='shop-dialog' && (locationPanelMode==='venue' || locationPanelMode==='office' || atLibraryTerminal);
      const atBank=dialog.id==='bank-dialog' && state.current==='bank';
      if (atLocation || atBank) {
        owner=dialog;
        const visitingGated=state.current==='gated' && state.home!=='gated';
        const track=visitingGated?undefined:buildingTracks[state.current];
        if (track) source=`${gameAudioDirectory}${track}.mp3`;
        else if (state.current==='pizza') source='./audio/HighGroundCoffee.mp3';
      }
    } else if (playMapMusic) source=travelMusicSource;
  }
  if (source && gameMusic?.source===source && gameMusic.dialog===owner) return;
  stopGameMusic();
  if (!source) return;
  const audio=startGameAudio(source,0.3,{loop:true});
  if (!audio) return;
  gameMusic={dialog:owner,source,audio};
}

let locationPanelMode='venue';
let shopFilter='All';
let repositoryJobDetailId='';
let repositoryJobListScroll=0;
let officeShowingEducation=false;
let officeShowHints=false;
let officeShiftJobId='';
let officeJobLevel='all';
const officeJobLevels=[
  {id:'entry',name:'Entry Level',min:1,max:1},
  {id:'skilled',name:'Skilled',min:2,max:3},
  {id:'supervisory',name:'Supervisory',min:4,max:5},
  {id:'management',name:'Management',min:6,max:8},
  {id:'executive',name:'Executive',min:9,max:10},
];
const universityProgressCategory='In Progress';
const universityCompletedCategory='Completed';
const universityPlanCategory='Career Plan';
let shopMessage='';
let shopPurchaseNotice=null;
let updateShopLocationActivity;

const jobBusinessFilters=locations.slice().sort((a,b)=>a.name.localeCompare(b.name,'en-CA'));
const repositoryJobEmployers=new Set(allJobs.map(job=>job.venue));

function clearShopInspector(restoreFocus=false) {
  updateShopLocationActivity?.();
  const inspector=$('shop-inspector');
  if (!inspector || inspector.hidden) return;
  const casinoResult=inspector.dataset.actionResult?.startsWith('casino-');
  const selection=$('shop-items').querySelector('.shop-item-toggle[aria-expanded="true"]');
  const homeComputer=inspector.dataset.actionResult==='home-computer'?$('shop-home-computer'):null;
  homeComputer?.setAttribute('aria-expanded','false');
  const resultOrigin=casinoResult?$('casino-action')
    :inspector.dataset.actionResult==='banking'?bankActionResultControl()
    :inspector.dataset.actionResult==='garbage'?$('shop-eat-garbage')
    :inspector.dataset.actionResult==='doctor'?$('shop-items').querySelector('[data-details-item="doctor-visit"]')
    :['rent','rent-options'].includes(inspector.dataset.actionResult)?$('shop-pay-rent')
    :inspector.dataset.actionResult==='dietician'?$('shop-items').querySelector('[data-item="dietician"]')
    :inspector.dataset.actionResult==='work'?$('shop-work')
    :inspector.dataset.actionResult==='club-cover'?$('shop-pay-club-cover')
    :inspector.dataset.actionResult==='relax'?$('shop-relax')
    :inspector.dataset.actionResult==='full-relax'?$('shop-full-relax'):homeComputer;
  selection?.setAttribute('aria-expanded','false');
  if (selection?.closest('.university-course')) highlightUniversityPrerequisites();
  inspector.hidden=true;
  delete inspector.dataset.item;
  delete inspector.dataset.actionResult;
  $('shop-inspector-body').replaceChildren();
  if (restoreFocus) {
    const origin=selection ?? (resultOrigin?.disabled || resultOrigin?.hidden?$('shop-catalog'):resultOrigin);
    origin?.focus({preventScroll:true});
  }
}

function showShopInspector(title,contents,itemId) {
  const inspector=$('shop-inspector');
  const body=$('shop-inspector-body');
  $('shop-inspector-title').textContent=title;
  $('shop-inspector-close').setAttribute('aria-label',itemId?'Close item details':'Close action result');
  body.setAttribute('aria-label',itemId?'Item details':`${title} result`);
  body.replaceChildren(contents);
  if (itemId) inspector.dataset.item=itemId;
  inspector.hidden=false;
  inspector.scrollTop=0;
  body.scrollTop=0;
}

function shopItemDetailsControl(itemId) {
  return [...$('shop-items').querySelectorAll('.shop-item-toggle')].find(control=>control.dataset.detailsItem===itemId);
}

function renderClubCostumePicker(available) {
  const control=$('club-costume-control');
  const picker=$('club-costume');
  const costumes=available?ownedClubCostumes():[];
  control.hidden=!costumes.length;
  if (control.hidden) {
    picker.onchange=null;
    picker.replaceChildren();
    return;
  }

  const player=state;
  const choice=clubCostumeChoice(costumes,player);
  picker.replaceChildren(
    new Option('Auto (best owned)','auto'),
    ...costumes.map(item=>new Option(item.name,item.id)),
    new Option('No costume','none')
  );
  picker.value=choice;
  picker.onchange=()=>{
    if (state!==player || state.current!=='bare' || state.trip || state.pendingFare || $('handoff').open ||
        locationPanelMode!=='venue' || !$('shop-dialog').open || !hasClubJob()) return;
    const selected=picker.value;
    if (selected!=='auto' && selected!=='none' && !ownedClubCostumes().some(item=>item.id===selected)) return;
    state.club.costumeChoice=selected;
    render();
    renderShop(shopMessage);
  };
}

function renderClubWork(button) {
  const control=$('club-role-control');
  const picker=$('club-role');
  const status=$('club-work-block');
  const player=state;
  const roles=clubRules.roles.filter(role=>ownsJob(`bare:${role.id}`));
  const selected=roles.find(role=>role.id===state.club.shiftRole)??roles[0];
  control.hidden=roles.length<2;
  picker.replaceChildren(...roles.map(role=>new Option(role.title,role.id)));
  picker.value=selected?.id??'';
  button.hidden=!selected;
  picker.onchange=()=>{
    if (state!==player || state.current!=='bare' || locationPanelMode!=='venue' ||
        !$('shop-dialog').open || locationActionBlocked()) return;
    const role=roles.find(option=>option.id===picker.value && ownsJob(`bare:${option.id}`));
    if (!role) return;
    state.club.shiftRole=role.id;
    renderClubWork(button);
  };
  const reason=selected?clubWorkBlock(selected):'';
  status.textContent=reason;
  status.hidden=!reason;
  if (!selected) {
    button.onclick=null;
    renderWeekWorkButton(button);
    return;
  }
  const job=jobById.get(`bare:${selected.id}`);
  button.dataset.item=`club-${selected.id}`;
  describeWorkButton(button,job,true);
  button.disabled=Boolean(reason) || !canWork(job);
  button.onclick=()=>{
    if (state===player && locationPanelMode==='venue' && $('shop-dialog').open && !locationActionBlocked()) {
      workClubJob(selected);
    }
  };
  renderWeekWorkButton(button,job,()=>workClubJob(selected,true));
}

function configureShopLocationActivity(showWork,workItems,office=false) {
  const button=$('shop-work');
  const shiftControl=$('office-work-role-control');
  if (shiftControl) shiftControl.hidden=true;
  updateShopLocationActivity=undefined;
  button.removeAttribute('aria-label');
  delete button.dataset.item;
  button.title='';
  button.disabled=false;
  if (showWork && state.current==='bare') {
    renderClubWork(button);
    return;
  }
  $('club-role-control').hidden=true;
  $('club-work-block').hidden=true;
  renderWorkButton(button,showWork);
  const primary=!button.hidden;
  const defaultJob=!primary && workItems.length===1?workItems[0]:null;
  const multipleOfficeShifts=office && workItems.length>1;
  button.hidden=!primary && workItems.length===0;
  updateShopLocationActivity=(selected=null)=>{
    const officeShift=multipleOfficeShifts?workItems.find(item=>item.workJob.id===officeShiftJobId):null;
    const item=selected??defaultJob??officeShift;
    const commit=item?.commit??(primary?workPrimaryJob:null);
    const job=item?.workJob??(primary?jobById.get(primaryJobs[state.current]):null);
    button.disabled=!commit || Boolean(item?.blocked) || !canWork(job);
    button.onclick=commit;
    if (job) describeWorkButton(button,job,true);
    else {
      button.textContent=locationActionLabel('Work');
      button.title=office?'Choose a shift to work.':'Select a job to work.';
      button.removeAttribute('aria-label');
    }
    if (item?.blocked) button.title=item.blocked;
    if (item) button.dataset.item=item.id;
    else delete button.dataset.item;
    renderWeekWorkButton(button,job,job?()=>workMarketJob(job,true):null);
  };
  if (multipleOfficeShifts) {
    const shiftPicker=$('office-work-role');
    shiftControl.hidden=false;
    const placeholder=new Option('Choose a shift','');
    placeholder.disabled=true;
    shiftPicker.replaceChildren(placeholder,...workItems.map(({workJob})=>new Option(workJob.title,workJob.id)));
    shiftPicker.value=workItems.some(({workJob})=>workJob.id===officeShiftJobId)?officeShiftJobId:'';
    shiftPicker.onchange=()=>{
      officeShiftJobId=shiftPicker.value;
      updateShopLocationActivity();
    };
  }
  updateShopLocationActivity();
}

function clearJobEmployerSearch() {
  const input=$('job-employer-query');
  if (input) input.value='';
}

function renderJobEmployerSearch(applications,repositoryComputer) {
  let search=$('job-employer-search');
  if (!applications) {
    if (search) search.hidden=true;
    return '';
  }
  if (!search) {
    const dialog=$('shop-dialog');
    search=document.createElement('div');
    search.id='job-employer-search';
    const label=document.createElement('label');
    label.htmlFor='job-employer-query';
    label.textContent='Search employers';
    const input=document.createElement('input');
    input.id='job-employer-query';
    input.type='search';
    input.autocomplete='off';
    input.setAttribute('aria-controls','shop-items');
    input.setAttribute('aria-describedby','job-employer-help');
    const help=document.createElement('small');
    help.id='job-employer-help';
    help.textContent='* matches any text. ? matches one character.';
    search.append(label,input,help);
    const anchor=$('shop-catalog')?$('shop-items'):dialog.querySelector('.shop-body');
    anchor.before(search);
    input.addEventListener('input',()=>{
      if (!dialog.open || search.hidden || $('handoff').open) return;
      shopFilter='All';
      clearShopInspector();
      renderShop(shopMessage);
    });
  }
  search.hidden=Boolean(repositoryComputer && repositoryJobDetailId);
  return $('job-employer-query').value.trim();
}

function renderShopFilters(filters,label,repositoryComputer=false) {
  const dialog=$('shop-dialog');
  const nav=$('shop-filters');
  const list=$('shop-filter-list');
  const jobPage=$('repository-job-page');
  const bookCategory=$('library-book-category');
  const bookCatalog=dialog.dataset.storefront==='library' && dialog.hasAttribute('data-retail');
  const bankCatalog=dialog.dataset.storefront==='bank';
  if (jobPage) jobPage.hidden=!repositoryComputer;
  if (bookCategory) bookCategory.hidden=!bookCatalog;
  nav.hidden=repositoryComputer || !label;
  dialog.classList.toggle('has-shop-filters',!nav.hidden);
  if (repositoryComputer) {
    const select=$('repository-job-employer');
    if (!select.options.length) {
      for (const {id,name} of filters) select.add(new Option(name,id));
    }
    select.value=shopFilter;
    return select;
  }
  if (!label) return null;
  const title=$('shop-filter-title');
  if (title) title.textContent=label;
  else nav.setAttribute('aria-label',label);
  if (bookCatalog && bookCategory) {
    const {options}=bookCategory;
    if (options.length!==filters.length || filters.some(({id,name},index)=>options[index].value!==id || options[index].text!==name)) {
      bookCategory.replaceChildren(...filters.map(({id,name})=>new Option(name,id)));
    }
    bookCategory.value=shopFilter;
  }
  const buttons=[...list.querySelectorAll('button')];
  const rebuild=buttons.length!==filters.length || filters.some(({id,name},index)=>
    buttons[index].dataset.filter!==id || buttons[index].textContent!==name);
  const restoreFocus=rebuild && buttons.includes(document.activeElement);
  if (rebuild) {
    list.replaceChildren(...filters.map(({id,name})=>{
      const item=document.createElement('li');
      const button=document.createElement('button');
      button.type='button';
      button.className='shop-filter';
      button.dataset.filter=id;
      button.textContent=name;
        if (bankCatalog) button.setAttribute('aria-controls',id==='Work'?'shop-items':'bank-service');
      button.addEventListener('click',()=>{
        if (locationPanelMode==='office' || isOnlineApplication(locationPanelMode)) clearJobEmployerSearch();
        if (shopFilter!==id) delete dialog.dataset.purchasedItem;
        if (activeCasinoVenue() && $('casino-service') && shopFilter!==id) {
          const finalAction=Boolean(state.ledger.finalVenueAction);
          if (finalAction) casinoReveal?.stop(true);
          resetCasinoView();
          if (!finalAction) clearShopInspector();
        }
        if (bookCatalog && shopFilter!==id) clearShopInspector();
        if (bankCatalog && shopFilter!==id && !state.ledger.finalVenueAction) clearShopInspector();
        shopFilter=id;
        if (locationPanelMode==='venue' && state.current==='uni') state.universityCategory=id;
        renderShop();
        ($('shop-catalog')??$('shop-dialog')).scrollTop=0;
      });
      item.append(button);
      return item;
    }));
  }
  let selected=null;
  for (const button of list.querySelectorAll('button')) {
    const active=button.dataset.filter===shopFilter;
    button.setAttribute('aria-pressed',String(active));
    if (active) selected=button;
  }
  if (restoreFocus) selected?.focus({preventScroll:true});
  return selected;
}

function showLocationPanel(mode) {
  if (matchWinner || state.trip || state.pendingFare || $('handoff').open) return false;
  if ((mode==='venue' || mode==='office') && workplaceProtestBlock(state.current)) return false;
  if (mode==='venue' && state.current==='employment' && $('office-tools')) mode='office';
  if (mode==='belongings' && (state.current!==state.home || !housingRules[state.home]?.rent)) return false;
  if (mode==='phone-jobs' && (state.ledger.finalVenueAction || $('match-setup').open || state.startedWeek!==state.week)) return false;
  if (isOnlineApplication(mode) && !applicationOffer(mode)) return false;
  if ((mode==='accounts' || Object.hasOwn(repositoryBankingServices,mode)) &&
      (!canUseBanking() || ((mode==='accounts' || state.current!=='library') && repositoryBankingService(mode)!==mode))) return false;
  if (mode==='office' && state.current!=='employment') return;
  if ((mode==='delivery' || mode==='phone-delivery') && deliveryBlock(mode) &&
      !(mode==='delivery' && warehouseShutdownActive && homeComputerPage(mode))) return false;
  const dialog=$('shop-dialog');
  delete dialog.dataset.purchasedItem;
  clearRepositoryApplicationReceipt();
  closeRepositoryJobOffers();
  shopPurchaseNotice=null;
  locationPanelMode=mode;
  repositoryJobDetailId='';
  clearJobEmployerSearch();
  resetCasinoView();
  if (mode==='office') {
    officeShowingEducation=false;
    officeShowHints=false;
    officeShiftJobId='';
    officeJobLevel='all';
  }
  const university=mode==='venue' && state.current==='uni';
  const bank=mode==='venue' && state.current==='bank' && $('bank-service');
  shopFilter=university?state.universityCategory:bank?bankServiceFilters[0].id:mode==='venue' && state.current==='pawn'?'Buy':'All';
  if (bank || repositoryBankingService()) resetBanking();
  if (repositoryBankingService()) {
    $('online-rent-amount').value='';
    $('repository-holdings').hidden=true;
  }
  clearShopInspector();
  const onlineTitle=dialog.classList.contains('location-window') && (state.current==='library' || canUseHomeComputerBrowser())
    ? fullName(state.current) : 'Online job applications';
  $('shop-title').textContent=mode==='belongings'?'My Belongings'
    :mode==='online'?onlineTitle:mode==='phone-jobs'?'JobSlurp'
    :(mode==='delivery' && !homeComputerPage(mode)) || mode==='phone-delivery'?'Order goods for delivery':fullName(state.current);
  renderShop();
  ($('shop-catalog')??$('shop-dialog')).scrollTop=0;
  const rail=$('shop-rail');
  if (rail) rail.scrollTop=0;
  $('shop-filters').scrollTop=0;
  if (dialog.open) syncGameMusic(dialog);
  return true;
}

function showVenueDialog(dialog) {
  if (dialog.hasAttribute('data-map-interactive')) dialog.show();
  else dialog.showModal();
  venueMusicVisits.set(dialog,{player:state,week:state.week});
  dialog.addEventListener('close',playMusicAfterVenueExit);
  syncGameMusic(dialog);
}

function openRemoteShop(mode) {
  const dialog=$('shop-dialog');
  if (state.ledger.finalVenueAction || (dialog.open && !dialog.hasAttribute('data-map-interactive')) || !showLocationPanel(mode)) return;
  if (dialog.hasAttribute('data-map-interactive')) closeBanking();
  if (!dialog.open) showVenueDialog(dialog);
  updateJobOfferControls();
}

function openShop() {
  const dialog=$('shop-dialog');
  if (matchWinner || state.trip || state.pendingFare || dialog.open || $('handoff').open) return;
  if (!showLocationPanel(state.current==='employment'?'office':'venue')) return;
  showVenueDialog(dialog);
  if (dialog.classList.contains('location-window') && state.current==='library') $('shop-catalog').scrollTop=0;
  $('shop-filters').scrollTop=0;
}

function closeShop() {
  const dialog=$('shop-dialog');
  shopPurchaseNotice=null;
  if (dialog.open) {
    clearRepositoryApplicationReceipt();
    closeRepositoryJobOffers();
    resetCasinoView();
    clearDieticianAdvice();
    if (gameMusic?.dialog===dialog) stopGameMusic();
    dialog.close();
    renderBankBranch();
  }
}

function finishVenueWeekOnExit() {
  if (!state?.ledger.finalVenueAction) return false;
  finishEarly();
  return true;
}

function deferVenueWeek(message) {
  if (state.ticks!==0 || state.startedWeekWithTime===false) return false;
  if (state.ledger.finalVenueAction) return true;
  if (!$('shop-dialog').open && !$('bank-dialog').open) return false;
  state.ledger.finalVenueAction=message || 'Used the remaining time this week.';
  return true;
}

function completeAction(message) {
  if (state.ticks===0 && state.startedWeekWithTime!==false && !deferVenueWeek(message)) {
    endWeek(message);
    keepPawnVisible(...point(state.home));
  } else {
    state.message=message;
  }
  render();
}

function clearDieticianAdvice() {
  if ($('shop-inspector')?.dataset.actionResult==='dietician') clearShopInspector();
}

function shopFeedback(message,itemId,focusAction='item') {
  completeAction(message);
  if ($('shop-dialog').open) renderShop(message,itemId,locationPanelVenue(),focusAction);
}

function renderShopPurchaseNotice() {
  const notice=$('shop-purchase-feedback');
  if (!notice) return;
  notice.hidden=!shopPurchaseNotice;
  const message=messageText(shopPurchaseNotice?.message??'');
  const quip=shopPurchaseNotice?.quip??'';
  const receipt=$('shop-purchase-message');
  if (receipt.textContent!==message) receipt.textContent=message;
  $('shop-purchase-quip').hidden=!quip;
  $('shop-purchase-quip').textContent=quip?`“${quip}”`:'';
}

function shopPurchaseFeedback(message,item,{focusAction='item',clerk=true}={}) {
  const buyer=state;
  const {week,current:venue}=buyer;
  const dialog=$('shop-dialog');
  const quip=clerk?clerkPurchaseQuip(item):'';
  const usedLastTime=buyer.ticks===0 && buyer.startedWeekWithTime!==false && !buyer.ledger.finalVenueAction;
  completeAction(usedLastTime?()=>[messageText(message),quip?`“${quip}”`:''].filter(Boolean).join(' '):'');
  if (state!==buyer || state.week!==week || matchWinner || $('handoff').open) return;
  if (!dialog.open) openShop();
  if (!dialog.open) return;

  const speak=typeof vgaTester==='undefined'?null:vgaTester?.showPurchaseQuip;
  const notice={message,quip:speak?'':quip};
  shopPurchaseNotice=notice;
  const previewable=dialog.hasAttribute('data-retail') || ['cinema','pawn'].includes(dialog.dataset.storefront) ||
    dialog.dataset.homeComputerBrowser==='delivery';
  if ($('shop-inspector')?.dataset.item!==item.id) clearShopInspector();
  renderShop('',item.id,locationPanelVenue(),focusAction);
  const details=shopItemDetailsControl(item.id);
  if (details?.getAttribute('aria-expanded')==='false') details.click();
  if (previewable) dialog.dataset.purchasedItem=item.id;
  if (quip && speak) {
    requestAnimationFrame(()=>{
      if (!dialog.open || shopPurchaseNotice!==notice || state!==buyer || state.week!==week) return;
      if (!speak(venue,quip)) {
        notice.quip=quip;
        renderShopPurchaseNotice();
      }
    });
  }
}

function showRepositoryApplicationReceipt(message) {
  const receipt=$('repository-application-receipt');
  const dialog=$('shop-dialog');
  if (!receipt || !dialog.open || !dialog.hasAttribute('data-repository-computer')) return false;
  deferVenueWeek(message);
  completeAction('');
  renderShop();
  receipt.hidden=false;
  $('shop-catalog').inert=true;
  $('repository-application-ok').focus({preventScroll:true});
  return true;
}

function clearRepositoryApplicationReceipt() {
  const receipt=$('repository-application-receipt');
  if (!receipt || receipt.hidden) return false;
  receipt.hidden=true;
  $('shop-catalog').inert=false;
  return true;
}

function dismissRepositoryApplicationReceipt() {
  if (!clearRepositoryApplicationReceipt()) return false;
  $('shop-catalog').focus({preventScroll:true});
  return true;
}

function randomSelection(items,count) {
  const available=items.slice();
  return Array.from({length:count},()=>{
    const index=Math.floor(Math.random()*available.length);
    return available.splice(index,1)[0];
  });
}

function cinemaLineup() {
  if (!state.weeklyMovies) state.weeklyMovies=randomSelection(cinema.movies,cinema.lineupSize);
  return state.weeklyMovies;
}

function movieHappiness(movie) {
  return Math.min(movie.rating-1,100-state.happiness);
}

function movieBlock(movie,price) {
  if (price>state.cash) return `Needs ${money(price)}`;
  return actionTimeBlock(movie.ticks);
}

function watchMovie(movie,id) {
  const price=marketPrice(cinema.price);
  if (state.trip || state.pendingFare || state.current!=='cinema' || !state.weeklyMovies?.includes(movie) || movieBlock(movie,price)) return;
  const happiness=movieHappiness(movie);
  playGameSound('buy');
  spendActionTime(movie.ticks,`Last week’s screening of ${movie.title}`);
  state.cash=roundCurrency(state.cash-price);
  state.happiness+=happiness;
  state.ledger.shopping=roundCurrency(state.ledger.shopping+price);
  state.ledger.movies.push(movie.title);
  state.ledger.movieHappiness+=happiness;
  shopPurchaseFeedback(()=>[`Watched ${movie.title}`,actionTimeText(movie.ticks,'Time spent: '),`Paid ${money(price)}`].filter(Boolean).join('\n'),{id,kind:'ticket'});
}

function movieCard(movie,index) {
  const id=`movie-${index}`;
  const revealValues=showStatInfo();
  const price=marketPrice(cinema.price);
  return {
    id,name:movie.title,category:movie.genre,description:movie.description,poster:movie.poster,
    text:[movie.genre,`Rated ${movie.rating}/10`,actionTimeText(movie.ticks,'Runtime: ')].filter(Boolean).join('\n'),
    timeWarning:movieBlock(movie,price)?'':actionTimeWarning(movie.ticks),
    effects:revealValues?`Happiness +${movieHappiness(movie)}`:'',
    current:revealValues?`Current happiness: ${state.happiness}/100`:'',
    offer:money(price),purchasePrice:price,action:'Watch',blocked:movieBlock(movie,price),
    commit:()=>watchMovie(movie,id)
  };
}

function belongingsGearCategory(item) {
  if (item.wearWeeks) return 'Clothing';
  if (item.category==='Transport') return 'Transport';
  if (item.category==='Books' || item.id==='dollar-colouring') return 'Books';
  if (['Entertainment','Video games'].includes(item.category) || item.id==='giant-teddy') return 'Entertainment';
  return 'Equipment';
}

function cbcDeskCards() {
  if (!cbcDeskAvailable()) return [];
  const player=state;
  const {week}=player;
  const correction=cbcCorrectionCase();
  const rivals=cbcRivalTargets();
  const makeCard=(id,name,action,description,cbcTarget)=>{
    const ticks=cbcDeskTicks[id];
    const itemId=`cbc-${id}`;
    const time=id==='rival'?'':id==='correction'?` · ${format(ticks)}`:actionTimeText(ticks,' · ');
    const actionLabel=id==='rival'?`${action} about another player`:action+time;
    return {id:itemId,name,action:action+time,actionLabel,category:'Press Desk',
      description,cbcTarget,blocked:cbcActionBlock(id),commit:targetId=>{
        const dialog=$('shop-dialog');
        if (!dialog.open || locationPanelMode!=='venue' || state!==player || state.week!==week) return;
        const result=runCbcAction(id,targetId);
        if (!result) return;
        const {message,speech}=result;
        locationActionFeedback(message,'cbc',name,{
          timeSpent:id==='rival'?undefined:ticks,itemId,details:speech && speech!==message?[speech]:[]
        });
        if (!speech || typeof vgaTester==='undefined') return;
        requestAnimationFrame(()=>{
          if (dialog.open && state===player && state.week===week && locationPanelMode==='venue') {
            vgaTester?.showPurchaseQuip('news',speech);
          }
        });
      }};
  };
  const cards=[makeCard('tip','Sell a Tip About Your Employer',`Sell Tip ${money(cbcTipPayout)}`,
    'A tip about your current employer can lead to a scandal or street protest. Senior employees are more likely to make the news. A false tip can mark your work record, and your employer might fire you.')];
  if (correction) cards.push(makeCard('correction','Demand a Correction','Demand correction',
    `CBC could shorten coverage of ${fullName(correction.venue)} or make it last longer.`));
  cards.push(makeCard('sob','Sell Sob Story',`Sell Story ${money(cbcHardshipPayout())}`,
    'Low Health or recent hardship can raise the payout. CBC will name you in your next week’s news notice.'));
  if (rivals.length) cards.push(makeCard('rival','Sell a Story About Another Player','Sell Story',
    'CBC drops tips if other news takes priority. Tips from more players make it more likely CBC will confirm the story. A confirmed story can cost the other player their job. If CBC retracts it, the other player may receive compensation.',
    {label:'Player',options:rivals,allowEmpty:true}));
  return cards;
}

function listedShopItems(venue,doctorOffer) {
  if (venue==='pawn') return pawnShopCards(shopFilter);
  const work=hiredJobCards(state.current);
  if (canOfferLease(venue)) {
    const {rent,surcharge,price,moveWeek,rentDueWeek,blocked}=leaseOffer(venue);
    const reserved=state.pendingLease?.home===venue?state.pendingLease:null;
    const terms=reserved?[
      `You prepaid the first four weeks. Your belongings will move with you in Week ${reserved.moveWeek}.`,
      `Your next rent payment is ${money(reserved.rent)}, due in Week ${reserved.rentDueWeek}.`,
    ]:[
      `Move in at the start of Week ${moveWeek}. Your belongings move with you.`,
      `Pay ${money(price)} upfront. Rent is ${money(rent)} every four weeks, next due in Week ${rentDueWeek}.`,
      surcharge?`The upfront payment includes a ${money(surcharge)} prior-eviction surcharge.`:'',
    ];
    terms.push(`Includes a basic fridge with room for ${foodWeeksLabel(apartmentFridge.capacity)}.`);
    const id=`rent-${venue}`;
    const detailsLabel=$('shop-dialog').dataset.locationScenery===venue?'Rental terms':null;
    return [{id,name:fullName(venue),detailsLabel,category:'Housing',
      text:terms.filter(Boolean).join('\n'),
      rowDetail:reserved?'First four weeks prepaid':`Move in Week ${moveWeek} · ${money(price)} upfront`,
      action:'Rent Unit',blocked,commit:()=>{
        const message=rentHome(venue);
        if (message) shopFeedback(message,id);
      }}];
  }
  if (venue==='news') return [...cbcDeskCards(),...work];
  if (venue==='cinema') return [...cinemaLineup().map(movieCard),...availableCatalog(venue).map(item=>catalogCard(venue,item)),...work];
  if (venue==='uni') {
    const courses=universityCourses.map(courseCard);
    return [...courses,...work];
  }
  if (venue==='bare') return [];
  if (doctorOffer) return [doctorVisitCard(doctorOffer),...($('shop-inspector')?[dieticianCard()]:[]),...work];
  if (venue==='supplies') {
    const grouped=locationPanelMode==='belongings';
    const supplies=state.stock.map(entry=>({
      id:entry.item.id,name:entry.item.name,category:'Food',
      text:foodCoverage(entry.item,entry.weeks),
      effects:foodEffects(entry.item),
      storage:usesPantry(entry.item)?`${pantryStorageStatus()}. Uses no fridge or freezer space.`:'',
      current:currentItemStats(entry.item),
      action:'Eat one meal',commit:()=>prepareStock(entry),discard:()=>discardStock(entry)
    }));
    const appliances=Object.values(state.appliances);
    const fridge=usableAppliance('fridge');
    if (fridge===apartmentFridge) appliances.push(fridge);
    const equipment=appliances.map(item=>({
      id:item.id,name:item.name,category:grouped?'Appliances':'Equipment',
      text:[grouped || item===apartmentFridge?item.description:'',applianceDetails(item),hasHousingPower()?'':'No power at West End Park.'].filter(Boolean).join('\n')
    }));
    equipment.push(...Object.entries(state.installedApplianceRepairs??{}).map(([key,incident])=>
      installedApplianceRepairCard(key,incident,grouped?'Appliances':'Equipment')));
    equipment.push(...packageSpareCards(grouped));
    if (state.phone) equipment.push({
      id:state.phone.item.id,name:state.phone.item.name,category:grouped?'Phone':'Equipment',
      text:state.phone.item.offline?'View stats offline.':state.phone.item.smart
        ?smartPhoneServiceBlock({allowPark:true}) || 'JobSlurp, food delivery, and rideshare.'
        :phoneServiceBlock() || 'Order goods and get job alerts.'
    });
    const owned=Object.values(shopCatalog).flat().filter(item=>item.kind==='gear' && state.gear.has(item.id)).map(item=>{
      if (item.scooterBreakChance) return ownedScooterCard(item,grouped?'Transport':'Equipment');
      const text=[item.description??'Owned'];
      if (item.stackable) text.push(gearCopiesText(state,item));
      if (item.wearWeeks) text.push(workClothesStatus(item));
      if (state.bikeFleet?.item===item) text.push(`${state.bikeFleet.remaining}/${item.bikeUnits} bikes working.`);
      if (item.use==='treadmill') {
        if (showStatInfo()) text.push('Health +4 per use.');
      }
      if (item.use==='computer-game' && showStatInfo()) text.push(`Happiness ${signed(item.happiness)} per use.`);
      return {
        id:item.id,name:item.name,category:grouped?belongingsGearCategory(item):'Equipment',text:text.join(' '),
        action:item.use==='treadmill'?'Use'+actionTimeText(4,' · '):'Play'+actionTimeText(0,' · '),
        shortAction:item.use==='treadmill'?'Use':'Play',
        timeWarning:item.use==='treadmill' && !gearUseBlock(item)?actionTimeWarning(4):'',
        blocked:item.use?gearUseBlock(item):'',
        commit:item.use?()=>useHomeGear(item):null
      };
    });
    const wardrobe=wardrobeCards();
    if (!grouped) return [...supplies,...equipment,...owned,...wardrobe,...packageStatusCards(),...work];
    const books=shopCatalog.library.filter(item=>state.studied.has(item.subject)).map(item=>({
      id:item.id,name:item.name,category:'Books',text:`Study book for ${item.subject}.`,
    }));
    const transport=[
      state.demoBike && {id:'demo-bike',name:'Bike',category:'Transport'},
      state.demoScooter && ownedScooterCard(demoScooterModel,'Transport'),
    ].filter(Boolean);
    return [...supplies,...equipment,...owned,...books,...wardrobe.map(card=>({...card,category:'Clothing'})),...transport,...packageStatusCards()];
  }
  return [...availableCatalog(venue).map(item=>catalogCard(venue,item)),...work];
}

function signed(value) {
  return value>0?`+${value}`:String(value);
}

function foodEffects(item) {
  if (item.kind==='meal' || isGrocery(item)) return mealHealthPreview(item);
  if (!showStatInfo()) return '';
  const impact=healthChange(state.health,itemHealthAfterUse(item));
  return `${impact}\nHappiness ${signed(item.happiness??0)}`;
}

function currentItemStats(item) {
  if (!showStatInfo()) return '';
  if (['meal','cold','pantry','treat'].includes(item.kind)) {
    return `Current Health: ${formatHealth(state.health)}\nCurrent happiness: ${state.happiness}/100`;
  }
  if (item.kind==='vitamin') return `Current Health: ${formatHealth(state.health)}`;
  return item.happiness ? `Current happiness: ${state.happiness}/100` : '';
}

function applianceDetails(item) {
  const capacity=item.slot==='freezer'?`Adds room for ${foodWeeksLabel(item.capacity)}.`
    :item.slot==='fridge'?`Holds ${foodWeeksLabel(item.capacity)}.`:'';

  const reliability=showStatInfo()?`${Math.round((item.breakChance??0)*100)}% weekly break chance`:'';
  const autoEat=item.slot==='microwave' || item.slot==='stove'
    ? (showStatInfo()?'Auto Eat gives +1 Health per meal with a working stove or microwave. The bonus applies once per meal.':'Used by Auto Eat.')
    : '';
  return [capacity,autoEat,reliability].filter(Boolean).join('\n');
}

function catalogCard(venue,item,channel=null) {
  const shipment=channel?deliveryQuote(item,channel):null;
  const price=shipment?.price??catalogPrice(item);
  const {kind}=item;
  const revealValues=showStatInfo();
  const description=[item.description,revealValues?item.effectNote:null].filter(Boolean).join(' ');
  const effects=[];
  const storageNotes=[];
  const details=[];
  if (shipment) details.push(`Sold by ${fullName(venue)}.`);
  if (item.wearWeeks) {
    details.push(`${item.wearWeeks} weeks of wear per outfit. Only your best outfit wears down each week.`);
    details.push(workClothesStatus(item));
  }
  if (item.stackable && gearCopyCount(state,item)) details.push(gearCopiesText(state,item));
  const restaurant=isRestaurantFood(venue,item);
  const grocery=isGrocery(item);
  const meal=kind==='meal';
  const weeks=item.foodWeeks??1;
  const canOfferLeftovers=restaurant && meal && advancedFoodModeEnabled();
  if (meal || grocery || kind==='treat') effects.push(foodEffects(item));
  if (item.extraMeal) effects.push('Cannabis: 2 meals needed this week.');
  if (grocery) {
    if (usesPantry(item)) storageNotes.push(pantryStorageStatus(item.bulkPantry?weeks:undefined));
    else storageNotes.push(foodStorageStatus(),foodStorageWarning(weeks));
  }
  if (canOfferLeftovers) storageNotes.push(foodStorageStatus(),foodStorageWarning(1));
  if (revealValues && kind==='treat' && item.nextWeekTicks) {
    effects.push(actionTimeText(item.nextWeekTicks,'Next week −','.') || 'Costs time next week.');
  }
  if (revealValues && kind==='vitamin') {
    effects.push(healthChange(state.health,clampHealth(state.health+item.relief)));
  }
  if (kind==='appliance') {
    details.push(applianceDetails(item));
    if (revealValues && item.happiness) effects.push(`Happiness ${signed(item.happiness)} on first purchase.`);
  }
  if (kind==='phone') {
    details.push(item.smart?'Order food, book rides, and apply for jobs with JobSlurp.':'Order goods and get optional alerts for better-paying jobs you qualify for.');
    details.push(state.phone && !state.phone.item.offline?'Upgrading keeps your current plan.':`First ${phoneRules.planWeeks} weeks included. Renews every ${phoneRules.planWeeks} weeks at the current plan price of ${money(marketPrice(phoneRules.planCost))}.`);
    details.push(item.batteryWeeks?`Replace the battery every ${item.batteryWeeks} weeks. Current replacement price ${money(marketPrice(phoneRules.batteryCost))}.`:'Reliable battery.');
  }
  if (item.fixedPrice) details.push('Fixed price.');
  if (revealValues && kind==='gear' && item.happiness) effects.push(`Happiness ${signed(item.happiness)}${item.use?' when used':''}`);
  if (item.use==='computer-game') details.push('Needs a computer to play at home.');
  if (item.use==='treadmill') details.push('Use at home once per week.');
  if (revealValues && item.bikeBreakChance) effects.push(`${Math.round(item.bikeBreakChance*100)}% weekly break chance when ridden.`);
  if (item.scooterBreakChance) {
    details.push(`Repair at home for ${money(scooterRepair.cost)}${actionTimeText(scooterRepair.ticks,' and ')}.`);
    if (revealValues) {
      effects.push(`${Math.round(item.scooterBreakChance*100)}% breakdown chance after each week ridden.`);
      if (item.scooterInjury) effects.push(`Health −${item.scooterInjury} pts on breakdown.`);
    }
  }
  if (item.costumeBonus) effects.push(costumeEffect(item));
  if (kind==='lotto') {
    const jackpot=lottoPrizes.at(-1);
    details.push(`Prizes ${money(lottoPrizes[0].prize)}–${money(jackpot.prize)}. One draw per pack at the start of your next week.`);
    if (revealValues) {
      const wins=lottoPrizes.reduce((total,tier)=>total+tier.rolls,0);
      const profits=lottoPrizes.filter(tier=>tier.prize>price).reduce((total,tier)=>total+tier.rolls,0);
      const odds=rolls=>`${(rolls*100/lottoRolls).toLocaleString('en-CA')}%`;
      effects.push(`${odds(wins)} any prize`,`${odds(profits)} finish ahead`,`${odds(jackpot.rolls)} jackpot`);
    }
  }
  if (kind==='book') {
    details.push(`Saves ${actionTimeText(courseRules.bookDiscountTicks) || 'study time'} on each remaining ${item.subject} course level at Bovine University.`);
    if (revealValues) effects.push(`Happiness ${signed(item.happiness??0)}.`);
  }
  const study=kind==='book'?studyTime(courseRules.bookTicks):null;
  if (study) details.push(actionTimeText(study.ticks,'Study takes ','.'),studyBoostNote(study.minutes));
  if (item.caffeine) details.push(coffeeStudyDescription());
  const ticks=study?.ticks??item.dineInTicks??0;
  const blocked=workplaceProtestBlock(venue) ||
    (channel?packagePurchaseBlock(channel,price):purchaseBlock(item,price,ticks));
  let offer=money(price)+(ticks?actionTimeText(ticks,' · '):'');
  if (shipment) {
    offer=isPhonePackageOrder(channel)
      ? `${money(price)} total · ${money(shipment.itemPrice)} online price · ${money(shipment.fee)} shipping`
      : `${money(price)} total · includes ${money(shipment.fee)} delivery`;
  }
  const coverage=meal || grocery || kind==='treat'?foodCoverage(item):'';
  const text=[details.filter(Boolean).join('\n'),coverage].filter(Boolean).join(kind==='treat'?'\n\n':'\n');
  const player=state;
  const week=state.week;
  const action=channel?'Order for next week':item.dineInTicks && kind==='treat'?'Drink now':meal || restaurant || item.dineInTicks?'Eat now':'Buy';
  return {
    id:item.id,name:item.name,category:item.category,description,text,
    effects:effects.filter(Boolean).join('\n'),storage:storageNotes.filter(Boolean).join('\n'),
    current:currentItemStats(item),action,offer,purchasePrice:price,blocked,
    timeWarning:ticks && !blocked?actionTimeWarning(ticks):'',
    commit:()=>{
      if (state!==player || state.week!==week) return;
      if (!channel) buyCatalogItem(venue,item);
      else orderPackage(channel,venue,item);
    },
    storeLeftovers:canOfferLeftovers?()=>{
      if (state===player && state.week===week) buyCatalogItem(venue,item,1,item.name,{storeLeftovers:true});
    }:null
  };
}

function courseCard(course) {
  const player=state;
  const week=player.week;
  const {ticks,minutes,studied,price,blocked,progress}=courseOffer(course);
  const completed=progress===course.levels;
  const missing=missingCoursePrerequisites(course);
  const status=completed?'complete':missing.length?'locked':progress?'progress':'available';
  const hasBook=shopCatalog.library.some(book=>book.subject===course.subject);
  const savings=actionTimeText(courseRules.bookDiscountTicks) || 'study time';
  const bookNote=completed?'':studied
    ? `Matching book saves ${savings} on each remaining level.`
    : hasBook?`A matching book from the Repository saves ${savings} per level.`:'';
  const tuition=progress?'Tuition paid':`${money(price)} tuition`;
  const studyDuration=actionTimeText(ticks);
  const level=`${progress}/${course.levels}`;
  const successors=universityCourses.filter(next=>next.prerequisites.includes(course.subject)).map(next=>next.subject);
  return {
    id:course.id,name:course.subject,category:educationTracks[course.track],course,status,completedCourse:completed,
    description:`${educationTracks[course.track]}\n${completed?'Completed':`${level} levels complete`}`,
    prerequisiteText:course.prerequisites.length?`Requires ${course.prerequisites.join(' and ')}`:'No prerequisites',
    text:successors.length?`Leads to ${successors.join(', ')}`:'',
    note:[bookNote,completed?'':studyBoostNote(minutes)].filter(Boolean).join('\n'),
    courseProgress:status==='progress'?level:'',
    ...(completed?{}:{
      timeWarning:blocked?'':actionTimeWarning(ticks), action:`Study level ${progress+1}`, blocked,
      shortAction:'Study', actionLabel:[`Study ${course.subject}, level ${progress+1}`,tuition,studyDuration].filter(Boolean).join(' · '),
      actionDetail:[tuition,`Next level ${progress+1}`,studyDuration].filter(Boolean).join('\n'),
      commit:()=>studyCourseLevel(course,player,week)
    })
  };
}

function courseTreeDepth(course,depths) {
  if (!depths.has(course.subject)) {
    const parents=course.prerequisites.map(subject=>universityCourseBySubject.get(subject));
    depths.set(course.subject,Math.max(0,...parents.map(parent=>1+courseTreeDepth(parent,depths))));
  }
  return depths.get(course.subject);
}

function highlightUniversityPrerequisites(course) {
  const prerequisites=new Set();
  function visit(subject) {
    const parent=universityCourseBySubject.get(subject);
    if (prerequisites.has(parent.id)) return;
    prerequisites.add(parent.id);
    parent.prerequisites.forEach(visit);
  }
  course?.prerequisites.forEach(visit);
  for (const row of $('shop-items').querySelectorAll('.university-course')) {
    row.toggleAttribute('data-prerequisite',prerequisites.has(row.dataset.courseId));
  }
  const tree=$('shop-items').querySelector('.university-tree');
  tree?.toggleAttribute('data-prerequisite-path',prerequisites.size>0);
  for (const edge of tree?.querySelectorAll('.university-tree-edge')??[]) {
    const {fromCourse,toCourse}=edge.dataset;
    edge.toggleAttribute('data-prerequisite-path',prerequisites.has(fromCourse) &&
      (course.id===toCourse || prerequisites.has(toCourse)));
  }
}

function universityPrerequisiteDetails(course) {
  const player=state;
  const week=player.week;
  const section=document.createElement('section');
  const list=document.createElement('ul');
  section.className='university-prerequisite-details';
  section.append(officeRecordText('h4','Prerequisites'),list);
  for (const subject of course.prerequisites) {
    const parent=universityCourseBySubject.get(subject);
    const {ticks,price,blocked,progress}=courseOffer(parent);
    const entry=document.createElement('li');
    const info=document.createElement('div');
    info.className='university-prerequisite-course';
    const link=officeRecordText('button',subject);
    link.type='button';
    link.className='university-tree-link';
    link.dataset.prerequisiteCourse=parent.id;
    link.addEventListener('click',()=>{
      if (!shopItemDetailsControl(parent.id)) {
        shopFilter=educationTracks[parent.track];
        state.universityCategory=shopFilter;
        clearShopInspector();
        renderShop();
      }
      const control=shopItemDetailsControl(parent.id);
      control?.focus();
      control?.click();
    });
    const completed=player.completedCourses.has(subject);
    const status=completed?'Completed':progress?`${progress}/${parent.levels} levels`:'Needed';
    const progressLabel=officeRecordText('span',status);
    if (blocked && !completed) progressLabel.title=blocked;
    info.append(link,progressLabel);
    entry.append(info);
    if (!blocked) {
      const study=officeRecordText('button','Study');
      study.type='button';
      study.className='action university-prerequisite-study';
      study.dataset.prerequisiteStudy=parent.id;
      const tuition=progress?'Tuition paid':`${money(price)} tuition`;
      study.title=[`Study ${subject}, level ${progress+1}`,tuition,actionTimeText(ticks),
        actionTimeWarning(ticks)].filter(Boolean).join(' · ');
      study.setAttribute('aria-label',study.title);
      study.addEventListener('click',()=>studyCourseLevel(parent,player,week,{prerequisite:true}));
      entry.append(study);
    }
    list.append(entry);
  }
  return section;
}

let universityTreeObserver;

function universityTreeToggle(tree,cards) {
  const layer=document.createElement('div');
  layer.id='university-tree-links';
  layer.className='university-tree-links';
  layer.setAttribute('aria-hidden','true');
  const rows=new Map([...tree.querySelectorAll('.university-course')].map(row=>[row.dataset.courseId,row]));
  const links=cards.flatMap(({course})=>course.prerequisites.flatMap(subject=>{
    const parent=universityCourseBySubject.get(subject);
    const from=rows.get(parent.id);
    if (!from) return [];
    const edge=document.createElement('span');
    edge.className='university-tree-edge';
    edge.dataset.fromCourse=parent.id;
    edge.dataset.toCourse=course.id;
    layer.append(edge);
    return [{edge,from,to:rows.get(course.id)}];
  }));
  tree.prepend(layer);
  tree.style.setProperty('--university-tree-gutter',`${10+links.length*3}px`);
  function layoutLinks() {
    if (layer.hidden || !tree.isConnected) return;
    const origin=tree.getBoundingClientRect();
    for (const [index,{edge,from,to}] of links.entries()) {
      const start=from.getBoundingClientRect();
      const end=to.getBoundingClientRect();
      const left=4+index*3;
      Object.assign(edge.style,{
        left:`${left}px`,
        width:`${end.left-origin.left-left}px`,
        top:`${start.top+start.height/2-origin.top}px`,
        height:`${end.top+end.height/2-start.top-start.height/2}px`
      });
    }
  }
  if (typeof ResizeObserver!=='undefined') {
    universityTreeObserver=new ResizeObserver(layoutLinks);
    universityTreeObserver.observe(tree);
  }
  const toggle=document.createElement('button');
  toggle.className='university-tree-link';
  toggle.type='button';
  toggle.setAttribute('aria-controls',layer.id);
  function update() {
    const visible=Boolean(state.universityTreeVisible);
    tree.toggleAttribute('data-show-connectors',visible);
    layer.hidden=!visible;
    toggle.textContent=visible?'Hide education tree':'Show education tree';
    toggle.setAttribute('aria-expanded',String(visible));
    layoutLinks();
  }
  toggle.addEventListener('click',()=>{
    if (!tree.isConnected) return;
    state.universityTreeVisible=!state.universityTreeVisible;
    update();
  });
  update();
  if (!layer.hidden) requestAnimationFrame(layoutLinks);
  return toggle;
}

function universityCourseGroup(title,cards,compact) {
  const group=document.createElement('section');
  group.className='university-track';
  const heading=officeRecordText('h3',title);
  heading.className='university-track-title';
  const list=document.createElement('div');
  list.className='university-stage-cards';
  list.append(...cards.map((card,index)=>renderShopItem(card,index,compact)));
  group.append(heading,list);
  return group;
}

function universityTrackTree(track,cards,compact) {
  const stageNames=['Start here','Build on the basics','Advanced courses'];
  const trackGroup=document.createElement('section');
  trackGroup.className='university-track';
  const title=officeRecordText('h3',track);
  title.className='university-track-title';
  const tree=document.createElement('div');
  tree.className='university-tree';
  const stages=new Map();
  const depths=new Map();
  for (const card of cards) {
    const depth=courseTreeDepth(card.course,depths);
    if (!stages.has(depth)) stages.set(depth,[]);
    stages.get(depth).push(card);
  }
  for (const [depth,stageCards] of [...stages.entries()].sort(([a],[b])=>a-b)) {
    const stage=document.createElement('section');
    stage.className='university-tree-stage';
    const title=officeRecordText('h4',stageNames[Math.min(depth,stageNames.length-1)]);
    title.className='university-stage-title';
    const grid=document.createElement('div');
    grid.className='university-stage-cards';
    grid.append(...stageCards.map((card,index)=>renderShopItem(card,index,compact)));
    stage.append(title,grid);
    tree.append(stage);
  }
  const header=document.createElement('div');
  header.className='university-track-header';
  header.append(title);
  if (compact) header.append(universityTreeToggle(tree,cards));
  trackGroup.append(header,tree);
  return trackGroup;
}

function universityPlanContents(job,cards,compact) {
  const plan=universityJobPlan(job);
  const byId=new Map(cards.map(card=>[card.id,card]));
  const group=(title,courses)=>universityCourseGroup(title,courses.map(course=>byId.get(course.id)),compact);
  const player=state;
  const week=player.week;
  const summary=document.createElement('section');
  summary.className='university-plan-summary';
  const header=document.createElement('div');
  header.className='university-plan-header';
  const jobHeading=document.createElement('div');
  const planTitle=plan.educationRequired?'Education for':'Career plan for';
  jobHeading.append(officeRecordText('h3',`${planTitle} ${job.title}`),officeRecordText('p',fullName(job.venue)));
  const clear=document.createElement('button');
  clear.type='button';
  clear.className='action cancel university-plan-clear';
  clear.textContent='Clear career plan';
  clear.addEventListener('click',()=>{
    if (!activeUniversitySession(player,week) || player.universityJobId!==job.id) return;
    delete player.universityJobId;
    player.universityCategory=Object.values(educationTracks)[0];
    shopFilter=player.universityCategory;
    renderShop();
    ($('shop-catalog')??$('shop-dialog')).scrollTop=0;
    $('shop-filters').querySelector('[aria-pressed="true"]')?.focus({preventScroll:true});
  });
  header.append(jobHeading,clear);
  summary.append(header);
  if (!plan.educationRequired) summary.append(officeRecordText('p','No education required.'));
  else if (plan.educationMet) summary.append(officeRecordText('p','Education requirements met. Applications and hiring are handled separately.'));
  const degreeMessage=job.requires?.degree
    ?player.completedCourses.size>=courseRules.degreeCredits?'University degree earned.'
      :plan.degreeCovered?'Completing these courses will satisfy the degree requirement.'
        :`The degree also needs ${plan.degreeNeeded} more ${plan.degreeNeeded===1?'course':'courses'} from any track.`
    :'';
  if (degreeMessage) summary.append(officeRecordText('p',degreeMessage));
  if (plan.educationRequired) {
    const totalTicks=plan.estimateCourses.reduce((total,course)=>total+
      (course.levels-(player.courseProgress.get(course.id)??0))*universityLevelTicks(course,player.studied.has(course.subject)),0);
    const tuition=plan.estimateCourses.reduce((total,course)=>total+courseOffer(course).price,0);
    const studyTime=plan.estimateCourses.length && actionTimeText(totalTicks,'Estimated study time remaining: ');
    const cost=officeRecordText('p','');
    cost.append(officeRecordText('strong','Tuition Costs: '),money(tuition));
    summary.append(cost);
    if (studyTime) summary.append(officeRecordText('p',studyTime),
      officeRecordText('p','Uses current tuition and study settings, plus matching books already studied. Caffeine, travel and work time are separate.'));
  }
  if (plan.requiredExperience!==null) {
    const progress=officeRecordText('p','');
    progress.append(officeRecordText('strong','Required Experience: '),`${plan.requiredExperience}%`);
    const help=document.createElement('details');
    help.className='university-experience-help';
    const explanation=plan.pooledExperience
      ?'Jobs build experience based on the work you do. Lead and management jobs build Management experience faster. Experience stays with you when you change jobs.'
      :'Recent work counts more than older work. Eligible work in related jobs earns partial credit. Working elsewhere can push older shifts back and lower your progress.';
    help.append(officeRecordText('summary','How experience counts'),officeRecordText('p',explanation));
    if (plan.experience.length>1) help.append(officeRecordText('p','Overall progress shows the lowest of your required experience percentages.'));
    summary.append(progress,officeRecordText('h4','Experience:'),...plan.experience.map(line=>officeRecordText('p',line)),help);
  }
  const content=[summary];
  if (plan.required.length) {
    content.push(universityCourseGroup('Required courses and prerequisites',plan.required.map(({course,prerequisite})=>({
      ...byId.get(course.id),planRole:prerequisite?'Prerequisite':'Required for this job'
    })),compact));
  }
  for (const {label,needed,recommended} of plan.electives) {
    const heading=`Choose ${needed} more ${label} ${needed===1?'course':'courses'}`;
    const electiveGroup=group(heading,recommended);
    electiveGroup.querySelector('.university-track-title').after(officeRecordText('p','Suggested courses. Other courses in this track also count.'));
    content.push(electiveGroup);
  }
  if (plan.degreeRecommended.length) {
    const degreeGroup=group('Suggested degree electives',plan.degreeRecommended);
    degreeGroup.querySelector('.university-track-title').after(officeRecordText('p','Courses from any track count.'));
    content.push(degreeGroup);
  }
  return content;
}

function renderUniversityCatalog(cards,compact,job,view) {
  const courseCards=cards.filter(card=>card.course);
  const otherCards=cards.filter(card=>!card.course);
  let content=[];
  if (job && view===universityPlanCategory) content=universityPlanContents(job,courseCards,compact);
  else if (courseCards.length) {
    if ([universityProgressCategory,universityCompletedCategory].includes(view)) {
      content=[universityCourseGroup(view,courseCards,compact)];
    } else {
      content=[universityTrackTree(view,courseCards,compact)];
    }
  }
  $('shop-items').replaceChildren(...content,...otherCards.map((card,index)=>renderShopItem(card,index,compact)));
}

function officeRecordText(tag,text) {
  const element=document.createElement(tag);
  element.textContent=text;
  return element;
}

function jobRequirementDetails(sections) {
  const requirements=document.createElement('div');
  requirements.className='job-requirements';
  for (const {title,lines} of sections) {
    const section=document.createElement('section');
    section.append(officeRecordText('h4',`${title}:`),...lines.map(line=>officeRecordText('p',line)));
    requirements.append(section);
  }
  return requirements;
}

function appendJobRefusalDetails(result,refusal) {
  if (!refusal) return;
  if (refusal.summary) {
    result.append(...refusal.summary.split('\n').map(line=>officeRecordText('p',line)));
  }
  if (refusal.requirements?.length) result.append(jobRequirementDetails(refusal.requirements));
  if (refusal.detail || refusal.offerOutcome) result.append(officeRecordText('p',refusal.detail || refusal.offerOutcome));
}

function officeRecordLines(lines,emptyText) {
  if (!lines.length) return officeRecordText('p',emptyText);
  const list=document.createElement('ul');
  list.append(...lines.map(line=>officeRecordText('li',line)));
  return list;
}

function renderOfficeEducation(record) {
  const completed=[];
  const inProgress=[];
  for (const {id,subject,levels} of universityCourses) {
    if (state.completedCourses.has(subject)) completed.push(`${subject} · ${levels}/${levels} levels`);
    else {
      const progress=state.courseProgress.get(id);
      if (progress>0) inProgress.push(`${subject} · ${progress}/${levels} levels`);
    }
  }
  const credits=state.completedCourses.size;
  const degree=credits>=courseRules.degreeCredits?`Degree earned · ${credits} courses completed`
    :`Degree progress · ${credits}/${courseRules.degreeCredits} courses`;
  record.replaceChildren(
    officeRecordText('h3','My Education'),officeRecordText('p',degree),
    officeRecordText('h4','Completed Courses'),officeRecordLines(completed,'No completed courses yet.'),
    officeRecordText('h4','Courses in Progress'),officeRecordLines(inProgress,'No courses in progress.')
  );
}

function selectOfficeView(education) {
  if (officeShowingEducation===education) return;
  officeShowingEducation=education;
  clearShopInspector();
  renderShop();
  $('shop-catalog').scrollTop=0;
}

function renderOfficeViews(office,education) {
  const tools=$('office-tools');
  if (!tools) return;
  const jobsRecord=$('office-record');
  const educationRecord=$('office-education-record');
  const levels=$('office-job-tier');
  tools.hidden=jobsRecord.hidden=!office;
  levels.hidden=!office || education;
  educationRecord.hidden=!education;
  if (!education) educationRecord.replaceChildren();
  if (!office) {
    jobsRecord.replaceChildren();
    return;
  }
  const jobsButton=$('office-jobs');
  const educationButton=$('office-education');
  const hints=$('office-hints');
  jobsButton.setAttribute('aria-pressed',String(!education));
  educationButton.setAttribute('aria-pressed',String(education));
  jobsButton.onclick=()=>selectOfficeView(false);
  educationButton.onclick=()=>selectOfficeView(true);
  $('office-hint-control').hidden=education;
  if (levels.options.length===1) {
    for (const {id,name} of officeJobLevels) levels.add(new Option(name,id));
  }
  levels.value=officeJobLevel;
  levels.onchange=()=>{
    officeJobLevel=levels.value;
    clearShopInspector();
    renderShop();
    $('shop-catalog').scrollTop=0;
  };
  hints.checked=officeShowHints;
  hints.onchange=()=>{
    officeShowHints=hints.checked;
    renderShop();
  };
  const jobs=allJobs.filter(job=>ownsJob(job.id)).map(job=>`${job.title} · ${fullName(job.venue)} · ${hourlyWage(job)} base`);
  jobsRecord.replaceChildren(officeRecordText('h3',jobs.length===1?'Current Job':'Current Jobs'),officeRecordLines(jobs,'Unemployed.'));
  if (education) renderOfficeEducation(educationRecord);
}

const industrialWorkplaces=new Set(['leaky','box-factory','cracker-factory','hernias-lumber','warehouse']);

function industrialWorkplaceContext(venue,hasJobCards) {
  if (venue==='warehouse' && warehouseShutdownActive) return warehouseJobClosed;
  if (hasJobCards) return 'Select a job to see its pay and work a shift.';
  const primaryJob=jobById.get(primaryJobs[venue]);
  if (primaryJob && ownsJob(primaryJob.id)) return `Use Work to start your ${primaryJob.title} shift.`;
  return 'Visit the Employment Office to apply for jobs here.';
}

function renderShop(message='',itemId=null,venue=locationPanelVenue(),focusAction='item') {
  universityTreeObserver?.disconnect();
  universityTreeObserver=null;
  shopMessage=message;
  const dialog=$('shop-dialog');
  const focusedPlanButton=document.activeElement?.dataset.educationPlan;
  const focusedWatchButton=document.activeElement?.dataset.watchOpening;
  const compact=Boolean($('shop-rail'));
  const atVenue=locationPanelMode==='venue';
  const officeMode=locationPanelMode==='office';
  const office=officeMode && venue==='employment' && Boolean($('office-tools'));
  const officeEducation=office && officeShowingEducation;
  const belongings=locationPanelMode==='belongings';
  const useVenueTools=atVenue || belongings;
  const locationWindow=dialog.classList.contains('location-window');
  const retail=locationWindow && atVenue && venue!=='cinema' && Object.hasOwn(shopCatalog,venue);
  const workplace=locationWindow && atVenue && industrialWorkplaces.has(venue);
  const atCasino=locationWindow && atVenue && venue==='casino';
  const atBank=locationWindow && atVenue && venue==='bank' && state.current==='bank' && Boolean($('bank-service'));
  const atNews=locationWindow && atVenue && venue==='news';
  const atPawn=atVenue && venue==='pawn';
  const onlineBanking=repositoryBankingService();
  const libraryJobs=locationPanelMode==='online' && state.current==='library';
  const homePage=homeComputerPage();
  const homeDelivery=homePage==='delivery';
  const repositoryComputer=locationWindow && (libraryJobs || homePage==='online');
  const browserComputer=libraryJobs || Boolean(homePage || onlineBanking);
  const libraryComputer=state.current==='library' && browserComputer;
  const atApartment=locationWindow && state.current===state.home && Boolean(housingRules[state.home]?.rent);
  const hasVenueTools=useVenueTools && !atApartment;
  const address=$('repository-browser-address');
  if (address) {
    address.hidden=!browserComputer;
    if (browserComputer) address.querySelector('.repository-address-value').textContent=onlineBanking
      ? `https://trustydollars.example/${repositoryBankingServices[onlineBanking].path}`
      : homeDelivery?'https://fulfillment4.example/shop':'https://www.jobslurp.com';
  }
  if (locationWindow) {
    if (typeof vgaTester!=='undefined') vgaTester?.renderLocationScenery?.(atVenue || libraryComputer?state.current:null);
    dialog.toggleAttribute('data-retail',retail);
    dialog.toggleAttribute('data-industrial-workplace',workplace);
    dialog.toggleAttribute('data-warehouse-closed',workplace && venue==='warehouse' && warehouseShutdownActive);
    dialog.toggleAttribute('data-belongings',belongings);
    dialog.toggleAttribute('data-repository-computer',browserComputer);
    if (homePage) dialog.dataset.homeComputerBrowser=homePage;
    else delete dialog.dataset.homeComputerBrowser;
    const homeNav=$('home-computer-nav');
    if (homeNav) {
      homeNav.hidden=!homePage;
      for (const button of homeNav.querySelectorAll('[data-home-computer-page]')) {
        if (button.dataset.homeComputerPage===homePage) button.setAttribute('aria-current','page');
        else button.removeAttribute('aria-current');
      }
    }
    const deliveryPage=$('home-delivery-page');
    if (deliveryPage) deliveryPage.hidden=!homeDelivery;
    dialog.querySelector('.location-close').setAttribute('aria-label',browserComputer?'Close computer':'Close location');
    const atCinema=atVenue && venue==='cinema';
    const atClub=atVenue && venue==='bare';
    const themedVenue=office || retail || libraryComputer || atCinema || atCasino || atBank || atNews || atPawn || workplace || (atVenue && ['tavern','bare','hospital','uni','techno'].includes(venue));
    if (themedVenue && dialog.dataset.storefront!==venue) dialog.dataset.storefront=venue;
    else if (!themedVenue) delete dialog.dataset.storefront;
    const cash=$('shop-cash');
    cash.hidden=!(retail || atCinema || atClub || atCasino || atBank || atPawn || (atNews && cbcDeskAvailable()) || browserComputer);
    const visibleCash=atCasino && casinoReveal?casinoReveal.previousCash:state.cash;
    cash.textContent=cash.hidden?'':`Cash ${money(visibleCash)}`;
  }
  const delivery=locationPanelMode==='delivery' || locationPanelMode==='phone-delivery';
  const phoneJobs=locationPanelMode==='phone-jobs';
  const applications=isOnlineApplication(locationPanelMode) || (officeMode && !officeEducation);
  const university=venue==='uni' && atVenue;
  const universityJob=university?jobById.get(state.universityJobId):null;
  const doctorOffer=atVenue && venue==='hospital'?hospitalVisitOffer():null;
  const unavailableDelivery=delivery?deliveryBlock(locationPanelMode):'';
  const venueItems=delivery?(homeDelivery && unavailableDelivery?[]:
    Array.from(deliveryItems.values(),entry=>catalogCard(entry.venue,entry.item,locationPanelMode)))
    :useVenueTools?listedShopItems(venue,doctorOffer).filter(item=>!atApartment || !item.workJob):[];
  const categories=university?[...Object.values(educationTracks),universityProgressCategory,universityCompletedCategory,
    ...(universityJob?[universityPlanCategory]:[])]:[...new Set([
    ...(belongings?['Food','Appliances','Entertainment']:[]),...venueItems.map(item=>item.category),
  ])];
  const businesses=repositoryComputer?jobBusinessFilters.filter(({id})=>repositoryJobEmployers.has(id)):jobBusinessFilters;
  const filters=atPawn?pawnShopTabs:atCasino?casinoActivities:atBank?[...bankServiceFilters,...categories.map(name=>({id:name,name}))]
    :[...(university?[]:[{id:'All',name:'All'}]),...(applications?businesses:categories.map(name=>({id:name,name})))];
  const showFilters=atPawn || atCasino || atBank || applications || university || belongings || (!atApartment && categories.length>1);
  if (!officeEducation && (!showFilters || !filters.some(({id})=>id===shopFilter))) shopFilter=filters[0].id;
  const filterLabel=atPawn?'Pawn shop services':atCasino?'Casino floor':atBank?'Banking services':applications?'Businesses':university?'Courses':'Categories';
  const selectedFilter=renderShopFilters(filters,showFilters?filterLabel:'',repositoryComputer);
  const employerQuery=renderJobEmployerSearch(applications,repositoryComputer);
  renderCasinoService(atCasino);
  renderBankBranch(atBank?shopFilter:'',onlineBanking);
  const progress=state.completedCourses.size>=courseRules.degreeCredits
    ? 'Degree earned'
    : `Degree progress · ${state.completedCourses.size}/${courseRules.degreeCredits} courses`;
  const offer=applications && !office?applicationOffer(locationPanelMode):null;
  const clubEmployee=atVenue && venue==='bare' && hasClubJob();
  const costume=clubEmployee?selectedClubCostume():undefined;
  if (locationWindow) dialog.toggleAttribute('data-club-costume',Boolean(costume));
  const context=repositoryComputer?'':offer
    ? `${activeOnlineApplicationCount()} of ${onlineApplicationLimit} active\n${applicationTerms(offer,'\n')}\nDecision in 1–3 weeks`
    : office || atCasino || atBank || atPawn?''
    : delivery
    ? unavailableDelivery || `Prepaid now. Arrives at the start of your next week. ${packageDeliveryFeeText(locationPanelMode)} ${packageDeliveryRiskText(state.home,showStatInfo())}`
    : doctorOffer
    ? [`Doctor visit costs ${money(doctorOffer.fee)}${actionTimeText(doctorOffer.wait,' with a ',' wait')}.`,
      doctorOffer.blocked || actionTimeWarning(doctorOffer.wait)].filter(Boolean).join('\n')
    : belongings
    ? (shopFilter==='Food'?[foodStorageStatus(),pantryStorageStatus()].join('\n'):'')
    : venue==='supplies'
    ? `Food & equipment\n${foodStorageStatus()}\n${pantryStorageStatus()}`
    : venue==='bare' && atVenue
    ? [clubCoverPaid()?clubRelaxationBlock(locationActionDuration()) || (state.ticks<locationActionTicks
        ?`The ${money(clubRelaxation.price)} Relax price also applies to shorter sessions.`:'')
        :`Cover is ${money(clubRelaxation.cover)} per visit. The first Relax costs ${money(clubRelaxation.cover+clubRelaxation.price)} including cover.`,
      costume?`Wearing ${costume.name}.`
        : clubEmployee && !ownedClubCostumes().length?'Costumes are sold at Threads.':''].filter(Boolean).join(' ')
    : venue==='threads'
    ? 'Extra work clothes stay in reserve until needed. New stage costumes arrive each week.'
    : venue==='cinema'
    ? `Week ${state.week} lineup\n${cinema.lineupSize} films`
    : venue==='news'
    ? ''
    : venue==='uni'
    ? progress
    : workplace
    ? industrialWorkplaceContext(venue,venueItems.length>0)
    : venue==='techno' && locationWindow
    ? (venueItems.length?'Select a job to see its pay and work a shift.':'Visit the Employment Office to apply for jobs at Techno Bros.')
    : venue==='library'
      ? 'Study a book once to save time on the matching university course.'
    : dialog.dataset.locationScenery===venue && canOfferLease(venue) ? ''
    : !shopCatalog[venue] ? $('activity-detail').textContent
      : '';
  renderClubCostumePicker(clubEmployee);
  $('shop-context').textContent=onlineBanking?'':compact
    ? (applications || delivery || university || (locationWindow && !retail) ? context : '')
    : [`Cash ${money(state.cash)}`,`${format(state.ticks)} left`,context].filter(Boolean).join('\n');
  const showLocationActions=atVenue || (officeMode && state.current==='employment');
  const showWork=showLocationActions && !locationActionBlocked();
  configureShopLocationActivity(showWork,showWork?hiredJobCards(state.current):[],office);
  renderClubCoverButton(atVenue && venue===state.current);
  const atPhysicalVenue=atVenue && (venue===state.current || venue==='supplies');
  renderShopRelaxButton($('shop-relax'),atPhysicalVenue);
  renderFullRelaxButton(atPhysicalVenue);
  const relaxRow=$('shop-full-relax')?.closest('.location-relax-row');
  if (relaxRow) relaxRow.hidden=$('shop-relax').hidden && $('shop-full-relax').hidden;
  renderGarbageFoodButton($('shop-eat-garbage'),showLocationActions);
  const workRow=$('shop-work-week')?.parentElement;
  if (workRow) workRow.hidden=!showLocationActions;
  $('shop-apply').hidden=!hasVenueTools || (venue!=='employment' && !onlineAccess());
  $('shop-apply').textContent=venue==='employment'?'Browse jobs':locationWindow && venue==='library'?'Online Job Search'
    :compact?'Apply for jobs':'Use computer for job applications';
  renderBankingLaunchers('shop-banking',!atBank && hasVenueTools && canUseBanking());
  const deliveryButton=$('shop-delivery');
  deliveryButton.hidden=!hasVenueTools || !canUseDeliveryComputer();
  deliveryButton.disabled=warehouseShutdownActive;
  deliveryButton.textContent=compact?'Order goods'
    : warehouseShutdownActive?'Delivery unavailable · Fulfillment #4 closed':'Shop online for delivery';
  $('shop-venue').hidden=atVenue || office;
  $('shop-venue').textContent=belongings || atApartment?'Back to apartment':libraryComputer?'Back to books':'Back to location';
  const jobWeighting=$('job-weighting');
  if (jobWeighting) jobWeighting.hidden=office || repositoryComputer || !applications || !showJobRequirements();
  renderOfficeViews(office,officeEducation);
  const status=$('shop-status');
  status.textContent=atCasino && casinoReveal?casinoReveal.status:[messageText(message || (phoneJobs?state.jobs.notice:'')),
    showLocationActions?workplaceProtestBlock(state.current):'',
    state.ledger.finalVenueAction?'No time left. Exit to end the week.':''].filter(Boolean).join('\n');
  renderShopPurchaseNotice();
  updateJobOfferControls();
  const inProgress=university && shopFilter===universityProgressCategory;
  const completed=university && shopFilter===universityCompletedCategory;
  const careerPlan=universityJob && shopFilter===universityPlanCategory;
  const jobLevel=office?officeJobLevels.find(level=>level.id===officeJobLevel):undefined;
  const cards=atCasino?venueItems:applications?jobDirectoryCards(locationPanelMode,shopFilter,{
    office,hints:officeShowHints,repositoryComputer,employerQuery,jobLevel
  }):venueItems.filter(item=>
    careerPlan || shopFilter==='All' || item.category===shopFilter || (university && !compact && item.category==='Work') ||
    (inProgress && state.courseProgress.has(item.id)) || (completed && item.completedCourse));
  const inspector=$('shop-inspector');
  const inspectedItem=inspector?.dataset.item;
  const inspectorScroll=inspectedItem ? inspector.scrollTop : 0;
  const detailScroll=inspectedItem ? $('shop-inspector-body').scrollTop : 0;
  if (!inspector?.dataset.actionResult || message) clearShopInspector();
  else updateShopLocationActivity?.();
  if (repositoryComputer) renderRepositoryJobPage(cards);
  else if (university) renderUniversityCatalog(cards,compact,universityJob,shopFilter);
  else $('shop-items').replaceChildren(...cards.map((item,index)=>renderShopItem(item,index,compact)));
  if (inspectedItem) {
    const selection=shopItemDetailsControl(inspectedItem);
    if (selection) {
      selection.click();
      inspector.scrollTop=inspectorScroll;
      $('shop-inspector-body').scrollTop=detailScroll;
    }
  }
  if (focusedPlanButton) {
    [...dialog.querySelectorAll('[data-education-plan]')].find(button=>button.dataset.educationPlan===focusedPlanButton)
      ?.focus({preventScroll:true});
  }
  if (focusedWatchButton) {
    [...dialog.querySelectorAll('[data-watch-opening]')].find(button=>button.dataset.watchOpening===focusedWatchButton)
      ?.focus({preventScroll:true});
  }
  if (itemId && repositoryComputer) {
    status.focus({preventScroll:true});
    const catalog=$('shop-catalog');
    catalog.scrollTop+=status.getBoundingClientRect().top-catalog.getBoundingClientRect().top;
  } else if (itemId) {
    const job=venueItems.find(item=>item.id===itemId && item.workJob);
    if (job) updateShopLocationActivity?.(job);
    const button=[...dialog.querySelectorAll('button')].find(control=>control.dataset[focusAction]===itemId && !control.disabled);
    const prerequisiteDetails=focusAction==='prerequisiteStudy'?
      [...inspector.querySelectorAll('[data-prerequisite-course]')].find(control=>control.dataset.prerequisiteCourse===itemId):null;
    const courseDetails=university?shopItemDetailsControl(itemId):null;
    const nextCourse=careerPlan?$('shop-items').querySelector('.university-course button[data-item]:not(:disabled)'):null;
    const primaryWork=!$('shop-work').hidden && !$('shop-work').disabled && itemId===`work-${primaryJobs[venue]}`?$('shop-work'):null;
    const bookCategory=$('library-book-category');
    const filterControl=bookCategory?.offsetWidth?bookCategory:selectedFilter;
    (button??prerequisiteDetails??courseDetails??nextCourse??primaryWork??filterControl??dialog.querySelector('form button')).focus({preventScroll:true});
  }
  if (!cards.length && atPawn) $('shop-items').textContent={
    Buy:'The shelves are empty. New stock arrives next week.',Pawn:'You have no appliances or electronics to pawn.',
    Sell:'You have no appliances or electronics to sell.',Redeem:'You have no open pawn tickets.'
  }[shopFilter];
  else if (!cards.length && belongings) $('shop-items').textContent=shopFilter==='All'
    ? 'No belongings yet.' : `Nothing in ${shopFilter.toLowerCase()} yet.`;
  else if (!cards.length && applications) {
    const empty=document.createElement('p');
    empty.className='job-employer-empty';
    empty.textContent=jobLevel?`No ${jobLevel.name.toLowerCase()} jobs listed here.`
      :employerQuery?'No jobs match your employer search.':'No jobs listed here.';
    $('shop-items').append(empty);
  }
  else if (!cards.length && atVenue && venue==='supplies') $('shop-items').textContent='No supplies yet.';
  if (university && !careerPlan && !cards.some(item=>item.course)) {
    const hint=document.createElement('p');
    hint.className='subtext';
    hint.textContent=completed?'No completed courses yet.':
      inProgress?'No courses in progress. Choose a course and complete its first level to start.':
      'No courses are listed for this track.';
    $('shop-items').append(hint);
  }
  if (atCasino && casinoReveal) lockCasinoInputs();
}

function renderRepositoryJobPage(cards) {
  const items=$('shop-items');
  const selected=cards.find(item=>item.id===repositoryJobDetailId);
  $('repository-job-back').hidden=!selected;
  $('repository-job-employer').parentElement.hidden=Boolean(selected);
  if (selected) {
    const detail=renderShopItem(selected,0);
    detail.classList.add('repository-job-detail');
    detail.querySelector('h3').tabIndex=-1;
    items.replaceChildren(detail);
    return;
  }

  items.replaceChildren(...cards.map(item=>{
    const listing=document.createElement('article');
    listing.className='shop-item repository-job-listing';
    const link=document.createElement('button');
    link.type='button';
    link.className='shop-item-toggle';
    link.dataset.detailsItem=item.id;
    link.textContent=item.name;
    const summary=document.createElement('p');
    summary.className='shop-item-row-detail';
    summary.textContent=item.rowDetail;
    link.addEventListener('click',()=>{
      const catalog=$('shop-catalog');
      repositoryJobListScroll=catalog.scrollTop;
      repositoryJobDetailId=item.id;
      renderShop();
      catalog.scrollTop=0;
      items.querySelector('h3').focus({preventScroll:true});
    });
    listing.append(link,summary);
    return listing;
  }));
}

function showRepositoryJobList() {
  const dialog=$('shop-dialog');
  if (!dialog.open || !dialog.hasAttribute('data-repository-computer') || !repositoryJobDetailId) return false;
  const previousJob=repositoryJobDetailId;
  repositoryJobDetailId='';
  renderShop();
  $('shop-catalog').scrollTop=repositoryJobListScroll;
  (shopItemDetailsControl(previousJob)??$('repository-job-employer')).focus({preventScroll:true});
  return true;
}

function renderShopItem(item,index,compact=false) {
  const sidebarActivity=updateShopLocationActivity && item.workJob;
  const card=document.createElement('article');
  card.className='shop-item';
  if (item.course) {
    card.classList.add('university-course');
    card.dataset.courseId=item.course.id;
    card.dataset.courseStatus=item.status;
  }
  if (locationPanelMode==='belongings') {
    card.dataset.belonging=item.id;
    card.dataset.belongingCategory=item.category;
    if (item.productId) card.dataset.belongingProduct=item.productId;
  }
  const row=compact ? document.createElement('div') : card;
  if (compact) {
    row.className='shop-item-row';
    card.append(row);
  }
  const heading=document.createElement('h3');
  heading.textContent=item.name;
  row.append(heading);
  const details=compact ? document.createElement('div') : null;
  const copy=details??card;
  if (item.employer) {
    const employer=document.createElement('p');
    employer.className='item-detail';
    employer.append(officeRecordText('strong',item.employer));
    copy.append(employer);
  }
  if (item.completedCourse) {
    const check=officeRecordText('span','✓');
    check.className='university-course-check';
    check.setAttribute('role','img');
    check.setAttribute('aria-label','Completed');
    row.append(check);
  } else if (item.courseProgress && compact) {
    const progress=officeRecordText('span',item.courseProgress);
    progress.className='university-course-progress';
    progress.title=`${item.courseProgress} levels complete`;
    row.append(progress);
  }
  if (item.applicationResult) {
    const {employer,status,refusal}=item.applicationResult;
    const result=document.createElement('div');
    result.className='job-application-result';
    if (employer) {
      const employerLine=document.createElement('p');
      employerLine.append(officeRecordText('strong',employer));
      result.append(employerLine);
    }
    const statusLine=document.createElement('p');
    statusLine.className='job-application-status';
    statusLine.append(officeRecordText('strong','Status: '),status);
    result.append(statusLine);
    appendJobRefusalDetails(result,refusal);
    copy.append(result);
  }
  if (item.timeWarning) {
    const warning=document.createElement('p');
    warning.className='subtext action-time-warning';
    warning.textContent=item.timeWarning;
    card.append(warning);
  }
  const purchaseLabel=compact && item.commit && Number.isFinite(item.purchasePrice) ? money(item.purchasePrice) : '';
  const blockedDetail=item.blockedDetail??item.blocked;
  for (const [value,className] of [
    [item.course && item.actionDetail,'item-detail'],
    [item.earnedExperience?.length && ['Experience:',...item.earnedExperience].join('\n'),'item-detail'],
    [item.openingStatus,'item-detail'],
    [item.description,'item-description'],
    [item.course && (!compact || !item.course.prerequisites.length) && item.prerequisiteText,'item-detail'],
    [item.text,'item-detail'],
    [item.effects,'item-effects'],[item.storage,'item-storage'],[item.note,'item-detail'],
    [compact && !item.course && item.actionDetail,'item-detail'],
    [item.planRole,'item-detail']
  ]) {
    if (!value) continue;
    const paragraph=document.createElement('p');
    paragraph.className=className;
    paragraph.textContent=value;
    copy.append(paragraph);
  }
  if (compact && item.course?.prerequisites.length) {
    const description=copy.querySelector('.item-description');
    copy.insertBefore(universityPrerequisiteDetails(item.course),description?.nextSibling??null);
  }
  if (item.requirements?.length) {
    const requirements=jobRequirementDetails(item.requirements);
    if (item.applicationResult?.refusal?.requirements?.length) {
      const more=document.createElement('details');
      more.append(officeRecordText('summary','Job requirements'),requirements);
      copy.append(more);
    } else copy.append(requirements);
  }
  if (item.educationPlan) {
    const plan=document.createElement('button');
    plan.type='button';
    plan.className='action';
    plan.dataset.educationPlan=item.id;
    plan.textContent=item.educationPlan.label;
    plan.addEventListener('click',item.educationPlan.commit);
    copy.append(plan);
  }
  if (item.watchOpening) {
    const watch=document.createElement('button');
    watch.type='button';
    watch.className='action';
    watch.dataset.watchOpening=item.id;
    watch.textContent=item.watchOpening.label;
    watch.disabled=item.watchOpening.disabled;
    watch.addEventListener('click',item.watchOpening.commit);
    copy.append(watch);
  }
  if (item.offer && item.offer!==purchaseLabel) {
    const price=document.createElement('p');
    price.className='item-price';
    price.textContent=item.offer;
    copy.append(price);
  }
  if (blockedDetail && !(compact && item.course && item.status==='locked')) {
    const reason=document.createElement('p');
    reason.textContent=blockedDetail;
    copy.append(reason);
  }
  if (!compact && item.current) {
    const current=document.createElement('p');
    current.id=`shop-current-${index}`;
    current.className='item-current';
    current.textContent=item.current;
    copy.append(current);
    if (item.blocked) {
      card.tabIndex=0;
      card.setAttribute('aria-describedby',current.id);
    }
  }
  if (item.commit && !sidebarActivity) {
    const button=document.createElement('button');
    button.type='button';
    button.className='action';
    button.dataset.item=item.id;
    const action=compact ? item.shortAction??item.action : item.action;
    button.textContent=purchaseLabel && $('shop-dialog').dataset.homeComputerBrowser==='delivery'
      ? `Order ${purchaseLabel}` : purchaseLabel || action;
    if (item.course && compact) {
      button.classList.add('university-study');
      if (item.blocked) button.title=item.blocked;
      const icon=officeRecordText('span','');
      icon.className='university-study-icon';
      icon.setAttribute('aria-hidden','true');
      button.prepend(icon);
    }
    button.classList.toggle('item-buy',Boolean(purchaseLabel));
    button.setAttribute('aria-label',[item.actionLabel??`${action} ${item.name}`,compact?purchaseLabel:item.offer].filter(Boolean).join(' · '));
    if (item.jobFit) {
      button.dataset.jobFit=item.jobFit;
      const hint=item.jobFit==='qualified'?'Qualified':'Possible';
      button.setAttribute('aria-label',`${item.actionLabel}. ${hint}.`);
    }
    if (!compact && item.current && !item.blocked) button.setAttribute('aria-describedby',`shop-current-${index}`);
    const workUnavailable=item.workJob && !canWork(item.workJob);
    if (!compact && item.workJob && !item.blocked && !workUnavailable) describeWorkButton(button,item.workJob,false);
    button.disabled=Boolean(item.blocked || workUnavailable);
    const choice=item.cbcTarget?document.createElement('select'):null;
    if (choice) {
      const field=document.createElement('label');
      const {label,options,allowEmpty}=item.cbcTarget;
      field.className='mode-field subtext';
      field.append(label,choice);
      const placeholder=new Option(`Choose ${label.toLowerCase()}`, '', true, true);
      placeholder.disabled=true;
      choice.add(placeholder);
      for (const {id,label} of options) choice.add(new Option(label,id));
      choice.disabled=button.disabled;
      if (!allowEmpty) {
        button.disabled=true;
        choice.addEventListener('change',()=>{button.disabled=choice.disabled || !choice.value;});
      }
      card.append(field);
    }
    button.addEventListener('click',()=>{
      if (!button.isConnected) return;
      if (choice) item.commit(choice.value);
      else item.commit();
    });
    let secondary;
    if (item.storeLeftovers) {
      const store=document.createElement('button');
      store.type='button';
      store.className='action cancel';
      store.dataset.storeLeftovers=item.id;
      store.textContent='Save for later';
      store.setAttribute('aria-label',`Save ${item.name} for later${compact?'':` · ${item.offer}`}`);
      store.disabled=Boolean(item.blocked);
      store.addEventListener('click',item.storeLeftovers);
      secondary=store;
    } else if (item.discard) {
      const discard=document.createElement('button');
      discard.type='button';
      discard.className='action cancel';
      discard.dataset.discard=item.id;
      discard.textContent=item.discardLabel ?? 'Discard one';
      discard.setAttribute('aria-label',item.discardLabel?`Discard damaged ${item.name}`:`Discard 1 week of food from ${item.name}`);
      discard.addEventListener('click',item.discard);
      secondary=discard;
    }
    if (compact) {
      row.append(button);
      if (secondary) copy.append(secondary);
    } else if (secondary) {
      const actions=document.createElement('div');
      actions.className='stock-actions';
      actions.append(button,secondary);
      card.append(actions);
    } else {
      card.append(button);
    }
  }
  if (compact && item.rowDetail) {
    const summary=document.createElement('p');
    summary.className='subtext shop-item-row-detail';
    summary.textContent=blockedDetail && item.status!=='locked'?`${item.rowDetail} · ${blockedDetail}`:item.rowDetail;
    row.append(summary);
  }
  if (details?.hasChildNodes()) {
    const toggle=document.createElement('button');
    toggle.type='button';
    toggle.className='shop-item-toggle';
    toggle.dataset.detailsItem=item.id;
    if (item.productId) toggle.dataset.productId=item.productId;
    if (item.poster) toggle.dataset.moviePoster=item.poster;
    toggle.textContent=item.detailsLabel??item.name;
    toggle.setAttribute('aria-controls','shop-inspector');
    toggle.setAttribute('aria-expanded','false');
    toggle.addEventListener('click',event=>{
      const dialog=$('shop-dialog');
      delete dialog.dataset.purchasedItem;
      const alreadySelected=toggle.getAttribute('aria-expanded')==='true';
      clearShopInspector();
      if (alreadySelected) return;
      const inspector=$('shop-inspector');
      showShopInspector(item.name,details,item.id);
      toggle.setAttribute('aria-expanded','true');
      if (item.course) highlightUniversityPrerequisites(item.course);
      if (sidebarActivity) updateShopLocationActivity(item);
      if (event.isTrusted && !dialog.classList.contains('location-window') && !dialog.hasAttribute('data-vga-anchored')) {
        inspector.scrollIntoView({block:'nearest'});
      }
    });
    heading.replaceChildren(toggle);
  }
  return card;
}
