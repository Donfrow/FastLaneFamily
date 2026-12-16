import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import { test } from 'node:test';
import { localTurnNotice, openBrowser, screenshot } from './browser.mjs';

const localEntry = process.env.FASTLANE_WEB_URL ?? 'http://127.0.0.1:5173/';
const lanOrigin = process.env.FASTLANE_LAN_URL;
const firstName = 'QA Savings';
const secondName = 'QA Quotes';
const bankName = 'Trusty Dollars Bank';
const stock = 'LEAK Leaky Valve Chemical';
const basePrices = new Map([['LEAK', 55], ['TECH', 95], ['FUL4', 44], ['WAIT', 68], ['WALY', 35], ['BUYI', 51], ['BULK', 27]]);
const btn = (scope, name) => scope.getByRole('button', { name, exact: typeof name === 'string' });

async function see(scope, text) {
  await scope.getByText(text, { exact: typeof text === 'string' }).first().waitFor({ state: 'visible' });
}

async function visitBank(page, district = 'Main Street', name = bankName) {
  const close = btn(page, 'Close venue');
  if (await close.isVisible()) {
    await close.click();
    await close.waitFor({ state: 'hidden' });
  }
  await page.getByRole('combobox', { name: 'Map view' }).selectOption({ label: district });
  await btn(page, name).click();
  const confirm = btn(page, 'Confirm trip');
  const bank = page.getByRole('region', { name: `${name} venue` });
  try {
    await confirm.or(bank).first().waitFor();
    if (await confirm.isVisible()) await confirm.click();
    await bank.waitFor();
  } catch (error) {
    throw Error(`Bank entry at ${name} did not open. Browser showed ${(await page.locator('main#board').innerText()).slice(0, 1200)}`, { cause: error });
  }
  const dismiss = btn(bank, 'Dismiss greeting');
  if (await dismiss.isVisible()) await dismiss.click();
  return bank;
}

async function cash(page) {
  const amount = (await page.locator('.hud').innerText()).match(/Cash\s*\$([\d,]+\.\d{2})/i);
  assert(amount);
  return Math.round(Number(amount[1].replaceAll(',', '')) * 100);
}

async function transfer(page, bank, amount, kind, { cancel = false } = {}) {
  const label = kind === 'deposit' ? 'Deposit' : 'Withdraw';
  await bank.getByLabel('Amount ($)', { exact: true }).fill(amount);
  await btn(bank, label).click();
  const dialog = page.getByRole('dialog', { name: kind === 'deposit' ? 'Review deposit' : 'Review withdrawal' });
  await see(dialog, '$' + amount);
  if (cancel) await btn(dialog, 'Cancel').click();
  else await btn(dialog, kind === 'deposit' ? 'Confirm deposit' : 'Confirm withdrawal').click();
  await dialog.waitFor({ state: 'hidden' });
}

async function exchange(bank) {
  await btn(bank, 'Stock Exchange').click();
  const rows = bank.locator('[data-stock]');
  assert.equal(await rows.count(), 7);
  return rows.evaluateAll(elements => Object.fromEntries(elements.map(element => [element.dataset.stock, element.querySelector('strong').textContent.trim()])));
}

