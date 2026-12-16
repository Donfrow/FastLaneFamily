import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import { test } from 'node:test';
import { localTurnNotice, openBrowser } from './browser.mjs';

const localEntry = process.env.FASTLANE_WEB_URL ?? 'http://127.0.0.1:5173/';
const lanOrigin = process.env.FASTLANE_LAN_URL;
const first = 'QA Incident Cedar';
const second = 'QA Incident Maple';
const seed = '12';
const cut = 'A cardboard edge gave you a paper cut.';
const recapName = 'Previous Week Recap';
const meal = 'Garden Salad Poutine';
const options = { viewport: { width: 1366, height: 768 }, reducedMotion: 'reduce', ignoreHTTPSErrors: true };
const btn = (scope, name) => scope.getByRole('button', { name, exact: typeof name === 'string' });
const dialog = (page, name) => page.getByRole('dialog', { name, exact: true });

async function see(scope, text) {
  await scope.getByText(text, { exact: typeof text === 'string' }).first().waitFor();
}

async function visit(page, district, name) {
  await page.getByRole('combobox', { name: 'Map view', exact: true }).selectOption({ label: district });
  await btn(page, name).click();
  const review = dialog(page, 'Travel review');
  await review.getByRole('radio', { name: 'Walk', exact: true }).check();
  await btn(review, 'Confirm trip').click();
  const venue = page.getByRole('region', { name: name + ' venue', exact: true });
  await venue.waitFor();
  const greeting = btn(venue, 'Dismiss greeting');
  if (await greeting.isVisible()) await greeting.click();
  return venue;
}

async function openRecap(page) {
  if (await btn(page, 'Phone').isVisible()) await btn(page, 'Phone').click();
  await btn(page, recapName).click();
  const recap = dialog(page, recapName);
  await recap.waitFor();
  return recap;
}

async function values(recap, label) {
  return recap.locator('dt').evaluateAll((labels, name) =>
    labels.filter(element => element.textContent.trim() === name)
      .map(element => element.nextElementSibling.textContent.trim()), label);
}

async function dismissRecap(page) {
  await btn(dialog(page, recapName), 'Close Previous Week Recap').click();
  if (await dialog(page, 'Phone').isVisible()) await btn(dialog(page, 'Phone'), 'Close Phone').click();
}

async function pass(page, next) {
  await btn(page, 'End Week').click();
  await localTurnNotice(page, next).waitFor();
  assert.doesNotMatch(await page.locator('main#board').textContent(), /Work injury|paper cut|Previous Week Recap|\$451\.00/);
  await btn(page, 'Ready').click();
}

async function startLocal(page, townSeed, cash = '2000') {
  await page.goto(localEntry);
  await btn(page, 'Play on one screen').click();
  await page.getByLabel('Town seed', { exact: true }).fill(townSeed);
  await page.getByLabel('Starting cash ($)', { exact: true }).fill(cash);
  await page.getByLabel('Player 1', { exact: true }).fill(first);
  await page.getByLabel('Player 2', { exact: true }).fill(second);
  await btn(page, 'Start game').click();
  await btn(page, 'Ready').click();
}

async function buySmart(page) {
  const shop = await visit(page, 'Retail Park', 'Best Buyish');
  await btn(shop, 'Phones').click();
  await btn(shop.locator('.catalog'), /^Fewster Smart/).click();
  await btn(shop, /^Buy Fewster Smart for /).click();
  await see(shop, /Bought Fewster Smart for \$320\.00/);
  await btn(shop, 'Close venue').click();
}

async function openPhoneApp(page, name) {
  await btn(page, 'Phone').click();
  await btn(page, name).click();
  const app = dialog(page, name);
  await app.waitFor();
  return app;
}

async function closePhoneApp(page, app) {
  await btn(app, 'Back to Phone').click();
  await btn(dialog(page, 'Phone'), 'Close Phone').click();
}

async function refundWeeklyMeal(page, food, cost) {
  await btn(food, /^Garden Salad Poutine/).click();
  await btn(food, 'Order Weekly').click();
  const review = dialog(page, 'Review weekly order');
  await see(review, cost);
  await btn(review, 'Confirm weekly order').click();
  await see(food, /Scheduled Garden Salad Poutine for Week/);
  await btn(food, 'Cancel recurring order').click();
  await btn(dialog(page, 'Review cancellation'), 'Confirm cancellation').click();
  await see(food.locator('.purchase'), /Canceled the weekly food order/);
  assert((await food.locator('.purchase').innerText()).includes('Refunded ' + cost));
}

