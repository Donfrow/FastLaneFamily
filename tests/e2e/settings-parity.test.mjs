import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import { test } from 'node:test';
import { openBrowser } from './browser.mjs';

const localEntry = process.env.FASTLANE_WEB_URL ?? 'http://127.0.0.1:5173/';
const lanOrigin = process.env.FASTLANE_LAN_URL;
const player = 'QA Settings Cedar';
const other = 'QA Settings Maple';
const dollar = 'Dollarish';
const poutine = 'Poutine Palace';
const btn = (scope, name) => scope.getByRole('button', { name, exact: typeof name === 'string' });
const dlg = (page, name) => page.getByRole('dialog', { name, exact: true });
const venue = (page, name) => page.getByRole('region', { name: name + ' venue', exact: true });
const map = page => page.getByRole('combobox', { name: 'Map view', exact: true });
const debug = page => page.getByRole('region', { name: 'Debug details', exact: true });
const preference = (scope, name) => scope.getByRole('checkbox', { name, exact: true });
const labels = {
  motion: 'Reduced motion', greeting: 'Greeting duration (seconds)', city: 'Start weeks on the city map',
  times: 'Show action times', stats: 'Show stat info', trips: 'Confirm Travel Destination', debug: 'Enable debug mode',
};

async function settings(page) {
  await btn(page, 'Phone').click();
  await btn(dlg(page, 'Phone'), 'Game Settings').click();
  const pane = dlg(page, 'Game Settings');
  await pane.waitFor();
  return pane;
}

async function closeSettings(page, pane) {
  await btn(pane, 'Back to Phone').click();
  await btn(dlg(page, 'Phone'), 'Close Phone').click();
}

async function chooseMode(page, mode) {
  await btn(page, 'Phone').click();
  await btn(dlg(page, 'Phone'), 'Travel').click();
  const pane = dlg(page, 'Travel');
  await pane.getByRole('combobox',{name:'Travel mode',exact:true}).selectOption({label:mode});
  await pane.getByText(new RegExp('^Current mode ' + mode + '(?:\\b|$)')).waitFor();
  await closeSettings(page, pane);
}

async function closeVenue(shop) {
  await btn(shop, 'Close venue').click();
  await shop.waitFor({ state: 'hidden' });
}

async function visitNormally(page, name, district) {
  await map(page).selectOption({ label: district });
  await btn(page, name).click();
  const review = dlg(page, 'Travel review');
  await review.waitFor();
  await review.getByRole('radio', { name: 'Walk', exact: true }).check();
  await btn(review, 'Confirm trip').click();
  const shop = venue(page, name);
  await shop.waitFor();
  return shop;
}

async function setGreeting(pane, duration) {
  const input = pane.getByRole('spinbutton', { name: labels.greeting, exact: true });
  await input.fill(duration);
  await input.press('Tab');
}

function cash(page) {
  return page.locator('.hud').getByText(/^\$[\d,]+\.\d{2}$/).first().innerText();
}

function timeAvailable(page) {
  return page.locator('.hud .stats span').filter({ hasText: /^Hours\s/ }).locator('strong').innerText();
}

async function diagnostics(page) {
  const details = debug(page);
  await details.waitFor();
  assert.equal(await details.getByRole('button').count(), 0);
  assert.equal(await details.locator('input,select,textarea').count(), 0);
  const rows = await details.locator('dt').evaluateAll(labels =>
    labels.map(label => [label.textContent.trim(), label.nextElementSibling.textContent.trim()]));
  return Object.fromEntries(rows);
}

