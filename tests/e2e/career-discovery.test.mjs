import {hiringRules} from '../../packages/game-core/hiring.ts';
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import { test } from 'node:test';
import { localTurnNotice, openBrowser } from './browser.mjs';

const localEntry = process.env.FASTLANE_WEB_URL ?? 'http://127.0.0.1:5173/';
const lanOrigin = process.env.FASTLANE_LAN_URL;
const first = 'QA Discovery Cedar';
const second = 'QA Discovery Maple';
const school = 'Bovine University';
const office = 'Employment Office';
const library = 'Magic Bullet Book Repository';
const folder = 'Box Folder at Box Factory';
const target = 'Junior Programmer at Techno Bros Inc.';
const forecast = 'Next opening: Week 2';
const picker = 'warehouse:picker';
const hazard = 'Work hazard · Falling boxes';
const opts = { viewport: { width: 1366, height: 768 }, ignoreHTTPSErrors: true, reducedMotion: 'reduce' };
const btn = (scope, name) => scope.getByRole('button', { name, exact: typeof name === 'string' });
const dlg = (page, name) => page.getByRole('dialog', { name, exact: true });
const venue = (page, name) => page.getByRole('region', { name: name + ' venue', exact: true });
const query = scope => scope.getByRole('searchbox', { name: 'Search employers', exact: true });
const hud = page => page.locator('.hud');

async function see(scope, text) {
  await scope.getByText(text, { exact: typeof text === 'string' }).first().waitFor();
}

async function pickOnPhone(page,scope,label,choice) {
  await btn(scope,label).tap();
  const picker = dlg(page,label);
  await picker.waitFor();
  assert.equal(await page.locator('.touch-select-dialog[open]').count(),1);
  await btn(picker,choice).tap();
  await picker.waitFor({state:'hidden'});
  assert.equal(await page.locator('.touch-select-dialog[open]').count(),0);
}

async function visit(page, name, district) {
  const close = btn(page, 'Close venue');
  if (await close.isVisible()) {
    await close.click();
    await close.waitFor({ state: 'hidden' });
  }
  const map = page.getByRole('combobox', { name: 'Map view', exact: true });
  if (await map.isVisible()) await map.selectOption({ label: district });
  else await pickOnPhone(page,page,'Map view',district);
  await btn(page, name).click();
  const travel = dlg(page, 'Travel review');
  const panel = venue(page, name);
  await travel.or(panel).first().waitFor();
  if (await travel.isVisible()) await btn(travel, 'Confirm trip').click();
  await panel.waitFor();
  const greeting = btn(panel, 'Dismiss greeting');
  if (await greeting.isVisible()) await greeting.click();
  return panel;
}

async function ids(scope, attribute) {
  return scope.locator('[' + attribute + ']').evaluateAll((rows, attr) =>
    rows.map(element => element.getAttribute(attr)).sort(), attribute);
}

async function edit(input, pattern, expected) {
  await input.fill(pattern);
  await input.press('Backspace');
  await input.press('y');
  assert.equal(await input.inputValue(), expected);
  assert.equal(await input.evaluate(node => node === document.activeElement && node.selectionStart === node.value.length), true);
}

async function stats(page) {
  const text = await hud(page).innerText();
  const cash = text.match(/Cash\s*\$([\d,]+\.\d{2})/);
  const clock = await page.locator('.map-clock-time progress').getAttribute('aria-valuetext');
  const time = clock.match(/used this week, (?:(\d+)h)?\s*(?:(\d+)m)? remaining/);
  assert(cash && time);
  return { cash: Math.round(Number(cash[1].replaceAll(',', '')) * 100), minutes: Number(time[1] ?? 0) * 60 + Number(time[2] ?? 0) };
}

test('Frozen V1 defines a read-only education record and employer search in remote job listings', async () => {
  const [commerce, hiring] = await Promise.all(['fewsters-commerce.js', 'fewsters-hiring.js'].map(name =>
    readFile(new URL('../../reference/v1/' + name, import.meta.url), 'utf8')));
  assert.match(commerce, /\* matches any text\. \? matches one character\./);
  assert.match(commerce, /officeRecordText\('h3','My Education'\)/);
  assert.match(commerce, /officeRecordText\('h4','Courses in Progress'\)/);
  assert.match(hiring, /'Replace career plan':'Plan at Bovine University'/);
});

