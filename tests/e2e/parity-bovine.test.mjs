import assert from 'node:assert/strict';
import { test } from 'node:test';
import { openBrowser } from './browser.mjs';

const entry = process.env.FASTLANE_WEB_URL ?? 'http://127.0.0.1:5173/';
const button = (scope, name) => scope.getByRole('button', { name, exact: true });
const stages = [
  ['Start here', 'Programming Fundamentals'],
  ['Build on the basics', 'Data Structures'],
  ['Advanced courses', 'Software Architecture'],
];

test('Bovine groups Technology by prerequisite depth while preserving its tree and flat progress list', {
  timeout: 45_000,
}, async () => {
  const browser = await openBrowser();
  try {
    const page = await browser.newPage({ viewport: { width: 1366, height: 768 }, ignoreHTTPSErrors: true });
    page.setDefaultTimeout(8_000);
    await page.goto(entry);
    for (const label of ['Play on one screen', 'Start game', 'Ready']) await button(page, label).click();
    await page.getByRole('combobox', { name: 'Map view', exact: true }).selectOption({ label: 'Campus & Civic' });
    await button(page, 'Bovine University').click();
    const university = page.getByRole('region', { name: 'Bovine University venue', exact: true });
    const confirm = button(page, 'Confirm trip');
    await confirm.or(university).first().waitFor();
    if (await confirm.isVisible()) await confirm.click();
    const greeting = button(university, 'Dismiss greeting');
    if (await greeting.isVisible()) await greeting.click();
    const technology = button(university, 'Technology');
    await technology.press('Enter');
    assert(await technology.evaluate(node => node === document.activeElement));
    const track = university.getByRole('region', { name: 'Technology', exact: true });
    assert.deepEqual(await track.getByRole('heading', { level: 4 }).allTextContents(), stages.map(([label]) => label));
    for (const [depth, [label, course]] of stages.entries()) {
      const stage = track.getByRole('region', { name: label, exact: true });
      assert(await button(stage, course).isVisible());
      const depths = await stage.locator('[data-course-row]').evaluateAll(rows =>
        rows.map(row => Number(row.style.getPropertyValue('--depth'))));
      assert(depths.length > 0 && depths.every(rowDepth => rowDepth === depth));
    }

    await button(university, 'Show education tree').press('Enter');
    const hideTree = button(university, 'Hide education tree');
    assert.equal(await hideTree.getAttribute('aria-expanded'), 'true');
    assert(await hideTree.evaluate(node => node === document.activeElement));
    const advanced = button(track, 'Software Architecture');
    await advanced.focus();
    await page.keyboard.press('Enter');
    assert.equal(await advanced.getAttribute('aria-pressed'), 'true');
    assert(await advanced.evaluate(node => node === document.activeElement));
    const assertTree = async () => {
      assert.equal(await button(track, 'Programming Fundamentals').getAttribute('data-prerequisite'), '');
      assert.equal(await button(track, 'Data Structures').getAttribute('data-prerequisite'), '');
      await page.waitForFunction(() => {
        const lines = document.querySelector('.course-links');
        if (!lines?.width || !lines.height) return false;
        const pixels = lines.getContext('2d').getImageData(0, 0, lines.width, lines.height).data;
        return pixels.some((value, index) => index % 4 === 0 && value === 255 &&
          pixels[index + 1] === 218 && pixels[index + 2] === 113 && pixels[index + 3] > 0);
      });
    };
    await assertTree();
    await page.setViewportSize({ width: 640, height: 320 });
    await assertTree();

    const firstStage = track.getByRole('region', { name: 'Start here', exact: true });
    await button(firstStage, 'Study Programming Fundamentals').click();
    const review = page.getByRole('dialog', { name: 'Review study', exact: true });
    await button(review, 'Confirm study').click();
    await button(university, 'In Progress').click();
    assert.equal(await university.locator('.course-stage').count(), 0);
    const progress = university.getByRole('region', { name: 'In Progress', exact: true });
    assert(await button(progress, 'Programming Fundamentals').isVisible());
    assert.equal(await progress.locator('.course-level').innerText(), '1/3');
    assert.equal(await university.locator('.course-links').count(), 0);
  } finally {
    await browser.close();
  }
});
