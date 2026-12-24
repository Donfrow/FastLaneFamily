import assert from 'node:assert/strict';
import test from 'node:test';
import {openBrowser,localTurnNotice} from './browser.mjs';

const entry = process.env.FASTLANE_WEB_URL ?? process.env.FASTLANE_LAN_URL ?? 'http://127.0.0.1:5173/';
const button = (page,name)=>page.getByRole('button',{name,exact:true});

test('V2.4 weekly controls, office raises and blind applications across a handoff',{timeout:65000},async()=>{
  const browser = await openBrowser({confirmTravelDestination:false});
  try {
    const page = await browser.newPage({viewport:{width:390,height:844},hasTouch:true,isMobile:true,reducedMotion:'reduce'});
    page.setDefaultTimeout(7000);
    await page.goto(entry);
    const tap = name=>button(page,name).tap();
    await tap('Play on one screen');
    await page.locator('[name=openingProfile]').selectOption('guided',{force:true});
    await page.getByLabel('Player 2',{exact:true}).fill('Maple');
    await tap('Start game');
    await tap('Ready');
    const dismiss = async()=>{
      const greeting = button(page,'Dismiss greeting');
      if (await greeting.isVisible()) await greeting.tap();
    };
    for (const [where,action,label] of [['Go Home','relax-for-week','Relax for the rest of the week'],['Go to Work','work-for-week','Work for week']]) {
      await tap(where);
      const control = page.locator('[data-action="'+action+'"]');
      await control.waitFor();
      if (where === 'Go Home') assert.equal(await page.locator('.venue .greeting').count(),0);
      else await dismiss();
      assert.equal(await control.getAttribute('aria-label'),label);
      assert.equal(await control.innerText(),'');
      assert(await control.locator('svg').isVisible());
      assert(await control.evaluate(el=>{
        const single = el.previousElementSibling.getBoundingClientRect();
        const week = el.getBoundingClientRect();
        return week.width >= 44 && week.height >= 44 && week.left > single.right && Math.abs(week.top-single.top)<1;
      }));
      await control.tap({trial:true});
      await tap('Close venue');
    }
    const jobs = page.locator('.office-job-apply');
    const stock = page.locator('[data-apply="dollar:stock"]');
    const feedback = page.locator('[data-venue-feedback]');
    for (const first of [true,false]) {
      await tap('Go to Employment Office');
      await jobs.first().waitFor();
      await dismiss();
      assert((await jobs.count())>10);
      assert.equal(await page.locator('.office-job-apply:disabled').count(),0);
      assert.equal(await jobs.filter({hasText:'Ask for Raise'}).count(),1);
      assert.equal(await stock.innerText(),'Apply');
      assert.doesNotMatch(await page.locator('.office-job-list').innerText(),/no opening|unavailable|occupied/i);
      if (first) {
        await page.locator('[data-apply="poutine:crew"]').tap();
        assert.match(await feedback.innerText(),/No raise today/);
        await feedback.locator('.close').tap();
        const search = page.locator('[name=office-employer]');
        await search.fill('Dollarish');
        const raise = page.locator('.office-record [data-apply="poutine:crew"]');
        await raise.tap();
        assert.match(await feedback.innerText(),/No raise today/);
        await feedback.locator('.close').tap();
        assert(await raise.isEnabled());
        await search.fill('');
      }
      await stock.tap();
      assert.match(await feedback.innerText(),first ? /got the job/ : /no longer available/);
      await feedback.locator('.close').tap();
      if (first) {
        assert.equal(await stock.innerText(),'Ask for Raise');
        await tap('Close venue');
        await tap('End Week');
        await localTurnNotice(page,'Maple').waitFor();
        assert.equal(await jobs.count(),0);
        assert.equal(await feedback.count(),0);
        await tap('Ready');
      }
    }
  } finally { await browser.close(); }
});
