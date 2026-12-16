import assert from 'node:assert/strict';
import {test} from 'node:test';
import {openBrowser} from './browser.mjs';

const entry = process.env.FASTLANE_LAN_URL;
const button = (scope,name)=>scope.getByRole('button',{name,exact:true});
const dialog = (page,name)=>page.getByRole('dialog',{name,exact:true});
const amount = cents=>`$${(cents/100).toFixed(2)}`;

async function session(page) {
  const response = await page.request.get('/api/session');
  assert(response.ok());
  return (await response.json()).snapshot;
}

async function play(name,run,companion) {
  const browser = await openBrowser();
  let host;
  try {
    const baseURL = new URL(entry).origin;
    const options = {baseURL,viewport:{width:1366,height:768},reducedMotion:'reduce',ignoreHTTPSErrors:true};
    host = await browser.newPage(options);
    const page = await browser.newPage(options);
    for (const tab of [host,page]) tab.setDefaultTimeout(9000);
    await host.goto('/');
    await host.getByRole('link',{name:'Play at the same time',exact:true}).click();
    await host.getByLabel('Player capacity').selectOption(companion ? '2' : '1');
    await host.getByLabel('Town seed',{exact:true}).fill('16');
    const created = host.waitForResponse(response=>new URL(response.url()).pathname === '/api/rooms');
    await button(host,'Create room').click();
    const {snapshot:{code}} = await (await created).json();
    async function join(controller,nickname) {
      await controller.goto('/network');
      await controller.getByLabel('Room code',{exact:true}).fill(code);
      await button(controller,'Find room').click();
      await controller.getByLabel('Player name',{exact:true}).fill(nickname);
      await button(controller,'Join room').click();
      await controller.getByText('Waiting for host to start',{exact:true}).waitFor();
    }
    await join(page,name);
    const peer = companion ? await browser.newPage(options) : undefined;
    if (peer) await join(peer,companion);
    await button(host,'Start game').click();
    await button(page,'End Week').waitFor();
    await run(page,baseURL,peer);
  } finally {
    try {
      for (const player of [name,companion].filter(Boolean)) {
        const kick = host && button(host,`Kick player ${player}`);
        if (kick && await kick.isVisible()) {
          await kick.click();
          await button(host,'Confirm kick').click();
          await kick.waitFor({state:'hidden'});
        }
      }
    } finally { await browser.close(); }
  }
}

async function visit(page,district,name) {
  const close = button(page,'Close venue');
  if (await close.isVisible()) await close.click();
  await page.getByRole('combobox',{name:'Map view'}).selectOption({label:district});
  await button(page,name).click();
  const venue = page.getByRole('region',{name:`${name} venue`,exact:true});
  const review = dialog(page,'Travel review');
  await venue.or(review).first().waitFor();
  if (await review.isVisible()) {
    await review.getByRole('radio',{name:'Walk',exact:true}).check();
    await button(review,'Confirm trip').click();
  }
  await venue.waitFor();
  const greeting = button(venue,'Dismiss greeting');
  if (await greeting.isVisible()) await greeting.click();
  return venue;
}

function reply(page,type) {
  return page.waitForResponse(response=>new URL(response.url()).pathname === '/api/action' &&
    response.request().postDataJSON().command?.type === type);
}

async function buy(page,shop,{category,id,name,expected}) {
  await button(shop,category).click();
  const row = shop.locator(`[data-item="${id}"]`);
  await row.click();
  const buy = button(shop,`Buy ${name} for ${amount(expected)}`);
  assert.equal(await buy.innerText(),amount(expected));
  const before = (await session(page)).player.cash;
  const pending = reply(page,'buy');
  await buy.click();
  const response = await pending;
  const {receipt,snapshot} = await response.json();
  assert(receipt.ok,receipt.message);
  assert.equal(receipt.amount,expected);
  assert.equal(snapshot.player.cash,before-expected);
  await shop.locator('.purchase').getByText(amount(expected),{exact:false}).first().waitFor();
}

test('market markdown rounds to the posted cent while the fixed lottery price holds',{
  timeout:50_000,skip:!entry && 'Set FASTLANE_LAN_URL',
},()=>play('QA Exact Markdown',async page=>{
  await button(page,'End Week').click();
  await page.locator('.hud').getByText('Week 2',{exact:true}).waitFor();
  const corner = await visit(page,'Main Street','Corner Stop Convenience');
  const before = await session(page);
  assert.equal(before.game.town.marketPercent,-6);
  await buy(page,corner,{category:'Pantry',id:'corner-oats',name:'Soggy Oats Cup',expected:658});
  await buy(page,corner,{category:'Entertainment',id:'scratch-ticket',name:'Scratch & Sigh Lotto Pack',expected:10000});
}));

