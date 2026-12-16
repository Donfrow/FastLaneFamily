import assert from 'node:assert/strict';
import { test } from 'node:test';
import { localTurnNotice, openBrowser } from './browser.mjs';

const web = process.env.FASTLANE_WEB_URL ?? 'http://127.0.0.1:5173/';
const lan = process.env.FASTLANE_LAN_URL;
const button = (scope, name) => scope.getByRole('button', { name, exact: true });
const dialog = (page, name) => page.getByRole('dialog', { name, exact: true });
const panel = (page, name) => page.getByRole('region', { name: name + ' venue', exact: true });
const pageOptions = { viewport: { width: 1366, height: 768 }, ignoreHTTPSErrors: true, reducedMotion: 'reduce' };
const trackNames = ['Technology', 'Engineering', 'Science', 'Healthcare', 'Management', 'Arts & Communications', 'In Progress', 'Completed'];
const name1 = 'QA Rowan';
const name2 = 'QA Birch';

async function startLocal(page, transport) {
  page.setDefaultTimeout(9_000);
  await page.goto(web);
  await button(page, 'Play on one screen').click();
  await page.getByLabel('Player 1', { exact: true }).fill(name1);
  await page.getByLabel('Player 2', { exact: true }).fill(name2);
  if (transport) await page.getByRole('combobox', { name: 'Starting transport', exact: true }).selectOption(transport);
  await button(page, 'Start game').click();
  await button(page, 'Ready').click();
}

async function dismissNotices(page) {
  for (const name of ['Dismiss weekend', 'Dismiss hours notice', 'Dismiss employment notice', 'Dismiss health notice', 'Dismiss chauffeur notice']) {
    const notice = button(page, name);
    if (await notice.isVisible()) await notice.click();
  }
}

async function nextLocal(page, seat) {
  await button(page, 'End Week').click();
  await localTurnNotice(page, seat).waitFor();
  assert.equal(await page.locator('.hud .stats, .venue, [data-education-tree]').count(), 0);
  await button(page, 'Ready').click();
  await dismissNotices(page);
}

async function university(page) {
  await button(page, 'Go to University').click();
  const school = panel(page, 'Bovine University');
  await school.waitFor();
  const greeting = button(school, 'Dismiss greeting');
  if (await greeting.isVisible()) await greeting.click();
  return school;
}

function category(school, name) {
  return button(school.getByRole('navigation', { name: 'Categories', exact: true }), name);
}

async function verifyBovine(school, selected, visible) {
  assert.equal(await category(school, selected).getAttribute('aria-pressed'), 'true', selected);
  const tree = button(school, visible ? 'Hide education tree' : 'Show education tree');
  assert.equal(await tree.getAttribute('aria-expanded'), String(visible));
  assert.equal(await tree.getAttribute('aria-controls'), 'university-tree-links');
  const canvas = school.locator('canvas.course-links');
  assert.equal(await canvas.getAttribute('id'), 'university-tree-links');
  if (visible) {
    await canvas.waitFor();
    assert(await canvas.evaluate(node => {
      const pixels = node.getContext('2d')?.getImageData(0, 0, node.width, node.height).data;
      return Boolean(pixels?.some((value, index) => index % 4 === 3 && value !== 0));
    }), 'The remembered toggle draws actual connectors');
  } else await canvas.waitFor({ state: 'hidden' });
}

test('Bovine opens on Technology and keeps the selected tab and connector toggle with the same local seat', {
  timeout: 65_000,
}, async () => {
  const browser = await openBrowser({ confirmTravelDestination: false });
  try {
    const page = await browser.newPage(pageOptions);
    await startLocal(page);
    let school = await university(page);
    const tabs = school.getByRole('navigation', { name: 'Categories', exact: true }).getByRole('button');
    assert.deepEqual(await tabs.allTextContents(), trackNames);
    await verifyBovine(school, 'Technology', false);
    await category(school, 'Engineering').click();
    await button(school, 'Show education tree').click();
    await verifyBovine(school, 'Engineering', true);
    await button(school, 'Close venue').click();
    school = await university(page);
    await verifyBovine(school, 'Engineering', true);
    await nextLocal(page, name2);
    school = await university(page);
    await verifyBovine(school, 'Technology', false);
    await category(school, 'Science').click();
    await verifyBovine(school, 'Science', false);
    await nextLocal(page, name1);
    await page.locator('.hud').getByText('Week 2', { exact: true }).waitFor();
    school = await university(page);
    await verifyBovine(school, 'Engineering', true);
  } finally {
    await browser.close();
  }
});

