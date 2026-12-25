import assert from 'node:assert/strict';
import {test} from 'node:test';
import {openBrowser,screenshot} from './browser.mjs';
import {openReferenceServer} from './reference-server.mjs';

const entry = process.env.FASTLANE_WEB_URL ?? 'http://127.0.0.1:5173/';
const referenceRoot = process.env.FASTLANE_VGA_REFERENCE ?? 'reference/v1';
const studio = 'Cry Blame Compensate News';
const titles = ['Sell a Tip About Your Employer','Sell Sob Story','Sell a Story About Another Player'];
const button = (scope,name) => scope.getByRole('button',{name,exact:true});
const dialog = (page,name) => page.getByRole('dialog',{name,exact:true});

async function oldDesk(page,url,seats) {
  await page.goto(url+'/fewsters-in-the-fast-lane-vga.html');
  await page.locator('#players').selectOption(String(seats));
  for (let seat=1;seat<=seats;seat++) {
    await page.locator(`fieldset[data-player="${seat}"] input[name="player-name"]`).fill('Player '+seat);
  }
  await page.locator('#start-match').click();
  const ready = page.locator('#ready');
  for (let step=0;step<4 && await ready.isVisible();step++) await ready.click();
  await page.locator('#stop-news').click();
  const shop = page.locator('#shop-dialog[open][data-storefront=news]');
  const travel = page.locator('#travel:visible');
  await travel.or(shop).first().waitFor();
  if (await travel.isVisible()) await travel.click();
  await shop.waitFor();
  const greeting = shop.locator('#shop-greeting-close');
  if (await greeting.isVisible()) await greeting.click();
  return shop;
}

async function start(page,seats) {
  await page.goto(entry);
  await button(page,'Play on one screen').click();
  await page.locator('select[name=count]').selectOption(String(seats),{force:true});
  for (let seat=1;seat<=seats;seat++) await page.getByLabel('Player '+seat,{exact:true}).fill('Player '+seat);
  await button(page,'Start game').click();
  await button(page,'Ready').click();
}

async function visit(page,name) {
  if (await button(page,'Map view').isVisible()) {
    await button(page,'Map view').click();
    await button(dialog(page,'Map view'),'Main Street').click();
  } else await page.getByRole('combobox',{name:'Map view',exact:true}).selectOption({label:'Main Street'});
  await button(page,name).click();
  const venue = page.getByRole('region',{name:name+' venue',exact:true});
  const review = dialog(page,'Travel review');
  await venue.or(review).first().waitFor();
  if (await review.isVisible()) await button(review,'Confirm trip').click();
  await venue.waitFor();
  const greeting = button(venue,'Dismiss greeting');
  if (await greeting.isVisible()) await greeting.click();
  return venue;
}

const style = scope => scope.evaluate(node=>{
  const css = getComputedStyle(node);
  return [css.backgroundColor,css.color];
});
const tidy = text => text.replace(/\s+/g,' ').trim();

