import assert from 'node:assert/strict';
import test from 'node:test';
import {openBrowser} from './browser.mjs';

const localEntry = process.env.FASTLANE_WEB_URL ?? 'http://127.0.0.1:5173/';
const lanEntry = process.env.FASTLANE_LAN_URL;
const button = (scope,name)=>scope.getByRole('button',{name,exact:true});
const dialog = (page,name)=>page.getByRole('dialog',{name,exact:true});
const options = {ignoreHTTPSErrors:true,viewport:{width:1366,height:768},reducedMotion:'reduce'};

async function tabTo(page,target) {
  await target.waitFor();
  for (let step=0;step<170;step++) {
    if (await target.evaluate(element=>document.activeElement===element)) return;
    await page.keyboard.press('Tab');
  }
  assert.fail(`Keyboard traversal did not reach ${await target.innerText()}`);
}

async function activate(page,target) {
  await tabTo(page,target);
  await page.keyboard.press('Enter');
}

async function visit(page,name) {
  const target = button(page,name);
  await activate(page,target);
  const travel = dialog(page,'Travel review');
  await travel.waitFor();
  await page.keyboard.press('Escape');
  await travel.waitFor({state:'hidden'});
  assert(await target.evaluate(element=>element===document.activeElement));
  await page.keyboard.press('Enter');
  await activate(page,button(travel,'Confirm trip'));
  const venue = page.getByRole('region',{name:`${name} venue`,exact:true});
  await venue.waitFor();
  return venue;
}

async function reviewAndCommit(page,opening,reviewTitle,confirm) {
  await activate(page,opening);
  const review = dialog(page,reviewTitle);
  await review.waitFor();
  assert(await button(review,'Cancel').evaluate(element=>element===document.activeElement));
  await page.keyboard.press('Escape');
  await review.waitFor({state:'hidden'});
  assert(await opening.evaluate(element=>element===document.activeElement));
  await page.keyboard.press('Enter');
  await activate(page,button(review,confirm));
  await review.waitFor({state:'hidden'});
}

test('keyboard-only local play buys a meal and studies a course with a focus return for each canceled review',{
  timeout:60_000,
},async()=>{
  const browser = await openBrowser();
  try {
    const page = await browser.newPage(options);
    page.setDefaultTimeout(8_000);
    await page.goto(localEntry);
    await activate(page,button(page,'Play on one screen'));
    await activate(page,button(page,'Start game'));
    await activate(page,button(page,'Ready'));
    const diner = await visit(page,'Poutine Palace');
    await activate(page,diner.locator('[data-item="garden-poutine"]'));
    await activate(page,button(diner,'Buy Garden Salad Poutine for $19.00'));
    assert.equal(await page.getByRole('dialog',{name:'Review purchase'}).count(),0);
    await diner.locator('.purchase').getByText(/Garden Salad Poutine/).waitFor();
    await activate(page,button(diner,'Close venue'));
    const camera = page.getByRole('combobox',{name:'Map view',exact:true});
    await tabTo(page,camera);
    await page.keyboard.press('Home');
    await page.keyboard.press('Enter');
    const campus = await visit(page,'Bovine University');
    const course = 'Programming Fundamentals';
    await activate(page,button(campus.locator('.course-list'),course));
    await reviewAndCommit(page,button(campus,`Study ${course}`),'Review study','Confirm study');
    await campus.getByText('1/3',{exact:true}).first().waitFor();
    await activate(page,button(campus,'Close venue'));
    await activate(page,button(page,'End Week'));
    assert(await button(page,'Ready').evaluate(element=>element===document.activeElement));
  } finally {
    await browser.close();
  }
});

test('alternating LAN creator can cancel and confirm moderation by keyboard during the peer’s turn',{
  timeout:55_000,skip:!lanEntry && 'Set FASTLANE_LAN_URL to the running game',
},async()=>{
  const browser = await openBrowser();
  try {
    const [creator,peer] = await Promise.all([browser.newPage(options),browser.newPage(options)]);
    for (const page of [creator,peer]) page.setDefaultTimeout(8_000);
    await creator.goto(lanEntry);
    await activate(creator,creator.getByRole('link',{name:'Take turns on two browsers',exact:true}));
    const name = creator.getByLabel('Player name',{exact:true});
    await tabTo(creator,name);
    await creator.keyboard.type('Keyboard Cedar');
    const created = creator.waitForResponse(reply=>new URL(reply.url()).pathname==='/api/rooms');
    await activate(creator,button(creator,'Create room'));
    const {code} = (await (await created).json()).snapshot;
    await peer.goto(new URL('/lan',lanEntry).href);
    await tabTo(peer,peer.getByLabel('Room code',{exact:true}));
    await peer.keyboard.type(code);
    await activate(peer,button(peer,'Find room'));
    await tabTo(peer,peer.getByLabel('Player name',{exact:true}));
    await peer.keyboard.type('Keyboard Maple');
    await activate(peer,button(peer,'Join room'));
    await activate(creator,button(creator,'Start game'));
    await activate(creator,button(creator,'End Week'));
    await peer.getByText('Your turn',{exact:true}).waitFor();
    await activate(creator,button(creator,'Room controls'));
    const controls = dialog(creator,'Room controls');
    await activate(creator,button(controls,'Kick player Keyboard Maple'));
    await activate(creator,button(dialog(creator,'Kick player'),'Cancel'));
    assert(await peer.getByText('Your turn',{exact:true}).isVisible());
    await activate(creator,button(controls,'Kick player Keyboard Maple'));
    await activate(creator,button(creator,'Confirm kick'));
    await peer.getByText('You were removed by the host.',{exact:true}).waitFor();
  } finally {
    await browser.close();
  }
});

test('the dedicated host can close its room with keyboard-only moderation',{
  timeout:35_000,skip:!lanEntry && 'Set FASTLANE_LAN_URL to the running game',
},async()=>{
  const browser = await openBrowser();
  try {
    const [host,guest] = await Promise.all([browser.newPage(options),browser.newPage(options)]);
    for (const page of [host,guest]) page.setDefaultTimeout(8_000);
    await host.goto(lanEntry);
    await activate(host,host.getByRole('link',{name:'Play at the same time',exact:true}));
    const capacity = host.getByLabel('Player capacity');
    await tabTo(host,capacity);
    await host.keyboard.press('Home');
    await host.keyboard.press('Enter');
    const created = host.waitForResponse(reply=>new URL(reply.url()).pathname==='/api/rooms');
    await activate(host,button(host,'Create room'));
    const {code} = (await (await created).json()).snapshot;
    await guest.goto(new URL('/lan',lanEntry).href);
    await tabTo(guest,guest.getByLabel('Room code',{exact:true}));
    await guest.keyboard.type(code);
    await activate(guest,button(guest,'Find room'));
    await tabTo(guest,guest.getByLabel('Player name',{exact:true}));
    await guest.keyboard.type('Keyboard Guest');
    await activate(guest,button(guest,'Join room'));
    await activate(host,button(host,'Start game'));
    await button(guest,'End Week').waitFor();
    await activate(host,button(host,'Kick player Keyboard Guest'));
    await activate(host,button(host,'Confirm kick'));
    await host.getByText(/Room closed/).first().waitFor();
    assert(await host.locator('.host-world .map-frame').isVisible());
  } finally {
    await browser.close();
  }
});