async function startLan(browser, transport) {
  const options = { ...pageOptions, baseURL: new URL(lan).origin };
  const [host, owner, peer] = await Promise.all([1, 2, 3].map(() => browser.newPage(options)));
  for (const page of [host, owner, peer]) page.setDefaultTimeout(9_000);
  await host.goto('/');
  await host.getByRole('link', { name: 'Play at the same time', exact: true }).click();
  await host.getByLabel('Player capacity').selectOption('2');
  if (transport) await host.getByRole('combobox', { name: 'Starting transport', exact: true }).selectOption(transport);
  const created = host.waitForResponse(reply => new URL(reply.url()).pathname === '/api/rooms');
  await button(host, 'Create room').click();
  const { snapshot: { code } } = await (await created).json();
  for (const [page, name] of [[owner, name1], [peer, name2]]) {
    await page.goto('/network');
    await page.getByLabel('Room code', { exact: true }).fill(code);
    await button(page, 'Find room').click();
    await page.getByLabel('Player name', { exact: true }).fill(name);
    await button(page, 'Join room').click();
    await page.getByText('Waiting for host to start', { exact: true }).waitFor();
  }
  await button(host, 'Start game').click();
  await Promise.all([owner, peer].map(page => button(page, 'End Week').waitFor()));
  return { host, owner, peer, code };
}

async function session(page) {
  const response = await page.request.get('/api/session');
  assert(response.ok());
  return (await response.json()).snapshot;
}

test('The simultaneous Bovine tab and connectors survive controller reload and stay off public displays', {
  timeout: 65_000, skip: !lan,
}, async () => {
  const browser = await openBrowser({ confirmTravelDestination: false });
  try {
    const { host, owner, peer, code } = await startLan(browser);
    await button(host, 'Enable TV display').click();
    const opened = host.context().waitForEvent('page');
    await host.getByRole('link', { name: 'Open TV display', exact: true }).click();
    const tv = await opened;
    await tv.getByRole('heading', { name: 'Room ' + code, exact: true }).waitFor();
    const [owned, other] = await Promise.all([university(owner), university(peer)]);
    await verifyBovine(owned, 'Technology', false);
    await verifyBovine(other, 'Technology', false);
    const preferenceCommands = [];
    const observeActions = request => {
      if (request.method() === 'POST' && new URL(request.url()).pathname === '/api/action') {
        preferenceCommands.push(request.postDataJSON()?.command?.type);
      }
    };
    owner.on('request', observeActions);
    peer.on('request', observeActions);
    await category(owned, 'Engineering').click();
    await button(owned, 'Show education tree').click();
    await category(other, 'Science').click();
    await verifyBovine(owned, 'Engineering', true);
    await verifyBovine(other, 'Science', false);
    owner.off('request', observeActions);
    peer.off('request', observeActions);
    assert.deepEqual(preferenceCommands, []);

    const original = (await session(owner)).player;
    await owner.reload();
    await button(owner, 'Go to University').waitFor();
    const resumed = await university(owner);
    await verifyBovine(resumed, 'Engineering', true);
    await verifyBovine(other, 'Science', false);
    const returned = (await session(owner)).player;
    assert.deepEqual([returned.cash, returned.minutes, returned.location], [original.cash, original.minutes, 'uni']);
    const hidden = /Engineering|Course prerequisites|education tree|Science/i;
    for (const publicPage of [host, tv]) {
      assert.equal(await publicPage.locator('.course-list, canvas.course-links, .study-details, .hud .stats').count(), 0);
      assert.doesNotMatch(await publicPage.locator('main#board').innerText(), hidden);
    }
    assert.doesNotMatch(JSON.stringify(await session(host)), /"(?:education|universityCategory|universityTree|showEducationTree|cash|minutes)"\s*:/);
  } finally {
    await browser.close();
  }
});

