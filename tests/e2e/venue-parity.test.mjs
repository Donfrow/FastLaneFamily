import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import { test } from 'node:test';
import { localTurnNotice, openBrowser } from './browser.mjs';

const localEntry = process.env.FASTLANE_WEB_URL ?? 'http://127.0.0.1:5173/';
const lanOrigin = process.env.FASTLANE_LAN_URL;
const player = 'QA Venue Cedar';
const other = 'QA Venue Maple';
const hospitalName = 'Please Wait General';
const gated = 'Gated Community Apartments';
const btn = (scope, name) => scope.getByRole('button', { name, exact: typeof name === 'string' });
const dlg = (page, name) => page.getByRole('dialog', { name, exact: true });
const hud = page => page.locator('.hud');
const options = { ignoreHTTPSErrors: true, viewport: { width: 1366, height: 768 }, reducedMotion: 'reduce' };

async function see(scope, text) {
  await scope.getByText(text, { exact: typeof text === 'string' }).first().waitFor();
}

async function snapshot(page) {
  const response = await page.request.get('/api/session');
  assert(response.ok());
  return (await response.json()).snapshot;
}

async function balance(page) {
  const match = (await hud(page).innerText()).match(/Cash\s*\$([\d,]+\.\d\d)/);
  assert(match);
  return Math.round(Number(match[1].replaceAll(',', '')) * 100);
}

async function hours(page) {
  const match = (await hud(page).innerText()).match(/Hours\s*((?:\d+h)?\s*(?:\d+m)?)/);
  assert(match);
  return minutesFromDuration(match[1]);
}

function minutesFromDuration(text) {
  const match = text.trim().match(/^(?:(\d+)h)?\s*(?:(\d+)m)?$/);
  assert(match && (match[1] !== undefined || match[2] !== undefined), `Expected a duration in ${text}`);
  return 60 * Number(match[1] ?? 0) + Number(match[2] ?? 0);
}

async function visit(page, name, district, { keepGreeting = false } = {}) {
  const close = btn(page, 'Close venue');
  if (await close.isVisible()) {
    await close.click();
    await close.waitFor({ state: 'hidden' });
  }
  await page.getByRole('combobox', { name: 'Map view', exact: true }).selectOption({ label: district });
  await btn(page, name).click();
  const venue = page.getByRole('region', { name: name + ' venue', exact: true });
  const review = dlg(page, 'Travel review');
  await venue.or(review).first().waitFor();
  if (await review.isVisible()) {
    await review.getByRole('radio', { name: 'Walk', exact: true }).check();
    await btn(review, 'Confirm trip').click();
  }
  await venue.waitFor();
  const greet = btn(venue, 'Dismiss greeting');
  if (!keepGreeting && await greet.isVisible()) await greet.click();
  return venue;
}

test('B016 Phone and Game Settings return to the grocery selection and the bank form', { timeout: 70_000 }, async () => {
  const browser = await openBrowser();
  try {
    const page = await browser.newPage({ ...options, viewport: { width: 390, height: 844 }, isMobile: true, hasTouch: true });
    await page.goto(localEntry);
    for (const label of ['Play on one screen', 'Start game', 'Ready']) await btn(page, label).tap();

    async function phoneRoundTrip(checkVenue) {
      const before = [await balance(page), await hours(page)];
      await btn(page, 'Phone').tap();
      const phone = dlg(page, 'Phone');
      await btn(phone, 'Game Settings').tap();
      const settings = dlg(page, 'Game Settings');
      const motion = settings.getByRole('checkbox', { name: 'Reduced motion', exact: true });
      await motion.setChecked(!(await motion.isChecked()));
      await btn(settings, 'Back to Phone').tap();
      await phone.waitFor();
      await checkVenue();
      await btn(phone, 'Close Phone').tap();
      await phone.waitFor({ state: 'hidden' });
      await checkVenue();
      assert.deepEqual([await balance(page), await hours(page)], before);
    }

    const market = await visit(page, 'Wallymart', 'Retail Park');
    const food = btn(market.getByRole('navigation', { name: 'Categories' }), 'Food');
    await food.tap();
    const fusilli = market.locator('[data-item="wally-salad"]');
    await fusilli.tap();
    const art = market.getByRole('img', { name: 'Fridge Door Fusilli', exact: true });
    await sourceImage(page, art, 'wallymart-products/wally-salad.png');
    const pinned = await art.getAttribute('src');
    await phoneRoundTrip(async () => {
      assert.equal(await food.getAttribute('aria-pressed'), 'true');
      assert.equal(await fusilli.getAttribute('aria-pressed'), 'true');
      assert.equal(await art.getAttribute('src'), pinned);
      assert(await btn(market, 'Buy Fridge Door Fusilli for $14.00').isEnabled());
    });

    const bank = await visit(page, 'Trusty Dollars Bank', 'Main Street');
    assert.equal(await bank.locator('.catalog-item[data-item]').count(), 0);
    const amount = bank.getByRole('textbox', { name: 'Amount ($)', exact: true });
    await amount.fill('27.81');
    await phoneRoundTrip(async () => {
      assert.equal(await amount.inputValue(), '27.81');
      assert(await btn(bank, 'Deposit').isEnabled());
      await see(bank, /Savings balance\s*\$0\.00/);
    });
  } finally {
    await browser.close();
  }
});

