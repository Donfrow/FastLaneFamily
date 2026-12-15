'use strict';

const hiringRules={officeTicks:4,onlineTicks:1,repositoryFee:5,delayMin:1,delayMax:3};
const onlineApplicationLimit=5;
const watchedJobLimit=3;
const clubJobs=clubRules.roles.map(role=>({
  id:`bare:${role.id}`,venue:'bare',title:role.title,hourlyCents:role.hourlyCents,tier:standardJobTier(role.hourlyCents),description:role.description,role
}));
const allJobs=[...townJobs,...clubJobs];
const jobById=new Map(allJobs.map(job=>[job.id,job]));
const primaryJobs={corner:'corner:cashier',poutine:'poutine:crew',warehouse:'warehouse:picker'};
const fullExperienceTicks=160;
const halfExperienceCutoff=320;
const transferCredit=0.5;
const careerPointShiftTicks=16;
const scandalHiringWeeks=3;
const injuryReferenceTicks=16;
const attendanceRules={weeks:4,minimumTicks:16};
const warehouseJobClosed='Fulfillment Centre #4 has permanently closed.';
const workAttireRefusal="You aren't appropriately dressed for work.";
const seniorOfficePendingLine='We’ll review your application. You may not hear back until next week.';

function newJobMarket() {
  return new Map(allJobs.map(job=>[job.id,{owner:null,version:0,hireSerial:0,closedThrough:0,emergency:null,permanentlyClosed:false}]));
}

function newPlayerJobs() {
  return {pending:[],offers:[],onlineResults:new Map(),acceptedOnlineWeek:0,officeDecisions:new Map(),seniorOfficePending:[],watchedOpenings:new Map(),history:[],lastDismissal:null,notice:''};
}

function onlineJobOffers(player=state) {
  return player.jobs.offers.filter(offer=>offer.week===player.week);
}

function activeOnlineApplicationCount(player=state) {
  return player.jobs.pending.length+onlineJobOffers(player).length;
}

function ownsJob(jobId) {
  return hiringMarket.get(jobId)?.owner===state.seat;
}

function weightedEntryTicks(start,ticks) {
  const end=start+ticks;
  const full=Math.max(0,Math.min(end,fullExperienceTicks)-start);
  const half=Math.max(0,Math.min(end,halfExperienceCutoff)-Math.max(start,fullExperienceTicks));
  return full+half/2+(ticks-full-half)/4;
}

function weightedWorkHours(creditFor,firstWeek=1) {
  const history=state.jobs.history;
  let newerTicks=0;
  let creditedTicks=0;
  for (let index=history.length-1;index>=0;index--) {
    const entry=history[index];
    const credit=entry.week>=firstWeek?creditFor(jobById.get(entry.id)):0;
    if (credit) creditedTicks+=weightedEntryTicks(newerTicks,entry.ticks)*credit;
    // Other jobs still move older experience farther back in the work history.
    newerTicks+=entry.ticks;
  }
  return creditedTicks/2;
}

function workExperienceByJob(player=state) {
  const result=new Map();
  const {history}=player.jobs;
  let newerTicks=0;
  for (let index=history.length-1;index>=0;index--) {
    const entry=history[index];
    const totals=result.get(entry.id)??{rawHours:0,weightedHours:0};
    totals.rawHours+=entry.ticks/2;
    totals.weightedHours+=weightedEntryTicks(newerTicks,entry.ticks)/2;
    result.set(entry.id,totals);
    newerTicks+=entry.ticks;
  }
  return result;
}

function formatExperience(hours) {
  return `${hours.toLocaleString('en-CA',{maximumFractionDigits:4})} h`;
}

function experienceProgressPercent({done,required}) {
  return done>=required?100:Math.min(99,Math.floor(100*done/required));
}

function experienceProgressText(requirement) {
  return `${requirement.title}: ${experienceProgressPercent(requirement)}%`;
}

function vacateJob(vacancy) {
  vacancy.owner=null;
  vacancy.version+=1;
}

function releaseJob(jobId,{dismissal=true}={}) {
  if (!ownsJob(jobId)) return;
  vacateJob(hiringMarket.get(jobId));
  if (dismissal) {
    state.jobs.lastDismissal=state.week;
    state.jobs.lastDismissalFromCbc=false;
  }
}

function dismissJobSnapshot(player,snapshot) {
  if (!snapshot) return null;
  const vacancy=hiringMarket.get(snapshot.id);
  if (vacancy?.owner!==player.seat || vacancy.version!==snapshot.version) return null;
  vacateJob(vacancy);
  player.jobs.officeDecisions.delete(snapshot.id);
  player.jobs.lastDismissal=player.week;
  player.jobs.lastDismissalFromCbc=true;
  return jobById.get(snapshot.id);
}

function cbcReputationRefusal(job) {
  const {jobs,week}=state;
  const tierRetry=(jobs.cbcTierBlocks?.get(job.tier)??0)+1;
  const recordRetry=jobs.lastDismissalFromCbc && jobs.lastDismissal>=(jobs.lastFalseTip??-Infinity)
    ?jobs.lastDismissal+(job.requires?.cleanWeeks??0):0;
  const retryWeek=Math.max(tierRetry,recordRetry);
  if (retryWeek<=week) return null;
  const remaining=retryWeek-week;
  const duration=`${remaining} ${remaining===1?'week':'weeks'}`;
  const reason=jobRefusal('Recent CBC news coverage hurt your reputation.',
    `Wait ${duration} and try again in Week ${retryWeek}.`,
    `We saw the CBC coverage. Give it ${duration} to blow over and try again in Week ${retryWeek}.`);
  return {...reason,retryWeek};
}

function hiringFreeze(vacancy) {
  if (vacancy.permanentlyClosed) return warehouseJobClosed;
  return vacancy.closedThrough>=state.week?'Hiring is temporarily frozen.':'';
}

