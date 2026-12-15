import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import { test } from 'node:test';
import { browserDiagnostics, openBrowser } from './browser.mjs';
import { openReferenceServer } from './reference-server.mjs';

const v2Entry = process.env.FASTLANE_WEB_URL ?? 'http://127.0.0.1:5173/';
const v1 = new URL('../../reference/v1/', import.meta.url);
const frozen = JSON.parse(await readFile(new URL('../fixtures/v1-registry.json', import.meta.url), 'utf8'));
const desktop = { width: 1366, height: 768 };
const portrait = { width: 390, height: 844 };
const shortLandscape = { width: 640, height: 320 };
const button = (scope, name) => scope.getByRole('button', { name, exact: true });
const dialog = (page, name) => page.getByRole('dialog', { name, exact: true });
const byVenue = new Map(frozen.places.map(place => [place.id, place]));
const districtName = new Map(frozen.districts.map(district => [district.id, district.name]));
const frozenPortraits = new Map(frozen.portraitLayers.map(({ venue, layers }) => [venue, layers]));

async function newGame(browser, { view = desktop, seed = 42, home, motion = 'no-preference', audio = false } = {}) {
  const page = await browser.newPage({ viewport: view, hasTouch: true, ignoreHTTPSErrors: true, reducedMotion: motion });
  page.setDefaultTimeout(9_000);
  if (audio) {
    await page.addInitScript(() => {
      const NativeAudio = window.Audio;
      window.venueMedia = [];
      window.Audio = class extends NativeAudio {
        constructor(...args) {
          super(...args);
          window.venueMedia.push(this);
        }
      };
    });
  }
  await page.goto(v2Entry);
  await button(page, 'Play on one screen').click();
  await page.getByRole('combobox', { name: 'Players', exact: true }).selectOption('1');
  await page.getByLabel('Town seed', { exact: true }).fill(String(seed));
  await page.getByRole('combobox', { name: 'Starting transport', exact: true }).selectOption('career');
  if (home) await page.getByRole('combobox', { name: 'Starting home', exact: true }).selectOption(home);
  await button(page, 'Start game').click();
  await button(page, 'Ready').click();
  return page;
}

async function visit(page, id, input = 'click') {
  const place = byVenue.get(id);
  const close = button(page, 'Close venue');
  if (await close.isVisible()) await close[input]();
  for (const label of ['Dismiss weekend', 'Dismiss hours notice', 'Dismiss housing notice', 'Dismiss employment notice']) {
    const notice = button(page, label);
    if (await notice.isVisible()) await notice[input]();
  }
  await page.getByRole('combobox', { name: 'Map view', exact: true }).selectOption({ label: districtName.get(place.district) });
  await button(page, place.name)[input]();
  const venue = page.getByRole('region', { name: `${place.name} venue`, exact: true });
  const travel = dialog(page, 'Travel review');
  await venue.or(travel).first().waitFor();
  if (await travel.isVisible()) {
    await travel.getByRole('radio', { name: 'Chauffeur', exact: true }).check();
    await button(travel, 'Confirm trip')[input]();
  }
  await venue.waitFor();
  const [board, panel] = await Promise.all([page.locator('main#board').boundingBox(), venue.boundingBox()]);
  assert(board && panel && panel.x >= board.x - 1 && panel.y >= board.y - 1 &&
    panel.x + panel.width <= board.x + board.width + 1 && panel.y + panel.height <= board.y + board.height + 1, id);
  assert(await button(venue, 'Close venue').isVisible(), id);
  return venue;
}

async function bytes(page, source) {
  const url = new URL(source, page.url());
  if (url.protocol === 'data:') {
    assert.match(url.href, /^data:image\/png;base64,/);
    return Buffer.from(url.href.split(',')[1], 'base64');
  }
  const reply = await page.request.get(url.href);
  assert(reply.ok(), url.href);
  return reply.body();
}

async function imageMatches(page, image, path) {
  const decoded = await image.evaluate(async node => {
    await node.decode();
    const box = node.getBoundingClientRect();
    return { source: node.currentSrc, alt: node.alt, width: node.naturalWidth, height: node.naturalHeight, shown: box.width > 0 && box.height > 0 };
  });
  const expected = await readFile(new URL(path, v1));
  assert.deepEqual(await bytes(page, decoded.source), expected, path);
  assert.deepEqual([decoded.width, decoded.height], [expected.readUInt32BE(16), expected.readUInt32BE(20)], path);
  return decoded;
}

