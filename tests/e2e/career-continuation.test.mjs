import {hiringRules} from '../../packages/game-core/hiring.ts';
import assert from 'node:assert/strict';
import test from 'node:test';
import {openRooms} from '../../apps/server/rooms.mjs';
import {apply,beginWeek,projectPlayer} from '../../packages/game-core/index.ts';
import {openBrowser,closeWeeklyUpdates} from './browser.mjs';
import {openSeededLan} from './seeded-lan.mjs';

const libraryName = 'Magic Bullet Book Repository';
const universityName = 'Bovine University';
const button = (scope,name) => scope.getByRole('button',{name,exact:true});
const dialog = (page,name) => page.getByRole('dialog',{name,exact:true});

function savedCareer(seed,studyPercent,prepare) {
  const now = Date.now();
  const rooms = openRooms(':memory:',{grace:30000,briefing:250,changed:()=>{}});
  const {room,token:hostToken} = rooms.create({mode:'simultaneous',capacity:2,seed,studyPercent,startingCash:500000},now);
  const tokens = [hostToken,...['Plan Cedar','Plan Maple'].map(name=>{
    const {token,seat} = rooms.join(room,name,undefined,now);
    rooms.setPresence(room,seat,true,now);
    return token;
  })];
  rooms.start(room,now);
  let match = beginWeek(room.match);
  let serial = 0;
  const player = () => projectPlayer(match,1);
  function send(action,seat=1) {
    const command = {...action,id:'career-seed-'+ ++serial,seat,week:match.week};
    const {state,receipt} = apply(match,command,now);
    assert(receipt.ok,receipt.message);
    match = state;
    return {command,receipt};
  }
  const evidence = prepare({player,send,at(venue){match.seats[0].location = venue;},week(){
    for (const seat of [1,2]) send({type:'endWeek'},seat);
    match = beginWeek(match);
  },file(id){
    const p = player();
    const vacancy = p.hiring.jobs.find(job=>job.id === id);
    return send({type:'fileJobApplication',job:id,channel:'computer',quoteVersion:p.version,
      vacancyVersion:vacancy.version,vacancySerial:vacancy.vacancySerial});
  }});
  return {room:{...room,match,briefingUntil:null},tokens,evidence};
}

async function withCareer(fixture,play) {
  const authority = await openSeededLan(fixture.room);
  let browser;
  try {
    const {baseURL} = authority;
    browser = await openBrowser({showActionTimes:true});
    const open = async token => {
      const page = await browser.newPage({baseURL,viewport:{width:1366,height:768},reducedMotion:'reduce'});
      page.setDefaultTimeout(8000);
      await page.context().addCookies([{url:baseURL,name:'flf_session',value:`${fixture.room.code}.${token}`,httpOnly:true}]);
      await page.goto('/network');
      return page;
    };
    const [host,page,peer] = await Promise.all(fixture.tokens.map(open));
    await closeWeeklyUpdates(page);
    await button(page,'End Week').waitFor();
    await play({page,peer,host,baseURL});
  } finally {
    await Promise.all([browser?.close(),authority.close()]);
  }
}

async function state(page) {
  const response = await page.request.get('/api/session');
  assert(response.ok());
  return (await response.json()).snapshot;
}

function responseFor(page,type) {
  return page.waitForResponse(response=>new URL(response.url()).pathname === '/api/action' &&
    response.request().postDataJSON()?.command?.type === type);
}

// Seed pre-change callbacks in the fixture only. The standalone server still
// enforces office-only hiring when loading a room with outstanding offers.
async function checkInactiveOffer(page,before,job) {
  assert.equal(before.hiring.access.computer,false);
  assert.deepEqual(before.hiring.jobs,[]);
  const {code,seat,game} = await state(page);
  const response = await page.request.post('/api/action',{headers:{Origin:new URL(page.url()).origin},
    data:{command:{type:'acceptJobOffer',channel:'computer',job,quoteVersion:before.version,
      id:'legacy-'+code,seat,week:game.week}}});
  const reply = await response.json();
  assert.equal(reply.receipt.ok,false);
  assert.match(reply.receipt.message,/Employment Office/);
  await page.reload();
  const after = (await state(page)).player;
  assert.deepEqual(after.hiring.offers,before.hiring.offers);
  assert.deepEqual([after.job,after.cash,after.minutes],[before.job,before.cash,before.minutes]);
}

