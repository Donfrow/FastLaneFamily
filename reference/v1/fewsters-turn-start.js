'use strict';

const weekendTiers=[
  {rates:[4,6],stories:[
    ['Community Yard Sale','You bought a fondue set. It came with a handwritten warning about cheese.'],
    ['Sunday at the Flea Market','You haggled for an hour. The seller threw in a clock so you could see how long it took.'],
    ['The Pancake Breakfast','The syrup ran out. Someone proposed a moment of silence.','high-ground-coffee-background.png']
  ]},
  {rates:[8,10,12],stories:[
    ['Competitive Bingo','You bought a second card to improve your odds. It won the first card’s respect.'],
    ['Miniature Golf','Your ball took the windmill personally. The windmill declined to comment.'],
    ['A Night at the Movies','You got popcorn for the trailers. The feature got the kernels.','cinemeh-background.png']
  ]},
  {rates:[14,16],stories:[
    ['A Table at BJ’s Tavern','The server asked if you wanted to see the dessert menu. You said yes with the confidence of someone who hadn’t seen the bill.','bjs-tavern-background.png'],
    ['The Pottery Workshop','You paid for a two-hour lesson. The instructor called your bowl a bold new interpretation of a spoon rest.'],
    ['Private Karaoke Booth','You booked a private room so nobody would hear you. The room shared a wall with a birthday party.']
  ]}
];
const weekendRolls=weekendTiers.flatMap(tier=>tier.rates.map(rate=>({tier,rate})));

const turnStartScenes={
  weekend:'riverside-park.png',
  'cbc-news':'cbc-news-background.png',
  chauffeur:'chauffeur-unavailable.png',
  delivery:'warehouse-background.png',
  health:'hospital-background.png',
  hours:'hours-lost.png',
  repair:'dented-daves-background.png',
  spoilage:'food-spoilage.png'
};

const workplaceNoticeScenes={
  'bank':'trustydollars-background.png',
  'bare':'bare-necessities-background.png',
  'best':'best-buyish-background.png',
  'box-factory':'box-factory-background.png',
  'bud':'budtenders-background.png',
  'bulk':'bulkco-background.png',
  'casino':'casino-cage-background.png',
  'cinema':'cinemeh-background.png',
  'corner':'corner-stop-background.png',
  'cracker-factory':'cracker-factory-background.png',
  'dave':'dented-daves-background.png',
  'dollar':'dollarish-checkout-background.png',
  'employment':'employment-office-background.png',
  'gated':'gated-community-exterior.png',
  'hernias-lumber':'hernias-lumber-background.png',
  'hospital':'hospital-background.png',
  'leaky':'leaky-background.png',
  'library':'library-background.png',
  'liquor':'hops-and-scotch-background.png',
  'news':'cbc-news-background.png',
  'pawn':'pawn-again-exterior.png',
  'pizza':'high-ground-coffee-background.png',
  'poutine':'poutine-palace-background.png',
  'river-park':'riverside-park.png',
  'slum':'slum-apartments-exterior.png',
  'south-market':'knechtels-background.png',
  'tavern':'bjs-tavern-background.png',
  'techno':'techno-bros-background.png',
  'threads':'threads-background.png',
  'tom':'tom-hurtins-background.png',
  'uni':'bovine-university-background.png',
  'wally':'wallymart-checkout-background.png',
  'warehouse':'warehouse-background.png',
  'west-park':'west-end-park-worn.png',
};

let turnStartPages=[];
let turnStartPage=0;
let newspaperTimer;
let turnStartAudio=null;

function stopTurnStartAudio() {
  turnStartAudio?.pause();
  turnStartAudio=null;
}

function syncTurnStartMusic() {
  stopTurnStartAudio();
  const {turnStart,turnTheme}=$('handoff').dataset;
  if (turnTheme==='weekend') {
    turnStartAudio=startGameAudio(`${gameAudioDirectory}weekend.mp3`,0.8);
  } else if (turnStart==='news' || turnTheme==='cbc-news') {
    turnStartAudio=startGameAudio(`${gameAudioDirectory}cbcnews.mp3`,0.3,{loop:true});
  }
}