for (const mode of ['local','network']) test(`mobile venue dropdowns open one picker and close on selection in ${mode} play`,{
  timeout:60_000,skip:mode === 'network' && !lanOrigin && 'Set FASTLANE_LAN_URL to a running game',
},async()=>{
  const browser = await openBrowser();
  try {
    const page = await browser.newPage({...opts,viewport:{width:390,height:844},hasTouch:true,isMobile:true});
    if (mode === 'network') {
      const origin = new URL(lanOrigin).origin;
      const host = await browser.newPage(opts);
      const post = (browserPage,path,data)=>browserPage.request.post(origin+path,{headers:{Origin:origin},data});
      const created = await post(host,'/api/rooms',{capacity:2});
      assert.equal(created.status(),201);
      const {snapshot:{code}} = await created.json();
      assert.equal((await post(page,'/api/join',{code,name:first})).status(),201);
      const peer = await browser.newPage(opts);
      assert.equal((await post(peer,'/api/join',{code,name:second})).status(),201);
      await page.goto(origin+'/network');
      await peer.goto(origin+'/network');
      assert.equal((await post(host,'/api/host/start',{})).status(),200);
      await btn(page,'End Week').waitFor();
      await peer.getByRole('combobox',{name:'Map view',exact:true}).waitFor();
      assert.equal(await peer.locator('[data-touch-select-trigger]').count(),0);
    } else {
      await page.goto(localEntry);
      for (const name of ['Play on one screen','Start game','Ready']) await btn(page,name).click();
    }
    const employment = await visit(page,office,'South End');
    const business = employment.locator('select[name="office-business"]');
    const list = employment.locator('.office-businesses');
    await btn(employment,'Business').waitFor();
    assert.equal(await list.isVisible(),false);
    assert.equal(await business.isVisible(),false);
    assert.equal(await business.inputValue(),'all');
    await employment.locator('label.office-business-picker').dispatchEvent('click');
    await dlg(page,'Business').waitFor();
    await page.keyboard.press('Escape');
    await dlg(page,'Business').waitFor({state:'hidden'});
    assert(await employment.isVisible());
    assert.equal(await business.inputValue(),'all');
    const store = await business.locator('option[value="corner"]').innerText();
    await pickOnPhone(page,employment,'Business',store);
    assert.equal(await business.inputValue(),'corner');
    assert(await employment.locator('[data-job="corner:cashier"]').isVisible());
    assert.equal(await employment.locator('[data-job="warehouse:picker"]').count(),0);
    await page.setViewportSize({width:1500,height:900});
    await list.waitFor();
    assert.equal(await list.locator('[data-office-business="corner"]').getAttribute('aria-pressed'),'true');
    assert.equal(await business.isVisible(),false);
    await page.setViewportSize({width:390,height:844});

    const repository = await visit(page,library,'Campus & Civic');
    assert.equal(await repository.locator('option').filter({hasText:'Job Applications'}).count(),0);
    assert.equal(await btn(repository,'Job Applications').count(),0);

    const food = await visit(page,'Poutine Palace','Main Street');
    const foodCategories = food.locator('select[data-venue-picker]');
    const foodLabel = await foodCategories.locator('option').nth(1).innerText();
    await pickOnPhone(page,food,'Category',foodLabel);
    assert.equal(await food.getAttribute('data-venue-category'),foodLabel);

    const campus = await visit(page,school,'Campus & Civic');
    await pickOnPhone(page,campus,'Category','In Progress');
    await see(campus,'No courses in progress.');
    const desk = await visit(page,'Cry Blame Compensate News','Main Street');
    const target = desk.locator('select[name="news-target"]');
    const player = await target.locator('option[value="2"]').innerText();
    await pickOnPhone(page,desk,'Player',player);
    assert.equal(await target.inputValue(),'2');
    assert.equal(await target.isVisible(),false);
  } finally { await browser.close(); }
});

