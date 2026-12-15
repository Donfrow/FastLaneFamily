import assert from 'node:assert/strict';
import { test } from 'node:test';
import { openBrowser, screenshot } from './browser.mjs';
import { openReferenceServer } from './reference-server.mjs';

const web = process.env.FASTLANE_WEB_URL ?? 'http://127.0.0.1:5173/';
const lan = process.env.FASTLANE_LAN_URL;
const options = { viewport: { width: 1366, height: 768 }, reducedMotion: 'reduce', ignoreHTTPSErrors: true };
const button = (scope, name) => scope.getByRole('button', { name, exact: true });
const office = page => page.getByRole('region', { name: 'Employment Office venue', exact: true });
const employer = (panel, id = 'all') => panel.locator(`.office-business[data-office-business="${id}"]`);
const level = panel => panel.getByRole('combobox', { name: 'Job level', exact: true });
const search = panel => panel.getByRole('searchbox', { name: 'Search employers', exact: true });
const hints = panel => panel.getByRole('checkbox', { name: 'Show job hints', exact: true });
const boxRole = 'Box Folder at Box Factory';
const boxId = 'box-factory:folder';
const tapeRole = 'Tape Gun Operator at Box Factory';
const salter = 'Cracker Salter at Cracker Factory';
const clerkRole = 'Stockroom Clerk at Dollarish';

async function visitOffice(page) {
  await page.getByRole('combobox', { name: 'Map view', exact: true }).selectOption({ label: 'South End' });
  await button(page, 'Employment Office').click();
  const panel = office(page);
  await panel.waitFor();
  const dismissal = button(panel, 'Dismiss greeting');
  if (await dismissal.isVisible()) await dismissal.click();
  return panel;
}

function rows(panel) {
  return panel.locator('.office-job-card');
}

function jobDetails(panel) {
  return panel.locator('.job-details');
}

async function payAndNames(panel) {
  return rows(panel).evaluateAll(nodes => nodes.map(node => {
    const summary = node.querySelector('.office-job-summary')?.textContent ?? '';
    const amount = summary.match(/\$([\d,]+\.\d\d)\/h base\b/);
    if (!amount) throw Error('Invalid hourly price: ' + summary);
    const label = node.querySelector('[data-job]').getAttribute('aria-label');
    const endOfJob = label.lastIndexOf(' at ');
    return { title: label.slice(0, endOfJob), employer: label.slice(endOfJob + 4),
      pay: Math.round(Number(amount[1].replaceAll(',', '')) * 100) };
  }));
}

async function directApply(panel, name) {
  const apply = button(panel, 'Apply for ' + name);
  assert.match(await apply.getAttribute('aria-description'), /Application time 2h/);
  return apply;
}

function assertNoReceipt(panel) {
  return Promise.all([
    panel.locator('[data-venue-feedback="application"]').waitFor({ state: 'hidden' }),
    panel.locator('.result').waitFor({ state: 'hidden' }),
  ]);
}

