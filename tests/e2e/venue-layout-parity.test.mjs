import assert from 'node:assert/strict';
import { mkdir, readFile, writeFile } from 'node:fs/promises';
import { join } from 'node:path';
import test from 'node:test';
import { openBrowser } from './browser.mjs';
import { openReferenceServer } from './reference-server.mjs';

const v2Entry = process.env.FASTLANE_WEB_URL ?? 'http://127.0.0.1:5173/';
const evidence = process.env.FASTLANE_QA_SCREENSHOTS;
const auditOnly = process.env.FASTLANE_LAYOUT_AUDIT_ONLY === '1';
const town = JSON.parse(await readFile(new URL('../../packages/game-core/town-data.json', import.meta.url), 'utf8'));
const flagged = new Set(['bulk','gated','uni','techno','hospital','river-park','library','threads','bank','cinema',
  'west-park','pawn','slum','hernias-lumber','cracker-factory','leaky','box-factory','warehouse','bare','casino']);
const profiles = [['desktop', { width: 1440, height: 900 }], ['phone', { width: 390, height: 844 }]];
const button = (page, name) => page.getByRole('button', { name, exact: true });

async function beginFrozen(page, url) {
  await page.goto(`${url}/fewsters-in-the-fast-lane-vga.html`);
  await page.locator('#players').selectOption('1');
  await page.locator('#profile').selectOption('career');
  await page.locator('#start-match').click();
  const ready = page.locator('#ready');
  for (let step = 0; step < 5 && await ready.isVisible(); step++) await ready.click();
  await page.locator('#map-city').waitFor();
}

async function beginV2(page) {
  await page.goto(v2Entry);
  await button(page, 'Play on one screen').click();
  await page.getByLabel('Players', { exact: true }).selectOption('1');
  await page.getByRole('combobox', { name: 'Starting transport', exact: true }).selectOption('career');
  await button(page, 'Start game').click();
  await button(page, 'Ready').click();
}

async function visitFrozen(page, place) {
  if (!await page.locator(`#stop-${place.id}`).isVisible()) {
    await button(page, 'Show City Map').click();
    await page.locator(`#map-world .vga-district-link[data-destination="${place.district}"]:visible`).first().click();
  }
  await page.locator(`#stop-${place.id}`).click();
  const venue = page.locator('#shop-dialog[open]');
  const travel = page.locator('#travel:visible');
  await venue.or(travel).first().waitFor();
  if (await travel.isVisible()) await travel.click();
  await venue.waitFor();
  assert.equal(await page.evaluate(() => state.current), place.id);
  return venue;
}

async function visitV2(page, place, district) {
  await page.getByLabel('Map view', { exact: true }).selectOption(district.name);
  await button(page, place.name).click();
  const venue = page.getByRole('region', { name: `${place.name} venue`, exact: true });
  const travel = page.getByRole('dialog', { name: 'Travel review', exact: true });
  await venue.or(travel).first().waitFor();
  if (await travel.isVisible()) {
    await travel.getByRole('radio', { name: 'Chauffeur', exact: true }).check();
    await button(travel, 'Confirm trip').click();
  }
  await venue.waitFor();
  return venue;
}

const regions = {
  v1: { board: '#map-world', title: '#shop-title', close: '.location-close', left: '#shop-rail',
    center: '#shop-catalog', right: '.location-player-rail', backdrop: '.location-portrait-background, .location-scenery',
    greeting: '#shop-greeting', actions: '#shop-location-actions' },
  v2: { board: '.map-viewport', map: '.map-frame', hud: '.hud', title: '.panel-header h2', close: '.panel-header .close', left: '.rail',
    center: '.catalog', right: '.right-rail', backdrop: '.portrait-background, .location-scenery, .park-scene img, .apartment-scene img',
    greeting: '.greeting', actions: '.venue-actions' },
};

