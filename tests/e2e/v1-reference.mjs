import assert from 'node:assert/strict';
import { mkdir, readFile, readdir, writeFile } from 'node:fs/promises';
import { createHash } from 'node:crypto';
import { join } from 'node:path';
import { openBrowser, browserDiagnostics, screenshot } from './browser.mjs';
import { openReferenceServer } from './reference-server.mjs';

const root = 'reference/v1';
const entry = 'fewsters-in-the-fast-lane-vga.html';
const checksumText = await readFile(join(root, 'SHA256SUMS'), 'utf8');
const checksums = new Map();
for (const line of checksumText.trimEnd().split(/\r?\n/)) {
  const [digest, path] = line.split('  ');
  const actual = createHash('sha256').update(await readFile(join(root, path))).digest('hex');
  assert.equal(actual, digest, path);
  checksums.set(path, digest);
}

const server = await openReferenceServer(root);
let browser;
try {
  browser = await openBrowser();
  const page = await browser.newPage({ viewport: { width: 1440, height: 900 }, reducedMotion: 'reduce' });
  page.setDefaultTimeout(8_000);
  const diagnostics = browserDiagnostics(page);
  const url = server.url + '/' + entry;
  await page.goto(url);
  // Headless playback is muted by the runner. Verify starting and advancing the decoded track.
  await page.locator('#setup-music').click();
  await page.waitForFunction(() => !matchIntroMusic?.paused && matchIntroMusic?.currentTime > 0.1);
  await page.locator('#players').selectOption('2');
  await page.locator('#start-match').click();
  for (let step = 0; step < 3 && await page.locator('#ready').isVisible(); step++) {
    await page.locator('#ready').click();
  }
  assert.equal(await page.locator('#ready').isVisible(), false);
  await page.locator('#stop-dollar').click();
  if (await page.locator('#travel').isVisible()) await page.locator('#travel').click();
  await page.locator('#shop-dialog[data-storefront="dollar"]').waitFor();
  assert.equal(await page.locator('#map-world #shop-dialog').count(), 1);
  assert.equal(await page.locator('#shop-dialog [data-portrait-scene="dollar"] img').count(), 3);
  await page.waitForFunction(() => gameMusic?.source.includes('dollarish.mp3') && gameMusic.audio.currentTime > 0.1);
  await screenshot(page, 'v1-dollarish-desktop.png');
  await page.locator('#open-phone').click();
  await page.locator('#game-phone').waitFor();
  const phoneClose = page.locator('#game-phone').getByRole('button', { name: 'Close', exact: true });
  if (await phoneClose.isVisible()) await phoneClose.click();
  else await page.keyboard.press('Escape');
  assert.equal(await page.locator('#shop-dialog[data-storefront="dollar"]').isVisible(), true);
  await page.locator('#shop-dialog').getByRole('button', { name: 'Close location' }).click();
  for (const district of ['main', 'campus', 'main', 'retail', 'industry', 'night', 'main']) {
    await page.locator(`#map-world .vga-district-link[data-destination="${district}"]:visible`).first().click();
    assert.equal(await page.locator(`#locations button[data-district="${district}"]:visible`).count() > 0, true);
  }
  await page.locator('#stop-corner').click();
  if (await page.locator('#travel').isVisible()) await page.locator('#travel').click();
  await page.locator('#shop-dialog[data-storefront="corner"]').waitFor();
  await page.locator('#shop-items [data-details-item="corner-crackers"]').click();
  await page.waitForFunction(() => !document.getElementById('shop-inspector').hidden);
  await page.locator('#shop-items button[data-item="corner-crackers"]').click();
  assert.match(await page.locator('#shop-purchase-message').textContent(), /\$\d+\.\d{2}/);
  assert.equal(await page.locator('#shop-dialog').getAttribute('data-purchased-item'), 'corner-crackers');
  await screenshot(page, 'v1-corner-stop-desktop.png');

  const data = await page.evaluate(() => {
    const storeItems = Object.entries(shopCatalog).flatMap(([venue, items]) =>
      items.map((item) => ({
        venue,
        ...item,
        artPath: shopProductSpriteDirectories[venue] && `${shopProductSpriteDirectories[venue]}/${item.id}.png`,
      })));
    const costumes = clubCostumes.map((item) => ({
      ...item, artPath: `${shopProductSpriteDirectories.threads}/${item.id}.png`,
    }));
    const films = cinema.movies.map((movie) => ({
      ...movie, price: cinema.price, artPath: `./location-art/cinemeh-posters/${movie.poster}.png`,
    }));
    const portraitLayers = [...document.querySelectorAll('[data-portrait-scene]')].map((scene) => ({
      venue: scene.dataset.portraitScene,
      layers: [...scene.querySelectorAll('img')].map((node) => node.getAttribute('src')),
    }));
    const audio = [...new Set([
      ...Object.values(buildingTracks).map((track) => `${gameAudioDirectory}${track}.mp3`),
      ...['introtheme', 'weekend', 'cbcnews', 'jones-travel', 'travel_b_dark',
        'sfx_buy', 'sfx_eatgarbage', 'sfx_endturn', 'sfx_gotjob', 'sfx_hourslost',
        'sfx_lottery', 'sfx_news', 'sfx_nojob', 'sfx_relax', 'sfx_rentdue', 'sfx_work',
      ].map((track) => `${gameAudioDirectory}${track}.mp3`),
      './audio/HighGroundCoffee.mp3',
    ])];
    const mapControls = ['map-week', 'cash', 'go-to-work', 'go-to-fast-food', 'go-home',
      'go-to-university', 'open-phone', 'map-city', 'hours-progress', 'health-progress',
      'shop-dialog', 'bank-dialog', 'rest', 'overview', 'vga-district-view'].map((id) => ({
      id, withinMap: document.getElementById('atlas').contains(document.getElementById(id)),
    }));
    return {
      storeItems, costumes, films, portraitLayers, audio, mapControls,
      places: locations, districts, roads,
      geometry: globalThis.fewstersAtlasGeometry,
      districtLayouts: globalThis.fewstersVgaDistrictLayouts,
      courses: universityCourses, jobs: townJobs, transfers: transferableWorkSources,
      civic: { civicRules, roadEventRules, slumRaids, companyScandals, cbcEmployerHeadlines, cbcRivalHeadlines },
    };
  });

  const assets = new Map();
  for (const record of [...data.storeItems, ...data.costumes, ...data.films]) {
    if (record.artPath) assets.set(record.artPath, 'product');
  }
  for (const { layers } of data.portraitLayers) {
    for (const path of layers) assets.set(path, 'portrait');
  }
  for (const path of data.audio) assets.set(path, 'audio');
  const atlasDirectory = 'outputs/fewsters-board-art/vga-redrawn-v2';
  const walkMap = (value) => {
    if (typeof value === 'string') {
      const source = value.split('?')[0];
      if (source.endsWith('.png')) assets.set(`${atlasDirectory}/${source}`, 'map');
      if (source.startsWith('sprites/') && source.endsWith('.png')) {
        assets.set(`${atlasDirectory}/${source.replace('sprites/', 'blended-sprites/')}`, 'map');
      }
    }
    if (value && typeof value === 'object') Object.values(value).forEach(walkMap);
  };
  walkMap(data.geometry);
  walkMap(data.districtLayouts);
  for (const look of ['default', 'sexy-sasquatch', 'deep-sea-dazzler', 'sparkly-lumberjack']) {
    for (const pose of ['rest', 'idle', 'flourish', ...['idle', 'flourish'].flatMap((move) =>
      [1, 2, 3, 4, 5].map((frame) => `${move}-${frame}`))]) {
      assets.set(`location-art/bare-necessities-dancers/${look}-${pose}.png`, 'portrait-animation');
    }
  }
  for (const name of await readdir(join(root, atlasDirectory, 'district-backgrounds'))) {
    // These replacement files are chosen dynamically by the current district ID.
    assets.set(`${atlasDirectory}/district-backgrounds/${name}`, 'map');
  }

  const observedResources = [...diagnostics.responses].sort().map((path) => path.slice(1));
  const sources = Object.fromEntries([...checksums].filter(([path]) => /\.(?:html|js|css)$/.test(path)));
  for (const file of Object.keys(sources)) {
    if (file.startsWith(atlasDirectory)) continue;
    const code = await readFile(join(root, file), 'utf8');
    for (const [path] of code.matchAll(/\.\/[\w/-]+\.(?:html|css|js|png|webp|svg|gif|jpe?g|mp3)\b/g)) {
      assets.set(path, assets.get(path) ?? 'literal');
    }
  }
  const normalizedAssets = new Map([...assets.entries()].map(([path, kind]) =>
    [path.replace(/^\.\//, '').split('?')[0], kind]));
  const assetChecks = [...normalizedAssets.entries()].map(([path, kind]) =>
    ({ path, kind, sha256: checksums.get(path) ?? null }));
  const missing = assetChecks.filter(({ sha256 }) => !sha256);
  const manifest = {
    source: { entry, baseCommit: '61082dabe694f35ff98f11c510bae85fa9be26d1', workingTree: true, sources },
    ...data, assetChecks, observedResources, browserErrors: diagnostics.errors,
  };
  if (process.env.FASTLANE_WRITE_V1_MANIFEST === '1') {
    await mkdir('tests/fixtures', { recursive: true });
    await writeFile('tests/fixtures/v1-registry.json', JSON.stringify(manifest, null, 2) + '\n');
  }
  console.log(JSON.stringify({
    verifiedChecksums: checksums.size,
    locations: data.places.length,
    catalogRows: data.storeItems.length,
    films: data.films.length,
    costumes: data.costumes.length,
    courses: data.courses.length,
    jobs: data.jobs.length,
    assetsChecked: assetChecks.length,
    browserResources: observedResources.length,
    missing, browserErrors: diagnostics.errors,
    mapControls: data.mapControls,
  }, null, 2));
  assert.deepEqual(missing, []);
  assert.deepEqual(diagnostics.errors, []);
} finally {
  await browser?.close();
  await server.close();
}
