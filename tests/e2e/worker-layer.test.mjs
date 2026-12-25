import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import { test } from 'node:test';
import { openBrowser } from './browser.mjs';

const entry = process.env.FASTLANE_WEB_URL ?? 'http://127.0.0.1:5173/';
const button = (scope, name) => scope.getByRole('button', { name, exact: typeof name === 'string' });
const illustratedWorkers = [
  ['Brent', 'brent', 'brent'],
  ['Brad', 'brad'],
  ['Cali', 'cali', 'cali'],
  ['Colton', 'blue-hoodie', 'blue-hoodie'],
  ['Lei', 'lei'],
  ['Grandma', 'grandma'],
  ['Mason', 'mason', 'mason'],
  ['Yullia', 'yullia', 'yullia'],
  ['Konstantine', 'konstantine', 'konstantine'],
  ['White Guy', 'beanie', 'white-guy'],
  ['Black Guy', 'cap', 'black-guy'],
  ['White Lady', 'curls', 'white-lady'],
  ['Black Lady', 'braids', 'black-lady'],
  ['Asian Guy', 'crop', 'asian-guy'],
  ['Asian Lady', 'bob', 'asian-lady'],
];
const backgroundSource = '../../reference/v1/location-art/poutine-palace-background.png';

async function frozenImage(page, image, path) {
  await image.waitFor();
  const url = await image.evaluate(async element => {
    await element.decode();
    return element.currentSrc;
  });
  const response = await page.request.get(url, { timeout: 6000 });
  assert(response.ok(), `Image returned HTTP ${response.status()}`);
  assert.deepEqual(await response.body(), await readFile(new URL(path, import.meta.url)));
  return url;
}

function renderedSilhouette(image) {
  return image.evaluate(element => {
    const rect = element.getBoundingClientRect();
    const covers = (x, y) => document.elementsFromPoint(rect.x + x * rect.width, rect.y + y * rect.height).includes(element);
    return {
      width: rect.width,
      height: rect.height,
      center: covers(.5, .45),
      upperLeft: covers(.05, .1),
      upperRight: covers(.95, .1),
    };
  });
}

async function visitPoutine(page) {
  await page.getByRole('combobox', { name: 'Map view', exact: true }).selectOption({ label: 'Main Street' });
  await button(page, 'Poutine Palace').click();
  await button(page.getByRole('dialog', { name: 'Travel review', exact: true }), 'Confirm trip').click();
  const venue = page.getByRole('region', { name: 'Poutine Palace venue', exact: true });
  await venue.waitFor();
  return venue;
}

for (const [name, id, sprite] of illustratedWorkers) test(`Shared-device paid work keeps ${name}'s selected illustration over the frozen venue backdrop`, {
  timeout: 35_000,
}, async () => {
  const coworker = id === 'beanie' ? 'Black Guy' : 'White Guy';
  const portraitSource = sprite ? `../../assets/graphics/portraits/${sprite}-illustrated.png`
    : `../../reference/v1/location-art/player-portraits/${id}-illustrated.png`;
  const portraitSelector = `img[data-portrait-id="${id}"]`;
  const browser = await openBrowser();
  try {
    const page = await browser.newPage({ viewport: { width: 1366, height: 768 }, reducedMotion: 'reduce',
      ignoreHTTPSErrors: new URL(entry).protocol === 'https:' });
    page.setDefaultTimeout(7000);
    await page.goto(entry);
    await button(page, 'Play on one screen').click();
    await page.getByRole('combobox', { name: 'Opening profile', exact: true }).selectOption('guided');
    await page.getByRole('combobox', { name: 'Player 2 portrait', exact: true }).selectOption({ label: coworker });
    await page.getByRole('combobox', { name: 'Player 1 portrait', exact: true }).selectOption({ label: name });
    const setup = page.locator(`#setup ${portraitSelector}`);
    const frozenUrl = await frozenImage(page, setup, portraitSource);

    await button(page, 'Start game').click();
    await button(page, 'Ready').click();
    const hud = page.locator(`.hud ${portraitSelector}`);
    assert.equal(await frozenImage(page, hud, portraitSource), frozenUrl);
    const workplace = await visitPoutine(page);
    await workplace.getByRole('img', { name: `${coworker} at work`, exact: true }).waitFor();
    assert.equal(await workplace.locator(`[data-worker-portrait][data-portrait-id="${id}"]`).count(), 0);
    const defaultBackdrop = await frozenImage(page, workplace.locator('.portrait-background'), backgroundSource);
    const bubble = button(workplace, 'Dismiss greeting');
    if (await bubble.isVisible()) await bubble.click();
    await button(workplace, 'Work shift').click();
    await workplace.getByText(/earned \$\d+\.\d{2}/i).first().waitFor();

    await button(page, 'End Week').click();
    const ready = button(page, 'Ready');
    await ready.waitFor();
    assert.equal(await page.locator(`.private ${portraitSelector}`).count(), 0);
    await ready.click();
    const visitor = await visitPoutine(page);
    const worker = visitor.getByRole('img', { name: `${name} at work`, exact: true });
    await worker.waitFor();
    assert.equal(await worker.getAttribute('data-portrait-id'), id);
    assert.equal(await frozenImage(page, worker, portraitSource), frozenUrl);
    assert.equal(await visitor.locator('[data-employee-mouth], [data-employee-portrait]').count(), 0);

    const backdrop = visitor.locator('.portrait-background');
    assert.equal(await frozenImage(page, backdrop, backgroundSource), defaultBackdrop);
    for (const viewport of [{width:1366,height:768}, {width:390,height:844}]) {
      await page.setViewportSize(viewport);
      const {width, height, center, upperLeft, upperRight} = await renderedSilhouette(worker);
      const scenery = await backdrop.boundingBox();
      assert(width > 0 && height > 0 && scenery);
      assert.deepEqual([width, height], [scenery.width, scenery.height]);
      assert(center && !upperLeft && !upperRight, 'The silhouette shows the worker and reveals the venue in the corners');
    }
    await page.setViewportSize({width:1366,height:768});
    const mountedBackdrop = await backdrop.elementHandle();
    assert(mountedBackdrop);
    await button(visitor, /^Garden Salad Poutine/).click();
    assert(await mountedBackdrop.evaluate(element => element.isConnected));
    await mountedBackdrop.dispose();
    assert(await worker.isVisible());
  } finally {
    await browser.close();
  }
});
