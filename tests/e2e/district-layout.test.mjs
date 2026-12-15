import assert from 'node:assert/strict';
import { test } from 'node:test';
import { roads } from '../../packages/game-core/index.ts';
import atlas from '../../apps/web/map-data.json' with { type: 'json' };
import { openBrowser } from './browser.mjs';

const entry = process.env.FASTLANE_WEB_URL ?? 'http://127.0.0.1:5173/';
const button = (page, name) => page.getByRole('button', { name, exact: true });
const camera = page => page.getByRole('combobox', { name: 'Map view', exact: true });
const districts = ['west', 'main', 'night', 'campus', 'retail', 'industry'];
const links = {
  west: ['main'],
  main: ['west', 'campus', 'retail', 'night', 'night'],
  night: ['main', 'main', 'industry'],
  campus: ['main'],
  retail: ['main', 'industry'],
  industry: ['retail', 'night'],
};
const layouts = [
  [1366, 768], [950, 780], [390, 844], [320, 700], [844, 390], [640, 320],
];
// Native pixel rows at the building-side sidewalk edges in the district backdrops.
const sidewalkRows = {
  west: [181, 631], main: [181, 634], night: [634], campus: [193, 336, 623],
  retail: [201, 620], industry: [208, 398, 634],
};
const raster = { left: 0, top: 0, right: 1080, bottom: 710 };

test('Cracker Factory shares Leaky Valve’s center and Hernia’s Lumber shares Cracker Factory’s left edge', () => {
  for (const map of [atlas.city, atlas.industry]) {
    const cracker = map.pieces.find(piece => piece.sprite.endsWith('/cracker-factory.png'));
    const lumber = map.pieces.find(piece => piece.sprite.endsWith('/hernias-lumber.png'));
    assert(Math.abs(lumber.box[0] - cracker.box[0]) < 0.01);
    assert(map.lots['hernias-lumber'][0] > map.lots.leaky[0]);
    assert.equal(map.lots['cracker-factory'][0], map.lots.leaky[0]);
    for (const venue of ['leaky', 'cracker-factory', 'hernias-lumber']) {
      const { box: [left, , width] } = map.pieces.find(piece => piece.sprite.endsWith(`/${venue}.png`));
      assert(Math.abs(left + width / 2 - map.lots[venue][0]) < 0.1, venue);
      assert(Math.abs(map.lots[venue][0] - map.points[venue][0]) < 0.01, venue);
    }
  }
});

const contains = (outer, inner) => ['left', 'top'].every(edge => inner[edge] + 1 >= outer[edge]) &&
  ['right', 'bottom'].every(edge => inner[edge] <= outer[edge] + 1);
const overlap = (a, b) => Math.min(a.right, b.right) - Math.max(a.left, b.left) > 1 &&
  Math.min(a.bottom, b.bottom) - Math.max(a.top, b.top) > 1;

async function openGame(page) {
  await page.goto(entry);
  await button(page, 'Play on one screen').click();
  await button(page, 'Start game').click();
  await button(page, 'Ready').click();
}

async function measure(page) {
  return page.locator('.map-viewport').evaluate(map => {
    const bounds = element => {
      const { left, top, right, bottom } = element.getBoundingClientRect();
      return { left, top, right, bottom };
    };
    const frame = map.querySelector('.map-frame');
    const shell = map.querySelector('.map-shell');
    const header = map.querySelector('.map-header');
    const targetMeasure = element => {
      const rect = bounds(element);
      const hit = document.elementFromPoint((rect.left + rect.right) / 2, (rect.top + rect.bottom) / 2);
      return { rect, label: element.getAttribute('aria-label'), target: element.dataset.camera, hit: element.contains(hit),
        blocker: hit?.closest('button')?.getAttribute('aria-label') };
    };
    return {
      viewport: bounds(map), shell: bounds(shell), frame: bounds(frame), header: bounds(header),
      headerItems: [...header.querySelectorAll('.map-status > span, button')].map(element => {
        const rect = bounds(element);
        const hit = document.elementFromPoint((rect.left + rect.right) / 2, (rect.top + rect.bottom) / 2);
        return { rect, label: element.getAttribute('aria-label') || element.textContent,
          reachable: !element.matches('button:not(:disabled)') || element.contains(hit) };
      }),
      clocks: bounds(map.querySelector('.map-clocks')),
      end: bounds(map.querySelector('.map-end-actions button')),
      signs: [...frame.querySelectorAll('.district-sign')].map(targetMeasure),
      venues: [...frame.querySelectorAll('.destination')].map(targetMeasure),
    };
  });
}

