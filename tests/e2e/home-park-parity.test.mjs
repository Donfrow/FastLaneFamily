import assert from 'node:assert/strict';
import { test } from 'node:test';
import { beginWeek, createMatch, projectPlayer, projectPublic } from '../../packages/game-core/index.ts';
import { openBrowser } from './browser.mjs';

const entry = process.env.FASTLANE_WEB_URL ?? 'http://127.0.0.1:5173/';
const button = (scope, name) => scope.getByRole('button', { name, exact: true });
const desktop = { width: 1366, height: 768 };
const portrait = { width: 390, height: 844 };
const landscape = { width: 844, height: 390 };

async function start(page) {
  await page.goto(entry);
  await button(page, 'Play on one screen').click();
  await page.getByRole('textbox', { name: 'Player 1', exact: true }).fill('Park Cedar');
  await page.getByRole('textbox', { name: 'Player 2', exact: true }).fill('Park Maple');
  await button(page, 'Start game').click();
  await button(page, 'Ready').click();
}

async function visit(page, district, name) {
  await page.getByRole('combobox', { name: 'Map view', exact: true }).selectOption({ label: district });
  await button(page, name).click();
  const venue = page.getByRole('region', { name: `${name} venue`, exact: true });
  const review = page.getByRole('dialog', { name: 'Travel review', exact: true });
  await review.or(venue).first().waitFor();
  if (await review.isVisible()) {
    await review.getByRole('radio', { name: 'Walk', exact: true }).check();
    await button(review, 'Confirm trip').click();
  }
  await venue.waitFor();
  return venue;
}

async function assertFits(page, venue, inspector) {
  const [board, window, details] = await Promise.all([
    page.locator('main#board').boundingBox(), venue.boundingBox(), inspector.boundingBox(),
  ]);
  assert(board && window && details);
  const contains = (outer, inner) => inner.x >= outer.x - 1 && inner.y >= outer.y - 1 &&
    inner.x + inner.width <= outer.x + outer.width + 1 && inner.y + inner.height <= outer.y + outer.height + 1;
  assert(contains(board, window), 'The venue fits within the board');
  assert(contains(window, details), `Inspector ${JSON.stringify(details)} fits within venue ${JSON.stringify(window)}`);
  if (page.viewportSize().width >= 1000) {
    assert(details.x >= window.x + window.width / 2, 'The desktop inspector stays in the right rail');
  }
  assert(await button(venue, 'Close venue').isVisible());
}

