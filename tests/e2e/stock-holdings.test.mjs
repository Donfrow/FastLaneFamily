import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import { test } from 'node:test';
import { openBrowser } from './browser.mjs';

const origin = process.env.FASTLANE_LAN_URL;
const ownerName = 'QA Holdings Cedar';
const peerName = 'QA Holdings Maple';
const branch = ['Main Street', 'Trusty Dollars Bank'];
const library = ['Campus & Civic', 'Magic Bullet Book Repository'];
const btn = (scope, name) => scope.getByRole('button', { name, exact: typeof name === 'string' });
const dlg = (page, name) => page.getByRole('dialog', { name, exact: true });
const amount = cents => '$' + (cents / 100).toFixed(2);
const W1 = { LEAK: 5500, TECH: 9500, FUL4: 4400, WAIT: 6800, WALY: 3500, BUYI: 5100, BULK: 2700 };
const W2 = { LEAK: 5582, TECH: 9690, FUL4: 4388, WAIT: 6965, WALY: 3600, BUYI: 5094, BULK: 2749 };
const positions = { LEAK: 2, FUL4: 3 };

async function see(scope, text) {
  await scope.getByText(text, { exact: typeof text === 'string' }).first().waitFor();
}

async function session(page) {
  const response = await page.request.get('/api/session');
  assert(response.ok());
  return (await response.json()).snapshot;
}

async function visit(page, [district, name]) {
  const close = btn(page, 'Close venue');
  if (await close.isVisible()) {
    await close.click();
    await close.waitFor({ state: 'hidden' });
  }
  for (const label of ['Dismiss weekend', 'Dismiss hours notice', 'Dismiss bank notice']) {
    const notice = btn(page, label);
    if (await notice.isVisible()) await notice.click();
  }
  await page.getByRole('combobox', { name: 'Map view' }).selectOption({ label: district });
  await btn(page, name).click();
  const review = dlg(page, 'Travel review');
  const panel = page.getByRole('region', { name: name + ' venue', exact: true });
  await panel.or(review).first().waitFor();
  if (await review.isVisible()) await btn(review, 'Confirm trip').click();
  await panel.waitFor();
  await btn(panel, name === library[1] ? 'Online Brokerage' : 'Stock Exchange').click();
  // The branch and library share the same exchange renderer.
  await panel.locator('.bank-quotes').waitFor();
  return panel;
}

function movement(delta) {
  return (delta > 0 ? '+' : delta < 0 ? '−' : '') + amount(Math.abs(delta));
}

async function checkPrices(panel, current, previous) {
  const rows = await panel.locator('.bank-quotes [data-stock]').evaluateAll(items => items.map(row => ({
    symbol: row.dataset.stock, price: row.querySelector('strong').textContent.trim(),
    move: row.querySelector('[data-stock-movement]')?.textContent.trim(),
    state: row.querySelector('[data-stock-movement]')?.dataset.stockMovement,
    label: row.querySelector('[data-stock-movement]')?.getAttribute('aria-label'),
  })));
  assert.equal(rows.length, 7);
  for (const { symbol, price, move, state, label } of rows) {
    assert.equal(price, amount(current[symbol]), symbol);
    if (previous) {
      const change = current[symbol] - previous[symbol];
      assert.equal(move, movement(change), symbol);
      assert.equal(state, change > 0 ? 'up' : change < 0 ? 'down' : 'flat', symbol);
      assert.equal(label, 'Change since last week ' + movement(change));
    } else {
      assert.equal(move, '—');
      assert.equal(state, 'unavailable');
      assert.match(label, /No previous week/);
    }
  }
}

async function buy(page, panel, symbol, quantity, {quote = W1[symbol], owned = quantity} = {}) {
  await panel.locator('[data-stock="' + symbol + '"]').click();
  await panel.getByLabel('Share quantity', { exact: true }).fill(String(quantity));
  await btn(panel, 'Buy shares').click();
  const review = dlg(page, 'Review share purchase');
  await see(review, amount(quote * quantity));
  await btn(review, 'Confirm buy shares').click();
  await see(panel, new RegExp('Shares owned\\s*' + owned + '\\b'));
}