async function inspect(venue, selectors) {
  return venue.evaluate((panel, keys) => {
    function visible(node) {
      return node && node.getBoundingClientRect().width > 0 && node.getBoundingClientRect().height > 0 &&
        getComputedStyle(node).visibility === 'visible';
    }
    function rect(node) {
      if (!visible(node)) return null;
      const { x, y, width, height } = node.getBoundingClientRect();
      return [x, y, width, height].map(value => Math.round(value * 10) / 10);
    }
    function labels(node) {
      if (!visible(node)) return [];
      return [...node.querySelectorAll('button, select, input, a[href]')].filter(visible).slice(0, 16).map(control =>
        (control.getAttribute('aria-label') || (control instanceof HTMLSelectElement ? control.selectedOptions[0]?.label : control.innerText) ||
          control.name || control.value).trim().replace(/\s+/g, ' '));
    }
    const elements = Object.fromEntries(Object.entries(keys).map(([region, selector]) => [region,
      ['board', 'map', 'hud'].includes(region) ? document.querySelector(selector) : [...panel.querySelectorAll(selector)].find(visible)]));
    const { left, center, right, backdrop, title, close } = elements;
    const closeRect = close?.getBoundingClientRect();
    const closeHit = closeRect && close.contains(document.elementFromPoint(closeRect.x + closeRect.width / 2, closeRect.y + closeRect.height / 2));
    const style = getComputedStyle(panel);
    return {
      ...Object.fromEntries(Object.entries(elements).map(([key, node]) => [key, rect(node)])),
      shell: rect(panel), closeHit, screenHeight: innerHeight,
      sceneryLayout: panel.classList.contains('apartment'),
      heading: title?.textContent.trim(), font: title && getComputedStyle(title).font,
      fill: style.backgroundColor, border: `${style.borderTopWidth} ${style.borderTopStyle} ${style.borderTopColor}`,
      backdropAsset: backdrop?.getAttribute('src'),
      leftControls: labels(left), centerControls: labels(center), rightControls: labels(right),
      centerText: center?.innerText.replace(/\s+/g, ' ').trim().slice(0, 320), actionControls: labels(elements.actions),
    };
  }, selectors);
}

async function gather(version, browser, url) {
  const result = {};
  for (const [profile, viewport] of profiles) {
    const rows = {};
    for (let offset = 0; offset < town.districts.length; offset += 2) {
      await Promise.all(town.districts.slice(offset, offset + 2).map(async district => {
        const places = town.locations.filter(place => place.district === district.id &&
          (version === 'v2' || place.id === 'dollar' || flagged.has(place.id)));
        if (!places.length) return;
        const page = await browser.newPage({ viewport, ignoreHTTPSErrors: true, reducedMotion: 'reduce' });
        page.setDefaultTimeout(10_000);
        try {
          if (version === 'v1') await beginFrozen(page, url);
          else await beginV2(page);
          for (const place of places) {
            let venue;
            try {
              venue = version === 'v1' ? await visitFrozen(page, place) : await visitV2(page, place, district);
              await venue.locator('img:visible').evaluateAll(images => Promise.all(images.map(image => image.decode())));
              rows[place.id] = { district: district.id, ...await inspect(venue, regions[version]) };
              if (evidence && (flagged.has(place.id) || place.id === 'dollar')) {
                await page.screenshot({ path: join(evidence, `${version}-${profile}-${place.id}.png`), animations: 'disabled' });
              }
              if (version === 'v2' && profile === 'phone') {
                await page.setViewportSize({ width: 844, height: 390 });
                const { board, shell, closeHit } = await inspect(venue, regions.v2);
                rows[place.id].landscape = { board, shell, closeHit };
                await page.setViewportSize(viewport);
              }
            } catch (error) {
              throw new Error(`${version} ${profile} ${place.id}: ${error.message}`, { cause: error });
            }
            const close = button(venue, version === 'v1' ? 'Close location' : 'Close venue');
            if (version === 'v2' && auditOnly && !rows[place.id].closeHit) {
              await close.focus();
              await page.keyboard.press('Enter');
            } else await close.click();
            await venue.waitFor({ state: 'hidden' });
          }
        } finally {
          await page.context().close();
        }
      }));
    }
    result[profile] = rows;
  }
  if (evidence) await writeFile(join(evidence, `${version}-venue-layout.json`), JSON.stringify(result, null, 2) + '\n');
  return result;
}