async function verifyPortrait(page, venue, id, layers) {
  const background = venue.locator('.portrait-background');
  const employee = venue.locator('[data-employee-portrait]');
  const mouth = venue.locator('[data-employee-mouth]');
  const register = () => mouth.evaluate(async node => {
    const base = node.parentElement.querySelector('[data-employee-portrait]');
    const bg = node.parentElement.querySelector('.portrait-background');
    const animation = node.getAnimations()[0];
    if (!animation) return null;
    animation.pause();
    await animation.ready;
    animation.currentTime = 0;
    const resting = getComputedStyle(node).opacity;
    animation.currentTime = 200;
    const speaking = getComputedStyle(node).opacity;
    const box = image => JSON.stringify(image.getBoundingClientRect().toJSON());
    return { resting, speaking, sameBox: box(node) === box(base) && box(base) === box(bg) };
  });
  const expectedRegistration = { resting: '0', speaking: '1', sameBox: true };
  assert.deepEqual(await register(), expectedRegistration, id);
  const priorViewport = page.viewportSize();
  await page.setViewportSize(priorViewport.width === desktop.width ? portrait : desktop);
  assert.deepEqual(await register(), expectedRegistration, id);
  await page.setViewportSize(priorViewport);
  const [back, restingPortrait, talking] = await Promise.all(
    [background, employee, mouth].map((image, index) => imageMatches(page, image, layers[index])),
  );
  assert(restingPortrait.alt.length > 0 && !back.alt && !talking.alt, id);
  assert.equal(await background.getAttribute('aria-hidden'), 'true', id);
  assert.equal(await mouth.getAttribute('aria-hidden'), 'true', id);
  assert.deepEqual([restingPortrait.width, restingPortrait.height], [talking.width, talking.height], id);
  await button(venue, 'Dismiss greeting').click();
  await mouth.waitFor({ state: 'hidden' });
  assert(await employee.isVisible(), id);
}

async function referenceVenueData(browser) {
  const reference = await openReferenceServer('reference/v1');
  const page = await browser.newPage();
  try {
    await page.goto(reference.url + '/' + frozen.source.entry);
    return await page.evaluate(() => ({
      tracks: {
        ...Object.fromEntries(Object.entries(buildingTracks).map(([venue, name]) => [venue, gameAudioDirectory + name + '.mp3'])),
        pizza: './audio/HighGroundCoffee.mp3',
      },
      scenery: locationScenery,
    }));
  } finally {
    await page.close();
    await reference.close();
  }
}

async function requireTrack(page, file) {
  if (!file) {
    // Entering a silent venue must stop the previous travel track.
    await page.waitForFunction(() => window.venueMedia.every(media => media.paused));
    return;
  }
  const filename = new URL(file, v1).pathname.split('/').at(-1).replace(/\.mp3$/, '');
  const source = await page.waitForFunction(name => {
    const url = window.venueMedia.find(media => !media.paused && media.currentTime > 0.08 &&
      Number.isFinite(media.duration) && media.duration > 0 &&
      new URL(media.currentSrc).pathname.split('/').at(-1).startsWith(name + '-'))?.currentSrc;
    return url || false;
  }, filename).then(handle => handle.jsonValue());
  const expected = await readFile(new URL(file, v1));
  assert.deepEqual(await bytes(page, source), expected, file);
  assert.equal(await page.evaluate(() => window.venueMedia.filter(media => !media.paused && media.loop).length), 1, file);
}

