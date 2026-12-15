import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import test from 'node:test';
import { browserDiagnostics, openBrowser } from './browser.mjs';

const URLToTest = process.env.FASTLANE_WEB_URL ?? 'http://127.0.0.1:5173/';
const town = JSON.parse(await readFile(new URL('../../packages/game-core/town-data.json', import.meta.url), 'utf8'));
const desktop = { width: 1440, height: 900 };
const portrait = { width: 390, height: 844 };
const landscape = { width: 844, height: 390 };
const sizes = [['desktop',desktop],['portrait',portrait],['narrow portrait',{width:320,height:700}],
  ['landscape',landscape],['short landscape',{width:640,height:320}]];
const button = (scope, name) => scope.getByRole('button', { name, exact: true });

async function start(page) {
  await page.goto(URLToTest);
  await button(page, 'Play on one screen').click();
  await page.getByRole('combobox', { name: 'Players', exact: true }).selectOption('1');
  await page.getByRole('textbox', { name: 'Player 1', exact: true }).fill('Venue QA');
  await page.getByRole('combobox', { name: 'Starting transport', exact: true }).selectOption('career');
  await button(page, 'Start game').click();
  await button(page, 'Ready').click();
}

async function visit(page, location, district, touch) {
  await page.getByRole('combobox', { name: 'Map view', exact: true }).selectOption({ label: district });
  const target = button(page, location.name);
  if (touch) await target.tap();
  else await target.click();
  const venue = page.getByRole('region', { name: `${location.name} venue`, exact: true });
  const travel = page.getByRole('dialog', { name: 'Travel review', exact: true });
  await travel.or(venue).first().waitFor();
  if (await travel.isVisible()) {
    await travel.getByRole('radio', { name: 'Chauffeur', exact: true }).check();
    await button(travel, 'Confirm trip').click();
  }
  await venue.waitFor();
  return venue;
}

async function assertFits(venue, page, label) {
  const [outer, panel] = await Promise.all([page.locator('main#board').boundingBox(), venue.boundingBox()]);
  assert(outer && panel, label);
  assert(panel.x >= outer.x-1 && panel.y >= outer.y-1 && panel.x+panel.width <= outer.x+outer.width+1 &&
    panel.y+panel.height <= outer.y+outer.height+1, `${label}: panel leaves the board`);
  const close = button(venue, 'Close venue');
  assert(await close.isVisible(), `${label}: close is inaccessible`);
}

test('Cinemeh and Best Buyish use free space below the HUD before scrolling', { timeout: 30_000 }, async () => {
  const browser = await openBrowser();
  try {
    const page = await browser.newPage({ viewport: desktop, reducedMotion: 'reduce' });
    await start(page);
    for (const [id, selection] of [['cinema', 'Watch'], ['best', 'Buy Chill Bill Fridge for']]) {
      await page.setViewportSize(desktop);
      const location = town.locations.find(location => location.id === id);
      const district = town.districts.find(district => district.id === location.district);
      const venue = await visit(page, location, district.name, false);
      const greeting = button(venue, 'Dismiss greeting');
      if (await greeting.isVisible()) await greeting.click();
      if (id === 'best') await venue.locator('[data-item="best-fridge"]').click();
      const action = id === 'cinema' ? venue.locator('[data-film]').first() : venue.getByRole('button', { name: new RegExp(`^${selection}`) });
      const layout = () => action.evaluate(control => {
        const panel = control.closest('.venue');
        const scroller = control.closest('.retail-venue .catalog, :is(.career-venue,.retail-venue) .right-rail-details') ?? panel.querySelector('.venue-content');
        const bounds = panel.getBoundingClientRect();
        const hud = document.querySelector('.hud').getBoundingClientRect();
        const actionBounds = control.getBoundingClientRect();
        const scrollBounds = scroller.getBoundingClientRect();
        return {
          gapBelowHud: bounds.top - hud.bottom,
          bottomMargin: window.innerHeight - bounds.bottom,
          overflow: scroller.scrollHeight - scroller.clientHeight,
          actionInside: actionBounds.top >= scrollBounds.top-1 && actionBounds.bottom <= scrollBounds.bottom+1,
          actionBounds:[actionBounds.top,actionBounds.bottom],scrollBounds:[scrollBounds.top,scrollBounds.bottom],
        };
      });
      const wide = await layout();
      assert(wide.gapBelowHud >= 10 && wide.bottomMargin >= 10, `${location.name}: ${JSON.stringify(wide)}`);
      assert(wide.actionInside, `${location.name}: ${JSON.stringify(wide)}`);
      if (id === 'cinema') assert(wide.overflow <= 1, `${location.name}: ${JSON.stringify(wide)}`);
      await page.setViewportSize({ width: 390, height: 560 });
      const compact = await layout();
      assert(compact.gapBelowHud >= 10 && compact.bottomMargin >= 10, `${location.name}: ${JSON.stringify(compact)}`);
      assert(compact.actionInside || compact.overflow > 0, location.name + ': ' + JSON.stringify(compact));
      if (!compact.actionInside) await action.evaluate(control=>control.scrollIntoView({block:'center',behavior:'instant'}));
      const scrolled = await layout();
      assert(scrolled.actionInside,`${location.name}: ${JSON.stringify(scrolled)}`);
      await button(venue, 'Close venue').click();
    }
  } finally {
    await browser.close();
  }
});

test('all 34 venues open through the live map and stay in bounds in desktop and phone layouts', { timeout: 180_000 }, async () => {
  const browser = await openBrowser();
  const visited = new Set();
  try {
    // Limit Chrome contention while retaining fresh games to avoid changing weekly market or road conditions.
    for (let offset = 0; offset < town.districts.length; offset += 2) {
      await Promise.all(town.districts.slice(offset,offset+2).map(async district => {
        const context = await browser.newContext({ viewport: desktop, hasTouch: true, reducedMotion: 'reduce',
          ignoreHTTPSErrors: new URL(URLToTest).protocol === 'https:' });
        try {
          const page = await context.newPage();
          page.setDefaultTimeout(8_000);
          const { errors } = browserDiagnostics(page);
          await start(page);
          const locations = town.locations.filter(location=>location.district === district.id);
          for (const [index, location] of locations.entries()) {
            await page.setViewportSize(index % 2 ? portrait : desktop);
            const venue = await visit(page,location,district.name,index % 2 !== 0);
            for (const [orientation, size] of sizes) {
              await page.setViewportSize(size);
              await assertFits(venue,page,`${location.name}, ${orientation}`);
            }
            await venue.locator('img[src]:not([hidden])').evaluateAll(images=>Promise.all(images.map(image=>image.decode())));
            visited.add(location.id);
            await button(venue, 'Close venue').click();
            await venue.waitFor({ state: 'hidden' });
          }
          assert.deepEqual(errors, [], district.name);
        } finally {
          await context.close();
        }
      }));
    }
    assert.deepEqual([...visited].sort(),town.locations.map(location=>location.id).sort());
  } finally {
    await browser.close();
  }
});
