import assert from 'node:assert/strict';
import { test } from 'node:test';
import { openBrowser, screenshot } from './browser.mjs';

const localEntry = process.env.FASTLANE_WEB_URL ?? 'http://127.0.0.1:5173/';
const lanOrigin = process.env.FASTLANE_LAN_URL;
const gated = 'Gated Community Apartments';
const university = 'Bovine University';
const first = 'QA Map Cedar';
const second = 'QA Map Maple';
const desktop = { width: 1366, height: 768 };
const landscape = { width: 844, height: 390 };
const btn = (scope, name) => scope.getByRole('button', { name, exact: true });
const map = page => page.getByRole('region', { name: 'Town board', exact: true });
const camera = page => page.getByRole('combobox', { name: 'Map view', exact: true });
const review = page => page.getByRole('dialog', { name: 'Travel review', exact: true });
const cityDistricts = page => map(page).locator('.city-district-links');
const districts = [
  ['West End', 'west'], ['Main Street', 'main'], ['South End', 'night'],
  ['Campus & Civic', 'campus'], ['Retail Park', 'retail'], ['Industrial', 'industry'],
];

async function see(scope, text) {
  await scope.getByText(text, { exact: true }).first().waitFor();
}

async function clickCenter(page, target, touch = false) {
  await target.waitFor();
  const point = await target.evaluate(element => {
    const rect = element.getBoundingClientRect();
    const x = rect.x + rect.width / 2;
    const y = rect.y + rect.height / 2;
    const hit = document.elementFromPoint(x, y);
    return { x, y, correct: element.contains(hit), target: element.getAttribute('aria-label'),
      received: hit?.closest('button')?.getAttribute('aria-label') || hit?.tagName };
  });
  assert(point.correct, `${point.target} center at (${Math.round(point.x)}, ${Math.round(point.y)}) hits ${point.received}`);
  if (touch) await page.touchscreen.tap(point.x, point.y);
  else await page.mouse.click(point.x, point.y);
}

async function openReview(page, destination, touch = false) {
  await clickCenter(page, btn(map(page), destination), touch);
  const panel = review(page);
  await panel.getByRole('heading', { name: `Travel to ${destination}`, exact: true }).waitFor();
  return panel;
}

async function cancel(page) {
  await btn(review(page), 'Cancel').click();
  await review(page).waitFor({ state: 'hidden' });
}

async function playLocal(page) {
  await page.goto(localEntry);
  await btn(page, 'Play on one screen').click();
  await page.getByRole('textbox', { name: 'Player 1', exact: true }).fill(first);
  await page.getByRole('textbox', { name: 'Player 2', exact: true }).fill(second);
  await btn(page, 'Start game').click();
  await btn(page, 'Ready').click();
}

async function statsText(page) {
  return page.locator('.hud .stats').innerText();
}

async function assertViewport(page, size) {
  assert.deepEqual(await page.evaluate(() => ({ width: innerWidth, height: innerHeight })), size);
}

async function signs(page, touch = false) {
  await camera(page).selectOption({ label: 'West End' });
  const before = await statsText(page);
  const position = await map(page).locator('[data-pawn="1"]').getAttribute('style');
  await clickCenter(page, btn(map(page), 'Show Main Street'), touch);
  assert.equal(await camera(page).inputValue(), 'main');
  assert(await camera(page).evaluate(select => select === document.activeElement));
  assert.equal(await review(page).count(), 0);
  await clickCenter(page, btn(map(page), 'Show West End'), touch);
  assert.equal(await camera(page).inputValue(), 'west');
  assert(await camera(page).evaluate(select => select === document.activeElement));
  assert.equal(await map(page).locator('[data-pawn="1"]').getAttribute('style'), position);
  assert.equal(await statsText(page), before);
}

async function citySigns(page, touch = false) {
  await camera(page).selectOption({ label: 'City Map' });
  const baseline = await statsText(page);
  const pawn = map(page).locator('[data-pawn="1"]');
  const position = await pawn.getAttribute('style');
  assert.equal(await cityDistricts(page).getByRole('button').count(), districts.length);
  await screenshot(page, `city-district-links-${page.viewportSize().width}.png`);
  for (const [name, id] of districts) {
    await clickCenter(page, btn(cityDistricts(page), `Show ${name}`), touch);
    assert.equal(await camera(page).inputValue(), id);
    assert(await camera(page).evaluate(select => select === document.activeElement));
    assert.equal(await review(page).count(), 0);
    assert.equal(await statsText(page), baseline);
    await btn(map(page), 'Show City Map').click();
    assert.equal(await pawn.getAttribute('style'), position);
  }
  if (!touch) {
    const district = btn(cityDistricts(page), 'Show Campus & Civic');
    await district.focus();
    await page.keyboard.press('Enter');
    assert.equal(await camera(page).inputValue(), 'campus');
    assert(await camera(page).evaluate(select => select === document.activeElement));
  }
}

