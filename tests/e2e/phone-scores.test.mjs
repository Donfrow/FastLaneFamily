import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import { test } from 'node:test';
import { openBrowser } from './browser.mjs';

const localEntry = process.env.FASTLANE_WEB_URL ?? 'http://127.0.0.1:5173/';
const lanOrigin = process.env.FASTLANE_LAN_URL;
const first = 'QA Stats Cedar';
const second = 'QA Stats Maple';
const diner = 'Poutine Palace';
const opts = { viewport: { width: 1366, height: 768 }, ignoreHTTPSErrors: true, reducedMotion: 'reduce' };
const btn = (scope, name) => scope.getByRole('button', { name, exact: typeof name === 'string' });
const dlg = (page, name) => page.getByRole('dialog', { name, exact: true });
const phone = page => dlg(page, 'Phone');
const currentStats = page => dlg(page, 'Current Stats');
const scoreRows = (page, name) => currentStats(page).locator('dl[aria-label="' + name + '"]');

async function see(scope, text) {
  await scope.getByText(text, { exact: typeof text === 'string' }).first().waitFor();
}

async function rows(table) {
  await table.waitFor();
  return Object.fromEntries(await table.locator('dt').evaluateAll(labels =>
    labels.map(label => [label.textContent.trim(), label.nextElementSibling.textContent.trim()])));
}

async function openPhone(page) {
  await btn(page, 'Phone').click();
  assert.equal(await phone(page).locator('dl[aria-label="Current stats"]').count(),0);
  await btn(phone(page), 'Current Stats').click();
  await currentStats(page).waitFor();
}

async function closeStats(page) {
  await btn(currentStats(page),'Back to Phone').click();
  await phone(page).waitFor();
  assert(await btn(phone(page),'Current Stats').evaluate(node=>node===document.activeElement));
}

async function openStats(page) {
  await openPhone(page);
  await scoreRows(page, 'Current stats').waitFor();
}

async function verifyBasic(page, goal = '60', comfort = 25) {
  const scores = await rows(scoreRows(page, 'Victory targets'));
  assert.equal(scores.Money.split(/\s/)[0], '80/' + goal);
  assert.equal(scores.Comfort, comfort + '/60');
  assert.equal(scores.Education, '0/12');
  assert.equal(scores.Career, '10/40');
  assert.deepEqual(await rows(scoreRows(page, 'Current stats')), {
    Job: 'Crew Member at Poutine Palace', 'Net Worth': '$2007.50', Health: '100%', Happiness: '25',
  });
  await closeStats(page);
  assert.equal(await btn(phone(page), 'Job Applications').count(), 0);
  await btn(phone(page),'Current Stats').click();
}

async function visit(page, district, name) {
  await page.getByRole('combobox', { name: 'Map view', exact: true }).selectOption({ label: district });
  await btn(page, name).click();
  await btn(dlg(page, 'Travel review'), 'Confirm trip').click();
  const panel = page.getByRole('region', { name: name + ' venue', exact: true });
  await panel.waitFor();
  const greeting = btn(panel, 'Dismiss greeting');
  if (await greeting.isVisible()) await greeting.click();
  return panel;
}

async function close(panel) {
  await btn(panel, 'Close venue').click();
  await panel.waitFor({ state: 'hidden' });
}

async function session(page) {
  const response = await page.request.get('/api/session');
  assert(response.ok());
  return (await response.json()).snapshot;
}

test('Frozen V1 phone stats clear at handoff and offer the ordinary workplace trip', async () => {
  const match = await readFile(new URL('../../reference/v1/fewsters-match.js', import.meta.url), 'utf8');
  assert.match(match, /stats\.hidden=waiting \|\| !phone \|\| phone\.cracked \|\| phone\.batteryDead/);
  assert.match(match, /scoreRows\(scores,state\.targets\)/);
  assert.match(match, /goTo\(job\.venue,false,\{quick:true\}\)/);
  assert.match(match, /\['Net Worth',money\(scores\.worth\)\]/);
});

