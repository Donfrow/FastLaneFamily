import assert from 'node:assert/strict';
import { once } from 'node:events';
import { setTimeout as delay } from 'node:timers/promises';
import { test } from 'node:test';
import { openBrowser } from './browser.mjs';
import { milestone } from '../fixtures/local-playable.mjs';

const lanOrigin = process.env.FASTLANE_LAN_URL;
const privateKeys = /"(?:cash|minutes|fare|ledger|receipts|recap)"\s*:/;
const button = (scope, name) => scope.getByRole('button', { name, exact: true });
const networkTimeout = 5000;
const debuggerTimeout = 2500;

async function debuggerCall(connection, method, parameters) {
  const deadline = new AbortController();
  try {
    return await Promise.race([
      connection.send(method, parameters),
      delay(debuggerTimeout, undefined, { signal: deadline.signal }).then(() => {
        throw new Error(`${method} did not respond within ${debuggerTimeout} ms`);
      }),
    ]);
  } finally {
    deadline.abort();
  }
}

async function debuggerEvent(connection, method, event) {
  const signal = AbortSignal.timeout(debuggerTimeout);
  const notice = once(connection, event, { signal }).catch(error => {
    throw new Error(`Waiting for ${event} after ${method} failed`, { cause: error });
  });
  const [[details]] = await Promise.all([notice, debuggerCall(connection, method)]);
  return details;
}

async function session(page) {
  const response = await page.request.get('/api/session', { timeout: networkTimeout });
  assert(response.ok(), `Session responded with HTTP ${response.status()}`);
  return (await response.json()).snapshot;
}

async function join(page, code, name) {
  await page.goto('/network');
  await page.getByLabel('Room code', { exact: true }).fill(code);
  await button(page, 'Find room').click();
  await page.getByLabel('Player name', { exact: true }).fill(name);
  await button(page, 'Join room').click();
  await page.getByText('Waiting for host to start', { exact: true }).waitFor();
}

async function waitForPublicArrival(host, seatId) {
  const limit = Date.now() + 6000;
  while (Date.now() < limit) {
    const view = await session(host);
    const seat = view.game?.seats.find(entry => entry.id === seatId);
    if (seat?.location === 'poutine' && !seat.trip) return view;
    await delay(50);
  }
  assert.fail('The host did not see the driver arrive while the renderer was paused.');
}

