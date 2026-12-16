import assert from 'node:assert/strict';
import test from 'node:test';
import {openBrowser} from './browser.mjs';

const lan = process.env.FASTLANE_LAN_URL;
const local = process.env.FASTLANE_WEB_URL ?? 'http://127.0.0.1:5173/';
const settings = {viewport:{width:1366,height:768},ignoreHTTPSErrors:true,reducedMotion:'reduce'};
const names = ['QA Occupancy Cedar','QA Occupancy Maple'];
const button = (scope,name) => scope.getByRole('button',{name,exact:typeof name === 'string'});
const dialog = (page,name) => page.getByRole('dialog',{name,exact:true});
const hud = page=>page.locator('.hud');
const money = cents=>'$'+(cents/100).toFixed(2);

async function snapshot(page,path='/api/session') {
  const response = await page.request.get(path);
  assert(response.ok());
  return (await response.json()).snapshot;
}

function replyFor(page,type) {
  return page.waitForResponse(response=>new URL(response.url()).pathname === '/api/action' &&
    response.request().postDataJSON()?.command?.type === type);
}

function watchPublic(page) {
  const frames = new Map();
  page.on('websocket',socket=>{
    if (new URL(socket.url()).pathname !== '/live') return;
    socket.on('framereceived',({payload})=>{
      const frame = JSON.parse(String(payload));
      if (frame.type === 'snapshot') frames.set(frame.revision,frame.game);
    });
  });
  return frames;
}

async function withRoom(play) {
  const browser = await openBrowser({showActionTimes:true});
  let host;
  try {
    const baseURL = new URL(lan).origin;
    const [hostPage,owner,peer] = await Promise.all([0,1,2].map(()=>browser.newPage({...settings,baseURL})));
    host = hostPage;
    for (const page of [host,owner,peer]) page.setDefaultTimeout(10_000);
    const hostFrames = watchPublic(host);
    const peerFrames = watchPublic(peer);
    await host.goto('/');
    await host.getByRole('link',{name:'Play at the same time',exact:true}).click();
    await host.getByLabel('Player capacity').selectOption('2');
    const created = host.waitForResponse(response=>new URL(response.url()).pathname === '/api/rooms');
    await button(host,'Create room').click();
    const {snapshot:{code}} = await (await created).json();
    for (const [page,name] of [[owner,names[0]],[peer,names[1]]]) {
      await page.goto('/network');
      await page.getByLabel('Room code',{exact:true}).fill(code);
      await button(page,'Find room').click();
      await page.getByLabel('Player name',{exact:true}).fill(name);
      await button(page,'Join room').click();
      await page.getByText('Waiting for host to start',{exact:true}).waitFor();
    }
    await button(host,'Start game').click();
    await Promise.all([owner,peer].map(page=>button(page,'End Week').waitFor()));
    await play({browser,baseURL,code,host,owner,peer,hostFrames,peerFrames});
  } finally {
    try {
      if (host) for (const name of names) {
        const kick = button(host,`Kick player ${name}`);
        if (!await kick.isVisible()) continue;
        await kick.click();
        await button(host,'Confirm kick').click();
        await kick.waitFor({state:'hidden'});
      }
    } finally {
      await browser.close();
    }
  }
}

async function visit(page,district,name,mode='Rideshare') {
  const close = button(page,'Close venue');
  if (await close.isVisible()) {
    await close.click();
    await close.waitFor({state:'hidden'});
  }
  await page.getByRole('combobox',{name:'Map view',exact:true}).selectOption({label:district});
  await button(page,name).click();
  const trip = dialog(page,'Travel review');
  const venue = page.getByRole('region',{name:name+' venue',exact:true});
  await trip.or(venue).first().waitFor();
  if (await trip.isVisible()) {
    await trip.getByRole('radio',{name:mode,exact:true}).check();
    await button(trip,'Confirm trip').click();
  }
  await venue.waitFor();
  const greeting = button(venue,'Dismiss greeting');
  if (await greeting.isVisible()) await greeting.click();
  return venue;
}

async function openTV(browser,host,baseURL,code) {
  const display = await browser.newPage({...settings,baseURL});
  await button(host,'Enable TV display').click();
  const opened = host.context().waitForEvent('page');
  await host.getByRole('link',{name:'Open TV display',exact:true}).click();
  const popup = await opened;
  const heading = page=>page.getByRole('heading',{name:`Room ${code}`,exact:true});
  await heading(popup).waitFor();
  const cookies = (await host.context().cookies()).filter(cookie=>cookie.name === 'flf_display');
  assert.equal(cookies.length,1);
  await display.context().addCookies(cookies);
  await popup.close();
  await display.goto('/display');
  await heading(display).waitFor();
  return display;
}

