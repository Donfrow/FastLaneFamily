'use strict';

function canViewJobOffers(source='computer') {
  if (!state || matchWinner || state.trip || state.pendingFare || $('handoff').open ||
      $('match-setup').open || state.startedWeek!==state.week) return false;
  if (source==='phone') {
    return $('shop-dialog').open && locationPanelMode==='phone-jobs' && !smartPhoneServiceBlock({allowPark:true});
  }
  return source==='computer' && Boolean(onlineAccess());
}

function jobNoticeForBoard() {
  if (!state.jobs.notice) return '';
  if (onlineAccess()) return messageText(state.jobs.notice);
  return !smartPhoneServiceBlock({allowPark:true})
    ? 'Check Jobs on your phone or use a computer for your application update.'
    : 'Use a computer for your online application update.';
}

function updateJobOfferControls() {
  const computer=canViewJobOffers();
  const phone=canViewJobOffers('phone');
  const count=computer || phone?onlineJobOffers().length:0;
  const label=count?`Job Offers (${count})`:'Job Offers';
  const launcher=$('open-job-offers');
  const venueLauncher=$('shop-job-offers');
  launcher.hidden=!computer;
  launcher.textContent=label;
  venueLauncher.hidden=!phone && (!computer || (!count && locationPanelMode!=='online' && !$('job-offers-dialog').open));
  const repository=repositoryJobOffersPanel();
  venueLauncher.textContent=repository?'Applications':label;
  venueLauncher.setAttribute('aria-controls',repository?'repository-job-offers':'job-offers-dialog');
}

function repositoryJobOffersPanel() {
  const shop=$('shop-dialog');
  return shop.open && locationPanelMode==='online' && shop.hasAttribute('data-repository-computer')?$('repository-job-offers'):null;
}

function renderJobOffers(panel,source,message='') {
  const player=state;
  const {week}=player;
  const offers=onlineJobOffers(player);
  const list=panel.querySelector('ul');
  const status=panel.querySelector('[role="status"]');
  const inline=panel.id==='repository-job-offers';
  const entries=offers.map(({id})=>({id,outcome:'Offered'}));
  if (inline) {
    entries.push(...player.jobs.pending.map(({id})=>({id,outcome:'Pending'})));
    for (const [id,{status,decision}] of player.jobs.onlineResults) entries.push({id,outcome:status,decision});
  }
  panel.querySelector('p').textContent=offers.length
    ? (inline?'Accept one by week’s end. Other offers close.'
      :'Offers expire when you end the week. Accepting one closes your other offers for this week.')
    : message || entries.length?'':inline?'No applications to show.':'No open job offers.';
  status.textContent=message;
  list.replaceChildren(...entries.map(({id,outcome,decision})=>{
    const job=jobById.get(id);
    const row=document.createElement('li');
    const description=document.createElement('div');
    const title=document.createElement('strong');
    title.textContent=job.title;
    const terms=document.createElement('p');
    terms.className='subtext';
    terms.textContent=`${fullName(job.venue)} · ${hourlyWage(job)}`;
    description.append(title,terms);
    row.append(description);
    if (inline) {
      const applicationStatus=document.createElement('p');
      applicationStatus.className='application-status';
      applicationStatus.textContent=outcome;
      description.append(applicationStatus);
      if (decision) appendJobRefusalDetails(description,decision);
    }
    if (outcome!=='Offered') return row;
    const accept=document.createElement('button');
    accept.type='button';
    accept.className='action';
    accept.dataset.jobOffer=id;
    accept.textContent='Accept';
    accept.setAttribute('aria-label',`Accept ${job.title} at ${fullName(job.venue)}`);
    accept.addEventListener('click',()=>{
      const open=inline?!panel.hidden && panel===repositoryJobOffersPanel():panel.open;
      if (!open || !canViewJobOffers(source) || state!==player || state.week!==week) return;
      const result=acceptOnlineJobOffer(id,player,week,source);
      render();
      if ($('shop-dialog').open) renderShop(shopMessage);
      renderJobOffers(panel,source,result.message);
      (list.querySelector('button')??panel.querySelector('header button')).focus();
    });
    row.append(accept);
    return row;
  }));
}

function openJobOffers(source='computer') {
  const dialog=$('job-offers-dialog');
  if (dialog.open || !canViewJobOffers(source)) return;
  closeRepositoryJobOffers();
  renderJobOffers(dialog,source);
  dialog.showModal();
}

function openShopJobOffers() {
  const panel=repositoryJobOffersPanel();
  const source=locationPanelMode==='phone-jobs'?'phone':'computer';
  if (!panel) {
    openJobOffers(source);
    return;
  }
  const catalog=$('shop-catalog');
  if (!canViewJobOffers(source) || catalog.inert || $('job-offers-dialog').open) return;
  renderJobOffers(panel,source);
  panel.hidden=false;
  catalog.inert=true;
  $('close-repository-job-offers').focus({preventScroll:true});
}

function closeRepositoryJobOffers(restoreFocus=false) {
  const panel=$('repository-job-offers');
  if (!panel || panel.hidden) return false;
  panel.hidden=true;
  panel.querySelector('ul').replaceChildren();
  panel.querySelector('[role="status"]').textContent='';
  $('shop-catalog').inert=false;
  if (restoreFocus) $('shop-job-offers').focus({preventScroll:true});
  return true;
}

function closeJobOffers() {
  const dialog=$('job-offers-dialog');
  if (dialog.open) dialog.close();
  $('job-offer-list').replaceChildren();
  $('job-offers-status').textContent='';
}

function initJobOffers() {
  $('open-job-offers').addEventListener('click',()=>openJobOffers());
  $('shop-job-offers').addEventListener('click',openShopJobOffers);
  $('close-repository-job-offers')?.addEventListener('click',()=>closeRepositoryJobOffers(true));
  $('job-offers-dialog').addEventListener('close',event=>{
    if (event.currentTarget.open) return;
    closeJobOffers();
    updateJobOfferControls();
  });
}
