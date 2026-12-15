'use strict';

const chauffeurWeeklyFee=1500;
const chauffeurFallbackModes=['rideshare','scooter','bike','walk'];

function hasJobChauffeur() {
  return townJobs.some(job=>job.chauffeur && ownsJob(job.id));
}

function hasComplimentaryChauffeur() {
  return state.demoChauffeur || hasJobChauffeur();
}

function chauffeurIsActive() {
  return Boolean(state.ledger.chauffeurFee) || hasComplimentaryChauffeur();
}

function chauffeurCashBlocked() {
  return state.cash<chauffeurWeeklyFee && !chauffeurIsActive();
}

function hireWeeklyChauffeur() {
  if (chauffeurIsActive()) return true;
  if (state.cash<chauffeurWeeklyFee) return false;
  state.cash=roundCurrency(state.cash-chauffeurWeeklyFee);
  state.ledger.chauffeurFee=chauffeurWeeklyFee;
  return true;
}

function chauffeurTravelRestriction() {
  if (chauffeurIsActive()) return '';
  if (chauffeurCashBlocked()) return `Need ${money(chauffeurWeeklyFee)} to hire the chauffeur for the week.`;
  return 'Hire a chauffeur in the phone’s Travel app.';
}

function savedTravelChoice() {
  return ['job','always'].includes(state.chauffeurPreference)?'chauffeur':state.savedTravelMode;
}

function preferredTravelMode() {
  return state.travelSelection?.mode??savedTravelChoice();
}

function usingChauffeurFallback() {
  return preferredTravelMode()==='chauffeur' && !chauffeurIsActive();
}

function availableChauffeurFallbacks() {
  return chauffeurFallbackModes.filter(mode=>!modeRestriction(mode));
}

function syncTravelMode() {
  if (state.trip) return;
  if (usingChauffeurFallback()) {
    state.mode=availableChauffeurFallbacks()[0];
    return;
  }
  const choices=[preferredTravelMode(),savedTravelChoice(),state.savedTravelMode,'scooter','bike','walk'];
  state.mode=choices.find(mode=>!modeRestriction(mode));
}

function commitTravelSelection() {
  if (!state.travelSelection) return;
  const {mode,always}=state.travelSelection;
  if (always) {
    state.chauffeurPreference=mode==='chauffeur'?'always':null;
    if (mode!=='chauffeur') state.savedTravelMode=mode;
  } else if (!always && mode===savedTravelChoice()) {
    state.chauffeurPreference=null;
    if (mode!=='chauffeur') state.savedTravelMode='walk';
  }
}

function selectTravelMode(mode) {
  if (!Object.hasOwn(movement,mode)) return false;
  if (mode==='chauffeur') {
    if (!hireWeeklyChauffeur()) return false;
  } else if (modeRestriction(mode)) return false;
  if (mode!==preferredTravelMode()) {
    commitTravelSelection();
    state.travelSelection={mode,always:true};
  }
  syncTravelMode();
  return true;
}

function setTravelModePersistence(always) {
  state.travelSelection={mode:preferredTravelMode(),always};
}

function finishTravelSelection() {
  commitTravelSelection();
  state.travelSelection=null;
  syncTravelMode();
}

function scooterTravelRestriction({short=false}={}) {
  const scooter=ownedScooter();
  if (!scooter) return short?'Requires E-scooter':'Buy an e-scooter at Wallymart, Discount Dave’s, or Bulkco.';
  if (state.brokenScooterId===scooter.id) return short?'needs repair':'Repair your e-scooter from your home inventory before riding.';
  if (state.current===housingRules.parkHome) return short?'unavailable at West End Park':'E-scooters are unavailable in West End Park.';
  return '';
}

function travelOptionStatus(mode,blocked) {
  if (mode==='chauffeur') {
    if (state.ledger.chauffeurFee) return 'paid this week';
    if (chauffeurIsActive()) return '';
    return `${money(chauffeurWeeklyFee)} per week`;
  }
  if (!blocked) return '';
  if (mode==='bike') return 'Requires Bike';
  if (mode==='scooter') return scooterTravelRestriction({short:true});
  if (!state.phone?.item.smart) return 'Requires Fewster Smart';
  if (state.current===housingRules.parkHome) return 'unavailable at West End Park';
  return 'needs working phone service';
}

