'use strict';

const listedStocks = [
  {ticker:'LEAK',name:'Leaky Valve Chemical',venue:'leaky',basePrice:55},
  {ticker:'TECH',name:'Tech Bros',venue:'techno',basePrice:95},
  {ticker:'FUL4',name:'Fulfillment #4',venue:'warehouse',basePrice:44},
  {ticker:'WAIT',name:'Please Wait General',venue:'hospital',basePrice:68},
  {ticker:'WALY',name:'Wallymart',venue:'wally',basePrice:35},
  {ticker:'BUYI',name:'Best Buyish',venue:'best',basePrice:51},
  {ticker:'BULK',name:'Bulkco',venue:'bulk',basePrice:27}
];

const initialStockQuotes=new Map(listedStocks.map(stock=>[stock.ticker,stock.basePrice]));
const exchangeQuotes=new Map([[1,initialStockQuotes]]);
const bankingIncidents=new Map();
let exchangeSeed=261949;

function resetExchange(seed=globalThis.crypto?.getRandomValues(new Uint32Array(1))[0]??261949) {
  exchangeSeed=seed;
  exchangeQuotes.clear();
  exchangeQuotes.set(1,initialStockQuotes);
  bankingIncidents.clear();
}

function exchangeRoll(seed,week,index) {
  let value=seed^Math.imul(week,0x9e3779b1)^Math.imul(index+1,0x85ebca6b);
  value=Math.imul(value^(value>>>16),0x7feb352d);
  value=Math.imul(value^(value>>>15),0x846ca68b);
  return ((value^(value>>>16))>>>0)/4294967296;
}

function exchangeMarketChange(market,week) {
  if (market?.startWeek!==week) return 0;
  if (market.kind==='inflation') return market.percent*0.25;
  if (market.kind==='deflation') return market.percent*0.35;
  if (market.kind==='market crash') return -Math.max(12,1.2*Math.abs(market.percent));
  return 0;
}

function prepareExchangeWeek(week,market,civic) {
  const issuer=civic?.venue??(civic?.jobId?jobById.get(civic.jobId)?.venue:null);
  for (let next=exchangeQuotes.size+1;next<=week;next++) {
    const prior=exchangeQuotes.get(next-1);
    const marketChange=exchangeMarketChange(market,next);
    const quotes=listedStocks.map((stock,index)=>{
      const routineChange=exchangeRoll(exchangeSeed,next,index)*6-3;
      const issuerChange=next===week && stock.venue===issuer?-18:0;
      const price=prior.get(stock.ticker)*(1+(routineChange+marketChange+issuerChange)/100);
      return [stock.ticker,roundCurrency(Math.max(1,Math.min(stock.basePrice*4,price)))];
    });
    exchangeQuotes.set(next,new Map(quotes));
  }
}

function stockQuote(ticker,week=state.week) {
  return (exchangeQuotes.get(week)??initialStockQuotes).get(ticker);
}

const bankingIncidentTypes=[
  {headline:'Trusty Dollars Bank Reports a Savings Account Breach',percent:0.2,cap:200},
  {headline:'Trusty Dollars Bank Reports a Branch Robbery',percent:0.15,cap:150,robbery:true},
  {headline:'Trusty Dollars Bank Reports a Brokerage Account Breach',brokerage:true}
];
const bankIncidentRules={chance:0.04,lossChance:0.35};

function prepareBankIncident(players,week,random) {
  if (bankingIncidents.has(week)) return bankingIncidents.get(week);

  let draw=0;
  const roll=random??(()=>exchangeRoll(exchangeSeed^0x6a09e667,week,draw++));
  const eligibleTypes=bankingIncidentTypes.map(incident=>({
    incident,
    exposed:players.filter(({bank})=>incident.brokerage
      ?[...bank.holdings.values()].some(shares=>shares>0)
      :roundCurrency(bank.savings*incident.percent)>0)
  })).filter(({exposed})=>exposed.length);
  const result={headline:'',notices:new Map()};
  bankingIncidents.set(week,result);
  if (week===1 || !eligibleTypes.length || roll()>=bankIncidentRules.chance) return result;

  const {incident,exposed}=eligibleTypes[Math.floor(roll()*eligibleTypes.length)];
  result.headline=incident.headline;
  for (const player of exposed) {
    if (roll()>=bankIncidentRules.lossChance) continue;
    const {bank}=player;
    let notice;
    if (incident.brokerage) {
      const holdings=[...bank.holdings].filter(([,shares])=>shares>0);
      const [ticker]=holdings[Math.floor(roll()*holdings.length)];
      removeStockShares(bank,ticker,1);
      notice=`The brokerage breach affected your ${ticker} holdings.`;
    } else {
      const lost=roundCurrency(Math.min(incident.cap,bank.savings*incident.percent));
      bank.savings=roundCurrency(bank.savings-lost);
      notice='The banking incident affected your savings.';
    }
    player.ledger.bankLosses.push(notice);
    if (incident.robbery) player.lastCbcHardshipWeek=week;
    result.notices.set(player.seat,notice);
  }
  return result;
}