test('The Employment Office preserves native discovery filters and replaces a private application result in one click', {
  timeout: 60_000,
}, async () => {
  const browser = await openBrowser({ confirmTravelDestination: false, showActionTimes: true });
  try {
    const page = await browser.newPage(options);
    page.setDefaultTimeout(9_000);
    await page.goto(web);
    for (const name of ['Play on one screen', 'Start game', 'Ready']) await button(page, name).click();
    const panel = await visitOffice(page);
    await panel.getByText('Current Job', { exact: true }).waitFor();
    assert.equal(await hints(panel).isChecked(), false);
    assert.equal(await panel.locator('[data-job-fit]').count(), 0);
    assert.equal(await employer(panel).getAttribute('aria-pressed'), 'true');
    const jobs = await payAndNames(panel);
    assert(jobs.length > 100);
    assert.deepEqual(jobs, jobs.toSorted((a, b) => a.pay - b.pay || a.title.localeCompare(b.title, 'en-CA') ||
      a.employer.localeCompare(b.employer, 'en-CA')));

    await hints(panel).check();
    assert.match(await button(panel, 'Apply for ' + boxRole).getAttribute('aria-description'), /Qualified/);
    assert.match(await button(panel, 'Apply for ' + salter).getAttribute('aria-description'), /Possible/);
    await employer(panel, 'box-factory').click();
    assert((await payAndNames(panel)).every(job => job.employer === 'Box Factory'));
    await search(panel).fill('Crack*r F?ctory');
    await button(panel, salter).waitFor();
    assert.equal(await employer(panel).getAttribute('aria-pressed'), 'true');
    assert((await payAndNames(panel)).every(job => job.employer === 'Cracker Factory'));
    await employer(panel, 'box-factory').click();
    assert.equal(await search(panel).inputValue(), '');
    await button(panel, boxRole).click();
    await jobDetails(panel).getByRole('heading', { name: 'Box Folder', exact: true }).waitFor();
    await page.keyboard.press('Escape');
    await jobDetails(panel).waitFor({state:'hidden'});
    assert(await panel.isVisible());
    assert.equal(await button(panel,boxRole).getAttribute('aria-expanded'),'false');
    assert(await button(panel,boxRole).evaluate(node=>node===document.activeElement));
    await button(panel,boxRole).click();
    await level(panel).selectOption('skilled');
    await jobDetails(panel).waitFor({ state: 'hidden' });
    assert.equal(await employer(panel, 'box-factory').getAttribute('aria-pressed'), 'true');
    assert.equal(await button(panel, boxRole).count(), 0);
    await button(panel, tapeRole).waitFor();

    await button(panel, 'My Education').click();
    for (const control of [employer(panel), level(panel), hints(panel), search(panel)]) assert.equal(await control.count(), 0);
    await panel.getByText('Current Job', { exact: true }).waitFor();
    await panel.getByRole('heading', { name: 'My Education', exact: true }).waitFor();
    await button(panel, 'Jobs').click();
    assert.equal(await employer(panel, 'box-factory').getAttribute('aria-pressed'), 'true');
    assert.equal(await level(panel).inputValue(), 'skilled');
    assert.equal(await hints(panel).isChecked(), true);
    await level(panel).selectOption('all');

    const hud = page.locator('.hud');
    await hud.getByText('54h', { exact: true }).waitFor();
    await hud.getByText('$2000.00', { exact: true }).waitFor();
    await (await directApply(panel, boxRole)).click();
    assert.equal(await page.getByRole('dialog', { name: 'Review application' }).count(), 0);
    const feedback = panel.locator('[data-venue-feedback="application"]');
    await feedback.getByText('Congratulations, you got the job.', { exact: true }).waitFor();
    await panel.locator('.result').filter({ hasText: 'Hired as Box Folder.' }).waitFor();
    await hud.getByText('52h', { exact: true }).waitFor();
    await hud.getByText('$2000.00', { exact: true }).waitFor();
    await button(panel, tapeRole).click();
    await assertNoReceipt(panel);
    await jobDetails(panel).getByRole('heading', { name: 'Tape Gun Operator', exact: true }).waitFor();
    assert.equal(await button(panel, tapeRole).getAttribute('aria-expanded'), 'true');

    await employer(panel, 'dollar').click();
    await (await directApply(panel, 'Store Manager at Dollarish')).click();
    const refusal = feedback.getByRole('status');
    await refusal.waitFor();
    assert.deepEqual((await refusal.innerText()).split('\n'), ['Education requirements unmet.', 'Not enough experience.']);
    await hud.getByText('50h', { exact: true }).waitFor();
    await hud.getByText('$2000.00', { exact: true }).waitFor();
    await search(panel).fill('Box*');
    await assertNoReceipt(panel);
    await button(panel, boxRole).waitFor();
  } finally {
    await browser.close();
  }
});

