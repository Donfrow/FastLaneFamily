import assert from 'node:assert/strict';
import test from 'node:test';
import {openBrowser, screenshot} from './browser.mjs';
import {openReferenceServer} from './reference-server.mjs';

const entry = process.env.FASTLANE_WEB_URL ?? 'http://127.0.0.1:5173/';
const button = (scope, name) => scope.getByRole('button', {name, exact:true});
const profiles = [
  ['desktop', {width:1440, height:900}],
  ['phone', {width:390, height:844}],
];
const face = ['backgroundColor', 'color'];
const edge = ['borderTopColor', 'borderRightColor', 'borderBottomColor', 'borderLeftColor'];

async function appearance(locator, properties) {
  return locator.evaluate((node, keys) => {
    const style = getComputedStyle(node);
    return Object.fromEntries(keys.map(key => [key, style[key]]));
  }, properties);
}

async function compare(old, current, properties, label) {
  assert.deepEqual(await appearance(current, properties), await appearance(old, properties), label);
}

async function beginFrozen(page, url) {
  await page.goto(url + '/fewsters-in-the-fast-lane-vga.html');
  await page.locator('#players').selectOption('1');
  await page.locator('#profile').selectOption('career');
  await page.locator('#start-match').click();
  const ready = page.locator('#ready');
  for (let step = 0; step < 5 && await ready.isVisible(); step++) await ready.click();
  await page.locator('#open-phone').waitFor();
}

async function beginV2(page) {
  await page.goto(entry);
  await button(page, 'Play on one screen').click();
  await page.getByRole('combobox', {name:'Players', exact:true}).selectOption('1');
  await page.getByRole('combobox', {name:'Starting transport', exact:true}).selectOption('career');
  await button(page, 'Start game').click();
  await button(page, 'Ready').click();
}

async function capturePair(name, phase, frozen, current) {
  await screenshot(frozen, `vga-controls-${name}-v1-${phase}.png`);
  await screenshot(current, `vga-controls-${name}-v2-${phase}.png`);
}