function jobOpeningAvailable(job,{ignoreRoutine=false}={}) {
  const vacancy=hiringMarket.get(job.id);
  return vacancy.owner===null && !hiringFreeze(vacancy) && vacancy.seniorOfficeReservation?.week!==state.week &&
    (ignoreRoutine || routineJobOpen(job));
}

function jobOpeningStatus(job) {
  const vacancy=hiringMarket.get(job.id);
  if (vacancy.permanentlyClosed) return 'Hiring: Permanently closed';
  if (hiringFreeze(vacancy)) return 'Hiring: Temporarily frozen';
  if (jobOpeningAvailable(job)) return 'Hiring: Open';
  if (vacancy.owner===null && vacancy.seniorOfficeReservation?.week!==state.week) {
    const week=nextRoutineJobOpening(job);
    if (week!==null) return `Hiring: No opening\nNext opening: Week ${week}`;
  }
  return 'Hiring: No opening';
}

function hasJobWatchPhone(player=state) {
  return Boolean(player.phone?.item && !player.phone.item.offline);
}

function watchedJobOpeningNotices() {
  if (!hasJobWatchPhone()) return [];
  const watches=state.jobs.watchedOpenings;
  const notices=[];
  for (const [id,lastAlert] of watches??[]) {
    const job=jobById.get(id);
    const vacancy=hiringMarket.get(id);
    if (!job || !vacancy || vacancy.permanentlyClosed) {
      watches.delete(id);
    } else if (!jobOpeningAvailable(job)) {
      watches.set(id,null);
    } else if (lastAlert!==vacancy.hireSerial) {
      watches.set(id,vacancy.hireSerial);
      notices.push({title:'Watched job opening',detail:`${job.title} at ${fullName(job.venue)} has an opening.`,
        workplace:job.venue,scene:'employment-office-background.png'});
    }
  }
  return notices;
}

function closeWarehouseJobs(players) {
  const warehouseJobs=allJobs.filter(job=>job.venue==='warehouse');
  const warehouseIds=new Set(warehouseJobs.map(job=>job.id));
  const applicants=new Set();
  for (const job of warehouseJobs) {
    const vacancy=hiringMarket.get(job.id);
    if (vacancy.owner!==null) {
      const player=players.find(candidate=>candidate.seat===vacancy.owner);
      player?.turnNotices.push(`You lost your ${job.title} job at Fulfillment Centre #4.`);
    }
    vacateJob(vacancy);
    vacancy.permanentlyClosed=true;
    vacancy.emergency=null;
  }
  for (const player of players) {
    const cancelled=[...player.jobs.pending,...player.jobs.offers].filter(application=>warehouseIds.has(application.id));
    player.jobs.pending=player.jobs.pending.filter(application=>!warehouseIds.has(application.id));
    player.jobs.offers=player.jobs.offers.filter(offer=>!warehouseIds.has(offer.id));
    for (const id of warehouseIds) player.jobs.officeDecisions.delete(id);
    for (const {id} of cancelled) recordOnlineApplicationResult(player,id,'Denied',jobRefusal(warehouseJobClosed));
    if (cancelled.length) applicants.add(player.seat);
  }
  return applicants;
}

function openScandalVacancy(event,players,week) {
  const job=jobById.get(event.jobId);
  if (!job) return;
  const vacancy=hiringMarket.get(job.id);
  if (vacancy.permanentlyClosed) return;
  const through=week+scandalHiringWeeks-1;
  if (vacancy.owner!==null) {
    const player=players.find(candidate=>candidate.seat===vacancy.owner);
    if (player) {
      player.jobs.officeDecisions.delete(job.id);
      player.turnNotices.push(`You lost your ${job.title} job at ${fullName(job.venue)} after the scandal.`);
    }
    vacateJob(vacancy);
  }
  vacancy.closedThrough=0;
  vacancy.emergency={through,relatedJobs:(event.relatedJobs??[]).filter(id=>jobById.has(id))};
  return vacancy.emergency;
}

function resolveMarketLayoffs(episode,players,week,random=Math.random) {
  if (!episode?.layoffChance || episode.startWeek!==week) return;
  for (const player of players) {
    const held=allJobs.filter(job=>hiringMarket.get(job.id).owner===player.seat);
    if (!held.length || random()>=episode.layoffChance) continue;
    const job=held[Math.floor(random()*held.length)];
    const vacancy=hiringMarket.get(job.id);
    vacateJob(vacancy);
    vacancy.closedThrough=episode.endWeek;
    player.jobs.officeDecisions.delete(job.id);
    player.turnNotices.push(`You were laid off as ${job.title} at ${fullName(job.venue)}.`);
  }
}

function onlineAccess() {
  if (state.current==='library') return {fee:marketPrice(hiringRules.repositoryFee)};
  if (state.current===state.home && usableAppliance('computer')) return {fee:0};
  return null;
}

function isOnlineApplication(channel) {
  return channel==='online' || channel==='phone-jobs';
}

function applicationOffer(channel) {
  if (channel==='office' && state.current==='employment') return {ticks:hiringRules.officeTicks,fee:0};
  if (channel==='phone-jobs' && !smartPhoneServiceBlock({allowPark:true})) return {ticks:hiringRules.onlineTicks,fee:0};
  const access=channel==='online'?onlineAccess():null;
  return access?{ticks:hiringRules.onlineTicks,fee:access.fee}:null;
}

function applicationTerms(offer,separator=' · ') {
  const fee=offer.fee?`${money(offer.fee)} to apply`:'Free to apply';
  return [fee,actionTimeText(offer.ticks,'Takes '),actionTimeWarning(offer.ticks)].filter(Boolean).join(separator);
}

