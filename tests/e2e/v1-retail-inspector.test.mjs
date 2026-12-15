import assert from 'node:assert/strict';
import {test} from 'node:test';
import {openBrowser,screenshot} from './browser.mjs';
import {openReferenceServer} from './reference-server.mjs';

const entry = process.env.FASTLANE_WEB_URL ?? 'http://127.0.0.1:5173/';
const referenceRoot = process.env.FASTLANE_VGA_REFERENCE ?? 'reference/v1';
const desktop = {viewport:{width:1440,height:900},reducedMotion:'reduce',ignoreHTTPSErrors:true};
const phone = {...desktop,viewport:{width:390,height:844},isMobile:true,hasTouch:true};
const landscape = {...desktop,viewport:{width:844,height:390},isMobile:true,hasTouch:true};
const button = (scope,name) => scope.getByRole('button',{name,exact:true});
const dialog = (scope,name) => scope.getByRole('dialog',{name,exact:true});
const shops = [
  {id:'dollar',district:'West End',name:'Dollarish',category:'Single cans',
    sku:'dollar-beans',item:'Beans and Rocks',price:'$4.00',cost:400,count:8},
  {id:'liquor',district:'West End',name:'Hops and Scotch',category:'Lager',
    sku:'hops-lager',item:'Bridge Troll Lager',price:'$7.00',cost:700,count:8},
  {id:'corner',district:'Main Street',name:'Corner Stop Convenience',category:'Pantry',
    sku:'corner-crackers',item:'Dry Crackers & Sticky Peanut Butter',price:'$8.00',cost:800,count:9},
];

async function startLocal(page,seats=1) {
  await page.goto(entry);
  await button(page,'Play on one screen').click();
  await page.getByLabel('Players',{exact:true}).selectOption(String(seats));
  if (seats===2) {
    await page.getByLabel('Player 1',{exact:true}).fill('QA First');
    await page.getByLabel('Player 2',{exact:true}).fill('QA Second');
  }
  await button(page,'Start game').click();
  await button(page,'Ready').click();
}

async function enterLocal(page,venue) {
  await page.getByRole('combobox',{name:'Map view',exact:true}).selectOption({label:venue.district});
  await button(page,venue.name).click();
  const shop = page.getByRole('region',{name:venue.name+' venue',exact:true});
  const review = dialog(page,'Travel review');
  await shop.or(review).first().waitFor();
  if (await review.isVisible()) await button(review,'Confirm trip').click();
  await shop.waitFor();
  return shop;
}

async function enterReference(page,url,venue) {
  await page.goto(url+'/fewsters-in-the-fast-lane-vga.html');
  await page.locator('#players').selectOption('1');
  await page.locator('#start-match').click();
  const ready = page.locator('#ready');
  for (let step=0;step<4 && await ready.isVisible();step++) await ready.click();
  await page.locator('#stop-'+venue.id).click();
  const shop = page.locator('#shop-dialog[open][data-storefront='+venue.id+']');
  const travel = page.locator('#travel:visible');
  await shop.or(travel).first().waitFor();
  if (await travel.isVisible()) await travel.click();
  await shop.waitFor();
  return shop;
}

async function dismissGreeting(shop,reference=false) {
  const close = reference ? shop.locator('#shop-greeting-close') : button(shop,'Dismiss greeting');
  if (await close.isVisible()) await close.click();
}

const localCash = async page => Math.round(Number((await page.locator('.hud .stats span')
  .filter({hasText:/^Cash /}).innerText()).replace(/[^\d.]/g,''))*100);

async function inspectorStyle(inspector,titleSelector,closeSelector) {
  return inspector.evaluate((panel,{titleSelector,closeSelector})=>{
    const header = panel.querySelector(':scope > header');
    const title = panel.querySelector(titleSelector);
    const close = panel.querySelector(closeSelector);
    const style = element => element && getComputedStyle(element);
    const titleRect = title?.getBoundingClientRect();
    const closeRect = close?.getBoundingClientRect();
    return {
      bodyBackground:style(panel).backgroundColor,
      bodyText:style(panel).color,
      titleBackground:style(header)?.backgroundColor ?? null,
      titleText:style(title)?.color ?? null,
      titleSize:style(title)?.fontSize ?? null,
      separateClose:Boolean(titleRect && closeRect && closeRect.width>0 && titleRect.right<=closeRect.left+1),
    };
  },{titleSelector,closeSelector});
}

const referenceInspector = shop => shop.locator('#shop-inspector');
const localInspector = shop => shop.locator('.retail-inspector:not(.retail-action-result)');
const referencePreview = shop => shop.locator('.location-product-preview').getAttribute('aria-label');
const localPreview = shop => shop.locator('.right-rail .item-art').getAttribute('alt');
const referenceReceipt = shop => shop.locator('#shop-purchase-feedback');
const localReceipt = shop => shop.locator('.rail .purchase');
const referenceBuy = (shop,venue) => shop.locator('button[data-item="'+venue.sku+'"]');
const localBuy = (shop,venue) => button(shop,'Buy '+venue.item+' for '+venue.price);