async function startFrozenOffice(page, origin) {
  await page.goto(origin + '/fewsters-in-the-fast-lane-vga.html');
  await page.locator('#players').selectOption('1');
  await page.locator('#start-match').click();
  for (let step = 0; step < 3 && await page.locator('#ready').isVisible(); step++) {
    await page.locator('#ready').click();
  }
  await page.locator('#stop-employment').click();
  if (await page.locator('#travel').isVisible()) await page.locator('#travel').click();
  const panel = page.locator('#shop-dialog[open][data-storefront="employment"]');
  await panel.waitFor();
  const greeting = panel.getByRole('button', { name: /dismiss greeting|close greeting/i }).first();
  if (await greeting.isVisible()) await greeting.click();
  return panel;
}

const computed = (element, property) => element.evaluate((node, name) => getComputedStyle(node)[name], property);
const bounds = async element => {
  const box = await element.boundingBox();
  assert(box, 'The comparison element is rendered');
  return { ...box, right: box.x + box.width, bottom: box.y + box.height };
};

async function inspectVisualOffice(panel, selectors) {
  const { rail, catalog, portrait, record, search: field, jobs, apply, title } = selectors;
  const boxes = await Promise.all([rail, catalog, portrait, record, field, jobs, apply, title]
    .map(selector => bounds(panel.locator(selector).first())));
  const [left, center, right, current, searchField, firstJob, applyButton, disclosure] = boxes;
  assert(left.right <= center.x + 1 && center.right <= right.x + 1, 'Office uses three desktop columns');
  assert(current.bottom <= searchField.y + 1 && searchField.bottom <= firstJob.y + 1, 'Center reads current job, search, then openings');
  assert(disclosure.right <= applyButton.x + 1, 'Apply stays to the right of the title in the same card');
  const backgrounds = Object.fromEntries(await Promise.all(
    Object.entries({ rail, catalog, record, jobs, apply }).map(async ([name, selector]) =>
      [name, await computed(panel.locator(selector).first(), 'backgroundColor')]),
  ));
  return { ...backgrounds, ink: await computed(panel.locator(title).first(), 'color') };
}

const officeFont = (panel, selector) => panel.locator(selector).first().evaluate(node => {
  const style = getComputedStyle(node);
  return [style.fontFamily, style.fontSize, style.fontWeight];
});