test('Warehouse work and the Office show the actual frozen hazard while a safe job omits it',{timeout:55_000},async()=>{
  const browser = await openBrowser();
  try {
    const page = await browser.newPage(opts);
    await page.goto(localEntry);
    for (const name of ['Play on one screen','Start game','Ready']) await btn(page,name).click();
    const employment = await visit(page,office,'South End');
    const initial = await stats(page);
    await employment.locator('[data-job="corner:cashier"]').click();
    assert.equal(await employment.locator('.job-details .work-hazard').count(),0);
    await employment.locator(`[data-job="${picker}"]`).click();
    await see(employment.locator('.job-details'),hazard);
    assert.deepEqual(await stats(page),initial);
    await employment.locator(`[data-apply="${picker}"]`).click();
    await see(employment,/Hired as Picker/);
    const warehouse = await visit(page,'Fulfillment Centre #4','Industrial');
    await see(warehouse.locator('.venue-actions'),hazard);
    const before = await stats(page);
    await btn(warehouse,'Work shift').click();
    await see(warehouse,/Worked/);
    const after = await stats(page);
    assert.equal(after.cash,before.cash+12000);
    assert.equal(after.minutes,before.minutes-480);
  } finally { await browser.close(); }
});

test('Local office filters jobs and shows the active player’s study and employment record', { timeout: 75_000 }, async () => {
  const browser = await openBrowser();
  try {
    const page = await browser.newPage(opts);
    page.setDefaultTimeout(10_000);
    await page.goto(localEntry);
    await btn(page, 'Play on one screen').click();
    await page.locator('[name=openingProfile]').selectOption('guided');
    await page.getByLabel('Player 1', { exact: true }).fill(first);
    await page.getByLabel('Player 2', { exact: true }).fill(second);
    await btn(page, 'Start game').click();
    await btn(page, 'Ready').click();

    const campus = await visit(page, school, 'Campus & Civic');
    await btn(campus, 'Technology').click();
    await btn(campus, 'Study Programming Fundamentals').click();
    await see(campus.locator('[data-course-row="course-programming"]'), '1/3');
    await btn(page,'Phone').click();
    await btn(dlg(page,'Phone'),'Game Settings').click();
    const presentation = dlg(page,'Game Settings');
    await presentation.getByRole('checkbox',{name:'Show job requirements',exact:true}).check();
    await btn(presentation,'Back to Phone').click();
    await btn(dlg(page,'Phone'),'Close Phone').click();
    const employment = await visit(page, office, 'South End');
    await see(employment, 'Current Job');
    await see(employment, /Crew Member.*Poutine Palace.*\$12\.50\/h base/);
    const input = query(employment);
    await employment.locator('[data-job="bank:president"]').click();
    const president = employment.locator('.office-job-details');
    await president.waitFor();
    assert.doesNotMatch(await president.innerText(),/No opening|Hiring:/);
    assert.equal(await president.getByText(forecast,{exact:true}).count(),0);
    assert.equal(await employment.locator('[data-apply]:disabled').count(),0);
    await btn(page,'Phone').click();
    await btn(dlg(page,'Phone'),'Game Settings').click();
    await presentation.getByRole('checkbox',{name:'Show Comprehensive Info',exact:true}).check();
    await btn(presentation,'Back to Phone').click();
    await btn(dlg(page,'Phone'),'Close Phone').click();
    assert.doesNotMatch(await president.innerText(),/No opening|Hiring:|Next opening/);
    await employment.locator('[data-apply="bank:president"]').click();
    await see(employment.locator('[data-venue-feedback="application"]'),/opening|available/i);
    await btn(employment,'Ask for Raise as Crew Member at Poutine Palace').click();
    await see(employment.locator('[data-venue-feedback="application"]'),/going rate/);
    const backdrop = await employment.locator('.portrait-background').elementHandle();
    await employment.locator('[data-job="dollar:manager"]').click();
    const beforeApplication = await stats(page);
    await employment.locator('[data-apply="dollar:manager"]').click();
    const response = employment.locator('[data-venue-feedback="application"]');
    await response.waitFor();
    assert.deepEqual((await response.getByRole('status').innerText()).split('\n'),[
      'Education requirements unmet.','Not enough experience.',
    ]);
    const afterDecline = await stats(page);
    assert(afterDecline.minutes < beforeApplication.minutes);
    assert.equal(afterDecline.cash,beforeApplication.cash);
    await employment.locator('[data-job="bank:accounts"]').click();
    await response.waitFor({state:'hidden'});
    const details = employment.locator('.job-details');
    await details.getByRole('heading',{name:'Accounts Clerk',exact:true}).waitFor();
    await details.getByRole('heading',{name:'Education',exact:true}).waitFor();
    await details.getByRole('heading',{name:'Experience',exact:true}).waitFor();
    assert.deepEqual(await stats(page),afterDecline);
    assert(await backdrop.evaluate(node=>node.isConnected));
    await backdrop.dispose();
    await input.fill('   fAcToRy ');
    const factories = await ids(employment, 'data-job');
    assert(factories.some(id => id.startsWith('box-factory:')));
    assert(factories.some(id => id.startsWith('cracker-factory:')));
    assert(factories.every(id => id.startsWith('box-factory:') || id.startsWith('cracker-factory:')));
    await edit(input, 'b?x*orx', 'b?x*ory');
    assert.deepEqual(await ids(employment, 'data-job'), [
      'box-factory:corrugation', 'box-factory:folder', 'box-factory:inspector', 'box-factory:plant-manager', 'box-factory:tape-operator',
    ]);
    const level = employment.locator('select[name="office-job-level"]');
    await level.selectOption({ label: 'Skilled' });
    assert.deepEqual(await ids(employment, 'data-job'), [
      'box-factory:corrugation', 'box-factory:inspector', 'box-factory:tape-operator',
    ]);
    await level.selectOption({ label: 'Management' });
    assert.deepEqual(await ids(employment, 'data-job'), ['box-factory:plant-manager']);
    await level.selectOption({ label: 'Entry Level' });
    assert.deepEqual(await ids(employment, 'data-job'), ['box-factory:folder']);
    await btn(employment, folder).click();
    await btn(employment, 'Apply for ' + folder).click();
    await see(employment, /Hired as Box Folder/);
    await see(response,'Congratulations, you got the job.');
    await btn(response,'Dismiss application response').click();
    await see(employment, /Box Folder.*Box Factory.*\$12\.10\/h base/);

    await btn(employment, 'My Education').click();
    const record = employment.getByRole('region', { name: 'My Education', exact: true });
    await see(record, 'Degree progress · 0/8 courses');
    await see(record, 'Programming Fundamentals · 1/3 levels');
    await see(record, 'No completed courses yet.');
    assert.equal(await record.getByRole('button').count(), 0);
    assert.equal(await employment.locator('[data-study]').count(), 0);
    await btn(page, 'End Week').click();
    await localTurnNotice(page, second).waitFor();
    assert.doesNotMatch(await page.locator('main#board').textContent(), /Programming Fundamentals|Box Folder|b\?x\*ory|My Education/);
    await btn(page, 'Ready').click();
    const peerOffice = await visit(page, office, 'South End');
    assert.equal(await query(peerOffice).inputValue(), '');
    assert.equal(await peerOffice.locator('select[name="office-job-level"]').inputValue(), 'all');
    await see(peerOffice, /Crew Member.*Poutine Palace.*\$12\.50\/h base/);
    await btn(peerOffice, 'My Education').click();
    const peerRecord = peerOffice.getByRole('region', { name: 'My Education', exact: true });
    await see(peerRecord, 'No courses in progress.');
    assert.equal(await peerRecord.getByText(/Programming Fundamentals/).count(), 0);
  } finally {
    await browser.close();
  }
});