for (const venue of shops) {
  test(venue.name+' keeps its original title bar, inspector palette and purchase state',{timeout:50_000},async()=>{
    const browser = await openBrowser({confirmTravelDestination:false});
    const reference = await openReferenceServer(referenceRoot);
    try {
      const [old,page] = await Promise.all([browser.newPage(desktop),browser.newPage(desktop)]);
      for (const tab of [old,page]) tab.setDefaultTimeout(10_000);
      const [frozen,shop] = await Promise.all([
        enterReference(old,reference.url,venue),
        startLocal(page).then(()=>enterLocal(page,venue)),
      ]);
      await Promise.all([dismissGreeting(frozen,true),dismissGreeting(shop)]);
      assert.equal(await shop.locator('.retail-item-title').count(),venue.count);
      assert.deepEqual(await shop.locator('.retail-filters button').allTextContents(),
        await frozen.locator('#shop-filter-list button').allTextContents());
      assert.equal(await button(shop,'All').getAttribute('aria-pressed'),'true');
      assert.equal(await localInspector(shop).isVisible(),false);
      assert.equal(await referenceInspector(frozen).isVisible(),false);

      const opening = await localCash(page);
      const oldTitle = frozen.locator('[data-details-item="'+venue.sku+'"]');
      const title = button(shop,venue.item);
      await Promise.all([oldTitle.click(),title.click()]);
      const oldInspector = referenceInspector(frozen);
      const inspector = localInspector(shop);
      assert.equal(await title.getAttribute('aria-expanded'),'true');
      assert.equal(await referencePreview(frozen),venue.item);
      assert.equal(await localPreview(shop),venue.item);
      assert.equal(await localCash(page),opening);
      async function compareInspector() {
        const [expected,actual] = await Promise.all([
          inspectorStyle(oldInspector,'#shop-inspector-title','#shop-inspector-close'),
          inspectorStyle(inspector,'h3','[data-action="dismiss-retail-details"]'),
        ]);
        assert.equal(expected.separateClose,true);
        assert.deepEqual(actual,expected);
        assert.equal(await inspector.getByRole('heading',{name:venue.item,exact:true}).isVisible(),true);
      }
      await Promise.all([screenshot(old,venue.id+'-original-selected.png'),screenshot(page,venue.id+'-candidate-selected.png')]);
      await compareInspector();

      await Promise.all([referenceBuy(frozen,venue).click(),localBuy(shop,venue).click()]);
      await Promise.all([referenceReceipt(frozen).waitFor(),localReceipt(shop).waitFor()]);
      await compareInspector();
      assert.equal(await localPreview(shop),venue.item);
      assert.equal(await localCash(page),opening-venue.cost);
      assert.equal(await dialog(page,'Review purchase').count(),0);
      const receipt = await localReceipt(shop).innerText();
      assert(receipt.includes(venue.price));
      assert.equal(receipt,await referenceReceipt(frozen).innerText());
      const receiptStyle = locator => locator.evaluate(node=>{
        const css = getComputedStyle(node);
        return [css.backgroundColor,css.color];
      });
      assert.deepEqual(await receiptStyle(localReceipt(shop)),await receiptStyle(referenceReceipt(frozen)));
      await Promise.all([screenshot(old,venue.id+'-original-purchase.png'),screenshot(page,venue.id+'-candidate-purchase.png')]);

      await dismissGreeting(shop);
      const close = inspector.locator('[data-action="dismiss-retail-details"]');
      await close.click();
      await inspector.waitFor({state:'hidden'});
      assert.equal(await title.getAttribute('aria-expanded'),'false');
      assert.equal(await title.evaluate(node=>node===document.activeElement),true);
      assert.equal(await localPreview(shop),venue.item);
      await button(shop,venue.category).click();
      assert.equal(await button(shop,venue.category).getAttribute('aria-pressed'),'true');
      assert.equal(await inspector.isVisible(),false);
      assert.equal(await localReceipt(shop).isVisible(),true);

      await localBuy(shop,venue).click();
      assert.equal(await localCash(page),opening-venue.cost*2);
      assert.equal(await inspector.getByRole('heading',{name:venue.item,exact:true}).isVisible(),true);
      assert.equal(await localPreview(shop),venue.item);
      if (venue.id==='dollar') {
        await button(shop,'All').click();
        assert.equal(await title.getAttribute('aria-expanded'),'true');
        assert.equal(await localPreview(shop),venue.item);
        await button(shop,'Entertainment').click();
        assert.equal(await inspector.isVisible(),false);
        assert.notEqual(await localPreview(shop),venue.item);
        assert.equal(await localReceipt(shop).isVisible(),true);
      }
    } finally {
      await browser.close();
      reference.close();
    }
  });
}

