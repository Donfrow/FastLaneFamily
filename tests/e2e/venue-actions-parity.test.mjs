import assert from 'node:assert/strict';
import {test} from 'node:test';
import { localTurnNotice, openBrowser } from './browser.mjs';

const entry = process.env.FASTLANE_WEB_URL ?? 'http://127.0.0.1:5173/';
const button = (scope,name)=>scope.getByRole('button',{name,exact:true});
const dialog = (scope,name)=>scope.getByRole('dialog',{name,exact:true});
const slum = 'Slum Lord Apartments';

async function visit(page,district,name) {
  const close = button(page,'Close venue');
  if (await close.isVisible()) await close.click();
  await page.getByRole('combobox',{name:'Map view'}).selectOption({label:district});
  await button(page,name).click();
  const review = dialog(page,'Travel review');
  const venue = page.getByRole('region',{name:`${name} venue`,exact:true});
  await venue.or(review).first().waitFor();
  if (await review.isVisible()) {
    await review.getByRole('radio',{name:'Walk',exact:true}).check();
    await button(review,'Confirm trip').click();
  }
  await venue.waitFor();
  const greeting = button(venue,'Dismiss greeting');
  if (await greeting.isVisible()) await greeting.click();
  return venue;
}

async function scenario(run) {
  const browser = await openBrowser();
  try {
    const page = await browser.newPage({viewport:{width:1366,height:768},reducedMotion:'reduce',ignoreHTTPSErrors:true});
    page.setDefaultTimeout(9_000);
    await page.goto(entry);
    await button(page,'Play on one screen').click();
    await page.getByLabel('Player 1',{exact:true}).fill('QA Resident');
    await page.getByLabel('Player 2',{exact:true}).fill('QA Neighbor');
    await page.getByLabel('Starting cash ($)',{exact:true}).fill('5000');
    await button(page,'Start game').click();
    await button(page,'Ready').click();
    await run(page);
  } finally { await browser.close(); }
}

test('the Grounds Runner can work and relax at home, then work as a visitor after moving',{timeout:65_000},()=>scenario(async page=>{
  const office = await visit(page,'South End','Employment Office');
  await office.locator('[data-job="slum:grounds"]').click();
  await button(office,'Apply for Grounds Runner at Slum Lord Apartments').click();
  await office.getByText(/Hired as Grounds Runner/).first().waitFor();
  const home = await visit(page,'West End',slum);
  const actions = await home.locator('.apartment-info button').evaluateAll(buttons => buttons.map(control => control.dataset.action));
  const garbage = actions.indexOf('garbage');
  const work = actions.indexOf('work');
  const relax = actions.indexOf('relax');
  assert(garbage >= 0 && garbage < work && work < relax);
  assert(await button(home,'Work shift').isEnabled());
  assert(await button(home,'Relax').isEnabled());
  assert.equal(await home.locator('.apartment-result').count(),0);
  await button(home,'Eat From Garbage').click();
  const homeResult = home.locator('.apartment-result');
  await homeResult.getByRole('img',{name:'Garbage can',exact:true}).waitFor();
  await button(home,'Dismiss apartment result').click({position:{x:400,y:40}});
  await homeResult.waitFor({state:'hidden'});
  await button(home,'Work shift').click();
  await homeResult.getByText(/worked|earned/i).first().waitFor();
  await button(home,'Relax').click();
  await homeResult.getByText(/relaxed/i).first().waitFor();

  const gated = await visit(page,'Campus & Civic','Gated Community Apartments');
  await button(gated,'Rental terms').click();
  const lease = gated.getByRole('complementary',{name:'Rental terms'});
  await lease.getByText('Week 4',{exact:true}).waitFor();
  await button(gated,'Rent Unit').click();
  for (const next of ['QA Neighbor','QA Resident','QA Neighbor','QA Resident','QA Neighbor','QA Resident']) {
    await button(page,'End Week').click();
    await localTurnNotice(page, next).waitFor();
    await button(page,'Ready').click();
  }
  const visitor = await visit(page,'West End',slum);
  assert(await visitor.getByRole('img',{name:/exterior|steps|building/i}).first().isVisible());
  assert.equal(await button(visitor,'My Belongings').count(),0);
  assert.equal(await button(visitor,'Relax').count(),0);
  await button(visitor,'Work for week').click();
  await page.locator('.hud').getByText('0h',{exact:true}).waitFor();
  assert(await button(visitor,'Work shift').isDisabled());
  assert(await button(visitor,'Eat From Garbage').isDisabled());
}));

test('staffed and unstaffed action details occupy the right rail only when needed',{timeout:55_000},()=>scenario(async page=>{
  const hospital = await visit(page,'Campus & Civic','Please Wait General');
  const rail = hospital.locator('.right-rail');
  assert(await rail.getByRole('img').first().isVisible());
  assert.equal(await rail.locator('.item-details,.result').count(),0);
  assert(await button(hospital,'See doctor').isEnabled());
  assert.equal(await hospital.locator('.treatment-card').count(),2);
  await button(hospital,'See Dietician').click();
  assert.equal(await dialog(page,'Review service').count(),0);
  await rail.getByText(/Paid \$20\.00/).first().waitFor();
  await button(hospital,'Dismiss greeting').click();
  await page.setViewportSize({width:844,height:390});
  await rail.getByText(/Paid \$20\.00/).first().waitFor();

  const park = await visit(page,'Campus & Civic','Riverside Park');
  const resultRail = park.locator('.right-rail');
  assert.equal(await resultRail.locator('.item-details,.result').count(),0);
  await button(park,'Eat From Garbage').click();
  await resultRail.getByRole('img',{name:'Garbage can',exact:true}).waitFor();
  await resultRail.getByRole('status').waitFor();
  await page.setViewportSize({width:1366,height:768});
  await resultRail.getByRole('status').waitFor();
}));