test('B020 ending the week inside Poutine Palace resets its greeting, catalog and seat-specific work controls', { timeout: 80_000 }, async () => {
  const browser = await openBrowser();
  try {
    const page = await browser.newPage(options);
    await page.goto(localEntry);
    await btn(page, 'Play on one screen').click();
    await page.getByRole('textbox', { name: 'Player 1', exact: true }).fill(player);
    await page.getByRole('textbox', { name: 'Player 2', exact: true }).fill(other);
    await btn(page, 'Start game').click();
    await btn(page, 'Ready').click();

    const office = await visit(page, 'Employment Office', 'South End');
    await btn(office, 'Box Folder at Box Factory').click();
    await btn(office, 'Apply for Box Folder at Box Factory').click();
    await see(office, /Hired as Box Folder/);

    const dinerName = 'Poutine Palace';
    const kitchen = await visit(page, dinerName, 'Main Street', { keepGreeting: true });
    const eatGarbage = btn(kitchen, 'Eat From Garbage');
    const work = btn(kitchen, 'Work shift');
    const greeting = btn(kitchen, 'Dismiss greeting');
    await greeting.waitFor();
    assert(await eatGarbage.isEnabled());
    assert.equal(await work.count(), 0);
    await greeting.click();
    const salad = kitchen.locator('[data-item="garden-poutine"]');
    await salad.click();
    await btn(kitchen, 'Buy Garden Salad Poutine for $19.00').click();
    await see(kitchen.locator('.purchase'), /Bought Garden Salad Poutine for \$19\.00/);
    assert.equal(await salad.getAttribute('aria-pressed'), 'true');

    await btn(page, 'End Week').click();
    await page.getByRole('heading', { name: `Pass to ${other}`, exact: true }).waitFor();
    assert.equal(await kitchen.count(), 0);
    assert.doesNotMatch(await page.locator('main#board').innerText(), /Bought Garden Salad Poutine|Hired as Box Folder|Work shift/);
    await btn(page, 'Ready').click();
    assert.equal(await balance(page), 200000);
    const next = await visit(page, dinerName, 'Main Street', { keepGreeting: true });
    await btn(next, 'Dismiss greeting').waitFor();
    assert.equal(await next.locator('.retail-item-title[aria-expanded="true"]').count(), 0);
    assert.equal(await next.locator('.purchase').count(), 0);
    assert(await btn(next, /^Buy Garden Salad Poutine/).isEnabled());
    assert(await btn(next, 'Work shift').isEnabled());
    assert(await btn(next, 'Work for week').isEnabled());
    assert(await btn(next, 'Eat From Garbage').isEnabled());
    await see(next, /Crew Member.*\$11\.25\/hour/);
  } finally {
    await browser.close();
  }
});

