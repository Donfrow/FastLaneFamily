import assert from 'node:assert/strict';
import {test} from 'node:test';
import {openBrowser} from './browser.mjs';

const web = process.env.FASTLANE_WEB_URL ?? 'http://127.0.0.1:5173/';
const lan = process.env.FASTLANE_LAN_URL;
const options = {viewport:{width:1366,height:768},ignoreHTTPSErrors:true,reducedMotion:'reduce'};
const names = ['QA Values Cedar','QA Values Maple'];
const btn = (scope,name) => scope.getByRole('button',{name,exact:true});
const dialog = (page,name) => page.getByRole('dialog',{name,exact:true});
const settings = page => dialog(page,'Game Settings');
const stats = page => dialog(page,'Current Stats');
const allValues = page => page.locator('.hud').innerText();
const requirements = page => settings(page).getByRole('checkbox',{name:'Show job requirements',exact:true});
const descriptions = page => settings(page).getByRole('checkbox',{name:'Show job descriptions',exact:true});
const info = page => settings(page).getByRole('checkbox',{name:'Show stat info',exact:true});
const comprehensive = page => settings(page).getByRole('checkbox',{name:'Show Comprehensive Info',exact:true});
const stateValues = page => settings(page).getByRole('checkbox',{name:'Show state values',exact:true});
const officeName = 'Employment Office';
const bookstore = 'Magic Bullet Book Repository';
const bankJob = 'Accounts Clerk at Trusty Dollars Bank';
const finder = page => page.getByRole('group',{name:'Destination finder',exact:true});
const destination = page => finder(page).getByRole('combobox',{name:'Destination',exact:true});

const resources = page => page.locator('.hud .stats > span').filter({hasText:/^(?:Cash|Hours) /}).allTextContents();

async function openSettings(page) {
  await btn(page,'Phone').click();
  await btn(dialog(page,'Phone'),'Game Settings').click();
  await settings(page).waitFor();
}

async function closeSettings(page) {
  await btn(settings(page),'Back to Phone').click();
  await btn(dialog(page,'Phone'),'Close Phone').click();
}

async function visit(page,district,name) {
  const close = btn(page,'Close venue');
  if (await close.isVisible()) {
    await close.click();
    await close.waitFor({state:'hidden'});
  }
  await page.getByRole('combobox',{name:'Map view',exact:true}).selectOption({label:district});
  await btn(page,name).click();
  const shop = page.getByRole('region',{name:name+' venue',exact:true});
  await shop.waitFor();
  const greeting = btn(shop,'Dismiss greeting');
  if (await greeting.isVisible()) await greeting.click();
  return shop;
}

async function meters(page,health,happiness) {
  const hud = page.locator('.hud');
  for (const [label,value] of [['Health',health],['Happiness',happiness]]) {
    const gauge = hud.getByRole('meter',{name:label,exact:true});
    assert.equal(await gauge.evaluate(node=>node.value),value,label);
    assert.match(await hud.innerText(),new RegExp(`${label}\\s*${value}\\b`));
  }
}

async function assertions(scope,requirement,description) {
  assert.equal(await scope.locator('.job-requirements').count(),Number(requirement));
  assert.equal(await scope.locator('.job-description').count(),Number(description));
  if (requirement) assert.match(await scope.locator('.job-requirements').innerText(),/Education\s[\s\S]+Experience/);
  if (description) assert((await scope.locator('.job-description').innerText()).length > 10);
}

async function scored(page) {
  await btn(page,'Phone').click();
  assert.equal(await dialog(page,'Phone').locator('dl[aria-label="Victory targets"]').count(),0);
  await btn(dialog(page,'Phone'),'Current Stats').click();
  await stats(page).waitFor();
  const table = stats(page).locator('dl[aria-label="Current stats"]');
  await table.waitFor();
  return Object.fromEntries(await table.locator('dt').evaluateAll(nodes=>nodes.map(node=>[node.textContent,node.nextElementSibling.textContent])));
}