test('only the employed occupant works and the visitor, host and TV see the same departure revision', {
  timeout:65_000,skip:!lan && 'Set FASTLANE_LAN_URL to an isolated LAN authority',
},async()=>{
  await withRoom(async({browser,baseURL,code,host,owner,peer,hostFrames,peerFrames})=>{
    const tv = await openTV(browser,host,baseURL,code);
    const dollar = await visit(peer,'West End','Dollarish');
    const initial = await snapshot(peer);
    assert.equal(initial.game.town.vacancy.available,true);
    assert.equal(await dollar.getByRole('button',{name:/Apply|^Work/}).count(),0);
    const obsolete = await peer.request.post('/api/action',{headers:{Origin:baseURL},data:{command:{
      type:'claimJob',id:'c021-obsolete-counter-application',seat:2,week:1,vacancyVersion:initial.game.town.vacancy.version,
    }}});
    assert(obsolete.ok());
    const rejectedClaim = await obsolete.json();
    assert.equal(rejectedClaim.receipt.ok,false);
    assert.match(rejectedClaim.receipt.message,/Employment Office/);
    assert.deepEqual(rejectedClaim.snapshot.player,initial.player);
    assert.deepEqual(rejectedClaim.snapshot.game.town.vacancy,initial.game.town.vacancy);

    const office = await visit(peer,'South End','Employment Office');
    const application = replyFor(peer,'applyJob');
    await button(office,'Apply for Stockroom Clerk at Dollarish').click();
    const employed = await (await application).json();
    assert.equal(employed.snapshot.player.job,'dollar:stock');
    assert.equal(employed.receipt.hired,true);
    const staff = await visit(peer,'West End','Dollarish');
    assert(await button(staff,'Work shift').isEnabled());
    assert.equal(await staff.getByRole('button',{name:/Apply/}).count(),0);
    const [workplace,visitor] = await Promise.all([owner,peer].map(page=>visit(page,'Main Street','Poutine Palace')));
    for (const page of [host,tv]) {
      for (const seat of [1,2]) await page.locator(`li[data-seat="${seat}"] [data-public-location]`)
        .getByText('Poutine Palace',{exact:true}).waitFor();
    }
    await peer.locator('.map-viewport [data-pawn="1"]').waitFor();
    await peer.locator('.map-viewport [data-pawn="2"]').waitFor();
    assert(await button(workplace,'Work shift').isEnabled());
    assert.equal(await visitor.getByRole('button',{name:/^Work/}).count(),0);
    assert(await button(visitor,'Eat From Garbage').isEnabled());
    await visitor.locator('[data-item="garden-poutine"]').click();
    assert(await button(visitor,/^Buy Garden Salad Poutine/).isEnabled());
    const peerBefore = (await snapshot(peer)).player;
    const rejected = await peer.request.post('/api/action',{headers:{Origin:baseURL},data:{command:{
      type:'work',id:'c021-visitor-shift',week:1,seat:2,
    }}});
    assert(rejected.ok());
    const illegal = await rejected.json();
    assert.equal(illegal.receipt.ok,false);
    assert.match(illegal.receipt.message,/No paid shift/);
    assert.deepEqual(illegal.snapshot.player.ledger,peerBefore.ledger);
    const ownerBefore = (await snapshot(owner)).player;
    const shifted = replyFor(owner,'work');
    await button(workplace,'Work shift').click();
    const work = await (await shifted).json();
    assert.equal(work.receipt.amount,9000);
    assert.deepEqual([work.snapshot.player.cash,work.snapshot.player.minutes],[ownerBefore.cash+9000,ownerBefore.minutes-480]);
    await visitor.locator('[data-worker-portrait]').waitFor();
    assert.doesNotMatch(await visitor.innerText(),/earned \$90\.00/);

    const workerPawnOnVisitorMap = peer.locator('.map-viewport [data-pawn="1"]');
    const point = pawn=>pawn.evaluate(element=>[element.style.left,element.style.top]);
    const occupiedPoint = await point(workerPawnOnVisitorMap);
    const gotTVRevision = tv.waitForResponse(async response=>{
      if (!response.ok() || new URL(response.url()).pathname !== '/api/display') return false;
      const latest = (await response.json()).snapshot;
      return latest.game?.seats[0]?.location === 'corner' && !latest.game.seats[0].trip && latest.game.seats[1]?.location === 'poutine';
    });
    await visit(owner,'Main Street','Corner Stop Convenience');
    const afterTV = (await (await gotTVRevision).json()).snapshot;
    for (const page of [host,tv]) {
      await page.locator('li[data-seat="1"] [data-public-location]').getByText('Corner Stop',{exact:true}).waitFor();
      await page.locator('li[data-seat="2"] [data-public-location]').getByText('Poutine Palace',{exact:true}).waitFor();
      await page.getByRole('region',{name:'Town board',exact:true}).waitFor();
    }
    const authority = await snapshot(host);
    assert.equal(afterTV.revision,authority.revision);
    assert.deepEqual(hostFrames.get(afterTV.revision),afterTV.game);
    assert.deepEqual(peerFrames.get(afterTV.revision),afterTV.game);
    assert.deepEqual(await point(host.locator('[data-pawn="1"]')),await point(tv.locator('[data-pawn="1"]')));
    assert.notDeepEqual(await point(workerPawnOnVisitorMap),occupiedPoint);
    assert.equal((await snapshot(peer)).player.location,'poutine');
    assert(await visitor.isVisible());
    assert.equal(await tv.getByRole('button').count(),0);
    assert.doesNotMatch(JSON.stringify(afterTV),/"(?:cash|minutes|job|ledger|workerPortrait)"\s*:/);
  });
});