async function session(page) {
  const response = await page.request.get('/api/session');
  assert(response.ok());
  return (await response.json()).snapshot;
}

test('Bovine branch inspection, match study speed and canceled career reviews preserve each seat’s state', { timeout: 75_000 }, async () => {
  const browser = await openBrowser({ showActionTimes: true });
  try {
    const page = await browser.newPage(opts);
    page.setDefaultTimeout(10_000);
    await page.goto(localEntry);
    await btn(page, 'Play on one screen').click();
    await page.getByLabel('Player 1', { exact: true }).fill(first);
    await page.getByLabel('Player 2', { exact: true }).fill(second);
    await page.getByRole('combobox', {name:'Education study time',exact:true}).selectOption('25');
    await btn(page, 'Start game').click();
    await btn(page, 'Ready').click();

    const campus = await visit(page, school, 'Campus & Civic');
    await btn(campus, 'Technology').click();
    const details = campus.locator('.study-details');
    const row = name => btn(campus.locator('.course-list'), name);
    const study = async (name, time, tuition, {inspectOnly = false} = {}) => {
      await row(name).click();
      await see(details, `Tuition ${tuition}`);
      await see(details, `Study time ${time}`);
      if (!inspectOnly) await btn(campus, `Study ${name}`).click();
    };
    const programming = 'Programming Fundamentals';
    const structures = 'Data Structures';
    const databases = 'Databases';
    const architecture = 'Software Architecture';
    for (let level = 0; level < 3; level++) await study(programming,'2h',level ? '$0.00' : '$60.00');
    for (let level = 0; level < 4; level++) await study(structures,'2h 30m',level ? '$0.00' : '$60.00');
    await study(databases,'2h 30m','$60.00');
    await row(architecture).click();
    await see(details, 'Data Structures · Completed');
    await see(details, 'Databases · 1/4 levels');
    await see(details, 'Complete Databases first.');
    assert(await btn(campus, `Study ${architecture}`).isDisabled());

    await btn(details, 'Inspect Data Structures').press('Enter');
    assert(await row(structures).evaluate(button => document.activeElement === button));
    await see(details, 'Completed');
    assert.equal(await btn(campus, `Study ${structures}`).count(), 0);
    await row(architecture).click();
    await btn(details, 'Inspect Databases').press('Enter');
    assert(await row(databases).evaluate(button => document.activeElement === button));
    await see(details, 'Level 1/4');
    await see(details, 'Tuition $0.00');
    await see(details, 'Study time 2h 30m');
    const beforeSetting = await stats(page);
    await btn(page,'Phone').click();
    await btn(dlg(page,'Phone'),'Game Settings').click();
    const settings = dlg(page,'Game Settings');
    const search = settings.getByRole('searchbox',{name:'Search settings',exact:true});
    await search.fill('education*study');
    const scale = settings.getByRole('combobox',{name:'Education study time',exact:true});
    await scale.selectOption('50');
    assert.equal(await scale.inputValue(),'50');
    assert(await scale.evaluate(control=>control === document.activeElement));
    assert.equal(await search.inputValue(),'education*study');
    await btn(settings,'Back to Phone').click();
    await btn(dlg(page,'Phone'),'Close Phone').click();
    assert.deepEqual(await stats(page),beforeSetting);
    await see(details,'Level 1/4');
    await see(details,'Study time 5h');
    await study(databases,'5h','$0.00',{inspectOnly:true});
    assert(await row(databases).evaluate(control=>control.getAttribute('aria-pressed') === 'true'));
    assert.deepEqual(await stats(page),beforeSetting);
    await row('Computer Networks').click();
    await see(details,'Tuition $60.00');
    await see(details,'Study time 4h');
    for (let level = 1; level < 4; level++) await study(databases,'5h','$0.00');
    await row(architecture).click();
    await see(details,'Databases · Completed');
    await see(details,'Tuition $60.00');
    assert(await btn(campus,`Study ${architecture}`).isEnabled());
    assert.equal((await stats(page)).cash,beforeSetting.cash);

    const employment = await visit(page,office,'South End');
    await query(employment).fill('b?x*ory');
    const level = employment.locator('select[name="office-job-level"]');
    await level.selectOption({label:'Management'});
    const manager = employment.locator('[data-job="box-factory:plant-manager"]');
    const job = employment.locator('.job-details');
    const beforeApplication = await stats(page);
    await manager.press('Enter');
    assert.equal(await query(employment).inputValue(),'b?x*ory');
    assert.deepEqual(await ids(employment,'data-job'),['box-factory:plant-manager']);
    assert.equal(await manager.getAttribute('aria-expanded'),'true');
    assert(await manager.evaluate(control=>control === document.activeElement));
    assert.deepEqual(await stats(page),beforeApplication);
    await btn(job,'Plan at Bovine University').click();
    await visit(page,school,'Campus & Civic');
    await campus.getByRole('region',{name:'Career plan for Plant Manager',exact:true}).waitFor();
    await btn(page,'End Week').click();
    await see(page,`Pass to ${second}`);
    assert.doesNotMatch(await page.locator('main#board').innerText(),/Software Architecture|Databases|Plant Manager|Management/);
    await btn(page,'Ready').click();
    await visit(page,school,'Campus & Civic');
    assert.equal(await btn(campus,'Career Plan').count(),0);
    await btn(campus,'Technology').click();
    await row(programming).click();
    await see(details,'Level 0/3');
    await see(details,'Study time 4h');
    await study(programming,'4h','$60.00');
    await study(programming,'4h','$0.00',{inspectOnly:true});
    await see(details,'Level 1/3');
  } finally {
    await browser.close();
  }
});