test('The private destination finder lists six districts, opens the current venue, and uses ordinary trip review', {timeout:65_000},async () => {
  const browser = await openBrowser();
  try {
    const page = await browser.newPage({...options,viewport:{width:390,height:844},isMobile:true,hasTouch:true});
    await page.goto(web);
    await btn(page,'Play on one screen').tap();
    for (let i=0;i<names.length;i++) await page.getByLabel(`Player ${i+1}`,{exact:true}).fill(names[i]);
    await btn(page,'Start game').tap();
    assert.equal(await finder(page).count(),0);
    await btn(page,'Ready').tap();
    const list = destination(page);
    const go = btn(finder(page),'Go to destination');
    const current = btn(finder(page),'Current Location');
    assert(await go.isDisabled());
    const districts = await list.locator('optgroup').evaluateAll(nodes=>nodes.map(node=>node.label));
    assert.deepEqual(districts,['West End','Main Street','South End','Campus & Civic','Retail Park','Industrial']);
    assert.equal(await list.locator('optgroup option').count(),34);
    assert.match(await list.locator('option[value="slum"]').innerText(),/Slum Lord Apartments.*Here.*Home/);
    assert.match(await list.locator('option[value="poutine"]').innerText(),/Poutine Palace.*Work/);
    const opening = await allValues(page);
    await current.tap();
    const home = page.getByRole('region',{name:'Slum Lord Apartments venue',exact:true});
    await home.waitFor();
    assert.equal(await allValues(page),opening);
    await btn(home,'Close venue').tap();

    await list.selectOption('dollar');
    await go.focus();
    await page.keyboard.press('Enter');
    const review = dialog(page,'Travel review');
    await review.getByRole('heading',{name:'Travel to Dollarish',exact:true}).waitFor();
    await btn(review,'Cancel').tap();
    assert.equal(await list.inputValue(),'dollar');
    assert(await go.evaluate(node=>node===document.activeElement));
    assert.equal(await allValues(page),opening);
    await go.tap();
    await btn(review,'Confirm trip').tap();
    const shop = page.getByRole('region',{name:'Dollarish venue',exact:true});
    await shop.waitFor();
    assert.match(await list.locator('option[value="dollar"]').innerText(),/Dollarish.*Here/);
    assert.doesNotMatch(await list.locator('option[value="slum"]').innerText(),/Here/);
    await btn(shop,'Close venue').tap();
    await btn(page,'End Week').tap();
    await page.getByRole('heading',{name:`Pass to ${names[1]}`,exact:true}).waitFor();
    assert.equal(await finder(page).count(),0);
    await btn(page,'Ready').tap();
    assert.equal(await list.inputValue(),'');
    assert.match(await list.locator('option[value="slum"]').innerText(),/Here.*Home/);

    await page.setViewportSize({width:320,height:700});
    const camera = page.getByRole('combobox',{name:'Map view',exact:true});
    for (const [district,name] of [['Retail Park','Wallymart'],['Main Street','Corner Stop Convenience']]) {
      await camera.selectOption({label:district});
      const target = btn(page,name);
      const hit = await target.evaluate(node=>{
        const box = node.getBoundingClientRect();
        for (const a of [.2,.5,.8]) for (const b of [.2,.5,.8]) {
          const x=box.left+a*box.width;
          const y=box.top+b*box.height;
          if (node.contains(document.elementFromPoint(x,y))) return {x,y};
        }
        return null;
      });
      assert(hit,`${name} retains a touch target under the 320px HUD`);
      await page.touchscreen.tap(hit.x,hit.y);
      await btn(review,'Confirm trip').tap();
      const venue = page.getByRole('region',{name:name+' venue',exact:true});
      await venue.waitFor();
      await btn(venue,'Close venue').tap();
    }
    await list.selectOption('dollar');
    await go.tap();
    await review.getByRole('heading',{name:'Travel to Dollarish',exact:true}).waitFor();
    await btn(review,'Cancel').tap();
    assert.equal(await list.inputValue(),'dollar');
  } finally {
    await browser.close();
  }
});

