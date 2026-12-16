import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import { test } from 'node:test';
import { localTurnNotice, openBrowser, screenshot } from './browser.mjs';
import { milestone } from '../fixtures/local-playable.mjs';

const localEntry = process.env.FASTLANE_WEB_URL ?? 'http://127.0.0.1:5173/';
const lanOrigin = process.env.FASTLANE_LAN_URL;
const shopper = 'QA Delivery Owner';
const neighbor = 'QA Delivery Neighbor';
const meal = 'Garden Salad Poutine';
const fridge = 'WallyCool Barely Cool Mini Fridge';
const btn = (scope, name) => scope.getByRole('button', { name, exact: typeof name === 'string' });
const dialog = (page, name) => page.getByRole('dialog', { name, exact: true });

async function see(scope, text) {
  try {
    await scope.getByText(text, { exact: typeof text === 'string' }).first().waitFor({ timeout: 8_000 });
  } catch (error) {
    const display = await scope.locator('main#board').count() ? scope.locator('main#board') : scope;
    throw Error(`Missing ${text}. Browser displayed ${(await display.innerText()).slice(0, 1600)}`, { cause: error });
  }
}

async function visit(page, district, name) {
  const close = btn(page, 'Close venue');
  if (await close.isVisible()) await close.click();
  await page.getByRole('combobox', { name: 'Map view' }).selectOption({ label: district });
  await btn(page, name).click();
  const confirm = btn(page, 'Confirm trip');
  const venue = page.getByRole('region', { name: `${name} venue` });
  try {
    await confirm.or(venue).first().waitFor({ timeout: 10_000 });
    if (await confirm.isVisible()) await confirm.click();
    await venue.waitFor({ timeout: 10_000 });
  } catch (error) {
    throw Error(`Entry to ${name} did not open. Browser displayed ${(await page.locator('main#board').innerText()).slice(0, 1000)}`, { cause: error });
  }
  const greeting = btn(venue, 'Dismiss greeting');
  if (await greeting.isVisible()) await greeting.click();
  return venue;
}

async function buySmart(page, inspectFirst = false) {
  const store = await visit(page, 'Retail Park', 'Best Buyish');
  await btn(store, 'Phones').click();
  await btn(store.locator('.catalog'), /^Fewster Smart/).click();
  const buy = btn(store, 'Buy Fewster Smart for $320.00');
  assert.equal(await buy.innerText(),'$320.00');
  if (inspectFirst) {
    await see(page.locator('.hud'), '$2000.00');
    assert.equal(await store.locator('.purchase').count(),0);
  }
  await buy.click();
  await see(store, /Bought Fewster Smart for \$320\.00/);
  await btn(page, 'Close venue').click();
}

async function openApp(page, label, title = label) {
  if (await btn(page, 'Phone').isVisible()) await btn(page, 'Phone').click();
  await btn(page, label).click();
  const app = dialog(page, title);
  await app.waitFor();
  return app;
}

async function closePhone(page, app) {
  if (app) await btn(app, 'Back to Phone').click();
  await btn(page, 'Close Phone').click();
}

async function chooseMeal(food, { selectTip = true } = {}) {
  if (selectTip) await food.locator('select[name="delivery-tip"]').selectOption('30');
  await btn(food, /^Garden Salad Poutine/).click();
  const detail = food.locator('.delivery-details');
  await see(detail, '$32.30');
  await see(detail, '$9.69');
  await see(detail, '$41.99');
  return detail;
}

async function schedule(page, detail) {
  await btn(detail, 'Order Weekly').click();
  const review = dialog(page, 'Review weekly order');
  await see(review, '$41.99');
  await see(review, 'Week 2');
  await btn(review, 'Confirm weekly order').click();
  await see(page, /Scheduled Garden Salad Poutine for Week 2/);
}

async function sendPackage(page, prime) {
  await btn(prime, /^WallyCool Barely Cool Mini Fridge/).click();
  await btn(prime, 'Place order').click();
  const review = dialog(page, 'Review package order');
  for (const amount of ['$95.00', '$19.00', '$15.00', '$129.00']) await see(review, amount);
  await see(review, 'Week 2');
  await btn(review, 'Confirm package order').click();
  await see(prime, /Ordered WallyCool Barely Cool Mini Fridge for Week 2/);
}