test('The live Office uses the frozen V1 paper, teal rails, brass Apply button, and fixed-height cards', {
  timeout: 70_000,
}, async () => {
  const browser = await openBrowser({ confirmTravelDestination: false });
  const reference = await openReferenceServer('reference/v1');
  const desktop = { ...options, viewport: { width: 1440, height: 900 } };
  try {
    const [original, candidate] = await Promise.all([browser.newPage(desktop), browser.newPage(desktop)]);
    for (const page of [original, candidate]) page.setDefaultTimeout(9_000);
    const frozen = await startFrozenOffice(original, reference.url);
    await candidate.goto(web);
    await button(candidate, 'Play on one screen').click();
    await candidate.getByRole('combobox', { name: 'Players', exact: true }).selectOption('1');
    await candidate.getByRole('combobox', { name: 'Opening profile', exact: true }).selectOption('classic');
    for (const name of ['Start game', 'Ready']) await button(candidate, name).click();
    const live = await visitOffice(candidate);

    await screenshot(original, 'office-frozen-v1.png');
    await screenshot(candidate, 'office-candidate-v2.png');
    const frozenStyle = await inspectVisualOffice(frozen, {
      rail: '#shop-rail', catalog: '#shop-catalog', portrait: '.location-player-rail',
      record: '#office-record', search: 'input[type="search"]', jobs: '.shop-item',
      apply: '.shop-item-row button.action:not(:disabled)', title: '.shop-item-toggle',
    });
    const liveStyle = await inspectVisualOffice(live, {
      rail: '.rail', catalog: '.catalog', portrait: '.right-rail',
      record: '.office-record', search: '.office-search', jobs: '.office-job-card',
      apply: '.office-job-row button.office-job-apply:not(:disabled)', title: '.office-job-disclosure',
    });
    assert.deepEqual(liveStyle, frozenStyle);
    assert.deepEqual(liveStyle, {
      rail: 'rgb(41, 70, 70)', catalog: 'rgb(167, 125, 86)', record: 'rgb(236, 213, 181)',
      jobs: 'rgb(236, 213, 181)', apply: 'rgb(217, 175, 131)', ink: 'rgb(56, 39, 30)',
    });
    for (const [originalSelector, liveSelector] of [
      ['.location-window-header h2', '.panel-header h2'],
      ['.shop-item-toggle', '.office-job-disclosure'],
      ['.shop-filter', '.office-business'],
    ]) assert.deepEqual(await officeFont(live, liveSelector), await officeFont(frozen, originalSelector), liveSelector);

    const frozenFilter = frozen.locator('#shop-filters .shop-filter').filter({ hasText: 'Box Factory' });
    await frozenFilter.click();
    await employer(live, 'box-factory').click();
    const originalJob = frozen.locator('.shop-item').filter({ has: button(original, 'Box Folder') });
    const liveJob = rows(live).filter({ has: button(candidate, boxRole) });
    const originalDisclosure = originalJob.locator('.shop-item-toggle');
    const liveDisclosure = button(live, boxRole);
    const height = (await bounds(liveJob)).height;
    await originalDisclosure.click();
    await liveDisclosure.click();
    assert.equal(await liveDisclosure.getAttribute('aria-expanded'), 'true');
    assert.equal(await liveDisclosure.getAttribute('aria-controls'), 'office-job-inspector');
    assert(await live.locator('.right-rail #office-job-inspector').isVisible());
    assert(Math.abs(height - (await bounds(liveJob)).height) <= 1, 'Disclosure leaves the center card height unchanged');
    assert.equal(await originalDisclosure.getAttribute('aria-expanded'), 'true');
    const expandedColor = await computed(originalJob, 'backgroundColor');
    assert.equal(expandedColor, 'rgb(236, 213, 181)');
    assert.equal(await computed(liveJob, 'backgroundColor'), expandedColor);
    assert.equal(await computed(liveJob, 'borderTopColor'), await computed(originalJob, 'borderTopColor'));
    const chevronColor = toggle => toggle.evaluate(node => getComputedStyle(node, '::before').color);
    assert.equal(await chevronColor(liveDisclosure), await chevronColor(originalDisclosure));
    await screenshot(original, 'office-frozen-v1-disclosure.png');
    await screenshot(candidate, 'office-candidate-v2-disclosure.png');
    await liveDisclosure.click();
    await jobDetails(live).waitFor({ state: 'hidden' });
    assert.equal(await liveDisclosure.getAttribute('aria-expanded'), 'false');

    await hints(live).check();
    const alpha = await computed(button(live, 'Apply for ' + boxRole), 'backgroundColor');
    assert.equal(alpha, 'rgb(197, 226, 171)');
    await employer(live, 'cracker-factory').click();
    assert.equal(await computed(button(live, 'Apply for ' + salter), 'backgroundColor'), 'rgb(240, 212, 130)');

    await candidate.setViewportSize({ width: 390, height: 844 });
    const [map, panel] = await Promise.all([bounds(candidate.locator('main#board')), bounds(live)]);
    assert(panel.x >= map.x - 1 && panel.right <= map.right + 1 && panel.y >= map.y - 1 && panel.bottom <= map.bottom + 1);
    await search(live).fill('Box Factory');
    await button(live, boxRole).click();
    await button(live, 'Close job details').click();
    assert.equal(await button(live, boxRole).getAttribute('aria-expanded'), 'false');
    await screenshot(candidate, 'office-candidate-v2-narrow.png');
  } finally {
    await browser.close();
    reference.close();
  }
});

async function session(page) {
  const response = await page.request.get('/api/session');
  assert(response.ok());
  return (await response.json()).snapshot;
}