function applicationBlock(job,offer,channel) {
  if (ownsJob(job.id)) {
    if (channel!=='office') return 'Already hired';
  } else {
    const vacancy=hiringMarket.get(job.id);
    const freeze=hiringFreeze(vacancy);
    if (freeze) return freeze;
    if (state.jobs.seniorOfficePending.some(application=>application.id===job.id)) return 'In-person application pending';
    if (state.jobs.pending.some(application=>application.id===job.id)) return 'Online application pending';
    if (onlineJobOffers().some(application=>application.id===job.id)) return 'Online offer available';
  }
  if (!offer) return 'Applications are unavailable here';
  if (isOnlineApplication(channel) && activeOnlineApplicationCount()>=onlineApplicationLimit) return 'Five online applications or offers are already active';
  if (state.cash<offer.fee) return `Needs ${money(offer.fee)}`;
  return actionTimeBlock(offer.ticks);
}

function experienceRoleTitle(role,workplace) {
  return role.venue===workplace?role.title:`${role.title} (${fullName(role.venue)})`;
}

function relatedExperienceSources(job) {
  if (protectedClinicalExperience.has(job.id)) return [];
  return [...(transferableWorkSources[job.id]??[]),...(workExperienceProfiles[job.id]?.related??[])];
}

function buildJobExperienceCategories() {
  const direct=new Map();
  const related=new Map();
  const add=(categories,ids,title)=>{
    for (const id of ids) {
      if (!categories.has(id)) categories.set(id,new Set());
      categories.get(id).add(title);
    }
  };
  for (const job of townJobs) {
    if (careerPointRequirements.has(job.id)) continue;
    const {hours={},priorAny}=job.requires??{};
    const title=workExperienceProfiles[job.id]?.title??specialistExperienceCategories[job.id]??priorAny?.title;
    if (!title) continue;
    const category=canonicalCareerCategory(title);
    add(direct,[...Object.keys(hours),...(priorAny?.ids??[])],category);
    add(related,relatedExperienceSources(job),category);
  }
  return new Map(townJobs.map(job=>{
    const rates=careerPointRates.get(job.id);
    if (rates) return [job.id,Object.keys(rates)];
    const categories=new Set([...(direct.get(job.id)??[]),...(related.get(job.id)??[])]);
    const profile=workExperienceProfiles[job.id];
    const primaryCategory=profile && canonicalCareerCategory(profile.title);
    const labels=categories.delete(primaryCategory)?[primaryCategory,...categories]:[...categories];
    return [job.id,labels.length?labels:[job.title]];
  }));
}

const jobExperienceCategories=buildJobExperienceCategories();

function qualifyingExperience(job,title,required,isDirect,firstWeek=1,relatedSources=transferableWorkSources[job.id]??[]) {
  const related=new Set(relatedSources.filter(id=>!isDirect(jobById.get(id))));
  return {
    title,required,
    done:weightedWorkHours(role=>isDirect(role)?1:related.has(role.id)?transferCredit:0,firstWeek),
    related:[...related].map(id=>experienceRoleTitle(jobById.get(id),job.venue))
  };
}

function emergencyHiring(job) {
  if (protectedClinicalExperience.has(job.id)) return null;
  const vacancy=hiringMarket.get(job.id);
  if (vacancy?.owner===null && !hiringFreeze(vacancy) && vacancy.emergency?.through>=state.week) return vacancy.emergency;
  return null;
}

function careerExperienceThreshold(standardRequired) {
  const factor=careerTimeFactors[matchSetup?.careerTime]??careerTimeFactors.fast;
  return Number((standardRequired*factor).toFixed(8));
}

function pointExperienceRequirements(requirements) {
  return requirements.map(({title,required,sourceIds})=>{
    const points=state.jobs.history.reduce((total,{id,ticks})=>{
      if (sourceIds && !sourceIds.has(id)) return total;
      const rate=careerPointRates.get(id)?.[title]??0;
      return total+rate*ticks/careerPointShiftTicks;
    },0);
    return {
      title,required:careerExperienceThreshold(required),done:Number(points.toFixed(8)),pooled:true,
      sourceNote:sourceIds===comparableFoodServiceRoles?'Food-service shifts count toward this requirement.':undefined
    };
  });
}

function historyRequirements(job,emergency) {
  const pointRequirements=careerPointRequirements.get(job.id);
  if (pointRequirements) return pointExperienceRequirements(pointRequirements);
  const {hours={},priorAny}=job.requires??{};
  const protectedClinical=protectedClinicalExperience.has(job.id);
  const activeEmergency=protectedClinical?null:emergency;
  const profile=protectedClinical?null:workExperienceProfiles[job.id];
  const relatedSources=relatedExperienceSources(job);
  const independentGates=Object.keys(hours).length+Number(Boolean(priorAny))>1;
  const describe=(ids,required,groupTitle)=>{
    const direct=new Set([...ids,...(activeEmergency?.relatedJobs??[])]);
    const roles=[...direct].map(id=>experienceRoleTitle(jobById.get(id),job.venue));
    const threshold=careerExperienceThreshold(activeEmergency?Math.ceil(required*3/5):required);
    const label=independentGates?groupTitle:profile?.title??groupTitle;
    const title=label?(independentGates?label:canonicalCareerCategory(label)):undefined;
    const experience=qualifyingExperience(job,title??roles[0],threshold,role=>direct.has(role.id),1,relatedSources);
    if (!activeEmergency && !title && roles.length===1 && !experience.related.length) return experience;
    const fallbackTitle=independentGates?roles[0]:'Relevant Work';
    return {...experience,title:activeEmergency?fallbackTitle:title??fallbackTitle,directRoles:roles};
  };
  const priorRoles=Object.entries(hours).map(([id,required])=>describe([id],required));
  if (priorAny) priorRoles.push(describe(priorAny.ids,priorAny.hours,priorAny.title));
  return priorRoles;
}

function jobEducationRequirements(job) {
  const {course,degree,education={}}=job.requires??{};
  return {
    subjects:[...new Set([course,...(education.subjects??[])].filter(Boolean))],
    tracks:Object.entries(education.tracks??{}),
    degree:Boolean(degree)
  };
}

