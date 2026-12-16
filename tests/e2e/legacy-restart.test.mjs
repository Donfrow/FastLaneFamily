import assert from 'node:assert/strict';
import { createHash } from 'node:crypto';
import { readFile } from 'node:fs/promises';
import { DatabaseSync } from 'node:sqlite';
import test from 'node:test';
import { openBrowser } from './browser.mjs';
import { openSeededLan } from './seeded-lan.mjs';

const archived = new URL('../fixtures/legacy-room-v1.json',import.meta.url);
const archiveHash = '6b34c4f8c51ec5a4b190aabce6eb2ecf7993f995369f7173e7a01fe7110956ef';
const button = (scope,name) => scope.getByRole('button',{name,exact:true});
const dialog = (page,name) => page.getByRole('dialog',{name,exact:true});

async function session(page) {
  const response = await page.request.get('/api/session');
  assert(response.ok());
  return (await response.json()).snapshot;
}

async function submit(page,baseURL,command) {
  const response = await page.request.post('/api/action',{headers:{Origin:baseURL},data:{command}});
  assert(response.ok(),await response.text());
  return await response.json();
}

function databaseRoom(authority,code) {
  const db = new DatabaseSync(authority.database,{readOnly:true});
  try {
    return JSON.parse(db.prepare('SELECT body FROM rooms WHERE code = ?').get(code).body);
  } finally {
    db.close();
  }
}

async function openVenue(page,district,name) {
  await page.getByRole('combobox',{name:'Map view',exact:true}).selectOption({label:district});
  await button(page,name).click();
  const venue = page.getByRole('region',{name:name+' venue',exact:true});
  await venue.waitFor();
  const greeting = button(venue,'Dismiss greeting');
  if (await greeting.isVisible()) await greeting.click();
  return venue;
}

function responseFor(page,type) {
  return page.waitForResponse(response=>response.ok() && new URL(response.url()).pathname === '/api/action' &&
    response.request().postDataJSON()?.command?.type === type);
}

async function installRestartProbe(page,type,acceptFirst,restarted) {
  const first = Promise.withResolvers();
  const attempts = [];
  const hook = async route => {
    const {command} = route.request().postDataJSON();
    if (command?.type !== type) return route.continue();
    attempts.push(command);
    if (attempts.length > 1) return route.continue();
    try {
      const reply = acceptFirst ? await (await route.fetch({maxRetries:0})).json() : null;
      first.resolve({command,reply});
    } catch (error) {
      first.reject(error);
    }
    await restarted;
    await route.abort('failed');
  };
  await page.route('**/api/action',hook);
  return {first:first.promise,attempts,clear:()=>page.unroute('**/api/action',hook)};
}