async function openTransport(page) {
  await button(page, 'Phone').click();
  await button(dialog(page, 'Phone'), 'Travel').click();
  const travel = dialog(page, 'Travel');
  const mode = travel.getByRole('combobox', { name: 'Travel mode', exact: true });
  await mode.waitFor();
  return { travel, mode, remember: travel.getByRole('checkbox', { name: 'Always use this method.', exact: true }) };
}

async function closeTransport(page, { escape = false } = {}) {
  if (escape) await page.keyboard.press('Escape');
  else await button(dialog(page, 'Travel'), 'Back to Phone').click();
  await button(dialog(page, 'Phone'), 'Close Phone').click();
}

async function selectBikeWhilePending(page, travel, mode, remember) {
  const isBikeChoice = request => request.method() === 'POST' &&
    new URL(request.url()).pathname === '/api/action' &&
    request.postDataJSON()?.command?.type === 'choosePhoneTravelMode' &&
    request.postDataJSON()?.command?.mode === 'bike';
  const release = Promise.withResolvers();
  const actionRoute = '**/api/action';
  const hold = async route => {
    if (isBikeChoice(route.request())) await release.promise;
    await route.continue();
  };
  await page.route(actionRoute, hold);
  try {
    await mode.focus();
    const request = page.waitForRequest(isBikeChoice);
    await mode.selectOption('bike');
    await request;
    assert(await mode.isDisabled(), 'The current choice cannot be replaced while saving');
    assert(await remember.isDisabled(), 'Remember cannot send a competing update');
    release.resolve();
    await travel.getByText('Travel mode set to Bike.', { exact: true }).waitFor();
    assert(await mode.isEnabled());
    assert(await remember.isEnabled());
    await page.waitForFunction(() => document.activeElement?.matches('select[name="phone-travel-mode"]'));
  } finally {
    release.resolve();
    await page.unroute(actionRoute, hold);
  }
}

async function setupTemporaryScooter(page, { verifyPending = false } = {}) {
  let { travel, mode, remember } = await openTransport(page);
  assert.equal(await mode.inputValue(), 'walk');
  assert(await remember.isChecked());
  await remember.uncheck();
  await travel.getByText('Travel preference updated.', { exact: true }).waitFor();
  assert.equal(await remember.isChecked(), false);
  if (verifyPending) await selectBikeWhilePending(page, travel, mode, remember);
  else await mode.selectOption('bike');
  await travel.getByText('Travel mode set to Bike.', { exact: true }).waitFor();
  assert.equal(await mode.inputValue(), 'bike');
  assert(await remember.isChecked(), 'Selecting a different mode defaults its preference on');
  await mode.selectOption('scooter');
  await travel.getByText('Travel mode set to E-scooter.', { exact: true }).waitFor();
  assert.equal(await mode.inputValue(), 'scooter');
  assert(await remember.isChecked());
  await remember.uncheck();
  await travel.getByText('Travel preference updated.', { exact: true }).waitFor();
  await closeTransport(page);
  ({ mode, remember } = await openTransport(page));
  assert.equal(await mode.inputValue(), 'scooter');
  assert.equal(await remember.isChecked(), false, 'Back and Close preserve the current mode draft');
  await closeTransport(page, { escape: true });
}

async function visitByScooter(page) {
  const cafe = panel(page, 'Poutine Palace');
  await button(page, 'Go to Work').click();
  await cafe.waitFor();
  assert.equal(await dialog(page, 'Travel review').count(), 0);
  await button(cafe, 'Close venue').click();
}