async function scenario(page) {
  assert.equal(await map(page).inputValue(), 'city');
  const shop = await visitNormally(page, dollar, 'West End');
  const greeting = btn(shop, 'Dismiss greeting');
  await greeting.waitFor();
  await btn(shop, 'Dismiss greeting').click();
  const item = shop.locator('[data-item]').first();
  const id = await item.getAttribute('data-item');
  await item.click();
  const picked = shop.locator('[data-item="' + id + '"]');
  assert.equal(await picked.getAttribute('aria-pressed'), 'true');
  assert.equal(await page.locator('.hud-progress').count(),0);
  const beforeDebug = { cash: await cash(page), time: await timeAvailable(page) };

  const pane = await settings(page);
  const search = pane.getByRole('searchbox',{name:'Search settings'});
  await search.fill('   SHOW *    Action TIMES ');
  assert.equal(await pane.getByRole('checkbox').count(),1);
  assert(await preference(pane,labels.times).isVisible());
  assert.equal(await preference(pane,labels.stats).count(),0);
  await preference(pane,labels.times).press('Space');
  assert.equal(await search.inputValue(),'   SHOW *    Action TIMES ');
  assert.equal(await preference(pane,labels.times).evaluate(input=>input===document.activeElement),true);
  await preference(pane,labels.times).press('Space');
  await search.fill('travel*interface');
  assert(await preference(pane,labels.trips).isVisible());
  assert(await preference(pane,labels.city).isVisible());
  await search.fill('times*show');
  await pane.getByText('No settings match your search.',{exact:true}).waitFor();
  assert.equal(await pane.getByRole('checkbox').count(),0);
  await search.clear();
  assert.equal(await pane.getByRole('spinbutton', { name: labels.greeting, exact: true }).inputValue(), '7');
  for (const name of [labels.city, labels.trips]) assert(await preference(pane, name).isChecked(), name);
  for (const name of [labels.stats, labels.times]) assert.equal(await preference(pane, name).isChecked(),false,name);
  await preference(pane, labels.stats).check();
  assert(await page.locator('.hud-progress').first().isVisible());
  assert.equal(await preference(pane, labels.motion).isChecked(), false);
  await preference(pane, labels.motion).check();
  for (const name of [labels.city, labels.stats, labels.times, labels.trips]) await preference(pane, name).uncheck();
  await setGreeting(pane, '0');
  assert.equal(await debug(page).count(), 0);
  assert.equal(await preference(pane, labels.debug).isChecked(), false);
  await preference(pane, labels.debug).check();
  const displayed = await diagnostics(page);
  assert.equal(displayed.Home, 'Slum Lord Apartments');
  assert.equal(displayed.Location, dollar);
  assert.equal(displayed.Cash, beforeDebug.cash);
  assert.equal(displayed['Time available'], beforeDebug.time);
  await preference(pane, labels.debug).uncheck();
  assert.equal(await debug(page).count(), 0);
  await preference(pane, labels.debug).check();
  await closeSettings(page, pane);
  assert.equal(await debug(page).count(), 0);
  assert.deepEqual({ cash: await cash(page), time: await timeAvailable(page) }, beforeDebug);
  assert(await shop.isVisible());
  assert.equal(await picked.getAttribute('aria-pressed'), 'true');
  assert.equal(await page.locator('.hud-progress').count(), 0);
  await page.locator('.hud').getByText('Meals this week', { exact: false }).waitFor();
  await closeVenue(shop);

  await chooseMode(page, 'Walk');
  await map(page).selectOption({ label: 'City Map' });
  const beforeFree = await cash(page);
  await btn(page, poutine).click();
  const poutineShop = venue(page, poutine);
  await poutineShop.waitFor();
  assert.equal(await dlg(page, 'Travel review').count(), 0);
  assert.equal(await cash(page), beforeFree);
  assert.equal(await btn(poutineShop, 'Dismiss greeting').count(), 0);
  await closeVenue(poutineShop);

  await chooseMode(page, 'Rideshare');
  await map(page).selectOption({ label: 'City Map' });
  const beforePaid = await cash(page);
  await btn(page, 'Wallymart').click();
  const wally = venue(page, 'Wallymart');
  await wally.waitFor();
  assert.equal(await dlg(page, 'Travel review').count(), 0);
  const afterPaid = await cash(page);
  assert(Number(afterPaid.slice(1)) < Number(beforePaid.slice(1)));
  await closeVenue(wally);
  await chooseMode(page, 'Walk');

  await map(page).selectOption({ label: 'City Map' });
  await btn(page, 'Best Buyish').click();
  await btn(page, 'Interrupt trip').waitFor();
  assert.equal(await dlg(page, 'Travel review').count(), 0);
  await btn(page, dollar).click();
  await shop.waitFor();
  assert.equal(await dlg(page, 'Review redirect').count(), 0);
  assert.equal(await cash(page), afterPaid);
  await closeVenue(shop);

  const updated = await settings(page);
  assert.equal(await updated.getByRole('searchbox',{name:'Search settings'}).inputValue(),'');
  await setGreeting(updated, '3');
  await closeSettings(page, updated);
  await map(page).selectOption({ label: 'City Map' });
  await btn(page, poutine).click();
  await poutineShop.waitFor();
  const bubble = btn(poutineShop, 'Dismiss greeting');
  await bubble.waitFor({ timeout: 2_000 });
  assert(await poutineShop.locator('.mouth').isHidden(), 'Device reduced motion applies despite the OS allowing animation');
  await bubble.waitFor({ state: 'hidden', timeout: 4_500 });
  await closeVenue(poutineShop);
  await map(page).selectOption({ label: 'Campus & Civic' });
  await btn(page, 'Bovine University').click();
  const school = venue(page, 'Bovine University');
  await school.waitFor();
  const schoolGreeting = btn(school, 'Dismiss greeting');
  if (await schoolGreeting.isVisible()) await schoolGreeting.click();
  await btn(school, 'Programming Fundamentals').click();
  const details = school.locator('.study-details');
  await details.getByText(/Tuition/).waitFor();
  assert.equal(await details.getByText(/Study time/).count(), 0);
  await btn(school, 'Study Programming Fundamentals').click();
  const study = dlg(page, 'Review study');
  await study.getByText(/Study time 8h/).waitFor();
  await btn(study, 'Cancel').click();
  assert(await school.isVisible());
  await closeVenue(school);
  return displayed;
}

