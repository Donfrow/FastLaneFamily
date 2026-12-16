import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import { test } from 'node:test';
import { localTurnNotice, openBrowser } from './browser.mjs';

const localEntry = process.env.FASTLANE_WEB_URL ?? 'http://127.0.0.1:5173/';
const lanOrigin = process.env.FASTLANE_LAN_URL;
const first = 'QA Rotation Cedar';
const second = 'QA Rotation Maple';
const registry = JSON.parse(await readFile(new URL('../fixtures/v1-registry.json', import.meta.url), 'utf8'));
const byPoster = new Map(registry.films.map(film => [film.poster, film]));
const byCostume = new Map(registry.costumes.map(costume => [costume.id, costume]));
const button = (scope, name) => scope.getByRole('button', { name, exact: typeof name === 'string' });
const dialog = (page, name) => page.getByRole('dialog', { name, exact: true });
const preview = venue => venue.locator('.right-rail .item-art');
const amount = value => '$' + value.toFixed(2);
const frameInterval = 2_400;

async function see(scope, text) {
  await scope.getByText(text, { exact: typeof text === 'string' }).first().waitFor();
}

async function visit(page, name, input = 'click') {
  for (const label of ['Dismiss weekend', 'Dismiss hours notice']) {
    const notice = button(page, label);
    if (await notice.isVisible()) await notice[input]();
  }
  await page.getByRole('combobox', { name: 'Map view', exact: true }).selectOption({ label: 'Main Street' });
  await button(page, name)[input]();
  const venue = page.getByRole('region', { name: name + ' venue', exact: true });
  const review = dialog(page, 'Travel review');
  await venue.or(review).first().waitFor();
  if (await review.isVisible()) {
    await review.getByRole('radio', { name: 'Walk', exact: true }).check();
    await button(review, 'Confirm trip')[input]();
  }
  await venue.waitFor();
  const greeting = button(venue, 'Dismiss greeting');
  if (await greeting.isVisible()) await greeting[input]();
  return venue;
}

async function closeVenue(venue, input = 'click') {
  await button(venue, 'Close venue')[input]();
  await venue.waitFor({ state: 'hidden' });
}