async function workStudyFilm(page,readHours,{authority=false}={}) {
  const start = await readHours();
  const fares = [];
  let travel = 0;
  async function go(district,name) {
    const previous = await readHours();
    const venue = await visit(page,district,name);
    const current = await readHours();
    travel += previous.minutes-current.minutes;
    fares.push(previous.cash-current.cash);
    return venue;
  }
  const work = await go('Main Street','Poutine Palace');
  const beforeWork = await readHours();
  const paid = authority && replyFor(page,'work');
  await button(work,'Work shift').click();
  if (paid) assert.equal((await (await paid).json()).receipt.amount,9000);
  await work.getByText(/earned \$90\.00/).waitFor();
  assert.deepEqual(await readHours(),{cash:beforeWork.cash+9000,minutes:beforeWork.minutes-480});

  const uni = await go('Campus & Civic','Bovine University');
  const beforeStudy = await readHours();
  await button(uni,'Technology').click();
  await button(uni,'Study Programming Fundamentals').click();
  const course = dialog(page,'Review study');
  await course.getByText('Tuition $60.00',{exact:true}).waitFor();
  await course.getByText('Study time 8h',{exact:true}).waitFor();
  const studied = authority && replyFor(page,'studyCourse');
  await button(course,'Confirm study').click();
  if (studied) assert.equal((await (await studied).json()).receipt.amount,6000);
  await uni.locator('[data-course-row="course-programming"]').getByText('1/3',{exact:true}).waitFor();
  assert.deepEqual(await readHours(),{cash:beforeStudy.cash-6000,minutes:beforeStudy.minutes-480});

  const cinema = await go('Main Street','Cinemeh');
  const beforeFilm = await readHours();
  const first = cinema.locator('[data-service-option]').first();
  const title = await first.locator('span').innerText();
  await first.click();
  const film = cinema.locator(`[data-film="${await first.getAttribute('data-service-option')}"]`);
  const cost = await film.innerText();
  const time = await film.getAttribute('aria-description');
  const cents = Math.round(Number(cost.slice(1))*100);
  const minutes = parseMinutes(time);
  const watched = authority && replyFor(page,'watchFilm');
  await film.click();
  if (watched) assert.equal((await (await watched).json()).receipt.amount,cents);
  await cinema.getByText(/^Watched /).waitFor();
  const final = await readHours();
  const totalFare = fares.reduce((sum,amount)=>sum+amount,0);
  assert.deepEqual(final,{cash:start.cash-totalFare+9000-6000-cents,minutes:start.minutes-travel-480-480-minutes});
  return {title,cents,totalFare,final};
}

function parseMinutes(text) {
  const match = text.match(/^(?:(\d+)h)?\s*(?:(\d+)m)?$/);
  assert(match && (match[1] || match[2]),text);
  return Number(match[1] ?? 0)*60+Number(match[2] ?? 0);
}

async function localHours(page) {
  const text = await hud(page).innerText();
  const cash = text.match(/Cash\s*\$([\d,]+\.\d\d)/)?.[1];
  const hours = text.match(/Hours\s*((?:\d+h)?\s*(?:\d+m)?)/)?.[1].trim();
  assert(cash && hours,text);
  return {cash:Math.round(Number(cash.replaceAll(',',''))*100),minutes:parseMinutes(hours)};
}