test('B019 a successful cold-storage receipt makes its final warning readable at phone width', { timeout: 60_000 }, async () => {
  const browser = await openBrowser();
  try {
    const page = await browser.newPage({ ...options, viewport: { width: 390, height: 844 }, isMobile: true, hasTouch: true });
    await page.goto(localEntry);
    for (const label of ['Play on one screen', 'Start game', 'Ready']) await btn(page, label).tap();
    const market = await visit(page, 'Wallymart', 'Retail Park');
    await btn(market.getByRole('navigation', { name: 'Categories' }), 'Food').tap();
    await market.locator('[data-item="wally-box-dinner"]').tap();
    await btn(market, 'Choose quantity for Dinner In a Box').tap();
    const review = dlg(page, 'Review purchase');
    await review.getByRole('combobox', { name: 'Quantity', exact: true }).selectOption('10');
    const before = await balance(page);
    await btn(review, 'Confirm purchase').tap();
    const receipt = market.locator('.purchase[role="status"]');
    await see(receipt, /Bought 10 × Dinner In a Box for \$160\.00.*Food Capacity: 20\/2.*start of your next turn\./);
    assert.equal(before - await balance(page), 16000);
    await receipt.scrollIntoViewIfNeeded();
    const design = await receipt.evaluate(element => {
      const { color, backgroundColor, overflowY } = getComputedStyle(element);
      function luminance(cssColor) {
        const channels = cssColor.match(/[\d.]+/g).slice(0, 3).map(channel => Number(channel) / 255);
        const [red, green, blue] = channels.map(value => value <= 0.04045 ? value / 12.92 : ((value + 0.055) / 1.055) ** 2.4);
        return 0.2126 * red + 0.7152 * green + 0.0722 * blue;
      }
      const contrast = (luminance(color) + 0.05) / (luminance(backgroundColor) + 0.05);
      return { contrast, opaque: backgroundColor.startsWith('rgb('), overflowY,
        overflows: element.scrollHeight > element.clientHeight,
        ordered: element.closest('.retail-rail-footer')?.previousElementSibling?.matches('nav[aria-label="Categories"]') &&
          element.nextElementSibling?.matches('.venue-actions') };
    });
    assert(design.opaque && design.contrast > 4.5 && design.ordered);
    assert.equal(design.overflowY, 'auto');
    if (design.overflows) {
      await receipt.hover();
      await page.mouse.wheel(0, 1000);
    }
    await page.waitForFunction(overflows => {
      const receipt = document.querySelector('.venue .purchase');
      const text = receipt.firstChild;
      const range = document.createRange();
      range.setStart(text, text.textContent.lastIndexOf('turn.'));
      range.setEnd(text, text.textContent.length);
      const line = range.getBoundingClientRect();
      const box = receipt.getBoundingClientRect();
      const viewport = receipt.closest('.venue-content').getBoundingClientRect();
      return (!overflows || receipt.scrollTop > 0) && line.top >= Math.max(box.top, viewport.top) && line.bottom <= Math.min(box.bottom, viewport.bottom);
    }, design.overflows, { timeout: 5000 });
  } finally {
    await browser.close();
  }
});

async function sourceImage(page, image, name) {
  await image.evaluate(art => art.decode());
  const src = await image.getAttribute('src');
  const response = await page.request.get(new URL(src, page.url()).href);
  assert(response.ok());
  assert.deepEqual(await response.body(), await readFile(new URL('../../reference/v1/location-art/' + name, import.meta.url)));
}

function replyFor(page, type) {
  return page.waitForResponse(response => new URL(response.url()).pathname === '/api/action'
    && response.request().postDataJSON()?.command?.type === type);
}

async function observeAudio(page) {
  await page.addInitScript(() => {
    window.qaPlayedEffects = { buy: 0, eatgarbage: 0 };
    const NativeAudio = window.Audio;
    window.Audio = class extends NativeAudio {
      constructor(...args) {
        super(...args);
        this.addEventListener('playing', () => {
          const cue = (this.currentSrc || this.src).match(/sfx_(buy|eatgarbage)(?:[.-])/i)?.[1];
          if (cue && Number.isFinite(this.duration) && this.duration > 0) window.qaPlayedEffects[cue]++;
        }, { once: true });
      }
    };
  });
}

