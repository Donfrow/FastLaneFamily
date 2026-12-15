'use strict';

let matchIntroMusic=null;
let matchIntroMusicEnabled=true;

function updateMatchIntroControl() {
  const button=$('setup-music');
  button.disabled=!gameMusicEnabled();
  button.textContent=matchIntroMusic && !matchIntroMusic.paused?'Stop intro music':'Play intro music';
}

function playMatchIntroMusic() {
  updateMatchIntroControl();
  if (!gameMusicEnabled() || !matchIntroMusicEnabled || (matchIntroMusic && !matchIntroMusic.paused)) return;
  if (!matchIntroMusic) {
    matchIntroMusic=new Audio(`${gameAudioDirectory}introtheme.mp3`);
    matchIntroMusic.loop=true;
    matchIntroMusic.volume=0.3;
  }
  matchIntroMusic.play().then(updateMatchIntroControl,updateMatchIntroControl);
  updateMatchIntroControl();
}

function stopMatchIntroMusic() {
  if (matchIntroMusic) {
    matchIntroMusic.pause();
    matchIntroMusic.currentTime=0;
  }
  updateMatchIntroControl();
}

function initMatchIntroMusic() {
  const dialog=$('match-setup');
  function retryIntroAfterInteraction(event) {
    if (!event.isTrusted || !dialog.open || event.key==='Escape' ||
        event.target.closest('#setup-music, #start-match, #cancel-setup')) return;
    playMatchIntroMusic();
  }
  dialog.addEventListener('click',retryIntroAfterInteraction);
  dialog.addEventListener('keydown',retryIntroAfterInteraction);
  $('setup-music').addEventListener('click',()=>{
    matchIntroMusicEnabled=!matchIntroMusic || matchIntroMusic.paused;
    if (matchIntroMusicEnabled) playMatchIntroMusic();
    else stopMatchIntroMusic();
  });
  dialog.addEventListener('close',()=>{
    if (!dialog.open) {
      stopMatchIntroMusic();
      syncGameMusic();
    }
  });
  $('setup-form').addEventListener('submit',stopMatchIntroMusic,{capture:true});
}

function showMapCenteredMatchDialog(dialog) {
  const map=document.querySelector('[data-vga] #map-world') ?? $('atlas');
  const viewport=window.visualViewport;
  const events=new AbortController();
  const {signal}=events;
  const gutter=12;

  function positionDialog() {
    const {left,right,top,bottom}=map.getBoundingClientRect();
    const viewLeft=viewport?.offsetLeft ?? 0;
    const viewTop=viewport?.offsetTop ?? 0;
    const viewWidth=viewport?.width ?? document.documentElement.clientWidth;
    const viewHeight=viewport?.height ?? document.documentElement.clientHeight;
    const visibleLeft=Math.max(left,viewLeft);
    const visibleRight=Math.min(right,viewLeft+viewWidth);
    const centerX=(visibleLeft+visibleRight)/2;
    const visibleCenterY=(Math.max(top,viewTop)+Math.min(bottom,viewTop+viewHeight))/2;
    // Leave room for the dialog controls when the map is near a viewport edge.
    const room=Math.min(160,viewHeight/2);
    const centerY=Math.min(viewTop+viewHeight-room,Math.max(viewTop+room,visibleCenterY));
    const maxHeight=2*Math.min(centerY-viewTop,viewTop+viewHeight-centerY)-2*gutter;
    Object.assign(dialog.style,{
      position:'fixed',inset:'auto',margin:'0',
      left:`${centerX}px`,top:`${centerY}px`,transform:'translate(-50%, -50%)',
      maxWidth:`${visibleRight-visibleLeft-2*gutter}px`,maxHeight:`${maxHeight}px`
    });
  }

  positionDialog();
  dialog.showModal();
  const mapSize=new ResizeObserver(positionDialog);
  mapSize.observe(map);
  window.addEventListener('resize',positionDialog,{signal});
  window.addEventListener('scroll',positionDialog,{signal,passive:true});
  viewport?.addEventListener('resize',positionDialog,{signal});
  viewport?.addEventListener('scroll',positionDialog,{signal,passive:true});
  dialog.addEventListener('close',()=>{
    mapSize.disconnect();
    events.abort();
  },{once:true});
}

function showMatchSetupDialog() {
  stopGameMusic();
  showMapCenteredMatchDialog($('match-setup'));
  playMatchIntroMusic();
}

function playerDisplayName({name,seat}) {
  return name || `Player ${seat+1}`;
}

function playerWeekPrefix(player) {
  return players.length>1 || player.name?`${playerDisplayName(player)} · `:'';
}

const playerNameMaxLength=12;

function setupPlayerNameField(seat) {
  const label=document.createElement('label');
  label.className='setup-player-name';
  label.textContent=`Name (optional, up to ${playerNameMaxLength} characters)`;
  const input=document.createElement('input');
  Object.assign(input,{
    type:'text',name:'player-name',maxLength:playerNameMaxLength,
    placeholder:playerDisplayName({seat}),value:matchSetup?.names?.[seat]??''
  });
  label.append(input);
  return label;
}