for (const [width, height] of layouts) {
  test(`district frames, clock bar, and reciprocal signs fit at ${width}×${height}`, { timeout: 50_000 }, async () => {
    const browser = await openBrowser();
    try {
      const phone = width <= 720 || height <= 520;
      const page = await browser.newPage({
        viewport: { width, height }, hasTouch: phone, isMobile: phone, reducedMotion: 'reduce',
        ignoreHTTPSErrors: new URL(entry).protocol === 'https:',
      });
      await openGame(page);
      const screen = { left: 0, top: 0, right: width, bottom: height };
      for (const district of districts) {
        await camera(page).selectOption(district);
        const { viewport, shell, frame, header, headerItems, clocks, end, signs, venues } = await measure(page);
        assert(contains(screen, viewport), `${district} map viewport ${JSON.stringify(viewport)}`);
        for (const [element, rect] of Object.entries({ shell, end })) {
          assert(contains(viewport, rect), `${district} ${element} ${JSON.stringify(rect)} outside ${JSON.stringify(viewport)}`);
        }
        for (const [element, rect] of Object.entries({ frame, header, clocks })) {
          assert(contains(shell, rect), `${district} ${element} outside the map shell`);
        }
        for (const { rect, label, reachable } of headerItems) {
          assert(contains(header, rect), `${district} ${label} ${JSON.stringify(rect)} outside ${JSON.stringify(header)}`);
          assert(reachable, `${district} ${label} cannot be clicked at its center`);
        }
        assert(!overlap(frame, clocks) && !overlap(frame, header) && !overlap(shell, end), `${district} map controls overlap`);
        for (const { label, rect, hit, blocker } of venues) {
          assert(contains(frame, rect), `${district} ${label} outside map artwork`);
          assert(hit, `${district} ${label} cannot be clicked at its center${blocker ? ` (blocked by ${blocker})` : ''}`);
        }
        assert.deepEqual(signs.map(sign => sign.target).sort(), [...links[district]].sort());
        for (const [index, sign] of signs.entries()) {
          assert(contains(frame, sign.rect), `${district} ${sign.label} outside map artwork`);
          assert(sign.hit, `${district} ${sign.label} cannot be clicked at its center`);
          assert(!overlap(sign.rect, clocks) && !overlap(sign.rect, end), `${district} ${sign.label} overlaps the controls`);
          for (const other of signs.slice(index + 1)) {
            assert(!overlap(sign.rect, other.rect), `${district} ${sign.label} overlaps ${other.label}`);
          }
          if (phone) await button(page, sign.label).tap();
          else await button(page, sign.label).click();
          assert.equal(await camera(page).inputValue(), sign.target);
          const returnSign = page.locator(`.district-sign[data-camera="${district}"]`).first();
          if (phone) await returnSign.tap();
          else await returnSign.click();
          assert.equal(await camera(page).inputValue(), district);
        }
      }
    } finally {
      await browser.close();
    }
  });
}

