import assert from 'node:assert/strict';
import { test } from 'node:test';
import { openBrowser } from './browser.mjs';

const entry = process.env.FASTLANE_WEB_URL ?? 'http://127.0.0.1:5173/';
const coffee = 'Hello There';
const coffeeId = 'high-ground-hello-there';
const button = (scope,name) => scope.getByRole('button',{name,exact:typeof name === 'string'});
const dialog = (page,name) => page.getByRole('dialog',{name,exact:true});

async function start(browser) {
  const page = await browser.newPage({viewport:{width:1366,height:768},reducedMotion:'reduce',ignoreHTTPSErrors:true});
  await page.goto(entry);
  for (const name of ['Play on one screen','Start game','Ready']) await button(page,name).click();
  return page;
}

async function visit(page,district,name) {
  const close = button(page,'Close venue');
  if (await close.isVisible()) await close.click();
  await page.getByRole('combobox',{name:'Map view',exact:true}).selectOption({label:district});
  await button(page,name).press('Enter');
  const venue = page.getByRole('region',{name:name+' venue',exact:true});
  const review = dialog(page,'Travel review');
  await review.or(venue).first().waitFor();
  if (await review.isVisible()) await button(review,'Confirm trip').click();
  await venue.waitFor();
  return venue;
}

async function settings(page,{comprehensive,times}) {
  await button(page,'Phone').click();
  await button(dialog(page,'Phone'),'Game Settings').click();
  const preferences = dialog(page,'Game Settings');
  const checkbox = preferences.getByRole('checkbox',{name:'Show Comprehensive Info',exact:true});
  if (comprehensive === undefined) assert.equal(await checkbox.isChecked(),false);
  else await checkbox.setChecked(comprehensive);
  if (times !== undefined) await preferences.getByRole('checkbox',{name:'Show action times',exact:true}).setChecked(times);
  await button(preferences,'Back to Phone').click();
  await button(dialog(page,'Phone'),'Close Phone').click();
}

async function stats(page) {
  const hud = await page.locator('.hud').innerText();
  const amounts = hud.match(/Cash\s+\$([\d,.]+)\s+Hours\s+([\dhm ]+)/);
  assert(amounts,hud);
  const hours = Number(amounts[2].match(/(\d+)h/)?.[1] ?? 0);
  const minutes = Number(amounts[2].match(/(\d+)m/)?.[1] ?? 0);
  return {cash:Math.round(Number(amounts[1].replaceAll(',',''))*100),minutes:hours*60+minutes};
}

test('Coffee shows live next-cup values and purchase feedback under the frozen display preferences',{
  timeout:65_000,
},async () => {
  const browser = await openBrowser({confirmTravelDestination:false});
  try {
    const page = await start(browser);
    const cafe = await visit(page,'Campus & Civic','High Ground Coffee');
    await button(cafe,coffee).click();
    const details = cafe.getByRole('region',{name:'Caffeine and study',exact:true});
    const before = await stats(page);
    await settings(page,{times:false});
    assert.deepEqual(await stats(page),before);
    await cafe.getByText(/^Coffee improves study time/).waitFor();
    assert.equal(await details.count(),0);

    const buy = button(cafe,`Buy ${coffee} for $6.00`);
    const receipt = cafe.locator('.purchase');
    await buy.click();
    await receipt.getByText(/Caffeine ready for your next study action/).waitFor();
    assert.doesNotMatch(await receipt.innerText(),/Save up to/);
    const afterFirst = await stats(page);
    assert.deepEqual(afterFirst,{cash:before.cash-600,minutes:before.minutes});

    await settings(page,{comprehensive:true});
    assert.deepEqual(await stats(page),afterFirst);
    await details.getByText(/^Your next cup can save up to 60 minutes/).waitFor();
    await buy.click();
    await receipt.getByText(/Save up to 60 minutes/).waitFor();
    await details.getByText(/^Your next cup can save up to 30 minutes/).waitFor();
    await buy.click();
    await receipt.getByText(/Save up to 30 minutes/).waitFor();
    await details.getByText('Your next cup gives no study boost this week.',{exact:true}).waitFor();
    await buy.click();
    await receipt.getByText(/Caffeine crash\. Coffee gives no study boost/).waitFor();
    assert.deepEqual(await stats(page),{cash:before.cash-2400,minutes:before.minutes});
  } finally {
    await browser.close();
  }
});

test('Puber offers show the same caffeine quote and confirmed delivery discounts the actual next study',{
  timeout:65_000,
},async () => {
  const browser = await openBrowser({confirmTravelDestination:false});
  try {
    const page = await start(browser);
    const store = await visit(page,'Retail Park','Best Buyish');
    await button(store,/^Buy Fewster Smart for /).click();
    await store.getByText(/Bought Fewster Smart/).waitFor();
    await button(store,'Close venue').click();
    await settings(page,{comprehensive:true,times:false});
    await button(page,'Phone').click();
    await button(dialog(page,'Phone'),'Puber Eats').click();
    const puber = dialog(page,'Puber Eats');
    await puber.getByRole('combobox',{name:'Menu',exact:true}).selectOption('snacks');
    await puber.locator(`[data-delivery-picker="${coffeeId}"]`).click();
    const details = puber.getByRole('region',{name:'Caffeine and study',exact:true});
    await details.getByText(/^Your next cup can save up to 90 minutes/).waitFor();
    const before = await stats(page);
    await button(puber,'Order Now').click();
    await button(dialog(page,'Review food order'),'Confirm order').click();
    await puber.locator('.purchase').getByText(/Save up to 90 minutes/).waitFor();
    await details.getByText(/^Your next cup can save up to 60 minutes/).waitFor();
    const after = await stats(page);
    assert.equal(after.cash,before.cash-1020);
    assert.equal(after.minutes,before.minutes-60);
    await button(puber,'Back to Phone').click();
    await button(dialog(page,'Phone'),'Close Phone').click();

    const bovine = await visit(page,'Campus & Civic','Bovine University');
    await button(bovine,'Study Programming Fundamentals').first().click();
    const study = dialog(page,'Review study');
    await study.getByText(/Study time 6h 30m/).waitFor();
    const clear = await stats(page);
    await button(study,'Confirm study').click();
    await study.waitFor({state:'hidden'});
    assert.equal((await stats(page)).minutes,clear.minutes-390);
  } finally {
    await browser.close();
  }
});
