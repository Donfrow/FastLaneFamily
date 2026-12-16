import assert from 'node:assert/strict';
import { test } from 'node:test';
import { openBrowser } from './browser.mjs';

const web = process.env.FASTLANE_WEB_URL ?? 'http://127.0.0.1:5173/';
const lan = process.env.FASTLANE_LAN_URL;
const desktop = { viewport: { width: 1366, height: 768 }, ignoreHTTPSErrors: true };
const landscape = { ...desktop, viewport: { width: 640, height: 320 }, isMobile: true, hasTouch: true };
const button = (scope, name) => scope.getByRole('button', { name, exact: typeof name === 'string' });
const dialog = (page, name) => page.getByRole('dialog', { name, exact: true });
const primary = page => page.locator('main#board');

async function startLocal(page, { advanced = false } = {}) {
  await page.goto(web);
  await button(page, 'Play on one screen').click();
  await page.getByRole('textbox', { name: 'Player 1', exact: true }).fill('QA Cedar');
  await page.getByRole('textbox', { name: 'Player 2', exact: true }).fill('QA Maple');
  if (advanced) await page.getByLabel('Advanced food mode', { exact: true }).check();
  await button(page, 'Start game').click();
  await button(page, 'Ready').click();
}

async function visit(page, district, name, mode) {
  const close = button(page, 'Close venue');
  if (await close.isVisible()) {
    await close.click();
    await close.waitFor({state:'hidden'});
  }
  await page.getByRole('combobox', { name: 'Map view', exact: true }).selectOption({ label: district });
  await button(page, name).click();
  const venue = page.getByRole('region', { name: `${name} venue`, exact: true });
  const confirm = button(page, 'Confirm trip');
  await confirm.or(venue).first().waitFor();
  if (await confirm.isVisible()) {
    if (mode) await dialog(page, 'Travel review').getByRole('radio', { name: mode, exact: true }).check();
    await confirm.click();
  }
  await venue.waitFor();
  return venue;
}

async function choose(venue, name) {
  const dismiss = button(venue, 'Dismiss greeting');
  if (await dismiss.isVisible()) await dismiss.click();
  await button(venue, name).click();
}

async function testScroll(locator) {
  return locator.evaluate(node => {
    const extent = node.scrollHeight - node.clientHeight;
    node.scrollTop = extent;
    return { extent, offset: node.scrollTop };
  });
}

async function scrollCheck(locator) {
  const measurement = await testScroll(locator);
  assert(measurement.extent >= 4, `Expected the actual venue pane to overflow: ${JSON.stringify(measurement)}`);
  assert(measurement.offset >= 4, 'The real content must be scrollable');
  return measurement.offset;
}

const scrollTop = locator => locator.evaluate(node => node.scrollTop);

async function acrossPhone(page) {
  await button(page, 'Phone').click();
  await button(dialog(page, 'Phone'), 'Game Settings').click();
  await button(dialog(page, 'Game Settings'), 'Back to Phone').click();
  await button(dialog(page, 'Phone'), 'Close Phone').click();
}

async function buy(page, venue, id, label, amount) {
  await venue.locator(`[data-item="${id}"]`).click();
  await button(venue, `Buy ${label} for ${amount}`).click();
  const receipt = venue.locator('.purchase');
  await receipt.getByText(`Bought ${label} for ${amount}`, { exact: false }).waitFor();
  return receipt;
}

