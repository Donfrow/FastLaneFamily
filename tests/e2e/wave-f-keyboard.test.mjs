import assert from 'node:assert/strict';
import { test } from 'node:test';
import { openBrowser } from './browser.mjs';

const web = process.env.FASTLANE_WEB_URL ?? 'http://127.0.0.1:5173/';
const lan = process.env.FASTLANE_LAN_URL;
const viewport = { width: 1366, height: 768 };
const button = (scope, name) => scope.getByRole('button', { name, exact: true });
const isFocused = locator => locator.evaluate(node => node === document.activeElement);

async function visit(page, district, name) {
  await page.getByRole('combobox', { name: 'Map view', exact: true }).selectOption({ label: district });
  await button(page, name).click();
  const venue = page.getByRole('region', { name: name + ' venue', exact: true });
  const confirm = button(page, 'Confirm trip');
  await confirm.or(venue).first().waitFor();
  if (await confirm.isVisible()) await confirm.click();
  await venue.waitFor();
  return venue;
}

test('Employment Office keeps the exact inspected job focused on one screen', { timeout: 35_000 }, async () => {
  const browser = await openBrowser();
  try {
    const page = await browser.newPage({ viewport, ignoreHTTPSErrors: true });
    page.setDefaultTimeout(8_000);
    await page.goto(web);
    for (const label of ['Play on one screen', 'Start game', 'Ready']) await button(page, label).click();
    const office = await visit(page, 'South End', 'Employment Office');
    const job = button(office, 'Box Folder at Box Factory');
    assert.equal(await job.getAttribute('aria-expanded'), 'false');
    await job.focus();
    await page.keyboard.press('Enter');
    assert.equal(await job.getAttribute('aria-expanded'), 'true');
    assert(await isFocused(job));
    await button(office, 'Apply for Box Folder at Box Factory').waitFor();
    await page.keyboard.press('Tab');
    assert.equal(await page.evaluate(() => document.activeElement?.closest('.career-catalog') !== null), true);
  } finally {
    await browser.close();
  }
});

test('Bovine keeps a non-first course focused on LAN after inspection and a peer update', { timeout: 50_000, skip: !lan }, async () => {
  const browser = await openBrowser();
  try {
    const options = { baseURL: new URL(lan).origin, viewport, ignoreHTTPSErrors: true };
    const [host, student, peer] = await Promise.all([1, 2, 3].map(() => browser.newPage(options)));
    for (const page of [host, student, peer]) page.setDefaultTimeout(8_000);
    await host.goto('/');
    await host.getByRole('link', { name: 'Play at the same time', exact: true }).click();
    await host.getByLabel('Player capacity').selectOption('2');
    const created = host.waitForResponse(response => new URL(response.url()).pathname === '/api/rooms');
    await button(host, 'Create room').click();
    const { snapshot: { code } } = await (await created).json();
    for (const [page, name] of [[student, 'QA Focus Student'], [peer, 'QA Focus Peer']]) {
      await page.goto('/network');
      await page.getByLabel('Room code', { exact: true }).fill(code);
      await button(page, 'Find room').click();
      await page.getByLabel('Player name', { exact: true }).fill(name);
      await button(page, 'Join room').click();
      await page.getByText('Waiting for host to start', { exact: true }).waitFor();
    }
    await button(host, 'Start game').click();
    await Promise.all([student, peer].map(page => button(page, 'End Week').waitFor()));

    const university = await visit(student, 'Campus & Civic', 'Bovine University');
    const course = button(university.locator('.course-list'), 'Data Structures');
    assert.notEqual(await course.getAttribute('data-course'), await university.locator('.course-title').first().getAttribute('data-course'));
    await course.focus();
    await student.keyboard.press('Enter');
    assert.equal(await course.getAttribute('aria-pressed'), 'true');
    assert(await isFocused(course));
    const previous = await course.elementHandle();
    await button(peer, 'End Week').click();
    await student.waitForFunction(node => !node.isConnected, previous);
    assert(await isFocused(course));
    assert.equal(await course.getAttribute('aria-pressed'), 'true');
  } finally {
    await browser.close();
  }
});
