'use strict';

function newClubState() {
  return {
    dismissed:new Map(),
    coatOpening:null, threadsStock:null, previousStock:null, costumeChoice:'auto', shiftRole:null
  };
}

function rollClubWeek() {
  const club=state.club;
  club.coatOpening=null;
  if (club.threadsStock) club.previousStock=club.threadsStock;
  club.threadsStock=null;
}

function threadsCostumeStock() {
  const club=state.club;
  if (!club.threadsStock) {
    const count=Math.random()<0.5?2:3;
    const stock=randomSelection(clubCostumes,count);
    const previous=club.previousStock;
    if (previous?.length===count && stock.every(costume=>previous.includes(costume))) {
      stock[count-1]=clubCostumes.find(costume=>!previous.includes(costume));
    }
    club.threadsStock=stock;
  }
  return club.threadsStock;
}

function hasClubJob() {
  return clubJobs.some(job=>ownsJob(job.id));
}

function ownedClubCostumes(player=state) {
  return clubCostumes.filter(item=>player.gear.has(item.id));
}

function clubCostumeChoice(costumes=ownedClubCostumes(),player=state) {
  const choice=player.club.costumeChoice;
  return choice==='none' || costumes.some(item=>item.id===choice)?choice:'auto';
}

function selectedClubCostume(player=state) {
  const costumes=ownedClubCostumes(player);
  const choice=clubCostumeChoice(costumes,player);
  if (choice==='none') return undefined;
  if (choice!=='auto') return costumes.find(item=>item.id===choice);
  return costumes.reduce((best,item)=>!best || item.costumeBonus>best.costumeBonus?item:best,undefined);
}

function wardrobeCards() {
  return ownedClubCostumes().map(item=>({
    id:item.id,name:item.name,category:'Wardrobe',description:item.description,
    effects:costumeEffect(item)
  }));
}

function costumeEffect(item) {
  return showStatInfo()?`Dancer and Headliner tip ceiling +${Math.round(item.costumeBonus*100)}%`:'Boosts performance tips.';
}

function coatOpening() {
  const club=state.club;
  if (club.coatOpening===null) club.coatOpening=Math.random()<clubRules.coatOpenChance;
  return club.coatOpening;
}

function clubExperience(role) {
  const job=jobById.get(`bare:${role.id}`);
  switch (role.id) {
    case 'coat':
      return [qualifyingExperience(job,'Retail',clubRules.retailHours,prior=>prior.industry==='retail')];
    case 'bar-back':
      return [qualifyingExperience(job,'Food Service',clubRules.foodServiceHours,prior=>prior.industry==='food')];
    case 'headliner':
      return [qualifyingExperience(job,'Dancer',clubRules.headlinerHours,prior=>prior.id==='bare:dancer',state.week-clubRules.recentWeeks+1)];
    case 'manager':
      return [qualifyingExperience(job,'Club Work',clubRules.managerHours,prior=>prior.venue==='bare')];
    default:
      return [];
  }
}

function clubHireBlock(role,inspect=false,{hideWeeklyWaiver=false}={}) {
  const club=state.club;
  if (club.dismissed.get(role.id)===state.week) return jobRefusal('Recently dismissed.','You can reapply next week.','Poor work history.');
  const healthBlock=role.hireHealth && state.health<role.hireHealth
    ? jobRefusal('Health is too low.',`Needs Health at ${role.hireHealth}% or higher.`):null;
  const experience=clubExperience(role);
  const missing=experience.some(({done,required})=>done<required);
  if (missing && role.id==='coat' && inspect && (hideWeeklyWaiver || club.coatOpening===null)) {
    if (hideWeeklyWaiver && healthBlock) return healthBlock;
    const exception=showStatInfo()?`Weekly hiring exception has a ${clubRules.coatOpenChance*100}% chance if the retail requirement is unmet.`
      :'A weekly exception can waive the retail requirement.';
    return conditionalJobRefusal(exception);
  }
  if (missing && (role.id!=='coat' || !(inspect?club.coatOpening:coatOpening()))) {
    const exception=role.id==='coat'?'The club has no exception available this week.':'';
    return qualificationRefusal('Not enough experience.',[],experience,exception);
  }
  return healthBlock;
}

function clubWorkBlock(role) {
  if (role.workHealth && state.health<role.workHealth) return `Work requires Health at ${role.workHealth}% or higher`;
  return '';
}

function clubTipCap(role) {
  if (!role.workHealth) return role.tipLimit;
  const outfit=selectedClubCostume()?.costumeBonus??0;
  const weighted=role.tipLimit*(state.health/100)*(1+outfit);
  return Math.floor(weighted/5)*5;
}

function clubDismissalRisk(role,ticks) {
  const healthDeficit=Math.max(0,(role.hireHealth??state.health)-state.health);
  const referenceRisk=healthDeficit>0 ? Math.min(0.75,0.15+0.025*healthDeficit) : 0;
  const chance=1-(1-referenceRisk)**(ticks/role.referenceTicks);
  return chance;
}

function workClubJob(role,forWeek=false) {
  const job=jobById.get(`bare:${role.id}`);
  if (!canWork(job) || clubWorkBlock(role)) return;
  workShifts(job,forWeek,ticks=>workClubShift(role,job,ticks),{
    itemId:`club-${role.id}`,workBlock:()=>clubWorkBlock(role)
  });
}

function workClubShift(role,job,ticks) {
  const portion=ticks/role.referenceTicks;
  const cap=clubTipCap(role);
  const tipRoll=cap ? Math.floor(Math.random()*(cap/5+1))*5 : 0;
  const tips=Math.round(tipRoll*portion*100)/100;
  const dismissal=clubDismissalRisk(role,ticks);
  const paid=creditWork(job,ticks,tips);
  if (!state.ledger.clubWork.includes(role.title)) state.ledger.clubWork.push(role.title);
  state.ledger.clubTips=Math.round((state.ledger.clubTips+tips)*100)/100;
  applyItemStats({health:(role.health??0)*portion,happiness:role.happiness*portion});
  state.health=Number(state.health.toFixed(4));
  state.happiness=Number(state.happiness.toFixed(4));
  if (dismissal && Math.random()<dismissal) {
    releaseJob(`bare:${role.id}`);
    state.club.dismissed.set(role.id,state.week);
    state.ledger.clubDismissals.push(role.title);
    return {paid,tips,detail:'The club dismissed you because your Health was too low.'};
  }
  return {paid,tips};
}