function readSetupPlayerName(fieldset) {
  return Array.from(fieldset.querySelector('[name="player-name"]').value.trim()).slice(0,playerNameMaxLength).join('').trimEnd();
}

const matchGoals=[
  {id:'money',label:'Money',target:60},
  {id:'comfort',label:'Comfort',target:60},
  {id:'education',label:'Education',target:12},
  {id:'career',label:'Career',target:40}
];
const dollarsPerMoneyPoint=25;
const comfortByHome={slum:0,gated:10,'west-park':-20};
const durableGear=[...Object.values(shopCatalog).flat(),...clubCostumes]
  .filter(item=>item.kind==='gear' && !item.bikeUnits);

function playerScores(player,week=player.week) {
  const shares=[...player.bank.holdings].reduce((total,[ticker,count])=>total+count*stockQuote(ticker,week),0);
  const bestJob=allJobs.reduce((best,job)=>{
    if (hiringMarket.get(job.id).owner!==player.seat) return best;
    return !best || job.tier>best.tier || (job.tier===best.tier && job.hourlyCents>best.hourlyCents)?job:best;
  },null);
  const fleet=player.bikeFleet;
  const bikes=fleet?fleet.item.price*fleet.remaining/fleet.item.bikeUnits:0;
  const gear=durableGear.reduce((total,item)=>{
    const count=item.wearWeeks?workClothesCopies(player,item).length:gearCopyCount(player,item);
    return total+count*item.price;
  },0);
  const appliances=Object.values(player.appliances).reduce((total,item)=>total+(item.price??0),0);
  const phone=player.phone;
  const phoneValue=phone && !phone.cracked && !phone.batteryDead?phone.item.price:0;
  let spares=0;
  for (const [id,count] of player.packageSpares??[]) {
    spares+=(spareEquipmentItem(id)?.price??0)*count;
  }
  const belongings=roundCurrency((bikes+gear+appliances+phoneValue+spares)*0.5);
  const debt=roundCurrency(player.arrears+(player.bank.loan?.balance??0));
  const worth=roundCurrency(player.cash+player.bank.savings+shares+belongings-debt);
  const housingAdjustment=comfortByHome[player.home];
  const healthPenalty=Math.floor((100-player.health)/2);
  return {
    money:Math.max(0,Math.floor(worth/dollarsPerMoneyPoint)),worth,shares,belongings,debt,bestJob,housingAdjustment,healthPenalty,
    comfort:Math.max(0,Math.min(100,player.happiness+housingAdjustment-healthPenalty)),
    education:Math.max(0,educationScore(player)),
    career:Math.max(0,(bestJob?.tier??0)*10)
  };
}

function scoreRows(scores,targets) {
  return matchGoals.map(({id,label})=>{
    const row=document.createElement('li');
    const value=scores[id].toLocaleString('en-CA',{maximumFractionDigits:4});
    row.textContent=`${label} ${value} / ${targets[id]}`;
    row.dataset.met=String(scores[id]>=targets[id]);
    return row;
  });
}

function winningScores(player) {
  const scores=playerScores(player);
  return matchGoals.every(({id})=>scores[id]>=player.targets[id])?scores:null;
}

function renderPhoneStats(phone,scores) {
  const stats=$('phone-stats');
  const details=$('phone-stat-details');
  const unavailable=$('phone-stats-unavailable');
  const waiting=$('handoff').open || Boolean(unavailable && ($('match-setup').open || state.startedWeek!==state.week));
  stats.hidden=waiting || !phone || phone.cracked || phone.batteryDead;
  if (unavailable) unavailable.hidden=waiting || !stats.hidden;
  if (stats.hidden) {
    if (stats.tagName==='DETAILS') stats.open=false;
    $('phone-scores').replaceChildren();
    details.replaceChildren();
    return;
  }
  scores??=playerScores(state);
  $('phone-scores').replaceChildren(...scoreRows(scores,state.targets));
  const job=typeof workplaceJobs==='function'?workplaceJobs()[0]:scores.bestJob;
  const jobRow=document.createElement('li');
  jobRow.textContent=job?`Job: ${job.title} at `:'Job: Unemployed';
  if (job) {
    const workplace=document.createElement('button');
    workplace.type='button';
    workplace.className='stats-workplace';
    workplace.textContent=fullName(job.venue);
    workplace.addEventListener('click',()=>{
      if (!ownsJob(job.id) || (typeof canUseMapShortcut==='function' && !canUseMapShortcut())) return;
      closePhoneMenu();
      goTo(job.venue,false,{quick:true});
    });
    jobRow.append(workplace);
  }
  details.replaceChildren(jobRow,...[
    ['Net Worth',money(scores.worth)],
    ['Happiness',state.happiness],
    ['Health',formatHealth(state.health)]
  ].map(([label,value])=>{
    const row=document.createElement('li');
    row.textContent=`${label}: ${value}`;
    return row;
  }));
}