async function openLibrary(page) {
  await page.getByRole('combobox',{name:'Map view',exact:true}).selectOption({label:'Campus & Civic'});
  await button(page,libraryName).click();
  const venue = page.getByRole('region',{name:libraryName+' venue',exact:true});
  await button(venue,'Job Applications').click();
  return dialog(page,'Job Applications');
}

test('a LAN prerequisite stays selected through peer settlement and Study applies one level immediately', {timeout:45_000}, async()=>{
  const fixture=savedCareer(42,100,({at,send,player})=>{
    at('uni');
    send({type:'studyCourse',course:'course-programming',quoteVersion:player().version});
  });
  await withCareer(fixture,async({page,peer})=>{
    await page.getByRole('combobox',{name:'Map view',exact:true}).selectOption({label:'Campus & Civic'});
    await button(page,universityName).click();
    const venue=page.getByRole('region',{name:universityName+' venue',exact:true});
    await button(venue,'Technology').click();
    await button(venue,'Data Structures').click();
    const details=venue.locator('.study-details');
    const prerequisite=button(details,'Study prerequisite Programming Fundamentals');
    assert(await button(venue,'Study Data Structures').isDisabled());
    const before=(await state(page)).player;
    const settled=responseFor(peer,'endWeek');
    await button(peer,'End Week').click();
    assert((await (await settled).json()).receipt.settled);
    assert.equal((await state(page)).game.seats[1].phase,'finished');
    await details.getByRole('heading',{name:'Data Structures',exact:true}).waitFor();
    const unchanged=(await state(page)).player;
    assert.deepEqual([unchanged.cash,unchanged.minutes,unchanged.version],[before.cash,before.minutes,before.version]);
    const committed=responseFor(page,'studyCourse');
    await prerequisite.press('Enter');
    const {receipt,snapshot:{player}}=await (await committed).json();
    assert.equal(receipt.amount,0);
    assert.equal(player.minutes,before.minutes-480);
    assert.equal(player.education.courses.find(course=>course.id==='course-programming').progress,2);
    assert.equal(player.education.courses.find(course=>course.id==='course-data-structures').progress,0);
    await details.getByText(/Programming Fundamentals · 2\/3 levels/).waitFor();
    assert(await prerequisite.evaluate(control=>control===document.activeElement));
    assert.equal(await dialog(page,'Review study').count(),0);
  });
});