async function handoff(page, name) {
  await btn(page, 'End Week').click();
  await localTurnNotice(page, name).waitFor();
  const board = await page.locator('main#board').textContent();
  assert.doesNotMatch(board, /Fewster Smart|WallyCool|Poutine|Delivery and phone notices|\$\d/);
  await btn(page, 'Ready').click();
}

test('Delivery fixture follows the frozen V1 phone, food and parcel prices', async () => {
  const [v1Food, v1Shops, fixtureText] = await Promise.all([
    readFile(new URL('../../reference/v1/fewsters-food-delivery.js', import.meta.url), 'utf8'),
    readFile(new URL('../../reference/v1/fewsters-commerce.js', import.meta.url), 'utf8'),
    readFile(new URL('../fixtures/v1-registry.json', import.meta.url), 'utf8'),
  ]);
  assert.match(v1Food, /ticks:2,surchargePercent:50,guaranteedTip:30/);
  assert.match(v1Shops, /packageDeliveryRules=\{feeDivisor:10,minimumFee:15\}/);
  assert.match(v1Shops, /phoneOrderMarkupPercent=20/);
  const { storeItems } = JSON.parse(fixtureText);
  for (const [id, price] of [['fewster-smart', 320], ['wally-mini-fridge', 95]]) {
    assert.equal(storeItems.find(item => item.id === id)?.price, price);
  }
  assert.equal(storeItems.find(item => item.name === meal)?.price, 19);
});

test('Local browser completes a meal, handles prepaid cancellation and receives two deliveries next week', { timeout: 100_000 }, async () => {
  const browser = await openBrowser();
  try {
    const page = await browser.newPage({ viewport: { width: 1366, height: 768 }, reducedMotion: 'reduce' });
    const errors = [];
    page.on('pageerror', error => errors.push(error.message));
    await page.goto(localEntry);
    await btn(page, 'Play on one screen').click();
    await page.getByRole('textbox', { name: 'Player 1', exact: true }).fill(shopper);
    await page.getByRole('textbox', { name: 'Player 2', exact: true }).fill(neighbor);
    await btn(page, 'Start game').click();
    await btn(page, 'Ready').click();

    const basic = await openApp(page, 'Services', 'Phone Services');
    await see(basic, 'Basic phone · Offline');
    await closePhone(page, basic);
    await buySmart(page, true);
    const services = await openApp(page, 'Services', 'Phone Services');
    await see(services, 'Plan renews Week 5');
    await closePhone(page, services);

    const food = await openApp(page, 'Puber Eats');
    const detail = await chooseMeal(food);
    await btn(detail, 'Order Now').click();
    const draft = dialog(page, 'Review food order');
    await see(draft, '1h');
    await see(draft, '$41.99');
    await screenshot(page, 'delivery-meal-review.png');
    await btn(draft, 'Confirm order').click();
    await see(food, /Delivered Garden Salad Poutine.*\$41\.99/);
    await see(food, 'Cash $1638.01');

    await schedule(page, detail);
    await see(food, /Weekly order: Garden Salad Poutine.*Week 2.*Prepaid \$41\.99/s);
    await see(food, 'Cash $1596.02');
    await btn(food, 'Cancel recurring order').click();
    const cancel = dialog(page, 'Review cancellation');
    await see(cancel, '$41.99');
    await btn(cancel, 'Confirm cancellation').click();
    await see(food, /Canceled the weekly food order.*Refunded \$41\.99/);
    await see(food, 'Cash $1638.01');
    await schedule(page, detail);
    await closePhone(page, food);

    const prime = await openApp(page, 'Sherwood Prime');
    await see(prime, 'Phone order');
    await sendPackage(page, prime);
    await see(prime, 'Cash $1467.02');
    await closePhone(page, prime);
    assert.match(await page.locator('.hud').innerText(), /Meals this week\s*1\/1/);

    await handoff(page, neighbor);
    await btn(page, 'Phone').click();
    assert.equal(await btn(page, 'Puber Eats').count(), 0);
    assert.equal(await btn(page, 'Sherwood Prime').count(), 0);
    await closePhone(page);
    await handoff(page, shopper);
    const notices = page.getByRole('complementary', { name: 'Delivery and phone notices' });
    await see(notices, `Delivered ${fridge}.`);
    await see(notices, `Delivered ${meal}.`);
    await see(page.locator('.hud'), '$1409.61');
    assert.match(await page.locator('.hud').innerText(), /Hours\s*59h.*Meals this week\s*1\/1/s);
    await screenshot(page, 'delivery-week-two.png');
    await btn(page, 'Dismiss delivery notice').click();
    const home = await visit(page, 'West End', 'Slum Lord Apartments');
    await see(home, /Cold storage\s*0\/4/);
    assert.deepEqual(errors, []);
  } finally {
    await browser.close();
  }
});

