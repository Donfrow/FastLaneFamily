import assert from 'node:assert/strict';
import test from 'node:test';
import { apply, beginWeek, createMatch, projectPlayer, projectPublic } from '../../packages/game-core/index.ts';
import { loanOffer, newBankAccount, prepareBankIncident, prepareQuotes, runBankAction } from '../../packages/game-core/banking.ts';
import { jobs } from '../../packages/game-core/career.ts';
import { marketPrice, prepareEventWeek, rollMarketWeek, warehouseClosureChance } from '../../packages/game-core/events.ts';
import {
  foodProjection, hasHomeComputer, prepareInventory, productById, repairAppliance,
  settleApplianceRepair, storeAppliance, storeFood, trimColdStock,
} from '../../packages/game-core/inventory.ts';

const saved = value => JSON.parse(JSON.stringify(value));

function matchAt(location, options = {}) {
  const state = beginWeek(createMatch({
    names: ['Cedar', 'Maple'], mode: 'simultaneous', seed: 31, advancedFood: true, ...options,
  }));
  state.seats[0].location = location;
  return state;
}

function command(state, action, id = state.week + '-' + action.type, seat = 1) {
  return { id, seat, week: state.week, quoteVersion: projectPlayer(state, seat)?.version, ...action };
}

function commit(state, action, id, seat) {
  const result = apply(state, command(state, action, id, seat), 0);
  assert(result.receipt.ok, result.receipt.message);
  return result;
}

function reject(state, action, message, id, seat) {
  const result = apply(state, command(state, action, id, seat), 0);
  assert.equal(result.state, state);
  assert.equal(result.receipt.ok, false);
  assert.match(result.receipt.message, message);
}

function nextWeek(state) {
  const { state: first } = commit(state, { type: 'endWeek' });
  const { state: settled } = commit(first, { type: 'endWeek' }, undefined, 2);
  return beginWeek(saved(settled));
}

function resident(cash = 2_500) {
  return { home: 'slum', location: 'slum', cash };
}

test('a pantry basket can spend the last dollar while the zero-hour venue remains open', () => {
  const state = matchAt('dollar');
  const buyer = state.seats[0];
  buyer.cash = 400;
  buyer.minutes = 0;
  const { state: purchased, receipt } = commit(state, { type: 'buy', item: 'dollar-beans' });
  const player = projectPlayer(purchased, 1);
  assert.equal(receipt.amount, 400);
  assert.equal(receipt.exhausted, true);
  assert.equal(purchased.phase, 'active');
  assert.deepEqual([player.cash, player.minutes, player.location, player.food.pantryUsed], [0, 0, 'dollar', 1]);
  assert.deepEqual(projectPlayer(purchased, 2), projectPlayer(state, 2));
});

test('a legal pantry basket one cent above cash records neither an expense nor food', () => {
  const state = matchAt('dollar');
  state.seats[0].cash = 399;
  const before = saved(state);
  reject(state, { type: 'buy', item: 'dollar-beans' }, /need \$4\.00/);
  assert.deepEqual(saved(state), before);
  assert.equal(projectPlayer(state, 1).food.pantryUsed, 0);
});

test('closing an exhausted venue after a zero-time purchase preserves exactly one settled receipt and recap', () => {
  const state = matchAt('dollar');
  state.seats[0].minutes = 0;
  const { state: purchased } = commit(state, { type: 'buy', item: 'dollar-beans' });
  const close = command(purchased, { type: 'closeVenue' });
  const result = apply(purchased, close, 0);
  assert.equal(result.receipt.settled, true);
  assert.deepEqual(apply(result.state, close, 0), result);
  assert.equal(result.state.seats[0].recap.week, 1);
  assert.equal(result.state.seats[0].recap.purchases, 400);
  assert.equal(projectPlayer(result.state, 2).minutes, 3_600);
});

