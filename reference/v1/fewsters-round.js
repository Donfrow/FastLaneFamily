'use strict';

const civicRules={chance:0.05,raidShare:0.4};
const roadEventRules={
  chance:0.06, closures:[['protest',45],['bridge',35],['picket',20]],
  firstShutdownWeek:8, shutdownTargetWeek:50, shutdownTargetChance:0.10
};
const warehouseShutdownWeeklyChance=1-Math.pow(1-roadEventRules.shutdownTargetChance,
  1/(roadEventRules.shutdownTargetWeek-roadEventRules.firstShutdownWeek+1));
const warehouseShutdownHeadline='Fulfillment #4 Closes After Union Vote';
const slumRaids=[
  {headline:'Drug Raid at Slum Lord Apartments',venue:'slum',residentDelayTicks:4},
  {headline:'Police Search Slum Lord Apartments',venue:'slum'},
  {headline:'Police Investigate Homicide at Slum Lord Apartments',venue:'slum'}
];
const companyScandals=[
  {headline:'Leaky Valve Plant Director Resigns After River Spill',jobId:'leaky:director',
    relatedJobs:['leaky:engineer','leaky:maintenance','warehouse:director','bulk:operations-manager']},
  {headline:'Leaky Valve Ousts Production Chief After River Chemical Dumping Inquiry',jobId:'leaky:superintendent',
    relatedJobs:['leaky:instruments','warehouse:operations-manager','bulk:operations-manager']},
  {headline:'Tech Bros VP Resigns After Price-Fixing Investigation',jobId:'techno:vp',
    relatedJobs:['techno:platform','techno:budget','warehouse:director','leaky:director']},
  {headline:'Tech Bros Ousts Software Architect After Customer Data Scandal',jobId:'techno:architect',
    relatedJobs:['techno:programmer','techno:platform','techno:automation','leaky:instruments']},
  {headline:'Fulfillment #4 Director Steps Down After Fatal Accident and Maintenance Review',jobId:'warehouse:director',
    relatedJobs:['warehouse:supervisor','bulk:operations-manager','bulk:general-manager','leaky:superintendent']},
  {headline:'Fulfillment #4 Fires Operations Manager After Worker Injuries',jobId:'warehouse:operations-manager',
    relatedJobs:['warehouse:dispatcher','bulk:depot-supervisor','bulk:operations-manager','leaky:maintenance']},
  {headline:'Please Wait General Administrator Resigns After Patient Death Review',jobId:'hospital:administrator',
    relatedJobs:['hospital:finance','hospital:physician','bulk:operations-manager','gated:operations']},
  {headline:'Please Wait General Administrator Dismissed After Records Inquiry',jobId:'hospital:administrator',
    relatedJobs:['hospital:billing','hospital:finance','employment:adviser','gated:operations']}
];

const roundHeadlines=new Map();
const cbcHeadlineCases=new Map();
const cbcWorkplaceProtests=new Map();
const cbcTips=[];
const cbcRivalStories=[];
const cbcEmployerHeadlines=[
  name=>`Leaked ${name} Memo Lists Bathroom Breaks as Paid Vacations`,
  name=>`${name} Accused of Charging Staff Rent for Their Desks`,
  name=>`Leak Links ${name} Bonuses to Stolen Staff Lunches`,
  name=>`${name} Caught Selling Employee of the Month Titles`,
  name=>`${name} Accused of Running a Black Market for Sick Days`,
  name=>`Audit Finds ${name} Hired the Boss’s Dog as a Consultant`,
];
const cbcRivalHeadlines=[
  name=>`${name} Linked to Underground Office Lunch Ring`,
  name=>`Leaked Ledger Ties ${name} to Charity Bake Sale Cash`,
  name=>`${name} Accused of Laundering Casino Chips at Lemonade Stand`,
  name=>`${name} Suspected of Rigging Raffle to Win Own Toaster`,
  name=>`${name} Named in Counterfeit Loyalty Card Scandal`,
  name=>`Whistleblower Says ${name} Sold Town Hall’s Lost and Found`,
  name=>`${name} Accused of Collecting Tolls on Public Sidewalk`,
  name=>`${name} Linked to Fake Building Inspections and Real Bribes`,
  name=>`Audit Flags ${name} for Expensing a Secret Second Birthday`,
  name=>`${name} Accused of Fronting a Black Market for Buffet Vouchers`,
];
const cbcDeskTicks={tip:2,correction:2,sob:2,rival:80};
const cbcTipPayout=15;
const cbcHiringRanges=[[1,1],[1,2],[2,3],[2,3],[3,4],[4,5],[5,6],[5,6],[5,6],[6,7]];
const cbcHiringMultipliers={low:0.5,standard:1,high:1.5};
let previousRoadScene='clear';
let warehouseShutdownActive=false;

