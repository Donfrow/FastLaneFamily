import assert from 'node:assert/strict';
import { test } from 'node:test';
import { apply, beginWeek, createMatch, projectPublic, quoteTravel } from '../../packages/game-core/index.ts';
import atlas from '../../apps/web/map-data.json' with { type: 'json' };
import { openBrowser } from './browser.mjs';

const entry = process.env.FASTLANE_WEB_URL ?? 'http://127.0.0.1:5173/';
const button = (scope, name) => scope.getByRole('button', { name, exact: true });
const university = 'Bovine University';
const coffee = 'High Ground Coffee';
const south = 'Bare Necessities Strip Club';
const tom = 'Tom Hurtin’s';
const route = page => page.locator('[data-public-route="1"]');
const camera = page => page.getByRole('combobox', { name: 'Map view', exact: true });

// These are the junction chains selected by the original V1 map.
const southBridge = ['bare','south-se','industry-corner','industry-middle-west','industry-upper-west','retail-freight','tom'];
const southToUniversity = ['bare','south-se','main-se','ring-east','main-ne','tavern','poutine','main-campus','campus-link',
  'campus-sw','campus-nw','gated','uni'];
const universityToCoffee = ['uni','techno','hospital','campus-ne','campus-park-junction','campus-se','pizza'];

async function beginWalk(page, destination) {
  await button(page, destination).click();
  const dialog = page.getByRole('dialog', { name: 'Travel review', exact: true });
  await dialog.getByRole('radio', { name: 'Walk', exact: true }).check();
  await button(dialog, 'Confirm trip').click();
  await route(page).waitFor();
}

async function arrive(page, destination) {
  await page.clock.runFor(4000);
  await page.getByRole('region', { name: `${destination} venue`, exact: true }).waitFor();
  await button(page, 'Close venue').click();
}

const round = value => Number(Number(value).toFixed(4));

async function routeLegs(page) {
  const path = await route(page).getAttribute('d');
  const coordinates = path.match(/-?[\d.]+(?:e[+-]?\d+)?/gi).map(round);
  assert.equal(coordinates.length % 4, 0, path);
  return Array.from({ length: coordinates.length / 4 }, (_, index) => coordinates.slice(index * 4, index * 4 + 4));
}

async function assertStreetChain(page, frame, chain) {
  assert.equal(await page.locator('.map-frame').getAttribute('data-map'), frame);
  const points = chain.map(node => atlas[frame].points[node].map(round));
  assert.deepEqual(await routeLegs(page), points.slice(1).map((end, index) => [...points[index], ...end]));
}

async function assertPawnOnRoute(page) {
  const pawn = page.locator('[data-pawn="1"]');
  const value = await pawn.evaluate(element => {
    const x = Number(element.style.left.match(/([\d.]+)%/)?.[1]);
    const y = Number.parseFloat(element.style.top);
    const path = element.closest('.map-frame').querySelector('[data-public-route="1"]');
    const length = path.getTotalLength();
    const start = path.getPointAtLength(0);
    const end = path.getPointAtLength(length);
    const distances = Array.from({ length: 101 }, (_, sample) => {
      const point = path.getPointAtLength(length * sample / 100);
      return Math.hypot(point.x - x, point.y - y);
    });
    return { distance: Math.min(...distances), fromStart: Math.hypot(x - start.x, y - start.y),
      fromEnd: Math.hypot(x - end.x, y - end.y) };
  });
  assert(value.distance < 1 && value.fromStart > 1 && value.fromEnd > 1, JSON.stringify(value));
}

