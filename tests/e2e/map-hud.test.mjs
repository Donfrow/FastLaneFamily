import assert from 'node:assert/strict';
import { test } from 'node:test';
import { milestone } from '../fixtures/local-playable.mjs';
import { openBrowser, screenshot } from './browser.mjs';

const localEntry = process.env.FASTLANE_WEB_URL ?? 'http://127.0.0.1:5173/';
const lanEntry = process.env.FASTLANE_LAN_URL;
const desktop = { width: 1366, height: 768 };
const players = ['Map Clock Cedar', 'Map Clock Maple'];
const controls = '.map-status, .map-clocks';
const town = page => page.getByRole('region', { name: 'Town board', exact: true });
const button = (scope, name) => scope.getByRole('button', { name, exact: typeof name === 'string' });
const timeBar = page => page.locator('.map-clock-time progress');
const healthBar = page => page.locator('.map-clock-health progress');

async function assertNoMapHud(page) {
  await town(page).waitFor();
  assert.equal(await page.locator(controls).count(), 0);
}

async function assertMapHud(page, { name, cash = milestone.start.cash, elapsed = 0, health = 100 }) {
  const board = town(page);
  const week = board.locator('.map-week');
  await week.waitFor();
  assert.match(await week.innerText(), /^Week\s*:?\s*1$/);
  const cashText = (await board.locator('.map-cash').innerText()).replaceAll(',', '');
  assert.equal(cashText, `Cash $${(cash / 100).toFixed(2)}`);
  assert.equal(await page.locator('.map-player-name').innerText(), name);
  assert.equal(await timeBar(page).evaluate(progress => progress.max), 3600);
  assert.equal(await timeBar(page).evaluate(progress => progress.value), elapsed);
  const used = await page.locator('[data-map-time]').innerText();
  assert.match(used, /\/60h$/);
  assert((await timeBar(page).getAttribute('aria-valuetext')).startsWith(`${used} used this week`));
  if (health === null) {
    assert.equal(await healthBar(page).count(), 0);
  } else {
    assert.equal(await healthBar(page).evaluate(progress => progress.max), 100);
    assert.equal(await healthBar(page).evaluate(progress => progress.value), health);
  }
}

async function localSetup(page) {
  await page.goto(localEntry);
  await button(page, 'Play on one screen').click();
  for (const [index, name] of players.entries()) {
    await page.getByRole('textbox', { name: `Player ${index + 1}`, exact: true }).fill(name);
  }
  await button(page, 'Start game').click();
  await button(page, 'Ready').waitFor();
  await assertNoMapHud(page);
  await button(page, 'Ready').click();
}

async function placement(page, compact = false) {
  const board = town(page);
  const [viewport, shell, frame, status, footer] = await Promise.all([
    board.boundingBox(), board.locator('.map-shell').boundingBox(), board.locator('.map-frame').boundingBox(),
    board.locator('.map-status').boundingBox(), page.locator('.map-clocks').boundingBox(),
  ]);
  assert(viewport && shell && frame && status && footer);
  assert(status.x >= shell.x && status.x - shell.x <= 12, 'status stays at the left of the map shell');
  assert(status.y >= shell.y - 1 && status.y + status.height <= frame.y + 1, 'status fits above the map art');
  if (compact) {
    const hud = await page.locator('.hud').boundingBox();
    assert.equal(await page.locator('.hud + .map-clocks').count(), 1);
    assert(footer.y >= hud.y + hud.height - 1, 'clocks sit below the HUD');
    assert(footer.y + footer.height <= viewport.y + 1, 'clocks sit above the map viewport');
  } else {
    assert(footer.y >= frame.y + frame.height - 1, 'clocks sit below the map art');
    assert(footer.y + footer.height <= viewport.y + viewport.height + 1, 'clocks fit within the map viewport');
  }
}

async function hitCenter(locator) {
  await locator.waitFor();
  return locator.evaluate(element => {
    const { left, top, width, height } = element.getBoundingClientRect();
    const x = left + width / 2;
    const y = top + height / 2;
    return { x, y, hit: element.contains(document.elementFromPoint(x, y)) };
  });
}

test('the travel clock keeps the label, weekly total and progress bar in place as time advances', async () => {
  const browser = await openBrowser();
  try {
    const page = await browser.newPage({ viewport: desktop, reducedMotion: 'reduce' });
    await localSetup(page);
    for (const viewport of [desktop,{width:320,height:700}]) {
      await page.setViewportSize(viewport);
      await timeBar(page).waitFor();
      const samples = await page.locator('.map-clock-time').evaluate(clock => {
        const readout = clock.querySelector('[data-map-time]');
        const bar = clock.querySelector('progress');
        const initial = readout.textContent;
        const samples = ['30m/60h','11h 30m/60h','12h/60h','59h 59m/60h'].map(value => {
          readout.textContent = value;
          const total = document.createRange();
          total.setStart(readout.firstChild,value.indexOf('/'));
          total.setEnd(readout.firstChild,value.length);
          const labelBounds = readout.parentElement.getBoundingClientRect();
          const barBounds = bar.getBoundingClientRect();
          const totalBounds = total.getBoundingClientRect();
          return {
            layout:[labelBounds.x,labelBounds.width,barBounds.x,barBounds.width],
            totalX:totalBounds.x,totalRight:totalBounds.right,labelRight:labelBounds.right,
          };
        });
        readout.textContent = initial;
        return samples;
      });
      for (const sample of samples) {
        assert.deepEqual(sample.layout,samples[0].layout);
        assert(Math.abs(sample.totalX-samples[0].totalX) < 0.1,'The weekly total stays anchored');
        assert(sample.totalRight <= sample.labelRight,'The weekly total fits inside the label');
      }
    }
  } finally {
    await browser.close();
  }
});