async function checkHoldings(panel, quotes, previous, holdings = positions) {
  await btn(panel, 'Your holdings').click();
  const table = panel.getByRole('table', { name: 'Your holdings', exact: true });
  await table.waitFor();
  assert.deepEqual(await table.locator('tbody tr').evaluateAll(rows => rows.map(row => row.dataset.holding).sort()), Object.keys(holdings).sort());
  let portfolio = 0;
  let costBasis = 0;
  for (const [symbol, quantity] of Object.entries(holdings)) {
    const holding = table.locator('[data-holding="' + symbol + '"]');
    const basis = W1[symbol] * quantity;
    const value = quotes[symbol] * quantity;
    portfolio += value;
    costBasis += basis;
    await see(holding, quantity + (quantity === 1 ? ' share' : ' shares'));
    await see(holding, amount(quotes[symbol]) + '/sh');
    assert.equal(await holding.locator('td').nth(0).innerText(), amount(basis));
    assert((await holding.locator('td').nth(1).innerText()).startsWith(amount(value)));
    if (previous) {
      await see(holding, movement((quotes[symbol] - previous[symbol]) * quantity));
      const below = value < basis ? 'Below book value' : 'Above book value';
      assert.equal(await holding.getByRole('img', { name: below, exact: true }).count(), 1);
    } else assert.equal(await holding.locator('[data-stock-movement]').count(), 0);
  }
  const totals = table.locator('tfoot td');
  assert.equal(await totals.nth(0).innerText(), amount(costBasis));
  assert((await totals.nth(1).innerText()).startsWith(amount(portfolio)));
  return portfolio;
}

test('Frozen V1 brokerage exposes book and market values with separate quote movement', async () => {
  const source = await readFile(new URL('../../reference/v1/fewsters-bank-ui.js', import.meta.url), 'utf8');
  assert.match(source, /Book value<\/th><th scope="col">Market value/);
  assert.match(source, /bankStockPriceChange\(symbol,price\),'Change since last week'/);
  assert.match(source, /Portfolio total/);
});