test('an Employment Office Architecture plan resumes a partly paid prerequisite at Bovine', {timeout:60_000}, async()=>{
  const fixture = savedCareer(3,25,({at,send,player})=>{
    at('uni');
    for (const [course,levels] of [['course-programming',3],['course-data-structures',3]]) {
      for (let level=0;level<levels;level++) send({type:'studyCourse',course,quoteVersion:player().version});
    }
    at('employment');
  });
  await withCareer(fixture,async({page,peer})=>{
    await button(page,'Employment Office').click();
    const search = page.locator('.venue[data-venue="employment"]');
    await search.locator('[data-job="techno:architect"]').click();
    const before = (await state(page)).player;
    const chosen = responseFor(page,'careerPlan');
    await button(search,'Plan at Bovine University').click();
    const planSaved = await (await chosen).json();
    assert(planSaved.receipt.ok,planSaved.receipt.message);
    assert.equal(planSaved.snapshot.player.career.planTarget.id,'techno:architect');
    assert.deepEqual([planSaved.snapshot.player.cash,planSaved.snapshot.player.minutes],[before.cash,before.minutes]);
    await button(search,'Close venue').click();
    await search.waitFor({state:'hidden'});
    await button(page,'Go to University').click();
    const plan = page.getByRole('region',{name:'Career plan for Software Architect',exact:true});
    await plan.getByText('Remaining tuition $420.00',{exact:true}).waitFor();
    await plan.getByText('Estimated study time 69h 30m',{exact:true}).waitFor();
    const prerequisites = plan.locator('.course-group').filter({hasText:'Required courses and prerequisites'}).locator('[data-course-row]');
    assert.deepEqual(await prerequisites.evaluateAll(rows=>rows.map(node=>node.dataset.courseRow)),
      ['course-programming','course-data-structures','course-databases','course-architecture']);
    const completed = plan.locator('[data-course-row="course-programming"]');
    assert.equal(await completed.locator('[aria-label="Completed"]').count(),1);
    const started = plan.locator('[data-course-row="course-data-structures"]');
    await started.getByText('3/4',{exact:true}).waitFor();
    const beforeStudy = (await state(page)).player;
    const paid = responseFor(page,'studyCourse');
    await button(started,'Study Data Structures').click();
    const {receipt,snapshot:{player}} = await (await paid).json();
    assert(receipt.ok,receipt.message);
    assert.equal(receipt.amount,0);
    assert.deepEqual([player.cash,player.minutes,player.ledger.tuition],[beforeStudy.cash,beforeStudy.minutes-150,12000]);
    assert.deepEqual([player.career.plan.tuition,player.career.plan.minutes],[42000,4020]);
    await plan.getByText('Estimated study time 67h',{exact:true}).waitFor();
    await started.locator('[aria-label="Completed"]').waitFor();
    const ready = plan.locator('[data-course-row="course-databases"]');
    assert(await button(ready,'Study Databases').isEnabled());
    assert(await button(plan,'Study Software Architecture').isDisabled());
    assert.equal((await state(peer)).player.career.planTarget,undefined);
  });
});

test('saved callback and another pending filing respect current hiring access after reload', {timeout:50_000}, async t=>{
  const legacy = !hiringRules.remoteEnabled();
  if (legacy) t.mock.method(hiringRules,'remoteEnabled',()=>true);
  const target = 'pawn:counter';
  const fixture = savedCareer(4,100,seed=>{
    seed.at('library');
    const closed = seed.player().hiring.jobs.find(job=>job.id === target);
    assert.deepEqual([closed.available,closed.nextOpening],[false,2]);
    seed.file(target);
    seed.file('box-factory:folder');
    seed.week();
    seed.at('library');
  });
  await withCareer(fixture,async({page,peer,host})=>{
    const before = (await state(page)).player;
    assert.deepEqual(before.hiring.pending.map(({job,dueWeek})=>[job,dueWeek]),[['box-factory:folder',3]]);
    assert.deepEqual(before.hiring.offers.map(({job})=>job),[target]);
    if (legacy) return checkInactiveOffer(page,before,target);
    assert.equal(before.hiring.jobs.find(job=>job.id === target).available,true);
    const jobs = await openLibrary(page);
    await button(jobs,'Applications and offers').click();
    await jobs.locator(`[data-hiring-job="${target}"]`).click();
    await button(jobs,'Accept offer').click();
    const confirmation = dialog(page,'Review job offer');
    const acceptance = responseFor(page,'acceptJobOffer');
    await button(confirmation,'Confirm job offer').click();
    const {receipt,snapshot:{player}} = await (await acceptance).json();
    assert(receipt.ok && receipt.hired,receipt.message);
    assert.equal(player.job,target);
    assert.deepEqual([player.cash,player.minutes,player.ledger.purchases],[before.cash,before.minutes,before.ledger.purchases]);
    assert.deepEqual(player.hiring.pending,before.hiring.pending);
    assert.deepEqual(player.hiring.offers,[]);
    assert.equal(player.hiring.results[target].status,'Accepted');
    await page.reload();
    const card = page.getByRole('complementary',{name:'Employment',exact:true});
    await card.getByText('Accepted Counter Assistant.',{exact:true}).waitFor();
    assert.equal(await card.getByRole('heading',{name:'Hired',exact:true}).count(),1);
    assert.equal(await card.getByText(/Online job offer available for Counter Assistant/).count(),0);
    assert.doesNotMatch(await peer.locator('main#board').textContent(),/Accepted Counter Assistant/);
    assert.doesNotMatch(JSON.stringify(await state(host)),/Counter Assistant|box-factory:folder|employmentNotices/);
  });
});