test('Every venue opens from the VGA map with its frozen soundtrack policy and layered clerk art', { timeout: 210_000 }, async () => {
  const browser = await openBrowser();
  try {
    const { tracks, scenery } = await referenceVenueData(browser);
    const seenTracks = new Set();
    const seenFaces = new Set();
    const failures = [];
    const inspect = async (district, order) => {
      const page = await newGame(browser, { audio: true, view: order % 2 ? portrait : desktop });
      const { errors } = browserDiagnostics(page);
      try {
        for (const [index, { id }] of frozen.places.filter(place => place.district === district.id).entries()) {
          const touch = index % 2 !== order % 2;
          await page.setViewportSize(touch ? portrait : desktop);
          const venue = await visit(page, id, touch ? 'tap' : 'click');
          const layers = frozenPortraits.get(id);
          if (layers) {
            try {
              await verifyPortrait(page, venue, id, layers);
              seenFaces.add(id);
            } catch (error) {
              failures.push(`${id} portrait: ${error.message}`);
            }
          } else {
            assert.equal(await venue.locator('[data-employee-portrait], [data-employee-mouth]').count(), 0, id);
            const path = id === 'slum' ? scenery[id].interior.src : scenery[id].src;
            const scene = await imageMatches(page, venue.locator('img.apartment-image, img.scenery'), path);
            assert(scene.shown && scene.alt.length > 0, id);
          }
          try {
            await requireTrack(page, id === 'gated' ? undefined : tracks[id]);
            seenTracks.add(id);
          } catch (error) {
            failures.push(`${id} soundtrack: ${error.message}`);
          }
        }
        assert.deepEqual(errors, [], district.name);
      } finally {
        await page.close();
      }
    };
    for (let index = 0; index < frozen.districts.length; index += 2) {
      await Promise.all(frozen.districts.slice(index, index + 2).map((district, order) => inspect(district, order)));
    }
    const resident = await newGame(browser, { audio: true, home: 'gated' });
    const ownHome = await visit(resident, 'gated');
    await imageMatches(resident, ownHome.locator('.apartment-image'), scenery.gated.interior.src);
    await requireTrack(resident, tracks.gated);
    const otherHome = await visit(resident, 'slum');
    await imageMatches(resident, otherHome.locator('.apartment-image'), scenery.slum.src);
    await resident.close();
    assert.deepEqual(failures, []);
    assert.deepEqual([...seenTracks].sort(), [...byVenue.keys()].sort());
    assert.deepEqual([...seenFaces].sort(), [...frozenPortraits.keys()].sort());
    console.log(`Compared ${seenTracks.size} venue sound policies and ${seenFaces.size} layered portraits; Gated resident verified separately`);
  } finally {
    await browser.close();
  }
});

const costLabel = amount => '$' + amount.toFixed(2);
const preview = venue => venue.locator('.right-rail img.item-art');

async function inspectOffer(page, venue, row, item, { input = 'click', exactPrice = false, bothSizes = false } = {}) {
  const name = item.title ?? item.name;
  const price = venue.locator(item.poster ? `[data-film="${item.poster}"]` : `[data-buy-item="${item.id}"]`);
  const rowText = (await row.innerText())+(await price.count() ? ` ${await price.innerText()}` : '');
  assert(rowText.includes(name), rowText);
  assert.match(rowText, /\$[\d,]+\.\d{2}\b/);
  if (exactPrice) assert(rowText.includes(costLabel(item.price)), rowText);
  assert.equal(await row.locator('img').count(), 0, name);
  await row[input]();
  assert.equal(await row.getAttribute('aria-pressed'), 'true', name);
  await preview(venue).scrollIntoViewIfNeeded();
  const art = await imageMatches(page, preview(venue), item.artPath);
  assert(art.shown && art.alt === name, name);
  const positioned = () => preview(venue).evaluate(node => {
    const pane = node.closest('.right-rail').getBoundingClientRect();
    const image = node.getBoundingClientRect();
    return { source: node.currentSrc, withinRightRail: image.width > 0 &&
      image.left >= pane.left - 1 && image.right <= pane.right + 1 };
  });
  assert.deepEqual(await positioned(), { source: art.source, withinRightRail: true }, name);
  if (bothSizes) {
    const original = page.viewportSize();
    await page.setViewportSize(original.width === desktop.width ? portrait : desktop);
    assert.deepEqual(await positioned(), { source: art.source, withinRightRail: true }, name);
    await page.setViewportSize(original);
  }
  if (item.poster) assert(art.height > art.width, name);
}

test('All 135 frozen shop rows open their own product thumbnail through the compiled map entry', { timeout: 215_000 }, async () => {
  const browser = await openBrowser();
  const inspected = [];
  const failures = [];
  try {
    const inspect = async (district, order) => {
      const page = await newGame(browser, { motion: 'reduce' });
      try {
        const retailerIds = [...new Set(frozen.storeItems.map(item => item.venue))]
          .filter(id => byVenue.get(id).district === district.id);
        for (const [index, id] of retailerIds.entries()) {
          const touch = Boolean((index + order) % 2);
          await page.setViewportSize(touch ? portrait : desktop);
          const input = touch ? 'tap' : 'click';
          const venue = await visit(page, id, input);
          const dismiss = button(venue, 'Dismiss greeting');
          if (await dismiss.isVisible()) await dismiss[input]();
          const items = frozen.storeItems.filter(item => item.venue === id);
          for (const category of new Set(items.map(item => item.category))) {
            const phones = category === 'Cell phones';
            const categoryControl = button(venue, phones ? 'Phones' : category);
            if (!await categoryControl.count()) {
              failures.push(`${id}: category ${category} is absent`);
              continue;
            }
            await categoryControl[input]();
            for (const item of items.filter(item => item.category === category)) {
              const row = venue.locator(`[data-item="${item.id}"]`);
              try {
                if (!await row.count()) throw Error('The item is missing from its catalog.');
                await inspectOffer(page, venue, row, item, { input, exactPrice: true, bothSizes: true });
                inspected.push(id + ':' + item.id);
              } catch (error) {
                failures.push(`${id} ${item.id}: ${error.message}`);
              }
            }
          }
        }
      } finally {
        await page.close();
      }
    };
    for (let index = 0; index < frozen.districts.length; index += 2) {
      await Promise.all(frozen.districts.slice(index, index + 2).map((district, order) => inspect(district, order)));
    }
    console.log(`Verified ${inspected.length}/${frozen.storeItems.length} exact store item previews`);
    assert.deepEqual(failures, []);
    assert.deepEqual(inspected.sort(), frozen.storeItems.map(item => item.venue + ':' + item.id).sort());
  } finally {
    await browser.close();
  }
});