async function shopSigns(page) {
  await camera(page).selectOption({ label: 'West End' });
  const travel = await openReview(page, 'Dollarish', true);
  await btn(travel, 'Confirm trip').tap();
  const store = page.getByRole('region', { name: 'Dollarish venue', exact: true });
  await store.waitFor();
  const greeting = btn(store, 'Dismiss greeting');
  if (await greeting.isVisible()) await greeting.tap();
  const beans = store.getByRole('button', { name: /^Beans and Rocks/ });
  await beans.tap();
  assert.equal(await beans.getAttribute('aria-pressed'), 'true');
  const before = await statsText(page);
  await camera(page).selectOption({ label: 'Main Street' });
  await store.waitFor({ state: 'hidden' });
  for (const [label, value] of [['Show West End', 'west'], ['Show Main Street', 'main']]) {
    await clickCenter(page, btn(map(page), label), true);
    assert.equal(await camera(page).inputValue(), value);
    assert.equal(await review(page).count(), 0);
    assert.equal(await statsText(page), before);
  }
}

test('Local desktop map sends Gated and Bovine clicks to their own reviews', { timeout: 55_000 }, async () => {
  const browser = await openBrowser();
  try {
    const page = await browser.newPage({ viewport: desktop, reducedMotion: 'reduce',
      ignoreHTTPSErrors: new URL(localEntry).protocol === 'https:' });
    page.setDefaultTimeout(8_000);
    const errors = [];
    page.on('pageerror', error => errors.push(error.message));
    await playLocal(page);
    await assertViewport(page, desktop);
    const baseline = await statsText(page);
    for (const view of ['City Map', 'Campus & Civic']) {
      await camera(page).selectOption({ label: view });
      for (const destination of [gated, university]) {
        await openReview(page, destination);
        await cancel(page);
        assert.equal(await statsText(page), baseline);
      }
    }
    await signs(page);
    await citySigns(page);
    assert.deepEqual(errors, []);
  } finally {
    await browser.close();
  }
});

test('Local touch hits both lots at 390 and 320 pixels and preserves review through rotation and handoff', { timeout: 75_000 }, async () => {
  const browser = await openBrowser();
  try {
    for (const viewport of [{ width: 390, height: 844 }, { width: 320, height: 700 }]) {
      const page = await browser.newPage({ viewport, hasTouch: true, isMobile: true, reducedMotion: 'reduce',
        ignoreHTTPSErrors: new URL(localEntry).protocol === 'https:' });
      page.setDefaultTimeout(8_000);
      const errors = [];
      page.on('pageerror', error => errors.push(error.message));
      await playLocal(page);
      await assertViewport(page, viewport);
      const baseline = await statsText(page);
      if (viewport.width === 320) await citySigns(page, true);
      for (const view of ['City Map', 'Campus & Civic']) {
        await camera(page).selectOption({ label: view });
        for (const destination of [gated, university]) {
          await openReview(page, destination, true);
          await cancel(page);
        }
      }
      await camera(page).selectOption({ label: 'City Map' });
      const pending = await openReview(page, gated, true);
      await pending.getByRole('radio', { name: 'Rideshare', exact: true }).check();
      const quote = await pending.locator('.review-content p').allTextContents();
      assert(quote.some(line => /Fare\s+\$(?!0\.00)/.test(line)), quote.join('\n'));
      await page.setViewportSize(landscape);
      await assertViewport(page, landscape);
      assert(await pending.getByRole('radio', { name: 'Rideshare', exact: true }).isChecked());
      assert.deepEqual(await pending.locator('.review-content p').allTextContents(), quote);
      assert.equal(await statsText(page), baseline);
      await screenshot(page, `map-destinations-rotate-${viewport.width}.png`);
      await cancel(page);
      if (viewport.width === 320) {
        await page.setViewportSize({ width: 640, height: 320 });
        await citySigns(page, true);
        await page.setViewportSize(landscape);
      }
      for (const destination of [gated, university]) {
        await openReview(page, destination, true);
        await cancel(page);
      }

      await btn(page, 'End Week').tap();
      await see(page, `Pass to ${second}`);
      assert.equal(await map(page).locator('[data-go]').count(), 0);
      assert.equal(await cityDistricts(page).count(), 0);
      assert.doesNotMatch(await page.locator('main#board').textContent(), /Travel to|Cash\s*\$|Fare\s*\$/);
      await btn(page, 'Ready').tap();
      await camera(page).selectOption({ label: 'City Map' });
      await openReview(page, university, true);
      await cancel(page);
      if (viewport.width === 390) {
        await page.setViewportSize(viewport);
        await assertViewport(page, viewport);
        await shopSigns(page);
      }
      assert.deepEqual(errors, []);
      await page.context().close();
    }
  } finally {
    await browser.close();
  }
});