function turnStartBudget(cash) {
  const cents=Math.max(0,Math.round(cash*100));
  const spendable=Math.max(0,cents-2000);
  return {cents,spendable,automatic:Math.min(spendable,Math.floor(cents/5))};
}

function settleWeekend(player,budget,random=Math.random) {
  // Use the original rates to pick the story tier, then roll the charge within its range.
  const basis=Math.min(budget.cents,50000);
  const affordable=weekendRolls.filter(({rate})=>Math.floor(basis*rate/100)<=budget.spendable);
  const tier=affordable[Math.floor(random()*affordable.length)]?.tier??weekendTiers[0];
  const minimum=Math.min(Math.floor(basis*tier.rates[0]/100),budget.spendable);
  const maximum=Math.min(Math.floor(basis*tier.rates.at(-1)/100),budget.spendable);
  const charge=minimum+Math.floor(random()*(maximum-minimum+1));
  const [title,detail,scene]=charge?tier.stories[Math.floor(random()*tier.stories.length)]:[
    'The Library Screened a Movie','The projector froze during the chase. Everyone agreed the car was probably fine.'
  ];
  player.cash=roundCurrency(player.cash-charge/100);
  player.ledger.weekendSpending=charge/100;
  return {title,detail,scene,lines:[`Weekend spending ${money(charge/100)}`],charge};
}

function queueHoursLost(ticks,reason) {
  if (ticks<=actionTimeEpsilon) return;
  const losses=state.pendingHoursLost??=new Map();
  losses.set(reason,(losses.get(reason)??0)+ticks);
}

function hoursLostNotices() {
  const losses=state.pendingHoursLost;
  delete state.pendingHoursLost;
  if (!losses?.size) return [];
  const lines=[...losses].map(([reason,ticks])=>{
    const duration=format(ticks).replace(/ h$/,Math.abs(ticks-2)<actionTimeEpsilon?' hour':' hours');
    return `You lost ${duration} this week ${reason}.`;
  });
  if (state.actionTimeCarryover>actionTimeEpsilon) {
    lines.push(`${format(state.actionTimeCarryover)} still carries forward from earlier actions.`);
  }
  return [{lines}];
}

function prepareTurnStartTime(ledger,{penalty,hungerHealthLoss=0}) {
  state.ticks=WEEKLY_TICKS;
  const hungerPoints=Number(hungerHealthLoss.toFixed(2));
  const hungerImpact=showStatInfo() && hungerHealthLoss>0
    ?`, and your health dropped by ${hungerPoints || 'less than 0.01'} ${hungerPoints===1?'point':'points'}`:'';
  const losses=[
    [penalty,`because you didn’t eat enough last week${hungerImpact}`],
    ...itemTimePenalties(ledger).map(([reason,ticks])=>[ticks,reason]),
    [ledger.clubFatigueTicks,'while recovering from late shifts last week']
  ];
  for (const [ticks,reason] of losses) {
    const used=Math.min(state.ticks,ticks??0);
    state.ticks-=used;
    queueHoursLost(used,reason);
  }
}

function deliveryNotices() {
  const rows=takeTurnStartNotices('pendingDeliveryNotices');
  const failures=rows.filter(row=>row.missedItem);
  if (!failures.length) return rows;
  const items=new Map();
  for (const {missedItem:{id,name}} of failures) {
    const entry=items.get(id)??{name,count:0};
    entry.count+=1;
    items.set(id,entry);
  }
  const lines=[...items.values()].map(({name,count})=>`Missed/Stolen delivery of ${count} × ${name}.`);
  lines.push('No Refunds',...new Set(failures.flatMap(row=>row.lines)));
  return [{lines},...rows.filter(row=>!row.missedItem)];
}

function takeTurnStartNotices(queue) {
  return state[queue]?.splice(0)??[];
}

function rentDueNotices() {
  if (!rentIsDue()) return [];
  const lines=[`Rent due ${money(state.contractRent)}`];
  if (state.currentRentDebt) lines.push(`Overdue rent ${money(state.currentRentDebt)}`);
  return [{
    title:fullName(state.home),
    detail:'Rent is collected at the end of this week.',
    scene:state.home==='slum'?'slum-apartments-exterior-vga.png':'gated-community-exterior.png',
    lines
  }];
}