async function assertPreferences(page, location) {
  const pane = await settings(page);
  assert.equal(await pane.getByRole('spinbutton', { name: labels.greeting, exact: true }).inputValue(), '3');
  assert(await preference(pane, labels.motion).isChecked());
  for (const name of [labels.city, labels.stats, labels.times, labels.trips]) assert.equal(await preference(pane, name).isChecked(), false, name);
  assert(await preference(pane, labels.debug).isChecked());
  const displayed = await diagnostics(page);
  assert.equal(displayed.Location, location);
  assert.equal(displayed.Cash, await cash(page));
  await closeSettings(page, pane);
  return displayed;
}

test('Settings are anchored in the frozen V1 phone controls and shop timing standard', async () => {
  const [v1, standard] = await Promise.all([
    readFile(new URL('../../reference/v1/fewsters-in-the-fast-lane-vga.html', import.meta.url), 'utf8'),
    readFile(new URL('../../reference/v1/SHOP-INTERFACE.md', import.meta.url), 'utf8'),
  ]);
  for (const id of ['show-stat-info', 'show-action-times', 'confirm-travel-destination', 'start-turns-on-city-map', 'shop-greeting-duration', 'cbc-penalty']) {
    assert(v1.includes('id="' + id + '"'), id);
  }
  for (const id of ['show-stat-info','show-action-times']) {
    const control = v1.match(new RegExp('<input[^>]+id="' + id + '"[^>]*>'))?.[0];
    assert(control,id);
    assert.doesNotMatch(control,/\bchecked\b/,id);
  }
  assert.match(standard, /uses whole seconds and defaults to 7/);
  assert.match(standard, /mouth moves for up to 3\.2 seconds/);
});