test('pawn redemption accepts the exact cent and preserves a second collateral ticket',{
  timeout:75_000,skip:!entry && 'Set FASTLANE_LAN_URL',
},()=>play('QA Exact Pawn',async (page,baseURL)=>{
  const name = 'WallyCool Barely Cool Mini Fridge';
  const wally = await visit(page,'Retail Park','Wallymart');
  for (let count=0;count<2;count++) await buy(page,wally,{category:'Appliances',id:'wally-mini-fridge',name,expected:9500});
  const exchange = await visit(page,'West End','Pawn Again');
  for (let count=0;count<2;count++) {
    await button(exchange,'Pawn').click();
    const key = await exchange.locator('[data-pawn-key^="copy-"]').filter({hasText:name}).first().getAttribute('data-pawn-key');
    await exchange.locator(`[data-pawn-offer="${key}"]`).click();
    const pending = reply(page,'pawnAppliance');
    await button(exchange.getByRole('region',{name:'Review pawn',exact:true}),'Confirm pawn').click();
    const {receipt} = await (await pending).json();
    assert(receipt.ok,receipt.message);
  }
  const bank = await visit(page,'Main Street','Trusty Dollars Bank');
  await button(bank,'Savings').click();
  async function transfer(label,cents) {
    await bank.getByLabel('Amount ($)',{exact:true}).fill((cents/100).toFixed(2));
    await button(bank,label).click();
    const lower = label.toLowerCase();
    const review = dialog(page,lower === 'withdraw' ? 'Review withdrawal' : 'Review deposit');
    await button(review,lower === 'withdraw' ? 'Confirm withdrawal' : 'Confirm deposit').click();
    await review.waitFor({state:'hidden'});
  }
  const prior = (await session(page)).player.cash;
  await transfer('Deposit',prior-3324);
  assert.equal((await session(page)).player.cash,3324);
  await visit(page,'West End','Pawn Again');
  await button(exchange,'Redeem').click();
  const tickets = exchange.locator('[data-pawn-key^="ticket-"]');
  const firstRedemption = exchange.locator('[data-pawn-offer^="ticket-"]').first();
  assert.equal(await tickets.count(),2);
  assert(await firstRedemption.isDisabled());

  await visit(page,'Main Street','Trusty Dollars Bank');
  await button(bank,'Savings').click();
  await transfer('Withdraw',1);
  await visit(page,'West End','Pawn Again');
  await button(exchange,'Redeem').click();
  const other = await tickets.nth(1).getAttribute('data-pawn-key');
  assert(await firstRedemption.isEnabled());
  const pending = reply(page,'redeemPawn');
  await firstRedemption.click();
  const response = await pending;
  const {receipt,snapshot} = await response.json();
  assert(receipt.ok,receipt.message);
  assert.equal(snapshot.player.cash,0);
  assert.equal(snapshot.player.pawn.tickets.length,1);
  assert.equal(`ticket-${snapshot.player.pawn.tickets[0].id}`,other);
  const duplicate = await page.request.post('/api/action',{headers:{Origin:baseURL},data:response.request().postDataJSON()});
  assert.deepEqual((await duplicate.json()).receipt,receipt);
  assert.equal((await session(page)).player.cash,0);
}));

test('a discounted lease keeps its signed rent and applies the advance only once at the move',{
  timeout:65_000,skip:!entry && 'Set FASTLANE_LAN_URL',
},()=>play('QA Exact Rent',async page=>{
  async function advance(week) {
    await button(page,'End Week').click();
    await page.locator('.hud').getByText(`Week ${week}`,{exact:true}).waitFor();
  }
  await advance(2);
  const home = await visit(page,'West End','Slum Lord Apartments');
  const old = (await session(page)).player;
  assert.equal(old.housing.rent,112000);
  await button(home,'Pay Rent').click();
  await button(home.getByRole('complementary',{name:'Pay Rent',exact:true}),'Pay rent in advance').click();
  const prepay = dialog(page,'Review advance rent');
  await prepay.getByText('$1120.00',{exact:true}).first().waitFor();
  await button(prepay,'Cancel').click();

  const visitor = await visit(page,'Campus & Civic','Gated Community Apartments');
  const preLease = (await session(page)).player;
  assert.equal(preLease.housing.leaseOffer.rent,122200);
  await button(visitor,'Rental terms').click();
  const lease = visitor.getByRole('complementary',{name:'Rental terms'});
  await lease.getByText('Due now',{exact:true}).locator('xpath=following-sibling::dd[1]').getByText('$1222.00',{exact:true}).waitFor();
  const submitted = reply(page,'scheduleLease');
  await button(visitor,'Rent Unit').click();
  const committed = await (await submitted).json();
  assert(committed.receipt.ok,committed.receipt.message);
  assert.equal(committed.snapshot.player.cash,preLease.cash-122200);
  assert.equal(committed.snapshot.player.home,'slum');
  assert.equal(committed.snapshot.player.housing.move.rent,122200);
  assert.equal(committed.snapshot.player.housing.move.moveWeek,4);

  await advance(3);
  const beforeMove = (await session(page)).player;
  assert.equal(beforeMove.home,'slum');
  await advance(4);
  const afterMove = (await session(page)).player;
  assert.equal(afterMove.home,'gated');
  assert.equal(afterMove.housing.rent,122200);
  assert.equal(afterMove.housing.dueWeek,8);
  assert.equal(afterMove.cash,beforeMove.cash-(afterMove.weekend?.charge ?? 0));
  assert.equal(afterMove.ledger.housing?.leasePaid ?? 0,0);
  const oldApartment = await visit(page,'West End','Slum Lord Apartments');
  assert.equal(await button(oldApartment,'My Belongings').count(),0);
  assert.equal((await session(page)).player.housing.leaseOffer.rent,112000);
}));