function equipTravelPurchase(item) {
  const mode=item.scooterBreakChance?'scooter':item.bikeUnits?'bike':null;
  if (!mode) return '';
  if (mode==='bike' && (preferredTravelMode()==='scooter' || state.savedTravelMode==='scooter') && ownedScooter()) return '';
  state.savedTravelMode=mode;
  state.chauffeurPreference=null;
  state.travelSelection=null;
  syncTravelMode();
  return state.mode===mode?` Travel mode switched to ${movement[mode].label}.`:` Saved ${movement[mode].label} as your travel mode.`;
}

function closePhoneMenu() {
  for (const app of document.querySelectorAll('.phone-app-window[open]')) app.close();
  if ($('game-phone').open) $('game-phone').close();
}

const unavailablePhoneDeliveryArt=new Set();

function phoneDeliveryArtwork({item,venue},fallbackIcon='puber-eats-icon') {
  const art=document.createElement('div');
  art.className='food-delivery-item-art';
  art.setAttribute('aria-hidden','true');
  const fallback=document.createElement('span');
  fallback.className=`phone-app-icon ${fallbackIcon}`;
  art.append(fallback);
  const directory=shopProductSpriteDirectories[venue];
  if (!directory) return art;
  const path=`${directory}/${item.id}.png`;
  if (unavailablePhoneDeliveryArt.has(path)) return art;

  const image=document.createElement('img');
  image.alt='';
  image.loading='lazy';
  image.decoding='async';
  image.addEventListener('load',()=>{
    art.classList.add('has-art');
    fallback.remove();
  },{once:true});
  image.addEventListener('error',()=>{
    unavailablePhoneDeliveryArt.add(path);
    image.remove();
  },{once:true});
  art.append(image);
  image.src=path;
  return art;
}

function showPhonePage(page) {
  const dialog=$('game-phone');
  const pages={
    home:['phone-apps',''],
    travel:['phone-travel','Travel'],
    stats:['phone-current-stats','Current Stats'],
    services:['phone-services','Services'],
    settings:['game-settings','Game Settings']
  };
  if ($('phone-rent')) pages.rent=['phone-rent','Rent'];
  for (const [key,[id]] of Object.entries(pages)) $(id).hidden=key!==page;
  $('phone-screen-header').hidden=page==='home';
  $('phone-title').textContent=pages[page][1];
  if (page==='rent') {
    $('phone-rent-result').textContent='';
    const amount=$('phone-rent-amount');
    amount.value=amount.disabled?'':amount.max;
  }
  dialog.querySelector('.phone-screen').scrollTop=0;
  if (dialog.open) {
    const target=page==='travel'?$('mode'):page==='home'?dialog.querySelector('.phone-app'):$('phone-back');
    target.focus({preventScroll:true});
  }
}

function phoneRentTurnBlocked() {
  return !canPayRentByPhone() || matchWinner || state.trip || state.pendingFare ||
    $('handoff').open || $('match-setup').open || state.startedWeek!==state.week;
}

function renderPhoneRent() {
  const launcher=$('phone-rent-app');
  if (!launcher) return;
  const hasLease=Boolean(housingRules[state.home]?.rent);
  const busy=Boolean(phoneRentTurnBlocked());
  launcher.hidden=!canPayRentByPhone() || (!hasLease && !state.arrears);
  launcher.disabled=busy;
  if (launcher.hidden && !$('phone-rent').hidden) showPhonePage('home');
  $('phone-rent-bill').hidden=!hasLease;
  if (hasLease) {
    $('phone-rent-home').textContent=fullName(state.home);
    const short=state.cash<state.contractRent?' Not enough cash for this payment.':'';
    $('phone-rent-due').textContent=`Next rent: Week ${state.rentDueWeek}.${short}`;
    const pay=$('phone-pay-rent');
    pay.textContent=`Pay ${money(state.contractRent)}`;
    pay.disabled=busy || Boolean(short);
  }
  $('phone-rent-arrears').hidden=!state.arrears;
  const grace=rentGraceStatus();
  const deadline=grace?` Eviction deadline: End of Week ${grace.deadline}.`:'';
  $('phone-rent-arrears-balance').textContent=`Rent arrears: ${money(state.arrears)}.${deadline}`;
  const amount=$('phone-rent-amount');
  const max=roundHousingMoney(Math.min(state.cash,state.arrears));
  amount.max=amount.placeholder=max.toFixed(2);
  if (amount.valueAsNumber>max) amount.value=max>0?amount.max:'';
  amount.disabled=$('phone-pay-rent-arrears').disabled=busy || max<=0;
}