function resetRoundEvents() {
  resetPawnShop();
  roundHeadlines.clear();
  cbcHeadlineCases.clear();
  cbcWorkplaceProtests.clear();
  cbcTips.length=0;
  cbcRivalStories.length=0;
  previousRoadScene='clear';
  warehouseShutdownActive=false;
}

function roundHeadline(week=state.week) {
  return roundHeadlines.get(week);
}

function workplaceProtestVenue(week=state?.week) {
  return cbcWorkplaceProtests.get(week);
}

function workplaceProtestBlock(venue) {
  return venue && venue===workplaceProtestVenue()
    ?`${fullName(venue)} is closed this week due to a protest.`:'';
}

function workplaceProtestRoad() {
  const venue=workplaceProtestVenue();
  if (!venue) return null;
  const approaches=links.get(venue);
  return (approaches?.find(({road})=>road.b===venue)??approaches?.[0])?.road.id;
}

function rollCivicEvent(week) {
  if (week<2 || Math.random()>=civicRules.chance) return null;
  const events=Math.random()<civicRules.raidShare?slumRaids:companyScandals.filter(event=>
    !warehouseShutdownActive || jobById.get(event.jobId)?.venue!=='warehouse');
  return events[Math.floor(Math.random()*events.length)];
}

function activeRoadClosures(scene) {
  const closed=scenes[scene].closed;
  const protestRoad=workplaceProtestRoad();
  if (!protestRoad && (!warehouseShutdownActive || scene==='picket')) return closed;
  return [...new Set([
    ...closed,
    ...(warehouseShutdownActive?scenes.picket.closed:[]),
    ...(protestRoad?[protestRoad]:[])
  ])];
}

function rollRoadScene(random) {
  if (previousRoadScene!=='clear' || random()>=roadEventRules.chance) return 'clear';
  const choices=roadEventRules.closures.filter(([id])=>!warehouseShutdownActive || id!=='picket');
  let roll=random()*choices.reduce((total,[,weight])=>total+weight,0);
  for (const [id,weight] of choices) {
    roll-=weight;
    if (roll<0) return id;
  }
  return 'clear';
}

function prepareRoadWeek(players,week,allowEvent,random=Math.random) {
  if (week===1) {
    previousRoadScene=players[0].scene;
    return {headline:''};
  }
  const shutdown=allowEvent && week>=roadEventRules.firstShutdownWeek &&
    !warehouseShutdownActive && random()<warehouseShutdownWeeklyChance;
  const scene=allowEvent && !shutdown?rollRoadScene(random):'clear';
  previousRoadScene=scene;
  for (const player of players) player.scene=scene;
  if (shutdown) {
    warehouseShutdownActive=true;
    const applicants=closeWarehouseJobs(players);
    for (const player of players) {
      if (applicants.has(player.seat)) {
        player.turnNotices.push('Your pending Fulfillment #4 applications were cancelled after the closure.');
      }
    }
    return {headline:warehouseShutdownHeadline,venue:'warehouse'};
  }
  if (scene==='picket') return {headline:`Picket Blocks Access to ${fullName('warehouse')}`,venue:'warehouse'};
  return {headline:scene==='clear'?'':scenes[scene].title};
}

function rollPersonalRoundEvent() {
  if (typeof showPrivateTurnStart!=='function' && selectApplianceBreakdown()) {
    const {slot,item}=state.applianceBreakdown;
    delete state.applianceBreakdown;
    removeBrokenAppliance(slot);
    state.ledger.breakdowns.push(item.name);
    trimFoodStock({reason:`${item.name} broke down.`});
    state.turnNotices.push(`Appliance breakdown. ${item.name} stopped working.`);
    return 'Appliance Breakdown Reported';
  }
  checkBikeWear();
  if (state.ledger.bikeNote) {
    state.turnNotices.push(state.ledger.bikeNote);
    return 'Bike Trouble Reported';
  }
  return '';
}