test('Cinemeh idle film rotation keeps the live listing focused and keyboard Enter opens its details', { timeout: 35_000 }, async () => {
  const browser = await openBrowser();
  try {
    const page = await browser.newPage(desktop);
    page.setDefaultTimeout(8_000);
    await startLocal(page);
    const cinema = await visit(page, 'Main Street', 'Cinemeh');
    const firstFilm = cinema.locator('[data-service-option]').first();
    const firstFilmId = await firstFilm.getAttribute('data-service-option');
    const poster = cinema.locator('.right-rail .item-art');
    const previousPoster = await poster.getAttribute('src');
    await firstFilm.focus();
    await page.waitForFunction(url => document.querySelector('.venue[data-venue="cinema"] .item-art')?.getAttribute('src') !== url, previousPoster);
    assert.equal(await page.evaluate(() => document.activeElement?.getAttribute('data-service-option')), firstFilmId);
    await page.keyboard.press('Enter');
    assert.equal(await firstFilm.getAttribute('aria-pressed'), 'true');
    await cinema.locator('[data-film]').first().waitFor();
  } finally {
    await browser.close();
  }
});

test('Wallymart overflow receipt survives phone settings and disappears at the private handoff', { timeout: 60_000 }, async () => {
  const browser = await openBrowser();
  try {
    const page = await browser.newPage(landscape);
    page.setDefaultTimeout(9_000);
    await startLocal(page, { advanced: true });
    const shop = await visit(page, 'Retail Park', 'Wallymart');
    await choose(shop, 'Food');
    await buy(page, shop, 'wally-box-dinner', 'Dinner In a Box', '$16.00');
    const receipt = await buy(page, shop, 'wally-salad', 'Fridge Door Fusilli', '$14.00');
    assert.match(await receipt.innerText(), /4\/2/);
    const before = await receipt.innerText();
    await page.setViewportSize({width:375,height:280});
    const offset = await scrollCheck(receipt);
    await acrossPhone(page);
    assert.equal(await receipt.innerText(), before);
    assert.equal(await scrollTop(receipt), offset);
    assert(await primary(page).getByRole('button', { name: 'End Week', exact: true }).isVisible());
    await button(page, 'End Week').click();
    await page.getByText('Pass to QA Maple', { exact: true }).waitFor();
    assert.equal(await page.locator('.purchase, .hud .stats, .right-rail').count(), 0);
    assert.doesNotMatch(await primary(page).innerText(), /Fridge Door Fusilli|Dinner In a Box|\$\d/);
    await button(page, 'Ready').click();
    await page.setViewportSize(landscape.viewport);
    const freshShop = await visit(page, 'Retail Park', 'Wallymart');
    assert.equal(await freshShop.locator('.purchase').count(), 0);
    await button(freshShop, 'Dismiss greeting').waitFor();
  } finally {
    await browser.close();
  }
});

async function simultaneous(browser, { advanced = false } = {}) {
  const baseURL = new URL(lan).origin;
  const [host, owner, peer] = await Promise.all([desktop, landscape, desktop].map(options => browser.newPage({ ...options, baseURL })));
  for (const page of [host, owner, peer]) page.setDefaultTimeout(9_000);
  await host.goto('/');
  await host.getByRole('link', { name: 'Play at the same time', exact: true }).click();
  await host.getByLabel('Player capacity').selectOption('2');
  if (advanced) await host.getByLabel('Advanced food mode', { exact: true }).check();
  const created = host.waitForResponse(reply => new URL(reply.url()).pathname === '/api/rooms');
  await button(host, 'Create room').click();
  const { snapshot: { code } } = await (await created).json();
  for (const [page, name] of [[owner, 'QA Hazel'], [peer, 'QA Alder']]) {
    await page.goto('/network');
    await page.getByLabel('Room code', { exact: true }).fill(code);
    await button(page, 'Find room').click();
    await page.getByLabel('Player name', { exact: true }).fill(name);
    await button(page, 'Join room').click();
    await page.getByText('Waiting for host to start', { exact: true }).waitFor();
  }
  await button(host, 'Start game').click();
  await Promise.all([owner, peer].map(page => button(page, 'End Week').waitFor()));
  return { host, owner, peer };
}