test('Active New Game is a cancellable setup draft and only Start replaces the private match', {timeout:70_000},async () => {
  const browser = await openBrowser({confirmTravelDestination:false});
  try {
    const page = await browser.newPage(options);
    await page.goto(web);
    await btn(page,'Play on one screen').click();
    for (let i=0;i<names.length;i++) await page.getByLabel(`Player ${i+1}`,{exact:true}).fill(names[i]);
    await btn(page,'Start game').click();
    await btn(page,'Ready').click();
    const shop = await visit(page,'West End','Hops and Scotch');
    await shop.locator('[data-buy-item="hops-whisky"]').click();
    const receipt = shop.locator('.purchase');
    await receipt.waitFor();
    const original = await receipt.innerText();
    const before = await allValues(page);
    await meters(page,97,30);
    await btn(page,'Phone').click();
    const menu = dialog(page,'Phone');
    const newGame = btn(menu,'New Game');
    const setup = dialog(page,'New Game');
    const firstName = setup.getByRole('textbox',{name:'Player 1',exact:true});
    const startingCash = setup.getByLabel('Starting cash ($)',{exact:true});
    await newGame.click();
    await setup.waitFor();
    assert.equal(await setup.getAttribute('aria-modal'),'true');
    assert.equal(await btn(page,'End Week').count(),0);
    assert(await page.locator('.hud').evaluate(node=>node.inert));
    assert.equal(await firstName.inputValue(),names[0]);
    await firstName.fill('Discarded draft');
    await startingCash.fill('888');
    await page.keyboard.press('Escape');
    await setup.waitFor({state:'hidden'});
    assert(await newGame.evaluate(node=>node===document.activeElement));
    assert.equal(await receipt.innerText(),original);
    assert.equal(await allValues(page),before);

    await newGame.click();
    assert.equal(await firstName.inputValue(),names[0]);
    await setup.getByRole('combobox',{name:'Players',exact:true}).selectOption('1');
    await firstName.fill('QA New Ledger');
    await startingCash.fill('1234');
    await btn(setup,'Start game').click();
    assert.equal(await setup.count(),0);
    assert.equal(await shop.count(),0);
    assert.equal(await receipt.count(),0);
    await page.getByRole('region',{name:'Start of week'}).getByRole('heading',{name:'Week 1 - QA New Ledger',exact:true}).waitFor();
    assert.equal(await page.getByRole('meter').count(),0);
    assert.doesNotMatch(await page.locator('#board').innerText(),/Fewster Rye|1971|QA Values Cedar|Discarded draft/);
    await btn(page,'Ready').click();
    await meters(page,100,25);
    assert.match(await allValues(page),/Week 1\s+QA New Ledger\s+Cash \$1234\.00/);
    assert.equal(await shop.count(),0);
  } finally {
    await browser.close();
  }
});

test('One screen displays live private vitals and independently toggles Office and Library disclosure without spending time', {timeout:85_000},async () => {
  const browser = await openBrowser({confirmTravelDestination:false,showStatInfo:true});
  try {
    const page = await browser.newPage(options);
    await page.goto(web);
    await btn(page,'Play on one screen').click();
    for (let i=0;i<names.length;i++) await page.getByLabel(`Player ${i+1}`,{exact:true}).fill(names[i]);
    await btn(page,'Start game').click();
    assert.equal(await page.getByRole('meter').count(),0);
    await btn(page,'Ready').click();
    await meters(page,100,25);
    const shop = await visit(page,'West End','Hops and Scotch');
    await shop.locator('[data-buy-item="hops-whisky"]').click();
    await shop.locator('.purchase').waitFor();
    await meters(page,97,30);
    const office = await visit(page,'South End',officeName);
    const clerk = btn(office,bankJob);
    await clerk.click();
    const inspector = office.locator('.office-job-details');
    await inspector.waitFor();
    await assertions(inspector,false,false);
    assert.match(await inspector.innerText(),/Hourly pay \$/);
    const before = await allValues(page);
    await openSettings(page);
    assert.equal(await requirements(page).isChecked(),false);
    assert.equal(await descriptions(page).isChecked(),false);
    await settings(page).getByRole('searchbox',{name:'Search settings'}).fill('Show job r*');
    assert.equal(await descriptions(page).count(),0);
    await requirements(page).check();
    await closeSettings(page);
    assert.equal(await clerk.getAttribute('aria-expanded'),'true');
    await assertions(inspector,true,false);
    assert.equal(await allValues(page),before);
    await openSettings(page);
    await settings(page).getByRole('searchbox',{name:'Search settings'}).clear();
    await requirements(page).uncheck();
    await descriptions(page).check();
    await closeSettings(page);
    await assertions(inspector,false,true);
    assert.equal(await allValues(page),before);

    const library = await visit(page,'Campus & Civic',bookstore);
    await btn(library,'Job Applications').click();
    const jobs = dialog(page,'Job Applications');
    await btn(jobs,bankJob).click();
    await assertions(jobs,false,true);
    assert.match(await jobs.innerText(),/Application fee \$/);
    assert.doesNotMatch(await jobs.innerText(),/Hiring:|Next opening:/);
    await btn(jobs,'Close Job Applications').click();
    const beforePresentation = await resources(page);
    await openSettings(page);
    await requirements(page).check();
    await info(page).uncheck();
    assert.equal(await comprehensive(page).isChecked(),false);
    await comprehensive(page).check();
    assert(await stateValues(page).isChecked());
    await stateValues(page).uncheck();
    await closeSettings(page);
    await btn(library,'Job Applications').click();
    await btn(jobs,bankJob).click();
    await assertions(jobs,true,true);
    assert.match(await jobs.innerText(),/Hiring:/);
    assert.deepEqual(await resources(page),beforePresentation);
    await btn(jobs,'Close Job Applications').click();
    assert.equal(await page.getByRole('meter').count(),0);
    const values = await scored(page);
    assert.equal(values.Health,'97%');
    assert.equal(values.Happiness,'30');
    assert.equal(await stats(page).getByText('Score breakdown',{exact:true}).count(),0);
    await btn(stats(page),'Back to Phone').click();
    await btn(dialog(page,'Phone'),'Close Phone').click();
    await openSettings(page);
    await stateValues(page).check();
    await closeSettings(page);
    await meters(page,97,30);
    await btn(page,'End Week').click();
    await page.getByRole('heading',{name:`Pass to ${names[1]}`,exact:true}).waitFor();
    assert.equal(await page.getByRole('meter').count(),0);
    assert.equal(await stats(page).count(),0);
    await btn(page,'Ready').click();
    await meters(page,100,25);
    await openSettings(page);
    assert.equal(await descriptions(page).isChecked(),true);
    assert.equal(await requirements(page).isChecked(),true);
    assert.equal(await comprehensive(page).isChecked(),true);
  } finally {
    await browser.close();
  }
});