async function joinRoom(page, code, name) {
  await page.goto('/lan');
  await page.getByLabel('Room code', { exact: true }).fill(code);
  await button(page, 'Find room').click();
  await page.getByLabel('Player name', { exact: true }).fill(name);
  await button(page, 'Join room').click();
  await page.getByText('Waiting for host to start', { exact: true }).waitFor();
}

async function visitDollarish(page) {
  const close = button(page,'Close venue');
  if (await close.isVisible()) await close.click();
  await page.getByRole('combobox',{name:'Map view',exact:true}).selectOption({label:'West End'});
  await page.locator('.destination[data-go="dollar"]').click();
  const shop = page.getByRole('region',{name:'Dollarish venue',exact:true});
  await shop.waitFor();
  assert.equal(await shop.getByRole('button',{name:/^Apply/}).count(),0);
  return shop;
}

test('One-screen Stockroom Clerk starts at the Office and unlocks Work at Dollarish', {timeout:50_000},async () => {
  const browser = await openBrowser({confirmTravelDestination:false,showActionTimes:true});
  try {
    const page = await browser.newPage(options);
    await page.goto(web);
    for (const name of ['Play on one screen','Start game','Ready']) await button(page,name).click();
    const visit = await visitDollarish(page);
    assert.equal(await button(visit,'Work shift').count(),0);
    await button(visit,'Close venue').click();
    const panel = await visitOffice(page);
    const hours = page.locator('.hud .stats span').filter({hasText:/^Hours /});
    const cash = page.locator('.hud .stats span').filter({hasText:/^Cash /});
    const before = await hours.innerText();
    const balance = await cash.innerText();
    await (await directApply(panel,clerkRole)).click();
    await panel.locator('.result').filter({hasText:'Hired as Stockroom Clerk.'}).waitFor();
    assert.equal(await hours.innerText(),before.replace(/(\d+)h/,(_,hours) => `${Number(hours)-2}h`));
    assert.equal(await cash.innerText(),balance);
    assert(await button(await visitDollarish(page),'Work shift').isEnabled());
  } finally {
    await browser.close();
  }
});

test('Alternating browsers keep Office Stockroom Clerk work and receipts with the hired seat', {
  timeout:65_000,skip:!lan,
},async () => {
  const browser = await openBrowser({confirmTravelDestination:false,showActionTimes:true});
  try {
    const context = {...options,baseURL:new URL(lan).origin};
    const [first,second] = await Promise.all([browser.newPage(context),browser.newPage(context)]);
    await first.goto('/');
    await first.getByRole('link',{name:'Take turns on two browsers',exact:true}).click();
    await first.getByLabel('Player name',{exact:true}).fill('QA Counter Cedar');
    const created = first.waitForResponse(response => new URL(response.url()).pathname === '/api/rooms');
    await button(first,'Create room').click();
    const {snapshot:{code}} = await (await created).json();
    await joinRoom(second,code,'QA Counter Maple');
    await button(first,'Start game').click();
    await button(first,'End Week').waitFor();
    const before = await visitDollarish(first);
    assert.equal(await button(before,'Work shift').count(),0);
    await button(before,'Close venue').click();
    const panel = await visitOffice(first);
    const opening = (await session(first)).player;
    const applied = first.waitForResponse(response => new URL(response.url()).pathname === '/api/action' &&
      response.request().postDataJSON()?.command?.type === 'applyJob');
    await (await directApply(panel,clerkRole)).click();
    const {receipt,snapshot:{player}} = await (await applied).json();
    assert(receipt.hired,receipt.message);
    assert.deepEqual([player.cash,player.minutes,player.job],[opening.cash,opening.minutes-120,'dollar:stock']);
    assert(await button(await visitDollarish(first),'Work shift').isEnabled());
    await button(first,'End Week').click();
    await first.getByRole('heading',{name:'Waiting for QA Counter Maple',exact:true}).waitFor();
    await button(second,'End Week').waitFor();
    assert.equal((await session(first)).player,null);
    const activeShop = await visitDollarish(second);
    assert.equal(await button(activeShop,'Work shift').count(),0);
    assert.doesNotMatch(await second.locator('#board').innerText(),/Hired as Stockroom Clerk/);
  } finally {
    await browser.close();
  }
});