async function session(page) {
  const response = await page.request.get('/api/session');
  assert(response.ok());
  return (await response.json()).snapshot;
}

test('phone weekly replacement and category-specific instant orders use their quoted amounts', {timeout:80_000}, async()=>{
  const browser = await openBrowser();
  try {
    const page = await browser.newPage({viewport:{width:390,height:844},isMobile:true,hasTouch:true,reducedMotion:'reduce',ignoreHTTPSErrors:true});
    await page.goto(localEntry);
    await btn(page,'Play on one screen').tap();
    await page.getByLabel('Player 1',{exact:true}).fill(shopper);
    await page.getByLabel('Player 2',{exact:true}).fill(neighbor);
    await btn(page,'Start game').tap();
    await btn(page,'Ready').tap();
    await buySmart(page);
    const food = await openApp(page,'Puber Eats');
    const detail = await chooseMeal(food);
    await schedule(page,detail);
    const original = food.locator('.delivery-order');
    await see(original,/Weekly order: Garden Salad Poutine.*Prepaid \$41\.99/s);
    const cash = async()=>Number((await food.getByText(/^Cash \$/).innerText()).replace(/[^\d.]/g,''));
    const prepaid = await cash();
    const menu = food.locator('[name="delivery-menu"]');
    const tipSelect = food.locator('[name="delivery-tip"]');
    const servings = food.locator('[name="delivery-serving"]');
    await menu.selectOption('groceries');
    await tipSelect.selectOption('10');
    await servings.selectOption('pack');
    await btn(food,/^Dinner In a Box/).tap();
    await btn(detail,'Order Weekly').tap();
    const review = dialog(page,'Review weekly order');
    for (const text of ['Grocery amount','1 meal','$14.96','Refund on replaced order','$41.99']) await see(review,text);
    await btn(review,'Cancel').tap();
    await see(original,/Weekly order: Garden Salad Poutine.*Prepaid \$41\.99/s);
    assert.equal(await cash(),prepaid);

    await btn(detail,'Order Weekly').tap();
    await btn(review,'Confirm weekly order').tap();
    await see(original,/Weekly order: Dinner In a Box.*Prepaid \$14\.96/s);
    await see(food,/Paid \$14\.96.*Refunded \$41\.99/);
    assert.equal(Math.round((await cash()-prepaid)*100),2703);
    await tipSelect.selectOption('30');
    await see(original,/Weekly order: Dinner In a Box.*Prepaid \$14\.96/s);

    const mealCount = async()=>page.locator('.hud').getByText('Meals this week',{exact:false}).innerText();
    const order = async(total,tip,expected)=>{
      const prior = await cash();
      await btn(detail,'Order Now').tap();
      const instant = dialog(page,'Review food order');
      await see(instant,tip);
      const price = '$'+(total/100).toFixed(2);
      await see(instant,price);
      await btn(instant,'Confirm order').tap();
      await see(food,expected);
      assert.equal(Math.round((prior-await cash())*100),total);
    };
    await menu.selectOption('meals');
    await chooseMeal(food);
    await order(4199,'Tip (30%)',/Delivered Garden Salad Poutine/);
    assert.match(await mealCount(),/1\/1/);

    await menu.selectOption('groceries');
    await tipSelect.selectOption('10');
    await servings.selectOption('single');
    await btn(food,/^Beans and Rocks/).tap();
    await order(748,'Tip (10%)',/Delivered Beans and Rocks to your food storage/);
    assert.match(await mealCount(),/1\/1/);

    const phone = dialog(page,'Phone');
    const happiness = async()=>Number(await page.locator('.hud meter[aria-label="Happiness"]').getAttribute('value'));
    await btn(food,'Back to Phone').tap();
    const beforeSnack = await happiness();
    await btn(phone,'Puber Eats').tap();
    await menu.selectOption('snacks');
    await tipSelect.selectOption('5');
    await btn(food,/^Twice the Jitters Coffee/).tap();
    await order(714,'Tip (5%)',/Delivered Twice the Jitters Coffee/);
    assert.match(await mealCount(),/1\/1/);
    await btn(food,'Back to Phone').tap();
    assert.equal(await happiness(),beforeSnack+1);
    await btn(phone,'Close Phone').tap();
    const home = await visit(page,'West End','Slum Lord Apartments');
    await see(home,/Pantry\s*1\/4/);
    await handoff(page,neighbor);
    await handoff(page,shopper);
    const notice = page.getByRole('complementary',{name:'Delivery and phone notices',exact:true});
    await see(notice,/Delivered Dinner In a Box to your food storage/);
    assert.doesNotMatch(await notice.innerText(),/Garden Salad Poutine|Paid \$/);
    await btn(page,'Dismiss delivery notice').tap();
    const delivered = await visit(page,'West End','Slum Lord Apartments');
    await see(delivered,/Cold storage\s*1\/2/);
  } finally { await browser.close(); }
});