test('local map HUD tracks travel, earnings, health visibility, and the private handoff', { timeout: 50_000 }, async () => {
  const browser = await openBrowser();
  try {
    const page = await browser.newPage({ viewport: desktop, ignoreHTTPSErrors: true, reducedMotion: 'reduce' });
    page.setDefaultTimeout(9_000);
    await localSetup(page);
    await assertMapHud(page, { name: players[0] });
    await placement(page);
    await screenshot(page, 'map-hud-desktop.png');

    await page.getByRole('combobox', { name: 'Map view', exact: true }).selectOption({ label: 'Main Street' });
    await assertMapHud(page, { name: players[0] });
    await placement(page);
    await button(page, milestone.destination).click();
    const travel = page.getByRole('dialog', { name: 'Travel review', exact: true });
    await travel.getByRole('radio', { name: /rideshare/i }).check();
    await button(travel, 'Confirm trip').click();
    const venue = page.getByRole('region', { name: `${milestone.destination} venue`, exact: true });
    await venue.waitFor();
    const cashAfterTravel = milestone.start.cash - milestone.route.fare;
    const minutesAfterTravel = milestone.route.hours * 60;
    await assertMapHud(page, { name: players[0], cash: cashAfterTravel, elapsed: minutesAfterTravel });
    await button(venue, 'Work shift').click();
    const cash = cashAfterTravel + milestone.shift.wage;
    const elapsed = minutesAfterTravel + milestone.shift.hours * 60;
    await assertMapHud(page, { name: players[0], cash, elapsed });
    await button(venue, 'Close venue').click();

    await button(page, 'Phone').click();
    await button(page.getByRole('dialog', { name: 'Phone', exact: true }), 'Game Settings').click();
    const settings = page.getByRole('dialog', { name: 'Game Settings', exact: true });
    await settings.getByRole('checkbox', { name: 'Show state values', exact: true }).uncheck();
    await button(settings, 'Back to Phone').click();
    await button(page.getByRole('dialog', { name: 'Phone', exact: true }), 'Close Phone').click();
    await assertMapHud(page, { name: players[0], cash, elapsed, health: null });

    await button(page, 'End Week').click();
    await button(page, 'Ready').waitFor();
    await assertNoMapHud(page);
    await button(page, 'Ready').click();
    await assertMapHud(page, { name: players[1], health: null });
  } finally {
    await browser.close();
  }
});

test('map HUD leaves the lower venue, district signs, and End Week reachable on compact screens', { timeout: 35_000 }, async () => {
  const browser = await openBrowser();
  try {
    const page = await browser.newPage({
      viewport: { width: 320, height: 700 }, hasTouch: true, isMobile: true,
      ignoreHTTPSErrors: true, reducedMotion: 'reduce',
    });
    page.setDefaultTimeout(9_000);
    await localSetup(page);
    assert.equal(await town(page).locator('.map-frame').getAttribute('data-map'), 'west');
    await button(town(page), 'Show City Map').tap();
    for (const size of [{ width: 320, height: 700 }, { width: 640, height: 320 }, { width: 820, height: 1180 }]) {
      await page.setViewportSize(size);
      await assertMapHud(page, { name: players[0] });
      await placement(page, true);
      await screenshot(page, `map-hud-${size.width}.png`);
      const board = town(page);
      const signs = board.locator('.city-district-links').getByRole('button');
      assert.equal(await signs.count(), 6);
      for (const sign of await signs.all()) {
        assert((await hitCenter(sign)).hit, `District sign is reachable at width ${size.width}`);
      }
      assert((await hitCenter(button(board, 'End Week'))).hit, 'End Week remains reachable');
      const lowerVenue = await hitCenter(button(board, 'Bare Necessities Strip Club'));
      assert(lowerVenue.hit, 'bottom-row venue remains reachable');
      await page.touchscreen.tap(lowerVenue.x, lowerVenue.y);
      const travel = page.getByRole('dialog', { name: 'Travel review', exact: true });
      await travel.getByRole('heading', { name: 'Travel to Bare Necessities Strip Club', exact: true }).waitFor();
      await button(travel, 'Cancel').tap();
      const showWest = await hitCenter(button(board.locator('.city-district-links'), 'Show West End'));
      await page.touchscreen.tap(showWest.x, showWest.y);
      assert.equal(await board.locator('.map-frame').getAttribute('data-map'), 'west');
      assert.equal(await board.locator('.camera').evaluate(camera => camera.contains(document.activeElement)), false);
      await button(board, 'Show City Map').tap();
      await button(board, 'Go Home').tap();
      const venue = page.getByRole('region', { name: /Apartments venue/ });
      await venue.waitFor();
      const [clocks, window] = await Promise.all([page.locator('.map-clocks').boundingBox(), venue.boundingBox()]);
      assert(clocks && window && clocks.y + clocks.height <= window.y, 'the venue starts below both meters');
      await button(venue, 'Close venue').tap();
      await button(board, 'Show City Map').tap();
    }
    for (const [label,key] of [['Music','music'],['Sound effects','sound']]) {
      assert.equal(await button(town(page),label).count(),0);
      const toggle = button(page.locator('header.hud'),label);
      await toggle.tap();
      assert.equal(await toggle.getAttribute('aria-pressed'), 'false');
      assert.equal(await page.evaluate(key => localStorage.getItem('flf-' + key), key), 'off');
    }
  } finally {
    await browser.close();
  }
});