function jobEducationChecks(job,player=state) {
  const {subjects,tracks,degree}=jobEducationRequirements(job);
  const checks=[];
  if (degree) {
    const credits=player.completedCourses.size;
    checks.push({
      met:credits>=courseRules.degreeCredits,
      line:`University Degree ${Math.min(credits,courseRules.degreeCredits)}/${courseRules.degreeCredits}`
    });
  }
  for (const subject of subjects) {
    const met=player.completedCourses.has(subject);
    checks.push({met,line:`${subject}: ${met?'Completed':'Required'}`});
  }
  for (const [track,required] of tracks) {
    const done=trackCredits(track,player);
    const name=educationTracks[track];
    checks.push({
      met:done>=required,
      line:`${name} ${Math.min(done,required)}/${required}`
    });
  }
  return checks;
}

function universityJobPlan(job) {
  const requirements=jobEducationRequirements(job);
  const preferredTracks=[
    ...requirements.tracks.map(([track])=>track),
    ...requirements.subjects.map(subject=>universityCourseBySubject.get(subject)?.track),
    ...({leaky:['engineering','science'],techno:['technology'],hospital:['healthcare'],bank:['management']}[job.venue]??[])
  ];
  const preferredSubjects={
    'techno:junior':['Computer Networks','Data Structures'],
    'hospital:aide':['Anatomy']
  }[job.id]??[];
  const experience=job.role?clubExperience(job.role):historyRequirements(job,emergencyHiring(job));
  const educationChecks=jobEducationChecks(job);
  return {
    ...coursePlanForRequirements(requirements,state,preferredTracks,preferredSubjects),
    educationRequired:educationChecks.length>0,
    educationMet:educationChecks.every(check=>check.met),
    experience:experience.map(experienceProgressText),
    pooledExperience:experience.some(requirement=>requirement.pooled),
    requiredExperience:experience.length?Math.min(...experience.map(experienceProgressPercent)):null
  };
}

function hasWorkAttire(job,player=state) {
  if (job.venue==='bare' && selectedClubCostume(player)) return true;
  return (activeWorkClothes(player)?.maxJobTier??0)>=job.tier;
}

function reviewJobAttendance() {
  const job=allJobs.find(({id})=>ownsJob(id));
  if (!job) {
    delete state.jobs.attendance;
    return;
  }
  const {hiredWeek,version}=hiringMarket.get(job.id);
  if (state.jobs.attendance?.jobId!==job.id || state.jobs.attendance.version!==version) {
    state.jobs.attendance={jobId:job.id,version,startWeek:hiredWeek??state.week,warned:false,historyStart:0};
  }
  const period=state.jobs.attendance;
  if (state.week<period.startWeek+attendanceRules.weeks-1) return;
  const workedTicks=state.jobs.history.slice(period.historyStart).reduce((ticks,shift)=>ticks+
    (shift.id===job.id && shift.week>=period.startWeek && shift.week<=state.week?shift.ticks:0),0);
  period.startWeek=state.week+1;
  period.historyStart=state.jobs.history.length;
  if (workedTicks>=attendanceRules.minimumTicks-actionTimeEpsilon) {
    period.warned=false;
    return;
  }
  const employer=fullName(job.venue);
  const minimum=format(attendanceRules.minimumTicks);
  const fired=period.warned;
  if (fired) {
    releaseJob(job.id);
    state.jobs.officeDecisions.delete(job.id);
    delete state.jobs.attendance;
  } else period.warned=true;
  const title=fired?`Fired from ${employer}`:`Attendance warning from ${employer}`;
  const detail=`You worked ${format(workedTicks)} as ${job.title}. This job requires ${minimum} in each ${attendanceRules.weeks}-week period.`;
  const lines=fired?[]:[`Work at least ${minimum} by the end of Week ${state.week+attendanceRules.weeks} to keep your job.`];
  (state.pendingEmploymentNotices??=[]).push({title,detail,lines,workplace:job.venue,scene:'employment-office-background.png'});
}

function foodExperienceHiringBlock(job,inspect=false) {
  const chance=job.requires?.foodExperienceWaiverChance;
  if (chance===undefined || state.jobs.history.some(entry=>entry.ticks>0 && jobById.get(entry.id)?.industry==='food')) return null;
  const detail=showStatInfo()?`Applicants without food experience have a ${Math.round(chance*100)}% chance per application.`
    :'Applicants without food experience may still qualify.';
  if (inspect) return conditionalJobRefusal(detail);
  return Math.random()<chance?null:jobRefusal('Food experience preferred.',detail);
}

function jobRequirementSections(job,{includeEmpty=true}={}) {
  const experience=job.role?clubExperience(job.role):historyRequirements(job,emergencyHiring(job));
  const work=experience.flatMap(requirement=>[
    experienceProgressText(requirement),
    ...(requirement.sourceNote?[requirement.sourceNote]:[]),
    ...(requirement.directRoles?.length?[`Direct sources · ${requirement.directRoles.join(', ')}`]:[]),
    ...(requirement.related?.length?[`Related sources (partial credit) · ${requirement.related.join(', ')}`]:[])
  ]);
  if (job.role?.id==='coat') work.push('A weekly exception can waive the retail requirement.');
  if (job.role?.id==='headliner') work.push(`Dancer hours must be from this week or the previous ${clubRules.recentWeeks-1}.`);
  const foodExperienceWaiverChance=job.requires?.foodExperienceWaiverChance;
  if (foodExperienceWaiverChance!==undefined) {
    work.push(showStatInfo()?`Any food work qualifies. Without it, each application has a ${Math.round(foodExperienceWaiverChance*100)}% chance.`
      :'Any food work qualifies. An exception is possible without it.');
  }
  const education=jobEducationChecks(job).map(check=>check.line);
  const other=[];
  if (job.requires?.cleanWeeks) other.push(`${job.requires.cleanWeeks} weeks without dismissal`);
  if (job.role?.hireHealth) other.push(`Health ${job.role.hireHealth}% or higher`);
  return [
    ...(education.length || includeEmpty?[{title:'Education',lines:education.length?education:['None']}]:[]),
    ...(work.length || includeEmpty?[{title:'Experience',lines:work.length?work:['None']}]:[]),
    ...(other.length?[{title:'Other Requirements',lines:other}]:[])
  ];
}