test('The bank ticker reads live quotes, pauses and resumes, and exposes static scrolling for reduced motion', {timeout:70_000},async () => {
  const browser = await openBrowser({confirmTravelDestination:false});
  const tickerName = 'Share prices and changes since last week';
  try {
    const page = await browser.newPage({viewport:{width:1366,height:768},ignoreHTTPSErrors:true,reducedMotion:'no-preference'});
    await page.goto(localEntry);
    await btn(page,'Play on one screen').click();
    await page.getByRole('combobox',{name:'Players',exact:true}).selectOption('1');
    await btn(page,'Start game').click();
    await btn(page,'Ready').click();
    const bank = await visitBank(page);
    const quotes = bank.getByRole('region',{name:tickerName,exact:true});
    const rows = quotes.locator('ul:not([aria-hidden]) [data-ticker-symbol]');
    const track = quotes.locator('.bank-ticker-track');
    await quotes.waitFor();
    const before = await cash(page);
    const base = await rows.evaluateAll(nodes=>nodes.map(node=>[node.dataset.tickerSymbol,node.querySelector('span').textContent,node.querySelector('[data-movement]').textContent]));
    assert.deepEqual(base,[...basePrices].map(([ticker,price])=>[ticker,`$${price.toFixed(2)}`,'—']));
    await btn(bank,'Pause stock ticker').click();
    const resume = btn(bank,'Resume stock ticker');
    assert(await resume.evaluate(node=>node===document.activeElement));
    assert.equal(await track.evaluate(node=>node.getAnimations()[0]?.playState),'paused');
    const pausedAt = await track.evaluate(node=>node.getAnimations()[0].currentTime);
    await btn(bank,'Loans').click();
    assert(await quotes.isVisible());
    assert.equal(await track.evaluate(node=>node.getAnimations()[0]?.currentTime),pausedAt);
    await btn(bank,'Stock Exchange').click();
    await btn(bank,stock).click();
    await btn(bank,'Buy shares').click();
    const review = page.getByRole('dialog',{name:'Review share purchase',exact:true});
    await btn(review,'Confirm buy shares').click();
    const holdings = bank.getByRole('region',{name:'Your holdings ticker',exact:true});
    await holdings.getByText(/LEAK.*×1.*\$55\.00 value/).first().waitFor();
    assert.equal(await cash(page),before-5500);
    await resume.click();
    assert.equal(await track.evaluate(node=>node.getAnimations()[0]?.playState),'running');
    await page.waitForFunction(prior=>[...document.querySelectorAll('.bank-ticker-track')][0]?.getAnimations()[0]?.currentTime>prior,pausedAt);
    await page.setViewportSize({width:390,height:844});
    await page.emulateMedia({reducedMotion:'reduce'});
    assert.equal(await track.evaluate(node=>node.getAnimations().length),0);
    assert.equal(await btn(bank,'Pause stock ticker').count(),0);
    const scrolled = await quotes.evaluate(node=>{
      const overflow = node.scrollWidth-node.clientWidth;
      node.scrollLeft = overflow;
      return {overflow,position:node.scrollLeft};
    });
    assert(scrolled.overflow>0 && scrolled.position>0);
    await screenshot(page,'bank-ticker-reduced-motion.png');

    await page.setViewportSize({width:1366,height:768});
    const library = await visitBank(page,'Campus & Civic','Magic Bullet Book Repository');
    await btn(library,'Online Brokerage').click();
    const publicQuotes = library.getByRole('region',{name:tickerName,exact:true});
    await publicQuotes.waitFor();
    assert.equal(await publicQuotes.locator('ul:not([aria-hidden]) [data-ticker-symbol]').count(),7);
    assert.equal(await library.getByRole('region',{name:'Your holdings ticker',exact:true}).count(),0);
    assert.equal(await cash(page),before-5500);
  } finally {
    await browser.close();
  }
});

async function loan(page, bank) {
  await btn(bank, 'Loans').click();
  await see(bank, /Borrow up to \$250\.00 at 5%/);
  const select = bank.locator('select[name="bank-loan-size"]');
  assert(await select.locator('option[value="50000"]').isDisabled());
  await select.selectOption({ label: '$250.00' });
  await btn(bank, 'Apply for loan').click();
  const review = page.getByRole('dialog', { name: 'Review loan' });
  await see(review, '$250.00');
  await see(review, 'Week 5');
  await btn(review, 'Confirm loan').click();
  await see(bank, /Loan balance\s*\$250\.00/);
  assert(await btn(bank, 'Pay installment').isDisabled());
}

async function payoff(page, bank) {
  await btn(bank, 'Pay off loan').click();
  const review = page.getByRole('dialog', { name: 'Review loan payment' });
  await btn(review, 'Confirm loan payment').click();
  await btn(bank, 'Apply for loan').waitFor();
}

async function handoff(page, name) {
  await btn(page, 'End Week').click();
  await localTurnNotice(page, name).waitFor();
  assert.doesNotMatch(await page.locator('main#board').textContent(), /\$\d|Savings balance|Loan balance|Shares owned|Bank notices/);
  await btn(page, 'Ready').click();
}