test('Local Basic phone displays only the active player’s scores and target through Ready', { timeout: 50_000 }, async () => {
  const browser = await openBrowser();
  try {
    const page = await browser.newPage(opts);
    page.setDefaultTimeout(10_000);
    await page.goto(localEntry);
    await btn(page, 'Play on one screen').click();
    await page.getByLabel('Player 1', { exact: true }).fill(first);
    await page.getByLabel('Player 2', { exact: true }).fill(second);
    await page.getByRole('combobox', { name: 'Starting home', exact: true }).selectOption('gated');
    await see(page, 'Player 1 targets');
    await page.locator('summary').getByText('Player 1 targets', { exact: true }).click();
    await page.locator('input[name="target-0-money"]').fill('91');
    await btn(page, 'Start game').click();
    await btn(page, 'Ready').click();
    await openStats(page);
    await verifyBasic(page, '91', 35);
    assert.equal(await scoreRows(page, 'Victory targets').locator('[aria-label="Target met"]').count(), 0);
    await currentStats(page).locator('summary').getByText('Score breakdown', { exact: true }).click();
    const starting = await rows(scoreRows(page, 'Score breakdown'));
    assert.equal(starting.Cash, '$2000.00');
    assert.equal(starting['Belongings value'], '$7.50');
    assert.equal(starting['Degree progress'], '0/8');
    assert.equal(starting['Housing adjustment'], '+10');
    await page.keyboard.press('Escape');
    await phone(page).waitFor();
    assert(await btn(phone(page),'Current Stats').evaluate(node=>node===document.activeElement));
    await btn(phone(page), 'Close Phone').click();
    await btn(page, 'End Week').click();
    await see(page, 'Pass to ' + second);
    assert.equal(await phone(page).count(), 0);
    assert.equal(await currentStats(page).count(),0);
    assert.doesNotMatch(await page.locator('main#board').textContent(), /Score breakdown|Crew Member|Net Worth|80\/91/);
    await btn(page, 'Ready').click();
    await openStats(page);
    await verifyBasic(page, '60', 35);
    assert.equal(await scoreRows(page, 'Victory targets').locator('[aria-label="Target met"]').count(), 1);
  } finally {
    await browser.close();
  }
});

test('Local phone stats work without an active plan and return after replacing a dead battery', { timeout: 65_000 }, async () => {
  const browser = await openBrowser();
  try {
    const cases = [
      { model: 'Fewster Flip Lite', cash: '2000', week: 4, status: 'Battery dead' },
      { model: 'Fewster Flip', cash: '150', week: 5, status: 'Phone plan suspended' },
    ];
    for (const { model, cash, week, status } of cases) {
      const page = await browser.newPage(opts);
      try {
        page.setDefaultTimeout(10_000);
        await page.goto(localEntry);
        await btn(page, 'Play on one screen').click();
        await page.getByRole('combobox', { name: 'Players', exact: true }).selectOption('1');
        await page.getByLabel('Starting cash ($)', { exact: true }).fill(cash);
        await btn(page, 'Start game').click();
        await btn(page, 'Ready').click();
        const shop = await visit(page, 'Retail Park', 'Best Buyish');
        await btn(shop, 'Phones').click();
        await btn(shop.locator('.catalog'), model).click();
        await btn(shop, new RegExp('^Buy ' + model + ' for ')).click();
        await see(shop, new RegExp('Bought ' + model + ' for'));
        await close(shop);
        for (let next = 2; next <= week; next++) {
          await btn(page, 'End Week').click();
          await btn(page, 'Ready').click();
          await see(page.locator('.hud'), 'Week ' + next);
        }
        await openPhone(page);
        if (status === 'Battery dead') {
          await see(currentStats(page), 'Repair your phone to view your scores.');
          assert.equal(await scoreRows(page, 'Current stats').count(), 0);
        } else {
          await scoreRows(page, 'Current stats').waitFor();
          assert.equal((await rows(scoreRows(page, 'Current stats'))).Job, 'Crew Member at Poutine Palace');
        }
        await closeStats(page);
        await btn(phone(page), 'Services').click();
        const services = dlg(page, 'Phone Services');
        await see(services, status);
        if (status === 'Battery dead') {
          await btn(services, 'Replace phone battery').click();
          await btn(dlg(page, 'Review phone service'), 'Confirm phone service').click();
          await see(services, 'Battery due Week 7');
          await btn(services, 'Back to Phone').click();
          await btn(phone(page),'Current Stats').click();
          assert.equal((await rows(scoreRows(page, 'Current stats'))).Job, 'Crew Member at Poutine Palace');
        }
      } finally {
        await page.context().close();
      }
    }
  } finally {
    await browser.close();
  }
});