test('Dollarish keeps the focused product through a native reduced-motion change without pinning it early', { timeout: 40_000 }, async () => {
  const browser = await openBrowser();
  try {
    const page = await browser.newPage(desktop);
    page.setDefaultTimeout(9_000);
    await startLocal(page);
    const shop = await visit(page, 'West End', 'Dollarish');
    await choose(shop, 'Single cans');
    const beans = shop.locator('[data-item="dollar-beans"]');
    const oldRow = await beans.elementHandle();
    assert.equal(await beans.getAttribute('aria-pressed'), 'false');
    await beans.focus();
    await page.emulateMedia({ reducedMotion: 'reduce' });
    await page.waitForFunction(node => !node.isConnected, oldRow);
    assert(await beans.evaluate(node => node === document.activeElement));
    assert.equal(await beans.getAttribute('aria-pressed'), 'false');
    await page.keyboard.press('Enter');
    assert.equal(await beans.getAttribute('aria-pressed'), 'true');
    await button(shop, 'Buy Beans and Rocks for $4.00').waitFor();
  } finally {
    await browser.close();
  }
});

test('A Wallymart receipt keeps its offset through a remote controller update and resets when replaced', { timeout: 65_000, skip: !lan }, async () => {
  const browser = await openBrowser();
  try {
    const { host, owner, peer } = await simultaneous(browser, { advanced: true });
    const shop = await visit(owner, 'Retail Park', 'Wallymart');
    await choose(shop, 'Food');
    await buy(owner, shop, 'wally-box-dinner', 'Dinner In a Box', '$16.00');
    const receipt = await buy(owner, shop, 'wally-salad', 'Fridge Door Fusilli', '$14.00');
    const pinned = shop.locator('[data-item="wally-salad"]');
    const otherProduct = shop.locator('[data-item="wally-box-dinner"]');
    await owner.setViewportSize({width:375,height:280});
    await otherProduct.focus();
    const offset = await scrollCheck(receipt);
    const previousReceipt = await receipt.elementHandle();
    const peerShop = await visit(peer, 'Main Street', 'Poutine Palace');
    await owner.waitForFunction(node => !node.isConnected, previousReceipt);
    assert.equal(await scrollTop(receipt), offset);
    assert(await otherProduct.evaluate(node => node === document.activeElement));
    assert.equal(await otherProduct.getAttribute('aria-pressed'), 'false');
    assert.equal(await pinned.getAttribute('aria-pressed'), 'true');
    assert.equal(await peerShop.locator('.purchase').count(), 0);
    const publicSnapshot = await (await host.request.get('/api/session')).json();
    assert.doesNotMatch(JSON.stringify(publicSnapshot), /Fridge Door Fusilli|"cash"|"minutes"|"purchases"/);
    const replaced = await buy(owner, shop, 'wally-box-dinner', 'Dinner In a Box', '$16.00');
    assert.match(await replaced.innerText(), /6\/2/);
    assert.equal(await scrollTop(replaced), 0);
    await scrollCheck(replaced);
    await owner.setViewportSize(landscape.viewport);
    const corner = await visit(owner, 'Main Street', 'Corner Stop Convenience');
    assert.equal(await corner.locator('.purchase').count(), 0);
    assert.equal(await corner.locator('[data-item][aria-pressed="true"]').count(), 0);
    assert.equal(await scrollTop(corner.locator('.right-rail')), 0);
    await button(corner, 'Dismiss greeting').waitFor();
  } finally {
    await browser.close();
  }
});

