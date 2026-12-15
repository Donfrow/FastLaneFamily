import assert from 'node:assert/strict';
import { test } from 'node:test';
import { browserDiagnostics, openBrowser, screenshot } from './browser.mjs';
import { openReferenceServer } from './reference-server.mjs';

test('Frozen V1 live VGA entry loads the map, layered shop art, and playable audio', { timeout: 30_000 }, async () => {
  const server = await openReferenceServer('reference/v1');
  let browser;
  try {
    browser = await openBrowser();
    const page = await browser.newPage({ viewport: { width: 1440, height: 900 }, reducedMotion: 'reduce' });
    page.setDefaultTimeout(7_500);
    const diagnostics = browserDiagnostics(page);
    await page.addInitScript(() => {
      const sources = [];
      const NativeAudio = window.Audio;
      window.Audio = function (src) {
        const instance = new NativeAudio(src);
        instance.addEventListener('playing', () => sources.push(new URL(instance.currentSrc).pathname));
        return instance;
      };
      window.playedReferenceAudio = sources;
    });
    await page.goto(`${server.url}/fewsters-in-the-fast-lane-vga.html`);
    await page.locator('#match-setup[open]').waitFor();
    await page.locator('#players').selectOption('2');
    await page.locator('#start-match').click();
    for (let step = 0; step < 3 && await page.locator('#ready').isVisible(); step++) {
      await page.locator('#ready').click();
    }
    await page.locator('#atlas #map').waitFor();
    for (const id of ['open-phone', 'map-city', 'map-week', 'hours-progress']) {
      assert.equal(await page.locator(`#atlas #${id}`).count(), 1, `${id} belongs to the map`);
    }
    assert.equal(await page.locator('#atlas #rest').count(), 0, 'V1 End Week is outside the map');
    assert.equal(await page.locator('.sidebar-footer #rest').count(), 1);
    await screenshot(page, 'reference-desktop-map.png');

    for (const [location, track] of [['dollar', 'dollarish'], ['corner', 'cornerstop']]) {
      if (location === 'corner') await page.getByRole('button', { name: /show Main Street/i }).first().click();
      await page.locator(`#locations #stop-${location}`).click();
      if (await page.locator('#travel').isVisible()) await page.locator('#travel').click();
      const venue = page.locator(`#shop-dialog[open][data-storefront="${location}"]`);
      await venue.waitFor({ timeout: 7_500 });
      for (const selector of [
        `[data-employee-portrait="${location}"]`,
        `[data-portrait-scene="${location}"] .location-portrait-background`,
      ]) {
        const image = venue.locator(selector);
        await image.waitFor();
        assert(await image.evaluate(element => element.complete && element.naturalWidth > 0));
      }
      await page.waitForFunction(name => window.playedReferenceAudio.some(src => src.endsWith(`/${name}.mp3`)), track);
      await screenshot(page, `reference-${location}.png`);
      await venue.getByRole('button', { name: /close location/i }).click();
    }
    assert.deepEqual(diagnostics.errors, []);
  } finally {
    await browser?.close();
    server.close();
  }
});