test('a pinned older room keeps its private jobs and pending orders through two different command retries', {timeout:75_000}, async()=>{
  const fixtureBytes = await readFile(archived);
  assert.equal(createHash('sha256').update(fixtureBytes).digest('hex'),archiveHash);
  const {room,previous} = JSON.parse(fixtureBytes);
  const old = room.match.seats[0];
  assert.equal(old.hiring.attendance,undefined);
  assert.equal(old.turnStartHours,undefined);
  assert.equal(old.recap.mealsRequired,undefined);
  assert.equal(old.delivery.phone.betterJobAlerts,undefined);
  assert(old.delivery.packages.every(order=>!Object.hasOwn(order,'checkoutPhone')));
  assert.equal(room.match.seats[1].inventory,undefined);
  assert.equal(room.match.seats[1].pantry.length,1);
  const capturedReceipt = room.match.receipts['1:archive-meal-1'].receipt;
  const authority = await openSeededLan(room);
  const restarted = Promise.withResolvers();
  let browser;
  try {
    browser = await openBrowser();
    const baseURL = authority.baseURL;
    const open = async index => {
      const page = await browser.newPage({baseURL,viewport:{width:1366,height:768},reducedMotion:'reduce'});
      page.setDefaultTimeout(10_000);
      // The pinned fixture uses deterministic, disposable credentials only.
      const token = Buffer.alloc(32,index+48).toString('base64url');
      await page.context().addCookies([{url:baseURL,name:'flf_session',value:`${room.code}.${token}`,httpOnly:true}]);
      await page.goto('/network');
      return page;
    };
    const [host,owner,peer] = await Promise.all([0,1,2].map(open));
    const waitForPlay = page=>button(page,'End Week').waitFor();
    await Promise.all([owner,peer].map(waitForPlay));
    const [openingHost,openingOwner,openingPeer] = await Promise.all([host,owner,peer].map(session));
    assert.deepEqual([openingHost.role,openingOwner.role,openingPeer.role],['host','player','player']);
    assert.deepEqual([openingOwner.seat,openingPeer.seat],[1,2]);
    assert.equal(openingHost.game.week,2);
    assert.equal(openingHost.game.phase,'active');
    const a = openingOwner.player;
    const b = openingPeer.player;
    assert.deepEqual([a.job,b.job],['poutine:crew','dollar:stock']);
    assert.deepEqual([a.cash,b.cash,a.minutes,b.minutes],[412564,502894,3600,3600]);
    assert.deepEqual(a.career.history,[{job:'poutine:crew',minutes:480,week:1,paid:9000}]);
    assert.deepEqual(b.career.history,[{job:'dollar:stock',minutes:480,week:1,paid:7200}]);
    assert.deepEqual(a.hiring.pending.map(({job,dueWeek})=>[job,dueWeek]),[['box-factory:folder',3]]);
    assert.deepEqual(a.delivery.prime.orders.map(({id,itemId,dueWeek,total})=>[id,itemId,dueWeek,total]),
      [[1,'wally-mini-fridge',3,12900],[2,'fewster-smart',3,41600]]);
    assert.equal(a.ledger.purchases,54500);
    assert.equal(a.recap.purchases,34400);
    assert.equal(b.ledger.purchases,400);
    assert.deepEqual(b.food.stock.map(entry=>[entry.id,entry.item.id,entry.remaining]),[[1,'dollar-beans',1]]);

    await button(owner,'Phone').click();
    await button(dialog(owner,'Phone'),'Previous Week Recap').click();
    const oldRecap = dialog(owner,'Previous Week Recap');
    await oldRecap.getByText('$344.00',{exact:true}).waitFor();
    await button(oldRecap,'Close Previous Week Recap').click();
    await button(dialog(owner,'Phone'),'Job Applications').click();
    const applications = dialog(owner,'Job Applications');
    await button(applications,'Applications and offers').click();
    await button(applications,'Box Folder at Box Factory').click();
    await applications.getByText('Decision due Week 3.',{exact:true}).waitFor();
    await button(applications,'Close Job Applications').click();
    if (await button(owner,'Close Phone').isVisible()) await button(owner,'Close Phone').click();

    const diner = await openVenue(owner,'Main Street','Poutine Palace');
    const shop = await openVenue(peer,'West End','Dollarish');
    await button(shop,'Single cans').click();
    const checkout = button(shop,'Buy Beans and Rocks for $4.00');
    assert.equal(await checkout.innerText(),'$4.00');
    const workProbe = await installRestartProbe(owner,'work',true,restarted.promise);
    const buyProbe = await installRestartProbe(peer,'buy',false,restarted.promise);
    const workResponse = responseFor(owner,'work');
    const buyResponse = responseFor(peer,'buy');
    await Promise.all([button(diner,'Work shift').click(),checkout.click()]);
    const [work,order] = await Promise.all([workProbe.first,buyProbe.first]);
    assert.notEqual(work.command.id,order.command.id);
    assert.deepEqual([work.command.seat,order.command.seat],[1,2]);
    assert.equal(work.reply.receipt.amount,9000);
    assert.equal(order.reply,null);
    const beforeStop = databaseRoom(authority,room.code);
    const workKey = '1:'+work.command.id;
    const orderKey = '2:'+order.command.id;
    assert.deepEqual(beforeStop.match.receipts[workKey].receipt,work.reply.receipt);
    assert.equal(beforeStop.match.receipts[orderKey],undefined);
    assert.equal(beforeStop.match.seats[1].inventory,undefined);

    await authority.stop();
    assert.equal(await fetch(baseURL+'/healthz').then(()=>true).catch(()=>false),false);
    await authority.start();
    restarted.resolve();
    const [{receipt:worked},{receipt:bought}] = await Promise.all([workResponse,buyResponse].map(async reply=>(await reply).json()));
    await Promise.all([workProbe.clear(),buyProbe.clear()]);
    assert.deepEqual(workProbe.attempts,[work.command,work.command]);
    assert.deepEqual(buyProbe.attempts,[order.command,order.command]);
    assert.deepEqual(worked,work.reply.receipt);
    assert.equal(bought.amount,400);
    const afterRestart = databaseRoom(authority,room.code);
    assert.deepEqual(afterRestart.match.receipts[workKey].receipt,worked);
    assert.deepEqual(afterRestart.match.receipts[orderKey].receipt,bought);
    assert.equal(afterRestart.match.seats[1].pantry,undefined);
    await diner.locator('.result').getByText('Worked 8h and earned $90.00.',{exact:false}).waitFor();
    await shop.locator('.purchase').getByText(/Bought 1 week of food of Beans and Rocks for \$4\.00/).waitFor();
    assert.doesNotMatch(await owner.locator('main#board').textContent(),/Bought .*Beans and Rocks/);
    assert.doesNotMatch(await peer.locator('main#board').textContent(),/Worked 8h and earned \$90\.00/);

    await Promise.all([host,owner,peer].map(page=>page.reload()));
    await Promise.all([owner,peer].map(waitForPlay));
    const afterA = (await session(owner)).player;
    const afterB = (await session(peer)).player;
    assert.deepEqual([afterA.cash,afterA.minutes,afterB.cash,afterB.minutes],
      [a.cash+9000,a.minutes-480,b.cash-400,b.minutes]);
    assert.deepEqual(afterA.hiring.pending,a.hiring.pending);
    assert.deepEqual(afterA.delivery.prime.orders,a.delivery.prime.orders);
    assert.equal(afterA.ledger.purchases,a.ledger.purchases);
    assert.equal(afterB.ledger.purchases,800);
    assert.equal(afterB.food.stock.reduce((total,entry)=>total+entry.remaining,0),2);
    assert.deepEqual([afterA.job,afterB.job],[a.job,b.job]);
    const replays = await Promise.all([
      submit(owner,baseURL,previous),submit(owner,baseURL,work.command),submit(peer,baseURL,order.command),
    ]);
    assert.deepEqual(replays.map(reply=>reply.receipt),[capturedReceipt,worked,bought]);
    assert.deepEqual([replays[0].snapshot.player.cash,replays[1].snapshot.player.cash,replays[2].snapshot.player.cash],
      [afterA.cash,afterA.cash,afterB.cash]);
    const archivedHire = {type:'claimJob',id:'archive-hire-2',seat:2,week:1,vacancyVersion:1};
    const archivedKey = '2:'+archivedHire.id;
    const replayedHire = await submit(peer,baseURL,archivedHire);
    assert.deepEqual(replayedHire.receipt,room.match.receipts[archivedKey].receipt);
    assert.deepEqual(replayedHire.snapshot.player,afterB);
    assert.deepEqual(databaseRoom(authority,room.code).match.receipts[archivedKey],room.match.receipts[archivedKey]);

    const resumedDiner = await openVenue(owner,'Main Street','Poutine Palace');
    const resumedShop = await openVenue(peer,'West End','Dollarish');
    const meal = button(resumedDiner,'Buy Garden Salad Poutine for $19.00');
    const extraPurchase = responseFor(owner,'buy');
    const otherShift = responseFor(peer,'work');
    await Promise.all([meal.click(),button(resumedShop,'Work shift').click()]);
    assert.equal((await (await extraPurchase).json()).receipt.amount,1900);
    assert.equal((await (await otherShift).json()).receipt.amount,7200);
    await Promise.all([owner,peer].map(page=>button(page,'End Week').click()));
    await Promise.all([owner,peer].map(page=>page.locator('.hud').getByText('Week 3',{exact:true}).waitFor()));
    const resolved = (await session(owner)).player;
    assert.equal(resolved.hiring.pending.length,0);
    assert.deepEqual(resolved.hiring.offers,[]);
    assert.deepEqual(resolved.hiring.results['box-factory:folder'],{status:'Denied',message:'Online application declined. No openings.'});
    assert.equal(resolved.delivery.prime.orders.length,0);
    assert.equal(resolved.food.appliances.find(copy=>copy.item.id==='wally-mini-fridge').paidPrice,11400);
    assert.equal(resolved.delivery.sparePhones[0].paidPrice,38400);
    assert.equal(resolved.recap.purchases,56400);
    assert.deepEqual(resolved.career.history.map(row=>[row.job,row.week,row.minutes]),[['poutine:crew',1,480],['poutine:crew',2,480]]);
    await owner.getByRole('complementary',{name:'Employment',exact:true})
      .getByText('Online application declined. No openings.',{exact:true}).waitFor();
    assert.doesNotMatch(await peer.locator('main#board').textContent(),/Online application declined|WallyCool Barely Cool Mini Fridge/);
    const finalHost = await session(host);
    assert.equal(finalHost.game.week,3);
    assert.equal(finalHost.game.phase,'active');
    assert.doesNotMatch(JSON.stringify(finalHost),/"(?:cash|hiring|ledger|receipt|paidPrice|food)"\s*:/);
  } finally {
    restarted.resolve();
    await Promise.all([browser?.close(),authority.close()]);
    assert.deepEqual(await readFile(archived),fixtureBytes);
  }
});