function qualificationRefusal(summary,education,experience,detail='') {
  const requirements=[
    ...(education.length?[{title:'Education',lines:education.map(check=>check.line)}]:[]),
    ...(experience.length?[{title:'Experience',lines:experience.map(experienceProgressText)}]:[])
  ];
  return {...jobRefusal(summary,detail),requirements};
}

function jobQualificationBlock(job, inspect=false,options) {
  if (job.role) return clubHireBlock(job.role,inspect,options);
  const education=jobEducationChecks(job);
  const experience=historyRequirements(job,emergencyHiring(job));
  const missingEducation=education.some(check=>!check.met);
  const missingExperience=experience.some(({required,done})=>done<required);
  if (missingEducation || missingExperience) {
    const reasons=[
      missingEducation && 'Not enough education.',
      missingExperience && 'Not enough experience.'
    ].filter(Boolean).join('\n');
    return qualificationRefusal(reasons,education,experience);
  }
  const last=Math.max(state.jobs.lastDismissal??-Infinity,state.jobs.lastFalseTip??-Infinity);
  const {cleanWeeks}=job.requires??{};
  if (cleanWeeks && state.week-last<cleanWeeks) {
    const summary=last===state.jobs.lastDismissal?'Recent dismissal on your work record.':'Recent false CBC tip on your work record.';
    return jobRefusal(summary,`Reapply in Week ${last+cleanWeeks}.`,'Poor work history.');
  }
  return inspect?foodExperienceHiringBlock(job,true):null;
}

function jobRefusal(summary,detail='',officeLine=summary) {
  return {summary,detail,officeLine};
}

function conditionalJobRefusal(detail) {
  return {...jobRefusal('Conditional qualification.',detail),conditional:true};
}

function jobRefusalText(reason) {
  const detail=(reason.retryWeek || showJobRequirements() || reason.requirements) && reason.detail;
  const requirements=(reason.requirements??[]).map(({title,lines})=>[`${title}:`,...lines].join('\n'));
  return [reason.summary,...requirements,detail].filter(Boolean).join('\n\n');
}

function decisionText(reason) {
  if (!reason) return 'Hired.';
  return reason.offerOutcome || `Declined.\n\n${jobRefusalText(reason)}`;
}

function jobDecisionLine(job,reason) {
  return `${job.title} at ${fullName(job.venue)} · ${decisionText(reason)}`;
}

function jobVacancyRefusal(job,{openHireSerial,issuedOffer=false,ignoreRoutine=issuedOffer}={}) {
  const vacancy=hiringMarket.get(job.id);
  const freeze=hiringFreeze(vacancy);
  if (freeze) return jobRefusal(freeze);
  const filledSinceFiling=openHireSerial!==undefined && vacancy.hireSerial>openHireSerial;
  if ((issuedOffer && filledSinceFiling) || !jobOpeningAvailable(job,{ignoreRoutine})) {
    return jobRefusal(filledSinceFiling?'The vacancy was filled while you waited.':'No openings.');
  }
  return cbcReputationRefusal(job);
}

function jobApplicationRefusal(job,options) {
  return jobVacancyRefusal(job,options) ?? jobQualificationBlock(job) ?? foodExperienceHiringBlock(job);
}

function hirePlayerForJob(job) {
  for (const oldJob of allJobs) {
    if (oldJob.id===job.id || !ownsJob(oldJob.id)) continue;
    releaseJob(oldJob.id,{dismissal:false});
    state.jobs.officeDecisions.delete(oldJob.id);
  }
  const vacancy=hiringMarket.get(job.id);
  vacancy.owner=state.seat;
  vacancy.hiredWeek=state.week;
  vacancy.version+=1;
  vacancy.hireSerial+=1;
  state.jobs.attendance={jobId:job.id,version:vacancy.version,startWeek:state.week,warned:false,historyStart:state.jobs.history.length};
  playGameSound('gotjob');
}

function decideJobApplication(job) {
  const reason=jobApplicationRefusal(job);
  if (!reason) hirePlayerForJob(job);
  state.jobs.officeDecisions.set(job.id,reason);
  return reason;
}

function applyForJob(job,channel) {
  if (matchWinner || state.trip || state.pendingFare || $('handoff').open || $('match-setup').open || state.startedWeek!==state.week) return;
  const offer=applicationOffer(channel);
  if (applicationBlock(job,offer,channel)) return;
  state.cash=roundCurrency(state.cash-offer.fee);
  state.ledger.shopping=roundCurrency(state.ledger.shopping+offer.fee);
  spendActionTime(offer.ticks,'Last week’s job application');
  let message;
  let officeLine;
  if (isOnlineApplication(channel)) {
    const filedHireSerial=hiringMarket.get(job.id).hireSerial;
    state.jobs.pending.push({id:job.id,week:state.week,filedHireSerial});
    state.jobs.onlineResults.delete(job.id);
    message=`Applied online for ${job.title} at ${fullName(job.venue)}. A decision takes 1–3 weeks.`;
  } else if (ownsJob(job.id)) {
    officeLine='You already have that job. You can still work there.';
    message=`Office clerk · You already hold the ${job.title} job at ${fullName(job.venue)}.`;
  } else if (scarceSeniorJob(job) && jobOpeningAvailable(job)) {
    state.jobs.seniorOfficePending.push({id:job.id,week:state.week});
    state.jobs.officeDecisions.delete(job.id);
    officeLine=seniorOfficePendingLine;
    message=`Office clerk · ${officeLine}`;
  } else {
    const reason=decideJobApplication(job);
    if (reason) playGameSound('nojob');
    message=()=>`Office clerk · ${jobDecisionLine(job,reason)}`;
    officeLine=reason?.officeLine ?? 'Congratulations, you got the job.';
  }
  state.ledger.jobApplications.push(message);
  if (channel==='online' && showRepositoryApplicationReceipt(message)) return;
  const itemId=`apply-${job.id}`;
  if (officeLine && typeof vgaTester!=='undefined' && vgaTester?.showOfficeApplicationResult?.(officeLine,itemId)) {
    deferVenueWeek(message);
    completeAction('');
    renderShop();
    shopItemDetailsControl(itemId)?.click();
  } else {
    shopFeedback(message,itemId);
  }
}