test('an opened bulk pantry pack blocks a different bulk pack until its last serving is discarded', () => {
  let state = matchAt('bulk');
  state = commit(state, { type: 'buy', item: 'bulk-peaches' }).state;
  state.seats[0].location = state.seats[0].home;
  const { id } = projectPlayer(state, 1).food.stock[0];
  state = commit(state, { type: 'discardStock', entry: id }, 'discard-one').state;
  state.seats[0].location = 'bulk';
  assert.equal(projectPlayer(state, 1).food.pantryUsed, 3);
  reject(state, { type: 'buy', item: 'bulk-staples' }, /Finish your existing bulk pantry pack first/, 'another-pack');
  state.seats[0].location = state.seats[0].home;
  for (const use of [2, 3, 4]) {
    state = commit(state, { type: 'discardStock', entry: id }, 'discard-' + use).state;
  }
  state.seats[0].location = 'bulk';
  const replacement = commit(state, { type: 'buy', item: 'bulk-staples' }, 'replacement');
  assert.deepEqual(projectPlayer(replacement.state, 1).food.stock.map(pack => [pack.item.id, pack.remaining]),
    [['bulk-staples', 4]]);
});

test('cold spoilage aggregates duplicate losses without consuming pantry food between them', () => {
  const owner = resident();
  const inventory = prepareInventory(owner);
  const dinner = productById('wally-box-dinner');
  storeFood(inventory, dinner);
  storeFood(inventory, dinner);
  storeFood(inventory, productById('dollar-beans'));
  storeFood(inventory, dinner);
  trimColdStock(owner);
  assert.deepEqual(inventory.stock.map(entry => [entry.id, entry.remaining]), [[1, 2], [3, 1]]);
  assert.deepEqual(inventory.spoiled, [{ name: dinner.name, quantity: 4 }]);
  assert.deepEqual(inventory.spoilage, { coldUsed: 2, coldCapacity: 2 });
});

test('an automatic fridge repair one cent over available cash preserves food without charging twice', () => {
  const owner = resident(2_499);
  storeAppliance(owner, productById('best-fridge'));
  const inventory = prepareInventory(owner);
  const dinner = productById('wally-box-dinner');
  storeFood(inventory, dinner);
  inventory.breakdown = { copy: 1, week: 5, repairCost: 2_500 };
  assert.equal(settleApplianceRepair(owner, 5), 2_499);
  assert.equal(settleApplianceRepair(owner, 5), 0);
  trimColdStock(owner);
  assert.equal(owner.cash, 0);
  assert.equal(foodProjection(owner, true).coldUsed, 2);
  assert.deepEqual(inventory.spoiled, []);
  assert.equal(foodProjection(owner, true).appliances[0].condition, 'working');
});

test('repairing an earlier exact-model spare does not displace the working appliance', () => {
  const owner = resident();
  const fridge = productById('wally-mini-fridge');
  storeAppliance(owner, fridge, { condition: 'broken', paidPrice: 12_345, repairCost: 1_500 });
  storeAppliance(owner, fridge, { paidPrice: 15_432 });
  const repaired = repairAppliance(owner, 1);
  assert.equal(repaired.amount, 1_500);
  assert.equal(owner.cash, 1_000);
  const { appliances } = foodProjection(owner, true);
  assert.deepEqual(appliances.map(({ id, installed, paidPrice }) => [id, installed, paidPrice]),
    [[2, true, 15_432], [1, false, 12_345]]);
});

test('another apartment cannot access a working desk computer owned at home', () => {
  const owner = resident();
  storeAppliance(owner, productById('best-desktop'));
  assert.equal(hasHomeComputer(owner), true);
  assert.equal(hasHomeComputer({ ...owner, location: 'gated' }), false);
  assert.equal(hasHomeComputer({ ...owner, home: 'west-park', location: 'west-park' }), false);
});

test('a stored meal cannot be discarded from a shop or a nonowner seat', () => {
  const state = matchAt('wally');
  const { state: purchased } = commit(state, { type: 'buy', item: 'wally-box-dinner' });
  const { id } = projectPlayer(purchased, 1).food.stock[0];
  reject(purchased, { type: 'discardStock', entry: id }, /at your own home/);
  reject(purchased, { type: 'discardStock', entry: id }, /no longer in your belongings/, 'other-seat', 2);
  assert.equal(projectPlayer(purchased, 1).food.coldUsed, 2);
});