test('multiple saved callbacks preserve paid history and respect current hiring access', {timeout:50_000}, async t=>{
  const legacy = !hiringRules.remoteEnabled();
  if (legacy) t.mock.method(hiringRules,'remoteEnabled',()=>true);
  const fixture = savedCareer(38,100,seed=>{
    seed.at('library');
    const filed = ['slum:grounds','dollar:stock','liquor:shelf','corner:cashier','threads:sales'].map(seed.file);
    assert.deepEqual(filed.map(entry=>entry.receipt.amount),[500,500,500,500,500]);
    seed.week();
    seed.week();
    seed.at('library');
    return filed;
  });
  await withCareer(fixture,async({page,baseURL})=>{
    const start = await state(page);
    const before = start.player;
    assert.equal(start.game.town.marketPercent,-5);
    assert.deepEqual(before.hiring.offers.map(offer=>offer.job),['dollar:stock','threads:sales']);
    if (legacy) return checkInactiveOffer(page,before,'dollar:stock');
    const jobs = await openLibrary(page);
    await button(jobs,'Applications and offers').click();
    await jobs.locator('[data-hiring-job="dollar:stock"]').click();
    await button(jobs,'Accept offer').click();
    const review = dialog(page,'Review job offer');
    await review.getByText('Accepting this offer declines your other online offers this week.',{exact:true}).waitFor();
    const chosen = responseFor(page,'acceptJobOffer');
    await button(review,'Confirm job offer').click();
    const accepted = await (await chosen).json();
    assert(accepted.receipt.ok && accepted.receipt.hired,accepted.receipt.message);
    assert.deepEqual([accepted.snapshot.player.cash,accepted.snapshot.player.minutes],[before.cash,before.minutes]);
    const other = jobs.locator('[data-hiring-job="threads:sales"]');
    await other.getByText('Declined',{exact:true}).waitFor();
    await other.click();
    await jobs.getByText('Declined when you accepted another offer.',{exact:true}).waitFor();
    await button(jobs,'Job listings').click();
    await jobs.getByRole('searchbox',{name:'Search employers',exact:true}).fill('fulfillment');
    await jobs.locator('[data-hiring-job="warehouse:picker"]').click();
    await button(jobs,'Apply online').click();
    const application = dialog(page,'Review online application');
    await application.getByText('Application fee $4.75 · Time 30m',{exact:true}).waitFor();
    const filed = responseFor(page,'fileJobApplication');
    await button(application,'Confirm online application').click();
    const fresh = await (await filed).json();
    assert(fresh.receipt.ok,fresh.receipt.message);
    assert.equal(fresh.receipt.amount,475);
    assert.deepEqual([fresh.snapshot.player.cash,fresh.snapshot.player.minutes],[before.cash-475,before.minutes-30]);
    assert.equal(fresh.snapshot.player.hiring.results['threads:sales'].status,'Declined');
    assert.equal(fresh.snapshot.player.hiring.pending.find(app=>app.job === 'warehouse:picker').channel,'computer');
    for (const entry of fixture.evidence.filter(item=>['dollar:stock','threads:sales'].includes(item.command.job))) {
      const reply = await page.request.post('/api/action',{headers:{Origin:baseURL},data:{command:entry.command}});
      assert(reply.ok());
      assert.deepEqual((await reply.json()).receipt,entry.receipt);
    }
    assert.equal((await state(page)).player.cash,before.cash-475);
    await page.reload();
    const card = page.getByRole('complementary',{name:'Employment',exact:true});
    const declined = card.getByRole('listitem').filter({hasText:'Sales Associate'});
    await declined.getByRole('heading',{name:'Application declined',exact:true}).waitFor();
    await declined.getByText('Declined when you accepted another offer.',{exact:true}).waitFor();
    assert.equal(await declined.getByRole('heading',{name:'Job offer',exact:true}).count(),0);
    assert.equal((await state(page)).player.hiring.pending.find(app=>app.job==='warehouse:picker').channel,'computer');
  });
});