async function nextWeek(page, week) {
  const end = button(page, 'End Week');
  assert(await end.evaluate(node => Boolean(node.closest('main#board'))));
  await end.click();
  const ready = button(page, 'Ready');
  if (await ready.isVisible()) await ready.click();
  await page.locator('.hud').getByText('Week ' + week, { exact: true }).waitFor();
}

test('Real weekly Threads and Cinemeh visits expose all 20 frozen costumes and all 20 frozen film posters', { timeout: 180_000 }, async () => {
  const browser = await openBrowser();
  const seenCostumes = new Set();
  const seenFilms = new Set();
  const costumes = new Map(frozen.costumes.map(item => [item.id, item]));
  const films = new Map(frozen.films.map(film => [film.poster, film]));
  const failures = [];
  try {
    const run = async (seed, order) => {
      const page = await newGame(browser, { seed, motion: 'reduce' });
      let priorCostumes;
      let priorFilms;
      let costumeChanged = false;
      let filmsChanged = false;
      try {
        for (let week = 1; week <= 4; week++) {
          const touch = Boolean((order + week) % 2);
          await page.setViewportSize(touch ? portrait : shortLandscape);
          const input = touch ? 'tap' : 'click';
          const threads = await visit(page, 'threads', input);
          await button(threads, 'Dismiss greeting')[input]();
          await button(threads, 'Stage costumes')[input]();
          const costumesToday = await threads.locator('[data-item^="costume-"]').evaluateAll(rows => rows.map(row => row.dataset.item));
          assert([2, 3].includes(costumesToday.length) && new Set(costumesToday).size === costumesToday.length);
          if (priorCostumes && costumesToday.toSorted().join() !== priorCostumes) costumeChanged = true;
          priorCostumes = costumesToday.toSorted().join();
          for (const id of costumesToday) {
            const item = costumes.get(id);
            assert(item, id);
            if (seenCostumes.has(id)) continue;
            await inspectOffer(page, threads, threads.locator(`[data-item="${id}"]`), item, { input });
            seenCostumes.add(id);
          }
          const cinema = await visit(page, 'cinema', input);
          await button(cinema, 'Dismiss greeting')[input]();
          const filmsToday = await cinema.locator('.catalog [data-service-option]').evaluateAll(rows => rows.map(row => row.dataset.serviceOption));
          assert.equal(filmsToday.length, 5);
          assert.equal(new Set(filmsToday).size, 5);
          if (priorFilms && filmsToday.toSorted().join() !== priorFilms) filmsChanged = true;
          priorFilms = filmsToday.toSorted().join();
          for (const id of filmsToday) {
            const item = films.get(id);
            assert(item, id);
            if (seenFilms.has(id)) continue;
            await inspectOffer(page, cinema, cinema.locator(`[data-service-option="${id}"]`), item, { input });
            seenFilms.add(id);
          }
          if (week < 4) await nextWeek(page, week + 1);
        }
        assert(costumeChanged && filmsChanged, `Seed ${seed} changed both selections across real weekly settlement`);
      } catch (error) {
        failures.push(`Seed ${seed}: ${error.stack}`);
      } finally {
        await page.close();
      }
    };
    await Promise.all([13, 26, 31].map((seed, order) => run(seed, order)));
    console.log(`Verified ${seenCostumes.size}/20 rotating costumes and ${seenFilms.size}/20 rotating films`);
    assert.deepEqual(failures, []);
    assert.deepEqual([...seenCostumes].sort(), [...costumes.keys()].sort());
    assert.deepEqual([...seenFilms].sort(), [...films.keys()].sort());
  } finally {
    await browser.close();
  }
});