function settleChauffeurTurnStart() {
  const missedRenewal=savedTravelChoice()==='chauffeur' && !hireWeeklyChauffeur();
  const rows=missedRenewal?[{
    detail:'You do not have enough money to pay the chauffeur this week.',
    lines:['Travel will use the fastest available method for each trip.']
  }]:[];
  return ['chauffeur','Chauffeur Unavailable',rows];
}

function showPrivateTurnStartPages(pages) {
  turnStartPages=pages.filter(([, , rows])=>rows.length);
  turnStartPage=0;
  if (turnStartPages.length) renderPrivateTurnStart();
  else setPlayableTurnView();
}

function showPrivateTurnStart() {
  if (state.week===1) {
    resolveRecurringFoodDelivery();
    state.startedWeekWithTime=state.ticks>actionTimeEpsilon;
    showPrivateTurnStartPages([settleChauffeurTurnStart()]);
    return;
  }
  const budget=turnStartBudget(state.cash);
  const weekend=settleWeekend(state,budget);
  const repair=settleTurnApplianceRepair((budget.automatic-weekend.charge)/100);
  trimFoodStock();
  resolveRecurringFoodDelivery();
  state.startedWeekWithTime=state.ticks>actionTimeEpsilon;
  if (state.cbcRetractionAmount!==undefined) {
    const amount=state.cbcRetractionAmount;
    delete state.cbcRetractionAmount;
    state.cash=roundCurrency(state.cash+amount);
    const compensation=amount?` As part of an agreement to settle the matter, CBC paid you ${money(amount)} in compensation.`:'';
    queueCbcNotice(state,'CBC Retracts Its Story',`CBC has retracted its story about you.${compensation}`);
  }
  const lottery=state.pendingLotteryResult;
  delete state.pendingLotteryResult;
  showPrivateTurnStartPages([
    ['weekend','What You Did This Weekend',[weekend]],
    ['cbc-news','CBC News',takeTurnStartNotices('pendingCbcNotices')],
    ['rent','Rent Is Due',rentDueNotices()],
    settleChauffeurTurnStart(),
    ['housing','Housing',takeTurnStartNotices('pendingHousingNotices')],
    ['employment','Employment',[...takeTurnStartNotices('pendingEmploymentNotices'),...watchedJobOpeningNotices()]],
    ['delivery','Missed Deliveries',deliveryNotices()],
    ['health','Health & Doctor',takeTurnStartNotices('pendingHealthNotices')],
    ['hours','Hours Lost',hoursLostNotices()],
    ['repair','Appliance Repairs',repair?[repair]:[]],
    ['spoilage','Food Spoilage',takeTurnStartNotices('pendingSpoilage')],
    ['lottery','You Won the Lottery!',lottery?[lottery]:[]]
  ]);
}

function appendTurnStartText(parent,tag,value,className) {
  const element=document.createElement(tag);
  element.textContent=value;
  if (className) element.className=className;
  parent.append(element);
}

function workplaceNoticeImage(venue) {
  const portrait=document.querySelector(`[data-portrait-scene="${venue}"] .location-portrait-background`);
  if (portrait) return portrait.getAttribute('src');
  const scenery=typeof locationScenery==='undefined'?null:locationScenery[venue]?.src;
  const fallback=workplaceNoticeScenes[venue];
  return scenery || (fallback?`./location-art/${fallback}`:null);
}

function setTurnStartScene(scene,workplace) {
  const image=$('turn-start-art').firstElementChild;
  image.hidden=true;
  const source=(workplace && workplaceNoticeImage(workplace)) || (scene && `./location-art/${scene}`);
  if (!source) {
    image.removeAttribute('src');
    return;
  }
  image.setAttribute('src',source);
  // A rapid Continue can change the scene before this image has decoded.
  image.decode().then(()=>{
    if (image.getAttribute('src')===source) image.hidden=false;
  },()=>{});
}