function renderPhoneMenu() {
  const waiting=$('handoff').open || $('match-setup').open || state.startedWeek!==state.week;
  const launcher=$('open-phone');
  $('cash').hidden=waiting;
  $('cash').textContent=waiting?'':`Cash ${money(state.cash)}`;
  launcher.disabled=waiting || Boolean(state.trip || matchWinner);
  if (launcher.disabled) closePhoneMenu();
  renderPhoneRent();

  const smart=Boolean(state.phone?.item.smart);
  const food=$('phone-food');
  const jobs=$('phone-job-search');
  food.hidden=!smart;
  const foodBlock=foodDeliveryAppBlock();
  food.disabled=Boolean(foodBlock);
  food.title=foodBlock || 'Open Puber Eats';
  if (jobs) {
    const jobsBlock=state.pendingFare || state.ledger.finalVenueAction
      ? 'Finish the current action before opening Jobs.'
      : smartPhoneServiceBlock({allowPark:true});
    jobs.hidden=!smart;
    jobs.disabled=Boolean(jobsBlock);
    jobs.title=jobsBlock || 'Browse jobs and offers';
  }
  const prime=$('phone-prime');
  if (prime) {
    prime.hidden=!state.phone || state.phone.item.offline;
    const primeBlock=primeDeliveryBlock();
    prime.disabled=Boolean(primeBlock);
    prime.title=primeBlock || 'Open Sherwood Prime';
  }
  const select=$('mode');
  for (const option of select.options) {
    const reason=modeRestriction(option.value);
    const blocked=option.value==='chauffeur'?chauffeurCashBlocked():Boolean(reason);
    const status=travelOptionStatus(option.value,blocked);
    option.disabled=blocked;
    option.title=blocked?reason:'';
    option.textContent=movement[option.value].label+(status?` (${status})`:'');
  }
  const preferred=preferredTravelMode();
  const usingFallback=usingChauffeurFallback();
  const canRehire=usingFallback && !chauffeurCashBlocked();
  select.value=canRehire?state.mode:preferred;
  const always=$('always-use-travel-mode');
  always.checked=state.travelSelection?.always??true;
  const fallback=$('phone-travel-fallback');
  fallback.hidden=!usingFallback;
  const fallbackGuidance=canRehire
    ? `Select Chauffeur again to hire for ${money(chauffeurWeeklyFee)} this week. The checkbox controls chauffeur renewal.`
    : 'Travel uses the fastest available method. The checkbox controls chauffeur renewal.';
  fallback.textContent=(always.checked?'Chauffeur remains your saved method. ':'')+fallbackGuidance;
  if (fallback.hidden) select.removeAttribute('aria-describedby');
  else select.setAttribute('aria-describedby',fallback.id);
}

function initPhoneAppDialog(app,launcher) {
  const closeApp=event=>{
    event.preventDefault();
    event.stopPropagation();
    app.close();
  };
  app.addEventListener('keydown',event=>{
    if (event.key==='Escape') closeApp(event);
  });
  app.addEventListener('cancel',closeApp);
  let backdropPress=null;
  const movedSinceBackdropPress=event=>backdropPress &&
    Math.hypot(event.clientX-backdropPress[0],event.clientY-backdropPress[1])>6;
  const onBackdrop=event=>{
    if (event.target!==app) return false;
    const bounds=app.getBoundingClientRect();
    return event.clientX<bounds.left || event.clientX>=bounds.right ||
      event.clientY<bounds.top || event.clientY>=bounds.bottom;
  };
  app.addEventListener('pointerdown',event=>{
    backdropPress=event.isPrimary && event.button===0 && onBackdrop(event)
      ?[event.clientX,event.clientY]:null;
  });
  app.addEventListener('pointermove',event=>{
    if (event.isPrimary && movedSinceBackdropPress(event)) backdropPress=null;
  });
  app.addEventListener('pointercancel',()=>{backdropPress=null;});
  app.addEventListener('close',()=>{
    backdropPress=null;
    const phone=$('game-phone');
    if (!phone.open || app.open) return;
    const target=launcher.disabled?phone.querySelector('.phone-app:not([hidden]):not(:disabled)'):launcher;
    target?.focus({preventScroll:true});
  });
  app.addEventListener('click',event=>{
    const dismiss=backdropPress && event.detail && onBackdrop(event) && !movedSinceBackdropPress(event);
    backdropPress=null;
    if (!dismiss) return;
    event.preventDefault();
    event.stopPropagation();
    closePhoneMenu();
    $('open-phone').focus({preventScroll:true});
  });
}

