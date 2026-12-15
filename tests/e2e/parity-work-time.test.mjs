import assert from 'node:assert/strict';
import { test } from 'node:test';
import { openBrowser } from './browser.mjs';

const entry = process.env.FASTLANE_WEB_URL ?? 'http://127.0.0.1:5173/';
const button = (scope, name) => scope.getByRole('button', { name, exact: true });
const dialog = (page, name) => page.getByRole('dialog', { name, exact: true });

test('Work controls quote the exact partial shift and respect Show action times', { timeout: 40_000 }, async () => {
  const browser = await openBrowser({showActionTimes:true});
  try {
    const page = await browser.newPage({
      viewport: { width: 1366, height: 768 }, ignoreHTTPSErrors: true, reducedMotion: 'reduce',
    });
    page.setDefaultTimeout(8_000);
    await page.goto(entry);
    for (const label of ['Play on one screen', 'Start game', 'Ready']) await button(page, label).click();
    await page.getByRole('combobox', { name: 'Map view', exact: true }).selectOption({ label: 'Main Street' });
    await button(page, 'Poutine Palace').click();
    const review = dialog(page, 'Travel review');
    await review.getByRole('radio', { name: 'Rideshare', exact: true }).check();
    await button(review, 'Confirm trip').click();
    const diner = page.getByRole('region', { name: 'Poutine Palace venue', exact: true });
    const work = button(diner, 'Work shift');
    const workWeek = button(diner, 'Work for week');
    const hours = page.locator('.hud .stats > span').filter({ hasText: /^Hours/ }).locator('strong');
    await work.waitFor();
    assert.equal(await hours.innerText(), '58h');
    assert.equal(await work.innerText(), 'Work · 8h');
    assert.equal(await work.getAttribute('aria-description'), '8h');
    assert.equal(await workWeek.getAttribute('aria-description'), '58h');
    for (let shift = 0; shift < 7; shift++) await work.click();

    assert.equal(await hours.innerText(), '2h');
    assert.equal(await work.innerText(), 'Work · 2h');
    assert.equal(await work.getAttribute('aria-description'), '2h');
    assert.equal(await workWeek.getAttribute('aria-description'), '2h');
    await button(page, 'Phone').click();
    await button(dialog(page, 'Phone'), 'Game Settings').click();
    const settings = dialog(page, 'Game Settings');
    await settings.getByRole('checkbox', { name: 'Show action times', exact: true }).uncheck();
    await button(settings, 'Back to Phone').click();
    await button(dialog(page, 'Phone'), 'Close Phone').click();
    assert.equal(await hours.innerText(), '2h');
    assert.equal(await work.innerText(), 'Work');
    assert.equal(await work.getAttribute('aria-description'), null);
    assert.equal(await workWeek.getAttribute('aria-description'), null);
    await work.click();
    await diner.getByText(/earned \$22\.50/).waitFor();
    assert.equal(await hours.innerText(), '0h');
    assert(await work.isDisabled());
    assert(await workWeek.isDisabled());
    await button(diner, 'Close venue').click();
    await button(page, 'Ready').waitFor();
  } finally {
    await browser.close();
  }
});