function renderPrivateTurnStart() {
  const [theme,title,rows]=turnStartPages[turnStartPage];
  const last=turnStartPage===turnStartPages.length-1;
  const content=$('turn-start-rows');
  content.replaceChildren();
  for (const row of rows) {
    const card=document.createElement('section');
    card.className='turn-start-card';
    if (theme==='lottery') card.classList.add('lottery-receipt');
    if (row.title) appendTurnStartText(card,'h3',row.title);
    if (theme==='lottery') appendTurnStartText(card,'strong',money(row.total),'lottery-total');
    if (row.detail) appendTurnStartText(card,'p',row.detail);
    for (const line of row.lines??[]) appendTurnStartText(card,'p',line,'turn-start-detail');
    if (row.recoveryWeeks && $('show-comprehensive-info')?.checked) {
      appendTurnStartText(card,'p',`Weeks to Recovery: ${row.recoveryWeeks}`,'turn-start-detail');
    }
    content.append(card);
  }
  $('turn-start-position').textContent=`${playerWeekPrefix(state)}Week ${state.week}`;
  $('turn-start-summary').hidden=!last;
  if (last) {
    $('turn-start-cash').textContent=money(state.cash);
    $('turn-start-time').textContent=format(state.ticks);
  }
  $('handoff').dataset.turnTheme=theme;
  $('handoff').toggleAttribute('data-event-featured-art',['chauffeur','employment','hours','lottery'].includes(theme));
  const art=$('turn-start-art');
  art.querySelector('.lottery-portrait')?.remove();
  setTurnStartScene(rows[0].scene??turnStartScenes[theme],rows[0].workplace);
  if (theme==='lottery') {
    const portrait=document.createElement('div');
    portrait.className='lottery-portrait';
    if (typeof createVgaPlayerPortrait==='function') portrait.append(createVgaPlayerPortrait(state.appearance));
    portrait.append(createLotteryRain());
    art.append(portrait);
  }
  showTurnStartDialog('private',title,last?'Start Week':'Continue');
  syncTurnStartMusic();
  if (theme==='rent') playGameSound('rentdue');
  if (theme==='hours') playGameSound('hourslost');
  if (theme==='lottery') playGameSound('lottery');
  content.scrollTop=0;
}

function showTurnStartDialog(mode,title,action) {
  const dialog=$('handoff');
  const ready=$('ready');
  clearTimeout(newspaperTimer);
  if (!dialog.open) setView('overview');
  dialog.dataset.turnStart=mode;
  dialog.toggleAttribute('data-public-handoff',mode==='news' && players.length>1);
  $('handoff-title').textContent=title;
  $('round-newspaper').hidden=mode!=='news';
  $('turn-start-position').hidden=$('turn-start-rows').hidden=mode!=='private';
  $('turn-start-art').hidden=mode!=='private';
  if (mode!=='private') {
    $('turn-start-summary').hidden=true;
    delete dialog.dataset.turnTheme;
    dialog.removeAttribute('data-event-featured-art');
    setTurnStartScene(null);
  }
  $('recap').hidden=true;
  ready.disabled=false;
  ready.textContent=action;
  positionEventWindow(!dialog.open || mode==='private' && turnStartPage===0);
  if (!dialog.open) dialog.showModal();
  $('handoff-title').focus({preventScroll:true});
}

function setPlayableTurnView() {
  if ($('start-turns-on-city-map').checked) setView('overview');
  else if (typeof vgaTester!=='undefined' && vgaTester) setView('player');
  startMapMusic();
}

function positionEventWindow(revealMap=false) {
  const dialog=$('handoff');
  if (!['private','news'].includes(dialog.dataset.turnStart)) return;
  const map=$('map-world');
  let bounds=visibleMapBounds();
  if (revealMap && bounds.bottom-bounds.top<Math.min(340,map.clientHeight,document.documentElement.clientHeight-16)) {
    map.scrollIntoView({block:'nearest',inline:'nearest',behavior:'instant'});
    bounds=visibleMapBounds();
  }
  const {left,right,top,bottom}=bounds;
  if (right<=left || bottom<=top) return;
  dialog.style.setProperty('--event-map-x',`${(left+right)/2}px`);
  dialog.style.setProperty('--event-map-y',`${(top+bottom)/2}px`);
  dialog.style.setProperty('--event-map-width',`${right-left}px`);
  const height=bottom-top;
  dialog.style.setProperty('--event-map-height',`${height}px`);
  dialog.toggleAttribute('data-event-compact',height<=330);
  dialog.toggleAttribute('data-event-scroll',height<=220);
}

