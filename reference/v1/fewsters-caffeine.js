'use strict';

const caffeineRules={studyMinutes:[90,60,30,15],cupStrength:[3,2,1],toleranceStep:5,maxTolerance:5};

function projectedCoffeeTolerance() {
  return Math.min(caffeineRules.maxTolerance,state.coffeeTolerance+(state.coffeeStreak>=2?1:0));
}

function coffeeBoostMinutes(cups,actions,tolerance) {
  const {studyMinutes,cupStrength,toleranceStep}=caffeineRules;
  const strength=cupStrength[cups-1]??0;
  const base=studyMinutes[Math.min(actions,studyMinutes.length-1)];
  const adjusted=Math.max(toleranceStep,base-tolerance*toleranceStep);
  return Math.floor(adjusted*strength/cupStrength[0]);
}

function activateCoffeeBoost() {
  const ledger=state.ledger;
  const cups=ledger.coffeeCups??0;
  if (!cups) state.coffeeTolerance=projectedCoffeeTolerance();
  ledger.coffeeCups=cups+1;
  ledger.coffeeStudyActions=0;
}

function settleCaffeine() {
  if (state.ledger.coffeeCups) state.coffeeStreak+=1;
  else {
    state.coffeeStreak=0;
    state.coffeeTolerance=Math.max(0,state.coffeeTolerance-1);
  }
}

function coffeeStudyDescription() {
  if (!$('show-comprehensive-info')?.checked) {
    return 'Coffee improves study time. Each consecutive week you drink coffee, it becomes less effective.';
  }
  const cups=state.ledger.coffeeCups??0;
  const tolerance=cups?state.coffeeTolerance:projectedCoffeeTolerance();
  const next=coffeeBoostMinutes(cups+1,0,tolerance);
  return [
    'The first cup saves up to 90, 60, then 30 minutes on your next three books or course levels, then up to 15 minutes on each later study action that week.',
    'Another cup restarts the sequence. The caffeine crash leaves the second cup at two-thirds strength, the third at one-third, and the fourth and later cups with no study boost.',
    'Caffeine saves at most half the study time after other discounts. Starting in the third consecutive week, tolerance takes five minutes off each step, down to five minutes before the crash. Each week without caffeine restores five minutes and resets the streak.',
    next?`Your next cup can save up to ${next} minutes on the first study action.`:'Your next cup gives no study boost this week.'
  ].join('\n');
}

function coffeeStudyFeedback() {
  const minutes=coffeeBoostMinutes(state.ledger.coffeeCups,0,state.coffeeTolerance);
  if (!minutes) return 'Caffeine crash. Coffee gives no study boost for the rest of this week.';
  const effect=state.ledger.coffeeCups>1?'Caffeine crash weakens the refreshed boost.':'Caffeine ready for your next study action.';
  return showActionTimes() || $('show-comprehensive-info')?.checked
    ?`${effect} Save up to ${minutes} minutes on your next study action.`:effect;
}

function studyTime(baseTicks) {
  const {coffeeCups=0,coffeeStudyActions=0}=state.ledger;
  const baseMinutes=baseTicks*30;
  const minutes=Math.min(baseMinutes/2,coffeeBoostMinutes(coffeeCups,coffeeStudyActions,state.coffeeTolerance));
  return {ticks:(baseMinutes-minutes)/30,minutes};
}

function spendStudyTime({ticks,minutes}) {
  spendActionTime(ticks,'Last week’s study session');
  if (state.ledger.coffeeCups) state.ledger.coffeeStudyActions+=1;
  state.ledger.studyMinutesSaved+=minutes;
}

function studyBoostNote(minutes) {
  return minutes?(showActionTimes()?`Caffeine saves ${minutes} min.`:'Caffeine reduces study time.') : '';
}
