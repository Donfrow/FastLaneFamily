import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import { test } from 'node:test';
import { closeWeeklyUpdates, localTurnNotice, openBrowser, screenshot } from './browser.mjs';

const localEntry = process.env.FASTLANE_WEB_URL ?? 'http://127.0.0.1:5173/';
const lanOrigin = process.env.FASTLANE_LAN_URL;
const firstName = 'QA Rent';
const secondName = 'QA Lease';
const slum = ['West End', 'Slum Lord Apartments'];
const gated = ['Campus & Civic', 'Gated Community Apartments'];
const park = ['West End', 'West End Park'];
const workplace = ['Main Street', 'Poutine Palace'];
const clothingStore = ['Main Street', 'Threads'];
const employmentOffice = ['South End', 'Employment Office'];
const button = (scope, name) => scope.getByRole('button', { name, exact: typeof name === 'string' });

async function see(scope, text) {
  await scope.getByText(text, { exact: typeof text === 'string' }).first().waitFor();
}

async function openVenue(page, [district, name]) {
  const close = button(page, 'Close venue');
  if (await close.isVisible()) {
    await close.click();
    await close.waitFor({ state: 'hidden' });
  }
  await page.getByRole('combobox', { name: 'Map view' }).selectOption({ label: district });
  await button(page, name).click();
  const confirm = button(page, 'Confirm trip');
  const venue = page.getByRole('region', { name: `${name} venue` });
  await confirm.or(venue).first().waitFor();
  if (await confirm.isVisible()) {
    await page.getByRole('radio', { name: 'Walk', exact: true }).check();
    await confirm.click();
  }
  await venue.waitFor();
  return venue;
}

async function cash(page) {
  const value = (await page.locator('.hud').innerText()).match(/Cash\s*\$([\d,]+\.\d{2})/i);
  assert(value, 'Current seat has a private cash balance');
  return Math.round(Number(value[1].replaceAll(',', '')) * 100);
}

async function openHousingInspector(venue, name) {
  const inspector = venue.getByRole('complementary', { name, exact: true });
  if (!await inspector.isVisible()) await button(venue, name).click();
  await inspector.waitFor();
  return inspector;
}

async function pass(page, name) {
  await button(page, 'End Week').click();
  await localTurnNotice(page, name).waitFor();
  assert.doesNotMatch(await page.locator('main#board').textContent(), /\$\d|Next rent|Rent arrears|Moved to Gated|Move scheduled/);
  await button(page, 'Ready').click();
}

test('Current rent replaces advance rent only until the due week is paid', { timeout: 45_000 }, async () => {
  const browser = await openBrowser({confirmTravelDestination:false});
  try {
    const page = await browser.newPage({viewport:{width:390,height:844}, isMobile:true, hasTouch:true, reducedMotion:'reduce'});
    page.setDefaultTimeout(6000);
    await page.goto(localEntry);
    await button(page, 'Play on one screen').tap();
    await page.locator('[name=openingProfile]').selectOption('guided', {force:true});
    await page.getByLabel('Player 2', {exact:true}).fill(secondName);
    await button(page, 'Start game').tap();
    for (let turn = 1; turn <= 7; turn++) {
      await button(page, 'Ready').tap();
      await closeWeeklyUpdates(page);
      if (await button(page, 'Close newspaper').isVisible()) {
        await button(page, 'Close newspaper').tap();
        await closeWeeklyUpdates(page);
      }
      if (turn === 5 || turn === 7) {
        await button(page, 'Go Home').tap();
        const home = page.locator('.venue.apartment');
        const rent = await openHousingInspector(home, 'Pay Rent');
        if (turn === 7) {
          await see(home.locator('.apartment-rent'), 'Next rent: This week');
          await see(rent, 'Next rent: This week');
          assert.equal(await button(rent, 'Pay rent in advance').count(), 0);
          await button(rent, 'Pay current rent').tap();
          await button(page, 'Cancel').tap();
          assert.equal(await button(rent, 'Pay rent in advance').count(), 0);
          await button(rent, 'Pay current rent').tap();
          await button(page, 'Confirm current rent').tap();
          await see(rent, 'Next rent: Week 8');
          await button(rent, 'Pay rent in advance').waitFor();
          assert.equal(await button(rent, 'Pay current rent').count(), 0);
          break;
        }
        await see(rent, 'Next rent: Week 4');
        await button(rent, 'Pay rent in advance').waitFor();
        await button(home, 'Close venue').tap();
      }
      await button(page, 'End Week').tap();
    }
  } finally {
    await browser.close();
  }
});

