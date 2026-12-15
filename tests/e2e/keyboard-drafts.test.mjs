import assert from 'node:assert/strict';
import { test } from 'node:test';
import { openBrowser } from './browser.mjs';

const entry = process.env.FASTLANE_WEB_URL ?? 'http://127.0.0.1:5173/';
const btn = (scope, name) => scope.getByRole('button', { name, exact: typeof name === 'string' });
const dlg = (page, name) => page.getByRole('dialog', { name, exact: true });
const cases = [
  { name: 'portrait', viewport: { width: 390, height: 844 }, keyboard: { width: 390, height: 440 } },
  { name: 'short landscape', viewport: { width: 844, height: 390 }, keyboard: { width: 844, height: 250 } },
];

async function hud(page) {
  return (await page.locator('.hud .stats').innerText()).match(/Cash\s*\$([\d,]+\.\d{2})\s*Hours\s*([^\n]+)/)?.slice(1);
}

async function visit(page, district, name) {
  await page.getByRole('combobox', { name: 'Map view' }).selectOption({ label: district });
  await btn(page, name).tap();
  const review = dlg(page, 'Travel review');
  const venue = page.getByRole('region', { name: `${name} venue`, exact: true });
  await review.or(venue).first().waitFor();
  if (await review.isVisible()) {
    await review.getByRole('radio', { name: 'Rideshare', exact: true }).check();
    await btn(review, 'Confirm trip').tap();
  }
  await venue.waitFor();
  const greeting = btn(venue, 'Dismiss greeting');
  if (await greeting.isVisible()) await greeting.tap();
  return venue;
}

async function edit(page, field, value, keyboard) {
  assert.equal(await field.getAttribute('inputmode'), 'decimal');
  await field.tap();
  await field.press('Control+A');
  await field.pressSequentially(value.slice(0, -1));
  await page.setViewportSize(keyboard);
  assert(await field.evaluate(element => element === document.activeElement), 'Viewport shrink removed focus from the draft');
  await field.pressSequentially(value.at(-1));
  assert.equal(await field.inputValue(), value);
}

for (const { name, viewport, keyboard } of cases) {
  test(`Chrome ${name} accepts first-tap casino, bank and tip decisions with keyboard-sized viewport`, { timeout: 80_000 }, async () => {
    const browser = await openBrowser();
    try {
      const page = await browser.newPage({ viewport, hasTouch: true, isMobile: true, reducedMotion: 'reduce', ignoreHTTPSErrors: true });
      page.setDefaultTimeout(10_000);
      await page.goto(entry);
      await btn(page, 'Play on one screen').tap();
      await btn(page, 'Start game').tap();
      await btn(page, 'Ready').tap();

      const casino = await visit(page, 'South End', 'Lucky Strike Casino');
      const stake = casino.locator('[name="service-stake"]');
      // Dice and slots are separate casino tabs. Open the branch containing the live wager field.
      if (!(await stake.isVisible())) await btn(casino, /^Dice/).tap();
      const starting = await hud(page);
      assert(starting);
      await edit(page, stake, '12.34', keyboard);
      assert.deepEqual(await hud(page), starting);
      await casino.locator('.casino-play').filter({ hasText: /\$12\.34.*2h/ }).waitFor();
      await btn(casino, 'Roll dice').tap();
      await casino.getByText(/Wagered \$12\.34/).waitFor();
      assert.equal(await dlg(page, 'Review service').count(), 0);
      assert.equal(await stake.inputValue(), '12.34');
      await page.setViewportSize(viewport);
      await btn(casino, 'Close venue').tap();

      const bank = await visit(page, 'Main Street', 'Trusty Dollars Bank');
      const beforeDeposit = await hud(page);
      assert(beforeDeposit);
      const amount = bank.getByLabel('Amount ($)', { exact: true });
      await edit(page, amount, '123.45', keyboard);
      const deposit = dlg(page, 'Review deposit');
      await btn(bank, 'Deposit').tap();
      await deposit.getByText('$123.45', { exact: true }).first().waitFor();
      assert.deepEqual(await hud(page), beforeDeposit);
      await btn(deposit, 'Cancel').tap();
      assert.deepEqual(await hud(page), beforeDeposit);
      assert.equal(await amount.inputValue(), '123.45');
      await btn(bank, 'Deposit').tap();
      await btn(deposit, 'Confirm deposit').tap();
      await bank.getByText(/Savings balance\s*\$123\.45/).waitFor();
      const [cash, hours] = await hud(page);
      assert.equal(Math.round((Number(beforeDeposit[0].replaceAll(',', '')) - Number(cash.replaceAll(',', ''))) * 100), 12345);
      assert.equal(hours, beforeDeposit[1]);
      await page.setViewportSize(viewport);
      await btn(bank, 'Close venue').tap();

      const shop = await visit(page, 'Retail Park', 'Best Buyish');
      await btn(shop, 'Phones').tap();
      await btn(shop.locator('.catalog'), /^Fewster Smart/).tap();
      await btn(shop, /^Buy Fewster Smart for /).tap();
      await shop.getByText(/Bought Fewster Smart/).waitFor();
      await btn(shop, 'Close venue').tap();
      await btn(page, 'Phone').tap();
      await btn(dlg(page, 'Phone'), 'Puber Eats').tap();
      const app = dlg(page, 'Puber Eats');
      const tip = app.getByRole('combobox', { name: 'Meal tip' });
      const beforeTip = await hud(page);
      assert(beforeTip);
      await page.setViewportSize(keyboard);
      await tip.selectOption('30');
      await app.locator('[data-delivery-picker="garden-poutine"]').tap();
      await app.getByText('Tip (30%)', { exact: true }).waitFor();
      await btn(app, 'Order Now').tap();
      const order = dlg(page, 'Review food order');
      await order.getByText(/\$41\.99/).first().waitFor();
      assert.deepEqual(await hud(page), beforeTip);
      await btn(order, 'Cancel').tap();
      assert.deepEqual(await hud(page), beforeTip);
      assert.equal(await tip.inputValue(), '30', 'Cancel rolls back the purchase and retains the explicit tip preference');
    } finally {
      await browser.close();
    }
  });
}