test('Show Comprehensive Info independently reveals Phone delivery context without spending cash or time', {timeout:65_000},async () => {
  const browser = await openBrowser({confirmTravelDestination:false});
  try {
    const page = await browser.newPage(options);
    await page.goto(web);
    await btn(page,'Play on one screen').click();
    await page.getByRole('combobox',{name:'Players',exact:true}).selectOption('1');
    await btn(page,'Start game').click();
    await btn(page,'Ready').click();
    const electronics = await visit(page,'Retail Park','Best Buyish');
    await btn(electronics,'Phones').click();
    await electronics.locator('[data-buy-item="fewster-smart"]').click();
    await electronics.locator('.purchase').getByText(/Bought Fewster Smart/).waitFor();
    await btn(electronics,'Close venue').click();
    await electronics.waitFor({state:'hidden'});
    const opening = await resources(page);
    const phone = dialog(page,'Phone');
    const puber = dialog(page,'Puber Eats');
    const details = puber.getByRole('region',{name:'Puber Eats details',exact:true});
    const prime = dialog(page,'Sherwood Prime');
    const conditions = prime.getByText('Your prepayment is refunded if your address changes or Fulfillment #4 closes.',{exact:true});
    await btn(page,'Phone').click();
    await btn(phone,'Puber Eats').click();
    await puber.waitFor();
    assert.equal(await details.count(),0);
    await btn(puber,'Back to Phone').click();
    assert(await btn(phone,'Puber Eats').evaluate(control=>document.activeElement === control));
    await btn(phone,'Sherwood Prime').click();
    await prime.waitFor();
    assert.equal(await conditions.count(),0);
    await page.keyboard.press('Escape');
    assert(await btn(phone,'Sherwood Prime').evaluate(control=>document.activeElement === control));
    await btn(phone,'Game Settings').click();
    await info(page).uncheck();
    assert.equal(await comprehensive(page).isChecked(),false);
    await comprehensive(page).check();
    await btn(settings(page),'Back to Phone').click();
    await btn(phone,'Puber Eats').click();
    await details.waitFor();
    await btn(puber,'Back to Phone').click();
    await btn(phone,'Sherwood Prime').click();
    await conditions.waitFor();
    await btn(prime,'Back to Phone').click();
    await btn(phone,'Job Applications').click();
    await btn(dialog(page,'Job Applications'),'Close Job Applications').click();
    assert(await btn(phone,'Job Applications').evaluate(control=>document.activeElement === control));
    await btn(phone,'Close Phone').click();
    assert.deepEqual(await resources(page),opening);
  } finally {
    await browser.close();
  }
});

async function session(page,path='/api/session') {
  const response = await page.request.get(path);
  assert.equal(response.status(),200);
  return (await response.json()).snapshot;
}

async function join(page,code,name) {
  await page.goto('/network');
  await page.getByLabel('Room code',{exact:true}).fill(code);
  await btn(page,'Find room').click();
  await page.getByLabel('Player name',{exact:true}).fill(name);
  await btn(page,'Join room').click();
  await page.getByText('Waiting for host to start',{exact:true}).waitFor();
}

