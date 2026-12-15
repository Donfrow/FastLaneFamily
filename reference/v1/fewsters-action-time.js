'use strict';

const actionTimeEpsilon=1e-8;
const locationActionTicks=16;
const doctorWaitCarryoverTitle='Doctor wait';
const showActionTimes=()=>$('show-action-times')?.checked ?? false;

function actionTimeText(ticks,prefix='',suffix='') {
  return showActionTimes()?`${prefix}${format(ticks)}${suffix}`:'';
}

function locationActionDuration() {
  return state.ticks>actionTimeEpsilon?Math.min(locationActionTicks,state.ticks):0;
}

function locationActionLabel(action) {
  return action+actionTimeText(locationActionDuration(),' · ');
}

function actionTimeBlock(ticks) {
  return ticks>actionTimeEpsilon && state.ticks<=actionTimeEpsilon?'No time left this week.':'';
}

function actionTimeOverflow(ticks) {
  const overflow=ticks-state.ticks;
  return overflow>actionTimeEpsilon?overflow:0;
}

function actionTimeWarning(ticks) {
  const overflow=actionTimeOverflow(ticks);
  if (!overflow || actionTimeBlock(ticks)) return '';
  return actionTimeText(overflow,'',' carries into next week.') || 'Some time carries into next week.';
}

function actionTimeCarryoverSources(owed) {
  return state.actionTimeCarryoverSources??(owed>actionTimeEpsilon?[{title:'Earlier actions',ticks:owed}]:[]);
}

function spendActionTime(ticks,source='Earlier actions') {
  const overflow=actionTimeOverflow(ticks);
  if (overflow) {
    const owed=state.actionTimeCarryover??0;
    const sources=actionTimeCarryoverSources(owed);
    const previous=sources.at(-1);
    if (previous?.title===source) previous.ticks+=overflow;
    else sources.push({title:source,ticks:overflow});
    state.actionTimeCarryoverSources=sources;
    state.actionTimeCarryover=owed+overflow;
  }
  const previousTicks=state.ticks;
  const remaining=previousTicks-ticks;
  state.ticks=remaining>actionTimeEpsilon?remaining:0;
  if (previousTicks>actionTimeEpsilon && !state.ticks) playGameSound('endturn');
}

function recordItemTimePenalty(item) {
  const reason=item.caffeine?'due to a caffeine crash from the coffee you drank'
    :item.timePenaltyReason??`due to the ${item.name} you consumed last week`;
  const penalties=state.ledger.itemTimePenalties??=new Map();
  penalties.set(reason,Math.max(penalties.get(reason)??0,item.nextWeekTicks??0));
}

function itemTimePenalties(ledger) {
  if (ledger.itemTimePenalties) return [...ledger.itemTimePenalties];
  if (!ledger.nextWeekItemTicks) return [];
  const reason=ledger.nextWeekItemReason??`due to ${ledger.nextWeekItemName??'food or drink you consumed last week'}`;
  return [[reason,ledger.nextWeekItemTicks]];
}

function applyActionTimeCarryover() {
  const owed=state.actionTimeCarryover??0;
  if (owed>actionTimeEpsilon) {
    const deducted=Math.min(owed,state.ticks);
    const remaining=owed-deducted;
    let available=deducted;
    const outstandingSources=[];
    for (const {title,ticks} of actionTimeCarryoverSources(owed)) {
      const used=Math.min(available,ticks);
      const outstanding=ticks-used;
      available-=used;
      if (outstanding>actionTimeEpsilon) outstandingSources.push({title,ticks:outstanding});
      if (typeof queueHoursLost==='function') {
        const reason=title===doctorWaitCarryoverTitle?'because of last week’s doctor wait'
          :`due to ${title[0].toLowerCase()+title.slice(1)}`;
        queueHoursLost(used,reason);
      }
    }
    state.actionTimeCarryoverSources=outstandingSources;
    state.ticks-=deducted;
    state.actionTimeCarryover=remaining>actionTimeEpsilon?remaining:0;
    if (state.ticks<=actionTimeEpsilon) state.ticks=0;
    if (typeof showPrivateTurnStart!=='function') {
      const payment=deducted?`${format(deducted)} carried over from earlier actions and was deducted this week.`
        :'There is no time this week to deduct from your carryover.';
      const outstanding=state.actionTimeCarryover?` ${format(state.actionTimeCarryover)} still carries forward.`:'';
      state.turnNotices.push(payment+outstanding);
    }
  }
  state.startedWeekWithTime=state.ticks>actionTimeEpsilon;
}