test('An exposed map link during retail retains the cash, selected item, and receipt after discarded paid travel', { timeout: 50_000 }, async () => {
  const browser = await openBrowser();
  try {
    const page = await browser.newPage({ ...desktop, reducedMotion: 'reduce' });
    page.setDefaultTimeout(8_000);
    await startLocal(page, { advanced: true });
    const shop = await visit(page, 'West End', 'Dollarish');
    await choose(shop, 'Single cans');
    const receipt = await buy(page, shop, 'dollar-beans', 'Beans and Rocks', '$4.00');
    const previousReceipt = await receipt.innerText();
    const before = await page.locator('.hud .stats').innerText();
    const exposed = await page.locator('.destination').evaluateAll(nodes => {
      const fractions = [0.5, 0.875, 0.125];
      const nearby = [[0, 0], [-8, 0], [8, 0], [0, -8], [0, 8]];
      for (const node of nodes) {
        if (node.dataset.go === 'dollar') continue;
        const { x, y, width, height } = node.getBoundingClientRect();
        for (const relativeX of fractions) {
          for (const relativeY of fractions) {
            const left = x + width * relativeX;
            const top = y + height * relativeY;
            if (nearby.every(([dx, dy]) => node.contains(document.elementFromPoint(left + dx, top + dy)))) {
              return { x: left, y: top };
            }
          }
        }
      }
      return null;
    });
    assert(exposed, 'A different building remains exposed on the in-game map');
    const endWeek = primary(page).getByRole('button', { name: 'End Week', exact: true });
    assert(await endWeek.isEnabled());
    await page.mouse.click(exposed.x, exposed.y);
    const review = dialog(page, 'Travel review');
    await review.getByRole('radio', { name: 'Rideshare', exact: true }).check();
    assert(await endWeek.isDisabled());
    await button(review, 'Cancel').click();
    assert(await endWeek.isEnabled());
    assert.equal(await page.locator('.hud .stats').innerText(), before);
    assert.equal(await receipt.innerText(), previousReceipt);
    assert.equal(await shop.locator('[data-item="dollar-beans"]').getAttribute('aria-pressed'), 'true');
  } finally {
    await browser.close();
  }
});

test('Bovine right rail stays at its inspected prerequisite through peer travel and phone settings', { timeout: 60_000, skip: !lan }, async () => {
  const browser = await openBrowser();
  try {
    const { host, owner, peer } = await simultaneous(browser);
    const university = await visit(owner, 'Campus & Civic', 'Bovine University');
    await choose(university, 'Technology');
    await button(university, 'Data Structures').click();
    const details = university.locator('.right-rail-details');
    assert.match(await details.innerText(), /Programming Fundamentals/);
    const background = await university.locator('.portrait-background').elementHandle();
    const offset = await scrollCheck(details);
    const stamp = await details.locator('.study-details').elementHandle();
    await visit(peer, 'Main Street', 'Poutine Palace');
    await owner.waitForFunction(node => !node.isConnected, stamp);
    assert.equal(await scrollTop(details), offset);
    await acrossPhone(owner);
    assert.equal(await scrollTop(details), offset);
    assert(await background.evaluate(node => node.isConnected));
    assert.equal(await button(university, 'Data Structures').getAttribute('aria-pressed'), 'true');
    const publicSnapshot = await (await host.request.get('/api/session')).json();
    assert.equal(publicSnapshot.snapshot.role, 'host');
    assert.doesNotMatch(JSON.stringify(publicSnapshot), /"cash"|"minutes"|"study"|Programming Fundamentals/);
    assert.equal(await host.locator('.hud .stats, .right-rail').count(), 0);
  } finally {
    await browser.close();
  }
});