test('selling a specific spare preserves the installed copy and gives a separate buyer the shared listing',{
  timeout:75_000,skip:!entry && 'Set FASTLANE_LAN_URL',
},()=>play('QA Spare Seller',async (seller,baseURL,buyer)=>{
  const name = 'WallyCool Barely Cool Mini Fridge';
  const item = 'wally-mini-fridge';
  const wally = await visit(seller,'Retail Park','Wallymart');
  for (let count=0;count<2;count++) await buy(seller,wally,{category:'Appliances',id:item,name,expected:9500});
  const pawn = await visit(seller,'West End','Pawn Again');
  const owner = (await session(seller)).player;
  const spare = owner.pawn.owned.find(copy=>copy.item.id === item && !copy.installed);
  const installed = owner.pawn.owned.find(copy=>copy.item.id === item && copy.installed);
  assert(spare && installed && spare.id!==installed.id);
  await button(pawn,'Sell').click();
  const sellSpare = pawn.locator(`[data-pawn-offer="copy-${spare.id}"]`);
  await sellSpare.click();
  const review = pawn.getByRole('region',{name:'Review sale',exact:true});
  await review.getByText(/Spare in My Belongings/).waitFor();
  await button(review,'Cancel').click();
  assert.deepEqual((await session(seller)).player.pawn.owned,owner.pawn.owned);
  assert(await pawn.locator(`[data-pawn-key="copy-${spare.id}"]`).evaluate(button=>button===document.activeElement));
  await sellSpare.click();
  const sale = reply(seller,'sellAppliance');
  await button(review,'Sell permanently').click();
  const sold = await (await sale).json();
  assert(sold.receipt.ok,sold.receipt.message);
  assert.equal(sold.receipt.amount,spare.sale);
  assert.equal(sold.snapshot.player.food.coldCapacity,owner.food.coldCapacity);
  const retained = sold.snapshot.player.pawn.owned.filter(copy=>copy.item.id===item);
  assert.equal(retained.length,1);
  assert.equal(retained[0].id,installed.id);
  assert.equal(retained[0].installed,true);
  assert.equal(retained[0].payoff,installed.payoff);
  assert.equal(retained[0].coldCapacity,2);

  await Promise.all([seller,buyer].map(tab=>button(tab,'End Week').click()));
  await Promise.all([seller,buyer].map(tab=>tab.locator('.hud').getByText('Week 2',{exact:true}).waitFor()));
  const buyerShop = await visit(buyer,'West End','Pawn Again');
  await visit(seller,'West End','Pawn Again');
  const offered = (await session(buyer)).player;
  const listing = offered.pawn.listings.find(row=>row.item.id === item && row.expiresWeek === null);
  assert(listing);
  assert((await session(seller)).player.pawn.listings.some(row=>row.id===listing.id));
  await buyerShop.locator(`[data-pawn-key="listing-${listing.id}"]`).click();
  const purchase = reply(buyer,'buyPawn');
  await buyerShop.locator(`[data-pawn-offer="listing-${listing.id}"]`).click();
  const bought = await (await purchase).json();
  assert(bought.receipt.ok,bought.receipt.message);
  assert.equal(bought.snapshot.player.cash,offered.cash-listing.price);
  assert.equal(bought.snapshot.player.food.coldCapacity,4);
  assert.equal((await session(seller)).player.pawn.listings.some(row=>row.id===listing.id),false);
  assert((await session(seller)).player.food.appliances.some(copy=>copy.id===installed.id && copy.installed));
},'QA Spare Buyer'));