test('Local trips follow the V1 South Bridge and Campus junctions', { timeout: 60_000 }, async () => {
  const browser = await openBrowser();
  try {
    const page = await browser.newPage({ viewport: { width: 1366, height: 768 }, reducedMotion: 'no-preference' });
    page.setDefaultTimeout(8000);
    const errors = [];
    page.on('pageerror', error => errors.push(error.message));
    await page.clock.install({ time: new Date('2026-01-01T12:00:00Z') });
    await page.goto(entry);
    await button(page, 'Play on one screen').click();
    await page.getByRole('textbox', { name: 'Player 1', exact: true }).fill('Road Cedar');
    await page.getByRole('textbox', { name: 'Player 2', exact: true }).fill('Road Maple');
    await button(page, 'Start game').click();
    await button(page, 'Ready').click();

    await page.clock.pauseAt(await page.evaluate(() => Date.now() + 100));
    await camera(page).selectOption('city');
    await beginWalk(page, south);
    await arrive(page, south);

    await beginWalk(page, tom);
    await assertStreetChain(page, 'city', southBridge);
    await arrive(page, tom);
    await beginWalk(page, south);
    await assertStreetChain(page, 'city', southBridge.toReversed());
    await arrive(page, south);

    await beginWalk(page, university);
    await assertStreetChain(page, 'city', southToUniversity);
    await arrive(page, university);

    await camera(page).selectOption('campus');
    await beginWalk(page, coffee);
    await assertStreetChain(page, 'campus', universityToCoffee);
    await page.clock.runFor(600);
    await assertPawnOnRoute(page);
    await camera(page).selectOption('city');
    await assertStreetChain(page, 'city', universityToCoffee);
    await assertPawnOnRoute(page);
    await arrive(page, coffee);

    await camera(page).selectOption('campus');
    await beginWalk(page, university);
    await assertStreetChain(page, 'campus', universityToCoffee.toReversed());
    const forwardCampus = await routeLegs(page);
    await page.clock.runFor(100);
    // Re-render at the frozen clock time so both positions use the same instant.
    await camera(page).selectOption('city');
    await camera(page).selectOption('campus');
    await assertPawnOnRoute(page);
    const pawnBeforeRedirect = await page.locator('[data-pawn="1"]').getAttribute('style');
    await button(page, coffee).click();
    const redirected = await routeLegs(page);
    assert(redirected.length < forwardCampus.length, 'Redirect should start partway through the original edge');
    assert.deepEqual(redirected.at(-1).slice(2), forwardCampus[0].slice(0, 2));
    const pawnAfterRedirect = await page.locator('[data-pawn="1"]').getAttribute('style');
    const axes = style => [...style.matchAll(/([\d.]+)%/g)].map(match => Number(match[1]));
    const [beforeX, beforeY] = axes(pawnBeforeRedirect);
    const [afterX, afterY] = axes(pawnAfterRedirect);
    assert(Math.hypot(afterX - beforeX, afterY - beforeY) < 0.01,
      `The redirected pawn stays on the same road: ${[beforeX, beforeY]} to ${[afterX, afterY]}`);
    await arrive(page, coffee);
    await button(page, 'End Week').click();
    await page.getByRole('heading', { name: 'Pass to Road Maple', exact: true }).waitFor();
    assert.equal(await route(page).count(), 0);
    assert.equal(await page.locator('.hud .stats').count(), 0);
    await button(page, 'Ready').click();
    await page.locator('.hud').getByText('Road Maple', { exact: true }).waitFor();
    assert.deepEqual(errors, []);
  } finally {
    await browser.close();
  }
});

test('The TV City Map draws the same junction-by-junction public route', { timeout: 30_000 }, async () => {
  const state = beginWeek(createMatch({ names: ['Road Cedar', 'Road Maple'], mode: 'simultaneous', seed: 42 }));
  state.seats[0].location = 'bare';
  const quote = quoteTravel(state, 1, 'uni', 'walk');
  const startedAt = 10_000;
  const result = apply(state, {
    type: 'travel', destination: 'uni', mode: 'walk', quoteVersion: quote.version, seat: 1, week: state.week, id: 'test-route',
  }, startedAt);
  assert(result.receipt.ok, result.receipt.message);
  const game = projectPublic(result.state);
  const snapshot = { type: 'snapshot', role: 'display', mode: 'simultaneous', code: 'ROAD42', capacity: 2, revision: 1,
    serverTime: startedAt + 1000, game,
    seats: game.seats.map(({ id, name, portrait }) => ({ id, name, portrait, presence: 'connected' })) };

  const browser = await openBrowser();
  try {
    const page = await browser.newPage({ viewport: { width: 1366, height: 768 }, reducedMotion: 'no-preference' });
    await page.clock.setFixedTime(new Date(startedAt + 1000));
    await page.route('**/api/display', response => response.fulfill({ json: { snapshot } }));
    await page.goto(new URL('/display', entry).href);
    await route(page).waitFor();
    await assertStreetChain(page, 'city', southToUniversity);
    await assertPawnOnRoute(page);
    assert.equal(await page.locator('.hud .stats').count(), 0);
  } finally {
    await browser.close();
  }
});
