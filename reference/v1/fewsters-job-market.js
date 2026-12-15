'use strict';

const routineHiringCycle = 4;
const midLevelOpeningShare = 0.45;
let preparedMidLevelMarket;

function scarceSeniorJob(job) {
  return !job.role && job.tier>=8;
}

function midLevelJob(job) {
  return !job.role && job.tier>=5 && !scarceSeniorJob(job);
}

function hiringScheduleOffset(jobId) {
  let hash=0;
  for (const character of jobId) hash=Math.imul(hash,31)+character.charCodeAt(0);
  return (hash>>>0)%routineHiringCycle;
}

function routineJobOpen(job,week=state.week) {
  if (job.role) return true;
  const vacancy=hiringMarket.get(job.id);
  if (vacancy?.permanentlyClosed || vacancy?.closedThrough>=week) return false;
  if (vacancy?.emergency?.through>=week || vacancy?.starterOpenWeek===week) return true;
  if (midLevelJob(job)) return vacancy?.lastMidLevelOpening===week;
  const openWeeks=scarceSeniorJob(job)?2:3;
  return (week+hiringScheduleOffset(job.id))%routineHiringCycle<openWeeks;
}

function nextRoutineJobOpening(job,week=state.week) {
  const vacancy=hiringMarket.get(job.id);
  if (vacancy?.permanentlyClosed || midLevelJob(job)) return null;
  const firstWeek=Math.max(week+1,(vacancy?.closedThrough??0)+1);
  for (let openingWeek=firstWeek;openingWeek<firstWeek+routineHiringCycle;openingWeek++) {
    if (routineJobOpen(job,openingWeek)) return openingWeek;
  }
  return null;
}

function prepareMidLevelOpenings(week) {
  if (preparedMidLevelMarket?.market===hiringMarket && preparedMidLevelMarket.week===week) return;
  preparedMidLevelMarket={market:hiringMarket,week};

  const candidates=townJobs.filter(midLevelJob).map(job=>({job,vacancy:hiringMarket.get(job.id)}))
    .filter(({vacancy})=>vacancy.owner===null && !vacancy.permanentlyClosed && vacancy.closedThrough<week);
  if (!candidates.length) return;

  const openingsByVenue=new Map();
  const venueOpenings=({job})=>openingsByVenue.get(job.venue)??0;
  function open({job,vacancy}) {
    vacancy.lastMidLevelOpening=week;
    openingsByVenue.set(job.venue,(openingsByVenue.get(job.venue)??0)+1);
  }

  const scheduled=candidates.filter(({vacancy})=>vacancy.emergency?.through>=week);
  scheduled.forEach(open);
  const waiting=candidates.filter(({vacancy})=>vacancy.lastMidLevelOpening!==week);
  const target=Math.max(1,Math.floor(candidates.length*midLevelOpeningShare));
  const priority=({job})=>(week+hiringScheduleOffset(job.id))%routineHiringCycle;
  for (let count=scheduled.length;count<target;count++) {
    waiting.sort((a,b)=>
      (a.vacancy.lastMidLevelOpening??0)-(b.vacancy.lastMidLevelOpening??0) ||
      venueOpenings(a)-venueOpenings(b) || priority(a)-priority(b));
    open(waiting.shift());
  }
}

function prepareHiringWeek(players,week) {
  prepareMidLevelOpenings(week);
  const casualTier=shopCatalog.threads.find(({id})=>id==='threads-casual').maxJobTier;
  const protestVenue=workplaceProtestVenue(week);
  const starters=townJobs.filter(job=>{
    if (job.requires || careerPointRequirements.has(job.id) || job.tier>casualTier || job.venue===protestVenue) return false;
    const vacancy=hiringMarket.get(job.id);
    return vacancy.owner===null && !vacancy.permanentlyClosed && vacancy.closedThrough<week;
  });
  if (week===1) {
    const suggestedStarters=new Set(Object.values(primaryJobs));
    for (const job of starters) {
      if (suggestedStarters.has(job.id)) hiringMarket.get(job.id).starterOpenWeek=week;
    }
  }

  // Keep enough distinct openings for every seat plus a spare when the catalog allows it.
  let openingsNeeded=players.length+1-starters.filter(job=>routineJobOpen(job,week)).length;
  for (const job of starters) {
    if (openingsNeeded<=0) break;
    if (routineJobOpen(job,week)) continue;
    hiringMarket.get(job.id).starterOpenWeek=week;
    openingsNeeded--;
  }
}