test('A peer movement refresh leaves a paid Doctor report and its exact charge intact', { timeout: 55_000, skip: !lan }, async () => {
  const browser = await openBrowser();
  try {
    const { host, owner, peer } = await simultaneous(browser);
    const clinic = await visit(owner, 'Campus & Civic', 'Please Wait General');
    const player = async () => (await (await owner.request.get('/api/session')).json()).snapshot.player;
    const dismiss = button(clinic, 'Dismiss greeting');
    if (await dismiss.isVisible()) await dismiss.click();
    const resting = clinic.locator('[data-employee-portrait]');
    const restingSource = await resting.getAttribute('src');
    const background = await clinic.locator('.portrait-background').elementHandle();
    const cash = (await player()).cash;
    await button(clinic, 'See doctor').click();
    const result = clinic.locator('.result');
    await result.getByText(/Paid \$40\.00/).waitFor();
    assert.equal((await player()).cash, cash - 4000);
    const report = await result.innerText();
    const oldResult = await result.elementHandle();
    const doctor = clinic.locator('[data-consultation-portrait="doctor"]');
    assert(await doctor.isVisible());

    await visit(peer, 'Main Street', 'Poutine Palace');
    await owner.waitForFunction(node => !node.isConnected, oldResult);
    assert(await doctor.isVisible());
    assert.equal(await result.innerText(), report);
    assert.equal((await player()).cash, cash - 4000);
    await button(clinic.locator('.greeting'), 'Dismiss greeting').click();
    assert.equal(await doctor.count(), 0);
    assert.equal(await resting.getAttribute('src'), restingSource);
    assert.equal(await result.innerText(), report);
    assert(await background.evaluate(node => node.isConnected));
    assert.equal(await host.locator('.result, [data-consultation-portrait]').count(), 0);
  } finally {
    await browser.close();
  }
});

async function verifyIdleTicket(page) {
  const cinema = await visit(page, 'Main Street', 'Cinemeh');
  const poster = cinema.locator('.right-rail .item-art');
  const initialPoster = await poster.getAttribute('src');
  await page.waitForFunction(url => document.querySelector('.venue[data-venue="cinema"] .item-art')?.getAttribute('src') !== url, initialPoster);
  const purchasedTitle = await poster.getAttribute('alt');
  const purchasedUrl = await poster.getAttribute('src');
  await cinema.getByRole('button', { name: `Watch ${purchasedTitle} for $12.00`, exact: true }).click();
  assert.equal(await dialog(page, 'Review service').count(), 0);
  await cinema.locator('.result').getByText(`Watched ${purchasedTitle}`, { exact: false }).waitFor();
  const observed = await poster.evaluate(async (node, expected) => {
    const rail = node.closest('.right-rail');
    const read = () => rail.querySelector('.item-art')?.getAttribute('src');
    const changes = [];
    const observer = new MutationObserver(() => {
      const current = read();
      if (current !== expected) changes.push(current);
    });
    observer.observe(rail, { attributes: true, childList: true, subtree: true });
    await new Promise(resolve => setTimeout(resolve, 2800));
    observer.disconnect();
    return { changes, final: read() };
  }, purchasedUrl);
  assert.deepEqual(observed, { changes: [], final: purchasedUrl }, 'The purchased poster holds through the idle rotation deadline');
  assert.equal(await button(cinema, purchasedTitle).getAttribute('aria-pressed'), 'true');
  const replacement = cinema.locator('[data-service-option]').filter({ hasNotText: purchasedTitle }).first();
  await replacement.click();
  assert.equal(await replacement.getAttribute('aria-pressed'), 'true');
  assert.notEqual(await poster.getAttribute('src'), purchasedUrl);
  await button(cinema, 'Concessions').click();
  assert(await cinema.locator('.retail-item-title[data-item]').count());
  assert.notEqual(await poster.getAttribute('src'), purchasedUrl);
}

test('Buying a ticket straight from Cinemeh idle preview pins the local poster through the next rotation deadline', { timeout: 40_000 }, async () => {
  const browser = await openBrowser();
  try {
    const page = await browser.newPage(desktop);
    page.setDefaultTimeout(8_000);
    await startLocal(page);
    await verifyIdleTicket(page);
  } finally {
    await browser.close();
  }
});

test('Buying a ticket from the idle LAN preview pins its poster on that controller', { timeout: 50_000, skip: !lan }, async () => {
  const browser = await openBrowser();
  try {
    const { host, owner, peer } = await simultaneous(browser);
    await verifyIdleTicket(owner);
    assert.equal(await peer.locator('.right-rail, .result').count(), 0);
    assert.equal(await host.locator('.right-rail, .result').count(), 0);
  } finally {
    await browser.close();
  }
});