test('an extended time penalty applies only the available hours across two personal starts', () => {
  let state = matchAt('slum', { home: 'gated' });
  state.seats[0].actionCarryover = 5_000;
  state = nextWeek(state);
  const first = projectPlayer(state, 1);
  assert.equal(first.minutes, 0);
  assert.equal(first.turnStartHours.carryover, 1_760);
  assert.equal(projectPlayer(state, 2).minutes, 3_240);
  state = nextWeek(state);
  const second = projectPlayer(state, 1);
  assert.equal(second.minutes, 1_480);
  assert.equal(second.turnStartHours.carryover, 0);
});

test('working the week rounds a one-minute tail once and records that tail as legitimate experience', () => {
  const state = matchAt('poutine');
  state.seats[0].minutes = 481;
  const hourly = jobs['poutine:crew'].hourly;
  const { state: worked, receipt } = commit(state, { type: 'workForWeek' });
  const expected = Math.round(hourly * 481 / 60);
  assert.equal(receipt.amount, expected);
  assert.deepEqual(worked.seats[0].workHistory.map(({ minutes, paid }) => [minutes, paid]),
    [[480, hourly * 8], [1, expected - hourly * 8]]);
  assert.equal(projectPlayer(worked, 1).ledger.minutesWorked, 481);
});

test('a Cinemeh film quote cannot charge a ticket or record attendance from another venue', () => {
  const state = matchAt('cinema');
  const { poster } = projectPlayer(state, 1).services.films[0];
  state.seats[0].location = 'corner';
  reject(state, { type: 'watchFilm', poster }, /Choose a film/);
  const { ledger } = projectPlayer(state, 1);
  assert.equal(ledger.filmsWatched, undefined);
  assert.equal(ledger.purchases, 0);
});

test('a frozen cinema lineup is a unique shared schedule while seat-specific gains remain private', () => {
  const state = matchAt('cinema');
  state.seats[1].location = 'cinema';
  state.seats[0].happiness = 100;
  const first = projectPlayer(state, 1).services.films;
  const second = projectPlayer(state, 2).services.films;
  assert.equal(new Set(first.map(film => film.poster)).size, 5);
  assert.deepEqual(first.map(film => film.poster), second.map(film => film.poster));
  assert(first.every(film => film.happiness === 0));
  assert(second.some(film => film.happiness > 0));
  assert.doesNotMatch(JSON.stringify(projectPublic(state)), /"films"|"happiness"/);
});

test('an exchange trade with a fractional share cannot change savings or holding basis', () => {
  const owner = { cash: 30_000, bank: newBankAccount() };
  owner.bank.holdings.LEAK = { shares: 2, basis: 9_300 };
  owner.bank.savings = 20_000;
  const before = saved(owner);
  const quotes = prepareQuotes(3, 1);
  const offer = loanOffer(1_200, 20_000);
  for (const type of ['buyShares', 'sellShares']) {
    const result = runBankAction(owner, { type, ticker: 'LEAK', quantity: 1.5 }, quotes, 1, offer);
    assert.equal(result.ok, false);
    assert.match(result.message, /whole number/);
    assert.deepEqual(owner, before);
  }
});

test('savings withdrawal cannot overflow cash and permits the last safe integer cent', () => {
  const owner = { cash: Number.MAX_SAFE_INTEGER - 1, bank: newBankAccount() };
  owner.bank.savings = 2;
  const quotes = prepareQuotes(3, 1);
  const offer = loanOffer(1_200, 20_000);
  const withdraw = amount => runBankAction(owner, { type: 'withdrawSavings', amount }, quotes, 1, offer);
  assert.equal(withdraw(2).ok, false);
  assert.equal(owner.bank.savings, 2);
  assert.equal(withdraw(1).amount, 1);
  assert.deepEqual([owner.cash, owner.bank.savings], [Number.MAX_SAFE_INTEGER, 1]);
});