function openRoundBriefing() {
  const briefing=prepareRoundBriefing(players,state.week);
  if (!briefing) return false;
  const paper=$('round-newspaper');
  const list=$('round-notices');
  list.replaceChildren();
  if (briefing.rival) {
    const page=newspaperFrontPage(state.week,briefing.headlines);
    page.tabIndex=0;
    paper.append(page);
  } else {
    for (const notice of briefing.headlines) appendTurnStartText(list,'li',notice);
  }
  paper.classList.remove('is-spinning');
  showTurnStartDialog('news','CBC News','Continue');
  syncTurnStartMusic();
  if (!reducedMotion.matches) {
    $('ready').disabled=true;
    paper.classList.add('is-spinning');
    newspaperTimer=setTimeout(finishNewspaperEntrance,1100);
  }
  return true;
}

function finishNewspaperEntrance() {
  if ($('handoff').dataset.turnStart==='news') $('ready').disabled=false;
}

function resetTurnStartDialog() {
  clearTimeout(newspaperTimer);
  stopTurnStartAudio();
  turnStartPages=[];
  turnStartPage=0;
  $('turn-start-rows').replaceChildren();
  $('turn-start-cash').textContent='';
  $('turn-start-time').textContent='';
  $('round-notices').replaceChildren();
  $('round-newspaper').querySelector('.newspaper-front-page')?.remove();
  $('handoff').removeAttribute('data-turn-start');
  $('handoff').removeAttribute('data-turn-theme');
  $('handoff').removeAttribute('data-public-handoff');
  $('handoff').removeAttribute('data-event-compact');
  $('handoff').removeAttribute('data-event-scroll');
  $('handoff').removeAttribute('data-event-featured-art');
  $('turn-start-art').hidden=true;
  $('turn-start-art').querySelector('.lottery-portrait')?.remove();
  setTurnStartScene(null);
  if ($('handoff').open) $('handoff').close();
}

function initTurnStartDialog() {
  const dialog=$('handoff');
  const ready=$('ready');
  const art=document.createElement('figure');
  art.id='turn-start-art';
  art.hidden=true;
  art.setAttribute('aria-hidden','true');
  const image=document.createElement('img');
  image.alt='';
  image.hidden=true;
  art.append(image);
  $('turn-start-rows').after(art);
  const reposition=()=>positionEventWindow();
  new ResizeObserver(reposition).observe($('map-world'));
  window.addEventListener('resize',reposition);
  window.addEventListener('scroll',reposition,{passive:true});
  dialog.addEventListener('cancel',event=>event.preventDefault());
  $('round-newspaper').addEventListener('animationend',finishNewspaperEntrance);
  reducedMotion.addEventListener('change',event=>{
    if (event.matches) finishNewspaperEntrance();
  });
  dialog.addEventListener('keydown',event=>{
    if (!['Enter',' '].includes(event.key)) return;
    if (event.repeat) event.preventDefault();
    else if (event.key==='Enter' && event.target===$('handoff-title')) {
      event.preventDefault();
      if (!ready.disabled) ready.click();
    }
  });
  function advance() {
    const mode=dialog.dataset.turnStart;
    if (mode==='private' && turnStartPage+1<turnStartPages.length) {
      turnStartPage+=1;
      renderPrivateTurnStart();
      return;
    }
    resetTurnStartDialog();
    if (mode==='private') {
      setPlayableTurnView();
      if (state.recap) renderSavedRecap();
    } else beginPlayerTurn();
    render();
    if (mode==='private' && [...state.jobs.onlineResults.values()].some(({status})=>status==='Denied')) {
      playGameSound('nojob');
    }
  }
  ready.addEventListener('click',event=>{
    if (event.detail<=1 && dialog.open && !ready.disabled) advance();
  });
  dialog.addEventListener('click',event=>{
    if (event.detail!==1 || !dialog.open || event.target!==dialog) return;
    const {left,right,top,bottom}=dialog.getBoundingClientRect();
    if (event.clientX<left || event.clientX>right || event.clientY<top || event.clientY>bottom) advance();
  });
}