test('A LAN browser paused with the Chrome debugger resumes and reloads a paid trip settled once by the server', {
  timeout: 45000,
  skip: !lanOrigin && 'Set FASTLANE_LAN_URL to the published LAN origin',
}, async () => {
  const browser = await openBrowser();
  let debuggerSession;
  let rendererPaused = false;
  let host;
  let started = false;
  const baseURL = new URL(lanOrigin).origin;
  try {
    const options = { baseURL, ignoreHTTPSErrors: true, viewport: milestone.layouts.desktop };
    host = await browser.newPage(options);
    const driver = await browser.newPage({ ...options, viewport: milestone.layouts.portrait, hasTouch: true, isMobile: true });
    const observer = await browser.newPage(options);
    for (const page of [host, driver, observer]) page.setDefaultTimeout(7500);
    await host.goto('/');
    await host.getByRole('link', { name: 'Play at the same time', exact: true }).click();
    await host.getByLabel('Player capacity').selectOption('2');
    const creation = host.waitForResponse(response => new URL(response.url()).pathname === '/api/rooms');
    await button(host, 'Create room').click();
    const response = await creation;
    assert.equal(response.status(), 201);
    const { snapshot: { code } } = await response.json();
    await join(driver, code, 'QA Sleeping Driver');
    await join(observer, code, 'QA Awake Player');
    await button(host, 'Start game').click();
    started = true;
    await Promise.all([button(driver, 'End Week').waitFor(), button(observer, 'End Week').waitFor()]);
    const initial = await session(driver);
    const awakePlayer = (await session(observer)).player;

    debuggerSession = await driver.context().newCDPSession(driver);
    await debuggerCall(debuggerSession, 'Debugger.enable');
    await driver.evaluate(() => {
      window.resumeTravelTimer = 0;
      setInterval(() => { window.resumeTravelTimer++; }, 30);
    });
    await driver.getByRole('combobox', { name: 'Map view' }).selectOption({ label: 'Main Street' });
    await button(driver, 'Poutine Palace').tap();
    const review = driver.getByRole('dialog', { name: 'Travel review', exact: true });
    await review.getByRole('radio', { name: 'Rideshare', exact: true }).check();
    await review.getByText(/Fare \$13\.00/).waitFor();

    const travelResponse = driver.waitForResponse(reply => new URL(reply.url()).pathname === '/api/action' &&
      reply.request().postDataJSON()?.command?.type === 'travel');
    await button(review, 'Confirm trip').tap();
    const launch = await travelResponse;
    const sent = launch.request().postDataJSON();
    const original = await launch.json();
    assert.equal(original.receipt.ok, true);
    assert.equal(original.snapshot.player.trip.destination, 'poutine');
    assert.equal(original.snapshot.player.cash, initial.player.cash);
    assert.equal(original.snapshot.player.minutes, initial.player.minutes);

    // Pausing JavaScript provides measurable renderer suspension in headless Chrome.
    rendererPaused = true;
    const paused = await debuggerEvent(debuggerSession, 'Debugger.pause', 'Debugger.paused');
    const pausedAt = Date.now();
    const { callFrameId } = paused.callFrames[0];
    assert(pausedAt < original.snapshot.player.trip.endsAt, 'Renderer paused before the server trip deadline');
    const rendererTimer = async () => {
      const value = await debuggerCall(debuggerSession, 'Debugger.evaluateOnCallFrame', {
        callFrameId, expression: 'window.resumeTravelTimer', returnByValue: true,
      });
      assert.equal(typeof value.result.value, 'number');
      return value.result.value;
    };
    const timerAtPause = await rendererTimer();

    const arrival = await waitForPublicArrival(host, initial.seat);
    assert.equal(arrival.role, 'host');
    assert.doesNotMatch(JSON.stringify(arrival), privateKeys);
    const pausedPlayer = (await session(driver)).player;
    assert.equal(pausedPlayer.location, 'poutine');
    assert.equal(pausedPlayer.trip, undefined);
    assert.equal(pausedPlayer.cash, initial.player.cash - milestone.route.fare);
    assert.equal(pausedPlayer.minutes, initial.player.minutes - milestone.route.hours * 60);
    assert.equal(pausedPlayer.ledger.fares, milestone.route.fare);
    const other = (await session(observer)).player;
    assert.equal(other.location, awakePlayer.location);
    assert.equal(other.cash, awakePlayer.cash);
    assert.equal(other.minutes, awakePlayer.minutes);

    assert.equal(await rendererTimer(), timerAtPause, 'Controller timer stayed paused through arrival');
    await debuggerEvent(debuggerSession, 'Debugger.resume', 'Debugger.resumed');
    rendererPaused = false;
    assert(Date.now() >= original.snapshot.player.trip.endsAt, 'Renderer resumed after the server trip deadline');
    await driver.waitForFunction(previous => window.resumeTravelTimer > previous, timerAtPause);

    await driver.reload();
    await button(driver, 'End Week').waitFor();
    const replay = await driver.request.post('/api/action', { headers: { Origin: baseURL }, timeout: networkTimeout, data: sent });
    assert.equal(replay.status(), 200);
    assert.deepEqual((await replay.json()).receipt, original.receipt);
    const reloaded = (await session(driver)).player;
    assert.equal(reloaded.cash, pausedPlayer.cash);
    assert.equal(reloaded.minutes, pausedPlayer.minutes);
    assert.equal(reloaded.ledger.fares, milestone.route.fare);
    assert.equal(reloaded.location, 'poutine');

    await button(driver, 'End Week').click();
    await button(driver, 'Previous Week Recap').click();
    const recap = driver.getByRole('dialog', { name: 'Previous Week Recap', exact: true });
    await recap.getByText('$13.00', { exact: true }).waitFor();
    assert.equal((await session(driver)).player.recap.fares, milestone.route.fare);
    assert.equal((await session(host)).game.week, 1);
  } finally {
    try {
      if (rendererPaused) await debuggerCall(debuggerSession, 'Debugger.resume').catch(() => {});
      if (started) {
        let current = await session(host);
        for (const { id: seat } of current.seats) {
          if (current.game.phase === 'over') break;
          const response = await host.request.post('/api/host/kick', {
            headers: { Origin: baseURL }, timeout: networkTimeout, data: { seat, week: current.game.week },
          });
          assert(response.ok(), `Cleanup could not remove seat ${seat}: HTTP ${response.status()}`);
          current = (await response.json()).snapshot;
        }
        assert.equal(current.game.phase, 'over');
      }
    } finally {
      await browser.close();
    }
  }
});