test('LAN branch and Library share weekly moves while holdings remain controller-private', {
  timeout: 95_000, skip: !origin && 'Set FASTLANE_LAN_URL to the deployed LAN origin',
}, async () => {
  const browser = await openBrowser();
  let host;
  try {
    const baseURL = new URL(origin).origin;
    const options = { baseURL, viewport: { width: 1366, height: 768 }, ignoreHTTPSErrors: true, reducedMotion: 'reduce' };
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
    await host.getByLabel('Town seed', { exact: true }).fill('42');
    const created = host.waitForResponse(response => new URL(response.url()).pathname === '/api/rooms');
    await btn(host, 'Create room').click();
    const { snapshot: { code } } = await (await created).json();
    for (const [page, name] of [[owner, ownerName], [peer, peerName]]) {
      await page.goto('/network');
      await page.getByLabel('Room code', { exact: true }).fill(code);
      await btn(page, 'Find room').click();
      await page.getByLabel('Player name', { exact: true }).fill(name);
      await btn(page, 'Join room').click();
      await see(page, 'Waiting for host to start');
    }
    await btn(host, 'Start game').click();
    await Promise.all([owner, peer].map(page => btn(page, 'End Week').waitFor()));
    const bank = await visit(owner, branch);
    await checkPrices(bank, W1);
    for (const [symbol, quantity] of Object.entries(positions)) await buy(owner, bank, symbol, quantity);
    assert.equal(await checkHoldings(bank, W1), 24_200);
    const stockBefore = (await session(owner)).player;
    await btn(bank, 'Back to stock exchange').click();
    await checkPrices(bank, W1);
    const returned = (await session(owner)).player;
    assert.equal(returned.location, 'bank');
    assert.equal(returned.cash, 175_800);
    assert.equal(returned.version, stockBefore.version);
    assert.deepEqual(returned.bank.stocks, stockBefore.bank.stocks);
    await buy(owner, bank, 'BULK', 1);
    const peerLibrary = await visit(peer, library);
    await checkPrices(peerLibrary, W1);
    await btn(peerLibrary, 'Your holdings').click();
    await see(peerLibrary, 'You do not own any shares.');
    assert.equal(await peerLibrary.getByRole('table', { name: 'Your holdings', exact: true }).count(), 0);

    for (const page of [owner, peer]) {
      const ended = page.waitForResponse(response => new URL(response.url()).pathname === '/api/action'
        && response.request().postDataJSON()?.command?.type === 'endWeek');
      await btn(page, 'End Week').click();
      assert((await (await ended).json()).receipt.ok);
    }
    await Promise.all([owner, peer].map(page => see(page.locator('.hud'), 'Week 2')));
    const changes = await visit(owner, branch);
    await checkPrices(changes, W2, W1);
    const withBulk = { ...positions, BULK: 1 };
    const portfolio = 24_328 + W2.BULK;
    assert.equal(await checkHoldings(changes, W2, W1, withBulk), portfolio);
    const remote = await visit(owner, library);
    await checkPrices(remote, W2, W1);
    assert.equal(await checkHoldings(remote, W2, W1, withBulk), portfolio);
    await owner.reload();
    await btn(owner, 'End Week').waitFor();
    const resumed = await visit(owner, library);
    await checkPrices(resumed, W2, W1);
    assert.equal(await checkHoldings(resumed, W2, W1, withBulk), portfolio);

    await btn(resumed, 'Back to stock exchange').click();
    await buy(owner, resumed, 'BULK', 1, { quote: W2.BULK, owned: 2 });
    await see(resumed, 'Cost basis $54.49');
    const beforeSale = (await session(owner)).player;
    await resumed.getByLabel('Share quantity', { exact: true }).fill('2');
    await btn(resumed, 'Sell shares').click();
    const sale = dlg(owner, 'Review share sale');
    await see(sale, 'Receive now');
    await see(sale, '$54.98');
    await btn(sale, 'Cancel').click();
    const afterCancel = (await session(owner)).player;
    assert.deepEqual([afterCancel.version,afterCancel.cash,afterCancel.bank.stocks],
      [beforeSale.version,beforeSale.cash,beforeSale.bank.stocks]);
    await resumed.getByLabel('Share quantity', { exact: true }).fill('1');
    await btn(resumed, 'Sell shares').click();
    await btn(sale, 'Confirm sell shares').click();
    await see(resumed, 'Cost basis $27.24');
    const half = (await session(owner)).player;
    assert.equal(half.cash,beforeSale.cash + W2.BULK);
    assert.equal(half.bank.stocks.find(stock=>stock.ticker === 'BULK').shares,1);
    await btn(resumed, 'Sell shares').click();
    await btn(sale, 'Confirm sell shares').click();
    await see(resumed, 'Shares owned 0');
    const final = (await session(owner)).player;
    const disposed = final.bank.stocks.find(stock=>stock.ticker === 'BULK');
    assert.deepEqual([final.cash,disposed.shares,disposed.basis],[beforeSale.cash + 2*W2.BULK,0,0]);
    assert.equal(await checkHoldings(resumed, W2, W1), 24_328);
    assert.equal(await resumed.locator('[data-holding="BULK"]').count(), 0);

    const outsider = await visit(peer, branch);
    await checkPrices(outsider, W2, W1);
    await btn(outsider, 'Your holdings').click();
    await see(outsider, 'You do not own any shares.');
    const publicData = await session(host);
    assert.deepEqual(publicData.game.town.exchange.prices, W2);
    assert.deepEqual(publicData.game.town.exchange.previousPrices, W1);
    const hidden = /"(?:bank|holdings|shares|basis|cash|stockValue)"\s*:/;
    assert.doesNotMatch(JSON.stringify(publicData), hidden);
    assert(frames.length > 12);
    for (const frame of frames) assert.doesNotMatch(frame, hidden);
  } finally {
    try {
      if (host) {
        for (const name of [ownerName, peerName]) {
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