test('Two real Office applicants for Box Folder both spend the quoted hours and receive private results', {
  timeout: 65_000, skip: !lan,
}, async () => {
  const browser = await openBrowser({ confirmTravelDestination: false, showActionTimes: true });
  try {
    const context = { ...options, baseURL: new URL(lan).origin };
    const [host, first, second] = await Promise.all([1, 2, 3].map(() => browser.newPage(context)));
    for (const page of [host, first, second]) page.setDefaultTimeout(9_000);
    await host.goto('/');
    await host.getByRole('link', { name: 'Play at the same time', exact: true }).click();
    await host.getByLabel('Player capacity').selectOption('2');
    const created = host.waitForResponse(reply => new URL(reply.url()).pathname === '/api/rooms');
    await button(host, 'Create room').click();
    const { snapshot: { code } } = await (await created).json();
    await joinRoom(first, code, 'QA Maple');
    await joinRoom(second, code, 'QA Alder');
    await button(host, 'Start game').click();
    const controllers = [first, second];
    await Promise.all(controllers.map(page => button(page, 'End Week').waitFor()));
    const panels = await Promise.all(controllers.map(visitOffice));
    const before = await Promise.all(controllers.map(async page => (await session(page)).player));
    await button(panels[0],boxRole).click();
    await jobDetails(panels[0]).waitFor();
    await first.keyboard.press('Escape');
    await jobDetails(panels[0]).waitFor({state:'hidden'});
    assert(await panels[0].isVisible());
    assert(await button(panels[0],boxRole).evaluate(node=>node===document.activeElement));
    assert.equal((await session(first)).player.version,before[0].version);
    const applications = await Promise.all(panels.map(panel => directApply(panel, boxRole)));
    const submissions = [];
    const paired = Promise.withResolvers();
    const isApplication = request => request.method() === 'POST' && new URL(request.url()).pathname === '/api/action' &&
      request.postDataJSON()?.command?.type === 'applyJob';
    const hold = async route => {
      if (isApplication(route.request())) {
        submissions.push(route.request().postDataJSON().command);
        if (submissions.length === 2) paired.resolve();
        await paired.promise;
      }
      await route.continue();
    };
    await Promise.all(controllers.map(page => page.route('**/api/action', hold)));
    let replies;
    try {
      const responses = controllers.map(page => page.waitForResponse(reply => isApplication(reply.request())));
      await Promise.all(applications.map(control => control.click()));
      replies = await Promise.all(responses.map(async response => (await response).json()));
    } finally {
      paired.resolve();
      await Promise.all(controllers.map(page => page.unroute('**/api/action', hold)));
    }
    assert.equal(submissions.length, 2);
    assert(submissions.every(command => command.job === boxId));
    assert.equal(submissions[0].vacancyVersion, submissions[1].vacancyVersion);
    assert(replies.every(({ receipt }) => receipt.ok));
    assert.deepEqual(replies.map(({ receipt }) => receipt.hired).sort(), [false, true]);
    for (const [index, { receipt, snapshot }] of replies.entries()) {
      assert.equal(snapshot.player.cash, before[index].cash);
      assert.equal(snapshot.player.minutes, before[index].minutes - 120);
      const message = receipt.hired ? 'Congratulations, you got the job.' : 'This opening is no longer available.';
      await panels[index].locator('[data-venue-feedback="application"]').getByText(message, { exact: true }).waitFor();
      await panels[index].locator('.result').filter({ hasText: receipt.message }).waitFor();
    }
    assert.equal(await host.locator('.job-details, .job-row, .hud .stats, [data-venue-feedback="application"]').count(), 0);
    assert.doesNotMatch(JSON.stringify(await session(host)), /"(?:cash|minutes|hired|job|offers)"\s*:/);
  } finally {
    await browser.close();
  }
});
