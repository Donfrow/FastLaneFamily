import assert from 'node:assert/strict';
import {test} from 'node:test';
import {openBrowser,screenshot} from './browser.mjs';
import {openReferenceServer} from './reference-server.mjs';

const entry = process.env.FASTLANE_WEB_URL ?? 'http://127.0.0.1:5173/';
const lan = process.env.FASTLANE_LAN_URL;
const desktop = {viewport:{width:1366,height:768},ignoreHTTPSErrors:true,reducedMotion:'reduce'};
const btn = (scope,name) => scope.getByRole('button',{name,exact:true});
const cents = text => Math.round(Number(text.replace(/[^\d.]/g,''))*100);
const buyLabel = 'Buy Beans and Rocks for $4.00';
const beansReceipt = /Bought 1 week of food of Beans and Rocks for \$4\.00/;

async function dollarish(page) {
  await page.getByRole('combobox',{name:'Map view',exact:true}).selectOption({label:'West End'});
  await btn(page,'Dollarish').click();
  const shop = page.getByRole('region',{name:'Dollarish venue',exact:true});
  await shop.waitFor();
  const greeting = btn(shop,'Dismiss greeting');
  if (await greeting.isVisible()) await greeting.click();
  return shop;
}

async function local(page) {
  await page.goto(entry);
  await btn(page,'Play on one screen').click();
  await page.getByRole('combobox',{name:'Players',exact:true}).selectOption('1');
  await btn(page,'Start game').click();
  await btn(page,'Ready').click();
  return dollarish(page);
}

async function frozenDollarish(page,url) {
  await page.goto(`${url}/fewsters-in-the-fast-lane-vga.html`);
  await page.locator('#players').selectOption('1');
  await page.locator('#start-match').click();
  for (let ready=0;ready<3 && await page.locator('#ready').isVisible();ready++) await page.locator('#ready').click();
  await page.locator('#stop-dollar').click();
  if (await page.locator('#travel').isVisible()) await page.locator('#travel').click();
  const shop = page.locator('#shop-dialog[open]');
  await shop.waitFor();
  return shop;
}

const style = locator => locator.evaluate(node => {
  const computed = getComputedStyle(node);
  return {fontFamily:computed.fontFamily,fontSize:computed.fontSize,fontWeight:computed.fontWeight,
    background:computed.backgroundColor,color:computed.color};
});

test('Dollarish opens frozen All with separate details and priced direct Buy, and keeps the receipt above venue actions', {timeout:65_000}, async () => {
  const browser = await openBrowser({confirmTravelDestination:false});
  const reference = await openReferenceServer('reference/v1');
  try {
    const [old,page] = await Promise.all([browser.newPage(desktop),browser.newPage(desktop)]);
    const [frozen,shop] = await Promise.all([frozenDollarish(old,reference.url),local(page)]);
    assert.deepEqual(await shop.locator('.retail-filters button').allTextContents(),await frozen.locator('#shop-filter-list button').allTextContents());
    assert.equal(await btn(shop,'All').getAttribute('aria-pressed'),'true');
    const names = shop.locator('.retail-item-title');
    const oldNames = frozen.locator('#shop-items .shop-item-toggle');
    assert.deepEqual(await names.allTextContents(),await oldNames.allTextContents());
    assert.equal(await names.count(),8);
    const row = shop.locator('.retail-item').filter({has:btn(page,'Beans and Rocks')});
    const inspect = btn(row,'Beans and Rocks');
    const buy = btn(row,buyLabel);
    assert.equal(await buy.innerText(),'$4.00');
    const oldBuy = frozen.locator('#shop-items [data-item="dollar-beans"]');
    assert.deepEqual(await style(inspect),await style(oldNames.first()));
    const native = await style(oldBuy);
    const currency = await style(buy);
    assert.deepEqual([currency.color,currency.background],[native.color,native.background]);
    const titleBox = await inspect.boundingBox();
    const buyBox = await buy.boundingBox();
    assert(titleBox.x+titleBox.width<=buyBox.x+1,'The price sits beside the disclosure');
    await screenshot(page,'dollarish-v2-all.png');
    const cash = page.locator('.hud .stats span').filter({hasText:/^Cash /});
    const opening = cents(await cash.innerText());
    await inspect.click();
    assert.equal(await inspect.getAttribute('aria-expanded'),'true');
    await shop.locator('.retail-inspector').waitFor();
    assert.equal(cents(await cash.innerText()),opening);
    await screenshot(page,'dollarish-v2-detail.png');
    await inspect.click();
    assert.equal(await inspect.getAttribute('aria-expanded'),'false');
    await shop.locator('.retail-inspector').waitFor({state:'hidden'});
    await buy.click();
    const purchase = shop.locator('.rail .purchase');
    await purchase.getByText(beansReceipt).waitFor();
    assert.equal(await page.getByRole('dialog',{name:'Review purchase'}).count(),0);
    assert.equal(cents(await cash.innerText()),opening-400);
    const [filters,receipt,actions] = await Promise.all(['.retail-filters','.rail .purchase','.venue-actions'].map(selector=>shop.locator(selector).boundingBox()));
    assert(filters.y+filters.height <= receipt.y+1 && receipt.y+receipt.height <= actions.y+1,'Receipt reads between filters and actions');
    await screenshot(page,'dollarish-v2-bought.png');
  } finally {
    await browser.close();
    reference.close();
  }
});

