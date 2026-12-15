'use strict';

const casinoWager={price:10,ticks:4};
const casinoSlotsWinChance=0.2;
const casinoBuffet={id:'casino-buffet-meal',price:20,ticks:2,mealQuality:'Balanced',happiness:2};
const casinoBuffetCompBase=200;
const casinoBuffetCompQuip='The house always wins, but today you do too. Enjoy a complimentary buffet, valued customer. And please, keep gambling.';
const casinoActivities=[
  {
    id:'dice',name:'Dice Table',action:'Roll dice',art:'casino-dice-table.png',payout:16,
    terms:'Win with a total of 7 or higher (21 in 36).'
  },
  {
    id:'slots',name:'Lucky Slots',action:'Pull lever',art:'casino-slot-backdrop.png',payout:47,
    terms:'Win with three 7s or three cherries (1 in 5).'
  },
  {
    id:'buffet',name:'Buffet',action:'Eat at buffet',art:'casino-buffet.png'
  }
];
const casinoSlotSymbols={seven:'7',cherry:'🍒',bell:'🔔',bar:'BAR'};
const casinoSlotKeys=Object.keys(casinoSlotSymbols);
const casinoSlotLosses=casinoSlotKeys.flatMap(first=>casinoSlotKeys.flatMap(second=>
  casinoSlotKeys.filter(third=>first!==second || second!==third).map(third=>[first,second,third])
));

function casinoPayout(game,stake) {
  return roundCurrency(stake*game.payout/casinoWager.price);
}

function casinoBuffetCompTarget(week) {
  return marketPrice(casinoBuffetCompBase,week);
}

function casinoBuffetCompAvailable(ledger,week) {
  return !ledger.casinoBuffetCompUsed && (ledger.casinoWager?.staked??0)>=casinoBuffetCompTarget(week);
}

function resolveCasinoWager(game,random=Math.random,stake=casinoWager.price) {
  if (game.id==='dice') {
    const values=Array.from({length:2},()=>Math.floor(random()*6)+1);
    const total=values[0]+values[1];
    return {values,payout:total>=7?casinoPayout(game,stake):0,description:`${values.join(' + ')} = ${total}`};
  }
  if (game.id==='slots') {
    const sample=random();
    if (sample<casinoSlotsWinChance) {
      const symbol=sample<casinoSlotsWinChance/2?'seven':'cherry';
      return {
        values:[symbol,symbol,symbol],payout:casinoPayout(game,stake),
        description:symbol==='seven'?'Three sevens':'Three cherries'
      };
    }
    const lossIndex=Math.floor((sample-casinoSlotsWinChance)/(1-casinoSlotsWinChance)*casinoSlotLosses.length);
    const values=casinoSlotLosses[lossIndex];
    return {values,payout:0,description:'The reels missed'};
  }
  throw new RangeError(`Unknown casino game: ${game.id}`);
}

function casinoNetText(net) {
  return `${net>0?'+':net<0?'−':''}${money(Math.abs(net))}`;
}