function ageWorkClothes(player,week) {
  if (!player.workClothes) {
    const legacy=shopCatalog.threads.filter(item=>item.wearWeeks && player.gear.has(item.id));
    if (!legacy.length) return;
    for (const item of legacy) {
      if (!workClothesCopies(player,item,week).length) player.turnNotices.push(`${item.name} wore out.`);
    }
    // Legacy dates already account for time before the current week.
    migrateWorkClothes(player,week);
    return;
  }
  if (week===1) return;
  const item=activeWorkClothes(player);
  if (!item) return;
  const [remaining,...spares]=workClothesCopies(player,item);
  if (remaining===1) {
    setWorkClothesCopies(player,item,spares);
    player.turnNotices.push(`${item.name} wore out.`);
  } else {
    setWorkClothesCopies(player,item,[remaining-1,...spares]);
  }
}

function resolveFamilyGift(player) {
  if (activeWorkClothes(player)) {
    player.lastClothesFreeWeek=null;
    return;
  }
  if (player.familyGiftReceived) return;
  const consecutive=player.lastClothesFreeWeek===player.week-1;
  player.lastClothesFreeWeek=player.week;
  if (!consecutive || player.cash>=25 || playerScores(player).worth>=100) return;

  const amount=50;
  player.familyGiftReceived=true;
  player.cash=roundCurrency(player.cash+amount);
  player.ledger.familyGift=amount;
  player.turnNotices.push(`A little help from home. Your aunt sent you ${money(amount)}. “Get yourself something to wear, and get something to eat.”`);
}

function prepareRoundEvents(players,week) {
  return prepareRoundBriefing(players,week)?.headlines ?? [];
}

function prepareRoundBriefing(players,week) {
  if (roundHeadlines.has(week)) return;
  for (const player of players) {
    player.turnNotices=[];
    ageWorkClothes(player,week);
  }

  const market=ensureMarketWeek(week);
  const canAddProtest=previousRoadScene==='clear';
  const road=prepareRoadWeek(players,week,!market);
  let civic=market || road.headline?null:rollCivicEvent(week);
  if (week===1) {
    prepareExchangeWeek(week,market,civic);
    prepareHiringWeek(players,week);
    prepareSeniorOfficeDecisions(players,week);
    preparePawnShopWeek(players,week);
    roundHeadlines.set(week,'');
    return;
  }
  let headline=market?.headline || road.headline || civic?.headline || '';
  const bank=headline?null:prepareBankIncident(players,week);
  headline ||= bank?.headline || '';
  let briefing=market && market.startWeek<week?'':headline;

  // Rotate who gets the first chance at a personal event when the town is quiet.
  const activePlayer=state;
  const firstSeat=(week-1)%players.length;
  try {
    for (let offset=0;offset<players.length;offset++) {
      state=players[(firstSeat+offset)%players.length];
      const theft=rollParkTheft();
      if (theft) {
        if (typeof showPrivateTurnStart==='function') queueHousingNotice('Theft at West End Park',theft,'west-end-park.png');
        else state.turnNotices.push(`Theft at West End Park. ${theft}`);
        headline ||= 'Theft Reported at West End Park';
      }
      if (!headline) headline=rollPersonalRoundEvent();
      checkScooterWear();
      const clothes=activeWorkClothes(state);
      if (clothes && workClothesCopies(state,clothes)[0]===1) {
        state.turnNotices.push(`This is the last usable week for your current ${clothes.name}.`);
      }
      const phoneHeadline=runTurnStartEvents(!headline);
      if (phoneHeadline) headline=phoneHeadline;
      const bankLoss=bank?.notices.get(state.seat);
      if (bankLoss) state.turnNotices.push(bankLoss);
      state.turnNotices.push(...prepareBankAccount(state,week));
      if (civic?.residentDelayTicks && state.home===civic.venue && state.ticks>0) {
        const lost=Math.min(state.ticks,civic.residentDelayTicks);
        state.ticks-=lost;
        if (typeof queueHoursLost==='function') {
          queueHoursLost(lost,'because of the drug raid at Slum Lord Apartments');
        } else {
          state.turnNotices.push(`Police activity at Slum Lord Apartments cost you ${format(lost)}.`);
        }
      }
    }
    if (typeof showPrivateTurnStart==='function') {
      // A private breakdown can happen even when the town already has a headline.
      for (let offset=0;offset<players.length;offset++) {
        state=players[(firstSeat+offset)%players.length];
        if (selectApplianceBreakdown()) break;
      }
    }
  } finally {
    state=activePlayer;
  }
  const tip=resolveCbcTips(week,!headline,Math.random,canAddProtest);
  if (tip) {
    civic=tip;
    headline=briefing=tip.headline;
    if (tip.workplaceProtest) cbcWorkplaceProtests.set(week,tip.venue);
  }
  prepareExchangeWeek(week,market,civic);
  const emergency=civic?.jobId?openScandalVacancy(civic,players,week):null;
  const venue=civic?.venue || (civic?.jobId && jobById.get(civic.jobId)?.venue) || road.venue || (bank?.headline && 'bank');
  if (venue) {
    cbcHeadlineCases.set(week,{venue,headline,through:week+scandalHiringWeeks-1,jobId:civic?.jobId,emergency});
  }
  resolveMarketLayoffs(market,players,week);
  resolveCbcRivalFollowUps(players,week);
  const rivalHeadlines=resolveCbcRivalStories(week,!headline);
  prepareHiringWeek(players,week);
  prepareSeniorOfficeDecisions(players,week);
  headline ||= rivalHeadlines[0]??'';
  if (typeof showPrivateTurnStart!=='function') {
    for (const player of players) {
      for (const {title,detail,lines=[]} of player.pendingCbcNotices?.splice(0)??[]) {
        player.turnNotices.push([`${title}.`,detail,...lines].filter(Boolean).join(' '));
      }
    }
  }
  if (!headline) {
    const followup=[...new Set(cbcHeadlineCases.values())].findLast(incident=>incident.through>=week);
    if (followup) {
      headline=`Questions Linger at ${fullName(followup.venue)}`;
      cbcHeadlineCases.set(week,followup);
    }
  }
  preparePawnShopWeek(players,week);
  roundHeadlines.set(week,headline);
  if (briefing) return {headlines:[briefing],rival:false};
  if (rivalHeadlines.length) return {headlines:rivalHeadlines,rival:true};
}