for (const [name, viewport] of profiles) {
  test(`Frozen VGA control faces and live checkout at ${viewport.width} × ${viewport.height}`, {timeout:75_000}, async () => {
    const browser = await openBrowser();
    const reference = await openReferenceServer('reference/v1');
    try {
      const options = {viewport, ignoreHTTPSErrors:true, reducedMotion:'reduce'};
      const [frozen, current] = await Promise.all([browser.newPage(options), browser.newPage(options)]);
      for (const page of [frozen, current]) page.setDefaultTimeout(9_000);
      await Promise.all([beginFrozen(frozen, reference.url), beginV2(current)]);
      await compare(frozen.locator('#rest'), button(current, 'End Week'),
        [...face, 'borderTopStyle', 'borderTopWidth', 'borderTopColor'], 'End Week uses the slate and brass VGA face');
      await capturePair(name, 'board', frozen, current);

      await Promise.all([frozen.locator('#open-phone').click(), button(current, 'Phone').click()]);
      await compare(frozen.locator('#open-settings'), button(current, 'Game Settings'),
        [...face, ...edge, 'borderTopWidth', 'boxShadow'], 'Phone launcher tile has the violet and indigo VGA finish');
      await capturePair(name, 'phone', frozen, current);

      await frozen.locator('#open-settings').click();
      await frozen.locator('#confirm-travel-destination').check();
      await frozen.keyboard.press('Escape');
      await frozen.locator('#game-phone[open]').waitFor({state:'hidden'});
      await button(current, 'Close Phone').click();
      await current.getByRole('combobox', {name:'Map view', exact:true}).selectOption({label:'West End'});
      if (!await frozen.locator('#stop-dollar').isVisible()) {
        await frozen.locator('#map-city').click();
        await frozen.locator('#map-world .vga-district-link[data-destination=west]:visible').first().click();
      }
      await Promise.all([frozen.locator('#stop-dollar').click(), button(current, 'Dollarish').click()]);
      const review = current.getByRole('dialog', {name:'Travel review', exact:true});
      await compare(frozen.locator('#cancel-trip'), button(review, 'Cancel'), [...face, 'borderTopColor'],
        'Cancel uses the neutral VGA face');
      await capturePair(name, 'travel', frozen, current);
      await Promise.all([frozen.locator('#travel').click(), button(review, 'Confirm trip').click()]);

      const oldShop = frozen.locator('#shop-dialog[open]');
      const shop = current.getByRole('region', {name:'Dollarish venue', exact:true});
      await Promise.all([oldShop.waitFor(), shop.waitFor()]);
      if (await frozen.locator('#shop-greeting-close').isVisible()) await frozen.locator('#shop-greeting-close').click();
      if (await button(shop, 'Dismiss greeting').isVisible()) await button(shop, 'Dismiss greeting').click();
      await Promise.all([frozen.mouse.move(0,0), current.mouse.move(0,0)]);
      const oldFilters = oldShop.locator('#shop-filter-list');
      const newFilters = shop.locator('.retail-filters');
      await compare(button(oldFilters, 'All'), button(newFilters, 'All'),
        [...face, ...edge, 'boxShadow'], 'Selected Dollarish category has the frozen gold bevel');
      await compare(button(oldFilters, 'Single cans'), button(newFilters, 'Single cans'),
        [...face, ...edge], 'Unselected Dollarish category retains its dark bezel');

      const oldBuy = oldShop.locator('#shop-items [data-item="dollar-beans"]');
      const buy = button(shop, 'Buy Beans and Rocks for $4.00');
      await compare(oldBuy, buy, [...face, ...edge, 'backgroundSize', 'boxShadow'], 'Price button uses the enamel finish');
      await compare(oldShop.locator('.location-close'), button(shop, 'Close venue'),
        [...face, ...edge, 'boxShadow'], 'Dollarish close button keeps the storefront-specific finish');
      await capturePair(name, 'shop', frozen, current);

      await button(newFilters, 'Single cans').click();
      assert.equal(await button(newFilters, 'Single cans').getAttribute('aria-pressed'), 'true');
      await buy.click();
      await shop.locator('.purchase').getByText(/Bought 1 week of food of Beans and Rocks for \$4\.00/).waitFor();

      for (const [id, district, title] of [
        ['corner', 'Main Street', 'Corner Stop Convenience'],
        ['liquor', 'West End', 'Hops and Scotch'],
      ]) {
        await oldShop.locator('.location-close').click();
        await current.getByRole('button', {name:'Close venue', exact:true}).click();
        const frozenStop = frozen.locator(`#stop-${id}`);
        if (!await frozenStop.isVisible()) {
          await frozen.locator('#map-city').click();
        }
        await current.getByRole('combobox', {name:'Map view', exact:true}).selectOption({label:district});
        await Promise.all([frozenStop.click(), button(current, title).click()]);
        await Promise.all([frozen.locator('#travel').click(), button(review, 'Confirm trip').click()]);
        const venue = current.getByRole('region', {name:`${title} venue`, exact:true});
        await Promise.all([oldShop.waitFor(), venue.waitFor()]);
        if (await frozen.locator('#shop-greeting-close').isVisible()) await frozen.locator('#shop-greeting-close').click();
        if (await button(venue, 'Dismiss greeting').isVisible()) await button(venue, 'Dismiss greeting').click();
        await Promise.all([frozen.mouse.move(0,0), current.mouse.move(0,0)]);
        await compare(button(oldFilters, 'All'), button(venue.locator('.retail-filters'), 'All'),
          [...face, ...edge, 'boxShadow'], `${title} uses its own selected-category finish`);
        await compare(oldShop.locator('.location-close'), button(venue, 'Close venue'),
          [...face, ...edge, 'boxShadow'], `${title} uses its own close-button finish`);
        await capturePair(name, id, frozen, current);
      }
    } finally {
      await browser.close();
      reference.close();
    }
  });
}