function initPhoneMenu() {
  const dialog=$('game-phone');
  installSettingsSearch($('game-settings'));
  const appDialogs=[
    [$('food-delivery-dialog'),$('phone-food'),()=>openFoodDelivery()],
    [$('prime-delivery-dialog'),$('phone-prime'),()=>openPrimeDelivery()]
  ].filter(([window,button])=>window && button);
  const phones=[dialog,...appDialogs.map(([window])=>window)];
  const map=$('map-world');
  const mapFrame=$('atlas');

  function positionOnMap() {
    const openPhones=phones.filter(phone=>phone.open);
    if (!openPhones.length) return;
    const bounds=map.getBoundingClientRect();
    const frame=mapFrame.getBoundingClientRect();
    const {clientWidth,clientHeight}=document.documentElement;
    const left=Math.max(0,bounds.left,frame.left);
    const top=Math.max(0,bounds.top,frame.top);
    const right=Math.min(clientWidth,bounds.right,frame.right);
    const bottom=Math.min(clientHeight,bounds.bottom,frame.bottom);
    const center=(start,end,dialogSize,viewportSize)=>{
      const midpoint=(start+end)/2;
      const inset=dialogSize/2+12;
      return Math.min(Math.max(midpoint,inset),viewportSize-inset);
    };
    const phoneHeight=Math.max(384,bottom-top-24);
    for (const phone of openPhones) {
      phone.style.setProperty('--phone-map-height',phoneHeight+'px');
      const x=center(left,right,phone.offsetWidth,clientWidth);
      const y=center(top,bottom,phone.offsetHeight,clientHeight);
      phone.style.setProperty('--phone-center-x',x+'px');
      phone.style.setProperty('--phone-center-y',y+'px');
    }
  }

  const observer=new ResizeObserver(positionOnMap);
  observer.observe(map);
  observer.observe(mapFrame);
  for (const phone of phones) observer.observe(phone);
  mapFrame.addEventListener('scroll',positionOnMap,{passive:true});
  window.addEventListener('scroll',positionOnMap,{passive:true});
  window.addEventListener('resize',positionOnMap);
  $('open-phone').addEventListener('click',()=>{
    if ($('open-phone').disabled || dialog.open) return;
    renderPhoneMenu();
    showPhonePage('home');
    dialog.showModal();
    positionOnMap();
    dialog.querySelector('.phone-app').focus({preventScroll:true});
  });
  $('always-use-travel-mode').addEventListener('change',event=>{
    if (!dialog.open || $('open-phone').disabled || event.target.disabled) return;
    setTravelModePersistence(event.target.checked);
    renderPhoneMenu();
  });
  $('phone-back').addEventListener('click',()=>{
    const leavingSettings=!$('game-settings').hidden;
    showPhonePage('home');
    if (leavingSettings) $('open-settings').focus({preventScroll:true});
  });
  for (const app of dialog.querySelectorAll('[data-phone-app]')) {
    app.addEventListener('click',()=>{
      if (!app.disabled && !app.hidden) showPhonePage(app.dataset.phoneApp);
    });
  }
  const rentPage=$('phone-rent');
  if (rentPage) {
    const canPay=()=>dialog.open && !rentPage.hidden && !phoneRentTurnBlocked();
    const receipt=$('phone-rent-result');
    $('phone-pay-rent').addEventListener('click',event=>{
      if (event.detail>1 || !canPay()) return;
      const message=payRentInAdvance({phone:true});
      if (!message) return;
      render();
      receipt.textContent=message;
    });
    $('phone-rent-arrears').addEventListener('submit',event=>{
      event.preventDefault();
      if (!canPay()) return;
      const amount=$('phone-rent-amount');
      const message=payHousingArrears(amount.valueAsNumber);
      if (!message) return;
      amount.value='';
      render();
      receipt.textContent=message;
      (amount.disabled?$('phone-back'):amount).focus({preventScroll:true});
    });
  }
  for (const [app,launcher,open] of appDialogs) {
    initPhoneAppDialog(app,launcher);
    launcher.addEventListener('click',()=>{
      if (!dialog.open || launcher.hidden || launcher.disabled) return;
      open();
      positionOnMap();
    });
  }
  const jobs=$('phone-job-search');
  jobs?.addEventListener('click',()=>{
    if (!dialog.open || jobs.disabled || jobs.hidden || $('open-phone').disabled) return;
    closePhoneMenu();
    openRemoteShop('phone-jobs');
  });
}