async function openRecap(page) {
  const phone = button(page,'Phone');
  if (await phone.isVisible()) await phone.click();
  await button(page,'Previous Week Recap').click();
  return dialog(page,'Previous Week Recap');
}

async function closeRecap(page,recap) {
  await button(recap,'Close Previous Week Recap').click();
  const phone = button(dialog(page,'Phone'),'Close Phone');
  if (await phone.isVisible()) await phone.click();
}

async function recapRows(recap,expected) {
  await recap.getByText('Week 1',{exact:true}).waitFor();
  const rows = await recap.locator('dl > dt').evaluateAll(labels=>Object.fromEntries(labels.map(label=>[
    label.textContent.trim(),label.nextElementSibling.textContent.trim(),
  ])));
  for (const [name,value] of Object.entries({
    Wages:'$90.00','Hours worked':'8h',Tuition:'$60.00','Course progress':'Programming Fundamentals 1/3',
    'Cinemeh films':expected.title,Purchases:money(expected.cents),Fares:money(expected.totalFare),'Ended at':'Cinemeh',
  })) assert.equal(rows[name],value,name);
  return rows;
}

test('local Ready hides the work, study and film recap until its original seat returns', {timeout:65_000},async()=>{
  const browser = await openBrowser({showActionTimes:true});
  try {
    const page = await browser.newPage(settings);
    page.setDefaultTimeout(10_000);
    await page.goto(local);
    await button(page,'Play on one screen').click();
    await page.getByLabel('Player 1',{exact:true}).fill(names[0]);
    await page.getByLabel('Player 2',{exact:true}).fill(names[1]);
    await button(page,'Start game').click();
    await button(page,'Ready').click();
    const activity = await workStudyFilm(page,()=>localHours(page));
    await button(page,'End Week').click();
    await page.getByText(`Pass to ${names[1]}`,{exact:true}).waitFor();
    assert.equal(await hud(page).count(),0);
    assert(!(await page.locator('main#board').innerText()).includes(activity.title));
    await button(page,'Ready').click();
    const empty = await openRecap(page);
    await empty.getByText('No completed week yet.',{exact:true}).waitFor();
    await closeRecap(page,empty);
    await button(page,'End Week').click();
    await page.getByRole('region',{name:'Start of week'}).getByRole('heading',{name:`Week 2 - ${names[0]}`,exact:true}).waitFor();
    await button(page,'Ready').click();
    await hud(page).getByText('Week 2',{exact:true}).waitFor();
    await recapRows(await openRecap(page),activity);
  } finally {
    await browser.close();
  }
});

test('LAN authority clock and private work, study and film recap survive controller reload', {
  timeout:70_000,skip:!lan && 'Set FASTLANE_LAN_URL to an isolated LAN authority',
},async()=>{
  await withRoom(async({host,owner,peer})=>{
    const activity = await workStudyFilm(owner,async()=>{
      const {cash,minutes} = (await snapshot(owner)).player;
      return {cash,minutes};
    },{authority:true});
    await button(owner,'End Week').click();
    await owner.getByText(/Waiting for other players/i).waitFor();
    const ownerRecap = await openRecap(owner);
    const rows = await recapRows(ownerRecap,activity);
    const original = (await snapshot(owner)).player.recap;
    assert.deepEqual([original.wages,original.tuition,original.purchases,original.fares,original.minutesWorked],
      [9000,6000,activity.cents,activity.totalFare,480]);
    assert.equal(original.cash,activity.final.cash);
    assert.equal(original.filmsWatched[0].title,activity.title);
    await closeRecap(owner,ownerRecap);
    assert.equal((await snapshot(peer)).player.recap,undefined);
    const empty = await openRecap(peer);
    await empty.getByText('No completed week yet.',{exact:true}).waitFor();
    await closeRecap(peer,empty);
    await button(peer,'End Week').click();
    await hud(owner).getByText('Week 2',{exact:true}).waitFor();
    await owner.reload();
    await hud(owner).getByText('Week 2',{exact:true}).waitFor();
    assert.deepEqual((await snapshot(owner)).player.recap,original);
    assert.deepEqual(await recapRows(await openRecap(owner),activity),rows);
    assert.equal((await snapshot(peer)).player.recap.filmsWatched,undefined);
    assert.doesNotMatch(JSON.stringify(await snapshot(host)),/"(?:tuition|filmsWatched|minutesWorked|coursesStudied)"\s*:/);
  });
});
