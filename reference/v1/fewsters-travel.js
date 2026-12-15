'use strict';

function workplaceJobs() {
  return allJobs.filter(job=>ownsJob(job.id)).sort((a,b)=>
    (hiringMarket.get(b.id).hiredWeek??0)-(hiringMarket.get(a.id).hiredWeek??0) ||
    b.hourlyCents-a.hourlyCents || a.id.localeCompare(b.id));
}

const fastFoodVenues=['poutine','tom'];

function closestFastFood() {
  return fastFoodVenues.map(venue=>({venue,route:state.trip
    ?routeFromTripPosition(state.trip.position,venue):shortest(state.current,venue,state.scene)}))
    .filter(({route})=>route)
    .sort((a,b)=>a.route.ticks-b.route.ticks)[0]?.venue;
}

function canUseMapShortcut({redirect=false}={}) {
  return !$('handoff').open && !matchWinner && state.startedWeek===state.week && (redirect || !state.trip) && !state.pendingFare;
}

function refuseProtestedDestination(destination) {
  const reason=workplaceProtestBlock(destination);
  if (!reason) return false;
  if (!state.trip && !state.pendingFare) state.selected=destination;
  state.message=reason;
  render();
  return true;
}

function initWorkplaceNavigation() {
  for (const button of buttons.values()) {
    const badge=document.createElement('span');
    badge.className='workplace-badge';
    badge.textContent='WORK';
    badge.setAttribute('aria-hidden','true');
    badge.hidden=true;
    button.append(badge);
  }
  for (const [id,destination] of [
    ['go-to-work',()=>workplaceJobs()[0]?.venue],
    ['go-to-fast-food',closestFastFood],
    ['go-home',()=>state.home],
    ['go-to-university',()=>'uni']
  ]) {
    $(id)?.addEventListener('click',()=>{
      if (!canUseMapShortcut({redirect:true})) return;
      const venue=destination();
      if (venue) goTo(venue,false,{quick:true});
    });
  }
}

function renderWorkplaceNavigation(waiting) {
  const hideShortcuts=waiting || Boolean(matchWinner) || state.startedWeek!==state.week;
  const available=canUseMapShortcut({redirect:true});
  const jobs=hideShortcuts?[]:workplaceJobs();
  const workplaces=new Set(jobs.map(job=>job.venue));
  const shortcut=$('go-to-work');
  const food=$('go-to-fast-food');
  const home=$('go-home');
  const university=$('go-to-university');
  if (university) {
    university.hidden=hideShortcuts;
    university.disabled=!available;
  }
  if (home) {
    home.hidden=hideShortcuts;
    home.disabled=!available;
    home.title=`Go home · ${fullName(state.home)}`;
  }
  if (food) {
    const venue=hideShortcuts?null:closestFastFood();
    food.hidden=hideShortcuts;
    food.disabled=!available || !venue;
    food.title=venue?`Fast Food · ${fullName(venue)}`:'No fast food route is available.';
  }
  shortcut.hidden=hideShortcuts;
  shortcut.disabled=!available || !jobs.length;
  shortcut.title=jobs.length?`Go to work · ${fullName(jobs[0].venue)}`:'Go to work · Unemployed';
  for (const [id,button] of buttons) {
    const workplace=workplaces.has(id);
    button.querySelector('.workplace-badge').hidden=!workplace;
    if (workplace) button.setAttribute('aria-label',`${button.getAttribute('aria-label')}, your workplace`);
  }
}

function applyTravelHealth(ledger) {
  const bonus=Math.min(2,(ledger.activeTravelDistance??0)/20);
  if (bonus) state.health=clampHealth(state.health+bonus);
}

function roadTravelTicks(from,to) {
  return links.get(from).find(link=>link.to===to).road.ticks;
}

function travelTicks(walkingTicks,mode) {
  return walkingTicks>0?Math.max(1,Math.ceil(walkingTicks*movement[mode].percent/100-actionTimeEpsilon)):0;
}

function travelFare(walkingTicks,mode) {
  return mode==='rideshare'?marketPrice(4+walkingTicks):0;
}