test('Housing fixture uses the frozen V1 rent and grace constants', async () => {
  const town = await readFile(new URL('../../reference/v1/fewsters-town.js', import.meta.url), 'utf8');
  assert.match(town, /slum:\s*\{rent:1120\b/);
  assert.match(town, /gated:\s*\{rent:1300\b/);
  assert.match(town, /rentWeeks:\s*4\b/);
  assert.match(town, /graceWeeks:\s*6\b/);
  assert.match(town, /rentSurcharge:\s*0\.2\b/);
  assert.match(town, /parkHome:\s*'west-park'/);
  assert.match(town, /theftChance:\s*0\.8\b/);
});

test('Shared-device housing prepays rent and activates a signed move privately at the next boundary', { timeout: 100_000 }, async () => {
  const browser = await openBrowser();
  try {
    const page = await browser.newPage({ viewport: { width: 1366, height: 768 }, reducedMotion: 'reduce' });
    const errors = [];
    page.on('pageerror', error => errors.push(error.message));
    await page.goto(localEntry);
    await button(page, 'Play on one screen').click();
    await page.getByRole('textbox', { name: 'Player 1', exact: true }).fill(firstName);
    await page.getByRole('textbox', { name: 'Player 2', exact: true }).fill(secondName);
    await button(page, 'Start game').click();
    await button(page, 'Ready').click();

    const residence = await openVenue(page, slum);
    await see(residence, /Next rent:\s*Week 4/i);
    const rent = await openHousingInspector(residence, 'Pay Rent');
    await button(rent, 'Pay rent in advance').click();
    const advance = page.getByRole('dialog', { name: /Review advance rent/i });
    await see(advance, /\$1,?120\.00/);
    await see(advance, /Week 8/i);
    await button(advance, 'Cancel').click();
    assert.equal(await cash(page), 200_000);
    await see(residence, /Next rent:\s*Week 4/i);

    await rent.getByRole('button', { name: /dismiss|close/i }).click();
    await rent.waitFor({ state: 'hidden' });
    await openHousingInspector(residence, 'Pay Rent');
    await button(rent, 'Pay rent in advance').click();
    const confirmAdvance = button(advance, 'Confirm advance rent');
    const previousButton = await confirmAdvance.elementHandle();
    assert(previousButton);
    await confirmAdvance.click();
    await previousButton.evaluate(element => element.click());
    await previousButton.dispose();
    await see(residence, /Next rent:\s*Week 8/i);
    assert.equal(await cash(page), 88_000);
    await screenshot(page, 'housing-prepay.png');

    await pass(page, secondName);
    assert.equal(await cash(page), 200_000);
    const visitor = await openVenue(page, gated);
    assert.equal(await button(visitor, 'My Belongings').count(), 0);
    const lease = await openHousingInspector(visitor, 'Rental terms');
    await see(visitor, /Due now \$1,?300\.00/i);
    await see(lease, 'Week 4');
    await see(lease, 'Week 8');
    await lease.getByRole('button', { name: /dismiss|close/i }).click();
    await lease.waitFor({ state: 'hidden' });
    await openHousingInspector(visitor, 'Rental terms');
    assert.equal(await cash(page), 200_000);
    await button(visitor, 'Rent Unit').click();
    assert.equal(await cash(page), 70_000);
    await see(visitor, /A move is already scheduled/i);
    await see(visitor, /Move to Gated Community Apartments in Week 4/i);
    assert(await button(visitor, 'Rent Unit').isDisabled(), 'A second overlapping lease cannot be signed');
    const oldHome = await openVenue(page, slum);
    await button(oldHome, 'My Belongings').waitFor();
    await see(oldHome, /Next rent:\s*Week 4/i);

    for (const week of [2, 3]) {
      await pass(page, firstName);
      await see(page, `Week ${week}`);
      assert.equal(await cash(page), week === 2 ? 82_259 : 79_353);
      await pass(page, secondName);
      assert.equal(await cash(page), week === 2 ? 65_202 : 58_111);
    }
    await pass(page, firstName);
    await see(page, 'Week 4');
    assert.equal(await cash(page), 72_239);
    assert.equal(await page.getByText(/Moved to Gated Community/i).count(), 0);
    await pass(page, secondName);
    await see(page, /Moved to Gated Community/i);
    await screenshot(page, 'housing-private-move.png');
    await button(page, 'Dismiss housing notice').click();
    const moved = await openVenue(page, gated);
    await button(moved, 'My Belongings').waitFor();
    await see(moved, /Next rent:\s*Week 8/i);
    assert.equal(await cash(page), 55_208);
    await screenshot(page, 'housing-gated-resident.png');

    await pass(page, firstName);
    await see(page, 'Week 5');
    assert.equal(await cash(page), 66_934, 'Prepaid Week 4 rent is not charged again');
    await pass(page, secondName);
    assert.equal(await cash(page), 52_288, 'Old lease does not charge after the Week 4 move');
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

test('an occupied apartment gives visitors the public exterior and their own lease, with no view of the resident’s belongings',{
  timeout:65_000,
},async()=>{
  const browser = await openBrowser();
  try {
    const page = await browser.newPage({ignoreHTTPSErrors:true,viewport:{width:1366,height:768},reducedMotion:'reduce'});
    const dialog = name=>page.getByRole('dialog',{name,exact:true});
    page.setDefaultTimeout(8_000);
    await page.goto(localEntry);
    await button(page,'Play on one screen').click();
    await page.getByLabel('Starting cash ($)',{exact:true}).fill('5000');
    await page.getByLabel('Player 1',{exact:true}).fill(firstName);
    await page.getByLabel('Player 2',{exact:true}).fill(secondName);
    await button(page,'Start game').click();
    await button(page,'Ready').click();
    const electronics = await openVenue(page,['Retail Park','Best Buyish']);
    await button(electronics,'Appliances').click();
    await electronics.locator('[data-item="best-tv"]').click();
    await button(electronics,/^Buy Channel Hopper CRT/).click();
    await see(electronics.locator('.purchase'),/Installed at home/);
    const firstOffer = await openVenue(page,gated);
    await openHousingInspector(firstOffer,'Rental terms');
    await button(firstOffer,'Rent Unit').click();
    await pass(page,secondName);
    for (const week of [2,3,4]) {
      await pass(page,firstName);
      await page.locator('.hud').getByText(`Week ${week}`,{exact:true}).waitFor();
      if (week<4) await pass(page,secondName);
    }
    const notice = button(page,'Dismiss housing notice');
    if (await notice.isVisible()) await notice.click();
    const residence = await openVenue(page,gated);
    await residence.getByRole('img',{name:'Channel Hopper CRT on the TV stand',exact:true}).waitFor();
    assert(await button(residence,'My Belongings').isVisible());
    await pass(page,secondName);
    const visitor = await openVenue(page,gated);
    assert.equal(await button(visitor,'My Belongings').count(),0);
    assert.doesNotMatch(await visitor.textContent(),/QA Rent|Channel Hopper CRT|Your home|Rent arrears/);
    const exterior = visitor.locator('.apartment-image');
    const image = await page.request.get(new URL(await exterior.getAttribute('src'),page.url()).href);
    assert(image.ok());
    assert.deepEqual(await image.body(),await readFile(new URL('../../reference/v1/location-art/gated-community-exterior.png',import.meta.url)));
    const before = await cash(page);
    const lease = await openHousingInspector(visitor,'Rental terms');
    await see(visitor,/Due now \$1300\.00/);
    await see(lease,'Week 8');
    await button(visitor,'Rent Unit').click();
    assert.equal(await cash(page),before-130000);
    for (const week of [5,6,7,8]) {
      await pass(page,firstName);
      await pass(page,secondName);
      await page.locator('.hud').getByText(`Week ${week}`,{exact:true}).waitFor();
    }
    await button(page,'Dismiss housing notice').click();
    const secondResidence = await openVenue(page,gated);
    assert(await button(secondResidence,'My Belongings').isVisible());
    assert.equal(await secondResidence.getByRole('img',{name:'Channel Hopper CRT on the TV stand',exact:true}).count(),0);
    await see(secondResidence,/Next rent:\s*Week 12/);
  } finally {
    await browser.close();
  }
});

async function activeWeek(page, week) {
  await page.locator('.hud').getByText(`Week ${week}`, { exact: true }).waitFor();
  await button(page, 'End Week').waitFor();
  return session(page);
}

function actionReply(page, action) {
  return page.waitForResponse(response => new URL(response.url()).pathname === '/api/action' &&
    response.request().postDataJSON()?.command?.type === action);
}

async function settle(page) {
  const posted = actionReply(page, 'endWeek');
  await button(page, 'End Week').click();
  const response = await posted;
  const { command } = response.request().postDataJSON();
  const { receipt } = await response.json();
  assert(receipt.ok && receipt.settled);
  return { command, receipt };
}

async function retry(page, command, receipt) {
  const response = await page.request.post('/api/action', {
    headers: { Origin: new URL(lanOrigin).origin }, data: { command },
  });
  assert(response.ok());
  assert.deepEqual((await response.json()).receipt, receipt);
}

async function join(page, entry, code, name) {
  await page.goto(entry);
  await page.getByLabel('Room code', { exact: true }).fill(code);
  await button(page, 'Find room').click();
  await page.getByLabel('Player name', { exact: true }).fill(name);
  await button(page, 'Join room').click();
  await see(page, 'Waiting for host to start');
}

test('Deployed LAN settles Week 4 and Week 8 rent and accepts one private arrears payment', {
  timeout: 145_000,
  skip: !lanOrigin && 'Set FASTLANE_LAN_URL to the deployed LAN origin',
}, async () => {
  const browser = await openBrowser();
  try {
    const baseURL = new URL(lanOrigin).origin;
    const entry = new URL('/network', baseURL).href;
    const options = { baseURL, ignoreHTTPSErrors: true, viewport: { width: 1366, height: 768 }, reducedMotion: 'reduce' };
    const host = await browser.newPage(options);
    const first = await browser.newPage(options);
    const second = await browser.newPage(options);
    const errors = [];
    const hostFrames = [];
    for (const page of [host, first, second]) page.on('pageerror', error => errors.push(error.message));
    host.on('websocket', socket => {
      if (new URL(socket.url()).pathname === '/live') socket.on('framereceived', ({ payload }) => hostFrames.push(payload.toString()));
    });

    await host.goto(baseURL);
    await host.getByRole('link', { name: 'Play at the same time', exact: true }).click();
    await host.getByLabel('Player capacity').selectOption('2');
    const created = host.waitForResponse(response => new URL(response.url()).pathname === '/api/rooms');
    await button(host, 'Create room').click();
    const { snapshot: { code } } = await (await created).json();
    await join(first, entry, code, firstName);
    await join(second, entry, code, secondName);
    await button(host, 'Start game').click();

    let fourthWeek;
    for (const week of [1, 2, 3, 4, 5, 6, 7, 8]) {
      const [one, two] = await Promise.all([activeWeek(first, week), activeWeek(second, week)]);
      assert.equal(one.player.housing.dueWeek, week > 4 ? 8 : 4);
      assert.equal(two.player.housing.dueWeek, one.player.housing.dueWeek);
      if (week === 5) {
        assert.equal(one.player.cash, 66_934);
        assert.equal(one.player.recap.housing.rentPaid, 112_000);
        assert.equal(one.player.housing.arrears, 0);
        await retry(first, fourthWeek.command, fourthWeek.receipt);
        assert.equal((await session(first)).player.cash, 66_934);
      }
      const [firstSettlement] = await Promise.all([settle(first), settle(second)]);
      if (week === 4) fourthWeek = firstSettlement;
    }

    const [short, other] = await Promise.all([activeWeek(first, 9), activeWeek(second, 9)]);
    assert.equal(short.player.cash, 4_268);
    assert.equal(short.player.housing.dueWeek, 12);
    assert.equal(short.player.housing.arrears, 58_177);
    assert.equal(short.player.housing.currentDebt, 58_177);
    assert.equal(short.player.housing.deadline, 14);
    assert.equal(short.player.recap.housing.rentDue, 112_000);
    assert.equal(short.player.recap.housing.rentPaid, 53_823);
    assert.equal(other.player.housing.arrears, 56_088);
    assert(short.player.retail.notices.some(message => /family sent \$50\.00/.test(message)));
    await see(first, /Rent overdue/i);
    await button(first, 'Dismiss housing notice').click();

    const outfitter = await openVenue(first, clothingStore);
    await button(outfitter, /^Casual Clothes/).click();
    await button(outfitter, 'Buy Casual Clothes for $15.00').click();
    await see(outfitter.locator('.purchase'), /Bought Casual Clothes/);

    assert.equal(short.player.job, 'unemployed', 'Eight idle weeks trigger attendance dismissal');
    const office = await openVenue(first, employmentOffice);
    await button(office, 'Crew Member at Poutine Palace').click();
    await button(office, 'Apply for Crew Member at Poutine Palace').click();
    await see(office, /Hired as Crew Member/);

    const restaurant = await openVenue(first, workplace);
    await button(restaurant, 'Work shift').click();
    await see(restaurant, /earned \$90\.00/);
    assert.equal(await cash(first), 11_768);
    await button(first, 'Phone').click();
    await button(first, 'Housing').click();
    const housing = first.getByRole('dialog', { name: 'Housing', exact: true });
    await housing.waitFor();
    await see(housing, /\$581\.77/);
    const amount = housing.getByLabel('Payment amount ($)', { exact: true });
    await amount.fill('50.50');
    await button(housing, 'Pay arrears').click();
    const review = first.getByRole('dialog', { name: /Review arrears payment/i });
    await see(review, /\$50\.50/);
    const cancel = button(review, 'Cancel');
    await cancel.focus();
    for (const viewport of [{ width: 390, height: 844 }, { width: 844, height: 390 }]) {
      await first.setViewportSize(viewport);
      await see(review, /\$50\.50/);
      const [window, map] = await Promise.all([review.boundingBox(), first.locator('main#board').boundingBox()]);
      assert(window && map && window.x >= map.x && window.y >= map.y &&
        window.x + window.width <= map.x + map.width && window.y + window.height <= map.y + map.height);
      assert(await cancel.evaluate(element => document.activeElement === element), 'Pending payment keeps button focus on rotation');
    }
    await screenshot(first, 'housing-lan-landscape-review.png');
    await first.setViewportSize(options.viewport);
    await button(review, 'Cancel').click();
    assert.equal(await cash(first), 11_768);
    assert.equal((await session(first)).player.housing.arrears, 58_177);

    await amount.fill('50.50');
    await button(housing, 'Pay arrears').click();
    const paid = actionReply(first, 'payRentArrears');
    await button(review, 'Confirm arrears payment').click();
    const response = await paid;
    const { command } = response.request().postDataJSON();
    const { receipt } = await response.json();
    assert(receipt.ok);
    await see(housing, /\$531\.27/);
    await retry(first, command, receipt);
    const after = (await session(first)).player;
    assert.equal(after.cash, 6_718);
    assert.equal(after.housing.arrears, 53_127);
    assert.equal(after.housing.currentDebt, 53_127);
    assert.equal(after.housing.deadline, 14);
    assert.equal((await session(second)).player.housing.arrears, 56_088);
    assert.doesNotMatch(await second.locator('main#board').textContent(), /\$531\.27|\$50\.50/);
    await screenshot(first, 'housing-lan-arrears.png');
    await button(housing, 'Back to Phone').click();
    await button(first, 'Close Phone').click();
    const beforeEviction = await openVenue(first, slum);
    const { player: { housing: { prepay } } } = await session(first);
    assert.equal(prepay.overdue, 53_127);
    assert.equal(prepay.total, 165_127);
    assert.equal(prepay.nextDueWeek, 16);
    const blockedAdvance = await openHousingInspector(beforeEviction, 'Pay Rent');
    assert(await button(blockedAdvance, 'Pay rent in advance').isDisabled());

    for (const week of [9, 10, 11, 12, 13, 14]) {
      const [owner] = await Promise.all([activeWeek(first, week), activeWeek(second, week)]);
      if (week === 13) {
        assert.equal(owner.player.housing.arrears, 160_195);
        assert.equal(owner.player.housing.deadline, 14, 'Second missed bill does not reset the original deadline');
      }
      await Promise.all([settle(first), settle(second)]);
    }
    const { player: evicted } = await activeWeek(first, 15);
    assert.equal(evicted.home, 'west-park');
    assert.equal(evicted.housing.arrears, 160_195);
    assert.equal(evicted.housing.currentDebt, 0);
    assert.equal(evicted.housing.powered, false);
    assert.equal(evicted.food.coldCapacity, 2);
    await see(first, 'Evicted to West End Park');
    await button(first, 'Dismiss housing notice').click();
    await button(first, 'Dismiss weekend').click();
    assert.equal(evicted.location,'west-park');
    await button(first,'Current Location').click();
    const camp = first.getByRole('region',{name:park[1]+' venue',exact:true});
    await camp.waitFor();
    await see(camp, 'No power at West End Park.');
    await see(camp, /Cold storage\s*0\/2/i);
    await button(camp, 'My Belongings').waitFor();
    const scene = camp.getByRole('img', { name: /canvas tent/i });
    await scene.waitFor();
    await scene.evaluate(image => image.decode());
    await screenshot(first, 'housing-lan-park.png');

    const gatedVisitor = await openVenue(first, gated);
    const rehouse = (await session(first)).player.housing.leaseOffer;
    assert.equal(rehouse.surcharge, 26_000);
    assert.equal(rehouse.total, 156_000);
    await openHousingInspector(gatedVisitor, 'Rental terms');
    await see(gatedVisitor, /Prior eviction surcharge.*\$260\.00/i);
    await see(gatedVisitor, /Due now.*\$1,?560\.00/i);
    assert(await button(gatedVisitor, 'Rent Unit').isDisabled());

    const hostState = await session(host);
    assert.equal(hostState.role, 'host');
    assert(await host.locator('main#board .map-viewport').isVisible());
    const privateKeys = /"(?:housing|cash|arrears|currentDebt|deadline|rentPaid|leasePaid)"\s*:/;
    assert.doesNotMatch(JSON.stringify(hostState), privateKeys);
    assert(hostFrames.length > 16);
    for (const frame of hostFrames) assert.doesNotMatch(frame, privateKeys);
    assert.deepEqual(errors, []);

    for (const name of [firstName, secondName]) {
      await button(host, `Kick player ${name}`).click();
      await button(host, 'Confirm kick').click();
      await button(host, `Kick player ${name}`).waitFor({ state: 'hidden' });
    }
    await see(host, /Room closed/i);
  } finally {
    await browser.close();
  }
});