const played = (page, cue) => page.evaluate(name => window.qaPlayedEffects[name], cue);
const waitForCue = (page, name, count) => page.waitForFunction(({ name, count }) =>
  window.qaPlayedEffects[name] === count, { name, count });

async function assertSameReceipt(page, response, receipt) {
  const replay = await page.request.post('/api/action', {
    headers: { Origin: new URL(page.url()).origin }, data: response.request().postDataJSON(),
  });
  assert.deepEqual((await replay.json()).receipt, receipt);
}

async function garbage(page, venue, result, mealCount, lan) {
  const beforeCash = await balance(page);
  const beforeTime = await hours(page);
  const priorCues = await played(page, 'eatgarbage');
  const reply = lan && replyFor(page, 'garbage');
  await btn(venue, 'Eat From Garbage').click();
  await see(venue.locator('.right-rail .retail-action-result'), result);
  await waitForCue(page, 'eatgarbage', priorCues + 1);
  await sourceImage(page, venue.getByRole('img', { name: 'Garbage can', exact: true }), 'garbage-can.png');
  const cash = await balance(page);
  assert.equal(cash, beforeCash);
  assert.equal(await hours(page), beforeTime - 30);
  await see(hud(page), mealCount + '/1');
  if (reply) {
    const response = await reply;
    const { receipt } = await response.json();
    assert(receipt.ok);
    await assertSameReceipt(page, response, receipt);
    const after = (await snapshot(page)).player;
    assert.equal(after.minutes, beforeTime - 30);
    assert.equal(after.ledger.meals.length, mealCount);
    assert.equal(after.cash, cash);
  }
}

async function consult(page, hospital, kind, price, lan) {
  const action = btn(hospital, kind === 'dietician' ? 'See Dietician' : 'See doctor');
  assert.equal(await hospital.locator('.treatment-card').count(),2);
  const fee = '$' + (price / 100).toFixed(2);
  const [visibleFee,quotedTime] = (await action.innerText()).split(' · ');
  assert.equal(visibleFee,fee);
  const quotedMinutes = minutesFromDuration(quotedTime.replace(/ wait$/,''));
  const beforeMinutes = await hours(page);
  assert(beforeMinutes >= quotedMinutes && quotedMinutes > 0);
  const before = await balance(page);
  const priorCues = await played(page, 'buy');
  assert.equal(await hospital.locator('[data-consultation-portrait]').count(), 0);
  const response = lan && replyFor(page, 'medicalVisit');
  await action.click();
  assert.equal(await dlg(page,'Review service').count(),0);
  const portrait = hospital.locator('[data-consultation-portrait="' + kind + '"]');
  await portrait.waitFor();
  await waitForCue(page, 'buy', priorCues + 1);
  await sourceImage(page, portrait, kind === 'doctor' ? 'hospital-doctor-v3.png' : 'hospital-dietician.png');
  assert.equal(await hospital.locator('[data-employee-portrait="hospital"]').count(), 0);
  assert.equal(await hospital.locator('[data-employee-mouth="hospital"]').count(), 0);

  const bubble = hospital.locator('.greeting');
  assert.equal(await bubble.getAttribute('data-venue-feedback'), 'consultation');
  await see(bubble, kind === 'doctor' ? /Give yourself a little time to rest/ : /I have a couple of places in mind/);
  assert(await btn(hospital, kind === 'dietician' ? 'See Dietician' : 'See doctor').isDisabled());
  assert.doesNotMatch(await bubble.innerText(), /\$|Health is back to full|Soggy Oats Cup/);
  const info = hospital.locator('.right-rail .result');
  const text = await info.innerText();
  assert(text.split('\n').some(line => line.trim() === 'Paid ' + fee + '.'), fee + ' appears on its own line');
  assert.match(text, kind === 'doctor' ? /Lasting damage cleared/ : /Soggy Oats Cup \(Corner Stop\)/);
  await btn(bubble, 'Dismiss greeting').click();
  await hospital.locator('[data-employee-portrait="hospital"]').waitFor();
  assert(await action.evaluate(control=>control === document.activeElement));
  assert(await btn(hospital, kind === 'dietician' ? 'See Dietician' : 'See doctor').isEnabled());
  assert(await portrait.isHidden());
  assert.equal(await info.innerText(), text);
  assert.equal(await balance(page), before - price);
  assert.equal(await hours(page), beforeMinutes - quotedMinutes);
  if (response) {
    const actual = await response;
    const { receipt, snapshot: committed } = await actual.json();
    assert(receipt.ok);
    await assertSameReceipt(page, actual, receipt);
    const after = (await snapshot(page)).player;
    assert.equal(after.cash, before - price);
    assert.equal(after.minutes, beforeMinutes - quotedMinutes);
    assert.equal(committed.player.minutes, after.minutes);
    assert.equal(after.health, kind === 'doctor' ? 100 : 75);
  }
}