async function savePlan(page, jobs, { label, channel, id }) {
  const before = await stats(page);
  const sent = page.waitForResponse(response => new URL(response.url()).pathname === '/api/action'
    && response.request().postDataJSON()?.command?.type === 'careerPlan');
  await btn(jobs, label).click();
  const response = await sent;
  const { receipt } = await response.json();
  const request = response.request().postDataJSON();
  assert(receipt.ok, receipt.message);
  assert.equal(request.command.job, id);
  assert.equal(request.command.channel, channel);
  const replay = await page.request.post('/api/action', { headers: { Origin: new URL(page.url()).origin }, data: request });
  assert.deepEqual((await replay.json()).receipt, receipt);
  await btn(jobs, 'Go to Bovine University').waitFor();
  assert.deepEqual(await stats(page), before);
  assert.equal((await session(page)).player.career.planTarget.id, id);
  return before;
}

async function goFromListing(page, jobs, { paid = false } = {}) {
  const before = await stats(page);
  const go = btn(jobs, 'Go to Bovine University');
  await go.click();
  const travel = dlg(page, 'Travel review');
  if (paid) await travel.getByRole('radio', { name: 'Rideshare', exact: true }).check();
  await see(travel, paid ? /Travel time 4h\/60h.*Fare \$20\.00/ : /Travel time 3h\/60h.*Fare \$0\.00/);
  await btn(travel, 'Cancel').click();
  await travel.waitFor({ state: 'hidden' });
  await jobs.waitFor();
  assert.deepEqual(await stats(page), before);
  await go.click();
  await btn(travel, 'Confirm trip').click();
  const campus = venue(page, school);
  await campus.waitFor();
  assert.equal(await jobs.count(), 0);
  assert.deepEqual(await stats(page), { cash: before.cash - (paid ? 2000 : 0), minutes: before.minutes - (paid ? 240 : 180) });
  return campus;
}

