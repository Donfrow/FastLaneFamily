import assert from 'node:assert/strict';
import test from 'node:test';
import {closeWeeklyUpdates,openBrowser} from './browser.mjs';

const entry = process.env.FASTLANE_WEB_URL ?? 'http://127.0.0.1:5173/';
const button = (scope,name) => scope.getByRole('button',{name,exact:true});
const dialog = (page,name) => page.getByRole('dialog',{name,exact:true});

async function visit(page,district,name,mode) {
  const close = button(page,'Close venue');
  if (await close.isVisible()) await close.click();
  await page.getByRole('combobox',{name:'Map view',exact:true}).selectOption({label:district});
  await button(page,name).click();
  const review = dialog(page,'Travel review');
  await review.getByRole('radio',{name:mode,exact:true}).check();
  await button(review,'Confirm trip').click();
  const venue = page.getByRole('region',{name:`${name} venue`,exact:true});
  await venue.waitFor();
  const dismiss = button(venue,'Dismiss greeting');
  if (await dismiss.isVisible()) await dismiss.click();
  return venue;
}

async function trackActionAudio(page) {
  await page.addInitScript(()=>{
    window.endOfWeekCues = 0;
    window.purchaseCues = 0;
    const NativeAudio = window.Audio;
    window.Audio = class extends NativeAudio {
      constructor(...args) {
        super(...args);
        this.addEventListener('playing',()=>{
          const source = this.currentSrc || this.src;
          if (/sfx_endturn(?:[.-])/i.test(source) && this.duration > 0) window.endOfWeekCues++;
          if (/sfx_buy(?:[.-])/i.test(source) && this.duration > 0) window.purchaseCues++;
        });
      }
    };
  });
}

async function setup(page) {
  await trackActionAudio(page);
  await page.goto(entry);
  await button(page,'Play on one screen').click();
  await page.getByRole('textbox',{name:'Player 1',exact:true}).fill('QA Final Hour');
  await page.getByRole('textbox',{name:'Player 2',exact:true}).fill('QA Fresh Week');
  await page.getByRole('combobox',{name:'Opening profile',exact:true}).selectOption('guided');
  await page.getByRole('combobox',{name:'Starting home',exact:true}).selectOption('gated');
  await page.getByRole('combobox',{name:'Starting transport',exact:true}).selectOption('career');
  await button(page,'Start game').click();
  await button(page,'Ready').click();
  const workplace = await visit(page,'Main Street','Poutine Palace','Chauffeur');
  for (let i = 0; i < 7; i++) await button(workplace,'Work shift').click();
}

test('Running out of time in local play sounds once before the pawn hands off',{timeout:35_000},async()=>{
  const browser = await openBrowser();
  try {
    const page = await browser.newPage({viewport:{width:1366,height:768},reducedMotion:'reduce'});
    await trackActionAudio(page);
    await page.goto(entry);
    for (const name of ['Play on one screen','Start game','Ready']) await button(page,name).click();
    const park = await visit(page,'West End','West End Park','Walk');
    await button(park,'Relax for the rest of the week').click();
    await page.waitForFunction(()=>window.endOfWeekCues === 1);
    await button(park,'Close venue').click();
    await button(page,'Ready').click();
    assert.equal(await page.locator('.pawn[data-pawn="1"]').count(),0);
    assert.equal(await page.evaluate(()=>window.endOfWeekCues),1);
  } finally {
    await browser.close();
  }
});

for (const {name,act,message} of [
  {name:'Bovine University',act:'Study Programming Fundamentals',message:/Studied Programming Fundamentals/},
  {name:'Please Wait General',act:'See doctor',message:/Paid \$55\.00/},
]) {
  test(`The final half hour at ${name} leaves results open until exit and settles once`,{timeout:60_000},async()=>{
    const browser = await openBrowser();
    try {
      const page = await browser.newPage({ignoreHTTPSErrors:true,viewport:{width:1366,height:768}});
      await setup(page);
      const venue = await visit(page,'Campus & Civic',name,'Chauffeur');
      const hud = page.locator('.hud');
      await hud.getByText('<1h',{exact:true}).waitFor();
      assert.match(await page.locator('.map-clock-time progress').getAttribute('aria-valuetext'),/ 30m remaining$/);
      const prior = await page.evaluate(()=>window.endOfWeekCues);
      const priorPurchases = await page.evaluate(()=>window.purchaseCues);
      if (act === 'See doctor') assert.match(await button(venue,act).innerText(),/\$55\.00/);
      await button(venue,act).click();
      assert.equal(await page.getByRole('dialog',{name:/Review (study|service)/}).count(),0);
      await venue.getByText(message).first().waitFor();
      await hud.getByText('0h',{exact:true}).waitFor();
      if (act === 'See doctor') {
        await page.waitForFunction(previous=>window.purchaseCues === previous + 1,priorPurchases);
        await page.waitForFunction(previous=>window.endOfWeekCues === previous + 1,prior);
        const cash = await hud.getByText(/^\$[\d,.]+$/).innerText();
        await button(page,'Phone').click();
        await button(dialog(page,'Phone'),'Travel').click();
        const transport = dialog(page,'Travel');
        await transport.getByRole('combobox',{name:'Travel mode',exact:true}).selectOption('walk');
        await transport.getByText(/^Current mode Walk/).waitFor();
        await hud.getByText('0h',{exact:true}).waitFor();
        assert.equal(await hud.getByText(/^\$[\d,.]+$/).innerText(),cash);
        await button(transport,'Back to Phone').click();
        await button(dialog(page,'Phone'),'Close Phone').click();
        await venue.getByText(message).first().waitFor();
        assert.equal(await page.evaluate(()=>window.endOfWeekCues),prior + 1);
      } else await page.waitForFunction(previous=>window.endOfWeekCues === previous + 1,prior);
      assert(await venue.isVisible());
      assert(await button(venue,act).isDisabled());
      await button(venue,'Close venue').click();
      await page.getByText('Pass to QA Fresh Week',{exact:true}).waitFor();
      await page.waitForFunction(previous=>window.endOfWeekCues === previous + 1,prior);
      assert.equal(await hud.count(),0);
      await button(page,'Ready').click();
      await hud.getByText('60h',{exact:true}).waitFor();
      await button(page,'End Week').click();
      await page.getByRole('region',{name:'Start of week'}).getByRole('heading',{name:'Week 2 - QA Final Hour',exact:true}).waitFor();
      await button(page,'Ready').click();
      await closeWeeklyUpdates(page);
      await button(dialog(page,'CBC Town Edition'),'Close newspaper').click();
      await hud.getByText('Week 2',{exact:true}).waitFor();
      assert.equal(await page.evaluate(()=>window.endOfWeekCues),prior + 1);
    } finally {
      await browser.close();
    }
  });
}
