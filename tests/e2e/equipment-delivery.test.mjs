import assert from 'node:assert/strict';
import { test } from 'node:test';
import { openBrowser } from './browser.mjs';

const origin = process.env.FASTLANE_LAN_URL;
const options = { timeout: 90_000, skip: !origin && 'Set FASTLANE_LAN_URL to an isolated LAN authority' };
const button = (scope, name) => scope.getByRole('button',{name,exact:typeof name === 'string'});
const dialog = (page,name) => page.getByRole('dialog',{name,exact:true});
const ownerName = 'QA Equipment Cedar';
const peerName = 'QA Equipment Maple';
const smart = 'fewster-smart';
const flip = 'budget-cell-phone';
const ordinary = 'wally-mini-fridge';
const discount = 'dave-fridge';

async function see(scope,text) {
  await scope.getByText(text,{exact:typeof text === 'string'}).first().waitFor();
}

async function session(page) {
  const response = await page.request.get('/api/session');
  assert(response.ok());
  return (await response.json()).snapshot;
}

async function room(home, play) {
  const browser = await openBrowser();
  let host;
  try {
    const config = {baseURL:new URL(origin).origin,ignoreHTTPSErrors:true,viewport:{width:1366,height:768},reducedMotion:'reduce'};
    const [hostPage,owner,peer] = await Promise.all([1,2,3].map(()=>browser.newPage(config)));
    host = hostPage;
    for (const page of [host,owner,peer]) page.setDefaultTimeout(10_000);
    await host.goto('/');
    await host.getByRole('link',{name:'Play at the same time',exact:true}).click();
    await host.getByLabel('Player capacity').selectOption('2');
    await host.getByRole('combobox',{name:'Starting home',exact:true}).selectOption(home);
    await host.getByLabel('Starting cash ($)',{exact:true}).fill('5000');
    await host.getByLabel('Town seed',{exact:true}).fill('5');
    const created = host.waitForResponse(response=>new URL(response.url()).pathname === '/api/rooms');
    await button(host,'Create room').click();
    const {snapshot:{code}} = await (await created).json();
    for (const [page,name] of [[owner,ownerName],[peer,peerName]]) {
      await page.goto('/network');
      await page.getByLabel('Room code',{exact:true}).fill(code);
      await button(page,'Find room').click();
      await page.getByLabel('Player name',{exact:true}).fill(name);
      await button(page,'Join room').click();
      await see(page,'Waiting for host to start');
    }
    await button(host,'Start game').click();
    await Promise.all([owner,peer].map(page=>see(page.locator('.hud'),'Week 1')));
    await play({host,owner,peer});
  } finally {
    try {
      if (host) for (const name of [ownerName,peerName]) {
        const kick = button(host,`Kick player ${name}`);
        if (!await kick.isVisible()) continue;
        await kick.click();
        await button(host,'Confirm kick').click();
        await kick.waitFor({state:'hidden'});
      }
    } finally {
      await browser.close();
    }
  }
}

async function visit(page,district,name) {
  await page.getByRole('combobox',{name:'Map view',exact:true}).selectOption({label:district});
  await button(page,name).click();
  const travel = dialog(page,'Travel review');
  const venue = page.getByRole('region',{name:name+' venue',exact:true});
  await travel.or(venue).first().waitFor();
  if (await travel.isVisible()) await button(travel,'Confirm trip').click();
  await venue.waitFor();
  const greeting = button(venue,'Dismiss greeting');
  if (await greeting.isVisible()) await greeting.click();
  return venue;
}

async function buySmart(page) {
  const venue = await visit(page,'Retail Park','Best Buyish');
  await button(venue,'Phones').click();
  await button(venue.locator('.catalog'),/^Fewster Smart/).click();
  await button(venue,/^Buy Fewster Smart for /).click();
  await see(venue,/Bought Fewster Smart/);
  await button(venue,'Close venue').click();
  await venue.waitFor({state:'hidden'});
}

async function nextWeek(owner,peer,week) {
  await Promise.all([owner,peer].map(page=>button(page,'End Week').click()));
  await Promise.all([owner,peer].map(page=>see(page.locator('.hud'),`Week ${week}`)));
}

async function order(page,category,items) {
  await button(page,'Phone').click();
  await button(dialog(page,'Phone'),'Sherwood Prime').click();
  const shop = dialog(page,'Sherwood Prime');
  await shop.getByRole('combobox',{name:'Package category',exact:true}).selectOption({label:category});
  for (const item of items) {
    await shop.locator(`[data-delivery-picker="${item}"]`).click();
    await button(shop,'Place order').click();
    await button(dialog(page,'Review package order'),'Confirm package order').click();
    await shop.locator(`[data-delivery-picker="${item}"] [data-prime-pending="1"]`).waitFor();
  }
  await button(shop,'Back to Phone').click();
  await button(dialog(page,'Phone'),'Close Phone').click();
}