function queueApplicationNotice(job,channel,reason) {
  const title=reason?`${channel} application declined`:channel==='Online'?'Online job offer available':'Hired after in-person application';
  const lines=reason?[...reason.summary.split('\n'),
    ...(reason.requirements?.flatMap(({title,lines})=>[`${title}:`,...lines])??[])]:[];
  if (reason?.detail && (reason.requirements || reason.retryWeek || showJobRequirements())) lines.push(reason.detail);
  (state.pendingEmploymentNotices??=[]).push({
    title,detail:`${job.title} at ${fullName(job.venue)}`,
    lines,workplace:job.venue,scene:'employment-office-background.png'
  });
}

function prepareSeniorOfficeDecisions(players,week) {
  if (!players.length) return;
  const activePlayer=state;
  const firstSeat=(week-1)%players.length;
  try {
    for (let offset=0;offset<players.length;offset++) {
      state=players[(firstSeat+offset)%players.length];
      let selected=false;
      for (const application of state.jobs.seniorOfficePending) {
        if (application.week>=week || application.reviewWeek!==undefined) continue;
        const job=jobById.get(application.id);
        const vacancy=hiringMarket.get(job.id);
        const refusal=selected?jobRefusal('You were selected for another role.'):
          vacancy.seniorOfficeReservation?.week===week?jobRefusal('Another applicant was selected.'):
          jobApplicationRefusal(job,{ignoreRoutine:true});
        application.reviewWeek=week;
        application.refusal=refusal;
        if (refusal) continue;
        vacancy.seniorOfficeReservation={seat:state.seat,week};
        selected=true;
      }
    }
  } finally {
    state=activePlayer;
  }
}

function reviewSeniorOfficeApplications() {
  const pending=[];
  for (const application of state.jobs.seniorOfficePending) {
    if (!(application.reviewWeek<=state.week)) {
      pending.push(application);
      continue;
    }
    const job=jobById.get(application.id);
    const vacancy=hiringMarket.get(job.id);
    const reservation=vacancy.seniorOfficeReservation;
    let reason=application.refusal;
    if (reservation?.seat===state.seat && reservation.week===application.reviewWeek) {
      delete vacancy.seniorOfficeReservation;
      reason=jobVacancyRefusal(job,{ignoreRoutine:true});
      if (!reason) hirePlayerForJob(job);
    } else if (!reason) reason=jobRefusal('No openings.');
    state.jobs.officeDecisions.set(job.id,reason);
    state.ledger.jobApplications.push(jobDecisionLine(job,reason));
    queueApplicationNotice(job,'In-person',reason);
  }
  state.jobs.seniorOfficePending=pending;
}

function onlineApplicationDue(application,random) {
  if (application.due!==undefined) return application.due<=state.week;
  const elapsed=state.week-application.week;
  return elapsed>=hiringRules.delayMin && (elapsed>=hiringRules.delayMax || random()<1/(hiringRules.delayMax-elapsed+1));
}

function reviewOnlineApplications(random=Math.random) {
  const due=[];
  const pending=[];
  for (const application of state.jobs.pending) {
    (onlineApplicationDue(application,random)?due:pending).push(application);
  }
  state.jobs.pending=pending;
  if (due.length) {
    const results=due.map(application=>{
      const job=jobById.get(application.id);
      const reason=jobApplicationRefusal(job,{openHireSerial:application.filedHireSerial});
      if (reason) {
        recordOnlineApplicationResult(state,job.id,'Denied',reason);
      } else {
        state.jobs.offers.push({id:job.id,openHireSerial:hiringMarket.get(job.id).hireSerial,week:state.week});
      }
      queueApplicationNotice(job,'Online',reason);
      return {job,reason};
    });
    state.jobs.notice=()=>['Online applications',...results.map(({job,reason})=>reason?jobDecisionLine(job,reason)
      :`${job.title} at ${fullName(job.venue)} · Offer available.`)].join('\n');
  }
}

function recordOnlineApplicationResult(player,id,status,decision) {
  player.jobs.onlineResults.set(id,{status,decision});
}

function acceptOnlineJobOffer(id,player=state,week=player.week,source='computer') {
  if (state!==player || state.week!==week || state.startedWeek!==week || matchWinner ||
      state.trip || state.pendingFare || $('handoff').open || $('match-setup').open) {
    return {accepted:false,message:'Job offers are available during your active week.'};
  }
  if (!canViewJobOffers(source)) return {accepted:false,message:'Open Job Offers on a computer or on your Fewster Smart.'};
  if (state.jobs.acceptedOnlineWeek===week) return {accepted:false,message:'You already accepted an online offer this week.'};
  const offers=onlineJobOffers();
  const offer=offers.find(candidate=>candidate.id===id);
  if (!offer) return {accepted:false,message:'This offer is no longer available.'};
  const job=jobById.get(id);
  const refusal=jobVacancyRefusal(job,{openHireSerial:offer.openHireSerial,issuedOffer:true});
  if (refusal) {
    state.jobs.offers=offers.filter(candidate=>candidate!==offer);
    recordOnlineApplicationResult(state,id,'Denied',refusal);
    const message=`Offer no longer available. ${refusal.summary}${refusal.retryWeek?` ${refusal.detail}`:''}`;
    state.jobs.notice=message;
    state.ledger.jobApplications.push(jobDecisionLine(job,refusal));
    playGameSound('nojob');
    return {accepted:false,message};
  }
  hirePlayerForJob(job);
  state.jobs.acceptedOnlineWeek=week;
  state.jobs.offers=[];
  recordOnlineApplicationResult(state,id,'Accepted',null);
  const others=offers.filter(candidate=>candidate!==offer);
  for (const other of others) {
    recordOnlineApplicationResult(state,other.id,'Declined',{offerOutcome:'Declined when you accepted another offer.'});
  }
  let message=`Accepted ${job.title} at ${fullName(job.venue)}.`;
  if (others.length) message+=` ${others.length===1?'The other offer was':`${others.length} other offers were`} declined.`;
  state.jobs.notice=message;
  state.ledger.jobApplications.push(message);
  return {accepted:true,message};
}