test('Apartment rent and rental terms open in an inspector with private resident belongings', { timeout: 45_000 }, async () => {
  const browser = await openBrowser();
  try {
    const page = await browser.newPage({ viewport: desktop, hasTouch: true, reducedMotion: 'reduce' });
    page.setDefaultTimeout(8_000);
    await start(page);
    const home = await visit(page, 'West End', 'Slum Lord Apartments');
    const rentInfo = home.getByRole('complementary', { name: 'Pay Rent', exact: true });
    assert.equal(await rentInfo.count(), 0);
    await button(home, 'Pay Rent').click();
    await rentInfo.getByText(/Next rent:\s*Week 4/i).waitFor();
    await assertFits(page, home, rentInfo);
    const cash = () => page.locator('.hud').innerText().then(text => text.match(/Cash\s*\$[\d,.]+/)?.[0]);
    const balance = await cash();
    assert(balance);
    await button(rentInfo, 'Pay rent in advance').click();
    const review = page.getByRole('dialog', { name: /Review advance rent/i });
    await review.getByText(/\$1,?120\.00/).first().waitFor();
    await button(review, 'Cancel').click();
    await rentInfo.getByText(/Next rent:\s*Week 4/i).waitFor();
    assert.equal(await cash(), balance);
    await rentInfo.getByRole('button', { name: /dismiss|close/i }).click();
    await rentInfo.waitFor({ state: 'hidden' });
    await button(home, 'My Belongings').click();
    const belongings = page.getByRole('region', { name: 'My Belongings', exact: true });
    const all = button(belongings, 'All');
    await all.waitFor();
    const assertCategoryWidth = () => button(belongings, 'Entertainment').evaluate(control => {
      const rail = control.closest('.rail');
      const label = document.createRange();
      label.selectNodeContents(control);
      return rail.scrollWidth <= rail.clientWidth && label.getClientRects().length === 1;
    });
    assert(await assertCategoryWidth(), 'Desktop category label should fit on one line without horizontal scrolling');
    assert.equal(await all.getAttribute('aria-pressed'), 'true');
    await belongings.locator('.belongings-idle-portrait').waitFor();
    const preview = belongings.getByRole('complementary', { name: 'Belongings preview', exact: true });
    await preview.getByRole('img', { name: 'Basic fridge', exact: true }).waitFor();
    const fridge = belongings.getByRole('button', { name: /^Basic fridge/ });
    await fridge.click();
    await preview.getByRole('heading', { name: 'Basic fridge', exact: true }).waitFor();
    await preview.getByRole('img', { name: /^Portrait for/ }).waitFor();
    await page.keyboard.press('Escape');
    await preview.getByRole('heading', { name: 'Basic fridge', exact: true }).waitFor({ state: 'hidden' });
    assert(await fridge.evaluate(control => document.activeElement === control));
    await page.setViewportSize(portrait);
    assert(await assertCategoryWidth(), 'Phone category label should fit on one line without horizontal scrolling');
    await assertFits(page, belongings, preview);
    const [filters, items] = await Promise.all([belongings.locator('.rail').boundingBox(),
      belongings.getByRole('region', { name: 'Owned items' }).boundingBox()]);
    assert(filters && items && filters.y + filters.height <= items.y + 1);
    assert((await belongings.boundingBox()).width < 300);
    await button(belongings, 'Food').tap();
    await belongings.getByText('Nothing in food yet.', { exact: true }).waitFor();
    await button(belongings, 'Back to apartment').click();
    await button(home, 'Close venue').click();

    await page.setViewportSize(portrait);
    const visitor = await visit(page, 'Campus & Civic', 'Gated Community Apartments');
    const terms = visitor.getByRole('complementary', { name: 'Rental terms', exact: true });
    assert.equal(await terms.count(), 0);
    assert.equal(await button(visitor, 'My Belongings').count(), 0);
    await button(visitor, 'Rental terms').tap();
    const due = terms.getByText('Due now', { exact: true }).locator('xpath=following-sibling::dd[1]');
    assert.match(await due.innerText(), /\$1,?300\.00/);
    await terms.getByText('Week 4', { exact: true }).waitFor();
    await assertFits(page, visitor, terms);
    await page.setViewportSize({ width: 320, height: 640 });
    await assertFits(page, visitor, terms);
    await terms.getByRole('button', { name: /dismiss|close/i }).tap();
    await terms.waitFor({ state: 'hidden' });
    await button(visitor, 'Close venue').tap();
    await visitor.waitFor({ state: 'hidden' });
  } finally {
    await browser.close();
  }
});