async function exactArt(page, image, path, ratio) {
  await image.waitFor();
  const [width, height] = await image.evaluate(async node => {
    await node.decode();
    return [node.naturalWidth, node.naturalHeight];
  });
  if (ratio === 'portrait') assert(height > width);
  if (ratio === 'shop') assert.deepEqual([width, height], [192, 128]);
  const src = await image.getAttribute('src');
  const fetched = await page.request.get(new URL(src, page.url()).href);
  assert(fetched.ok());
  assert.deepEqual(await fetched.body(), await readFile(new URL('../../reference/v1/' + path.replace(/^\.\//, ''), import.meta.url)));
}

async function cash(page) {
  const text = await page.locator('.hud').innerText();
  const match = text.match(/Cash\s*\$([\d,]+\.\d{2})/);
  assert(match);
  return Math.round(Number(match[1].replaceAll(',', '')) * 100);
}

async function movieRows(venue, checkOpeningPrice = true) {
  const rows = await venue.locator('[data-service-option]').evaluateAll(buttons => buttons.map(row => ({
    id: row.dataset.serviceOption, text: row.parentElement.innerText,
  })));
  assert.equal(rows.length, 5);
  assert.equal(new Set(rows.map(({ id }) => id)).size, 5);
  return rows.map(({ id, text }) => {
    const film = byPoster.get(id);
    assert(film, 'Every presented film exists in the frozen registry');
    assert(text.includes(film.title));
    if (checkOpeningPrice) assert(text.includes(amount(film.price)), 'Published Week 1 row includes the frozen ticket price: ' + text);
    return id;
  });
}

async function changesWhileIdle(page, name, previous) {
  const panel = '[data-venue="' + name + '"]';
  await page.waitForFunction(({ panel, previous }) => {
    const img = document.querySelector(panel + ' .right-rail .item-art');
    return img?.alt && img.alt !== previous && img.complete && img.naturalWidth > 0;
  }, { panel, previous }, { timeout: frameInterval * 3 });
}

async function setReducedMotion(page) {
  await button(page, 'Phone').click();
  await button(dialog(page, 'Phone'), 'Game Settings').click();
  const settings = dialog(page, 'Game Settings');
  await settings.getByRole('checkbox', { name: 'Reduced motion', exact: true }).check();
  await button(settings, 'Back to Phone').click();
  await button(dialog(page, 'Phone'), 'Close Phone').click();
}

test('Frozen V1 defines five cinema posters and changing two-or-three costume stock', async () => {
  const [movies, costumes, standard] = await Promise.all([
    'fewsters-cinema.js', 'fewsters-employment.js', 'SHOP-INTERFACE.md',
  ].map(name => readFile(new URL('../../reference/v1/' + name, import.meta.url), 'utf8')));
  assert.match(movies, /lineupSize: 5/);
  assert.match(costumes, /const count=Math\.random\(\)<0\.5\?2:3/);
  assert.match(costumes, /if \(previous\?\.length===count && stock\.every/);
  assert.match(standard, /Rotate through the visible lineup, pin the selected film's poster/);
  assert.match(standard, /Keep the idle preview static with reduced motion enabled/);
  assert.equal(byPoster.size, 20);
  assert.equal(byCostume.size, 20);
});

async function costumeStock(page, shop) {
  const rows = shop.locator('[data-item^="costume-"]');
  const ids = await rows.evaluateAll(buttons => buttons.map(row => row.dataset.item));
  assert([2, 3].includes(ids.length));
  assert.equal(new Set(ids).size, ids.length);
  for (const id of ids) {
    const costume = byCostume.get(id);
    assert(costume);
    const row = shop.locator('[data-item="' + id + '"]');
    const text = await row.innerText();
    assert(text.includes(costume.name));
    assert.equal(await button(shop, 'Buy ' + costume.name + ' for ' + amount(costume.price)).innerText(), amount(costume.price));
    assert.equal(await row.getByRole('img').count(), 0);
    await row.tap();
    assert.equal(await row.getAttribute('aria-pressed'), 'true');
    await exactArt(page, preview(shop), costume.artPath, 'shop');
  }
  return ids;
}

async function handoff(page, name, input = 'tap') {
  await button(page, 'End Week')[input]();
  await localTurnNotice(page, name).waitFor();
  assert.equal(await page.locator('.venue .item-art').count(), 0);
  assert.doesNotMatch(await page.locator('main#board').textContent(), /Bought |Garbage can|Watched /);
  await button(page, 'Ready')[input]();
}

test('Local touch Threads rotates only idle art and refreshes weekly stock without leaking the prior selection', {
  timeout: 85_000,
}, async () => {
  const browser = await openBrowser();
  try {
    const page = await browser.newPage({ viewport: { width: 390, height: 844 }, hasTouch: true, isMobile: true,
      ignoreHTTPSErrors: true, reducedMotion: 'no-preference' });
    page.setDefaultTimeout(10_000);
    await page.goto(localEntry);
    await button(page, 'Play on one screen').tap();
    await page.getByLabel('Player 1', { exact: true }).fill(first);
    await page.getByLabel('Player 2', { exact: true }).fill(second);
    await button(page, 'Start game').tap();
    await button(page, 'Ready').tap();

    const shop = await visit(page, 'Threads', 'tap');
    await button(shop, 'Stage costumes').tap();
    const idle = await preview(shop).getAttribute('alt');
    await changesWhileIdle(page, 'threads', idle);
    const weekOne = await costumeStock(page, shop);
    const selected = byCostume.get(weekOne.at(-1));
    assert.equal(await preview(shop).getAttribute('alt'), selected.name);
    const buy = button(shop, 'Buy ' + selected.name + ' for ' + amount(selected.price));
    const balance = await cash(page);
    await page.setViewportSize({ width: 844, height: 390 });
    assert.equal(await buy.innerText(), amount(selected.price));
    await buy.tap();
    assert.equal(await dialog(page,'Review purchase').count(),0);
    await see(shop, /Bought /);
    assert.equal(await cash(page), balance - selected.price * 100);
    await exactArt(page, preview(shop), selected.artPath, 'shop');
    await closeVenue(shop, 'tap');
    await handoff(page, second);
    await page.setViewportSize({ width: 390, height: 844 });
    await see(page.locator('.hud'), '$2000.00');
    const fresh = await visit(page, 'Threads', 'tap');
    assert.equal(await fresh.locator('[data-item][aria-pressed="true"]').count(), 0);
    assert.equal(await fresh.locator('.purchase').count(), 0);
    await closeVenue(fresh, 'tap');
    await handoff(page, first);
    await see(page.locator('.hud'), 'Week 2');
    const next = await visit(page, 'Threads', 'tap');
    await button(next, 'Stage costumes').tap();
    assert.equal(await next.locator('[data-item][aria-pressed="true"]').count(), 0);
    const weekTwo = await costumeStock(page, next);
    assert.notDeepEqual([...weekTwo].sort(), [...weekOne].sort());
  } finally {
    await browser.close();
  }
});

test('Local Cinemeh changes poster, buys a private ticket, and starts the next seat on the same lineup', {
  timeout: 65_000,
}, async () => {
  const browser = await openBrowser();
  try {
    const page = await browser.newPage({ viewport: { width: 1366, height: 768 }, ignoreHTTPSErrors: true });
    page.setDefaultTimeout(10_000);
    await page.goto(localEntry);
    await button(page, 'Play on one screen').click();
    await page.getByLabel('Player 1', { exact: true }).fill(first);
    await page.getByLabel('Player 2', { exact: true }).fill(second);
    await button(page, 'Start game').click();
    await button(page, 'Ready').click();
    const cinema = await visit(page, 'Cinemeh');
    const lineup = await movieRows(cinema);
    const chosen = byPoster.get(lineup.at(-1));
    await button(cinema, chosen.title).click();
    await exactArt(page, preview(cinema), chosen.artPath, 'portrait');
    const backdrop = await cinema.locator('.portrait-background').elementHandle();
    const before = await cash(page);
    await cinema.locator(`[data-film="${chosen.poster}"]`).click();
    assert.equal(await dialog(page, 'Review service').count(), 0);
    await see(cinema, /^Watched /);
    await button(cinema,'Dismiss greeting').waitFor();
    assert(await backdrop.evaluate(node=>node.isConnected));
    await backdrop.dispose();
    assert.equal(await cash(page), before - chosen.price * 100);
    await button(cinema, 'Eat From Garbage').click();
    await exactArt(page, preview(cinema), 'location-art/garbage-can.png');
    assert.equal(await preview(cinema).getAttribute('alt'), 'Garbage can');
    const restored = byPoster.get(lineup[0]);
    await button(cinema, restored.title).click();
    await exactArt(page, preview(cinema), restored.artPath, 'portrait');
    await handoff(page, second, 'click');
    assert.equal(await cash(page), before);
    const next = await visit(page, 'Cinemeh');
    assert.deepEqual(await movieRows(next), lineup);
    assert.doesNotMatch(await next.innerText(), /Watched /);
  } finally {
    await browser.close();
  }
});

async function session(page) {
  const response = await page.request.get('/api/session');
  assert(response.ok());
  return (await response.json()).snapshot;
}

test('Published LAN Cinemeh shares two consecutive programs while tickets and concessions remain private', {
  timeout: 110_000,
  skip: !lanOrigin && 'Set FASTLANE_LAN_URL to the deployed LAN origin',
}, async () => {
  const browser = await openBrowser();
  let host;
  try {
    const baseURL = new URL(lanOrigin).origin;
    const options = { baseURL, ignoreHTTPSErrors: true, viewport: { width: 1366, height: 768 } };
    host = await browser.newPage(options);
    const [viewer, neighbor] = await Promise.all([browser.newPage(options), browser.newPage(options)]);
    for (const page of [host, viewer, neighbor]) page.setDefaultTimeout(10_000);
    const frames = [];
    host.on('websocket', socket => {
      if (new URL(socket.url()).pathname === '/live') socket.on('framereceived', ({ payload }) => frames.push(payload.toString()));
    });
    await host.goto(baseURL);
    await host.getByRole('link', { name: 'Play at the same time', exact: true }).click();
    await host.getByLabel('Player capacity').selectOption('2');
    const creation = host.waitForResponse(response => new URL(response.url()).pathname === '/api/rooms');
    await button(host, 'Create room').click();
    const { snapshot: { code } } = await (await creation).json();
    for (const [page, name] of [[viewer, first], [neighbor, second]]) {
      await page.goto('/network');
      await page.getByLabel('Room code', { exact: true }).fill(code);
      await button(page, 'Find room').click();
      await page.getByLabel('Player name', { exact: true }).fill(name);
      await button(page, 'Join room').click();
      await see(page, 'Waiting for host to start');
    }
    await button(host, 'Start game').click();
    await Promise.all([viewer, neighbor].map(page => button(page, 'End Week').waitFor()));
    const cinemas = await Promise.all([viewer, neighbor].map(page => visit(page, 'Cinemeh')));
    const [cinema, peerCinema] = cinemas;
    const prior = await Promise.all([viewer, neighbor].map(async page => (await session(page)).player));
    const publicOffer = film => [film.poster, film.title, film.price];
    assert.deepEqual(prior[0].services.films.map(publicOffer), prior[1].services.films.map(publicOffer),
      'Both controllers must have the same authored weekly lineup');
    const lineup = await movieRows(cinema);
    assert.deepEqual(await movieRows(peerCinema), lineup);
    assert.equal(await cinema.locator('.catalog img').count(), 0);

    const idle = await preview(cinema).getAttribute('alt');
    await changesWhileIdle(viewer, 'cinema', idle);
    for (const id of lineup) {
      const film = byPoster.get(id);
      await button(cinema, film.title).click();
      assert.equal(await preview(cinema).count(), 1);
      assert.equal(await preview(cinema).getAttribute('alt'), film.title);
      await exactArt(viewer, preview(cinema), film.artPath, 'portrait');
    }
    const bought = byPoster.get(lineup.at(-1));
    await viewer.waitForTimeout(frameInterval + 220);
    assert.equal(await preview(cinema).getAttribute('alt'), bought.title, 'Selected poster stays pinned past one idle interval');

    await setReducedMotion(neighbor);
    const quietPoster = await preview(peerCinema).getAttribute('src');
    assert.equal((await session(viewer)).player.cash, prior[0].cash);
    const posted = viewer.waitForResponse(response => new URL(response.url()).pathname === '/api/action'
      && response.request().postDataJSON()?.command?.type === 'watchFilm');
    await cinema.locator(`[data-film="${bought.poster}"]`).click();
    assert.equal(await dialog(viewer, 'Review service').count(), 0);
    const response = await posted;
    const { receipt, snapshot } = await response.json();
    assert(receipt.ok);
    assert.equal(receipt.amount, bought.price * 100);
    assert.equal(snapshot.player.cash, prior[0].cash - bought.price * 100);
    assert.equal(snapshot.player.minutes, prior[0].minutes - bought.ticks * 30);
    await see(cinema, /^Watched /);
    const replay = await viewer.request.post('/api/action', {
      headers: { Origin: baseURL }, data: response.request().postDataJSON(),
    });
    assert.deepEqual((await replay.json()).receipt, receipt);
    assert.equal((await session(viewer)).player.cash, snapshot.player.cash);
    assert.equal((await session(neighbor)).player.cash, prior[1].cash);
    assert.doesNotMatch(await peerCinema.innerText(), /Watched /);

    await button(cinema, 'Eat From Garbage').click();
    await exactArt(viewer, cinema.getByRole('img', { name: 'Garbage can', exact: true }), 'location-art/garbage-can.png');
    assert.equal(await preview(cinema).count(), 1);
    assert.equal(await cinema.getByRole('img', { name: bought.title, exact: true }).count(), 0);
    const another = byPoster.get(lineup[0]);
    await button(cinema, another.title).click();
    assert.equal(await cinema.getByRole('img', { name: 'Garbage can', exact: true }).count(), 0);
    await exactArt(viewer, preview(cinema), another.artPath, 'portrait');
    await neighbor.waitForTimeout(frameInterval + 220);
    assert.equal(await preview(peerCinema).getAttribute('src'), quietPoster, 'Reduced-motion idle preview remains static');
    await button(cinema, 'Concessions').click();
    const popcorn = cinema.locator('[data-item="cinemeh-popcorn"]');
    await popcorn.click();
    await button(cinema, /^Buy Movie Popcorn/).click();
    assert.equal(await dialog(viewer,'Review purchase').count(),0);
    await see(cinema.locator('.purchase'), /Movie Popcorn/);
    assert.equal((await session(neighbor)).player.cash, prior[1].cash);
    await closeVenue(cinema);
    const reopened = await visit(viewer, 'Cinemeh');
    assert.deepEqual(await movieRows(reopened), lineup);
    const reopenedPoster = await preview(reopened).getAttribute('alt');
    assert(lineup.some(id=>byPoster.get(id).title===reopenedPoster));
    await Promise.all([closeVenue(reopened),closeVenue(peerCinema)]);
    await Promise.all([viewer,neighbor].map(page=>button(page,'End Week').click()));
    for (const page of [viewer,neighbor]) {
      await see(page.locator('.hud'), 'Week 2');
      await button(page,'End Week').waitFor();
    }
    const nextVenues = await Promise.all([viewer,neighbor].map(page=>visit(page,'Cinemeh')));
    const [nextLineup,nextPeerLineup] = await Promise.all(nextVenues.map(venue=>movieRows(venue,false)));
    assert.deepEqual(nextLineup,nextPeerLineup);
    assert.notDeepEqual(nextLineup,lineup);
    const fields = /"(?:cash|minutes|services|films|happiness|ledger)"\s*:/;
    assert.doesNotMatch(JSON.stringify(await session(host)), fields);
    assert(frames.length > 8);
    for (const frame of frames) assert.doesNotMatch(frame, fields);
  } finally {
    try {
      if (host) {
        for (const name of [first, second]) {
          const kick = button(host, 'Kick player ' + name);
          if (await kick.isVisible()) {
            await kick.click();
            await button(host, 'Confirm kick').click();
            await kick.waitFor({ state: 'hidden' });
          }
        }
      }
    } finally {
      await browser.close();
    }
  }
});