for (const [layout,viewport] of [['phone',phone],['short landscape',landscape]]) {
  test('Dollarish '+layout+' retains phone and private seat transitions around a real purchase',{timeout:50_000},async()=>{
    const browser = await openBrowser({confirmTravelDestination:false});
    try {
      const page = await browser.newPage(viewport);
      page.setDefaultTimeout(10_000);
      const venue = shops[0];
      await startLocal(page,2);
      const shop = await enterLocal(page,venue);
      await dismissGreeting(shop);
      const opening = await localCash(page);
      await localBuy(shop,venue).tap();
      await localInspector(shop).getByRole('heading',{name:venue.item,exact:true}).waitFor();
      await dismissGreeting(shop);
      await button(shop,'Chunks of Something Stew').tap();
      assert.equal(await localPreview(shop),'Chunks of Something Stew');
      await button(page,'Phone').tap();
      await button(dialog(page,'Phone'),'Game Settings').tap();
      await button(dialog(page,'Game Settings'),'Back to Phone').tap();
      await button(dialog(page,'Phone'),'Close Phone').tap();
      assert.equal(await localPreview(shop),'Chunks of Something Stew');
      assert.equal(await localCash(page),opening-venue.cost);
      assert.equal(await localReceipt(shop).isVisible(),true);
      await screenshot(page,'dollarish-'+layout.replace(' ','-')+'-candidate-selected.png');

      const garbage = button(shop,'Eat From Garbage');
      await garbage.tap();
      await shop.getByRole('img',{name:'Garbage can',exact:true}).waitFor();
      await shop.getByRole('heading',{name:'Eat From Garbage',exact:true}).waitFor();
      assert.equal(await localInspector(shop).isVisible(),false);
      await button(shop,'Dismiss result').tap();
      assert.equal(await localInspector(shop).isVisible(),false);
      assert.equal(await button(shop,'Chunks of Something Stew').getAttribute('aria-expanded'),'false');
      await button(page,'End Week').tap();
      await page.getByText('Pass to QA Second',{exact:true}).waitFor();
      assert.equal(await shop.isVisible(),false);
      assert.equal(await page.locator('.hud').count(),0);
      await button(page,'Ready').tap();
      await enterLocal(page,venue);
      await button(shop,'Dismiss greeting').waitFor();
      assert.equal(await button(shop,'All').getAttribute('aria-pressed'),'true');
      assert.equal(await localCash(page),opening);
      assert.equal(await localInspector(shop).isVisible(),false);
      assert.equal(await localReceipt(shop).isVisible(),false);
    } finally {
      await browser.close();
    }
  });
}

test('Dollarish leaves a zero-hour purchase open until the player exits',{timeout:50_000},async()=>{
  const browser = await openBrowser({confirmTravelDestination:false});
  try {
    const page = await browser.newPage(desktop);
    page.setDefaultTimeout(10_000);
    await page.addInitScript(()=>{
      window.qaEndOfTimeCues = 0;
      const NativeAudio = window.Audio;
      window.Audio = class extends NativeAudio {
        constructor(...args) {
          super(...args);
          this.addEventListener('playing',()=>{
            if (/sfx_endturn(?:[.-])/i.test(this.currentSrc || this.src) && this.duration>0) window.qaEndOfTimeCues++;
          });
        }
      };
    });
    await startLocal(page,2);
    const work = await enterLocal(page,{name:'Poutine Palace',district:'Main Street'});
    await dismissGreeting(work);
    for (let shift=0;shift<6;shift++) await button(work,'Work shift').click();
    await button(work,'Close venue').click();
    const shop = await enterLocal(page,shops[0]);
    await dismissGreeting(shop);
    const hours = page.locator('.hud .stats').getByText('6h',{exact:true});
    await hours.waitFor();
    const garbage = button(shop,'Eat From Garbage');
    const beforeCue = await page.evaluate(()=>window.qaEndOfTimeCues);
    for (let search=0;search<12;search++) await garbage.click();
    await page.locator('.hud .stats').getByText('0h',{exact:true}).waitFor();
    await page.waitForFunction(previous=>window.qaEndOfTimeCues===previous+1,beforeCue);
    assert.equal(await garbage.isDisabled(),true);
    assert.equal(await shop.isVisible(),true);
    const cash = await localCash(page);
    await localBuy(shop,shops[0]).click();
    assert.equal(await localCash(page),cash-400);
    assert.equal(await shop.isVisible(),true);
    assert.equal(await localReceipt(shop).isVisible(),true);
    await button(shop,'Close venue').click();
    await page.getByText('Pass to QA Second',{exact:true}).waitFor();
    assert.equal(await page.evaluate(()=>window.qaEndOfTimeCues),beforeCue+1);
  } finally {
    await browser.close();
  }
});