test('a rejected full loan payoff leaves the due installment payable without touching savings', () => {
  const owner = { cash: 100, bank: newBankAccount() };
  owner.bank.savings = 30_000;
  owner.bank.loan = { principal: 10_000, balance: 1_000, rate: 8, nextDueWeek: 5, dueAmount: 250, billWeek: 5, lastSettledWeek: 5 };
  const quotes = prepareQuotes(3, 5);
  const offer = loanOffer(1_200, 20_000);
  const pay = full => runBankAction(owner, { type: 'payLoan', full }, quotes, 5, offer);
  assert.equal(pay(true).ok, false);
  assert.equal(pay(false).amount, 100);
  assert.deepEqual([owner.cash, owner.bank.savings, owner.bank.loan.balance, owner.bank.loan.dueAmount], [0, 30_000, 900, 150]);
});

test('a branch robbery caps the eligible victim loss and consumes no roll for an empty account', () => {
  const wealthy = { id: 8, bank: newBankAccount() };
  const empty = { id: 1, bank: newBankAccount() };
  wealthy.bank.savings = 200_000;
  const draws = [0.03, 0.75, 0.34];
  const outcome = prepareBankIncident([wealthy, empty], 3, 4, () => {
    assert(draws.length);
    return draws.shift();
  });
  assert.deepEqual(draws, []);
  assert.match(outcome.headline, /Branch Robbery/);
  assert.deepEqual(Object.keys(outcome.notices), ['8']);
  assert.deepEqual([wealthy.bank.savings, wealthy.bank.pendingIncident.savingsLost, empty.bank.savings], [185_000, 15_000, 0]);
});

test('an eligible brokerage breach removes the final share, its cost basis and no savings', () => {
  const owner = { id: 1, bank: newBankAccount() };
  owner.bank.holdings.TECH = { shares: 1, basis: 9_300 };
  const draws = [0, 0, 0, 0];
  const outcome = prepareBankIncident([owner], 3, 2, () => {
    assert(draws.length);
    return draws.shift();
  });
  assert.deepEqual(draws, []);
  assert.match(outcome.headline, /Brokerage Account Breach/);
  assert.deepEqual(owner.bank.holdings, {});
  assert.equal(owner.bank.pendingIncident.shareLost, 'TECH');
  assert.equal(owner.bank.savings, 0);
});

test('a fixed offer bypasses market rounding while an adjustable offer rounds in cents', () => {
  assert.equal(marketPrice(1_200.6, { percent: 5 }, true), 1_201);
  assert.equal(marketPrice(1_200.6, { percent: 5 }), 1_261);
  assert.equal(marketPrice(1_200.6, { percent: -5 }), 1_141);
});

test('an existing market episode keeps its exact last week without consuming another random draw', () => {
  const prior = { kind: 'deflation', severity: 'Moderate', percent: -12, headline: 'Fixture', startWeek: 3, endWeek: 4, layoffChance: 0 };
  assert.equal(rollMarketWeek(4, prior, () => assert.fail('Active episode cannot reroll')), prior);
  assert.equal(rollMarketWeek(5, prior, () => 0.12), null);
  assert.equal(rollMarketWeek(5, prior, () => 0.12 - Number.EPSILON).startWeek, 5);
  assert.equal(rollMarketWeek(1, null, () => assert.fail('No opening-week market roll')), null);
});

test('a permanent warehouse closing accepts only a draw strictly below its exact probability', () => {
  const previous = { ...prepareEventWeek(19, 7), market: null, roadScene: 'clear', warehouseClosed: false };
  function eventWith(warehouseRoll) {
    const draws = [0.9, warehouseRoll, 0.9, 0.9];
    return prepareEventWeek(19, 8, previous, { random: () => draws.shift() });
  }
  const noClosure = eventWith(warehouseClosureChance);
  assert.equal(noClosure.warehouseClosed, false);
  const closure = eventWith(warehouseClosureChance - Number.EPSILON);
  assert.deepEqual([closure.warehouseClosed, closure.warehouseClosedThisWeek, closure.publicEvent], [true, true, 'warehouse']);
  const later = prepareEventWeek(19, 9, closure, { random: () => 0.9 });
  assert.deepEqual([later.warehouseClosed, later.warehouseClosedThisWeek], [true, false]);
  assert.deepEqual(later.closed, closure.closed);
});