for (const size of [{width:1440,height:900},{width:390,height:844}]) {
  test(`CBC presents the original private Press Desk at ${size.width}px`,{timeout:55_000},async()=>{
    const browser = await openBrowser({confirmTravelDestination:false});
    const reference = await openReferenceServer(referenceRoot);
    try {
      const phone = size.width<500;
      const options = {viewport:size,isMobile:phone,hasTouch:phone,ignoreHTTPSErrors:true,reducedMotion:'reduce'};
      const [old,page] = await Promise.all([browser.newPage(options),browser.newPage(options)]);
      for (const tab of [old,page]) tab.setDefaultTimeout(10_000);
      const [frozen,desk] = await Promise.all([oldDesk(old,reference.url,2),start(page,2).then(()=>visit(page,studio))]);
      const paper = desk.getByRole('region',{name:'Press Desk',exact:true});
      const inspector = desk.locator('.press-desk-inspector');
      const oldInspector = frozen.locator('#shop-inspector');
      assert.equal(await inspector.isVisible(),false);
      assert.equal(await oldInspector.isVisible(),false);
      assert.deepEqual(await paper.locator('[data-news-action]').allTextContents(),titles);
      assert.match(await paper.innerText(),/Sell Story \$18\.00/);
      assert.deepEqual(await style(paper.locator('article').first()),await style(frozen.locator('.shop-item').first()));
      assert.equal(tidy(await desk.locator('.press-desk-cash').innerText()),tidy(await frozen.locator('.location-cash').innerText()));
      await Promise.all([screenshot(old,`cbc-${size.width}-original-idle.png`),screenshot(page,`cbc-${size.width}-candidate-idle.png`)]);

      const description = button(paper,'Sell Sob Story');
      await Promise.all([frozen.locator('[data-details-item=cbc-sob]').click(),description[phone ? 'tap' : 'click']()]);
      const detail = inspector.getByRole('heading',{name:'Sell Sob Story',exact:true});
      await detail.waitFor();
      assert.match(await inspector.innerText(),/CBC pays you \$18\.00 now.*donations arrive next week/s);
      assert.deepEqual(await style(inspector),await style(oldInspector));
      assert.deepEqual(await style(inspector.locator(':scope > header')),await style(oldInspector.locator(':scope > header')));
      const detailClose = button(inspector,'Close item details');
      assert(await detailClose.isVisible());
      await Promise.all([screenshot(old,`cbc-${size.width}-original-selected.png`),screenshot(page,`cbc-${size.width}-candidate-selected.png`)]);

      const opening = await localState(page);
      await Promise.all([frozen.locator('button[data-item=cbc-sob]').click(),button(paper,'Sell Story')[phone ? 'tap' : 'click']()]);
      const outcome = desk.locator('.press-desk-inspector.result');
      await outcome.waitFor();
      assert(await outcome.getByRole('heading',{name:'Sell Sob Story',exact:true}).isVisible());
      assert.match(await outcome.innerText(),/\$18\.00/);
      assert.deepEqual(await localState(page),{cash:opening.cash+1800,minutes:opening.minutes-60});
      assert.deepEqual(await style(outcome),await style(oldInspector));
      assert.deepEqual(await style(outcome.locator(':scope > header')),await style(oldInspector.locator(':scope > header')));
      await Promise.all([screenshot(old,`cbc-${size.width}-original-result.png`),screenshot(page,`cbc-${size.width}-candidate-result.png`)]);
      const close = button(outcome,'Close action result');
      await close[phone ? 'tap' : 'click']();
      await outcome.waitFor({state:'hidden'});
      assert(await description.evaluate(node=>node===document.activeElement));
      assert(await button(paper,'Sell Story').isDisabled());
    } finally {
      await browser.close();
      reference.close();
    }
  });
}

async function localState(page) {
  const display = await page.locator('.hud .stats').innerText();
  const funds = display.match(/Cash\s*\$([\d,]+\.\d{2})/);
  const time = display.match(/(?:Hours|Time left)\s*(?:(\d+)h)?\s*(?:(\d+)m)?/);
  assert(funds && time,display);
  return {cash:Math.round(Number(funds[1].replaceAll(',',''))*100),
    minutes:Number(time[1] ?? 0)*60+Number(time[2] ?? 0)};
}

test('CBC hides the solo rival card and responds to short time before asking for a player',{timeout:55_000},async()=>{
  const browser = await openBrowser({confirmTravelDestination:false});
  try {
    const options = {viewport:{width:1366,height:768},reducedMotion:'reduce',ignoreHTTPSErrors:true};
    const [solo,multi] = await Promise.all([browser.newPage(options),browser.newPage(options)]);
    for (const page of [solo,multi]) page.setDefaultTimeout(10_000);
    const [desk,workplace] = await Promise.all([
      start(solo,1).then(()=>visit(solo,studio)),
      start(multi,2).then(()=>visit(multi,'Poutine Palace')),
    ]);
    assert.deepEqual(await desk.locator('[data-news-action]').allTextContents(),titles.slice(0,2));
    assert.equal(await desk.getByRole('combobox',{name:'Player',exact:true}).count(),0);
    for (let step=0;step<3;step++) await button(workplace,'Work shift').click();
    await button(workplace,'Close venue').click();
    const rivalDesk = await visit(multi,studio);
    const before = await localState(multi);
    assert(before.minutes<40*60);
    const sell = button(rivalDesk,'Sell Story about another player');
    assert(await sell.isEnabled());
    await sell.click();
    const outcome = rivalDesk.locator('.press-desk-inspector.result');
    await outcome.getByText("You don't have enough time this week for us to investigate.",{exact:true}).waitFor();
    assert.deepEqual(await localState(multi),before);
    await button(outcome,'Close action result').click();
    await rivalDesk.getByRole('combobox',{name:'Player',exact:true}).selectOption({label:'Player 2'});
    await sell.click();
    await outcome.getByText("You don't have enough time this week for us to investigate.",{exact:true}).waitFor();
    assert.deepEqual(await localState(multi),before);
  } finally {
    await browser.close();
  }
});