test('Phone-sized Dollarish separates keyboard inspection, purchase submission, and explicit quantity', {timeout:55_000},async () => {
  const browser = await openBrowser({confirmTravelDestination:false});
  try {
    const page = await browser.newPage({...desktop,viewport:{width:390,height:470},isMobile:true,hasTouch:true});
    const shop = await local(page);
    const inspect = btn(shop,'Beans and Rocks');
    const cash = page.locator('.hud .stats span').filter({hasText:/^Cash /});
    const before = cents(await cash.innerText());
    await inspect.focus();
    await page.keyboard.press('Enter');
    assert.equal(await inspect.getAttribute('aria-expanded'),'true');
    assert.equal(cents(await cash.innerText()),before);
    const quantity = btn(shop,'Choose quantity for Beans and Rocks');
    await quantity.tap();
    const review = page.getByRole('dialog',{name:'Review purchase',exact:true});
    await review.getByRole('combobox',{name:'Quantity',exact:true}).selectOption('2');
    await review.getByText('$8.00',{exact:true}).waitFor();
    await btn(review,'Cancel').tap();
    assert.equal(cents(await cash.innerText()),before);
    const buy = btn(shop,buyLabel);
    await buy.focus();
    await page.keyboard.press('Enter');
    await shop.locator('.purchase').getByText(beansReceipt).waitFor();
    assert.equal(cents(await cash.innerText()),before-400);
    await screenshot(page,'dollarish-v2-phone.png');
  } finally {
    await browser.close();
  }
});