async function belongings(page,district,name,category) {
  for (const label of ['Dismiss delivery notice','Dismiss weekend','Dismiss hours notice','Dismiss personal updates']) {
    const notice = button(page,label);
    if (await notice.isVisible()) await notice.click();
  }
  const home = await visit(page,district,name);
  await button(home,'My Belongings').click();
  const items = page.getByRole('region',{name:'My Belongings',exact:true});
  await button(items,category).click();
  return items;
}

test('My Belongings activates a lower-tier physical spare and retires the old handset',options,async()=>{
  await room('gated',async({host,owner,peer})=>{
    await buySmart(owner);
    const prior = (await session(owner)).player.delivery.phone;
    await order(owner,'Phones',[flip,smart]);
    await nextWeek(owner,peer,2);
    const before = (await session(owner)).player;
    const [newFlip,newSmart] = before.delivery.sparePhones;
    assert.equal(new Set([prior.copy,newFlip.copy,newSmart.copy]).size,3);
    assert.deepEqual([newFlip.paidPrice,newSmart.paidPrice],[9600,38400]);
    assert.deepEqual([newFlip.dueWeek,newFlip.batteryDueWeek],[null,null]);
    const items = await belongings(owner,'Campus & Civic','Gated Community Apartments','Phone');
    await items.locator(`[data-owned="phone-${newSmart.copy}"]`).click();
    assert(await button(items,'Activate spare phone').isDisabled());
    await see(items,'This model is already in use.');
    await items.locator(`[data-owned="phone-${newFlip.copy}"]`).click();
    await button(items,'Activate spare phone').click();
    const review = dialog(owner,'Review phone activation');
    await see(review,'Fewster Flip Lite');
    await button(review,'Activate phone').click();
    await see(items,/Activated as your current phone/);
    await see(items.locator('[data-owned="phone-active"]'),'Fewster Flip Lite');
    const after = (await session(owner)).player;
    assert.deepEqual([after.delivery.phone.copy,after.delivery.phone.paidPrice,after.delivery.phone.active,
      after.delivery.phone.dueWeek,after.delivery.phone.batteryDueWeek],[newFlip.copy,9600,true,prior.dueWeek,5]);
    assert.deepEqual(after.delivery.sparePhones.map(phone=>phone.copy),[newSmart.copy]);
    assert.equal(after.cash,before.cash);
    assert.equal((await session(peer)).player.delivery.sparePhones.length,0);
    assert.doesNotMatch(JSON.stringify(await session(host)),/paidPrice|batteryDueWeek|sparePhones/);
  });
});

test('two damaged fridges retain the market-locked repair rates and installed capacity after LAN reload',options,async()=>{
  await room('slum',async({host,owner,peer})=>{
    await buySmart(owner);
    await nextWeek(owner,peer,2);
    await order(owner,'Appliances',[ordinary,discount]);
    await nextWeek(owner,peer,3);
    const delivery = (await session(owner)).player;
    const copies = Object.fromEntries(delivery.food.appliances.map(copy=>[copy.item.id,copy]));
    assert.deepEqual([copies[ordinary].condition,copies[ordinary].repairCost,copies[ordinary].paidPrice],['damaged',1382,11400]);
    assert.deepEqual([copies[discount].condition,copies[discount].repairCost,copies[discount].paidPrice],['damaged',2910,14400]);
    assert.equal(delivery.food.coldCapacity,2);
    const items = await belongings(owner,'West End','Slum Lord Apartments','Appliances');
    const row = (scope,item)=>scope.locator(`[data-owned="appliance-${copies[item].id}"]`);
    const review = dialog(owner,'Review repair');
    await row(items,ordinary).click();
    await button(items,'Repair').click();
    await see(review,'Repair for $13.82.');
    await button(review,'Cancel').click();
    assert.deepEqual((await session(owner)).player.food.appliances,delivery.food.appliances);
    assert.equal((await session(owner)).player.cash,delivery.cash);
    await row(items,discount).click();
    await button(items,'Repair').click();
    await see(review,'Repair for $29.10.');
    await button(review,'Confirm repair').click();
    await see(row(items,discount),'Installed · Capacity for 8 meals');
    const repaired = (await session(owner)).player;
    assert.equal(repaired.cash,delivery.cash-2910);
    assert.equal(repaired.food.coldCapacity,8);
    assert.equal(repaired.minutes,delivery.minutes);
    assert.equal(repaired.scores.details.belongings,delivery.scores.details.belongings+6000);
    assert.equal(repaired.scores.details.netWorth,delivery.scores.details.netWorth+3090);

    await owner.reload();
    await see(owner.locator('.hud'),'Week 3');
    const restored = await belongings(owner,'West End','Slum Lord Apartments','Appliances');
    await see(row(restored,discount),'Installed · Capacity for 8 meals');
    await row(restored,ordinary).click();
    await see(restored,'Repair quote $13.82');
    const reloaded = (await session(owner)).player;
    assert.deepEqual(reloaded.food,repaired.food);
    assert.deepEqual(reloaded.scores.details,repaired.scores.details);
    assert.equal((await session(peer)).player.food.coldCapacity,2);
    assert.doesNotMatch(JSON.stringify(await session(host)),/repairCost|coldCapacity|dave-fridge/);
  });
});