test('LAN working-phone score breakdown matches purchases and savings, and the workplace links to a real fare', {
  timeout: 85_000,
  skip: !lanOrigin && 'Set FASTLANE_LAN_URL to the deployed LAN origin',
}, async () => {
  const browser = await openBrowser();
  let host;
  try {
    const baseURL = new URL(lanOrigin).origin;
    const options = { ...opts, baseURL };
    host = await browser.newPage(options);
    const [owner, peer] = await Promise.all([browser.newPage(options), browser.newPage(options)]);
    const frames = [];
    for (const page of [host, owner, peer]) page.setDefaultTimeout(10_000);
    host.on('websocket', socket => {
      if (new URL(socket.url()).pathname === '/live') socket.on('framereceived', ({ payload }) => frames.push(payload.toString()));
    });
    await host.goto(baseURL);
    await host.getByRole('link', { name: 'Play at the same time', exact: true }).click();
    await host.getByLabel('Player capacity').selectOption('2');
    const created = host.waitForResponse(response => new URL(response.url()).pathname === '/api/rooms');
    await btn(host, 'Create room').click();
    const { snapshot: { code } } = await (await created).json();
    for (const [page, name] of [[owner, first], [peer, second]]) {
      await page.goto('/network');
      await page.getByLabel('Room code', { exact: true }).fill(code);
      await btn(page, 'Find room').click();
      await page.getByLabel('Player name', { exact: true }).fill(name);
      await btn(page, 'Join room').click();
      await see(page, 'Waiting for host to start');
    }
    await btn(host, 'Start game').click();
    await Promise.all([owner, peer].map(page => btn(page, 'End Week').waitFor()));
    await openStats(owner);
    await verifyBasic(owner);
    await closeStats(owner);
    await btn(phone(owner), 'Close Phone').click();
    const bank = await visit(owner, 'Main Street', 'Trusty Dollars Bank');
    await bank.getByLabel('Amount ($)', { exact: true }).fill('100.00');
    await btn(bank, 'Deposit').click();
    await btn(dlg(owner, 'Review deposit'), 'Confirm deposit').click();
    await see(bank, /Savings balance\s*\$100\.00/);
    await btn(bank, 'Stock Exchange').click();
    await btn(bank, 'LEAK Leaky Valve Chemical').click();
    await bank.getByLabel('Share quantity', { exact: true }).fill('1');
    await btn(bank, 'Buy shares').click();
    await see(dlg(owner, 'Review share purchase'), '$55.00');
    await btn(dlg(owner, 'Review share purchase'), 'Confirm buy shares').click();
    await see(bank, /Shares owned\s*1\b/);
    await btn(bank, 'Loans').click();
    await bank.locator('select[name="bank-loan-size"]').selectOption({ label: '$250.00' });
    await btn(bank, 'Apply for loan').click();
    await btn(dlg(owner, 'Review loan'), 'Confirm loan').click();
    await see(bank, /Loan balance\s*\$250\.00/);
    await close(bank);

    const electronics = await visit(owner, 'Retail Park', 'Best Buyish');
    await btn(electronics, 'Appliances').click();
    await electronics.locator('[data-item="best-tv"]').click();
    await btn(electronics, 'Buy Channel Hopper CRT for $145.00').click();
    await see(electronics, /Bought Channel Hopper CRT.*\$145\.00/);
    await btn(electronics, 'Phones').click();
    await btn(electronics.locator('.catalog'), /^Fewster Smart/).click();
    await btn(electronics, /^Buy Fewster Smart for /).click();
    await see(electronics, /Bought Fewster Smart for \$320\.00/);
    await close(electronics);

    await openStats(owner);
    const before = (await session(owner)).player;
    assert.equal(before.delivery.phone.itemId, 'fewster-smart');
    assert.equal((await rows(scoreRows(owner, 'Current stats')))['Net Worth'], '$1775.00');
    assert.equal((await rows(scoreRows(owner, 'Victory targets'))).Money.split(/\s/)[0], '71/60');
    await currentStats(owner).locator('summary').getByText('Score breakdown', { exact: true }).click();
    assert.deepEqual(await rows(scoreRows(owner, 'Score breakdown')), {
      Cash: '$1630.00', Savings: '$100.00', Shares: '$55.00', 'Belongings value': '$240.00',
      'Bank debt': '$250.00', 'Rent arrears': '$0.00', 'Housing adjustment': '0', 'Health penalty': '0',
      'Degree progress': '0/8', 'Job tier': '1',
    });
    const job = btn(scoreRows(owner, 'Current stats'), diner);
    await job.click();
    const travel = dlg(owner, 'Travel review');
    await travel.getByRole('heading', { name: 'Travel to ' + diner, exact: true }).waitFor();
    await travel.getByRole('radio', { name: 'Rideshare', exact: true }).check();
    await see(travel, /Travel time 1h 30m\/60h.*Fare \$9\.00/);
    await btn(travel, 'Cancel').click();
    await travel.waitFor({ state: 'hidden' });
    assert(await currentStats(owner).isVisible());
    const canceled = (await session(owner)).player;
    assert.equal(canceled.cash, before.cash);
    assert.equal(canceled.minutes, before.minutes);
    assert.equal(canceled.location, before.location);
    await job.click();
    await btn(travel, 'Confirm trip').click();
    const dinerPanel = owner.getByRole('region', { name: diner + ' venue', exact: true });
    await dinerPanel.waitFor();
    assert.equal(await phone(owner).count(), 0);
    assert.equal(await currentStats(owner).count(),0);
    const after = (await session(owner)).player;
    assert.equal(after.cash, before.cash - 900);
    assert.equal(after.minutes, before.minutes - 90);
    assert.equal(after.location, 'poutine');
    await close(dinerPanel);
    await openStats(peer);
    await verifyBasic(peer);
    assert.doesNotMatch(await currentStats(peer).innerText(), /\$1775\.00|\$1630\.00|\$240\.00/);
    const privateStats = /"(?:netWorth|scores|belongings|rentDebt|healthPenalty|health|happiness|cash|career)"\s*:/;
    assert.doesNotMatch(JSON.stringify(await session(host)), privateStats);
    assert.equal(await phone(host).count(), 0);
    assert(frames.length > 8);
    for (const frame of frames) assert.doesNotMatch(frame, privateStats);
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