test('LAN career plans respect access restrictions and keep employee details private', {
  timeout: 100_000,
  skip: !lanOrigin && 'Set FASTLANE_LAN_URL to the deployed LAN origin',
}, async () => {
  const browser = await openBrowser({ showActionTimes: true });
  let host;
  try {
    const baseURL = new URL(lanOrigin).origin;
    const options = { ...opts, baseURL };
    host = await browser.newPage(options);
    const [owner, peer] = await Promise.all([browser.newPage(options), browser.newPage(options)]);
    for (const page of [owner, peer]) await page.addInitScript(() => {
      const key = 'flf-presentation';
      const preferences = JSON.parse(localStorage.getItem(key) ?? '{}');
      localStorage.setItem(key,JSON.stringify({...preferences,showComprehensiveInfo:true}));
    });
    const frames = [];
    const errors = [];
    for (const page of [host, owner, peer]) {
      page.setDefaultTimeout(10_000);
      page.on('pageerror', error => errors.push(error.message));
    }
    host.on('websocket', socket => {
      if (new URL(socket.url()).pathname === '/live') socket.on('framereceived', ({ payload }) => frames.push(payload.toString()));
    });
    await host.goto(baseURL);
    await host.getByRole('link', { name: 'Play at the same time', exact: true }).click();
    await host.getByLabel('Player capacity').selectOption('2');
    await host.getByLabel('Town seed', { exact: true }).fill('42');
    const created = host.waitForResponse(response => new URL(response.url()).pathname === '/api/rooms');
    await btn(host, 'Create room').click();
    const { snapshot: { code } } = await (await created).json();
    for (const [page, name] of [[owner, first], [peer, second]]) {
      await page.goto('/network');
      await page.getByLabel('Room code', { exact: true }).fill(code);
      await btn(page, 'Find room').click();
      await page.getByLabel('Player name', { exact: true }).fill(name);
      await btn(page, 'Join room').click();
      await see(page, 'Waiting for host to start');
    }
    await btn(host, 'Start game').click();
    await Promise.all([owner, peer].map(page => btn(page, 'End Week').waitFor()));
    const forHazards = await visit(owner,office,'South End');
    const inspect = async (scope,selector)=>{
      const prior = (await session(owner)).player;
      await scope.locator(selector).click();
      await see(scope,hazard);
      const after = (await session(owner)).player;
      assert.deepEqual([after.version,after.cash,after.minutes,after.hiring.pending],
        [prior.version,prior.cash,prior.minutes,prior.hiring.pending]);
    };
    await inspect(forHazards,`[data-job="${picker}"]`);
    const repo = await visit(owner, library, 'Campus & Civic');
    if (!hiringRules.remoteEnabled()) {
      assert.equal(await btn(repo,'Job Applications').count(),0);
      const profile = (await session(owner)).player.hiring;
      assert.deepEqual(profile.jobs,[]);
      assert.equal(profile.access.computer,false);
      assert.deepEqual(errors,[]);
      return;
    }
    await btn(repo, 'Job Applications').click();
    const jobs = dlg(owner, 'Job Applications');
    const input = query(jobs);
    await inspect(jobs,`[data-hiring-job="${picker}"]`);
    await see(jobs,/Application fee \$5\.00.*Time 30m/);
    await jobs.locator('[data-hiring-job="bank:president"]').click();
    await see(jobs, forecast);
    await see(jobs, /Application fee \$5\.00.*Time 30m/);
    await input.fill('No Such Employer');
    await see(jobs, 'No jobs to show.');
    await edit(input, 'B?x*orx', 'B?x*ory');
    assert((await ids(jobs, 'data-hiring-job')).every(id => id.startsWith('box-factory:')));
    await btn(jobs, folder).click();
    await see(jobs, 'Application fee $5.00 · Time 30m');
    assert.equal(await btn(jobs, 'Plan at Bovine University').count(), 0);
    assert.equal(await btn(jobs, 'Go to Bovine University').count(), 0);
    await jobs.locator('[data-hiring-job="box-factory:plant-manager"]').click();
    await savePlan(owner, jobs, { id: 'box-factory:plant-manager', channel: 'computer', label: 'Plan at Bovine University' });
    const firstPlan = await goFromListing(owner, jobs);
    await see(firstPlan.getByRole('region', { name: 'Career plan for Plant Manager', exact: true }),
      'Education requirements outstanding.');

    const electronics = await visit(owner, 'Best Buyish', 'Retail Park');
    await btn(electronics, 'Phones').click();
    await btn(electronics.locator('.catalog'), /^Fewster Smart/).click();
    await btn(electronics, /^Buy Fewster Smart for /).click();
    await see(electronics, /Bought Fewster Smart for \$320\.00/);
    await btn(electronics,'Dismiss greeting').waitFor();
    await btn(electronics, 'Close venue').click();
    await electronics.waitFor({ state: 'hidden' });
    await btn(owner, 'Phone').click();
    await btn(dlg(owner, 'Phone'), 'Job Applications').click();
    assert.equal(await input.inputValue(), '');
    await inspect(jobs,`[data-hiring-job="${picker}"]`);
    await see(jobs,/Application fee \$0\.00.*Time 30m/);
    await jobs.locator('[data-hiring-job="bank:president"]').click();
    await see(jobs, forecast);
    await see(jobs, /Application fee \$0\.00.*Time 30m/);
    await btn(jobs, folder).click();
    assert.equal(await btn(jobs, 'Replace career plan').count(), 0);
    assert.equal(await btn(jobs, 'Go to Bovine University').count(), 0);
    await input.fill('   tEcHnO ');
    const tech = await ids(jobs, 'data-hiring-job');
    assert(tech.includes('techno:junior') && tech.every(id => id.startsWith('techno:')));
    await input.fill('T?chno*Inc.');
    assert.deepEqual(await ids(jobs, 'data-hiring-job'), tech);
    await btn(jobs, target).click();
    await see(jobs, 'Application fee $0.00 · Time 30m');
    await savePlan(owner, jobs, { id: 'techno:junior', channel: 'phone', label: 'Replace career plan' });
    const university = await goFromListing(owner, jobs, { paid: true });
    const plan = university.getByRole('region', { name: 'Career plan for Junior Programmer', exact: true });
    await see(plan, 'Remaining tuition $240.00');
    await see(plan, 'Estimated study time 112h');
    await see(plan, 'Programming Fundamentals');
    const actual = (await session(owner)).player;
    assert.equal(actual.career.plan.tuition, 24000);
    assert.equal(actual.ledger.fares, 2000);
    assert.equal(actual.hiring.pending.length, 0);
    const selectedCourse = btn(plan, 'Programming Fundamentals');
    await selectedCourse.click();
    await see(university.locator('.study-details'),'Programming Fundamentals');
    assert.doesNotMatch(await peer.locator('main#board').innerText(),/Programming Fundamentals|Career plan for Junior Programmer|Study time 8h/);
    assert.equal(await selectedCourse.getAttribute('aria-pressed'),'true');
    const inspected = (await session(owner)).player;
    assert.deepEqual([inspected.version,inspected.cash,inspected.minutes,inspected.education],
      [actual.version,actual.cash,actual.minutes,actual.education]);
    await btn(peer, 'Phone').click();
    assert.equal(await btn(dlg(peer, 'Phone'), 'Job Applications').count(), 0);
    await btn(dlg(peer, 'Phone'), 'Close Phone').click();
    const fresh = await visit(peer, library, 'Campus & Civic');
    await btn(fresh, 'Job Applications').click();
    const peerJobs = dlg(peer, 'Job Applications');
    assert.equal(await query(peerJobs).inputValue(), '');
    await btn(peerJobs, target).click();
    await btn(peerJobs, 'Plan at Bovine University').waitFor();
    assert.equal(await btn(peerJobs, 'Go to Bovine University').count(), 0);
    assert.equal((await session(peer)).player.career.planTarget, undefined);
    const vacancy = peerJobs.locator('[data-hiring-job="pawn:counter"]');
    await vacancy.click();
    await see(peerJobs,forecast);
    await btn(peerJobs,'Close Job Applications').click();
    await Promise.all([owner,peer].map(page=>btn(page,'End Week').click()));
    await Promise.all([owner,peer].map(page=>see(hud(page),'Week 2')));
    const reopenedLibrary = await visit(peer,library,'Campus & Civic');
    await btn(reopenedLibrary,'Job Applications').click();
    await vacancy.click();
    await see(peerJobs,'Hiring: Open');
    assert.equal(await peerJobs.getByText(forecast,{exact:true}).count(),0);
    const beforeApplication = (await session(peer)).player;
    await btn(peerJobs,'Apply online').click();
    const filed = peer.waitForResponse(reply=>new URL(reply.url()).pathname === '/api/action' && reply.request().postDataJSON()?.command?.type === 'fileJobApplication');
    await btn(dlg(peer,'Review online application'),'Confirm online application').click();
    const {receipt,snapshot} = await (await filed).json();
    assert(receipt.ok,receipt.message);
    assert.equal(snapshot.player.cash,beforeApplication.cash-500);
    assert.equal(snapshot.player.minutes,beforeApplication.minutes-30);
    const fields = /"(?:careerPlanJob|planTarget|hiring|cash|minutes|ledger)"\s*:/;
    assert.doesNotMatch(JSON.stringify(await session(host)), fields);
    assert(frames.length > 8);
    for (const frame of frames) assert.doesNotMatch(frame, fields);
    assert.deepEqual(errors, []);
  } finally {
    try {
      if (host) {
        for (const name of [first, second]) {
          const kick = btn(host, 'Kick player ' + name);
          if (await kick.isVisible()) {
            await kick.click();
            await btn(host, 'Confirm kick').click();
            await kick.waitFor({ state: 'hidden' });
          }
        }
      }
    } finally {
      await browser.close();
    }
  }
});