async function playFinalBuffet(page) {
  const kitchen = await visit(page, 'Main Street', 'Poutine Palace', 'Rideshare');
  const hud = page.locator('.hud');
  const dismissKitchen = button(kitchen, 'Dismiss greeting');
  if (await dismissKitchen.isVisible()) await dismissKitchen.click();
  for (const time of ['50h', '42h', '34h', '26h', '18h', '10h']) {
    await button(kitchen, 'Work shift').click();
    await hud.getByText(time, { exact: true }).waitFor();
  }
  const casino = await visit(page, 'South End', 'Lucky Strike Casino', 'Rideshare');
  const dismiss = button(casino, 'Dismiss greeting');
  if (await dismiss.isVisible()) await dismiss.click();
  await hud.getByText('8h', { exact: true }).waitFor();
  await casino.getByRole('textbox', { name: 'Wager ($)', exact: true }).fill('50.00');
  const play = button(casino, 'Roll dice using the left die');
  for (const time of ['6h', '4h', '2h', '0h']) {
    await casino.locator('.casino-play').filter({ hasText: /\$50\.00.*2h/ }).waitFor();
    await play.click();
    await hud.getByText(time, { exact: true }).waitFor();
  }
  const amount = await hud.getByText(/^\$[\d,.]+$/).innerText();
  await button(casino, 'Buffet').click();
  await casino.locator('.casino-play').filter({ hasText: /Free.*0h/ }).waitFor();
  await button(casino, 'Eat at buffet').click();
  await casino.getByText(/The casino covered your buffet/).waitFor();
  await hud.getByText('1/1', { exact: true }).waitFor();
  await hud.getByText('0h', { exact: true }).waitFor();
  assert.equal(await hud.getByText(/^\$[\d,.]+$/).innerText(), amount);
  return { casino, hud };
}

test('The final casino wager earns a free zero-time buffet and the week settles on venue exit', { timeout: 60_000 }, async () => {
  const browser = await openBrowser();
  try {
    const page = await browser.newPage({ ...desktop, reducedMotion: 'reduce' });
    page.setDefaultTimeout(9_000);
    await startLocal(page);
    const { casino, hud } = await playFinalBuffet(page);
    assert.equal(await button(page, 'Ready').count(), 0);

    await button(casino, 'Close venue').click();
    await page.getByText('Pass to QA Maple', { exact: true }).waitFor();
    assert.equal(await hud.count(), 0);
    await button(page, 'Ready').click();
    await hud.getByText('60h', { exact: true }).waitFor();
  } finally {
    await browser.close();
  }
});

test('The simultaneous server records a zero-time buffet once and waits for the other seat after casino exit', { timeout: 65_000, skip: !lan }, async () => {
  const browser = await openBrowser();
  try {
    const { host, owner, peer } = await simultaneous(browser);
    await owner.emulateMedia({ reducedMotion: 'reduce' });
    const { casino } = await playFinalBuffet(owner);
    const session = async page => (await (await page.request.get('/api/session')).json()).snapshot;
    const beforeClose = await session(owner);
    assert.equal(beforeClose.player.minutes, 0);
    assert.equal(beforeClose.player.phase, 'playing');
    assert.equal(beforeClose.player.ledger.meals.length, 1);
    assert.equal(beforeClose.player.ledger.casino.plays, 4);
    assert.equal((await session(peer)).player.ledger.meals.length, 0);
    const hostPublic = await session(host);
    assert.doesNotMatch(JSON.stringify(hostPublic), /"cash"|"minutes"|"meals"|covered your buffet/);
    await button(casino, 'Close venue').click();
    await owner.waitForFunction(() => !document.querySelector('.venue'));
    assert.equal((await session(owner)).player.phase, 'finished');
    assert.equal((await session(peer)).player.phase, 'playing');
    assert.equal((await session(host)).game.week, 1);
  } finally {
    await browser.close();
  }
});