async function session(page) {
  const response = await page.request.get('/api/session');
  assert.equal(response.status(), 200);
  return (await response.json()).snapshot;
}

test('LAN controller targets the correct campus lots while the public host map follows arrival', {
  timeout: 75_000,
  skip: !lanOrigin && 'Set FASTLANE_LAN_URL to the deployed LAN origin',
}, async () => {
  const browser = await openBrowser();
  try {
    const baseURL = new URL(lanOrigin).origin;
    const options = { baseURL, ignoreHTTPSErrors: true, viewport: desktop, reducedMotion: 'reduce' };
    const host = await browser.newPage(options);
    const owner = await browser.newPage({ ...options, viewport: { width: 390, height: 844 }, hasTouch: true, isMobile: true });
    const guest = await browser.newPage(options);
    const errors = [];
    for (const page of [host, owner, guest]) {
      page.setDefaultTimeout(10_000);
      page.on('pageerror', error => errors.push(error.message));
    }
    await host.goto(baseURL);
    await host.getByRole('link', { name: 'Play at the same time', exact: true }).click();
    await host.getByLabel('Player capacity').selectOption('2');
    const created = host.waitForResponse(response => new URL(response.url()).pathname === '/api/rooms');
    await btn(host, 'Create room').click();
    const { snapshot: { code } } = await (await created).json();
    for (const [page, name] of [[owner, first], [guest, second]]) {
      await page.goto('/network');
      await page.getByLabel('Room code', { exact: true }).fill(code);
      await btn(page, 'Find room').click();
      await page.getByLabel('Player name', { exact: true }).fill(name);
      await btn(page, 'Join room').click();
      await see(page, 'Waiting for host to start');
    }
    await btn(host, 'Start game').click();
    await btn(owner, 'End Week').waitFor();
    await assertViewport(owner, { width: 390, height: 844 });
    assert(await map(host).isVisible());
    assert.equal(await map(host).getByRole('button').count(), 0);
    const initial = (await session(owner)).player;
    await signs(owner, true);
    await camera(owner).selectOption({ label: 'City Map' });
    await clickCenter(owner, btn(cityDistricts(owner), 'Show Campus & Civic'), true);
    assert.equal(await camera(owner).inputValue(), 'campus');
    const sameLocation = (await session(owner)).player;
    assert.equal(sameLocation.location, initial.location);
    assert.equal(sameLocation.cash, initial.cash);
    assert.equal(sameLocation.minutes, initial.minutes);

    await camera(owner).selectOption({ label: 'City Map' });
    await openReview(owner, university, true);
    await cancel(owner);
    const gatedReview = await openReview(owner, gated, true);
    const response = owner.waitForResponse(reply => new URL(reply.url()).pathname === '/api/action' &&
      reply.request().postDataJSON()?.command?.type === 'travel');
    await btn(gatedReview, 'Confirm trip').tap();
    const travel = await response;
    assert.equal(travel.request().postDataJSON().command.destination, 'gated');
    assert((await travel.json()).receipt.ok);
    const apartment = owner.getByRole('region', { name: `${gated} venue`, exact: true });
    await apartment.waitFor();
    assert.equal((await session(host)).game.seats.find(seat => seat.id === 1).location, 'gated');
    assert.equal((await session(guest)).player.location, initial.location);
    assert.deepEqual((await session(host)).game.seats.map(seat => seat.location), ['gated', 'slum']);
    assert.doesNotMatch(JSON.stringify(await session(host)), /"(?:cash|minutes|quoteVersion|fare|tripId)"\s*:/);
    await btn(apartment, 'Close venue').tap();
    await apartment.waitFor({ state: 'hidden' });
    await camera(owner).selectOption({ label: 'Campus & Civic' });
    await openReview(owner, university, true);
    await cancel(owner);
    assert(await map(host).isVisible());
    assert.equal(await map(host).getByRole('button').count(), 0);
    assert.deepEqual(errors, []);

    for (const name of [first, second]) {
      const kick = btn(host, `Kick player ${name}`);
      await kick.click();
      await btn(host, 'Confirm kick').click();
      await kick.waitFor({ state: 'hidden' });
    }
  } finally {
    await browser.close();
  }
});