async function publicStats(page,path) {
  assert.equal(await page.getByRole('meter').count(),0);
  assert.equal(await stats(page).count(),0);
  assert.equal(await btn(page,'Phone').count(),0);
  assert.equal(await finder(page).count(),0);
  const snapshot = await session(page,path);
  assert.doesNotMatch(JSON.stringify(snapshot),/"(?:health|happiness|netWorth|scores|showJobRequirements|showJobDescriptions)"\s*:/);
}

for (const mode of ['alternating','simultaneous']) test(`${mode} browsers keep live vitals and job preferences private to the controller`, {
  timeout:85_000,skip:!lan && 'Set FASTLANE_LAN_URL to a disposable authority',
},async () => {
  const browser = await openBrowser({confirmTravelDestination:false});
  try {
    const context = {...options,baseURL:new URL(lan).origin};
    const simultaneous = mode==='simultaneous';
    const [first,second,third] = await Promise.all([1,2,3].map(()=>browser.newPage(context)));
    const host = first;
    const owner = simultaneous ? second : first;
    const peer = simultaneous ? third : second;
    if (simultaneous) {
      await host.goto('/');
      await host.getByRole('link',{name:'Play at the same time',exact:true}).click();
    }
    else await host.goto('/network?menu=1&play=turns');
    if (simultaneous) await host.getByLabel('Player capacity').selectOption('2');
    else await host.getByLabel('Player name',{exact:true}).fill(names[0]);
    const created = host.waitForResponse(response=>new URL(response.url()).pathname==='/api/rooms');
    await btn(host,'Create room').click();
    const {snapshot:{code}} = await (await created).json();
    if (simultaneous) await join(owner,code,names[0]);
    await join(peer,code,names[1]);
    let display;
    if (simultaneous) {
      await btn(host,'Enable TV display').click();
      const popup = host.context().waitForEvent('page');
      await host.getByRole('link',{name:'Open TV display',exact:true}).click();
      const tv = await popup;
      await tv.getByRole('heading',{name:`Room ${code}`,exact:true}).waitFor();
      display = await browser.newPage(context);
      await display.context().addCookies((await host.context().cookies()).filter(cookie=>cookie.name==='flf_display'));
      await tv.close();
      await display.goto('/display');
      await display.getByRole('heading',{name:`Room ${code}`,exact:true}).waitFor();
    }
    await btn(host,'Start game').click();
    await btn(owner,'End Week').waitFor();
    if (simultaneous) await btn(peer,'End Week').waitFor();
    else await publicStats(peer,'/api/session');
    await meters(owner,100,25);
    const liquor = await visit(owner,'West End','Hops and Scotch');
    await liquor.locator('[data-buy-item="hops-whisky"]').click();
    await liquor.locator('.purchase').waitFor();
    await meters(owner,97,30);
    const office = await visit(owner,'South End',officeName);
    await btn(office,bankJob).click();
    const inspector = office.locator('.office-job-details');
    await assertions(inspector,false,false);
    const before = (await session(owner)).player;
    await openSettings(owner);
    await requirements(owner).check();
    await descriptions(owner).check();
    assert.equal(await comprehensive(owner).isChecked(),false);
    await comprehensive(owner).check();
    await stateValues(owner).uncheck();
    await closeSettings(owner);
    await assertions(inspector,true,true);
    assert.equal(await owner.getByRole('meter').count(),0);
    const changed = (await session(owner)).player;
    assert.deepEqual([changed.cash,changed.minutes,changed.version],[before.cash,before.minutes,before.version]);
    const values = await scored(owner);
    assert.deepEqual([values.Health,values.Happiness],['97%','30']);
    await btn(stats(owner),'Back to Phone').click();
    await btn(dialog(owner,'Phone'),'Close Phone').click();
    if (simultaneous) {
      await publicStats(host,'/api/session');
      await publicStats(display,'/api/display');
    } else {
      await btn(owner,'End Week').click();
      await owner.getByRole('heading',{name:`Waiting for ${names[1]}`,exact:true}).waitFor();
      await btn(peer,'End Week').waitFor();
      await publicStats(owner,'/api/session');
    }
    await meters(peer,100,25);
    await openSettings(peer);
    assert.equal(await requirements(peer).isChecked(),false);
    assert.equal(await descriptions(peer).isChecked(),false);
    assert.equal(await comprehensive(peer).isChecked(),false);
    assert(await stateValues(peer).isChecked());
    await closeSettings(peer);
    const peerValues = await scored(peer);
    assert.deepEqual([peerValues.Health,peerValues.Happiness],['100%','25']);
  } finally {
    await browser.close();
  }
});