async function figures(page) {
  const hud = await page.locator('.hud .stats').innerText();
  const cash = hud.match(/Cash\s*\$([\d,.]+)/);
  const time = hud.match(/Hours\s*(?:(\d+)h)?\s*(?:(\d+)m)?/);
  assert(cash && time, hud);
  return { cash: Math.round(Number(cash[1].replaceAll(',', '')) * 100),
    minutes: Number(time[1] ?? 0) * 60 + Number(time[2] ?? 0) };
}

test('Local Phone Travel uses the temporary choice now and restores the previous saved method next week', {
  timeout: 60_000,
}, async () => {
  const browser = await openBrowser({ confirmTravelDestination: false });
  try {
    const page = await browser.newPage(pageOptions);
    await startLocal(page, 'wheels');
    const initial = await figures(page);
    await setupTemporaryScooter(page);
    assert.deepEqual(await figures(page), initial);
    await visitByScooter(page);
    assert.deepEqual(await figures(page), { cash: initial.cash, minutes: initial.minutes - 150 });
    await nextLocal(page, name2);
    const other = await openTransport(page);
    assert.equal(await other.mode.inputValue(), 'walk');
    await closeTransport(page);
    await nextLocal(page, name1);
    const nextWeek = await openTransport(page);
    assert.equal(await nextWeek.mode.inputValue(), 'bike');
    assert(await nextWeek.remember.isChecked());
    await closeTransport(page);
  } finally {
    await browser.close();
  }
});

async function nextLan(owner, peer, week) {
  await button(owner, 'End Week').click();
  await owner.getByText(/Waiting for other players/i).waitFor();
  await button(peer, 'End Week').click();
  await Promise.all([owner, peer].map(page => page.locator('.hud').getByText('Week ' + week, { exact: true }).waitFor()));
  await Promise.all([owner, peer].map(dismissNotices));
}

test('LAN transport draft survives reload, charges only actual travel, and can clear a saved mode', {
  timeout: 75_000, skip: !lan,
}, async () => {
  const browser = await openBrowser({ confirmTravelDestination: false });
  try {
    const { host, owner, peer } = await startLan(browser, 'wheels');
    const before = (await session(owner)).player;
    await setupTemporaryScooter(owner, { verifyPending: true });
    await owner.reload();
    await button(owner, 'Phone').waitFor();
    const draft = await openTransport(owner);
    assert.equal(await draft.mode.inputValue(), 'scooter');
    assert.equal(await draft.remember.isChecked(), false);
    await closeTransport(owner);
    const unchanged = (await session(owner)).player;
    assert.deepEqual([unchanged.cash, unchanged.minutes, unchanged.location], [before.cash, before.minutes, before.location]);

    await visitByScooter(owner);
    const arrived = (await session(owner)).player;
    assert.deepEqual([arrived.location, arrived.cash, arrived.minutes], ['poutine', before.cash, before.minutes - 150]);
    const neighbor = await openTransport(peer);
    assert.equal(await neighbor.mode.inputValue(), 'walk');
    await closeTransport(peer);
    await nextLan(owner, peer, 2);
    const bikeWeek = await openTransport(owner);
    assert.equal(await bikeWeek.mode.inputValue(), 'bike');
    assert(await bikeWeek.remember.isChecked());
    await bikeWeek.remember.uncheck();
    await bikeWeek.travel.getByText('Travel preference updated.', { exact: true }).waitFor();
    await closeTransport(owner);
    const currentWeek = await openTransport(owner);
    assert.equal(await currentWeek.mode.inputValue(), 'bike');
    assert.equal(await currentWeek.remember.isChecked(), false);
    await closeTransport(owner);
    await nextLan(owner, peer, 3);
    const walkWeek = await openTransport(owner);
    assert.equal(await walkWeek.mode.inputValue(), 'walk');
    assert(await walkWeek.remember.isChecked());
    assert.doesNotMatch(JSON.stringify(await session(host)), /"(?:transport|travelSelection|selectedMode|cash|minutes)"\s*:/);
    await closeTransport(owner);
  } finally {
    await browser.close();
  }
});