function travelQuoteLabel(ticks,fare,mode) {
  return `${mode?movement[mode].label:'Travel'}${actionTimeText(ticks,' ')} · ${money(fare)}`;
}

function needsTravelFareConfirmation({fare,chauffeurFallback=false}) {
  return fare>0 && chauffeurFallback;
}

function paidTravelConfirmationLabel({fare,mode}) {
  return `Confirm ${movement[mode].label.toLowerCase()} · ${money(fare)}`;
}

function travelPlan(route,mode,walkingBefore=0) {
  const totalWalking=walkingBefore+route.ticks;
  const walkingBudget=state.ticks*100/movement[mode].percent;
  const walkingThisWeek=Math.min(route.ticks,Math.max(0,walkingBudget-walkingBefore));
  const covered=walkingBefore+walkingThisWeek;
  return {
    route,ticks:travelTicks(totalWalking,mode),
    fare:covered>actionTimeEpsilon?travelFare(covered,mode):0,
    arrives:route.ticks-walkingThisWeek<=actionTimeEpsilon,walkingThisWeek
  };
}

function quoteTravelPlan(route) {
  if (usingChauffeurFallback()) {
    for (const mode of availableChauffeurFallbacks()) {
      const plan=travelPlan(route,mode);
      if (!plan.fare || plan.fare<=state.cash) return {...plan,mode,chauffeurFallback:true,reason:''};
    }
  }
  const mode=state.mode;
  const plan=travelPlan(route,mode);
  const reason=modeRestriction(mode)
    || (plan.fare>state.cash?`Need ${money(plan.fare)} for this ${movement[mode].label.toLowerCase()} trip.`:'');
  return {...plan,mode,reason};
}

function travelWeekNote({ticks,arrives}) {
  if (arrives===false) return 'The week ends before you arrive.';
  return arrives && ticks>=state.ticks-actionTimeEpsilon?'Ends week on arrival':'';
}

function routeFromTripPosition([from,to,fraction=0],destination) {
  if (!to || fraction<=actionTimeEpsilon) return shortest(from,destination,state.scene);
  if (fraction>=1-actionTimeEpsilon) return shortest(to,destination,state.scene);

  const edgeTicks=roadTravelTicks(from,to);
  const candidates=[];
  for (const [start,end,progress] of [[from,to,fraction],[to,from,1-fraction]]) {
    const route=shortest(end,destination,state.scene);
    if (route) candidates.push({
      ticks:edgeTicks*(1-progress)+route.ticks,
      path:[start,...route.path],
      startFraction:progress
    });
  }
  return candidates.sort((first,second)=>first.ticks-second.ticks)[0];
}

function redirectTrip(destination) {
  const trip=state.trip;
  if (destination===trip.destination) return;
  const route=warehouseShutdownActive && destination==='warehouse'?null:routeFromTripPosition(trip.position,destination);
  const plan=route?travelPlan(route,trip.mode,trip.walkingTraveled):null;
  if (!plan || plan.fare>state.cash) {
    state.message=!plan?'No open route to this location.'
      :`Need ${money(plan.fare)} for the redirected ${movement[trip.mode].label.toLowerCase()} trip.`;
    render();
    return;
  }
  state.selected=destination;
  startTrip(destination,trip.mode,plan,trip);
}

function renderTravelClock() {
  if (typeof renderWeekClock==='function') renderWeekClock();
  else $('hours').textContent=format(Math.max(0,state.ticks-(state.trip?.elapsedTicks??0)));
}

function paintActiveTrip(trip) {
  const [from,to,fraction=0]=trip.position;
  const [x,y]=point(from);
  const [endX,endY]=to?point(to):[x,y];
  const pawnX=x+(endX-x)*fraction;
  const pawnY=y+(endY-y)*fraction;
  paintPawn(pawnX,pawnY,trip.mode,Math.floor(trip.animationElapsed/120)%2,trip.position,trip.animationElapsed);
  return [pawnX,pawnY];
}