function expireOnlineJobOffers() {
  const {jobs}=state;
  for (const offer of onlineJobOffers()) {
    const job=jobById.get(offer.id);
    state.ledger.jobApplications.push(`Offer expired for ${job.title} at ${fullName(job.venue)}.`);
  }
  jobs.offers=[];
  for (const [id,{status}] of jobs.onlineResults) {
    if (status==='Accepted') continue;
    jobs.onlineResults.delete(id);
  }
  jobs.notice='';
}

function officeJobFit(job) {
  const refusal=cbcReputationRefusal(job) ?? jobQualificationBlock(job,true,{hideWeeklyWaiver:true});
  if (refusal?.conditional) return 'possible';
  return refusal?'':'qualified';
}

function employerMatches(employer,query) {
  const name=employer.toLocaleLowerCase('en-CA');
  const pattern=query.trim().toLocaleLowerCase('en-CA');
  if (!pattern.includes('*') && !pattern.includes('?')) return name.includes(pattern);

  // Retry the most recent * with one more character when the next part fails.
  let nameIndex=0;
  let patternIndex=0;
  let lastStar=-1;
  let starEnd=0;
  while (nameIndex<name.length) {
    if (pattern[patternIndex]==='*') {
      lastStar=patternIndex++;
      starEnd=nameIndex;
    } else if (pattern[patternIndex]==='?' || pattern[patternIndex]===name[nameIndex]) {
      patternIndex++;
      nameIndex++;
    } else if (lastStar>=0) {
      patternIndex=lastStar+1;
      nameIndex=++starEnd;
    } else {
      return false;
    }
  }
  return pattern.slice(patternIndex).replace(/\*/g,'')==='';
}

function jobDirectoryCards(channel,business,{office=false,hints=false,repositoryComputer=false,employerQuery='',jobLevel}={}) {
  const player=state;
  const week=player.week;
  const showOpenings=$('show-comprehensive-info')?.checked;
  const watches=player.jobs.watchedOpenings??=new Map();
  const canWatch=hasJobWatchPhone(player);
  const offer=applicationOffer(channel);
  const price=offer && !office?(repositoryComputer
    ? [actionTimeText(offer.ticks,'Takes '),actionTimeWarning(offer.ticks)].filter(Boolean).join(' · ')
    : applicationTerms(offer)):'';
  const applicationFee=repositoryComputer && offer?money(offer.fee):'';
  if (!business) return [];
  const listingIsActive=()=>state===player && state.week===week && locationPanelMode===channel &&
    $('shop-dialog').open && !$('handoff').open && !state.trip && !state.pendingFare;
  const matches=allJobs.filter(job=>(business==='All' || business===job.venue) &&
    (!jobLevel || (job.tier>=jobLevel.min && job.tier<=jobLevel.max)) &&
    (!employerQuery || employerMatches(fullName(job.venue),employerQuery)));
  return matches.sort(compareHourlyPay).map(job=>{
    const vacancy=hiringMarket.get(job.id);
    const hired=ownsJob(job.id);
    const employer=fullName(job.venue);
    const wage=`${hourlyWage(job)} base`;
    const blocked=applicationBlock(job,offer,channel);
    const decision=hired?null:state.jobs.officeDecisions.get(job.id);
    const officePending=office && state.jobs.seniorOfficePending.some(application=>application.id===job.id);
    const showOfficeResult=office && (hired || officePending || state.jobs.officeDecisions.has(job.id));
    const onlineResult=isOnlineApplication(channel)?state.jobs.onlineResults.get(job.id)??
      (state.jobs.pending.some(application=>application.id===job.id)?{status:'Pending'}:null):null;
    const showOnlineResult=onlineResult && (onlineResult.status!=='Accepted' || hired);
    const refusal=showOfficeResult?decision:showOnlineResult?onlineResult.decision:null;
    const planLabel=player.universityJobId===job.id?'Go to Bovine University'
      :player.universityJobId?'Replace career plan':'Plan at Bovine University';
    const watching=watches.has(job.id);
    const watchLimitReached=!watching && watches.size>=watchedJobLimit;
    return {
      id:`apply-${job.id}`,name:job.title,description:showJobDescriptions()?job.description:'',
      employer:showOfficeResult?'':employer,
      earnedExperience:jobExperienceCategories.get(job.id),
      openingStatus:showOpenings?jobOpeningStatus(job):'',
      text:[wage,
        debugEnabled()?`Tier ${job.tier}`:'',job.chauffeur?'Chauffeur access':''].filter(Boolean).join('\n'),
      requirements:showJobRequirements()?jobRequirementSections(job,{includeEmpty:!repositoryComputer}):null,
      watchOpening:canWatch && (watching || !vacancy.permanentlyClosed)?{
        label:watching?'Stop watching':watchLimitReached?'Watch limit reached (3/3)':`Watch opening (${watches.size}/${watchedJobLimit})`,
        disabled:watchLimitReached,
        commit:()=>{
          if (!listingIsActive() || !hasJobWatchPhone(player)) return;
          if (watches.has(job.id)) watches.delete(job.id);
          else if (watches.size<watchedJobLimit && !vacancy.permanentlyClosed) watches.set(job.id,null);
          renderShop(shopMessage);
        }
      }:null,
      educationPlan:{
        label:planLabel,
        commit:()=>{
          if (!listingIsActive()) return;
          const alreadySaved=state.universityJobId===job.id;
          state.universityJobId=job.id;
          state.universityCategory='Career Plan';
          if (alreadySaved) {
            closePhoneMenu();
            goTo('uni');
          } else renderShop(shopMessage);
        }
      },
      applicationResult:showOfficeResult || showOnlineResult?{
        employer:showOfficeResult?employer:'',
        status:showOfficeResult?(officePending?'Pending':decision?'Declined':'Hired'):onlineResult.status,
        refusal
      }:null,
      note:jobHazardNote(job),
      offer:price,action:applicationFee?`Apply · ${applicationFee}`:'Apply',blocked,
      blockedDetail:blocked===hiringFreeze(vacancy)?'':undefined,
      ...(office || repositoryComputer?{
        rowDetail:`${employer} · ${wage}`,
        actionLabel:`Apply for ${job.title} at ${employer}${applicationFee?` · ${applicationFee}`:''}`,
      }:{}),
      ...(office?{jobFit:hints && !blocked && jobOpeningAvailable(job)?officeJobFit(job):''}:{}),
      commit:()=>{
        if (state===player && state.week===week && locationPanelMode===channel && $('shop-dialog').open) applyForJob(job,channel);
      }
    };
  });
}