function cbcHeldJobs(player=state) {
  return allJobs.filter(job=>hiringMarket.get(job.id).owner===player.seat);
}

function cbcDeskAvailable() {
  return state?.current==='news' && !cbcHeldJobs().some(job=>job.venue==='news');
}

function cbcRivalTargets() {
  return players.filter(player=>player!==state).map(player=>({id:String(player.seat),label:playerDisplayName(player)}));
}

function cbcCorrectionCase() {
  const incident=cbcHeadlineCases.get(state.week);
  if (!incident || incident.through<state.week || incident.corrected) return null;
  const {venue}=incident;
  if ((state.home===venue && housingRules[venue]?.rent) || cbcHeldJobs().some(job=>job.venue===venue)) return incident;
  return null;
}

function cbcHardshipPayout() {
  const healthBonus=Math.min(4,Math.max(0,Math.ceil((90-state.health)/10)));
  const {mugging,theftLosses,injuries}=state.ledger;
  const recent=state.lastCbcHardshipWeek>=state.week-1 || mugging>0 || theftLosses?.length || injuries?.length;
  return 6+healthBonus+(recent?4:0);
}

function cbcActionBlock(id) {
  if (!Object.hasOwn(cbcDeskTicks,id) || !cbcDeskAvailable() || state.startedWeek!==state.week || locationActionBlocked()) {
    return 'Visit CBC during your active week to use the Press Desk.';
  }
  if (id==='rival' && !cbcRivalTargets().length) return 'Available in multiplayer games.';
  if (id==='correction' && !cbcCorrectionCase()) return 'You need an eligible headline to demand a correction.';
  if (state.ledger.cbcActions?.has(id)) return 'You already did this at CBC this week.';
  return id!=='rival' && actionTimeOverflow(cbcDeskTicks[id])?`You need ${format(cbcDeskTicks[id])} left this week.`:'';
}

function cbcJobSnapshot(job) {
  return job?{id:job.id,version:hiringMarket.get(job.id).version}:null;
}

