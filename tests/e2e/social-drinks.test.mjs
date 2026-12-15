import assert from 'node:assert/strict';
import {readFile} from 'node:fs/promises';
import test from 'node:test';
import {openBrowser} from './browser.mjs';

const entry = process.env.FASTLANE_WEB_URL ?? 'http://127.0.0.1:5173/';
const button = (scope,name)=>scope.getByRole('button',{name,exact:true});
const dialog = (page,name)=>page.getByRole('dialog',{name,exact:true});
const sources = JSON.parse(await readFile(new URL('../../apps/web/venue-quip-data.json',import.meta.url),'utf8'));
const drinks = [
  ['Campus & Civic','High Ground Coffee','Coffees','high-ground-sixty-six','Order Sixty-Six',6,0],
  ['Retail Park','Tom Hurtin’s','Coffee & sweets','double-trouble','Twice the Jitters Coffee',4,0],
  ['Main Street','BJ’s Tavern','Drinks','tavern-ginger-ale','Designated Ginger Ale',6,30],
  ['West End','Hops and Scotch','Lager','hops-lager','Bridge Troll Lager',7,0],
];

async function balance(page) {
  const hud = await page.locator('.hud .stats').innerText();
  const cash = hud.match(/Cash\s*\$([\d.]+)/);
  const time = hud.match(/Hours\s*(?:(\d+)h)?\s*(?:(\d+)m)?/);
  assert(cash && time);
  return {cash:Math.round(Number(cash[1])*100),minutes:Number(time[1] ?? 0)*60+Number(time[2] ?? 0)};
}

test('four social venues buy original drinks with exact time, receipt and clerk quip under reduced motion',{
  timeout:50_000,
},async()=>{
  const browser = await openBrowser({showActionTimes:true});
  try {
    const page = await browser.newPage({ignoreHTTPSErrors:true,viewport:{width:1366,height:768},reducedMotion:'reduce'});
    page.setDefaultTimeout(8_000);
    await page.addInitScript(()=>{
      localStorage.setItem('flf-music','off');
      localStorage.setItem('flf-sound','off');
    });
    await page.goto(entry);
    await button(page,'Play on one screen').click();
    await button(page,'Start game').click();
    await button(page,'Ready').click();
    for (const [district,name,category,id,product,price,cost] of drinks) {
      await page.getByRole('combobox',{name:'Map view',exact:true}).selectOption({label:district});
      await button(page,name).click();
      const trip = dialog(page,'Travel review');
      await trip.getByRole('radio',{name:'Walk',exact:true}).check();
      await button(trip,'Confirm trip').click();
      const venue = page.getByRole('region',{name:`${name} venue`,exact:true});
      await button(venue,category).click();
      await venue.locator(`[data-item="${id}"]`).click();
      const start = await balance(page);
      const amount = `$${price.toFixed(2)}`;
      const buy = button(venue,`Buy ${product} for ${amount}`);
      assert.equal(await buy.innerText(),amount);
      const summary = venue.locator('.retail-item').filter({has:button(page,`Buy ${product} for ${amount}`)}).locator('.retail-summary');
      if (cost > 0) assert.equal(await summary.innerText(),'30m');
      else assert.equal(await summary.count(),0);
      await buy.click();
      const verb = cost > 0 ? 'Drank' : 'Used';
      const receipt = venue.locator('.purchase');
      await receipt.waitFor();
      const copy = await receipt.innerText();
      assert(copy.startsWith(`${verb} ${product} for ${amount}.`),copy);
      if (category==='Coffees') assert.match(copy,/Caffeine ready/);
      if (category==='Coffee & sweets') assert.match(copy,/Caffeine crash weakens the refreshed boost/);
      assert.deepEqual(await balance(page),{cash:start.cash-price*100,minutes:start.minutes-cost});
      const quip = await venue.locator('.greeting span').innerText();
      assert(sources.clerkPurchaseQuips.drink.includes(quip),`${name} showed ${quip}`);
      assert.equal(await venue.locator('.mouth:not([hidden])').count(),0);
      await button(venue,'Close venue').click();
      await venue.waitFor({state:'hidden'});
    }
  } finally {
    await browser.close();
  }
});