async function venueRoute(page, lan = false) {
  const wally = await visit(page, 'Wallymart', 'Retail Park');
  await garbage(page, wally, /You found nothing to eat\./, 0, lan);
  const dollar = await visit(page, 'Dollarish', 'West End');
  await garbage(page, dollar, /used prophylactic.*Health recovery is limited to 75%/, 1, lan);
  if (lan) assert.equal((await snapshot(page)).player.health, 75);
  await btn(page, 'Phone').click();
  await btn(dlg(page, 'Phone'), 'Game Settings').click();
  const settings = dlg(page, 'Game Settings');
  const duration = settings.getByRole('spinbutton', { name: 'Greeting duration (seconds)', exact: true });
  await duration.fill('0');
  await duration.press('Tab');
  assert.equal(await duration.inputValue(), '0');
  await btn(settings, 'Back to Phone').click();
  await btn(dlg(page, 'Phone'), 'Close Phone').click();
  const hospital = await visit(page, hospitalName, 'Campus & Civic');
  assert.equal(await hospital.locator('.greeting').count(), 0);
  const background = await hospital.locator('.portrait-background').elementHandle();
  await consult(page, hospital, 'dietician', 2_000, lan);
  await consult(page, hospital, 'doctor', 4_000, lan);
  assert(await background.evaluate(node => node.isConnected));
  await background.dispose();
  await btn(hospital, 'Close venue').click();
}

async function startLocal(page, seed, startingCash = '2000') {
  page.setDefaultTimeout(10_000);
  await page.goto(localEntry);
  await btn(page, 'Play on one screen').click();
  await page.getByLabel('Town seed', { exact: true }).fill(seed);
  await page.getByLabel('Starting cash ($)', { exact: true }).fill(startingCash);
  await page.getByLabel('Player 1', { exact: true }).fill(player);
  await page.getByLabel('Player 2', { exact: true }).fill(other);
  await btn(page, 'Start game').click();
  await btn(page, 'Ready').click();
}

async function pass(page, name) {
  await btn(page, 'End Week').click();
  await localTurnNotice(page, name).waitFor();
  assert.doesNotMatch(await page.locator('main#board').textContent(), /used prophylactic|Lasting damage cleared|Meal advice|\$1222\.00/);
  await btn(page, 'Ready').click();
}