async function join(page, code, name) {
  await page.goto('/network');
  await page.getByLabel('Room code', { exact: true }).fill(code);
  await button(page, 'Find room').click();
  await page.getByLabel('Player name', { exact: true }).fill(name);
  await button(page, 'Join room').click();
  await page.getByText('Waiting for host to start', { exact: true }).waitFor();
}

test('LAN map HUD belongs to the controller, never to the dedicated host or TV', {
  timeout: 45_000, skip: !lanEntry && 'Set FASTLANE_LAN_URL to a running FastLaneFamily server',
}, async () => {
  const browser = await openBrowser();
  try {
    const options = { baseURL: new URL(lanEntry).origin, viewport: desktop, ignoreHTTPSErrors: true, reducedMotion: 'reduce' };
    const [host, owner, peer] = await Promise.all([browser.newPage(options), browser.newPage(options), browser.newPage(options)]);
    for (const page of [host, owner, peer]) page.setDefaultTimeout(9_000);
    await host.goto('/');
    await host.getByRole('link', { name: 'Play at the same time', exact: true }).click();
    await host.getByLabel('Player capacity').selectOption('2');
    await host.getByLabel('Demo event').selectOption('protest');
    const created = host.waitForResponse(response => new URL(response.url()).pathname === '/api/rooms');
    await button(host, 'Create room').click();
    const { code } = (await (await created).json()).snapshot;
    await button(host, 'Enable TV display').click();
    const opening = host.context().waitForEvent('page');
    await host.getByRole('link', { name: 'Open TV display', exact: true }).click();
    const tv = await opening;
    tv.setDefaultTimeout(9_000);
    await tv.getByRole('heading', { name: `Room ${code}`, exact: true }).waitFor();
    await Promise.all([join(owner, code, players[0]), join(peer, code, players[1])]);
    await button(host, 'Start game').click();
    await Promise.all([button(owner, 'End Week').waitFor(), button(peer, 'End Week').waitFor()]);
    await Promise.all([host,tv].map(page => page.getByRole('heading', { name: 'Main Street protest', exact: true }).waitFor()));
    await assertMapHud(owner, { name: players[0] });
    await assertMapHud(peer, { name: players[1] });
    for (const page of [host, tv]) await assertNoMapHud(page);
    await button(owner, 'End Week').click();
    await owner.getByRole('heading', { name: 'Waiting for other players', exact: true }).waitFor();
    await assertNoMapHud(owner);
    await assertMapHud(peer, { name: players[1] });
    for (const page of [host, tv]) await assertNoMapHud(page);
  } finally {
    await browser.close();
  }
});

test('alternating LAN browsers only show the active seat map HUD', {
  timeout: 40_000, skip: !lanEntry && 'Set FASTLANE_LAN_URL to a running FastLaneFamily server',
}, async () => {
  const browser = await openBrowser();
  try {
    const options = { baseURL: new URL(lanEntry).origin, viewport: desktop, ignoreHTTPSErrors: true, reducedMotion: 'reduce' };
    const [creator, joiner] = await Promise.all([browser.newPage(options), browser.newPage(options)]);
    for (const page of [creator, joiner]) page.setDefaultTimeout(9_000);
    await creator.goto('/network?menu=1&play=turns');
    await creator.getByLabel('Player name', { exact: true }).fill(players[0]);
    const created = creator.waitForResponse(response => new URL(response.url()).pathname === '/api/rooms');
    await button(creator, 'Create room').click();
    const { code } = (await (await created).json()).snapshot;
    await join(joiner, code, players[1]);
    await button(creator, 'Start game').click();
    await button(creator, 'End Week').waitFor();
    await assertMapHud(creator, { name: players[0] });
    await assertNoMapHud(joiner);
    await button(creator, 'End Week').click();
    await button(joiner, 'End Week').waitFor();
    await assertMapHud(joiner, { name: players[1] });
    await assertNoMapHud(creator);
  } finally {
    await browser.close();
  }
});