test('Local phone settings retain the shop and control greeting and ordinary travel reviews', { timeout: 95_000 }, async () => {
  const browser = await openBrowser();
  try {
    const page = await browser.newPage({ ignoreHTTPSErrors: true, viewport: { width: 1366, height: 768 } });
    page.setDefaultTimeout(10_000);
    await page.goto(localEntry);
    await btn(page, 'Play on one screen').click();
    await page.getByLabel('Player 1', { exact: true }).fill(player);
    await page.getByLabel('Player 2', { exact: true }).fill(other);
    await btn(page, 'Start game').click();
    await btn(page, 'Ready').click();
    const firstDebug = await scenario(page);
    await btn(page, 'End Week').click();
    await page.getByText('Pass to ' + other, { exact: true }).waitFor();
    assert.doesNotMatch(await page.locator('main#board').textContent(), /Greeting duration|Game Settings|Debug details|Time available|Cash \$/);
    assert.equal(await debug(page).count(), 0);
    await btn(page, 'Ready').click();
    assert.equal(await map(page).inputValue(), 'west');
    assert.equal(await debug(page).count(), 0);
    const nextDebug = await assertPreferences(page, 'Slum Lord Apartments');
    assert.equal(nextDebug['Time available'], '60h');
    assert.notEqual(firstDebug['Time available'], nextDebug['Time available']);
    await page.reload();
    await btn(page, 'Play on one screen').click();
    await btn(page, 'Start game').click();
    await btn(page, 'Ready').click();
    await assertPreferences(page, 'Slum Lord Apartments');
  } finally {
    await browser.close();
  }
});

test('Fresh and partial display preferences use V1 defaults while saved opt-ins survive reload', {timeout:60_000}, async ()=>{
  const browser = await openBrowser({confirmTravelDestination:false});
  try {
    const page = await browser.newPage({viewport:{width:1366,height:768},reducedMotion:'reduce',ignoreHTTPSErrors:true});
    page.setDefaultTimeout(10_000);
    async function start() {
      await btn(page,'Play on one screen').click();
      await page.getByLabel('Players',{exact:true}).selectOption('1');
      await btn(page,'Start game').click();
      await btn(page,'Ready').click();
    }
    async function checkShopDetails(showTimes,showStats) {
      await map(page).selectOption({label:'West End'});
      await btn(page,dollar).click();
      const shop = venue(page,dollar);
      await shop.waitFor();
      const greeting = btn(shop,'Dismiss greeting');
      if (await greeting.isVisible()) await greeting.click();
      const garbage = btn(shop,'Eat From Garbage');
      const tooltip = await garbage.getAttribute('title');
      if (showStats) assert.match(tooltip,/100% chance of finding food/);
      else assert.doesNotMatch(tooltip ?? '',/% chance of finding food/);
      await garbage.click();
      const result = shop.locator('.retail-action-result');
      await result.waitFor();
      assert.equal(await result.getByText('Time spent: 30m',{exact:true}).count(),Number(showTimes));
      await closeVenue(shop);
    }
    await page.goto(localEntry);
    await start();
    await checkShopDetails(false,false);
    let pane = await settings(page);
    assert.equal(await preference(pane,labels.times).isChecked(),false);
    assert.equal(await preference(pane,labels.stats).isChecked(),false);
    await preference(pane,labels.times).check();
    await preference(pane,labels.stats).check();
    await closeSettings(page,pane);
    await page.reload();
    await start();
    pane = await settings(page);
    assert.equal(await preference(pane,labels.times).isChecked(),true);
    assert.equal(await preference(pane,labels.stats).isChecked(),true);
    await closeSettings(page,pane);
    await checkShopDetails(true,true);

    await page.evaluate(()=>localStorage.setItem('flf-presentation',JSON.stringify({showStatInfo:true})));
    await page.reload();
    await start();
    pane = await settings(page);
    assert.equal(await preference(pane,labels.times).isChecked(),false);
    assert.equal(await preference(pane,labels.stats).isChecked(),true);
    await closeSettings(page,pane);
    await checkShopDetails(false,true);
  } finally {
    await browser.close();
  }
});

