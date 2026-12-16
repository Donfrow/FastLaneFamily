import assert from 'node:assert/strict';
import test from 'node:test';
import {openBrowser} from './browser.mjs';

const localEntry = process.env.FASTLANE_WEB_URL ?? 'http://127.0.0.1:5173/';
const lanEntry = process.env.FASTLANE_LAN_URL;
const button = (scope,name)=>scope.getByRole('button',{name,exact:true});
const dialog = (page,name)=>page.getByRole('dialog',{name,exact:true});
const first = 'Parity Cedar';
const second = 'Parity Maple';

async function readStats(page) {
  const text = (await page.locator('.hud .stats').innerText()).replace(/\s+/g,' ');
  return text.match(/Cash \$[\d.]+ Hours .*? Meals this week \d\/\d/)?.[0] ?? assert.fail(text);
}

async function visit(page,district,name) {
  await page.getByRole('combobox',{name:'Map view',exact:true}).selectOption({label:district});
  await button(page,name).click();
  const review = dialog(page,'Travel review');
  await review.getByRole('radio',{name:'Rideshare',exact:true}).check();
  await button(review,'Confirm trip').click();
  const venue = page.getByRole('region',{name:`${name} venue`,exact:true});
  await venue.waitFor();
  const greeting = button(venue,'Dismiss greeting');
  if (await greeting.isVisible()) await greeting.click();
  return venue;
}

async function play(page) {
  const opening = await readStats(page);
  const diner = await visit(page,'Main Street','Poutine Palace');
  await diner.locator('[data-item="garden-poutine"]').click();
  await button(diner,'Buy Garden Salad Poutine for $19.00').click();
  await diner.locator('.purchase').getByText(/Garden Salad Poutine/).waitFor();
  const bought = await readStats(page);
  await button(diner,'Work shift').click();
  await diner.getByText(/earned \$90\.00/i).first().waitFor();
  const worked = await readStats(page);
  await button(diner,'Close venue').click();
  await diner.waitFor({state:'hidden'});
  const campus = await visit(page,'Campus & Civic','Bovine University');
  const course = 'Programming Fundamentals';
  await button(campus.locator('.course-list'),course).click();
  await button(campus,`Study ${course}`).click();
  const study = dialog(page,'Review study');
  await button(study,'Confirm study').click();
  await study.waitFor({state:'hidden'});
  const learned = await readStats(page);
  await button(campus,'Close venue').click();
  await campus.waitFor({state:'hidden'});
  await button(page,'End Week').click();
  return {opening,bought,worked,learned};
}

async function readRecap(page) {
  await button(page,'Phone').click();
  await button(dialog(page,'Phone'),'Previous Week Recap').click();
  const recap = await dialog(page,'Previous Week Recap').locator('dl').innerText();
  assert.match(recap,/Programming Fundamentals/);
  assert.match(recap,/\$60\.00/);
  assert.match(recap,/\$90\.00/);
  assert.match(recap,/\$19\.00/);
  return recap;
}

test('seed 42 local and simultaneous LAN commit the same meal, job, course and private recap',{
  timeout:100_000,skip:!lanEntry && 'Set FASTLANE_LAN_URL to the LAN entry',
},async()=>{
  const browser = await openBrowser();
  let host;
  try {
    const options = {ignoreHTTPSErrors:true,viewport:{width:1366,height:768},reducedMotion:'reduce'};
    const [local,lan,peer] = await Promise.all([browser.newPage(options),browser.newPage(options),browser.newPage(options)]);
    host = await browser.newPage(options);
    for (const page of [local,lan,peer,host]) page.setDefaultTimeout(10_000);
    await local.goto(localEntry);
    await button(local,'Play on one screen').click();
    await local.getByLabel('Player 1',{exact:true}).fill(first);
    await local.getByLabel('Player 2',{exact:true}).fill(second);
    await button(local,'Start game').click();
    await button(local,'Ready').click();
    await host.goto(lanEntry);
    await host.getByRole('link',{name:'Play at the same time',exact:true}).click();
    await host.getByLabel('Player capacity').selectOption('2');
    const created = host.waitForResponse(reply=>new URL(reply.url()).pathname==='/api/rooms');
    await button(host,'Create room').click();
    const code = (await (await created).json()).snapshot.code;
    for (const [page,name] of [[lan,first],[peer,second]]) {
      await page.goto(new URL('/network',lanEntry).href);
      await page.getByLabel('Room code',{exact:true}).fill(code);
      await button(page,'Find room').click();
      await page.getByLabel('Player name',{exact:true}).fill(name);
      await button(page,'Join room').click();
      await page.getByText('Waiting for host to start',{exact:true}).waitFor();
    }
    await button(host,'Start game').click();
    await button(lan,'End Week').waitFor();
    const [localState,lanState] = await Promise.all([play(local),play(lan)]);
    assert.deepEqual(lanState,localState);
    await button(local,'Ready').click();
    await Promise.all([button(local,'End Week').click(),button(peer,'End Week').click()]);
    await button(local,'Ready').click();
    await lan.locator('.hud').getByText('Week 2',{exact:true}).waitFor();
    const [localRecap,lanRecap] = await Promise.all([readRecap(local),readRecap(lan)]);
    assert.equal(lanRecap,localRecap);
  } finally {
    try {
      if (host) {
        for (const name of [second,first]) {
          const remove = button(host,`Kick player ${name}`);
          if (await remove.isVisible()) {
            await remove.click();
            await button(host,'Confirm kick').click();
          }
        }
      }
    } finally {
      await browser.close();
    }
  }
});