function compareHourlyPay(a,b) {
  return a.hourlyCents-b.hourlyCents || a.title.localeCompare(b.title,'en-CA') || fullName(a.venue).localeCompare(fullName(b.venue),'en-CA');
}

function betterOpenJobs() {
  const heldJobs=allJobs.filter(job=>ownsJob(job.id));
  const wage=heldJobs.length?Math.max(...heldJobs.map(job=>job.hourlyCents)):jobById.get(primaryJobs.poutine).hourlyCents;
  const activeApplications=new Set([...state.jobs.pending,...state.jobs.seniorOfficePending,...onlineJobOffers()].map(application=>application.id));
  return allJobs.filter(job=>job.hourlyCents>wage && jobOpeningAvailable(job) && !activeApplications.has(job.id)
    && !cbcReputationRefusal(job) && !jobQualificationBlock(job))
    .sort((a,b)=>b.hourlyCents-a.hourlyCents || compareHourlyPay(a,b)).slice(0,3);
}

function canWork(job) {
  return job && job.venue===state.current && ownsJob(job.id) && !state.trip && !state.pendingFare && !$('handoff').open
    && !workplaceProtestBlock(job.venue) && Number.isFinite(state.ticks) && locationActionDuration()>0;
}

function jobInjuries(job) {
  return job.injuries??(job.injury?[job.injury]:[]);
}

function jobHazardNote(job) {
  const hazards=jobInjuries(job).map(injury=>injury.hazard);
  return hazards.length?`Work ${hazards.length===1?'hazard':'hazards'} · ${hazards.join(', ')}`:'';
}

function rollWorkInjury(job,ticks) {
  const injuries=jobInjuries(job);
  const totalChance=injuries.reduce((total,injury)=>total+injury.chance,0);
  if (!totalChance) return;
  const shiftChance=1-(1-totalChance)**(ticks/injuryReferenceTicks);
  const roll=Math.random();
  if (roll>=shiftChance) return;

  // Stretch the hazard bands to the actual duration while keeping their relative weights.
  let bandEnd=0;
  return injuries.find(injury=>{
    bandEnd+=injury.chance;
    return roll<shiftChance*(bandEnd/totalChance);
  });
}

function workShifts(job,forWeek,workShift,{itemId,workBlock=()=>''}) {
  if (!canWork(job)) return;
  if (!hasWorkAttire(job)) {
    playGameSound('nojob');
    locationActionFeedback(workAttireRefusal,'work','Work',{itemId});
    return;
  }
  let timeSpent=0;
  let earnings=0;
  let totalTips;
  let blocked='';
  const details=[];
  const stats=[];
  playGameSound('work');
  do {
    const ticks=locationActionDuration();
    const result=workShift(ticks);
    timeSpent+=ticks;
    earnings+=result.paid;
    if (result.tips!==undefined) totalTips=(totalTips??0)+result.tips;
    if (result.detail) details.push(result.detail);
    if (result.stat) stats.push(result.stat);
    if (!forWeek || !canWork(job)) break;
    blocked=workBlock();
  } while (!blocked);
  if (blocked) details.push(blocked);
  const tips=totalTips===undefined?'':` including ${money(totalTips)} in tips`;
  const message=`Worked as ${job.title} and received ${money(earnings)}${tips}.`;
  locationActionFeedback(message,'work',forWeek?'Work For Week':'Work',{details,stats,timeSpent,itemId});
}

function workMarketJob(job,forWeek=false) {
  workShifts(job,forWeek,ticks=>workMarketShift(job,ticks),{itemId:`work-${job?.id}`});
}

function workMarketShift(job,ticks) {
  const paid=creditWork(job,ticks);
  const injury=rollWorkInjury(job,ticks);
  if (!injury) return {paid};
  state.lastCbcHardshipWeek=state.week;
  const before=state.health;
  const loss=applyLastingHealthDamage(injury.damage,injury.lasting);
  state.ledger.injuries.push({message:injury.message,loss});
  const detail=injury.lasting>0?`${injury.message} See a doctor to recover fully.`:injury.message;
  return {paid,detail,stat:loss>0?healthChange(before,state.health):null};
}

function hiredJobCards(venue) {
  return townJobs.filter(job=>job.venue===venue && job.id!==primaryJobs[venue] && ownsJob(job.id)).sort(compareHourlyPay).map(job=>({
    id:`work-${job.id}`,name:job.title,category:'Work',description:showJobDescriptions()?job.description:'',
    earnedExperience:jobExperienceCategories.get(job.id),
    note:jobHazardNote(job),
    offer:`${hourlyWage(job)}${jobTierLabel(job)}${job.chauffeur?' · Chauffeur access':''}`,
    workJob:job,action:'Work',commit:()=>workMarketJob(job)
  }));
}