function debugLine(value) {
  const row=document.createElement('li');
  row.textContent=value;
  return row;
}

const debugPercent=chance=>`${(chance*100).toLocaleString('en-CA',{maximumFractionDigits:4})}%`;

function debugOdds() {
  const missing=weeklyMealsRemaining(state.ledger);
  const timePenalty=missing?foodRules.missedMealTicks:0;
  const lines=[
    roundHeadline() || 'No event this week.',
    weeklyDietPreview(),
    `Time lost with current meals: ${format(timePenalty)}. Auto Eat can change the final result.`,
    `Lottery prize odds: ${debugPercent(lottoPrizes.reduce((sum,prize)=>sum+prize.rolls,0)/lottoRolls)} per pack.`
  ];
  return lines.filter(Boolean).map(debugLine);
}

function debugVacancy(job) {
  const vacancy=hiringMarket.get(job.id);
  if (vacancy.owner===state.seat) return 'Held';
  if (vacancy.owner!==null) return 'Filled';
  if (state.jobs.pending.some(application=>application.id===job.id) ||
      state.jobs.seniorOfficePending.some(application=>application.id===job.id)) return 'Application pending';
  if (!jobOpeningAvailable(job)) return jobOpeningStatus(job);
  const refusal=jobQualificationBlock(job,true);
  return refusal?`Open\n${jobRefusalText(refusal)}`:'Open · Qualified';
}

function renderDebugScores() {
  const scores=playerScores(state);
  const job=scores.bestJob;
  const lines=[
    `Money · Cash ${money(state.cash)} + savings ${money(state.bank.savings)} + shares ${money(scores.shares)} + belongings ${money(scores.belongings)} − debt ${money(scores.debt)} = ${money(scores.worth)} net worth. One point per ${money(dollarsPerMoneyPoint)}, rounded down, with a minimum of 0.`,
    `Comfort · Happiness ${state.happiness}, housing ${signed(scores.housingAdjustment)}, low-Health penalty −${scores.healthPenalty}. Range 0–100.`,
    `Education · ${scores.education} points. Each university level studied earns one point, up to 100.`,
    `Health · ${formatHealth(state.health)}. Recovery limit ${formatHealth(healthRecoveryCap())}.`,
    job?`Career · ${job.title} at ${fullName(job.venue)}, Tier ${job.tier} × 10.`:'Career · Unemployed, 0 points.'
  ];
  $('debug-scores').replaceChildren(...scoreRows(scores,state.targets));
  $('debug-score-details').replaceChildren(...lines.map(debugLine));
}

function renderDebugExperience() {
  const eligible=new Set(presidentExperience.ids);
  const history=[...workExperienceByJob(state)].sort(([,a],[,b])=>b.weightedHours-a.weightedHours);
  const presidentHours=weightedWorkHours(job=>eligible.has(job.id)?1:0);
  const presidentProgress={title:canonicalCareerCategory(presidentExperience.title),done:presidentHours,required:careerExperienceThreshold(presidentExperience.hours)};
  $('debug-president-progress').textContent=`President applications · ${experienceProgressText(presidentProgress)}`;
  $('debug-experience-weights').textContent=`Most recent ${formatExperience(fullExperienceTicks/2)} of work count in full, the next ${formatExperience((halfExperienceCutoff-fullExperienceTicks)/2)} at half, and older hours at a quarter.`;
  $('debug-experience').replaceChildren(...(history.length?history.map(([id,{rawHours,weightedHours}])=>{
    const job=jobById.get(id);
    return debugLine(`${job.title} at ${fullName(job.venue)} · Tier ${job.tier} · ${formatExperience(rawHours)} worked · ${formatExperience(weightedHours)} weighted${eligible.has(id)?' · Counts toward President':''}`);
  }):[debugLine('No work experience yet.')]));
  const credits=Object.entries(educationTracks).map(([id,label])=>`${label} ${trackCredits(id)}`);
  $('debug-education').textContent=`${state.completedCourses.size} completed courses · Degree at ${courseRules.degreeCredits} · ${credits.join(' · ')}`;
}

function renderDebug() {
  const panel=$('debug-panel');
  panel.hidden=!debugEnabled() || $('handoff').open || $('match-setup').open || Boolean(matchWinner);
  if (panel.hidden) panel.open=false;
  if (panel.hidden || !panel.open) {
    for (const id of ['debug-scores','debug-score-details','debug-president-progress','debug-experience-weights',
      'debug-experience','debug-education','debug-odds','debug-jobs']) $(id).replaceChildren();
    return;
  }
  renderDebugScores();
  renderDebugExperience();
  $('debug-odds').replaceChildren(...debugOdds());
  $('debug-jobs').replaceChildren(...[...allJobs].sort(compareHourlyPay).map(job=>
    debugLine(`${fullName(job.venue)} · ${job.title} · Tier ${job.tier} · ${hourlyWage(job)}${presidentExperience.ids.includes(job.id)?' · Counts toward President':''} · ${debugVacancy(job)}`)));
}