test('LAN settings remain on the controller browser and survive reloading it', {
  timeout: 95_000, skip: !lanOrigin && 'Set FASTLANE_LAN_URL to the deployed LAN origin',
}, async () => {
  const browser = await openBrowser();
  let host;
  try {
    const baseURL = new URL(lanOrigin).origin;
    const options = { baseURL, ignoreHTTPSErrors: true, viewport: { width: 1366, height: 768 } };
    host = await browser.newPage(options);
    const [driver, peer] = await Promise.all([browser.newPage(options), browser.newPage(options)]);
    for (const page of [host, driver, peer]) page.setDefaultTimeout(10_000);
    await host.goto(baseURL);
    await host.getByRole('link', { name: 'Play at the same time', exact: true }).click();
    await host.getByLabel('Player capacity').selectOption('2');
    const penalty = host.getByRole('combobox', { name: 'CBC hiring penalty', exact: true });
    assert.equal(await penalty.inputValue(), 'standard');
    await penalty.selectOption({ label: 'Low' });
    const created = host.waitForResponse(response => new URL(response.url()).pathname === '/api/rooms');
    await btn(host, 'Create room').click();
    const creation = await created;
    assert(creation.ok());
    assert.equal(creation.request().postDataJSON().cbcPenalty, 'low');
    const { snapshot: { code } } = await creation.json();
    for (const [page, name] of [[driver, player], [peer, other]]) {
      await page.goto('/network');
      await page.getByLabel('Room code', { exact: true }).fill(code);
      await btn(page, 'Find room').click();
      await page.getByLabel('Player name', { exact: true }).fill(name);
      await btn(page, 'Join room').click();
      await page.getByText('Waiting for host to start', { exact: true }).waitFor();
    }
    await btn(host, 'Start game').click();
    await Promise.all([driver, peer].map(page => btn(page, 'End Week').waitFor()));
    await scenario(driver);
    await driver.reload();
    await btn(driver, 'End Week').waitFor();
    await assertPreferences(driver, 'Bovine University');
    const clean = await settings(peer);
    assert.equal(await clean.getByRole('spinbutton', { name: labels.greeting, exact: true }).inputValue(), '7');
    assert(await preference(clean, labels.city).isChecked());
    assert(await preference(clean, labels.trips).isChecked());
    assert.equal(await preference(clean, labels.times).isChecked(), false);
    assert.equal(await preference(clean, labels.stats).isChecked(), false);
    assert.equal(await preference(clean, labels.motion).isChecked(), false);
    assert.equal(await preference(clean, labels.debug).isChecked(), false);
    assert.equal(await debug(peer).count(), 0);
    await closeSettings(peer, clean);
    await btn(driver, 'End Week').click();
    await driver.getByText(/Waiting for other players/i).first().waitFor();
    assert.equal(await debug(driver).count(), 0);
    assert.equal(await btn(driver, 'Phone').count(), 0);
    await btn(peer, 'End Week').click();
    await driver.locator('.hud').getByText('Week 2', { exact: true }).waitFor();
    assert.equal(await map(driver).inputValue(), 'west');
    assert.equal(await map(peer).inputValue(), 'city');
    assert.equal(await btn(host, 'Game Settings').count(), 0);
    assert.equal(await debug(host).count(), 0);
    const publicSession = await host.request.get('/api/session');
    assert(publicSession.ok());
    assert.doesNotMatch(await publicSession.text(), /"(?:cash|minutes|mealsRequired|foodStorage|ledger|debug)"\s*:/);
  } finally {
    try {
      if (host) {
        for (const name of [player, other]) {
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