test('Frozen V1 garbage, consultations, and move-in pricing set the venue expectations', async () => {
  const [commerce, housing, standard] = await Promise.all([
    readFile(new URL('../../reference/v1/fewsters-commerce.js', import.meta.url), 'utf8'),
    readFile(new URL('../../reference/v1/fewsters-housing.js', import.meta.url), 'utf8'),
    readFile(new URL('../../reference/v1/SHOP-INTERFACE.md', import.meta.url), 'utf8'),
  ]);
  assert.match(commerce, /garbageFoodTicks=1/);
  assert.match(commerce, /persistentGarbageExposure=\{chance:0\.05,points:25\}/);
  assert.match(commerce, /wally:\{chance:0\.50,healthExposure:0\.30/);
  assert.match(commerce, /state\.lastingDamage=0;\s*state\.health=100/);
  assert.match(commerce, /dieticianVisitRules=\{fee:20,ticks:4,goodHealth:80\}/);
  assert.match(housing, /rent=available\?marketPrice\(housingRules\[home\]\.rent\):0/);
  assert.match(standard, /Dismissing the bubble restores the default portrait and leaves the info pane/);
});

test('Ordinary park scenery and result X dismiss without moving or repeating the action', { timeout: 55_000 }, async () => {
  const browser = await openBrowser();
  try {
    const page = await browser.newPage({...options,viewport:{width:390,height:780},hasTouch:true,isMobile:true});
    await startLocal(page,'51');
    const park = await visit(page,'Riverside Park','Campus & Civic');
    const pawns = () => page.locator('.pawn').evaluateAll(nodes=>nodes.map(node=>node.getAttribute('style')));
    const before = await hours(page);
    await btn(park,'Eat From Garbage').tap();
    const result = park.locator('.right-rail .result');
    await result.waitFor();
    const art = park.getByRole('img',{name:'Garbage can',exact:true});
    await art.waitFor();
    assert.equal(await art.evaluate(node=>getComputedStyle(node).pointerEvents),'none');
    assert.equal(await result.evaluate(node=>getComputedStyle(node).pointerEvents),'auto');
    const cash = await balance(page);
    const position = await pawns();
    await btn(park,'Dismiss park result').tap();
    await result.waitFor({state:'hidden'});
    assert.equal(await hours(page),before-30);
    assert.deepEqual(await pawns(),position);
    assert(await park.isVisible());

    await page.setViewportSize({width:780,height:390});
    await btn(park,'Eat From Garbage').tap();
    await result.waitFor();
    await btn(park.getByRole('complementary',{name:'Eat From Garbage',exact:true}),'Dismiss result').tap();
    await result.waitFor({state:'hidden'});
    assert.equal(await hours(page),before-60);
    assert.equal(await balance(page),cash);
    assert.deepEqual(await pawns(),position);
    assert(await park.isVisible());
  } finally {
    await browser.close();
  }
});

test('Tapping consultation dialogue restores the original speaker and leaves the receipt available', async () => {
  const browser = await openBrowser();
  try {
    const page = await browser.newPage(options);
    await startLocal(page, '51');
    const hospital = await visit(page, hospitalName, 'Campus & Civic');
    const action = btn(hospital, 'See doctor');
    await action.click();
    const bubble = hospital.locator('[data-venue-feedback="consultation"]');
    await bubble.waitFor();
    const result = hospital.locator('.right-rail .result');
    const receipt = await result.innerText();
    assert(receipt.includes('Paid'));
    await bubble.locator('span').click();
    await hospital.locator('[data-employee-portrait="hospital"]').waitFor();
    assert.equal(await result.innerText(),receipt);
    assert(await action.evaluate(control=>control === document.activeElement));
  } finally {
    await browser.close();
  }
});

test('Local venue restores lasting garbage harm through its private consultation', { timeout: 70_000 }, async () => {
  const browser = await openBrowser();
  try {
    const page = await browser.newPage(options);
    await observeAudio(page);
    await startLocal(page, '51');
    await venueRoute(page);
    await pass(page, other);
    await see(hud(page), '0/1');
    assert.equal(await balance(page), 200_000);
    assert.equal(await page.getByRole('complementary',{name:'Health & Doctor',exact:true}).count(),0);
    await pass(page,player);
    const treatment = page.getByRole('complementary',{name:'Health & Doctor',exact:true});
    await see(treatment,'Last week’s doctor visit');
    await see(treatment,/Paid \$40\.00/);
    await see(treatment,/Lasting damage cleared/);
    await sourceImage(page,treatment.getByRole('img',{name:'Please Wait General consulting room'}),'hospital-background.png');
    const balanceBeforeDismissal = await balance(page);
    await btn(treatment,'Dismiss health update').click();
    await treatment.waitFor({state:'hidden'});
    assert.equal(await balance(page),balanceBeforeDismissal);
  } finally {
    await browser.close();
  }
});

test('Local advertised market discount stays on the signed lease after prices return', { timeout: 80_000 }, async () => {
  const browser = await openBrowser();
  try {
    const page = await browser.newPage(options);
    await startLocal(page, '16', '5000');
    await pass(page, other);
    await btn(page, 'End Week').click();
    await see(page, /Double Orders Send Stores Into Clearance/);
    await btn(page, 'Ready').click();
    const apartment = await visit(page, gated, 'Campus & Civic');
    const offer = btn(apartment, 'Rent Unit');
    const before = await balance(page);
    await btn(apartment, 'Rental terms').click();
    const lease = apartment.getByRole('complementary',{name:'Rental terms'});
    await see(apartment, /Due now \$1222\.00/);
    await see(lease, 'Week 4');
    await see(lease, 'Week 8');
    assert.equal(await balance(page), before);
    await offer.click();
    assert.equal(await balance(page), before - 122_200);
    assert(await offer.isDisabled());
    await btn(apartment, 'Close venue').click();
    for (const _ of [3, 4]) {
      await pass(page, other);
      await pass(page, player);
    }
    const residence = await visit(page, gated, 'Campus & Civic');
    await see(residence, /Next rent:\s*Week 8/);
    await btn(residence, 'Pay Rent').click();
    await btn(residence.getByRole('complementary',{name:'Pay Rent',exact:true}), 'Pay rent in advance').click();
    const advance = dlg(page, 'Review advance rent');
    await see(advance, '$1222.00');
    await see(advance, 'Week 12');
    await btn(advance, 'Cancel').click();
  } finally {
    await browser.close();
  }
});

test('Published LAN keeps garbage, medical details and duplicate receipts on the controller', {
  timeout: 85_000, skip: !lanOrigin && 'Set FASTLANE_LAN_URL to the deployed LAN origin',
}, async () => {
  const browser = await openBrowser();
  let host;
  try {
    const baseURL = new URL(lanOrigin).origin;
    host = await browser.newPage({ ...options, baseURL });
    const [driver, peer] = await Promise.all([browser.newPage({ ...options, baseURL }), browser.newPage({ ...options, baseURL })]);
    for (const page of [host, driver, peer]) page.setDefaultTimeout(10_000);
    await Promise.all([host, driver, peer].map(observeAudio));
    const frames = [];
    host.on('websocket', socket => {
      if (new URL(socket.url()).pathname === '/live') socket.on('framereceived', ({ payload }) => frames.push(payload.toString()));
    });
    await host.goto(baseURL);
    await host.getByRole('link', { name: 'Play at the same time', exact: true }).click();
    await host.getByLabel('Player capacity').selectOption('2');
    await host.getByLabel('Town seed', { exact: true }).fill('51');
    const created = host.waitForResponse(response => new URL(response.url()).pathname === '/api/rooms');
    await btn(host, 'Create room').click();
    const { snapshot: { code } } = await (await created).json();
    for (const [page, name] of [[driver, player], [peer, other]]) {
      await page.goto('/network');
      await page.getByLabel('Room code', { exact: true }).fill(code);
      await btn(page, 'Find room').click();
      await page.getByLabel('Player name', { exact: true }).fill(name);
      await btn(page, 'Join room').click();
      await see(page, 'Waiting for host to start');
    }
    await btn(host, 'Start game').click();
    await Promise.all([driver, peer].map(page => btn(page, 'End Week').waitFor()));
    await venueRoute(driver, true);
    const first = (await snapshot(driver)).player;
    assert.equal(first.health, 100);
    assert.equal(first.cash, 194_000);
    assert.equal(first.ledger.meals.length, 1);
    const second = (await snapshot(peer)).player;
    assert.equal(second.cash, 200_000);
    assert.equal(second.health, 100);
    assert.equal(second.ledger.meals.length, 0);
    assert.equal(await played(host, 'buy'), 0);
    assert.equal(await played(peer, 'eatgarbage'), 0);
    assert.doesNotMatch(await peer.locator('main#board').textContent(), /used prophylactic|Lasting damage cleared|Meal advice/);
    const fields = /"(?:health|lastingDamage|ledger|cash|services|consultation)"\s*:/;
    assert.doesNotMatch(JSON.stringify(await snapshot(host)), fields);
    assert(frames.length > 10);
    for (const frame of frames) assert.doesNotMatch(frame, fields);
  } finally {
    try {
      if (host) {
        for (const name of [player, other]) {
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