test('Riverside actions share a compact row and replace or dismiss the titled result', { timeout: 45_000 }, async () => {
  const browser = await openBrowser();
  try {
    const page = await browser.newPage({ viewport: desktop, hasTouch: true, reducedMotion: 'reduce' });
    page.setDefaultTimeout(8_000);
    await start(page);
    const park = await visit(page, 'Campus & Civic', 'Riverside Park');
    await park.getByText('Relax by the river with no mugging risk.', { exact: true }).waitFor();
    const relax = button(park, 'Relax');
    const full = button(park, 'Relax for the rest of the week');
    const [regular, compact] = await Promise.all([relax.boundingBox(), full.boundingBox()]);
    assert(regular && compact && Math.abs(regular.y - compact.y) <= 2 && compact.x > regular.x &&
      compact.width < regular.width, `The full-week control is a compact icon beside Relax: ${JSON.stringify({ regular, compact })}`);

    await button(park, 'Eat From Garbage').click();
    const garbage = park.getByRole('complementary', { name: 'Eat From Garbage', exact: true });
    const image = garbage.getByRole('img', { name: 'Garbage can', exact: true });
    await image.waitFor();
    const [art, text] = await Promise.all([image.boundingBox(), garbage.getByRole('status').boundingBox()]);
    assert(art && text && art.y + art.height <= text.y + 1, 'The preview is above the result');
    await assertFits(page, park, garbage);
    await relax.click();
    const result = park.getByRole('complementary', { name: 'Relax', exact: true });
    await result.getByRole('status').waitFor();
    assert.equal(await image.count(), 0);
    await page.setViewportSize(landscape);
    await assertFits(page, park, result);
    await button(result, 'Dismiss result').tap();
    await result.waitFor({ state: 'hidden' });
    await relax.tap();
    await result.waitFor();
    await button(park, 'Dismiss park result').tap();
    await result.waitFor({ state: 'hidden' });
    await full.tap();
    const exhausted = park.getByRole('complementary', { name: 'Full Relax', exact: true });
    await exhausted.getByRole('status').waitFor();
    assert(await relax.isDisabled() && await full.isDisabled());
    await button(park, 'Close venue').tap();
    await page.getByRole('heading', { name: 'Pass to Park Maple', exact: true }).waitFor();
    assert.equal(await exhausted.count(), 0);
  } finally {
    await browser.close();
  }
});

test('A camp is visible to any West End Park visitor and resident supplies stay private', { timeout: 35_000 }, async () => {
  const browser = await openBrowser();
  try {
    for (const resident of [null, 2, 1]) {
      const state = beginWeek(createMatch({ names: ['Park Cedar', 'Park Maple'], mode: 'simultaneous', seed: 42 }));
      state.seats[0].location = 'west-park';
      if (resident) {
        state.seats[resident - 1].home = 'west-park';
        state.seats[resident - 1].housing.arrears = 123_456;
      }
      const game = projectPublic(state);
      assert(game.seats.every(seat => !Object.hasOwn(seat, 'home')));
      const snapshot = { type: 'snapshot', role: 'player', mode: 'simultaneous', code: 'PARK42', capacity: 2, revision: 1,
        serverTime: Date.now(), game, seat: 1, player: projectPlayer(state, 1),
        seats: game.seats.map(({ id, name, portrait }) => ({ id, name, portrait, presence: 'connected' })) };
      const page = await browser.newPage({ viewport: portrait, hasTouch: true, isMobile: true, reducedMotion: 'reduce' });
      try {
        await page.route('**/api/session', route => route.fulfill({ json: { snapshot } }));
        let live;
        await page.routeWebSocket('**/live', socket => { live = socket; });
        await page.goto(new URL('/network', entry).href);
        await page.locator('[data-pawn="1"]').waitFor();
        await page.locator('[data-pawn="2"]').waitFor();
        await button(page, 'Current Location').tap();
        const park = page.getByRole('region', { name: 'West End Park venue', exact: true });
        const scene = park.getByRole('img', { name: resident ? /canvas tent/i : /oval gravel path/i });
        await scene.evaluate(image => image.decode());
        const supplies = button(park, 'My Belongings');
        assert.equal(await supplies.count(), resident === 1 ? 1 : 0);
        if (resident === 1) {
          await park.getByText('No power at West End Park.', { exact: true }).waitFor();
        } else {
          assert.doesNotMatch(await park.textContent(), /No power|Rent arrears|\$1,?234\.56|Cold storage/);
        }
        if (resident === null) {
          assert(live, 'LAN revision socket should be open');
          for (const [index, home] of ['west-park', 'slum'].entries()) {
            state.seats[1].home = home;
            live.send(JSON.stringify({ ...snapshot, revision: index + 2, game: projectPublic(state) }));
            const description = home === 'west-park' ? /canvas tent/i : /oval gravel path/i;
            await park.getByRole('img', { name: description }).waitFor();
            assert.equal(await supplies.count(), 0);
            assert.doesNotMatch(await park.textContent(), /No power|Camp supplies|Cold storage/);
          }
        }
      } finally {
        await page.close();
      }
    }
  } finally {
    await browser.close();
  }
});
