import assert from 'node:assert/strict';
import {readFile} from 'node:fs/promises';
import test from 'node:test';
import {openBrowser} from './browser.mjs';

const entry = process.env.FASTLANE_WEB_URL ?? 'http://127.0.0.1:5173/';
const button = (scope,name)=>scope.getByRole('button',{name,exact:true});
const venues = [
  ['Main Street','Corner Stop Convenience','corner-stop-employee-layer','corner-stop-employee-talking'],
  ['West End','Dollarish','dollarish-cashier','dollarish-cashier-talking'],
  ['Main Street','Poutine Palace','poutine-palace-employee-layer','poutine-palace-employee-talking'],
];

async function choose(page,name,label) {
  if (await button(page,name).isVisible()) {
    await button(page,name).tap();
    await button(page.getByRole('dialog',{name,exact:true}),label).tap();
  } else await page.getByRole('combobox',{name,exact:true}).selectOption({label});
}

async function visit(page,district,name) {
  await choose(page,'Map view',district);
  await button(page,name).click();
  const destination = page.getByRole('region',{name:`${name} venue`,exact:true});
  const review = page.getByRole('dialog',{name:'Travel review',exact:true});
  await destination.or(review).first().waitFor();
  if (await review.isVisible()) await button(review,'Confirm trip').click();
  await destination.waitFor();
  return destination;
}

async function frozenImage(page,image,file) {
  const url = new URL(await image.getAttribute('src'),page.url());
  const reference = new URL(`../../reference/v1/location-art/${file}.png`,import.meta.url);
  let pixels;
  if (url.protocol==='data:') {
    assert.match(url.href,/^data:image\/png;base64,/);
    pixels = Buffer.from(url.href.split(',')[1],'base64');
  } else {
    const reply = await page.request.get(url.href);
    assert(reply.ok(),url.href);
    pixels = await reply.body();
  }
  assert.deepEqual(pixels,await readFile(reference));
}

test('venue speech stays above a scrolling catalog and can be dismissed',{timeout:30_000},async()=>{
  const browser = await openBrowser({confirmTravelDestination:false});
  try {
    for (const viewport of [{width:1366,height:768},{width:390,height:560}]) {
      const page = await browser.newPage({viewport,reducedMotion:'reduce'});
      await page.goto(entry);
      for (const label of ['Play on one screen','Start game','Ready']) await button(page,label).click();
      const office = await visit(page,'South End','Employment Office');
      const catalog = office.getByRole('region',{name:'Catalog and services'});
      assert(await catalog.evaluate(list=>{
        list.scrollTop = 160;
        return list.scrollTop > 0;
      }));
      const greeting = office.locator('.greeting');
      const aboveControls = await greeting.evaluate(bubble=>{
        const message = bubble.getBoundingClientRect();
        // The phone places office filters above the catalog, level with the clerk.
        const list = bubble.closest('.venue').querySelector(innerWidth < 500 ? '.rail' : '.catalog').getBoundingClientRect();
        const left = Math.max(message.left,list.left);
        const right = Math.min(message.right,list.right);
        const top = Math.max(message.top,list.top);
        const bottom = Math.min(message.bottom,list.bottom);
        return left < right && top < bottom && bubble.contains(document.elementFromPoint((left+right)/2,(top+bottom)/2));
      });
      assert(aboveControls,`The greeting should paint over the office controls at ${viewport.width}px`);
      await button(office,'Dismiss greeting').click();
      await greeting.waitFor({state:'hidden'});
      assert(await catalog.evaluate(list=>list.scrollTop > 0));
      await page.close();
    }
  } finally {
    await browser.close();
  }
});

test('frozen clerk mouth frames stay in register on desktop and touch and stop after dismissal or reduced motion',{
  timeout:75_000,
},async()=>{
  const browser = await openBrowser();
  try {
    for (const dimensions of [{width:1366,height:768},{width:390,height:844}]) {
      const page = await browser.newPage({viewport:dimensions,hasTouch:dimensions.width<500,ignoreHTTPSErrors:true,reducedMotion:'no-preference'});
      page.setDefaultTimeout(8_000);
      await page.goto(entry);
      await button(page,'Play on one screen').click();
      await choose(page,'Players','1');
      await button(page,'Start game').click();
      await button(page,'Ready').click();
      for (const [district,name,rest,speech] of venues) {
        const venue = await visit(page,district,name);
        const portrait = venue.locator('[data-employee-portrait]');
        const mouth = venue.locator('[data-employee-mouth]');
        const greeting = button(venue,'Dismiss greeting');
        await greeting.waitFor();
        const registration = await mouth.evaluate(async node=>{
          const base = node.parentElement.querySelector('[data-employee-portrait]');
          const animation = node.getAnimations()[0];
          animation.pause();
          await animation.ready;
          animation.currentTime = 0;
          const resting = getComputedStyle(node).opacity;
          animation.currentTime = 200;
          const speaking = getComputedStyle(node).opacity;
          await Promise.all([node.decode(),base.decode()]);
          const [a,b] = [node,base].map(img=>img.getBoundingClientRect().toJSON());
          return {resting,speaking,matchingBox:JSON.stringify(a)===JSON.stringify(b),
            matchingCanvas:node.naturalWidth===base.naturalWidth && node.naturalHeight===base.naturalHeight};
        });
        assert.deepEqual(registration,{resting:'0',speaking:'1',matchingBox:true,matchingCanvas:true},name);
        await Promise.all([frozenImage(page,portrait,rest),frozenImage(page,mouth,speech)]);
        if (name==='Poutine Palace') await greeting.waitFor({state:'hidden'});
        else await greeting.click();
        await mouth.waitFor({state:'hidden'});
        await button(venue,'Close venue').click();
      }
      await page.emulateMedia({reducedMotion:'reduce'});
      const quiet = await visit(page,venues[2][0],venues[2][1]);
      await button(quiet,'Dismiss greeting').waitFor();
      assert(await quiet.locator('[data-employee-mouth]').isHidden());
      await page.close();
    }
  } finally {
    await browser.close();
  }
});