function startTrip(destination,mode,{route,ticks,fare,arrives,walkingThisWeek},previousTrip=null) {
  const traveler=state;
  const week=state.week;
  const tester=typeof vgaTester==='undefined'?null:vgaTester;
  let vehicle=previousTrip?.vehicle;
  if (!previousTrip && typeof vgaRideCars!=='undefined' && mode==='rideshare') {
    vehicle=vgaRideCars[state.rideshareTrips++%vgaRideCars.length];
  } else if (!previousTrip && typeof vgaTownCars!=='undefined' && mode==='chauffeur') {
    vehicle=vgaTownCars[state.seat%vgaTownCars.length];
  }
  const {path,startFraction=0}=route;
  const factor=movement[mode].percent/100;
  const walkingBefore=previousTrip?.walkingTraveled??0;
  const trip={destination,mode,route,ticks,fare,vehicle,walkingTraveled:walkingBefore,
    elapsedTicks:walkingBefore*factor,animationElapsed:previousTrip?.animationElapsed??0,
    position:path.length>1?[path[0],path[1],startFraction]:[path[0]]};
  state.trip=trip;
  syncGameMusic();
  tester?.beginTrip(path);
  state.message='';
  render();

  const isCurrent=()=>state===traveler && state.week===week && state.trip===trip;
  function finishTrip() {
    if (!isCurrent()) return;
    stopGameMusic();
    const spent=Math.min(ticks,state.ticks);
    spendActionTime(spent);
    state.cash=roundCurrency(state.cash-fare);
    state.ledger.fares=roundCurrency(state.ledger.fares+fare);
    if (walkingBefore+walkingThisWeek>actionTimeEpsilon) {
      if (mode==='walk' || mode==='bike') {
        state.ledger.activeTravelDistance=(state.ledger.activeTravelDistance??0)+walkingBefore+walkingThisWeek;
      }
      if (mode==='bike') state.ledger.bikeRidden=state.bikeFleet?.item??null;
      if (mode==='scooter') state.ledger.scooterRidden=ownedScooter()?.id??null;
    }
    state.trip=null;
    const message=()=>{
      const duration=actionTimeText(spent,' Travel used ','.');
      const cost=fare?` Fare ${money(fare)}.`:'';
      const outcome=arrives?`Arrived at ${fullName(destination)}.`
        :`The week ended before you reached ${fullName(destination)}.`;
      return outcome+duration+cost;
    };
    if (!arrives) {
      state.ledger.unfinishedTrip=destination;
      endWeek(message);
      keepPawnVisible(...point(state.home));
      render();
      return;
    }
    state.current=destination;
    if (destination!=='bare') delete state.clubCoverWeek;
    completeAction(message);
    if (state!==traveler || state.week!==week || matchWinner) return;
    keepPawnVisible(...point(state.current));
    if (tester) {
      setView('player');
      buttons.get(destination).focus({preventScroll:true});
    }
    openShop();
  }

  if (reducedMotion.matches || walkingThisWeek<=actionTimeEpsilon) {
    finishTrip();
    return;
  }
  const weights=path.slice(1).map((to,index)=>roadTravelTicks(path[index],to));
  const duration=Math.min(2400,520+travelTicks(route.ticks,mode)*135);
  const travelDuration=duration*walkingThisWeek/route.ticks;
  const animationBefore=trip.animationElapsed;
  keepPawnVisible(...paintActiveTrip(trip));
  let start;
  function animate(now) {
    if (!isCurrent()) return;
    start??=now;
    const elapsed=now-start;
    if (elapsed>=travelDuration) {
      finishTrip();
      return;
    }
    const walked=route.ticks*elapsed/duration;
    trip.walkingTraveled=walkingBefore+walked;
    trip.elapsedTicks=trip.walkingTraveled*factor;
    trip.animationElapsed=animationBefore+elapsed;
    let remaining=walked+weights[0]*startFraction;
    let segment=0;
    while (remaining>weights[segment] && segment<weights.length-1) remaining-=weights[segment++];
    trip.position=[path[segment],path[segment+1],Math.min(1,remaining/weights[segment])];
    renderTravelClock();
    keepPawnVisible(...paintActiveTrip(trip));
    requestAnimationFrame(animate);
  }
  requestAnimationFrame(animate);
}