test('Frozen V1 recap reports actual injury damage, separated refunds and missed meals', async () => {
  const [source, jobs] = await Promise.all([
    readFile(new URL('../../reference/v1/fewsters-in-the-fast-lane-vga.html', import.meta.url), 'utf8'),
    readFile(new URL('../../reference/v1/fewsters-jobs.js', import.meta.url), 'utf8'),
  ]);
  assert(jobs.includes(cut));
  assert.match(source, /rows\.push\(\['Work injury',message\]\)/);
  assert.match(source, /if \(loss\) rows\.push\(\['Health lost to injury'/);
  assert.match(source, /\['Package refunds',money\(ledger\.deliveryRefunds\)\]/);
  assert.match(source, /\['Puber Eats refunds',money\(ledger\.foodDeliveryRefunds\)\]/);
  assert.match(source, /\['Meal delivery',\x60\$\{ledger\.failedMealDeliveries\}/);
});

test('Local factory injury reaches just the injured player’s settled recap once', { timeout: 70_000 }, async () => {
  const browser = await openBrowser();
  try {
    const page = await browser.newPage(options);
    page.setDefaultTimeout(10_000);
    await startLocal(page, seed);
    const office = await visit(page, 'South End', 'Employment Office');
    await btn(office, 'Box Folder at Box Factory').click();
    await btn(office, 'Apply for Box Folder at Box Factory').click();
    await see(office, /Hired as Box Folder/);
    await btn(office, 'Close venue').click();

    const factory = await visit(page, 'Industrial', 'Box Factory');
    const work = btn(factory, /^Work for Week\b/i);
    await work.click();
    await see(factory, /Worked 44h and earned \$451\.00.*cardboard edge gave you a paper cut/);
    assert(await work.isDisabled());
    await btn(factory, 'Close venue').click();
    await see(page, 'Pass to ' + second);
    assert.doesNotMatch(await page.locator('main#board').textContent(), /paper cut|Work injury|\$451\.00/);
    await btn(page, 'Ready').click();
    await see(await openRecap(page), 'No completed week yet.');
    await dismissRecap(page);
    await pass(page, first);
    const summary = await openRecap(page);
    await see(summary, 'Week 1');
    const injury = await values(summary, 'Work injury');
    assert.equal(injury.length, 1);
    assert.match(injury[0], /Box Folder at Box Factory/);
    assert(injury[0].endsWith(cut));
    assert.deepEqual(await values(summary, 'Health lost to injury'), ['\u22122']);
    assert.deepEqual(await values(summary, 'Wages'), ['$451.00']);
    assert.deepEqual(await values(summary, 'Hours worked'), ['44h']);
    await dismissRecap(page);
    await pass(page, second);
    const peer = await openRecap(page);
    await see(peer, 'Week 1');
    assert.deepEqual(await values(peer, 'Work injury'), []);
    assert.deepEqual(await values(peer, 'Health lost to injury'), []);
  } finally {
    await browser.close();
  }
});

test('Local settled recap separates package and meal refunds after a scheduled move', { timeout: 90_000 }, async () => {
  const browser = await openBrowser();
  try {
    const page = await browser.newPage(options);
    page.setDefaultTimeout(10_000);
    await startLocal(page, '42', '5000');
    await buySmart(page);
    const gated = await visit(page, 'Campus & Civic', 'Gated Community Apartments');
    await btn(gated, 'Rental terms').click();
    const lease = gated.getByRole('complementary',{name:'Rental terms'});
    await see(lease, /Week 4/i);
    await btn(gated, 'Rent Unit').click();
    await see(gated, /Move to Gated Community Apartments in Week 4/i);
    await btn(gated, 'Close venue').click();
    for (const week of [2, 3]) {
      await pass(page, second);
      await pass(page, first);
      await see(page.locator('.hud'), 'Week ' + week);
    }
    const prime = await openPhoneApp(page, 'Sherwood Prime');
    await btn(prime, /^WallyCool Barely Cool Mini Fridge/).click();
    await btn(prime, 'Place order').click();
    const quote = dialog(page, 'Review package order');
    await see(quote, 'Week 4');
    await see(quote, '$129.00');
    await btn(quote, 'Confirm package order').click();
    await see(prime, /Ordered WallyCool Barely Cool Mini Fridge for Week 4/);
    await closePhoneApp(page, prime);
    await pass(page, second);
    await pass(page, first);
    await see(page.locator('.hud'), 'Week 4');
    const notices = page.getByRole('complementary', { name: 'Delivery and phone notices', exact: true });
    await see(notices, 'WallyCool Barely Cool Mini Fridge delivery canceled. Your address changed. Refunded $129.00.');
    const food = await openPhoneApp(page, 'Puber Eats');
    await refundWeeklyMeal(page, food, '$32.30');
    await closePhoneApp(page, food);
    await pass(page, second);
    await pass(page, first);
    const summary = await openRecap(page);
    await see(summary, 'Week 4');
    assert.deepEqual(await values(summary, 'Package refunds'), ['$129.00']);
    assert.deepEqual(await values(summary, 'Puber Eats refunds'), ['$32.30']);
    assert.deepEqual(await values(summary, 'Delivery refunds'), []);
    assert.deepEqual(await values(summary, 'Meal delivery'), []);
  } finally {
    await browser.close();
  }
});

async function session(page) {
  const response = await page.request.get('/api/session');
  assert(response.ok());
  return (await response.json()).snapshot;
}

async function join(page, code, name) {
  await page.goto('/network');
  await page.getByLabel('Room code', { exact: true }).fill(code);
  await btn(page, 'Find room').click();
  await page.getByLabel('Player name', { exact: true }).fill(name);
  await btn(page, 'Join room').click();
  await see(page, 'Waiting for host to start');
}

function actionReply(page, type) {
  return page.waitForResponse(response => new URL(response.url()).pathname === '/api/action'
    && response.request().postDataJSON()?.command?.type === type);
}

test('LAN refused meal and prepaid refund settle once and stay private across reload', {
  timeout: 95_000,
  skip: !lanOrigin && 'Set FASTLANE_LAN_URL to the deployed LAN origin',
}, async () => {
  const browser = await openBrowser();
  let host;
  try {
    const baseURL = new URL(lanOrigin).origin;
    const browsers = { ...options, baseURL };
    host = await browser.newPage(browsers);
    const [owner, peer] = await Promise.all([browser.newPage(browsers), browser.newPage(browsers)]);
    const frames = [];
    for (const page of [host, owner, peer]) page.setDefaultTimeout(10_000);
    host.on('websocket', socket => {
      if (new URL(socket.url()).pathname === '/live') socket.on('framereceived', ({ payload }) => frames.push(payload.toString()));
    });
    await host.goto(baseURL);
    await host.getByRole('link', { name: 'Play at the same time', exact: true }).click();
    await host.getByLabel('Player capacity').selectOption('2');
    await host.getByLabel('Town seed', { exact: true }).fill(seed);
    const created = host.waitForResponse(response => new URL(response.url()).pathname === '/api/rooms');
    await btn(host, 'Create room').click();
    const { snapshot: { code } } = await (await created).json();
    await join(owner, code, first);
    await join(peer, code, second);
    await btn(host, 'Start game').click();
    await Promise.all([owner, peer].map(page => btn(page, 'End Week').waitFor()));

    await buySmart(owner);
    const food = await openPhoneApp(owner, 'Puber Eats');
    const tip = food.locator('select[name="delivery-tip"]');
    for (const percent of ['30', '0']) {
      const changed = actionReply(owner, 'deliveryTip');
      await tip.selectOption(percent);
      assert((await (await changed).json()).receipt.ok);
      await food.locator('select[name="delivery-tip"] option:checked[value="' + percent + '"]').waitFor({ state: 'attached' });
      if (percent === '30') await refundWeeklyMeal(owner, food, '$41.99');
    }

    const before = (await session(owner)).player;
    for (const [index, expected] of [/Delivered Garden Salad Poutine/, /Delivered Garden Salad Poutine/, /No courier accepted your Garden Salad Poutine/].entries()) {
      await btn(food, /^Garden Salad Poutine/).click();
      await btn(food, 'Order Now').click();
      const review = dialog(owner, 'Review food order');
      await see(review, '$32.30');
      const ordered = actionReply(owner, 'orderFood');
      await btn(review, 'Confirm order').click();
      const response = await ordered;
      const { receipt } = await response.json();
      assert(receipt.ok);
      await see(food.locator('.purchase'), expected);
      if (index === 2) {
        const replay = await owner.request.post('/api/action', {
          headers: { Origin: baseURL }, data: response.request().postDataJSON(),
        });
        assert.deepEqual((await replay.json()).receipt, receipt);
      }
    }
    const received = (await session(owner)).player;
    assert.equal(received.cash, before.cash - 3 * 3_230);
    assert.equal(received.minutes, before.minutes - 3 * 60);
    assert.equal(received.ledger.failedMealDeliveries, 1);
    assert.equal(received.ledger.foodDeliveryRefunds, 4_199);
    await closePhoneApp(owner, food);

    await btn(owner, 'End Week').click();
    await see(owner, /Waiting for other players/i);
    const waiting = await openRecap(owner);
    await see(waiting, 'Week 1');
    assert.deepEqual(await values(waiting, 'Meal delivery'), ['1 order never arrived']);
    assert.deepEqual(await values(waiting, 'Puber Eats refunds'), ['$41.99']);
    assert.deepEqual(await values(waiting, 'Delivery refunds'), []);
    assert.deepEqual(await values(waiting, 'Package refunds'), []);
    assert.deepEqual(await values(waiting, 'Meals'), ['2/1']);
    await dismissRecap(owner);
    const recorded = (await session(owner)).player.recap;
    assert.equal(recorded.failedMealDeliveries, 1);
    assert.equal(recorded.foodDeliveryRefunds, 4_199);
    assert.equal((await session(peer)).player.recap, undefined);
    await btn(peer, 'End Week').click();
    await see(owner.locator('.hud'), 'Week 2');
    const reminder = owner.getByRole('complementary', { name: 'Delivery and phone notices' });
    await see(reminder, 'Last week: No courier accepted your ' + meal + ' order at a 0% tip.');
    const missed = reminder.getByRole('region',{name:'Missed Deliveries'});
    await see(missed,'Puber Eats');
    await see(missed,'No Refunds');
    const scene = missed.getByRole('img',{name:'Fulfillment Centre warehouse'});
    await scene.evaluate(image=>image.decode());
    const artwork = await owner.request.get(new URL(await scene.getAttribute('src'),owner.url()).href);
    assert.deepEqual(await artwork.body(),await readFile(new URL('../../reference/v1/location-art/warehouse-background.png',import.meta.url)));
    const afterReminder = (await session(owner)).player;
    assert.equal(afterReminder.ledger.failedMealDeliveries ?? 0, 0);
    assert.equal(afterReminder.ledger.foodDeliveryRefunds ?? 0, 0);
    assert.deepEqual(afterReminder.recap, recorded);

    await owner.reload();
    await see(owner.locator('.hud'), 'Week 2');
    const resumed = (await session(owner)).player;
    assert.equal(resumed.cash, afterReminder.cash);
    assert.deepEqual(resumed.recap, recorded);
    const resumedView = await openRecap(owner);
    assert.deepEqual(await values(resumedView, 'Meal delivery'), ['1 order never arrived']);
    assert.deepEqual(await values(resumedView, 'Puber Eats refunds'), ['$41.99']);
    const otherRecap = await openRecap(peer);
    await see(otherRecap, 'Week 1');
    assert.deepEqual(await values(otherRecap, 'Meal delivery'), []);
    assert.deepEqual(await values(otherRecap, 'Puber Eats refunds'), []);
    const fields = /"(?:recap|failedMealDeliveries|foodDeliveryRefunds|packageDeliveryRefunds|workInjuries)"\s*:/;
    assert.doesNotMatch(JSON.stringify(await session(host)), fields);
    assert(frames.length > 10);
    for (const frame of frames) assert.doesNotMatch(frame, fields);
    assert.equal(await btn(host, recapName).count(), 0);
  } finally {
    try {
      if (host) {
        for (const name of [first, second]) {
          const kick = btn(host, 'Kick player ' + name);
          if (await kick.isVisible()) {
            await kick.click();
            await btn(host, 'Confirm kick').click();
            await kick.waitFor({ state: 'hidden' });
          }
        }
      }
    } finally {
      await browser.close();
    }
  }
});