function cbcLeadJob(player,hiredWeek) {
  const jobs=cbcHeldJobs(player).filter(job=>hiredWeek===undefined || hiringMarket.get(job.id).hiredWeek===hiredWeek);
  return jobs.reduce((lead,job)=>!lead || job.tier>lead.tier ||
    (job.tier===lead.tier && job.hourlyCents>lead.hourlyCents)?job:lead,null);
}

function queueCbcNotice(player,title,detail,recoveryWeeks) {
  (player.pendingCbcNotices??=[]).push({title,detail,recoveryWeeks});
}

function payCbcSource(amount) {
  state.cash=roundCurrency(state.cash+amount);
}

function runCbcAction(id,targetId,random=Math.random) {
  if (cbcActionBlock(id)) return null;
  const ticks=cbcDeskTicks[id];
  const rivals=id==='rival'?players.filter(player=>player!==state):[];
  const rival=rivals.find(player=>String(player.seat)===targetId);
  const employer=id==='tip'?cbcLeadJob(state):null;

  if (id==='rival' && actionTimeOverflow(ticks)) {
    const speech="You don't have enough time this week for us to investigate.";
    return {message:speech,speech};
  }
  if (id==='rival' && !rival) {
    const speech="Who's the story about?";
    return {message:speech,speech};
  }
  if (id==='tip' && !employer) {
    spendActionTime(ticks,'Last week’s visit to CBC News');
    const speech='You have no job! What a waste of time!';
    return {message:speech,speech};
  }

  spendActionTime(ticks,'Last week’s visit to CBC News');
  (state.ledger.cbcActions??=new Set()).add(id);
  if (employer) {
    cbcTips.push({week:state.week+1,seller:state,job:cbcJobSnapshot(employer)});
    payCbcSource(cbcTipPayout);
    return {message:`CBC paid you ${money(cbcTipPayout)} for a tip about ${fullName(employer.venue)}.`,
      speech:'We’ll check the tip before it goes to air.'};
  }
  if (id==='sob') {
    const amount=cbcHardshipPayout();
    payCbcSource(amount);
    queueCbcNotice(state,`CBC Profiles ${playerDisplayName(state)}`,'CBC named you in its local hardship story.');
    return {message:`CBC paid you ${money(amount)} and will name you in your next week-start news.`,
      speech:'We can pay for your time. Can we get a shot of you looking out the window?'};
  }
  if (id==='correction') {
    const incident=cbcCorrectionCase();
    const shortened=random()<0.5;
    incident.corrected=true;
    incident.through+=shortened?-1:1;
    if (incident.emergency && hiringMarket.get(incident.jobId)?.emergency===incident.emergency) {
      incident.emergency.through=incident.through;
    }
    const change=shortened?'shortened':'extended';
    return {message:`Coverage of ${fullName(incident.venue)} was ${change} by one week.`,
      speech:shortened?'Your correction made the evening edition.':'Your correction put the story back on the front page.'};
  }

  cbcRivalStories.push({week:state.week+1,seller:state,rival});
  return {message:'CBC accepted your tip for investigation.',speech:'We’ll look into it and let you know what we find.'};
}

function resolveCbcTips(week,canPublish,random,canProtest=previousRoadScene==='clear') {
  const tips=cbcTips.splice(0).filter(tip=>tip.week===week);
  if (!tips.length) return null;
  if (!canPublish) {
    for (const {seller} of tips) queueCbcNotice(seller,'CBC employer tip','Other news took priority. CBC passed on your tip.');
    return null;
  }
  const selected=tips[Math.floor(random()*tips.length)];
  for (const tip of tips) {
    if (tip!==selected) queueCbcNotice(tip.seller,'CBC employer tip','The desk passed on your tip in a crowded week.');
  }
  const {seller,job:snapshot}=selected;
  const job=jobById.get(snapshot.id);
  const chance=0.16+0.02*(job.tier-1);
  const roll=random();
  if (roll>=chance && roll<chance+0.25) {
    seller.jobs.lastFalseTip=week;
    queueCbcNotice(seller,'CBC employer tip','Your tip proved false. A mark was added to your work record.');
    return null;
  }
  if (roll>=chance || hiringMarket.get(job.id).permanentlyClosed) {
    queueCbcNotice(seller,'CBC employer tip','The desk closed your file without publishing the story.');
    return null;
  }

  const {venue}=job;
  const name=fullName(venue);
  const isHome=venue===housingRules.parkHome || Boolean(housingRules[venue]?.rent);
  const protest=random()<0.25 && canProtest && !isHome;
  const scandals=companyScandals.filter(event=>event.jobId!==job.id && jobById.get(event.jobId).venue===venue);
  const scandal=scandals[Math.floor(random()*scandals.length)];
  const dismissed=random()<0.20?dismissJobSnapshot(seller,snapshot):null;
  const headline=cbcEmployerHeadlines[Math.floor(random()*cbcEmployerHeadlines.length)](name);
  const outcome=dismissed
    ?`${name} traced the tip to you and dismissed you as ${dismissed.title}.`
    :`CBC published your tip about ${name}.`;
  queueCbcNotice(seller,'CBC employer tip',outcome+(protest?' Protests closed the workplace and its street this week.':''));
  if (protest) return {headline:`${headline}. Protests Erupt`,venue,workplaceProtest:true};
  return {...scandal,headline,venue};
}

