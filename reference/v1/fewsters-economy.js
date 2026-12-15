'use strict';

const marketRules = {
  onsetChance:0.05,
  events:[
    {kind:'inflation',weight:0.45,changes:[6,14,24],headlines:[
      'Fuel Delay Drives Up Freight Costs',
      'Early Frost Gives Lettuce a Luxury Price Tag',
      'Bridge Detour Drives Up Delivery Costs',
      'Box Shortage Pushes Up Prices'
    ]},
    {kind:'deflation',weight:0.35,changes:[-5,-12,-20],headlines:[
      'Double Orders Send Stores Into Clearance',
      'Record Harvest Brings Produce Prices Down',
      'Cancelled Festival Prompts a Fire Sale',
      'New Freight Route Cuts Delivery Costs'
    ]},
    {kind:'market crash',weight:0.20,changes:[-8,-16,-25],layoffs:[8,22,45],headlines:[
      'Leaky Valve Loses Major Contract. Shares Fall',
      'Major Borrower Folds. Trusty Dollars Freezes Lending',
      "Pension Fund's Poutine Fails to Bring the Gravy. Retirement Savings Crash",
      'Retail Merger Collapses After Chains Spend Expected Savings',
      'Town Insurer Folds. Storefronts Close',
      'Fulfillment Centre Loses Major Client. Suppliers Pull Back'
    ]}
  ],
  severities:[
    {name:'Mild',weight:0.65,weeks:1,spread:3},
    {name:'Moderate',weight:0.25,weeks:2,spread:4},
    {name:'Severe',weight:0.10,weeks:3,spread:5}
  ]
};

const fillerHeadlines = [
  'Man Ignores Four Fraud Alerts, Asks Bank Why It Stopped at Four',
  'Stove Left On All Afternoon. Manufacturer Asked Where It Was',
  'Buyer Takes Home As-Is Fridge, Says Working Was Implied',
  'Family Skips Fine Print, Shocked to Find It Was Doing Something',
  'Student Misses Every Lecture, Asks University to Explain Absence of Knowledge',
  'Diner Ignores Expiry Date. Poutine Palace Asked to Defend the Calendar',
  'Casino Patron Bets Rent Money, Requests a Landlord Comp',
  'Driver Passes Road Closed Sign, Enters River. Carmaker Asked About Boat Mode',
  'Tenant Calls Sixth Missed Rent Payment an Administrative Detail',
  'Caller Promises Free Money. Customer Shares PIN, Demands Bank Explain Who Fell for It',
  'Man Parks Across Two Spaces. Town Faulted for Painting Lines Too Close',
  'Council Adds Third Sign to Explain First Two Signs',
  'Resident Reports Stolen Bicycle. Police Find It on His Roof Rack',
  'Neighbour Objects to Bakery Smell, Files Complaint Over Breakfast',
  'Library Patron Fined for Late Book, Says Plot Was Moving Slowly',
  'Town Expands Pothole Reporting App After Hole Swallows Test Phone'
];

const marketWeeks=new Map([[1,null]]);

function resetMarket() {
  marketWeeks.clear();
  marketWeeks.set(1,null);
}

function marketRollIndex(choices,roll) {
  let threshold=0;
  for (let index=0;index<choices.length-1;index++) {
    threshold+=choices[index].weight;
    if (roll<threshold) return index;
  }
  return choices.length-1;
}

function varyMarketPoints(base,spread,random) {
  return base+Math.floor(random()*(2*spread+1))-spread;
}

function ensureMarketWeek(week,random=Math.random) {
  for (let next=marketWeeks.size+1;next<=week;next++) {
    const previous=marketWeeks.get(next-1);
    if (previous?.endWeek>=next) {
      marketWeeks.set(next,previous);
      continue;
    }
    if (random()>=marketRules.onsetChance) {
      marketWeeks.set(next,null);
      continue;
    }
    const event=marketRules.events[marketRollIndex(marketRules.events,random())];
    const tier=marketRollIndex(marketRules.severities,random());
    const severity=marketRules.severities[tier];
    const percent=varyMarketPoints(event.changes[tier],severity.spread,random);
    const layoffChance=event.layoffs?varyMarketPoints(event.layoffs[tier],severity.spread,random)/100:0;
    const headline=event.headlines[Math.floor(random()*event.headlines.length)];
    marketWeeks.set(next,Object.freeze({
      kind:event.kind,severity:severity.name,percent,headline,
      startWeek:next,endWeek:next+severity.weeks-1,layoffChance
    }));
  }
  return marketForWeek(week);
}

function marketForWeek(week=state?.week??1) {
  return marketWeeks.get(week)??null;
}

const gameCurrencyFormat=new Intl.NumberFormat('en-CA',{
  style:'currency',currency:'CAD',minimumFractionDigits:2,maximumFractionDigits:2
});

function formatGameMoney(amount) {
  return gameCurrencyFormat.format(amount);
}

function roundCurrency(amount) {
  return Math.round(amount*100)/100;
}

function marketPrice(base,week=state?.week??1) {
  const percent=marketForWeek(week)?.percent??0;
  const cents=Math.round(base*100);
  return Math.round(cents*(100+percent)/100)/100;
}

function catalogPrice(item,quantity=1,weeksPerPack=item.foodWeeks??1) {
  const base=item.price*quantity*weeksPerPack/(item.foodWeeks??1);
  return item.fixedPrice?roundCurrency(base):marketPrice(base);
}

function marketNewsText() {
  return marketForWeek()?.headline??'';
}

function newspaperHeadline(week=state.week) {
  return roundHeadline(week)||fillerHeadlines[(week-1)%fillerHeadlines.length];
}

function marketNewsCards() {
  return [{
    id:`town-edition-${state.week}`,name:newspaperHeadline(),category:'News'
  }];
}