test('district buildings meet the painted sidewalks and keep side roads clear', { timeout: 30_000 }, async () => {
  const browser = await openBrowser();
  try {
    const page = await browser.newPage({ viewport: { width: 1366, height: 768 },
      ignoreHTTPSErrors: new URL(entry).protocol === 'https:' });
    await openGame(page);
    for (const district of districts) {
      await camera(page).selectOption(district);
      const footprints = await page.locator('.map-art img').evaluateAll(async (images, { right, bottom }) => {
        return Promise.all(images.map(async image => {
          await image.decode();
          const { naturalWidth: width, naturalHeight: height } = image;
          const canvas = document.createElement('canvas');
          canvas.width = width;
          canvas.height = height;
          const context = canvas.getContext('2d');
          context.drawImage(image, 0, 0);
          const pixels = context.getImageData(0, 0, width, height).data;
          let minX = width, minY = height, maxX = 0, maxY = 0;
          for (let index = 0; index < width * height; index++) {
            if (pixels[index * 4 + 3] < 128) continue;
            const x = index % width;
            const y = Math.floor(index / width);
            minX = Math.min(minX, x);
            minY = Math.min(minY, y);
            maxX = Math.max(maxX, x + 1);
            maxY = Math.max(maxY, y + 1);
          }
          const x = value => (parseFloat(image.style.left) + value / width * parseFloat(image.style.width)) * right / 100;
          const y = value => (parseFloat(image.style.top) + value / height * parseFloat(image.style.height)) * bottom / 100;
          return { art: image.src.split('/').at(-1), left: x(minX), right: x(maxX), top: y(minY), bottom: y(maxY) };
        }));
      }, raster);
      assert(footprints.length > 0);
      const widthOf = ({ left, right }) => right - left;
      if (district === 'night') {
        const widths = footprints.map(widthOf);
        assert(Math.max(...widths) <= Math.min(...widths) * 1.15, 'South End facades have comparable widths');
      }
      if (district === 'industry') {
        const artNamed = name => footprints.find(({ art }) => art.startsWith(name));
        const warehouse = artNamed('warehouse');
        const westRoad = atlas.industry.points['industry-upper-west'][0] * raster.right / 100;
        assert(artNamed('hernias-lumber').left - (westRoad + 8) >= 24, 'Lumber yard has a visible gap from the west road');
        const factoryWidth = Math.max(widthOf(artNamed('box-factory')), widthOf(artNamed('cracker-factory')));
        assert(widthOf(warehouse) >= factoryWidth * 1.1, 'The warehouse is visibly wider than either factory');
        const screenshot = (await page.locator('.map-frame').screenshot()).toString('base64');
        const frontage = await page.evaluate(async ({ screenshot, warehouse, raster }) => {
          const { left, right, bottom } = warehouse;
          const background = new Image();
          background.src = `data:image/png;base64,${screenshot}`;
          await background.decode();
          const canvas = document.createElement('canvas');
          canvas.width = background.naturalWidth;
          canvas.height = background.naturalHeight;
          const context = canvas.getContext('2d');
          context.drawImage(background, 0, 0);
          return [0.15, 0.5, 0.85, 0.98].map(fraction => {
            const x = Math.round((left + fraction * (right - left)) * canvas.width / raster.right);
            const y = Math.round((bottom + 12) * canvas.height / raster.bottom);
            const [r, g, b] = context.getImageData(x, y, 1, 1).data;
            return { x, asphalt: b > r && b > g };
          });
        }, { screenshot, warehouse, raster });
        assert(frontage.every(({ asphalt }) => asphalt), `Painted street ends before the warehouse frontage ${JSON.stringify(frontage)}`);
      }
      const points = atlas[district].points;
      const lanes = roads.flatMap(({ a, b, id }) => {
        if (!points[a] || !points[b]) return [];
        const [[x1, y1], [x2, y2]] = [points[a], points[b]].map(([x, y])=>[x * raster.right / 100, y * raster.bottom / 100]);
        const vertical = x1 === x2;
        const halfLane = 8;
        return [{ id, left: Math.min(x1, x2) - (vertical ? halfLane : 0),
          right: Math.max(x1, x2) + (vertical ? halfLane : 0),
          top: Math.min(y1, y2) - (vertical ? 0 : halfLane),
          bottom: Math.max(y1, y2) + (vertical ? 0 : halfLane) }];
      });
      for (const [index, footprint] of footprints.entries()) {
        assert(contains(raster, footprint), `${district} ${footprint.art} is clipped at the edge of the backdrop`);
        assert(sidewalkRows[district].some(row => Math.abs(row - footprint.bottom) <= 1.5),
          `${district} ${footprint.art} bottom ${footprint.bottom.toFixed(1)} misses a painted sidewalk edge`);
        for (const lane of lanes) {
          assert(!overlap(footprint, lane), `${district} ${footprint.art} blocks ${lane.id}`);
        }
        for (const other of footprints.slice(index + 1)) {
          assert(!overlap(footprint, other), `${district} ${footprint.art} overlaps ${other.art}`);
        }
      }
    }
  } finally {
    await browser.close();
  }
});