function resolveCbcRivalStories(week,canRun,random=Math.random) {
  const byTarget=new Map();
  for (const story of cbcRivalStories.splice(0)) {
    if (story.week>week) {
      cbcRivalStories.push(story);
      continue;
    }
    if (!canRun) {
      queueCbcNotice(story.seller,`Your Tip About ${playerDisplayName(story.rival)}`,
        'Other news took priority. CBC dropped your tip.');
      continue;
    }
    if (!byTarget.has(story.rival)) byTarget.set(story.rival,[]);
    byTarget.get(story.rival).push(story);
  }

  const headlines=[];
  for (const [rival,stories] of byTarget) {
    const name=playerDisplayName(rival);
    const sources=new Set(stories.map(({seller})=>seller.seat)).size;
    const confirmedChance=Math.min(0.65,1/3+0.08*(sources-1));
    // Split the remaining chance evenly between retraction and no story.
    const airingChance=(1+confirmedChance)/2;
    const roll=random();
    if (roll>=airingChance) {
      for (const {seller} of stories) queueCbcNotice(seller,`Your Tip About ${name}`,'CBC finds no grounds for the story.');
      continue;
    }
    const headline=cbcRivalHeadlines[Math.floor(random()*cbcRivalHeadlines.length)];
    headlines.push(headline(name));
    rival.cbcRivalFollowUp={week:week+1,confirmed:roll<confirmedChance,job:cbcJobSnapshot(cbcLeadJob(rival))};
  }
  return headlines;
}

function cbcHiringWeeks(tier,random) {
  const [min,max]=cbcHiringRanges[tier-1];
  const weeks=min+Math.floor(random()*(max-min+1));
  const setting=matchSetup?.cbcPenalty??'standard';
  return Math.max(1,Math.round(weeks*cbcHiringMultipliers[setting]));
}

function resolveCbcRivalFollowUps(players,week,random=Math.random) {
  for (const player of players) {
    const followUp=player.cbcRivalFollowUp;
    if (followUp?.week!==week) continue;
    delete player.cbcRivalFollowUp;
    if (!followUp.confirmed) {
      const job=jobById.get(followUp.job?.id);
      let amount=0;
      if (random()<0.8) {
        // Seventy percent of a 30-hour week is 21 hours of base wages.
        amount=job?job.hourlyCents*21*cbcHiringWeeks(job.tier,random)/100:25;
      }
      player.cbcRetractionAmount=amount;
      continue;
    }
    const newJob=cbcLeadJob(player,week-1);
    const job=dismissJobSnapshot(player,newJob?cbcJobSnapshot(newJob):followUp.job)
      ??dismissJobSnapshot(player,cbcJobSnapshot(cbcLeadJob(player)));
    const title='Fallout From the CBC Report';
    if (!job) {
      queueCbcNotice(player,title,'Luckily, you have no job to lose, but it may take some time before your reputation recovers.');
      continue;
    }
    const duration=cbcHiringWeeks(job.tier,random);
    const blocks=player.jobs.cbcTierBlocks??=new Map();
    const through=Math.max(blocks.get(job.tier)??0,week+duration-1);
    blocks.set(job.tier,through);
    queueCbcNotice(player,title,
      `You lost your ${job.title} job at ${fullName(job.venue)}. It may take some time before your reputation recovers.`,through-week+1);
  }
}