test('A LAN shelf price commits once with exact versioned cents, keeps hours, and stays private', {
  timeout:70_000,skip:!lan && 'Set FASTLANE_LAN_URL to the disposable authority',
},async () => {
  const browser = await openBrowser({confirmTravelDestination:false});
  try {
    const options = {...desktop,baseURL:new URL(lan).origin};
    const [host,owner,peer,tv] = await Promise.all([1,2,3,4].map(() => browser.newPage(options)));
    const snap = async (page,path='/api/session') => {
      const response = await page.request.get(path);
      assert.equal(response.status(),200);
      return (await response.json()).snapshot;
    };
    await host.goto('/');
    await host.getByRole('link',{name:'Play at the same time',exact:true}).click();
    await host.getByLabel('Player capacity').selectOption('2');
    const created = host.waitForResponse(response => new URL(response.url()).pathname === '/api/rooms');
    await btn(host,'Create room').click();
    const {snapshot:{code}} = await (await created).json();
    await btn(host,'Enable TV display').click();
    const opened = host.context().waitForEvent('page');
    await host.getByRole('link',{name:'Open TV display',exact:true}).click();
    const popup = await opened;
    await popup.getByRole('heading',{name:`Room ${code}`,exact:true}).waitFor();
    await tv.context().addCookies((await host.context().cookies()).filter(cookie => cookie.name==='flf_display'));
    await tv.goto('/display');
    await tv.getByRole('heading',{name:`Room ${code}`,exact:true}).waitFor();
    await popup.close();

    for (const [page,name] of [[owner,'QA Receipt Cedar'],[peer,'QA Receipt Maple']]) {
      await page.goto('/network');
      await page.getByLabel('Room code',{exact:true}).fill(code);
      await btn(page,'Find room').click();
      await page.getByLabel('Player name',{exact:true}).fill(name);
      await btn(page,'Join room').click();
      await page.getByText('Waiting for host to start',{exact:true}).waitFor();
    }
    await btn(host,'Start game').click();
    await Promise.all([owner,peer].map(page => btn(page,'End Week').waitFor()));
    const [shop,otherShop] = await Promise.all([dollarish(owner),dollarish(peer)]);
    const [before,otherBefore] = await Promise.all([snap(owner),snap(peer)]);
    const isBuy = request => new URL(request.url()).pathname==='/api/action' && request.postDataJSON()?.command?.type==='buy';
    const response = owner.waitForResponse(reply => isBuy(reply.request()));
    const command = [];
    owner.on('request',request => {if (isBuy(request)) command.push(request.postDataJSON().command);});
    await btn(shop,buyLabel).click();
    const {receipt,snapshot:{player}} = await (await response).json();
    assert(receipt.ok,receipt.message);
    assert.equal(receipt.amount,400);
    assert.equal(command.length,1);
    assert.deepEqual([command[0].item,command[0].quoteVersion],['dollar-beans',before.player.version]);
    assert.deepEqual([player.cash,player.minutes,player.ledger.purchases],
      [before.player.cash-400,before.player.minutes,before.player.ledger.purchases+400]);
    await shop.locator('.purchase').getByText(beansReceipt).waitFor();
    assert.equal(await otherShop.locator('.purchase').count(),0);
    const other = (await snap(peer)).player;
    assert.deepEqual([other.cash,other.minutes,other.ledger],[otherBefore.player.cash,otherBefore.player.minutes,otherBefore.player.ledger]);
    for (const [page,path] of [[host,'/api/session'],[tv,'/api/display']]) {
      assert.doesNotMatch(JSON.stringify(await snap(page,path)),/"(?:cash|minutes|ledger|receipt|quoteVersion)"\s*:/);
      assert.doesNotMatch(await page.locator('#board').innerText(),/Bought .*Beans and Rocks|Review purchase/);
    }
    const replay = await owner.request.post('/api/action',{headers:{Origin:options.baseURL},data:{command:command[0]}});
    assert.deepEqual((await replay.json()).receipt,receipt);
    assert.equal((await snap(owner)).player.cash,player.cash);

    const held = Promise.withResolvers();
    const release = Promise.withResolvers();
    const path = '**/api/action';
    const holdPurchase = async route => {
      const payload = route.request().postDataJSON()?.command;
      if (payload?.type!=='buy' || payload.item!=='dollar-stew') return route.continue();
      const reply = await route.fetch();
      held.resolve();
      await release.promise;
      await route.fulfill({response:reply});
    };
    await owner.route(path,holdPurchase);
    try {
      await btn(shop,'Buy Chunks of Something Stew for $5.00').click();
      await held.promise;
      await btn(shop,'Entertainment').click();
      const boardGame = btn(shop,'Monopoli Rich Man Game');
      await boardGame.click();
      await boardGame.focus();
      release.resolve();
      await shop.locator('.purchase').getByText(/Bought 1 week of food of Chunks of Something Stew for \$5\.00/).waitFor();
      assert.equal(await boardGame.getAttribute('aria-expanded'),'true');
      assert.equal(await boardGame.evaluate(node=>node===document.activeElement),true);
      assert.equal(await shop.locator('.item-art').getAttribute('alt'),'Monopoli Rich Man Game');
      assert.equal(await btn(shop,'Entertainment').getAttribute('aria-pressed'),'true');
      assert.equal((await snap(owner)).player.cash,player.cash-500);
    } finally {
      release.resolve();
      await owner.unroute(path,holdPurchase);
    }
  } finally {
    await browser.close();
  }
});