test('Banking fixture matches the frozen V1 deposit, exchange, and loan constants', async () => {
  const v1 = await readFile(new URL('../../reference/v1/fewsters-banking.js', import.meta.url), 'utf8');
  assert.match(v1, /loanWeeks:4,loanSizes:\[100,250,500\]/);
  assert.match(v1, /0\.25\+adjustment/);
  assert.match(v1, /jobWage>=11 \|\| recentIncome>=150/);
  assert.match(v1, /baseRate=upperTier\?3:middleTier\?5:8/);
  const exchangeSource = await readFile(new URL('../../reference/v1/fewsters-exchange.js', import.meta.url), 'utf8');
  const prices = Array.from(exchangeSource.matchAll(/ticker:'([A-Z0-9]+)'[^\n]+basePrice:(\d+)/g), ([, ticker, price]) => [ticker, Number(price)]);
  assert.deepEqual(prices, [...basePrices]);
});

test('Local bank moves cash, trades whole shares, repays loans, and keeps accounts private', { timeout: 115_000 }, async () => {
  const browser = await openBrowser();
  try {
    const page = await browser.newPage({ viewport: { width: 1366, height: 768 }, reducedMotion: 'reduce',
      ignoreHTTPSErrors: new URL(localEntry).protocol === 'https:' });
    const errors = [];
    page.setDefaultTimeout(9_000);
    page.on('pageerror', error => errors.push(error.message));
    await page.goto(localEntry);
    await btn(page, 'Play on one screen').click();
    await page.getByRole('textbox', { name: 'Player 1', exact: true }).fill(firstName);
    await page.getByRole('textbox', { name: 'Player 2', exact: true }).fill(secondName);
    await btn(page, 'Start game').click();
    await btn(page, 'Ready').click();

    const bank = await visitBank(page);
    await see(bank, /Savings balance\s*\$0\.00/);
    await bank.getByLabel('Amount ($)', { exact: true }).fill('1.234');
    await btn(bank, 'Deposit').click();
    await see(bank, /Enter a positive dollar amount/i);
    assert.equal(await cash(page), 200_000);
    await transfer(page, bank, '125.50', 'deposit', { cancel: true });
    assert.equal(await cash(page), 200_000);
    await transfer(page, bank, '125.50', 'deposit');
    await see(bank, /Savings balance\s*\$125\.50/);
    assert.equal(await cash(page), 187_450);
    await transfer(page, bank, '25.50', 'withdraw');
    await see(bank, /Savings balance\s*\$100\.00/);
    assert.equal(await cash(page), 190_000);

    const weekOne = await exchange(bank);
    assert.deepEqual(weekOne, Object.fromEntries([...basePrices].map(([ticker, price]) => [ticker, '$' + price.toFixed(2)])));
    await btn(bank, stock).click();
    const quantity = bank.getByLabel('Share quantity', { exact: true });
    await quantity.fill('1.5');
    await btn(bank, 'Buy shares').click();
    await see(bank, /positive whole number of shares/i);
    assert.equal(await cash(page), 190_000);
    await quantity.fill('3');
    await btn(bank, 'Buy shares').click();
    const buy = page.getByRole('dialog', { name: 'Review share purchase' });
    await see(buy, '$165.00');
    await btn(buy, 'Confirm buy shares').click();
    await see(bank, /Shares owned\s*3\b/);
    assert.equal(await cash(page), 173_500);
    await quantity.fill('4');
    await btn(bank, 'Sell shares').click();
    await see(bank, /You own 3 LEAK shares/i);
    assert.equal(await cash(page), 173_500);
    await quantity.fill('1');
    await btn(bank, 'Sell shares').click();
    const sell = page.getByRole('dialog', { name: 'Review share sale' });
    await see(sell, '$55.00');
    await btn(sell, 'Confirm sell shares').click();
    await see(bank, /Shares owned\s*2\b/);
    await see(bank, /Cost basis\s*\$110\.00/);
    assert.equal(await cash(page), 179_000);
    await screenshot(page, 'banking-portfolio.png');

    await loan(page, bank);
    assert.equal(await cash(page), 204_000);
    await payoff(page, bank);
    assert.equal(await cash(page), 179_000);

    await handoff(page, secondName);
    const blank = await visitBank(page);
    await see(blank, /Savings balance\s*\$0\.00/);
    assert.equal(await cash(page), 200_000);
    assert.deepEqual(await exchange(blank), weekOne);
    await btn(blank, stock).click();
    await see(blank, /Shares owned\s*0\b/);
    await handoff(page, firstName);
    await see(page, /Savings earned \$0\.25 in interest/i);
    await btn(page, 'Dismiss bank notice').click();
    const renewed = await visitBank(page);
    await see(renewed, /Savings balance\s*\$100\.25/);
    const weekTwo = await exchange(renewed);
    assert.notDeepEqual(weekTwo, weekOne);
    const quotes = renewed.getByRole('region',{name:'Share prices and changes since last week',exact:true});
    const movement = await quotes.locator('ul:not([aria-hidden]) [data-ticker-symbol]').evaluateAll(nodes=>nodes.map(node=>{
      const marker=node.querySelector('[data-movement]');
      return [node.dataset.tickerSymbol,node.querySelector('span').textContent,marker.dataset.movement,marker.textContent];
    }));
    assert.equal(movement.length,7);
    const amount = value=>Number(value.replace(/[^\d.]/g,''));
    for (const [ticker,quote,direction,text] of movement) {
      const delta = Math.round((amount(weekTwo[ticker])-amount(weekOne[ticker]))*100);
      assert.equal(quote,weekTwo[ticker]);
      assert.equal(direction,delta ? delta>0 ? 'up' : 'down' : 'flat');
      assert.equal(text,`${delta>0 ? '+' : delta<0 ? '−' : ''}$${(Math.abs(delta)/100).toFixed(2)}`);
    }
    await btn(renewed, stock).click();
    await see(renewed, /Shares owned\s*2\b/);
    await handoff(page, secondName);
    assert.equal(await btn(page, 'Dismiss bank notice').count(), 0);
    const other = await visitBank(page, 'Campus & Civic', 'Magic Bullet Book Repository');
    const beforeRent = await cash(page);
    await btn(other, 'Online Payments').click();
    const payments = page.getByRole('dialog', { name:'Online Payments', exact:true });
    assert.equal(await btn(payments,'Deposit').count(),0);
    assert.equal(await btn(payments,'Stock Exchange').count(),0);
    await btn(payments,'Pay rent in advance').click();
    const rent = page.getByRole('dialog',{name:'Review advance rent',exact:true});
    await btn(rent,'Cancel').click();
    assert.equal(await cash(page),beforeRent);
    await btn(payments,'Pay rent in advance').click();
    await btn(rent,'Confirm advance rent').click();
    await see(payments,/Next rent:\s*Week 8/);
    assert.equal(await cash(page),beforeRent-112000);
    await page.keyboard.press('Escape');
    await btn(other,'Online Payments').waitFor();
    await btn(other, 'Online Brokerage').click();
    assert.equal(await btn(other,'Savings').count(),0);
    assert.equal(await btn(other,'Loans').count(),0);
    assert.deepEqual(await exchange(other), weekTwo);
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

async function join(page, entry, code, name) {
  await page.goto(entry);
  await page.getByLabel('Room code', { exact: true }).fill(code);
  await btn(page, 'Find room').click();
  await page.getByLabel('Player name', { exact: true }).fill(name);
  await btn(page, 'Join room').click();
  await see(page, 'Waiting for host to start');
}

test('Deployed bank scopes accounts and processes one retry through a scheduled loan bill', {
  timeout: 120_000,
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
    const frames = [];
    for (const page of [host, first, second]) page.on('pageerror', error => errors.push(error.message));
    host.on('websocket', socket => {
      if (new URL(socket.url()).pathname === '/live') socket.on('framereceived', ({ payload }) => frames.push(payload.toString()));
    });

    await host.goto(baseURL);
    await host.getByRole('link', { name: 'Play at the same time', exact: true }).click();
    await host.getByLabel('Player capacity').selectOption('2');
    const created = host.waitForResponse(response => new URL(response.url()).pathname === '/api/rooms');
    await btn(host, 'Create room').click();
    const { snapshot: { code } } = await (await created).json();
    await join(first, entry, code, firstName);
    await join(second, entry, code, secondName);
    await btn(host, 'Start game').click();
    await Promise.all([first, second].map(page => btn(page, 'End Week').waitFor()));

    const away = (await session(second)).player;
    const blocked = await second.request.post('/api/action', {
      headers: { Origin: baseURL }, data: { command: {
        id: 'bank-offsite', type: 'depositSavings', quoteVersion: away.version, amount: 100, seat: 2, week: 1,
      } },
    });
    const denied = (await blocked.json()).receipt;
    assert.equal(denied.ok, false);
    assert.match(denied.message, /bank|computer/i);
    assert.equal((await session(second)).player.cash, away.cash);
    assert.deepEqual((await session(second)).player.bank, away.bank);

    const [firstBank, secondBank] = await Promise.all([visitBank(first), visitBank(second)]);
    assert.deepEqual(await exchange(firstBank), await exchange(secondBank));
    await btn(firstBank, 'Savings').click();
    const attempts = [];
    let committed;
    await first.route('**/api/action', async route => {
      const { command } = route.request().postDataJSON();
      if (command.type !== 'depositSavings') return route.continue();
      attempts.push(command);
      if (attempts.length > 1) return route.continue();
      committed = await (await route.fetch()).json();
      await route.abort('failed');
    });
    await transfer(first, firstBank, '100.00', 'deposit');
    await see(firstBank, /Deposited \$100\.00/i);
    assert.equal(attempts.length, 2);
    assert.deepEqual(attempts[1], attempts[0]);
    assert.equal(committed.receipt.amount, 10_000);
    assert.equal((await session(first)).player.bank.savings, 10_000);
    assert.equal(await cash(first), 190_000);
    await loan(first, firstBank);
    assert.equal(await cash(first), 215_000);
    assert.equal((await session(second)).player.bank.savings, 0);
    assert.equal((await session(second)).player.bank.loan, null);
    assert.doesNotMatch(await second.locator('main#board').textContent(), /Deposited \$100\.00|Borrowed \$250\.00/);

    for (const week of [1, 2, 3, 4]) {
      await Promise.all([first, second].map(page => see(page.locator('.hud'), `Week ${week}`)));
      await Promise.all([first, second].map(page => btn(page, 'End Week').click()));
    }
    await see(first.locator('.hud'), 'Week 5');
    await see(first, /Loan payment of \$75\.00/i);
    await btn(first, 'Dismiss bank notice').click();
    const billed = (await session(first)).player;
    assert.equal(billed.cash, 81_934);
    assert.equal(billed.bank.savings, 10_100);
    assert.equal(billed.bank.loan.balance, 26_250);
    assert.equal(billed.bank.loan.dueAmount, 7_500);
    assert.equal((await session(second)).player.bank.loan, null);

    const again = await visitBank(first);
    await btn(again, 'Loans').click();
    await btn(again, 'Pay installment').click();
    const review = first.getByRole('dialog', { name: 'Review loan payment' });
    await see(review, '$75.00');
    await see(review, '$187.50');
    await screenshot(first, 'banking-lan-installment.png');
    await btn(review, 'Confirm loan payment').click();
    await see(again, /Loan balance\s*\$187\.50/);
    assert.equal(await cash(first), 74_434);
    assert.equal((await session(first)).player.bank.loan.dueAmount, 0);
    await payoff(first, again);
    assert.equal(await cash(first), 55_684);
    assert.equal((await session(first)).player.bank.loan, null);

    const privateKeys = /"(?:bank|savings|stockValue|shares|basis|loan|cash|dueAmount)"\s*:/;
    assert(await host.locator('main#board .map-viewport').isVisible());
    assert.doesNotMatch(JSON.stringify(await session(host)), privateKeys);
    assert(frames.length > 10);
    for (const frame of frames) assert.doesNotMatch(frame, privateKeys);
    assert.deepEqual(errors, []);

    for (const name of [firstName, secondName]) {
      const kick = btn(host, `Kick player ${name}`);
      await kick.click();
      await btn(host, 'Confirm kick').click();
      await kick.waitFor({ state: 'hidden' });
    }
    await see(host, /Room closed/i);
  } finally {
    await browser.close();
  }
});