test('A short desktop venue is screen-centered with reachable HUD and Close controls', { timeout: 35_000 }, async () => {
  const browser = await openBrowser();
  try {
    const page = await browser.newPage({ viewport: { width: 1024, height: 600 }, ignoreHTTPSErrors: true,
      reducedMotion: 'reduce' });
    await beginV2(page);
    const place = town.locations.find(location => location.id === 'dollar');
    const district = town.districts.find(candidate => candidate.id === place.district);
    const venue = await visitV2(page, place, district);
    const { shell, screenHeight, hud, closeHit } = await inspect(venue, regions.v2);
    assert(Math.abs(shell[1] + shell[3] / 2 - screenHeight / 2) <= 2);
    assert(shell[1] >= hud[1] + hud[3] - 1);
    assert(closeHit);
    assert(await page.getByLabel('Map view', { exact: true }).evaluate(select => {
      const { x, y, width, height } = select.getBoundingClientRect();
      return select.contains(document.elementFromPoint(x + width / 2, y + height / 2));
    }));
  } finally {
    await browser.close();
  }
});

test('Frozen VGA opens the twenty reported venues and Dollarish at matching viewports', { timeout: 210_000 }, async () => {
  const server = await openReferenceServer('reference/v1');
  const browser = await openBrowser();
  try {
    if (evidence) await mkdir(evidence, { recursive: true });
    const result = await gather('v1', browser, server.url);
    for (const [profile, rows] of Object.entries(result)) {
      assert.deepEqual(Object.keys(rows).sort(), ['dollar', ...flagged].sort(), profile);
      for (const [id, row] of Object.entries(rows)) {
        assert(row.heading && row.shell && row.close, `${profile}: ${id}`);
        assert.deepEqual(row.shell.slice(2), rows.dollar.shell.slice(2), `${profile}: ${id} uses the Dollarish dimensions`);
      }
    }
  } finally {
    await browser.close();
    await server.close();
  }
});

test('Every V2 building keeps the Dollarish footprint for its current map frame', { timeout: 210_000 }, async () => {
  const browser = await openBrowser();
  try {
    if (evidence) await mkdir(evidence, { recursive: true });
    const result = await gather('v2', browser);
    const mismatches = [];
    for (const [profile, rows] of Object.entries(result)) {
      assert.deepEqual(Object.keys(rows).sort(), town.locations.map(place => place.id).sort(), profile);
      for (const [id, row] of Object.entries(rows)) {
        const [x, y, width, height] = row.shell;
        const [mapX, mapY, mapWidth, mapHeight] = row.board;
        if (!(x >= mapX - 1 && y >= mapY - 1 && x + width <= mapX + mapWidth + 1 &&
          y + height <= mapY + mapHeight + 1 && row.closeHit)) mismatches.push(`${profile}: ${id} bounds or close target`);
        if (profile === 'desktop' && Math.abs(x + width / 2 - row.map[0] - row.map[2] / 2) > 2) {
          mismatches.push(`${profile}: ${id} is not centered horizontally on the map`);
        }
        if (profile === 'desktop' && Math.abs(y + height / 2 - row.screenHeight / 2) > 2) {
          mismatches.push(`${profile}: ${id} is not centered vertically on the screen`);
        }
        if (row.hud && y < row.hud[1] + row.hud[3] - 1) {
          mismatches.push(`${profile}: ${id} covers the private HUD`);
        }
        const [, , baselineWidth, baselineHeight] = rows.dollar.shell;
        if ((profile === 'desktop' || !row.sceneryLayout) &&
          (Math.abs(width - baselineWidth) > 1 || Math.abs(height - baselineHeight) > 1)) {
          mismatches.push(`${profile}: ${id} ${width}x${height}, Dollarish ${baselineWidth}x${baselineHeight}`);
        }
        if (row.landscape) {
          const [boardX, boardY, boardWidth, boardHeight] = row.landscape.board;
          const [left, top, dockWidth, dockHeight] = row.landscape.shell;
          const [, , baselineDockWidth, baselineDockHeight] = rows.dollar.landscape.shell;
          const dockGap = boardX + boardWidth - left - dockWidth;
          const fits = left >= boardX - 1 && dockGap >= -1 && top >= boardY - 1 &&
            top + dockHeight <= boardY + boardHeight + 1 && row.landscape.closeHit;
          const docked = Math.abs(dockWidth - baselineDockWidth) <= 1 && Math.abs(dockHeight - baselineDockHeight) <= 1 &&
            dockGap <= 10 && left > boardX + 100;
          if (!fits || (!row.sceneryLayout && !docked)) {
            mismatches.push(`short landscape: ${id} has a different dock or no reachable close`);
          }
        }
      }
    }
    if (auditOnly) console.log(`Measured V2 shell differences\n${mismatches.join('\n')}`);
    else {
      assert.deepEqual(mismatches, [], 'compared with Dollarish at the same viewport');
      for (const [profile, rows] of Object.entries(result)) {
        assert.deepEqual(rows.bank.leftControls.slice(0, 3), ['Savings', 'Loans', 'Stock Exchange'], profile);
        assert.deepEqual(rows.library.leftControls.slice(0, 4),
          ['Job Applications', 'Online Payments', 'Online Brokerage', profile === 'phone' ? 'Choose an option' : 'All'], profile);
        assert.deepEqual(rows.hospital.centerControls.slice(0, 4), ['Doctor visit', 'See doctor', 'Dietician', 'See Dietician'], profile);
      }
    }
  } finally {
    await browser.close();
  }
});