async function join(page, entry, code, name) {
  await page.goto(entry);
  await page.getByLabel('Room code', { exact: true }).fill(code);
  await btn(page, 'Find room').click();
  await page.getByLabel('Player name', { exact: true }).fill(name);
  await btn(page, 'Join room').click();
  await see(page, 'Waiting for host to start');
}

test('Deployed orders commit once across retry, carry to next week, and stay on the controller', {
  timeout: 130_000,
  skip: !lanOrigin && 'Set FASTLANE_LAN_URL to the deployed LAN origin',
}, async () => {
  const browser = await openBrowser();
  try {
    const baseURL = new URL(lanOrigin).origin;
    const entry = new URL('/network', baseURL).href;
    const browserOptions = { baseURL, ignoreHTTPSErrors: true, viewport: { width: 1366, height: 768 }, reducedMotion: 'reduce' };
    const [host, owner, other] = await Promise.all([0, 1, 2].map(() => browser.newPage(browserOptions)));
    const frames = [];
    const errors = [];
    for (const page of [host, owner, other]) page.on('pageerror', err => errors.push(err.message));
    host.on('websocket', socket => {
      if (new URL(socket.url()).pathname === '/live') socket.on('framereceived', ({ payload }) => frames.push(payload.toString()));
    });
    await host.goto(baseURL);
    await host.getByRole('link', { name: 'Play at the same time', exact: true }).click();
    await host.getByLabel('Player capacity').selectOption('2');
    const created = host.waitForResponse(response => new URL(response.url()).pathname === '/api/rooms');
    await btn(host, 'Create room').click();
    const { snapshot: { code } } = await (await created).json();
    await join(owner, entry, code, shopper);
    await join(other, entry, code, neighbor);
    await btn(host, 'Start game').click();
    await Promise.all([owner, other].map(page => btn(page, 'End Week').waitFor()));

    const otherBefore = (await session(other)).player;
    const blocked = await other.request.post('/api/action', {
      headers: { Origin: baseURL }, data: { command: { id: 'qa-unsupported-delivery', week: 1, seat: 2,
        type: 'orderFood', itemId: 'garden-poutine', quoteVersion: otherBefore.version } },
    });
    const denial = (await blocked.json()).receipt;
    assert.equal(denial.ok, false);
    assert.match(denial.message, /Requires a Fewster Smart/);
    assert.equal((await session(other)).player.cash, otherBefore.cash);
    assert.equal((await session(other)).player.minutes, otherBefore.minutes);

    await buySmart(owner);
    const food = await openApp(owner, 'Puber Eats');
    const tipReply = owner.waitForResponse(response => new URL(response.url()).pathname === '/api/action' &&
      response.request().postDataJSON()?.command?.type === 'deliveryTip', { timeout: 8_000 });
    await food.locator('select[name="delivery-tip"]').selectOption('30');
    const tipResponse = await tipReply;
    const tipResult = await tipResponse.json();
    assert.equal(tipResponse.request().postDataJSON().command.percent, 30);
    assert.equal(tipResult.receipt?.ok, true, JSON.stringify(tipResult.receipt ?? tipResult));
    assert.equal(tipResult.snapshot.player.delivery.food.tips.meals, 30);
    await food.locator('select[name="delivery-tip"] option:checked[value="30"]').waitFor({ state: 'attached' });
    const details = await chooseMeal(food, { selectTip: false });
    const preSchedule = (await session(owner)).player;
    const attempts = [];
    const replies = [];
    await owner.route('**/api/action', async route => {
      const { command } = route.request().postDataJSON();
      if (command.type !== 'scheduleFood') return route.continue();
      attempts.push(command);
      const response = await route.fetch();
      replies.push((await response.json()).receipt);
      if (attempts.length === 1) await route.abort('failed');
      else await route.fulfill({ response });
    });
    await schedule(owner, details);
    assert.equal(attempts.length, 2);
    assert.deepEqual(attempts[0], attempts[1]);
    assert.deepEqual(replies[0], replies[1]);
    assert.equal(replies[0].amount, 4_199);
    await owner.unroute('**/api/action');
    const scheduled = (await session(owner)).player;
    assert.equal(scheduled.cash, preSchedule.cash - 4_199);
    assert.equal(scheduled.minutes, preSchedule.minutes);
    assert.equal(scheduled.delivery.food.schedule.payment.total, 4_199);
    await closePhone(owner, food);

    const prime = await openApp(owner, 'Sherwood Prime');
    await sendPackage(owner, prime);
    assert.equal((await session(owner)).player.delivery.prime.orders.length, 1);
    await owner.reload();
    await btn(owner, 'End Week').waitFor();
    const resumed = (await session(owner)).player;
    assert.equal(resumed.cash, scheduled.cash - 12_900);
    assert.equal(resumed.delivery.food.schedule.dueWeek, 2);
    assert.equal(resumed.delivery.prime.orders[0].dueWeek, 2);
    assert.equal((await session(other)).player.delivery.food.schedule, undefined);
    assert.deepEqual((await session(other)).player.delivery.prime.orders, []);
    assert.equal(await other.getByText(/Scheduled Garden Salad Poutine|Ordered WallyCool/).count(), 0);

    await Promise.all([owner, other].map(page => btn(page, 'End Week').click()));
    await Promise.all([owner, other].map(page => see(page.locator('.hud'), 'Week 2')));
    const notices = owner.getByRole('complementary', { name: 'Delivery and phone notices' });
    await see(notices, `Delivered ${fridge}.`);
    await see(notices, `Delivered ${meal}.`);
    const after = await session(owner);
    assert.equal(after.player.cash, resumed.cash - milestone.weekTwoWeekendSpending[0]);
    assert.equal(after.player.ledger.weekendSpending, milestone.weekTwoWeekendSpending[0]);
    assert.equal(after.player.minutes, (60 - 6 - 1) * 60, 'Week 1 hunger and the Week 2 delivery each debit once');
    assert.equal(after.player.food.coldCapacity, 4);
    assert.deepEqual(after.player.delivery.prime.orders, []);
    assert.equal(after.player.delivery.food.schedule.dueWeek, 3);
    assert.equal(attempts.length, 2);
    assert.doesNotMatch(await other.locator('main#board').textContent(), /Delivery and phone notices|Delivered Garden Salad|Delivered WallyCool/);
    const privateFields = /"(?:delivery|schedule|packages|phone|cash|minutes|ledger|refund)"\s*:/;
    assert.doesNotMatch(JSON.stringify(await session(host)), privateFields);
    assert(frames.length > 10);
    for (const frame of frames) assert.doesNotMatch(frame, privateFields);
    await screenshot(owner, 'delivery-lan-received.png');
    assert.deepEqual(errors, []);
    for (const name of [shopper, neighbor]) {
      const kick = btn(host, `Kick player ${name}`);
      await kick.click();
      await btn(host, 'Confirm kick').click();
      await kick.waitFor({ state: 'hidden' });
    }
  } finally {
    await browser.close();
  }
});