test('Cinemeh puts a directly purchasable quoted action beside each film title', { timeout: 50_000 }, async () => {
  const browser = await openBrowser();
  const cinema = town.locations.find(place => place.id === 'cinema');
  const district = town.districts.find(region => region.id === cinema.district);
  function cash(hud) {
    const digits = hud.match(/Cash\s*\$([\d,]+\.\d{2})/)?.[1];
    assert(digits, 'active player has a visible cash value');
    return Math.round(Number(digits.replaceAll(',', '')) * 100);
  }
  try {
    for (const [profile, viewport] of profiles) {
      const page = await browser.newPage({ viewport, ignoreHTTPSErrors: true, hasTouch: profile === 'phone', reducedMotion: 'reduce' });
      page.setDefaultTimeout(10_000);
      try {
        await beginV2(page);
        const venue = await visitV2(page, cinema, district);
        const filmActions = venue.locator('button[data-film]');
        const filmTitles = venue.locator('button[data-service-option]');
        const inspector = venue.locator('.right-rail .item-details');
        assert.equal(await filmActions.count(), 5, profile);
        assert.equal(await filmTitles.count(), 5, profile);
        assert.equal(await venue.locator('.right-rail img.item-art').count(), 1, profile);
        assert.equal(await inspector.count(), 0, profile);
        const titles = await filmTitles.evaluateAll(rows => rows.map(row => ({ id: row.dataset.serviceOption, title: row.textContent.trim() })));
        assert.equal(new Set(titles.map(row => row.id)).size, 5, profile);
        for (const { id, title } of titles) {
          const purchase = button(venue, `Watch ${title} for $12.00`);
          assert.equal(await purchase.innerText(), '$12.00', title);
          assert.equal(await purchase.getAttribute('data-film'), id);
          assert(await purchase.evaluate(control => !!control.parentElement.querySelector(`button[data-service-option="${control.dataset.film}"]`)), title);
        }
        const greeting = button(venue, 'Dismiss greeting');
        if (await greeting.isVisible()) await greeting.click();
        const hud = page.locator('.hud');
        const before = cash(await hud.innerText());
        const { title } = titles[1];
        const purchase = button(venue, `Watch ${title} for $12.00`);
        if (profile === 'phone') await purchase.tap();
        else await purchase.click();
        await venue.getByText(`Watched ${title}`, { exact: false }).waitFor();
        assert.equal(await page.getByRole('dialog').count(), 0, profile);
        assert.equal(cash(await hud.innerText()), before - 1200, profile);
        await button(venue, titles[2].title).click();
        await inspector.waitFor();
        assert.equal(await venue.getByRole('img', { name: titles[2].title, exact: true }).count(), 1, profile);
        assert.equal(cash(await hud.innerText()), before - 1200, profile);
      } finally {
        await page.context().close();
      }
    }
  } finally {
    await browser.close();
  }
});
